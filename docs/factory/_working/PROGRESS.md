# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T14:58:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read of the final module `site-pages` in flight (`79 of 80` modules = `98.75%` verified; `1,569,807` FULL lines read; `site-pages` Parts 1-4 of 20 running in parallel). Coordinator and workers now run on `claude-sonnet-5-5-medium` because Gemini quota fell to 9% (resets 2026-11-20T22:13:34Z).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs, `80` claims), A3 CATALOG (`4,091`), A3 STRUCTURED (`93`), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Pre-Synthesis Test Inventory.
- [x] A3 FULL modules `79 of 80` verified, spot-checked, compiled, and marked `READ_FULL`: `7,702` FULL files (`1,569,807` lines read), including `coderd-core` (`613` files, `244,921` lines, 17 shards, `0` errors).
- [x] D1 Validator Baseline + Sharded Compiler: `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors), `_working/shards.json`, `_working/compile_sharded_dossier.py`, manifests pre-staged.

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `11,886` (`7,702` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `89.7%` of all files; `1,569,807 / 1,864,032` FULL lines = `84.2%`)
- Pending `FULL`: `1,372` files (`294,225` lines, `site-pages` only, `20` shards)

## Coordinator Verification Notes (carry into findings-register)
- Worker severity was re-checked against source for several findings. Downgraded: `provisionerkey.Compare` (double inversion, correct at its only call site; misleading name), `wsbuildorchestrator` nil auth func (documented intentional), `userpassword` test-mode hash iterations (guarded by `server` arg), agent RPC `role` param (documented compat default).
- Tag every finding `VERIFIED` (coordinator opened the source), `WORKER_REPORTED` (not independently checked), or `NEEDS_CONFIRMATION`.

## In-Flight Items (`Model: inherit`, `site-pages` Parts 1-4 of 20)
- [ ] `d702e2fd`: `site-pages__part01of20`
- [ ] `e95664e8`: `site-pages__part02of20`
- [ ] `58b6b4a4`: `site-pages__part03of20`
- [ ] `abc582de`: `site-pages__part04of20`

## Next Concrete Action
1. Commit Checkpoint 22 (`coderd-core`, `79 of 80` modules).
2. Sweep `site-pages` Parts 1-20, compile, verify, commit Checkpoint 23 (`80 of 80`, `0` PENDING rows), then run A7, A8, A9, A10 (Part C), A11 (Part D).

## Blockers
- None. Watch Claude quota (78% at last check).
