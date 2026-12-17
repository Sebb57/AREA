export interface DiscordUser {
    id: string;
    username: string;
    global_name?: string | null;
    bot?: boolean;
}

export interface DiscordMessage {
    id: string;
    channel_id: string;
    guild_id?: string;
    type: number;
    content: string;
    timestamp: string;
    author: DiscordUser;
    webhook_id?: string;
}

export interface DiscordChannel {
    id: string;
    type: number;
    name?: string | null;
    guild_id?: string;
}

// The bot must drop its own messages before building this event, to avoid loops.
export interface DiscordMessageEvent {
    message: DiscordMessage;
    channelName: string;
}

export const GatewayIntent = {
    Guilds: 1 << 0,
    GuildMessages: 1 << 9,
    MessageContent: 1 << 15,
} as const;

export const MessageType = {
    Default: 0,
    Reply: 19,
} as const;

export function messageUrl(
    guildId: string,
    channelId: string,
    messageId: string,
) {
    return `https://discord.com/channels/${guildId}/${channelId}/${messageId}`;
}
