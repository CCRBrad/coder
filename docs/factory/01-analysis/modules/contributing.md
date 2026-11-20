# Module Dossier: contributing

Pack version: 1 | Generated: 2026-11-20T12:28:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

## Purpose

The `contributing/` directory provides human-facing contributor guides supplementing root `CONTRIBUTING.md` [E: contributing/AI_CONTRIBUTING.md:4 · AI Contribution Guidelines]. It covers six domains: AI-authored PR disclosure and verification rules (`AI_CONTRIBUTING.md`), Go backend architecture, testing utilities, and database recipes (`backend.md`), customer documentation style conventions (`documentation.md`), React/TypeScript frontend architecture and testing (`frontend.md`), and external `coder/registry` Terraform module and template authoring (`modules.md`, `templates.md`) [E: contributing/backend.md:1-14 · Backend] [E: contributing/documentation.md:1-4 · Documentation] [E: contributing/frontend.md:1-10 · Frontend] [E: contributing/modules.md:1-4 · Contribute modules] [E: contributing/templates.md:1-4 · Contribute templates].

## Public interface

Human-readable Markdown guides (no runtime code or exported APIs):

- `contributing/AI_CONTRIBUTING.md`: Disclosure, human account ownership, and manual verification evidence policy for AI-primary PRs [E: contributing/AI_CONTRIBUTING.md:1-32 · AI Contribution Guidelines].
- `contributing/backend.md`: Backend tech stack, package map, test helper reference, onboarding quiz, and DB migration/fixture recipes [E: contributing/backend.md:1-219 · Backend].
- `contributing/documentation.md`: Legacy/general documentation style, UI formatting, placeholder backtick rule, and product capitalization glossary [E: contributing/documentation.md:1-176 · Documentation].
- `contributing/frontend.md`: Frontend local dev setup, directory layout, routing, React Query fetching pattern, accessibility, styling, and testing guide [E: contributing/frontend.md:1-335 · Frontend].
- `contributing/modules.md`: Step-by-step guide to creating, testing (Bun + Docker), versioning, and submitting modules to `github.com/coder/registry` [E: contributing/modules.md:1-386 · Contribute modules].
- `contributing/templates.md`: Step-by-step guide to building, testing, and submitting full workspace templates to `github.com/coder/registry` [E: contributing/templates.md:1-537 · Contribute templates].

## Internal structure and key flows

- **AI contribution workflow** (`AI_CONTRIBUTING.md`): Requires PR disclosure when AI is the primary author, forbids bot-opened PRs, and mandates manual verification with before/after screenshots for UI or terminal/API output for backend/CLI changes [E: contributing/AI_CONTRIBUTING.md:3-25 · Verification & Evidence].
- **Backend onboarding flow** (`backend.md`): Links platform architecture docs, inventories forked/Coder Go dependencies, catalogs every top-level Go package and test harness (`clitest`, `ptytest`, `coderdtest`, `testutil`, `dbtestutil`, `quartz`), poses a 4-question architecture quiz, and documents `create_migration.sh`, `create_fixture.sh`, and `pg_dump` full-dump creation [E: contributing/backend.md:15-219 · Backend].
- **Frontend onboarding flow** (`frontend.md`): Contrasts standalone Vite (`CODER_HOST=... pnpm dev`) vs. full stack (`./scripts/develop.sh`), documents React/Tailwind/Formik/Yup/TanStack Query usage, explains co-located data fetching vs. legacy `Page`/`PageView` split, and classifies tests into Playwright E2E, Vitest unit/integration, and Storybook + Pixel visual tests (including `within` scoping for `ByRole` queries) [E: contributing/frontend.md:11-335 · Frontend].
- **Documentation authoring rules** (`documentation.md`): Sets tone/voice, links Vale (`make lint/prose`) and third-party style manuals, mandates backticks around `<placeholder>` tags to avoid HTML tag stripping in Markdown rendering, and lists product capitalization rules (notably lowercase `code-server`) [E: contributing/documentation.md:5-176 · Documentation].
- **Registry contribution flows** (`modules.md`, `templates.md`): Both target the external `coder/registry` repository (not `coder/coder`), detailing namespace creation (`registry/[your-username]/`), Terraform `coder_script`/`coder_agent` patterns, Bun test commands (`bun test`, `bun fmt`), semver bumping (`./.github/scripts/version-bump.sh`), and `coder templates push` / `coder create` smoke testing [E: contributing/modules.md:25-324 · Setup your development environment] [E: contributing/templates.md:30-416 · Setup your development environment].

## Dependencies

Referenced repositories, files, and external tools:

