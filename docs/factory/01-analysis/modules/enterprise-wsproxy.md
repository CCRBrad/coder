# Module Dossier: `enterprise-wsproxy`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `enterprise-wsproxy`

## Purpose

The `enterprise/wsproxy` module implements Coder Enterprise's standalone external Workspace Proxy (`wsproxy.Server`) and its dedicated primary-control-plane client SDK (`wsproxysdk.Client`) [E: enterprise/wsproxy/wsproxy.go:123-166 · New; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:30-61 · New]. A workspace proxy serves regional workspace application HTTP/WebSocket traffic (`workspaceapps.Server`) and meshed Tailscale DERP relays (`derp.Server` + `derpmesh.Mesh`), authenticating against and synchronizing crypto keys, app tokens, app stats, tailnet coordinates, and replica membership with the primary `coderd` [E: enterprise/wsproxy/wsproxy.go:202-348 · New; enterprise/wsproxy/tokenprovider.go:17-61 · TokenProvider; enterprise/wsproxy/keyfetcher.go:15-25 · ProxyFetcher; enterprise/wsproxy/appstatsreporter.go:12-21 · appStatsReporter].

## Public interface

- Proxy server (`wsproxy.go`):
  - `type Options struct` and `func (o *Options) Validate() error` [E: enterprise/wsproxy/wsproxy.go:55-121 · Options].
  - `type Server struct`, `func New(ctx context.Context, opts *Options) (*Server, error)`, `func (s *Server) RegisterNow(ctx context.Context) error`, `func (s *Server) Close() error` [E: enterprise/wsproxy/wsproxy.go:126-504 · Server].
- Proxy adapters (`keyfetcher.go`, `tokenprovider.go`):
  - `type ProxyFetcher struct { Client *wsproxysdk.Client }`, `func (p *ProxyFetcher) Fetch(...) ([]codersdk.CryptoKey, error)` [E: enterprise/wsproxy/keyfetcher.go:15-25 · ProxyFetcher].
  - `type TokenProvider struct`, `func (p *TokenProvider) FromRequest(...)`, `func (p *TokenProvider) Issue(...)` [E: enterprise/wsproxy/tokenprovider.go:17-61 · TokenProvider].
- Proxy SDK (`wsproxysdk/wsproxysdk.go`):
  - `const CoderWorkspaceProxyRealIPHeader = "Coder-Workspace-Proxy-Real-IP"` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:24-28 · CoderWorkspaceProxyRealIPHeader].
  - `type Client struct`, `func New(serverURL *url.URL, sessionToken string) *Client`, `SessionToken`, `Request`, `RequestIgnoreRedirects`, `DialWorkspaceAgent` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:32-83 · New].
  - `IssueSignedAppToken`, `IssueSignedAppTokenHTML`, `ReportAppStats`, `RegisterWorkspaceProxy`, `DeregisterWorkspaceProxy`, `RegisterWorkspaceProxyLoop`, `TailnetDialer`, `CryptoKeys` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:93-549 · Client].
  - `type RegisterWorkspaceProxyLoopOpts struct`, `type RegisterWorkspaceProxyLoop struct` (`Start`, `RegisterNow`, `Close`) [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:260-433 · RegisterWorkspaceProxyLoop].
  - `type CoordinateMessageType int`, `type CoordinateMessage struct`, `type CoordinateNodes struct`, `type CryptoKeysResponse struct` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:497-532 · CoordinateMessage].

## Internal structure and key flows

