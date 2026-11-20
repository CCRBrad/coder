# Module Dossier: `coderd-healthcheck`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-healthcheck`

## Purpose

The `coderd/healthcheck` module runs Coder's deployment diagnostics across six subsystems (`DERP`, `AccessURL`, `Websocket`, `Database`, `WorkspaceProxy`, `ProvisionerDaemons`) and aggregates them into `healthsdk.HealthcheckReport` [E: coderd/healthcheck/healthcheck.go:100-316 · Run]. It isolates shared status/error codes (`health`) and Tailscale DERP/STUN probing (`derphealth`) so slim binaries (`cli/netcheck.go`) can reuse DERP checks without pulling in `coderd/database` [E: coderd/healthcheck/derphealth/doc.go:3-5; coderd/healthcheck/health/model.go:8-115 · Message].

## Public interface

- `coderd/healthcheck`:
  - `Run(ctx, opts *ReportOptions) *healthsdk.HealthcheckReport`, `Checker` interface, `ReportOptions`, `Progress` (`Start`, `Complete`, `Reset`, `Summary`) [E: coderd/healthcheck/healthcheck.go:22-316 · Run].
  - `AccessURLReport` (`Run`), `AccessURLReportOptions` [E: coderd/healthcheck/accessurl.go:14-79 · AccessURLReport.Run].
  - `DatabaseDefaultThreshold`, `DatabaseReport` (`Run`), `DatabaseReportOptions` [E: coderd/healthcheck/database.go:14-63 · DatabaseReport.Run].
  - `ProvisionerDaemonsReport` (`Run`), `ProvisionerDaemonsReportDeps`, `ProvisionerDaemonsStore` [E: coderd/healthcheck/provisioner.go:21-129 · ProvisionerDaemonsReport.Run].
  - `WebsocketReport` (`Run`), `WebsocketReportOptions`, `WebsocketEchoServer` [E: coderd/healthcheck/websocket.go:19-157 · WebsocketReport.Run].
  - `WorkspaceProxyReport` (`Run`), `WorkspaceProxyReportOptions`, `WorkspaceProxiesFetchUpdater`, `AGPLWorkspaceProxiesFetchUpdater` [E: coderd/healthcheck/workspaceproxy.go:15-134 · WorkspaceProxyReport.Run].
- `coderd/healthcheck/derphealth`:
  - `Report` (`Run`), `ReportOptions`, `RegionReport` (`Run`), `NodeReport` (`Run`) [E: coderd/healthcheck/derphealth/derp.go:40-304 · Report.Run].
- `coderd/healthcheck/health`:
  - `Severity` (`SeverityOK`, `SeverityWarning`, `SeverityError`, `Value()`), `Code` constants (`EUNKNOWN`, `EWP*`, `EDB*`, `EWS*`, `EACS*`, `EDERP*`, `ESTUN*`, `EPD*`, `EIF01`), `Message` (`String()`, `URL(base)`), `Messagef`, `Errorf` [E: coderd/healthcheck/health/model.go:8-115 · Severity].

## Internal structure and key flows

1. **Orchestration & aggregation (`healthcheck.go`)**:
   - `Run` spawns 6 goroutines (one per check via `Checker`, defaulting to `defaultChecker`), optionally brackets each with `Progress.Start`/`Complete` using `quartz.Clock`, attaches `buildinfo.Version()` and `time.Now()`, determines `Healthy` (`len(failingSections) == 0`), and sets `report.Severity` to the max severity across all six sub-reports [E: coderd/healthcheck/healthcheck.go:162-316 · Run].
   - `AccessURL` marks the overall report unhealthy at `SeverityWarning` (`> SeverityOK`), whereas the other five checks mark overall `Healthy = false` only above `SeverityWarning` (`SeverityError`) [E: coderd/healthcheck/healthcheck.go:273-292 · Run].
