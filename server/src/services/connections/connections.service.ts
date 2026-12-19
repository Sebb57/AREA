import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
    BadRequestException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { prisma } from '../../auth/auth.js';
import { Prisma } from '../../generated/prisma/client.js';
import { ComponentError, type Params } from '../component.js';
import { DiscordRestClient } from '../discord/discord.rest.js';
import type {
    DiscordChannel,
    DiscordGuild,
    DiscordOverwrite,
    DiscordRole,
} from '../discord/discord.types.js';
import { GitHubRestClient } from '../github/github.rest.js';
import { parseRepository } from '../github/github.types.js';
import type { ServiceId } from '../registry.js';
import {
    accountIsBanned,
    canRefreshToken,
    hasFreshToken,
    hasUsableCredentials,
    connectionOwnerFields,
    editConnections,
    readConnections,
    seal,
    unseal,
} from './connection-store.js';
import {
    authorizationUrl,
    exchangeToken,
    refreshToken,
    revokeToken,
} from './provider-oauth.js';

type Destination = 'web' | 'mobile';
interface AuthorizationState {
    userId: string;
    service: ServiceId;
    destination: Destination;
    verifier: string;
}

const administrator = 1n << 3n;
const manageGuild = 1n << 5n;
const viewChannel = 1n << 10n;
const sendMessages = 1n << 11n;
const optionPageSize = 30;
const statePrefix = 'area:service-oauth:';

function unavailable() {
    return new ComponentError(
        'CONNECTION_UNAVAILABLE',
        'The selected connection is unavailable',
    );
}

function inaccessibleTarget() {
    return new ComponentError(
        'SERVICE_ACCESS_DENIED',
        'The connected account or bot cannot use this resource',
    );
}

function channelCanBeUsed(channel: DiscordChannel) {
    return channel.type === 0 || channel.type === 5;
}

function applyOverwrite(permissions: bigint, entry?: DiscordOverwrite) {
    return entry
        ? (permissions & ~BigInt(entry.deny)) | BigInt(entry.allow)
        : permissions;
}

@Injectable()
export class ConnectionsService {
    private readonly logger = new Logger(ConnectionsService.name);

    constructor(
        @Inject(GitHubRestClient) private readonly github: GitHubRestClient,
        @Inject(DiscordRestClient) private readonly discord: DiscordRestClient,
    ) {}

    async list(userId: string) {
        const connections = await this.forUser(userId);
        return Object.values(connections).map(
            ({ id, serviceId, accountLabel, scopes, credentials }) => ({
                id,
                serviceId,
                accountLabel,
                scopes,
                status: hasUsableCredentials(credentials)
                    ? 'connected'
                    : 'expired',
            }),
        );
    }

    async forUser(userId: string) {
        const owner = await prisma.user.findUnique({
            where: { id: userId },
            select: connectionOwnerFields,
        });
        if (!owner || accountIsBanned(owner)) throw unavailable();
        return readConnections(userId, owner.serviceConnectionsEnvelope);
    }

    async authorize(userId: string, service: ServiceId, destination: unknown) {
        if (destination !== 'web' && destination !== 'mobile') {
            throw new BadRequestException('returnTo must be web or mobile');
        }
        this.returnUrl(destination, service, 'connected');
        const state = randomBytes(32).toString('base64url');
        const verifier = randomBytes(32).toString('base64url');
        const hash = createHash('sha256');
        const url = authorizationUrl(
            service,
            state,
            hash.update(verifier).digest('base64url'),
        );
        const key = this.stateKey(state);
        await prisma.$transaction([
            prisma.authState.deleteMany({
                where: {
                    key: { startsWith: statePrefix },
                    expiresAt: { lte: new Date() },
                },
            }),
            prisma.authState.create({
                data: {
                    key,
                    value: seal(
                        {
                            userId,
                            service,
                            destination,
                            verifier,
                        } satisfies AuthorizationState,
                        key,
                    ),
                    expiresAt: new Date(Date.now() + 10 * 60_000),
                },
            }),
        ]);
        return { authorizationUrl: url };
    }