1. **Proxy bootstrap & primary validation (`wsproxy.New`)**:
   - Validates `Options`, builds `wsproxysdk.New(DashboardURL, ProxySessionToken)`, queries `BuildInfo` on the primary (rejecting another workspace proxy and warning on Major.Minor version mismatch), constructs `derp.Server` (publishing `expvar` once via `expDERPOnce`), and registers Prometheus + WebSocket metrics [E: enterprise/wsproxy/wsproxy.go:166-225 · New].
   - Starts `EncryptionCache` (`WorkspaceAppsAPIKey`) and `SigningCache` (`WorkspaceAppsToken`) backed by `ProxyFetcher` [E: enterprise/wsproxy/wsproxy.go:229-246 · New; enterprise/wsproxy/keyfetcher.go:15-25 · ProxyFetcher].
   - Starts `RegisterWorkspaceProxyLoop` (`5s` default interval, `10` max failures, `10s` attempt timeout), sets `derpServer.SetMeshKey`, creates a `TailnetDialer` + `coderd.NewServerTailnet`, and builds `workspaceapps.NewServer` wired to `TokenProvider` and `appStatsReporter` [E: enterprise/wsproxy/wsproxy.go:268-345 · New; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:315-406 · RegisterWorkspaceProxyLoop.Start].
2. **HTTP routing (`wsproxy.New`)**:
   - Mounts global middlewares (`Recover`, `WithProfilingLabels`, `StatusWriterMiddleware`, cookies, tracing, `AttachRequestID`, `ExtractRealIP`, logger, Prometheus, `AppServer.HandleSubdomain`, CORS, `BuildVersionHeader`, `X-Content-Type-Options: nosniff`, `CSRF`) [E: enterprise/wsproxy/wsproxy.go:358-396 · New].
   - If `!DERPOnly`, attaches `s.AppServer.Attach(r)` under `apiRateLimiter`; otherwise returns a static "Head to the Dashboard" error page on app/PTY routes [E: enterprise/wsproxy/wsproxy.go:399-429 · New].
   - Serves `/derp` and `/derp/latency-check` when `DERPEnabled` (else 400 JSON), `/api/v2/buildinfo`, `/healthz`, `/healthz-report`, and `/latency-check` on a root router [E: enterprise/wsproxy/wsproxy.go:431-475 · New].
3. **HA DERP mesh probing & registration loop (`handleRegister`, `pingSiblingReplicas`, `RegisterWorkspaceProxyLoop`)**:
   - Each registration response updates `s.derpMesh.SetAddresses` and spawns `pingSiblingReplicas` (deduplicated via `singleflight.Group` on sorted relay URLs), probing each sibling up to 2 times via `replicasync.DERPPingPeerReplica` and caching any error in `s.replicaErr` for the next registration heartbeat (`mutateRegister`) and `/healthz-report` [E: enterprise/wsproxy/wsproxy.go:506-616 · pingSiblingReplicas].
   - `RegisterWorkspaceProxyLoop` terminates and deregisters the replica (via `DeregisterWorkspaceProxy`) if `Close()` is called, failures exceed `MaxFailureCount`, `DERPMeshKey`/`DERPRegionID` changes, or `CallbackFn` errors; `Server.handleRegisterFailure` logs `Fatal` [E: enterprise/wsproxy/wsproxy.go:618-626 · Server.handleRegisterFailure; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:335-467 · RegisterWorkspaceProxyLoop.Start].
