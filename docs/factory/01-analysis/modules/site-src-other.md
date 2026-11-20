# Module Dossier: `site-src-other`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-src-other`

## Purpose

Contains the top-level entry point (`index.tsx`, `App.tsx`), React Router route tree (`router.tsx`), global Tailwind CSS v4 stylesheet and theme token variables (`index.css`), Web Push Service Worker (`serviceWorker.ts`), TypeScript ambient declarations (`@types/*`), Vitest module mocks (`__mocks__/*`), and vendored `@shadcn/react` message-scroller/use-render primitives (`site/src/vendor/*`) [E: site/src/index.tsx:1-28 · registerStaleChunkReload; site/src/App.tsx:30-78 · App; site/src/router.tsx:573-971 · router; site/src/serviceWorker.ts:15-134 · handlePushSubscriptionChange].

## Public interface

- **Application Shell (`site/src/App.tsx`, `site/src/index.tsx`)**:
  - `AppProviders`: wraps children in `QueryClientProvider`, `DiffsWorkerPoolProvider`, `AuthProvider`, `ThemeProvider`, `TooltipProvider`, `<Toaster />`, and conditional `<ReactQueryDevtools />` toggled via `window.toggleDevtools()` [E: site/src/App.tsx:30-66 · AppProviders].
  - `App`: wraps `<RouterProvider router={router} />` inside `<StrictMode><AppProviders>` [E: site/src/App.tsx:68-78 · App].
- **Router (`site/src/router.tsx`)**:
  - `router`: `createBrowserRouter` instance defining public auth routes (`/login`, `/login/device`, `/setup`, `/reset-password`), authenticated `RequireAuth` + `DashboardLayout` routes, standalone full-screen routes (`/agents`, `/cli-auth`, `/coder-cup`, `/icons`, `/.../terminal`, template editor), and `/agents/:agentId/embed` [E: site/src/router.tsx:573-971 · router].
- **Ambient Types & Test Mocks (`site/src/@types/*`, `site/src/__mocks__/*`)**:
  - `@emoji-mart/react`, `@fontsource/*`, `@fontsource-variable/*`, `lucide-react` (re-exporting `lucide-react.suffixed`), `Window.toggleDevtools`, `React.CSSProperties` custom properties (`--${string}`), and `@storybook/react-vite` `Parameters` augmentation [E: site/src/@types/emoji-mart.d.ts:1-47 · EmojiMartProps; site/src/@types/storybook.d.ts:14-31 · Parameters; site/src/@types/react.d.ts:1-5 · CSSProperties].
  - Vitest mocks for `js-untar` (`vi.fn()`) and `monaco-editor` (`editor.defineTheme`, `editor.create`) [E: site/src/__mocks__/js-untar.ts:1 · default; site/src/__mocks__/monaco-editor.ts:1-20 · editor].
- **Vendored Primitives (`site/src/vendor/*`)**:
  - STRUCTURED vendored `@shadcn/react` 0.3.0 (MIT) `message-scroller` and `use-render` modules [E: site/src/vendor/LICENSE:1-21 · LICENSE; site/src/vendor/message-scroller/index.ts:1-36 · index].

## Internal structure and key flows

1. **Bootstrap & Service Worker Registration (`index.tsx`, `App.tsx`)**:
   - Imports `index.css` and `theme/globalFonts`, logs ASCII Coder banner, calls `registerStaleChunkReload()`, validates `#root` exists, registers `/serviceWorker.js` if `"serviceWorker" in navigator`, and mounts `<App />` via `createRoot` [E: site/src/index.tsx:1-28 · registerStaleChunkReload].
   - `AppProviders` wires `defaultQueryClient` (`retry: false`, `refetchOnWindowFocus: false`) and chains `window.toggleDevtools` with any pre-existing handler [E: site/src/App.tsx:16-49 · AppProviders].
2. **Routing & Legacy Redirects (`router.tsx`)**:
   - Lazy-loads secondary/heavy pages with `React.lazy`, wrapped at root in `GlobalLayout` (`<Suspense fallback={<Loader fullscreen />}>`, `<Outlet />`, `<ScrollRestoration />`) and `errorElement={<GlobalErrorBoundary />}` [E: site/src/router.tsx:35-514 · GlobalLayout; site/src/router.tsx:573-575 · router].
   - Mounts shared `templateRouter()` under both `/templates/:organization/:template` and `/templates/:template`, and `groupsRouter()` under both `/organizations/:organization/groups` and `/deployment/groups` [E: site/src/router.tsx:516-565 · templateRouter; site/src/router.tsx:601-696 · groupsRouter].
   - Redirects legacy paths: `/users/*` to `/deployment/users`, `/groups/*` to `/deployment/groups`, `/aibridge*` to `/ai-gateway*`, and `/agents/settings/{instructions,lifecycle,personal-skills,admin,agents,coder-agents,experiments,providers,models,mcp-servers,templates}` to `/ai/settings/*` or `/agents/settings/skills` [E: site/src/router.tsx:611-620 · router; site/src/router.tsx:755-768 · RedirectAIBridgeSession; site/src/router.tsx:873-926 · router].
