# AREA

## Run the project locally

Requires Bun, Node.js, OpenSSL and Docker Compose.

```sh
bun run setup   # first launch: env files, secret, dependencies, database, migrations
bun run all     # database, backend and web client
```

`bun run back` and `bun run front` start one side only. Confirmation emails
land in Mailpit at http://127.0.0.1:8025.

| Script                   | Effect                                    |
| ------------------------ | ----------------------------------------- |
| `bun run db:up`          | Start PostgreSQL and Mailpit              |
| `bun run db:down`        | Stop them                                 |
| `bun run db:migrate`     | Apply the migrations                      |
| `bun run db:migrate:dev` | Create a migration from the Prisma schema |
| `bun run db:reset`       | Drop the local database and replay them   |

### Test authentication

Sign-up sends a confirmation email, and sign-in is refused until the address
is confirmed, so Mailpit must run alongside the database. With the backend
running, run the test in another terminal. The test creates an account,
confirms its email, and checks session creation and revocation.

For a fresh clone, follow the [setup guide](docs/technical/setup.md).
After setup, run the backend from the repository root.

```sh
bun run db:up
bun run back
```

Set `DISCORD_BOT_TOKEN` in `server/.env` to start the Discord bot with the
server. The [Discord bot setup](docs/technical/setup.md#discord-bot-discord_bot_token)
explains how to create the bot and add it to a test server.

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