4. **App token issuance & stats (`TokenProvider`, `appStatsReporter`)**:
   - `TokenProvider.Issue` normalizes/validates `AppRequest`, calls `wsproxysdk.Client.IssueSignedAppTokenHTML` (which uses a redirect-ignoring `codersdk.Client` and forwards HTML error/redirect responses directly), locally verifies the returned JWT using `TokenSigningKeycache`, and checks `token.MatchesRequest(appReq)` [E: enterprise/wsproxy/tokenprovider.go:32-61 · TokenProvider.Issue; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:115-155 · Client.IssueSignedAppTokenHTML].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/buildinfo`, `cli/cliutil`, `coderd`, `coderd/cryptokeys`, `coderd/httpapi`, `coderd/httpmw`, `coderd/httpmw/loggermw`, `coderd/jwtutils`, `coderd/tracing`, `coderd/workspaceapps`, `codersdk`, `codersdk/workspacesdk`, `enterprise/derpmesh`, `enterprise/replicasync`, `httpmw`, `site`, `tailnet`, `tailnet/derpmetrics` [E: enterprise/wsproxy/wsproxy.go:30-46 · New; enterprise/wsproxy/tokenprovider.go:9-12 · TokenProvider].
  - `agent/agenttest`, `coderd/coderdtest`, `coderd/database`, `coderd/database/dbgen`, `coderd/database/dbtestutil`, `coderd/healthcheck/derphealth`, `coderd/workspaceapps/apptest`, `cryptorand`, `enterprise/coderd`, `enterprise/coderd/coderdenttest`, `enterprise/coderd/license`, `provisioner/echo`, `testutil` in tests [E: enterprise/wsproxy/wsproxy_test.go:27-44 · TestDERP].
- External:
  - `github.com/go-chi/chi/v5`, `github.com/google/uuid`, `github.com/hashicorp/go-multierror`, `github.com/prometheus/client_golang/prometheus`, `go.opentelemetry.io/otel/trace`, `golang.org/x/sync/singleflight`, `golang.org/x/xerrors`, `tailscale.com/derp`, `tailscale.com/derp/derphttp`, `tailscale.com/tailcfg`, `tailscale.com/types/key`, `cdr.dev/slog/v3`, `github.com/coder/quartz`, `github.com/coder/websocket`, `github.com/coder/serpent` [E: enterprise/wsproxy/wsproxy.go:18-47 · New; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:11-21 · Client].
  - `github.com/davecgh/go-spew/spew`, `github.com/stretchr/testify/{assert,require}` in tests [E: enterprise/wsproxy/wsproxy_test.go:16-19 · TestDERP].

## Data

- Proxies `Coder-Workspace-Proxy-Auth-Token` and `Coder-Workspace-Proxy-Real-IP` headers to primary `coderd` endpoints under `/api/v2/workspaceproxies/me/{issue-signed-app-token,app-stats,register,deregister,coordinate,crypto-keys}` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:27-536 · Client].
- Maintains in-memory `crypto_keys` caches (`WorkspaceAppsAPIKey`, `WorkspaceAppsToken`), replica mesh error state (`replicaErr`), and DERP server expvars/Prometheus metrics [E: enterprise/wsproxy/wsproxy.go:142-220 · New].

## Configuration

- `Options`: `DashboardURL`, `AccessURL`, `AppHostname`, `AppHostnameRegex`, `RealIPConfig`, `TLSCertificates`, `APIRateLimit`, `CookieConfig`, `DisablePathApps`, `DERPEnabled`, `DERPServerRelayAddress`, `DERPOnly`, `BlockDirect`, `ReplicaErrCallback`, `ProxySessionToken`, `AllowAllCors`, `StatsCollectorOptions` [E: enterprise/wsproxy/wsproxy.go:55-105 · Options].
- `RegisterWorkspaceProxyLoopOpts`: `Interval` (default `5s`), `MaxFailureCount` (default `10`), `AttemptTimeout` (default `10s`) [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:260-328 · RegisterWorkspaceProxyLoop.Start].

## Side effects

- Publishes global `expvar.Publish("derp", ...)` once via `expDERPOnce` and registers `derpmetrics.NewDERPExpvarCollector` and HTTP/WS metrics on `PrometheusRegistry` [E: enterprise/wsproxy/wsproxy.go:210-220 · New].
- Spawns background goroutines for crypto key caches, `RegisterWorkspaceProxyLoop`, `NewServerTailnet`, `StatsCollector`, and sibling replica mesh pings [E: enterprise/wsproxy/wsproxy.go:229-345 · New; enterprise/wsproxy/wsproxy.go:520 · Server.handleRegister].
- Calls `s.Logger.Fatal` on unrecoverable re-registration failure [E: enterprise/wsproxy/wsproxy.go:618-626 · Server.handleRegisterFailure].

## Error handling and resilience

- `Options.Validate` aggregates missing required fields with `optErrors` [E: enterprise/wsproxy/wsproxy.go:107-121 · Options.Validate].
- `RegisterWorkspaceProxyLoop` tolerates up to `MaxFailureCount` transient re-registration errors before calling `DeregisterWorkspaceProxy` and `FailureFn` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:362-467 · RegisterWorkspaceProxyLoop.Start].
- `pingSiblingReplicas` deduplicates concurrent mesh probes with `singleflight.Group`, uses `3s` HTTP client timeouts with `DisableKeepAlives`, and retries each peer once after `1s` [E: enterprise/wsproxy/wsproxy.go:537-616 · pingReplica].
- `Server.Close` aggregates errors from `AppServer.Close()` and `AgentProvider.Close()` via `go-multierror` [E: enterprise/wsproxy/wsproxy.go:484-504 · Server.Close].

## Tests

- `wsproxy_test.go`: Integration tests using `coderdenttest` and `apptest`: `TestDERPOnly`, `TestDERP` (`ReturnedInDERPMap`, `ConnectDERP`, `DERPDisabled`), `TestDERPEndToEnd`, `TestWorkspaceProxyDERPMeshProbe` (`ProbeOK`, `ProbeFail`, `HealthyZero`), `TestWorkspaceProxyWorkspaceApps`, `TestWorkspaceProxyWorkspaceApps_BlockDirect`, `TestWorkspaceProxyDERPMetrics` [E: enterprise/wsproxy/wsproxy_test.go:48-1275 · TestDERP].
- `wsproxysdk_test.go`: `Test_IssueSignedAppTokenHTML` (`OK`, `Error`) [E: enterprise/wsproxy/wsproxysdk/wsproxysdk_test.go:22-137 · Test_IssueSignedAppTokenHTML].

## Features implemented here

- Regional external Workspace Proxy HTTP/WebSocket server, DERP relay & multi-replica DERP mesh probing, app token verification & API key smuggling caches, app usage stats forwarding, and primary registration/deregistration SDK loop [E: enterprise/wsproxy/wsproxy.go:166-693 · New; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:42-549 · Client].

## Markers

- `// TODO: @emyrk We use these two fields in many places with this comment.` [E: enterprise/wsproxy/wsproxy.go:65-66 · Options].
- `// TODO: @emyrk should this be authenticated or debounced?` on `/healthz-report` [E: enterprise/wsproxy/wsproxy.go:451 · New].
- `// TODO: Config checks to ensure consistent with primary` and `// TODO: We should hit the deployment config endpoint and do some config checks.` [E: enterprise/wsproxy/wsproxy.go:646-690 · Server.healthReport].
- `// HACK: the issue-signed-app-token requests may issue redirect responses...` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:34-36 · Client].
- `//nolint:dogsled`, `//nolint:forcetypeassert`, `//nolint:revive` (2 occurrences) [E: enterprise/wsproxy/wsproxy.go:550-592 · pingSiblingReplicas; enterprise/wsproxy/wsproxy_test.go:1040-1082 · createDERPClient].