3. **Web Push Service Worker (`serviceWorker.ts`)**:
   - `install` calls `self.skipWaiting()`; `activate` calls `self.clients.claim()` [E: site/src/serviceWorker.ts:7-13 · self].
   - `push` parses `WebpushMessage` JSON, suppresses notification if any window client matches `client.visibilityState === "visible" && client.focused && client.url.includes(chatURL)`, else calls `self.registration.showNotification` with fallback icon `/favicon.ico` [E: site/src/serviceWorker.ts:15-55 · self].
   - `pushsubscriptionchange` rotates keys by deriving `applicationServerKey` from `newSubscription` or `oldSubscription`, subscribing if `newSubscription` is null, `POST`ing the new keys to `/api/v2/users/me/webpush/subscription`, and `DELETE`ing the old endpoint [E: site/src/serviceWorker.ts:64-113 · handlePushSubscriptionChange].
   - `notificationclick` closes the notification, matches any existing `/agents` window client (navigating if `!client.url.includes(targetUrl)` and calling `focus()`), or opens a new window at `targetUrl` (default `/agents`) [E: site/src/serviceWorker.ts:116-134 · self].
4. **Global Stylesheet & Tokens (`index.css`)**:
   - Imports Tailwind CSS v4 (`@import "tailwindcss"`, `tw-animate-css`, `@tailwindcss/typography`, `@source "../node_modules/streamdown"`), defines `@theme inline` font/typography/color/animation tokens, preserves v3 Preflight/spacing/divide behavior via `@utility` and `@layer utilities` (`revert-layer`), defines Radix/cmdk mobile full-width dropdown utilities, defines `:root`/`.light`, `.dark`, `.light-protan-deuter`, `.dark-protan-deuter`, `.light-tritan`, and `.dark-tritan` HSL CSS custom properties, and configures `scrollbar-gutter: stable` and iOS 26+ `.ios-status-bar-band` [E: site/src/index.css:6-886 · index].

## Dependencies

- Internal: `./components/{ErrorBoundary/GlobalErrorBoundary,Loader/Loader,Toaster/Toaster,Tooltip/Tooltip}`, `./contexts/{auth/AuthProvider,auth/RequireAuth,DiffsWorkerPoolProvider,ThemeProvider}`, `./modules/{dashboard/DashboardLayout,management/*,permissions}`, `./pages/**`, `./theme/globalFonts`, `./utils/staleChunkReload`, `#/api/typesGenerated` [E: site/src/App.tsx:1-14 · AppProviders; site/src/index.tsx:1-4 · index; site/src/router.tsx:11-505 · router; site/src/serviceWorker.ts:3 · WebpushMessage].
- External: `react`, `react-dom/client`, `react-router`, `react-query`, `@tanstack/react-query-devtools`, `tailwindcss`, `tw-animate-css`, `@tailwindcss/typography` [E: site/src/App.tsx:2-5 · AppProviders; site/src/index.tsx:1 · index; site/src/index.css:6-9 · index; site/src/router.tsx:1-10 · router].

## Data

- Service Worker sends/deletes `{ endpoint, auth_key, p256dh_key }` JSON payloads against `/api/v2/users/me/webpush/subscription` with `credentials: "include"` [E: site/src/serviceWorker.ts:94-112 · handlePushSubscriptionChange].
- CSS `@font-face "seti"` loads `/seti.woff`, and `--supergraphic-url` references `/supergraphic/supergraphic-{light,dark}.webp` [E: site/src/index.css:184-190 · index; site/src/index.css:465-548 · index].

## Configuration

- `defaultQueryClient`: `retry: false`, `refetchOnWindowFocus: false` [E: site/src/App.tsx:16-23 · defaultQueryClient].
- `index.css` declares `--mobile-dropdown-*` custom properties and `data-agents-layout` overflow overrides for chat layout [E: site/src/index.css:334-418 · index; site/src/index.css:772-780 · index].

## Side effects

- Registers `/serviceWorker.js` at startup, mutates `window.toggleDevtools`, installs chunk reload listeners, and renders React tree into `#root` [E: site/src/App.tsx:40-48 · AppProviders; site/src/index.tsx:15-28 · index].
- Service worker calls `skipWaiting()`, `clients.claim()`, `showNotification()`, `pushManager.subscribe()`, `clients.openWindow()`, and `fetch()` on push/notification lifecycle events [E: site/src/serviceWorker.ts:8-133 · handlePushSubscriptionChange].

