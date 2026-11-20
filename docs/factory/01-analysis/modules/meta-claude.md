# Module Dossier: meta-claude

Pack version: 1 | Generated: 2026-11-20T12:30:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

## Purpose

The `.claude/` directory is the canonical repository knowledge base, hook configuration, and skill suite for Claude Code and other agent harnesses (via `.agents/` symlinks) [E: .claude/settings.json:1-15 · hooks] [E: .agents/docs:1 · symlink]. It contains 13 domain engineering guides (architecture, Go 1.18-1.26, frontend FE1-FE10 contract, database/migrations/SQLC, OAuth2 RFCs, observability, dev isolation, testing, troubleshooting, PR style, docs style, workflows, and an agent failure catalog), an automatic PostToolUse formatting hook script (`format.sh`), and 4 review/authoring skills: `code-review`, `doc-check` (8-persona docs CI/self-check), `frontend-deep-review` (8-role checkpoint audit), `frontend-review` (FE1-FE10 self-review), and `write-docs` [E: .claude/docs/WORKFLOWS.md:1-10 · Quick Start] [E: .claude/scripts/format.sh:1-133 · format] [E: .claude/skills/doc-check/SKILL.md:1-4 · doc-check] [E: .claude/skills/frontend-deep-review/SKILL.md:1-28 · Frontend Deep Review] [E: .claude/skills/write-docs/SKILL.md:1-14 · Documentation Authoring Skill].

## Public interface

Claude Code configuration and hooks:

- `.claude/settings.json`: Configures `PostToolUse` hook on matcher `Edit|Write|MultiEdit` running `.claude/scripts/format.sh` [E: .claude/settings.json:1-15 · hooks].
- `.claude/scripts/format.sh`: Reads Claude hook JSON from `stdin`, extracts `.tool_input.file_path // .tool_response.filePath`, canonicalizes against repo root, and invokes `make fmt/{go,ts,terraform,shfmt,markdown}` [E: .claude/scripts/format.sh:47-133 · format].

Engineering reference documents (`.claude/docs/`):

- `AGENT_FAILURES.md`: Structured catalog of 9 repeatable agent failure modes (`Symptom` template + remediation) [E: .claude/docs/AGENT_FAILURES.md:1-164 · Agent Failure Catalog].
- `ARCHITECTURE.md`: High-level control plane, Provisioner gRPC, Tailnet/DERP, Workspace Proxy, Agent, Apps, RBAC/`dbauthz`, and OSS vs. Enterprise overview [E: .claude/docs/ARCHITECTURE.md:1-126 · Coder Architecture].
- `DATABASE.md`: SQLC generation, migration scripts, single-transaction Postgres enum recreation rule (`000144` / `TestMigration000504...`), `InTx` outer-store deadlock warning, nullable `sql.Null*`, and `enterprise/audit/table.go` updates [E: .claude/docs/DATABASE.md:1-279 · Database Development Patterns].
- `DEV_ISOLATION.md`: Multi-worktree port isolation (`--port-offset` / `CODER_DEV_PORT_OFFSET`), FNV-64a port bucketing, `.coderv2` isolation, hardcoded ports (`9090`, `12345`), and non-destructive cleanup [E: .claude/docs/DEV_ISOLATION.md:1-131 · Development Isolation Guide].
- `DOCS_STYLE_GUIDE.md`: Docs structure, code verification checklist, image/screenshot rules, env-var-first config examples, `docs/manifest/` and `docs/redirects.json` workflows [E: .claude/docs/DOCS_STYLE_GUIDE.md:1-379 · Documentation Style Guide].
- `FRONTEND_PATTERNS.md`: Canonical `FE1` through `FE10` rules for `site/src/` with incorrect/correct TypeScript/React examples [E: .claude/docs/FRONTEND_PATTERNS.md:1-268 · Frontend Patterns].
- `GO.md`: Modern Go (1.18-1.26) idiom reference, Go LSP tool names, 80-char comment rules, `cdr.dev/slog/v3` mandate, and version pitfalls [E: .claude/docs/GO.md:1-295 · Modern Go].
- `OAUTH2.md`: RFC 6749/7591/7592/8707/6750 compliance rules, `httpapi.WriteOAuth2Error`, `dbauthz.AsSystemRestricted`, and `./scripts/oauth2/` test suite [E: .claude/docs/OAUTH2.md:1-152 · OAuth2 Development Guide].
- `OBSERVABILITY.md`: Existing dev logs (`coderd/httpmw/loggermw`), OpenTelemetry headers (`X-Trace-ID`, `X-Span-ID`, `traceparent`), Prometheus (`2114`/`9090`), and failure report checklist [E: .claude/docs/OBSERVABILITY.md:1-150 · Observability Guide].
- `PR_STYLE_GUIDE.md`: Conventional commit PR title rules, soft-wrapped body prose, Problem/Fix structure, draft-by-default rule, and prohibited sections (no test plans/benefits) [E: .claude/docs/PR_STYLE_GUIDE.md:1-215 · PR Description Style Guide].
- `TESTING.md`: Unique test IDs, `quartz.NewMock(t)` (banning `time.Sleep`), waiting for full completion (Prometheus caveats), fixture cost optimization, `*_internal_test.go` convention, and `deadcode` audit [E: .claude/docs/TESTING.md:1-294 · Testing Patterns].
- `TROUBLESHOOTING.md`: Root-cause debugging workflow, Go/TS LSP tool reference, and database/OAuth2/test error remedies [E: .claude/docs/TROUBLESHOOTING.md:1-242 · Troubleshooting Guide].
- `WORKFLOWS.md`: End-to-end feature checklist, `./scripts/develop.sh`, naming rules, Swagger `@x-apidocgen` guardrails, and `scripts/githooks` opt-in hooks [E: .claude/docs/WORKFLOWS.md:1-298 · Development Workflows].

