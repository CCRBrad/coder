# Module Dossier: `site-hooks`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-hooks`

## Purpose

The `site/src/hooks` module contains shared React hooks for the Coder web UI: debouncing (`debounce.ts`), authenticated auth-context narrowing (`useAuthenticated.ts`), accessible non-native clickable elements and table rows (`useClickable.ts`, `useClickableTableRow.ts`), clipboard read/write with HTTP fallback (`useClipboard.ts`), server-embedded HTML `<meta>` runtime config (`useEmbeddedMetadata.ts`), external auth polling (`useExternalAuth.ts`), responsive media/viewport tracking (`useMediaQuery.ts`, `useWindowSize.ts`), URL-backed pagination and React Query prefetching (`usePaginatedQuery.ts`, `usePagination.ts`, `useSearchParamsKey.ts`), periodic re-evaluation (`useTime.ts`), navigation blocking for unsaved changes (`useUnsavedChangesPrompt.ts`), and WebSocket workspace build log streaming (`useWorkspaceBuildLogs.ts`) [E: site/src/hooks/useClipboard.ts:50-129 · useClipboard; site/src/hooks/useEmbeddedMetadata.ts:78-255 · MetadataManager; site/src/hooks/usePaginatedQuery.ts:95-343 · usePaginatedQuery].

## Public interface

- `debounce.ts`:
  - `useDebouncedFunction<Args>(callback, debounceTimeoutMs)` returning `{ debounced, cancelDebounce }` [E: site/src/hooks/debounce.ts:35-82 · useDebouncedFunction].
  - `useDebouncedValue<T>(value, debounceTimeoutMs)` [E: site/src/hooks/debounce.ts:87-115 · useDebouncedValue].
- `useAuthenticated.ts`:
  - `useAuthenticated()` returning `AuthContextValue` with non-nullable `user` and `permissions` [E: site/src/hooks/useAuthenticated.ts:17-29 · useAuthenticated].
- `useClickable.ts` & `useClickableTableRow.ts`:
  - `type ClickableAriaRole`, `type UseClickableResult`, `isFromPortal`, `useClickable(onClick, role?)` [E: site/src/hooks/useClickable.ts:15-85 · useClickable].
  - `useClickableTableRow({ role?, onClick, onDoubleClick?, onMiddleClick?, onAuxClick? })` [E: site/src/hooks/useClickableTableRow.ts:46-87 · useClickableTableRow].
- `useClipboard.ts`:
  - `COPY_FAILED_MESSAGE`, `HTTP_FALLBACK_DATA_ID`, `type UseClipboardInput`, `type UseClipboardResult`, `useClipboard(input?)` [E: site/src/hooks/useClipboard.ts:5-129 · useClipboard].
- `useEmbeddedMetadata.ts`:
  - `DEFAULT_METADATA_KEY`, `type MetadataKey`, `type MetadataValue`, `type MetadataState`, `type RuntimeHtmlMetadata`, `MetadataManager`, `makeUseEmbeddedMetadata`, `defaultMetadataManager`, `useEmbeddedMetadata`, `useAIGatewayEnabled` [E: site/src/hooks/useEmbeddedMetadata.ts:13-260 · useEmbeddedMetadata].
- `useExternalAuth.ts`:
  - `type ExternalAuthPollingState`, `useExternalAuth(versionId, userId)` [E: site/src/hooks/useExternalAuth.ts:5-82 · useExternalAuth].
- `useMediaQuery.ts` & `useWindowSize.ts`:
  - `useMediaQuery(query)` [E: site/src/hooks/useMediaQuery.ts:9-22 · useMediaQuery].
  - `useWindowSize()` [E: site/src/hooks/useWindowSize.ts:2-23 · useWindowSize].
- `usePaginatedQuery.ts`, `usePagination.ts`, `useSearchParamsKey.ts`:
  - `usePaginatedQuery(options)` and exported types `UsePaginatedQueryOptions`, `UsePaginatedQueryResult`, `PaginationResultInfo`, `PaginatedData` [E: site/src/hooks/usePaginatedQuery.ts:25-475 · usePaginatedQuery].
  - `usePagination(options)` [E: site/src/hooks/usePagination.ts:17-43 · usePagination].
  - `useSearchParamsKey(config)` [E: site/src/hooks/useSearchParamsKey.ts:16-41 · useSearchParamsKey].
