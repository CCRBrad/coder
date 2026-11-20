# Module Dossier: `site-testHelpers`

Pack version: 1 | Generated: 2026-11-20T17:46:00Z | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: `site-root`, `site-contexts`, `site-hooks`, `site-storybook`, `site-utils`

## Purpose

Provides shared Vitest and Storybook test infrastructure for the React frontend (`site/src/`). It includes a comprehensive catalog of static API entity fixtures (`entities.ts`, `chatEntities.ts`, `chatModels.ts`, `acp.ts`, `skills.ts`, `users.ts`, `files.ts`), default Mock Service Worker (MSW) REST handlers and Node server wiring (`handlers.ts`, `server.ts`, `templateFiles.tar`), React Testing Library and React Router render/hook harnesses (`renderHelpers.tsx`, `hooks.tsx`), Storybook provider/WebSocket decorators and Pixel snapshot viewport presets (`storybook.tsx`, `pixel.ts`), parameter form assertion helpers (`parameters.ts`), and controllable browser API stubs (`websockets.ts`, `resizeObserver.ts`, `matchMedia.ts`, `localStorage.ts`, `messageScrollerLayout.tsx`, `deferred.ts`) [E: site/src/testHelpers/entities.ts:15-55 · MockOrganization; site/src/testHelpers/handlers.ts:14-464 · handlers; site/src/testHelpers/renderHelpers.tsx:27-116 · renderWithAuth; site/src/testHelpers/storybook.tsx:28-245 · withDashboardProvider].

## Public interface

- **Entity & Domain Fixtures (`entities.ts`, `chatEntities.ts`, `chatModels.ts`, `acp.ts`, `skills.ts`, `users.ts`, `files.ts`)**:
  - Core entities (`entities.ts`): 130+ exported fixtures spanning organizations, roles/permissions (`MockPermissions`, `MockNoPermissions`, `MockOrganizationPermissions`, `MockNoOrganizationPermissions`, `assignableRole`), users, user secrets, provisioners/jobs, templates/versions/examples/file trees, workspace agents/resources/builds/states, parameters/dynamic parameters, external auth, OAuth2 provider apps/settings/secrets, audit/connection logs, IDP sync settings, groups/ACLs, licenses, healthcheck reports, notifications, devcontainers, AI Bridge sessions/threads/firewall logs, AI providers, AI spend reports, AI gateway keys, plus `mockApiError` and `createTimestamp` [E: site/src/testHelpers/entities.ts:503-512 · assignableRole; site/src/testHelpers/entities.ts:2776-2790 · mockApiError; site/src/testHelpers/entities.ts:5523-5528 · createTimestamp].
  - Chat, ACP, models, skills, users, files: `MOCK_TIMESTAMP`, `MockChat`, `mockChatCost`, `MockChatContext*`, `MockAdvisorConfig`, `MockMCPServerConfig`, `MockChatMessage`, `MockChatFileMetadata`, `MockChatAttachment`, `MockChatCompactionMessage`, `MockChatQueuedMessage*`, `MockChatDiffStatus` (`chatEntities.ts`); `MockChatModel`, `MockCompactionChatModel`, `MockComputerUseChatModel`, `MockDefaultChatModel`, `MockPersonal*`, `MockChatProviderConfig`, `MockChatModelProviderDescriptor`, `MockUnsetUserChatPersonalModelOverrides`, `MockGPT5*ModelPrice` (`chatModels.ts`); `MockACP*` (`acp.ts`); `MockSkill`, `MockSkills`, `MockDisabledSkill`, `MockOrganizationSkillSettings`, `MockOrganizationSkillPreferences` (`skills.ts`); 25 deterministic `MockUsers` (`users.ts`); `createMockFile`, `MockPngBase64` (`files.ts`) [E: site/src/testHelpers/chatEntities.ts:18-51 · MockChat; site/src/testHelpers/chatModels.ts:13-179 · MockChatModel; site/src/testHelpers/acp.ts:3-118 · MockACPWaitResult; site/src/testHelpers/skills.ts:8-51 · MockSkills; site/src/testHelpers/users.ts:118-571 · MockUsers; site/src/testHelpers/files.ts:1-6 · createMockFile].
