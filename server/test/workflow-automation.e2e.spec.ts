import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { prisma as PrismaClientInstance } from '../src/auth/auth.js';
import {
    DiscordGateway,
    type DiscordMessageListener,
} from '../src/services/discord/discord.gateway.js';
import type { WorkflowEngine } from '../src/workflows/workflow-engine.service.js';

const databaseUrl = process.env.WORKFLOW_TEST_DATABASE_URL;
const githubIssues: Record<string, unknown>[] = [];
const effects: unknown[] = [];
const userIds: string[] = [];
let discordListener: DiscordMessageListener | undefined;
let githubRevoked = false;
const guild = '123';
const channel = '456';
const repository = 'team/area';
const api = 'http://localhost:3000';
const web = 'http://localhost:5173';

function jsonBody(options?: RequestInit): unknown {
    if (typeof options?.body !== 'string')
        throw new Error('Expected a JSON body');
    return JSON.parse(options.body);
}

async function providerFetch(
    input: string | URL | Request,
    options?: RequestInit,
) {
    const url = new URL(input instanceof Request ? input.url : input);
    const path = url.pathname;
    if (path === '/login/oauth/access_token') {
        const params = options?.body;
        if (!(params instanceof URLSearchParams))
            throw new Error('Expected OAuth form');
        expect(params.get('code_verifier')).toBeTruthy();
        return Response.json({
            access_token: 'github-credential',
            scope: 'repo',
        });
    }
    if (path === '/api/oauth2/token') {
        return Response.json({
            access_token: 'discord-user-credential',
            expires_in: 3600,
            scope: 'identify guilds bot',
        });
    }
    if (path === '/api/oauth2/token/revoke')
        return new Response(null, { status: 204 });
    if (path === '/user') return Response.json({ id: 8, login: 'test-github' });
    if (path === '/user/repos')
        return githubRevoked
            ? Response.json({}, { status: 401 })
            : Response.json([{ full_name: repository }]);
    if (path === `/repos/${repository}`)
        return Response.json({ permissions: { push: true }, has_issues: true });
    if (path === `/repos/${repository}/issues`) {
        const since = url.searchParams.get('since');
        return Response.json(
            githubIssues.filter(
                ({ created_at }) =>
                    typeof created_at === 'string' &&
                    (!since || created_at > since),
            ),
        );
    }
    if (path.endsWith('/labels')) {
        effects.push({ github: jsonBody(options), path });
        return Response.json([{ id: 1, name: 'triage' }]);
    }
    if (path.endsWith('/users/@me/guilds'))
        return Response.json([{ id: guild, name: 'Test guild', owner: true }]);
    if (path.endsWith('/users/@me')) {
        const headers = new Headers(options?.headers);
        return headers.get('authorization')?.startsWith('Bot ')
            ? Response.json({ id: 'bot', username: 'test-bot' })
            : Response.json({ id: 'discord-user', username: 'test-discord' });
    }
    if (path.endsWith('/roles'))
        return Response.json([{ id: guild, permissions: '3072' }]);
    if (path.endsWith('/members/bot')) return Response.json({ roles: [] });
    const textChannel = {
        id: channel,
        guild_id: guild,
        name: 'workflows',
        type: 0,
    };
    if (path.endsWith(`/guilds/${guild}/channels`))
        return Response.json([textChannel]);
    if (path.endsWith(`/channels/${channel}`))
        return Response.json(textChannel);
    if (path.endsWith('/messages')) {
        effects.push({ discord: jsonBody(options) });
        return Response.json({ id: 'sent-message' });
    }
    throw new Error(`Unexpected fixture request: ${url.host}${path}`);
}

