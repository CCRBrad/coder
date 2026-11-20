# Module Dossier: `coderd-telemetry`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-telemetry`

## Purpose

Collects, anonymizes, and periodically transmits Coder deployment metadata and database activity snapshots (`POST /deployment` and `POST /snapshot`) to the configured telemetry endpoint, handles replica election via `telemetry_locks` for deployment-wide aggregate summaries, and exposes pure conversion helpers for event-driven partial snapshots [E: coderd/telemetry/telemetry.go:81-176 · New; coderd/telemetry/telemetry.go:318-402 · remoteReporter.deployment; coderd/telemetry/telemetry.go:444-875 · remoteReporter.createSnapshot].

## Public interface

- **Reporter Lifecycle & Options (`coderd/telemetry/telemetry.go`)**:
  - `VersionHeader` (`"X-Coder-Version"`), `DefaultSnapshotFrequency` (`30m`) [E: coderd/telemetry/telemetry.go:45-47 · VersionHeader].
  - `Options`, `Reporter` (`Report`, `Enabled`, `Close`), `New(options Options)`, `NewNoop()` [E: coderd/telemetry/telemetry.go:50-126 · Reporter].
  - `ShouldReportTelemetryDisabled`, `RecordTelemetryStatus` [E: coderd/telemetry/telemetry.go:206-258 · RecordTelemetryStatus].
- **Converters & Collectors**:
  - `ConvertAPIKey`, `ConvertWorkspace`, `ConvertWorkspaceBuild`, `ConvertProvisionerJob`, `ConvertWorkspaceAgent`, `ConvertWorkspaceAgentMemoryResourceMonitor`, `ConvertWorkspaceAgentVolumeResourceMonitor`, `ConvertWorkspaceAgentStat`, `ConvertWorkspaceApp`, `ConvertWorkspaceResource`, `ConvertWorkspaceResourceMetadata`, `ConvertWorkspaceModule`, `GetModuleSourceType`, `ConvertUser`, `ConvertGroup`, `ConvertGroupMember`, `ConvertTemplate`, `ConvertTemplateVersion`, `ConvertLicense`, `ConvertWorkspaceProxy`, `ConvertExternalProvisioner`, `ConvertOrganization`, `ConvertTelemetryItem`, `ConvertChat`, `ConvertChatMessageSummary`, `ConvertChatModelConfig`, `ConvertAIBridgeInterceptionsSummary`, `NetworkEventFromProto` [E: coderd/telemetry/telemetry.go:1072-1508 · ConvertAPIKey; coderd/telemetry/telemetry.go:2083-2184 · NetworkEventFromProto; coderd/telemetry/telemetry.go:2642-2673 · ConvertAIBridgeInterceptionsSummary].
  - `CollectAgentsVirtualDesktop`, `CollectAgentsAdvisor` [E: coderd/telemetry/telemetry.go:2265-2346 · CollectAgentsVirtualDesktop].
- **Payload & Constant Definitions**:
  - `Snapshot`, `Deployment`, `APIKey`, `User`, `FirstUserOnboarding`, `Group`, `GroupMember`, `WorkspaceResource`, `WorkspaceResourceMetadata`, `WorkspaceModule`, `ModuleSourceType`, `WorkspaceAgent`, `WorkspaceAgentStat`, `WorkspaceAgentMemoryResourceMonitor`, `WorkspaceAgentVolumeResourceMonitor`, `WorkspaceApp`, `WorkspaceBuild`, `Workspace`, `Template`, `TemplateVersion`, `ProvisionerJob`, `License`, `WorkspaceProxy`, `ExternalProvisioner`, `NetworkEvent*`, `DERP*`, `Netcheck*`, `Organization`, `TelemetryItem`, `UserTailnetConnection`, `PrebuiltWorkspace*`, `AIBridgeInterceptionsSummary*`, `BoundaryUsageSummary`, `Chat*`, `UserSecretsSummary`, `ScriptOrderSummary`, `TemplateBuilderSession*`, `PremiumFunnelEvent*`, `WorkspaceBuildDebugEvent*`, `Agents*Telemetry`, `TelemetryItemKeyHTMLFirstServedAt`, `TelemetryItemKeyTelemetryEnabled` [E: coderd/telemetry/telemetry.go:1513-2640 · Snapshot].

