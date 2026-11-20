# Module Dossier: `provisionerd`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `provisionerd`

## Purpose

Implements the client-side provisioner daemon (`provisionerd.Server`), its dRPC/Protobuf protocol (`provisionerd/proto`), an in-process connector (`LocalProvisioners`), and the job execution state machine (`provisionerd/runner`) that acquires template-import, template-dry-run, and workspace-build jobs from `coderd` and drives Terraform/Echo provisioners over `provisionersdk` [E: provisionerd/provisionerd.go:71-118 · New; provisionerd/proto/provisionerd.proto:172-205 · ProvisionerDaemon; provisionerd/runner/runner.go:181-253 · Runner.Run].

## Public interface

- `package provisionerd`:
  - `type Dialer func(ctx context.Context) (proto.DRPCProvisionerDaemonClient, error)` [E: provisionerd/provisionerd.go:36 · Dialer].
  - `type ConnectResponse struct` and `type Connector interface { Connect(ctx context.Context, job *proto.AcquiredJob, respCh chan<- ConnectResponse) }` [E: provisionerd/provisionerd.go:41-55 · Connector].
  - `type LocalProvisioners map[string]sdkproto.DRPCProvisionerClient` implements `Connector` for in-process provisioners [E: provisionerd/localprovisioners.go:14-27 · LocalProvisioners.Connect].
  - `type Options struct` configures `Logger`, `TracerProvider`, `Metrics`, `ExternalProvisioner`, `ForceCancelInterval` (default `10m`), `UpdateInterval` (default `5s`), `LogBufferInterval` (default `250ms`), `Connector`, and `InitConnectionCh` [E: provisionerd/provisionerd.go:58-95 · Options].
  - `func New(clientDialer Dialer, opts *Options) *Server` starts `connect()` and `acquireLoop()` [E: provisionerd/provisionerd.go:72-118 · New].
  - `type Server struct` exposes `CommitQuota`, `UpdateJob`, `FailJob`, `UploadModuleFiles`, `DownloadFile`, `CompleteJob`, `Shutdown(ctx, cancelActiveJob)`, and `Close()` [E: provisionerd/provisionerd.go:120-714 · Server].
  - `type Metrics struct` and `func NewMetrics(reg prometheus.Registerer) Metrics` register `coderd_provisionerd_*` and `coderd_workspace_builds_total` Prometheus metrics [E: provisionerd/provisionerd.go:155-216 · NewMetrics].
- `package proto` (`provisionerd/proto`):
  - `provisionerd.proto` defines `ProvisionerDaemon` dRPC service (`AcquireJob` deprecated, `AcquireJobWithCancel`, `CommitQuota`, `UpdateJob`, `FailJob`, `CompleteJob`, `UploadFile`, `DownloadFile`) and `AcquiredJob`, `FailedJob`, `CompletedJob`, `Log`, `UpdateJobRequest/Response`, `CommitQuotaRequest/Response`, `CancelAcquire`, `FileRequest` [E: provisionerd/proto/provisionerd.proto:10-205 · ProvisionerDaemon].
  - `type QuotaCommitter interface` [E: provisionerd/proto/quota.go:5-7 · QuotaCommitter].
  - `const CurrentMajor = 1`, `const CurrentMinor = 20`, `var CurrentVersion = apiversion.New(CurrentMajor, CurrentMinor)` [E: provisionerd/proto/version.go:113-123 · CurrentVersion].
- `package runner` (`provisionerd/runner`):
  - `const MissingParameterErrorCode`, `RequiredTemplateVariablesErrorCode`, `InsufficientQuotaErrorCode` [E: provisionerd/runner/runner.go:29-38 · InsufficientQuotaErrorCode].
  - `type JobUpdater interface`, `type QuotaCommitter interface`, `type FileDownloader interface`, `type Metrics struct`, `type Options struct` [E: provisionerd/runner/runner.go:87-122 · Options].
  - `func New(ctx context.Context, job *proto.AcquiredJob, opts Options) *Runner` and `type Runner struct` with `Run()`, `Cancel()`, `Done()`, `Fail(ctx, *proto.FailedJob)`, `ForceStop()` [E: provisionerd/runner/runner.go:124-325 · Runner].

