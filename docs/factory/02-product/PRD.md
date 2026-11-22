# Product Requirements Document (PRD)
Title: Coder Platform Stabilization, Multi-Tenant Security, and AI-Native Production Readiness | Pack version: 1 | Generated: 2026-11-22T02:30:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [requirements.md](requirements.md), [user-stories.md](user-stories.md), [ux-spec.md](ux-spec.md), [glossary.md](glossary.md), [../01-analysis/feature-inventory.md](../01-analysis/feature-inventory.md), [../05-plan/master-build-plan.md](../05-plan/master-build-plan.md)

## 1. Document Control

- **Repository:** `https://github.com/coder/coder.git` (pinned commit `9839406ff7c97859434761d2a356d7b07183502d`, `2026-11-02`)
- **Product Goals (`ASM-001`, inferred for owner confirmation):** Achieve enterprise-grade security, reliability, and multi-tenant isolation across Coder v2 while graduating Coder Agents (`chatd`), AI Gateway (`aibridged`), and Agent Firewall (`boundary`) from `beta` to `production-ready` without regressing the `production-ready` core Cloud Development Environment (CDE) platform (see [assumptions.md](../05-plan/assumptions.md)).
- **Execution Mode:** `autonomous` (`PARALLEL_AGENTS = 4`, isolated worktree `factory/plan-20261119`)

## 2. Executive Summary

Coder v2 is an open-source (AGPLv3) and commercial Enterprise platform that provisions cloud development environments via Terraform, connects developers over peer-to-peer WireGuard/DERP tunnels, and runs an AI coding agent (`chatd`) and AI Gateway inside the control plane so workspaces never hold raw LLM provider keys [E: docs/README.md:L10-L44 · Coder Workspaces / Coder Agents]. Core CDE subsystems are **production-ready**, whereas AI coding and governance subsystems are **beta** due to rapid expansion (`724` commits in `2026-10` alone).

Exhaustive verification of all `13,258` repository files (`1,864,032` human-authored lines) uncovered **6 Critical** and **31 High** findings that block zero-trust enterprise deployment. The top five risks are: (1) cross-provider Git OAuth token leakage and shared-reader token elevation in `exp_chats.go` (`SEC-001`), (2) dead secret-canary filtering in Terraform `SafeEnviron` (`SEC-002`) and process-wide `ClientSecret` leakage on `http.DefaultClient` (`SEC-003`), (3) delegated `KeyId` impersonation on standalone AI Gateway dRPC (`SEC-004`), (4) `dbauthz` actor-check bypasses on 7 `*Authorized*` methods and wildcard `subjectCryptoKeyReader` grants (`SEC-006`, `SEC-007`), and (5) nil-pointer panics, data races, and `javascript:` URI XSS sinks across backend handlers and frontend pages (`BUG-001`, `SEC-014`, `SEC-015`).

The **Master Build Plan** executes **30 self-contained tasks (`T-0001`..`T-0030`)** across **5 phases (`PH-0`..`PH-4`)**, **8 epics (`EP-01`..`EP-08`)**, and **10 conflict-free parallel sprints (`SP-01`..`SP-10`)** to close every Critical/High defect, establish characterization tests, reconcile OpenAPI/SQLC contracts, and align published documentation with code reality.

## 3. Problem and Context

Enterprise customers deploy Coder across strict security and multi-organization boundaries where compromised workspace agents, shared chats, or cross-organization users must never read foreign credentials, mutate sibling resources, or crash control-plane replicas. Over the last 9 months, massive investment in `coderd/x/chatd`, `aibridge`, `agent-firewall`, OAuth 2.1 DCR, and the React 19 + Tailwind v4 UI introduced drift between architectural guardrails (`CLM-012`, `CLM-013`, `FE1`-`FE10`) and shipped code (`28` drift items in [drift-report.md](../01-analysis/drift-report.md)). Autonomous factory agents need deterministic test oracles, strict file-ownership boundaries, and contract-first sequencing to harden these surfaces safely.

## 4. Goals, Non-Goals, and Success Metrics

