# Module Dossier: `coderd-idpsync`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-idpsync`

## Purpose

The `idpsync` package implements OIDC/external-IDP claim parsing and synchronization for Coder organizations, groups, and RBAC roles (`Organization`, `Group`, `Role`), plus login group allow-list gating and user-facing `HTTPError` rendering [E: coderd/idpsync/idpsync.go:25-70 · IDPSync; coderd/idpsync/group.go:73-270 · SyncGroups; coderd/idpsync/organization.go:76-199 · SyncOrganizations; coderd/idpsync/role.go:74-232 · SyncRoles]. In AGPL builds (`AGPLIDPSync`), entitlement predicates (`OrganizationSyncEntitled`, `GroupSyncEntitled`, `RoleSyncEntitled`) return `false`, while the core claim parsing, settings resolution via `runtimeconfig`, and DB sync machinery reside here for reuse by enterprise implementations [E: coderd/idpsync/idpsync.go:21-24 · IDPSync; coderd/idpsync/group.go:27-30 · AGPLIDPSync.GroupSyncEntitled].

## Public interface

- `IDPSync` interface and `AGPLIDPSync` implementation (`NewAGPLSync`, `FromDeploymentValues`, `DeploymentSyncSettings`, `DefaultOrgLegacySettings`, `SyncSettings`) [E: coderd/idpsync/idpsync.go:25-173 · NewAGPLSync].
- Claim & error helpers (`idpsync.go`):
  - `ParseStringSliceClaim(claim interface{}) ([]string, error)` [E: coderd/idpsync/idpsync.go:179-222 · ParseStringSliceClaim].
  - `HTTPError` (`Write`, `Error`), `IsHTTPError(err error) *HTTPError` [E: coderd/idpsync/idpsync.go:226-279 · HTTPError].
- Group sync (`group.go`):
  - `GroupParams`, `GroupSyncSettings` (`Set`, `String`, `MarshalJSON`, `ParseClaims`, `HandleMissingGroups`), `ExpectedGroup` (`Equal`), `ConvertAllowList` [E: coderd/idpsync/group.go:21-484 · GroupSyncSettings; coderd/idpsync/group.go:568-574 · ConvertAllowList].
  - `AGPLIDPSync` methods: `GroupSyncEntitled`, `UpdateGroupSyncSettings`, `GroupSyncSettings`, `ParseGroupClaims`, `SyncGroups`, `ApplyGroupDifference` [E: coderd/idpsync/group.go:27-329 · AGPLIDPSync.SyncGroups].
- Organization sync (`organization.go`):
  - `OrganizationParams`, `OrganizationSyncSettings` (`Set`, `String`, `MarshalJSON`, `ParseClaims`) [E: coderd/idpsync/organization.go:20-285 · OrganizationSyncSettings].
  - `AGPLIDPSync` methods: `OrganizationSyncEntitled`, `OrganizationSyncEnabled`, `UpdateOrganizationSyncSettings`, `OrganizationSyncSettings`, `ParseOrganizationClaims`, `SyncOrganizations` [E: coderd/idpsync/organization.go:27-199 · AGPLIDPSync.SyncOrganizations].
- Role sync (`role.go`):
  - `RoleParams`, `RoleSyncSettings` (`Set`, `String`, `MarshalJSON`) [E: coderd/idpsync/role.go:22-318 · RoleSyncSettings].
  - `AGPLIDPSync` methods: `RoleSyncEntitled`, `OrganizationRoleSyncEnabled`, `SiteRoleSyncEnabled`, `UpdateRoleSyncSettings`, `RoleSyncSettings`, `ParseRoleClaims`, `SyncRoles`, `RolesFromClaim` [E: coderd/idpsync/role.go:32-294 · AGPLIDPSync.SyncRoles].

## Internal structure and key flows

