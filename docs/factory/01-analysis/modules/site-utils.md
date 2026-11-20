# Module Dossier: `site-utils`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-utils`

## Purpose

The `site/src/utils` module provides pure client-side utilities, formatting/validation helpers, browser infrastructure wrappers, and archive/filetree engines for the Coder web dashboard: one-way JSON WebSockets and backoff-reconnecting sockets (`OneWayWebSocket.ts`, `reconnectingWebSocket.ts`), USTAR tar reading/writing and immutable template file trees (`tar.ts`, `filetree.ts`, `templateVersion.ts`), form/Yup validation (`formUtils.ts`), security sanitization (`redirect.ts`, `externalImageSources.ts`, `invisibleUnicode.ts`), AI budget/currency and text helpers (`budget.ts`, `currency.ts`, `aiProviders.ts`, `text.ts`), workspace/schedule/port-forwarding/terminal helpers (`workspace.tsx`, `schedule.tsx`, `portForward.ts`, `terminal.ts`), and runtime metadata/chunk-reload/telemetry helpers (`appearance.ts`, `buildInfo.ts`, `docs.ts`, `staleChunkReload.ts`, `telemetry.ts`) [E: site/src/utils/OneWayWebSocket.ts:81-226 · OneWayWebSocket; site/src/utils/reconnectingWebSocket.ts:208-294 · createReconnectingWebSocket; site/src/utils/tar.ts:42-340 · TarReader; site/src/utils/redirect.ts:35-48 · sanitizeRedirect].

## Public interface

- **WebSockets (`OneWayWebSocket.ts`, `reconnectingWebSocket.ts`)**:
  - `WebSocketEventType`, `OneWayMessageEvent<TData>`, `OneWayWebSocketApi<TData>`, `OneWayWebSocket` [E: site/src/utils/OneWayWebSocket.ts:21-226 · OneWayWebSocket].
  - `ReconnectSchedule`, `createReconnectingWebSocket(options)` [E: site/src/utils/reconnectingWebSocket.ts:53-294 · createReconnectingWebSocket].
- **Templates, Files & Tar Archives (`filetree.ts`, `tar.ts`, `templateVersion.ts`, `starterTemplates.ts`, `richParameters.ts`)**:
  - `FileTree`, `createFile`, `validatePath`, `updateFile`, `existsFile`, `removeFile`, `moveFile`, `getFileContent`, `getFileText`, `isFolder`, `traverse` [E: site/src/utils/filetree.ts:6-110 · createFile].
  - `TarFileTypeCodes`, `ITarFileInfo`, `TarReader`, `TarWriter` [E: site/src/utils/tar.ts:5-340 · TarWriter].
  - `TemplateVersionFiles`, `getTemplateVersionFiles`, `createTemplateVersionFileTree` [E: site/src/utils/templateVersion.ts:7-40 · getTemplateVersionFiles].
  - `StarterTemplatesByTag`, `getTemplatesByTag`, `AutofillBuildParameter` [E: site/src/utils/starterTemplates.ts:3-22 · getTemplatesByTag; site/src/utils/richParameters.ts:7-9 · AutofillBuildParameter].
- **Workspaces, Schedules, Port Forwarding & Terminal (`workspace.tsx`, `schedule.tsx`, `portForward.ts`, `terminal.ts`, `provisionerJob.ts`, `dormant.ts`, `templates.ts`)**:
  - `getDisplayWorkspaceBuildInitiatedBy`, `systemBuildReasons`, `legacySystemBuildReasons`, `getBuildReasonLabel`, `displayWorkspaceBuildDuration`, `agentVersionStatus`, `getDisplayVersionStatus`, `isWorkspaceOn`, `defaultWorkspaceExtension`, `getDisplayWorkspaceTemplateName`, `DisplayWorkspaceStatusType`, `getDisplayWorkspaceStatus`, `getWorkspaceAgents`, `findWorkspaceAgent`, `getMatchingAgentOrFirst`, `mustUpdateWorkspace`, `getResourceIconPath`, `lastUsedMessage` [E: site/src/utils/workspace.tsx:24-347 · getDisplayWorkspaceStatus].
  - `stripTimezone`, `extractTimezone`, `autostartDisplay`, `autostopDisplay`, `deadlineExtensionMin`, `deadlineExtensionMax`, `getMaxDeadline`, `getMinDeadline`, `getDeadline`, `getMaxDeadlineChange`, `validTime`, `timeToCron`, `quietHoursDisplay`, `TemplateAutostartRequirementDaysValue`, `TemplateAutostopRequirementDaysValue`, `sortedDays`, `calculateAutostopRequirementDaysValue` [E: site/src/utils/schedule.tsx:36-340 · autostopDisplay].
  - `resolveLocalhostPort`, `portForwardURL`, `rewriteLocalhostURL`, `openMaybePortForwardedURL`, `saveWorkspaceListeningPortsProtocol`, `getWorkspaceListeningPortsProtocol` [E: site/src/utils/portForward.ts:15-141 · portForwardURL].
  - `terminalWebsocketUrl`, `getPendingStatusLabel`, `displayDormantDeletion`, `formatTemplateActiveDevelopers`, `formatTemplateActiveDevelopersLabel`, `formatTemplateBuildTime` [E: site/src/utils/terminal.ts:3-54 · terminalWebsocketUrl; site/src/utils/dormant.ts:14-28 · displayDormantDeletion; site/src/utils/templates.ts:8-25 · formatTemplateBuildTime].