## Internal structure and key flows

1. **Startup Status Check & Periodic Snapshotter (`New`, `runSnapshotter`, `Close`)**:
   - `New` resolves `/snapshot` and `/deployment` relative to `options.URL`, defaults `Clock` (`quartz.NewReal()`) and `SnapshotFrequency` (`30m`), and spawns `runSnapshotter` [E: coderd/telemetry/telemetry.go:81-110 · New].
   - `runSnapshotter` first calls `RecordTelemetryStatus` to upsert `telemetry_enabled`; if previously `"true"` and now `false`, sends a one-time `Snapshot` containing that `TelemetryItem` and exits if `!r.Enabled()` [E: coderd/telemetry/telemetry.go:213-271 · runSnapshotter].
   - Otherwise, `runSnapshotter` immediately runs `reportWithDeployment()` on the first pass and repeats on `time.NewTicker(r.options.SnapshotFrequency)` until `r.closed` closes [E: coderd/telemetry/telemetry.go:273-294 · runSnapshotter].
   - `Close` sets `r.shutdownAt`, sends one final `reportWithDeployment()` if enabled (holding `r.closeMutex`), and cancels `r.ctx` [E: coderd/telemetry/telemetry.go:178-194 · remoteReporter.Close].
2. **Deployment Host & Config Reporting (`deployment`)**:
   - Reads `sysinfo.Host()` / `Memory()`, `CODER_TELEMETRY_INSTALL_SOURCE` (max 64 chars), `KUBERNETES_SERVICE_HOST != ""`, `checkIDPOrgSync` (from runtime config `"organization-sync-settings"` or `DeploymentConfig.OIDC.OrganizationField`), `SCIMEnabled`/`SCIMUseLegacy` flags, and `agentsExperiments` (`virtual_desktop`, `advisor`), posting JSON to `/deployment` with `X-Coder-Version` header [E: coderd/telemetry/telemetry.go:318-441 · remoteReporter.deployment].
3. **Parallel Snapshot Aggregation & Anonymization (`createSnapshot`)**:
   - Runs ~26 concurrent `errgroup` queries over a 1-hour lookback (`now.Add(-1 * time.Hour)`) for high-volume tables (`api_keys`, `provisioner_jobs`, `template_versions`, `workspace_apps`, `workspace_agents`, `workspace_builds`, `workspace_resources`, `workspace_resource_metadata`, `workspace_modules`, `workspace_agent_stats` or `usage_stats` when `ExperimentWorkspaceUsage` is enabled, memory/volume monitors, `chats`, `chat_message_summaries`) and full tables (`templates`, `users`, `groups`, `group_members`, `licenses`, `workspace_proxies`, `organizations`, `telemetry_items`, `prebuilt_workspaces`, `chat_model_configs`, `chat_diff_statuses`) [E: coderd/telemetry/telemetry.go:444-875 · remoteReporter.createSnapshot].
   - Anonymization: hashes user email local-part with SHA-256 while preserving `@domain` (except the earliest created user, whose plaintext email is sent); hashes non-`registry.coder.com` Terraform module `Source` and `Version` with SHA-256; strips chat titles/message contents and license keys when `ParseLicenseJWT` is nil [E: coderd/telemetry/telemetry.go:507-524 · remoteReporter.createSnapshot; coderd/telemetry/telemetry.go:1250-1379 · ConvertUser; coderd/telemetry/telemetry.go:2456-2496 · Chat].
4. **Multi-Replica Leader Election via `telemetry_locks`**:
   - Four deployment-wide collectors (`generateAIBridgeInterceptionsSummaries`, `collectBoundaryUsageSummary`, `collectUserSecretsSummary`, `collectScriptOrderSummary`) insert a `(event_type, period_ending_at)` row into `telemetry_locks` and skip (`return nil, nil`) on `UniqueTelemetryLocksPkey` violations so multi-replica deployments only count once per period [E: coderd/telemetry/telemetry.go:877-1069 · collectScriptOrderSummary].
   - `collectBoundaryUsageSummary` additionally acquires advisory lock `database.LockIDBoundaryUsageStats` in a transaction (`InTx`) using `dbauthz.AsBoundaryUsageTracker(ctx)` to reset boundary usage counters atomically [E: coderd/telemetry/telemetry.go:950-997 · collectBoundaryUsageSummary].

