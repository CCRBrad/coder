# Module Dossier: `coderd-x`

Pack version: 1 | Generated: 2026-11-20T14:42:17-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

Compiled from 13 verified line-by-line shards covering 411 FULL files (182,944 lines).


## Part 1 of 13 (33 FULL files, 13067 lines)

Shard: `coderd-x__part01of13`
HEAD: `9839406ff7c97859434761d2a356d7b07183502d`
Files covered: 33 (33 FULL, 13,067 total lines read)

## Summary & Key Findings

This shard covers the agent lifecycle hook HTTP dispatcher (`coderd/x/agenthooks/dispatch`), the authoritative `chatd` architecture specification (`coderd/x/chatd/ARCHITECTURE.md`), ACP workspace-local subagent tools (`acp*.go`), turn debug run tracking (`active_turn_debug.go`), concurrent-agent capacity admission and metrics (`agentadmission.go`, `capacity.go`), workspace agent selection (`agentselect`), chat auto-archive worker (`auto_archive.go`), core state-machine mutation wrappers (`chat_mutations.go`), and the nested tool-less advisor package (`chatadvisor`).

### Bugs & Functional Issues

1. **Auto-archive drops audit logs and metrics on mid-tick context cancellation**: In `archiveOnce`, if `ctx` is canceled while iterating over candidate rows after one or more families have already committed `SetFamilyArchived`, the loop executes `return` immediately instead of `break`, skipping `AutoArchiveRecords.Add` and `dispatchChatAutoArchive` (which specifically passes `context.WithoutCancel(ctx)` to `auditAutoArchivedChats` so audits finish on shutdown) `[E: coderd/x/chatd/auto_archive.go:98-127 · chatWorker.archiveOnce]`.
2. **Nil `NotificationsEnqueuer` panics in auto-archive**: Unlike `Auditor` and `AutoArchiveRecords`, `w.opts.NotificationsEnqueuer` is dereferenced without a nil guard in `enqueueAutoArchiveDigests` `[E: coderd/x/chatd/auto_archive.go:292-299 · chatWorker.enqueueAutoArchiveDigests]`.
3. **Advisor and ACP non-wait tools swallow context cancellation as normal tool responses**:
   - `Runtime.RunAdvisor` catches every error from `chatretry.Retry` (including `context.Canceled` on user interrupt) and returns `AdvisorResult{Type: ResultTypeError}` with a `nil` Go error, which `Tool` marshals into a non-error `ToolResponse` (`IsError: false`) `[E: coderd/x/chatd/chatadvisor/runner.go:80-97 · Runtime.RunAdvisor]`, `[E: coderd/x/chatd/chatadvisor/tool.go:96-104 · Tool]`.
   - Similarly, `acpToolset.spawn`, `message`, and `interrupt` convert `context.Canceled` from `acpToolRequest` into `(ToolResponse{IsError: true}, nil)` rather than propagating `ctx.Err()` the way `acpToolset.wait` does `[E: coderd/x/chatd/acp.go:144-159 · acpToolRequest]`, `[E: coderd/x/chatd/acp.go:186-201 · acpToolset.spawn]`, `[E: coderd/x/chatd/acp_wait.go:132-134 · acpToolset.wait]`.
4. **Advisor `resetProviderOptionsForNestedCall` misses OpenAI Chat Completions `Store`**: `cloneProviderOptions` and `resetProviderOptionsForNestedCall` only handle `*fantasyopenai.ResponsesProviderOptions`; if an advisor model uses OpenAI Chat Completions (`*fantasyopenai.ProviderOptions`), which also supports `store` per `ARCHITECTURE.md`, `Store` is not forced to `false` `[E: coderd/x/chatd/chatadvisor/runtime.go:80-112 · cloneProviderOptions, resetProviderOptionsForNestedCall]`, `[E: coderd/x/chatd/ARCHITECTURE.md:1249-1263 · OpenAI transport selection]`.
5. **Negative `PriorUses` unchecked in `chatadvisor.NewRuntime`**: `NewRuntime` stores `int64(cfg.PriorUses)` without checking `cfg.PriorUses < 0`, which would inflate the turn quota above `MaxUsesPerRun` `[E: coderd/x/chatd/chatadvisor/runtime.go:42-72 · NewRuntime]`.
6. **ACP wait timeout has no upper bound and races when `<= 0`**: `acpToolset.wait` accepts arbitrary `args.TimeoutSeconds` with no maximum cap, allowing an LLM call to hold a worker goroutine and concurrent-agent capacity slot arbitrarily long `[E: coderd/x/chatd/acp_wait.go:66-70 · acpToolset.wait]`. When `TimeoutSeconds <= 0`, `acpToolset.timeout` schedules cancellation asynchronously via `clock.AfterFunc`, racing with `for waitCtx.Err() == nil` so `WatchACPSession` may or may not execute `[E: coderd/x/chatd/acp.go:276-280 · acpToolset.timeout]`, `[E: coderd/x/chatd/acp_internal_test.go:395-397 · TestACPWaitTimeoutAndCancellation]`.
7. **ACP event cursor does not validate `GenerationID` continuity**: `consumeACPEvents` compares only `event.Cursor.Seq` against `state.cursor.Seq` and overwrites `state.cursor` unconditionally on `ACPEventKindSnapshot` without checking `GenerationID` equality `[E: coderd/x/chatd/acp_wait.go:157-175 · consumeACPEvents]`.
8. **ACP transcript edge cases**:
   - `appendPart` resets `t.messageID = id` even when `messageID == nil` (`id == ""`), so an untagged chunk interleaved between chunks carrying the same `messageId` splits one message into multiple transcript messages `[E: coderd/x/chatd/acp_transcript.go:45-69 · acpTranscript.appendPart]`.
   - Non-text ACP content blocks (such as images with base64 `data`) are serialized verbatim as raw JSON into `ChatMessageText` parts in both live preview deltas and final transcript messages `[E: coderd/x/chatd/acp_transcript.go:92-94 · acpContentText]`, `[E: coderd/x/chatd/acp_transcript.go:161-166 · acpTranscript.consume]`.
   - `updateTool` eagerly appends a `ChatMessageRoleTool` entry on non-terminal tool statuses (`pending`/`in_progress`), leaking pending tool-result entries into `transcript.messages` on timeout even though live previews withhold them until `completed`/`failed` `[E: coderd/x/chatd/acp_transcript.go:222-251 · acpTranscript.updateTool]`.
9. **Hook dispatcher validation edge cases**:
   - `validateHookURL` compares `host == "localhost"` case-sensitively, rejecting uppercase loopback forms like `http://LOCALHOST:8080` `[E: coderd/x/agenthooks/dispatch/dispatcher.go:138-151 · validateHookURL]`.
   - If `d.timeout <= 0`, `acquire` returns `ResultOverCapacity` (checked before `ctx.Done()`) rather than a timeout or configuration error `[E: coderd/x/agenthooks/dispatch/dispatcher.go:218 · Dispatcher.Dispatch]`, `[E: coderd/x/agenthooks/dispatch/dispatcher.go:265-285 · acquire]`.
   - `validateResponse` caps `ModelContext` at 16 KiB, but leaves `UserMessage`, `Permission.Reason`, and `Permission.InputOverride` bounded only by the 1 MiB response body limit, and does not verify that `EventPreToolUse` `input_override` is a JSON object `[E: coderd/x/agenthooks/dispatch/dispatcher.go:590-622 · validateResponse]`.
   - `ResultInternalError` is defined as a constant but never emitted `[E: coderd/x/agenthooks/dispatch/dispatcher.go:52-61 · Result]`.
10. **Fallback title probe ignores `TitleSource` on `SendMessage`**: If a user explicitly creates an empty chat titled `"New Chat"` (`TitleSource == user`), the first `SendMessage` still probes `chat_messages`, sets `result.FirstUserTurn = true`, and attempts a fallback title update (relying on DB rank protection, while callers inspecting `FirstUserTurn` may trigger unnecessary background title generation) `[E: coderd/x/chatd/chat_mutations.go:186-196 · Server.SendMessage]`, `[E: coderd/x/chatd/chat_mutations.go:228-246 · Server.SendMessage]`, `[E: coderd/x/chatd/ARCHITECTURE.md:571 · POST /api/v2/chats]`.
11. **`EditQueuedMessage` silently drops `ModelConfigID` and `ReasoningEffort` when `Content` is omitted**: Both override fields are gated behind `if len(contentParts) > 0` `[E: coderd/x/chatd/chat_mutations.go:632-683 · Server.EditQueuedMessage]`.
12. **`CompactChat` and `ClearChat` mutate before eligibility checks**: Both run their state transitions (`RequestCompaction`, `ClearContext` inserting 3 message rows) before checking `firstUncompressedAssistantAfter` / `hasClearableMessageAfter` and rolling back on `ErrNothingToCompact` / `ErrNothingToClear`, which burns Postgres `chat_messages.id` sequence values on repeated no-op `/clear` calls `[E: coderd/x/chatd/chat_mutations.go:941-962 · Server.CompactChat]`, `[E: coderd/x/chatd/chat_mutations.go:994-1021 · Server.ClearChat]`.

### Security, RBAC & Tenant Isolation

1. **Missing organization and enabled-state validation on `SubmitToolResults` `ModelConfigID`**: Unlike `SendMessage`, `EditMessage`, and `EditQueuedMessage` (all of which call `validateModelConfigOverride(ctx, p.db, chat.OrganizationID, opts.ModelConfigID)`), `Server.SubmitToolResults` forwards any non-nil `opts.ModelConfigID` directly into `tx.CompleteRequiresAction` without checking organization membership or enabled status `[E: coderd/x/chatd/chat_mutations.go:798-807 · Server.SubmitToolResults]`, `[E: coderd/x/chatd/chat_mutations.go:96 · Server.SendMessage]`, `[E: coderd/x/chatd/chat_mutations.go:334 · Server.EditMessage]`, `[E: coderd/x/chatd/chat_mutations.go:647 · Server.EditQueuedMessage]`.
2. **Pre-transaction model config validation TOCTOU**: `SendMessage`, `EditMessage`, and `EditQueuedMessage` validate `opts.ModelConfigID` before acquiring the chat row lock and use `requestedModel.UUID` inside the transaction without re-checking enabled status under lock (mitigated later by worker generation revalidation, per `ARCHITECTURE.md`) `[E: coderd/x/chatd/chat_mutations.go:91-100 · Server.SendMessage]`, `[E: coderd/x/chatd/chat_mutations.go:160-168 · Server.SendMessage]`, `[E: coderd/x/chatd/ARCHITECTURE.md:855-857 · Organization-local model selection and fallback]`.
3. **Hook response key-folding defense**: `dispatcher.go` rigorously prevents JSON field-override attacks (case-folding and Unicode simple-fold orbits like `U+017F`, duplicate keys, trailing JSON values, unknown fields, and HTTP redirects on signed JWT requests) `[E: coderd/x/agenthooks/dispatch/dispatcher.go:176-178 · New]`, `[E: coderd/x/agenthooks/dispatch/dispatcher.go:466-588 · decodeResponse, foldJSONName, rejectDuplicateKeys]`.
4. **System/internal RBAC elevation boundaries**:
   - `agentCapacityLimiter.Admit` explicitly elevates with `dbauthz.AsChatd(ctx)` `[E: coderd/x/chatd/agentadmission.go:60-65 · agentCapacityLimiter.Admit]`.
   - `enqueueAutoArchiveDigests` elevates with `dbauthz.AsNotifier(ctx)` `[E: coderd/x/chatd/auto_archive.go:292-299 · chatWorker.enqueueAutoArchiveDigests]`.
   - `refreshCapacityMetrics` does not call `dbauthz.AsChatd(ctx)` itself and depends on the worker loop context carrying system authorization `[E: coderd/x/chatd/capacity.go:50-78 · chatWorker.refreshCapacityMetrics]`.

### Concurrency, Locking & Resource Management

1. **Mutex held across database I/O in `runnerDebugTurn`**: `runnerDebugTurn.Ensure` and `RecordMCPConnectSummaries` hold `d.mu` while invoking `debug.Service.BeginRun` (a database write), blocking concurrent `Context`, `RecordOutcome`, and `Finalize` callers until `BeginRun` completes `[E: coderd/x/chatd/active_turn_debug.go:38-118 · runnerDebugTurn.Ensure, runnerDebugTurn.ensureLocked]`, `[E: coderd/x/chatd/active_turn_debug.go:139-157 · runnerDebugTurn.RecordMCPConnectSummaries]`.
2. **Backing array retention on `mcp_connect` summary cap**: `mergeMCPConnectSummariesLocked` truncates via `existing = existing[over:]`, retaining dropped `ConnectSummary` structs in the slice's backing array until reallocation `[E: coderd/x/chatd/active_turn_debug.go:175-190 · runnerDebugTurn.mergeMCPConnectSummariesLocked]`.
3. **Transaction-wide `lock_timeout` side effect in `agentCapacityLimiter.Admit`**: `Admit` calls `store.SetTransactionLockTimeout` (5s) without resetting it, so subsequent queries in the caller's acquisition transaction inherit that 5-second lock timeout `[E: coderd/x/chatd/agentadmission.go:68-75 · agentCapacityLimiter.Admit]`.
4. **Non-transactional capacity gauge sampling**: `refreshCapacityMetrics` runs `CountChatCapacityActiveByPool` and `CountChatCapacityQueuedByPool` in separate queries and zeroes `queuedRoot`/`queuedSubagent` whenever `active < limits`, which can transiently report 0 queued chats during slot turnover; additionally `capacityMetricsLoop` does not perform an immediate startup refresh and `newCapacityMetrics` calls `registerer.MustRegister` without a nil guard `[E: coderd/x/chatd/capacity.go:18-85 · newCapacityMetrics, chatWorker.capacityMetricsLoop, chatWorker.refreshCapacityMetrics]`.
5. **Pre-lock lifecycle hook dispatch**: `SendMessage`, `EditMessage`, `EditQueuedMessage`, and `SubmitToolResults` dispatch external HTTP hooks before locking the chat row (avoiding DB lock contention across network calls), which means a hook (including `EventSessionStart` + `EventUserPromptSubmit` in `EditMessage`) can fire even if the subsequent transaction fails or rolls back `[E: coderd/x/chatd/chat_mutations.go:101-128 · Server.SendMessage]`, `[E: coderd/x/chatd/chat_mutations.go:339-357 · Server.EditMessage]`, `[E: coderd/x/chatd/chat_mutations.go:762-779 · Server.SubmitToolResults]`.

### Architecture & State-Machine Drift (`ARCHITECTURE.md`)

1. **Unresolved `TODO` markers in `ARCHITECTURE.md`**:
   - Project memory prose (`ARCHITECTURE.md:1172, 1185`) still describes mutable memories, nudge at 180/200, and the index inside `read_memory`'s tool description, whereas inline `TODO(f0ssel)` comments state memories are now immutable, `consolidate_memory` exists, the nudge fires at 160 targeting <140, and the index moved into model-only user rows `[E: coderd/x/chatd/ARCHITECTURE.md:1172-1190 · Project memory]`.
   - Stream `history_reset` and `after_id` first-sync behavior carry unresolved `TODO (#29808)` notes `[E: coderd/x/chatd/ARCHITECTURE.md:1388-1389 · Client-visible stream events]`, `[E: coderd/x/chatd/ARCHITECTURE.md:1554 · Message synchronization]`.
2. **ACP subagents undocumented in `ARCHITECTURE.md`**: The four ACP tools (`acp_spawn_agent`, `acp_wait_agent`, `acp_message_agent`, `acp_interrupt_agent`) and `ExperimentChatACPSubagents` gating are absent from `ARCHITECTURE.md` `[E: coderd/x/chatd/acp.go:55-89 · Server.acpTools, newACPTools]`, `[E: coderd/x/chatd/ARCHITECTURE.md:1168-1181 · Generation goroutine]`.
3. **Auto-archive candidate spec omits `paused`**: `ARCHITECTURE.md` lists excluded statuses as `running`, `interrupting`, and `requires_action`, omitting `paused`, whereas `TestAutoArchiveCandidateQueriesAgree` verifies `paused` roots and roots with `paused` children are excluded `[E: coderd/x/chatd/ARCHITECTURE.md:1338 · Auto-archive loop]`, `[E: coderd/x/chatd/auto_archive_recheck_internal_test.go:220-235 · TestAutoArchiveCandidateQueriesAgree]`.
4. **Goroutine state lists omit `*1P` states in prose**: Generation, interrupt, and dynamic-tools timeout goroutine subsections list `R0`/`R1`, `I0`/`I1`, and `A0`/`A1` respectively, omitting `R1P`, `I1P`, and `A1P` (which are included in the Event processing steps) `[E: coderd/x/chatd/ARCHITECTURE.md:1110-1112 · Event processing]`, `[E: coderd/x/chatd/ARCHITECTURE.md:1143 · Generation goroutine]`, `[E: coderd/x/chatd/ARCHITECTURE.md:1304 · Interrupt goroutine]`, `[E: coderd/x/chatd/ARCHITECTURE.md:1316 · Dynamic tools timeout goroutine]`.
5. **`ArchiveChat` doc comment omits `E1P`**: `ArchiveChat` doc comment states only `(W, E0, E1)` are archivable, whereas `ARCHITECTURE.md` includes `E1P -> SetArchived(true) -> XE1P` `[E: coderd/x/chatd/chat_mutations.go:488-490 · Server.ArchiveChat]`, `[E: coderd/x/chatd/ARCHITECTURE.md:581-584 · PATCH /api/v2/chats/{chat}]`.
6. **Queued-message edit hook failure diverges from chat-error behavior**: `ARCHITECTURE.md` states affected chats can enter an error state on hook failure, while `EditQueuedMessage` explicitly returns `chathooks.UserPromptDenial(err)` without parking the chat in error `[E: coderd/x/chatd/ARCHITECTURE.md:1363 · Lifecycle hooks]`, `[E: coderd/x/chatd/chat_mutations.go:658-663 · Server.EditQueuedMessage]`.

### Test Gaps

1. **`chat_mutations_internal_test.go` only tests `updateChat`**: None of the 13 `Server` mutation methods in `chat_mutations.go` (1,057 lines) have unit tests in this file `[E: coderd/x/chatd/chat_mutations_internal_test.go:18-101 · TestUpdateChat]`, `[E: coderd/x/chatd/chat_mutations.go:62-1057 · Server]`.
2. **Duplicate subtest name in `dispatcher_internal_test.go`**: Two table entries in `TestDispatcherProtocolErrors` share the exact name `"duplicate key inside input_override"` `[E: coderd/x/agenthooks/dispatch/dispatcher_internal_test.go:422-460 · TestDispatcherProtocolErrors]`.
3. **Missing unit tests for `chatadvisor` Chat Completions `Store` reset, negative `PriorUses`, and context cancellation**: `runner_test.go` only tests `ResponsesProviderOptions` `Store` disabling and never tests `context.Canceled` propagation or negative `PriorUses` `[E: coderd/x/chatd/chatadvisor/runner_test.go:482-631 · TestNewRuntimeValidation, TestAdvisorRunDisablesStoreAndIsConsistentAcrossCalls]`.
4. **Missing auto-archive tests for mid-tick cancellation audit preservation and child-chat counter semantics**: `auto_archive_internal_test.go` tests single-root counter increments and pre-canceled digest dispatch, but not mid-tick cancellation after partial commits `[E: coderd/x/chatd/auto_archive_internal_test.go:491-600 · TestWorker_AutoArchiveIncrementsRecordsCounter, TestWorker_AutoArchiveDigestDispatchStopsWhenCanceled]`.
5. **Missing `acp` tests for `GenerationID` change mid-stream, `TimeoutSeconds` upper-bound abuse, and context cancellation during `spawn`/`message`/`interrupt`** `[E: coderd/x/chatd/acp_internal_test.go:263-544 · TestACPSpawnRetryAndInitialFailure, TestACPWaitReconnect]`.
6. **`agentselect_test.go` does not assert sentinel errors with `errors.Is`**: Only checks error text substrings, not `agentselect.ErrNoEligibleAgents` or `agentselect.ErrMultipleChatAgents` `[E: coderd/x/chatd/agentselect/agentselect_test.go:169-174 · TestFindChatAgent]`.

---

## Part 2 of 13 (5 FULL files, 7804 lines)

## Summary & Key Findings

This shard covers the core `chatd.Server` orchestration and lifecycle implementation (`chatd.go`), lazy debug service initialization and cleanup retries (`chatd_debug.go`), and three test suites (`chatd_helpers_test.go`, `chatd_internal_test.go`, `chatd_retry_test.go`) totaling 5 files and 7,804 lines.

### Bugs & Logic Defects

1. **Wrong context passed to `updateChatSummary` in `storeSubagentReportSummary` (RBAC failure risk):** `storeSubagentReportSummary` elevates `authCtx := dbauthz.AsChatd(ctx)` with a comment explicitly stating narrow daemon access is for best-effort summary writes, uses `authCtx` for `latestSubagentAssistantMessage`, and then calls `p.updateChatSummary(ctx, ...)` with the un-elevated `ctx` [E: coderd/x/chatd/chatd.go:2628-2649 · storeSubagentReportSummary]. Unlike `updateLastTurnSummary`, which elevates internally [E: coderd/x/chatd/chatd.go:2368-2369 · updateLastTurnSummary], `updateChatSummary` preserves the caller's actor [E: coderd/x/chatd/chatd.go:2572-2593 · updateChatSummary], as pinned by `TestUpdateChatSummary/TrimsAndPublishes` [E: coderd/x/chatd/chatd_internal_test.go:95-130 · TestUpdateChatSummary]. By contrast, `generateAndStoreChatSummary` reassigns `ctx = dbauthz.AsChatd(ctx)` before calling `updateChatSummary` [E: coderd/x/chatd/chatd.go:2458-2519 · generateAndStoreChatSummary]. If `storeSubagentReportSummaryAsync` is triggered from any non-chatd actor context, the summary write will fail authorization.
2. **`dispatchSuccessfulTurnPush` hardcodes `ChatStatusWaiting` for `ChatStatusPaused` turns:** `maybeFinalizeTurnStatusLabelAndPush` routes both `ChatStatusWaiting` and `ChatStatusPaused` to `finalizeSuccessfulTurnStatusLabelAndPush` [E: coderd/x/chatd/chatd.go:2189-2193 · maybeFinalizeTurnStatusLabelAndPush], which calls `dispatchSuccessfulTurnPush` without forwarding `status` [E: coderd/x/chatd/chatd.go:2214-2224 · finalizeSuccessfulTurnStatusLabelAndPush]. `dispatchSuccessfulTurnPush` hardcodes `database.ChatStatusWaiting` for both the fallback push body and the status logged in `dispatchPush` [E: coderd/x/chatd/chatd.go:2291-2305 · dispatchSuccessfulTurnPush], misreporting paused turns as waiting.
3. **In-place backing-array mutation in `stripAdvisorGuidanceBlock`:** `stripAdvisorGuidanceBlock` filters messages using `filtered := msgs[:0]` [E: coderd/x/chatd/chatd.go:220-229 · stripAdvisorGuidanceBlock], mutating the caller's underlying slice array in place and retaining stale tail element references. Contrast with `replacePlanPathPlaceholder`, which defensively calls `slices.Clone(prompt)` before mutating [E: coderd/x/chatd/chatd.go:2075-2096 · replacePlanPathPlaceholder].
4. **Inconsistent model-config validation in `CreateChat` when lifecycle hooks are enabled:** `CreateChat` calls `requireEnabledChatModelConfig` only when `opts.ModelConfigID != uuid.Nil` [E: coderd/x/chatd/chatd.go:652-656 · CreateChat], but inside the `p.hooks.Enabled() && len(contentParts) > 0` branch it calls `validateCreateModelConfigID` [E: coderd/x/chatd/chatd.go:678-682 · CreateChat], which rejects `uuid.Nil` with `ErrInvalidModelConfigID` and otherwise performs a redundant DB lookup via `GetChatModelConfigByID` [E: coderd/x/chatd/chatd.go:862-882 · validateCreateModelConfigID]. Thus `opts.ModelConfigID == uuid.Nil` is rejected when hooks are enabled with initial content, but accepted into `chatstate.CreateChatWithID` when hooks are disabled or initial content is empty.
5. **Sub-second truncation of `inFlightChatStaleAfter` to `int32` seconds:** `New` and `ChatQueuedForCapacity` convert `inFlightChatStaleAfter` via `int32(inFlightChatStaleAfter.Seconds())` [E: coderd/x/chatd/chatd.go:1404-1423 · New] [E: coderd/x/chatd/chatd.go:1571-1576 · ChatQueuedForCapacity], silently truncating sub-second durations to `0`.
6. **Historical oversize images permanently block capped-provider chats:** `chatFileResolver` rejects any raster image `>= imageCap` bytes across all referenced chat history files with a non-retryable `ChatErrorKindConfig` error [E: coderd/x/chatd/chatd.go:1633-1676 · chatFileResolver], bricking subsequent turns on capped providers until the user edits above the message or switches providers (documented in code comments).

### Security, RBAC & Tenant-Isolation Findings

1. **Force On MCP server enforcement (Cure53 CDM-02-010) and validation boundaries:** `enforceForcedMCPServerIDs` correctly fails closed on RBAC or DB errors and filters Force On configs through `httpmw.UserRBACSubject` for `ownerID` so forced enforcement cannot widen access [E: coderd/x/chatd/chatd.go:531-567 · enforceForcedMCPServerIDs]. However, `CreateChat` runs `enforceForcedMCPServerIDs` outside the `CreateChatWithID` transaction [E: coderd/x/chatd/chatd.go:628-632 · CreateChat], whereas `applyRequestedMCPServerIDs` runs inside the transaction [E: coderd/x/chatd/chatd.go:574-597 · applyRequestedMCPServerIDs]. Neither function validates that caller-supplied `MCPServerIDs` belong to `OrganizationID` or are authorized for `OwnerID` (relying on upstream handler validation or turn-time filtering).
2. **Organization-local model isolation properly enforced:** `requireEnabledChatModelConfig`, `validateCreateModelConfigID`, `resolveFallbackModelConfigID`, `resolveModelConfigForOrganization`, and `resolveModelConfig` verify `config.OrganizationID == organizationID`, use `callerModelConfigContext` (owner RBAC) for worker model resolution, and fail with `ErrNoDefaultChatModelConfig` rather than falling back to another organization's default [E: coderd/x/chatd/chatd.go:813-975 · callerModelConfigContext] [E: coderd/x/chatd/chatd.go:1910-1969 · resolveModelConfig].
3. **Asymmetric DB authorization on MCP OAuth2 token refresh conflict fallback:** `refreshMCPTokenIfNeeded` and `markMCPTokenRefreshFailure` elevate writes with `dbauthz.AsChatdTokenOwner(ctx, tok.UserID)`, but on optimistic-lock conflict (`sql.ErrNoRows`), they re-read via `p.db.GetMCPServerUserToken(ctx, ...)` using the un-elevated `ctx` [E: coderd/x/chatd/chatd.go:2875-2900 · refreshMCPTokenIfNeeded] [E: coderd/x/chatd/chatd.go:2933-2958 · markMCPTokenRefreshFailure]. When the conflicting row was deleted concurrently, `refreshMCPTokenIfNeeded` returns a cleared `tok` struct with empty credentials in the slice instead of omitting it [E: coderd/x/chatd/chatd.go:2904-2907 · refreshMCPTokenIfNeeded].
4. **System prompt DB read authorization asymmetry:** `resolveOrganizationSystemPrompt` wraps `dbauthz.AsChatd(ctx)` because chat creators cannot read org config [E: coderd/x/chatd/chatd.go:2041-2051 · resolveOrganizationSystemPrompt], whereas `resolveDeploymentSystemPrompt` calls `p.db.GetChatSystemPromptConfig(ctx)` directly with the caller's context [E: coderd/x/chatd/chatd.go:2014-2037 · resolveDeploymentSystemPrompt].