- **Security, Forms, Formatting & Metadata (`redirect.ts`, `externalImageSources.ts`, `invisibleUnicode.ts`, `formUtils.ts`, `budget.ts`, `currency.ts`, `aiProviders.ts`, `colors.ts`, `text.ts`, `time.ts`, `timeZones.ts`, `buildInfo.ts`, `docs.ts`, `appearance.ts`, `deployOptions.ts`, `latency.ts`, `http.ts`, `mobile.ts`, `platform.ts`, `random.ts`, `uuid.ts`, `uri.ts`, `page.ts`, `filters.ts`, `paginateItems.ts`, `fileSize.ts`, `createDayString.ts`, `delay.ts`, `staleChunkReload.ts`, `telemetry.ts`)**:
  - `embedRedirect`, `retrieveRedirect`, `sanitizeRedirect`, `isExternalImageSource`, `externalImageHost`, `countInvisibleCharacters`, `sanitizePromptText` [E: site/src/utils/redirect.ts:8-48 · sanitizeRedirect; site/src/utils/externalImageSources.ts:14-49 · isExternalImageSource; site/src/utils/invisibleUnicode.ts:57-88 · sanitizePromptText].
  - `FormHelpers`, `getFormHelpers`, `onChangeTrimmed`, `nameValidator`, `displayNameValidator`, `iconValidator`, `passwordManagerIgnoreProps` [E: site/src/utils/formUtils.ts:25-137 · getFormHelpers].
  - `UsageSeverity`, `formatSpendPeriodLabel`, `getSeverity`, `usageProgressPercentage`, `clampPercentage`, `MICROS_PER_DOLLAR`, `usdBudgetFormatter`, `microsToDollars`, `formatBudgetUSD`, `dollarsToMicros`, `isPositiveFiniteDollarAmount`, `formatCostMicros`, `formatProviderLabel` [E: site/src/utils/budget.ts:6-54 · getSeverity; site/src/utils/currency.ts:1-66 · formatCostMicros; site/src/utils/aiProviders.ts:1-28 · formatProviderLabel].
  - `isHexColor`, `isHslColor`, `readableForegroundColor`, `clampContent`, `exceedsClampThreshold`, `DATE_FORMAT`, `formatDateTime`, `formatDate`, `humanDuration`, `humanDurationShort`, `durationInHours`, `durationInDays`, `suggestedTimeUnit`, `relativeTime`, `shortRelativeTime`, `relativeTimeWithoutSuffix`, `timeFrom`, `addTime`, `subtractTime`, `startOfDay`, `startOfHour`, `daysAgo`, `isAfter`, `timeZones`, `getPreferredTimezone`, `createDayString` [E: site/src/utils/colors.ts:15-73 · isHslColor; site/src/utils/text.ts:5-35 · clampContent; site/src/utils/time.ts:31-198 · shortRelativeTime].
  - `getStaticBuildInfo`, `getPrereleaseFlag`, `docs`, `getApplicationName`, `getLogoURL`, `useDeploymentOptions`, `deploymentGroupHasParent`, `getLatencyColor`, `httpStatusColor`, `mobileViewportMediaQuery`, `isMobileViewport`, `coarsePointerMediaQuery`, `belowMdViewportMediaQuery`, `isBelowMdViewport`, `belowLgViewportMediaQuery`, `isMac`, `isWindows`, `supportsCoderDesktop`, `getOSKey`, `generateUUID`, `generateRandomBase64String`, `generateConnectionSessionId`, `isUUID`, `truncateURI`, `pageTitle`, `prepareQuery`, `paginateItems`, `formatKiB`, `delay`, `registerStaleChunkReload`, `isStaleChunkReloadPending`, `sendDeploymentEvent` [E: site/src/utils/docs.ts:24-47 · docs; site/src/utils/random.ts:6-51 · generateUUID; site/src/utils/staleChunkReload.ts:12-35 · registerStaleChunkReload].

## Internal structure and key flows

