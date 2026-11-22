# Master Build Plan
Title: Phased Autonomous Factory Execution Plan (5 Phases, 8 Epics, 10 Sprints, 30 Tasks) | Pack version: 1 | Generated: 2026-11-22T03:16:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [backlog.yaml](backlog.yaml), [traceability.md](traceability.md), [risk-register.md](risk-register.md), [open-questions.md](open-questions.md), [../06-factory/orchestration-guide.md](../06-factory/orchestration-guide.md)

## 1. Hierarchy, Autonomy Levels, and Sizing Rules

This plan sits on two orthogonal axes (`PARALLEL_AGENTS = 4`):
- **What gets built:** `Epic (EP-##)` -> `Story (US-###)` -> `Task (T-####)`.
- **When it gets built:** `Phase (PH-#)` -> `Sprint (SP-##)` -> `Lane (A..D)`.

### Autonomy Levels
- **`A3` (Full Autonomous):** Execute, verify, and merge at sprint gate once automated checks and independent verifier pass.
- **`A2` (Exemplar / Security-Sensitive):** Execute autonomously, plus mandatory independent security/pattern review at sprint gate before downstream `follows` tasks start.
- **`A1` (Human Sign-Off Gate):** One-way-door contract/tenancy/migration decisions (`T-0009` resolving `Q-001` & `Q-002`); requires human confirmation at gate (or proceeds on documented `ASM-001`..`ASM-003` in `MODE = autonomous`).
- **`A0` (Human-Only):** Reserved for prose edits inside `coderd/x/chatd/ARCHITECTURE.md` (`Q-003`) and GitHub Actions billing changes (`Q-004`).

### Task Sizing
Every task fits a single zero-context agent session, one git worktree, and one PR:
- **`XS`:** `1-3` files touched, `< 100` non-test diff lines.
- **`S`:** `2-6` files touched, `100-250` non-test diff lines.
- **`M`:** `4-15` files touched, `200-400` non-test diff lines (`<= 15` required-reading files; nothing larger than `M`).

## 2. Phases Overview (`PH-0` to `PH-4`)

| Phase | Goal | Entry Criteria | Exit Criteria | Human Gate | Epics |
|---|---|---|---|---|---|
| `PH-0` | **Stabilize & Harness:** Adopt root `AGENTS.md` constitution, close all Critical security/crash defects, fix vacuous/sleep tests, build characterization suites, and ratify tenancy/migration contracts. | Pinned baseline `9839406ff7` verified. | `SP-01`..`SP-03` green; `0` Critical `SEC`/`BUG` open; `T-0006`, `T-0008`, `T-0010` characterization suites passing; `go list -deps ./cmd/coder` free of `testing`. | Confirm `Q-001` (`ASM-001`) & `Q-002` (`ADR-0006`/`ADR-0007`) via `T-0009` (`A1`). | `EP-01`, `EP-02` |
| `PH-1` | **Multi-Tenant Authorization, Agent Boundary & Data Integrity:** Complete `dbauthz`/`regosql` enforcement, agent/proxy caller-ID checks, hook/plan-mode fail-closed guards, `autobuild` `InTx` purity, batched audit queries, and migration `000602`. | `PH-0` complete (`T-0001`..`T-0010` `done`). | `SP-04`..`SP-05` green; `18/18` `*Authorized*` actor checks enforced; migration `000602` up/down verified; audit N+1 `<= 8` queries/page. | Review migration `000602` (`T-0018`) before `PH-2`. | `EP-03`, `EP-04` |
| `PH-2` | **`chatd`, AI Gateway & Runtime Reliability:** Eliminate `chatd` races/deadlocks, debounce 9s heartbeats, bound AI spend/telemetry, stream CSV exports, fix shutdown/port-range hangs, and unify OAuth2 DCR errors. | `PH-1` complete (`T-0011`..`T-0018` `done`). | `SP-06`..`SP-07` green; `go test -race ./coderd/x/chatd/... ./aibridge/...` passes (`NFR-012` `>= 98%` / `100%` security). | Assign human owner for `chatd/ARCHITECTURE.md` prose sync (`Q-003`). | `EP-05` |
| `PH-3` | **Frontend Security, Accessibility & FE1-FE10 Compliance:** Ship `SafeExternalLink` & embed/redirect/secret protections, fix `AgentsPage`/`UsersPage`/`Templates`/`Workspaces` bugs, enforce org-scoped query keys, stop 1s idle polls, and pass WCAG 2.2 AA. | `PH-0` (`T-0008`) & `PH-2` complete. | `SP-08`..`SP-09` green; `pnpm --dir site run lint` + `pnpm --dir site test` exit `0`; `0` `blocking`/`should-fix` findings in `frontend-deep-review`. | Visual Pixel snapshot sign-off on updated UI stories. | `EP-06`, `EP-07` |
| `PH-4` | **CLI Hardening, OpenAPI Codegen & Documentation Alignment:** Fix CLI `--private`/`--parameter`/`0600`/RDS/GPG defects, regenerate OpenAPI/TypeScript schemas (`make gen`), and eliminate published documentation contradictions. | `PH-1`..`PH-3` handler/UI changes merged. | `SP-10` green; `make gen` produces `0` uncommitted diffs; `pnpm run lint-docs` & `make gen/docs-manifest` exit `0`. | Final release-candidate & `Q-005` docs deprecation sign-off. | `EP-08` |

