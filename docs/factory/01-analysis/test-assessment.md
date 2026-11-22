# Test Assessment (A7)
Title: Repository Test Suite Assessment | Pack version: 1 | Generated: 2026-11-22T02:15:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [repo-census.md](repo-census.md), [build-and-run-report.md](build-and-run-report.md), [findings-register.md](findings-register.md), [../04-engineering/testing-strategy.md](../04-engineering/testing-strategy.md)

## 1. Executive Summary

Across all 80 modules at commit `9839406ff7c97859434761d2a356d7b07183502d`, `coder/coder` contains **2,335 test files** totaling **842,387 lines** against **3,034 human-authored source files** totaling **667,855 lines**, yielding an exceptional **1.26x test-to-source line ratio** [E: .claude/docs/TESTING.md:L1-L294 · Testing Patterns and Best Practices]. Core backend subsystems exceed 1.7x (`enterprise-coderd` at `2.81x`, `coderd-x` at `2.07x`, `coderd-core` at `1.83x`, `coderd-database` at `1.73x`).

Despite high aggregate volume, line-by-line inspection across all 80 modules uncovered five systemic quality gaps that autonomous build agents must account for in `PH-0` (Stabilize and Harness):
1. **Vacuous, inverted, or unreached assertions** that pass unconditionally even if the guarded security or correctness invariant regresses (for example `TestAPIKey_OK` reversing `require.NotContains` arguments [E: coderd/apikey_test.go:L707-L711 · TestAPIKey_OK], `TestProposeChatTitle_DebugRun` comparing `int64` `message.ID` to `uuid.Nil` [E: coderd/x/chatd/chatd_test.go:L8941-L8950 · TestProposeChatTitle_DebugRun], and `TemplateFilesPage.test.tsx` instantiating `new HttpResponse` without `return` [E: site/src/pages/TemplatePage/TemplateFilesPage/TemplateFilesPage.test.tsx:L18-L25 · TemplateFilesPage]).
2. **`dbauthz` bypass in `chatd` and `NoActorErrorTest` blind spots**: Almost all `coderd/x/chatd/chatd_test.go` tests use raw `dbtestutil.NewDB(t)` without `dbauthz` wrapping [E: coderd/x/chatd/chatd_test.go:L11276-L11280 · TestMCPServerToolInvocation], and `MethodTestSuite` skips `NoActorErrorTest` on 16 newer SQL-filtered methods [E: coderd/database/dbauthz/setup_test.go:L246-L256 · MethodTestSuite.SubtestWithDB].
3. **Goroutine-unsafe test assertions and `time.Sleep` timing debt**: Multiple `chatd` tests call `require.*` (`t.FailNow`) inside `httptest.Server` handler goroutines [E: coderd/x/chatd/chatd_test.go:L4588-L4596 · anthropicCompactionResponse], and legacy tests still rely on `time.Sleep` rather than `quartz.NewMock(t)` [E: coderd/database/querier_test.go:L3037 · TestQueuePosition].
4. **Frontend `FE1` / `FE10` split drift**: Dozens of `site/src/pages/` surfaces place behavioral `expect(...)` assertions inside Storybook `play` functions without companion Vitest `.test.tsx` files, or set `pixel.exclude: true` when `play` functions break (leaving components like `SecretsPageView` with zero CI behavioral or visual coverage) [E: site/src/pages/UserSettingsPage/SecretsPage/SecretsPageView.stories.tsx:L26-L27 · meta].
5. **Seven source-bearing modules lack dedicated test files**, and high-churn files (`coderd/exp_chats.go`, `coderd/x/chatd/chat_mutations.go`, `site/src/pages/WorkspacesPage/WorkspacesPage.tsx`) have critical untested branches that must receive characterization tests before refactoring.

## 2. Test Pyramid, Frameworks, and Fixture Architecture