- `useTime.ts`, `useUnsavedChangesPrompt.ts`, `useWorkspaceBuildLogs.ts`:
  - `useTime(func, options?)` [E: site/src/hooks/useTime.ts:21-43 · useTime].
  - `useUnsavedChangesPrompt(enabled)` [E: site/src/hooks/useUnsavedChangesPrompt.ts:17-43 · useUnsavedChangesPrompt].
  - `useWorkspaceBuildLogs(buildId, enabled?)` [E: site/src/hooks/useWorkspaceBuildLogs.ts:6-45 · useWorkspaceBuildLogs].

## Internal structure and key flows

1. **Debouncing (`debounce.ts`)**:
   - `useDebouncedFunction` stores `callback` and `debounceTimeoutMs` in refs updated via `useEffect`, returning memoized `debounced` and `cancelDebounce` functions with stable references across renders [E: site/src/hooks/debounce.ts:43-82 · useDebouncedFunction].
   - `useDebouncedValue` validates `debounceTimeoutMs` is a non-negative integer (throwing otherwise), flushes immediately mid-render when `debounceTimeoutMs === 0`, and otherwise schedules a `setTimeout` in `useEffect` [E: site/src/hooks/debounce.ts:87-115 · useDebouncedValue].
2. **Clipboard with insecure-context fallback (`useClipboard.ts`)**:
   - `copyToClipboard` tries `navigator.clipboard.writeText`; on rejection, `simulateClipboardWrite` creates a visually hidden `<input data-testid="http-fallback">` inside the active dialog (to stay within modal focus traps) or `document.body`, focuses/selects it, runs `document.execCommand("copy")`, removes it, and restores focus [E: site/src/hooks/useClipboard.ts:83-198 · simulateClipboardWrite].
   - Success sets a unique `Symbol()` token cleared after `1_000` ms so repeated copies reset the indicator; `readFromClipboard` uses `navigator.clipboard.readText()` in secure contexts and falls back to `lastCopiedTextRef.current` otherwise [E: site/src/hooks/useClipboard.ts:55-121 · useClipboard].
3. **Embedded HTML metadata store (`useEmbeddedMetadata.ts`)**:
   - `MetadataManager` parses JSON from `meta[${metadataKey}=${key}]` content attributes at construction, normalizing `regions` across legacy `{ regions: [...] }` and array payloads [E: site/src/hooks/useEmbeddedMetadata.ts:85-188 · MetadataManager].
   - `clearMetadataByKey` removes the DOM `<meta>` node, updates `this.metadata` immutably, and notifies subscribers wired to React via `useSyncExternalStore` [E: site/src/hooks/useEmbeddedMetadata.ts:195-249 · MetadataManager.clearMetadataByKey].
4. **URL-synced pagination (`usePaginatedQuery.ts`, `usePagination.ts`, `useSearchParamsKey.ts`)**:
   - `usePaginatedQuery` parses `?page` (defaulting invalid/<=1 values to `1`), configures `useQuery` with `keepPreviousData` and 60s `staleTime`, computes capped counts (`count_cap`), prefetches adjacent pages (`currentPage +/- 1`) via `useEffectEvent`, and redirects/notifies via `onInvalidPageChange` when `currentPage > totalPages` (fetching page 1 to discover real total pages if the overshot page returned `count == 0`) [E: site/src/hooks/usePaginatedQuery.ts:110-359 · usePaginatedQuery].
5. **Polling & streaming (`useExternalAuth.ts`, `useWorkspaceBuildLogs.ts`)**:
   - `useExternalAuth` polls `templateVersionExternalAuth` every `1000` ms while any provider is `"polling"`, auto-transitions authenticated providers to `"idle"`, and abandons polling after `60_000` ms [E: site/src/hooks/useExternalAuth.ts:11-73 · useExternalAuth].
   - `useWorkspaceBuildLogs` opens a WebSocket via `watchBuildLogsByBuildId` with `after: -1`, appending incoming `ProvisionerJobLog` messages to state and closing the socket on cleanup or disable [E: site/src/hooks/useWorkspaceBuildLogs.ts:14-43 · useWorkspaceBuildLogs].

## Dependencies

