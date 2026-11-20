# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T12:31:45-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 2 in flight (4 parallel workers reading 22 modules: Batches 2A, 2B, 2C, 2D).

## Completed Items
- [x] A0 Bootstrap: Isolated worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119` on `factory/plan-20261119`.
- [x] A1 Census: Enumerated all `13,258` tracked files (`0` untracked) into `01-analysis/coverage-ledger.csv` and `01-analysis/repo-census.md`.
- [x] A2 Intent Layer: Read all 27 core intent artifacts end to end; wrote `01-analysis/intent-inventory.md` and `01-analysis/claims-register.md` (`80` claims `CLM-001`..`CLM-080`).
- [x] A3 CATALOG & STRUCTURED: Cataloged all `4,091` binary assets (`_working/notes/catalog-summary.md`, `CATALOGED`) and parsed all `93` lockfiles/generated/fixtures (`_working/notes/structured-summary.md`, `PARSED`).
- [x] A3 Wave 1 FULL Modules (20 of 81 modules verified, spot-checked, and marked `READ_FULL`): `root`, `.vscode`, `.devcontainer`, `cmd`, `buildinfo`, `apiversion`, `coderd-appearance`, `httpmw`, `coderd-gitsshkey`, `coderd-devtunnel`, `cryptorand`, `archive`, `coderd-jwtutils`, `enterprise-provisionerd`, `coderd-files`, `coderd-audit`, `meta-agents`, `meta-claude`, `contributing`, `support` (`177` FULL files, `26,021` lines read).
- [x] A4 Cross-Cutting Sweep: Wrote `01-analysis/cross-cutting.md` (`783` core routes, `184` enterprise routes, `588` UI routes, `190` CLI commands, `579` `CODER_*` env vars, `1,397` migrations, `136` redacted `gitleaks` hits).
- [x] A5 Git History: Wrote `01-analysis/git-history.md` (`17,593` commits, `305` contributors, `10` releases, `50` Actions runs).
- [x] A6 Sandbox Reality Check: Wrote `01-analysis/build-and-run-report.md` (`go build -tags slim`, `go test`, `go vet` all exit `0`).
- [x] D1 Validator Baseline: Built `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors across all completed files).

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `4,361` (`177` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `32.9%` of files)
- Pending `FULL`: `8,897` files (`1,838,011` lines remaining across `61` modules)

## In-Flight Items (Wave 2, 4 Parallel Workers)
- [ ] Batch 2A (`b3ed37b1`): `dogfood`, `offlinedocs`, `site-storybook`, `site-contexts`, `site-scripts`, `pty` (`71` FULL files, `7,295` lines)
- [ ] Batch 2B (`b9db8d19`): `enterprise-scaletest`, `coderd-aibridge`, `coderd-schedule`, `enterprise-audit`, `coderd-cryptokeys`, `enterprise-wsproxy` (`58` FULL files, `14,346` lines)
- [ ] Batch 2C (`8cc5de02`): `coderd-util`, `site-hooks`, `provisionersdk`, `coderd-idpsync`, `coderd-healthcheck` (`105` FULL files, `17,352` lines)
- [ ] Batch 2D (`58a9a761`): `site-root`, `provisionerd`, `coderd-httpapi`, `coderd-prometheusmetrics`, `enterprise-tailnet` (`89` FULL files, `21,596` lines)

## Next Concrete Action
1. Verify, spot-check, and commit Wave 2 dossiers (`22` modules, `323` FULL files, `60,589` lines -> bringing total to `42` of `81` modules verified).
2. Fan out Wave 3 across the next tier of modules (`site-src-other`, `site-theme`, `testutil`, `coderd-telemetry`, `vpn`, `site-e2e`, `site-utils`, `coderd-coderdtest`, `site-testHelpers`, `coderd-workspaceapps`, etc.).

## Blockers
- None on current wave; full 81-module completion (`1.84M` lines remaining) continues across multi-wave checkpoints.
