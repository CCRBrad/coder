# STRIDE Threat Model
Title: Trust-Boundary STRIDE Threat Model Mapped to SEC Findings, Requirements, and Tasks | Pack version: 1 | Generated: 2026-11-22T02:38:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [architecture-target.md](architecture-target.md), [../01-analysis/findings-register.md](../01-analysis/findings-register.md), [../02-product/requirements.md](../02-product/requirements.md)

## 1. Scope and Trust Boundaries

This threat model applies Microsoft **STRIDE** (*Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege*) across all five trust boundaries identified in [../01-analysis/architecture-current.md](../01-analysis/architecture-current.md):
- **TB-1:** Unauthenticated Browser / OAuth2 Client / Embedded Parent Frame -> `coderd` & Web UI (`site/`)
- **TB-2:** Authenticated User / Scoped API Key -> `dbauthz` & `regosql` Multi-Organization Store
- **TB-3:** Provisioned Workspace Agent -> Control Plane (`agentapi` & `gitsync`)
- **TB-4:** Control Plane / Provisioner / CLI -> External Providers (Terraform, Git, OIDC/OAuth, LLMs, MCP, Webhooks, RDS)
- **TB-5:** Satellite Daemons (`ai-gateway`, `wsproxy`, `provisionerd`) -> Control Plane dRPC

Every verified security finding (`SEC-001` through `SEC-022`) is mapped explicitly below.

## 2. STRIDE Threat Matrix per Trust Boundary

### TB-1: Browser, OAuth2 Flows, and Embedded Agent UI -> Control Plane & SPA

| Threat ID | STRIDE | Threat Description & Linked `SEC-*` Findings | Mitigation | Linked FR / NFR | Owning Task |
|---|---|---|---|---|---|
| THR-01 | Tampering / EoP (XSS & Open Redirect) | Malicious `redirect_url` on `LoginOAuthDevicePage` (`SEC-014`) or `javascript:`/`data:` URI in agent-reported `ChatDiffStatus.url` / `app_status.uri` (`SEC-015`) executes script in victim's authenticated Coder origin. | Enforce `sanitizeRedirect` on device login and `SafeExternalLink` (`http:`/`https:` allowlist + `rel="noopener noreferrer"`) across all external/agent anchor and `window.open` sinks. | `FR-022`, `NFR-004` | `T-0026` |
| THR-02 | Spoofing / Info Disclosure | Cross-origin parent page embeds `AgentEmbedPage`, receives wildcard `postMessage(..., "*")` containing `agentId`/URLs, and injects untrusted commands without `event.origin` validation (`SEC-014`). | Bind `postMessage` `targetOrigin` and inbound message listener `event.origin` strictly to configured parent origin. | `FR-022`, `NFR-004` | `T-0026` |
| THR-03 | Info Disclosure | Unauthenticated enumeration of license features/warnings via `GET /api/v2/entitlements` (`SEC-017`), client IP leakage via Mermaid CSS `url(...)` and Google S2 favicons (`SEC-019`), and secret exposure in Firefox `SecretDialog` / `PasswordField` query keys / `VSCodeIconLink` state (`SEC-020`). | Mount `/entitlements` inside `apiKeyMiddleware`, strip CSS `url(...)` and external favicons, use `type="password"`, omit raw passwords from query keys, and clear minted API keys. | `FR-013`, `FR-022`, `FR-023`, `NFR-005` | `T-0016`, `T-0026` |
| THR-04 | Repudiation / DoS | `postAPIKey` records `0.0.0.0` instead of client IP (`BUG-004`); sparse ACP indices crash browser tabs (`BUG-016`); unguarded nil job slices crash HTTP handlers and missing `return` on cache-file open failure corrupts headers/writes duplicate `WriteHeader` (`BUG-001`, `BUG-002`). | Parse `RemoteAddr` with `net.SplitHostPort`, map sparse ACP indices without dense array allocation, guard nil slices, and return immediately on uncompressed fallback. | `FR-007`, `FR-012`, `FR-024`, `NFR-002`, `NFR-008` | `T-0007`, `T-0015`, `T-0027` |

### TB-2: Authenticated User / Scoped Token -> `dbauthz` & Multi-Tenant PostgreSQL

| Threat ID | STRIDE | Threat Description & Linked `SEC-*` Findings | Mitigation | Linked FR / NFR | Owning Task |
|---|---|---|---|---|---|
| THR-05 | Elevation of Privilege | `subjectCryptoKeyReader` (`AsKeyReader`) grants wildcard `*` CRUD on `crypto_keys` (`SEC-006`); `logNotAuthorizedError` / `correctCancelError` (`||`) masks OPA runtime errors as `context.Canceled`; `UnauthorizedError.As` leaves `*target` empty (`SEC-006`). | Restrict `subjectCryptoKeyReader` to `ActionRead`, change `||` to `&&` on `topdown.CancelErr`, and assign `*target = *e`. | `FR-006`, `NFR-004` | `T-0004` |
| THR-06 | Tampering / EoP (SQL / AST) | `regosql` interpolates unescaped strings/UUIDs and silently drops `e.Negated` (`SEC-005`); `policy.rego` `any_org` falsely permits org-member actions across split org votes (`BUG-023`); `proxies.sql` leaves `_` unescaped in `SIMILAR TO` (`SEC-010`). | Escape SQL strings/validate UUIDs, fail closed on `e.Negated`, evaluate `any_org` per org, and escape SQL pattern metacharacters. | `FR-005`, `FR-008`, `FR-013`, `NFR-004` | `T-0004`, `T-0011`, `T-0016` |
| THR-07 | Elevation of Privilege / Info Disclosure | Seven `*Authorized*` methods on `dbauthz.querier` skip `ActorFromContext` (`SEC-007`); `SubmitToolResults` accepts cross-org `ModelConfigID` (`SEC-011`); `templateAvailablePermissions` leaks users across all orgs (`SEC-010`); `/users/{u}/keys/{k}` ignores `{u}` (`SEC-021`); `group_members_expanded` projects `hashed_password` and `PrebuildsSystemUserID` trigger is disabled (`SEC-018`). | Re-prepare SQL filters from context actor on all 7 methods, validate `ModelConfigID` org on `SubmitToolResults`, scope template user lists to `template.OrganizationID`, check `key.UserID == targetUser.ID`, and ship migration `000639`. | `FR-008`, `FR-011`, `FR-012`, `FR-013`, `FR-015`, `NFR-004` | `T-0011`, `T-0014`, `T-0015`, `T-0016`, `T-0018` |