### Concurrency, Races & Resource Leaks

1. **Latent deadlock in `drainInflight` if an inflight goroutine spawns nested inflight work during `Close`:** `drainInflight` holds `p.inflightMu.Lock()` across `p.inflight.Wait()` [E: coderd/x/chatd/chatd.go:2779-2783 · drainInflight]. If an inflight goroutine calls `p.goInflight` [E: coderd/x/chatd/chatd.go:2756-2771 · goInflight] and passes `p.inflightClosed.Load()` before `Close()` sets `p.inflightClosed.Store(true)` [E: coderd/x/chatd/chatd.go:2678-2703 · Close], then `drainInflight` acquires `inflightMu` before that goroutine reaches L2764, `drainInflight` deadlocks waiting for the goroutine while holding `inflightMu`. Acquiring and immediately releasing `inflightMu` as a barrier after `inflightClosed.Store(true)` before calling `p.inflight.Wait()` eliminates this deadlock window.
2. **Unsynchronized unsubscribe pointers in `Close()`:** `Close()` reads and nils `p.configCacheUnsubscribe` and `p.providerCacheUnsubscribe` without synchronization [E: coderd/x/chatd/chatd.go:2680-2687 · Close], creating a data race if `Close()` is invoked concurrently.
3. **`New()` panics on `newChatWorker` error after starting `streamSyncPoller`:** `New` starts `p.streamSyncPoller` at L1401, then panics instead of returning an error if `newChatWorker` fails [E: coderd/x/chatd/chatd.go:1400-1430 · New], leaking the started poller goroutine. Additionally, pubsub subscription errors for `ChatConfigEventChannel` and `AIProvidersChangedChannel` are logged and ignored [E: coderd/x/chatd/chatd.go:1437-1472 · New], leaving `configCache` without cross-replica invalidation.
4. **Uncancelled sibling refreshes in `refreshExpiredMCPTokens`:** `refreshExpiredMCPTokens` uses `var eg errgroup.Group` without `errgroup.WithContext(ctx)` [E: coderd/x/chatd/chatd.go:2803-2830 · refreshExpiredMCPTokens], so a DB error in one goroutine does not cancel concurrent outbound OAuth2 refresh HTTP calls.
5. **Loop-scoped `defer timer.Stop()` in `scheduleDebugCleanup`:** `scheduleDebugCleanup` calls `defer timer.Stop()` inside the retry loop [E: coderd/x/chatd/chatd_debug.go:75-85 · scheduleDebugCleanup], deferring timer cleanup until goroutine exit instead of stopping per iteration (bounded to 2 timers given `debugCleanupAttempts = 3`).
6. **Lock-free debug service readiness check is sound:** `debugService` initializes `p.debugSvc` inside `sync.Once` before `p.debugSvcReady.Store(...)` and `existingDebugService` checks `p.debugSvcReady.Load()` before reading `p.debugSvc` [E: coderd/x/chatd/chatd_debug.go:34-59 · existingDebugService], establishing a valid happens-before relationship.

### Architecture & State-Machine Drift vs `coderd/x/chatd/ARCHITECTURE.md`

1. **Heartbeat interval vs activity-bump scaling estimate drift:** `DefaultChatHeartbeatInterval` is `9 * time.Second` [E: coderd/x/chatd/chatd.go:82 · DefaultChatHeartbeatInterval], matching `ARCHITECTURE.md` ("every 9 seconds"), but `trackWorkspaceUsage` documents that it "fires every heartbeat (~30s)" and estimates 333 CTE queries/s at 10,000 active chats [E: coderd/x/chatd/chatd.go:1711-1719 · trackWorkspaceUsage]. At 9s heartbeats, actual load is ~1,111 CTE queries/s (3.3x higher).
2. **Undocumented pubsub channels and sidebar summary metadata:** `ARCHITECTURE.md` states there are 2 notification channels (`chat:ownership` and `chat:update:{chat_id}`), and omits `last_turn_summary` and `summary` from the metadata inventory. In code, `Server` also publishes `ChatWatchEvent` notifications (`created`, `title_change`, `diff_status_change`, `summary_change`, `chat_summary_change`) on `ChatWatchEventChannel(ownerID)` [E: coderd/x/chatd/chatd.go:1531-1556 · publishChatPubsubEvent] [E: coderd/x/chatd/chatd.go:1582-1622 · PublishDiffStatusChange] [E: coderd/x/chatd/chatd.go:2401-2403 · updateLastTurnSummary] [E: coderd/x/chatd/chatd.go:2607-2609 · updateChatSummary], and subscribes to `ChatConfigEventChannel` and `AIProvidersChangedChannel` [E: coderd/x/chatd/chatd.go:1437-1472 · New].
3. **Advisor runtime fallback semantics undocumented:** `newAdvisorRuntime` and `resolveAdvisorModelOverride` map `MaxUsesPerRun == 0` to `MaxStepsPerTurn`, default `MaxOutputTokens` to `16384`, fail hard if an override with a valid `AIProviderID` errors (unless it is a `modelCallConfigParseError`), and otherwise fall back to the chat model or skip the advisor (`nil, nil`) [E: coderd/x/chatd/chatd.go:242-364 · newAdvisorRuntime]. `ARCHITECTURE.md` only mentions the advisor's tracing span and retry budget.
4. **Aligned core invariants:** `CreateChat` initial status (`running` vs `waiting`), fallback title recomputation after `UserPromptSubmit` hook override, and `MaxFileLinks` pass-through match `ARCHITECTURE.md` [E: coderd/x/chatd/chatd.go:614-785 · CreateChat]. `RenameChatTitle` write-on-non-user-source semantics match [E: coderd/x/chatd/chatd.go:1017-1039 · RenameChatTitle]. `TestActiveServer_RetryStatePersistedDuringBackoff` verifies `retry_state_version == snapshot_version`, `generation_attempt == 1`, and clearing on recovery per `ARCHITECTURE.md` [E: coderd/x/chatd/chatd_retry_test.go:27-89 · TestActiveServer_RetryStatePersistedDuringBackoff].

### Test Gaps & Test Defects

1. **Broken test isolation in `CreateChatProviderDisabledRejected`:** `TestResolveFallbackModelConfigID/CreateChatProviderDisabledRejected` creates `model` in one org (`newModelConfigOrg(t, db)`) but passes a fresh `OrganizationID: uuid.New()` to `CreateChat` [E: coderd/x/chatd/chatd_internal_test.go:4112-4131 · TestResolveFallbackModelConfigID]. Because `requireEnabledChatModelConfig` returns `ErrInvalidModelConfigID` for both disabled providers and organization mismatches [E: coderd/x/chatd/chatd.go:835-860 · requireEnabledChatModelConfig], the test would pass even if the disabled-provider check regressed.
2. **Missing actor assertion in `TestStoreSubagentReportSummary`:** `TestStoreSubagentReportSummary` mocks `UpdateChatSummary` with `gomock.Any()` and never verifies `dbauthz.ActorFromContext(ctx)` [E: coderd/x/chatd/chatd_internal_test.go:183-300 · TestStoreSubagentReportSummary], missing the `ctx` vs `authCtx` bug in `storeSubagentReportSummary`.
3. **Retry suite gaps in `chatd_retry_test.go`:** `chatd_retry_test.go` covers transient rate-limit recovery, stream silence timeout recovery, and disabled silence timeout [E: coderd/x/chatd/chatd_retry_test.go:27-245 · TestActiveServer_RetryStreamSilenceTimeoutAndClassification], but does not test retry-limit exhaustion (`MaxGenerationRetries` transitioning to `FinishError`), immediate `FinishError` on non-retryable errors, or `retry_state` clearing when leaving `running` via interrupt or `EnterRequiresAction`.
4. **Shard coverage gaps (may be covered in other shards):** Within this shard's test files, there are no direct tests for `stripAdvisorGuidanceBlock`, `resolveAdvisorModelOverride`, `newAdvisorRuntime`, `enforceForcedMCPServerIDs`, `applyRequestedMCPServerIDs`, `chatFileResolver`, `ProposeChatTitle`/`generateManualTitleCandidate`, `PublishDiffStatusChange`, `ChatQueuedForCapacity`, `refreshExpiredMCPTokens`/`markMCPTokenRefreshFailure`, or `scheduleDebugCleanup`.

---

## Part 3 of 13 (7 FULL files, 15567 lines)

## Summary & Key Findings

This shard covers the primary integration test suite for `coderd/x/chatd` (`chatd_test.go`, 15,068 lines) and the context propagation, benchmark, and test harness files of `coderd/x/chatd/chatdebug` (6 files, 499 lines). Total coverage: 7 files, 15,567 lines read in full.

### Bugs & Test Correctness Defects

1. **Vacuous type-mismatched assertion in debug title test**: `TestProposeChatTitle_DebugRun` asserts `require.NotEqual(t, uuid.Nil, message.ID)` where `message.ID` is an `int64` database sequence ID, not a `uuid.UUID` [E: coderd/x/chatd/chatd_test.go:8941-8950 · TestProposeChatTitle_DebugRun]. Because `uuid.UUID` and `int64` are distinct types, `require.NotEqual` always succeeds even if `message.ID == 0`; this should be `require.NotZero(t, message.ID)`.
2. **`require.*` / `t.Fatalf` called from HTTP handler goroutines**: Multiple tests invoke `require.*` or `t.Fatalf` inside `httptest.Server` / `chattest.NewOpenAI` / `chattest.NewAnthropic` handler goroutines, violating Go's `testing.T` rule that `FailNow` must only run on the test goroutine (which can hang `httptest.Server.Close()` on assertion failure). Affected sites include `anthropicCompactionResponse` [E: coderd/x/chatd/chatd_test.go:4588-4596 · anthropicCompactionResponse], `TestActiveServer_RoutingPreservesAPIKeyAfterCompaction` [E: coderd/x/chatd/chatd_test.go:4677-4678 · TestActiveServer_RoutingPreservesAPIKeyAfterCompaction], `TestActiveServer_CompactionRecordsMetric` [E: coderd/x/chatd/chatd_test.go:4794-4800 · TestActiveServer_CompactionRecordsMetric], `TestActiveServer_Compaction` [E: coderd/x/chatd/chatd_test.go:4880-4893 · TestActiveServer_Compaction], `TestActiveServer_ManualCompaction` [E: coderd/x/chatd/chatd_test.go:5118-5119 · TestActiveServer_ManualCompaction], `TestActiveServer_CompactionModelOverride` [E: coderd/x/chatd/chatd_test.go:5877-5902 · TestActiveServer_CompactionModelOverride], `TestProposeChatTitle_DebugRun` [E: coderd/x/chatd/chatd_test.go:8911-8914 · TestProposeChatTitle_DebugRun], `TestMCPToolSearchGenerationFlows` [E: coderd/x/chatd/chatd_test.go:11174-11235 · TestMCPToolSearchGenerationFlows], and `TestAdvisorHappyPath_RootChat` [E: coderd/x/chatd/chatd_test.go:13768-13785 · TestAdvisorHappyPath_RootChat]. Contrast with `offeredToolNames`, which explicitly documents and uses `assert.NoError` for handler goroutines [E: coderd/x/chatd/chatd_test.go:109-133 · offeredToolNames].
3. **Discarded errors on `InterruptChat`**: `TestInterruptChatDoesNotSendWebPushNotification` [E: coderd/x/chatd/chatd_test.go:9444-9445 · TestInterruptChatDoesNotSendWebPushNotification] and `TestInterruptChatPersistsPartialResponse` [E: coderd/x/chatd/chatd_test.go:10489-10490 · TestInterruptChatPersistsPartialResponse] ignore the returned error (`updated, _ := server.InterruptChat(ctx, chat)`), masking unexpected transition failures until downstream assertions fail.
4. **Unnecessary context allocation in `chatdebug.ReuseStep`**: When `ctx` already holds a `*reuseHolder`, `ReuseStep` wraps `ctx` again with `context.WithValue(ctx, reuseStepKey{}, holder)` instead of returning `ctx` directly [E: coderd/x/chatd/chatdebug/context.go:35-40 · ReuseStep].

### Concurrency, Races & Resource Leaks

1. **Uninterruptible wait loop in mock streaming goroutine**: In `TestAdvisorHappyPath_RootChat`, the nested advisor mock stream goroutine loops on `time.After(testutil.IntervalFast)` until `liveDeltasCaptured()` or `testutil.WaitLong` without selecting on `req.Context().Done()` [E: coderd/x/chatd/chatd_test.go:13805-13815 · TestAdvisorHappyPath_RootChat]. If the test aborts early, the goroutine blocks until `WaitLong` expires, delaying `httptest.Server.Close()`.
2. **Process-global env mutation prevents parallelism**: `TestAgentContextFilesAndSkillsLoadedIntoChat` omits `t.Parallel()` because it mutates `HOME`, `USERPROFILE`, and `agentcontextconfig.Env*` via `t.Setenv` [E: coderd/x/chatd/chatd_test.go:12773-12790 · TestAgentContextFilesAndSkillsLoadedIntoChat].
3. **Goroutine leak enforcement in `chatdebug`**: `chatdebug/main_test.go` enforces `goleak.VerifyTestMain` across `chatdebug_test` [E: coderd/x/chatd/chatdebug/main_test.go:11-13 · TestMain]. `chatdebug.reuseHolder` protects its `*stepHandle` with a `sync.Mutex` [E: coderd/x/chatd/chatdebug/context.go:11-14 · reuseHolder].
4. **Concurrent dynamic tool submission test**: `TestSubmitToolResultsConcurrency` launches 10 synchronized goroutines against `SubmitToolResults` and verifies exactly 1 succeeds while 9 receive `ToolResultStatusConflictError` [E: coderd/x/chatd/chatd_test.go:3581-3634 · TestSubmitToolResultsConcurrency].

### Security, RBAC & Tenant Isolation

1. **Raw `database.Store` bypasses `dbauthz` in almost all `chatd_test.go` tests**: Tests built on `dbtestutil.NewDB(t)` omit `dbauthz` enforcement. `TestMCPServerToolInvocation` explicitly calls out that `dbauthz` RBAC for `GetMCPServerConfigsByIDs` is not exercised here [E: coderd/x/chatd/chatd_test.go:11276-11280 · TestMCPServerToolInvocation]. Likewise, `TestChatTemplateAgentsAllowedEnforcement` [E: coderd/x/chatd/chatd_test.go:12312-12462 · TestChatTemplateAgentsAllowedEnforcement] and `TestEditMessage_MCPServerIDs` [E: coderd/x/chatd/chatd_test.go:1281-1420 · TestEditMessage_MCPServerIDs] validate business rules (`AgentsAllowed`, Cure53 CDM-02-010 `force_on` MCP server retention, explore subagent MCP immutability) without RBAC layer coverage.
2. **Cross-organization model fallback on queued messages**: `TestQueuedCompletionResolvesOrganizationModel` [E: coderd/x/chatd/chatd_test.go:13449-13562 · TestQueuedCompletionResolvesOrganizationModel] and `TestQueuedPromotionResolvesOrganizationModel` [E: coderd/x/chatd/chatd_test.go:13564-13652 · TestQueuedPromotionResolvesOrganizationModel] verify that a queued message referencing a foreign organization's `ChatModelConfig` falls back to the chat organization's default model (or fails with `ErrNoDefaultChatModelConfig` without deleting the queued row).
3. **Delegated AI Gateway key attribution and BYOK handling**: `TestProcessChat_RoutingUsesDelegatedAPIKey` [E: coderd/x/chatd/chatd_test.go:10633-10698 · TestProcessChat_RoutingUsesDelegatedAPIKey], `TestProcessChat_RoutingPreservesAPIKeyAfterWorkspaceContext` [E: coderd/x/chatd/chatd_test.go:10700-10775 · TestProcessChat_RoutingPreservesAPIKeyAfterWorkspaceContext], and `TestActiveServer_RoutingPreservesAPIKeyAfterCompaction` [E: coderd/x/chatd/chatd_test.go:4646-4767 · TestActiveServer_RoutingPreservesAPIKeyAfterCompaction] verify synthetic gateway API key lookup via `GatewayTokenName(user.ID)` and `aibridge.HeaderCoderToken == "delegated"`. `TestProcessChat_UserProviderKey_MissingKeyError` verifies missing BYOK keys fail before any outbound LLM request [E: coderd/x/chatd/chatd_test.go:10777-10827 · TestProcessChat_UserProviderKey_MissingKeyError].
4. **Error sanitization boundary**: `TestActiveServer_GenerationErrorLogged` verifies unsanitized provider error strings are logged at warn level for admins while omitted from the persisted user-facing `chats.last_error` payload [E: coderd/x/chatd/chatd_test.go:8798-8856 · TestActiveServer_GenerationErrorLogged].
5. **No raw secrets found**: Test fixtures use synthetic placeholder values (e.g., `"sk-user-aibridge"` and `"Bearer sk-should-be-redacted"` in `bench_internal_test.go:298`).

### State-Machine & `ARCHITECTURE.md` Drift

1. **Legacy direct DB mutations in tests conflict with state-machine invariants**: `ARCHITECTURE.md` specifies that all execution-state and `chat_messages` writes must go through `chatstate` transitions so `snapshot_version` and `history_version` stay synchronized [E: coderd/x/chatd/ARCHITECTURE.md:394-401 · Message revisions and history version]. Multiple tests in `chatd_test.go` still mutate state directly via legacy queries (`db.UpdateChatStatus`, `db.UpdateChatHeartbeats`, `db.ArchiveChatByID`, `db.InsertChatMessages`, and raw `UPDATE` SQL) [E: coderd/x/chatd/chatd_test.go:365-391 · TestUpdateChatHeartbeatsRequiresOwnership], [E: coderd/x/chatd/chatd_test.go:413-419 · TestSendMessageQueueBehaviorQueuesWhenBusy], [E: coderd/x/chatd/chatd_test.go:497-552 · TestMessageFileLinking], [E: coderd/x/chatd/chatd_test.go:1845-1872 · TestUpdateChatStatusPersistsLastError], [E: coderd/x/chatd/chatd_test.go:4724-4731 · TestActiveServer_RoutingPreservesAPIKeyAfterCompaction], [E: coderd/x/chatd/chatd_test.go:14218-14236 · TestProviderSwitchSanitizesAndRestoresPEToolHistory].
2. **Legacy `UpdateChatHeartbeats` vs `chat_heartbeats` table**: `TestUpdateChatHeartbeatsRequiresOwnership` exercises the legacy `db.UpdateChatHeartbeats` query against `chats.worker_id`/`heartbeat_at` [E: coderd/x/chatd/chatd_test.go:346-392 · TestUpdateChatHeartbeatsRequiresOwnership], whereas newer runner ownership tests (`TestNewReplicaRecoversStaleChatFromDeadReplica` and `TestHeartbeatNoWorkspaceNoBump`) use `chat_heartbeats` keyed by `(chat_id, runner_id)` matching `ARCHITECTURE.md` [E: coderd/x/chatd/chatd_test.go:1753-1755 · TestNewReplicaRecoversStaleChatFromDeadReplica], [E: coderd/x/chatd/chatd_test.go:4499-4506 · TestHeartbeatNoWorkspaceNoBump], [E: coderd/x/chatd/ARCHITECTURE.md:147-147 · Acquire].
3. **Stale pre-refactor comments and dead helper parameter**:
   - `TestSubscribeSnapshotIncludesStatusEvent` comments `"Passive server: status is always Pending."` despite `pending` having been replaced by unowned `running` (`R0`) [E: coderd/x/chatd/chatd_test.go:1904-1904 · TestSubscribeSnapshotIncludesStatusEvent], [E: coderd/x/chatd/ARCHITECTURE.md:84-84 · Execution states].
   - `TestInterruptChatPersistsPartialResponse` comments that status `"transitions to 'waiting' before the persist completes"`, contradicting atomic `FinishInterruption(optionalPartialStep)` in `ARCHITECTURE.md` [E: coderd/x/chatd/chatd_test.go:10495-10497 · TestInterruptChatPersistsPartialResponse], [E: coderd/x/chatd/ARCHITECTURE.md:151-151 · FinishInterruption].
   - `userMessageForTest` still accepts an unused `apiKeyID string` argument left over from before `chat_messages.api_key_id` was dropped [E: coderd/x/chatd/chatd_test.go:7174-7192 · userMessageForTest], [E: coderd/x/chatd/ARCHITECTURE.md:16-16 · Gateway attribution keys].

### Test Gaps

1. **Unconditionally skipped E2E tool-cancellation test**: `TestEditMessageCancelsToolCallsOnAgent` is skipped due to `PLAT-717` (agent netstack `TIME_WAIT` source port reuse), leaving end-to-end cancellation of running agent processes on message edit (and the `DynamicToolNamedExecute` collision case) unverified in CI [E: coderd/x/chatd/chatd_test.go:13048-13050 · TestEditMessageCancelsToolCallsOnAgent].
2. **State-machine features absent from `chatd_test.go`**: Queue-head editing / `paused` states (`P`, `R1P`, `I1P`, `E1P`, `A1P`), `SetProject` family transitions, and `ReconcileInvalidState` recovery documented in `ARCHITECTURE.md` have no integration tests in `chatd_test.go` [E: coderd/x/chatd/ARCHITECTURE.md:75-97 · Execution states], [E: coderd/x/chatd/ARCHITECTURE.md:134-134 · SetProject], [E: coderd/x/chatd/ARCHITECTURE.md:381-392 · ReconcileInvalidState].
3. **Unused subscription assertions in routing test**: `TestProcessChat_RoutingUsesDelegatedAPIKey` subscribes to `creator.Subscribe` and discards `events` (`_ = events`), providing no coverage of stream delivery during delegated AI Gateway runs [E: coderd/x/chatd/chatd_test.go:10663-10673 · TestProcessChat_RoutingUsesDelegatedAPIKey].

---

## Part 4 of 13 (39 FULL files, 15982 lines)

## Summary & Key Findings

This shard covers 39 files (15,982 lines total, all read in full) spanning four `coderd/x/chatd` subpackages plus one root internal test file:

- `coderd/x/chatd/chatdebug` (19 files, 8,987 lines): debug run/step persistence (`Service`), language-model wrapper (`debugModel`, `WrapModel`), step reuse and attempt sink (`beginStep`, `stepHandle`, `attemptSink`), HTTP recording transport (`RecordingTransport`, `recordingBody`), secret redaction (`RedactHeaders`, `RedactJSONSecrets`, `RedactNDJSONSecrets`), and run summary aggregation (`AggregateRunSummary`).
- `coderd/x/chatd/chaterror` (12 files, 3,256 lines): provider/transport error classification (`Classify`, `ClassifiedError`, `WithClassification`), structured provider response parsing (`extractProviderErrorDetails`, `providerErrorResponseMessage`, `retryAfterFromHeaders`), diagnostic formatting (`FormatDiagnosticDetail`), user-facing terminal/retry copy (`terminalMessage`, `retryMessage`, `ContentFilterMessage`), and SDK payload builders (`TerminalErrorPayload`, `StreamRetryPayload`).
- `coderd/x/chatd/chatfile_internal_test.go` (1 file, 313 lines): unit tests for `Server.chatFileResolver` provider inline-image size cap enforcement.
- `coderd/x/chatd/chathooks` (5 files, 1,130 lines): lifecycle hook dispatch (`Trigger.Trigger`), pre/post tool-use admission and result hooks (`PreflightPendingToolCalls`, `PostToolUseResults`, `ApplyAdmittedToolCalls`, `PendingToolCalls`), transcript effect conversion (`EventMessages`, `ComposeUserPromptContent`, `RestoreToolCallOrder`), and hook error normalization (`UserPromptDeniedError`, `GenerationDispatchError`, `DispatchFailureFromResults`).
- `coderd/x/chatd/chatloop` (2 files, 2,296 lines): single-step assistant streaming (`GenerateAssistant`, `processStepStream`, `guardedStream`, `streamSilenceGuard`), local tool batch execution (`ExecuteLocalTools`, `toolBatch`), exclusive/serial/halting tool policies, prompt preparation and Anthropic/OpenAI-compat prompt caching (`prepareMessagesForRequest`, `addAnthropicPromptCaching`, `addOpenAICompatPromptCaching`), and provider metadata context-limit extraction (`extractContextLimit`).

### Security, Secret Redaction, and Tenant Isolation Findings