1. **WebSocket Wrappers & Reconnection (`OneWayWebSocket.ts`, `reconnectingWebSocket.ts`)**:
   - `OneWayWebSocket` restricts routes to `/api/v2/` or `/api/experimental`, derives `ws:`/`wss:` from `location.protocol`, deduplicates wrapped `message` listeners, parses JSON payloads into `{ sourceEvent, parsedMessage, parseError }`, and removes registered `error` listeners during `close()` to suppress React StrictMode disconnect noise [E: site/src/utils/OneWayWebSocket.ts:91-225 · OneWayWebSocket].
   - `createReconnectingWebSocket` connects immediately, resets `lastReconnectAttempt` on `open`, deduplicates `error`+`close` per socket instance, computes `min(round(min(baseMs * factor^(attempt-1), maxMs) * (1 + offset)), maxMs)` with symmetric jitter (`0.3` default), and returns a `dispose` closure [E: site/src/utils/reconnectingWebSocket.ts:152-293 · createReconnectingWebSocket].
2. **USTAR Tar Engine & Immutable File Tree (`tar.ts`, `filetree.ts`, `templateVersion.ts`)**:
   - `TarReader` parses 512-byte USTAR headers (`name`, `mode`, `size`, `mtime`, `type`, `user`, `group`) and extracts `Blob`/UTF-8 slices; `TarWriter` pads buffers to 10 KiB blocks, computes octal checksums, and writes `ustar`/`00` magic headers [E: site/src/utils/tar.ts:70-339 · TarWriter.write].
   - `filetree.ts` clones trees with `structuredClone` and uses `lodash/{get,has,set,unset}` keyed by `path.split("/")`, while `templateVersion.ts` filters binary files via `isBinaryData` (`getTemplateVersionFiles`) or builds a `FileTree` stripping empty path segments (`createTemplateVersionFileTree`) [E: site/src/utils/filetree.ts:10-109 · createFile; site/src/utils/templateVersion.ts:9-40 · createTemplateVersionFileTree].
3. **Security Hardening (`redirect.ts`, `externalImageSources.ts`, `invisibleUnicode.ts`)**:
   - `sanitizeRedirect` parses `redirectTo` against `location.origin`, takes `url.pathname + url.search`, and re-parses `candidate` against `location.origin` to catch protocol-relative `//` pathnames, backslashes, tabs, and dot-segment traversals (CDM-02-001) [E: site/src/utils/redirect.ts:35-48 · sanitizeRedirect].
   - `isExternalImageSource` blocks backslashes, non-`http:`/`https:`/`data:`/`blob:` schemes, and cross-origin `http(s)` URLs (CDM-02-006) [E: site/src/utils/externalImageSources.ts:14-39 · isExternalImageSource].
   - `countInvisibleCharacters` and `sanitizePromptText` match the backend `coderd/x/chatd/sanitize.go` invisible codepoint set (excluding ZWNJ `U+200C` and astral tag characters), normalizing CRLF/CR, stripping trailing Go whitespace (`\s` + `\u0085`), and collapsing `>=3` newlines to `\n\n` [E: site/src/utils/invisibleUnicode.ts:10-94 · sanitizePromptText].
4. **Terminal & Port Forwarding URLs (`terminal.ts`, `portForward.ts`)**:
   - `terminalWebsocketUrl` constructs `/api/v2/workspaceagents/${agentId}/pty` WebSocket URLs and, when targeting a workspace proxy (`baseUrl` set), fetches `API.issueReconnectingPTYSignedToken` and appends `coder_signed_app_token_23db1dde` [E: site/src/utils/terminal.ts:3-54 · terminalWebsocketUrl].
   - `rewriteLocalhostURL` rewrites `localhost`, `127.0.0.1`, and `0.0.0.0` URLs to `<port>[s]--<agent>--<workspace>--<user>.<proxyHost>` and `openMaybePortForwardedURL` clears `newWindow.opener = null` before setting `location.href` [E: site/src/utils/portForward.ts:25-123 · rewriteLocalhostURL].

## Dependencies

- Internal: `#/api/api` (`API`), `#/api/errors` (`isApiValidationError`, `mapApiErrorToFieldErrors`), `#/api/typesGenerated`, `#/components/{HelpPopover/HelpPopover,Link/Link,Spinner/Spinner}`, `#/modules/templates/TemplateFiles/isBinaryData`, `#/modules/workspaces/activity`, `#/theme/roles`, `#/testHelpers/entities`, `#/testHelpers/websockets` (tests) [E: site/src/utils/formUtils.ts:3 · getFormHelpers; site/src/utils/schedule.tsx:10-13 · autostopDisplay; site/src/utils/terminal.ts:1 · terminalWebsocketUrl; site/src/utils/workspace.tsx:13-14 · getDisplayWorkspaceStatus].
- External: `react`, `react-router` (`Link`), `formik`, `yup`, `dayjs` (with `utc`, `duration`, `relativeTime`, `timezone`, `minMax`), `cron-parser`, `cronstrue`, `humanize-duration`, `color-convert`, `lucide-react`, `semver`, `tzdata`, `lodash/{get,has,set,unset}`, `@storybook/react-vite` & `storybook/actions` (story) [E: site/src/utils/colors.ts:1 · readableForegroundColor; site/src/utils/schedule.tsx:1-8 · autostopDisplay; site/src/utils/time.ts:1-6 · humanDuration; site/src/utils/timeZones.ts:15 · timeZones; site/src/utils/workspace.tsx:1-11 · getDisplayVersionStatus].

