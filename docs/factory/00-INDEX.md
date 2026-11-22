# Coder Factory-Ready Planning Pack Index
Title: Master Index and D3 Executive Report for Coder Planning Pack | Pack version: 1 | Generated: 2026-11-22T03:42:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [02-product/PRD.md](02-product/PRD.md), [05-plan/master-build-plan.md](05-plan/master-build-plan.md), [05-plan/backlog.yaml](05-plan/backlog.yaml), [06-factory/orchestration-guide.md](06-factory/orchestration-guide.md), [07-verification/validation-report.txt](07-verification/validation-report.txt)

## 1. Executive Summary & Product Overview (D3)

Coder v2 (`github.com/coder/coder/v2` at `9839406ff7c97859434761d2a356d7b07183502d`) is a self-hosted Cloud Development Environment (CDE) and AI coding governance platform shipped as a single Go binary with an embedded React 19 web dashboard. It provisions developer workspaces across Kubernetes, cloud VMs, and containers via Terraform (`provisionerd`), connects IDEs, SSH, and web apps over peer-to-peer WireGuard/DERP tunnels (`tailnet` and regional `wsproxy`), and runs a native AI coding agent (`coderd/x/chatd`) and AI Gateway (`aibridged`) inside the control plane so workspaces hold zero upstream LLM credentials. **Overall Maturity Rating:** **`production-ready`** across core CDE, networking, identity/OAuth2, RBAC, and enterprise governance subsystems; **`beta`** across rapidly evolving AI coding (`chatd`), AI Gateway, and Agent Firewall surfaces (`alpha`/`prototype` for experimental ACP subagents and the unimplemented `ExperimentAIGatewayReverseProxy` stub). This Planning Pack equips a fleet of up to `4` concurrent zero-context coding agents to close every verified Critical/High security, crash, race, accessibility, and documentation defect and graduate the AI subsystems to `production-ready`.

## 2. Repository Coverage Ledger Summary (100% Verified)

Every tracked file at commit `9839406ff7c97859434761d2a356d7b07183502d` (`0` untracked non-ignored files) is recorded in [01-analysis/coverage-ledger.csv](01-analysis/coverage-ledger.csv) across **80 module dossiers** in [`01-analysis/modules/`](01-analysis/modules/) with **`0` `PENDING` rows**:

| Read Policy | File Count | Total Lines | Lines Read (`FULL`) | Terminal Status | Reason for Non-`FULL` Policy (`STRICT_EVERY_LINE = false`) |
|---|---:|---:|---:|---|---|
| `FULL` | `9,074` | `1,864,032` | `1,864,032` (`100%`) | `VERIFIED` | Every human-authored source, test, SQL, script, config, and Markdown file read end-to-end. |
| `STRUCTURED` | `93` | `264,779` | Parsed & Provenance-Checked | `VERIFIED` | Lockfiles (`go.sum`, `pnpm-lock.yaml`), generated outputs (`queries.sql.go`, `swagger.json`, `typesGenerated.ts`, `.pb.go` whose human sources were `FULL`-read), vendored code, and data fixtures `> 500` lines. |
| `CATALOG` | `4,091` | `0` (Binary) | Cataloged (`size` + `refs`) | `VERIFIED` | Binary PNG/WebP/WOFF2/archive/Ed25519 key assets cataloged with byte size and reference verification. |
| **Total** | **`13,258`** | **`2,128,811`** | **`1,864,032 / 1,864,032`** | **`13,258 VERIFIED`** | **`0` files skipped or unverified.** |

## 3. Top 10 Findings by Severity and Notable Drift

Full registers: [01-analysis/findings-register.md](01-analysis/findings-register.md) (`72` findings) and [01-analysis/drift-report.md](01-analysis/drift-report.md) (`28` drift items).