## Findings

1. **Resource leak on partial failure in `wsproxy.New` and shadowed `ctx`**: Line 227 shadows the caller's `ctx` with `ctx, cancel := context.WithCancel(context.Background())`, so canceling the caller's context does not stop the proxy; furthermore, errors from `RegisterWorkspaceProxyLoop` (line 285), `handleRegister` (line 292), `TailnetDialer` (line 297), or `NewServerTailnet` (line 308) return without calling `cancel()`, `registerLoop.Close()`, or closing `encryptionCache`/`signingCache` [E: enterprise/wsproxy/wsproxy.go:227-310 · New].
2. **Nil `err` passed to `WriteWorkspaceApp500` on token mismatch**: In `TokenProvider.Issue`, when `!token.MatchesRequest(appReq)`, `err` from line 48 is `nil`, passing a nil error to `WriteWorkspaceApp500` [E: enterprise/wsproxy/tokenprovider.go:48-58 · TokenProvider.Issue].
3. **`RegisterNow` hangs and `ticker` is not stopped in `RegisterWorkspaceProxyLoop`**: If a `RegisterNow()`-triggered registration fails and hits `continue` (line 376), `respCh` is never signaled or closed, leaving `RegisterNow` blocked until caller `ctx.Done()`; the loop also creates `time.NewTicker` without `defer ticker.Stop()`, and `RegisterWorkspaceProxyLoop` leaks `closedCtx` if `loop.Start` fails [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:335-428 · RegisterWorkspaceProxyLoop.Start; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:479-495 · Client.RegisterWorkspaceProxyLoop].
4. **Unauthenticated `/healthz-report` and missing `AppHostnameRegex` validation**: `/healthz-report` has an open `TODO` regarding auth/debouncing because any caller can trigger outbound `BuildInfo` checks to primary `coderd`; `Options.Validate` skips checking `AppHostnameRegex != nil` when `AppHostname != ""` and checks `PrometheusRegistry != nil` only after `New` has already defaulted it [E: enterprise/wsproxy/wsproxy.go:72-121 · Options.Validate; enterprise/wsproxy/wsproxy.go:167-173 · New; enterprise/wsproxy/wsproxy.go:451-452 · New].
5. **`/latency-check` route lacks `corsMW` despite comment**: `New` comments `Make sure to add the cors middleware to the latency check route` but mounts `coderd.LatencyCheck()` on `rootRouter` without `corsMW` [E: enterprise/wsproxy/wsproxy.go:470-473 · New].
6. **`wsproxysdk` gaps in unit tests and unclosed `httptest` servers**: `wsproxysdk_test.go` only tests `IssueSignedAppTokenHTML` (and omits `srv.Close()`), leaving `IssueSignedAppToken`, `ReportAppStats`, `CryptoKeys`, `RegisterWorkspaceProxy`, `DeregisterWorkspaceProxy`, `RegisterWorkspaceProxyLoop`, and `TokenProvider.Issue` mismatch paths without direct unit tests [E: enterprise/wsproxy/wsproxysdk/wsproxysdk_test.go:22-137 · Test_IssueSignedAppTokenHTML].

