import {
    Logger,
    type OnApplicationBootstrap,
    type OnApplicationShutdown,
} from '@nestjs/common';
import { messagePostedIntents } from './actions/message-posted.js';
import type { DiscordRestClient } from './discord.rest.js';
import type {
    DiscordChannel,
    DiscordMessage,
    DiscordMessageEvent,
    DiscordUser,
} from './discord.types.js';

const gatewayUrl = 'wss://gateway.discord.gg';
const gatewayQuery = '?v=10&encoding=json';

const Opcode = {
    Dispatch: 0,
    Heartbeat: 1,
    Identify: 2,
    Resume: 6,
    Reconnect: 7,
    InvalidSession: 9,
    Hello: 10,
    HeartbeatAck: 11,
} as const;

const resumableCloseCode = 4000;
const sessionResetCloseCodes = [4007, 4009];
const fatalCloseCodes: Readonly<Record<number, string>> = {
    4004: 'the bot token was rejected',
    4010: 'invalid shard',
    4011: 'sharding is required',
    4012: 'invalid API version',
    4013: 'invalid intents',
    4014: 'enable the Message Content intent in the Discord developer portal',
};

const minReconnectDelayMs = 1000;
const maxReconnectDelayMs = 30_000;

interface GatewayPayload {
    op: number;
    d: unknown;
    s?: number | null;
    t?: string | null;
}

export interface GatewaySocket {
    onmessage: ((event: { data: unknown }) => void) | null;
    onclose: ((event: { code: number }) => void) | null;
    onerror: ((event: unknown) => void) | null;
    send(data: string): void;
    close(code?: number, reason?: string): void;
}

export type SocketFactory = (url: string) => GatewaySocket;

export type DiscordMessageListener = (
    event: DiscordMessageEvent,
) => void | Promise<void>;