## Dependencies

- Internal: `buildinfo`, `cli/telemetry`, `coderd/database`, `coderd/database/dbauthz`, `coderd/database/dbtime`, `coderd/util/ptr`, `codersdk`, `tailnet/proto` [E: coderd/telemetry/telemetry.go:31-38 · New].
- External: `cdr.dev/slog/v3`, `github.com/coder/quartz`, `github.com/elastic/go-sysinfo`, `github.com/google/uuid`, `golang.org/x/sync/errgroup`, `golang.org/x/xerrors`, `google.golang.org/protobuf/types/known/{durationpb,wrapperspb}` [E: coderd/telemetry/telemetry.go:23-39 · New].

## Data

- Reads/writes `telemetry_items` (`telemetry_enabled`, `html_first_served_at`), inserts `telemetry_locks` (`aibridge_interceptions_summary`, `boundary_usage_summary`, `user_secrets_summary`, `script_order_summary`), reads `runtime_config` (`organization-sync-settings`), and queries/resets `boundary_usage` stats plus 20+ entity tables [E: coderd/telemetry/telemetry.go:219-250 · RecordTelemetryStatus; coderd/telemetry/telemetry.go:427 · checkIDPOrgSync; coderd/telemetry/telemetry.go:888-1061 · collectScriptOrderSummary].

## Configuration

- `Options.Disabled`, `Options.URL`, `Options.SnapshotFrequency` (default `30m`), `Options.Experiments`, `Options.DeploymentConfig`, `Options.SCIMEnabled`, `Options.SCIMUseLegacy`, `Options.ParseLicenseJWT` [E: coderd/telemetry/telemetry.go:50-76 · Options].
- Environment variables: `CODER_TELEMETRY_INSTALL_SOURCE` (<=64 chars) and `KUBERNETES_SERVICE_HOST` [E: coderd/telemetry/telemetry.go:335-366 · remoteReporter.deployment].

## Side effects

- Spawns background goroutine `runSnapshotter()` on `New()` and a goroutine per `Report()` call; issues HTTP `POST` requests to `/deployment` and `/snapshot`; writes `telemetry_items` and `telemetry_locks` and resets `boundary_usage` rows in Postgres [E: coderd/telemetry/telemetry.go:108-148 · New; coderd/telemetry/telemetry.go:235-238 · RecordTelemetryStatus; coderd/telemetry/telemetry.go:982 · collectBoundaryUsageSummary].

## Error handling and resilience

- Network/HTTP failures during `reportSync` are logged at `Debug` (designed for airgapped environments); `collectScriptOrderSummary` errors log a `Warn` and omit only `ScriptOrderSummary` so counter-resetting collectors (`boundary_usage`) are not lost [E: coderd/telemetry/telemetry.go:164-174 · remoteReporter.reportSync; coderd/telemetry/telemetry.go:858-867 · remoteReporter.createSnapshot].
- Best-effort `agentsExperiments` collectors (`CollectAgentsVirtualDesktop`, `CollectAgentsAdvisor`) log warnings and emit degraded payloads instead of failing the deployment report [E: coderd/telemetry/telemetry.go:2201-2346 · CollectAgentsVirtualDesktop].

## Tests

- `telemetry_test.go` (2,106 lines): comprehensive Postgres-backed and `dbmock` tests covering full `Snapshot` collection, email/module hashing, `GetModuleSourceType`, `IDPOrgSync`, `SCIM` options, `CODER_TELEMETRY_INSTALL_SOURCE`, experiment rule condition exclusion, `TelemetryItem`, `PrebuiltWorkspace`, `ShouldReportTelemetryDisabled`, `RecordTelemetryStatus`, `BoundaryUsageSummary` reset & single-replica election, `Chats`/`ChatMessageSummary`/`ChatModelConfig`/`ChatDiffStatusSummary`, `UserSecretsSummary` percentiles & inactive user filtering, `ScriptOrderSummary` & error isolation, `CollectAgentsVirtualDesktop`, and `CollectAgentsAdvisor` [E: coderd/telemetry/telemetry_test.go:43-2106 · TestTelemetry].