### Goals
1. Eliminate 100% of verified **Critical** and **High** security, authorization, crash, race, and data-corruption defects (`SEC-001`..`SEC-018`, `BUG-001`..`BUG-018`).
2. Enforce complete `dbauthz` actor verification, Rego-to-SQL safety, and organization isolation boundaries across control-plane, agent dRPC, and proxy APIs.
3. Harden `chatd`, AI Gateway, and lifecycle hooks for deterministic shutdown, accurate spend/telemetry accounting, and fail-closed hook validation.
4. Remediate frontend XSS/redirect/origin vulnerabilities, WCAG 2.2 AA accessibility blockers, and React Query cache-key collisions while restoring `FE1`-`FE10` test discipline.
5. Reconcile OpenAPI/Swagger schemas, CLI flag safety, and published admin/AI documentation contradictions.

### Non-Goals
- Building net-new experimental AI features (such as implementing the unstarted `ExperimentAIGatewayReverseProxy` HTTP 501 stub or `nsjail` UDP/PID namespaces; moved to §13 Proposed Additions).
- Modifying `coderd/x/chatd/ARCHITECTURE.md` prose directly via agents (prohibited by repository guardrail; routed to human owner via `Q-003`).
- Creating new GitHub Actions workflows or cron schedules without explicit CEO budget approval (`Q-004`).

### Measurable Success Metrics

| Metric | Verified Baseline (`9839406ff7`) | Target State | How Measured |
|---|---|---|---|
| Critical & High `SEC-*` / `BUG-*` findings open | `6` Critical, `31` High | `0` Critical, `0` High | `01-analysis/findings-register.md` + task verification suites |
| `dbauthz` `*Authorized*` methods enforcing `ActorFromContext` | `11 / 18` (`61%`) | `18 / 18` (`100%`) | `go test -count=1 ./coderd/database/dbauthz/...` (`NoActorErrorTest`) |
| Agent-sourced UI `<a href>` / redirect sinks enforcing HTTP(S) allowlist | `0 / 6` audited sinks | `6 / 6` (`100%`) | `pnpm --dir site test` XSS/redirect regression suite |
| Vacuous / goroutine-unsafe assertions in audited test suites | `14` verified defects | `0` defects | `go test -race` + `pnpm --dir site test` |
| Published doc critical contradictions (`DRF-019`..`DRF-025`) | `7` active contradictions | `0` contradictions | `pnpm run lint-docs` + `make gen/docs-manifest` + link check |

## 5. Users: Personas and Jobs-to-be-Done

| ID | Persona | Jobs-to-be-Done (Evidence-Backed) |
|---|---|---|
| P-01 | **Workspace Developer** | Launch cloud workspaces via CLI/UI/VS Code, connect over low-latency SSH/web terminal/apps, configure autostart/autostop schedules, and delegate coding tasks to Coder Agents (`chatd`) without manual credential setup [E: docs/README.md:L10-L44 · Coder Workspaces / Coder Agents]. |
| P-02 | **Template Author / Platform Engineer** | Author, preview, version, and promote Terraform templates, dynamic parameters, Dev Containers, and prebuilds with organization-scoped RBAC and reliable variable/tag preservation [E: site/src/pages/TemplateVersionEditorPage/TemplateVersionEditorPage.tsx:L34-L243 · TemplateVersionEditorPage]. |
| P-03 | **Deployment & Organization Administrator** | Operate HA `coderd` replicas, `provisionerd`, regional `wsproxy` nodes, OIDC/SCIM sync, custom roles, licenses, and data retention [E: docs/install/plan/architecture.md:L1-L141 · Architecture] [E: .claude/docs/ARCHITECTURE.md:L42-L64 · Workspace Proxies] [E: coderd/userauth.go:L1224-L1319 · API.userOIDC] [E: enterprise/coderd/scimroutes.go:L16-L60 · API.mountScimRoute] [E: enterprise/coderd/roles.go:L36-L80 · API.postOrgRoles] [E: enterprise/coderd/licenses.go:L80-L140 · API.postLicense] [E: docs/admin/setup/data-retention.md:L18-L23 · Overview]. |
| P-04 | **AI Governance & Security Auditor** | Configure AI providers, group/user monthly USD budgets, Agent Firewall domain allowlists, `dbcrypt` key rotation, lifecycle hooks, and SIEM/audit exports with strict tenant and secret isolation [E: coderd/ai_providers.go:L35-L55 · aiProvidersHandler] [E: enterprise/coderd/aibridge.go:L702-L1395 · groupAIBudget] [E: enterprise/cli/boundary.go:L65-L88 · RootCmd.agentFirewall] [E: enterprise/dbcrypt/dbcrypt.go:L37-L60 · New] [E: coderd/x/agenthooks/dispatch/dispatcher.go:L590-L622 · validateResponse] [E: enterprise/audit/backends/slog.go:L57-L74 · NewSlog]. |
| P-05 | **Autonomous Factory Agent / Contributor** | Execute scoped engineering tasks in isolated worktrees using accurate `AGENTS.md` contracts, fast targeted tests, deterministic virtual clocks, and clean OpenAPI/SQLC codegen [E: AGENTS.md:L1-L96 · Coder Development Guidelines]. |

