# Setup

Follow these steps to run AREA from a fresh clone.

**Contents:**

- [1. Install the tools](#1-install-the-tools)
- [2. Get the repository](#2-get-the-repository)
- [3. Configure Git](#3-configure-git)
- [4. Configure the environment](#4-configure-the-environment)
- [5. Install the dependencies](#5-install-the-dependencies)
- [6. Start the stack](#6-start-the-stack)
- [7. Check that everything works](#7-check-that-everything-works)
- [Troubleshooting](#troubleshooting)

---

## 1. Install the tools

You need Git, Docker Engine with the Compose plugin, Node.js 24 and bun 1.2 or newer. [Dependencies](./dependencies.md) gives the versions, and how to install each one on Linux, macOS and Windows (through WSL 2).

Check them before going further: each command should print a version and no error.

```bash
git --version
docker --version
docker compose version
docker run --rm hello-world
node --version
bun --version
```

---

## 2. Get the repository

We work on the GitHub repository [`Sebb57/AREA`](https://github.com/Sebb57/AREA). Clone it with SSH:

```bash
git clone git@github.com:Sebb57/AREA.git
cd AREA
git switch dev            # all work starts from dev
```

The Epitech repository (`EpitechPGE3-2026/G-YEP-500-BDX-5-1-area-3`) is a **mirror**: the `mirror to epitech` workflow copies every branch and tag of `Sebb57/AREA` to it, and removes there whatever was removed here. Don't push to it directly: anything pushed only there is erased by the next mirror.

If `git clone` answers `Permission denied (publickey)`, your SSH key isn't on your GitHub account. Follow GitHub's guide to [add an SSH key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/adding-a-new-ssh-key-to-your-github-account), and ask to be added as a collaborator if you can clone but not push.

---

## 3. Configure Git

Set your name and GitHub email for this repository before committing.

```bash
git config user.name  "Firstname Lastname"
git config user.email "you@example.com"     # an email linked to your GitHub account
```

See [Git](../methodology/git.md) and [Merge requests](../methodology/merge_request.md) for the contribution workflow.

---

## 4. Configure the environment

The settings that change from one machine to another live in two `.env` files, both ignored by Git: never commit them. Start from the examples:

```bash
cp .env.example .env                  # database container
cp server/.env.example server/.env    # server
```

### Database: `.env`

The root `.env` is read by Docker Compose, so by `bun run db:up` and `bun run all`.

| Variable            | Default | Used by                                              |
| ------------------- | ------- | ---------------------------------------------------- |
| `POSTGRES_USER`     | `area`  | `db` service: user created at the first start        |
| `POSTGRES_PASSWORD` | `area`  | `db` service: password of that user                  |
| `POSTGRES_DB`       | `area`  | `db` service: database created at the first start    |
| `POSTGRES_PORT`     | `5432`  | Port of your machine where the database is reachable |

The defaults work as they are. Change `POSTGRES_PORT` if port 5432 is already used on your machine (for example by a PostgreSQL installed outside Docker).

> **Note:** the user, password and database are only applied the **first** time the database starts. To change them afterwards, you have to delete the database volume (`docker compose down -v`), which deletes its data.

### Server: `server/.env`

`server/.env` is read by the server when it starts, and by Prisma. One value has no default and must be set before the first start:

```bash
openssl rand -hex 32    # paste the output as BETTER_AUTH_SECRET in server/.env
```

| Variable                                   | Default                                      | Used for                                                |
| ------------------------------------------ | -------------------------------------------- | ------------------------------------------------------- |
| `DATABASE_URL`                             | `postgresql://area:area@127.0.0.1:5432/area` | Connection to the database, by the server and by Prisma |
| `PORT`                                     | `3000`                                       | Port of the server                                      |
| `BETTER_AUTH_URL`                          | `http://localhost:3000`                      | Public address of the server, used by authentication    |
| `BETTER_AUTH_SECRET`                       | _(none)_                                     | Signs the sessions: required                            |
| `WEB_ORIGIN`                               | `http://localhost:5173`                      | Web client allowed to call the server (CORS)            |
| `SMTP_URL`, `SMTP_FROM`, `MAILPIT_URL`     | Mailpit on `127.0.0.1`                       | Confirmation emails, caught by Mailpit in local         |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Placeholders                                 | Google sign-in (optional)                               |
| `DISCORD_BOT_TOKEN`                        | _(empty)_                                    | Discord bot of the Discord service (optional)           |

The two files must agree: `DATABASE_URL` holds the user, password, port and database of the root `.env`, and the port in `BETTER_AUTH_URL` must be `PORT`. If you change one side, change the other. Setting up Google sign-in and the authentication test are described in the [README](../../README.md#test-authentication).

### Discord bot: `DISCORD_BOT_TOKEN`

The Discord service uses one bot for the whole application: it receives the messages for `discord.message_posted` and posts the messages of `discord.send_message`. Without a token, the server still starts, logs `Set DISCORD_BOT_TOKEN to start the Discord bot` and the Discord components fail with `DISCORD_BOT_NOT_CONFIGURED`. Each developer uses their own bot, because Discord allows only one connection per bot token and two servers would steal each other's events.

1. Open the [Discord developer portal](https://discord.com/developers/applications), click **New Application** and name it.
2. In **Bot**, click **Reset Token** and paste the token as `DISCORD_BOT_TOKEN` in `server/.env`. Discord shows it only once.
3. Still in **Bot**, turn on **Message Content Intent**. Without it, Discord refuses the connection and the bot can't read what a message says.
4. Copy the **Application ID** from **General Information**, then open this link to add the bot to your test server:

   ```text
   https://discord.com/oauth2/authorize?client_id=<application-id>&scope=bot&permissions=68608
   ```

   `68608` grants View Channels, Send Messages and Read Message History, the only permissions the bot needs.

Users can also install the bot during Discord authorization.

To find a server or channel ID, turn on **Developer Mode** in Discord (User Settings, Advanced), then right-click the server or channel and choose **Copy ID**.

### Workflow service connections

Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` from a GitHub OAuth app. Set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `DISCORD_BOT_TOKEN` from the same Discord application. Register `/services/github/connections/callback` and `/services/discord/connections/callback` on your `BETTER_AUTH_URL` in the corresponding applications. [GitHub OAuth setup](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) · [Discord OAuth setup](https://docs.discord.com/developers/topics/oauth2)

Set `SERVICE_CONNECTIONS_KEY` to the output of `openssl rand -base64 32`. Keep that key across server restarts because it protects saved service credentials. Restart NestJS after editing `server/.env`. [Workflow demo](./mvp.md#acceptance-demo)

---

## 5. Install the dependencies

From the repository root, once after cloning and again after each pull that changes a `package.json` or `bun.lock`:

```bash
bun install
```

---

## 6. Start the stack

The root `package.json` provides one script per common action. Run them from the repository root:

| Command           | What it does                                                                     |
| ----------------- | -------------------------------------------------------------------------------- |
| `bun run all`     | Starts the database, waits until it is ready, then the server and the web client |
| `bun run db:up`   | Starts only the database, in the background, and waits until it is ready         |
| `bun run db:down` | Stops and removes the database container (its data stays in the volume)          |
| `bun run back`    | Starts the server in watch mode (it restarts on every change)                    |
| `bun run front`   | Starts the web client in watch mode (the page reloads on every change)           |

Before the first start, the database needs its tables. Start it, then let Prisma generate its client and apply the committed migrations:

```bash
bun run db:up
bun run --filter server db:generate    # generate the Prisma client
bun run --filter server db:migrate     # apply the committed migrations
```

Run the last two again after each pull that changes `server/prisma/`. To write a migration yourself, see [Prisma](./tools.md#prisma).

Then use `bun run all`. When you only work on one side, start the database once with `bun run db:up`, then `bun run back` or `bun run front` in its own terminal.

For local confirmation emails, run `docker compose up -d --wait mailpit`.

### Services

The services run inside the server: there is no separate process to start.

| Service | What starts with the server                                                                                                    |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Discord | The bot connects to the Discord Gateway when `DISCORD_BOT_TOKEN` is set, reconnects on its own and stops with the server. |
| GitHub  | Nothing: GitHub components call the REST API with the user's connection when a workflow runs.                                 |

With a token, the server log shows `Discord bot connected as <bot name>`. With service connections configured, the workflow engine polls GitHub and listens for Discord messages inside NestJS.

| Part       | Address                                                                             |
| ---------- | ----------------------------------------------------------------------------------- |
| Server     | <http://localhost:3000>                                                             |
| Web client | <http://localhost:5173>                                                             |
| Database   | `localhost:5432` (or your `POSTGRES_PORT`), user, password and database from `.env` |

Stop the server and the web client with `Ctrl+C`, then the database with `bun run db:down`.

---

## 7. Check that everything works

With the stack started:

```bash
curl http://localhost:3000              # the server answers "Hello World!"
                                        # the server log shows "Discord bot connected as …" if DISCORD_BOT_TOKEN is set
docker compose ps                       # the db service is "healthy"
bun run --filter server test            # server unit tests
bun run --filter server test:e2e        # server end-to-end tests
bun run --filter server lint            # server linter
bun run --filter web lint               # web client linter
```

Open <http://localhost:5173> to check that the web client loads.

---

## Troubleshooting

| Symptom                                                                           | Cause and fix                                                                                                                           |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run db:up` fails with `port is already allocated`                            | Free port 5432 or update `POSTGRES_PORT` in `.env` and `DATABASE_URL` in `server/.env`. |
| `bun run back` fails with `EADDRINUSE: address already in use :::3000`            | Free port 3000 or update `PORT` and `BETTER_AUTH_URL` in `server/.env`. |
| `password authentication failed for user "area"`                                  | The database volume was created with other credentials. Put them back in `.env`, or reset it with `docker compose down -v` (data loss). |
| The server stops at start with `Set PORT …` or `Set DATABASE_URL …`               | `server/.env` is missing or incomplete. Create it from `server/.env.example` ([step 4](#server-serverenv)).                             |
| `Cannot find module …/generated/prisma/client.js` or `The table … does not exist` | The Prisma client or the migrations are missing. Run `db:generate` and `db:migrate` ([step 6](#6-start-the-stack)).                     |
| `Cannot find module …` after a pull                                               | A dependency was added. Run `bun install` again.                                                                                        |
| `Discord bot stopped (gateway close 4004)`                                        | The bot token is wrong or was reset. Copy a new one into `DISCORD_BOT_TOKEN` ([Discord bot](#discord-bot-discord_bot_token)).           |
| `Discord bot stopped (gateway close 4014)`                                        | **Message Content Intent** is off. Turn it on in the developer portal, in **Bot**, and restart the server.                              |
| A Discord run fails with `DISCORD_MISSING_PERMISSIONS` or `DISCORD_CHANNEL_NOT_FOUND` | The bot isn't on the server or can't see the channel. Add it again with the invitation link, or check the channel permissions.      |
| `permission denied while trying to connect to the Docker daemon`                  | See [Dependencies troubleshooting](./dependencies.md#troubleshooting).                                                                  |

More symptoms related to the tools themselves are in [Dependencies](./dependencies.md#troubleshooting).
