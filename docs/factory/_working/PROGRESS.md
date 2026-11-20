# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:07:45-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 10 in flight (`66 of 80` modules verified and committed; `site-components` Parts 1-3 + `scripts` Part 1 running across 4 parallel `inherit` workers).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-9 FULL Modules (`66 of 80` modules = `82.5%` verified, spot-checked, compiled, and marked `READ_FULL`): `2,025` FULL files (`353,090` lines read), including Wave 9 sharded module `helm` (`216` FULL files, `24,730` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `6,209` (`2,025` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `46.8%` of files; `66 of 80` modules verified = `82.5%`)
- Pending `FULL`: `7,049` files (`1,510,942` lines remaining across `14` multi-part modules, `126` shards)

## In-Flight Items (Wave 10, `Model: inherit`, `site-components` Parts 1-3 + `scripts` Part 1)
- [ ] Batch 9D (`c9af5d39`): `site-components__part01of03` (`86` FULL / `14,894` lines)
- [ ] Batch 10A (`a70af6a8`): `site-components__part02of03` (`90` FULL / `11,538` lines)
- [ ] Batch 10B (`0eb5df43`): `site-components__part03of03` (`78` FULL / `5,828` lines)
- [ ] Batch 10C (`405874ef`): `scripts__part01of03` (`90` FULL / `13,039` lines)

## Next Concrete Action
1. Commit Checkpoint 9 (`helm` -> `66 of 80` modules verified).
2. As Wave 10 shards return, spot-check source code, compile `site-components.md` (`67/80`), commit Checkpoint 10, and backfill freed slots with `scripts` Parts 2-3 (`10D`, `11A`) and `site-modules` Parts 1-4 (`11B`-`12A`).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
