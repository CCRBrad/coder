# Shard Dossier: coderd-core (Part 16 of 17)

Pinned source: coder/coder @ 9839406ff7c97859434761d2a356d7b07183502d. All 23 manifest files were opened with read_file and read to their final line (lines_read equals lines for every row).

## Summary & Key Findings

Scope: workspace HTTP handlers (`coderd/workspaces.go`), workspace secrets, workspace stats pipeline (batcher, tracker, reporter, activity bump), tailnet workspace updates provider, and the workspace build engine (`wsbuilder`). No raw secrets were found in this shard. Test fixtures use obviously fake literals only (no SEC findings).

### Bugs and correctness

1. **Tautological rename guard in PATCH workspace.** The condition `req.Name != "" || req.Name != workspace.Name` is always true. The early return above it (names empty or equal) makes the outcome correct today, but the "double check" comment is misleading and the branch is dead logic. [E: coderd/workspaces.go:L1231-L1257 · patchWorkspace]
2. **Wrong error logged in dormancy notification path.** When `GetUserByID` fails, the warning logs `slog.Error(err)` where `err` is the earlier (nil) error, not `initiatorErr`. The failure reason is lost. [E: coderd/workspaces.go:L1607-L1616 · putWorkspaceDormant]
3. **Watch handler sends zero-value workspace after a conversion error.** On `convertWorkspace` failure the code emits an error event but does not `return`, then emits a data event with the zero `w`. [E: coderd/workspaces.go:L2248-L2270 · watchWorkspace]
4. **Marshal failure still publishes.** `publishWorkspaceAgentLogsUpdate` logs a marshal error, does not return, and publishes the nil payload to the pubsub channel. [E: coderd/workspaces.go:L3221-L3230 · publishWorkspaceAgentLogsUpdate]
5. **Literal `%w` in a user-visible message.** `BuildError{..., "insert workspace build parameters: %w", err}` passes a message string containing an unformatted verb. [E: coderd/wsbuilder/wsbuilder.go:L551-L553 · Builder.buildTx]
6. **Non-constant format string.** `xerrors.Errorf(diags.Error())` is used for HCL diagnostics built from user-controlled workspace tag expressions; a `%` in the text corrupts the message and trips vet. [E: coderd/wsbuilder/wsbuilder.go:L1311-L1319 · Builder.getClassicProvisionerTags]
7. **"failed" build metric is unreachable.** `Build` records metrics with the `provisionerJob` returned from `buildTx`, which is nil on every error path, and `recordBuildMetrics` returns early when `job == nil`. The `BuildStatusFailed` label can therefore never be emitted for the real failure path. [E: coderd/wsbuilder/wsbuilder.go:L340-L351, L357-L373 · Builder.Build, Builder.recordBuildMetrics] [E: coderd/wsbuilder/metrics.go:L34-L42 · Metrics.RecordBuildEnqueued]
8. **Builder caches survive transaction retries.** `Build` runs `buildTx` inside `database.ReadModifyUpdate` (retry on serialization failure) but the Builder (pointer receiver) keeps `lastBuild`, `lastBuildParameters`, `parameterNames`, `workspaceTags`, `templateVersionPresetID` (assigned at L512) and other caches from the failed attempt. A retry can reuse stale reads taken from a rolled-back snapshot. Worth a targeted test. [E: coderd/wsbuilder/wsbuilder.go:L76-L94, L340-L345, L507-L513 · Builder.Build, Builder.buildTx]
9. **Deadline validation message and threshold disagree.** The message says "at least 30 minutes" while the check uses `now.Add(29 * time.Minute)`. The test relies on the 29 minute slack by sending exactly 30 minutes. [E: coderd/workspaces.go:L59, L3183-L3195 · errDeadlineTooSoon, validWorkspaceDeadline] [E: coderd/workspaces_test.go:L3655-L3667 · TestWorkspaceExtend]
10. **`putExtendWorkspace` swallows unexpected transaction errors.** The status `code` stays 200 unless a branch sets it, so a non-branch failure (for example a serialization error from `InTx`) logs at Info and returns 200 with an empty message. [E: coderd/workspaces.go:L1731-L1807 · putExtendWorkspace]
11. **`ReportAppStats` ignores `DisableDatabaseInserts` for full batches.** Only the final partial-batch insert is guarded; the in-loop `InsertWorkspaceAppStats` at the batch-size boundary always runs. [E: coderd/workspacestats/reporter.go:L94-L98, L116-L120 · Reporter.ReportAppStats]

