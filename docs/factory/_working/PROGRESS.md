# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:33:05-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 16 in flight (`72 of 80` modules = `90.0%` verified and committed; `enterprise-coderd` Parts 1-4 of 5 running in parallel on `Model: inherit`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-15 FULL Modules (`72 of 80` modules = `90.0%` verified, spot-checked, compiled, and marked `READ_FULL`): `3,541` FULL files (`630,880` lines read), including Wave 15 sharded module `codersdk` (`179` FULL files, `59,270` lines).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, 100% of remaining manifests pre-staged on disk.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `7,725` (`3,541` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `58.3%` of files; `72 of 80` modules verified = `90.0%`)
- Pending `FULL`: `5,533` files (`1,233,152` lines remaining across final `8` core modules, `103` shards)

## In-Flight Items (Wave 16, `Model: inherit`, `enterprise-coderd` Parts 1-4 of 5)
- [ ] Batch 15C (`1158a2e3`): `enterprise-coderd__part01of05` (`27` FULL / `15,870` lines)
- [ ] Batch 15D (`c5c4a590`): `enterprise-coderd__part02of05` (`40` FULL / `14,509` lines)
- [ ] Batch 16A (`81a8328b`): `enterprise-coderd__part03of05` (`30` FULL / `15,939` lines)
- [ ] Batch 16B (`0d1f0d26`): `enterprise-coderd__part04of05` (`44` FULL / `14,841` lines)

## Next Concrete Action
1. Commit Checkpoint 15 (`codersdk` -> `72 of 80` modules = `90.0%` verified!).
2. As `enterprise-coderd` shards return, backfill Part 5 (`16C`), compile `enterprise-coderd.md` (`73/80`), commit Checkpoint 16, and immediately roll into `cli` (7 shards) and `agent` (6 shards).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