    async callback(
        service: ServiceId,
        state: unknown,
        code: unknown,
        error: unknown,
    ) {
        if (typeof state !== 'string' || !/^[\w-]{43}$/.test(state)) {
            throw new BadRequestException('Invalid authorization state');
        }
        const key = this.stateKey(state);
        let value: string;
        try {
            ({ value } = await prisma.authState.delete({
                where: { key, expiresAt: { gt: new Date() } },
                select: { value: true },
            }));
        } catch (failure) {
            if (
                failure instanceof Prisma.PrismaClientKnownRequestError &&
                failure.code === 'P2025'
            ) {
                throw new BadRequestException(
                    'Invalid or expired authorization state',
                );
            }
            throw failure;
        }
        const {
            userId,
            service: expectedService,
            destination,
            verifier,
        } = unseal<AuthorizationState>(value, key);
        if (service !== expectedService)
            throw new BadRequestException('Invalid authorization state');
        if (error || typeof code !== 'string' || !code)
            return this.returnUrl(destination, service, 'denied');

        try {
            const { credentials, scopes } = await exchangeToken(
                service,
                code,
                verifier,
            );
            const account = await (service === 'github'
                ? this.github.getUser(credentials.token)
                : this.discord.getUser(credentials.token));
            const providerAccountId = String(account.id);
            const accountLabel =
                'login' in account ? account.login : account.username;
            await editConnections(userId, (connections) => {
                const previous = connections[service];
                if (
                    previous &&
                    previous.providerAccountId !== providerAccountId
                ) {
                    throw new ComponentError(
                        'ACCOUNT_MISMATCH',
                        'Disconnect the previous provider account first',
                    );
                }
                connections[service] = {
                    id: previous?.id ?? randomUUID(),
                    serviceId: service,
                    providerAccountId,
                    accountLabel,
                    scopes: scopes ?? previous?.scopes ?? [],
                    credentials,
                };
            });
            return this.returnUrl(destination, service, 'connected');
        } catch (failure) {
            const reason =
                failure instanceof ComponentError
                    ? failure.code
                    : 'CONNECTION_FAILED';
            return this.returnUrl(destination, service, 'failed', reason);
        }
    }

    async disconnect(userId: string, id: string) {
        await editConnections(userId, async (connections) => {
            const connection = Object.values(connections).find(
                (item) => item.id === id,
            );
            if (!connection)
                throw new NotFoundException('Connection not found');
            if (connection.credentials) {
                try {
                    await revokeToken(
                        connection.serviceId,
                        connection.credentials,
                    );
                } catch {
                    this.logger.warn(
                        `Could not revoke the ${connection.serviceId} credential at the provider`,
                    );
                }
            }
            delete connections[connection.serviceId];
        });
    }

    async token(userId: string, id: string, service: ServiceId) {
        const current = (await this.forUser(userId))[service];
        if (current?.id !== id) throw unavailable();
        if (current.credentials && hasFreshToken(current.credentials))
            return current.credentials.token;

        const token = await editConnections(userId, async (connections) => {
            const entry = connections[service];
            if (entry?.id !== id) throw unavailable();
            const credentials = entry.credentials;
            if (credentials && hasFreshToken(credentials))
                return credentials.token;
            if (canRefreshToken(credentials)) {
                try {
                    const refreshed = await refreshToken(
                        service,
                        credentials.refreshToken,
                    );
                    entry.credentials = {
                        ...refreshed.credentials,
                        refreshToken:
                            refreshed.credentials.refreshToken ??
                            credentials.refreshToken,
                        refreshExpiresAt:
                            refreshed.credentials.refreshExpiresAt ??
                            credentials.refreshExpiresAt,
                    };
                    if (refreshed.scopes) entry.scopes = refreshed.scopes;
                    return entry.credentials.token;
                } catch (failure) {
                    if (
                        !(failure instanceof ComponentError) ||
                        failure.code !== 'CONNECTION_EXPIRED'
                    )
                        throw failure;
                }
            }
            delete entry.credentials;
        });
        if (!token)
            throw new ComponentError(
                'CONNECTION_EXPIRED',
                'Reconnect the provider account',
            );
        return token;
    }