| Rank | ID (`Severity`) | Summary & Source Citation | Remediating Task |
|---:|---|---|---|
| 1 | `SEC-001` (**Critical**) | `resolveChatGitAccessToken` falls back to iterating all `ExternalAuthConfigs` when origin host lookup misses (leaking unrelated Git OAuth tokens to foreign hosts), and `getChatDiffContents` lets shared readers trigger `AsSystemRestricted` fetches of `chat.OwnerID`'s token [E: coderd/exp_chats.go:L4962-L5035 · API.resolveChatGitAccessToken]. | `T-0002` (`SP-01`) |
| 2 | `SEC-002` (**Critical**) | `envName` in Terraform `safeenv.go` calls `strings.SplitN(env, "=", 1)` (never splits), rendering `CODER_DONT_PASS` host secret-leak filtering 100% dead code [E: provisioner/terraform/safeenv.go:L25-L40 · envName]. | `T-0003` (`SP-01`) |
| 3 | `SEC-003` (**Critical**) | `exchangeWithClientSecret.Exchange` mutates global `http.DefaultClient.Transport` in place, causing a process-wide race and leaking `Authorization: Bearer <ClientSecret>` onto unrelated HTTP calls [E: coderd/externalauth/externalauth.go:L1657-L1671 · exchangeWithClientSecret.Exchange]. | `T-0003` (`SP-01`) |
| 4 | `SEC-004` (**Critical**) | `aibridgedserver.IsAuthorized` skips secret hash validation whenever `in.KeyId != ""` on network-reachable `/api/v2/ai-gateway/serve`, omits key `Scope`/`LifetimeSeconds`, and exposes arbitrary `user_id` MCP tokens [E: coderd/aibridgedserver/aibridgedserver.go:L792-L872 · Server.IsAuthorized]. | `T-0005` (`SP-02`) |
| 5 | `BUG-001` (**Critical**) | `coderd/templateversions.go` checks `if err != nil \|\| len(jobs) == 0` then dereferences `err.Error()` (nil panic on empty slice), and writes HTTP 500 inside `InTx` before falling through to write 200 OK [E: coderd/templateversions.go:L65-L70,L939-L944 · API.templateVersion]. | `T-0007` (`SP-03`) |
| 6 | `BUG-002` (**Critical**) | `cachecompress.Compressor.serveRef` serves uncompressed fallback on cache-file open failure without `return`, falling through on nil `cacheFile` (`os.ErrInvalid`), mutating `Content-Encoding` headers, and calling duplicate `WriteHeader(200)` [E: coderd/cachecompress/compress.go:L222-L253 · Compressor.serveRef]. | `T-0007` (`SP-03`) |
| 7 | `SEC-005` & `SEC-006` (**High**) | `regosql` interpolates unescaped strings/UUIDs and ignores `e.Negated`; `subjectCryptoKeyReader` grants wildcard `*` CRUD; `\|\|` instead of `&&` masks all OPA `topdown.Error` failures as `context.Canceled` [E: coderd/database/dbauthz/dbauthz.go:L78-L93,L348-L365 · subjectCryptoKeyReader]. | `T-0004` (`SP-01`) |
| 8 | `SEC-007` (**High**) | Seven `*Authorized*` methods on `dbauthz.querier` pass caller-supplied `PreparedAuthorized` directly to `q.db` without checking `ActorFromContext` [E: coderd/database/dbauthz/dbauthz.go:L10050-L10098 · querier.ListAuthorizedAIBridgeSessions]. | `T-0011` (`SP-04`) |
| 9 | `SEC-008` & `SEC-009` (**High**) | Workspace agent endpoints (`gitsync.MarkStale`, `ScriptsAPI.ScriptCompleted`, `SubAgentAPI.DeleteSubAgent`, `BoundaryLogsAPI`) omit calling-agent/workspace ownership checks [E: coderd/agentapi/scripts.go:L14-L89 · ScriptsAPI.ScriptCompleted]. | `T-0012`, `T-0013` (`SP-04`) |
| 10 | `SEC-014` & `SEC-015` (**High**) | Unvalidated `redirect_url` on `LoginOAuthDevicePage`, wildcard `postMessage(..., "*")` + unchecked `event.origin` on `AgentEmbedPage`, and `javascript:` XSS sinks on agent-reported `ChatDiffStatus.url` and `app_status.uri` [E: site/src/pages/WorkspacesPage/WorkspacesTable.tsx:L839-L847 · WorkspaceAppStatusLinks]. | `T-0026`, `T-0028` (`SP-08`/`09`) |

