# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T12:48:20-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 5 in flight (`55 of 80` modules verified and committed; Batches 5A, 5B, 5C, 5D active on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap: Isolated worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119` on `factory/plan-20261119`.
- [x] A1 Census: Enumerated all `13,258` tracked files (`0` untracked) across `80` modules into `01-analysis/coverage-ledger.csv` and `01-analysis/repo-census.md`.
- [x] A2 Intent Layer: Read all 27 core intent artifacts end to end; wrote `01-analysis/intent-inventory.md` and `01-analysis/claims-register.md` (`80` claims `CLM-001`..`CLM-080`).
- [x] A3 CATALOG & STRUCTURED: Cataloged all `4,091` binary assets (`_working/notes/catalog-summary.md`, `CATALOGED`) and parsed all `93` lockfiles/generated/fixtures (`_working/notes/structured-summary.md`, `PARSED`).
- [x] A3 Waves 1-4 FULL Modules (`55 of 80` modules verified, spot-checked, and marked `READ_FULL`): `927` FULL files (`180,289` lines read), including Wave 4 (`coderd-provisionerdserver`, `coderd-externalauth`, `meta-github`, `coderd-coderdtest`, `site-testHelpers`).
- [x] A4 Cross-Cutting Sweep: Wrote `01-analysis/cross-cutting.md`.
- [x] A5 Git History: Wrote `01-analysis/git-history.md`.
- [x] A6 Sandbox Reality Check: Wrote `01-analysis/build-and-run-report.md`.
- [x] A7 Pre-Synthesis Test Inventory: Wrote `_working/notes/a7-test-inventory.md`.
- [x] Shard Tooling: Built `_working/shards.json` (`145` shards for remaining `25` modules) and `_working/compile_sharded_dossier.py`.
- [x] D1 Validator Baseline: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors).

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `5,111` (`927` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `38.6%` of files; `55 of 80` modules verified = `68.8%`)
- Pending `FULL`: `8,147` files (`1,683,743` lines remaining across `25` modules)

## In-Flight Items (Wave 5, `Model: inherit`, 4 Single-Shard Modules)
- [ ] Batch 5A (`19cb5bb6`): `examples` (`82` FULL / `10,132` lines)
- [ ] Batch 5B (`c3328622`): `coderd-httpmw` (`78` FULL / `14,331` lines)
- [ ] Batch 5C (`300d818e`): `enterprise-core` (`29` FULL / `14,872` lines)
- [ ] Batch 5D (`14210cfa`): `coderd-rbac` (`52` FULL / `14,873` lines)

## Next Concrete Action
1. Commit Checkpoint 4 (`55 of 80` modules verified).
2. As Batches 5A-5D return (`59 of 80` modules verified), spot-check, validate, commit Checkpoint 5, and roll immediately into multi-part sharded modules starting with `site-static` (2 shards) + `coderd-notifications` (2 shards), then `enterprise-cli` (2) + `tailnet` (2), `scaletest` (2) + `site-api` (2), etc.

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
