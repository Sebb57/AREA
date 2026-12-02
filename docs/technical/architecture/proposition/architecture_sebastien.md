# Architecture proposition

---

## Important questions and how to answer

### 1. How do we add a service without touching the engine?

Every service is a Nest module that implements the same `Service` interface (auth config, actions, reactions, each with `params` and `outputs`). Modules register in a registry at startup, found with `DiscoveryService` through our `@AreaService()` decorator. The engine and `GET /services` (and `/about.json`) only read the registry, so adding a service is adding a folder, nothing else.

### 2. How do we make sure each dev follows the same code structure?

NestJS builds the app out of modules, and each module has the same parts: a controller, providers and DTOs. We add our own convention on top: a service is a module tagged with `@AreaService()` that implements `Service`. A merge request that adds a feature outside this structure, or that bypasses an existing module, isn't approved.

Since NestJS forces everything to go through its module system, code that doesn't follow it stands out in review.
We can imagine future tooling to make reviwers job easier

### 3. How do we make sure the web app and mobile app stay relatively the same?

The web app uses React with Vite and the mobile app React Native with Expo.
Both are built on React, so they work the same way with components written in TypeScript and JSX, the same hooks, and the same way of handling state.
React Native styles are close to CSS and use Flexbox for layout, so a screen can be built with the same structure and look on both clients. A developer who knows one of them can work on the other without learning a new framework, which makes it easier to keep both apps looking alike.

### 4. How do hooks and reactions run without blocking the API or running an event twice?

Hooks run unattended, every 60 seconds or when a webhook arrives, and third-party APIs are slow and rate-limited.
If the API server ran them, one slow service would slow down every user request, and restarting the server would lose work in progress.

We split the back-end into two processes built from the same NestJS code:

| Process  | Entry point                            | Does                                                          |
| -------- | -------------------------------------- | ------------------------------------------------------------- |
| `api`    | `NestFactory.create`                   | HTTP routes, login, service connections, webhook reception    |
| `worker` | `NestFactory.createApplicationContext` | Polling hooks, Discord gateway, executing runs from the queue |

They only talk through PostgreSQL:

1. A hook (poll or webhook) detects an event and inserts `(workflow_id, event_key)` into `processed_event`. If the unique constraint rejects it, the event was already handled and is dropped.
2. In the same transaction, it queues a run with pg-boss.
3. A worker claims the run (`SKIP LOCKED`, so no run is claimed twice), evaluates the condition, and executes the reactions in order, saving the outputs of each node.
4. A failed reaction is retried with a growing delay, then moved to a dead-letter queue and shown as failed in the run history.

### 5. How do the clients stay in sync with the server's API?

Three codebases call or serve the same API, and they will evolve at the same time. A field renamed on the server must not silently break the mobile app.

The server is the source of truth. Its OpenAPI description is generated from the controllers and DTOs, and the typed client in `packages/contracts` is generated from it (`openapi-typescript` and `openapi-fetch`). So:

- When a DTO changes, regenerating the client makes the web and mobile builds fail where they use the old shape.
- The CI regenerates the description and fails if the committed version differs, so a server change can't be merged without its contract change.
- The contract test, already planned in the [back-end proofs of concept](../../selection/backend.md#proofs-of-concept), checks that the server really answers what the description says, Better Auth routes included.

The workflow format (nodes, edges, `{{ node.key }}` references) is described once with Zod in `packages/contracts`, and the server, the web builder and the mobile app validate with the same schema.

---

## Architecture idea

### Repository layout

```text
AREA/
|-- server/                                 NestJS, one image, two entry points
|   |-- src/
|   |   |-- main.ts                         api process
|   |   |-- worker.ts                       worker process
|   |   |-- auth/                           Better Auth integration
|   |   |-- services/                       one Nest module per service
|   |   |   |-- github/
|   |   |   |-- discord/
|   |   |   |-- service.registry.ts
|   |   |-- modules/                        workflows, connections, runs, about
|   |   |-- engine/                         hooks, scheduler, executor
|   |   |-- prisma/                         Prisma client module
|   |-- prisma/                             schema.prisma, migrations
|   |-- test/
|-- web/                                    React + Vite
|   |-- src/{pages,components,builder}/
|-- mobile/                                 React Native + Expo
|   |-- src/{screens,components}/
|-- packages/
|   |-- contracts/                          generated API client, Zod workflow schema
|   |-- client-core/                        data hooks shared by web and mobile
|   |-- i18n/                               translation files
|-- docs/
|-- compose.yaml
|-- .github/workflows/
```
