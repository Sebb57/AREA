# Front-end technology selection

We compared five frameworks for the AREA web builder, and three options for the Android app. We chose React with Vite for the web, and React Native with Expo for mobile.

> **Choice:** React with Vite for the web, React Native with Expo for mobile. **Runners-up:** Vue 3, and Kotlin with Jetpack Compose. See [Decision](#decision).

**Contents:**

- [Criteria](#criteria)
- [Web candidates](#web-candidates)
- [Web comparison](#web-comparison)
- [Mobile candidates](#mobile-candidates)
- [Mobile comparison](#mobile-comparison)
- [Trade-offs](#trade-offs)
- [Decision](#decision)
- [React and Expo in AREA](#react-and-expo-in-area)
- [Proofs of concept](#proofs-of-concept)
- [Sources](#sources)

---

## Criteria

From most to least important:

| Criterion        | Why it matters for AREA                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility    | Both clients must meet WCAG AA.                                                                                                     |
| Workflow builder | One trigger, at most one condition with two branches, any number of reactions, and `{{ node.key }}` references checked on save.     |
| Security         | Workflow content comes from users and third-party services, so it must never run as code in the page. Tokens must be stored safely. |
| Two languages    | Both clients work in at least two languages, on the whole main flow.                                                                |
| Shared code      | One team writes both clients: sharing language, types, validation and translations saves work and mistakes.                         |
| Android build    | Docker Compose produces an installable APK, and the user can set the server's address in the app.                                   |
| Community        | Libraries, help and examples are easier to find for widely used tools.                                                              |
| Performance      | The builder shows a few dozen nodes, and the mobile app lists and monitors workflows.                                               |

---

## Web candidates

| Candidate | Why we considered it                                  |
| --------- | ----------------------------------------------------- |
| React     | The most used of the five; same model as React Native |
| Vue 3     | Widely used; templates escaped by default             |
| Svelte 5  | Compiles components ahead of time; small bundles      |
| Solid     | Fine-grained updates with a syntax close to React     |
| Angular   | A complete framework that sanitizes values by default |

Vite has official templates for React, Vue, Svelte and Solid. Angular uses its own CLI.

---

## Web comparison

### Builder and accessibility

| Feature                          | React                                          | Vue 3       | Svelte 5    | Solid       | Angular     |
| -------------------------------- | ---------------------------------------------- | ----------- | ----------- | ----------- | ----------- |
| Flow editor maintained by xyflow | React Flow                                     | Vue Flow    | Svelte Flow | None        | None        |
| Accessible components we checked | React Aria (Adobe), Radix Primitives           | Not checked | Not checked | Not checked | Not checked |
| Translations shared with mobile  | Yes, `react-i18next` also runs in React Native | No          | No          | No          | No          |
| Official Vite template           | Yes                                            | Yes         | Yes         | Yes         | No          |

xyflow maintains React Flow, Svelte Flow and Vue Flow, all under the MIT license. In React Flow, nodes and edges can all be focused and moved with the keyboard, and interactive elements carry ARIA roles. React Aria provides more than 50 accessible components, and Radix Primitives follow the WAI-ARIA authoring practices. Vue, Svelte and Angular have accessible libraries too; we didn't evaluate them once React was ahead on sharing code with mobile.

No library makes an app WCAG AA by itself. Whatever we use, we test with axe-core, a keyboard and a screen reader. A list or step-by-step view is also easier to make accessible than a canvas, so the builder proof of concept tries both.

### Security

Each framework escapes text by default, and each has an escape hatch that renders raw HTML:

| Framework | Raw HTML                  | What its documentation says                                           |
| --------- | ------------------------- | --------------------------------------------------------------------- |
| React     | `dangerouslySetInnerHTML` | Untrusted HTML there is an XSS risk                                   |
| Vue 3     | `v-html`                  | Content is escaped by default; user-provided HTML is never fully safe |
| Svelte 5  | `{@html …}`               | Never render unsanitized content                                      |
| Solid     | `innerHTML`               | Not checked                                                           |
| Angular   | `[innerHTML]`             | All values are untrusted by default, and HTML and URLs are sanitized  |

Our rules, whatever the framework: workflow names, reaction parameters and data from services are always rendered as text, never as HTML, and session tokens stay out of `localStorage`, where any injected script could read them.

### Performance

[js-framework-benchmark](https://krausest.github.io/js-framework-benchmark/) runs the same table app in each framework, in Chrome 158 on a MacBook Pro 14 (M4, 48 GB of RAM). Averages from the 2026 results:

| Framework        | Create 1,000 rows | Create 10,000 rows | Memory, 1,000 rows | Size (brotli) | First paint |
| ---------------- | ----------------- | ------------------ | ------------------ | ------------- | ----------- |
| React 19.2       | 24.0 ms           | 342.3 ms           | 4.4 MB             | 51.4 kB       | 228.9 ms    |
| Vue 3.5          | 23.8 ms           | 242.1 ms           | 3.9 MB             | 23.3 kB       | 94.8 ms     |
| Svelte 5.42      | 21.7 ms           | 223.2 ms           | 2.9 MB             | 9.7 kB        | 61.8 ms     |
| Solid 1.9        | 21.2 ms           | 220.9 ms           | 2.7 MB             | 4.5 kB        | 47.5 ms     |
| Angular 22.2     | 33.3 ms           | 293.9 ms           | 4.5 MB             | 44.7 kB       | 159.4 ms    |
| Plain JavaScript | 20.2 ms           | 205.6 ms           | 1.9 MB             | 2.5 kB        | 49.5 ms     |

React has the largest bundle of the five, and is the slowest on large tables and on first paint. At 1,000 rows, every framework stays within a few milliseconds of plain JavaScript, and our builder shows a few dozen nodes, so only the bundle size and first paint matter for us. We accept them for the ecosystem and for sharing code with mobile.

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
| Cold start, Pixel 7              | 158 ms                | 410 ms       |
| Cold start, Motorola Edge 60     | 245 ms                | 527 ms       |
| Cold start, Huawei P40 Lite      | 221 ms                | 838 ms       |
| Average memory, Pixel 7          | 120.5 MB              | 232.2 MB     |
| Average memory, Motorola Edge 60 | 121.0 MB              | 219.2 MB     |
| Average memory, Huawei P40 Lite  | 59.7 MB               | 175.6 MB     |

On Android, Compose is clearly ahead on size, start time and memory; CPU use was inconclusive. On iOS, sizes and start times were close, and React Native used less memory. The authors conclude that neither framework is faster or lighter everywhere.

Compose Multiplatform is not exactly native Compose, the study covers three Android phones, and Software Mansion maintains widely used React Native libraries. We found no recent neutral figures for Flutter (see [sources we left out](./README.md#sources-we-left-out)).

### Building the APK

The APK must come out of Docker Compose, so the build can't depend on a cloud service.

| Candidate              | Build without a cloud service                                           | Needed in the Docker image               |
| ---------------------- | ----------------------------------------------------------------------- | ---------------------------------------- |
| React Native with Expo | `expo prebuild` generates the `android/` project, then Gradle builds it | Node.js, bun, a JDK, Android SDK and NDK |
| Kotlin + Compose       | Gradle                                                                  | A JDK, Android SDK                       |
| Flutter                | The Flutter CLI                                                         | Flutter SDK, Android SDK                 |

`eas build --local` also builds on our machine, but it needs an Expo login or an `EXPO_TOKEN`, so we don't use it. Expo supports bun as its package manager, but still needs Node.js for `bun create expo` and `bun expo prebuild`.

### Security

The React Native documentation warns that AsyncStorage is unencrypted and shouldn't hold tokens. `expo-secure-store` stores values encrypted with the Android Keystore.

Since Android 9, plain HTTP is blocked by default. An HTTPS server address works as is; an `http://` address, such as a server on the local network, needs cleartext traffic allowed in the app's configuration. This applies to all three candidates.

### Community

The 2026 Stack Overflow survey has no mobile frameworks list. React Native doesn't appear in it at all, and Flutter only appears among web frameworks, with 24 respondents, so we have no usable popularity figure for mobile.

---

## Trade-offs

### Web

| Option   | Strengths                                                                                       | Weaknesses                                                     |
| -------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| React    | Most used; React Aria, Radix and React Flow; translations and language shared with React Native | Largest bundle and slowest first paint of the five             |
| Vue 3    | Escaped templates; Vue Flow maintained by xyflow; less than half React's bundle                 | Nothing shared with a React Native app beyond TypeScript       |
| Svelte 5 | Most admired; small and fast; Svelte Flow maintained by xyflow                                  | Much smaller usage; nothing shared with mobile                 |
| Solid    | Smallest and fastest; syntax close to React                                                     | Smallest usage; no xyflow editor; nothing shared with mobile   |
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

React Flow gives us a builder canvas with keyboard and ARIA support, and React Aria and Radix give us accessible building blocks for the rest. The same language, component model and `react-i18next` translations work in React Native, so the two clients share most of their non-visual code. Values are escaped by default, and a lint rule forbids `dangerouslySetInnerHTML` in our code.

The cost is a larger bundle (51 kB against 23 kB for Vue) and a slower first paint. For an app people log into to edit workflows, we accept it.

Vue 3 was the runner-up: Vue Flow is maintained by xyflow too, templates are escaped by default and it is lighter, but nothing would be shared with a React Native app beyond TypeScript.

### Mobile: React Native with Expo

**We use React Native, with Expo.**

The app lists, toggles and monitors workflows, so sharing types, validation, translations and the API client with the web counts more than raw speed. Expo supports bun, our package manager, and gives us encrypted token storage with `expo-secure-store`.

The cost, in Software Mansion's test on Android: a download 8 times larger (15.8 MB against 2.0 MB), a cold start 2.6 times slower (410 ms against 158 ms on a Pixel 7) and about twice the memory of Compose. Building the APK in Docker without Expo's cloud service is not tested yet.

Kotlin with Jetpack Compose was the runner-up: the best Android figures, but a second language and nothing shared with the web client. Flutter would add Dart as a third language, with no recent neutral data to compensate.

---

## React and Expo in AREA

_(planned)_ The code below follows the official documentation of each library.

### Builder

```tsx
// web/src/builder/Builder.tsx
import { ReactFlow, Background, Controls } from '@xyflow/react';
import '@xyflow/react/style.css';

export function Builder({ nodes, edges, onNodesChange, onEdgesChange, onConnect }: BuilderProps) {
  return (
    <div style={{ height: 600 }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        fitView
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
```

### Rendering user content

Anything that comes from a user or a service is rendered as text. React escapes it, and the `react/no-danger` rule of `eslint-plugin-react` fails the lint if someone uses `dangerouslySetInnerHTML`:

```tsx
// Shown as text, even if the name contains <script>
<h2>{workflow.name}</h2>
```

```js
// eslint.config.js
import react from 'eslint-plugin-react';

export default [{ plugins: { react }, rules: { 'react/no-danger': 'error' } }];
```

### Shared translations

One package holds the translation files, and both clients load it the same way:

```ts
// packages/i18n/index.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import fr from './fr.json';

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes
});

export default i18n;
```

```tsx
const { t } = useTranslation();
return <h1>{t('workflows.title')}</h1>;
```

### Mobile session and server address

```ts
import * as SecureStore from 'expo-secure-store';

await SecureStore.setItemAsync('session', token);
const session = await SecureStore.getItemAsync('session');
```

To reach a server typed as `http://…` on the local network, the app allows cleartext traffic through `expo-build-properties`. It is a trade-off: an HTTPS address is still the safe default.

```json
{
  "expo": {
    "plugins": [["expo-build-properties", { "android": { "usesCleartextTraffic": true } }]]
  }
}
```

### APK in Docker

```dockerfile
# in an image with Node.js, bun, a JDK and the Android SDK
RUN bun install --frozen-lockfile
RUN bun expo prebuild --platform android --no-install
RUN cd android && ./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

---

## Proofs of concept

_(planned)_ Each one is small exploratory code that checks a point the choice relies on, before the MVP.

| Proof of concept    | What we check                                                          | Done when                                                                                     |
| ------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Accessible builder  | Whether a list view or a React Flow canvas reaches WCAG AA more easily | axe-core passes, and a keyboard and a screen reader complete the main flow on the one we keep |
| Shared translations | The web and mobile clients use the same i18next files                  | One string changed once shows up in both clients, in two languages                            |
| APK in Docker       | Docker Compose builds an installable APK without Expo's cloud service  | The APK installs on a phone and connects to a server address typed in the app                 |
| Token storage       | The session survives app restarts in `expo-secure-store`               | The user stays logged in after a restart, and nothing sensitive is in AsyncStorage            |

When one is done, link its code or merge request here with its result in one line.

---

## Sources

All sources were checked on 2026-11-26.

| Source                                                                                                                                                                                     | Used for                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| [js-framework-benchmark, Chrome 158 results](https://krausest.github.io/js-framework-benchmark/2026/chrome158.html)                                                                        | Web performance                       |
| [Software Mansion: KMP vs React Native](https://swmansion.com/blog/we-built-the-same-app-in-kmp-and-react-native-here-s-what-we-found)                                                     | Mobile performance                    |
| [React: Common components](https://react.dev/reference/react-dom/components/common)                                                                                                        | `dangerouslySetInnerHTML` warning     |
| [Vue: Security](https://vuejs.org/guide/best-practices/security.html)                                                                                                                      | Escaping, `v-html`                    |
| [Svelte: {@html}](https://svelte.dev/docs/svelte/@html)                                                                                                                                    | Raw HTML warning                      |
| [Angular: Security](https://angular.dev/best-practices/security)                                                                                                                           | Sanitization by default               |
| [React Aria](https://react-aria.adobe.com/)                                                                                                                                                | Accessible components                 |
| [Radix Primitives: Accessibility](https://www.radix-ui.com/primitives/docs/overview/accessibility)                                                                                         | Accessible components                 |
| [React Flow](https://reactflow.dev/learn), [accessibility](https://reactflow.dev/learn/advanced-use/accessibility), [Svelte Flow](https://svelteflow.dev), [Vue Flow](https://vueflow.dev) | Flow editors                          |
| [i18next for React](https://www.i18next.com/react)                                                                                                                                         | Translations shared with React Native |
| [Vite: Getting started](https://vite.dev/guide/)                                                                                                                                           | Official templates                    |
| [Stack Overflow Survey 2026: worked with](https://survey.stackoverflow.co/2026/technology/data/web-framework), [admired](https://survey.stackoverflow.co/2026/technology/data/da-webframe) | Community                             |
| [Expo: Local app development](https://docs.expo.dev/guides/local-app-development/), [local builds](https://docs.expo.dev/build-reference/local-builds/)                                    | Building the APK                      |
| [Expo: Using bun](https://docs.expo.dev/guides/using-bun/)                                                                                                                                 | bun with Expo                         |
| [Expo: SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/), [BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/)                                | Token storage, cleartext traffic      |
| [React Native: Security](https://reactnative.dev/docs/security)                                                                                                                            | AsyncStorage warning                  |
| [Android: Network security configuration](https://developer.android.com/privacy-and-security/security-config)                                                                              | Cleartext traffic                     |