## 3. Epic Catalog (`EP-01` to `EP-08`)

| Epic | Title | Phase | Goal | Success Measure | Stories | Task Count | Risk |
|---|---|---|---|---|---|---|---|
| `EP-01` | Harness, Critical Security & Crash Containment | `PH-0` | Eliminate all P0 credential leaks, gateway impersonation, Rego/SQL bypasses, and HTTP handler panics. | `SEC-001`..`SEC-006`, `BUG-001`, `BUG-002`, `BUG-005`, `BUG-006` closed (`0` P0s). | `US-001`..`US-006` | `6` (`T-0001`..`0005`, `T-0007`) | High |
| `EP-02` | Oracle Integrity, Characterization Suites & Tenancy Contracts | `PH-0` | Repair vacuous/goroutine-unsafe tests, establish Go/DB/Vitest characterization suites, and codify `ADR-0006`/`ADR-0007`. | `14` vacuous/unsafe test defects fixed; `TestSchemaTenancyScoping` active. | `US-001`, `US-005` | `4` (`T-0006`, `T-0008`..`0010`) | Medium |
| `EP-03` | RBAC, `dbauthz`, Agent dRPC & Identity Hardening | `PH-1` | Enforce complete actor/ownership/origin checks across `dbauthz`, `gitsync`, `agentapi`, `chatd` hooks/plan, and cloud identity. | `18/18` `*Authorized*` actor checks; `0` cross-agent/cross-org bypasses. | `US-005`, `US-007`..`US-009` | `5` (`T-0011`..`0015`) | High |
| `EP-04` | Enterprise Proxy Isolation, Lifecycle `InTx` & Migration `000602` | `PH-1` | Harden `/entitlements` & `wsproxy`, make `autobuild` retry-safe, batch audit N+1s, and land migration `000602` + SQLC fixes. | `/entitlements` returns `401` unauthed; `000602` up/down green; audit `<= 8` queries/page. | `US-010`, `US-011` | `3` (`T-0016`..`0018`) | High |
| `EP-05` | `chatd`, AI Gateway, Shutdown & OAuth2 Reliability | `PH-2` | Remove races/deadlocks/loops in `chatd`, AI Gateway, `cli/portforward`, and `agent`, debounce heartbeats, stream CSVs, and unify DCR errors. | `go test -race` green across `chatd`, `aibridge`, `agent`, `oauth2provider`. | `US-012`, `US-013` | `6` (`T-0019`..`0024`) | Medium |
| `EP-06` | Frontend XSS, Redirect, Embed & Secret-State Hardening | `PH-3` | Block `javascript:`/`data:` URIs, open redirects, untrusted iframe origins, Mermaid/favicon leaks, and cleartext secret exposures. | `6/6` URI/redirect sinks gated by `SafeExternalLink`/`sanitizeRedirect`; Firefox secrets masked. | `US-014` | `1` (`T-0026`) | High |
| `EP-07` | Frontend Workflows, Accessibility (WCAG 2.2 AA) & FE1-FE10 | `PH-3` | Fix `AgentsPage`/`UsersPage`/`Templates`/`Workspaces` logic bugs, org-scope query keys, stop 1s polls, and resolve `A11Y-001`..`006`. | `0` cross-org cache collisions, `0` idle 1s polls, `0` WCAG 2.2 AA defects on touched views. | `US-015`, `US-016` | `2` (`T-0027`, `T-0028`) | Medium |
| `EP-08` | CLI Security, OpenAPI/TS Codegen & Documentation Alignment | `PH-4` | Harden CLI/RDS/GPG handling, synchronize `swagger.json` + `typesGenerated.ts`, and resolve published doc contradictions. | `make gen` diff empty; `pnpm run lint-docs` exits `0`; MCP files `0600`. | `US-017`, `US-018` | `3` (`T-0025`, `T-0029`, `T-0030`) | Low |