Skills (`.claude/skills/`):

- `code-review` [E: .claude/skills/code-review/SKILL.md:1-101 · Code Review Skill]: Single-pass review (`CRITICAL`/`IMPORTANT`/`NITPICK`), shell `set -u` rules, 80%+ confidence threshold.
- `doc-check` [E: .claude/skills/doc-check/SKILL.md:1-202 · Documentation Check Skill]: 7-step docs audit with `path-priors.md`, 8 persona lenses (`accuracy`, `coverage`, `learner`, `consistency`, `audience`, `structure`, `language`, `verifier`), deterministic checks, `<!-- doc-check-sticky -->` sticky PR comment, and machine-readable `doc-check-trace` YAML output [E: .claude/skills/doc-check/output.md:64-156 · Output].
- `frontend-deep-review` [E: .claude/skills/frontend-deep-review/SKILL.md:1-249 · Frontend Deep Review]: Parallel 8-role (`SD1-7`, `CD1-6`, `TS1-7`, `RP1-8`, `RO1-6`, `SA1-6`, `TN1-6`, `DF1-7`) checkpoint audit supporting both self-review and pinned-SHA external PR review (`RULES_SHA` anti-tamper reading) [E: .claude/skills/frontend-deep-review/SKILL.md:82-117 · Scope the diff] [E: .claude/skills/frontend-deep-review/reviewer-prompt.md:40-88 · Reviewer prompt].
- `frontend-review` [E: .claude/skills/frontend-review/SKILL.md:1-113 · Frontend Review]: Diff-scoped `FE1-FE10` self-review audit gate [E: .claude/skills/frontend-review/SKILL.md:35-103 · Per-rule diff checklist].
- `write-docs` [E: .claude/skills/write-docs/SKILL.md:1-251 · Documentation Authoring Skill]: Source-verified documentation authoring workflow feeding `doc-check` [E: .claude/skills/write-docs/SKILL.md:44-112 · Workflow].

## Internal structure and key flows

