# Module Dossier: `enterprise-audit`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `enterprise-audit`

## Purpose

The `enterprise/audit` module provides Coder Enterprise's audit-logging implementation (`NewAuditor`), policy filtering (`Filter`, `FilterDecision`, `DefaultFilter`), reflection-based field-level struct diffing and secret redaction (`diffValues`, `AuditableResources`, `AuditActionMap`), export backends (`backends.NewPostgres`, `backends.NewSlog`), and test generators (`audittest.RandomLog`) [E: enterprise/audit/audit.go:33-84 · NewAuditor; enterprise/audit/diff.go:20-90 · diffValues; enterprise/audit/table.go:20-745 · AuditableResources; enterprise/audit/backends/postgres.go:21-40 · NewPostgres; enterprise/audit/backends/slog.go:57-74 · NewSlog].

## Public interface

- Core auditor & backend contract (`audit.go`):
  - `type BackendDetails struct { Actor *Actor }`, `type Actor struct { ID uuid.UUID; Email, Username string }` [E: enterprise/audit/audit.go:15-23 · BackendDetails].
  - `type Backend interface { Decision() FilterDecision; Export(ctx context.Context, alog database.AuditLog, details BackendDetails) error }` [E: enterprise/audit/audit.go:26-31 · Backend].
  - `func NewAuditor(db database.Store, filter Filter, backends ...Backend) audit.Auditor` [E: enterprise/audit/audit.go:33-42 · NewAuditor].
- Filtering (`filter.go`):
  - `type FilterDecision uint8` (`FilterDecisionDrop`, `FilterDecisionStore`, `FilterDecisionExport`) [E: enterprise/audit/filter.go:11-23 · FilterDecision].
  - `type Filter interface { Check(ctx context.Context, alog database.AuditLog) (FilterDecision, error) }`, `var DefaultFilter Filter`, `type FilterFunc func(...)` [E: enterprise/audit/filter.go:26-42 · DefaultFilter].
- Audit policy table (`table.go`):
  - `var AuditActionMap map[string][]codersdk.AuditAction` [E: enterprise/audit/table.go:20-50 · AuditActionMap].
  - `type Action string` (`ActionIgnore`, `ActionTrack`, `ActionSecret`, `String()`) [E: enterprise/audit/table.go:52-63 · Action; enterprise/audit/table.go:747-749 · Action.String].
  - `type Table map[string]map[string]Action`, `var AuditableResources Table` [E: enterprise/audit/table.go:67-72 · AuditableResources].
- Backends (`backends/postgres.go`, `backends/slog.go`):
  - `func NewPostgres(db database.Store, internal bool) audit.Backend` [E: enterprise/audit/backends/postgres.go:21-23 · NewPostgres].
  - `type SlogExporter struct`, `func NewSlogExporter(logger slog.Logger) *SlogExporter`, `func (e *SlogExporter) ExportStruct(...) error`, `func NewSlog(logger slog.Logger) audit.Backend` [E: enterprise/audit/backends/slog.go:15-61 · NewSlog].
- Test utilities (`audittest/rand.go`):
  - `func RandomLog() database.AuditLog` [E: enterprise/audit/audittest/rand.go:15-35 · RandomLog].

## Internal structure and key flows

1. **Audit export pipeline (`auditor.Export`)**:
   - Evaluates `a.filter.Check(ctx, alog)` to obtain a `FilterDecision` bitmask [E: enterprise/audit/audit.go:53-57 · auditor.Export].
   - Queries `a.db.GetUserByID(dbauthz.AsSystemRestricted(ctx), alog.UserID)` (tolerating `sql.ErrNoRows`) to populate `BackendDetails.Actor` [E: enterprise/audit/audit.go:59-75 · auditor.Export].
   - Iterates `a.backends`, matching `decision&backend.Decision() == backend.Decision()`, and calls `backend.Export`, returning immediately on the first error [E: enterprise/audit/audit.go:66-81 · auditor.Export].