## 4. Sprint Schedule and Conflict-Free Parallel Lanes (`SP-01` to `SP-10`)

Maximum parallelism is capped at **`PARALLEL_AGENTS = 4`**. Within every sprint, `Owns` file sets across Lanes A, B, C, and D are **100% disjoint**.

| Sprint | Phase | Goal | Lane A | Lane B | Lane C | Lane D | Integration Exit Gate |
|---|---|---|---|---|---|---|---|
| `SP-01` | `PH-0` | Root harness + Critical P0 security & exemplars (`T-0002`, `T-0004`) | `T-0001` (XS, `A2`) | `T-0002` (S, `A2`, **exemplar**) | `T-0003` (S, `A2`) | `T-0004` (S, `A2`, **exemplar**) | `go test -race` on touched pkgs + independent `A2` exemplar review |
| `SP-02` | `PH-0` | AI Gateway P0 + Go/FE characterization suites (`T-0008` **exemplar**) + `A1` tenancy gate (`T-0009`) | `T-0005` (M, `A2`) | `T-0006` (M, `A3`) | `T-0008` (M, `A2`, **exemplar**) | `T-0009` (S, **`A1`**) | Prod binary free of `testing`; `A1` human sign-off on `Q-001`/`Q-002` |
| `SP-03` | `PH-0` | HTTP crash/double-write fixes + `dbauthz`/SQL characterization (`PH-0` complete) | `T-0007` (S, `A3`) | `T-0010` (S, `A3`) | - | - | Full `PH-0` harness & characterization gate green |
| `SP-04` | `PH-1` | Complete `dbauthz`/`regosql`, `gitsync`/`db2sdk`, `agentapi`, and `chatd` hook/plan security | `T-0011` (M, `A2`) | `T-0012` (S, `A3`) | `T-0013` (M, `A3`) | `T-0014` (M, `A2`) | `18/18` `NoActorErrorTest` + `-race` agent/hook security verification |
| `SP-05` | `PH-1` | Cloud identity/APIKey, Enterprise proxy/auth, Migration `000602` (**exemplar**), & `autobuild`/audit refactor | `T-0015` (S, `A3`) | `T-0016` (M, `A2`) | `T-0018` (M, `A2`, **exemplar**) | `T-0017` (M, `A3`) | `000602` up/down `pgTxnDriver` green + `make gen` clean (`PH-1` exit) |
| `SP-06` | `PH-2` | `chatd` core race/deadlock fixes, AI Gateway spend/CSV/`zstd`, shutdown/port-range, & OAuth2 DCR | `T-0019` (M, `A3`) | `T-0021` (M, `A3`) | `T-0022` (M, `A3`) | `T-0024` (S, `A3`) | `-race` + `goleak` + streaming CSV heap `< 32 MiB` verified |
| `SP-07` | `PH-2` | `chatd` 60s heartbeat debounce/ACP caps + AI Gateway pool/SMTP race fixes (`PH-2` complete) | `T-0020` (S, `A3`) | `T-0023` (S, `A3`) | - | - | Offline `NFR-012` AI eval suite (`100%` security, `>= 98%` turn loop) |
| `SP-08` | `PH-3` | Frontend `SafeExternalLink`/redirect/embed/secret gate + `AgentsPage`/`UsersPage`/`Roles` fixes | `T-0026` (M, `A2`) | `T-0027` (M, `A3`) | - | - | `pnpm --dir site run lint` + `pnpm --dir site test` + compiler check |
| `SP-09` | `PH-3` | Templates & Workspaces schedule/editor/batch/query-key/polling/WCAG remediation (`PH-3` complete) | `T-0028` (M, `A3`) | - | - | - | `frontend-deep-review` `0` `blocking`/`should-fix` (`PH-3` exit) |
| `SP-10` | `PH-4` | CLI/RDS/GPG security + unified OpenAPI/TS `make gen` + published docs truth alignment (`PH-4` complete) | `T-0025` (M, `A3`) | `T-0029` (S, `A2`) | `T-0030` (M, `A3`) | - | `make gen` clean diff + `pnpm run lint-docs` + `doc-check` (`PH-4` exit) |