### Security, RBAC, tenant isolation

12. **`watchAllWorkspaceBuilds` now enforces deployment-wide read** (fixes cross-org enumeration) and has a dedicated authorization test (member 403, template admin allowed). Subscription uses `AllWorkspaceEventChannel` and a 256-slot buffer that drops events for slow clients. [E: coderd/workspaces.go:L2337-L2413 · watchAllWorkspaceBuilds] [E: coderd/workspaces_test.go:L4009-L4050 · TestWatchAllWorkspaceBuildsAuthorization]
13. **Workspace ACL read path intentionally uses `AsSystemRestricted`** but returns only `MinimalUser`, group identity, and member counts (no roster, no PII). The `nolint:gocritic` suppressions are documented. Own-role changes are blocked unless the caller holds `ActionShare` on the org. [E: coderd/workspaces.go:L2458-L2563, L2600-L2612 · workspaceACL, patchWorkspaceACL]
14. **`postWorkspaceUsage` agent ownership.** The handler authorizes `ActionUpdate` on the workspace, then loads the agent by the client-supplied `agent_id` and reports stats using the path workspace identity. There is no explicit check that the agent belongs to that workspace; only the dbauthz read of the agent limits cross-workspace attribution. Recommend an explicit workspace-membership check plus a negative test. [E: coderd/workspaces.go:L1819-L1898 · postWorkspaceUsage]
15. **Required external auth is enforced server-side** for the workspace owner (not the initiator) before any row is inserted, with test coverage for owner vs initiator, optional providers, invalid token, and display-name fallback. [E: coderd/workspaces.go:L930-L978 · requireWorkspaceOwnerExternalAuth] [E: coderd/workspaces_test.go:L1562-L1806 · TestCreateWorkspaceExternalAuth]
16. **Workspace secrets handling.** Values are never returned or audited (tested), removals are authorized in `Builder.authorize` because dbauthz does not see them, carry-forward runs as `AsWorkspaceSecretManager`, and prebuild claims do not inherit the prebuild owner's secrets. `workspaceBuildSecrets` hides user-secret replacement IDs when the caller cannot list the owner's secrets. [E: coderd/wsbuilder/wsbuilder.go:L631-L715, L1414-L1425 · persistSecrets, authorize] [E: coderd/workspacesecrets.go:L89-L128 · workspaceBuildSecrets] [E: coderd/workspaces_test.go:L7145-L7205 · TestWorkspaceSecretsAudit]
17. **`allowWorkspaceSharing` and `workspaceAvailableUsers`** use `AsSystemRestricted` guarded by prior authorization (`ActionCreate` with wildcard owner for the latter). Both are documented. [E: coderd/workspaces.go:L2741-L2756, L3282-L3313 · allowWorkspaceSharing, workspaceAvailableUsers]
18. **`watchAllWorkspaceBuilds` accepts WebSockets with nil options** (library default origin checks apply). Confirm this matches the CORS/origin posture of the other `watch-ws` endpoints which use `OneWayWebSocketEventSender`. [E: coderd/workspaces.go:L2381-L2396 · watchAllWorkspaceBuilds]

### Concurrency, leaks, InTx

