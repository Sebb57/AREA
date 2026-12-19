import { ComponentError } from '../component.js';
import type { ServiceId } from '../registry.js';
import type { Credentials } from './connection-store.js';

const providers = {
    github: {
        authorize: 'https://github.com/login/oauth/authorize',
        token: 'https://github.com/login/oauth/access_token',
        scopes: 'repo',
    },
    discord: {
        authorize: 'https://discord.com/oauth2/authorize',
        token: 'https://discord.com/api/oauth2/token',
        scopes: 'identify guilds bot',
    },
} as const;

function client(service: ServiceId) {
    const id = process.env[`${service.toUpperCase()}_CLIENT_ID`];
    const secret = process.env[`${service.toUpperCase()}_CLIENT_SECRET`];
    if (!id || !secret || !process.env.BETTER_AUTH_URL) {
        throw new ComponentError(
            'CONNECTIONS_NOT_CONFIGURED',
            `${service} OAuth is not configured`,
        );
    }
    const redirect = new URL(
        `/services/${service}/connections/callback`,
        process.env.BETTER_AUTH_URL,
    ).href;
    return { id, secret, redirect };
}

export function authorizationUrl(
    service: ServiceId,
    state: string,
    codeChallenge: string,
) {
    const { id, redirect } = client(service);
    const provider = providers[service];
    const url = new URL(provider.authorize);
    url.search = new URLSearchParams({
        client_id: id,
        response_type: 'code',
        redirect_uri: redirect,
        scope: provider.scopes,
        state,
        ...(service === 'github'
            ? { code_challenge: codeChallenge, code_challenge_method: 'S256' }
            : { permissions: '68608' }),
    }).toString();
    return url.href;
}

interface TokenResponse {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    refresh_token_expires_in?: number;
    scope?: string;
    error?: string;
}

export async function exchangeToken(
    service: ServiceId,
    code: string,
    verifier: string,
) {
    return tokenRequest(service, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: client(service).redirect,
        ...(service === 'github' && { code_verifier: verifier }),
    });
}

export async function refreshToken(service: ServiceId, token: string) {
    return tokenRequest(service, {
        grant_type: 'refresh_token',
        refresh_token: token,
    });
}

async function tokenRequest(service: ServiceId, data: Record<string, string>) {
    const { id, secret } = client(service);
    let response: Response;
    let payload: TokenResponse;
    try {
        response = await fetch(providers[service].token, {
            method: 'POST',
            headers: { Accept: 'application/json' },
            body: new URLSearchParams({
                client_id: id,
                client_secret: secret,
                ...data,
            }),
            signal: AbortSignal.timeout(8_000),
            redirect: 'error',
        });
        payload = (await response.json()) as TokenResponse;
    } catch {
        throw new ComponentError(
            'PROVIDER_UNAVAILABLE',
            'The OAuth provider could not be reached',
        );
    }
    if (response.status === 429 || response.status >= 500) {
        throw new ComponentError(
            'PROVIDER_UNAVAILABLE',
            'The OAuth provider is temporarily unavailable',
        );
    }
    if (!response.ok || !payload.access_token) {
        throw new ComponentError(
            'CONNECTION_EXPIRED',
            'The OAuth provider refused the credentials',
        );
    }
    const now = Date.now();
    const credentials: Credentials = {
        token: payload.access_token,
        ...(payload.refresh_token && { refreshToken: payload.refresh_token }),
        ...(payload.expires_in !== undefined && {
            expiresAt: now + payload.expires_in * 1000,
        }),
        ...(payload.refresh_token_expires_in !== undefined && {
            refreshExpiresAt: now + payload.refresh_token_expires_in * 1000,
        }),
    };
    return {
        credentials,
        scopes: payload.scope?.split(/[ ,]+/).filter(Boolean),
    };
}

export async function revokeToken(
    service: ServiceId,
    credentials: Credentials,
) {
    const { id, secret } = client(service);
    const response = await (service === 'github'
        ? fetch(
              `https://api.github.com/applications/${encodeURIComponent(id)}/token`,
              {
                  method: 'DELETE',
                  headers: {
                      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
                      Accept: 'application/vnd.github+json',
                      'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ access_token: credentials.token }),
                  signal: AbortSignal.timeout(8_000),
                  redirect: 'error',
              },
          )
        : fetch('https://discord.com/api/oauth2/token/revoke', {
              method: 'POST',
              headers: {
                  Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
              },
              body: new URLSearchParams({
                  token: credentials.refreshToken ?? credentials.token,
              }),
              signal: AbortSignal.timeout(8_000),
              redirect: 'error',
          }));
    if (!response.ok && response.status !== 404)
        throw new ComponentError(
            'PROVIDER_UNAVAILABLE',
            'Token revocation failed',
        );
}