2. **Access URL, Database, Websocket, Proxy, Provisioner checks**:
   - `AccessURLReport.Run` GETs `<AccessURL>/healthz` with a 5s timeout, recording `Reachable`, `StatusCode`, `Healthy` (`200 OK`), and `HealthzResponse`, or `SeverityWarning` on non-200 status [E: coderd/healthcheck/accessurl.go:23-79 · AccessURLReport.Run].
   - `DatabaseReport.Run` pings `opts.DB` 5 times within 5s, selects the median ping (`pings[pingCount/2]`), and warns (`EDB02`) if `LatencyMS >= ThresholdMS` (default `15ms`) [E: coderd/healthcheck/database.go:26-63 · DatabaseReport.Run].
   - `WebsocketReport.Run` dials `<AccessURL>/api/v2/debug/ws` (`ws`/`wss`) with `Coder-Session-Token`, echoes three text frames (`"0"`, `"1"`, `"2"`), and verifies round-trip payloads [E: coderd/healthcheck/websocket.go:29-105 · WebsocketReport.Run].
   - `WorkspaceProxyReport.Run` calls `Update(ctx)` (warning `EWP01` on error) then `Fetch(ctx)` (error `EWP02` on error), filters out deleted proxies, sorts by `CreatedAt`, and sets `SeverityError` only when `healthy == 0` (`calculateSeverity`) [E: coderd/healthcheck/workspaceproxy.go:39-134 · WorkspaceProxyReport.Run].
   - `ProvisionerDaemonsReport.Run` reads daemons under `dbauthz.AsSystemReadProvisionerDaemons`, filters to recent daemons via `db2sdk.RecentProvisionerDaemons`, validates `semver` and `buildinfo.VersionsMatch` (`EPD02`), validates `apiversion.Parse` vs. `CurrentAPIMajorVersion` (`EPD03`), and errors (`EPD01`) if zero active daemons exist [E: coderd/healthcheck/provisioner.go:40-129 · ProvisionerDaemonsReport.Run].
3. **DERP & STUN probing (`derphealth/derp.go`)**:
   - `Report.Run` concurrently probes every `DERPRegion` and runs Tailscale `netcheck.Client.GetReport` (logging portmap/netcheck output and warning `ESTUN02` on `MappingVariesByDestIP`) [E: coderd/healthcheck/derphealth/derp.go:64-167 · Report.Run].
   - `RegionReport.Run` concurrently runs `NodeReport.Run` per node and tolerates 1 unhealthy node in a multi-node region with `SeverityWarning` (`EDERP02`) [E: coderd/healthcheck/derphealth/derp.go:169-244 · RegionReport.Run].
   - `NodeReport.Run` runs two concurrent checks under a 10s default deadline: `doExchangeMessage` (opens two `derphttp.Client`s, sends/receives a byte packet every 1s to measure RTT, and flags `UsesWebsocket` / `EDERP01` from client log inspection) and `doSTUNTest` (resolves `STUNTestIP`/`HostName`/`IPv4`/`IPv6` and calls `prober.ProbeUDP`) [E: coderd/healthcheck/derphealth/derp.go:265-550 · NodeReport.Run].

## Dependencies

- Internal:
  - `apiversion`, `buildinfo`, `coderd/database`, `db2sdk`, `dbauthz`, `dbtime`, `coderd/provisionerdserver` (`StaleInterval`), `coderd/util/ptr`, `coderd/util/slice`, `codersdk`, `codersdk/healthsdk`, `provisionerd/proto` [E: coderd/healthcheck/healthcheck.go:11-14 · Run; coderd/healthcheck/provisioner.go:9-18 · ProvisionerDaemonsReport.Run]
  - `tailnet` (`WithWebsocketSupport`) and `testutil` in tests [E: coderd/healthcheck/derphealth/derp_test.go:24-25 · TestDERP]
