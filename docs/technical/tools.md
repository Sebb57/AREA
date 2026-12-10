# Tools

This page explains which tools you use day to day on AREA, what each one is for, and the commands you will type most often.

**Contents:**

- [What you will use](#what-you-will-use)
- [Docker Compose](#docker-compose)
- [Package manager](#package-manager)
- [Package.json scripts](#packagejson-scripts)
- [Prisma](#prisma)
- [Git](#git)

---

## What you will use

For this project you will use the tools listed in [Dependencies](./dependencies.md). If you don't have them, follow the [installation section](./dependencies.md#how-to-install) of that file first, then come back here.

| Tool           | Used for                                                            | Where it runs            |
| -------------- | ------------------------------------------------------------------- | ------------------------ |
| Docker Compose | Building and running the whole product the way it will be delivered | Your machine             |
| bun            | Installing dependencies and running the scripts of each package     | Your machine, containers |
| Node.js        | Runtime behind the server, Vite and the Expo tooling                | Your machine, containers |
| Git            | Version control, branches and merge requests                        | Your machine             |

---

## Docker Compose

The current Compose file runs PostgreSQL and provides Mailpit for local email
tests. NestJS runs on the host with `bun run back`. Use the same
`server/.env` for Docker Compose and NestJS so the published database port
matches `DATABASE_URL`. [Backend setup](../../README.md#run-the-backend-locally)

```bash
docker compose --env-file server/.env up -d --wait db       # start PostgreSQL and wait for it to be ready
docker compose --env-file server/.env up -d --wait mailpit  # start the local email inbox when needed
docker compose --env-file server/.env --profile auth-test ps
```

| Process or service | Role             | Address with the example configuration |
| ------------------ | ---------------- | -------------------------------------- |
| `bun run back`     | NestJS API       | `http://localhost:3000`                |
| `db`               | PostgreSQL 18    | `127.0.0.1:5432`                       |
| `mailpit`          | Local mail inbox | `http://127.0.0.1:8025`                |

The complete Compose stack with the web client and Android APK build is planned.

---

## Package manager

We use **bun**, and only bun, to install dependencies and run scripts (see [Dependencies](./dependencies.md#bun) to install it). One tool means one lockfile, `bun.lock`, so every machine, the Docker images and the CI install exactly the same versions: that is what makes the build reproducible.

- Install from the repository root, once, after cloning or pulling: `bun install`.
- Add a dependency to one package only, not to the root, unless it is a shared dev tool.
- Commit `bun.lock` together with the `package.json` change that caused it.
- Don't use `npm`, `yarn` or `pnpm` in this repository: they would create another lockfile with different versions.

| Action                            | Command                           |
| --------------------------------- | --------------------------------- |
| Install everything                | `bun install`                     |
| Add a dependency                  | `bun add <pkg>`                   |
| Add a dev dependency              | `bun add -d <pkg>`                |
| Remove a dependency               | `bun remove <pkg>`                |
| Run a script                      | `bun run <script>`                |
| Run a script in one package       | `bun run --filter <pkg> <script>` |
| Install exactly the lockfile (CI) | `bun install --frozen-lockfile`   |

---

## Package.json scripts

These are the scripts we intend every package to expose, so that the same command works everywhere. Run them from the root to target all packages, or with `--filter` for one.

| Script      | What it does                                       |
| ----------- | -------------------------------------------------- |
| `dev`       | Start in watch mode with hot reload (`bun dev`)    |
| `build`     | Produce the production build                       |
| `start`     | Run the production build                           |
| `test`      | Run unit and functional tests                      |
| `lint`      | Check code style and common mistakes               |
| `typecheck` | Run the TypeScript compiler without emitting files |

The root `package.json` also has shortcuts to start the stack for development: `bun run all`, `db:up`, `db:down`, `back` and `front`. They are described in [Setup](./setup.md#6-start-the-stack).

---

## Prisma

The server reads and writes the database through Prisma ORM 7 (see [ORM selection](./selection/orm.md)).
From the repository root, use the server scripts to prepare the local database
after cloning or pulling schema changes.

```bash
bun run --filter server db:generate  # generate the Prisma client
bun run --filter server db:migrate   # apply committed migrations
```

To author a migration or inspect the database, run these commands from `server/`.

```bash
bunx prisma migrate dev --name <change>   # after editing prisma/schema.prisma: writes and applies a migration
bunx prisma studio                        # browses the local database
```

> **Warning:** the `latest` tag of the `prisma` package is a Prisma 8 release candidate, which has no `migrate dev` or `generate`. Run `bunx prisma` from the server package, where `prisma@^7` is installed, and always add Prisma packages with `@^7`.

Commit the files in `prisma/migrations/` with the schema change that produced them. Never edit a migration that is already on `dev`: write a new one.

---

## Git

Branch names, commit messages and how changes reach `dev` and `main` are described in the methodology docs: [Git](../methodology/git.md) and [merge requests](../methodology/merge_request.md).
Contribution rules for services, actions, reactions and workflow nodes will live in `HOWTOCONTRIBUTE.md` at the repository root.