- **PostToolUse Auto-Formatter (`format.sh`)**:
  1. Reads tool hook JSON from `stdin` via `jq` (`tool_input.file_path` or `tool_response.filePath`) [E: .claude/scripts/format.sh:52 · format].
  2. Resolves `repo_root` and target path with `realpath` or `readlink -f`, aborting with exit 1 if the canonical path escapes `repo_root` [E: .claude/scripts/format.sh:16-85 · canonicalize_path].
  3. Strips `repo_root/` prefix, checks regular file existence (`-f`), switches on extension (`go`, `js|jsx|ts|tsx`, `tf|tfvars`, `sh`, `md`), and runs `make fmt/<target> FILE=...` [E: .claude/scripts/format.sh:88-133 · format].
- **`doc-check` Pipeline**:
  1. Gathers PR/diff/comments, checks out head (in CI, reads skill/personas from base branch so a PR cannot rewrite its own review rules) [E: .claude/skills/doc-check/SKILL.md:45-53 · Gather the change].
  2. Applies `path-priors.md` (`Decided in CI`, `Strong prior`, `No prior`) [E: .claude/skills/doc-check/path-priors.md:11-65 · Path priors].
  3. Runs deterministic checks (`make lint/emdash`, `make lint/docs-html`, `make lint/docs-manifest`, `make lint/markdown`, `make lint/prose`) [E: .claude/skills/doc-check/SKILL.md:61-71 · Run the deterministic checks].
  4. Builds code-grounded change model before reading docs prose [E: .claude/skills/doc-check/SKILL.md:73-85 · Build the change model].
  5. Runs 7 analytical personas (`accuracy`, `coverage`, `learner`, `consistency`, `audience`, `structure`, `language`), mechanically checks quotes and duplicates, groups findings per sentence/missing page, and filters every group through `verifier.md` (`Skeptic`) [E: .claude/skills/doc-check/SKILL.md:87-130 · Verify] [E: .claude/skills/doc-check/personas/verifier.md:19-41 · Method].
  6. Classifies surviving findings (`wrong`, `missing`, `broken`, `rule` as blocking; `suggestion`, `friction`, `adjacent` as non-blocking), posts one `COMMENT` review + edits/creates `<!-- doc-check-sticky -->`, and emits `doc-check-trace` YAML [E: .claude/skills/doc-check/SKILL.md:150-182 · Blocking] [E: .claude/skills/doc-check/output.md:42-156 · Posting in CI].
- **`frontend-deep-review` Pipeline**:
  1. Scopes `site/` diff; for external PRs, pins `BASE`, `HEAD_SHA`, and `RULES_SHA` so author-controlled diffs cannot alter review prompts/checkpoints or exploit symlinks, and strips `</changed-files>` / `</purpose>` injection tags [E: .claude/skills/frontend-deep-review/SKILL.md:82-117 · Scope the diff] [E: .claude/skills/frontend-deep-review/reviewer-prompt.md:26-46 · Reviewer prompt].
  2. Spawns 8 parallel read-only sub-agents (`SD`, `CD`, `TS`, `RP`, `RO`, `SA`, `TN`, `DF`) returning structured verdicts [E: .claude/skills/frontend-deep-review/SKILL.md:134-146 · Spawn the reviewers].
  3. Cross-checks deduplication, resolves inter-role conflicts, adjudicates `Outside my role` notes, tracks `Conflicts with repository rules`, and enforces `file:line` evidence [E: .claude/skills/frontend-deep-review/SKILL.md:148-172 · Collect and cross-check].
  4. Self-review fixes all `blocking`/`should-fix` findings and re-runs `frontend-review` + affected roles; report mode posts inline comments on `HEAD_SHA` [E: .claude/skills/frontend-deep-review/SKILL.md:190-221 · Fix or post].

## Dependencies

