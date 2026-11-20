# Module Dossier: meta-agents

Pack version: 1 | Generated: 2026-11-20T12:30:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

## Purpose

The `.agents/` directory houses cross-harness agent skills and shared documentation links used by AI coding assistants (Codex, Cursor, OpenCode, Antigravity, Claude Code) operating in the repository [E: .agents/docs:1 · symlink] [E: .agents/skills/deep-review/SKILL.md:1-8 · Deep Review]. It implements workflows for driving the `coder-agents-review` GitHub App approval loop, running parallel multi-role code reviews (`deep-review`), deploying PRs to ephemeral dogfood workspaces (`deploy-ephemeral`), running local `./scripts/develop.sh` dogfood validation (`dogfood`), managing PR lifecycles (`pull-requests`), and TDD plan refinement (`refine-plan`), plus symlinks exposing `.claude/docs` and `.claude/skills/frontend-*` under `.agents/` [E: .agents/skills/coder-agents-review/SKILL.md:1-23 · Coder Agents Review Loop] [E: .agents/skills/deploy-ephemeral/SKILL.md:1-19 · Deploy] [E: .agents/skills/dogfood/SKILL.md:1-10 · Coder dogfood] [E: .agents/skills/pull-requests/SKILL.md:1-16 · Pull Request Skill] [E: .agents/skills/refine-plan/SKILL.md:1-11 · Refine Development Plan].

## Public interface

Symlinks:

- `.agents/docs` -> `../.claude/docs` [E: .agents/docs:1 · symlink]
- `.agents/skills/frontend-deep-review` -> `../../.claude/skills/frontend-deep-review` [E: .agents/skills/frontend-deep-review:1 · symlink]
- `.agents/skills/frontend-review` -> `../../.claude/skills/frontend-review` [E: .agents/skills/frontend-review:1 · symlink]

Agent Skills (invoked via YAML frontmatter `name` and `description`):

- `coder-agents-review` [E: .agents/skills/coder-agents-review/SKILL.md:1-4 · frontmatter]: Loops `/coder-agents-review` PR comments, polls GitHub GraphQL (with full pagination), fixes actionable feedback, resolves threads, and validates until `APPROVED` or matching `APPROVED_REGEX`.
- `deep-review` [E: .agents/skills/deep-review/SKILL.md:1-4 · frontmatter]: Multi-reviewer code review orchestrating up to 12 Tier 1 structural roles + Tier 2 nit roles (`modernization-reviewer` per Go/TS/React + `style-reviewer`), cross-checking findings, and posting a `COMMENT`-only GitHub PR review via `gh api` [E: .agents/skills/deep-review/SKILL.md:86-120,240-335 · Pick reviewers].
- `deploy-ephemeral` [E: .agents/skills/deploy-ephemeral/SKILL.md:1-4 · frontmatter]: Deploys same-repo PRs to `eph-pr-<number>` on `https://dogfood.cdr.dev` in `full` or `frontend` mode, runs `seed.sh`, shares ports `8080`/`3000`, optionally applies `DOGFOOD_PREMIUM_LICENSE`, and handles teardown [E: .agents/skills/deploy-ephemeral/SKILL.md:41,79-311 · Deploy] [E: .agents/skills/deploy-ephemeral/seed.sh:1-102 · seed].
- `dogfood` [E: .agents/skills/dogfood/SKILL.md:1-4 · frontmatter]: Runs local `./scripts/develop.sh` (with `--port-offset` or `CODER_DEV_PORT_OFFSET=true`), waits for `/healthz` or banner, validates PR changes via API/SQL/UI/computer use, and cleans up safely [E: .agents/skills/dogfood/SKILL.md:32-262 · Start the dogfood instance].
- `pull-requests` [E: .agents/skills/pull-requests/SKILL.md:1-4 · frontmatter]: Draft-first PR creation/updating, soft-wrapped Markdown body formatting, and CI check watching via `gh pr checks` [E: .agents/skills/pull-requests/SKILL.md:26-84 · Lifecycle Rules].
- `refine-plan` [E: .agents/skills/refine-plan/SKILL.md:1-4 · frontmatter]: Red-Green-Refactor TDD plan refinement checklist [E: .agents/skills/refine-plan/SKILL.md:42-126 · The TDD Workflow].

