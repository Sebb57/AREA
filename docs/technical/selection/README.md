# Technology selection

The technologies we chose for AREA, and why. Each area has its own document with the candidates, the comparison, published benchmarks, code samples and the final choice:

| Document                        | Covers                                                   |
| ------------------------------- | -------------------------------------------------------- |
| [Back-end](./backend.md)        | The server framework                                     |
| [Persistence](./persistence.md) | The database                                             |
| [Front-end](./frontend.md)      | The web client, and the Android client that goes with it |

These documents were written by Sébastien Doussang.

**Contents:**

- [Summary of choices](#summary-of-choices)
- [Benchmarks we used](#benchmarks-we-used)
- [Sources we left out](#sources-we-left-out)

---

## Summary of choices

All four choices are final.

| Area        | Choice                | Runner-up        | Main reasons                                                                                   | Main cost                                             | Details                                           |
| ----------- | --------------------- | ---------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| Back-end    | NestJS 12, TypeScript | Fastify 5        | Modules shared by the whole team; OpenAPI and security features built in; Better Auth          | About a quarter slower than Fastify; more boilerplate | [Back-end decision](./backend.md#decision)        |
| Persistence | PostgreSQL 18         | MySQL 8.4        | Atomic `ON CONFLICT`; `SKIP LOCKED` queue; `jsonb`; row security                               | One more server to run                                | [Persistence decision](./persistence.md#decision) |
| Web         | React + Vite          | Vue 3            | Accessible component and flow-editor libraries; code and translations shared with React Native | Largest bundle of the five                            | [Front-end decision](./frontend.md#decision)      |
| Mobile      | React Native (Expo)   | Kotlin + Compose | Language, types and translations shared with the web client                                    | Larger and slower to start than Compose on Android    | [Front-end decision](./frontend.md#decision)      |

The whole TypeScript workspace uses **bun** as its only package manager (see [Tools](../tools.md#package-manager)).

---

## Benchmarks we used

| Benchmark                                                                                                         | What it measures                                                                      | Setup                                           | Date          | Used in                                          |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------- | ------------------------------------------------ |
| [The Benchmarker](https://github.com/the-benchmarker/web-frameworks)                                              | Requests per second and latency of web frameworks                                     | AMD Ryzen 7 5700U, Docker, three minimal routes | 2026-11-24    | [Back-end](./backend.md#performance)             |
| [Fastify benchmarks](https://fastify.dev/benchmarks/)                                                             | Requests per second of Node.js frameworks (run by Fastify)                            | One Node.js process, hardware not published     | 2026-11-14    | [Back-end](./backend.md#other-figures)           |
| [NestJS adapters](https://docs.nestjs.com/techniques/performance)                                                 | Requests per second of NestJS's HTTP adapters (run by NestJS)                         | `wrk`, 100 connections, Node.js 24              | NestJS 12.3   | [Back-end](./backend.md#other-figures)           |
| [Small Datum](https://smalldatum.blogspot.com/2026/03/cpu-efficiency-for-mariadb-mysql-and.html)                  | PostgreSQL and MySQL throughput with HammerDB `tproc-c`                               | AMD Ryzen 7 7735HS, 8 cores, 32 GB              | 2026-03-16    | [Persistence](./persistence.md#performance)      |
| [Graphile Worker](https://worker.graphile.org/docs/performance)                                                   | Jobs per second of a Node.js queue on PostgreSQL                                      | Intel i9-14900K, database and workers together  | Not published | [Persistence](./persistence.md#queue-throughput) |
| [js-framework-benchmark](https://krausest.github.io/js-framework-benchmark/2026/chrome158.html)                   | Rendering time, memory and size of web frameworks                                     | Chrome 158, MacBook Pro 14 (M4)                 | 2026          | [Front-end](./frontend.md#performance)           |
| [Software Mansion](https://swmansion.com/blog/we-built-the-same-app-in-kmp-and-react-native-here-s-what-we-found) | Size, start time and memory of the same app in Compose Multiplatform and React Native | Three Android phones, release builds            | July 2026     | [Front-end](./frontend.md#performance-1)         |

Most of these test small, synthetic workloads. They give an order between candidates, not what AREA will handle, so each document weighs performance last. Features and security come from the official documentation of each project, listed at the end of each document. Every source was checked on 2026-11-26.

---

## Sources we left out

| Source                                                                                                                                                                    | Why we didn't use it                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [TechEmpower Framework Benchmarks, Round 23](https://www.techempower.com/blog/2025/03/17/framework-benchmarks-round-23/)                                                  | Last round from March 2025, and the project was archived in March 2026. The Benchmarker has results from November 2026.                                      |
| [Sharkbench](https://sharkbench.dev/web)                                                                                                                                  | Its entries mix versions from different years (Fastify 4 on Node.js 16, FastAPI 0.108 on Python 3.8, Go 1.20), so its rows can't be compared.                |
| [EDB whitepaper: PostgreSQL vs MongoDB](https://www.itpro.com/data-insights/databases/358978/performance-benchmark-postgresql-mongodb)                                    | Behind a sign-up form, and published by a PostgreSQL vendor.                                                                                                 |
| [CEUR-WS 2025: PostgreSQL, MongoDB and MySQL for migrant data](https://ceur-ws.org/Vol-4077/paper1.pdf)                                                                   | Measured through a GraphQL layer (Hasura) on one small cloud instance, at 5 to 480 operations per second; its insert and select tables are almost identical. |
| [Postgres.ai: PostgreSQL queue benchmark](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/77)                                          | A test plan with expected values, not measured results.                                                                                                      |
| [rennanboni/benchmarks-nestjs-fastify](https://github.com/rennanboni/benchmarks-nestjs-fastify)                                                                           | Run in 2020 on Node.js 13, too old for NestJS 12 and Fastify 5.                                                                                              |
| [thoughtbot: native vs Flutter vs React Native](https://thoughtbot.com/blog/examining-performance-differences-between-native-flutter-and-react-native-mobile-development) | Written in 2018, on phones from 2015 and 2016.                                                                                                               |
| Blog comparisons (dev.to, Medium and similar)                                                                                                                             | Their figures contradict each other, and most don't show their method.                                                                                       |
