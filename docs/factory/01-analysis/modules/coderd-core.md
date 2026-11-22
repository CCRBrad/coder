# Module Dossier: `coderd-core`

Pack version: 1 | Generated: 2026-11-20T14:57:33-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

Compiled from 17 verified line-by-line shards covering 613 FULL files (244,921 lines).


## Part 1 of 17 (46 FULL files, 15694 lines)

## Summary & Key Findings

Shard `coderd-core__part01of17` covers 46 files (15,694 lines, 100% FULL read) spanning the agent dRPC API (`coderd/agentapi`, `coderd/agentapi/metadatabatcher`, `coderd/agentapi/resourcesmonitor`), agent metric label helpers (`coderd/agentmetrics`), workspace activity bump integration test (`coderd/activitybump_test.go`), and deployment-wide runtime AI provider CRUD/Bedrock resolution/backfill (`coderd/ai_providers*.go`).

### Security, RBAC, and Tenant Isolation Findings

1. **Missing agent ownership check in `ScriptsAPI.ScriptCompleted` (cross-tenant write bypass)** [E: coderd/agentapi/scripts.go:14-89 · ScriptsAPI.ScriptCompleted]: `ScriptsAPI` does not store `AgentID`, takes an untrusted `req.Timing.ScriptId` UUID from the agent, elevates to `dbauthz.AsProvisionerd(ctx)`, and calls `InsertWorkspaceAgentScriptTimings` without verifying that `scriptID` belongs to the calling agent. A compromised workspace agent can inject timing records for any other workspace or organization's script ID. Additionally, `req.Timing.Stage` lacks a `default:` validation branch [E: coderd/agentapi/scripts.go:44-52 · ScriptsAPI.ScriptCompleted], allowing unknown stage values to reach Postgres as an empty enum string.
2. **Missing parent-agent ownership check in `SubAgentAPI.DeleteSubAgent` (intra-owner cross-agent deletion)** [E: coderd/agentapi/subagent.go:354-368 · SubAgentAPI.DeleteSubAgent]: Unlike `CreateSubAgent`'s update path, which verifies `subAgent.ParentID.Valid && subAgent.ParentID.UUID == parentAgent.ID` [E: coderd/agentapi/subagent.go:93-97 · SubAgentAPI.CreateSubAgent], `DeleteSubAgent` elevates via `dbauthz.AsSubAgentAPI(ctx, a.OrganizationID, a.OwnerID)` and deletes any `subAgentID` directly. Any agent owned by the same user in the same organization can delete subagents belonging to a different parent agent or another workspace of that user. The existing test `CannotDeleteOtherAgentsChild` only tests across two different users, missing same-owner cross-agent deletion [E: coderd/agentapi/subagent_test.go:999-1035 · TestSubAgentAPI].
3. **Cross-agent session pollution and unbounded map growth in `BoundaryLogsAPI`** [E: coderd/agentapi/boundary_logs.go:89-103,191-235 · BoundaryLogsAPI.ReportBoundaryLogs]: `ensureSession` treats `UniqueBoundarySessionsPkey` as success without verifying that the existing session row belongs to `a.AgentID` or `a.OwnerID` [E: coderd/agentapi/boundary_logs.go:226-230 · BoundaryLogsAPI.ensureSession]. Another agent passing an existing `session_id` appends logs into that session (even codified in `SameSessionIDDifferentAgents` [E: coderd/agentapi/boundary_logs_test.go:380-459 · TestReportBoundaryLogs]). Moreover, `ensuredSessions` has no size cap or eviction per connection [E: coderd/agentapi/boundary_logs.go:54-55,201-208 · BoundaryLogsAPI.markSessionEnsured], enabling memory growth if a misbehaving agent sends unique UUIDs.
4. **Stale `OwnerID` captured at connection time on prebuild claims** [E: coderd/agentapi/api.go:165-170,264-283,402-409 · New]: Although `startCacheRefreshLoop` periodically refreshes `cachedWorkspaceFields` to pick up prebuild claim ownership changes, `publishWorkspaceUpdate` [E: coderd/agentapi/api.go:402-409 · API.publishWorkspaceUpdate], `SubAgentAPI.OwnerID` [E: coderd/agentapi/api.go:265 · New], and `BoundaryLogsAPI.OwnerID` [E: coderd/agentapi/api.go:279 · New] retain the initial `opts.OwnerID` captured when the agent connected. After a prebuild is claimed, workspace events publish to the prebuild system user channel, `SubAgentAPI` authorizes as the prebuild system user, and boundary logs are attributed to the old owner. Furthermore, `AppsAPI.UpdateAppStatus` returns HTTP 500 `Workspace identity not cached.` for unclaimed prebuilds because `cachedWorkspaceFields` is intentionally left empty [E: coderd/agentapi/apps.go:164-169 · AppsAPI.UpdateAppStatus] [E: coderd/agentapi/api.go:168-170 · New].
5. **AI providers are deployment-wide rather than organization-scoped, and pre-Tx Bedrock resolution runs before type/external-ID validation** [E: coderd/ai_providers.go:35-46,342-395 · aiProvidersUpdate]: Routes live at `/api/v2/ai/providers` with no `organization_id` scoping. In `aiProvidersUpdate`, `resolveBedrockProfiles(ctx, preview)` calls outbound AWS STS/Bedrock before `InTx` validates `errAIProviderBedrockTypeMismatch` [E: coderd/ai_providers.go:378-382 · aiProvidersUpdate], `validateBedrockExternalIDUnchanged` [E: coderd/ai_providers.go:369-371 · aiProvidersUpdate], or generates a missing STS `ExternalID` via `ensureBedrockExternalID` [E: coderd/ai_providers.go:390 · aiProvidersUpdate]. When migrating a non-Bedrock provider to Bedrock with a role ARN, AWS is called before the server-generated external ID is assigned (or with a client-supplied external ID before validation rejects it). In `aiProvidersCreate`, `ensureBedrockExternalID` does not overwrite or reject a non-empty `ExternalID` [E: coderd/ai_providers.go:197,1004-1009 · ensureBedrockExternalID], and Copilot `api_keys` rejection is only enforced in `aiProvidersUpdate` (`errCopilotRejectsAPIKeys`), not explicitly alongside Bedrock in `aiProvidersCreate` [E: coderd/ai_providers.go:189-194,402-404 · aiProvidersCreate].
6. **Audit pipeline exposure of decrypted `AIProvider.Settings` if table policy drifts** [E: coderd/ai_providers.go:265,366,427,933-934 · aiProvidersUpdate]: Unlike `auditAIProviderKeyChanges`, which explicitly masks `APIKey` before `audit.BackgroundAudit` [E: coderd/ai_providers.go:800-831 · auditAIProviderKeyChanges], `aiProvidersCreate`, `aiProvidersUpdate`, and `aiProvidersDelete` pass `dbcrypt`-decrypted `database.AIProvider` rows (containing plaintext AWS `AccessKey`/`AccessKeySecret` in `Settings`) directly to `audit.InitRequest[database.AIProvider]`, relying solely on table audit annotations.

### Concurrency, Race, Leak, and Transaction Findings

7. **Data race in `ResourcesMonitoringAPI.GetResourcesMonitoringConfiguration`** [E: coderd/agentapi/resources_monitoring.go:67-110 · ResourcesMonitoringAPI.GetResourcesMonitoringConfiguration]: `GetResourcesMonitoringConfiguration` reads `a.memoryMonitor` and `a.volumeMonitors` without acquiring `a.monitorsLock.RLock()`, while `PushResourcesMonitoringUsage` holds `a.monitorsLock.Lock()` and mutates `a.memoryMonitor` [E: coderd/agentapi/resources_monitoring.go:141-143 · ResourcesMonitoringAPI.monitorMemory] and `a.volumeMonitors[i]` [E: coderd/agentapi/resources_monitoring.go:234-236 · ResourcesMonitoringAPI.monitorVolumes]. Concurrent RPCs on the same dRPC session will race.
8. **Ticker leak and undrained shutdown buffer in `metadatabatcher.Batcher`** [E: coderd/agentapi/metadatabatcher/metadata_batcher.go:159,181-188,285-295 · Batcher.Close]: `NewBatcher` creates `b.warnTicker = b.clock.NewTicker(10 * time.Second)`, but `Close()` never stops `b.warnTicker`, leaking a ticker per batcher instance. Additionally, `run()`'s `ctx.Done()` branch flushes `b.batch` without draining buffered updates already queued in `b.updateCh`.
9. **Lock encapsulation bypass and misleading log field in `API.startCacheRefreshLoop`** [E: coderd/agentapi/api.go:368,395-399 · API.startCacheRefreshLoop]: `refreshCachedWorkspace` and `startCacheRefreshLoop` read `a.cachedWorkspaceFields.identity` directly without `CachedWorkspaceFields.lock` (currently single-writer-only, but fragile against future callers) and log `OwnerUsername` under key `"owner_id"` [E: coderd/agentapi/api.go:397 · API.startCacheRefreshLoop].
10. **Lost-update transaction races in AI provider updates and startup backfill** [E: coderd/ai_providers.go:361-444 · aiProvidersUpdate] [E: coderd/ai_providers_backfill.go:18-69 · BackfillBedrockProviderType]: `aiProvidersUpdate` uses default `ReadCommitted` `InTx` rather than `database.ReadModifyUpdate` (repeatable read + retry), allowing concurrent PATCHes to clobber settings or key rotations. `BackfillBedrockProviderType` reads all providers then updates each row outside a transaction, potentially overwriting concurrent API modifications to `DisplayName`, `Enabled`, `BaseUrl`, or `Settings`. In `aiProvidersList` and `aiProvidersGet`, `GetAIProviderKeys*` errors return 500 even on `dbauthz.IsNotAuthorizedError` [E: coderd/ai_providers.go:75-83,120-128 · aiProvidersList].

### Functional Bugs, Input Validation, and API/Swagger Drift

11. **Division-by-zero and empty-slice `NaN` bugs in `resourcesmonitor`** [E: coderd/agentapi/resourcesmonitor/resources_monitor.go:50-58,75-83,91-129 · CalculateMemoryUsageStates]: When `datapoint.Total == 0`, `float64(Used)/float64(Total)*100` yields `+Inf` or `NaN`; converting to `int32` is architecture-dependent (`math.MinInt32` on x86_64 -> `StateOK`, `math.MaxInt32` on ARM64 -> `StateNOK`). When `len(states) == 0`, `percent(0, 0)` produces `NaN` and `okCount == len(states)` (`0 == 0`) transitions a `NOK` monitor back to `OK` on an empty push.
12. **Nil `ChangedAt` timestamp writes Unix epoch `1970-01-01` in `LifecycleAPI.UpdateLifecycle`** [E: coderd/agentapi/lifecycle.go:92-97 · LifecycleAPI.UpdateLifecycle]: `(*timestamppb.Timestamp)(nil).AsTime()` returns `1970-01-01T00:00:00Z`, for which `IsZero()` is `false`, bypassing the `a.now()` fallback. A similar unguarded `GetTimestamp().AsTime()` exists in `ConnLogAPI.ReportConnection` and `workspaceShutdownReason` [E: coderd/agentapi/connectionlog.go:104,172 · ConnLogAPI.ReportConnection].
13. **Wrong field logged in error message in `ManifestAPI.dbAppToProto`** [E: coderd/agentapi/manifest.go:289-292 · dbAppToProto]: Unknown app health formats `dbApp.SharingLevel` instead of `dbApp.Health`. Also, `GetManifest` uses plain `errgroup.Group` instead of `errgroup.WithContext(ctx)` [E: coderd/agentapi/manifest.go:59-96 · ManifestAPI.GetManifest].
14. **UTF-8 splitting on byte-slice truncation in `MetadataAPI.BatchUpdateMetadata`** [E: coderd/agentapi/metadata.go:94-97,135-140 · MetadataAPI.BatchUpdateMetadata]: Truncating `md.Result.Value[:maxValueLen]` by raw bytes can split a multi-byte UTF-8 rune, causing Postgres UTF-8 encoding errors on batch insert. `MetadataAPI.Database` and `MetadataAPI.Workspace` are also unused fields [E: coderd/agentapi/metadata.go:21-29 · MetadataAPI].
15. **Nil-element panic surfaces and partial-failure issues in agent RPCs**:
    - `LogsAPI.BatchCreateLogs` panics if any `req.Logs` element is nil or if `InsertWorkspaceAgentLogs` returns an empty slice [E: coderd/agentapi/logs.go:79-80,139-144 · LogsAPI.BatchCreateLogs].
    - `ResourcesMonitoringAPI.monitorMemory` and `monitorVolumes` panic on nil `datapoint` or `volume` elements, return non-nil response with error, and drop accumulated `outOfDiskVolumes` notifications if a later volume DB update fails [E: coderd/agentapi/resources_monitoring.go:109,118-120,195-237 · ResourcesMonitoringAPI.PushResourcesMonitoringUsage].
    - `SubAgentAPI.CreateSubAgent` panics if any `req.Apps` element is nil, and does not prevent recursive subagent creation (subagent creating subagents) [E: coderd/agentapi/subagent.go:154-193 · SubAgentAPI.CreateSubAgent].
    - `AppsAPI.BatchUpdateAppHealths` updates apps outside a transaction and appends duplicate updates if an app ID repeats in `req.Updates` [E: coderd/agentapi/apps.go:57-111 · AppsAPI.BatchUpdateAppHealths].
16. **Swagger documentation drift on `/api/v2/ai/providers`** [E: coderd/ai_providers.go:48-55,103-111,143-152,283-293,506-513 · aiProvidersHandler]: All five Swagger endpoint blocks omit `@Failure` annotations for 400, 401, 403, 404, 409, and 500 responses.

### Test Gaps and Test Defects

17. **`TestValidateAggregationLabels` never asserts `NoError` on valid cases** [E: coderd/agentmetrics/labels_test.go:49-53 · TestValidateAggregationLabels]: Only checks `if tc.expectedErr { require.Error(t, err) }`, silently passing even if valid label inputs returned errors.
18. **`TestMemoryResourceMonitor` and `TestVolumeResourceMonitor` define `expectState` but never assert it** [E: coderd/agentapi/resources_monitoring_test.go:208-328,632-777 · TestMemoryResourceMonitor]: Every table row specifies `expectState`, yet the test loop only checks `tt.shouldNotify` and never verifies the stored state in the DB.
19. **Missing unit/integration coverage**: No test covers `ResourcesMonitoringAPI.GetResourcesMonitoringConfiguration` (including concurrent access with `PushResourcesMonitoringUsage`), zero `Total` or empty `Datapoints` in `resourcesmonitor`, `ChangedAt: nil` in `LifecycleAPI.UpdateLifecycle`, `SubAgentAPI` `PortSharer` clamping or same-owner cross-agent `DeleteSubAgent`, or `metadatabatcher.Batcher.Close()` flushing queued items. In `lifecycle_test.go:632`, `dbM.EXPECT().GetWorkspaceBuildMetricsByResourceID(...).Times(0)` is declared after `api.UpdateLifecycle` already returned [E: coderd/agentapi/lifecycle_test.go:624-633 · TestUpdateLifecycle].

---

## Part 2 of 17 (37 FULL files, 11910 lines)

## Summary & Key Findings

This shard covers the AI Provider test suites (`coderd/ai_providers_*_test.go`), the in-process AI Bridge wiring (`coderd/aibridged.go`, `coderd/aibridge_test.go`), the full `coderd/aibridged` daemon package and protobuf contract (`coderd/aibridged/**`), and the core DRPC server (`coderd/aibridgedserver/aibridgedserver.go`). Together they implement AI Gateway HTTP admission, delegated in-process transport, dual-mode backend selection (interception pool vs. reverse proxy router), provider live-reload, DRPC persistence, budget enforcement, and deprecated MCP server injection.

### Security, AuthZ, and Tenant Isolation
- **Delegated `KeyId` bypasses secret check on a network-reachable DRPC surface**: `Server.IsAuthorized` skips `apikey.ValidateHash` whenever `in.KeyId != ""` `[E: coderd/aibridgedserver/aibridgedserver.go:792-800 · Server.IsAuthorized]` `[E: coderd/aibridgedserver/aibridgedserver.go:827-854 · Server.IsAuthorized]`. Because the same `DRPCServer` serves `/api/v2/ai-gateway/serve`, any standalone gateway holding a gateway key can impersonate any user using only an API key ID, and `GetMCPServerAccessTokensBatch` returns plaintext external OAuth access tokens for any supplied `user_id` without caller-scope checks `[E: coderd/aibridgedserver/aibridgedserver.go:696-786 · Server.GetMCPServerAccessTokensBatch]`.
- **Missing API key scope and idle-lifetime enforcement in `IsAuthorized`**: `Server.IsAuthorized` checks key existence, `ExpiresAt`, hash, and user active/deleted/system flags, but does not enforce API key scope restrictions (`key.Scope`), idle lifetime (`key.LifetimeSeconds`), or `last_used` updates performed by `httpmw.ExtractAPIKey` `[E: coderd/aibridgedserver/aibridgedserver.go:801-872 · Server.IsAuthorized]`.
- **Delegated BYOK comment-code mismatch and unverified `SessionKey` forwarding**: `Server.ServeHTTP` comments state that delegated auth requires a key when BYOK is active, but the condition `if key == "" && !delegated` skips that check for delegated requests `[E: coderd/aibridged/http.go:71-87 · Server.ServeHTTP]`. When a delegated request supplies `X-Coder-AI-Governance-Token`, `IsAuthorized` ignores the header token (`KeyId` is sent instead), yet the unverified header value is forwarded as `Request.SessionKey` and used as the Bearer token for Coder MCP `[E: coderd/aibridged/http.go:89-93 · Server.ServeHTTP]` `[E: coderd/aibridged/http.go:203-207 · Server.ServeHTTP]` `[E: coderd/aibridged/mcp.go:86-96 · MCPProxyFactory.retrieveMCPServerConfigs]`.
- **Pre-v1.6 site-wide budget fallback and trusted `organization_id`**: `Server.IsBudgetExceeded` trusts `in.OrganizationId` without re-verifying user membership in that organization and falls back to site-wide budget resolution when an older gateway omits `organization_id` `[E: coderd/aibridgedserver/aibridgedserver.go:986-998 · Server.IsBudgetExceeded]`. Meanwhile, `aibridged` v1.6+ fails closed on missing/nil/malformed organization IDs `[E: coderd/aibridged/http.go:167-172 · Server.ServeHTTP]` `[E: coderd/aibridged/http.go:237-253 · requestOrganizationFromAuthorization]`.
- **Entitlement carve-out for in-process transport**: `API.RegisterInMemoryAIBridgedHTTPHandler` intentionally omits license entitlement checks on the in-process `AIBridgeTransportFactory`, relying on the HTTP route to gate external callers `[E: coderd/aibridged.go:33-48 · API.RegisterInMemoryAIBridgedHTTPHandler]`.
- **Unvalidated `providerName` path traversal in `TransportFor`**: `inMemoryRoundTripper.RoundTrip` joins `AIGatewayRootPath`, `t.providerName`, and `req.URL.Path` with `url.JoinPath`, which cleans `..` segments; `TransportFor` only checks `providerName == ""` and does not reject `/` or `..` `[E: coderd/aibridged/transport.go:38-46 · transportFactory.TransportFor]` `[E: coderd/aibridged/transport.go:69-76 · inMemoryRoundTripper.RoundTrip]`.

### Bugs, Correctness, and Data Integrity
- **Production build imports `"testing"` via `testhooks.go`**: `coderd/aibridged/testhooks.go` is a non-`_test.go` source file without build constraints that imports `"testing"` and exports `(*Server).SetPoolForTest`, pulling Go `testing` flags into production binaries and exposing a test-only mutator `[E: coderd/aibridged/testhooks.go:1-29 · Server.SetPoolForTest]`.
- **Unconditional `if !valid` swallows `validateErr` and partial responses in `GetMCPServerAccessTokensBatch`**: When `eac.ValidateToken` fails with a network/upstream error (`valid == false, validateErr != nil`), the `if !valid` branch runs first, misclassifying the error as `ErrExpiredOrInvalidOAuthToken` and hiding `validateErr` from `errs`; conversely, when `errs != nil`, returning `(resp, errs)` drops partial `AccessTokens` on the wire in dRPC `[E: coderd/aibridgedserver/aibridgedserver.go:753-785 · Server.GetMCPServerAccessTokensBatch]`. The function also sorts/compacts `in.McpServerConfigIds` in place `[E: coderd/aibridgedserver/aibridgedserver.go:718-720 · Server.GetMCPServerAccessTokensBatch]`.
- **Invalid/implausible token records emitted to structured logs before validation**: `RecordTokenUsage` logs `InterceptionLogMarker` before calling `validateTokenUsage(in)`, so discarded records still appear in structured log streams `[E: coderd/aibridgedserver/aibridgedserver.go:385-409 · Server.RecordTokenUsage]`.
- **Unvalidated raw timestamps in structured logs**: All six `Record*` handlers emit raw `in.*.AsTime()` in structured logs rather than the normalized `s.recordTime(...)` value persisted to the database `[E: coderd/aibridgedserver/aibridgedserver.go:285-313 · Server.RecordInterception]` `[E: coderd/aibridgedserver/aibridgedserver.go:348-362 · Server.RecordInterceptionEnded]` `[E: coderd/aibridgedserver/aibridgedserver.go:395-442 · Server.RecordTokenUsage]`.
- **Broken `json.Marshal` fallback and content leakage in warning logs**: On `json.Marshal(metadata)` failure, `RecordInterception`, `RecordTokenUsage`, `RecordPromptUsage`, `RecordToolUsage`, and `RecordModelThought` pass `nil` `out` to Postgres `jsonb` inserts (causing SQL failures) and log the full proto struct `in` (including prompts, tool inputs, and model thoughts) `[E: coderd/aibridgedserver/aibridgedserver.go:246-249 · Server.RecordInterception]` `[E: coderd/aibridgedserver/aibridgedserver.go:539-542 · Server.RecordPromptUsage]` `[E: coderd/aibridgedserver/aibridgedserver.go:587-590 · Server.RecordToolUsage]` `[E: coderd/aibridgedserver/aibridgedserver.go:634-637 · Server.RecordModelThought]`.
- **Nil-dereference hazards on optional dependencies**: `NewServer` does not default `opts.Clock` or guard nil `s.aiSeatTracker`, so `IsBudgetExceeded` panics if `Clock` is nil and `RecordInterception` panics if `AISeatTracker` is nil `[E: coderd/aibridgedserver/aibridgedserver.go:157-199 · NewServer]` `[E: coderd/aibridgedserver/aibridgedserver.go:328-331 · Server.RecordInterception]` `[E: coderd/aibridgedserver/aibridgedserver.go:967-980 · Server.IsBudgetExceeded]`. Similarly, `(*Metrics).Unregister` panics if `NewMetrics(nil)` was used `[E: coderd/aibridged/metrics.go:31-62 · Metrics.Unregister]`.
- **`inMemoryRoundTripper.RoundTrip` does not close `req.Body` on early errors**: Early returns for missing delegated key ID or URL rewrite failure leave `req.Body` unclosed, violating the `http.RoundTripper` contract `[E: coderd/aibridged/transport.go:56-73 · inMemoryRoundTripper.RoundTrip]`.
- **In-place request header mutation in `Server.ServeHTTP`**: `ServeHTTP` mutates `r.Header` directly via `r.Header.Del(...)` `[E: coderd/aibridged/http.go:52 · Server.ServeHTTP]` `[E: coderd/aibridged/http.go:102-113 · Server.ServeHTTP]`.
- **Reverse proxy mode is incomplete**: When `ExperimentAIGatewayReverseProxy` is enabled with no MCP configs, `initializeBackend` logs `"reverse proxy routing is not yet functional"` and bridged routes return HTTP 501 `[E: coderd/aibridged/aibridged.go:270-274 · Server.initializeBackend]` `[E: coderd/aibridged/backend_test.go:191-218 · TestBackendMode_ProxyWhenNoMCPConfigs]`.

### Concurrency, Races, Resource Leaks, and `InTx` Usage
- **Leaked `RequestBridge` instances on reload race or Ristretto rejection**: In `CachedBridgePool.Acquire`, if `ReplaceProviders` updates `providerVersion` while `NewRequestBridge` is running, the built bridge is returned without caching (`p.providerVersion.Load() != providerVersion`) and is never shut down `[E: coderd/aibridged/pool.go:318-323 · CachedBridgePool.Acquire]`. Additionally, `p.cache.SetWithTTL` return value is ignored and no `OnReject` callback is configured, so Ristretto-rejected bridges leak their MCP sessions `[E: coderd/aibridged/pool.go:131-159 · NewCachedBridgePool]` `[E: coderd/aibridged/pool.go:318-320 · CachedBridgePool.Acquire]`.
- **Non-monotonic `providerVersion` from wall clock**: `ReplaceProviders` stores `p.clock.Now(...).UnixNano()` into `providerVersion`, which can collide on fast back-to-back calls or frozen clocks; an atomic counter (`Add(1)`) avoids collisions `[E: coderd/aibridged/pool.go:205-206 · CachedBridgePool.ReplaceProviders]`.
- **Unbounded `Shutdown` wait and hot-path `cache.Wait()` in `CachedBridgePool`**: `CachedBridgePool.Shutdown` blocks on `p.cacheWG.Wait()` without honoring `ctx.Done()`, stalling behind slow `Acquire` MCP init calls `[E: coderd/aibridged/pool.go:339-357 · CachedBridgePool.Shutdown]`. Every `Acquire` (including fast-path cache hits) executes `defer p.cache.Wait()`, serializing all requests behind Ristretto's write buffer `[E: coderd/aibridged/pool.go:262-275 · CachedBridgePool.Acquire]`.
- **Pool shutdown skipped if connect loop times out during `Server.Shutdown`**: If `s.wg.Wait()` exceeds `ctx` in `Server.Shutdown`, the function returns early without calling `pool.Shutdown(ctx)` `[E: coderd/aibridged/aibridged.go:469-495 · Server.Shutdown]`.
- **Unsynchronized `api.aiGatewayHandler` write/read and stale `dialCtx` logging**: `RegisterInMemoryAIBridgedHTTPHandler` writes `api.aiGatewayHandler` without atomics (unlike `AIBridgeTransportFactory`), and `CreateInMemoryAIBridgeServer` serves with `context.Background()` (ignoring `api.ctx` shutdown) while logging with the potentially canceled `dialCtx` `[E: coderd/aibridged.go:25-48 · API.RegisterInMemoryAIBridgedHTTPHandler]` `[E: coderd/aibridged.go:88-115 · API.CreateInMemoryAIBridgeServer]`.
- **Blocked `WatchAIProviders` send on server shutdown**: Canceling `s.lifecycleCtx` cancels the local `ctx`, not `stream.Context()`, so a blocked `stream.Send` does not interrupt until the underlying transport closes `[E: coderd/aibridgedserver/aibridgedserver.go:1163-1209 · Server.WatchAIProviders]`.
- **Unbounded goroutine fanout without timeout in `GetMCPServerAccessTokensBatch`**: Spawns one goroutine per matched external auth config with no per-call HTTP timeout (`TODO: timeout`) `[E: coderd/aibridgedserver/aibridgedserver.go:748-770 · Server.GetMCPServerAccessTokensBatch]`.
- **`InTx` hygiene**: Both `recordTokenUsageAndSpend` (`InsertAIBridgeTokenUsage`, `IncrementUserAIDailySpend`, `detectBudgetThresholdCrossings`) and `GetAIProviders` (`ReadOnly: true`, `GetAIProviders`, `GetAIProviderKeysByProviderIDs`) properly stay on the `tx` handle and keep notifications outside the transaction `[E: coderd/aibridgedserver/aibridgedserver.go:447-514 · Server.recordTokenUsageAndSpend]` `[E: coderd/aibridgedserver/aibridgedserver.go:1104-1135 · Server.GetAIProviders]`.

### API, Protobuf Versioning, and Test Gaps
- **Protobuf version changelog drift and unreserved tag**: `aibridged.proto` defines `AIProviderKindClaudePlatformAWS` starting at field tag 2 without `reserved 1;` `[E: coderd/aibridged/proto/aibridged.proto:254-257 · AIProviderKindClaudePlatformAWS]`. `version.go` documents v1.0 through v1.6 but omits newer wire fields (`claude_platform_aws`, Bedrock `protocol`/`resolved_model`/`resolved_small_fast_model`, `error_type`/`error_message`, `agent_firewall_*`, `item_id`) `[E: coderd/aibridged/proto/version.go:5-38 · CurrentVersion]` `[E: coderd/aibridged/proto/aibridged.proto:71-140 · RecordInterceptionRequest]`.
- **Test server leak and test coverage gaps**: `TestServeHTTP_FailureModes` creates `httptest.NewServer(srv)` without closing it in `t.Cleanup` `[E: coderd/aibridged/aibridged_test.go:364 · TestServeHTTP_FailureModes]`. `dialer.go` (`NewWebsocketDialer`, `readAIGatewayServeError`) and `MCPProxyFactory.Build` / `retrieveMCPServerConfigs` have no unit tests in this shard (`mcp_internal_test.go` only tests regex compilation) `[E: coderd/aibridged/dialer.go:38-101 · NewWebsocketDialer]` `[E: coderd/aibridged/mcp_internal_test.go:13-62 · TestMCPRegex]`.

---

## Part 3 of 17 (32 FULL files, 15997 lines)

## Summary & Key Findings

Shard `coderd-core__part03of17` covers 32 files (15,997 lines) spanning `coderd/aibridgedserver` (cost resolution, Prometheus metrics, budget threshold notifications, organization resolution, DRPC registration, and the main server test suite), `coderd/aibridgedtest`, `coderd/aiseats`, API key and token HTTP handlers and key generation (`coderd/apikey*`), audit log HTTP handlers and conversion (`coderd/audit*`), OIDC link repair utilities (`coderd/authlink`), HTTP/RBAC authorization and `/api/v2/authcheck` (`coderd/authorize*`), workspace lifecycle autobuild execution and countdown notifications (`coderd/autobuild*`), and AWS EC2 instance identity verification (`coderd/awsidentity`).

### Key Findings (Bugs, Security/RBAC, Concurrency, `InTx`, API/Swagger Drift, and Test Gaps)

1. **`InTx` retry-safety bug leaking rolled-back side effects in `autobuild.Executor.runOnce`** [E: coderd/autobuild/lifecycle_executor.go:L230-L550 · Executor.runOnce]:
   The per-workspace `InTx` transaction runs with `sql.LevelRepeatableRead` [E: coderd/autobuild/lifecycle_executor.go:L441-L444 · Executor.runOnce], which retries the closure on PostgreSQL serialization failures. Outer variables (`job`, `auditLog`, `shouldNotifyDormancy`, `shouldRemind`, `didAutoUpdate`, and `stats.Transitions[ws.ID]`) are mutated inside the closure without being reset at closure entry. If attempt 1 sets these fields and fails commit with a serialization error, and attempt 2 returns early (lock not acquired or `reason == ""`), post-transaction code audits the rolled-back change as successful, posts the rolled-back provisioner job, and sends spurious autoupdate/dormancy/reminder notifications.

2. **Provisioner availability check blocks dormancy-without-build and inspects wrong template version tags** [E: coderd/autobuild/lifecycle_executor.go:L340-L355 · Executor.runOnce]:
   `getNextTransition` can return `nextTransition == ""` with `reason == database.BuildReasonDormancy` for already-stopped workspaces [E: coderd/autobuild/lifecycle_executor.go:L663-L670 · getNextTransition], requiring no provisioner. However, `hasValidProvisioner` runs before checking `if nextTransition != ""` [E: coderd/autobuild/lifecycle_executor.go:L341-L356 · Executor.runOnce], skipping dormancy transitions when no provisioners are online. Additionally, it always reads tags from `activeTemplateVersion.JobID` [E: coderd/autobuild/lifecycle_executor.go:L341-L347 · Executor.runOnce], even when autostop, autodelete, or pinned autostart executes against `latestBuild.TemplateVersionID`, and logs `"skipping autostart - no available provisioners"` for all transition types.

3. **Concurrent map write race and nil-pointer panic in `awsidentity.Validate`** [E: coderd/awsidentity/awsidentity.go:L53-L85 · Validate]:
   When callers pass a non-nil `certificates` map, `Validate` mutates the caller's map in place (`certificates[region] = defaultCertificate`) [E: coderd/awsidentity/awsidentity.go:L57-L66 · Validate], causing a fatal concurrent map write panic if a shared map is reused across requests. Furthermore, if any certificate string is empty (or invalid PEM with `len(rest) == 0`), `pem.Decode` returns `regionBlock == nil` and `regionBlock.Bytes` panics [E: coderd/awsidentity/awsidentity.go:L80-L84 · Validate]. `Validate` also omits checks on empty `instanceId`, document `region` matching, and certificate validity windows (several embedded default AWS certs such as `Other`, `China`, and `GovCloud` carry expired `NotAfter` dates) [E: coderd/awsidentity/awsidentity.go:L47-L102 · Validate].

4. **IP address parsing bug in `apikey.Generate` and `generateFakeAuditLog` drops client IPs** [E: coderd/apikey/apikey.go:L71-L76 · Generate] [E: coderd/apikey.go:L238-L239 · API.postAPIKey] [E: coderd/audit.go:L140-L150 · API.generateFakeAuditLog]:
   `postAPIKey` passes `r.RemoteAddr` (which is `host:port` in `net/http`) directly to `apikey.Generate`, which calls `net.ParseIP(params.RemoteAddr)` without `net.SplitHostPort`. `net.ParseIP` always returns `nil` on `host:port`, causing every session key created via `POST /api/v2/users/{user}/keys` to record `0.0.0.0` (with a `/128` mask because `net.IPv4` returns a 16-byte slice) instead of the client IP. `generateFakeAuditLog` has the same `net.ParseIP(r.RemoteAddr)` bug [E: coderd/audit.go:L140 · API.generateFakeAuditLog].

5. **Swagger contract drift, unvalidated `{user}` path parameter, and swallowed error in `coderd/apikey.go`** [E: coderd/apikey.go:L269-L512 · API.tokens]:
   - `tokens` declares `@Success 200 {array} codersdk.APIKey` and omits the `include_all` query parameter from Swagger annotations, while returning `[]codersdk.APIKeyWithOwner` and parsing `include_all` [E: coderd/apikey.go:L324-L406 · API.tokens]. It also silently discards the error from `GetUsersByIDs` [E: coderd/apikey.go:L384 · API.tokens].
   - `apiKeyByID`, `deleteAPIKey`, and `expireAPIKey` ignore the `{user}` path parameter (`httpmw.UserParam(r)`) and operate purely by `keyid` [E: coderd/apikey.go:L269-L287 · API.apiKeyByID] [E: coderd/apikey.go:L416-L449 · API.deleteAPIKey] [E: coderd/apikey.go:L461-L512 · API.expireAPIKey]; an admin requesting `/api/v2/users/{userA}/keys/{userB_keyid}` reads, expires, or deletes `userB`'s key despite targeting `userA`.
   - `expireAPIKey` compares `key.ExpiresAt.After(api.Clock.Now())` but writes `ExpiresAt: dbtime.Now()` instead of `api.Clock.Now()` [E: coderd/apikey.go:L480-L488 · API.expireAPIKey].

6. **Inverted assertion in `TestAPIKey_OK` fails to guard against key leakage in audit logs** [E: coderd/apikey_test.go:L707-L711 · TestAPIKey_OK]:
   Line 710 asserts `require.NotContains(t, res.Key, string(raw))` with arguments reversed (checking whether the 33-character secret contains the full JSON-marshaled audit log, which is always true) instead of `require.NotContains(t, string(raw), res.Key)`.

7. **Audit log conversion bugs: unconditional error log on fallback marshal, N+1 DB queries, missing early return, and unescaped URLs** [E: coderd/audit.go:L240-L652 · API.convertAuditLog]:
   - `convertAuditLog` logs `api.Logger.Error(ctx, "marshal additional fields", slog.Error(err))` unconditionally without `if err != nil` [E: coderd/audit.go:L249-L250 · API.convertAuditLog].
   - `auditLogIsResourceDeleted` for `ResourceTypeWorkspaceBuild` does not return on non-`sql.ErrNoRows` errors from `GetWorkspaceBuildByID`, falling through to call `GetWorkspaceByID(ctx, uuid.Nil)` and misreporting `is_deleted=true` [E: coderd/audit.go:L439-L455 · API.auditLogIsResourceDeleted].
   - `convertAuditLogs` executes up to 5 sequential DB queries per audit log row across `auditLogIsResourceDeleted` and `auditLogResourceLink` (fetching the same workspace/build/secret twice per row) [E: coderd/audit.go:L197-L205 · API.convertAuditLogs] [E: coderd/audit.go:L406-L653 · API.auditLogResourceLink], and `auditLogResourceLink` interpolates `ResourceTarget`, `org.Name`, and `group.Name` without URL/path escaping [E: coderd/audit.go:L533-L540 · API.auditLogResourceLink] [E: coderd/audit.go:L645 · API.auditLogResourceLink].

