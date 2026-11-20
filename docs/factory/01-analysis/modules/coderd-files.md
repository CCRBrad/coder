# Module Dossier: `coderd-files`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-files`

## Purpose

The `files` package provides a reference-counted, Prometheus-instrumented, RBAC-checked in-memory cache of template/archive `fs.FS` instances fetched from the database (`Cache` and `CloseFS`), a batch-acquisition closer (`CacheCloser`), and an `fs.FS` path overlay (`overlayFS`) [E: coderd/files/cache.go:85-148 · Cache; coderd/files/closer.go:13-59 · CacheCloser; coderd/files/overlay.go:9-51 · overlayFS].

## Public interface

- `type FileAcquirer interface { Acquire(ctx context.Context, db database.Store, fileID uuid.UUID) (*CloseFS, error) }` [E: coderd/files/cache.go:22-24 · FileAcquirer].
- `func New(registerer prometheus.Registerer, authz rbac.Authorizer) *Cache` creates a new `Cache` and registers 6 `coderd_file_cache_*` Prometheus metrics [E: coderd/files/cache.go:27-83 · New].
- `type Cache struct`, `func (c *Cache) Acquire(...) (*CloseFS, error)`, `func (c *Cache) Count() int` [E: coderd/files/cache.go:90-288 · Cache].
- `type CloseFS struct` (`fs.FS` + `func (f *CloseFS) Close()`) [E: coderd/files/cache.go:132-140 · CloseFS].
- `type CacheEntryValue struct { fs.FS; Object rbac.Object; Size int64 }` [E: coderd/files/cache.go:121-125 · CacheEntryValue].
- `type CacheCloser struct`, `func NewCacheCloser(cache FileAcquirer) *CacheCloser`, `Acquire(...)`, `Close()` [E: coderd/files/closer.go:15-59 · CacheCloser].
- `type Overlay struct { Path string; fs.FS }`, `func NewOverlayFS(baseFS fs.FS, overlays []Overlay) fs.FS` [E: coderd/files/overlay.go:18-28 · NewOverlayFS].
- Test-only internal helper (in `cache_internal_test.go`, compiled during `go test` in package `files`): `type LeakCache struct` [E: coderd/files/cache_internal_test.go:13-23 · LeakCache].

## Internal structure and key flows

1. **Deduplicated, race-safe acquisition (`Cache.Acquire`)**:
   - `prepare(db, fileID)` acquires `c.lock`, looks up or creates a `*cacheEntry` backed by `lazy.NewWithError(...)`, increments `refCount` and open-reference metrics, and releases `c.lock` [E: coderd/files/cache.go:206-256 · Cache.prepare].
   - Outside `c.lock`, `e.value.Load()` runs `fetch(db, fileID)` exactly once per cache entry using `dbauthz.AsFileReader(context.Background())` so a canceled/unauthorized caller does not poison concurrent waiters [E: coderd/files/cache.go:153-161 · Cache.Acquire; coderd/files/cache.go:290-304 · fetch].
   - `fetch` mounts ZIP (`application/zip`, `application/x-zip-compressed`) via `archivefs.FromZipReader` or falls back to `archivefs.FromTarReader` [E: coderd/files/cache.go:306-316 · fetch].
   - If `Load()` fails, `Acquire` locks `c.lock`, calls `e.close()` and `e.purge()`, and returns the error [E: coderd/files/cache.go:154-161 · Cache.Acquire].
   - On `Load()` success, `Acquire` checks `ctx.Err()`, extracts the actor via `dbauthz.ActorFromContext(ctx)`, and authorizes `policy.ActionRead` on `ev.Object` via `c.authz.Authorize`; on any failure it calls `cleanup()` (releasing the reference) and returns the error [E: coderd/files/cache.go:175-189 · Cache.Acquire].
   - Returns a `*CloseFS` whose `Close()` uses `sync.Once` to decrement `refCount` once and purge from `c.data` when `refCount` reaches `0` [E: coderd/files/cache.go:191-244 · Cache.Acquire].