- External:
  - `tailscale.com/derp`, `derphttp`, `net/netcheck`, `net/portmapper`, `prober`, `tailcfg`, `types/key`, `types/logger` (`derphealth`) [E: coderd/healthcheck/derphealth/derp.go:17-24 · Report.Run]
  - `github.com/coder/websocket` (`websocket.go`) [E: coderd/healthcheck/websocket.go:16 · WebsocketReport.Run]
  - `github.com/coder/quartz`, `golang.org/x/mod/semver`, `golang.org/x/xerrors` [E: coderd/healthcheck/healthcheck.go:15 · Progress; coderd/healthcheck/provisioner.go:7 · ProvisionerDaemonsReport.Run]
  - `github.com/stretchr/testify`, `go.uber.org/mock/gomock`, `tailscale.com/ipn`, `tailscale.com/net/stun/stuntest` in tests [E: coderd/healthcheck/database_test.go:8-10 · TestDatabase; coderd/healthcheck/derphealth/derp_test.go:17-18 · serveSTUN]

## Data

- Produces `healthsdk.HealthcheckReport` and sub-reports (`AccessURLReport`, `DatabaseReport`, `DERPHealthReport`, `WebsocketReport`, `WorkspaceProxyReport`, `ProvisionerDaemonsReport`) containing `Severity`, `Warnings` (`health.Message` with `@typescript-generate` tags), `Error *string`, and probe diagnostics [E: coderd/healthcheck/healthcheck.go:162-316 · Run; coderd/healthcheck/health/model.go:53-102 · Message].

## Configuration

- `AccessURLReportOptions.AccessURL`, `DatabaseReportOptions.Threshold` (`15ms` default), `WebsocketReportOptions.APIKey`, `derphealth.ReportOptions.DERPMap` / `DERPTLSConfig`, `ProvisionerDaemonsReportDeps.StaleInterval`, and `Dismissed` flags per report [E: coderd/healthcheck/accessurl.go:16-21 · AccessURLReportOptions; coderd/healthcheck/database.go:19-24 · DatabaseReportOptions; coderd/healthcheck/derphealth/derp.go:40-47 · ReportOptions].
- `health.Message.URL(base)` defaults `base` to `https://coder.com/docs` [E: coderd/healthcheck/health/model.go:50-98 · Message.URL].

## Side effects

- Outbound HTTP `GET /healthz`, WebSocket `/api/v2/debug/ws` handshake and echo traffic, DERP HTTP/WebSocket connections (`derphttp.Client`), UDP STUN probes (`ProbeUDP`), Tailscale `netcheck` / UPnP/NAT-PMP `portmapper`, DNS lookups (`net.DefaultResolver.LookupIPAddr`), and DB `Ping` / `GetProvisionerDaemons` queries [E: coderd/healthcheck/accessurl.go:42-69 · AccessURLReport.Run; coderd/healthcheck/derphealth/derp.go:120-438 · NodeReport.stunAddr].

## Error handling and resilience

- Every sub-report catches errors into `r.Error` / `r.Warnings` and sets `Severity` rather than returning Go errors; `healthcheck.Run` wraps every checker goroutine in `recover()`, and `derphealth` wraps region and node goroutines in `recover()` [E: coderd/healthcheck/healthcheck.go:175-259 · Run; coderd/healthcheck/derphealth/derp.go:97-101 · Report.Run].
- `derphealth.NodeReport.derpClient` retries `client.Connect(ctx)` up to 5 times [E: coderd/healthcheck/derphealth/derp.go:514-527 · NodeReport.derpClient].

## Tests

- Unit/integration tests cover `AccessURLReport`, `DatabaseReport` (mock DB), `ProvisionerDaemonReport` (mock DB), `WebsocketReport` (via `WebsocketEchoServer`), `healthcheck.Run` (via `testChecker`), `Progress`, `health.Message.URL`, `WorkspaceProxyReport`, and `derphealth` (local DERP/STUN servers + skipped CI Tailscale live test) [E: coderd/healthcheck/accessurl_test.go:18-154 · TestAccessURL; coderd/healthcheck/derphealth/derp_test.go:29-545 · TestDERP; coderd/healthcheck/healthcheck_test.go:81-341 · TestHealthcheck].

## Features implemented here