## Internal structure and key flows

- **`deep-review` architecture**:
  - **Step 0-1 (Proportionality & Re-review)**: Defers small PRs (`<3` files and `<100` lines) to `.claude/skills/code-review/` and docs-only PRs to `.claude/skills/doc-check/`; detects prior agent reviews (`P0-P4`, `**Obs**`, `**Nit**`) and builds `$REVIEW_DIR/prior-findings.md` (`Resolved`, `Acknowledged`, `Contested`, `No response`) so resolved/acknowledged findings are not re-raised [E: .agents/skills/deep-review/SKILL.md:21-73 · Scope the change].
  - **Step 2-3 (Role Dispatch)**: Always runs `test-auditor`, `edge-case-analyst`, and `contract-auditor`; conditionally spawns `structural-analyst`, `performance-analyst`, `database-reviewer`, `security-reviewer`, `product-reviewer`, `frontend-reviewer`, `duplication-checker`, `go-architect`, and `concurrency-reviewer` with `structural-reviewer-prompt.md`; spawns Tier 2 `modernization-reviewer` (per `.go`, `.ts`/`.tsx`, `.tsx`/`.jsx` filter with `.claude/docs/GO.md`, `references/typescript.md`, `references/react.md`) and `style-reviewer` with `nit-reviewer-prompt.md` [E: .agents/skills/deep-review/SKILL.md:86-167 · Spawn reviewers].
  - **Step 4-5 (Sequential Cross-Check & Posting)**: Reads each `$REVIEW_DIR/{role-name}.md` sequentially (explicitly avoiding parallel reads to prevent voice blending), applies convergence/async-end-consequence/mechanism-vs-consequence/scope-creep filters, enforces verbatim reviewer evidence quoting, computes diff hunk positions, and posts a `COMMENT` review (never `REQUEST_CHANGES` or `APPROVE`) [E: .agents/skills/deep-review/SKILL.md:170-338 · Cross-check findings].
- **`coder-agents-review` architecture**:
  - Uses paginated GitHub GraphQL (`comments`, `reviews`, `reviewThreads`, and nested `reviewThreads.comments`) before computing state, enforces exact regex author matching (`^coder-agents-review(\[bot\])?$`) and line-level `APPROVED_REGEX` matching, polls indefinitely every `POLL_INTERVAL_SEC` (default `30`), resolves addressed threads via `resolveReviewThread` mutation, and requires local validation before re-requesting `/coder-agents-review` [E: .agents/skills/coder-agents-review/SKILL.md:57-344 · Collect app activity].
- **`deploy-ephemeral` architecture**:
  - Refuses forks (`isCrossRepository: true`), selects `frontend` vs. `full` mode from git diff (ignoring `docs/**`, `**/*.md`, `.github/**`, `.claude/**`, `.agents/**`; sticky `full`), creates/updates `eph-pr-<number>` on `coder-ephemeral` template (or updates parameters via `POST /api/v2/workspaces/$ws_id/builds` because `coder start`/`restart`/`update` preserve old mutable parameters), shares ports `8080`/`3000`, uploads `seed.sh` to `/var/lib/eph/seed/seed.sh`, touches `/var/lib/eph/control/sync`, polls `/var/lib/eph/status/status.json`, and conditionally injects `DOGFOOD_PREMIUM_LICENSE` when touching `enterprise/**`, `aibridge/**`, `codersdk.Feature`, `useFeatureVisibility`, or `Paywall` [E: .agents/skills/deploy-ephemeral/SKILL.md:57-263 · Choose the mode] [E: .agents/skills/deploy-ephemeral/reference.md:1-100 · Status].
  - `seed.sh` logs into local `http://127.0.0.1:3100`, provisions `anthropic` and `openai` AI providers pointing at `eph-proxy` (`http://host.docker.internal:7080`) with placeholder key `set-by-eph-proxy`, seeds 4 models, and sets `title_generation` override to `claude-haiku-4-5` [E: .agents/skills/deploy-ephemeral/seed.sh:8-100 · seed].