**Notable Documentation vs Code Drift:**
- `DRF-001` (`CLM-012`): `AGENTS.md` mandates `organization_id` on every new resource, while `ai_providers`, `ai_model_prices`, and `aigateway_keys` are intentionally deployment-wide (`ADR-0006` / `T-0009`).
- `DRF-009`..`DRF-012`: `coderd/x/chatd/ARCHITECTURE.md` prose lags behind shipped immutable memories/`consolidate_memory`, ACP subagents, and 9s heartbeat query load (`Q-003`).
- `DRF-014` & `DRF-015`: `/api/v2/entitlements` declares `@Security CoderSessionToken` while mounted unauthenticated (`SEC-017` / `T-0016`), and `/keys/tokens` Swagger schema mismatches `[]APIKeyWithOwner` (`T-0029`).
- `DRF-019`: `docs/ai-coder/agent-firewall/index.md` falsely claims `domain=github.com` allows all subdomains, directly contradicting `rules-engine.md` exact-match enforcement (`T-0030`).

## 4. Human Decisions Needed & Adopted Defaults (`Q-001`..`Q-006`)

Full register: [05-plan/open-questions.md](05-plan/open-questions.md) and [05-plan/assumptions.md](05-plan/assumptions.md).

1. **`Q-001` (`PRODUCT_GOALS` Confirmation):** Confirm focus on platform security/reliability hardening and graduating `chatd` + AI Gateway + Agent Firewall to `production-ready` (**Recommended Default `ASM-001`:** Adopted; net-new `PA-01`..`PA-04` parked in `PRD.md` §13; confirmed at `T-0009` `A1` gate).
2. **`Q-002` (One-Way-Door Tenancy & Migration `000639` Sign-Off):** Ratify `ADR-0006` 3-tier tenancy allowlist test and `ADR-0007` forward corrective migration `000639` (**Recommended Default `ASM-002`/`ASM-003`:** Adopted via `T-0009` `A1` in `SP-02` before `SP-04+`).
3. **`Q-003` (Human Maintainer Update for `chatd/ARCHITECTURE.md`):** Assign human `chatd` owner to reconcile `ARCHITECTURE.md` prose at `PH-2` exit (**Recommended Default `ASM-005`:** Agents never edit `chatd/ARCHITECTURE.md` prose per `AGENTS.md` guardrail).
4. **`Q-004` (GitHub Actions Workflow `permissions: {}` Budget Gate):** Approve or defer `PA-04` workflow edits under the 10x private-repo billing guardrail (**Recommended Default `ASM-006`:** `.github/workflows/*` untouched in `T-0001`..`T-0030`).
5. **`Q-005` (v2.37 Deprecation Copy Alignment):** Confirm retention wording for legacy `coder_aibridged_*` metrics and `CODER_SCIM_USE_LEGACY` (**Recommended Default:** Documented as deprecated-but-retained through `v2.39` in `T-0030`).
6. **`Q-006` (`ExperimentAIGatewayReverseProxy` HTTP 501 Stub):** Keep isolated behind unlisted experiment flag until `PA-01` is scheduled (**Recommended Default:** Keep gated).

## 5. Plan at a Glance & First Sprint to Dispatch (`SP-01`)

