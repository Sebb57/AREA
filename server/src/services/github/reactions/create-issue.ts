import { ComponentError, type ReactionDefinition } from '../../component.js';
import { missingRequiredParam } from '../../constants.js';
import { parseRepository } from '../github.types.js';
import type { GitHubReactionContext } from './add-label.js';

export const createIssue: ReactionDefinition<GitHubReactionContext> = {
    kind: 'reaction',
    id: 'github.create_issue',
    name: 'Create an issue',
    description: 'Creates an issue in a repository.',
    params: [
        {
            key: 'repository',
            name: 'Repository',
            description: 'Repository to create the issue in, as owner/name.',
            type: 'string',
            required: true,
            optionsKey: 'repositories',
        },
        {
            key: 'title',
            name: 'Title',
            description: 'Issue title.',
            type: 'text',
            required: true,
        },
        {
            key: 'body',
            name: 'Content',
            description: 'Issue description.',
            type: 'text',
            required: false,
        },
        {
            key: 'labels',
            name: 'Labels',
            description: 'Comma-separated label names.',
            type: 'text',
            required: false,
        },
    ],
    outputs: ['number', 'url'],
    scopes: ['repo'],

    async execute(params, { rest, accessToken }) {
        const title = params.title?.trim();
        if (!params.repository || !title) {
            throw new ComponentError(
                missingRequiredParam,
                'Repository and title are required',
            );
        }

        const repository = parseRepository(params.repository);
        if (!repository) {
            throw new ComponentError(
                'GITHUB_INVALID_REPOSITORY',
                'The repository must be written as owner/name',
            );
        }

        const labels = params.labels
            ?.split(',')
            .map((label) => label.trim())
            .filter(Boolean);
        const issue = await rest.createIssue(accessToken, repository, {
            title,
            ...(params.body && { body: params.body }),
            ...(labels?.length && { labels }),
        });

        if (
            !Number.isSafeInteger(issue?.number) ||
            issue.number < 1 ||
            !issue.html_url
        ) {
            throw new ComponentError(
                'GITHUB_INVALID_RESPONSE',
                'GitHub did not return the created issue',
            );
        }
        return { number: String(issue.number), url: issue.html_url };
    },
};
