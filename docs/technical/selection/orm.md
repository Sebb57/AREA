# ORM technology selection

We compared four ways for the NestJS server to talk to PostgreSQL: Prisma, Drizzle, TypeORM and Kysely. We chose Prisma.

> **Choice:** Prisma ORM 7, pinned to `^7`. **Runner-up:** Drizzle ORM. See [Decision](#decision).

This page assumes the database is PostgreSQL 18 (see [Persistence selection](./persistence.md)) and the server is NestJS (see [Back-end selection](./backend.md)).

**Contents:**

- [Candidates](#candidates)
- [Criteria](#criteria)
- [Features](#features)
- [AREA's queries in each candidate](#areas-queries-in-each-candidate)
- [Security](#security)
- [Performance](#performance)
- [Community](#community)
- [Trade-offs](#trade-offs)
- [Decision](#decision)
- [Prisma in AREA](#prisma-in-area)
- [Proofs of concept](#proofs-of-concept)
- [Sources](#sources)

---

## Candidates

Versions are the npm `latest` tag on 2026-11-30.

| Candidate    | Kind                                               | Version               | How the schema is written                    |
| ------------ | -------------------------------------------------- | --------------------- | -------------------------------------------- |
| Prisma ORM 7 | ORM with a generated client                        | 7.10.1 (8.0 is an RC) | `schema.prisma`, its own language            |
| Drizzle ORM  | SQL-like query builder with an ORM layer           | 0.45.4 (1.0 is an RC) | TypeScript tables (`pgTable`)                |
| TypeORM      | Classic ORM: entities, repositories, Active Record | 1.1.3                 | Decorated classes or `EntitySchema`          |
| Kysely       | Type-safe SQL query builder, not an ORM            | 0.29.9                | A TypeScript interface describing the tables |

We also looked at MikroORM (7.2.13) and Sequelize. MikroORM's Unit of Work suits long business transactions more than our short queries, and it is the slowest entry in the [benchmark below](#per-operation-latency). Sequelize is older and less typed than the four above. Neither went further.

Using the `pg` driver with no ORM at all stays possible in each candidate: all four let us write raw SQL where we need it.

---

## Criteria

From most to least important:

| Criterion           | Why it matters for AREA                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL features | Hook deduplication needs `ON CONFLICT DO NOTHING`, the queue needs `FOR UPDATE SKIP LOCKED`, workflows are `jsonb` graphs.                  |
| Team knowledge      | The team already knows Prisma. Learning a new data layer during the MVP costs time we would rather spend on services.                       |
| Type safety         | Query results typed from the schema, so a renamed column breaks the build and not production.                                               |
| Migrations          | Versioned SQL migrations, run at deploy by a role separate from the application's (see [Persistence](./persistence.md#rights-and-secrets)). |
| Integrations        | Better Auth stores its tables through a database adapter; NestJS should have a documented way to use the ORM.                               |
| Community           | Help, examples and maintenance are easier to find for widely used tools.                                                                    |
| Performance         | AREA spends most of its time waiting on third-party APIs; a few hundred microseconds per query don't show.                                  |

---

## Features

| Feature                  | Prisma 7                                                          | Drizzle                                             | TypeORM                                        | Kysely                                       |
| ------------------------ | ----------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------- | -------------------------------------------- |
| Insert unless it exists  | `createMany({ skipDuplicates: true })`, returns a count           | `.onConflictDoNothing()`                            | `.orIgnore()` on the query builder             | `.onConflict((oc) => oc.doNothing())`        |
| Return the inserted rows | `createManyAndReturn` (PostgreSQL, CockroachDB, SQLite)           | `.returning()`                                      | `.returning()` on the query builder            | `.returning()`                               |
| `FOR UPDATE SKIP LOCKED` | Raw SQL only (`$queryRaw` or TypedSQL)                            | `.for('update', { skipLocked: true })`              | On a `SELECT` only (`setLock` + `setOnLocked`) | `.forUpdate().skipLocked()`                  |
| `jsonb` columns          | `Json` type; path filters on PostgreSQL; values typed `JsonValue` | `jsonb().$type<T>()` gives a typed column           | `jsonb` column, typed by the entity            | Typed by the table interface                 |
| Relations in one query   | `include`, `select`                                               | Relational queries (`with`)                         | `relations`, joins                             | `jsonArrayFrom` helpers, or joins            |
| Interactive transactions | `$transaction(async (tx) => …)`, savepoints since 7.5             | `db.transaction(async (tx) => …)`                   | `dataSource.transaction(async (m) => …)`       | `db.transaction().execute(async (trx) => …)` |
| Migrations               | Prisma Migrate: SQL files generated from the schema               | drizzle-kit: SQL files generated from the TS schema | Generated from entities, or written by hand    | Written by hand (`Migrator` runs them)       |
| Raw SQL, typed           | TypedSQL: `.sql` files turned into typed functions                | `sql` template inside any query                     | `query()`, untyped                             | `sql` template, typed by hand                |
| Better Auth adapter      | Official (`prismaAdapter`), Prisma 7 only                         | Official (`drizzleAdapter`)                         | None in the Better Auth docs                   | Built in: Better Auth uses Kysely itself     |
| NestJS documentation     | Official recipe, written for Prisma 7                             | None (community modules)                            | Official package, `@nestjs/typeorm`            | None (community modules)                     |

Prisma 7 changed a lot from the Prisma 6 most tutorials show. The client no longer uses a Rust query engine; it needs a driver adapter (`@prisma/adapter-pg` for us); the client is generated into a folder we choose; and since 7.10, `prisma init` writes its configuration to `prisma7.config.ts`.

> **Warning:** since October 2026, the `latest` npm tag of the `prisma` CLI is a **Prisma 8 release candidate** (8.0.0-rc.36 on 2026-11-30). The Prisma 8 CLI doesn't read `schema.prisma` and has no `generate` or `migrate dev`, and Better Auth's Prisma adapter doesn't support it yet. We pin `prisma` and `@prisma/client` to `^7`. Prisma 7 is supported for 18 months after 8.0 is published.

Drizzle has the opposite situation: `latest` is the stable 0.45.4, and 1.0 has been a release candidate (1.0.0-rc.6 on 2026-11-20) with breaking changes between candidates.

---

## AREA's queries in each candidate

The two queries that must be right, from [PostgreSQL in AREA](./persistence.md#postgresql-in-area), written as each project's documentation shows.

### Hook deduplication

A hook event must create a run only the first time it arrives. The examples below use a small event table to compare the ORM APIs. The proposed schema applies the same atomic insert to `workflow_run`. [Persistence model](../architecture/Backend/persistence_model.md#hooks-and-run-history)

```ts
// Prisma: skipDuplicates is ON CONFLICT DO NOTHING; count is 0 for a duplicate
const { count } = await prisma.hookEvent.createMany({
  data: [{ hookId, eventId }],
  skipDuplicates: true,
});
const isNew = count === 1;

// Drizzle
const rows = await db
  .insert(hookEvents)
  .values({ hookId, eventId })
  .onConflictDoNothing()
  .returning();
const isNew = rows.length === 1;

// Kysely
const rows = await db
  .insertInto("hook_events")
  .values({ hook_id: hookId, event_id: eventId })
  .onConflict((oc) => oc.doNothing())
  .returning("hook_id")
  .execute();
const isNew = rows.length === 1;
```

All four reach the same atomic statement. TypeORM's `.orIgnore()` does too.

### Claiming a run

If we write the queue ourselves rather than use pg-boss:

```ts
// Prisma: no query-builder API for row locks, so a parameterized raw query
const [run] = await prisma.$queryRaw<{ id: string }[]>`
  UPDATE runs SET status = 'running', started_at = now()
  WHERE id = (SELECT id FROM runs WHERE status = 'queued'
              ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING id`;

// Drizzle: the query builder has the lock clause
const next = db
  .select({ id: runs.id })
  .from(runs)
  .where(eq(runs.status, "queued"))
  .orderBy(runs.createdAt)
  .limit(1)
  .for("update", { skipLocked: true });
const [run] = await db
  .update(runs)
  .set({ status: "running", startedAt: sql`now()` })
  .where(inArray(runs.id, next))
  .returning({ id: runs.id });
```

This is where Prisma is weakest: the claim is SQL in a string, typed by hand. It is one query, and pg-boss makes it unnecessary if we keep pg-boss, since pg-boss runs its own SQL in its own `pgboss` schema whatever the ORM.

---

## Security

| Protection               | Prisma 7                                                                           | Drizzle                                | TypeORM                                       | Kysely                               |
| ------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------- | ------------------------------------ |
| Parameterized by default | Yes; `$queryRaw` as a tagged template is a prepared statement                      | Yes; the `sql` template binds values   | Yes with `:param`; string concatenation isn't | Yes; the `sql` template binds values |
| Unsafe escape hatch      | `$queryRawUnsafe`, named as such                                                   | `sql.raw()`                            | `query()` with a built string                 | `sql.raw()`                          |
| Migrations need          | `migrate dev`: `CREATEDB` for a shadow database (dev only); `migrate deploy`: none | `drizzle-kit migrate`: none beyond DDL | None beyond DDL                               | None beyond DDL                      |

Prisma's documentation warns that `$queryRaw` is only safe as a tagged template: building the template by hand or with `Prisma.raw()` reopens injection. Our rule: tagged templates only, and `$queryRawUnsafe` is refused in review.

`prisma migrate dev` creates and drops a temporary _shadow database_ to detect drift, so the development role needs `CREATEDB`. That is fine in our Docker database. Production only runs `prisma migrate deploy`, which needs no shadow database: it runs with the migration role, and the application role keeps no DDL rights.

---

## Performance

### Per-operation latency

[ts-orm-benchmark](https://github.com/rogerpadilla/ts-orm-benchmark) runs the same seven-step lifecycle on companies and users (insert, read, nested read, and four steps it checks but doesn't publish) through each ORM, with one connection to a local PostgreSQL 18.6, on an Apple M4 Max. Bun 1.4.4, 250 measured rounds after 125 warm-up rounds, median per step. November 2026, with Prisma 7.10.1, Drizzle 0.45.4, TypeORM 1.1.2 and MikroORM 7.2.5. In microseconds:

| Entry         | Insert | Read | Nested read | All 7 steps | Added to raw `pg` |
| ------------- | ------ | ---- | ----------- | ----------- | ----------------- |
| `pg` (no ORM) | 423    | 249  | 265         | 1,381       | -                 |
| Drizzle       | 532    | 326  | 510         | 1,939       | +558              |
| TypeORM       | 580    | 410  | 431         | 2,084       | +703              |
| Prisma        | 1,031  | 347  | 468         | 2,526       | +1,145            |
| MikroORM      | 579    | 900  | 1,078       | 3,414       | +2,033            |

On Node.js 24.20 (2,000 rounds), the whole lifecycle takes 4.2 ms for Drizzle, 4.3 ms for TypeORM and 5.3 ms for Prisma at the median. Memory per lifecycle: 762 KB for Drizzle, 1,066 KB for TypeORM, 1,076 KB for Prisma.

Prisma's gap is mostly its insert, which the author writes with `createManyAndReturn`; its reads are close to Drizzle's. The author of this benchmark also wrote UQL, another entry (left out of the table above), and says so in the README. Kysely isn't tested.

### Prisma 7 against Drizzle

Waseem Anjum, a freelance developer with no stated link to either project, compared [Drizzle and Prisma](https://fabwaseem.com/blog/drizzle-vs-prisma) in October 2026 (updated November 24): PostgreSQL 17.11 and the client on the same 8 vCPU Xeon, Node.js 24.22, 1,000 users and 10,000 posts, 2,000 timed calls after 200 warm-up calls, median of three runs. Prisma 7.10.1 with `@prisma/adapter-pg`, against Drizzle 0.45.4. Median latency in milliseconds:

| Query                                       | Prisma 7.10.1 | Drizzle 0.45.4 |
| ------------------------------------------- | ------------- | -------------- |
| Find a user by id                           | 0.150         | 0.129          |
| First page: 20 users with their posts       | 0.730         | 0.719          |
| Deep page (`OFFSET`): 20 users, their posts | 0.749         | 4.650          |
| Insert one post                             | 0.168         | 0.146          |

| Startup and size                | Prisma 7.10.1 | Drizzle 0.45.4 |
| ------------------------------- | ------------- | -------------- |
| Import + first query, unbundled | 55 + 89 ms    | 400 + 31 ms    |
| Installed size                  | 329 MB        | 21 MB          |

On simple queries the two are within 0.03 ms of each other. On the deep page, Drizzle's relational query is six times slower than Prisma's. The article's headline ratios don't always match its own tables, so we only quote the tables.

### What it means for AREA

Drizzle is the fastest ORM in both tests, and Prisma adds about half a millisecond to an insert in the first. A run in AREA makes a handful of queries and at least one call to a third-party API, which takes tens to hundreds of milliseconds. Startup time and install size don't matter for a long-running server in Docker. Performance doesn't decide.

---

## Community

npm downloads over the 30 days from 2026-10-31 to 2026-11-29:

| Package           | Downloads |
| ----------------- | --------- |
| `drizzle-orm`     | 202.7 M   |
| `kysely`          | 127.4 M   |
| `prisma`          | 107.0 M   |
| `typeorm`         | 28.6 M    |
| `@mikro-orm/core` | 6.3 M     |

Downloads count CI runs and indirect installs: Kysely, for example, comes with Better Auth and other libraries. They show that Drizzle and Prisma are both very widely used, and TypeORM much less. The Stack Overflow Developer Survey 2026 has no ORM question in its published results.

---

## Trade-offs

| Option  | Strengths                                                                                                                                | Weaknesses                                                                                                                            |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Prisma  | The team knows it; readable schema; Prisma Migrate; official NestJS recipe and Better Auth adapter; JSON path filters; fast nested reads | Row locks only in raw SQL; slowest insert of the three in the benchmark; heavy install; `latest` is an RC, so versions must be pinned |
| Drizzle | Fastest; every PostgreSQL feature we need in the query builder; typed `jsonb`; light; official Better Auth adapter                       | New to the team; 1.0 is an RC with breaking changes; no official NestJS integration; slow deep relational pages                       |
| TypeORM | Official NestJS package; mature                                                                                                          | No Better Auth adapter; less used; locks only on `SELECT`; weaker typing of query-builder results                                     |
| Kysely  | Closest to SQL; Better Auth already uses it                                                                                              | Not an ORM: no schema, no generated migrations, relations by hand                                                                     |

---

## Decision

**We use Prisma ORM 7, pinned to `^7`.**

The team already knows it, which is the main reason: we start the MVP productive instead of learning a data layer. Everything else we need is there. `createMany` with `skipDuplicates` gives atomic hook deduplication without raw SQL. Prisma Migrate generates versioned SQL migrations, and `migrate deploy` runs them with a separate role. The JSON path filters cover our queries on workflow graphs. NestJS documents it officially for Prisma 7, and Better Auth's Prisma adapter puts its tables in the same schema and the same migrations as ours.

The costs are known and small at our scale. Claiming a run with `SKIP LOCKED` is raw SQL, in one place, and disappears if we keep pg-boss. Prisma is slower than Drizzle on inserts, by about half a millisecond. And because the `prisma` package's `latest` tag is a Prisma 8 release candidate, an unpinned install breaks the project: versions are pinned, and moving to Prisma 8 waits for its general availability and for Better Auth's adapter.

Drizzle was the runner-up: faster, lighter, and every PostgreSQL feature we use is in its query builder. Without the team's experience with Prisma, and with a stable 1.0, it would have been our choice. TypeORM has no Better Auth adapter, and Kysely is a query builder, not an ORM.

---

## Prisma in AREA

_(planned)_ The full model will be in the persistence model page of the [technical documentation](../README.md#contents).

### Packages

```bash
bun add @prisma/client@^7 @prisma/adapter-pg@^7 pg
bun add -d prisma@^7
```

Always give the `^7` range: `bun add prisma` alone installs the Prisma 8 release candidate.

### Client in NestJS

There is one client, and so one connection pool, for the whole server. Better Auth needs it before Nest starts (see [below](#better-auth)), so we create it in a plain module and give it to Nest, rather than extending `PrismaClient` as the NestJS recipe does:

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}
```

```ts
// src/prisma/client.ts
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
```

```ts
// src/prisma/prisma.module.ts
import { Global, Module, OnModuleDestroy } from "@nestjs/common";
import { PrismaClient } from "../generated/prisma/client.js";
import { prisma } from "./client";

@Global()
@Module({
  providers: [{ provide: PrismaClient, useValue: prisma }],
  exports: [PrismaClient],
})
export class PrismaModule implements OnModuleDestroy {
  onModuleDestroy() {
    return prisma.$disconnect();
  }
}
```

Services then inject `PrismaClient` in their constructor. `app.enableShutdownHooks()` in `main.ts` makes Nest call `onModuleDestroy` on `SIGTERM`, which is how Docker stops a container.

The generated client goes in `src/generated/`, which is ignored by Git and regenerated by `prisma generate`.

### Better Auth

Better Auth uses the same Prisma client for users and linked identities. Generate its models using the same `secondaryStorage` configuration as the server. Sessions and verification data use the shared `auth_state` PostgreSQL table. [Persistence model](../architecture/Backend/persistence_model.md#accounts-and-sessions) · [Better Auth in NestJS](./backend.md#better-auth)

```ts
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "../prisma/client";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  // ...
});
```

The Better Auth CLI writes its models into `schema.prisma`; it doesn't migrate, so we run `prisma migrate dev` after it.

### Workflow graphs

Prisma types a `Json` field as `JsonValue`, not as our graph type. Every graph is validated against its schema when it is written, and read through one function that returns the typed graph. Queries that filter inside the graph use path filters:

```ts
const githubWorkflows = await prisma.workflow.findMany({
  where: { userId, graph: { path: ["trigger", "service"], equals: "github" } },
});
```

### Migrations

| Where        | Command                                   | Role                                                               |
| ------------ | ----------------------------------------- | ------------------------------------------------------------------ |
| Development  | `bunx prisma migrate dev --name <change>` | Developer's database role, with `CREATEDB` for the shadow database |
| Deploy       | `bunx prisma migrate deploy`              | Migration role, owner of the schema                                |
| After a pull | `bunx prisma generate`                    | None: regenerates the client                                       |

`migrate dev` doesn't run `generate`; run both after changing the schema. The migration files in `prisma/migrations/` are committed and reviewed like code.

---

## Proofs of concept

_(planned)_ Each one is small exploratory code that checks a point the choice relies on, before the MVP.

| Proof of concept     | What we check                                                                              | Done when                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Deduplication        | `createMany` with `skipDuplicates` returns a count of 1 exactly once for concurrent copies | Many concurrent copies of one event give one `count: 1`, and one run                               |
| Better Auth + Prisma | Better Auth's tables and ours live in one `schema.prisma` and one migration history        | Sign-up and login work after `prisma migrate deploy` on an empty database                          |
| Migration roles      | The application role can read and write but not change the schema                          | `migrate deploy` succeeds with the migration role, a DDL statement fails with the application role |

These join the proofs of concept in [Persistence](./persistence.md#proofs-of-concept). When one is done, link its code or merge request here with its result in one line.

---

## Sources

All sources were checked on 2026-11-30.

| Source                                                                                                                                                                    | Used for                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| [ts-orm-benchmark](https://github.com/rogerpadilla/ts-orm-benchmark)                                                                                                      | Per-operation latency and memory                        |
| [Waseem Anjum: Drizzle vs Prisma in 2026](https://fabwaseem.com/blog/drizzle-vs-prisma)                                                                                   | Prisma 7 and Drizzle latency, startup, install size     |
| [Prisma: Release status](https://www.prisma.io/docs/orm/release-status), [Changelog](https://www.prisma.io/changelog)                                                     | Prisma 7 and 8 status, `latest` tag, support window     |
| [Prisma: CRUD](https://www.prisma.io/docs/orm/prisma-client/queries/crud)                                                                                                 | `skipDuplicates`, `createManyAndReturn`                 |
| [Prisma: Raw queries](https://www.prisma.io/docs/orm/prisma-client/using-raw-sql/raw-queries), [TypedSQL](https://www.prisma.io/docs/orm/prisma-client/using-raw-sql)     | `$queryRaw` safety, typed SQL files                     |
| [Prisma: Working with JSON fields](https://www.prisma.io/docs/orm/prisma-client/special-fields-and-types/working-with-json-fields)                                        | JSON path filters on PostgreSQL                         |
| [Prisma: Shadow database](https://www.prisma.io/docs/orm/prisma-migrate/understanding-prisma-migrate/shadow-database)                                                     | `CREATEDB` for `migrate dev`, none for `migrate deploy` |
| [NestJS: Prisma recipe](https://docs.nestjs.com/recipes/prisma)                                                                                                           | Prisma 7 in NestJS, driver adapter, pinning             |
| [Drizzle: Insert](https://orm.drizzle.team/docs/insert), [Select](https://orm.drizzle.team/docs/select), [releases](https://github.com/drizzle-team/drizzle-orm/releases) | `onConflictDoNothing`, `returning`, 1.0 status          |
| [Drizzle source: PostgreSQL select builder](https://github.com/drizzle-team/drizzle-orm/blob/main/drizzle-orm/src/pg-core/query-builders/select.ts)                       | `.for('update', { skipLocked })`, not on the docs page  |
| [Kysely](https://kysely.dev/), [TypeORM releases](https://github.com/typeorm/typeorm/releases), [MikroORM](https://mikro-orm.io/)                                         | Versions and status                                     |
| [Better Auth: Prisma adapter](https://www.better-auth.com/docs/adapters/prisma), [Drizzle adapter](https://www.better-auth.com/docs/adapters/drizzle)                     | Adapters, schema generation, Prisma 8 not supported     |
| [npm downloads API](https://github.com/npm/registry/blob/main/docs/download-counts.md)                                                                                    | Community                                               |
