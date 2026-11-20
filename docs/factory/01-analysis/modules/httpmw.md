# Module Dossier: `httpmw`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `httpmw`

## Purpose

The top-level `httpmw` package provides shared HTTP middleware for recovering from panics during HTTP request handling without breaking hijacked connections or logging intentional stdlib proxy aborts [E: httpmw/recover.go:13-47 · Recover].

## Public interface

- `func Recover(log slog.Logger) func(h http.Handler) http.Handler` wraps an `http.Handler` with panic recovery middleware [E: httpmw/recover.go:13-47 · Recover].

## Internal structure and key flows

`Recover` installs a deferred function around `h.ServeHTTP(w, r)` that calls `recover()` [E: httpmw/recover.go:15-45 · Recover]. If a non-nil panic value is recovered and it is not `http.ErrAbortHandler`, it logs a warning containing the panic value and `debug.Stack()` [E: httpmw/recover.go:24-29 · Recover]. It then checks whether `w` is a `*tracing.StatusWriter` with `Hijacked == true`; if not hijacked, it writes a 500 JSON response via `httpapi.InternalServerError(w, nil)` [E: httpmw/recover.go:31-40 · Recover].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/httpapi` (`InternalServerError`) [E: httpmw/recover.go:9 · Recover; httpmw/recover.go:39 · Recover]
  - `github.com/coder/coder/v2/coderd/tracing` (`StatusWriter`) [E: httpmw/recover.go:10 · Recover; httpmw/recover.go:32 · Recover]
  - `github.com/coder/coder/v2/testutil` (test logger) [E: httpmw/recover_test.go:12 · TestRecover]
- External:
  - `cdr.dev/slog/v3` for structured logging [E: httpmw/recover.go:8 · Recover]
  - `github.com/stretchr/testify/require` in tests [E: httpmw/recover_test.go:8 · TestRecover]

## Data

Does not persist state; reads `sw.Hijacked` from `*tracing.StatusWriter` and writes an HTTP 500 error body via `httpapi.InternalServerError` [E: httpmw/recover.go:32-40 · Recover].

## Configuration

Takes a `slog.Logger` parameter at middleware construction time; no environment variables or configuration files [E: httpmw/recover.go:13 · Recover].

## Side effects

- Emits a `Warn` log entry with `panic` and `stack` fields on non-abort panics [E: httpmw/recover.go:25-29 · Recover].
- Writes an HTTP 500 response via `httpapi.InternalServerError(w, nil)` when the response writer is not hijacked [E: httpmw/recover.go:38-40 · Recover].

## Error handling and resilience

- Explicitly ignores `http.ErrAbortHandler` panics (used by `httputil.ReverseProxy` on client aborts) using direct equality comparison with `//nolint:errorlint` [E: httpmw/recover.go:19-24 · Recover].
- Avoids writing an HTTP error response when `w` is a hijacked `*tracing.StatusWriter` [E: httpmw/recover.go:31-40 · Recover].
- Note: Passing `nil` as the error to `httpapi.InternalServerError(w, nil)` relies on `httpapi.InternalServerError` handling a nil error safely [E: httpmw/recover.go:39 · Recover].

## Tests

`TestRecover` in `httpmw/recover_test.go` tests three parallel subcases using `httptest.NewRecorder()` wrapped in `tracing.StatusWriter`: `OK` (200), `Panic` (500), and `Hijack` (status 0, no error written) [E: httpmw/recover_test.go:15-72 · TestRecover].

## Features implemented here

- HTTP panic recovery middleware with WebSocket/hijacked-connection safety and `http.ErrAbortHandler` suppression [E: httpmw/recover.go:13-47 · Recover].

## Markers

- `//nolint:errorlint // this is how the stdlib does the check` on `r != http.ErrAbortHandler` [E: httpmw/recover.go:23-24 · Recover].

## Findings

1. **Logs with `context.Background()` instead of request context**: Inside the deferred recovery handler, `log.Warn` is called with `context.Background()` instead of `r.Context()`, which omits request-scoped trace/correlation fields from panic logs (note that `r` is shadowed by `r := recover()` on line 17) [E: httpmw/recover.go:17-29 · Recover].
2. **Untested `http.ErrAbortHandler` branch**: `TestRecover` covers `OK`, `Panic`, and `Hijack`, but has no test case verifying that panicking with `http.ErrAbortHandler` is suppressed without logging or writing HTTP 500 [E: httpmw/recover_test.go:28-52 · TestRecover].
3. **Unused test helper parameter**: The local `handler(isPanic, _ bool)` closure in `TestRecover` ignores its second boolean parameter `c.Hijack` [E: httpmw/recover_test.go:18 · TestRecover; httpmw/recover_test.go:67 · TestRecover].
4. **Non-`StatusWriter` writers always treated as non-hijacked**: If `Recover` is placed outside `tracing.StatusWriter` in a middleware chain, `w.(*tracing.StatusWriter)` fails and `hijacked` defaults to `false` [E: httpmw/recover.go:31-40 · Recover].

## Doc discrepancies

None observed (package has no standalone documentation or package comment) [E: httpmw/recover.go:1-47 · Recover].

## Completeness

- Total files in module: `2` (`2` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `2 / 2` (`119 / 119` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `httpmw/recover.go` | SOURCE | FULL | 47 | 47 | `Recover` panic recovery middleware |
| `httpmw/recover_test.go` | TEST | FULL | 72 | 72 | `TestRecover` |