## Internal structure and key flows

1. **Daemon connection & job acquisition (`Server.connect`, `Server.acquireLoop`)**:
   - `connect()` dials `coderd` with exponential backoff (`50ms` to `10s`), aborts immediately on `context.Canceled` or HTTP `403 Forbidden` (`*codersdk.Error`), closes `initConnectionCh` on first connection, and feeds the active `DRPCProvisionerDaemonClient` on `clientCh` until disconnected or closed [E: provisionerd/provisionerd.go:219-278 · Server.connect].
   - `acquireLoop()` pulls clients via `p.client()` and calls `acquireAndRunOne`, which opens `AcquireJobWithCancel` (`acquireGraceful` sends `CancelAcquire` on `shuttingDownCh`), restores OpenTelemetry trace context from `job.TraceMetadata`, connects to the provisioner via `Connector.Connect`, and runs `runner.New(...).Run()` [E: provisionerd/provisionerd.go:292-465 · Server.acquireAndRunOne].
   - RPC calls (`CommitQuota`, `UpdateJob`, `FailJob`, `CompleteJob`, `UploadModuleFiles`, `DownloadFile`) wrap `clientDoWithRetries` (`25ms` to `5s` backoff on `yamux.ErrSessionShutdown`, `io.EOF`, `fasthttputil.ErrInmemoryListenerClosed`, `context.Canceled`) [E: provisionerd/provisionerd.go:467-628 · clientDoWithRetries].
   - When `CompletedJob_TemplateImport_.ModuleFiles` pushes message size over `drpcsdk.MaxMessageSize`, `CompleteJob` hashes `ModuleFiles` with SHA-256 and streams chunks via `UploadModuleFiles` (`5m` timeout) before sending `CompleteJob` [E: provisionerd/provisionerd.go:523-622 · Server.CompleteJob].
2. **Job execution (`Runner.Run`, `doCleanFinish`, `heartbeatRoutine`)**:
   - `Runner.Run` tracks Prometheus gauges/histograms/counters, spawns `doCleanFinish` and `heartbeatRoutine`, and waits on `r.cond` until `failedJob != nil || completedJob != nil`, then sends `FailJob` or `CompleteJob` (falling back to `FailJob` if `CompleteJob` errors) unless `okToSend` was cleared by `Fail` or `ForceStop` [E: provisionerd/runner/runner.go:181-253 · Runner.Run].
   - `heartbeatRoutine` ticks at `updateInterval`, calls `sendHeartbeat` (skipping if `lastUpdate` is newer than `updateInterval`), fails the job on error, or triggers `r.Cancel()` when `resp.Canceled` is true and schedules `forceCancelInterval` timeout to call `r.Fail(...)` [E: provisionerd/runner/runner.go:327-349 · Runner.sendHeartbeat; provisionerd/runner/runner.go:472-519 · Runner.heartbeatRoutine].
   - `doCleanFinish` opens a `provisioner.Session(ctx)`, queues `"Cleaning Up"` and flushes logs on exit, and dispatches `runTemplateImport`, `runTemplateDryRun`, or `runWorkspaceBuild`:
     - `runTemplateImport`: `configure` -> `init` (captures `ModuleFiles` chunked upload and validates SHA-256) -> `Parse` -> `UpdateJob` (sends template variables/tags/readme, receives filtered `VariableValues`) -> `plan`+`graph` for `START` -> `plan`+`graph` for `STOP` [E: provisionerd/runner/runner.go:521-754 · Runner.runTemplateImport; provisionerd/runner/init.go:15-158 · Runner.init].
     - `runTemplateDryRun`: fills defaults (`http://localhost:3000`, `"dryrun"`, `"dryrunner"`, random UUIDs), runs `configure` -> `init` -> `plan`+`graph` (`SOURCE_PLAN`) [E: provisionerd/runner/runner.go:756-824 · Runner.runTemplateDryRun].
     - `runWorkspaceBuild`: optionally downloads cached module tar via `DownloadFile` -> `configure` -> `init(omitModules=true)` -> `plan` -> `commitQuota` (for `START`/`STOP` if `DailyCost != 0`) -> `apply` -> `graph(SOURCE_STATE)` [E: provisionerd/runner/runner.go:880-1088 · Runner.runWorkspaceBuild].
   - Each provisioner RPC (`init`, `plan`, `apply`, `graph`) spawns a goroutine that forwards `<-r.notCanceled.Done()` into a `Request_Cancel` message while streaming `Response_Log` lines into `queueLog` [E: provisionerd/runner/init.go:72-87 · Runner.init; provisionerd/runner/plan.go:22-37 · Runner.plan; provisionerd/runner/apply.go:21-36 · Runner.apply; provisionerd/runner/graph.go:22-37 · Runner.graph].

