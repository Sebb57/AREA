import { Module } from '@nestjs/common';
import { DiscordGateway } from './discord.gateway.js';
import { DiscordRestClient } from './discord.rest.js';

const botToken = () => process.env.DISCORD_BOT_TOKEN ?? '';

@Module({
    providers: [
        {
            provide: DiscordRestClient,
            useFactory: () => new DiscordRestClient(botToken()),
        },
        {
            provide: DiscordGateway,
            useFactory: (rest: DiscordRestClient) =>
                new DiscordGateway(botToken(), rest),
            inject: [DiscordRestClient],
        },
    ],
    exports: [DiscordRestClient, DiscordGateway],
})
export class DiscordModule {}