| Layer | Framework & Tooling | Primary Locations | Fixture / Execution Characteristics |
|---|---|---|---|
| Go Unit & White-box | `testing`, `stretchr/testify`, `go.uber.org/mock/gomock`, `coder/quartz` | `*_test.go` (black-box), `*_internal_test.go` (white-box) | Fast (<10ms/test); deterministic virtual clocks via `quartz.NewMock(t)` [E: .claude/docs/TESTING.md:L26-L85 · Timing Issues] |
| Go DB Integration | `dbtestutil.NewDB(t)`, `dbfake`, `dbgen`, `pgtest` | `coderd/database/**`, `coderd/x/chatd/**` | Clones migrated PostgreSQL template DB (~50ms baseline per test) [E: coderd/database/dbtestutil/db.go:L92 · NewDB] |
| Go Full Control-Plane | `coderdtest.New(t, opts)`, `coderdenttest.NewWithAPI` | `coderd/*_test.go`, `enterprise/coderd/*_test.go`, `cli/*_test.go` | Clones PostgreSQL DB + starts in-process NATS/HTTP/DERP (~150ms baseline) [E: coderd/coderdtest/coderdtest.go:L214 · New] |
| Go Goroutine Leak Check | `go.uber.org/goleak` | Selected packages (`chatdebug`, `tailnet`, `agent`) | Enforced via `TestMain` where opted in [E: coderd/x/chatd/chatdebug/main_test.go:L11-L13 · TestMain] |
| Go Scale & Load Harness | Custom `scaletest` runners | `scaletest/**` (`109` files), `enterprise/scaletest/**` | Exercises workspace builds, agent connections, and traffic load |
| Frontend Behavioral Unit | Vitest, React Testing Library, `@testing-library/user-event`, MSW | `site/src/**/*.test.{ts,tsx}` | Asserts callbacks, network mutations, and state transitions per `FE1` [E: .claude/docs/FRONTEND_PATTERNS.md:L17-L50 · FE1] |
| Frontend Visual Regression | Storybook 8 + Pixel CI | `site/src/**/*.stories.tsx` | Captures DOM/CSS screenshots in CI; `play` functions stage UI states [E: site/AGENTS.md:L25-L39 · Testing] |
| Browser End-to-End (E2E) | Playwright | `site/e2e/**/*.spec.ts` (`51` files, `5,913` lines) | Full browser journeys against running `coderd` + Postgres |

## 3. Coverage Distribution Across Modules

Top 20 code-bearing modules by source line volume and all 7 zero-test source modules:

