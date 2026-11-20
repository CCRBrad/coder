# Module Dossier: `coderd-audit`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-audit`

## Purpose

The `audit` package defines Coder's core auditing abstraction (`Auditor`, `Auditable`, `Diff`, `MockAuditor`), HTTP request-scoped audit logging (`InitRequest`, `InitRequestWithCancel`), background task audit logging (`BackgroundAudit`, `BackgroundTaskFields`), OpenTelemetry baggage propagation (`WorkspaceBuildBaggage`), and workspace build secret metadata enrichment (`WorkspaceBuildFields`) [E: coderd/audit/audit.go:14-65 · Auditor; coderd/audit/diff.go:11-89 · Auditable; coderd/audit/request.go:541-761 · InitRequest; coderd/audit/workspacebuild.go:35-62 · WorkspaceBuildFields].

## Public interface

- Core auditor & test doubles (`audit.go`):
  - `type Auditor interface { Export(ctx context.Context, alog database.AuditLog) error; diff(old, newVal any) Map }` [E: coderd/audit/audit.go:14-17 · Auditor].
  - `func NewNop() Auditor`, `func NewMock() *MockAuditor`, `func NewMockWithDiffFn(fn func(old, newVal any) Map) *MockAuditor` [E: coderd/audit/audit.go:34-59 · NewMockWithDiffFn].
  - `type AdditionalFields struct` for workspace build audit metadata (`WorkspaceName`, `BuildNumber`, `BuildReason`, `WorkspaceOwner`, `WorkspaceID`, `WorkspaceSecrets`, `WorkspaceSecretsError`) [E: coderd/audit/audit.go:19-32 · AdditionalFields].
- Diffing & type constraints (`diff.go`):
  - `type Auditable interface` union of 44 database and `idpsync` resource types [E: coderd/audit/diff.go:11-56 · Auditable].
  - `type Map map[string]OldNew`, `type OldNew struct { Old any; New any; Secret bool }` [E: coderd/audit/diff.go:60-67 · OldNew].
  - `func Empty[T Auditable]() T`, `func Diff[T Auditable](a Auditor, left, right T) Map`, `type Differ struct { DiffFn func(old, newVal any) Map }` [E: coderd/audit/diff.go:70-89 · Diff].
- Background task metadata (`fields.go`):
  - `type BackgroundSubsystem string` (`dormancy`, `chat_auto_archive`), `func BackgroundTaskFields(...)`, `func BackgroundTaskFieldsBytes(...)` [E: coderd/audit/fields.go:10-34 · BackgroundTaskFields].
- Request, background, and resource mapping (`request.go`):
  - `type RequestParams struct`, `type Request[T Auditable] struct` with `UpdateOrganizationID` [E: coderd/audit/request.go:26-59 · Request].
  - `type BackgroundAuditParams[T Auditable] struct` [E: coderd/audit/request.go:61-78 · BackgroundAuditParams].
  - `func ResourceTarget[T Auditable](tgt T) string`, `func ResourceID[T Auditable](tgt T) uuid.UUID`, `func ResourceType[T Auditable](tgt T) database.ResourceType`, `func ResourceRequiresOrgID[T Auditable]() bool` [E: coderd/audit/request.go:80-519 · ResourceTarget].
  - Fixed UUIDs & names: `ChatInstructionSystemPromptID`, `ChatInstructionPlanModeID`, `ChatInstructionSystemPromptName`, `ChatInstructionPlanModeName` [E: coderd/audit/request.go:198-208 · ChatInstructionSystemPromptID].
  - `func InitRequestWithCancel[T Auditable](w http.ResponseWriter, p *RequestParams) (*Request[T], func(commit bool))`, `func InitRequest[T Auditable](w http.ResponseWriter, p *RequestParams) (*Request[T], func())` [E: coderd/audit/request.go:541-657 · InitRequest].
  - `func BackgroundAudit[T Auditable](ctx context.Context, p *BackgroundAuditParams[T])` [E: coderd/audit/request.go:661-706 · BackgroundAudit].
  - `type WorkspaceBuildBaggage struct`, `type Baggage interface`, `WorkspaceBuildBaggageFromRequest`, `BaggageToContext`, `BaggageFromContext` [E: coderd/audit/request.go:708-761 · WorkspaceBuildBaggage].