## Dependencies

- Internal:
  - `apiversion`, `coderd/tracing`, `coderd/util/strings`, `codersdk`, `codersdk/drpcsdk`, `provisionersdk`, `provisionersdk/proto` [E: provisionerd/proto/version.go:3 · CurrentVersion; provisionerd/provisionerd.go:25-31 · New; provisionerd/runner/runner.go:23-26 · Runner].
  - Test helpers: `provisionersdk/tfpath`, `testutil` [E: provisionerd/provisionerd_test.go:31-32 · TestProvisionerd].
- External:
  - `github.com/hashicorp/yamux`, `github.com/prometheus/client_golang/prometheus{,/promauto}`, `github.com/valyala/fasthttp/fasthttputil`, `go.opentelemetry.io/otel/{attribute,codes,semconv/v1.14.0,trace}`, `golang.org/x/xerrors`, `google.golang.org/protobuf/proto`, `cdr.dev/slog/v3`, `github.com/coder/retry`, `github.com/google/uuid` [E: provisionerd/provisionerd.go:14-32 · New; provisionerd/runner/runner.go:14-22 · Runner].
  - Test deps: `github.com/spf13/afero`, `github.com/stretchr/testify/{assert,require}`, `go.uber.org/atomic`, `go.uber.org/goleak`, `storj.io/drpc/{drpcmux,drpcserver}` [E: provisionerd/provisionerd_test.go:14-21 · TestMain].

## Data

- Protobuf wire schemas (`provisionerd.proto` v1.20) for `AcquiredJob`, `CompletedJob`, `FailedJob`, `UpdateJobRequest/Response`, `CommitQuotaRequest/Response`, `FileRequest`, and `provisioner.FileUpload` [E: provisionerd/proto/provisionerd.proto:13-205 · AcquiredJob; provisionerd/proto/version.go:114-123 · CurrentVersion].
- In-memory state: `Server.activeJob` (`*runner.Runner`) and lifecycle channels (`clientCh`, `closedCh`, `shuttingDownCh`, `acquireDoneCh`, `initConnectionCh`), plus `Runner.queuedLogs`, `lastUpdate`, `failedJob`, `completedJob` [E: provisionerd/provisionerd.go:120-153 · Server; provisionerd/runner/runner.go:47-85 · Runner].

## Configuration

- `provisionerd.Options`: `ExternalProvisioner`, `ForceCancelInterval` (default `10m`), `UpdateInterval` (default `5s`), `LogBufferInterval` (default `250ms`), `Connector`, `TracerProvider`, `Metrics` [E: provisionerd/provisionerd.go:58-95 · Options].
- `Runner` defaults `TemplateDryRun` metadata fallbacks (`CoderUrl: "http://localhost:3000"`, `WorkspaceName: "dryrun"`, `WorkspaceOwner: "dryrunner"`) when omitted [E: provisionerd/runner/runner.go:761-772 · Runner.runTemplateDryRun].

## Side effects

