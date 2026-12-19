import { issueOpened } from './actions/issue-opened.js';
import { addLabel } from './reactions/add-label.js';

export const githubConnector = {
    id: 'github',
    name: 'GitHub',
    description: 'Code, bugs and contributions.',
    actions: [issueOpened],
    reactions: [addLabel],
} as const;