19. **Workspace updates subscription: send on closed channel risk.** `sub.Close` cancels the context, cancels the pubsub subscription, then closes `s.ch`. `handleEvent` selects between `<-s.ctx.Done()` and `s.ch <- out`; if the listener is mid-flight when `close(s.ch)` runs, a send case on a closed channel panics even when the Done case is also ready. Needs a mutex-guarded closed flag or a wait for in-flight listeners. [E: coderd/workspaceupdates.go:L60-L96, L118-L127 · sub.handleEvent, sub.Close]
20. **`sub.start` blocks on an unbuffered-after-first send.** `s.ch <- initUpdate` relies on the channel buffer of 1 created in `Subscribe`; correct today, fragile if the buffer size changes. [E: coderd/workspaceupdates.go:L98-L116, L173-L198 · sub.start, updatesProvider.Subscribe]
21. **Stats batcher retains data without bound on persistent insert failure.** On insert error `flush` returns without `resetBuf`, so `Add` keeps appending past `batchSize`; the 80 percent flush lever repeatedly fires. There is no drop policy or cap. The test asserts capacity does not grow only in the healthy path. [E: coderd/workspacestats/batcher.go:L195-L202, L280-L293 · DBBatcher.Add, DBBatcher.flush] [E: coderd/workspacestats/batcher_internal_test.go:L149-L150 · TestBatchStats]
22. **`Add` sends on `flushLever` while holding `mu`.** Safe because the channel is buffered (1) and `flushForced` gates repeated sends, but correctness depends on that invariant. [E: coderd/workspacestats/batcher.go:L172-L202 · DBBatcher.Add]
23. **`UsageTracker.Close` can block forever.** `Close` sends on the unbuffered `stopCh`; if `loop` already exited because `tickCh` was closed, nobody receives. [E: coderd/workspacestats/tracker.go:L146-L185 · UsageTracker.loop, UsageTracker.Close]
24. **`UsageTracker.flush` clears IDs before the DB write**, so a failed flush drops those IDs (documented as acceptable). [E: coderd/workspacestats/tracker.go:L102-L142 · UsageTracker.flush]
25. **`InTx` usage** in `createWorkspace`, `putWorkspaceTTL`, `putExtendWorkspace`, `patchWorkspaceACL`, `deleteWorkspaceACL` keeps work on the transaction handle `db`/`s`/`tx`. One outer-store call remains in `createWorkspace` after a preflight read (`api.Database.GetWorkspaceByOwnerIDAndName`), flagged by a TODO about system context and unique-violation handling. No misuse found. [E: coderd/workspaces.go:L683-L704, L712-L860 · createWorkspace]
26. **`ReportAppStats` runs the whole batch in one `InTx`** and mixes the `DisableDatabaseInserts` guard with an unconditional `BatchUpdateWorkspaceLastUsedAt`. [E: coderd/workspacestats/reporter.go:L65-L137 · Reporter.ReportAppStats]

### API / Swagger drift and validation

27. `postWorkspacesByOrganization` is marked `@Deprecated`; the Swagger summaries for `watchWorkspaceSSE` use `@Deprecated` with `{object} codersdk.Response` while the stream is SSE. Ensure generated docs keep the deprecation. [E: coderd/workspaces.go:L414-L432, L2163-L2174 · postWorkspacesByOrganization, watchWorkspaceSSE]
28. `workspace` handler maps the `include_deleted` validation field to `"deleted"` while `workspaceByOwnerAndName` uses `"include_deleted"`; inconsistent field naming across sibling endpoints. [E: coderd/workspaces.go:L82-L94, L313-L325 · workspace, workspaceByOwnerAndName]
29. `requestTemplate` returns HTTP 500 for an archived template version, which is a client error; the test only asserts the message. [E: coderd/workspaces.go:L1075-L1085 · requestTemplate] [E: coderd/workspaces_test.go:L575-L603 · TestWorkspace/Archived]
30. `validWorkspaceTTLMillis` checks bounds before converting to `time.Duration` to avoid overflow, with explicit overflow tests. Good pattern. [E: coderd/workspaces.go:L3134-L3170 · validWorkspaceTTLMillis] [E: coderd/workspaces_test.go:L3341-L3352 · TestWorkspaceUpdateTTL]

### Test gaps and test quality

