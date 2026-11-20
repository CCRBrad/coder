# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T14:42:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 32-33 in flight (`78 of 80` modules = `97.5%` verified and committed at Checkpoint 21; `1,324,886` FULL lines read; `coderd-core` Parts 1-4 of 17 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-32 FULL Modules (`78 of 80` modules = `97.5%` verified, spot-checked, compiled, and marked `READ_FULL`): `7,089` FULL files (`1,324,886` lines read), including Wave 29-32 sharded mega-module `coderd-x` (`411` FULL files, `182,944` lines across 13 shards, `0` errors).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `11,273` (`7,089` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `85.0%` of all files; `78 of 80` modules verified = `97.5%`; `1,324,886 / 1,864,032` FULL lines = `71.1%`)
- Pending `FULL`: `1,985` files (`539,146` lines remaining across final `2` mega-modules, `37` shards: `coderd-core`, `site-pages`)

## In-Flight Items (Wave 32-33, `Model: inherit`, `coderd-core` Parts 1-4 of 17)
- [ ] Batch 32B (`d9ec8564`): `coderd-core__part01of17`
- [ ] Batch 32C (`8064b02a`): `coderd-core__part02of17`
- [ ] Batch 32D (`8e8b1cbf`): `coderd-core__part03of17`
- [ ] Batch 33A (`12828cba`): `coderd-core__part04of17`

## Next Concrete Action
1. Commit Checkpoint 21 (`coderd-x` -> `78 of 80` modules = `97.5%`, `85.0%` of all files, `1,324,886` FULL lines read).
2. Sweep through `coderd-core` (17 shards -> Checkpoint 22, `79/80`) and `site-pages` (20 shards -> Checkpoint 23, `80/80`, `0` PENDING rows), then run Phases A7, A8, A9, A10 (Part C Planning Pack), and A11 (Part D Independent Audits + Validator).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
