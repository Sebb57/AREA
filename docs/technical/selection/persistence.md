# Persistence technology selection

This document compares the databases we considered for AREA, and explains why we chose PostgreSQL. It is one of the three technology selection documents of the Plan milestone, with [back-end](./backend.md) and [front-end](./frontend.md).

It relies on public sources, mostly official documentation: we found no recent, neutral benchmark of these databases on a workload like ours (see [performance](#performance)). How we read sources is described once in the [summary](./README.md#reading-the-sources).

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
- [Consequences for the data model](#consequences-for-the-data-model)
- [Practical evidence](#practical-evidence)
- [Sources](#sources)

---

## Candidates

| Candidate       | Kind                      | Why we considered it                                  |
| --------------- | ------------------------- | ----------------------------------------------------- |
| PostgreSQL 18   | Relational, client/server | Relations plus indexable JSON; the most used database |
| MySQL 8.4 (LTS) | Relational, client/server | Widely known; JSON and `SKIP LOCKED` too              |
| MongoDB         | Document, client/server   | Stores a workflow graph as a document                 |
| SQLite          | Relational, embedded      | No server to run at all                               |

---

## Criteria

From the [subject requirements](./README.md#what-the-subject-asks-for), these are the ones that weigh on persistence, from most to least important:

| Criterion     | Why it matters for AREA                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| Correct hooks | A hook event must never be processed twice, even when the same event arrives twice at the same time.    |
| Job queue     | Workers claim runs without two of them taking the same one, ideally without adding Redis or a broker.   |
| Data model    | Users, services, connections and runs are relational; each workflow is a small graph stored as JSON.    |
| Security      | Delegated OAuth2 tokens must be stored safely, and the application should only get the rights it needs. |
| Concurrency   | The API server and the worker write at the same time.                                                   |
| Community     | Drivers, help and examples are easier to find for widely used databases.                                |
| Performance   | Lowest weight: a few users and their runs are small volumes for any of these databases.                 |

---

## Features

| Feature                     | PostgreSQL                        | MySQL                                                             | MongoDB                                                 | SQLite                           |
| --------------------------- | --------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------- |
| Insert unless it exists     | `INSERT … ON CONFLICT DO NOTHING` | `INSERT IGNORE`, or `ON DUPLICATE KEY UPDATE`                     | Unique index; the duplicate insert fails                | `INSERT … ON CONFLICT`           |
| Return the changed row      | `RETURNING`                       | Not available in `INSERT`                                         | `findOneAndUpdate` returns the document                 | `RETURNING`                      |
| Claim a job without waiting | `FOR UPDATE SKIP LOCKED`          | `FOR UPDATE SKIP LOCKED`                                          | `findOneAndUpdate` on one document                      | Only one writer at a time        |
| Workflow graph (JSON)       | `jsonb`, with GIN indexes         | `JSON`, indexed through generated columns or multi-valued indexes | Native documents                                        | JSON functions                   |
| Relations                   | Foreign keys                      | Foreign keys                                                      | References and `$lookup`, no foreign keys               | Foreign keys                     |
| Transactions                | Yes                               | Yes                                                               | Multi-document only on a replica set or sharded cluster | Yes                              |
| Concurrent writers          | Yes                               | Yes                                                               | Yes                                                     | "only one writer at any instant" |

- **Atomic deduplication.** PostgreSQL documents that `ON CONFLICT DO UPDATE` "guarantees an atomic `INSERT` or `UPDATE` outcome", "even under high concurrency".
- **Queue claims.** PostgreSQL's documentation names this use of `SKIP LOCKED` itself: it "can be used to avoid lock contention with multiple consumers accessing a queue-like table". With `RETURNING`, one `UPDATE … RETURNING` statement claims a job and returns it. MySQL needs a `SELECT … FOR UPDATE SKIP LOCKED` and then an `UPDATE`, in one transaction.
- **MongoDB transactions** run on replica sets and sharded clusters, so even a development setup must run MongoDB as a replica set.
- **SQLite** "will only allow one writer at any instant in time", and its own documentation says to use "a client/server database engine instead" when many clients send SQL over a network.

---

## Security

| Protection                | PostgreSQL                              | MySQL                                                                                  | MongoDB                   | SQLite                  |
| ------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------- | ----------------------- |
| Row-level policies        | Row security policies, per role         | None described in the manual's security chapter                                        | No equivalent found       | No user accounts at all |
| Precise idempotent insert | `ON CONFLICT` only handles the conflict | `INSERT IGNORE` also turns other errors, such as data conversion errors, into warnings | Not applicable            | `ON CONFLICT`           |
| Least-privilege accounts  | Roles and `GRANT`                       | Users and `GRANT`                                                                      | Role-based access control | File permissions only   |

Row security policies "restrict, on a per-user basis, which rows can be returned by normal queries or inserted, updated, or deleted". We don't need them on day one, but they are a second barrier if a query forgets to filter by user.

Whichever database we use, we need:

- **parameterized queries**, never SQL built from strings;
- **an application role that doesn't own the database**, so a bug can't drop or alter tables;
- **OAuth tokens encrypted by the application** before they are stored, since disk encryption does nothing against a leaked query.

---

## Job queue in the database

Keeping pending runs in the database lets us start without Redis or a broker. It matters for two additional requirements we may pick: [ENG-ASYNC](../../project/area-additional_features.pdf) asks that "an existing broker or job queue carries pending work", and ENG-RETRY asks for bounded retries with growing delays and a dead-letter store.

Existing projects show this is established practice:

| Project                                             | What it shows                                                                                                                                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [pg-boss](https://github.com/timgit/pg-boss)        | A job queue "built in Node.js on top of PostgreSQL" that "relies on Postgres's SKIP LOCKED", with retries, exponential backoff and dead letter queues. Needs PostgreSQL 13+ and Node 22.12+ or Bun. "It is maintained by one person." |
| [Solid Queue](https://github.com/rails/solid_queue) | Rails' database-backed queue uses `FOR UPDATE SKIP LOCKED` on "MySQL, PostgreSQL, or SQLite", and is "designed for the highest throughput" with MySQL 8+, MariaDB 10.6+ or PostgreSQL 9.5+.                                           |

The limits are known too. A Microsoft article on PostgreSQL job queues (April 2026) describes table bloat, WAL volume and lock contention at "thousands of concurrent workers", and concludes: "Under 100 concurrent workers, simple jobs, Postgres with SKIP LOCKED is fine". AREA runs a handful of workers.

So both PostgreSQL and MySQL can carry the queue. What separates them is in the details above: a one-statement claim with `RETURNING`, and pg-boss, which already exists for our language.

---

## Performance

We found no recent, neutral benchmark that compares these databases on a workload like ours. A three-way academic paper and a vendor whitepaper exist, but we don't rely on them (see [sources we left out](./README.md#sources-we-left-out)).

Our volumes are small, so performance doesn't separate the candidates. Correctness under concurrency does, and it is documented by each database, so we compare that instead.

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

| Option     | Strengths                                                                                                       | Weaknesses                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| PostgreSQL | Atomic `ON CONFLICT`; one-statement queue claims; `jsonb` with GIN indexes; row security; most used and admired | One more server to run; queue tables need vacuum tuning at a scale far above ours               |
| MySQL      | Relations, JSON and `SKIP LOCKED`; widely known                                                                 | No `RETURNING`; `INSERT IGNORE` hides other errors; JSON indexed only through generated columns |
| MongoDB    | Stores the graph natively; atomic single-document updates                                                       | No foreign keys for our relational data; transactions need a replica set                        |
| SQLite     | No server to run or deploy                                                                                      | One writer at a time, which doesn't suit an API server plus a worker                            |

---

## Decision

**We use PostgreSQL 18.**

- **Data model:** our data is mostly relational (users, services, connections, runs), with one JSON graph per workflow, which `jsonb` stores and indexes.
- **Correct hooks:** a unique constraint with `ON CONFLICT DO NOTHING` gives an outcome the documentation guarantees to be atomic under concurrency.
- **Queue:** `SKIP LOCKED` is documented for queue tables, and pg-boss gives us retries and dead letters if we'd rather not write them ourselves.
- **Security:** row security policies are available, and `ON CONFLICT` doesn't hide unrelated errors.
- **Community:** the most used and most admired database in the 2026 survey.
- **Cost:** one more service in the stack, and queue tables that need care only at a scale far above ours.

MySQL was the runner-up: it has JSON and `SKIP LOCKED` too, but no `RETURNING`, a coarser `INSERT IGNORE` and no row security. MongoDB fits our relational data poorly, and SQLite can't take writes from the API server and the worker at once.

**Version:** PostgreSQL 19 was released on November 19, 2026. We start on 18, which has a year of minor releases behind it. Each major version is supported "for 5 years after its initial release", so moving to 19 later is a routine upgrade.

---

## Consequences for the data model

_(planned)_ The full model will go in the persistence model page of the [technical documentation](../README.md#contents). The choice already implies:

- **Hook events** have a unique key (hook, event identifier). Inserting an event uses `ON CONFLICT DO NOTHING`, and only an inserted event creates a run.
- **Runs** are the queue: workers claim them with `SKIP LOCKED`, through pg-boss or our own code. A partial index, "built over a subset of a table", can cover only the queued runs.
- **Service connections** store tokens encrypted by the application.
- **The application role** has no ownership rights on the schema.

---

## Practical evidence

The comparison above rests on documentation. The subject also asks for practical evidence, so each point we rely on is checked with a small proof of concept (POC) before the MVP. _(planned)_

| POC                | Question it answers                                                                           | Done when                                                                  | Owner     | Status  |
| ------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------- | ------- |
| Hook deduplication | Is an event processed once when it arrives twice at the same time?                            | Many concurrent copies of one event create exactly one run                 | _to fill_ | Planned |
| Job claims         | Do several workers never claim the same run? Do we use pg-boss or our own `SKIP LOCKED` code? | Several workers empty a queue with no run claimed twice, and we picked one | _to fill_ | Planned |

When a POC is done, link its code or merge request here and write its result in one line.

---

## Sources

All sources were checked on 2026-11-26.

| Source                                                                                                                                                                                         | Used for                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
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
| [pg-boss](https://github.com/timgit/pg-boss), [Solid Queue](https://github.com/rails/solid_queue)                                                                                              | Queues built on `SKIP LOCKED`                      |
| [Microsoft: Potential consequences of using Postgres as a job queue](https://techcommunity.microsoft.com/blog/adforpostgresql/potential-consequences-of-using-postgres-as-a-job-queue/4514332) | Limits of a database queue                         |
| [Additional features (subject appendix)](../../project/area-additional_features.pdf)                                                                                                           | ENG-ASYNC, ENG-RETRY                               |
| [Stack Overflow Survey 2026: worked with](https://survey.stackoverflow.co/2026/technology/data/databases), [admired](https://survey.stackoverflow.co/2026/technology/data/da-database)         | Community                                          |
