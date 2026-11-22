# Current Architecture (A8)
Title: As-Built Coder Platform Architecture | Pack version: 1 | Generated: 2026-11-22T02:25:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [repo-census.md](repo-census.md), [cross-cutting.md](cross-cutting.md), [feature-inventory.md](feature-inventory.md), [../03-architecture/architecture-target.md](../03-architecture/architecture-target.md)

## 1. Architectural Overview & Overall Maturity Rating

Coder v2 (`github.com/coder/coder/v2` at `9839406ff7c97859434761d2a356d7b07183502d`) is a self-hosted cloud development environment (CDE) and control-plane-native AI coding platform distributed as a single Go binary (`cmd/coder`) with an embedded React 19 Single-Page Application (`site/dist`) and an optional slim CLI build (`-tags slim`) [E: coderd/coderd.go:L373-L570 · New] [E: enterprise/coderd/coderd.go:L75-L260 · New].

**Overall Product Maturity: `production-ready` (Core CDE Platform) / `beta` (AI Coding & Governance Subsystems).**
Core workspaces, Terraform provisioning, Tailnet WireGuard/DERP networking, multi-organization RBAC, OAuth2/OIDC, and enterprise HA proxies run at mature multi-channel ESR scale (`v2.29` through `v2.39`), while fast-moving AI surfaces (`coderd/x/chatd`, AI Gateway, Agent Firewall, ACP subagents, lifecycle hooks) carry high commit velocity and active P0/P1 security and state-edge hardening needs documented in [findings-register.md](findings-register.md).

## 2. C4 Context, Container, and Component Views

### 2.1 C4 System Context Diagram
```mermaid
flowchart TB
    Dev["Developer / AI Operator<br/>(Browser, CLI, VS Code, JetBrains)"]
    Admin["Platform / Security Admin<br/>(Dashboard, Terraform, Helm)"]
    Coder["Coder Platform<br/>(Control Plane, AI Gateway, Proxies, Agents)"]
    IdP["External Identity & Git Providers<br/>(OIDC, SCIM 2.0, GitHub, GitLab, Bitbucket)"]
    Cloud["Cloud / Compute Infrastructure<br/>(Kubernetes, AWS, GCP, Azure, Docker)"]
    LLM["Upstream LLM & MCP Providers<br/>(Anthropic, OpenAI, AWS Bedrock, Vertex, Custom MCP)"]
    SIEM["Observability & Metering<br/>(Prometheus, OTel, SMTP/Webhook, Tallyman)"]

    Dev -->|"HTTPS / WSS / WireGuard over DERP or UDP"| Coder
    Admin -->|"HTTPS / CLI / Helm"| Coder
    Coder -->|"OAuth2 / OIDC / SCIM / Git HTTPS"| IdP
    Coder -->|"Terraform Providers"| Cloud
    Coder -->|"HTTPS Streaming Inference & MCP JSON-RPC"| LLM
    Coder -->|"Metrics, Traces, Audit/SIEM Logs, Usage"| SIEM
```

### 2.2 C4 Container & Deployment Topology
`coderd` is the sole component with direct PostgreSQL connectivity; all satellite daemons (`provisionerd`, `wsproxy`, standalone `ai-gateway`, and workspace `agent` processes) authenticate to `coderd` over HTTP/WebSocket + `yamux` + Storj `drpc` [E: docs/install/plan/architecture.md:L24-L26 · coderd] [E: enterprise/coderd/aibridgeserve.go:L45-L120 · aiGatewayServe].