2. **Reflection diff engine (`diffValues`)**:
   - Embeds `coderd/audit.Differ` wired to `diffValues(old, newVal, AuditableResources)` [E: enterprise/audit/audit.go:38-40 · NewAuditor].
   - Looks up `table[structName(rightT)]`, recursively flattens exported fields and anonymously embedded structs via `flattenStructFields`, coerces DB wrapper types via `convertDiffType` (`uuid.UUID`, `uuid.NullUUID`, `sql.NullString`, `sql.NullInt64`, `database.NullNotificationMethod`, `database.TemplateACL`, `database.CustomRolePermissions`), dereferences pointer fields via `derefPointer`, compares values via `auditValuesEqual` (with `MCPServerConfig` empty-collection/JSON normalization), and records either `ActionTrack` (`Old`, `New`) or `ActionSecret` (zeroed values + `Secret: true`) [E: enterprise/audit/diff.go:20-271 · diffValues].
3. **Policy table validation at init (`auditMap` / `entry`)**:
   - Package-level `var AuditableResources = auditMap(auditableResourcesTypes)` flattens each of the 44 registered resource structs at process startup, calling `os.Exit(1)` if any exported JSON-tagged field is missing from the table or panicking if an extra field is declared [E: enterprise/audit/table.go:72-745 · entry].
4. **Backends (`backends`)**:
   - `postgresBackend` selects `FilterDecisionStore` when `internal == true` or `FilterDecisionExport` when `internal == false`, inserting via `db.InsertAuditLog` [E: enterprise/audit/backends/postgres.go:21-40 · NewPostgres].
   - `auditSlogBackend` selects `FilterDecisionExport` and delegates to `SlogExporter.ExportStruct`, which enumerates struct fields via `fatih/structs` (unwrapping `pqtype.Inet` to IP string and `sql.NullString` to `String`) and appends `actor` [E: enterprise/audit/backends/slog.go:23-74 · SlogExporter.ExportStruct].