- **MSW Server & Handlers (`handlers.ts`, `server.ts`, `templateFiles.tar`)**:
  - `handlers` (70+ default REST handlers under `/api/v2/*`, serving static entities and `templateFiles.tar` for `GET /api/v2/files/:fileId`) and `server` (`setupServer(...handlers)`) [E: site/src/testHelpers/handlers.ts:14-464 · handlers; site/src/testHelpers/server.ts:1-5 · server].
- **React & Router Testing Helpers (`renderHelpers.tsx`, `hooks.tsx`, `parameters.ts`, `deferred.ts`)**:
  - `createTestQueryClient`, `renderWithRouter`, `render`, `RenderWithAuthOptions`, `renderWithAuth`, `renderWithTemplateSettingsLayout`, `renderWithWorkspaceSettingsLayout`, `renderWithOrganizationSettingsLayout`, `waitForLoaderToBeRemoved`, `renderComponent` [E: site/src/testHelpers/renderHelpers.tsx:27-248 · renderWithAuth].
  - `renderHookWithAuth`, `GetLocationSnapshot` [E: site/src/testHelpers/hooks.tsx:29-184 · renderHookWithAuth].
  - `isBuildParameter`, `checkParameters`, `editParameters`, `Deferred`, `createDeferred` [E: site/src/testHelpers/parameters.ts:12-90 · checkParameters; site/src/testHelpers/deferred.ts:1-15 · createDeferred].
- **Browser API Stubs & Layout Harnesses (`websockets.ts`, `resizeObserver.ts`, `matchMedia.ts`, `localStorage.ts`, `messageScrollerLayout.tsx`)**:
  - `createMockWebSocket`, `mockDynamicParameterWebSocket`, `MockWebSocket`, `MockWebSocketServer` [E: site/src/testHelpers/websockets.ts:7-195 · createMockWebSocket].
  - `MockResizeObserver` (`instances`, `reset`, `getLast`, `simulateResize`) [E: site/src/testHelpers/resizeObserver.ts:15-54 · MockResizeObserver].
  - `setupMatchMedia(initialMatches)` returning `{ setMatches, restore }` [E: site/src/testHelpers/matchMedia.ts:15-70 · setupMatchMedia].
  - `setupMessageScrollerLayout`, `renderTranscript`, `flushLayout`, `visibleRowsAfterLayout`, `currentVisibleRows`, `viewport`, `isViewport`, `row`, `history`, `prompt`, `nextRow`, `VIEWPORT_WIDTH`, `SCROLLBAR_WIDTH` [E: site/src/testHelpers/messageScrollerLayout.tsx:13-205 · setupMessageScrollerLayout].
  - `localStorage.ts` installs a `Map`-backed `Storage` mock onto `globalThis.localStorage` as a side-effect import [E: site/src/testHelpers/localStorage.ts:1-37 · localStorageMock].
- **Storybook & Pixel Helpers (`storybook.tsx`, `pixel.ts`)**:
  - `withDashboardProvider`, `withWebSocket`, `withDesktopViewport`, `withAuthProvider`, `withToaster`, `withOrganizationSettingsProvider`, `withProxyProvider` [E: site/src/testHelpers/storybook.tsx:28-245 · withDashboardProvider].
  - `pixelWithTablet`, `pixelWithDesktop`, `pixelWithPhone` [E: site/src/testHelpers/pixel.ts:5-15 · pixelWithTablet].

## Internal structure and key flows

1. **Authenticated Render & Hook Harness (`renderHelpers.tsx`, `hooks.tsx`)**:
   - `createTestQueryClient` configures React Query with `retry: false`, `gcTime: 0`, `refetchOnWindowFocus: false`, and `networkMode: "offlineFirst"` for isolated test runs [E: site/src/testHelpers/renderHelpers.tsx:27-38 · createTestQueryClient].
   - `renderWithAuth` and layout variants (`renderWithTemplateSettingsLayout`, `renderWithWorkspaceSettingsLayout`, `renderWithOrganizationSettingsLayout`) mount `<RequireAuth>` and layout routes inside `createMemoryRouter` wrapped in `<AppProviders>` [E: site/src/testHelpers/renderHelpers.tsx:89-227 · renderWithAuth].
   - `renderHookWithAuth` bridges `renderHook` through React Router's `<RouterProvider>` (which rejects children and memoizes on the router reference) by injecting `currentRenderHookChildren` into an `<InitialRoute>` component with a `useReducer` force-rerender callback and a `<LocationLeaker>` capturing `useLocation()` [E: site/src/testHelpers/hooks.tsx:65-184 · renderHookWithAuth].
