# Worker Handoff and Completion Report Protocol
Title: Standardized Completion Report Schema and Evidence Bundle | Pack version: 1 | Generated: 2026-11-22T03:18:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [AGENTS.md](AGENTS.md), [orchestration-guide.md](orchestration-guide.md), [../04-engineering/definition-of-ready-and-done.md](../04-engineering/definition-of-ready-and-done.md)

## 1. Handoff Rules

Every executing agent completing (or escalating) task `T-####` must:
1. Populate `## Completion report` at the bottom of its own `docs/factory/05-plan/tasks/T-####.md` (explicitly authorized alongside `Owns` by `04-engineering/constitution.md` Law 1, and included in the PR body adhering to `.claude/docs/PR_STYLE_GUIDE.md` when opening external PRs).
2. Leave `docs/factory/05-plan/backlog.yaml` untouched inside the worker worktree so parallel sprint lanes never conflict; the **sprint orchestrator** updates `status` for `T-####` in `backlog.yaml` (`in_review` on worker handoff, `blocked` on escalation, `done` after independent verifier sign-off).
3. Append any out-of-scope bugs or follow-ups to `docs/factory/05-plan/inbox.md` rather than touching unowned files.

## 2. Mandatory Completion Report Template

```markdown
### Execution Metadata
- **Task ID:** T-####
- **Outcome:** `READY_FOR_REVIEW` | `BLOCKED`
- **Branch & Commit SHA:** `task/t####-<slug>` @ `<commit-sha>`
- **Base Commit SHA:** `<base-sha>`

### 1. Files Changed (`Owns` Verification)
- `<path/to/file1>` (`+<added> / -<removed>` lines) - matches `Owns` pattern `<pattern>`
- `<path/to/file2_test>` (`+<added> / -<removed>` lines) - matches `Owns` pattern `<pattern>`
- **Outside-`Owns` Check:** `0` files modified outside `Owns`.

### 2. Acceptance Criteria Evidence
| AC ID | Status (`PASS`/`FAIL`) | Concrete Evidence (`[E: path:Lx-Ly · TestName / Symbol]`) |
|---|---|---|
| `AC-1` | `PASS` | Verified by `Test...` (`[E: path_test.go:L40-L82 · Test...]`), proven failing prior to fix. |
| `AC-2` | `PASS` | Verified by `Test...` (`[E: path_test.go:L84-L120 · Test...]`). |

### 3. Verification Commands Run
| Command | Exit Code | Duration | Key Output Summary |
|---|---:|---:|---|
| `<exact verify command 1>` | `0` | `4.2s` | `ok github.com/coder/coder/v2/... (14 tests passed, 0 skipped)` |
| `<exact verify command 2>` | `0` | `1.8s` | `0 warnings, 0 errors` |

### 4. Deviations from Spec
- `None` (or state exact deviation and justification within `Owns` and contract rules).

### 5. Discovered Follow-Ups Logged to `05-plan/inbox.md`
- `None` (or list row timestamp + summary added to `inbox.md`).

### 6. Confidence and Known Limitations
- **Confidence:** `High` | `Medium` | `Low`
- **Known Limitations / Escalation Blocker Details:** State plainly any residual edge cases or exact escalation trigger encountered.
```
