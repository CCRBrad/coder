# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:22:10-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 14 in flight (`70 of 80` modules verified and committed; crossed 3,000 FULL files and 500,000+ FULL lines read; `provisioner` Parts 1-4 of 5 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-13 FULL Modules (`70 of 80` modules = `87.5%` verified, spot-checked, compiled, and marked `READ_FULL`): `3,022` FULL files (`516,082` lines read), including Wave 13 sharded module `aibridge` (`210` FULL files, `51,184` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `7,206` (`3,022` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `54.4%` of files; `70 of 80` modules verified = `87.5%`)
- Pending `FULL`: `6,052` files (`1,347,950` lines remaining across final `10` core modules, `112` shards)

## In-Flight Items (Wave 14, `Model: inherit`, `provisioner` Parts 1-4 of 5)
- [ ] Batch 13B (`8581b38e`): `provisioner__part01of05` (`40` FULL / `15,622` lines)
- [ ] Batch 13C (`45828b41`): `provisioner__part02of05` (`90` FULL / `8,950` lines)
- [ ] Batch 13D (`a675844f`): `provisioner__part03of05` (`90` FULL / `11,810` lines)
- [ ] Batch 14A (`6e08bdfb`): `provisioner__part04of05` (`90` FULL / `12,548` lines)

## Next Concrete Action
1. Commit Checkpoint 13 (`aibridge` -> `70 of 80` modules verified, >500k FULL lines read).
2. As `provisioner` shards return, backfill Part 5 (`14B`), compile `provisioner.md` (`71/80`), commit Checkpoint 14, and immediately roll into `codersdk` Parts 1-4 (`14C`-`15B`).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