- Internal:
  - `#/contexts/auth/AuthProvider` (`useAuthContext`) [E: site/src/hooks/useAuthenticated.ts:1-4 · useAuthenticated]
  - `#/components/Toaster/toast` (`toast.error` in `useClipboard`, `useWorkspaceBuildLogs`) [E: site/src/hooks/useClipboard.ts:2 · useClipboard; site/src/hooks/useWorkspaceBuildLogs.ts:4 · useWorkspaceBuildLogs]
  - `#/api/api` (`watchBuildLogsByBuildId`), `#/api/queries/templates` (`templateVersionExternalAuth`), `#/api/typesGenerated`, `#/modules/permissions` [E: site/src/hooks/useWorkspaceBuildLogs.ts:2-3 · useWorkspaceBuildLogs; site/src/hooks/useExternalAuth.ts:3 · useExternalAuth; site/src/hooks/useEmbeddedMetadata.ts:2-12 · MetadataManager]
  - `#/components/PaginationWidget/utils` (`DEFAULT_RECORDS_PER_PAGE`) [E: site/src/hooks/usePagination.ts:1 · usePagination]
  - `#/testHelpers/hooks` (`renderHookWithAuth`), `#/testHelpers/deferred`, `#/testHelpers/entities` in tests [E: site/src/hooks/usePaginatedQuery.test.ts:2 · render; site/src/hooks/useClipboard.test.tsx:16 · useClipboard; site/src/hooks/useEmbeddedMetadata.test.ts:3-13 · seedInitialMetadata]
- External:
  - `react` (`useCallback`, `useEffect`, `useEffectEvent`, `useMemo`, `useRef`, `useState`, `useSyncExternalStore`) [E: site/src/hooks/debounce.ts:11 · useDebouncedFunction; site/src/hooks/usePaginatedQuery.ts:2 · usePaginatedQuery]
  - `react-query` (`useQuery`, `useQueryClient`, `keepPreviousData`) [E: site/src/hooks/usePaginatedQuery.ts:3-11 · usePaginatedQuery; site/src/hooks/useExternalAuth.ts:2 · useExternalAuth]
  - `react-router` (`useSearchParams`, `useBlocker`) [E: site/src/hooks/useSearchParamsKey.ts:1 · useSearchParamsKey; site/src/hooks/useUnsavedChangesPrompt.ts:2 · useUnsavedChangesPrompt]
  - `react-dom` (`createPortal` in tests), `lodash/clamp`, `cn` [E: site/src/hooks/usePaginatedQuery.ts:1 · usePaginatedQuery; site/src/hooks/useClickableTableRow.ts:17 · useClickableTableRow]
  - `@testing-library/react`, `@testing-library/user-event` in tests [E: site/src/hooks/useClickable.test.tsx:1-2 · NonNativeButton]

## Data

- `MetadataManager` reads `meta[property=...]` DOM nodes (`user`, `experiments`, `appearance`, `userAppearance`, `entitlements`, `regions`, `build-info`, `ai-gateway-enabled`, `user-secret-file-path-enabled`, `permissions`, `organizations`) and caches parsed JSON in memory until `clearMetadataByKey` removes the DOM element and resets that entry to `unavailableState` [E: site/src/hooks/useEmbeddedMetadata.ts:26-106 · MetadataManager; site/src/hooks/useEmbeddedMetadata.ts:204-219 · clearMetadataByKey].
- `usePaginatedQuery`, `usePagination`, and `useSearchParamsKey` store pagination/filter state in URL query parameters (`page` or caller-specified `key`) [E: site/src/hooks/usePaginatedQuery.ts:19 · PAGE_NUMBER_PARAMS_KEY; site/src/hooks/useSearchParamsKey.ts:3-8 · UseSearchParamsKeyConfig].

## Configuration

- `usePaginatedQuery`: defaults `recordsPerPage = 25`, `preventScrollReset = false`, `prefetch = true`, `staleTime = 60_000` [E: site/src/hooks/usePaginatedQuery.ts:116-120 · usePaginatedQuery].
- `useClipboard`: `CLIPBOARD_TIMEOUT_MS = 1_000`, `clearErrorOnSuccess = true`, `onError = toast.error` [E: site/src/hooks/useClipboard.ts:4-53 · useClipboard].
- `useExternalAuth`: `1_000` ms poll interval, `60_000` ms per-provider timeout [E: site/src/hooks/useExternalAuth.ts:28-64 · useExternalAuth].
- `useTime`: defaults `disabled = false`, `interval = 1_000` ms [E: site/src/hooks/useTime.ts:23 · useTime].

## Side effects

