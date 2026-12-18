import { ComponentError, type ReactionDefinition } from '../../component.js';
import { missingRequiredParam } from '../../constants.js';
import type { GitHubRestClient } from '../github.rest.js';
import { labelNames, parseRepository } from '../github.types.js';

export interface GitHubReactionContext {
    rest: GitHubRestClient;
    accessToken: string;
}

export function parseIssueNumber(value: string) {
    const number = value.trim();
    if (!/^[1-9]\d*$/.test(number))
        return undefined;
    const parsed = Number(number);
    return Number.isSafeInteger(parsed) ? parsed : undefined;
}

export const addLabel: ReactionDefinition<GitHubReactionContext> = {
    kind: 'reaction',
    id: 'github.add_label',
    name: 'Add a label',
    description: 'Adds a label to an issue or pull request.',
    params: [
        {
            key: 'repository',
            name: 'Repository',
            description: 'Repository of the issue, as owner/name.',
            type: 'string',
            required: true,
            optionsKey: 'repositories',
        },
        {
            key: 'number',
            name: 'Issue number',
            description: 'Issue or pull request number.',
            type: 'text',
            required: true,
        },
        {
            key: 'label',
            name: 'Label',
            description: 'Label to add, created if it does not exist.',
            type: 'text',
            required: true,
        },
    ],
    outputs: ['labels'],
    scopes: ['repo'],

    async execute(params, { rest, accessToken }) {
        const label = params.label?.trim() ?? '';
        if (!params.repository || !params.number?.trim() || !label) {
            throw new ComponentError(
                missingRequiredParam,
                'Repository, issue number and label are required',
            );
        }

        const repository = parseRepository(params.repository);
        if (!repository) {
            throw new ComponentError(
                'GITHUB_INVALID_REPOSITORY',
                'The repository must be written as owner/name',
            );
        }
        const issueNumber = parseIssueNumber(params.number);
        if (issueNumber === undefined) {
            throw new ComponentError(
                'GITHUB_INVALID_ISSUE_NUMBER',
                'The issue number must be a positive integer',
            );
        }

        const labels = await rest.addLabels(
            accessToken,
            repository,
            issueNumber,
            [label],
        );
        return { labels: labelNames(labels) };
    },
};
