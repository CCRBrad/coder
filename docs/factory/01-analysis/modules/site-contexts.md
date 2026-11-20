# Module Dossier: `site-contexts`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-contexts`

## Purpose

Provides React context providers, auth route guards, and browser capability hooks for authentication (`AuthProvider`, `RequireAuth`), workspace proxy selection and latency measurement (`ProxyProvider`, `useProxy`, `useProxyLatency`), theme resolution and browser `theme-color` syncing (`ThemeProvider`, `ThemeOverride`), syntax-highlighting diff worker pools (`DiffsWorkerPoolProvider`), and Web Push notification subscriptions (`useWebpushNotifications`) [E: site/src/contexts/auth/AuthProvider.tsx:38-139 · AuthProvider; site/src/contexts/ProxyContext.tsx:86-206 · ProxyProvider; site/src/contexts/ThemeProvider.tsx:14-75 · ThemeProvider].

## Public interface

- **Auth (`site/src/contexts/auth/`)**:
  - `AuthContext`, `AuthContextValue`, `AuthProvider`, `useAuthContext()` [E: site/src/contexts/auth/AuthProvider.tsx:17-139 · AuthProvider].
  - `RequireAuth`: route-guard component accepting optional `ProxyProvider` and `DashboardProvider` dependency-injection overrides for tests [E: site/src/contexts/auth/RequireAuth.tsx:11-83 · RequireAuth].
- **Workspace Proxies (`site/src/contexts/ProxyContext.tsx`, `useProxyLatency.ts`)**:
  - `Proxies`, `ProxyLatencies`, `ProxyContextValue`, `ProxyContext`, `ProxyProvider`, `useProxy()`, `getPreferredProxy()`, `saveUserSelectedProxy()` [E: site/src/contexts/ProxyContext.tsx:11-304 · ProxyProvider].
  - `ProxyLatencyReport`, `useProxyLatency(proxies?)` returning `{ refetch, proxyLatencies, loaded }` [E: site/src/contexts/useProxyLatency.ts:8-55 · useProxyLatency].
- **Theme (`site/src/contexts/ThemeProvider.tsx`)**:
  - `ThemeProvider`: resolves user appearance settings against OS color scheme and syncs HTML classes and `<meta name="theme-color">` [E: site/src/contexts/ThemeProvider.tsx:14-57 · ThemeProvider].
  - `ThemeOverride`: wraps children in `ThemeContextProvider` and `AppearanceProvider` for an explicit `Theme` [E: site/src/contexts/ThemeProvider.tsx:64-75 · ThemeOverride].
- **Diffs & Notifications**:
  - `DiffsWorkerPoolProvider`: configures `@pierre/diffs/react` `WorkerPoolContextProvider` when `Worker` is defined [E: site/src/contexts/DiffsWorkerPoolProvider.tsx:26-49 · DiffsWorkerPoolProvider].
  - `useWebpushNotifications()`: returns `{ enabled, subscribed, loading, subscribe, unsubscribe }` [E: site/src/contexts/useWebpushNotifications.ts:7-121 · useWebpushNotifications].

## Internal structure and key flows

1. **Auth hydration & 401 eviction (`AuthProvider`, `RequireAuth`)**:
   - `AuthProvider` seeds React Query via `useEmbeddedMetadata()` for `me`, `hasFirstUser`, and `checkAuthorization` (enabled once `userQuery.data` is present), and exposes `login`, `logout`, and `updateProfile` (with toast feedback) [E: site/src/contexts/auth/AuthProvider.tsx:38-105 · AuthProvider].
   - `RequireAuth` registers an Axios response interceptor when signed in that calls `signOut()` on any HTTP `401` response, renders `<Loader fullscreen />` while loading/signing out, redirects to `/login` or `embedRedirect(...)` when signed out, and wraps `<Outlet />` in `<DashboardProvider><ProxyProvider>` when authenticated [E: site/src/contexts/auth/RequireAuth.tsx:24-83 · RequireAuth].