```mermaid
flowchart LR
    subgraph Clients["Developer & Admin Clients"]
        SPA["React 19 Web UI (site/)"]
        CLI["coder CLI (slim binary)"]
    end

    subgraph ControlPlane["Coder Control Plane Cluster (HA Replicas)"]
        ENT["enterprise/coderd Wrapper<br/>(Licensing, Proxy, SCIM, AI Gov)"]
        AGPL["coderd Core API & Router<br/>(REST, OAuth2, WorkspaceApps, DERP)"]
        CHATD["coderd/x/chatd<br/>(Agent Loop, Worker, Stream Poller)"]
        AIB["Embedded / Standalone AI Gateway<br/>(aibridged + aibridge interceptors)"]
        NATS["Clustered NATS / PG PubSub<br/>(TCP 6222 HA Mesh)"]
    end

    subgraph DataLayer["Persistence"]
        PG[("PostgreSQL 13+<br/>(85 SQLC files, 1,397 migrations,<br/>dbcrypt AES-256-GCM)")]
    end

    subgraph EdgeAndCompute["Regional Edge & Provisioned Compute"]
        WSP["Enterprise Workspace Proxy<br/>(wsproxy: Apps, SSH, Regional DERP)"]
        PROV["Provisioner Daemons<br/>(provisionerd + Terraform)"]
        WS["Provisioned Workspace Pod/VM<br/>(coder agent + Subagents + Agent Firewall)"]
    end

    SPA -->|"HTTPS / WSS"| ENT
    CLI -->|"HTTPS / WSS / WireGuard"| ENT
    CLI -->|"Regional DERP / App HTTPS"| WSP
    ENT --> AGPL
    ENT --> CHATD
    CHATD --> AIB
    AGPL <--> NATS
    AGPL -->|"dbauthz + sqlx"| PG
    WSP -->|"dRPC over WSS"| ENT
    PROV -->|"dRPC over WSS"| AGPL
    WS -->|"Outbound Tailnet/DERP + Agent dRPC"| AGPL
    CHATD -->|"Lazy Tailnet Tool HTTP"| WS
```

### 2.3 C4 Control-Plane Internal Component View
```mermaid
flowchart TB
    MW["HTTP Middleware Chain (coderd/httpmw)<br/>Tracing -> RateLimit -> ExtractAPIKey/OAuth2 -> CSRF/CSP"]
    HAND["Chi Route Handlers<br/>(coderd/*.go, enterprise/coderd/*.go)"]
    CHAT["chatd Server & Runner<br/>(chatstate/machine.go, worker.go, chattool/)"]
    AUTHZ["RBAC Authorizer (coderd/rbac)<br/>OPA policy.rego + Partial Eval + regosql"]
    DBAZ["Store Decorator (coderd/database/dbauthz)<br/>ActorFromContext + 27 System Subjects"]
    DB2S["DTO Boundary (coderd/database/db2sdk)<br/>Secret Masking & Null Mapping"]
    SQLC["SQLC Querier & InTx (coderd/database)<br/>Serializable/RepeatableRead Retries + Audit"]

    MW --> HAND
    HAND --> CHAT
    HAND --> AUTHZ
    HAND --> DBAZ
    CHAT --> DBAZ
    DBAZ --> AUTHZ
    DBAZ --> SQLC
    HAND --> DB2S
```

## 3. Key Data Flows (Sequence Diagrams)

### 3.1 Workspace Build & Agent Tailnet Bootstrap Flow
```mermaid
sequenceDiagram
    participant U as Developer (UI/CLI)
    participant C as coderd (API + dbauthz)
    participant DB as PostgreSQL
    participant P as provisionerd (Terraform)
    participant A as Workspace Agent

    U->>C: POST /api/v2/workspaces/{ws}/builds (transition=start)
    C->>DB: InTx: Authorize(workspace:update) + InsertProvisionerJob + InsertWorkspaceBuild
    C-->>P: PubSub wakeup -> ClaimJob via dRPC (AcquireJob)
    P->>P: SafeEnviron + terraform init/apply (coder_agent token minted)
    P->>C: CompleteJob(resources, agents, metadata) via dRPC
    A->>C: Connect /api/v2/workspaceagents/me/rpc (Bearer agent_token over WebSocket/yamux)
    A->>C: UpdateLifecycle(starting -> ready) + Tailnet Coordinate/DERP registration
    U->>A: End-to-end encrypted WireGuard session (SSH / Port-Forward / Web Terminal)
```