| Module | Source Files | Source Lines | Test Files | Test Lines | Test/Source Ratio | Assessment |
|---|---:|---:|---:|---:|---:|---|
| `site-pages` | 832 | 141,348 | 540 | 152,877 | 1.08x | Heavy Storybook presence; several route pages lack `.test.tsx` |
| `coderd-core` | 246 | 83,334 | 246 | 152,154 | 1.83x | Strong HTTP integration coverage; gaps on error/edge branches |
| `coderd-x` | 172 | 59,106 | 238 | 122,082 | 2.07x | Deep state-machine tests; raw DB store bypasses `dbauthz` |
| `cli` | 154 | 40,413 | 130 | 41,485 | 1.03x | Good PTY/CLI tests; flag-default regressions on `templateedit` |
| `codersdk` | 113 | 39,839 | 65 | 19,401 | 0.49x | Thin DTO layer; client retry/transport paths covered |
| `agent` | 147 | 35,466 | 112 | 48,549 | 1.37x | Strong SSH/PTY/script suites; shutdown race gaps |
| `scripts` | 173 | 27,593 | 34 | 8,736 | 0.32x | Go/Python release and check scripts sparsely unit-tested |
| `aibridge` | 143 | 26,130 | 63 | 24,795 | 0.95x | Rich `.txtar` streaming fixtures across Anthropic/OpenAI/Bedrock |
| `site-modules` | 177 | 24,526 | 107 | 16,125 | 0.66x | Shared domain widgets; moderate Vitest coverage |
| `coderd-database` | 46 | 24,086 | 38 | 41,765 | 1.73x | Exhaustive migration + `MethodTestSuite`; SQL edge gaps |
| `enterprise-coderd` | 63 | 19,578 | 91 | 54,982 | 2.81x | Highest ratio; multi-org, IdP sync, license, AI Gateway covered |
| `site-components` | 140 | 18,250 | 114 | 14,010 | 0.77x | Design-system primitives; heavy story coverage |
| `site-api` | 44 | 13,073 | 14 | 8,441 | 0.65x | Query factories and generated client wrappers |
| `tailnet` | 29 | 9,974 | 18 | 8,004 | 0.80x | PGCoord, DERP, WireGuard tunnel tests |
| `coderd-rbac` | 31 | 6,873 | 17 | 7,145 | 1.04x | Strong full-vs-partial parity; `e.Negated` & SQL escape gaps |
| `coderd-workspaceapps` | 13 | 6,303 | 8 | 3,522 | 0.56x | Subdomain/path app proxy & cookie auth tests |
| `coderd-httpmw` | 44 | 5,755 | 34 | 8,576 | 1.49x | Middleware unit tests across API key, OAuth2, CSP, rate limit |
| `enterprise-cli` | 26 | 5,169 | 33 | 9,344 | 1.81x | Group, license, wsproxy, and AI Gateway CLI tests |
| `provisionerd` | 10 | 2,647 | 2 | 1,446 | 0.55x | Runner lifecycle covered; error recovery sparse |
| `pty` | 14 | 1,488 | 4 | 419 | 0.28x | OS-specific PTY allocation; low ratio |
| `coderd-audit` | 5 | 1,131 | 2 | 113 | 0.10x | AGPL audit facade; real diff logic tested in `enterprise-audit` |
| `root` | 6 | 957 | 0 | 0 | 0.00x | Top-level Go/Nix/build glue; zero dedicated test files |
| `site-static` | 1 | 431 | 0 | 0 | 0.00x | Static embed helpers; zero dedicated test files |
| `cmd` | 2 | 430 | 0 | 0 | 0.00x | `cmd/coder` binary entrypoint; tested indirectly via `cli` |
| `site-storybook` | 3 | 225 | 0 | 0 | 0.00x | `.storybook` harness configuration |
| `.devcontainer` | 3 | 125 | 0 | 0 | 0.00x | Devcontainer setup scripts |
| `.vscode` | 1 | 45 | 0 | 0 | 0.00x | Editor script |
| `coderd-appearance` | 1 | 42 | 0 | 0 | 0.00x | Default appearance struct; tested via `enterprise-coderd` |

Dedicated test-only modules add `scaletest` (`109` files, `17,788` lines), `site-e2e` (`51` files, `5,913` lines), and `testutil` (`53` files, `4,025` lines).

## 4. Skipped, Vacuous, Broken, and Flaky-Pattern Tests