1. **Claim parsing & allow-list enforcement (`idpsync.go`, `group.go`)**:
   - `ParseStringSliceClaim` normalizes `nil`, `[]string` (defensively copied), `[]interface{}` of strings, empty `""`, and single non-CSV strings into `[]string`, rejecting CSV strings and non-string elements [E: coderd/idpsync/idpsync.go:179-222 · ParseStringSliceClaim].
   - `ParseGroupClaims` enforces `GroupAllowList` against `mergedClaims[s.GroupField]` even in AGPL, returning `HTTPError` (403 or 400 with `RenderStaticPage: true`) on missing/disallowed/malformed claims [E: coderd/idpsync/group.go:73-117 · AGPLIDPSync.ParseGroupClaims].
2. **Organization sync (`organization.go`)**:
   - `OrganizationSyncSettings` resolves from `runtimeconfig` (`organization-sync-settings`) with fallback to static `DeploymentSyncSettings` [E: coderd/idpsync/organization.go:46-64 · AGPLIDPSync.OrganizationSyncSettings].
   - When `params.SyncEntitled` is true and `orgSettings.Field != ""`, `SyncOrganizations` parses mapped org UUIDs (plus default org if `AssignDefault`), fetches existing org memberships including deleted orgs, filters `expectedOrgIDs` to non-deleted orgs, computes symmetric difference, inserts/deletes `OrganizationMember` rows as `dbauthz.AsSystemRestricted(ctx)`, and tolerates duplicate member unique violations without blocking login [E: coderd/idpsync/organization.go:76-199 · AGPLIDPSync.SyncOrganizations].
3. **Group sync (`group.go`)**:
   - `GroupSyncSettings` resolves per-org from `runtimeconfig` (`group-sync-settings`) with fallback to `s.Legacy` settings only for the default organization [E: coderd/idpsync/group.go:42-71 · AGPLIDPSync.GroupSyncSettings].
   - Inside `db.InTx`, `SyncGroups` fetches the user's current groups (`tx.GetGroups` with `HasMemberID`) to discover user orgs, parses per-org claims (`LegacyNameMapping` before `RegexFilter`, then `Mapping` to UUIDs or unmapped name), runs `partitionOutInvalidSettings` to drop and warn on `outside` (other-org) and `missing` (deleted/unknown) group IDs, injects the implied Everyone group (`GroupID = &orgID`), optionally creates missing named groups (`AutoCreateMissing`, `GroupSourceOidc`), and applies deduplicated `RemoveUserFromGroups` / `InsertUserGroupsByID` [E: coderd/idpsync/group.go:119-329 · AGPLIDPSync.SyncGroups; coderd/idpsync/group.go:497-566 · partitionOutInvalidSettings].