2. **MSW Default Network Layer (`handlers.ts`, `server.ts`, `templateFiles.tar`)**:
   - `handlers.ts` wires `/api/v2/authcheck` to approve every key in `permissionChecks` plus `canUpdateTemplate` and `updateWorkspace`, handles dynamic build transitions (`start`, `stop`, `delete`), filters `/api/v2/audit` on `q`, simulates CRUD on user secrets, and reads `templateFiles.tar` synchronously via `node:fs` for `/api/v2/files/:fileId` [E: site/src/testHelpers/handlers.ts:221-278 · handlers; site/src/testHelpers/handlers.ts:312-365 · handlers; site/src/testHelpers/handlers.ts:425-431 · handlers].
3. **Message Scroller jsdom Layout Simulation (`messageScrollerLayout.tsx`, `resizeObserver.ts`)**:
   - Because jsdom has no layout engine, `setupMessageScrollerLayout` stubs `Element.prototype.scrollTo`, `clientHeight`, `clientWidth`, `offsetWidth`, `scrollHeight`, `scrollTop` (clamped with Chromium-like shrink-anchoring semantics), `getBoundingClientRect` (stacking rows by `data-height` / inline style), `ResizeObserver` (`MockResizeObserver`), and `requestAnimationFrame` (`setTimeout(..., 16)` to avoid jsdom fake-timer RAF stalls) [E: site/src/testHelpers/messageScrollerLayout.tsx:108-205 · setupMessageScrollerLayout].
4. **Controllable WebSocket Doubles (`websockets.ts`, `storybook.tsx`)**:
   - `createMockWebSocket` returns a `[MockWebSocket, MockWebSocketServer]` pair validating `ws://`/`wss://` URLs, deduplicating listeners via `Set`, recording `clientSentData`, and supporting `mockDynamicParameterWebSocket` spying on `API.templateVersionDynamicParameters` [E: site/src/testHelpers/websockets.ts:43-195 · createMockWebSocket].
   - Storybook's `withWebSocket` replaces `window.WebSocket` with a class that delivers either broadcast or URL-substring-routed event lists on a `setTimeout(..., 0)` tick after listener registration [E: site/src/testHelpers/storybook.tsx:92-161 · withWebSocket].

## Dependencies

- Internal: `#/App`, `#/api/api`, `#/api/errors`, `#/api/queries/authCheck`, `#/api/queries/users`, `#/api/typesGenerated`, `#/components/Toaster/Toaster`, `#/components/Tooltip/Tooltip`, `#/contexts/ProxyContext`, `#/contexts/ThemeProvider`, `#/contexts/auth/AuthProvider`, `#/contexts/auth/RequireAuth`, `#/contexts/useProxyLatency`, `#/modules/aiModels/ModelSelector`, `#/modules/dashboard/DashboardLayout`, `#/modules/dashboard/DashboardProvider`, `#/modules/management/DeploymentConfigProvider`, `#/modules/management/OrganizationSettingsLayout`, `#/modules/permissions`, `#/modules/permissions/organizations`, `#/pages/TemplateSettingsPage/TemplateSettingsLayout`, `#/pages/WorkspaceSettingsPage/WorkspaceSettingsLayout`, `#/theme`, `#/utils/OneWayWebSocket`, `#/utils/filetree`, `#/utils/templateVersion`, `#/vendor/message-scroller` [E: site/src/testHelpers/renderHelpers.tsx:12-22 · renderWithAuth; site/src/testHelpers/storybook.tsx:3-17 · withDashboardProvider; site/src/testHelpers/messageScrollerLayout.tsx:4-7 · setupMessageScrollerLayout].
- External / Node: `node:fs`, `node:path`, `@storybook/react-vite`, `@testing-library/react`, `@testing-library/user-event`, `lodash/range`, `msw`, `msw/node`, `react`, `react-query`, `react-router`, `storybook/test`, `vitest` [E: site/src/testHelpers/handlers.ts:1-3 · handlers; site/src/testHelpers/hooks.tsx:1-15 · renderHookWithAuth; site/src/testHelpers/matchMedia.ts:1 · setupMatchMedia; site/src/testHelpers/parameters.ts:1-2 · checkParameters].

## Data

