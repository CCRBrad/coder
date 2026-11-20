# Module: apiversion (apiversion/)
Pack version: 1 | Generated: 2026-11-20T12:27:30-05:00 | Status: Draft
Source 9839406ff7c97859434761d2a356d7b07183502d | Files 3 | Lines 204 | Lines read 204

## Purpose

Implements `major.minor` API capability versioning and backward-compatibility validation for non-semver protocol contracts (such as agent, provisioner, and tailnet dRPC/proto APIs) [E: apiversion/doc.go:L1-L26 · apiversion] [E: apiversion/apiversion.go:L11-L71 · APIVersion].

## Public interface

- `New(maj, minor int) *APIVersion`: Constructs an `APIVersion` anchored at `(supportedMajor, supportedMinor)` with an empty `additionalMajors` slice [E: apiversion/apiversion.go:L13-L20 · New].
- `type APIVersion struct`: Stores `supportedMajor`, `supportedMinor`, and `additionalMajors` (all unexported) [E: apiversion/apiversion.go:L22-L26 · APIVersion].
- `(*APIVersion).WithBackwardCompat(majs ...int) *APIVersion`: Appends additional supported major versions and returns the receiver for chaining [E: apiversion/apiversion.go:L28-L31 · WithBackwardCompat].
- `(*APIVersion).String() string`: Formats `supportedMajor.supportedMinor` [E: apiversion/apiversion.go:L33-L35 · String].
- `(*APIVersion).Validate(version string) error`: Parses `version` and accepts it if `major == supportedMajor && minor <= supportedMinor`, or if `major` is in `additionalMajors` (provided `major <= supportedMajor`) [E: apiversion/apiversion.go:L49-L71 · Validate].
- `Parse(version string) (major int, minor int, err error)`: Splits `version` on `"."` into two integers via `strconv.Atoi` [E: apiversion/apiversion.go:L75-L89 · Parse].

## Internal structure and key flows

1. `Validate(version)` invokes `Parse(version)` to extract `(major, minor)` [E: apiversion/apiversion.go:L50-L53 · Validate].
2. Rejects `major > v.supportedMajor` with `"server is at version %d.%d, behind requested major version %s"` [E: apiversion/apiversion.go:L54-L57 · Validate].
3. When `major == v.supportedMajor`, rejects `minor > v.supportedMinor` with `"server is at version %d.%d, behind requested minor version %s"` and otherwise returns `nil` [E: apiversion/apiversion.go:L58-L64 · Validate].
4. For `major < v.supportedMajor`, scans `v.additionalMajors`; if matched, accepts any `minor`; otherwise returns `"version %s is no longer supported"` [E: apiversion/apiversion.go:L65-L70 · Validate].

## Dependencies

- Go standard library: `fmt`, `strconv`, `strings` [E: apiversion/apiversion.go:L3-L7 · Parse].
- External: `golang.org/x/xerrors` [E: apiversion/apiversion.go:L8 · Validate].
- Test-only: `github.com/stretchr/testify/require` [E: apiversion/apiversion_test.go:L6 · TestAPIVersionValidate].

## Data

In-memory `APIVersion` struct (`supportedMajor int`, `supportedMinor int`, `additionalMajors []int`) [E: apiversion/apiversion.go:L22-L26 · APIVersion].

## Configuration

Configured programmatically by callers via `apiversion.New(maj, minor).WithBackwardCompat(majs...)` [E: apiversion/apiversion.go:L13-L31 · New].

## Side effects

None (`WithBackwardCompat` mutates only the `APIVersion` receiver slice) [E: apiversion/apiversion.go:L28-L31 · WithBackwardCompat].

## Error handling and resilience

Returns descriptive errors via `xerrors.Errorf` for malformed strings, non-integer major/minor components, unsupported old majors, and ahead-of-server minor or major versions [E: apiversion/apiversion.go:L54-L87 · Validate].

## Tests

- `apiversion/apiversion_test.go` (`89` lines) runs `TestAPIVersionValidate` with 11 subtests (`OK`, `MinorOK`, `MajorOK`, `TooNewMinor`, `TooNewMajor`, 5 `Malformed*` cases, `TooOld`) using `t.Parallel()` [E: apiversion/apiversion_test.go:L11-L89 · TestAPIVersionValidate].
- No dedicated tests for `(*APIVersion).String()` or negative integer inputs to `Parse`/`Validate` [E: apiversion/apiversion_test.go:L17-L74 · TestAPIVersionValidate].

## Features implemented here

- Non-semver `major.minor` API version parsing and backward-compatible validation [E: apiversion/doc.go:L1-L26 · apiversion] [E: apiversion/apiversion.go:L49-L89 · Validate].

## Markers

None (`TODO`, `FIXME`, `HACK`, `XXX` count: `0`) [E: apiversion/apiversion.go:L1-L89 · APIVersion].

## Findings

1. **Negative numbers accepted by `Parse` and `Validate`**: `Parse` uses `strconv.Atoi` without checking `major < 0 || minor < 0`; a string like `"2.-1"` passes `Validate` against `New(2, 1)` because `-1 <= 1`, and a negative major in `additionalMajors` would match [E: apiversion/apiversion.go:L58-L88 · Parse].
2. **No guard against `WithBackwardCompat` containing `major > supportedMajor`**: `Validate` checks `major > v.supportedMajor` before consulting `additionalMajors`, so passing a future major to `WithBackwardCompat` has no effect (silent) [E: apiversion/apiversion.go:L28-L70 · Validate].

## Doc discrepancies

- `apiversion/doc.go:L6-L7` states `"where major and minor are both positive integers"`, whereas `0` is valid and actively supported for minor (and potentially major) versions (`2.0`, `0.8` in `apiversion.go:L45-L47` and `apiversion_test.go:L28,L71`) [E: apiversion/doc.go:L6-L7 · apiversion] [E: apiversion/apiversion.go:L44-L48 · Validate] [E: apiversion/apiversion_test.go:L27-L29 · TestAPIVersionValidate].
- `apiversion/apiversion.go:L11-L12` doc comment on `New` says `"with the given major.minor and additional supported major versions"`, but `New` takes only `(maj, minor int)` and initializes `additionalMajors` empty; additional majors are added separately via `WithBackwardCompat` [E: apiversion/apiversion.go:L11-L31 · New].
- `apiversion/apiversion.go:L39` doc comment refers to `v.supportedMajors`, whereas the struct fields are `supportedMajor` and `additionalMajors` [E: apiversion/apiversion.go:L22-L40 · APIVersion].

## Completeness

All 3 files (`3` FULL, `204` lines) were read completely (`204/204` lines read, 100%) [E: apiversion/apiversion.go:L1-L89 · APIVersion] [E: apiversion/apiversion_test.go:L1-L89 · TestAPIVersionValidate] [E: apiversion/doc.go:L1-L26 · apiversion].

## File by file

| file | lines | lines_read | purpose (one line) | key symbols | notes |
|---|---:|---:|---|---|---|
| `apiversion/apiversion.go` | 89 | 89 | Implements `APIVersion` struct, `Parse`, and `Validate` backward-compatibility logic | `New`, `APIVersion`, `WithBackwardCompat`, `String`, `Validate`, `Parse` | FULL |
| `apiversion/apiversion_test.go` | 89 | 89 | Table-driven unit tests for `APIVersion.Validate` across valid, new, old, and malformed inputs | `TestAPIVersionValidate` | FULL |
| `apiversion/doc.go` | 26 | 26 | Package documentation defining non-semver `major.minor` API versioning rules | `apiversion` | FULL |