## 6. Current State Maturity Summary

See [architecture-current.md](../01-analysis/architecture-current.md) and [feature-inventory.md](../01-analysis/feature-inventory.md) for full evidence:
- **Production-Ready:** Control Plane API (`FEAT-001`), Provisioner & Builds (`FEAT-002`), Templates (`FEAT-003`), Lifecycle & Prebuilds (`FEAT-005`, `FEAT-006`), Script Ordering & Dev Containers (`FEAT-007`, `FEAT-008`), Tailnet/DERP & `wsproxy` (`FEAT-009`..`FEAT-012`), Identity/OAuth2/RBAC/Audit (`FEAT-013`..`FEAT-016`), Secrets/Notifications/Observability/Licensing (`FEAT-026`..`FEAT-029`).
- **Beta (Targeted for Production-Ready in Pack):** Template Builder (`FEAT-004`), Coder Agents `chatd` (`FEAT-017`), AI Gateway & Spend (`FEAT-018`, `FEAT-020`), Agent Firewall (`FEAT-021`), Projects/Memories (`FEAT-022`), Lifecycle Hooks (`FEAT-023`), MCP Server (`FEAT-025`).
- **Alpha / Stub (Out of Core Scope):** ACP Subagents & Virtual Desktop (`FEAT-024`), Stateless AI Gateway Reverse Proxy (`FEAT-019`, HTTP 501 stub).

## 7. Scope: Feature Map

| Capability (`FEAT`) | Verified Status | MoSCoW | Release Transition | Owning Epic |
|---|---|---|---|---|
| Control Plane Crash & Double-Write Safety (`FEAT-001`) | PARTIAL (`BUG-001`, `BUG-002`, `BUG-006`) | Must | `production-ready` -> Hardened | `EP-01` |
| Provisioner `SafeEnviron` Secret Isolation (`FEAT-002`) | BROKEN (`SEC-002`) | Must | `production-ready` -> Hardened | `EP-01` |
| ExternalAuth & OIDC Transport/PEM Safety (`FEAT-013`) | BROKEN (`SEC-003`, `BUG-003`) | Must | `production-ready` -> Hardened | `EP-01`, `EP-03` |
| Multi-Org RBAC, `dbauthz` & Rego-SQL (`FEAT-015`) | PARTIAL (`SEC-005`..`SEC-007`, `BUG-023`) | Must | `production-ready` -> Hardened | `EP-01`, `EP-03` |
| Agent dRPC & Subagent/Firewall Ownership (`FEAT-007`, `FEAT-008`, `FEAT-021`) | PARTIAL (`SEC-009`, `BUG-008`) | Must | `beta` -> `production-ready` | `EP-03`, `EP-05` |
| Enterprise `wsproxy`, `/entitlements` & Audit N+1 (`FEAT-010`, `FEAT-016`, `FEAT-029`) | PARTIAL (`SEC-010`, `SEC-017`, `PERF-001`) | Must | `production-ready` -> Hardened | `EP-04` |
| Workspace Lifecycle `InTx`, SQL & Migration Safety (`FEAT-005`) | PARTIAL (`BUG-007`, `BUG-011`, `SEC-018`) | Must | `production-ready` -> Hardened | `EP-04` |
| Coder Agents (`chatd`), Git Diff OAuth, Hooks & Plan Mode (`FEAT-017`, `FEAT-022`, `FEAT-023`) | PARTIAL (`SEC-001`, `SEC-008`, `SEC-011`..`SEC-013`, `BUG-009`, `BUG-010`) | Must | `beta` -> `production-ready` | `EP-01`, `EP-03`, `EP-05` |
| AI Gateway Delegated Auth, Spend & Telemetry (`FEAT-018`, `FEAT-020`) | PARTIAL (`SEC-004`, `BUG-005`, `BUG-013`, `PERF-004`) | Must | `beta` -> `production-ready` | `EP-01`, `EP-05` |
| OAuth 2.1 DCR Error Compliance (`FEAT-014`) | PARTIAL (`DRF-005`) | Should | `production-ready` -> Compliant | `EP-05` |
| Web UI Security: XSS, Redirects, Embed & Secret State (`FEAT-011`, `FEAT-017`, `FEAT-026`) | PARTIAL (`SEC-014`, `SEC-015`, `SEC-019`, `SEC-020`) | Must | `beta` -> `production-ready` | `EP-06` |
| Web UI Workflows, A11y & FE1-FE10 Quality (`FEAT-003`, `FEAT-005`, `FEAT-015`) | PARTIAL (`BUG-016`..`BUG-022`, `A11Y-001`..`A11Y-006`) | Should | `production-ready` -> Hardened | `EP-02`, `EP-07` |
| CLI Security, OpenAPI Codegen & Docs Alignment (`FEAT-003`, `FEAT-025`) | PARTIAL (`SEC-016`, `DRF-014`..`DRF-025`) | Should | `production-ready` -> Aligned | `EP-08` |
| Stateless AI Gateway Reverse Proxy (`FEAT-019`) | MISSING / STUB | Won't (this pack) | Deferred (`Q-006`) | Proposed Additions |

