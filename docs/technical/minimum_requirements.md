# Minimum requirements

This page defines the proposed minimum for the final AREA delivery. The [MVP scope](./mvp.md) defines the first demonstrable release.

**Contents**

- [Required product baseline](#required-product-baseline)
- [Proposed catalogue selection](#proposed-catalogue-selection)
- [Acceptance evidence](#acceptance-evidence)

---

## Required product baseline

| Area | Minimum to deliver |
| --- | --- |
| Services | With four team members, ship five usable services, at least three requiring OAuth 2.0. Offer at least two components per service and ten Actions and REActions in total. Count what users can access on both clients. The current service selection is GitHub, Discord, Gmail, Spotify and Twitch. |
| Accounts and connections | Support account creation and confirmation, local username/password sign-in, and external OIDC sign-in. Users can authorize third-party services for unattended execution. |
| Workflows | Let users create, view, edit, activate, pause and delete workflows. Support one Action, ordered REActions and an optional terminal condition with two branches. Demonstrate a meaningful workflow with at least four reaction nodes. The model must support more than four. |
| Web and Android | Deliver the main flow on both clients in at least two languages. Support common web browsers and a configurable server address on Android. Meet the subject's WCAG AA requirement and commit the accessibility audit for both clients. |
| Deployment and API | Build and run the complete product reproducibly with Docker Compose. Provide a locally reachable server and web client, an installable Android app, a versioned service catalogue and a browsable, tested OpenAPI contract. |
| Documentation | Document setup, operation, the public API, extension steps, workflow failure semantics, persistence and architecture decisions. Keep the final planning artifacts, accessibility evidence and post-mortem in the repository. |

[Project subject](../project/area-project.pdf) · [Service catalogue](../project/service/service.md) · [Technology selection](./selection/README.md)

---

## Proposed catalogue selection

Keep five features from the provisional shortlist for a total of **8 difficulty points**, the threshold for four team members. Connector extensibility and credential protection support the core workflow, and the administration feature builds on the planned API. Confirm the selection at the MVP milestone, the last point when the subject allows changes. Full retry and replay, data export and deletion, dependency health checks, and automated backup and restore remain outside this proposed catalogue selection.

| Feature | Points | Minimum acceptance evidence |
| --- | ---: | --- |
| ENG-ADR — Architecture decision records | 1 | Commit three dated, significant ADRs, including one for the engine. Record the context, viable alternatives, decision, consequences and status. Link superseded records to their replacements and be ready to explain a rejected option during the defense. |
| ENG-ADMIN — Administration area | 2 | From the dedicated admin interface, inspect workflows and disable and restore users and services. Show access denied to a regular user, the effect on sessions and executions, and an audit record for each change. Keep credentials out of the inspection view. |
| ENG-EXT — Extensible connectors | 2 | Define a common validation and execution interface and register components at startup. Follow `HOWTOCONTRIBUTE.md` to add a node without changing the engine or discovery schema. Show it in service discovery, including the catalogue's `about.json` requirement, using the same registry. |
| SEC-CRYPTO — Encryption at rest | 2 | Identify the sensitive fields in a database dump and show that stored provider tokens are authenticated ciphertext. Keep keys outside the repository and database, document provisioning and rotation, demonstrate rejection of tampered ciphertext, and check a full run for leaked tokens. |
| SYS-SECRETS — Secrets management | 1 | Verify the repository and history with a secret scan and document revocation of any historical leaks. Start a fresh clone using the documented environment template. Show runtime injection and check that source, images and full-run logs contain no secrets. |
| **Total** | **8** | Every retained feature must meet the full criteria in the catalogue. |

[Provisional selection](../project/service/additional_feature.md) · [Additional features catalogue](../project/area-additional_features.pdf) · [Backend API plan](./architecture/Backend/backend_api.md)

---

## Acceptance evidence

Run the documented deployment from a fresh clone. On both clients, verify the available catalogue and complete the main flow from account creation to automatic workflow execution. Use provider-side results and the run history to verify the four-reaction demonstration. Record where to reproduce each selected catalogue feature and keep the OpenAPI contract checks, accessibility audit and architecture evidence with the delivery.
