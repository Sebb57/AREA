import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
    const port = Number(process.env.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('Set PORT to a valid TCP port');
    }

    const app = await NestFactory.create(AppModule, { bodyParser: false });
    app.enableCors({
        origin: process.env.WEB_ORIGIN || false,
        credentials: true,
    });
    app.enableShutdownHooks();
    await app.listen(port);
}
await bootstrap();
