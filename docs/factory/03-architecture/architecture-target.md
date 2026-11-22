# Target Architecture
Title: Coder Platform Target Hardened Architecture | Pack version: 1 | Generated: 2026-11-22T02:36:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../01-analysis/architecture-current.md](../01-analysis/architecture-current.md), [data-model.md](data-model.md), [threat-model.md](threat-model.md), [../05-plan/master-build-plan.md](../05-plan/master-build-plan.md)

## 1. Target C4 Views

The target architecture preserves Coder's single-binary modular monolith, PostgreSQL-sole-writer invariant, and Tailnet WireGuard/DERP data plane while closing all 22 security boundary gaps (`SEC-001`..`SEC-022`), 24 crash/race/SQL defects (`BUG-001`..`BUG-024`), and 6 scalability bottlenecks (`PERF-001`..`PERF-006`).

### 1.1 C4 Target Control-Plane Security & Data-Plane Architecture
```mermaid
flowchart TB
    subgraph UI["Hardened React 19 SPA (site/)"]
        SAFE_URL["SafeExternalLink & sanitizeRedirect Gate<br/>(Blocks javascript:/data: & Untrusted Embed Origins)"]
        RQ["Org-Scoped React Query Factory<br/>(Zero Plaintext Password Keys / Zero 1s Idle Polls)"]
    end

    subgraph CP["Hardened Control Plane (enterprise/coderd + coderd)"]
        AUTH_MW["Authenticated Route Groups<br/>(/entitlements Gated, SplitHostPort Client IPs, Bounded OIDC)"]
        OAUTH["OAuth 2.1 + Isolated ExternalAuth<br/>(WriteOAuth2Error Everywhere, Cloned HTTP Transports)"]
        CHAT_H["Hardened chatd & Lifecycle Hooks<br/>(Host-Matched Owner Git Tokens, Fail-Closed JSON Overrides,<br/>Symlink-Safe Plan Turn, 60s Debounced Heartbeats)"]
        GW_H["Transport-Bound AI Gateway Server<br/>(KeyId-Only Restricted to In-Memory Transport;<br/>Scope/Lifetime + Bounded Period Spend + Streaming CSV)"]
        AGENT_H["Ownership-Verified Agent dRPC<br/>(AgentID Verified on Scripts, Subagents, BoundaryLogs & GitSync)"]
        DBAZ_H["Complete dbauthz + regosql Layer<br/>(18/18 *Authorized* Actor Checks, Read-Only AsKeyReader,<br/>Escaped/Fail-Closed Negated SQL, Per-Org any_org Votes)"]
    end

    subgraph INFRA["Provisioning & Persistence"]
        PROV_H["provisionerd + SafeEnviron<br/>(strings.Cut Strips CODER_DONT_PASS)"]
        PG_H[("PostgreSQL 13+ (Migration 000639)<br/>(Passwordless Views, Active Prebuilds Trigger,<br/>Corrected SQLC Predicates, Isolated dbpurge Txs)")]
    end

    UI -->|"HTTPS / WSS"| AUTH_MW
    AUTH_MW --> OAUTH
    AUTH_MW --> CHAT_H
    CHAT_H -->|"In-Memory Delegated Transport"| GW_H
    AGENT_H --> DBAZ_H
    CHAT_H --> DBAZ_H
    GW_H --> DBAZ_H
    DBAZ_H --> PG_H
    PROV_H -->|"dRPC"| AUTH_MW
```

## 2. Architectural Delta (`architecture-current.md` -> `architecture-target.md`)

