import { ComponentError, type ReactionDefinition } from '../../component.js';
import { missingRequiredParam } from '../../constants.js';
import type { DiscordRestClient } from '../discord.rest.js';
import { messageUrl } from '../discord.types.js';

export const maxMessageLength = 2000;

export interface DiscordReactionContext {
    rest: DiscordRestClient;
}

export function truncateMessage(content: string) {
    if (content.length <= maxMessageLength)
        return content;
    let end = maxMessageLength - 1;
    const code = content.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff)
        end--;
    return `${content.slice(0, end)}…`;
}

export const sendMessage: ReactionDefinition<DiscordReactionContext> = {
    kind: 'reaction',
    id: 'discord.send_message',
    name: 'Send a message',
    description: 'Posts a message to a channel through the AREA bot.',
    params: [
        {
            key: 'guild_id',
            name: 'Server',
            description: 'Discord server to post in.',
            type: 'string',
            required: true,
            optionsKey: 'guilds',
        },
        {
            key: 'channel_id',
            name: 'Channel',
            description: 'Channel to post in.',
            type: 'string',
            required: true,
            optionsKey: 'channels',
            dependsOn: 'guild_id',
        },
        {
            key: 'content',
            name: 'Message',
            description: 'Text to send, truncated to 2000 characters.',
            type: 'text',
            required: true,
        },
    ],
    outputs: ['message_id', 'url'],
    scopes: ['identify', 'guilds', 'bot'],

    async execute(params, { rest }) {
        const { guild_id: guildId, channel_id: channelId } = params;
        const content = truncateMessage(params.content ?? '');
        if (!guildId || !channelId || !content.trim()) {
            throw new ComponentError(
                missingRequiredParam,
                'Server, channel and message are required',
            );
        }

        // The bot is shared across servers: never post outside the saved guild.
        const channel = await rest.getChannel(channelId);
        if (channel.guild_id !== guildId) {
            throw new ComponentError(
                'DISCORD_CHANNEL_NOT_IN_GUILD',
                'The channel does not belong to the selected server',
            );
        }

        const message = await rest.createMessage(channelId, content);
        return {
            message_id: message.id,
            url: messageUrl(guildId, channelId, message.id),
        };
    },
};