8. **AI budget threshold notification period-boundary overcounting and org-scope gap** [E: coderd/aibridgedserver/notifications.go:L80-L208 · Server.detectBudgetThresholdCrossings]:
   - `detectBudgetThresholdCrossings` sums spend via `GetUserAISpendSince(..., PeriodStart: period.Start)` with no upper bound on `period.End` [E: coderd/aibridgedserver/notifications.go:L90-L97 · Server.detectBudgetThresholdCrossings]. A late-arriving interception from a prior period processed after new-period spend exists includes the new period's spend in `newSpend`, risking false threshold crossings. Also `limit * int64(t.percent) / 100` can overflow `int64` if `limit > math.MaxInt64/100` [E: coderd/aibridgedserver/notifications.go:L106 · Server.detectBudgetThresholdCrossings].
   - `budgetNotificationAdmins` queries deployment-wide `RoleOwner` and `RoleUserAdmin` without scoping to the group's organization or including organization admins, and without filtering inactive user statuses [E: coderd/aibridgedserver/notifications.go:L192-L208 · Server.budgetNotificationAdmins].

9. **Countdown sort order inversion and lock-held callback in `autobuild/notify.Notifier`** [E: coderd/autobuild/notify/notifier.go:L55-L121 · New]:
   `New` documents sorting `countdown` in descending order, but sorts ascending (`ct[i] < ct[j]`) [E: coderd/autobuild/notify/notifier.go:L56-L60 · New]. When remaining time starts below multiple thresholds, `pollOnce` triggers the smallest threshold first and fires larger thresholds on later ticks. `pollOnce` also holds `n.lock` across `n.condition(tick)` and `callback()`, risking deadlock if a callback closes the notifier [E: coderd/autobuild/notify/notifier.go:L100-L119 · Notifier.pollOnce].

10. **Unbounded `AnyOrgOwner` batching bypass and duplicate stale test in `coderd/authorize*`; incomplete `ChatID` org resolution** [E: coderd/authorize.go:L218-L312 · API.checkAuthorization] [E: coderd/authorize_anyorg_test.go:L15-L58 · TestCheckPermissionsAnyOrg] [E: coderd/aibridgedserver/orgresolver.go:L26-L74 · Server.resolveOrganization]:
    - `checkAuthorization` caps `resource_id` fetches at 10 but imposes no cap on total `params.Checks`; `AnyOrgOwner: true` checks bypass `rbac.Filter` batching and execute full per-object OPA evaluations sequentially [E: coderd/authorize.go:L299-L308 · API.checkAuthorization], creating a CPU amplification vector. `coderd/authorize_anyorg_test.go` duplicates `CheckAuthorization/AnyOrg` in `coderd/authorize_test.go` with an outdated doc comment claiming the test demonstrates a failure [E: coderd/authorize_anyorg_test.go:L15-L20 · TestCheckPermissionsAnyOrg].
    - `orgResolverInput.ChatID` is accepted and checked against `WorkspaceID`, but when set alone it falls through unhandled to site-wide `budget.ResolveUserEffectiveGroup` (tracked by `TODO(AIGOV-713)`) [E: coderd/aibridgedserver/orgresolver.go:L26-L74 · Server.resolveOrganization].
    - `authlink.ResolveIssuer` decodes the OIDC discovery HTTP response body without `io.LimitReader` size capping [E: coderd/authlink/authlink.go:L107-L112 · ResolveIssuer].

---

## Part 4 of 17 (52 FULL files, 14596 lines)

- **Module:** `coderd-core` (Part 4 of 17)
- **Source HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Coverage:** 52 / 52 files read in full (`14596 / 14596` lines)

## Summary & Key Findings

This shard covers the central `coderd` server assembly and router (`coderd/coderd.go`), chat project CRUD/ACL/instructions/memories/skills and chat route mounts, debug/health/profiling/CSP/deployment/deprecated endpoints, cloud instance identity verification (`awsidentity`, `azureidentity`), static compression caching (`cachecompress`), boundary usage telemetry tracking (`boundaryusage`), connection log test/nop interfaces (`connectionlog`), dynamic Terraform parameter evaluation (`dynamicparameters`), and license entitlements state management (`entitlements`).

### Bugs & Functional Defects

1. **Missing `return` after uncompressed fallback in `cachecompress.Compressor.serveRef` causes nil-file fallthrough, header mutation, and duplicate `WriteHeader`** [E: coderd/cachecompress/compress.go:L222-L253 · Compressor.serveRef]: When `os.Open(cachePath)` fails, the handler serves the uncompressed fallback via `http.FileServer(c.orig).ServeHTTP(w, r)` without returning. Execution continues to `defer cacheFile.Close()`, `cacheFile.Stat()` (`os.ErrInvalid`), `Content-Encoding` header overwrites, a second `w.WriteHeader(http.StatusOK)`, and `io.Copy(w, cacheFile)` with a nil `*os.File`.
2. **`boundaryusage.Tracker.FlushToDB` discards `newPeriod` and unconditionally wipes cumulative unique sets on every flush** [E: coderd/boundaryusage/tracker.go:L107-L131 · Tracker.FlushToDB]: Contrary to package documentation [E: coderd/boundaryusage/doc.go:L45-L50 · package boundaryusage] and struct comments [E: coderd/boundaryusage/tracker.go:L27-L30 · Tracker], `FlushToDB` ignores the `newPeriod` boolean returned by `tx.UpsertBoundaryUsageStats` and clears `t.workspaces` and `t.users` after every 1-minute flush. On subsequent `UPDATE` flushes within the same 30-minute telemetry period, `UniqueWorkspacesCount` and `UniqueUsersCount` overwrite the database row with only the latest minute's count rather than the period's cumulative unique total. `TestTracker_FlushToDB_Accumulates` misses this because it tracks only a single workspace/user across flushes [E: coderd/boundaryusage/tracker_test.go:L149-L182 · TestTracker_FlushToDB_Accumulates].
3. **Azure online AIA fallback in `azureidentity.Validate` breaks on real Microsoft G2 certs due to `caissuers.microsoft.com` rejection** [E: coderd/azureidentity/azureidentity.go:L36-L39 · allowedCertHosts], [E: coderd/azureidentity/azureidentity.go:L274-L277 · Validate]: Real Microsoft TLS G2 signing and OCSP intermediate certificates embed both `http://www.microsoft.com/pkiops/certs/...` and `http://caissuers.microsoft.com/pkiops/certs/...` in `IssuingCertificateURL` [E: coderd/azureidentity/azureidentity.go:L629-L633 · Certificates]. Because `Validate` loops over all `signer.IssuingCertificateURL` entries and aborts immediately on any host not in `allowedCertHosts`, any future Microsoft intermediate rotation triggering the online fetch path fails immediately on the second AIA URL before retrying `VerifyWithChainAtTime`. Additionally, `ParseCertificates` dereferences `block.Bytes` without checking `block == nil` [E: coderd/azureidentity/azureidentity.go:L327-L331 · ParseCertificates].
4. **`coderd.ReadExperiments` logs unknown experiments as ignored but still appends them** [E: coderd/coderd.go:L2656-L2673 · ReadExperiments]: When an experiment name is not in `codersdk.ExperimentsKnown`, `ReadExperiments` logs `"ignoring unknown experiment"` without `continue`, still appending `ex` to the returned slice.
5. **`AdditionalCSPPolicy` parsing overwrites duplicate directives and splits on single spaces** [E: coderd/coderd.go:L2157-L2168 · New]: Iterating `api.DeploymentValues.AdditionalCSPPolicy` assigns `additionalCSPHeaders[directive] = parts[1:]` instead of appending, silently dropping earlier directives with the same name, and uses `strings.Split(v, " ")` instead of `strings.Fields(v)` (yielding empty tokens on consecutive spaces).
6. **`dynamicparameters.TemplateVersionParameter` drops min/max-only numeric validations** [E: coderd/dynamicparameters/static.go:L92-L120 · TemplateVersionParameter]: The outer `if` guard checks only `it.ValidationError != "" || it.ValidationRegex != "" || it.ValidationMonotonic != ""`, omitting `it.ValidationMin.Valid || it.ValidationMax.Valid`. Legacy static parameters specifying only min/max bounds silently skip validation.
7. **HTTP 500 instead of 400 on invalid health settings and wrong format error message** [E: coderd/debug.go:L223-L230 · API.putDeploymentHealthSettings], [E: coderd/debug.go:L157-L162 · formatHealthcheck]: `putDeploymentHealthSettings` returns `http.StatusInternalServerError` when `validateHealthSettings` rejects an unknown healthcheck section, and never populates `aReq.Old` for audit diffs [E: coderd/debug.go:L257-L269 · API.putDeploymentHealthSettings]. `formatHealthcheck` accepts `"text"`/`"json"`/`""`, but its 400 error detail advertises `"Allowed values are: \"json\", \"simple\"."`.
8. **`cachecompress.matchAcceptEncoding` ignores q-values (`q=0`) and does substring matching; base64 filenames can exceed `NAME_MAX`** [E: coderd/cachecompress/compress.go:L29-L34 · cacheKey.filePath], [E: coderd/cachecompress/compress.go:L382-L389 · matchAcceptEncoding]: `strings.Contains(v, encoding)` treats `gzip;q=0` as accepted and matches substrings; base64-encoded `urlPath` exceeds 255 bytes for paths longer than 190 bytes.
9. **`/latency-check` double-wraps `tracing.StatusWriterMiddleware` and `prometheusMW`** [E: coderd/coderd.go:L1170-L1191 · New], [E: coderd/coderd.go:L1221 · New]: Both middlewares are already mounted globally via `r.Use(...)`, so wrapping `LatencyCheck()` again double-records Prometheus metrics for `/latency-check`.
10. **Duplicate profile names in `POST /api/v2/debug/profile` and unconditional block/mutex profiling overhead** [E: coderd/debug.go:L451-L483 · API.debugCollectProfile]: Duplicate names in `?profiles=heap,heap` are not deduplicated (producing duplicate tar entries), and `SetBlockProfileRate(1)` / `SetMutexProfileFraction(1)` are enabled on every call even when neither `block` nor `mutex` is requested (unconditionally resetting block rate to `0` on defer).

### Security, RBAC, SSRF, Licensing & Tenant Isolation Findings

1. **`entitlements.Set.Update` fails to clear enterprise features on `ErrLicenseRequiresTelemetry` despite comments stating the opposite** [E: coderd/entitlements/entitlements.go:L68-L78 · Set.Update]: The comment claims enterprise features must not be enabled when a license requires telemetry, yet `l.Modify` updates only `entitlements.Errors` and leaves previously enabled features active (and `TestUpdate_LicenseRequiresTelemetry` asserts `FeatureAppearance` stays enabled [E: coderd/entitlements/entitlements_test.go:L108-L124 · TestUpdate_LicenseRequiresTelemetry]).
2. **SSRF defense gaps in `azureidentity.certFetchClient` and `isPrivateIP`** [E: coderd/azureidentity/azureidentity.go:L61-L152 · certFetchClient]: `certFetchClient` sets no `CheckRedirect` policy, allowing HTTP 30x redirects from an allowlisted host to escape `allowedCertHosts` and port 80/443 restrictions (private IPs remain blocked by `DialContext`). `extraBlockedNetworks` blocks `64:ff9b:1::/48` (RFC 8215) but omits the RFC 6052 well-known NAT64 prefix `64:ff9b::/96` and IPv4 reserved/broadcast ranges (`192.0.0.0/24`, `240.0.0.0/4`, `255.255.255.255/32`).
3. **RBAC status-code inconsistency on `chat_project_skills` write endpoints vs instructions/projects** [E: coderd/chat_project_skills.go:L228-L235 · API.startChatProjectSkillWrite]: The doc comment says it matches project instructions routes by returning 404, but `putChatProjectInstructions` and `deleteChatProjectInstructions` return 403 for callers with `ActionRead` and 404 otherwise [E: coderd/chat_project_instructions.go:L76-L84 · API.putChatProjectInstructions], [E: coderd/chat_project_instructions.go:L191-L199 · API.deleteChatProjectInstructions]. `startChatProjectSkillWrite` returns 404 even to authorized readers (`ChatProjectRoleUse` sharees).
4. **Dormant-user reactivation omitted on redirect/optional API key middlewares** [E: coderd/coderd.go:L1104-L1140 · New]: `apiKeyConfig` wires `ActivateDormantUser`, whereas `apiKeyMiddlewareRedirect` (used on `/oauth2/authorize`, `/applications/auth-redirect`, `/external-auth/*/callback`) and `apiKeyMiddlewareOptional` (used on `/workspaceagents/*`) leave `ActivateDormantUser` nil.
5. **Embed routes omit `frame-ancestors` CSP by default** [E: coderd/coderd.go:L2207-L2226 · New]: `/agents/{agentId}/embed` and `/agents/{agentId}/embed/*` clear `frame-ancestors` unless operators explicitly set it via `CODER_ADDITIONAL_CSP_POLICY`, trading clickjacking protection for custom-scheme embedders like `vscode-webview://`.
6. **Unauthenticated cloud instance-identity auth endpoints use `apiRateLimiter` (512/min) rather than `LoginRateLimit` (60/min)** [E: coderd/coderd.go:L1831-L1834 · New]: `POST /api/v2/workspaceagents/{azure,aws,google}-instance-identity` inherit only the general API rate limit.
7. **Process-global RBAC mutation in `coderd.New` is one-way** [E: coderd/coderd.go:L400-L414 · New]: `rbac.ReloadBuiltinRoles`, `rbac.SetWorkspaceACLDisabled(true)`, and `rbac.SetChatACLDisabled(true)` mutate process globals without resetting them when flags are false, creating cross-instance leakage in tests or embedded multi-server processes.

### Concurrency, Data Races, Leaks & `InTx` Notes

1. **Data race on `*http.Request` in `cachecompress.Compressor.getRef` / `compress`** [E: coderd/cachecompress/compress.go:L277 · Compressor.getRef], [E: coderd/cachecompress/compress.go:L333 · Compressor.compress]: `go c.compress(context.Background(), encoding, cref, r)` passes the live `*http.Request` to a detached goroutine while `serveRef` can return early on `<-r.Context().Done()` [E: coderd/cachecompress/compress.go:L217-L219 · Compressor.serveRef], violating `net/http`'s rule against accessing `*http.Request` after `ServeHTTP` returns.
2. **Shared-slice mutation and data race in `dynamicparameters.staticRender.Render` and unsynchronized maps in `dynamicRenderer.Render`** [E: coderd/dynamicparameters/static.go:L41-L52 · staticRender.Render], [E: coderd/dynamicparameters/render.go:L243-L275 · dynamicRenderer.Render]: `staticRender.Render` mutates `r.staticParams` elements in place without cloning (corrupting earlier call outputs on sequential calls like `ResolveParameters` [E: coderd/dynamicparameters/resolver.go:L79-L107 · ResolveParameters] and racing if called concurrently). `dynamicRenderer` reads/writes `r.ownerErrors` and `r.currentOwner` without synchronization and permanently caches transient owner lookup errors for the renderer lifetime. Similarly, `failedTagDiagnostic` mutates `*hcl.Diagnostic.Summary` in place on the input `preview.Output` [E: coderd/dynamicparameters/tags.go:L80-L94 · failedTagDiagnostic].
3. **Lost-update race in `patchChatProject`** [E: coderd/chat_projects.go:L177-L230 · API.patchChatProject]: Reads `project` from middleware outside a transaction and writes back merged fields via `UpdateChatProjectByID` without `InTx` + row locking (`FOR UPDATE`), allowing concurrent partial updates to clobber each other and producing stale `aReq.Old` audit snapshots.
4. **Deleted-group race window in `patchChatProjectACL`** [E: coderd/chat_project_acl.go:L114-L172 · API.patchChatProjectACL], [E: coderd/chat_project_acl.go:L289-L303 · validateChatProjectACLOrganization]: Group existence is validated outside `InTx` via `acl.Validate`, while `validateChatProjectACLOrganization` inside `InTx` checks organization mismatch only for returned rows and does not reject group IDs missing from `GetGroups`.
5. **Unsynchronized slice exposure in `connectionlog.FakeConnectionLogger.ConnectionLogs`** [E: coderd/connectionlog/connectionlog.go:L42-L46 · FakeConnectionLogger.ConnectionLogs]: Returns the underlying `m.upsertions` slice directly after releasing `m.mu`, racing with concurrent `Upsert` calls.
6. **Non-atomic double-close check and timer allocation in `API.Close`** [E: coderd/coderd.go:L2391-L2423 · API.Close]: Checks `api.ctx.Done()` in a `select` without a mutex/atomic guard before calling `api.cancel()`, and uses `time.After(10 * time.Second)` on `gitSyncWorker.Done()`.

### API, Swagger & Test Gaps

1. **Swagger drift**:
   - `POST /api/v2/csp/reports` declares `@Security CoderSessionToken` [E: coderd/csp.go:L28 · API.logReportCSPViolations] even though the route is deliberately unauthenticated [E: coderd/coderd.go:L1472 · New].
   - `PUT /api/v2/debug/health/settings` documents `healthsdk.UpdateHealthSettings` and omits 204 No Content [E: coderd/debug.go:L205-L206 · API.putDeploymentHealthSettings], whereas the handler reads/writes `healthsdk.HealthSettings` and returns 204 when unchanged [E: coderd/debug.go:L218-L254 · API.putDeploymentHealthSettings].
   - `POST /api/v2/debug/profile` omits Swagger `@Param` annotations for `duration` and `profiles` and `@Produce application/gzip` [E: coderd/debug.go:L413-L419 · API.debugCollectProfile].
2. **Dead code / stale signatures**:
   - `originalInputValues` in `dynamicparameters.ResolveParameters` is populated and never used [E: coderd/dynamicparameters/resolver.go:L69-L73 · ResolveParameters].
   - `entitlements.Set.FeatureChanged` always returns `initial = false` [E: coderd/entitlements/entitlements.go:L139-L148 · Set.FeatureChanged].
   - `CheckPresets(nil, nil)` and `CheckTags(nil, nil)` return a non-nil `*DiagnosticError` with `HasError() == false` [E: coderd/dynamicparameters/presets.go:L10-L15 · CheckPresets], [E: coderd/dynamicparameters/tags.go:L12-L16 · CheckTags].
3. **Test bugs and gaps**:
   - `TestCompressorHeadings` asserts `os.ReadDir(srcDir)` has length 1 instead of checking `cacheDir`, failing to verify cache file cleanup on 404s [E: coderd/cachecompress/compress_internal_test.go:L257-L260 · TestCompressorHeadings].
   - `TestDebugWebsocket` contains an empty `OK` subtest with zero assertions [E: coderd/debug_test.go:L380-L386 · TestDebugWebsocket].
   - `dynamicparameters/static.go` and `dynamicparameters/variablevalues.go` have no dedicated unit test files in this shard, and `boundaryusage/tracker_test.go` lacks a multi-flush distinct-workspace accumulation test within one telemetry period.

---

## Part 5 of 17 (14 FULL files, 15090 lines)

## Summary & Key Findings

This shard covers the experimental Coder Agents chat HTTP API (`coderd/exp_chats.go`), chat sharing ACLs (`coderd/exp_chats_acl.go`), organization chat model ACLs (`coderd/exp_chats_model_acl.go`), and 11 companion unit/integration test suites (14 files, 15,090 lines total, all read in full).

### Security, RBAC, and Tenant Isolation Findings

1. **Cross-provider OAuth token leakage in git diff resolution**: When `origin != ""` and the user has no linked token for the `ExternalAuthConfigs` entry matching `origin`, `resolveChatGitAccessToken` falls through to iterating all configured external auth providers and returns the first non-empty `OAuthAccessToken` from an unrelated provider `[E: coderd/exp_chats.go:4962-5056 · resolveChatGitAccessToken]`. Callers `resolveChatDiffContents` `[E: coderd/exp_chats.go:4754-4788 · resolveChatDiffContents]` and `resolveChatDiffReference` `[E: coderd/exp_chats.go:4817-4845 · resolveChatDiffReference]` then pass that token to the `origin`'s git provider client (`FetchPullRequestDiff`, `FetchBranchDiff`, `ResolveBranchPullRequest`), risking sending provider A's OAuth bearer token to provider B's API host.
2. **Owner OAuth token proxy on `GET /api/v2/chats/{chat}/diff` for non-owner readers**: `getChatDiffContents` does not restrict access to `chat.OwnerID` (unlike inference endpoints such as `checkSendChatMessage` `[E: coderd/exp_chats.go:3193-3197 · checkSendChatMessage]`), relying only on `httpmw.ChatParam` read access `[E: coderd/exp_chats.go:4376-4408 · getChatDiffContents]`. Inside `resolveChatDiffContents` and `resolveChatDiffReference`, `resolveChatGitAccessToken` elevates to `dbauthz.AsSystemRestricted(ctx)` to fetch and refresh `chat.OwnerID`'s external auth OAuth token `[E: coderd/exp_chats.go:4759-4765 · resolveChatDiffContents]`, `[E: coderd/exp_chats.go:4979-4996 · resolveChatGitAccessToken]`. Any shared reader or auditor with chat read permission can therefore proxy live private-repo diff fetches through the chat owner's OAuth credentials, and PR discovery triggers a DB write (`UpdateChatDiffStatusReferenceURL`) using the caller's read-only `ctx` on a GET request `[E: coderd/exp_chats.go:4733-4747 · resolveChatDiffContents]`.
3. **Cross-tenant model config oracle in `putUserChatCompactionThreshold`**: `putUserChatCompactionThreshold` fetches the model config under `dbauthz.AsSystemRestricted(ctx)` without checking organization membership or model read ACLs `[E: coderd/exp_chats.go:6966-6986 · putUserChatCompactionThreshold]`. Because nonexistent IDs return 404, disabled models return 400 (`"Model config is disabled."`), and enabled models return 200, any authenticated user can probe any model config UUID across all organizations and persist preferences for unauthorized models.
4. **Impersonated chat creation checks project and file parts under caller RBAC instead of `ownerCtx`**: In `createChat`, after elevating `ownerCtx = dbauthz.As(ctx, owner)` for `ownerID != callerID` `[E: coderd/exp_chats.go:1387-1435 · createChat]`, both `validateChatProjectSelection` `[E: coderd/exp_chats.go:1441-1445 · createChat]` and `createChatInputFromRequest` `[E: coderd/exp_chats.go:1447-1450 · createChat]` still pass the caller's `ctx` instead of `ownerCtx` (unlike workspace, model, and MCP server validations at lines 1452, 1468, and 1479). This checks `GetChatProjectByID` `[E: coderd/exp_chats.go:5072-5081 · validateChatProjectSelection]` and `GetChatFileByID` `[E: coderd/exp_chats.go:7874-7886 · createChatInputFromParts]` against the caller rather than the owner, breaking creation into the owner's private project or permitting attachment of files only the caller can read.
5. **Unscoped org validation on chat ACL sharing**: Unlike `updateChatModelConfigACL`, which enforces organization membership via `validateOrganizationACLUpdate` `[E: coderd/exp_chats_model_acl.go:135-138 · updateChatModelConfigACL]`, `patchChatACL` validates principals using deployment-wide `acl.Validate` without organization scoping `[E: coderd/exp_chats_acl.go:138-150 · patchChatACL]` and `getChatACL` resolves groups with `uuid.Nil` organization ID `[E: coderd/exp_chats_acl.go:70-74 · getChatACL]`.
6. **Personal model override kill-switch gap for non-self callers**: `putUserChatPersonalModelOverride` only enforces the deployment-wide `!enabled` check when `apiKey.UserID == member.UserID` `[E: coderd/exp_chats.go:6196-6202 · putUserChatPersonalModelOverride]`. A non-deployment-admin acting on another organization member (when permitted by `UpsertChatUserModelOverride`) bypasses the `!enabled` gate.

### Correctness, Concurrency, Transactions, and Audit Findings

7. **Potential nil-map panic in `updateChatModelConfigACL`**: Unlike `patchChatACL`, which initializes nil `UserACL`/`GroupACL` maps before mutation `[E: coderd/exp_chats_acl.go:158-163 · patchChatACL]`, `updateChatModelConfigACL` calls `maps.Clone(current.UserACL)` and `maps.Clone(current.GroupACL)` directly and passes them to `applyACLReadRoles` `[E: coderd/exp_chats_model_acl.go:140-143 · updateChatModelConfigACL]`. Because `maps.Clone(nil)` returns `nil`, any row with a nil ACL map will panic when granting a role.
8. **Non-atomic multi-field writes and incomplete auditing in `updateChat` / `patchChat`**: `updateChat` applies up to eight separate mutations sequentially without a wrapping transaction (title, labels, archive/unarchive, pin order, read cursor, workspace binding, plan mode, project move) `[E: coderd/exp_chats.go:2899-3069 · updateChat]`. When a later step fails (e.g., 409 Conflict from `ArchiveChat` or `MoveChatToProject`), earlier mutations remain committed, while `patchChat` returns before assigning `aReq.New` `[E: coderd/exp_chats.go:2729-2735 · patchChat]`, omitting the partial changes from the audit log.
9. **Double HTTP response write on WebSocket upgrade failure**: `watchChats` `[E: coderd/exp_chats.go:351-359 · watchChats]` and `streamChat` `[E: coderd/exp_chats.go:3975-3982 · streamChat]` both call `httpapi.Write(ctx, rw, http.StatusInternalServerError, ...)` after `websocket.Accept(rw, r, nil)` returns an error, even though `websocket.Accept` already writes its HTTP error response (compare `watchChatGit` `[E: coderd/exp_chats.go:2427-2433 · watchChatGit]` and `watchChatDesktop` `[E: coderd/exp_chats.go:2584-2590 · watchChatDesktop]`, which only log and return).
10. **Untracked background goroutine in `patchChatACL`**: `patchChatACL` spawns an untracked goroutine to invoke `api.notifyChatShared` using `api.ctx` `[E: coderd/exp_chats_acl.go:199-205 · patchChatACL]`, with no waitgroup synchronization on server shutdown.
11. **Missing audit logging, locking, and RBAC inconsistencies across config endpoints**:
    - `putChatAdvisorConfig` has no audit logging and no advisory lock (unlike every other deployment chat config endpoint using `putChatOperationalSetting` or `InTx` + `AcquireLock`), and `getChatAdvisorConfig` performs no RBAC check and hardcodes `resp.Enabled = true` `[E: coderd/exp_chats.go:6471-6553 · getChatAdvisorConfig, putChatAdvisorConfig]`.
    - `putOrganizationChatModelOverride` `[E: coderd/exp_chats.go:5780-5877 · putOrganizationChatModelOverride]`, `putUserChatPersonalModelOverride` `[E: coderd/exp_chats.go:6182-6312 · putUserChatPersonalModelOverride]`, `upsertUserAIProviderKey` `[E: coderd/exp_chats.go:8215-8289 · upsertUserAIProviderKey]`, `deleteUserAIProviderKey` `[E: coderd/exp_chats.go:8299-8313 · deleteUserAIProviderKey]`, and `postChatFile` `[E: coderd/exp_chats.go:7053-7177 · postChatFile]` emit no audit records.
    - `createChatModelConfig` initializes `audit.InitRequest` and parses the JSON body before any RBAC check, and inside `inChatModelConfigWriteTx` calls `tx.UnsetDefaultChatModelConfigs` before `tx.InsertChatModelConfig` and provider validation (relying on tx rollback) `[E: coderd/exp_chats.go:8676-8840 · createChatModelConfig]`. In `updateChatModelConfig`, line 9002 can enter the provider lock lookup when `chatopenai.ReasoningMode(req.ModelConfig) != nil` without checking `updateParams.AIProviderID.Valid` `[E: coderd/exp_chats.go:9001-9017 · updateChatModelConfig]`.
    - Transaction discipline check: All `InTx` closures in this shard (`putChatSystemPrompt`, `putOrganizationChatSystemPrompt`, `putChatPlanModeInstructions`, `auditedChatOperationalSettingWrite`, `inChatModelConfigWriteTx` callers, `patchChatACL`, `updateChatModelConfigACL`) properly use the `tx` store handle for all DB calls inside `InTx` (no `api.Database` leakage inside transactions).

### API / Swagger Drift and Validation Gaps

12. **Missing Swagger annotations on debug run endpoints**: `getChatDebugRuns` `[E: coderd/exp_chats.go:9598-9632 · getChatDebugRuns]` and `getChatDebugRun` `[E: coderd/exp_chats.go:9634-9690 · getChatDebugRun]` have no Swagger annotations, unlike all other handlers in the file (including experimental `watchChatDesktop` `[E: coderd/exp_chats.go:2497-2506 · watchChatDesktop]`).
13. **Reasoning effort validation asymmetry**: `validateChatModelOverride` validates `reasoning_effort` against the model config's `SelectableReasoningEfforts` `[E: coderd/exp_chats.go:755-789 · validateChatModelOverrideEffort]`, whereas `createChat` `[E: coderd/exp_chats.go:1575-1577 · createChat]`, `sendChatMessage` `[E: coderd/exp_chats.go:3288-3290 · sendChatMessage]`, `patchChatMessage` `[E: coderd/exp_chats.go:3484-3487 · patchChatMessage]`, and `patchChatQueuedMessage` `[E: coderd/exp_chats.go:3826-3829 · patchChatQueuedMessage]` only check the global enum `chatprovider.IsValidReasoningEffort`, accepting effort levels unsupported by the chosen model at API ingress.

### Test Coverage Gaps Observed in This Shard

- No tests in this shard cover: (a) `resolveChatGitAccessToken` fallback behavior across multiple external auth providers, (b) `getChatDiffContents` called by shared readers vs chat owners, (c) `putUserChatCompactionThreshold` cross-organization isolation, (d) `getChatAdvisorConfig` / `putChatAdvisorConfig`, (e) `postChatFileDownloadURL` / `downloadChatFile` signed URL verification and revocation, (f) `watchChatDesktop` VNC WebSocket proxying, (g) `getChatDebugRuns` / `getChatDebugRun`, or (h) `createChat` with `ownerID != callerID` combined with `ProjectID` or `ChatInputPartTypeFile`.
- Strong test coverage exists in this shard for: chat ACL sharing lifecycle, noncanonical UUID cleanup, sub-chat ACL inheritance, and sharing kill-switch (`exp_chats_acl_test.go`); chatstate transitions, child archive rollback, and invalid-state reconciliation (`exp_chats_chatstate_test.go`); lifecycle hooks (deny, dispatch fail, notice visibility, input override file linking) (`exp_chats_hooks_test.go`); chat model ACL CRUD, workspace sharing modes, sparse updates, atomic validation, lock failures, and token scopes (`exp_chats_model_acl_test.go`); model config audit diffs including sibling default promotion/demotion (`exp_chats_model_audit_test.go`); org-scoped model list contracts (`exp_chats_model_config_list_test.go`); queued message editing and paused-chat guards (`exp_chats_queue_edit_test.go`); OpenAI reasoning mode validation (`exp_chats_reasoning_mode_test.go`); skill invocation validation (`exp_chats_skill_invocation_test.go`); and template parameter preview rendering (`exp_chats_template_parameters_test.go`).

---

## Part 6 of 17 (1 FULL files, 19692 lines)

## Summary & Key Findings

This shard consists of a single 19,692-line end-to-end HTTP, WebSocket, SSE, and database integration test suite (`coderd/exp_chats_test.go`) exercising Coder Agents chat APIs, model configuration CRUD and org-scoping, BYOK user provider keys, chat streaming/watching, message editing/queuing/promotion, file uploads and JWT-signed downloads, dynamic tool results, diff status/contents, cost rollup, system/plan-mode/operational settings and audit logging, personal and org model overrides, debug logging/runs, workspace lifecycle binding, and read-only/owner-only authorization boundaries.

### Bugs & Test Helper Defects

1. **Nil-pointer dereference latent in `failNextChatSystemPromptStore.InTx`**: `failNextChatSystemPromptStore` carries `failNextGetChatIncludeDefaultSystemPrompt *atomic.Bool`, but its `InTx` method omits that field when constructing the transaction-scoped wrapper (`[E: coderd/exp_chats_test.go:L201-L235 · failNextChatSystemPromptStore.InTx]`). Any code path invoking `GetChatIncludeDefaultSystemPrompt` inside `InTx` will panic with a nil pointer dereference at `s.failNextGetChatIncludeDefaultSystemPrompt.CompareAndSwap(true, false)` (`[E: coderd/exp_chats_test.go:L244-L249 · failNextChatSystemPromptStore.GetChatIncludeDefaultSystemPrompt]`). This currently stays hidden in `TestChatSystemPrompt/PreservesIncludeDefaultWhenOmitted` only because the handler reads via `GetChatSystemPromptConfig` instead (`[E: coderd/exp_chats_test.go:L14952-L14986 · TestChatSystemPrompt]`).
2. **Test masks HTTP 500 on unauthorized/unknown org upload**: `TestPostChatFile/WrongOrganization` accepts any status code `>= 400`, explicitly noting that `dbauthz` may return 404, 403, or 500 (`[E: coderd/exp_chats_test.go:L13517-L13530 · TestPostChatFile]`). Accepting HTTP 500 hides unhandled `sql.ErrNoRows` or authorization error translation bugs on `POST /api/v2/chats/files?organization=<unknown>`.
3. **Inverted test names after behavior changes**:
   - `TestArchiveChat/AllowsChildChatArchiveIndividually` asserts `http.StatusBadRequest` and confirms the child chat stays unarchived (`[E: coderd/exp_chats_test.go:L7433-L7476 · TestArchiveChat]`).
   - `TestUnarchiveChat/AllowsChildChatWhenParentNotArchived` asserts `http.StatusBadRequest` and confirms the legacy child chat stays archived (`[E: coderd/exp_chats_test.go:L7700-L7743 · TestUnarchiveChat]`).
4. **Weak assertions in key boundary tests**:
   - `TestPostChatFile/TooLarge` checks only `require.Error(t, err)` without asserting an expected HTTP status code (such as `413` or `400`) (`[E: coderd/exp_chats_test.go:L13463-L13472 · TestPostChatFile]`).
   - `TestPostChats/PerChatSystemPromptEmpty` only checks that system messages do not contain `"You are a Go expert."` rather than verifying the exact count or absence of an empty per-chat system prompt message (`[E: coderd/exp_chats_test.go:L1510-L1541 · TestPostChats]`).
   - `TestChatOwnerOnlyWriteHandlers/OwnerCanSendMessages` swallows any non-403 error instead of asserting `require.NoError` (`[E: coderd/exp_chats_test.go:L19591-L19612 · TestChatOwnerOnlyWriteHandlers]`).

### Security, RBAC, Tenant Isolation & Audit Coverage

5. **Desktop stream authorization gap**: `TestWatchChatDesktop` tests only `NoWorkspace` (400) on `/api/experimental/chats/{chat}/stream/desktop` (`[E: coderd/exp_chats_test.go:L14408-L14442 · TestWatchChatDesktop]`). Unlike `TestWatchChatGitAuthz` (regression for CODAGT-184 verifying a demoted user loses `/api/v2/chats/{chat}/stream/git` access with 403) (`[E: coderd/exp_chats_test.go:L14455-L14513 · TestWatchChatGitAuthz]`), there is no coverage for demoted users, non-owners, or read-only shared chat members connecting to the virtual desktop WebSocket stream.
6. **Incomplete write-handler RBAC matrices**:
   - `TestChatReadOnlySharedWriteHandlers` verifies 404 concealment for a read-only shared user across 9 write routes, but omits `CompactChat` and `ClearChat` (`[E: coderd/exp_chats_test.go:L19225-L19435 · TestChatReadOnlySharedWriteHandlers]`).
   - `TestChatOwnerOnlyWriteHandlers` verifies org admins receive 403 on 6 owner-only processing routes (`PostChatMessages`, `CompactChat`, `PatchChatMessage`, `PromoteChatQueuedMessage`, `SubmitToolResults`, `ProposeChatTitle`), but omits `ClearChat` (`[E: coderd/exp_chats_test.go:L19442-L19613 · TestChatOwnerOnlyWriteHandlers]`).
   - `TestChatDebugRuns` and `TestChatDebugRun` test non-owner 404 isolation for another regular member and cross-chat run ID isolation, but do not test whether read-only shared viewers or org admins are blocked from reading raw debug run steps (`[E: coderd/exp_chats_test.go:L16970-L17234 · TestChatDebugRuns]`).
