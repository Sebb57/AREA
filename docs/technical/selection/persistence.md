# Persistence technology selection

We compared four databases for AREA: PostgreSQL, MySQL, MongoDB and SQLite. We chose PostgreSQL.

> **Choice:** PostgreSQL 18. **Runner-up:** MySQL 8.4. See [Decision](#decision).

**Contents:**

- [Candidates](#candidates)
- [Criteria](#criteria)
- [Features](#features)
- [Security](#security)
- [Job queue in the database](#job-queue-in-the-database)
- [Performance](#performance)
- [Community](#community)
- [Trade-offs](#trade-offs)
- [Decision](#decision)
- [PostgreSQL in AREA](#postgresql-in-area)
- [Proofs of concept](#proofs-of-concept)
- [Sources](#sources)

---

## Candidates

| Candidate       | Kind                      | Why we considered it                     |
| --------------- | ------------------------- | ---------------------------------------- |
| PostgreSQL 18   | Relational, client/server | Relations plus indexable JSON            |
| MySQL 8.4 (LTS) | Relational, client/server | Widely known; JSON and `SKIP LOCKED` too |
| MongoDB         | Document, client/server   | Stores a workflow graph as a document    |
| SQLite          | Relational, embedded      | No server to run at all                  |

---

## Criteria

From most to least important:

| Criterion     | Why it matters for AREA                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| Correct hooks | A hook event must never be processed twice, even when the same event arrives twice at the same time.    |
| Job queue     | Workers claim runs without two of them taking the same one, ideally without adding Redis or a broker.   |
| Data model    | Users, services, connections and runs are relational; each workflow is a small graph stored as JSON.    |
| Security      | Delegated OAuth2 tokens must be stored safely, and the application should only get the rights it needs. |
| Concurrency   | The API server and the worker write at the same time.                                                   |
| Community     | Drivers, help and examples are easier to find for widely used databases.                                |
| Performance   | A few users and their runs are small volumes for any of these databases.                                |

---

## Features

| Feature                     | PostgreSQL                        | MySQL                                                             | MongoDB                                                 | SQLite                     |
| --------------------------- | --------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------- | -------------------------- |
| Insert unless it exists     | `INSERT … ON CONFLICT DO NOTHING` | `INSERT IGNORE`, or `ON DUPLICATE KEY UPDATE`                     | Unique index; the duplicate insert fails                | `INSERT … ON CONFLICT`     |
| Return the changed row      | `RETURNING`                       | Not available                                                     | `findOneAndUpdate` returns the document                 | `RETURNING`                |
| Claim a job without waiting | `FOR UPDATE SKIP LOCKED`          | `FOR UPDATE SKIP LOCKED`                                          | `findOneAndUpdate` on one document                      | Only one writer at a time  |
| Workflow graph (JSON)       | `jsonb`, with GIN indexes         | `JSON`, indexed through generated columns or multi-valued indexes | Native documents                                        | JSON functions             |
| Relations                   | Foreign keys                      | Foreign keys                                                      | References and `$lookup`, no foreign keys               | Foreign keys               |
| Transactions                | Yes                               | Yes                                                               | Multi-document only on a replica set or sharded cluster | Yes                        |
| Concurrent writers          | Yes                               | Yes                                                               | Yes                                                     | No, one writer at any time |

PostgreSQL documents `ON CONFLICT` as atomic even under high concurrency, and names `SKIP LOCKED` as the way to let several consumers read a queue table without blocking each other. With `RETURNING`, claiming a job and reading it is a single statement. MySQL needs a `SELECT … FOR UPDATE SKIP LOCKED` followed by an `UPDATE`, in one transaction (see [below](#claiming-a-run)).

MongoDB transactions need a replica set, even for development. SQLite only allows one writer at a time, and its own documentation recommends a client/server database when many clients write over a network.

---

## Security

| Protection                | PostgreSQL                              | MySQL                                                 | MongoDB                   | SQLite                  |
| ------------------------- | --------------------------------------- | ----------------------------------------------------- | ------------------------- | ----------------------- |
| Row-level policies        | Row security policies, per role         | None described in the manual's security chapter       | No equivalent found       | No user accounts at all |
| Precise idempotent insert | `ON CONFLICT` only handles the conflict | `INSERT IGNORE` also turns other errors into warnings | Not applicable            | `ON CONFLICT`           |
| Least-privilege accounts  | Roles and `GRANT`                       | Users and `GRANT`                                     | Role-based access control | File permissions only   |

Row security policies restrict which rows each role can read or change. We don't need them on day one, but they are a second barrier if a query forgets to filter by user.

Whatever the database, we use parameterized queries only, an application role that doesn't own the schema, and OAuth tokens encrypted by the application before they are stored. Disk encryption does nothing against a leaked query.

---

## Job queue in the database

Keeping pending runs in the database lets us start without Redis or a broker. It also covers two additional features we may pick: ENG-ASYNC (an existing job queue carries pending work) and ENG-RETRY (bounded retries with growing delays, and a dead-letter store).

This is common practice:

| Project                                             | What it shows                                                                                                                                                 |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [pg-boss](https://github.com/timgit/pg-boss)        | A Node.js job queue built on PostgreSQL's `SKIP LOCKED`, with retries, exponential backoff and dead-letter queues. Runs on Bun too. Maintained by one person. |
| [Graphile Worker](https://worker.graphile.org/)     | Another Node.js job queue on PostgreSQL, which publishes its throughput (see [Performance](#performance)).                                                    |
| [Solid Queue](https://github.com/rails/solid_queue) | Rails' database-backed queue, which uses `FOR UPDATE SKIP LOCKED` on MySQL, PostgreSQL or SQLite.                                                             |

The limits are known too. A Microsoft article on PostgreSQL job queues (April 2026) describes table bloat and lock contention with thousands of concurrent workers, and considers PostgreSQL with `SKIP LOCKED` fine under 100 workers. AREA runs a handful.

Both PostgreSQL and MySQL can carry the queue. What separates them is the one-statement claim with `RETURNING`, and pg-boss, which already exists for our language.

---

## Performance

### PostgreSQL and MySQL

Mark Callaghan, who works on database performance, publishes regular HammerDB tests on his blog, Small Datum. In March 2026, he ran the TPC-C-like `tproc-c` workload with 1 user and 100 warehouses on a small server (AMD Ryzen 7 7735HS, 8 cores, 32 GB of RAM, NVMe, Ubuntu 24.04). Throughput in new orders per minute:

| Database        | Without stored procedures | With stored procedures |
| --------------- | ------------------------- | ---------------------- |
| PostgreSQL 18.2 | 33,261                    | 33,679                 |
| MySQL 8.4.8     | 9,400                     | 16,874                 |

His February 2026 post, on the same server and with all versions since PostgreSQL 12 and MySQL 5.6, finds modern PostgreSQL about twice as fast as MySQL, except with 6 users and larger datasets (1,000 and 2,000 warehouses), where the two have similar throughput.

This is one author, on one small machine, with an order-processing workload. It doesn't say much about AREA, except that PostgreSQL is not the slow option.

### Queue throughput

Graphile Worker measured about 15,600 trivial jobs per second without batching and 184,000 with batching, on an Intel i9-14900K running both PostgreSQL and the workers (4 Node.js processes, 24 jobs at a time each), with an average of about 4 ms between queuing a job and starting it. AREA will run a few jobs per minute.

### MongoDB and SQLite

We found no recent, neutral figures comparing them to PostgreSQL on a workload like ours (see [sources we left out](./README.md#sources-we-left-out)). For SQLite, the limit is the single writer, not speed.

---

## Community

Stack Overflow Developer Survey 2026, databases, all respondents (12,061 answers to this question):

| Database   | Worked with | Admired |
| ---------- | ----------- | ------- |
| PostgreSQL | 57.9%       | 62.3%   |
| MySQL      | 35.1%       | 38.2%   |
| MongoDB    | 19.0%       | 38.5%   |
| SQLite     | 42.1%       | 56.4%   |

"Admired" is the share of people who used it and want to keep using it.

---

## Trade-offs

| Option     | Strengths                                                                                                       | Weaknesses                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| PostgreSQL | Atomic `ON CONFLICT`; one-statement queue claims; `jsonb` with GIN indexes; row security; most used and admired | One more server to run; queue tables need vacuum tuning at a scale far above ours                      |
| MySQL      | Relations, JSON and `SKIP LOCKED`; widely known                                                                 | No `RETURNING`; `INSERT IGNORE` hides other errors; slower in the Small Datum tests at low concurrency |
| MongoDB    | Stores the graph natively; atomic single-document updates                                                       | No foreign keys for our relational data; transactions need a replica set                               |
| SQLite     | No server to run or deploy                                                                                      | One writer at a time, which doesn't suit an API server plus a worker                                   |

---

## Decision

**We use PostgreSQL 18.**

Most of our data is relational (users, services, connections, runs), with one JSON graph per workflow, which `jsonb` stores and indexes. A unique constraint with `ON CONFLICT DO NOTHING` makes hook deduplication atomic, which is our first criterion. `SKIP LOCKED` lets the database be our job queue, and pg-boss gives us retries and dead letters without writing them ourselves. Row security policies are there if we need a second barrier. It is also the most used and most admired database in the 2026 survey, and the fastest of the two relational candidates in the tests we found.

The cost is one more service in the stack, and queue tables that need care only at a scale far above ours.

MySQL was the runner-up: it has JSON and `SKIP LOCKED` too, but no `RETURNING`, a coarser `INSERT IGNORE` and no row security. MongoDB fits our relational data poorly, and SQLite can't take writes from the API server and the worker at once.

PostgreSQL 19 came out on November 19, 2026. We start on 18, which has a year of minor releases behind it. Each major version is supported for 5 years, so moving to 19 later is a routine upgrade.

---

## PostgreSQL in AREA

_(planned)_ The full model will be in the persistence model page of the [technical documentation](../README.md#contents). The code below shows what the choice gives us.

The server reaches the database through Prisma ORM 7 (see [ORM selection](./orm.md)). The SQL below is what runs in PostgreSQL; each section says how we write it with Prisma.

### Hook deduplication

The [persistence model](../architecture/Backend/persistence_model.md#hooks-and-run-history) uses `(workflow_id, event_key)` as the primary key of `workflow_run`. Insert the queued run with `ON CONFLICT (workflow_id, event_key) DO NOTHING` to deduplicate the event in the same write. Prisma's `createMany` with `skipDuplicates` uses `ON CONFLICT DO NOTHING`. A count of `1` means the insert created a run.

```ts
const { count } = await prisma.workflowRun.createMany({
  data: [queuedRun],
  skipDuplicates: true,
});
if (count === 0) return; // already received: no run
```

### Claiming a run

The V1 worker claims the oldest queued row directly in `workflow_run`. PostgreSQL skips rows already locked by another worker. [Run storage](../architecture/Backend/persistence_model.md#hooks-and-run-history)

```sql
UPDATE workflow_run
SET status = 'running', lease_expires_at = now() + $1::interval
WHERE (workflow_id, event_key) = (
  SELECT workflow_id, event_key FROM workflow_run
  WHERE status = 'queued'
  ORDER BY created_at, workflow_id, event_key
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING *;

-- Only the queued runs are indexed, so the index stays small.
CREATE INDEX runs_queued ON workflow_run (created_at, workflow_id, event_key)
  WHERE status = 'queued';
```

Prisma has no query-builder API for row locks, so this statement goes through `prisma.$queryRaw` as a tagged template, which keeps it parameterized (see [AREA's queries in each candidate](./orm.md#claiming-a-run)).

The same claim in MySQL takes a transaction and two statements, since `UPDATE` can't return the row:

```sql
START TRANSACTION;
SELECT id FROM runs WHERE status = 'queued' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
UPDATE runs SET status = 'running', started_at = NOW() WHERE id = ?;
COMMIT;
```

### With pg-boss

pg-boss is a follow-up option for retries and a dead-letter queue if we keep `ENG-RETRY`. Its own tables would extend the initial schema.

```ts
import { PgBoss } from 'pg-boss';

const boss = new PgBoss(process.env.DATABASE_URL!);
boss.on('error', console.error);
await boss.start();

await boss.createQueue('runs-failed');
await boss.createQueue('runs', {
  retryLimit: 5,
  retryDelay: 30, // seconds
  retryBackoff: true, // 30 s, 60 s, 120 s...
  deadLetter: 'runs-failed',
});

// API server, when a hook fires
await boss.send('runs', { workflowId, eventKey });

// Worker
await boss.work('runs', async ([job]) => {
  await engine.execute(job.data);
});
```

### Rights and secrets

- Service connections store tokens encrypted by the application.
- The application connects with a role that can read and write data, but doesn't own the schema. Migrations run with a separate role, through `prisma migrate deploy` (see [Prisma in AREA](./orm.md#migrations)).

---

## Proofs of concept

_(planned)_ Each one is small exploratory code that checks a point the choice relies on, before the MVP.

| Proof of concept   | What we check                                                                        | Done when                                                                  |
| ------------------ | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Hook deduplication | An event is processed once when it arrives twice at the same time                    | Many concurrent copies of one event create exactly one run                 |
| Job claims         | Several workers claim runs with row locking and a bounded lease                     | Concurrent workers claim each run once, and an expired lease becomes a failed run |

When one is done, link its code or merge request here with its result in one line.

---

## Sources

All sources were checked on 2026-11-26.

| Source                                                                                                                                                                                         | Used for                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| [Small Datum: CPU efficiency for MariaDB, MySQL and Postgres (March 2026)](https://smalldatum.blogspot.com/2026/03/cpu-efficiency-for-mariadb-mysql-and.html)                                  | PostgreSQL and MySQL throughput                    |
| [Small Datum: HammerDB tproc-c on a small server (February 2026)](https://smalldatum.blogspot.com/2026/02/hammerdb-tproc-c-on-small-server.html)                                               | PostgreSQL and MySQL across versions               |
| [Graphile Worker: Performance](https://worker.graphile.org/docs/performance)                                                                                                                   | Queue throughput on PostgreSQL                     |
| [PostgreSQL: INSERT](https://www.postgresql.org/docs/current/sql-insert.html)                                                                                                                  | `ON CONFLICT` atomicity, `RETURNING`               |
| [PostgreSQL: SELECT, the locking clause](https://www.postgresql.org/docs/current/sql-select.html)                                                                                              | `SKIP LOCKED` for queue tables                     |
| [PostgreSQL: JSON types](https://www.postgresql.org/docs/current/datatype-json.html)                                                                                                           | `jsonb`, GIN indexes                               |
| [PostgreSQL: Row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)                                                                                              | Row-level policies                                 |
| [PostgreSQL: Partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html)                                                                                                    | Index on queued runs                               |
| [PostgreSQL: Versioning policy](https://www.postgresql.org/support/versioning/)                                                                                                                | Release dates, five-year support                   |
| [MySQL 8.4: INSERT](https://dev.mysql.com/doc/refman/8.4/en/insert.html)                                                                                                                       | `INSERT IGNORE`, no `RETURNING`                    |
| [MySQL 8.4: Locking reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html)                                                                                                  | `SKIP LOCKED`                                      |
| [MySQL 8.4: JSON](https://dev.mysql.com/doc/refman/8.4/en/json.html)                                                                                                                           | JSON type and indexing                             |
| [MySQL 8.4: Security](https://dev.mysql.com/doc/refman/8.4/en/security.html)                                                                                                                   | No row-level policies described                    |
| [MongoDB: Transactions](https://www.mongodb.com/docs/manual/core/transactions/)                                                                                                                | Replica set requirement, single-document atomicity |
| [SQLite: When to use](https://www.sqlite.org/whentouse.html), [WAL](https://www.sqlite.org/wal.html)                                                                                           | One writer at a time                               |
| [pg-boss](https://github.com/timgit/pg-boss), [queue options](https://pgboss.io/api/queues)                                                                                                    | Queue on `SKIP LOCKED`, retries, dead letters      |
| [Solid Queue](https://github.com/rails/solid_queue)                                                                                                                                            | Queue on `SKIP LOCKED` in MySQL                    |
| [Microsoft: Potential consequences of using Postgres as a job queue](https://techcommunity.microsoft.com/blog/adforpostgresql/potential-consequences-of-using-postgres-as-a-job-queue/4514332) | Limits of a database queue                         |
| [Stack Overflow Survey 2026: worked with](https://survey.stackoverflow.co/2026/technology/data/databases), [admired](https://survey.stackoverflow.co/2026/technology/data/da-database)         | Community                                          |