### TB-3: Provisioned Workspace Agent -> Control Plane (`agentapi` & `gitsync`)

| Threat ID | STRIDE | Threat Description & Linked `SEC-*` Findings | Mitigation | Linked FR / NFR | Owning Task |
|---|---|---|---|---|---|
| THR-08 | Tampering / Spoofing (Cross-Tenant Agent Writes) | Compromised workspace agent injects script timings into foreign builds (`ScriptsAPI.ScriptCompleted`, `SEC-009`), deletes sibling subagents (`SubAgentAPI.DeleteSubAgent`, `SEC-009`), pollutes foreign Agent Firewall sessions (`BoundaryLogsAPI`, `SEC-009`), or overwrites another workspace's chat Git diff state (`gitsync.Worker.MarkStale`, `SEC-008`). | Verify calling `AgentID` / `WorkspaceID` ownership before every `AsProvisionerd`, `AsSubAgentAPI`, `BoundaryLogs`, and `gitsync` mutation. | `FR-009`, `FR-010`, `NFR-004` | `T-0012`, `T-0013` |
| THR-09 | Tampering (Plan-Mode Escape) | During `chatd` `IsPlanTurn`, a workspace symlink at the plan file path escapes plan-only write restrictions and overwrites arbitrary workspace files (`SEC-013`). | Canonicalize and verify real target path inside workspace before allowing plan-file writes. | `FR-011`, `NFR-004`, `NFR-012` | `T-0014` |

### TB-4: Control Plane, Provisioner, and CLI -> External Systems & Host Filesystem

| Threat ID | STRIDE | Threat Description & Linked `SEC-*` Findings | Mitigation | Linked FR / NFR | Owning Task |
|---|---|---|---|---|---|
| THR-10 | Info Disclosure (Token Exfiltration) | `resolveChatGitAccessToken` sends unrelated Git provider OAuth tokens to arbitrary unmatched `origin` hosts and lets shared chat readers trigger owner token fetches (`SEC-001`); `exchangeWithClientSecret` injects `Bearer <ClientSecret>` onto global `http.DefaultClient` (`SEC-003`); `SafeEnviron` passes `CODER_DONT_PASS` secrets to Terraform (`SEC-002`). | Fail closed on unmatched Git origin hosts and non-owner diff readers, clone `*http.Client` per token exchange, and use `strings.Cut(env, "=")` in `SafeEnviron`. | `FR-001`, `FR-002`, `FR-003`, `NFR-004` | `T-0002`, `T-0003` |
| THR-11 | Tampering / Info Disclosure (Hooks, Logs, CLI) | Malformed `pre_tool_use` `input_override` JSON fails open (`SEC-012`); non-JSON `chatdebug` bodies, MCP URL user/query params (`SEC-012`), `HTTPS://` Git origins (`SEC-008`), and `awsiamrds` connection errors (`SEC-016`) leak secrets; `coder templates edit` makes private templates public, `cli/login.go` uses `sh -c`, `exp_mcp.go` writes `0644` keys, and `sign_with_gpg.sh` leaves GPG keys in `/tmp` (`SEC-016`); OIDC discovery lacks body limit (`SEC-022`). | Enforce fail-closed JSON object validation on `input_override`, redact debug/MCP/Git/RDS credentials, preserve `--private` state, avoid shell injection, enforce `0600` file mode + `EXIT` trap cleanup, and cap OIDC responses with `io.LimitReader`. | `FR-009`, `FR-011`, `FR-012`, `FR-028`, `NFR-004`, `NFR-005` | `T-0012`, `T-0014`, `T-0015`, `T-0025` |

### TB-5: Satellite Daemons (`ai-gateway`, `wsproxy`) -> Control Plane dRPC

| Threat ID | STRIDE | Threat Description & Linked `SEC-*` Findings | Mitigation | Linked FR / NFR | Owning Task |
|---|---|---|---|---|---|
| THR-12 | Spoofing / EoP | Standalone AI Gateway connected over `/api/v2/ai-gateway/serve` supplies `KeyId` without raw key secret to impersonate any user in `IsAuthorized`, bypasses key `Scope`/`LifetimeSeconds`, and fetches arbitrary `user_id` MCP OAuth tokens (`SEC-004`); any `wsproxy` replica token can deregister another proxy replica (`SEC-010`). | Restrict `KeyId`-only delegation strictly to in-process `coderd` channel, enforce full hash/scope/lifetime validation on network `/ai-gateway/serve`, bind MCP token fetches to authenticated session user, and bind proxy deregistration to authenticated proxy ID. | `FR-004`, `FR-013`, `NFR-004` | `T-0005`, `T-0016` |