### 4.1 Verified Vacuous or Broken Tests (Pass Even When Code Is Broken)
- **Inverted secret-leak check (`coderd-core`):** `TestAPIKey_OK` calls `require.NotContains(t, res.Key, string(raw))` with arguments reversed, checking whether a 33-byte API key contains a multi-kilobyte JSON audit log instead of checking that the audit log omits `res.Key` [E: coderd/apikey_test.go:L707-L711 · TestAPIKey_OK].
- **Type-mismatched `NotEqual` check (`coderd-x`):** `TestProposeChatTitle_DebugRun` asserts `require.NotEqual(t, uuid.Nil, message.ID)` where `message.ID` is `int64` and `uuid.Nil` is `uuid.UUID`, which is vacuously `true` in Go even when `message.ID == 0` [E: coderd/x/chatd/chatd_test.go:L8941-L8950 · TestProposeChatTitle_DebugRun].
- **Unreturned MSW `HttpResponse` (`site-pages`):** `TemplateFilesPage.test.tsx` constructs `new HttpResponse(null, { status: 404 })` without `return`, so the mock handler returns `undefined` and never exercises the 404 branch [E: site/src/pages/TemplatePage/TemplateFilesPage/TemplateFilesPage.test.tsx:L18-L25 · TemplateFilesPage].
- **Assertions trapped in un-fired WebSocket callback (`site-pages`):** `WorkspaceBuildPage.test.tsx` places `expect(...)` inside `client.onmessage` without sending a message to trigger it [E: site/src/pages/WorkspaceBuildPage/WorkspaceBuildPage.test.tsx:L60-L70 · WorkspaceBuildPage].
- **Unchecked `expectState` and valid-case errors (`coderd-core`):** `TestValidateAggregationLabels` never asserts `require.NoError` on valid cases [E: coderd/agentmetrics/labels_test.go:L49-L53 · TestValidateAggregationLabels]; `TestMemoryResourceMonitor` and `TestVolumeResourceMonitor` define `expectState` on every table case but never assert the persisted DB state [E: coderd/agentapi/resources_monitoring_test.go:L208-L328 · TestMemoryResourceMonitor].
- **Unchecked `gen.Errors()` in Rego-to-SQL tests (`coderd-rbac`):** `requireConvert` checks `err` instead of `gen.Errors()`, and `TestMembership` asserts `tc.ExpectedErrors == 0` (the fixture constant!) instead of `len(gen.Errors()) == 0` [E: coderd/rbac/regosql/compile_test.go:L457-L465 · requireConvert] [E: coderd/rbac/regosql/sqltypes/member_test.go:L100-L106 · TestMembership].
- **Cross-org collision masking disabled-provider test (`coderd-x`):** `TestResolveFallbackModelConfigID/CreateChatProviderDisabledRejected` passes a fresh `OrganizationID: uuid.New()`, failing on org mismatch before testing the disabled provider check [E: coderd/x/chatd/chatd_internal_test.go:L4112-L4131 · TestResolveFallbackModelConfigID].
- **Empty retention config in `TestDBPurgeAuthorization` (`coderd-database`):** Passes zeroed `DeploymentValues{}`, skipping 7 of the purger's `DeleteOld*` queries so their `AsDBPurge` RBAC permissions are never exercised [E: coderd/database/dbpurge/dbpurge_internal_test.go:L19-L45 · TestDBPurgeAuthorization].

### 4.2 Skipped, Excluded, and Timing-Fragile Tests
- **Skipped backend suites:** Multi-replica chat streaming relay (`TestChatStreamRelay`) in `enterprise/coderd/exp_chats_test.go`, `TestEditMessageCancelsToolCallsOnAgent` (`PLAT-717`), and `TestTemplateMetrics` carry active `t.Skip` calls pending flake/race stabilization [E: enterprise/coderd/exp_chats_test.go:L70-L80 · TestChatStreamRelay] [E: coderd/x/chatd/chatd_test.go:L13048-L13050 · TestEditMessageCancelsToolCallsOnAgent] [E: coderd/templates_test.go:L2249-L2255 · TestTemplateMetrics].
- **Excluded visual/story suites (`FE1`):** `SecretsPageView.stories.tsx` (`1,090` lines) disables Pixel screenshots (`pixel.exclude: true`) because its `play` interactions fail and has no `.test.tsx` file [E: site/src/pages/UserSettingsPage/SecretsPage/SecretsPageView.stories.tsx:L26-L27 · meta].
- **Non-deterministic story fixtures (`FE10`):** `WorkspacesPageView.stories.tsx` uses `Math.random()` and `dayjs()` at module load [E: site/src/pages/WorkspacesPage/WorkspacesPageView.stories.tsx:L68-L154 · mockTemplates], risking Pixel visual flake.
- **`require.*` in HTTP handler goroutines:** At least 9 tests in `coderd/x/chatd/chatd_test.go` invoke `require.*` inside `httptest.Server` handlers, risking test-runner hangs on failure [E: coderd/x/chatd/chatd_test.go:L4588-L4596 · anthropicCompactionResponse].
- **Residual `time.Sleep` calls:** Violating `.claude/docs/TESTING.md`, `time.Sleep` remains in `coderd/database/querier_test.go`, `coderd/x/chatd/chatstate/concurrency_test.go`, `coderd/templates_test.go`, and `coderd/userauth_test.go` [E: .claude/docs/TESTING.md:L26-L33 · Timing Issues].