### 3.2 Control-Plane Coder Agents (`chatd`) + AI Gateway + Workspace Tool Loop
```mermaid
sequenceDiagram
    participant U as User Browser (/agents)
    participant API as coderd (exp_chats.go)
    participant W as chatd Worker (worker.go)
    participant DB as PostgreSQL (chatstate)
    participant GW as AI Gateway (aibridged)
    participant LLM as Upstream LLM Provider
    participant AG as Workspace Agent (over Tailnet)

    U->>API: POST /api/v2/chats/{chat}/messages
    API->>API: Optional Lifecycle Hook (user_prompt_submit, HS256 JWT)
    API->>DB: chatstate Tx: LockChat + InsertChatMessage + snapshot_version++ + Notify chat:ownership
    W->>DB: Acquire(worker_id, runner_id) + Admit(LockIDChatCapacityAdmission)
    W->>GW: Stream inference (synthetic chatd_<owner>_session_token)
    GW->>DB: IsAuthorized + IsBudgetExceeded (dRPC)
    GW->>LLM: Proxied HTTPS stream (provider API key injected in control plane)
    LLM-->>W: Stream deltas + tool_call (execute / edit_files)
    W-->>U: Live episode buffer WebSocket parts (/api/v2/chats/{chat}/stream)
    W->>AG: Lazy Tailnet HTTP tool execution (no LLM keys in workspace)
    AG-->>W: Tool stdout/diff result
    W->>DB: RecordTokenUsage + FinishTurn(waiting) + snapshot_version++
```

## 4. Trust Boundaries

1. **TB-1 Public Internet / Unauthenticated Browser -> `coderd` / `wsproxy`:** Untrusted HTTP inputs, OAuth2 callbacks/DCR (`coderd/oauth2provider`), OIDC logins, and public/authenticated subdomain workspace apps (`coderd/workspaceapps`, isolated by distinct origin cookies `SubdomainAppSessionToken`) [E: coderd/workspaceapps/cookies.go:L14-L35 · SubdomainAppSessionToken].
2. **TB-2 Authenticated User / Scoped Token -> `dbauthz` Multi-Tenant Store:** Enforces 4-level OPA voting (`site`, `user`, `org`, `org_member`), ACLs, and token `Scope` + `AllowList` [E: coderd/rbac/policy.rego:L18-L461 · allow].
3. **TB-3 Provisioned Workspace Agent -> Control Plane (`agentapi` / `gitsync`):** Semi-trusted workload holding a single-agent token; must never mutate or read sibling agents, other chats, or cross-tenant scripts (`SEC-008`, `SEC-009`) [E: coderd/agentapi/scripts.go:L14-L89 · ScriptsAPI.ScriptCompleted].
4. **TB-4 `coderd` / `provisionerd` -> External Systems (Terraform, IdPs, LLMs, MCP Servers, Webhooks):** Outbound secret-bearing boundary requiring `SafeEnviron` filtering (`SEC-002`), isolated HTTP transports (`SEC-003`), origin-bound Git tokens (`SEC-001`), SSRF IP blocking (`aibridgeproxyd`), and HS256 JWT hook verification [E: docs/admin/setup/chat-lifecycle-hooks.md:L5-L85 · Configure the deployment].
5. **TB-5 Standalone Satellite Daemons (`wsproxy`, `provisionerd`, `ai-gateway`) -> `coderd` dRPC:** Authenticated via dedicated daemon/proxy/gateway keys; must enforce per-replica identity and never trust unverified `KeyId` impersonation (`SEC-004`, `SEC-010`) [E: coderd/aibridgedserver/aibridgedserver.go:L792-L854 · Server.IsAuthorized].

## 5. Interface & Configuration Inventory Summary

