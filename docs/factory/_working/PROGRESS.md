# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-19T21:46:15-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md)

## Pinned Inputs
- REPO: `/Users/bradstrawbridge/.agents/workspaces/coder` (remote `https://github.com/coder/coder.git`)
- REF: `main` (`9839406ff7c97859434761d2a356d7b07183502d`, commit date `2026-11-02 21:04:13 +0100`)
- PRODUCT_GOALS: Infer target from existing plans and code (record as `ASM-001` for owner confirmation)
- CONSTRAINTS: None stated (apply repository AGENTS.md rules, zero em/en/spaced-double hyphens, read-only outside `docs/factory/`)
- MODE: `autonomous`
- EXECUTION_ALLOWED: `sandbox`
- GITHUB_METADATA: `yes` (`gh` authenticated)
- STRICT_EVERY_LINE: `false`
- PARALLEL_AGENTS: `4`
- OUTPUT_DIR: `docs/factory/` on branch `factory/plan-20261119` in worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119`

## Current Step
- Step: A1 Census complete; PAUSED BEFORE A2/A3 due to verified full-coverage scale blocker (`9,074` `FULL` files / `1,864,032` lines).

## Completed Items
- [x] A0 Bootstrap: Verified remote (`https://github.com/coder/coder.git`), default branch (`main`), pinned SHA (`9839406ff7c97859434761d2a356d7b07183502d`), zero submodules, clean owner working copy, and available CLI tools (`rg`, `jq`, `gh`, `pdftotext`, `gitleaks`, `go`, `node`, `pnpm`, `npm`).
- [x] A0 Bootstrap: Created isolated git worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119` on branch `factory/plan-20261119` and created `docs/factory/` layout.
- [x] A1 Census: Enumerated all `13,258` tracked files (`0` untracked non-ignored files) using NUL-delimited `git ls-files -z` (`0` path quoting errors), wrote RFC 4180 `01-analysis/coverage-ledger.csv` and `01-analysis/repo-census.md`.

## Remaining Uncovered Inventory (Exact Ledger Totals)
- `FULL` (line-by-line human-authored reads required): **9,074 files**, **1,864,032 lines** across **81 modules** (all `PENDING`, `0` lines read).
- `STRUCTURED` (lockfiles, generated `.pb.go`/`.sql.go`/OpenAPI/snapshots, fixtures >500 lines): **93 files**, **264,779 lines** (all `PENDING`).
- `CATALOG` (binaries, Storybook/Pixel PNGs, images): **4,091 files**, **0 text lines** (all `PENDING`).
- Remaining pipeline steps: A2 (Intent layer), A3 (Deep read across all 81 modules), A4 (Cross-cutting sweep), A5 (Git history), A6 (Sandbox build/test reality check), A7 (Test assessment), A8 (Synthesis), A9 (Target state), A10 (Planning Pack 02-product through 06-factory), A11 / Part D (Validator + Claim Audit + Executability Audit).

## Blockers
- **Full-Coverage Scale Blocker (Rule 3 Honesty Stop):** Reading `9,074` human-authored files (`1,864,032` lines) end to end in `<=500`-line ranges without fabricating coverage or silently narrowing scope exceeds single-session context and model quota limits (requires multi-session batch execution or an explicit module-scoped subset authorized by the owner).

## Next Concrete Action
Await owner direction to either:
1. Authorize a multi-session long-running `/goal` or `/teamwork` continuation resuming directly from `docs/factory/_working/PROGRESS.md` and `docs/factory/01-analysis/coverage-ledger.csv` in batches of modules;
2. Explicitly scope the Planning Pack to specific modules of `coder/coder` (for example `aibridge`, `coderd-x`, `provisioner`, or `cli`); or
3. Target a smaller VEG repository (`BL-BE`, `BL-FE`, `ai-rooftool`, `capital-city-command`, `roofing-company-os`, or `improvised-intelligence`) instead of upstream `coder/coder`.
