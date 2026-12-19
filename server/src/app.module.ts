import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { WorkflowsModule } from './workflows/workflows.module.js';
import { RunsModule } from './runs/runs.module.js';
import { ServicesModule } from './services/services.module.js';

@Module({
    imports: [AuthModule, WorkflowsModule, RunsModule, ServicesModule],
    controllers: [AppController],
    providers: [AppService],
})
export class AppModule {}
