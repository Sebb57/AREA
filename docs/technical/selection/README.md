# Technology selection

This folder holds the three technology selection documents of the Plan milestone. Each one considers several technologies, evaluates them against criteria (security included), documents the comparison, and ends with a justified choice:

| Document                        | Covers                                                   |
| ------------------------------- | -------------------------------------------------------- |
| [Back-end](./backend.md)        | The server framework                                     |
| [Persistence](./persistence.md) | The database                                             |
| [Front-end](./frontend.md)      | The web client, and the Android client that goes with it |

This page is their summary: the choices, the requirements they answer, how we read our sources, and the practical evidence still to produce.

**Contents:**

- [Summary of choices](#summary-of-choices)
- [What the subject asks for](#what-the-subject-asks-for)
- [Reading the sources](#reading-the-sources)
- [Practical evidence](#practical-evidence)
- [Sources we left out](#sources-we-left-out)

---

## Summary of choices

All four choices are final. Each document explains the alternatives and why we picked this one.

| Area        | Choice                | Runner-up        | Main reasons                                                                                   | Main cost                                                      | Details                                           |
| ----------- | --------------------- | ---------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------- |
| Back-end    | NestJS 12, TypeScript | Fastify 5        | Modules shared by the whole team; OpenAPI and security features built in                       | More verbose; Better Auth only through a community integration | [Back-end decision](./backend.md#decision)        |
| Persistence | PostgreSQL 18         | MySQL 8.4        | Atomic `ON CONFLICT`; `SKIP LOCKED` queue; `jsonb`; row security                               | One more server to run                                         | [Persistence decision](./persistence.md#decision) |
| Web         | React + Vite          | Vue 3            | Accessible component and flow-editor libraries; code and translations shared with React Native | No measured advantage on size or speed                         | [Front-end decision](./frontend.md#decision)      |
| Mobile      | React Native (Expo)   | Kotlin + Compose | Language, types and translations shared with the web client                                    | Larger and slower to start than Compose on Android             | [Front-end decision](./frontend.md#decision)      |

The whole TypeScript workspace uses **bun** as its only package manager (see [Tools](../tools.md#package-manager)).

---

## What the subject asks for

We compared the candidates with these requirements of the [subject](../../project/area-project.pdf) in mind. Each document lists the ones that concern it:

- An OpenAPI description that can be browsed, with a test that fails when it no longer matches the server.
- Hooks that run unattended and never process the same event twice.
- Workflows with one trigger, at most one unnested condition with two branches, and any number of reactions. `{{ node.key }}` references are checked on save and never evaluate code.
- Delegated OAuth2 credentials stored safely, local login and OIDC login.
- A web builder, and an Android client that monitors workflows and lets the user set the server address. Both WCAG AA and in two languages.
- Everything built with Docker Compose, including an installable Android app.
- No full-stack framework as the main architecture, as the subject strongly discourages it.

---

## Reading the sources

- **Features and security** come from each project's official documentation: what a tool does, as its authors document it. Quotes are short and copied from the source.
- **Benchmarks** are used only when they publish their versions and setup. Benchmarks run by a project about itself are labelled as such. A test on an almost empty route shows an order between candidates, not what our server will handle.
- **Performance has the lowest weight.** AREA serves a few users and waits on rate-limited third-party APIs, so none of the candidates comes close to its limits.
- **Popularity** comes from the [Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/) (30,903 responses), using its figures for all respondents. It measures use and satisfaction, not quality.
- **Every source was checked on 2026-11-26**, and versions are the ones the sources give. Each document lists its sources at the end.

---

## Practical evidence

The subject asks that each choice be "supported with practical evidence, such as exploratory code", and expects every member to take part in exploration. Each document ends with the proofs of concept (POCs) that check what it relies on. _(planned)_

| POC                   | Document                                           | Owner     | Status  |
| --------------------- | -------------------------------------------------- | --------- | ------- |
| Contract test         | [Back-end](./backend.md#practical-evidence)        | _to fill_ | Planned |
| Better Auth in NestJS | [Back-end](./backend.md#practical-evidence)        | _to fill_ | Planned |
| Service connection    | [Back-end](./backend.md#practical-evidence)        | _to fill_ | Planned |
| Hook deduplication    | [Persistence](./persistence.md#practical-evidence) | _to fill_ | Planned |
| Job claims            | [Persistence](./persistence.md#practical-evidence) | _to fill_ | Planned |
| Accessible builder    | [Front-end](./frontend.md#practical-evidence)      | _to fill_ | Planned |
| Shared translations   | [Front-end](./frontend.md#practical-evidence)      | _to fill_ | Planned |
| APK in Docker         | [Front-end](./frontend.md#practical-evidence)      | _to fill_ | Planned |
| Token storage         | [Front-end](./frontend.md#practical-evidence)      | _to fill_ | Planned |

Each POC needs an owner, and its result goes in its document. Several of them are also good candidates for the architectural question each member must investigate.

---

## Sources we left out

We looked at these sources and decided not to rely on them:

| Source                                                                                                                                                                    | Why we didn't use it                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [TechEmpower Framework Benchmarks, Round 23](https://www.techempower.com/blog/2025/03/17/framework-benchmarks-round-23/)                                                  | Published on 2025-03-17; the project was archived on 2026-03-24. Its figures are only shown in an interactive page we couldn't quote from.                   |
| [js-framework-benchmark](https://krausest.github.io/js-framework-benchmark/)                                                                                              | Same problem with its interactive results, and it measures tables of thousands of rows, while our builder shows a few dozen nodes.                           |
| [EDB whitepaper: PostgreSQL vs MongoDB](https://www.itpro.com/data-insights/databases/358978/performance-benchmark-postgresql-mongodb)                                    | Behind a sign-up form, and published by a PostgreSQL vendor.                                                                                                 |
| [CEUR-WS 2025: PostgreSQL, MongoDB and MySQL for migrant data](https://ceur-ws.org/Vol-4077/paper1.pdf)                                                                   | Measured through a GraphQL layer (Hasura) on one small cloud instance, at 5 to 480 operations per second; its insert and select tables are almost identical. |
| [Postgres.ai: PostgreSQL queue benchmark](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/77)                                          | A test plan with expected values, not measured results.                                                                                                      |
| [rennanboni/benchmarks-nestjs-fastify](https://github.com/rennanboni/benchmarks-nestjs-fastify)                                                                           | Run in 2020 on Node.js 13, too old for NestJS 12 and Fastify 5.                                                                                              |
| [thoughtbot: native vs Flutter vs React Native](https://thoughtbot.com/blog/examining-performance-differences-between-native-flutter-and-react-native-mobile-development) | Written in 2018, on phones from 2015 and 2016.                                                                                                               |
| Software Mansion: Flutter vs React Native                                                                                                                                 | The article is no longer online.                                                                                                                             |
| Blog comparisons (dev.to, Medium and similar)                                                                                                                             | Their figures contradict each other, and most don't show their method.                                                                                       |