2. **Workspace proxy selection & latency probing (`ProxyContext`, `useProxyLatency`)**:
   - `ProxyProvider` selects `API.getWorkspaceProxies` if `permissions.editWorkspaceProxies && workspaceProxyEnabled` else `API.getWorkspaceProxyRegions`, preventing unlicensed-entitlement errors on non-enterprise deployments [E: site/src/contexts/ProxyContext.tsx:97-119 · ProxyProvider].
   - `useProxyLatency` skips checks if `localStorage["workspace-proxy-latencies"]` holds a report newer than `latestFetchRequest`, otherwise observes `PerformanceObserver` (`entryTypes: ["resource"]`), sends unauthenticated GET requests to `<path_app_url>/latency-check?cache_bust=<rand>` with `X-LATENCY-CHECK: true` (forcing CORS preflight), computes `responseStart - requestStart` (falling back to `entry.duration`), stores reports in `localStorage`, and garbage-collects entries older than 7 days or exceeding `maxStored` [E: site/src/contexts/useProxyLatency.ts:91-323 · useProxyLatency].
   - `getPreferredProxy` validates the stored selection is present and `healthy`, falls back to `name === "primary"` (using relative URLs `""`) or lowest-latency healthy proxy once `latenciesLoaded` is true, and persists the auto-selected proxy in `localStorage["user-selected-proxy"]` [E: site/src/contexts/ProxyContext.tsx:129-313 · getPreferredProxy].
3. **Theme resolution & `theme-color` syncing (`ThemeProvider`)**:
   - Reads `appearanceSettings` query or embedded metadata, runs `migrateLegacyPreference` and `resolveActiveThemeName`, skips DOM mutation if `document.documentElement.dataset.embedTheme` is set, adds active theme and `baseModeFor` classes to `<html>`, and copies computed `document.body` `backgroundColor` into all `<meta name="theme-color">` tags [E: site/src/contexts/ThemeProvider.tsx:14-57 · ThemeProvider].
4. **Diffs worker pool (`DiffsWorkerPoolProvider`)**:
   - Clamps worker pool size to `Math.min(Math.max(1, cores - 1), 3)` using `@pierre/diffs/worker/worker.js` and themes `github-dark-high-contrast` / `github-light`, falling back to rendering children directly when `Worker` is undefined (SSR/JSDOM) [E: site/src/contexts/DiffsWorkerPoolProvider.tsx:18-49 · DiffsWorkerPoolProvider].
5. **Web Push subscriptions (`useWebpushNotifications`)**:
   - Checks `"Notification" in window && "serviceWorker" in navigator && !!buildInfoQuery.data?.webpush_public_key`, inspects existing `pushManager.getSubscription()`, requests `Notification.requestPermission()` before `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, and syncs subscriptions via `API.createWebPushSubscription("me", ...)` and `API.deleteWebPushSubscription("me", ...)` [E: site/src/contexts/useWebpushNotifications.ts:16-121 · useWebpushNotifications].

## Dependencies

- Internal: `#/api/api`, `#/api/errors`, `#/api/queries/{authCheck,buildInfo,users,util}`, `#/api/typesGenerated`, `#/components/{Loader,Toaster}`, `#/hooks/{useAuthenticated,useEmbeddedMetadata}`, `#/modules/dashboard/{DashboardProvider,useFeatureVisibility}`, `#/modules/permissions`, `#/theme`, `#/utils/{random,redirect}` [E: site/src/contexts/auth/AuthProvider.tsx:3-15 · AuthProvider; site/src/contexts/ProxyContext.tsx:3-9 · ProxyProvider; site/src/contexts/ThemeProvider.tsx:3-12 · ThemeProvider].
- External: `react`, `react-query`, `react-router`, `@pierre/diffs/react`, `@pierre/diffs/worker/worker.js` [E: site/src/contexts/DiffsWorkerPoolProvider.tsx:1-38 · DiffsWorkerPoolProvider; site/src/contexts/auth/RequireAuth.tsx:1-2 · RequireAuth].

