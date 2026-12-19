import { ComponentError } from '../component.js';
import {
    jsonContentType,
    maxRateLimitRetries,
    maxRetryAfterSeconds,
    millisecondsPerSecond,
} from '../constants.js';
import type {
    DiscordChannel,
    DiscordGuild,
    DiscordMessage,
    DiscordRole,
    DiscordUser,
} from './discord.types.js';

const apiBase = 'https://discord.com/api/v10';

type Fetch = typeof fetch;

export class DiscordRestClient {
    constructor(
        private readonly botToken: string,
        private readonly fetchFn: Fetch = fetch,
        private readonly sleep = (ms: number) =>
            new Promise<void>((resolve) => setTimeout(resolve, ms)),
        private readonly now = () => Date.now(),
    ) {}

    getChannel(channelId: string) {
        return this.request<DiscordChannel>(
            'GET',
            `/channels/${encodeURIComponent(channelId)}`,
        );
    }

    createMessage(channelId: string, content: string) {
        return this.request<DiscordMessage>(
            'POST',
            `/channels/${encodeURIComponent(channelId)}/messages`,
            // Substituted values must not ping @everyone, roles or users.
            { content, allowed_mentions: { parse: [] } },
        );
    }

    getUser(token?: string) {
        return this.request<DiscordUser>('GET', '/users/@me', undefined, token);
    }

    listUserGuilds(token?: string, after?: string) {
        const query = new URLSearchParams({
            limit: '200',
            ...(after && { after }),
        });
        return this.request<DiscordGuild[]>(
            'GET',
            `/users/@me/guilds?${query}`,
            undefined,
            token,
        );
    }

    listGuildChannels(guildId: string) {
        return this.request<DiscordChannel[]>(
            'GET',
            `/guilds/${encodeURIComponent(guildId)}/channels`,
        );
    }

    getGuildRoles(guildId: string) {
        return this.request<DiscordRole[]>(
            'GET',
            `/guilds/${encodeURIComponent(guildId)}/roles`,
        );
    }

    getGuildMember(guildId: string, userId: string) {
        return this.request<{ roles: string[] }>(
            'GET',
            `/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`,
        );
    }

    private async request<T>(
        method: string,
        path: string,
        body?: unknown,
        userToken?: string,
    ) {
        if (!userToken && !this.botToken) {
            throw new ComponentError(
                'DISCORD_BOT_NOT_CONFIGURED',
                'The Discord bot is not configured on this server',
            );
        }
        for (let attempt = 0; ; attempt++) {
            let response: Response;
            try {
                response = await this.fetchFn(`${apiBase}${path}`, {
                    method,
                    headers: {
                        Authorization: userToken
                            ? `Bearer ${userToken}`
                            : `Bot ${this.botToken}`,
                        ...(body !== undefined && jsonContentType),
                    },
                    body: body === undefined ? undefined : JSON.stringify(body),
                    signal: AbortSignal.timeout(8_000),
                });
            } catch {
                throw new ComponentError(
                    'DISCORD_UNREACHABLE',
                    'Discord could not be reached',
                );
            }

            if (response.ok) return (await response.json()) as T;

            if (isRateLimited(response)) {
                const retryAfter = retryAfterSeconds(response, this.now());
                if (
                    attempt < maxRateLimitRetries &&
                    retryAfter !== undefined &&
                    retryAfter <= maxRetryAfterSeconds
                ) {
                    await this.sleep(retryAfter * millisecondsPerSecond);
                    continue;
                }
                throw new ComponentError(
                    'DISCORD_RATE_LIMITED',
                    'Discord rate limit exceeded',
                );
            }

            if (response.status === 401 && userToken) {
                throw new ComponentError(
                    'DISCORD_TOKEN_REJECTED',
                    'The Discord connection was revoked or expired',
                );
            }
            throw errorForStatus(response.status);
        }
    }
}

function isRateLimited(response: Response) {
    return response.status === 429;
}

function retryAfterSeconds(response: Response, now: number) {
    const retryAfter = response.headers.get('retry-after');
    const reset = response.headers.get('x-ratelimit-reset');
    const seconds =
        retryAfter !== null
            ? Number(retryAfter)
            : reset !== null
              ? Number(reset) - Math.floor(now / millisecondsPerSecond)
              : Number.NaN;
    return Number.isFinite(seconds) ? Math.max(seconds, 0) : undefined;
}

function errorForStatus(status: number) {
    switch (status) {
        case 401:
            return new ComponentError(
                'DISCORD_BOT_UNAUTHORIZED',
                'The Discord bot token was rejected',
            );
        case 403:
            return new ComponentError(
                'DISCORD_MISSING_PERMISSIONS',
                'The bot lacks access to this channel',
            );
        case 404:
            return new ComponentError(
                'DISCORD_CHANNEL_NOT_FOUND',
                'The channel does not exist or the bot left the server',
            );
        default:
            return new ComponentError(
                'DISCORD_REQUEST_FAILED',
                `Discord returned status ${status}`,
            );
    }
}