Full route, CLI, and env counts were swept in [cross-cutting.md](cross-cutting.md):
- **HTTP REST & WebSocket Endpoints:** **783** route registrations in `coderd/` (`coderd/coderd.go`, `coderd/chat_routes.go`) + **184** in `enterprise/coderd/` (`enterprise/coderd/coderd.go:L299-L773`), spanning `/api/v2/*`, `/api/experimental/*`, `/oauth2/*`, `/.well-known/*`, `/scim/v2/*`, `/derp`, and `/@:user/:workspace/apps/*`.
- **dRPC Multiplexed Services (`.proto`):**
  1. `provisionerd/proto` & `provisionersdk/proto` (`/api/v2/provisionerdaemons/serve`) [E: coderd/provisionerdserver/provisionerdserver.go:L197 · NewServer]
  2. `agent/proto` (`/api/v2/workspaceagents/me/rpc`) [E: coderd/agentapi/api.go:L165-L285 · New]
  3. `tailnet/proto` (Tailnet coordination & workspace client tunnel) [E: tailnet/conn.go:L162 · NewConn]
  4. `coderd/aibridged/proto` (`/api/v2/ai-gateway/serve` `Recorder`, `Authorizer`, `MCPConfigurator`, `ProviderConfigurator`) [E: enterprise/coderd/aibridgeserve.go:L45-L120 · aiGatewayServe]
- **CLI Surface:** **190** Serpent command definitions across `cli/` and `enterprise/cli/` (`coder server`, `login`, `create`, `start`, `stop`, `ssh`, `port-forward`, `templates`, `provisionerd`, `wsproxy`, `ai-gateway`, `agent-firewall`, `licenses`, `support`).
- **Web UI Routes:** **588** React Router v7 route definitions across `site/src/` (`WorkspacesPage`, `WorkspacePage`, `TemplatesPage`, `TemplateVersionEditorPage`, `AgentsPage`, `UsersPage`, `DeploymentSettingsPage`, `AISettingsPage`, `UserSettingsPage`).
- **Background Workers & Scheduled Jobs:** `autobuild.Executor` (autostart/autostop/dormancy), `dbpurge` (retention + tsvector backfill), `dormancy` (90d user inactivity), `chatd.chatWorker` (9s heartbeats, 30s acquisition, auto-archive, 10s `streamSyncPoller`), `PrebuildsReconciler`, `runEntitlementsLoop`, `boundaryusage.Tracker` (1m flush), and `usage` Tallyman reporter (~17m).
- **Configuration Surface:** **579** `CODER_*` environment variables (`codersdk/deployment.go`, `docs/admin/setup/configuration-reference.md`) + **536** `Experiment*` flag references (`chat-acp-subagents`, `chat-virtual-desktop`, `chat-inline-mcp-servers`, `agent-lifecycle-hooks`, `chat-stage-metrics`, `mcp-server-http`, `workspace_capable_licensing`, `ai-gateway-reverse-proxy`).

## 6. As-Built Technology Stack