- **Scale:** **5 Phases** (`PH-0`..`PH-4`) · **8 Epics** (`EP-01`..`EP-08`) · **18 User Stories** (`US-001`..`US-018`) · **10 Sprints** (`SP-01`..`SP-10`) · **30 Atomic Tasks** (`T-0001`..`T-0030`, all sized `XS`/`S`/`M`).
- **Critical-Path Length:** **8 sequential sprint hops** (`T-0001` -> `T-0009` -> `T-0010` -> `T-0011` -> `T-0018` -> `T-0021` -> `T-0028` -> `T-0029`).
- **Maximum Parallelism:** **`4` concurrent lanes** (`PARALLEL_AGENTS = 4`), with **100% disjoint `Owns` file sets** in every sprint.

### Immediate First Sprint to Dispatch: `SP-01` (`PH-0`)
Dispatch all 4 lanes simultaneously using Prompt 1 & Prompt 2 in [06-factory/dispatch-prompts.md](06-factory/dispatch-prompts.md):
- **Lane A (`T-0001`, `XS`, `A2`):** Adopt factory constitution and verified command matrix in root `AGENTS.md` (`Owns`: `AGENTS.md`).
- **Lane B (`T-0002`, `S`, `A2`, Exemplar):** Isolate chat Git OAuth token lookup by origin host and chat owner (`Owns`: `coderd/exp_chats.go`, `coderd/exp_chats_test.go`).
- **Lane C (`T-0003`, `S`, `A2`):** Fix Terraform `SafeEnviron` canary split and isolate `externalauth` HTTP transport (`Owns`: `provisioner/terraform/safeenv*`, `coderd/externalauth/externalauth*`).
- **Lane D (`T-0004`, `S`, `A2`, Exemplar):** Harden `subjectCryptoKeyReader`, OPA cancel-error handling, and `regosql` AST safety (`Owns`: `coderd/rbac/**`, `coderd/database/dbauthz/dbauthz*`).

## 6. Known Limitations

1. **Sandbox Execution Boundaries:** In Phase A6 ([01-analysis/build-and-run-report.md](01-analysis/build-and-run-report.md)), Go toolchain (`go1.26.10`), slim CLI compilation (`go build -tags slim ./cmd/coder`), `go vet`, and core package unit tests were executed and passed in an isolated detached worktree. Full PostgreSQL-backed `make test`, `site/` `pnpm install` + Vitest + Playwright e2e, and `make gen` were deferred during read-only analysis to avoid large network downloads and multi-hour local runs, and are explicitly marked `[UNVERIFIED]` in `06-factory/AGENTS.md` for `PH-0` worker execution.
2. **Guardrail-Protected Files:** `coderd/x/chatd/ARCHITECTURE.md` prose (`Q-003`) and `.github/workflows/*.yaml` (`Q-004`) are intentionally excluded from autonomous edits to honor repository and operator guardrails.
3. **Coordinator Verification Tags:** Every `P0`/`Critical` and `High` security/crash finding was spot-checked directly against source (`VERIFIED`); two route-middleware confirmation items (`SEC-022`) carry explicit `NEEDS_CONFIRMATION` tags in [01-analysis/findings-register.md](01-analysis/findings-register.md) so `T-0015` pins them with integration tests.

## 7. Complete Pack Contents & Navigation