| Subsystem | Current State (`9839406ff7`) | Target State (Post-`PH-4`) | Governing ADR / Tasks |
|---|---|---|---|
| **Chat Git Credential Broker** | Falls back to iterating all `ExternalAuthConfigs` on origin miss; shared readers trigger `AsSystemRestricted` owner token fetches [E: coderd/exp_chats.go:L4962-L5035 · API.resolveChatGitAccessToken]. | Strict origin-host matching (fail closed on miss) and owner-only OAuth token resolution; `gitsync` verifies `chat.WorkspaceID` and case-insensitive URL redaction. | `ADR-0004` / `T-0002`, `T-0012` |
| **Outbound HTTP & Child Env** | `SafeEnviron` `SplitN(..., 1)` leaves `CODER_DONT_PASS` intact; `exchangeWithClientSecret` mutates global `http.DefaultClient.Transport`. | `strings.Cut(env, "=")` strips canaries; per-call shallow copy of `*http.Client` isolates `Bearer <ClientSecret>` headers. | `ADR-0001` / `T-0003` |
| **AI Gateway Delegated Auth & Binary** | `IsAuthorized` skips hash check whenever `KeyId != ""` (even over `/ai-gateway/serve`); `testhooks.go` imports `"testing"` in prod. | `KeyId`-only delegation restricted to trusted in-memory `coderd` channel; standalone gateways validate full secret, scope, and idle lifetime; zero `"testing"` in prod binary. | `ADR-0005` / `T-0005`, `T-0021`, `T-0023` |
| **`dbauthz` & `regosql` Engine** | `subjectCryptoKeyReader` has `*` CRUD; `||` masks OPA errors as `context.Canceled`; 7 `*Authorized*` methods skip actor checks; `regosql` ignores `e.Negated`. | Read-only `AsKeyReader`; `&&` on `CancelErr`; 18/18 `*Authorized*` methods re-prepare from `ActorFromContext`; SQL string/UUID escaping + fail-closed `e.Negated`; per-org `any_org` voting. | `ADR-0002` / `T-0004`, `T-0011` |
| **Multi-Tenant Schema & SQL** | Uncodified deployment-wide AI tables (`DRF-001`); `group_members_expanded` projects `hashed_password`; `PrebuildsSystemUserID` trigger disabled; 3 inverted SQLC predicates. | Explicit tenancy boundary (`ADR-0006`); corrective migration `000639` (`ADR-0007`) drops `hashed_password` from view and restores prebuild trigger; SQLC predicates fixed. | `ADR-0006`, `ADR-0007` / `T-0009`, `T-0018` |
| **Agent dRPC & Enterprise Proxies** | `ScriptCompleted`, `DeleteSubAgent`, `BoundaryLogs`, and `deregisterWorkspaceProxy` omit caller-ID ownership checks; `/entitlements` is unauthenticated. | Strict caller-ID ownership checks across all agent and proxy RPCs/routes; `/entitlements` behind `apiKeyMiddleware`; batched audit conversion (`<=8` queries/page). | `ADR-0001`, `ADR-0003` / `T-0013`, `T-0016`, `T-0017` |
| **Web UI (`site/`)** | Unvalidated `javascript:` sinks, wildcard embed `postMessage`, Firefox cleartext secret disc, cross-org cache keys, 1s infinite polls, FE1/FE6 debt. | Shared `SafeExternalLink` + `sanitizeRedirect` + origin-checked embed, `type="password"` masking, org-scoped query keys, WCAG 2.2 AA semantics, Vitest behavioral suites. | `ADR-0008` / `T-0008`, `T-0026`, `T-0027`, `T-0028` |

## 3. Ordered Migration Path

1. **`PH-0` (Stabilize & Harness):** Adopt root `AGENTS.md` constitution (`T-0001`), close all 4 Critical security leaks and 2 Critical HTTP panics (`T-0002`..`T-0005`, `T-0007`), repair vacuous/flaky tests and establish characterization suites (`T-0006`, `T-0008`, `T-0010`), and ratify tenancy/migration contracts (`T-0009`).
2. **`PH-1` (Authorization, Isolation & Schema Remediation):** Enforce full `dbauthz`/`regosql`/agent/proxy/hook boundaries (`T-0011`..`T-0016`), fix `autobuild` `InTx` retry & audit N+1 (`T-0017`), land paired migration `000639` + SQLC fixes (`T-0018`), and fix shutdown/port-range hangs (`T-0022`).
3. **`PH-2` (`chatd`, AI Gateway & OAuth2 Hardening):** Eliminate `chatd` races/deadlocks/heartbeat amplification (`T-0019`, `T-0020`), fix AI Gateway period spend, `zstd` bodies, `boundaryusage` 30m counters, and streaming CSV exports (`T-0021`, `T-0023`), and standardize OAuth2 DCR errors (`T-0024`).
4. **`PH-3` (Frontend Security, A11y & FE1-FE10):** Land `SafeExternalLink`/redirect/embed/secret fixes (`T-0026`) and remediate `AgentsPage`, `UsersPage`, `Template*`, and `Workspace*` bugs, cache keys, polling, and WCAG 2.2 AA defects (`T-0027`, `T-0028`).
5. **`PH-4` (CLI, Codegen & Documentation Alignment):** Harden CLI/RDS/GPG credential handling (`T-0025`), run unified `make gen` OpenAPI/TypeScript sync (`T-0029`), and resolve all published documentation contradictions (`T-0030`).

## 4. Target Technology Stack

