# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:11:20-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 11 in flight (`67 of 80` modules verified and committed; `scripts` Parts 1-3 + `site-modules` Part 1 running across 4 parallel `inherit` workers).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-10 FULL Modules (`67 of 80` modules = `83.8%` verified, spot-checked, compiled, and marked `READ_FULL`): `2,279` FULL files (`385,350` lines read), including Wave 10 sharded module `site-components` (`254` FULL files, `32,260` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `6,463` (`2,279` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `48.7%` of files; `67 of 80` modules verified = `83.8%`)
- Pending `FULL`: `6,795` files (`1,478,682` lines remaining across `13` multi-part modules, `123` shards)

## In-Flight Items (Wave 11, `Model: inherit`, `scripts` Parts 1-3 + `site-modules` Part 1)
- [ ] Batch 10C (`405874ef`): `scripts__part01of03` (`90` FULL / `13,039` lines)
- [ ] Batch 10D (`0eb1449b`): `scripts__part02of03` (`90` FULL / `14,735` lines)
- [ ] Batch 11A (`0fa009b9`): `scripts__part03of03` (`69` FULL / `11,123` lines)
- [ ] Batch 11B (`420393cb`): `site-modules__part01of04` (`90` FULL / `14,499` lines)

## Next Concrete Action
1. Commit Checkpoint 10 (`site-components` -> `67 of 80` modules verified).
2. As Wave 11 shards return, spot-check source code, compile `scripts.md` (`68/80`, crossing 50% of all repository files!), commit Checkpoint 11, and immediately backfill freed slots with `site-modules` Parts 2-4 (`11C`, `11D`, `12A`) and `aibridge` Parts 1-4.

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
