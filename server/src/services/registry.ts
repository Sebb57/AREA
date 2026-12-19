import { discordConnector } from './discord/discord.connector.js';
import { githubConnector } from './github/github.connector.js';

export const connectors = [githubConnector, discordConnector] as const;
export type ServiceId = (typeof connectors)[number]['id'];

export function serviceId(value: string): ServiceId | undefined {
    return connectors.find((connector) => connector.id === value)?.id;
}

const components = [
    ...[...githubConnector.actions, ...githubConnector.reactions].map(
        (component) => ({
            component,
            serviceId: githubConnector.id,
        }),
    ),
    ...[...discordConnector.actions, ...discordConnector.reactions].map(
        (component) => ({
            component,
            serviceId: discordConnector.id,
        }),
    ),
];

export function componentFor(id: string) {
    return components.find(({ component }) => component.id === id);
}
