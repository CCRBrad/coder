# Module Dossier: support

Pack version: 1 | Generated: 2026-11-20T12:28:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

## Purpose

The `support` Go package collects diagnostic data about a Coder deployment, its network and DERP connectivity, an optional workspace and its template, an optional workspace agent (including logs, Tailnet diagnostics, and requested workspace files), and optional server/agent Go pprof profiles into a single sanitized `Bundle` structure [E: support/support.go:38-50 · Bundle] [E: support/support.go:1088-1199 · Run]. Its primary consumer is the `coder support bundle` CLI command in `cli/support.go` [E: cli/support.go:133 · runSupportBundle] [E: cli/support.go:264-276 · runSupportBundle]. Because collected data may still contain sensitive details despite environment variable sanitization, the package warns callers to treat the resulting bundle as secret [E: support/support.go:38-40 · Bundle].

## Public interface

Exported types and fields:

- `Bundle` (`Deployment`, `Network`, `Workspace`, `Agent`, `Logs`, `CLILogs`, `NamedTemplate`, `Pprof`) [E: support/support.go:41-50 · Bundle]
- `Deployment` (`BuildInfo`, `Config`, `Experiments`, `HealthReport`, `Licenses`, `Stats`, `Entitlements`, `HealthSettings`, `Workspaces`, `Prometheus`) [E: support/support.go:52-63 · Deployment]
- `Network` (`ConnectionInfo`, `CoordinatorDebug`, `Netcheck`, `TailnetDebug`, `Interfaces`) [E: support/support.go:65-71 · Network]
- `Netcheck` (`Report`, `Error`, `Logs`) [E: support/support.go:73-77 · Netcheck] (defined in the package, though `Network.Netcheck` uses `*derphealth.Report`) [E: support/support.go:68 · Network]
- `Workspace` (`Workspace`, `Parameters`, `Template`, `TemplateVersion`, `TemplateFileBase64`, `BuildLogs`) [E: support/support.go:79-86 · Workspace]
- `Agent` (`Agent`, `ConnectionInfo`, `ListeningPorts`, `Logs`, `WorkspaceFilesArchive`, `ClientMagicsockHTML`, `AgentMagicsockHTML`, `Manifest`, `PeerDiagnostics`, `PingResult`, `Prometheus`, `StartupLogs`) [E: support/support.go:88-101 · Agent]
- `TemplateDump` (`Template`, `TemplateVersion`, `TemplateFileBase64`) [E: support/support.go:103-107 · TemplateDump]
- `Pprof` (`Server`, `Agent`) and `PprofCollection` (`Heap`, `Allocs`, `Profile`, `Block`, `Mutex`, `Goroutine`, `Threadcreate`, `Trace`, `Cmdline`, `Symbol`, `CollectedAt`, `EndpointURL`) [E: support/support.go:109-127 · PprofCollection]
- `Deps` (`Client`, `Log`, `WorkspaceID`, `AgentID`, `WorkspacesTotalCap`, `TemplateID`, `WorkspaceFilePatterns`, `CollectPprof`) [E: support/support.go:130-150 · Deps]

Exported functions:

