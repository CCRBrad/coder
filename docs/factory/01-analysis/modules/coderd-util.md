# Module Dossier: `coderd-util`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-util`

## Purpose

The `coderd/util` tree provides small, dependency-light Go utility packages shared across `coderd` and related packages: lazy initialization (`lazy`), generic map helpers (`maps`), random identifier generation (`namesgenerator`), pointer/nullable helpers (`ptr`), shell command extraction (`shellparse`), generic slice/set operations (`slice`), string sanitization and truncation (`strings`), a typed `sync.Map` wrapper (`syncmap`), cross-platform IANA timezone detection (`tz`), HTTP rate-limit detection (`xhttp`), bounded `io.Writer` enforcement (`xio`), network error classification (`xnet`), and URL path traversal detection (`xurl`) [E: coderd/util/lazy/value.go:1-28 · Value; coderd/util/shellparse/shellparse.go:1-47 · Parse; coderd/util/xurl/xurl.go:1-47 · ContainsEncodedPath].

## Public interface

- `coderd/util/lazy`:
  - `type Value[T any] struct`, `func New[T any](fn func() T) *Value[T]`, `func (v *Value[T]) Load() T` [E: coderd/util/lazy/value.go:11-28 · Value].
  - `type ValueWithError[T any] struct`, `func NewWithError[T any](fn func() (T, error)) *ValueWithError[T]`, `func (v *ValueWithError[T]) Load() (T, error)` [E: coderd/util/lazy/valuewitherror.go:3-25 · ValueWithError].
- `coderd/util/maps`:
  - `func Map[K comparable, F any, T any](params map[K]F, convert func(F) T) map[K]T` [E: coderd/util/maps/maps.go:9-15 · Map].
  - `func Subset[T, U comparable](a, b map[T]U) bool` [E: coderd/util/maps/maps.go:22-31 · Subset].
  - `func SortedKeys[K constraints.Ordered, V any](m map[K]V) (keys []K)` [E: coderd/util/maps/maps.go:34-40 · SortedKeys].
- `coderd/util/namesgenerator`:
  - `func NameWith(delim string) string`, `func NameDigitWith(delim string) string`, `func UniqueName() string`, `func UniqueNameWith(delim string) string` [E: coderd/util/namesgenerator/namesgenerator.go:30-60 · UniqueNameWith].
- `coderd/util/ptr`:
  - `func Ref[T any](v T) *T` (deprecated for `new`), `NilOrEmpty`, `NilToEmpty`, `NilToDefault`, `NilOrZero`, `FromNullString` [E: coderd/util/ptr/ptr.go:17-56 · FromNullString].
- `coderd/util/shellparse`:
  - `func Parse(src string) ([][]string, error)` [E: coderd/util/shellparse/shellparse.go:20-47 · Parse].
- `coderd/util/slice`:
  - Mapping & conversion: `List`, `ListLazy`, `ToStrings`, `StringEnums`, `Convert`, `ToMapFunc` [E: coderd/util/slice/slice.go:10-44 · List; coderd/util/slice/slice.go:241-261 · ToMapFunc].
  - Set & search: `Omit`, `SameElements`, `ContainsCompare`, `Contains`, `CountMatchingPairs`, `Find`, `Filter`, `Overlap`, `UniqueFunc`, `Unique`, `OverlapCompare`, `New`, `Ascending`, `Descending`, `SymmetricDifference`, `SymmetricDifferenceFunc`, `DifferenceFunc`, `CountConsecutive` [E: coderd/util/slice/slice.go:47-238 · SymmetricDifference].
- `coderd/util/strings`:
  - `EmptyToNil`, `JoinWithConjunction`, `TruncateOption` (`TruncateWithEllipsis`, `TruncateWithFullWords`), `Truncate`, `UISanitize`, `Capitalize` [E: coderd/util/strings/strings.go:16-152 · Truncate].
- `coderd/util/syncmap`:
  - `type Map[K, V any] struct`, `New`, `Store`, `Load`, `Delete`, `LoadAndDelete`, `LoadOrStore`, `CompareAndSwap`, `CompareAndDelete`, `Swap`, `Range` [E: coderd/util/syncmap/map.go:8-78 · Map].
