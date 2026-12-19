import { messagePostedIntents } from './actions/message-posted.js';
import { DiscordGateway, type GatewaySocket } from './discord.gateway.js';
import { DiscordRestClient } from './discord.rest.js';
import type { DiscordMessage } from './discord.types.js';

class FakeSocket implements GatewaySocket {
    onmessage: GatewaySocket['onmessage'] = null;
    onclose: GatewaySocket['onclose'] = null;
    onerror: GatewaySocket['onerror'] = null;
    sent: { op: number; d: any }[] = [];
    closedWith?: number;

    constructor(readonly url: string) {}

    send(data: string) {
        this.sent.push(JSON.parse(data));
    }

    close(code?: number) {
        this.closedWith = code;
    }

    receive(op: number, d: unknown, t: string | null = null, s?: number) {
        this.onmessage?.({ data: JSON.stringify({ op, d, t, s }) });
    }

    dispatch(t: string, d: unknown, s = 1) {
        this.receive(0, d, t, s);
    }
}

function message(overrides: Partial<DiscordMessage> = {}): DiscordMessage {
    return {
        id: 'm1',
        guild_id: 'g1',
        channel_id: 'c1',
        type: 0,
        content: 'hello',
        timestamp: '2026-12-19T10:00:00.000Z',
        author: { id: 'u1', username: 'alice' },
        ...overrides,
    };
}

const gateways: DiscordGateway[] = [];

function setup(token = 'token') {
    const sockets: FakeSocket[] = [];
    const fetchFn = vi.fn<typeof fetch>();
    const rest = new DiscordRestClient(token, fetchFn);
    const gateway = new DiscordGateway(
        token,
        rest,
        (url) => {
            const socket = new FakeSocket(url);
            sockets.push(socket);
            return socket;
        },
        () => 0.5,
    );
    gateways.push(gateway);
    const latest = () => sockets[sockets.length - 1];
    return { gateway, sockets, latest, fetchFn };
}

function ready(socket: FakeSocket) {
    socket.receive(10, { heartbeat_interval: 1000 });
    socket.dispatch('READY', {
        session_id: 'sess',
        resume_gateway_url: 'wss://resume.discord.gg',
        user: { id: 'bot', username: 'AREA' },
    });
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
    vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
});

afterEach(() => {
    gateways.splice(0).forEach((gateway) => gateway.stop());
    vi.useRealTimers();
});

describe('DiscordGateway', () => {
    it('does not connect without a bot token', () => {
        const { gateway, sockets } = setup('');
        gateway.start();
        expect(sockets).toHaveLength(0);
    });

    it('identifies with the message intents after hello', () => {
        const { gateway, latest } = setup();
        gateway.start();
        expect(latest().url).toBe(
            'wss://gateway.discord.gg/?v=10&encoding=json',
        );

        latest().receive(10, { heartbeat_interval: 1000 });
        expect(latest().sent[0]).toMatchObject({
            op: 2,
            d: { token: 'token', intents: messagePostedIntents },
        });
    });

    it('heartbeats with the last sequence and reconnects when not acked', () => {
        const { gateway, sockets, latest } = setup();
        gateway.start();
        ready(latest());
        latest().dispatch('GUILD_CREATE', { channels: [] }, 7);

        vi.advanceTimersByTime(500);
        expect(latest().sent.at(-1)).toEqual({ op: 1, d: 7 });
        latest().receive(11, null);

        vi.advanceTimersByTime(1000);
        expect(latest().sent.filter((p) => p.op === 1)).toHaveLength(2);

        vi.advanceTimersByTime(1000);
        expect(sockets[0].closedWith).toBe(4000);
        vi.advanceTimersByTime(1000);
        expect(sockets).toHaveLength(2);
    });

    it('resumes the session on the resume url after a drop', () => {
        const { gateway, sockets, latest } = setup();
        gateway.start();
        ready(latest());
        latest().dispatch('GUILD_CREATE', { channels: [] }, 3);

        latest().onclose?.({ code: 1006 });
        vi.advanceTimersByTime(1000);

        expect(sockets).toHaveLength(2);
        expect(latest().url).toBe(
            'wss://resume.discord.gg/?v=10&encoding=json',
        );
        latest().receive(10, { heartbeat_interval: 1000 });
        expect(latest().sent[0]).toEqual({
            op: 6,
            d: { token: 'token', session_id: 'sess', seq: 3 },
        });
    });

    it('identifies again after a non-resumable invalid session', () => {
        const { gateway, latest } = setup();
        gateway.start();
        ready(latest());

        latest().receive(9, false);
        vi.advanceTimersByTime(1000);
        expect(latest().url).toBe(
            'wss://gateway.discord.gg/?v=10&encoding=json',
        );
        latest().receive(10, { heartbeat_interval: 1000 });
        expect(latest().sent[0].op).toBe(2);
    });

    it('stops on a fatal close code', () => {
        const { gateway, sockets, latest } = setup();
        gateway.start();
        latest().onclose?.({ code: 4014 });
        vi.advanceTimersByTime(60_000);
        expect(sockets).toHaveLength(1);
    });

    it('stops cleanly without reconnecting', () => {
        const { gateway, sockets, latest } = setup();
        gateway.start();
        ready(latest());
        gateway.stop();
        expect(sockets[0].closedWith).toBe(1000);
        vi.advanceTimersByTime(60_000);
        expect(sockets).toHaveLength(1);
    });

    it('emits messages with the cached channel name', async () => {
        const { gateway, latest, fetchFn } = setup();
        const listener = vi.fn();
        gateway.onMessage(listener);
        gateway.start();
        ready(latest());
        latest().dispatch('GUILD_CREATE', {
            channels: [{ id: 'c1', type: 0, name: 'bugs' }],
        });

        latest().dispatch('MESSAGE_CREATE', message());
        await flush();

        expect(listener).toHaveBeenCalledWith({
            message: message(),
            channelName: 'bugs',
        });
        expect(fetchFn).not.toHaveBeenCalled();
    });

    it('fetches unknown channel names once', async () => {
        const { gateway, latest, fetchFn } = setup();
        fetchFn.mockResolvedValue(
            new Response(JSON.stringify({ id: 'c9', type: 0, name: 'new' })),
        );
        const listener = vi.fn();
        gateway.onMessage(listener);
        gateway.start();
        ready(latest());

        latest().dispatch('MESSAGE_CREATE', message({ channel_id: 'c9' }));
        await flush();
        latest().dispatch('MESSAGE_CREATE', message({ channel_id: 'c9' }));
        await flush();

        expect(listener).toHaveBeenCalledTimes(2);
        expect(listener.mock.calls[0][0].channelName).toBe('new');
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('ignores its own messages', async () => {
        const { gateway, latest } = setup();
        const listener = vi.fn();
        gateway.onMessage(listener);
        gateway.start();
        ready(latest());

        latest().dispatch(
            'MESSAGE_CREATE',
            message({ author: { id: 'bot', username: 'AREA' } }),
        );
        await flush();
        expect(listener).not.toHaveBeenCalled();
    });

    it('keeps delivering when a listener throws', async () => {
        const { gateway, latest } = setup();
        const second = vi.fn();
        gateway.onMessage(() => {
            throw new Error('boom');
        });
        gateway.onMessage(second);
        gateway.start();
        ready(latest());
        latest().dispatch('GUILD_CREATE', {
            channels: [{ id: 'c1', type: 0, name: 'bugs' }],
        });

        latest().dispatch('MESSAGE_CREATE', message());
        await flush();
        expect(second).toHaveBeenCalledTimes(1);
    });
});