## Dependencies

Internal repository dependencies:

- `AGENTS.md` (read by every spawned `deep-review` reviewer) [E: .agents/skills/deep-review/SKILL.md:130,145 · Spawn reviewers].
- `.claude/docs/*` (symlinked at `.agents/docs`; specifically `GO.md`, `FRONTEND_PATTERNS.md`, `WORKFLOWS.md`, `DEV_ISOLATION.md`, `OBSERVABILITY.md`, `TROUBLESHOOTING.md`, `PR_STYLE_GUIDE.md`) [E: .agents/docs:1 · symlink] [E: .agents/skills/deep-review/SKILL.md:160,337 · Spawn reviewers] [E: .agents/skills/dogfood/SKILL.md:16-19 · References] [E: .agents/skills/pull-requests/SKILL.md:21-24 · References].
- `.claude/skills/code-review/`, `.claude/skills/doc-check/`, `.claude/skills/frontend-deep-review/`, `.claude/skills/frontend-review/` [E: .agents/skills/deep-review/SKILL.md:15,23 · When to use this skill] [E: .agents/skills/frontend-deep-review:1 · symlink] [E: .agents/skills/frontend-review:1 · symlink].
- `scripts/develop.sh` and `Makefile` targets (`make pre-commit`) [E: .agents/skills/dogfood/SKILL.md:37 · Start the dogfood instance] [E: .agents/skills/pull-requests/SKILL.md:74 · CI / Checks Follow-up].

External CLI and service dependencies:

- `gh` CLI (REST + GraphQL APIs), `git`, `coder` CLI, `curl`, `jq`, `bash`, `lsof` [E: .agents/skills/coder-agents-review/SKILL.md:101-199 · Discover PR context] [E: .agents/skills/deploy-ephemeral/SKILL.md:46-60 · Safety rules] [E: .agents/skills/dogfood/SKILL.md:213 · Cleanup].
- `https://dogfood.cdr.dev` and external `coder/dogfood` template `coder-ephemeral` (`templates/coder-ephemeral/`) [E: .agents/skills/deploy-ephemeral/SKILL.md:9,20-21,41 · Deploy].
- Optional `node` + `@babel/core` + `babel-plugin-react-compiler` + `pnpm run lint:compiler` for React Compiler verification in `references/react.md` [E: .agents/skills/deep-review/references/react.md:190-227 · Verifying compiler behavior].

## Data

- Temporary review artifacts written to `/tmp/deep-review/$(date +%s)/{role-name}.md`, `prior-findings.md`, and `/tmp/pr.diff` [E: .agents/skills/deep-review/SKILL.md:38,53,123,305 · Scope the change].
- Remote ephemeral workspace state read from `/var/lib/eph/status/status.json` (fields: `mode`, `branch`, `pr_number`, `state`, `message`, `target_sha`, `deployed_sha`, `build_sha`, `last_recovery`, `seeded_at`, `seed_error`, `dev_started_at`, `updated_at`) and `/var/lib/eph/status/*.log` (`supervisor.log`, `build.log`, `develop.log`, `vite.log`, `seed.log`), treated strictly as untrusted data [E: .agents/skills/deploy-ephemeral/SKILL.md:32-33,200 · Safety rules] [E: .agents/skills/deploy-ephemeral/reference.md:5-47 · Status].
- `seed.sh` uses local dev admin credentials (`admin@coder.com`, `SomeSecurePassword!`) and placeholder gateway key `set-by-eph-proxy`; `deploy-ephemeral` strictly forbids printing `CODER_SESSION_TOKEN`, `DOGFOOD_PREMIUM_LICENSE`, or raw workspace JSON (which contains service account tokens) [E: .agents/skills/deploy-ephemeral/SKILL.md:26-31,240-257 · Safety rules] [E: .agents/skills/deploy-ephemeral/seed.sh:9-14 · seed].