- `Run(ctx context.Context, d *Deps) (*Bundle, error)` [E: support/support.go:1088 · Run]
- `CanGenerateFull(ctx context.Context, client *codersdk.Client) (bool, error)` [E: support/support.go:1058 · CanGenerateFull]
- `DeploymentInfo(ctx context.Context, client *codersdk.Client, log slog.Logger, workspacesCap int) Deployment` [E: support/support.go:152 · DeploymentInfo]
- `NetworkInfo(ctx context.Context, client *codersdk.Client, log slog.Logger) Network` [E: support/support.go:371 · NetworkInfo]
- `WorkspaceInfo(ctx context.Context, client *codersdk.Client, log slog.Logger, workspaceID uuid.UUID) Workspace` [E: support/support.go:449 · WorkspaceInfo]
- `AgentInfo(ctx context.Context, client *codersdk.Client, log slog.Logger, agentID uuid.UUID, workspaceFilePatterns []string) Agent` [E: support/support.go:542 · AgentInfo]
- `PprofInfo(ctx context.Context, client *codersdk.Client, log slog.Logger) *PprofCollection` [E: support/support.go:743 · PprofInfo]
- `PprofInfoFromArchive(ctx context.Context, client *codersdk.Client, log slog.Logger, duration time.Duration) (*PprofCollection, error)` [E: support/support.go:859 · PprofInfoFromArchive]
- `PprofInfoFromAgent(ctx context.Context, conn workspacesdk.AgentConn, log slog.Logger) *PprofCollection` [E: support/support.go:942 · PprofInfoFromAgent]
- `VersionSupportsPprof(version string) bool` [E: support/support.go:1206 · VersionSupportsPprof]

## Internal structure and key flows

`Run` orchestrates collection in two stages [E: support/support.go:1088-1199 · Run]:

1. **Setup and auth gate**: Verifies `d.Client != nil`, attaches an `sloghuman.Sink` over a `strings.Builder` to `d.Log` and calls `d.Client.SetLogger(d.Log)`, schedules a `defer` splitting captured log lines into `b.Logs`, and validates the session via `d.Client.User(ctx, codersdk.Me)` [E: support/support.go:1090-1107 · Run].
2. **Parallel data collection (`errgroup.Group`)**: Concurrently runs:
   - `DeploymentInfo`: Fetches build info, deployment config, health report, experiments, licenses (ignoring 404 for AGPL), deployment stats, entitlements, health settings, and paginated workspaces (`limit = 200`) up to `workspacesCap`, sanitizing agent env vars in-place and optionally fetching `/api/v2/debug/metrics` when `d.Config.Values.Prometheus.Enable.Value()` is true [E: support/support.go:152-337 · DeploymentInfo]. `Run` then enforces `totalCap` truncation on `di.Workspaces` and logs a warning if `origTotal > len(di.Workspaces.Workspaces)` [E: support/support.go:1115-1130 · Run].
   - `WorkspaceInfo`: Fetches the target `Workspace` (if `workspaceID != uuid.Nil`), sanitizes its agents' env vars, then concurrently fetches build logs, active template version + zip archive (base64-encoded), template metadata, and build parameters [E: support/support.go:449-540 · WorkspaceInfo].
   - `NetworkInfo`: Concurrently fetches `/api/v2/debug/coordinator`, `/api/v2/debug/tailnet`, generic agent connection info + `derphealth.Report`, and `healthsdk.RunInterfacesReport()` [E: support/support.go:371-447 · NetworkInfo].
   - `AgentInfo`: Concurrently fetches workspace agent metadata (sanitizing env vars), startup logs, and delegates live agent diagnostics to `connectedAgentInfo`, which dials the agent via `workspacesdk.New(client).DialAgent`, awaits reachability, and collects client/agent Magicsock HTML, Prometheus metrics, ping result, peer diagnostics, manifest (with env var sanitization), last 24h debug logs (`supportBundleAgentLogLookback`), listening ports, and optional `BundleFiles` tar archive (falling back to `unsupportedWorkspaceFilesArchive` on 404) [E: support/support.go:36 · supportBundleAgentLogLookback] [E: support/support.go:542-741 · AgentInfo].
   - Optional `NamedTemplate`: When `d.TemplateID != uuid.Nil`, fetches template, its `ActiveVersionID`, and downloads the template zip encoded as base64 [E: support/support.go:1151-1188 · Run].
