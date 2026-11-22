# Definition of Ready and Definition of Done
Title: Task Readiness and Completion Gates for Autonomous Factory Execution | Pack version: 1 | Generated: 2026-11-22T02:44:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [constitution.md](constitution.md), [testing-strategy.md](testing-strategy.md), [../06-factory/handoff-protocol.md](../06-factory/handoff-protocol.md)

## 1. Definition of Ready (Entry Gate Before Dispatching a Task)

An orchestrator may dispatch task `T-####` to a worker agent **only** when every check below is true:

- [ ] **Upstream Dependencies Satisfied:** Every task listed in `depends_on` (and every task in earlier sprints or earlier in the same lane) has `status: done` and is merged into the sprint integration base.
- [ ] **Characterization Prerequisite Met:** If `type == refactor`, its covering characterization-test task (`T-0006`, `T-0008`, or `T-0010`) is `done`.
- [ ] **Exemplar Prerequisite Met:** If `follows` names an exemplar task, that exemplar task is `done` and reviewed at `A2`.
- [ ] **Required Reading Exists:** Every file path listed under `## Required reading` exists on disk at the current base commit.
- [ ] **Contracts Defined:** All referenced interfaces in `03-architecture/contracts/` and ADRs in `03-architecture/adr/` are present and unambiguous.
- [ ] **Testable Acceptance Criteria:** Every `AC-#` is expressed in deterministic Given/When/Then form with explicit failure/edge expectations.
- [ ] **Zero Unresolved Blocking Questions:** No open `Q-###` blocks the task (either answered by human gate `T-0009` or governed by an adopted `ASM-###` default).
- [ ] **Conflict-Free `Owns` List:** Within the task's sprint (`SP-##`), zero other lanes own any overlapping file or directory prefix, and any hot file has this task as its sole sprint owner.

## 2. Definition of Done (Exit Gate Before Marking a Task `done`)

An implementing worker and independent sprint-gate verifier may mark `T-####` `done` **only** when every check below is verified with command output evidence:

- [ ] **All Acceptance Criteria Pass:** Every `AC-#` in `05-plan/tasks/T-####.md` is satisfied and cited with concrete test names and line numbers in the completion report.
- [ ] **Verification Commands Exit `0`:** Every command in the task's `## Verification` table passes cleanly in the isolated sandbox worktree.
- [ ] **Lint, Typecheck, and Architecture Guards Clean:**
  - Go tasks: `go vet` + `./scripts/check_architecture.sh` (and `go build -tags slim ./cmd/coder` when touching shared/CLI/gateway packages) exit `0`.
  - Frontend tasks (`site/`): `pnpm --dir site run lint:check`, `pnpm --dir site run lint:oxlint`, `pnpm --dir site run lint:types`, and `pnpm --dir site test` exit `0`, and `frontend-deep-review` reports zero `blocking` or `should-fix` findings.
  - Docs tasks (`docs/`): `pnpm run lint-docs` and `make gen/docs-manifest` exit `0`, and `doc-check` author self-check reports zero blocking findings.
- [ ] **Strict `Owns` Containment:** `git diff --name-only <base>...HEAD` contains **only** paths matched by `Owns` (plus the worker's own `05-plan/tasks/T-####.md` `## Completion report` and optional `05-plan/inbox.md` rows per `constitution.md` Law 1; zero stray formatting, lockfile, or generated edits outside `Owns`).
- [ ] **Tests Added, None Weakened:** New unit/integration/regression tests prove the change; zero existing tests were deleted, skipped (`t.Skip` / `.skip`), `pixel.exclude`d, or weakened.
- [ ] **S5 & Secret Hygiene Clean:** Zero Unicode em dashes (`U+2014`), en dashes (`U+2013`), spaced double hyphens, or raw secrets exist in the diff, commit message, or completion report.
- [ ] **Documentation & `AGENTS.md` Synced:** If a task intentionally updates a repository convention (`T-0001`, `T-0009`), `AGENTS.md` / `.claude/docs/*` reflect the change (while leaving `coderd/x/chatd/ARCHITECTURE.md` prose untouched except `TODO` notes).
- [ ] **Handoff Artifacts Updated:** Completion report populated in `05-plan/tasks/T-####.md` per `06-factory/handoff-protocol.md`, any out-of-scope discoveries logged to `05-plan/inbox.md`, and `05-plan/backlog.yaml` status updated by the sprint orchestrator at merge/review time.
