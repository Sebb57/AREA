export interface GitHubUser {
    id: number;
    login: string;
}

export interface GitHubLabel {
    id: number;
    name: string;
}

export interface GitHubIssue {
    id: number;
    number: number;
    title: string;
    body?: string | null;
    html_url: string;
    created_at: string;
    user: GitHubUser | null;
    labels: GitHubLabel[];
    pull_request?: unknown;
}

export interface GitHubIssueEvent {
    repository: string;
    issue: GitHubIssue;
}

export interface GitHubRepository {
    owner: string;
    repo: string;
}

export function parseRepository(repository: string) {
    const match = /^([\w.-]+)\/([\w.-]+)$/.exec(repository.trim());
    if (!match || match.slice(1).some((part) => part === '.' || part === '..'))
        return undefined;
    return { owner: match[1], repo: match[2] } satisfies GitHubRepository;
}

export function labelNames(labels: readonly GitHubLabel[]) {
    return labels.map((label) => label.name).join(', ');
}
