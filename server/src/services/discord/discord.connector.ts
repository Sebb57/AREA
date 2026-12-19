import { messagePosted } from './actions/message-posted.js';
import { sendMessage } from './reactions/send-message.js';

export const discordConnector = {
    id: 'discord',
    name: 'Discord',
    description: 'Where the community gets notified and talks.',
    actions: [messagePosted],
    reactions: [sendMessage],
} as const;
