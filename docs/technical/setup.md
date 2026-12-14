# Setup

This page takes you from an empty machine to the AREA stack running locally, in order. Each step links to the page that explains it in detail; follow this one first, and come back to the others when you need them.

**Contents:**

- [1. Install the tools](#1-install-the-tools)
- [2. Get the repository](#2-get-the-repository)
- [3. Configure Git](#3-configure-git)
- [4. Configure the environment](#4-configure-the-environment)
- [5. Install the dependencies](#5-install-the-dependencies)
- [6. Start the stack](#6-start-the-stack)
- [7. Check that everything works](#7-check-that-everything-works)
- [Day to day](#day-to-day)
- [Troubleshooting](#troubleshooting)
- [Checklist](#checklist)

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

Commits must carry your name and the email of your GitHub account, so they are counted as yours (the history supports each member's [contribution](../methodology/git.md#why-it-matters)):

```bash
git config user.name  "Firstname Lastname"
git config user.email "you@example.com"     # an email linked to your GitHub account
```

Without `--global`, this only applies to this repository, which is useful if you use another identity elsewhere.

Then install the `archive_branch` shell function, which cleans up your branches once they are merged: copy it from [Archiving a merged branch](../methodology/branch_archive.md#install-the-archive_branch-function) into your `~/.zshrc` or `~/.bashrc`, and open a new terminal.

Before your first change, read [Git](../methodology/git.md) (branch names, commit messages) and [Merge requests](../methodology/merge_request.md).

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

The two files must agree: `DATABASE_URL` holds the user, password, port and database of the root `.env`, and the port in `BETTER_AUTH_URL` must be `PORT`. If you change one side, change the other. Setting up Google sign-in and the authentication test are described in the [README](../../README.md#test-authentication).

---

## 5. Install the dependencies

From the repository root, once after cloning and again after each pull that changes a `package.json` or `bun.lock`:

```bash
bun install
```

This installs the dependencies of every package of the workspace (`server`, `web`, `packages/*`) from `bun.lock`, so everyone gets exactly the same versions. Use only bun in this repository, never `npm`, `yarn` or `pnpm` (see [Package manager](./tools.md#package-manager)).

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

| Part       | Address                                                                             |
| ---------- | ----------------------------------------------------------------------------------- |
| Server     | <http://localhost:3000>                                                             |
| Web client | <http://localhost:5173>                                                             |
| Database   | `localhost:5432` (or your `POSTGRES_PORT`), user, password and database from `.env` |

Stop the server and the web client with `Ctrl+C`, then the database with `bun run db:down`.

The full delivery stack (`docker compose up --build` with the server, web and mobile images) comes later. _(planned)_ It will be described in [Tools](./tools.md#docker-compose) and here.

---

## 7. Check that everything works

With the stack started:

```bash
curl http://localhost:3000              # the server answers "Hello World!"
docker compose ps                       # the db service is "healthy"
bun run --filter server test            # server unit tests
bun run --filter server test:e2e        # server end-to-end tests
bun run --filter server lint            # server linter
bun run --filter web lint               # web client linter
```

Open <http://localhost:5173> in a browser: the web client page shows. If all of this works, you are ready to [create your first branch](../methodology/git.md#workflow-at-a-glance).

---

## Day to day

```bash
git switch dev && git pull        # start from an up-to-date dev
bun install                       # if package.json or bun.lock changed
bun run --filter server db:generate && bun run --filter server db:migrate   # if server/prisma/ changed
git switch -c feat/<description>  # one branch per change
bun run all                       # work, commit, push, open a merge request
archive_branch <branch>           # once the merge request is merged
```

---

## Troubleshooting

| Symptom                                                                           | Cause and fix                                                                                                                           |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run db:up` fails with `port is already allocated`                            | Port 5432 is taken, often by a local PostgreSQL. Stop it, or set another `POSTGRES_PORT` in `.env`.                                     |
| `bun run back` fails with `EADDRINUSE: address already in use :::3000`            | A server is already running, maybe in another terminal. Stop it, or start this one with `PORT=3001 bun run back`.                       |
| `password authentication failed for user "area"`                                  | The database volume was created with other credentials. Put them back in `.env`, or reset it with `docker compose down -v` (data loss). |
| The server stops at start with `Set PORT …` or `Set DATABASE_URL …`               | `server/.env` is missing or incomplete. Create it from `server/.env.example` ([step 4](#server-serverenv)).                             |
| `Cannot find module …/generated/prisma/client.js` or `The table … does not exist` | The Prisma client or the migrations are missing. Run `db:generate` and `db:migrate` ([step 6](#6-start-the-stack)).                     |
| `Cannot find module …` after a pull                                               | A dependency was added. Run `bun install` again.                                                                                        |
| `permission denied while trying to connect to the Docker daemon`                  | See [Dependencies troubleshooting](./dependencies.md#troubleshooting).                                                                  |

More symptoms related to the tools themselves are in [Dependencies](./dependencies.md#troubleshooting).

---

## Checklist

- [ ] Every command of [step 1](#1-install-the-tools) prints a version.
- [ ] The repository is cloned from `Sebb57/AREA`, and I am on `dev`.
- [ ] `git config user.name` and `git config user.email` give my name and my GitHub email.
- [ ] `type archive_branch` says it is a shell function.
- [ ] `.env` and `server/.env` exist and are not tracked (`git status` doesn't show them).
- [ ] `BETTER_AUTH_SECRET` is set in `server/.env`.
- [ ] `bun run --filter server db:migrate` says the migrations are applied.
- [ ] `bun run all` starts without error, and the server and web client answer.