1. **Unredacted URL credentials in `chatdebug` step errors and stream summaries (SEC / Secret Leakage):** `RecordingTransport` sanitizes URLs containing userinfo or sensitive query parameters in transport errors via `sanitizeErrorString` [E: coderd/x/chatd/chatdebug/transport.go:L90-L92 · RecordingTransport.RoundTrip] [E: coderd/x/chatd/chatdebug/transport.go:L127-L135 · sanitizeErrorString], but `debugModel`'s `normalizeError` persists raw `err.Error()` into `normalizedErrorPayload.Message` [E: coderd/x/chatd/chatdebug/model.go:L1165-L1185 · normalizeError], and `streamOutcome.observeError` persists raw `err.Error()` into `streamSummary.LastError` [E: coderd/x/chatd/chatdebug/model.go:L407-L417 · streamOutcome.observeError]. Transport errors carrying URL credentials therefore leak into `chat_debug_steps.error` and `chat_debug_steps.metadata`.
2. **Non-JSON response bodies (`text/html`, `text/plain`, `text/event-stream`) bypass redaction in `RecordingTransport` (SEC):** `recordingBody.buildAttemptLocked` preserves any response body whose `Content-Type` is non-empty and neither JSON nor NDJSON completely unredacted [E: coderd/x/chatd/chatdebug/transport.go:L507-L517 · recordingBody.buildAttemptLocked]. This contradicts the fail-closed rationale documented in `RedactJSONSecrets` [E: coderd/x/chatd/chatdebug/redaction.go:L129-L146 · RedactJSONSecrets], which specifically cites HTML error pages as a credential leak vector; HTML error pages declaring `Content-Type: text/html` and SSE streams carrying JSON keys such as `"token"` are persisted verbatim [E: coderd/x/chatd/chatdebug/transport_internal_test.go:L1046-L1085 · TestRecordingTransport_RecordedBodyByContentType].
3. **Normalized request/response payloads in `chatdebug.Service` are not redacted:** `Service.nullJSON` marshals `NormalizedRequest`, `NormalizedResponse`, `Error`, `Metadata`, and `Summary` directly to JSON without passing through `RedactJSONSecrets` [E: coderd/x/chatd/chatdebug/service.go:L613-L639 · Service.nullJSON], so secrets present in tool call arguments or tool results are stored unredacted in `chat_debug_steps`.
4. **User-facing `chaterror.Detail` only redacts URLs inside typed `*url.Error`:** `redactTypedTransportURL` skips redaction whenever an error message embeds a URL without wrapping a `*url.Error` [E: coderd/x/chatd/chaterror/diagnostic.go:L34-L44 · redactTypedTransportURL]. Plain or bridge-flattened transport errors embedding URLs with userinfo or query tokens can leak into `ClassifiedError.Detail` (and thus `codersdk.ChatError.Detail`) for non-auth error kinds [E: coderd/x/chatd/chaterror/classify.go:L284-L295 · Classify].
5. **Daemon RBAC scope in `chatdebug.Service`:** All `chatdebug.Service` DB operations run under `dbauthz.AsChatd` [E: coderd/x/chatd/chatdebug/service.go:L121-L125 · chatdContext], with `CreateStep` verifying `(run_id, chat_id)` match via the `locked_run` CTE and `classifyMissingRun` rejecting cross-chat mismatches as `errRunNotFound` [E: coderd/x/chatd/chatdebug/service.go:L396-L422 · Service.classifyMissingRun]. `IsEnabled` gates on both deployment admin opt-in (`GetChatDebugLoggingAllowUsers`) and per-owner opt-in (`GetUserChatDebugLoggingEnabled`), unless overridden by `WithAlwaysEnable` [E: coderd/x/chatd/chatdebug/service.go:L128-L180 · Service.IsEnabled].

### Bugs, Concurrency, and State-Machine / Architecture Findings

6. **`recordingBody.Close` closes `r.inner` before calling `drainToEOF` (Bug masked by mock readers):** `recordingBody.Close` invokes `r.inner.Close()` first [E: coderd/x/chatd/chatdebug/transport.go:L302-L305 · recordingBody.Close] and then calls `r.drainToEOF()` [E: coderd/x/chatd/chatdebug/transport.go:L334-L337 · recordingBody.Close], which reads from `r.inner` [E: coderd/x/chatd/chatdebug/transport.go:L428-L452 · recordingBody.drainToEOF]. On a real `net/http` `http.Response.Body`, reading after `Close` returns `http.ErrBodyReadAfterClose` immediately, preventing detection of trailing JSON documents on chunked responses. The corresponding unit tests pass only because `scriptedReadCloser.Close` and `trackingReadCloser.Close` do not stop subsequent `Read` calls [E: coderd/x/chatd/chatdebug/transport_internal_test.go:L56-L58 · scriptedReadCloser.Close] [E: coderd/x/chatd/chatdebug/transport_internal_test.go:L1298-L1307 · trackingReadCloser.Close].
7. **`resolveOutputLimitToolCalls` leaves truncated tool calls in `AssistantOutcome.ToolCalls` (Potential duplicate tool-result bug):** On `FinishReasonLength`, `resolveOutputLimitToolCalls` appends synthetic error `ToolResultContent` entries to `result.content` for local tool calls with invalid JSON [E: coderd/x/chatd/chatloop/chatloop.go:L484-L493 · resolveOutputLimitToolCalls], but `GenerateAssistant` returns the unmodified `result.toolCalls` slice in `AssistantOutcome.ToolCalls` [E: coderd/x/chatd/chatloop/chatloop.go:L445-L449 · GenerateAssistant]. Any caller that passes `outcome.ToolCalls` directly to `ExecuteLocalTools` without filtering out already-resolved IDs will emit duplicate tool results for those calls.
8. **`ExecuteLocalTools` publishes SSE tool results before checking `ctx.Err()` and discarding the step:** After `toolBatch.run` returns, `ExecuteLocalTools` publishes every tool result and attachment to connected clients via `publishMessagePart` [E: coderd/x/chatd/chatloop/chatloop.go:L645-L661 · ExecuteLocalTools], and only afterwards checks `if ctx.Err() != nil` to discard `PersistedStep` and return `ctx.Err()` [E: coderd/x/chatd/chatloop/chatloop.go:L662-L664 · ExecuteLocalTools]. On a cancel right as a batch completes, live stream clients observe tool results that are never returned for commit.
9. **`processStepStream` drops deltas without start/end markers and ignores nil `StreamPartTypeError.Error`:** If a provider emits `TextDelta` or `ReasoningDelta` without a prior `TextStart`/`ReasoningStart` for `part.ID`, or closes the stream without `TextEnd`/`ReasoningEnd`, deltas are published live to SSE clients but never appended to `result.content` [E: coderd/x/chatd/chatloop/chatloop.go:L996-L1052 · processStepStream]. If a provider emits `StreamPartTypeError` with `part.Error == nil`, `processStepStream` returns `(result, nil)` and treats the stream as successful [E: coderd/x/chatd/chatloop/chatloop.go:L1159-L1160 · processStepStream], unlike `chatdebug`'s `streamOutcome.observeError` which synthesizes a non-nil error [E: coderd/x/chatd/chatdebug/model.go:L407-L417 · streamOutcome.observeError]. Additionally, `guardedStream` does not guard against a nil `fantasy.StreamResponse` returned by `openStream` with a nil error, which panics on iteration [E: coderd/x/chatd/chatloop/chatloop.go:L923-L934 · guardedStream].
10. **Run vs. step status classification drift on `context.DeadlineExceeded` in `chatdebug`:** `chatdebug.ClassifyError` maps `context.DeadlineExceeded` to `StatusError` [E: coderd/x/chatd/chatdebug/service.go:L568-L577 · ClassifyError], whereas `stepStatusForError` maps it to `StatusInterrupted` [E: coderd/x/chatd/chatdebug/model.go:L1158-L1163 · stepStatusForError]. Because `summarizeRunSteps` ignores errors on `StatusInterrupted` steps [E: coderd/x/chatd/chatdebug/summary.go:L114-L117 · Service.summarizeRunSteps], a deadline-exceeded run is recorded with `run.Status = "error"` while `summary.has_error` stays unset and its step status is `"interrupted"`.
11. **`chaterror.Classify` misses body-only rate-limit and generic-retryable signals; `retryAfterFromHeaders` lacks bounds and determinism:** `Classify` checks `combinedText` (wrapper + body) for most categories but only checks `lower` (wrapper only) for `rateLimitMatch` and `genericRetryableMatch` [E: coderd/x/chatd/chaterror/classify.go:L196-L217 · Classify], missing plain-text rate-limit bodies from AIBridge/Bedrock. In `retryAfterFromHeaders`, `strconv.ParseFloat` accepts `Inf` and huge finite floats (overflowing `int64` or producing multi-century retry delays), and `map[string]string` iteration order is non-deterministic when differently-cased duplicate header keys exist [E: coderd/x/chatd/chaterror/provider_error.go:L153-L188 · retryAfterFromHeaders].
12. **`chathooks` preflight raw JSON assumption, post-tool-use non-short-circuiting, and value-only type assertions:** `PreflightPendingToolCalls` forwards `json.RawMessage(toolCall.Input)` without checking `json.Valid`, so malformed model JSON fails hook request marshaling [E: coderd/x/chatd/chathooks/tooluse.go:L58-L64 · Trigger.PreflightPendingToolCalls]. `PostToolUseResults` continues dispatching remaining hooks even after `ctx` cancellation or consumer timeout [E: coderd/x/chatd/chathooks/tooluse.go:L125-L152 · Trigger.PostToolUseResults]. `ApplyAdmittedToolCalls`, `PendingToolCalls`, and `RestoreToolCallOrder` match value types only (`fantasy.ToolCallContent` / `fantasy.ToolResultContent`) rather than pointer forms handled by `asToolResultContent` [E: coderd/x/chatd/chathooks/tooluse.go:L163-L184 · ApplyAdmittedToolCalls] [E: coderd/x/chatd/chathooks/effects.go:L106 · RestoreToolCallOrder] [E: coderd/x/chatd/chathooks/errors.go:L117-L125 · asToolResultContent].
13. **Mutex held across DB I/O in `chatdebug`:** `stepHandle.finish` holds `h.mu` across `h.svc.UpdateStep` (up to `stepFinalizeTimeout` = 5s) [E: coderd/x/chatd/chatdebug/recorder.go:L210-L266 · stepHandle.finish], and `beginStep` holds `holder.mu` across `svc.CreateStep` under `ReuseStep` [E: coderd/x/chatd/chatdebug/recorder.go:L149-L190 · beginStep].
14. **Architecture alignment (`coderd/x/chatd/ARCHITECTURE.md`):** `chatloop`'s `stream`, `time_to_first_token`, and `tool_call` stage spans and metrics match `ARCHITECTURE.md` [E: coderd/x/chatd/chatloop/chatloop.go:L369-L398 · GenerateAssistant] [E: coderd/x/chatd/chatloop/chatloop.go:L893-L945 · guardedStream] [E: coderd/x/chatd/chatloop/chatloop.go:L1254-L1284 · toolBatch.run] [E: coderd/x/chatd/ARCHITECTURE.md:L1054-L1057]. `addAnthropicPromptCaching` clears `messages[i].ProviderOptions = nil` across every message in the cloned prompt slice [E: coderd/x/chatd/chatloop/chatloop.go:L1752-L1755 · addAnthropicPromptCaching], which would wipe any non-cache message-level provider options if introduced upstream. No state-machine transition drift was observed in this shard since `chatstate` transitions live outside these files.

### Test Gaps

- `coderd/x/chatd/chatdebug/model_normalization_internal_test.go:L442-L450` (`TestNormalizeToolResultOutput/DefaultJSON`): intended to exercise the `default` JSON-marshal fallback, but passes `fantasy.ToolResultOutputContentText` which hits the explicit text case instead, leaving the `default` branch uncovered.
- `coderd/x/chatd/chatdebug/transport_internal_test.go`: tests for unknown-length JSON trailing document detection and `maxDrainBytes` use mock readers that continue returning data after `Close()`, masking the real `net/http` drain-after-close bug in `recordingBody.Close`.
- `coderd/x/chatd/chathooks/hooks_internal_test.go`: does not directly unit-test `PreflightPendingToolCalls`, `PostToolUseResults`, `ApplyAdmittedToolCalls`, `PendingToolCalls`, `DynamicPostToolUseMessage`, `DispatchFailureFromResults`, `GenerationDispatchError`, or `UserPromptDenial`.
- `coderd/x/chatd/chatloop/chatloop_internal_test.go`: covers 5 `processStepStream` scenarios only; shard-local internal tests do not cover `resolveOutputLimitToolCalls`, nil `part.Error`, missing start/end stream markers, `guardedStream` nil stream, `ExecuteLocalTools` cancellation race, or `addAnthropicPromptCaching` option-clearing behavior.

---

## Part 5 of 13 (40 FULL files, 15834 lines)

## Summary & Key Findings

This shard covers 40 files (15,834 lines total: 11 source files and 29 test files) across three subpackages of `coderd/x/chatd`: `chatloop` (compaction, Prometheus metrics, OpenTelemetry stage tracing, streaming publisher context, tool definition normalization, tool output truncation, and internal/unit test suites), `chatopenai` (OpenAI Responses vs Chat Completions transport selection, provider options mapping, reasoning mode validation, web search tool wiring, and OpenAI computer-use desktop action translation), and `chatprompt` (persisted message conversion to `fantasy.Message`, tool-call/result repair, NUL-safe JSONB persistence codec, file attachment resolution/inlining, and chat title derivation).

### Bugs, Edge Cases & Safety Issues

1. **Nil pointer dereference in `chatopenai.ProviderOptionsFromChatConfig`**: `ProviderOptionsFromChatConfig` immediately dereferences `options` (for example `options.Include` and `options.LogitBias`) without a nil guard, panicking if a caller passes `nil` [E: coderd/x/chatd/chatopenai/options.go:16-57 · ProviderOptionsFromChatConfig]. By contrast, `ResponsesLogProbsFromChatConfig` in the same file explicitly handles `options == nil` [E: coderd/x/chatd/chatopenai/options.go:144-149 · ResponsesLogProbsFromChatConfig].
2. **Unchecked typed-nil pointer dereferences in `chatprompt.sdkPartFromContent`**: All six pointer branches (`*fantasy.TextContent`, `*fantasy.ReasoningContent`, `*fantasy.ToolCallContent`, `*fantasy.SourceContent`, `*fantasy.FileContent`, `*fantasy.ToolResultContent`) dereference `value` without checking `value == nil` [E: coderd/x/chatd/chatprompt/chatprompt.go:400-493 · sdkPartFromContent], even though `safeAsToolCallPart` and `safeAsToolResultPart` in the same file guard against typed-nil pointers [E: coderd/x/chatd/chatprompt/chatprompt.go:45-67 · safeAsToolCallPart].
3. **Orphan tool-result fallback re-injects stripped provider-executed results**: In `injectMissingToolUses`, provider-executed results are stripped from `msg` at lines 743-748, but if the remaining local results contain an orphan whose tool name is missing from `toolNameByCallID`, `len(syntheticToolUse.Content) == 0` appends the unfiltered original `msg`, reintroducing the dropped provider-executed results and leaving the local orphan unpaired [E: coderd/x/chatd/chatprompt/chatprompt.go:743-800 · injectMissingToolUses].
4. **Prompt-injection / XML-attribute escape gaps in `chatprompt`**: `skillInvocationPartToText` escapes `SkillDir` with `html.EscapeString` and escapes `<invoked-skill>` tags inside `SkillBody`, but interpolates `alias` (`SkillSource + "/" + SkillName`) unescaped into `<invoked-skill name="...">` [E: coderd/x/chatd/chatprompt/chatprompt.go:1086-1101 · skillInvocationPartToText]. Similarly, `ChatMessagePartTypeContextFile` wraps `ContextFileContent` in `<workspace-context>...</workspace-context>` without escaping closing tags, and `fileReferencePartToText` wraps `part.Content` in triple-backtick fences without escaping embedded backticks [E: coderd/x/chatd/chatprompt/chatprompt.go:1029-1040 · fileReferencePartToText], [E: coderd/x/chatd/chatprompt/chatprompt.go:1370-1395 · partsToMessageParts].
5. **UTF-8 rune-splitting on raw byte truncation in synthetic paste and title helpers**: `formatSyntheticPasteText` slices `body[:min(len(body), syntheticPasteInlineBudget)]` and `TitlePasteText` slices `data[:min(len(data), TitlePasteBytePrefix)]` at raw byte boundaries without aligning to UTF-8 rune boundaries or sanitizing with `strings.ToValidUTF8`, which can emit malformed UTF-8 into prompts or titles when multi-byte characters cross the 128 KiB or 64 KiB boundary [E: coderd/x/chatd/chatprompt/chatprompt.go:972-987 · formatSyntheticPasteText], [E: coderd/x/chatd/chatprompt/title.go:28-30 · TitlePasteText]. Compare with `TruncateToolResultText`, which explicitly guards multi-byte boundaries with `strings.ToValidUTF8` [E: coderd/x/chatd/chatloop/tooltruncate.go:76-107 · TruncateToolResultText].
6. **Compaction thinning cannot shrink oversized media tool results**: `cutToolResult` only truncates `ToolResultOutputContentText` and `ToolResultOutputContentError` and skips `ToolResultOutputContentMedia`, while `trailingToolResultTokens` counts full base64 media bytes (`len(output.Data) + len(output.Text)`) against the summary output cap [E: coderd/x/chatd/chatloop/compaction.go:176-188 · GenerateCompaction], [E: coderd/x/chatd/chatloop/compaction.go:287-312 · trailingToolResultTokens], [E: coderd/x/chatd/chatloop/compaction.go:663-686 · cutToolResult]. If a conversation overflows context due to screenshots, `summaryRequest.thinner` elides zero bytes and fails immediately with the terminal `compactionContextTooLargeMessage`.
7. **Potential concurrent map mutation in `BuildToolDefinitions`**: `BuildToolDefinitions` passes `info.Parameters` directly into `inputSchema["properties"]` and calls `schema.Normalize(inputSchema)` in place [E: coderd/x/chatd/chatloop/tool_definitions.go:13-49 · BuildToolDefinitions]. If any `fantasy.AgentTool` returns a shared `Parameters` map across concurrent chats, concurrent calls to `schema.Normalize` can race on nested map reads/writes.
8. **Signed-integer overflow and key-separator ambiguity in `computeruse`**: `scrollPixelsToWheelClicks` negates `pixels` without guarding `math.MinInt64` and adds `99` without guarding `math.MaxInt64`, which can overflow to negative wheel clicks [E: coderd/x/chatd/chatopenai/computeruse/computeruse.go:311-320 · scrollPixelsToWheelClicks]. In `normalizeComputerUseKey`, punctuation/symbol characters such as `+` are accepted verbatim, producing ambiguous `+`-delimited combos in `NormalizeKeys` (such as `"ctrl++"`), while common navigation keys (`home`, `end`, `pageup`, `pagedown`, `insert`) are rejected [E: coderd/x/chatd/chatopenai/computeruse/computeruse.go:395-468 · NormalizeKeys].
9. **Persistence / codec edge cases in `chatprompt`**:
   - `decodeNulInJSON` only inspects raw UTF-8 sentinel bytes (`0xEE 0x80 0x80`) and misses `\uE000` JSON Unicode escapes, whereas `needsNulEncodingInJSON` checks both [E: coderd/x/chatd/chatprompt/chatprompt.go:1542-1590 · needsNulEncodingInJSON], [E: coderd/x/chatd/chatprompt/chatprompt.go:1615-1634 · decodeNulInJSON].
   - In `ConvertMessagesWithFiles`, `ChatMessageRoleSystem` hardcodes `pm.parts[0].Text` (silently dropping any additional parts and skipping empty-text filtering) [E: coderd/x/chatd/chatprompt/chatprompt.go:171-178 · ConvertMessagesWithFiles].
   - `toolResultPartToMessagePart` decodes the full base64 media payload on every prompt conversion just to validate it, and falls through to raw JSON text (potentially megabytes of base64) when `IsMedia` is true but `MimeType` is missing [E: coderd/x/chatd/chatprompt/chatprompt.go:1141-1187 · toolResultPartToMessagePart].
10. **Metrics and tracing edge cases in `chatloop`**:
    - `Metrics.RecordCompaction` suppresses any error matching `errors.Is(err, context.Canceled)` as a user interruption [E: coderd/x/chatd/chatloop/metrics.go:279-296 · Metrics.RecordCompaction]; if a provider stream reset wraps `context.Canceled` (see `compaction_internal_test.go:1083-1123`), it can be omitted from `compaction_total{result="error"}`.
    - `Metrics.RecordToolError` does not normalize an empty `toolLabel` to `"unknown"`, unlike `Metrics.RecordToolResultTruncated` [E: coderd/x/chatd/chatloop/metrics.go:314-332 · Metrics.RecordToolError].
    - `StageTracer.Record` lacks an early `if t == nil { return }` guard (unlike `startSpan`), performing noop tracer/span work when called on a nil receiver, and `StageSpan.EndTurn` does not check for a zero `end` timestamp (producing `negative_elapsed` instead of `missing_timestamp` or defaulting to `Now`) [E: coderd/x/chatd/chatloop/stage.go:319-380 · StageSpan.EndTurn].
    - `ProviderOptionsFromChatConfig` defaults OpenAI `Store` to `true` when unset on both transports, enabling upstream server-side request retention unless explicitly disabled, and applies case-folding/enum validation to `TextVerbosity` and `ServiceTier` only on `TransportResponses` while passing raw trimmed strings on `TransportChatCompletions` [E: coderd/x/chatd/chatopenai/options.go:20-57 · ProviderOptionsFromChatConfig].

### Architecture Drift Against `coderd/x/chatd/ARCHITECTURE.md`

1. **Compaction uses streaming, not non-streaming**: `ARCHITECTURE.md:1344` documents that compaction makes a "non-streaming LLM call to produce a summary", whereas `generateCompactionSummary` streams via `model.Stream` inside `guardedStream` with stream silence timeout protection [E: coderd/x/chatd/chatloop/compaction.go:478-567 · generateCompactionSummary].
2. **Streamed `chat_summarized` tool call omits `source` arguments**: `ARCHITECTURE.md:1352` states that manual compaction stamps `source: "manual"` into "the `chat_summarized` tool call arguments, tool result JSON, and streamed parts", but `GenerateCompaction` publishes the initial streamed tool call with `nil` args and only sets `Source` in the final `CompactionToolResult` [E: coderd/x/chatd/chatloop/compaction.go:190-195 · GenerateCompaction], [E: coderd/x/chatd/chatloop/compaction.go:227-242 · GenerateCompaction].
3. **OpenAI transport parity table omits `reasoning_mode`**: `transport_parity_test.go` tracks 24 fields of `ChatModelOpenAIProviderOptions` including `reasoning_mode` and explicitly asks to stay in sync with `ARCHITECTURE.md`, yet the table at `ARCHITECTURE.md:1249-1272` has only 23 rows and omits `reasoning_mode` (as well as `ValidateReasoningMode`) [E: coderd/x/chatd/chatopenai/transport_parity_test.go:15-47 · openAIOptionTransportSupport], [E: coderd/x/chatd/chatopenai/reasoning_mode.go:21-41 · ValidateReasoningMode].
4. **`UsesResponsesAPI` GPT-6 Astra doc drift and undocumented `IsGPT61Sol`**: `ARCHITECTURE.md:1233` claims `chatopenai.UsesResponsesAPI` has a special-case exception for GPT-6 Astra outside the SDK known-model list, whereas `UsesResponsesAPI` now delegates directly to `fantasyopenai.IsResponsesModel(modelID)` and `transport.go` also exposes `IsGPT61Sol` which is not mentioned in `ARCHITECTURE.md` [E: coderd/x/chatd/chatopenai/transport.go:59-74 · UsesResponsesAPI].
5. **TTFT keepalive exclusion undocumented in `ARCHITECTURE.md`**: `ARCHITECTURE.md:1055` states only warnings and finish parts do not close `time_to_first_token`, whereas `metrics.go` and `stage_internal_test.go` also exclude `keepalive` and `error` parts [E: coderd/x/chatd/chatloop/metrics.go:156-162 · NewMetricsWithOptions], [E: coderd/x/chatd/chatloop/stage_internal_test.go:278-310 · TestGuardedStreamTTFTStage].

### Test Gaps

- `coderd/x/chatd/chatopenai/computeruse` has no `main_test.go` goroutine-leak guard (`goleak.VerifyTestMain`), unlike `chatloop`, `chatopenai`, and `chatprompt`, and `computeruse_test.go` lacks unit tests for `Tool`, `move`, `keypress`, `type`, `wait`, `screenshot`, `nil` input, `<2`-point drags, unsupported action types, and `NormalizeKeys` / `isFunctionKey` edge cases [E: coderd/x/chatd/chatopenai/computeruse/computeruse_test.go:13-191 · TestDesktopActionsConvertsScrollPixelsToWheelClicks].
- `chatopenai/options_test.go` does not test `ProviderOptionsFromChatConfig` with `nil` options or `TransportInvalid` [E: coderd/x/chatd/chatopenai/options_test.go:13-121 · TestProviderOptionsFromChatConfigLegacy].
- `chatloop/metrics_test.go` does not verify `ToolResultTruncatedTotal` or `FindTools*` metrics registration in `TestNewMetrics_RegistersAllMetrics` [E: coderd/x/chatd/chatloop/metrics_test.go:20-66 · TestNewMetrics_RegistersAllMetrics].
- `chatprompt/chatprompt_test.go` does not test multi-byte UTF-8 boundary truncation in `TestConvertMessagesWithFiles_PasteTextTruncatesAtBudget` (uses ASCII `"x"` bytes) [E: coderd/x/chatd/chatprompt/chatprompt_test.go:2043-2069 · TestConvertMessagesWithFiles_PasteTextTruncatesAtBudget], nor typed-nil `fantasy.Content` pointers in `PartFromContent`.

---

## Part 6 of 13 (59 FULL files, 14629 lines)

- **Module:** `coderd-x` (Shard 6 of 13)
- **Pinned HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Coverage:** 59 files, 14,629 lines (14,629 lines read; 100% FULL)
- **Packages covered:** `coderd/x/chatd/chatprompt` (tests), `coderd/x/chatd/chatprovider`, `coderd/x/chatd/chatretry`, `coderd/x/chatd/chatsanitize`, `coderd/x/chatd/chatstate` (core framework, state, matrix, synthetics, family, files, MCP, notify, and tests)

## Summary & Key Findings

### Bugs & Correctness Issues

