# Services

This page lists the services integrated into AREA. For each one, it describes how users connect it, the actions and reactions it provides, the data they publish, and how the server detects events.

API details were last checked in November 2026. If you add, remove or change a service, update this page in the same merge request.

**Contents:**

- [Overview](#overview)
- [Common model](#common-model)
- [Authentication](#authentication)
- [Discord](#discord)
- [GitHub](#github)
- [Gmail](#gmail)
- [Spotify](#spotify)
- [Twitch](#twitch)
- [Hooks](#hooks)
- [Example workflows](#example-workflows)
- [Subject requirements](#subject-requirements)
- [Risks](#risks)
- [Sources](#sources)

---

## Overview

AREA targets online communities and development teams: a Discord server that follows a GitHub repository, a Twitch channel, a shared playlist and its organizers' mailboxes.

| Service | Role                                        | Auth          | Actions | Reactions | Detection                         |
| ------- | ------------------------------------------- | ------------- | ------: | --------: | --------------------------------- |
| Discord | Where the community gets notified and talks | OAuth2 + bot  |       3 |         2 | Bot Gateway (WebSocket)           |
| GitHub  | Code, bugs and contributions                | OAuth2        |       3 |         3 | Polling, webhooks later           |
| Gmail   | Formal communication (organizers, partners) | OAuth2        |       2 |         2 | Incremental polling (`historyId`) |
| Spotify | Shared community playlists                  | OAuth2        |       2 |         2 | Polling                           |
| Twitch  | Community live streams                      | OAuth2 / OIDC |       3 |         3 | Polling, EventSub webhooks later  |
| Total   |                                             | 5 OAuth2      |  **13** |    **12** |                                   |

---

## Common model

| Term               | Meaning                                                                            |
| ------------------ | ---------------------------------------------------------------------------------- |
| Service            | A third-party platform the user connects their account to.                         |
| Action             | An event in a service that the server detects (an issue is opened).                |
| Reaction           | A task the server runs in a service in response to an action (send a message).     |
| Hook               | The server component that detects an action without any client open.               |
| Service connection | The link between a user and their account on a service, with its delegated tokens. |

### Identifiers

Each action and reaction has a stable identifier `<service>.<snake_case_name>`, for example `discord.message_posted` or `github.create_issue`.

Identifiers are stored in users' workflows, so they are never renamed. To make an incompatible change, create a new identifier (`..._v2`) and keep the old one until workflows are migrated.

### Component definition

Each action and reaction declares:

- `id`, `name` and `description`;
- `params`: the fields the user fills in the workflow builder (type, required or not, default value, source of options);
- `outputs`: the keys the node publishes. Later nodes can only reference these keys (`{{ trigger.subject }}`, `{{ node_2.issue_url }}`). A reference to an undeclared key is rejected when the workflow is saved;
- `scopes`: the OAuth permissions it needs, so the client can warn the user when their connection doesn't cover them.

Text parameters of reactions accept `{{ ... }}` references. Substitution only inserts data: no expression is evaluated.

All services are exposed through `GET /services`, and the web and mobile clients build their screens from it. The schema will be described on the service discovery page _(planned)_.

### Missing values

The first workflow plan uses these rules:

- a declared output that is missing or `null` at runtime becomes an empty string in text parameters and records a run warning
- if a required reaction parameter is empty after substitution, the node fails with `MISSING_REQUIRED_PARAM` and the run stops
- a condition with a missing or `null` input records a run warning and takes the false branch

[Workflow format](../../technical/architecture/Backend/backend_api.md#what-a-workflow-contains)

---

## Authentication

The subject separates two needs:

- **OIDC** identifies the user when they sign in to AREA;
- **OAuth2** lets AREA act on the user's behalf in hooks and reactions.

| Provider | Sign-in (OIDC)               | Delegated access (OAuth2) |
| -------- | ---------------------------- | ------------------------- |
| Google   | Yes (`openid email profile`) | Gmail                     |
| Twitch   | Yes (`openid` scope)         | Twitch                    |
| Discord  | No, OAuth2 only              | Discord                   |
| GitHub   | No, OAuth2 only              | GitHub                    |
| Spotify  | No, OAuth2 only              | Spotify                   |

Sign-in must therefore offer at least Google to meet the OIDC requirement. Better Auth handles it. Signing in with Discord is possible but is OAuth2, not OIDC.

Signing in and connecting a service are separate flows. Better Auth handles sign-in with identity scopes. AREA stores delegated service connections and their component scopes in an encrypted document on the user's record. [Persistence model](../../technical/architecture/Backend/persistence_model.md#services-and-connections)

### Token lifecycle

1. **Creation**: Authorization Code flow, with PKCE when the provider supports it, and a checked `state` parameter. The callback always reaches the server; the mobile client opens the browser and only receives the result.
2. **Storage**: tokens are encrypted in the database, never sent to clients and never logged.
3. **Refresh**: before each call, an expired or nearly expired token is refreshed. A new refresh token, if returned, replaces the old one.
4. **Failure**: a rejected refresh (`invalid_grant`) marks the connection `expired`. Its workflows are suspended and the clients show a "Reconnect" button.
5. **Disconnection**: tokens are revoked at the provider when its API allows it, then deleted.

---

## Discord

Discord is where the community sees what happens elsewhere (new issue, live stream, new track) and where it triggers actions (a reaction that creates an issue, for example).

### Authentication

| Mechanism                              | Used for                                      | Scope                                    |
| -------------------------------------- | --------------------------------------------- | ---------------------------------------- |
| User OAuth2 (`identify`, `guilds`)     | Identify the user and the servers they manage | Per user                                 |
| Bot (`bot` scope + permission integer) | Read events and send messages                 | One bot token for the app, server secret |

Connecting Discord runs an OAuth2 flow that adds our bot to the user's server (`bot` combined with `identify guilds`).

> **Warning:** the bot is on several users' servers. When a workflow is saved, the server checks that the user has `MANAGE_GUILD` on the target server. Otherwise, anyone could make the bot post on someone else's server.

Intents to enable in the developer portal: `GUILD_MESSAGES`, `GUILD_MESSAGE_REACTIONS`, and the privileged intents `MESSAGE_CONTENT` and `GUILD_MEMBERS`. Below 100 servers, they only need to be checked.

### Actions

| id                       | Triggered when                      | Params                                      | Outputs                                                                                 | Dedup key                        |
| ------------------------ | ----------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------- |
| `discord.message_posted` | A message is posted in a channel    | `guild_id`, `channel_id`, `contains` (opt.) | `message_id`, `content`, `author_name`, `author_id`, `channel_name`, `url`, `posted_at` | `message_id`                     |
| `discord.reaction_added` | A given emoji is added to a message | `guild_id`, `channel_id`, `emoji`           | `message_id`, `message_content`, `message_author`, `reacted_by`, `emoji`, `url`         | `message_id + user_id + emoji`   |
| `discord.member_joined`  | A member joins the server           | `guild_id`                                  | `user_id`, `username`, `joined_at`, `member_count`                                      | `guild_id + user_id + joined_at` |

The bot keeps a connection to the Discord Gateway in a dedicated process. `MESSAGE_CREATE`, `MESSAGE_REACTION_ADD` and `GUILD_MEMBER_ADD` events are filtered and passed to the workflow engine. The bot ignores its own messages to avoid loops.

### Reactions

| id                      | Does                          | Params                                            | Outputs             |
| ----------------------- | ----------------------------- | ------------------------------------------------- | ------------------- |
| `discord.send_message`  | Sends a message to a channel  | `guild_id`, `channel_id`, `content`               | `message_id`, `url` |
| `discord.create_thread` | Creates a thread in a channel | `guild_id`, `channel_id`, `name`, `first_message` | `thread_id`, `url`  |

Both use the REST API (`POST /channels/{channel_id}/messages` and `/threads`) with the bot token.

### Limits

- Rate limits are per route: on `429`, wait for `retry_after`.
- Messages are limited to 2000 characters: truncate after substitution.
- If the bot is removed from a server, the workflow fails with a clear error.
- Events sent while the Gateway is disconnected are lost unless the session can be resumed (`RESUME`).

---

## GitHub

GitHub links development work to the community: notify Discord of new bugs, create an issue from a Discord reaction, email maintainers about an urgent pull request.

### Authentication

- GitHub OAuth App, Authorization Code flow.
- Scopes: `read:user`, and `repo` (private repositories) or `public_repo` (public only).
- OAuth App tokens don't expire until revoked, so encrypting them matters even more.
- A GitHub App would give finer permissions and expiring tokens, but takes longer to set up. To reconsider if we keep `SEC-CRYPTO`.

### Actions

| id                           | Triggered when                 | Params                             | Outputs                                                                | Dedup key         |
| ---------------------------- | ------------------------------ | ---------------------------------- | ---------------------------------------------------------------------- | ----------------- |
| `github.issue_opened`        | An issue is opened             | `repository`, `label` (opt.)       | `number`, `title`, `body`, `url`, `author`, `labels`                   | `issue.id`        |
| `github.pull_request_opened` | A pull request is opened       | `repository`, `base_branch` (opt.) | `number`, `title`, `url`, `author`, `head_branch`, `base_branch`       | `pull_request.id` |
| `github.push`                | Commits are pushed to a branch | `repository`, `branch`             | `commit_sha`, `commit_message`, `author`, `commit_url`, `commit_count` | `head_commit.sha` |

- **MVP**: polling every 60 seconds (`GET /repos/{owner}/{repo}/issues?since=...` and equivalents) with `If-None-Match`. A `304 Not Modified` response doesn't count against the rate limit.
- **Later**: repository webhooks created through the API (`admin:repo_hook` scope), with `X-Hub-Signature-256` verified. They need a public HTTPS URL; locally, use a relay such as smee.io.

### Reactions

| id                     | Does                                     | Params                                         | Outputs             |
| ---------------------- | ---------------------------------------- | ---------------------------------------------- | ------------------- |
| `github.create_issue`  | Creates an issue                         | `repository`, `title`, `body`, `labels` (opt.) | `number`, `url`     |
| `github.comment_issue` | Comments on an issue or pull request     | `repository`, `number`, `body`                 | `comment_id`, `url` |
| `github.add_label`     | Adds a label to an issue or pull request | `repository`, `number`, `label`                | `labels`            |

### Limits

- 5,000 requests per hour per user. Polling with ETags stays well below it.
- `/issues` also returns pull requests: filter out items with a `pull_request` field.
- The repository list in the builder comes from `GET /user/repos`.

---

## Gmail

Gmail connects the community with formal communication: relay a partner's email to Discord, or email organizers when a critical bug is reported.

### Authentication

- Google Cloud project with an OAuth consent screen. Authorization Code flow with `access_type=offline` and `prompt=consent` to get a refresh token.
- Scopes: `gmail.readonly` (restricted) and `gmail.send` (sensitive).
- Google is also the OIDC sign-in provider, but in a separate flow with minimal scopes.

> **Warning:** while the consent screen is in _Testing_, test users are limited to 100, added by hand, and **refresh tokens expire after 7 days**. Gmail must be reconnected before the demo. Full verification for restricted scopes requires a security audit and is not realistic for this project.

### Actions

| id                     | Triggered when           | Params                                         | Outputs                                                                                        | Dedup key                |
| ---------------------- | ------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------ |
| `gmail.email_received` | A matching email arrives | `from`, `subject_contains`, `label` (all opt.) | `message_id`, `thread_id`, `from`, `to`, `subject`, `snippet`, `received_at`, `has_attachment` | `message_id`             |
| `gmail.email_starred`  | An email is starred      | none                                           | `message_id`, `from`, `subject`, `snippet`                                                     | `message_id + "STARRED"` |

The hook stores the last `historyId` for each connection and calls `users.history.list?startHistoryId=...`, which only returns changes. If the `historyId` is too old (`404`), it resynchronizes without triggering old emails.

We considered push notifications through `users.watch` and Pub/Sub, but they need Pub/Sub setup and a public endpoint for little gain.

### Reactions

| id                  | Does                                   | Params                  | Outputs                   |
| ------------------- | -------------------------------------- | ----------------------- | ------------------------- |
| `gmail.send_email`  | Sends an email from the user's account | `to`, `subject`, `body` | `message_id`, `thread_id` |
| `gmail.reply_email` | Replies in an existing thread          | `thread_id`, `body`     | `message_id`              |

Emails are sent with `users.messages.send` as base64url-encoded MIME. Line breaks are stripped from header values (`To`, `Subject`) to prevent header injection through substituted values.

### Limits

- Per-user quota units: incremental polling uses very few.
- Check that `to` is a valid address after substitution.
- Never store full email bodies; only the declared output keys are kept.

---

## Spotify

Spotify covers the community's music: announce each track added to the server's collaborative playlist, or create a playlist for each Twitch stream.

### Authentication

- App registered on the Spotify Developer Dashboard, Authorization Code flow. Access tokens last one hour and are refreshed.
- Scopes: `playlist-read-private`, `playlist-read-collaborative`, `playlist-modify-public`, `playlist-modify-private`.

> **Warning:** since February 2026, apps in Development Mode require the owner to have an active Spotify Premium subscription, and are limited to 5 users added by hand. Only team accounts will be able to connect Spotify; an evaluator won't be able to use their own.

### Actions

| id                                | Triggered when                 | Params                                 | Outputs                                                                   | Dedup key                            |
| --------------------------------- | ------------------------------ | -------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------ |
| `spotify.track_added_to_playlist` | A track is added to a playlist | `playlist_id` (owned or collaborative) | `track_name`, `artists`, `track_uri`, `track_url`, `added_by`, `added_at` | `playlist_id + track_uri + added_at` |
| `spotify.track_played`            | The user played a track        | none                                   | `track_name`, `artists`, `track_url`, `played_at`                         | `played_at + track_uri`              |

Spotify has no webhooks, so both actions use polling:

- `track_added_to_playlist`: `GET /playlists/{id}/items`, compared with the last `added_at` seen.
- `track_played`: `GET /me/player/recently-played?after=<timestamp>` (`user-read-recently-played` scope). Availability in Development Mode must be confirmed by a proof of concept.

### Reactions

| id                        | Does                       | Params                                                 | Outputs                                   |
| ------------------------- | -------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| `spotify.add_to_playlist` | Adds a track to a playlist | `playlist_id`, `query` ("title artist") or `track_uri` | `track_uri`, `track_name`, `playlist_url` |
| `spotify.create_playlist` | Creates a playlist         | `name`, `description`, `public`                        | `playlist_id`, `playlist_url`             |

### API changes

The February 2026 migration changed several endpoints:

| Old endpoint                        | Use instead                             |
| ----------------------------------- | --------------------------------------- |
| `GET/POST /playlists/{id}/tracks`   | `GET/POST /playlists/{id}/items`        |
| `POST /users/{user_id}/playlists`   | `POST /me/playlists`                    |
| `/me/tracks`, `/me/albums`          | `PUT /me/library`, `DELETE /me/library` |
| `GET /search` with `limit` up to 50 | `limit` up to 10 (default 5)            |

`GET /me` no longer returns `email`, so Spotify can't identify a user by email address.

---

## Twitch

Twitch covers the members' live streams: announce a stream on Discord, greet new followers in chat, create a clip when someone asks on Discord.

### Authentication

- App registered on the Twitch Developer Console, Authorization Code flow. User access tokens expire after a few hours and are refreshed.
- Twitch supports OIDC (`openid` scope), so it can also be used for sign-in.
- Twitch requires tokens to be validated at least once an hour (`GET https://id.twitch.tv/oauth2/validate`). The hook worker runs this check.
- Scopes, depending on components: `moderator:read:followers`, `user:write:chat`, `channel:manage:broadcast`, `clips:edit`.

### Actions

| id                      | Triggered when                     | Params              | Outputs                                                       | Dedup key                   |
| ----------------------- | ---------------------------------- | ------------------- | ------------------------------------------------------------- | --------------------------- |
| `twitch.stream_online`  | A channel goes live                | `broadcaster_login` | `broadcaster_name`, `title`, `game_name`, `started_at`, `url` | `stream.id`                 |
| `twitch.stream_offline` | A stream ends                      | `broadcaster_login` | `broadcaster_name`, `ended_at`                                | `broadcaster_id + ended_at` |
| `twitch.new_follower`   | Someone follows the user's channel | none                | `follower_name`, `followed_at`                                | `follower_id + followed_at` |

- **MVP**: polling `GET /helix/streams?user_login=...` and `GET /channels/followers`, compared with the previous state.
- **Later**: EventSub webhooks (`stream.online`, `stream.offline`, `channel.follow` v2), created with an app access token. They need an HTTPS callback on port 443, signature verification, the `webhook_callback_verification` challenge, and deduplication on `Twitch-Eventsub-Message-Id`.

### Reactions

| id                           | Does                                 | Params                         | Outputs               |
| ---------------------------- | ------------------------------------ | ------------------------------ | --------------------- |
| `twitch.send_chat_message`   | Sends a message to a channel's chat  | `broadcaster_login`, `message` | `message_id`          |
| `twitch.update_stream_title` | Changes the user's stream title      | `title`                        | `title`               |
| `twitch.create_clip`         | Creates a clip of the current stream | `broadcaster_login`            | `clip_id`, `edit_url` |

`create_clip` fails with `CHANNEL_OFFLINE` when the channel is not live.

---

## Hooks

| Service | MVP                 | Target              | Reason                                    |
| ------- | ------------------- | ------------------- | ----------------------------------------- |
| Discord | Gateway (bot)       | Gateway (bot)       | Only way to receive messages in real time |
| GitHub  | Polling + ETag      | Webhooks            | Webhooks need a public URL                |
| Gmail   | Polling `historyId` | Polling `historyId` | Pub/Sub costs too much setup for the gain |
| Spotify | Polling             | Polling             | Spotify has no webhooks                   |
| Twitch  | Polling             | EventSub webhooks   | Webhooks need a public URL                |

Polling runs every 60 seconds by default, configurable through an environment variable. Hooks of disabled workflows or expired connections are not polled.

### Deduplication

The subject requires that a hook doesn't treat the same occurrence as a new event forever.

1. Each action defines a dedup key (last column of the action tables).
2. The hook inserts a queued run into `workflow_run`. A unique constraint on `(workflow_id, event_key)` ensures one run per event for that workflow, even when two workers see it at the same time.
3. Each polling hook stores its cursor (`historyId`, `since`, `added_at`, ETag) on the workflow row, so it resumes from there after a restart. [Persistence model](../../technical/architecture/Backend/persistence_model.md#hooks-and-run-history)
4. When a workflow is enabled, its cursor starts at the current time. Earlier events don't trigger anything.

---

## Example workflows

### Bug triage

The demo workflow, with four reactions after a condition:

```text
[github.issue_opened  repo=team/app  label=bug]
            |
   [condition: {{ trigger.labels }} contains "critical"]
        | yes                                   | no
        |- discord.send_message  #urgent        '- discord.send_message  #bugs
        |    "{{ trigger.title }} {{ trigger.url }}"
        |- gmail.send_email  lead@team.dev
        |    subject "Critical bug #{{ trigger.number }}"
        |- github.add_label  "triage"
        '- github.comment_issue
             "Taken over, the team has been notified."
```

Nobody has to watch GitHub; critical bugs reach the right people right away.

### Stream announcement

Covers the MVP requirement: one trigger, two reactions and one condition.

```text
[twitch.stream_online  broadcaster=<login>]
   |- discord.send_message  #streams  "{{ trigger.broadcaster_name }} is live: {{ trigger.title }} {{ trigger.url }}"
   '- [condition: {{ trigger.game_name }} == "Just Chatting"]
          yes -> spotify.create_playlist  "Stream {{ trigger.started_at }}"
          no  -> twitch.send_chat_message  "Have a good stream!"
```

### Simple workflows

```text
[discord.reaction_added  emoji=white_check_mark  #ideas]  ->  github.create_issue  title="{{ trigger.message_content }}"
[spotify.track_added_to_playlist  playlist=<id>]          ->  discord.send_message  "{{ trigger.added_by }} added {{ trigger.track_name }} by {{ trigger.artists }}"
```

---

## Subject requirements

With a team of four (M = 4):

| Requirement                              | Value                     | Met                           |
| ---------------------------------------- | ------------------------- | ----------------------------- |
| S ≥ 1 + M                                | S = 5                     | Yes                           |
| At least half of the services use OAuth2 | 5 / 5                     | Yes                           |
| A + R ≥ 2M + 2                           | 13 + 12 = 25 ≥ 10         | Yes                           |
| Each service has at least two components | 4 minimum                 | Yes                           |
| OIDC sign-in                             | Google, Twitch            | To implement with Better Auth |
| Services exposed and discoverable        | `GET /services`           | Yes                           |
| A workflow with at least four reactions  | [Bug triage](#bug-triage) | Yes                           |

> **Note:** components are counted on the least complete client. A component available on the web but not on mobile doesn't count.

---

## Risks

| Risk                                         | Impact                                 | Mitigation                                              | Proof of concept                                              |
| -------------------------------------------- | -------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------- |
| Spotify requires Premium and allows 5 users  | Demo limited to team accounts          | A Premium member owns the app; backup video recording   | OAuth flow, `GET /playlists/{id}/items` and `recently-played` |
| Gmail refresh tokens expire after 7 days     | Gmail hooks break during the demo      | Reconnect the day before; "Reconnect" shown in clients  | Measure the real refresh token lifetime                       |
| Discord bot shared across users' servers     | A user could target another's server   | Check `MANAGE_GUILD` when saving                        | Bot that reads a message and replies                          |
| GitHub and Twitch webhooks need a public URL | No webhooks locally                    | Polling for the MVP; relay or tunnel for the demo       | Verify the signature of a received webhook                    |
| Twitch requires hourly token validation      | App breaks Twitch's rules              | Scheduled validation task                               | Call `oauth2/validate`                                        |
| Third-party APIs change                      | A component breaks without our changes | Contract tests per service; API check date on this page | _to fill_                                                     |

---

## Sources

- [Discord Developer Documentation](https://discord.com/developers/docs): OAuth2, Gateway, intents.
- [GitHub REST API](https://docs.github.com/rest): issues, pull requests, webhooks, rate limits.
- [Gmail API](https://developers.google.com/gmail/api): `users.history`, `users.messages.send`, scopes.
- [Google OAuth app verification](https://support.google.com/cloud/answer/13463073): _Testing_ status.
- [Spotify February 2026 migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide).
- [Spotify developer access update](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security) (2026-02-06).
- [Twitch EventSub subscriptions](https://dev.twitch.tv/docs/eventsub/manage-subscriptions/).
- [Twitch authentication](https://dev.twitch.tv/docs/authentication): OIDC, token validation.
