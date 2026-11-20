# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:37:52-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 17 in flight (`73 of 80` modules = `91.3%` verified and committed; `cli` Parts 1-4 of 7 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-16 FULL Modules (`73 of 80` modules = `91.3%` verified, spot-checked, compiled, and marked `READ_FULL`): `3,706` FULL files (`705,841` lines read), including Wave 16 sharded module `enterprise-coderd` (`165` FULL files, `74,961` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `7,890` (`3,706` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `59.5%` of files; `73 of 80` modules verified = `91.3%`)
- Pending `FULL`: `5,368` files (`1,158,191` lines remaining across final `7` core modules, `98` shards)

## In-Flight Items (Wave 17, `Model: inherit`, `cli` Parts 1-4 of 7)
- [ ] Batch 17A (`75753588`): `cli__part01of07` (`63` FULL / `14,928` lines)
- [ ] Batch 17B (`6558adee`): `cli__part02of07` (`57` FULL / `15,356` lines)
- [ ] Batch 17C (`f6dc3d8d`): `cli__part03of07` (`56` FULL / `15,886` lines)
- [ ] Batch 17D (`348dd5ad`): `cli__part04of07` (`36` FULL / `15,988` lines)

## Next Concrete Action
1. Commit Checkpoint 16 (`enterprise-coderd` -> `73 of 80` modules, `705k` FULL lines read).
2. As `cli` Parts 1-4 return, backfill Parts 5-7 (`18A`-`18C`) + `agent` Part 1 (`18D`), compile `cli.md` (`74/80`, crossing 63% of all repo files!), and commit Checkpoint 17.

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
