import {
    Controller,
    Get,
    HttpStatus,
    Inject,
    Param,
    ParseUUIDPipe,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RunsService } from './runs.service.js';

@Controller('workflows/:workflowId/runs')
export class RunsController {
    constructor(@Inject(RunsService) private readonly runs: RunsService) {}

    @Get()
    list(
        @Session() session: UserSession,
        @Param(
            'workflowId',
            new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }),
        )
        workflowId: string,
    ) {
        return this.runs.list(session.user.id, workflowId);
    }
}