    async withToken<T>(
        userId: string,
        id: string,
        service: ServiceId,
        use: (token: string) => Promise<T>,
    ) {
        const token = await this.token(userId, id, service);
        try {
            return await use(token);
        } catch (error) {
            await this.recordRejectedToken(userId, id, service, token, error);
            throw error;
        }
    }

    async recordRejectedToken(
        userId: string,
        id: string,
        service: ServiceId,
        token: string,
        error: unknown,
    ) {
        if (
            !(error instanceof ComponentError) ||
            !['GITHUB_TOKEN_REJECTED', 'DISCORD_TOKEN_REJECTED'].includes(
                error.code,
            )
        )
            return;
        await editConnections(userId, (connections) => {
            const entry = connections[service];
            if (entry?.id !== id || entry.credentials?.token !== token) return;
            if (entry.credentials.refreshToken) entry.credentials.expiresAt = 0;
            else delete entry.credentials;
        });
    }

    async target(
        userId: string,
        id: string,
        service: ServiceId,
        componentId: string,
        params: Params,
    ) {
        return this.withToken(userId, id, service, async (token) => {
            if (service === 'github') {
                const repository = parseRepository(params.repository ?? '');
                if (!repository) throw inaccessibleTarget();
                const info = await this.github.getRepository(token, repository);
                const permissions = info.permissions;
                if (
                    info.has_issues === false ||
                    (componentId === 'github.add_label' &&
                        !(
                            permissions?.triage ||
                            permissions?.push ||
                            permissions?.maintain ||
                            permissions?.admin
                        ))
                ) {
                    throw inaccessibleTarget();
                }
                return token;
            }

            const guildId = params.guild_id;
            const channelId = params.channel_id;
            const canUse = await this.channelPermissions(token, guildId);
            const channel = await this.discord.getChannel(channelId);
            if (
                channel.guild_id !== guildId ||
                !canUse(channel, componentId === 'discord.send_message')
            ) {
                throw inaccessibleTarget();
            }
            return token;
        });
    }

    async options(
        userId: string,
        id: string,
        key: string,
        guildId?: string,
        cursor?: string,
    ) {
        const connection = Object.values(await this.forUser(userId)).find(
            (item) => item.id === id,
        );
        if (!connection) throw new NotFoundException('Connection not found');
        const available =
            connection.serviceId === 'github'
                ? ['repositories']
                : ['guilds', 'channels'];
        if (!available.includes(key))
            throw new NotFoundException('Option not found');
        const page = cursor === undefined ? 1 : Number(cursor);
        if (!Number.isSafeInteger(page) || page < 1)
            throw new BadRequestException('Invalid options cursor');
        return this.withToken(
            userId,
            id,
            connection.serviceId,
            async (token) => {
                if (key === 'repositories') {
                    const repos = await this.github.listRepositories(
                        token,
                        page,
                        optionPageSize,
                    );
                    return {
                        items: repos.map((repo) => ({
                            value: repo.full_name,
                            label: repo.full_name,
                        })),
                        nextCursor:
                            repos.length === optionPageSize
                                ? String(page + 1)
                                : null,
                    };
                }
                if (key === 'guilds') {
                    const botGuilds = new Set(
                        (await this.guilds()).map(({ id }) => id),
                    );
                    const guilds = (await this.guilds(token)).filter(
                        (guild) =>
                            this.canManage(guild) && botGuilds.has(guild.id),
                    );
                    return this.paginate(
                        guilds.map(({ id, name }) => ({
                            value: id,
                            label: name,
                        })),
                        page,
                    );
                }
                if (typeof guildId !== 'string' || !guildId)
                    throw new BadRequestException('guildId is required');
                const canUse = await this.channelPermissions(token, guildId);
                const channels = await this.discord.listGuildChannels(guildId);
                return this.paginate(
                    channels
                        .filter((channel) => canUse(channel, false))
                        .map(({ id, name }) => ({
                            value: id,
                            label: name || id,
                        })),
                    page,
                );
            },
        );
    }