- Spawns background goroutines in `New` (`connect`, `acquireLoop`), `acquireGraceful`, `LocalProvisioners.Connect`, `Runner.Run`, `Runner.queueLog`, and each `init`/`plan`/`apply`/`graph` call [E: provisionerd/provisionerd.go:114-116 · New; provisionerd/runner/runner.go:218-219 · Runner.Run].
- Sends workspace build logs (with `redactVariableValues` masking `Sensitive` variable values as `"*redacted*"`), state bytes, and resource metadata over dRPC to `coderd` [E: provisionerd/runner/runner.go:433-454 · Runner.do; provisionerd/runner/runner.go:1189-1203 · redactVariableValues].
- Emits Prometheus gauges/counters/histograms (`coderd_provisionerd_jobs_current`, `coderd_provisionerd_num_daemons`, `coderd_provisionerd_job_timings_seconds`, `coderd_workspace_builds_total`, `coderd_provisionerd_workspace_build_timings_seconds`) and OpenTelemetry spans [E: provisionerd/provisionerd.go:159-216 · NewMetrics; provisionerd/runner/runner.go:182-212 · Runner.Run].

## Error handling and resilience

- `clientDoWithRetries` retries transient transport errors (`yamux.ErrSessionShutdown`, `io.EOF`, `fasthttputil.ErrInmemoryListenerClosed`, `context.Canceled` when RPC ctx is still valid) with exponential backoff [E: provisionerd/provisionerd.go:467-493 · clientDoWithRetries].
- `UploadModuleFiles` intentionally breaks `retryable(err)` wrapping (`%s`) after stream sends begin so partially uploaded streams fail cleanly rather than retrying inside `Send` [E: provisionerd/provisionerd.go:543-565 · Server.UploadModuleFiles].
- `Server.Shutdown` cancels job acquisition cleanly via `CancelAcquire` and optionally cancels the active job; `Server.Close` reports a `FailedJob` within a `1s` timeout and falls back to `ForceStop()` [E: provisionerd/provisionerd.go:644-714 · Server.Shutdown].
- `failedJobf` inspects error text for `missing parameter` and `required template variables` (explicitly excluding `insufficient quota`, which is only set via `failedWorkspaceBuildfCode`) [E: provisionerd/runner/runner.go:40-43 · errorCodes; provisionerd/runner/runner.go:1109-1138 · Runner.failedJobf].

## Tests

- `provisionerd/provisionerd_test.go` (`1,426` lines) runs `goleak.VerifyTestMain` and tests `InstantClose`, `ConnectErrorClose`, `CloseCancelsJob`, `LargePayloads` (`3 MiB` payloads), `RunningPeriodicUpdate`, `TemplateImport` (with tar extraction), `TemplateDryRun`, `WorkspaceBuild`, `WorkspaceBuildQuotaExceeded`, `WorkspaceBuildFailComplete`, `ShutdownNoCoderd`, `Shutdown`, `ShutdownFromJob`, `ReconnectAndFail`, `ReconnectAndComplete`, and `UpdatesBeforeComplete` [E: provisionerd/provisionerd_test.go:35-1194 · TestProvisionerd].
- `provisionerd/runner/runner_internal_test.go` (`20` lines) tests `TestFailedWorkspaceBuildfDoesNotInferQuotaErrorCode` [E: provisionerd/runner/runner_internal_test.go:11-20 · TestFailedWorkspaceBuildfDoesNotInferQuotaErrorCode].
- Note: `UploadModuleFiles`, `DownloadFile`, `CompleteJob` oversized module upload, `runWorkspaceBuild` cached module download, and `Runner.ForceStop` lack unit tests in `provisionerd/`.

## Features implemented here

- Provisioner daemon reconnect/backoff loop, graceful `AcquireJobWithCancel` shutdown, chunked large module artifact upload/download, quota enforcement, debounced job log streaming, and Terraform/Echo multi-stage orchestration (`init`, `parse`, `plan`, `apply`, `graph`) [E: provisionerd/provisionerd.go:219-714 · Server; provisionerd/runner/runner.go:181-1187 · Runner].