## Doc discrepancies

- `wsproxysdk.go:25` comment names `CoderWorkspaceProxyAuthTokenHeader` above `const CoderWorkspaceProxyRealIPHeader` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:24-28 · CoderWorkspaceProxyRealIPHeader].
- `wsproxysdk.go:264-266` doc comment states `Interval` defaults to `30 seconds`, whereas `Start` sets `l.opts.Interval = 5 * time.Second` [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:264-266 · RegisterWorkspaceProxyLoopOpts; enterprise/wsproxy/wsproxysdk/wsproxysdk.go:318-321 · RegisterWorkspaceProxyLoop.Start].
- `wsproxysdk.go:408-409` doc comment states `RegisterNow` uses `A timeout of 2x the attempt timeout`, whereas `RegisterNow` applies no internal timeout [E: enterprise/wsproxy/wsproxysdk/wsproxysdk.go:408-428 · RegisterWorkspaceProxyLoop.RegisterNow].
- `wsproxy_test.go:459` comment states `TestDERPMesh spawns 6 workspace proxy replicas`, whereas line 506 sets `Count: 3` [E: enterprise/wsproxy/wsproxy_test.go:459-507 · TestDERPMesh].

## Completeness

- Total files in module: `7` (`7` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `7 / 7` (`2,827 / 2,827` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `enterprise/wsproxy/appstatsreporter.go` | SOURCE | FULL | 21 | 21 | `appStatsReporter` forwarding stats to primary |
| `enterprise/wsproxy/keyfetcher.go` | SOURCE | FULL | 25 | 25 | `ProxyFetcher` implementing `cryptokeys.Fetcher` |
| `enterprise/wsproxy/tokenprovider.go` | SOURCE | FULL | 61 | 61 | `TokenProvider` verifying and issuing signed app tokens |
| `enterprise/wsproxy/wsproxy.go` | SOURCE | FULL | 716 | 716 | `Options`, `Server`, DERP mesh probing, router, `/healthz-report` |
| `enterprise/wsproxy/wsproxy_test.go` | TEST | FULL | 1275 | 1275 | DERP, DERP mesh probe, workspace apps, and metrics tests |
| `enterprise/wsproxy/wsproxysdk/wsproxysdk.go` | SOURCE | FULL | 549 | 549 | `Client`, `RegisterWorkspaceProxyLoop`, `TailnetDialer`, `CryptoKeys` |
| `enterprise/wsproxy/wsproxysdk/wsproxysdk_test.go` | TEST | FULL | 180 | 180 | `Test_IssueSignedAppTokenHTML` |
