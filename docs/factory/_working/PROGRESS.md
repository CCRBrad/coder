# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T14:27:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 29 in flight (`77 of 80` modules = `96.25%` verified and committed at Checkpoint 20; `1,141,942` FULL lines read; `coderd-x` Parts 1-4 of 13 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-28 FULL Modules (`77 of 80` modules = `96.25%` verified, spot-checked, compiled, and marked `READ_FULL`): `6,678` FULL files (`1,141,942` lines read), including Wave 26-28 sharded mega-module `docs` (`652` FULL files, `140,017` lines across 12 shards, `0` errors).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `10,862` (`6,678` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `81.9%` of all files; `77 of 80` modules verified = `96.25%`; `1,141,942 / 1,864,032` FULL lines = `61.3%`)
- Pending `FULL`: `2,396` files (`722,090` lines remaining across final `3` mega-modules, `50` shards: `coderd-x`, `coderd-core`, `site-pages`)

## In-Flight Items (Wave 29, `Model: inherit`, `coderd-x` Parts 1-4 of 13)
- [ ] Batch 29A (`ae256906`): `coderd-x__part01of13`
- [ ] Batch 29B (`3a17eb20`): `coderd-x__part02of13`
- [ ] Batch 29C (`dd527e70`): `coderd-x__part03of13`
- [ ] Batch 29D (`a47e6f92`): `coderd-x__part04of13`

## Next Concrete Action
1. Commit Checkpoint 20 (`docs` -> `77 of 80` modules = `96.25%`, `81.9%` of all files, `1,141,942` FULL lines read).
2. Sweep through `coderd-x` Parts 1-13, compile `01-analysis/modules/coderd-x.md`, verify (`78 of 80` modules), commit Checkpoint 21, and finish `coderd-core` (17 shards) and `site-pages` (20 shards) to reach `80 of 80` modules (`0` PENDING rows), followed by Phases A7, A8, A9, A10 (Part C Planning Pack), and A11 (Part D Independent Audits + Validator).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
