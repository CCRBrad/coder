# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T13:01:35-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 8 in flight (`63 of 80` modules verified and committed; `scaletest` and `site-api` shards running across 4 parallel `inherit` workers).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-7 FULL Modules (`63 of 80` modules = `78.8%` verified, spot-checked, compiled, and marked `READ_FULL`): `1,627` FULL files (`287,225` lines read), including Wave 7 sharded modules `enterprise-cli` and `tailnet`.
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `5,811` (`1,627` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `43.8%` of files; `63 of 80` modules verified = `78.8%`)
- Pending `FULL`: `7,447` files (`1,576,807` lines remaining across `17` multi-part modules, `133` shards)

## In-Flight Items (Wave 8, `Model: inherit`, Sharded Modules `scaletest` + `site-api`)
- [ ] Batch 8A (`5e7811e0`): `scaletest__part01of02` (`90` FULL / `14,155` lines)
- [ ] Batch 8B (`c5c51559`): `scaletest__part02of02` (`34` FULL / `5,466` lines)
- [ ] Batch 8C (`552b2f2a`): `site-api__part01of02` (`19` FULL / `13,013` lines)
- [ ] Batch 8D (`6bf07f65`): `site-api__part02of02` (`39` FULL / `8,501` lines)

## Next Concrete Action
1. Commit Checkpoint 7 (`enterprise-cli` + `tailnet` -> `63 of 80` modules verified).
2. As Wave 8 shards (`8A`-`8D`) return, spot-check source code, compile `scaletest.md` and `site-api.md`, apply `--apply-verified` (`65 of 80` modules verified), commit Checkpoint 8, and immediately dispatch Wave 9 (`helm` 3 shards + `site-components` Part 1).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