- Workspace build secret metadata (`workspacebuild.go`):
  - `type WorkspaceBuildSecret struct`, `const WorkspaceSecretsUnavailable = "unavailable"`, `func WorkspaceBuildFields(...)` [E: coderd/audit/workspacebuild.go:17-62 · WorkspaceBuildFields].

## Internal structure and key flows

1. **HTTP request auditing (`InitRequest` / `InitRequestWithCancel`)**:
   - Asserts `w` is `*tracing.StatusWriter` (panicking otherwise) and returns a `Request[T]` plus a deferred commit closure [E: coderd/audit/request.go:561-571 · InitRequest].
   - On commit: if both `ResourceID(Old)` and `ResourceID(New)` are `uuid.Nil`, skips unless `Action` is `Login` or `Logout`; skips diffing if `sw.Status >= 400` or login/logout; resolves `userID` from `httpmw.APIKeyOptional` or `req.UserID` (skipping if neither exists); constructs `database.AuditLog` using `either(Old, New, ...)` (preferring `New`), `requireOrgID[T]`, `httpmw.RequestID`, and exports under `context.Background()` [E: coderd/audit/request.go:572-656 · InitRequest].
   - `InitRequestWithCancel` wraps the commit closure so passing `commit=false` permanently suppresses later commits [E: coderd/audit/request.go:541-556 · InitRequestWithCancel].
2. **Background auditing (`BackgroundAudit`)**:
   - Always computes `Diff`, normalizes `Time` to UTC (or `dbtime.Now()`), enforces `requireOrgID[T]`, builds `database.AuditLog`, and calls `p.Audit.Export(ctx, auditLog)` [E: coderd/audit/request.go:661-706 · BackgroundAudit].
3. **Enterprise extension hook (`Differ`)**:
   - Because `Auditor.diff` is unexported, `Differ` in package `audit` allows `enterprise/audit` to supply `DiffFn` [E: coderd/audit/diff.go:79-89 · Differ].