## 5. Untested Critical Paths and Mandatory PH-0 Characterization Gaps

Before any `refactor` or architectural remediation task executes in `PH-1+`, `PH-0` (`Stabilize & Harness`) must land characterization and reproduction tests for these untested critical paths:
1. **Chat Git Diff OAuth Token Resolution & Reader Access (`coderd/exp_chats.go`):** Zero tests verify cross-provider token isolation when origin lookup misses in `resolveChatGitAccessToken`, or shared-reader vs owner token access on `getChatDiffContents` [E: coderd/exp_chats.go:L4376-L4408 · API.getChatDiffContents] [E: coderd/exp_chats.go:L4962-L5035 · API.resolveChatGitAccessToken].
2. **Terraform Secret-Canary Env Filtering (`provisioner/terraform/safeenv.go`):** No test passes a `CODER_DONT_PASS=secret` environment variable to verify it is stripped (because `strings.SplitN(env, "=", 1)` never splits) [E: provisioner/terraform/safeenv.go:L25-L40 · envName].
3. **ExternalAuth Custom HTTP Transport Isolation (`coderd/externalauth/externalauth.go`):** No test asserts that calling `exchangeWithClientSecret.Exchange` with a custom round-tripper leaves `http.DefaultClient.Transport` unmodified for other providers [E: coderd/externalauth/externalauth.go:L1657-L1671 · exchangeWithClientSecret.Exchange].
4. **`dbauthz` Actor Enforcement on `*Authorized*` & `subjectCryptoKeyReader` (`coderd/database/dbauthz/dbauthz.go`):** Missing negative RBAC tests for the 7 pass-through `*Authorized*` store methods, `NoActorErrorTest` on the 16 SQL-filtered list queries, and write-denial assertions on `AsKeyReader` [E: coderd/database/dbauthz/dbauthz.go:L348-L365 · subjectCryptoKeyReader] [E: coderd/database/dbauthz/dbauthz.go:L10050-L10098 · querier.ListAuthorizedAIBridgeSessions].
5. **`chatd` Server Mutation Unit Suite & RBAC-Wrapped Integration (`coderd/x/chatd/`):** `chat_mutations.go` (`1,057` lines, 13 methods) only unit-tests `updateChat` [E: coderd/x/chatd/chat_mutations_internal_test.go:L18-L101 · TestUpdateChat]; `SubmitToolResults` cross-org `ModelConfigID` rejection and `storeSubagentReportSummary` non-chatd caller context lack tests [E: coderd/x/chatd/chat_mutations.go:L798-L807 · Server.SubmitToolResults] [E: coderd/x/chatd/chatd.go:L2628-L2649 · Server.storeSubagentReportSummary].
6. **Agent dRPC Ownership & Concurrency (`coderd/agentapi/`):** Missing cross-workspace negative test for `ScriptsAPI.ScriptCompleted`, same-owner cross-agent `SubAgentAPI.DeleteSubAgent`, and `-race` test for concurrent `GetResourcesMonitoringConfiguration` + `PushResourcesMonitoringUsage` [E: coderd/agentapi/scripts.go:L14-L89 · ScriptsAPI.ScriptCompleted] [E: coderd/agentapi/resources_monitoring.go:L67-L110 · ResourcesMonitoringAPI.GetResourcesMonitoringConfiguration].
7. **Frontend URL Sanitization & High-Traffic Route Vitest Suites (`site/src/pages/`):** Missing Vitest behavioral and malicious-URI (`javascript:`, `data:`) regression tests for `LoginOAuthDevicePage`, `AgentEmbedPage`, `ChatTopBar`/`GitPanel`/`PRMenuLinks`, `AppStatuses`, `WorkspacesTable` (`WorkspaceAppStatusLinks`), `SecretsPageView`, and `WorkspacesPage` [E: site/src/pages/WorkspacesPage/WorkspacesTable.tsx:L839-L847 · WorkspaceAppStatusLinks].