- **`01-analysis/` (Verified Current State):** [repo-census.md](01-analysis/repo-census.md) · [coverage-ledger.csv](01-analysis/coverage-ledger.csv) · [intent-inventory.md](01-analysis/intent-inventory.md) · [claims-register.md](01-analysis/claims-register.md) · [prior-plan-reconciliation.md](01-analysis/prior-plan-reconciliation.md) · [`modules/`](01-analysis/modules/) (80 dossiers) · [cross-cutting.md](01-analysis/cross-cutting.md) · [git-history.md](01-analysis/git-history.md) · [build-and-run-report.md](01-analysis/build-and-run-report.md) · [test-assessment.md](01-analysis/test-assessment.md) · [feature-inventory.md](01-analysis/feature-inventory.md) · [drift-report.md](01-analysis/drift-report.md) · [findings-register.md](01-analysis/findings-register.md) · [architecture-current.md](01-analysis/architecture-current.md)
- **`02-product/` (Target Product Definition):** [PRD.md](02-product/PRD.md) · [requirements.md](02-product/requirements.md) · [user-stories.md](02-product/user-stories.md) · [ux-spec.md](02-product/ux-spec.md) · [glossary.md](02-product/glossary.md)
- **`03-architecture/` (Target Design, Contracts & ADRs):** [architecture-target.md](03-architecture/architecture-target.md) · [data-model.md](03-architecture/data-model.md) · [`contracts/`](03-architecture/contracts/) (`openapi-remediation-patch.yaml`, `drpc-security-invariants.proto`, `chat-hook-and-stream-events.schema.json`) · [threat-model.md](03-architecture/threat-model.md) · [`adr/`](03-architecture/adr/) (`ADR-0001`..`ADR-0008`)
- **`04-engineering/` (Standards & Playbooks):** [constitution.md](04-engineering/constitution.md) · [conventions.md](04-engineering/conventions.md) · [repo-structure.md](04-engineering/repo-structure.md) · [testing-strategy.md](04-engineering/testing-strategy.md) · [ci-cd-and-environments.md](04-engineering/ci-cd-and-environments.md) · [definition-of-ready-and-done.md](04-engineering/definition-of-ready-and-done.md)
- **`05-plan/` (Executable Backlog & 30 Task Specs):** [master-build-plan.md](05-plan/master-build-plan.md) · [backlog.yaml](05-plan/backlog.yaml) · [`tasks/T-0001.md..T-0030.md`](05-plan/tasks/) · [traceability.md](05-plan/traceability.md) · [risk-register.md](05-plan/risk-register.md) · [open-questions.md](05-plan/open-questions.md) · [assumptions.md](05-plan/assumptions.md) · [inbox.md](05-plan/inbox.md)
- **`06-factory/` (Dark-Factory Harness):** [AGENTS.md](06-factory/AGENTS.md) · [orchestration-guide.md](06-factory/orchestration-guide.md) · [handoff-protocol.md](06-factory/handoff-protocol.md) · [dispatch-prompts.md](06-factory/dispatch-prompts.md)
- **`07-verification/` (Automated Validator & Independent Audits):** [validation-report.txt](07-verification/validation-report.txt) (`VALIDATION_OK (0 errors)` across `13,258` files, `80` modules, `7,072` structural `file:Lx-Ly` citations, `30` tasks, `0` S5/secret hits) · [claim-audit.md](07-verification/claim-audit.md) (**`98.21%` `PASS`**, `658 / 670` Round 6 stratified sample >= `98.00%` bar; `4,062` cumulative citations audited across 6 rounds and all 12 Round 6 residual notes patched) · [executability-audit.md](07-verification/executability-audit.md) (**`5 / 5` `PASS`, `0` questions** across `T-0001`, `T-0004`, `T-0015`, `T-0023`, `T-0024`)

## 8. Superseded / Reconciled Prior Artifacts & Pack Changelog

- **Prior Artifacts Reconciled (Left Unmodified on Disk per Read-Only Rule):** `.github/CODEOWNERS` (historical deleted artifact), `docs/ai-coder/agents/tasks-to-chats-migration.md`, `docs/ai-coder/ai-gateway/rebranding-migration.md`, `docs/ai-coder/ai-gateway/cost-controls.md`, and inline `TODO` plans in `coderd/x/chatd/ARCHITECTURE.md` (tracked in [01-analysis/prior-plan-reconciliation.md](01-analysis/prior-plan-reconciliation.md)).
- **Changelog:**
  - **`pack_version: 1` (`2026-11-22`):** Initial full-repository analysis (`13,258 / 13,258` files verified at `9839406ff7c97859434761d2a356d7b07183502d`) and 30-task Dark-Factory Planning Pack.