2. **Batch tracking (`CacheCloser`)**: Wraps a `FileAcquirer`, records `f.close` closures under `c.mu`, closes all acquired files on `Close()`, and rejects future `Acquire` calls after `Close()` [E: coderd/files/closer.go:29-59 · CacheCloser].
3. **Path overlay (`overlayFS`)**: Routes `Open`, `ReadDir`, and `ReadFile` to the first `Overlay` whose `Path` is a prefix of `path.Clean(p)`, falling back to `baseFS` [E: coderd/files/overlay.go:30-51 · overlayFS.target].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/archive/fs` (`FromZipReader`, `FromTarReader`) [E: coderd/files/cache.go:14 · fetch]
  - `github.com/coder/coder/v2/coderd/database`, `coderd/database/dbauthz` (`AsFileReader`, `ActorFromContext`, `ErrNoActor`) [E: coderd/files/cache.go:15-16 · Cache.Acquire]
  - `github.com/coder/coder/v2/coderd/rbac`, `coderd/rbac/policy` (`Authorizer`, `Object`, `ActionRead`) [E: coderd/files/cache.go:17-18 · Cache.Acquire]
  - `github.com/coder/coder/v2/coderd/util/lazy` (`lazy.NewWithError`) [E: coderd/files/cache.go:19 · Cache.prepare]
  - `github.com/coder/coder/v2/coderd/coderdtest`, `dbgen`, `dbmock`, `dbtestutil`, `testutil` in tests [E: coderd/files/cache_test.go:18-28 · TestCancelledFetch]
- External:
  - `github.com/google/uuid`, `github.com/prometheus/client_golang/prometheus`, `promauto`, `golang.org/x/xerrors` [E: coderd/files/cache.go:9-12 · New]
  - `github.com/spf13/afero`, `go.uber.org/mock/gomock`, `golang.org/x/sync/errgroup`, `github.com/stretchr/testify/{assert,require}` in tests [E: coderd/files/cache_test.go:12-15 · TestConcurrency; coderd/files/overlay_test.go:7-8 · TestOverlayFS]

## Data

Maintains `data map[uuid.UUID]*cacheEntry` in memory and exposes 6 Prometheus metrics under namespace `coderd`, subsystem `file_cache`: `open_files_size_bytes_current`, `open_files_size_bytes_total`, `open_files_current`, `open_files_total`, `open_file_refs_current`, `open_file_refs_total{hit}` [E: coderd/files/cache.go:36-97 · newCacheMetrics].

## Configuration

Configured via `prometheus.Registerer` and `rbac.Authorizer` passed to `New(...)`; no config files or env vars [E: coderd/files/cache.go:27-34 · New].

## Side effects

Reads `files` rows from `database.Store` under `dbauthz.AsFileReader(context.Background())`, updates Prometheus gauges/counters, and retains decompressed archive `fs.FS` structures in memory until all `CloseFS` handles are closed [E: coderd/files/cache.go:217-279 · Cache.prepare; coderd/files/cache.go:290-323 · fetch].

## Error handling and resilience

- Fetch isolation prevents a single canceled context or unauthorized actor from causing peer concurrent `Acquire` calls to fail [E: coderd/files/cache.go:290-304 · fetch].
- `CloseFS.Close()` is idempotent via `sync.Once`; `purge` is idempotent via `sync.Once` [E: coderd/files/cache.go:191-244 · Cache.Acquire].
- `CacheCloser.Acquire` rejects calls after `Close()` with an explicit error [E: coderd/files/closer.go:47-49 · CacheCloser.Acquire].

## Tests

- `cache_test.go`: `TestCancelledFetch`, `TestCancelledConcurrentFetch` (using `LeakCache`), `TestConcurrentFetch`, `TestCacheRBAC` (using real DB + `dbauthz` + `RecordingAuthorizer`), `TestConcurrency` (1000x10 concurrent acquisitions + metric assertions), `TestRelease` (100x10 acquisitions & incremental release metric assertions) [E: coderd/files/cache_test.go:31-338 · TestRelease].
- `overlay_test.go`: `TestOverlayFS` verifying base vs. overlay file resolution and shadow-blocking [E: coderd/files/overlay_test.go:13-43 · TestOverlayFS].
- No dedicated tests exist for `CacheCloser` (`closer.go`) or ZIP mimetype handling in `fetch` (`cache.go:308-312`) [E: coderd/files/closer.go:15-59 · CacheCloser; coderd/files/cache.go:307-316 · fetch].

## Features implemented here

- Deduplicated in-memory template file cache for dynamic workspace parameters and template version parsing, plus Terraform module `.terraform/modules` FS overlay [E: coderd/files/cache.go:85-90 · Cache; coderd/files/overlay.go:9-13 · overlayFS].

## Markers

- `// TODO: wg.Go in Go 1.25` in `TestConcurrentFetch` [E: coderd/files/cache_test.go:107 · TestConcurrentFetch].
- `//nolint:gocritic` on `dbauthz.AsFileReader(context.Background())` [E: coderd/files/cache.go:300-301 · fetch].
- `// nolint:paralleltest,tparallel` comment above `TestCacheRBAC` (which actually calls `t.Parallel()`) [E: coderd/files/cache_test.go:120-122 · TestCacheRBAC].

