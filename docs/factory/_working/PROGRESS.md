# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:05:10-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 9 in flight (`65 of 80` modules verified and committed; `helm` Parts 1-3 + `site-components` Part 1 running across 4 parallel `inherit` workers).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-8 FULL Modules (`65 of 80` modules = `81.3%` verified, spot-checked, compiled, and marked `READ_FULL`): `1,809` FULL files (`328,360` lines read), including Wave 8 sharded modules `scaletest` and `site-api`.
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `5,993` (`1,809` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `45.2%` of files; `65 of 80` modules verified = `81.3%`)
- Pending `FULL`: `7,265` files (`1,535,672` lines remaining across `15` multi-part modules, `129` shards)

## In-Flight Items (Wave 9, `Model: inherit`, `helm` Parts 1-3 + `site-components` Part 1)
- [ ] Batch 9A (`e97953a0`): `helm__part01of03` (`90` FULL / `9,265` lines)
- [ ] Batch 9B (`f8a8d722`): `helm__part02of03` (`90` FULL / `12,265` lines)
- [ ] Batch 9C (`90159201`): `helm__part03of03` (`36` FULL / `3,200` lines)
- [ ] Batch 9D (`c9af5d39`): `site-components__part01of03` (`86` FULL / `14,894` lines)

## Next Concrete Action
1. Commit Checkpoint 8 (`scaletest` + `site-api` -> `65 of 80` modules verified).
2. As Wave 9 shards (`9A`-`9D`) return, spot-check source code, compile `helm.md` (`66/80`), commit Checkpoint 9, and immediately backfill freed slots with `site-components` Parts 2-3 (`10A`, `10B`) and `scripts` Parts 1-2 (`10C`, `10D`).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
