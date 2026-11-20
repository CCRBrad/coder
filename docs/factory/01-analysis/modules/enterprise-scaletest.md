# Module Dossier: `enterprise-scaletest`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `enterprise-scaletest`

## Purpose

The `enterprise/scaletest` module provides two enterprise scale-testing components: `agentfake`, which simulates large fleets of Coder workspace agents (`coder_external_agent`) over dRPC for load testing `coderd` without running real containers [E: enterprise/scaletest/agentfake/agent.go:53-74 · Agent; enterprise/scaletest/agentfake/manager.go:80-98 · Manager], and `prebuilds`, which contains a manual multi-template prebuilds lifecycle regression test [E: enterprise/scaletest/prebuilds/run_test.go:21-141 · TestRun].

## Public interface

- `agentfake` agent and options (`agent.go`):
  - `type Agent struct`, `type Option func(*Agent)`, `func NewAgent(logger slog.Logger, coderURL *url.URL, token string, opts ...Option) *Agent` [E: enterprise/scaletest/agentfake/agent.go:54-137 · NewAgent].
  - `func WithClock(c quartz.Clock) Option`, `func WithDialer(d rpcDialer) Option`, `func WithMetrics(m *Metrics) Option`, `func WithFirstConnect(ch chan<- time.Duration) Option`, `func WithConnectionReports(interval, duration time.Duration) Option` [E: enterprise/scaletest/agentfake/agent.go:83-124 · WithClock].
  - `func (a *Agent) Run(ctx context.Context) error`, `func (a *Agent) Close()` [E: enterprise/scaletest/agentfake/agent.go:143-171 · Agent.Run; enterprise/scaletest/agentfake/agent.go:442-446 · Agent.Close].
- `agentfake` supervisor and error helpers (`manager.go`):
  - `type ExternalAgentClient interface { User(...); Template(...); TemplatesByOrganization(...); Workspaces(...) }` [E: enterprise/scaletest/agentfake/manager.go:32-37 · ExternalAgentClient].
  - `type TokenInfo struct`, `type ManagerOptions struct`, `type Manager struct` [E: enterprise/scaletest/agentfake/manager.go:48-98 · Manager].
  - `func NewManager(logger slog.Logger, coderURL *url.URL, client ExternalAgentClient, db database.Store, opts ManagerOptions) *Manager` [E: enterprise/scaletest/agentfake/manager.go:107-118 · NewManager].
  - `func (m *Manager) Run(ctx context.Context) error`, `func (m *Manager) Close()`, `func (m *Manager) ResolveTemplateAndOwner(ctx context.Context) error`, `func (m *Manager) EnumerateExternalAgents(ctx context.Context) ([]TokenInfo, error)` [E: enterprise/scaletest/agentfake/manager.go:125-327 · Manager.Run].
  - `func IsFatalEnumerationError(err error) bool` [E: enterprise/scaletest/agentfake/manager.go:426-443 · IsFatalEnumerationError].
- `agentfake` Prometheus metrics (`metrics.go`):
  - `type Metrics struct { ConnectedAgents prometheus.Gauge; DERPMapsReceived prometheus.Counter }`, `func NewMetrics(reg prometheus.Registerer) *Metrics` [E: enterprise/scaletest/agentfake/metrics.go:7-32 · NewMetrics].

## Internal structure and key flows

