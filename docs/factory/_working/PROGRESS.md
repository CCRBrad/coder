# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T12:41:10-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

## Pinned Inputs
- REPO: `/Users/bradstrawbridge/.agents/workspaces/coder` (remote `https://github.com/coder/coder.git`)
- REF: `main` (`9839406ff7c97859434761d2a356d7b07183502d`, commit date `2026-11-02 21:04:13 +0100`)
- PRODUCT_GOALS: Infer target from existing plans and code (record as `ASM-001` for owner confirmation)
- CONSTRAINTS: None stated (apply repository AGENTS.md rules, zero em/en/spaced-double hyphens, read-only outside `docs/factory/`)
- MODE: `autonomous` (Path B: full repository analysis in multi-wave checkpoints)
- EXECUTION_ALLOWED: `sandbox`
- GITHUB_METADATA: `yes` (`gh` authenticated)
- STRICT_EVERY_LINE: `false`
- PARALLEL_AGENTS: `4`
- OUTPUT_DIR: `docs/factory/` on branch `factory/plan-20261119` in worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119`

## Current Step
- Step: A3 Deep Read Wave 4 in flight (`50 of 81` modules verified and committed; Batches 4A, 4B, 4C, 4D active on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap: Isolated worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119` on `factory/plan-20261119`.
- [x] A1 Census: Enumerated all `13,258` tracked files (`0` untracked) into `01-analysis/coverage-ledger.csv` and `01-analysis/repo-census.md`.
- [x] A2 Intent Layer: Read all 27 core intent artifacts end to end; wrote `01-analysis/intent-inventory.md` and `01-analysis/claims-register.md` (`80` claims `CLM-001`..`CLM-080`).
- [x] A3 CATALOG & STRUCTURED: Cataloged all `4,091` binary assets (`_working/notes/catalog-summary.md`, `CATALOGED`) and parsed all `93` lockfiles/generated/fixtures (`_working/notes/structured-summary.md`, `PARSED`).
- [x] A3 Waves 1-3 FULL Modules (`50 of 81` modules verified, spot-checked, and marked `READ_FULL`): `787` FULL files (`128,922` lines read), including `site-e2e`, `site-utils`, and `coderd-workspaceapps`.
- [x] A4 Cross-Cutting Sweep: Wrote `01-analysis/cross-cutting.md` (`783` core routes, `184` enterprise routes, `588` UI routes, `190` CLI commands, `579` `CODER_*` env vars, `1,397` migrations, `136` redacted `gitleaks` hits).
- [x] A5 Git History: Wrote `01-analysis/git-history.md` (`17,593` commits, `305` contributors, `10` releases, `50` Actions runs).
- [x] A6 Sandbox Reality Check: Wrote `01-analysis/build-and-run-report.md` (`go build -tags slim`, `go test`, `go vet` all exit `0`).
- [x] D1 Validator Baseline: Built `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors across all completed files).

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `4,971` (`787` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `37.5%` of files; `50 of 81` modules verified)
- Pending `FULL`: `8,287` files (`1,735,110` lines remaining across `31` modules)

## In-Flight Items (Wave 4, `Model: inherit`, <=16k lines per worker)
- [ ] Batch 4A: `coderd-coderdtest` (`22` FULL / `6,831` lines) + `site-testHelpers` (`21` FULL / `9,114` lines)
- [ ] Batch 4B: `coderd-externalauth` (`25` FULL / `10,866` lines)
- [ ] Batch 4C: `meta-github` (`60` FULL / `12,151` lines)
- [ ] Batch 4D: `coderd-provisionerdserver` (`12` FULL / `12,405` lines)

## Next Concrete Action
1. Commit Checkpoint 3 (`site-e2e`, `site-utils`, `coderd-workspaceapps` -> `50/81` modules verified).
2. As Batches 4A-4D return, spot-check `>=2` files each, validate with `validate_pack.py --apply-verified` (`55/81` modules verified), and immediately fan out Wave 5 (`site-static`, `examples`, `coderd-httpmw`, `enterprise-core`, `coderd-rbac`, `coderd-notifications`, `enterprise-cli`, `tailnet`, `scaletest`).

## Blockers
- `flash` subagent model hit HTTP 429 (`RESOURCE_EXHAUSTED`); switched workers to `Model: inherit` with smaller `<=16k`-line slices to prevent context summarization.
