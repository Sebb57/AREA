# Persistence model

_(planned)_ The first AREA application schema has six PostgreSQL tables, including Better Auth storage. It covers accounts and sessions, GitHub and Discord connections, workflows, run history and administration. Prisma Migrate also creates its technical `_prisma_migrations` table to track deployments. [Back-end API plan](./backend_api.md) · [PostgreSQL selection](../../selection/persistence.md#decision) · [Prisma migration history](https://www.prisma.io/docs/orm/v7/prisma-migrate/understanding-prisma-migrate/migration-histories)

**Contents**

- [Accounts and sessions](#accounts-and-sessions)
- [Services and connections](#services-and-connections)
- [Workflows](#workflows)
- [Hooks and run history](#hooks-and-run-history)
- [Administration](#administration)
- [Implementation and revisions](#implementation-and-revisions)
- [Complete database schema](#complete-database-schema)

---

## Accounts and sessions

Generate the Better Auth `user` and `account` models from the backend configuration, including `username({ displayUsername: false })` and `admin()`. Use `username` for local sign-in and `name` for display. Store sessions and verification values in the PostgreSQL-backed `auth_state` table through Better Auth's `secondaryStorage` interface. Configure `session.storeSessionInDatabase: false` and `verification.storeInDatabase: false` so schema generation produces the two identity tables. All six models share the migration history in `server/prisma/`. [Better Auth username configuration](https://better-auth.com/docs/plugins/username#disable-display-username) · [Secondary storage](https://better-auth.com/docs/concepts/database#secondary-storage) · [Configuration options](https://better-auth.com/docs/reference/options)

| Table | Data used by AREA |
| --- | --- |
| `user` | `id` owns workflows and connections. `name` and `email` identify the account in the admin API. `emailVerified` gates local sign-in, `username?` is required at local signup, and the admin plugin owns `role` and the ban fields. Better Auth supplies core profile and timestamp fields. AREA adds `serviceConnectionsEnvelope?`. |
| `account` | `id` and `userId` identify the linked record. `providerId` and `accountId` identify the sign-in method. The remaining fields are part of Better Auth's generated contract for password hashes, OIDC credentials and their metadata, and record timestamps. Enable its OAuth token encryption option. |
| `auth_state` | `key text` is the primary key for lookup, replacement and atomic consumption. `value text` holds session data, session indexes or an OAuth attempt. `expires_at timestamptz?` enforces validity and supports indexed cleanup. The storage interface also accepts writes without a TTL. |

The storage adapter honors TTLs. It consumes a value with a filtered Prisma delete and updates a rate-limit counter only while the stored value and expiry still match the values it read. Concurrent updates retry within a short deadline. Reads treat expired keys as absent. The expiry index supports database maintenance to remove those rows. Better Auth validates sessions against this shared store with its cookie cache disabled. Disabling a user revokes their sessions. The planned worker will check the same ban state before executing workflows. Account confirmation is recorded in `user.emailVerified`. [Storage adapter](../../../../server/src/auth/postgres-storage.ts) · [Session management](https://better-auth.com/docs/concepts/session-management) · [AREA authentication API](./backend_api.md#authentication)

---

## Services and connections

The connector registry defines service IDs, names, Actions, REActions and their parameter schemas. The latest successful service action in `admin_audit_log` provides each service's enabled state. The builder gets repository, server and channel choices from the providers through the existing options route. [Services and connections API](./backend_api.md#services-and-connections) · [Service catalogue](../../../project/service/service.md#common-model)

Store the user's connections in `user.serviceConnectionsEnvelope`, a nullable text field containing an authenticated-encryption envelope. Register it as a Better Auth additional field with `input: false` and `returned: false`. NestJS decrypts it when handling service connections or executing a workflow. The decrypted document is keyed by registered service ID and holds one entry per service. [Better Auth server-owned fields](https://better-auth.com/docs/concepts/database#extending-core-schema) · [Back-end ownership of credentials](../../selection/backend.md#service-connections)

| Data inside a connection entry | Purpose |
| --- | --- |
| `id`, `providerAccountId` | Give workflows a stable connection ID and verify that reauthorization uses the same provider account. |
| `accountLabel`, `scopes` | Supply the display label and granted permissions for `GET /connections`, including when the account needs to reconnect. |
| `credentials?` | Contains `accessToken`, `refreshToken?` and `accessExpiresAt?` for provider calls and refresh. The API derives `connected` from a populated credential block and `expired` from an entry without one. |

Read connections from the workflow owner's or authenticated caller's user row. Lock that row for a short transaction when merging connection changes so concurrent GitHub and Discord updates both survive. Before writing a refresh result, check that the current entry still has the ID and credentials used for that refresh. For a permanent provider rejection, clear that credential block and retain the metadata needed to reconnect. Attempt provider revocation of any remaining usable credentials where supported. Disconnecting removes the entire entry, and any workflow referencing its ID becomes blocked until the user selects a replacement. Keep the encryption key and Discord bot token in runtime secrets. Public DTOs use only the permitted connection metadata. [Connection lifecycle](../../../project/service/service.md#token-lifecycle) · [Encryption requirements](../../../project/service/additional_feature.md#sec-crypto--encryption-at-rest-2-points)

### Pending OAuth authorizations

Write temporary GitHub and Discord authorization state to `auth_state` under the key `area:service-oauth:<state_hash>`, where `state_hash` is the hash of the randomly generated browser state. Store the initiating user ID, service ID, configured return target and optional PKCE verifier in the encrypted `value`. The `expires_at` deadline and the AREA prefix define the callback's valid scope. [Authorization routes](./backend_api.md#services-and-connections)

On callback, require the AREA key to match an unexpired row and consume it in one database operation using `DELETE … RETURNING`. Check that the stored service matches the callback path, the connector is still enabled and the initiating user can still connect it before exchanging the code. A repeated callback finds the row already consumed. The AREA repository owns cleanup for expired entries under its prefix. [Authorization routes](./backend_api.md#services-and-connections) · [PostgreSQL DELETE](https://www.postgresql.org/docs/18/sql-delete.html)

---

## Workflows

| Table | Proposed fields | Keys and constraints |
| --- | --- | --- |
| `workflow` | `id uuid`, `user_id`, `name text`, `lifecycle_state text`, `graph jsonb`, `hook_generation integer`, `listen_from timestamptz?`, `hook_cursor jsonb?`, `updated_at timestamptz` | Primary key `id`. Foreign key `user_id → user.id`. Index `(user_id, updated_at DESC)` for the owner and admin lists. The hook generation starts at `0`. Set the listening window and cursor on activation. |

Store the trigger, ordered reactions, optional condition and each node's `connectionId` in the versioned `graph` JSON document. The same reader can interpret the current graph and a run snapshot. At save time, collect the referenced connections and load them by ID and workflow owner. Reject invalid graphs, missing or foreign connections, service mismatches and invalid node references. At activation and before executing a queued run, resolve connections for that owner again and check their current availability and permissions. This keeps the graph as the single record of which connections a workflow uses. [Workflow API and example](./backend_api.md#what-a-workflow-contains) · [Prisma graph storage](../../selection/orm.md#workflow-graphs)

`lifecycle_state` is `disabled`, `enabled` or `deleted`, with `disabled` as the default. The API maps the first two states to the `enabled` boolean and derives `disabled`, `active` or `blocked` from the account, services and connections. For lists, load the referenced connections in batches and compute statuses for the returned workflows. A delete sets the state to `deleted` and records its time in `updated_at`. The workflow disappears from the API and existing runs stay linked for retention. Cursor updates preserve `updated_at`, which tracks definition and lifecycle changes. [Workflow lifecycle](./backend_api.md#from-saving-to-execution)

---

## Hooks and run history

| Table | Proposed fields | Keys and constraints |
| --- | --- | --- |
| `workflow_run` | `workflow_id uuid`, `event_key text`, `hook_generation integer`, `graph_snapshot jsonb`, `trigger_outputs jsonb?`, `status text`, `result jsonb`, `lease_expires_at timestamptz?`, `created_at timestamptz`, `finished_at timestamptz?` | Composite primary key `(workflow_id, event_key)` gives a workflow at most one run per event. Foreign key `workflow_id → workflow.id`. Index `(workflow_id, created_at DESC, event_key DESC)` for history and `(created_at, workflow_id, event_key)` for queued rows. |

Each workflow has one trigger, so its hook state sits on the workflow row. Start a new `hook_generation` on activation and when the trigger of an active workflow changes. `listen_from` fixes the start of that active window and `hook_cursor` records the polling checkpoint. Keep both across a worker restart. Advance the cursor after all pages have been read and every matching event has a committed run. Update it only if the workflow is still enabled and both the generation and cursor match the values read at the start of the poll. If a poll stops partway through, the next poll starts from the saved checkpoint and deduplicates events already queued. [Hooks and deduplication](../../../project/service/service.md#hooks)

For each matching event, derive a stable key such as `github.issue_opened:<issue_id>` or `discord.message_posted:<message_id>`. Include the source ID if event IDs are unique only within a resource. In a short transaction, lock the workflow row, check that it is enabled and still on the observed generation, then insert the `queued` run. An insert conflicting on `(workflow_id, event_key)` leaves the existing run in place. Save the active `hook_generation`, copy the versioned graph into `graph_snapshot` and persist only the trigger outputs needed by the worker. Before starting execution, check the workflow state, generation and access to its services and connections. Mark an ineligible run `failed` with a public reason, such as `WORKFLOW_INACTIVE` for an obsolete generation. Recheck access and lifecycle before each subsequent reaction. [PostgreSQL deduplication plan](../../selection/persistence.md#hook-deduplication) · [API run history](./backend_api.md#workflows-and-runs)

`workflow_run.status` follows `queued`, `running`, `succeeded` or `failed`. `created_at` dates the queued run. A terminal transition sets `finished_at` and clears `trigger_outputs` and `lease_expires_at` in the same write. Store the selected branch, ordered reaction outcomes, warnings and any run-level error in `result`. Each reaction outcome contains the node ID, status and any public error code. The worker keeps reaction outputs in memory for references by later nodes. Warnings use a public code and the affected node ID with no raw provider values. The run history response resolves component IDs from the snapshot and derives its stable `id` from the SHA-256 hash of the JSON array `[workflowId, eventKey]`. The compound key identifies the row throughout the worker. [API run history](./backend_api.md#workflows-and-runs)

Run retention also determines event deduplication. Retain each run row for as long as its event can be redelivered or rediscovered by polling. The API's 20-run limit only controls how many rows the client sees. Revisit a dedicated event-key table if the team later needs to purge run history earlier than it can safely forget event keys. [API run history](./backend_api.md#workflows-and-runs)

Use `workflow_run` as the V1 queue. The worker claims the oldest queued row using `FOR UPDATE SKIP LOCKED` and sets `running` and `lease_expires_at` in the same transaction. Renew the lease and write progress only while the run is `running` and its lease is valid. Check the lease before each new reaction. If it expires, mark the run `failed` with a worker interruption code. A provider might already have applied a reaction before the worker stopped, so interrupted runs require inspection before any replay. [PostgreSQL queue locking](https://www.postgresql.org/docs/18/sql-select.html#SQL-FOR-UPDATE-SHARE) · [Queue proof of concept](../../selection/persistence.md#proofs-of-concept)

---

## Administration

| Table | Proposed fields | Keys and constraints |
| --- | --- | --- |
| `admin_audit_log` | `id bigint`, `actor_user_id?`, `target_id text`, `action text`, `outcome text`, `created_at timestamptz` | Database-generated primary key `id` orders service changes. `actor_user_id` references `user.id` with `ON DELETE SET NULL`. Require an actor when creating a record. `target_id` and `action` identify the affected resource and operation. `outcome` tracks completion and `created_at` records the request time. Index `created_at` and `(target_id, id DESC)` for successful service actions. |

Use `enable_user`, `disable_user`, `enable_service` and `disable_service` as action values. Each value tells the backend how to interpret `target_id`. Record the actor and time of the request. For a user change, write the audit intent before calling Better Auth and record `succeeded` or `failed` afterward. The initial outcome is `pending`. User availability comes from Better Auth's ban state. [Admin routes](./backend_api.md#administration) · [Administration acceptance criteria](../../../project/service/additional_feature.md#eng-admin--administration-area-2-points)

For a service change, validate the ID against the registry and append a successful `enable_service` or `disable_service` event. That write both changes the state and records the audit trail. Serialize changes to the same service with a transaction-level lock and read the highest committed `id` among successful service actions for that service. A registered service with no action starts enabled. Keep the latest successful event per service during audit cleanup, since it carries the current setting. [PostgreSQL transaction locks](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADVISORY-LOCKS)

---

## Implementation and revisions

| Build order | Verify before moving on |
| --- | --- |
| 1. Better Auth and Prisma | Apply the six-table migration to an empty database. Verify local signup, confirmation, session revocation and expiry using the PostgreSQL `secondaryStorage` adapter. |
| 2. Services and connections | Check that GitHub and Discord callbacks consume their state once, Google sign-in works, concurrent connection updates both survive, and auth responses omit the encrypted connection envelope. |
| 3. Workflows, events and runs | Save a GitHub-to-Discord workflow, reject a foreign connection ID, and submit the same event concurrently. Interrupt a paginated poll and check that it resumes from the saved cursor. Expect one run with a stable graph snapshot after an edit. Verify that only one worker claims it, an expired lease becomes a failed run, and the history retains warnings after clearing trigger outputs. |
| 4. Administration | Disable a user and a service. Check workflow status and worker execution. Re-enable the service and verify that the latest successful service action controls its availability. Check the audit actor, target and outcome. |

The Better Auth CLI validated its schema against the generated Prisma client. A local integration test applied the migration on PostgreSQL 18 and verified account confirmation through SMTP, username sign-in, session revocation, omission of the connection envelope from the session response and the start of Google authorization. The Google callback and Android return flow still need integration tests with project credentials.

Keep the Prisma schema and versioned SQL migrations in `server/prisma/`. Update this page and the affected API contract with each schema change. When the graph shape changes, define how to read or migrate existing definitions and pending run snapshots before enabling writes in the new format. The lease duration, run retention and provider revocation failure handling stay open for the integration tests. [Prisma migrations](../../selection/orm.md#migrations) · [Technical documentation updates](../../../methodology/writing/technical.md#keeping-docs-up-to-date)

| Date | Revision |
| --- | --- |
| 2026-12-08 | Created the persistence model for the first NestJS API plan. |

---

## Complete database schema

The diagram lists all six tables. `PK` means primary key, `FK` means foreign key, and `UK` means a single-column unique key. Nullable columns are marked in the diagram and use `?` in the field lists above. The Better Auth identity fields use the `1.7.30` schema with `username({ displayUsername: false })`, `admin()` and the AREA connection envelope extension. Generate the final Prisma models from the installed configuration. [Better Auth core schema](https://github.com/better-auth/better-auth/blob/v1.7.30/packages/core/src/db/get-tables.ts) · [Username fields](https://better-auth.com/docs/plugins/username#schema) · [Admin fields](https://better-auth.com/docs/plugins/admin#schema)

- `workflow_run` uses `(workflow_id, event_key)` as its composite primary key to deduplicate runs.
- `account.userId` is indexed by Better Auth. The other lookup indexes are listed in the sections above.
- Workflow graphs reference connections stored on their owner's user row through JSON `connectionId` values. NestJS validates those references and their ownership.
- The audit actor foreign key uses `ON DELETE SET NULL`.

```mermaid
erDiagram
    USER ||..o{ ACCOUNT : authenticates_with
    USER ||..o{ WORKFLOW : owns
    USER o|..o{ ADMIN_AUDIT_LOG : acts_as
    WORKFLOW ||..o{ WORKFLOW_RUN : produces

    USER {
        text id PK
        text name
        text email UK
        boolean emailVerified
        text image "nullable"
        timestamp createdAt
        timestamp updatedAt
        text username UK "nullable"
        text role "nullable"
        boolean banned "nullable"
        text banReason "nullable"
        timestamp banExpires "nullable"
        text serviceConnectionsEnvelope "nullable encrypted connection map"
    }

    ACCOUNT {
        text id PK
        text userId FK
        text accountId
        text providerId
        text accessToken "nullable"
        text refreshToken "nullable"
        text idToken "nullable"
        timestamp accessTokenExpiresAt "nullable"
        timestamp refreshTokenExpiresAt "nullable"
        text scope "nullable"
        text password "nullable credential hash"
        timestamp createdAt
        timestamp updatedAt
    }

    AUTH_STATE {
        text key PK
        text value
        timestamptz expires_at "nullable"
    }

    WORKFLOW {
        uuid id PK
        text user_id FK
        text name
        text lifecycle_state
        jsonb graph
        integer hook_generation
        timestamptz listen_from "nullable"
        jsonb hook_cursor "nullable"
        timestamptz updated_at
    }

    WORKFLOW_RUN {
        uuid workflow_id PK, FK
        text event_key PK
        integer hook_generation
        jsonb graph_snapshot
        jsonb trigger_outputs "nullable"
        text status
        jsonb result
        timestamptz lease_expires_at "nullable"
        timestamptz created_at
        timestamptz finished_at "nullable"
    }

    ADMIN_AUDIT_LOG {
        bigint id PK
        text actor_user_id FK "nullable"
        text target_id
        text action
        text outcome
        timestamptz created_at
    }
```