## Data

- `localStorage` keys:
  - `user-selected-proxy`: JSON-serialized `Region` [E: site/src/contexts/ProxyContext.tsx:298-313 · saveUserSelectedProxy].
  - `workspace-proxy-latencies`: map of `proxyId -> ProxyLatencyReport[]` (7-day TTL, capped per proxy) [E: site/src/contexts/useProxyLatency.ts:261-323 · cleanupLatencies].
  - `workspace-proxy-latencies-max`: optional developer override for `maxStoredLatencies` (default `1`) [E: site/src/contexts/useProxyLatency.ts:57-66 · useProxyLatency].

## Configuration

- Embedded HTML metadata (`useEmbeddedMetadata`): `user`, `permissions`, `regions`, `userAppearance`, `build-info` [E: site/src/contexts/auth/AuthProvider.tsx:41-52 · AuthProvider; site/src/contexts/ProxyContext.tsx:94-104 · ProxyProvider; site/src/contexts/ThemeProvider.tsx:17-19 · ThemeProvider; site/src/contexts/useWebpushNotifications.ts:17-18 · useWebpushNotifications].
- Hardcoded latency check interval `proxyIntervalSeconds = 30`, default `maxStoredLatencies = 1`, retention 7 days [E: site/src/contexts/useProxyLatency.ts:6 · proxyIntervalSeconds; site/src/contexts/useProxyLatency.ts:57-320 · cleanupLatencies].

## Side effects

- Mutates `document.documentElement.classList` and `<meta name="theme-color">` elements (`ThemeProvider`) [E: site/src/contexts/ThemeProvider.tsx:28-52 · ThemeProvider].
- Attaches and ejects a global Axios response interceptor (`RequireAuth`) [E: site/src/contexts/auth/RequireAuth.tsx:37-56 · RequireAuth].
- Spawns up to 3 Web Workers (`DiffsWorkerPoolProvider`), runs `PerformanceObserver` + CORS GET `/latency-check` requests + `localStorage` writes (`useProxyLatency`), and prompts browser Notification permission + ServiceWorker PushManager subscriptions (`useWebpushNotifications`) [E: site/src/contexts/DiffsWorkerPoolProvider.tsx:18-39 · DiffsWorkerPoolProvider; site/src/contexts/useProxyLatency.ts:203-241 · useProxyLatency; site/src/contexts/useWebpushNotifications.ts:59-105 · useWebpushNotifications].

## Error handling and resilience

- `useAuthContext` and `useProxy` throw descriptive errors when invoked outside their providers [E: site/src/contexts/auth/AuthProvider.tsx:131-139 · useAuthContext; site/src/contexts/ProxyContext.tsx:198-206 · useProxy].
- `useProxyLatency` falls back to `entry.duration` with `console.warn` when `PerformanceResourceTiming.requestStart` is unavailable/0 (e.g., missing `Timing-Allow-Origin`), and uses `Promise.all(...).finally(...)` so one failing proxy does not block `loaded` [E: site/src/contexts/useProxyLatency.ts:166-241 · useProxyLatency].
- `useWebpushNotifications` catches `checkSubscription` errors, resets `subscribed` to `false`, and rethrows `subscribe`/`unsubscribe` errors after resetting `loading` [E: site/src/contexts/useWebpushNotifications.ts:39-111 · useWebpushNotifications].

## Tests