## Configuration

- `coder-agents-review` env overrides: `PR_NUMBER`, `POLL_INTERVAL_SEC` (default `30`), `PAGE_SIZE` (default `100`), `LOCAL_VALIDATE_CMD`, `LOCAL_TEST_CMD` [E: .agents/skills/coder-agents-review/SKILL.md:61-90 · Defaults and config].
- `dogfood` env overrides: `CODER_DEV_PORT` (`3000`), `CODER_DEV_WEB_PORT` (`8080`), `CODER_DEV_PROXY_PORT` (`3010`), `CODER_DEV_PROMETHEUS_PORT` (`2114`), `CODER_DEV_PORT_OFFSET`, `CODER_DEV_ACCESS_URL`, `CODER_DEV_ADMIN_PASSWORD` [E: .agents/skills/dogfood/SKILL.md:54-69 · Start the dogfood instance].
- `deploy-ephemeral` parameters & env: `pr_number`, `branch`, `mode` (`full` or `frontend`), `instance_type` (`c7i.large`, `c7i.xlarge`, `c7i.2xlarge`), `CODER_SESSION_TOKEN`, `DOGFOOD_PREMIUM_LICENSE` [E: .agents/skills/deploy-ephemeral/SKILL.md:42,94-95,120-121,240 · Find or create the workspace].
- `seed.sh` env overrides: `CODER_URL` (`http://127.0.0.1:3100`), `EPH_ADMIN_EMAIL` (`admin@coder.com`), `EPH_ADMIN_PASSWORD`, `EPH_GATEWAY_URL` (`http://host.docker.internal:7080`) [E: .agents/skills/deploy-ephemeral/seed.sh:8-13 · seed].

## Side effects

- Posts GitHub PR comments (`/coder-agents-review`), resolves GraphQL review threads, posts PR reviews (`COMMENT` event), creates/edits draft PRs [E: .agents/skills/coder-agents-review/SKILL.md:229,313 · First request] [E: .agents/skills/deep-review/SKILL.md:311 · Post the review] [E: .agents/skills/pull-requests/SKILL.md:188 · Creating PRs as Draft].
- Provisions, updates, stops, starts, deletes cloud workspaces on `dogfood.cdr.dev`, modifies workspace port shares, executes remote SSH/sudo commands writing `/var/lib/eph/seed/seed.sh` and `/var/lib/eph/control/sync`, registers AI providers/models, and installs enterprise licenses [E: .agents/skills/deploy-ephemeral/SKILL.md:119-304 · Find or create the workspace] [E: .agents/skills/deploy-ephemeral/seed.sh:45-100 · seed].
- Starts local Coder server, Vite dev server, embedded PostgreSQL, and optionally Prometheus Docker container (`coder-prometheus`) via `./scripts/develop.sh` [E: .agents/skills/dogfood/SKILL.md:37,214-216 · Cleanup].

## Error handling and resilience

- `coder-agents-review` requires full GraphQL pagination across `comments`, `reviews`, `reviewThreads`, and nested thread `comments` to prevent missing feedback on active PRs, and treats missing approval clarity as requiring a fresh review [E: .agents/skills/coder-agents-review/SKILL.md:126-204,249-251 · Collect app activity].
- `deep-review` gracefully continues if a reviewer file is missing (crashed/timed out) by noting the gap instead of stalling [E: .agents/skills/deep-review/SKILL.md:180 · Read findings from files].
- `deploy-ephemeral` explicitly handles `start_error` agent lifecycle, `failed` / `needs_full_mode` / `branch_gone` states, diverged local vs. remote PR branches, `outdated` templates, and migration conflicts (`--db-rollback` / `--db-reset` recovery) with timeouts of 45 minutes (first deploy) and 25 minutes (subsequent) [E: .agents/skills/deploy-ephemeral/SKILL.md:70-77,203-229 · Deploy] [E: .agents/skills/deploy-ephemeral/reference.md:25-66 · Status].
- `seed.sh` uses `set -euo pipefail`, cleans up `mktemp` files on HTTP failure, and checks for existing providers/models/overrides idempotently before creating [E: .agents/skills/deploy-ephemeral/seed.sh:6,18-100 · seed].