4. **Workspace build secret metadata (`WorkspaceBuildFields`)**:
   - Calls `db.GetWorkspaceSecretsHistory` as `dbauthz.AsWorkspaceSecretManager(ctx)` to record secret names, env names, file paths, ephemerality, and source without ever reading secret values; sets `WorkspaceSecretsError = "unavailable"` on DB failure so audit logs distinguish failed lookup from zero secrets [E: coderd/audit/workspacebuild.go:35-62 · WorkspaceBuildFields].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/database`, `dbauthz`, `dbtime` [E: coderd/audit/request.go:19-20 · InitRequest; coderd/audit/workspacebuild.go:9-10 · WorkspaceBuildFields]
  - `github.com/coder/coder/v2/coderd/httpmw` (`APIKeyOptional`, `RequestID`) [E: coderd/audit/request.go:21 · InitRequest]
  - `github.com/coder/coder/v2/coderd/idpsync` (`OrganizationSyncSettings`, `GroupSyncSettings`, `RoleSyncSettings`) [E: coderd/audit/diff.go:5 · Auditable; coderd/audit/request.go:22 · ResourceTarget]
  - `github.com/coder/coder/v2/coderd/tracing` (`StatusWriter`) [E: coderd/audit/request.go:23 · InitRequest]
  - `github.com/coder/coder/v2/testutil` in tests [E: coderd/audit/workspacebuild_test.go:14 · TestWorkspaceBuildFields]
- External:
  - `github.com/google/uuid`, `go.opentelemetry.io/otel/baggage`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: coderd/audit/request.go:14-18 · BaggageToContext]
  - `go.uber.org/mock/gomock`, `github.com/stretchr/testify/require`, `go.opentelemetry.io/otel/propagation` in tests [E: coderd/audit/request_test.go:8-9 · TestBaggage; coderd/audit/workspacebuild_test.go:7-8 · TestWorkspaceBuildFields]

## Data

Constructs `database.AuditLog` rows with `Diff` (`json.RawMessage`), `AdditionalFields` (`json.RawMessage`), `ResourceType`, `ResourceID`, `ResourceTarget`, `OrganizationID`, `UserID`, `Ip`, `UserAgent`, `StatusCode`, and `RequestID` [E: coderd/audit/request.go:630-647 · InitRequest]. Uses sentinel UUID `51A51C00-0000-0000-0000-000000000000` (`noID`) for singleton sync settings and fixed `C1A715C0-...` UUIDs for chat instruction settings [E: coderd/audit/request.go:192-201 · noID]. Redacts `Chat.Title` to the first 8 characters of `Chat.ID` [E: coderd/audit/request.go:148-155 · ResourceTarget].

## Configuration

Behavior is driven by `RequestParams`, `BackgroundAuditParams`, and `ResourceRequiresOrgID` per-type rules; `requireOrgID` checks `flag.Lookup("test.v") != nil` to panic in unit tests vs. logging an error in production [E: coderd/audit/request.go:410-536 · requireOrgID].

## Side effects

- Exports audit logs via `Auditor.Export` [E: coderd/audit/request.go:648 · InitRequest; coderd/audit/request.go:699 · BackgroundAudit].
- Queries `db.GetWorkspaceSecretsHistory` in `WorkspaceBuildFields` [E: coderd/audit/workspacebuild.go:44-47 · WorkspaceBuildFields].

## Error handling and resilience

- Export and JSON-marshal failures inside `InitRequest` and `BackgroundAudit` are logged as errors/warnings without failing the underlying HTTP response [E: coderd/audit/request.go:593-655 · InitRequest; coderd/audit/request.go:666-705 · BackgroundAudit].
- `WorkspaceBuildFields` returns partial `AdditionalFields` with `WorkspaceSecretsError = "unavailable"` if secret history lookup fails, avoiding raw DB errors in audit payloads [E: coderd/audit/workspacebuild.go:25-51 · WorkspaceBuildFields].

## Tests

- `request_test.go`: `TestBaggage`, `TestResourceTarget_ChatTitleNotLeaked`, `TestResourceTarget_MCPServerConfigSlugFallback` [E: coderd/audit/request_test.go:15-64 · TestBaggage].
- `workspacebuild_test.go`: `TestWorkspaceBuildFields` (`NoSecrets`, `Unavailable`) using `dbmock` [E: coderd/audit/workspacebuild_test.go:19-49 · TestWorkspaceBuildFields].

## Features implemented here

- Core audit log envelope, RBAC/org-ID enforcement, request/background audit capture, chat title PII/secret redaction, OpenTelemetry IP baggage forwarding, and workspace build secret metadata auditing [E: coderd/audit/request.go:148-761 · InitRequest; coderd/audit/workspacebuild.go:35-62 · WorkspaceBuildFields].

## Markers

- `// todo: this should automatically marshal an interface{} instead of accepting a raw message.` on `BackgroundAuditParams.AdditionalFields` [E: coderd/audit/request.go:73-74 · BackgroundAuditParams].
- `// NOTE(mafredri): dbtime.Time does not currently enforce UTC.` [E: coderd/audit/request.go:675 · BackgroundAudit].
- `// #nosec G115` on `int32(sw.Status)` and `int32(p.Status)` [E: coderd/audit/request.go:642-643 · InitRequest; coderd/audit/request.go:694-695 · BackgroundAudit].
- `//nolint:unused` on `Differ.diff` and `//nolint:gocritic` on `dbauthz.AsWorkspaceSecretManager(ctx)` [E: coderd/audit/diff.go:86-87 · Differ.diff; coderd/audit/workspacebuild.go:43-44 · WorkspaceBuildFields].

## Findings

