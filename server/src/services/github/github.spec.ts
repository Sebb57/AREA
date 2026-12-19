import { ComponentError } from '../component.js';
import { issueOpened } from './actions/issue-opened.js';
import { GitHubRestClient } from './github.rest.js';
import type { GitHubIssueEvent } from './github.types.js';
import { addLabel, parseIssueNumber } from './reactions/add-label.js';

const params = { repository: 'team/app' };

function event(overrides: Partial<GitHubIssueEvent['issue']> = {}) {
    return {
        repository: 'team/app',
        issue: {
            id: 101,
            number: 7,
            title: 'Crash on login',
            body: 'Steps to reproduce',
            html_url: 'https://github.com/team/app/issues/7',
            created_at: '2026-12-18T10:00:00Z',
            user: { id: 1, login: 'alice' },
            labels: [
                { id: 1, name: 'bug' },
                { id: 2, name: 'Critical' },
            ],
            ...overrides,
        },
    };
}

function json(status: number, body: unknown, headers = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers },
    });
}

describe('github.issue_opened', () => {
    it('publishes the declared outputs with a stable event key', () => {
        const match = issueOpened.match(event(), params);
        expect(match).toEqual({
            eventKey: 'github.issue_opened:101',
            outputs: {
                number: '7',
                title: 'Crash on login',
                body: 'Steps to reproduce',
                url: 'https://github.com/team/app/issues/7',
                author: 'alice',
                labels: 'bug, Critical',
            },
        });
        expect(Object.keys(match!.outputs)).toEqual(issueOpened.outputs);
    });

    it('ignores other repositories and pull requests', () => {
        expect(issueOpened.match(event(), { repository: 'team/other' })).toBe(
            undefined,
        );
        expect(issueOpened.match(event({ pull_request: {} }), params)).toBe(
            undefined,
        );
    });

    it('matches the repository and label filter without case', () => {
        expect(
            issueOpened.match(event(), {
                repository: 'Team/App',
                label: 'critical',
            }),
        ).toBeDefined();
        expect(issueOpened.match(event(), { ...params, label: 'crit' })).toBe(
            undefined,
        );
    });

    it('turns missing body and author into empty strings', () => {
        const match = issueOpened.match(
            event({ body: null, user: null }),
            params,
        );
        expect(match?.outputs).toMatchObject({ body: '', author: '' });
    });
});

describe('github.add_label', () => {
    it('adds the label with the user token', async () => {
        const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
            json(200, [
                { id: 1, name: 'bug' },
                { id: 3, name: 'triage' },
            ]),
        );
        const rest = new GitHubRestClient(fetchFn);

        const outputs = await addLabel.execute(
            { ...params, number: '7', label: ' triage ' },
            { rest, accessToken: 'token' },
        );

        expect(outputs).toEqual({ labels: 'bug, triage' });
        const [url, init] = fetchFn.mock.calls[0];
        expect(url).toBe(
            'https://api.github.com/repos/team/app/issues/7/labels',
        );
        expect(init?.headers).toMatchObject({
            Authorization: 'Bearer token',
        });
        expect(JSON.parse(init?.body as string)).toEqual({
            labels: ['triage'],
        });
    });

    it('fails with MISSING_REQUIRED_PARAM on an empty label', async () => {
        const rest = new GitHubRestClient(vi.fn<typeof fetch>());
        await expect(
            addLabel.execute(
                { ...params, number: '7', label: '  ' },
                { rest, accessToken: 'token' },
            ),
        ).rejects.toMatchObject({ code: 'MISSING_REQUIRED_PARAM' });
    });

    it('refuses an invalid repository or issue number', async () => {
        const fetchFn = vi.fn<typeof fetch>();
        const rest = new GitHubRestClient(fetchFn);
        await expect(
            addLabel.execute(
                { repository: 'team/app/x', number: '7', label: 'triage' },
                { rest, accessToken: 'token' },
            ),
        ).rejects.toMatchObject({ code: 'GITHUB_INVALID_REPOSITORY' });
        await expect(
            addLabel.execute(
                { ...params, number: '7a', label: 'triage' },
                { rest, accessToken: 'token' },
            ),
        ).rejects.toMatchObject({ code: 'GITHUB_INVALID_ISSUE_NUMBER' });
        expect(fetchFn).not.toHaveBeenCalled();
    });

    it('parses only positive integers', () => {
        expect(parseIssueNumber(' 42 ')).toBe(42);
        expect(parseIssueNumber('0')).toBe(undefined);
        expect(parseIssueNumber('-1')).toBe(undefined);
        expect(parseIssueNumber('99999999999999999999')).toBe(undefined);
    });
});

describe('GitHubRestClient', () => {
    it('waits for retry-after on a secondary limit and retries', async () => {
        const sleep = vi.fn(async () => {});
        const fetchFn = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(json(403, {}, { 'Retry-After': '2' }))
            .mockResolvedValueOnce(json(200, []));
        const rest = new GitHubRestClient(fetchFn, sleep);

        await expect(
            rest.addLabels('token', { owner: 'team', repo: 'app' }, 7, ['a']),
        ).resolves.toEqual([]);
        expect(sleep).toHaveBeenCalledWith(2000);
    });

    it('gives up when the primary rate limit resets too late', async () => {
        const headers = {
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': '4000',
        };
        const fetchFn = vi
            .fn<typeof fetch>()
            .mockResolvedValue(json(403, {}, headers));
        const rest = new GitHubRestClient(fetchFn, vi.fn(), () => 1_000_000);

        await expect(
            rest.addLabels('token', { owner: 'team', repo: 'app' }, 7, ['a']),
        ).rejects.toMatchObject({ code: 'GITHUB_RATE_LIMITED' });
    });

    it('maps provider errors to public codes', async () => {
        const rest = new GitHubRestClient(
            vi.fn<typeof fetch>().mockResolvedValue(json(404, {})),
        );
        const error = await rest
            .addLabels('token', { owner: 'team', repo: 'app' }, 7, ['a'])
            .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ComponentError);
        expect(error).toMatchObject({ code: 'GITHUB_NOT_FOUND' });
    });
});
