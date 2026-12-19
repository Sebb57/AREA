import { Module } from '@nestjs/common';
import { ConnectionsController } from './connections/connections.controller.js';
import { ConnectionsService } from './connections/connections.service.js';
import { DiscordModule } from './discord/discord.module.js';
import { GitHubModule } from './github/github.module.js';
import { ServicesController } from './services.controller.js';

@Module({
    imports: [DiscordModule, GitHubModule],
    controllers: [ServicesController, ConnectionsController],
    providers: [ConnectionsService],
    exports: [ConnectionsService, DiscordModule, GitHubModule],
})
export class ServicesModule {}
