import type { ActionDefinition } from '../../component.js';
import { type GitHubIssueEvent, labelNames } from '../github.types.js';

export const issueOpened: ActionDefinition<GitHubIssueEvent> = {
    kind: 'action',
    id: 'github.issue_opened',
    name: 'Issue opened',
    description: 'A new issue is opened in a repository.',
    params: [
        {
            key: 'repository',
            name: 'Repository',
            description: 'Repository to watch, as owner/name.',
            type: 'string',
            required: true,
            optionsKey: 'repositories',
        },
        {
            key: 'label',
            name: 'Label',
            description: 'Only issues with this label, ignoring case.',
            type: 'string',
            required: false,
        },
    ],
    outputs: ['number', 'title', 'body', 'url', 'author', 'labels'],
    scopes: ['repo'],

    match({ repository, issue }, params) {
        if (
            !params.repository ||
            repository.toLowerCase() !== params.repository.toLowerCase() ||
            issue.pull_request !== undefined
        ) {
            return undefined;
        }
        const filter = params.label?.trim().toLowerCase();
        if (
            filter &&
            !issue.labels.some((label) => label.name.toLowerCase() === filter)
        ) {
            return undefined;
        }

        return {
            eventKey: `github.issue_opened:${issue.id}`,
            outputs: {
                number: String(issue.number),
                title: issue.title,
                body: issue.body ?? '',
                url: issue.html_url,
                author: issue.user?.login ?? '',
                labels: labelNames(issue.labels),
            },
        };
    },
};