## Features implemented here

- Privacy-preserving deployment and usage telemetry pipeline (SHA-256 email/module hashing, first-user contact email, AI Gateway interception latency/token summaries, AI chat/model/PR/advisor/computer-use adoption, Boundary usage, User secrets distributions, Script order adoption, and opt-out transition ping) [E: coderd/telemetry/telemetry.go:213-1069 · RecordTelemetryStatus; coderd/telemetry/telemetry.go:2265-2346 · CollectAgentsVirtualDesktop].

## Markers

- `// TODO: currently we don't track by route` in `ConvertAIBridgeInterceptionsSummary` [E: coderd/telemetry/telemetry.go:2656 · ConvertAIBridgeInterceptionsSummary].
- `//nolint:revive`, `//nolint:nilnil`, `//nolint:gocritic`, `// #nosec G115`, `//revive:disable:exported`, `// nolint:paralleltest` [E: coderd/telemetry/telemetry.go:213 · RecordTelemetryStatus; coderd/telemetry/telemetry.go:954 · collectBoundaryUsageSummary; coderd/telemetry/telemetry.go:1423 · ConvertTemplate; coderd/telemetry/telemetry.go:2193 · TelemetryItemKeyTelemetryEnabled].

## Findings

1. **`Report(snapshot)` spawns unbounded goroutines without tracking or shutdown synchronization and accesses `r.ctx` after `Close` cancels it**: `Report` launches `go r.reportSync(snapshot)` without a WaitGroup, ignores `r.isClosed()`, and `Close()` calls `r.closeFunc()` after `reportWithDeployment()` without waiting for in-flight `Report` goroutines [E: coderd/telemetry/telemetry.go:146-194 · remoteReporter.Report].
2. **`New(options)` panics if `options.URL == nil` and uses `time.NewTicker` instead of `options.Clock` in `runSnapshotter`**: Calling `options.URL.Parse(...)` with nil `URL` dereferences nil, and `runSnapshotter` uses `time.NewTicker(r.options.SnapshotFrequency)` instead of `r.options.Clock.Ticker(...)`, preventing deterministic simulated time-advancement tests [E: coderd/telemetry/telemetry.go:88-92 · New; coderd/telemetry/telemetry.go:274 · remoteReporter.runSnapshotter].
3. **`remoteReporter.deployment()` embeds `%w` in error strings incorrectly or omits `resp.StatusCode` on non-202 responses and uses `slog.Error` with `%w` in `reportSync`**: Line 154 logs `"marshal snapshot: %w"` as literal `%w` with `slog`, and line 398 returns `xerrors.Errorf("update deployment: %w", err)` where `err` is `nil` from `r.client.Do(req)`, formatting as `update deployment: %!w(<nil>)` without the HTTP status code [E: coderd/telemetry/telemetry.go:154 · remoteReporter.reportSync; coderd/telemetry/telemetry.go:397-399 · remoteReporter.deployment].
4. **`remoteReporter.createSnapshot()` passes `r.ctx` instead of `ctx` to `GetOrganizations` and uses `dbtime.Now()` instead of `r.options.Clock.Now()` for `PrebuiltWorkspaces` / `ConvertExternalProvisioner`**: `createSnapshot` fetches `GetOrganizations(r.ctx, ...)` (bypassing any local `ctx` scoping) and sets `PrebuiltWorkspaces` timestamps via `dbtime.Now()` instead of `now := r.options.Clock.Now()` [E: coderd/telemetry/telemetry.go:716 · remoteReporter.createSnapshot; coderd/telemetry/telemetry.go:751 · remoteReporter.createSnapshot; coderd/telemetry/telemetry.go:1489 · ConvertExternalProvisioner].
5. **`GetModuleSourceType` classifies `registry.coder.com` URLs containing `https://` as `ModuleSourceTypeHTTP` before reaching the `registry.coder.com` check**: `GetModuleSourceType` checks `strings.HasPrefix(source, "http://") || strings.HasPrefix(source, "https://")` on line 1318 before `strings.Contains(source, "registry.coder.com")` on line 1333, and similarly `github.com` / `bitbucket.org` checks on lines 1306-1310 run before `http://`/`git::` while `^[a-zA-Z0-9_-]+/...` on line 1303 matches `github.com` only because `.` is disallowed [E: coderd/telemetry/telemetry.go:1303-1335 · GetModuleSourceType].
6. **Non-`createSnapshot` `noopReporter` has extra unexported methods (`RunSnapshotter`, `ReportDisabledIfNeeded`) and `createSnapshot` runs 26 DB queries concurrently without concurrency bound**: `noopReporter` carries stale methods not on the `Reporter` interface (`RunSnapshotter`, `ReportDisabledIfNeeded`), and `createSnapshot` fires 26 concurrent `errgroup` DB queries simultaneously (potentially saturating smaller DB connection pools) [E: coderd/telemetry/telemetry.go:451-870 · remoteReporter.createSnapshot; coderd/telemetry/telemetry.go:2675-2681 · noopReporter].
7. **`ConvertUser` drops `EmailHashed` when `dbUser.Email` lacks `@`, and `DERPRegion`/`DERPMap` fields lack `json` tags on several fields**: `ConvertUser` leaves `EmailHashed == ""` if `dbUser.Email` has no `@`, and `DERPRegion` (`RegionCode`, `RegionName`, `Avoid`) and `DERPMap.Regions` serialize with PascalCase Go field names instead of `snake_case` [E: coderd/telemetry/telemetry.go:1361-1370 · ConvertUser; coderd/telemetry/telemetry.go:1878-1945 · DERPRegion].
8. **`collectBoundaryUsageSummary` and `generateAIBridgeInterceptionsSummaries` ignore `tx` / lock failures leaving claimed `telemetry_locks` rows orphaned on transient errors**: Inserting the `telemetry_locks` row before executing `GetAndResetBoundaryUsageSummary` or `CalculateAIBridgeInterceptionsTelemetrySummary` means a transient DB error permanently skips that period across all replicas [E: coderd/telemetry/telemetry.go:888-944 · generateAIBridgeInterceptionsSummaries; coderd/telemetry/telemetry.go:961-987 · collectBoundaryUsageSummary].