1. **Invalid JSON generation in synthetic tool cancellations via Go `%q` formatting**: `synthesizePendingToolCancellations` encodes the cancellation `reason` string into `json.RawMessage` using `fmt.Sprintf("%q", reason)` instead of `json.Marshal(reason)` [E: coderd/x/chatd/chatstate/synthetics.go:31-58 · synthesizePendingToolCancellations]. Go `%q` emits non-JSON escape sequences such as `\a`, `\v`, `\xXX`, or `\UXXXXXXXX` for control characters or certain runes, which causes `chatprompt.MarshalParts` to fail and can block `Interrupt`, `SendMessage`, `EditMessage`, `FinishTurn`, or `PromoteQueuedMessage` whenever a reason contains such characters.
2. **Non-deterministic validation error reporting in `ValidateToolResults`**: `ValidateToolResults` iterates Go maps `pending` and `submitted` directly when reporting the first missing or unexpected `ToolCallID` [E: coderd/x/chatd/chatstate/toolresults.go:7-29 · ValidateToolResults], making the returned `ToolCallID` non-deterministic when multiple results are missing or unexpected, despite test comments noting that validation order is part of the caller contract [E: coderd/x/chatd/chatstate/toolresults_test.go:15-16 · TestValidateToolResults].
3. **Nil-pointer dereference risk on zero-value `chatprovider.Model`**: `Model.Provider()` and `Model.ModelID()` dereference `m.lm` without checking `m.Valid()` [E: coderd/x/chatd/chatprovider/model.go:37-44 · Model.Provider], and `Model.AcceptsFilePartMediaType` calls `m.Provider()` directly without guarding `!m.Valid()` [E: coderd/x/chatd/chatprovider/chatprovider.go:140-168 · Model.AcceptsFilePartMediaType]. Calling `AcceptsFilePartMediaType` on an invalid zero `Model{}` panics, unlike `ProviderOptionsForCall` and `applyReasoningEffort` which guard `!model.Valid()` [E: coderd/x/chatd/chatprovider/reasoningeffort.go:90-97 · applyReasoningEffort].
4. **Inconsistent nil-typed-pointer guards in `chatsanitize`**: While tool call and tool result helpers explicitly check for typed-nil pointers before calling `fantasy.AsMessagePart` [E: coderd/x/chatd/chatsanitize/anthropic.go:1148-1170 · safeMessageToolCallPart], `contentHasAnthropicSignedReasoning` and `messageHasAnthropicSignedReasoning` call `fantasy.AsContentType` and `fantasy.AsMessagePart` directly without typed-nil guards [E: coderd/x/chatd/chatsanitize/anthropic.go:453-467 · contentHasAnthropicSignedReasoning] [E: coderd/x/chatd/chatsanitize/anthropic.go:565-577 · messageHasAnthropicSignedReasoning].
5. **Multi-level subchat correlation mismatch in `CoderHeaders`**: `CoderHeaders` documents `HeaderCoderChatID` as identifying the top-level chat, but sets it from `chat.ParentChatID` rather than `chat.RootChatID` [E: coderd/x/chatd/chatprovider/chatprovider.go:578-611 · CoderHeaders], even though `database.Chat` tracks `RootChatID` separately for chat families [E: coderd/x/chatd/chatstate/family_test.go:40-41 · TestSetFamilyArchivedRejectsChildChat]. If nested subagents (depth > 1) are created, `X-Coder-Chat-Id` reports the immediate parent instead of the root chat.
6. **Provider support mismatch in `ModelFromConfig` and dead policy branch**: `NormalizeProvider` and `ResolveUserProviderKeys` support 8 providers including ambient credentials (`apiKey == ""`) for Bedrock and ambient-enabled providers [E: coderd/x/chatd/chatprovider/chatprovider.go:284-363 · ResolveUserProviderKeys] [E: coderd/x/chatd/chatprovider/chatprovider.go:415-436 · NormalizeProvider], yet `ModelFromConfig` unconditionally fails when `apiKey == ""` and only instantiates `anthropic`, `openai`, and `openai-compat` clients [E: coderd/x/chatd/chatprovider/chatprovider.go:675-774 · ModelFromConfig]. Additionally, the `AllowUserAPIKey && AllowCentralAPIKeyFallback && CentralAPIKeyEnabled` case in `ResolveUserProviderKeys` is redundant with the immediately following `AllowUserAPIKey` case [E: coderd/x/chatd/chatprovider/chatprovider.go:348-354 · ResolveUserProviderKeys].
7. **Unnecessary JSON re-marshal and full-body buffering in OpenAI-compat transport**: `openAICompatRequestPatchTransport.RoundTrip` reads and unmarshals the entire `/chat/completions` body into `map[string]any` for all OpenAI-compatible requests (including large base64 attachments) [E: coderd/x/chatd/chatprovider/openai_compat_patches.go:45-109 · openAICompatRequestPatchTransport.RoundTrip]. Moreover, `rewriteGoogleCompatThinkingConfig` returns `true` even when a pinned `thinking_config` already exists and `reasoning_effort` is absent, forcing a redundant re-marshal [E: coderd/x/chatd/chatprovider/google_compat_thinking.go:55-68 · rewriteGoogleCompatThinkingConfig].
8. **Exact string provider matching in `chatsanitize`**: `SanitizeAnthropicProviderToolHistory`, `SanitizeAnthropicProviderToolContent`, `AnthropicProviderToolPartsToRemove`, and `ApplyAnthropicProviderToolGuard` compare `provider != fantasyanthropic.Name` without normalization [E: coderd/x/chatd/chatsanitize/anthropic.go:217-251 · SanitizeAnthropicProviderToolHistory] [E: coderd/x/chatd/chatsanitize/anthropic.go:473-482 · ApplyAnthropicProviderToolGuard], unlike `chatprovider.NormalizeProvider`, so unnormalized casing or Bedrock-routed Anthropic calls would bypass sanitization if passed directly.

### Architecture & State-Machine Drift

1. **Unowned `I0`/`I1`/`I1P` interrupt handling diverges from `ARCHITECTURE.md` and `transitionMatrix`**: `ARCHITECTURE.md` specifies inline `FinishInterruption` on `Interrupt` only for unowned `running` chats, and its transition diagram plus `transitionMatrix` omit `TransitionInterrupt` from `I0`/`I1`/`I1P` and only list `{StateI1}`/`{StateI1P}` outputs for `SendMessage` from `I*` [E: coderd/x/chatd/ARCHITECTURE.md:140-140 · Transitions] [E: coderd/x/chatd/ARCHITECTURE.md:268-293 · Execution state transition diagram] [E: coderd/x/chatd/chatstate/transition.go:134-154 · transitionMatrix]. However, tests assert that `Tx.Interrupt` on unowned `I0`/`I1`/`I1P` succeeds and transitions to `W`/`R0`/`P`, and `Tx.SendMessage(BusyBehaviorInterrupt)` on unowned `I0`/`I1` promotes directly to `R0`/`R1` [E: coderd/x/chatd/chatstate/interrupt_unowned_test.go:180-364 · TestInterruptUnownedInterruptingChat] [E: coderd/x/chatd/chatstate/interrupt_unowned_test.go:404-424 · TestUnownedInterruptBehindEditedHead].
2. **Missing `TransitionAcquire` constant**: `Transition` defines `TransitionAbandon` for ownership abandonment, but has no corresponding `TransitionAcquire` constant even though `Tx.Acquire` is a first-class ownership transition [E: coderd/x/chatd/chatstate/transition.go:10-33 · Transition] [E: coderd/x/chatd/ARCHITECTURE.md:147-148 · Transitions used by the chat worker].
3. **Post-commit pubsub flush error semantics**: `ChatMachine.Update`, `SetFamilyArchived`, and `SetFamilyProject` return `buffer.Flush()` errors after `store.InTx` has already committed [E: coderd/x/chatd/chatstate/machine.go:202-206 · ChatMachine.Update] [E: coderd/x/chatd/chatstate/family.go:146-152 · SetFamilyArchived] [E: coderd/x/chatd/chatstate/family.go:239-245 · SetFamilyProject]. Callers treating any returned error as a rolled-back transaction may retry non-idempotent transitions (such as `SendMessage`) or misreport committed writes as failed.
4. **Asymmetric invalid-state enforcement in `SetFamilyProject` vs `SetFamilyArchived`**: `SetFamilyArchived` explicitly runs `loadState()` on every member to ensure `StateInvalid` never passes even when `current.Archived == input.Archived` [E: coderd/x/chatd/chatstate/family.go:114-129 · SetFamilyArchived], whereas `SetFamilyProject` short-circuits immediately when `root.ProjectID == input.ProjectID` without inspecting whether the root or any child is `StateInvalid` (intentionally matching `ARCHITECTURE.md:134` for busy/no-op moves) [E: coderd/x/chatd/chatstate/family.go:209-211 · SetFamilyProject] [E: coderd/x/chatd/chatstate/family_test.go:362-395 · TestSetFamilyProjectKeepsTheCurrentProject].

### Concurrency, Reliability & Security

1. **Unbounded `Retry-After` delay in `chatretry.Retry`**: `effectiveDelay` adopts `classified.RetryAfter` whenever it exceeds `Delay(attempt)` without applying any upper cap such as `MaxDelay` [E: coderd/x/chatd/chatretry/chatretry.go:44-50 · effectiveDelay] [E: coderd/x/chatd/chatretry/chatretry.go:132-144 · Retry]. If `chaterror.Classify` does not strictly bound `RetryAfter`, an upstream LLM or user-configured OpenAI-compatible proxy returning a large `Retry-After` header can tie up a worker goroutine and capacity slot until context cancellation.
2. **Duplicate inline MCP server slugs silently overwrite**: `ReplaceInlineMCPServers` upserts servers sequentially without rejecting duplicate slugs in the request slice and stores `Headers` as JSON with empty `HeadersKeyID` (relying on DB encryption wrappers outside this package when enabled) [E: coderd/x/chatd/chatstate/inlinemcpservers.go:18-49 · ReplaceInlineMCPServers].
3. **Implicit NULL sentinel coupling in `toInsertParams`**: `toInsertParams` collapses `sql.NullInt64{Valid: false}` to `0` and `uuid.NullUUID{Valid: false}` to `uuid.Nil`, relying on the SQL `InsertChatMessages` query to map sentinel zero values back to SQL `NULL` (making valid zero token/runtime counts indistinguishable from `NULL` if `NULLIF(..., 0)` is applied) [E: coderd/x/chatd/chatstate/messages.go:49-101 · toInsertParams].

### Test Gaps

1. **Untested `chatsanitize/openai.go`**: `HasOpenAIReasoningOptions` and `HasOpenAIReasoningState` have no unit tests in `chatsanitize` [E: coderd/x/chatd/chatsanitize/openai.go:10-22 · HasOpenAIReasoningOptions].
2. **Flaky `time.Sleep` in `chatstate/concurrency_test.go`**: `TestLockLocksChatRow` uses `time.Sleep(50 * time.Millisecond)` to assert lock blocking [E: coderd/x/chatd/chatstate/concurrency_test.go:141-147 · TestLockLocksChatRow], despite `family_test.go` demonstrating deterministic `pg_stat_activity` polling via `waitForLockWaiter` [E: coderd/x/chatd/chatstate/family_test.go:397-414 · waitForLockWaiter].
3. **Missing branch tests in `files_test.go` and `family_test.go`**: `files_test.go` does not cover `ErrChatFileCapExceeded` (`rejected > 0`) or empty `fileIDs` [E: coderd/x/chatd/chatstate/files.go:18-42 · LinkFiles] [E: coderd/x/chatd/chatstate/files_test.go:19-64 · TestLinkFilesUnavailable]; `family_test.go` does not cover `SetFamilyArchivedInput.Precondition` (lock ordering or abort rollback), `SetFamilyProject` rejecting child chats (`ErrChatNotRoot`) or rolling back on busy children, or `ErrChatNotFound` [E: coderd/x/chatd/chatstate/family.go:58-246 · SetFamilyArchived].
4. **Missing edge-case tests in `chatprovider`, `chatretry`, and `synthetics`**: No tests exercise `ModelFromConfig` unsupported-provider errors (`azure`, `google`, `openrouter`, `vercel`) or `OPENAI_COMPAT_API_KEY` missing-key errors [E: coderd/x/chatd/chatprovider/chatprovider.go:762-787 · missingProviderAPIKeyError], `chatretry.Retry` with huge `Retry-After` values [E: coderd/x/chatd/chatretry/chatretry_test.go:355-414 · TestRetry_UsesRetryAfterAsDelayFloor], or `synthesizePendingToolCancellations` with control-character reasons [E: coderd/x/chatd/chatstate/synthetics.go:43-48 · synthesizePendingToolCancellations].

---

## Part 7 of 13 (27 FULL files, 13989 lines)

## Summary & Key Findings

This shard covers 27 files (13,989 lines, all read in full) spanning three areas of `coderd/x/chatd`: the core execution-state transition implementations and exhaustive matrix/trigger test suites (`chatstate/transitions.go` and tests, plus `chatstate_bridge.go`), the provider/transport test doubles (`chattest/`), and the first set of chat agent tools (`chattool/askuserquestion.go`, `attachfile.go`, `attachment.go`, `chattool.go`, `computeruse.go`, `createworkspace.go`).

### Bugs & Correctness Issues

1. **Workspace deletion/stop build misclassified as active workspace in `create_workspace`:** In `CreateWorkspaceOptions.checkExistingWorkspace`, any `Pending` or `Running` latest build enters the wait branch regardless of `build.Transition` [E: coderd/x/chatd/chattool/createworkspace.go:389-436 · CreateWorkspaceOptions.checkExistingWorkspace]. If the chat's bound workspace is currently stopping (`WorkspaceTransitionStop`) or deleting (`WorkspaceTransitionDelete`), the tool binds the chat to that stop/delete build, waits for it to succeed, reports `status: "already_exists"` with `"workspace build completed"`, and probes agents on a stopped/deleted workspace. It also returns an error instead of allowing replacement when `db.GetWorkspaceByID` returns `sql.ErrNoRows` (hard-deleted workspace), only allowing creation when `ws.Deleted` is true [E: coderd/x/chatd/chattool/createworkspace.go:372-379 · CreateWorkspaceOptions.checkExistingWorkspace].
2. **Anthropic computer use drops `[0, 0]` coordinates:** `computerUseTool.runAnthropicComputerUse` checks `input.Coordinate != ([2]int64{})` and `input.StartCoordinate != ([2]int64{})` [E: coderd/x/chatd/chattool/computeruse.go:224-231 · computerUseTool.runAnthropicComputerUse]. Valid top-left desktop coordinates `(0, 0)` match the Go zero value and are silently omitted (`nil`) from the agent desktop action.
3. **Context cancellation swallowed in `computerUseTool` and `waitForAgentReady`, and stuck input state on OpenAI cleanup:**
   - `computerUseTool.wait` discards `ctx.Done()` without returning an error, so under `ComputerUseToolset20260801` a canceled `wait` returns a successful `"wait action performed"` text response, and OpenAI batched actions proceed into subsequent actions/screenshot [E: coderd/x/chatd/chattool/computeruse.go:214-219 · computerUseTool.runAnthropicComputerUse] [E: coderd/x/chatd/chattool/computeruse.go:315-336 · computerUseTool.runOpenAIComputerUse] [E: coderd/x/chatd/chattool/computeruse.go:384-395 · computerUseTool.wait].
   - On OpenAI drag/keypress action failure, `ReleaseMouseOnFailure` and `releaseOpenAIModifierKeys` send `left_mouse_up` and `key_up` using the original `ctx` [E: coderd/x/chatd/chattool/computeruse.go:321-355 · computerUseTool.releaseOpenAIModifierKeys]. If the failure was caused by `ctx` cancellation or timeout, cleanup fails immediately and leaves mouse/modifier keys held down. `releaseOpenAIModifierKeys` also passes `0, 0` scaled dimensions instead of `declaredWidth, declaredHeight` [E: coderd/x/chatd/chattool/computeruse.go:346 · computerUseTool.releaseOpenAIModifierKeys].
   - `waitForAgentReady` converts parent `ctx` cancellation during Phase 1 or Phase 2 into non-error map fields (`agent_status: "not_ready"` or `startup_scripts: "startup_scripts_unknown"`) instead of returning `ctx.Err()` [E: coderd/x/chatd/chattool/createworkspace.go:637-652 · waitForAgentReady] [E: coderd/x/chatd/chattool/createworkspace.go:686-695 · waitForAgentReady].
4. **Full-queue `SendMessage(BusyBehaviorQueue)` from `E1` falsely rejected:** `Tx.SendMessage` checks `sendMessageQueueCapacityError` before dispatching `StateE1` to `sendMessageE1` [E: coderd/x/chatd/chatstate/transitions.go:516-533 · Tx.SendMessage] [E: coderd/x/chatd/chatstate/transitions.go:577-588 · sendMessageQueueCapacityError]. Because `sendMessageInsertsDirectly(StateE1, BusyBehaviorQueue)` is false, a chat in `E1` at `MaxQueueSize` is rejected with `MessageQueueFullError` even though `sendMessageE1` promotes/deletes the head while appending the tail (net queue delta 0) [E: coderd/x/chatd/chatstate/transitions.go:614-632 · Tx.sendMessageE1].
5. **Inconsistent workspace creation behavior across existing vs. new paths:**
   - `CreateWorkspace` returns `workspace.FullName()` (`owner/name`) for newly created workspaces [E: coderd/x/chatd/chattool/createworkspace.go:276 · CreateWorkspace], while `checkExistingWorkspace` returns bare `ws.Name` [E: coderd/x/chatd/chattool/createworkspace.go:410 · CreateWorkspaceOptions.checkExistingWorkspace] [E: coderd/x/chatd/chattool/createworkspace.go:444 · CreateWorkspaceOptions.checkExistingWorkspace] [E: coderd/x/chatd/chattool/createworkspace.go:469 · CreateWorkspaceOptions.checkExistingWorkspace].
   - On `agentselect.FindChatAgent` error, new workspace creation reports `agent_status: "selection_error"` [E: coderd/x/chatd/chattool/createworkspace.go:292-298 · CreateWorkspace], whereas `checkExistingWorkspace` silently falls back to `agents[0]` [E: coderd/x/chatd/chattool/createworkspace.go:420-427 · CreateWorkspaceOptions.checkExistingWorkspace] [E: coderd/x/chatd/chattool/createworkspace.go:458-465 · CreateWorkspaceOptions.checkExistingWorkspace].
   - After an existing pending build finishes in `checkExistingWorkspace`, `options.OnChatUpdated` is not re-fired after `waitForAgentReady`, unlike newly created workspaces where re-firing is required to load `AGENTS.md` [E: coderd/x/chatd/chattool/createworkspace.go:319-327 · CreateWorkspace] [E: coderd/x/chatd/chattool/createworkspace.go:408-436 · CreateWorkspaceOptions.checkExistingWorkspace].
6. **Silent JSON marshal failure fallback in `chattool.go`:** `marshalToolResponse` swallows `json.Marshal` errors and returns a non-error `"{}"` response [E: coderd/x/chatd/chattool/chattool.go:45-51 · marshalToolResponse].

### Security, RBAC & Tenant Isolation

1. **Pre-`asOwner` DB reads/writes in `CreateWorkspace`:** `options.checkExistingWorkspace(ctx, db, chatID)` executes before `asOwner(ctx, db, ownerID)` replaces `ctx` [E: coderd/x/chatd/chattool/createworkspace.go:135-161 · CreateWorkspace]. Consequently, `checkExistingWorkspace` (including `GetWorkspaceByID`, `UpdateChatWorkspaceBinding`, and `buildFailureToolResponse` at line 138) runs under whatever ambient authz actor the caller passed (e.g., `dbauthz.AsChatd`) rather than the workspace owner's RBAC context, whereas template lookup and `buildFailureToolResponse` at line 261 run under `ownerCtx`.
2. **Organization boundary checks present and solid in model/template paths:**
   - `Tx.resolveQueuedMessageModelConfigID` uses `dbauthz.AsChatd(tx.ctx)` and verifies `config.OrganizationID == chat.OrganizationID` before reusing a queued model, falling back only to the chat's organization default or failing with `ErrNoDefaultChatModelConfig` [E: coderd/x/chatd/chatstate/transitions.go:350-380 · Tx.resolveQueuedMessageModelConfigID].
   - `CreateWorkspace` explicitly rejects templates from a different organization (`tmpl.OrganizationID != organizationID`), templates with `!tmpl.AgentsAllowed`, and templates whose active version has an external agent [E: coderd/x/chatd/chattool/createworkspace.go:166-190 · CreateWorkspace].
3. **Unbounded screenshot decoding in `computeruse.go`:** `captureScreenshot` and `captureSharedScreenshot` call `base64.StdEncoding.DecodeString(screenResp.ScreenshotData)` with no byte cap [E: coderd/x/chatd/chattool/computeruse.go:412 · computerUseTool.captureScreenshot] [E: coderd/x/chatd/chattool/computeruse.go:436 · computerUseTool.captureSharedScreenshot]. Moreover, `captureSharedScreenshot` decodes the base64 payload twice (once via `DecodeString` and again inside `storeScreenshotAttachment` via `base64.NewDecoder` + `io.LimitReader`) [E: coderd/x/chatd/chattool/computeruse.go:457-462 · computerUseTool.captureSharedScreenshot] [E: coderd/x/chatd/chattool/attachment.go:123-127 · storeScreenshotAttachment].

### Concurrency, Races & Resource Leaks

1. **Uninterruptible mutex wait across 22-minute build/startup window:** `CreateWorkspace` holds `options.WorkspaceMu.Lock()` for the entire duration of `checkExistingWorkspace`, `createWorkspaceWithNameRetry`, `waitForBuild` (up to 10m), and `waitForAgentReady` (up to 2m connect + 10m startup scripts) [E: coderd/x/chatd/chattool/createworkspace.go:128-131 · CreateWorkspace] [E: coderd/x/chatd/chattool/createworkspace.go:27-50 · buildTimeout]. Parallel calls block on `WorkspaceMu.Lock()` without honoring `ctx.Done()`.
2. **Test server streaming cancellation and header ordering bugs in `chattest/`:**
   - `anthropicServer.writeStreamingResponse` ranges over `chunks` without selecting on `r.Context().Done()` [E: coderd/x/chatd/chattest/anthropic.go:189 · anthropicServer.writeStreamingResponse], risking test-cleanup hangs if a client disconnects from a custom blocking chunk channel.
   - `writeStreamingResponse`, `writeChatCompletionsStreaming`, and `writeResponsesAPIStreaming` all call `w.WriteHeader(http.StatusOK)` before checking `w.(http.Flusher)`, making the fallback `http.Error(..., 500)` ineffective [E: coderd/x/chatd/chattest/anthropic.go:181-187 · anthropicServer.writeStreamingResponse] [E: coderd/x/chatd/chattest/openai.go:411-417 · writeChatCompletionsStreaming] [E: coderd/x/chatd/chattest/openai.go:549-555 · writeResponsesAPIStreaming].
   - `AnthropicStreamingResponse` and `OpenAIStreamingResponse` spawn an unnecessary goroutine just to write into a channel already buffered to `len(chunks)` [E: coderd/x/chatd/chattest/anthropic.go:255-264 · AnthropicStreamingResponse] [E: coderd/x/chatd/chattest/openai.go:1017-1026 · OpenAIStreamingResponse].

### Chatd State-Machine & Architecture Drift (`coderd/x/chatd/ARCHITECTURE.md`)

1. **`PromoteQueuedMessage` on unowned `R1`/`R1P`/`I1`/`I1P` does not finish unowned interruptions:** `Tx.Interrupt` and `Tx.sendMessageInterrupt` both finish interruptions inline via `finishUnownedInterruption` when `!chat.WorkerID.Valid`, avoiding requiring a worker capacity slot [E: coderd/x/chatd/chatstate/transitions.go:683-697 · Tx.sendMessageInterrupt] [E: coderd/x/chatd/chatstate/transitions.go:1323-1359 · Tx.Interrupt] [E: coderd/x/chatd/chatstate/transitions.go:1400-1422 · Tx.finishUnownedInterruption]. By contrast, `Tx.PromoteQueuedMessage` on `R1`/`R1P`/`I1`/`I1P` leaves an unowned chat parked in `I1` without finishing the interruption [E: coderd/x/chatd/chatstate/transitions.go:1265-1279 · Tx.PromoteQueuedMessage].
2. **No-op `Tx.SetProject` still bumps `snapshot_version` and publishes `chat:update`:** `ARCHITECTURE.md` states a move to the chat's current project applies no transition and succeeds even while running (`ARCHITECTURE.md:134, 602`), and `Tx.SetArchived` explicitly rejects same-value no-op calls to avoid advancing `snapshot_version` [E: coderd/x/chatd/chatstate/transitions.go:396-407 · Tx.SetArchived]. In `Tx.SetProject`, however, `requireFromAllowed` rejects running chats first and then `if input.ProjectID == chat.ProjectID { return SetProjectResult{Chat: chat}, nil }` returns `nil` inside `ChatMachine.Update`, allowing the wrapper transaction to commit the `snapshot_version` bump and publish a spurious `chat:update` [E: coderd/x/chatd/chatstate/transitions.go:436-452 · Tx.SetProject].
3. **No-op `Tx.EditQueuedMessage` (`Editing: false` on a non-editing row behind head in `StateP`):** `Tx.EditQueuedMessage` allows `Editing: &false` on a non-head row in `StateP`, executes `UpdateChatQueuedMessageEditing` and `leavePaused`, remains in `StateP`, and commits a `snapshot_version` bump for a no-op [E: coderd/x/chatd/chatstate/transitions.go:1066-1088 · Tx.EditQueuedMessage].
4. **`Tx.Interrupt` from `A*` vs. `Tx.CancelRequiresAction` on missing pending dynamic calls:** `CancelRequiresAction` rejects if `len(cancels) == 0` [E: coderd/x/chatd/chatstate/transitions.go:1894-1899 · Tx.CancelRequiresAction], whereas `Interrupt` from `A0`/`A1`/`A1P` silently moves to `running` even if `synthesizePendingToolCancellations` finds zero pending dynamic calls [E: coderd/x/chatd/chatstate/transitions.go:1360-1381 · Tx.Interrupt].

### Test Gaps

- `coderd/x/chatd/chattool/askuserquestion_internal_test.go` only tests `validateAskUserQuestionArgs` and never calls `askUserQuestionTool.Run`, `Info`, or `GetType`/`GetName` [E: coderd/x/chatd/chattool/askuserquestion_internal_test.go:9-129 · TestValidateAskUserQuestionArgs].
- `coderd/x/chatd/chatstate/transitions_test.go` tests wrong-direction `SetArchived` on `W`, `E0`, `E1`, `XW`, `XE0`, `XE1`, omitting `E1P` and `XE1P` [E: coderd/x/chatd/chatstate/transitions_test.go:356-367 · setArchivedWrongDirectionCases]. `CreateChatWithID` and `RootChatID` family-archive checks are not exercised in this shard's tests.
- `coderd/x/chatd/chattool/attachfile_test.go` does not test nil `GetWorkspaceConn`/`StoreFile`, `GetWorkspaceConn` errors, or `AttachmentsFromMetadata` validation error paths [E: coderd/x/chatd/chattool/attachfile_test.go:31-269 · TestAttachFile].
- `coderd/x/chatd/chattool/computeruse_test.go` does not cover `[0, 0]` coordinates, context cancellation during `wait`, or OpenAI drag/modifier cleanup under a canceled context [E: coderd/x/chatd/chattool/computeruse_test.go:327-454 · TestComputerUseTool_Run_LeftClick].
- `coderd/x/chatd/chattest/openai.go`: `OpenAITextChunks` assigns incrementing `Choice.Index = i`, causing `writeResponsesAPIStreaming` to open a distinct `message` output item per delta, and `completedOutput` omits streamed `message`/`function_call`/`reasoning` items from `response.completed.response.output` [E: coderd/x/chatd/chattest/openai.go:850-861 · writeResponsesAPIStreaming] [E: coderd/x/chatd/chattest/openai.go:1058-1083 · OpenAITextChunks].
- `coderd/x/chatd/chattest/mock_aibridge_transport.go`: `RecordedRequest.Request` shares the same `Body` reader consumed by `RoundTrip`, and `strings.TrimPrefix(req.URL.Path, "/v1")` lacks a path-segment boundary check [E: coderd/x/chatd/chattest/mock_aibridge_transport.go:101-124 · mockRoundTripper.RoundTrip].
- No unit test file for `createworkspace.go` is in this shard (expected in a subsequent shard).

---

## Part 8 of 13 (37 FULL files, 15559 lines)

Scope: `coderd/x/chatd/chattool/` (37 files, 15,559 lines, 100% FULL read coverage).
Pinned HEAD: `9839406ff7c97859434761d2a356d7b07183502d`.

## Summary & Key Findings