## Tests

- No automated tests exist in `.agents/`.
- Validation of skills is manual/procedural; `references/react.md` documents running `cd site && pnpm run lint:compiler` and an inline Babel/React Compiler verification snippet [E: .agents/skills/deep-review/references/react.md:190-229 · Verifying compiler behavior].

## Features implemented here

- Automated GitHub App review-fix-recheck loop (`coder-agents-review`) [E: .agents/skills/coder-agents-review/SKILL.md:1-23 · Goal].
- Parallel 14-role multi-agent PR review framework with cross-checking and React 18/19/Compiler + TypeScript 5.0-6.0 language references (`deep-review`) [E: .agents/skills/deep-review/SKILL.md:86-120 · Pick reviewers].
- Ephemeral PR preview deployment and AI Gateway seeding on `dogfood.cdr.dev` (`deploy-ephemeral`) [E: .agents/skills/deploy-ephemeral/SKILL.md:6-23 · Deploy].
- Local PR dogfooding playbook with AI chat/gateway UAT checklist (`dogfood`) [E: .agents/skills/dogfood/SKILL.md:6-172 · Coder dogfood].
- PR authoring/CI monitoring (`pull-requests`) and TDD plan refinement (`refine-plan`) skills [E: .agents/skills/pull-requests/SKILL.md:6-84 · Pull Request Skill] [E: .agents/skills/refine-plan/SKILL.md:5-138 · Refine Development Plan].

## Markers

- No `TODO`/`FIXME`/`HACK` markers present in `.agents/`.

## Findings

1. **Extensive em-dash and en-dash usage across `.agents/skills/deep-review/` violates repository lint rules (P2)**: `SKILL.md` (lines 19, 48, 86, 103, 113, 123, 125, 172, 180, 194, 196, 200, 203, 208, 220, 225, 227, 236, 261, 294, 337, 341), `nit-reviewer-prompt.md`, `structural-reviewer-prompt.md`, `references/react.md`, `references/typescript.md`, and 4 `roles/*.md` files (`contract-auditor.md`, `frontend-reviewer.md`, `structural-analyst.md`, `test-auditor.md`) contain literal U+2014 and U+2013 characters. Because `scripts/check_emdash.sh` does not exclude `.agents/`, any PR editing those lines triggers `make lint/emdash` failures [E: .agents/skills/deep-review/SKILL.md:19,48 · Deep Review] [E: .agents/skills/deep-review/references/react.md:1,3 · Reference] [E: scripts/check_emdash.sh:24-37 · check_emdash].
2. **Fictional future AI model IDs in `deploy-ephemeral/seed.sh` (P2)**: `seed.sh` hardcodes `claude-opus-5-5` ("Opus 5.5"), `claude-sonnet-5-5` ("Sonnet 5.5"), `claude-haiku-4-5` ("Haiku 4.5"), and `gpt-6-astra` ("GPT 6 Astra") as dogfood seeded models; if dogfood's AI Gateway model aliases change or differ from upstream provider IDs, seeded chats will fail unless `eph-proxy`/AI Gateway maps those exact aliases [E: .agents/skills/deploy-ephemeral/seed.sh:83-98 · ensure_model].
3. **Unbounded `while :` sleep wait loop in `coder-agents-review` (P3)**: `coder-agents-review/SKILL.md` instructs polling indefinitely with `sleep "${POLL_INTERVAL_SEC:-30}"` ("Do not replace waiting with a timeout"), which conflicts with agent harness command timeout limits unless executed with a background/schedule wakeup pattern [E: .agents/skills/coder-agents-review/SKILL.md:49,255-266 · Wait loop].
4. **Generic non-Coder examples in `refine-plan/SKILL.md` (P3)**: `refine-plan` cites generic filenames (`user-service.ts`, `auth.test.ts`) and TypeScript-centric test names rather than Coder's actual layout (`coderd/`, `site/src/`) [E: .agents/skills/refine-plan/SKILL.md:29-30 · Planning Principles].
5. **`deep-review` TypeScript reference mentions TS 6.0 `types: []` default while `site/package.json` ships `typescript@6.0.2` (Info/P3)**: `references/typescript.md` covers TypeScript 5.0 to 6.0 accurately for this repo's `typescript: "6.0.2"` dependency, whereas `frontend-reviewer.md` delegates FE1-FE10 checking to `.claude/docs/FRONTEND_PATTERNS.md` overlapping with `.claude/skills/frontend-deep-review/` [E: .agents/skills/deep-review/references/typescript.md:1,15,142 · Reference] [E: .agents/skills/deep-review/roles/frontend-reviewer.md:9 · Frontend Reviewer] [E: site/package.json:177 · devDependencies].

