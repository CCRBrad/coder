# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T12:53:10-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 6 in flight (`59 of 80` modules verified and committed; all 4 single-shard modules complete; sharded sweep of remaining 21 modules active starting with `site-static` and `coderd-notifications`).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-5 FULL Modules (`59 of 80` modules = `73.8%` verified, spot-checked, and marked `READ_FULL`): `1,168` FULL files (`234,497` lines read), including Wave 5 (`examples`, `coderd-httpmw`, `enterprise-core`, `coderd-rbac`).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `5,352` (`1,168` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `40.4%` of files; `59 of 80` modules verified = `73.8%`)
- Pending `FULL`: `7,906` files (`1,629,535` lines remaining across `21` multi-part modules, `141` shards)

## In-Flight Items (Wave 6, `Model: inherit`, Sharded Modules `site-static` + `coderd-notifications`)
- [ ] Batch 6A (`31f26492`): `site-static__part01of02` (`90` FULL / `1,394` lines)
- [ ] Batch 6B: `site-static__part02of02` (`77` FULL / `2,134` lines)
- [ ] Batch 6C: `coderd-notifications__part01of02` (`90` FULL / `13,395` lines)
- [ ] Batch 6D: `coderd-notifications__part02of02` (`43` FULL / `1,695` lines)

## Next Concrete Action
1. Commit Checkpoint 5 (`59 of 80` modules verified).
2. Verify Wave 6 shards, compile `site-static.md` and `coderd-notifications.md` via `_working/compile_sharded_dossier.py`, apply `--apply-verified` (`61 of 80` modules verified), commit Checkpoint 6, and immediately launch Wave 7 (`enterprise-cli` 2 shards + `tailnet` 2 shards).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