## Doc discrepancies

- `coderd/telemetry/telemetry.go` line 3264 comment on `DERPMap` / `BoundaryUsageSummary` etc. is clean, while line 426 references `coderd/idpsync/idpsync.go#L168` and `enterprise/coderd/enidpsync/organizations.go` via historical commit `5c6578d84e`, and line 2680-2681 on `noopReporter` implements `RunSnapshotter()` and `ReportDisabledIfNeeded()` which are no longer part of `Reporter` [E: coderd/telemetry/telemetry.go:118-126 · Reporter; coderd/telemetry/telemetry.go:404-427 · checkIDPOrgSync; coderd/telemetry/telemetry.go:2680-2681 · noopReporter].
- `coderd/telemetry/telemetry.go` line 2580 comment states `TemplateBuilderSessionEventBuildFailure` is absent from `codersdk` event type enum, and line 2656 marks `InterceptionsByRoute` with `TODO` while returning an empty map [E: coderd/telemetry/telemetry.go:2576-2581 · TemplateBuilderSessionEventBuildFailure; coderd/telemetry/telemetry.go:2656-2657 · ConvertAIBridgeInterceptionsSummary].

## Completeness

- Total files in module: `2` (`2` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `2 / 2` (`4,787 / 4,787` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/telemetry/telemetry.go` | SOURCE | FULL | 2681 | 2681 | Telemetry reporter, collectors, anonymization converters, payload types |
| `coderd/telemetry/telemetry_test.go` | TEST | FULL | 2106 | 2106 | DB and mock unit/integration tests for telemetry snapshots |
