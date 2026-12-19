import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { prisma } from '../../auth/auth.js';
import { ComponentError } from '../component.js';
import type { ServiceId } from '../registry.js';

export interface Credentials {
    token: string;
    refreshToken?: string;
    expiresAt?: number;
    refreshExpiresAt?: number;
}

export function hasFreshToken(credentials: Credentials) {
    return (
        credentials.expiresAt === undefined ||
        credentials.expiresAt > Date.now()
    );
}

export function canRefreshToken(
    credentials?: Credentials,
): credentials is Credentials & { refreshToken: string } {
    return (
        Boolean(credentials?.refreshToken) &&
        (credentials?.refreshExpiresAt === undefined ||
            credentials.refreshExpiresAt > Date.now())
    );
}

export function hasUsableCredentials(credentials?: Credentials) {
    return (
        credentials !== undefined &&
        (hasFreshToken(credentials) || canRefreshToken(credentials))
    );
}

export interface ServiceConnection {
    id: string;
    serviceId: ServiceId;
    providerAccountId: string;
    accountLabel: string;
    scopes: string[];
    credentials?: Credentials;
}

type Connections = Partial<Record<ServiceId, ServiceConnection>>;

export const connectionOwnerFields = {
    banned: true,
    banExpires: true,
    serviceConnectionsEnvelope: true,
} as const;

export function accountIsBanned(owner: {
    banned: boolean | null;
    banExpires: Date | null;
}) {
    return owner.banned && (!owner.banExpires || owner.banExpires > new Date());
}

function encryptionKey() {
    const key = Buffer.from(
        process.env.SERVICE_CONNECTIONS_KEY ?? '',
        'base64',
    );
    if (key.length !== 32) {
        throw new ComponentError(
            'CONNECTIONS_NOT_CONFIGURED',
            'Set SERVICE_CONNECTIONS_KEY to a base64-encoded 32-byte key',
        );
    }
    return key;
}

export function seal(value: unknown, context: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
    cipher.setAAD(Buffer.from(context));
    const data = Buffer.concat([
        cipher.update(JSON.stringify(value)),
        cipher.final(),
    ]);
    return [
        'v1',
        iv.toString('base64url'),
        cipher.getAuthTag().toString('base64url'),
        data.toString('base64url'),
    ].join('.');
}

export function unseal<T>(envelope: string, context: string): T {
    const key = encryptionKey();
    try {
        const [version, iv, tag, data] = envelope.split('.');
        if (version !== 'v1' || !iv || !tag || !data) throw new Error();
        const authTag = Buffer.from(tag, 'base64url');
        if (authTag.length !== 16) throw new Error();
        const decipher = createDecipheriv(
            'aes-256-gcm',
            key,
            Buffer.from(iv, 'base64url'),
            { authTagLength: 16 },
        );
        decipher.setAAD(Buffer.from(context));
        decipher.setAuthTag(authTag);
        return JSON.parse(
            Buffer.concat([
                decipher.update(Buffer.from(data, 'base64url')),
                decipher.final(),
            ]).toString(),
        ) as T;
    } catch {
        throw new ComponentError(
            'CONNECTION_UNAVAILABLE',
            'Stored connection credentials could not be read',
        );
    }
}

export function readConnections(
    userId: string,
    envelope: string | null,
): Connections {
    return envelope
        ? unseal<Connections>(envelope, `connections:${userId}`)
        : {};
}

export async function editConnections<T>(
    userId: string,
    edit: (connections: Connections) => T | Promise<T>,
) {
    return prisma.$transaction(
        async (transaction) => {
            // A refresh can rotate the provider token, so serialize it with edits and disconnects.
            await transaction.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
            const owner = await transaction.user.findUnique({
                where: { id: userId },
                select: connectionOwnerFields,
            });
            if (!owner || accountIsBanned(owner)) {
                throw new ComponentError(
                    'CONNECTION_UNAVAILABLE',
                    'The AREA account is unavailable',
                );
            }
            const connections = readConnections(
                userId,
                owner.serviceConnectionsEnvelope,
            );
            const before = JSON.stringify(connections);
            const result = await edit(connections);
            if (before !== JSON.stringify(connections)) {
                await transaction.user.update({
                    where: { id: userId },
                    data: {
                        serviceConnectionsEnvelope: Object.keys(connections)
                            .length
                            ? seal(connections, `connections:${userId}`)
                            : null,
                    },
                });
            }
            return result;
        },
        { timeout: 15_000 },
    );
}
