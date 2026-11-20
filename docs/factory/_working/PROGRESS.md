# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-20T12:38:20-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [01-analysis/repo-census.md](../01-analysis/repo-census.md), [01-analysis/intent-inventory.md](../01-analysis/intent-inventory.md)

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
- Step: A3 Deep Read Wave 3 in flight (`47 of 81` modules verified and committed; Batches 3B, 3C, 3D active).

## Completed Items
- [x] A0 Bootstrap: Isolated worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119` on `factory/plan-20261119`.
- [x] A1 Census: Enumerated all `13,258` tracked files (`0` untracked) into `01-analysis/coverage-ledger.csv` and `01-analysis/repo-census.md`.
- [x] A2 Intent Layer: Read all 27 core intent artifacts end to end; wrote `01-analysis/intent-inventory.md` and `01-analysis/claims-register.md` (`80` claims `CLM-001`..`CLM-080`).
- [x] A3 CATALOG & STRUCTURED: Cataloged all `4,091` binary assets (`_working/notes/catalog-summary.md`, `CATALOGED`) and parsed all `93` lockfiles/generated/fixtures (`_working/notes/structured-summary.md`, `PARSED`).
- [x] A3 Wave 1 FULL Modules (20 of 81 modules verified, spot-checked, and marked `READ_FULL`): `root`, `.vscode`, `.devcontainer`, `cmd`, `buildinfo`, `apiversion`, `coderd-appearance`, `httpmw`, `coderd-gitsshkey`, `coderd-devtunnel`, `cryptorand`, `archive`, `coderd-jwtutils`, `enterprise-provisionerd`, `coderd-files`, `coderd-audit`, `meta-agents`, `meta-claude`, `contributing`, `support` (`177` FULL files, `26,021` lines read).
- [x] A3 Wave 2 + Batch 3A FULL Modules (27 more modules verified, spot-checked, and marked `READ_FULL` -> `47 of 81` total): `dogfood`, `offlinedocs`, `site-storybook`, `site-contexts`, `site-scripts`, `pty`, `enterprise-scaletest`, `coderd-aibridge`, `coderd-schedule`, `enterprise-audit`, `coderd-cryptokeys`, `enterprise-wsproxy`, `coderd-util`, `site-hooks`, `provisionersdk`, `coderd-idpsync`, `coderd-healthcheck`, `site-root`, `provisionerd`, `coderd-httpapi`, `coderd-prometheusmetrics`, `enterprise-tailnet`, `site-src-other`, `site-theme`, `testutil`, `coderd-telemetry`, `vpn` (`466` FULL files, `80,597` lines read).
- [x] A4 Cross-Cutting Sweep: Wrote `01-analysis/cross-cutting.md` (`783` core routes, `184` enterprise routes, `588` UI routes, `190` CLI commands, `579` `CODER_*` env vars, `1,397` migrations, `136` redacted `gitleaks` hits).
- [x] A5 Git History: Wrote `01-analysis/git-history.md` (`17,593` commits, `305` contributors, `10` releases, `50` Actions runs).
- [x] A6 Sandbox Reality Check: Wrote `01-analysis/build-and-run-report.md` (`go build -tags slim`, `go test`, `go vet` all exit `0`).
- [x] D1 Validator Baseline: Built `_working/validate_pack.py` (`VALIDATION_OK`, `0` errors across all completed files).

## Ledger Totals (Verified)
- Total files: `13,258`
- Completed: `4,827` (`643` `READ_FULL` + `93` `PARSED` + `4,091` `CATALOGED` = `36.4%` of files; `47 of 81` modules verified)
- Pending `FULL`: `8,431` files (`1,757,414` lines remaining across `34` modules)

## In-Flight Items
- [ ] Batch 3B (`af9c65b5`): `site-e2e`, `site-utils`, `coderd-coderdtest`, `site-testHelpers` (`166` FULL files, `28,424` lines)
- [ ] Batch 3C (`02765fbc`): `coderd-workspaceapps`, `coderd-externalauth` (`46` FULL files, `20,691` lines)
- [ ] Batch 3D (launching on `inherit`): `meta-github`, `coderd-provisionerdserver` (`72` FULL files, `24,556` lines)

## Next Concrete Action
1. Verify, spot-check, and commit Batches 3B, 3C, 3D (`8` modules, `284` FULL files, `73,671` lines -> `55 of 81` modules verified).
2. Fan out Wave 4 (`site-static`, `examples`, `coderd-httpmw`, `enterprise-core`, `coderd-rbac`, `coderd-notifications`, `enterprise-cli`, `tailnet`, `scaletest`, `site-api`, `helm`) and shard the remaining 14 large modules (>30k lines each).

## Blockers
- `flash` subagent model hit HTTP 429 (`RESOURCE_EXHAUSTED`) at `2026-11-20T17:37:40Z`; routing new workers to `inherit` (Gemini 4 Neon) / `flash_lite` as quota permits.