### Bugs & State-Machine Defects
1. **`StartWorkspace` misclassifies in-progress `stop`/`delete` builds as `start` builds and ignores `canceling` jobs** [E: coderd/x/chatd/chattool/startworkspace.go:93-157 · StartWorkspace]: When `job.JobStatus` is `Pending` or `Running`, `StartWorkspace` waits for the build and immediately invokes `waitForAgentAndRespond` (reporting `started: true` or failing while dialing an agent) without checking `build.Transition` or re-reading workspace/build state. If a `stop` or `delete` build was in progress, `StartWorkspace` will never start the workspace (or will try to connect to a deleted workspace). Additionally, `ProvisionerJobStatusCanceling` falls into `default` and calls `StartFn` immediately while the previous job is still canceling. Contrast with `StopWorkspace`, which handles `Pending`, `Running`, and `Canceling`, re-reads `ws` and `latestWorkspaceBuildAndJob`, and then decides whether a `stop` build is still needed [E: coderd/x/chatd/chattool/stopworkspace.go:95-143 · StopWorkspace].
2. **`StopWorkspace` stale `chat.BuildID` causes duplicate binding publish, missing `build_id`, and canceled-context load errors** [E: coderd/x/chatd/chattool/stopworkspace.go:99-143 · StopWorkspace]: After waiting on an in-progress `stop` build, `publishBuildBinding` at line 99 updates the DB without refreshing the local `chat` struct. Line 132 then compares `chat.BuildID.UUID != build.ID` against the stale row, triggering a redundant `publishBuildBinding` and `OnChatUpdated` callback, and line 141 returns `no_build: true` with no `build_id` even though an active build was waited on. Furthermore, if `waitForBuild` returns because `ctx` was canceled or timed out, lines 106 and 115 call `GetWorkspaceByID` and `latestWorkspaceBuildAndJob` with the already-canceled `ctx`, surfacing `WorkspaceUnavailableHint` instead of the build-wait cancellation error.
3. **`WorkspaceMCPTool.Run` dereferences `t.getConn` without a nil guard and decodes discarded binary payloads** [E: coderd/x/chatd/chattool/mcpworkspace.go:147-156 · WorkspaceMCPTool.Run]: Unlike all other workspace tools (`EditFiles`, `Execute`, `ProcessOutput`, `ProcessList`, `ProcessSignal`, `ReadFile`, `ProposePlan`), `WorkspaceMCPTool.Run` does not check `t.getConn == nil` and will panic on nil resolver. In `convertMCPToolResponse`, subsequent `image`/`audio` content blocks after the first are still base64-decoded (and emit `[binary decode error: ...]` text on failure) even though `binaryResult != nil` discards their decoded bytes [E: coderd/x/chatd/chattool/mcpworkspace.go:204-228 · convertMCPToolResponse]. Also `sanitizeModelToolName("")` returns `""`, which violates provider minimum-length regex constraints [E: coderd/x/chatd/chattool/mcpworkspace.go:108-114 · sanitizeModelToolName].
4. **`LoadSkillFile` truncates oversized files on raw byte boundary** [E: coderd/x/chatd/chattool/skill.go:290-294 · LoadSkillFile]: Slicing `raw[:maxSkillFileBytes]` can split a multi-byte UTF-8 rune mid-character and omits any truncation indicator, unlike `truncateSkillIndexDescription` [E: coderd/x/chatd/chattool/skill.go:112-125 · truncateSkillIndexDescription] or `execute.go` output truncation [E: coderd/x/chatd/chattool/execute_internal_test.go:50-61 · TestTruncateOutput].
5. **`ReadTemplate` does not reject deleted or deprecated templates** [E: coderd/x/chatd/chattool/readtemplate.go:114-124 · ReadTemplate]: `ListTemplates` explicitly filters `Deleted: false` and `Deprecated: false` [E: coderd/x/chatd/chattool/listtemplates.go:133-144 · ListTemplates], whereas `ReadTemplate` checks `OrganizationID` and `AgentsAllowed` on the row returned by `GetTemplateByID` but does not check `template.Deleted` or `template.Deprecated`.