## Error handling and resilience

- `index.tsx` throws `new Error("root element is null")` if `#root` is missing [E: site/src/index.tsx:17-20 · index].
- `router.tsx` configures `errorElement={<GlobalErrorBoundary />}` at the root route [E: site/src/router.tsx:575 · router].
- `serviceWorker.ts` wraps `event.data?.json()` in `try/catch` and logs errors to `console.error`, returning early if `event.data` is absent or `applicationServerKey` / `json.endpoint` / `json.keys` are missing [E: site/src/serviceWorker.ts:16-92 · handlePushSubscriptionChange].

## Tests

- `router.test.tsx` (21 lines): verifies `/agents/settings/personal-skills` redirects to `/agents/settings/skills` [E: site/src/router.test.tsx:6-21 · router].
- `serviceWorker.test.ts` (467 lines): mocks `ServiceWorkerGlobalScope` and `fetch` to cover `push` suppression/display, `notificationclick` focus/navigate/openWindow, and `pushsubscriptionchange` key rotation and fallback re-subscription [E: site/src/serviceWorker.test.ts:72-467 · makePushSubscriptionChangeEvent].

## Features implemented here

- Frontend SPA bootstrap, React Query & context provider composition, full client-side route table with code-split lazy pages and legacy redirects, Tailwind v4 + colorblind-accessible design tokens, and PWA Web Push Service Worker lifecycle [E: site/src/App.tsx:30-78 · App; site/src/index.css:435-698 · index; site/src/router.tsx:573-971 · router; site/src/serviceWorker.ts:15-134 · handlePushSubscriptionChange].

## Markers

- No `TODO`, `FIXME`, `HACK`, or `XXX` markers present in the 15 `FULL` files [E: site/src/App.tsx:1-78 · App; site/src/router.tsx:1-971 · router; site/src/serviceWorker.ts:1-134 · handlePushSubscriptionChange].

## Findings

1. **`serviceWorker.ts` does not check `response.ok` or catch rejections in `handlePushSubscriptionChange` and `push` handler**: If `POST /api/v2/users/me/webpush/subscription` fails (e.g., 5xx or offline), it still executes the subsequent `DELETE` of `oldSubscription`, potentially deleting the only working server subscription; additionally, `push` does not handle `matchAll()` or `showNotification()` promise rejections [E: site/src/serviceWorker.ts:28-54 · self; site/src/serviceWorker.ts:94-113 · handlePushSubscriptionChange].
2. **`serviceWorker.ts` `notificationclick` and `push` use substring `.includes()` matching on URLs**: `client.url.includes(chatURL)` and `client.url.includes("/agents")` / `!client.url.includes(targetUrl)` match substrings rather than parsed `URL.pathname`, so `/agents/12` suppresses or skips navigation when viewing `/agents/123` [E: site/src/serviceWorker.ts:37-42 · self; site/src/serviceWorker.ts:124-127 · self].
3. **`index.tsx` ignores the `Promise` returned by `navigator.serviceWorker.register("/serviceWorker.js")`**: Registration failures (e.g., restricted origin or missing script) trigger an unhandled promise rejection [E: site/src/index.tsx:23-25 · index].
4. **`router.tsx` `RedirectAIBridgeSession` casts `useParams()` without null check and `GlobalLayout` omits `errorElement` inside `RequireAuth`**: `RedirectAIBridgeSession` asserts `{ sessionId: string }` directly, and `/deployment/oauth2-provider` index mounts `<NotFoundPage />` inside `DeploymentSettingsLayout` rather than redirecting [E: site/src/router.tsx:568-571 · RedirectAIBridgeSession; site/src/router.tsx:681-682 · router].
5. **`index.css` contains unquoted comma-separated HSL values and missing `@custom-variant` / token parity notes**: `--surface-sky: 191, 67%, 89%` (commas) and `--surface-primary: 0 0% 100%` (space-separated) mix CSS Color Level 3/4 syntaxes, and `.dark-protan-deuter` / `.dark-tritan` only override a subset of variables (leaving `--syntax-string` / `--syntax-number` unshifted in `.dark-protan-deuter` unlike `.light-protan-deuter`) [E: site/src/index.css:458-488 · index; site/src/index.css:628-660 · index].
6. **Stale `index.css` comment on `--surface-scrollbar` vs `colorblind` theme CSS**: Line 584 in `index.css` still contains an en dash (`U+2013`) inside a comment, and `fontsource.d.ts` uses wildcard module declarations that bypass strict asset path checking [E: site/src/index.css:584 · index; site/src/@types/fontsource.d.ts:1-2 · fontsource].

## Doc discrepancies

