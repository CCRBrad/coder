# Testing and Verification Strategy
Title: Multi-Layer Testing Pyramid, Characterization Rules, and Quality Gates | Pack version: 1 | Generated: 2026-11-22T02:43:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../01-analysis/test-assessment.md](../01-analysis/test-assessment.md), [conventions.md](conventions.md), [definition-of-ready-and-done.md](definition-of-ready-and-done.md)

## 1. Test Pyramid and Layer Responsibilities

| Layer | Tooling & Command | What Is Tested Here | Baseline Cost |
|---|---|---|---|
| **1. Pure Go Unit & Policy** | `go test -race -count=1 ./pkg/...` + `quartz.NewMock(t)` + `gomock` | Pure parsers (`SafeEnviron`, `parsePortRange`, `msToHours`), OPA Rego + `regosql` AST compilation, `db2sdk` converters, `httpapi` writers. | `< 10 ms/test` |
| **2. Go DB & RBAC Store** | `dbtestutil.NewDB(t)` + `dbfake` + `dbgen` + `dbauthz.New` | SQLC predicates, `000639` paired migrations (`pgTxnDriver`), `MethodTestSuite` + `NoActorErrorTest` RBAC checks, `chatstate` transitions. | `~50 ms/test` [E: coderd/database/dbtestutil/db.go:L92 · NewDB] |
| **3. Go Control-Plane & dRPC** | `coderdtest.New(t, opts)` + `coderdenttest.NewWithAPI` | End-to-end HTTP handlers, OAuth2 DCR/PKCE, agent dRPC (`ScriptsAPI`, `SubAgentAPI`), AI Gateway `/serve`, `wsproxy`, `chatd` turn loops. | `~150 ms/test` [E: coderd/coderdtest/coderdtest.go:L214 · New] |
| **4. Frontend Behavioral Unit** | `pnpm --dir site test` (`Vitest 4.1` + RTL + `userEvent` + MSW) | User interactions, API request payloads, React Query cache invalidation, URL/origin blocking (`SafeExternalLink`), keyboard focus (`FE1`). | `< 50 ms/test` |
| **5. Frontend Visual Regression** | `pnpm --dir site storybook:build` + Pixel CI | Pure DOM/CSS visual states across viewports and themes (`play` functions stage state with zero `expect(...)` assertions). | CI Pixel job |
| **6. Browser End-to-End (E2E)** | `pnpm --dir site playwright:test` (`site/e2e/*.spec.ts`) | Critical multi-page journeys against a live local `coderd` + Postgres binary. | `~5-15 s/spec` |

## 2. Coverage Floor and Test-Integrity Rules

- **Aggregate Floor:** Repository test-to-source line ratio is `1.26x`; no package or module touched by a task may drop in line/branch coverage, and every task changing runtime behavior must add at least one positive test and one negative/failure/security test.
- **Anti-Vacuity Rule:** Every assertion must be proven capable of failing before the production fix is applied (for example `require.NotContains(t, haystack, needle)` in `TestAPIKey_OK` and `return new HttpResponse(...)` in MSW handlers).
- **Goroutine & Clock Rule:** Zero `time.Sleep` calls (`quartz.NewMock(t)` only) and zero `require.*` / `t.FailNow` calls inside `httptest.Server` handler goroutines (`DEBT-002`).

## 3. Characterization Tests Before Refactoring (`PH-0` Gate)

Per C6.5 and D1.1, **no `refactor` task may execute until an upstream characterization-test task (`type: test`) covering the same subsystem is `done`**:
1. **`T-0006` (Go Backend & `chatd` Characterization):** Repairs vacuous/goroutine-unsafe assertions in `coderd` and `coderd/x/chatd` and pins current `autobuild`, `audit`, and `chatd` turn/summary behavior. Required upstream of `T-0017`, `T-0019`, `T-0020`, and `T-0023`.
2. **`T-0008` (Frontend `FE1` Characterization & Exemplar):** Repairs broken MSW/WebSocket tests (`TemplateFilesPage.test.tsx`, `WorkspaceBuildPage.test.tsx`) and extracts baseline Vitest behavioral suites for `SecretsPageView` and `WorkspacesPage`. Required upstream of `T-0026`, `T-0027`, and `T-0028`.
3. **`T-0010` (`dbauthz`, `regosql` & SQL Query Characterization):** Pins `NoActorErrorTest` across all 18 `*Authorized*` store methods and characterizes `workspaces.sql`, `workspacebuilds.sql`, `users.sql`, and `dbpurge` batch semantics. Required upstream of `T-0011`, `T-0018`, and `T-0024`.

## 4. Contract Tests and E2E Journey Mapping

- **Contract Tests:**
  - **OpenAPI / TypeScript Parity (`T-0029`):** `make gen` + `TestChat_AllFieldsPopulated` reflection checks verify 1:1 agreement between Go `codersdk` structs, `coderd/apidoc/swagger.json`, and `site/src/api/typesGenerated.ts`.
  - **SQLC / Audit / Tenancy Parity (`T-0009`, `T-0018`):** `TestSchemaTenancyScoping` (`ADR-0006`) + `enterprise/audit/table_test.go` verify every DB table and column honors tenancy and audit classification contracts.
  - **dRPC & Hook Schema Parity (`T-0005`, `T-0013`, `T-0014`):** Integration tests verify `03-architecture/contracts/drpc-security-invariants.proto` and `chat-hook-and-stream-events.schema.json`.
- **Playwright E2E Journey Coverage (`site/e2e/`):**
  - **J-01 (Workspace Launch, Schedule & Batch Lifecycle):** Covered by `site/e2e/tests/workspaces/` + Vitest `WorkspacesPage.test.tsx` (`T-0008`, `T-0028`).
  - **J-02 (Coder Agents `chatd` Turn & Diff Security):** Covered by `site/e2e/tests/agents/` + `coderd/exp_chats_test.go` (`T-0002`, `T-0027`).
  - **J-03 (Template Version Editor & Missing Variables):** Covered by `site/e2e/tests/templates/` + `TemplateVersionEditorPage.test.tsx` (`T-0028`).
  - **J-04 (AI Governance Budgets & Audit):** Covered by `enterprise/coderd/aibridge_test.go` + `AISettingsPage` Vitest suites (`T-0021`).

## 5. Test Data, Performance, Accessibility, and Security Scans

- **Test Fixtures:** Use `dbfake.New(t, db)` for high-level workspace/template graphs, `dbgen.*` for single-table rows, `.txtar` transcripts in `aibridge/fixtures/` for streaming LLM protocols, and `Mock*` entities in `site/src/testHelpers/entities.ts` (`FE9`).
- **Performance, A11y & Security Verification:**
  - **SQL Query & Heap Assertions:** `NFR-001` (`<= 8` queries per 100-row audit fetch) and `NFR-003` (`< 32 MiB` heap delta on 100k-row spend CSV stream).
  - **Accessibility (`WCAG 2.2 AA`):** `@storybook/addon-a11y` + Vitest keyboard/role assertions (`NFR-006`).
  - **Security & Leak Scans:** `go test -race` + `goleak` + `gitleaks dir --redact=100` + `./scripts/check_architecture.sh`.
