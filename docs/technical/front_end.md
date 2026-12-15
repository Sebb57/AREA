# Front-end conventions

This page explains how to add and organize pages in the React web client. Follow these conventions when you extend `web/` so that navigation, shared page structure and CSS stay easy to understand.

**Contents:**

- [Where the front-end lives](#where-the-front-end-lives)
- [Add a page and its route](#add-a-page-and-its-route)
- [Share page structure with layouts](#share-page-structure-with-layouts)
- [Name CSS classes with BEM](#name-css-classes-with-bem)
- [Checklist](#checklist)

---

## Where the front-end lives

The web client is in `web/`. Pages live in `web/src/pages/`, reusable components in `web/src/components/`, and the route tree in `web/src/router.tsx`. `web/src/App.tsx` gives this route tree to React Router through `RouterProvider`.

Keep a page close to the components and CSS that belong only to it. For example, the dashboard page and its components are in `web/src/pages/dashboard/`.

---

## Add a page and its route

Every new page must be registered in `web/src/router.tsx`. Creating the component alone does not make it reachable in the application.

1. Create the page component under the relevant folder in `web/src/pages/`.
2. Import it in `web/src/router.tsx`.
3. Add its route to the appropriate branch of `createBrowserRouter`.
4. Open the URL in the browser and check the expected redirect and access rules.

For example, a page available to signed-in users under the dashboard would be a child of the `/dashboard` route:

```tsx
{
  path: "/dashboard",
  element: <DashboardLayout />,
  children: [
    { index: true, element: <DashboardPage /> },
    { path: "settings", element: <SettingsPage /> },
  ],
}
```

This makes the page available at `/dashboard/settings`. Put public pages under the appropriate public branch instead. Do not bypass an existing layout when the page needs the same authentication or chrome.

---

## Share page structure with layouts

When several pages contain the same elements, create a layout and render its children with React Router's `Outlet`. The layout owns the common structure; each child route only renders its page-specific content. This avoids copying navigation, session checks or page spacing into every page.

The current code has two examples:

| Layout | Shared elements | Child routes |
| ------ | --------------- | ------------ |
| `AuthLayout` | Top bar, theme switcher and unauthenticated-user redirect | `/signin`, `/signup` |
| `DashboardLayout` | Top bar, theme switcher, profile menu and signed-in-user check | `/dashboard` and its future children |

Use a layout when pages share a meaningful page-level structure or rule. Do not introduce one only to wrap a single page; keep that page direct until another page needs the same structure.

---

## Name CSS classes with BEM

Use BEM names in front-end CSS so that a class clearly states which component it belongs to. A block is a standalone component, an element is a part of that block, and a modifier is a variant or state.

| Part | Pattern | Example |
| ---- | ------- | ------- |
| Block | `.block` | `.profile-menu` |
| Element | `.block__element` | `.profile-menu__button` |
| Modifier | `.block--modifier` | `.button--secondary` |

Keep the block name tied to the component that owns it. For example, the profile menu uses `profile-menu`, `profile-menu__panel` and `profile-menu__logout`; the generic button uses `button` and `button--secondary`. Do not use vague global names such as `.title` or `.container` for component-specific styles.

Place a component's styles next to its component when possible, import the stylesheet from that component, and use the same BEM block in the JSX and CSS. This makes the component's structure and styling readable without searching through unrelated files.

---

## Checklist

- [ ] The page is in the relevant `web/src/pages/` folder.
- [ ] The page is imported and registered in `web/src/router.tsx`.
- [ ] The route is a child of the layout that provides its shared structure and access rule.
- [ ] Similar pages use a layout and `Outlet` instead of duplicating their common elements.
- [ ] Component CSS uses BEM block, element and modifier names.
- [ ] The new route has been opened in a browser and its redirects work as expected.
