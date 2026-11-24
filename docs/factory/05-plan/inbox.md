# Factory Discovered-Work Inbox
Title: Out-of-Scope Discovered Work Queue for Executing Agents | Pack version: 1 | Generated: 2026-11-22T02:46:15-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [master-build-plan.md](master-build-plan.md), [../06-factory/orchestration-guide.md](../06-factory/orchestration-guide.md), [../06-factory/handoff-protocol.md](../06-factory/handoff-protocol.md)

## Instructions for Executing Agents

Do **not** expand your task scope or edit files outside your task's `Owns` list when you notice adjacent bugs, tech debt, or follow-up improvements. Append one row to the table below and continue your assigned task. The sprint orchestrator triages all `NEW` rows at each sprint exit gate.

## Inbox Queue (Empty Template at Pack Baseline)

| Discovered At (ISO-8601) | Discovering Task | Severity (`P0`-`P3`) | Location (`[E: path:Lx-Ly · symbol]`) | Summary of Discovered Issue | Triage Status (`NEW` / `PROMOTED` / `DEFERRED`) |
|---|---|---|---|---|---|
| 2026-11-24T02:35:00Z | T-0002 | P3 | `[E: docs/factory/03-architecture/contracts/openapi-remediation-patch.yaml:L87-L105 · /api/v2/chats/{chat}/diff-contents]` | Contract patch cites `/api/v2/chats/{chat}/diff-contents` and `403`, whereas actual route in `coderd/chat_routes.go:L93` is `/api/v2/chats/{chat}/diff` and shared readers receive `200` stored metadata with empty `Diff` (align in T-0029). | NEW |
| 2026-11-24T02:35:00Z | T-0002 | P3 | `[E: coderd/exp_chats_test.go:L12220-L12732 · TestGetChatDiffStatus,TestGetChatDiffContents]` | Multi-user `NotFoundForDifferentUser` subtests use `testutil.WaitLong` (25s), which can expire under `-parallel=4` `-race` contention; also direct empty-origin testing of unexported `resolveChatGitAccessToken` requires `coderd/exp_chats_internal_test.go` (outside `T-0002` `Owns`). | NEW |