- `ProxyContext.test.tsx` (398 lines): table-driven tests for `getPreferredProxy` and full `ProxyProvider` MSW tests with mocked `useProxyLatency` [E: site/src/contexts/ProxyContext.test.tsx:47-398 · TestingScreen].
- `ThemeProvider.test.tsx` (117 lines): tests OS `matchMedia` sync mode and pinned single theme updating `<meta name="theme-color">` [E: site/src/contexts/ThemeProvider.test.tsx:52-117 · stubOSColorScheme].
- `RequireAuth.test.tsx` (101 lines): tests `401` redirect to `/login` and `useAuthenticated` error/success conditions [E: site/src/contexts/auth/RequireAuth.test.tsx:13-101 · createAuthWrapper].
- No unit tests exist for `DiffsWorkerPoolProvider.tsx`, `AuthProvider.tsx` mutations, `useProxyLatency.ts`, or `useWebpushNotifications.ts` [E: site/src/contexts/useProxyLatency.ts:1-323 · useProxyLatency].

## Features implemented here

- Frontend authentication session lifecycle, automatic regional workspace proxy selection by latency/health, OS-synced theming with PWA title-bar color sync, Web Worker syntax highlighting pool, and Web Push notification enrollment [E: site/src/contexts/auth/AuthProvider.tsx:38-139 · AuthProvider; site/src/contexts/ProxyContext.tsx:86-206 · ProxyProvider; site/src/contexts/ThemeProvider.tsx:14-57 · ThemeProvider; site/src/contexts/useWebpushNotifications.ts:16-121 · useWebpushNotifications].

## Markers

- `// TODO: If there is an error on any request, we might want to store some indicator of that?` in `useProxyLatency.ts` [E: site/src/contexts/useProxyLatency.ts:226 · useProxyLatency].

## Findings

1. **`useProxyLatency` `Promise.all` short-circuits on the first rejected proxy request**: `Promise.all(proxyRequests).finally(...)` rejects as soon as any single proxy `/latency-check` fails, disconnecting `PerformanceObserver` and calling `setLoaded(true)` before slower healthy proxy requests finish; `Promise.allSettled` would avoid dropping healthy measurements when one proxy is down [E: site/src/contexts/useProxyLatency.ts:225-241 · useProxyLatency].
2. **Stale `Date` comparison on JSON-loaded `localStorage` latencies**: `loadStoredLatencies` parses `"at"` into `Date` objects, yet `latest` in `cleanupLatencies` calls `new Date(report.at).getTime()`, whereas `maxStoredLatencies` parsed via `Number(maxStoredLatenciesVar)` lacks `NaN` validation (`Math.slice(-1 * NaN)` yields `slice(0)`, keeping everything) [E: site/src/contexts/useProxyLatency.ts:61-66 · useProxyLatency; site/src/contexts/useProxyLatency.ts:267-320 · cleanupLatencies].
3. **Unguarded `JSON.parse` on `localStorage` in `ProxyContext` and `useProxyLatency`**: Corrupt or non-JSON `localStorage` values for `"user-selected-proxy"` or `"workspace-proxy-latencies"` throw uncaught `SyntaxError` during `ProxyProvider` initial render / effect execution [E: site/src/contexts/ProxyContext.tsx:306-313 · loadUserSelectedProxy; site/src/contexts/useProxyLatency.ts:261-274 · loadStoredLatencies].
4. **`ProxyProvider` re-runs `useEffect` and auto-saves when user clears selection? No, wait: `clearProxy` clears storage, then `setUserSavedProxy(undefined)` triggers re-render, and if `latenciesLoaded` is already true, `useEffect` does NOT re-run because `[latenciesLoaded, proxiesResp, proxyLatencies]` did not change; however, if `proxiesResp` or `proxyLatencies` later updates, `useEffect` sees `loadUserSelectedProxy() === undefined` and re-saves an auto-selected proxy despite explicit `clearProxy()`**: [E: site/src/contexts/ProxyContext.tsx:148-190 · ProxyProvider].
5. **`DiffsWorkerPoolProvider` allocates new `poolOptions` object and `workerFactory` on every render**: `poolOptions` is created inline in the render body rather than memoized, and no `error` boundary guards worker construction failures [E: site/src/contexts/DiffsWorkerPoolProvider.tsx:33-47 · DiffsWorkerPoolProvider].
6. **Inconsistent `ThemeProvider` cleanup leaves `baseModeFor(concreteName)` on `<html>`**: `useEffect` adds both `concreteName` and `baseModeFor(concreteName)` (`"light"` or `"dark"`), while the cleanup only removes `...CONCRETE_THEMES` (if `"light"`/`"dark"` are in `CONCRETE_THEMES` it works, otherwise base mode lingers) [E: site/src/contexts/ThemeProvider.tsx:34-50 · ThemeProvider].
7. **`useWebpushNotifications` stale closure and missing error check on `navigator` in SSR**: `useWebpushNotifications` accesses `"Notification" in window` directly during render (throws `ReferenceError` if executed outside a DOM/browser environment), and `checkSubscription` ignores unmount races (`setSubscribed`/`setLoading` after unmount) [E: site/src/contexts/useWebpushNotifications.ts:21-48 · useWebpushNotifications].
8. **Outdated comment in `useProxyLatency.ts`**: Line 319 says `// Only keep the 5 latest`, while `maxStoredLatencies` defaults to `1` on line 57 [E: site/src/contexts/useProxyLatency.ts:57 · useProxyLatency; site/src/contexts/useProxyLatency.ts:319 · cleanupLatencies].