## Data

- HTML `<meta>` caches: `buildInfo.ts` caches `meta[property=build-info]` JSON in module-level `CACHED_BUILD_INFO`; `docs.ts` caches `meta[property="docs-url"]` in `CACHED_DOCS_URL`; `appearance.ts` reads `meta[name=application-name]` and `meta[property=logo-url]` [E: site/src/utils/buildInfo.ts:3-24 · getStaticBuildInfo; site/src/utils/docs.ts:22-38 · getBaseDocsURL; site/src/utils/appearance.ts:1-16 · getApplicationName].
- Storage keys: `portForward.ts` persists `listening-ports-protocol-workspace-${workspaceID}` in `localStorage`; `staleChunkReload.ts` stores `preload-reload` epoch timestamp in `sessionStorage` and tracks `reloadPending` in module scope [E: site/src/utils/portForward.ts:125-141 · saveWorkspaceListeningPortsProtocol; site/src/utils/staleChunkReload.ts:1-35 · registerStaleChunkReload].

## Configuration

- Validation constants in `formUtils.ts` (`maxLenName = 32`, `displayNameMaxLength = 64`, `lengthCounterMargin = 30`) mirror `coderd/httpapi/httpapi.go` [E: site/src/utils/formUtils.ts:39-129 · nameValidator].
- Threshold/interval constants: `IMPENDING_DELETION_DISPLAY_THRESHOLD = 14` days (`dormant.ts`), `RELOAD_GUARD_MS = 10_000` ms (`staleChunkReload.ts`), `RECONNECT_BASE_MS = 1_000`, `RECONNECT_MAX_MS = 10_000`, `RECONNECT_FACTOR = 2`, `RECONNECT_JITTER = 0.3` (`reconnectingWebSocket.ts`), `deadlineExtensionMin = 30m`, `deadlineExtensionMax = 24h` (`schedule.tsx`), `MICROS_PER_DOLLAR = 1_000_000` (`currency.ts`), latency thresholds `<150` / `<300` ms (`latency.ts`), and breakpoint queries `639px`/`767px`/`1023px` (`mobile.ts`) [E: site/src/utils/dormant.ts:5 · displayDormantDeletion; site/src/utils/latency.ts:19-24 · getLatencyLevel; site/src/utils/mobile.ts:5-39 · isBelowMdViewport].

## Side effects

- Browser APIs & DOM/navigation: `window.addEventListener("vite:preloadError")` + `location.reload()` (`staleChunkReload.ts`), `navigator.sendBeacon("https://coder.com/api/track-deployment", ...)` (`telemetry.ts`), `window.open()` (`portForward.ts`), `localStorage`/`sessionStorage` reads/writes, `document.querySelector` reads, and `crypto.randomUUID`/`crypto.getRandomValues` (`random.ts`) [E: site/src/utils/telemetry.ts:12-32 · sendDeploymentEvent; site/src/utils/portForward.ts:102-115 · openMaybePortForwardedURL; site/src/utils/staleChunkReload.ts:13-25 · registerStaleChunkReload].
- Network calls: `terminalWebsocketUrl` invokes `API.issueReconnectingPTYSignedToken` when `baseUrl` is truthy [E: site/src/utils/terminal.ts:43-49 · terminalWebsocketUrl].

## Error handling and resilience

- `OneWayWebSocket` catches JSON parse failures per message and delivers `parseError` instead of throwing in event dispatch; `getStaticBuildInfo`, `docs.isURL`, `sanitizeRedirect`, `isExternalImageSource`, `externalImageHost`, and `rewriteLocalhostURL` catch URL/JSON parse errors with safe fallbacks [E: site/src/utils/OneWayWebSocket.ts:162-175 · OneWayWebSocket.addEventListener; site/src/utils/buildInfo.ts:16-20 · getStaticBuildInfo; site/src/utils/externalImageSources.ts:22-26 · isExternalImageSource].
- `filetree.ts` (`createFile`, `moveFile`, `getFileText`), `deployOptions.ts` (`deploymentOptions`), and `schedule.tsx` (`getMaxDeadline`, `timeToCron`) throw explicit `Error`s on invalid inputs; `TarReader.buffer` and `TarWriter.buffer` throw `"Buffer is not set"` when accessed before initialization [E: site/src/utils/filetree.ts:15-84 · moveFile; site/src/utils/deployOptions.ts:14 · deploymentOptions; site/src/utils/tar.ts:50-56 · TarReader.buffer].

## Tests

