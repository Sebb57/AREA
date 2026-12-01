# Additional Features

## Provisional Selection

The following features form a provisional shortlist for AREA. They are not all confirmed for the final delivery.

Our team consists of four members, so the final selection must represent at least **8 difficulty points**. The current shortlist contains nine features for a total of **15 points**.

The selection may be revised at the MVP milestone before being finalized.

| Feature | Description | Points |
| --- | --- | ---: |
| ENG-ADR | Architecture decision records | 1 |
| ENG-ADMIN | Administration area | 2 |
| ENG-EXT | Extensible connectors | 2 |
| ENG-RETRY | Retries and idempotency | 2 |
| SEC-CRYPTO | Encryption at rest | 2 |
| SEC-GDPR | Personal data compliance | 2 |
| SYS-HEALTH | Health checks | 1 |
| SYS-SECRETS | Secrets management | 1 |
| SYS-BACKUP | Backup and restore | 2 |
| **Total** | | **15** |

## Software Engineering

### ENG-ADR — Architecture Decision Records (1 point)

Document significant architectural decisions to explain why a solution was chosen and what trade-offs were accepted.

- Write at least three ADRs, including one about the workflow engine.
- Describe the context, alternatives, decision and consequences.
- Maintain the date and status of each decision.

### ENG-ADMIN — Administration Area (2 points)

Provide a dedicated administration interface to manage the application without directly accessing the database.

- Restrict access to administrators.
- Allow administrators to inspect and disable users and services.
- Allow workflow inspection without exposing third-party credentials.
- Audit administrative actions with the actor and timestamp.

### ENG-EXT — Extensible Connectors (2 points)

Design a modular connector architecture that allows new integrations without modifying the workflow engine.

- Define common interfaces for validation and execution.
- Register connectors and node types at application startup.
- Automatically expose new Actions and REActions through service discovery.
- Document the extension procedure in `HOWTOCONTRIBUTE.md`.

### ENG-RETRY — Retries and Idempotency (2 points)

Improve workflow reliability by handling temporary failures without duplicating side effects.

- Implement configurable automatic retries with increasing delays.
- Protect REActions against duplicate side effects.
- Store exhausted executions in a dead-letter store.
- Allow failed executions to be inspected and replayed.

## Security

### SEC-CRYPTO — Encryption at Rest (2 points)

Protect sensitive information, particularly delegated third-party credentials stored in the database.

- Encrypt third-party tokens using authenticated encryption.
- Store encryption keys outside the source code and database.
- Document key provisioning and rotation.
- Prevent credentials from appearing in logs and reject corrupted encrypted values.

### SEC-GDPR — Personal Data Compliance (2 points)

Give users control over their personal data and define how the application stores and retains it.

- Maintain an inventory of personal data.
- Allow users to export their data in a machine-readable format.
- Provide account deletion and delegated credential revocation.
- Define and enforce data retention policies.
- Document how account deletion affects backups.

## Systems

### SYS-HEALTH — Health Checks (1 point)

Provide visibility into the availability of the application and its dependencies.

- Expose a machine-readable HTTP health endpoint.
- Report the status of the database, authentication providers and hook infrastructure.
- Return a failing status when a required dependency is unavailable.
- Ensure health checks respond within one second without exposing sensitive information.

### SYS-SECRETS — Secrets Management (1 point)

Manage application secrets securely throughout development and deployment.

- Scan the repository and its history for exposed secrets.
- Provide a documented `.env.example` with harmless placeholders.
- Inject secrets at runtime instead of storing them in source code or Docker images.
- Ensure secrets are not exposed in application logs.

### SYS-BACKUP — Backup and Restore (2 points)

Ensure that application data can be recovered after a failure.

- Automate scheduled database backups.
- Store backups outside the database container.
- Provide a documented restoration command or script.
- Demonstrate successful recovery and define the maximum expected data loss.
- Ensure sensitive credentials remain protected in backups.

## Final Selection

The final selection will be based on available development time, learning objectives, implementation complexity and compatibility with the project architecture.

The team must retain at least **8 difficulty points** and satisfy all acceptance criteria for the selected features.

Feature assignments, implementation progress and deadlines will be tracked in [GitHub Projects](https://github.com/orgs/EpitechPGE3-2026/projects/719).