## Doc discrepancies

- Comment on `useProxyLatency.ts` line 319 claims `"Only keep the 5 latest"` while `maxStoredLatencies` defaults to `1` on line 57 [E: site/src/contexts/useProxyLatency.ts:57 · useProxyLatency; site/src/contexts/useProxyLatency.ts:319 · cleanupLatencies].
- `useAuthContext` error message says `"useAuth should be used inside of <AuthProvider />"` rather than `useAuthContext` [E: site/src/contexts/auth/AuthProvider.tsx:131-136 · useAuthContext].
- `ProxyContextValue` doc comments refer to `'proxy.selectedProxy'`, `'PreferredPathAppURL'`, and `'PreferredWildcardHostname'`, whereas the TypeScript field names are `proxy.proxy`, `preferredPathAppURL`, and `preferredWildcardHostname` [E: site/src/contexts/ProxyContext.tsx:15-77 · PreferredProxy].

## Completeness

- Total files in module: `10` (`10` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `10 / 10` (`1,719 / 1,719` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/src/contexts/DiffsWorkerPoolProvider.tsx` | SOURCE | FULL | 49 | 49 | `@pierre/diffs` Web Worker pool provider |
| `site/src/contexts/ProxyContext.test.tsx` | TEST | FULL | 398 | 398 | Unit and MSW integration tests for proxy selection |
| `site/src/contexts/ProxyContext.tsx` | SOURCE | FULL | 313 | 313 | Workspace proxy selection, persistence, URL calculation |
| `site/src/contexts/ThemeProvider.test.tsx` | TEST | FULL | 117 | 117 | OS sync and single-theme `theme-color` meta tests |
| `site/src/contexts/ThemeProvider.tsx` | SOURCE | FULL | 75 | 75 | Active theme resolution, HTML class & meta sync |
| `site/src/contexts/auth/AuthProvider.tsx` | SOURCE | FULL | 139 | 139 | Auth queries, mutations, and `useAuthContext` |
| `site/src/contexts/auth/RequireAuth.test.tsx` | TEST | FULL | 101 | 101 | Redirect on 401 and `useAuthenticated` hook tests |
| `site/src/contexts/auth/RequireAuth.tsx` | SOURCE | FULL | 83 | 83 | Route auth guard, 401 Axios interceptor, provider injection |
| `site/src/contexts/useProxyLatency.ts` | SOURCE | FULL | 323 | 323 | `PerformanceObserver` + CORS preflight proxy latency hook |
| `site/src/contexts/useWebpushNotifications.ts` | SOURCE | FULL | 121 | 121 | ServiceWorker Web Push permission and subscription hook |