7. **Signed download security header coverage gap**: `TestGetChatFile` verifies `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment` for PDF, SVG, and agent ZIP artifacts (`[E: coderd/exp_chats_test.go:L13596-L13676 · TestGetChatFile]`), and `TestChatFileDownloadURL` checks `Cache-Control: no-store`, JWT expiry, tampering, file-ID mismatch, revoked ACL share, and suspended user invalidation (`[E: coderd/exp_chats_test.go:L13766-L13972 · TestChatFileDownloadURL]`), but `TestChatFileDownloadURL` only redeems a PNG and does not assert `nosniff` or `attachment` disposition on `/api/v2/chats/files/{id}/download` for SVG/PDF files.
8. **Strong security invariants verified by the suite**:
   - Cure53 `CDM-02-010` regression confirms `force_on` MCP servers cannot be removed by tampering with `mcp_server_ids` on create or message send (`[E: coderd/exp_chats_test.go:L2328-L2386 · TestChats_ForceOnMCPServerEnforced]`).
   - Multi-org isolation is verified for model configs, MCP servers, workspace bindings, personal model overrides (including composite FK schema enforcement), and default model election (`[E: coderd/exp_chats_test.go:L693-L986 · TestPostChats]`, `[E: coderd/exp_chats_test.go:L5036-L5069 · TestUpdateChatModel]`, `[E: coderd/exp_chats_test.go:L16702-L16739 · TestCreateChatPersonalModelOverrideRoot]`).
   - Pre-lookup write authorization prevents unauthorized principals from probing AI provider state or hidden organizations (`[E: coderd/exp_chats_test.go:L4335-L4406 · TestCreateChatModelConfig]`).
   - Audit tests verify denied PUTs record 403 with `{}` diff and zero body leakage across system prompt, plan-mode instructions, and all 6 operational settings, and verify advisory-lock serialization prevents duplicate audit entries (`[E: coderd/exp_chats_test.go:L15293-L15321 · TestChatSystemPrompt]`, `[E: coderd/exp_chats_test.go:L15957-L16022 · TestChatPlanModeInstructions]`, `[E: coderd/exp_chats_test.go:L17448-L17496 · TestChatOperationalSettingsAuditDeniedWrites]`).
   - Workspace TTL validation guards against `int64` nanosecond overflow (`18_446_744_133_710` ms wrapping to ~1 minute) (`[E: coderd/exp_chats_test.go:L17413-L17421 · TestChatWorkspaceTTL]`).
   - Legacy un-scoped routes `/api/v2/chats/config/model-override/general` and `/api/v2/chats/config/user-personal-model-overrides` are asserted to return 404 (`[E: coderd/exp_chats_test.go:L16137-L16145 · TestChatModelOverrides]`, `[E: coderd/exp_chats_test.go:L16498-L16503 · TestUserChatPersonalModelOverrides]`).

### Concurrency, Determinism & Maintenance Issues

9. **Untracked goroutine & blocking channel risk**:
   - `TestPatchChat/Title/PublishesWatchEvent` spawns `go func() { _ = client.UpdateChat(...) }()` without joining or asserting the error (`[E: coderd/exp_chats_test.go:L7234-L7238 · TestPatchChat]`).
   - `TestManualTitleEndpointsPassOwnerSyntheticAPIKeyToAIGateway` sends unconditionally to `seenAPIKeyID` (buffer 1) inside an HTTP handler; a second unexpected request would deadlock the handler (`[E: coderd/exp_chats_test.go:L11866-L11874 · TestManualTitleEndpointsPassOwnerSyntheticAPIKeyToAIGateway]`).
10. **Non-deterministic concurrency tests**: `TestChatSystemPrompt/AuditConcurrentIdenticalPUTsSingleEntry` and `TestChatRetentionDays_AuditConcurrentIdenticalWritesSingleEntry` only release two goroutines behind a channel barrier without holding the DB advisory lock (unlike `TestChatPlanModeInstructions/AuditConcurrentIdenticalPUTsSingleEntry`, which confirms both waiters appear in `pg_locks`) (`[E: coderd/exp_chats_test.go:L15483-L15527 · TestChatSystemPrompt]`, `[E: coderd/exp_chats_test.go:L15957-L16022 · TestChatPlanModeInstructions]`, `[E: coderd/exp_chats_test.go:L17597-L17633 · TestChatRetentionDays_AuditConcurrentIdenticalWritesSingleEntry]`).
11. **Shared `http.DefaultClient` and duplicate subtests**:
    - `TestChatFileDownloadURL` and `TestSubmitToolResults/InvalidJSONOutput` use `http.DefaultClient.Do(req)` rather than an isolated test HTTP client (`[E: coderd/exp_chats_test.go:L13784-L13791 · TestChatFileDownloadURL]`, `[E: coderd/exp_chats_test.go:L18296-L18298 · TestSubmitToolResults]`).
    - Exact duplicate subtests exist in `TestCreateChatModelConfig` (`ProviderNotConfigured` vs `AIProviderIDNotConfigured`) and `TestUpdateChatModel` (`UpdateAIProviderIDNotConfigured` vs `ProviderNotConfigured`) (`[E: coderd/exp_chats_test.go:L4854-L4870 · TestCreateChatModelConfig]`, `[E: coderd/exp_chats_test.go:L4897-L4913 · TestCreateChatModelConfig]`, `[E: coderd/exp_chats_test.go:L5331-L5345 · TestUpdateChatModel]`, `[E: coderd/exp_chats_test.go:L5369-L5383 · TestUpdateChatModel]`).
    - Unused `ctx` parameters exist in local helpers `createStoredChat` and `insertChat` (`[E: coderd/exp_chats_test.go:L6685-L6703 · TestPatchChat]`, `[E: coderd/exp_chats_test.go:L17974-L17983 · TestGetChatsByWorkspace]`).

---

## Part 7 of 17 (35 FULL files, 13637 lines)

- **Shard:** `coderd-core__part07of17`
- **Source HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Coverage:** 35 files, 13,637 / 13,637 lines read (`FULL`)
- **Subsystems covered:** Experiment rules API and CEL evaluator (`coderd/experiments.go`, `coderd/experiments/*`), External Auth OAuth2/device handlers (`coderd/externalauth.go`), File upload/download (`coderd/files.go`), Git SSH keys (`coderd/gitsshkey.go`), Inbox notifications HTTP/WebSocket handlers (`coderd/inboxnotifications.go`), Agent init script (`coderd/initscript.go`), Inline MCP server validation (`coderd/inline_mcp_servers.go`), Insights endpoints (`coderd/insights.go`), Provisioner job reaper (`coderd/jobreaper/detector.go`), Latency check (`coderd/latencycheck.go`), and chat workspace file upload tests (`coderd/exp_chats_workspace_file_test.go`, `coderd/export_test.go`).

## Summary & Key Findings

### Bugs & Functional Defects

1. **Missing `return` after 500 error corrupts HTTP response body in `returnDAUsInternal`** [E: coderd/insights.go:L76-L99 · (*API).returnDAUsInternal]: When `GetTemplateInsightsByInterval` returns a non-404 error, `httpapi.Write` sends a `500 Internal Server Error` JSON payload and then falls through without returning, immediately calling `httpapi.Write(ctx, rw, http.StatusOK, resp)` and appending a second JSON object onto the response stream.
2. **Double-encoded `Content-Digest` header in `initScript`** [E: coderd/initscript.go:L40-L41 · (*API).initScript]: `base64.StdEncoding.EncodeToString(hash[:])` is formatted with `%x` (`fmt.Sprintf("sha256:%x", ...)`), which hex-encodes the base64 ASCII string instead of emitting a raw SHA-256 hex digest or RFC 9530 `sha-256=:<base64>:` header. `TestInitScript` never checks `Content-Digest` [E: coderd/initscript_test.go:L14-L67 · TestInitScript].
3. **Silent HTTP 200 on pubsub subscription failure in `watchInboxNotifications`** [E: coderd/inboxnotifications.go:L215-L218 · (*API).watchInboxNotifications]: If `api.Pubsub.SubscribeWithErr` fails, the handler logs the error and returns without writing an HTTP status or error body, causing `net/http` to reply `200 OK` with an empty body.
4. **Misleading `read_status` validation error message and unvalidated `format` query param** [E: coderd/inboxnotifications.go:L147-L156 · (*API).watchInboxNotifications] [E: coderd/inboxnotifications.go:L323-L332 · (*API).listInboxNotifications]: Both handlers report `"starting_before query parameter should be any of 'all', 'read', 'unread'."` when `read_status` is invalid (and `inboxnotifications_test.go` asserts this buggy string at lines 57 and 423 [E: coderd/inboxnotifications_test.go:L57-L57 · TestInboxNotification_Watch] [E: coderd/inboxnotifications_test.go:L423-L423 · TestInboxNotifications_List]). Additionally, `watchInboxNotifications` documents `enums(plaintext,markdown)` for `format` but never rejects unknown values [E: coderd/inboxnotifications.go:L121-L135 · (*API).watchInboxNotifications].
5. **Concurrent duplicate upload returns `201 Created` instead of `200 OK` in `postFile`** [E: coderd/files.go:L123-L168 · (*API).postFile]: The synchronous duplicate path returns `200 OK` (matching Swagger line 44), but when a concurrent `InsertFile` hits `UniqueFilesHashCreatedByKey` and refetches the existing row, execution falls through to `http.StatusCreated`.
6. **DST and zero-span edge cases in `lastReportIntervalHasAtLeastSixDays`** [E: coderd/insights.go:L772-L780 · lastReportIntervalHasAtLeastSixDays]: When `startTime == endTime`, `endTime.Sub(startTime) % (7*24h) == 0` returns `true` (treating a zero-length interval as a full week). Across a forward DST transition, `startTime.AddDate(0, 0, 6).Equal(endTime)` only handles a single 6-day range with an IANA location, not multi-week spans (e.g. 13 days across spring-forward) or RFC3339 fixed-offset parsed times, which leaves a commented-out `FIXME` test [E: coderd/insights_internal_test.go:L231-L239 · Test_parseInsightsInterval_week].
7. **Unbounded `tz_offset` in `returnDAUsInternal`** [E: coderd/insights.go:L52-L68 · (*API).returnDAUsInternal]: Unlike `insightsUserStatusCounts` (which validates via `time.LoadLocation` [E: coderd/insights.go:L331-L348 · (*API).insightsUserStatusCounts]), `returnDAUsInternal` passes arbitrary `tz_offset` integers directly into `time.FixedZone("", tzOffset*3600)` with no range check.
8. **Wall-clock vs tick-time discrepancy in `jobreaper.reapJob`** [E: coderd/jobreaper/detector.go:L192-L196 · (*Detector).run] [E: coderd/jobreaper/detector.go:L255-L259 · reapJob]: `Detector.run(t)` queries eligible jobs using tick time `t`, but `reapJob` re-validates `job.UpdatedAt.After(time.Now().Add(-jobToReap.Threshold))` against wall-clock `time.Now()`.

### Security, RBAC, Tenant Isolation & CORS

1. **Cross-user `starting_before` pagination cursor leak in `listInboxNotifications`** [E: coderd/inboxnotifications.go:L338-L344 · (*API).listInboxNotifications]: While `updateInboxNotificationReadStatus` explicitly verifies `notification.UserID == apikey.UserID` because RBAC may grant admins access to other users' inboxes [E: coderd/inboxnotifications.go:L412-L417 · (*API).updateInboxNotificationReadStatus], `listInboxNotifications` fetches `GetInboxNotificationByID(ctx, startingBefore)` without verifying ownership or handling non-`ErrNoRows` errors, allowing an elevated actor to probe another user's notification timestamp via cursor behavior.
2. **Missing authorization error mapping in `gitsshkey.go` and `files.go`** [E: coderd/gitsshkey.go:L39-L43 · (*API).regenerateGitSSHKey] [E: coderd/gitsshkey.go:L94-L101 · (*API).gitSSHKey] [E: coderd/files.go:L119-L164 · (*API).postFile]: Neither `gitSSHKey`, `regenerateGitSSHKey`, nor `postFile` checks `httpapi.IsUnauthorizedError(err)` or `dbauthz.IsNotAuthorizedError(err)`, so `dbauthz` denials surface as `500 Internal Server Error` with raw error details instead of `403 Forbidden` (unlike `agentGitSSHKey` at [E: coderd/gitsshkey.go:L150-L153 · (*API).agentGitSSHKey]).
3. **Check-then-insert/update race and 400 status on DB errors in `externalauth.go`** [E: coderd/externalauth.go:L171-L225 · (*API).postExternalAuthDeviceByID] [E: coderd/externalauth.go:L276-L329 · (*API).externalAuthCallback]: Both handlers check `GetExternalAuthLink` then branch to `InsertExternalAuthLink` or `UpdateExternalAuthLink` outside a transaction (`InTx`). Concurrent logins race on unique constraint insertion, and all DB failures in these blocks return `400 Bad Request` with raw `err.Error()` rather than `500 Internal Server Error`.
4. **Unconditional wildcard CORS and `Timing-Allow-Origin: *` in `LatencyCheck`** [E: coderd/latencycheck.go:L7-L24 · LatencyCheck]: Despite the doc comment stating `allowAll` should only be enabled in dev modes, there is no parameter and `Timing-Allow-Origin: *`, `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: *`, and `Access-Control-Allow-Methods: *` are unconditionally set (`Access-Control-Allow-Credentials: false`).
5. **Strong security controls verified in this shard:**
   - Experiment rules authorize `ResourceDeploymentConfig` read/update before parsing or compiling CEL, fail closed on every error/cancellation/malformed revision, bound CEL size (4096 runes) and cost (10,000), redact CEL diagnostics and JSON errors from logs, and filter out soft-deleted organizations' groups in `dbStore.UserAttributes` [E: coderd/experiments.go:L120-L127 · (*API).putExperimentRule] [E: coderd/experiments/condition.go:L72-L138 · compileCondition] [E: coderd/experiments/dbstore.go:L76-L83 · dbStore.UserAttributes] [E: coderd/experiments/evaluator.go:L134-L172 · (*decision).decide].
   - Inline MCP server validation enforces HTTPS (allowing HTTP only for operator-allowlisted IP literals checked via `safedial.CheckAddr`), forbids userinfo/query/fragment, rejects reserved `proxy-*`, `x-coder-*`, hop-by-hop, and MCP protocol headers, rejects case-insensitive duplicate header keys, and enforces aggregate byte limits [E: coderd/inline_mcp_servers.go:L65-L299 · validateInlineMCPServers].
   - External auth callback sanitizes redirects with `httpapi.SafeRedirectPath` [E: coderd/externalauth.go:L331-L338 · (*API).externalAuthCallback].

### Concurrency, Resource Usage & Lifecycle

1. **Wrong context passed inside `errgroup` in `insightsTemplates`** [E: coderd/insights.go:L444-L518 · (*API).insightsTemplates]: Three goroutines use `egCtx`, but the fourth (`GetTemplateParameterInsights` at line 508) passes parent `ctx`, preventing early query cancellation when a sibling query fails.
2. **Unbounded log read inside `FOR UPDATE` transaction in `jobreaper.reapJob`** [E: coderd/jobreaper/detector.go:L269-L279 · reapJob]: Fetches all logs (`CreatedAfter: 0`) for a hung job into memory inside the row-locked DB transaction solely to read the last log entry's `Stage`.
3. **Blocking `Detector.Close()` if `Start()` was not called** [E: coderd/jobreaper/detector.go:L142-L180 · (*Detector).Close]: `Close()` waits on `<-d.done`, which is only closed in `Start()`'s goroutine.
4. **Sequential external provider token refreshes in `listUserExternalAuths`** [E: coderd/externalauth.go:L379-L398 · (*API).listUserExternalAuths]: Refreshes every linked external auth provider sequentially in a loop (contradicting the stale comment at lines 400-404 claiming validation/refresh is avoided to prevent excess traffic).
5. **Discarded `CloseRead` context and double-write on WebSocket upgrade failure** [E: coderd/inboxnotifications.go:L221-L236 · (*API).watchInboxNotifications]: On `websocket.Accept` error, calling `httpapi.Write` writes a second response after `websocket.Accept` already wrote an HTTP error. Line 233 discards the context returned by `conn.CloseRead(context.Background())`.

### API & Swagger Drift

1. `handleExperimentsAvailable` declares `@Success 200 {array} codersdk.Experiment` but returns `codersdk.AvailableExperiments` (`{object}`) [E: coderd/experiments.go:L43-L49 · handleExperimentsAvailable].
2. `listUserExternalAuths` declares `@Success 200 {object} codersdk.ExternalAuthLink` but returns `codersdk.ListUserExternalAuthResponse` [E: coderd/externalauth.go:L350-L408 · (*API).listUserExternalAuths].
3. `postExternalAuthDeviceByID` omits `@Accept json` and `@Param` for `codersdk.ExternalAuthDeviceExchange` body [E: coderd/externalauth.go:L138-L153 · (*API).postExternalAuthDeviceByID].
4. `deleteExternalAuthByID` has a stale doc comment claiming it "does not revoke the token on the provider side" while actually calling `config.RevokeToken(ctx, link)` [E: coderd/externalauth.go:L82-L135 · (*API).deleteExternalAuthByID].
5. `fileByID` omits `@Param format query string false` for `?format=zip` conversion [E: coderd/files.go:L171-L182 · (*API).fileByID].
6. `updateInboxNotificationReadStatus` declares `@Success 200 {object} codersdk.Response` instead of `codersdk.UpdateInboxNotificationReadStatusResponse` and omits the request body `@Param` [E: coderd/inboxnotifications.go:L383-L455 · (*API).updateInboxNotificationReadStatus].
7. `deploymentDAUs` marks `tz_offset` required (`true`) though handler defaults to `0`, and `insightsTemplates` marks `interval` required (`true`) though empty is accepted and omits the `sections` query parameter [E: coderd/insights.go:L35-L52 · (*API).deploymentDAUs] [E: coderd/insights.go:L395-L416 · (*API).insightsTemplates].

### Test Gaps

1. **No test coverage for `Content-Digest` header** in `TestInitScript` [E: coderd/initscript_test.go:L14-L67 · TestInitScript].
2. **Untested `timezone` + `tz_offset` mutual-exclusion 400 path** in `insightsUserStatusCounts`: `TestGetUserStatusCounts` passes both via the SDK and asserts `NoError`, never exercising the raw HTTP 400 branch [E: coderd/insights.go:L324-L329 · (*API).insightsUserStatusCounts] [E: coderd/insights_test.go:L2510-L2519 · TestGetUserStatusCounts].
3. **Untested non-owner/RBAC access on `gitSSHKey` and `regenerateGitSSHKey`** [E: coderd/gitsshkey_test.go:L22-L101 · TestGitSSHKey].
4. **No unit test for `LatencyCheck` handler** (no `latencycheck_test.go` in shard) [E: coderd/latencycheck.go:L12-L25 · LatencyCheck].
5. **Sleeping synchronization in `externalauth_test.go`**: `TestExternalAuthCallback` (`FullFlow` and `AgentAPIKeyScope`) uses `time.Sleep(250 * time.Millisecond)` to coordinate background `Listen: true` goroutines [E: coderd/externalauth_test.go:L770-L770 · TestExternalAuthCallback] [E: coderd/externalauth_test.go:L845-L845 · TestExternalAuthCallback].
6. **Windows skips on inbox notification tests**: `TestInboxNotification_Watch`, `TestInboxNotifications_List`, `TestInboxNotifications_ReadStatus`, and `TestInboxNotifications_MarkAllAsRead` all skip on `runtime.GOOS == "windows"` [E: coderd/inboxnotifications_test.go:L42-L44 · TestInboxNotification_Watch].

---

## Part 8 of 17 (43 FULL files, 15920 lines)

- **Shard:** `coderd-core__part08of17`
- **Pinned HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Files Covered:** 43 (all `FULL`, 15,920 / 15,920 lines read)

## Summary & Key Findings

Part 8 covers five subsystems inside `coderd`: (1) external MCP server configuration CRUD, ACL management, RFC 9728/8414/7591/8707 OAuth2 auto-discovery and per-user token lifecycle (`coderd/mcp.go`, `coderd/mcp_acl.go`, and tests); (2) Coder's hosted Streamable HTTP MCP server and in-process `net.Pipe` delegated REST transport (`coderd/mcp_http.go`, `coderd/mcp_transport.go`, `coderd/mcp/`); (3) organization member CRUD, role assignment, and pagination (`coderd/members.go`); (4) background template and deployment metrics caching (`coderd/metricscache/`); and (5) embedded NATS cluster peer route management, connection quorum metrics, and the standalone `natsbench` benchmark CLI (`coderd/nats/`).

### Bugs, Correctness, and API/Swagger Drift

1. **Swagger response-type and parameter drift in organization member endpoints**: `paginatedMembers` declares `@Success 200 {object} []codersdk.PaginatedMembersResponse` (an array), while the handler writes a single `codersdk.PaginatedMembersResponse` object `[E: coderd/members.go:274-378 · paginatedMembers]`. `listMembers` parses `r.URL.Query().Get("q")` via `searchquery.Members`, but omits `@Param q` from its Swagger annotations `[E: coderd/members.go:207-229 · listMembers]`.
2. **Error misclassification and unconditional custom-role query in `coderd/members.go`**: `putMemberRoles` returns HTTP 400 Bad Request with raw `err.Error()` for every non-404 error from `UpdateMemberRoles`, conflating transient DB/network errors with client input errors `[E: coderd/members.go:445-459 · putMemberRoles]`. `convertOrganizationMembers` always queries `db.CustomRoles` with `OrganizationID: uuid.Nil` even when `roleLookup` is empty (all members hold only built-in roles), and propagates the error despite its comment stating display names are optional `[E: coderd/members.go:508-550 · convertOrganizationMembers]`.
3. **Asymmetric auth-type validation on MCP config update**: `createMCPServerConfig` enforces required fields for `oauth2`, `api_key`, and `custom_headers` `[E: coderd/mcp.go:428-449 · createMCPServerConfig]`, whereas `updateMCPServerConfig` enforces required fields only for `api_key` and allows switching to `oauth2` without client/auth/token URLs or to `custom_headers` with an empty `{}` map `[E: coderd/mcp.go:853-923 · updateMCPServerConfig]`.
4. **Revoked-access / concurrent-delete 500 and silent exchange error in OAuth2 callback**: Inside `mcpServerOAuth2Callback`, `tx.GetMCPServerConfigByIDForUpdate(ctx, config.ID)` runs with the user's RBAC context; if the config is deleted or the caller's ACL is revoked mid-exchange, `err` is not mapped via `httpapi.Is404Error` or `dbauthz.IsNotAuthorizedError`, returning HTTP 500 instead of 404/403 `[E: coderd/mcp.go:1359-1394 · mcpServerOAuth2Callback]`. Upstream `oauth2Config.Exchange` failures also return 502 without logging the underlying error `[E: coderd/mcp.go:1339-1346 · mcpServerOAuth2Callback]`.
5. **Silent MCP tool registration failure**: In `mcpHTTPHandler`, errors from `mcpServer.RegisterTools` and `mcpServer.RegisterChatGPTTools` are logged at warn level and ignored, causing the server to serve requests with zero tools registered instead of failing with HTTP 500 `[E: coderd/mcp_http.go:94-112 · mcpHTTPHandler]`.
6. **RFC 9728 discovery ignores `ScopesSupported` and secondary authorization servers**: `protectedResourceMetadata` decodes `ScopesSupported`, but `discoverAndRegisterMCPOAuth2` never reads it (using only `asMeta.ScopesSupported`) and only tries `prm.AuthorizationServers[0]` `[E: coderd/mcp.go:2044-2048 · protectedResourceMetadata]`, `[E: coderd/mcp.go:2362-2405 · discoverAndRegisterMCPOAuth2]`.
7. **NATS cluster nil-dereference risk and all-or-nothing peer refresh**: `setPeerAddresses` dereferences `p.Server.ClusterAddr().String()` without a nil check (unlike `SetPeerFetcher`, which guards `ClusterAddr() != nil`) `[E: coderd/nats/cluster.go:42-49 · Pubsub.SetPeerFetcher]`, `[E: coderd/nats/cluster.go:116-117 · Pubsub.setPeerAddresses]`. `parsePeerAddresses` aborts the entire refresh if a single peer address is invalid, and `filterSelfRoutes` uses exact string equality that can miss wildcard listen addresses or alternate IPv6 literal spellings `[E: coderd/nats/cluster.go:139-175 · parsePeerAddresses]`.
8. **Stale documentation comments in `natsbench` and `members.go`**: `Config` comments state round-robin `i % Replicas` node placement, whereas `buildPlan` uses seeded pseudorandom placement `rng.IntN(cfg.Replicas)` `[E: coderd/nats/natsbench/natsbench.go:38-42 · Config]`, `[E: coderd/nats/natsbench/plan.go:96-102 · buildPlan]`. `workload.listener` comments say `errors poison the run`, but the callback only logs non-drop errors and increments `dropSignals` `[E: coderd/nats/natsbench/workload.go:154-165 · workload.listener]`. `convertOrganizationMembers` has a truncated doc comment (`// We`) `[E: coderd/members.go:506-508 · convertOrganizationMembers]`.

### Security, RBAC, OAuth2, SSRF, and Tenant Isolation

1. **Unvalidated scheme on `OAuth2AuthURL` redirect**: `createMCPServerConfig` and `updateMCPServerConfig` enforce HTTPS (or loopback HTTP) on `OAuth2RevocationURL` via `mcpclient.ValidateRevocationEndpoint` `[E: coderd/mcp.go:326-334 · createMCPServerConfig]`, `[E: coderd/mcp.go:659-678 · updateMCPServerConfig]`, but neither handler (nor DCR in `discoverAndRegisterMCPOAuth2`) validates the scheme of `OAuth2AuthURL` or `OAuth2TokenURL` before `mcpServerOAuth2Connect` issues a 307 redirect to `config.OAuth2AuthURL` `[E: coderd/mcp.go:1154-1174 · mcpServerOAuth2Connect]`.
2. **Cross-org filter disabled when reading MCP ACL groups**: `mcpServerConfigACL` passes `uuid.Nil` rather than `config.OrganizationID` to `resolveACLGroups`, disabling its built-in cross-organization group filter `[E: coderd/mcp_acl.go:54-56 · mcpServerConfigACL]`, `[E: coderd/mcp_acl.go:277-290 · resolveACLGroups]`.
3. **ACL error-code inconsistency and DB error exposure as 400**: `mcpServerConfigACLAvailable` returns 404 when `ActionShare` is denied, while `mcpServerConfigACL` and `patchMCPServerConfigACL` return 403 on the same resource `[E: coderd/mcp_acl.go:42-45 · mcpServerConfigACL]`, `[E: coderd/mcp_acl.go:81-86 · mcpServerConfigACLAvailable]`, `[E: coderd/mcp_acl.go:202-205 · patchMCPServerConfigACL]`. In `validateACLOrganization`, DB lookup errors from `GetOrganizationIDsByMemberIDs` and `GetGroups` are returned as HTTP 400 `ValidationError` entries with raw `err.Error()`, and nonexistent user IDs trigger duplicate org-membership validation errors `[E: coderd/mcp_acl.go:388-428 · validateACLOrganization]`.
4. **Strong security controls verified**:
   - `user_oidc` MCP configs require deployment-level `ActionUpdate` on `ResourceDeploymentConfig` `[E: coderd/mcp.go:593-604 · authorizeUserOIDCMCPServerConfig]`, `[E: coderd/mcp.go:711-715 · updateMCPServerConfig]`.
   - OAuth2 auto-discovery and token exchange use SSRF-guarded `api.mcpHTTPClient` (with `safedial.CheckSameOriginRedirect` on token exchange) `[E: coderd/mcp.go:379-383 · createMCPServerConfig]`, `[E: coderd/mcp.go:1333-1338 · mcpServerOAuth2Callback]`.
   - RFC 8707 resource binding cookie (`mcp_oauth2_resource_<id>`) and `FOR UPDATE` row locking in `updateMCPServerConfig` and `mcpServerOAuth2Callback` prevent redeeming/storing tokens against superseded server configs `[E: coderd/mcp.go:699-710 · updateMCPServerConfig]`, `[E: coderd/mcp.go:1296-1383 · mcpServerOAuth2Callback]`.
   - `mcpDelegatedTransport` enforces strict same-origin, canonical path, non-`/api/experimental/mcp/` routing over in-process `net.Pipe` with key-ID and audience re-validation, while `mcpHTTPHandler` enforces `FeatureBrowserOnly` and `ActionSSH` before opening agent connections `[E: coderd/mcp_transport.go:61-92 · mcpDelegatedTransport.RoundTrip]`, `[E: coderd/mcp_http.go:60-86 · mcpHTTPHandler]`.
   - `mcpServerOAuth2Disconnect` uses `sql.LevelSerializable` and loads the config only after finding the user's token so non-owners cannot probe config IDs while removed org members can still disconnect `[E: coderd/mcp.go:1448-1493 · mcpServerOAuth2Disconnect]`.

### Concurrency, Performance, and Resource Lifecycle

1. **OIDC token refresh race on rotating refresh tokens**: `oidcMCPTokenSource.OIDCAccessToken` performs no per-user singleflight or locking when refreshing an expired OIDC token; concurrent MCP requests for the same user can race refresh-token rotation, causing failures (`return "", nil`) or lost writes in `UpdateUserLink` `[E: coderd/mcp.go:69-130 · oidcMCPTokenSource.OIDCAccessToken]`.
2. **Serial queries and outbound OAuth refreshes in `listMCPServerConfigs`**: Non-full-view list requests run 4 sequential `GetAuthorizedMCPServerConfigs` queries (Read, Update, Delete, Share), and all list requests serially invoke `refreshMCPUserToken` (live upstream HTTP calls) for every user token before responding `[E: coderd/mcp.go:179-249 · listMCPServerConfigs]`.
3. **N+1 queries and `sql.ErrNoRows` drop-out in `metricscache`**: `refreshTemplateBuildTimes` runs one `GetTemplateAverageBuildTime` query per non-deleted template `[E: coderd/metricscache/metricscache.go:103-116 · Cache.refreshTemplateBuildTimes]`. In `Cache.run`, receiving `sql.ErrNoRows` breaks out of the retry loop without logging or updating the cached pointers, leaving stale or empty stats for an entire refresh interval `[E: coderd/metricscache/metricscache.go:196-210 · Cache.run]`. Also `refreshDeploymentStats` omits `dbauthz.AsSystemRestricted(ctx)` while `refreshTemplateBuildTimes` applies it `[E: coderd/metricscache/metricscache.go:88 · Cache.refreshTemplateBuildTimes]`, `[E: coderd/metricscache/metricscache.go:133-162 · Cache.refreshDeploymentStats]`.
4. **Test gaps**: No test covers `updateMCPServerConfig` switching to incomplete `oauth2` or empty `custom_headers`; no test covers `mcpServerOAuth2Callback` when the user's read ACL is revoked mid-flow; no test covers `mcpHTTPHandler` with `FeatureBrowserOnly` enabled or invalid `toolset` query parameter; no test covers `putMemberRoles` or `manualOrganizationMembership` / OIDC role-sync blocks in `coderd/members_test.go`; no test covers `metricscache.Cache.run` error/retry or `sql.ErrNoRows` paths; no test covers `nats.Pubsub.SetCACache` or `nats.connTracker` disconnect/reconnect/close quorum transitions directly.

---

## Part 9 of 17 (34 FULL files, 15467 lines)

## Summary & Key Findings

This shard covers 34 files (15,467 lines total: 13 source files and 21 test files) spanning the embedded NATS pubsub backend (`coderd/nats/{pubsub,server,tls}.go`), notifications HTTP handlers (`coderd/notifications.go`), OAuth2 provider HTTP wiring and startup state (`coderd/oauth2.go`, `coderd/oauth2_provider_state.go`), and core OAuth2 provider implementation (`coderd/oauth2provider/{apps,app_secrets,authorize,metadata,pkce}.go` plus `oauth2providertest`).

### Security, RBAC, and Audit Findings

1. **Pre-RBAC `304 Not Modified` state oracle and missing audit baseline in `putNotificationsSettings`** [E: coderd/notifications.go:65-126 · API.putNotificationsSettings]: The handler reads `GetNotificationsSettings` and returns `304 Not Modified` when `bytes.Equal(settingsJSON, []byte(currentSettingsJSON))` before invoking `UpsertNotificationsSettings` (where write RBAC is enforced). Any actor who can pass the read check without write permission gets `304` on a matching `NotifierPaused` value vs `403` on a non-matching value, bypassing write RBAC on no-op PUTs. Furthermore, `aReq.Old` is never populated even though `currentSettingsJSON` was just fetched [E: coderd/notifications.go:97-110 · API.putNotificationsSettings]. Other handlers in this file (`notificationsSettings`, `notificationTemplatesByKind`, `userNotificationPreferences`, `putUserNotificationPreferences`) also omit `rbac.IsUnauthorizedError` mapping and return `500` on DB authz errors [E: coderd/notifications.go:31-53 · API.notificationsSettings] [E: coderd/notifications.go:248-343 · API.putUserNotificationPreferences].
2. **Write-RBAC skip and spurious audit entry on omitted-field `PUT /api/v2/oauth2-provider/settings`** [E: coderd/oauth2.go:271-325 · API.putOAuth2ProviderSettings]: When `req.DynamicClientRegistrationEnabled == nil`, `tx.UpsertOAuth2DCREnabled` is skipped inside `InTx`, leaving only `tx.GetOAuth2DCREnabled`. A caller with read permission but not write permission can submit `{}` and receive `200 OK` while still committing an `AuditActionWrite` entry with `Old == New` (and mismatched `ID`, zero on `Old` vs `uuid.New()` on `New`).
3. **NATS cluster mTLS dial-side verification lacks peer identity binding and misstates non-IP fallback** [E: coderd/nats/tls.go:135-173 · clusterTLS.tlsConfig] [E: coderd/nats/tls.go:356-393 · clusterTLS.verify]: Outbound cluster routes set `InsecureSkipVerify: true` and invoke `t.verify(cs, nil)`. Although comments claim dial-side relies on "chain + membership against the known peer set" [E: coderd/nats/tls.go:139-141 · clusterTLS.tlsConfig], `verify` performs only CA chain and EKU validation when `sourceIP == nil` (neither IP SAN verification nor known-peer-set membership is checked). Separately, `setCACache` logs `"cluster routes use token auth only"` when `ClusterHost` is not an IP [E: coderd/nats/tls.go:98-105 · clusterTLS.setCACache], but `New` still attaches `sopts.Cluster.TLSConfig = ct.tlsConfig()` whenever `opts.ClusterCA != nil` [E: coderd/nats/pubsub.go:336-346 · New], causing `mintLeaf` to fail handshakes rather than fall back to plaintext [E: coderd/nats/tls.go:284-287 · mintLeaf].
4. **OAuth2 provider handlers fail to map RBAC/conflict errors and drop authorization DB errors from logs**: `ListApps`, `CreateApp`, `UpdateApp`, `DeleteApp` [E: coderd/oauth2provider/apps.go:123-404 · CreateApp] and `GetAppSecrets`, `CreateAppSecret`, `DeleteAppSecret` [E: coderd/oauth2provider/app_secrets.go:18-127 · CreateAppSecret] return `500 Internal Server Error` with raw `err.Error()` for any store error (including duplicate name constraints or `dbauthz` unauthorized errors not caught in middleware). In `ProcessAuthorize`, failures from `GenerateSecret` or `db.InTx` return `500 server_error` without logging the underlying error [E: coderd/oauth2provider/authorize.go:800-850 · ProcessAuthorize].

### Bugs and API / Documentation Drift

5. **`ListApps` formats `uuid.Nil` instead of the invalid `user_id` input** [E: coderd/oauth2provider/apps.go:138-145 · ListApps]: On `uuid.Parse(rawUserID)` failure, the `400 Bad Request` detail formats `userID` (always `00000000-0000-0000-0000-000000000000`) instead of `rawUserID`.
6. **Swagger / OpenAPI annotation drift on four endpoints**:
   - `notificationDispatchMethods` annotates `@Success 200 {array} codersdk.NotificationMethodsResponse`, but returns a single `codersdk.NotificationMethodsResponse` object [E: coderd/notifications.go:174-191 · API.notificationDispatchMethods].
   - `postTestNotification` annotates `@Success 200`, but writes `204 No Content` [E: coderd/notifications.go:197-238 · API.postTestNotification].
   - `postOAuth2ProviderApp` annotates `@Success 200 {object} codersdk.OAuth2ProviderApp`, but `CreateApp` writes `201 Created` [E: coderd/oauth2.go:48-52 · API.postOAuth2ProviderApp] [E: coderd/oauth2provider/apps.go:267 · CreateApp].
   - `postOAuth2ProviderAppSecret` annotates `@Success 200 {array} codersdk.OAuth2ProviderAppSecretFull`, but `CreateAppSecret` writes `201 Created` with a single object [E: coderd/oauth2.go:97-102 · API.postOAuth2ProviderAppSecret] [E: coderd/oauth2provider/app_secrets.go:95-98 · CreateAppSecret].
7. **NATS `Options` doc drift and unguarded slice index in `registeredRedirectURIs`**:
   - `Options.MaxPending` doc says default is `128 MiB` [E: coderd/nats/pubsub.go:86-89 · Options], whereas `DefaultServerMaxPendingBytes` and `buildServerOptions` default to `512 MiB` [E: coderd/nats/pubsub.go:46 · DefaultServerMaxPendingBytes] [E: coderd/nats/server.go:25-28 · buildServerOptions].
   - `Options.PendingLimits` doc states `"Positive Msgs also sets local listener queue capacity"` [E: coderd/nats/pubsub.go:91-94 · Options], but `Subscribe` and `SubscribeWithErr` construct `pubsub.NewMsgQueue` without passing `PendingLimits.Msgs` [E: coderd/nats/pubsub.go:495-507 · Pubsub.Subscribe].
   - `registeredRedirectURIs` indexes `parsed[0]` without checking `len(parsed) == 0` [E: coderd/oauth2provider/authorize.go:477-488 · registeredRedirectURIs], which would panic on a malformed DB row returning an empty redirect list.

### Test Gaps and Test Defects

