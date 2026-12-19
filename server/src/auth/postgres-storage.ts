import { setTimeout as wait } from 'node:timers/promises';
import type { SecondaryStorage } from 'better-auth';
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';

export function postgresStorage(prisma: PrismaClient): SecondaryStorage {
    const namespaced = (key: string) => `better-auth:${key}`;
    const activeKey = (key: string) => ({
        key: namespaced(key),
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    });

    return {
        async get(key) {
            const state = await prisma.authState.findUnique({
                where: activeKey(key),
                select: { value: true },
            });
            return state?.value ?? null;
        },
        async set(key, value, ttl) {
            const expiresAt =
                ttl === undefined ? null : new Date(Date.now() + ttl * 1000);
            await prisma.authState.upsert({
                where: { key: namespaced(key) },
                create: { key: namespaced(key), value, expiresAt },
                update: { value, expiresAt },
            });
        },
        async delete(key) {
            await prisma.authState.deleteMany({
                where: { key: namespaced(key) },
            });
        },
        async getAndDelete(key) {
            try {
                const { value } = await prisma.authState.delete({
                    where: activeKey(key),
                    select: { value: true },
                });
                return value;
            } catch (error) {
                if (
                    error instanceof Prisma.PrismaClientKnownRequestError &&
                    error.code === 'P2025'
                ) {
                    return null;
                }
                throw error;
            }
        },
        async increment(key, ttl) {
            const storageKey = namespaced(key);
            const deadline = Date.now() + 5000;

            do {
                const state = await prisma.authState.findUnique({
                    where: { key: storageKey },
                });
                const now = Date.now();
                const expired =
                    state?.expiresAt && state.expiresAt.getTime() <= now;
                const count = state && !expired ? BigInt(state.value) + 1n : 1n;
                const expiresAt =
                    (!expired && state?.expiresAt) ||
                    new Date(now + ttl * 1000);
                const data = { value: count.toString(), expiresAt };

                // Keep the existing expiry window and retry when another request wins the write.
                const result = state
                    ? await prisma.authState.updateMany({
                          where: {
                              key: storageKey,
                              value: state.value,
                              expiresAt: state.expiresAt,
                          },
                          data,
                      })
                    : await prisma.authState.createMany({
                          data: { key: storageKey, ...data },
                          skipDuplicates: true,
                      });

                if (result.count === 1) return Number(count);
                await wait(5 + Math.random() * 15);
            } while (Date.now() < deadline);

            throw new Error(
                'Timed out updating the authentication rate-limit counter',
            );
        },
    };
}
