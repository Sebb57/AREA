import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const {
    BETTER_AUTH_URL,
    MAILPIT_URL,
    MOBILE_ORIGIN,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
} = process.env;
assert.ok(BETTER_AUTH_URL, 'Set BETTER_AUTH_URL in server/.env');
const api = new URL(BETTER_AUTH_URL);
assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname),
    'Use a local AREA API',
);

async function auth(
    path: string,
    status: number,
    { body, cookie }: { body?: Record<string, unknown>; cookie?: string } = {},
) {
    const headers = new Headers({ origin: api.origin });
    if (body) headers.set('content-type', 'application/json');
    if (cookie) headers.set('cookie', cookie);

    const response = await fetch(new URL(`/api/auth${path}`, api), {
        method: body ? 'POST' : 'GET',
        headers,
        body: body && JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(7000),
    });
    assert.equal(
        response.status,
        status,
        `Unexpected status for ${path.split('?')[0]}`,
    );
    return response;
}

async function mailpitJson<T>(mailpit: URL, path: string): Promise<T> {
    const response = await fetch(new URL(path, mailpit), {
        signal: AbortSignal.timeout(5000),
    });
    assert.ok(response.ok, `Mailpit returned HTTP ${response.status}`);
    return response.json();
}

async function confirmationEmail(
    mailpit: URL,
    email: string,
    previousId?: string,
) {
    const query = new URLSearchParams({ query: `to:"${email}"`, limit: '2' });
    for (let attempt = 0; attempt < 20; attempt++) {
        const inbox = await mailpitJson<{ messages?: { ID: string }[] }>(
            mailpit,
            `/api/v1/search?${query}`,
        );
        const message = inbox.messages?.find(({ ID }) => ID !== previousId);
        if (message) {
            const { Text } = await mailpitJson<{ Text?: string }>(
                mailpit,
                `/api/v1/message/${encodeURIComponent(message.ID)}`,
            );
            const link = Text?.match(
                /https?:\/\/[^\s]+\/api\/auth\/verify-email\?[^\s]+/,
            )?.[0];
            assert.ok(link, 'The email must contain a confirmation link');
            return { id: message.ID, link: new URL(link) };
        }
        await wait(500);
    }
    const description = previousId
        ? 'a new confirmation email'
        : 'a confirmation email';
    throw new Error(`Mailpit did not receive ${description} for ${email}`);
}

async function testLocalAuth() {
    assert.ok(
        MAILPIT_URL,
        'Set MAILPIT_URL in server/.env for local auth tests',
    );
    const mailpit = new URL(MAILPIT_URL);
    const username = `smoke_${randomBytes(8).toString('hex')}`;
    const email = `${username}@example.com`;
    const password = randomBytes(18).toString('base64url');
    const credentials = { username, password };

    assert.equal(await (await auth('/get-session', 200)).json(), null);
    await auth('/sign-up/email', 400, {
        body: { name: 'Auth smoke test', email, password },
    });
    const signup = await auth('/sign-up/email', 200, {
        body: {
            name: 'Auth smoke test',
            email,
            ...credentials,
            callbackURL: api.origin,
        },
    });
    assert.equal((await signup.json()).token, null);
    const firstEmail = await confirmationEmail(mailpit, email);
    await auth('/sign-in/username', 403, { body: credentials });

    const { link } = await confirmationEmail(mailpit, email, firstEmail.id);
    assert.equal(
        link.origin,
        api.origin,
        'The confirmation link must point to the local AREA API',
    );
    await auth(`/verify-email${link.search}`, 302);
    const signedIn = await auth('/sign-in/username', 200, {
        body: credentials,
    });
    const cookie = signedIn.headers
        .getSetCookie()
        .map((entry) => entry.split(';')[0])
        .join('; ');
    assert.ok(cookie, 'Sign-in must set a session cookie');
    const { user } = await (await auth('/get-session', 200, { cookie })).json();
    assert.equal(user.username, username);
    assert.equal(user.emailVerified, true);
    assert.equal(Object.hasOwn(user, 'serviceConnectionsEnvelope'), false);

    await auth('/sign-out', 200, { body: {}, cookie });
    assert.equal(
        await (await auth('/get-session', 200, { cookie })).json(),
        null,
    );
    console.log(`Test account: ${email}`);
}

async function testGoogleAuth() {
    const social = await auth('/sign-in/social', 200, {
        body: {
            provider: 'google',
            callbackURL: MOBILE_ORIGIN || api.origin,
        },
    });
    const { url } = await social.json();
    const google = new URL(url);
    assert.equal(google.origin, 'https://accounts.google.com');
    assert.ok(
        google.searchParams.get('client_id') === GOOGLE_CLIENT_ID,
        'Unexpected Google client ID',
    );
    assert.equal(
        google.searchParams.get('redirect_uri'),
        `${api.origin}/api/auth/callback/google`,
    );
    assert.ok(google.searchParams.get('state'), 'Missing OAuth state');
    assert.ok(
        google.searchParams.get('code_challenge'),
        'Missing PKCE code challenge',
    );
    assert.equal(google.searchParams.get('code_challenge_method'), 'S256');
    const query = new URLSearchParams({ authorizationURL: google.href });
    const proxy = await auth(`/expo-authorization-proxy?${query}`, 302);
    assert.equal(proxy.headers.get('location'), google.href);
}

const googleConfigured = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

if (import.meta.main) {
    const googleOnly = process.argv.includes('--google');
    if (googleOnly) {
        assert.ok(
            googleConfigured,
            'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env and restart the backend',
        );
    }
    const { startVitest } = await import('vitest/node');
    await startVitest('test', [], {
        config: false,
        include: ['test/auth-smoke.spec.ts'],
        run: true,
        testNamePattern: googleOnly ? /Google/ : undefined,
    });
} else {
    const { describe, it } = await import('vitest');
    describe('Authentication smoke tests', () => {
        it(
            'sends and resends confirmation email, signs in and revokes the session',
            testLocalAuth,
            30_000,
        );
        it.skipIf(!googleConfigured)(
            'starts Google authorization and redirects via the Expo proxy',
            testGoogleAuth,
            20_000,
        );
    });
}