- 23 unit test files (plus 1 Storybook story `formUtils.stories.tsx`) cover `OneWayWebSocket`, `budget`, `buildInfo`, `colors`, `currency`, `docs`, `dormant`, `externalImageSources`, `fileSize`, `filetree`, `formUtils`, `invisibleUnicode`, `paginateItems`, `platform`, `portForward`, `random`, `reconnectingWebSocket`, `redirect`, `schedule`, `staleChunkReload`, `tar`, `templateVersion`, `terminal`, `text`, `time` (`shortRelativeTime` only), and `workspace` [E: site/src/utils/reconnectingWebSocket.test.ts:54-552 · createReconnectingWebSocket; site/src/utils/redirect.test.ts:52-77 · sanitizeRedirect].
- 19 source files have no tests in `site/src/utils/`: `aiProviders.ts`, `appearance.ts`, `createDayString.ts`, `delay.ts`, `deployOptions.ts`, `filters.ts`, `http.ts`, `latency.ts`, `mobile.ts`, `page.ts`, `provisionerJob.ts`, `richParameters.ts`, `starterTemplates.ts`, `telemetry.ts`, `templates.ts`, `timeZones.ts`, `uri.ts`, `uuid.ts`, plus most functions in `time.ts` and `workspace.tsx` [E: site/src/utils/time.ts:46-198 · formatDateTime; site/src/utils/workspace.tsx:81-347 · lastUsedMessage].

## Features implemented here

- Browser-compatible WebSocket abstractions (one-way JSON framing + jittered exponential-backoff reconnection), in-browser USTAR template tarball read/write and immutable file tree editor, redirect/image/prompt-injection security filters, AI spend/budget formatting, cron/autostop/quiet-hours scheduling display, and workspace/agent status helpers [E: site/src/utils/tar.ts:42-340 · TarReader; site/src/utils/schedule.tsx:81-292 · autostopDisplay; site/src/utils/currency.ts:27-66 · formatCostMicros].

## Markers

- `REMARK` comments in `formUtils.ts:101,107` (sync with `coderd/httpapi/httpapi.go` and `#1756`) and `schedule.tsx:15` (dayjs plugin ordering) [E: site/src/utils/formUtils.ts:101-107 · nameValidator; site/src/utils/schedule.tsx:15-17 · autostopDisplay].
- Security audit references: `Cure53 CDM-02-001` in `redirect.ts:33` and `Cure53 CDM-02-006` in `externalImageSources.ts:4` [E: site/src/utils/redirect.ts:33 · sanitizeRedirect; site/src/utils/externalImageSources.ts:4 · isExternalImageSource].

## Findings

1. **`useDeploymentOptions` passes rest array `names` directly in `useMemo` dependency list**: `names` is created fresh on every render (`...names: string[]`), so `useMemo(() => deploymentOptions(options, ...names), [options, names])` recomputes on every render instead of memoizing [E: site/src/utils/deployOptions.ts:20-25 · useDeploymentOptions].
2. **`portForwardURL` replaces `*` with subdomain unconditionally and reads `window.location.protocol` directly**: `host.replace(/\*/g, subdomain)` replaces all `*` occurrences rather than only wildcard prefix, and `portForwardURL` throws in non-browser/SSR contexts lacking `window.location`, while `portForward.ts` ignores non-`http:`/`https:` schemes during cast to `WorkspaceAgentPortShareProtocol` [E: site/src/utils/portForward.ts:35-40 · portForwardURL; site/src/utils/portForward.ts:74-77 · rewriteLocalhostURL].
3. **`getMaxDeadlineChange` uses `Math.abs` and truncates toward zero with `"hours"`**: Subtracting or adding a deadline that is 1h40m away returns `1` via `Math.abs(deadline.diff(extremeDeadline, "hours"))`, and because it uses `Math.abs`, callers cannot distinguish exceeding the max from being below the min [E: site/src/utils/schedule.tsx:226-229 · getMaxDeadlineChange].
4. **`lastUsedMessage` branches have identical bodies and `getLatencyLevel` treats `0` ms latency as `"unknown"`**:
   - In `workspace.tsx`, lines 336-342 have three `else if` branches (`3 day`, `1 month`, `100 year`) that all assign `t.fromNow()` [E: site/src/utils/workspace.tsx:336-344 · lastUsedMessage].
   - In `latency.ts`, `if (!latency) return "unknown"` treats a `0` ms latency measurement as `"unknown"` instead of `"good"` [E: site/src/utils/latency.ts:19-24 · getLatencyLevel].
