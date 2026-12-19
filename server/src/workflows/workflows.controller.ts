import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Inject,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { WorkflowsService } from './workflows.service.js';

const workflowIdParam = new ParseUUIDPipe({
    errorHttpStatusCode: HttpStatus.NOT_FOUND,
});

@Controller('workflows')
export class WorkflowsController {
    constructor(
        @Inject(WorkflowsService) private readonly workflows: WorkflowsService,
    ) {}

    @Get()
    list(@Session() session: UserSession) {
        return this.workflows.findAll(session.user.id);
    }

    @Post()
    create(@Session() session: UserSession, @Body() definition: unknown) {
        return this.workflows.create(session.user.id, definition);
    }

    @Get(':workflowId')
    detail(
        @Session() session: UserSession,
        @Param('workflowId', workflowIdParam) workflowId: string,
    ) {
        return this.workflows.findOne(session.user.id, workflowId);
    }

    @Patch(':workflowId')
    update(
        @Session() session: UserSession,
        @Param('workflowId', workflowIdParam) workflowId: string,
        @Body() changes: unknown,
    ) {
        return this.workflows.update(session.user.id, workflowId, changes);
    }

    @Delete(':workflowId')
    @HttpCode(HttpStatus.NO_CONTENT)
    async remove(
        @Session() session: UserSession,
        @Param('workflowId', workflowIdParam) workflowId: string,
    ) {
        await this.workflows.remove(session.user.id, workflowId);
    }
}