8. **Wrong template ID checked in `TestCustomNotification`** [E: coderd/notifications_test.go:413-414 · TestCustomNotification] [E: coderd/notifications_test.go:451-452 · TestCustomNotification]: `BadRequest` and `SystemUserNotAllowed` assert zero sent notifications for `TemplateTestNotification` instead of `TemplateCustomNotification`.
9. **Duplicate subtest name and parallel app-name collision risk in `TestOAuth2ProviderRevoke`** [E: coderd/oauth2_test.go:943-965 · TestOAuth2ProviderRevoke]: Two parallel subtests share the name `"DeleteApp"` (the second revokes app tokens via `RevokeOAuth2ProviderApp`), causing both to create apps named `"DeleteApp-1"` and `"DeleteApp-2"` concurrently [E: coderd/oauth2_test.go:1029-1042 · TestOAuth2ProviderRevoke].
10. **Dead/vacuous assertions in OAuth2 RFC compliance and audience tests**:
    - `TestOAuth2ProviderResourceIndicators` defines `refreshResource` and `expectRefreshError` (including `RefreshWithDifferentResource: true`) in the test table, but never reads either field in the loop [E: coderd/oauth2_test.go:1763-1819 · TestOAuth2ProviderResourceIndicators] [E: coderd/oauth2_test.go:1898-1926 · TestOAuth2ProviderResourceIndicators].
    - `TestOAuth2ProviderCrossResourceAudienceValidation` logs and passes whether the cross-resource token is rejected or accepted on `server2`, rendering the audience isolation check vacuous [E: coderd/oauth2_test.go:2023-2034 · TestOAuth2ProviderCrossResourceAudienceValidation].
    - `TestOAuth2RegistrationErrorCodes` and `TestOAuth2ManagementErrorCodes` populate `expectedError` in every test case but never assert the OAuth2 error code in the response [E: coderd/oauth2_error_compliance_test.go:59-181 · TestOAuth2RegistrationErrorCodes] [E: coderd/oauth2_error_compliance_test.go:187-284 · TestOAuth2ManagementErrorCodes].

### Notable Well-Engineered Controls

- **OAuth2 authorization error routing and scope/session enforcement** [E: coderd/oauth2provider/authorize.go:64-235 · negotiateScope] [E: coderd/oauth2provider/authorize.go:324-597 · extractAuthorizeParams]: Enforces RFC 6749 section 4.1.2.1 precedence (`failureCorruptRegistration` 500 > `failureDeliverToClient` 302 > `failureAnswerHere` 400), strips reserved callback query params (`code`, `error`, `error_description`, `state`), sanitizes `error_description` to RFC 6749 NQSCHAR capped at 2048 bytes, enforces S256 PKCE format and constant-time comparison [E: coderd/oauth2provider/pkce.go:31-59 · ValidPKCEFormat], and enforces session scope and `*:*` allow-list ceilings [E: coderd/oauth2provider/authorize.go:199-211 · withinSession].
- **Locked read-modify-write in `UpdateApp` and strict path matching in `GetProtectedResourceMetadata`**: `UpdateApp` uses `GetOAuth2ProviderAppByIDForUpdate` inside `InTx` to prevent lost redirect-URI updates [E: coderd/oauth2provider/apps.go:305-355 · UpdateApp]; `GetProtectedResourceMetadata` matches exact path suffixes before `JoinPath` to block path-traversal normalization [E: coderd/oauth2provider/metadata.go:52-76 · GetProtectedResourceMetadata].
- **Deadlock-free NATS subscription coalescing and cleanup**: `Pubsub` coalesces same-subject local subscribers onto one `*natsgo.Subscription` via per-listener `pubsub.MsgQueue`, closes `subscribeDone` before acquiring `p.mu` on error to avoid deadlocking `handleAsyncError`, and drains `unsubscribeRoutines` before closing pools and shutting down the embedded server [E: coderd/nats/pubsub.go:510-830 · Pubsub.subscribeQueue].

---

## Part 10 of 17 (43 FULL files, 15780 lines)

## Summary & Key Findings

Part 10 of `coderd-core` covers 43 files (15,780 lines, 100% read in full) spanning OAuth2 provider registration, revocation, token issuance, and validation tests (`coderd/oauth2provider`), OIDC PKI JWT-assertion auth (`coderd/oauthpki`), organizations and organization skills/ACLs/preferences (`coderd/organizations*.go`), pagination and dynamic template parameters (`coderd/pagination.go`, `coderd/parameters.go`), port-sharing and pprof labeling helpers (`coderd/portsharing`, `coderd/pproflabel`), workspace prebuild snapshots/claiming/matching (`coderd/prebuilds`), premium funnel telemetry (`coderd/premiumfunnel.go`), template presets (`coderd/presets.go`), and Prometheus OAuth2 instrumentation (`coderd/promoauth`).

### Bugs, Concurrency, and Resource Leaks

1. **Expired prebuilds on inactive/deprecated/deleted template versions are never deleted**: `PresetSnapshot.CanSkipReconciliation` checks `len(p.Expired) > 0` so inactive presets with expired prebuilds are not skipped [E: coderd/prebuilds/preset_snapshot.go:L104-L107 · PresetSnapshot.CanSkipReconciliation], yet `PresetSnapshot.handleInactiveTemplateVersion` only collects IDs from `p.Running` via `p.getOldestPrebuildIDs(len(p.Running))` and completely omits `p.Expired` [E: coderd/prebuilds/preset_snapshot.go:L399-L418 · PresetSnapshot.handleInactiveTemplateVersion]. Because `GlobalSnapshot.FilterByPreset` partitions running prebuilds into `nonExpired` and `expired` [E: coderd/prebuilds/global_snapshot.go:L77-L78 · GlobalSnapshot.FilterByPreset], any prebuild on an inactive version that also exceeds TTL or `LastInvalidatedAt` leaks indefinitely while preventing reconciliation skipping on every tick. `TestCanSkipReconciliation` omits an `inactive_with_expired_workspaces` case that would expose this invariant break [E: coderd/prebuilds/preset_snapshot_test.go:L1530-L1782 · TestCanSkipReconciliation].
2. **Nil-pointer panics and broken refresh rotation in `oauthpki`**: `NewOauth2PKIConfig` calls `pem.Decode(params.PemEncodedCert)` and dereferences `block.Bytes` without checking `block != nil` (panicking for any non-Azure IDP omitting a cert or any malformed PEM), and returns an empty error string when `ClientID == ""` [E: coderd/oauthpki/oidcpki.go:L74-L106 · NewOauth2PKIConfig]. `decodeClientKey` similarly panics when `pem.Decode` returns `nil` and only parses PKCS#1 keys [E: coderd/oauthpki/oidcpki.go:L109-L117 · decodeClientKey]. In addition, `x5t` uses `base64.StdEncoding` instead of RFC 7515 `base64.RawURLEncoding` [E: coderd/oauthpki/oidcpki.go:L48-L50,L104 · NewOauth2PKIConfig], `TokenSource` panics on nil `token` and never updates `src.refreshToken` on rotation or attaches `id_token` via `WithExtra` [E: coderd/oauthpki/oidcpki.go:L158-L283 · jwtTokenSource.Token], and `io.ReadAll(resp.Body)` has no size bound [E: coderd/oauthpki/oidcpki.go:L214 · jwtTokenSource.Token].
3. **Goroutine leak in `PubsubWorkspaceClaimListener.ListenForWorkspaceClaims`**: The listener spawns `go func() { <-ctx.Done(); cancel() }()` that remains blocked until `ctx` is canceled even if the caller explicitly invokes the returned `cancel()` function earlier (leaking permanently when called with `context.Background()`, as in `claim_test.go`) [E: coderd/prebuilds/claim.go:L82-L94 · PubsubWorkspaceClaimListener.ListenForWorkspaceClaims]. Replacing this with `context.AfterFunc` eliminates the leak.
4. **Wall-clock `time.Since` bypasses injected `quartz.Clock` in prebuild TTL expiration**: `GlobalSnapshot` carries a `quartz.Clock`, but `filterExpiredWorkspaces` checks `time.Since(prebuild.CreatedAt) > ttl` instead of `s.clock.Now().Sub(prebuild.CreatedAt) > ttl`, breaking deterministic clock control [E: coderd/prebuilds/global_snapshot.go:L132-L156 · filterExpiredWorkspaces]. Also `PresetSnapshot.getOldestPrebuildIDs` mutates the backing array of `p.Running` in place via `slices.SortFunc` [E: coderd/prebuilds/preset_snapshot.go:L472-L486 · PresetSnapshot.getOldestPrebuildIDs].
5. **Rotated OAuth2 client secret not re-bound on token refresh**: In `refreshTokenGrant`, `authenticateClient` validates the presented secret and returns the matched `OAuth2ProviderAppSecret`, but its return value is discarded and the rotated refresh token copies `dbToken.AppSecretID` from the previous row [E: coderd/oauth2provider/tokens.go:L752-L756,L868-L884 · refreshTokenGrant]. If an admin rotates to a new secret B, the client refreshes using secret B, and the admin then deletes old secret A, deleting secret A cascades and revokes tokens refreshed with secret B.
6. **Double HTTP response write on WebSocket accept failure**: `handleParameterWebsocket` calls `httpapi.Write(ctx, rw, http.StatusUpgradeRequired, ...)` after `websocket.Accept(rw, r, nil)` returns an error, even though `websocket.Accept` already writes an HTTP error response [E: coderd/parameters.go:L136-L143 · API.handleParameterWebsocket].
7. **Nil/edge bugs in `promoauth`**: When GitHub returns `x-ratelimit-reset: 0`, `limits.Reset` is zeroed (`time.Time{}`), causing `f.metrics.rateLimitReset.With(labels).Set(float64(limits.Reset.Unix()))` to publish `-62135596800` instead of `0` or `-1` [E: coderd/promoauth/github.go:L58-L63 · githubRateLimits], [E: coderd/promoauth/oauth2.go:L190-L207 · Factory.NewGithub]. `oauthHTTPClient` panics if context holds a typed nil `*http.Client` [E: coderd/promoauth/oauth2.go:L243-L275 · Config.oauthHTTPClient], `Config.Do` does not apply `ctx` to `req` [E: coderd/promoauth/oauth2.go:L223-L226 · Config.Do], and `githubRateLimits` only inspects `401` responses, missing `403`/`429` exhausted-limit headers [E: coderd/promoauth/github.go:L33-L35 · githubRateLimits].

### Security, RBAC, OAuth2 Compliance, and Redacted SEC Findings

8. **Client-existence and registration-type oracle in RFC 7592 middleware**: `RequireRegistrationAccessToken` checks `sql.ErrNoRows` (401 `"Client not found"`) and `!app.DynamicallyRegistered.Bool` (403 `"Client was not dynamically registered"`) before validating the bearer registration access token (401 `"Invalid registration access token"`), allowing an unauthenticated caller to distinguish non-existent UUIDs, static admin apps, and dynamically registered apps [E: coderd/oauth2provider/registration.go:L576-L608 · RequireRegistrationAccessToken]. Additionally, `GetClientConfiguration` returns 401 while `UpdateClientConfiguration` and `DeleteClientConfiguration` return 403 for non-DCR clients, and all three handlers re-query the DB for the app already fetched by middleware [E: coderd/oauth2provider/registration.go:L260-L277,L346-L366,L500-L520 · GetClientConfiguration].
9. **OAuth2 RFC compliance and error-format gaps**:
   - `writeOAuth2RegistrationError` bypasses `httpapi.WriteOAuth2Error` (contrary to repo OAuth2 guardrails) and omits `Cache-Control: no-store` / `Pragma: no-cache`; `Tokens` also writes 500 internal errors with `codersdk.Response{Detail: err.Error()}` (non-RFC error shape exposing raw error text) and relies on external middleware for `Cache-Control: no-store` on token responses [E: coderd/oauth2provider/registration.go:L691-L703 · writeOAuth2RegistrationError], [E: coderd/oauth2provider/tokens.go:L374-L380,L496-L506 · Tokens].
   - `validateResourceParameter` checks `u.Fragment != ""` instead of `strings.Contains(resource, "#")`, allowing an empty trailing `#` fragment prohibited by RFC 8707 [E: coderd/oauth2provider/tokens.go:L906-L925 · validateResourceParameter].
   - `RevokeToken` returns `400 invalid_request` for malformed token strings (`ErrInvalidTokenFormat`) rather than RFC 7009 section 2.2 HTTP `200 OK` [E: coderd/oauth2provider/revoke.go:L166-L173 · RevokeToken].
10. **SEC Finding (test fixtures only, redacted)**: `coderd/oauthpki/okidcpki_test.go` embeds a static test RSA private key (`testClientKey`, PEM RSA key marked `//nolint:gosec`) and a captured expired Azure AD OIDC `id_token` JWT fixture containing an employee email, tenant ID, and object/group UUIDs (redacted; fingerprint: RS256 Azure AD v2.0 JWT issued 2023-08-11, expired 2023-08-11) [E: coderd/oauthpki/okidcpki_test.go:L29-L86,L273 · TestSavedAzureADPKIOIDC].

### API, Swagger, `InTx`, and Test Gaps

11. **API / Swagger / JSON serialization drift**:
    - `templateVersionDynamicParametersWebsocket` reads `?user_id=...` without declaring `@Param user_id query` in Swagger annotations [E: coderd/parameters.go:L41-L63 · API.templateVersionDynamicParametersWebsocket].
    - `templateVersionDynamicParametersEvaluate` passes `req.OwnerID` as-is (leaving `uuid.Nil` if omitted, unlike the WebSocket handler which defaults to `httpmw.APIKey(r).UserID`) and has zero unit tests in `parameters_test.go` [E: coderd/parameters.go:L31-L39 · API.templateVersionDynamicParametersEvaluate], [E: coderd/parameters_test.go:L30-L468 · TestDynamicParametersWithTerraformValues].
    - `templateVersionPresets` returns JSON `null` instead of `[]` when a template version has no presets because `var res []codersdk.Preset` stays `nil`, and performs two non-transactional queries with an O(N*M) nested loop [E: coderd/presets.go:L24-L74 · API.templateVersionPresets].
12. **`InTx` and concurrency consistency**:
    - `CreateDynamicClientRegistration`, `RevokeToken`, `RevokeApp`, `authorizationCodeGrant`, `refreshTokenGrant`, `patchOrganizationSkill`, and `patchOrganizationSkillACL` all properly stay on the `tx` handle inside `InTx` [E: coderd/oauth2provider/registration.go:L139-L200 · CreateDynamicClientRegistration], [E: coderd/oauth2provider/tokens.go:L686-L736,L845-L889 · authorizationCodeGrant], [E: coderd/organizationskills_acl.go:L106-L144 · API.patchOrganizationSkillACL].
    - `patchOrganizationSkillPreferences` validates readable skills outside `InTx` and inserts disabled skills inside `InTx` without auditing; a concurrent skill deletion between validation and insert surfaces as HTTP 500 rather than 400/404 [E: coderd/organizationskillpreferences.go:L163-L213 · API.patchOrganizationSkillPreferences].
13. **Documentation and test-assertion defects**:
    - `TestSavedAzureADPKIOIDC` unconditionally sets `tokenRefreshed = true` right after `src.Token()` even if the refresh HTTP path was never exercised [E: coderd/oauthpki/okidcpki_test.go:L293-L300 · TestSavedAzureADPKIOIDC], and the test filename is misspelled `okidcpki_test.go`.
    - `TestExpiredPrebuilds` computes `ttlDuration := time.Duration(defaultPreset.Ttl.Int32)` (nanoseconds instead of seconds), masked by `-10*time.Second` [E: coderd/prebuilds/preset_snapshot_test.go:L790-L809 · TestExpiredPrebuilds]; `TestLatestBuildFailed` comments claim exponential backoff while `needsBackoffPeriod` computes linear backoff [E: coderd/prebuilds/preset_snapshot.go:L423-L438 · PresetSnapshot.needsBackoffPeriod]; `GenerateName` doc says 20-byte name while producing 24 bytes [E: coderd/prebuilds/util.go:L10-L25 · GenerateName]; `FindMatchingPresetID` doc claims exact bidirectional matching while the SQL query and tests verify largest-subset matching [E: coderd/prebuilds/parameters.go:L14-L16 · FindMatchingPresetID], [E: coderd/prebuilds/parameters_test.go:L81-L127 · TestFindMatchingPresetID].
    - No direct unit tests exist in this shard for `coderd/oauth2provider/revoke.go`, `coderd/oauth2provider/secrets.go`, `coderd/portsharing/portsharing.go`, `coderd/pproflabel/pproflabel.go`, `coderd/promoauth/github.go`, or `coderd/promoauth/oauth2.go` (though some may be exercised in other shards).

---

## Part 11 of 17 (81 FULL files, 15820 lines)

Pinned HEAD: 9839406ff7c97859434761d2a356d7b07183502d. Shard `coderd-core__part11of17`: 81 files, 15820 lines, all read in full (lines_read == lines).

## Summary & Key Findings

Scope covers provisioner daemon and job HTTP handlers, provisioner key helpers, pubsub channel helpers, markdown rendering and escaping, role listing, runtime config, search query parsers, the server tailnet, and the template builder (bases, catalog, compose, errors, embedded base templates).

### Bugs and correctness hazards

1. **Inverted comparison helper.** `provisionerkey.Compare` returns `subtle.ConstantTimeCompare(a, b) != 1`, so it returns true when the two hashes are NOT equal. The name says compare, the result says "differs". Any caller that treats true as a match would authenticate the wrong keys, and any caller that already compensates is relying on a trap. There is no test in this shard. [E: coderd/provisionerkey/provisionerkey.go:L50-L52 · Compare]
2. **Chats search doc drift.** The `Chats` doc comment lists `source` as "created_by_me, shared_with_me, or all", but the parser accepts only the first two and rejects `all`. The test `SourceAllInvalid` pins the rejection. [E: coderd/searchquery/search.go:L573-L576 · Chats] [E: coderd/searchquery/search.go:L634-L642 · Chats] [E: coderd/searchquery/search_test.go:L1451-L1454 · TestSearchChats]
3. **Swagger drift on provisioner daemons.** The annotation documents `limit`, `ids` ("Filter results by job IDs"), `status`, `tags`, but the handler also parses `offline` and `max_age` which are undocumented. The `ids` description says job IDs while the query filters daemon IDs (test filters by `pd1.ID`). [E: coderd/provisionerdaemons.go:L24-L28 · provisionerDaemons] [E: coderd/provisionerdaemons.go:L44-L52 · provisionerDaemons] [E: coderd/provisionerdaemons_test.go:L156-L167 · TestProvisionerDaemons]
4. **Job input echoed on decode failure.** `convertProvisionerJob` writes the raw `provisionerJob.Input` into `job.Input.Error`, which is returned to the API caller. Access to this endpoint is limited to roles with `provisioner_jobs` read, so impact is low, but the raw job input (workspace build IDs, template version data) is reflected. [E: coderd/provisionerjobs.go:L418-L423 · convertProvisionerJob]
5. **Inconsistent authz status codes for role listing.** Site roles return 403 via `httpapi.Forbidden`, org roles return 404 via `httpapi.ResourceNotFound`. Not a leak (site roles are global), but inconsistent. [E: coderd/roles.go:L29-L32 · AssignableSiteRoles] [E: coderd/roles.go:L67-L70 · assignableOrgRoles]
6. **Pubsub error context dropped.** `HandleInboxNotificationEvent` builds the unmarshal error with `xerrors.Errorf("unmarshal inbox notification event")` and omits the underlying error, unlike `chatstateupdate.go` and `chatwatchevent.go` which wrap it. [E: coderd/pubsub/inboxnotification.go:L24-L28 · HandleInboxNotificationEvent] [E: coderd/pubsub/chatstateupdate.go:L60-L64 · HandleChatStateUpdate]
7. **Reflect panic if misused.** `runtimeconfig.create[T]` does `reflect.New(reflect.TypeOf(zero).Elem())`, which panics when T is not a pointer type. The `EntryValue` constraint does not enforce a pointer. [E: coderd/runtimeconfig/util.go:L7-L11 · create] [E: coderd/runtimeconfig/entry.go:L69-L87 · RuntimeEntry.Resolve]

### Concurrency, leaks, resources

8. **Ticket map never pruned.** `doExpireOldAgents` deletes `connectionTimes[agentID]` but never deletes `m.tickets[agentID]`; `ensureAgent` replaces it with a fresh map only when the agent is re-added. One empty map per agent ever contacted is retained for the life of the process. No test in this shard exercises expiry. [E: coderd/tailnet.go:L777-L779 · ensureAgent] [E: coderd/tailnet.go:L829-L850 · doExpireOldAgents]
9. **`acquireTicket` indexes a map entry that must exist.** `m.tickets[agentID][id] = struct{}{}` relies on `ensureAgent` having run first; a missing entry would panic on a nil map. Today the only caller order is safe. [E: coderd/tailnet.go:L783-L794 · acquireTicket] [E: coderd/tailnet.go:L503-L504 · acquireAgent]
10. **Dial goroutine detached from request.** The code documents that the HTTP transport keeps dialing after the request ends, mitigated by `proxyDialTimeout` (1 minute) and the `dialState` shared via context with a mutex. [E: coderd/tailnet.go:L306-L309 · proxyDialTimeout] [E: coderd/tailnet.go:L335-L343 · dialState]
11. **Peer diagnostics are single-flight.** `peerDiagnostics` uses a one-slot channel so at most one goroutine blocks on WireGuard engine locks; the reader goroutine releases the slot after the read returns, so a stuck read holds the slot indefinitely and later callers time out as `diagnostics_timeout`. Covered by `TestRecordAgentUnreachable_DiagnosticsSlot`. [E: coderd/tailnet.go:L576-L595 · peerDiagnostics] [E: coderd/tailnet_internal_test.go:L355-L414 · TestRecordAgentUnreachable_DiagnosticsSlot]
12. **Log follower listener safety.** `logFollower.follow` assigns `f.ctx` before subscribing and deliberately avoids reassigning it afterwards because `listener` reads it on the pubsub goroutine. All channel writes in `listener` pair with `<-f.ctx.Done()`. Cancel is deferred twice to avoid an in-memory pubsub deadlock. [E: coderd/provisionerjobs.go:L543-L598 · follow] [E: coderd/provisionerjobs.go:L665-L688 · listener]
13. **`baseIncludedModules` caches an error forever.** `sync.OnceValues` stores a render failure for the process lifetime; `BaseIncludedModules` converts that into a nil list silently, so `Compose` would then skip the collision check. [E: coderd/templatebuilder/bases.go:L337-L380 · baseIncludedModules] [E: coderd/templatebuilder/compose.go:L109-L112 · Compose]
14. **Cached slices and maps handed to callers.** `BaseExtraFiles`, `BaseVariables` and `BaseAgents` return the cached manifest data; `Compose` places the cached extra-files map into `ComposeResult.ExtraFiles` directly. A caller that mutates the result would corrupt later composes. `LoadModules` copies the slice shallowly, which protects ordering but not nested slices. [E: coderd/templatebuilder/bases.go:L293-L308 · BaseVariables] [E: coderd/templatebuilder/bases.go:L421-L427 · BaseExtraFiles] [E: coderd/templatebuilder/compose.go:L76-L83 · Compose] [E: coderd/templatebuilder/catalog.go:L66-L74 · LoadModules]

### Security, RBAC, SSRF, injection, tenant isolation

15. **Workspace app proxy skips TLS verification by design.** `InsecureSkipVerify: true` with a nolint, documented as accommodating self-signed workspace apps over the established tunnel. Traffic is confined to the wireguard tunnel keyed by agent ID. `http.Transport.Proxy` is cleared so environment proxies are not honored, which `TestServerTailnet_ReverseProxy_ProxyEnv` verifies. [E: coderd/tailnet.go:L151-L160 · NewServerTailnet] [E: coderd/tailnet.go:L41-L52 · init] [E: coderd/tailnet_test.go:L235-L262 · TestServerTailnet_ReverseProxy_ProxyEnv]
16. **Reverse proxy host rewrite prevents cross-agent connection reuse.** `ReverseProxy` rewrites the target host to the agent's tailnet IP so cached connections are per agent; `NotReusedBetweenAgents` tests this. [E: coderd/tailnet.go:L218-L226 · ReverseProxy] [E: coderd/tailnet_test.go:L530-L582 · TestServerTailnet_ReverseProxy]
17. **Provisioner job and daemon listing is org-scoped with explicit authz.** Both handlers authorize `policy.ActionRead` on `ResourceProvisionerJobs.InOrg(org.ID)` and return 404 on deny; member denial is tested. The job resources path uses `AsSystemRestricted` for several lookups, so its security depends on the caller authorizing the job first (the caller lives outside this shard). [E: coderd/provisionerjobs.go:L100-L104 · handleAuthAndFetchProvisionerJobs] [E: coderd/provisionerdaemons.go:L37-L42 · provisionerDaemons] [E: coderd/provisionerjobs.go:L213-L303 · provisionerJobResources] [E: coderd/provisionerjobs_test.go:L276-L296 · TestProvisionerJobs]
18. **Search queries resolve names through the caller's DB context.** `parseOrganization`, `parseUser`, `parseGroup` use generic "does not exist, or you are unauthorized" messages, avoiding an existence oracle. Group parsing falls back to the default organization for bare names. [E: coderd/searchquery/search.go:L760-L777 · parseOrganization] [E: coderd/searchquery/search.go:L806-L859 · parseGroup]
19. **Notification markdown is hardened against injection.** `EscapeMarkdown` escapes inline-critical characters everywhere, block-start characters only at line start, folds line breaks before `=~:`, drops control characters (SMTP header injection), caps indentation to 3 spaces, and escapes backtick because a fence info string reaches `class="language-..."`. `HTMLFromNotificationMarkdown` drops Autolink, Tables, DefinitionLists, MathJax. `Safelink` plus `safeURL` (padding capacity to avoid an `IsSafeURL` out-of-range panic) blocks `javascript:` and `data:`. Known residual: values wrapped in a code span still show backslashes. [E: coderd/render/escape.go:L9-L41 · EscapeMarkdown] [E: coderd/render/markdown.go:L116-L131 · HTMLFromNotificationMarkdown] [E: coderd/render/markdown.go:L145-L197 · renderHTMLUnsafe] [E: coderd/render/escape_sink_internal_test.go:L272-L285 · TestEscapeMarkdownResiduals]
20. **Shared renderer behavior change.** `HTMLFromMarkdown` also gained Safelink, so fragment and bare relative links silently stop rendering for `OIDCConfig.SignupsDisabledText`. Tests pin this as a deliberate behavior change. [E: coderd/render/markdown.go:L122-L124 · HTMLFromMarkdown] [E: coderd/render/escape_sink_internal_test.go:L245-L270 · TestHTMLFromMarkdownSafelink]
21. **`InnerTextFromMarkdown` uses goldmark `WithUnsafe`.** Raw HTML is passed to a tokenizer and only text tokens are returned, with `script` and `style` bodies skipped, so output is plain text. Panics are recovered into an error. [E: coderd/render/markdown.go:L23-L26 · innerTextMarkdown] [E: coderd/render/markdown.go:L205-L247 · InnerTextFromMarkdown]
22. **Template builder rejects HCL injection and secrets in base variables.** `mergeBaseVariables` and `mergeModuleVariables` drop computed and sensitive variables from caller input, validate types via `validateVariableValue` (defined outside this shard), and tests assert `${var.evil}` is rejected with "interpolation". The registry URL is normalized and credentials are not echoed in the error. [E: coderd/templatebuilder/compose.go:L171-L226 · mergeBaseVariables] [E: coderd/templatebuilder/compose.go:L346-L403 · mergeModuleVariables] [E: coderd/templatebuilder/compose_test.go:L351-L367 · TestCompose] [E: coderd/templatebuilder/compose_test.go:L666-L676 · TestComposeBaseHonorsRegistryMirror]
23. **Shell quote injection surface in base templates.** `userdata.sh.tftpl` and the GCP Linux startup script wrap the agent init script in single quotes (`sh -c '${init_script}'`). A quote inside the script breaks the wrapper. The init script is generated by the coder provider, so this is a robustness issue rather than a user-input injection. [E: coderd/templatebuilder/bases/aws-linux/cloud-init/userdata.sh.tftpl:L2 · userdata] [E: coderd/templatebuilder/bases/gcp-linux/main.tf.tmpl:L127 · google_compute_instance.dev]
24. **Agent token placed in VM metadata.** DigitalOcean `cloud-config.yaml.tftpl` writes `CODER_AGENT_TOKEN` into a systemd unit via user data (visible to anyone who can read droplet metadata). Docker and Kubernetes bases pass the token as a container env var. This is the upstream template design, flagged for operators. [E: coderd/templatebuilder/bases/digitalocean-linux/cloud-config.yaml.tftpl:L32 · coder-agent.service] [E: coderd/templatebuilder/bases/digitalocean-linux/main.tf.tmpl:L286-L291 · digitalocean_droplet.workspace]
25. **Supply chain and pinning in the quickstart base.** The install script pipes `deb.nodesource.com/setup_22.x` to `sudo bash`, fetches the latest Go from `go.dev/VERSION`, and runs `sh.rustup.rs`, all unpinned and unverified. [E: coderd/templatebuilder/bases/quickstart/install-languages.sh.tftpl:L40 · install node] [E: coderd/templatebuilder/bases/quickstart/install-languages.sh.tftpl:L57-L58 · install go] [E: coderd/templatebuilder/bases/quickstart/install-languages.sh.tftpl:L71 · install rust]
26. **Stale or insecure defaults in embedded templates.** AWS and Azure Linux pin Ubuntu 20.04 (end of standard support); GCP Windows pins a 2022-02-15 image and enables `serial-port-enable`; GCP Linux uses `debian-11`. [E: coderd/templatebuilder/bases/aws-linux/main.tf.tmpl:L153 · aws_ami.ubuntu] [E: coderd/templatebuilder/bases/azure-linux/main.tf.tmpl:L257-L258 · azurerm_linux_virtual_machine.main] [E: coderd/templatebuilder/bases/gcp-windows/main.tf.tmpl:L44 · google_compute_disk.root] [E: coderd/templatebuilder/bases/gcp-windows/main.tf.tmpl:L77 · google_compute_instance.dev] [E: coderd/templatebuilder/bases/gcp-linux/main.tf.tmpl:L44 · google_compute_disk.root]

### API/UI drift inside embedded templates

27. **Wrong flag icons in AWS Windows regions.** Osaka, Mumbai, Singapore and Sydney use the Korean flag emoji path `1f1f0-1f1f7` while the AWS Linux base uses the correct country icons. [E: coderd/templatebuilder/bases/aws-windows/main.tf.tmpl:L30-L49 · coder_parameter.region] [E: coderd/templatebuilder/bases/aws-linux/main.tf.tmpl:L33-L52 · coder_parameter.region]
28. **Docker README refers to a Dockerfile that the base does not ship.** It says "Edit the `Dockerfile` and run `coder templates push`" and describes an image "built by Docker socket", but `main.tf.tmpl` only pulls `image = ...` and the base has no Dockerfile. [E: coderd/templatebuilder/bases/docker/README.md:L54-L65 · Architecture] [E: coderd/templatebuilder/bases/docker/main.tf.tmpl:L164-L170 · docker_container.workspace]
29. **Quickstart uses a different container image than the other container bases.** Quickstart hardcodes `codercom/enterprise-base:ubuntu`, while docker and kubernetes default to `codercom/example-base:ubuntu`, and the container image is not a base variable for quickstart. [E: coderd/templatebuilder/bases/quickstart/main.tf.tmpl:L226-L228 · docker_container.workspace] [E: coderd/templatebuilder/bases/docker/base.json:L5-L7 · default_context]
30. **GCP README says "mounted to root"** and links an AWS ephemeral example; the template boots from a persistent root disk with `auto_delete = false`. Text is accurate for the disk but the AWS link is off topic. [E: coderd/templatebuilder/bases/gcp-linux/README.md:L56-L59 · Architecture]

### Test gaps

31. **`TestDefaultBaseRenderContext` is partly vacuous.** The `VMBasesHaveNoContainerImage` list includes `azure-windows`, which does not exist, and the check passes because unknown IDs return an empty context. `AllBaseTemplatesHaveDefaults` assigns `_ = rc` and asserts nothing. [E: coderd/templatebuilder/bases_test.go:L80-L104 · TestDefaultBaseRenderContext]
32. **Untested search parsers.** `searchquery.Members`, `AIBridgeModels`, `AIBridgeClients` have no cases; `AIBridgeSessions` has only a `provider_name` case. [E: coderd/searchquery/search.go:L261-L303 · Members] [E: coderd/searchquery/search.go:L498-L553 · AIBridgeModels] [E: coderd/searchquery/search_test.go:L1856-L1865 · TestAIBridgeSessions]
33. **No tests for `provisionerkey`, `proxyhealth`, `runtimeconfig` namespacing, pubsub helpers, or MultiAgentController expiry** in this shard. `runtimeconfig` tests only cover the deployment resolver, not `OrganizationResolver` isolation. [E: coderd/runtimeconfig/entry_test.go:L14-L77 · TestEntry] [E: coderd/runtimeconfig/resolver.go:L51-L76 · NamespacedResolver]
34. **Provisioner job pagination.** `provisionerJobs` and `provisionerDaemons` expose `limit` only (default 50), no offset or cursor, so an org with more than the limit cannot page the rest; tests assert only the default and explicit limit. [E: coderd/provisionerjobs.go:L108-L131 · handleAuthAndFetchProvisionerJobs] [E: coderd/provisionerjobs_test.go:L140-L146 · TestProvisionerJobs]
35. **Runtime config has no cache, and `DeleteRuntimeConfig` does not wrap errors.** The package doc lists a pubsub-backed cache as TODO. [E: coderd/runtimeconfig/doc.go:L1-L10 · package doc] [E: coderd/runtimeconfig/resolver.go:L47-L49 · StoreResolver.DeleteRuntimeConfig]

### Architecture notes

- `ServerTailnet` exposes Prometheus metrics (`derp_connects_total`, `open_connections`, `connections_total`, `agent_unreachable_total` by reason, `await_reachable_seconds`) and classifies unreachability by peer state (`no_node`, `peer_lost`, `no_handshake`, `handshake_stale`, `handshake_ok`, `diagnostics_timeout`, `client_canceled`). [E: coderd/tailnet.go:L78-L141 · NewServerTailnet] [E: coderd/tailnet.go:L624-L645 · unreachableReason]
- `InmemTailnetDialer` pings the database before dialing and wraps failure in `codersdk.ErrDatabaseNotReachable`. [E: coderd/tailnet.go:L900-L905 · InmemTailnetDialer.Dial] [E: coderd/tailnet_test.go:L650-L679 · TestDialFailure]
- Template builder embeds `modules/` and `bases/` via `go:embed`, parses `.tf.tmpl` as Go templates at load, leaves `.tftpl` as raw extra files, and validates manifests with `DisallowUnknownFields`. [E: coderd/templatebuilder/bases.go:L30-L38 · basesFS] [E: coderd/templatebuilder/bases.go:L161-L179 · parseManifest]
- Pubsub helpers define channels `ai_providers_changed`, `chat:config_change`, `chat:update:{id}`, `chat:ownership`, `chat:owner:{id}`, `inbox_notification:owner:{id}`, `provisioner_key_deleted:{id}`. [E: coderd/pubsub/aiproviderschangedevent.go:L11 · AIProvidersChangedChannel] [E: coderd/pubsub/chatstateupdate.go:L15-L23 · ChatStateUpdateChannel]
- `swagger_request_interceptor.js` forces `credentials = "omit"` to stop cookie and header auth competing in Swagger UI. [E: coderd/swagger_request_interceptor.js:L12-L15 · requestInterceptor]
- `listExternalScopes` is registered without `@Security`, and its test calls it without a session, so it is a public catalog endpoint. [E: coderd/scopes_catalog.go:L11-L30 · listExternalScopes] [E: coderd/scopes_catalog_api_test.go:L14-L30 · TestListPublicLowLevelScopes]

---

## Part 12 of 17 (67 FULL files, 13631 lines)

Pinned HEAD: 9839406ff7c97859434761d2a356d7b07183502d. Scope: 67 files, 13631 lines, all read in full (lines_read == lines).
Areas: `coderd/templatebuilder/*` (embedded module catalog, renderer, validator, golden fixtures), `coderd/templatebuilder_handler.go`, `coderd/templates.go`, `coderd/templates_meta_update.go`, `coderd/templateversions.go` and their tests.

## Summary & Key Findings

Severity legend: P1 = likely real bug or security-relevant, P2 = correctness or API drift, P3 = hygiene or test gap.

### Bugs and correctness