31. **Copy-paste assertion bug:** the IDs filter test asserts `alpha.ID` twice and never asserts `bravo.ID`. [E: coderd/workspaces_test.go:L2199-L2204 · TestWorkspaceFilterManual/IDs]
32. **Brittle audit-count checks:** `len(auditor.AuditLogs()) != 7` and fixed indexes 5 and 6 couple tests to the exact number and order of unrelated audit events. [E: coderd/workspaces_test.go:L3220-L3226, L3396-L3402 · TestWorkspaceUpdateAutostart, TestWorkspaceUpdateTTL]
33. **Duplicate assertions** for `updated[8]` and `updated[9]` (each assertion line is repeated). [E: coderd/workspacestats/tracker_test.go:L206-L210 · TestTracker_MultipleInstances]
34. **Missing coverage:** no tests for `patchWorkspace` with empty or same name, `putWorkspaceDormant` notification-lookup failure, `watchWorkspace` convert-error path, `publishWorkspaceAgentLogsUpdate`, the `ReportAppStats` plus `DisableDatabaseInserts` interaction, `Tracker.Close` after tick-channel close, subscription close races in `workspaceupdates_test.go`, and wsbuilder retry-cache staleness. `workspacestats/reporter.go` has no direct test file in this shard.
35. **Test helper correctness:** `mockPubsub.SubscribeWithErr` writes to an unsynchronized map; safe only while tests are single-goroutine per instance. `mockAuthorizer.Prepare` returns `nil, nil` (nolint). The `Resubscribe` and `Basic` cases never close the updates channel from the consumer side, so close-race coverage is absent. [E: coderd/workspaceupdates_test.go:L329-L371 · mockPubsub, mockAuthorizer]
36. **Package-global mutation in tests** (`rbac.SetWorkspaceACLDisabled`) is correctly isolated with `nolint:tparallel,paralleltest` and cleanup restore, but forces serial subtests. [E: coderd/workspaces_test.go:L5691-L5697, L5934-L5974 · TestUpdateWorkspaceACL, TestWorkspaceSharingDisabled]
37. **Style rule violations:** comments in `workspaces_scoped_test.go` use the Unicode em dash character at the `coder:workspaces.*` comment lines (L74, L100, L140, L149). Repo guidelines forbid em dashes in code and comments. [E: coderd/workspaces_scoped_test.go:L74-L149 · TestCompositeWorkspaceScopes]
38. **Strong coverage areas:** single authorize-prepare guard for list endpoint, sort order, status filter matrix, preset matching matrix, workspace secrets lifecycle (carry-forward, takeover, ephemeral, cleared-on-completion, delete, audit), include_related narrowing, usage app-name normalization. [E: coderd/workspaces_test.go:L59-L101, L1081-L1155, L1903-L2092, L6669-L7205 · TestWorkspacesListSingleAuthorizePrepare, TestWorkspacesSortOrder, TestWorkspaceFilterAllStatus, TestWorkspaceSecrets]

### Positive patterns worth keeping

- `workspacesecrets.Resolve` is the single source of truth shared by the agent manifest and the build secrets API; path comparison uses `path.Clean`. [E: coderd/workspacesecrets/workspacesecrets.go:L55-L104 · Resolve, claim]
- Prebuild guards on autostart, TTL, dormancy, and extend endpoints return 409 consistently. [E: coderd/workspaces.go:L1337-L1343, L1440-L1446, L1569-L1575, L1723-L1729 · putWorkspaceAutostart, putWorkspaceTTL, putWorkspaceDormant, putExtendWorkspace]
- `singleWorkspaceData` converts "template not readable" and "build missing" into typed errors so each endpoint chooses 403, 404, or an SSE error. [E: coderd/workspaces.go:L2851-L2882 · singleWorkspaceData]

## File by file