- `site/src/testHelpers/templateFiles.tar`: 10,240-byte binary tar fixture (`BINARY`, `CATALOG`) read synchronously by `handlers.ts` to respond to `GET /api/v2/files/:fileId` [E: site/src/testHelpers/handlers.ts:425-431 · handlers].
- Static mock entity catalogs in `entities.ts`, `chatEntities.ts`, `chatModels.ts`, `acp.ts`, `skills.ts`, and `users.ts` (25 anonymized users) [E: site/src/testHelpers/users.ts:3-118 · MockUsers].

## Configuration

- `pixel.ts` declares viewport overrides (`tablet`/`desktop`, `desktop`, `phone`) that merge onto the global Pixel Storybook snapshot matrix [E: site/src/testHelpers/pixel.ts:1-15 · pixelWithTablet].
- `renderHelpers.tsx` configures React Query `QueryClient` test defaults (`retry: false`, `gcTime: 0`, `refetchOnWindowFocus: false`, `networkMode: "offlineFirst"`) [E: site/src/testHelpers/renderHelpers.tsx:27-38 · createTestQueryClient].

## Side effects

- Importing `localStorage.ts` immediately defines non-writable `globalThis.localStorage` [E: site/src/testHelpers/localStorage.ts:34-37 · localStorageMock].
- `withWebSocket` in `storybook.tsx` mutates `window.WebSocket` globally during story render without restoring it on unmount [E: site/src/testHelpers/storybook.tsx:107-158 · withWebSocket].
- `withAuthProvider` mutates the React Query cache (`setQueryData`) synchronously during component render [E: site/src/testHelpers/storybook.tsx:176-182 · withAuthProvider].
- `setupMessageScrollerLayout` registers Vitest lifecycle hooks (`beforeAll`, `afterAll`, `beforeEach`, `afterEach`) mutating `Element.prototype`, `HTMLElement.prototype`, and globals (`ResizeObserver`, `requestAnimationFrame`, `cancelAnimationFrame`) [E: site/src/testHelpers/messageScrollerLayout.tsx:108-205 · setupMessageScrollerLayout].
- `handlers.ts` performs synchronous filesystem I/O (`fs.readFileSync`) inside the `/api/v2/files/:fileId` handler [E: site/src/testHelpers/handlers.ts:425-431 · handlers].

## Error handling and resilience

- `createMockWebSocket` throws synchronously when given a non-`ws://`/`wss://` URL [E: site/src/testHelpers/websockets.ts:47-49 · createMockWebSocket].
- `MockResizeObserver.getLast` throws when no observer has been constructed [E: site/src/testHelpers/resizeObserver.ts:25-31 · MockResizeObserver.getLast].
- `withAuthProvider` throws when `parameters.user` is missing; `withWebSocket` logs a `console.warn` and renders `<Story />` directly when `parameters.webSocket` is missing [E: site/src/testHelpers/storybook.tsx:98-101 · withWebSocket; site/src/testHelpers/storybook.tsx:173-175 · withAuthProvider].
- `checkParameters` and `editParameters` throw on unimplemented `form_type` values [E: site/src/testHelpers/parameters.ts:54-56 · checkParameters; site/src/testHelpers/parameters.ts:86-88 · editParameters].

## Tests

- `websockets.test.ts` (186 lines): unit-tests `createMockWebSocket` protocol validation, server-to-socket event publishing (`open`, `error`, `message`, `close`), JSON payloads, listener deduplication, `removeEventListener`, post-`close()` inertness, and `clientSentData` tracking [E: site/src/testHelpers/websockets.test.ts:3-186 · createMockWebSocket].
- No unit tests exist within `site/src/testHelpers/` for `localStorage.ts`, `handlers.ts`, `hooks.tsx`, `renderHelpers.tsx`, `parameters.ts`, `matchMedia.ts`, `resizeObserver.ts`, `messageScrollerLayout.tsx`, or `storybook.tsx`.

## Features implemented here

- Frontend unit-test and Storybook mocking layer: complete Coder API mock fixtures, MSW HTTP server, authenticated React Router/Query test wrappers, controlled WebSocket/ResizeObserver/matchMedia/localStorage/scroller doubles, and Pixel visual-regression presets [E: site/src/testHelpers/handlers.ts:14-464 · handlers; site/src/testHelpers/renderHelpers.tsx:89-116 · renderWithAuth; site/src/testHelpers/websockets.ts:43-168 · createMockWebSocket].

## Markers

