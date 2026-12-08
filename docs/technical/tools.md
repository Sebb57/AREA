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

The subject requires the whole product to be buildable and runnable with Docker Compose: the server and web client must be reachable locally, and the build must produce an installable Android APK. _(planned)_

```bash
docker compose up --build          # build images and start the stack (Ctrl+C to stop)
docker compose up --build -d       # same, in the background
docker compose ps                  # what is running, and on which ports
docker compose logs -f server      # follow the logs of one service
docker compose down                # stop and remove containers
docker compose down -v             # same, and also delete the database volume (data loss)
docker compose up -d db            # start only the database, for local dev
```

| Service  | Role                        | Local address / artifact |
| -------- | --------------------------- | ------------------------ |
| `server` | NestJS API and worker       | _to fill_                |
| `web`    | React web client            | _to fill_                |
| `mobile` | Builds the Expo Android APK | _to fill_ (APK path)     |
| `db`     | PostgreSQL 18               | _to fill_                |

Rebuild (`--build`) whenever you change a `Dockerfile` or a dependency. If something looks stale, `docker compose build --no-cache <service>`.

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

The server reads and writes the database through Prisma ORM 7 (see [ORM selection](./selection/orm.md)). _(planned)_ These are the commands you will use, from the server package:

```bash
bunx prisma migrate dev --name <change>   # after editing prisma/schema.prisma: writes and applies a migration
bunx prisma generate                      # regenerates the client (migrate dev doesn't)
bunx prisma migrate deploy                # applies committed migrations, as the stack does at start
bunx prisma studio                        # browses the local database
```

> **Warning:** the `latest` tag of the `prisma` package is a Prisma 8 release candidate, which has no `migrate dev` or `generate`. Run `bunx prisma` from the server package, where `prisma@^7` is installed, and always add Prisma packages with `@^7`.

Commit the files in `prisma/migrations/` with the schema change that produced them. Never edit a migration that is already on `dev`: write a new one.

---

## Git

Branch names, commit messages and how changes reach `dev` and `main` are described in the methodology docs: [Git](../methodology/git.md) and [merge requests](../methodology/merge_request.md).
Contribution rules for services, actions, reactions and workflow nodes will live in `HOWTOCONTRIBUTE.md` at the repository root.