| Path | Policy | Lines | Lines Read | Purpose & Key Symbols |
|---|---|---|---|---|
| coderd/workspaces.go | SOURCE | 3313 | 3313 | Workspace REST API: list/get/create/patch, autostart, TTL, dormancy, extend, usage, favorite, autoupdates, resolve-autostart, SSE/WS watchers, ACL get/patch/delete, available users; helpers `createWorkspace`, `preflightWorkspaceCreate`, `requireWorkspaceOwnerExternalAuth`, `singleWorkspaceData`, `workspaceData`, `convertWorkspace`, `validWorkspaceTTLMillis`, `WorkspaceACLUpdateValidator` |
| coderd/workspaces_internal_test.go | TEST | 35 | 35 | Table test for `normalizeUsageAppName` (control chars, whitespace, normalization) |
| coderd/workspaces_scoped_test.go | TEST | 174 | 174 | `TestCompositeWorkspaceScopes`: composite API token scopes (create/operate/delete) against workspace lifecycle endpoints |
| coderd/workspaces_test.go | TEST | 7205 | 7205 | Large integration suite: workspace get/rename/health/presets, list filters and sort, create flows (external auth, TTL, provisioners), autostart/TTL/extend/dormancy, watchers, ACLs and sharing, include_related, timings, usage tracking, metrics, workspace secrets and audit |
| coderd/workspacesecrets.go | SOURCE | 170 | 170 | `validateWorkspaceSecretInputs` (dup name/env/path, file-path policy), `workspaceBuildSecrets` handler, `applySecretReplacements` |
| coderd/workspacesecrets/workspacesecrets.go | SOURCE | 104 | 104 | Package `workspacesecrets`: `Resolve`, `claim`, `FilePathPolicy`, `Secret`, `Resolved` delivery/override logic |
| coderd/workspacesecrets/workspacesecrets_test.go | TEST | 70 | 70 | `TestResolve` for allowed and blocked file-path policies, partial and full overrides |
| coderd/workspacestats/activitybump.go | SOURCE | 81 | 81 | `ActivityBumpWorkspace`, `ActivityBumpReason` constants, 15s timeout, cancel-aware logging |
| coderd/workspacestats/activitybump_test.go | TEST | 315 | 315 | `Test_ActivityBumpWorkspace` across five timezones and bump scenarios; `insertPrevWorkspaceBuild` |
| coderd/workspacestats/batcher.go | SOURCE | 337 | 337 | `Batcher` interface, `DBBatcher` with options, `NewBatcher`, `Add`, `run`, `flush`, `initBuf`, `resetBuf` |
| coderd/workspacestats/batcher_internal_test.go | TEST | 296 | 296 | `TestBatchStats`, `TestBatchStatsSessionCountFold`, helpers `randStats`, `setupDeps`, `sessionFamilyCounts` |
| coderd/workspacestats/batcher_metrics.go | SOURCE | 27 | 27 | `batcherMetrics` with `coderd_agentstats_session_counts_overflow_total` counter |
| coderd/workspacestats/reporter.go | SOURCE | 236 | 236 | `Reporter`: `ReportAppStats`, `ReportAgentStats`, `TrackUsage`, `Close`, `UpdateTemplateWorkspacesLastUsedAt` |
| coderd/workspacestats/sessioncounts.go | SOURCE | 54 | 54 | `normalizedSessionCounts`, `HasSessionCounts`, `ClearSessionCounts`, deprecated-field fallback |
| coderd/workspacestats/sessioncounts_internal_test.go | TEST | 89 | 89 | Tests for normalization, `HasSessionCounts`, `ClearSessionCounts` |
| coderd/workspacestats/tracker.go | SOURCE | 224 | 224 | `UsageTracker` debounced last_used_at flusher, `uuidSet`, `NewTracker`, `Close`, test tick option |
| coderd/workspacestats/tracker_test.go | TEST | 215 | 215 | `TestTracker`, `TestTracker_MultipleInstances`, `TestMain` goleak |
| coderd/workspacestats/workspacestatstest/batcher.go | SOURCE | 39 | 39 | `StatsBatcher` test double implementing `workspacestats.Batcher` |
| coderd/workspaceupdates.go | SOURCE | 311 | 311 | `UpdatesQuerier`, `sub`, `updatesProvider` (`NewUpdatesProvider`), `produceUpdate`, `convertRows`, `rbacAuthorizer.AuthorizeTunnel` |
| coderd/workspaceupdates_test.go | TEST | 371 | 371 | `TestWorkspaceUpdates` (Basic, Resubscribe), mock store, pubsub, authorizer |
| coderd/wsbuilder/builderror_test.go | TEST | 64 | 64 | `TestBuildErrorResponseDelegation` for `BuildError.Response` and inner responder delegation |
| coderd/wsbuilder/metrics.go | SOURCE | 42 | 42 | `Metrics`, `NewMetrics`, `RecordBuildEnqueued`, status constants |
| coderd/wsbuilder/wsbuilder.go | SOURCE | 1565 | 1565 | `Builder` (builder pattern), `Build`, `buildTx`, `persistSecrets`, parameter resolution (dynamic and classic), provisioner tags, `authorize`, pre-build checks, `BuildError` |
