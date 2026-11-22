# Intent Inventory

Title: Coder Intent Layer Inventory | Pack version: 1 | Generated: 2026-11-20T17:27:00Z | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [claims-register.md](claims-register.md), [prior-plan-reconciliation.md](prior-plan-reconciliation.md)

## 1. Inventory Scope and Summary

This inventory catalogs the 27 core intent artifacts inspected end-to-end across root contributor guides, agent contracts, `.claude/docs/` (13 files present), architecture specifications, architecture check scripts, and GitHub templates, plus the deleted `.github/CODEOWNERS` historical artifact [E: AGENTS.md:L14-L38 · Task-specific guidance].

Two top-level agent files (`CLAUDE.md` and `site/CLAUDE.md`) are symlinks to `AGENTS.md` and `site/AGENTS.md` respectively, so their git commit timestamps reflect symlink creation while their resolved content matches the latest `AGENTS.md` updates [E: AGENTS.md:L1-L96 · Coder Development Guidelines] [E: site/AGENTS.md:L1-L93 · Frontend Development Guidelines]. The canonical PR template path on disk is lowercase `.github/pull_request_template.md`, and `.github/CODEOWNERS` was deleted in PR #7830 (`1f8e817da7`) on 2023-06-03/04 [E: .github/pull_request_template.md:L1-L5 · AI_CONTRIBUTING].

## 2. Intent Artifacts Table