5. **Codegen helper (`generate.sh`)**:
   - Runs `go run ./scripts/audittypegen ./coderd/database "$@"` from the repo root to scaffold default `ActionIgnore` entries for `AuditableResources` [E: enterprise/audit/generate.sh:1-19 · generate.sh].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/audit`, `coderd/database`, `coderd/database/dbauthz`, `coderd/idpsync`, `codersdk` [E: enterprise/audit/audit.go:10-12 · NewAuditor; enterprise/audit/table.go:10-12 · AuditableResources].
  - `coderd/database/dbtestutil`, `coderd/util/slice`, `testutil` in tests [E: enterprise/audit/audit_test.go:11 · TestAuditor; enterprise/audit/table_internal_test.go:15 · TestAuditableResources; enterprise/audit/backends/slog_test.go:25 · TestSlogExporter].
- External:
  - `github.com/google/uuid`, `github.com/fatih/structs`, `github.com/sqlc-dev/pqtype`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: enterprise/audit/audit.go:7-8 · auditor.Export; enterprise/audit/backends/slog.go:7-10 · SlogExporter].
  - `github.com/lib/pq`, `github.com/stretchr/testify/{assert,require}`, `golang.org/x/tools/go/packages`, `cdr.dev/slog/v3/sloggers/slogjson` in tests [E: enterprise/audit/diff_internal_test.go:11-13 · Test_diff; enterprise/audit/table_internal_test.go:9-11 · TestAuditableResources; enterprise/audit/backends/slog_test.go:20 · TestSlogExporter].

## Data

- Defines field-level audit policy (`ignore`, `track`, `secret`) for all 44 `coderd/audit.Auditable` struct types in `auditableResourcesTypes` [E: enterprise/audit/table.go:74-680 · auditableResourcesTypes].
- Reads `users` (`GetUserByID`) and writes `audit_logs` (`InsertAuditLog`) via `database.Store` [E: enterprise/audit/audit.go:61 · auditor.Export; enterprise/audit/backends/postgres.go:34 · postgresBackend.Export].

## Configuration

- Configured via `Filter` (defaults to `DefaultFilter`, allowing both `FilterDecisionStore | FilterDecisionExport`) and variadic `Backend` instances [E: enterprise/audit/audit.go:33-42 · NewAuditor; enterprise/audit/filter.go:32-35 · DefaultFilter].

## Side effects

- Package initialization runs `auditMap` over all 44 resource types and terminates the process with `os.Exit(1)` on missing fields or panics on extra fields [E: enterprise/audit/table.go:685-745 · entry].
- `auditor.Export` writes audit records to configured Postgres and/or structured log sinks [E: enterprise/audit/audit.go:53-84 · auditor.Export; enterprise/audit/backends/postgres.go:33-40 · postgresBackend.Export; enterprise/audit/backends/slog.go:67-74 · auditSlogBackend.Export].

## Error handling and resilience

- `auditor.Export` ignores `sql.ErrNoRows` when looking up the actor user, but aborts remaining backends on the first backend export failure [E: enterprise/audit/audit.go:61-81 · auditor.Export].
- `diffValues` treats unregistered types, non-structs, and missing field policies as fatal developer errors (`panic`) [E: enterprise/audit/diff.go:30-57 · diffValues].

## Tests

- `audit_test.go`: `TestAuditor` (9 cases exercising `FilterDecision` bitmasks, filter/backend errors, and `DefaultFilter`) [E: enterprise/audit/audit_test.go:16-112 · TestAuditor].
- `diff_internal_test.go`: `Test_diffValues`, `Test_diff` (10 resource types), and `Test_mcpServerConfigSecretsNeverSerialized` [E: enterprise/audit/diff_internal_test.go:19-662 · Test_diffValues].
- `table_internal_test.go`: `TestAuditableResources` (static `go/packages` check verifying 1:1 parity between `coderd/audit.Auditable`, `AuditableResources`, `ResourceID`, `ResourceType`, and `ResourceTarget`) [E: enterprise/audit/table_internal_test.go:22-151 · TestAuditableResources].
- `backends/postgres_test.go`: `TestPostgresBackend/OK` [E: enterprise/audit/backends/postgres_test.go:16-40 · TestPostgresBackend].
- `backends/slog_test.go`: `TestSlogExporter` (`OK` and `FormatsCorrectly`) [E: enterprise/audit/backends/slog_test.go:28-102 · TestSlogExporter].

## Features implemented here

- Enterprise `Auditor` implementation, bitwise audit log filtering, exhaustive field-level audit diffing with secret masking, Postgres and `slog` audit backends, and static AST/type-checked parity enforcement against `coderd/audit.Auditable` [E: enterprise/audit/audit.go:33-84 · NewAuditor; enterprise/audit/diff.go:20-90 · diffValues; enterprise/audit/table_internal_test.go:22-88 · TestAuditableResources].

## Markers

- `// naively return the first error. should probably make this smarter by returning multiple errors.` [E: enterprise/audit/audit.go:77-78 · auditor.Export].
- `// TODO: track an ID here when the below ticket is completed: https://github.com/coder/coder/pull/6012` [E: enterprise/audit/table.go:312-313 · auditableResourcesTypes].
- `//nolint:gocritic` on `dbauthz.AsSystemRestricted(ctx)` [E: enterprise/audit/audit.go:61 · auditor.Export].
- `//nolint:forcetypeassert` on `convertDiffType` [E: enterprise/audit/diff.go:117 · convertDiffType].
- `//nolint:revive` (2 occurrences) and `//nolint:dogsled` [E: enterprise/audit/table.go:732 · entry; enterprise/audit/table.go:752 · self; enterprise/audit/diff_internal_test.go:100 · Test_diffValues].

## Findings