describe.skipIf(!databaseUrl)(
    'workflow automation with GitHub and Discord',
    () => {
        let app: INestApplication<App>;
        let engine: WorkflowEngine;
        let prisma: typeof PrismaClientInstance;
        let cookie: string;

        beforeAll(async () => {
            vi.stubEnv('DATABASE_URL', databaseUrl);
            vi.stubEnv('BETTER_AUTH_URL', api);
            vi.stubEnv('WEB_ORIGIN', web);
            vi.stubEnv(
                'BETTER_AUTH_SECRET',
                'workflow-tests-only-abcde12345-12345',
            );
            vi.stubEnv('SMTP_URL', 'smtp://127.0.0.1:1025');
            vi.stubEnv('SMTP_FROM', 'no-reply@example.test');
            vi.stubEnv('GOOGLE_CLIENT_ID', '');
            vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
            vi.stubEnv('GITHUB_CLIENT_ID', 'github-test');
            vi.stubEnv('GITHUB_CLIENT_SECRET', 'github-test-secret');
            vi.stubEnv('DISCORD_CLIENT_ID', 'discord-test');
            vi.stubEnv('DISCORD_CLIENT_SECRET', 'discord-test-secret');
            vi.stubEnv('DISCORD_BOT_TOKEN', 'discord-test-bot');
            vi.stubEnv(
                'SERVICE_CONNECTIONS_KEY',
                randomBytes(32).toString('base64'),
            );
            vi.stubGlobal('fetch', providerFetch);
            const { AppModule } = await import('../src/app.module.js');
            const authModule = await import('../src/auth/auth.js');
            const { WorkflowEngine } =
                await import('../src/workflows/workflow-engine.service.js');
            prisma = authModule.prisma;
            if (authModule.auth.options.emailVerification) {
                authModule.auth.options.emailVerification.sendVerificationEmail =
                    async () => {};
            }
            const module = await Test.createTestingModule({
                imports: [AppModule],
            })
                .overrideProvider(DiscordGateway)
                .useValue({
                    onMessage(listener: DiscordMessageListener) {
                        discordListener = listener;
                        return () => {
                            discordListener = undefined;
                        };
                    },
                })
                .compile();
            app = module.createNestApplication({ bodyParser: false });
            await app.init();
            engine = module.get(WorkflowEngine);
            const client = request(app.getHttpServer());
            const username = 'flow_' + randomBytes(6).toString('hex');
            const email = username + '@example.test';
            const password = 'workflow-test-only-password';
            const signup = await client
                .post('/api/auth/sign-up/email')
                .set('Origin', web)
                .send({ name: username, email, username, password })
                .expect(200);
            const userId = signup.body.user.id as string;
            userIds.push(userId);
            await prisma.user.update({
                where: { id: userId },
                data: { emailVerified: true },
            });
            const login = await client
                .post('/api/auth/sign-in/username')
                .set('Origin', web)
                .send({ username, password })
                .expect(200);
            const cookies = login.get('Set-Cookie');
            cookie = (Array.isArray(cookies) ? cookies : [cookies ?? ''])
                .map((value) => value.split(';')[0])
                .join('; ');
            expect(cookie).toBeTruthy();
        }, 20_000);

        afterAll(async () => {
            try {
                await app?.close();
                if (prisma && userIds.length) {
                    await prisma.workflowRun.deleteMany({
                        where: { workflow: { userId: { in: userIds } } },
                    });
                    await prisma.workflow.deleteMany({
                        where: { userId: { in: userIds } },
                    });
                    await prisma.user.deleteMany({
                        where: { id: { in: userIds } },
                    });
                }
            } finally {
                await prisma?.$disconnect();
                vi.unstubAllEnvs();
                vi.unstubAllGlobals();
                vi.restoreAllMocks();
            }
        });

        it('connects both providers and executes and deduplicates workflows in both directions', async () => {
            const client = request(app.getHttpServer());
            await client.get('/services').expect(401);
            const catalog = await client
                .get('/services')
                .set('Cookie', cookie)
                .expect(200);
            expect(
                catalog.body.services.map(({ id }: { id: string }) => id),
            ).toEqual(['github', 'discord']);

            for (const service of ['github', 'discord']) {
                const authorize = await client
                    .post(`/services/${service}/connections/authorize`)
                    .set('Cookie', cookie)
                    .send({ returnTo: 'web' })
                    .expect(200);
                const state = new URL(
                    authorize.body.authorizationUrl as string,
                ).searchParams.get('state');
                expect(state).toBeTruthy();
                const callback = `/services/${service}/connections/callback?state=${state}&code=provider-code`;
                const connected = await client.get(callback).expect(303);
                expect(
                    new URL(connected.get('Location') ?? '').searchParams.get(
                        'result',
                    ),
                ).toBe('connected');
                await client.get(callback).expect(400);
            }

            const list = await client
                .get('/connections')
                .set('Cookie', cookie)
                .expect(200);
            const connections = list.body as {
                serviceId: string;
                id: string;
                status: string;
            }[];
            const githubId = connections.find(
                ({ serviceId }) => serviceId === 'github',
            )!.id;
            const discordId = connections.find(
                ({ serviceId }) => serviceId === 'discord',
            )!.id;
            expect(
                connections.every(({ status }) => status === 'connected'),
            ).toBe(true);
            expect(list.text).not.toContain('github-credential');
            const stored = await prisma.user.findUniqueOrThrow({
                where: { id: userIds[0] },
            });
            expect(stored.serviceConnectionsEnvelope).toBeTruthy();
            expect(stored.serviceConnectionsEnvelope).not.toContain(
                'github-credential',
            );

            await client
                .get(`/connections/${githubId}/options/repositories`)
                .set('Cookie', cookie)
                .expect(200, {
                    items: [{ value: repository, label: repository }],
                    nextCursor: null,
                });
            await client
                .get(`/connections/${discordId}/options/guilds`)
                .set('Cookie', cookie)
                .expect(200, {
                    items: [{ value: guild, label: 'Test guild' }],
                    nextCursor: null,
                });
            await client
                .get(`/connections/${discordId}/options/channels`)
                .set('Cookie', cookie)
                .query({ guildId: guild })
                .expect(200, {
                    items: [{ value: channel, label: 'workflows' }],
                    nextCursor: null,
                });

            const addLabel = {
                id: 'label',
                type: 'reaction',
                componentId: 'github.add_label',
                connectionId: githubId,
                params: { repository, number: 42, label: 'triage' },
            };
            const sendMessage = {
                id: 'notify',
                type: 'reaction',
                componentId: 'discord.send_message',
                connectionId: discordId,
                params: {
                    guild_id: guild,
                    channel_id: channel,
                    content: '{{ trigger.title }}',
                },
            };
            const trigger = {
                id: 'trigger',
                componentId: 'github.issue_opened',
                connectionId: githubId,
                params: { repository },
            };
            const steps = [
                {
                    type: 'condition',
                    predicate: {
                        operator: 'contains',
                        input: '{{ trigger.labels }}',
                        value: 'critical',
                    },
                    whenTrue: [addLabel, sendMessage],
                    whenFalse: [],
                },
            ];
            await client
                .post('/workflows')
                .set('Cookie', cookie)
                .send({
                    name: 'Mismatched connection',
                    graph: {
                        trigger: { ...trigger, connectionId: discordId },
                        steps,
                    },
                })
                .expect(422);
            const saved = await client
                .post('/workflows')
                .set('Cookie', cookie)
                .send({ name: 'Issue triage', graph: { trigger, steps } })
                .expect(201);
            const path = `/workflows/${saved.body.id as string}`;
            const activation = await client
                .patch(path)
                .set('Cookie', cookie)
                .send({ enabled: true })
                .expect(200);
            expect(activation.body.status).toBe('active');

            const openedAt = new Date().toISOString();
            // The issue exists before this poll but GitHub exposes it afterward.
            await delay(1_250);
            await engine.pollGitHub();

            const issue = {
                number: 42,
                title: 'Bug from GitHub',
                user: { login: 'reporter' },
                html_url: 'https://example.test/issue',
                labels: [{ name: 'critical' }],
            };
            githubIssues.push(
                { ...issue, id: 1, created_at: new Date(0).toISOString() },
                { ...issue, id: 2, created_at: openedAt },
                {
                    ...issue,
                    id: 3,
                    labels: [],
                    created_at: new Date().toISOString(),
                },
            );
            const history = await vi.waitFor(
                async () => {
                    const response = await client
                        .get(path + '/runs')
                        .set('Cookie', cookie)
                        .expect(200);
                    expect(response.body).toHaveLength(2);
                    for (const run of response.body as { status: string }[]) {
                        expect(run.status).toBe('succeeded');
                    }
                    return response;
                },
                { timeout: 12_000, interval: 100 },
            );
            expect(history.body).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        branch: true,
                        status: 'succeeded',
                        reactions: [
                            expect.objectContaining({
                                nodeId: 'label',
                                status: 'succeeded',
                            }),
                            expect.objectContaining({
                                nodeId: 'notify',
                                status: 'succeeded',
                            }),
                        ],
                    }),
                    expect.objectContaining({
                        branch: false,
                        status: 'succeeded',
                        reactions: [],
                    }),
                ]),
            );
            expect(effects).toEqual([
                {
                    github: { labels: ['triage'] },
                    path: '/repos/team/area/issues/42/labels',
                },
                {
                    discord: {
                        content: 'Bug from GitHub',
                        allowed_mentions: { parse: [] },
                    },
                },
            ]);

            await engine.pollGitHub();
            await engine.processQueue();
            const deduplicated = await client
                .get(path + '/runs')
                .set('Cookie', cookie)
                .expect(200);
            expect(deduplicated.body).toHaveLength(2);

            await client
                .patch(path)
                .set('Cookie', cookie)
                .send({ enabled: false })
                .expect(200);
            githubIssues.push({
                ...issue,
                id: 4,
                created_at: new Date().toISOString(),
            });
            await engine.pollGitHub();
            await engine.processQueue();
            expect(effects).toHaveLength(2);

            const reverse = await client
                .post('/workflows')
                .set('Cookie', cookie)
                .send({
                    name: 'Label from Discord',
                    graph: {
                        trigger: {
                            id: 'trigger',
                            componentId: 'discord.message_posted',
                            connectionId: discordId,
                            params: {
                                guild_id: guild,
                                channel_id: channel,
                                contains: 'label',
                            },
                        },
                        steps: [addLabel],
                    },
                })
                .expect(201);
            const reversePath = `/workflows/${reverse.body.id as string}`;
            await client
                .patch(reversePath)
                .set('Cookie', cookie)
                .send({ enabled: true })
                .expect(200);
            const event = {
                channelName: 'workflows',
                message: {
                    id: 'm1',
                    channel_id: channel,
                    guild_id: guild,
                    type: 0,
                    content: 'label the issue',
                    timestamp: new Date().toISOString(),
                    author: { id: 'other', username: 'tester' },
                },
            };
            expect(discordListener).toBeTypeOf('function');
            await Promise.all([
                discordListener!(event),
                discordListener!(event),
            ]);
            await vi.waitFor(
                async () => {
                    const response = await client
                        .get(reversePath + '/runs')
                        .set('Cookie', cookie)
                        .expect(200);
                    expect(response.body).toHaveLength(1);
                    expect(response.body[0].status).toBe('succeeded');
                    expect(effects).toHaveLength(3);
                },
                { timeout: 6_000, interval: 100 },
            );

            githubRevoked = true;
            await client
                .get(`/connections/${githubId}/options/repositories`)
                .set('Cookie', cookie)
                .expect(409);
            const blocked = await client
                .get(reversePath)
                .set('Cookie', cookie)
                .expect(200);
            expect(blocked.body.status).toBe('blocked');
            await client
                .delete(`/connections/${discordId}`)
                .set('Cookie', cookie)
                .expect(204);
            const remaining = await client
                .get('/connections')
                .set('Cookie', cookie)
                .expect(200);
            expect(remaining.body).toMatchObject([
                { serviceId: 'github', status: 'expired' },
            ]);
        }, 30_000);
    },
);
