# AREA

## Run the backend locally

For a fresh clone, follow the [setup guide](docs/technical/setup.md).
After setup, run the backend from the repository root.

```sh
bun run db:up
bun run back
```

### Test authentication

Run the smoke test against the local backend with `SMTP_URL` pointing to Mailpit.

```sh
docker compose up -d --wait mailpit
bun run --filter server test:auth
```

The local inbox defaults to <http://127.0.0.1:8025>.

To enable Google sign-in, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and
register the Google callback at `/api/auth/callback/google` on
`BETTER_AUTH_URL`. Restart the backend and run
`bun run --filter server test:auth --google` to check the Google authorization
URL and Expo proxy redirect. Set `MOBILE_ORIGIN` to the Expo app scheme for a
mobile callback. Completing Google sign-in requires the browser.
