# Repository Structure, Module Boundaries, and Hot Files
Title: Annotated Repository Layout, Layering Rules, and Hot-File Ownership | Pack version: 1 | Generated: 2026-11-22T02:42:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [conventions.md](conventions.md), [../01-analysis/repo-census.md](../01-analysis/repo-census.md), [../05-plan/master-build-plan.md](../05-plan/master-build-plan.md)

## 1. Annotated Current Repository Tree (`13,258` Tracked Files, `80` Modules)

```text
coder/
├── AGENTS.md (CLAUDE.md -> symlink)   # Root agent contract & essential commands
├── cmd/coder/                         # Main Go binary entrypoint (full & -tags slim)
├── coderd/                            # AGPL Control Plane HTTP API & Core Subsystems
│   ├── agentapi/                      # Workspace agent dRPC server (scripts, subagents, apps, logs, boundary)
│   ├── aibridged/ & aibridgedserver/  # Embedded AI Gateway & standalone gateway dRPC server
│   ├── apidoc/                        # Generated Swagger/OpenAPI JSON & Go docs (HOT)
│   ├── autobuild/ & schedule/         # Scheduled workspace autostart/autostop/dormancy workers
│   ├── cachecompress/                 # Gzip/Brotli static asset cache wrapper
│   ├── coderdtest/                    # In-memory control-plane integration test harness
│   ├── database/                      # SQLC queries/, 1,397 migrations/, db2sdk/, dbauthz/, dbpurge/, dump.sql
│   ├── externalauth/ & idpsync/       # Git OAuth credential broker & OIDC group/role sync
│   ├── httpmw/ & httpapi/             # Auth/rate-limit/CSRF middleware & JSON/OAuth2 response writers
│   ├── notifications/                 # Postgres-backed Inbox/SMTP/Webhook dispatcher
│   ├── oauth2provider/                # OAuth 2.1 Authorization Server, PKCE, RFC 7591 DCR
│   ├── provisionerdserver/            # Provisioner daemon dRPC server
│   ├── rbac/                          # OPA policy.rego, roles, scopes, allowlists & regosql compiler
│   ├── workspaceapps/                 # Path & subdomain HTTP/WebSocket workspace app proxy
│   └── x/                             # Fast-moving subsystems: chatd/, gitsync/, agenthooks/
├── enterprise/                        # Commercial Enterprise & AI Governance Layer
│   ├── aiseats/, audit/, dbcrypt/     # Seat metering, field-level audit diffing, AES-256-GCM DB encryption
│   ├── cli/                           # Enterprise CLI (groups, licenses, wsproxy, ai-gateway, agent-firewall)
│   ├── coderd/                        # Enterprise API wrapper, entitlements loop, groups, SCIM, AI spend
│   ├── derpmesh/, replicasync/, tailnet/ # HA DERP mesh, replica peering & PGCoord
│   └── wsproxy/                       # Regional stateless workspace proxy server
├── aibridge/                          # Upstream LLM protocol interceptors (Anthropic, OpenAI, Bedrock, Vertex)
├── agent/                             # Workspace daemon (SSH, SFTP, reconnectingpty, scripts, devcontainers)
├── cli/                               # User & admin Serpent CLI commands (190 commands)
├── codersdk/                          # Typed Go HTTP/WS client SDK & DTOs (agentsdk/, workspacesdk/, x/agenthooks)
├── provisioner/ & provisionerd/       # Terraform executor (SafeEnviron) & provisioner runner
├── tailnet/, vpn/, pty/, cryptorand/  # WireGuard/DERP overlay, desktop VPN & OS PTY primitives
├── site/                              # React 19 + Vite 8 + Tailwind v4 + TanStack Query 5 SPA
│   ├── src/api/                       # Generated TS types (typesGenerated.ts) & queries/ key factories
│   ├── src/components/ & modules/     # Shared shadcn/Radix UI primitives & domain feature modules
│   ├── src/pages/                     # 588 route views/controllers + Vitest (.test.tsx) + Storybook (.stories.tsx)
│   └── e2e/                           # Playwright end-to-end browser suites (51 files)
├── docs/                              # Published Markdown docs, manifest/*.yml, redirects.json, .style/ Vale rules
├── helm/, dogfood/, examples/, scaletest/, scripts/, support/, testutil/
└── .claude/ & .agents/                # Engineering guides (.claude/docs/*) and review/workflow skills
```

## 2. Target Tree Delta After Planned Changes