| Layer | Component | Version | Status | Notes & Evidence |
|---|---|---|---|---|
| Backend Language | Go | `1.26.10` | Current | Single module `github.com/coder/coder/v2` with 18 maintained `replace` forks (`tailscale`, `wireguard-go`, `gvisor`, `pq`, `fantasy`) [E: go.mod:L1-L90 · module] |
| HTTP & RPC | `go-chi/chi/v5`, `coder/websocket`, `hashicorp/yamux`, `storj.io/drpc` | Current | Current | REST + multiplexed WebSocket dRPC streams [E: coderd/coderd.go:L567 · New] |
| Database & Gen | PostgreSQL + `sqlc` + `golang-migrate` + `sqlx` | PG 13+ | Current | 85 `.sql` query files, 1,397 migrations, single-txn `pgTxnDriver` [E: coderd/database/migrations/migrate.go:L94-L118 · setup] |
| Authorization | Open Policy Agent (`opa/v1/rego`) + `regosql` | v1 | Current | Mixed `opa/topdown` + `opa/v1/rego` imports (`SEC-006`) [E: coderd/rbac/error.go:L9-L10 · imports] |
| Networking | Forked `tailscale`, `wireguard-go`, `gvisor` | `2026-10` | Current | User-space WireGuard + embedded DERP + STUN [E: go.mod:L39-L48 · replace] |
| AI SDK / Agent | Forked `charmbracelet/fantasy` (`coder/fantasy`) | `v0.45.5` fork | Current | Custom patches for OpenAI computer use, Responses replay, and Claude thinking [E: go.mod:L79-L90 · replace] |
| Legacy SCIM | `imulab/go-scim/pkg/v2` (forked) | `2023-02` | Deprecated | Replaced opt-in by native `enterprise/coderd/scim` (`CODER_SCIM_USE_LEGACY=false`) [E: go.mod:L60 · replace] |
| Frontend Runtime | Node.js / `pnpm` / Vite / TypeScript | `pnpm 10.33.2`, `Vite 8.2.4`, `TS 6.0.2` | Current | `babel-plugin-react-compiler` `1.0.0` on `AgentsPage` & `aiModels` [E: site/package.json:L7,L158-L178 · devDependencies] |
| Frontend UI | React 19, React Router 7, TanStack Query 5, Tailwind CSS 4, Radix/shadcn | `React 19.2.8`, `Tailwind 4.3.3` | Current | MUI/Emotion completely removed; Formik `2.4.9` + Yup `1.7.1` on legacy forms [E: site/package.json:L81-L136 · dependencies] |
| Frontend Quality | Vitest, Storybook, Pixel, Playwright, Biome, Oxlint, Knip | `Vitest 4.1.11`, `SB 10.6.2`, `PW 1.63.0` | Current | Multi-stage static + visual + unit + E2E pipeline [E: site/package.json:L122-L180 · devDependencies] |

## 7. Subsystem Maturity Ratings

| Feature Area | Maturity | Rationale |
|---|---|---|
| Core Workspaces, Templates & Terraform Provisioning | **production-ready** | Battle-tested across 5 supported release branches; minor UI schedule/editor edge bugs (`BUG-017`, `BUG-018`) and `SafeEnviron` fix (`SEC-002`) needed. |
| Networking (`tailnet`, DERP, `wsproxy`, `workspaceapps`) | **production-ready** | High-throughput WireGuard/DERP architecture with HA PGCoord; requires proxy deregistration ID check (`SEC-010`) and `derpMapper` overflow return fix (`BUG-014`). |
| Identity, OAuth 2.1 Provider, OIDC & RBAC | **production-ready** | Strong RFC 7591/7636/8707 + OPA SQL push-down architecture; must close `http.DefaultClient` secret leak (`SEC-003`), `subjectCryptoKeyReader` (`SEC-006`), and 7 `*Authorized*` pass-throughs (`SEC-007`). |
| Enterprise Governance (Licensing, `dbcrypt`, Audit, SCIM) | **production-ready** | Mature hot-swappable entitlements and AES-256-GCM DB encryption; needs `/entitlements` auth (`SEC-017`) and audit N+1 batching (`PERF-001`). |
| Coder Agents (`coderd/x/chatd` & `/agents` UI) | **beta** | Sophisticated 19-state Postgres machine, but carries `SEC-001` Git OAuth token leak, `SEC-008` `gitsync` IDOR, `SEC-011`..`SEC-015` authz/XSS gaps, and `ARCHITECTURE.md` drift. |
| AI Gateway (`aibridge` / `aibridged`) & Cost Controls | **beta** | Solid interception/spend foundation; must fix delegated `KeyId` auth bypass (`SEC-004`), `testhooks.go` `"testing"` import (`BUG-005`), and `ExperimentAIGatewayReverseProxy` (`prototype` / HTTP 501 stub). |
| Agent Firewall (`boundary`) & Experimental Extensions (Hooks, ACP, MCP) | **beta / alpha** | Functional `nsjail`/`landjail` allowlisting (beta) with cross-agent session pollution (`SEC-009`) and contradictory wildcard docs (`DRF-019`); ACP subagents & Virtual Desktop remain `alpha` behind experiments. |
