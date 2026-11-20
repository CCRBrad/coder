# Deep Read Notes: `coderd-database` (Shard 3 of 23)

- **Repository**: `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- **Module**: `coderd-database`
- **Shard**: 3 of 23 (`manifest-coderd-database__part03of23.txt`)
- **Coverage**: 15 / 15 files read in full (14,058 / 14,058 lines)

## Shard Summary

This shard spans six subpackages under `coderd/database/`:
1. **`dbauthz`** (`doc.go`, `workspace_rbac_context.go`, `setup_test.go`, `dbauthz_test.go`, `groupsauth_test.go`, `mcptokensauth_test.go`): Architectural rules, workspace RBAC context caching for agent RPC fast paths, and the comprehensive RBAC method-accounting test suite covering the full `database.Store` surface plus real-authorizer integration tests for groups, MCP server user tokens, and least-privilege system subjects.
2. **`dbfake`** (`builder.go`, `dbfake.go`): High-level test fixture builders for organizations, templates/versions/presets, workspace builds, provisioner job resources, and job completion, including pubsub event emission and soft-deleted subagent test antagonists.
3. **`dbgen`** (`dbgen.go`, `dbgen_test.go`): Low-level row generators for `database.Store` entities with sensible defaults, owner-context elevation (`genCtx`), system-role reconciliation, and self-contained crypto key/CA generation.
4. **`dbmetrics`** (`dbmetrics.go`, `dbmetrics_test.go`): Prometheus transaction metrics wrapper (`coderd_db_tx_duration_seconds`, `coderd_db_tx_executions_count`) and serialization-retry logging for `InTx`.
5. **`dbmock`** (`doc.go`): `go:generate mockgen` directive for generating the `database.Store` gomock.
6. **`dbpurge`** (`dbpurge.go`, `dbpurge_internal_test.go`): Periodic background purger and `chat_messages.search_tsv` backfill/reindexer executing under a Postgres advisory lock (`LockIDDBPurge`).

No raw secrets were detected in this shard (only synthetic test placeholder strings and dynamically generated test keys/certs).

## Key Findings

### Authorization & Security (`dbauthz`)

1. **Unchecked / empty-assertion `Store` methods in `MethodTestSuite`** [E: coderd/database/dbauthz/dbauthz_test.go:5585-5601 · MethodTestSuite.TestSystemFunctions]:
   - `InsertProvisionerJob` (`L5585-5595`) and `InsertProvisionerJobLogs` (`L5596-5601`) pass empty `Asserts()` with commented-out RBAC expectations (`/* rbac.ResourceProvisionerJobs, policy.ActionCreate */` and `ActionUpdate`).
   - `InsertWorkspaceAgentLogs` (`L5681-5685`), `InsertWorkspaceAgentLogSources` (`L5686-5690`), `GetProvisionerJobsByIDs` (`L5853-5857`), `GetProvisionerJobsByIDsWithQueuePosition` (`L5858-5862`), `GetWorkspacesEligibleForLifecycleAction` (`L5818-5822`), `DisableForeignKeysAndTriggers` (`L5925-5928`), and multiple deployment/chat/agent-stat getters (`L976-983`, `L1044-1047`, `L1202-1217`, `L1499-1517`, `L1566-1569`, `L2719-2734`, `L5696-5728`, `L5747-5760`, `L5782-5801`, `L6094-6098`, `L6256-6259`) assert zero RBAC checks.
2. **`NoActorErrorTest` blind spot for SQL-filtered methods** [E: coderd/database/dbauthz/setup_test.go:246-256 · MethodTestSuite.SubtestWithDB]:
   - `NoActorErrorTest` only executes when `len(testCase.assertions) > 0` or `methodName` is in a hardcoded 3-entry list (`GetAuthorizedWorkspaces`, `GetAuthorizedTemplates`, `GetDefaultChatModelConfig`).
   - Newer SQL-filtered methods (`GetChats`, `GetAuthorizedChats`, `GetAuthorizedChatsByChatFileID`, `GetChatModelConfigs`, `GetAuthorizedChatModelConfigs`, `GetMCPServerConfigsByOrganization`, `GetAuthorizedMCPServerConfigs`, `GetUsers`, `GetAuthorizedUsers`, `GetWorkspaces`, `GetWorkspacesAndAgentsByOwnerID`, `ListAIBridge*`, `CountAIBridge*`, `ListOrganizationSkillMetadataByOrganizationID`, `GetAuthorizedOrganizationSkillMetadata`) pass empty `Asserts()` and are omitted from the allowlist, so missing-actor enforcement is not tested for them in `MethodTestSuite`.
3. **Inconsistent action/resource mappings across `dbauthz` methods**:
   - `UpdateTemplateACLByID` asserts `policy.ActionCreate` [E: coderd/database/dbauthz/dbauthz_test.go:3183-3189 · MethodTestSuite.TestTemplate], whereas ACL updates on workspaces, chats, chat projects, chat model configs, MCP server configs, and org skills assert `policy.ActionShare` [E: coderd/database/dbauthz/dbauthz_test.go:1685-1697,1876-1882,1929-1949,2230-2236,4064-4076,7139-7152 · MethodTestSuite].
   - `UpdateInactiveUsersToDormant` asserts `rbac.ResourceSystem, policy.ActionCreate` rather than `ActionUpdate` [E: coderd/database/dbauthz/dbauthz_test.go:5833-5837 · MethodTestSuite.TestSystemFunctions].
   - Read-only getters `GetChatPlanModeInstructions` and `GetChatSiteConfigValue` require `rbac.ResourceDeploymentConfig, policy.ActionUpdate` (write permission for reads) [E: coderd/database/dbauthz/dbauthz_test.go:1562-1565,1602-1606 · MethodTestSuite.TestChats].
   - `UpdatePresetPrebuildStatus` carries an explicit `TODO` warning that it checks `rbac.ResourceTemplate.WithID(tpl.ID).InOrg(org.ID)` without loading the template ACL list [E: coderd/database/dbauthz/dbauthz_test.go:6300-6311 · MethodTestSuite.TestPrebuilds].
   - `Template/GetWorkspaceResourcesByJobID` asserts duplicate `policy.ActionRead` twice on the same `v.RBACObject(tpl)` [E: coderd/database/dbauthz/dbauthz_test.go:4375-4384 · MethodTestSuite.TestWorkspace].
4. **Least-privilege actor boundaries and fast-path guards**:
   - `WithWorkspaceRBAC` caches a workspace RBAC object on context for agent RPC handlers (`GetLatestWorkspaceBuildByWorkspaceID`, `GetWorkspaceAgentByID`), explicitly rejecting non-workspace types, empty/nil Owner/OrgID, or populated `ACLGroupList`/`ACLUserList` so runtime ACL mutations are never cached [E: coderd/database/dbauthz/workspace_rbac_context.go:12-35 · WithWorkspaceRBAC] [E: coderd/database/dbauthz/dbauthz_test.go:8050-8200 · TestGetLatestWorkspaceBuildByWorkspaceID_FastPath].
   - `authorizeProvisionerJob` short-circuits for `AsSystemRestricted` to avoid a 2-query cascade (`GetWorkspaceBuildByJobID` -> `GetWorkspaceByID`) that saturated the pgx pool under agent instance-identity auth in `v2.33.0-rc.3` [E: coderd/database/dbauthz/dbauthz_test.go:8202-8308 · TestAuthorizeProvisionerJob_SystemFastPath].
   - `TestGetTotalChatMessageRuntimeMsInRange_HumanRolesDenied` pins the invariant that no built-in site or org role (including Owner) holds site-scoped `usage_event:create`, preventing cross-org runtime metric disclosure [E: coderd/database/dbauthz/dbauthz_test.go:7345-7378 · TestGetTotalChatMessageRuntimeMsInRange_HumanRolesDenied].
   - `TestAsWorkspaceSecretManager` pins that `AsSystemRestricted` is denied `ActionReadSecret`, `ActionCreate`, and `ActionUpdate` on `ResourceWorkspaceSecret`; only `AsWorkspaceSecretManager` holds secret-value access [E: coderd/database/dbauthz/dbauthz_test.go:8452-8477 · TestAsWorkspaceSecretManager].
   - `TestMCPServerUserTokensAuth` verifies strict owner-personal gating and split `chatd` duties: `AsChatd` can read tokens (cannot mutate) while `AsChatdTokenOwner(ctx, userID)` can only mutate its own user's tokens (cannot read) [E: coderd/database/dbauthz/mcptokensauth_test.go:90-139 · TestMCPServerUserTokensAuth].
   - Global mutable flag `rbac.SetChatACLDisabled` forces non-parallel test execution for chat/project ACL guard tests [E: coderd/database/dbauthz/dbauthz_test.go:262-356 · TestUpdateChatACLByIDGuards].

### Background Purge & Backfill (`dbpurge`)

5. **Context privilege switch inside `purgeTick`** [E: coderd/database/dbpurge/dbpurge.go:85,255-264 · instance.purgeTick]:
   - `dbpurge.New` binds the worker context to `dbauthz.AsDBPurge(ctx)` (`L85`), but `DeleteOldAIBridgeRecords` overrides it inline with `dbauthz.AsAIBridged(ctx)` (`L260`), expanding permissions beyond the `dbpurge` subject inside the shared purge transaction.
6. **Single-transaction coupling & rolling-upgrade reindex latch** [E: coderd/database/dbpurge/dbpurge.go:190-438 · instance.purgeTick]:
   - All ~14 purge statements plus up to 50k rows of `BackfillChatMessagesSearchTsv` and 50k rows of `ReindexStaleChatMessagesSearchTsv` run inside one `InTx` transaction holding `database.LockIDDBPurge` (`tx_id="db_purge"`). Any single failure rolls back all purges and backfills for that tick.
   - `i.chatSearchStaleDrained` (`L368, L428-430`) permanently disables `ReindexStaleChatMessagesSearchTsv` for the process lifetime after a partial batch. During a rolling upgrade, stale `'simple'` rows inserted by an older replica after a newer replica latches `chatSearchStaleDrained = true` will not be reindexed by that replica until restart.
7. **Incomplete authorization coverage in `TestDBPurgeAuthorization`** [E: coderd/database/dbpurge/dbpurge_internal_test.go:19-45 · TestDBPurgeAuthorization]:
   - The test passes an empty `&codersdk.DeploymentValues{}` (`L34`), leaving all `Retention.*` and `AI.BridgeConfig.Retention` durations at `0`. Consequently, `DeleteOldWorkspaceAgentLogs`, `DeleteExpiredAPIKeys`, `DeleteOldAIBridgeRecords`, `DeleteOldConnectionLogs`, `DeleteOldAuditLogs`, `DeleteOldBoundaryLogs`, and `DeleteOldBoundarySessions` are all skipped and their `AsDBPurge` permissions are not exercised by this test.

### Metrics & Observability (`dbmetrics`)

8. **In-place mutation of caller `TxOptions` & missing context on retry logs** [E: coderd/database/dbmetrics/dbmetrics.go:72-122 · metricsStore.InTx]:
   - When `options != nil` and `options.TxIdentifier == ""`, `InTx` mutates `options.TxIdentifier = "unlabeled"` in place (`L77-80`), creating a race hazard if callers share a `*database.TxOptions` pointer across goroutines.
   - Retried transactions log using `context.Background()` (`L108-109`) because `database.Store.InTx` lacks a `context.Context` parameter, dropping trace/request correlation on serialization retries.
   - `tx_executions_count` uses `retries` (`ExecutionCount() - 1`) as a Prometheus label (`L42, L95`), expanding time-series cardinality with retry count.

### Test Generators & Fixtures (`dbgen`, `dbfake`)

9. **Copy-paste / field-mapping bugs in `dbgen.go`**:
   - `dbgen.CustomRole` populates both `OrgPermissions` and `UserPermissions` from `seed.SitePermissions` instead of `seed.OrgPermissions` / `seed.UserPermissions`, and ignores `seed.DisplayName` [E: coderd/database/dbgen/dbgen.go:1945-1958 · CustomRole].
   - `dbgen.WorkspaceAgent` populates `InstanceMetadata` from `orig.ResourceMetadata` instead of `orig.InstanceMetadata` [E: coderd/database/dbgen/dbgen.go:761-764 · WorkspaceAgent].
   - `dbgen.WorkspaceProxy` sets `DerpOnly` from `orig.DerpEnabled` instead of `orig.DerpOnly` [E: coderd/database/dbgen/dbgen.go:1600-1601 · WorkspaceProxy].
   - `dbgen.OAuth2ProviderAppCode` and `dbgen.OAuth2ProviderAppToken` set `ExpiresAt` from `seed.CreatedAt` instead of `seed.ExpiresAt` [E: coderd/database/dbgen/dbgen.go:1878,1899 · OAuth2ProviderAppCode].
   - `dbgen.Organization` sets `DisplayName` from `orig.Name` instead of `orig.DisplayName` [E: coderd/database/dbgen/dbgen.go:1158 · Organization].
   - `dbgen.WorkspaceAgentLog` sets `OutputLength` from `len(orig.Output)` (0 when defaulted) rather than the defaulted `"Test agent log"` payload [E: coderd/database/dbgen/dbgen.go:993-995 · WorkspaceAgentLog].
   - `dbgen.AIBridgeInterception` overwrites `err` from `InsertAIBridgeInterception` when `endedAt != nil` before asserting `require.NoError` [E: coderd/database/dbgen/dbgen.go:2131-2162 · AIBridgeInterception].
10. **Deliberate subagent test-antagonist injection & minor `dbfake` log bugs**:
    - Both `dbgen.WorkspaceAgent` [E: coderd/database/dbgen/dbgen.go:800-831 · WorkspaceAgent] and `dbfake.WorkspaceBuildBuilder.doInTX` [E: coderd/database/dbfake/dbfake.go:468-484 · WorkspaceBuildBuilder.doInTX] automatically create and soft-delete a subagent ("TEST ANTAGONIST") for every top-level agent to expose SQL queries that omit deleted-subagent filtering.
    - `dbfake.WorkspaceBuildBuilder.doInTX` logs `Workspace.ID` under duplicate key `"owner_id"` [E: coderd/database/dbfake/dbfake.go:457-459 · WorkspaceBuildBuilder.doInTX], and `TemplateVersionBuilder.Do` logs `Template.CreatedBy` under key `"template_id"` [E: coderd/database/dbfake/dbfake.go:627-630 · TemplateVersionBuilder.Do].

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
| --- | ---: | ---: | --- | --- | --- |
| `coderd/database/dbauthz/dbauthz_test.go` | 8522 | 8522 | TEST | FULL | Full RBAC method-suite tests across `database.Store` domains (API keys, audit/boundary/connection logs, chats, MCP, files, groups, provisioner jobs/keys/daemons, licenses, orgs, templates, users, workspaces, tailnet, dbcrypt/cryptokeys, notifications, prebuilds, OAuth2 provider, secrets, skills, usage events, AI bridge) plus standalone fast-path, single-use delete, recursion, chat ACL guard, and system-actor least-privilege tests. |
| `coderd/database/dbauthz/doc.go` | 17 | 17 | SOURCE | FULL | Package documentation specifying 1:1 `database.Store` mapping, single-query/no-business-logic conventions, and the `Accounting` unit test requirement for new store methods. |
| `coderd/database/dbauthz/groupsauth_test.go` | 166 | 166 | TEST | FULL | Real-Postgres and real-RBAC-authorizer test verifying `GetGroupByID` and `GetGroupMembersByGroupID` visibility across Owner, UserAdmin, OrgAdmin, OrgUserAdmin, GroupMember (sees self only), and DifferentOrgAdmin. |
| `coderd/database/dbauthz/mcptokensauth_test.go` | 182 | 182 | TEST | FULL | Real-Postgres and real-RBAC-authorizer test verifying owner-personal gating on `mcp_server_user_tokens` (Get/Upsert/Delete) and split permissions between `AsChatd` (read-only) and `AsChatdTokenOwner` (owner-scoped write-only). |
| `coderd/database/dbauthz/setup_test.go` | 600 | 600 | TEST | FULL | `MethodTestSuite` harness using reflection to enforce method accounting over `dbauthz.New`, `Mocked`/`Subtest` helpers, `NotAuthorized`/`Canceled`/`AsRemoveActor`/`Success` runners, `expects` DSL, and `emptyPreparedAuthorized`. |
| `coderd/database/dbauthz/workspace_rbac_context.go` | 41 | 41 | SOURCE | FULL | Context helpers `WithWorkspaceRBAC` and `WorkspaceRBACFromContext` caching validated, ACL-free workspace RBAC objects for agent RPC fast-path authorization. |
| `coderd/database/dbfake/builder.go` | 140 | 140 | SOURCE | FULL | Fluent `OrganizationBuilder` fixture creating an organization, its `AllUsersGroup` (with optional quota allowance), members, custom groups with memberships, and optional soft-delete state. |
| `coderd/database/dbfake/dbfake.go` | 806 | 806 | SOURCE | FULL | Fluent test fixture builders `WorkspaceBuildBuilder`, `ProvisionerJobResourcesBuilder`, `TemplateVersionBuilder`, and `JobCompleteBuilder` wiring templates, builds, provisioner jobs, resources, pubsub notifications, and deleted subagent antagonists. |
| `coderd/database/dbgen/dbgen.go` | 2365 | 2365 | SOURCE | FULL | Seed-based test entity generators for ~45 database models running under owner `genCtx`, including system-role reconciliation, deleted subagent antagonists, and self-contained crypto key/CA secret generation; contains multiple copy-paste seed-mapping bugs. |
| `coderd/database/dbgen/dbgen_test.go` | 453 | 453 | TEST | FULL | Round-trip verification tests for 24 `dbgen` generators against Postgres (`dbtestutil.NewDB`), covering defaults and overrides for core entities, service account users, chat models/messages, and MCP server configs. |
| `coderd/database/dbmetrics/dbmetrics.go` | 122 | 122 | SOURCE | FULL | `NewDBMetrics` wrapper recording `coderd_db_tx_duration_seconds` and `coderd_db_tx_executions_count` Prometheus metrics and warning/error logs on `InTx` serialization retries, with double-wrap protection via `Wrappers()`. |
| `coderd/database/dbmetrics/dbmetrics_test.go` | 110 | 110 | TEST | FULL | Unit tests verifying `InTx` metric registration and sample counts for `NewQueryMetrics` and `NewDBMetrics`, plus retry counter and human-log assertions on simulated serialization retries. |
| `coderd/database/dbmock/doc.go` | 4 | 4 | SOURCE | FULL | Package doc and `//go:generate go tool mockgen` directive generating `dbmock.go` for `database.Store`. |
| `coderd/database/dbpurge/dbpurge.go` | 485 | 485 | SOURCE | FULL | Periodic 10-minute background purger (`AsDBPurge`) running retention-based batched deletions and `chat_messages.search_tsv` backfill/reindexing under `LockIDDBPurge` with Prometheus duration/count/backfill metrics. |
| `coderd/database/dbpurge/dbpurge_internal_test.go` | 45 | 45 | TEST | FULL | Internal test invoking `instance.purgeTick` under `AsDBPurge` with real RBAC authorizer and empty `DeploymentValues` (leaving retention-gated deletes unexercised). |