4. **Role sync (`role.go`)**:
   - Inside `db.InTx`, `SyncRoles` optionally updates site-wide `user.RBACRoles` via `syncSiteWideRoles` (validating built-in roles with `rbac.RoleByName` and updating only on sorted diff), then iterates `tx.OrganizationMembers` to resolve per-org `RoleSyncSettings` (`role-sync-settings`), expands org + custom roles via `rolestore.Expand`, strips implicit roles (`organization-member` plus `org.DefaultOrgMemberRoles`) from both existing and expected sets, and calls `UpdateMemberRoles` only when sorted unique sets differ [E: coderd/idpsync/role.go:74-275 · AGPLIDPSync.SyncRoles].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/database`, `dbauthz`, `dbtime` [E: coderd/idpsync/organization.go:13-15 · SyncOrganizations]
  - `github.com/coder/coder/v2/coderd/runtimeconfig` (`Manager`, `RuntimeEntry`, `ErrEntryNotFound`, `JSONString`) [E: coderd/idpsync/idpsync.go:16 · NewAGPLSync; coderd/idpsync/group.go:46 · GroupSyncSettings]
  - `github.com/coder/coder/v2/coderd/rbac`, `coderd/rbac/rolestore` [E: coderd/idpsync/role.go:15-16 · SyncRoles]
  - `github.com/coder/coder/v2/coderd/httpapi`, `github.com/coder/coder/v2/site` (`RenderStaticErrorPage`) [E: coderd/idpsync/idpsync.go:15-18 · HTTPError.Write]
  - `github.com/coder/coder/v2/coderd/util/slice`, `github.com/coder/coder/v2/codersdk` [E: coderd/idpsync/idpsync.go:17 · FromDeploymentValues; coderd/idpsync/group.go:17 · SyncGroups]
  - `coderd/coderdtest`, `coderd/database/dbgen`, `dbfake`, `dbmock`, `dbtestutil`, `testutil` in tests [E: coderd/idpsync/group_test.go:17-25 · TestGroupSyncTable; coderd/idpsync/role_test.go:15-22 · TestNoopNoDiff]
- External:
  - `github.com/golang-jwt/jwt/v4` (`MapClaims`), `github.com/google/uuid`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: coderd/idpsync/idpsync.go:9-13 · IDPSync]
  - `github.com/stretchr/testify/require`, `go.uber.org/mock/gomock` in tests [E: coderd/idpsync/role_test.go:11-12 · TestNoopNoDiff]

## Data

- Stores `GroupSyncSettings`, `RoleSyncSettings`, and `OrganizationSyncSettings` as JSON runtime config entries (`group-sync-settings`, `role-sync-settings`, `organization-sync-settings`) via `runtimeconfig.Manager` [E: coderd/idpsync/idpsync.go:168-170 · NewAGPLSync].
- Mutates DB tables `organization_members`, `group_members`, `groups` (`GroupSourceOidc`), and `users.rbac_roles` under `dbauthz.AsSystemRestricted(ctx)` [E: coderd/idpsync/organization.go:83-188 · SyncOrganizations; coderd/idpsync/group.go:126-326 · SyncGroups; coderd/idpsync/role.go:81-273 · SyncRoles].

## Configuration

- `FromDeploymentValues` maps `codersdk.DeploymentValues.OIDC` flags (`OrganizationField`, `OrganizationMapping`, `OrganizationAssignDefault`, `UserRoleField`, `UserRoleMapping`, `UserRolesDefault`, `GroupField`, `GroupAllowList`, `GroupMapping`, `GroupRegexFilter`, `GroupAutoCreate`) into `DeploymentSyncSettings` [E: coderd/idpsync/idpsync.go:127-152 · FromDeploymentValues].
- Per-deployment `OrganizationSyncSettings` and per-org `GroupSyncSettings` / `RoleSyncSettings` override deployment defaults when present in `runtimeconfig` [E: coderd/idpsync/group.go:42-71 · AGPLIDPSync.GroupSyncSettings; coderd/idpsync/organization.go:46-64 · AGPLIDPSync.OrganizationSyncSettings].

## Side effects

- Reads and writes `runtimeconfig` entries; inserts/deletes `organization_members`, `groups`, `group_members`, and updates `users.rbac_roles` / `organization_members.roles` in PostgreSQL [E: coderd/idpsync/group.go:32-40 · UpdateGroupSyncSettings; coderd/idpsync/role.go:215-270 · SyncRoles].
- Logs warnings for invalid group mappings (`outside`/`missing`) and errors for claim parse failures; `HTTPError.Write` writes HTML error pages or JSON API error responses [E: coderd/idpsync/group.go:276-288 · logInvalidGroupSetting; coderd/idpsync/idpsync.go:250-271 · HTTPError.Write].

## Error handling and resilience

- `SyncOrganizations` swallows `UniqueOrganizationMembersPkey` violations and logs an error rather than failing login, treating duplicate membership as non-fatal [E: coderd/idpsync/organization.go:158-175 · SyncOrganizations].
- `SyncRoles` logs malformed role claims without returning an error so misconfigured org settings do not lock users out of login [E: coderd/idpsync/role.go:122-146 · SyncRoles].
- `SyncGroups` logs malformed group claims at `Debug` and skips syncing that org without failing login, while DB errors inside `InTx` abort the transaction [E: coderd/idpsync/group.go:180-192 · SyncGroups].

## Tests

- `idpsync_test.go`: tests JSON marshaling of empty settings structs, `ParseStringSliceClaim`, and `IsHTTPError` [E: coderd/idpsync/idpsync_test.go:14-201 · TestMarshalJSONEmpty].
- `organizations_test.go`: tests legacy `AssignDefault` JSON key parsing, `ParseOrganizationClaims` AGPL behavior, and `SyncOrganizations` handling of deleted/zero orgs [E: coderd/idpsync/organizations_test.go:23-219 · TestSyncOrganizations].
- `group_test.go` and `group_internal_test.go`: test `ParseGroupClaims` allow-list, multi-org `SyncGroups` (mappings, regex, auto-create, legacy default org), `partitionOutInvalidSettings` (`inside`/`outside`/`missing` + warning logs), `ApplyGroupDifference`, and `ExpectedGroup.Equal` [E: coderd/idpsync/group_test.go:28-935 · TestGroupSyncTable; coderd/idpsync/group_internal_test.go:16-184 · TestPartitionOutInvalidSettings].
- `role_test.go`: tests multi-org + site-wide `SyncRoles` (custom roles, implicit role filtering, invalid claims) and `TestNoopNoDiff` verifying zero `Update*Roles` DB calls when roles are unchanged [E: coderd/idpsync/role_test.go:26-403 · TestRoleSyncTable].

## Features implemented here

- OIDC/IDP claim parsing, group allow-listing, organization membership sync, group membership sync with cross-org/missing-ID protection, and site/org/custom RBAC role sync [E: coderd/idpsync/group.go:73-270 · SyncGroups; coderd/idpsync/organization.go:76-199 · SyncOrganizations; coderd/idpsync/role.go:74-275 · SyncRoles].

## Markers

- `// TODO` in `idpsync.go:140`: separate group field for allow list from default org [E: coderd/idpsync/idpsync.go:140-142 · FromDeploymentValues].
- `// TODO`s in `group.go:151,188,243,438`: silent org-admin errors and batching DB calls [E: coderd/idpsync/group.go:151-190 · SyncGroups; coderd/idpsync/group.go:438 · HandleMissingGroups].
- `// TODO`s in `role.go:131,174,214,243`: resetting stale roles on failure, batching SQL updates, unit test for no-diff, custom site-wide role DB lookup [E: coderd/idpsync/role.go:131-244 · SyncRoles].
- `// nolint:gocritic` on `dbauthz.AsSystemRestricted(ctx)` in `group.go:125`, `organization.go:82`, `role.go:80` [E: coderd/idpsync/group.go:125-126 · SyncGroups].