- DOM mutations: `useClipboard` temporarily inserts and removes `<input data-testid="http-fallback">` and changes focus; `MetadataManager.clearMetadataByKey` removes `<meta>` tags from `document.head` [E: site/src/hooks/useClipboard.ts:172-195 · simulateClipboardWrite; site/src/hooks/useEmbeddedMetadata.ts:215 · MetadataManager.clearMetadataByKey].
- Browser listeners & timers: `window.addEventListener("beforeunload" | "resize")`, `mediaQuery.addEventListener("change")`, `setTimeout`/`setInterval` [E: site/src/hooks/useUnsavedChangesPrompt.ts:27-30 · useUnsavedChangesPrompt; site/src/hooks/useWindowSize.ts:15-19 · useWindowSize; site/src/hooks/useMediaQuery.ts:13-14 · useMediaQuery].
- Network & URL: React Query fetches/prefetches (`usePaginatedQuery`, `useExternalAuth`), WebSocket subscription (`useWorkspaceBuildLogs`), URL search param updates (`usePaginatedQuery`, `useSearchParamsKey`), toast notifications (`useClipboard`, `useWorkspaceBuildLogs`) [E: site/src/hooks/usePaginatedQuery.ts:203-296 · usePaginatedQuery; site/src/hooks/useWorkspaceBuildLogs.ts:23-37 · useWorkspaceBuildLogs].

## Error handling and resilience

- `useAuthenticated` throws synchronously if `auth.user` or `auth.permissions` is missing [E: site/src/hooks/useAuthenticated.ts:20-26 · useAuthenticated].
- `useDebouncedValue` throws synchronously on non-integer or negative `debounceTimeoutMs` [E: site/src/hooks/debounce.ts:88-92 · useDebouncedValue].
- `useClipboard` catches `navigator.clipboard.writeText` errors, attempts `document.execCommand("copy")` fallback, and on total failure logs to `console.error`, sets `error`, invokes `onError`, and returns `false` [E: site/src/hooks/useClipboard.ts:87-103 · useClipboard].
- `usePaginatedQuery` retains pagination metadata when a refetch fails while `query.data` remains cached, and falls back to `fixedTotalPages = 1` if page-1 recovery fetch throws [E: site/src/hooks/usePaginatedQuery.ts:233-239 · updatePageIfInvalid; site/src/hooks/usePaginatedQuery.ts:320-332 · usePaginatedQuery].
- `useWorkspaceBuildLogs` displays a `toast.error` on WebSocket error without exposing error state to callers [E: site/src/hooks/useWorkspaceBuildLogs.ts:34-36 · useWorkspaceBuildLogs].

## Tests

- Unit/integration test files exist for 7 hooks: `debounce.test.ts`, `useClickable.test.tsx`, `useClickableTableRow.test.tsx`, `useClipboard.test.tsx`, `useEmbeddedMetadata.test.ts`, `usePaginatedQuery.test.ts`, and `useSearchParamsKey.test.ts` [E: site/src/hooks/debounce.test.ts:14-230 · useDebouncedValue; site/src/hooks/usePaginatedQuery.test.ts:31-523 · usePaginatedQuery].
- 8 hooks have no dedicated tests in this directory: `useAuthenticated`, `useExternalAuth`, `useMediaQuery`, `usePagination`, `useTime`, `useUnsavedChangesPrompt`, `useWindowSize`, and `useWorkspaceBuildLogs` [E: site/src/hooks/useAuthenticated.ts:17-29 · useAuthenticated; site/src/hooks/useExternalAuth.ts:7-82 · useExternalAuth].

## Features implemented here

- Accessible click/keyboard emulation, HTTP/HTTPS clipboard abstraction, HTML-embedded server state hydration with destructive one-time read support (`clearMetadataByKey`), paginated React Query orchestration with count-cap and prefetching, and live WebSocket log streaming [E: site/src/hooks/useClipboard.ts:50-198 · useClipboard; site/src/hooks/useEmbeddedMetadata.ts:78-255 · MetadataManager; site/src/hooks/usePaginatedQuery.ts:95-343 · usePaginatedQuery].

## Markers

