# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:15:20-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 12 in flight (`68 of 80` modules verified and committed; crossed 50% of all repository files; all 4 shards of `site-modules` running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-11 FULL Modules (`68 of 80` modules = `85.0%` verified, spot-checked, compiled, and marked `READ_FULL`): `2,528` FULL files (`424,247` lines read), including Wave 11 sharded module `scripts` (`249` FULL files, `38,897` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `6,712` (`2,528` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `50.6%` of files; `68 of 80` modules verified = `85.0%`)
- Pending `FULL`: `6,546` files (`1,439,785` lines remaining across `12` multi-part modules, `120` shards)

## In-Flight Items (Wave 12, `Model: inherit`, All 4 Shards of `site-modules`)
- [ ] Batch 11B (`420393cb`): `site-modules__part01of04` (`90` FULL / `14,499` lines)
- [ ] Batch 11C (`b8102934`): `site-modules__part02of04` (`90` FULL / `11,644` lines)
- [ ] Batch 11D (`af7bd906`): `site-modules__part03of04` (`90` FULL / `11,739` lines)
- [ ] Batch 12A (`65b3fd06`): `site-modules__part04of04` (`14` FULL / `2,769` lines)

## Next Concrete Action
1. Commit Checkpoint 11 (`scripts` -> `68 of 80` modules verified, `50.6%` of all files!).
2. As `site-modules` shards return, spot-check source code, compile `site-modules.md` (`69/80`), commit Checkpoint 12, and immediately backfill freed slots with `aibridge` Parts 1-4 (`12B`-`13A`, manifests already staged).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