## Findings

1. **`SyncOrganizations` short-circuits on `orgSettings.Field == ""` even when `AssignDefault == true`**: If an admin sets `AssignDefault: true` with an empty `Field`, `SyncOrganizations` returns `nil` on line 90 before calling `ParseClaims`, never adding the user to the default organization [E: coderd/idpsync/organization.go:90-97 · SyncOrganizations; coderd/idpsync/organization.go:252-262 · OrganizationSyncSettings.ParseClaims].
2. **`SyncGroups` logs deployment `s.GroupField` instead of org `settings.Field` on parse error**: Line 183 logs `slog.F("organization_field", s.GroupField)` rather than the organization's `settings.Field` that actually failed `settings.ParseClaims` [E: coderd/idpsync/group.go:180-186 · SyncGroups].
3. **`SyncGroups` infers org membership solely from `GetGroups(HasMemberID)`**: Unlike `SyncRoles` (which queries `OrganizationMembers`), `SyncGroups` relies on the user being in each org's Everyone group; if an org lacks an Everyone group or membership row, that org is skipped [E: coderd/idpsync/group.go:129-142 · SyncGroups; coderd/idpsync/role.go:91-96 · SyncRoles].
4. **`*SyncSettings.MarshalJSON` and `String()` mutate `Mapping` on nil and require pointer receivers**: Calling `json.Marshal` on a value (not pointer) skips pointer-receiver `MarshalJSON` and emits `null`, while calling `MarshalJSON()` or `String()` on a shared pointer with `Mapping == nil` mutates `s.Mapping` in place [E: coderd/idpsync/group.go:337-353 · GroupSyncSettings; coderd/idpsync/organization.go:229-245 · OrganizationSyncSettings; coderd/idpsync/role.go:302-318 · RoleSyncSettings].
5. **`SyncRoles` ignores any error from `RoleSyncSettings` and silently drops unknown org roles**: Line 109-113 skips the org on any `RoleSyncSettings` error (even though `ErrEntryNotFound` already returns `nil` error at line 62), and lines 176-181 drop unexpanded org roles without logging (unlike `syncSiteWideRoles`) [E: coderd/idpsync/role.go:55-65 · RoleSyncSettings; coderd/idpsync/role.go:109-181 · SyncRoles].
6. **`TestIsHTTPError` checks `require.Nil(t, error(nil))` instead of `idpsync.IsHTTPError(nil)`**: The nil-error branch of `IsHTTPError` is not actually asserted by line 200 [E: coderd/idpsync/idpsync_test.go:193-201 · TestIsHTTPError].
7. **Untested `AGPLIDPSync` methods and `HTTPError`**: `FromDeploymentValues`, `HTTPError.Write`/`Error`, `Update*SyncSettings`, `OrganizationSyncEnabled`, `RoleSyncEntitled`, `OrganizationRoleSyncEnabled`, `SiteRoleSyncEnabled`, `ParseRoleClaims`, and `SyncOrganizations` error/unique-violation paths have no direct tests in `coderd/idpsync/*_test.go` [E: coderd/idpsync/idpsync.go:127-152 · FromDeploymentValues; coderd/idpsync/idpsync.go:250-279 · HTTPError].
8. **`SyncOrganizations` runs without `tx.InTx`**: Unlike `SyncGroups` and `SyncRoles`, `SyncOrganizations` executes queries directly on `tx` without wrapping in `InTx`, assuming the caller already opened a transaction [E: coderd/idpsync/organization.go:76-198 · SyncOrganizations].