- `// TODO: Validate these values as well, not just that they exist.` in `checkParameters` for `multi-select` and `tag-select` [E: site/src/testHelpers/parameters.ts:46-49 · checkParameters].

## Findings

1. **Bug: `localStorageMock.key(index)` returns values instead of keys and has an off-by-one loop bug**: `key(index)` iterates `store.values()` instead of `store.keys()`, and its loop `for (let i = 1; i < index && !value.done; i++)` returns the 0th entry for both `index = 0` and `index = 1` (and negative indices), shifting all higher indices by 1 [E: site/src/testHelpers/localStorage.ts:22-30 · localStorageMock].
2. **Bug: Two MSW template-version routes in `handlers.ts` are missing leading slashes**: Routes at lines 164 and 170 register `"api/v2/organizations/:organizationId/templates/:templateName/versions/:templateVersionName"` and `".../previous"` without a leading `/`, unlike every other `/api/v2/...` handler, risking silent match failures against root-relative requests [E: site/src/testHelpers/handlers.ts:163-174 · handlers].
3. **Bug: Storybook `withWebSocket` permanently overwrites `window.WebSocket`, drops multiple listeners per event, and leaks timers**: `withWebSocket` assigns `window.WebSocket = class ...` without cleanup/restoration on unmount (leaking into subsequent stories), stores listeners in a `Map<string, CallbackFn>` (silently overwriting prior listeners for the same event type), implements `removeEventListener` and `close` as empty no-ops, and never clears `#callEventsDelay` on `close()` [E: site/src/testHelpers/storybook.tsx:107-158 · withWebSocket].
4. **Bug: `createMockWebSocket` never updates `readyState` to `CLOSED` (`3`) or enforces close-state transitions symmetrically**: `mockSocket.close()` sets `isOpen = false` while leaving `readyState` at `0`/`1`, and `publisher.publishClose(event)` fires `close` listeners without setting `isOpen = false` or `readyState = 3`; additionally `onopen`/`onmessage`/`onerror`/`onclose` handler properties are never invoked [E: site/src/testHelpers/websockets.ts:55-56 · createMockWebSocket; site/src/testHelpers/websockets.ts:115-117 · createMockWebSocket; site/src/testHelpers/websockets.ts:157-164 · createMockWebSocket].
5. **Bug: `renderHookWithAuth` `rerender` breaks on parameterized route patterns and stable return values**: `rerender` returns early whenever `currentLocation.pathname !== path` (always true when `path` contains params such as `"/workspaces/:id"` and `route` is `"/workspaces/123"`), and waits on `expect(result.current).not.toBe(resultSnapshot)` (which times out if a hook returns a primitive or referentially memoized value) [E: site/src/testHelpers/hooks.tsx:165-175 · renderHookWithAuth].
6. **Bug: `setupMatchMedia` dispatches plain `Event("change")` instead of `MediaQueryListEvent`**: Listeners inspecting `event.matches` or `event.media` receive `undefined`; `addEventListener`/`removeEventListener` also ignore the event `type` parameter and `onchange` is never invoked [E: site/src/testHelpers/matchMedia.ts:38-67 · setupMatchMedia].
7. **Bug/Data Integrity: Duplicate IDs and non-deterministic timestamps in `entities.ts`**:
   - `MockTokens` gives both tokens identical `id: "tBoVE3dqLl"`, `MockLicenseResponse` gives all 5 entries identical `id: 1` and `uuid: "1"`, and `MockHealth.provisioner_daemons.items` reuses `id: "e455b582-ac04-4323-9ad6-ab71301fa006"` for both `"ok"` and `"unhappy"` daemons (React key collision hazards) [E: site/src/testHelpers/entities.ts:81-114 · MockTokens; site/src/testHelpers/entities.ts:4057-4130 · MockLicenseResponse; site/src/testHelpers/entities.ts:4823-4911 · MockHealth].
   - `MockWorkspaceProxies`, `MockProxyLatencies`, `MockProvisioner`, `MockDormantWorkspace`, `MockDormantOutdatedWorkspace`, and `MockNotification` evaluate `new Date()` at module import time, introducing snapshot non-determinism [E: site/src/testHelpers/entities.ts:126-237 · MockWorkspaceProxies; site/src/testHelpers/entities.ts:788 · MockProvisioner; site/src/testHelpers/entities.ts:1890-1898 · MockDormantWorkspace; site/src/testHelpers/entities.ts:5392-5396 · mockTwoDaysAgo].
   - `MockOrganizationMember` mixes `MockUserOwner` identity fields with `MockUserMember` timestamps/status/login_type; `MockBuildInfo.dashboard_url` is malformed (`"https:///mock-url"`); `MockRole2WithOrgPermissions` duplicates `name: "my-role-1"` [E: site/src/testHelpers/entities.ts:244 · MockBuildInfo; site/src/testHelpers/entities.ts:485-499 · MockRole2WithOrgPermissions; site/src/testHelpers/entities.ts:713-730 · MockOrganizationMember].
