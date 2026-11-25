# Factory Planning Pack Progress
Pack version: 1 | Generated: 2026-11-22T13:45:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [00-INDEX.md](../00-INDEX.md), [01-analysis/coverage-ledger.csv](../01-analysis/coverage-ledger.csv), [07-verification/validation-report.txt](../07-verification/validation-report.txt), [07-verification/claim-audit.md](../07-verification/claim-audit.md), [07-verification/executability-audit.md](../07-verification/executability-audit.md)

## Pinned Inputs
- REPO: `/Users/bradstrawbridge/.agents/workspaces/coder` (remote `https://github.com/coder/coder.git`)
- REF: `main` (`9839406ff7c97859434761d2a356d7b07183502d`, commit date `2026-11-02 21:04:13 +0100`)
- PRODUCT_GOALS: Infer target from existing plans and code (recorded as `ASM-001` for owner confirmation)
- CONSTRAINTS: None stated (apply repository AGENTS.md rules, zero em/en/spaced-double hyphens, read-only outside `docs/factory/`)
- MODE: `autonomous` (Path B: full repository analysis in multi-wave checkpoints)
- EXECUTION_ALLOWED: `sandbox`
- GITHUB_METADATA: `yes` (`gh` authenticated)
- STRICT_EVERY_LINE: `false`
- PARALLEL_AGENTS: `4`
- OUTPUT_DIR: `docs/factory/` on branch `factory/plan-20261119` in worktree `/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119`

## Current Step
- Step: `SP-04` (`PH-1`) PARTIAL CLOSEOUT on `factory/exec-ph0` (`13 / 30` tasks `done`: `T-0001`..`T-0010`, `T-0012`..`T-0014`; `T-0011` marked `blocked` at `86bfccb59f` in `coder-sp04-t0011` after `PARTIAL_VERIFIED` across all `AC-1`..`AC-3` fixes, awaiting operator decision `Q-007` on `#16160` `InsertProvisionerJob`/`InsertProvisionerJobLogs`/`mcp.go` unowned callers).

## Completed Items
- [x] A0 Bootstrap, A1 Census (`13,258` files, `80` modules), A2 Intent Layer (`27` docs + deleted `.github/CODEOWNERS`, `80` claims), A3 Deep Read (`13,258 / 13,258` files `VERIFIED`, `1,864,032` FULL lines), A4 Cross-Cutting, A5 Git History, A6 Sandbox Reality Check, A7 Test Assessment, A8 Synthesis.
- [x] A9 & A10 Part C Planning Pack (`02-product/`, `03-architecture/`, `04-engineering/`, `05-plan/` with `T-0001`..`T-0030`, `06-factory/`, `00-INDEX.md`).
- [x] Part D1 Pack Validator (`_working/validate_pack.py` -> `07-verification/validation-report.txt`: `VALIDATION_OK (0 errors)` across `13,258` files, `80` modules, `7,072` structural `file:Lx-Ly` citations, `80` claims, `28` prior-plan items, `28` intent records, `8` ADRs, `5` phases, `8` epics, `18` stories, `10` sprints, `30` tasks, `0` S5 violations, `0` secret hits).
- [x] Part D2.1 Independent Claim Audit (`07-verification/claim-audit.md`: Round 6 `658 / 670 = 98.21%` `PASS` >= `98.00%` bar; all 12 residual Round 6 notes also patched post-audit).
- [x] Part D2.2 Independent Zero-Context Executability Audit (`07-verification/executability-audit.md`: `5 / 5 PASS`, `0` questions across `T-0001`, `T-0004`, `T-0015`, `T-0023`, `T-0024`).
- [x] Part D3 Final Report written in `00-INDEX.md` and delivered to owner.
- [x] `SP-01` (`PH-0`) Execution & Integration (`factory/exec-ph0`): Owner defaults `Q-001`..`Q-006` (`ASM-001`..`ASM-006`) signed off (`2026-11-23`); `T-0001`, `T-0002` (`A2` exemplar), `T-0003`, and `T-0004` (`A2` exemplar) verified read-only (`VERIFIER_APPROVED`), merged cleanly, passed integrated `-race` exit gate, and `05-plan/inbox.md` triaged (`7` rows).
- [x] `SP-02` (`PH-0`) Execution & Integration (`factory/exec-ph0`): `T-0005`, `T-0006`, `T-0008` (`A2` Frontend `FE1` exemplar + 8-role `frontend-deep-review` clean), and `T-0009` (`A1` gate, `126` schema tables verified, `ADR-0006`/`ADR-0007` `Accepted`) verified read-only (`VERIFIER_APPROVED`), merged cleanly, passed integrated `-race`/Vitest/lint exit gate, and `05-plan/inbox.md` triaged (`11` rows total).
- [x] `SP-03` (`PH-0` final sprint) & `PH-0` Phase Exit Gate (`factory/exec-ph0`): `T-0007` (nil-slice panics, cachecompress fallback, in-transaction HTTP double writes, insights/workspaces/wsbuildorchestrator fixes) and `T-0010` (`dbauthz` `NoActorErrorTest` + 7 pass-through characterization tests, `dbpurge` full-retention RBAC, `querier_test.go` zero `time.Sleep`) verified read-only (`VERIFIER_APPROVED`), merged (`7bb9c0297a`, `f78f9b6238`), passed full `PH-0` Go `-race`, Frontend Vitest/lint, architecture, slim build, and independent `PH-0` Phase-Gate Auditor (`PHASE_GATE_PASS`).
- [ ] `SP-04` (`PH-1` sprint 1): `T-0012` (`gitsync`/`db2sdk`), `T-0013` (`agentapi`), and `T-0014` (`chatd` hooks/plan/redaction) verified `VERIFIER_APPROVED` (`12c2f145`), merged (`factory/exec-ph0`), and passed integrated `-race`, slim build, and architecture checks; `T-0011` (`86bfccb59f` in `coder-sp04-t0011`) `PARTIAL_VERIFIED` across `AC-1`..`AC-3` and set `status: blocked` pending operator ruling (`Q-007`) on unowned `#16160` callers (`InsertProvisionerJob`, `InsertProvisionerJobLogs`, `coderd/mcp.go`).

## Ledger Totals (Verified)
- Total files: `13,258` (`100.0%` `VERIFIED`: `9,074` `FULL` / `1,864,032` lines + `93` `STRUCTURED` + `4,091` `CATALOG`, `0` `PENDING`)

## In-Flight Items
- `T-0011` (`SP-04` Lane A) held at `86bfccb59f` in `/Users/bradstrawbridge/.agents/workspaces/coder-sp04-t0011` (`status: blocked` awaiting `Q-007`).

## Next Concrete Action
- Resolve `Q-007` for `T-0011` (either merge `86bfccb59f` now and split unowned `#16160` callers into a promoted `T-0031` task, or widen `T-0011` `Owns` to align callers before merging), then launch `SP-05` (`T-0015`, `T-0016`, `T-0017`, `T-0018`).

## Blockers
- `Q-007` / `T-0011`: `InsertProvisionerJob` (`wsbuilder.go:L452`, `templateversions.go:L602`, `subjectAutostart`, `subjectPrebuildsOrchestrator`, `coder:workspaces.delete` tokens), `InsertProvisionerJobLogs` (`jobreaper/detector_test.go:L685`), and single-action `GetAuthorizedMCPServerConfigs` (`coderd/mcp.go:L181-L187`) require changes outside `T-0011` `Owns`.