1. **Manager orchestration (`Manager.Run`)**:
   - Validates `opts.Template != ""`, optionally polls `waitForWorkspaceCount` until `Workspaces(Limit: 1).Count` falls within `[ExpectedAgents - ExpectedAgentsTolerance, ExpectedAgents + ExpectedAgentsTolerance]` every `5s` [E: enterprise/scaletest/agentfake/manager.go:43-44 · workspaceCountPollInterval; enterprise/scaletest/agentfake/manager.go:126-135 · Manager.Run; enterprise/scaletest/agentfake/manager.go:367-420 · Manager.waitForWorkspaceCount].
   - Calls `ResolveTemplateAndOwner` to resolve `templateID` (either UUID or org-wide name search via `parseTemplate`, duplicated from `cli/exp_scaletest.go`) and optional `ownerID` [E: enterprise/scaletest/agentfake/manager.go:308-360 · Manager.ResolveTemplateAndOwner].
   - Retries `EnumerateExternalAgents` up to `5` times via `backoff.ExponentialBackOff` (`1s` initial, `5s` max), aborting immediately on `400`, `401`, `403`, or `404` SDK errors [E: enterprise/scaletest/agentfake/manager.go:40-42 · maxEnumerateRetries; enterprise/scaletest/agentfake/manager.go:229-252 · Manager.enumerateWithRetry; enterprise/scaletest/agentfake/manager.go:426-443 · IsFatalEnumerationError].
   - Queries `db.GetExternalAgentTokensByTemplateID` as `dbauthz.AsSystemRestricted(ctx)`, builds one `Agent` per `TokenInfo`, runs them under an `errgroup.Group`, and spawns a background goroutine reading `firstConnectCh` to log mean, p95, and p99 connection times [E: enterprise/scaletest/agentfake/manager.go:145-217 · Manager.Run; enterprise/scaletest/agentfake/manager.go:258-296 · Manager.EnumerateExternalAgents].
2. **Fake agent dRPC loop (`Agent.Run` / `Agent.connectAndServe`)**:
   - Lazily constructs `agentsdk.New(a.coderURL, agentsdk.WithFixedToken(a.token))` if no `rpcDialer` is injected, and loops reconnecting every `1s` (`reconnectBackoff`) until `runCtx` is canceled [E: enterprise/scaletest/agentfake/agent.go:34 · reconnectBackoff; enterprise/scaletest/agentfake/agent.go:143-171 · Agent.Run].
   - On each connection, calls `ConnectRPC29WithRole(ctx, "agent")`, increments `ConnectedAgents`, records first-connect latency once via `firstConnected.CompareAndSwap(false, true)`, sends non-fatal `UpdateLifecycle(READY)`, and fetches `GetManifest` [E: enterprise/scaletest/agentfake/agent.go:182-236 · Agent.connectAndServe].
   - Spawns three child goroutines bound to per-connection `connCtx`: `runMetadata` (fatal on RPC error), `runDERPMapSubscriber` (fatal on stream error), and `runConnectionReports` (non-fatal) [E: enterprise/scaletest/agentfake/agent.go:219-266 · Agent.connectAndServe].
3. **Synthetic telemetry (`runMetadata`, `runDERPMapSubscriber`, `runConnectionReports`)**:
   - `runMetadata` ticks every `1s`, recovers manifest interval seconds from `int64(d.GetInterval().AsDuration())` (clamped to `1s` floor), builds a `3072`-byte base64 payload prefixed with `fake-agent-metadata workspace=<id> `, and calls `BatchUpdateMetadata` [E: enterprise/scaletest/agentfake/agent.go:303-378 · Agent.runMetadata].
   - `runDERPMapSubscriber` consumes `tailnetClient.StreamDERPMaps`, converts each proto map with `tailnet.DERPMapFromProto`, and increments `DERPMapsReceived` [E: enterprise/scaletest/agentfake/agent.go:272-294 · Agent.runDERPMapSubscriber].
   - `runConnectionReports` ticks at `min(interval, duration)` and alternates `ReportConnection` `CONNECT` and `DISCONNECT` SSH events sharing a per-session `uuid.UUID` [E: enterprise/scaletest/agentfake/agent.go:383-439 · Agent.runConnectionReports].
