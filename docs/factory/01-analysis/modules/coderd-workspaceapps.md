# Module Dossier: coderd-workspaceapps

Pack version: 1 | Generated: 2026-11-20T17:40:00Z | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: coderd-core, coderd-httpmw, enterprise-wsproxy

## Summary

`coderd/workspaceapps` implements authentication, authorization, URL parsing, reverse proxying, CORS enforcement, connection auditing, and usage statistics collection for Coder workspace applications (path-based apps, wildcard subdomain apps, port forwarding, and the reconnecting-pty web terminal). Requests enter via Chi routes (`/@{user}/{workspace_and_agent}/apps/{workspaceapp}/*` and `/api/v2/workspaceagents/{workspaceagent}/pty`) or the `Server.HandleSubdomain` middleware (`coderd/workspaceapps/proxy.go:170-182,453-525 · Server.Attach, Server.HandleSubdomain`). They are resolved into short-lived JWE/JWT `SignedToken` cookies via `ResolveRequest` and `DBTokenProvider.Issue` (`coderd/workspaceapps/provider.go:41-89 · ResolveRequest`, `coderd/workspaceapps/db.go:110-281 · DBTokenProvider.Issue`), proxied over `AgentProvider` while stripping Coder session cookies and restoring non-canonical WebSocket header casing (`coderd/workspaceapps/proxy.go:584-731 · Server.proxyWorkspaceApp`), and recorded through `StatsCollector` and `connectionlog` (`coderd/workspaceapps/stats.go:78-280 · StatsCollector`). The subpackages `appurl`, `cors`, and `apptest` provide hostname/slug parsing, request-context CORS state, and a shared integration test suite used across primary and workspace proxy deployments.

## Public API and Exports

- **Core Server & Proxy (`workspaceapps`)**:
  - `Server`, `ServerOptions`, `NewServer`, `(*Server).Attach`, `(*Server).HandleSubdomain`, `(*Server).Close` (`coderd/workspaceapps/proxy.go:99-182,453-525 · Server`)
  - `AgentProvider`, `AgentUnreachableError`, `WebsocketNetConn` (`coderd/workspaceapps/proxy.go:72-97,903-910 · AgentProvider, AgentUnreachableError, WebsocketNetConn`)
  - `SubdomainProxyAPIKeyParam` (`coderd/workspaceapps/proxy.go:43 · SubdomainProxyAPIKeyParam`)
- **Request Resolution & Tokens (`workspaceapps`)**:
  - `ResolveRequest`, `ResolveRequestOptions`, `SignedTokenProvider`, `DefaultTokenExpiry`, `RedirectURIQueryParam` (`coderd/workspaceapps/provider.go:13-106 · ResolveRequest, SignedTokenProvider`)
  - `DBTokenProvider`, `NewDBTokenProvider` (`coderd/workspaceapps/db.go:37-108 · DBTokenProvider`)
  - `AccessMethod` (`AccessMethodPath`, `AccessMethodSubdomain`, `AccessMethodTerminal`), `IssueTokenRequest`, `Request` (`Normalize`, `Check`) (`coderd/workspaceapps/request.go:22-187 · AccessMethod, IssueTokenRequest, Request`)
  - `SignedToken` (`MatchesRequest`), `EncryptedAPIKeyPayload` (`Fill`, `Validate`), `FromRequest` (`coderd/workspaceapps/token.go:20-132 · SignedToken, EncryptedAPIKeyPayload, FromRequest`)
  - `AppCookies`, `NewAppCookies`, `SubdomainAppSessionTokenCookie` (`coderd/workspaceapps/cookies.go:12-97 · AppCookies`)
  - `WriteWorkspaceApp404`, `WriteWorkspaceApp500`, `WriteWorkspaceAppOffline`, `WriteWorkspaceOffline` (`coderd/workspaceapps/errors.go:18-150 · WriteWorkspaceApp404`)
- **Stats (`workspaceapps`)**:
  - `StatsReport`, `StatsReporter`, `StatsCollector`, `StatsCollectorOptions`, `NewStatsCollector`, `DefaultStatsCollectorReportInterval`, `DefaultStatsCollectorRollupWindow`, `DefaultStatsDBReporterBatchSize` (`coderd/workspaceapps/stats.go:16-134 · StatsCollector`)
