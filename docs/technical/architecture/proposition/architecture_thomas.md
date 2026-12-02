# Architecture proposition: encapsulated modules

---

## Important questions and how to answer

### 1. How do we make sure a change doesn't break something?

The project is built as a **microkernel (plugin) architecture**: a small, stable core, independent modules plugged into it, and one shared contract between them. No module knows another module. A module only knows the contract, so a change inside a module can only break that module.

On top of that structure, four barriers stop a breaking change before it is merged:

| Barrier                | Tool                                         | What it catches                                                       |
| ---------------------- | -------------------------------------------- | --------------------------------------------------------------------- |
| Typing                 | TypeScript + `packages/contracts`            | A client using a field that no longer exists, a module not respecting its interface |
| Boundary lint          | `eslint-plugin-boundaries`                   | A module importing a sibling and creating a hidden dependency         |
| Tests                  | Jest / Vitest, shared module suite, contract test | Broken behaviour, an API that no longer matches its description  |
| Blocking CI            | GitHub Actions + protected `main` branch     | Nothing is merged if one of the barriers above fails                  |

### 2. How do we keep every module independent from the others?

Three rules, all enforced by tooling rather than by good will:

- **No sibling imports.** A module imports only from `core/` and `packages/contracts`. `services/discord/` never imports `services/github/`, `workflows/` never imports `hooks/`. The boundary lint fails the CI otherwise.
- **One entry point per module.** From outside, only a module's `index.ts` can be imported. Its internals can be reorganised freely without anyone else noticing.
- **Each module owns its data.** Only `connections/` reads and writes tokens, only `workflows/` reads and writes workflows. A module that needs another module's data asks through the contract, never through a direct database query.

```js
// eslint.config.js (excerpt)
'boundaries/element-types': ['error', {
  default: 'disallow',
  rules: [
    { from: 'module',  allow: ['core', 'contracts'] },
    { from: 'service', allow: ['core', 'contracts'] },
    { from: 'core',    allow: ['contracts'] },
  ],
}]
```

### 3. How do we add an element without touching the rest?

The core never imports a service or a feature: elements **register** themselves instead of being imported.

Each service is a Nest module tagged with `@AreaService()` that implements the `Service` interface from the contract (auth config, actions, reactions, each with `params` and `outputs`). At startup, the core finds them with Nest's `DiscoveryService` and fills the registry. The engine, `GET /services` and both clients only read that registry.

Adding Spotify means creating `services/spotify/` and adding it to the module list. No other file changes.

### 4. How do we remove or rewrite an element without breaking the rest?

- **Remove:** delete the folder and its line in the module list. Since nothing imported it, nothing fails to compile. Workflows that still reference it are marked `unavailable` by the engine instead of crashing it, and users see them as such in both clients.
- **Rewrite:** as long as the module's `index.ts` still respects the contract, the rest of the application cannot see the difference. The shared test suite (question 5) proves it.

### 5. How do we test a module that was just added, without writing new tests for the rest?

Each module carries its own tests next to its code (`*.spec.ts`).

On top of that, a **shared test suite** runs automatically on every registered service: does it declare its `outputs`? Are its `params` valid? Does every reaction return only the keys it declared? Does it fail cleanly when its credentials are invalid? A new service is tested from the moment it is registered.

The engine is tested with a fake service implementing the same interface, so its tests never call Discord or GitHub.

### 6. What happens at runtime when one element fails?

Independence also applies while the product runs:

- A service that throws or times out only fails its own node. The error is saved in the run history, the reaction is retried, and the other workflows keep running.
- The `api` and `worker` processes are separate. A crashing worker does not take the web and mobile clients down, and a slow service does not slow down user requests.
- An expired connection suspends only the workflows that use it.

### 7. Which part can still break everything, and how is it protected?

The contract (`packages/contracts`) is the only code shared by everyone, so it is the only place where a change can spread. It is protected on purpose:

- every change to it requires a review from its owners (`CODEOWNERS`);
- it is versioned: a removed or renamed field is a major version and must be documented;
- the OpenAPI part is generated from the server, and the CI fails if the committed version differs from the generated one.

### 8. How do web and mobile features stay independent too?

Both clients follow the same rule as the server: one folder per feature (`auth/`, `services/`, `workflows/`, `runs/`, plus `builder/` on web only), no imports between feature folders, shared code only in `packages/`. Removing a screen means removing its folder and its route.

---

## Architecture idea

### Repository layout

```text
AREA/
|-- packages/
|   |-- contracts/                          THE ONLY SHARED CODE
|   |   |-- service.ts                      interface every service implements
|   |   |-- workflow.ts                     Zod schema of workflows and nodes
|   |   |-- api/                            client generated from the OpenAPI
|   |-- i18n/                               translation files
|-- server/                                 NestJS, one image, two entry points
|   |-- src/
|   |   |-- main.ts                         api process
|   |   |-- worker.ts                       worker process
|   |   |-- core/                           KERNEL: registry + engine, knows no service
|   |   |-- modules/                        independent features
|   |   |   |-- auth/                       Better Auth integration
|   |   |   |-- connections/                linked accounts, encrypted tokens
|   |   |   |-- workflows/                  CRUD + validation on save
|   |   |   |-- hooks/                      polling, webhooks, dedup
|   |   |   |-- runs/                       run history
|   |   |-- services/                       PLUGINS: one folder = one service
|   |   |   |-- discord/
|   |   |   |   |-- index.ts                single entry point
|   |   |   |   |-- actions/
|   |   |   |   |-- reactions/
|   |   |   |   |-- discord.spec.ts
|   |   |   |-- github/
|   |   |   |-- ...
|   |-- prisma/                             schema.prisma, migrations
|   |-- test/                               shared service suite, contract test
|-- web/                                    React + Vite
|   |-- src/features/{auth,services,workflows,runs,builder}/
|-- mobile/                                 React Native + Expo
|   |-- src/features/{auth,services,workflows,runs}/
|-- docs/
|-- compose.yaml
|-- .github/
|   |-- workflows/                          lint, boundaries, tests, build on every PR
|   |-- CODEOWNERS                          review required on packages/contracts
```