8. **Debt: Incomplete parameter helpers, React-render side effects, and dead fixtures**:
   - `checkParameters` silently skips value verification for `multi-select` and `tag-select`, while `editParameters` only handles `input` and constructs an unescaped `new RegExp(label, "i")` [E: site/src/testHelpers/parameters.ts:46-53 · checkParameters; site/src/testHelpers/parameters.ts:75-88 · editParameters].
   - `withAuthProvider` calls `queryClient.setQueryData` during render; `setupMessageScrollerLayout` leaves module-level `visibleRows` unreset across tests and unconditionally deletes `Element.prototype.scrollTo` in `afterAll`; `entities.ts` retains 9 unused underscore-prefixed fixtures (`_MockPskProvisioner`, `_MockKeyProvisioner`, `_MockProvisioner2`, `_MockTemplateVersionFiles`, `_MockWorkspaceAutostartDisabled`, `_MockWorkspacesResponseWithDeletions`, `_MockEntitlementsWithWarnings`, `_MockEntitlementsWithUserLimit`, `_MockAuditOauthConvert`) [E: site/src/testHelpers/storybook.tsx:176-182 · withAuthProvider; site/src/testHelpers/messageScrollerLayout.tsx:49-56 · currentVisibleRows; site/src/testHelpers/messageScrollerLayout.tsx:123-125 · setupMessageScrollerLayout; site/src/testHelpers/entities.ts:803-827 · _MockPskProvisioner; site/src/testHelpers/entities.ts:2821-2905 · _MockEntitlementsWithWarnings].
   - `entities.ts` casts `null` and partial settings objects onto `TypesGen.AIProviderSettings` via `as unknown as TypesGen.AIProviderSettings` in 4 AI provider mocks [E: site/src/testHelpers/entities.ts:5688 · MockAIProviderOpenAI; site/src/testHelpers/entities.ts:5702 · MockAIProviderAnthropic; site/src/testHelpers/entities.ts:5728 · MockAIProviderBedrock; site/src/testHelpers/entities.ts:5782 · MockAIProviderCopilot].

## Doc discrepancies

- `site/src/testHelpers/storybook.tsx` comment block on `withWebSocket` uses Unicode em dashes (U+2014) in repository source comments (`Array` / `Record keyed by URL substring` format descriptions), violating the repository style guideline prohibiting em dashes in code comments [E: site/src/testHelpers/storybook.tsx:81-91 · withWebSocket].
- `site/src/testHelpers/entities.ts` has `MockTemplateExample` with `id: "aws-windows"` and `url: ".../aws-windows"`, but its `name`, `description`, and `markdown` describe Linux on AWS ECS (`# aws-ecs`) [E: site/src/testHelpers/entities.ts:3459-3468 · MockTemplateExample].
- `site/src/testHelpers/entities.ts` contains minor typos in fixture strings: `"shutdownup-script"` (lines 1443, 1454), `"Sau Paulo"` (line 4787), and extra closing brace `"{target}}"` in `_MockAuditOauthConvert` (line 3074) [E: site/src/testHelpers/entities.ts:1443-1454 · MockWorkspaceAgentShutdownTimeout; site/src/testHelpers/entities.ts:3074 · _MockAuditOauthConvert; site/src/testHelpers/entities.ts:4787 · MockHealth].

## Completeness