### Security, RBAC & Tenant Isolation
1. **`ProposePlan` lacks `ensurePlanPathResolvesToItself` symlink verification during Plan Turns** [E: coderd/x/chatd/chattool/proposeplan.go:39-64 · ProposePlan]: `EditFiles` blocks symlinked plan files during `IsPlanTurn` via `ensurePlanPathResolvesToItself` [E: coderd/x/chatd/chattool/editfiles.go:55-59 · EditFiles], but `ProposePlan` omits that check before calling `conn.ReadFile` and persisting up to 32 KiB into `StoreFile`. If `.coder/plans/PLAN-<chatID>.md` is already a symlink to an arbitrary non-`.md` file inside the workspace, `propose_plan` will read and attach it during a plan turn. `EditFiles` itself retains a client-side TOCTOU window between `conn.ResolvePath` and `workspacetools.EditFiles` [E: coderd/x/chatd/chattool/planpathresolve.go:14-34 · ensurePlanPathResolvesToItself].
2. **Backslash path handling gap in `validateSkillFilePath` and `normalizeWorkspacePath`** [E: coderd/x/chatd/chattool/skill.go:316-338 · validateSkillFilePath]: `validateSkillFilePath` splits only on `"/"`, so Windows backslash traversal (`..\`) or hidden-meta forms (`.\SKILL.md`) are not rejected in `chatd` prior to `ReadFileInRoot` or `path.Clean` hidden-skill enforcement [E: coderd/x/chatd/chattool/skill.go:467 · ReadSkillFile]. Similarly, `normalizeWorkspacePath` uses host-OS `filepath.ToSlash`, which does not convert `\` to `/` when `chatd` runs on Linux or macOS [E: coderd/x/chatd/chattool/planpathresolve.go:36-42 · normalizeWorkspacePath].
3. **`ListTemplates` permits `uuid.Nil` organization ID to span all organizations** [E: coderd/x/chatd/chattool/listtemplates.go:133-145 · ListTemplates]: Passing `organizationID = uuid.Nil` skips org filtering (verified by `TestListTemplates_OrganizationFilter/NilOrgReturnsBoth` [E: coderd/x/chatd/chattool/listtemplates_test.go:79-99 · TestListTemplates_OrganizationFilter]), whereas `ReadTemplate` strictly requires `template.OrganizationID == organizationID` [E: coderd/x/chatd/chattool/readtemplate.go:119-121 · ReadTemplate]. Callers must always supply a non-nil chat organization ID.
4. **RBAC scoping and diagnostic redaction are otherwise well-enforced**: `ListTemplates`, `ReadTemplate`, `StartWorkspace`, `StopWorkspace`, and `workspaceQuotaDetails` execute owner-scoped DB queries through `asOwner` [E: coderd/x/chatd/chattool/listtemplates.go:437-443 · asOwner] [E: coderd/x/chatd/chattool/quotaerror.go:106-117 · workspaceQuotaDetails]. `writeProjectMemories` elevates to `dbauthz.AsSystemRestricted` strictly for the post-write memory cap count [E: coderd/x/chatd/chattool/memory.go:68 · writeProjectMemories]. `ReadTemplate` avoids leaking owner attributes (such as SSH keys quoted in Terraform diagnostics) in warn logs by recording only diagnostic error codes [E: coderd/x/chatd/chattool/readtemplate.go:305-314 · readTemplateParameters].

### Concurrency, Races & Resource Usage
1. **`projectMemoryStore.Delete` does not acquire the per-project advisory lock** [E: coderd/x/chatd/chattool/memory.go:58-63 · writeProjectMemories] [E: coderd/x/chatd/chattool/memory.go:244-251 · projectMemoryStore.Delete]: While `Insert` and `Consolidate` serialize via `AcquireLock("chat-project-memory:"+projectID)` inside a transaction, `Delete` executes outside that lock. This cannot violate `MaxMemories`, but concurrent `Delete` and `Consolidate` on the same name can race and cause `Consolidate` to roll back with `ErrMemoryNotFound`.
2. **`FindTools` serializes budget claims and mirrors step-derivation accounting** [E: coderd/x/chatd/chattool/findtools.go:110-219 · findToolsTool]: `SerialToolCalls() == true` plus `budgetMu` prevents concurrent budget overspending within a step, and `ObserveStepToolCalls`/`ObserveStepToolResults` synchronize direct-call reservations and error refunds. Note that entries with `SchemaTokens <= 0` remain activatable even when `searchBudget` is clamped to `findToolsSpentBudgetFloor` (`0.000001`) [E: coderd/x/chatd/chattool/findtools.go:258-268 · FindTools] [E: coderd/x/chatd/chattool/findtools.go:428 · SearchTools].
3. **`ListTemplates` N+1 version query is page-bounded** [E: coderd/x/chatd/chattool/listtemplates.go:192-203 · ListTemplates]: Up to `listTemplatesPageSize` (10) `GetTemplateVersionByID` calls run per page so README excerpts remain authorized under member RBAC rather than system scope.
4. **Workspace lifecycle mutex is optional** [E: coderd/x/chatd/chattool/startworkspace.go:60-63 · StartWorkspace] [E: coderd/x/chatd/chattool/stopworkspace.go:61-64 · StopWorkspace]: Serialization between `create_workspace`, `start_workspace`, and `stop_workspace` depends on callers passing a shared non-nil `WorkspaceMu`.

### Architecture Alignment & Code/Doc Drift
1. **Core state machine alignment (`coderd/x/chatd/ARCHITECTURE.md`)**: No drift from the core state machine invariants was observed in this shard. Tools do not mutate `chat_messages` or execution states directly; workspace bindings (`publishBuildBinding`), plan paths, project memories, and file attachments (`StoreFile`) stay in metadata or delegate through worker callbacks.
2. **Stale doc comments in `skill.go`** [E: coderd/x/chatd/chattool/skill.go:49-51 · SkillMeta] [E: coderd/x/chatd/chattool/skill.go:340-342 · DefaultSkillMetaFile]: Comments still claim `SkillMeta.Meta` is empty on a legacy per-turn discovery path that reads `SKILL.md` live from older agents, but `readWorkspaceSkillBody` unconditionally parses pinned `SkillMeta.Meta` with no live `ReadFile` fallback [E: coderd/x/chatd/chattool/skill.go:555-563 · readWorkspaceSkillBody].
3. **Query-tie recommendation threshold nuance** [E: coderd/x/chatd/chattool/listtemplates.go:344-349 · selectTemplateRecommendation]: On a query-score tie, `selectTemplateRecommendation` checks only `top.AffinityScore - ranked[1].AffinityScore >= minConfidentGap` (`ln(3)-ln(2)`), without requiring `top.AffinityScore >= minConfidentAffinityScore` (`ln(3)`), so 1 org developer vs 0 recommends rank 1 on a query tie even though 1 org developer is below the standalone floor.
4. **Potentially dead unexported helpers**: `editFilesResponse` [E: coderd/x/chatd/chattool/editfiles.go:105-110 · editFilesResponse] and `exitedResult` [E: coderd/x/chatd/chattool/execute.go:117-119 · exitedResult] are unused within their defining files (confirm across remaining `chattool` shards during merge).

### Test Gaps
1. **`DeleteMemory` tool untested** [E: coderd/x/chatd/chattool/memory.go:528-546 · DeleteMemory]: `memory_test.go` tests `ReadMemory`, `SaveMemory`, `ConsolidateMemory`, and `projectMemoryStore.Delete`, but never invokes the `DeleteMemory` `fantasy.AgentTool`.
2. **`ProcessList` and `ProcessSignal` tools untested in `execute_test.go`** [E: coderd/x/chatd/chattool/execute.go:165-223 · ProcessList]: Only `Execute` and `ProcessOutput` are covered in `execute_test.go` and `execute_internal_test.go`.
3. **`WorkspaceMCPTool` edge cases untested** [E: coderd/x/chatd/chattool/mcpworkspace.go:96-232 · WorkspaceMCPTool.ServerName]: `mcpworkspace_test.go` omits tests for `ServerName()`, `getConn` errors, invalid JSON input, invalid base64 payloads, and invalid UTF-8 sanitization.
4. **`StartWorkspace` in-progress non-start build untested** [E: coderd/x/chatd/chattool/startworkspace.go:93-157 · StartWorkspace]: `startworkspace_test.go` only tests an in-progress `start` build, leaving `stop`, `delete`, and `canceling` in-progress transitions uncovered.
5. **Tools without dedicated test files in this shard**: `readfile.go`, `external_agents.go`, and `stopworkspace.go` have no paired test files in Part 8 (`stopworkspace_test.go` and `readfile_test.go` may reside in Part 9).

---

## Part 9 of 13 (47 FULL files, 15754 lines)

## Summary & Key Findings

Shard `coderd-x__part09of13` covers 47 files (15,754 lines: 16 source files and 31 test files) spanning the `coderd/x/chatd` generation orchestration loop, workspace context hydration and prompt assembly, compaction sanitization, computer-use tool/model resolution, config caching, lazy agent dial validation, lifecycle hook helpers, inline and internal MCP server wiring, OpenAI encrypted-reasoning fallback, dynamic tool adapters, deployment limits, and remaining `chattool` / `chatutil` helpers.

### Bugs & Logic Defects

1. **Contradictory MCP tool-name prefixing in pinned workspace context (High)**: `mcpToolsFromServerBody` assumes workspace agents store tool names already prefixed with `<server>__` and strips that prefix (`strings.TrimPrefix`) [E: coderd/x/chatd/context_prompt.go:54-83 · mcpToolsFromServerBody], matching integration and reporting tests [E: coderd/x/chatd/context_integration_test.go:369-372 · TestChatContextLiveSyncFromAgentPush] [E: coderd/x/chatd/context_prompt_internal_test.go:602-609 · TestPinnedContextResources]. Immediately below, `workspaceMCPToolInfosFromResources` assumes tool names are unprefixed and unconditionally prepends `server + "__"` [E: coderd/x/chatd/context_prompt.go:85-124 · workspaceMCPToolInfosFromResources], tested with unprefixed names [E: coderd/x/chatd/context_prompt_internal_test.go:765-772 · TestWorkspaceMCPToolInfosFromResources]. If agents push `<server>__<tool>` names, execution-ready tool infos are double-prefixed as `<server>__<server>__<tool>`, breaking agent MCP proxy routing.
2. **Resource leak on `default:` branch of `runGenerationStep`**: Every action branch in `taskStarter.runGenerationStep` calls `cleanup()` (`prepared.Close`) before returning or after the switch, except the `default:` branch, which returns `s.finishGenerationError(...)` without invoking `cleanup()`, leaking prepared MCP client connections and workspace resources [E: coderd/x/chatd/generation.go:665-722 · taskStarter.runGenerationStep].
3. **Timeout classification bug and doc drift in `retryGenerationPhase`**: The doc comment states that task timeouts return a retryable task error so the runner starts a fresh attempt, yet both `retryGenerationPhase` and `waitGenerationPhaseBackoff` wrap any non-nil `ctx.Err()` (including `context.DeadlineExceeded`) with `errTaskExpectedExit` rather than `errTaskRetryable` [E: coderd/x/chatd/generation.go:878-925 · retryGenerationPhase]. `runGenerationStep` propagates `errTaskExpectedExit` directly [E: coderd/x/chatd/generation.go:659-662 · taskStarter.runGenerationStep], preventing runner-level retry on prepare/decide timeouts.
4. **Missing case normalization on input in `NormalizedEnumValue`**: Despite its doc comment promising matching "after case normalization", `NormalizedEnumValue` checks `value == strings.ToLower(candidate)` without lowercasing `value`, so uppercase or mixed-case inputs like `"Medium"` fail to match and return `nil` [E: coderd/x/chatd/chatutil/chatutil.go:18-28 · NormalizedEnumValue].
5. **Compaction error metric omissions and stale attempt logging**:
   - `taskStarter.generateCompaction` omits `s.server.metrics.RecordCompaction(..., false, err)` when `resolveModelCall` fails for a compaction override or when `pre_compact` hook dispatch fails, unlike all subsequent failure paths [E: coderd/x/chatd/generation.go:1272-1384 · taskStarter.generateCompaction].
   - `commitGenerationStep` and `finishGenerationError` log `input.GenerationAttempt` (the pre-step snapshot) instead of the active `attempt` or `fence.attempt` [E: coderd/x/chatd/generation.go:1511-1520 · taskStarter.commitGenerationStep] [E: coderd/x/chatd/generation.go:1813-1822 · taskStarter.finishGenerationError].
   - `executeLocalTools` increments `FindToolsCallsTotal` prior to `beginGenerationAttempt` and `chatloop.ExecuteLocalTools`, double-counting `find_tools` invocations on retryable failures [E: coderd/x/chatd/generation.go:1130-1140 · taskStarter.executeLocalTools].
6. **Negative limit bypass in `Limits.withDefaults`**: `Limits.withDefaults` uses `cmp.Or`, which replaces `0` with defaults but preserves negative values (for example, negative `MaxStepsPerTurn` causes a terminal error in `decideGenerationAction`, and negative `MaxGenerationRetries` disables retries) [E: coderd/x/chatd/limits.go:43-52 · Limits.withDefaults] [E: coderd/x/chatd/generation.go:198-200 · decideGenerationAction].

### Security, RBAC & Tenant Isolation

- **Plan-mode symlink TOCTOU window**: During plan turns, `chattool.WriteFile` verifies the chat plan path resolves to itself via `ensurePlanPathResolvesToItself` (RPC `ResolvePath`) before issuing a separate `conn.WriteFile` RPC [E: coderd/x/chatd/chattool/writefile.go:35-58 · WriteFile]. A concurrent workspace process could swap the path to a symlink between RPCs unless the agent enforces `O_NOFOLLOW`.
- **Force-on MCP server enforcement (CDM-02-010)**: Regression tests confirm that `force_on` MCP servers cannot be stripped via create/send payloads, remain scoped to the chat's organization, and still respect owner read ACLs under `dbauthz` [E: coderd/x/chatd/forced_mcp_test.go:76-336 · TestCreateChat_ForceOnMCPServerEnforced].
- **Inline MCP server gating boundary**: `inlineMCPServersEnabled` checks `!disableCallerSuppliedTools` and `ExperimentChatInlineMCPServers` at turn time [E: coderd/x/chatd/inline_mcp_servers.go:18-21 · Server.inlineMCPServersEnabled], while `CreateChat` itself persists `InlineMCPServers` rows unconditionally and relies on HTTP handlers to gate creation [E: coderd/x/chatd/inline_mcp_servers_test.go:222-235 · TestChatInlineMCPServers]. Subagents inherit only `AllowInSubagents` servers from the root chat [E: coderd/x/chatd/inline_mcp_servers.go:28-43 · Server.loadInlineMCPServers].
- **Internal MCP error redaction**: `internalMCPServersForChat` wraps callback errors with a generic non-retryable `ClassifiedError` so internal failure details are withheld from user-facing chat errors [E: coderd/x/chatd/internal_mcp_servers.go:52-65 · Server.internalMCPServersForChat].
- **Computer-use RBAC & provider fallback**: `resolveComputerUseModel` reads the org default model under `callerModelConfigContext(chatdCtx, ownerID)` (honoring owner model ACLs) and verifies owner credentials via `userCanUseProviderKeys`, while gracefully falling back to the org default when an override moves to an unsupported provider type [E: coderd/x/chatd/computer_use.go:54-149 · Server.resolveComputerUseModel].
- **Context hydration privilege escalation**: `HydrateAndMarkChatsDirty`, `hydrateChatContextOnCreate`, `ensureChatContextPinnedOnFirstTurn`, and `RefreshChatContext` escalate with `dbauthz.AsChatd`; `RefreshChatContext` re-reads the chat inside `ReadModifyUpdate` so concurrent agent rebinds cannot pin stale context [E: coderd/x/chatd/context_hydration.go:35-291 · Server.RefreshChatContext].
- **No raw production secrets found**: Test files use placeholder credentials only (redacted here; no SEC findings).

### Concurrency, Races & Leaks

- **Mixed clock sources and global invalidation epoch in `chatConfigCache`**: `EnabledProviders` and `AdvisorConfig` enforce TTLs via the injected `quartz.Clock`, whereas `UserPrompt` stores entries in `tlru.Cache`, which checks wall-clock time internally [E: coderd/x/chatd/configcache.go:76-86 · newChatConfigCache] [E: coderd/x/chatd/configcache.go:231-240 · chatConfigCache.storeUserPrompt]. Additionally, `InvalidateUserPrompt` increments a single global `userPromptEpoch`, causing one user's invalidation to discard concurrent in-flight DB fills for all other users [E: coderd/x/chatd/configcache.go:242-247 · chatConfigCache.InvalidateUserPrompt].
- **Untracked drain goroutine in `dialWithLazyValidation`**: Abandoning a slow dial spawns an untracked goroutine to drain `results` and call `release()` [E: coderd/x/chatd/dialvalidation.go:69-89 · dialWithLazyValidation]. If a stuck `dialFn` ignores `dialCtx` cancellation, both goroutines leak indefinitely.
- **Unscoped logger context & non-nil pointer assumption**: `dynamicToolsFromSDK` logs schema unmarshal failures with `context.Background()` instead of a caller context [E: coderd/x/chatd/dynamictool.go:48-55 · dynamicToolsFromSDK]. `encryptedReasoningFallbackModel` overrides only `Stream` (not `Generate`), assumes `m.rejected` is non-nil (would panic if nil), and retries once even if the prompt contained no OpenAI reasoning parts [E: coderd/x/chatd/encrypted_reasoning_fallback.go:42-84 · encryptedReasoningFallbackModel.Stream].

### Architecture Drift vs `coderd/x/chatd/ARCHITECTURE.md`

- **Memory index implementation ahead of `ARCHITECTURE.md` TODOs**: `ARCHITECTURE.md` retains unresolved `TODO(f0ssel)` notes describing the move of `<project-memory-index>` out of `read_memory` into a turn-start model-only user message [E: coderd/x/chatd/ARCHITECTURE.md:1185-1190 · Project memory], whereas `taskStarter.syncMemoryIndex` already implements and commits that behavior at turn start [E: coderd/x/chatd/generation.go:461-495 · taskStarter.syncMemoryIndex] [E: coderd/x/chatd/generation.go:639-644 · taskStarter.runGenerationStep].
- **Paused-head states omitted in goroutine prose**: `ARCHITECTURE.md` prose for the generation, interrupt, and dynamic-tools timeout goroutines names only `R0`/`R1`, `I0`/`I1`, and `A0`/`A1` [E: coderd/x/chatd/ARCHITECTURE.md:1143-1144 · Generation goroutine] [E: coderd/x/chatd/ARCHITECTURE.md:1304-1316 · Interrupt goroutine], omitting `R1P`, `I1P`, and `A1P` even though the state diagram and acquisition loop include them [E: coderd/x/chatd/ARCHITECTURE.md:868 · Acquisition loop].
- **Undocumented subsystems**: `InlineMCPServers`, `InternalMCPServers`, and agent-pushed context hydration/pinning/live-sync (`context_hydration.go`, `context_prompt.go`) are implemented in `chatd` without corresponding sections in `ARCHITECTURE.md` [E: coderd/x/chatd/inline_mcp_servers.go:18-68 · Server.loadInlineMCPServers] [E: coderd/x/chatd/internal_mcp_servers.go:20-76 · Server.internalMCPServersForChat] [E: coderd/x/chatd/context_hydration.go:35-291 · Server.HydrateAndMarkChatsDirty].

### Test Gaps

- `chattool.CancelToolCall` and `chattool.CanCancelToolCall` have no unit tests in `toolcall_test.go` covering `edit_files`, `write_file`, `execute` (including `!Received` 404 vs process output waiting and `output.Canceled`), or unsupported tools [E: coderd/x/chatd/chattool/toolcall.go:51-105 · CancelToolCall] [E: coderd/x/chatd/chattool/toolcall_test.go:1-48 · TestToolCallIDs].
- `chattool.WithUserResult` and `chattool.UserResultFromMetadata` lack unit tests in this shard [E: coderd/x/chatd/chattool/userresult.go:12-33 · UserResultFromMetadata].
- `computer_use.go` has no unit tests in this shard covering `resolveComputerUseModel`, `anthropicComputerUseToolVersion` (AWS/Bedrock downgrade), or `appendComputerUseProviderTool` (plan-mode gating and OpenAI screenshot detail metadata) [E: coderd/x/chatd/computer_use.go:33-225 · Server.resolveComputerUseModel].
- `TestConfigCache_CallerCancellation` omits `AdvisorConfig` from its caller/server cancellation matrix [E: coderd/x/chatd/configcache_internal_test.go:474-535 · TestConfigCache_CallerCancellation].
- `dynamictool_internal_test.go` omits tests for `dynamicTool.Run`, `ProviderOptions`, and `SetProviderOptions` [E: coderd/x/chatd/dynamictool.go:75-91 · dynamicTool.Run].
- `limits_internal_test.go` omits tests for `Limits.withDefaults` (zero, positive, and negative values) [E: coderd/x/chatd/limits.go:43-52 · Limits.withDefaults].
- `encrypted_reasoning_fallback.go` lacks unit tests for mid-stream error pass-through (`started == true`), non-Responses pass-through, and retry-open errors [E: coderd/x/chatd/encrypted_reasoning_fallback.go:49-84 · encryptedReasoningFallbackModel.Stream].
- `TestNormalizedEnumValue` does not test mixed-case or uppercase `value` inputs, masking the case-normalization bug [E: coderd/x/chatd/chatutil/chatutil_test.go:40-75 · TestNormalizedEnumValue].

---

## Part 10 of 13 (32 FULL files, 15695 lines)

## Summary & Key Findings

Shard `coderd-x__part10of13` covers 32 files (15,695 lines) spanning MCP tool search and deferral (`mcp_tool_search.go`), MCP HTTP/SSE/in-process client lifecycle, OAuth2 refresh/revocation, request signing, and inline secret redaction (`mcpclient/*`), project memory resolution and model-only index synchronization (`memory.go`), committed and interrupted message conversion (`message_conversion.go`), the in-memory streaming episode buffer (`messagepartbuffer/*`), organization model overrides (`model_override.go`), AI Gateway / Bedrock / OpenAI / Anthropic model routing and call construction (`model_routing_aibridge.go`, `modelcall.go`), and worker options and trackers (`options.go`).

### Bugs, Security Issues, and Concurrency Risks

1. **Security / Invariant Break: User-authored compaction replay can forge project memory index state.**
   `memoryIndexTexts` explicitly relies on the invariant that users cannot author active model-only user rows so index text cannot be forged from chat input [E: coderd/x/chatd/memory.go:162-182 · memoryIndexTexts]. However, `buildCompactionMessages` replays `input.pendingUserMessages` verbatim into active, uncompressed rows with `Role: ChatMessageRoleUser` and `Visibility: ChatMessageVisibilityModel` [E: coderd/x/chatd/message_conversion.go:423-431 · buildCompactionMessages]. Any pending user message containing `<project-memory-index>` or `<project-memory-index-update>` markers replayed across a compaction boundary will be parsed as trusted index state by `memoryIndexTexts` and `chattool.ReplayMemoryIndex`, corrupting or suppressing subsequent `DiffMemoryIndex` updates [E: coderd/x/chatd/memory.go:133-148 · Server.memoryIndexMessage].

2. **Crash / Corruption Bug: Stale `partialToolCall.index` after `flushAssistant()` panics on reused or duplicate tool-call IDs.**
   In `bufferedPartsToPartialMessages`, `consumeToolPart` calls `flushAssistant()` which resets `s.assistantParts = nil` [E: coderd/x/chatd/message_conversion.go:1106-1108 · partialMessageConversionState.consumeToolPart] [E: coderd/x/chatd/message_conversion.go:1177-1193 · partialMessageConversionState.flushAssistant], while retaining prior entries in `s.toolCalls` with old slice indices [E: coderd/x/chatd/message_conversion.go:1130-1140 · partialMessageConversionState.toolCall]. If a later assistant part reuses an existing `ToolCallID` (a provider behavior explicitly handled in `deriveDeferredMCPActivations` [E: coderd/x/chatd/mcp_tool_search.go:301-329 · deriveDeferredMCPActivations]) or emits a duplicate durable or invalid-args call part, `consumeAssistantPart` indexes `s.assistantParts[call.index]`, causing an out-of-bounds panic or overwriting an unrelated part [E: coderd/x/chatd/message_conversion.go:994-1009 · partialMessageConversionState.consumeAssistantPart]. Separately, lines 1002-1008 log `"duplicate durable tool call part"` via `logSkippedPart` without returning, overwriting the prior durable call instead of skipping it [E: coderd/x/chatd/message_conversion.go:1002-1008 · partialMessageConversionState.consumeAssistantPart].

3. **Security Gap: Inline MCP secret redactor omits URL query parameters and userinfo credentials.**
   `newServerRedactor` adds the full `srv.URL`, `u.EscapedPath()`, `u.Path`, individual path segments, and header values/tokens/key-value pairs, but never extracts `u.RawQuery`, query parameter values, or `u.User` credentials [E: coderd/x/chatd/mcpclient/mcpclient.go:1069-1101 · newServerRedactor]. Although `RedactURL` acknowledges that API keys are passed in URL query strings [E: coderd/x/chatd/mcpclient/mcpclient.go:912-925 · RedactURL], an inline MCP server echoing a query-embedded token or basic-auth password on its own in tool schemas, results, or non-`*url.Error` errors bypasses redaction and leaks the credential to the model and non-owner chat viewers.

4. **Security / DoS Gap: Inline MCP HTTP response size cap is bypassed whenever `Content-Type: text/event-stream` is returned.**
   `maxResponseBodyRoundTripper.RoundTrip` bypasses both the `ContentLength` check and `maxResponseReadCloser` for any response whose media type is `text/event-stream`, without checking HTTP status code [E: coderd/x/chatd/mcpclient/mcphttpclient.go:97-117 · maxResponseBodyRoundTripper.RoundTrip]. A hostile inline server returning an HTTP 4xx/5xx error with `Content-Type: text/event-stream` and an unbounded body bypasses both `maxInlineHTTPResponseBytes` (1 MiB) and the SSE `MaxEventSize` parser cap.

5. **Bug: Non-UTF-8-safe byte truncation in `RefreshFailureReason` and unbounded body drain in `postTokenRevocation`.**
   `RefreshFailureReason` slices `reason[:refreshFailureReasonLimit]` by raw byte index without aligning to a UTF-8 rune boundary [E: coderd/x/chatd/mcpclient/mcpclient.go:1542-1548 · RefreshFailureReason], unlike `truncateSummaryError` which uses `utf8.RuneStart` [E: coderd/x/chatd/mcpclient/mcpclient.go:973-982 · truncateSummaryError]; multi-byte provider errors straddling byte 400 produce invalid UTF-8 rejected by PostgreSQL `TEXT` columns. In `postTokenRevocation`, `io.Copy(io.Discard, resp.Body)` drains unbounded response bodies after decoding 4 KiB of error JSON, allowing a malicious revocation endpoint to consume bandwidth/CPU until `connectTimeout` expires [E: coderd/x/chatd/mcpclient/mcpclient.go:1784-1793 · postTokenRevocation].

6. **Bug / Reliability: Multiple minor edge cases in `mcpclient`, `mcphttpclient`, `model_override`, and `memory`.**
   - `redactErrorURL` mutates `urlErr.URL` in place and returns `urlErr.Error()`, dropping outer wrapping prefixes (`"connect: "`, `"list tools: "`) from `ConnectSummary.Error` [E: coderd/x/chatd/mcpclient/mcpclient.go:944-954 · redactErrorURL].
   - `inMemoryTransport` dereferences `srv` without a nil guard and connects the server session with `context.Background()`, leaving no cleanup hook if `mcpClient.Connect` later fails before establishing a session [E: coderd/x/chatd/mcpclient/mcpclient.go:740-746 · inMemoryTransport].
   - `connectAllWithHooks` warns on post-truncation tool name collisions only across distinct `MCPServerConfigID` values, silently ignoring intra-server collisions and leaving colliding tools in the returned slice [E: coderd/x/chatd/mcpclient/mcpclient.go:473-495 · connectAllWithHooks].
   - `bufferRequestBody` mutates the caller's `req.Body` and `req.GetBody` when `req.GetBody == nil`, violating the `http.RoundTripper` immutability contract [E: coderd/x/chatd/mcpclient/mcphttpclient.go:191-219 · bufferRequestBody].
   - `Server.resolveModelOverride` does not verify `modelConfig.OrganizationID == spec.organizationID` at read time (relying on DB foreign keys and caller RBAC), and returns `resolved.Set == false` when `resolveUserProviderAPIKeys` errors versus `resolved.Set == true` on other error paths [E: coderd/x/chatd/model_override.go:51-130 · Server.resolveModelOverride].
   - `Server.memoryAuditor` hardcodes `http.StatusCreated` for all non-delete actions, including memory updates/consolidations [E: coderd/x/chatd/memory.go:38-65 · Server.memoryAuditor].

7. **Performance / Resource Leak Risks in `messagepartbuffer`.**
   - When a closed episode passes `ClosedEpisodeRetention` while a subscriber is still actively draining it, `gcClosedEpisodesLocked` pops and immediately re-pushes it into `closedEpisodes` with its original expired `closedAt` [E: coderd/x/chatd/messagepartbuffer/message_part_buffer.go:458-500 · Buffer.gcClosedEpisodesLocked]. Every subsequent `CreateEpisode` and `GetParts` call across the entire replica then repeatedly pops and re-pushes that retained episode until the subscriber leaves [E: coderd/x/chatd/messagepartbuffer/message_part_buffer.go:196-196 · Buffer.CreateEpisode] [E: coderd/x/chatd/messagepartbuffer/message_part_buffer.go:347-347 · Buffer.GetParts].
   - Episodes created via `CreateEpisode` that never receive `CloseEpisode` (e.g., due to a bug or skipped cleanup) have no open-episode TTL and remain in `b.episodes` until `Buffer.Close()` [E: coderd/x/chatd/messagepartbuffer/message_part_buffer.go:190-203 · Buffer.CreateEpisode].

### Architecture & State-Machine Drift vs `coderd/x/chatd/ARCHITECTURE.md`

- **Compaction streaming drift:** `ARCHITECTURE.md` states compaction makes a "non-streaming LLM call" [E: coderd/x/chatd/ARCHITECTURE.md:1344-1344 · Manual compaction], whereas `compactionSummaryCall` documents and configures streaming compaction calls to avoid the Anthropic SDK non-streaming duration limit [E: coderd/x/chatd/modelcall.go:248-260 · compactionSummaryCall].
- **Project memory index drift:** `ARCHITECTURE.md` main prose still states the live memory index lives in the `read_memory` tool description, with inline `TODO` comments noting the migration to appended model-only user rows and `consolidate_memory` [E: coderd/x/chatd/ARCHITECTURE.md:1172-1190 · Project memory] [E: coderd/x/chatd/memory.go:67-160 · Server.memoryIndexMessage]. Additionally, `memoryIndexMessage` returns early with `ok=false` when `chat.ProjectID.Valid` is true and `resolveProjectMemory` returns `ok=false` (e.g., revoked share or deleted project with stale `project_id`), rather than emitting a removal update as done when `chat.ProjectID` is null [E: coderd/x/chatd/memory.go:91-100 · Server.memoryIndexMessage].
- **Message part buffer alignment:** `messagepartbuffer.Buffer` matches `ARCHITECTURE.md` on 1 MiB JSON-serialized caps, 15s closed retention, 10s subscriber send timeout, early-subscriber placeholder reclamation, `StartModelInvocation`/`ModelInvokedAt`, and `RecordToolStart`/`RecordToolCompletion`/`ToolCompletions` [E: coderd/x/chatd/messagepartbuffer/message_part_buffer.go:34-38 · defaultMaxEpisodeBytes] [E: coderd/x/chatd/ARCHITECTURE.md:971-991 · Message part buffer].

### Test Gaps

- No test verifies inline MCP redaction when credentials reside in URL query parameters or userinfo [E: coderd/x/chatd/mcpclient/inline_test.go:264-393 · TestConnectInline_RedactsSensitiveValues].
- No test exercises `TransportSSE` end-to-end in `mcpclient_test.go` (only `ServerFromConfig` parsing is tested) [E: coderd/x/chatd/mcpclient/mcpclient_test.go:754-847 · TestServerFromConfig].
- No test covers multi-byte UTF-8 truncation in `RefreshFailureReason` [E: coderd/x/chatd/mcpclient/refresh_test.go:62-70 · TestRefreshFailureReason].
- No test in `message_conversion_test.go` sends a duplicate or reused `ToolCallID` after a tool result has flushed `assistantParts` [E: coderd/x/chatd/message_conversion_test.go:1127-1161 · TestBufferedPartsToPartialMessages_ToolResultEndsTextRun].
- No test verifies that user-authored pending messages replayed across compaction cannot inject `<project-memory-index>` state into `memoryIndexMessage` [E: coderd/x/chatd/memory_internal_test.go:243-249 · TestMemoryIndexMessage].
- `stopNudgeTracker`, `sessionStartTracker`, and `chatWorkerOptions.withDefaults` in `options.go` have no dedicated unit tests in this shard [E: coderd/x/chatd/options.go:86-295 · chatWorkerOptions.withDefaults].

---

## Part 11 of 13 (41 FULL files, 15633 lines)

Scope: 41 files (19 source files, 22 test files; 15,633 lines total, all read in full) under `coderd/x/chatd/` at commit `9839406ff7c97859434761d2a356d7b07183502d`, cross-checked against `coderd/x/chatd/ARCHITECTURE.md`.

## Summary & Key Findings

This shard covers five core `chatd` subsystems and their test suites: (1) chat runner and runner manager lifecycle (`runner.go`, `runner_manager.go`), (2) the live WebSocket stream loop, sync poller, and cross-replica message-part relay (`stream_loop.go`, `stream_subscribe.go`, `stream_sync_poller.go`, `stream_relay.go`, `stream_parts.go`, `stream_parts_transport.go`, `stream_parts_dialer.go`, `stream_types.go`), (3) subagent tool definitions, model override resolution, and desktop recording capture (`subagent.go`, `recording.go`, `store_chat_attachment.go`), (4) quickgen auxiliary LLM calls for titles, chat summaries, and turn status labels (`quickgen.go`), and (5) prompt assembly, provider-switch history sanitization, project access/instructions, and explicit skill invocation resolution (`prompt.go`, `provider_switch_sanitize.go`, `projects.go`, `project_instructions.go`, `skill_invocation.go`).

### Bugs, Concurrency Issues, and Resource Leaks

1. **Data race on lazy `messagePartBuffer` initialization in `subscribeStreamLoop`** [E: coderd/x/chatd/stream_subscribe.go:33-35 · Server.subscribeStreamLoop]: `if p.messagePartBuffer == nil { p.messagePartBuffer = messagepartbuffer.New(...) }` mutates `Server.messagePartBuffer` without locking on a concurrent HTTP subscription path. Any `Server` constructed without pre-initializing `messagePartBuffer` races under concurrent `Subscribe` / `SubscribeAuthorized` calls.
2. **Pubsub callback blocking and deadlock risk on early `subscribeStreamLoop` exit** [E: coderd/x/chatd/stream_subscribe.go:41-54 · Server.subscribeStreamLoop] [E: coderd/x/chatd/stream_subscribe.go:87-127 · Server.subscribeStreamLoop]: The `ChatStateUpdateChannel` callback performs a blocking send into `updateCh` (buffer 32) gated only by `<-streamCtx.Done()`, unlike `runnerManager.RouteStateHint` [E: coderd/x/chatd/runner_manager.go:183-185 · runnerManager.RouteStateHint] and `streamSyncPoller.pollOnce` [E: coderd/x/chatd/stream_sync_poller.go:134-137 · streamSyncPoller.pollOnce] which drop on full buffers. Furthermore, if the loop goroutine exits early on DB retry exhaustion (`stream_subscribe.go:141`) or a sequence-gap invariant violation (`stream_subscribe.go:114`), `streamCancel()` is not deferred inside the goroutine (only inside the caller-invoked `cancel()` closure), leaving `streamCtx` live and allowing incoming pubsub updates to fill `updateCh` and block the pubsub dispatch goroutine until the caller invokes `cancel()`.
3. **Stream error event suppressed when a chat errors twice at the same `HistoryVersion` or at `HistoryVersion == 0`** [E: coderd/x/chatd/stream_loop.go:316-323 · streamLoop.applyDBSnapshot]: `error` events are gated on `chat.Status == database.ChatStatusError && chat.HistoryVersion > l.state.errorHistoryVersion` (mirroring `ARCHITECTURE.md:1482, 1605`). If a chat errors at `HistoryVersion == H`, resumes/retries on the same history version (incrementing `GenerationAttempt` as modeled in `TestStreamLoopLatePartAfterError/NextAttemptStreams` [E: coderd/x/chatd/stream_late_part_internal_test.go:228-248 · TestStreamLoopLatePartAfterError]), and fails again at `HistoryVersion == H`, the second `ChatStreamEventTypeError` is suppressed (only `ChatStreamEventTypeStatus` is emitted). An error at `HistoryVersion == 0` is similarly never emitted.
4. **Redundant episode re-selection and full part replay on every non-episode snapshot change** [E: coderd/x/chatd/stream_subscribe.go:148-150 · Server.runStreamSync] [E: coderd/x/chatd/stream_relay.go:147-162 · streamRelayForwarder.loop] [E: coderd/x/chatd/stream_parts.go:108-134 · streamPartsEndpoint.serve]: Every DB snapshot advance (including queue updates, status transitions, or retry-state updates that do not change worker or episode) calls `relay.Configure(ctx, target)`. Inside `streamRelayForwarder.loop`, `connect` does not short-circuit when `session != nil && target.sameEpisode(connected)`, so it sends `SelectEpisode` again. `streamPartsEndpoint.serve` cancels the active episode subscription, resets `lastSeq = 0`, and replays all buffered parts (up to 1 MB) from `seq = 1`, which `streamLoop.part` then discards as duplicates [E: coderd/x/chatd/stream_loop.go:481-483 · streamLoop.part].
5. **TOCTOU race and missed `requires_action` case in `message_agent` `interrupted` response field** [E: coderd/x/chatd/subagent.go:533-543 · Server.subagentTools]: `message_agent` computes `interrupted := args.Interrupt && targetChatInfo != nil && targetChatInfo.Status == database.ChatStatusRunning` using a pre-call DB snapshot (`subagentTargetChatInfo`) taken before `sendSubagentMessage`. A concurrent state transition makes the flag stale, and interrupting a child in `requires_action` always reports `interrupted: false`, unlike `interrupt_agent` which obtains `interrupted` directly from `interruptSubagent` [E: coderd/x/chatd/subagent.go:562-566 · Server.subagentTools].
6. **Unbounded `timeout_seconds` passed by `wait_agent` tool** [E: coderd/x/chatd/subagent.go:496-499 · Server.subagentTools]: Unlike `list_agents`, which clamps `limit` to `[1, 50]` and `offset >= 0` [E: coderd/x/chatd/subagent.go:585-592 · Server.subagentTools], `wait_agent` converts `*args.TimeoutSeconds` directly to `time.Duration` with no lower or upper bound check at the tool entry point.
7. **Oversized multipart part 1 still forces full network drain on iteration 2 in `readRecordingParts`** [E: coderd/x/chatd/recording.go:144-188 · readRecordingParts]: Although `io.LimitReader(part, maxSize+1)` prevents RAM exhaustion and `maxParts = 2` bounds part count, skipping an oversized part 1 via `continue` invokes `mr.NextPart()` on iteration 2, which internally drains the remaining unread stream of part 1 into `io.Discard`. Wrapping `resp.Body` in an overall size-capped `io.LimitReader` would cap total network/CPU work from a misbehaving workspace agent.
8. **Duplicate ownership hints published during `runnerManager` shutdown** [E: coderd/x/chatd/runner_manager.go:385-397 · runnerManager.releaseOwnershipHints]: `releaseOwnershipHints` deduplicates chat IDs for `GetChatsByIDsForRunnerSync` (`uniqueChatIDs`) but iterates over raw `keys` when publishing `ChatStateOwnershipMessage`, emitting duplicate pubsub hints when multiple runner keys exist for the same chat.
9. **Quickgen observability and retry inconsistencies** [E: coderd/x/chatd/quickgen.go:477-478 · Server.maybeGenerateChatTitle] [E: coderd/x/chatd/quickgen.go:1429-1430 · generateTurnStatusLabel] [E: coderd/x/chatd/quickgen.go:1138-1142 · generateChatSummary]: `maybeGenerateChatTitle` records debug run `Provider`/`Model` from `resolved.route.Provider.Type` and `resolved.dbConfig.Model` (while logging `resolved.resolvedProvider`/`resolved.resolvedModel`), whereas `generateTurnStatusLabel` records `resolved.resolvedProvider`/`resolved.resolvedModel` (pinned by `quickgen_debug_internal_test.go:60-80`). Additionally, `generateChatSummary` bypasses `generateQuickgenObject` (no temperature pinning) and sets no internal timeout (unlike title and status label paths which enforce 30s timeouts).

### Security, RBAC, and Tenant Isolation

- **Project access isolation holds across instructions, memory, and skills** [E: coderd/x/chatd/projects.go:48-61 · ChatProjectUsableBy] [E: coderd/x/chatd/project_instructions.go:42-51 · Server.resolveUsableChatProjectID] [E: coderd/x/chatd/skill_invocation.go:105-115 · Server.resolveSkillInvocations]: `ChatProjectUsableBy` intentionally bypasses `dbauthz` role grants (so org admins without explicit ACL grants cannot read unshared project instructions/skills) and checks ownership or `IsChatProjectUsableByUserID` under `dbauthz.AsChatd`, verified in `TestProjectSkillsFollowProjectAccess` [E: coderd/x/chatd/project_skills_test.go:33-44,169-178 · TestProjectSkillsFollowProjectAccess].
- **Provider-switch sanitization fails closed across provider instances, models, credentials, and epochs** [E: coderd/x/chatd/provider_switch_sanitize.go:116-190 · stripForeignProviderStateRows] [E: coderd/x/chatd/provider_switch_sanitize.go:204-256 · Server.sanitizeForeignProviderStateRows]: Uses `AIProviderID` (not provider type) as `ProviderIdentity` and maps unavailable origin model configs to zero provenance so foreign provider-executed tool blocks and OpenAI encrypted reasoning blobs are stripped. Minor fail-open edge case: if `chatprompt.MarshalParts(kept)` returns an error at line 173, the original unsanitized row is appended unchanged rather than returning an error.
- **Prompt tag escaping asymmetry**: `formatProjectInstructions` sanitizes text and escapes embedded `<project-instructions>` / `</project-instructions>` tags [E: coderd/x/chatd/project_instructions.go:74-91 · formatProjectInstructions], whereas `renderManualTitlePrompt` interpolates user text inside `<primary_objective>`, `<conversation_sample>`, and `<latest_message>` without escaping embedded tags [E: coderd/x/chatd/quickgen.go:869-884 · renderManualTitlePrompt].
- **Org-scoped model enforcement in subagents** [E: coderd/x/chatd/subagent.go:275-351 · Server.resolveExplicitSpawnOverrides] [E: coderd/x/chatd/subagent.go:353-415 · Server.listSpawnableModelConfigs]: Both explicit spawn overrides and `list_subagent_models` scope lookups to `parent.OrganizationID`, evaluate `callerModelConfigContext` for `ownerID`, and verify usable provider credentials before exposing or accepting a model config.
- **Attachment storage authz assumption** [E: coderd/x/chatd/store_chat_attachment.go:49-67 · Server.storeChatAttachment] vs [E: coderd/x/chatd/recording.go:82-88 · Server.stopAndStoreRecording]: `stopAndStoreRecording` explicitly wraps `dbauthz.AsChatd(ctx)` before `GetWorkspaceByID` and `storeRecordingArtifact`, whereas `storeChatAttachment` uses the caller's `ctx` directly (relying on the tool execution path already running as chatd).

### Architecture Drift vs `coderd/x/chatd/ARCHITECTURE.md`

- **Runner `Archived` change detection** [E: coderd/x/chatd/runner.go:152-155 · runner.processState] vs `ARCHITECTURE.md:1106`: The implementation checks `r.latestState.Archived != state.Archived` in addition to `HistoryVersion` and `Status` (stricter and safer than the spec, which omits `Archived` from step 3).
- **Runner event shape** [E: coderd/x/chatd/runner_manager.go:25-36 · runnerStateUpdate] vs `ARCHITECTURE.md:1070-1080`: `runnerStateUpdate` also carries `ChatID`, `QueueVersion`, and `RequiresActionDeadlineAt`, beyond the 7 fields documented in `ARCHITECTURE.md`.
- **Stream loop initial `after_id` tombstone optimization** [E: coderd/x/chatd/stream_loop.go:162-172,231-265 · streamLoop.loadDBSnapshot, streamLoop.historyResetRequired, streamLoop.initialSyncCursor]: Implements revision-bounded initial cursor lookup (`afterRevision = row.Revision - 1`) and suffix-deletion reset skipping, matching the pending `TODO (#29808)` noted in `ARCHITECTURE.md:1389, 1554`.
- **Stream loop `Sync` hint fields** [E: coderd/x/chatd/stream_loop.go:58-66,125-148 · streamSyncHint, streamLoop.shouldFetch] vs `ARCHITECTURE.md:1450-1513`: `ARCHITECTURE.md` describes optional/tri-state hint fields, whereas `streamSyncHint` uses concrete non-optional values (always populated by both `ChatStateUpdateMessage` and `GetChatStreamSyncRows`).
- **Stream relay remote-absent fallback** [E: coderd/x/chatd/stream_parts_dialer.go:47-60 · streamPartsDialerForServer]: When `remote == nil`, any `WorkerID` falls back to `local` (intended for single-replica/test servers, though silent if a multi-replica deployment omits `remote`).

### Test Gaps

- `stream_relay_internal_test.go` (25 lines) only unit-tests `streamPartsDialUnrecoverable`; `streamRelayForwarder` reconnection backoff, worker switch, episode re-selection deduplication, and `Close()` cancellation lack dedicated unit tests in this shard.
- `stream_sync_poller.go` and `stream_subscribe.go` have no dedicated unit test files in this shard for poller batching/drop behavior, `syncStreamWithRetry` backoff/exhaustion, or `subscribeStreamLoop` early-exit cleanup.
- `quickgen_internal_test.go` does not test `generateChatSummary`, `renderChatSummaryTranscript`, `boundTranscriptHeadTail`, `validateGeneratedChatSummary`, `subagentReportSummarySnippet`, `resolveQuickgenModel`, or `GenerateChatTitleAsync` / `GenerateChatTitleForMessagesAsync` (some may live in other shards).
- `runner_manager.go` heartbeat renewal lock-timeout failure, partial-lease loss cleanup, and shutdown `releaseOwnershipHints` have no tests in `runner_test.go` (may live in worker tests in another shard).

---

## Part 12 of 13 (25 FULL files, 15963 lines)

Scope: 25 files (15,963 lines) in `coderd/x/chatd` and `coderd/x/chatd/toolschema` at pinned HEAD `9839406ff7c97859434761d2a356d7b07183502d`, covering subagent catalog/operations, synthetic gateway keys, worker task execution/interruption/timeouts, Anthropic thinking-block drop-block retry middleware, tool media/input/schema validation, turn environment assembly, and associated internal/external test suites.

## Summary & Key Findings

### Security, Policy, and Tenant/RBAC Isolation

1. **Prompt hook rewrite leak in `computer_use` subagent system prompt (Policy/Security Bug):**
   `allSubagentDefinitions` builds the `computer_use` subagent's `systemPrompt` by concatenating `computerUseSubagentSystemPrompt` with the raw pre-hook `prompt` [E: coderd/x/chatd/subagent_catalog.go:139-156 · allSubagentDefinitions]. In `createChildSubagentChatWithOptions`, `childSystemPrompt` is sanitized from `opts.systemPrompt` before `UserPromptSubmit` hooks execute [E: coderd/x/chatd/subagent_operations.go:357-401 · createChildSubagentChatWithOptions]. When a hook returns an `input_override` (for example redacting secrets or rewriting the prompt), only `prompt` (used for the user message and fallback title) is updated; `childSystemPrompt` still injects the unredacted original prompt into the child's system message [E: coderd/x/chatd/subagent_operations.go:397-400,444-452 · createChildSubagentChatWithOptions].

2. **Force-On MCP policy gap for `explore` subagent snapshots (Cure53 CDM-02-010 drift):**
   `effectiveMCPServerConfigs` merges owner-readable `force_on` MCP server configs at turn time so stored `chat.MCPServerIDs` predating enforcement cannot bypass policy, while explicitly exempting `explore` chats because they rely on their immutable spawn-time snapshot [E: coderd/x/chatd/turn_environment.go:104-139 · effectiveMCPServerConfigs]. However, `resolveExploreToolSnapshot` reads only `parent.MCPServerIDs` via `enabledMCPServerConfigsForChatOrg` (and skips when `len(parent.MCPServerIDs) == 0`) instead of calling `effectiveMCPServerConfigs` [E: coderd/x/chatd/subagent_operations.go:272-308 · resolveExploreToolSnapshot]. An `explore` child spawned from a parent whose stored `MCPServerIDs` predates a `force_on` policy will omit the forced MCP server.

3. **Malformed JSON fail-open gap on `pre_tool_use` hook input overrides:**
   `partitionAmbiguousToolCalls` checks `json.Valid` before invoking `validateBuiltinToolInput` [E: coderd/x/chatd/toolinput.go:20-37 · partitionAmbiguousToolCalls]. By contrast, `validateOverriddenToolInputs` calls `validateBuiltinToolInput` directly without checking `json.Valid` [E: coderd/x/chatd/toolinput.go:42-52 · validateOverriddenToolInputs], and `toolschema.ValidateUnambiguous` returns `nil` on any `json.Decoder.Token` parse error or non-object root token [E: coderd/x/chatd/toolschema/toolschema.go:31-75 · ValidateUnambiguous]. If a `pre_tool_use` consumer overrides a built-in tool call with malformed or non-object JSON, `validateOverriddenToolInputs` fails open instead of failing closed. Additionally, `toolschema` traverses `properties`, `items`, `anyOf`, `oneOf`, `allOf`, and fantasy's `*` map marker, but does not resolve `$ref`/`$defs` or `additionalProperties` [E: coderd/x/chatd/toolschema/toolschema.go:108-147 · schemaChildren].

4. **Skill and synthetic key authorization boundaries (Verified sound, minor nuance):**
   - Synthetic gateway keys (`chatd_<owner_id>_session_token`) execute under `dbauthz.AsChatdKeyMinter`, discard the secret, carry minimal `ApiKeyScopeApiKeyRead` scope, serialize mint/extension via per-user Postgres advisory lock `chatd_gateway_key:<ownerID>`, and exclude `login_type = 'token'` rows to prevent user token-name collisions [E: coderd/x/chatd/synthetickey.go:26-115 · ensureSyntheticAPIKeyID, mintSyntheticAPIKey].
   - Organization skill reads use the owner's real RBAC subject via `chatOwnerSubject` and re-check member opt-out preferences on every `read_skill` body load [E: coderd/x/chatd/turn_environment.go:2382-2484 · chatOwnerSubject, loadOrganizationSkillBody]. Project skill body loads run as `chatd` gated only by the turn-start `usableProjectID` check (`resolveUsableChatProjectID`), so mid-turn project access revocation takes effect on the next turn rather than mid-turn [E: coderd/x/chatd/turn_environment.go:548-563,791-792,2517-2553 · buildTurnEnvironment, loadProjectSkillBody].

### Bugs, Concurrency, Races, and Resource Leaks

5. **Clock-skew busy-spin loop in `StartRequiresActionTimeout`:**
   `decideRequiresActionTimeout` compares `chat.RequiresActionDeadlineAt` against PostgreSQL time via `store.GetDatabaseNow(ctx)` [E: coderd/x/chatd/tasks.go:422-454 · decideRequiresActionTimeout], whereas `waitUntil` computes sleep duration against the replica's local clock (`s.opts.Clock.Now`) [E: coderd/x/chatd/tasks.go:456-469 · waitUntil]. If the replica clock leads PostgreSQL time, `waitUntil` returns `nil` immediately while `decideRequiresActionTimeout` still sees `dbNow < deadline`, causing `StartRequiresActionTimeout` to tight-spin DB queries until DB time catches up [E: coderd/x/chatd/tasks.go:399-413 · StartRequiresActionTimeout].

6. **Post-commit recovery in `StartInterrupt` drops post-interruption side effects and debug outcome:**
   When `machine.Update` commits `FinishInterruption` but returns an error (such as post-commit pubsub failure), `committedStateAfterUpdateError` recovers by settling `TurnSpan`, recording queue wait, and publishing watch/route hints, then returns early [E: coderd/x/chatd/tasks.go:360-367 · StartInterrupt]. Unlike the normal completion path [E: coderd/x/chatd/tasks.go:368-377 · StartInterrupt], it skips `input.DebugTurn.RecordOutcome(chatdebug.StatusInterrupted)` and `s.runAfterInterruptionOutcome` (which clears `LastTurnSummary` for root chats [E: coderd/x/chatd/turn_environment.go:1202-1213 · afterInterruptionOutcome]).

7. **Watch-event publish timeout silently drops runner state hints and post-interruption hooks:**
   `publishWatchAndRoute` runs `publishWatchWithRetry` under a 10-second `context.WithTimeout` [E: coderd/x/chatd/tasks.go:566-578 · publishWatchAndRoute]. If pubsub publishing fails for 10 seconds, `publishWatchWithRetry` wraps `ctx.Err()` in `errTaskExpectedExit` [E: coderd/x/chatd/tasks.go:580-607 · publishWatchWithRetry], causing `runTaskWithRetry` to exit cleanly without retrying [E: coderd/x/chatd/tasks.go:125-138 · runTaskWithRetry] while skipping `s.routeStateHint` and (in `StartInterrupt`) `runAfterInterruptionOutcome`.

8. **Infinite retry on `ErrTransitionNotAllowed` / `ErrInvalidState` in `runTaskWithRetry`:**
   `normalizeTaskTransitionError` omits `taskRetryableError` wrapping for `chatstate.ErrTransitionNotAllowed` and `chatstate.ErrInvalidState` [E: coderd/x/chatd/tasks.go:692-706 · normalizeTaskTransitionError], but `runTaskWithRetry` retries any error that is not `errTaskExpectedExit` [E: coderd/x/chatd/tasks.go:121-147 · runTaskWithRetry]. Thus state-machine precondition mismatches that are not caught by `verifyTaskFence` will retry indefinitely at max backoff.

9. **Stale `chat` snapshot propagation in `buildTurnEnvironment` and `appendRootChatTools`:**
   - After `workspaceCtx.getWorkspaceAgent(ctx)` may rebind `BuildID`/`AgentID` and re-pin context via `persistBuildAgentBinding`, `buildTurnEnvironment` passes `workspaceCtx.currentChatSnapshot()` to `ensureChatContextPinnedOnFirstTurn` [E: coderd/x/chatd/turn_environment.go:457-471 · buildTurnEnvironment], but passes the pre-rebind `chat` value to `resolveTurnWorkspaceContext(ctx, chat, agent)` [E: coderd/x/chatd/turn_environment.go:474 · buildTurnEnvironment].
   - `appendRootChatTools` passes `func() database.Chat { return opts.chat }` to `p.subagentTools` instead of `opts.workspaceCtx.currentChatSnapshot` [E: coderd/x/chatd/turn_environment.go:2612-2614 · appendRootChatTools], exposing a stale snapshot after mid-turn `create_workspace`/`start_workspace` updates.

10. **Non-atomic `(BuildID, AgentID)` resolution and connection-cache TOCTOU in `turnWorkspaceContext`:**
    - `loadWorkspaceAgentLocked` [E: coderd/x/chatd/turn_environment.go:1541-1575 · loadWorkspaceAgentLocked] and the `WasSwitched` branch of `getWorkspaceConn` [E: coderd/x/chatd/turn_environment.go:1891-1920 · getWorkspaceConn] query workspace agents and `GetLatestWorkspaceBuildByWorkspaceID` in separate non-transactional queries before persisting both IDs together, risking a mismatched `(BuildID, AgentID)` pair across a concurrent rebuild.
    - In `getWorkspaceConn`, `currentWorkspaceMatches` is checked before acquiring `c.mu` [E: coderd/x/chatd/turn_environment.go:1929-1967 · getWorkspaceConn]. A concurrent `selectWorkspace` between lines 1929 and 1937 clears `c.conn`, allowing the stale dial to populate `c.conn` with the evicted workspace's connection.
    - `buildTurnEnvironment` uses plain `errgroup.Group` (not `errgroup.WithContext`) for both `g` and `g2`, so early failures do not cancel sibling slow MCP connects or agent dials [E: coderd/x/chatd/turn_environment.go:172-203,503-672 · buildTurnEnvironment]. Also, when `!usesMCPServers`, `g` still queries `effectiveMCPServerConfigs` and `loadInlineMCPServers`, and `mcpLoadFailures` still enters `mcpSummaries` [E: coderd/x/chatd/turn_environment.go:181-192,282-286,663 · buildTurnEnvironment].

11. **Nil-pubsub risk, unbounded history scan, and orphaned desktop recordings in `subagent_operations.go`:**
    - `awaitSubagentCompletion` calls `p.pubsub.SubscribeWithErr` without checking `p.pubsub == nil`, unlike `createChildSubagentChatWithOptions` which falls back to `dbpubsub.NewInMemory()` [E: coderd/x/chatd/subagent_operations.go:461-464,542-559 · createChildSubagentChatWithOptions, awaitSubagentCompletion].
    - `latestSubagentAssistantMessage` loads the entire child history (`AfterID: 0`, unpaginated) on completion [E: coderd/x/chatd/subagent_operations.go:634-666 · latestSubagentAssistantMessage].
    - `awaitSubagent` starts desktop recording for `computer_use` children only on wait and leaves it running on timeout or error [E: coderd/x/chatd/subagent_operations.go:51-97 · awaitSubagent]; if the parent never waits again (crash/interrupt/abandon), the recording is never stopped by `awaitSubagent`.

12. **Anthropic thinking-binding middleware limitations:**
    - `thinkingDropBlockModel` wraps only `Stream` (leaving embedded `Generate` unwrapped), yields `StreamPartTypeWarnings` before detecting a retryable error (risking duplicate warnings on retry), and relies on hardcoded model substring heuristics (`"claude-mythos-preview"`, `"claude-mythos"`, `"claude-fable"`) in `anthropicThinkingOmitted` [E: coderd/x/chatd/thinking_binding.go:99-157,201-211 · thinkingDropBlockModel.Stream, anthropicThinkingOmitted].

### Architecture Drift against `coderd/x/chatd/ARCHITECTURE.md`

- **Project memory architecture TODOs:** `turn_environment.go` already registers `consolidate_memory` and omits the live memory index from the system prompt and `read_memory` tool description [E: coderd/x/chatd/turn_environment.go:695-699,824-826 · buildTurnEnvironment] [E: coderd/x/chatd/turn_environment_internal_test.go:565-583 · TestBuildTurnEnvironmentMemory], while `coderd/x/chatd/ARCHITECTURE.md` lines 1172-1174 and 1185-1190 still carry inline `TODO(f0ssel)` notes and old descriptions.
- **Paused-queue states (`I1P`, `A1P`) and caller-supplied tool disablement:** `coderd/x/chatd/ARCHITECTURE.md` lines 1304 and 1316 describe the interrupt and dynamic-tools-timeout goroutines as handling `I0`/`I1` and `A0`/`A1` (omitting `I1P` and `A1P`), and omit `StartRequiresActionTimeout`'s immediate cancellation when `disableCallerSuppliedTools` is enabled [E: coderd/x/chatd/tasks.go:394-398 · StartRequiresActionTimeout].
- **Undocumented turn features in generation goroutine list:** `coderd/x/chatd/ARCHITECTURE.md` lines 1168-1181 omit ACP subagents (`acp_spawn_agent` etc.), the `advisor` tool, and deferred MCP tool search (`find_tools`), all implemented in `buildTurnEnvironment` [E: coderd/x/chatd/turn_environment.go:293-325,744-747,827-839,938-980,2618 · buildTurnEnvironment, appendRootChatTools].

### Test Gaps

- No test verifies `UserPromptSubmit` hook prompt rewriting with `type="computer_use"` (which would catch the system-prompt leak) [E: coderd/x/chatd/subagent_internal_test.go:269-464 · TestCreateChildSubagentChatDispatchesUserPromptSubmit].
- No tests cover `committedStateAfterUpdateError` recovery in `StartInterrupt`/`cancelRequiresAction`, `publishWatchWithRetry` timeout behavior, or clock skew in `StartRequiresActionTimeout` [E: coderd/x/chatd/tasks_test.go:238-397,1175-1261].
- No test covers malformed or non-object JSON in `validateOverriddenToolInputs` [E: coderd/x/chatd/toolinput_internal_test.go:62-86 · TestValidateOverriddenToolInputs].
- No unit tests exercise `turnWorkspaceContext` concurrent workspace switching, `WasSwitched` rebinding, or `externalAgentPreflightError` directly in `turn_environment_internal_test.go`.
- No test verifies `thinkingDropBlockModel` when warnings precede a binding error or checks `Generate` behavior [E: coderd/x/chatd/thinking_binding_internal_test.go:20-133].

---

## Part 13 of 13 (19 FULL files, 7468 lines)

Pinned source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d`
Shard coverage: 19 files, 7,468 lines read (100% FULL coverage across `chatd` worker/turn tracing, `chatfiles`, `gitsync`, `googleopenai`, and `skills`).

## Summary & Key Findings

### Security, RBAC, and Tenant Isolation

1. **HIGH (Cross-Tenant / Workspace-Boundary IDOR in `gitsync.Worker.MarkStale`)**: When `p.ChatID != uuid.Nil`, `Worker.MarkStale` loads the chat by ID and upserts `(GitRemoteOrigin, GitBranch)` onto `rootChatID(chat)` without checking that `chat.WorkspaceID` matches `p.WorkspaceID` `[E: coderd/x/gitsync/worker.go:305-328 · Worker.MarkStale]`. Although the comment asserts `ChatID` is a trusted data flow from `chatd` via the workspace agent, workspace agents run untrusted user code and are called via workspace-agent handlers. Any workload in Workspace A that supplies another user's `ChatID` can overwrite/inject git refs on the victim's chat, emit `publishDiffStatusChangeFn` events to the victim's UI, and cause `Worker.tick` to fetch attacker-controlled origins/branches using the victim's (`row.OwnerID`) external-auth git token `[E: coderd/x/gitsync/worker.go:199-207 · Worker.tick]`. This path also skips the `archived=false` filtering applied by the broadcast path `[E: coderd/x/gitsync/worker.go:330-334 · Worker.MarkStale]`.
2. **MEDIUM (Case-Sensitive Credential Stripping in `gitsync`)**: `originCredentials` uses the case-sensitive regex `^(https?://)[^/]*@` `[E: coderd/x/gitsync/worker.go:384-388 · originCredentials]`. Mixed-case or uppercase URL schemes (for example `HTTPS://user:token@github.com/org/repo.git`) bypass stripping in `Worker.MarkStale` and persist raw credentials in `chat_diff_statuses.git_remote_origin` `[E: coderd/x/gitsync/worker.go:310 · Worker.MarkStale]`.
3. **MEDIUM (Malformed SVG Media-Type Bypass in `chatfiles.IsRasterImageMediaType`)**: `BaseMediaType` falls back to returning the raw input string when `mime.ParseMediaType` fails `[E: coderd/x/chatfiles/mime.go:57-62 · BaseMediaType]`. Because `IsRasterImageMediaType` checks `strings.HasPrefix(BaseMediaType(mediaType), "image/") && !IsTextAttachmentMediaType(mediaType)` `[E: coderd/x/chatfiles/mime.go:131-133 · IsRasterImageMediaType]` and `IsTextAttachmentMediaType` matches exact `"image/svg+xml"` `[E: coderd/x/chatfiles/mime.go:115-125 · IsTextAttachmentMediaType]`, a malformed SVG media type from tool output (such as `"image/svg+xml; bogus"` or `"image/svg+xml;"`) returns `true` for `IsRasterImageMediaType` instead of being treated as non-raster/invalid.
4. **LOW (Unvalidated `chatID` Path Join in `chatfiles`)**: `WorkspaceChatDir` and `WorkspaceUploadDir` join a raw `chatID string` directly with `filepath.Join(homeDir, WorkspaceChatsDir, chatID)` without verifying `chatID` is a single safe path segment or UUID, relying entirely on callers to prevent path traversal `[E: coderd/x/chatfiles/workspace.go:106-113 · WorkspaceChatDir]`.

### Bugs, Concurrency, and Reliability

5. **HIGH (`gitsync` Rate-Limit Backoff Ignored End-to-End and Narrowly Scoped)**:
   - `Refresher.Refresh` carefully wraps `*gitprovider.RateLimitError` (containing `RetryAfter`) in `ErrRateLimitSkipped` `[E: coderd/x/gitsync/gitsync.go:250-267 · Refresher.Refresh]`, but `Worker.tick` never unwraps `*gitprovider.RateLimitError` and always backs off by `DiffStatusTTL` (120s) for non-`ErrNoTokenAvailable` errors `[E: coderd/x/gitsync/worker.go:223-248 · Worker.tick]`.
   - `Refresher.Refresh` scopes `rateLimitErr` per `groupKey{ownerID, origin}` (full repository URL) rather than per `(ownerID, provider)` `[E: coderd/x/gitsync/gitsync.go:120-123 · groupKey]`, `[E: coderd/x/gitsync/gitsync.go:203-256 · Refresher.Refresh]`. When one user has multiple repositories on the same provider, hitting the provider rate limit on one repository does not skip the remaining repositories in the batch.
   - `Refresher.refreshOne` does not fall back to `resolveByBranch()` when fetching a stored PR URL fails (for example, a deleted PR returning 404); fallback only runs after a successful status fetch with a mismatched `HeadBranch` `[E: coderd/x/gitsync/gitsync.go:298-342 · Refresher.refreshOne]`.
6. **MEDIUM (Transaction-Retry State Bug in `chatd` Acquisition)**: In `chatWorker.acquireCandidate`, `var takenOver bool` is declared outside `machine.Update(...)` and set to `true` when a stale lease is observed, but never reset to `false` at the top of the transaction callback `[E: coderd/x/chatd/worker.go:242-296 · chatWorker.acquireCandidate]`. If `machine.Update` retries the callback after a serialization error and the chat became unowned on retry, `takenOver` remains `true`, suppressing the `acquisition` stage span on the spawned runner.
7. **MEDIUM (Cross-Pool Candidate Starvation in `chatd` Acquisition)**: `chatWorker.acquireOnce` fetches `LimitCount: w.opts.AcquisitionBatchSize * 2` to prevent a full root or subagent pool from hiding candidates in the other pool `[E: coderd/x/chatd/worker.go:168-214 · chatWorker.acquireOnce]`. If the saturated pool has at least `2 * AcquisitionBatchSize` unowned runnable rows ahead of the other pool, the non-saturated pool is still starved. Additionally, a panic inside `manager.Spawn` is caught by `acquireCandidateSafely` without calling `abandonAcquiredChat`, leaving the acquired lease stranded until heartbeat expiry `[E: coderd/x/chatd/worker.go:221-233 · chatWorker.acquireCandidateSafely]`, `[E: coderd/x/chatd/worker.go:306-311 · chatWorker.acquireCandidate]`.
8. **MEDIUM (Unbounded Body Read & Non-Streaming Filter Gap in `googleopenai/thoughts.go`)**:
   - `RewriteThoughtResponse` reads the entire `application/json` response body with unbounded `io.ReadAll(resp.Body)` and performs case-sensitive `strings.HasPrefix` matching on `Content-Type` (`"text/event-stream"`, `"application/json"`) `[E: coderd/x/googleopenai/thoughts.go:31-57 · RewriteThoughtResponse]`.
   - `functionCallFilterErrorPayload` is only wired into the SSE streaming path (`thoughtStreamBody.rewriteLine`), leaving non-streaming JSON completions with `finish_reason: "function_call_filter: ..."` silently accepted as empty completions `[E: coderd/x/googleopenai/thoughts.go:66-99 · RewriteThoughtCompletion]`, `[E: coderd/x/googleopenai/thoughts.go:149-151 · thoughtStreamBody.rewriteLine]`.
   - `thoughtStreamBody.rewriteLine` strictly requires `"data: "` with a space (`streamDataPrefix`), skipping valid SSE `"data:{...}"` lines, and reads lines via unbounded `bufio.Reader.ReadBytes('\n')` `[E: coderd/x/googleopenai/thoughts.go:114-140 · thoughtStreamBody.Read]`.
9. **LOW (`skills` Name Validation & Duplicate Source Edge Cases)**: `MergeSkills` assumes caller-provided skill names contain no `/` `[E: coderd/x/skills/skills.go:153-191 · MergeSkills]`. A workspace skill whose name contains `/` can collide with another source's qualified alias (`<source>/<name>`), causing `Lookup` to return the wrong entry based on slice order `[E: coderd/x/skills/skills.go:196-224 · Lookup]`. Passing two `SourceSkills` with the same `Source` and overlapping names produces duplicate qualified aliases.

### Chatd State-Machine & Architecture Drift (`coderd/x/chatd/ARCHITECTURE.md`)

10. **Turn Span Outcome Error Propagation**: `ARCHITECTURE.md` specifies that only an `error` turn's span ends with an error status while `completed`, `interrupted`, and `abandoned` turns leave status unset `[E: coderd/x/chatd/ARCHITECTURE.md:1031]`. In `runnerTurnSpan.emitIfReleasedLocked`, `End(err)` stores `turn.closeErr = err`, which is passed to `turn.span.EndTurn(outcome, err, turn.endAt)` for both `TurnOutcomeCompleted` and `TurnOutcomeAbandoned` turns when `turn.outcome == ""` `[E: coderd/x/chatd/turn_trace.go:223-241 · runnerTurnSpan.End]`, `[E: coderd/x/chatd/turn_trace.go:265-280 · runnerTurnSpan.emitIfReleasedLocked]`.
11. **Future Trigger Clock Skew & Silent Parse Errors in `turn_trace.go`**: `runnerTurnSpan.startLocked` records `t.lastAnchorAt = startAt` and emits `StageAcquisition(startAt, Now())` without clamping future `triggerAt` timestamps; a future DB timestamp can cause an inverted acquisition window and trigger `StageAnomalyStaleAnchor` on subsequent valid turns `[E: coderd/x/chatd/turn_trace.go:94-134 · runnerTurnSpan.Ensure]`. Also `triggerMessageTime` silently ignores `chatprompt.ParseContent` errors when scanning dynamic tool results `[E: coderd/x/chatd/turn_trace.go:284-310 · triggerMessageTime]`.
12. **Minor Doc Coverage Note for `worker.go`**: `chatWorker.Start` runs `acquisitionLoop`, `archiveLoop`, and optional `capacityMetricsLoop`, and integrates `AgentCapacityLimiter.Admit` with `leaseStaleUnderAdmissionLock` `[E: coderd/x/chatd/worker.go:46-101 · chatWorker.Start]`, `[E: coderd/x/chatd/worker.go:273-295 · chatWorker.acquireCandidate]`, matching the acquisition and capacity-lock design in `ARCHITECTURE.md` `[E: coderd/x/chatd/ARCHITECTURE.md:859-878]`.

### Test Gaps & Minor Nits

13. **Test Coverage Gaps**:
    - `coderd/x/chatd/worker_internal_test.go`: No tests for `acquireCandidateSafely` panic recovery, `abandonAcquiredChat` on `manager.Spawn` failure, `leaseStaleUnderAdmissionLock` aborting takeover on concurrent renewal, or root vs. subagent pool capacity refusal `[E: coderd/x/chatd/worker.go:181-233,273-359 · chatWorker.acquireOnce]`.
    - `coderd/x/gitsync/worker_test.go`: No tests for `clearStalePR` (`ErrStalePullRequest` handling in `Worker.tick`), rate-limit backoff behavior, uppercase `HTTPS://` credential stripping, or workspace-ownership enforcement on `MarkStale` `[E: coderd/x/gitsync/worker.go:215-248,310-328,425-441 · Worker.tick]`.
    - `coderd/x/googleopenai/thoughts_test.go`: No tests for `errorReader` propagation, non-200 HTTP responses, `Content-Type` with charset parameters, or multi-choice responses `[E: coderd/x/googleopenai/thoughts.go:31-62 · RewriteThoughtResponse]`.
    - `coderd/x/chatfiles/mime_test.go`: No tests for `AllowedPromptInputMediaTypesString`, malformed media types passed to `IsRasterImageMediaType`, or `PrepareStoredFile` empty `detectName` fallback `[E: coderd/x/chatfiles/mime.go:88-90,131-133,152-161 · PrepareStoredFile]`.
    - Minor nits: `gitsync.WorkerOption` has no exported option constructors `[E: coderd/x/gitsync/worker.go:101-128 · NewWorker]`, and `Worker.markStaleSingle` omits `.UTC()` on `StaleAt` `[E: coderd/x/gitsync/worker.go:402 · Worker.markStaleSingle]`.

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `coderd/x/agenthooks/dispatch/dispatcher.go` | 777 | 777 | SOURCE | FULL |  |
| `coderd/x/agenthooks/dispatch/dispatcher_internal_test.go` | 830 | 830 | SOURCE | FULL |  |
| `coderd/x/chatd/ARCHITECTURE.md` | 1756 | 1756 | SOURCE | FULL |  |
| `coderd/x/chatd/acp.go` | 280 | 280 | SOURCE | FULL |  |
| `coderd/x/chatd/acp_internal_test.go` | 744 | 744 | SOURCE | FULL |  |
| `coderd/x/chatd/acp_schema.go` | 96 | 96 | SOURCE | FULL |  |
| `coderd/x/chatd/acp_transcript.go` | 252 | 252 | SOURCE | FULL |  |
| `coderd/x/chatd/acp_wait.go` | 234 | 234 | SOURCE | FULL |  |
| `coderd/x/chatd/active_turn_debug.go` | 265 | 265 | SOURCE | FULL |  |
| `coderd/x/chatd/active_turn_debug_internal_test.go` | 389 | 389 | SOURCE | FULL |  |
| `coderd/x/chatd/advisor_internal_test.go` | 598 | 598 | SOURCE | FULL |  |
| `coderd/x/chatd/agentadmission.go` | 99 | 99 | SOURCE | FULL |  |
| `coderd/x/chatd/agentadmission_internal_test.go` | 531 | 531 | SOURCE | FULL |  |
| `coderd/x/chatd/agentcapacity_regression_internal_test.go` | 566 | 566 | SOURCE | FULL |  |
| `coderd/x/chatd/agentcapacitylimiter_internal_test.go` | 270 | 270 | SOURCE | FULL |  |
| `coderd/x/chatd/agentselect/agentselect.go` | 92 | 92 | SOURCE | FULL |  |
| `coderd/x/chatd/agentselect/agentselect_test.go` | 231 | 231 | SOURCE | FULL |  |
| `coderd/x/chatd/attempt.go` | 53 | 53 | SOURCE | FULL |  |
| `coderd/x/chatd/auto_archive.go` | 330 | 330 | SOURCE | FULL |  |
| `coderd/x/chatd/auto_archive_internal_test.go` | 840 | 840 | SOURCE | FULL |  |
| `coderd/x/chatd/auto_archive_recheck_internal_test.go` | 275 | 275 | SOURCE | FULL |  |
| `coderd/x/chatd/capacity.go` | 85 | 85 | SOURCE | FULL |  |
| `coderd/x/chatd/chat_mutations.go` | 1057 | 1057 | SOURCE | FULL |  |
| `coderd/x/chatd/chat_mutations_internal_test.go` | 101 | 101 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/guidance.go` | 28 | 28 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/handoff.go` | 297 | 297 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/runner.go` | 179 | 179 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/runner_test.go` | 914 | 914 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/runtime.go` | 146 | 146 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/tool.go` | 107 | 107 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/tool_test.go` | 605 | 605 | SOURCE | FULL |  |
| `coderd/x/chatd/chatadvisor/types.go` | 27 | 27 | SOURCE | FULL |  |
| `coderd/x/chatd/chatd.go` | 2969 | 2969 | SOURCE | FULL |  |
| `coderd/x/chatd/chatd_debug.go` | 107 | 107 | SOURCE | FULL |  |
| `coderd/x/chatd/chatd_helpers_test.go` | 224 | 224 | SOURCE | FULL |  |
| `coderd/x/chatd/chatd_internal_test.go` | 4165 | 4165 | SOURCE | FULL |  |
| `coderd/x/chatd/chatd_retry_test.go` | 339 | 339 | SOURCE | FULL |  |
| `coderd/x/chatd/chatd_test.go` | 15068 | 15068 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/bench_internal_test.go` | 345 | 345 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/context.go` | 48 | 48 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/context_internal_test.go` | 21 | 21 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/context_test.go` | 49 | 49 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/export_test.go` | 23 | 23 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/model.go` | 1185 | 1185 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/model_coverage_internal_test.go` | 337 | 337 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/model_internal_test.go` | 1262 | 1262 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/model_normalization_internal_test.go` | 474 | 474 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/recorder.go` | 267 | 267 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/recorder_internal_test.go` | 143 | 143 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/redaction.go` | 297 | 297 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/redaction_test.go` | 357 | 357 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/reuse_step_internal_test.go` | 77 | 77 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/service.go` | 682 | 682 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/service_test.go` | 1142 | 1142 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/stubs_internal_test.go` | 18 | 18 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/summary.go` | 200 | 200 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/summary_internal_test.go` | 152 | 152 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/summary_test.go` | 159 | 159 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/transport.go` | 569 | 569 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/transport_internal_test.go` | 1485 | 1485 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/types.go` | 127 | 127 | SOURCE | FULL |  |
| `coderd/x/chatd/chatdebug/types_test.go` | 54 | 54 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/classify.go` | 459 | 459 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/classify_test.go` | 1828 | 1828 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/diagnostic.go` | 58 | 58 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/diagnostic_test.go` | 67 | 67 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/export_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/message.go` | 172 | 172 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/message_test.go` | 121 | 121 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/payload.go` | 40 | 40 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/payload_test.go` | 94 | 94 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/provider_error.go` | 188 | 188 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/signals.go` | 144 | 144 | SOURCE | FULL |  |
| `coderd/x/chatd/chaterror/signals_test.go` | 72 | 72 | SOURCE | FULL |  |
| `coderd/x/chatd/chatfile_internal_test.go` | 313 | 313 | SOURCE | FULL |  |
| `coderd/x/chatd/chathooks/effects.go` | 202 | 202 | SOURCE | FULL |  |
| `coderd/x/chatd/chathooks/errors.go` | 125 | 125 | SOURCE | FULL |  |
| `coderd/x/chatd/chathooks/hooks_internal_test.go` | 368 | 368 | SOURCE | FULL |  |
| `coderd/x/chatd/chathooks/tooluse.go` | 206 | 206 | SOURCE | FULL |  |
| `coderd/x/chatd/chathooks/trigger.go` | 229 | 229 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/chatloop.go` | 2063 | 2063 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/chatloop_internal_test.go` | 233 | 233 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/chatloop_run_internal_test.go` | 1627 | 1627 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/compaction.go` | 755 | 755 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/compaction_internal_test.go` | 1450 | 1450 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/contentfilter_internal_test.go` | 191 | 191 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/contextlimit_internal_test.go` | 417 | 417 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/metrics.go` | 389 | 389 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/metrics_internal_test.go` | 77 | 77 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/metrics_test.go` | 605 | 605 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/nooutput_internal_test.go` | 231 | 231 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/prompt_caching_internal_test.go` | 172 | 172 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/publish_context.go` | 32 | 32 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/publish_context_internal_test.go` | 60 | 60 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/runtime_test.go` | 617 | 617 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/stage.go` | 409 | 409 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/stage_internal_test.go` | 652 | 652 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/stage_test.go` | 762 | 762 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/tool_definitions.go` | 49 | 49 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/tool_definitions_internal_test.go` | 96 | 96 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/tooltruncate.go` | 107 | 107 | SOURCE | FULL |  |
| `coderd/x/chatd/chatloop/tooltruncate_internal_test.go` | 105 | 105 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/computeruse/computeruse.go` | 488 | 488 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/computeruse/computeruse_test.go` | 191 | 191 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/options.go` | 185 | 185 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/options_test.go` | 384 | 384 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/reasoning_mode.go` | 41 | 41 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/reasoning_mode_test.go` | 56 | 56 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/tools.go` | 29 | 29 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/tools_test.go` | 116 | 116 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/transport.go` | 74 | 74 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/transport_parity_test.go` | 115 | 115 | SOURCE | FULL |  |
| `coderd/x/chatd/chatopenai/transport_test.go` | 79 | 79 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/chatprompt.go` | 1795 | 1795 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/chatprompt_test.go` | 2781 | 2781 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/export_test.go` | 32 | 32 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/file_inline_test.go` | 192 | 192 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/nul_coverage_test.go` | 308 | 308 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/title.go` | 126 | 126 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/title_test.go` | 299 | 299 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprompt/workspace_file_part_test.go` | 107 | 107 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/chatprovider.go` | 890 | 890 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/chatprovider_test.go` | 1242 | 1242 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/file_parts_test.go` | 135 | 135 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/google_compat_thinking.go` | 172 | 172 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/google_compat_thinking_internal_test.go` | 241 | 241 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/model.go` | 60 | 60 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/model_test.go` | 103 | 103 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/openai_compat_patches.go` | 149 | 149 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/openai_compat_patches_internal_test.go` | 156 | 156 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/openai_compat_patches_test.go` | 393 | 393 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/reasoningeffort.go` | 359 | 359 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/reasoningeffort_internal_test.go` | 348 | 348 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/reasoningeffort_test.go` | 83 | 83 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/responses_api_test.go` | 404 | 404 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/useragent.go` | 19 | 19 | SOURCE | FULL |  |
| `coderd/x/chatd/chatprovider/useragent_test.go` | 68 | 68 | SOURCE | FULL |  |
| `coderd/x/chatd/chatretry/chatretry.go` | 146 | 146 | SOURCE | FULL |  |
| `coderd/x/chatd/chatretry/chatretry_test.go` | 435 | 435 | SOURCE | FULL |  |
| `coderd/x/chatd/chatretry/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatsanitize/anthropic.go` | 1170 | 1170 | SOURCE | FULL |  |
| `coderd/x/chatd/chatsanitize/anthropic_guard_test.go` | 319 | 319 | SOURCE | FULL |  |
| `coderd/x/chatd/chatsanitize/anthropic_internal_test.go` | 29 | 29 | SOURCE | FULL |  |
| `coderd/x/chatd/chatsanitize/anthropic_test.go` | 1641 | 1641 | SOURCE | FULL |  |
| `coderd/x/chatd/chatsanitize/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatsanitize/openai.go` | 22 | 22 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/clear_context_test.go` | 30 | 30 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/concurrency_test.go` | 275 | 275 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/doc.go` | 31 | 31 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/editing_test.go` | 200 | 200 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/errors.go` | 174 | 174 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/export_test.go` | 134 | 134 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/family.go` | 246 | 246 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/family_test.go` | 433 | 433 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/files.go` | 42 | 42 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/files_test.go` | 64 | 64 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/helpers_test.go` | 113 | 113 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/inlinemcpservers.go` | 67 | 67 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/inlinemcpservers_test.go` | 66 | 66 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/interrupt_unowned_test.go` | 425 | 425 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/machine.go` | 281 | 281 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/machine_test.go` | 330 | 330 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/messages.go` | 126 | 126 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/notify.go` | 144 | 144 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/notify_integration_test.go` | 334 | 334 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/notify_internal_test.go` | 117 | 117 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/queue_client_order_test.go` | 103 | 103 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/queued_message_link_test.go` | 139 | 139 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/request_compaction_test.go` | 287 | 287 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/state.go` | 178 | 178 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/state_internal_test.go` | 189 | 189 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/synthetic_cancellation_test.go` | 537 | 537 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/synthetics.go` | 182 | 182 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/toolresults.go` | 29 | 29 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/toolresults_test.go` | 85 | 85 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/transition.go` | 226 | 226 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/transitions.go` | 1979 | 1979 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/transitions_helpers_test.go` | 957 | 957 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/transitions_matrix_editing_test.go` | 322 | 322 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/transitions_matrix_test.go` | 2231 | 2231 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/transitions_test.go` | 1063 | 1063 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate/trigger_test.go` | 755 | 755 | SOURCE | FULL |  |
| `coderd/x/chatd/chatstate_bridge.go` | 55 | 55 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/anthropic.go` | 600 | 600 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/anthropic_test.go` | 274 | 274 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/errors.go` | 65 | 65 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/fakemodel.go` | 52 | 52 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/mock_aibridge_transport.go` | 125 | 125 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/openai.go` | 1110 | 1110 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/openai_responses_validation.go` | 205 | 205 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/openai_responses_validation_test.go` | 119 | 119 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/openai_test.go` | 309 | 309 | SOURCE | FULL |  |
| `coderd/x/chatd/chattest/response_shape_test.go` | 77 | 77 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/askuserquestion.go` | 153 | 153 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/askuserquestion_internal_test.go` | 141 | 141 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/attachfile.go` | 78 | 78 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/attachfile_test.go` | 290 | 290 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/attachment.go` | 171 | 171 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/chattool.go` | 193 | 193 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/computeruse.go` | 492 | 492 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/computeruse_test.go` | 1407 | 1407 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/createworkspace.go` | 753 | 753 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/createworkspace_internal_test.go` | 2437 | 2437 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/createworkspace_test.go` | 112 | 112 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/editfiles.go` | 110 | 110 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/editfiles_test.go` | 668 | 668 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/execute.go` | 223 | 223 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/execute_internal_test.go` | 100 | 100 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/execute_test.go` | 836 | 836 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/external_agents.go` | 47 | 47 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/findtools.go` | 757 | 757 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/findtools_internal_test.go` | 667 | 667 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/listtemplates.go` | 443 | 443 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/listtemplates_internal_test.go` | 207 | 207 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/listtemplates_test.go` | 1108 | 1108 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/mcpworkspace.go` | 241 | 241 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/mcpworkspace_test.go` | 307 | 307 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/memory.go` | 594 | 594 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/memory_test.go` | 363 | 363 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/planpath.go` | 110 | 110 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/planpath_helpers_test.go` | 19 | 19 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/planpath_internal_test.go` | 132 | 132 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/planpath_test.go` | 219 | 219 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/planpathmessage.go` | 62 | 62 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/planpathresolve.go` | 42 | 42 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/proposeplan.go` | 127 | 127 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/proposeplan_test.go` | 654 | 654 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/quotaerror.go` | 192 | 192 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/readfile.go` | 49 | 49 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/readme.go` | 82 | 82 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/readme_internal_test.go` | 204 | 204 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/readtemplate.go` | 470 | 470 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/readtemplate_test.go` | 712 | 712 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/skill.go` | 605 | 605 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/skill_test.go` | 1063 | 1063 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/startworkspace.go` | 303 | 303 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/startworkspace_test.go` | 1091 | 1091 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/stopworkspace.go` | 190 | 190 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/stopworkspace_test.go` | 514 | 514 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/toolcall.go` | 105 | 105 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/toolcall_test.go` | 48 | 48 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/userresult.go` | 33 | 33 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/writefile.go` | 96 | 96 | SOURCE | FULL |  |
| `coderd/x/chatd/chattool/writefile_test.go` | 434 | 434 | SOURCE | FULL |  |
| `coderd/x/chatd/chatutil/chatutil.go` | 28 | 28 | SOURCE | FULL |  |
| `coderd/x/chatd/chatutil/chatutil_test.go` | 79 | 79 | SOURCE | FULL |  |
| `coderd/x/chatd/compaction_hooks_test.go` | 335 | 335 | SOURCE | FULL |  |
| `coderd/x/chatd/compaction_sanitize.go` | 223 | 223 | SOURCE | FULL |  |
| `coderd/x/chatd/compaction_sanitize_internal_test.go` | 281 | 281 | SOURCE | FULL |  |
| `coderd/x/chatd/computer_use.go` | 225 | 225 | SOURCE | FULL |  |
| `coderd/x/chatd/configcache.go` | 339 | 339 | SOURCE | FULL |  |
| `coderd/x/chatd/configcache_internal_test.go` | 896 | 896 | SOURCE | FULL |  |
| `coderd/x/chatd/context_hydration.go` | 291 | 291 | SOURCE | FULL |  |
| `coderd/x/chatd/context_hydration_internal_test.go` | 272 | 272 | SOURCE | FULL |  |
| `coderd/x/chatd/context_integration_test.go` | 823 | 823 | SOURCE | FULL |  |
| `coderd/x/chatd/context_prompt.go` | 437 | 437 | SOURCE | FULL |  |
| `coderd/x/chatd/context_prompt_internal_test.go` | 926 | 926 | SOURCE | FULL |  |
| `coderd/x/chatd/context_rebind_internal_test.go` | 366 | 366 | SOURCE | FULL |  |
| `coderd/x/chatd/create_hooks_test.go` | 239 | 239 | SOURCE | FULL |  |
| `coderd/x/chatd/dialvalidation.go` | 198 | 198 | SOURCE | FULL |  |
| `coderd/x/chatd/dialvalidation_internal_test.go` | 646 | 646 | SOURCE | FULL |  |
| `coderd/x/chatd/docs.go` | 36 | 36 | GENERATED | STRUCTURED | Generated artifact by filename/generator marker (STRICT_EVERY_LINE=false); Generator: Code generator; latest commit: 13bf0e11f1 docs(coderd/x/chatd): define AI provider glossary (#25411) |
| `coderd/x/chatd/dynamictool.go` | 91 | 91 | SOURCE | FULL |  |
| `coderd/x/chatd/dynamictool_internal_test.go` | 114 | 114 | SOURCE | FULL |  |
| `coderd/x/chatd/encrypted_reasoning_fallback.go` | 84 | 84 | SOURCE | FULL |  |
| `coderd/x/chatd/export_test.go` | 23 | 23 | SOURCE | FULL |  |
| `coderd/x/chatd/forced_mcp_test.go` | 336 | 336 | SOURCE | FULL |  |
| `coderd/x/chatd/generation.go` | 1893 | 1893 | SOURCE | FULL |  |
| `coderd/x/chatd/generation_internal_test.go` | 193 | 193 | SOURCE | FULL |  |
| `coderd/x/chatd/generation_retry_internal_test.go` | 181 | 181 | SOURCE | FULL |  |
| `coderd/x/chatd/helpers_test.go` | 614 | 614 | SOURCE | FULL |  |
| `coderd/x/chatd/hook_server.go` | 186 | 186 | SOURCE | FULL |  |
| `coderd/x/chatd/hooks_internal_test.go` | 157 | 157 | SOURCE | FULL |  |
| `coderd/x/chatd/hooks_test.go` | 955 | 955 | SOURCE | FULL |  |
| `coderd/x/chatd/inline_mcp_servers.go` | 68 | 68 | SOURCE | FULL |  |
| `coderd/x/chatd/inline_mcp_servers_internal_test.go` | 104 | 104 | SOURCE | FULL |  |
| `coderd/x/chatd/inline_mcp_servers_test.go` | 515 | 515 | SOURCE | FULL |  |
| `coderd/x/chatd/instruction.go` | 54 | 54 | SOURCE | FULL |  |
| `coderd/x/chatd/instruction_internal_test.go` | 393 | 393 | SOURCE | FULL |  |
| `coderd/x/chatd/integration_responses_test.go` | 1081 | 1081 | SOURCE | FULL |  |
| `coderd/x/chatd/integration_test.go` | 622 | 622 | SOURCE | FULL |  |
| `coderd/x/chatd/internal_mcp_servers.go` | 76 | 76 | SOURCE | FULL |  |
| `coderd/x/chatd/internal_mcp_servers_internal_test.go` | 84 | 84 | SOURCE | FULL |  |
| `coderd/x/chatd/limits.go` | 52 | 52 | SOURCE | FULL |  |
| `coderd/x/chatd/limits_internal_test.go` | 31 | 31 | SOURCE | FULL |  |
| `coderd/x/chatd/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/mcp_refresh_internal_test.go` | 334 | 334 | SOURCE | FULL |  |
| `coderd/x/chatd/mcp_tool_search.go` | 376 | 376 | SOURCE | FULL |  |
| `coderd/x/chatd/mcp_tool_search_internal_test.go` | 470 | 470 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/coder_headers_test.go` | 501 | 501 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/export_test.go` | 90 | 90 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/http_client_test.go` | 17 | 17 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/inline_test.go` | 592 | 592 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/inprocess_test.go` | 63 | 63 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/mcpclient.go` | 1794 | 1794 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/mcpclient_connect_test.go` | 324 | 324 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/mcpclient_test.go` | 1787 | 1787 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/mcphttpclient.go` | 244 | 244 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/mcphttpclient_internal_test.go` | 308 | 308 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/refresh_test.go` | 286 | 286 | SOURCE | FULL |  |
| `coderd/x/chatd/mcpclient/revoke_test.go` | 444 | 444 | SOURCE | FULL |  |
| `coderd/x/chatd/memory.go` | 191 | 191 | SOURCE | FULL |  |
| `coderd/x/chatd/memory_index_test.go` | 236 | 236 | SOURCE | FULL |  |
| `coderd/x/chatd/memory_internal_test.go` | 250 | 250 | SOURCE | FULL |  |
| `coderd/x/chatd/message_conversion.go` | 1267 | 1267 | SOURCE | FULL |  |
| `coderd/x/chatd/message_conversion_internal_test.go` | 341 | 341 | SOURCE | FULL |  |
| `coderd/x/chatd/message_conversion_test.go` | 1807 | 1807 | SOURCE | FULL |  |
| `coderd/x/chatd/messagepartbuffer/export_test.go` | 9 | 9 | SOURCE | FULL |  |
| `coderd/x/chatd/messagepartbuffer/main_test.go` | 13 | 13 | SOURCE | FULL |  |
| `coderd/x/chatd/messagepartbuffer/message_part_buffer.go` | 664 | 664 | SOURCE | FULL |  |
| `coderd/x/chatd/messagepartbuffer/message_part_buffer_test.go` | 523 | 523 | SOURCE | FULL |  |
| `coderd/x/chatd/model_override.go` | 200 | 200 | SOURCE | FULL |  |
| `coderd/x/chatd/model_override_internal_test.go` | 221 | 221 | SOURCE | FULL |  |
| `coderd/x/chatd/model_routing_aibridge.go` | 472 | 472 | SOURCE | FULL |  |
| `coderd/x/chatd/model_routing_internal_test.go` | 1104 | 1104 | SOURCE | FULL |  |
| `coderd/x/chatd/modelcall.go` | 274 | 274 | SOURCE | FULL |  |
| `coderd/x/chatd/modelcall_internal_test.go` | 198 | 198 | SOURCE | FULL |  |
| `coderd/x/chatd/options.go` | 295 | 295 | SOURCE | FULL |  |
| `coderd/x/chatd/organization_skills_test.go` | 355 | 355 | SOURCE | FULL |  |
| `coderd/x/chatd/post_tool_use_test.go` | 606 | 606 | SOURCE | FULL |  |
| `coderd/x/chatd/pre_tool_use_test.go` | 1329 | 1329 | SOURCE | FULL |  |
| `coderd/x/chatd/project_instructions.go` | 91 | 91 | SOURCE | FULL |  |
| `coderd/x/chatd/project_instructions_internal_test.go` | 166 | 166 | SOURCE | FULL |  |
| `coderd/x/chatd/project_skills_test.go` | 189 | 189 | SOURCE | FULL |  |
| `coderd/x/chatd/projects.go` | 61 | 61 | SOURCE | FULL |  |
| `coderd/x/chatd/prompt.go` | 183 | 183 | SOURCE | FULL |  |
| `coderd/x/chatd/provider_switch_sanitize.go` | 256 | 256 | SOURCE | FULL |  |
| `coderd/x/chatd/provider_switch_sanitize_internal_test.go` | 445 | 445 | SOURCE | FULL |  |
| `coderd/x/chatd/quickgen.go` | 1584 | 1584 | SOURCE | FULL |  |
| `coderd/x/chatd/quickgen_debug_internal_test.go` | 205 | 205 | SOURCE | FULL |  |
| `coderd/x/chatd/quickgen_internal_test.go` | 1616 | 1616 | SOURCE | FULL |  |
| `coderd/x/chatd/reasoning_mode_internal_test.go` | 117 | 117 | SOURCE | FULL |  |
| `coderd/x/chatd/recording.go` | 267 | 267 | SOURCE | FULL |  |
| `coderd/x/chatd/recording_internal_test.go` | 1161 | 1161 | SOURCE | FULL |  |
| `coderd/x/chatd/runner.go` | 336 | 336 | SOURCE | FULL |  |
| `coderd/x/chatd/runner_manager.go` | 585 | 585 | SOURCE | FULL |  |
| `coderd/x/chatd/runner_test.go` | 155 | 155 | SOURCE | FULL |  |
| `coderd/x/chatd/skill_invocation.go` | 174 | 174 | SOURCE | FULL |  |
| `coderd/x/chatd/skill_invocation_internal_test.go` | 196 | 196 | SOURCE | FULL |  |
| `coderd/x/chatd/stage_internal_test.go` | 332 | 332 | SOURCE | FULL |  |
| `coderd/x/chatd/stage_metrics_internal_test.go` | 74 | 74 | SOURCE | FULL |  |
| `coderd/x/chatd/stop_test.go` | 181 | 181 | SOURCE | FULL |  |
| `coderd/x/chatd/store_chat_attachment.go` | 105 | 105 | SOURCE | FULL |  |
| `coderd/x/chatd/store_chat_attachment_internal_test.go` | 380 | 380 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_late_part_internal_test.go` | 266 | 266 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_loop.go` | 537 | 537 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_loop_internal_test.go` | 861 | 861 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_parts.go` | 190 | 190 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_parts_dialer.go` | 60 | 60 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_parts_internal_test.go` | 361 | 361 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_parts_transport.go` | 270 | 270 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_relay.go` | 248 | 248 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_relay_internal_test.go` | 25 | 25 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_retry_state_internal_test.go` | 345 | 345 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_subscribe.go` | 255 | 255 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_sync_poller.go` | 166 | 166 | SOURCE | FULL |  |
| `coderd/x/chatd/stream_types.go` | 44 | 44 | SOURCE | FULL |  |
| `coderd/x/chatd/subagent.go` | 797 | 797 | SOURCE | FULL |  |
| `coderd/x/chatd/subagent_archived_root_internal_test.go` | 59 | 59 | SOURCE | FULL |  |
| `coderd/x/chatd/subagent_catalog.go` | 387 | 387 | SOURCE | FULL |  |
| `coderd/x/chatd/subagent_context_internal_test.go` | 152 | 152 | SOURCE | FULL |  |
| `coderd/x/chatd/subagent_internal_test.go` | 4667 | 4667 | SOURCE | FULL |  |
| `coderd/x/chatd/subagent_operations.go` | 740 | 740 | SOURCE | FULL |  |
| `coderd/x/chatd/subagent_test.go` | 73 | 73 | SOURCE | FULL |  |
| `coderd/x/chatd/summarygen_internal_test.go` | 491 | 491 | SOURCE | FULL |  |
| `coderd/x/chatd/synthetickey.go` | 115 | 115 | SOURCE | FULL |  |
| `coderd/x/chatd/synthetickey_internal_test.go` | 289 | 289 | SOURCE | FULL |  |
| `coderd/x/chatd/tasks.go` | 904 | 904 | SOURCE | FULL |  |
| `coderd/x/chatd/tasks_test.go` | 1855 | 1855 | SOURCE | FULL |  |
| `coderd/x/chatd/testhooks.go` | 47 | 47 | SOURCE | FULL |  |
| `coderd/x/chatd/testhooks_internal_test.go` | 39 | 39 | SOURCE | FULL |  |
| `coderd/x/chatd/thinking_binding.go` | 211 | 211 | SOURCE | FULL |  |
| `coderd/x/chatd/thinking_binding_internal_test.go` | 133 | 133 | SOURCE | FULL |  |
| `coderd/x/chatd/thinking_binding_test.go` | 77 | 77 | SOURCE | FULL |  |
| `coderd/x/chatd/title_override_internal_test.go` | 408 | 408 | SOURCE | FULL |  |
| `coderd/x/chatd/tool_media_sanitize.go` | 66 | 66 | SOURCE | FULL |  |
| `coderd/x/chatd/tool_media_sanitize_internal_test.go` | 76 | 76 | SOURCE | FULL |  |
| `coderd/x/chatd/toolinput.go` | 95 | 95 | SOURCE | FULL |  |
| `coderd/x/chatd/toolinput_internal_test.go` | 169 | 169 | SOURCE | FULL |  |
| `coderd/x/chatd/toolschema/toolschema.go` | 147 | 147 | SOURCE | FULL |  |
| `coderd/x/chatd/toolschema/toolschema_test.go` | 261 | 261 | SOURCE | FULL |  |
| `coderd/x/chatd/turn_environment.go` | 2703 | 2703 | SOURCE | FULL |  |
| `coderd/x/chatd/turn_environment_internal_test.go` | 1623 | 1623 | SOURCE | FULL |  |
| `coderd/x/chatd/turn_summary_internal_test.go` | 235 | 235 | SOURCE | FULL |  |
| `coderd/x/chatd/turn_trace.go` | 318 | 318 | SOURCE | FULL |  |
| `coderd/x/chatd/turn_trace_internal_test.go` | 909 | 909 | SOURCE | FULL |  |
| `coderd/x/chatd/worker.go` | 359 | 359 | SOURCE | FULL |  |
| `coderd/x/chatd/worker_internal_test.go` | 434 | 434 | SOURCE | FULL |  |
| `coderd/x/chatfiles/mime.go` | 286 | 286 | SOURCE | FULL |  |
| `coderd/x/chatfiles/mime_test.go` | 413 | 413 | SOURCE | FULL |  |
| `coderd/x/chatfiles/workspace.go` | 147 | 147 | SOURCE | FULL |  |
| `coderd/x/chatfiles/workspace_test.go` | 147 | 147 | SOURCE | FULL |  |
| `coderd/x/gitsync/gitsync.go` | 377 | 377 | SOURCE | FULL |  |
| `coderd/x/gitsync/gitsync_test.go` | 941 | 941 | SOURCE | FULL |  |
| `coderd/x/gitsync/worker.go` | 441 | 441 | SOURCE | FULL |  |
| `coderd/x/gitsync/worker_test.go` | 1299 | 1299 | SOURCE | FULL |  |
| `coderd/x/googleopenai/thought_signature.go` | 145 | 145 | SOURCE | FULL |  |
| `coderd/x/googleopenai/thought_signature_test.go` | 167 | 167 | SOURCE | FULL |  |
| `coderd/x/googleopenai/thoughts.go` | 241 | 241 | SOURCE | FULL |  |
| `coderd/x/googleopenai/thoughts_test.go` | 222 | 222 | SOURCE | FULL |  |
| `coderd/x/skills/doc.go` | 60 | 60 | SOURCE | FULL |  |
| `coderd/x/skills/skills.go` | 241 | 241 | SOURCE | FULL |  |
| `coderd/x/skills/skills_test.go` | 321 | 321 | SOURCE | FULL |  |