- `coderd/util/tz`:
  - `func TimezoneIANA() (*time.Location, error)` (platform-specific implementations for `darwin`, `linux`, `windows`) [E: coderd/util/tz/tz_darwin.go:25-52 · TimezoneIANA; coderd/util/tz/tz_linux.go:25-45 · TimezoneIANA; coderd/util/tz/tz_windows.go:24-55 · TimezoneIANA].
- `coderd/util/xhttp`:
  - `func IsRateLimited(resp *http.Response) bool` [E: coderd/util/xhttp/xhttp.go:15-29 · IsRateLimited].
- `coderd/util/xio`:
  - `var ErrLimitReached`, `type LimitWriter struct`, `func NewLimitWriter(w io.Writer, n int64) *LimitWriter`, `Write`, `Remaining` [E: coderd/util/xio/limitwriter.go:9-47 · LimitWriter].
- `coderd/util/xnet`:
  - `func IsTimeoutError(err error) bool`, `func IsConnectionError(err error) bool` [E: coderd/util/xnet/xnet.go:16-46 · IsConnectionError].
- `coderd/util/xurl`:
  - `func ContainsEncodedPath(u *url.URL) bool` [E: coderd/util/xurl/xurl.go:31-47 · ContainsEncodedPath].

## Internal structure and key flows

1. **Lazy & concurrent primitives (`lazy`, `syncmap`)**:
   - `lazy.Value[T]` uses `sync.Once` to evaluate `fn()` once and store the result in `atomic.Pointer[T]`; `ValueWithError[T]` wraps `Value[result[T]]` [E: coderd/util/lazy/value.go:11-23 · Value.Load; coderd/util/lazy/valuewitherror.go:3-25 · ValueWithError.Load].
   - `syncmap.Map[K, V]` delegates all operations to `sync.Map` and uses `cast[T]` to convert `nil` interface values to zero `T` without panicking on `nil` type assertions [E: coderd/util/syncmap/map.go:22-29 · cast].