4. **Prebuilds regression runner (`prebuilds/run_test.go`)**:
   - Skips unconditionally (`t.Skip`); when enabled, stands up `coderdenttest` with a real Terraform external provisioner, pauses prebuild reconciliation, coordinates `2` `scaletest/prebuilds.Runner` instances across four `sync.WaitGroup` barriers (`setup`, `creation`, `deletionSetup`, `deletion`), verifies workspace counts, and cleans up [E: enterprise/scaletest/prebuilds/run_test.go:21-141 · TestRun].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/agent/proto`, `codersdk`, `codersdk/agentsdk`, `tailnet`, `tailnet/proto`, `coderd/database`, `coderd/database/dbauthz` [E: enterprise/scaletest/agentfake/agent.go:16-19 · Agent; enterprise/scaletest/agentfake/manager.go:19-21 · Manager].
  - `github.com/coder/coder/v2/enterprise/coderd/coderdenttest`, `enterprise/coderd/license`, `scaletest/prebuilds` in `prebuilds/run_test.go` [E: enterprise/scaletest/prebuilds/run_test.go:13-16 · TestRun].
  - `github.com/coder/coder/v2/agent/agenttest`, `coderd/database/dbfake`, `dbgen`, `dbtestutil`, `provisionersdk/proto`, `testutil` in tests [E: enterprise/scaletest/agentfake/agent_test.go:19-26 · TestAgent_ConnectsAndReachesReady; enterprise/scaletest/agentfake/manager_test.go:19-25 · buildExternalAgentWorkspace].
- External:
  - `github.com/coder/quartz`, `github.com/cenkalti/backoff/v4`, `github.com/google/uuid`, `github.com/prometheus/client_golang/prometheus`, `golang.org/x/sync/errgroup`, `golang.org/x/xerrors`, `cdr.dev/slog/v3`, `google.golang.org/protobuf/types/known/timestamppb` [E: enterprise/scaletest/agentfake/agent.go:11-20 · Agent; enterprise/scaletest/agentfake/manager.go:13-18 · Manager; enterprise/scaletest/agentfake/metrics.go:3 · NewMetrics].
  - `github.com/stretchr/testify/{assert,require}`, `tailscale.com/tailcfg` in tests [E: enterprise/scaletest/agentfake/agent_test.go:13-15 · TestAgent_SubscribesToDERPMaps; enterprise/scaletest/agentfake/manager_test.go:12-13 · Test_Manager_EnumerateExternalAgents_returnsAllTokens].

## Data

- Reads workspace-agent auth tokens (`WorkspaceID`, `WorkspaceName`, `AgentID`, `AgentName`, `AgentToken`) directly from Postgres via `GetExternalAgentTokensByTemplateID` [E: enterprise/scaletest/agentfake/manager.go:48-54 · TokenInfo; enterprise/scaletest/agentfake/manager.go:271-288 · Manager.EnumerateExternalAgents].
- Emits synthetic base64 metadata strings (`~4096` chars from `3072` raw bytes) tagged with `workspace=<uuid>` and synthetic SSH `Connection` events (`Ip: "127.0.0.1"`) [E: enterprise/scaletest/agentfake/agent.go:334-340 · Agent.runMetadata; enterprise/scaletest/agentfake/agent.go:423-431 · Agent.sendConnection].

## Configuration

- `Agent` options: `WithClock`, `WithDialer`, `WithMetrics`, `WithFirstConnect`, `WithConnectionReports`; constants `reconnectBackoff = 1s`, `metadataTickInterval = 1s`, `metadataValueBytes = 3072`, `metadataMinInterval = 1s` [E: enterprise/scaletest/agentfake/agent.go:33-51 · reconnectBackoff; enterprise/scaletest/agentfake/agent.go:83-124 · WithClock].
- `ManagerOptions`: `Template` (required), `Owner`, `Metrics`, `ExpectedAgents`, `ExpectedAgentsTolerance`, `ConnectionReportInterval`, `ConnectionReportDuration`, `Clock`; retry constants `maxEnumerateRetries = 5`, `initialEnumerateBackoff = 1s`, `maxEnumerateRetryBackoff = 5s`, `workspaceCountPollInterval = 5s` [E: enterprise/scaletest/agentfake/manager.go:39-78 · ManagerOptions].

## Side effects

- Opens persistent dRPC WebSocket connections to `coderd`, updates agent lifecycle to `READY`, writes synthetic `workspace_agent_metadata` batches, and inserts `connection_log` rows via `ReportConnection` [E: enterprise/scaletest/agentfake/agent.go:183-213 · Agent.connectAndServe; enterprise/scaletest/agentfake/agent.go:364-366 · Agent.runMetadata; enterprise/scaletest/agentfake/agent.go:423-431 · Agent.sendConnection].
- Registers Prometheus metrics `coder_scaletest_agentfake_connected_agents` and `coder_scaletest_agentfake_derp_maps_received_total` [E: enterprise/scaletest/agentfake/metrics.go:16-30 · NewMetrics].

## Error handling and resilience

- `Agent.Run` reconnects after `1s` backoff on connection close or fatal subroutine errors (`runMetadata`, `runDERPMapSubscriber`), while treating `UpdateLifecycle`, `GetManifest`, and `ReportConnection` failures as non-fatal warnings/debug logs [E: enterprise/scaletest/agentfake/agent.go:154-170 · Agent.Run; enterprise/scaletest/agentfake/agent.go:209-255 · Agent.connectAndServe].
- `Manager.enumerateWithRetry` distinguishes transient errors from permanent `400/401/403/404` SDK errors via `IsFatalEnumerationError` [E: enterprise/scaletest/agentfake/manager.go:236-251 · Manager.enumerateWithRetry; enterprise/scaletest/agentfake/manager.go:426-443 · IsFatalEnumerationError].

## Tests

- `agent_test.go`: `TestAgent_ConnectsAndReachesReady`, `TestAgent_SendsMetadata`, `TestAgent_ReportsConnections`, `TestAgent_SubscribesToDERPMaps`, `TestAgent_ReportsConnections_Disabled`, `TestAgent_ReconnectsOnDERPStreamError`, `TestAgent_ReconnectsOnMetadataError` [E: enterprise/scaletest/agentfake/agent_test.go:31-536 · TestAgent_ConnectsAndReachesReady].
- `manager_test.go`: `Test_Manager_EnumerateExternalAgents_returnsAllTokens`, `Test_Manager_ResolveTemplateAndOwner_invalidTokenIsFatal`, `Test_Manager_EnumerateExternalAgents_filtersByOwner`, `Test_Manager_EnumerateExternalAgents_excludesNonRunning` [E: enterprise/scaletest/agentfake/manager_test.go:170-313 · Test_Manager_EnumerateExternalAgents_returnsAllTokens].
- `prebuilds/run_test.go`: `TestRun` (unconditionally skipped) [E: enterprise/scaletest/prebuilds/run_test.go:21-25 · TestRun].

## Features implemented here

- High-scale external workspace agent simulator (`agentfake`) with lifecycle reporting, manifest-driven metadata batching, DERP map streaming, SSH connection log generation, first-connect latency percentiles, and Prometheus instrumentation [E: enterprise/scaletest/agentfake/agent.go:54-446 · Agent; enterprise/scaletest/agentfake/manager.go:83-472 · Manager; enterprise/scaletest/agentfake/metrics.go:7-53 · Metrics].

## Markers

- `// nolint:gocritic` on `dbauthz.AsSystemRestricted(ctx)` [E: enterprise/scaletest/agentfake/manager.go:270-271 · Manager.EnumerateExternalAgents].
- `//nolint:gocritic` (3 occurrences) on owner client calls in `prebuilds/run_test.go` [E: enterprise/scaletest/prebuilds/run_test.go:44-127 · TestRun].