5. **`TarWriter` allocates `bufSize = 10240 * Math.floor((dataSize + 10239) / 10240)` and `getArrayBuffer` slices `Uint8Array` views unsafely**: `new Uint8Array(file).buffer` returns the underlying `ArrayBuffer` without respecting `byteOffset`/`byteLength` if `file` is a view over a slice; additionally, `TarWriter.write` casts `item.data` without checking `null` for directory entries (`await null` produces `new Uint8Array(null)` which is 0-length, working only by coercion) [E: site/src/utils/tar.ts:235-237 · TarWriter.write; site/src/utils/tar.ts:349-351 · getArrayBuffer].
6. **`filetree.ts` uses `lodash/set` / `has` / `get` / `unset` with path arrays, treating `"__proto__"` or numeric segment keys via Lodash path semantics and crashing if `path` contains prototype keys**: Also `validatePath` loops `i <= paths.length` (one iteration past the last folder segment, checking `existsFile("", fileTree)` when `paths` is empty) and `getTemplateVersionFiles` calls `tarReader.getTextFile(file.name)` twice per file [E: site/src/utils/filetree.ts:31-40 · validatePath; site/src/utils/templateVersion.ts:17-20 · getTemplateVersionFiles].
7. **`generateRandomBase64String(bytes)` in `random.ts` base64-encodes a hex string instead of raw bytes**: `btoa(generateRandomString(bytes))` encodes `2 * bytes` ASCII hex characters into base64, producing ~`2.67 * bytes` characters with only 4 bits of entropy per input byte [E: site/src/utils/random.ts:41-43 · generateRandomBase64String].
8. **`terminalWebsocketUrl` leaks `url` without query params to `issueReconnectingPTYSignedToken`, then rebuilds `query` locally, and `autostopDisplay` compares `now = dayjs(workspace.latest_build.deadline)`**:
   - In `schedule.tsx:102,107`, the variable named `now` is initialized to `dayjs(workspace.latest_build.deadline)`, so `maxDeadline.isBefore(now.add(2, "hour"))` checks whether `max_deadline` is within 2 hours of `deadline` rather than the current wall-clock time [E: site/src/utils/schedule.tsx:102-107 · autostopDisplay].
   - In `terminal.ts:43-51`, `url` passed to `issueReconnectingPTYSignedToken` already contains the unsigned query parameters before `coder_signed_app_token_23db1dde` is appended [E: site/src/utils/terminal.ts:43-51 · terminalWebsocketUrl].
9. **`OneWayWebSocket.test.ts:338` iterates `Object.entries(input2)` where `input2` is a `URLSearchParams`**: `Object.entries(new URLSearchParams(...))` returns `[]` because `URLSearchParams` entries are not enumerable own properties, so the loop body at lines 338-340 never executes [E: site/src/utils/OneWayWebSocket.test.ts:323-340 · OneWayWebSocket].
10. **`createDayString.ts` uses `dayjs().to(dayjs(time))` without error or invalid-date guards, and `colors.ts` `readableForegroundColor` assumes valid hex input** [E: site/src/utils/createDayString.ts:10-12 · createDayString; site/src/utils/colors.ts:65-73 · readableForegroundColor].

## Doc discrepancies

- `site/src/utils/colors.ts` JSDoc for `hslMatcher` (lines 33-36) says `"Rightmost digit (if it exists) can only be 1-3"` for hue and `"Rightmost digit (if it exists) can only ever be 1"` for saturation/luminosity, whereas the regex (`(?:[1-3]?\d)?\d` and `(?:1?\d)?\d`) restricts the *leftmost* (hundreds) digit, not the rightmost digit [E: site/src/utils/colors.ts:33-39 · isHslColor].
- `site/src/utils/schedule.tsx` JSDoc for `getMaxDeadlineChange` (lines 222-224) lists `@param deadline` and `@param workspace`, whereas the second parameter is named `extremeDeadline: dayjs.Dayjs` [E: site/src/utils/schedule.tsx:221-229 · getMaxDeadlineChange].
- `site/src/utils/OneWayWebSocket.ts` comment in `constructor` checks both `/api/v2/` and `/api/experimental`, while `OneWayWebSocket.test.ts:19` test title still says `"Errors out if API route does not start with '/api/v2/'"` and omits `/api/experimental` cases [E: site/src/utils/OneWayWebSocket.ts:101-108 · OneWayWebSocket; site/src/utils/OneWayWebSocket.test.ts:19-33 · OneWayWebSocket].
- `site/src/utils/timeZones.ts` comment references Node `v20.18.1` and `v20.19.4` with en dash (`-`) punctuation, and `OneWayWebSocket.ts:14` contains an en dash in its `@file` comment [E: site/src/utils/timeZones.ts:1-14 · timeZones; site/src/utils/OneWayWebSocket.ts:14 · OneWayWebSocket].

## Completeness