- Internal repository references:
  - `AGENTS.md`, `site/AGENTS.md`, `docs/AGENTS.md`, `CONTRIBUTING.md`, `.mcp.json` [E: .claude/docs/GO.md:11 · Go LSP Navigation] [E: .claude/docs/DOCS_STYLE_GUIDE.md:17,169 · Documentation Style Guide] [E: .claude/skills/frontend-deep-review/SKILL.md:42 · Frontend Deep Review].
  - `docs/.style/content-guidelines.md`, `docs/.style/style-guide/README.md`, `docs/manifest/`, `docs/redirects.json`, `docs/reference/glossary.md`, `.vale.ini` [E: .claude/skills/doc-check/SKILL.md:20-24,196-200 · Repository facts] [E: .claude/docs/DOCS_STYLE_GUIDE.md:7-14 · Documentation Style Guide].
  - `Makefile` targets (`fmt/*`, `lint/*`, `gen`, `test`, `test-race`, `test-timings`, `pre-commit`, `pre-push`) and `scripts/` (`develop.sh`, `develop/main.go`, `githooks/*`, `oauth2/*`, `gotestsummary`, `check_emdash.sh`) [E: .claude/scripts/format.sh:108-128 · format] [E: .claude/docs/AGENT_FAILURES.md:79-94 · Agent Failure Catalog] [E: .claude/docs/OAUTH2.md:81-92 · Test Scripts].
  - `site/vite.config.mts`, `site/.oxlintrc.jsonc`, `site/.knip.jsonc`, `site/src/api/typesGenerated.ts`, `site/src/theme/*` [E: .claude/skills/frontend-deep-review/roles/react-patterns.md:7,46 · RP3] [E: .claude/skills/frontend-deep-review/roles/reuse-and-organization.md:91 · RO6].
  - `.github/workflows/ci.yaml` and `.github/workflows/doc-check.yaml` [E: .claude/docs/AGENT_FAILURES.md:79 · Agent Failure Catalog] [E: .claude/skills/doc-check/path-priors.md:15 · Decided in CI].
- External CLI tools: `jq`, `realpath`/`readlink`, `make`, `gh`, `git`, `grep`, `sed`, `lsof`, `go` (`deadcode`), `vale`, `oxlint`, `biome`, `knip` [E: .claude/scripts/format.sh:21-24,52 · canonicalize_path] [E: .claude/docs/TESTING.md:290 · Suite Cost] [E: .claude/skills/doc-check/SKILL.md:68,114 · Verify].

## Data

- Hook input JSON schema consumed by `format.sh`: `{"tool_input": {"file_path": "..."}}` or `{"tool_response": {"filePath": "..."}}` [E: .claude/scripts/format.sh:51-52 · format].
- `doc-check` YAML finding schema (`id`, `persona`, `class`, `blocking`, `file`, `line`, `quote`, `evidence`, `rule`, `problem`, `fix`, `verified`) and `doc-check-trace` YAML block parsed downstream to set commit status [E: .claude/skills/doc-check/output.md:12-25,126-153 · Finding schema].
- Sticky PR summary comment marker: `<!-- doc-check-sticky -->` [E: .claude/skills/doc-check/output.md:66,99 · One summary comment].

## Configuration

- `.claude/settings.json` registers the `PostToolUse` `Edit|Write|MultiEdit` command hook [E: .claude/settings.json:2-14 · hooks].
- `.claude/docs/DEV_ISOLATION.md` and `WORKFLOWS.md` document `CODER_DEV_*`, `CODER_TRACE_*`, `CODER_PG_CONNECTION_URL`, `CODER_HOOK_RUN_ALL`, `git config core.hooksPath scripts/githooks`, `git config coder.pre-commit true`, `git config coder.pre-push true` [E: .claude/docs/DEV_ISOLATION.md:13-94 · Default local ports] [E: .claude/docs/OBSERVABILITY.md:54-59 · Tracing] [E: .claude/docs/WORKFLOWS.md:148-169 · Git Hooks].

## Side effects