## 5. Epic Dependency Graph, Critical Path, and Parallelism Profile

```mermaid
flowchart LR
    EP01["EP-01: Critical Security & Crashes (PH-0)"] --> EP03["EP-03: RBAC, Agent & Hook Security (PH-1)"]
    EP02["EP-02: Characterization & Contracts (PH-0)"] --> EP03
    EP01 --> EP04["EP-04: Enterprise, Lifecycle & Migration 000602 (PH-1)"]
    EP02 --> EP04
    EP03 --> EP05["EP-05: chatd, AI Gateway & OAuth2 Reliability (PH-2)"]
    EP04 --> EP05
    EP02 --> EP06["EP-06: Frontend XSS, Redirect & Secret Gate (PH-3)"]
    EP02 --> EP07["EP-07: Frontend Workflows, A11y & FE1-FE10 (PH-3)"]
    EP06 --> EP07
    EP04 --> EP08["EP-08: CLI, OpenAPI Codegen & Docs Alignment (PH-4)"]
    EP05 --> EP08
    EP07 --> EP08
```

- **Critical Path Length:** **8 sequential sprint hops** (`T-0001` [`SP-01`] -> `T-0009` [`SP-02`] -> `T-0010` [`SP-03`] -> `T-0011` [`SP-04`] -> `T-0018` [`SP-05`] -> `T-0021` [`SP-06`] -> `T-0026`/`T-0028` [`SP-08`->`SP-09`] -> `T-0029` [`SP-10`]).
- **Parallelism Profile by Sprint:** `SP-01`: `4` lanes | `SP-02`: `4` lanes | `SP-03`: `2` lanes | `SP-04`: `4` lanes | `SP-05`: `4` lanes | `SP-06`: `4` lanes | `SP-07`: `2` lanes | `SP-08`: `2` lanes | `SP-09`: `1` lane | `SP-10`: `3` lanes (Average `3.0` concurrent lanes, max `4`).

## 6. Hot-File Ownership Plan

| Hot File / Surface | Why It Is Hot | Sprint Owner Sequence (Zero Intra-Sprint Sharing) |
|---|---|---|
| `AGENTS.md` | Root instructions read by every worker | `SP-01`: `T-0001` -> `SP-02`: `T-0009` |
| `coderd/exp_chats.go` | 9,710-line chat HTTP router/handlers | `SP-01`: `T-0002` |
| `coderd/database/dbauthz/dbauthz.go` & `dbauthz_test.go` | 10,098-line RBAC store decorator | `SP-01`: `T-0004` -> `SP-03`: `T-0010` (tests) -> `SP-04`: `T-0011` |
| `coderd/x/chatd/chatd.go` & `chatd_test.go` | Core `chatd` server & 15k-line integration tests | `SP-02`: `T-0006` (tests) -> `SP-06`: `T-0019` -> `SP-07`: `T-0020` |
| `enterprise/coderd/coderd.go` | Enterprise router & entitlement hot-swap loop | `SP-05`: `T-0016` -> `SP-06`: `T-0022` |
| `coderd/database/{queries.sql.go,querier.go,models.go,dump.sql}` + `enterprise/audit/table.go` | SQLC codegen + schema snapshot + audit table | `SP-05`: `T-0018` (sole SQLC/migration owner) |
| `coderd/apidoc/{docs.go,swagger.json}`, `site/src/api/typesGenerated.ts`, `docs/reference/api/schemas.md` | Generated OpenAPI & TypeScript SDK artifacts | `SP-10`: `T-0029` (sole OpenAPI/TS integration owner) |
| `docs/manifest.json` | Generated docs navigation tree | `SP-10`: `T-0030` (sole docs owner) |