## Findings

1. **Data race and missing lock in `Manager.Close`**: `Manager.Run` writes `m.agents` under `m.mu` (lines 159-161), but `Manager.Close` iterates `m.agents` without locking `m.mu`, causing a data race if `Close` is called concurrently with `Run` [E: enterprise/scaletest/agentfake/manager.go:159-161 · Manager.Run; enterprise/scaletest/agentfake/manager.go:221-225 · Manager.Close].
2. **Data race and no-op early call in `Agent.Close`**: `Agent.Run` assigns `a.cancel = cancel` (line 146) without synchronization while `Agent.Close` reads and invokes `a.cancel` unlocked; calling `Close()` before `Run()` sets `a.cancel` is also a silent no-op [E: enterprise/scaletest/agentfake/agent.go:145-147 · Agent.Run; enterprise/scaletest/agentfake/agent.go:442-446 · Agent.Close].
3. **Misleading log on fatal enumeration failure**: `Manager.enumerateWithRetry` logs `"enumeration failed, will retry"` inside the `if IsFatalEnumerationError(retryErr)` branch right before returning `backoff.Permanent(retryErr)` to stop retrying [E: enterprise/scaletest/agentfake/manager.go:242-245 · Manager.enumerateWithRetry].
4. **Large untested control surface in `Manager` and `prebuilds`**: `Manager.Run`, `waitForWorkspaceCount`, `enumerateWithRetry`, `collectFirstConnect`, `meanDuration`, `percentileDuration`, and `Manager.Close` have zero unit test coverage, and `prebuilds.TestRun` is unconditionally skipped via `t.Skip` [E: enterprise/scaletest/agentfake/manager_test.go:170-313 · Test_Manager_EnumerateExternalAgents_returnsAllTokens; enterprise/scaletest/prebuilds/run_test.go:21-25 · TestRun].
5. **`WithFirstConnect` and `Agent` metrics connection gauge are untested**: `TestAgent_SubscribesToDERPMaps` checks `DERPMapsReceived` but neither `ConnectedAgents` nor `WithFirstConnect` is asserted in `agent_test.go` [E: enterprise/scaletest/agentfake/agent_test.go:263-294 · TestAgent_SubscribesToDERPMaps].
6. **Non-deterministic `time.Sleep` in `TestAgent_ReportsConnections_Disabled`**: The test sleeps `testutil.IntervalSlow` to assert no connection reports were sent, violating repository concurrency test rules [E: enterprise/scaletest/agentfake/agent_test.go:357-360 · TestAgent_ReportsConnections_Disabled].
7. **`waitForWorkspaceCount` tolerance underflow**: `lo := m.opts.ExpectedAgents - m.opts.ExpectedAgentsTolerance` can become negative if tolerance exceeds expected agents (benign for non-negative `Count`, but unvalidated) [E: enterprise/scaletest/agentfake/manager.go:367-370 · Manager.waitForWorkspaceCount].
8. **Duplicate `parseTemplate` helper**: `parseTemplate` is explicitly duplicated from `cli/exp_scaletest.go` and relies on manual sync [E: enterprise/scaletest/agentfake/manager.go:329-334 · parseTemplate].