## Doc discrepancies

- **`deep-review` vs `frontend-deep-review` overlap**: `.agents/skills/deep-review/roles/frontend-reviewer.md` instructs the reviewer to audit against FE1-FE10 in `.claude/docs/FRONTEND_PATTERNS.md`, while `.agents/skills/frontend-deep-review` (symlinked from `.claude/skills/frontend-deep-review`) provides an 8-role frontend-only parallel audit with 40+ checkpoints (`SD*`, `CD*`, `TS*`, `RP*`, `RO*`, `SA*`, `TN*`, `DF*`) [E: .agents/skills/deep-review/roles/frontend-reviewer.md:9 · Frontend Reviewer] [E: .agents/skills/frontend-deep-review:1 · symlink] [E: .claude/skills/frontend-deep-review/SKILL.md:18-28 · Frontend Deep Review].
- **`deep-review` references `.claude/docs/GO.md` for Go modernization**: Cross-module dependency is valid because `.agents/docs` symlinks to `../.claude/docs`, though `SKILL.md` references `.claude/docs/GO.md` directly by `.claude/` path rather than `.agents/docs/GO.md` [E: .agents/skills/deep-review/SKILL.md:113,160 · Pick reviewers] [E: .agents/docs:1 · symlink].
- **`deploy-ephemeral/SKILL.md` vs `scripts/develop/main.go` ports**: Inside `eph-dev`, `seed.sh` targets `http://127.0.0.1:3100` (non-default port `3100`), whereas `SKILL.md` lines 268-273 report dogfood app share URLs on ports `8080` and `3000` (exposed by the `coder-ephemeral` template/proxy) [E: .agents/skills/deploy-ephemeral/seed.sh:8 · seed] [E: .agents/skills/deploy-ephemeral/SKILL.md:268-273 · Report].

## Completeness

- All 29 tracked files in `meta-agents` (`2,505` total lines) were accounted for: 26 regular files (`2,502` lines) were read sequentially from line 1 to their final line via `read_file`, and the 3 single-line Git symlinks (`3` lines) were verified via `ls -la`, `readlink`, and `git cat-file -p`.
- `lines_read == lines` for every file (`2,505 / 2,505`, `100%`).

## File by file