## Doc discrepancies

- `coderd/idpsync/role.go:33` comment in `RoleSyncEntitled` states `// AGPL does not support syncing groups.` instead of roles [E: coderd/idpsync/role.go:32-35 · AGPLIDPSync.RoleSyncEntitled].
- `coderd/idpsync/group.go:370` comment states `// Only the name or the name needs to be checked` instead of ID or name [E: coderd/idpsync/group.go:370 · ExpectedGroup.Equal].
- `coderd/idpsync/organization.go:271` error string contains typo `"failed to parese organizations OIDC claims: %w"` [E: coderd/idpsync/organization.go:271 · OrganizationSyncSettings.ParseClaims].

## Completeness

- Total files in module: `9` (`9` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `9 / 9` (`3,617 / 3,617` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/idpsync/group.go` | SOURCE | FULL | 574 | 574 | Group sync settings, claim parsing, `SyncGroups`, `partitionOutInvalidSettings` |
| `coderd/idpsync/group_internal_test.go` | TEST | FULL | 192 | 192 | `TestPartitionOutInvalidSettings` |
| `coderd/idpsync/group_test.go` | TEST | FULL | 1139 | 1139 | `TestParseGroupClaims`, `TestGroupSyncTable`, `TestSyncGroupsOutsideOrganization`, `TestApplyGroupDifference`, `TestExpectedGroupEqual` |
| `coderd/idpsync/idpsync.go` | SOURCE | FULL | 279 | 279 | `IDPSync` interface, `AGPLIDPSync`, `FromDeploymentValues`, `ParseStringSliceClaim`, `HTTPError` |
| `coderd/idpsync/idpsync_test.go` | TEST | FULL | 201 | 201 | `TestMarshalJSONEmpty`, `TestParseStringSliceClaim`, `TestIsHTTPError` |
| `coderd/idpsync/organization.go` | SOURCE | FULL | 285 | 285 | Organization sync settings, claim parsing, `SyncOrganizations` |
| `coderd/idpsync/organizations_test.go` | TEST | FULL | 219 | 219 | `TestFromLegacySettings`, `TestParseOrganizationClaims`, `TestSyncOrganizations` |
| `coderd/idpsync/role.go` | SOURCE | FULL | 318 | 318 | Role sync settings, `SyncRoles`, `syncSiteWideRoles`, `RolesFromClaim` |
| `coderd/idpsync/role_test.go` | TEST | FULL | 410 | 410 | `TestRoleSyncTable`, `TestNoopNoDiff` |