- Deployment healthcheck runner, progress tracker for timeouts, structured health severity/code taxonomy with TypeScript codegen annotations, and live DERP/STUN/WebSocket/DB/AccessURL/Proxy/Provisioner probes [E: coderd/healthcheck/healthcheck.go:22-316 · Run; coderd/healthcheck/health/model.go:53-102 · Message].

## Markers

- `// @typescript-generate Severity`, `Message`, `Code` in `health/model.go` [E: coderd/healthcheck/health/model.go:53-101 · Severity].
- `//nolint:bodyclose` in `websocket.go:49`; `// nolint: gocritic` in `provisioner.go:73` and `derp_test.go:101`; `//nolint:tparallel` in `derp_test.go:28`; `//nolint:revive` in `workspaceproxy_test.go:246` [E: coderd/healthcheck/websocket.go:49 · WebsocketReport.Run; coderd/healthcheck/provisioner.go:73 · ProvisionerDaemonsReport.Run].

## Findings

1. **13 of 14 table cases in `TestWorkspaceProxies` are skipped by a leftover debug filter**: `if tt.name != "Enabled/ProxyWarnings" { continue }` skips every other proxy test case (`NotEnabled`, `OneUnhealthy`, `AllUnhealthy`, `ErrFetchWorkspaceProxy`, etc.) [E: coderd/healthcheck/workspaceproxy_test.go:175-177 · TestWorkspaceProxies].
2. **Panic recovery in `healthcheck.Run` and `derphealth.Report.Run` leaves the report marked healthy**: `healthcheck.Run`'s `recover()` blocks set `report.<Section>.Error` without setting `Severity = health.SeverityError` or `Healthy = false`, so `failingSections` stays empty and `report.Healthy` stays `true`; `derphealth.Report.Run`'s `recover()` drops the panicked `regionReport` before inserting it into `r.Regions` [E: coderd/healthcheck/healthcheck.go:175-292 · Run; coderd/healthcheck/derphealth/derp.go:97-113 · Report.Run].
3. **Nil-pointer panic risk in `derphealth.NodeReport.doExchangeMessage` and `Progress.Summary`**: The receiver goroutine in `doExchangeMessage` dereferences `*peerKey.Load()` without a nil check (panicking if any packet arrives before the sender goroutine finishes `derpClient()` + `peerKey.Store`), and `Progress.Summary()` calls `p.Clock.Now()` without initializing `p.Clock` if called on a zero-value `Progress` before `Start`/`Complete` [E: coderd/healthcheck/derphealth/derp.go:330-362 · NodeReport.doExchangeMessage; coderd/healthcheck/healthcheck.go:71-80 · Progress.Summary].
4. **`ProvisionerDaemonsReport.Run` logs `proto.CurrentMajor` instead of the daemon's deprecated major version**: Line 118 formats `"Deprecated major API version %d."` with `proto.CurrentMajor` rather than `maj` [E: coderd/healthcheck/provisioner.go:107-119 · ProvisionerDaemonsReport.Run].
5. **`WebsocketReport.Run` leaks `res.Body`, has a dead `r.Error` write, and panics on nil `AccessURL`**: Line 57 reads `res.Body` on failed handshakes without closing it; line 67 assigns `r.Error` and line 68 immediately overwrites it; line 37 calls `opts.AccessURL.Parse` without checking `opts.AccessURL == nil` [E: coderd/healthcheck/websocket.go:37-69 · WebsocketReport.Run].
6. **`DatabaseReport.Run` resets sub-millisecond thresholds to 15ms**: `r.ThresholdMS = opts.Threshold.Milliseconds()` truncates `< 1ms` non-zero thresholds to `0`, triggering `if r.ThresholdMS == 0` fallback to `DatabaseDefaultThreshold` [E: coderd/healthcheck/database.go:31-34 · DatabaseReport.Run].
7. **`derphealth.Report.Run` panics on nil `DERPMap` and `AccessURLReport.Run` reads unbounded `/healthz` body**: `opts.DERPMap.Regions` has no nil guard, and `io.ReadAll(res.Body)` in `accessurl.go` does not cap body size [E: coderd/healthcheck/derphealth/derp.go:78 · Report.Run; coderd/healthcheck/accessurl.go:64 · AccessURLReport.Run].
8. **`health.CodeSTUNNoNodes`, `CodeSTUNMapVaryDest`, and `CodeInterfaceSmallMTU` lack explicit `Code` type**: Because they are untyped string constants in `model.go`, tests must use `assert.EqualValues` instead of `assert.Equal` [E: coderd/healthcheck/health/model.go:38-45 · CodeSTUNNoNodes; coderd/healthcheck/derphealth/derp_test.go:234-235 · TestDERP].
9. **`defaultChecker` and `Progress.Reset` have no unit tests in `coderd/healthcheck`**: `healthcheck_test.go` only tests `Run` with a fake `testChecker` [E: coderd/healthcheck/healthcheck.go:63-67 · Progress.Reset; coderd/healthcheck/healthcheck.go:124-160 · defaultChecker].

