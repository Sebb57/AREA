import { Module } from '@nestjs/common';
import { GitHubRestClient } from './github.rest.js';

@Module({
    providers: [
        {
            provide: GitHubRestClient,
            useFactory: () => new GitHubRestClient(),
        },
    ],
    exports: [GitHubRestClient],
})
export class GitHubModule {}