## 7. Human Checkpoints and Rollout / Rollback Plan

- **Human Checkpoints:**
  1. **`SP-02` (`T-0009`, `A1`) + `PH-0` Gate:** Confirm `PRODUCT_GOALS` (`Q-001`) and ratify `ADR-0006` tenancy allowlist + `ADR-0007` forward migration `000602` (`Q-002`).
  2. **`PH-1` Exit Gate:** Review migration `000602_security_hardening_guards.{up,down}.sql` (`T-0018`) before `PH-2`.
  3. **`PH-2` Exit Gate:** Route `coderd/x/chatd/ARCHITECTURE.md` prose updates to human `chatd` owner (`Q-003`).
  4. **`PH-3` Exit Gate:** Approve Pixel visual diffs on updated `site/` stories.
  5. **`PH-4` Exit Gate:** Confirm v2.37 deprecation copy (`Q-005`) and final release readiness.
- **Rollout & Rollback:** Every task lands as an atomic Conventional Commit PR (`One task, one PR`), enabling clean `git revert` without cascading conflict. Migration `000602` includes a tested non-widening `.down.sql` (`migrate down 1`), and `T-0005` preserves `aibridged.proto` wire compatibility across rolling HA upgrades.

## 8. Prior-Plan Reconciliation Landing Summary

Every carried-forward item from [../01-analysis/prior-plan-reconciliation.md](../01-analysis/prior-plan-reconciliation.md) lands in an explicit epic and task:
- `PPR-001`, `PPR-002`, `PPR-003`, `PPR-026` (Tasks->Chats curl fix, AI Gateway metric/Spend doc alignment, Vale demo cleanup) -> `EP-08` / `T-0030`
- `PPR-005`, `PPR-006` (`chatd` memory & stream `after_id` stabilization + human doc gate) -> `EP-05` / `T-0019` + `Q-003`
- `PPR-007`, `PPR-022` (`ChatID` org resolution `AIGOV-713` + `zstd` request body decompression `GH#32208`) -> `EP-05` / `T-0021`
- `PPR-008` (`AIGOV-590` enterprise audit on AI model prices) -> `EP-04` / `T-0016`
- `PPR-009`, `PPR-010` (`#16160` `dbauthz` job/log checks + `PrebuildsSystemUserID` SQL trigger) -> `EP-03` / `T-0011` & `EP-04` / `T-0018`
- `PPR-011`, `PPR-015`, `PPR-021` (FE1-FE10 compliance, `DEVEX-421` filter gates, `GH#32279` custom role `negate`) -> `EP-02` / `T-0008` & `EP-07` / `T-0027`, `T-0028`
- `PPR-014` (Agent Firewall session ownership & 30m unique telemetry) -> `EP-03` / `T-0013` & `EP-05` / `T-0021`
- `PPR-016` (Non-`github.com` `ChatDiffStatus` URL handling) -> `EP-03` / `T-0012`
- `PPR-017`, `PPR-023`, `PPR-024` (`GH#32525` `templates push`, `GH#32186` `--parameter`, `SafeEnviron` `CODER_DONT_PASS`) -> `EP-01` / `T-0003` & `EP-08` / `T-0025`
- `PPR-018`, `PPR-019`, `PPR-020` (`GH#32516`/`autobuild` transitions, `GH#32461` `agentscripts` hang, `GH#32452` OIDC size limit) -> `EP-03` / `T-0015`, `EP-04` / `T-0017`, `EP-05` / `T-0022`
- `PPR-027` (Stabilize skipped `PLAT-717` `TestEditMessageCancelsToolCallsOnAgent`) -> `EP-05` / `T-0019`