## Markers

- `// TODO workspace_tags` [E: provisionerd/runner/runner.go:552 · Runner.runTemplateImport].
- `//nolint:revive` on `Server.Shutdown` and `Runner.init` [E: provisionerd/provisionerd.go:643 · Server.Shutdown; provisionerd/runner/init.go:14 · Runner.init].
- `option deprecated = true;` on `ProvisionerDaemon.AcquireJob` [E: provisionerd/proto/provisionerd.proto:176-178 · ProvisionerDaemon].

## Findings

1. **Unreachable `> 100` log batch flush and perpetual timer reset in `Runner.queueLog`**: When `r.flushLogsTimer != nil`, line 1156 returns immediately before reaching `if len(r.queuedLogs) > 100` on line 1159, and `flushQueuedLogs` calls `r.flushLogsTimer.Stop()` without setting `r.flushLogsTimer = nil`; thus after the first log entry, high-volume log bursts never trigger the 100-entry safety flush and continuously `Reset` the timer [E: provisionerd/runner/runner.go:1150-1176 · Runner.queueLog].
2. **Data race on `r.failedJob` in `Runner.Run()` deferred metrics closure**: The `defer func()` at line 188 runs *after* `defer r.mutex.Unlock()` at line 215 (LIFO order) and reads `r.failedJob != nil` at line 190 without holding `r.mutex`, racing with concurrent `Runner.Fail` or `Runner.ForceStop` writes to `r.failedJob` [E: provisionerd/runner/runner.go:188-216 · Runner.Run; provisionerd/runner/runner.go:276-279 · Runner.Fail].
3. **Wrong error field logged when `graph` fails in `runWorkspaceBuild`**: Line 1050 logs `slog.F("error", planComplete.Error)` instead of `graphComplete.Error`; because `planComplete.Error` was already verified empty at line 972, the warn log always records an empty error string [E: provisionerd/runner/runner.go:1048-1051 · Runner.runWorkspaceBuild].
4. **`Runner.apply` formats `"plan"` error message and omits `FailedJob_WorkspaceBuild` type**: Line 61 returns `r.failedJobf("unexpected plan response type %T", msg.Type)` instead of `"unexpected apply response type %T"` and omits the `WorkspaceBuild` oneof wrapper set by lines 19 and 41 [E: provisionerd/runner/apply.go:19-62 · Runner.apply].
5. **`Server.acquireAndRunOne` wraps `nil` error on `Connector.Connect` failure**: When `resp.Error != nil` and `p.FailJob` returns `err == nil`, line 411 returns `xerrors.Errorf("failed to report provisioner job failed: %w", err)` (non-nil error wrapping `nil`), causing `acquireLoop` to treat a handled connector failure as an acquisition failure and back off/log a warning [E: provisionerd/provisionerd.go:403-412 · Server.acquireAndRunOne].
6. **Blocking `respCh` send/receive ignores context cancellation**: `LocalProvisioners.Connect` sends to `respCh` in a goroutine without selecting on `ctx.Done()` [E: provisionerd/localprovisioners.go:24-26 · LocalProvisioners.Connect], and `acquireAndRunOne` blocks unconditionally on `resp := <-respCh` [E: provisionerd/provisionerd.go:400-402 · Server.acquireAndRunOne].
7. **`CompleteJob` oversized module upload guard leaves non-module payload unchecked**: Line 610 only offloads `ModuleFiles` if `messageSize-len(ModuleFiles) < drpcsdk.MaxMessageSize`; if `StartResources`, `Plan`, and `RichParameters` alone exceed `MaxMessageSize`, it skips `UploadModuleFiles` and fails in `CompleteJob` [E: provisionerd/provisionerd.go:607-626 · Server.CompleteJob].
8. **High-cardinality Prometheus labels on `coderd_workspace_builds_total`**: `WorkspaceBuilds` uses `workspace_owner`, `workspace_name`, `template_name`, and `template_version` labels, creating unbounded time series proportional to all users/workspaces/template versions [E: provisionerd/provisionerd.go:192-197 · NewMetrics].
9. **Timing-dependent `time.Sleep(50 * time.Millisecond)` in reconnect tests**: `ReconnectAndFail` and `ReconnectAndComplete` use `time.Sleep(50 * time.Millisecond)` to wait for reconnection [E: provisionerd/provisionerd_test.go:959 · TestProvisionerd; provisionerd/provisionerd_test.go:1055 · TestProvisionerd].

