# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:45:35-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 19 in flight (`74 of 80` modules = `92.5%` verified and committed; `agent` Part 1 verified, Parts 2-5 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-17 FULL Modules (`74 of 80` modules = `92.5%` verified, spot-checked, compiled, and marked `READ_FULL`): `4,170` FULL files (`791,770` lines read), including Wave 17 sharded module `cli` (`464` FULL files, `85,929` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `8,354` (`4,170` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `63.0%` of files; `74 of 80` modules verified = `92.5%`)
- Pending `FULL`: `4,904` files (`1,072,262` lines remaining across final `6` core modules, `91` shards)

## In-Flight Items (Wave 19, `Model: inherit`, `agent` Parts 2-5 of 6; Part 1 Verified)
- [ ] Batch 19A (`832ca5c7`): `agent__part02of06` (`61` FULL / `15,806` lines)
- [ ] Batch 19B (`ce2179e6`): `agent__part03of06` (`37` FULL / `15,885` lines)
- [ ] Batch 19C (`d00e20ed`): `agent__part04of06` (`62` FULL / `15,885` lines)
- [ ] Batch 19D: `agent__part05of06` (`75` FULL / `15,958` lines)

## Next Concrete Action
1. Commit Checkpoint 17 (`cli` -> `74 of 80` modules = `92.5%`, `4,170` FULL files, `791k` FULL lines).
2. As `agent` Parts 2-5 return, backfill Part 6 (`20A`) and start `coderd-database` (`23` shards), compile `agent.md` (`75/80`, crossing **878k+ lines**), and commit Checkpoint 18.

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