| File | Category | Language | Read Policy | Lines | Lines Read | Notes |
|---|---|---|---|---:|---:|---|
| `.agents/docs` | AGENT_CONFIG | Other | FULL | 1 | 1 | Symlink to `../.claude/docs` |
| `.agents/skills/coder-agents-review/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 368 | 368 | `coder-agents-review` GitHub App polling/fix loop skill |
| `.agents/skills/deep-review/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 341 | 341 | Multi-role parallel code review orchestrator skill |
| `.agents/skills/deep-review/nit-reviewer-prompt.md` | AGENT_CONFIG | Markdown | FULL | 30 | 30 | Prompt template for Tier 2 nit reviewers |
| `.agents/skills/deep-review/references/react.md` | AGENT_CONFIG | Markdown | FULL | 305 | 305 | Modern React 18-19.2 and React Compiler 1.0 reference |
| `.agents/skills/deep-review/references/typescript.md` | AGENT_CONFIG | Markdown | FULL | 199 | 199 | Modern TypeScript 5.0-6.0 reference |
| `.agents/skills/deep-review/roles/concurrency-reviewer.md` | AGENT_CONFIG | Markdown | FULL | 12 | 12 | Concurrency reviewer methodology |
| `.agents/skills/deep-review/roles/contract-auditor.md` | AGENT_CONFIG | Markdown | FULL | 25 | 25 | Contract auditor methodology |
| `.agents/skills/deep-review/roles/database-reviewer.md` | AGENT_CONFIG | Markdown | FULL | 11 | 11 | Database reviewer methodology |
| `.agents/skills/deep-review/roles/duplication-checker.md` | AGENT_CONFIG | Markdown | FULL | 11 | 11 | Duplication checker methodology |
| `.agents/skills/deep-review/roles/edge-case-analyst.md` | AGENT_CONFIG | Markdown | FULL | 12 | 12 | Edge case analyst methodology |
| `.agents/skills/deep-review/roles/frontend-reviewer.md` | AGENT_CONFIG | Markdown | FULL | 12 | 12 | Frontend reviewer methodology |
| `.agents/skills/deep-review/roles/go-architect.md` | AGENT_CONFIG | Markdown | FULL | 12 | 12 | Go architect methodology |
| `.agents/skills/deep-review/roles/modernization-reviewer.md` | AGENT_CONFIG | Markdown | FULL | 12 | 12 | Modernization reviewer methodology |
| `.agents/skills/deep-review/roles/performance-analyst.md` | AGENT_CONFIG | Markdown | FULL | 12 | 12 | Performance analyst methodology |
| `.agents/skills/deep-review/roles/product-reviewer.md` | AGENT_CONFIG | Markdown | FULL | 11 | 11 | Product reviewer methodology |
| `.agents/skills/deep-review/roles/security-reviewer.md` | AGENT_CONFIG | Markdown | FULL | 13 | 13 | Security reviewer methodology |
| `.agents/skills/deep-review/roles/structural-analyst.md` | AGENT_CONFIG | Markdown | FULL | 47 | 47 | Structural analyst methodology |
| `.agents/skills/deep-review/roles/style-reviewer.md` | AGENT_CONFIG | Markdown | FULL | 13 | 13 | Style reviewer methodology |
| `.agents/skills/deep-review/roles/test-auditor.md` | AGENT_CONFIG | Markdown | FULL | 12 | 12 | Test auditor methodology |
| `.agents/skills/deep-review/structural-reviewer-prompt.md` | AGENT_CONFIG | Markdown | FULL | 47 | 47 | Prompt template for Tier 1 structural reviewers |
| `.agents/skills/deploy-ephemeral/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 311 | 311 | Ephemeral PR dogfood deployment skill |
| `.agents/skills/deploy-ephemeral/reference.md` | AGENT_CONFIG | Markdown | FULL | 100 | 100 | Status JSON, log paths, sizing, and recovery reference |
| `.agents/skills/deploy-ephemeral/seed.sh` | AGENT_CONFIG | Shell | FULL | 102 | 102 | Idempotent AI provider/model seed script for `eph-dev` |
| `.agents/skills/dogfood/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 262 | 262 | Local `./scripts/develop.sh` PR dogfooding skill |
| `.agents/skills/frontend-deep-review` | AGENT_CONFIG | Other | FULL | 1 | 1 | Symlink to `../../.claude/skills/frontend-deep-review` |
| `.agents/skills/frontend-review` | AGENT_CONFIG | Other | FULL | 1 | 1 | Symlink to `../../.claude/skills/frontend-review` |
| `.agents/skills/pull-requests/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 84 | 84 | PR lifecycle and CI monitoring skill |
| `.agents/skills/refine-plan/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 138 | 138 | Red-Green-Refactor TDD plan refinement skill |
