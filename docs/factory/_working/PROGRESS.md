# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T12:58:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 7 in flight (`61 of 80` modules verified and committed; `enterprise-cli` and `tailnet` shards running across 4 parallel `inherit` workers).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 Waves 1-6 FULL Modules (`61 of 80` modules = `76.3%` verified, spot-checked, compiled, and marked `READ_FULL`): `1,468` FULL files (`253,115` lines read), including Wave 6 sharded modules `site-static` and `coderd-notifications`.
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `5,652` (`1,468` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `42.6%` of files; `61 of 80` modules verified = `76.3%`)
- Pending `FULL`: `7,606` files (`1,610,917` lines remaining across `19` multi-part modules, `137` shards)

## In-Flight Items (Wave 7, `Model: inherit`, Sharded Modules `enterprise-cli` + `tailnet`)
- [ ] Batch 7A (`74337473`): `enterprise-cli__part01of02` (`90` FULL / `14,842` lines)
- [ ] Batch 7B (`7c83301c`): `enterprise-cli__part02of02` (`20` FULL / `1,227` lines)
- [ ] Batch 7C (`d740383e`): `tailnet__part01of02` (`40` FULL / `15,652` lines)
- [ ] Batch 7D (`f36701a5`): `tailnet__part02of02` (`9` FULL / `2,389` lines)

## Next Concrete Action
1. Commit Checkpoint 6 (`site-static` + `coderd-notifications` -> `61 of 80` modules verified).
2. As Wave 7 shards (`7A`-`7D`) return, spot-check source code, compile `enterprise-cli.md` and `tailnet.md`, apply `--apply-verified` (`63 of 80` modules verified), commit Checkpoint 7, and immediately dispatch Wave 8 (`scaletest` 2 shards + `site-api` 2 shards).

## Blockers
- None on `Model: inherit`; full 80-module coverage continues across multi-wave checkpoints.