1. **P1 double HTTP write inside `InTx` on template name race (template builder create).** The closure writes a 409 response and returns `nil`, so the outer code continues and writes a second 201 response with a zero-value `dbTemplate`. The audit commit also runs with a zero template. [E: coderd/templatebuilder_handler.go:L656-L662 · templateBuilderCreateTemplate] and the fallthrough write [E: coderd/templatebuilder_handler.go:L712-L714 · templateBuilderCreateTemplate]. Fix: return a sentinel error, map it after the tx.
2. **P1 nil-pointer panic on `err.Error()` when the query returns zero rows and a nil error.** The guard is `if err != nil || len(jobs) == 0` and the body calls `err.Error()`. Six sites: [E: coderd/templateversions.go:L65-L70 · templateVersion], [E: coderd/templateversions.go:L197-L202 · patchTemplateVersion], [E: coderd/templateversions.go:L796-L801 · fetchTemplateVersionDryRunJob], [E: coderd/templateversions.go:L996-L1001 · templateVersionByName], [E: coderd/templateversions.go:L1079-L1084 · templateVersionByOrganizationTemplateAndName], [E: coderd/templateversions.go:L1183-L1188 · previousTemplateVersionByOrganizationTemplateAndName].
3. **P1 double response write in `templateVersionsByTemplate`.** When a job is missing for a version, the code writes a 500 and then does `return err` where `err` is nil in that scope. The tx commits, the outer `err != nil` check is false, and a second 200 is written. [E: coderd/templateversions.go:L937-L944 · templateVersionsByTemplate] and [E: coderd/templateversions.go:L955 · templateVersionsByTemplate]. HTTP writes inside `InTx` closures (also at L868-L915) are an anti-pattern: a response is sent for a tx that may roll back or retry.
4. **P1 map aliasing mutates the audit "Old" template.** `groupACL: template.GroupACL` shares the map, and `delete(out.groupACL, ...)` removes the everyone group from `template` itself. `aReq.Old = template` in the handler therefore loses the entry, so the audit diff will not show the removal. The unit test compares only the resolved struct, not the input. [E: coderd/templates_meta_update.go:L102 · resolveTemplateMetaUpdate], [E: coderd/templates_meta_update.go:L168-L173 · resolveTemplateMetaUpdate], [E: coderd/templates.go:L675 · patchTemplateMeta], test gap [E: coderd/templates_meta_update_internal_test.go:L413-L419 · TestResolveTemplateMetaUpdate]. Fix: clone the map before delete.
5. **P2 create-template error path loses unique-violation handling.** `InsertTemplate` errors are wrapped with `%s` (not `%w`) and there is no `IsUniqueViolation` mapping, so a name race between the pre-check at L231 and the insert returns 500 instead of 409. The patch path does map it. [E: coderd/templates.go:L457 · postTemplateByOrganization], [E: coderd/templates.go:L231-L251 · postTemplateByOrganization], contrast [E: coderd/templates.go:L851-L863 · patchTemplateMeta]. Same `%s` wrapping at L471, L495, L511.
6. **P2 wrong or inconsistent validation field names.** `dormantTTL < 0` reports field `time_til_dormant_autodeletion_ms` (copy of the next check) [E: coderd/templates.go:L402-L407 · postTemplateByOrganization]. Patch uses `time_til_dormant_ms` and `time_til_dormant_autodelete_ms` [E: coderd/templates.go:L728-L733 · patchTemplateMeta]. Create reports `max_port_share_level` while patch reports `max_port_sharing_level` [E: coderd/templates.go:L373 · postTemplateByOrganization], [E: coderd/templates.go:L741 · patchTemplateMeta].
7. **P2 deprecation notifications use the caller's authz context.** `GetWorkspaces` runs as the requesting admin, so owners of workspaces the admin cannot see are silently skipped. Delete uses `AsSystemRestricted` for the same query. [E: coderd/templates.go:L877-L879 · notifyUsersOfTemplateDeprecation] vs [E: coderd/templates.go:L85-L87 · deleteTemplate]. Notification and admin lookups are also synchronous in the request path [E: coderd/templates.go:L124-L138 · deleteTemplate].
8. **P2 template-to-organization consistency not checked on version create.** `req.TemplateID` is loaded with `GetTemplateByID` but the template's `OrganizationID` is never compared with the route organization before `InsertTemplateVersion` links it. Relies on store authz only. Needs confirmation against middleware. [E: coderd/templateversions.go:L1513-L1529 · postTemplateVersionsByOrganization], [E: coderd/templateversions.go:L1743-L1758 · postTemplateVersionsByOrganization].
9. **P2 `err`/`file` shadowing in `postTemplateVersionsByOrganization`.** `var file`, `var err` are redeclared with `:=` inside the example branch (`tar, err :=`, `file, err :=`). It works only because `req.FileID` is re-read at L1608, but it is fragile. [E: coderd/templateversions.go:L1538-L1608 · postTemplateVersionsByOrganization]. `req.Provisioner` flows into `database.ProvisionerType(...)` unvalidated in this file [E: coderd/templateversions.go:L1681 · postTemplateVersionsByOrganization].
10. **P3 closures in `InTx` reuse the outer `err` variable** (data race free but unidiomatic and flagged by the repo's InTx guidance): [E: coderd/templates.go:L432-L436 · postTemplateByOrganization], [E: coderd/templates.go:L756-L773 · patchTemplateMeta], [E: coderd/templateversions.go:L1449-L1459 · patchActiveTemplateVersion], [E: coderd/templatebuilder_handler.go:L630-L634 · templateBuilderCreateTemplate]. A single-statement `InTx` in patchActiveTemplateVersion adds no atomicity.

### Template builder (security and robustness)

11. **P2 template builder create endpoint resolves the org before authorizing.** `GetOrganizationByID` runs first and returns a distinct 404 message ("Organization not found.") versus the generic `ResourceNotFound` used after authz, giving a small org-existence oracle; also telemetry is emitted for it. [E: coderd/templatebuilder_handler.go:L343-L364 · templateBuilderCreateTemplate]. Template name, display name, description, icon are not validated here (the classic path relies on the SDK request type) [E: coderd/templatebuilder_handler.go:L366-L371 · templateBuilderCreateTemplate].
12. **P2 request holds an HTTP worker for up to 2 minutes polling the DB and does not cancel the provisioner job on timeout.** [E: coderd/templatebuilder_handler.go:L265-L267 · templateBuilderCreateTemplateTimeout], [E: coderd/templatebuilder_handler.go:L717-L752 · waitForProvisionerJob], [E: coderd/templatebuilder_handler.go:L548-L561 · templateBuilderCreateTemplate]. Orphan unlinked template versions result on timeout or failure.
13. **P2 unbounded request surfaces.** Module list, per-module variable maps, and session `ModuleIDs`/`EventType` strings are forwarded to telemetry without a size or enum check in the handler. [E: coderd/templatebuilder_handler.go:L762-L794 · templateBuilderSession], [E: coderd/templatebuilder_handler.go:L229-L240 · templateBuilderCompose]. Tests expect 400 for a missing session ID and invalid event type, so validation must live in the SDK request type (not visible in this shard). [E: coderd/templatebuilder_handler_test.go:L346-L380 · TestTemplateBuilderSession].
14. **P2 sensitive value handled inconsistently in the catalog.** `claude-code` declares `anthropic_api_key` as `sensitive:false` and the template inlines it as `{{ .Variables.anthropic_api_key }}`, so the key is written into the generated `.tf` and tar (stored in the files table), whereas aider, amazon-q, claude-code OAuth and codex route secrets via `var.*` with `sensitive = true`. [E: coderd/templatebuilder/modules/claude-code/module.json:L28-L36 · anthropic_api_key], [E: coderd/templatebuilder/modules/claude-code/claude-code.tf.tmpl:L13 · module "claude-code"], contrast [E: coderd/templatebuilder/modules/codex/codex.tf.tmpl:L2-L7 · variable "openai_api_key"]. No secret values were found in this shard; this is a design finding only.
15. **P2 HCL injection defence is blacklist-style.** `validateStringValue` rejects `${` and `%{` and escapes `\`, `"`, `\n`, `\r`, but not tabs or other control characters, and callers pass already-quoted HCL expressions in tests (`"\"https://...\""`), so the contract of what `Variables` values mean (raw vs HCL literal) is unclear between wizard path and the compose test. [E: coderd/templatebuilder/validate.go:L54-L86 · validateStringValue, hclQuote], [E: coderd/templatebuilder_compose_test.go:L56-L58 · TestTemplateBuilderCompose]. `isSimpleJSONValue` uses `interface{}` and accepts `float64` as its only numeric type (alongside `string`, `bool`, and `nil`). [E: coderd/templatebuilder/validate.go:L104-L118 · isSimpleJSONValue].
16. **P3 `ExtractAgentResourceNames` always suffixes `[0]` for `for_each`** which is wrong for map/set keyed agents (index 0 is invalid for `for_each`). Comment and tests cover `count` only. [E: coderd/templatebuilder/render.go:L155-L159 · ExtractAgentResourceNames].
17. **P3 `ExtractModuleNames` silently returns nil on parse error**, hiding broken templates from callers. [E: coderd/templatebuilder/render.go:L198-L202 · ExtractModuleNames].
18. **P3 fixture quality.** `digitalocean-linux.tf.golden` snapshots a default `project_uuid` of `test-project_uuid` that fails the file's own 36-char validation, and the Osaka/Mumbai/Singapore/Sydney options in `aws-windows.tf.golden` reuse the Korean flag emoji (copy error in the base template); `kubernetes.tf.golden` renders `config_path = false == true ? ... : null` (template artifact). Goldens embed workspace agent tokens in user_data/env as references only (no literal secrets). [E: coderd/templatebuilder/testdata/digitalocean-linux.tf.golden:L14-L29 · variable "project_uuid"], [E: coderd/templatebuilder/testdata/aws-windows.tf.golden:L30-L48 · coder_parameter.region], [E: coderd/templatebuilder/testdata/kubernetes.tf.golden:L17 · provider "kubernetes"].
19. **P3 module catalog pins and defaults.** Modules default `agentapi_version` to `v0.10.0`, and `claude-code` `claude_code_version` default is `latest` and `codex_version` is `latest` (unpinned installs at workspace start). `q_install_url` is user-overridable (download source; SSRF-like only at workspace side). [E: coderd/templatebuilder/modules/claude-code/module.json:L56-L63 · claude_code_version], [E: coderd/templatebuilder/modules/codex/module.json:L38-L46 · codex_version], [E: coderd/templatebuilder/modules/amazon-q/module.json:L151-L159 · q_install_url]. `jetbrains` `download_base_link`/`releases_base_link` and `code-server`/`vscode-web` `offline`, `use_cached` are also operator-overridable. Template headers: module templates `aider`, `amazon-q`, `claude-code`, `codex` begin with an empty line and declare top-level `variable` blocks inside module snippets, which would collide if two such modules ever share a variable name (e.g. both declare `api_key`).

### API and Swagger drift

20. **P2 Swagger says `Response` but the handler writes a bare JSON string** on archive/unarchive. [E: coderd/templateversions.go:L1373 · setArchiveTemplateVersion] vs [E: coderd/templateversions.go:L1283 · postArchiveTemplateVersion].
21. **P2 `templateVersionByName` documents `{array} codersdk.TemplateVersion` but returns a single object.** [E: coderd/templateversions.go:L965 · templateVersionByName], [E: coderd/templateversions.go:L1019 · templateVersionByName].
22. **P2 `convertTemplateVersion` always emits a non-nil `TemplateID` pointer, producing the zero UUID for versions without a template** instead of null. [E: coderd/templateversions.go:L2001 · convertTemplateVersion].
23. **P3 status code inconsistency for unfinished import jobs:** rich-parameters returns 425, variables returns 403, dry-run create returns 425. [E: coderd/templateversions.go:L300-L304 · templateVersionRichParameters], [E: coderd/templateversions.go:L477-L481 · templateVersionVariables], [E: coderd/templateversions.go:L533-L537 · postTemplateVersionDryRun].
24. **P3 Swagger on `fetchTemplates` documents `/api/v2/templates` on a factory func**, and `templatesByOrganization` carries the org route. Create response documents 200 while handler returns 201. [E: coderd/templates.go:L181 · postTemplateByOrganization], [E: coderd/templates.go:L535 · postTemplateByOrganization]. Builder compose swagger lacks `@Failure` entries (400/404) while the handler returns both. [E: coderd/templatebuilder_handler.go:L200-L208 · templateBuilderCompose].
25. **P3 dry-run job access returns 403 for wrong job type but 404 for missing job** (existence oracle limited to UUID space). [E: coderd/templateversions.go:L790-L807 · fetchTemplateVersionDryRunJob].

### RBAC / tenant isolation observations (no confirmed bypass)

26. Builder endpoints authorize `ActionRead`/`ActionCreate` on `ResourceTemplate.AnyOrganization()`, and the create path re-authorizes `InOrg`. Session telemetry requires `ActionCreate` (template admin). [E: coderd/templatebuilder_handler.go:L50, L148, L212, L361, L768 · Authorize calls]. No compose test covers a non-admin member (only the session test does). [E: coderd/templatebuilder_handler_test.go:L405-L423 · MemberCannotSubmit].
27. Dry-run create/cancel/read gate on workspace-in-org RBAC, with a version/job binding check. Good. [E: coderd/templateversions.go:L514-L518, L726-L730, L809-L829 · dry-run handlers].
28. `templateVersionExternalAuth` escalates to `AsExternalAuthCoordinator` only after a create-workspace-for-owner authz check. [E: coderd/templateversions.go:L359-L366 · templateVersionExternalAuth].
29. `dynamicTemplateVersionTags` evaluates user-supplied Terraform via `preview.Preview` in the coderd process from an in-memory tar/zip; there is no size cap visible in this file and a TODO notes non-string TFVars are coerced to string. [E: coderd/templateversions.go:L1826-L1861 · dynamicTemplateVersionTags], [E: coderd/templateversions.go:L1847-L1852 · dynamicTemplateVersionTags]. The classic path extracts the archive to `CacheDir` temp dir. [E: coderd/templateversions.go:L1890-L1904 · classicTemplateVersionTags].

### Tests and gaps

30. **P3 test gaps for the builder create path:** no success path, no timeout/cancel/provisioner-failure (network/auth classification) end-to-end, no cross-org or non-admin create test, no test for the 409 inside-tx race (finding 1). [E: coderd/templatebuilder_handler_test.go:L426-L523 · TestTemplateBuilderCreateTemplateFailureTelemetry].
31. **P3 stale comments in patch tests** describe a 304 Not Modified path ("surfaced as an error by the SDK") that the handler no longer implements; assertions use `NoError`. [E: coderd/templates_test.go:L1830-L1835 · TestPatchTemplateMeta], [E: coderd/templates_test.go:L1969-L1971 · TestPatchTemplateMeta], handler returns 200 always [E: coderd/templates.go:L873 · patchTemplateMeta].
32. **P3 `time.Sleep` used to force `updatedAt` ordering** (against repo testing guidance) and a non-parallel subtest group. [E: coderd/templates_test.go:L1016 · TestPatchTemplateMeta], [E: coderd/templates_test.go:L512-L513 · TestPostTemplateByOrganization]. `TestTemplateMetrics` is skipped for flakiness. [E: coderd/templates_test.go:L2252 · TestTemplateMetrics].
33. **P3 no tests visible in this shard for** `postArchiveTemplateVersions`, `patchActiveTemplateVersion`, dry-run endpoints, deprecation notifications, and `templateVersionsByTemplate` double-write (these may live in `templateversions_test.go`, another shard).
34. Positive: `TestTemplatesListSingleAuthorizePrepare` guards against redundant partial evaluation [E: coderd/templates_test.go:L46-L72 · TestTemplatesListSingleAuthorizePrepare]; `TestResolveTemplateMetaUpdate` table covers nil-vs-zero semantics per field [E: coderd/templates_meta_update_internal_test.go:L100-L476 · TestResolveTemplateMetaUpdate]; golden snapshots cover all ten bases [E: coderd/templatebuilder/render_test.go:L425-L467 · TestBaseTemplateSnapshot].

---

## Part 13 of 17 (60 FULL files, 13817 lines)

Pinned HEAD: `9839406ff7c97859434761d2a356d7b07183502d`. Shard scope: 60 files, 13,817 lines, all read in full (`lines_read == lines`). Areas: template version API tests, insights golden fixtures, Terraform parameter fixtures, `coderd/tracing`, `coderd/updatecheck`, `coderd/usage`, `coderd/userauth.go` (password, GitHub OAuth2, OIDC, convert-login, OTP reset), and `coderd/userpassword`.

## Summary & Key Findings

### Security and auth (userauth.go, userpassword)

1. **Account takeover guard via linked_id (strong, well tested).** `findLinkedUser` looks up by linked ID first, falls back to email only for first-time or legacy (empty `linked_id`) links, and returns `errLinkedIDAlreadyBound` when an existing link has a different `linked_id` [E: coderd/userauth.go:L2221-L2282 · findLinkedUser]. `oauthLogin` repeats the check after `UpdateUserLink` to handle a concurrent backfill race [E: coderd/userauth.go:L1955-L1968 · oauthLogin]. Tests pin both GitHub and OIDC paths, including issuer change and the insecure opt-in [E: coderd/userauth_test.go:L427-L487 · TestUserOAuth2Github/EmailFallbackBlockedByExistingLink; coderd/userauth_test.go:L1808-L1871 · TestUserOIDC/OIDCEmailFallbackBlockedByExistingLink; coderd/userauth_test.go:L1990-L2040 · TestUserOIDC/OIDCEmailFallbackBlockedByIssuerChange].
2. **Insecure escape hatch exists by design.** `OIDCConfig.EmailFallback` sets `AllowInsecureLinkedIDMismatch`, which skips the mismatch check and keeps the old `linked_id` [E: coderd/userauth.go:L1189-L1194 · OIDCConfig.EmailFallback; coderd/userauth.go:L1547 · userOIDC]. This is the main residual takeover surface for IdP brokers. Tests prove it does not bypass the signup gate [E: coderd/userauth_test.go:L2176-L2210 · TestUserOIDC/OIDCInsecureEmailFallbackDoesNotCreateUsers].
3. **Fail-closed `email_verified`.** Missing or unrecognised claim types are treated as unverified; `coerceEmailVerified` handles bool, string, `json.Number`, float64, ints [E: coderd/userauth.go:L1370-L1403 · userOIDC; coderd/userauth.go:L2319-L2344 · coerceEmailVerified; coderd/userauth_internal_test.go:L10-L65 · TestCoerceEmailVerified]. Note the `IgnoreEmailVerified` flag still allows unverified emails and only logs a warning [E: coderd/userauth.go:L1402 · userOIDC].
4. **Claim precedence nuance.** With `MergedClaimsSourceUserInfo`, userinfo claims override id_token claims (including `email` and `email_verified`); the code comment itself questions this [E: coderd/userauth.go:L1316-L1319 · userOIDC]. `sub` is always taken from the verified id_token, so linked ID is not affected. With `MergedClaimsSourceAccessToken` the id_token wins [E: coderd/userauth.go:L1325-L1328 · userOIDC].
5. **Wrong format verb (bug).** `fmt.Sprintf("Email in OIDC payload isn't a string. Got: %t", emailRaw)` uses `%t` for a non-bool value, so the user sees `%!t(float64=3.14159)` rather than a type name [E: coderd/userauth.go:L1362-L1367 · userOIDC]. The test only asserts status 400 [E: coderd/userauth_test.go:L1249-L1256 · TestUserOIDC/EmailNotAString].
6. **InTx misuse: response written inside the transaction.** `postChangePasswordWithOneTimePasscode` calls `rw.WriteHeader(http.StatusNoContent)` inside the `InTx` closure before commit. If the commit fails or the closure is retried, the 204 is already sent and the later `httpapi.Write(500)` cannot change it; a retry would double write the header [E: coderd/userauth.go:L446-L456 · postChangePasswordWithOneTimePasscode]. Error branches that call `httpapi.Write(400)` then `return nil` commit the transaction, which is harmless here but confirms the pattern mixes HTTP output with DB scope [E: coderd/userauth.go:L395-L414 · postChangePasswordWithOneTimePasscode].
7. **InTx closure mutates outer state across retries.** `oauthLogin` appends `clearOAuthConvertCookie()` to the outer `cookies` slice and reassigns `params.User` inside the closure; a serialization retry would duplicate the cookie. The code uses `sync.OnceFunc` for the dormant audit but not for cookies [E: coderd/userauth.go:L1739-L1773 · oauthLogin].
8. **Redundant double write on first link.** When `link.UserID == uuid.Nil` the code calls `InsertUserLink`, then the next `if link.UserID != uuid.Nil` immediately calls `UpdateUserLink` with the same data [E: coderd/userauth.go:L1921-L1953 · oauthLogin].
9. **OTP reset flow.** Same 204 response for unknown email (enumeration defence), but it still calls `UpdateUserHashedOneTimePasscode` with `uuid.Nil` ID and logs the unknown email at Warn level (PII and log-injection surface) [E: coderd/userauth.go:L262-L306 · postRequestOneTimePasscode]. No rate limiting is visible in this file. Password reset revokes all API keys via `DeleteAPIKeysByUserID(dbauthz.AsAPIKeyRevoker(...))`, and a test proves token revocation and one-time use [E: coderd/userauth.go:L432-L438 · postChangePasswordWithOneTimePasscode; coderd/userauth_test.go:L2872-L2925 · TestUserForgotPassword/CanChangePassword]. Whether the query clears the OTP columns on `UpdateUserHashedPassword` cannot be verified from this shard (the audit copy clears them at L440-L443).
10. **Convert-login cookie attributes are inconsistent.** `postConvertLoginType` sets `coder_oauth_convert_jwt` with only `Secure` and hard-coded `SameSite=Lax`, whereas logout and the session cookie use `HTTPCookies.Apply` (SameSite and `__Host-` prefix support) [E: coderd/userauth.go:L201-L211 · postConvertLoginType; coderd/userauth.go:L702-L708 · postLogout]. `clearOAuthConvertCookie` sets neither Secure nor SameSite [E: coderd/userauth.go:L2288-L2294 · clearOAuthConvertCookie]. A deployment with `EnableHostPrefix` or `SameSite=none` (as exercised by `TestOIDCOauthLoginWithExisting`) may not clear or send this cookie consistently [E: coderd/userauth_test.go:L57-L122 · TestOIDCOauthLoginWithExisting].
11. **Mixed pointer and value `idpsync.HTTPError` returns.** `oauthLogin` returns `&idpsync.HTTPError{...}` (pointer) in several branches but `convertUserToOauth` and `wrongLoginTypeHTTPError` return value types [E: coderd/userauth.go:L1790-L1796 · oauthLogin; coderd/userauth.go:L2100-L2103 · convertUserToOauth; coderd/userauth.go:L2296-L2308 · wrongLoginTypeHTTPError]. Correctness depends on `idpsync.IsHTTPError` using `errors.As` for both forms (not in this shard; verify).
12. **GitHub org and team checks dereference pointers.** `*membership.Organization.Login` and `*selectedMembership.Organization.Login` assume non-nil; a membership with nil `Organization` would panic the handler [E: coderd/userauth.go:L920-L923 · userOAuth2Github; coderd/userauth.go:L962-L964 · userOAuth2Github]. Tests only supply populated structs. Team membership state is not checked for "active" (only org membership is) [E: coderd/userauth.go:L956-L975 · userOAuth2Github].
13. **GitHub device-flow redirect builds an unescaped URL.** `"/login/device?state=" + state` [E: coderd/userauth.go:L784-L791 · GithubOAuth2Config.AuthCodeURL]. State comes from `httpmw.OAuth2` so risk is low, but it is not URL-encoded.
14. **`GithubComUserID` update happens after the login transaction commits** and a failure returns 500 after the session was created but before cookies are set [E: coderd/userauth.go:L1111-L1133 · userOAuth2Github].
15. **Swagger drift candidates.** Public endpoints carry `@Security CoderSessionToken`: `userAuthMethods`, `userOAuth2GithubDevice`, `userOAuth2Github` (callback), `userOIDC` (callback) [E: coderd/userauth.go:L793-L799 · userAuthMethods; coderd/userauth.go:L828-L834 · userOAuth2GithubDevice; coderd/userauth.go:L875-L880 · userOAuth2Github; coderd/userauth.go:L1218-L1223 · userOIDC]. Router wiring is outside this shard, so confirm against `coderd.go` and `docs/reference/api`. Also `userAuthMethods` has two identical consecutive `if api.OIDCConfig != nil` blocks [E: coderd/userauth.go:L804-L809 · userAuthMethods].
16. **Body size limit on login is tested** (413, no cookie) [E: coderd/userauth_test.go:L146-L170 · TestUserLogin/BodyTooLarge].
17. **userpassword.** PBKDF2-SHA256 at 65535 iterations, 16-byte salt, constant-time compare, and a lazily generated simulated hash for empty stored hashes to keep timing flat [E: coderd/userpassword/userpassword.go:L21-L53 · simulatedHash; coderd/userpassword/userpassword.go:L75-L110 · Compare]. `init()` drops iterations to 1 when any CLI arg starts with `-test.` and no arg equals `server`, so a production binary run with a `-test.` flag and a non-`server` subcommand would use weak hashing (low risk, but the guard is argument-sniffing) [E: coderd/userpassword/userpassword.go:L55-L70 · init]. `Compare` trusts the iteration count in the stored hash (DB-controlled) [E: coderd/userpassword/userpassword.go:L96-L104 · Compare]. A malformed stored hash yields a 500 from `loginRequest`, a distinguishable response from 401 [E: coderd/userauth.go:L580-L587 · loginRequest]. `Validate` limits length in bytes, not runes [E: coderd/userpassword/userpassword.go:L140-L151 · Validate].
18. **Test gap: userpassword tests are linux-only** (`//go:build linux`), so `Compare` and `Validate` have no coverage on macOS or Windows CI [E: coderd/userpassword/userpassword_test.go:L1-L5 · userpassword_test].

### Tracing (coderd/tracing)

19. **`ClientSessionID` panics when the middleware did not run for the route.** The context key is set only for requests matching `routePatterns`; any caller on another path panics with "developer error" [E: coderd/tracing/httpmw.go:L33-L40 · ClientSessionID; coderd/tracing/httpmw.go:L70-L83 · Middleware]. `Middleware` also panics when the writer is not a `*StatusWriter` [E: coderd/tracing/httpmw.go:L97-L100 · Middleware], and `StatusWriter.Flush` panics for non-flushers [E: coderd/tracing/status_writer.go:L113-L119 · StatusWriter.Flush].
20. **Client-controlled session ID is validated and gated.** 32-char lowercase hex only, extracted from baggage or query string, and only on matching routes; tests cover precedence, malformed values, and non-matching routes [E: coderd/tracing/httpmw.go:L110-L172 · sessionIDFromRequest; coderd/tracing/httpmw_test.go:L130-L267 · Test_Middleware_SessionID]. Query credentials are kept out of span names and attributes (regression test) [E: coderd/tracing/httpmw_test.go:L562-L603 · Test_Middleware/QueryCredentialsNotExported].
21. **Double `span.End()`.** `Middleware` defers `span.End()` and `EndHTTPSpan` also calls it; harmless in OTel but redundant [E: coderd/tracing/httpmw.go:L90-L91 · Middleware; coderd/tracing/httpmw.go:L211-L212 · EndHTTPSpan].
22. **OTLP exporter uses `WithInsecure()` unconditionally** for the default exporter; otel errors are swallowed [E: coderd/tracing/exporter.go:L130-L137 · DefaultExporter; coderd/tracing/exporter.go:L99-L100 · TracerProvider]. The Honeycomb API key travels in a gRPC header over TLS (not logged here) [E: coderd/tracing/exporter.go:L139-L146 · HoneycombExporter]. Datadog shutdown has a comment admitting goroutines are not wound down [E: coderd/tracing/exporter.go:L55-L59 · TracerProvider].
23. **Deprecated API.** `trace.NewNoopTracerProvider()` is used in `util.go`, while `httpmw.go` uses the `noop` package [E: coderd/tracing/util.go:L15-L18 · init; coderd/tracing/httpmw.go:L20 · imports].
24. **`StatusWriter` only keeps the last written error body** (acknowledged) and does stack capture only in dev or test [E: coderd/tracing/status_writer.go:L65-L84 · StatusWriter.Write; coderd/tracing/status_writer.go:L43-L57 · StatusWriter.WriteHeader].
25. **`PostgresDriver` uses `TraceQueryWithoutArgs`**, which avoids leaking bind values into spans [E: coderd/tracing/postgres.go:L14-L25 · PostgresDriver].
26. **`SlogSink` copies all log fields to span events** with a lossy `uint64` to `int64` conversion; any sensitive log field would flow to the tracing backend [E: coderd/tracing/slog.go:L21-L42 · SlogSink.LogEntry; coderd/tracing/slog.go:L93-L96 · slogFieldsToAttributes].

### Update check and usage

27. **Update check HTTP client is unbounded.** `io.ReadAll(resp.Body)` for the error path and `json.NewDecoder(resp.Body)` have no size cap; uses `http.DefaultClient` by default; URL is configurable by Options (operator-controlled, low SSRF risk) [E: coderd/updatecheck/updatecheck.go:L187-L198 · Checker.update; coderd/updatecheck/updatecheck.go:L62-L67 · New]. The goroutine is started in `New` and closed via `Close`; the tests use `goleak` [E: coderd/updatecheck/updatecheck_test.go:L154-L156 · TestMain].
28. **`updateCheck` handler** echoes the current version when disabled or when no row exists, otherwise `semver.Compare` with the `-devel` suffix stripped [E: coderd/updatecheck.go:L22-L60 · API.updateCheck]. Annotation has no `@Security` tag (consistent with a public endpoint; confirm in router).
29. **Usage events.** `usagetypes` is deliberately import-restricted because it is shared with the Tallyman repo; `ParseEvent` rejects unknown fields and trailing data [E: coderd/usage/usagetypes/events.go:L1-L10 · package doc; coderd/usage/usagetypes/events.go:L57-L77 · ParseEvent]. AGPL build gets a no-op `Inserter` [E: coderd/usage/inserter.go:L39-L58 · AGPLInserter]. Test gaps: `HBAISeats` negative-count validation, `IsDiscrete`/`IsHeartbeat`, and the `UsageEventType.Valid` switch are not directly tested [E: coderd/usage/usagetypes/events_test.go:L69-L78 · TestParseEventWithType/HBAISeatsV1].

### Template version tests

30. **Provisioner tag injection is tested.** Template admins cannot choose another owner: `scope=user` with a spoofed `owner` resolves to the caller's user ID, and `scope=organization` with a spoofed owner resets to empty owner; request tags override workspace tags [E: coderd/templateversions_test.go:L484-L543 · TestPostTemplateVersionsByOrganization/WorkspaceTags]. A TODO questions whether user-scope tags should be honored at all [E: coderd/templateversions_test.go:L484-L487 · WorkspaceTags].
31. **External auth cross-user RBAC.** Org admin can read another user's external auth state via `user_id`; a plain member gets 403 [E: coderd/templateversions_test.go:L1051-L1149 · TestTemplateVersionsExternalAuth/ForAnotherUser, ForAnotherUserUnauthorized].
32. **Prebuild preset validation** fails import only when `prebuilds.instances > 0` [E: coderd/templateversions_test.go:L793-L895 · TestTemplateVersionPresetValidation].
33. **Test hygiene issues.** The message-limit test only asserts `require.Error` with no status or message check [E: coderd/templateversions_test.go:L73-L91 · TestTemplateVersion/Message limit exceeded]. The dry-run "Pending" test deletes all rows from `provisioner_daemons` using raw SQL [E: coderd/templateversions_test.go:L1811-L1812 · TestTemplateVersionDryRun/Pending]. No cross-organization negative read test for template versions exists in this file (tenant isolation untested here).
34. **Test hygiene in userauth_test.go.** `time.Sleep` is used for OTP expiry, against repo guidance [E: coderd/userauth_test.go:L2927-L2948 · TestUserForgotPassword/OneTimePasscodeExpires]. `fmt.Printf("cookie: %+v\n", cookie)` prints session and convert cookies into test output [E: coderd/userauth_test.go:L2394-L2397 · TestUserOIDC/BadJWT]. A detached doc comment for `TestOIDCSkipIssuer` sits above `TestOIDCDomainErrorMessage` [E: coderd/userauth_test.go:L2681-L2693 · TestOIDCDomainErrorMessage]. `TestUserLogin/UserDeleted` ignores the `DeleteUser` error [E: coderd/userauth_test.go:L172-L184 · TestUserLogin/UserDeleted].

### Fixtures

35. **Insights goldens** are static JSON for template and user-activity reports, including a `-03:00` São Paulo timezone case and parameter usage with case-sensitive values (`ABC` vs `abc`) [E: coderd/testdata/insights/template/multiple_users_and_workspaces_week_other_timezone_(São_Paulo).json.golden:L1-L147 · golden; coderd/testdata/insights/template/parameters_yesterday_and_today_deployment_wide.json.golden:L1-L132 · golden]. Filenames contain non-ASCII characters, parentheses and commas, which can hurt portability on some filesystems.
36. **Terraform fixtures** pin `coder/coder` 2.5.3 and a vendored `jetbrains_gateway` module under a committed `.terraform` directory; `public_key/plan.json` has empty key values and no secrets [E: coderd/testdata/parameters/modules/main.tf:L1-L12 · terraform; coderd/testdata/parameters/public_key/plan.json:L19-L36 · plan]. No secrets were found in this shard (SEC findings: none).

---

## Part 14 of 17 (22 FULL files, 15708 lines)

Pinned HEAD: 9839406ff7c97859434761d2a356d7b07183502d. Scope: users, user secrets, user skills, webpush (handler plus dispatcher), workspace agent port share, workspace agents (REST, websocket, external auth). 22 files, 17,160 lines, all read in full (lines_read == lines for every file).

## Summary & Key Findings

### Architecture notes

- User lifecycle handlers all follow one pattern: `audit.InitRequest` plus `defer commitAudit()`, set `aReq.Old` and `aReq.New`, then write JSON. [E: coderd/users.go:L440-L449 · postUser] [E: coderd/users.go:L671-L683 · deleteUser]
- `CreateUser` is the single user creation path. It runs `InsertUser`, `InsertGitSSHKey` and `InsertOrganizationMember` inside one `InTx` and enqueues admin notifications only after commit. [E: coderd/users.go:L2061-L2181 · API.CreateUser]
- User secrets are protected by three layers: handler validation (`codersdk.ValidateCreateUserSecretRequest`), a PATCH post-state check under `SELECT ... FOR UPDATE`, and DB triggers or CHECK constraints (`user_secrets_per_user_*`, `CheckUserSecretsEnabledRequiresTarget`). [E: coderd/usersecrets.go:L485-L531 · patchUserSecret] [E: coderd/usersecrets.go:L653-L705 · userSecretLimitResponse, userSecretInjectionTargetValidationErrors]
- Personal skills share the create and update machinery (`createSkill`, `updateSkill`, `skillWriteErrors`) with org and project skills. Constraint names raised by trigger functions are hand-declared because dbgen does not emit them. [E: coderd/userskills.go:L253-L283 · skillWriteErrors.write] [E: coderd/userskills.go:L33-L37 · skillsPerUserLimitConstraint]
- Webpush dispatcher has a per-user subscription cache with a generation counter plus singleflight to avoid stale refills after `InvalidateUser`, and a dial-time SSRF guard. [E: coderd/webpush/webpush.go:L307-L330 · subscriptionsForUser] [E: coderd/webpush/webpush.go:L352-L371 · subscriptionGeneration, storeSubscriptions] [E: coderd/webpush/webpush.go:L499-L530 · newSSRFSafeHTTPClient]

### Security, RBAC, SSRF, tenant isolation

1. SSRF defence is two-layer and well tested. URL-level validation rejects non-https, userinfo, localhost and IP literals in private, loopback, link-local, multicast and unspecified ranges. The dialer `Control` hook re-checks the resolved IP, which defeats DNS rebinding. Response header and body sizes and total timeout are bounded. [E: coderd/webpush.go:L77-L111 · validateWebpushEndpoint] [E: coderd/webpush/webpush.go:L33-L47 · MaxResponseBodyBytes, pushRequestTimeout, maxResponseHeaderBytes] [E: coderd/webpush/webpush_test.go:L702-L753 · TestSSRFPrevention]
2. SSRF residual gaps (low): the guard relies on `netip` helpers, which do not cover CGNAT 100.64.0.0/10 or other non-global ranges (for example 192.0.0.0/24, 198.18.0.0/15). IPv4-mapped IPv6 handling relies on stdlib unmapping and is not covered by a test case. Redirects are followed by `http.Client` defaults, so each hop is re-checked by the dialer but no explicit `CheckRedirect` exists. [E: coderd/webpush/webpush.go:L518-L524 · newSSRFSafeHTTPClient] [E: coderd/webpush_internal_test.go:L13-L136 · TestValidateWebpushEndpoint]
3. `postUserWebpushSubscription` makes an outbound request (`WebpushDispatcher.Test`) before inserting. A user-supplied endpoint that fails (unreachable, blocked by the SSRF dialer, non-2xx) returns 500, not 400. This leaks the internal error string in `Detail` and mislabels a client fault as a server fault. [E: coderd/webpush.go:L49-L55 · postUserWebpushSubscription]
4. No per-user cap on webpush subscriptions and no per-user rate limit on the subscription test endpoint (each call triggers an outbound HTTPS request). [E: coderd/webpush.go:L34-L75 · postUserWebpushSubscription]
5. Stale-subscription cleanup deletes on HTTP 400, 403, 404 and 410. A 403 can also be caused by VAPID key misconfiguration or key rotation, which would mass-delete valid subscriptions. The code documents this tradeoff for Apple but a deployment-wide VAPID problem would drop every user's subscriptions. [E: coderd/webpush/webpush.go:L54-L63 · isStaleSubscriptionStatus]
6. `Dispatch` swallows the 410 status as success but deletes the row, and for non-stale statuses above 202 returns an error that includes up to 64 KiB of the remote body in the error string, which then may reach logs or API responses via `postUserPushNotificationTest` Detail. [E: coderd/webpush/webpush.go:L255-L264 · Webpusher.Dispatch] [E: coderd/webpush.go:L191-L199 · postUserPushNotificationTest]
7. Owner-only break-glass email change: guarded by `slices.Contains(actor.RBACRoles, RoleOwner)` using the DB roles slice rather than the RBAC `Authorize` path, and it returns 404 for non-owners. It revokes target API keys with `AsAPIKeyRevoker` in the same transaction. Audit `Old` is set to the actor first, then replaced by the target inside the tx closure (retry on serialization failure would re-run the closure, which is safe because it reassigns). [E: coderd/users.go:L843-L969 · putUserEmailExperimental]
8. `putUserEmailExperimental` is not in swagger by design (`x-apidocgen skip`) but also is under `/api/experimental`; it does not honour `DisablePasswordAuth` or login type, and the test explicitly asserts OIDC and GitHub users can be updated. This is intentional per tests but means an email change on an SSO account may desynchronize identity linking. [E: coderd/users_test.go:L1285-L1326 · TestUpdateUserEmailExperimental]
9. Password change flow: users must supply `OldPassword` when changing their own; owners only may change another owner's password; all API keys deleted atomically with the hash update. Note `Authorize(ActionUpdatePersonal)` is checked before the body is read, and the same 404 is returned to auditors regardless of password correctness (tested). [E: coderd/users.go:L1711-L1856 · putUserPassword] [E: coderd/users_test.go:L1795-L1827 · TestUpdateUserPassword/AuditorCantTellIfPasswordIncorrect]
10. Login-timing: tests pin a regression where an empty stored hash matched a hardcoded simulated hash. The login handler itself is outside this shard, only its tests are present. [E: coderd/users_test.go:L239-L255 · TestPostLogin/NonexistentUser401]
11. `putUserRoles` passes caller-supplied role names straight to `UpdateUserRoles` and maps any non-auth error to 400 with `err.Error()` as the message, which can echo internal DB error text. [E: coderd/users.go:L1949-L1962 · putUserRoles]
12. `deleteUser` counts workspaces with `AsSystemRestricted` to prevent a user admin from deleting users with hidden workspaces (tested). It then runs `UpdateUserDeletedByID` outside any transaction, and the notification fan-out is best-effort. [E: coderd/users.go:L692-L723 · deleteUser] [E: coderd/users_test.go:L558-L594 · TestDeleteUser/CountCheckIncludesAllWorkspaces]
13. `userOIDCClaims` uses `AsSystemRestricted` to read the user link, scoped to the API key's own user. Safe by construction but depends on `apiKey.UserID`. [E: coderd/users.go:L85-L132 · userOIDCClaims]
14. `userDebugOIDC` returns raw `link.Claims` (full claims JSON including potentially sensitive claims) to whoever passes the route middleware for `{user}`. The swagger marks it skipped. Authorization is only via the route group (not visible in this shard). [E: coderd/users.go:L48-L74 · userDebugOIDC]
15. Workspace agent external auth: match-only (GIT_ASKPASS) fallback scans every deployment provider and picks the LAST regex match (no `break`), so overlapping regexes silently choose the last configured provider. The template-scoped path reports a collision instead of guessing, but the fallback path does not. [E: coderd/workspaceagents.go:L2225-L2232 · workspaceAgentsExternalAuth]
16. External auth token release is authorized with `ActionReadPersonal` on the workspace owner's user object, evaluated against the agent's actor, before any link lookup. Good early rejection. [E: coderd/workspaceagents.go:L2253-L2260 · workspaceAgentsExternalAuth]
17. Agent-callable paths widen to `AsSystemRestricted` in several places: template version read for declared providers, chat refresh. The inputs are server-derived (agent token), so they are safe, but they are privileged code paths worth keeping in a review list. [E: coderd/workspaceagents.go:L2376-L2384 · workspaceAgentsExternalAuthDeclaredCandidates] [E: coderd/workspaceagents.go:L2702-L2751 · workspaceAgentRefreshChatContext]
18. Workspace agent coordinate: authz is `ActionSSH` on the combined workspace and agent object, returns 404 on denial. Tunnel audit is fire-and-forget (`go a.api.logTunnelConnection`) with a 3 s context derived from `api.ctx`; the goroutine is not tracked by `WebsocketWaitGroup`, so shutdown can drop audit rows. [E: coderd/workspaceagents.go:L1331-L1334 · workspaceAgentClientCoordinate] [E: coderd/workspaceagents.go:L1411-L1419 · connectionLogTunnelAuditor.Audit]
19. Port share routes rely entirely on `httpmw.WorkspaceParam` plus route-level RBAC. The handlers do not call `api.Authorize`, are not audited (no `audit.InitRequest`), and the AGPL authorizer ignores the template max share level (acknowledged in the test comment). Public share level creation is therefore allowed to any workspace updater under AGPL. [E: coderd/workspaceagentportshare.go:L25-L113 · postWorkspaceAgentPortShare] [E: coderd/workspaceagentportshare_test.go:L79-L88 · TestPostWorkspaceAgentPortShare]

### Bugs and correctness

20. `patchWorkspaceAgentLogs` returns 400 for DB failures in `GetWorkspaceByAgentID` (should be 500). It does so in two places. [E: coderd/workspaceagents.go:L248-L255 · patchWorkspaceAgentLogs] [E: coderd/workspaceagents.go:L280-L287 · patchWorkspaceAgentLogs]
21. `patchWorkspaceAgentAppStatus` also maps a workspace lookup failure to 400. [E: coderd/workspaceagents.go:L318-L325 · patchWorkspaceAgentAppStatus]
22. `workspaceAgentListContainers` label parsing splits on `=` and requires exactly two parts, so label values that contain `=` are rejected with 400. Keys with empty values (`a=`) pass. [E: coderd/workspaceagents.go:L925-L936 · workspaceAgentListContainers]
23. `watchWorkspaceAgentMetadata` logs `slog.Error(err)` where `err` is the stale outer variable (nil at that point) for the bad-length batch message. The log line carries no useful error. [E: coderd/workspaceagents.go:L1888-L1891 · watchWorkspaceAgentMetadata]
24. `watchWorkspaceAgentContainers` does not register with `WebsocketWaitGroup` (unlike logs, derp-map, coordinate and tailnet handlers), so graceful shutdown will not wait for it. [E: coderd/workspaceagents.go:L809-L906 · watchWorkspaceAgentContainers] [E: coderd/workspaceagents.go:L485-L488 · workspaceAgentLogs]
25. `workspaceAgentRecreateDevcontainer` writes an error response using `dialCtx` rather than `ctx`. Harmless but inconsistent. [E: coderd/workspaceagents.go:L1154-L1158 · workspaceAgentRecreateDevcontainer]
26. `convertPortShares` sorts with `(int)(i.Port - j.Port)` on a port type; correct only while the port type is a signed or wide enough integer. [E: coderd/workspaceagentportshare.go:L190-L192 · convertPortShares]
27. `postUserSecretsBatch` emits audit logs after commit using `BackgroundAudit` with `r.RemoteAddr` as IP rather than the parsed request IP used by `InitRequest`, so IP formatting may differ between single and batch secret audit rows. [E: coderd/usersecrets.go:L325-L344 · postUserSecretsBatch]
28. `userSecretFilePathPolicyError` is only evaluated when blocked; `postUserSecret` uses `userSecretCreateValidationErrors(req, blocked)`. The PATCH check also mutates nothing, correct. A residual race: the policy flag is read once before the tx; a runtime flip of `DisableUserSecretFilePath` between read and commit is accepted as benign. [E: coderd/usersecrets.go:L487-L518 · patchUserSecret]
29. `putUserAppearanceSettings` applies theme slot updates but no explicit validation of `ThemeLight` or `ThemeDark` appears in the handler, while tests expect 400 for traversal and XSS-like values. Validation must live in `codersdk` struct tags or `httpapi.Read`; if it does not, tests would fail, so this is flagged as cross-module coupling to verify. [E: coderd/users.go:L1299-L1400 · putUserAppearanceSettings] [E: coderd/users_test.go:L2565-L2626 · TestUserThemeMode/invalid theme slots are rejected]

### API and Swagger drift

30. `workspaceAgentPostLogSource` swagger says `@Success 200` but the handler returns 201 in both branches. [E: coderd/workspaceagents.go:L1573-L1613 · workspaceAgentPostLogSource]
31. `workspaceAgentLogs` swagger documents a `before` query parameter that the handler never reads (only `after`, `follow`, `no_compression`, `format`). [E: coderd/workspaceagents.go:L384-L400 · workspaceAgentLogs]
32. `workspaceAgentsExternalAuth` swagger marks both `match` and `id` as required, but the handler requires exactly one of them. `git_branch`, `git_remote_origin`, `chat_id`, `listen` (partly) and legacy `url` are undocumented. [E: coderd/workspaceagents.go:L2104-L2108 · workspaceAgentsExternalAuth] [E: coderd/workspaceagents.go:L2112-L2143 · workspaceAgentsExternalAuth]
33. `userSecretsCapabilities` tag is `General` while the route is a user-secrets capability; `postUserSecretsBatch` documents 413 but `ReadLimit` behavior is exercised only through tests. Skill handlers omit `@Failure` annotations for 400, 404, 409 although they are returned. [E: coderd/usersecrets.go:L121-L127 · userSecretsCapabilities] [E: coderd/userskills.go:L40-L50 · postUserSkill]
34. `deleteWorkspaceAgentPortShare` documents `@Success 200` with no body and writes a bare 200. Other delete handlers use 204. [E: coderd/workspaceagentportshare.go:L138-L183 · deleteWorkspaceAgentPortShare]
35. `postUserWebpushSubscription` and `deleteUserWebpushSubscription` use `@Accept json` on DELETE with a body, and are `x-apidocgen skip`, so there is no public documentation of the 400 or 404 contract. [E: coderd/webpush.go:L113-L123 · deleteUserWebpushSubscription]

### Concurrency, leaks, InTx

36. `InTx` usage reviewed: `putUserEmailExperimental`, `putUserPassword`, `putUserAppearanceSettings`, `putUserPreferenceSettings`, `postUserSecretsBatch`, `patchUserSecret`, `updateSkill`, `CreateUser`, `RegenerateVAPIDKeys`. All use the `tx` handle inside the closure. One subtle point: `putUserPassword` reuses the outer `err` variable inside the closure (`err = tx.UpdateUserHashedPassword`), which assigns the enclosing variable. It is not a bug because the return value is what matters, but it breaks the shadow-free convention. [E: coderd/users.go:L1825-L1842 · putUserPassword] [E: coderd/users.go:L1337-L1390 · putUserAppearanceSettings]
37. `postUserSecretsBatch` writes `failedIndex` from inside the tx closure to attribute errors after rollback. If the DB layer retries the closure on serialization failure, `created` would accumulate duplicates because it is appended without reset. The closure does not reset `created` at its start. [E: coderd/usersecrets.go:L269-L295 · postUserSecretsBatch]
38. `patchUserSecret` closure assigns `secret` and `aReq.New`; retry-safe because it reassigns. [E: coderd/usersecrets.go:L486-L531 · patchUserSecret]
39. `workspaceAgentLogs` follow-mode spawns a goroutine and drains `bufferedLogs` on exit so the goroutine is awaited. Pubsub subscriptions are closed by defer. Good. [E: coderd/workspaceagents.go:L585-L666 · workspaceAgentLogs]
40. `watchWorkspaceAgentMetadata` uses a one-slot `update` channel with drain-then-send; it relies on a single producer (the pubsub callback). If two pubsub callbacks run concurrently the second send could block. Pubsub callbacks are normally serialized per subscription. [E: coderd/workspaceagents.go:L1883-L1915 · watchWorkspaceAgentMetadata]
41. Webpush `Dispatch` sends in parallel with an unbounded `errgroup` per subscription (no `SetLimit`), so a user with many subscriptions fans out an unbounded number of concurrent outbound requests. [E: coderd/webpush/webpush.go:L225-L268 · Webpusher.Dispatch]
42. `InvalidateUser` clears the cache, bumps the generation and forgets the singleflight key, which prevents a racing in-flight fetch from repopulating a stale entry. Correct, and covered by handler tests via a fake invalidator but there is no direct race test for the generation logic in this shard. [E: coderd/webpush/webpush.go:L411-L420 · Webpusher.InvalidateUser]
43. Webpush `generation` map grows by one entry per user ever invalidated and never shrinks (`subscriptionGenerations`). Small, but unbounded over a long-lived process. [E: coderd/webpush/webpush.go:L414-L420 · Webpusher.InvalidateUser]
44. `workspaceAgentReinit` is careful about TOCTOU (subscribe before durable checks) and bounds retry loops by returning 409 for non-prebuild cases. [E: coderd/workspaceagents.go:L1646-L1775 · workspaceAgentReinit]

### Test gaps and quality

45. No test in this shard exercises `workspaceAgentsExternalAuth` fallback ordering (last match wins) or the declared-candidates collision and missing-provider branches (only `createExternalAuthResponse` is unit tested here). [E: coderd/workspaceagents_internal_test.go:L995-L1102 · TestCreateExternalAuthResponse]
46. Port share test `Port: 90000000` request omits `Protocol`, so it may fail for the wrong reason (invalid protocol) rather than the port range check; the `Port: 0` case includes a protocol so that path is covered. No test for the 9 lower bound or 65535 upper bound, and no test for cross-user access (member A on member B's workspace) or for delete of an unknown agent name. [E: coderd/workspaceagentportshare_test.go:L72-L77 · TestPostWorkspaceAgentPortShare]
47. `TestUserSkillAuthorization` documents surprising behavior: a user admin gets 403 on create and update but 404 on delete for another user's skill, and a site admin gets 403 on create and update but 200 on delete. These asymmetries are pinned but not explained at the handler. [E: coderd/userskills_test.go:L523-L554 · TestUserSkillAuthorization]
48. `TestUserSecretAudit` uses `//nolint:paralleltest,tparallel` and shared state with sequential subtests and `ResetLogs`, which is fragile to future parallelization. [E: coderd/usersecrets_audit_test.go:L18-L19 · TestUserSecretAudit]
49. Concurrency coverage is strong for secrets row locks (via `pg_locks` wait detection) and for skill limit races (eight concurrent creates expect exactly one success). [E: coderd/usersecrets_concurrency_test.go:L57-L76 · TestGetUserSecretByUserIDAndNameForUpdateLocks] [E: coderd/userskills_test.go:L413-L459 · TestUserSkillLimitConcurrentCreates]
50. `TestPaginatedUsers` is heavy (50 users and a 4x WaitLong budget) and relies on unique `created_at` for cursor correctness (acknowledged in a comment). [E: coderd/users_test.go:L3082-L3173 · TestPaginatedUsers]
51. Webpush dispatcher tests rely on `server.Client()` that bypasses SSRF checks and use plain bool flags (`okEndpointCalled`, `goneEndpointCalled`) written from handler goroutines and read from the test goroutine, which is a potential data race under `-race`. [E: coderd/webpush/webpush_test.go:L271-L315 · TestPush/MultipleSubscriptions]
52. `webpush_test.go` in `coderd` uses `testWebpushDispatcher` (`L34`) before its declaration (`L177`) and duplicates the web push subscription endpoint test key constants (`validEndpointAuthKey`, `validEndpointP256dhKey`) already present in `coderd/webpush/webpush_test.go`. [E: coderd/webpush_test.go:L22-L27 · validEndpointAuthKey] [E: coderd/webpush/webpush_test.go:L32-L35 · validEndpointAuthKey]
53. `TestActiveAgentChatsIncludeInheritedACLs` writes ACL JSON by raw SQL, which is coupled to the `chats` table column names. [E: coderd/workspaceagents_active_chat_internal_test.go:L71-L78 · TestActiveAgentChatsIncludeInheritedACLs]

### Strengths worth preserving

- Typed per-field validation errors and consistent `Validations` shape for user secrets (including `secrets[i].field` prefixes for batch import). [E: coderd/usersecrets.go:L81-L93 · prefixUserSecretValidationErrors]
- DB constraint as race-safe source of truth for the injection target invariant. [E: coderd/usersecrets.go:L691-L705 · userSecretInjectionTargetValidationErrors]
- Response and header size caps on push delivery with explicit regression tests (endless body, header flood, stalled server). [E: coderd/webpush/webpush_test.go:L499-L632 · TestPush/EndlessBodyIsBounded, HeaderFloodIsRejected, StalledServerTimesOut]
- Worst-case JSON escape sizing for skill and secret request limits. [E: coderd/userskills.go:L24-L31 · maxSkillRequestBytes] [E: coderd/usersecrets.go:L233-L240 · postUserSecretsBatch]

---

## Part 15 of 17 (17 FULL files, 13750 lines)

Pinned HEAD: `9839406ff7c97859434761d2a356d7b07183502d`. Shard covers 17 files, 13,750 lines, all read in full (`lines_read == lines`).

## Summary & Key Findings

This shard is the workspace-facing HTTP surface of `coderd`: the agent RPC websocket and its connection monitor, workspace app redirect auth, workspace build lifecycle (create, cancel, state, logs, timings), the agent connection watcher, the primary region listing, and instance identity token exchange. Most of the volume is test code (13 of 17 files).

### Security, RBAC and tenant isolation

1. **Inconsistent error disclosure in instance identity auth.** Azure validation logs the full error and returns a generic message because cert fetch errors "may contain fragments of internal HTTP responses" [E: coderd/workspaceresourceauth.go:L40-L52 · postWorkspaceAuthAzureInstanceIdentity]. The AWS and GCP handlers return `err.Error()` verbatim in the 401 `Detail` to an unauthenticated caller [E: coderd/workspaceresourceauth.go:L76-L83 · postWorkspaceAuthAWSInstanceIdentity] [E: coderd/workspaceresourceauth.go:L107-L113 · postWorkspaceAuthGoogleInstanceIdentity]. This is the same disclosure class the Azure comment warns about. Recommend applying the Azure pattern to both.
2. **Agent token returned to any holder of a valid cloud identity.** `handleAuthInstanceID` returns `agent.AuthToken.String()` after only an instance ID match plus a latest-build check [E: coderd/workspaceresourceauth.go:L191-L212 · handleAuthInstanceID]. The latest-build guard is the only defense against recycled instance IDs, and it is covered by a test for AWS only [E: coderd/workspaceresourceauth_test.go:L94-L138 · TestPostWorkspaceAuthAWSInstanceIdentity/RecycledInstanceID]. Azure and Google have no recycled-ID, ambiguous-without-selector, or unknown-selector tests (see test gaps).
3. **Response codes act as an existence oracle** (404 unknown instance, 409 with sorted agent names, 400 stale build) [E: coderd/workspaceresourceauth.go:L149-L208 · handleAuthInstanceID]. The comment says agent names are not sensitive once cloud identity is proven, which is acceptable because the signature check precedes it. It is worth noting that the instance ID is echoed back in messages [E: coderd/workspaceresourceauth.go:L151 · handleAuthInstanceID].
4. **Application auth redirect mints a key with a hard-coded login type.** `workspaceApplicationAuth` creates the `application_connect` key with `LoginTypePassword` regardless of how the caller authenticated (OIDC, GitHub, token) [E: coderd/workspaceapps.go:L111-L118 · workspaceApplicationAuth]. Verify that downstream login-type checks (for example OIDC refresh paths) do not misbehave for such keys. The `ErrExceedsCaller` path correctly returns 404 for allow-list or scope escalation [E: coderd/workspaceapps.go:L119-L122 · workspaceApplicationAuth], and `TestWorkspaceApplicationAuthScoped` confirms allow-list propagation [E: coderd/workspaceapps_test.go:L283-L330 · TestWorkspaceApplicationAuthScoped].
5. **Open-redirect defense is host allowlist plus forced scheme.** `ValidWorkspaceAppHostname` returns the scheme to force from the access URL or proxy URL, and the handler overwrites `u.Scheme` [E: coderd/workspaceapps.go:L80-L101 · workspaceApplicationAuth] [E: coderd/workspaceapps.go:L166-L213 · ValidWorkspaceAppHostname]. Tests pin scheme normalization and rejection of lookalike hosts [E: coderd/workspaceapps_test.go:L103-L193 · TestWorkspaceApplicationAuth]. Minor robustness issue: `strings.Split(host, ":")[0]` strips a port by naive split and would mangle bracketed IPv6 hosts [E: coderd/workspaceapps.go:L186 · ValidWorkspaceAppHostname]. Also, a validation failure returns HTTP 500 with the err detail [E: coderd/workspaceapps.go:L88-L94 · workspaceApplicationAuth], although the function documents "Any error returned is a 500 error" so this is consistent.
6. **Cancel permission model is hand-rolled, not RBAC.** `verifyUserCanCancelWorkspaceBuilds` allows pending jobs unconditionally, then template flag, then literal `owner` role string match on `user.RBACRoles` [E: coderd/workspacebuilds.go:L979-L1000 · verifyUserCanCancelWorkspaceBuilds]. A caller-supplied `expect_status=pending` skips the template check, but the transaction then requires the job to actually be pending [E: coderd/workspacebuilds.go:L916-L921 · patchCancelWorkspaceBuild], so there is no bypass. Custom or org-scoped roles that include the equivalent permission are not honored, which is a policy drift risk versus the rest of coderd.
7. **Provisioner state update uses system context after a template-level check.** `workspaceBuildUpdateState` authorizes `ActionUpdate` on the template then writes via `AsSystemRestricted` [E: coderd/workspacebuilds.go:L1112-L1129 · workspaceBuildUpdateState]. The read path relies on dbauthz [E: coderd/workspacebuilds.go:L1065-L1066 · workspaceBuildState]. The asymmetry (read via dbauthz, write via system context after manual check) is correct today but fragile. No test in this shard covers `PUT /workspacebuilds/{id}/state` (only the GET is tested [E: coderd/workspacebuilds_test.go:L1222-L1249 · TestWorkspaceBuildState]).
8. **Agent RPC `role` is an untrusted free-form string.** Any value other than empty or `agent` disables connection monitoring [E: coderd/workspaceagentsrpc.go:L62-L71 · workspaceAgentRPC] [E: coderd/workspaceagentsrpc.go:L135-L143 · workspaceAgentRPC]. A token holder can therefore suppress `last_connected_at` updates and the outdated-build disconnect check. Impact is limited to the token holder's own agent, and the code documents a plan to flip the default. Tests cover `agent` and `logstream-kube` only [E: coderd/workspaceagentsrpc_test.go:L277-L356 · TestWorkspaceAgentRPCRole].
9. **Internal error text sent as websocket close reason.** On a Serve error the handler calls `conn.Close(StatusInternalError, err.Error())` [E: coderd/workspaceagentsrpc.go:L207-L211 · workspaceAgentRPC], which can leak internals to the agent peer.
10. **Debug-event endpoint is properly gated** by experiment flag, chat-create RBAC, and failed-job-only check, with tests for each negative path [E: coderd/workspacebuilds.go:L790-L840 · postWorkspaceBuildDebugEvent] [E: coderd/workspacebuilddebug_test.go:L63-L151 · TestWorkspaceBuildDebugEvent]. The check order returns 404 for experiment off and 403 for RBAC denial, which is intentional.
11. **Regions endpoint intentionally uses system context** for any authenticated caller and exposes only the primary region [E: coderd/workspaceproxies.go:L78-L94 · regions]. The Swagger summary promises "site-wide regions" but the OSS handler returns one region; the enterprise route presumably overrides this.

### API and Swagger drift

12. `workspaceApplicationAuth` documents `@Success 307` but the handler issues `http.StatusSeeOther` (303) [E: coderd/workspaceapps.go:L53 · workspaceApplicationAuth] [E: coderd/workspaceapps.go:L149 · workspaceApplicationAuth]. The test asserts 303 [E: coderd/workspaceapps_test.go:L244 · TestWorkspaceApplicationAuth].
13. `postWorkspaceBuilds` carries a stale copy-pasted doc comment above its Swagger block: "Azure supports instance identity verification" [E: coderd/workspacebuilds.go:L323-L325 · postWorkspaceBuilds]. This can leak into generated API descriptions.
14. `workspaceBuildState` is annotated `@Success 200 {object} codersdk.WorkspaceBuild` but writes raw provisioner state bytes with `application/json` [E: coderd/workspacebuilds.go:L1060 · workspaceBuildState] [E: coderd/workspacebuilds.go:L1079-L1081 · workspaceBuildState]. The type annotation does not match the payload.
15. `workspaceBuildLogs` Swagger says the `format` parameter is rejected with `follow=true`; behavior is tested [E: coderd/workspacebuilds_test.go:L1132-L1220 · TestWorkspaceBuildLogsFormat]. `workspaceBuildLogs` delegates to `provisionerJobLogs`, which lives outside this shard.
16. `workspaceAgentConnectionWatch` Swagger lists `@Success 101 {object} workspacesdk.ConnectionWatchEvent` which describes the websocket frame, not the HTTP response [E: coderd/workspaceconnwatcher/watcher.go:L58-L65 · WorkspaceAgentConnectionWatch].

### Bugs, concurrency and correctness

17. **Nil-slice index risk.** `workspaceBuildByBuildNumber` indexes `data.jobs[0]` and `data.templateVersions[0]` without the length guard that `workspaceBuild` has [E: coderd/workspacebuilds.go:L296-L311 · workspaceBuildByBuildNumber] versus [E: coderd/workspacebuilds.go:L65-L81 · workspaceBuild]. A build whose job row is missing would panic instead of returning an error.
18. **HTTP responses written inside a DB transaction.** `workspaceBuilds` writes 400/500 responses from inside the `InTx` closure and then returns the error, after which the outer code returns without writing [E: coderd/workspacebuilds.go:L146-L193 · workspaceBuilds]. It does use the `store` handle correctly (no `InTx` handle misuse), but mixing response writing and transaction control is brittle (a future edit that returns an error before writing would produce an empty 200). `postWorkspaceBuildsInternal` correctly uses `tx` for all queries and defers pubsub, audit, and notification work until after commit [E: coderd/workspacebuilds.go:L435-L579 · postWorkspaceBuildsInternal].
19. **Timing and ordering race in agent monitor shutdown path.** `monitor()` final update uses `AsSystemRestricted(m.apiCtx)` with `disconnectTimeout`, which is safe, but `monitor.disconnectedAt` is assigned before the DB write and `lastConnectedAt` is not refreshed on final write [E: coderd/workspaceagentsrpc.go:L407-L448 · agentConnectionMonitor.monitor]. `lastPing` is an atomic pointer and read with `*m.lastPing.Load()` which would nil-deref if `init()` was skipped; `init` always stores it [E: coderd/workspaceagentsrpc.go:L391 · agentConnectionMonitor.init] [E: coderd/workspaceagentsrpc.go:L471 · agentConnectionMonitor.monitor].
20. **Ping goroutine can outlive its caller.** `yamuxPingerCloser.Ping` spawns a goroutine that blocks in `mux.Ping()` and only returns when the session closes; on ctx cancel the caller returns but the goroutine lingers until `mux.Close()` [E: coderd/workspaceagentsrpc.go:L245-L257 · yamuxPingerCloser.Ping]. The result channel is buffered so no deadlock, and `workspaceAgentRPC` defers `mux.Close()` [E: coderd/workspaceagentsrpc.go:L119 · workspaceAgentRPC], so the leak is bounded.
21. **Typed-nil interface guard is correct and documented** for `ContextDirtyMarker` [E: coderd/workspaceagentsrpc.go:L145-L154 · workspaceAgentRPC].
22. **Connection watcher head-of-line blocking.** The pubsub callback pushes into a capacity-1 channel and blocks until the consumer drains or `ctx` ends [E: coderd/workspaceconnwatcher/watcher.go:L71-L91 · Watcher.WorkspaceAgentConnectionWatch]. A slow websocket consumer can stall delivery on that subscription (per-subscription, not global, so impact is bounded to that listener). The `Close` and `wg` handshake is race-safe because `wg.Add` happens under `mu` after the closed check [E: coderd/workspaceconnwatcher/watcher.go:L103-L117 · Watcher.WorkspaceAgentConnectionWatch] [E: coderd/workspaceconnwatcher/watcher.go:L148-L155 · Watcher.Close]. Authz errors are scrubbed to "unauthorized" [E: coderd/workspaceconnwatcher/watcher.go:L221-L224 · updater.buildUpdate].
23. **Orchestration on-success flow validated end to end**, including that a nil parameter list is coerced to `[]` for a DB CHECK constraint [E: coderd/workspacebuilds.go:L393-L402 · postWorkspaceBuildsInternal] [E: coderd/workspacebuilds_on_success_test.go:L265-L316 · TestPostWorkspaceBuildsOnSuccessUnpinnedChildNoParams]. Pinning a child template version requires template-update permission, enforced through a dbauthz error mapped to 403 [E: coderd/workspacebuilds.go:L549-L559 · postWorkspaceBuildsInternal] [E: coderd/workspacebuilds_on_success_test.go:L318-L357 · TestPostWorkspaceBuildsOnSuccessPinnedChildVersionRequiresTemplateUpdate].

### Test quality gaps and flakiness

24. **Vacuous assertion loop.** In `AgentConnectionTimings` the loop iterates `range res.ProvisionerTimings` (empty) instead of `res.AgentConnectionTimings`, so the per-field assertions never execute [E: coderd/workspacebuilds_test.go:L2349-L2356 · TestWorkspaceBuildTimings/AgentConnectionTimings].
25. **Unsynchronized field in fake reporter.** `fTelemetry.enabled` is written from the test goroutine (`false` then `true`) while coderd goroutines call `Enabled()` and `Report()`, which read the same field without a lock or atomic [E: coderd/workspaceagents_test.go:L3317-L3333 · TestUserTailnetTelemetry] [E: coderd/workspaceagents_test.go:L3650-L3666 · fakeTelemetryReporter.Report]. This is a likely `-race` hazard.
26. **`time.Sleep` used in a timing test**, contrary to repository guidance [E: coderd/workspaceagentsrpc_internal_test.go:L162 · TestAgentConnectionMonitor_ContextCancel].
27. **Global OTel propagator mutated from parallel tests** [E: coderd/workspacebuilds_test.go:L47-L52 · TestWorkspaceBuild] [E: coderd/workspacebuilds_test.go:L1694-L1699 · TestPostWorkspaceBuild/Audit].
28. **Dead lint comment.** A `#nosec G115` annotation sits above a return with no integer conversion [E: coderd/workspaceagents_test.go:L1438-L1439 · TestWorkspaceAgentListeningPorts].
29. **Test-only metric race handled well**: first-connection metric tests assert both histogram sum and negative-duration warning path [E: coderd/workspaceagentsrpc_internal_test.go:L389-L460 · TestAgentConnectionMonitor_FirstConnectionMetric]. `checkBuildIsLatest` shutdown matrix is table-driven with 13 cases [E: coderd/workspaceagentsrpc_internal_test.go:L27-L70 · TestCheckBuildIsLatestDuringShutdown].
30. **Docker-dependent container test skipped in CI** by design [E: coderd/workspaceagents_test.go:L1511-L1515 · TestWorkspaceAgentContainers/Docker]; the mock variant runs.
31. **Strong coverage areas:** external auth template-scoped provider resolution including ambiguity and stale declaration cases [E: coderd/workspaceagents_test.go:L4108-L4327 · TestWorkspaceAgentsExternalAuthTemplateScoped], reinit claim flow including 409 terminal paths [E: coderd/workspaceagents_test.go:L3711-L3961 · TestReinit], metadata SSE memory leak regression [E: coderd/workspaceagents_test.go:L2700-L2834 · TestWorkspaceAgent_Metadata_CatchMemoryLeak], and build index per-build row isolation [E: coderd/workspacebuilds_internal_test.go:L219-L256 · TestConvertWorkspaceBuildsRowsPerBuild].
32. **Missing tests noted:** no Azure failure/ambiguity/recycled tests, no Google ambiguity-without-selector test, no test for `PUT /workspacebuilds/{id}/state`, no unauthorized-peer test for `workspaceApplicationAuth` with `ActionCreate` denied beyond scoped-token case, and no test for `regions` with workspace proxies in OSS (the OSS handler returns only primary).

---

## Part 16 of 17 (23 FULL files, 15337 lines)

Pinned source: coder/coder @ 9839406ff7c97859434761d2a356d7b07183502d. All 23 manifest files were opened with read_file and read to their final line (lines_read equals lines for every row).

## Summary & Key Findings

Scope: workspace HTTP handlers (`coderd/workspaces.go`), workspace secrets, workspace stats pipeline (batcher, tracker, reporter, activity bump), tailnet workspace updates provider, and the workspace build engine (`wsbuilder`). No raw secrets were found in this shard. Test fixtures use obviously fake literals only (no SEC findings).

### Bugs and correctness

1. **Tautological rename guard in PATCH workspace.** The condition `req.Name != "" || req.Name != workspace.Name` is always true. The early return above it (names empty or equal) makes the outcome correct today, but the "double check" comment is misleading and the branch is dead logic. [E: coderd/workspaces.go:L1231-L1257 · patchWorkspace]
2. **Wrong error logged in dormancy notification path.** When `GetUserByID` fails, the warning logs `slog.Error(err)` where `err` is the earlier (nil) error, not `initiatorErr`. The failure reason is lost. [E: coderd/workspaces.go:L1607-L1616 · putWorkspaceDormant]
3. **Watch handler sends zero-value workspace after a conversion error.** On `convertWorkspace` failure the code emits an error event but does not `return`, then emits a data event with the zero `w`. [E: coderd/workspaces.go:L2248-L2270 · watchWorkspace]
4. **Marshal failure still publishes.** `publishWorkspaceAgentLogsUpdate` logs a marshal error, does not return, and publishes the nil payload to the pubsub channel. [E: coderd/workspaces.go:L3221-L3230 · publishWorkspaceAgentLogsUpdate]
5. **Literal `%w` in a user-visible message.** `BuildError{..., "insert workspace build parameters: %w", err}` passes a message string containing an unformatted verb. [E: coderd/wsbuilder/wsbuilder.go:L551-L553 · Builder.buildTx]
6. **Non-constant format string.** `xerrors.Errorf(diags.Error())` is used for HCL diagnostics built from user-controlled workspace tag expressions; a `%` in the text corrupts the message and trips vet. [E: coderd/wsbuilder/wsbuilder.go:L1311-L1319 · Builder.getClassicProvisionerTags]
7. **"failed" build metric is unreachable.** `Build` records metrics with the `provisionerJob` returned from `buildTx`, which is nil on every error path, and `recordBuildMetrics` returns early when `job == nil`. The `BuildStatusFailed` label can therefore never be emitted for the real failure path. [E: coderd/wsbuilder/wsbuilder.go:L340-L351, L357-L373 · Builder.Build, Builder.recordBuildMetrics] [E: coderd/wsbuilder/metrics.go:L34-L42 · Metrics.RecordBuildEnqueued]
8. **Builder caches survive transaction retries.** `Build` runs `buildTx` inside `database.ReadModifyUpdate` (retry on serialization failure) but the Builder (pointer receiver) keeps `lastBuild`, `lastBuildParameters`, `parameterNames`, `workspaceTags`, `templateVersionPresetID` (assigned at L512) and other caches from the failed attempt. A retry can reuse stale reads taken from a rolled-back snapshot. Worth a targeted test. [E: coderd/wsbuilder/wsbuilder.go:L76-L94, L340-L345, L507-L513 · Builder.Build, Builder.buildTx]
9. **Deadline validation message and threshold disagree.** The message says "at least 30 minutes" while the check uses `now.Add(29 * time.Minute)`. The test relies on the 29 minute slack by sending exactly 30 minutes. [E: coderd/workspaces.go:L59, L3183-L3195 · errDeadlineTooSoon, validWorkspaceDeadline] [E: coderd/workspaces_test.go:L3655-L3667 · TestWorkspaceExtend]
10. **`putExtendWorkspace` swallows unexpected transaction errors.** The status `code` stays 200 unless a branch sets it, so a non-branch failure (for example a serialization error from `InTx`) logs at Info and returns 200 with an empty message. [E: coderd/workspaces.go:L1731-L1807 · putExtendWorkspace]
11. **`ReportAppStats` ignores `DisableDatabaseInserts` for full batches.** Only the final partial-batch insert is guarded; the in-loop `InsertWorkspaceAppStats` at the batch-size boundary always runs. [E: coderd/workspacestats/reporter.go:L94-L98, L116-L120 · Reporter.ReportAppStats]

### Security, RBAC, tenant isolation

12. **`watchAllWorkspaceBuilds` now enforces deployment-wide read** (fixes cross-org enumeration) and has a dedicated authorization test (member 403, template admin allowed). Subscription uses `AllWorkspaceEventChannel` and a 256-slot buffer that drops events for slow clients. [E: coderd/workspaces.go:L2337-L2413 · watchAllWorkspaceBuilds] [E: coderd/workspaces_test.go:L4009-L4050 · TestWatchAllWorkspaceBuildsAuthorization]
13. **Workspace ACL read path intentionally uses `AsSystemRestricted`** but returns only `MinimalUser`, group identity, and member counts (no roster, no PII). The `nolint:gocritic` suppressions are documented. Own-role changes are blocked unless the caller holds `ActionShare` on the org. [E: coderd/workspaces.go:L2458-L2563, L2600-L2612 · workspaceACL, patchWorkspaceACL]
14. **`postWorkspaceUsage` agent ownership.** The handler authorizes `ActionUpdate` on the workspace, then loads the agent by the client-supplied `agent_id` and reports stats using the path workspace identity. There is no explicit check that the agent belongs to that workspace; only the dbauthz read of the agent limits cross-workspace attribution. Recommend an explicit workspace-membership check plus a negative test. [E: coderd/workspaces.go:L1819-L1898 · postWorkspaceUsage]
15. **Required external auth is enforced server-side** for the workspace owner (not the initiator) before any row is inserted, with test coverage for owner vs initiator, optional providers, invalid token, and display-name fallback. [E: coderd/workspaces.go:L930-L978 · requireWorkspaceOwnerExternalAuth] [E: coderd/workspaces_test.go:L1562-L1806 · TestCreateWorkspaceExternalAuth]
16. **Workspace secrets handling.** Values are never returned or audited (tested), removals are authorized in `Builder.authorize` because dbauthz does not see them, carry-forward runs as `AsWorkspaceSecretManager`, and prebuild claims do not inherit the prebuild owner's secrets. `workspaceBuildSecrets` hides user-secret replacement IDs when the caller cannot list the owner's secrets. [E: coderd/wsbuilder/wsbuilder.go:L631-L715, L1414-L1425 · persistSecrets, authorize] [E: coderd/workspacesecrets.go:L89-L128 · workspaceBuildSecrets] [E: coderd/workspaces_test.go:L7145-L7205 · TestWorkspaceSecretsAudit]
17. **`allowWorkspaceSharing` and `workspaceAvailableUsers`** use `AsSystemRestricted` guarded by prior authorization (`ActionCreate` with wildcard owner for the latter). Both are documented. [E: coderd/workspaces.go:L2741-L2756, L3282-L3313 · allowWorkspaceSharing, workspaceAvailableUsers]
18. **`watchAllWorkspaceBuilds` accepts WebSockets with nil options** (library default origin checks apply). Confirm this matches the CORS/origin posture of the other `watch-ws` endpoints which use `OneWayWebSocketEventSender`. [E: coderd/workspaces.go:L2381-L2396 · watchAllWorkspaceBuilds]

### Concurrency, leaks, InTx

19. **Workspace updates subscription: send on closed channel risk.** `sub.Close` cancels the context, cancels the pubsub subscription, then closes `s.ch`. `handleEvent` selects between `<-s.ctx.Done()` and `s.ch <- out`; if the listener is mid-flight when `close(s.ch)` runs, a send case on a closed channel panics even when the Done case is also ready. Needs a mutex-guarded closed flag or a wait for in-flight listeners. [E: coderd/workspaceupdates.go:L60-L96, L118-L127 · sub.handleEvent, sub.Close]
20. **`sub.start` blocks on an unbuffered-after-first send.** `s.ch <- initUpdate` relies on the channel buffer of 1 created in `Subscribe`; correct today, fragile if the buffer size changes. [E: coderd/workspaceupdates.go:L98-L116, L173-L198 · sub.start, updatesProvider.Subscribe]
21. **Stats batcher retains data without bound on persistent insert failure.** On insert error `flush` returns without `resetBuf`, so `Add` keeps appending past `batchSize`; the 80 percent flush lever repeatedly fires. There is no drop policy or cap. The test asserts capacity does not grow only in the healthy path. [E: coderd/workspacestats/batcher.go:L195-L202, L280-L293 · DBBatcher.Add, DBBatcher.flush] [E: coderd/workspacestats/batcher_internal_test.go:L149-L150 · TestBatchStats]
22. **`Add` sends on `flushLever` while holding `mu`.** Safe because the channel is buffered (1) and `flushForced` gates repeated sends, but correctness depends on that invariant. [E: coderd/workspacestats/batcher.go:L172-L202 · DBBatcher.Add]
23. **`UsageTracker.Close` can block forever.** `Close` sends on the unbuffered `stopCh`; if `loop` already exited because `tickCh` was closed, nobody receives. [E: coderd/workspacestats/tracker.go:L146-L185 · UsageTracker.loop, UsageTracker.Close]
24. **`UsageTracker.flush` clears IDs before the DB write**, so a failed flush drops those IDs (documented as acceptable). [E: coderd/workspacestats/tracker.go:L102-L142 · UsageTracker.flush]
25. **`InTx` usage** in `createWorkspace`, `putWorkspaceTTL`, `putExtendWorkspace`, `patchWorkspaceACL`, `deleteWorkspaceACL` keeps work on the transaction handle `db`/`s`/`tx`. One outer-store call remains in `createWorkspace` after a preflight read (`api.Database.GetWorkspaceByOwnerIDAndName`), flagged by a TODO about system context and unique-violation handling. No misuse found. [E: coderd/workspaces.go:L683-L704, L712-L860 · createWorkspace]
26. **`ReportAppStats` runs the whole batch in one `InTx`** and mixes the `DisableDatabaseInserts` guard with an unconditional `BatchUpdateWorkspaceLastUsedAt`. [E: coderd/workspacestats/reporter.go:L65-L137 · Reporter.ReportAppStats]

### API / Swagger drift and validation

27. `postWorkspacesByOrganization` is marked `@Deprecated`; the Swagger summaries for `watchWorkspaceSSE` use `@Deprecated` with `{object} codersdk.Response` while the stream is SSE. Ensure generated docs keep the deprecation. [E: coderd/workspaces.go:L414-L432, L2163-L2174 · postWorkspacesByOrganization, watchWorkspaceSSE]
28. `workspace` handler maps the `include_deleted` validation field to `"deleted"` while `workspaceByOwnerAndName` uses `"include_deleted"`; inconsistent field naming across sibling endpoints. [E: coderd/workspaces.go:L82-L94, L313-L325 · workspace, workspaceByOwnerAndName]
29. `requestTemplate` returns HTTP 500 for an archived template version, which is a client error; the test only asserts the message. [E: coderd/workspaces.go:L1075-L1085 · requestTemplate] [E: coderd/workspaces_test.go:L575-L603 · TestWorkspace/Archived]
30. `validWorkspaceTTLMillis` checks bounds before converting to `time.Duration` to avoid overflow, with explicit overflow tests. Good pattern. [E: coderd/workspaces.go:L3134-L3170 · validWorkspaceTTLMillis] [E: coderd/workspaces_test.go:L3341-L3352 · TestWorkspaceUpdateTTL]

### Test gaps and test quality

31. **Copy-paste assertion bug:** the IDs filter test asserts `alpha.ID` twice and never asserts `bravo.ID`. [E: coderd/workspaces_test.go:L2199-L2204 · TestWorkspaceFilterManual/IDs]
32. **Brittle audit-count checks:** `len(auditor.AuditLogs()) != 7` and fixed indexes 5 and 6 couple tests to the exact number and order of unrelated audit events. [E: coderd/workspaces_test.go:L3220-L3226, L3396-L3402 · TestWorkspaceUpdateAutostart, TestWorkspaceUpdateTTL]
33. **Duplicate assertions** for `updated[8]` and `updated[9]` (each assertion line is repeated). [E: coderd/workspacestats/tracker_test.go:L206-L210 · TestTracker_MultipleInstances]
34. **Missing coverage:** no tests for `patchWorkspace` with empty or same name, `putWorkspaceDormant` notification-lookup failure, `watchWorkspace` convert-error path, `publishWorkspaceAgentLogsUpdate`, the `ReportAppStats` plus `DisableDatabaseInserts` interaction, `Tracker.Close` after tick-channel close, subscription close races in `workspaceupdates_test.go`, and wsbuilder retry-cache staleness. `workspacestats/reporter.go` has no direct test file in this shard.
35. **Test helper correctness:** `mockPubsub.SubscribeWithErr` writes to an unsynchronized map; safe only while tests are single-goroutine per instance. `mockAuthorizer.Prepare` returns `nil, nil` (nolint). The `Resubscribe` and `Basic` cases never close the updates channel from the consumer side, so close-race coverage is absent. [E: coderd/workspaceupdates_test.go:L329-L371 · mockPubsub, mockAuthorizer]
36. **Package-global mutation in tests** (`rbac.SetWorkspaceACLDisabled`) is correctly isolated with `nolint:tparallel,paralleltest` and cleanup restore, but forces serial subtests. [E: coderd/workspaces_test.go:L5691-L5697, L5934-L5974 · TestUpdateWorkspaceACL, TestWorkspaceSharingDisabled]
37. **Style rule violations:** comments in `workspaces_scoped_test.go` use the Unicode em dash character at the `coder:workspaces.*` comment lines (L74, L100, L140, L149). Repo guidelines forbid em dashes in code and comments. [E: coderd/workspaces_scoped_test.go:L74-L149 · TestCompositeWorkspaceScopes]
38. **Strong coverage areas:** single authorize-prepare guard for list endpoint, sort order, status filter matrix, preset matching matrix, workspace secrets lifecycle (carry-forward, takeover, ephemeral, cleared-on-completion, delete, audit), include_related narrowing, usage app-name normalization. [E: coderd/workspaces_test.go:L59-L101, L1081-L1155, L1903-L2092, L6669-L7205 · TestWorkspacesListSingleAuthorizePrepare, TestWorkspacesSortOrder, TestWorkspaceFilterAllStatus, TestWorkspaceSecrets]

### Positive patterns worth keeping

- `workspacesecrets.Resolve` is the single source of truth shared by the agent manifest and the build secrets API; path comparison uses `path.Clean`. [E: coderd/workspacesecrets/workspacesecrets.go:L55-L104 · Resolve, claim]
- Prebuild guards on autostart, TTL, dormancy, and extend endpoints return 409 consistently. [E: coderd/workspaces.go:L1337-L1343, L1440-L1446, L1569-L1575, L1723-L1729 · putWorkspaceAutostart, putWorkspaceTTL, putWorkspaceDormant, putExtendWorkspace]
- `singleWorkspaceData` converts "template not readable" and "build missing" into typed errors so each endpoint chooses 403, 404, or an SSE error. [E: coderd/workspaces.go:L2851-L2882 · singleWorkspaceData]

---

## Part 17 of 17 (6 FULL files, 3075 lines)

## Summary & Key Findings

1. Orchestrator runs child builds with system authority and a nil auth func, so RBAC and config checks are skipped. Safety rests on authorization at orchestration-row insert time. Stored `ChildTemplateVersionID` and rich parameters are trusted without re-check. [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L225-L229 · processNext] [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L512-L523 · createBuild]
2. The orchestration row is claimed with `GetNextPendingWorkspaceBuildOrchestrationForUpdate` inside `InTx`, and the child build is created on the tx handle `tx`. That is correct `InTx` use. `InTx` is called with nil options, so the isolation level is the default and not the RepeatableRead used by the builder tests. [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L239-L352 · processNext] [E: coderd/wsbuilder/wsbuilder_test.go:L1230-L1232 · expectDB]
3. After rollback, the retry and fail updates use `o.db`, not a tx. Another worker may have resolved the row first. The code treats `sql.ErrNoRows` as success, and the comment documents this race. [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L381-L425 · processNext]
4. Failure classification: only `wsbuilder.BuildError` with 400/403/404 fails the row at once. Everything else retries up to `maxAttempts=3` with a 30s delay. `childBuildErrorMessage` stores the response Detail in the row, which may expose internal build error text. [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L531-L567 · childBuildErrorShouldFailOrchestration] [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L33-L41 · maxAttempts]
5. Lifecycle: `Start` is idempotent via `sync.Once`. `Close` checks `o.cancel != nil` but reads it without sync. It is only safe if Start and Close are not called concurrently. The run loop rechecks ctx before each pass and the wake channel has capacity 1, so wakes are not lost. [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L103-L127 · Start] [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L184-L208 · run]
6. `createBuild` dereferences `*o.buildUsageChecker.Load()` with no nil check. A nil pointer or unset checker panics. The tests build `Options` with no `BuildUsageChecker`, so this path is not covered. [E: coderd/wsbuildorchestrator/wsbuildorchestrator.go:L494 · createBuild]
7. Test gap: no test covers the happy path where a child build is created, the retry-to-failed escalation, `childBuildErrorShouldFailOrchestration` branches, the failed parent branch, or the pubsub post-commit publish. Covered: deleted and dormant workspaces, canceled parent, wake and poll, Close, and unexpected-error retry. [E: coderd/wsbuildorchestrator/wsbuildorchestrator_internal_test.go:L39-L427 · TestWorkspaceBuildOrchestratorSubscribeQueuesWakeOnPubsub..TestWorkspaceBuildOrchestratorRetriesUnexpectedError]
8. wspubsub: `HandleWorkspaceEvent` drops the underlying unmarshal and validate error detail (`xerrors.Errorf` with no `%w`), so callers cannot use `errors.Is`. `Validate` only requires AgentID for `AgentLifecycleUpdate`, but the field comment says all `WorkspaceEventKindAgent*` events (excluding Timeout) set it. That is a doc/validation mismatch. [E: coderd/wspubsub/wspubsub.go:L87-L104 · HandleWorkspaceEvent] [E: coderd/wspubsub/wspubsub.go:L109-L111 · WorkspaceEvent] [E: coderd/wspubsub/wspubsub.go:L130-L141 · Validate]
9. wspubsub channels: `WorkspaceEventChannel(ownerID)` scopes by owner, and `AllWorkspaceEventChannel` is a global fan-out. Subscribers must filter by authorization themselves. The wake channel carries a constant `{}` payload. [E: coderd/wspubsub/wspubsub.go:L15-L22 · AllWorkspaceEventChannel] [E: coderd/wspubsub/wspubsub.go:L65-L69 · WorkspaceEventChannel]
10. wsbuilder tests are mock-based and check tags and parameters (immutable-parameter rejection returns 400, usage checker returns 403, orphan-delete with no provisioners completes the job). `TestWorkspaceBuildWithRichParameters` and similar tests use `t.Parallel()` correctly. `TestBuilder_Baggage` mutates the process-global OTel propagator, which can race with other parallel tests in the package. [E: coderd/wsbuilder/wsbuilder_test.go:L164-L169 · TestBuilder_Baggage] [E: coderd/wsbuilder/wsbuilder_test.go:L644-L680 · DoNotModifyImmutables] [E: coderd/wsbuilder/wsbuilder_test.go:L1092-L1201 · TestWorkspaceBuildUsageChecker]
11. `wsrelateddata_internal_test.go` verifies that gating of queries follows the selection (strict gomock). `singleWorkspaceData` maps a missing template to `errWorkspaceTemplateUnauthorized`, a tenant-isolation guard, and separates it from real query errors. [E: coderd/wsrelateddata_internal_test.go:L279-L334 · TestSingleWorkspaceData]
12. No secrets found in this shard. No Swagger or API drift is visible, since none of these files declare HTTP handlers.

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `coderd/activitybump_test.go` | 252 | 252 | SOURCE | FULL |  |
| `coderd/agentapi/announcement_banners.go` | 39 | 39 | SOURCE | FULL |  |
| `coderd/agentapi/announcement_banners_internal_test.go` | 63 | 63 | SOURCE | FULL |  |
| `coderd/agentapi/api.go` | 409 | 409 | SOURCE | FULL |  |
| `coderd/agentapi/apps.go` | 266 | 266 | SOURCE | FULL |  |
| `coderd/agentapi/apps_internal_test.go` | 130 | 130 | SOURCE | FULL |  |
| `coderd/agentapi/apps_test.go` | 414 | 414 | SOURCE | FULL |  |
| `coderd/agentapi/boundary_logs.go` | 252 | 252 | SOURCE | FULL |  |
| `coderd/agentapi/boundary_logs_test.go` | 555 | 555 | SOURCE | FULL |  |
| `coderd/agentapi/cached_workspace.go` | 72 | 72 | SOURCE | FULL |  |
| `coderd/agentapi/cached_workspace_test.go` | 97 | 97 | SOURCE | FULL |  |
| `coderd/agentapi/connectionlog.go` | 189 | 189 | SOURCE | FULL |  |
| `coderd/agentapi/connectionlog_test.go` | 402 | 402 | SOURCE | FULL |  |
| `coderd/agentapi/context.go` | 452 | 452 | SOURCE | FULL |  |
| `coderd/agentapi/context_test.go` | 713 | 713 | SOURCE | FULL |  |
| `coderd/agentapi/lifecycle.go` | 214 | 214 | SOURCE | FULL |  |
| `coderd/agentapi/lifecycle_test.go` | 765 | 765 | SOURCE | FULL |  |
| `coderd/agentapi/logs.go` | 156 | 156 | SOURCE | FULL |  |
| `coderd/agentapi/logs_test.go` | 482 | 482 | SOURCE | FULL |  |
| `coderd/agentapi/manifest.go` | 381 | 381 | SOURCE | FULL |  |
| `coderd/agentapi/manifest_internal_test.go` | 159 | 159 | SOURCE | FULL |  |
| `coderd/agentapi/manifest_test.go` | 775 | 775 | SOURCE | FULL |  |
| `coderd/agentapi/metadata.go` | 140 | 140 | SOURCE | FULL |  |
| `coderd/agentapi/metadata_test.go` | 285 | 285 | SOURCE | FULL |  |
| `coderd/agentapi/metadatabatcher/agentid_chunks.go` | 59 | 59 | SOURCE | FULL |  |
| `coderd/agentapi/metadatabatcher/agentid_chunks_test.go` | 122 | 122 | SOURCE | FULL |  |
| `coderd/agentapi/metadatabatcher/metadata_batcher.go` | 398 | 398 | SOURCE | FULL |  |
| `coderd/agentapi/metadatabatcher/metadata_batcher_internal_test.go` | 1022 | 1022 | SOURCE | FULL |  |
| `coderd/agentapi/metadatabatcher/metadata_batcher_metrics.go` | 95 | 95 | SOURCE | FULL |  |
| `coderd/agentapi/metrics.go` | 97 | 97 | SOURCE | FULL |  |
| `coderd/agentapi/resources_monitoring.go` | 277 | 277 | SOURCE | FULL |  |
| `coderd/agentapi/resources_monitoring_test.go` | 966 | 966 | SOURCE | FULL |  |
| `coderd/agentapi/resourcesmonitor/resources_monitor.go` | 129 | 129 | SOURCE | FULL |  |
| `coderd/agentapi/scripts.go` | 89 | 89 | SOURCE | FULL |  |
| `coderd/agentapi/scripts_test.go` | 249 | 249 | SOURCE | FULL |  |
| `coderd/agentapi/stats.go` | 90 | 90 | SOURCE | FULL |  |
| `coderd/agentapi/stats_test.go` | 804 | 804 | SOURCE | FULL |  |
| `coderd/agentapi/subagent.go` | 395 | 395 | SOURCE | FULL |  |
| `coderd/agentapi/subagent_test.go` | 1676 | 1676 | SOURCE | FULL |  |
| `coderd/agentapi/validation_test.go` | 90 | 90 | SOURCE | FULL |  |
| `coderd/agentmetrics/labels.go` | 38 | 38 | SOURCE | FULL |  |
| `coderd/agentmetrics/labels_test.go` | 55 | 55 | SOURCE | FULL |  |
| `coderd/ai_providers.go` | 1009 | 1009 | SOURCE | FULL |  |
| `coderd/ai_providers_backfill.go` | 69 | 69 | SOURCE | FULL |  |
| `coderd/ai_providers_backfill_test.go` | 249 | 249 | SOURCE | FULL |  |
| `coderd/ai_providers_bedrock.go` | 54 | 54 | SOURCE | FULL |  |
| `coderd/ai_providers_bedrock_test.go` | 360 | 360 | SOURCE | TEST |  |
| `coderd/ai_providers_internal_test.go` | 170 | 170 | SOURCE | TEST |  |
| `coderd/ai_providers_pubsub_test.go` | 62 | 62 | SOURCE | TEST |  |
| `coderd/ai_providers_test.go` | 2559 | 2559 | SOURCE | TEST |  |
| `coderd/aibridge_test.go` | 100 | 100 | SOURCE | TEST |  |
| `coderd/aibridged.go` | 124 | 124 | SOURCE | SOURCE |  |
| `coderd/aibridged/aibridged.go` | 515 | 515 | SOURCE | SOURCE |  |
| `coderd/aibridged/aibridged_internal_test.go` | 476 | 476 | SOURCE | TEST |  |
| `coderd/aibridged/aibridged_test.go` | 1391 | 1391 | SOURCE | TEST |  |
| `coderd/aibridged/aibridgedmock/clientmock.go` | 237 | 237 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: MockGen; latest commit: affb359d13 feat: synchronise provider changes with `WatchAIProviders` (#27091) |
| `coderd/aibridged/aibridgedmock/doc.go` | 4 | 4 | SOURCE | SOURCE |  |
| `coderd/aibridged/aibridgedmock/poolmock.go` | 100 | 100 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: MockGen; latest commit: c47eb47393 feat: add stateless AI Gateway proxy mode (#29349) |
| `coderd/aibridged/backend_internal_test.go` | 296 | 296 | SOURCE | TEST |  |
| `coderd/aibridged/backend_test.go` | 550 | 550 | SOURCE | TEST |  |
| `coderd/aibridged/client.go` | 39 | 39 | SOURCE | SOURCE |  |
| `coderd/aibridged/dialer.go` | 101 | 101 | SOURCE | SOURCE |  |
| `coderd/aibridged/export_test.go` | 7 | 7 | SOURCE | TEST |  |
| `coderd/aibridged/http.go` | 253 | 253 | SOURCE | SOURCE |  |
| `coderd/aibridged/mcp.go` | 206 | 206 | SOURCE | SOURCE |  |
| `coderd/aibridged/mcp_internal_test.go` | 62 | 62 | SOURCE | TEST |  |
| `coderd/aibridged/metrics.go` | 94 | 94 | SOURCE | SOURCE |  |
| `coderd/aibridged/metrics_test.go` | 84 | 84 | SOURCE | TEST |  |
| `coderd/aibridged/pool.go` | 357 | 357 | SOURCE | SOURCE |  |
| `coderd/aibridged/pool_drain_test.go` | 266 | 266 | SOURCE | TEST |  |
| `coderd/aibridged/pool_test.go` | 551 | 551 | SOURCE | TEST |  |
| `coderd/aibridged/poolpolicy_test.go` | 129 | 129 | SOURCE | TEST |  |
| `coderd/aibridged/proto/aibridged.pb.go` | 2843 | 2843 | GENERATED | STRUCTURED | Generated artifact by filename/generator marker (STRICT_EVERY_LINE=false); Generator: protoc-gen-go; latest commit: 15365c69cf feat: use the resolved organization for AI Gateway budgets and cost (1/2) (#311 |
| `coderd/aibridged/proto/aibridged.proto` | 277 | 277 | SOURCE | SOURCE |  |
| `coderd/aibridged/proto/aibridged_drpc.pb.go` | 684 | 684 | GENERATED | STRUCTURED | Generated artifact by filename/generator marker (STRICT_EVERY_LINE=false); Generator: protoc-gen-go-drpc; latest commit: affb359d13 feat: synchronise provider changes with `WatchAIProviders` (#27091) |
| `coderd/aibridged/proto/version.go` | 49 | 49 | SOURCE | SOURCE |  |
| `coderd/aibridged/provider.go` | 57 | 57 | SOURCE | SOURCE |  |
| `coderd/aibridged/provider_test.go` | 33 | 33 | SOURCE | TEST |  |
| `coderd/aibridged/reload.go` | 137 | 137 | SOURCE | SOURCE |  |
| `coderd/aibridged/reload_test.go` | 399 | 399 | SOURCE | TEST |  |
| `coderd/aibridged/request.go` | 9 | 9 | SOURCE | SOURCE |  |
| `coderd/aibridged/server.go` | 10 | 10 | SOURCE | SOURCE |  |
| `coderd/aibridged/testhooks.go` | 29 | 29 | SOURCE | SOURCE |  |
| `coderd/aibridged/transport.go` | 224 | 224 | SOURCE | SOURCE |  |
| `coderd/aibridged/transport_test.go` | 540 | 540 | SOURCE | TEST |  |
| `coderd/aibridged/utils_test.go` | 27 | 27 | SOURCE | TEST |  |
| `coderd/aibridgedserver/aibridgedserver.go` | 1363 | 1363 | SOURCE | SOURCE |  |
| `coderd/aibridgedserver/aibridgedserver_test.go` | 5749 | 5749 | SOURCE | FULL |  |
| `coderd/aibridgedserver/cost.go` | 230 | 230 | SOURCE | FULL |  |
| `coderd/aibridgedserver/cost_internal_test.go` | 258 | 258 | SOURCE | FULL |  |
| `coderd/aibridgedserver/metrics.go` | 138 | 138 | SOURCE | FULL |  |
| `coderd/aibridgedserver/metrics_internal_test.go` | 153 | 153 | SOURCE | FULL |  |
| `coderd/aibridgedserver/notifications.go` | 213 | 213 | SOURCE | FULL |  |
| `coderd/aibridgedserver/orgresolver.go` | 106 | 106 | SOURCE | FULL |  |
| `coderd/aibridgedserver/register.go` | 28 | 28 | SOURCE | FULL |  |
| `coderd/aibridgedtest/aibridgedtest.go` | 66 | 66 | SOURCE | FULL |  |
| `coderd/aiseats/aiseats.go` | 33 | 33 | SOURCE | FULL |  |
| `coderd/apidoc/docs.go` | 37631 | 37631 | GENERATED | STRUCTURED | Generated artifact by filename/generator marker (STRICT_EVERY_LINE=false); Generator: swaggo/swag; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/apidoc/swagger.json` | 34814 | 34814 | GENERATED | STRUCTURED | Generated artifact by filename/generator marker (STRICT_EVERY_LINE=false); Generator: Protobuf/SQLC/OpenAPI/Mock/Snapshot; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/apikey.go` | 632 | 632 | SOURCE | FULL |  |
| `coderd/apikey/apikey.go` | 214 | 214 | SOURCE | FULL |  |
| `coderd/apikey/apikey_test.go` | 253 | 253 | SOURCE | FULL |  |
| `coderd/apikey_scopes_validation_test.go` | 64 | 64 | SOURCE | FULL |  |
| `coderd/apikey_test.go` | 938 | 938 | SOURCE | FULL |  |
| `coderd/apiroot.go` | 21 | 21 | SOURCE | FULL |  |
| `coderd/audit.go` | 653 | 653 | SOURCE | FULL |  |
| `coderd/audit_internal_test.go` | 226 | 226 | SOURCE | FULL |  |
| `coderd/audit_test.go` | 672 | 672 | SOURCE | FULL |  |
| `coderd/authlink/authlink.go` | 141 | 141 | SOURCE | FULL |  |
| `coderd/authlink/authlink_test.go` | 387 | 387 | SOURCE | FULL |  |
| `coderd/authlink/doc.go` | 10 | 10 | SOURCE | FULL |  |
| `coderd/authorize.go` | 339 | 339 | SOURCE | FULL |  |
| `coderd/authorize_anyorg_test.go` | 58 | 58 | SOURCE | FULL |  |
| `coderd/authorize_test.go` | 276 | 276 | SOURCE | FULL |  |
| `coderd/autobuild/doc.go` | 3 | 3 | SOURCE | FULL |  |
| `coderd/autobuild/lifecycle_executor.go` | 815 | 815 | SOURCE | FULL |  |
| `coderd/autobuild/lifecycle_executor_internal_test.go` | 380 | 380 | SOURCE | FULL |  |
| `coderd/autobuild/lifecycle_executor_test.go` | 2362 | 2362 | SOURCE | FULL |  |
| `coderd/autobuild/notify/notifier.go` | 133 | 133 | SOURCE | FULL |  |
| `coderd/autobuild/notify/notifier_test.go` | 125 | 125 | SOURCE | FULL |  |
| `coderd/awsidentity/awsidentity.go` | 321 | 321 | SOURCE | FULL |  |
| `coderd/awsidentity/awsidentity_test.go` | 53 | 53 | SOURCE | FULL |  |
| `coderd/azureidentity/azureidentity.go` | 1166 | 1166 | SOURCE | FULL |  |
| `coderd/azureidentity/azureidentity_internal_test.go` | 76 | 76 | SOURCE | FULL |  |
| `coderd/azureidentity/azureidentity_test.go` | 281 | 281 | SOURCE | FULL |  |
| `coderd/azureidentity/generate.sh` | 53 | 53 | SOURCE | FULL |  |
| `coderd/azureidentity/roots_darwin.go` | 111 | 111 | SOURCE | FULL |  |
| `coderd/azureidentity/roots_darwin_internal_test.go` | 45 | 45 | SOURCE | FULL |  |
| `coderd/azureidentity/roots_other.go` | 10 | 10 | SOURCE | FULL |  |
| `coderd/boundary_logs_test.go` | 107 | 107 | SOURCE | FULL |  |
| `coderd/boundaryusage/doc.go` | 81 | 81 | SOURCE | FULL |  |
| `coderd/boundaryusage/tracker.go` | 153 | 153 | SOURCE | FULL |  |
| `coderd/boundaryusage/tracker_test.go` | 592 | 592 | SOURCE | FULL |  |
| `coderd/cachecompress/LICENSE` | 20 | 20 | SOURCE | FULL |  |
| `coderd/cachecompress/compress.go` | 438 | 438 | SOURCE | FULL |  |
| `coderd/cachecompress/compress_internal_test.go` | 261 | 261 | SOURCE | FULL |  |
| `coderd/chat_project_acl.go` | 364 | 364 | SOURCE | FULL |  |
| `coderd/chat_project_acl_test.go` | 493 | 493 | SOURCE | FULL |  |
| `coderd/chat_project_instructions.go` | 261 | 261 | SOURCE | FULL |  |
| `coderd/chat_project_instructions_test.go` | 123 | 123 | SOURCE | FULL |  |
| `coderd/chat_project_memories.go` | 151 | 151 | SOURCE | FULL |  |
| `coderd/chat_project_memories_test.go` | 114 | 114 | SOURCE | FULL |  |
| `coderd/chat_project_skills.go` | 244 | 244 | SOURCE | FULL |  |
| `coderd/chat_project_skills_test.go` | 98 | 98 | SOURCE | FULL |  |
| `coderd/chat_projects.go` | 338 | 338 | SOURCE | FULL |  |
| `coderd/chat_projects_test.go` | 753 | 753 | SOURCE | FULL |  |
| `coderd/chat_routes.go` | 243 | 243 | SOURCE | FULL |  |
| `coderd/chat_routes_test.go` | 72 | 72 | SOURCE | FULL |  |
| `coderd/client_test.go` | 32 | 32 | SOURCE | FULL |  |
| `coderd/coderd.go` | 2701 | 2701 | SOURCE | FULL |  |
| `coderd/coderd_internal_test.go` | 80 | 80 | SOURCE | FULL |  |
| `coderd/coderd_test.go` | 677 | 677 | SOURCE | FULL |  |
| `coderd/connectionlog/connectionlog.go` | 141 | 141 | SOURCE | FULL |  |
| `coderd/csp.go` | 66 | 66 | SOURCE | FULL |  |
| `coderd/csp_test.go` | 69 | 69 | SOURCE | FULL |  |
| `coderd/debug.go` | 684 | 684 | SOURCE | FULL |  |
| `coderd/debug_test.go` | 635 | 635 | SOURCE | FULL |  |
| `coderd/deployment.go` | 86 | 86 | SOURCE | FULL |  |
| `coderd/deployment_test.go` | 81 | 81 | SOURCE | FULL |  |
| `coderd/deprecated.go` | 85 | 85 | SOURCE | FULL |  |
| `coderd/dynamicparameters/error.go` | 137 | 137 | SOURCE | FULL |  |
| `coderd/dynamicparameters/presets.go` | 28 | 28 | SOURCE | FULL |  |
| `coderd/dynamicparameters/render.go` | 404 | 404 | SOURCE | FULL |  |
| `coderd/dynamicparameters/render_test.go` | 58 | 58 | SOURCE | FULL |  |
| `coderd/dynamicparameters/rendermock/mock.go` | 2 | 2 | SOURCE | FULL |  |
| `coderd/dynamicparameters/rendermock/rendermock.go` | 71 | 71 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: MockGen; latest commit: ddc0e99c69 chore: remove coder_secret Terraform integration (#25512) |
| `coderd/dynamicparameters/resolver.go` | 266 | 266 | SOURCE | FULL |  |
| `coderd/dynamicparameters/resolver_test.go` | 383 | 383 | SOURCE | FULL |  |
| `coderd/dynamicparameters/static.go` | 146 | 146 | SOURCE | FULL |  |
| `coderd/dynamicparameters/tags.go` | 104 | 104 | SOURCE | FULL |  |
| `coderd/dynamicparameters/tags_internal_test.go` | 666 | 666 | SOURCE | FULL |  |
| `coderd/dynamicparameters/variablevalues.go` | 65 | 65 | SOURCE | FULL |  |
| `coderd/entitlements/entitlements.go` | 175 | 175 | SOURCE | FULL |  |
| `coderd/entitlements/entitlements_test.go` | 124 | 124 | SOURCE | FULL |  |
| `coderd/exp_chats.go` | 9710 | 9710 | SOURCE | FULL |  |
| `coderd/exp_chats_acl.go` | 322 | 322 | SOURCE | FULL |  |
| `coderd/exp_chats_acl_test.go` | 812 | 812 | SOURCE | FULL |  |
| `coderd/exp_chats_chatstate_test.go` | 618 | 618 | SOURCE | FULL |  |
| `coderd/exp_chats_hooks_test.go` | 621 | 621 | SOURCE | FULL |  |
| `coderd/exp_chats_internal_test.go` | 842 | 842 | SOURCE | FULL |  |
| `coderd/exp_chats_model_acl.go` | 214 | 214 | SOURCE | FULL |  |
| `coderd/exp_chats_model_acl_test.go` | 796 | 796 | SOURCE | FULL |  |
| `coderd/exp_chats_model_audit_test.go` | 206 | 206 | SOURCE | FULL |  |
| `coderd/exp_chats_model_config_list_test.go` | 309 | 309 | SOURCE | FULL |  |
| `coderd/exp_chats_queue_edit_test.go` | 255 | 255 | SOURCE | FULL |  |
| `coderd/exp_chats_reasoning_mode_test.go` | 184 | 184 | SOURCE | FULL |  |
| `coderd/exp_chats_skill_invocation_test.go` | 126 | 126 | SOURCE | FULL |  |
| `coderd/exp_chats_template_parameters_test.go` | 75 | 75 | SOURCE | FULL |  |
| `coderd/exp_chats_test.go` | 19692 | 19692 | SOURCE | TEST |  |
| `coderd/exp_chats_workspace_file_test.go` | 1067 | 1067 | SOURCE | FULL |  |
| `coderd/experimentrules_test.go` | 292 | 292 | SOURCE | FULL |  |
| `coderd/experiments.go` | 212 | 212 | SOURCE | FULL |  |
| `coderd/experiments/compile_internal_test.go` | 42 | 42 | SOURCE | FULL |  |
| `coderd/experiments/condition.go` | 181 | 181 | SOURCE | FULL |  |
| `coderd/experiments/dbstore.go` | 90 | 90 | SOURCE | FULL |  |
| `coderd/experiments/dbstore_test.go` | 127 | 127 | SOURCE | FULL |  |
| `coderd/experiments/evaluator.go` | 236 | 236 | SOURCE | FULL |  |
| `coderd/experiments/experiments_test.go` | 593 | 593 | SOURCE | FULL |  |
| `coderd/experiments/experimentstest/store.go` | 63 | 63 | SOURCE | FULL |  |
| `coderd/experiments/rule.go` | 125 | 125 | SOURCE | FULL |  |
| `coderd/experiments/write.go` | 188 | 188 | SOURCE | FULL |  |
| `coderd/experiments/write_test.go` | 314 | 314 | SOURCE | FULL |  |
| `coderd/experiments_test.go` | 191 | 191 | SOURCE | FULL |  |
| `coderd/export_test.go` | 23 | 23 | SOURCE | FULL |  |
| `coderd/externalauth.go` | 434 | 434 | SOURCE | FULL |  |
| `coderd/externalauth_test.go` | 860 | 860 | SOURCE | FULL |  |
| `coderd/files.go` | 236 | 236 | SOURCE | FULL |  |
| `coderd/files_test.go` | 261 | 261 | SOURCE | FULL |  |
| `coderd/gitsshkey.go` | 166 | 166 | SOURCE | FULL |  |
| `coderd/gitsshkey_test.go` | 176 | 176 | SOURCE | FULL |  |
| `coderd/inboxnotifications.go` | 504 | 504 | SOURCE | FULL |  |
| `coderd/inboxnotifications_internal_test.go` | 50 | 50 | SOURCE | FULL |  |
| `coderd/inboxnotifications_test.go` | 1092 | 1092 | SOURCE | FULL |  |
| `coderd/initscript.go` | 45 | 45 | SOURCE | FULL |  |
| `coderd/initscript_test.go` | 67 | 67 | SOURCE | FULL |  |
| `coderd/inline_mcp_servers.go` | 299 | 299 | SOURCE | FULL |  |
| `coderd/inline_mcp_servers_internal_test.go` | 294 | 294 | SOURCE | FULL |  |
| `coderd/inline_mcp_servers_test.go` | 319 | 319 | SOURCE | FULL |  |
| `coderd/insights.go` | 810 | 810 | SOURCE | FULL |  |
| `coderd/insights_internal_test.go` | 482 | 482 | SOURCE | FULL |  |
| `coderd/insights_test.go` | 2568 | 2568 | SOURCE | FULL |  |
| `coderd/jobreaper/detector.go` | 402 | 402 | SOURCE | FULL |  |
| `coderd/jobreaper/detector_test.go` | 803 | 803 | SOURCE | FULL |  |
| `coderd/latencycheck.go` | 25 | 25 | SOURCE | FULL |  |
| `coderd/mcp.go` | 2406 | 2406 | SOURCE | FULL |  |
| `coderd/mcp/mcp.go` | 259 | 259 | SOURCE | FULL |  |
| `coderd/mcp/mcp_e2e_test.go` | 1859 | 1859 | SOURCE | FULL |  |
| `coderd/mcp/mcp_test.go` | 359 | 359 | SOURCE | FULL |  |
| `coderd/mcp/testdata/workspace_tools/edit_files.json.golden` | 50 | 50 | SOURCE | FULL |  |
| `coderd/mcp/testdata/workspace_tools/execute.json.golden` | 24 | 24 | SOURCE | FULL |  |
| `coderd/mcp/testdata/workspace_tools/process_list.json.golden` | 5 | 5 | SOURCE | FULL |  |
| `coderd/mcp/testdata/workspace_tools/process_output.json.golden` | 15 | 15 | SOURCE | FULL |  |
| `coderd/mcp/testdata/workspace_tools/process_signal.json.golden` | 15 | 15 | SOURCE | FULL |  |
| `coderd/mcp/testdata/workspace_tools/read_file.json.golden` | 17 | 17 | SOURCE | FULL |  |
| `coderd/mcp/testdata/workspace_tools/write_file.json.golden` | 15 | 15 | SOURCE | FULL |  |
| `coderd/mcp/workspacetools_golden_test.go` | 181 | 181 | SOURCE | FULL |  |
| `coderd/mcp_acl.go` | 460 | 460 | SOURCE | FULL |  |
| `coderd/mcp_acl_available_test.go` | 339 | 339 | SOURCE | FULL |  |
| `coderd/mcp_http.go` | 114 | 114 | SOURCE | FULL |  |
| `coderd/mcp_internal_test.go` | 468 | 468 | SOURCE | FULL |  |
| `coderd/mcp_test.go` | 4387 | 4387 | SOURCE | FULL |  |
| `coderd/mcp_transport.go` | 138 | 138 | SOURCE | FULL |  |
| `coderd/mcp_transport_bench_internal_test.go` | 149 | 149 | SOURCE | FULL |  |
| `coderd/mcp_transport_internal_test.go` | 227 | 227 | SOURCE | FULL |  |
| `coderd/members.go` | 618 | 618 | SOURCE | FULL |  |
| `coderd/members_test.go` | 201 | 201 | SOURCE | FULL |  |
| `coderd/metricscache/metricscache.go` | 292 | 292 | SOURCE | FULL |  |
| `coderd/metricscache/metricscache_test.go` | 367 | 367 | SOURCE | FULL |  |
| `coderd/nats/cluster.go` | 260 | 260 | SOURCE | FULL |  |
| `coderd/nats/cluster_internal_test.go` | 230 | 230 | SOURCE | FULL |  |
| `coderd/nats/metrics.go` | 83 | 83 | SOURCE | FULL |  |
| `coderd/nats/metrics_test.go` | 102 | 102 | SOURCE | FULL |  |
| `coderd/nats/natsbench/doc.go` | 42 | 42 | SOURCE | FULL |  |
| `coderd/nats/natsbench/main.go` | 199 | 199 | SOURCE | FULL |  |
| `coderd/nats/natsbench/main_internal_test.go` | 88 | 88 | SOURCE | FULL |  |
| `coderd/nats/natsbench/natsbench.go` | 171 | 171 | SOURCE | FULL |  |
| `coderd/nats/natsbench/natsbench_internal_test.go` | 135 | 135 | SOURCE | FULL |  |
| `coderd/nats/natsbench/plan.go` | 122 | 122 | SOURCE | FULL |  |
| `coderd/nats/natsbench/plan_internal_test.go` | 165 | 165 | SOURCE | FULL |  |
| `coderd/nats/natsbench/readiness.go` | 199 | 199 | SOURCE | FULL |  |
| `coderd/nats/natsbench/readiness_internal_test.go` | 82 | 82 | SOURCE | FULL |  |
| `coderd/nats/natsbench/report.go` | 234 | 234 | SOURCE | FULL |  |
| `coderd/nats/natsbench/report_internal_test.go` | 168 | 168 | SOURCE | FULL |  |
| `coderd/nats/natsbench/scenario.go` | 76 | 76 | SOURCE | FULL |  |
| `coderd/nats/natsbench/topology.go` | 129 | 129 | SOURCE | FULL |  |
| `coderd/nats/natsbench/workload.go` | 383 | 383 | SOURCE | FULL |  |
| `coderd/nats/natsbench/workload_internal_test.go` | 87 | 87 | SOURCE | FULL |  |
| `coderd/nats/pubsub.go` | 895 | 895 | SOURCE | FULL |  |
| `coderd/nats/pubsub_internal_test.go` | 828 | 828 | SOURCE | FULL |  |
| `coderd/nats/pubsub_test.go` | 202 | 202 | SOURCE | FULL |  |
| `coderd/nats/server.go` | 224 | 224 | SOURCE | FULL |  |
| `coderd/nats/server_internal_test.go` | 70 | 70 | SOURCE | FULL |  |
| `coderd/nats/tls.go` | 429 | 429 | SOURCE | FULL |  |
| `coderd/nats/tls_internal_test.go` | 525 | 525 | SOURCE | FULL |  |
| `coderd/notifications.go` | 458 | 458 | SOURCE | FULL |  |
| `coderd/notifications_test.go` | 488 | 488 | SOURCE | FULL |  |
| `coderd/oauth2.go` | 361 | 361 | SOURCE | FULL |  |
| `coderd/oauth2_error_compliance_test.go` | 477 | 477 | SOURCE | FULL |  |
| `coderd/oauth2_metadata_test.go` | 90 | 90 | SOURCE | FULL |  |
| `coderd/oauth2_metadata_validation_test.go` | 741 | 741 | SOURCE | FULL |  |
| `coderd/oauth2_provider_settings_test.go` | 132 | 132 | SOURCE | FULL |  |
| `coderd/oauth2_provider_state.go` | 37 | 37 | SOURCE | FULL |  |
| `coderd/oauth2_provider_state_internal_test.go` | 97 | 97 | SOURCE | FULL |  |
| `coderd/oauth2_security_test.go` | 592 | 592 | SOURCE | FULL |  |
| `coderd/oauth2_test.go` | 2676 | 2676 | SOURCE | FULL |  |
| `coderd/oauth2provider/app_secrets.go` | 127 | 127 | SOURCE | FULL |  |
| `coderd/oauth2provider/apps.go` | 404 | 404 | SOURCE | FULL |  |
| `coderd/oauth2provider/apps_internal_test.go` | 176 | 176 | SOURCE | FULL |  |
| `coderd/oauth2provider/authorize.go` | 869 | 869 | SOURCE | FULL |  |
| `coderd/oauth2provider/authorize_internal_test.go` | 857 | 857 | SOURCE | FULL |  |
| `coderd/oauth2provider/authorize_test.go` | 1483 | 1483 | SOURCE | FULL |  |
| `coderd/oauth2provider/formlimit_test.go` | 88 | 88 | SOURCE | FULL |  |
| `coderd/oauth2provider/metadata.go` | 76 | 76 | SOURCE | FULL |  |
| `coderd/oauth2provider/metadata_test.go` | 179 | 179 | SOURCE | FULL |  |
| `coderd/oauth2provider/nostore_test.go` | 434 | 434 | SOURCE | FULL |  |
| `coderd/oauth2provider/oauth2providertest/fixtures.go` | 49 | 49 | SOURCE | FULL |  |
| `coderd/oauth2provider/oauth2providertest/helpers.go` | 410 | 410 | SOURCE | FULL |  |
| `coderd/oauth2provider/oauth2providertest/oauth2_test.go` | 624 | 624 | SOURCE | FULL |  |
| `coderd/oauth2provider/pkce.go` | 59 | 59 | SOURCE | FULL |  |
| `coderd/oauth2provider/pkce_test.go` | 200 | 200 | SOURCE | FULL |  |
| `coderd/oauth2provider/provider_disabled_test.go` | 110 | 110 | SOURCE | FULL |  |
| `coderd/oauth2provider/provider_test.go` | 1608 | 1608 | SOURCE | FULL |  |
| `coderd/oauth2provider/ratelimit_test.go` | 290 | 290 | SOURCE | FULL |  |
| `coderd/oauth2provider/registration.go` | 714 | 714 | SOURCE | FULL |  |
| `coderd/oauth2provider/registration_test.go` | 950 | 950 | SOURCE | FULL |  |
| `coderd/oauth2provider/revoke.go` | 313 | 313 | SOURCE | FULL |  |
| `coderd/oauth2provider/secrets.go` | 85 | 85 | SOURCE | FULL |  |
| `coderd/oauth2provider/tokens.go` | 925 | 925 | SOURCE | FULL |  |
| `coderd/oauth2provider/tokens_internal_test.go` | 1117 | 1117 | SOURCE | FULL |  |
| `coderd/oauth2provider/tokens_test.go` | 1575 | 1575 | SOURCE | FULL |  |
| `coderd/oauth2provider/validation_test.go` | 741 | 741 | SOURCE | FULL |  |
| `coderd/oauthpki/oidcpki.go` | 283 | 283 | SOURCE | FULL |  |
| `coderd/oauthpki/okidcpki_test.go` | 355 | 355 | SOURCE | FULL |  |
| `coderd/organizations.go` | 52 | 52 | SOURCE | FULL |  |
| `coderd/organizations_test.go` | 39 | 39 | SOURCE | FULL |  |
| `coderd/organizationskillpreferences.go` | 314 | 314 | SOURCE | FULL |  |
| `coderd/organizationskillpreferences_test.go` | 207 | 207 | SOURCE | FULL |  |
| `coderd/organizationskills.go` | 242 | 242 | SOURCE | FULL |  |
| `coderd/organizationskills_acl.go` | 192 | 192 | SOURCE | FULL |  |
| `coderd/organizationskills_acl_test.go` | 356 | 356 | SOURCE | FULL |  |
| `coderd/organizationskills_test.go` | 325 | 325 | SOURCE | FULL |  |
| `coderd/pagination.go` | 34 | 34 | SOURCE | FULL |  |
| `coderd/pagination_test.go` | 141 | 141 | SOURCE | FULL |  |
| `coderd/parameters.go` | 206 | 206 | SOURCE | FULL |  |
| `coderd/parameters_test.go` | 611 | 611 | SOURCE | FULL |  |
| `coderd/portsharing/portsharing.go` | 30 | 30 | SOURCE | FULL |  |
| `coderd/pproflabel/pproflabel.go` | 48 | 48 | SOURCE | FULL |  |
| `coderd/prebuilds/api.go` | 77 | 77 | SOURCE | FULL |  |
| `coderd/prebuilds/claim.go` | 95 | 95 | SOURCE | FULL |  |
| `coderd/prebuilds/claim_test.go` | 140 | 140 | SOURCE | FULL |  |
| `coderd/prebuilds/global_snapshot.go` | 156 | 156 | SOURCE | FULL |  |
| `coderd/prebuilds/noop.go` | 42 | 42 | SOURCE | FULL |  |
| `coderd/prebuilds/parameters.go` | 42 | 42 | SOURCE | FULL |  |
| `coderd/prebuilds/parameters_test.go` | 197 | 197 | SOURCE | FULL |  |
| `coderd/prebuilds/preset_snapshot.go` | 486 | 486 | SOURCE | FULL |  |
| `coderd/prebuilds/preset_snapshot_test.go` | 1858 | 1858 | SOURCE | FULL |  |
| `coderd/prebuilds/util.go` | 26 | 26 | SOURCE | FULL |  |
| `coderd/premiumfunnel.go` | 75 | 75 | SOURCE | FULL |  |
| `coderd/premiumfunnel_test.go` | 103 | 103 | SOURCE | FULL |  |
| `coderd/presets.go` | 74 | 74 | SOURCE | FULL |  |
| `coderd/presets_test.go` | 230 | 230 | SOURCE | FULL |  |
| `coderd/promoauth/doc.go` | 4 | 4 | SOURCE | FULL |  |
| `coderd/promoauth/github.go` | 101 | 101 | SOURCE | FULL |  |
| `coderd/promoauth/oauth2.go` | 321 | 321 | SOURCE | FULL |  |
| `coderd/promoauth/oauth2_test.go` | 289 | 289 | SOURCE | TEST/FULL |  |
| `coderd/provisionerdaemons.go` | 114 | 114 | SOURCE | SOURCE/FULL |  |
| `coderd/provisionerdaemons_test.go` | 259 | 259 | SOURCE | TEST/FULL |  |
| `coderd/provisionerjobs.go` | 710 | 710 | SOURCE | SOURCE/FULL |  |
| `coderd/provisionerjobs_internal_test.go` | 431 | 431 | SOURCE | TEST/FULL |  |
| `coderd/provisionerjobs_test.go` | 476 | 476 | SOURCE | TEST/FULL |  |
| `coderd/provisionerkey/provisionerkey.go` | 52 | 52 | SOURCE | SOURCE/FULL |  |
| `coderd/proxyhealth/proxyhealth.go` | 8 | 8 | SOURCE | SOURCE/FULL |  |
| `coderd/pubsub/aiproviderschangedevent.go` | 11 | 11 | SOURCE | SOURCE/FULL |  |
| `coderd/pubsub/chatconfigevent.go` | 53 | 53 | SOURCE | SOURCE/FULL |  |
| `coderd/pubsub/chatstateupdate.go` | 84 | 84 | SOURCE | SOURCE/FULL |  |
| `coderd/pubsub/chatwatchevent.go` | 36 | 36 | SOURCE | SOURCE/FULL |  |
| `coderd/pubsub/inboxnotification.go` | 43 | 43 | SOURCE | SOURCE/FULL |  |
| `coderd/pubsub/provisionerkeydeleted.go` | 9 | 9 | SOURCE | SOURCE/FULL |  |
| `coderd/render/escape.go` | 188 | 188 | SOURCE | SOURCE/FULL |  |
| `coderd/render/escape_internal_test.go` | 313 | 313 | SOURCE | TEST/FULL |  |
| `coderd/render/escape_sink_internal_test.go` | 321 | 321 | SOURCE | TEST/FULL |  |
| `coderd/render/markdown.go` | 247 | 247 | SOURCE | SOURCE/FULL |  |
| `coderd/render/markdown_test.go` | 145 | 145 | SOURCE | TEST/FULL |  |
| `coderd/roles.go` | 116 | 116 | SOURCE | SOURCE/FULL |  |
| `coderd/roles_test.go` | 56 | 56 | SOURCE | TEST/FULL |  |
| `coderd/runtimeconfig/doc.go` | 10 | 10 | SOURCE | SOURCE/FULL |  |
| `coderd/runtimeconfig/entry.go` | 104 | 104 | SOURCE | SOURCE/FULL |  |
| `coderd/runtimeconfig/entry_test.go` | 77 | 77 | SOURCE | TEST/FULL |  |
| `coderd/runtimeconfig/manager.go` | 28 | 28 | SOURCE | SOURCE/FULL |  |
| `coderd/runtimeconfig/resolver.go` | 76 | 76 | SOURCE | SOURCE/FULL |  |
| `coderd/runtimeconfig/spec.go` | 39 | 39 | SOURCE | SOURCE/FULL |  |
| `coderd/runtimeconfig/util.go` | 11 | 11 | SOURCE | SOURCE/FULL |  |
| `coderd/scopes_catalog.go` | 30 | 30 | SOURCE | SOURCE/FULL |  |
| `coderd/scopes_catalog_api_test.go` | 30 | 30 | SOURCE | TEST/FULL |  |
| `coderd/searchquery/search.go` | 907 | 907 | SOURCE | SOURCE/FULL |  |
| `coderd/searchquery/search_test.go` | 1865 | 1865 | SOURCE | TEST/FULL |  |
| `coderd/swagger_request_interceptor.js` | 15 | 15 | SOURCE | SOURCE/FULL |  |
| `coderd/tailnet.go` | 1008 | 1008 | SOURCE | SOURCE/FULL |  |
| `coderd/tailnet_internal_test.go` | 414 | 414 | SOURCE | TEST/FULL |  |
| `coderd/tailnet_test.go` | 775 | 775 | SOURCE | TEST/FULL |  |
| `coderd/templatebuilder/bases.go` | 456 | 456 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/bases/aws-linux/README.md` | 98 | 98 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/aws-linux/base.json` | 12 | 12 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/aws-linux/cloud-init/cloud-config.yaml.tftpl` | 8 | 8 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/bases/aws-linux/cloud-init/userdata.sh.tftpl` | 2 | 2 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/bases/aws-linux/main.tf.tmpl` | 264 | 264 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/aws-windows/README.md` | 92 | 92 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/aws-windows/base.json` | 12 | 12 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/aws-windows/main.tf.tmpl` | 214 | 214 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/azure-linux/README.md` | 50 | 50 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/azure-linux/base.json` | 12 | 12 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/azure-linux/cloud-init/cloud-config.yaml.tftpl` | 56 | 56 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/bases/azure-linux/main.tf.tmpl` | 293 | 293 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/digitalocean-linux/README.md` | 50 | 50 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/digitalocean-linux/base.json` | 31 | 31 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/digitalocean-linux/cloud-config.yaml.tftpl` | 46 | 46 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/bases/digitalocean-linux/main.tf.tmpl` | 328 | 328 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/docker/README.md` | 65 | 65 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/docker/base.json` | 25 | 25 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/docker/main.tf.tmpl` | 205 | 205 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/gcp-linux/README.md` | 62 | 62 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/gcp-linux/base.json` | 22 | 22 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/gcp-linux/main.tf.tmpl` | 153 | 153 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/gcp-windows/README.md` | 62 | 62 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/gcp-windows/base.json` | 22 | 22 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/gcp-windows/main.tf.tmpl` | 97 | 97 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/kubernetes/README.md` | 53 | 53 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/kubernetes/base.json` | 42 | 42 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/kubernetes/main.tf.tmpl` | 321 | 321 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/quickstart/README.md` | 64 | 64 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/quickstart/base.json` | 12 | 12 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/quickstart/install-languages.sh.tftpl` | 101 | 101 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/bases/quickstart/main.tf.tmpl` | 262 | 262 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases/scratch/README.md` | 32 | 32 | SOURCE | DOCS/FULL |  |
| `coderd/templatebuilder/bases/scratch/base.json` | 12 | 12 | SOURCE | CONFIG/FULL |  |
| `coderd/templatebuilder/bases/scratch/main.tf.tmpl` | 40 | 40 | SOURCE | UI_TEXT/FULL |  |
| `coderd/templatebuilder/bases_internal_test.go` | 325 | 325 | SOURCE | TEST/FULL |  |
| `coderd/templatebuilder/bases_test.go` | 231 | 231 | SOURCE | TEST/FULL |  |
| `coderd/templatebuilder/catalog.go` | 214 | 214 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/catalog_internal_test.go` | 242 | 242 | SOURCE | TEST/FULL |  |
| `coderd/templatebuilder/catalog_test.go` | 162 | 162 | SOURCE | TEST/FULL |  |
| `coderd/templatebuilder/compose.go` | 496 | 496 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/compose_internal_test.go` | 180 | 180 | SOURCE | TEST/FULL |  |
| `coderd/templatebuilder/compose_test.go` | 774 | 774 | SOURCE | TEST/FULL |  |
| `coderd/templatebuilder/errors.go` | 170 | 170 | SOURCE | SOURCE/FULL |  |
| `coderd/templatebuilder/errors_test.go` | 311 | 311 | SOURCE | TEST |  |
| `coderd/templatebuilder/modules/aider/aider.tf.tmpl` | 32 | 32 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/aider/module.json` | 193 | 193 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/amazon-q/amazon-q.tf.tmpl` | 33 | 33 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/amazon-q/module.json` | 205 | 205 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/antigravity/antigravity.tf.tmpl` | 9 | 9 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/antigravity/module.json` | 56 | 56 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/claude-code/claude-code.tf.tmpl` | 26 | 26 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/claude-code/module.json` | 143 | 143 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/code-server/code-server.tf.tmpl` | 17 | 17 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/code-server/module.json` | 128 | 128 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/codex/codex.tf.tmpl` | 24 | 24 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/codex/module.json` | 126 | 126 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/cursor/cursor.tf.tmpl` | 9 | 9 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/cursor/module.json` | 54 | 54 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/dotfiles/dotfiles.tf.tmpl` | 14 | 14 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/dotfiles/module.json` | 94 | 94 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/filebrowser/filebrowser.tf.tmpl` | 10 | 10 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/filebrowser/module.json` | 61 | 61 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/git-clone/git-clone.tf.tmpl` | 12 | 12 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/git-clone/module.json` | 77 | 77 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/git-commit-signing/git-commit-signing.tf.tmpl` | 6 | 6 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/git-commit-signing/module.json` | 26 | 26 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/git-config/git-config.tf.tmpl` | 8 | 8 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/git-config/module.json` | 44 | 44 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/jetbrains/jetbrains.tf.tmpl` | 13 | 13 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/jetbrains/module.json` | 88 | 88 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/jupyterlab/jupyterlab.tf.tmpl` | 8 | 8 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/jupyterlab/module.json` | 45 | 45 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/kasmvnc/kasmvnc.tf.tmpl` | 9 | 9 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/kasmvnc/module.json` | 54 | 54 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/kiro/kiro.tf.tmpl` | 9 | 9 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/kiro/module.json` | 55 | 55 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/personalize/module.json` | 35 | 35 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/personalize/personalize.tf.tmpl` | 7 | 7 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/vscode-desktop/module.json` | 44 | 44 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/vscode-desktop/vscode-desktop.tf.tmpl` | 8 | 8 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/vscode-web/module.json` | 137 | 137 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/vscode-web/vscode-web.tf.tmpl` | 18 | 18 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/windsurf/module.json` | 54 | 54 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/windsurf/windsurf.tf.tmpl` | 9 | 9 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/modules/zed/module.json` | 54 | 54 | SOURCE | CONFIG |  |
| `coderd/templatebuilder/modules/zed/zed.tf.tmpl` | 9 | 9 | SOURCE | UI_TEXT |  |
| `coderd/templatebuilder/prerequisites.go` | 45 | 45 | SOURCE | SOURCE |  |
| `coderd/templatebuilder/prerequisites_test.go` | 142 | 142 | SOURCE | TEST |  |
| `coderd/templatebuilder/render.go` | 210 | 210 | SOURCE | SOURCE |  |
| `coderd/templatebuilder/render_test.go` | 468 | 468 | SOURCE | TEST |  |
| `coderd/templatebuilder/testdata/aws-linux.tf.golden` | 264 | 264 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/aws-windows.tf.golden` | 214 | 214 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/azure-linux.tf.golden` | 293 | 293 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/digitalocean-linux.tf.golden` | 328 | 328 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/docker.tf.golden` | 188 | 188 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/gcp-linux.tf.golden` | 153 | 153 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/gcp-windows.tf.golden` | 97 | 97 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/kubernetes.tf.golden` | 304 | 304 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/quickstart.tf.golden` | 262 | 262 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/testdata/scratch.tf.golden` | 40 | 40 | SOURCE | DATA_FIXTURE |  |
| `coderd/templatebuilder/validate.go` | 118 | 118 | SOURCE | SOURCE |  |
| `coderd/templatebuilder/validate_internal_test.go` | 169 | 169 | SOURCE | TEST |  |
| `coderd/templatebuilder_compose_test.go` | 202 | 202 | SOURCE | TEST |  |
| `coderd/templatebuilder_handler.go` | 794 | 794 | SOURCE | SOURCE |  |
| `coderd/templatebuilder_handler_test.go` | 538 | 538 | SOURCE | TEST |  |
| `coderd/templates.go` | 1079 | 1079 | SOURCE | SOURCE |  |
| `coderd/templates_meta_update.go` | 185 | 185 | SOURCE | SOURCE |  |
| `coderd/templates_meta_update_internal_test.go` | 567 | 567 | SOURCE | TEST |  |
| `coderd/templates_test.go` | 2538 | 2538 | SOURCE | TEST |  |
| `coderd/templateversions.go` | 2059 | 2059 | SOURCE | SOURCE |  |
| `coderd/templateversions_test.go` | 2713 | 2713 | SOURCE | TEST |  |
| `coderd/testdata/insights/template/disabled_week_deployment_wide.json.golden` | 62 | 62 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_three_weeks_second_template.json.golden` | 85 | 85 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_three_weeks_second_template_only_interval_reports.json.golden` | 29 | 29 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_three_weeks_second_template_only_report.json.golden` | 58 | 58 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_week_all_templates.json.golden` | 162 | 162 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_week_deployment_wide.json.golden` | 162 | 162 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_week_first_template.json.golden` | 128 | 128 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_week_other_timezone_(São_Paulo).json.golden` | 147 | 147 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_week_second_template.json.golden` | 102 | 102 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_week_third_template.json.golden` | 104 | 104 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_weekly_aggregated_deployment_wide.json.golden` | 110 | 110 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_weekly_aggregated_first_template.json.golden` | 80 | 80 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/multiple_users_and_workspaces_weekly_aggregated_templates.json.golden` | 110 | 110 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/parameters_two_days_ago,_no_data.json.golden` | 11 | 11 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/template/parameters_yesterday_and_today_deployment_wide.json.golden` | 132 | 132 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/disabled_week_deployment_wide.json.golden` | 8 | 8 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_three_weeks_second_template.json.golden` | 20 | 20 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_week_all_templates.json.golden` | 41 | 41 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_week_deployment_wide.json.golden` | 41 | 41 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_week_first_template.json.golden` | 29 | 29 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_week_other_timezone_(São_Paulo).json.golden` | 41 | 41 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_week_second_template.json.golden` | 20 | 20 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_week_third_template.json.golden` | 20 | 20 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_weekly_aggregated_deployment_wide.json.golden` | 41 | 41 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_weekly_aggregated_first_template.json.golden` | 29 | 29 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/insights/user-activity/multiple_users_and_workspaces_weekly_aggregated_templates.json.golden` | 41 | 41 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/parameters/modules/.terraform/modules/jetbrains_gateway/main.tf` | 94 | 94 | SOURCE | INFRA |  |
| `coderd/testdata/parameters/modules/.terraform/modules/modules.json` | 1 | 1 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/parameters/modules/main.tf` | 47 | 47 | SOURCE | INFRA |  |
| `coderd/testdata/parameters/public_key/main.tf` | 14 | 14 | SOURCE | INFRA |  |
| `coderd/testdata/parameters/public_key/plan.json` | 80 | 80 | SOURCE | DATA_FIXTURE |  |
| `coderd/testdata/parameters/variables/main.tf` | 30 | 30 | SOURCE | INFRA |  |
| `coderd/tracing/drpc.go` | 54 | 54 | SOURCE | SOURCE |  |
| `coderd/tracing/exporter.go` | 154 | 154 | SOURCE | SOURCE |  |
| `coderd/tracing/httpmw.go` | 242 | 242 | SOURCE | SOURCE |  |
| `coderd/tracing/httpmw_internal_test.go` | 104 | 104 | SOURCE | TEST |  |
| `coderd/tracing/httpmw_test.go` | 604 | 604 | SOURCE | TEST |  |
| `coderd/tracing/postgres.go` | 45 | 45 | SOURCE | SOURCE |  |
| `coderd/tracing/slog.go` | 119 | 119 | SOURCE | SOURCE |  |
| `coderd/tracing/slog_test.go` | 210 | 210 | SOURCE | TEST |  |
| `coderd/tracing/status_writer.go` | 136 | 136 | SOURCE | SOURCE |  |
| `coderd/tracing/status_writer_test.go` | 189 | 189 | SOURCE | TEST |  |
| `coderd/tracing/util.go` | 55 | 55 | SOURCE | SOURCE |  |
| `coderd/tracing/util_test.go` | 39 | 39 | SOURCE | TEST |  |
| `coderd/updatecheck.go` | 60 | 60 | SOURCE | SOURCE |  |
| `coderd/updatecheck/updatecheck.go` | 240 | 240 | SOURCE | SOURCE |  |
| `coderd/updatecheck/updatecheck_test.go` | 156 | 156 | SOURCE | TEST |  |
| `coderd/updatecheck_test.go` | 77 | 77 | SOURCE | TEST |  |
| `coderd/usage/inserter.go` | 58 | 58 | SOURCE | SOURCE |  |
| `coderd/usage/usagetypes/events.go` | 242 | 242 | SOURCE | SOURCE |  |
| `coderd/usage/usagetypes/events_test.go` | 100 | 100 | SOURCE | TEST |  |
| `coderd/usage/usagetypes/tallyman.go` | 70 | 70 | SOURCE | SOURCE |  |
| `coderd/usage/usagetypes/tallyman_test.go` | 85 | 85 | SOURCE | TEST |  |
| `coderd/userauth.go` | 2344 | 2344 | SOURCE | SOURCE |  |
| `coderd/userauth_internal_test.go` | 65 | 65 | SOURCE | TEST |  |
| `coderd/userauth_test.go` | 3220 | 3220 | SOURCE | TEST |  |
| `coderd/userpassword/hashing_bench_test.go` | 71 | 71 | SOURCE | TEST |  |
| `coderd/userpassword/userpassword.go` | 151 | 151 | SOURCE | SOURCE |  |
| `coderd/userpassword/userpassword_test.go` | 135 | 135 | SOURCE | TEST |  |
| `coderd/users.go` | 2288 | 2288 | SOURCE | SOURCE |  |
| `coderd/users_test.go` | 3274 | 3274 | SOURCE | TEST |  |
| `coderd/usersecrets.go` | 727 | 727 | SOURCE | SOURCE |  |
| `coderd/usersecrets_audit_test.go` | 193 | 193 | SOURCE | TEST |  |
| `coderd/usersecrets_concurrency_test.go` | 89 | 89 | SOURCE | TEST |  |
| `coderd/usersecrets_filepath_policy_test.go` | 112 | 112 | SOURCE | TEST |  |
| `coderd/usersecrets_internal_test.go` | 124 | 124 | SOURCE | TEST |  |
| `coderd/usersecrets_test.go` | 918 | 918 | SOURCE | TEST |  |
| `coderd/usersecretsimport_test.go` | 375 | 375 | SOURCE | TEST |  |
| `coderd/userskills.go` | 468 | 468 | SOURCE | SOURCE |  |
| `coderd/userskills_test.go` | 801 | 801 | SOURCE | TEST |  |
| `coderd/webpush.go` | 203 | 203 | SOURCE | SOURCE |  |
| `coderd/webpush/webpush.go` | 556 | 556 | SOURCE | SOURCE |  |
| `coderd/webpush/webpush_internal_test.go` | 17 | 17 | SOURCE | TEST |  |
| `coderd/webpush/webpush_test.go` | 753 | 753 | SOURCE | TEST |  |
| `coderd/webpush_internal_test.go` | 151 | 151 | SOURCE | TEST |  |
| `coderd/webpush_test.go` | 251 | 251 | SOURCE | TEST |  |
| `coderd/workspaceagentportshare.go` | 204 | 204 | SOURCE | SOURCE |  |
| `coderd/workspaceagentportshare_test.go` | 220 | 220 | SOURCE | TEST |  |
| `coderd/workspaceagents.go` | 2756 | 2756 | SOURCE | SOURCE |  |
| `coderd/workspaceagents_active_chat_internal_test.go` | 126 | 126 | SOURCE | TEST |  |
| `coderd/workspaceagents_internal_test.go` | 1102 | 1102 | SOURCE | TEST |  |
| `coderd/workspaceagents_test.go` | 4412 | 4412 | SOURCE | TEST |  |
| `coderd/workspaceagentsrpc.go` | 598 | 598 | SOURCE | SOURCE |  |
| `coderd/workspaceagentsrpc_internal_test.go` | 626 | 626 | SOURCE | TEST |  |
| `coderd/workspaceagentsrpc_test.go` | 396 | 396 | SOURCE | TEST |  |
| `coderd/workspaceapps.go` | 213 | 213 | SOURCE | SOURCE |  |
| `coderd/workspaceapps_test.go` | 330 | 330 | SOURCE | TEST |  |
| `coderd/workspacebuilddebug_test.go` | 166 | 166 | SOURCE | TEST |  |
| `coderd/workspacebuilds.go` | 1740 | 1740 | SOURCE | SOURCE |  |
| `coderd/workspacebuilds_internal_test.go` | 301 | 301 | SOURCE | TEST |  |
| `coderd/workspacebuilds_on_success_test.go` | 840 | 840 | SOURCE | TEST |  |
| `coderd/workspacebuilds_test.go` | 2384 | 2384 | SOURCE | TEST |  |
| `coderd/workspaceconnwatcher/watcher.go` | 333 | 333 | SOURCE | SOURCE |  |
| `coderd/workspaceconnwatcher/watcher_test.go` | 506 | 506 | SOURCE | TEST |  |
| `coderd/workspaceproxies.go` | 94 | 94 | SOURCE | SOURCE |  |
| `coderd/workspaceproxies_test.go` | 68 | 68 | SOURCE | TEST |  |
| `coderd/workspaceresourceauth.go` | 213 | 213 | SOURCE | SOURCE |  |
| `coderd/workspaceresourceauth_test.go` | 530 | 530 | SOURCE | TEST |  |
| `coderd/workspaces.go` | 3313 | 3313 | SOURCE | SOURCE |  |
| `coderd/workspaces_internal_test.go` | 35 | 35 | SOURCE | TEST |  |
| `coderd/workspaces_scoped_test.go` | 174 | 174 | SOURCE | TEST |  |
| `coderd/workspaces_test.go` | 7205 | 7205 | SOURCE | TEST |  |
| `coderd/workspacesecrets.go` | 170 | 170 | SOURCE | SOURCE |  |
| `coderd/workspacesecrets/workspacesecrets.go` | 104 | 104 | SOURCE | SOURCE |  |
| `coderd/workspacesecrets/workspacesecrets_test.go` | 70 | 70 | SOURCE | TEST |  |
| `coderd/workspacestats/activitybump.go` | 81 | 81 | SOURCE | SOURCE |  |
| `coderd/workspacestats/activitybump_test.go` | 315 | 315 | SOURCE | TEST |  |
| `coderd/workspacestats/batcher.go` | 337 | 337 | SOURCE | SOURCE |  |
| `coderd/workspacestats/batcher_internal_test.go` | 296 | 296 | SOURCE | TEST |  |
| `coderd/workspacestats/batcher_metrics.go` | 27 | 27 | SOURCE | SOURCE |  |
| `coderd/workspacestats/reporter.go` | 236 | 236 | SOURCE | SOURCE |  |
| `coderd/workspacestats/sessioncounts.go` | 54 | 54 | SOURCE | SOURCE |  |
| `coderd/workspacestats/sessioncounts_internal_test.go` | 89 | 89 | SOURCE | TEST |  |
| `coderd/workspacestats/tracker.go` | 224 | 224 | SOURCE | SOURCE |  |
| `coderd/workspacestats/tracker_test.go` | 215 | 215 | SOURCE | TEST |  |
| `coderd/workspacestats/workspacestatstest/batcher.go` | 39 | 39 | SOURCE | SOURCE |  |
| `coderd/workspaceupdates.go` | 311 | 311 | SOURCE | SOURCE |  |
| `coderd/workspaceupdates_test.go` | 371 | 371 | SOURCE | TEST |  |
| `coderd/wsbuilder/builderror_test.go` | 64 | 64 | SOURCE | TEST |  |
| `coderd/wsbuilder/metrics.go` | 42 | 42 | SOURCE | SOURCE |  |
| `coderd/wsbuilder/wsbuilder.go` | 1565 | 1565 | SOURCE | SOURCE |  |
| `coderd/wsbuilder/wsbuilder_test.go` | 1602 | 1602 | SOURCE | TEST |  |
| `coderd/wsbuildorchestrator/doc.go` | 4 | 4 | SOURCE | SOURCE |  |
| `coderd/wsbuildorchestrator/wsbuildorchestrator.go` | 567 | 567 | SOURCE | SOURCE |  |
| `coderd/wsbuildorchestrator/wsbuildorchestrator_internal_test.go` | 427 | 427 | SOURCE | TEST |  |
| `coderd/wspubsub/wspubsub.go` | 141 | 141 | SOURCE | SOURCE |  |
| `coderd/wsrelateddata_internal_test.go` | 334 | 334 | SOURCE | TEST |  |