1. **Majority of `coderd/audit` is untested directly in package tests**: `InitRequest`, `InitRequestWithCancel`, `BackgroundAudit`, `requireOrgID`, `BackgroundTaskFields`, `MockAuditor`, `Diff`, `ResourceID`, `ResourceType`, and `ResourceRequiresOrgID` have no unit tests in `coderd/audit/*_test.go` [E: coderd/audit/request_test.go:15-64 · TestBaggage; coderd/audit/workspacebuild_test.go:19-49 · TestWorkspaceBuildFields].
2. **`BaggageToContext` overwrites existing OpenTelemetry baggage**: Calling `baggage.New(m)` and `baggage.ContextWithBaggage(ctx, b)` replaces any pre-existing baggage members on `ctx` instead of preserving `baggage.FromContext(ctx)` members [E: coderd/audit/request.go:729-746 · BaggageToContext].
3. **`InitRequest` uses `req.params.Action` instead of resolved `action` for diff suppression and login/logout checks**: Lines 580 and 589 check `req.params.Action`, ignoring `req.Action` overrides set by the handler (e.g. overriding to `register`), while line 626 uses `req.Action` for the final `AuditLog.Action` and line 637 passes `req.params.Action` to `either` [E: coderd/audit/request.go:580-640 · InitRequest].
4. **`ResourceID` maps some non-user resources to `UserID` and `APIKey` uses magic `"nil"` string**: `GitSSHKey`, `APIKey`, `AuditOAuthConvertState`, `AuditableOrganizationMember`, `AISeatState`, and `AuditableUserAIBudgetOverride` return `UserID` from `ResourceID`, and `ResourceTarget` checks `typed.TokenName != "nil"` [E: coderd/audit/request.go:97-103 · ResourceTarget; coderd/audit/request.go:222-276 · ResourceID].
5. **`MockAuditor.Contains` ignores `WorkspaceSecrets` differences if `AdditionalFields` byte comparison fails on key order and skips `ResourceIcon`?**: Actually `Contains` checks 15 fields with `slices.Compare` on raw JSON bytes (`Diff`, `AdditionalFields`), making it sensitive to JSON field formatting [E: coderd/audit/audit.go:102-169 · MockAuditor.Contains].
6. **Hard panic on non-`StatusWriter` in `InitRequest`**: Passing an unwrapped `http.ResponseWriter` (e.g. `httptest.NewRecorder()` directly) panics unconditionally [E: coderd/audit/request.go:561-565 · InitRequest].
7. **`WorkspaceBuildFields` omits `WorkspaceOwner`**: `AdditionalFields` defines `WorkspaceOwner string`, but `WorkspaceBuildFields` never populates it [E: coderd/audit/audit.go:23 · AdditionalFields; coderd/audit/workspacebuild.go:35-41 · WorkspaceBuildFields].

## Doc discrepancies

- `diff.go` comment states `If you want to audit a new type, first define it in AuditableResources, then add it to this interface.` (`AuditableResources` is defined outside this module in `enterprise/audit`) [E: coderd/audit/diff.go:8-10 · Auditable].

## Completeness

- Total files in module: `7` (`7` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `7 / 7` (`1,244 / 1,244` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/audit/audit.go` | SOURCE | FULL | 170 | 170 | `Auditor`, `AdditionalFields`, `NewNop`, `MockAuditor` |
| `coderd/audit/diff.go` | SOURCE | FULL | 89 | 89 | `Auditable` union, `Map`, `OldNew`, `Diff`, `Differ` |
| `coderd/audit/fields.go` | SOURCE | FULL | 34 | 34 | `BackgroundSubsystem`, `BackgroundTaskFields` |
| `coderd/audit/request.go` | SOURCE | FULL | 776 | 776 | `InitRequest`, `BackgroundAudit`, resource mappers, baggage |
| `coderd/audit/request_test.go` | TEST | FULL | 64 | 64 | Baggage, `Chat` redaction, `MCPServerConfig` fallback |
| `coderd/audit/workspacebuild.go` | SOURCE | FULL | 62 | 62 | `WorkspaceBuildFields`, `WorkspaceBuildSecret` |
| `coderd/audit/workspacebuild_test.go` | TEST | FULL | 49 | 49 | `TestWorkspaceBuildFields` |
