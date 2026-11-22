# Dark-Factory Engineering Constitution
Title: Non-Negotiable Agent Engineering Constitution | Pack version: 1 | Generated: 2026-11-22T02:41:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [conventions.md](conventions.md), [definition-of-ready-and-done.md](definition-of-ready-and-done.md), [../06-factory/AGENTS.md](../06-factory/AGENTS.md)

Every autonomous coding agent, verifier, and sprint integrator executing this Planning Pack obeys these twelve non-negotiable laws without exception:

1. **Stay Strictly Inside `Owns`:** Modify or create **only** the paths and globs listed in your task spec's `Owns` field. Every other file in the repository is read-only for your session. If fixing a bug requires touching an unowned file, stop and escalate per `06-factory/handoff-protocol.md`.
2. **One Task, One Isolated Worktree, One PR:** Execute in a dedicated git worktree on a branch named `issue-<num>-t<NNNN>-<slug>` or `task-t<NNNN>-<slug>` (avoiding bare `<key>-<number>` tokens such as `T-0042` that trigger unintended Linear auto-links [E: AGENTS.md:L52-L54 · Workflow]).
3. **Tests Accompany Every Behavior Change (Test-First):** Bug and security tasks begin by writing a failing reproduction test that proves the defect, followed by the minimal fix that turns it green. Refactor tasks may execute **only** after their upstream characterization-test task is `done`.
4. **Never Delete, Skip, or Weaken a Test:** Adding `t.Skip`, `.skip`, `pixel.exclude: true`, `//nolint:testpackage`, or loosening assertions to pass CI is forbidden.
5. **Deterministic Concurrency (`quartz.NewMock`, Zero `time.Sleep`):** Go tests must call `t.Parallel()` (unless mutating documented package globals), use unique identifiers, never call `time.Sleep`, and never invoke `require.*` / `t.FailNow` from non-test HTTP handler goroutines (`assert.*` + channel reporting only).
6. **Zero Secrets & Zero Raw Error Leaks:** Never commit credentials, tokens, private keys, or unredacted connection URLs in source, fixtures, logs, or PR descriptions. Load secrets solely through environment variables or `0600` files.
7. **Contracts Change Only Through Contract Tasks and ADRs:** OpenAPI/Swagger, `.proto` dRPC definitions, JSON schemas, and SQL migrations (`000602`) change only inside designated contract/schema tasks (`T-0009`, `T-0018`, `T-0029`) followed by `make gen` and `enterprise/audit/table.go` updates.
8. **Protect Human-Owned & Budget-Gated Files:**
   - **Never** rewrite prose in `coderd/x/chatd/ARCHITECTURE.md`; leave concise `TODO` markers in affected sections for human maintainers [E: AGENTS.md:L75-L76 · Repository guardrails].
   - **Never** create, re-enable, or add cron schedules to `.github/workflows/*` or Dependabot without explicit owner authorization (`Q-004`).
   - **Never** edit historical SQL migrations `000001`..`000601` (`ADR-0007`).
9. **Honor Repository Git Hooks:** Install and run `scripts/githooks` (`git config core.hooksPath scripts/githooks`). Passing `--no-verify` or `--force` is strictly prohibited [E: AGENTS.md:L45-L49 · Workflow].
10. **Follow Canonical Exemplars:** Imitate the codebase's established exemplars listed in [conventions.md](conventions.md) (`db2sdk` converters, `httpapi.WriteOAuth2Error`, `InTx` pure-DB closures, `FE1`-`FE10` frontend rules, React Compiler rules in `AgentsPage`/`aiModels`).
11. **No Unauthorized Dependencies:** Do not modify `go.mod`, `go.sum`, `site/package.json`, or `site/pnpm-lock.yaml` unless your task spec explicitly authorizes a dependency update.
12. **Zero Forbidden Dashes (S5):** Never emit Unicode em dashes (`U+2014`), en dashes (`U+2013`), or spaced double hyphens in code, comments, strings, docs, commits, or completion reports [E: AGENTS.md:L90 · Code and writing style].
