import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { WorkflowsModule } from './workflows/workflows.module.js';
import { RunsModule } from './runs/runs.module.js';
import { DiscordModule } from './services/discord/discord.module.js';

@Module({
    imports: [AuthModule, WorkflowsModule, RunsModule, DiscordModule],
    controllers: [AppController],
    providers: [AppService],
})
export class AppModule {}
