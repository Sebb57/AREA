import { issueOpened } from './actions/issue-opened.js';
import { addLabel } from './reactions/add-label.js';
import { createIssue } from './reactions/create-issue.js';

export const githubConnector = {
    id: 'github',
    name: 'GitHub',
    description: 'Code, bugs and contributions.',
    actions: [issueOpened],
    reactions: [addLabel, createIssue],
} as const;
