# AREA

## Project Architecture

The project follows a simple monorepo architecture with a clear separation between the backend and the frontend.

The backend centralizes business logic, authentication, service integrations, workflow execution, and data persistence. The web and mobile applications focus on user interaction and communicate with the backend through its API.

Shared resources, such as API contracts and translations, are centralized to avoid code duplication and ensure consistency across both clients.

This architecture was chosen to improve maintainability, facilitate collaboration between team members, and allow each component to evolve independently without introducing unnecessary complexity.

```text
AREA/
├── backend/
│   ├── src/
│   │   ├── auth/
│   │   ├── connections/
│   │   ├── connectors/
│   │   ├── workflows/
│   │   ├── engine/
│   │   ├── database/
│   │   └── config/
│   └── tests/
│
├── frontend/
│   ├── web/
│   │   ├── src/
│   │   │   ├── pages/
│   │   │   ├── components/
│   │   │   ├── builder/
│   │   │   └── api/
│   │   └── tests/
│   └── mobile/
│       ├── src/
│       │   ├── screens/
│       │   ├── components/
│       │   └── api/
│       └── tests/
│
├── shared/
│   ├── contracts/
│   └── i18n/
│
├── docs/
│   ├── methodology/
│   ├── project/
│   ├── technical/
│   └── user/
│
└── .github/
    └── workflows/
```
