import type { ActionDefinition } from '../../component.js';
import {
    type DiscordMessageEvent,
    GatewayIntent,
    MessageType,
    messageUrl,
} from '../discord.types.js';

export const messagePostedIntents =
    GatewayIntent.Guilds |
    GatewayIntent.GuildMessages |
    GatewayIntent.MessageContent;

const memberMessageTypes: readonly number[] = [
    MessageType.Default,
    MessageType.Reply,
];

export const messagePosted: ActionDefinition<DiscordMessageEvent> = {
    kind: 'action',
    id: 'discord.message_posted',
    name: 'Message posted',
    description: 'A new message is posted in a channel.',
    params: [
        {
            key: 'guild_id',
            name: 'Server',
            description: 'Discord server to watch.',
            type: 'string',
            required: true,
            optionsKey: 'guilds',
        },
        {
            key: 'channel_id',
            name: 'Channel',
            description: 'Channel to watch.',
            type: 'string',
            required: true,
            optionsKey: 'channels',
            dependsOn: 'guild_id',
        },
        {
            key: 'contains',
            name: 'Contains',
            description: 'Only messages containing this text, ignoring case.',
            type: 'string',
            required: false,
        },
    ],
    outputs: [
        'message_id',
        'content',
        'author_name',
        'author_id',
        'channel_name',
        'url',
        'posted_at',
    ],
    scopes: ['identify', 'guilds', 'bot'],

    match({ message, channelName }, params) {
        if (
            !message.guild_id ||
            message.guild_id !== params.guild_id ||
            message.channel_id !== params.channel_id ||
            !memberMessageTypes.includes(message.type)
        ) {
            return undefined;
        }
        const filter = params.contains?.trim().toLowerCase();
        if (filter && !message.content.toLowerCase().includes(filter)) {
            return undefined;
        }

        return {
            eventKey: `discord.message_posted:${message.id}`,
            outputs: {
                message_id: message.id,
                content: message.content,
                author_name:
                    message.author.global_name || message.author.username,
                author_id: message.author.id,
                channel_name: channelName,
                url: messageUrl(
                    message.guild_id,
                    message.channel_id,
                    message.id,
                ),
                posted_at: message.timestamp,
            },
        };
    },
};
