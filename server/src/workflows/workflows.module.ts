import { Module } from '@nestjs/common';
import { ServicesModule } from '../services/services.module.js';
import { WorkflowEngine } from './workflow-engine.service.js';
import { WorkflowsController } from './workflows.controller.js';
import { WorkflowsService } from './workflows.service.js';

@Module({
    imports: [ServicesModule],
    controllers: [WorkflowsController],
    providers: [WorkflowsService, WorkflowEngine],
})
export class WorkflowsModule {}