| Artifact Path | Lines | Type and Purpose | What It Governs | Last Modified | Author Handle(s) | Status |
|---|---|---|---|---|---|---|
| [README.md](../../../README.md) | 126 | Project overview, quickstart, capabilities, and integration links | Public product positioning, quickstart CLI flags, and documentation/community entry points [E: README.md:L36-L122 · Quickstart] | 2026-10-05 | Nick Vigilante | CURRENT |
| [AGENTS.md](../../../AGENTS.md) | 96 | Root agent development contract and doc index | Global coding workflow, git hooks, commit/branch naming, essential commands, and repository guardrails [E: AGENTS.md:L1-L96 · Coder Development Guidelines] | 2026-10-23 | Nick Vigilante | CURRENT |
| [CLAUDE.md](../../../CLAUDE.md) | 96 | Symlink to `AGENTS.md` for Claude Code harness discovery | Identical to `AGENTS.md`; symlink created 2025-12-10 [E: CLAUDE.md:L1-L96 · Coder Development Guidelines] | 2025-12-10 | Dean Sheather | CURRENT |
| [CONTRIBUTING.md](../../../CONTRIBUTING.md) | 426 | Contributor setup, workflow, PR, release, and backport guide | Nix/DevContainer/mise setup, `develop.sh`, PR sizing (<1000 lines), releases, Conventional Commits, and backport channels [E: CONTRIBUTING.md:L17-L426 · Contributing] | 2026-09-30 | Garrett Delfosse | CURRENT |
| [SECURITY.md](../../../SECURITY.md) | 82 | Vulnerability disclosure and scope policy | Security reporting (`security@coder.com`), 90-day disclosure window, and in/out-of-scope boundaries [E: SECURITY.md:L19-L82 · Coder Security] | 2026-10-09 | Lisa Fiander | CURRENT |
| [site/AGENTS.md](../../../site/AGENTS.md) | 93 | Frontend agent contract and FE1 to FE10 summary | Frontend testing, TypeScript, Tailwind/shadcn styling, React Compiler dirs, accessibility, and completion skills [E: site/AGENTS.md:L1-L93 · Frontend Development Guidelines] | 2026-10-13 | Michael Suchacz | CURRENT |
| [site/CLAUDE.md](../../../site/CLAUDE.md) | 93 | Symlink to `site/AGENTS.md` for Claude Code frontend discovery | Identical to `site/AGENTS.md`; symlink created 2026-02-12 [E: site/CLAUDE.md:L1-L93 · Frontend Development Guidelines] | 2026-02-12 | ケイラ | CURRENT |
| [.claude/docs/AGENT_FAILURES.md](../../../.claude/docs/AGENT_FAILURES.md) | 164 | Repeatable agent failure catalog and prevention rules | Failure diagnosis and prevention for DB gen, audit table, Playwright artifacts, Go test artifacts, port collisions, `time.Sleep`, `InTx`, swagger, and metric waits [E: .claude/docs/AGENT_FAILURES.md:L1-L164 · Agent Failure Catalog] | 2026-10-28 | eric-hughes-coder | CURRENT |
| [.claude/docs/ARCHITECTURE.md](../../../.claude/docs/ARCHITECTURE.md) | 126 | High-level backend/frontend system architecture guide | Control plane, `provisionerd`, `tailnet`/DERP, `wsproxy`, workspace agents, `workspaceapps`, `dbauthz`, and OSS vs Enterprise split [E: .claude/docs/ARCHITECTURE.md:L1-L126 · Coder Architecture] | 2026-09-26 | Michael Suchacz | CURRENT |
| [.claude/docs/DATABASE.md](../../../.claude/docs/DATABASE.md) | 279 | PostgreSQL, SQLC, migrations, and audit table guide | Queries in `coderd/database/queries/*.sql`, paired up/down migrations, single-txn enum recreation, `InTx` safety, `sql.Null*`, and `enterprise/audit/table.go` [E: .claude/docs/DATABASE.md:L1-L279 · Database Development Patterns] | 2026-09-26 | Michael Suchacz | CURRENT |
| [.claude/docs/DEV_ISOLATION.md](../../../.claude/docs/DEV_ISOLATION.md) | 131 | Multi-worktree port isolation and cleanup guide | Default ports (3000/8080/3010/2114/9090/12345), FNV-64a `--port-offset`, `/healthz` readiness, `.coderv2` isolation, and cleanup steps [E: .claude/docs/DEV_ISOLATION.md:L1-L131 · Development Isolation Guide for Agents] | 2026-05-27 | Ethan | CURRENT |
| [.claude/docs/DOCS_STYLE_GUIDE.md](../../../.claude/docs/DOCS_STYLE_GUIDE.md) | 379 | Documentation structure, research, and publishing guide | Code verification checklist, section templates, `docs/manifest/` sidebar sources, `docs/redirects.json`, and prose/punctuation rules [E: .claude/docs/DOCS_STYLE_GUIDE.md:L1-L379 · Documentation Style Guide] | 2026-10-27 | Nick Vigilante | CURRENT |
| [.claude/docs/FRONTEND_PATTERNS.md](../../../.claude/docs/FRONTEND_PATTERNS.md) | 268 | Canonical FE1 through FE10 frontend rule contract | Vitest vs Storybook Pixel separation, strict TypeScript (`typesGenerated.ts`), reuse, comments, UI state matrix, a11y, React Query, effects, mocks, semantic queries [E: .claude/docs/FRONTEND_PATTERNS.md:L1-L268 · Frontend Patterns (FE rules)] | 2026-09-09 | Danielle Maywood | CURRENT |
| [.claude/docs/GO.md](../../../.claude/docs/GO.md) | 295 | Modern Go (1.18 to 1.26) idiom and LSP guide | Go LSP tools, 80-col comments, generics, iterators, `errors.Join`/`AsType`, `cdr.dev/slog/v3` instead of `log/slog`, and modern stdlib replacements [E: .claude/docs/GO.md:L1-L295 · Modern Go (1.18-1.26)] | 2026-09-26 | Michael Suchacz | CURRENT |
| [.claude/docs/OAUTH2.md](../../../.claude/docs/OAUTH2.md) | 152 | OAuth2 provider and RFC compliance guide | RFC 6749/7591/7592/8707 compliance, PKCE S256, `httpapi.WriteOAuth2Error`, `dbauthz.AsSystemRestricted`, and `./scripts/oauth2/` test suite [E: .claude/docs/OAUTH2.md:L1-L152 · OAuth2 Development Guide] | 2026-09-26 | Michael Suchacz | CURRENT |
| [.claude/docs/OBSERVABILITY.md](../../../.claude/docs/OBSERVABILITY.md) | 150 | Local observability and failure correlation guide | `develop.sh` logging (`sloghuman`), `coderd/httpmw/loggermw`, `coderd/tracing` (`X-Trace-ID`, `traceparent`), Prometheus metrics, and failure report checklist [E: .claude/docs/OBSERVABILITY.md:L1-L150 · Observability Guide for Agents] | 2026-06-11 | George K | CURRENT |
| [.claude/docs/PR_STYLE_GUIDE.md](../../../.claude/docs/PR_STYLE_GUIDE.md) | 215 | Pull request title and body formatting guide | Conventional Commits titles, soft-wrapped GitHub prose, draft-by-default (`gh pr create --draft`), and exclusion of test plans/benefits sections [E: .claude/docs/PR_STYLE_GUIDE.md:L1-L215 · Pull Request Description Style Guide] | 2026-09-26 | Michael Suchacz | CURRENT |
| [.claude/docs/TESTING.md](../../../.claude/docs/TESTING.md) | 294 | Go and frontend testing standards and cost guide | `t.Parallel()`, `quartz.NewMock(t)` vs `time.Sleep`, `require.Eventually` metric waits, fixture costs, `*_internal_test.go`, `scaletest`, and `deadcode` checks [E: .claude/docs/TESTING.md:L1-L294 · Testing Patterns and Best Practices] | 2026-10-28 | eric-hughes-coder | CURRENT |
| [.claude/docs/TROUBLESHOOTING.md](../../../.claude/docs/TROUBLESHOOTING.md) | 242 | Agent debugging and common error resolution guide | DB/audit errors, `package_test` errors, OAuth2/PKCE/RFC issues, LSP commands, and root-cause debugging sequence [E: .claude/docs/TROUBLESHOOTING.md:L1-L242 · Troubleshooting Guide] | 2026-09-26 | Michael Suchacz | CURRENT |
| [.claude/docs/WORKFLOWS.md](../../../.claude/docs/WORKFLOWS.md) | 298 | Development workflow, API guardrails, and LSP navigation | `develop.sh`, naming conventions, DB generation, Swagger/API design guardrails, git hooks (`core.hooksPath`), and LSP investigation order [E: .claude/docs/WORKFLOWS.md:L1-L298 · Development Workflows and Guidelines] | 2026-09-26 | Michael Suchacz | CURRENT |
| [coderd/x/chatd/ARCHITECTURE.md](../../../coderd/x/chatd/ARCHITECTURE.md) | 1756 | Detailed state machine, worker, and stream specification | Chatd 4 components, synthetic gateway keys, 19 execution states, Postgres version triggers, runner loops, episode buffers, concurrency limits, hooks, compaction, and stream relay [E: coderd/x/chatd/ARCHITECTURE.md:L1-L1756 · Overview of the architecture] | 2026-10-30 | Mathias Fredriksson | CONTRADICTED |
| [docs/ai-coder/agents/architecture.md](../../../docs/ai-coder/agents/architecture.md) | 306 | User-facing Coder Agents security and network architecture | Control-plane agent loop, Tailnet/DERP workspace tunnel, zero-AI workspace isolation, built-in tools, plan mode, and permission boundaries [E: docs/ai-coder/agents/architecture.md:L1-L306 · Architecture] | 2026-11-02 | Nick Vigilante | CURRENT |
| [docs/install/plan/architecture.md](../../../docs/install/plan/architecture.md) | 141 | Deployment topology and governance layer architecture | `coderd`, `provisionerd`, workspaces, agents, PostgreSQL 13+, embedded vs standalone AI Gateway, and Agent Firewall [E: docs/install/plan/architecture.md:L1-L141 · Architecture] | 2026-11-02 | Nick Vigilante | CURRENT |
| [scripts/check_architecture.sh](../../../scripts/check_architecture.sh) | 15 | Umbrella import-boundary enforcement script | Delegates architectural import checks to `check_enterprise_imports.sh` and `check_codersdk_imports.sh` [E: scripts/check_architecture.sh:L1-L15 · check_architecture.sh] | 2026-05-11 | Michael Suchacz | CURRENT |
| .github/CODEOWNERS | 0 (deleted) | Deleted GitHub code owners file | Removed in commit `1f8e817da7` (PR #7830); no longer governs PR review routing | 2023-06-03 | Muhammad Atif Ali | SUPERSEDED |
| [.github/pull_request_template.md](../../../.github/pull_request_template.md) | 5 | Pull request HTML comment reminder (lowercase filename) | Directs AI-authored PR contributors to `contributing/AI_CONTRIBUTING.md` [E: .github/pull_request_template.md:L1-L5 · pull_request_template.md] | 2026-09-24 | Nick Vigilante | CURRENT |
| [.github/ISSUE_TEMPLATE/1-bug.yaml](../../../.github/ISSUE_TEMPLATE/1-bug.yaml) | 78 | Structured GitHub bug report issue form | Requires existing-issue search, steps to reproduce, and optional behavior/logs/OS/Coder version fields [E: .github/ISSUE_TEMPLATE/1-bug.yaml:L1-L78 · Bug] | 2026-03-06 | Atif Ali | CURRENT |
| [.github/ISSUE_TEMPLATE/config.yml](../../../.github/ISSUE_TEMPLATE/config.yml) | 10 | GitHub issue chooser contact links | Redirects questions/feature requests to GitHub Discussions, docs, and Discord [E: .github/ISSUE_TEMPLATE/config.yml:L1-L10 · contact_links] | 2025-01-31 | M Atif Ali | CURRENT |

Note on `coderd/x/chatd/ARCHITECTURE.md` status (`CONTRADICTED`): The file itself embeds three active `TODO(f0ssel)` comments in lines 1173, 1187, and 1189 noting that its own prose on `read_memory` tool descriptions and mutable memory saves is contradicted by newer immutable-memory, `consolidate_memory`, and turn-start `<project-memory-index>` behavior, plus two `TODO (#29808)` notes on `after_id` first-sync behavior at lines 1389 and 1554 [E: coderd/x/chatd/ARCHITECTURE.md:L1173-L1189 · Project memory; E: coderd/x/chatd/ARCHITECTURE.md:L1554 · Message synchronization].

## 3. Codebase Keyword Sweep Summary

Summary counts across the repository using `rg -c --no-messages "\b<kw>\b"` at commit `9839406ff7c97859434761d2a356d7b07183502d`:

| Keyword | Total Matches | Interpretation |
|---|---|---|
| `TODO` | 464 | Active deferred work markers across code and architecture docs (including 5 TODOs inside `coderd/x/chatd/ARCHITECTURE.md`) |
| `FIXME` | 8 | Low count of urgent localized defects |
| `HACK` | 6 | Minimal explicit workaround markers |
| `XXX` | 8 | Minimal warning/attention markers |
| `ADR` | 0 | No formal `ADR` index pattern in repo; architectural decisions live in `ARCHITECTURE.md` files and `.claude/docs/` |
| `RFC` | 651 | High density driven by OAuth2/OIDC/HTTP protocol compliance references and comments [E: .claude/docs/OAUTH2.md:L7-L13 · Implementing Standard Protocols] |
| `roadmap` | 2 | Near-zero roadmap references inside source/docs |
| `deprecated` | 583 | Active deprecation markers across Go/TS APIs, flags, and docs |

## 4. GitHub Metadata and CI Run Analysis (Read-Only)

Data queried via `gh` CLI against `coder/coder` on 2026-11-20T17:26Z:

### 4.1 Open and Closed Issue Themes

- **Open issues (323 total, top 25 recently updated inspected):**
  - **Coder Agents, chatd, and AI Gateway:** Live agent watch features (#32542), AI Gateway error responses (#32208), Coder Agents UI display bugs (#32101), chatd PR review bugs (#32021).
  - **Authentication, RBAC, and Scoped Tokens:** GitHub Authentication failures (#32473), OIDC/OAuth provider bugs (#32452), custom role editor and event gaps (#32279, #32263), scoped token read/allow-list issues (#32192, #32059).
  - **Workspaces, Templates, Autostop, and CLI:** Template push errors (#32525), workspace update failures (#32516), agent shutdown hangs (#32461), autostop disable failures (#32455), subdomain app/port forwarding bugs (#32448, #32471), dotfiles/start/restart/devcontainer bugs (#32336, #32186, #32066), and CLI lifecycle flags (#32001 to #32005).
- **Closed issues (7,058 matching, top 15 recently updated inspected):**
  - **AI Bridge and chatd reliability:** Key failover transport (#31964), OpenAI web searches in chatd (#30528), Coder Agents execution bugs (#30432).
  - **Security and Agent Firewall:** Critical Go vulnerabilities (#31257), `coder agent-firewall` bugs (#32100).
  - **CLI, Workspace Connectivity, and UI:** `coder create` hangs (#32361), SSH/VS Code session disconnects (#30460), design system component additions (#32011), template source UI bugs (#32172), PWA feedback (#30435).

### 4.2 Open Pull Requests and Release Cadence

- **Open PRs (483 total, top 20 inspected):**
  - Heavy parallel development on `site/src/pages/AgentsPage` and `coderd/x/chatd` (#32546, #32545, #32544, #32535), provisioner Terraform fixes (#32533, #32532), secret log redaction (#32526), Playwright e2e coverage (#32543), and CI contrib workflow fixes (#32547).
  - Active automated backporting across 5 release branches simultaneously (`2.29`, `2.34`, `2.37`, `2.38`, `2.39`), matching `CONTRIBUTING.md` mainline, stable, security, and ESR policy (#32536 to #32540, #32527 to #32531) [E: CONTRIBUTING.md:L312-L321 · Backporting fixes to release branches].
- **Recent Releases (top 10 inspected):**
  - Multi-channel patch cadence published ~4 days prior: `v2.39.4`, `v2.38.10` (marked Latest), `v2.37.14`, `v2.34.21`, and `v2.29.29` (alongside prior `v2.39.2`, `v2.38.8`, `v2.37.12`, `v2.34.20`, `v2.29.28`).

### 4.3 Last 50 GitHub Actions Runs Failure Patterns

Breakdown of the most recent 50 workflow runs on `coder/coder`:

| Workflow Name | Status / Conclusion | Count | Pattern Observed |
|---|---|---|---|
| `contrib` | `completed / success` | 10 | 100% pass rate on `pull_request_target` contributor checks |
| `AI Documentation Check` | `completed / failure` | 8 | All 8 failures occurred on `ssncf/ai-spend-*` PRs |
| `docs-pr-preview-cleanup` | `completed / failure` | 8 | All 8 failures occurred on `ssncf/ai-spend-*` `pull_request_target` events |
| `Backport` | `completed / skipped` | 8 | Skipped on non-labeled/unmerged PRs |
| `Cherry-pick to release` | `completed / skipped` | 8 | Skipped on non-labeled/unmerged PRs |
| `AI Documentation Check` | `completed / skipped` | 2 | Skipped when docs check did not apply |
| `OpenSSF Scorecard` | `completed / success` | 1 | Passed on `main` push |
| `ci` | `completed / success` | 1 | Passed on docs PR (`vigilante/docs-1568-...`) |
| `docs-pr-preview-deploy` | `completed / skipped` | 1 | Skipped on `vigilante/docs-1568-...` |
| `ci`, `build`, `test-go-pg-self-hosted` | `in_progress` / `pending` | 3 | Active `main` push pipeline runs |

Key CI observation: 16 of 50 recent runs failed, and 100% of those failures occurred in two auxiliary PR workflows (`AI Documentation Check` and `docs-pr-preview-cleanup`) across a single author's stacked `ssncf/ai-spend-*` PRs, while core `contrib`, `ci`, and `OpenSSF Scorecard` completed successfully.

## 5. Summary of Agent-Directed Instructions Found

Across `AGENTS.md`, `site/AGENTS.md`, `.claude/docs/`, and `.github/pull_request_template.md`, the repository embeds an explicit, structured agent harness contract:

1. **Autonomy and Escalation:** Resolve routine ambiguity by reading code/tests/history; ask only when essential context is missing or destructive/irreversible actions lack approval [E: AGENTS.md:L7-L12 · Autonomy and clarification].
2. **Skill Routing Gates:** Mandatory skill runs before PR/handoff for `site/src/` (`frontend-review` for FE1 to FE10), `site/` (`frontend-deep-review` for blocking/should-fix findings), and `docs/` (`doc-check` in author self-check mode) [E: AGENTS.md:L38-L47 · Task-specific guidance] [E: site/AGENTS.md:L92-L93 · Completion].
3. **Hard Guardrails on Architecture Docs:** Agents must NOT edit `coderd/x/chatd/ARCHITECTURE.md` when behavior changes; instead, agents leave `TODO` items in affected sections for the human PR author to rewrite [E: AGENTS.md:L75-L76 · Repository guardrails].
4. **Prohibited Workarounds:** Never bypass git hooks (`--no-verify`), never add `//nolint:testpackage` (use `*_internal_test.go`), never use `time.Sleep` in tests (use `quartz.NewMock(t)`), never invent new debug/readiness HTTP endpoints, and never use em dashes, en dashes, or spaced double hyphens [E: AGENTS.md:L45-L91 · Workflow] [E: .claude/docs/TESTING.md:L26-L85 · Timing Issues] [E: .claude/docs/DEV_ISOLATION.md:L4-L99 · Readiness without new probes].
5. **LSP-First Navigation and PR Creation Rules:** Prefer Go and TypeScript language servers over text search for symbol navigation, create PRs as `--draft` unless instructed otherwise, omit test plans and benefits sections from PR bodies, and avoid branch names matching `<key>-<number>` (use `issue-<number>`) to prevent Linear auto-linking collisions [E: AGENTS.md:L50 · Workflow] [E: .claude/docs/WORKFLOWS.md:L205-L248 · Using Language Servers] [E: .claude/docs/PR_STYLE_GUIDE.md:L140-L189 · Creating PRs as Draft].
6. **AI Authorship Disclosure:** `.github/pull_request_template.md` explicitly points AI-assisted PR authors to `contributing/AI_CONTRIBUTING.md` [E: .github/pull_request_template.md:L3 · pull_request_template.md].
