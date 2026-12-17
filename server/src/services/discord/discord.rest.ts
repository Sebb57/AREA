import { ComponentError } from '../component.js';
import type { DiscordChannel, DiscordMessage } from './discord.types.js';

const apiBase = 'https://discord.com/api/v10';
const maxRateLimitRetries = 3;
const maxRetryAfterSeconds = 10;

type Fetch = typeof fetch;

export class DiscordRestClient {
    constructor(
        private readonly botToken: string,
        private readonly fetchFn: Fetch = fetch,
        private readonly sleep = (ms: number) =>
            new Promise<void>((resolve) => setTimeout(resolve, ms)),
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

    private async request<T>(method: string, path: string, body?: unknown) {
        for (let attempt = 0; ; attempt++) {
            let response: Response;
            try {
                response = await this.fetchFn(`${apiBase}${path}`, {
                    method,
                    headers: {
                        Authorization: `Bot ${this.botToken}`,
                        ...(body !== undefined && {
                            'Content-Type': 'application/json',
                        }),
                    },
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
            } catch {
                throw new ComponentError(
                    'DISCORD_UNREACHABLE',
                    'Discord could not be reached',
                );
            }

            if (response.ok)
                return (await response.json()) as T;

            if (response.status === 429) {
                const retryAfter = await retryAfterSeconds(response);
                if (
                    attempt < maxRateLimitRetries &&
                    retryAfter !== undefined &&
                    retryAfter <= maxRetryAfterSeconds
                ) {
                    await this.sleep(retryAfter * 1000);
                    continue;
                }
                throw new ComponentError(
                    'DISCORD_RATE_LIMITED',
                    'Discord rate limit exceeded',
                );
            }

            throw errorForStatus(response.status);
        }
    }
}

async function retryAfterSeconds(response: Response) {
    const body = (await response.json().catch(() => undefined)) as
        { retry_after?: unknown } | undefined;
    const value = body?.retry_after ?? response.headers.get('retry-after');
    const seconds = Number(value);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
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
