# Back-end API routes

_(planned)_ This is the first implementation plan for the AREA API in `server/`. The first end-to-end workflow uses GitHub and Discord. The plan covers AREA accounts, service discovery and connections, workflow management, run history, and administration. The current server contains only the NestJS starter controller. [Epitech subject](../../../project/area-project.pdf) · [Service catalogue and examples](../../../project/service/service.md) · [Current server](../../../../server/src/app.controller.ts)

See the [persistence model](./persistence_model.md) for the proposed PostgreSQL schema behind these routes.

**Contents**

- [Authentication](#authentication)
- [Services and connections](#services-and-connections)
- [Provider API calls](#provider-api-calls)
- [Workflows and runs](#workflows-and-runs)
- [Administration](#administration)
- [OpenAPI](#openapi)
- [Implementation order](#implementation-order)
- [Planned API file tree](#planned-api-file-tree)

---

## Authentication

Mount Better Auth at `/api/auth` with `@thallesp/nestjs-better-auth`. The connector added NestJS 12 support in `2.8.0`. Start with the project's Express adapter, disable Nest's built-in body parser and let the auth module configure parsing. Its global guard returns `401` on protected routes when the session is missing or invalid. Use the session user ID for ownership checks and return `404` for resources belonging to another user. [Server dependencies](../../../../server/package.json) · [Connector v2.8.0 release](https://github.com/ThallesP/nestjs-better-auth/releases/tag/v2.8.0) · [Better Auth NestJS integration](https://better-auth.com/docs/integrations/nestjs)

Enable `username({ displayUsername: false })` with `emailAndPassword.enabled` and `emailAndPassword.requireEmailVerification`. Match the option on the client with `usernameClient({ displayUsername: false })`. Require `username` on local registration, configure `sendVerificationEmail`, and send confirmation on signup and on sign-in attempts with valid credentials for an unverified account. Configure the built-in Google provider under `socialProviders.google` for OIDC, with the public API origin as the Better Auth base URL and the server callback registered at Google. Apply Better Auth's trusted-origin checks to return URLs. [Username plugin](https://better-auth.com/docs/plugins/username#disable-display-username) · [Email verification](https://better-auth.com/docs/concepts/email) · [Google provider](https://better-auth.com/docs/authentication/google)

| Method and path | Access | Usage and expected result |
| --- | --- | --- |
| `POST /api/auth/sign-up/email` | Public | Submit `name`, `username`, `email` and `password`. `200` acknowledges signup. The local account must be confirmed before sign-in. |
| `GET /api/auth/verify-email` | Confirmation link | Verify the link's `token`. Better Auth confirms the email and redirects to the trusted destination when provided. |
| `POST /api/auth/sign-in/username` | Public | Submit `username` and `password`. `200` sets the AREA session cookie, `401` means invalid credentials, and `403` covers an unverified address. |
| `POST /api/auth/sign-in/social` | Public | Submit `provider: "google"` and the desired `callbackURL`. The Better Auth client opens Google's authorization URL. |
| `GET /api/auth/expo-authorization-proxy` | Android system browser | The Better Auth Expo client opens this route automatically for browser-based Google sign-in. The server-side `expo()` plugin hands the OAuth flow to the system browser and redirects it to Google. |
| `GET /api/auth/callback/google` | Google redirect | Better Auth handles the browser callback, establishes the AREA session and redirects the user to the configured client. |
| `GET /api/auth/get-session` | Public | `200` returns the current user and session, or `null` when the request has no valid session. |
| `POST /api/auth/sign-out` | Session if present | `200` ends the current session and clears its cookie. |

Use the Better Auth client for session handling. The persistence plan stores session and verification data through Better Auth's PostgreSQL-backed `secondaryStorage` adapter. Use compatible, patched versions of `better-auth` and `@better-auth/expo` for the Expo proxy. In the 1.7 line the proxy fix starts at `1.7.16`. On the web, send credentials on cross-origin requests and allow the configured web origin with credentials in NestJS. On Android, include the cookie returned by `authClient.getCookie()` on protected requests made outside the auth client. Verify the browser-to-app callback and a subsequent authenticated request against NestJS. [Accounts and sessions](./persistence_model.md#accounts-and-sessions) · [Better Auth Expo integration](https://better-auth.com/docs/integrations/expo) · [Expo proxy route source](https://github.com/better-auth/better-auth/blob/main/packages/expo/src/routes.ts) · [Proxy patch advisory](https://github.com/better-auth/better-auth/security/advisories/GHSA-4wq4-2ppv-q3hg) · [NestJS CORS](https://docs.nestjs.com/security/cors)

An isolated smoke test with Better Auth `1.7.2` and an in-memory adapter verified signup, email confirmation, username sign-in, session lookup, sign-out, account disabling and re-enabling, and the Google authorization URL. NestJS wiring, real email delivery and the Google callback still need integration tests.

## Services and connections

Better Auth establishes the user's identity in AREA. NestJS owns the separate OAuth 2.0 connections to GitHub and Discord so that the worker can act on the user's behalf. Use one connection per user and service in the first version. Keep provider credentials encrypted on the server and refresh them when required. [Back-end selection](../../selection/backend.md#service-connections) · [Service token lifecycle](../../../project/service/service.md#token-lifecycle)

| Method and path | Access | Usage and expected result |
| --- | --- | --- |
| `GET /services` | Session | `200` returns `{ schemaVersion: 1, services: [...] }` from the connector registry. Each enabled service has `id`, `name`, `description`, `actions` and `reactions`. Each component has `id`, `name`, `description`, `params`, `outputs` and `scopes`. Parameter descriptors include their type and whether they are required. Repository, guild and channel parameters also declare an `optionsKey` for the builder. |
| `GET /connections` | Session | `200` returns the caller's connection list with `id`, `serviceId`, `accountLabel`, `status` (`connected` or `expired`) and granted `scopes`. |
| `POST /services/:serviceId/connections/authorize` | Session | Start authorization or reconnect the same provider account. Accept `{ returnTo: "web" }` or `{ returnTo: "mobile" }` and return `200` with `{ authorizationUrl }`. The client opens that URL in a browser. Return `409 SERVICE_DISABLED` for a service disabled by an administrator. |
| `GET /services/:serviceId/connections/callback` | Provider redirect | Validate and consume `state`, exchange the `code` on the server and store the connection. `303` returns to the selected client with a result such as `connected` or `denied`. `400` means the state is invalid or expired. Refresh the connection list after the redirect. |
| `GET /connections/:connectionId/options/:optionsKey` | Owner | `200` returns `{ items: [{ value, label }], nextCursor }` for a builder dropdown. Support `repositories` for GitHub, and `guilds` and `channels` for Discord. `channels` requires `guildId`. Accept an optional `cursor` for paginated results. Return `400` for invalid option context, `403` for missing provider permissions, `404` for an unknown connection or option key, and `409` for an expired connection or disabled service. |
| `DELETE /connections/:connectionId` | Owner | `204` disconnects the service, invalidates the credentials in AREA and revokes them at the provider where supported. Workflows using the connection become blocked until the owner rebinds them. |

Bind each authorization attempt to the AREA user, service and configured return destination. Use PKCE where supported and check that the service is still enabled when completing the callback. Keep the connection ID when the same provider account is reauthorized. If the callback returns a different account ID, keep the existing connection and require an explicit disconnect before linking the other account. A permanent refresh rejection or revoked token clears the unusable credentials. The connection reports `expired` and dependent workflows pause until reauthorization. [Connection lifecycle](../../../project/service/service.md#token-lifecycle) · [Persistence model](./persistence_model.md#services-and-connections)

The builder uses repository names such as `team/app` and Discord guild and channel IDs from the option response. Only list Discord guilds where the connected user can manage the guild and the bot is installed. Check that the selected channel belongs to that guild and that the bot can use it for the selected component. Recheck permissions on save and activation because the client can send previously selected values directly. [GitHub repository choices](../../../project/service/service.md#github) · [Discord connection and permissions](../../../project/service/service.md#discord)

## Provider API calls

The first workflow uses `github.issue_opened`, `github.add_label` and `discord.send_message`. `discord.message_posted` uses the bot's Gateway connection when Discord is the trigger. Provider REST paths below are relative to the provider's API. The AREA backend makes these calls with the stored user credential or the Discord bot credential.

| Purpose | Calls |
| --- | --- |
| Connect GitHub | Send the browser to `GET https://github.com/login/oauth/authorize`. In the callback, exchange the code with `POST https://github.com/login/oauth/access_token`, then call `GET /user` to bind the connection to GitHub's account ID and display its login. [GitHub OAuth flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) · [Authenticated user](https://docs.github.com/en/rest/users/users#get-the-authenticated-user) |
| Connect or refresh Discord | Send the browser to `GET https://discord.com/oauth2/authorize` with `identify`, `guilds` and `bot`. Use `POST https://discord.com/api/oauth2/token` to exchange the code or refresh the user token. Call `GET /users/@me` for the account ID and display name. [Discord OAuth and bot authorization](https://docs.discord.com/developers/topics/oauth2) · [Current user](https://docs.discord.com/developers/resources/user#get-current-user) |
| Load and validate builder choices | Use `GET /user/repos` with the GitHub user token to list repositories and `GET /repos/{owner}/{repo}` to check a selected repository. Use `GET /users/@me/guilds` with the Discord user token and `GET /guilds/{guildId}/channels` with the bot token after checking guild access. [GitHub repositories](https://docs.github.com/en/rest/repos/repos) · [Discord user guilds](https://docs.discord.com/developers/resources/user#get-current-user-guilds) · [Discord guild channels](https://docs.discord.com/developers/resources/guild#get-guild-channels) |
| Detect Actions | Poll `GET /repos/{owner}/{repo}/issues?state=all&since=…`. Read all pages before advancing the cursor. Use `created_at` to distinguish new issues from older updates, apply the workflow's label filter, skip pull requests, and deduplicate by issue ID. For Discord message triggers, `GET /gateway/bot` returns the WebSocket URL and the bot listens for `MESSAGE_CREATE` with the intents required by the component. [GitHub repository issues](https://docs.github.com/en/rest/issues/issues#list-repository-issues) · [Discord Gateway](https://docs.discord.com/developers/events/gateway) |
| Execute REActions | Use `POST /repos/{owner}/{repo}/issues/{issueNumber}/labels` with the GitHub user token and `POST /channels/{channelId}/messages` with the Discord bot token. [GitHub add labels](https://docs.github.com/en/rest/issues/labels#add-labels-to-an-issue) · [Discord create message](https://docs.discord.com/developers/resources/message#create-message) |
| Revoke on disconnect | Call `DELETE /applications/{clientId}/token` for GitHub or `POST https://discord.com/api/oauth2/token/revoke` for the delegated Discord credential. [GitHub token revocation](https://docs.github.com/en/rest/apps/oauth-applications#delete-an-app-token) · [Discord token revocation](https://docs.discord.com/developers/topics/oauth2#token-revocation) |

## Workflows and runs

A workflow is a saved automation. A run is one execution of that automation after a matching event. For example, a workflow can send a Discord message whenever an issue labelled `bug` opens in `team/app`. Two matching issues create two runs in the history of the same workflow.

### Routes

| Method and path | Access | Usage and expected result |
| --- | --- | --- |
| `GET /workflows` | Session | `200` lists the caller's workflows with `id`, `name`, `enabled`, `status` and `updatedAt`. |
| `POST /workflows` | Session | Accept `{ name, graph }`, validate it and save the workflow with `enabled: false`. `201` returns the saved workflow. |
| `GET /workflows/:workflowId` | Owner | `200` returns the workflow summary, its `graph` and `blockedReason` when applicable. |
| `PATCH /workflows/:workflowId` | Owner | Accept at least one of `name`, `graph` or `enabled`. A supplied `graph` replaces the full definition. Send `{ "enabled": true }` to activate or `{ "enabled": false }` to pause. `200` returns the updated workflow. A failed activation returns `409 WORKFLOW_BLOCKED`. |
| `DELETE /workflows/:workflowId` | Owner | `204` removes the workflow and stops scheduling new runs for it. |
| `GET /workflows/:workflowId/runs` | Owner | `200` returns the latest 20 runs, newest first. Each run has a stable opaque `id`, `status` and `createdAt`. It includes `finishedAt` when complete, the condition branch when evaluated, and the outcomes of attempted reactions with component IDs and statuses. Warnings and failures use public codes and identify the affected node when applicable. |

### What a workflow contains

The proposed `graph` format has one `trigger` and an ordered `steps` array with at least one reaction in the workflow. A trigger selects the Action to listen for. Each reaction selects a REAction to perform. Both identify a catalogue entry with `componentId`, the user's service connection with `connectionId`, and the settings for this node in `params`. The smallest AREA has one trigger and one reaction. [Workflow requirements](../../../project/area-project.pdf) · [Component definitions](../../../project/service/service.md#component-definition)

On save, the API checks the structure, component parameters, connection ownership and data references. In the example below, `trigger` is the GitHub node's ID, and `title` and `url` are outputs declared by `github.issue_opened`. The worker fills in those values for each event. A reference to an undeclared output such as `{{ trigger.channel_id }}` returns `422 INVALID_WORKFLOW` with the path to the field that contains it. [GitHub action outputs](../../../project/service/service.md#actions-1)

This example body for `POST /workflows` uses an existing GitHub connection and Discord connection.

```json
{
  "name": "Notify Discord when a bug is opened",
  "graph": {
    "trigger": {
      "id": "trigger",
      "componentId": "github.issue_opened",
      "connectionId": "conn_github",
      "params": { "repository": "team/app", "label": "bug" }
    },
    "steps": [
      {
        "id": "notify_bugs",
        "type": "reaction",
        "componentId": "discord.send_message",
        "connectionId": "conn_discord",
        "params": {
          "guild_id": "guild_id_here",
          "channel_id": "channel_id_here",
          "content": "{{ trigger.title }} {{ trigger.url }}"
        }
      }
    ]
  }
}
```

A workflow can also have one optional condition. It appears as the final step, with a `predicate` and two reaction lists, `whenTrue` and `whenFalse`. Each run follows one branch and ends when that branch finishes. Either list may be empty if the workflow contains at least one reaction overall. For example, check whether `{{ trigger.labels }}` contains `critical`. The true branch sends a message to `#urgent` and adds the `triage` label. The false branch sends a message to `#bugs`. [Bug triage example](../../../project/service/service.md#bug-triage)

References may use outputs declared by the trigger or by a reaction that runs earlier on the same execution path. A declared output that is missing or `null` at runtime becomes an empty string in text parameters and records a warning. If a required parameter is then empty, the reaction fails with `MISSING_REQUIRED_PARAM` and the run stops. A condition with a missing or `null` input records a warning and takes the false branch. Substitution treats values as data. [Missing value rules](../../../project/service/service.md#missing-values)

### From saving to execution

1. **Save.** `POST /workflows` validates and stores the definition. It stays `disabled` until the owner enables it.
2. **Enable.** `PATCH /workflows/:workflowId` with `{ "enabled": true }` checks the current service availability, connections and permissions. If a check fails, the API returns `409 WORKFLOW_BLOCKED` with the reason. On activation, the hook starts from the current provider position, so previously opened issues are ignored.
3. **Run.** GitHub polling and the Discord Gateway run in the background. When a hook detects a new matching event, the backend queues one run for that workflow and event. The worker executes the steps, and the runs endpoint shows `queued`, `running`, `succeeded` or `failed`.
4. **Pause.** `PATCH /workflows/:workflowId` with `{ "enabled": false }` stops scheduling new runs and prevents queued runs from executing while paused. Re-enabling starts a fresh listening window. The owner can still read the saved configuration and run history. [Hook and run persistence](./persistence_model.md#hooks-and-run-history)

`enabled` stores the owner's choice. `status` tells the client whether the workflow can currently run. `disabled` means the owner turned it off. `active` means it is enabled and its dependencies are available. `blocked` means it is enabled but cannot start new runs, for example because a connection expired after activation. In that case the detail route includes a `blockedReason`. [Hook behavior](../../../project/service/service.md#hooks) · [Connection token lifecycle](../../../project/service/service.md#token-lifecycle)

## Administration

Protect all routes below with the Better Auth `admin` role and provision the initial administrator server-side. NestJS calls `auth.api.listUsers`, `auth.api.banUser` and `auth.api.unbanUser` server-side with the administrator's session headers. Better Auth's ban operation blocks sign-in and revokes existing sessions. Use database-backed session checks so revocation takes effect on the next API call. Route administrative writes through NestJS to record the actor, target, action and time. Block the Better Auth plugin's HTTP admin routes at the auth handler's middleware so these writes always go through the audited API. [Better Auth admin plugin](https://better-auth.com/docs/plugins/admin) · [NestJS auth roles and middleware](https://github.com/ThallesP/nestjs-better-auth) · [Administration requirements](../../../project/service/additional_feature.md#eng-admin--administration-area-2-points)

| Method and path | Usage and expected result |
| --- | --- |
| `GET /admin/users` | `200` lists users with `id`, `name`, `email`, `role` and `enabled`. Accept `limit` and `offset`. |
| `PATCH /admin/users/:userId` | Accept `{ enabled: false }` to disable the account or `{ enabled: true }` to restore access. `200` returns the updated user status. A disabled user's workflows stop scheduling and executing while the account is disabled. |
| `GET /admin/services` | `200` lists all registered services with `id`, `name` and `enabled`, including disabled entries. |
| `PATCH /admin/services/:serviceId` | Accept `{ enabled }`. `200` returns the state recorded by the latest service audit event. Disabling a service removes it from client discovery and blocks new authorizations and affected workflow executions. |
| `GET /admin/users/:userId/workflows` | `200` returns that user's workflows with their status and graph for inspection. Provider credentials stay in the connection store. |

## OpenAPI

| Method and path | Usage and expected result |
| --- | --- |
| `GET /docs` | `200` opens the browsable API reference in the delivered stack. |
| `GET /docs-json` | `200` returns the OpenAPI contract. |

Generate the NestJS operations from controllers and DTOs and include the Better Auth operations used by the clients in the same contract. Add the Expo browser route explicitly if the auth schema generator omits it. Document success and error responses for both and verify them against the running server in contract tests. [Epitech subject](../../../project/area-project.pdf) · [NestJS OpenAPI](https://docs.nestjs.com/openapi/introduction) · [Expo proxy route source](https://github.com/better-auth/better-auth/blob/main/packages/expo/src/routes.ts)

## Implementation order

| Stage | Completion check |
| --- | --- |
| 1. Identity and OpenAPI | Confirm a local account, sign in with a username, complete Google sign-in on web and Android, and call a session-protected route. Verify that the OpenAPI contract matches the live responses. |
| 2. Services and connections | Discover GitHub and Discord, authorize both providers, and select a repository and Discord channel from the returned options. Disconnect and reconnect. Verify that another user's connection ID returns `404`. |
| 3. Workflows and runs | Save and enable a workflow with a condition and two reactions. Show a detected GitHub issue producing one run, a Discord message and a GitHub label on the expected branch. Verify duplicate-event handling and that the run response identifies both reactions. |
| 4. Administration | Verify a regular user receives `403`. Disable and re-enable a user and a service, check the effect on sessions and executions, and verify an audit entry for each change. |

## Planned API file tree

HTTP methods appear in parentheses next to the files responsible for the corresponding routes. `app.module.ts` mounts the Better Auth handler configured in `auth/auth.ts`, and `main.ts` registers Swagger.

```text
server/src/
├── main.ts                               (GET) /docs, /docs-json
├── app.module.ts
├── auth/
│   └── auth.ts                           (GET, POST) /api/auth/* via Better Auth and its Expo plugin
├── modules/
│   ├── services/
│   │   ├── services.module.ts
│   │   └── services.controller.ts        (GET) /services
│   ├── connections/
│   │   ├── connections.module.ts
│   │   ├── connections.service.ts
│   │   └── connections.controller.ts     (GET, POST, DELETE) /connections and /services/:serviceId/connections
│   ├── workflows/
│   │   ├── workflows.module.ts
│   │   ├── workflows.service.ts
│   │   └── workflows.controller.ts       (GET, POST, PATCH, DELETE) /workflows and /workflows/:workflowId
│   ├── runs/
│   │   ├── runs.module.ts
│   │   ├── runs.service.ts
│   │   └── runs.controller.ts            (GET) /workflows/:workflowId/runs
│   └── admin/
│       ├── admin.module.ts
│       ├── admin.service.ts
│       └── admin.controller.ts           (GET, PATCH) /admin/users and /admin/services
└── services/
    ├── service.registry.ts
    ├── github/
    │   └── github.module.ts
    └── discord/
        └── discord.module.ts
```