## 8. User Journeys (Including Failure and Recovery Paths)

### J-01: Developer Workspace Launch, Schedule Edit & Batch Lifecycle
```mermaid
flowchart LR
    A["Select Template & Dynamic Params"] --> B{"WS Init / Param Validation"}
    B -->|"Valid"| C["POST /workspacebuilds (start)"]
    B -->|"Socket Error / Invalid"| B1["Surface ErrorAlert + Preserve Form Inputs (FE5)"]
    B1 --> A
    C --> D{"Terraform Provisioning"}
    D -->|"Succeeded"| E["Agent Ready -> SSH / App / Terminal"]
    D -->|"Failed Build"| D1["Stop 1s Timings Poll -> Retry / Debug Preserving Transition & Params"]
    D1 --> C
    E --> F["Edit Fractional TTL / Weekend Schedule or Batch Delete"]
    F --> G["3-Stage Delete Confirm Resets Cleanly on Every Open"]
```

### J-02: Developer & Shared Reader AI Coding Turn in Coder Agents (`chatd`)
```mermaid
flowchart LR
    A["Prompt Sent in /agents"] --> B{"Lifecycle Hook (pre_tool_use / prompt)"}
    B -->|"Allow + Valid JSON Override"| C["Worker Acquires Chat & Streams via AI Gateway"]
    B -->|"Unreachable / Malformed Override"| B1["Fail Closed -> Reject Tool/Turn Safely"]
    C --> D{"Git Sync & Diff Inspection"}
    D -->|"Chat Owner + Matching Origin Host"| E["Fetch Diff Using Owner's Host-Matched OAuth Token"]
    D -->|"Origin Miss or Non-Owner Reader"| D1["Deny Cross-Provider Fallback & Protect Owner Token"]
    C --> F{"Transient 429 / Silence Timeout"}
    F -->|"Retry < 25"| C
    F -->|"Exhausted"| F1["Sanitize Provider Error -> Persist ChatError"]
```

### J-03: Platform Engineer Template Browser Edit & Missing Variable Recovery
```mermaid
flowchart LR
    A["Open /templates/:org/:name/versions/:v/edit"] --> B{"Missing Required Variables?"}
    B -->|"Yes (Direct Load or Upload)"| C["Prompt MissingTemplateVariablesDialog"]
    C --> D["Submit Using Uploaded Hash OR Existing job.file_id + Preserve provisionerTags"]
    B -->|"No"| E["Preview Build"]
    D --> E
    E -->|"Succeeded"| F["Publish Active Version & Invalidate Scoped Cache Keys"]
    E -->|"Build Error"| E1["Render Build Logs + ErrorAlert"]
```

### J-04: Security Admin AI Governance, Budget Enforcement & Audit Review
```mermaid
flowchart LR
    A["Configure AI Provider + Group Monthly Budget"] --> B["Developer / Agent Sends Inference Request"]
    B --> C{"Gateway Auth & Period Spend Check"}
    C -->|"Valid Key + Scope + Spend < Limit"| D["Proxy Request & Record Bounded Period Spend"]
    C -->|"Unverified KeyId on External Serve OR Over Budget"| C1["Reject 401/429 & Emit Scoped Threshold Notification"]
    D --> E["Admin Exports Streaming CSV Spend & Batched Audit Logs"]
```