    private paginate(items: { value: string; label: string }[], page: number) {
        const offset = (page - 1) * optionPageSize;
        return {
            items: items.slice(offset, offset + optionPageSize),
            nextCursor:
                offset + optionPageSize < items.length
                    ? String(page + 1)
                    : null,
        };
    }

    private async guilds(token?: string) {
        const guilds: DiscordGuild[] = [];
        let after: string | undefined;
        for (;;) {
            const page = await this.discord.listUserGuilds(token, after);
            guilds.push(...page);
            const next = page.at(-1)?.id;
            if (page.length < 200 || next === after) return guilds;
            after = next;
        }
    }

    private canManage(guild: DiscordGuild) {
        return (
            guild.owner ||
            (BigInt(guild.permissions ?? 0) & (administrator | manageGuild)) !==
                0n
        );
    }

    private async channelPermissions(token: string, guildId: string) {
        const guild = (await this.guilds(token)).find(
            (candidate) => candidate.id === guildId,
        );
        if (!guild || !this.canManage(guild)) throw inaccessibleTarget();
        const bot = await this.discord.getUser();
        const elevated =
            guild.owner ||
            (BigInt(guild.permissions ?? 0) & administrator) !== 0n;
        const [botMember, roles, user] = await Promise.all([
            this.discord.getGuildMember(guildId, bot.id),
            this.discord.getGuildRoles(guildId),
            elevated ? undefined : this.discord.getUser(token),
        ]);
        const canBotUse = this.hasChannelPermissions(
            guildId,
            bot.id,
            botMember.roles,
            roles,
        );
        const author =
            user && (await this.discord.getGuildMember(guildId, user.id));
        const canAuthorUse =
            user &&
            author &&
            this.hasChannelPermissions(guildId, user.id, author.roles, roles);
        return (channel: DiscordChannel, sends: boolean) =>
            channelCanBeUsed(channel) &&
            canBotUse(channel, sends) &&
            (!canAuthorUse || canAuthorUse(channel, sends));
    }

    private hasChannelPermissions(
        guildId: string,
        userId: string,
        roleIds: string[],
        roles: DiscordRole[],
    ) {
        const memberRoles = new Set(roleIds);
        const base = roles.reduce(
            (mask, role) =>
                role.id === guildId || memberRoles.has(role.id)
                    ? mask | BigInt(role.permissions)
                    : mask,
            0n,
        );
        return (channel: DiscordChannel, sends: boolean) => {
            if (base & administrator) return true;
            const overwrites = channel.permission_overwrites ?? [];
            let permissions = applyOverwrite(
                base,
                overwrites.find(
                    (entry) => entry.type === 0 && entry.id === guildId,
                ),
            );
            let allow = 0n;
            let deny = 0n;
            for (const entry of overwrites) {
                if (
                    entry.type === 0 &&
                    entry.id !== guildId &&
                    memberRoles.has(entry.id)
                ) {
                    allow |= BigInt(entry.allow);
                    deny |= BigInt(entry.deny);
                }
            }
            permissions = applyOverwrite(
                (permissions & ~deny) | allow,
                overwrites.find(
                    (entry) => entry.type === 1 && entry.id === userId,
                ),
            );
            const required = sends ? viewChannel | sendMessages : viewChannel;
            return (permissions & required) === required;
        };
    }

    private stateKey(state: string) {
        return statePrefix + createHash('sha256').update(state).digest('hex');
    }

    private returnUrl(
        destination: Destination,
        service: ServiceId,
        result: string,
        reason?: string,
    ) {
        const target =
            destination === 'web'
                ? process.env.WEB_ORIGIN
                : process.env.MOBILE_ORIGIN;
        if (!target)
            throw new BadRequestException(
                'The requested return destination is not configured',
            );
        const url = new URL(target);
        url.searchParams.set('serviceId', service);
        url.searchParams.set('result', result);
        if (reason) url.searchParams.set('reason', reason);
        return url.href;
    }
}
