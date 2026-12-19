import { ComponentError } from '../component.js';
import { messagePosted } from './actions/message-posted.js';
import { DiscordRestClient } from './discord.rest.js';
import type { DiscordMessageEvent } from './discord.types.js';
import {
    maxMessageLength,
    sendMessage,
    truncateMessage,
} from './reactions/send-message.js';

const params = { guild_id: 'g1', channel_id: 'c1' };

function event(overrides: Partial<DiscordMessageEvent['message']> = {}) {
    return {
        channelName: 'bugs',
        message: {
            id: 'm1',
            guild_id: 'g1',
            channel_id: 'c1',
            type: 0,
            content: 'Critical crash on login',
            timestamp: '2026-12-17T10:00:00.000Z',
            author: { id: 'u1', username: 'alice', global_name: 'Alice' },
            ...overrides,
        },
    };
}

function json(status: number, body: unknown, headers = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers },
    });
}

describe('discord.message_posted', () => {
    it('publishes the declared outputs with a stable event key', () => {
        const match = messagePosted.match(event(), params);
        expect(match).toEqual({
            eventKey: 'discord.message_posted:m1',
            outputs: {
                message_id: 'm1',
                content: 'Critical crash on login',
                author_name: 'Alice',
                author_id: 'u1',
                channel_name: 'bugs',
                url: 'https://discord.com/channels/g1/c1/m1',
                posted_at: '2026-12-17T10:00:00.000Z',
            },
        });
        expect(Object.keys(match!.outputs)).toEqual(messagePosted.outputs);
    });

    it('ignores other channels, servers, DMs and system messages', () => {
        expect(messagePosted.match(event({ channel_id: 'c2' }), params)).toBe(
            undefined,
        );
        expect(messagePosted.match(event({ guild_id: 'g2' }), params)).toBe(
            undefined,
        );
        expect(
            messagePosted.match(event({ guild_id: undefined }), params),
        ).toBe(undefined);
        expect(messagePosted.match(event({ type: 7 }), params)).toBe(undefined);
    });

    it('applies the optional contains filter without case', () => {
        expect(
            messagePosted.match(event(), { ...params, contains: 'CRASH' }),
        ).toBeDefined();
        expect(
            messagePosted.match(event(), { ...params, contains: 'deploy' }),
        ).toBe(undefined);
    });
});

describe('discord.send_message', () => {
    it('checks the channel guild then posts without mentions', async () => {
        const fetchFn = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                json(200, { id: 'c1', type: 0, guild_id: 'g1' }),
            )
            .mockResolvedValueOnce(json(200, { id: 'm9' }));
        const rest = new DiscordRestClient('token', fetchFn);

        const outputs = await sendMessage.execute(
            { ...params, content: 'Hello @everyone' },
            { rest },
        );

        expect(outputs).toEqual({
            message_id: 'm9',
            url: 'https://discord.com/channels/g1/c1/m9',
        });
        const [url, init] = fetchFn.mock.calls[1];
        expect(url).toBe('https://discord.com/api/v10/channels/c1/messages');
        expect(init?.headers).toMatchObject({ Authorization: 'Bot token' });
        expect(JSON.parse(init?.body as string)).toEqual({
            content: 'Hello @everyone',
            allowed_mentions: { parse: [] },
        });
    });

    it('refuses a channel from another server', async () => {
        const fetchFn = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                json(200, { id: 'c1', type: 0, guild_id: 'g2' }),
            );
        const rest = new DiscordRestClient('token', fetchFn);

        await expect(
            sendMessage.execute({ ...params, content: 'hi' }, { rest }),
        ).rejects.toMatchObject({ code: 'DISCORD_CHANNEL_NOT_IN_GUILD' });
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('fails with MISSING_REQUIRED_PARAM on empty content', async () => {
        const rest = new DiscordRestClient('token', vi.fn<typeof fetch>());
        await expect(
            sendMessage.execute({ ...params, content: '  ' }, { rest }),
        ).rejects.toMatchObject({ code: 'MISSING_REQUIRED_PARAM' });
    });

    it('truncates to the Discord limit without splitting emoji', () => {
        expect(truncateMessage('short')).toBe('short');
        const long = truncateMessage('a'.repeat(3000));
        expect(long).toHaveLength(maxMessageLength);
        expect(long.endsWith('…')).toBe(true);
        const emoji = truncateMessage(`${'a'.repeat(1998)}😀😀`);
        expect(emoji).toBe(`${'a'.repeat(1998)}…`);
    });
});

describe('DiscordRestClient', () => {
    it('waits for retry-after on a rate limit and retries', async () => {
        const sleep = vi.fn(async () => {});
        const fetchFn = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(json(429, {}, { 'Retry-After': '2' }))
            .mockResolvedValueOnce(json(200, { id: 'm1' }));
        const rest = new DiscordRestClient('token', fetchFn, sleep);

        await expect(rest.createMessage('c1', 'hi')).resolves.toEqual({
            id: 'm1',
        });
        expect(sleep).toHaveBeenCalledWith(2000);
    });

    it('gives up when the rate limit resets too late', async () => {
        const fetchFn = vi
            .fn<typeof fetch>()
            .mockResolvedValue(json(429, {}, { 'X-RateLimit-Reset': '4000' }));
        const rest = new DiscordRestClient(
            'token',
            fetchFn,
            vi.fn(),
            () => 1_000_000,
        );

        await expect(rest.createMessage('c1', 'hi')).rejects.toMatchObject({
            code: 'DISCORD_RATE_LIMITED',
        });
    });

    it('maps provider errors to public codes', async () => {
        const rest = new DiscordRestClient(
            'token',
            vi.fn<typeof fetch>().mockResolvedValue(json(403, {})),
        );
        const error = await rest.getChannel('c1').catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ComponentError);
        expect(error).toMatchObject({ code: 'DISCORD_MISSING_PERMISSIONS' });
    });
});