- `@todo` in `useClipboard.test.tsx:351` regarding `assertClipboardUpdateLifecycle` teardown timing [E: site/src/hooks/useClipboard.test.tsx:351-359 · useClipboard].
- `@todo` in `useSearchParamsKey.test.ts:9` regarding testing `replace` history behavior [E: site/src/hooks/useSearchParamsKey.test.ts:9-11 · useSearchParamsKey].
- File-level accessibility warning in `useClickableTableRow.ts:1-15` noting critical axe violations (nested interactive elements and role override on `<tr>`) [E: site/src/hooks/useClickableTableRow.ts:1-15 · useClickableTableRow].
- Band-aid comment in `useEmbeddedMetadata.ts:115-126` on `registerRegionValue` [E: site/src/hooks/useEmbeddedMetadata.ts:115-126 · MetadataManager.registerRegionValue].

## Findings

1. **`useDebouncedFunction` leaks pending timers after unmount**: Unlike `useDebouncedValue`, `useDebouncedFunction` never registers a `useEffect` unmount cleanup calling `cancelDebounce`, so a queued timeout can still invoke `callbackRef.current` after unmount [E: site/src/hooks/debounce.ts:35-82 · useDebouncedFunction].
2. **`useAIGatewayEnabled` defaults to `true` when metadata is missing**: `metadata["ai-gateway-enabled"].value ?? true` enables AI Gateway client-side if the `<meta property="ai-gateway-enabled">` tag is absent or failed to parse [E: site/src/hooks/useEmbeddedMetadata.ts:257-260 · useAIGatewayEnabled].
3. **`useExternalAuth` resets 60-second timeouts for all polling providers whenever any provider state changes**: Because `[pollingState]` is the `useEffect` dependency, starting or finishing polling for one provider clears and restarts the 60s abandonment timers for every other currently polling provider [E: site/src/hooks/useExternalAuth.ts:50-72 · useExternalAuth].
4. **`useSearchParamsKey` and `usePaginatedQuery` mutate `URLSearchParams` in place**: `useSearchParamsKey` calls `searchParams.set`/`delete` directly on `innerSearchParams` or caller-provided `searchParams` (`usePaginatedQuery` likewise mutates `outerSearchParams`), whereas `usePagination` clones with `new URLSearchParams` first [E: site/src/hooks/useSearchParamsKey.ts:32-39 · useSearchParamsKey; site/src/hooks/usePaginatedQuery.ts:249-296 · usePaginatedQuery; site/src/hooks/usePagination.ts:38-40 · usePagination].
5. **`useClickable` does not call `event.preventDefault()` on Space/Enter and overrides `<tr>` semantics in `useClickableTableRow`**: Pressing Space on a non-button `<div>`/`<tr>` scrolls the page before `onKeyUp` fires, and `useClickableTableRow` explicitly documents critical axe violations from setting `role="button"` on `<tr>` [E: site/src/hooks/useClickable.ts:66-83 · useClickable; site/src/hooks/useClickableTableRow.ts:1-15 · useClickableTableRow].
6. **`usePaginatedQuery` `pageIsEmpty` heuristic assumes top-level array fields**: `!Object.values(query.data).some((v) => Array.isArray(v) && v.length > 0)` treats any `PaginatedData` object without a non-empty top-level array property as empty, which forces `totalPages = Math.ceil(count / limit)` even if items live under a nested field [E: site/src/hooks/usePaginatedQuery.ts:180-185 · usePaginatedQuery].
7. **`useWorkspaceBuildLogs` retains stale logs when `enabled` flips to `false` and omits error state**: Disabling the hook closes the WebSocket without clearing `logs`, and `onError` only emits a toast [E: site/src/hooks/useWorkspaceBuildLogs.ts:14-37 · useWorkspaceBuildLogs].
8. **`useClipboard.simulateClipboardWrite` lacks `try/finally` DOM cleanup and `useWindowSize` lacks SSR guards**: If `dummyInput.focus()` or `select()` throws, `<input data-testid="http-fallback">` stays in the DOM; `useWindowSize` accesses `window.innerWidth` unconditionally during render [E: site/src/hooks/useClipboard.ts:172-197 · simulateClipboardWrite; site/src/hooks/useWindowSize.ts:3-6 · useWindowSize].
9. **Over half of hook source files lack unit tests**: 8 of 15 source files (`useAuthenticated`, `useExternalAuth`, `useMediaQuery`, `usePagination`, `useTime`, `useUnsavedChangesPrompt`, `useWindowSize`, `useWorkspaceBuildLogs`) have no test files in `site/src/hooks/` [E: site/src/hooks/useTime.ts:21-43 · useTime; site/src/hooks/useUnsavedChangesPrompt.ts:17-43 · useUnsavedChangesPrompt].