export class DiscordGateway
    implements OnApplicationBootstrap, OnApplicationShutdown
{
    private readonly logger = new Logger(DiscordGateway.name);
    private readonly listeners = new Set<DiscordMessageListener>();
    private readonly channelNames = new Map<string, string>();

    private socket?: GatewaySocket;
    private heartbeatDelay?: ReturnType<typeof setTimeout>;
    private heartbeatTimer?: ReturnType<typeof setInterval>;
    private reconnectTimer?: ReturnType<typeof setTimeout>;
    private heartbeatAcked = true;
    private reconnectAttempts = 0;
    private stopped = true;

    private sequence: number | null = null;
    private sessionId?: string;
    private resumeUrl?: string;
    private botUserId?: string;

    constructor(
        private readonly botToken: string,
        private readonly rest: DiscordRestClient,
        private readonly createSocket: SocketFactory = (url) =>
            new WebSocket(url) as GatewaySocket,
        private readonly random = Math.random,
    ) {}

    onMessage(listener: DiscordMessageListener) {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    onApplicationBootstrap() {
        this.start();
    }

    onApplicationShutdown() {
        this.stop();
    }

    start() {
        if (!this.stopped) return;
        if (!this.botToken) {
            this.logger.warn('Set DISCORD_BOT_TOKEN to start the Discord bot');
            return;
        }
        this.stopped = false;
        this.connect();
    }

    stop() {
        this.stopped = true;
        clearTimeout(this.reconnectTimer);
        this.disconnect(1000);
    }

    private connect() {
        const canResume = this.sessionId !== undefined;
        const url = `${(canResume && this.resumeUrl) || gatewayUrl}/${gatewayQuery}`;
        const socket = this.createSocket(url);
        this.socket = socket;

        socket.onmessage = ({ data }) => {
            if (this.socket !== socket) return;
            let payload: GatewayPayload;
            try {
                payload = JSON.parse(String(data)) as GatewayPayload;
            } catch {
                return;
            }
            this.handlePayload(payload);
        };
        socket.onclose = ({ code }) => {
            if (this.socket !== socket) return;
            this.socket = undefined;
            this.handleClose(code);
        };
        socket.onerror = () => {};
    }

    private stopHeartbeat() {
        clearTimeout(this.heartbeatDelay);
        clearInterval(this.heartbeatTimer);
    }

    private disconnect(code: number) {
        this.stopHeartbeat();
        const socket = this.socket;
        this.socket = undefined;
        socket?.close(code);
    }

    private reconnect() {
        this.disconnect(resumableCloseCode);
        this.handleClose(resumableCloseCode);
    }

    private handleClose(code: number) {
        this.stopHeartbeat();
        if (this.stopped) return;

        const fatal = fatalCloseCodes[code];
        if (fatal) {
            this.logger.error(
                `Discord bot stopped (gateway close ${code}): ${fatal}`,
            );
            this.stopped = true;
            return;
        }
        if (sessionResetCloseCodes.includes(code)) this.resetSession();

        const delay = Math.min(
            minReconnectDelayMs * 2 ** this.reconnectAttempts,
            maxReconnectDelayMs,
        );
        this.reconnectAttempts++;
        this.logger.warn(
            `Discord gateway closed (${code}), reconnecting in ${delay} ms`,
        );
        this.reconnectTimer = setTimeout(() => this.connect(), delay);
    }

    private resetSession() {
        this.sessionId = undefined;
        this.resumeUrl = undefined;
        this.sequence = null;
    }

    private send(op: number, d: unknown) {
        try {
            this.socket?.send(JSON.stringify({ op, d }));
        } catch {
            this.reconnect();
        }
    }

    private handlePayload({ op, d, s, t }: GatewayPayload) {
        if (typeof s === 'number') this.sequence = s;

        switch (op) {
            case Opcode.Hello:
                this.startHeartbeat(
                    (d as { heartbeat_interval: number }).heartbeat_interval,
                );
                this.authenticate();
                break;
            case Opcode.HeartbeatAck:
                this.heartbeatAcked = true;
                break;
            case Opcode.Heartbeat:
                this.send(Opcode.Heartbeat, this.sequence);
                break;
            case Opcode.Reconnect:
                this.reconnect();
                break;
            case Opcode.InvalidSession:
                if (d !== true) this.resetSession();
                this.reconnect();
                break;
            case Opcode.Dispatch:
                if (t) this.handleDispatch(t, d);
                break;
        }
    }

    private authenticate() {
        if (this.sessionId) {
            this.send(Opcode.Resume, {
                token: this.botToken,
                session_id: this.sessionId,
                seq: this.sequence,
            });
            return;
        }
        this.send(Opcode.Identify, {
            token: this.botToken,
            intents: messagePostedIntents,
            properties: {
                os: process.platform,
                browser: 'area',
                device: 'area',
            },
        });
    }

    private startHeartbeat(intervalMs: number) {
        this.stopHeartbeat();
        this.heartbeatAcked = true;
        const beat = () => {
            if (!this.heartbeatAcked) {
                this.logger.warn('Discord gateway stopped acknowledging');
                this.reconnect();
                return;
            }
            this.heartbeatAcked = false;
            this.send(Opcode.Heartbeat, this.sequence);
        };
        this.heartbeatDelay = setTimeout(() => {
            this.heartbeatTimer = setInterval(beat, intervalMs);
            beat();
        }, intervalMs * this.random());
    }

    private handleDispatch(type: string, data: unknown) {
        switch (type) {
            case 'READY': {
                const ready = data as {
                    session_id: string;
                    resume_gateway_url: string;
                    user: DiscordUser;
                };
                this.sessionId = ready.session_id;
                this.resumeUrl = ready.resume_gateway_url;
                this.botUserId = ready.user.id;
                this.reconnectAttempts = 0;
                this.logger.log(
                    `Discord bot connected as ${ready.user.username}`,
                );
                break;
            }
            case 'RESUMED':
                this.reconnectAttempts = 0;
                break;
            case 'GUILD_CREATE': {
                const guild = data as {
                    channels?: DiscordChannel[];
                    threads?: DiscordChannel[];
                };
                for (const channel of [
                    ...(guild.channels ?? []),
                    ...(guild.threads ?? []),
                ]) {
                    this.cacheChannel(channel);
                }
                break;
            }
            case 'CHANNEL_CREATE':
            case 'CHANNEL_UPDATE':
            case 'THREAD_CREATE':
            case 'THREAD_UPDATE':
                this.cacheChannel(data as DiscordChannel);
                break;
            case 'CHANNEL_DELETE':
            case 'THREAD_DELETE':
                this.channelNames.delete((data as DiscordChannel).id);
                break;
            case 'MESSAGE_CREATE':
                void this.handleMessage(data as DiscordMessage);
                break;
        }
    }

    private cacheChannel(channel: DiscordChannel) {
        if (channel.name) this.channelNames.set(channel.id, channel.name);
    }

    private async handleMessage(message: DiscordMessage) {
        if (message.author.id === this.botUserId || !this.listeners.size)
            return;

        const event = {
            message,
            channelName: await this.channelName(message.channel_id),
        };
        for (const listener of this.listeners) {
            try {
                await listener(event);
            } catch (error) {
                this.logger.error('Discord message listener failed', error);
            }
        }
    }

    private async channelName(channelId: string) {
        const cached = this.channelNames.get(channelId);
        if (cached !== undefined) return cached;
        try {
            const channel = await this.rest.getChannel(channelId);
            this.cacheChannel(channel);
            return channel.name ?? '';
        } catch {
            return '';
        }
    }
}
