# Technical documentation

This folder is for anyone who builds, runs or extends AREA. It explains how the product is put together and why. Start here, then follow the link to the page you need.

New to the project? Read [Dependencies](./dependencies.md), then [Tools](./tools.md), and you should be able to build and run the stack.

---

## Contents

| Page                                                | What you will find                                                              | Status                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------ |
| [Dependencies](./dependencies.md)                   | What to install, its role, and how on Linux, macOS and Windows                  | Written                  |
| [Tools](./tools.md)                                 | Docker Compose, package manager, scripts and Git conventions                    | Written; scripts planned |
| [Technology selection](./selection/README.md)       | Summary of the choices and the benchmarks they rely on                          | Written                  |
| [Back-end selection](./selection/backend.md)        | NestJS against Fastify, FastAPI and Go                                          | Written                  |
| [Persistence selection](./selection/persistence.md) | PostgreSQL against MySQL, MongoDB and SQLite                                    | Written                  |
| [ORM selection](./selection/orm.md)                 | Prisma against Drizzle, TypeORM and Kysely                                      | Written                  |
| [Front-end selection](./selection/frontend.md)      | React and React Native (Expo) against the other web and mobile options          | Written                  |
| Architecture                                        | Components, how they talk to each other, back-end layout                        | To write                 |
| Workflow model                                      | Triggers, conditions, reactions, `{{ node.key }}` references, failure semantics | To write                 |
| [Persistence model](./architecture/Backend/persistence_model.md) | Proposed PostgreSQL tables, relationships, constraints and run history          | Planned                  |
| [Back-end API routes](./architecture/Backend/backend_api.md) | Initial NestJS API plan for accounts, services, connections, workflows and admin | Planned                 |
| Additional requirements                             | Selected features, and where each acceptance criterion can be observed          | To write                 |
| Architecture decisions                              | One record per decision in `decisions/`: alternatives, consequences, revisions  | To write                 |

The pages marked _To write_ come next. Add each one to this folder and link it here when it exists.

Other documentation lives next door:

- [`../user/`](../user/README.md): how to use AREA as an end user.
- [`../methodology/`](../methodology/README.md): how the team works and plans.
- [`../project/`](../project/): the subject and its appendices (PDF).

---

## Stack at a glance

These choices are final. Each selection document explains the alternatives we considered and why we picked this one.

| Part        | Technology                                                         | Details                                                        |
| ----------- | ------------------------------------------------------------------ | -------------------------------------------------------------- |
| Back-end    | NestJS 12, TypeScript                                              | [Back-end selection](./selection/backend.md)                   |
| Persistence | PostgreSQL 18                                                      | [Persistence selection](./selection/persistence.md)            |
| ORM         | Prisma ORM 7 (pinned to `^7`)                                      | [ORM selection](./selection/orm.md)                            |
| Web client  | React + Vite                                                       | [Web comparison](./selection/frontend.md#web-comparison)       |
| Mobile      | React Native (Expo)                                                | [Mobile comparison](./selection/frontend.md#mobile-comparison) |
| Auth        | Better Auth (login, OIDC) + our own code for service OAuth2 tokens | [Better Auth in NestJS](./selection/backend.md#better-auth)    |
| Build & run | Docker Compose, bun                                                | [Tools](./tools.md#docker-compose)                             |

---

## Quick start

Follow the [first launch instructions](../../README.md#first-launch) to
configure `server/.env`, generate the Prisma client and apply migrations.
For subsequent launches, run these commands from the repository root.

```bash
docker compose --env-file server/.env up -d --wait db
bun run back
```

See [local authentication tests](../../README.md#test-authentication) for Mailpit
and Google sign-in.

---

## Writing a technical page

Refer to our methodology documentation on [how to write technical documentation](../methodology/writing/technical.md): page structure, style, status markers, and the template for architecture decision records.
