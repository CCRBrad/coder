# Factory Discovered-Work Inbox
Title: Out-of-Scope Discovered Work Queue for Executing Agents | Pack version: 1 | Generated: 2026-11-22T02:46:15-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [master-build-plan.md](master-build-plan.md), [../06-factory/orchestration-guide.md](../06-factory/orchestration-guide.md), [../06-factory/handoff-protocol.md](../06-factory/handoff-protocol.md)

## Instructions for Executing Agents

Do **not** expand your task scope or edit files outside your task's `Owns` list when you notice adjacent bugs, tech debt, or follow-up improvements. Append one row to the table below and continue your assigned task. The sprint orchestrator triages all `NEW` rows at each sprint exit gate.

## Inbox Queue

| Discovered At (ISO-8601) | Discovering Task | Severity (`P0`-`P3`) | Location (`[E: path:Lx-Ly · symbol]`) | Summary of Discovered Issue | Triage Status (`NEW` / `PROMOTED` / `DEFERRED`) |
|---|---|---|---|---|---|
| 2026-11-24T02:16:00Z | T-0001 | P2 | [E: scripts/githooks/pre-commit:L31-L38 · pre-commit] | Linked worktrees under `.agents/workspaces/` have `.git` as a pointer file, so Go 1.26 (`vcs.isVCSRoot` `isDir: true`) walks up to `.agents/.git` and exits 128 on `go build` unless `-buildvcs=false` or `GOFLAGS=-buildvcs=false` is set (documented in root `AGENTS.md`). | DEFERRED |
| 2026-11-24T02:16:00Z | T-0001 | P3 | [E: docs/factory/_working/validate_pack.py:L519-L520 · main] | `validate_pack.py` defaults `--worktree` to `coder-factory-plan-20261119` instead of the current working directory; worker worktrees pass `--worktree .` (documented in `AGENTS.md`). | DEFERRED |
| 2026-11-24T02:17:00Z | T-0001 | P3 | [E: scripts/githooks/pre-commit:L40-L43 · pre-commit] | `scripts/githooks/pre-commit` runs `git config --worktree core.hooksPath scripts/githooks` under `set -euo pipefail`, requiring `git config extensions.worktreeConfig true` during linked worktree setup. | DEFERRED |
| 2026-11-24T02:35:00Z | T-0002 | P3 | [E: docs/factory/03-architecture/contracts/openapi-remediation-patch.yaml:L87-L105 · /api/v2/chats/{chat}/diff-contents] | Contract patch cites `/api/v2/chats/{chat}/diff-contents` and `403`, whereas actual route in `coderd/chat_routes.go:L93` is `/api/v2/chats/{chat}/diff` and shared readers receive `200` stored metadata with empty `Diff` (scoped for alignment in `T-0029`, SP-10). | PROMOTED |
| 2026-11-24T02:35:00Z | T-0002 | P3 | [E: coderd/exp_chats_test.go:L12220-L12732 · TestGetChatDiffStatus,TestGetChatDiffContents] | Multi-user `NotFoundForDifferentUser` subtests use `testutil.WaitLong` (25s), which can expire under `-parallel=4` `-race` contention (`-parallel=2` passes reliably); direct empty-origin testing of unexported `resolveChatGitAccessToken` belongs in a future `coderd/exp_chats_internal_test.go`. | DEFERRED |
| 2026-11-24T02:20:31Z | T-0004 | P3 | [E: coderd/rbac/regosql/sqltypes/equality_test.go:L120-L127 · TestEquality] | `TestEquality` else branch omits `require.Empty(t, gen.Errors())` when `ExpectedErrors == 0`. | DEFERRED |
| 2026-11-24T02:20:31Z | T-0004 | P3 | [E: coderd/rbac/regosql/acl_mapping_var.go:L117 · ACLMappingVar.SQLString] | `g.Subfield` is interpolated into `'%s'` without single-quote escaping (only constant `"permissions"` today). | DEFERRED |
| 2026-11-24T17:56:00Z | T-0006 | P3 | [E: coderd/x/chatd/chatd_helpers_test.go:L81-L86 · anthropicRequestBody] | `anthropicRequestBody` is called from mock HTTP handler goroutines in `chatd_test.go` and calls `require.NoError(t, err)` instead of `assert.NoError` (outside `T-0006` `Owns`). | NEW |
| 2026-11-24T17:56:00Z | T-0006 | P3 | [E: coderd/x/chatd/pre_tool_use_test.go:L1312-L1329 · preToolUseConsumer] | `preToolUseConsumer` runs `require.NoError` / `decodeHookData` inside an `httptest.NewServer` handler goroutine (outside `T-0006` `Owns`). | NEW |