3. **Optional pprof collection**: After `eg.Wait()`, if `d.CollectPprof` is true, `collectPprof` checks `b.Deployment.BuildInfo != nil` and `VersionSupportsPprof(b.Deployment.BuildInfo.Version)` (`>= v2.28.0`) [E: support/support.go:1194-1236 · collectPprof]. It tries consolidated `PprofInfoFromArchive` (30s duration on `/api/v2/debug/profile`), falling back to `PprofInfo` (individual `/api/v2/debug/pprof/*` endpoints), and if `d.AgentID != uuid.Nil`, dials the agent again and runs `PprofInfoFromAgent` over TCP `127.0.0.1:6060` [E: support/support.go:1241-1279 · collectPprof].

`CanGenerateFull` checks `codersdk.ResourceDeploymentConfig` `ActionRead` via `client.AuthCheck` to let the CLI warn or distinguish full vs. partial support bundles [E: support/support.go:1058-1085 · CanGenerateFull].

## Dependencies

External Go modules:

- `github.com/google/uuid` [E: support/support.go:19 · imports]
- `golang.org/x/mod/semver` [E: support/support.go:20 · imports]
- `golang.org/x/sync/errgroup` [E: support/support.go:21 · imports]
- `golang.org/x/xerrors` [E: support/support.go:22 · imports]
- `tailscale.com/ipn/ipnstate`, `tailscale.com/net/netcheck` [E: support/support.go:23-24 · imports]
- `cdr.dev/slog/v3`, `cdr.dev/slog/v3/sloggers/sloghuman` [E: support/support.go:26-27 · imports]
- Test-only: `github.com/stretchr/testify/assert`, `github.com/stretchr/testify/require`, `go.uber.org/goleak`, `github.com/coder/serpent`, `cdr.dev/slog/v3/sloggers/slogtest` [E: support/support_test.go:15-33 · imports]

Internal packages:

- `coderd/healthcheck/derphealth` [E: support/support.go:28 · imports]
- `codersdk`, `codersdk/agentsdk`, `codersdk/healthsdk`, `codersdk/workspacesdk` [E: support/support.go:29-32 · imports]
- `tailnet` [E: support/support.go:33 · imports]
- Test-only: `agent`, `agent/agentfiles`, `agent/agenttest`, `coderd/coderdtest`, `coderd/database`, `coderd/database/dbfake`, `coderd/database/dbtime`, `testutil` [E: support/support_test.go:22-32 · imports]

Callers in repo:

- `cli/support.go` (`CanGenerateFull`, `Deps`, `Run`, `Bundle`, `Pprof`, `PprofCollection`) [E: cli/support.go:133-692 · runSupportBundle]
- `enterprise/coderd/experimentrules_test.go` (`support.Run`) [E: enterprise/coderd/experimentrules_test.go:264 · TestExperimentRules]

## Data

- In-memory structs serialized to JSON by callers (`cli/support.go` writes JSON and extracts binary fields like `CLILogs`, `Agent.Logs`, `WorkspaceFilesArchive`, `Pprof` into zip entries) [E: support/support.go:41-127 · Bundle] [E: cli/support.go:461-692 · writeBundle].
- `Bundle.CLILogs` is declared on `Bundle` and populated externally by `cli/support.go`, never assigned inside `support` [E: support/support.go:47 · Bundle] [E: cli/support.go:283 · runSupportBundle].
- `sanitizeEnv` mutates `map[string]string` environment variable maps in place, replacing non-empty values with `"***REDACTED***"` across `DeploymentInfo`, `WorkspaceInfo`, `AgentInfo`, and `connectedAgentInfo` manifest [E: support/support.go:293 · DeploymentInfo] [E: support/support.go:468 · WorkspaceInfo] [E: support/support.go:558 · AgentInfo] [E: support/support.go:667 · connectedAgentInfo] [E: support/support.go:1284-1290 · sanitizeEnv].
- Binary pprof endpoints (`allocs`, `heap`, `profile`, `block`, `mutex`, `goroutine`, `threadcreate`, `trace`) are gzip-compressed via `compressData` (returning uncompressed bytes if compression fails or input is empty) [E: support/support.go:764-853 · compressData].

## Configuration

