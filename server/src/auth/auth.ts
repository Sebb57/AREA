import 'dotenv/config';
import { expo } from '@better-auth/expo';
import { PrismaPg } from '@prisma/adapter-pg';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { admin, username } from 'better-auth/plugins';
import nodemailer from 'nodemailer';
import { PrismaClient } from '../generated/prisma/client.js';
import { postgresStorage } from './postgres-storage.js';

const {
    DATABASE_URL,
    BETTER_AUTH_URL,
    BETTER_AUTH_SECRET,
    WEB_ORIGIN,
    MOBILE_ORIGIN,
    SMTP_URL,
    SMTP_FROM,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
} = process.env;

if (!DATABASE_URL || !BETTER_AUTH_URL || !SMTP_URL || !SMTP_FROM) {
    throw new Error(
        'Set DATABASE_URL, BETTER_AUTH_URL, SMTP_URL and SMTP_FROM',
    );
}
if (!BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32) {
    throw new Error(
        'Set BETTER_AUTH_SECRET to a secret of at least 32 characters',
    );
}
if (Boolean(GOOGLE_CLIENT_ID) !== Boolean(GOOGLE_CLIENT_SECRET)) {
    throw new Error(
        'Set both Google OAuth credentials to enable Google sign-in',
    );
}

export const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: DATABASE_URL }),
});
const mail = nodemailer.createTransport(SMTP_URL);

export const auth = betterAuth({
    baseURL: BETTER_AUTH_URL,
    secret: BETTER_AUTH_SECRET,
    trustedOrigins: [WEB_ORIGIN, MOBILE_ORIGIN].filter(
        (origin): origin is string => Boolean(origin),
    ),
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    secondaryStorage: postgresStorage(prisma),
    session: { storeSessionInDatabase: false, cookieCache: { enabled: false } },
    verification: { storeInDatabase: false },
    rateLimit: { storage: 'secondary-storage' },
    account: { encryptOAuthTokens: true },
    user: {
        additionalFields: {
            serviceConnectionsEnvelope: {
                type: 'string',
                required: false,
                input: false,
                returned: false,
            },
        },
    },
    plugins: [username({ displayUsername: false }), admin(), expo()],
    emailAndPassword: { enabled: true, requireEmailVerification: true },
    emailVerification: {
        sendOnSignUp: true,
        sendOnSignIn: true,
        sendVerificationEmail: async ({ user, url }) => {
            await mail.sendMail({
                from: SMTP_FROM,
                to: user.email,
                subject: 'Confirm your AREA account',
                text: `Confirm your email address to sign in to AREA:\n\n${url}`,
            });
        },
    },
    socialProviders:
        GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
            ? {
                  google: {
                      clientId: GOOGLE_CLIENT_ID,
                      clientSecret: GOOGLE_CLIENT_SECRET,
                  },
              }
            : {},
    hooks: {
        before: createAuthMiddleware(async ({ path, body }) => {
            if (
                path === '/sign-up/email' &&
                (typeof body?.username !== 'string' || !body.username.trim())
            ) {
                throw new APIError('BAD_REQUEST', {
                    message: 'Username is required.',
                });
            }
        }),
    },
});