## Doc discrepancies

- `provisionerd/runner/runner.go:501` comment states `"Mark the job as failed after a minute of pending cancellation."`, whereas `Options.ForceCancelInterval` defaults to `10 * time.Minute` [E: provisionerd/runner/runner.go:501-502 · Runner.heartbeatRoutine; provisionerd/provisionerd.go:79-81 · New].
- `provisionerd/proto/version.go:52` documents `'has_external_agent'` in `'CompleteJob.TemplateImport'`, whereas `provisionerd.proto:105` defines `bool has_external_agents = 13;` (plural) in `CompletedJob.TemplateImport` [E: provisionerd/proto/version.go:52 · CurrentVersion; provisionerd/proto/provisionerd.proto:105 · CompletedJob].

## Completeness

- Total files in module: `14` (`12` `FULL`, `2` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `12 / 12` (`4,093 / 4,093` lines).
- STRUCTURED files accounted for via ledger metadata: `2` (`provisionerd/proto/provisionerd.pb.go`, `2,269` lines; `provisionerd/proto/provisionerd_drpc.pb.go`, `507` lines; `0` lines read).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `provisionerd/localprovisioners.go` | SOURCE | FULL | 27 | 27 | `LocalProvisioners` in-process `Connector` map |
| `provisionerd/proto/provisionerd.pb.go` | GENERATED | STRUCTURED | 2269 | 0 | Generated Protobuf Go structs (structured metadata only) |
| `provisionerd/proto/provisionerd.proto` | SOURCE | FULL | 205 | 205 | `ProvisionerDaemon` dRPC service and job/log/file messages |
| `provisionerd/proto/provisionerd_drpc.pb.go` | GENERATED | STRUCTURED | 507 | 0 | Generated dRPC client/server stubs (structured metadata only) |
| `provisionerd/proto/quota.go` | SOURCE | FULL | 7 | 7 | `QuotaCommitter` interface |
| `provisionerd/proto/version.go` | SOURCE | FULL | 123 | 123 | Provisionerd API v1.2-v1.20 changelog and `CurrentVersion` (`1.20`) |
| `provisionerd/provisionerd.go` | SOURCE | FULL | 714 | 714 | `Server`, `Options`, `Metrics`, connect/acquire/retry/upload/shutdown |
| `provisionerd/provisionerd_test.go` | TEST | FULL | 1426 | 1426 | Daemon lifecycle, cancel, quota, reconnect, large payload, `goleak` tests |
| `provisionerd/runner/apply.go` | SOURCE | FULL | 64 | 64 | `Runner.apply` dRPC session loop and log/cancel forwarding |
| `provisionerd/runner/graph.go` | SOURCE | FULL | 64 | 64 | `Runner.graph` dRPC session loop and log/cancel forwarding |
| `provisionerd/runner/init.go` | SOURCE | FULL | 158 | 158 | `Runner.init` chunked module upload/download with SHA-256 verification |
| `provisionerd/runner/plan.go` | SOURCE | FULL | 64 | 64 | `Runner.plan` dRPC session loop and log/cancel forwarding |
| `provisionerd/runner/runner.go` | SOURCE | FULL | 1221 | 1221 | `Runner` state machine, heartbeat, log debouncing, import/dry-run/build flows |
| `provisionerd/runner/runner_internal_test.go` | TEST | FULL | 20 | 20 | `TestFailedWorkspaceBuildfDoesNotInferQuotaErrorCode` |