## Findings

1. **`CacheCloser.Acquire` holds `c.mu` during `c.cache.Acquire`**: `CacheCloser.Acquire` locks `c.mu` before calling `c.cache.Acquire(ctx, db, fileID)`, serializing all concurrent file fetches through that `CacheCloser` and blocking `Close()` until DB fetches complete [E: coderd/files/closer.go:43-59 · CacheCloser.Acquire].
2. **`overlayFS.target` prefix match lacks path-segment boundary check**: `strings.HasPrefix(path.Clean(p), overlay.Path)` matches sibling prefixes (e.g., `overlay.Path = ".terraform/mod"` would match `.terraform/modules/foo`) and does not `path.Clean` `overlay.Path` [E: coderd/files/overlay.go:30-39 · overlayFS.target].
3. **`CacheCloser` (`closer.go`) and ZIP fetch path lack unit tests**: `closer.go` has zero unit tests in `coderd/files`, and `cache_test.go` only exercises the default TAR mimetype branch in `fetch` [E: coderd/files/closer.go:15-59 · CacheCloser; coderd/files/cache.go:307-316 · fetch].
4. **`TestConcurrency` relies on `time.Sleep` and leaks `CloseFS` handles**: `TestConcurrency` uses `time.Sleep(testutil.IntervalMedium)` in the mock `GetFileByID` to force concurrency overlap and intentionally omits `Close()` on acquired handles [E: coderd/files/cache_test.go:209-236 · TestConcurrency].
5. **`TestConcurrentFetch` also omits `Close()` and `TestCancelledConcurrentFetch` relies on `LeakCache`**: `TestConcurrentFetch` never calls `Close()` on the returned `*CloseFS` handles (relying on test end) [E: coderd/files/cache_test.go:108-117 · TestConcurrentFetch].

## Doc discrepancies

- `TestCancelledConcurrentFetch` doc comment states `"get a warmfirst error and try to fetch the file again"`, whereas the test actually expects the second call to reuse the in-flight/cached fetch without re-querying the DB [E: coderd/files/cache_test.go:54-85 · TestCancelledConcurrentFetch].
- `TestCacheRBAC` carries `// nolint:paralleltest,tparallel // Serially testing is easier` yet calls `t.Parallel()` on line 122 [E: coderd/files/cache_test.go:120-122 · TestCacheRBAC].

## Completeness

- Total files in module: `6` (`6` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `6 / 6` (`863 / 863` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/files/cache.go` | SOURCE | FULL | 323 | 323 | `Cache`, `CloseFS`, `Acquire`, `fetch`, metrics |
| `coderd/files/cache_internal_test.go` | TEST | FULL | 23 | 23 | `LeakCache` internal test helper |
| `coderd/files/cache_test.go` | TEST | FULL | 364 | 364 | Cancellation, concurrency, RBAC, and release tests |
| `coderd/files/closer.go` | SOURCE | FULL | 59 | 59 | `CacheCloser` |
| `coderd/files/overlay.go` | SOURCE | FULL | 51 | 51 | `Overlay`, `NewOverlayFS` |
| `coderd/files/overlay_test.go` | TEST | FULL | 43 | 43 | `TestOverlayFS` |
