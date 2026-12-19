import { ComponentError } from '../component.js';
import {
    jsonContentType,
    maxRateLimitRetries,
    maxRetryAfterSeconds,
    millisecondsPerSecond,
} from '../constants.js';
import type {
    GitHubIssue,
    GitHubLabel,
    GitHubRepository,
    GitHubUser,
} from './github.types.js';

const apiBase = 'https://api.github.com';

type Fetch = typeof fetch;

interface RepositoryInfo {
    full_name: string;
    has_issues?: boolean;
    permissions?: {
        pull?: boolean;
        push?: boolean;
        triage?: boolean;
        admin?: boolean;
        maintain?: boolean;
    };
}

export class GitHubRestClient {
    constructor(
        private readonly fetchFn: Fetch = fetch,
        private readonly sleep = (ms: number) =>
            new Promise<void>((resolve) => setTimeout(resolve, ms)),
        private readonly now = () => Date.now(),
    ) {}

    createIssue(
        accessToken: string,
        repository: GitHubRepository,
        issue: { title: string; body?: string; labels?: string[] },
    ) {
        return this.request<Pick<GitHubIssue, 'number' | 'html_url'>>(
            accessToken,
            'POST',
            `${this.repositoryPath(repository)}/issues`,
            issue,
        );
    }

    addLabels(
        accessToken: string,
        { owner, repo }: GitHubRepository,
        issueNumber: number,
        labels: string[],
    ) {
        const path = this.repositoryPath({ owner, repo });
        return this.request<GitHubLabel[]>(
            accessToken,
            'POST',
            `${path}/issues/${issueNumber}/labels`,
            { labels },
        );
    }

    getUser(token: string) {
        return this.request<GitHubUser>(token, 'GET', '/user');
    }

    listRepositories(token: string, page: number, pageSize: number) {
        return this.request<RepositoryInfo[]>(
            token,
            'GET',
            `/user/repos?per_page=${pageSize}&page=${page}`,
        );
    }

    getRepository(token: string, repository: GitHubRepository) {
        return this.request<RepositoryInfo>(
            token,
            'GET',
            this.repositoryPath(repository),
        );
    }

    listIssues(
        token: string,
        repository: GitHubRepository,
        since: string,
        page: number,
    ) {
        const query = new URLSearchParams({
            state: 'all',
            sort: 'created',
            direction: 'desc',
            since,
            per_page: '100',
            page: String(page),
        });
        return this.request<GitHubIssue[]>(
            token,
            'GET',
            `${this.repositoryPath(repository)}/issues?${query}`,
        );
    }

    private repositoryPath({ owner, repo }: GitHubRepository) {
        return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    }

    private async request<T>(
        accessToken: string,
        method: string,
        path: string,
        body?: unknown,
    ) {
        for (let attempt = 0; ; attempt++) {
            let response: Response;
            try {
                response = await this.fetchFn(`${apiBase}${path}`, {
                    method,
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        Accept: 'application/vnd.github+json',
                        'X-GitHub-Api-Version': '2022-11-28',
                        'User-Agent': 'AREA',
                        ...(body !== undefined && jsonContentType),
                    },
                    body: body === undefined ? undefined : JSON.stringify(body),
                    signal: AbortSignal.timeout(8_000),
                });
            } catch {
                throw new ComponentError(
                    'GITHUB_UNREACHABLE',
                    'GitHub could not be reached',
                );
            }

            if (response.ok) return (await response.json()) as T;

            if (isRateLimited(response)) {
                const retryAfter = retryAfterSeconds(response, this.now());
                if (
                    attempt < maxRateLimitRetries &&
                    retryAfter !== undefined &&
                    retryAfter <= maxRetryAfterSeconds
                ) {
                    await this.sleep(retryAfter * millisecondsPerSecond);
                    continue;
                }
                throw new ComponentError(
                    'GITHUB_RATE_LIMITED',
                    'GitHub rate limit exceeded',
                );
            }

            throw errorForStatus(response.status);
        }
    }
}

function isRateLimited(response: Response) {
    if (response.status === 429) return true;
    return (
        response.status === 403 &&
        (response.headers.has('retry-after') ||
            response.headers.get('x-ratelimit-remaining') === '0')
    );
}

function retryAfterSeconds(response: Response, now: number) {
    const retryAfter = response.headers.get('retry-after');
    const reset = response.headers.get('x-ratelimit-reset');
    const seconds =
        retryAfter !== null
            ? Number(retryAfter)
            : reset !== null
              ? Number(reset) - Math.floor(now / millisecondsPerSecond)
              : Number.NaN;
    return Number.isFinite(seconds) ? Math.max(seconds, 0) : undefined;
}

function errorForStatus(status: number) {
    switch (status) {
        case 401:
            return new ComponentError(
                'GITHUB_TOKEN_REJECTED',
                'The GitHub connection was revoked or expired',
            );
        case 403:
            return new ComponentError(
                'GITHUB_MISSING_PERMISSIONS',
                'The connected account cannot change this repository',
            );
        case 404:
            return new ComponentError(
                'GITHUB_NOT_FOUND',
                'The repository or issue does not exist or is not accessible',
            );
        case 410:
            return new ComponentError(
                'GITHUB_ISSUES_DISABLED',
                'Issues are disabled for this repository',
            );
        case 422:
            return new ComponentError(
                'GITHUB_VALIDATION_FAILED',
                'GitHub rejected the request parameters',
            );
        default:
            return new ComponentError(
                'GITHUB_REQUEST_FAILED',
                `GitHub returned status ${status}`,
            );
    }
}
