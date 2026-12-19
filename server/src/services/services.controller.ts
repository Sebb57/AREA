import { Controller, Get } from '@nestjs/common';
import type { ComponentDefinition } from './component.js';
import { connectors } from './registry.js';

function describe({
    id,
    name,
    description,
    params,
    outputs,
    scopes,
}: ComponentDefinition) {
    return { id, name, description, params, outputs, scopes };
}

@Controller('services')
export class ServicesController {
    @Get()
    list() {
        return {
            schemaVersion: 1,
            services: connectors.map(
                ({ id, name, description, actions, reactions }) => ({
                    id,
                    name,
                    description,
                    actions: actions.map(describe),
                    reactions: reactions.map(describe),
                }),
            ),
        };
    }
}
