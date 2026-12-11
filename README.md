# AREA

## Run the backend locally

Run these commands from the repository root with Bun, Node.js and Docker Compose.

### First launch

```sh
test -f server/.env || cp server/.env.example server/.env
bun install
```

Set `BETTER_AUTH_SECRET` in `server/.env` to the output of `openssl rand -hex 32`.
If port `5432` is occupied, set `POSTGRES_PORT` and use the same port in
`DATABASE_URL` in that file. Keep `PORT` and the local port in `BETTER_AUTH_URL`
aligned.

Start PostgreSQL, generate the Prisma client, then apply the committed
migrations before starting NestJS.

```sh
docker compose --env-file server/.env up -d --wait db mailpit
bun run --filter server db:generate
bun run --filter server db:migrate
bun run back
```

### Daily launch

With dependencies installed and migrations applied, start the database and
the backend in watch mode.

```sh
docker compose --env-file server/.env up -d --wait db mailpit
bun run back
```

After pulling schema or migration changes, run `db:generate` and `db:migrate`
again before starting the backend. Restart NestJS after editing `server/.env`.

With the example configuration, `GET http://localhost:3000/api/auth/get-session`
returns `null` in a browser with no session.

### Test authentication

Sign-up sends a confirmation email, and sign-in is refused until the address
is confirmed, so Mailpit must run alongside the database. With the backend
running, run the test in another terminal. The test creates an account,
confirms its email, and checks session creation and revocation.

```sh
bun run --filter server test:auth
```

Open the inbox at the `MAILPIT_URL` from `server/.env`, which is
`http://127.0.0.1:8025` in the example.

To enable Google sign-in, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and
register the Google callback at `/api/auth/callback/google` on
`BETTER_AUTH_URL`. After restarting the backend, run
`bun run --filter server test:auth --google` to check the Google authorization
and Expo redirects. Set `MOBILE_ORIGIN` to the Expo app scheme for a mobile
callback. Completing Google sign-in requires the browser.