- Root repo references: `CONTRIBUTING.md`, `docs/install/plan/sizing/index.md`, `docs/install/plan/architecture.md`, `docs/.style/style-guide/README.md`, `.vale.ini`, `scripts/develop.sh`, `scripts/remote_playwright.sh`, `coderd/database/migrations/create_migration.sh`, `coderd/database/migrations/create_fixture.sh`, `site/package.json` [E: contributing/AI_CONTRIBUTING.md:4 · AI Contribution Guidelines] [E: contributing/backend.md:19-192 · Platform Architecture] [E: contributing/documentation.md:36 · Tools] [E: contributing/frontend.md:19-268 · Running the UI].
- External repo references (`coder/registry`): `./scripts/new_module.sh`, `./.github/scripts/version-bump.sh`, `.agents/skills/coder-templates/SKILL.md` [E: contributing/modules.md:93,323 · Create your first module] [E: contributing/templates.md:18 · What are Coder templates].
- External tools cited: Go, `go-chi/chi`, `golang-migrate/migrate`, `coder/serpent`, `coder/guts`, PostgreSQL/`pg_dump`, React, TypeScript, Vite, `react-router`, TanStack Query, Vitest, Playwright, Storybook, `@coder/pixel-storybook`, pnpm, Tailwind CSS, `shadcn/ui`, Formik, Yup, Vale, Terraform, Docker/Colima/OrbStack, Bun [E: contributing/backend.md:31-46 · Tech Stack] [E: contributing/frontend.md:34-249 · Tech Stack Overview] [E: contributing/documentation.md:35 · Tools] [E: contributing/modules.md:21-23,271 · Prerequisites].

## Data

- `contributing/frontend.md:27` documents default local `./scripts/develop.sh` credentials: `admin@coder.com` and `SomeSecurePassword!` (standard non-secret dev defaults matching `scripts/develop/main.go` and `.agents/skills/deploy-ephemeral/seed.sh`) [E: contributing/frontend.md:27 · Running the UI].
- No runtime schemas or persistent stores live in `contributing/`.

## Configuration

- Documents environment variables and CLI flags for local tooling: `CODER_HOST` for standalone frontend dev [E: contributing/frontend.md:16 · Running the UI], `CODER_AGENT_TOKEN` in Terraform template examples [E: contributing/templates.md:163 · Build your template], and `.vale.ini` for documentation linting [E: contributing/documentation.md:36 · Tools].

## Side effects

- None (documentation files only). Instructions describe local DB resets, `pg_dump` snapshots, Docker test containers, and `coder templates push` commands for contributors.

## Error handling and resilience

- `contributing/modules.md` and `contributing/templates.md` include "Common issues and solutions" troubleshooting sections covering Docker `--network=host` on macOS (Colima/OrbStack), icon paths, Terraform syntax, and agent connectivity [E: contributing/modules.md:270-272,353-369 · Common issues and solutions] [E: contributing/templates.md:490-512 · Common issues and solutions].
- `contributing/backend.md` warns to desensitize PII/OAuth tokens/secrets when generating `pg_dump` migration fixtures [E: contributing/backend.md:209-210 · Database fixtures].

## Tests

- No automated tests live in `contributing/` (Markdown only).
- Documents testing frameworks and commands (`make test`, `pnpm run playwright:test`, `bun test`, `make lint/prose`) [E: contributing/backend.md:89-133 · Testing] [E: contributing/frontend.md:251-335 · Testing] [E: contributing/documentation.md:37 · Tools] [E: contributing/modules.md:255-268 · Test your module].

## Features implemented here

- Contributor onboarding documentation for AI disclosure, backend Go architecture, frontend React patterns, documentation style, and Coder Registry modules/templates.

## Markers

- No `TODO`/`FIXME`/`HACK` markers present across the 6 files.

## Findings