1. **Init-time `os.Exit(1)` and panics in `AuditableResources`**: `entry()` executes during package init and calls `os.Exit(1)` (or panics) if any field in a `coderd/database` struct lacks a policy entry in `table.go`, crashing binaries and test runners at startup before `main()` [E: enterprise/audit/table.go:72-745 · entry].
2. **Backend fail-fast in `auditor.Export`**: Returning on the first backend error prevents subsequent configured backends (e.g., external Postgres or `slog`) from receiving the audit event [E: enterprise/audit/audit.go:66-81 · auditor.Export].
3. **Actor lookup populates zero-value `Actor{}` on `sql.ErrNoRows`**: When `GetUserByID` returns `sql.ErrNoRows`, `auditor.Export` still passes `&Actor{ID: uuid.Nil, Email: "", Username: ""}` instead of `nil` [E: enterprise/audit/audit.go:61-75 · auditor.Export].
4. **Type-coercion edge cases in `diffValues` and `convertDiffType`**: `sql.NullInt64` is converted to `*int64` (`nil` for invalid) in `convertDiffType` and immediately dereferenced by `derefPointer` into `int64(0)`, losing null vs. zero distinction (observed on `WorkspaceTable.Ttl` in tests); `sql.NullString` invalid values become literal `"null"`; and `convertDiffType` performs unchecked type assertions assuming `left` and `right` have identical types [E: enterprise/audit/diff.go:64-73 · diffValues; enterprise/audit/diff.go:118-193 · convertDiffType; enterprise/audit/diff_internal_test.go:401 · Test_diff].
5. **`AuditActionMap` omits 15 of 44 auditable types and is not verified by `TestAuditableResources`**: `AuditActionMap` defines 29 entries while `auditableResourcesTypes` defines 44 types, and `TestAuditableResources` neither validates `AuditActionMap` nor checks `coderd/audit.ResourceRequiresOrgID` [E: enterprise/audit/table.go:20-50 · AuditActionMap; enterprise/audit/table_internal_test.go:22-88 · TestAuditableResources].
6. **Untested backend wrappers and `slog` null handling**: `backends.NewSlog` (`auditSlogBackend`) and `postgresBackend.Decision()` for `internal=false` are untested in `backends/*_test.go`; `SlogExporter.fieldToSlog` extracts `sql.NullString.String` without checking `Valid` and formats `pqtype.Inet.IPNet.IP.String()` without checking `Valid` [E: enterprise/audit/backends/postgres.go:25-31 · postgresBackend.Decision; enterprise/audit/backends/slog.go:40-74 · SlogExporter.fieldToSlog].
7. **Secret-related fields marked `ActionIgnore` on `APIKey` and `OAuth2ProviderAppSecret`**: `database.APIKey.hashed_secret` and all fields of `database.OAuth2ProviderAppSecret` (including `hashed_secret`, `display_secret`, `secret_prefix`) use `ActionIgnore` rather than `ActionSecret` [E: enterprise/audit/table.go:260-274 · auditableResourcesTypes; enterprise/audit/table.go:367-375 · auditableResourcesTypes].

## Doc discrepancies

- `table.go` comment on `AuditableResources` states `All resource types must be valid audit.Auditable types`, while `table.go` line 312 carries an outdated `TODO` referencing merged PR `#6012` [E: enterprise/audit/table.go:69-71 · AuditableResources; enterprise/audit/table.go:312-313 · auditableResourcesTypes].

## Completeness

- Total files in module: `13` (`13` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `13 / 13` (`2,430 / 2,430` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `enterprise/audit/audit.go` | SOURCE | FULL | 84 | 84 | `NewAuditor`, `Backend`, `Actor`, `auditor.Export` |
| `enterprise/audit/audit_test.go` | TEST | FULL | 140 | 140 | `TestAuditor` filter/backend decision matrix |
| `enterprise/audit/audittest/rand.go` | SOURCE | FULL | 35 | 35 | `RandomLog` synthetic `database.AuditLog` builder |
| `enterprise/audit/backends/postgres.go` | SOURCE | FULL | 40 | 40 | `NewPostgres` internal/external Postgres backend |
| `enterprise/audit/backends/postgres_test.go` | TEST | FULL | 40 | 40 | `TestPostgresBackend` round-trip test |
| `enterprise/audit/backends/slog.go` | SOURCE | FULL | 74 | 74 | `SlogExporter`, `NewSlog` structured log backend |
| `enterprise/audit/backends/slog_test.go` | TEST | FULL | 102 | 102 | `TestSlogExporter` JSON formatting tests |
| `enterprise/audit/diff.go` | SOURCE | FULL | 271 | 271 | `diffValues`, `convertDiffType`, `flattenStructFields`, `derefPointer` |
| `enterprise/audit/diff_internal_test.go` | TEST | FULL | 677 | 677 | `Test_diffValues`, `Test_diff`, `MCPServerConfig` secret tests |
| `enterprise/audit/filter.go` | SOURCE | FULL | 42 | 42 | `FilterDecision`, `Filter`, `DefaultFilter`, `FilterFunc` |
| `enterprise/audit/generate.sh` | SOURCE | FULL | 19 | 19 | `audittypegen` wrapper script |
| `enterprise/audit/table.go` | SOURCE | FULL | 755 | 755 | `AuditActionMap`, `AuditableResources`, init-time `entry` check |
| `enterprise/audit/table_internal_test.go` | TEST | FULL | 151 | 151 | `TestAuditableResources` static `go/packages` parity checks |