- `.claude/scripts/format.sh` mutates edited repository files in-place via `make fmt/*` on every Claude Code `Edit`/`Write`/`MultiEdit` tool invocation [E: .claude/settings.json:3-13 · hooks] [E: .claude/scripts/format.sh:108-128 · format].
- `doc-check` (CI mode) posts GitHub PR reviews (`COMMENT`) and creates/updates `<!-- doc-check-sticky -->` PR comments, and resolves outdated review threads [E: .claude/skills/doc-check/output.md:49-108 · Posting in CI].
- `frontend-deep-review` (report mode) posts inline PR review comments on `HEAD_SHA`; self-review mode modifies `site/` code to resolve `blocking` and `should-fix` items [E: .claude/skills/frontend-deep-review/SKILL.md:192-221 · Fix or post].

## Error handling and resilience

- `format.sh` uses `set -euo pipefail`, prevents path traversal outside `repo_root`, skips repo root cleanly (`exit 0`), exits `1` on missing file path or non-existent file, and exits `0` cleanly for unsupported extensions [E: .claude/scripts/format.sh:7,75-99,129-132 · format].
- `doc-check` uses `outcome: error` when workspace/diff/files fail and refuses to post or imply clean docs; enforces prompt-injection defense by reading skill/persona rules from base branch in CI [E: .claude/skills/doc-check/SKILL.md:51 · Gather the change] [E: .claude/skills/doc-check/output.md:154-156 · Run trace].
- `frontend-deep-review` mitigates prompt injection and symlink attacks on external PRs by pinning `BASE`, `HEAD_SHA`, and `RULES_SHA`, stripping closing XML delimiters (`</changed-files>`, `</purpose>`), single-quoting author-controlled paths with `-e` and `--` guards, and inspecting git objects instead of checking out untrusted branches (avoiding `scripts/githooks/post-checkout` execution) [E: .claude/skills/frontend-deep-review/SKILL.md:82-117 · Scope the diff] [E: .claude/skills/frontend-deep-review/reviewer-prompt.md:26-87 · Reviewer prompt].

## Tests

- No automated unit tests exist in `.claude/`.
- Rules and conventions are enforced via repo linters (`make lint/emdash`, `make lint/markdown`, `make lint/prose`, `make lint/docs-html`, `make lint/docs-manifest`, `make lint/go`, `pnpm check`, `pnpm lint`, `knip`, `oxlint`, `biome`) referenced across the docs and skills [E: .claude/skills/doc-check/SKILL.md:66-68 · Run the deterministic checks] [E: .claude/skills/frontend-deep-review/SKILL.md:39-40 · Frontend Deep Review].

## Features implemented here

- Automated `PostToolUse` multi-language formatting hook (`format.sh` + `settings.json`) [E: .claude/settings.json:1-15 · hooks].
- Complete backend, frontend, database, OAuth2, observability, dev isolation, testing, and troubleshooting engineering canon (`.claude/docs/*`).
- 8-persona verified documentation CI and author self-check framework (`doc-check` + `write-docs`) [E: .claude/skills/doc-check/SKILL.md:87-135 · Workflow].
- 8-role parallel frontend deep review distilled from historical PR reviews (`frontend-deep-review`) plus `FE1-FE10` gate (`frontend-review`) and general `code-review` [E: .claude/skills/frontend-deep-review/SKILL.md:6-28 · Frontend Deep Review].

## Markers

- `CD4` mentions auditing `TODO` comments in reviewed diffs, and `DOC_STYLE_GUIDE` cites `<!-- Code generated by 'make docs/...' DO NOT EDIT -->` [E: .claude/skills/frontend-deep-review/roles/comments-and-docs.md:64 · CD4] [E: .claude/docs/DOCS_STYLE_GUIDE.md:354 · Auto-Generated Content]. No active `TODO`/`FIXME` implementation markers exist in `.claude/`.

## Findings