- `site/src/index.css` comment on lines 603-611 describes shifting `success` and green-tinted diff/git surfaces in `.dark-protan-deuter` and `.light-protan-deuter`, yet `.light-protan-deuter` overrides `--syntax-string` and `--syntax-number` while `.dark-protan-deuter` omits those syntax token overrides [E: site/src/index.css:613-660 · index].

## Completeness

- Total files in module: `26` (`15` `FULL`, `11` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `15 / 15` (`2,703 / 2,703` lines).
- STRUCTURED files (`11` vendored files under `site/src/vendor/`, `3,212` lines total) are tracked from the coverage ledger (`PARSED`).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/src/@types/emoji-mart.d.ts` | SOURCE | FULL | 47 | 47 | Ambient TypeScript definitions for `@emoji-mart/react` |
| `site/src/@types/fontsource.d.ts` | SOURCE | FULL | 2 | 2 | Wildcard module declarations for `@fontsource/*` |
| `site/src/@types/lucide-react.d.ts` | SOURCE | FULL | 3 | 3 | Re-exports suffixed `lucide-react` declarations |
| `site/src/@types/react-query-devtools.d.ts` | SOURCE | FULL | 9 | 9 | Adds `window.toggleDevtools` declaration |
| `site/src/@types/react.d.ts` | SOURCE | FULL | 5 | 5 | Allows CSS custom properties (`--*`) on `React.CSSProperties` |
| `site/src/@types/storybook.d.ts` | SOURCE | FULL | 31 | 31 | Augments `@storybook/react-vite` `Parameters` |
| `site/src/App.tsx` | SOURCE | FULL | 78 | 78 | Root `AppProviders` and `App` component |
| `site/src/__mocks__/js-untar.ts` | SOURCE | FULL | 1 | 1 | Vitest mock for `js-untar` |
| `site/src/__mocks__/monaco-editor.ts` | SOURCE | FULL | 20 | 20 | Vitest mock for `monaco-editor` |
| `site/src/index.css` | UI_TEXT | FULL | 886 | 886 | Tailwind v4 theme, utility shims, light/dark/colorblind CSS vars |
| `site/src/index.tsx` | SOURCE | FULL | 28 | 28 | Entrypoint mounting `App` and registering `/serviceWorker.js` |
| `site/src/router.test.tsx` | TEST | FULL | 21 | 21 | Tests `/agents/settings/personal-skills` redirect |
| `site/src/router.tsx` | SOURCE | FULL | 971 | 971 | Application `createBrowserRouter` route tree |
| `site/src/serviceWorker.test.ts` | TEST | FULL | 467 | 467 | Unit tests for push, click, and subscription rotation |
| `site/src/serviceWorker.ts` | SOURCE | FULL | 134 | 134 | Web Push Service Worker handlers |
| `site/src/vendor/LICENSE` | VENDORED | STRUCTURED | 21 | 21 | MIT license for vendored `@shadcn/react` 0.3.0 |
| `site/src/vendor/message-scroller/components.tsx` | VENDORED | STRUCTURED | 546 | 546 | Vendored `@shadcn/react` 0.3.0 message-scroller components |
| `site/src/vendor/message-scroller/geometry.ts` | VENDORED | STRUCTURED | 391 | 391 | Vendored `@shadcn/react` 0.3.0 geometry utilities |
| `site/src/vendor/message-scroller/index.ts` | VENDORED | STRUCTURED | 36 | 36 | Vendored `@shadcn/react` 0.3.0 barrel export |
| `site/src/vendor/message-scroller/stores.ts` | VENDORED | STRUCTURED | 101 | 101 | Vendored `@shadcn/react` 0.3.0 scroller stores |
| `site/src/vendor/message-scroller/types.ts` | VENDORED | STRUCTURED | 261 | 261 | Vendored `@shadcn/react` 0.3.0 scroller types |
| `site/src/vendor/message-scroller/use-message-scroller-commands.ts` | VENDORED | STRUCTURED | 338 | 338 | Vendored `@shadcn/react` 0.3.0 scroller commands hook |
| `site/src/vendor/message-scroller/use-message-scroller-controller.ts` | VENDORED | STRUCTURED | 1093 | 1093 | Vendored `@shadcn/react` 0.3.0 scroller controller hook |
| `site/src/vendor/message-scroller/use-message-scroller-refs.ts` | VENDORED | STRUCTURED | 198 | 198 | Vendored `@shadcn/react` 0.3.0 scroller refs hook |
| `site/src/vendor/message-scroller/utils.ts` | VENDORED | STRUCTURED | 15 | 15 | Vendored `@shadcn/react` 0.3.0 scroller utilities |
| `site/src/vendor/use-render/index.ts` | VENDORED | STRUCTURED | 212 | 212 | Vendored `@shadcn/react` 0.3.0 `useRender` hook |