## Doc discrepancies

- `usePaginatedQuery.ts` comment at line 491 says "Three properties are stripped from it" and then lists four (`keepPreviousData`, `queryFn`, `queryKey`, `onSuccess/onError`), while the `Omit` type strips five keys (`"keepPreviousData" | "queryKey" | "queryFn" | "onSuccess" | "onError"`) [E: site/src/hooks/usePaginatedQuery.ts:491-508 · BasePaginationOptions].
- `useUnsavedChangesPrompt.ts` comment at line 24 says "Older browsers also require a return value to trigger the prompt" and returns `""` from an `addEventListener("beforeunload", ...)` listener, whereas legacy browsers read `event.returnValue`, not the `addEventListener` callback's return value [E: site/src/hooks/useUnsavedChangesPrompt.ts:22-26 · useUnsavedChangesPrompt].

## Completeness

- Total files in module: `22` (`22` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `22 / 22` (`3,510 / 3,510` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/src/hooks/debounce.test.ts` | TEST | FULL | 230 | 230 | Tests for `useDebouncedValue`, `useDebouncedFunction` |
| `site/src/hooks/debounce.ts` | SOURCE | FULL | 115 | 115 | `useDebouncedFunction`, `useDebouncedValue` |
| `site/src/hooks/useAuthenticated.ts` | SOURCE | FULL | 29 | 29 | `useAuthenticated` auth context assertion |
| `site/src/hooks/useClickable.test.tsx` | TEST | FULL | 182 | 182 | Keyboard, portal, and role tests for `useClickable` |
| `site/src/hooks/useClickable.ts` | SOURCE | FULL | 85 | 85 | `useClickable`, `isFromPortal` |
| `site/src/hooks/useClickableTableRow.test.tsx` | TEST | FULL | 72 | 72 | Portal double-click and middle-click tests |
| `site/src/hooks/useClickableTableRow.ts` | SOURCE | FULL | 87 | 87 | `useClickableTableRow` |
| `site/src/hooks/useClipboard.test.tsx` | TEST | FULL | 419 | 419 | Secure and insecure clipboard lifecycle tests |
| `site/src/hooks/useClipboard.ts` | SOURCE | FULL | 198 | 198 | `useClipboard` with `execCommand` fallback |
| `site/src/hooks/useEmbeddedMetadata.test.ts` | TEST | FULL | 318 | 318 | `MetadataManager` and `useEmbeddedMetadata` tests |
| `site/src/hooks/useEmbeddedMetadata.ts` | SOURCE | FULL | 260 | 260 | `MetadataManager`, `useEmbeddedMetadata`, `useAIGatewayEnabled` |
| `site/src/hooks/useExternalAuth.ts` | SOURCE | FULL | 82 | 82 | `useExternalAuth` 1s polling + 60s timeout |
| `site/src/hooks/useMediaQuery.ts` | SOURCE | FULL | 22 | 22 | `useMediaQuery` via `useSyncExternalStore` |
| `site/src/hooks/usePaginatedQuery.test.ts` | TEST | FULL | 523 | 523 | Pagination, prefetch, redirect, count-cap, error tests |
| `site/src/hooks/usePaginatedQuery.ts` | SOURCE | FULL | 516 | 516 | `usePaginatedQuery` React Query + URL pagination |
| `site/src/hooks/usePagination.ts` | SOURCE | FULL | 43 | 43 | `usePagination` URL param pagination helper |
| `site/src/hooks/useSearchParamsKey.test.ts` | TEST | FULL | 134 | 134 | `useSearchParamsKey` tests |
| `site/src/hooks/useSearchParamsKey.ts` | SOURCE | FULL | 41 | 41 | `useSearchParamsKey` |
| `site/src/hooks/useTime.ts` | SOURCE | FULL | 43 | 43 | `useTime` interval re-evaluator |
| `site/src/hooks/useUnsavedChangesPrompt.ts` | SOURCE | FULL | 43 | 43 | `useUnsavedChangesPrompt` (`beforeunload` + `useBlocker`) |
| `site/src/hooks/useWindowSize.ts` | SOURCE | FULL | 23 | 23 | `useWindowSize` |
| `site/src/hooks/useWorkspaceBuildLogs.ts` | SOURCE | FULL | 45 | 45 | `useWorkspaceBuildLogs` WebSocket log hook |
