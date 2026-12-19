import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { AuthModule as BetterAuthModule } from '@thallesp/nestjs-better-auth';
import type { Request, Response } from 'express';
import { auth, prisma } from './auth.js';

const routes = new Set([
    'POST /api/auth/sign-up/email',
    'POST /api/auth/send-verification-email',
    'GET /api/auth/verify-email',
    'POST /api/auth/sign-in/username',
    'POST /api/auth/sign-in/social',
    'GET /api/auth/expo-authorization-proxy',
    'GET /api/auth/callback/google',
    'GET /api/auth/get-session',
    'POST /api/auth/sign-out',
]);

@Module({
    imports: [
        BetterAuthModule.forRoot({
            auth,
            disableTrustedOriginsCors: true,
            middleware: (req: Request, res: Response, next: () => void) => {
                if (routes.has(`${req.method} ${req.path}`)) return next();
                res.sendStatus(404);
            },
        }),
    ],
})
export class AuthModule implements OnApplicationShutdown {
    onApplicationShutdown() {
        return prisma.$disconnect();
    }
}
