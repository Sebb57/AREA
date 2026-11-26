# Front-end technology selection

This document compares the technologies we considered for the AREA clients, the web builder and the Android app, and explains why we chose React with Vite and React Native with Expo. It is one of the three technology selection documents of the Plan milestone, with [back-end](./backend.md) and [persistence](./persistence.md).

It relies on public sources: the official documentation of each project, and a published comparison for mobile performance. How we read them is described once in the [summary](./README.md#reading-the-sources).

> **Choice:** React with Vite for the web, React Native with Expo for mobile. **Runners-up:** Vue 3, and Kotlin with Jetpack Compose. See [Decision](#decision).

**Contents:**

- [Criteria](#criteria)
- [Web candidates](#web-candidates)
- [Web comparison](#web-comparison)
- [Mobile candidates](#mobile-candidates)
- [Mobile comparison](#mobile-comparison)
- [Trade-offs](#trade-offs)
- [Decision](#decision)
- [Practical evidence](#practical-evidence)
- [Sources](#sources)

---

## Criteria

From the [subject requirements](./README.md#what-the-subject-asks-for), these are the ones that weigh on the clients, from most to least important:

| Criterion        | Why it matters for AREA                                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility    | Both clients must meet WCAG AA, with a committed audit report.                                                                           |
| Workflow builder | One trigger, at most one unnested condition with two branches, any number of reactions, and `{{ node.key }}` references checked on save. |
| Security         | Workflow content comes from users and third-party services, so it must never run as code in the page. Tokens must be stored safely.      |
| Two languages    | Both clients work in at least two languages, on the whole main flow.                                                                     |
| Shared code      | One team writes both clients: sharing language, types, validation and translations saves work and mistakes.                              |
| Android build    | Docker Compose produces an installable APK, and the user can set the server's address in the app.                                        |
| Community        | Libraries, help and examples are easier to find for widely used tools.                                                                   |
| Performance      | Lowest weight: the builder shows a few dozen nodes, and the mobile app lists and monitors workflows.                                     |

---

## Web candidates

| Candidate | Why we considered it                                                     |
| --------- | ------------------------------------------------------------------------ |
| React     | The most used of the five; same language and model as React Native       |
| Vue 3     | Widely used; templates escaped by default                                |
| Svelte 5  | Compiles components ahead of time; the highest admired score of the five |
| Solid     | Fine-grained updates with a syntax close to React                        |
| Angular   | A complete framework that sanitizes values by default                    |

Vite's official templates cover React, Vue, Svelte and Solid. Angular uses its own CLI instead.

---

## Web comparison

### Builder and accessibility

| Feature                          | React                                          | Vue 3       | Svelte 5    | Solid       | Angular     |
| -------------------------------- | ---------------------------------------------- | ----------- | ----------- | ----------- | ----------- |
| Flow editor maintained by xyflow | React Flow                                     | Vue Flow    | Svelte Flow | None        | None        |
| Accessible components we checked | React Aria (Adobe), Radix Primitives           | Not checked | Not checked | Not checked | Not checked |
| Translations shared with mobile  | Yes, `react-i18next` also runs in React Native | No          | No          | No          | No          |
| Official Vite template           | Yes                                            | Yes         | Yes         | Yes         | No          |

- **Translations.** `react-i18next` covers "React Native and Expo" with "the same hooks and components", so both clients can share one set of translation files. The other frameworks have no React Native app to share them with.
- **Flow editors.** xyflow maintains React Flow, Svelte Flow and Vue Flow, all MIT-licensed. In React Flow, "all nodes and edges are keyboard-focusable and operable", and it "uses semantic ARIA roles for interactive elements".
- **Accessible components.** React Aria offers "over 50 components with built-in behavior, adaptive interactions, top-tier accessibility, and internationalization". Radix Primitives "follow the WAI-ARIA authoring practices guidelines". Vue, Svelte and Angular have accessible component libraries of their own, which we didn't evaluate once React was ahead on sharing code with mobile.
- **Limits.** No library makes an app WCAG AA by itself. Whatever we use, we test with axe-core, a keyboard and a screen reader. A list or step-by-step view is also easier to make accessible than a canvas, which is why the builder POC tries both.

### Security

Each framework escapes text by default, and each has an escape hatch that renders raw HTML:

| Framework | Raw HTML                  | What its documentation says                                                       |
| --------- | ------------------------- | --------------------------------------------------------------------------------- |
| React     | `dangerouslySetInnerHTML` | "If the HTML inside isn't trusted […] you risk introducing an XSS vulnerability"  |
| Vue 3     | `v-html`                  | "content is automatically escaped"; user HTML "can never be considered 100% safe" |
| Svelte 5  | `{@html …}`               | "Never render unsanitized content"                                                |
| Solid     | `innerHTML`               | Not checked                                                                       |
| Angular   | `[innerHTML]`             | "Angular treats all values as untrusted by default" and sanitizes HTML and URLs   |

Our rules, whichever framework: workflow names, reaction parameters and data from services are always rendered as text, never as HTML, and session tokens stay out of `localStorage`, where any injected script could read them.

### Performance

We don't compare rendering speed or bundle size. The usual reference, js-framework-benchmark, measures tables of thousands of rows, while our builder shows a few dozen nodes (see [sources we left out](./README.md#sources-we-left-out)). React was chosen for its ecosystem, not its speed.

### Community

Stack Overflow Developer Survey 2026, web frameworks, all respondents (10,281 answers to this question):

| Framework | Worked with | Admired |
| --------- | ----------- | ------- |
| React     | 41.5%       | 46.7%   |
| Vue.js    | 17.2%       | 47.2%   |
| Angular   | 16.0%       | 42.1%   |
| Svelte    | 7.8%        | 59.4%   |
| SolidJS   | 1.5%        | 55.5%   |

"Admired" is the share of people who used it and want to keep using it.

---

## Mobile candidates

| Candidate                | Why we considered it                                       |
| ------------------------ | ---------------------------------------------------------- |
| React Native with Expo   | TypeScript and React, with code shared with the web client |
| Kotlin + Jetpack Compose | Android's native toolkit                                   |
| Flutter                  | One codebase for Android and iOS, in Dart                  |

---

## Mobile comparison

### Performance

Software Mansion built the same app with Compose Multiplatform 1.10.0 (Kotlin 2.3.0) and React Native 0.81.5 (Expo 54.0.33), and measured release builds (July 2026). Android figures, arm64:

| Measure                          | Compose Multiplatform | React Native |
| -------------------------------- | --------------------- | ------------ |
| Download size                    | 2.0 MB                | 15.8 MB      |
| Installed size                   | 3.9 MB                | 33.8 MB      |
| Cold start (TTID), Pixel 7       | 158 ms                | 410 ms       |
| Cold start, Motorola Edge 60     | 245 ms                | 527 ms       |
| Cold start, Huawei P40 Lite      | 221 ms                | 838 ms       |
| Average memory (PSS), Pixel 7    | 120.5 MB              | 232.2 MB     |
| Average memory, Motorola Edge 60 | 121.0 MB              | 219.2 MB     |
| Average memory, Huawei P40 Lite  | 59.7 MB               | 175.6 MB     |

- **Reading.** On Android, Compose is clearly ahead on size, start time and memory, and CPU use was inconclusive. On iOS, sizes and start times were close, and React Native used less memory. The authors conclude that "neither framework is universally faster or lighter".
- **Limits.** Compose Multiplatform is not exactly native Compose. The study covers three Android phones, and Software Mansion maintains widely used React Native libraries. We found no recent neutral figure for Flutter (see [sources we left out](./README.md#sources-we-left-out)).

### Building the APK

The APK must come out of Docker Compose, so the build can't depend on a cloud service.

| Candidate              | Build without a cloud service                                               | Needed in the Docker image               |
| ---------------------- | --------------------------------------------------------------------------- | ---------------------------------------- |
| React Native with Expo | `npx expo prebuild` generates the `android/` project, then Gradle builds it | Node.js, bun, a JDK, Android SDK and NDK |
| Kotlin + Compose       | Gradle                                                                      | A JDK, Android SDK                       |
| Flutter                | The Flutter CLI                                                             | Flutter SDK, Android SDK                 |

- `eas build --local` runs Expo's build steps on our machine, but it requires an Expo login or an `EXPO_TOKEN`, so we don't use it in the delivered stack.
- Expo supports bun as its package manager, but "Node.js (LTS) is still required" for `bun create expo` and `bun expo prebuild`. Dependencies whose install scripts must run are listed in `trustedDependencies`.

### Security

- **Token storage.** The React Native documentation calls AsyncStorage "an asynchronous, unencrypted, key-value store" and lists token storage among what not to put there. With `expo-secure-store`, "on Android, values are stored in SharedPreferences, encrypted with Android's Keystore system".
- **Server address.** "Starting with Android 9 (API level 28), cleartext support is disabled by default". An HTTPS address works as is; an `http://` address, such as a local server, needs an explicit network security configuration. This applies to all three candidates.

### Community

The 2026 Stack Overflow survey has no mobile frameworks list. React Native doesn't appear in it at all, and Flutter only appears among web frameworks, with 24 respondents. So we have no usable popularity figure for mobile.

---

## Trade-offs

### Web

| Option   | Strengths                                                                                       | Weaknesses                                                     |
| -------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| React    | Most used; React Aria, Radix and React Flow; translations and language shared with React Native | No measured advantage on size or speed                         |
| Vue 3    | Escaped templates; Vue Flow maintained by xyflow                                                | Nothing shared with a React Native app beyond TypeScript       |
| Svelte 5 | Highest admired score; Svelte Flow maintained by xyflow                                         | Much smaller usage; nothing shared with mobile                 |
| Solid    | Syntax close to React                                                                           | Smallest usage; no xyflow editor; nothing shared with mobile   |
| Angular  | Sanitizes values by default; complete framework                                                 | No Vite template; no xyflow editor; nothing shared with mobile |

### Mobile

| Option                 | Strengths                                                        | Weaknesses                                                            |
| ---------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| React Native with Expo | Language, types, validation and translations shared with the web | Larger, slower to start and heavier in memory than Compose on Android |
| Kotlin + Compose       | Smallest, fastest to start and lightest on Android               | Second language; nothing shared with the web client                   |
| Flutter                | One codebase for Android and iOS                                 | Dart is a third language; no recent neutral data                      |

---

## Decision

### Web: React with Vite

**We use React, built with Vite.**

- **Builder:** React Flow is xyflow's original editor, with documented keyboard and ARIA support.
- **Accessibility:** React Aria and Radix give us accessible building blocks to start from.
- **Shared with mobile:** the same language, component model and `react-i18next` translations work in React Native.
- **Security:** values are escaped by default, and we forbid `dangerouslySetInnerHTML` in our code.
- **Cost:** we didn't compare size or speed. React was chosen for its ecosystem and for sharing with mobile.

Vue 3 was the runner-up: Vue Flow is now maintained by xyflow too, and templates are escaped by default, but nothing would be shared with a React Native app beyond TypeScript.

### Mobile: React Native with Expo

**We use React Native, with Expo.**

- **Shared code:** the app lists, toggles and monitors workflows, so sharing types, validation, translations and the API client with the web weighs more than raw figures.
- **Tooling:** Expo supports bun, our package manager, and documents secure token storage with `expo-secure-store`.
- **Cost:** on Android, a larger download (15.8 MB against 2.0 MB), a slower cold start (410 ms against 158 ms on a Pixel 7) and about twice the memory of Compose in Software Mansion's test.
- **Risk:** building the APK in Docker without Expo's cloud service is not tested yet.

Kotlin with Jetpack Compose was the runner-up: the best Android figures, but a second language and nothing shared with the web client. Flutter would add Dart as a third language, with no recent neutral data to compensate.

---

## Practical evidence

The comparison above rests on documentation and one published study. The subject also asks for practical evidence, so each point we rely on is checked with a small proof of concept (POC) before the MVP. _(planned)_

| POC                 | Question it answers                                                                | Done when                                                                                     | Owner     | Status  |
| ------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------- | ------- |
| Accessible builder  | Does a list view or a React Flow canvas reach WCAG AA more easily?                 | axe-core passes, and a keyboard and a screen reader complete the main flow on the one we keep | _to fill_ | Planned |
| Shared translations | Can the web and mobile clients use the same i18next files?                         | One string changed once shows up in both clients, in two languages                            | _to fill_ | Planned |
| APK in Docker       | Can Docker Compose build an installable APK without Expo's cloud service?          | The APK installs on a phone and connects to a server address typed in the app                 | _to fill_ | Planned |
| Token storage       | Does the session survive app restarts in `expo-secure-store`, out of AsyncStorage? | The user stays logged in after a restart, and nothing sensitive is in AsyncStorage            | _to fill_ | Planned |

When a POC is done, link its code or merge request here and write its result in one line.

---

## Sources

All sources were checked on 2026-11-26.

| Source                                                                                                                                                                                     | Used for                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| [React: Common components](https://react.dev/reference/react-dom/components/common)                                                                                                        | `dangerouslySetInnerHTML` warning     |
| [Vue: Security](https://vuejs.org/guide/best-practices/security.html)                                                                                                                      | Escaping, `v-html`                    |
| [Svelte: {@html}](https://svelte.dev/docs/svelte/@html)                                                                                                                                    | Raw HTML warning                      |
| [Angular: Security](https://angular.dev/best-practices/security)                                                                                                                           | Sanitization by default               |
| [React Aria](https://react-aria.adobe.com/)                                                                                                                                                | Accessible components                 |
| [Radix Primitives: Accessibility](https://www.radix-ui.com/primitives/docs/overview/accessibility)                                                                                         | Accessible components                 |
| [React Flow](https://reactflow.dev), [accessibility](https://reactflow.dev/learn/advanced-use/accessibility), [Svelte Flow](https://svelteflow.dev), [Vue Flow](https://vueflow.dev)       | Flow editors                          |
| [i18next for React](https://www.i18next.com/react)                                                                                                                                         | Translations shared with React Native |
| [Vite: Getting started](https://vite.dev/guide/)                                                                                                                                           | Official templates                    |
| [Stack Overflow Survey 2026: worked with](https://survey.stackoverflow.co/2026/technology/data/web-framework), [admired](https://survey.stackoverflow.co/2026/technology/data/da-webframe) | Community                             |
| [Software Mansion: KMP vs React Native](https://swmansion.com/blog/we-built-the-same-app-in-kmp-and-react-native-here-s-what-we-found)                                                     | Mobile performance                    |
| [Expo: Local app development](https://docs.expo.dev/guides/local-app-development/), [local builds](https://docs.expo.dev/build-reference/local-builds/)                                    | Building the APK                      |
| [Expo: Using bun](https://docs.expo.dev/guides/using-bun/)                                                                                                                                 | bun with Expo                         |
| [Expo: SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)                                                                                                                | Token storage                         |
| [React Native: Security](https://reactnative.dev/docs/security)                                                                                                                            | AsyncStorage warning                  |
| [Android: Network security configuration](https://developer.android.com/privacy-and-security/security-config)                                                                              | Cleartext traffic                     |
