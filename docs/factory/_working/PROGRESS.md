# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:52:25-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 20-21 in flight (`75 of 80` modules = `93.8%` verified and committed; `coderd-database` Part 1 verified, Parts 2-5 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-19 FULL Modules (`75 of 80` modules = `93.8%` verified, spot-checked, compiled, and marked `READ_FULL`): `4,457` FULL files (`878,564` lines read), including Wave 19 sharded module `agent` (`287` FULL files, `86,794` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `8,641` (`4,457` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `65.2%` of files; `75 of 80` modules verified = `93.8%`)
- Pending `FULL`: `4,617` files (`985,468` lines remaining across final `5` mega-modules, `85` shards: `coderd-database`, `docs`, `coderd-x`, `coderd-core`, `site-pages`)

## In-Flight Items (Wave 20-21, `Model: inherit`, `coderd-database` Parts 2-5 of 23; Part 1 Verified)
- [ ] Batch 20C (`ab127195`): `coderd-database__part02of23` (`1` FULL / `10,098` lines)
- [ ] Batch 20D (`15cb8147`): `coderd-database__part03of23` (`15` FULL / `14,058` lines)
- [ ] Batch 21A (`b62657d7`): `coderd-database__part04of23` (`90` FULL / `7,128` lines)
- [ ] Batch 21B (`8619a394`): `coderd-database__part05of23` (`90` FULL / `675` lines)

## Next Concrete Action
1. Commit Checkpoint 18 (`agent` -> `75 of 80` modules = `93.8%`, `65.2%` of all files, `878k` FULL lines).
2. Sweep through remaining `coderd-database` shards (`Parts 6-23`, most of which are tiny 500-1,500-line SQL migration shards that finish rapidly), compile `coderd-database.md` (`76/80`, crossing **1,000,000+ human-authored lines read** and **77% of all repository files**!), commit Checkpoint 19, and roll into `docs`, `coderd-x`, `coderd-core`, and `site-pages`.

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
