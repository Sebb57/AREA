# AREA

## Run the project locally

Requires Bun, Node.js, OpenSSL and Docker Compose.

```sh
bun run setup   # first launch: env files, secret, dependencies, database, migrations
bun run all     # database, backend and web client
```

`bun run back` and `bun run front` start one side only. Confirmation emails
land in Mailpit at http://127.0.0.1:8025.

| Script                   | Effect                                     |
| ------------------------ | ------------------------------------------ |
| `bun run db:up`          | Start PostgreSQL and Mailpit               |
| `bun run db:down`        | Stop them                                  |
| `bun run db:migrate`     | Apply the migrations                       |
| `bun run db:migrate:dev` | Create a migration from the Prisma schema  |
| `bun run db:reset`       | Drop the local database and replay them    |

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