2. **String & shell processing (`strings`, `shellparse`, `namesgenerator`)**:
   - `strings.Truncate` scans UTF-8 byte offsets for rune count `n` to avoid decoding past the cutoff, optionally backs up to the last whitespace boundary (`TruncateWithFullWords`), and appends Unicode `"…"` (`TruncateWithEllipsis`) [E: coderd/util/strings/strings.go:59-107 · Truncate].
   - `strings.UISanitize` attempts `strconv.Unquote` on quoted-wrapped input, strips HTML via `bluemonday.StrictPolicy()`, strips ANSI escape codes via `stripansi.Strip`, removes non-printable runes, collapses whitespace runs to single ASCII spaces, and trims ends [E: coderd/util/strings/strings.go:120-142 · UISanitize].
   - `shellparse.Parse` parses `src` with `mvdan.cc/sh/v3/syntax`, walks `*syntax.CallExpr` nodes, normalizes program paths (both `/` and `\`) to base names via `cmdBase`, and collects `[program]` or `[program, firstNonFlagLiteral]` for literal/single-quoted/literal-double-quoted words [E: coderd/util/shellparse/shellparse.go:20-109 · Parse].
   - `namesgenerator` uses `gofakeit.New(0)` for lowercase `adjective + delim + lastname`, appending either a 2-digit random suffix (`NameDigitWith`) or a process-wide atomic counter (`UniqueNameWith`) and truncating the base to preserve the numeric suffix within 32 chars [E: coderd/util/namesgenerator/namesgenerator.go:23-80 · truncate].
3. **Platform timezone discovery (`tz`)**:
   - `locationFromEnv` checks `os.LookupEnv("TZ")`, returning `time.UTC` for empty `TZ=""` or loading via `time.LoadLocation` [E: coderd/util/tz/tz.go:13-30 · locationFromEnv].
   - If `TZ` is unset, Darwin and Linux resolve `/etc/localtime` symlinks against `/var/db/timezone/zoneinfo/` (also symlink-resolved on Darwin) or `/usr/share/zoneinfo` [E: coderd/util/tz/tz_darwin.go:25-52 · TimezoneIANA; coderd/util/tz/tz_linux.go:25-45 · TimezoneIANA]. Windows invokes `powershell.exe` via stdin with `[Windows.Globalization.Calendar,...]::New().GetTimeZone()` and parses the second line of output [E: coderd/util/tz/tz_windows.go:15-55 · TimezoneIANA].
4. **Transport, HTTP, I/O, and URL safety (`xhttp`, `xio`, `xnet`, `xurl`)**:
   - `xhttp.IsRateLimited` detects HTTP 429 or HTTP 403 with `Retry-After` non-empty or `X-RateLimit-Remaining` / `RateLimit-Remaining` equal to `"0"` [E: coderd/util/xhttp/xhttp.go:15-29 · IsRateLimited].
   - `xio.LimitWriter` refuses any `Write` that would exceed `Limit - N` by returning `0, ErrLimitReached` before calling `W.Write` [E: coderd/util/xio/limitwriter.go:30-43 · LimitWriter.Write].
   - `xnet` classifies timeouts (`context.DeadlineExceeded`, `syscall.ETIMEDOUT`, `net.Error.Timeout()`) and connection failures (`io.EOF`, `io.ErrUnexpectedEOF`, `net.ErrClosed`, `ECONNRESET`, `ECONNREFUSED`, `EPIPE`, `*net.OpError`, and transient `http2.StreamError` codes) [E: coderd/util/xnet/xnet.go:16-62 · IsConnectionError].
   - `xurl.ContainsEncodedPath` unescapes each `/` segment of `u.EscapedPath()` once and flags decode errors, residual `%` (double encoding), Unicode control chars, or `.`/`..` parts across `/` and `\` [E: coderd/util/xurl/xurl.go:31-51 · ContainsEncodedPath].

## Dependencies

- Internal: None (leaf utility packages; test files only import the corresponding package under test) [E: coderd/util/lazy/valuewitherror_test.go:9 · TestLazyWithErrorOK; coderd/util/xurl/xurl_test.go:9 · TestContainsEncodedPath].
- External:
  - `golang.org/x/exp/constraints` (`maps`, `ptr`, `slice`) [E: coderd/util/maps/maps.go:6 · Map; coderd/util/ptr/ptr.go:7 · number; coderd/util/slice/slice.go:4 · Ascending]
  - `golang.org/x/xerrors` (`tz`, `xio`, tests) [E: coderd/util/tz/tz.go:8 · errNoEnvSet; coderd/util/xio/limitwriter.go:6 · ErrLimitReached]
  - `golang.org/x/net/http2` (`xnet`) [E: coderd/util/xnet/xnet.go:11 · IsConnectionError]
  - `github.com/brianvoe/gofakeit/v7` (`namesgenerator`) [E: coderd/util/namesgenerator/namesgenerator.go:18 · NameWith]
  - `mvdan.cc/sh/v3/syntax` (`shellparse`) [E: coderd/util/shellparse/shellparse.go:7 · Parse]
  - `github.com/acarl005/stripansi` and `github.com/microcosm-cc/bluemonday` (`strings`) [E: coderd/util/strings/strings.go:10-11 · UISanitize]
  - `github.com/stretchr/testify` (`assert`, `require`), `github.com/google/go-cmp/cmp`, `github.com/google/uuid` in tests [E: coderd/util/maps/maps_test.go:7 · TestSortedKeys; coderd/util/slice/slice_test.go:8-10 · TestSameElements]

## Data

- `namesgenerator` maintains a process-global `atomic.Int64` counter for monotonic suffixes [E: coderd/util/namesgenerator/namesgenerator.go:26 · counter].
- `strings` initializes a package-level `bluemonday.StrictPolicy()` [E: coderd/util/strings/strings.go:109 · bmPolicy].
- `xio` defines exported sentinel `ErrLimitReached` [E: coderd/util/xio/limitwriter.go:9 · ErrLimitReached].
- No database, disk persistence, or network state is stored by any package in this module.

## Configuration

- `tz.TimezoneIANA` reads the `TZ` environment variable (empty string resolves to `time.UTC`), falling back to `/etc/localtime` on Darwin/Linux or PowerShell `Windows.Globalization.Calendar` on Windows [E: coderd/util/tz/tz.go:13-30 · locationFromEnv; coderd/util/tz/tz_darwin.go:14-15 · etcLocaltime; coderd/util/tz/tz_windows.go:15 · cmdTimezone].

## Side effects

- `tz.TimezoneIANA` on Windows spawns `powershell.exe -NoLogo -NoProfile -NonInteractive` and feeds a command on stdin; on Darwin/Linux it calls `filepath.EvalSymlinks` on `/etc/localtime` [E: coderd/util/tz/tz_windows.go:34-38 · TimezoneIANA; coderd/util/tz/tz_darwin.go:34 · TimezoneIANA].
- `xio.LimitWriter.Write` delegates writes to wrapped `io.Writer` `W` when within `Limit` [E: coderd/util/xio/limitwriter.go:40-42 · LimitWriter.Write].

## Error handling and resilience

- `shellparse.Parse` documents and pins partial-parse behavior: malformed shell inputs following valid statements can return both partial command slices and a non-nil error [E: coderd/util/shellparse/shellparse.go:15-27 · Parse; coderd/util/shellparse/shellparse_test.go:152-162 · TestParse_ParseError].
- `xio.LimitWriter` clamps negative limits to `0` at construction and rejects oversized writes atomically before touching `W` [E: coderd/util/xio/limitwriter.go:18-38 · LimitWriter.Write].
- `xurl.ContainsEncodedPath` fails closed (returns `true`) on invalid percent-escapes, residual `%`, control characters, and `.`/`..` segments [E: coderd/util/xurl/xurl.go:31-47 · ContainsEncodedPath].
- `xnet.IsConnectionError` selectively treats transient HTTP/2 stream codes (`No`, `Internal`, `RefusedStream`, `Cancel`, `EnhanceYourCalm`) as connection errors while leaving protocol/flow-control errors terminal [E: coderd/util/xnet/xnet.go:48-62 · isTransientHTTP2Error].

## Tests

- Unit tests cover 12 of 13 subpackages; `lazy.Value` is exercised only via `ValueWithError` tests, and `tz` skips `NoEnv` on Linux without `/etc/localtime` and on Windows [E: coderd/util/lazy/valuewitherror_test.go:12-52 · TestLazyWithErrorOK; coderd/util/tz/tz_test.go:28-37 · Test_TimezoneIANA].
- Concurrency and HTTP/2 abort tests exist in `syncmap/map_test.go` (`TestLoadOrStoreConcurrent`) and `xnet/xnet_test.go` (`TestIsConnectionErrorHTTPResponseAbort`) [E: coderd/util/syncmap/map_test.go:73-105 · TestLoadOrStoreConcurrent; coderd/util/xnet/xnet_test.go:54-89 · TestIsConnectionErrorHTTPResponseAbort].
- Benchmark `BenchmarkTruncate` and `ExampleSymmetricDifference` are included [E: coderd/util/strings/strings_test.go:86-106 · BenchmarkTruncate; coderd/util/slice/example_test.go:10-21 · ExampleSymmetricDifference].

## Features implemented here

- Reusable Go concurrency, collection, sanitization, shell-step extraction, network/HTTP classification, timezone detection, and URL path-safety utilities [E: coderd/util/strings/strings.go:120-142 · UISanitize; coderd/util/xnet/xnet.go:16-46 · IsConnectionError; coderd/util/xurl/xurl.go:31-47 · ContainsEncodedPath].

## Markers

- `//nolint:gosec // The random digit doesn't need to be cryptographically secure.` [E: coderd/util/namesgenerator/namesgenerator.go:43 · NameDigitWith].
- `//nolint:revive // They want me to error check my Printlns` [E: coderd/util/slice/example_test.go:9 · ExampleSymmetricDifference].
- `//nolint:forcetypeassert // Only K and V values ever enter the map.` [E: coderd/util/syncmap/map.go:27 · cast].
- `//nolint:paralleltest` on `Test_TimezoneIANA` due to `t.Setenv`/`os.Unsetenv` [E: coderd/util/tz/tz_test.go:14-27 · Test_TimezoneIANA].

## Findings

1. **`strings.JoinWithConjunction` panics on empty slice**: Line 26 computes `last := len(s) - 1`, only checks `if last == 0`, and otherwise indexes `s[last]` (`s[-1]`) when `len(s) == 0` [E: coderd/util/strings/strings.go:25-34 · JoinWithConjunction].
2. **`tz_windows.go` has malformed build tag `// go:build windows`**: A space between `//` and `go:build` causes the Go toolchain to treat it as a regular comment rather than a build constraint (compilation relies solely on the `_windows.go` filename suffix) [E: coderd/util/tz/tz_windows.go:1 · TimezoneIANA].
3. **`slice.SameElements` mishandles duplicate elements**: It only checks `len(a) == len(b)` and `Contains(b, element)` for each element of `a`, so `SameElements([]int{1, 1, 2}, []int{1, 2, 2})` returns `true` [E: coderd/util/slice/slice.go:60-71 · SameElements].
4. **`strings.UISanitize` uses `strconv.Unquote` opportunistically**: If `in` contains an unescaped `"`, `strconv.Unquote` fails silently and leaves escape sequences like `\n` literal; when `strconv.Unquote` succeeds, it collapses escaped backslashes as a side effect [E: coderd/util/strings/strings.go:120-123 · UISanitize].
5. **`namesgenerator.truncate` slices by bytes and falls back to `"32"`**: `base[:truncateAt]` splits by byte index (unsafe for multi-byte UTF-8 surnames), and if `truncateAt <= 0` it returns `strconv.Itoa(maxLen)` (`"32"`) instead of a truncated suffix [E: coderd/util/namesgenerator/namesgenerator.go:64-80 · truncate].
6. **`maps.Subset` silently ignores keys whose value in `a` is the zero value**: `Subset(map[string]int{"k": 0}, map[string]int{"k": 5})` returns `true`, which violates standard map equality semantics unless callers specifically intend zero-value wildcards [E: coderd/util/maps/maps.go:22-31 · Subset].
7. **`xurl.ContainsEncodedPath` does not guard against `nil` URL**: Passing `nil` panics at `u.EscapedPath()` [E: coderd/util/xurl/xurl.go:31-32 · ContainsEncodedPath].
8. **Untested exported helpers across `maps`, `slice`, `strings`, `xio`, and `lazy`**: `maps.Map`, `slice.List`, `ListLazy`, `ToStrings`, `StringEnums`, `CountMatchingPairs`, `Find`, `Convert`, `ToMapFunc`, `DifferenceFunc`, `CountConsecutive`, `strings.EmptyToNil`, `strings.TruncateOption.String`, `xio.LimitWriter.Remaining`, and `lazy.New` have no direct unit tests in their packages [E: coderd/util/maps/maps.go:9-15 · Map; coderd/util/slice/slice.go:10-44 · List; coderd/util/xio/limitwriter.go:45-47 · LimitWriter.Remaining].

## Doc discrepancies

- `strings.UISanitize` doc comment says "Consecutive backslashes are replaced with a single backslash", which only happens when `strconv.Unquote` succeeds (e.g. when `in` contains no unescaped `"` or invalid Go escapes) [E: coderd/util/strings/strings.go:115-123 · UISanitize].
- `tz_windows.go` comment states `// Reference: https://superuser.com/a/1584968` and uses `// go:build windows` with a space, violating Go build-tag syntax [E: coderd/util/tz/tz_windows.go:1 · TimezoneIANA].

## Completeness

- Total files in module: `31` (`31` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `31 / 31` (`2,963 / 2,963` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/util/lazy/value.go` | SOURCE | FULL | 28 | 28 | `Value[T]` lazy atomic initializer |
| `coderd/util/lazy/valuewitherror.go` | SOURCE | FULL | 25 | 25 | `ValueWithError[T]` lazy initializer |
| `coderd/util/lazy/valuewitherror_test.go` | TEST | FULL | 52 | 52 | `TestLazyWithErrorOK`, `Err`, `Pointers` |
| `coderd/util/maps/maps.go` | SOURCE | FULL | 40 | 40 | `Map`, `Subset`, `SortedKeys` |
| `coderd/util/maps/maps_test.go` | TEST | FULL | 126 | 126 | `TestSortedKeys`, `TestSubset` |
| `coderd/util/namesgenerator/namesgenerator.go` | SOURCE | FULL | 80 | 80 | `NameWith`, `NameDigitWith`, `UniqueName`, `UniqueNameWith` |
| `coderd/util/namesgenerator/namesgenerator_internal_test.go` | TEST | FULL | 118 | 118 | `TestTruncate`, `TestUniqueNameLength`, `TestNameDigitWithLength` |
| `coderd/util/ptr/ptr.go` | SOURCE | FULL | 56 | 56 | `Ref`, `NilOrEmpty`, `NilToEmpty`, `NilToDefault`, `NilOrZero`, `FromNullString` |
| `coderd/util/ptr/ptr_test.go` | TEST | FULL | 119 | 119 | Unit tests for all `ptr` helpers |
| `coderd/util/shellparse/shellparse.go` | SOURCE | FULL | 109 | 109 | `Parse` shell AST command extractor |
| `coderd/util/shellparse/shellparse_test.go` | TEST | FULL | 163 | 163 | `TestParse`, `TestParse_ParseError` |
| `coderd/util/slice/example_test.go` | TEST | FULL | 21 | 21 | `ExampleSymmetricDifference` |
| `coderd/util/slice/slice.go` | SOURCE | FULL | 261 | 261 | Generic slice, set, sort, and map helpers |
| `coderd/util/slice/slice_test.go` | TEST | FULL | 319 | 319 | Tests for set, filter, sort, and diff helpers |
| `coderd/util/strings/strings.go` | SOURCE | FULL | 152 | 152 | `EmptyToNil`, `JoinWithConjunction`, `Truncate`, `UISanitize`, `Capitalize` |
| `coderd/util/strings/strings_test.go` | TEST | FULL | 165 | 165 | Unit tests and `BenchmarkTruncate` |
| `coderd/util/syncmap/map.go` | SOURCE | FULL | 78 | 78 | Typed `sync.Map` wrapper |
| `coderd/util/syncmap/map_test.go` | TEST | FULL | 289 | 289 | Concurrency and nil-interface contract tests |
| `coderd/util/tz/tz.go` | SOURCE | FULL | 30 | 30 | `locationFromEnv` `TZ` env lookup |
| `coderd/util/tz/tz_darwin.go` | SOURCE | FULL | 52 | 52 | Darwin `/etc/localtime` IANA lookup |
| `coderd/util/tz/tz_linux.go` | SOURCE | FULL | 45 | 45 | Linux `/etc/localtime` IANA lookup |
| `coderd/util/tz/tz_test.go` | TEST | FULL | 47 | 47 | `Test_TimezoneIANA` |
| `coderd/util/tz/tz_windows.go` | SOURCE | FULL | 55 | 55 | Windows PowerShell IANA lookup |
| `coderd/util/xhttp/xhttp.go` | SOURCE | FULL | 29 | 29 | `IsRateLimited` |
| `coderd/util/xhttp/xhttp_test.go` | TEST | FULL | 58 | 58 | `TestIsRateLimited` |
| `coderd/util/xio/limitwriter.go` | SOURCE | FULL | 47 | 47 | `LimitWriter` and `ErrLimitReached` |
| `coderd/util/xio/limitwriter_test.go` | TEST | FULL | 140 | 140 | `TestLimitWriter` |
| `coderd/util/xnet/xnet.go` | SOURCE | FULL | 62 | 62 | `IsTimeoutError`, `IsConnectionError` |
| `coderd/util/xnet/xnet_test.go` | TEST | FULL | 89 | 89 | Network and HTTP/1.1 + HTTP/2 abort tests |
| `coderd/util/xurl/xurl.go` | SOURCE | FULL | 51 | 51 | `ContainsEncodedPath` |
| `coderd/util/xurl/xurl_test.go` | TEST | FULL | 57 | 57 | `TestContainsEncodedPath` |