- `Deps.WorkspacesTotalCap`: `> 0` caps aggregated workspaces; `<= 0` fetches all pages (`limit = 200` per page) [E: support/support.go:140-143 · Deps] [E: support/support.go:269-305 · DeploymentInfo].
- `Deps.CollectPprof`: gates server and agent pprof collection, further gated on server version `>= v2.28.0` (`minPprofVersion`) [E: support/support.go:149 · Deps] [E: support/support.go:1203 · minPprofVersion] [E: support/support.go:1231 · collectPprof].
- `supportBundleAgentLogLookback`: hardcoded `24 * time.Hour` lookback for agent debug logs [E: support/support.go:36 · supportBundleAgentLogLookback].
- Fixed HTTP/pprof timeouts: `10 * time.Second` for Prometheus metrics and non-time-based pprof endpoints; `45 * time.Second` for `?seconds=30` profile and trace endpoints; `30 * time.Second` duration passed to `DebugCollectProfile` [E: support/support.go:344 · fetchPrometheusMetrics] [E: support/support.go:799-802 · PprofInfo] [E: support/support.go:993-996 · PprofInfoFromAgent] [E: support/support.go:1241 · collectPprof].
- Agent pprof server address is hardcoded to `127.0.0.1:6060` [E: support/support.go:1003 · PprofInfoFromAgent].

## Side effects

- Outbound HTTP requests to the Coder control plane (`codersdk.Client` endpoints and `/api/v2/debug/*`) and DERP servers (`derphealth.Report.Run`) [E: support/support.go:160-430 · DeploymentInfo] [E: support/support.go:426-428 · NetworkInfo].
- Local network interface enumeration (`healthsdk.RunInterfacesReport`) [E: support/support.go:434 · NetworkInfo].
- Tailnet WireGuard/agent dial via `workspacesdk.New(client).DialAgent` (up to twice when `CollectPprof` is enabled and `AgentID` is set) and HTTP GETs to `127.0.0.1:6060/debug/pprof/*` over `conn.DialContext` [E: support/support.go:590-594 · connectedAgentInfo] [E: support/support.go:1003-1026 · PprofInfoFromAgent] [E: support/support.go:1253-1257 · collectPprof].
- Mutates `d.Client` logger (`d.Client.SetLogger(d.Log)`) and mutates `EnvironmentVariables` maps on fetched SDK structs in place [E: support/support.go:1097 · Run] [E: support/support.go:1284-1290 · sanitizeEnv].
- No filesystem writes or database writes performed directly by `support`.

## Error handling and resilience

- **Auth gate**: `Run` fails immediately if `d.Client == nil` or `d.Client.User(ctx, codersdk.Me)` fails [E: support/support.go:1090-1106 · Run].
- **Graceful RBAC/edition degradation**: `DeploymentInfo` and `NetworkInfo` ignore 401/403/404 (and 400 on stats) on admin/enterprise endpoints and log warnings instead of aborting the bundle [E: support/support.go:171-281 · DeploymentInfo] [E: support/support.go:383-408 · NetworkInfo].
- **Agent compatibility fallback**: When `conn.BundleFiles` returns HTTP 404, `connectedAgentInfo` synthesizes a `manifest.json` tar archive explaining workspace file collection is unsupported [E: support/support.go:687-691 · connectedAgentInfo] [E: support/support.go:713-741 · unsupportedWorkspaceFilesArchive].
- **Pprof fallback**: `collectPprof` falls back from consolidated `PprofInfoFromArchive` (`/api/v2/debug/profile`) to legacy per-endpoint `PprofInfo` (`/api/v2/debug/pprof/*`) [E: support/support.go:1241-1247 · collectPprof].
- **Best-effort aggregation**: `Run` ignores the return value of `eg.Wait()` (`_ = eg.Wait()`) because sub-collectors (`DeploymentInfo`, `NetworkInfo`, `WorkspaceInfo`, `AgentInfo`) log their own errors and return `Deployment`/`Network`/`Workspace`/`Agent` by value [E: support/support.go:1111-1190 · Run].
- **Silent/buggy paths**: See Findings below (`hdr.Name` nil dereference in `PprofInfoFromArchive`, unclosed `conn` when `AwaitReachable` returns false, lost `%w` wrapping in `WorkspaceInfo`).