## 9. Requirements Summary

Full EARS functional requirements (`FR-001`..`FR-030`) and measurable non-functional requirements (`NFR-001`..`NFR-012`, including the AI Agent evaluation suite `NFR-012`) are specified in [requirements.md](requirements.md) and traced end-to-end in [traceability.md](../05-plan/traceability.md).

## 10. Data, Integrations, and Privacy

- **Primary Persistence:** PostgreSQL 13+ (`84` SQLC `.sql` query files + `README.md`, `1,276` migration `.sql` files across `638` sequential pairs up to `000638`). Sensitive credentials (`user_links`, `external_auth_links`, `crypto_keys`, `user_secrets`, `workspace_secrets`, `gitsshkeys`, `chat_mcp_servers`, `ai_providers`, `ai_provider_keys`, `user_ai_provider_keys`, `mcp_server_configs`, `mcp_server_user_tokens`) are encrypted at rest with AES-256-GCM via `enterprise/dbcrypt` [E: enterprise/coderd/coderd.go:L120-L144 · New] [E: enterprise/dbcrypt/cipher.go:L14-L66 · aes256GCM] [E: enterprise/dbcrypt/dbcrypt.go:L37-L1270 · dbCrypt].
- **Privacy & Secret Controls:** `--ai-gateway-disable-content-recording=true` drops prompts, tool inputs, and thoughts before DB persistence while maintaining token/spend governance [E: docs/ai-coder/ai-gateway/setup.md:L188-L229 · Disable content recording]. All `db2sdk` converters mask provider keys and omit secret payloads (`SEC-001`, `SEC-012`, `SEC-016`, and `SEC-020` close remaining leak vectors).

## 11. Release, Rollout, Migrations, and Rollback

- **Phase Milestones:** `PH-0` (Harness + Critical P0 Security/Crashes) -> `PH-1` (RBAC, Tenant Isolation & Migration `000639`) -> `PH-2` (`chatd` & AI Gateway Reliability) -> `PH-3` (Frontend Security, A11y & FE1-FE10) -> `PH-4` (CLI, OpenAPI Codegen & Docs Alignment).
- **Backwards Compatibility & Rollback:** Database migration `000639` (`T-0018`) is strictly additive/view-narrowing inside `pgTxnDriver` with a verified non-widening `.down.sql` (`ADR-0007`). Wire-protocol updates preserve existing REST/dRPC fields, allowing single-PR `git revert` per task across active `2.38`/`2.39` branches.

## 12. Risks, Assumptions, and Open Questions

- **Risks (`RISK-001`..`RISK-010`):** [../05-plan/risk-register.md](../05-plan/risk-register.md)
- **Assumptions (`ASM-001`..`ASM-010`):** [../05-plan/assumptions.md](../05-plan/assumptions.md)
- **Open Questions (`Q-001`..`Q-006`):** [../05-plan/open-questions.md](../05-plan/open-questions.md)

## 13. Proposed Additions (Excluded from Active Backlog Pending Owner Sign-Off)

1. **PA-01: Implement `ExperimentAIGatewayReverseProxy` Stateless Backend (`FEAT-019`, `Q-006`):** Currently an HTTP 501 placeholder (`coderd/aibridged/aibridged.go:L270-L274`); requires upstream streaming/header-stripping spec before implementation.
2. **PA-02: Full Organization-Scoped Migration of `ai_providers` & `ai_model_prices` (`Q-002`, `ADR-0006`):** Requires multi-org schema migration and UI routing decision from product owners; active plan codifies explicit deployment-scoped governance boundaries first (`T-0009`).
3. **PA-03: Agent Firewall Kernel `nsjail` PID Namespace & UDP Egress Enforcement:** Extend Linux namespace isolation beyond current TCP/HTTP domain rules once kernel compatibility targets are finalized.
4. **PA-04: GitHub Actions Top-Level `permissions: {}` Sweep Across All 19 Non-Compliant Workflows (`Q-004`):** Ready to execute once CEO approves touching `.github/workflows/*.yaml` under the 10x private-repo Actions billing guardrail.

## 14. Appendices

- **Domain Glossary:** [glossary.md](glossary.md)
- **End-to-End Traceability Matrix:** [../05-plan/traceability.md](../05-plan/traceability.md)