1. **Outdated frontend testing and library claims conflict with `site/package.json` and `.claude/docs/FRONTEND_PATTERNS.md` (P2)**: `contributing/frontend.md` specifies TanStack Query v4 (`tanstack.com/query/v4`) while `site/package.json` ships `@tanstack/react-query@5.82.0`; requires Storybook interaction tests (`play` assertions) while `FRONTEND_PATTERNS.md` FE1 prohibits assertions in `play` functions and assigns behavior tests to Vitest + `userEvent`; and lists `site/src/util` while the actual directory is `site/src/utils` (and `site/src/util` does not exist) [E: contributing/frontend.md:38,63,89,99,188-189,287 · Frontend] [E: site/package.json:98 · dependencies] [E: .claude/docs/FRONTEND_PATTERNS.md:38-42 · FE1].
2. **Literal em dashes and en dashes violate the repository em-dash ban (P3)**: `contributing/AI_CONTRIBUTING.md:6` (U+2014), `contributing/backend.md:13` (U+2014), and `contributing/frontend.md:256,285` (U+2013) use em/en dashes disallowed by `AGENTS.md` and `scripts/check_emdash.sh` (which only scans diffs unless `--all` is passed) [E: contributing/AI_CONTRIBUTING.md:6 · AI Contribution Guidelines] [E: contributing/backend.md:13 · Backend] [E: contributing/frontend.md:256,285 · Testing] [E: scripts/check_emdash.sh:17-37 · check_emdash].
3. **Minor typos and stale instructions in `contributing/documentation.md` (P3)**: Contains typos (`your using` instead of `you're using` on line 80; `cold font` instead of `code font` on line 123) and does not reference the canonical `docs/.style/content-guidelines.md` routing rules (e.g., routing Troubleshooting to Pylon rather than docs), which are instead tracked in `.claude/docs/DOCS_STYLE_GUIDE.md` [E: contributing/documentation.md:80,123 · How to format text] [E: .claude/docs/DOCS_STYLE_GUIDE.md:5-15,301-310 · Documentation Style Guide].
4. **Placeholder module/template snippet bug in `contributing/modules.md` (P3)**: In the `git-clone` Terraform example, `output "repo_dir"` uses shell syntax `"${var.base_dir}/$(basename ${var.url} .git)"` inside a Terraform HCL string literal rather than HCL `basename(...)` / `trimsuffix(...)` functions, so `$(basename ...)` would remain an unexpanded literal string in Terraform output [E: contributing/modules.md:161-164 · Implement your module].

## Doc discrepancies

- **TanStack Query version**: `contributing/frontend.md:38,99` documents v4; `site/package.json:98` uses `@tanstack/react-query@5.82.0` (v5) and `.claude/skills/frontend-deep-review/roles/react-patterns.md:33` relies on v5 behavior (`useQuery` has no `onSuccess`) [E: contributing/frontend.md:38,99 · Tech Stack Overview] [E: site/package.json:98 · dependencies] [E: .claude/skills/frontend-deep-review/roles/react-patterns.md:33 · RP2].
- **`site/src/util` vs `site/src/utils`**: `contributing/frontend.md:63` lists `util` under `src/`, whereas line 89 writes `src/utils` and only `site/src/utils` exists on disk [E: contributing/frontend.md:63,89 · Structure].
- **Storybook interaction tests vs FE1**: `contributing/frontend.md:188-189,287` prescribes component tests using Storybook `play` interactions, contradicting `.claude/docs/FRONTEND_PATTERNS.md:38-42` (FE1) and `AGENTS.md` [E: contributing/frontend.md:188-189,287 · Components and Modules] [E: .claude/docs/FRONTEND_PATTERNS.md:38-42 · FE1].
- **`coderd/httpmw` vs root `httpmw`**: Both `coderd/httpmw` (linked at `contributing/backend.md:58`) and root `httpmw` exist in the repository; `backend.md` documents `coderd/httpmw` and omits root `httpmw` [E: contributing/backend.md:58 · Repository Structure].
- **Dual style guides**: `contributing/documentation.md` overlaps with `docs/.style/style-guide/` and `.claude/docs/DOCS_STYLE_GUIDE.md`, and uses slightly different guidance (e.g., `contributing/documentation.md:86-87` specifies `console` for CLI code blocks while `.claude/docs/DOCS_STYLE_GUIDE.md:191-218` uses `sh`) [E: contributing/documentation.md:86-87 · Code font] [E: .claude/docs/DOCS_STYLE_GUIDE.md:191-218 · Command Examples].

## Completeness

- All 6 tracked files in `contributing` (`1,685` total lines) were read sequentially from line 1 to their final line via `read_file`.
- `lines_read == lines` for every file (`1,685 / 1,685`, `100%`).

## File by file

| File | Category | Language | Read Policy | Lines | Lines Read | Notes |
|---|---|---|---|---:|---:|---|
| `contributing/AI_CONTRIBUTING.md` | DOCS | Markdown | FULL | 32 | 32 | AI PR disclosure, human ownership, manual verification policy |
| `contributing/backend.md` | DOCS | Markdown | FULL | 219 | 219 | Go backend architecture, stack, packages, test helpers, DB recipes |
| `contributing/documentation.md` | DOCS | Markdown | FULL | 176 | 176 | Docs style, Vale, UI/code formatting, product capitalization |
| `contributing/frontend.md` | DOCS | Markdown | FULL | 335 | 335 | Frontend dev setup, routing, React Query, Tailwind, Storybook/Vitest |
| `contributing/modules.md` | DOCS | Markdown | FULL | 386 | 386 | External `coder/registry` Terraform module creation and Bun test guide |
| `contributing/templates.md` | DOCS | Markdown | FULL | 537 | 537 | External `coder/registry` workspace template authoring guide |