| Component | Choice | Pinned Version | License | Governing ADR |
|---|---|---|---|---|
| Control Plane, Agent & CLI | Go (single module + `-tags slim`) | `1.26.10` | BSD-3-Clause (Core: AGPL-3.0 / Enterprise) | `ADR-0001` |
| HTTP Router & Multiplexed RPC | `go-chi/chi/v5` + `coder/websocket` + `hashicorp/yamux` + `storj.io/drpc` | `go.mod` pinned | MIT / MPL-2.0 / MIT | `ADR-0001`, `ADR-0003` |
| Relational Store & Migrations | PostgreSQL + `sqlc` + `golang-migrate` (`pgTxnDriver`) + `enterprise/dbcrypt` | PostgreSQL `13+` (`16` recommended) | PostgreSQL / MIT | `ADR-0006`, `ADR-0007` |
| Policy & SQL Authorization | Open Policy Agent (`opa/v1/rego`) + `coderd/rbac/regosql` + `dbauthz` | OPA `v1` | Apache-2.0 | `ADR-0002` |
| Overlay Network | `coder/tailscale` + `coder/wireguard-go` + `coder/gvisor` | `2026-10` forks | BSD-3-Clause / MIT / Apache-2.0 | `ADR-0003` |
| AI Agent Loop & Gateway | `coderd/x/chatd` + `coder/fantasy` + `aibridge` | `v0.45.5` fork | MIT / AGPL-3.0 / Enterprise | `ADR-0004`, `ADR-0005` |
| Frontend Application | React + React Router + TanStack Query + Tailwind CSS + Radix UI | `React 19.2.8`, `RR 7.18.2`, `RQ 5.82.0`, `TW 4.3.3` | MIT | `ADR-0008` |
| Build, Lint & Test Tooling | `pnpm`, Vite, TypeScript, Vitest, Storybook, Pixel, Playwright, Biome, Oxlint | `pnpm 10.33.2`, `Vite 8.2.4`, `TS 6.0.2`, `Vitest 4.1.11` | MIT / Apache-2.0 | `ADR-0008` |

## 5. Quality Attributes and Satisfaction Mechanisms

- **Zero-Trust Multi-Tenancy:** Satisfied via `dbauthz` decorator (`18/18` `*Authorized*` actor checks), per-org `policy.rego` voting, agent/proxy caller-ID binding, and `ADR-0006` schema rules (`NFR-004`).
- **Crash & Deadlock Resilience:** Satisfied via nil-safe error guards before slice indexing, zero HTTP writes inside `InTx`, lock-free `inflight.Wait()` barriers, and virtual-clock (`quartz.NewMock`) shutdown tests (`NFR-002`).
- **Bounded Memory & Query Cost:** Satisfied via SQL token aggregation, chunked CSV streaming, batched audit-log resource preloads (`<= 8` queries/page), and 60s debounced `chatd` workspace usage heartbeats (`NFR-001`, `NFR-003`).
- **Accessible & Deterministic UI:** Satisfied via `SafeExternalLink`, Radix `Tabs`/`<button>` triggers, `React.useId()`, org-scoped React Query keys, and strict Vitest (`FE1`) behavioral tests (`NFR-006`, `NFR-007`).

## 6. Reference Monthly Infrastructure Run Cost Estimate

Coder is self-hosted by customer operators; based on the reference Kubernetes manifests in `helm/coder` and `helm/provisioner` [E: helm/coder/values.yaml:L1-L120 · coder]:
- **Small / Team HA Deployment (~50 developers, excluding developer workspace VMs & upstream LLM token spend):** 2 `coderd` replicas (`2 vCPU / 4 GiB` each), 2 `provisionerd` pods (`1 vCPU / 2 GiB` each), managed PostgreSQL HA (`db.t4g.medium` / `2 vCPU, 4 GiB, 100 GBgp3`), and 1 Load Balancer totals **~$240 to $380 USD/month** on AWS/GCP.
- **Enterprise Multi-Region HA Deployment (~500 developers + Standalone AI Gateway + 2 Regional `wsproxy` nodes):** 3 `coderd` replicas (`4 vCPU / 8 GiB`), 2 standalone `ai-gateway` pods (`2 vCPU / 4 GiB`), 4 `provisionerd` pods (`2 vCPU / 4 GiB`), 2 regional `wsproxy` instances (`2 vCPU / 4 GiB`), and Multi-AZ PostgreSQL (`4 vCPU / 16 GiB, 500 GB`) totals **~$1,150 to $1,850 USD/month** (control-plane infrastructure only; debouncing `chatd` heartbeats in `T-0020` and batching audit queries in `T-0017` reduces RDS CPU/IOPS pressure by ~65% under active AI workloads).