## Doc discrepancies

- `coderd/healthcheck/database.go:40` comment states `// Ping 5 times and average the latency.` while lines 53-54 take the median (`pings[pingCount/2]`) [E: coderd/healthcheck/database.go:40-54 · DatabaseReport.Run].

## Completeness

- Total files in module: `18` (`18` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `18 / 18` (`3,732 / 3,732` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/healthcheck/accessurl.go` | SOURCE | FULL | 79 | 79 | `AccessURLReport` `/healthz` check |
| `coderd/healthcheck/accessurl_test.go` | TEST | FULL | 167 | 167 | `TestAccessURL` |
| `coderd/healthcheck/database.go` | SOURCE | FULL | 63 | 63 | `DatabaseReport` median DB ping check |
| `coderd/healthcheck/database_test.go` | TEST | FULL | 149 | 149 | `TestDatabase` |
| `coderd/healthcheck/derphealth/derp.go` | SOURCE | FULL | 564 | 564 | `Report`, `RegionReport`, `NodeReport` DERP/STUN/netcheck probes |
| `coderd/healthcheck/derphealth/derp_test.go` | TEST | FULL | 569 | 569 | `TestDERP` |
| `coderd/healthcheck/derphealth/doc.go` | SOURCE | FULL | 5 | 5 | Slim-binary package rationale |
| `coderd/healthcheck/health/model.go` | SOURCE | FULL | 115 | 115 | `Severity`, `Code`, `Message`, `URL`, `Errorf` |
| `coderd/healthcheck/health/model_test.go` | TEST | FULL | 31 | 31 | `Test_MessageURL` |
| `coderd/healthcheck/healthcheck.go` | SOURCE | FULL | 324 | 324 | `Run`, `Checker`, `defaultChecker`, `Progress` |
| `coderd/healthcheck/healthcheck_test.go` | TEST | FULL | 341 | 341 | `TestHealthcheck`, `TestCheckProgress` |
| `coderd/healthcheck/provisioner.go` | SOURCE | FULL | 129 | 129 | `ProvisionerDaemonsReport` |
| `coderd/healthcheck/provisioner_test.go` | TEST | FULL | 430 | 430 | `TestProvisionerDaemonReport` |
| `coderd/healthcheck/websocket.go` | SOURCE | FULL | 157 | 157 | `WebsocketReport`, `WebsocketEchoServer` |
| `coderd/healthcheck/websocket_test.go` | TEST | FULL | 91 | 91 | `TestWebsocket` |
| `coderd/healthcheck/workspaceproxy.go` | SOURCE | FULL | 134 | 134 | `WorkspaceProxyReport`, `AGPLWorkspaceProxiesFetchUpdater` |
| `coderd/healthcheck/workspaceproxy_internal_test.go` | TEST | FULL | 94 | 94 | `Test_WorkspaceProxyReport_appendErrors`, `Test_calculateSeverity` |
| `coderd/healthcheck/workspaceproxy_test.go` | TEST | FULL | 290 | 290 | `TestWorkspaceProxies`, `TestWorkspaceProxy_ErrorDismissed` |