## Tests

- `support/support_internal_test.go` (`package support`): `TestUnsupportedWorkspaceFilesArchive` verifies the fallback tar `manifest.json` created when `BundleFiles` returns 404 [E: support/support_internal_test.go:13-26 · TestUnsupportedWorkspaceFilesArchive].
- `support/version_test.go` (`package support_test`): `TestVersionSupportsPprof` tests 11 semver cases around `v2.28.0` (with/without `v` prefix and `-devel+...` suffixes) [E: support/version_test.go:9-36 · TestVersionSupportsPprof].
- `support/support_test.go` (`package support_test`): Enforces goroutine leak checking via `goleak.VerifyTestMain` [E: support/support_test.go:36-38 · TestMain]. Covers `TestRun` (`OK` with full workspace/agent/Prometheus/licenses/health settings, `OK_NoWorkspace`, `NoAuth`, `MemberNoWorkspace`) and `TestRunCollectsWorkspaceFiles` [E: support/support_test.go:40-231 · TestRun].
- **Untested surfaces**: No tests in `support/` exercise `CanGenerateFull`, `Run` with `CollectPprof: true` (`collectPprof`, `PprofInfo`, `PprofInfoFromArchive`, `PprofInfoFromAgent`), `Deps.TemplateID != uuid.Nil` (`NamedTemplate`), `WorkspacesTotalCap` pagination/truncation across >200 workspaces, or error paths inside `PprofInfoFromArchive`.

## Features implemented here

- Full and partial (member-scoped) support bundle generation (`Run`, `CanGenerateFull`) [E: support/support.go:1058-1199 · Run].
- Deployment, network/DERP, workspace/template, and live workspace agent diagnostics collection [E: support/support.go:152-709 · DeploymentInfo].
- In-place agent environment variable redaction (`sanitizeEnv`) [E: support/support.go:1284-1290 · sanitizeEnv].
- Workspace file glob collection with legacy-agent manifest fallback [E: support/support.go:681-741 · unsupportedWorkspaceFilesArchive].
- Version-gated (`>= v2.28.0`) server and agent pprof collection with consolidated archive and per-endpoint fallback [E: support/support.go:743-1054 · PprofInfo] [E: support/support.go:1203-1280 · collectPprof].

## Markers

- `// Note: each goroutine assigns to a different struct field, hence no mutex.` [E: support/support.go:153 · DeploymentInfo]
- `// Ignore 404 because AGPL doesn't have this endpoint` [E: support/support.go:208 · DeploymentInfo]
- `// developer error: missing client!` [E: support/support.go:1060 · CanGenerateFull] [E: support/support.go:1091 · Run]

## Findings

