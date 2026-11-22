# Autonomous Factory Orchestration Guide
Title: Multi-Agent Sprint Scheduling, Isolation, Merge Order, and Gate Verification | Pack version: 1 | Generated: 2026-11-22T03:18:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [AGENTS.md](AGENTS.md), [handoff-protocol.md](handoff-protocol.md), [dispatch-prompts.md](dispatch-prompts.md), [../05-plan/backlog.yaml](../05-plan/backlog.yaml)

## 1. Picking Ready Work (`PARALLEL_AGENTS = 4`)

Read `docs/factory/05-plan/backlog.yaml` as the single machine-readable source of state. A task `T-####` is ready to dispatch if and only if:
1. `status == "todo"`
2. `sprint == current_sprint` (sprints `SP-01` through `SP-10` execute sequentially; lanes `A`..`D` within a sprint execute in parallel)
3. Every task ID in `depends_on` has `status == "done"`
4. No open blocking `Q-###` precedes the task (`T-0009` clears `Q-001` & `Q-002` in `SP-02`)
5. Active concurrent worker count is strictly `< 4` (`PARALLEL_AGENTS`)

## 2. Worktree, Port, and Branch Isolation

- **Worktree per Task:** Create a clean git worktree from the current sprint base SHA:
  `git worktree add ../coder-t0002 -b task/t0002-chat-git-token-isolation <sprint-base-sha>`
  *(Note on branch naming: `backlog.yaml` task IDs use `T-0002`, while git branch names omit the hyphen after `t` -> `task/t0002-<slug>` or prefix `issue-<gh>-t0002-<slug>` so connected Linear workspaces never misinterpret `T-0002` as a team ticket key [E: AGENTS.md:L52-L54 · Workflow]).*
- **Local Port & State Isolation:** If starting `./scripts/develop.sh` or local servers, pass `--port-offset` (FNV-64a 50-bucket x 20 offset) and keep `.coderv2` inside the task worktree [E: .claude/docs/DEV_ISOLATION.md:L9-L45 · Default local ports].
- **Commits & PRs:** Use repository git hooks (`git config core.hooksPath scripts/githooks`, never `--no-verify`), Conventional Commits carrying the task ID (`fix(coderd): isolate chat git oauth token lookup [T-0002]`), and `.github/pull_request_template.md` + `.claude/docs/PR_STYLE_GUIDE.md`.

## 3. Deterministic Merge Order Within a Sprint

Although all lanes in a sprint have **100% disjoint `Owns` lists**, merge completed lane branches into the sprint integration branch in this exact order:
1. **Contract & Hot-File Owners First:** Merge tasks with non-empty `hot_files` or `type: contract` (`T-0001`, `T-0002`, `T-0004`, `T-0009`, `T-0011`, `T-0018`, `T-0019`, `T-0029`) first.
2. **Remaining Lanes Rebase & Merge:** Rebase sibling lanes onto the updated sprint base, re-run their `verify` commands, and fast-forward/squash merge.

## 4. End-of-Sprint Integration Gate

Before advancing `current_sprint` from `SP-k` to `SP-(k+1)`:
1. **Automated Build, Lint & Test Gate:** Run `./scripts/check_architecture.sh`, `go build -tags slim ./cmd/coder`, `go vet`, and `-race` tests across every package modified in `SP-k` (plus `pnpm --dir site run lint && pnpm --dir site test` in `PH-0`/`PH-3`, and `make gen` + `pnpm run lint-docs` in `PH-1`/`PH-4`).
2. **Independent Verifier Agent (Never the Implementer):** Spawn a fresh verifier agent (using Prompt 4 in [dispatch-prompts.md](dispatch-prompts.md)) that inspects `git diff <sp-start>...HEAD` against each task's `Owns`, verifies every `AC-#` has passing test evidence, checks that **zero** tests were deleted, skipped (`t.Skip`/`.skip`), `pixel.exclude`d, or weakened, and enforces zero S5 dashes or raw secrets.
3. **Holdout Acceptance Scenarios (Recommended at Phase Gates):** Maintain holdout negative payloads (for example mixed-case `HTTPS://user:pat@host`, `javascript://%0aalert(1)`, multi-org split role votes, serialization-retry fault injection) outside worker prompts and execute them at phase exit gates.
4. **Inbox Triage:** Review any rows appended to `docs/factory/05-plan/inbox.md`; promote critical items into a new `T-003X` task (re-running `validate_pack.py`) or mark `DEFERRED`.

## 5. Escalation, Drift Control, and Phase-Gate Re-Planning

- **Escalation Handling:** When a worker hits an escalation trigger (spec contradiction, file needed outside `Owns`, unrelated base test failure, or size `> M`), the worker records `Outcome: BLOCKED` with structured blocker details in its own `T-####.md` `## Completion report` and stops without guessing. The orchestrator sets `status: blocked` in `backlog.yaml` and routes the blocker to a human decision (`Q-###`) or a timeboxed `spike` task.
- **Upstream Branch Drift Control:** If `main` advances outside the factory plan between sprints, run a pre-dispatch check confirming every `[E: path:Lx-Ly · symbol]` anchor in the next sprint's `## Starting state` still resolves to the target symbol before dispatching workers.
- **Phase-Gate Re-Planning:** At the end of each phase (`PH-0`..`PH-4`), re-run the Factory Planning Pack procedure in **re-plan mode** against the updated repository SHA: preserve all existing IDs, verify every `done` task is genuinely merged, bump `pack_version`, and record changelog deltas in `00-INDEX.md`.
