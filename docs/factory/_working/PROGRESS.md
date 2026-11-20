# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:28:12-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 15 in flight (`71 of 80` modules verified and committed; all 4 shards of `codersdk` running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-14 FULL Modules (`71 of 80` modules = `88.8%` verified, spot-checked, compiled, and marked `READ_FULL`): `3,362` FULL files (`571,610` lines read), including Wave 14 sharded module `provisioner` (`340` FULL files, `55,528` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `7,546` (`3,362` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `56.9%` of files; `71 of 80` modules verified = `88.8%`)
- Pending `FULL`: `5,712` files (`1,292,422` lines remaining across final `9` core modules, `107` shards)

## In-Flight Items (Wave 15, `Model: inherit`, All 4 Shards of `codersdk`)
- [ ] Batch 14C (`4676ba8e`): `codersdk__part01of04` (`42` FULL / `15,280` lines)
- [ ] Batch 14D (`cb42cf9e`): `codersdk__part02of04` (`44` FULL / `15,826` lines)
- [ ] Batch 15A (`996973eb`): `codersdk__part03of04` (`46` FULL / `15,962` lines)
- [ ] Batch 15B (`2c52a789`): `codersdk__part04of04` (`47` FULL / `12,202` lines)

## Next Concrete Action
1. Commit Checkpoint 14 (`provisioner` -> `71 of 80` modules verified, `571k` FULL lines read).
2. As `codersdk` shards return, spot-check source code, compile `codersdk.md` (`72/80` = `90.0%` of modules!), commit Checkpoint 15, and immediately backfill freed slots with `enterprise-coderd` Parts 1-5 (`15C`-`16C`).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
