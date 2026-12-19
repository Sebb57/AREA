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
    permission_overwrites?: DiscordOverwrite[];
}

export interface DiscordOverwrite {
    id: string;
    type: number;
    allow: string;
    deny: string;
}

export interface DiscordGuild {
    id: string;
    name: string;
    owner?: boolean;
    permissions?: string;
}

export interface DiscordRole {
    id: string;
    permissions: string;
}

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