- **Subpackages**:
  - `appurl`: `ApplicationURL`, `PortRegex`, `SubdomainAppHost`, `ParseSubdomainAppURL`, `HostnamesMatch`, `CompileHostnamePattern`, `ExecuteHostnamePattern`, `ConvertAppHostForCSP` (`coderd/workspaceapps/appurl/appurl.go:25-334 · ApplicationURL`)
  - `cors`: `WithBehavior`, `HasBehavior` (`coderd/workspaceapps/cors/cors.go:12-21 · WithBehavior, HasBehavior`)
  - `apptest`: `Run`, `DeploymentOptions`, `Deployment`, `DeploymentFactory`, `App`, `Details` (`coderd/workspaceapps/apptest/apptest.go:45 · Run`, `coderd/workspaceapps/apptest/setup.go:53-180 · DeploymentOptions, Details`)

## Dependencies

- **Internal Coder packages**:
  - `coderd/database`, `coderd/database/dbauthz`, `coderd/database/dbtime` (queries for users, workspaces, builds, agents, apps, templates, port shares, and audit sessions) (`coderd/workspaceapps/db.go:23-25`, `coderd/workspaceapps/request.go:15`)
  - `coderd/httpmw`, `coderd/httpapi`, `coderd/jwtutils`, `coderd/cryptokeys`, `coderd/rbac`, `coderd/rbac/policy`, `coderd/connectionlog`, `coderd/tracing`, `coderd/util/slice` (`coderd/workspaceapps/db.go:21-31`, `coderd/workspaceapps/proxy.go:24-31`)
  - `codersdk`, `codersdk/workspacesdk`, `agent/agentssh`, `site` (`site.RenderStaticErrorPage`) (`coderd/workspaceapps/proxy.go:23,33-35`, `coderd/workspaceapps/errors.go:10-11`)
  - `apptest` additionally uses `agent`, `agent/proto`, `coderd/coderdtest`, `codersdk/agentsdk`, `cryptorand`, `provisioner/echo`, `provisionersdk/proto`, `testutil` (`coderd/workspaceapps/apptest/setup.go:20-30`).
- **External packages**: `github.com/go-chi/chi/v5`, `github.com/go-jose/go-jose/v4/jwt`, `github.com/google/uuid`, `github.com/prometheus/client_golang/prometheus`, `github.com/coder/websocket`, `cdr.dev/slog/v3`, `go.opentelemetry.io/otel/trace`, `golang.org/x/xerrors`.

## Findings, Bugs, Risks, and Debt

1. **Bug - Port-based URL on path apps and missing-agent conditions return HTTP 500 instead of 4xx** [E: coderd/workspaceapps/request.go:319-332 · Request.getDatabase] [E: coderd/workspaceapps/db.go:154-165 · DBTokenProvider.Issue]:
   `Request.getDatabase` returns untyped `xerrors.New` errors when a port is requested over `AccessMethodPath` (`"port-based URLs are only supported for subdomain-based applications"`), when a port omits the agent on a multi-agent workspace, or when `app.Url` is invalid. `DBTokenProvider.Issue` only maps `sql.ErrNoRows` (404) and `errWorkspaceStopped` (400), so all other errors render HTTP 500 (`WriteWorkspaceApp500`), confirmed by `TODO(@deansheather)` and tests asserting 500 (`coderd/workspaceapps/db_test.go:695-696`, `coderd/workspaceapps/apptest/apptest.go:393-395`).
2. **Bug - Terminal requests skip stopped-workspace check** [E: coderd/workspaceapps/request.go:438-462 · Request.getDatabaseTerminal]:
   Unlike `Request.getDatabase` (which checks `build.Transition == database.WorkspaceTransitionStop` and returns `errWorkspaceStopped`), `getDatabaseTerminal` only calls `db.GetWorkspaceAgentAndWorkspaceByID` and proceeds to agent status checks, returning a generic offline 404 instead of the 400 "Workspace Offline" response.
3. **Bug - Unauthenticated subdomain auth redirect discards user query params when app defines default query** [E: coderd/workspaceapps/db.go:231-235 · DBTokenProvider.Issue]:
   When redirecting an unauthenticated user to `/api/v2/applications/auth-redirect`, if both `issueReq.AppQuery` and `dbReq.AppURL.RawQuery` are non-empty, `q = dbReq.AppURL.RawQuery` overwrites the user's query parameters instead of preserving or merging them.