The architecture preserves existing top-level packages and adds targeted, high-cohesion artifacts:
- `coderd/database/migrations/000639_security_hardening_guards.{up,down}.sql`: Forward corrective migration removing `hashed_password` from `group_members_expanded` and restoring `PrebuildsSystemUserID` trigger (`T-0018`).
- `coderd/database/tenancy_scoping_test.go`: Automated `dump.sql` tenancy allowlist gate (`ADR-0006`, `T-0009`).
- `site/src/utils/safeExternalUrl.ts` (+ `.test.ts`) & `site/src/components/SafeExternalLink/`: Shared `http:`/`https:` URL validator and `noopener noreferrer` link primitive (`T-0026`).
- Companion Vitest behavioral suites (`SecretsPageView.test.tsx`, `WorkspacesPage.test.tsx`) extracted per `FE1` (`T-0008`), and removal of the 4 temporary `DOCS-426` Vale canary files under `docs/.style/` (`T-0030`).

## 3. Allowed Module Dependency Boundaries

Enforced in CI and pre-push via `./scripts/check_architecture.sh` [E: scripts/check_architecture.sh:L1-L15 · check_architecture.sh]:
1. **One-Way AGPL -> Enterprise Rule:** No package outside `enterprise/` (and `cmd/coder` wiring) may import `github.com/coder/coder/v2/enterprise/...`. Enterprise injects behavior into `coderd.API` through interfaces and `atomic.Pointer` hooks.
2. **SDK Isolation Rule:** `codersdk/` must never import `coderd/`, `enterprise/`, `agent/`, `cli/`, or `provisionerd/` so external Go consumers can import `codersdk` with minimal dependencies.
3. **Slim Binary Rule:** Packages linked by `cmd/coder` under `-tags slim` must never import `coderd/rbac` (`no_slim.go`), OPA, or Go `"testing"` (`BUG-005`).
4. **Frontend Import Rule:** `site/src/components/` primitives must not import from `site/src/pages/` or `site/src/modules/`; `dpdm` enforces zero circular imports from `site/src/App.tsx` [E: site/package.json:L21 · scripts].

## 4. Where New Code Goes

| Artifact Kind | Canonical Destination |
|---|---|
| AGPL REST handler / route | `coderd/<noun>.go` + `coderd/coderd.go` (or `coderd/chat_routes.go` for chats) |
| Enterprise-only REST handler | `enterprise/coderd/<noun>.go` + `enterprise/coderd/coderd.go` |
| SQL query / DB migration | `coderd/database/queries/<domain>.sql` / `coderd/database/migrations/0006XX_<slug>.{up,down}.sql` |
| DB-to-SDK converter & RBAC wrapper | `coderd/database/db2sdk/db2sdk.go` & `coderd/database/dbauthz/dbauthz.go` + `enterprise/audit/table.go` |
| Shared React Query factory | `site/src/api/queries/<domain>.ts` (exported key helpers + `queryOptions`/`mutationOptions`) |
| Shared UI primitive vs Page view | `site/src/components/<Name>/` (reusable) vs `site/src/pages/<PageName>/` (route-specific) |

## 5. Hot Files Registry (Single-Owner-Per-Sprint Rule, C6.4)

Based on `01-analysis/git-history.md` churn hotspots (`18` to `39` touches in last 500 commits), the following hot files may have **at most one owning task in any sprint**:

| Hot File / Group | Why It Is Hot | Designated Owner Tasks (By Sprint) |
|---|---|---|
| `AGENTS.md` | Root agent constitution & rules | `T-0001` (`SP-01`), `T-0009` (`SP-02`) |
| `coderd/exp_chats.go` & `coderd/exp_chats_test.go` | Monolithic chat HTTP handlers (9,710 lines) | `T-0002` (`SP-01`) |
| `coderd/database/dbauthz/dbauthz.go` & `dbauthz_test.go` | Store RBAC decorator (10,098 lines) | `T-0004` (`SP-01`), `T-0010` (`SP-03`, test only), `T-0011` (`SP-04`) |
| `coderd/x/chatd/chatd.go` & `coderd/x/chatd/chatd_test.go` | Central `chatd` server & 15k-line test suite | `T-0006` (`SP-02`, test only), `T-0019` (`SP-06`), `T-0020` (`SP-07`) |
| `enterprise/coderd/coderd.go` | Enterprise router & entitlement loop | `T-0016` (`SP-04`), `T-0022` (`SP-05`) |
| `coderd/database/{queries.sql.go,querier.go,models.go,dump.sql}` + `enterprise/audit/table.go` | Generated SQLC + schema dump + audit table | `T-0018` (`SP-05` sole DB/SQLC owner) |
| `coderd/apidoc/{docs.go,swagger.json}`, `site/src/api/typesGenerated.ts`, `docs/reference/api/schemas.md` | Generated OpenAPI & TypeScript SDK types | `T-0029` (`SP-10` sole OpenAPI/TS codegen integration task) |
| `docs/manifest.json` & `docs/redirects.json` | Compiled docs navigation & URL redirects | `T-0030` (`SP-10` sole docs reconciliation owner) |