1. **Nil pointer dereference in `PprofInfoFromArchive` on tar read error (P1)**: When `tr.Next()` returns a non-EOF error, `hdr` is `nil`, yet line 904 formats `hdr.Name` (`return nil, xerrors.Errorf("read tar entry %q: %w", hdr.Name, err)`), which panics [E: support/support.go:899-905 · PprofInfoFromArchive].
2. **Connection leak when `AwaitReachable` fails in `connectedAgentInfo` (P1)**: If `DialAgent` succeeds (line 590) and `conn.AwaitReachable(ctx)` returns `false` (line 603), `connectedAgentInfo` returns the no-op `closer` without calling `conn.Close()`, leaking the Tailnet agent connection [E: support/support.go:590-606 · connectedAgentInfo].
3. **Broken error wrapping and inaccurate error message in `WorkspaceInfo` (P2)**: Line 491 returns `xerrors.Errorf("fetch template active version id")` (omitting `: %w` and `err`) and line 517 returns `xerrors.Errorf("fetch template")` (omitting `: %w` and `err`); line 513 logs `"workspace has nil version id"` when checking `w.Workspace.TemplateID == uuid.Nil` [E: support/support.go:490-492 · WorkspaceInfo] [E: support/support.go:512-518 · WorkspaceInfo].
4. **Non-200 error pages treated as debug output in `NetworkInfo` (P2)**: `/api/v2/debug/coordinator` and `/api/v2/debug/tailnet` only check `403` and `401`, so `404`/`500` error bodies are read into `CoordinatorDebug` / `TailnetDebug` without logging or failing (unlike `fetchPrometheusMetrics`, which checks `resp.StatusCode != http.StatusOK`) [E: support/support.go:383-414 · NetworkInfo] [E: support/support.go:358-362 · fetchPrometheusMetrics].
5. **Reused single `netConn` inside `http.Transport.DialContext` in `PprofInfoFromAgent` (P2)**: `PprofInfoFromAgent` dials `127.0.0.1:6060` once before creating `http.Client`, then returns that single `netConn` from `Transport.DialContext`; if `http.Transport` ever redials on error/EOF, it receives the already-used/closed connection [E: support/support.go:1003-1018 · PprofInfoFromAgent].
6. **Agent dialed twice when `CollectPprof` is enabled (P3)**: `AgentInfo` dials the agent for logs/diagnostics and closes the connection, and then `collectPprof` dials the same `d.AgentID` a second time for pprof instead of reusing or coordinating the dial [E: support/support.go:590-613 · connectedAgentInfo] [E: support/support.go:1252-1277 · collectPprof].
7. **Unused `Netcheck` struct in `support` (P3)**: Exported `support.Netcheck` (`support/support.go:73-77`) is unused inside `support`; `Network.Netcheck` uses `*derphealth.Report` [E: support/support.go:68 · Network] [E: support/support.go:73-77 · Netcheck].
8. **Zero test coverage for pprof, template dump, and `CanGenerateFull` (P2)**: `CollectPprof`, `PprofInfo`, `PprofInfoFromArchive`, `PprofInfoFromAgent`, `Deps.TemplateID`, and `CanGenerateFull` have no unit or integration tests in `support/*_test.go` [E: support/support_test.go:40-231 · TestRun].

## Doc discrepancies

- `contributing/backend.md` describes `support` in one line ("compile a support bundle with diagnostics") and accurately points to `support/` [E: contributing/backend.md:85 · Repository Structure].
- `support.Bundle` doc comment notes sanitization, though `Bundle.Network.CoordinatorDebug`, `Network.TailnetDebug`, `Workspace.TemplateFileBase64`, `Agent.Logs`, and `Agent.WorkspaceFilesArchive` are not scrubbed by `sanitizeEnv` (only `EnvironmentVariables` maps and `secret`-annotated `DeploymentConfig` options on the server side are sanitized) [E: support/support.go:38-40 · Bundle] [E: support/support.go:1284-1290 · sanitizeEnv].

## Completeness

- All 4 tracked files in `support` (`1,687` total lines) were read sequentially from line 1 to their final line via `read_file`.
- `lines_read == lines` for every file (`1,687 / 1,687`, `100%`).

## File by file

| File | Category | Language | Read Policy | Lines | Lines Read | Notes |
|---|---|---|---|---:|---:|---|
| `support/support.go` | SOURCE | Go | FULL | 1290 | 1290 | Core support bundle collector (`Bundle`, `Run`, `collectPprof`, etc.) |
| `support/support_internal_test.go` | TEST | Go | FULL | 26 | 26 | White-box test for `unsupportedWorkspaceFilesArchive` |
| `support/support_test.go` | TEST | Go | FULL | 335 | 335 | Integration tests for `Run` and workspace file collection with `goleak` |
| `support/version_test.go` | TEST | Go | FULL | 36 | 36 | Table-driven unit test for `VersionSupportsPprof` |
