# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:18:18-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 13 in flight (`69 of 80` modules verified and committed; all 4 shards of `aibridge` running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-12 FULL Modules (`69 of 80` modules = `86.3%` verified, spot-checked, compiled, and marked `READ_FULL`): `2,812` FULL files (`464,898` lines read), including Wave 12 sharded module `site-modules` (`284` FULL files, `40,651` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `6,996` (`2,812` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `52.8%` of files; `69 of 80` modules verified = `86.3%`)
- Pending `FULL`: `6,262` files (`1,399,134` lines remaining across `11` multi-part modules, `116` shards)

## In-Flight Items (Wave 13, `Model: inherit`, All 4 Shards of `aibridge`)
- [ ] Batch 12B (`603b5394`): `aibridge__part01of04` (`85` FULL / `15,881` lines)
- [ ] Batch 12C (`69a0592d`): `aibridge__part02of04` (`42` FULL / `14,360` lines)
- [ ] Batch 12D (`181b165e`): `aibridge__part03of04` (`50` FULL / `15,977` lines)
- [ ] Batch 13A (`d19674b6`): `aibridge__part04of04` (`33` FULL / `4,966` lines)

## Next Concrete Action
1. Commit Checkpoint 12 (`site-modules` -> `69 of 80` modules verified, `52.8%` of all files).
2. As `aibridge` shards return, spot-check source code, compile `aibridge.md` (`70/80` = `87.5%` of modules!), commit Checkpoint 13, and backfill freed slots with `provisioner` Parts 1-5 (`13B`-`14B`, manifests already staged).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