## Doc discrepancies

None observed; comments accurately note the duplicated `parseTemplate` helper and the `durationpb.Duration` seconds encoding quirk [E: enterprise/scaletest/agentfake/agent.go:311-316 · Agent.runMetadata; enterprise/scaletest/agentfake/manager.go:329-334 · parseTemplate].

## Completeness

- Total files in module: `6` (`6` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `6 / 6` (`2,003 / 2,003` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `enterprise/scaletest/agentfake/agent.go` | SOURCE | FULL | 446 | 446 | `Agent`, dRPC loop, metadata, DERP stream, connection reports |
| `enterprise/scaletest/agentfake/agent_test.go` | TEST | FULL | 572 | 572 | Agent lifecycle, metadata, connection report, reconnect tests |
| `enterprise/scaletest/agentfake/manager.go` | SOURCE | FULL | 472 | 472 | `Manager`, DB token enumeration, workspace count gate, stats |
| `enterprise/scaletest/agentfake/manager_test.go` | TEST | FULL | 319 | 319 | DB enumeration, owner filtering, fatal error classification tests |
| `enterprise/scaletest/agentfake/metrics.go` | SOURCE | FULL | 53 | 53 | Prometheus `ConnectedAgents` gauge and `DERPMapsReceived` counter |
| `enterprise/scaletest/prebuilds/run_test.go` | TEST | FULL | 141 | 141 | Skipped multi-runner prebuilds regression test |
