# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T14:15:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 26 in flight (`76 of 80` modules = `95.0%` verified and committed at Checkpoint 19; `1,001,925` FULL lines read; `docs` Parts 1-4 of 12 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-25 FULL Modules (`76 of 80` modules = `95.0%` verified, spot-checked, compiled, and marked `READ_FULL`): `6,026` FULL files (`1,001,925` lines read), including Wave 20-25 sharded mega-module `coderd-database` (`1,569` FULL files, `123,361` lines across 23 shards, `0` errors).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `10,210` (`6,026` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `77.0%` of all files; `76 of 80` modules verified = `95.0%`; `1,001,925 / 1,864,032` FULL lines = `53.8%`)
- Pending `FULL`: `3,048` files (`862,107` lines remaining across final `4` mega-modules, `62` shards: `docs`, `coderd-x`, `coderd-core`, `site-pages`)

## In-Flight Items (Wave 26, `Model: inherit`, `docs` Parts 1-4 of 12)
- [ ] Batch 26A (`e168654f`): `docs__part01of12`
- [ ] Batch 26B (`ec7862f2`): `docs__part02of12`
- [ ] Batch 26C (`25584b94`): `docs__part03of12`
- [ ] Batch 26D (`f55f7b47`): `docs__part04of12`

## Next Concrete Action
1. Commit Checkpoint 19 (`coderd-database` -> `76 of 80` modules = `95.0%`, `77.0%` of all files, `1,001,925` FULL lines read).
2. Sweep through `docs` Parts 1-12, compile `01-analysis/modules/docs.md`, verify (`77 of 80` modules), commit Checkpoint 20, and roll through `coderd-x`, `coderd-core`, and `site-pages` to hit `80 of 80` modules (`0` PENDING rows), followed by Phases A7, A8, A9, A10 (Part C Planning Pack), and A11 (Part D Independent Audits + Validator).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
