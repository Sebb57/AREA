import {
    type ArgumentsHost,
    Body,
    Catch,
    Controller,
    Delete,
    Get,
    HttpCode,
    Inject,
    NotFoundException,
    Param,
    Post,
    Query,
    Redirect,
    UseFilters,
} from '@nestjs/common';
import {
    AllowAnonymous,
    Session,
    type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { ComponentError } from '../component.js';
import { serviceId } from '../registry.js';
import { ConnectionsService } from './connections.service.js';

@Catch(ComponentError)
class ConnectionErrorFilter {
    catch(error: ComponentError, host: ArgumentsHost) {
        let status = 409;
        if (
            error.code === 'CONNECTIONS_NOT_CONFIGURED' ||
            error.code === 'PROVIDER_UNAVAILABLE' ||
            error.code.endsWith('_UNREACHABLE') ||
            error.code.endsWith('_RATE_LIMITED')
        ) {
            status = 503;
        } else if (
            error.code === 'SERVICE_ACCESS_DENIED' ||
            error.code.endsWith('_MISSING_PERMISSIONS')
        ) {
            status = 403;
        } else if (error.code.endsWith('_NOT_FOUND')) {
            status = 404;
        }
        host.switchToHttp()
            .getResponse<Response>()
            .status(status)
            .json({ code: error.code, message: error.message });
    }
}

@Controller()
@UseFilters(ConnectionErrorFilter)
export class ConnectionsController {
    constructor(
        @Inject(ConnectionsService)
        private readonly connections: ConnectionsService,
    ) {}

    @Get('connections')
    list(@Session() session: UserSession) {
        return this.connections.list(session.user.id);
    }

    @Post('services/:serviceId/connections/authorize')
    @HttpCode(200)
    authorize(
        @Session() session: UserSession,
        @Param('serviceId') service: string,
        @Body('returnTo') destination: unknown,
    ) {
        const id = serviceId(service);
        if (!id) throw new NotFoundException('Service not found');
        return this.connections.authorize(session.user.id, id, destination);
    }

    @Get('services/:serviceId/connections/callback')
    @AllowAnonymous()
    @Redirect(undefined, 303)
    async callback(
        @Param('serviceId') service: string,
        @Query('state') state: unknown,
        @Query('code') code: unknown,
        @Query('error') error: unknown,
    ) {
        const id = serviceId(service);
        if (!id) throw new NotFoundException('Service not found');
        return { url: await this.connections.callback(id, state, code, error) };
    }

    @Get('connections/:connectionId/options/:optionsKey')
    options(
        @Session() session: UserSession,
        @Param('connectionId') id: string,
        @Param('optionsKey') key: string,
        @Query('guildId') guildId?: string,
        @Query('cursor') cursor?: string,
    ) {
        return this.connections.options(
            session.user.id,
            id,
            key,
            guildId,
            cursor,
        );
    }

    @Delete('connections/:connectionId')
    @HttpCode(204)
    disconnect(
        @Session() session: UserSession,
        @Param('connectionId') id: string,
    ) {
        return this.connections.disconnect(session.user.id, id);
    }
}
