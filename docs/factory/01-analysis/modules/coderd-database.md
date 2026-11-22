# Module Dossier: `coderd-database`

Pack version: 1 | Generated: 2026-11-20T14:15:14-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

Compiled from 23 verified line-by-line shards covering 1569 FULL files (123,361 lines).


## Part 1 of 23 (15 FULL files, 5910 lines)

- **Repository**: `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- **Manifest**: `docs/factory/_working/notes/manifest-coderd-database__part01of23.txt`
- **Coverage**: 15 / 15 FULL files, 5,910 / 5,910 lines read

## Shard Summary

This shard covers the foundational `coderd/database` store and transaction engine (`db.go`, `connector.go`, `constants.go`), the AWS IAM RDS `database/sql` driver wrapper (`awsiamrds/`), chat file and model-config helper routines (`chatfiles.go`, `chatmodelconfigs.go`), the primary database-to-SDK conversion layer (`db2sdk/db2sdk.go` and its internal/external unit test suites), and the template access control interface plus custom-role authorization tests (`dbauthz/accesscontrol.go`, `dbauthz/customroles_test.go`).

Key architectural invariants established in this shard:
1. `database.Store` unifies generated `sqlcQuerier` methods, hand-written `customQuerier` methods, wrapper-chain introspection (`Wrappers()`), `Ping`, `PGLocks`, and `InTx` transaction management with configurable serializable retry semantics `[E: coderd/database/db.go:22-39 · Store]`, `[E: coderd/database/db.go:160-208 · sqlQuerier.InTx]`.
2. `db2sdk` serves as the central API boundary translating database rows into `codersdk` DTOs while enforcing secret redaction/masking for AI providers, Bedrock credentials, MCP server headers, AI Bridge credential hints, and user secrets `[E: coderd/database/db2sdk/db2sdk.go:51-118 · AIProvider]`, `[E: coderd/database/db2sdk/db2sdk.go:1693-1705 · sanitizeCredentialHint]`, `[E: coderd/database/db2sdk/db2sdk.go:2179-2196 · InlineMCPServer]`, `[E: coderd/database/db2sdk/db2sdk.go:2445-2471 · UserSecretFromFull]`.
3. `dbauthz` enforces privilege-escalation boundaries on custom role creation/updates (no negative/wildcard/member permissions for non-system roles, no granting permissions the actor lacks, `ResourceSystem` create/update required for system roles) `[E: coderd/database/dbauthz/customroles_test.go:23-266 · TestInsertCustomRoles]`, `[E: coderd/database/dbauthz/customroles_test.go:276-491 · TestSystemRoles]`.

## Key Findings (Security, Bugs, Architecture, Testing)

### Security Findings

1. **[HIGH / SEC] Signed AWS IAM RDS auth token leaked in error string**: `awsIamRdsDriver.Open` builds an authenticated database URL whose password is the signed AWS RDS IAM auth token, and on `d.parent.Open(nURL)` failure wraps the raw `nURL` directly into the returned error message (`xerrors.Errorf("opening connection with %s: %w", nURL, err)`). Any caller logging that connection error exposes the short-lived signed IAM token `[E: coderd/database/awsiamrds/awsiamrds.go:58-72 · awsIamRdsDriver.Open]`, `[E: coderd/database/awsiamrds/awsiamrds.go:84-100 · getAuthenticatedURL]`.
2. **[INFO / SEC] Raw crypto key secret exported by `db2sdk.CryptoKey`**: `db2sdk.CryptoKey` copies `key.Secret.String` verbatim into `codersdk.CryptoKey.Secret`, so any route returning this DTO must remain strictly gated by privileged RBAC `[E: coderd/database/db2sdk/db2sdk.go:961-969 · CryptoKey]`.
3. **[GOOD / SEC] Defense-in-depth redaction at DB-to-SDK boundary**:
   - `AIProvider` masks API keys via `aibridgeutils.MaskSecret` and deep-copies `Settings.Bedrock` to clear `AccessKey` and `AccessKeySecret` `[E: coderd/database/db2sdk/db2sdk.go:94-118 · maskAIProviderKeys]`.
   - `sanitizeCredentialHint` replaces hints exceeding 15 bytes or lacking the `"..."` masking delimiter with `"..."` to prevent leaking raw credentials `[E: coderd/database/db2sdk/db2sdk.go:1693-1705 · sanitizeCredentialHint]`.
   - `InlineMCPServer` unmarshals `row.Headers` only to compute boolean `HasCustomHeaders`, never returning raw header values `[E: coderd/database/db2sdk/db2sdk.go:2179-2196 · InlineMCPServer]`.
   - `chatMessageParts` strips internal-only fields (`StripInternal()`) and drops `ChatMessagePartTypeHookContext` parts so model-only hook context never reaches API clients `[E: coderd/database/db2sdk/db2sdk.go:1821-1837 · chatMessageParts]`.
   - `UserSecret` and `UserSecretFromFull` omit encrypted secret values and encryption key IDs `[E: coderd/database/db2sdk/db2sdk.go:2445-2471 · UserSecretFromFull]`.
4. **[LOW / SEC] Fail-safe vs silent no-op in AGPL template access control**: `AGPLTemplateAccessControlStore.GetTemplateAccessControl` preserves `t.Deprecated` on license expiry so deprecated templates stay blocked, while `SetTemplateAccessControl` only acts when `opts.Deprecated == ""` and silently returns `nil` without updating when non-empty `Deprecated` or `RequireActiveVersion` is requested (and performs a non-transactional read-then-update) `[E: coderd/database/dbauthz/accesscontrol.go:35-69 · AGPLTemplateAccessControlStore.SetTemplateAccessControl]`.

### Bugs and Reliability Issues

1. **[BUG] `db2sdk.MatchedProvisioners` never updates its max-timestamp tracking variable**: `mostRecentlySeen` is declared at line 973 and compared against `provisioner.LastSeenAt.Time` at line 983, but the loop body writes `matched.MostRecentlySeen.Time` instead of updating `mostRecentlySeen.Time`. Because `mostRecentlySeen.Time` remains the zero `time.Time`, every valid provisioner satisfies `.After(zero)` and `matched.MostRecentlySeen` returns the *last* valid provisioner's timestamp rather than the actual maximum `[E: coderd/database/db2sdk/db2sdk.go:971-989 · MatchedProvisioners]`.
2. **[BUG / PANIC] Nil `sdb` inside `sqlQuerier.runTx` transaction handle**: `runTx` constructs the inner store as `&sqlQuerier{db: transaction}` without carrying `sdb: q.sdb` or `serialRetryCount`. Calling `tx.Ping(ctx)` inside an `InTx` callback will nil-pointer dereference `q.sdb.PingContext(ctx)` `[E: coderd/database/db.go:147-151 · sqlQuerier.Ping]`, `[E: coderd/database/db.go:236-239 · sqlQuerier.runTx]`.
3. **[BUG / PANIC] Potential nil-pointer dereference and ignored context in `awsiamrds`**: `getAuthenticatedURL` calls `nURL.User.Username()` without checking `nURL.User != nil`, panicking on URLs without userinfo, and calls `auth.BuildAuthToken(context.Background(), ...)` instead of propagating `ctx` from `connector.Connect(ctx)`. Additionally, `Register` opens a temporary `*sql.DB` via `sql.Open(parentName, "")` without closing it `[E: coderd/database/awsiamrds/awsiamrds.go:30-47 · Register]`, `[E: coderd/database/awsiamrds/awsiamrds.go:84-100 · getAuthenticatedURL]`, `[E: coderd/database/awsiamrds/awsiamrds.go:110-126 · connector.Connect]`.
4. **[BUG / PANIC] Unchecked slice indexing in `db2sdk.OAuth2ProviderApp`**: `CallbackURL: uris[0]` panics with index out of range if `dbApp.RegisteredRedirectURIs()` is empty `[E: coderd/database/db2sdk/db2sdk.go:480-486 · OAuth2ProviderApp]`.
5. **[RELIABILITY] Non-context-aware `InTx` and silent nested `TxOptions` discard**: `sqlQuerier.runTx` calls `q.sdb.BeginTxx(context.Background(), txOpts)`, so starting a transaction cannot honor caller cancellation/deadlines. Nested `InTx` calls reuse the outer `*sqlx.Tx` and ignore inner `txOpts` (isolation level, read-only flag, retry settings). If `WithSerialRetryCount(0)` is configured without `SerialMaxAttempts`, the retry loop executes 0 times and returns a non-nil error wrapping `<nil>` `[E: coderd/database/db.go:160-245 · sqlQuerier.InTx]`.
6. **[RELIABILITY] Caller slice mutation in `db2sdk` converters**: Both `TemplateInsightsParameters` and `Apps` call `slices.SortFunc` directly on the caller-supplied input slices, mutating caller data in place `[E: coderd/database/db2sdk/db2sdk.go:391-414 · TemplateInsightsParameters]`, `[E: coderd/database/db2sdk/db2sdk.go:689-696 · Apps]`.
7. **[RELIABILITY] Silent content parse failures and GitHub.com fallback TODO**: `ChatMessage` and `ChatQueuedMessage` swallow errors from `chatMessageParts` and return empty `Content` `[E: coderd/database/db2sdk/db2sdk.go:1739-1744 · ChatMessage]`, `[E: coderd/database/db2sdk/db2sdk.go:1781-1795 · ChatQueuedMessage]`. `ChatDiffStatus` constructs a default `github.com` `gitprovider` when `status.Url` is empty, which produces incorrect branch URLs for GitHub Enterprise (tracked by inline TODO) `[E: coderd/database/db2sdk/db2sdk.go:2360-2378 · ChatDiffStatus]`.

### Concurrency and Data Integrity Patterns

- **Chat file locking and recheck**: `LinkChatFiles` locks the parent chat row (`LockChatByID`) inside `InTx` before linking files (`LinkChatFilesAfterLock`). `DeleteOldChatFiles` selects candidate IDs (`GetOldUnlinkedChatFileIDs`) and re-applies `BeforeTime` + unlinked predicates in `DeleteUnlinkedChatFilesByIDs` within the same transaction to guard against races during row-lock waits `[E: coderd/database/chatfiles.go:14-59 · LinkChatFiles]`.
- **OAuth2 client type constant pinning**: `constants.go` explicitly derives `OAuth2ProviderAppClientTypeConfidential` and `OAuth2ProviderAppClientTypePublic` from `codersdk` constants to prevent write/read drift, noting that tests must still pin distinct wire values `[E: coderd/database/constants.go:14-32 · OAuth2ProviderAppClientTypeConfidential]`.
- **Reflection completeness guard**: `TestChat_AllFieldsPopulated` uses reflection to fail whenever a new `codersdk.Chat` field is added without being populated in `db2sdk.ChatWithDiffStatuses` `[E: coderd/database/db2sdk/db2sdk_test.go:864-962 · TestChat_AllFieldsPopulated]`.

---

## Part 2 of 23 (1 FULL files, 10098 lines)

- **Repository:** `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- **Shard:** `coderd-database` part 02 of 23 (`manifest-coderd-database__part02of23.txt`)
- **Files Covered:** 1 FULL source file (`coderd/database/dbauthz/dbauthz.go`, 10,098 lines read of 10,098)

## Shard Summary

`coderd/database/dbauthz/dbauthz.go` implements `querier`, the RBAC-enforcing decorator over `database.Store` [E: coderd/database/dbauthz/dbauthz.go:30-32 · querier] [E: coderd/database/dbauthz/dbauthz.go:113-136 · New]. Every database operation entering the wrapped store is expected to carry an `rbac.Subject` in `context.Context` extracted by `ActorFromContext` [E: coderd/database/dbauthz/dbauthz.go:234-240 · ActorFromContext]. `New` prevents double wrapping by checking `db.Wrappers()` for `"dbauthz.querier"`, and `InTx` re-wraps transactional stores so transaction-scoped queries retain authorization [E: coderd/database/dbauthz/dbauthz.go:120-136 · New] [E: coderd/database/dbauthz/dbauthz.go:1370-1376 · querier.InTx].

The file defines four core mechanisms:
1. **Error contract and logging:** `ErrNoActor` and `NotAuthorizedError` (implementing `httpapiconstraints.IsUnauthorizedError` without unwrapping to `sql.ErrNoRows`), plus `logNotAuthorizedError` for OPA/Rego cancellation translation [E: coderd/database/dbauthz/dbauthz.go:35-104 · NotAuthorizedError].
2. **27 internal system actors and `As*` helpers:** 23 static service subjects and 4 per-user/org factory closures (`subjectSubAgentAPI`, `subjectAPIKeyRevoker`, `subjectChatdKeyMinter`, `subjectChatdTokenOwner`), plus `As` and `AsRemoveActor` [E: coderd/database/dbauthz/dbauthz.go:242-1111 · As].
3. **Generic RBAC enforcement primitives:** pre-insert checks (`insert`, `insertWithAction`), post-fetch read checks (`fetch`, `fetchWithAction`), fetch-then-mutate checks (`fetchAndQuery`, `fetchAndExec`, `update`, `updateWithReturn`, `deleteQ`), in-memory post-filtering (`fetchWithPostFilter`), and SQL-level Rego partial-evaluation filters (`prepareSQLFilter`) [E: coderd/database/dbauthz/dbauthz.go:1120-1359 · prepareSQLFilter].
4. **Domain-specific privilege escalation and resource guards:** role assignment checks (`canAssignRoles`), custom-role anti-escalation checks (`customRoleCheck`, `customRoleEscalationCheck`), prebuild workspace authorization fallback (`authorizePrebuiltWorkspace`), template active-version enforcement via `AccessControlStore` (`InsertWorkspaceBuild`), chat/project/AI-bridge parent-child authorization, and agent workspace-RBAC context caching (`authorizeWorkspaceByAgentID`) [E: coderd/database/dbauthz/dbauthz.go:161-230 · authorizeWorkspaceByAgentID] [E: coderd/database/dbauthz/dbauthz.go:1431-1538 · querier.canAssignRoles] [E: coderd/database/dbauthz/dbauthz.go:1615-1746 · querier.customRoleCheck] [E: coderd/database/dbauthz/dbauthz.go:7079-7117 · querier.InsertWorkspaceBuild].

## Architectural & Authorization Findings

### 1. Security & Authorization Bypasses

- **Direct pass-through on 7 `*Authorized*` store methods bypasses actor enforcement (HIGH):** While 11 `*Authorized*` methods on `querier` (e.g., `GetAuthorizedTemplates`, `GetAuthorizedWorkspaces`, `GetAuthorizedUsers`, `GetAuthorizedChats`, `ListAuthorizedAIBridgeModels`) discard the caller-supplied `rbac.PreparedAuthorized` and delegate to context-authorized wrappers [E: coderd/database/dbauthz/dbauthz.go:9974-10048 · querier.GetAuthorizedTemplates] [E: coderd/database/dbauthz/dbauthz.go:10080-10082 · querier.GetAuthorizedChats], 7 methods pass caller-supplied `prepared` directly through to `q.db` without calling `ActorFromContext` or re-preparing from context: `ListAuthorizedAIBridgeSessions`, `CountAuthorizedAIBridgeSessions`, `ListAuthorizedAIBridgeSessionThreads`, `GetAuthorizedChatsByChatFileID`, `GetAuthorizedChatModelConfigs`, `GetAuthorizedMCPServerConfigs`, and `GetAuthorizedOrganizationSkillMetadata` [E: coderd/database/dbauthz/dbauthz.go:10050-10060 · querier.ListAuthorizedAIBridgeSessions] [E: coderd/database/dbauthz/dbauthz.go:10084-10098 · querier.GetAuthorizedChatsByChatFileID]. Any caller with access to a `dbauthz`-wrapped `database.Store` can supply a permissive `PreparedAuthorized` and bypass actor RBAC.
- **Unprotected mutating and read queries (HIGH):** Several `database.Store` methods execute directly against `q.db` with zero actor or RBAC checks:
  - Writes: `InsertProvisionerJob` and `InsertProvisionerJobLogs` (tracked under issue #16160) [E: coderd/database/dbauthz/dbauthz.go:6821-6831 · querier.InsertProvisionerJob]; `InsertWorkspaceAgentLogSources` and `InsertWorkspaceAgentLogs` [E: coderd/database/dbauthz/dbauthz.go:7023-7031 · querier.InsertWorkspaceAgentLogSources].
  - Reads: `GetProvisionerJobsByIDs` and `GetProvisionerJobsByIDsWithQueuePosition` (issue #16160) [E: coderd/database/dbauthz/dbauthz.go:4973-4983 · querier.GetProvisionerJobsByIDs]; `GetWorkspacesEligibleForLifecycleAction` [E: coderd/database/dbauthz/dbauthz.go:6340-6342 · querier.GetWorkspacesEligibleForLifecycleAction]; `GetDeploymentWorkspaceAgentStats`, `GetDeploymentWorkspaceAgentUsageStats`, `GetDeploymentWorkspaceStats` [E: coderd/database/dbauthz/dbauthz.go:4139-4149 · querier.GetDeploymentWorkspaceAgentStats]; `GetWorkspaceAgentStats`, `GetWorkspaceAgentStatsAndLabels`, `GetWorkspaceAgentUsageStats`, `GetWorkspaceAgentUsageStatsAndLabels` [E: coderd/database/dbauthz/dbauthz.go:5915-5929 · querier.GetWorkspaceAgentStats]; `PGLocks` [E: coderd/database/dbauthz/dbauthz.go:1365-1367 · querier.PGLocks]; plus public/config reads (`GetAnnouncementBanners`, `GetApplicationName`, `GetCodernautsEnabled`, `GetDefaultProxyConfig`, `GetDeploymentID`, `GetHealthSettings`, `GetLogoURL`, `GetNotificationsSettings`, `GetPrebuildsSettings`, `GetNotificationTemplatesByKind` for system/custom, `GetDatabaseNow`, `Ping`, `AcquireLock`, `TryAcquireLock`, `SetTransactionLockTimeout`) [E: coderd/database/dbauthz/dbauthz.go:3261-3269 · querier.GetAnnouncementBanners] [E: coderd/database/dbauthz/dbauthz.go:4557-4565 · querier.GetNotificationTemplatesByKind] [E: coderd/database/dbauthz/dbauthz.go:7704-7706 · querier.SetTransactionLockTimeout].
- **Over-permissioned `subjectCryptoKeyReader` / `AsKeyReader` (MEDIUM-HIGH):** `subjectCryptoKeyReader` is copy-pasted from `subjectCryptoKeyRotator`: its role identifier is `"keyrotator"`, its display name is `"Key Rotator"`, and it grants `policy.WildcardSymbol` (`*`, including create/update/delete) on `rbac.ResourceCryptoKey` instead of read-only `policy.ActionRead` [E: coderd/database/dbauthz/dbauthz.go:348-365 · subjectCryptoKeyReader] [E: coderd/database/dbauthz/dbauthz.go:950-953 · AsKeyReader].
- **Unbound workspace RBAC context cache fast path (MEDIUM):** Four methods check `WorkspaceRBACFromContext(ctx)` and authorize the cached `rbacObj` without verifying that the requested `agentID` or `workspaceID` belongs to the cached workspace object: `authorizeWorkspaceByAgentID`, `GetLatestWorkspaceBuildByWorkspaceID`, `GetWorkspaceAgentByID`, and `UpdateWorkspaceAgentMetadata` [E: coderd/database/dbauthz/dbauthz.go:161-175 · querier.authorizeWorkspaceByAgentID] [E: coderd/database/dbauthz/dbauthz.go:4449-4466 · querier.GetLatestWorkspaceBuildByWorkspaceID] [E: coderd/database/dbauthz/dbauthz.go:5820-5840 · querier.GetWorkspaceAgentByID] [E: coderd/database/dbauthz/dbauthz.go:9239-9267 · querier.UpdateWorkspaceAgentMetadata]. Security therefore depends strictly on callers never passing a mismatched agent or workspace ID on a cached agent-API context.
- **Secret-reading RBAC asymmetry (`ListUserSecretsWithValues` vs `ListActiveWorkspaceSecrets`) (MEDIUM):** Workspace secret values use a dedicated `policy.ActionReadSecret` restricted exclusively to `AsWorkspaceSecretManager` [E: coderd/database/dbauthz/dbauthz.go:908-924 · subjectWorkspaceSecretManager] [E: coderd/database/dbauthz/dbauthz.go:7358-7365 · querier.ListActiveWorkspaceSecrets]. In contrast, `ListUserSecretsWithValues` (documented as system-only for provisioner/agent manifest) checks `policy.ActionRead` on `rbac.ResourceUserSecret` [E: coderd/database/dbauthz/dbauthz.go:7443-7451 · querier.ListUserSecretsWithValues], which is satisfied by any site-wide read role (including `subjectSystemRestricted`'s `ResourceWildcard: ActionRead` [E: coderd/database/dbauthz/dbauthz.go:527-527 · subjectSystemRestricted]), while `subjectProvisionerd` does not even hold `ResourceUserSecret` [E: coderd/database/dbauthz/dbauthz.go:251-273 · subjectProvisionerd].
- **Overly broad internal daemon subjects (LOW-MEDIUM):** Inline comments explicitly acknowledge over-broad permissions in `subjectProvisionerd` (`ResourceUser` `ActionReadPersonal`/`ActionUpdatePersonal` and wildcard `ResourceApiKey` + `ResourceSystem`) [E: coderd/database/dbauthz/dbauthz.go:254-261 · subjectProvisionerd], `subjectAibridged` (`ResourceUser: ActionReadPersonal` with TODO to split `external_auth_links`) [E: coderd/database/dbauthz/dbauthz.go:716-719 · subjectAibridged], and `subjectSCIM` (`ResourceSystem: ActionRead` with comment "this should be fixed") [E: coderd/database/dbauthz/dbauthz.go:871-873 · subjectSCIM].
- **`DisableForeignKeysAndTriggers` relies solely on `flag.Lookup("test.v")` (LOW):** Instead of RBAC or build tags, `DisableForeignKeysAndTriggers` checks `flag.Lookup("test.v") == nil` [E: coderd/database/dbauthz/dbauthz.go:2905-2910 · querier.DisableForeignKeysAndTriggers]. If `testing` is ever imported transitively in a non-test binary, this guard silently opens without any actor check.

### 2. Concrete Bugs & Logic Defects

- **Boolean operator bug in `logNotAuthorizedError` (HIGH):** Line 83 writes `if xerrors.As(err, &e) || e.Code == topdown.CancelErr` [E: coderd/database/dbauthz/dbauthz.go:78-93 · logNotAuthorizedError]. Because `||` is used instead of `&&`, ANY `topdown.Error` wrapped inside an `rbac.UnauthorizedError` (not just `topdown.CancelErr`) is converted into `context.Canceled` and returned without `NotAuthorizedError` wrapping, while `e.Code == topdown.CancelErr` is dead when `xerrors.As` is false. Additionally, line 88 retains a stale comment claiming `NotAuthorizedError is == to sql.ErrNoRows`, contradicting lines 39-41 [E: coderd/database/dbauthz/dbauthz.go:39-41 · NotAuthorizedError] [E: coderd/database/dbauthz/dbauthz.go:88-89 · logNotAuthorizedError].
- **Missing `else` in `GetPreviousTemplateVersion` breaks orphaned template versions (MEDIUM):** When `!arg.TemplateID.Valid`, the method authorizes `rbac.ResourceTemplate.InOrg(arg.OrganizationID)` and then unconditionally falls through to `q.GetTemplateByID(ctx, arg.TemplateID.UUID)` (querying `uuid.Nil`), causing every call with an invalid `TemplateID` to fail with `sql.ErrNoRows` [E: coderd/database/dbauthz/dbauthz.go:4880-4892 · querier.GetPreviousTemplateVersion]. Compare the working `if / else if` pattern in `GetTemplateVersionByID` [E: coderd/database/dbauthz/dbauthz.go:5243-5258 · querier.GetTemplateVersionByID].
- **`GetWorkspaceAgentsByInstanceID` fails entire lookup on any unauthorized agent (MEDIUM):** On the non-system path, it loops through agents and only skips `errors.Is(err, sql.ErrNoRows)` [E: coderd/database/dbauthz/dbauthz.go:5931-5956 · querier.GetWorkspaceAgentsByInstanceID]. Because `NotAuthorizedError` does not unwrap to `sql.ErrNoRows`, a single agent belonging to an unauthorized workspace aborts the whole call instead of filtering it out (unlike `GetWorkspaceBuildAgentsByInstanceID`, which uses `fetchWithPostFilter` [E: coderd/database/dbauthz/dbauthz.go:6061-6067 · querier.GetWorkspaceBuildAgentsByInstanceID]).
- **Hardcoded role-name check and wrong error type in `UpdateProvisionerJobWithCancelByID` (MEDIUM):** When `!template.AllowUserCancelWorkspaceJobs`, it checks `slice.Contains(actor.Roles.Names(), rbac.RoleOwner())` and returns a plain `xerrors.Errorf("only owners can cancel workspace builds")` instead of `NotAuthorizedError` [E: coderd/database/dbauthz/dbauthz.go:8594-8603 · querier.UpdateProvisionerJobWithCancelByID], bypassing RBAC policies/org-admin/system actors and failing `IsNotAuthorizedError` checks.
- **Wrong action on `UpdateInactiveUsersToDormant` (LOW):** Authorizes `policy.ActionCreate` instead of `policy.ActionUpdate` on `rbac.ResourceSystem` [E: coderd/database/dbauthz/dbauthz.go:8303-8308 · querier.UpdateInactiveUsersToDormant].
- **Missing template ACL and `Valid` check in `UpdatePresetPrebuildStatus` and `UnarchiveTemplateVersion` (LOW):** `UpdatePresetPrebuildStatus` constructs a bare `rbac.ResourceTemplate.WithID(preset.TemplateID.UUID).InOrg(preset.OrganizationID)` without fetching template ACLs or checking `TemplateID.Valid` [E: coderd/database/dbauthz/dbauthz.go:8497-8514 · querier.UpdatePresetPrebuildStatus]. `UnarchiveTemplateVersion` and `GetPresetByID` also dereference `TemplateID.UUID` without checking `TemplateID.Valid` [E: coderd/database/dbauthz/dbauthz.go:4811-4824 · querier.GetPresetByID] [E: coderd/database/dbauthz/dbauthz.go:7790-7804 · querier.UnarchiveTemplateVersion].
- **Deprecated delete wrappers ignore caller params (LOW):** `UpdateOrganizationDeletedByID` ignores `arg.UpdatedAt` (overwriting with `dbtime.Now()`) [E: coderd/database/dbauthz/dbauthz.go:8448-8456 · querier.UpdateOrganizationDeletedByID], and `UpdateTemplateDeletedByID` delegates to `SoftDeleteTemplateByID`, forcing `Deleted: true` and `dbtime.Now()` regardless of `arg` [E: coderd/database/dbauthz/dbauthz.go:8689-8691 · querier.UpdateTemplateDeletedByID].

### 3. Performance, Locking & Consistency Observations

- **SQL filter vs. post-filter vs. N+1 authorization loops:** High-cardinality list endpoints (`GetWorkspaces`, `GetUsers`, `GetTemplatesWithFilter`, `GetChats`, `GetAuditLogsOffset`, `GetConnectionLogsOffset`, `ListAIBridgeSessions`, `GetChatModelConfigs`, `GetMCPServerConfigsByOrganization`, `ListOrganizationSkillMetadataByOrganizationID`) use `prepareSQLFilter` for push-down SQL filtering, with site-owner shortcuts on audit/connection logs [E: coderd/database/dbauthz/dbauthz.go:2083-2095 · querier.CountAuditLogs] [E: coderd/database/dbauthz/dbauthz.go:4044-4057 · querier.GetConnectionLogsOffset]. However, several batch methods execute N+1 queries or per-item loops: `GetChatDiffStatusesByChatIDs` (N+1 `GetChatByID` for non-`SystemRestricted`) [E: coderd/database/dbauthz/dbauthz.go:3467-3486 · querier.GetChatDiffStatusesByChatIDs], `GetWorkspaceAgentsInLatestBuildByWorkspaceIDs` (N+1 `GetWorkspaceByID`) [E: coderd/database/dbauthz/dbauthz.go:6012-6020 · querier.GetWorkspaceAgentsInLatestBuildByWorkspaceIDs], `GetChatFilesByIDs` / `GetChatFileDataPrefixesByIDs` (fallback per-file SQL query) [E: coderd/database/dbauthz/dbauthz.go:3524-3585 · querier.GetChatFilesByIDs], and `UpdateWorkspaceAgentLogOverflowByID` / `UpdateWorkspaceAgentStartupByID` (redundant `GetWorkspaceAgentByID` fetch solely to read `agent.ID == arg.ID` before calling `GetWorkspaceByAgentID`) [E: coderd/database/dbauthz/dbauthz.go:9221-9237 · querier.UpdateWorkspaceAgentLogOverflowByID] [E: coderd/database/dbauthz/dbauthz.go:9269-9285 · querier.UpdateWorkspaceAgentStartupByID].
- **Row-locking `*ForUpdate` reads gated only on `ActionRead`:** `GetChatByIDForUpdate`, `GetChatProjectByIDForUpdate`, `GetMCPServerConfigByIDForUpdate`, `GetOAuth2ProviderAppByIDForUpdate`, `GetOrganizationSkillByIDForUpdate`, `GetProjectSkillByIDForUpdate`, and `GetProvisionerJobByIDForUpdate` all check only `policy.ActionRead` (contrast `GetUserSecretByUserIDAndNameForUpdate`, which properly requires `policy.ActionUpdate`) [E: coderd/database/dbauthz/dbauthz.go:3371-3373 · querier.GetChatByIDForUpdate] [E: coderd/database/dbauthz/dbauthz.go:5713-5720 · querier.GetUserSecretByUserIDAndNameForUpdate].
- **Chat config read authorization inconsistency:** `GetChatPlanModeInstructions` and `GetChatSiteConfigValue` require `policy.ActionUpdate` on `ResourceDeploymentConfig` to read [E: coderd/database/dbauthz/dbauthz.go:3809-3814 · querier.GetChatPlanModeInstructions] [E: coderd/database/dbauthz/dbauthz.go:3906-3911 · querier.GetChatSiteConfigValue], whereas sibling deployment chat config getters (`GetChatAdvisorConfig`, `GetChatAutoArchiveDays`, `GetChatDebugLoggingAllowUsers`, `GetChatDebugRetentionDays`, `GetChatDesktopEnabled`, `GetChatIncludeDefaultSystemPrompt`, `GetChatPersonalModelOverridesEnabled`, `GetChatRetentionDays`, `GetChatSystemPrompt`, `GetChatSystemPromptConfig`, `GetChatWorkspaceTTL`) check only `ActorFromContext(ctx)` [E: coderd/database/dbauthz/dbauthz.go:3341-3361 · querier.GetChatAdvisorConfig] [E: coderd/database/dbauthz/dbauthz.go:3920-3942 · querier.GetChatSystemPrompt].
- **Dead site-wide custom-role logic:** `InsertCustomRole`, `UpdateCustomRole`, and `DeleteCustomRole` all unconditionally reject nil/invalid `OrganizationID` [E: coderd/database/dbauthz/dbauthz.go:2426-2435 · querier.DeleteCustomRole] [E: coderd/database/dbauthz/dbauthz.go:6594-6629 · querier.InsertCustomRole] [E: coderd/database/dbauthz/dbauthz.go:8180-8229 · querier.UpdateCustomRole], leaving site-wide role validation branches in `customRoleCheck` unreachable from write endpoints [E: coderd/database/dbauthz/dbauthz.go:1645-1746 · querier.customRoleCheck].
- **Defense-in-depth highlights:** `InsertOrganizationMember`, `UpdateMemberRoles`, and `UpdateOrganization` all include `org.DefaultOrgMemberRoles` in `canAssignRoles` so callers cannot escalate via org default member roles [E: coderd/database/dbauthz/dbauthz.go:6741-6771 · querier.InsertOrganizationMember] [E: coderd/database/dbauthz/dbauthz.go:8343-8391 · querier.UpdateMemberRoles] [E: coderd/database/dbauthz/dbauthz.go:8422-8446 · querier.UpdateOrganization]. `InsertBoundarySession` overwrites `arg.OwnerID` from the authoritative workspace row before authorizing [E: coderd/database/dbauthz/dbauthz.go:6488-6499 · querier.InsertBoundarySession]. `InsertWorkspaceBuildOrchestration` validates both parent and child transitions, forbids prebuilds, and requires template `ActionUpdate` to pin `ChildTemplateVersionID` [E: coderd/database/dbauthz/dbauthz.go:7119-7177 · querier.InsertWorkspaceBuildOrchestration].

---

## Part 3 of 23 (15 FULL files, 14058 lines)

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

---

## Part 4 of 23 (90 FULL files, 7128 lines)

- **Repository:** `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- **Manifest:** `docs/factory/_working/notes/manifest-coderd-database__part04of23.txt`
- **Coverage:** 90 / 90 FULL files read, 7,128 / 7,128 total lines read.

## Shard Summary

This shard covers five cohesive sub-areas of `coderd/database`:

1. **Retention Purge Integration Tests (`dbpurge/dbpurge_test.go`)**: End-to-end and mock tests exercising advisory-locked purge ticks (`LockIDDBPurge`), Prometheus telemetry, retention cutoffs across 12+ record classes (stats, agent logs, provisioner daemons, audit logs and connection events, prebuild API keys, telemetry locks, workspace build orchestrations, connection logs, AI Bridge records, boundary logs/sessions, expired API keys, chat debug runs, chats/files), and chat message full-text `search_tsv` backfill and stale-config reindexing `[E: coderd/database/dbpurge/dbpurge_test.go:43-3403 · TestMain, TestMetrics, TestBackfillChatMessagesSearchTsv]`.
2. **Usage Rollup Daemon (`dbrollup/`)**: Clock-aligned periodic rollup worker (`DefaultInterval = 5 * time.Minute`) executing `UpsertTemplateUsageStats` under `dbauthz.AsSystemRestricted` and advisory lock `LockIDDBRollup` `[E: coderd/database/dbrollup/dbrollup.go:15-182 · New, Rolluper.start]`.
3. **Test Database Infrastructure (`dbtestutil/`)**: Shared PostgreSQL template cloning (`tpl_<hash>`), `coder_testing` tracking DB, self-reexec orphan cleaner subprocess (`DB_CLEANER_MAGIC`), timezone (`America/St_Johns`) and JIT-off test hardening, concurrent transaction helpers (`StartTx`, `StartRolledBackTx`), dialer-wrapping test SQL driver, and `pg_dump` normalization `[E: coderd/database/dbtestutil/broker.go:26-195 · Broker]`, `[E: coderd/database/dbtestutil/cleaner.go:29-210 · init, RunCleaner]`, `[E: coderd/database/dbtestutil/db.go:69-347 · NewDB, PGDumpSchemaOnly, normalizeDump]`, `[E: coderd/database/dbtestutil/postgres.go:60-489 · initDefaultConnection, createDatabaseFromTemplate, OpenContainerized]`.
4. **Core DB Utilities, Errors, Advisory Locks, and Codegen Pipeline (`dbtime/`, `errors.go`, `lock.go`, `legacy_chat_provider_compat.go`, `gen/dump/`, `generate.sh`, `gentest/`)**: Microsecond UTC normalization, typed `*pq.Error` classifiers, sequential and hashed advisory lock IDs, containerized/embedded PostgreSQL schema dumping, SQLC single-file stitching, and AST/reflection codegen consistency tests `[E: coderd/database/errors.go:10-111 · IsSerializedError, IsUniqueViolation]`, `[E: coderd/database/lock.go:12-59 · LockIDDeploymentSetup, GenLockID]`, `[E: coderd/database/gen/dump/main.go:51-221 · main, openEmbeddedPostgres]`, `[E: coderd/database/generate.sh:13-78 · generate.sh]`, `[E: coderd/database/gentest/models_test.go:16-112 · TestAuditDBEnumsCovered, TestViewSubsetWorkspaceBuild]`, `[E: coderd/database/gentest/modelqueries_test.go:22-183 · TestCustomQueriesSyncedRowScan]`.
5. **Foundational Schema Migrations (`migrations/000001` through `000033`)**: 66 up/down SQL migration files establishing core tables (`users`, `organizations`, `organization_members`, `api_keys`, `licenses`, `files`, `templates`, `template_versions`, `workspaces`, `provisioner_daemons`, `provisioner_jobs`, `provisioner_job_logs`, `workspace_resources`, `workspace_agents`, `parameter_schemas`, `parameter_values`, `workspace_builds`, `gitsshkeys`, `audit_logs`, `workspace_apps`, `site_configs`, `workspace_resource_metadata`) and early schema evolutions `[E: coderd/database/migrations/000001_base.up.sql:1-81 · users, api_keys]`, `[E: coderd/database/migrations/000004_jobs.up.sql:1-178 · provisioner_jobs, workspace_builds]`.

## Key Findings (Architecture, Authz, Migrations, SQLC, Security, Bugs)

### Bugs and Reliability Hazards

1. **Broken Down Migration (`000018_provisioner_job_type_dry_run.down.sql`)**: The up migration adds `'template_version_dry_run'` to enum `provisioner_job_type`, whereas the down migration contains a copy-pasted `DELETE FROM audit_logs WHERE resource_type = 'git_ssh_key' OR resource_type = 'api_key'` statement (enum values not yet defined at migration 18) and never reverts `provisioner_job_type` `[E: coderd/database/migrations/000018_provisioner_job_type_dry_run.up.sql:1-11 · provisioner_job_type]`, `[E: coderd/database/migrations/000018_provisioner_job_type_dry_run.down.sql:1-9 · audit_logs]`.
2. **Mismatched Role Format in `000017_drop_member_roles`**: `000017_drop_member_roles.up.sql` removes `'organization-member:' || organization_id::text` from `organization_members.roles`, whereas `000001_base.up.sql` initialized `organization_members.roles` with `'{organization-member}'` and `000008_rbac_roles.up.sql` wrote `'organization-member:' || id` to `users.rbac_roles` `[E: coderd/database/migrations/000017_drop_member_roles.up.sql:7-11 · organization_members]`, `[E: coderd/database/migrations/000001_base.up.sql:38-45 · organization_members]`, `[E: coderd/database/migrations/000008_rbac_roles.up.sql:7-10 · users]`.
3. **Unbounded Retry Loops in `dbtestutil/postgres.go`**: Both `initDefaultConnection` (post-container connect loop, comment claims "at most 10 seconds") and `openContainer` (`pg_isready` loop) pass `context.Background()` to `retry.New(...).Wait(...)`. Because `retry.New(min, max)` caps per-attempt backoff rather than total duration, a broken Postgres container causes an infinite hang `[E: coderd/database/dbtestutil/postgres.go:116-131 · initDefaultConnection]`, `[E: coderd/database/dbtestutil/postgres.go:400-410 · openContainer]`.
4. **Early Abort and Nil-Error Wrap in `dbtestutil/cleaner.go`**: `cleaner.waitAndClean` returns immediately on the first `DROP DATABASE` or `UPDATE` error instead of continuing to clean remaining leaked test databases `[E: coderd/database/dbtestutil/cleaner.go:172-183 · cleaner.waitAndClean]`. In `cleaner.init`, `err` is always `nil` when `dsn == ""` is formatted with `%w` `[E: coderd/database/dbtestutil/cleaner.go:111-115 · cleaner.init]`.
5. **Hash Algorithm Doc/Code Mismatch in `lock.go`**: Comments state chat instruction lock IDs use "FNV-1a 64", but `GenLockID` calls `fnv.New64()` (FNV-1, not `fnv.New64a()`). Changing it now would alter existing lock IDs in flight, so the comment is inaccurate `[E: coderd/database/lock.go:30-39,53-59 · LockIDChatInstructionSystemPrompt, GenLockID]`.
6. **Non-Reversible or Data-Dependent Early Migrations**: `000032_oidc.down.sql` narrows `login_type` back to `('password', 'github')` without handling existing `'oidc'` rows `[E: coderd/database/migrations/000032_oidc.down.sql:1-7 · login_type]`; `000031_agent_auth_instance_id.down.sql` truncates column type back to `varchar(64)` `[E: coderd/database/migrations/000031_agent_auth_instance_id.down.sql:1 · workspace_agents]`; `000023_template_created_by_not_null.up.sql` fails `SET NOT NULL` if any template's organization has no members `[E: coderd/database/migrations/000023_template_created_by_not_null.up.sql:1-14 · templates]`; `000019_drop_org_user_parameter_scope.up.sql` destructively deletes `'organization'` and `'user'` rows from `parameter_values` `[E: coderd/database/migrations/000019_drop_org_user_parameter_scope.up.sql:1-11 · parameter_values]`.

### Security, Authz, and Data Handling

7. **System Authz Bypass Scope in `dbrollup`**: `dbrollup.New` escalates its background context via `dbauthz.AsSystemRestricted(ctx)` to aggregate usage stats across all templates/users without user-controlled input, synchronized across replicas with `database.LockIDDBRollup` `[E: coderd/database/dbrollup/dbrollup.go:77-111 · New, Rolluper.start]`.
8. **Unquoted SQL Identifiers in Test Helpers**: `dbtestutil` builds DDL statements (`CREATE DATABASE ... WITH TEMPLATE`, `DROP DATABASE`, `ALTER DATABASE`) via raw string concatenation/formatting using env-derived values (`DB_FROM`, `CODER_PG_CONNECTION_URL`, `WithTimezone`) rather than `pq.QuoteIdentifier` (test-only blast radius, but worth hardening) `[E: coderd/database/dbtestutil/postgres.go:187,215,262-290 · createDatabaseFromTemplate, createAndInitDatabase]`, `[E: coderd/database/dbtestutil/db.go:163-173 · setDBSettings]`, `[E: coderd/database/dbtestutil/broker.go:96 · Broker.clean]`.
9. **Plaintext Sensitive Columns in Baseline Migrations**: Migrations `000001`, `000005`, and `000033` store OAuth tokens (`api_keys.oauth_*`), SSH private keys (`gitsshkeys.private_key`), and sensitive resource metadata (`workspace_resource_metadata.value`) as plaintext `text`/`varchar` columns (any encryption-at-rest relies on later migrations/layers) `[E: coderd/database/migrations/000001_base.up.sql:64-66 · api_keys]`, `[E: coderd/database/migrations/000005_gitsshkey.up.sql:1-7 · gitsshkeys]`, `[E: coderd/database/migrations/000033_resource_metadata.up.sql:1-8 · workspace_resource_metadata]`. No raw secrets exist in this shard.

### SQLC, Testing, and Tech Debt Observations

10. **Fragile SQLC Stitching and AST Sync Guard**: `generate.sh` merges multiple `queries/*.sql.go` files into one by locating the first `)` line via `grep -n ')' | head -n 1`, rewrites `Querier`/`Queries` via `gofmt -r`, and verifies view/authz parity via `gentest` `[E: coderd/database/generate.sh:32-78 · generate.sh]`. `gentest/modelqueries_test.go` checks that hand-maintained RBAC-filtered queries (`GetAuthorizedTemplates`, `GetAuthorizedWorkspaces`, `GetAuthorizedUsers`, `GetAuthorizedChats`) stay in sync with generated `rows.Scan()`/`QueryContext()` args using hardcoded AST positions (`List[1]`) `[E: coderd/database/gentest/modelqueries_test.go:22-30,167-183 · TestCustomQueriesSyncedRowScan, pullRowScanArgs]`.
11. **View-vs-Table Invariants (`gentest/models_test.go`)**: Explicitly enforces that expanded views include all base table columns except `WorkspaceBuildTable.ProvisionerState`, intentionally omitted from `workspace_build_with_user` to avoid fetching multi-MB Terraform state blobs on hot paths `[E: coderd/database/gentest/models_test.go:54-85 · TestViewSubsetWorkspaceBuild]`.
12. **Minor Cleanup Items**: `dbtestutil.PGDumpSchemaOnly` passes `"--no-privileges"` twice `[E: coderd/database/dbtestutil/db.go:280-282 · PGDumpSchemaOnly]`; `dbtime.Time` retains a `FIXME(dannyk)` because callers implicitly rely on non-UTC preservation `[E: coderd/database/dbtime/dbtime.go:10-18 · Time]`; `dbpurge_test.go` retains TODOs in `TestDeleteOldWorkspaceAgentStats` and `TestDeleteOldProvisionerDaemons` to parameterize SQL cutoffs so `quartz.NewMock` can replace `quartz.NewReal` `[E: coderd/database/dbpurge/dbpurge_test.go:347-349,767-769 · TestDeleteOldWorkspaceAgentStats, TestDeleteOldProvisionerDaemons]`.

---

## Part 5 of 23 (90 FULL files, 675 lines)

- **Repository:** `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- **Module:** `coderd-database`
- **Shard:** Part 5 of 23 (`manifest-coderd-database__part05of23.txt`)
- **Coverage:** 90 of 90 FULL files read (675 of 675 lines read)

## Shard Summary

This shard covers 45 sequential PostgreSQL migration pairs (`000034` through `000078`, `.up.sql` and `.down.sql`), tracing major early architectural transitions in Coder v2:

1. **Identity, RBAC, and Auth:** Splitting the single `admin` role into `owner`, `template-admin`, and `user-admin` [E: coderd/database/migrations/000034_remove_admin_role.up.sql:1-20 · users.rbac_roles]; moving OAuth tokens off `api_keys` into `user_links` and adding `users.login_type` [E: coderd/database/migrations/000035_linked_user_id.up.sql:1-70 · user_links]; introducing soft-delete semantics on `users` with partial unique indexes on `email`, `username`, `lower(username)`, and `lower(email)` [E: coderd/database/migrations/000048_userdelete.up.sql:1-9 · users.deleted] [E: coderd/database/migrations/000054_email_case.up.sql:1-1 · users_email_lower_idx]; adding `api_key_scope` (`all`, `application_connect`) and `token` login type [E: coderd/database/migrations/000050_apikey_scope.up.sql:1-6 · api_key_scope] [E: coderd/database/migrations/000057_api_key_token.up.sql:1-20 · login_type]; introducing `groups`, `group_members`, and template ACL JSONB columns (`templates.user_acl`, `templates.group_acl`) with an `Everyone` group whose `id` equals `organizations.id` [E: coderd/database/migrations/000058_template_acl.up.sql:1-44 · groups]; and creating `git_auth_links` for external Git OAuth providers [E: coderd/database/migrations/000064_gitauth.up.sql:1-10 · git_auth_links].
2. **Workspaces, Apps, Agents, and Templates:** Replacing WireGuard columns on `workspace_agents` with Tailnet architecture [E: coderd/database/migrations/000041_tailnet.up.sql:1-3 · workspace_agents]; adding `agent_stats` for DAU/telemetry [E: coderd/database/migrations/000042_agent_stats.up.sql:1-16 · agent_stats]; adding workspace app health checks, subdomain routing, sharing levels (`owner`, `authenticated`, `public`), `slug`, and `display_name` [E: coderd/database/migrations/000052_workspace_app_health.up.sql:1-7 · workspace_app_health] [E: coderd/database/migrations/000060_app_sharing_level.up.sql:1-12 · app_sharing_level] [E: coderd/database/migrations/000066_app_slug.up.sql:1-12 · workspace_apps.slug] [E: coderd/database/migrations/000067_app_display_name.up.sql:1-5 · workspace_apps.display_name]; adding resource hiding, icon, instance type, and daily cost/quota columns [E: coderd/database/migrations/000047_workspace_resource_hide.up.sql:1-2 · workspace_resources.hide] [E: coderd/database/migrations/000069_resource_instance_type.up.sql:1-2 · workspace_resources.instance_type] [E: coderd/database/migrations/000076_cost.up.sql:1-3 · groups.quota_allowance]; and adding agent version, connection timeout, troubleshooting URL, and last connected replica tracking [E: coderd/database/migrations/000039_add_workspace_agent_version.up.sql:1-2 · workspace_agents.version] [E: coderd/database/migrations/000070_deployment_graph.up.sql:1-2 · workspace_agents.last_connected_replica_id] [E: coderd/database/migrations/000072_add_agent_connection_timeout_and_troubleshooting_url.up.sql:1-9 · workspace_agents.connection_timeout_seconds].
3. **Provisioning, Licensing, HA Replicas, Audit, and Indexing:** Migrating `licenses` from JSONB to unique JWT text with explicit `exp` [E: coderd/database/migrations/000037_jwt_licenses.up.sql:1-10 · licenses]; expanding `audit_logs` fields and enum types (`resource_type`, `audit_action`) [E: coderd/database/migrations/000040_audit_addtl_fields.up.sql:1-9 · audit_logs] [E: coderd/database/migrations/000046_more_resource_types.up.sql:1-15 · resource_type] [E: coderd/database/migrations/000065_add_audit_enums.up.sql:1-28 · audit_action]; decoupling `files` primary key from `hash` to `id` with `UNIQUE(hash, created_by)` so template-scoped admins do not collide on file hashes [E: coderd/database/migrations/000059_file_id.up.sql:1-38 · files.id]; adding HA `replicas` tracking [E: coderd/database/migrations/000061_replicas.up.sql:1-28 · replicas]; switching `provisioner_job_logs.id` from UUID to `BIGSERIAL PRIMARY KEY` [E: coderd/database/migrations/000071_provisioner_log_lines.up.sql:1-3 · provisioner_job_logs.id]; and adding B-tree indexes on `workspace_resources(job_id)`, `provisioner_job_logs(job_id, id ASC)`, and `workspace_agents(resource_id)` [E: coderd/database/migrations/000074_workspace_resources_job_id_idx.up.sql:1-1 · workspace_resources_job_id_idx] [E: coderd/database/migrations/000077_job_logs_job_id_id_index.up.sql:1-1 · provisioner_job_logs_id_job_id_idx] [E: coderd/database/migrations/000078_workspace_agents_resource_id_idx.up.sql:1-1 · workspace_agents_resource_id_idx].

## Key Findings

### Critical Migration Bugs and Broken Rollbacks

1. **Wrong-table copy-paste in `000046_more_resource_types.down.sql`:** The up migration rebuilds the `resource_type` enum on `audit_logs` to add `git_ssh_key` and `api_key` [E: coderd/database/migrations/000046_more_resource_types.up.sql:1-15 · resource_type], but the down migration completely ignores `audit_logs`/`resource_type` and instead runs `DELETE FROM provisioner_jobs WHERE type = 'template_version_dry_run'` (copied from an unrelated provisioner migration), silently deleting unrelated job rows on rollback [E: coderd/database/migrations/000046_more_resource_types.down.sql:1-8 · provisioner_jobs].
2. **Rollback drops user uniqueness constraints permanently in `000048_userdelete.down.sql`:** The up migration drops `idx_users_email`, `idx_users_username`, and `users_username_lower_idx` and recreates them as partial unique indexes `WHERE deleted = false` [E: coderd/database/migrations/000048_userdelete.up.sql:4-9 · idx_users_email]. The down migration only executes `ALTER TABLE users DROP COLUMN deleted`, which cascades deletion of the partial unique indexes without restoring the original non-partial unique indexes, leaving `users` unprotected against duplicate emails/usernames and causing a subsequent up re-run to fail on `DROP INDEX` [E: coderd/database/migrations/000048_userdelete.down.sql:1-2 · users.deleted].
3. **Asymmetric `api_keys` rollback drops `oauth_id_token` permanently in `000035_linked_user_id`:** The up migration drops four columns (`oauth_access_token`, `oauth_refresh_token`, `oauth_id_token`, `oauth_expiry`) from `api_keys` [E: coderd/database/migrations/000035_linked_user_id.up.sql:46-50 · api_keys], while the down migration only restores three of them (omitting `oauth_id_token`) and discards all `user_links` token data without copying it back [E: coderd/database/migrations/000035_linked_user_id.down.sql:1-19 · user_links].
4. **Comment/code mismatch and potential NULL dedup failure in `000059_file_id.down.sql`:** The down migration comment states it filters on `id` to deduplicate colliding file hashes, but the SQL compares `a.created_by < b.created_by AND a.hash = b.hash` [E: coderd/database/migrations/000059_file_id.down.sql:19-28 · files]. If `created_by` is NULL on two rows with the same `hash`, the inequality evaluates to NULL and `ALTER TABLE files ADD PRIMARY KEY (hash)` will fail [E: coderd/database/migrations/000059_file_id.down.sql:37-37 · files].
5. **Non-deterministic rollback can fail uniqueness check in `000067_app_display_name.down.sql`:** To resolve duplicate `display_name` values before restoring `UNIQUE (agent_id, name)`, the down migration appends `floor(random() * 10000)::text` rather than `row_number` (contradicting its own comment, which also copy-pastes text mentioning "mixed case usernames") [E: coderd/database/migrations/000067_app_display_name.down.sql:11-24 · workspace_apps.display_name]. Random suffixes can collide with each other or existing names and abort `ADD CONSTRAINT workspace_apps_agent_id_name_key` [E: coderd/database/migrations/000067_app_display_name.down.sql:29-30 · workspace_apps_agent_id_name_key].
6. **Dropped PRIMARY KEY on rollback in `000071_provisioner_log_lines.down.sql`:** The up migration converts `provisioner_job_logs.id` to `BIGSERIAL PRIMARY KEY` [E: coderd/database/migrations/000071_provisioner_log_lines.up.sql:1-3 · provisioner_job_logs.id], whereas the down migration re-adds `id uuid NOT NULL DEFAULT gen_random_uuid()` without restoring a `PRIMARY KEY` constraint [E: coderd/database/migrations/000071_provisioner_log_lines.down.sql:1-3 · provisioner_job_logs.id].

### Schema Integrity, Constraints, and Type Findings

7. **Missing primary keys and foreign keys on core tables:**
   - `replicas` is created with no `PRIMARY KEY` or unique constraint on `id`, and `provisioner_daemons.replica_id` has no foreign key to `replicas(id)` [E: coderd/database/migrations/000061_replicas.up.sql:1-28 · replicas]. Similarly, `workspace_agents.last_connected_replica_id` has no foreign key [E: coderd/database/migrations/000070_deployment_graph.up.sql:1-2 · workspace_agents.last_connected_replica_id].
   - `git_auth_links` uses `UNIQUE(provider_id, user_id)` without a `PRIMARY KEY` and lacks a `FOREIGN KEY (user_id) REFERENCES users(id)` constraint, preventing cascade cleanup on user deletion [E: coderd/database/migrations/000064_gitauth.up.sql:1-10 · git_auth_links].
   - `agent_stats` stores `user_id`, `agent_id`, `workspace_id`, and `template_id` without foreign keys (appropriate for telemetry retention after entity deletion, though orphaned IDs can accumulate) [E: coderd/database/migrations/000042_agent_stats.up.sql:1-10 · agent_stats].
   - `provisioner_jobs.file_id` has no foreign key to `files(id)` [E: coderd/database/migrations/000059_file_id.up.sql:24-36 · provisioner_jobs.file_id].
   - `group_members` has `UNIQUE(user_id, group_id)` instead of a `PRIMARY KEY`, and lacks a secondary index with leading `group_id` for reverse member lookups [E: coderd/database/migrations/000058_template_acl.up.sql:12-18 · group_members].
8. **Timezone-naive `timestamp` columns initialized with UTC offset literals:** Both `workspaces.last_used_at` and `users.last_seen_at` use `timestamp` (without time zone) while supplying `DEFAULT '0001-01-01 00:00:00+00:00'`, diverging from `timestamptz` used across `user_links`, `licenses`, `agent_stats`, `replicas`, and `git_auth_links` [E: coderd/database/migrations/000043_workspace_last_used.up.sql:1-2 · workspaces.last_used_at] [E: coderd/database/migrations/000053_last_seen_at.up.sql:1-2 · users.last_seen_at].
9. **Non-concurrent index creation and cost constraints:** Indexes in `000074`, `000077`, and `000078` are created without `CONCURRENTLY` (acquiring write-blocking `SHARE` locks during migration on large tables such as `provisioner_job_logs`) [E: coderd/database/migrations/000077_job_logs_job_id_id_index.up.sql:1-1 · provisioner_job_logs_id_job_id_idx]. Cost/quota integers (`workspace_builds.daily_cost`, `workspace_resources.daily_cost`, `groups.quota_allowance`) have no `CHECK (>= 0)` constraints [E: coderd/database/migrations/000076_cost.up.sql:1-3 · workspace_builds.daily_cost].
10. **Irreversible data mutations and destructive wipes:**
    - `000037` executes `DELETE FROM licenses` in both `.up.sql` and `.down.sql` [E: coderd/database/migrations/000037_jwt_licenses.up.sql:1-2 · licenses] [E: coderd/database/migrations/000037_jwt_licenses.down.sql:1-2 · licenses].
    - `000038` caps `templates.max_ttl` at 7 days (`604800000000000` ns) with a no-op down migration [E: coderd/database/migrations/000038_template_max_ttl_cap_7_days.up.sql:1-5 · templates.max_ttl] [E: coderd/database/migrations/000038_template_max_ttl_cap_7_days.down.sql:1-1 · templates.max_ttl].
    - `000056` resets all `workspace_apps.subdomain = false` to fix a bug in `000055` (`relative_path` inversion) with a no-op down migration [E: coderd/database/migrations/000056_app_subdomain_fix.up.sql:1-12 · workspace_apps.subdomain].
    - `000068` reassigns all `NULL` `template_versions.created_by` rows to the oldest active owner/user before setting `NOT NULL` (fails if any template version exists with zero active users); rollback only drops `NOT NULL` [E: coderd/database/migrations/000068_update_template_version_created_by.up.sql:1-14 · template_versions.created_by].
    - `000057`, `000063`, and `000065` have no-op down migrations because PostgreSQL does not support dropping enum values (and `000065_add_audit_enums.down.sql` inaccurately claims `up` uses `IF NOT EXISTS`, when `up` actually uses type-rebuild/rename) [E: coderd/database/migrations/000065_add_audit_enums.down.sql:1-2 · audit_action] [E: coderd/database/migrations/000065_add_audit_enums.up.sql:1-28 · audit_action].

### Security Findings

11. **OAuth token storage at rest (historical schema state):** Both `user_links` (`000035`) and `git_auth_links` (`000064`) store `oauth_access_token` and `oauth_refresh_token` as plain `text` columns without database-level encryption at this point in migration history [E: coderd/database/migrations/000035_linked_user_id.up.sql:5-6 · user_links.oauth_access_token] [E: coderd/database/migrations/000064_gitauth.up.sql:6-7 · git_auth_links.oauth_access_token].
12. **Critical API key secret-handling invariant:** `000051` records a PostgreSQL column comment warning that `api_keys.hashed_secret` (SHA-256 of the secret) is itself a secret and MUST NOT be exposed via APIs because app-proxying code uses it for API key encryption [E: coderd/database/migrations/000051_comment_on_api_key_secret.up.sql:1-2 · api_keys.hashed_secret].
13. **Security-hardened down migration and multi-tenant file isolation:** `000050_apikey_scope.down.sql` proactively deletes non-`all` scoped keys (`WHERE scope != 'all'`) before dropping `scope` to prevent privilege escalation of `application_connect` keys [E: coderd/database/migrations/000050_apikey_scope.down.sql:1-2 · api_keys.scope]. `000059_file_id.up.sql` scopes file uniqueness to `(hash, created_by)` so template-scoped admins cannot collide with or read another user's uploaded template archives [E: coderd/database/migrations/000059_file_id.up.sql:1-20 · files]. `000060_app_sharing_level.up.sql` defaults `workspace_apps.sharing_level` safely to `'owner'` [E: coderd/database/migrations/000060_app_sharing_level.up.sql:11-12 · workspace_apps.sharing_level].

---

## Part 6 of 23 (90 FULL files, 476 lines)

- Repository: `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- Shard scope: PostgreSQL SQL migrations `000079` through `000123` (both `.up.sql` and `.down.sql`)
- Files covered: 90 / 90 `FULL` files (`SCHEMA_MIGRATION`), 476 / 476 lines read

## Shard Summary

Migrations `000079` through `000123` evolve the Coder control-plane PostgreSQL schema across seven core subsystems:

1. **Provisioner routing, error reporting, and tracing**: Adds JSONB `tags` to `provisioner_daemons` and `provisioner_jobs` with default `'{"scope":"organization"}'` on jobs (`000079`), a partial index on pending jobs (`000085`), `error_code` (`000107`), and OpenTelemetry `trace_metadata` JSONB (`000121`).
2. **Rich template parameters and template variables**: Introduces `template_version_parameters` and `workspace_build_parameters` (`000089`), iteratively adds `validation_error` (`000092`), `validation_monotonic` with `CHECK` constraint (`000095`), `required` (`000105`), `legacy_variable_name` (`000109`), and `display_name` (`000112`). Adds `template_version_variables` (`000099`) and `template_versions.git_auth_providers` (`000100`).
3. **Workspace agent lifecycle, scripts, logs, metadata, and stats**: Adds `motd_file` (`000083`), `auth_token` index (`000084`), `workspace_agent_lifecycle_state` enum and startup controls (`000091`), inverts `delay_login_until_ready` to `login_before_ready` (`000093`), adds `expanded_directory` (`000096`), `shutdown_script` plus four shutdown enum states (`000104`), `workspace_agent_startup_logs` with a 1 MiB overflow tracker (`000110`) and `log_level` (`000116`), `UNLOGGED` `workspace_agent_metadata` (`000111`), and `workspace_agent_subsystem` (`000123`). Refactors `agent_stats` into typed columns on `workspace_agent_stats` (`000101`), adds session counts and latency (`000102`), and converts latency from `bigint` to `FLOAT` (`000108`).
4. **Workspace proxies**: Introduces `workspace_proxies` with soft deletion and partial unique name index (`000114`), adds `resource_type` `'workspace_proxy'` (`000115`), adds `token_hashed_secret` (`000118`), and replaces the name index with case-insensitive `lower(name)` (`000119`).
5. **Templates and scheduling policies**: Adds `allow_user_cancel_workspace_jobs` (`000081`), `max_ttl` and `workspace_builds.max_deadline` (`000106`), `allow_user_autostart` and `allow_user_autostop` (`000113`), and `failure_ttl` / `inactivity_ttl` (`000122`).
6. **Auth, RBAC, API keys, licenses, and audit enums**: Removes legacy organization-admin role assignments (`000086`), adds `licenses.uuid` (`000080`) then backfills and enforces `NOT NULL` (`000097`), makes `audit_logs.ip` and `audit_logs.user_agent` nullable (`000082`), adds `api_keys.token_name` with partial unique index (`000103`), enforces API key revocation and insert blocking for soft-deleted users via triggers (`000120`), and extends `audit_action` and `resource_type` enums (`000094`, `000098`, `000115`, `000117`).
7. **Workspace apps and resource metadata**: Switches `workspace_resource_metadata` primary key to `BIGSERIAL id` for insertion ordering (`000087`), adds `workspace_apps.external` (`000088`), and tightens `parameter_schemas` nullability for `sqlc` (`000090`).

## Findings: Bugs, Reversibility, Constraints, Indexes, and Security

### 1. Bug: `AFTER INSERT OR UPDATE` trigger references `OLD.id`, which fails on `INSERT`
- In `delete_deleted_user_api_keys()`, the trigger `trigger_update_users` is declared `AFTER INSERT OR UPDATE ON users FOR EACH ROW WHEN (NEW.deleted = true)`, yet the function body executes `DELETE FROM api_keys WHERE user_id = OLD.id;` `[E: coderd/database/migrations/000120_trigger_delete_user_apikey.up.sql:L12-L30 · delete_deleted_user_api_keys, trigger_update_users]`.
- In PostgreSQL PL/pgSQL, `OLD` is unassigned during `INSERT` triggers, so inserting a row directly with `deleted = true` raises a runtime error (`record "old" is not assigned yet`) instead of using `NEW.id`.
- Additionally, `trigger_insert_apikeys` only fires `BEFORE INSERT ON api_keys` (not `UPDATE`) and runs an unlocked `SELECT deleted FROM users WHERE id = NEW.user_id LIMIT 1` without `FOR SHARE`, leaving a READ COMMITTED concurrency window where an API key insert and a user soft-delete can race and commit an active key for a soft-deleted user `[E: coderd/database/migrations/000120_trigger_delete_user_apikey.up.sql:L33-L51 · insert_apikey_fail_if_user_deleted, trigger_insert_apikeys]`.

### 2. Operational / Durability Risk: `workspace_agent_metadata` is `UNLOGGED`
- `workspace_agent_metadata` is created as `CREATE UNLOGGED TABLE`, mixing volatile collected values (`value`, `error`, `collected_at`) with static agent metadata configuration (`display_name`, `script`, `timeout`, `interval`) `[E: coderd/database/migrations/000111_workspace_agent_metadata.up.sql:L1-L16 · workspace_agent_metadata]`.
- PostgreSQL automatically truncates `UNLOGGED` tables on crash recovery and does not replicate their contents to physical streaming standbys (queries on read replicas fail with `cannot access temporary or unlogged relations during recovery`, and failover drops all rows including metadata scripts until workspaces rebuild).

### 3. Security / Data-at-Rest Note: Sensitive template variables stored in plaintext
- `template_version_variables` stores `value text not null`, `default_value text not null`, and `sensitive boolean not null` directly in plaintext columns; the column comment explicitly limits protection to redaction in logs and UI (`Sensitive variables have their values redacted in logs or site UI`) `[E: coderd/database/migrations/000099_template_version_variables.up.sql:L1-L19 · template_version_variables]`.

### 4. Security / Over-broad RBAC Cleanup in Irreversible Data Migration (`000086`)
- `000086_no_org_admins.up.sql` resets `roles = ARRAY [] :: text[]` on every `organization_members` row matching `'organization-admin:'||organization_id = ANY(roles)`, wiping any additional organization roles held by that member rather than using `array_remove(...)` `[E: coderd/database/migrations/000086_no_org_admins.up.sql:L1-L6 · organization_members]`.
- Its paired downgrade file is 0 lines (completely empty), making the role wipe irreversible `[E: coderd/database/migrations/000086_no_org_admins.down.sql:L0-L0 · empty]`.

### 5. Destructive / Lossy or Failing Down Migrations
- **Destructive up migrations (`DELETE FROM workspace_proxies`)**: Both `000118` and `000119` unconditionally run `DELETE FROM workspace_proxies;` before adding `token_hashed_secret` or recreating the lower-cased unique index, wiping all rows without preserving data across rollbacks `[E: coderd/database/migrations/000118_workspace_proxy_token.up.sql:L6-L9 · workspace_proxies]` `[E: coderd/database/migrations/000119_workspace_proxy_name_idx.up.sql:L4-L7 · workspace_proxies_lower_name_idx]`.
- **Lossy stats downgrade (`000101`)**: `000101.up.sql` unpacks `agent_stats.payload` JSONB into six typed columns and drops `payload`, while `000101.down.sql` re-adds `payload` with default `'{}'::jsonb` and drops the typed columns without repacking data back into JSONB `[E: coderd/database/migrations/000101_workspace_agent_stats_tableify.up.sql:L1-L18 · workspace_agent_stats]` `[E: coderd/database/migrations/000101_workspace_agent_stats_tableify.down.sql:L1-L9 · agent_stats]`.
- **Downgrade failure on NULL audit logs (`000082`)**: `000082.down.sql` re-applies `SET NOT NULL` to `audit_logs.ip` and `audit_logs.user_agent` without backfilling NULLs inserted after upgrading, causing rollback to fail if any system/non-HTTP audit entries exist `[E: coderd/database/migrations/000082_add_audit_log_nullable_fields.down.sql:L1-L2 · audit_logs]`.
- **Non-reversible enum additions (`000094`, `000098`, `000115`, `000117`) vs full enum rewrite (`000104`)**: Four migrations leave comment-only `.down.sql` files because PostgreSQL cannot drop enum values directly `[E: coderd/database/migrations/000094_add_resource_type_api_key.down.sql:L1-L2 · audit_action, resource_type]` `[E: coderd/database/migrations/000098_add_resource_type_license.down.sql:L1-L2 · resource_type]` `[E: coderd/database/migrations/000115_workspace_proxy_resource.down.sql:L1-L2 · resource_type]` `[E: coderd/database/migrations/000117_add_audit_action_register.down.sql:L1-L2 · audit_action]`. By contrast, `000104.down.sql` coerces `shutting_down`, `shutdown_timeout`, `shutdown_error`, and `off` back to `'ready'` and rewrites `workspace_agents.lifecycle_state` via type rename/recreate `[E: coderd/database/migrations/000104_add_shutdown_script_to_coder_agents.down.sql:L6-L12 · workspace_agent_lifecycle_state]`. Also note `000104.up.sql` omits `IF NOT EXISTS` on `ALTER TYPE ... ADD VALUE`, unlike `000094`/`000098`/`000115`/`000117` `[E: coderd/database/migrations/000104_add_shutdown_script_to_coder_agents.up.sql:L11-L14 · workspace_agent_lifecycle_state]`.
- **Precision loss on latency downgrade (`000108`)**: Converting `workspace_agent_stats.connection_median_latency_ms` from `bigint` to `FLOAT` (`double precision`) and back to `bigint` requires a full table rewrite under `ACCESS EXCLUSIVE` lock in both directions and rounds fractional milliseconds on downgrade `[E: coderd/database/migrations/000108_workspace_agent_stats_connection_latency.up.sql:L1-L1 · workspace_agent_stats]` `[E: coderd/database/migrations/000108_workspace_agent_stats_connection_latency.down.sql:L1-L1 · workspace_agent_stats]`.

### 6. Schema, Constraint, and Indexing Observations
- **Missing explicit `PRIMARY KEY` on three new tables**: `template_version_parameters`, `workspace_build_parameters`, and `template_version_variables` define `UNIQUE` constraints on `(parent_id, name)` without a `PRIMARY KEY` (blocking logical replication `UPDATE`/`DELETE` without `REPLICA IDENTITY FULL` or index declaration) `[E: coderd/database/migrations/000089_rich_parameters.up.sql:L1-L32 · template_version_parameters, workspace_build_parameters]` `[E: coderd/database/migrations/000099_template_version_variables.up.sql:L1-L11 · template_version_variables]`.
- **Non-unique `auth_token` index & non-concurrent index creation**: `workspace_agents_auth_token_idx` is created as a non-`UNIQUE` btree index (and all `CREATE INDEX` statements in this shard omit `CONCURRENTLY`, blocking writes during migration) `[E: coderd/database/migrations/000084_workspace_agents_auth_token_index.up.sql:L1-L1 · workspace_agents_auth_token_idx]`.
- **Missing lower-bound check on `startup_logs_length`**: `max_startup_logs_length` enforces `startup_logs_length <= 1048576` without `startup_logs_length >= 0` `[E: coderd/database/migrations/000110_add_startup_logs.up.sql:L10-L10 · max_startup_logs_length]`.
- **Partial index on NULL-only key**: `provisioner_jobs_started_at_idx` indexes `(started_at) WHERE started_at IS NULL`, storing only NULL keys in the btree (usable for predicate filtering, though indexing `created_at` or `organization_id` would additionally accelerate ordered job acquisition) `[E: coderd/database/migrations/000085_acquire_job_index.up.sql:L1-L2 · provisioner_jobs_started_at_idx]`.
- **No uniqueness constraint on `licenses.uuid`**: `000080` and `000097` add and backfill `licenses.uuid NOT NULL`, but add neither a `UNIQUE` constraint nor an index `[E: coderd/database/migrations/000080_license_ids.up.sql:L1-L1 · licenses]` `[E: coderd/database/migrations/000097_license_not_null_uuid.up.sql:L1-L4 · licenses]`.
- **Unbounded full-table rewrites**: `000093` (`UPDATE workspace_agents`), `000101` (`UPDATE workspace_agent_stats`), `000103` (`UPDATE api_keys`), and `000108` (`ALTER COLUMN ... TYPE FLOAT`) perform full-table updates or rewrites in single migration transactions `[E: coderd/database/migrations/000093_add_workspace_agent_invert_delay_login_until_ready_to_login_before_ready.up.sql:L1-L6 · workspace_agents]` `[E: coderd/database/migrations/000101_workspace_agent_stats_tableify.up.sql:L10-L16 · workspace_agent_stats]`.

---

## Part 7 of 23 (90 FULL files, 1136 lines)

- **Module:** `coderd-database`
- **Shard:** 7 of 23 (`000124` through `000168`, 45 migration pairs)
- **Scope:** 90 `FULL` `SCHEMA_MIGRATION` files (`1,136` total lines, `1,136` lines read)
- **Pinned SHA:** `9839406ff7c97859434761d2a356d7b07183502d`

## Shard Summary

This shard covers PostgreSQL schema migrations `000124` through `000168`, tracking a major period of feature expansion across five subsystems:

1. **HA Tailnet Coordinator (`000130`, `000156`, `000168`):** Introduces Postgres-backed HA tailnet coordination (`tailnet_coordinators`, `tailnet_clients`, `tailnet_agents`) with `pg_notify` row triggers (`000130`), evolves to multi-agent client subscriptions (`tailnet_client_subscriptions`, `000156`), and adds v2 protobuf peer/tunnel tables (`tailnet_peers`, `tailnet_tunnels`, `tailnet_status`, `000168`) alongside DERP proxy region IDs and `derp_only` flags (`000142`, `000146`).
2. **Workspace Agent Lifecycle, Logs, Scripts, and Telemetry (`000125`, `000127`, `000129`, `000143`, `000149`, `000150`, `000153`, `000157`, `000159`, `000161`, `000167`):** Moves from single startup/shutdown scripts and `workspace_agent_startup_logs` to normalized `workspace_agent_log_sources` and `workspace_agent_scripts` (`000157`), converts `workspace_agent_logs` to `UNLOGGED` (`000157`), transitions `subsystem` to `subsystems[]` (`000149`), adds `display_apps[]` (`000153`) and `api_version` (`000167`), creates `workspace_app_stats` (`000150`), and adds/refines a partial covering index on `workspace_agent_stats` (`000159`, `000161`).
3. **Database Encryption Key Management & External Auth (`000133`, `000154`, `000158`, `000163`):** Introduces `dbcrypt_keys` with FK-enforced `active_key_digest` references from `git_auth_links` and `user_links` (`000154`), then generalizes `git_auth_links` / `git_auth_providers` to `external_auth_links` / `external_auth_providers` (`000158`) with `oauth_extra` JSONB (`000163`).
4. **Template, Workspace Lifecycle, Dormancy, and Auto-Update Controls (`000124`, `000128`, `000131`, `000132`, `000134` to `000141`, `000144`, `000145`, `000151`, `000152`, `000155`, `000160`, `000162`, `000164` to `000166`):** Adds rich parameter nullability/ordering/ephemeral flags (`000124`, `000132`, `000135`, `000136`), user/workspace dormancy and autodelete TTLs (`000128`, `000131`, `000134`, `000140`, `000144`, `000145`, `000151`), autostop/restart requirements and autostart block bitmaps (`000139`, `000152`, `000165`), active-version enforcement and archiving (`000164`, `000166`), automatic updates (`000162`), `workspaces.last_used_at` UTC `timestamptz` conversion (`000155`), stored generated `provisioner_jobs.job_status` (`000160`), and `visible_users`-joined views (`template_with_users`, `workspace_build_with_user`, `template_version_with_user`, `000138`, `000141`).
5. **Auth & Group Identity (`000126`, `000147`, `000148`):** Adds `none` to `login_type` enum (`000126`), plus `groups.display_name` (`000147`) and `groups.source` (`user`/`oidc`, `000148`).

## Key Findings (Bugs, Reversibility, Constraints, Indexes, Locking, Security)

### 1. Trigger Bug: `tailnet_notify_client_change` Sends Zero Notifications on `DELETE` (BUG)
- In `tailnet_notify_client_change()`, lines 45-51 assign `var_client_id` and `var_coordinator_id` from `NEW` or `OLD`, but the subscription lookup query on lines 61-62 filters `WHERE subs.client_id = NEW.id AND subs.coordinator_id = NEW.coordinator_id` instead of using `var_client_id` and `var_coordinator_id` [E: coderd/database/migrations/000156_pg_coordinator_single_tailnet.up.sql:36-67 · tailnet_notify_client_change].
- On `DELETE`, `NEW.id` is `NULL`, so the `WHERE` predicate always yields empty `var_agent_ids` and no `pg_notify('tailnet_client_update', ...)` is emitted when a `tailnet_clients` row is deleted [E: coderd/database/migrations/000156_pg_coordinator_single_tailnet.up.sql:48-67 · tailnet_notify_client_change].
- Earlier/later triggers (`tailnet_notify_client_change` in `000130`, `tailnet_notify_agent_change` in `000130`, and `tailnet_notify_peer_change` in `000168`) check `IF (OLD IS NOT NULL)` before `IF (NEW IS NOT NULL)` and return early, meaning an `UPDATE` that mutates `agent_id` or `id` would only notify `OLD` [E: coderd/database/migrations/000130_ha_coordinator.up.sql:39-73 · tailnet_notify_client_change, tailnet_notify_agent_change] [E: coderd/database/migrations/000168_pg_coord_tailnet_v2_api.up.sql:20-33 · tailnet_notify_peer_change].

### 2. Broken Down Migration: `= NULL` Predicate Always Matches Zero Rows (BUG / REVERSIBILITY)
- `000124_validation_min_max_nullable.down.sql` executes `UPDATE template_version_parameters SET validation_min = 0 WHERE validation_min = NULL;` and the same for `validation_max = NULL` before calling `SET NOT NULL` [E: coderd/database/migrations/000124_validation_min_max_nullable.down.sql:1-4 · template_version_parameters].
- Because `= NULL` evaluates to `UNKNOWN` in SQL (requiring `IS NULL`), no `NULL` rows are updated and lines 3-4 fail with a `NOT NULL` violation whenever any parameter has a `NULL` min or max [E: coderd/database/migrations/000124_validation_min_max_nullable.down.sql:1-4 · template_version_parameters].

### 3. Non-Idempotent / Broken Rollback & Re-Apply Paths (REVERSIBILITY)
- **Missing `IF NOT EXISTS` on enum `ADD VALUE`:** `000149_agent_multiple_subsystems.up.sql` runs `ALTER TYPE workspace_agent_subsystem ADD VALUE 'exectrace';` without `IF NOT EXISTS`, while its down migration leaves `'exectrace'` in the enum; rolling back and re-applying `000149` fails with a duplicate enum label error [E: coderd/database/migrations/000149_agent_multiple_subsystems.up.sql:1-2 · workspace_agent_subsystem] [E: coderd/database/migrations/000149_agent_multiple_subsystems.down.sql:11-13 · workspace_agent_subsystem].
- **Schema drift on `000157` rollback and orphaned enum on apply:** `000157_workspace_agent_script.up.sql` drops `workspace_agents.startup_script_behavior` without dropping the `startup_script_behavior` enum type created in `000125`, and `000157.down.sql` re-adds `startup_script_behavior` as nullable `text` (not the enum) and re-adds all four other script columns and `workspace_agent_logs.source` without their prior `NOT NULL` or `DEFAULT` constraints [E: coderd/database/migrations/000157_workspace_agent_script.up.sql:27-31 · workspace_agents] [E: coderd/database/migrations/000157_workspace_agent_script.down.sql:4-15 · workspace_agents, workspace_agent_logs].
- **Lost index on `000156` rollback:** `000156.up.sql` drops `tailnet_clients.agent_id` (implicitly dropping `idx_tailnet_clients_agent` from `000130`), and `000156.down.sql` re-adds `agent_id` with nil UUIDs without recreating `idx_tailnet_clients_agent` [E: coderd/database/migrations/000130_ha_coordinator.up.sql:20 · idx_tailnet_clients_agent] [E: coderd/database/migrations/000156_pg_coordinator_single_tailnet.down.sql:1-16 · tailnet_clients].
- **Irreversible / lossy downs and stale comments:**
  - `000126_login_type_none.down.sql` and `000144_user_status_dormant.down.sql` claim the UP migrations use `IF NOT EXISTS`, even though both UP migrations were rewritten to recreate and swap the enum type (`new_logintype` / `new_user_status`), leaving `'none'` and `'dormant'` in place after rollback [E: coderd/database/migrations/000126_login_type_none.down.sql:1-2 · login_type] [E: coderd/database/migrations/000126_login_type_none.up.sql:6-31 · new_logintype] [E: coderd/database/migrations/000144_user_status_dormant.down.sql:1-3 · user_status] [E: coderd/database/migrations/000144_user_status_dormant.up.sql:1-14 · new_user_status].
  - `000133` and `000134` down migrations are no-ops because PostgreSQL cannot drop enum values (`resource_type.convert_login`, `build_reason.{autolock,failedstop,autodelete}`) [E: coderd/database/migrations/000133_oauth_convert_audit.down.sql:1 · resource_type] [E: coderd/database/migrations/000134_workspace_build_reason.down.sql:1 · build_reason].
  - `000142.down.sql` deletes all non-primary rows from `replicas` (`WHERE "primary" = false`) [E: coderd/database/migrations/000142_proxy_derp.down.sql:1-3 · replicas]; `000149.down.sql` truncates multi-element `subsystems[]` to `subsystems[1]` [E: coderd/database/migrations/000149_agent_multiple_subsystems.down.sql:6 · workspace_agents]; `000135.down.sql` cannot restore dropped `legacy_variable_name` values [E: coderd/database/migrations/000135_drop_rich_parameter_legacy_variable.down.sql:1-3 · template_version_parameters].
  - `000125.down.sql` column comment on `login_before_ready` contradicts its own `CASE` mapping and `000125.up.sql` (`TRUE` maps to `'non-blocking'`, which allows login before ready rather than delaying logins) [E: coderd/database/migrations/000125_rename_login_before_ready_to_startup_script_behavior.down.sql:3-8 · workspace_agents.login_before_ready] [E: coderd/database/migrations/000125_rename_login_before_ready_to_startup_script_behavior.up.sql:4-8 · workspace_agents.startup_script_behavior].

### 4. Constraints, Keys, and Referential Integrity Gaps
- **`workspace_agent_scripts` lacks PK, FK to log source, and index:** `workspace_agent_scripts` defines no primary key, no index on `workspace_agent_id`, and no foreign key connecting `(workspace_agent_id, log_source_id)` to `workspace_agent_log_sources(workspace_agent_id, id)` [E: coderd/database/migrations/000157_workspace_agent_script.up.sql:10-21 · workspace_agent_scripts].
- **`workspace_app_stats` FKs lack `ON DELETE CASCADE`:** `user_id`, `workspace_id`, and `agent_id` reference `users(id)`, `workspaces(id)`, and `workspace_agents(id)` with default `NO ACTION`, which blocks hard deletion of parent rows unless stats are purged first [E: coderd/database/migrations/000150_workspace_app_stats.up.sql:3-5 · workspace_app_stats].
- **Nullable array columns:** `workspace_agents.subsystems` (`000149`) and `workspace_agents.display_apps` (`000153`) specify `DEFAULT` values without `NOT NULL`, permitting explicit `NULL` inserts [E: coderd/database/migrations/000149_agent_multiple_subsystems.up.sql:6 · workspace_agents.subsystems] [E: coderd/database/migrations/000153_agent_default_apps.up.sql:2 · workspace_agents.display_apps].
- **Intentional orphan tolerance in tailnet tables:** `tailnet_client_subscriptions` omits FKs to `tailnet_clients` and `tailnet_agents`, and `tailnet_tunnels` omits FKs to `tailnet_peers`, relying on `coordinator_id ON DELETE CASCADE` for garbage collection when a coordinator exits [E: coderd/database/migrations/000156_pg_coordinator_single_tailnet.up.sql:1-15 · tailnet_client_subscriptions] [E: coderd/database/migrations/000168_pg_coord_tailnet_v2_api.up.sql:40-49 · tailnet_tunnels].
- **Database encryption key safety gate (SECURITY):** `dbcrypt_keys` links `git_auth_links` and `user_links` token key IDs to `dbcrypt_keys(active_key_digest)` (`UNIQUE`, default `NO ACTION`), preventing key revocation while tokens remain encrypted with that key, and `000154.down.sql` uses a `DO $$` guard block to abort rollback with `RAISE EXCEPTION` if any encrypted token references remain [E: coderd/database/migrations/000154_dbcrypt_key_ids.up.sql:1-30 · dbcrypt_keys] [E: coderd/database/migrations/000154_dbcrypt_key_ids.down.sql:7-26 · dbcrypt_keys].

### 5. Indexing, Table Rewrites, and Locking Hazards
- **Full table rewrites under `ACCESS EXCLUSIVE` lock:**
  - `000157.up.sql` runs `ALTER TABLE workspace_agent_logs SET UNLOGGED`, which rewrites the table, truncates data on crash, and prevents reads on physical streaming standbys [E: coderd/database/migrations/000157_workspace_agent_script.up.sql:33-34 · workspace_agent_logs].
  - `000160.up.sql` adds `provisioner_jobs.job_status` as `GENERATED ALWAYS AS (...) STORED`, triggering a full table rewrite of `provisioner_jobs`; note also its `WHEN error != ''` check assumes non-null `error`, and enum value `'unknown'` is declared but never emitted by the `CASE` expression [E: coderd/database/migrations/000160_provisioner_job_status.up.sql:1-31 · provisioner_jobs.job_status].
  - `000126.up.sql` and `000144.up.sql` alter enum column types via `USING (...::text::new_type)` across `users`, `api_keys`, and `user_links` (rewriting those tables and rebuilding `idx_api_key_name`) [E: coderd/database/migrations/000126_login_type_none.up.sql:15-28 · users, api_keys, user_links] [E: coderd/database/migrations/000144_user_status_dormant.up.sql:8-11 · users].
  - `000155.up.sql` converts `workspaces.last_used_at` from `timestamp` to `timestamptz` with `USING last_used_at::timestamp AT TIME ZONE 'UTC'` [E: coderd/database/migrations/000155_workspaces_last_used_at_timestamptz.up.sql:1-6 · workspaces.last_used_at].
- **Blocking index DDL on large stats table:** Both `000159.up.sql` and `000161.up.sql` execute `CREATE INDEX` / `DROP INDEX` without `CONCURRENTLY` on `workspace_agent_stats` (`000161` replaces `(template_id, created_at DESC, user_id)` with `(template_id, created_at, user_id) INCLUDE (...)` for index-only insights scans) [E: coderd/database/migrations/000159_workspace_agent_stats_template_id_created_at_user_id_idx.up.sql:1 · workspace_agent_stats_template_id_created_at_user_id_idx] [E: coderd/database/migrations/000161_workspace_agent_stats_template_id_created_at_user_id_include_sessions.up.sql:1-3 · workspace_agent_stats_template_id_created_at_user_id_idx].
- **View maintenance churn from `SELECT *`:** `template_with_users` (`000138`) and `template_version_with_user` (`000141`) select `templates.*` / `template_versions.*`, forcing repeated `DROP VIEW` / `CREATE VIEW` cycles in `000139`, `000151`, `000152`, `000158`, `000164`, `000165`, and `000166` [E: coderd/database/migrations/000138_join_users.up.sql:12-24 · template_with_users] [E: coderd/database/migrations/000141_join_users_build_version.up.sql:20-32 · template_version_with_user].

---

## Part 8 of 23 (90 FULL files, 901 lines)

- **Module:** `coderd-database` (`coderd/database/migrations/`)
- **Pinned Source:** `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d`
- **Shard Scope:** 90 FULL files (45 migration pairs: `000169` through `000213`), 901 total lines, 901 lines read.

## Shard Summary

This migration window (`000169` to `000213`) captures five major schema transitions in `coderd`:

1. **Multi-organization foundations (`000193`, `000198`, `000200`, `000201`, `000210`):** Introduces `organizations.is_default` with a single-default partial unique index, seeds `'first-organization'` and its `'Everyone'` group (with `group.id = organization.id`), scopes `provisioner_daemons` to `organization_id` (NOT NULL FK cascade), and enforces unique organization names (`organizations_name`).
2. **OAuth2 Provider subsystem (`000182`, `000195`, `000197`):** Adds `oauth2_provider_apps`, `oauth2_provider_app_secrets`, `oauth2_provider_app_codes`, and `oauth2_provider_app_tokens`; adds an `AFTER DELETE` trigger to revoke linked `api_keys`; extends `login_type` enum with `'oauth2_provider_app'` and `resource_type` enum with `'oauth2_provider_app'` and `'oauth2_provider_app_secret'`; migrates app secrets to salted `secret_prefix` lookups.
3. **Templates, views, usage analytics, and workspace tags (`000169`, `000180`, `000190`, `000191`, `000196`, `000202`, `000203`, `000211`):** Evolves `templates` with `deprecated`, `use_max_ttl` (later removed along with `max_ttl` in `000202`), `activity_bump`, and `max_port_sharing_level` (rebuilding `template_with_users` 5 times). Converts `template_versions.external_auth_providers` from `text[]` to NOT NULL `jsonb` (rebuilding `template_version_with_user`), adds `template_usage_stats` and `template_version_workspace_tags`.
4. **Users, identity links, and custom RBAC (`000171`, `000175`, `000176`, `000185`, `000194`, `000205`, `000209`, `000212`):** Adds `user_links.debug_context`, `users.theme_preference`, `users.name`, and NOT NULL on `users.avatar_url`; extends soft-delete trigger cleanup to `user_links` and blocks inserting links for soft-deleted users; deduplicates and enforces unique non-empty `(linked_id, login_type)`; introduces `custom_roles` and nullable `custom_roles.organization_id`.
5. **Provisioner daemons, port sharing, UI ordering, scanning, indexes, and banners (`000170`, `000172`, `000173`, `000174`, `000177`, `000178`, `000179`, `000181`, `000183`, `000184`, `000186`, `000187`, `000188`, `000189`, `000191`, `000192`, `000199`, `000204`, `000206`, `000207`, `000208`, `000213`):** Tracks proxy/daemon versions, `last_seen_at`, and `api_version` (with `'1.0'`/`'v1.0'` churn in `000183`/`000184`); fixes NULL-owner uniqueness on provisioner daemons; adds `workspace_agent_port_share` + `port_share_protocol`, `jfrog_xray_scans`, `workspaces.favorite`, `display_order` across agents/apps/metadata, FK and hash indexes (`workspace_agent_scripts`, `tailnet_tunnels`), and widens/renames banner keys in `site_configs`.

## Findings: Bugs, Reversibility, Constraints, Indexes, and Security

### Bugs and Edge Cases
- **PL/pgSQL `OLD.id` crash hazard on `INSERT` of soft-deleted user (`000194`):** `trigger_update_users` fires `AFTER INSERT OR UPDATE ON users FOR EACH ROW WHEN (NEW.deleted = true)`, yet `delete_deleted_user_resources()` references `OLD.id` in both `DELETE` statements (`WHERE user_id = OLD.id`) [E: coderd/database/migrations/000194_trigger_delete_user_user_link.up.sql:L17-L44 · delete_deleted_user_resources]. In PostgreSQL, referencing `OLD` in an `INSERT` trigger raises `record "old" is not assigned yet`. The down migration restores the same pattern in `delete_deleted_user_api_keys()` [E: coderd/database/migrations/000194_trigger_delete_user_user_link.down.sql:L8-L26 · delete_deleted_user_api_keys]. Using `NEW.id` avoids the crash.
- **Duplicate unique index on `template_usage_stats` primary key (`000203`):** `template_usage_stats` defines `PRIMARY KEY (start_time, template_id, user_id)` (which automatically creates a unique B-tree index) and then explicitly creates an identical `CREATE UNIQUE INDEX ON template_usage_stats (start_time, template_id, user_id)` [E: coderd/database/migrations/000203_template_usage_stats.up.sql:L15-L35 · template_usage_stats_start_time_template_id_user_id_idx], causing redundant write amplification and storage overhead.
- **PostgreSQL 1-based `substr` off-by-one and non-CSPRNG backfill (`000195`):** `oauth2_provider_app_secrets.secret_prefix` backfill uses `substr(md5(random()::text), 0, 10)::bytea` [E: coderd/database/migrations/000195_oauth2_provider_codes.up.sql:L88-L90 · oauth2_provider_app_secrets.secret_prefix]. Because PostgreSQL `substr` is 1-indexed, starting at `0` with length `10` returns only 9 bytes (not 10), and `md5(random()::text)` is non-cryptographic (mitigated by the comment noting OAuth2 was dev-mode-only at the time).
- **NULL-key uniqueness gap between `000178` and `000181`:** `000178` creates `idx_provisioner_daemons_name_owner_key` on `(name, lower((tags->>'owner')::text))` [E: coderd/database/migrations/000178_provisioner_daemon_idx_owner.up.sql:L4-L6 · idx_provisioner_daemons_name_owner_key], which allows duplicate daemon names whenever `tags->>'owner'` is NULL. `000181` fixes this via `LOWER(COALESCE(tags->>'owner', '')::text)` [E: coderd/database/migrations/000181_coalesce_provisioner_daemon_idx_owner.up.sql:L3-L5 · idx_provisioner_daemons_name_owner_key], though upgrading from `000178` can fail if NULL-owner duplicates accumulated before `000181`.
- **Empty JSON array reverts to NULL in `000196` down migration:** `revert_migrate_external_auth_providers_to_jsonb` checks `jsonb_typeof($1) = 'null'` to return `'{}'`, but for `'[]'::jsonb`, `jsonb_array_elements('[]')` yields 0 rows so `array_agg` produces `NULL` rather than `'{}'::text[]` [E: coderd/database/migrations/000196_external_auth_providers_jsonb.down.sql:L7-L25 · revert_migrate_external_auth_providers_to_jsonb].
- **Reversible no-op churn (`000183` / `000184`):** `000183` prefixes `provisioner_daemons.api_version` default and values from `'1.0'` to `'v1.0'` [E: coderd/database/migrations/000183_provisionerd_api_version_prefix.up.sql:L1-L5 · provisioner_daemons.api_version], and `000184` immediately reverts `'v1.0'` back to `'1.0'` [E: coderd/database/migrations/000184_provisionerd_api_version_rm_prefix.up.sql:L1-L5 · provisioner_daemons.api_version].

### Constraints, Referential Integrity, and Indexing
- **Missing FK and index on `custom_roles.organization_id` (`000212`):** `custom_roles.organization_id` is added as a bare nullable `uuid` without `REFERENCES organizations(id)` or a supporting index [E: coderd/database/migrations/000212_custom_role_orgs.up.sql:L1-L5 · custom_roles.organization_id]. Deleting an organization will not cascade or block orphaned custom roles.
- **No foreign keys on `template_usage_stats` (`000203`):** `template_id` and `user_id` have no `REFERENCES` constraints [E: coderd/database/migrations/000203_template_usage_stats.up.sql:L1-L16 · template_usage_stats] (likely intentional to retain historical usage metrics after template/user deletion).
- **No explicit primary key on `template_version_workspace_tags` (`000211`):** Declares `unique (template_version_id, key)` instead of `PRIMARY KEY (template_version_id, key)` [E: coderd/database/migrations/000211_workspace_tags.up.sql:L1-L6 · template_version_workspace_tags], leaving the table without a PK (affecting logical replication identity if enabled).
- **Case-sensitive uniqueness on `organizations.name` (`000210`):** Adds `UNIQUE (name)` without pre-migration deduplication or case-folding [E: coderd/database/migrations/000210_unique_org_name.up.sql:L1-L2 · organizations_name], contrasting with `custom_roles` which enforces `UNIQUE INDEX idx_custom_roles_name_lower` on `lower(name)` [E: coderd/database/migrations/000209_custom_roles.up.sql:L25-L25 · idx_custom_roles_name_lower].
- **Unfiltered table rewrite on `user_links` (`000205`):** `UPDATE ONLY user_links AS out SET linked_id = CASE ... END` omits a `WHERE` clause [E: coderd/database/migrations/000205_unique_linked_id.up.sql:L7-L18 · user_links], rewriting every row in `user_links` and firing `trigger_upsert_user_links` per row, followed by a blocking `CREATE UNIQUE INDEX` (not `CONCURRENTLY`) [E: coderd/database/migrations/000205_unique_linked_id.up.sql:L21-L21 · user_links_linked_id_login_type_idx].
- **Multi-table locking enum swap (`000195`):** Replacing `login_type` with `new_logintype` rewrites `users`, `api_keys`, and `user_links` under `ACCESS EXCLUSIVE` locks and drops/recreates `idx_api_key_name` [E: coderd/database/migrations/000195_oauth2_provider_codes.up.sql:L50-L76 · new_logintype].
- **Hash indexes for UUID equality (`000206`):** `tailnet_tunnels` uses PostgreSQL `hash` indexes on `src_id` and `dst_id` (`idx_tailnet_tunnels_src_id`, `idx_tailnet_tunnels_dst_id`) specifically optimized for UUID equality lookups [E: coderd/database/migrations/000206_add_tailnet_tunnels_indexes.up.sql:L1-L3 · idx_tailnet_tunnels_src_id].
- **Implicit default-org dependency (`000200`, `000201`):** Both `000200` (backfilling `provisioner_daemons.organization_id` then `SET NOT NULL`) and `000201` (seeding `'Everyone'` group) assume `SELECT id FROM organizations WHERE is_default = true LIMIT 1` returns non-NULL [E: coderd/database/migrations/000200_org_provisioners.up.sql:L7-L14 · provisioner_daemons.organization_id], [E: coderd/database/migrations/000201_ensure_default_everyone_group.up.sql:L2-L11 · groups]; this relies on `000193` and `000198` having run first.

### Migration Reversibility Hazards
- **Destructive banner rollback (`000208`):** `000208` down runs `delete from site_configs where key = 'notification_banners'` [E: coderd/database/migrations/000208_notification_banners.down.sql:L1-L1 · site_configs], permanently erasing the `service_banner` setting that `up` migrated rather than unwrapping the JSON array.
- **Asymmetric OAuth2 rollback and stale comment (`000195`):** `000195` down drops `oauth2_provider_app_tokens`/`codes` and the trigger, relaxes `secret_prefix` constraints without dropping the column, does not restore `oauth2_provider_app_secrets_app_id_hashed_secret_key`, and contains a stale comment claiming `up` uses `IF NOT EXISTS` on `login_type` [E: coderd/database/migrations/000195_oauth2_provider_codes.down.sql:L7-L18 · oauth2_provider_app_secrets].
- **Potentially failing rollbacks on data growth (`000178`, `000207`):** `000207` down narrows `site_configs.value` from `text` back to `varchar(8192)` [E: coderd/database/migrations/000207_site_configs_text.down.sql:L1-L1 · site_configs.value] (fails if any value > 8192 chars); `000178` down restores `UNIQUE (name)` on `provisioner_daemons` [E: coderd/database/migrations/000178_provisioner_daemon_idx_owner.down.sql:L3-L4 · provisioner_daemons_name_key] (fails if multiple owners share a daemon name).
- **Lossy/irreversible data rollbacks (`000177`, `000194`, `000196`, `000202`, `000205`):** Dropping `provisioner_daemons.updated_at` (`000177`), deleting soft-deleted users' `user_links` (`000194`), dropping `optional` flags on `external_auth_providers` downgrade (`000196`), dropping `templates.max_ttl`/`use_max_ttl` (`000202`), and blanking duplicate `user_links.linked_id` (`000205`) cannot restore original row values on rollback.
- **Intentional no-op down migrations (`000172`, `000197`, `000198`, `000201`):** Enum additions (`resource_type`) cannot be dropped in PostgreSQL (`000172`, `000197`), and seeded default org (`000198`) and `'Everyone'` group (`000201`) are preserved on downgrade to avoid destructive data loss.

### Security Observations
- **OIDC claims persisted in database (`000171`):** `user_links.debug_context` stores `id_token` and `userinfo` claims in JSONB [E: coderd/database/migrations/000171_oidc_debug_claims.up.sql:L1-L2 · user_links.debug_context], introducing sensitive PII/claim storage at rest that requires strict RBAC redaction and cleanup on user deletion (addressed by `000194` soft-delete trigger).
- **OAuth2 secret hashing and token-to-API-key revocation (`000182`, `000195`):** Secrets and refresh tokens are stored as `bytea` hashes (`hashed_secret`, `refresh_hash`) with only a tail `display_secret` in plaintext [E: coderd/database/migrations/000182_oauth2_provider.up.sql:L14-L25 · oauth2_provider_app_secrets]. Deleting an `oauth2_provider_app_tokens` row (directly or via `ON DELETE CASCADE` from `oauth2_provider_apps` / `oauth2_provider_app_secrets`) invokes `delete_deleted_oauth2_provider_app_token_api_key()` to immediately delete the backing `api_keys` row [E: coderd/database/migrations/000195_oauth2_provider_codes.up.sql:L29-L44 · trigger_delete_oauth2_provider_app_token].
- **Soft-deleted user credential hygiene (`000194`):** Soft-deleting a user purges both `api_keys` and `user_links`, and `trigger_upsert_user_links` enforces an invariant preventing re-linking a soft-deleted user [E: coderd/database/migrations/000194_trigger_delete_user_user_link.up.sql:L48-L66 · insert_user_links_fail_if_user_deleted].

---

## Part 9 of 23 (90 FULL files, 838 lines)

## Summary & Key Findings

This shard covers 90 SQL migration files (45 up/down pairs, 838 total lines) spanning migrations `000214` through `000258` under `coderd/database/migrations/`. Major functional domains introduced or altered in this range are organization-scoped custom RBAC roles, the notification subsystem (templates, message queue, preferences, deduplication, report generator logs), provisioner keys and daemon scoping, group membership views and triggers, provisioner job and workspace agent script timings, encrypted `crypto_keys`, and user OTP password-reset columns.

### Schema, Index, and Table-Rewrite Risks

1. **Missing primary key and NULL-duplicate bug on `custom_roles`**: `000243_custom_role_pkey_fix.up.sql` drops `custom_roles_pkey` and adds `UNIQUE (name, organization_id)` without defining a replacement primary key `[E: coderd/database/migrations/000243_custom_role_pkey_fix.up.sql:L1-L6 · custom_roles_unique_key]`. Because PostgreSQL treats `NULL` values as distinct in standard `UNIQUE` constraints (without `NULLS NOT DISTINCT`), multiple site-wide custom roles with the same `name` and `organization_id IS NULL` are allowed. Rollback fails if two organizations define the same role name `[E: coderd/database/migrations/000243_custom_role_pkey_fix.down.sql:L1-L5 · custom_roles_pkey]`.
2. **Non-unique index despite uniqueness comment and volatile-default table rewrite on `custom_roles`**: `000218_org_custom_role_audit.up.sql` adds `id uuid DEFAULT gen_random_uuid() NOT NULL` (volatile default triggers a full table rewrite under an `ACCESS EXCLUSIVE` lock) and comments `-- Ensure unique uuids.`, yet creates a non-unique `CREATE INDEX idx_custom_roles_id` instead of `CREATE UNIQUE INDEX` `[E: coderd/database/migrations/000218_org_custom_role_audit.up.sql:L3-L7 · idx_custom_roles_id]`.
3. **Unindexed FK and NULL-to-zero distortion on `provisioner_job_timings` / `provisioner_job_stats`**: `provisioner_job_timings` has no primary key and no index on `job_id` despite `REFERENCES provisioner_jobs (id) ON DELETE CASCADE` and being joined on `pjt.job_id = pj.id` in `provisioner_job_stats`, forcing sequential scans on deletes and view queries `[E: coderd/database/migrations/000246_provisioner_job_timings.up.sql:L8-L17 · provisioner_job_timings]`. In `provisioner_job_stats`, `GREATEST(EXTRACT(EPOCH FROM ...), 0)` converts `NULL` intervals (unexecuted stages or non-canceled jobs) into `0` instead of preserving `NULL` `[E: coderd/database/migrations/000246_provisioner_job_timings.up.sql:L27-L45 · provisioner_job_stats]`.
4. **Volatile-default table rewrite and wrong `COMMENT ON TYPE` target in `000257`**: Adding `id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid()` to `workspace_agent_scripts` rewrites the table under an `ACCESS EXCLUSIVE` lock `[E: coderd/database/migrations/000257_workspace_agent_script_timings.up.sql:L1-L1 · workspace_agent_scripts]`. Line 31 runs `COMMENT ON TYPE workspace_agent_script_timings` instead of `COMMENT ON TABLE`, attaching the comment to the implicit composite row type rather than the table `[E: coderd/database/migrations/000257_workspace_agent_script_timings.up.sql:L20-L31 · workspace_agent_script_timings]`.
5. **Unindexed foreign keys and nullable counter on `notification_messages`**: `notification_messages` only indexes `status`; it has no indexes on `user_id`, `notification_template_id`, `leased_until`, or `next_retry_after`, and `attempt_count int DEFAULT 0` is missing `NOT NULL` `[E: coderd/database/migrations/000221_notifications.up.sql:L29-L50 · notification_messages]`.
6. **Missing foreign key on `notification_report_generator_logs`**: `notification_template_id` is the primary key but has no `FOREIGN KEY` referencing `notification_templates (id)`, allowing orphaned log rows if templates are deleted `[E: coderd/database/migrations/000253_email_reports.up.sql:L22-L28 · notification_report_generator_logs]`.
7. **Null-failure risk on `workspace_agent_scripts.display_name` backfill**: `000256` updates `display_name` from `workspace_agent_log_sources` and then enforces `SET NOT NULL`; any script row lacking a matching `log_source_id` will cause the migration to fail `[E: coderd/database/migrations/000256_add_display_name_to_workspace_agent_scripts.up.sql:L1-L8 · workspace_agent_scripts]`.

### Security & Privacy Issues

8. **Password hash exposed in `group_members_expanded` view**: `000242_group_members_view.up.sql` projects `users.hashed_password AS user_hashed_password` in a general group-membership view, unnecessarily exposing credential hashes to consumers selecting from the view `[E: coderd/database/migrations/000242_group_members_view.up.sql:L1-L38 · group_members_expanded]`.
9. **Provisioner key secret storage and `crypto_keys` encryption linkage**: `provisioner_keys` stores `hashed_secret bytea NOT NULL` (never raw secrets) `[E: coderd/database/migrations/000227_provisioner_keys.up.sql:L1-L9 · provisioner_keys]`, while seeded built-in keys store empty `''::bytea` `[E: coderd/database/migrations/000250_built_in_psk_provisioner_keys.up.sql:L1-L3 · provisioner_keys]`. `crypto_keys` links `secret_key_id` to `dbcrypt_keys(active_key_digest)` with default `NO ACTION` delete semantics `[E: coderd/database/migrations/000251_crypto_keys.up.sql:L7-L15 · crypto_keys]`. `users` OTP fields enforce paired nullability via `CHECK` constraint `one_time_passcode_set` `[E: coderd/database/migrations/000258_add_otp_reset_to_user.up.sql:L1-L13 · one_time_passcode_set]`.

### Trigger & Deduplication Risks

10. **Org-wide write amplification in `remove_organization_member_role` trigger**: Deleting a custom role executes `UPDATE organization_members SET roles = array_remove(roles, OLD.name) WHERE organization_members.organization_id = OLD.organization_id` without `AND OLD.name = ANY(roles)`, rewriting and locking every member row in the organization even when they do not hold the role; site-wide roles (`OLD.organization_id IS NULL`) are left unhandled (`TODO`) `[E: coderd/database/migrations/000241_delete_user_roles.up.sql:L5-L29 · remove_organization_member_role]`.
11. **Trigger exception mismatch in `inhibit_enqueue_if_disabled`**: `000238` adds `'inhibited'` to `notification_message_status`, but `inhibit_enqueue_if_disabled()` raises a generic `RAISE EXCEPTION` (`P0001`) on `BEFORE INSERT` instead of setting status or specifying a structured error code `[E: coderd/database/migrations/000238_notification_preferences.up.sql:L24-L49 · inhibit_enqueue_if_disabled]`.
12. **Deduplication hash recomputed on every `UPDATE` and unbackfilled**: `compute_notification_message_dedupe_hash` runs on `BEFORE INSERT OR UPDATE` (recomputing MD5 on status/lease updates), leaves pre-existing rows with `NULL` `dedupe_hash`, creates an unnamed unique index, and uses `CONCAT_WS(':', ...)` which skips `NULL` fields (allowing delimiter ambiguity when `targets` is `NULL` vs empty) `[E: coderd/database/migrations/000245_notifications_dedupe.up.sql:L2-L33 · compute_notification_message_dedupe_hash]`.

### Rollback, Data Loss, and Template Bugs

13. **Over-broad rollback deletion in `000250`**: `000250_built_in_psk_provisioner_keys.down.sql` deletes `provisioner_keys` by `name = 'built-in'`, `'psk'`, and `'user-auth'` across all organizations instead of matching the three seeded UUIDs (`00000000-0000-0000-0000-000000000001` through `...003`), risking deletion of customer-created keys with those names in non-default organizations `[E: coderd/database/migrations/000250_built_in_psk_provisioner_keys.down.sql:L1-L5 · provisioner_keys]`. Up migration also unconditionally assigns all pre-existing `provisioner_daemons` to the `built-in` key UUID `[E: coderd/database/migrations/000250_built_in_psk_provisioner_keys.up.sql:L5-L6 · provisioner_daemons]`.
14. **Destructive wipes, empty rollbacks, and rollback-failing constraints**: `000214` wipes `custom_roles.org_permissions` `[E: coderd/database/migrations/000214_org_custom_role_array.up.sql:L4-L4 · custom_roles]`; `000215` wipes `organization_members.roles` with no restore on down `[E: coderd/database/migrations/000215_scoped_org_db_roles.up.sql:L3-L7 · organization_members]`; `000220` and `000232` have empty `.down.sql` files `[E: coderd/database/migrations/000220_audit_org_member.down.sql:L0-L0 · resource_type]` `[E: coderd/database/migrations/000232_update_dormancy_notification_template.down.sql:L0-L0 · notification_templates]`; `000239` down recreates a stricter global unique index on `provisioner_daemons` that fails if two organizations share a daemon name `[E: coderd/database/migrations/000239_provisioner_daemon_org_constraint.down.sql:L1-L5 · idx_provisioner_daemons_name_owner_key]`; `000240` down reverts `body_template` but forgets to revert `name` capitalization `[E: coderd/database/migrations/000240_notification_workspace_updated_version_message.down.sql:L1-L4 · notification_templates]`. Enum additions in `000218`, `000220`, `000223`, and `000238` are irreversible in PostgreSQL.
15. **Escaped newline and Go template syntax defects in seeded templates**: `000226` inserts `\n\Automatic` (missing `n` in `\n`) which remains unfixed in this shard `[E: coderd/database/migrations/000226_notifications_autobuild_failed.up.sql:L1-L9 · notification_templates]`. Similar defects were seeded and patched later in this shard: `\n\Your` (`000228` fixed by `000240`), stray `{{end}}` (`000229` fixed by `000232`), `@{{.UserName}}` vs `@{{.UserUsername}}` (`000230`), `\n\New` (`000233` fixed by `000234`), wrong group `'Workspace Events'` (`000233` fixed by `000235`), and int vs float comparison `1` vs `1.0` (`000253` fixed by `000254`).

---

## Part 10 of 23 (90 FULL files, 1538 lines)

## Summary & Key Findings

This shard covers 90 SQL migration files (migrations `000259` through `000303`, `.up.sql` and `.down.sql`, 1,538 total lines) spanning notification template refinements and inbox delivery, workspace/template view expansions, autostart `next_start_at` tracking, crypto key feature splitting, user status history triggers, template parameter presets, agent resource monitors, organization soft delete protection, user config extraction, workspace app audit sessions, and devcontainers.

### Bugs & Trigger Defects

1. **NULL-unsafe predicate and recursive self-UPDATE in `workspaces.next_start_at` trigger**: `nullify_next_start_at_on_workspace_autostart_modification` compares `NEW.autostart_schedule <> OLD.autostart_schedule AND NEW.next_start_at = OLD.next_start_at` using `<>` and `=` instead of `IS DISTINCT FROM` / `IS NOT DISTINCT FROM` [E: coderd/database/migrations/000278_workspace_next_start_at.up.sql:L6-L28 · nullify_next_start_at_on_workspace_autostart_modification]. When `autostart_schedule` transitions to or from `NULL`, the comparison evaluates to `UNKNOWN` and fails to clear a stale `next_start_at`. Additionally, running as `AFTER UPDATE` and issuing `UPDATE workspaces SET next_start_at = NULL WHERE id = NEW.id` causes an extra row write and recursive trigger firing instead of mutating `NEW.next_start_at` in a `BEFORE UPDATE` trigger [E: coderd/database/migrations/000278_workspace_next_start_at.up.sql:L17-L28 · trigger_nullify_next_start_at_on_workspace_autostart_modification].
2. **Rollback copy-paste bug corrupts `WorkspaceAutoBuildFailed` template**: In `000262`, rolling back sets `body_template` for `WorkspaceAutoBuildFailed` (`381df2a9-c0c0-4749-420f-80a9280c66f9`) to the `WorkspaceDeleted` message ("Your workspace ... was deleted") [E: coderd/database/migrations/000262_improve_notification_templates.down.sql:L51-L61 · notification_templates], contradicting the forward migration [E: coderd/database/migrations/000262_improve_notification_templates.up.sql:L80-L88 · notification_templates]. Line 27 of the same down migration also contains a typo escape `\n\New` instead of `\n\nNew` [E: coderd/database/migrations/000262_improve_notification_templates.down.sql:L25-L29 · notification_templates].
3. **Duplicate 7-column unique B-tree index and B-tree row-size DoS risk on `workspace_app_audit_sessions`**: `000301` declares both an inline `UNIQUE (agent_id, app_id, user_id, ip, user_agent, slug_or_port, status_code)` constraint and an identical explicit `CREATE UNIQUE INDEX workspace_app_audit_sessions_unique_index` on the exact same 7 columns, doubling index write amplification [E: coderd/database/migrations/000301_add_workspace_app_audit_sessions.up.sql:L17-L31 · workspace_app_audit_sessions_unique_index]. Including unbounded `user_agent TEXT` and `slug_or_port TEXT` in B-tree indexes also allows oversized HTTP `User-Agent` headers to exceed PostgreSQL's ~2,704-byte B-tree entry limit and fail audit-session inserts [E: coderd/database/migrations/000301_add_workspace_app_audit_sessions.up.sql:L7-L31 · workspace_app_audit_sessions]. Furthermore, `CREATE UNLOGGED TABLE` means rows vanish on crash recovery and are unreadable on physical standbys [E: coderd/database/migrations/000301_add_workspace_app_audit_sessions.up.sql:L3-L18 · workspace_app_audit_sessions].
4. **Organization soft-delete trigger gaps and TOCTOU race**: `protect_deleting_organizations()` checks child counts via non-locking `SELECT count(*)` in a `BEFORE UPDATE` trigger, allowing concurrent inserts of workspaces, templates, groups, members, or provisioner keys under Read Committed isolation [E: coderd/database/migrations/000296_organization_soft_delete.up.sql:L12-L85 · protect_deleting_organizations]. It also does not block soft-deleting the default organization (`OLD.is_default = true`), assumes any single remaining group is the Everyone group (`group_count > 1`) without checking `groups.id = OLD.id`, and does not check `custom_roles` or `provisioner_daemons` [E: coderd/database/migrations/000296_organization_soft_delete.up.sql:L36-L75 · protect_deleting_organizations].
5. **`user_status_changes` trigger edge cases and missing FK cascades/indexes**: `record_user_status_change()` fires `AFTER INSERT OR UPDATE ON users` and checks `IF OLD.deleted = FALSE AND NEW.deleted = TRUE` without guarding `TG_OP = 'UPDATE'` (missing rows inserted directly with `deleted = TRUE`), records `NEW.updated_at` on `INSERT` whereas the backfill used `created_at`, and excludes already-deleted users from `user_status_changes` backfill [E: coderd/database/migrations/000283_user_status_changes.up.sql:L12-L75 · record_user_status_change]. Both `user_status_changes.user_id` and `user_deleted.user_id` reference `users(id)` with no `ON DELETE CASCADE` (blocking hard deletes of `users`) and no index on `user_id` [E: coderd/database/migrations/000283_user_status_changes.up.sql:L1-L32 · user_status_changes].

### Indexing, Foreign Key, Table Rewrite & Locking Risks

6. **Missing primary key and unindexed cascading FK on `workspace_modules`**: `workspace_modules` declares `id uuid NOT NULL` with no `PRIMARY KEY` or `UNIQUE` constraint and defines `job_id REFERENCES provisioner_jobs(id) ON DELETE CASCADE` with no index on `job_id`, forcing sequential scans on `provisioner_jobs` deletes [E: coderd/database/migrations/000276_workspace_modules.up.sql:L6-L16 · workspace_modules].
7. **Unindexed foreign keys and missing uniqueness constraints on template parameter presets**: `template_version_presets.template_version_id`, `template_version_preset_parameters.template_version_preset_id`, and `workspace_builds.template_version_preset_id` all declare foreign keys (`ON DELETE CASCADE` / `ON DELETE SET NULL`) without indexes; deleting a preset cascades an unindexed scan over `workspace_builds` [E: coderd/database/migrations/000291_workspace_parameter_presets.up.sql:L1-L26 · workspace_builds_template_version_preset_id_fkey]. Neither table enforces unique preset or parameter names per parent [E: coderd/database/migrations/000291_workspace_parameter_presets.up.sql:L1-L17 · template_version_presets].
8. **Blocking non-CONCURRENT indexes and full-table rewrites**:
   - `CREATE INDEX idx_provisioner_jobs_status ON provisioner_jobs USING btree (job_status)` takes a `SHARE` lock blocking all writes on high-churn `provisioner_jobs` and indexes low-cardinality historical terminal statuses instead of using a partial index [E: coderd/database/migrations/000298_provisioner_jobs_status_idx.up.sql:L1-L1 · idx_provisioner_jobs_status].
   - `workspace_next_start_at_idx` and `workspace_template_id_idx` are built non-concurrently on `workspaces` [E: coderd/database/migrations/000278_workspace_next_start_at.up.sql:L3-L4 · workspace_next_start_at_idx].
   - `000271` destructively deletes `crypto_keys WHERE feature = 'workspace_apps'` (invalidating active workspace app keys on upgrade) and rewrites `crypto_keys` via `ALTER COLUMN feature TYPE new_crypto_key_feature` [E: coderd/database/migrations/000271_cryptokey_features.up.sql:L9-L18 · crypto_key_feature].
   - `000287` runs an unfiltered `UPDATE templates SET group_acl = replace(...), user_acl = replace(...)` rewriting every row in `templates`, and relies on fragile text replacement of canonical `jsonb::text` formatting [E: coderd/database/migrations/000287_template_read_to_use.up.sql:L5-L12 · templates].
   - `000302` rewrites `workspace_app_audit_sessions` under `ACCESS EXCLUSIVE` lock by adding `id UUID PRIMARY KEY DEFAULT gen_random_uuid()` [E: coderd/database/migrations/000302_fix_app_audit_session_race.up.sql:L2-L5 · workspace_app_audit_sessions].
   - `000297` creates a B-tree index `idx_inbox_notifications_user_id_template_id_targets` over `targets UUID[]`, which cannot accelerate array containment (`@>`) and risks B-tree tuple-size errors for large target arrays [E: coderd/database/migrations/000297_notifications_inbox.up.sql:L16-L17 · idx_inbox_notifications_user_id_template_id_targets].
9. **Volatile PL/pgSQL function `provisioner_tagset_contains` and unconstrained domain**: `provisioner_tagset_contains(tagset, tagset)` defaults to `VOLATILE` instead of `IMMUTABLE` (blocking planner optimization and expression indexing), and `DOMAIN tagset AS jsonb` lacks a `CHECK (jsonb_typeof(VALUE) = 'object')` constraint [E: coderd/database/migrations/000275_check_tags.up.sql:L1-L15 · provisioner_tagset_contains].

### Security, Privacy & Rollback / Schema Drift Risks

10. **Security observations**:
    - `000266` embedded unescaped `{{ .UserEmail }}` in a password-reset URL query string (fixed by `| urlquery` in `000267`), and both `000266` and `000267` pass `otp={{.Labels.one_time_passcode}}` in the URL query string (exposing OTPs to proxy/browser logs and `Referer` headers if misconfigured) [E: coderd/database/migrations/000266_update_forgot_password_notification.up.sql:L5-L8 · notification_templates] [E: coderd/database/migrations/000267_fix_password_reset_notification_link.up.sql:L5-L8 · notification_templates].
    - `group_members_expanded` view recreated in `000299` continues to project `users.hashed_password AS user_hashed_password`, widening password-hash exposure across view consumers [E: coderd/database/migrations/000299_user_configs.up.sql:L31-L50 · group_members_expanded].
11. **Rollback & schema drift hazards**:
    - `000296.down.sql` fails if any soft-deleted organization shares a case-insensitive name with an active organization when recreating global unique indexes `idx_organization_name` / `idx_organization_name_lower` / `organizations_name`, and dropping `deleted` resurrects soft-deleted organizations [E: coderd/database/migrations/000296_organization_soft_delete.down.sql:L1-L12 · idx_organization_name_lower].
    - `000278.down.sql` drops a phantom trigger/function `trigger_nullify_next_start_at_on_template_autostart_modification` / `nullify_next_start_at_on_template_autostart_modification` on `templates` that `000278.up.sql` never created [E: coderd/database/migrations/000278_workspace_next_start_at.down.sql:L3-L4 · nullify_next_start_at_on_template_autostart_modification].
    - `000280.down.sql` forgets to revert the `actions` label update on `Workspace Created` (`281fdf73-c6d6-4cbb-8ff5-888baf8a2fff`) [E: coderd/database/migrations/000280_workspace_update_notification.down.sql:L1-L1 · notification_templates] [E: coderd/database/migrations/000280_workspace_update_notification.up.sql:L22-L30 · notification_templates].
    - `000266.down.sql` and `000267.down.sql` are 0-byte empty files; `000259.down.sql`, `000260.down.sql`, `000268.down.sql`, `000281.down.sql`, `000293.down.sql`, and `000300.down.sql` are no-ops; `000272.up.sql` irreversibly drops `users.must_reset_password`; `000299.down.sql` destroys non-`theme_preference` rows in `user_configs` [E: coderd/database/migrations/000299_user_configs.down.sql:L6-L15 · user_configs].
    - `000269` creates `workspaces_expanded` with `SELECT workspaces.*`, causing schema-freeze fragility requiring full view drop/recreate on every `workspaces` column change (as seen in `000278`) [E: coderd/database/migrations/000269_workspace_with_names.up.sql:L1-L31 · workspaces_expanded].
    - `000281.up.sql` carries a copy-paste misleading comment about notification templates while adding `idp_sync_settings_*` enum values to `resource_type` [E: coderd/database/migrations/000281_idpsync_settings.up.sql:L1-L4 · resource_type].
    - `000284.up.sql` alters the raised exception message in `inhibit_enqueue_if_disabled()` (`'cannot enqueue message: notification is not enabled'`), and `000284.down.sql` drops `enabled_by_default` before replacing the trigger function [E: coderd/database/migrations/000284_allow_disabling_notification_templates_by_default.up.sql:L1-L29 · inhibit_enqueue_if_disabled] [E: coderd/database/migrations/000284_allow_disabling_notification_templates_by_default.down.sql:L1-L18 · inhibit_enqueue_if_disabled].
    - `000289` lacks `CHECK` bounds on `threshold` in both `workspace_agent_memory_resource_monitors` and `workspace_agent_volume_resource_monitors` [E: coderd/database/migrations/000289_agent_resource_monitors.up.sql:L1-L16 · workspace_agent_memory_resource_monitors].

---

## Part 11 of 23 (90 FULL files, 2571 lines)

## Summary & Key Findings

This shard covers 90 PostgreSQL migration files (45 up/down migration pairs, migrations `000304` through `000348`, 2,571 total lines) in `coderd/database/migrations/`. Major functional themes include prebuilds and the prebuilds system user (`000308`, `000314`, `000315`, `000323`, `000328`, `000329`, `000339`, `000341`, `000345`), workspace agent subagents and uniqueness triggers (`000321`, `000326`, `000332`, `000338`), AI tasks and workspace app statuses (`000313`, `000317`, `000335`, `000337`, `000340`, `000342`), organization deletion protection and port sharing (`000310`, `000318`, `000336`), dynamic Terraform parameters and caching (`000306`, `000320`, `000325`, `000327`, `000333`, `000334`), OAuth2 RFC 7591/7592/8707/PKCE extensions (`000344`, `000346`, `000347`, `000348`), notifications and webpush (`000305`, `000307`, `000311`, `000312`, `000316`, `000322`, `000324`), ephemeral chat tables (`000319`, `000343`), and display-name view expansions (`000330`).

### Critical & High Findings

1. **Security access widening and full table rewrites in `000336` (`app_sharing_level` enum replacement):**
   - `000336_add_organization_port_sharing_level.up.sql` recreates `app_sharing_level` via `CREATE TYPE new_app_sharing_level` and runs `ALTER TABLE ... ALTER COLUMN ... TYPE new_app_sharing_level USING (...::text::new_app_sharing_level)` across `workspace_agent_port_share`, `workspace_apps`, and `templates` instead of `ALTER TYPE ... ADD VALUE`, causing full table rewrites under `ACCESS EXCLUSIVE` locks on large tables (`workspace_apps`) [E: coderd/database/migrations/000336_add_organization_port_sharing_level.up.sql:L5-L30 · new_app_sharing_level].
   - On rollback, `000336_add_organization_port_sharing_level.down.sql` remaps `'organization'` to `'authenticated'` in `workspace_agent_port_share.share_level` and `workspace_apps.sharing_level`, which widens access from organization members to every authenticated user across all organizations on the deployment [E: coderd/database/migrations/000336_add_organization_port_sharing_level.down.sql:L14-L32 · workspace_agent_port_share]. Meanwhile, `templates.max_port_sharing_level` remaps `'organization'` to `'owner'` despite a comment claiming `'authenticated'`, introducing a cross-table policy contradiction [E: coderd/database/migrations/000336_add_organization_port_sharing_level.down.sql:L35-L44 · templates].

2. **Broken `BEFORE DELETE` trigger return value on `000310` rollback:**
   - `000310_update_protect_deleting_organization_function.up.sql` moves `protect_deleting_organizations` to `BEFORE UPDATE ... WHEN (NEW.deleted = true AND OLD.deleted = false)` where `RETURN NEW;` is valid [E: coderd/database/migrations/000310_update_protect_deleting_organization_function.up.sql:L87-L96 · protect_deleting_organizations].
   - `000310_update_protect_deleting_organization_function.down.sql` reverts the trigger to `BEFORE DELETE ON organizations` while still executing `RETURN NEW;` [E: coderd/database/migrations/000310_update_protect_deleting_organization_function.down.sql:L69-L77 · protect_deleting_organizations]. In PostgreSQL, `NEW` is `NULL` in a `BEFORE DELETE` trigger, silently canceling every `DELETE` on `organizations` (0 rows deleted, no error).

3. **TOCTOU race condition and missing `deleted` checks in `workspace_agent_name_unique_trigger` (`000332`, `000338`):**
   - `check_workspace_agent_name_unique()` enforces per-build agent name uniqueness via a `SELECT COUNT(*)` inside a `BEFORE INSERT OR UPDATE` trigger without locking the parent build, allowing concurrent inserts under `READ COMMITTED` to bypass uniqueness [E: coderd/database/migrations/000332_workspace_agent_name_unique_trigger.up.sql:L1-L40 · check_workspace_agent_name_unique].
   - `000338_use_deleted_boolean_for_subagents.up.sql` filters `AND workspace_agents.deleted = FALSE` when counting existing rows, but neither triggers on `UPDATE OF deleted` (allowing undelete of a deleted subagent to collide with an active agent name) nor short-circuits `IF NEW.deleted THEN RETURN NEW; END IF;` (blocking inserts/updates of already-deleted rows when an active agent shares the name) [E: coderd/database/migrations/000338_use_deleted_boolean_for_subagents.up.sql:L28-L50 · check_workspace_agent_name_unique].

4. **All-NULL rows and forced sort in `workspace_latest_builds` view (`000323`) plus deleted-workspace leak in `workspace_prebuilds` (`000314`, `000323`, `000338`):**
   - `000323_workspace_latest_builds_optimization.up.sql` rewrites `workspace_latest_builds` using `FROM workspaces LEFT JOIN LATERAL (...) latest_build ON TRUE WHERE workspaces.deleted = false ORDER BY workspaces.id ASC` [E: coderd/database/migrations/000323_workspace_latest_builds_optimization.up.sql:L9-L44 · workspace_latest_builds]. Because of `LEFT JOIN LATERAL`, any non-deleted workspace with zero builds emits an all-NULL row (including `id IS NULL` and `workspace_id IS NULL`), changing semantics from the prior `INNER JOIN` view, and the view-level `ORDER BY workspaces.id ASC` imposes a sort on every query.
   - Across `000314`, `000323`, and `000338`, `workspace_prebuilds` filters `w.owner_id = 'c42fdf75-3097-471c-8c33-fb52454d81c0'` without `w.deleted = false` in `all_prebuilds` and `current_presets`, and `workspaces_with_latest_presets` still performs an unindexed `DISTINCT ON` scan over `workspace_builds` [E: coderd/database/migrations/000338_use_deleted_boolean_for_subagents.up.sql:L60-L99 · workspace_prebuilds].

5. **Dead backfill bug in `000347` (`client_id_issued_at` overwritten with `NOW()`):**
   - `000347_oauth2_dynamic_registration.up.sql` adds `client_id_issued_at timestamptz DEFAULT NOW()` and then attempts to backfill existing apps via `SET client_id_issued_at = COALESCE(client_id_issued_at, created_at)` [E: coderd/database/migrations/000347_oauth2_dynamic_registration.up.sql:L4-L45 · oauth2_provider_apps]. Because `ADD COLUMN ... DEFAULT NOW()` already populates all existing rows with `NOW()`, `client_id_issued_at` is never `NULL`, so existing OAuth2 apps receive the migration timestamp instead of `created_at`. Similarly, `contacts` (and `redirect_uris` in `000344`) are backfilled to `'{}'` without a column `DEFAULT`, so subsequent inserts without explicit values store `NULL` [E: coderd/database/migrations/000344_oauth2_extensions.up.sql:L24-L34 · oauth2_provider_apps].

6. **Guaranteed rollback failures and irreversible schema drift (`000308`, `000315`, `000334`, `000337`, `000343`, `000345`, `000348`):**
   - `000337_nullable_has_ai_task.down.sql` executes `SET NOT NULL` on `template_versions.has_ai_task` and `workspace_builds.has_ai_task` without updating existing `NULL` rows to `false`, causing rollback to fail whenever any row has `NULL` [E: coderd/database/migrations/000337_nullable_has_ai_task.down.sql:L1-L4 · template_versions].
   - `000343_delete_chats.down.sql` is a `-- noop` after `000343.up.sql` drops `chat_messages` and `chats`, causing irreversible schema drift relative to `000319` [E: coderd/database/migrations/000343_delete_chats.down.sql:L1-L1 · noop]. `000345_audit_prebuilds_settings.down.sql` is also a `-- No-op` leaving `'prebuilds_settings'` in `resource_type` [E: coderd/database/migrations/000345_audit_prebuilds_settings.down.sql:L1-L1 · resource_type].
   - `000308_system_user.down.sql` deletes the hardcoded prebuilds system user from `users`, `organization_members`, and `user_status_changes` only, which fails FK constraints if prebuilt workspaces or builds exist [E: coderd/database/migrations/000308_system_user.down.sql:L38-L47 · users].
   - `000315_preset_prebuilds.up.sql` renames duplicate presets with `'_auto_' || row_num` (which can collide if a preset already ends in `_auto_2` and cannot be undone on rollback) [E: coderd/database/migrations/000315_preset_prebuilds.up.sql:L8-L19 · idx_unique_preset_name]; `000334_dynamic_parameters_opt_out` unconditionally overwrites `templates.use_classic_parameter_flow` in both directions [E: coderd/database/migrations/000334_dynamic_parameters_opt_out.up.sql:L1-L4 · templates]; `000348.down.sql` re-adds `UNIQUE (name)` which fails if duplicate OAuth2 app names exist [E: coderd/database/migrations/000348_remove_oauth2_app_name_unique_constraint.down.sql:L1-L3 · oauth2_provider_apps_name_key].

7. **Missing FK indexes, missing `ON DELETE` clauses, and locking CHECK/FK additions (`000312`, `000313`, `000319`, `000320`, `000321`, `000335`, `000339`, `000342`, `000346`):**
   - `000346_oauth2_provider_app_tokens_denormalize_user_id.up.sql` denormalizes `user_id` onto `oauth2_provider_app_tokens` explicitly "for performance optimization in authorization checks" with `REFERENCES users(id) ON DELETE CASCADE`, yet creates **no index** on `oauth2_provider_app_tokens(user_id)` and no mechanism to keep `user_id` consistent with `api_keys.user_id` [E: coderd/database/migrations/000346_oauth2_provider_app_tokens_denormalize_user_id.up.sql:L3-L21 · fk_oauth2_provider_app_tokens_user_id].
   - Missing indexes on FKs also appear in `webpush_subscriptions(user_id)` [E: coderd/database/migrations/000312_webpush_subscriptions.up.sql:L3-L13 · webpush_subscriptions], `workspace_app_statuses(agent_id, app_id)` (plus all 3 FKs lack `ON DELETE CASCADE`) [E: coderd/database/migrations/000313_workspace_app_statuses.up.sql:L4-L28 · workspace_app_statuses], `template_version_terraform_values(cached_module_files)` (no `ON DELETE`) [E: coderd/database/migrations/000320_terraform_cached_modules.up.sql:L1-L1 · template_version_terraform_values], `workspace_agents(parent_id)` (no index and no self-cycle check `parent_id <> id`) [E: coderd/database/migrations/000321_add_parent_id_to_workspace_agents.up.sql:L1-L2 · workspace_agents], `workspace_builds(ai_task_sidebar_app_id)` (no `ON DELETE` and no index; `000342` also adds `CHECK` constraint `workspace_builds_ai_task_sidebar_app_id_required` without `NOT VALID`, causing an `ACCESS EXCLUSIVE` full-table validation scan) [E: coderd/database/migrations/000342_ai_task_sidebar_app_id_column_and_constraint.up.sql:L1-L23 · workspace_builds_ai_task_sidebar_app_id_required], and `template_version_preset_prebuild_schedules(preset_id)` [E: coderd/database/migrations/000339_add_scheduling_to_presets.up.sql:L6-L12 · template_version_preset_prebuild_schedules].
   - `000335_ai_tasks.up.sql` creates a full B-tree index `idx_template_versions_has_ai_task ON template_versions (has_ai_task)` rather than a partial index `WHERE has_ai_task = TRUE` for an existence check on a low-cardinality boolean [E: coderd/database/migrations/000335_ai_tasks.up.sql:L25-L28 · idx_template_versions_has_ai_task].

8. **Organization deletion trigger and system-user interaction (`000308`, `000318`):**
   - `000308_system_user.up.sql` inserts system user `c42fdf75-3097-471c-8c33-fb52454d81c0` into `default_org` only (explicit multi-org TODO) [E: coderd/database/migrations/000308_system_user.up.sql:L46-L57 · organization_members].
   - `000318_update_protect_deleting_orgs_to_filter_deleted_users.up.sql` counts active members using `LEFT JOIN users ... WHERE ... AND users.deleted = FALSE` (the `WHERE` predicate collapses `LEFT JOIN` to `INNER JOIN`) and does not exclude `users.is_system = true`, so system-user membership counts toward the member limit [E: coderd/database/migrations/000318_update_protect_deleting_orgs_to_filter_deleted_users.up.sql:L34-L43 · protect_deleting_organizations].

9. **Other schema hygiene issues (`000306`, `000340`, `000347`):**
   - `template_version_terraform_values` defines `template_version_id uuid not null unique` with no `PRIMARY KEY` [E: coderd/database/migrations/000306_template_version_terraform_values.up.sql:L1-L5 · template_version_terraform_values].
   - `000340_workspace_app_status_idle.down.sql` performs a full table rewrite of `workspace_app_statuses` and lossily folds `'idle'` into `'complete'` [E: coderd/database/migrations/000340_workspace_app_status_idle.down.sql:L2-L15 · old_workspace_app_status_state].
   - `000347_oauth2_dynamic_registration.up.sql` names the hashed RFC 7592 token column `registration_access_token` without a `_hash` suffix (relying only on a column comment to indicate hashing) [E: coderd/database/migrations/000347_oauth2_dynamic_registration.up.sql:L28-L30 · registration_access_token].

---

## Part 12 of 23 (90 FULL files, 1952 lines)

## Summary & Key Findings

This shard covers 90 SQL migration files (45 up/down pairs, 1,952 total lines) from `000349` through `000393` under `coderd/database/migrations/`. Major schema domains introduced or modified in this window include connection logging (`000349`, `000369`), template/workspace ACLs and CORS (`000353`, `000354`), encrypted user secrets (`000357`), usage event ingestion and daily rollup triggers (`000359`, `000362`), AI Bridge audit tables and FK/indexing (`000370`, `000372`, `000374`, `000385`, `000386`), fine-grained and wildcard API key scopes with resource allow lists (`000371`, `000373`, `000375`, `000377`, `000378`, `000384`, `000389`), and the Tasks data model, status view, notifications, and legacy workspace migration (`000366`, `000376`, `000379` through `000383`, `000387`, `000391`, `000392`, `000393`).

### Security & Privilege Escalation Risks

1. **Privilege escalation on API key scope rollback**: `000371_api_key_scopes_array_allow_list.down.sql` collapses the `scopes` array back to a single `scope` column using `ELSE 'all'::api_key_scope` and drops `allow_list` [E: coderd/database/migrations/000371_api_key_scopes_array_allow_list.down.sql:L5-L14 · api_keys.scope]. Any least-privilege key scoped to specific `<resource>:<action>` permissions or restricted by `allow_list` is silently promoted to full `'all'` privileges during a downgrade.
2. **Wildcard widening of empty API key allow lists**: `000389_api_key_allow_list_constraint.up.sql` rewrites any row where `allow_list` is empty (`ARRAY[]::text[]` or `array_length(allow_list, 1) IS NULL`) to `ARRAY['*:*']` before adding `api_keys_allow_list_not_empty` [E: coderd/database/migrations/000389_api_key_allow_list_constraint.up.sql:L3-L10 · api_keys_allow_list_not_empty]. Keys with an intentionally empty deny-all allow list gain wildcard resource access, and rollback does not revert the data mutation.
3. **Deployment-wide tables lacking organization scoping**: Both `user_secrets` (`000357`) and all four `aibridge_*` audit tables (`000370`) omit `organization_id`, making user secrets globally available across organizations and AI Bridge audit records deployment-scoped [E: coderd/database/migrations/000357_add_user_secrets.up.sql:L1-L23 · user_secrets] [E: coderd/database/migrations/000370_aibridge.up.sql:L1-L58 · aibridge_interceptions].

### Rollback Failures & Schema Drift

4. **Empty down migration leaves orphan FK constraint**: `000385_aibridge_fks.down.sql` is 0 bytes (empty), failing to drop `aibridge_interceptions_initiator_id_fkey` created in `000385_aibridge_fks.up.sql` [E: coderd/database/migrations/000385_aibridge_fks.down.sql:L0-L0 · aibridge_interceptions_initiator_id_fkey] [E: coderd/database/migrations/000385_aibridge_fks.up.sql:L12-L30 · aibridge_interceptions_initiator_id_fkey]. Rolling down and re-running `000385` fails with a duplicate constraint error.
5. **Broken rollbacks on nullable-to-NOT-NULL and missing FK restoration**:
   - `000369_nullable_conn_log_ip.down.sql` runs `ALTER TABLE connection_logs ALTER COLUMN ip SET NOT NULL` without cleaning or backfilling NULL `ip` rows [E: coderd/database/migrations/000369_nullable_conn_log_ip.down.sql:L1-L1 · connection_logs.ip].
   - `000379_create_tasks_with_status_view.down.sql` sets `workspace_agent_id` and `workspace_app_id` back to `NOT NULL` without deleting rows where those columns became NULL, and omits recreating the `REFERENCES workspace_builds (id) ON DELETE CASCADE` FK originally defined in `000366` [E: coderd/database/migrations/000379_create_tasks_with_status_view.down.sql:L29-L33 · task_workspace_apps] [E: coderd/database/migrations/000366_create_tasks_data_model.up.sql:L14-L19 · task_workspace_apps].
   - `000368_add_custom_notifications.down.sql` deletes only one hardcoded template UUID (`39b1e189-c857-4b0c-877a-511144c18516`) before casting `notification_templates.kind` back to a `'system'`-only enum, so any additional custom templates fail the rollback [E: coderd/database/migrations/000368_add_custom_notifications.down.sql:L2-L11 · old_notification_template_kind].
6. **Irreversible data mutations and enum-only down no-ops**: `000356` rewrites `workspace_builds.deadline`, `000371` purges expired `api_keys` older than 7 days, `000385` deletes non-matching AI Bridge rows, and `000387` migrates legacy task workspaces with a no-op down migration [E: coderd/database/migrations/000356_enforce_deadline_below_max_deadline.up.sql:L6-L12 · workspace_builds.deadline] [E: coderd/database/migrations/000371_api_key_scopes_array_allow_list.up.sql:L147-L147 · api_keys] [E: coderd/database/migrations/000385_aibridge_fks.up.sql:L33-L45 · aibridge_interceptions] [E: coderd/database/migrations/000387_migrate_task_workspaces.down.sql:L1-L3 · tasks]. Enum extensions in `000350`, `000371`, `000375`, `000377`, `000378`, `000381`, and `000384` intentionally leave added values in place on rollback.

### Query Correctness, Cardinality, Trigger, & Schema Defects

7. **View cardinality bug and deleted-task leak in `workspaces_expanded`**: `000393_workspaces_expanded_task_id.up.sql` joins `LEFT JOIN tasks ON ((workspaces.id = tasks.workspace_id))` without filtering `tasks.deleted_at IS NULL`, and `tasks.workspace_id` has no `UNIQUE` constraint [E: coderd/database/migrations/000393_workspaces_expanded_task_id.up.sql:L34-L39 · workspaces_expanded] [E: coderd/database/migrations/000379_create_tasks_with_status_view.up.sql:L23-L23 · tasks_workspace_id_idx]. Multiple tasks referencing one workspace (including soft-deleted tasks) duplicate rows in `workspaces_expanded` and expose deleted `task_id` values.
8. **Silent row exclusion in `tasks_with_status`**: `000391_tasks_with_status_user_fields.up.sql` adds owner details via `CROSS JOIN LATERAL (SELECT ... FROM visible_users vu WHERE vu.id = tasks.owner_id)` rather than `LEFT JOIN`, silently omitting any task whose owner is absent from `visible_users` [E: coderd/database/migrations/000391_tasks_with_status_user_fields.up.sql:L41-L48 · tasks_with_status].
9. **Unique-index collision risk in legacy task migration**: `000387_migrate_task_workspaces.up.sql` inserts migrated workspaces into `tasks` guarding only on `t.workspace_id = w.id`, without checking for collisions on `tasks_owner_id_name_unique_idx (owner_id, LOWER(name)) WHERE deleted_at IS NULL` introduced in `000380` [E: coderd/database/migrations/000387_migrate_task_workspaces.up.sql:L71-L79 · tasks] [E: coderd/database/migrations/000380_task_name_unique.up.sql:L1-L1 · tasks_owner_id_name_unique_idx]. Similarly, `000379` adds `PRIMARY KEY (task_id, workspace_build_number)` on `task_workspace_apps` without deduplicating rows that could have been inserted while `000366` had no primary key [E: coderd/database/migrations/000379_create_tasks_with_status_view.up.sql:L15-L20 · task_workspace_apps_pkey] [E: coderd/database/migrations/000366_create_tasks_data_model.up.sql:L14-L19 · task_workspace_apps].
10. **Usage aggregation trigger drift and lock contention**: `aggregate_usage_event()` in `000362` only fires `AFTER INSERT` (no `UPDATE`/`DELETE` adjustment), inserts `NEW.event_data` verbatim on first insert while replacing it with `jsonb_build_object('count', ...)` on conflict, and serializes concurrent inserts per UTC day via `ON CONFLICT (day, event_type) DO UPDATE` on a single hot row [E: coderd/database/migrations/000362_aggregate_usage_events.up.sql:L12-L47 · aggregate_usage_event]. Its backfill `SUM((event_data->>'count')::bigint)` omits `COALESCE(..., 0)`, risking JSON `null` count values if input rows lack `count` [E: coderd/database/migrations/000362_aggregate_usage_events.up.sql:L50-L65 · usage_events_daily].
11. **Audit durability, orphan enum, missing FKs, and index naming defects**:
    - `connection_logs` uses `ON DELETE CASCADE` on `organizations`, `users`, and `workspaces`, which erases audit history when entities are deleted, omits a FK on `user_id`, and defines an unused `connection_status` enum [E: coderd/database/migrations/000349_connection_logs.up.sql:L1-L40 · connection_logs]. Its `COMMENT ON TYPE audit_action` change is not reverted in `down.sql` [E: coderd/database/migrations/000349_connection_logs.up.sql:L57-L57 · audit_action].
    - `aibridge_token_usages`, `aibridge_user_prompts`, and `aibridge_tool_usages` still lack FK constraints to `aibridge_interceptions(id)` even after `000385`, and `000370` contains a typo in index name `idx_aibridge_tool_usagesprovider_response_id` [E: coderd/database/migrations/000370_aibridge.up.sql:L68-L68 · idx_aibridge_tool_usagesprovider_response_id] [E: coderd/database/migrations/000385_aibridge_fks.up.sql:L16-L18 · aibridge_interceptions_initiator_id_fkey].

### Table Rewrites & Locking Risks

12. **Full table rewrites and blocking validations**:
    - `000368` rewrites `notification_templates` via `ALTER COLUMN kind TYPE` [E: coderd/database/migrations/000368_add_custom_notifications.up.sql:L8-L11 · notification_templates.kind].
    - `000371` updates every remaining row in `api_keys` and validates two `SET NOT NULL` columns under `ACCESS EXCLUSIVE` lock [E: coderd/database/migrations/000371_api_key_scopes_array_allow_list.up.sql:L150-L163 · api_keys].
    - `000388` rewrites `oauth2_provider_apps` changing `registration_access_token` from `text` to `bytea` via `decode(..., 'escape')`, which fails on unescaped backslashes and does not losslessly round-trip raw binary bytes on `down` via `encode(..., 'escape')` [E: coderd/database/migrations/000388_oauth_app_byte_reg_access_token.up.sql:L1-L4 · oauth2_provider_apps.registration_access_token] [E: coderd/database/migrations/000388_oauth_app_byte_reg_access_token.down.sql:L1-L4 · oauth2_provider_apps.registration_access_token].
    - `000356`, `000361`, and `000389` add `CHECK` constraints without `NOT VALID`, causing full table scans under `ACCESS EXCLUSIVE` locks on `workspace_builds`, `users`, and `api_keys` [E: coderd/database/migrations/000356_enforce_deadline_below_max_deadline.up.sql:L15-L22 · workspace_builds_deadline_below_max_deadline] [E: coderd/database/migrations/000361_username_length_constraint.up.sql:L1-L3 · users_username_min_length] [E: coderd/database/migrations/000389_api_key_allow_list_constraint.up.sql:L8-L10 · api_keys_allow_list_not_empty].
    - `000363`, `000364`, and `000365` run non-concurrent `CREATE INDEX` on hot tables (`workspace_builds`, `provisioner_jobs`, `api_keys`), taking `SHARE` locks blocking writes during index builds [E: coderd/database/migrations/000363_workspace_build_initiator_index.up.sql:L6-L6 · idx_workspace_builds_initiator_id] [E: coderd/database/migrations/000364_optimize_getprovisionerdaemonswithstatusbyorganization_query.up.sql:L1-L1 · provisioner_jobs_worker_id_organization_id_completed_at_idx] [E: coderd/database/migrations/000365_add_index_for_getapikeyslastusedafter.up.sql:L1-L1 · api_keys_last_used_idx].

---

## Part 13 of 23 (90 FULL files, 2352 lines)

## Summary & Key Findings

This shard covers 90 SQL migration files (`000394` through `000438`, up and down pairs, 2,352 total lines) under `coderd/database/migrations/`. Major themes include the `tasks_with_status` view evolution and task lifecycle snapshots, workspace ACL view/constraints and org-scoped system roles, tailnet v1 cleanup and unlogged conversion, OAuth2 state/redirect hardening, service accounts, AI Bridge correlation/session columns, and the initial chat subsystem schema (`chats`, `chat_messages`, `chat_diff_statuses`, `chat_providers`, `chat_model_configs`, `chat_queued_messages`, `chat_files`).

### Bugs, Rollback Failures, and Schema Drift
1. **Rollback schema drift in `tasks_with_status` (`000400.down.sql`)**: Migration `000398` refactored `tasks_with_status` to add `status_debug`, `workspace_agent_lifecycle_state`, `workspace_app_health`, and refined status rules (`canceling`/`canceled`, `start_timeout`/`start_error`) [E: coderd/database/migrations/000398_update_task_status_view.up.sql:4-142 · tasks_with_status]. Migration `000400.up.sql` kept that definition while adding `display_name` [E: coderd/database/migrations/000400_add_task_display_name.up.sql:20-158 · tasks_with_status], but `000400.down.sql` erroneously restores the pre-`000398` view definition, silently dropping `status_debug`, `workspace_agent_lifecycle_state`, `workspace_app_health`, and the `000398` status logic [E: coderd/database/migrations/000400_add_task_display_name.down.sql:9-87 · tasks_with_status].
2. **Rollback CHECK violation on `telemetry_locks` (`000411.down.sql`)**: `000411.down.sql` re-adds `telemetry_lock_event_type_constraint` restricting `event_type` to `'aibridge_interceptions_summary'` without first deleting `'boundary_usage_summary'` rows, causing rollback failure if boundary telemetry locks exist [E: coderd/database/migrations/000411_boundary_usage_stats.down.sql:2-4 · telemetry_lock_event_type_constraint].
3. **Rollback unique index failure on `custom_roles` (`000404.down.sql`)**: `000404.down.sql` recreates the global unique index `idx_custom_roles_name_lower` on `LOWER(name)` without `organization_id`, which fails if multiple organizations created roles sharing a case-insensitive name [E: coderd/database/migrations/000404_allow_same_role_name_in_different_orgs.down.sql:6-6 · idx_custom_roles_name_lower].
4. **Case-sensitivity mismatch before `organization-member` seed (`000408.up.sql`)**: `000408.up.sql` runs a case-sensitive `DELETE FROM custom_roles WHERE name = 'organization-member'` before inserting `'organization-member'` for every org, while `idx_custom_roles_name_lower_organization_id` enforces uniqueness on `LOWER(name)` [E: coderd/database/migrations/000408_create_org_member_system_roles.up.sql:14-49 · custom_roles] [E: coderd/database/migrations/000404_allow_same_role_name_in_different_orgs.up.sql:25-28 · idx_custom_roles_name_lower_organization_id]. A mixed-case pre-existing role would evade the delete and fail the insert.
5. **Restored DELETE trigger bug in tailnet v1 rollback (`000410.down.sql`)**: In `tailnet_notify_client_change()`, lines 63-66 assign `var_client_id`/`var_coordinator_id` from `OLD` on DELETE, yet lines 76-77 filter `tailnet_client_subscriptions` using `NEW.id` and `NEW.coordinator_id` (NULL on DELETE), suppressing notifications on client deletion [E: coderd/database/migrations/000410_remove_tailnet_v1_tables.down.sql:51-94 · tailnet_notify_client_change].
6. **Constraint rollback warning on `workspace_builds` (`000394.down.sql`)**: Re-adding `workspace_builds_ai_task_sidebar_app_id_required` fails on data written by newer `coderd` versions, as noted in the file comment [E: coderd/database/migrations/000394_drop_workspace_build_ai_task_sidebar_app_id_required.down.sql:1-4 · workspace_builds_ai_task_sidebar_app_id_required].
7. **Irreversible enum additions (`000409`, `000411`, `000414`, `000422`)**: Additions to `build_reason` and `api_key_scope` cannot be dropped in PostgreSQL down migrations, creating permanent enum drift after rollback [E: coderd/database/migrations/000409_task_lifecycle.down.sql:3-5 · build_reason] [E: coderd/database/migrations/000411_boundary_usage_stats.down.sql:8-8 · api_key_scope] [E: coderd/database/migrations/000414_add_update_agent_api_key_scope.down.sql:1-1 · api_key_scope] [E: coderd/database/migrations/000422_chats.up.sql:163-167 · api_key_scope].
8. **Silent user lockout and irreversible rollback mutation (`000433`)**: `000433.up.sql` converts any existing user with `email = ''` into a service account with `login_type = 'none'` [E: coderd/database/migrations/000433_add_is_service_account_to_users.up.sql:12-15 · users_email_not_empty]. `000433.down.sql` rewrites empty emails to synthetic `'ex-service-account-<id>@localhost'` placeholders while leaving `login_type = 'none'` [E: coderd/database/migrations/000433_add_is_service_account_to_users.down.sql:5-8 · users].
9. **Uncaught non-numeric JSON cast and dead predicate (`000435.up.sql`)**: Backfilling `chat_messages.total_cost_micros` casts `cfg.options` JSON strings directly to `::numeric` (which aborts migration on malformed/empty strings), and line 42 checks `msg.reasoning_tokens IS NOT NULL` even though `reasoning_tokens` is absent from the cost formula and final predicate [E: coderd/database/migrations/000435_add_cost_to_chat_messages.up.sql:3-58 · total_cost_micros].
10. **Extra empty statement semicolon (`000397.up.sql`)**: Line 9 contains a stray `;` after the `COMMENT ON COLUMN` statement terminating on line 8 [E: coderd/database/migrations/000397_experimental_terraform_workspaces.up.sql:4-9 · use_terraform_workspace_cache].

### Table Rewrites, Locks, and Performance Risks
1. **Full table rewrites under `ACCESS EXCLUSIVE` lock**:
   - `000412.up.sql` (`SET UNLOGGED`) and `000412.down.sql` (`SET LOGGED`) rewrite `tailnet_tunnels`, `tailnet_peers`, and `tailnet_coordinators` in full; UNLOGGED tables also truncate on crash recovery and do not replicate to standbys [E: coderd/database/migrations/000412_tailnet_tables_unlogged.up.sql:16-20 · tailnet_coordinators] [E: coderd/database/migrations/000412_tailnet_tables_unlogged.down.sql:6-10 · tailnet_coordinators].
   - `000434.up.sql` and `000434.down.sql` alter `chat_messages.role` between `text` and `chat_message_role` enum, forcing a full table rewrite under `ACCESS EXCLUSIVE` lock and failing if any row holds an unrecognized role string [E: coderd/database/migrations/000434_chat_message_role_and_content_version.up.sql:14-16 · chat_message_role].
2. **Non-concurrent index builds blocking writes**: Every `CREATE INDEX` and `CREATE UNIQUE INDEX` in this shard runs without `CONCURRENTLY` (acquiring `SHARE` locks on high-traffic tables such as `workspace_agents`, `workspace_app_statuses`, `aibridge_interceptions`, `aibridge_tool_usages`, `users`, `chats`, `chat_messages`) [E: coderd/database/migrations/000401_add_workspace_agents_index.up.sql:1-1 · workspace_agents_auth_instance_id_deleted_idx] [E: coderd/database/migrations/000402_workspace_app_statuses_app_id_index.up.sql:1-1 · workspace_app_statuses_app_id_idx] [E: coderd/database/migrations/000418_add_client_to_aibridge_interceptions.up.sql:5-5 · idx_aibridge_interceptions_client] [E: coderd/database/migrations/000426_aibridge_tool_call_id_correlation.up.sql:4-14 · idx_aibridge_interceptions_thread_root_id] [E: coderd/database/migrations/000433_add_is_service_account_to_users.up.sql:22-23 · users_email_lower_idx].
3. **Unindexed foreign keys and cascade/delete risks**:
   - `workspace_agent_devcontainers.subagent_id` references `workspace_agents(id) ON DELETE CASCADE` without an index, forcing sequential scans when agents are deleted [E: coderd/database/migrations/000413_add_subagent_id_to_dev_containers.up.sql:1-2 · subagent_id].
   - `chat_messages.model_config_id`, `chat_providers.created_by`, `chat_model_configs.created_by`, and `chat_model_configs.updated_by` have FKs with default `NO ACTION` and no indexes; deleting a `chat_providers` row (`ON DELETE CASCADE` to `chat_model_configs`) or hard-deleting a user fails if referenced [E: coderd/database/migrations/000422_chats.up.sql:84-152 · chat_messages_model_config_id_fkey].
4. **Redundant and non-partial indexes**:
   - `idx_chat_messages_chat` on `(chat_id)` is redundant with `idx_chat_messages_chat_created` on `(chat_id, created_at)`, and `idx_chat_model_configs_provider` on `(provider)` is redundant with `idx_chat_model_configs_provider_model` on `(provider, model)` [E: coderd/database/migrations/000422_chats.up.sql:58-59 · idx_chat_messages_chat] [E: coderd/database/migrations/000422_chats.up.sql:138-140 · idx_chat_model_configs_provider].
   - `idx_chats_owner_updated_id` on `(owner_id, updated_at DESC, id DESC)` makes `idx_chats_owner` on `(owner_id)` redundant [E: coderd/database/migrations/000430_chat_pagination_index.up.sql:1-1 · idx_chats_owner_updated_id].
   - `000426.up.sql` indexes nullable columns (`provider_tool_call_id`, `thread_parent_id`, `thread_root_id`) without `WHERE ... IS NOT NULL` partial predicates (unlike `000428.up.sql`), causing NULL index bloat [E: coderd/database/migrations/000426_aibridge_tool_call_id_correlation.up.sql:4-14 · idx_aibridge_tool_usages_provider_tool_call_id] [E: coderd/database/migrations/000428_aibridge_sessions.up.sql:6-7 · idx_aibridge_interceptions_client_session_id].
5. **View evaluation cost and crash hazard (`workspaces_expanded`)**: `000403.up.sql` runs two correlated `jsonb_each(...)` subqueries per workspace row casting `acl.key::uuid`, which crashed on `'null'::jsonb` until `000417.up.sql` added `jsonb_typeof(...) = 'object'` CHECK constraints; `000417.up.sql` only backfills `'null'::jsonb` (other non-object JSON types would fail constraint creation), and non-UUID keys still throw at query time [E: coderd/database/migrations/000403_workspaces_expanded_acl_actor_info.up.sql:37-58 · workspaces_expanded] [E: coderd/database/migrations/000417_workspace_acl_object_constraint.up.sql:4-9 · group_acl_is_object].
6. **Binary payload storage and orphan risk (`chat_files`)**: `chat_files` stores raw `BYTEA` blobs directly in Postgres with no `chat_id` FK (so deleting chats does not clean up attached files) [E: coderd/database/migrations/000429_chat_files.up.sql:1-9 · chat_files].

### Security and Multi-Tenancy Observations
1. **Deployment-wide chat tables lacking `organization_id`**: `chats`, `chat_messages`, `chat_diff_statuses`, `chat_providers`, `chat_model_configs`, and `chat_queued_messages` have no `organization_id` column, contrasting with `chat_files` (which has `organization_id`) and organization-scoping guardrails [E: coderd/database/migrations/000422_chats.up.sql:16-160 · chats] [E: coderd/database/migrations/000429_chat_files.up.sql:1-9 · chat_files].
2. **Optional plaintext API keys in `chat_providers`**: `chat_providers.api_key_key_id` is nullable, permitting unencrypted API keys in `chat_providers.api_key` when `dbcrypt` is not active [E: coderd/database/migrations/000422_chats.up.sql:88-111 · chat_providers].
3. **OAuth2 hardening**: `000420.up.sql` adds `state_hash` (SHA-256 anti-reflection) and `redirect_uri` (RFC 6749 section 4.1.3 verification) to `oauth2_provider_app_codes` [E: coderd/database/migrations/000420_oauth2_provider_app_codes_add_columns.up.sql:1-9 · oauth2_provider_app_codes].
4. **Missing referential integrity on correlation and attribution columns**: `aibridge_interceptions.thread_parent_id`/`thread_root_id` and `chat_messages.created_by` are bare `UUID` columns with no FK constraints [E: coderd/database/migrations/000426_aibridge_tool_call_id_correlation.up.sql:6-8 · thread_parent_id] [E: coderd/database/migrations/000431_add_created_by_to_chat_messages.up.sql:1-1 · created_by].

---

## Part 14 of 23 (90 FULL files, 1052 lines)

- **Module:** `coderd-database`
- **Shard:** `coderd-database__part14of23` (migrations `000439` through `000483`, up and down pairs)
- **Repository HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Coverage:** 90 files read in full (1,052 / 1,052 lines)

## Summary & Key Findings

This shard covers 45 sequential PostgreSQL migration pairs (`000439` through `000483`) spanning AI seat licensing and usage telemetry, AI Bridge interception indexing and credential auditing, Chat/Agents schema evolution (usage limits, MCP server configs, dynamic tools, file links, org scoping, debug telemetry, pin ordering, auto-archive), workspace sharing policy expansion, `user_secrets` encryption key tracking, Web Push endpoint deduplication, and removal of legacy `pg_notify` tailnet triggers.

### High-Severity Bugs, Data Loss, and Table-Rewrite Risks

1. **Data Loss on Upgrade in `chat_file_links` Migration (High):** `000462_chat_file_links.up.sql` creates `chat_file_links` and immediately drops `chats.file_ids` without backfilling existing `chats.file_ids` rows into `chat_file_links`, permanently discarding pre-existing chat file associations on upgrade, whereas `000462_chat_file_links.down.sql` explicitly reconstructs `chats.file_ids` via `array_agg` [E: coderd/database/migrations/000462_chat_file_links.up.sql:L1-L17 · chat_file_links] [E: coderd/database/migrations/000462_chat_file_links.down.sql:L1-L9 · chats.file_ids].
2. **Full Table Rewrite Under `ACCESS EXCLUSIVE` Lock on `aibridge_interceptions` (High):** Adding `session_id TEXT NOT NULL GENERATED ALWAYS AS (COALESCE(client_session_id, thread_root_id::text, id::text)) STORED` forces PostgreSQL to rewrite the entire `aibridge_interceptions` table while holding an `ACCESS EXCLUSIVE` lock, followed by three non-concurrent `CREATE INDEX` statements across `aibridge_interceptions` and `aibridge_user_prompts` [E: coderd/database/migrations/000449_aibridge_session_indexes.up.sql:L3-L40 · aibridge_interceptions.session_id].
3. **Unnecessary Full-Table Rewrite and Bloat on `chats.client_type` (Medium):** `000470_chat_client_type.up.sql` adds `client_type` with `DEFAULT 'api'` and then runs an unbounded `UPDATE chats SET client_type = 'ui'` across every row; adding the column with `DEFAULT 'ui'` first and then altering the default to `'api'` would avoid rewriting existing rows on PostgreSQL 11+ [E: coderd/database/migrations/000470_chat_client_type.up.sql:L6-L10 · chats.client_type].
4. **Unbounded In-Transaction Backfills and Fragile JSONB Casts (Medium):** Multiple migrations execute full-table `UPDATE` statements inside the migration transaction without batching: `aibridge_interceptions.provider_name` [E: coderd/database/migrations/000458_aibridge_provider_name.up.sql:L6-L6 · aibridge_interceptions.provider_name], `aibridge_token_usages` cache token backfill (which also casts `(metadata->>'...')::bigint` directly and will abort the migration if any legacy JSONB value is non-integer) [E: coderd/database/migrations/000461_aibridge_cache_token_columns.up.sql:L7-L26 · aibridge_token_usages], `chats.last_read_message_id` correlated subquery [E: coderd/database/migrations/000455_chat_last_read_message_id.up.sql:L6-L9 · chats.last_read_message_id], and `chats.organization_id` backfill plus `SET NOT NULL` scan (which fails if any orphaned chat has no default org with `is_default = true`) [E: coderd/database/migrations/000467_chat_organization_id.up.sql:L8-L17 · chats.organization_id].
5. **Incomplete Pre-Constraint Cleanup for Negative `pin_order` (Low-Medium):** `000476_chat_pin_order_constraints.up.sql` cleans up violating rows with `WHERE pin_order > 0`, but then enforces `CHECK (pin_order = 0 OR parent_chat_id IS NULL)` and `CHECK (pin_order = 0 OR archived = false)`. Because `000453_chat_pin_order.up.sql` defines `pin_order integer DEFAULT 0 NOT NULL` without a `pin_order >= 0` check, any row with a negative `pin_order` would bypass the cleanup `UPDATE` and fail constraint creation [E: coderd/database/migrations/000476_chat_pin_order_constraints.up.sql:L2-L14 · chats_pin_order_parent_check] [E: coderd/database/migrations/000453_chat_pin_order.up.sql:L1-L1 · chats.pin_order].

### Security, RBAC, and Rollback Risks

6. **Privilege Expansion on Rollback for Both Workspace Sharing and `agents-access` (High):**
   - Rolling back `000443_three_options_for_allowed_workspace_sharing` maps `shareable_workspace_owners = 'service_accounts'` back to `workspace_sharing_disabled = false` (equivalent to `'everyone'`), silently expanding workspace sharing to all users; it also leaves any colliding custom roles renamed to `name || '-' || id::text` permanently renamed [E: coderd/database/migrations/000443_three_options_for_allowed_workspace_sharing.down.sql:L7-L11 · organizations.workspace_sharing_disabled] [E: coderd/database/migrations/000443_three_options_for_allowed_workspace_sharing.up.sql:L17-L20 · custom_roles].
   - Rolling back `000475_agents_access_org_role` promotes any user who holds `'agents-access'` in at least one organization back to the site-wide `'agents-access'` role covering all organizations (documented in comments as a lossy rollback), while upgrading silently drops `'agents-access'` for any user with zero organization memberships [E: coderd/database/migrations/000475_agents_access_org_role.down.sql:L1-L13 · users.rbac_roles] [E: coderd/database/migrations/000475_agents_access_org_role.up.sql:L5-L16 · organization_members.roles].
   - Rolling back `000457_chat_access_role` strips `'agents-access'` from all users in `users.rbac_roles`, not just those originally backfilled from `chats.owner_id` [E: coderd/database/migrations/000457_chat_access_role.down.sql:L1-L4 · users.rbac_roles].
7. **Deployment-Global Resources Outside Organization Scoping (Medium):** Both `chat_usage_limit_config` (global singleton) and `mcp_server_configs` (global `slug UNIQUE`, no `organization_id`) are deployment-wide rather than organization-scoped, diverging from the repository's organization-scoping invariant [E: coderd/database/migrations/000441_chat_usage_limits.up.sql:L2-L16 · chat_usage_limit_config] [E: coderd/database/migrations/000447_mcp_server_configs.up.sql:L1-L50 · mcp_server_configs].
8. **Sensitive Data Exposure and Encryption Surface (Low-Medium):** `group_members_expanded` continues to project `users.hashed_password AS user_hashed_password` across its view recreation [E: coderd/database/migrations/000448_group_member_is_service_account.up.sql:L13-L36 · group_members_expanded]. `chat_debug_steps` stores raw `normalized_request` and `normalized_response` JSONB without `dbcrypt` key columns [E: coderd/database/migrations/000468_chat_debug_runs_and_steps.up.sql:L41-L45 · chat_debug_steps], whereas `mcp_server_configs`, `mcp_server_user_tokens`, `user_chat_provider_keys`, and `user_secrets` properly wire `dbcrypt_keys(active_key_digest)` FKs [E: coderd/database/migrations/000447_mcp_server_configs.up.sql:L22-L60 · mcp_server_configs] [E: coderd/database/migrations/000459_provider_key_policy.up.sql:L15-L24 · user_chat_provider_keys] [E: coderd/database/migrations/000460_user_secrets_value_key_id.up.sql:L1-L5 · user_secrets.value_key_id].

### Missing Indexes, Redundant Indexes, Foreign Key Gaps, and Trigger/Enum Notes

9. **Missing Primary Keys, Foreign Keys, and Supporting Indexes (Medium):**
   - `aibridge_model_thoughts` has no primary key and no foreign key constraint on `interception_id`, risking orphaned audit rows and complicating logical replication [E: coderd/database/migrations/000442_aibridge_model_thoughts.up.sql:L1-L10 · aibridge_model_thoughts].
   - `chats.build_id` (`REFERENCES workspace_builds(id) ON DELETE SET NULL`) has no supporting index (only `agent_id` received a partial index later in `000465`), causing sequential scans on `chats` when workspace builds are deleted [E: coderd/database/migrations/000452_chat_workspace_binding.up.sql:L1-L3 · chats.build_id] [E: coderd/database/migrations/000465_chat_agent_id_index.up.sql:L1-L1 · idx_chats_agent_id].
   - `chat_file_links` defines a redundant index `idx_chat_file_links_chat_id` (already covered by the leftmost prefix of `UNIQUE (chat_id, file_id)`) while omitting an index on `file_id` needed for `ON DELETE CASCADE` from `chat_files` [E: coderd/database/migrations/000462_chat_file_links.up.sql:L1-L15 · chat_file_links].
   - `user_chat_provider_keys` has `UNIQUE (user_id, chat_provider_id)` but no index on `chat_provider_id` alone for `ON DELETE CASCADE` from `chat_providers` [E: coderd/database/migrations/000459_provider_key_policy.up.sql:L15-L24 · user_chat_provider_keys].
   - `chats.mcp_server_ids UUID[]` has no referential integrity against `mcp_server_configs(id)` [E: coderd/database/migrations/000447_mcp_server_configs.up.sql:L71-L71 · chats.mcp_server_ids], `chat_queued_messages.model_config_id` has no FK to `chat_model_configs(id)` [E: coderd/database/migrations/000478_chat_queued_message_model_config.up.sql:L1-L8 · chat_queued_messages.model_config_id], and `000474` drops `chat_model_configs_provider_fkey` (with a down migration that backfills disabled stub rows in `chat_providers` if the table still exists) [E: coderd/database/migrations/000474_drop_chat_model_config_provider_fk.up.sql:L1-L2 · chat_model_configs_provider_fkey] [E: coderd/database/migrations/000474_drop_chat_model_config_provider_fk.down.sql:L1-L34 · chat_providers].
10. **Trigger/Comment Drift, Non-Reversible Enums, and Destructive Rollbacks (Low-Medium):**
    - In `000444_usage_events_ai_seats.up.sql`, the header comment states "Heartbeat events replace the previous value" while the PL/pgSQL body actually computes `GREATEST(...)` to retain the daily maximum; `ALTER TABLE usage_events DROP CONSTRAINT ... ADD CONSTRAINT ...` re-validates under `ACCESS EXCLUSIVE` lock, and the down migration hard-deletes all `hb_ai_seats_v1` rows [E: coderd/database/migrations/000444_usage_events_ai_seats.up.sql:L2-L46 · aggregate_usage_event] [E: coderd/database/migrations/000444_usage_events_ai_seats.down.sql:L4-L5 · usage_events].
    - Five enum migrations (`000440`, `000471`, `000472`, `000481`, `000482`) use no-op down migrations because PostgreSQL cannot drop enum values in place; `000463_chat_dynamic_tools.down.sql` instead executes a full rename-create-cast-drop enum rewrite on `chats`, converting `'requires_action'` rows to `'error'` [E: coderd/database/migrations/000463_chat_dynamic_tools.down.sql:L3-L31 · chat_status].
    - `000446_chat_messages_deleted.down.sql` permanently deletes soft-deleted chat messages [E: coderd/database/migrations/000446_chat_messages_deleted.down.sql:L1-L2 · chat_messages.deleted], and `000479_webpush_subscriptions_unique_endpoint.up.sql` permanently deduplicates `(user_id, endpoint)` rows before adding its unique index [E: coderd/database/migrations/000479_webpush_subscriptions_unique_endpoint.up.sql:L14-L21 · webpush_subscriptions_user_id_endpoint_idx].
    - `000483_drop_tailnet_notify_triggers` cleanly drops the three `pg_notify` tailnet triggers and functions (`tailnet_notify_peer_change`, `tailnet_notify_tunnel_change`, `tailnet_notify_coordinator_heartbeat`) and restores them in `.down.sql` [E: coderd/database/migrations/000483_drop_tailnet_notify_triggers.up.sql:L1-L6 · tailnet_notify_peer_change] [E: coderd/database/migrations/000483_drop_tailnet_notify_triggers.down.sql:L1-L43 · tailnet_notify_coordinator_heartbeat].

---

## Part 15 of 23 (90 FULL files, 2498 lines)

- **Module:** `coderd-database` (Shard 15 of 23)
- **Scope:** SQL schema migrations `000484` through `000528` (`90` files, `2498` lines total, `2498` lines read)
- **Pinned HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`

## Summary & Key Findings

This shard covers 45 paired forward/rollback PostgreSQL migrations (`000484` to `000528`) spanning AI Bridge / AI Gateway (`ai_model_prices`, `ai_providers`, `ai_provider_keys`, `user_ai_provider_keys`, `ai_gateway_keys`, `group_ai_budgets`, `user_ai_budget_overrides`, `aibridge_interceptions`, `aibridge_token_usages`), Agent Firewall / Boundary (`boundary_sessions`, `boundary_logs`), Chat / `chatd` (`chats`, `chats_expanded`, `chat_messages`, `chat_queued_messages`, `chat_heartbeats`, `chat_context_resources`, `mcp_server_configs`), Workspace Agent Context (`workspace_agent_context_snapshots`, `workspace_agent_context_resources`), User Resources (`user_secrets`, `user_skills`, `gitsshkeys`, `organization_members`, `organizations`), and Workspace Notifications (`notification_templates`, `templates`, `workspace_builds`).

### Critical & High-Impact Findings

1. **Unindexed `ON DELETE SET NULL` / `ON DELETE CASCADE` Foreign Keys on High-Volume Tables (Performance / Lock Risk):**
   - `chat_messages.api_key_id` and `chat_queued_messages.api_key_id` add `REFERENCES api_keys(id) ON DELETE SET NULL` without creating indexes on `api_key_id` [E: coderd/database/migrations/000508_chat_turn_api_key_id.up.sql:L4-L8 · chat_messages.api_key_id]. Because `api_keys` rows are deleted on logouts, token expiry, and user soft-deletes, every `DELETE FROM api_keys` forces sequential scans across `chat_messages` and `chat_queued_messages`.
   - `boundary_logs.owner_id` adds `FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL` without an index on `boundary_logs(owner_id)` [E: coderd/database/migrations/000526_boundary_log_owner.up.sql:L12-L14 · boundary_logs_owner_id_fkey], and `boundary_sessions.owner_id` and `boundary_sessions.workspace_agent_id` also lack indexes [E: coderd/database/migrations/000507_boundary_sessions_and_logs.up.sql:L1-L7 · boundary_sessions] [E: coderd/database/migrations/000512_boundary_session_owner.up.sql:L26-L28 · boundary_sessions_owner_id_fkey]. Hard-deleting a user or agent triggers sequential scans on high-volume audit tables, and RBAC owner-scoped log queries cannot use an `owner_id` index.
   - `user_ai_budget_overrides.group_id` has `REFERENCES groups(id) ON DELETE CASCADE` without an index on `group_id` [E: coderd/database/migrations/000513_user_ai_budget_overrides.up.sql:L1-L7 · user_ai_budget_overrides].

2. **Trigger Execution Ordering Races on Soft-Deleted Users (`user_skills` and `user_secrets`):**
   - PostgreSQL executes `BEFORE` triggers in alphabetical order by trigger name. On `user_skills`, `trigger_upsert_user_skills` (`insert_user_skill_fail_if_user_deleted`) runs before `trigger_user_skills_per_user_limit` (`enforce_user_skills_per_user_limit`), which is the trigger that acquires `SELECT ... FROM users WHERE id = NEW.user_id FOR UPDATE` [E: coderd/database/migrations/000502_user_skills.up.sql:L21-L50 · enforce_user_skills_per_user_limit] [E: coderd/database/migrations/000502_user_skills.up.sql:L106-L128 · trigger_upsert_user_skills]. Because `insert_user_skill_fail_if_user_deleted` does not lock the `users` row and `enforce_user_skills_per_user_limit` does not re-check `users.deleted`, a concurrent soft-delete transaction under `READ COMMITTED` can commit between the two triggers and allow a skill insert for a soft-deleted user.
   - The exact same alphabetical ordering race occurs on `user_secrets`: `trigger_upsert_user_secrets` (`insert_user_secret_fail_if_user_deleted`) runs before `trigger_user_secrets_per_user_limits` (`enforce_user_secrets_per_user_limits`, which acquires `FOR UPDATE` on `users`) [E: coderd/database/migrations/000490_trigger_delete_user_secrets.up.sql:L46-L64 · trigger_upsert_user_secrets] [E: coderd/database/migrations/000509_user_secrets_limits.up.sql:L41-L105 · trigger_user_secrets_per_user_limits].
   - In addition, `user_ai_provider_keys` has cleanup in `delete_deleted_user_resources()` but no `BEFORE INSERT OR UPDATE` guard rejecting writes for already soft-deleted users [E: coderd/database/migrations/000503_ai_providers_schema_expand.up.sql:L1-L66 · delete_deleted_user_resources], and `organization_members` similarly has soft-delete cleanup in `delete_deleted_user_resources()` without an insert guard in this migration [E: coderd/database/migrations/000492_delete_org_members_on_user_soft_delete.up.sql:L19-L50 · delete_deleted_user_resources].

3. **`chatd` Core State Machine Trigger, Concurrency, and Operational Risks (`000519`):**
   - `chat_heartbeats` is declared `CREATE UNLOGGED TABLE` [E: coderd/database/migrations/000519_chatd_core_state_machine.up.sql:L106-L111 · chat_heartbeats]. In PostgreSQL, unlogged tables are not WAL-replicated and cannot be queried on streaming read replicas (queries fail with `cannot access temporary or unlogged relations during recovery`).
   - `set_chat_message_revision_before()` reads `chats.snapshot_version` without a row lock (`FOR KEY SHARE`/`FOR UPDATE`) before `update_chat_history_after_message_insert()` / `_update()` updates `chats.history_version = c.snapshot_version` [E: coderd/database/migrations/000519_chatd_core_state_machine.up.sql:L126-L210 · set_chat_message_revision_before]. Under `READ COMMITTED`, if a concurrent transaction increments `chats.snapshot_version` between the `BEFORE` row trigger and `AFTER STATEMENT` trigger without holding a lock on `chats`, `chat_messages.revision` can diverge from `chats.history_version`.
   - `trigger_bump_chat_queue_version_on_queued_message_update` only watches `OF content, model_config_id, position, created_by` (omitting `api_key_id` and `chat_id`) and runs `FOR EACH ROW`, issuing an unconditional `UPDATE chats SET queue_version = snapshot_version` per changed or deleted row without a `IS DISTINCT FROM` guard [E: coderd/database/migrations/000519_chatd_core_state_machine.up.sql:L235-L271 · bump_chat_queue_version_on_queued_message_change].
   - `chat_queued_messages.created_by` is `uuid NOT NULL` with no foreign key to `users(id)` [E: coderd/database/migrations/000519_chatd_core_state_machine.up.sql:L50-L82 · chat_queued_messages.created_by]. Also `setval('chat_queued_messages_position_seq', GREATEST(..., 1))` defaults `is_called = true`, so an empty table starts at `2` instead of `1` [E: coderd/database/migrations/000519_chatd_core_state_machine.up.sql:L87-L93 · chat_queued_messages_position_seq].

4. **Irreversible Legacy AI Provider Cutover & Broken Rollback Chain (`000503` to `000505`):**
   - `000505_ai_providers_legacy_cleanup.up.sql` permanently drops `user_chat_provider_keys` and `chat_providers` and adds `CHECK (deleted = TRUE OR ai_provider_id IS NOT NULL)` on `chat_model_configs` [E: coderd/database/migrations/000505_ai_providers_legacy_cleanup.up.sql:L135-L140 · chat_model_configs_ai_provider_required_when_active], while `000505_ai_providers_legacy_cleanup.down.sql` is a complete no-op [E: coderd/database/migrations/000505_ai_providers_legacy_cleanup.down.sql:L1-L3 · 000505_down]. Leaving `chat_model_configs_ai_provider_required_when_active` in place after rolling back `000505` breaks `000504.down.sql` (if `chat_providers` existed) and leaves schema drift. Furthermore, `000505.up.sql` fails the entire upgrade if any active `chat_model_configs` row has no matching `chat_providers.provider` row (leaving `ai_provider_id IS NULL`) or if any live `agents-*` provider collides on name [E: coderd/database/migrations/000505_ai_providers_legacy_cleanup.up.sql:L1-L12 · ai_providers] [E: coderd/database/migrations/000505_ai_providers_legacy_cleanup.up.sql:L129-L137 · chat_model_configs].
   - `000504_ai_providers_backfill.down.sql` silently no-ops if `chat_providers` is absent and otherwise deletes every soft-deleted `ai_providers` row matching `name LIKE 'agents-%'`, which can delete unrelated providers [E: coderd/database/migrations/000504_ai_providers_backfill.down.sql:L1-L55 · migrated_provider_ids].

5. **Full Table Rewrites, Blocking Index Builds, and Large Single-Transaction Backfills:**
   - `ALTER TABLE chats ALTER COLUMN last_error TYPE jsonb USING ...` (and its `.down.sql` reverse to `text`) forces a full table rewrite under `ACCESS EXCLUSIVE` lock on `chats`, and rollback loses non-`message` JSON fields such as `kind` [E: coderd/database/migrations/000485_chat_last_error_jsonb.up.sql:L1-L9 · chats.last_error] [E: coderd/database/migrations/000485_chat_last_error_jsonb.down.sql:L1-L3 · chats.last_error].
   - `000499_ai_provider_type_chatd_values.up.sql` recreates `ai_provider_type` via `ALTER TABLE ai_providers ALTER COLUMN type TYPE new_ai_provider_type` to work around PostgreSQL's single-transaction enum restriction for `000504`, causing a full rewrite of `ai_providers` [E: coderd/database/migrations/000499_ai_provider_type_chatd_values.up.sql:L17-L33 · ai_provider_type].
   - All `CREATE INDEX` statements in this shard run without `CONCURRENTLY` inside the migration transaction, blocking concurrent writes on `chat_debug_runs`, `chat_diff_statuses`, `chat_messages`, `chats`, `aibridge_interceptions`, `boundary_logs`, and `ai_providers` [E: coderd/database/migrations/000487_chat_debug_runs_updated_at_index.up.sql:L1-L1 · idx_chat_debug_runs_updated_at] [E: coderd/database/migrations/000494_chat_messages_user_prompts_index.up.sql:L1-L1 · idx_chat_messages_user_prompts] [E: coderd/database/migrations/000519_chatd_core_state_machine.up.sql:L306-L308 · idx_chats_worker_acquisition_candidates] [E: coderd/database/migrations/000520_aibridge_agent_firewall_session.up.sql:L13-L15 · idx_aibridge_interceptions_agent_firewall_session_id].
   - `000510_cleanup_chats_mcp_server_ids_on_delete.up.sql` adds a `BEFORE DELETE` trigger on `mcp_server_configs` running `UPDATE chats SET mcp_server_ids = array_remove(...) WHERE OLD.id = ANY(mcp_server_ids)` without adding a GIN index on `chats.mcp_server_ids`, forcing a full scan of `chats` per deleted MCP config [E: coderd/database/migrations/000510_cleanup_chats_mcp_server_ids_on_delete.up.sql:L23-L36 · remove_mcp_server_config_id_from_chats].

6. **Membership Trigger Race, Schema Guardrails, and Destructive/Asymmetric Migrations:**
   - `enforce_user_ai_budget_override_membership()` checks `group_members_expanded` without row locking against concurrent `BEFORE DELETE` triggers on `group_members`/`organization_members`, allowing a `READ COMMITTED` race to leave an orphaned override row; additionally, `user_id` is the sole `PRIMARY KEY`, limiting each user to one override deployment-wide [E: coderd/database/migrations/000513_user_ai_budget_overrides.up.sql:L1-L76 · enforce_user_ai_budget_override_membership].
   - `organizations.default_org_member_roles` is set `NOT NULL` without a column `DEFAULT`, so any `INSERT INTO organizations` omitting it fails [E: coderd/database/migrations/000516_org_default_member_roles.up.sql:L1-L8 · organizations.default_org_member_roles].
   - Several new tables (`ai_model_prices`, `ai_providers`, `ai_gateway_keys`) are deployment-wide with no `organization_id` column, diverging from the org-scoped resource convention [E: coderd/database/migrations/000489_ai_model_prices.up.sql:L1-L13 · ai_model_prices] [E: coderd/database/migrations/000495_ai_providers.up.sql:L6-L20 · ai_providers] [E: coderd/database/migrations/000514_ai_gateway_keys.up.sql:L1-L11 · ai_gateway_keys].
   - `chats_expanded` uses an inner `JOIN visible_users owner ON owner.id = c.owner_id`, which silently hides chats whose owners are excluded from `visible_users` (e.g., soft-deleted users), unlike `workspace_build_with_user` and `template_with_names` which use `LEFT JOIN visible_users` [E: coderd/database/migrations/000496_chat_database_foundation.up.sql:L1-L35 · chats_expanded] [E: coderd/database/migrations/000528_workspace_autostop_notification.up.sql:L27-L52 · workspace_build_with_user].
   - Destructive rollbacks or irreversible data mutations occur in `000484.down.sql` (`DELETE FROM mcp_server_configs WHERE auth_type = 'user_oidc'`), `000486.down.sql` (`DELETE FROM telemetry_locks`), `000490.up.sql` (`DELETE FROM user_secrets`), `000492.up.sql` (`DELETE FROM organization_members`), `000498.up.sql` (soft-delete backfill, no-op down), `000512.up.sql` (`DELETE FROM boundary_sessions WHERE owner_id IS NULL`), `000521.down.sql` (`DELETE FROM boundary_logs`), and `000527.up.sql` (unconditional overwrite of `notification_templates.body_template`, wiping custom edits) [E: coderd/database/migrations/000484_mcp_user_oidc_auth.down.sql:L1-L4 · mcp_server_configs] [E: coderd/database/migrations/000512_boundary_session_owner.up.sql:L20-L22 · boundary_sessions] [E: coderd/database/migrations/000521_drop_boundary_logs_session_fk.down.sql:L1-L6 · boundary_logs] [E: coderd/database/migrations/000527_dormancy_notification_use_til_delete.up.sql:L5-L11 · notification_templates].
   - Enum value additions (`api_key_scope`, `resource_type`, `ai_provider_type`, `chat_status`) are left un-reverted across 10 rollbacks (`000489`, `000495`, `000499`, `000500`, `000501`, `000502`, `000506`, `000511`, `000514`, `000517`, `000519`), creating permanent enum drift on down-migrations.
   - Minor hygiene / validation gaps: stale migration numbers in comments (`000490.down.sql` cites `000489`, `000518.down.sql` cites `000510`) [E: coderd/database/migrations/000490_trigger_delete_user_secrets.down.sql:L1-L7 · delete_deleted_user_resources] [E: coderd/database/migrations/000518_fix_dormancy_notification_docs_urls.down.sql:L1-L2 · notification_templates]; dead `DELETE FROM user_skills` immediately after `CREATE TABLE user_skills` [E: coderd/database/migrations/000502_user_skills.up.sql:L56-L62 · user_skills]; missing non-negative `CHECK` constraints on `workspace_agent_context_resources.size_bytes`, `chat_context_resources.size_bytes`, and `templates.time_til_autostop_notify` [E: coderd/database/migrations/000522_workspace_agent_context.up.sql:L44-L57 · workspace_agent_context_resources] [E: coderd/database/migrations/000525_chat_context_resources.up.sql:L7-L20 · chat_context_resources] [E: coderd/database/migrations/000528_workspace_autostop_notification.up.sql:L1-L3 · templates.time_til_autostop_notify].

---

## Part 16 of 23 (90 FULL files, 1730 lines)

- Module: `coderd-database` (part 16 of 23)
- Scope: 90 SQL migration files (`000529` through `000573`, both `.down.sql` and `.up.sql`), 1,730 total lines read in full (`lines_read == lines` for every file).
- Commit: `9839406ff7c97859434761d2a356d7b07183502d`

## Summary & Key Findings

1. **Broken rollback chain on `crypto_key_feature` enum (`000572` vs `000533`) and full table rewrite**:
   `000572` appends `'chat_files_token'` to `crypto_key_feature`, and its down migration is a no-op that retains both the enum value and any rows using it [E: coderd/database/migrations/000572_chat_files_token_crypto_key_feature.up.sql:L1-L1 · crypto_key_feature] [E: coderd/database/migrations/000572_chat_files_token_crypto_key_feature.down.sql:L1-L1 · crypto_key_feature]. In contrast, `000533.down.sql` deletes only `feature = 'nats_ca'` and casts `crypto_keys.feature` into a hardcoded 4-value `old_crypto_key_feature` enum (`workspace_apps_token`, `workspace_apps_api_key`, `oidc_convert`, `tailnet_resume`), rewriting `crypto_keys` under `ACCESS EXCLUSIVE` lock [E: coderd/database/migrations/000533_nats_ca_crypto_key_feature.down.sql:L1-L16 · old_crypto_key_feature]. Rolling back from `>= 000572` through `000533` fails with an enum cast error whenever any `chat_files_token` key exists, and silently strips `'chat_files_token'` from the enum type otherwise.

2. **Copy-paste `COMMENT ON INDEX` bugs, expensive JSONB trigger diffing, and blocking GIN builds in chat search schema (`000545`)**:
   `000545.up.sql` applies `COMMENT ON INDEX idx_chat_messages_search_tsv` twice (L21 and L26), overwriting the first comment instead of documenting `idx_chat_messages_search_tsv_pending`, and repeats `COMMENT ON index idx_chats_title_fts` at L34 instead of documenting `idx_chat_diff_statuses_pr_title_fts` [E: coderd/database/migrations/000545_chat_search_schema.up.sql:L21-L34 · idx_chat_messages_search_tsv_pending]. In `update_chat_history_after_message_update()`, the filter `(to_jsonb(o) - 'search_tsv') IS DISTINCT FROM (to_jsonb(n) - 'search_tsv')` serializes full `chat_messages` tuples (including large JSONB `content` payloads) twice per updated row on every statement-level update [E: coderd/database/migrations/000545_chat_search_schema.up.sql:L76-L95 · update_chat_history_after_message_update]. All four new indexes (three GIN indexes, two evaluating `to_tsvector('simple', ...)` across full tables, plus one partial B-tree index) build synchronously without `CONCURRENTLY`, blocking writes under `SHARE` locks [E: coderd/database/migrations/000545_chat_search_schema.up.sql:L17-L32 · idx_chat_messages_search_tsv].

3. **Full table rewrite of `chats` and irreversible enum narrowing (`000543`)**:
   `000543.up.sql` remaps legacy `pending` rows to `running` and `paused`/`completed` rows to `waiting`, drops `idx_chats_pending` and `chats_expanded` without `IF EXISTS`, and executes `ALTER TABLE chats ALTER COLUMN status TYPE chat_status USING status::text::chat_status` [E: coderd/database/migrations/000543_chat_status_remove_unused.up.sql:L12-L42 · chat_status]. Changing an enum column type triggers a full table rewrite of `chats` under `ACCESS EXCLUSIVE` lock. Its down migration is a complete no-op, leaving the removed enum values, original statuses, and `idx_chats_pending` unrestorable [E: coderd/database/migrations/000543_chat_status_remove_unused.down.sql:L1-L5 · chat_status].

4. **Synchronous unique constraint creation on `workspace_builds` and subtle overlapping FK semantics (`000540`)**:
   `000540.up.sql` adds `UNIQUE (id, workspace_id)` to `workspace_builds` and `UNIQUE (id, template_version_id)` to `template_version_presets`, building B-tree indexes synchronously under `ACCESS EXCLUSIVE` locks on hot tables [E: coderd/database/migrations/000540_workspace_build_orchestrations.up.sql:L4-L10 · workspace_builds_id_workspace_id_key]. On `workspace_build_orchestrations`, `workspace_build_orchestrations_child_preset_id_fkey` (`ON DELETE SET NULL`) overlaps with composite `workspace_build_orchestrations_child_preset_version_fkey` (implicit `ON DELETE NO ACTION`); preset deletion only succeeds because PostgreSQL evaluates the `SET NULL` trigger before the `NO ACTION` check and `MATCH SIMPLE` treats partial-NULL composite keys as valid [E: coderd/database/migrations/000540_workspace_build_orchestrations.up.sql:L55-L61 · workspace_build_orchestrations_child_preset_version_fkey]. Neither `child_template_version_id` nor `child_template_version_preset_id` has a supporting index for `ON DELETE CASCADE` / `SET NULL` scans [E: coderd/database/migrations/000540_workspace_build_orchestrations.up.sql:L20-L61 · workspace_build_orchestrations].

5. **Security-critical OAuth2 schema hardening, missing FK index, and rollback hazards (`000562`, `000565`, `000566`, `000569`)**:
   - `000562.up.sql` adds non-null `app_id` (`ON DELETE CASCADE`) to `oauth2_provider_app_tokens` and relaxes `app_secret_id` to nullable for PKCE public clients, but does not index `app_id` (causing sequential scans on app deletion); `000562.down.sql` executes `SET NOT NULL` on `app_secret_id` and fails if any public-client token exists [E: coderd/database/migrations/000562_oauth2_public_client_tokens.up.sql:L7-L24 · oauth2_provider_app_tokens] [E: coderd/database/migrations/000562_oauth2_public_client_tokens.down.sql:L1-L8 · oauth2_provider_app_tokens].
   - `000565.up.sql` constrains `oauth2_provider_apps.client_type` to `('confidential', 'public')` and `NOT NULL` so rogue values cannot disable secret verification [E: coderd/database/migrations/000565_oauth2_client_type_constraint.up.sql:L12-L19 · oauth2_provider_apps_client_type_check].
   - `000566.up.sql` aligns drifted `token_endpoint_auth_method` values to match enforced `client_type` (`'client_secret_basic'` vs `'none'`) as an irreversible data repair [E: coderd/database/migrations/000566_oauth2_auth_method_backfill.up.sql:L19-L31 · oauth2_provider_apps] [E: coderd/database/migrations/000566_oauth2_auth_method_backfill.down.sql:L1-L7 · oauth2_provider_apps].
   - `000569.up.sql` adds `scope` (`NOT NULL`, no default, `CHECK (scope <> '')`) to `oauth2_provider_app_codes` and `oauth2_provider_app_tokens` and backfills `'coder:all'`; note `scope <> ''` still admits whitespace-only strings (`btrim(scope) <> ''` is not checked) and `000569.down.sql` permanently drops narrowed grant scopes [E: coderd/database/migrations/000569_oauth2_scope_columns.up.sql:L12-L26 · oauth2_provider_app_tokens_scope_not_empty] [E: coderd/database/migrations/000569_oauth2_scope_columns.down.sql:L1-L3 · oauth2_provider_app_tokens].

6. **Synchronous index rebuilds on high-volume tables (`000550`, `000554`, `000559`, `000560`, `000567`, `000570`, `000571`)**:
   Multiple migrations drop and create B-tree indexes without `CONCURRENTLY` (holding `SHARE` locks that block concurrent writes) on hot tables: `aibridge_interceptions` and `boundary_logs` [E: coderd/database/migrations/000550_aibridge_firewall_seq_index.up.sql:L6-L15 · idx_boundary_logs_session_seq], `aibridge_token_usages` [E: coderd/database/migrations/000554_aibridge_token_usage_spend_export_index.up.sql:L3-L5 · idx_aibridge_token_usages_effective_group_id_created_at], `chat_messages` [E: coderd/database/migrations/000559_chat_messages_last_by_role_index.up.sql:L3-L5 · idx_chat_messages_chat_role_id] [E: coderd/database/migrations/000560_chat_summary_boundary_index_by_id.up.sql:L4-L10 · idx_chat_messages_compressed_summary_boundary], `chat_file_links`/`chat_files` [E: coderd/database/migrations/000567_chat_file_purge_indexes.up.sql:L1-L2 · idx_chat_file_links_file_id], `usage_events` [E: coderd/database/migrations/000570_usage_events_agent_runtime_invariants.up.sql:L21-L24 · idx_usage_events_agent_runtime], and `chats` [E: coderd/database/migrations/000571_pool_aware_chat_acquisition_index.up.sql:L1-L4 · idx_chats_worker_acquisition_candidates]. Notably, `000560` fixes a previously dead partial index (`role = 'system'`) that never matched `user`-role compaction summaries.

7. **Usage event aggregation trigger and invariant enforcement (`000561`, `000570`)**:
   `000561.up.sql` adds `'hb_agent_runtime_v1'` to `usage_event_type_check` and updates `aggregate_usage_event()` to sum `runtime_ms` per UTC day; on the first insert for a `(day, event_type)`, `NEW.event_data` is stored verbatim whereas conflict updates rewrite `usage_data` to `jsonb_build_object('runtime_ms', ...)`, creating minor shape asymmetry if extra keys appear in `event_data` [E: coderd/database/migrations/000561_usage_events_agent_runtime.up.sql:L12-L55 · aggregate_usage_event]. `000561.down.sql` destructively deletes all `hb_agent_runtime_v1` rows from both `usage_events` and `usage_events_daily` [E: coderd/database/migrations/000561_usage_events_agent_runtime.down.sql:L6-L7 · usage_events]. `000570.up.sql` adds a validated UTC hour-alignment `CHECK` constraint and converts `idx_usage_events_agent_runtime` to `UNIQUE`, failing loudly if anomalous historical buckets exist [E: coderd/database/migrations/000570_usage_events_agent_runtime_invariants.up.sql:L10-L24 · usage_events_agent_runtime_hour_aligned].

8. **Repeated `chats_expanded` and `template_with_names` view drop/recreate churn (`000529`, `000542`, `000543`, `000549`, `000551`, `000563`)**:
   `chats_expanded` is dropped and recreated in five migrations (`000529`, `000542`, `000543`, `000549`, `000551`) because columns are added/removed mid-list or column types change (`000543`). Each down migration accurately restores the predecessor view column order, though each `DROP VIEW` / `CREATE VIEW` acquires `ACCESS EXCLUSIVE` lock on the view [E: coderd/database/migrations/000529_chat_drop_last_injected_context.up.sql:L5-L55 · chats_expanded] [E: coderd/database/migrations/000551_chat_summary.up.sql:L8-L60 · chats_expanded]. `000563` recreates `template_with_names` (`SELECT templates.*`) to expose `agents_allowed`, failing closed (blocking all templates) if `site_configs['agents_template_allowlist']` contains corrupt JSON [E: coderd/database/migrations/000563_template_agents_allowed.up.sql:L5-L64 · template_with_names].

9. **Irreversible data mutations, destructive drops, and rollback data loss**:
   - `000555.up.sql` permanently converts non-service, non-system `users` with `login_type = 'none'` to `'password'` (no-op down) [E: coderd/database/migrations/000555_legacy_none_login_to_password.up.sql:L5-L9 · users].
   - `000564.up.sql` permanently deletes `site_configs['agents_template_allowlist']` (no-op down) [E: coderd/database/migrations/000564_delete_agents_template_allowlist.up.sql:L3-L4 · site_configs].
   - `000548.up.sql` drops `api_key_id` from `chat_messages` and `chat_queued_messages` (`down.sql` restores NULL columns), and `000546.down.sql` performs full-table cleanup `UPDATE`s plus blocking FK validation scans [E: coderd/database/migrations/000548_drop_chat_gateway_key_columns.up.sql:L1-L5 · chat_messages] [E: coderd/database/migrations/000546_drop_chat_history_api_key_fks.down.sql:L1-L25 · chat_messages_api_key_id_fkey].
   - `000542.down.sql` unconditionally strips `options->'reasoning_effort'` from all `chat_model_configs` rows, erasing post-migration configurations [E: coderd/database/migrations/000542_chat_reasoning_effort.down.sql:L6-L8 · chat_model_configs].
   - `000534.down.sql` reconstructs `chat_model_configs.provider` from `ai_providers.type::text` and defaults unlinked rows to `''`, losing original values for rows without an `ai_provider_id` [E: coderd/database/migrations/000534_drop_chat_model_configs_provider.down.sql:L1-L13 · chat_model_configs].
   - `000536.down.sql` uses `DROP TABLE IF EXISTS ai_user_daily_spend CASCADE`, which can silently drop downstream dependent views or objects [E: coderd/database/migrations/000536_ai_user_daily_spend.down.sql:L1-L1 · ai_user_daily_spend].
   - `000556.up.sql` adds `user_secrets.enabled` with `CHECK (NOT enabled OR env_name <> '' OR file_path <> '')` to close a concurrent-PATCH TOCTOU race; `000556.down.sql` drops the column and implicitly removes the check constraint, losing explicit disabled states on secrets that have targets [E: coderd/database/migrations/000556_user_secrets_enabled.up.sql:L13-L30 · user_secrets_enabled_requires_target] [E: coderd/database/migrations/000556_user_secrets_enabled.down.sql:L1-L2 · user_secrets].

---

## Part 17 of 23 (90 FULL files, 4101 lines)

Scope: Database migrations `000574` through `000618` (90 SQL files, 4,101 lines total, all `SCHEMA_MIGRATION` / `FULL`, 100% read).

## Summary & Key Findings

1. **Bug: Missing `EXISTS` guard in `000595` API key revocation deletes unrelated keys with empty or NULL `scopes`/`allow_list`** `[E: coderd/database/migrations/000595_remove_task_permissions.up.sql:L37-L52 · api_keys]`. Both `DELETE FROM api_keys` statements check only `NOT EXISTS (SELECT 1 FROM unnest(...) WHERE ... NOT LIKE 'task:%')` without verifying `EXISTS (... LIKE 'task:%')`. Any row with empty (`'{}'`) or `NULL` `scopes` or `allow_list` satisfies `NOT EXISTS` vacuously and is revoked even if it never referenced `task:*`. By contrast, the same migration guards `oauth2_provider_app_codes`, `oauth2_provider_app_tokens`, and `oauth2_provider_apps` with `EXISTS` `[E: coderd/database/migrations/000595_remove_task_permissions.up.sql:L54-L76 · oauth2_provider_apps]`, and the later copy in `000616` explicitly adds `EXISTS` guards on `api_keys` `[E: coderd/database/migrations/000616_remove_chat_automation_permissions.up.sql:L46-L60 · api_keys]`.

2. **Major Operational / Table Rewrite Risks on Large Tables under `ACCESS EXCLUSIVE` Locks**:
   - `000617` rewrites the entire `connection_logs` table and all its indexes synchronously under `ACCESS EXCLUSIVE` to swap `connection_type` for `connection_log_method` and transform `slug_or_port` into `app_name_or_port` `[E: coderd/database/migrations/000617_connection_logs_method_app_name.up.sql:L6-L23 · connection_logs]`.
   - `000593` rewrites the entire `workspace_builds` and `workspace_build_orchestrations` tables under `ACCESS EXCLUSIVE` to recreate the `build_reason` enum without task values (both up and down) `[E: coderd/database/migrations/000593_remove_has_ai_task_and_task_build_reasons.up.sql:L28-L50 · build_reason]` `[E: coderd/database/migrations/000593_remove_has_ai_task_and_task_build_reasons.down.sql:L15-L40 · build_reason]`.
   - `000595` and `000616` each rewrite `api_keys` under `ACCESS EXCLUSIVE` to drop enum values from `api_key_scope` (both up and down) `[E: coderd/database/migrations/000595_remove_task_permissions.up.sql:L83-L333 · api_key_scope]` `[E: coderd/database/migrations/000616_remove_chat_automation_permissions.up.sql:L102-L361 · api_key_scope]`.
   - `000590` acquires `ACCESS EXCLUSIVE` on `workspace_agent_stats` up front and holds it through a diagnostic `DO` scan, a potentially large `UPDATE` backfill, column drops, and a synchronous (non-concurrent) `CREATE INDEX` `[E: coderd/database/migrations/000590_workspace_agent_session_counts.up.sql:L1-L76 · workspace_agent_stats]`.
   - `000614` builds `idx_chat_messages_chat_id` on `chat_messages` without `CONCURRENTLY`, blocking all writes to `chat_messages` under a `SHARE` lock for the duration of the build `[E: coderd/database/migrations/000614_chat_messages_pagination_index.up.sql:L3-L5 · idx_chat_messages_chat_id]`.
   - `000585` avoids rewriting `chat_messages.search_tsv` on upgrade, but its rollback performs an unbounded `UPDATE chat_messages SET search_tsv = NULL WHERE search_tsv_config = 'english'` in a single transaction, causing heavy locking, WAL bloat, and GIN index churn `[E: coderd/database/migrations/000585_chat_search_english_config.down.sql:L11-L15 · chat_messages]`.

3. **Deadlock / Lock-Escalation Risks During Rolling Deploys**:
   - `000615` uses a 100ms `lock_timeout` retry loop (2-minute deadline) to acquire `ACCESS EXCLUSIVE` simultaneously on seven hot tables (`chats`, `chat_messages`, `chat_queued_messages`, `chat_automations`, `organizations`, `users`, `chat_model_configs`) before deleting queued automation rows and dropping `chat_automations` `[E: coderd/database/migrations/000615_remove_chat_automations.up.sql:L7-L36 · chat_automations]`. Locking `users` and `organizations` in `ACCESS EXCLUSIVE` stalls nearly all auth/API traffic and risks hitting the 2-minute timeout under load.
   - `000607` and `000608` drop and recreate `chats_expanded` and alter `chats` without the lock-retry loop introduced in `000609`/`000611`/`000615`, exposing rolling deploys to the `chats` vs `chats_expanded` deadlock `000609` was written to avoid `[E: coderd/database/migrations/000607_chat_projects.up.sql:L32-L39 · chats_expanded]` `[E: coderd/database/migrations/000608_chat_title_source.up.sql:L9-L19 · chats_expanded]` `[E: coderd/database/migrations/000609_chat_automations.up.sql:L6-L34 · chats_expanded]`.

4. **Security & Tenant-Isolation Findings**:
   - **Rolling-upgrade OAuth2 redirect URI bypass hazard**: `000599` switches source of truth from `oauth2_provider_apps.callback_url` to `redirect_uris[1]`; older replicas writing only `callback_url` silently lose admin edits and leave removed redirect URIs accepted by newer replicas `[E: coderd/database/migrations/000599_oauth2_redirect_uris_primary.up.sql:L11-L25 · oauth2_provider_apps]`.
   - **Cross-org rollback exposure**: Rolling back `000580` drops `organization_id` and ACLs from `chat_model_configs` without deleting non-default-org rows (unlike `000574` for `mcp_server_configs`), merging org-private model configs into deployment-wide visibility `[E: coderd/database/migrations/000580_chat_model_config_organization.down.sql:L1-L27 · chat_model_configs]`.
   - **Missing cross-org foreign keys**: `chats.project_id` (`000607`) and `chat_project_memories.project_id` (`000612`) use single-column FKs to `chat_projects(id)` with no composite `(organization_id, project_id)` FK or trigger enforcing organization agreement `[E: coderd/database/migrations/000607_chat_projects.up.sql:L32-L34 · chats]` `[E: coderd/database/migrations/000612_chat_project_memories.up.sql:L8-L20 · chat_project_memories]`.
   - **Role churn & over-grant on rollback**: `000587` strips `agents-access` from users, org members, and org defaults, while its `down.sql` grants `agents-access` to every non-service-account org member regardless of prior grants `[E: coderd/database/migrations/000587_remove_agents_access_role.down.sql:L4-L9 · organization_members]`. `000602` then deletes any custom role named `agents-access` and re-adds it to `organizations.default_org_member_roles` `[E: coderd/database/migrations/000602_restore_agents_access_default_role.up.sql:L3-L7 · organizations]`.
   - **Credential stripping scope**: `000606` scrubs `http(s)://...@` credentials from `chat_diff_statuses.git_remote_origin` using a case-sensitive regex `^https?://[^/]*@`, which misses uppercase schemes or non-HTTP schemes carrying credentials `[E: coderd/database/migrations/000606_chat_diff_statuses_composite_key.up.sql:L4-L6 · chat_diff_statuses]`.
   - **Supply-chain incident remediation**: `000589` unconditionally purges cached Terraform module tarballs from `files` (`created_by = uuid.Nil`, `mimetype = 'application/x-tar'`) ingested between `2026-08-31 08:00:00+00` and `2026-08-31 22:00:00+00` and clears `template_version_terraform_values.cached_module_files` `[E: coderd/database/migrations/000589_delete_tf_modules.up.sql:L20-L36 · identified_module_files]`.

5. **PL/pgSQL Lease Function Edge Cases (`000577`)**: `acquire_external_auth_link_refresh_lease` builds the lease expiry via `NOW() + (timeout_ms || ' ms')::interval` `[E: coderd/database/migrations/000577_external_auth_lock.up.sql:L4-L30 · acquire_external_auth_link_refresh_lease]`. If `timeout_ms` is `NULL`, `refresh_lease_expires_at` becomes `NULL` while still returning the row as leased; if called inside an already-open transaction, `NOW()` reflects transaction start time rather than `clock_timestamp()`, skewing lease expiration and preemption.

6. **Missing Foreign-Key Indexes & Cascading Delete Risks**:
   - `chat_organization_model_overrides` and `chat_user_model_overrides` (`000583`) reference `chat_model_configs (organization_id, id)` with `ON DELETE NO ACTION` and no index on `(organization_id, model_config_id)` (and no leading `organization_id` index on `chat_user_model_overrides`), causing sequential scans on org or model-config deletes `[E: coderd/database/migrations/000583_chat_model_override_org_scope.up.sql:L5-L39 · chat_user_model_overrides]`.
   - `chat_project_memories` (`000612`) has `created_by REFERENCES users(id) ON DELETE CASCADE` and `organization_id REFERENCES organizations(id) ON DELETE CASCADE` with no indexes on either column, causing sequential scans on user/org deletion and deleting shared project memories when a single author user is deleted `[E: coderd/database/migrations/000612_chat_project_memories.up.sql:L8-L24 · chat_project_memories]`.

7. **Schema Drift & Irreversible Rollback Patterns**:
   - Both `000596.down.sql` and `000617.down.sql` hardcode static snapshots of `codersdk` app-name-to-family registries in SQL `VALUES`/`IN` lists, creating inevitable drift from Go code and collapsing newer apps into `'ssh'` on rollback `[E: coderd/database/migrations/000596_template_usage_stats_session_usage.down.sql:L50-L86 · template_usage_stats]` `[E: coderd/database/migrations/000617_connection_logs_method_app_name.down.sql:L19-L29 · connection_logs]`.
   - `000595` and `000616` duplicate the full 240+ value `api_key_scope` enum definition verbatim to remove values, creating a fragile maintenance surface if branches reorder migrations `[E: coderd/database/migrations/000595_remove_task_permissions.up.sql:L85-L329 · api_key_scope]` `[E: coderd/database/migrations/000616_remove_chat_automation_permissions.up.sql:L104-L357 · api_key_scope]`.
   - Feature removals (`000592` to `000595` for AI Tasks; `000615` to `000616` for Chat Automations introduced in `000609` to `000611`) and several data migrations (`000574.down`, `000578.down`, `000583.up`, `000589.up`, `000591.up`, `000602.up`, `000606.down`) are intentionally destructive and cannot recover deleted data on rollback.

---

## Part 18 of 23 (90 FULL files, 9199 lines)

## Summary & Key Findings

This shard covers 90 files (9,199 lines total) in `coderd/database/migrations/`: SQL migrations `000619` through `000638` (up/down pairs), migration helper scripts (`create_fixture.sh`, `create_migration.sh`, `fix_migration_numbers.sh`), the Go migration runner (`migrate.go`), migration test suites (`migrate_test.go` and `migration000596/609/615/617/629/638_test.go`), and 39 SQL migration test fixtures (`000022` through `000313`).

### Security & Secrets Findings (SEC)
- **SEC-01 (Committed GitHub OAuth Token in Test Fixture):** `000022_initial_v0.6.6.up.sql` embeds a 40-character GitHub OAuth token literal (`gho_7oeS...WicN`, redacted) in an `api_keys` insert `[E: coderd/database/migrations/testdata/fixtures/000022_initial_v0.6.6.up.sql:L39-L39 · api_keys]`.
- **SEC-02 (Committed Unencrypted SSH Private Keys in Test Fixture):** `000022_initial_v0.6.6.up.sql` embeds two unencrypted Ed25519 OpenSSH private key blocks (redacted, for fixture users `30095c71-...` and `0ed9befc-...`) in `gitsshkeys` inserts, plus hex-encoded Terraform state blobs carrying agent auth tokens `[E: coderd/database/migrations/testdata/fixtures/000022_initial_v0.6.6.up.sql:L59-L76 · gitsshkeys]`, `[E: coderd/database/migrations/testdata/fixtures/000022_initial_v0.6.6.up.sql:L891-L898 · workspace_builds]`.

### Migration Runner & Tooling Bugs
- **Read-Only Contract Violation & Driver Leak in `migrate.go`:** `EnsureClean` states it checks migration state "without making any changes to the database", yet it calls `setup(db, migrations)`, which invokes `dbDriver.ensureVersionTable()` before checking `m.Version()` `[E: coderd/database/migrations/migrate.go:L94-L98 · setup]`, `[E: coderd/database/migrations/migrate.go:L171-L197 · EnsureClean]`. In addition, neither `Down` nor `EnsureClean` calls `m.Close()`, unlike `UpWithFS` and `Stepper` `[E: coderd/database/migrations/migrate.go:L121-L169 · Down]`, `[E: coderd/database/migrations/migrate.go:L174-L197 · EnsureClean]`.
- **Early Return Skips `git add` in `fix_migration_numbers.sh`:** When a branch renumbers migrations but has no matching `testdata/` fixtures to rename, the script returns early at line 71 and never executes `git add "${git_add_files[@]}"` at line 92 `[E: coderd/database/migrations/fix_migration_numbers.sh:L68-L94 · main]`.

### Trigger, Locking & Schema Integrity Risks
- **`workspace_secrets` Limit Trigger Gaps & Heavy Parent Lock (`000624`):** `enforce_workspace_secrets_per_build_limits` triggers only on `BEFORE INSERT` (not `BEFORE UPDATE`), allowing an `UPDATE` to bypass the 200 KiB total and 24 KiB env byte caps `[E: coderd/database/migrations/000624_workspace_secrets.up.sql:L81-L143 · enforce_workspace_secrets_per_build_limits]`. Inserting a pre-cleared row (`value IS NULL`, `cleared_at IS NOT NULL`) causes `octet_length(NEW.value)` to evaluate to `NULL`, bypassing byte checks while incrementing `new_count` `[E: coderd/database/migrations/000624_workspace_secrets.up.sql:L110-L135 · enforce_workspace_secrets_per_build_limits]`. The trigger also acquires `FOR UPDATE` on `workspace_builds` instead of `FOR NO KEY UPDATE`, blocking concurrent `KEY SHARE` locks from unrelated FKs (whereas `000621` explicitly adopted `FOR NO KEY UPDATE` to avoid this) `[E: coderd/database/migrations/000624_workspace_secrets.up.sql:L99-L99 · enforce_workspace_secrets_per_build_limits]`, `[E: coderd/database/migrations/000621_skills.up.sql:L44-L65 · enforce_skills_per_owner_limit]`. Additionally, `workspace_secrets.value_key_id` has an FK to `dbcrypt_keys(active_key_digest)` with no supporting index `[E: coderd/database/migrations/000624_workspace_secrets.up.sql:L38-L38 · workspace_secrets]`.
- **Cross-Tenant / Parent-Org FK Gaps (`000619`, `000636`):** `chat_project_instructions` stores both `project_id` and `organization_id` as independent FKs rather than a composite FK `(project_id, organization_id)` to `chat_projects` `[E: coderd/database/migrations/000619_chat_project_instructions.up.sql:L1-L9 · chat_project_instructions]`. Similarly, `organization_member_disabled_skills` has `skill_id REFERENCES skills(id)` without a composite FK tying `(skill_id, organization_id)` to `skills`, allowing schema-level references to personal, project, or cross-org skills `[E: coderd/database/migrations/000636_organization_skill_member_preferences.up.sql:L22-L29 · organization_member_disabled_skills]`.
- **`skills` Cap Trigger & ACL Indexing (`000621`, `000629`):** `enforce_skills_per_owner_limit` fires only on `BEFORE INSERT` (not `BEFORE UPDATE`) and `skills.user_acl`/`group_acl` lack GIN indexes (unlike `chat_projects` in `000623`, though `skills_organization_id_name_idx` plus the 100-skill cap bounds org scans) `[E: coderd/database/migrations/000621_skills.up.sql:L34-L79 · enforce_skills_per_owner_limit]`, `[E: coderd/database/migrations/000623_chat_project_sharing.up.sql:L16-L17 · idx_chat_projects_user_acl]`. In `000629`, the backfill `UPDATE chat_projects` rewrites every row with non-empty `user_acl` even if unchanged and does not bump `updated_at`, unlike `delete_chat_project_user_acl_on_org_member_delete` `[E: coderd/database/migrations/000629_chat_project_acl_org_member_delete.up.sql:L7-L33 · delete_chat_project_user_acl_on_org_member_delete]`.

### Rollback, Enum & Concurrency Patterns
- **Destructive Rollbacks & Table Rewrites (`000621`, `000627`, `000631`, `000635`, `000637`, `000638`):**
  - `000621.down.sql` deletes all org/project skills (`WHERE user_id IS NULL`) and reverts `enforce_user_skills_per_user_limit` to `FOR UPDATE` `[E: coderd/database/migrations/000621_skills.down.sql:L3-L51 · enforce_user_skills_per_user_limit]`.
  - `000627.down.sql` remaps `'skipped'`/`'canceled'` script timings to `'exit_failure'` (`exit_code = 255`) and rewrites `workspace_agent_script_timings` to drop enum values `[E: coderd/database/migrations/000627_workspace_agent_script_timing_skipped_canceled.down.sql:L5-L21 · workspace_agent_script_timing_status]`.
  - `000631.up.sql` omits `IF NOT EXISTS` on `ALTER TYPE workspace_agent_context_body_kind ADD VALUE 'acp_harness'`; `.down.sql` deletes `'acp_harness'` rows and rewrites `workspace_agent_context_resources` and `chat_context_resources` `[E: coderd/database/migrations/000631_agents_acp_sessions.up.sql:L1-L1 · workspace_agent_context_body_kind]`, `[E: coderd/database/migrations/000631_agents_acp_sessions.down.sql:L1-L13 · workspace_agent_context_body_kind]`.
  - `000635.up.sql` and `000637.up.sql` irreversibly delete `site_configs` keys (`agents_computer_use_provider` and `experiment_rule:mcp-tool-search`), while `000635.down.sql` drops `computer_use` overrides `[E: coderd/database/migrations/000635_chat_model_override_computer_use.up.sql:L8-L10 · site_configs]`, `[E: coderd/database/migrations/000637_delete_mcp_tool_search_experiment_rule.up.sql:L4-L4 · site_configs]`.
  - `000638` uses a 100ms `lock_timeout` retry loop (2-minute deadline) to avoid starving or deadlocking live `chatd` traffic; `.down.sql` converts `'paused'` chats to `'error'` and leaves `'paused'` in `chat_status` (note `.down.sql:L1` comments "Lock both tables up front, as the up migration does", though `.up.sql` locks only `chat_queued_messages`) `[E: coderd/database/migrations/000638_chat_queued_messages_editing_since.up.sql:L5-L27 · chat_queued_messages]`, `[E: coderd/database/migrations/000638_chat_queued_messages_editing_since.down.sql:L1-L47 · chats]`.
- **Test Harness Quirks:** `setupMigration000563Templates` stops at version `561` (`const migrationVersion = 562`, `version == migrationVersion-1`) before executing `000563`, skipping `000562` `[E: coderd/database/migrations/migrate_test.go:L2881-L2895 · setupMigration000563Templates]`. Fixture `000191_ workspace_agent_port_share.up.sql` has a leading space after the underscore in its filename `[E: coderd/database/migrations/testdata/fixtures/000191_ workspace_agent_port_share.up.sql:L1-L4 · workspace_agent_port_share]`.

---

## Part 19 of 23 (90 FULL files, 13725 lines)

## Summary & Key Findings

This shard covers 90 files (13,725 lines total): 67 SQL migration test fixtures (`coderd/database/migrations/testdata/fixtures/*.up.sql`), 3 historical full PostgreSQL data dumps (`v0.6.6`, `v0.7.12`, `v0.8.15`), the transactional migration driver (`txnmigrator.go`), core domain model methods and custom/authorized SQL queries (`modelmethods.go`, `modelqueries.go`, `pglocks.go`, `no_slim.go`, and tests), `provisionerjobs`, and the complete `coderd/database/pubsub` subsystem (`pubsub.go`, `pubsub_memory.go`, `metrics.go`, `latency.go`, `watchdog.go`, `psmock/doc.go`, and tests).

### Critical and High Severity Findings

1. **BUG (Audit Diff Corruption and Caller Slice Mutation):** `Group.Auditable` builds `membersTable` before sorting, then sorts the caller-supplied `members` slice in-place and returns the unsorted `membersTable`, breaking deterministic audit diffs and mutating caller state `[E: coderd/database/modelmethods.go:157-175 · Group.Auditable]`.
2. **BUG (Permanent Watchdog Heartbeat Death on Transient Publish Error):** `Watchdog.publishLoop` returns `err` from the `quartz.Clock.TickerFunc` callback whenever `w.ps.Publish` fails; returning a non-nil error stops `TickerFunc` permanently so heartbeats never resume after a transient Postgres or network glitch, causing `subscribeMonitor` to time out after 5 minutes `[E: coderd/database/pubsub/watchdog.go:79-92 · Watchdog.publishLoop]`.
3. **BUG (Unchecked `rows.Err()` and `rows.Close()` causing Silent Truncation plus Metric Collision):** `ListAuthorizedAIBridgeModels` and `ListAuthorizedAIBridgeClients` iterate `rows.Next()` without checking `rows.Err()` or `rows.Close()`, silently returning partial slices on stream failures, and both annotate their SQL metric comments as `ListAIBridgeModels` / `ListAIBridgeClients` instead of `ListAuthorized*` `[E: coderd/database/modelqueries.go:1036-1092 · sqlQuerier.ListAuthorizedAIBridgeModels, sqlQuerier.ListAuthorizedAIBridgeClients]`.
4. **BUG (Migration Lock / Transaction Leak and Context Bypass):** In `pgTxnDriver.ensureVersionTable`, if `CREATE TABLE IF NOT EXISTS schema_migrations` fails, the method returns early without rolling back or releasing `d.tx` / advisory lock; similarly `pgTxnDriver.Lock` leaks `d.tx` if `pg_advisory_xact_lock` fails, and `runStatement`, `SetVersion`, and `Version` ignore `d.ctx` by passing `context.Background()` `[E: coderd/database/migrations/txnmigrator.go:38-168 · pgTxnDriver.Lock, pgTxnDriver.runStatement, pgTxnDriver.SetVersion, pgTxnDriver.Version, pgTxnDriver.ensureVersionTable]`.
5. **BUG (Deadlock and Key Leak in `MemoryPubsub`):** `MemoryPubsub.Publish` holds `m.mut.RLock()` across `wg.Wait()` while synchronously awaiting listener callbacks; any listener that calls `Subscribe`, `SubscribeWithErr`, or `cancel()` deadlocks on `m.mut.Lock()`. Additionally, `cancel()` deletes listener entries but never removes empty event maps from `m.listeners`, leaking map buckets on ephemeral channels `[E: coderd/database/pubsub/pubsub_memory.go:40-84 · MemoryPubsub.subscribeGeneric, MemoryPubsub.Publish]`.
6. **BUG (Non-Idempotent Cancel Metric Drift and Goroutine Leak on `PGPubsub.Close`):** The `cancel` closure returned by `PGPubsub.subscribeQueue` decrements `current_subscribers` unconditionally without verifying that `newQ` was still present in `p.queues[event]`, so calling `cancel()` twice corrupts the gauge. In `PGPubsub.Close`, remaining `MsgQueue` instances in `p.queues` are never closed, leaking `MsgQueue.run` goroutines for any uncancelled subscribers `[E: coderd/database/pubsub/pubsub.go:323-394 · PGPubsub.subscribeQueue, PGPubsub.Close]`.
7. **PERF / INDEX (UUID Cast to Text Defeating PK Indexes and `SELECT *` Schema Fragility):** `GetTemplateUserRoles` and `GetTemplateGroupRoles` join on `users.id::text = perms.key` and `groups.id::text = perms.key`, preventing PostgreSQL primary-key UUID index lookups on `users(id)` and `groups(id)`, and project `users.*` / `groups.*` into `sqlx` structs which breaks if columns are added without matching struct tags `[E: coderd/database/modelqueries.go:222-299 · sqlQuerier.GetTemplateUserRoles, sqlQuerier.GetTemplateGroupRoles]`.
8. **AUTHZ / SCHEMA DRIFT (Exported Test-Only Mutator, Partial `WorkspaceIdentity` RBAC Mapping, Fragile String-Rewritten SQL, and Manual Scan Lists):**
   - `UpdateUserLinkRawJSON` is exported on `*sqlQuerier` in production code (used only by `oidcclaims_test.go`) and overwrites `user_links.claims` directly `[E: coderd/database/modelqueries.go:1280-1284 · sqlQuerier.UpdateUserLinkRawJSON]` `[E: coderd/database/oidcclaims_test.go:17-20 · rawUpdater]`.
   - `WorkspaceIdentity.RBACObject` omits `DormantAt`, `UserACL`, and `GroupACL` when building a `Workspace` for RBAC evaluation `[E: coderd/database/modelmethods.go:1061-1072 · WorkspaceIdentity.RBACObject]`.
   - `GetAuthorizedChatsByChatFileID` injects `\nLIMIT 1` via `strings.ReplaceAll` while returning `[]Chat` (matching a `:many` SQLC contract), and ten hand-maintained `GetAuthorized*` / `ListAuthorized*` queries manually duplicate `rows.Scan` lists (up to 51 columns in `GetAuthorizedChats`) and raw string-spliced `WHERE` clauses (`insertAuthorizedFilter`), creating high schema-drift risk `[E: coderd/database/modelqueries.go:65-1408 · sqlQuerier.GetAuthorizedChats, sqlQuerier.GetAuthorizedChatsByChatFileID, insertAuthorizedFilter]`.
9. **SEC (Committed Private Keys and OAuth Token Patterns in Migration Full-Dump Fixtures, Redacted):** The three historical pg_dump testdata files contain committed plaintext OpenSSH ed25519 private keys in `public.gitsshkeys` (2 keys in v0.6.6, 4 keys in v0.7.12, 6 keys in v0.8.15), GitHub OAuth token strings (`gho_*` format, redacted) in `public.api_keys` (v0.6.6 L50, v0.7.12 L52) and `public.user_links` (v0.8.15 L2359), and local dev DB credentials in header comments `[E: coderd/database/migrations/testdata/full_dumps/v0.6.6/000022_dump_v0.6.6.up.sql:50-87 · api_keys, gitsshkeys]` `[E: coderd/database/migrations/testdata/full_dumps/v0.7.12/000028_dump_v0.7.12.up.sql:52-111 · api_keys, gitsshkeys]` `[E: coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql:90-143 · gitsshkeys]` `[E: coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql:2359-2360 · user_links]`.
10. **MINOR BUG (Unchecked Pointer Dereference in `PGLock.String`):** `PGLock.String` dereferences `*l.Page` and `*l.Tuple` without nil guards in the `"page"` and `"tuple"` switch branches `[E: coderd/database/pglocks.go:43-70 · PGLock.String]`.

---

## Part 20 of 23 (1 FULL files, 161 lines)

- **Repository**: `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- **Manifest**: `docs/factory/_working/notes/manifest-coderd-database__part20of23.txt`
- **Coverage**: 1 / 1 FULL file, 161 / 161 lines read

## Summary & Key Findings

This shard contains a single unit test file, `coderd/database/pubsub/watchdog_test.go`, which tests `pubsub.Watchdog` using a mocked `quartz.Clock` and an in-memory `fakePubsub` stub to cover two scenarios: healthy heartbeat delivery preventing timeout (`TestWatchdog_NoTimeout`) and absent heartbeats tripping the 5-minute timeout (`TestWatchdog_Timeout`) [E: coderd/database/pubsub/watchdog_test.go:L16-L126 · TestWatchdog_NoTimeout].

### Key Findings (Testing, Reliability, and Concurrency)

1. **[TEST / GAP] Publish failure path is untested, masking a permanent ticker-stop bug in `Watchdog.publishLoop`**: `fakePubsub.Publish` unconditionally returns `nil` [E: coderd/database/pubsub/watchdog_test.go:L151-L154 · (*fakePubsub).Publish]. Cross-checking the unit under test shows `publishLoop` returns the publish error directly from the `quartz.TickerFunc` callback [E: coderd/database/pubsub/watchdog.go:L79-L92 · (*Watchdog).publishLoop], which terminates the ticker loop on a single transient publish failure rather than continuing to retry heartbeats every 15 seconds.
2. **[TEST / GAP] Subscribe failure and unsubscribe cleanup are untested**: `fakePubsub.Subscribe` always returns `(func() {}, nil)` with a no-op unsubscribe closure [E: coderd/database/pubsub/watchdog_test.go:L138-L141 · (*fakePubsub).Subscribe]. Neither test covers `Subscribe` returning an error (which immediately closes `w.timeout` in `subscribeMonitor` [E: coderd/database/pubsub/watchdog.go:L106-L110 · (*Watchdog).subscribeMonitor]) nor verifies that the returned unsubscribe callback is invoked on `Close()` or timeout.
3. **[TEST / HYGIENE] `TestWatchdog_NoTimeout` silently suppresses error logs**: `TestWatchdog_NoTimeout` configures `slogtest.Make(t, &slogtest.Options{IgnoreErrors: true})` [E: coderd/database/pubsub/watchdog_test.go:L20-L20 · TestWatchdog_NoTimeout]. While `TestWatchdog_Timeout` requires `IgnoreErrors: true` because timeout emits a `Critical` log [E: coderd/database/pubsub/watchdog_test.go:L78-L78 · TestWatchdog_Timeout] [E: coderd/database/pubsub/watchdog.go:L126-L126 · (*Watchdog).subscribeMonitor], ignoring errors in the healthy happy-path test would mask unexpected `Error` or `Critical` log emissions.
4. **[TEST / RACE] Heartbeat timer reset is not synchronized with mock clock advancement in `TestWatchdog_NoTimeout`**: After delivering a heartbeat via `sub.listener(ctx, []byte{})`, `TestWatchdog_NoTimeout` only performs a non-blocking `select` on `uut.Timeout()` and immediately advances the mock clock on the next loop iteration without trapping `TimerReset` [E: coderd/database/pubsub/watchdog_test.go:L44-L61 · TestWatchdog_NoTimeout]. Because `subscribeMonitor` receives on unbuffered `beats` before calling `tmr.Stop()` and `tmr.Reset(periodTimeout)` [E: coderd/database/pubsub/watchdog.go:L117-L122 · (*Watchdog).subscribeMonitor], clock advancement races with the timer reset across iterations.
5. **[TEST / LEAK] Missing `defer uut.Close()` and blocking unbuffered `fPS.subs` channel on early failure**: Neither `TestWatchdog_NoTimeout` nor `TestWatchdog_Timeout` registers `t.Cleanup` or `defer uut.Close()` [E: coderd/database/pubsub/watchdog_test.go:L29-L71 · TestWatchdog_NoTimeout] [E: coderd/database/pubsub/watchdog_test.go:L85-L125 · TestWatchdog_Timeout], and `fakePubsub.Subscribe` blocks unconditionally on unbuffered `f.subs` without checking context cancellation [E: coderd/database/pubsub/watchdog_test.go:L138-L141 · (*fakePubsub).Subscribe] [E: coderd/database/pubsub/watchdog_test.go:L156-L161 · newFakePubsub]. If an assertion fails before `fPS.subs` is drained, the `subscribeMonitor` goroutine leaks permanently.
6. **[TEST / GAP] Close and context-cancellation contracts for `Timeout()` channel are not asserted**: `Watchdog.Timeout()` documents that `Timeout()` must remain open (not closed) when `Close()` is called or when the parent context is canceled [E: coderd/database/pubsub/watchdog.go:L64-L77 · (*Watchdog).Timeout]. `TestWatchdog_NoTimeout` checks `uut.Timeout()` before `Close()` but does not check after `Close()`, and neither test exercises parent context cancellation [E: coderd/database/pubsub/watchdog_test.go:L63-L72 · TestWatchdog_NoTimeout].
7. **[NOTE] Security, SQLC, DB, and RBAC**: No secrets, SQL queries, schema definitions, or RBAC rules are present in this test file; it exercises only in-memory pubsub heartbeat watchdog timing logic [E: coderd/database/pubsub/watchdog_test.go:L1-L161 · package pubsub_test].

---

## Part 21 of 23 (1 FULL files, 21109 lines)

## Summary & Key Findings

This shard covers `coderd/database/querier_test.go` (21,109 lines), the primary PostgreSQL integration test suite for `database.Store` / `database.Querier` SQL queries, database triggers, check and foreign-key constraints, views, RBAC/`dbauthz` authorization queries, and concurrency primitives.

### Coverage Breadth by Domain
- **Agent & Template Telemetry / Insights**: Verifies rollup accuracy, minute-boundary cutoffs, session family attribution (`vscode`, `ssh`, `jetbrains`, `reconnecting_pty`, unknown IDEs), and regression guards ensuring JSONB `session_counts` expansion in subqueries does not multiply `tx_bytes`/`rx_bytes` or resurrect stale sessions `[E: coderd/database/querier_test.go:L48-L331 · TestGetDeploymentWorkspaceAgentStats]`, `[E: coderd/database/querier_test.go:L819-L1059 · TestGetTemplateInsightsByTemplate]`, `[E: coderd/database/querier_test.go:L1206-L1419 · TestGetWorkspaceAgentUsageStatsAndLabels]`, `[E: coderd/database/querier_test.go:L20256-L20362 · TestSessionCountsAttributeByFamily]`.
- **Provisioner Daemons, Jobs & Queue Ordering**: Tests tag/scope/provisioner matching, stale-interval and max-age filtering, human-over-prebuild priority acquisition, skipping canceled pending jobs, `FOR SHARE` provisioner key locking, and multi-daemon/mixed-status queue position calculation `[E: coderd/database/querier_test.go:L333-L817 · TestGetEligibleProvisionerDaemonsByProvisionerJobIDs]`, `[E: coderd/database/querier_test.go:L3011-L3261 · TestAcquireProvisionerJob]`, `[E: coderd/database/querier_test.go:L6061-L6677 · TestGetProvisionerJobsByIDsWithQueuePosition]`.
- **Workspaces, Builds, Prebuilds, Agents & Orchestration**: Covers template filters (`use_classic_parameter_flow`, `agents_allowed`), workspace/agent RBAC queries, 1 MiB agent log cap, proxy hostname matching, `workspace_prebuilds` view readiness, prebuild claiming, preset backoff and failure limits, build orchestration retry/delay/FK/check invariants, build deadlines, shutdown-script agent auth during stop/delete transitions, devcontainer `uuid.Nil` to SQL `NULL` handling, build metrics excluding sub-agents, and agent/context soft-delete cleanup `[E: coderd/database/querier_test.go:L1062-L1544 · TestGetAuthorizedWorkspacesAndAgentsByOwnerID]`, `[E: coderd/database/querier_test.go:L7779-L9853 · TestClaimPrebuiltWorkspaceEligibilityMatchesView]`, `[E: coderd/database/querier_test.go:L10440-L11248 · TestUpdateWorkspaceBuildOrchestrationRetryByIDMaxAttempts]`, `[E: coderd/database/querier_test.go:L12249-L12757 · TestGetAuthenticatedWorkspaceAgentAndBuildByAuthToken_ShutdownScripts]`, `[E: coderd/database/querier_test.go:L18743-L19097 · TestSoftDeleteWorkspaceAgentsPurgesContext]`.
- **Users, Organizations, RBAC, Logs, API Keys & OAuth2**: Covers user status/last-seen/system-user filters, service-account CHECK constraints, email case-insensitivity and uniqueness, implied org roles, `default_org_member_roles` resolve-at-read union (excluding `agents-access` for service accounts), custom vs system role deletion, bulk vs per-user auth role parity, DST-safe `GetUserStatusCounts` across 6 timezones, workspace quota corruption resistance, audit and connection log RBAC/filters/batch upsert write-once semantics, expired API key batch deletion, OAuth2 non-empty scope CHECK constraints, and atomic single-use deletes `[E: coderd/database/querier_test.go:L3263-L5821 · TestBatchUpsertConnectionLogs]`, `[E: coderd/database/querier_test.go:L6776-L7384 · TestGetUserStatusCounts]`, `[E: coderd/database/querier_test.go:L19370-L19560 · TestGetActiveUsersAuthorizationRolesParity]`, `[E: coderd/database/querier_test.go:L20371-L20440 · TestUpdateUserEmail]`.
- **User & Workspace Secrets**: Tests user secret CRUD, unique/target CHECK constraints, strict owner-only `dbauthz` enforcement (denying site owners and org admins), soft-delete cleanup trigger, workspace secret per-build clearing/history/pagination, cross-workspace build FK rejection, and per-build trigger caps (50 count, 204,800 total bytes, 24,576 env bytes) `[E: coderd/database/querier_test.go:L9855-L10438 · TestUserSecretsAuthorization]`, `[E: coderd/database/querier_test.go:L20820-L21109 · TestWorkspaceSecretLimits]`.
- **Chatd, AI Bridge, AI Budgets, AI Gateway Keys, Model Pricing & Usage Events**: Covers chat context hydration/dirtying, chat & chat-project user/group ACL sharing, chat file linking/dedup/eviction/prefix reads, monotonic title rank updates, message append-order ID sequencing, prompt compaction CTE reconstruction, pin ordering and constraints, labels, turn/whole-chat optimistic summary updates, chat debug run/step SQL guards and COALESCE preservation, full-text search with legacy `simple` vs `english` tsvector drain handling, unread detection, chat site config allowlisting, AI Bridge interception lifecycle/firewall/org columns, AI model pricing precedence and soft-delete, AI gateway key constraints/heartbeats, AI daily/group/member spend aggregation, over-budget user counts, org spend reporting/CSV export, and usage event daily rollup triggers `[E: coderd/database/querier_test.go:L1546-L2729 · TestChatContextHydration]`, `[E: coderd/database/querier_test.go:L11250-L12166 · TestUsageEventsTrigger]`, `[E: coderd/database/querier_test.go:L12759-L18737 · TestGetChatsSearch]`, `[E: coderd/database/querier_test.go:L19099-L20254 · TestGetAIModelPriceForProvider]`, `[E: coderd/database/querier_test.go:L20442-L20818 · TestListOrganizationAISpendUsers]`.

### Concurrency, Planner, Trigger & Security Invariants Verified
- **Postgres `SKIP LOCKED` Planner & Contention Guards**: `TestClaimPrebuiltWorkspaceClaimsOne` runs `ANALYZE` before adding a second prebuild to prevent Postgres from re-executing a `SKIP LOCKED` subquery per row in `w.id IN (...)` and claiming two workspaces `[E: coderd/database/querier_test.go:L8061-L8081 · TestClaimPrebuiltWorkspaceClaimsOne]`. `TestClaimPrebuiltWorkspaceConcurrent` verifies open claim transactions do not block subsequent claims `[E: coderd/database/querier_test.go:L8019-L8059 · TestClaimPrebuiltWorkspaceConcurrent]`. `TestUpdateWorkspaceBuildOrchestrationRetryByIDPendingGateUnderContention` verifies row-lock blocking and predicate re-evaluation when a racing retry terminalizes the row `[E: coderd/database/querier_test.go:L10541-L10668 · TestUpdateWorkspaceBuildOrchestrationRetryByIDPendingGateUnderContention]`.
- **Sequence Ordering Guard**: `TestChatMessagesSequenceCacheIsOne` inspects `pg_sequences` to enforce `cache_size = 1` on `chat_messages_id_seq` so concurrent sessions cannot commit inverted message IDs `[E: coderd/database/querier_test.go:L13319-L13334 · TestChatMessagesSequenceCacheIsOne]`.
- **Cross-Tenant & Hijack Prevention**: `TestUpsertWorkspaceAppCannotRebindAcrossWorkspaces` proves `UpsertWorkspaceApp` blocks rebinding an app ID across workspaces (including two-hop rebinds via unowned template-import agents) `[E: coderd/database/querier_test.go:L9228-L9398 · TestUpsertWorkspaceAppCannotRebindAcrossWorkspaces]`. Composite foreign keys similarly reject cross-workspace child builds and secrets `[E: coderd/database/querier_test.go:L10793-L10875 · TestUpdateWorkspaceBuildOrchestrationCompletedByIDWorkspaceMismatch]`, `[E: coderd/database/querier_test.go:L20895-L20922 · TestInsertWorkspaceSecretBuildMismatch]`.
- **Database Triggers Validated**: Org-member deletion cleans up group memberships and chat-project user ACLs `[E: coderd/database/querier_test.go:L2041-L2095 · TestChatProjectUserACLDroppedOnOrgMemberDelete]`, `[E: coderd/database/querier_test.go:L6679-L6774 · TestGroupRemovalTrigger]`; user soft-deletion wipes org memberships, group memberships, API keys, and user secrets (and blocks new secrets) `[E: coderd/database/querier_test.go:L10092-L10331 · TestOrgMembersSoftDeleteTrigger]`; org soft-deletion blocks when workspaces, templates, provisioner keys, groups, or members exist `[E: coderd/database/querier_test.go:L7465-L7625 · TestOrganizationDeleteTrigger]`; agent names are enforced unique per workspace build `[E: coderd/database/querier_test.go:L9000-L9226 · TestWorkspaceAgentNameUniqueTrigger]`; `usage_events` trigger rolls up `dc_managed_agents_v1`, `hb_ai_seats_v1` (max), and `hb_agent_runtime_v1` (sum) and raises on unknown types `[E: coderd/database/querier_test.go:L11250-L11537 · TestUsageEventsTrigger]`.

### Findings, Gaps, Flakiness & Defects
1. **Disabled System-User Protection with Inverted Test Assertions**: `TestUpdateSystemUser` contains a TODO noting that the Postgres trigger blocking edits, soft-deletes, and role grants on system users (`PrebuildsSystemUserID`) was disabled and the test assertions were inverted to `require.NoError(t, err)`, leaving system users mutable in SQL `[E: coderd/database/querier_test.go:L3372-L3422 · TestUpdateSystemUser]`.
2. **`time.Sleep` in Loop & Fixed-Duration Negative Assertion**: `TestQueuePosition` sleeps `time.Millisecond` across 10 iterations to space `created_at` timestamps instead of passing explicit timestamps (a potential flake under slow clocks/VMs and avoidable per repo `TESTING.md` rules) `[E: coderd/database/querier_test.go:L3027-L3038 · TestQueuePosition]`. `TestUpdateWorkspaceBuildOrchestrationRetryByIDPendingGateUnderContention` uses `require.Never(..., time.Second, ...)` to confirm row-lock contention `[E: coderd/database/querier_test.go:L10653-L10660 · TestUpdateWorkspaceBuildOrchestrationRetryByIDPendingGateUnderContention]`.
3. **Duplicate Subtest Name in `TestBatchUpsertConnectionLogs`**: `"NullConnectionIDEvents"` is declared twice (with `RxBytesValid`/`TxBytesValid` set to `false` then `true`), causing Go to auto-suffix the second subtest as `#01` `[E: coderd/database/querier_test.go:L5525-L5566 · TestBatchUpsertConnectionLogs]`, `[E: coderd/database/querier_test.go:L5692-L5733 · TestBatchUpsertConnectionLogs]`.
4. **Global Mutable State Preventing Parallelism**: Three chat ACL tests omit `t.Parallel()` (`//nolint:tparallel,paralleltest`) because they toggle the package-global `rbac.SetChatACLDisabled` flag `[E: coderd/database/querier_test.go:L1925-L1933 · TestGetAuthorizedChatsACLSharing]`, `[E: coderd/database/querier_test.go:L2205-L2213 · TestGetAuthorizedChatsACLSharingGroupACL]`, `[E: coderd/database/querier_test.go:L2307-L2315 · TestGetAuthorizedChatsByChatFileIDACLSharing]`.
5. **Ignored Error & Surprising Trigger Count Message**: `TestOrganizationDeleteTrigger/UserDeletedButNotRemovedFromOrg` discards the error returned by `db.UpdateUserDeletedByID(ctx, userB.ID)` `[E: coderd/database/querier_test.go:L7613-L7615 · TestOrganizationDeleteTrigger]`. Both `MemberExists` (2 members added) and `UserDeletedButNotRemovedFromOrg` (3 members added, 1 deleted) assert `"has 1 members"`, reflecting that the DB trigger caps or reports a count of 1 rather than the true active member count `[E: coderd/database/querier_test.go:L7559-L7624 · TestOrganizationDeleteTrigger]`.
6. **Broken Format Specifiers & Stale Assertion Messages**: `TestGetUserStatusCounts` uses invalid format verb `%n` instead of `%d` in four assertion messages `[E: coderd/database/querier_test.go:L6912-L6916 · TestGetUserStatusCounts]`, `[E: coderd/database/querier_test.go:L7085-L7089 · TestGetUserStatusCounts]`, `[E: coderd/database/querier_test.go:L7290-L7294 · TestGetUserStatusCounts]`, `[E: coderd/database/querier_test.go:L7365-L7369 · TestGetUserStatusCounts]`. `TestGetProvisionerJobsByIDsWithQueuePosition_OrderValidation` checks `len == 6` with message `"expected 7 jobs"` `[E: coderd/database/querier_test.go:L6585-L6585 · TestGetProvisionerJobsByIDsWithQueuePosition_OrderValidation]`.
7. **Unescaped `ILIKE` Wildcards Documented as Behavior**: `TestGetChatsFilter` codifies that `TitleQuery` does not escape SQL `ILIKE` metacharacters (`%` and `_`), so `"100%"` matches `"1001 things"` and `"user_name"` matches `"user-name config"` `[E: coderd/database/querier_test.go:L18279-L18282 · TestGetChatsFilter]`.
8. **Inconsistent `testing.Short()` Skips & DB Harness**: Approximately 22 older tests skip under `testing.Short()` and manually run `testSQLDB(t)` + `migrations.Up(sqlDB)`, while newer tests use `dbtestutil.NewDB(t)` unconditionally without `testing.Short()` guards `[E: coderd/database/querier_test.go:L48-L59 · TestGetDeploymentWorkspaceAgentStats]`, `[E: coderd/database/querier_test.go:L200-L209 · TestGetDeploymentWorkspaceAgentUsageStats]`.
9. **Secret Hygiene**: All credential-like values in the file are synthetic test placeholders (`"test-key"`, `"sk-a...efgh"`, `"sk-u...byok"`, `"key_test__1"`); no real secrets are present.

---

## Part 22 of 23 (78 FULL files, 15930 lines)

- Module: `coderd-database`
- Shard: `coderd-database__part22of23`
- Scope: `coderd/database/queries/` (`README.md` through `workspaceappstats.sql`)
- Pinned HEAD: `9839406ff7c97859434761d2a356d7b07183502d`
- Totals: 78 files, 15,930 lines, 15,930 lines read (100% FULL)

## Summary & Key Findings

1. **Security: SQL `SIMILAR TO` wildcard injection in workspace proxy hostname matching.** `GetWorkspaceProxyByHostname` validates `@hostname` with `@hostname :: text SIMILAR TO '[a-zA-Z0-9._-]+'` and then matches proxy URLs via `url SIMILAR TO '[^:]*://' || @hostname :: text || '([:/]%)*'`, while also matching wildcard hostnames with `LIKE replace(wildcard_hostname, '*', '%')` [E: coderd/database/queries/proxies.sql:L102-L131 · GetWorkspaceProxyByHostname]. Because underscore (`_`) is permitted in `@hostname` and acts as a single-character wildcard in PostgreSQL `SIMILAR TO` (and `LIKE`), a crafted hostname containing underscores can falsely match an unintended workspace proxy access URL.
2. **Bug: Inverted RBAC `'member'` role filter across all three paginated user/member queries.** `GetUsers`, `GetGroupMembersByGroupIDPaginated`, and `PaginatedOrganizationMembers` all implement the "if `'member'` is included, show everyone" rule as `cardinality(@rbac_role :: text[]) > 0 AND 'member' != ANY(@rbac_role :: text[])` [E: coderd/database/queries/users.sql:L511-L517 · GetUsers], [E: coderd/database/queries/groupmembers.sql:L84-L90 · GetGroupMembersByGroupIDPaginated], [E: coderd/database/queries/organizationmembers.sql:L176-L182 · PaginatedOrganizationMembers]. In PostgreSQL, `'member' != ANY(arr)` evaluates to true whenever `arr` contains any role other than `'member'` (such as `['member', 'owner']`), causing the filter to restrict results instead of showing all users; it must be `NOT ('member' = ANY(@rbac_role :: text[]))` (or `'member' != ALL(...)`).
3. **Bug: Multi-row subquery runtime error in `PaginatedOrganizationMembers` cursor pagination.** When `@after_id` is supplied, the cursor subquery `SELECT LOWER(users.username) FROM organization_members INNER JOIN users ON organization_members.user_id = users.id WHERE organization_members.user_id = @after_id` omits `AND organization_members.organization_id = @organization_id` (and `LIMIT 1`) [E: coderd/database/queries/organizationmembers.sql:L116-L130 · PaginatedOrganizationMembers]. If the cursor user belongs to multiple organizations, PostgreSQL raises a cardinality violation (`more than one row returned by a subquery used as an expression`).
4. **Bug: Cross-tenant/cross-org leakage and unscoped queueing in provisioner job queries.** `GetProvisionerJobsByOrganizationAndStatusWithQueuePositionAndProvisioner` builds its `pending_jobs` CTE without filtering by `@organization_id`, provisioner type, or tags, leaking global deployment-wide queue sizes and positions into an org-scoped query [E: coderd/database/queries/provisionerjobs.sql:L159-L187 · GetProvisionerJobsByOrganizationAndStatusWithQueuePositionAndProvisioner]. Similarly, `GetProvisionerJobsByIDsWithQueuePosition` ranks all `pending_jobs` against all online `unique_daemon_tags` across all organizations without matching `organization_id` or `provisioner` type [E: coderd/database/queries/provisionerjobs.sql:L84-L129 · GetProvisionerJobsByIDsWithQueuePosition].
5. **Bug: Deleted-organization budget overrides not excluded in aggregate AI cost-control queries.** While `GetUserAIBudgetOverrideWithOrganization` explicitly joins `groups` and `organizations` to exclude overrides in deleted organizations (`organizations.deleted = false`) [E: coderd/database/queries/aicostcontrol.sql:L201-L213 · GetUserAIBudgetOverrideWithOrganization], `GetOrganizationGroupsAISpend`, `GetGroupMembersAISpend`, and `GetOverBudgetUsersPerGroup` join `user_ai_budget_overrides` directly without checking `organizations.deleted = false` [E: coderd/database/queries/aicostcontrol.sql:L335-L346 · GetOrganizationGroupsAISpend], [E: coderd/database/queries/aicostcontrol.sql:L446-L461 · GetGroupMembersAISpend], [E: coderd/database/queries/aicostcontrol.sql:L532-L542 · GetOverBudgetUsersPerGroup]. A user with a stale override in a deleted org will bypass their active group budget in rollups and over-budget counts (tracked in inline `TODO(AIGOV-527)`).
6. **Bug: `AutoArchiveInactiveChats` archives active child subagent chats, drifting from `GetAutoArchiveInactiveChatCandidates`.** `GetAutoArchiveInactiveChatCandidates` and `GetAutoArchiveInactiveChatCandidateByID` explicitly skip root chats when any unarchived descendant (`member.root_chat_id = chats_expanded.id`) is in `('running', 'interrupting', 'requires_action', 'paused')` [E: coderd/database/queries/chats.sql:L2675-L2686 · GetAutoArchiveInactiveChatCandidates], [E: coderd/database/queries/chats.sql:L2721-L2732 · GetAutoArchiveInactiveChatCandidateByID]. In contrast, `AutoArchiveInactiveChats` checks status only on the root chat `c` before cascading `SET archived = true` to all children sharing `root_chat_id` [E: coderd/database/queries/chats.sql:L3132-L3154 · AutoArchiveInactiveChats].
7. **Bug: `ExpirePrebuildsAPIKeys` fails to expire tokens for hard-deleted workspaces.** The `stale_prebuilds_workspace_session_tokens` CTE performs a `LEFT JOIN workspaces w ON w.id = upwst.workspace_id` followed by `WHERE w.owner_id <> 'c42fdf75-3097-471c-8c33-fb52454d81c0'::uuid` [E: coderd/database/queries/apikeys.sql:L147-L153 · ExpirePrebuildsAPIKeys]. When a workspace row is absent (`w.owner_id IS NULL`), `NULL <> uuid` evaluates to unknown (false), leaving orphaned prebuild session tokens unexpired; `IS DISTINCT FROM` is needed.
8. **Bug: `UpdateProvisionerDaemonLastSeenAt` cannot update rows whose `last_seen_at` is `NULL`, and status filter misclassifies offline daemons.** `UpdateProvisionerDaemonLastSeenAt` filters `WHERE id = @id AND last_seen_at <= @last_seen_at` [E: coderd/database/queries/provisionerdaemons.sql:L195-L202 · UpdateProvisionerDaemonLastSeenAt], which evaluates to unknown when `last_seen_at IS NULL` even though sibling queries explicitly handle `last_seen_at IS NULL` [E: coderd/database/queries/provisionerdaemons.sql:L38-L39 · GetProvisionerDaemonsWithStatusByOrganization], [E: coderd/database/queries/provisionerdaemons.sql:L155-L158 · DeleteOldProvisionerDaemons]. In `GetProvisionerDaemonsWithStatusByOrganization`, the `@statuses` predicate matches offline daemons when `@offline = true` even if the caller only requested `busy`, and matches offline daemons with `current_job.id IS NULL` when `idle` is requested [E: coderd/database/queries/provisionerdaemons.sql:L131-L144 · GetProvisionerDaemonsWithStatusByOrganization].
9. **Bug: Custom role updates lack system-role protection and cannot target site-wide (`organization_id IS NULL`) roles.** `DeleteCustomRole` enforces `AND is_system = false` as defense-in-depth, whereas `UpdateCustomRole` omits `AND is_system = false` [E: coderd/database/queries/roles.sql:L36-L45 · DeleteCustomRole], [E: coderd/database/queries/roles.sql:L76-L89 · UpdateCustomRole]. Both queries use `AND organization_id = @organization_id`, which fails to match site-wide custom roles where `organization_id IS NULL` (explicitly supported by `CustomRoles`) [E: coderd/database/queries/roles.sql:L11-L20 · CustomRoles].
10. **Bug: `GetUserStatusCounts` uses `SELECT DISTINCT` instead of `DISTINCT ON (usc.user_id)`.** In `latest_status_before_range`, `SELECT DISTINCT usc.user_id, usc.new_status, usc.changed_at ... ORDER BY usc.user_id, usc.changed_at DESC` returns every historical status change prior to `@start_time` rather than only each user's latest prior status [E: coderd/database/queries/insights.sql:L1022-L1037 · GetUserStatusCounts]. This bloats `ranked_status_change_per_user_per_date` and pollutes the `statuses` series list with historical statuses no longer active in the requested window [E: coderd/database/queries/insights.sql:L1066-L1079 · GetUserStatusCounts].
11. **Bug: Timezone mismatch and deleted-user leakage in `UpdateInactiveUsersToDormant` and `tailnet.sql` cleanup queries.** `UpdateInactiveUsersToDormant` casts `@last_seen_after :: timestamp` (without time zone) instead of `timestamptz` and omits `AND deleted = false`, transitioning soft-deleted users to dormant [E: coderd/database/queries/users.sql:L737-L748 · UpdateInactiveUsersToDormant]. In `tailnet.sql`, `Upsert*` writes `now() at time zone 'utc'` (timezone-naive UTC) while `CleanTailnetCoordinators`, `CleanTailnetLostPeers`, and `CleanTailnetTunnels` compare against `now() - INTERVAL '24 HOURS'` (`timestamptz`), causing cutoff skew on non-UTC database sessions [E: coderd/database/queries/tailnet.sql:L1-L31 · CleanTailnetCoordinators].
12. **Bug / Authz: Unscoped `session_id` lookups and cursor leakage in `aibridge.sql`.** In `ListAIBridgeSessions`, the `cursor_pos` CTE queries `WHERE ai.session_id = @after_session_id AND ai.ended_at IS NOT NULL` without filtering by `initiator_id` or `@authorize_filter`, even though `session_page` groups by `(ai.session_id, ai.initiator_id)` and paginates only by `(last_active_at, ai.session_id)` [E: coderd/database/queries/aibridge.sql:L360-L463 · ListAIBridgeSessions]. Likewise, `GetAIBridgeSessionTopDomains` and `ListAIBridgeSessionNetworkCalls` filter only by `afi.session_id = @session_id::text` without `@authorize_filter` or `initiator_id` [E: coderd/database/queries/aibridge.sql:L581-L663 · GetAIBridgeSessionTopDomains].
13. **Bug: Inconsistent `connection_median_latency_ms > 0` filtering drops `rx_bytes`/`tx_bytes` in usage-stats queries.** `GetDeploymentWorkspaceAgentStats` and `GetWorkspaceAgentStatsAndLabels` sum `rx_bytes` and `tx_bytes` across all rows while filtering latency percentiles with `FILTER (WHERE connection_median_latency_ms > 0)` [E: coderd/database/queries/workspaceagentstats.sql:L85-L90 · GetDeploymentWorkspaceAgentStats], [E: coderd/database/queries/workspaceagentstats.sql:L235-L249 · GetWorkspaceAgentStatsAndLabels]. In contrast, `GetDeploymentWorkspaceAgentUsageStats`, `GetWorkspaceAgentStats`, `GetWorkspaceAgentUsageStats`, and `GetWorkspaceAgentUsageStatsAndLabels` gate `rx_bytes` and `tx_bytes` behind `connection_median_latency_ms > 0`, dropping traffic metrics for zero-latency/legacy rows [E: coderd/database/queries/workspaceagentstats.sql:L107-L116 · GetDeploymentWorkspaceAgentUsageStats], [E: coderd/database/queries/workspaceagentstats.sql:L157-L171 · GetWorkspaceAgentStats], [E: coderd/database/queries/workspaceagentstats.sql:L187-L232 · GetWorkspaceAgentUsageStats], [E: coderd/database/queries/workspaceagentstats.sql:L285-L296 · GetWorkspaceAgentUsageStatsAndLabels].
14. **Bug / Schema drift: Queue ordering, `updated_at` omissions, and duplicated view projections in `chats.sql`.** Legacy `PopNextQueuedMessage` and `ReorderChatQueuedMessageToFront` order/mutate by `created_at` instead of `position`, conflicting with `GetChatQueuedMessages`, `GetChatQueuedMessageHead`, and `ReorderChatQueuedMessageToHead` [E: coderd/database/queries/chats.sql:L2144-L2179 · PopNextQueuedMessage], [E: coderd/database/queries/chats.sql:L3006-L3058 · ReorderChatQueuedMessageToHead]. `UpsertChatDiffStatus`, `UpdateChatDiffStatusReferenceURL`, and `ClearChatDiffStatusPR` omit `updated_at = NOW()` even though `GetChatDiffStatusSummary` and `GetChatsUpdatedAfter` rely on `cds.updated_at DESC` [E: coderd/database/queries/chats.sql:L2024-L2127 · UpsertChatDiffStatus], [E: coderd/database/queries/chats.sql:L2403-L2449 · GetChatDiffStatusSummary]. Sixteen write/lock queries in `chats.sql` manually duplicate the 50-column `chats_expanded` view projection, creating high schema-drift risk [E: coderd/database/queries/chats.sql:L8-L64 · ArchiveChatByID].
15. **Security / Reliability: Unescaped `LIKE`/`ILIKE` metacharacters, unbounded deletes, plaintext site secrets, and full-table scans.**
    - User search strings are interpolated into `LIKE`/`ILIKE` without escaping `%`, `_`, or `\` in `ListAIBridgeModels`, `ListAIBridgeClients`, `GetChats`, `GetGroupMembersByGroupIDPaginated`, `GetGroups`, `GetGroupsByOrganizationIDPaginated`, `PaginatedOrganizationMembers`, `GetTemplatesWithFilter`, and `GetUsers` [E: coderd/database/queries/aibridge.sql:L730-L781 · ListAIBridgeModels], [E: coderd/database/queries/chats.sql:L706-L796 · GetChats], [E: coderd/database/queries/users.sql:L476-L489 · GetUsers]. (Contrast with `GetExperimentRules` which explicitly uses `starts_with` because `_` is a `LIKE` wildcard [E: coderd/database/queries/siteconfig.sql:L410-L419 · GetExperimentRules].)
    - Unbounded multi-table or large-table deletes with no `LIMIT` exist in `DeleteOldAIBridgeRecords`, `DeleteOldNotificationMessages`, and `DeleteOldWorkspaceAgentLogs` [E: coderd/database/queries/aibridge.sql:L259-L299 · DeleteOldAIBridgeRecords], [E: coderd/database/queries/notifications.sql:L131-L138 · DeleteOldNotificationMessages], [E: coderd/database/queries/workspaceagents.sql:L276-L316 · DeleteOldWorkspaceAgentLogs].
    - `ArchiveUnusedTemplateVersions` computes `DISTINCT ON (workspace_id)` over the entire `workspace_builds` table across all templates/organizations when archiving a single template's versions [E: coderd/database/queries/templateversions.sql:L196-L210 · ArchiveUnusedTemplateVersions].
    - `site_configs` stores `derp_mesh_key` and `webpush_vapid_private_key` without `dbcrypt` key-ID columns [E: coderd/database/queries/siteconfig.sql:L26-L30 · InsertDERPMeshKey], [E: coderd/database/queries/siteconfig.sql:L165-L176 · UpsertWebpushVAPIDKeys].
    - `testadmin.sql` compiles `DisableForeignKeysAndTriggers` (`ALTER TABLE ... DISABLE TRIGGER ALL` over every base table) into the generated sqlc package [E: coderd/database/queries/testadmin.sql:L1-L20 · DisableForeignKeysAndTriggers].
    - `OIDCClaimFields` guards `jsonb_object_keys` with `jsonb_typeof(...) != 'null'` instead of `= 'object'`, risking a runtime error if `merged_claims` is a non-object JSONB value [E: coderd/database/queries/user_links.sql:L64-L82 · OIDCClaimFields].
    - `GetAuthorizationUserRoles` and `GetActiveUsersAuthorizationRoles` do not filter `organizations.deleted = false` when expanding organization member roles [E: coderd/database/queries/users.sql:L595-L725 · GetAuthorizationUserRoles].

---

## Part 23 of 23 (18 FULL files, 4223 lines)

- **Module:** `coderd-database`
- **Shard:** `coderd-database__part23of23` (Part 23 of 23)
- **Repository HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Scope:** 18 files, 4,223 total lines, 4,223 lines read (`FULL`). Covers workspace and workspace build SQLC queries, SQLC configuration (`sqlc.yaml`), transaction retry helper (`tx.go`), custom PostgreSQL driver/domain types (`types.go`), `sdk2db` converters, and database integration/unit tests for session usage, agent stats, and user/org/project skills.

## Summary & Key Findings

1. **Inverted heartbeat staleness check in `GetDeploymentWorkspaceStats` (`building_workspaces` CTE):** The predicate `updated_at - INTERVAL '30 seconds' < NOW()` is true for every past timestamp and only false if `updated_at` is more than 30 seconds in the future, meaning stalled or orphaned provisioner jobs whose heartbeats stopped hours ago remain counted as `building_workspaces` instead of checking `updated_at + INTERVAL '30 seconds' > NOW()` (or `NOW() - INTERVAL '30 seconds' < updated_at`) [E: coderd/database/queries/workspaces.sql:L766-L772 · GetDeploymentWorkspaceStats].
2. **Cursor pagination direction mismatch and missing workspace scope in `GetWorkspaceBuildsByWorkspaceID`:** The query orders results by `build_number desc` yet filters `@after_id` using `build_number > (SELECT build_number FROM workspace_builds WHERE id = @after_id)` despite the comment stating the cursor is "the last ID of the previous page" [E: coderd/database/queries/workspacebuilds.sql:L33-L64 · GetWorkspaceBuildsByWorkspaceID]. With descending order, `>` selects newer builds (the previous page) rather than older builds, and the subquery does not constrain `workspace_id = $1`, so an `@after_id` belonging to another workspace resolves that workspace's `build_number`.
3. **Missing prebuilds system-user guard in `BatchUpdateWorkspaceNextStartAt`:** While `UpdateWorkspaceAutostart`, `UpdateWorkspaceNextStartAt`, `UpdateWorkspaceTTL`, `UpdateWorkspacesTTLByTemplateID`, `UpdateWorkspaceDormantDeletingAt`, `UpdateWorkspacesDormantDeletingAtByTemplateID`, `GetWorkspacesEligibleForLifecycleAction`, and `UpdateWorkspaceBuildDeadlineByID` all exclude the hardcoded prebuilds system user UUID (`c42fdf75-3097-471c-8c33-fb52454d81c0`) [E: coderd/database/queries/workspaces.sql:L653-L716,L799-L1034 · UpdateWorkspaceAutostart..UpdateWorkspacesDormantDeletingAtByTemplateID] [E: coderd/database/queries/workspacebuilds.sql:L131-L134 · UpdateWorkspaceBuildDeadlineByID], `BatchUpdateWorkspaceNextStartAt` omits that `owner_id` guard and relies solely on callers to exclude prebuilt workspaces [E: coderd/database/queries/workspaces.sql:L678-L692 · BatchUpdateWorkspaceNextStartAt].
4. **Pointer receiver on `Actions.Value()` breaks value-based `driver.Valuer`:** `func (a *Actions) Value() (driver.Value, error)` uses a pointer receiver, unlike every other custom SQL type in `types.go` (`TemplateACL`, `ChatACL`, `WorkspaceACL`, `StringMap`, `StringMapOfInt`, `APIKeyScopes`, `CustomRolePermissions`, `AllowList`, etc.), so passing an `Actions` value directly to `database/sql` does not satisfy `driver.Valuer` [E: coderd/database/types.go:L96-L110 · Actions.Value].
5. **Subtle `Scan` bugs (`**T` unmarshal and stale state on `nil`) and `nil` JSON marshaling inconsistencies in `types.go`:**
   - `Actions.Scan`, `TemplateACL.Scan`, `ChatACL.Scan`, `AgentMetadataAggregate.Scan`, `WorkspaceACL.Scan`, `CustomRolePermissions.Scan`, and `UserLinkClaims.Scan` pass `&receiver` (`**T`) into `json.Unmarshal`; when the JSON payload is `null`, `encoding/json` zeroes the local pointer copy instead of clearing `*receiver` [E: coderd/database/types.go:L98-L208 · TemplateACL.Scan] [E: coderd/database/types.go:L323-L331 · CustomRolePermissions.Scan] [E: coderd/database/types.go:L443-L451 · UserLinkClaims.Scan].
   - `StringMap.Scan` and `AgentMetadataAggregate.Scan` return `nil` on SQL `NULL` without clearing `*m`/`*a`, risking stale data on reused receivers, whereas `StringMapOfInt.Scan` explicitly clears `*m = nil` (verified by `TestStringMapOfIntScan`) [E: coderd/database/types.go:L176-L180 · AgentMetadataAggregate.Scan] [E: coderd/database/types.go:L257-L294 · StringMap.Scan] [E: coderd/database/types_test.go:L11-L22 · TestStringMapOfIntScan].
   - `TemplateACL.Value`, `WorkspaceACL.Value`, `StringMap.Value`, `StringMapOfInt.Value`, and `CustomRolePermissions.Value` marshal a `nil` map/slice as JSON `null`, whereas `ChatACL.Value` guards `if c == nil` to emit `{}` [E: coderd/database/types.go:L128-L161 · ChatACL.Value] [E: coderd/database/types.go:L221-L223 · WorkspaceACL.Value].
6. **Fragile PostgreSQL composite parsing and unescaped formatting in `AgentIDNamePair`:** `AgentIDNamePair.Scan` uses `strings.Split(strings.Trim(v, "()"), ",")`, which fails with `"invalid format for AgentIDNamePair"` if an agent name contains a comma and corrupts names containing parentheses or Postgres composite quotes; `AgentIDNamePair.Value` formats `(%s,%s)` without escaping, unlike `NameOrganizationPair.Value` which quotes via `pq.StringArray` [E: coderd/database/types.go:L374-L430 · AgentIDNamePair.Scan].
7. **Positional column dependencies and minor SQL hygiene issues:**
   - `InsertWorkspaceResourceMetadata` omits an explicit column list in `INSERT INTO workspace_resource_metadata SELECT ...`, coupling it to physical table column order [E: coderd/database/queries/workspaceresources.sql:L42-L49 · InsertWorkspaceResourceMetadata].
   - `GetWorkspaces` constructs `**TECHNICAL_ROW**` via a positional `UNION ALL` matching `workspaces_expanded.*` plus 9 extra columns, making it fragile to view column changes [E: coderd/database/queries/workspaces.sql:L420-L472 · GetWorkspaces]; its `ORDER BY` also runs two subqueries against `users` to compare `owner_username` instead of comparing `owner_id = @requester_id` directly [E: coderd/database/queries/workspaces.sql:L399-L404 · GetWorkspaces].
   - `InsertWorkspaceBuildParameters` is annotated `:exec` yet includes a dead `RETURNING *;` clause [E: coderd/database/queries/workspacebuildparameters.sql:L1-L8 · InsertWorkspaceBuildParameters].
   - `DeleteWorkspaceACLByID` casts `'{}'::json` instead of `'{}'::jsonb` (unlike `DeleteWorkspaceACLsByOrganization`) [E: coderd/database/queries/workspaces.sql:L1118-L1133 · DeleteWorkspaceACLByID].
   - `GetActiveWorkspaceBuildsByTemplateID` filters `pj.completed_at IS NOT NULL` without checking `pj.job_status = 'succeeded'` or `workspaces.deleted = false` [E: coderd/database/queries/workspacebuilds.sql:L157-L185 · GetActiveWorkspaceBuildsByTemplateID].
   - `GetWorkspaces` uses `ILIKE` for `@has_param` and `@name` without SQL-side wildcard escaping (`%`, `_`), relying on callers if literal matching is expected [E: coderd/database/queries/workspaces.sql:L228-L240 · GetWorkspaces] [E: coderd/database/queries/workspaces.sql:L286-L291 · GetWorkspaces].
8. **Transaction retry behavior in `ReadModifyUpdate`:** Retries `sql.LevelRepeatableRead` transactions up to `maxRetries = 5` times on PostgreSQL SQLSTATE `40001` (`serialization_failure`), with no backoff, no jitter, no context cancellation check between retries, and no handling for `40P01` (`deadlock_detected`) [E: coderd/database/tx.go:L10-L49 · ReadModifyUpdate].
9. **SQLC configuration and static lint gaps:** `sqlc.yaml` disables database-backed analysis (`analyzer.database: false`) in favor of `./dump.sql`, uses manual nullability overrides to work around sqlc LEFT JOIN inference on `tasks_with_status` and `task_event_data`, and defines `do-not-use-public-schema-in-queries` with regex `[^a-z]public\.` (case-sensitive and cannot match at index 0; carries a `FIXME` to extend `sqlc-vet` to `migrations` and `dump.sql`) [E: coderd/database/sqlc.yaml:L16-L20 · sqlc.yaml] [E: coderd/database/sqlc.yaml:L172-L201 · sqlc.yaml] [E: coderd/database/sqlc.yaml:L335-L340 · sqlc.yaml].
10. **RBAC, schema invariants, and edge-case test coverage:**
    - `TestProjectSkillQueries` verifies `dbauthz` enforcement across project owner, org admin, shared reader, and other org member, notably showing that a read-only shared `reader` is authorized to call `GetProjectSkillByIDForUpdate` (acquiring a `FOR UPDATE` lock if called inside a tx) while blocked from update/delete [E: coderd/database/user_skills_test.go:L491-L515 · TestProjectSkillQueries].
    - `TestUserSkillSchemaConstants` and `TestSkillOwners` strongly pin PostgreSQL trigger (`enforce_skills_per_owner_limit`) and CHECK constraint bounds against Go constants in `coderd/x/skills`, plus verify concurrent org insert serialization without blocking `FOR KEY SHARE NOWAIT` [E: coderd/database/user_skills_test.go:L27-L74 · TestUserSkillSchemaConstants] [E: coderd/database/user_skills_test.go:L186-L229 · TestSkillOwners].
    - `TestSessionUsageResponseCapBucketBoundary` documents a boundary split where parent `template_usage_stats` rows filter by `end_time` while `template_usage_stats_session_apps` uses a fixed 30-minute boundary, causing an asymmetric `UsageTotalSeconds == 0` with `SessionFoldedAppCount == 1` when a parent row spans 45 minutes [E: coderd/database/session_usage_test.go:L234-L267 · TestSessionUsageResponseCapBucketBoundary].
    - `ProvisionerDaemonStatus` performs an unchecked string-type cast from `codersdk.ProvisionerDaemonStatus` to `database.ProvisionerDaemonStatus` without validating `.Valid()`, whereas `ConnectionLogFromAgentConnection` strictly rejects unknown connection methods and legacy types [E: coderd/database/sdk2db/sdk2db.go:L13-L58 · ConnectionLogFromAgentConnection].

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `coderd/database/.gitignore` | 1 | 1 | CONFIG | FULL | Ignores local `test/` directory under `coderd/database` `[E: coderd/database/.gitignore:1-1 · .gitignore]`. |
| `coderd/database/awsiamrds/awsiamrds.go` | 134 | 134 | SOURCE | FULL | AWS IAM RDS `database/sql` driver and `DialerConnector` wrapper generating signed RDS auth tokens per connection; leaks tokenized URL on `Open` error and ignores `ctx` in `BuildAuthToken` `[E: coderd/database/awsiamrds/awsiamrds.go:30-134 · Register]`. |
| `coderd/database/awsiamrds/awsiamrds_test.go` | 72 | 72 | TEST | FULL | Environment-gated integration test (`DBAWSIAMRDS_TEST_URL`) verifying `awsiamrds.Register`, Postgres connectivity, migrations, `SELECT 1`, and `pubsub` round-trip `[E: coderd/database/awsiamrds/awsiamrds_test.go:17-72 · TestDriver]`. |
| `coderd/database/chatfiles.go` | 59 | 59 | SOURCE | FULL | Transactional helpers `LinkChatFiles` (locks chat row before linking) and `DeleteOldChatFiles` (selects candidate unlinked file IDs and deletes with recheck) `[E: coderd/database/chatfiles.go:14-59 · DeleteOldChatFiles]`. |
| `coderd/database/chatfiles_test.go` | 41 | 41 | TEST | FULL | `sqlmock` unit test verifying `DeleteOldChatFiles` executes `SELECT` then `DELETE` inside a transaction and handles zero deleted rows when candidates were concurrently linked `[E: coderd/database/chatfiles_test.go:16-41 · TestDeleteOldChatFilesRechecksSelectedCandidates]`. |
| `coderd/database/chatmodelconfigs.go` | 21 | 21 | SOURCE | FULL | Defines `EffectiveChatModelConfigs` and `DeriveEffectiveChatModelConfigs`, scanning enabled organization configs to pick the default (`IsDefault`) config `[E: coderd/database/chatmodelconfigs.go:4-21 · DeriveEffectiveChatModelConfigs]`. |
| `coderd/database/check_constraint.go` | 110 | 110 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: scripts/dbgen/main; latest commit: 161b7233d9 feat(coderd): store the organization on AI Gateway interceptions (#31118) |
| `coderd/database/connector.go` | 19 | 19 | SOURCE | FULL | Declares `ConnectorCreator` (`driver.Driver` + `Connector`) and `DialerConnector` (`driver.Connector` + `Dialer(pq.Dialer)`) interfaces for custom Postgres drivers `[E: coderd/database/connector.go:10-19 · DialerConnector]`. |
| `coderd/database/constants.go` | 32 | 32 | SOURCE | FULL | Exports `PrebuildsSystemUserID` UUID and OAuth2 provider app client-type string constants derived from `codersdk` `[E: coderd/database/constants.go:12-32 · PrebuildsSystemUserID]`. |
| `coderd/database/db.go` | 252 | 252 | SOURCE | FULL | Core `Store` and `DBTX` interfaces, `New` constructor, `TxOptions` (isolation, retry max attempts, `BeforeSerialRetry` hook, metrics metadata), and `sqlQuerier.InTx`/`runTx` implementation `[E: coderd/database/db.go:22-252 · sqlQuerier.InTx]`. |
| `coderd/database/db2sdk/db2sdk.go` | 2577 | 2577 | SOURCE | FULL | Comprehensive DB-to-SDK conversion layer covering AI providers/budgets/bridge sessions/threads/firewall logs, users/groups/roles/orgs, templates/parameters/preview, workspace agents/apps/scripts/logs, provisioners (contains `MatchedProvisioners` max-timestamp bug), OAuth2 apps, chat/messages/debug runs/diffs/projects/MCP servers, secrets, and skills `[E: coderd/database/db2sdk/db2sdk.go:38-2577 · AIBridgeSessionThreads]`. |
| `coderd/database/db2sdk/db2sdk_internal_test.go` | 672 | 672 | TEST | FULL | White-box unit tests for `WorkspaceAgentScript` dependency validation, `aggregateTokenMetadata` JSON flattening/summing, `aggregateTokenUsage`, `aiBridgePricedModel`, `sanitizeCredentialHint`, `aiBridgeInterceptionAttribution`, and `buildAIBridgeThread` `[E: coderd/database/db2sdk/db2sdk_internal_test.go:17-672 · TestBuildAIBridgeThreadAttributionAndActions]`. |
| `coderd/database/db2sdk/db2sdk_test.go` | 1270 | 1270 | TEST | FULL | Black-box tests for `GroupMemberAISpend`, DB-backed `ProvisionerJob` status derivation, `TemplateVersionParameter`, `OAuth2ProviderApp` client type, `ChatDebugRunSummary`/`Step`/`Detail` (including malformed/JSON-null handling), `ChatMessage`/`ChatQueuedMessage`, reflection-based `TestChat_AllFieldsPopulated`, `Chat` sharing/files/errors, `PrimaryChatDiffStatus`, and `ConnectionLogType` `[E: coderd/database/db2sdk/db2sdk_test.go:28-1270 · TestChat_AllFieldsPopulated]`. |
| `coderd/database/db_test.go` | 200 | 200 | TEST | FULL | Postgres and `sqlmock` tests for `InTx` serializable retries (nested deduplication, `SerialMaxAttempts`, `BeforeSerialRetry` hook stopping/skipping), nested `InTx` reuse, and rollback error capture `[E: coderd/database/db_test.go:20-200 · TestSerializedRetryOverride]`. |
| `coderd/database/dbauthz/accesscontrol.go` | 69 | 69 | SOURCE | FULL | Defines `AccessControlStore`, `TemplateAccessControl`, and `AGPLTemplateAccessControlStore` (preserves existing deprecation, permits clearing deprecation via refetch+update) `[E: coderd/database/dbauthz/accesscontrol.go:15-69 · AccessControlStore]`. |
| `coderd/database/dbauthz/customroles_test.go` | 491 | 491 | TEST | FULL | DB-backed RBAC tests verifying `InsertCustomRole` and `UpdateCustomRole` prevent privilege escalation, block invalid/negative/wildcard/member perms on non-system roles, and gate `IsSystem` roles on `ResourceSystem` create/update `[E: coderd/database/dbauthz/customroles_test.go:23-491 · TestSystemRoles]`. |
| `coderd/database/dbauthz/dbauthz.go` | 10098 | 10098 | SOURCE | FULL | Complete RBAC authorization decorator (`querier`) over `database.Store`, defining `NotAuthorizedError`/`ErrNoActor`, 27 internal service `rbac.Subject` definitions and `As*` helpers, generic `insert`/`fetch`/`update`/`deleteQ`/`fetchWithPostFilter`/`prepareSQLFilter` wrappers, role/custom-role anti-escalation logic, transaction re-wrapping (`InTx`), and per-method authorization for all store queries. |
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
| `coderd/database/dbmetrics/querymetrics.go` | 7370 | 7370 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: scripts/dbgen; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/dbmock/dbmock.go` | 13529 | 13529 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: MockGen; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/dbmock/doc.go` | 4 | 4 | SOURCE | FULL | Package doc and `//go:generate go tool mockgen` directive generating `dbmock.go` for `database.Store`. |
| `coderd/database/dbpurge/dbpurge.go` | 485 | 485 | SOURCE | FULL | Periodic 10-minute background purger (`AsDBPurge`) running retention-based batched deletions and `chat_messages.search_tsv` backfill/reindexing under `LockIDDBPurge` with Prometheus duration/count/backfill metrics. |
| `coderd/database/dbpurge/dbpurge_internal_test.go` | 45 | 45 | TEST | FULL | Internal test invoking `instance.purgeTick` under `AsDBPurge` with real RBAC authorizer and empty `DeploymentValues` (leaving retention-gated deletes unexercised). |
| `coderd/database/dbpurge/dbpurge_test.go` | 3403 | 3403 | TEST | FULL | Comprehensive unit/integration tests for `dbpurge` covering metrics, lock contention, retention read error isolation, purging of stats/logs/daemons/audit/prebuilds/telemetry/orchestrations/connection logs/AI Bridge/boundary/API keys/chat debug/chats/chat files (including concurrent link races), and `search_tsv` backfill and stale config reindexing. |
| `coderd/database/dbrollup/dbrollup.go` | 182 | 182 | SOURCE | FULL | Background `Rolluper` service running clock-aligned 5-minute intervals under `dbauthz.AsSystemRestricted` and advisory lock `LockIDDBRollup` to run `UpsertTemplateUsageStats`. |
| `coderd/database/dbrollup/dbrollup_test.go` | 264 | 264 | TEST | FULL | Tests `Rolluper` clean shutdown (with `goleak`), cross-instance locking exclusion via `wrapUpsertDB`, and 6-month window rollup into `template_usage_stats` and `template_usage_stats_session_apps`. |
| `coderd/database/dbtestutil/broker.go` | 233 | 233 | SOURCE | FULL | `Broker` managing per-test Postgres DB creation from template DBs, `coder_testing` tracking DB initialization, cleaner subprocess startup, ref-counted teardown, and stack-based test package discovery. |
| `coderd/database/dbtestutil/broker_internal_test.go` | 13 | 13 | TEST | FULL | Unit test verifying `getTestPackageName` resolves the calling test's package path (`coderd/database/dbtestutil`). |
| `coderd/database/dbtestutil/cleaner.go` | 210 | 210 | SOURCE | FULL | Self-reexec orphan DB cleaner hijacking `init()` via `DB_CLEANER_MAGIC`; waits for parent stdin EOF then drops un-dropped `test_databases` rows for `process_uuid`. |
| `coderd/database/dbtestutil/coder_testing.sql` | 18 | 18 | SCHEMA_MIGRATION | FULL | Idempotent advisory-locked DDL initializing the `test_databases` tracking table, index, and metadata columns in `coder_testing`. |
| `coderd/database/dbtestutil/db.go` | 347 | 347 | SOURCE | FULL | `NewDB`/`NewDBWithSQLDB` test helpers configuring `America/St_Johns` TZ, `jit = off`, `WithSerialRetryCount(1)`, pubsub, `DumpOnFailure`, `PGDump`/`PGDumpSchemaOnly`, `normalizeDump`, and deprecated `DisableForeignKeysAndTriggers`. |
| `coderd/database/dbtestutil/db_internal_test.go` | 32 | 32 | TEST | FULL | Unit test confirming `normalizeDump` strips `\restrict` and `\unrestrict` psql meta-commands while preserving valid SQL. |
| `coderd/database/dbtestutil/driver.go` | 79 | 79 | SOURCE | FULL | Test `Driver` and `Connector` implementing `database.DialerConnector` around `lib/pq` to capture opened `driver.Conn` handles on a channel. |
| `coderd/database/dbtestutil/postgres.go` | 498 | 498 | SOURCE | FULL | Postgres test connection discovery, dockertest container lifecycle (`coder-test-postgres`), `Open`/`OpenContainerized`, and advisory-locked migration-hashed template DB creation. |
| `coderd/database/dbtestutil/postgres_test.go` | 122 | 122 | TEST | FULL | Tests `dbtestutil.Open` and `WithDBFrom` template cloning (valid/invalid cases) plus skipped manual panic/timeout orphan-cleanup tests. |
| `coderd/database/dbtestutil/tx.go` | 106 | 106 | SOURCE | FULL | `StartTx` (concurrent open transaction handle for race tests) and `StartRolledBackTx` (auto-rollback transaction store for fast isolated subtests). |
| `coderd/database/dbtestutil/workspacebuildorchestrations.go` | 32 | 32 | SOURCE | FULL | `sqlx`-based test helper reading a `workspace_build_orchestrations` row by `parent_build_id` directly via `SELECT *`. |
| `coderd/database/dbtime/dbtime.go` | 30 | 30 | SOURCE | FULL | Postgres timestamp helpers `Now` (UTC microsecond-rounded), `Time` (microsecond-rounded, preserves TZ with FIXME), `StartOfDay`, and `StartOfMonth`. |
| `coderd/database/dump.sql` | 6074 | 6074 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: 'make coderd/database/generate'; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/errors.go` | 111 | 111 | SOURCE | FULL | PostgreSQL error classification helpers (`IsSerializedError`, `IsUniqueViolation`, `IsForeignKeyViolation`, `IsCheckViolation`, `IsQueryCanceledError`, `IsWorkspaceAgentLogsLimitError`, `IsProvisionerJobLogsLimitError`). |
| `coderd/database/foreign_key_constraint.go` | 187 | 187 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: scripts/dbgen/main; latest commit: d1f308d9f3 feat: let organization members turn off organization skills in chats (#31134) |
| `coderd/database/gen/dump/main.go` | 221 | 221 | SOURCE | FULL | Schema dump generator booting containerized or embedded Postgres V13 (with UTC TZ), running `migrations.Up`, dumping schema via `PGDumpSchemaOnly`, and atomically writing `dump.sql`. |
| `coderd/database/generate.sh` | 78 | 78 | SOURCE | FULL | Codegen orchestrator dumping schema, running `sqlc generate`, merging `queries/*.sql.go` into `queries.sql.go`, rewriting `Querier`/`Queries`, running `goimports` and `scripts/dbgen`, and executing `go test ./gentest`. |
| `coderd/database/gentest/doc.go` | 8 | 8 | SOURCE | FULL | Package doc comment explaining why `gentest` is isolated from `coderd/database` to avoid circular/stale `dbmock` build failures during codegen. |
| `coderd/database/gentest/modelqueries_test.go` | 183 | 183 | TEST | FULL | AST-based test verifying manual authorized queries in `modelqueries.go` match `rows.Scan()` and `QueryContext()` arguments of their sqlc-generated counterparts. |
| `coderd/database/gentest/models_test.go` | 134 | 134 | TEST | FULL | Reflection/enum tests validating `ResourceType` coverage in `codersdk` and base-table-subset invariants for expanded SQL views (`Template`, `TemplateVersion`, `WorkspaceBuild`, `Workspace`, `Chat`). |
| `coderd/database/legacy_chat_provider_compat.go` | 44 | 44 | SOURCE | FULL | Legacy `ChatProvider` and `InsertChatProviderParams` structs retained solely for `dbgen.ChatProvider` test fixture compatibility. |
| `coderd/database/lock.go` | 59 | 59 | SOURCE | FULL | Sequential advisory lock ID constants (`LockIDDeploymentSetup`..`LockIDNotifyUnpricedAIModels`, with 2 deprecated reserved IDs) and FNV-1 64-bit `GenLockID` helpers for chat locks. |
| `coderd/database/lock_internal_test.go` | 52 | 52 | TEST | FULL | Verifies hashed chat instruction advisory lock IDs are pairwise distinct and do not collide with any sequential `LockID*` constant. |
| `coderd/database/migrations/000001_base.down.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Drops base v1/v2 tables (`licenses`, `api_keys`, `organization_members`, `organizations`, `users`) and `login_type` enum. |
| `coderd/database/migrations/000001_base.up.sql` | 81 | 81 | SCHEMA_MIGRATION | FULL | Creates `login_type` enum and base tables `users`, `organizations`, `organization_members`, `api_keys`, and `licenses` with unique/FK indexes. |
| `coderd/database/migrations/000002_templates.down.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Drops `template_versions`, `templates`, `provisioner_type` enum, and `files`. |
| `coderd/database/migrations/000002_templates.up.sql` | 60 | 60 | SCHEMA_MIGRATION | FULL | Creates `files`, `provisioner_type` enum (`echo`, `terraform`), `templates`, and `template_versions` with org/name uniqueness indexes. |
| `coderd/database/migrations/000003_workspaces.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_transition` enum and `workspaces` table. |
| `coderd/database/migrations/000003_workspaces.up.sql` | 23 | 23 | SCHEMA_MIGRATION | FULL | Creates `workspaces` table (with `ON DELETE RESTRICT` FKs and partial case-insensitive unique name index) and `workspace_transition` enum. |
| `coderd/database/migrations/000004_jobs.down.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Drops `workspace_builds`, `parameter_values`, `parameter_schemas`, parameter enums, `workspace_agents`, `workspace_resources`, `provisioner_job_logs`, log enums, `provisioner_jobs`, job enums, and `provisioner_daemons`. |
| `coderd/database/migrations/000004_jobs.up.sql` | 178 | 178 | SCHEMA_MIGRATION | FULL | Creates provisioner, agent, parameter, and build schema (`provisioner_daemons`, `provisioner_jobs`, `provisioner_job_logs`, `workspace_resources`, `workspace_agents`, `parameter_schemas`, `parameter_values`, `workspace_builds`, and associated enums). |
| `coderd/database/migrations/000005_gitsshkey.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `gitsshkeys` table. |
| `coderd/database/migrations/000005_gitsshkey.up.sql` | 7 | 7 | SCHEMA_MIGRATION | FULL | Creates `gitsshkeys` table storing per-user `private_key` and `public_key` text columns referencing `users(id)`. |
| `coderd/database/migrations/000006_workspace_autostartstop.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `autostart_schedule` and `autostop_schedule` columns from `workspaces`. |
| `coderd/database/migrations/000006_workspace_autostartstop.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds nullable `autostart_schedule` and `autostop_schedule` text columns to `workspaces`. |
| `coderd/database/migrations/000007_user_status.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `users.status` column and `user_status` enum. |
| `coderd/database/migrations/000007_user_status.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Creates `user_status` enum (`active`, `suspended`) and adds `users.status` defaulting to `'active'`. |
| `coderd/database/migrations/000008_rbac_roles.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `rbac_roles` column from `users`. |
| `coderd/database/migrations/000008_rbac_roles.up.sql` | 18 | 18 | SCHEMA_MIGRATION | FULL | Adds `users.rbac_roles text[]`, backfills `member` and first-org membership for all users, and grants `admin` to the earliest user. |
| `coderd/database/migrations/000009_agent_directory.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `directory` column from `workspace_agents`. |
| `coderd/database/migrations/000009_agent_directory.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `directory varchar(4096) NOT NULL DEFAULT ''` to `workspace_agents`. |
| `coderd/database/migrations/000010_audit_logs.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `audit_logs` table, `audit_action` enum, and `resource_type` enum. |
| `coderd/database/migrations/000010_audit_logs.up.sql` | 37 | 37 | SCHEMA_MIGRATION | FULL | Creates `resource_type` and `audit_action` enums, `audit_logs` table, and btree indexes on `time DESC`, `user_id`, `organization_id`, and `resource_id`. |
| `coderd/database/migrations/000011_template_description.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `description` column from `templates`. |
| `coderd/database/migrations/000011_template_description.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `description varchar(128) NOT NULL DEFAULT ''` to `templates`. |
| `coderd/database/migrations/000012_template_version_readme.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Renames `template_versions.readme` back to `description`. |
| `coderd/database/migrations/000012_template_version_readme.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Renames `template_versions.description` to `readme`. |
| `coderd/database/migrations/000013_autostop_ttl.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspaces.ttl` and re-adds nullable `autostop_schedule` text column. |
| `coderd/database/migrations/000013_autostop_ttl.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Replaces `workspaces.autostop_schedule` with nullable `ttl BIGINT`. |
| `coderd/database/migrations/000014_provisioner_daemons_organization_id.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Re-adds nullable `organization_id uuid` to `provisioner_daemons`. |
| `coderd/database/migrations/000014_provisioner_daemons_organization_id.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `organization_id` column from `provisioner_daemons`. |
| `coderd/database/migrations/000015_workspacebuild_deadline.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `deadline` column from `workspace_builds`. |
| `coderd/database/migrations/000015_workspacebuild_deadline.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `deadline TIMESTAMPTZ NOT NULL DEFAULT '0001-01-01 00:00:00+00:00'` to `workspace_builds`. |
| `coderd/database/migrations/000016_api_key_lifetime.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `lifetime_seconds` column from `api_keys`. |
| `coderd/database/migrations/000016_api_key_lifetime.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `lifetime_seconds bigint NOT NULL DEFAULT 86400` (24h) to `api_keys`. |
| `coderd/database/migrations/000017_drop_member_roles.down.sql` | 11 | 11 | SCHEMA_MIGRATION | FULL | Appends `'member'` to `users.rbac_roles` and `'organization-member:' |
| `coderd/database/migrations/000017_drop_member_roles.up.sql` | 11 | 11 | SCHEMA_MIGRATION | FULL | Removes `'member'` from `users.rbac_roles` and `'organization-member:' |
| `coderd/database/migrations/000018_provisioner_job_type_dry_run.down.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Broken copy-pasted down migration deleting `audit_logs` for `git_ssh_key`/`api_key` instead of reverting `provisioner_job_type`. |
| `coderd/database/migrations/000018_provisioner_job_type_dry_run.up.sql` | 11 | 11 | SCHEMA_MIGRATION | FULL | Recreates `provisioner_job_type` enum to add `'template_version_dry_run'` and casts `provisioner_jobs.type`. |
| `coderd/database/migrations/000019_drop_org_user_parameter_scope.down.sql` | 10 | 10 | SCHEMA_MIGRATION | FULL | Recreates `parameter_scope` enum restoring `'organization'` and `'user'` values. |
| `coderd/database/migrations/000019_drop_org_user_parameter_scope.up.sql` | 11 | 11 | SCHEMA_MIGRATION | FULL | Deletes `'organization'` and `'user'` rows from `parameter_values` and narrows `parameter_scope` enum to `template`, `import_job`, `workspace`. |
| `coderd/database/migrations/000020_workspace_apps.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_apps` table. |
| `coderd/database/migrations/000020_workspace_apps.up.sql` | 12 | 12 | SCHEMA_MIGRATION | FULL | Creates `workspace_apps` table referencing `workspace_agents(id) ON DELETE CASCADE` with `UNIQUE(agent_id, name)`. |
| `coderd/database/migrations/000021_template_autobuild_constraints.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `max_ttl` and `min_autostart_interval` columns from `templates`. |
| `coderd/database/migrations/000021_template_autobuild_constraints.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `max_ttl` (default 168h in ns) and `min_autostart_interval` (default 1h in ns) bigint columns to `templates`. |
| `coderd/database/migrations/000022_template_created_by.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `created_by` column from `templates`. |
| `coderd/database/migrations/000022_template_created_by.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds nullable `created_by uuid REFERENCES users(id) ON DELETE RESTRICT` to `templates`. |
| `coderd/database/migrations/000023_template_created_by_not_null.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `NOT NULL` constraint on `templates.created_by`. |
| `coderd/database/migrations/000023_template_created_by_not_null.up.sql` | 14 | 14 | SCHEMA_MIGRATION | FULL | Backfills NULL `templates.created_by` with earliest org member and enforces `SET NOT NULL`. |
| `coderd/database/migrations/000024_site_config.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `site_configs` table. |
| `coderd/database/migrations/000024_site_config.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Creates `site_configs` key/value table (`key varchar(256) UNIQUE`, `value varchar(8192)`). |
| `coderd/database/migrations/000025_workspace_build_reason.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `workspace_builds.reason` column and `build_reason` enum. |
| `coderd/database/migrations/000025_workspace_build_reason.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Creates `build_reason` enum (`initiator`, `autostart`, `autostop`) and adds `workspace_builds.reason` defaulting to `'initiator'`. |
| `coderd/database/migrations/000026_allow_template_name_re_use.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Restores case-sensitive partial unique index, global lowercase unique index, and `(organization_id, name)` unique constraint on `templates`. |
| `coderd/database/migrations/000026_allow_template_name_re_use.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Replaces global/unconditional template name uniqueness with partial case-insensitive unique index `(organization_id, lower(name)) WHERE deleted = false`. |
| `coderd/database/migrations/000027_apikey_ip.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `ip_address` column from `api_keys`. |
| `coderd/database/migrations/000027_apikey_ip.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `ip_address inet NOT NULL DEFAULT '0.0.0.0'` to `api_keys`. |
| `coderd/database/migrations/000028_wireguard.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops WireGuard node IPv6, node public key, and disco public key columns from `workspace_agents`. |
| `coderd/database/migrations/000028_wireguard.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `wireguard_node_ipv6`, `wireguard_node_public_key`, and `wireguard_disco_public_key` with zeroed defaults to `workspace_agents`. |
| `coderd/database/migrations/000029_variable_order.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `index` column from `parameter_schemas`. |
| `coderd/database/migrations/000029_variable_order.up.sql` | 15 | 15 | SCHEMA_MIGRATION | FULL | Adds `parameter_schemas.index integer`, backfills `row_number() OVER (PARTITION BY job_id ORDER BY name)`, and sets `NOT NULL`. |
| `coderd/database/migrations/000030_template_version_created_by.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `created_by` column from `template_versions`. |
| `coderd/database/migrations/000030_template_version_created_by.up.sql` | 13 | 13 | SCHEMA_MIGRATION | FULL | Adds nullable `template_versions.created_by uuid REFERENCES users(id) ON DELETE RESTRICT` and backfills from parent `templates.created_by`. |
| `coderd/database/migrations/000031_agent_auth_instance_id.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Narrows `workspace_agents.auth_instance_id` back to `character varying(64)`. |
| `coderd/database/migrations/000031_agent_auth_instance_id.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Widens `workspace_agents.auth_instance_id` from `varchar(64)` to unbounded `character varying`. |
| `coderd/database/migrations/000032_oidc.down.sql` | 7 | 7 | SCHEMA_MIGRATION | FULL | Recreates `login_type` enum without `'oidc'` and casts `api_keys.login_type` (fails if OIDC rows exist). |
| `coderd/database/migrations/000032_oidc.up.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Recreates `login_type` enum adding `'oidc'` and casts `api_keys.login_type`. |
| `coderd/database/migrations/000033_resource_metadata.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_resource_metadata` table if it exists. |
| `coderd/database/migrations/000033_resource_metadata.up.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Creates `workspace_resource_metadata` key/value/sensitive table with composite PK `(workspace_resource_id, key)` and `ON DELETE CASCADE` FK to `workspace_resources`. |
| `coderd/database/migrations/000034_remove_admin_role.down.sql` | 22 | 22 | SCHEMA_MIGRATION | FULL | Maps `template-admin`, `user-admin`, and `owner` roles in `users.rbac_roles` back to `admin`. |
| `coderd/database/migrations/000034_remove_admin_role.up.sql` | 20 | 20 | SCHEMA_MIGRATION | FULL | Promotes earliest `admin` user to `owner` and converts remaining `admin` roles to `template-admin` plus `user-admin`. |
| `coderd/database/migrations/000035_linked_user_id.down.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Drops `user_links` and `users.login_type`; re-adds OAuth columns to `api_keys` (omits `oauth_id_token`, no token backfill). |
| `coderd/database/migrations/000035_linked_user_id.up.sql` | 70 | 70 | SCHEMA_MIGRATION | FULL | Creates `user_links`, migrates latest non-password OAuth tokens from `api_keys`, drops `api_keys` OAuth columns, adds and backfills `users.login_type`. |
| `coderd/database/migrations/000036_template_icon.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `templates.icon`. |
| `coderd/database/migrations/000036_template_icon.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `templates.icon VARCHAR(256) NOT NULL DEFAULT ''`. |
| `coderd/database/migrations/000037_jwt_licenses.down.sql` | 7 | 7 | SCHEMA_MIGRATION | FULL | Deletes all `licenses`, drops `jwt`/`exp`, renames `uploaded_at` to `created_at`, re-adds `license jsonb`. |
| `coderd/database/migrations/000037_jwt_licenses.up.sql` | 10 | 10 | SCHEMA_MIGRATION | FULL | Deletes all `licenses`, drops `license`, renames `created_at` to `uploaded_at`, adds unique `jwt text` and `exp timestamptz`. |
| `coderd/database/migrations/000038_template_max_ttl_cap_7_days.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | No-op comment (cannot reverse 7-day `max_ttl` clamp). |
| `coderd/database/migrations/000038_template_max_ttl_cap_7_days.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Caps `templates.max_ttl` at 7 days (`604800000000000` ns) with note that cap later increased to 30 days. |
| `coderd/database/migrations/000039_add_workspace_agent_version.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_agents.version`. |
| `coderd/database/migrations/000039_add_workspace_agent_version.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `workspace_agents.version text NOT NULL DEFAULT ''` with column comment. |
| `coderd/database/migrations/000040_audit_addtl_fields.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `additional_fields`, `request_id`, and `resource_icon` from `audit_logs`. |
| `coderd/database/migrations/000040_audit_addtl_fields.up.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Adds `additional_fields`, `request_id`, and `resource_icon` to `audit_logs` with backfill defaults, then drops defaults. |
| `coderd/database/migrations/000041_tailnet.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Re-adds `wireguard_node_ipv6`, `wireguard_node_public_key`, and `wireguard_disco_public_key` with zeroed defaults on `workspace_agents`. |
| `coderd/database/migrations/000041_tailnet.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops legacy WireGuard columns from `workspace_agents`. |
| `coderd/database/migrations/000042_agent_stats.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `agent_stats` table. |
| `coderd/database/migrations/000042_agent_stats.up.sql` | 16 | 16 | SCHEMA_MIGRATION | FULL | Creates `agent_stats` telemetry table (no FKs) with B-tree indexes on `created_at` and `user_id`. |
| `coderd/database/migrations/000043_workspace_last_used.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspaces.last_used_at`. |
| `coderd/database/migrations/000043_workspace_last_used.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `workspaces.last_used_at timestamp NOT NULL` with zero-time default. |
| `coderd/database/migrations/000044_user_avatars.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `users.avatar_url`. |
| `coderd/database/migrations/000044_user_avatars.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds nullable `users.avatar_url text`. |
| `coderd/database/migrations/000045_workspacebuildname.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Re-adds `workspace_builds.name varchar(64) NOT NULL DEFAULT ''`. |
| `coderd/database/migrations/000045_workspacebuildname.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_builds.name`. |
| `coderd/database/migrations/000046_more_resource_types.down.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Buggy copy-paste rollback: deletes `provisioner_jobs` with type `template_version_dry_run` instead of reverting `resource_type`. |
| `coderd/database/migrations/000046_more_resource_types.up.sql` | 15 | 15 | SCHEMA_MIGRATION | FULL | Rebuilds `resource_type` enum on `audit_logs` to add `git_ssh_key` and `api_key`. |
| `coderd/database/migrations/000047_workspace_resource_hide.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_resources.hide`. |
| `coderd/database/migrations/000047_workspace_resource_hide.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `workspace_resources.hide boolean DEFAULT false NOT NULL`. |
| `coderd/database/migrations/000048_userdelete.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `users.deleted` only (fails to recreate original non-partial email/username unique indexes). |
| `coderd/database/migrations/000048_userdelete.up.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Adds `users.deleted` and replaces `idx_users_email`, `idx_users_username`, `users_username_lower_idx` with `WHERE deleted = false` partial unique indexes. |
| `coderd/database/migrations/000049_workspace_resource_icon.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_resources.icon`. |
| `coderd/database/migrations/000049_workspace_resource_icon.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `workspace_resources.icon VARCHAR(256) NOT NULL DEFAULT ''` (omits trailing semicolon). |
| `coderd/database/migrations/000050_apikey_scope.down.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Deletes scoped `api_keys` (`scope != 'all'`), drops `api_keys.scope`, and drops `api_key_scope` enum. |
| `coderd/database/migrations/000050_apikey_scope.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Creates `api_key_scope` enum (`all`, `application_connect`) and adds `api_keys.scope` defaulting to `all`. |
| `coderd/database/migrations/000051_comment_on_api_key_secret.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | No-op comment leaving column comment intact. |
| `coderd/database/migrations/000051_comment_on_api_key_secret.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds security warning comment on `api_keys.hashed_secret` forbidding API exposure. |
| `coderd/database/migrations/000052_workspace_app_health.down.sql` | 7 | 7 | SCHEMA_MIGRATION | FULL | Drops healthcheck columns from `workspace_apps` and drops `workspace_app_health` enum. |
| `coderd/database/migrations/000052_workspace_app_health.up.sql` | 7 | 7 | SCHEMA_MIGRATION | FULL | Creates `workspace_app_health` enum and adds `healthcheck_url`, `healthcheck_interval`, `healthcheck_threshold`, and `health` to `workspace_apps`. |
| `coderd/database/migrations/000053_last_seen_at.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `users.last_seen_at`. |
| `coderd/database/migrations/000053_last_seen_at.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `users.last_seen_at timestamp NOT NULL` with zero-time default. |
| `coderd/database/migrations/000054_email_case.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `users_email_lower_idx`. |
| `coderd/database/migrations/000054_email_case.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Creates partial unique index `users_email_lower_idx` on `lower(email) WHERE (deleted = false)`. |
| `coderd/database/migrations/000055_relative_path_to_subdomain.down.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Re-adds `workspace_apps.relative_path`, sets it to `NOT subdomain`, and drops `subdomain`. |
| `coderd/database/migrations/000055_relative_path_to_subdomain.up.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Adds `workspace_apps.subdomain`, sets it to `NOT relative_path`, and drops `relative_path`. |
| `coderd/database/migrations/000056_app_subdomain_fix.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | No-op comment (`nothing`). |
| `coderd/database/migrations/000056_app_subdomain_fix.up.sql` | 12 | 12 | SCHEMA_MIGRATION | FULL | Resets all `workspace_apps.subdomain = false` to fix bad `000055` inversion of unused `relative_path`. |
| `coderd/database/migrations/000057_api_key_token.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | No-op comment noting Postgres enum values cannot be safely dropped. |
| `coderd/database/migrations/000057_api_key_token.up.sql` | 20 | 20 | SCHEMA_MIGRATION | FULL | Rebuilds `login_type` enum across `users`, `user_links`, and `api_keys` to add `'token'`. |
| `coderd/database/migrations/000058_template_acl.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `group_members`, `groups`, `templates.group_acl`, and `templates.user_acl`. |
| `coderd/database/migrations/000058_template_acl.up.sql` | 44 | 44 | SCHEMA_MIGRATION | FULL | Adds `templates.user_acl`/`group_acl`, creates `groups` and `group_members`, seeds `Everyone` group per org, grants read ACL on existing templates. |
| `coderd/database/migrations/000059_file_id.down.sql` | 37 | 37 | SCHEMA_MIGRATION | FULL | Restores `provisioner_jobs.storage_source`, deduplicates `files` by `hash` (`a.created_by < b.created_by`), and restores `PRIMARY KEY (hash)`. |
| `coderd/database/migrations/000059_file_id.up.sql` | 38 | 38 | SCHEMA_MIGRATION | FULL | Switches `files` PK to `id uuid` with `UNIQUE(hash, created_by)` and replaces `provisioner_jobs.storage_source` with `file_id`. |
| `coderd/database/migrations/000060_app_sharing_level.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Drops `workspace_apps.sharing_level` and `app_sharing_level` enum. |
| `coderd/database/migrations/000060_app_sharing_level.up.sql` | 12 | 12 | SCHEMA_MIGRATION | FULL | Creates `app_sharing_level` enum (`owner`, `authenticated`, `public`) and adds `workspace_apps.sharing_level` defaulting to `owner`. |
| `coderd/database/migrations/000061_replicas.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `replicas` table and `provisioner_daemons.replica_id`. |
| `coderd/database/migrations/000061_replicas.up.sql` | 28 | 28 | SCHEMA_MIGRATION | FULL | Creates `replicas` table (no PK) for HA DERP mesh and adds `provisioner_daemons.replica_id`. |
| `coderd/database/migrations/000062_group_avatars.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `groups.avatar_url`. |
| `coderd/database/migrations/000062_group_avatars.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `groups.avatar_url text NOT NULL DEFAULT ''`. |
| `coderd/database/migrations/000063_resource_type_group.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | No-op comment noting enum values cannot be safely dropped. |
| `coderd/database/migrations/000063_resource_type_group.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `'group'` value to `resource_type` enum via `ALTER TYPE ... ADD VALUE IF NOT EXISTS`. |
| `coderd/database/migrations/000064_gitauth.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `git_auth_links` table. |
| `coderd/database/migrations/000064_gitauth.up.sql` | 10 | 10 | SCHEMA_MIGRATION | FULL | Creates `git_auth_links` table for per-provider user Git OAuth tokens (`UNIQUE(provider_id, user_id)`, no FK). |
| `coderd/database/migrations/000065_add_audit_enums.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | No-op comment (inaccurately claims `up` uses `IF NOT EXISTS`). |
| `coderd/database/migrations/000065_add_audit_enums.up.sql` | 28 | 28 | SCHEMA_MIGRATION | FULL | Rebuilds `audit_action` (adds `start`, `stop`) and `resource_type` (adds `workspace_build`) enums on `audit_logs`. |
| `coderd/database/migrations/000066_app_slug.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Drops `workspace_apps_agent_id_slug_idx` constraint and `workspace_apps.slug`. |
| `coderd/database/migrations/000066_app_slug.up.sql` | 12 | 12 | SCHEMA_MIGRATION | FULL | Adds `workspace_apps.slug`, backfills from `name`, sets `NOT NULL`, and adds `UNIQUE(agent_id, slug)`. |
| `coderd/database/migrations/000067_app_display_name.down.sql` | 30 | 30 | SCHEMA_MIGRATION | FULL | Appends random suffix to duplicate `display_name` rows, renames `display_name` to `name`, restores `UNIQUE(agent_id, name)`. |
| `coderd/database/migrations/000067_app_display_name.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Renames `workspace_apps.name` to `display_name` and drops `workspace_apps_agent_id_name_key` unique constraint. |
| `coderd/database/migrations/000068_update_template_version_created_by.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `NOT NULL` constraint on `template_versions.created_by`. |
| `coderd/database/migrations/000068_update_template_version_created_by.up.sql` | 14 | 14 | SCHEMA_MIGRATION | FULL | Backfills NULL `template_versions.created_by` to oldest active owner/user and sets `NOT NULL`. |
| `coderd/database/migrations/000069_resource_instance_type.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_resources.instance_type`. |
| `coderd/database/migrations/000069_resource_instance_type.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds nullable `workspace_resources.instance_type varchar(256)`. |
| `coderd/database/migrations/000070_deployment_graph.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_agents.last_connected_replica_id`. |
| `coderd/database/migrations/000070_deployment_graph.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds nullable `workspace_agents.last_connected_replica_id uuid`. |
| `coderd/database/migrations/000071_provisioner_log_lines.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `provisioner_job_logs.id` and re-adds `uuid NOT NULL DEFAULT gen_random_uuid()` without restoring PK. |
| `coderd/database/migrations/000071_provisioner_log_lines.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `provisioner_job_logs.id` (UUID) and replaces it with `BIGSERIAL PRIMARY KEY`. |
| `coderd/database/migrations/000072_add_agent_connection_timeout_and_troubleshooting_url.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Drops `connection_timeout_seconds` and `troubleshooting_url` from `workspace_agents`. |
| `coderd/database/migrations/000072_add_agent_connection_timeout_and_troubleshooting_url.up.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Adds `connection_timeout_seconds` and `troubleshooting_url` with column comments to `workspace_agents`. |
| `coderd/database/migrations/000073_remove_min_autostart.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Re-adds nullable `templates.min_autostart_interval` (default 0) and renames `default_ttl` back to `max_ttl`. |
| `coderd/database/migrations/000073_remove_min_autostart.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Drops `templates.min_autostart_interval`, renames `max_ttl` to `default_ttl`, and adds column comment. |
| `coderd/database/migrations/000074_workspace_resources_job_id_idx.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_resources_job_id_idx`. |
| `coderd/database/migrations/000074_workspace_resources_job_id_idx.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Creates B-tree index `workspace_resources_job_id_idx` on `workspace_resources(job_id)`. |
| `coderd/database/migrations/000075_template_display_name.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `templates.display_name`. |
| `coderd/database/migrations/000075_template_display_name.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `templates.display_name VARCHAR(64) NOT NULL DEFAULT ''` with column comment. |
| `coderd/database/migrations/000076_cost.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `daily_cost` from `workspace_builds` and `workspace_resources`, and `quota_allowance` from `groups`. |
| `coderd/database/migrations/000076_cost.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `daily_cost int NOT NULL DEFAULT 0` to `workspace_builds`/`workspace_resources` and `quota_allowance` to `groups`. |
| `coderd/database/migrations/000077_job_logs_job_id_id_index.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `provisioner_job_logs_id_job_id_idx`. |
| `coderd/database/migrations/000077_job_logs_job_id_id_index.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Creates composite B-tree index `provisioner_job_logs_id_job_id_idx` on `provisioner_job_logs(job_id, id ASC)`. |
| `coderd/database/migrations/000078_workspace_agents_resource_id_idx.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_agents_resource_id_idx`. |
| `coderd/database/migrations/000078_workspace_agents_resource_id_idx.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Creates B-tree index `workspace_agents_resource_id_idx` on `workspace_agents(resource_id)`. |
| `coderd/database/migrations/000079_provisioner_daemon_tags.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `tags` JSONB columns from `provisioner_daemons` and `provisioner_jobs`. |
| `coderd/database/migrations/000079_provisioner_daemon_tags.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Adds `tags jsonb NOT NULL` to `provisioner_daemons` (default `'{}'`) and `provisioner_jobs` (default `'{"scope":"organization"}'`). |
| `coderd/database/migrations/000080_license_ids.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops nullable `uuid` column from `licenses`. |
| `coderd/database/migrations/000080_license_ids.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds nullable `uuid` column to `licenses`. |
| `coderd/database/migrations/000081_template_allow_user_cancel_workspace_jobs.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `allow_user_cancel_workspace_jobs` column from `templates`. |
| `coderd/database/migrations/000081_template_allow_user_cancel_workspace_jobs.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `allow_user_cancel_workspace_jobs boolean NOT NULL DEFAULT true` with comment to `templates`. |
| `coderd/database/migrations/000082_add_audit_log_nullable_fields.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Re-enforces `NOT NULL` on `audit_logs.ip` and `audit_logs.user_agent` (fails if NULLs exist). |
| `coderd/database/migrations/000082_add_audit_log_nullable_fields.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `NOT NULL` constraint on `audit_logs.ip` and `audit_logs.user_agent`. |
| `coderd/database/migrations/000083_add_motd_file_to_coder_agents.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `motd_file` column from `workspace_agents`. |
| `coderd/database/migrations/000083_add_motd_file_to_coder_agents.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `motd_file text NOT NULL DEFAULT ''` with SSH MOTD path comment to `workspace_agents`. |
| `coderd/database/migrations/000084_workspace_agents_auth_token_index.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops index `workspace_agents_auth_token_idx`. |
| `coderd/database/migrations/000084_workspace_agents_auth_token_index.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Creates non-unique btree index `workspace_agents_auth_token_idx` on `workspace_agents(auth_token)`. |
| `coderd/database/migrations/000085_acquire_job_index.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops partial index `provisioner_jobs_started_at_idx`. |
| `coderd/database/migrations/000085_acquire_job_index.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Creates partial btree index `provisioner_jobs_started_at_idx` on `provisioner_jobs(started_at) WHERE started_at IS NULL`. |
| `coderd/database/migrations/000086_no_org_admins.down.sql` | 0 | 0 | SCHEMA_MIGRATION | FULL | Empty file; role wipe from `000086` up migration is irreversible. |
| `coderd/database/migrations/000086_no_org_admins.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Clears entire `roles` array to `ARRAY[]::text[]` on `organization_members` rows containing `'organization-admin:'\ |
| `coderd/database/migrations/000087_resource_metadata_order.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `id` column and unique constraint `workspace_resource_metadata_name`, restoring composite PK `(workspace_resource_id, key)`. |
| `coderd/database/migrations/000087_resource_metadata_order.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Replaces composite PK on `workspace_resource_metadata` with `id BIGSERIAL PRIMARY KEY` and unique constraint on `(workspace_resource_id, key)`. |
| `coderd/database/migrations/000088_external_app_url.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `external` column from `workspace_apps`. |
| `coderd/database/migrations/000088_external_app_url.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `external boolean NOT NULL DEFAULT false` to `workspace_apps`. |
| `coderd/database/migrations/000089_rich_parameters.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `template_version_parameters` and `workspace_build_parameters` tables. |
| `coderd/database/migrations/000089_rich_parameters.up.sql` | 35 | 35 | SCHEMA_MIGRATION | FULL | Creates `template_version_parameters` and `workspace_build_parameters` tables with cascade FKs, unique constraints, and column comments. |
| `coderd/database/migrations/000090_sqlc_upgrade_fix_nullable_values.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `NOT NULL` from `parameter_schemas.default_source_scheme` and `default_destination_scheme`. |
| `coderd/database/migrations/000090_sqlc_upgrade_fix_nullable_values.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Backfills NULL `default_source_scheme` and `default_destination_scheme` to `'none'` on `parameter_schemas` and enforces `NOT NULL`. |
| `coderd/database/migrations/000091_add_workspace_agent_state.down.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Drops `startup_script_timeout_seconds`, `delay_login_until_ready`, `lifecycle_state` from `workspace_agents` and drops enum `workspace_agent_lifecycle_state`. |
| `coderd/database/migrations/000091_add_workspace_agent_state.up.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Creates `workspace_agent_lifecycle_state` enum and adds `lifecycle_state` (backfilled `'ready'`, default `'created'`), `delay_login_until_ready`, and `startup_script_timeout_seconds`. |
| `coderd/database/migrations/000092_rich_parameters_validation_error.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `validation_error` column from `template_version_parameters`. |
| `coderd/database/migrations/000092_rich_parameters_validation_error.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `validation_error text NOT NULL DEFAULT ''` with comment to `template_version_parameters`. |
| `coderd/database/migrations/000093_add_workspace_agent_invert_delay_login_until_ready_to_login_before_ready.down.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Renames `login_before_ready` back to `delay_login_until_ready`, sets default `false`, inverts values, and restores comment. |
| `coderd/database/migrations/000093_add_workspace_agent_invert_delay_login_until_ready_to_login_before_ready.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Renames `delay_login_until_ready` to `login_before_ready`, sets default `true`, inverts existing boolean values, and updates comment. |
| `coderd/database/migrations/000094_add_resource_type_api_key.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Comment-only no-op; Postgres cannot drop enum values from `audit_action` or `resource_type`. |
| `coderd/database/migrations/000094_add_resource_type_api_key.up.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Adds `'login'` and `'logout'` to `audit_action` enum and `'api_key'` to `resource_type` enum with `IF NOT EXISTS`. |
| `coderd/database/migrations/000095_rich_parameters_validation_monotonic.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `validation_monotonic_order` check constraint and `validation_monotonic` column from `template_version_parameters`. |
| `coderd/database/migrations/000095_rich_parameters_validation_monotonic.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Adds `validation_monotonic text NOT NULL DEFAULT ''` with CHECK (`'increasing'`, `'decreasing'`, `''`) to `template_version_parameters`. |
| `coderd/database/migrations/000096_agent_resolved_directory.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `expanded_directory` column (`IF EXISTS`) from `workspace_agents`. |
| `coderd/database/migrations/000096_agent_resolved_directory.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Adds `expanded_directory varchar(4096) DEFAULT '' NOT NULL` (`IF NOT EXISTS`) with comment to `workspace_agents`. |
| `coderd/database/migrations/000097_license_not_null_uuid.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `NOT NULL` constraint on `licenses.uuid`. |
| `coderd/database/migrations/000097_license_not_null_uuid.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Backfills NULL `licenses.uuid` via `gen_random_uuid()` and sets `NOT NULL`. |
| `coderd/database/migrations/000098_add_resource_type_license.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Comment-only no-op; Postgres cannot drop enum values from `resource_type`. |
| `coderd/database/migrations/000098_add_resource_type_license.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `'license'` value (`IF NOT EXISTS`) to `resource_type` enum. |
| `coderd/database/migrations/000099_template_version_variables.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `template_version_variables` table. |
| `coderd/database/migrations/000099_template_version_variables.up.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Creates `template_version_variables` table with cascade FK, plaintext `value`/`default_value`, `sensitive` flag, unique `(template_version_id, name)`, and comments. |
| `coderd/database/migrations/000100_template_version_gitauth.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `git_auth_providers` column from `template_versions`. |
| `coderd/database/migrations/000100_template_version_gitauth.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds nullable `git_auth_providers text[]` with comment to `template_versions`. |
| `coderd/database/migrations/000101_workspace_agent_stats_tableify.down.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Renames `workspace_agent_stats` back to `agent_stats`, re-adds empty `payload jsonb`, and drops typed stat columns without backfilling `payload`. |
| `coderd/database/migrations/000101_workspace_agent_stats_tableify.up.sql` | 18 | 18 | SCHEMA_MIGRATION | FULL | Renames `agent_stats` to `workspace_agent_stats`, adds 6 typed columns, unpacks `payload` JSONB keys into them, and drops `payload`. |
| `coderd/database/migrations/000102_workspace_agent_stats_types.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Drops 4 session count columns and `connection_median_latency_ms` from `workspace_agent_stats`. |
| `coderd/database/migrations/000102_workspace_agent_stats_types.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Adds `connection_median_latency_ms` (default `-1`) and `session_count_{vscode,jetbrains,reconnecting_pty,ssh}` `bigint` columns to `workspace_agent_stats`. |
| `coderd/database/migrations/000103_add_apikey_name.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `idx_api_key_name` and `api_keys.token_name` (`IF EXISTS`). |
| `coderd/database/migrations/000103_add_apikey_name.up.sql` | 13 | 13 | SCHEMA_MIGRATION | FULL | Adds `api_keys.token_name`, backfills `login_type = 'token'` rows with `gen_random_uuid()::text`, and creates partial unique index `idx_api_key_name` on `(user_id, token_name)`. |
| `coderd/database/migrations/000104_add_shutdown_script_to_coder_agents.down.sql` | 12 | 12 | SCHEMA_MIGRATION | FULL | Drops shutdown script columns, maps shutdown/off states to `'ready'`, and recreates `workspace_agent_lifecycle_state` enum without shutdown values. |
| `coderd/database/migrations/000104_add_shutdown_script_to_coder_agents.up.sql` | 14 | 14 | SCHEMA_MIGRATION | FULL | Adds `shutdown_script varchar(65534)`, `shutdown_script_timeout_seconds int4`, and four enum values (`shutting_down`, `shutdown_timeout`, `shutdown_error`, `off`) to `workspace_agent_lifecycle_state`. |
| `coderd/database/migrations/000105_rich_parameter_required.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `required` column from `template_version_parameters`. |
| `coderd/database/migrations/000105_rich_parameter_required.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `required boolean NOT NULL DEFAULT true` with comment to `template_version_parameters`. |
| `coderd/database/migrations/000106_workspace_build_max_deadline.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `workspace_builds.max_deadline` and `templates.max_ttl`. |
| `coderd/database/migrations/000106_workspace_build_max_deadline.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `templates.max_ttl bigint DEFAULT 0 NOT NULL` and `workspace_builds.max_deadline timestamptz DEFAULT '0001-01-01 00:00:00+00' NOT NULL`. |
| `coderd/database/migrations/000107_provisioner_jobs_error_code.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `error_code` column from `provisioner_jobs`. |
| `coderd/database/migrations/000107_provisioner_jobs_error_code.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds nullable `error_code text DEFAULT NULL` to `provisioner_jobs`. |
| `coderd/database/migrations/000108_workspace_agent_stats_connection_latency.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Alters `workspace_agent_stats.connection_median_latency_ms` type back to `bigint`. |
| `coderd/database/migrations/000108_workspace_agent_stats_connection_latency.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Alters `workspace_agent_stats.connection_median_latency_ms` type from `bigint` to `FLOAT` (`double precision`). |
| `coderd/database/migrations/000109_rich_parameter_legacy_variable.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `legacy_variable_name` column from `template_version_parameters`. |
| `coderd/database/migrations/000109_rich_parameter_legacy_variable.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `legacy_variable_name text NOT NULL DEFAULT ''` with comment to `template_version_parameters`. |
| `coderd/database/migrations/000110_add_startup_logs.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `workspace_agent_startup_logs` table and `startup_logs_length`, `startup_logs_overflowed` columns from `workspace_agents`. |
| `coderd/database/migrations/000110_add_startup_logs.up.sql` | 14 | 14 | SCHEMA_MIGRATION | FULL | Creates `workspace_agent_startup_logs` table with `(agent_id, id ASC)` index and adds 1 MiB capped `startup_logs_length` and `startup_logs_overflowed` to `workspace_agents`. |
| `coderd/database/migrations/000111_workspace_agent_metadata.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_agent_metadata` table. |
| `coderd/database/migrations/000111_workspace_agent_metadata.up.sql` | 16 | 16 | SCHEMA_MIGRATION | FULL | Creates `UNLOGGED TABLE workspace_agent_metadata` with composite PK `(workspace_agent_id, key)`, cascade FK, script config, and collected value/error fields. |
| `coderd/database/migrations/000112_rich_parameter_display_name.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `display_name` column from `template_version_parameters`. |
| `coderd/database/migrations/000112_rich_parameter_display_name.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `display_name text NOT NULL DEFAULT ''` with comment to `template_version_parameters`. |
| `coderd/database/migrations/000113_template_disable_user_scheduling.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `allow_user_autostart` and `allow_user_autostop` from `templates`. |
| `coderd/database/migrations/000113_template_disable_user_scheduling.up.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Adds `allow_user_autostart` and `allow_user_autostop` (both `boolean DEFAULT true NOT NULL`) with enterprise comments to `templates`. |
| `coderd/database/migrations/000114_workspace_proxy.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_proxies` table. |
| `coderd/database/migrations/000114_workspace_proxy.up.sql` | 20 | 20 | SCHEMA_MIGRATION | FULL | Creates `workspace_proxies` table with `id` PK, soft-delete `deleted` flag, comments, and unnamed partial unique index on `(name) WHERE deleted = FALSE`. |
| `coderd/database/migrations/000115_workspace_proxy_resource.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Comment-only no-op; Postgres cannot drop enum values from `resource_type`. |
| `coderd/database/migrations/000115_workspace_proxy_resource.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `'workspace_proxy'` value (`IF NOT EXISTS`) to `resource_type` enum. |
| `coderd/database/migrations/000116_startup_logs_level.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `level` column from `workspace_agent_startup_logs`. |
| `coderd/database/migrations/000116_startup_logs_level.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `level log_level NOT NULL DEFAULT 'info'::log_level` to `workspace_agent_startup_logs`. |
| `coderd/database/migrations/000117_add_audit_action_register.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Comment-only no-op; Postgres cannot drop enum values from `audit_action`. |
| `coderd/database/migrations/000117_add_audit_action_register.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `'register'` value (`IF NOT EXISTS`) to `audit_action` enum. |
| `coderd/database/migrations/000118_workspace_proxy_token.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `token_hashed_secret` column from `workspace_proxies`. |
| `coderd/database/migrations/000118_workspace_proxy_token.up.sql` | 18 | 18 | SCHEMA_MIGRATION | FULL | Deletes all rows from `workspace_proxies`, adds `token_hashed_secret bytea NOT NULL`, and adds column comments. |
| `coderd/database/migrations/000119_workspace_proxy_name_idx.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `workspace_proxies_lower_name_idx` and recreates unnamed partial unique index on `workspace_proxies(name) WHERE deleted = FALSE`. |
| `coderd/database/migrations/000119_workspace_proxy_name_idx.up.sql` | 7 | 7 | SCHEMA_MIGRATION | FULL | Deletes all rows from `workspace_proxies`, drops `workspace_proxies_name_idx`, and creates case-insensitive partial unique index `workspace_proxies_lower_name_idx` on `lower(name)`. |
| `coderd/database/migrations/000120_trigger_delete_user_apikey.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Drops triggers `trigger_update_users` and `trigger_insert_apikeys` and functions `delete_deleted_user_api_keys` and `insert_apikey_fail_if_user_deleted`. |
| `coderd/database/migrations/000120_trigger_delete_user_apikey.up.sql` | 51 | 51 | SCHEMA_MIGRATION | FULL | Deletes API keys of soft-deleted users and installs PL/pgSQL triggers on `users` and `api_keys` to purge keys on user deletion and reject key creation for deleted users (contains `OLD.id` INSERT trigger bug). |
| `coderd/database/migrations/000121_provisioner_job_tracing.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `trace_metadata` column from `provisioner_jobs`. |
| `coderd/database/migrations/000121_provisioner_job_tracing.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds nullable `trace_metadata jsonb` column to `provisioner_jobs`. |
| `coderd/database/migrations/000122_add_template_cleanup_ttls.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `failure_ttl` and `inactivity_ttl` (`IF EXISTS`) from `templates`. |
| `coderd/database/migrations/000122_add_template_cleanup_ttls.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `failure_ttl` and `inactivity_ttl` (`BIGINT NOT NULL DEFAULT 0`, `IF NOT EXISTS`) to `templates`. |
| `coderd/database/migrations/000123_workspace_agent_subsystem.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `subsystem` column from `workspace_agents` and drops enum `workspace_agent_subsystem`. |
| `coderd/database/migrations/000123_workspace_agent_subsystem.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Creates `workspace_agent_subsystem` enum (`'envbuilder'`, `'envbox'`, `'none'`) and adds `subsystem` column default `'none'` to `workspace_agents`. |
| `coderd/database/migrations/000124_validation_min_max_nullable.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Attempts to backfill `validation_min`/`validation_max` to `0` and restore `NOT NULL` on `template_version_parameters`; bugged by `= NULL` instead of `IS NULL`. |
| `coderd/database/migrations/000124_validation_min_max_nullable.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `NOT NULL` on `template_version_parameters.validation_min` and `validation_max` and converts existing `0` values to `NULL`. |
| `coderd/database/migrations/000125_rename_login_before_ready_to_startup_script_behavior.down.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Reverts `startup_script_behavior` enum column back to boolean `login_before_ready` on `workspace_agents` and drops `startup_script_behavior` type (inverted column comment). |
| `coderd/database/migrations/000125_rename_login_before_ready_to_startup_script_behavior.up.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Creates `startup_script_behavior` enum (`blocking`, `non-blocking`), migrates `workspace_agents.login_before_ready` into it, and drops `login_before_ready`. |
| `coderd/database/migrations/000126_login_type_none.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Comment-only no-op down migration leaving `login_type` `'none'` in place; comment inaccurately references `IF NOT EXISTS`. |
| `coderd/database/migrations/000126_login_type_none.up.sql` | 31 | 31 | SCHEMA_MIGRATION | FULL | Rebuilds `login_type` enum via `new_logintype` to add `'none'`, alters `users`, `api_keys`, and `user_links`, and recreates partial unique index `idx_api_key_name`. |
| `coderd/database/migrations/000127_add_startup_logs_eof.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `eof` column from `workspace_agent_startup_logs`. |
| `coderd/database/migrations/000127_add_startup_logs_eof.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `eof boolean NOT NULL DEFAULT false` column and comment to `workspace_agent_startup_logs`. |
| `coderd/database/migrations/000128_template_locked_ttl.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `locked_ttl` column from `templates`. |
| `coderd/database/migrations/000128_template_locked_ttl.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `locked_ttl BIGINT NOT NULL DEFAULT 0` column to `templates`. |
| `coderd/database/migrations/000129_drop_startup_logs_eof_and_add_completion.down.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Drops `started_at` and `ready_at` from `workspace_agents` and re-adds `eof` column to `workspace_agent_startup_logs` (deleted EOF rows are not restored). |
| `coderd/database/migrations/000129_drop_startup_logs_eof_and_add_completion.up.sql` | 10 | 10 | SCHEMA_MIGRATION | FULL | Deletes `eof IS TRUE` rows from `workspace_agent_startup_logs`, drops `eof`, and adds nullable `started_at` and `ready_at` `timestamptz` columns to `workspace_agents`. |
| `coderd/database/migrations/000130_ha_coordinator.down.sql` | 14 | 14 | SCHEMA_MIGRATION | FULL | Drops HA tailnet triggers, notification functions, indexes, and tables (`tailnet_clients`, `tailnet_agents`, `tailnet_coordinators`). |
| `coderd/database/migrations/000130_ha_coordinator.up.sql` | 93 | 93 | SCHEMA_MIGRATION | FULL | Creates `tailnet_coordinators`, `tailnet_clients`, and `tailnet_agents` with cascade FKs, indexes, and `pg_notify` row triggers for client, agent, and heartbeat updates. |
| `coderd/database/migrations/000131_workspace_locked.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `locked_at` column from `workspaces`. |
| `coderd/database/migrations/000131_workspace_locked.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds nullable `locked_at timestamptz` column to `workspaces`. |
| `coderd/database/migrations/000132_parameters_order.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `display_order` column from `template_version_parameters`. |
| `coderd/database/migrations/000132_parameters_order.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `display_order integer NOT NULL DEFAULT 0` column and comment to `template_version_parameters`. |
| `coderd/database/migrations/000133_oauth_convert_audit.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Comment-only no-op down migration because enum values cannot be dropped. |
| `coderd/database/migrations/000133_oauth_convert_audit.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `'convert_login'` value (`IF NOT EXISTS`) to `resource_type` enum for audit logging. |
| `coderd/database/migrations/000134_workspace_build_reason.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Comment-only no-op down migration because enum values cannot be dropped. |
| `coderd/database/migrations/000134_workspace_build_reason.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `'autolock'`, `'failedstop'`, and `'autodelete'` values (`IF NOT EXISTS`) to `build_reason` enum. |
| `coderd/database/migrations/000135_drop_rich_parameter_legacy_variable.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Re-adds `legacy_variable_name text NOT NULL DEFAULT ''` column to `template_version_parameters` (prior values lost). |
| `coderd/database/migrations/000135_drop_rich_parameter_legacy_variable.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `legacy_variable_name` column from `template_version_parameters`. |
| `coderd/database/migrations/000136_ephemeral_parameters.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `ephemeral` column from `template_version_parameters`. |
| `coderd/database/migrations/000136_ephemeral_parameters.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `ephemeral boolean NOT NULL DEFAULT false` column and comment to `template_version_parameters`. |
| `coderd/database/migrations/000137_add_template_version_message.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `message` column from `template_versions`. |
| `coderd/database/migrations/000137_add_template_version_message.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `message varchar(1048576) NOT NULL DEFAULT ''` column and immutability comment to `template_versions`. |
| `coderd/database/migrations/000138_join_users.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `template_with_users` and `visible_users` views. |
| `coderd/database/migrations/000138_join_users.up.sql` | 26 | 26 | SCHEMA_MIGRATION | FULL | Creates `visible_users` view (`id`, `username`, `avatar_url`) and `template_with_users` view left-joining `templates.*` with `visible_users`. |
| `coderd/database/migrations/000139_template_restart_requirement.down.sql` | 25 | 25 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, removes `restart_requirement_days_of_week`, `restart_requirement_weeks`, and `users.quiet_hours_schedule`, then recreates `template_with_users`. |
| `coderd/database/migrations/000139_template_restart_requirement.up.sql` | 31 | 31 | SCHEMA_MIGRATION | FULL | Adds restart requirement bitmap/weeks columns to `templates`, adds `quiet_hours_schedule` to `users`, and rebuilds `template_with_users` view. |
| `coderd/database/migrations/000140_workspace_deleting_at.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `deleting_at` column from `workspaces`. |
| `coderd/database/migrations/000140_workspace_deleting_at.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds nullable `deleting_at timestamptz` column to `workspaces`. |
| `coderd/database/migrations/000141_join_users_build_version.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_build_with_user` and `template_version_with_user` views. |
| `coderd/database/migrations/000141_join_users_build_version.up.sql` | 34 | 34 | SCHEMA_MIGRATION | FULL | Creates `workspace_build_with_user` and `template_version_with_user` views joining `visible_users` onto `workspace_builds.*` and `template_versions.*`. |
| `coderd/database/migrations/000142_proxy_derp.down.sql` | 11 | 11 | SCHEMA_MIGRATION | FULL | Deletes non-primary rows from `replicas`, drops `replicas.primary`, and drops `region_id`, `derp_enabled`, and `workspace_proxies_region_id_unique` from `workspace_proxies`. |
| `coderd/database/migrations/000142_proxy_derp.up.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Adds `primary boolean NOT NULL DEFAULT true` to `replicas` and unique `region_id serial` plus `derp_enabled boolean NOT NULL DEFAULT true` to `workspace_proxies`. |
| `coderd/database/migrations/000143_workspace_agent_logs.down.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Reverts `workspace_agent_logs` table rename back to `workspace_agent_startup_logs`, drops `source` column and `workspace_agent_log_source` enum, and renames `workspace_agents` log columns/constraint back. |
| `coderd/database/migrations/000143_workspace_agent_logs.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Creates `workspace_agent_log_source` enum, renames `workspace_agent_startup_logs` to `workspace_agent_logs` with `source` column, and renames `workspace_agents` startup log columns and constraint. |
| `coderd/database/migrations/000144_user_status_dormant.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Resets `'dormant'` users back to `'active'` without removing `'dormant'` from `user_status` enum (stale `IF NOT EXISTS` comment). |
| `coderd/database/migrations/000144_user_status_dormant.up.sql` | 14 | 14 | SCHEMA_MIGRATION | FULL | Rebuilds `user_status` enum via `new_user_status` to add `'dormant'` and migrates `users.status` column type and default. |
| `coderd/database/migrations/000145_user_status_default_dormant.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Restores `users.status` default to `'active'::user_status`. |
| `coderd/database/migrations/000145_user_status_default_dormant.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Changes `users.status` default to `'dormant'::user_status`. |
| `coderd/database/migrations/000146_proxy_derp_only.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `derp_only` column from `workspace_proxies`. |
| `coderd/database/migrations/000146_proxy_derp_only.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `derp_only BOOLEAN NOT NULL DEFAULT false` column and comment to `workspace_proxies`. |
| `coderd/database/migrations/000147_group_display_name.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `display_name` column from `groups`. |
| `coderd/database/migrations/000147_group_display_name.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `display_name TEXT NOT NULL DEFAULT ''` column and comment to `groups`. |
| `coderd/database/migrations/000148_group_source.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `groups.source` column and `group_source` enum type. |
| `coderd/database/migrations/000148_group_source.up.sql` | 11 | 11 | SCHEMA_MIGRATION | FULL | Creates `group_source` enum (`user`, `oidc`) and adds `source group_source NOT NULL DEFAULT 'user'` to `groups`. |
| `coderd/database/migrations/000149_agent_multiple_subsystems.down.sql` | 13 | 13 | SCHEMA_MIGRATION | FULL | Restores scalar `workspace_agents.subsystem` from `subsystems[1]`, drops `subsystems`, and maps `'exectrace'` back to `'none'`. |
| `coderd/database/migrations/000149_agent_multiple_subsystems.up.sql` | 17 | 17 | SCHEMA_MIGRATION | FULL | Adds `'exectrace'` to `workspace_agent_subsystem` (missing `IF NOT EXISTS`), adds nullable `subsystems[]` with `subsystems_not_none` check, backfills from `subsystem`, and drops `subsystem`. |
| `coderd/database/migrations/000150_workspace_app_stats.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_app_stats` table. |
| `coderd/database/migrations/000150_workspace_app_stats.up.sql` | 32 | 32 | SCHEMA_MIGRATION | FULL | Creates `workspace_app_stats` with FKs to `users`, `workspaces`, and `workspace_agents` (no cascade), unique `(user_id, agent_id, session_id)`, and `workspace_id` index. |
| `coderd/database/migrations/000151_rename_locked.down.sql` | 22 | 22 | SCHEMA_MIGRATION | FULL | Renames `time_til_dormant`/`time_til_dormant_autodelete`/`dormant_at` back to `inactivity_ttl`/`locked_ttl`/`locked_at` and rebuilds `template_with_users`. |
| `coderd/database/migrations/000151_rename_locked.up.sql` | 22 | 22 | SCHEMA_MIGRATION | FULL | Renames `templates.inactivity_ttl` and `locked_ttl` to `time_til_dormant` and `time_til_dormant_autodelete`, renames `workspaces.locked_at` to `dormant_at`, and rebuilds `template_with_users`. |
| `coderd/database/migrations/000152_rename_template_restart_requirement.down.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Renames `autostop_requirement_days_of_week` and `autostop_requirement_weeks` back to `restart_requirement_*` on `templates` and rebuilds `template_with_users`. |
| `coderd/database/migrations/000152_rename_template_restart_requirement.up.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Renames `restart_requirement_days_of_week` and `restart_requirement_weeks` to `autostop_requirement_*` on `templates` and rebuilds `template_with_users`. |
| `coderd/database/migrations/000153_agent_default_apps.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspace_agents.display_apps` column and `display_app` enum type. |
| `coderd/database/migrations/000153_agent_default_apps.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Creates `display_app` enum and adds `display_apps display_app[]` with all five default apps (no `NOT NULL`) to `workspace_agents`. |
| `coderd/database/migrations/000154_dbcrypt_key_ids.down.sql` | 39 | 39 | SCHEMA_MIGRATION | FULL | Raises exception if any `user_links` or `git_auth_links` rows reference `dbcrypt_keys`, otherwise drops token key ID columns and `dbcrypt_keys` table. |
| `coderd/database/migrations/000154_dbcrypt_key_ids.up.sql` | 30 | 30 | SCHEMA_MIGRATION | FULL | Creates `dbcrypt_keys` table (`number` PK, unique `active_key_digest`/`revoked_key_digest`, `test`) and adds FK key ID columns to `git_auth_links` and `user_links`. |
| `coderd/database/migrations/000155_workspaces_last_used_at_timestamptz.down.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Converts `workspaces.last_used_at` back from `timestamptz` to naive UTC `timestamp` and resets default. |
| `coderd/database/migrations/000155_workspaces_last_used_at_timestamptz.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Converts `workspaces.last_used_at` from `timestamp` to `timestamptz` interpreted as UTC and updates default. |
| `coderd/database/migrations/000156_pg_coordinator_single_tailnet.down.sql` | 35 | 35 | SCHEMA_MIGRATION | FULL | Re-adds `tailnet_clients.agent_id` filled with nil UUID (omitting prior index), drops `tailnet_client_subscriptions` and its trigger function, and restores `tailnet_notify_client_change`. |
| `coderd/database/migrations/000156_pg_coordinator_single_tailnet.up.sql` | 84 | 84 | SCHEMA_MIGRATION | FULL | Adds `tailnet_client_subscriptions` and trigger, updates `tailnet_notify_client_change` (bugged `NEW.id` filter on `DELETE`), and drops `tailnet_clients.agent_id`. |
| `coderd/database/migrations/000157_workspace_agent_script.down.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Sets `workspace_agent_logs` back to `LOGGED`, re-adds legacy script columns as nullable/wrong type (`text` for `startup_script_behavior`), restores `workspace_agent_log_source`, and drops script/log_source tables. |
| `coderd/database/migrations/000157_workspace_agent_script.up.sql` | 34 | 34 | SCHEMA_MIGRATION | FULL | Creates `workspace_agent_log_sources` and `workspace_agent_scripts` (no PK), replaces `workspace_agent_logs.source` with `log_source_id`, drops legacy agent script columns, and sets `workspace_agent_logs` `UNLOGGED`. |
| `coderd/database/migrations/000158_external_auth.down.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Renames `template_versions.external_auth_providers` back to `git_auth_providers`, renames `external_auth_links` to `git_auth_links`, and rebuilds `template_version_with_user`. |
| `coderd/database/migrations/000158_external_auth.up.sql` | 23 | 23 | SCHEMA_MIGRATION | FULL | Renames `template_versions.git_auth_providers` to `external_auth_providers`, renames `git_auth_links` to `external_auth_links`, rebuilds `template_version_with_user`, and updates column comment. |
| `coderd/database/migrations/000159_workspace_agent_stats_template_id_created_at_user_id_idx.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_agent_stats_template_id_created_at_user_id_idx` index. |
| `coderd/database/migrations/000159_workspace_agent_stats_template_id_created_at_user_id_idx.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Creates partial btree index `(template_id, created_at DESC, user_id) WHERE connection_count > 0` on `workspace_agent_stats` (non-concurrent). |
| `coderd/database/migrations/000160_provisioner_job_status.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `provisioner_jobs.job_status` generated column and `provisioner_job_status` enum type. |
| `coderd/database/migrations/000160_provisioner_job_status.up.sql` | 34 | 34 | SCHEMA_MIGRATION | FULL | Creates `provisioner_job_status` enum and adds `GENERATED ALWAYS AS (...) STORED` column `job_status` to `provisioner_jobs` (full table rewrite). |
| `coderd/database/migrations/000161_workspace_agent_stats_template_id_created_at_user_id_include_sessions.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Replaces covering index on `workspace_agent_stats` with original `(template_id, created_at DESC, user_id)` partial btree index. |
| `coderd/database/migrations/000161_workspace_agent_stats_template_id_created_at_user_id_include_sessions.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Drops and recreates `workspace_agent_stats_template_id_created_at_user_id_idx` with ascending `created_at` and `INCLUDE` session/latency columns (non-concurrent). |
| `coderd/database/migrations/000162_workspace_automatic_updates.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `workspaces.automatic_updates` column and `automatic_updates` enum type (`IF EXISTS`). |
| `coderd/database/migrations/000162_workspace_automatic_updates.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Creates `automatic_updates` enum (`always`, `never`) and adds `automatic_updates` column (`NOT NULL DEFAULT 'never'`) to `workspaces`. |
| `coderd/database/migrations/000163_external_auth_extra.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `oauth_extra` column from `external_auth_links`. |
| `coderd/database/migrations/000163_external_auth_extra.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds nullable `oauth_extra jsonb` column to `external_auth_links`. |
| `coderd/database/migrations/000164_archive_template_versions.down.sql` | 22 | 22 | SCHEMA_MIGRATION | FULL | Drops `template_version_with_user`, drops `template_versions.archived`, and recreates `template_version_with_user`. |
| `coderd/database/migrations/000164_archive_template_versions.up.sql` | 23 | 23 | SCHEMA_MIGRATION | FULL | Drops `template_version_with_user`, adds `archived BOOLEAN NOT NULL DEFAULT FALSE` to `template_versions`, and recreates `template_version_with_user`. |
| `coderd/database/migrations/000165_prevent_autostart_days.down.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, drops `templates.autostart_block_days_of_week`, and recreates `template_with_users`. |
| `coderd/database/migrations/000165_prevent_autostart_days.up.sql` | 23 | 23 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, adds `autostart_block_days_of_week smallint NOT NULL DEFAULT 0` bitmap to `templates`, and recreates `template_with_users`. |
| `coderd/database/migrations/000166_template_active_version.down.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, drops `templates.require_active_version`, and recreates `template_with_users`. |
| `coderd/database/migrations/000166_template_active_version.up.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, adds `require_active_version boolean NOT NULL DEFAULT 'f'` to `templates`, and recreates `template_with_users`. |
| `coderd/database/migrations/000167_workspace_agent_api_version.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `api_version` column from `workspace_agents`. |
| `coderd/database/migrations/000167_workspace_agent_api_version.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `api_version TEXT DEFAULT '' NOT NULL` column to `workspace_agents`. |
| `coderd/database/migrations/000168_pg_coord_tailnet_v2_api.down.sql` | 10 | 10 | SCHEMA_MIGRATION | FULL | Drops `tailnet_tunnels`, `tailnet_peers`, their triggers/functions, `idx_tailnet_peers_coordinator`, and `tailnet_status` enum. |
| `coderd/database/migrations/000168_pg_coord_tailnet_v2_api.up.sql` | 68 | 68 | SCHEMA_MIGRATION | FULL | Creates `tailnet_status` enum (`ok`, `lost`), `tailnet_peers` (`bytea` node), `tailnet_tunnels`, coordinator cascade FKs/index, and `pg_notify` triggers for v2 tailnet API. |
| `coderd/database/migrations/000169_deprecate_template.down.sql` | 20 | 20 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, drops `templates.deprecated`, recreates `template_with_users`. |
| `coderd/database/migrations/000169_deprecate_template.up.sql` | 24 | 24 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, adds `templates.deprecated` (TEXT NOT NULL DEFAULT `''`), recreates `template_with_users`. |
| `coderd/database/migrations/000170_workspaceproxy_version.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_proxies.version`. |
| `coderd/database/migrations/000170_workspaceproxy_version.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Adds `workspace_proxies.version` (TEXT NOT NULL DEFAULT `''`). |
| `coderd/database/migrations/000171_oidc_debug_claims.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `user_links.debug_context`. |
| `coderd/database/migrations/000171_oidc_debug_claims.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `user_links.debug_context` (jsonb NOT NULL DEFAULT `'{}'`) for OIDC `id_token`/`userinfo` claims. |
| `coderd/database/migrations/000172_health_settings_audit.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | No-op comment (PostgreSQL enum values cannot be dropped). |
| `coderd/database/migrations/000172_health_settings_audit.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `'health_settings'` to `resource_type` enum (`IF NOT EXISTS`). |
| `coderd/database/migrations/000173_provisioner_last_seen_at.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `last_seen_at` and `version` columns from `provisioner_daemons`. |
| `coderd/database/migrations/000173_provisioner_last_seen_at.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `last_seen_at` (nullable timestamptz) and `version` (TEXT NOT NULL DEFAULT `''`) to `provisioner_daemons`. |
| `coderd/database/migrations/000174_rename_autolock.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Renames `build_reason` enum value `'dormancy'` back to `'autolock'`. |
| `coderd/database/migrations/000174_rename_autolock.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Renames `build_reason` enum value `'autolock'` to `'dormancy'`. |
| `coderd/database/migrations/000175_add_user_theme_preference.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `users.theme_preference`. |
| `coderd/database/migrations/000175_add_user_theme_preference.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `users.theme_preference` (text NOT NULL DEFAULT `''`) with doc comment. |
| `coderd/database/migrations/000176_not_null_users_avatar_url.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops NOT NULL and DEFAULT from `users.avatar_url`. |
| `coderd/database/migrations/000176_not_null_users_avatar_url.up.sql` | 7 | 7 | SCHEMA_MIGRATION | FULL | Backfills NULL `users.avatar_url` to `''`, then sets NOT NULL and DEFAULT `''`. |
| `coderd/database/migrations/000177_drop_provisioner_updated_at.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Re-adds nullable `provisioner_daemons.updated_at` (timestamptz). |
| `coderd/database/migrations/000177_drop_provisioner_updated_at.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `provisioner_daemons.updated_at`. |
| `coderd/database/migrations/000178_provisioner_daemon_idx_owner.down.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Drops `idx_provisioner_daemons_name_owner_key` and restores `UNIQUE (name)` constraint `provisioner_daemons_name_key`. |
| `coderd/database/migrations/000178_provisioner_daemon_idx_owner.up.sql` | 10 | 10 | SCHEMA_MIGRATION | FULL | Drops `provisioner_daemons_name_key` and creates unique btree index `idx_provisioner_daemons_name_owner_key` on `(name, lower((tags->>'owner')::text))`. |
| `coderd/database/migrations/000179_provisionerdaemon_add_apiversion.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `provisioner_daemons.api_version`. |
| `coderd/database/migrations/000179_provisionerdaemon_add_apiversion.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `provisioner_daemons.api_version` (text NOT NULL DEFAULT `'1.0'`). |
| `coderd/database/migrations/000180_template_use_max_ttl.down.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, drops `templates.use_max_ttl`, recreates `template_with_users`. |
| `coderd/database/migrations/000180_template_use_max_ttl.up.sql` | 28 | 28 | SCHEMA_MIGRATION | FULL | Adds `templates.use_max_ttl` (default `true`), sets `false` where `autostop_requirement_days_of_week != 0`, switches default to `false`, rebuilds `template_with_users`. |
| `coderd/database/migrations/000181_coalesce_provisioner_daemon_idx_owner.down.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Reverts `idx_provisioner_daemons_name_owner_key` to non-coalesced `lower((tags->>'owner')::text)`. |
| `coderd/database/migrations/000181_coalesce_provisioner_daemon_idx_owner.up.sql` | 8 | 8 | SCHEMA_MIGRATION | FULL | Rebuilds `idx_provisioner_daemons_name_owner_key` using `LOWER(COALESCE(tags->>'owner', '')::text)` to enforce uniqueness for NULL owners. |
| `coderd/database/migrations/000182_oauth2_provider.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `oauth2_provider_app_secrets` and `oauth2_provider_apps`. |
| `coderd/database/migrations/000182_oauth2_provider.up.sql` | 25 | 25 | SCHEMA_MIGRATION | FULL | Creates `oauth2_provider_apps` (unique `name`) and `oauth2_provider_app_secrets` (`app_id` FK cascade, `hashed_secret`, `display_secret`, unique `(app_id, hashed_secret)`). |
| `coderd/database/migrations/000183_provisionerd_api_version_prefix.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Sets `provisioner_daemons.api_version` default to `'1.0'` and updates `'v1.0'` rows to `'1.0'`. |
| `coderd/database/migrations/000183_provisionerd_api_version_prefix.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Sets `provisioner_daemons.api_version` default to `'v1.0'` and updates `'1.0'` rows to `'v1.0'`. |
| `coderd/database/migrations/000184_provisionerd_api_version_rm_prefix.down.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Re-prefixes `provisioner_daemons.api_version` default and `'1.0'` rows to `'v1.0'`. |
| `coderd/database/migrations/000184_provisionerd_api_version_rm_prefix.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Removes `'v'` prefix from `provisioner_daemons.api_version` default and `'v1.0'` rows back to `'1.0'`. |
| `coderd/database/migrations/000185_add_user_name.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `users.name`. |
| `coderd/database/migrations/000185_add_user_name.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `users.name` (text NOT NULL DEFAULT `''`). |
| `coderd/database/migrations/000186_user_favorite_workspaces.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspaces.favorite`. |
| `coderd/database/migrations/000186_user_favorite_workspaces.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Adds `workspaces.favorite` (boolean NOT NULL DEFAULT `false`). |
| `coderd/database/migrations/000187_jfrog_xray.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `jfrog_xray_scans`. |
| `coderd/database/migrations/000187_jfrog_xray.up.sql` | 9 | 9 | SCHEMA_MIGRATION | FULL | Creates `jfrog_xray_scans` with cascading FKs to `workspace_agents` and `workspaces`, severity counts, `results_url`, PK `(agent_id, workspace_id)`. |
| `coderd/database/migrations/000188_workspace_agent_metadata_order.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_agent_metadata.display_order`. |
| `coderd/database/migrations/000188_workspace_agent_metadata_order.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `workspace_agent_metadata.display_order` (integer NOT NULL DEFAULT `0`). |
| `coderd/database/migrations/000189_workspace_app_order.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_apps.display_order`. |
| `coderd/database/migrations/000189_workspace_app_order.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `workspace_apps.display_order` (integer NOT NULL DEFAULT `0`). |
| `coderd/database/migrations/000190_template_activity_bump_duration.down.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, drops `templates.activity_bump`, recreates `template_with_users`. |
| `coderd/database/migrations/000190_template_activity_bump_duration.up.sql` | 19 | 19 | SCHEMA_MIGRATION | FULL | Adds `templates.activity_bump` (bigint NOT NULL DEFAULT `3600000000000` ns / 1h) and rebuilds `template_with_users`. |
| `coderd/database/migrations/000191_workspace_agent_port_sharing.down.sql` | 20 | 20 | SCHEMA_MIGRATION | FULL | Drops `workspace_agent_port_share`, drops `template_with_users`, drops `templates.max_port_sharing_level`, recreates `template_with_users`. |
| `coderd/database/migrations/000191_workspace_agent_port_sharing.up.sql` | 27 | 27 | SCHEMA_MIGRATION | FULL | Creates `workspace_agent_port_share` (PK `(workspace_id, agent_name, port)`, `workspace_id` FK cascade), adds `templates.max_port_sharing_level` (default `'owner'`), rebuilds `template_with_users`. |
| `coderd/database/migrations/000192_workspace_agent_order.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_agents.display_order`. |
| `coderd/database/migrations/000192_workspace_agent_order.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Adds `workspace_agents.display_order` (integer NOT NULL DEFAULT `0`). |
| `coderd/database/migrations/000193_default_organization.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `organizations_single_default_org` index and `organizations.is_default` column. |
| `coderd/database/migrations/000193_default_organization.up.sql` | 16 | 16 | SCHEMA_MIGRATION | FULL | Adds `organizations.is_default` (boolean NOT NULL DEFAULT `false`), creates unique partial index `organizations_single_default_org` (`WHERE is_default = true`), marks oldest org default. |
| `coderd/database/migrations/000194_trigger_delete_user_user_link.down.sql` | 26 | 26 | SCHEMA_MIGRATION | FULL | Drops `trigger_update_users`/`delete_deleted_user_resources` and `trigger_upsert_user_links`/`insert_user_links_fail_if_user_deleted`; restores `delete_deleted_user_api_keys` trigger. |
| `coderd/database/migrations/000194_trigger_delete_user_user_link.up.sql` | 66 | 66 | SCHEMA_MIGRATION | FULL | Purges `user_links` for soft-deleted users; replaces soft-delete trigger with `delete_deleted_user_resources` (clears `api_keys` and `user_links`); adds `trigger_upsert_user_links` blocking links for deleted users. |
| `coderd/database/migrations/000195_oauth2_provider_codes.down.sql` | 18 | 18 | SCHEMA_MIGRATION | FULL | Drops `trigger_delete_oauth2_provider_app_token`, `oauth2_provider_app_tokens`, `oauth2_provider_app_codes`; relaxes `secret_prefix` unique/NOT NULL constraints without dropping column or enum value. |
| `coderd/database/migrations/000195_oauth2_provider_codes.up.sql` | 95 | 95 | SCHEMA_MIGRATION | FULL | Creates `oauth2_provider_app_codes` and `oauth2_provider_app_tokens` + API key deletion trigger; swaps `login_type` enum to add `'oauth2_provider_app'` across `users`/`api_keys`/`user_links`; adds NOT NULL UNIQUE `secret_prefix` to `oauth2_provider_app_secrets`. |
| `coderd/database/migrations/000196_external_auth_providers_jsonb.down.sql` | 65 | 65 | SCHEMA_MIGRATION | FULL | Drops `template_version_with_user`, converts `template_versions.external_auth_providers` from `jsonb` back to nullable `text[]` via temporary helper function, recreates view. |
| `coderd/database/migrations/000196_external_auth_providers_jsonb.up.sql` | 63 | 63 | SCHEMA_MIGRATION | FULL | Drops `template_version_with_user`, converts `template_versions.external_auth_providers` from `text[]` to NOT NULL `jsonb` (default `'[]'`) via temporary helper function, recreates view. |
| `coderd/database/migrations/000197_oauth2_provider_app_audit.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | No-op comment noting PostgreSQL enum values cannot be dropped. |
| `coderd/database/migrations/000197_oauth2_provider_app_audit.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `'oauth2_provider_app'` and `'oauth2_provider_app_secret'` to `resource_type` enum (`IF NOT EXISTS`). |
| `coderd/database/migrations/000198_ensure_default_org.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | No-op comment retaining seeded default organization for safety. |
| `coderd/database/migrations/000198_ensure_default_org.up.sql` | 16 | 16 | SCHEMA_MIGRATION | FULL | Inserts default `'first-organization'` row (`is_default = true`) if `organizations` table is empty. |
| `coderd/database/migrations/000199_port_share_protocol.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `workspace_agent_port_share.protocol` and `port_share_protocol` enum type. |
| `coderd/database/migrations/000199_port_share_protocol.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Creates `port_share_protocol` enum (`'http'`, `'https'`) and adds `workspace_agent_port_share.protocol` (NOT NULL DEFAULT `'http'`). |
| `coderd/database/migrations/000200_org_provisioners.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `provisioner_daemons.organization_id`. |
| `coderd/database/migrations/000200_org_provisioners.up.sql` | 14 | 14 | SCHEMA_MIGRATION | FULL | Adds `provisioner_daemons.organization_id` (FK to `organizations(id)` ON DELETE CASCADE), backfills from default org, enforces NOT NULL. |
| `coderd/database/migrations/000201_ensure_default_everyone_group.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | No-op comment preserving `'Everyone'` group if present. |
| `coderd/database/migrations/000201_ensure_default_everyone_group.up.sql` | 11 | 11 | SCHEMA_MIGRATION | FULL | Inserts `'Everyone'` group with `id` and `organization_id` set to the default organization (`ON CONFLICT DO NOTHING`). |
| `coderd/database/migrations/000202_remove_max_ttl.down.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, re-adds `templates.max_ttl` (default `0`) and `use_max_ttl` (default `false`), recreates `template_with_users`. |
| `coderd/database/migrations/000202_remove_max_ttl.up.sql` | 20 | 20 | SCHEMA_MIGRATION | FULL | Drops `template_with_users`, drops `templates.max_ttl` and `templates.use_max_ttl`, recreates `template_with_users`. |
| `coderd/database/migrations/000203_template_usage_stats.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `template_usage_stats`. |
| `coderd/database/migrations/000203_template_usage_stats.up.sql` | 36 | 36 | SCHEMA_MIGRATION | FULL | Creates `template_usage_stats` (PK `(start_time, template_id, user_id)`), adds duplicate unique index on PK columns and descending index on `start_time`. |
| `coderd/database/migrations/000204_add_workspace_agent_scripts_fk_index.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `workspace_agent_scripts_workspace_agent_id_idx`. |
| `coderd/database/migrations/000204_add_workspace_agent_scripts_fk_index.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Creates btree index `workspace_agent_scripts_workspace_agent_id_idx` on `workspace_agent_scripts(workspace_agent_id)`. |
| `coderd/database/migrations/000205_unique_linked_id.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `user_links_linked_id_login_type_idx`. |
| `coderd/database/migrations/000205_unique_linked_id.up.sql` | 21 | 21 | SCHEMA_MIGRATION | FULL | Blanks duplicate `(linked_id, login_type)` entries in `user_links` via unfiltered update and creates partial unique index `user_links_linked_id_login_type_idx` (`WHERE linked_id != ''`). |
| `coderd/database/migrations/000206_add_tailnet_tunnels_indexes.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `idx_tailnet_tunnels_src_id` and `idx_tailnet_tunnels_dst_id`. |
| `coderd/database/migrations/000206_add_tailnet_tunnels_indexes.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Creates hash indexes `idx_tailnet_tunnels_src_id` and `idx_tailnet_tunnels_dst_id` on `tailnet_tunnels`. |
| `coderd/database/migrations/000207_site_configs_text.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Alters `site_configs.value` from `text` back to `character varying(8192)`. |
| `coderd/database/migrations/000207_site_configs_text.up.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Alters `site_configs.value` to unbounded `text`. |
| `coderd/database/migrations/000208_notification_banners.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Deletes `site_configs` row where `key = 'notification_banners'`. |
| `coderd/database/migrations/000208_notification_banners.up.sql` | 4 | 4 | SCHEMA_MIGRATION | FULL | Migrates `site_configs` `service_banner` key to `notification_banners` wrapping `value` in JSON array brackets `[...]`. |
| `coderd/database/migrations/000209_custom_roles.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `idx_custom_roles_name_lower` and `custom_roles`. |
| `coderd/database/migrations/000209_custom_roles.up.sql` | 26 | 26 | SCHEMA_MIGRATION | FULL | Creates `custom_roles` (PK `name`, `display_name`, jsonb `site_permissions`/`org_permissions`/`user_permissions`, timestamps) and unique index `idx_custom_roles_name_lower` on `lower(name)`. |
| `coderd/database/migrations/000210_unique_org_name.down.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Drops `organizations_name` unique constraint from `organizations`. |
| `coderd/database/migrations/000210_unique_org_name.up.sql` | 2 | 2 | SCHEMA_MIGRATION | FULL | Adds `organizations_name` `UNIQUE (name)` constraint to `organizations`. |
| `coderd/database/migrations/000211_workspace_tags.down.sql` | 1 | 1 | SCHEMA_MIGRATION | FULL | Drops `template_version_workspace_tags`. |
| `coderd/database/migrations/000211_workspace_tags.up.sql` | 6 | 6 | SCHEMA_MIGRATION | FULL | Creates `template_version_workspace_tags` (`template_version_id` FK cascade, `key`, `value`, `unique (template_version_id, key)`). |
| `coderd/database/migrations/000212_custom_role_orgs.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Drops `custom_roles.organization_id`. |
| `coderd/database/migrations/000212_custom_role_orgs.up.sql` | 5 | 5 | SCHEMA_MIGRATION | FULL | Adds nullable `custom_roles.organization_id` (uuid, no FK constraint or index). |
| `coderd/database/migrations/000213_announcement_banners.down.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Renames `site_configs` key `'announcement_banners'` back to `'notification_banners'`. |
| `coderd/database/migrations/000213_announcement_banners.up.sql` | 3 | 3 | SCHEMA_MIGRATION | FULL | Renames `site_configs` key `'notification_banners'` to `'announcement_banners'`. |
| `coderd/database/migrations/000214_org_custom_role_array.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000214_org_custom_role_array.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000215_scoped_org_db_roles.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000215_scoped_org_db_roles.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000216_organization_display_name.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000216_organization_display_name.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000217_custom_role_pair_parameter.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000217_custom_role_pair_parameter.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000218_org_custom_role_audit.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000218_org_custom_role_audit.up.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000219_organization_icon.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000219_organization_icon.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000220_audit_org_member.down.sql` | 0 | 0 | SOURCE | FULL |  |
| `coderd/database/migrations/000220_audit_org_member.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000221_notifications.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000221_notifications.up.sql` | 65 | 65 | SOURCE | FULL |  |
| `coderd/database/migrations/000222_template_organization_name.down.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000222_template_organization_name.up.sql` | 24 | 24 | SOURCE | FULL |  |
| `coderd/database/migrations/000223_notifications_settings_audit.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000223_notifications_settings_audit.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000224_template_display_name.down.sql` | 22 | 22 | SOURCE | FULL |  |
| `coderd/database/migrations/000224_template_display_name.up.sql` | 24 | 24 | SOURCE | FULL |  |
| `coderd/database/migrations/000225_notifications_metrics.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000225_notifications_metrics.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000226_notifications_autobuild_failed.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000226_notifications_autobuild_failed.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000227_provisioner_keys.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000227_provisioner_keys.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000228_notifications_workspace_autoupdated.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000228_notifications_workspace_autoupdated.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000229_dormancy_notification_template.down.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000229_dormancy_notification_template.up.sql` | 35 | 35 | SOURCE | FULL |  |
| `coderd/database/migrations/000230_notifications_fix_username.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000230_notifications_fix_username.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000231_provisioner_key_tags.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000231_provisioner_key_tags.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000232_update_dormancy_notification_template.down.sql` | 0 | 0 | SOURCE | FULL |  |
| `coderd/database/migrations/000232_update_dormancy_notification_template.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000233_notifications_user_created.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000233_notifications_user_created.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000234_fix_notifications_user_created.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000234_fix_notifications_user_created.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000235_fix_notifications_group.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000235_fix_notifications_group.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000236_notifications_user_deleted.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000236_notifications_user_deleted.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000237_github_com_user_id.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000237_github_com_user_id.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000238_notification_preferences.down.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000238_notification_preferences.up.sql` | 52 | 52 | SOURCE | FULL |  |
| `coderd/database/migrations/000239_provisioner_daemon_org_constraint.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000239_provisioner_daemon_org_constraint.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000240_notification_workspace_updated_version_message.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000240_notification_workspace_updated_version_message.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000241_delete_user_roles.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000241_delete_user_roles.up.sql` | 35 | 35 | SOURCE | FULL |  |
| `coderd/database/migrations/000242_group_members_view.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000242_group_members_view.up.sql` | 40 | 40 | SOURCE | FULL |  |
| `coderd/database/migrations/000243_custom_role_pkey_fix.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000243_custom_role_pkey_fix.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000244_notifications_delete_template.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000244_notifications_delete_template.up.sql` | 22 | 22 | SOURCE | FULL |  |
| `coderd/database/migrations/000245_notifications_dedupe.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000245_notifications_dedupe.up.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/migrations/000246_provisioner_job_timings.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000246_provisioner_job_timings.up.sql` | 45 | 45 | SOURCE | FULL |  |
| `coderd/database/migrations/000247_notifications_user_suspended.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000247_notifications_user_suspended.up.sql` | 31 | 31 | SOURCE | FULL |  |
| `coderd/database/migrations/000248_notifications_manual_build_failed.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000248_notifications_manual_build_failed.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000249_workspace_app_hidden.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000249_workspace_app_hidden.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000250_built_in_psk_provisioner_keys.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000250_built_in_psk_provisioner_keys.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000251_crypto_keys.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000251_crypto_keys.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000252_group_member_trigger.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000252_group_member_trigger.up.sql` | 23 | 23 | SOURCE | FULL |  |
| `coderd/database/migrations/000253_email_reports.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000253_email_reports.up.sql` | 30 | 30 | SOURCE | FULL |  |
| `coderd/database/migrations/000254_fix_report_float.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000254_fix_report_float.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000255_agent_stats_usage.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000255_agent_stats_usage.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000256_add_display_name_to_workspace_agent_scripts.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000256_add_display_name_to_workspace_agent_scripts.up.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000257_workspace_agent_script_timings.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000257_workspace_agent_script_timings.up.sql` | 31 | 31 | SOURCE | FULL |  |
| `coderd/database/migrations/000258_add_otp_reset_to_user.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000258_add_otp_reset_to_user.up.sql` | 13 | 13 | SOURCE | FULL |  |
| `coderd/database/migrations/000259_rename_first_organization.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000259_rename_first_organization.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000260_remove_dark_blue_theme.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000260_remove_dark_blue_theme.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000261_notifications_forgot_password.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000261_notifications_forgot_password.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000262_improve_notification_templates.down.sql` | 84 | 84 | SOURCE | FULL |  |
| `coderd/database/migrations/000262_improve_notification_templates.up.sql` | 128 | 128 | SOURCE | FULL |  |
| `coderd/database/migrations/000263_consistent_notification_initiator_naming.down.sql` | 55 | 55 | SOURCE | FULL |  |
| `coderd/database/migrations/000263_consistent_notification_initiator_naming.up.sql` | 57 | 57 | SOURCE | FULL |  |
| `coderd/database/migrations/000264_manual_build_failed_notification_template.down.sql` | 18 | 18 | SOURCE | FULL |  |
| `coderd/database/migrations/000264_manual_build_failed_notification_template.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000265_default_values_for_notifications.down.sql` | 41 | 41 | SOURCE | FULL |  |
| `coderd/database/migrations/000265_default_values_for_notifications.up.sql` | 39 | 39 | SOURCE | FULL |  |
| `coderd/database/migrations/000266_update_forgot_password_notification.down.sql` | 0 | 0 | SOURCE | FULL |  |
| `coderd/database/migrations/000266_update_forgot_password_notification.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000267_fix_password_reset_notification_link.down.sql` | 0 | 0 | SOURCE | FULL |  |
| `coderd/database/migrations/000267_fix_password_reset_notification_link.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000268_add_audit_action_request_password_reset.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000268_add_audit_action_request_password_reset.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000269_workspace_with_names.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000269_workspace_with_names.up.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/migrations/000270_template_deprecation_notification.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000270_template_deprecation_notification.up.sql` | 22 | 22 | SOURCE | FULL |  |
| `coderd/database/migrations/000271_cryptokey_features.down.sql` | 18 | 18 | SOURCE | FULL |  |
| `coderd/database/migrations/000271_cryptokey_features.up.sql` | 18 | 18 | SOURCE | FULL |  |
| `coderd/database/migrations/000272_remove_must_reset_password.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000272_remove_must_reset_password.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000273_workspace_updates.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000273_workspace_updates.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000274_rename_user_link_claims.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000274_rename_user_link_claims.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000275_check_tags.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000275_check_tags.up.sql` | 17 | 17 | SOURCE | FULL |  |
| `coderd/database/migrations/000276_workspace_modules.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000276_workspace_modules.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000277_template_version_example_ids.down.sql` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/migrations/000277_template_version_example_ids.up.sql` | 30 | 30 | SOURCE | FULL |  |
| `coderd/database/migrations/000278_workspace_next_start_at.down.sql` | 46 | 46 | SOURCE | FULL |  |
| `coderd/database/migrations/000278_workspace_next_start_at.up.sql` | 65 | 65 | SOURCE | FULL |  |
| `coderd/database/migrations/000279_workspace_create_notification.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000279_workspace_create_notification.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000280_workspace_update_notification.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000280_workspace_update_notification.up.sql` | 30 | 30 | SOURCE | FULL |  |
| `coderd/database/migrations/000281_idpsync_settings.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000281_idpsync_settings.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000282_workspace_app_add_open_in.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000282_workspace_app_add_open_in.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000283_user_status_changes.down.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000283_user_status_changes.up.sql` | 75 | 75 | SOURCE | FULL |  |
| `coderd/database/migrations/000284_allow_disabling_notification_templates_by_default.down.sql` | 18 | 18 | SOURCE | FULL |  |
| `coderd/database/migrations/000284_allow_disabling_notification_templates_by_default.up.sql` | 29 | 29 | SOURCE | FULL |  |
| `coderd/database/migrations/000285_disable_workspace_created_and_manually_updated_notifications_by_default.down.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000285_disable_workspace_created_and_manually_updated_notifications_by_default.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000286_provisioner_daemon_status.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000286_provisioner_daemon_status.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000287_template_read_to_use.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000287_template_read_to_use.up.sql` | 12 | 12 | SOURCE | FULL |  |
| `coderd/database/migrations/000288_telemetry_items.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000288_telemetry_items.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000289_agent_resource_monitors.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000289_agent_resource_monitors.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000290_oom_and_ood_notification.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000290_oom_and_ood_notification.up.sql` | 40 | 40 | SOURCE | FULL |  |
| `coderd/database/migrations/000291_workspace_parameter_presets.down.sql` | 29 | 29 | SOURCE | FULL |  |
| `coderd/database/migrations/000291_workspace_parameter_presets.up.sql` | 44 | 44 | SOURCE | FULL |  |
| `coderd/database/migrations/000292_generate_default_preset_parameter_ids.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000292_generate_default_preset_parameter_ids.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000293_add_audit_types_for_connect_and_open.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000293_add_audit_types_for_connect_and_open.up.sql` | 13 | 13 | SOURCE | FULL |  |
| `coderd/database/migrations/000294_workspace_monitors_state.down.sql` | 11 | 11 | SOURCE | FULL |  |
| `coderd/database/migrations/000294_workspace_monitors_state.up.sql` | 14 | 14 | SOURCE | FULL |  |
| `coderd/database/migrations/000295_test_notification.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000295_test_notification.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000296_organization_soft_delete.down.sql` | 12 | 12 | SOURCE | FULL |  |
| `coderd/database/migrations/000296_organization_soft_delete.up.sql` | 85 | 85 | SOURCE | FULL |  |
| `coderd/database/migrations/000297_notifications_inbox.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000297_notifications_inbox.up.sql` | 17 | 17 | SOURCE | FULL |  |
| `coderd/database/migrations/000298_provisioner_jobs_status_idx.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000298_provisioner_jobs_status_idx.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000299_user_configs.down.sql` | 59 | 59 | SOURCE | FULL |  |
| `coderd/database/migrations/000299_user_configs.up.sql` | 62 | 62 | SOURCE | FULL |  |
| `coderd/database/migrations/000300_notifications_method_inbox.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000300_notifications_method_inbox.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000301_add_workspace_app_audit_sessions.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000301_add_workspace_app_audit_sessions.up.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/migrations/000302_fix_app_audit_session_race.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000302_fix_app_audit_session_race.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000303_add_workspace_agent_devcontainers.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000303_add_workspace_agent_devcontainers.up.sql` | 19 | 19 | SOURCE | FULL |  |
| `coderd/database/migrations/000304_github_com_user_id_comment.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000304_github_com_user_id_comment.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000305_remove_greetings_notifications_templates.down.sql` | 69 | 69 | SOURCE | FULL |  |
| `coderd/database/migrations/000305_remove_greetings_notifications_templates.up.sql` | 49 | 49 | SOURCE | FULL |  |
| `coderd/database/migrations/000306_template_version_terraform_values.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000306_template_version_terraform_values.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000307_fix_notifications_actions_url.down.sql` | 23 | 23 | SOURCE | FULL |  |
| `coderd/database/migrations/000307_fix_notifications_actions_url.up.sql` | 23 | 23 | SOURCE | FULL |  |
| `coderd/database/migrations/000308_system_user.down.sql` | 50 | 50 | SOURCE | FULL |  |
| `coderd/database/migrations/000308_system_user.up.sql` | 57 | 57 | SOURCE | FULL |  |
| `coderd/database/migrations/000309_add_devcontainer_name.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000309_add_devcontainer_name.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000310_update_protect_deleting_organization_function.down.sql` | 77 | 77 | SOURCE | FULL |  |
| `coderd/database/migrations/000310_update_protect_deleting_organization_function.up.sql` | 96 | 96 | SOURCE | FULL |  |
| `coderd/database/migrations/000311_improve_dormant_workspace_notification.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000311_improve_dormant_workspace_notification.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000312_webpush_subscriptions.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000312_webpush_subscriptions.up.sql` | 13 | 13 | SOURCE | FULL |  |
| `coderd/database/migrations/000313_workspace_app_statuses.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000313_workspace_app_statuses.up.sql` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/migrations/000314_prebuilds.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000314_prebuilds.up.sql` | 62 | 62 | SOURCE | FULL |  |
| `coderd/database/migrations/000315_preset_prebuilds.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000315_preset_prebuilds.up.sql` | 19 | 19 | SOURCE | FULL |  |
| `coderd/database/migrations/000316_group_build_failure_notifications.down.sql` | 21 | 21 | SOURCE | FULL |  |
| `coderd/database/migrations/000316_group_build_failure_notifications.up.sql` | 29 | 29 | SOURCE | FULL |  |
| `coderd/database/migrations/000317_workspace_app_status_drop_fields.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000317_workspace_app_status_drop_fields.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000318_update_protect_deleting_orgs_to_filter_deleted_users.down.sql` | 96 | 96 | SOURCE | FULL |  |
| `coderd/database/migrations/000318_update_protect_deleting_orgs_to_filter_deleted_users.up.sql` | 101 | 101 | SOURCE | FULL |  |
| `coderd/database/migrations/000319_chat.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000319_chat.up.sql` | 17 | 17 | SOURCE | FULL |  |
| `coderd/database/migrations/000320_terraform_cached_modules.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000320_terraform_cached_modules.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000321_add_parent_id_to_workspace_agents.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000321_add_parent_id_to_workspace_agents.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000322_rename_test_notification.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000322_rename_test_notification.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000323_workspace_latest_builds_optimization.down.sql` | 58 | 58 | SOURCE | FULL |  |
| `coderd/database/migrations/000323_workspace_latest_builds_optimization.up.sql` | 85 | 85 | SOURCE | FULL |  |
| `coderd/database/migrations/000324_resource_replacements_notification.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000324_resource_replacements_notification.up.sql` | 34 | 34 | SOURCE | FULL |  |
| `coderd/database/migrations/000325_dynamic_parameters_metadata.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000325_dynamic_parameters_metadata.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000326_add_api_key_scope_to_workspace_agents.down.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000326_add_api_key_scope_to_workspace_agents.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000327_version_dynamic_parameter_flow.down.sql` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/migrations/000327_version_dynamic_parameter_flow.up.sql` | 36 | 36 | SOURCE | FULL |  |
| `coderd/database/migrations/000328_prebuild_failure_limit_notification.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000328_prebuild_failure_limit_notification.up.sql` | 25 | 25 | SOURCE | FULL |  |
| `coderd/database/migrations/000329_add_status_to_template_presets.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000329_add_status_to_template_presets.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000330_workspace_with_correct_owner_names.down.sql` | 209 | 209 | SOURCE | FULL |  |
| `coderd/database/migrations/000330_workspace_with_correct_owner_names.up.sql` | 209 | 209 | SOURCE | FULL |  |
| `coderd/database/migrations/000331_app_group.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000331_app_group.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000332_workspace_agent_name_unique_trigger.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000332_workspace_agent_name_unique_trigger.up.sql` | 45 | 45 | SOURCE | FULL |  |
| `coderd/database/migrations/000333_parameter_form_type.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000333_parameter_form_type.up.sql` | 11 | 11 | SOURCE | FULL |  |
| `coderd/database/migrations/000334_dynamic_parameters_opt_out.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000334_dynamic_parameters_opt_out.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000335_ai_tasks.down.sql` | 77 | 77 | SOURCE | FULL |  |
| `coderd/database/migrations/000335_ai_tasks.up.sql` | 103 | 103 | SOURCE | FULL |  |
| `coderd/database/migrations/000336_add_organization_port_sharing_level.down.sql` | 92 | 92 | SOURCE | FULL |  |
| `coderd/database/migrations/000336_add_organization_port_sharing_level.up.sql` | 73 | 73 | SOURCE | FULL |  |
| `coderd/database/migrations/000337_nullable_has_ai_task.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000337_nullable_has_ai_task.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000338_use_deleted_boolean_for_subagents.down.sql` | 96 | 96 | SOURCE | FULL |  |
| `coderd/database/migrations/000338_use_deleted_boolean_for_subagents.up.sql` | 99 | 99 | SOURCE | FULL |  |
| `coderd/database/migrations/000339_add_scheduling_to_presets.down.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000339_add_scheduling_to_presets.up.sql` | 12 | 12 | SOURCE | FULL |  |
| `coderd/database/migrations/000340_workspace_app_status_idle.down.sql` | 15 | 15 | SOURCE | FULL |  |
| `coderd/database/migrations/000340_workspace_app_status_idle.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000341_template_version_preset_default.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000341_template_version_preset_default.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000342_ai_task_sidebar_app_id_column_and_constraint.down.sql` | 52 | 52 | SOURCE | FULL |  |
| `coderd/database/migrations/000342_ai_task_sidebar_app_id_column_and_constraint.up.sql` | 66 | 66 | SOURCE | FULL |  |
| `coderd/database/migrations/000343_delete_chats.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000343_delete_chats.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000344_oauth2_extensions.down.sql` | 17 | 17 | SOURCE | FULL |  |
| `coderd/database/migrations/000344_oauth2_extensions.up.sql` | 38 | 38 | SOURCE | FULL |  |
| `coderd/database/migrations/000345_audit_prebuilds_settings.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000345_audit_prebuilds_settings.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000346_oauth2_provider_app_tokens_denormalize_user_id.down.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000346_oauth2_provider_app_tokens_denormalize_user_id.up.sql` | 21 | 21 | SOURCE | FULL |  |
| `coderd/database/migrations/000347_oauth2_dynamic_registration.down.sql` | 30 | 30 | SOURCE | FULL |  |
| `coderd/database/migrations/000347_oauth2_dynamic_registration.up.sql` | 64 | 64 | SOURCE | FULL |  |
| `coderd/database/migrations/000348_remove_oauth2_app_name_unique_constraint.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000348_remove_oauth2_app_name_unique_constraint.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000349_connection_logs.down.sql` | 11 | 11 | SOURCE | FULL |  |
| `coderd/database/migrations/000349_connection_logs.up.sql` | 68 | 68 | SOURCE | FULL |  |
| `coderd/database/migrations/000350_extend_workspace_build_reason.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000350_extend_workspace_build_reason.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000351_add_icon_and_description_template_version_presets.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000351_add_icon_and_description_template_version_presets.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000352_default_dynamic_templates.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000352_default_dynamic_templates.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000353_template_level_cors.down.sql` | 46 | 46 | SOURCE | FULL |  |
| `coderd/database/migrations/000353_template_level_cors.up.sql` | 52 | 52 | SOURCE | FULL |  |
| `coderd/database/migrations/000354_workspace_acl.down.sql` | 40 | 40 | SOURCE | FULL |  |
| `coderd/database/migrations/000354_workspace_acl.up.sql` | 43 | 43 | SOURCE | FULL |  |
| `coderd/database/migrations/000355_add_provisioner_logs_overflowed.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000355_add_provisioner_logs_overflowed.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000356_enforce_deadline_below_max_deadline.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000356_enforce_deadline_below_max_deadline.up.sql` | 22 | 22 | SOURCE | FULL |  |
| `coderd/database/migrations/000357_add_user_secrets.down.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000357_add_user_secrets.up.sql` | 34 | 34 | SOURCE | FULL |  |
| `coderd/database/migrations/000358_failed_ext_auth_error.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000358_failed_ext_auth_error.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000359_create_usage_events_table.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000359_create_usage_events_table.up.sql` | 25 | 25 | SOURCE | FULL |  |
| `coderd/database/migrations/000360_external_agents.down.sql` | 77 | 77 | SOURCE | FULL |  |
| `coderd/database/migrations/000360_external_agents.up.sql` | 89 | 89 | SOURCE | FULL |  |
| `coderd/database/migrations/000361_username_length_constraint.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000361_username_length_constraint.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000362_aggregate_usage_events.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000362_aggregate_usage_events.up.sql` | 65 | 65 | SOURCE | FULL |  |
| `coderd/database/migrations/000363_workspace_build_initiator_index.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000363_workspace_build_initiator_index.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000364_optimize_getprovisionerdaemonswithstatusbyorganization_query.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000364_optimize_getprovisionerdaemonswithstatusbyorganization_query.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000365_add_index_for_getapikeyslastusedafter.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000365_add_index_for_getapikeyslastusedafter.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000366_create_tasks_data_model.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000366_create_tasks_data_model.up.sql` | 19 | 19 | SOURCE | FULL |  |
| `coderd/database/migrations/000367_workspaceapp_tooltip.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000367_workspaceapp_tooltip.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000368_add_custom_notifications.down.sql` | 15 | 15 | SOURCE | FULL |  |
| `coderd/database/migrations/000368_add_custom_notifications.up.sql` | 38 | 38 | SOURCE | FULL |  |
| `coderd/database/migrations/000369_nullable_conn_log_ip.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000369_nullable_conn_log_ip.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000370_aibridge.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000370_aibridge.up.sql` | 68 | 68 | SOURCE | FULL |  |
| `coderd/database/migrations/000371_api_key_scopes_array_allow_list.down.sql` | 18 | 18 | SOURCE | FULL |  |
| `coderd/database/migrations/000371_api_key_scopes_array_allow_list.up.sql` | 163 | 163 | SOURCE | FULL |  |
| `coderd/database/migrations/000372_aibridge_interception_metadata.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000372_aibridge_interception_metadata.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000373_canonicalize_special_api_key_scopes.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000373_canonicalize_special_api_key_scopes.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000374_aibridge_interception_indices.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000374_aibridge_interception_indices.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000375_add_composite_api_key_scopes.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000375_add_composite_api_key_scopes.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000376_task_status_notifications.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000376_task_status_notifications.up.sql` | 63 | 63 | SOURCE | FULL |  |
| `coderd/database/migrations/000377_add_api_key_scope_wildcards.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000377_add_api_key_scope_wildcards.up.sql` | 42 | 42 | SOURCE | FULL |  |
| `coderd/database/migrations/000378_add_tasks_rbac.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000378_add_tasks_rbac.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000379_create_tasks_with_status_view.down.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/migrations/000379_create_tasks_with_status_view.up.sql` | 104 | 104 | SOURCE | FULL |  |
| `coderd/database/migrations/000380_task_name_unique.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000380_task_name_unique.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000381_add_task_audit.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000381_add_task_audit.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000382_add_columns_to_tasks_with_status.down.sql` | 72 | 72 | SOURCE | FULL |  |
| `coderd/database/migrations/000382_add_columns_to_tasks_with_status.up.sql` | 74 | 74 | SOURCE | FULL |  |
| `coderd/database/migrations/000383_add_task_completed_failed_notification_templates.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000383_add_task_completed_failed_notification_templates.up.sql` | 63 | 63 | SOURCE | FULL |  |
| `coderd/database/migrations/000384_add_workspace_share_scope.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000384_add_workspace_share_scope.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000385_aibridge_fks.down.sql` | 0 | 0 | SOURCE | FULL |  |
| `coderd/database/migrations/000385_aibridge_fks.up.sql` | 49 | 49 | SOURCE | FULL |  |
| `coderd/database/migrations/000386_aibridge_interceptions_ended_at.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000386_aibridge_interceptions_ended_at.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000387_migrate_task_workspaces.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000387_migrate_task_workspaces.up.sql` | 113 | 113 | SOURCE | FULL |  |
| `coderd/database/migrations/000388_oauth_app_byte_reg_access_token.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000388_oauth_app_byte_reg_access_token.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000389_api_key_allow_list_constraint.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000389_api_key_allow_list_constraint.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000390_telemetry_locks.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000390_telemetry_locks.up.sql` | 12 | 12 | SOURCE | FULL |  |
| `coderd/database/migrations/000391_tasks_with_status_user_fields.down.sql` | 74 | 74 | SOURCE | FULL |  |
| `coderd/database/migrations/000391_tasks_with_status_user_fields.up.sql` | 84 | 84 | SOURCE | FULL |  |
| `coderd/database/migrations/000392_disable_tasks_notifications_by_default.down.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000392_disable_tasks_notifications_by_default.up.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000393_workspaces_expanded_task_id.down.sql` | 39 | 39 | SOURCE | FULL |  |
| `coderd/database/migrations/000393_workspaces_expanded_task_id.up.sql` | 42 | 42 | SOURCE | FULL |  |
| `coderd/database/migrations/000394_drop_workspace_build_ai_task_sidebar_app_id_required.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000394_drop_workspace_build_ai_task_sidebar_app_id_required.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000395_drop_ai_task_sidebar_app_id_from_workspace_builds.down.sql` | 45 | 45 | SOURCE | FULL |  |
| `coderd/database/migrations/000395_drop_ai_task_sidebar_app_id_from_workspace_builds.up.sql` | 43 | 43 | SOURCE | FULL |  |
| `coderd/database/migrations/000396_add_aibridge_interceptions_api_key_id.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000396_add_aibridge_interceptions_api_key_id.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000397_experimental_terraform_workspaces.down.sql` | 26 | 26 | SOURCE | FULL |  |
| `coderd/database/migrations/000397_experimental_terraform_workspaces.up.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/migrations/000398_update_task_status_view.down.sql` | 82 | 82 | SOURCE | FULL |  |
| `coderd/database/migrations/000398_update_task_status_view.up.sql` | 142 | 142 | SOURCE | FULL |  |
| `coderd/database/migrations/000399_template_version_presets_last_invalidated_at.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000399_template_version_presets_last_invalidated_at.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000400_add_task_display_name.down.sql` | 87 | 87 | SOURCE | FULL |  |
| `coderd/database/migrations/000400_add_task_display_name.up.sql` | 158 | 158 | SOURCE | FULL |  |
| `coderd/database/migrations/000401_add_workspace_agents_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000401_add_workspace_agents_index.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000402_workspace_app_statuses_app_id_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000402_workspace_app_statuses_app_id_index.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000403_workspaces_expanded_acl_actor_info.down.sql` | 41 | 41 | SOURCE | FULL |  |
| `coderd/database/migrations/000403_workspaces_expanded_acl_actor_info.up.sql` | 65 | 65 | SOURCE | FULL |  |
| `coderd/database/migrations/000404_allow_same_role_name_in_different_orgs.down.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000404_allow_same_role_name_in_different_orgs.up.sql` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/migrations/000405_remove_experiment_terraform_workspaces.down.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000405_remove_experiment_terraform_workspaces.up.sql` | 17 | 17 | SOURCE | FULL |  |
| `coderd/database/migrations/000406_add_system_role_support.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000406_add_system_role_support.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000407_add_workspace_sharing_disabled.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000407_add_workspace_sharing_disabled.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000408_create_org_member_system_roles.down.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000408_create_org_member_system_roles.up.sql` | 85 | 85 | SOURCE | FULL |  |
| `coderd/database/migrations/000409_task_lifecycle.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000409_task_lifecycle.up.sql` | 19 | 19 | SOURCE | FULL |  |
| `coderd/database/migrations/000410_remove_tailnet_v1_tables.down.sql` | 124 | 124 | SOURCE | FULL |  |
| `coderd/database/migrations/000410_remove_tailnet_v1_tables.up.sql` | 20 | 20 | SOURCE | FULL |  |
| `coderd/database/migrations/000411_boundary_usage_stats.down.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000411_boundary_usage_stats.up.sql` | 29 | 29 | SOURCE | FULL |  |
| `coderd/database/migrations/000412_tailnet_tables_unlogged.down.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000412_tailnet_tables_unlogged.up.sql` | 20 | 20 | SOURCE | FULL |  |
| `coderd/database/migrations/000413_add_subagent_id_to_dev_containers.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000413_add_subagent_id_to_dev_containers.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000414_add_update_agent_api_key_scope.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000414_add_update_agent_api_key_scope.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000415_fix_task_pending_status.down.sql` | 142 | 142 | SOURCE | FULL |  |
| `coderd/database/migrations/000415_fix_task_pending_status.up.sql` | 145 | 145 | SOURCE | FULL |  |
| `coderd/database/migrations/000416_workspace_module_reuse_toggle.down.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000416_workspace_module_reuse_toggle.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000417_workspace_acl_object_constraint.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000417_workspace_acl_object_constraint.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000418_add_client_to_aibridge_interceptions.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000418_add_client_to_aibridge_interceptions.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000419_task_pause_resume_notifications.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000419_task_pause_resume_notifications.up.sql` | 63 | 63 | SOURCE | FULL |  |
| `coderd/database/migrations/000420_oauth2_provider_app_codes_add_columns.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000420_oauth2_provider_app_codes_add_columns.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000421_workspace_build_view_drop_provisioner_state.down.sql` | 31 | 31 | SOURCE | FULL |  |
| `coderd/database/migrations/000421_workspace_build_view_drop_provisioner_state.up.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/migrations/000422_chats.down.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000422_chats.up.sql` | 167 | 167 | SOURCE | FULL |  |
| `coderd/database/migrations/000423_chat_archive.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000423_chat_archive.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000424_chat_last_error.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000424_chat_last_error.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000425_remove_chat_workspace_agent_id.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000425_remove_chat_workspace_agent_id.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000426_aibridge_tool_call_id_correlation.down.sql` | 12 | 12 | SOURCE | FULL |  |
| `coderd/database/migrations/000426_aibridge_tool_call_id_correlation.up.sql` | 14 | 14 | SOURCE | FULL |  |
| `coderd/database/migrations/000427_add_workspace_acl_to_tasks_view.down.sql` | 145 | 145 | SOURCE | FULL |  |
| `coderd/database/migrations/000427_add_workspace_acl_to_tasks_view.up.sql` | 151 | 151 | SOURCE | FULL |  |
| `coderd/database/migrations/000428_aibridge_sessions.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000428_aibridge_sessions.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000429_chat_files.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000429_chat_files.up.sql` | 12 | 12 | SOURCE | FULL |  |
| `coderd/database/migrations/000430_chat_pagination_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000430_chat_pagination_index.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000431_add_created_by_to_chat_messages.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000431_add_created_by_to_chat_messages.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000432_chat_diff_status_pr_title_draft.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000432_chat_diff_status_pr_title_draft.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000433_add_is_service_account_to_users.down.sql` | 18 | 18 | SOURCE | FULL |  |
| `coderd/database/migrations/000433_add_is_service_account_to_users.up.sql` | 23 | 23 | SOURCE | FULL |  |
| `coderd/database/migrations/000434_chat_message_role_and_content_version.down.sql` | 15 | 15 | SOURCE | FULL |  |
| `coderd/database/migrations/000434_chat_message_role_and_content_version.up.sql` | 32 | 32 | SOURCE | FULL |  |
| `coderd/database/migrations/000435_add_cost_to_chat_messages.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000435_add_cost_to_chat_messages.up.sql` | 68 | 68 | SOURCE | FULL |  |
| `coderd/database/migrations/000436_add_chat_mode.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000436_add_chat_mode.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000437_chat_diff_status_pr_enrichment.down.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000437_chat_diff_status_pr_enrichment.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000438_chat_diff_status_head_branch.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000438_chat_diff_status_head_branch.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000439_ai_seat_state.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000439_ai_seat_state.up.sql` | 13 | 13 | SOURCE | FULL |  |
| `coderd/database/migrations/000440_ai_seat_audit.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000440_ai_seat_audit.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000441_chat_usage_limits.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000441_chat_usage_limits.up.sql` | 32 | 32 | SOURCE | FULL |  |
| `coderd/database/migrations/000442_aibridge_model_thoughts.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000442_aibridge_model_thoughts.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000443_three_options_for_allowed_workspace_sharing.down.sql` | 52 | 52 | SOURCE | FULL |  |
| `coderd/database/migrations/000443_three_options_for_allowed_workspace_sharing.up.sql` | 101 | 101 | SOURCE | FULL |  |
| `coderd/database/migrations/000444_usage_events_ai_seats.down.sql` | 38 | 38 | SOURCE | FULL |  |
| `coderd/database/migrations/000444_usage_events_ai_seats.up.sql` | 50 | 50 | SOURCE | FULL |  |
| `coderd/database/migrations/000445_chat_message_runtime_ms.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000445_chat_message_runtime_ms.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000446_chat_messages_deleted.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000446_chat_messages_deleted.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000447_mcp_server_configs.down.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000447_mcp_server_configs.up.sql` | 75 | 75 | SOURCE | FULL |  |
| `coderd/database/migrations/000448_group_member_is_service_account.down.sql` | 35 | 35 | SOURCE | FULL |  |
| `coderd/database/migrations/000448_group_member_is_service_account.up.sql` | 36 | 36 | SOURCE | FULL |  |
| `coderd/database/migrations/000449_aibridge_session_indexes.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000449_aibridge_session_indexes.up.sql` | 40 | 40 | SOURCE | FULL |  |
| `coderd/database/migrations/000450_chat_messages_provider_response_id.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000450_chat_messages_provider_response_id.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000451_chat_labels.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000451_chat_labels.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000452_chat_workspace_binding.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000452_chat_workspace_binding.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000453_chat_pin_order.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000453_chat_pin_order.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000454_mcp_server_model_intent.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000454_mcp_server_model_intent.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000455_chat_last_read_message_id.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000455_chat_last_read_message_id.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000456_chat_last_injected_context.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000456_chat_last_injected_context.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000457_chat_access_role.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000457_chat_access_role.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000458_aibridge_provider_name.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000458_aibridge_provider_name.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000459_provider_key_policy.down.sql` | 15 | 15 | SOURCE | FULL |  |
| `coderd/database/migrations/000459_provider_key_policy.up.sql` | 24 | 24 | SOURCE | FULL |  |
| `coderd/database/migrations/000460_user_secrets_value_key_id.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000460_user_secrets_value_key_id.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000461_aibridge_cache_token_columns.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000461_aibridge_cache_token_columns.up.sql` | 26 | 26 | SOURCE | FULL |  |
| `coderd/database/migrations/000462_chat_file_links.down.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000462_chat_file_links.up.sql` | 17 | 17 | SOURCE | FULL |  |
| `coderd/database/migrations/000463_chat_dynamic_tools.down.sql` | 31 | 31 | SOURCE | FULL |  |
| `coderd/database/migrations/000463_chat_dynamic_tools.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000464_aibridge_credential_kind.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000464_aibridge_credential_kind.up.sql` | 12 | 12 | SOURCE | FULL |  |
| `coderd/database/migrations/000465_chat_agent_id_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000465_chat_agent_id_index.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000466_drop_chat_pagination_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000466_drop_chat_pagination_index.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000467_chat_organization_id.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000467_chat_organization_id.up.sql` | 20 | 20 | SOURCE | FULL |  |
| `coderd/database/migrations/000468_chat_debug_runs_and_steps.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000468_chat_debug_runs_and_steps.up.sql` | 63 | 63 | SOURCE | FULL |  |
| `coderd/database/migrations/000469_chat_turn_mode.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000469_chat_turn_mode.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000470_chat_client_type.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000470_chat_client_type.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000471_chat_explore_mode.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000471_chat_explore_mode.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000472_chat_resource_type_audit.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000472_chat_resource_type_audit.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000473_mcp_server_allow_in_plan_mode.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000473_mcp_server_allow_in_plan_mode.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000474_drop_chat_model_config_provider_fk.down.sql` | 34 | 34 | SOURCE | FULL |  |
| `coderd/database/migrations/000474_drop_chat_model_config_provider_fk.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000475_agents_access_org_role.down.sql` | 18 | 18 | SOURCE | FULL |  |
| `coderd/database/migrations/000475_agents_access_org_role.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000476_chat_pin_order_constraints.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000476_chat_pin_order_constraints.up.sql` | 14 | 14 | SOURCE | FULL |  |
| `coderd/database/migrations/000477_chat_auto_archive.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000477_chat_auto_archive.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000478_chat_queued_message_model_config.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000478_chat_queued_message_model_config.up.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000479_webpush_subscriptions_unique_endpoint.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000479_webpush_subscriptions_unique_endpoint.up.sql` | 21 | 21 | SOURCE | FULL |  |
| `coderd/database/migrations/000480_chat_auto_archive_notification_template.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000480_chat_auto_archive_notification_template.up.sql` | 34 | 34 | SOURCE | FULL |  |
| `coderd/database/migrations/000481_user_secret_audit.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000481_user_secret_audit.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000482_add_ai_seat_scopes.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000482_add_ai_seat_scopes.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000483_drop_tailnet_notify_triggers.down.sql` | 43 | 43 | SOURCE | FULL |  |
| `coderd/database/migrations/000483_drop_tailnet_notify_triggers.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000484_mcp_user_oidc_auth.down.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000484_mcp_user_oidc_auth.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000485_chat_last_error_jsonb.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000485_chat_last_error_jsonb.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000486_user_secrets_telemetry_lock.down.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000486_user_secrets_telemetry_lock.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000487_chat_debug_runs_updated_at_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000487_chat_debug_runs_updated_at_index.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000488_chat_last_turn_summary.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000488_chat_last_turn_summary.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000489_ai_model_prices.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000489_ai_model_prices.up.sql` | 19 | 19 | SOURCE | FULL |  |
| `coderd/database/migrations/000490_trigger_delete_user_secrets.down.sql` | 27 | 27 | SOURCE | FULL |  |
| `coderd/database/migrations/000490_trigger_delete_user_secrets.up.sql` | 64 | 64 | SOURCE | FULL |  |
| `coderd/database/migrations/000491_mcp_server_forward_coder_headers.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000491_mcp_server_forward_coder_headers.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000492_delete_org_members_on_user_soft_delete.down.sql` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/migrations/000492_delete_org_members_on_user_soft_delete.up.sql` | 50 | 50 | SOURCE | FULL |  |
| `coderd/database/migrations/000493_idx_chat_diff_statuses_url_lower.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000493_idx_chat_diff_statuses_url_lower.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000494_chat_messages_user_prompts_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000494_chat_messages_user_prompts_index.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000495_ai_providers.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000495_ai_providers.up.sql` | 67 | 67 | SOURCE | FULL |  |
| `coderd/database/migrations/000496_chat_database_foundation.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000496_chat_database_foundation.up.sql` | 35 | 35 | SOURCE | FULL |  |
| `coderd/database/migrations/000497_group_ai_budgets.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000497_group_ai_budgets.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000498_soft_delete_stale_workspace_agents.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000498_soft_delete_stale_workspace_agents.up.sql` | 62 | 62 | SOURCE | FULL |  |
| `coderd/database/migrations/000499_ai_provider_type_chatd_values.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000499_ai_provider_type_chatd_values.up.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/migrations/000500_audit_group_ai_budget_resource_type.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000500_audit_group_ai_budget_resource_type.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000501_chat_acl_sharing.down.sql` | 45 | 45 | SOURCE | FULL |  |
| `coderd/database/migrations/000501_chat_acl_sharing.up.sql` | 60 | 60 | SOURCE | FULL |  |
| `coderd/database/migrations/000502_user_skills.down.sql` | 43 | 43 | SOURCE | FULL |  |
| `coderd/database/migrations/000502_user_skills.up.sql` | 138 | 138 | SOURCE | FULL |  |
| `coderd/database/migrations/000503_ai_providers_schema_expand.down.sql` | 46 | 46 | SOURCE | FULL |  |
| `coderd/database/migrations/000503_ai_providers_schema_expand.up.sql` | 72 | 72 | SOURCE | FULL |  |
| `coderd/database/migrations/000504_ai_providers_backfill.down.sql` | 55 | 55 | SOURCE | FULL |  |
| `coderd/database/migrations/000504_ai_providers_backfill.up.sql` | 78 | 78 | SOURCE | FULL |  |
| `coderd/database/migrations/000505_ai_providers_legacy_cleanup.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000505_ai_providers_legacy_cleanup.up.sql` | 140 | 140 | SOURCE | FULL |  |
| `coderd/database/migrations/000506_ai_provider_type_copilot_value.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000506_ai_provider_type_copilot_value.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000507_boundary_sessions_and_logs.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000507_boundary_sessions_and_logs.up.sql` | 43 | 43 | SOURCE | FULL |  |
| `coderd/database/migrations/000508_chat_turn_api_key_id.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000508_chat_turn_api_key_id.up.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000509_user_secrets_limits.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000509_user_secrets_limits.up.sql` | 105 | 105 | SOURCE | FULL |  |
| `coderd/database/migrations/000510_cleanup_chats_mcp_server_ids_on_delete.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000510_cleanup_chats_mcp_server_ids_on_delete.up.sql` | 41 | 41 | SOURCE | FULL |  |
| `coderd/database/migrations/000511_boundary_log_scopes.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000511_boundary_log_scopes.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000512_boundary_session_owner.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000512_boundary_session_owner.up.sql` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/migrations/000513_user_ai_budget_overrides.down.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000513_user_ai_budget_overrides.up.sql` | 76 | 76 | SOURCE | FULL |  |
| `coderd/database/migrations/000514_ai_gateway_keys.down.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000514_ai_gateway_keys.up.sql` | 25 | 25 | SOURCE | FULL |  |
| `coderd/database/migrations/000515_gitsshkeys_private_key_key_id.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000515_gitsshkeys_private_key_key_id.up.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000516_org_default_member_roles.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000516_org_default_member_roles.up.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000517_audit_user_ai_budget_override_resource_type.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000517_audit_user_ai_budget_override_resource_type.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000518_fix_dormancy_notification_docs_urls.down.sql` | 20 | 20 | SOURCE | FULL |  |
| `coderd/database/migrations/000518_fix_dormancy_notification_docs_urls.up.sql` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/migrations/000519_chatd_core_state_machine.down.sql` | 106 | 106 | SOURCE | FULL |  |
| `coderd/database/migrations/000519_chatd_core_state_machine.up.sql` | 358 | 358 | SOURCE | FULL |  |
| `coderd/database/migrations/000520_aibridge_agent_firewall_session.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000520_aibridge_agent_firewall_session.up.sql` | 15 | 15 | SOURCE | FULL |  |
| `coderd/database/migrations/000521_drop_boundary_logs_session_fk.down.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000521_drop_boundary_logs_session_fk.up.sql` | 6 | 6 | SOURCE | FULL |  |
| `coderd/database/migrations/000522_workspace_agent_context.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000522_workspace_agent_context.up.sql` | 67 | 67 | SOURCE | FULL |  |
| `coderd/database/migrations/000523_chat_context_hydration.down.sql` | 54 | 54 | SOURCE | FULL |  |
| `coderd/database/migrations/000523_chat_context_hydration.up.sql` | 70 | 70 | SOURCE | FULL |  |
| `coderd/database/migrations/000524_aibridge_token_usage_cost.down.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000524_aibridge_token_usage_cost.up.sql` | 15 | 15 | SOURCE | FULL |  |
| `coderd/database/migrations/000525_chat_context_resources.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000525_chat_context_resources.up.sql` | 30 | 30 | SOURCE | FULL |  |
| `coderd/database/migrations/000526_boundary_log_owner.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000526_boundary_log_owner.up.sql` | 14 | 14 | SOURCE | FULL |  |
| `coderd/database/migrations/000527_dormancy_notification_use_til_delete.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000527_dormancy_notification_use_til_delete.up.sql` | 11 | 11 | SOURCE | FULL |  |
| `coderd/database/migrations/000528_workspace_autostop_notification.down.sql` | 51 | 51 | SOURCE | FULL |  |
| `coderd/database/migrations/000528_workspace_autostop_notification.up.sql` | 68 | 68 | SOURCE | FULL |  |
| `coderd/database/migrations/000529_chat_drop_last_injected_context.down.sql` | 55 | 55 | SOURCE | FULL |  |
| `coderd/database/migrations/000529_chat_drop_last_injected_context.up.sql` | 55 | 55 | SOURCE | FULL |  |
| `coderd/database/migrations/000530_relay_host_nats_port.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000530_relay_host_nats_port.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000531_ai_gateway_key_update_scope.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000531_ai_gateway_key_update_scope.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000532_rename_ai_gateway_key_last_heartbeat_at.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000532_rename_ai_gateway_key_last_heartbeat_at.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000533_nats_ca_crypto_key_feature.down.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/migrations/000533_nats_ca_crypto_key_feature.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000534_drop_chat_model_configs_provider.down.sql` | 13 | 13 | SOURCE | FULL |  |
| `coderd/database/migrations/000534_drop_chat_model_configs_provider.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000535_autostop_reminder_wording.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000535_autostop_reminder_wording.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000536_ai_user_daily_spend.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000536_ai_user_daily_spend.up.sql` | 21 | 21 | SOURCE | FULL |  |
| `coderd/database/migrations/000537_aibridge_tool_usage_provider_item_id.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000537_aibridge_tool_usage_provider_item_id.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000538_chat_shared_notification.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000538_chat_shared_notification.up.sql` | 27 | 27 | SOURCE | FULL |  |
| `coderd/database/migrations/000539_ai_provider_icons.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000539_ai_provider_icons.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000540_workspace_build_orchestrations.down.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000540_workspace_build_orchestrations.up.sql` | 103 | 103 | SOURCE | FULL |  |
| `coderd/database/migrations/000541_aibridge_interception_error.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000541_aibridge_interception_error.up.sql` | 19 | 19 | SOURCE | FULL |  |
| `coderd/database/migrations/000542_chat_reasoning_effort.down.sql` | 61 | 61 | SOURCE | FULL |  |
| `coderd/database/migrations/000542_chat_reasoning_effort.up.sql` | 88 | 88 | SOURCE | FULL |  |
| `coderd/database/migrations/000543_chat_status_remove_unused.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000543_chat_status_remove_unused.up.sql` | 91 | 91 | SOURCE | FULL |  |
| `coderd/database/migrations/000544_mcp_token_refresh_failure.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000544_mcp_token_refresh_failure.up.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000545_chat_search_schema.down.sql` | 68 | 68 | SOURCE | FULL |  |
| `coderd/database/migrations/000545_chat_search_schema.up.sql` | 97 | 97 | SOURCE | FULL |  |
| `coderd/database/migrations/000546_drop_chat_history_api_key_fks.down.sql` | 25 | 25 | SOURCE | FULL |  |
| `coderd/database/migrations/000546_drop_chat_history_api_key_fks.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000547_mcp_server_oauth2_revocation_url.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000547_mcp_server_oauth2_revocation_url.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000548_drop_chat_gateway_key_columns.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000548_drop_chat_gateway_key_columns.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000549_chat_compaction_requested_at.down.sql` | 53 | 53 | SOURCE | FULL |  |
| `coderd/database/migrations/000549_chat_compaction_requested_at.up.sql` | 61 | 61 | SOURCE | FULL |  |
| `coderd/database/migrations/000550_aibridge_firewall_seq_index.down.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000550_aibridge_firewall_seq_index.up.sql` | 15 | 15 | SOURCE | FULL |  |
| `coderd/database/migrations/000551_chat_summary.down.sql` | 57 | 57 | SOURCE | FULL |  |
| `coderd/database/migrations/000551_chat_summary.up.sql` | 60 | 60 | SOURCE | FULL |  |
| `coderd/database/migrations/000552_ai_budget_notifications.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000552_ai_budget_notifications.up.sql` | 53 | 53 | SOURCE | FULL |  |
| `coderd/database/migrations/000553_ai_budget_admin_notifications.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000553_ai_budget_admin_notifications.up.sql` | 61 | 61 | SOURCE | FULL |  |
| `coderd/database/migrations/000554_aibridge_token_usage_spend_export_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000554_aibridge_token_usage_spend_export_index.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000555_legacy_none_login_to_password.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000555_legacy_none_login_to_password.up.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000556_user_secrets_enabled.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000556_user_secrets_enabled.up.sql` | 30 | 30 | SOURCE | FULL |  |
| `coderd/database/migrations/000557_connection_type_tunnel.down.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000557_connection_type_tunnel.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000558_audit_oauth2_provider_settings.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000558_audit_oauth2_provider_settings.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000559_chat_messages_last_by_role_index.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000559_chat_messages_last_by_role_index.up.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000560_chat_summary_boundary_index_by_id.down.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000560_chat_summary_boundary_index_by_id.up.sql` | 10 | 10 | SOURCE | FULL |  |
| `coderd/database/migrations/000561_usage_events_agent_runtime.down.sql` | 50 | 50 | SOURCE | FULL |  |
| `coderd/database/migrations/000561_usage_events_agent_runtime.up.sql` | 55 | 55 | SOURCE | FULL |  |
| `coderd/database/migrations/000562_oauth2_public_client_tokens.down.sql` | 8 | 8 | SOURCE | FULL |  |
| `coderd/database/migrations/000562_oauth2_public_client_tokens.up.sql` | 26 | 26 | SOURCE | FULL |  |
| `coderd/database/migrations/000563_template_agents_allowed.down.sql` | 17 | 17 | SOURCE | FULL |  |
| `coderd/database/migrations/000563_template_agents_allowed.up.sql` | 64 | 64 | SOURCE | FULL |  |
| `coderd/database/migrations/000564_delete_agents_template_allowlist.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000564_delete_agents_template_allowlist.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000565_oauth2_client_type_constraint.down.sql` | 5 | 5 | SOURCE | FULL |  |
| `coderd/database/migrations/000565_oauth2_client_type_constraint.up.sql` | 19 | 19 | SOURCE | FULL |  |
| `coderd/database/migrations/000566_oauth2_auth_method_backfill.down.sql` | 7 | 7 | SOURCE | FULL |  |
| `coderd/database/migrations/000566_oauth2_auth_method_backfill.up.sql` | 31 | 31 | SOURCE | FULL |  |
| `coderd/database/migrations/000567_chat_file_purge_indexes.down.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000567_chat_file_purge_indexes.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000568_service_account_notifications.down.sql` | 35 | 35 | SOURCE | FULL |  |
| `coderd/database/migrations/000568_service_account_notifications.up.sql` | 40 | 40 | SOURCE | FULL |  |
| `coderd/database/migrations/000569_oauth2_scope_columns.down.sql` | 3 | 3 | SOURCE | FULL |  |
| `coderd/database/migrations/000569_oauth2_scope_columns.up.sql` | 30 | 30 | SOURCE | FULL |  |
| `coderd/database/migrations/000570_usage_events_agent_runtime_invariants.down.sql` | 9 | 9 | SOURCE | FULL |  |
| `coderd/database/migrations/000570_usage_events_agent_runtime_invariants.up.sql` | 24 | 24 | SOURCE | FULL |  |
| `coderd/database/migrations/000571_pool_aware_chat_acquisition_index.down.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000571_pool_aware_chat_acquisition_index.up.sql` | 4 | 4 | SOURCE | FULL |  |
| `coderd/database/migrations/000572_chat_files_token_crypto_key_feature.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000572_chat_files_token_crypto_key_feature.up.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000573_audit_chat_instruction_settings.down.sql` | 1 | 1 | SOURCE | FULL |  |
| `coderd/database/migrations/000573_audit_chat_instruction_settings.up.sql` | 2 | 2 | SOURCE | FULL |  |
| `coderd/database/migrations/000574_mcp_server_configs_organization_id.down.sql` | 16 | 16 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000574_mcp_server_configs_organization_id.up.sql` | 21 | 21 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000575_audit_mcp_server_config.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000575_audit_mcp_server_config.up.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000576_mcp_server_config_acl.down.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000576_mcp_server_config_acl.up.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000577_external_auth_lock.down.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000577_external_auth_lock.up.sql` | 32 | 32 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000578_ai_model_price_source.down.sql` | 11 | 11 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000578_ai_model_price_source.up.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000579_ai_budget_admin_notification_actions.down.sql` | 29 | 29 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000579_ai_budget_admin_notification_actions.up.sql` | 43 | 43 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000580_chat_model_config_organization.down.sql` | 27 | 27 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000580_chat_model_config_organization.up.sql` | 40 | 40 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000581_chat_model_config_scopes.down.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000581_chat_model_config_scopes.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000582_audit_chat_model_config.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000582_audit_chat_model_config.up.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000583_chat_model_override_org_scope.down.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000583_chat_model_override_org_scope.up.sql` | 54 | 54 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000584_audit_chat_operational_settings.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000584_audit_chat_operational_settings.up.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000585_chat_search_english_config.down.sql` | 80 | 80 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000585_chat_search_english_config.up.sql` | 85 | 85 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000586_template_allow_workspace_renames.down.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000586_template_allow_workspace_renames.up.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000587_remove_agents_access_role.down.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000587_remove_agents_access_role.up.sql` | 11 | 11 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000588_unpriced_ai_models_notification.down.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000588_unpriced_ai_models_notification.up.sql` | 30 | 30 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000589_delete_tf_modules.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000589_delete_tf_modules.up.sql` | 85 | 85 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000590_workspace_agent_session_counts.down.sql` | 23 | 23 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000590_workspace_agent_session_counts.up.sql` | 78 | 78 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000591_chat_file_links_unique_file_id.down.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000591_chat_file_links_unique_file_id.up.sql` | 14 | 14 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000592_remove_task_notifications.down.sql` | 65 | 65 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000592_remove_task_notifications.up.sql` | 15 | 15 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000593_remove_has_ai_task_and_task_build_reasons.down.sql` | 91 | 91 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000593_remove_has_ai_task_and_task_build_reasons.up.sql` | 99 | 99 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000594_drop_task_tables.down.sql` | 209 | 209 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000594_drop_task_tables.up.sql` | 54 | 54 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000595_remove_task_permissions.down.sql` | 258 | 258 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000595_remove_task_permissions.up.sql` | 337 | 337 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000596_template_usage_stats_session_usage.down.sql` | 97 | 97 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000596_template_usage_stats_session_usage.up.sql` | 49 | 49 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000597_aibridge_workspace_context.down.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000597_aibridge_workspace_context.up.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000598_mcp_server_signing_secret.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000598_mcp_server_signing_secret.up.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000599_oauth2_redirect_uris_primary.down.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000599_oauth2_redirect_uris_primary.up.sql` | 28 | 28 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000600_chat_messages_queued_message_id.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000600_chat_messages_queued_message_id.up.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000601_chat_mcp_servers.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000601_chat_mcp_servers.up.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000602_restore_agents_access_default_role.down.sql` | 8 | 8 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000602_restore_agents_access_default_role.up.sql` | 7 | 7 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000603_connection_logs_client_session_id.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000603_connection_logs_client_session_id.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000604_audit_experiment_rule_resource_type.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000604_audit_experiment_rule_resource_type.up.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000605_aibridge_provider_model.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000605_aibridge_provider_model.up.sql` | 12 | 12 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000606_chat_diff_statuses_composite_key.down.sql` | 25 | 25 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000606_chat_diff_statuses_composite_key.up.sql` | 16 | 16 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000607_chat_projects.down.sql` | 62 | 62 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000607_chat_projects.up.sql` | 90 | 90 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000608_chat_title_source.down.sql` | 60 | 60 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000608_chat_title_source.up.sql` | 72 | 72 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000609_chat_automations.down.sql` | 80 | 80 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000609_chat_automations.up.sql` | 232 | 232 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000610_chat_automation_scopes.down.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000610_chat_automation_scopes.up.sql` | 8 | 8 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000611_chat_manage_automations_enabled.down.sql` | 60 | 60 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000611_chat_manage_automations_enabled.up.sql` | 89 | 89 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000612_chat_project_memories.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000612_chat_project_memories.up.sql` | 24 | 24 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000613_chat_organization_system_prompts.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000613_chat_organization_system_prompts.up.sql` | 10 | 10 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000614_chat_messages_pagination_index.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000614_chat_messages_pagination_index.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000615_remove_chat_automations.down.sql` | 241 | 241 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000615_remove_chat_automations.up.sql` | 127 | 127 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000616_remove_chat_automation_permissions.down.sql` | 269 | 269 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000616_remove_chat_automation_permissions.up.sql` | 365 | 365 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000617_connection_logs_method_app_name.down.sql` | 37 | 37 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000617_connection_logs_method_app_name.up.sql` | 26 | 26 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000618_workspace_agent_script_dependencies.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000618_workspace_agent_script_dependencies.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000619_chat_project_instructions.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000619_chat_project_instructions.up.sql` | 11 | 11 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000620_audit_chat_project_instructions_resource_type.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000620_audit_chat_project_instructions_resource_type.up.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000621_skills.down.sql` | 118 | 118 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000621_skills.up.sql` | 160 | 160 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000622_mcp_server_oauth2_resource.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000622_mcp_server_oauth2_resource.up.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000623_chat_project_sharing.down.sql` | 10 | 10 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000623_chat_project_sharing.up.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000624_workspace_secrets.down.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000624_workspace_secrets.up.sql` | 143 | 143 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000625_template_version_script_order_usage.down.sql` | 36 | 36 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000625_template_version_script_order_usage.up.sql` | 44 | 44 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000626_connection_logs_bytes.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000626_connection_logs_bytes.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000627_workspace_agent_script_timing_skipped_canceled.down.sql` | 23 | 23 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000627_workspace_agent_script_timing_skipped_canceled.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000628_audit_chat_project_skill_resource_type.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000628_audit_chat_project_skill_resource_type.up.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000629_chat_project_acl_org_member_delete.down.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000629_chat_project_acl_org_member_delete.up.sql` | 33 | 33 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000630_ai_model_configs.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000630_ai_model_configs.up.sql` | 32 | 32 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000631_agents_acp_sessions.down.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000631_agents_acp_sessions.up.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000632_drop_chat_debug_stale_indexes.down.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000632_drop_chat_debug_stale_indexes.up.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000633_skill_action_model_invocable.down.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000633_skill_action_model_invocable.up.sql` | 7 | 7 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000634_aibridge_interception_organization.down.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000634_aibridge_interception_organization.up.sql` | 21 | 21 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000635_chat_model_override_computer_use.down.sql` | 8 | 8 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000635_chat_model_override_computer_use.up.sql` | 10 | 10 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000636_organization_skill_member_preferences.down.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000636_organization_skill_member_preferences.up.sql` | 35 | 35 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000637_delete_mcp_tool_search_experiment_rule.down.sql` | 1 | 1 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000637_delete_mcp_tool_search_experiment_rule.up.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000638_chat_queued_messages_editing_since.down.sql` | 47 | 47 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/000638_chat_queued_messages_editing_since.up.sql` | 47 | 47 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/create_fixture.sh` | 30 | 30 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/create_migration.sh` | 51 | 51 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/fix_migration_numbers.sh` | 97 | 97 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migrate.go` | 283 | 283 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migrate_test.go` | 4792 | 4792 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migration000596_test.go` | 455 | 455 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migration000609_test.go` | 242 | 242 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migration000615_test.go` | 253 | 253 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migration000617_test.go` | 150 | 150 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migration000629_test.go` | 55 | 55 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/migration000638_test.go` | 256 | 256 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000022_initial_v0.6.6.up.sql` | 911 | 911 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000024_example.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000048_userdelete.up.sql` | 34 | 34 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000091_lifecycle.up.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000104_lifecycle.up.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000106_pre_workspace_agent_stats_connection_latency.up.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000107_post_workspace_agent_stats_connection_latency.up.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000110_workspace_agent_startup_logs.up.sql` | 9 | 9 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000111_workspace_agent_metadata.up.sql` | 18 | 18 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000119_workspace_proxy_token.up.sql` | 15 | 15 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000130_ha_coordinator.up.sql` | 28 | 28 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000150_workspace_app_usage_stats.up.sql` | 133 | 133 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000156_pg_coordinator_single_tailnet.up.sql` | 9 | 9 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000157_workspace_agent_script.up.sql` | 39 | 39 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000168_pg_coord_tailnet_v2_api.up.sql` | 18 | 18 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000182_oauth2_provider.up.sql` | 21 | 21 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000187_jfrog_xray.up.sql` | 11 | 11 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000191_ workspace_agent_port_share.up.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000195_oauth2_provider_codes.up.sql` | 23 | 23 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000203_template_usage_stats.up.sql` | 30 | 30 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000209_custom_roles.up.sql` | 20 | 20 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000221_notifications.up.sql` | 21 | 21 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000227_provisioner_keys.up.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000238_notifications_preferences.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000246_provisioner_job_timings.up.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000251_crypto_keys.up.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000257_workspace_agent_script_timings.up.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000271_cryptokey_features.up.sql` | 40 | 40 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000276_workspace_modules.up.sql` | 20 | 20 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000283_user_status_changes.up.sql` | 42 | 42 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000288_telemetry_items.up.sql` | 4 | 4 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000289_agent_resource_monitors.up.sql` | 30 | 30 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000291_workspace_parameter_presets.up.sql` | 32 | 32 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000297_notifications_inbox.up.sql` | 25 | 25 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000301_add_workspace_app_audit_sessions.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000303_add_workspace_agent_devcontainers.up.sql` | 15 | 15 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000306_add_terraform_plans.up.sql` | 12 | 12 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000312_webpush_subscriptions.up.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000313_workspace_app_statuses.up.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000315_preset_prebuilds.up.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000319_chat.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000339_add_scheduling_to_presets.up.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000349_connection_logs.up.sql` | 53 | 53 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000357_add_user_secrets.up.sql` | 18 | 18 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000359_create_usage_events_table.up.sql` | 60 | 60 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000366_create_tasks_data_model.up.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000370_aibridge.up.sql` | 158 | 158 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000371_add_api_key_and_oauth2_provider_app_token.up.sql` | 57 | 57 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000379_create_tasks_with_status_view.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000390_telemetry_locks.up.sql` | 8 | 8 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000403_pre_allow_same_role_name_in_different_orgs.up.sql` | 10 | 10 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000409_task_lifecycle.up.sql` | 16 | 16 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000411_boundary_usage_stats.up.sql` | 2 | 2 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000416_pre_workspace_acl_object_constraint.up.sql` | 35 | 35 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000422_chat_provider_model_configs.up.sql` | 220 | 220 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000424_chat_last_error.up.sql` | 27 | 27 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000429_chat_files.up.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000432_pre_service_account_constraints.up.sql` | 27 | 27 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000433_service_accounts.up.sql` | 41 | 41 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000438_pre_organization_service_account_role.up.sql` | 28 | 28 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000439_ai_seat_state.up.sql` | 11 | 11 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000441_chat_usage_limits.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000442_aibridge_model_thoughts.up.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000444_usage_events_ai_seats.up.sql` | 20 | 20 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000447_mcp_server_configs.up.sql` | 48 | 48 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000459_provider_key_policy.up.sql` | 16 | 16 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000462_chat_file_links.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000468_chat_debug_runs_and_steps.up.sql` | 65 | 65 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000473_mcp_server_allow_in_plan_mode.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000475_chat_model_config_soft_deleted.up.sql` | 41 | 41 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000485_chat_last_error_jsonb.up.sql` | 28 | 28 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000486_user_secrets_telemetry_lock.up.sql` | 3 | 3 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000489_ai_model_prices.up.sql` | 10 | 10 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000491_mcp_server_forward_coder_headers.up.sql` | 6 | 6 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000495_ai_providers.up.sql` | 56 | 56 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000497_group_ai_budgets.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000502_user_skills.up.sql` | 18 | 18 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000503_ai_providers_schema_expand.up.sql` | 11 | 11 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000507_boundary_sessions_and_logs.up.sql` | 35 | 35 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000512_boundary_session_owner.up.sql` | 42 | 42 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000513_user_ai_budget_overrides.up.sql` | 15 | 15 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000514_ai_gateway_keys.up.sql` | 15 | 15 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000519_chatd_core_state_machine.up.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000522_workspace_agent_context.up.sql` | 95 | 95 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000525_chat_context_resources.up.sql` | 82 | 82 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000536_ai_user_daily_spend.up.sql` | 7 | 7 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000540_workspace_build_orchestrations.up.sql` | 21 | 21 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000561_usage_events_agent_runtime.up.sql` | 20 | 20 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000574_mcp_server_configs_organization_id.up.sql` | 149 | 149 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000576_mcp_server_config_acl.up.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000580_chat_model_config_organization.up.sql` | 91 | 91 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000583_chat_model_override_org_scope.up.sql` | 30 | 30 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000590_workspace_agent_session_counts.up.sql` | 8 | 8 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000596_template_usage_stats_session_usage.up.sql` | 40 | 40 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000599_oauth2_redirect_uris_primary.up.sql` | 13 | 13 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000601_chat_mcp_servers.up.sql` | 24 | 24 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000607_chat_projects.up.sql` | 9 | 9 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000609_chat_automations.up.sql` | 102 | 102 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000612_chat_project_memories.up.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000613_chat_organization_system_prompts.up.sql` | 5 | 5 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000618_workspace_agent_script_dependencies.up.sql` | 29 | 29 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000619_chat_project_instructions.up.sql` | 7 | 7 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000621_skills.up.sql` | 21 | 21 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000624_workspace_secrets.up.sql` | 22 | 22 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000630_ai_model_configs.up.sql` | 10 | 10 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/fixtures/000636_organization_skill_member_preferences.up.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/full_dumps/v0.6.6/000022_dump_v0.6.6.up.sql` | 922 | 922 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/full_dumps/v0.7.12/000028_dump_v0.7.12.up.sql` | 1991 | 1991 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql` | 2533 | 2533 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/migrations/txnmigrator.go` | 168 | 168 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/modelmethods.go` | 1139 | 1139 | SOURCE | SOURCE |  |
| `coderd/database/modelmethods_internal_test.go` | 391 | 391 | SOURCE | TEST |  |
| `coderd/database/modelqueries.go` | 1408 | 1408 | SOURCE | SOURCE |  |
| `coderd/database/modelqueries_internal_test.go` | 140 | 140 | SOURCE | TEST |  |
| `coderd/database/models.go` | 7291 | 7291 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: sqlc; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/no_slim.go` | 9 | 9 | SOURCE | SOURCE |  |
| `coderd/database/oidcclaims_test.go` | 248 | 248 | SOURCE | TEST |  |
| `coderd/database/pglocks.go` | 119 | 119 | SOURCE | SOURCE |  |
| `coderd/database/provisionerjobs/provisionerjobs.go` | 32 | 32 | SOURCE | SOURCE |  |
| `coderd/database/pubsub/latency.go` | 103 | 103 | SOURCE | SOURCE |  |
| `coderd/database/pubsub/metrics.go` | 336 | 336 | SOURCE | SOURCE |  |
| `coderd/database/pubsub/metrics_internal_test.go` | 150 | 150 | SOURCE | TEST |  |
| `coderd/database/pubsub/psmock/doc.go` | 4 | 4 | SOURCE | SOURCE |  |
| `coderd/database/pubsub/psmock/psmock.go` | 99 | 99 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: MockGen; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `coderd/database/pubsub/pubsub.go` | 619 | 619 | SOURCE | SOURCE |  |
| `coderd/database/pubsub/pubsub_internal_test.go` | 255 | 255 | SOURCE | TEST |  |
| `coderd/database/pubsub/pubsub_linux_test.go` | 407 | 407 | SOURCE | TEST |  |
| `coderd/database/pubsub/pubsub_memory.go` | 94 | 94 | SOURCE | SOURCE |  |
| `coderd/database/pubsub/pubsub_memory_test.go` | 56 | 56 | SOURCE | TEST |  |
| `coderd/database/pubsub/pubsub_test.go` | 319 | 319 | SOURCE | TEST |  |
| `coderd/database/pubsub/watchdog.go` | 131 | 131 | SOURCE | SOURCE |  |
| `coderd/database/pubsub/watchdog_test.go` | 161 | 161 | SOURCE | FULL |  |
| `coderd/database/querier.go` | 1905 | 1905 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: sqlc; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/querier_test.go` | 21109 | 21109 | SOURCE | FULL |  |
| `coderd/database/queries.sql.go` | 44263 | 44263 | GENERATED | STRUCTURED | Generated artifact by filename/generator marker (STRICT_EVERY_LINE=false); Generator: sqlc; latest commit: 55573833d0 fix(coderd/database): lock the workspaces row when claiming a prebuild (#31518) |
| `coderd/database/queries/README.md` | 6 | 6 | SOURCE | DOCS |  |
| `coderd/database/queries/activitybump.sql` | 85 | 85 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/ai_gateway_keys.sql` | 29 | 29 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/ai_provider_keys.sql` | 105 | 105 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/ai_providers.sql` | 125 | 125 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/aibridge.sql` | 820 | 820 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/aicostcontrol.sql` | 694 | 694 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/aiseats.sql` | 35 | 35 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/aiseatstate.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/apikeys.sql` | 169 | 169 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/auditlogs.sql` | 283 | 283 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/boundarylogs.sql` | 113 | 113 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/boundaryusagestats.sql` | 52 | 52 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatdebug.sql` | 229 | 229 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatfiles.sql` | 49 | 49 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatmcpservers.sql` | 73 | 73 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatmodelconfigs.sql` | 179 | 179 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatmodeloverrides.sql` | 72 | 72 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatorganizationsystemprompts.sql` | 12 | 12 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatprojectinstructions.sql` | 38 | 38 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatprojectmemories.sql` | 61 | 61 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chatprojects.sql` | 104 | 104 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/chats.sql` | 3239 | 3239 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/connectionlogs.sql` | 386 | 386 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/crypto_keys.sql` | 50 | 50 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/dbcrypt.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/externalauth.sql` | 66 | 66 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/files.sql` | 57 | 57 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/gitsshkeys.sql` | 33 | 33 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/groupmembers.sql` | 214 | 214 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/groups.sql` | 194 | 194 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/insights.sql` | 1099 | 1099 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/licenses.sql` | 37 | 37 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/lock.sql` | 19 | 19 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/mcpserverconfigs.sql` | 327 | 327 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/notifications.sql` | 224 | 224 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/notificationsinbox.sql` | 67 | 67 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/oauth2.sql` | 263 | 263 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/organizationmembers.sql` | 234 | 234 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/organizations.sql` | 166 | 166 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/parameterschemas.sql` | 9 | 9 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/prebuilds.sql` | 428 | 428 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/presets.sql` | 123 | 123 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/provisionerdaemons.sql` | 202 | 202 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/provisionerjoblogs.sql` | 37 | 37 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/provisionerjobs.sql` | 366 | 366 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/provisionerkeys.sql` | 82 | 82 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/proxies.sql` | 131 | 131 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/quotas.sql` | 44 | 44 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/replicas.sql` | 40 | 40 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/roles.sql` | 89 | 89 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/siteconfig.sql` | 429 | 429 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/skills.sql` | 159 | 159 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/tailnet.sql` | 129 | 129 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/telemetryitems.sql` | 15 | 15 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/telemetrylocks.sql` | 17 | 17 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/templates.sql` | 262 | 262 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/templateversionparameters.sql` | 46 | 46 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/templateversions.sql` | 263 | 263 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/templateversionterraformvalues.sql` | 39 | 39 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/templateversionvariables.sql` | 26 | 26 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/templateversionworkspacetags.sql` | 16 | 16 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/testadmin.sql` | 20 | 20 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/usageevents.sql` | 160 | 160 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/user_ai_provider_keys.sql` | 100 | 100 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/user_links.sql` | 148 | 148 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/user_secrets.sql` | 135 | 135 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/users.sql` | 768 | 768 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspace_secrets.sql` | 114 | 114 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceagentcontext.sql` | 74 | 74 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceagentdevcontainers.sql` | 22 | 22 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceagentportshare.sql` | 80 | 80 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceagentresourcemonitors.sql` | 78 | 78 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceagents.sql` | 669 | 669 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceagentstats.sql` | 349 | 349 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceappaudit.sql` | 50 | 50 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceapps.sql` | 130 | 130 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspaceappstats.sql` | 37 | 37 | SOURCE | SCHEMA_MIGRATION |  |
| `coderd/database/queries/workspacebuildorchestrations.sql` | 133 | 133 | SOURCE | FULL |  |
| `coderd/database/queries/workspacebuildparameters.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/queries/workspacebuilds.sql` | 323 | 323 | SOURCE | FULL |  |
| `coderd/database/queries/workspacemodules.sql` | 16 | 16 | SOURCE | FULL |  |
| `coderd/database/queries/workspaceresources.sql` | 54 | 54 | SOURCE | FULL |  |
| `coderd/database/queries/workspaces.sql` | 1193 | 1193 | SOURCE | FULL |  |
| `coderd/database/queries/workspacescripts.sql` | 33 | 33 | SOURCE | FULL |  |
| `coderd/database/queries_internal_test.go` | 28 | 28 | SOURCE | FULL |  |
| `coderd/database/sdk2db/sdk2db.go` | 58 | 58 | SOURCE | FULL |  |
| `coderd/database/sdk2db/sdk2db_test.go` | 77 | 77 | SOURCE | FULL |  |
| `coderd/database/session_counts_latest_test.go` | 211 | 211 | SOURCE | FULL |  |
| `coderd/database/session_usage_test.go` | 461 | 461 | SOURCE | FULL |  |
| `coderd/database/sqlc.yaml` | 340 | 340 | SOURCE | FULL |  |
| `coderd/database/tx.go` | 49 | 49 | SOURCE | FULL |  |
| `coderd/database/tx_test.go` | 81 | 81 | SOURCE | FULL |  |
| `coderd/database/types.go` | 506 | 506 | SOURCE | FULL |  |
| `coderd/database/types_test.go` | 22 | 22 | SOURCE | FULL |  |
| `coderd/database/unique_constraint.go` | 204 | 204 | GENERATED | STRUCTURED | Generated file header (DO NOT EDIT / Code generated) (STRICT_EVERY_LINE=false); Generator: scripts/dbgen/main; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/user_skills_test.go` | 622 | 622 | SOURCE | FULL |  |
