# MVP scope

The MVP will let a user on the web manage a workflow from creation to deletion and see it execute automatically against two supported services, **GitHub and Discord**. This page describes the scope at delivery _(planned)_.

**Contents**

- [Available features](#available-features)
- [Supported service components](#supported-service-components)
- [Acceptance demo](#acceptance-demo)
- [Milestone evidence](#milestone-evidence)

---

## Available features

| Feature | What the user can do |
| --- | --- |
| Account | Register, confirm the account, sign in with a username and password, and sign out. |
| Service connections | Connect, disconnect and reauthorize GitHub and Discord. Select a repository and a Discord server and channel the connected account can use. |
| Workflow management | Create a workflow from the service catalogue, save it disabled, list it, open it, edit its name or configuration, enable it, pause it, resume it and delete it from the web dashboard. |
| Workflow configuration | Choose one trigger and one or more ordered reactions. Add an optional final condition with true and false branches. Use outputs such as the issue number, title and URL in later nodes. Show an actionable error for invalid parameters or unavailable connections. |
| Automatic execution | Process new matching events while the workflow is active. Run the configured reactions in order and only on the chosen condition branch. Avoid duplicate runs for the same event. A paused or deleted workflow stops accepting new runs. |
| Run history | View recent runs, their status, the selected branch and the outcome of each attempted reaction. Show where a run failed and why activation is blocked when a required connection is unavailable. |

The complete workflow demo is delivered on the web. Android feature parity and the other three services are final-delivery targets. [Backend API plan](./architecture/Backend/backend_api.md) · [Final delivery baseline](./minimum_requirements.md)

---

## Supported service components

| Service | Action | REActions |
| --- | --- | --- |
| GitHub | `github.issue_opened` detects a newly opened issue in a selected repository. | `github.add_label` adds a label to the issue. |
| Discord | `discord.message_posted` detects a new message in a selected channel. | `discord.send_message` posts a message to the selected channel through the Discord bot. |

GitHub detects issues by polling. Discord receives message events through the bot's Gateway connection. The backend exposes the supported components and their parameters to the web editor through service discovery. [Service catalogue](../project/service/service.md) · [Backend provider integration plan](./architecture/Backend/backend_api.md#provider-api-calls)

---

## Acceptance demo

1. Register and confirm an AREA account, sign in, and connect GitHub and Discord using a test repository and channel.
2. Create and save a workflow that triggers on a new GitHub issue. Add a condition that checks for the `critical` label. On the true branch, add the `triage` label in GitHub and send a Discord message containing the issue title and URL. Leave the false branch empty.
3. Enable the workflow and open a new issue with the `critical` label. Check that the run history shows one successful run with two successful reactions, and verify both effects directly in GitHub and Discord.
4. Open an issue without the `critical` label. Check that the run follows the false branch and performs neither reaction. Reprocessing an already detected event must leave the run count and provider effects unchanged.
5. Edit the workflow and save it. Pause it and verify that an issue opened during the pause creates no run. Resume it and verify that a new matching issue runs with the updated configuration. Delete it and verify that it disappears from the workflow list and stops processing new events.

---

## Milestone evidence

- Deploy the MVP reproducibly and document the deployment, provider setup and demo entry points.
- Serve the OpenAPI description for the MVP endpoints, including their error responses. Cover key behavior with tests and run lint, tests and build on every contribution.
- Document the core architecture, update the plan, explain significant changes and record each member's contribution.
- Show progress on at least one third of the selected catalogue points. With the proposed eight-point selection, show observable progress on features worth at least three points. Use connector registration and discovery (ENG-EXT, 2 points) and runtime configuration and secret handling (SYS-SECRETS, 1 point) as the initial evidence.

[MVP requirements in the project subject](../project/area-project.pdf) · [Proposed catalogue selection](./minimum_requirements.md#proposed-catalogue-selection)