1. **Internal contradiction on `(Premium)` H1 title suffix between `DOCS_STYLE_GUIDE.md` and `doc-check`/`write-docs` (P2)**: `.claude/docs/DOCS_STYLE_GUIDE.md:57-64` instructs authors to add a `(Premium)` suffix to H1 headings (`# Template Insights (Premium)`) and `"state": ["premium"]` in `docs/manifest.json`, whereas `.claude/skills/doc-check/SKILL.md:198` explicitly states "Titles and H1s carry no state suffix" and `docs/manifest.json` must not be edited directly (`make gen/docs-manifest` compiles `docs/manifest/**/*.yml`), and `.claude/skills/write-docs/SKILL.md:228-229` agrees ("with no suffix in the title") [E: .claude/docs/DOCS_STYLE_GUIDE.md:57-64,280 · Premium Feature Callout] [E: .claude/skills/doc-check/SKILL.md:196-198 · Repository facts] [E: .claude/skills/write-docs/SKILL.md:228-229 · Pre-handoff checklist].
2. **`format.sh` fails on deleted files and skips `.yml`/`.yaml`/`.sql`/`.proto` extensions (P3)**: Because `PostToolUse` runs on `Edit|Write|MultiEdit` (not deletion) and checks `[[ ! -f "$file_path" ]]`, any invocation on a removed/missing file exits 1; additionally, `format.sh` only handles `go`, `js|jsx|ts|tsx`, `tf|tfvars`, `sh`, and `md` (leaving `.yaml`/`.json`/`.css` unformatted) [E: .claude/scripts/format.sh:96-133 · format].
3. **Multiple overlapping review skill frameworks without unified invocation precedence (P3)**: `.claude/skills/` provides `code-review` (single-pass), `frontend-review` (`FE1-FE10`), and `frontend-deep-review` (8-role checkpoint audit), while `.agents/skills/deep-review/` adds a 14-role cross-domain review whose `frontend-reviewer` only cites `FE1-FE10` rather than `frontend-deep-review` [E: .claude/skills/code-review/SKILL.md:3 · frontmatter] [E: .claude/skills/frontend-review/SKILL.md:109-111 · Notes] [E: .claude/skills/frontend-deep-review/SKILL.md:36-40 · When to run].
4. **Prompt references to hardcoded MCP tool names assume `.mcp.json` Claude naming (P3)**: `.claude/docs/GO.md:14-17` and `.claude/docs/TROUBLESHOOTING.md:143-156` list `mcp__go-language-server__*` and `mcp__typescript-language-server__*`, though both documents properly qualify that other harnesses name the operations differently [E: .claude/docs/GO.md:10-17 · Go LSP Navigation] [E: .claude/docs/TROUBLESHOOTING.md:136-156 · LSP Debugging].
5. **`frontend-deep-review/roles/react-patterns.md` cites both `oxlint` and `Biome` exhaustive-deps rules (Info)**: Line 46 notes both `site/.oxlintrc.jsonc` (`react/exhaustive-deps`) and Biome (`lint/correctness/useExhaustiveDependencies`), reflecting the repo's dual-linter setup in `site/package.json` (`biome` + `oxlint` + `lint:compiler`) [E: .claude/skills/frontend-deep-review/roles/react-patterns.md:46 · RP3] [E: site/package.json:16-19 · scripts].

## Doc discrepancies

- **`DOCS_STYLE_GUIDE.md` vs `doc-check` / `write-docs` on `(Premium)` H1 suffix & `manifest.json`**: `DOCS_STYLE_GUIDE.md:59` teaches adding `(Premium)` to H1 and editing `docs/manifest.json`, whereas lines 280 of the same file and both `doc-check/SKILL.md:196-198` and `write-docs/SKILL.md:228-229` specify editing `docs/manifest/**/*.yml` and keeping titles free of state suffixes [E: .claude/docs/DOCS_STYLE_GUIDE.md:59,280 · Premium Feature Callout] [E: .claude/skills/doc-check/SKILL.md:196-198 · Repository facts].
- **`DOCS_STYLE_GUIDE.md` vs `contributing/documentation.md` on shell code block language & Troubleshooting**: `DOCS_STYLE_GUIDE.md:191,208` uses `sh` and routes Troubleshooting out of `docs/` to Pylon (lines 301-310), whereas `contributing/documentation.md:86-87` specifies `console` instead of `bash` and makes no mention of Pylon routing [E: .claude/docs/DOCS_STYLE_GUIDE.md:191,301-310 · Troubleshooting] [E: contributing/documentation.md:86-87 · Code font].
- **Biome vs Prettier / ESLint mentions**: `.claude/skills/frontend-deep-review/SKILL.md:39` and `roles/react-patterns.md:46` reflect current `biome` + `oxlint` + `knip` tooling in `site/package.json`, while `.claude/docs/FRONTEND_PATTERNS.md:108` cites `biome-ignore` accurately [E: .claude/docs/FRONTEND_PATTERNS.md:108 · FE2] [E: site/package.json:10-23 · scripts].