- Total files in module: `22` (`21` `FULL`, `0` `STRUCTURED`, `1` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `21 / 21` (`9,114 / 9,114` lines).
- CATALOG files verified by metadata: `1 / 1` (`site/src/testHelpers/templateFiles.tar`, 10,240 bytes).

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `site/src/testHelpers/acp.ts` | 118 | 118 | SOURCE | FULL | Mock ACP spawn/session args, transcripts, streaming deltas, wait results, and expired-login error fixtures |
| `site/src/testHelpers/chatEntities.ts` | 294 | 294 | SOURCE | FULL | Chat, cost, workspace context/ACP harness states, advisor/MCP configs, messages, attachments, compaction, queue, and diff fixtures |
| `site/src/testHelpers/chatModels.ts` | 179 | 179 | SOURCE | FULL | Chat model, provider config/descriptor, personal model override, selector option, and model pricing fixtures |
| `site/src/testHelpers/deferred.ts` | 15 | 15 | SOURCE | FULL | Generic `Deferred<T>` and `createDeferred<T>()` externally resolvable promise helper |
| `site/src/testHelpers/entities.ts` | 5853 | 5853 | SOURCE | FULL | Comprehensive catalog of 130+ Coder API entity mocks plus `assignableRole`, `mockApiError`, and `createTimestamp` |
| `site/src/testHelpers/files.ts` | 6 | 6 | SOURCE | FULL | `createMockFile` helper and 1x1 coral PNG base64 fixture (`MockPngBase64`) |
| `site/src/testHelpers/handlers.ts` | 493 | 493 | SOURCE | FULL | Default MSW REST request handlers for `/api/v2/*` endpoints and `templateFiles.tar` file download |
| `site/src/testHelpers/hooks.tsx` | 184 | 184 | SOURCE | FULL | `renderHookWithAuth` harness bridging RTL `renderHook` through `AppProviders`, `RequireAuth`, and `RouterProvider` |
| `site/src/testHelpers/localStorage.ts` | 37 | 37 | SOURCE | FULL | Side-effecting `Map`-backed `Storage` mock installed on `globalThis.localStorage` |
| `site/src/testHelpers/matchMedia.ts` | 70 | 70 | SOURCE | FULL | Story-only `setupMatchMedia` stub delegating unconfigured queries to real `window.matchMedia` |
| `site/src/testHelpers/messageScrollerLayout.tsx` | 205 | 205 | SOURCE | FULL | jsdom geometry/scroll/RAF/ResizeObserver simulation and `renderTranscript` helper for `MessageScroller` tests |
| `site/src/testHelpers/parameters.ts` | 90 | 90 | SOURCE | FULL | `isBuildParameter`, `checkParameters`, and `editParameters` DOM form helpers for workspace parameters |
| `site/src/testHelpers/pixel.ts` | 15 | 15 | SOURCE | FULL | Pixel Storybook viewport preset overrides (`pixelWithTablet`, `pixelWithDesktop`, `pixelWithPhone`) |
| `site/src/testHelpers/renderHelpers.tsx` | 248 | 248 | SOURCE | FULL | `createTestQueryClient`, `render`, `renderWithRouter`, `renderWithAuth`, layout renderers, `waitForLoaderToBeRemoved`, and `renderComponent` |
| `site/src/testHelpers/resizeObserver.ts` | 54 | 54 | SOURCE | FULL | Controllable `MockResizeObserver` class tracking instances and triggering resize callbacks |
| `site/src/testHelpers/server.ts` | 5 | 5 | SOURCE | FULL | Exports Node MSW server (`setupServer(...handlers)`) |
| `site/src/testHelpers/skills.ts` | 51 | 51 | SOURCE | FULL | Skill metadata and organization skill settings/preferences fixtures |
| `site/src/testHelpers/storybook.tsx` | 245 | 245 | SOURCE | FULL | Storybook decorators (`withDashboardProvider`, `withWebSocket`, `withDesktopViewport`, `withAuthProvider`, `withToaster`, `withOrganizationSettingsProvider`, `withProxyProvider`) |
| `site/src/testHelpers/templateFiles.tar` | 0 | 0 | BINARY | CATALOG | 10,240-byte tar archive fixture served by MSW `GET /api/v2/files/:fileId` |
| `site/src/testHelpers/users.ts` | 571 | 571 | SOURCE | FULL | 25 deterministic anonymized `MockUsers` fixtures for pagination and snapshot tests |
| `site/src/testHelpers/websockets.test.ts` | 186 | 186 | TEST | FULL | Vitest unit tests covering `createMockWebSocket` validation, events, deduplication, unsubscription, close, and sent data |
| `site/src/testHelpers/websockets.ts` | 195 | 195 | SOURCE | FULL | `createMockWebSocket` controllable `[socket, server]` test double and `mockDynamicParameterWebSocket` helper |