- Total files in module: `71` (`71` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `71 / 71` (`6,499 / 6,499` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/src/utils/OneWayWebSocket.test.ts` | TEST | FULL | 358 | 358 | Unit tests for `OneWayWebSocket` using `createMockWebSocket` |
| `site/src/utils/OneWayWebSocket.ts` | SOURCE | FULL | 226 | 226 | Typed one-way JSON WebSocket wrapper |
| `site/src/utils/aiProviders.ts` | SOURCE | FULL | 28 | 28 | `formatProviderLabel` AI provider display formatter |
| `site/src/utils/appearance.ts` | SOURCE | FULL | 16 | 16 | `getApplicationName` and `getLogoURL` meta tag readers |
| `site/src/utils/budget.test.ts` | TEST | FULL | 74 | 74 | Unit tests for AI budget formatting and severity classification |
| `site/src/utils/budget.ts` | SOURCE | FULL | 54 | 54 | `formatSpendPeriodLabel`, `getSeverity`, `usageProgressPercentage`, `clampPercentage` |
| `site/src/utils/buildInfo.test.ts` | TEST | FULL | 110 | 110 | Unit tests for `getPrereleaseFlag` |
| `site/src/utils/buildInfo.ts` | SOURCE | FULL | 50 | 50 | `getStaticBuildInfo` and `getPrereleaseFlag` |
| `site/src/utils/colors.test.ts` | TEST | FULL | 81 | 81 | Unit tests for `isHslColor` and `isHexColor` |
| `site/src/utils/colors.ts` | SOURCE | FULL | 73 | 73 | Color validators and `readableForegroundColor` |
| `site/src/utils/createDayString.ts` | SOURCE | FULL | 12 | 12 | `createDayString` relative time wrapper |
| `site/src/utils/currency.test.ts` | TEST | FULL | 98 | 98 | Unit tests for USD/micro conversions and formatting |
| `site/src/utils/currency.ts` | SOURCE | FULL | 66 | 66 | Micros-to-USD formatters and parsers |
| `site/src/utils/delay.ts` | SOURCE | FULL | 4 | 4 | Promise `delay(ms)` helper |
| `site/src/utils/deployOptions.ts` | SOURCE | FULL | 41 | 41 | `useDeploymentOptions` and `deploymentGroupHasParent` |
| `site/src/utils/docs.test.ts` | TEST | FULL | 67 | 67 | Unit tests for versioned `docs` URL builder |
| `site/src/utils/docs.ts` | SOURCE | FULL | 47 | 47 | `docs` URL builder from meta tag or build version |
| `site/src/utils/dormant.test.ts` | TEST | FULL | 42 | 42 | Unit tests for `displayDormantDeletion` |
| `site/src/utils/dormant.ts` | SOURCE | FULL | 28 | 28 | 14-day impending deletion banner predicate |
| `site/src/utils/externalImageSources.test.ts` | TEST | FULL | 41 | 41 | Unit tests for untrusted markdown image origin checks |
| `site/src/utils/externalImageSources.ts` | SOURCE | FULL | 49 | 49 | `isExternalImageSource` and `externalImageHost` |
| `site/src/utils/fileSize.test.ts` | TEST | FULL | 10 | 10 | Unit tests for `formatKiB` |
| `site/src/utils/fileSize.ts` | SOURCE | FULL | 2 | 2 | `formatKiB` formatter |
| `site/src/utils/filetree.test.ts` | TEST | FULL | 137 | 137 | Unit tests for immutable `FileTree` operations |
| `site/src/utils/filetree.ts` | SOURCE | FULL | 110 | 110 | Immutable `FileTree` CRUD and traversal |
| `site/src/utils/filters.ts` | SOURCE | FULL | 6 | 6 | `prepareQuery` whitespace normalizer |
| `site/src/utils/formUtils.stories.tsx` | TEST | FULL | 61 | 61 | Storybook stories for `getFormHelpers` maxLength counter |
| `site/src/utils/formUtils.test.ts` | TEST | FULL | 228 | 228 | Unit tests for `getFormHelpers`, `onChangeTrimmed`, `nameValidator` |
| `site/src/utils/formUtils.ts` | SOURCE | FULL | 137 | 137 | Formik field helpers and Yup validators |
| `site/src/utils/http.ts` | SOURCE | FULL | 16 | 16 | `httpStatusColor` theme role mapper |
| `site/src/utils/invisibleUnicode.test.ts` | TEST | FULL | 191 | 191 | Tests for invisible Unicode detection and prompt sanitization |
| `site/src/utils/invisibleUnicode.ts` | SOURCE | FULL | 94 | 94 | Invisible codepoint detector and `sanitizePromptText` |
| `site/src/utils/latency.ts` | SOURCE | FULL | 29 | 29 | `getLatencyColor` threshold styling |
| `site/src/utils/mobile.ts` | SOURCE | FULL | 39 | 39 | Responsive breakpoint media query constants and helpers |
| `site/src/utils/page.ts` | SOURCE | FULL | 5 | 5 | `pageTitle` breadcrumb joiner |
| `site/src/utils/paginateItems.test.ts` | TEST | FULL | 64 | 64 | Unit tests for `paginateItems` |
| `site/src/utils/paginateItems.ts` | SOURCE | FULL | 25 | 25 | Client-side array pagination helper |
| `site/src/utils/platform.test.ts` | TEST | FULL | 44 | 44 | Unit tests for OS and Coder Desktop support detection |
| `site/src/utils/platform.ts` | SOURCE | FULL | 36 | 36 | `isMac`, `isWindows`, `supportsCoderDesktop`, `getOSKey` |
| `site/src/utils/portForward.test.ts` | TEST | FULL | 197 | 197 | Unit tests for port-forward and localhost URL rewriting |
| `site/src/utils/portForward.ts` | SOURCE | FULL | 141 | 141 | Port-forward URL builder, localhost rewriter, localStorage protocol prefs |
| `site/src/utils/provisionerJob.ts` | SOURCE | FULL | 10 | 10 | `getPendingStatusLabel` queue position formatter |
| `site/src/utils/random.test.ts` | TEST | FULL | 49 | 49 | Unit tests for `generateUUID` and `generateConnectionSessionId` |
| `site/src/utils/random.ts` | SOURCE | FULL | 51 | 51 | CSPRNG UUID, hex, base64, and connection session ID generators |
| `site/src/utils/reconnectingWebSocket.test.ts` | TEST | FULL | 552 | 552 | Unit tests for exponential backoff, jitter, overflow, and dispose |
| `site/src/utils/reconnectingWebSocket.ts` | SOURCE | FULL | 294 | 294 | `createReconnectingWebSocket` lifecycle and backoff utility |
| `site/src/utils/redirect.test.ts` | TEST | FULL | 79 | 79 | Unit tests for redirect embedding, retrieval, and CDM-02-001 hardening |
| `site/src/utils/redirect.ts` | SOURCE | FULL | 48 | 48 | `embedRedirect`, `retrieveRedirect`, `sanitizeRedirect` |
| `site/src/utils/richParameters.ts` | SOURCE | FULL | 9 | 9 | `AutofillBuildParameter` type definition |
| `site/src/utils/schedule.test.ts` | TEST | FULL | 130 | 130 | Unit tests for cron timezone, deadlines, and quiet hours display |
| `site/src/utils/schedule.tsx` | SOURCE | FULL | 340 | 340 | Autostart/autostop, deadline, cron, and quiet-hours utilities |
| `site/src/utils/staleChunkReload.test.ts` | TEST | FULL | 58 | 58 | Unit tests for Vite preload error reload and loop guard |
| `site/src/utils/staleChunkReload.ts` | SOURCE | FULL | 35 | 35 | `registerStaleChunkReload` and `isStaleChunkReloadPending` |
| `site/src/utils/starterTemplates.ts` | SOURCE | FULL | 22 | 22 | `getTemplatesByTag` template grouping helper |
| `site/src/utils/tar.test.ts` | TEST | FULL | 65 | 65 | Round-trip tests for `TarWriter` and `TarReader` |
| `site/src/utils/tar.ts` | SOURCE | FULL | 353 | 353 | Pure-JS USTAR `TarReader` and `TarWriter` |
| `site/src/utils/telemetry.ts` | SOURCE | FULL | 33 | 33 | `sendDeploymentEvent` beacon sender |
| `site/src/utils/templateVersion.test.ts` | TEST | FULL | 25 | 25 | Unit test for `createTemplateVersionFileTree` |
| `site/src/utils/templateVersion.ts` | SOURCE | FULL | 40 | 40 | Template archive to text map / `FileTree` converters |
| `site/src/utils/templates.ts` | SOURCE | FULL | 25 | 25 | Template developer count and build duration formatters |
| `site/src/utils/terminal.test.ts` | TEST | FULL | 46 | 46 | Unit tests for `terminalWebsocketUrl` |
| `site/src/utils/terminal.ts` | SOURCE | FULL | 54 | 54 | Web terminal WebSocket URL builder with proxy token issuance |
| `site/src/utils/text.test.ts` | TEST | FULL | 62 | 62 | Unit tests for surrogate-safe `clampContent` and `exceedsClampThreshold` |
| `site/src/utils/text.ts` | SOURCE | FULL | 35 | 35 | Code-point-aware text clamping helpers |
| `site/src/utils/time.test.ts` | TEST | FULL | 104 | 104 | Unit tests for `shortRelativeTime` |
| `site/src/utils/time.ts` | SOURCE | FULL | 198 | 198 | Dayjs/humanize-duration formatting and date manipulation helpers |
| `site/src/utils/timeZones.ts` | SOURCE | FULL | 22 | 22 | Filtered `tzdata` timezone list and `getPreferredTimezone` |
| `site/src/utils/uri.ts` | SOURCE | FULL | 32 | 32 | `truncateURI` middle-ellipsis formatter |
| `site/src/utils/uuid.ts` | SOURCE | FULL | 5 | 5 | `isUUID` regex validator |
| `site/src/utils/workspace.test.ts` | TEST | FULL | 239 | 239 | Unit tests for workspace state, agents, versions, and build initiators |
| `site/src/utils/workspace.tsx` | SOURCE | FULL | 347 | 347 | Workspace status, agent, icon, update-policy, and build helpers |
