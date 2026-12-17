import { Module } from '@nestjs/common';
import { DiscordRestClient } from './discord.rest.js';

@Module({
    providers: [
        {
            provide: DiscordRestClient,
            useFactory: () => {
                const token = process.env.DISCORD_BOT_TOKEN; // TODO: no bot yet, set the token once the Discord bot is created
                if (!token)
                    throw new Error('Set DISCORD_BOT_TOKEN to use Discord');
                return new DiscordRestClient(token);
            },
        },
    ],
    exports: [DiscordRestClient],
})
export class DiscordModule {}