4. **Bug - `apptest` test coverage gap and broken fake-port check** [E: coderd/workspaceapps/apptest/apptest.go:2142-2145 · Run] [E: coderd/workspaceapps/apptest/setup.go:389-391 · createWorkspaceWithApps]:
   In `AppSharing/Path/BothEnabled`, `testLevels` is called with `(t, true, false, true)` instead of `(t, true, true, true)`, leaving the both-flags-enabled matrix untested. Separately, `createWorkspaceWithApps` calls `net.DialTimeout("tcp", "http://127.1.0.1:396", ...)` with a URL scheme rather than `host:port`, so the dial check always fails with a parse error rather than actually probing port 396.
5. **Security / Authz - Path-app isolation, UUID owner check, and open-redirect hardening** [E: coderd/workspaceapps/db.go:301-339 · DBTokenProvider.authorizeRequest] [E: coderd/workspaceapps/request.go:249-253 · Request.getDatabase] [E: coderd/workspaceapps/proxy.go:192-194 · originLocalURL]:
   Security controls are strong in several areas: UUID workspace lookups enforce `workspace.OwnerID == user.ID` (`PLAT-260`), `@me` is blocked in `Request.Check` and `workspaceAppsProxyPath`, `originLocalURL` neutralizes `//`, `/\`, and control-character open redirects, `SubdomainAppSessionTokenCookie` hashes the proxy hostname to prevent wildcard cookie collisions, and `AppCookies.TokenFromRequest` prioritizes the app cookie over `Authorization: Bearer` (`coderd/workspaceapps/cookies.go:55-97`). However, note that `authorizeRequest` lets `AppSharingLevelPublic` bypass API key scope checks (`coderd/workspaceapps/db.go:405-409`) and lets `AppSharingLevelAuthenticated` succeed for any user authorized on their own `AnyOrganization()` workspace (`coderd/workspaceapps/db.go:358,380-386`).
6. **Reliability / Operational Risk - `FromRequest` caps cookie inspection at 4 and `connLogInitRequest` panics without `StatusWriter`** [E: coderd/workspaceapps/token.go:103-105 · FromRequest] [E: coderd/workspaceapps/db.go:432-435 · DBTokenProvider.connLogInitRequest]:
   `FromRequest` truncates `tokens` to 4 items; if a browser sends >4 stale `SignedAppTokenCookie` values from sibling paths before the valid cookie, `FromRequest` returns `false` and forces DB re-issuance on every request. Additionally, `DBTokenProvider.connLogInitRequest` panics if `http.ResponseWriter` is not `*tracing.StatusWriter`, creating an implicit middleware coupling.
7. **Reliability / Stats Debt - `StatsCollector` backlog stalls new rollups and `start()` drops flush errors** [E: coderd/workspaceapps/stats.go:259-277,311 · StatsCollector.flush, StatsCollector.start]:
   If `Reporter.ReportAppStats(ctx, sc.backlog)` fails, `flush` returns early without running `rollup(now)` (`stats.go:259-265`), and `start()` discards the error from `flush` (`stats.go:311`), relying solely on the deferred log in `flush`. Also `NewStatsCollector` initializes `opts.Logger` to `&slog.Logger{}` when nil (`stats.go:108-110`), and `rollup` borrows the first session's `SessionID` for rolled-up buckets (`stats.go:198-200`).
8. **Debt - `appurl` numeric slug ambiguity and stale comments/debug prints** [E: coderd/workspaceapps/appurl/appurl.go:25,191-197 · ParseSubdomainAppURL] [E: coderd/workspaceapps/proxy.go:422-432 · Server.HandleSubdomain]:
   `PortRegex` (`^\d{4,5}s?$`) treats any 4-5 digit slug (including `>65535` like `99999`) as a port requiring an agent name, while `Request.getDatabase` uses `strconv.ParseUint(..., 10, 16)`. Minor cleanup debt includes duplicate `err == nil` check in `SubdomainAppHost` (`coderd/workspaceapps/appurl/appurl.go:52`), misnumbered doc steps (`1, 2, 3, 5, 5, 6`) in `HandleSubdomain`, a stray `fmt.Println` (`coderd/workspaceapps/apptest/apptest.go:839`), and outdated `// fails` comments (`coderd/workspaceapps/apptest/apptest.go:499`).

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `coderd/workspaceapps/apptest/apptest.go` | 2559 | 2559 | TEST | FULL | Cross-deployment integration suite covering PTY, path/subdomain proxy, CORS, auth smuggling, sharing, port sharing, non-canonical headers, stats, and offline states. |
| `coderd/workspaceapps/apptest/setup.go` | 616 | 616 | SOURCE | FULL | Test harness types (`Deployment`, `Details`, `App`), URL builders, fake app server, workspace/agent setup, and retry helpers. |
| `coderd/workspaceapps/appurl/appurl.go` | 334 | 334 | SOURCE | FULL | Parses and formats `ApplicationURL` subdomains/paths/ports, compiles/executes wildcard hostname patterns, and converts hosts for CSP. |
| `coderd/workspaceapps/appurl/appurl_test.go` | 642 | 642 | TEST | FULL | Unit tests for `ApplicationURL.String`, `ParseSubdomainAppURL`, `CompileHostnamePattern`, `ConvertAppHostForCSP`, and generation vs parsing roundtrips. |
| `coderd/workspaceapps/appurl/doc.go` | 2 | 2 | SOURCE | FULL | Package doc comment for `appurl`. |
| `coderd/workspaceapps/cookies.go` | 97 | 97 | SOURCE | FULL | `AppCookies` helper deriving hashed per-proxy subdomain cookie names and extracting tokens while preferring app cookies over `Authorization: Bearer`. |
| `coderd/workspaceapps/cookies_test.go` | 52 | 52 | TEST | FULL | Tests per-domain subdomain cookie hashing and precedence of app session cookie over `Authorization: Bearer`. |
| `coderd/workspaceapps/cors/cors.go` | 21 | 21 | SOURCE | FULL | Context helpers (`WithBehavior`, `HasBehavior`) carrying `codersdk.CORSBehavior` through request middleware to response modification. |
| `coderd/workspaceapps/db.go` | 590 | 590 | SOURCE | FULL | `DBTokenProvider` implementing `SignedTokenProvider`: API key extraction, DB lookup, sharing/RBAC checks, login redirects, offline metrics, and connection audit logging. |
| `coderd/workspaceapps/db_test.go` | 1339 | 1339 | TEST | FULL | Integration tests for `ResolveRequest` with `DBTokenProvider`: owner/other/unauthed access, UUID owner mismatch, port sharing, agent/app health, and connection log deduplication. |
| `coderd/workspaceapps/errors.go` | 150 | 150 | SOURCE | FULL | Renders static HTML 404, 500, agent-offline (404), and workspace-offline (400) error pages with structured debug/warn logging. |
| `coderd/workspaceapps/provider.go` | 106 | 106 | SOURCE | FULL | Defines `SignedTokenProvider` interface and `ResolveRequest` orchestrating signed app token lookup, issuance, and cookie writing. |
| `coderd/workspaceapps/proxy.go` | 910 | 910 | SOURCE | FULL | `Server` implementing path-app routes, `HandleSubdomain` middleware, API key smuggling decryption/redirect, CORS header stripping, reverse proxying, and `workspaceAgentPTY`. |
| `coderd/workspaceapps/proxy_internal_test.go` | 232 | 232 | TEST | FULL | Internal unit tests for `originLocalURL` open-redirect/control-char sanitization and `workspaceAgentPTY` logging on `AgentUnreachableError`. |
| `coderd/workspaceapps/proxy_test.go` | 184 | 184 | TEST | FULL | Tests `HandleSubdomain` untrusted `X-Forwarded-Host` ignoring and same-origin redirect enforcement after API key smuggling. |
| `coderd/workspaceapps/request.go` | 462 | 462 | SOURCE | FULL | Defines `Request`, `IssueTokenRequest`, normalization/validation (`Normalize`, `Check`), and DB resolution (`getDatabase`, `getDatabaseTerminal`) including port sharing lookup. |
| `coderd/workspaceapps/request_test.go` | 290 | 290 | TEST | FULL | Table-driven validation tests for `Request.Normalize` and `Request.Check` across path, subdomain, prefix, and terminal modes. |
| `coderd/workspaceapps/stats.go` | 324 | 324 | SOURCE | FULL | `StatsCollector` batching and rolling up short-lived app sessions within `RollupWindow`, retaining long-lived partials and retrying failed `StatsReporter` backlogs. |
| `coderd/workspaceapps/stats_test.go` | 425 | 425 | TEST | FULL | Unit tests for `StatsCollector` rollup windows, long/incomplete sessions, error backlog retry, and flush-on-`Close`. |
| `coderd/workspaceapps/token.go` | 132 | 132 | SOURCE | FULL | Defines `SignedToken`, `EncryptedAPIKeyPayload`, and `FromRequest` verifying signed JWTs from query params (terminal only) or cookies (up to 4). |
| `coderd/workspaceapps/token_test.go` | 358 | 358 | TEST | FULL | Unit tests for `SignedToken.MatchesRequest` and `FromRequest` handling invalid, expired, and valid cookies. |