## Completeness

- All 39 tracked files in `meta-claude` (`5,598` total lines) were read sequentially from line 1 to their final line via `read_file`.
- `lines_read == lines` for every file (`5,598 / 5,598`, `100%`).

## File by file

| File | Category | Language | Read Policy | Lines | Lines Read | Notes |
|---|---|---|---|---:|---:|---|
| `.claude/docs/AGENT_FAILURES.md` | AGENT_CONFIG | Markdown | FULL | 164 | 164 | Structured catalog of 9 repeatable agent failure modes |
| `.claude/docs/ARCHITECTURE.md` | AGENT_CONFIG | Markdown | FULL | 126 | 126 | High-level platform, Tailnet, Agent, RBAC, OSS/Enterprise overview |
| `.claude/docs/DATABASE.md` | AGENT_CONFIG | Markdown | FULL | 279 | 279 | Migrations, SQLC, enum txn rule, `InTx` safety, audit table |
| `.claude/docs/DEV_ISOLATION.md` | AGENT_CONFIG | Markdown | FULL | 131 | 131 | Worktree port offsets, `.coderv2` isolation, collision risks, cleanup |
| `.claude/docs/DOCS_STYLE_GUIDE.md` | AGENT_CONFIG | Markdown | FULL | 379 | 379 | Docs structure, verification checklist, manifest, redirects |
| `.claude/docs/FRONTEND_PATTERNS.md` | AGENT_CONFIG | Markdown | FULL | 268 | 268 | Authoritative FE1 to FE10 frontend rule contract |
| `.claude/docs/GO.md` | AGENT_CONFIG | Markdown | FULL | 295 | 295 | Modern Go 1.18-1.26 idioms, LSP tools, comment style, pitfalls |
| `.claude/docs/OAUTH2.md` | AGENT_CONFIG | Markdown | FULL | 152 | 152 | RFC compliance, `WriteOAuth2Error`, `AsSystemRestricted`, test scripts |
| `.claude/docs/OBSERVABILITY.md` | AGENT_CONFIG | Markdown | FULL | 150 | 150 | Dev logs, tracing headers, Prometheus metrics, failure checklist |
| `.claude/docs/PR_STYLE_GUIDE.md` | AGENT_CONFIG | Markdown | FULL | 215 | 215 | PR title format, soft wrapping, body structure, draft default |
| `.claude/docs/TESTING.md` | AGENT_CONFIG | Markdown | FULL | 294 | 294 | Concurrency, `quartz`, wait rules, fixture cost, `*_internal_test.go` |
| `.claude/docs/TROUBLESHOOTING.md` | AGENT_CONFIG | Markdown | FULL | 242 | 242 | Root-cause debugging workflow, LSP commands, common errors |
| `.claude/docs/WORKFLOWS.md` | AGENT_CONFIG | Markdown | FULL | 298 | 298 | Feature checklist, `develop.sh`, naming, Swagger, git hooks |
| `.claude/scripts/format.sh` | AGENT_CONFIG | Shell | FULL | 133 | 133 | PostToolUse auto-formatter wrapping `make fmt/*` with path check |
| `.claude/settings.json` | AGENT_CONFIG | JSON | FULL | 15 | 15 | Claude Code PostToolUse hook registration |
| `.claude/skills/code-review/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 101 | 101 | Single-pass code review skill |
| `.claude/skills/doc-check/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 202 | 202 | Multi-persona docs CI/self-check orchestrator skill |
| `.claude/skills/doc-check/output.md` | AGENT_CONFIG | Markdown | FULL | 156 | 156 | Finding schema, sticky comment template, `doc-check-trace` YAML |
| `.claude/skills/doc-check/path-priors.md` | AGENT_CONFIG | Markdown | FULL | 65 | 65 | Changed-path documentation priors (`nodocs` vs strong prior) |
| `.claude/skills/doc-check/personas/accuracy.md` | AGENT_CONFIG | Markdown | FULL | 30 | 30 | `doc-check` Fact Checker persona |
| `.claude/skills/doc-check/personas/audience.md` | AGENT_CONFIG | Markdown | FULL | 30 | 30 | `doc-check` Reader Advocate persona |
| `.claude/skills/doc-check/personas/consistency.md` | AGENT_CONFIG | Markdown | FULL | 36 | 36 | `doc-check` Continuity Editor persona |
| `.claude/skills/doc-check/personas/coverage.md` | AGENT_CONFIG | Markdown | FULL | 55 | 55 | `doc-check` Cartographer persona |
| `.claude/skills/doc-check/personas/language.md` | AGENT_CONFIG | Markdown | FULL | 37 | 37 | `doc-check` Copy Editor persona |
| `.claude/skills/doc-check/personas/learner.md` | AGENT_CONFIG | Markdown | FULL | 30 | 30 | `doc-check` Newcomer persona |
| `.claude/skills/doc-check/personas/structure.md` | AGENT_CONFIG | Markdown | FULL | 33 | 33 | `doc-check` Architect persona |
| `.claude/skills/doc-check/personas/verifier.md` | AGENT_CONFIG | Markdown | FULL | 49 | 49 | `doc-check` Skeptic verifier persona |
| `.claude/skills/frontend-deep-review/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 249 | 249 | Parallel 8-role frontend PR audit skill |
| `.claude/skills/frontend-deep-review/reviewer-prompt.md` | AGENT_CONFIG | Markdown | FULL | 138 | 138 | Prompt template and anti-injection rules for frontend reviewers |
| `.claude/skills/frontend-deep-review/roles/comments-and-docs.md` | AGENT_CONFIG | Markdown | FULL | 101 | 101 | Checkpoints `CD1` to `CD6` |
| `.claude/skills/frontend-deep-review/roles/data-flow.md` | AGENT_CONFIG | Markdown | FULL | 116 | 116 | Checkpoints `DF1` to `DF7` |
| `.claude/skills/frontend-deep-review/roles/react-patterns.md` | AGENT_CONFIG | Markdown | FULL | 131 | 131 | Checkpoints `RP1` to `RP8` |
| `.claude/skills/frontend-deep-review/roles/reuse-and-organization.md` | AGENT_CONFIG | Markdown | FULL | 101 | 101 | Checkpoints `RO1` to `RO6` |
| `.claude/skills/frontend-deep-review/roles/simplicity-and-dead-code.md` | AGENT_CONFIG | Markdown | FULL | 117 | 117 | Checkpoints `SD1` to `SD7` |
| `.claude/skills/frontend-deep-review/roles/styling-and-accessibility.md` | AGENT_CONFIG | Markdown | FULL | 100 | 100 | Checkpoints `SA1` to `SA6` |
| `.claude/skills/frontend-deep-review/roles/tests-and-stories.md` | AGENT_CONFIG | Markdown | FULL | 113 | 113 | Checkpoints `TS1` to `TS7` |
| `.claude/skills/frontend-deep-review/roles/types-and-naming.md` | AGENT_CONFIG | Markdown | FULL | 103 | 103 | Checkpoints `TN1` to `TN6` |
| `.claude/skills/frontend-review/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 113 | 113 | Diff-scoped FE1-FE10 self-review gate |
| `.claude/skills/write-docs/SKILL.md` | AGENT_CONFIG | Markdown | FULL | 251 | 251 | Source-verified documentation authoring workflow |
