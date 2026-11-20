# Module Dossier: `testutil`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `testutil`

## Purpose

Provides shared Go test helpers across the Coder repository, including context/duration/concurrency primitives (`Context`, `Eventually`, `Go`, `RunRetry`, `WaitBuffer`, channel helpers), in-memory networking (`InProcNet`, `InMemWebsocketRoundTripper`, `NewHTTPTestServer`, `RandomPort`), CLI/PTY/expecter stream testing (`expecter.Expecter`, `TerminalReader`, `Writer`), archive/TLS/struct-faking utilities (`CreateTar`, `CreateZip`, `GenerateTLSCertificate`, `Fake`, `PopulateStruct`), logging (`FakeSink`, `Logger`), Terraform provider mirror caching (`CacheTFProviders`), and runtime stability guards (`GoleakOptions`, `StartMemoryGuard`, `StartStallDetector`) [E: testutil/ctx.go:9-13 · Context; testutil/eventually.go:24-56 · Eventually; testutil/expecter/expecter.go:65-168 · Expecter; testutil/memguard.go:35-73 · StartMemoryGuard].

## Public interface

- **Timing, Context & Concurrency (`ctx.go`, `duration.go`, `eventually.go`, `chan.go`, `go.go`, `retry.go`, `wait_buffer.go`, `timing.go`, `ci.go`, `race.go`)**:
  - `WaitShort` (`10s`), `WaitMedium` (`15s`), `WaitLong` (`25s`), `WaitSuperLong` (`60s`), `IntervalFast` (`25ms`), `IntervalMedium` (`250ms`), `IntervalSlow` (`1s`) [E: testutil/duration.go:9-22 · WaitShort].
  - `Context(t, dur)`, `Eventually(...)`, `Go(t, fn)`, `TryReceive`, `RequireReceive`, `RequireSend`, `SoftTryReceive`, `AssertSend`, `RunRetry`, `NewWaitBuffer()`, `SkipIfNotTiming(t)`, `InCI()`, `RaceEnabled()` [E: testutil/chan.go:16-97 · TryReceive; testutil/retry.go:38-85 · RunRetry; testutil/wait_buffer.go:33-117 · WaitBuffer].
- **Expecter & Stream/PTY Helpers (`expecter/expecter.go`, `pty.go`, `writer.go`)**:
  - `expecter.New`, `NewAttachedToInvocation`, `NewPiped`, `NewAttachedToSSHSession`, `(*Expecter).{Rename,Close,ExpectMatch,ExpectRegexMatch,ExpectNoMatchBefore,Peek,ReadLine,ReadAll,Logf}` [E: testutil/expecter/expecter.go:65-380 · Expecter].
  - `NewTerminalReader(t, r)` (`ReadUntilString`, `ReadUntil` via `vt10x`), `NewWriterAttachedToInvocation`, `NewWriterAttachedToSSHSession`, `(*Writer).WriteLine` [E: testutil/pty.go:22-100 · TerminalReader; testutil/writer.go:22-62 · Writer].
- **Networking & HTTP/WebSocket/OAuth2 (`http.go`, `http_server.go`, `net.go`, `port.go`, `rwconn.go`, `unixsocket.go`, `url.go`, `websocket.go`, `oauth2.go`)**:
  - `RoundTripperFunc`, `RequireEventuallyResponseOK`, `NewHTTPTestServer` (keep-alives disabled by default), `InProcNet`, `Addr`, `ReaderWriterConn`, `RandomPort`, `RandomPortNoListen`, `TempDirUnixSocket`, `AgentSocketPath`, `MustURL`, `InMemWebsocketRoundTripper`, `OAuth2Config`, `OAuth2TokenSource` [E: testutil/http_server.go:15-25 · NewHTTPTestServer; testutil/net.go:32-105 · InProcNet; testutil/websocket.go:30-101 · InMemWebsocketRoundTripper].
- **Archives, Certificates, Fakers, Logging, Prometheus & Temp Files (`archive.go`, `certificate.go`, `faker.go`, `reflect.go`, `names.go`, `rand.go`, `json.go`, `logger.go`, `fake_sink.go`, `prometheus.go`, `temp.go`, `cache.go`, `terraform_cache.go`)**:
  - `CreateTar`, `CreateZip`, `ReadTar`, `ReadZip`, `GenerateTLSCertificate`, `Fake[T]`, `PopulateStruct`, `NewRandom`, `GetRandomName`, `GetRandomNameHyphenated`, `MustRandString`, `RandomIPv6`, `RequireJSONEq` [E: testutil/archive.go:20-100 · CreateTar; testutil/certificate.go:20-53 · GenerateTLSCertificate; testutil/faker.go:18-67 · Fake].
  - `Logger`, `IgnoreLoggedError`, `NewTestLogWriter`, `NewFakeSink`, `PromHistogramSampleCount`, `PromGaugeHasValue`, `PromCounterHasValue`, `PromGaugeAssertion`, `PromCounterAssertion`, `PromCounterGathered`, `PromGaugeGathered`, `TempFile`, `CreateTemp`, `TempDirResolved`, `PersistentCacheDir`, `CacheTFProviders`, `DownloadTFProviders`, `WriteTFCliConfig`, `GetTestTFCacheDir` [E: testutil/fake_sink.go:22-88 · FakeSink; testutil/logger.go:19-84 · Logger; testutil/prometheus.go:19-94 · PromHistogramSampleCount; testutil/terraform_cache.go:153-222 · CacheTFProviders].
- **Goroutine, Memory & Stall Diagnostics (`goleak.go`, `memguard.go`, `stall.go`)**:
  - `GoleakOptions`, `MemoryLimitEnv` (`"CODER_TEST_MEMORY_LIMIT_MIB"`), `StartMemoryGuardFromEnv`, `StartMemoryGuard`, `StartStallDetector` [E: testutil/goleak.go:7-28 · GoleakOptions; testutil/memguard.go:23-73 · StartMemoryGuard; testutil/stall.go:16-57 · StartStallDetector].

## Internal structure and key flows

1. **Expecter Streaming & Log Tee (`expecter/expecter.go`, `expecter/stdbuf.go`)**:
   - `expecter.New` starts two goroutines: one copies `r` through `logTee` into `stdbuf` (continuing to drain `r` into `io.Discard` if `stdbuf` closes early on match timeout so the subprocess never blocks on a full pipe), and a second scans `logLines` (`chan []byte`, cap 256) with `stripansi.Strip` to `t.Logf` [E: testutil/expecter/expecter.go:65-123 · New].
   - `stdbuf` buffers unread bytes behind a `sync.Mutex` and signals readers via a buffered `chan struct{}` (`cap 1`), unlocking around `<-b.more` [E: testutil/expecter/stdbuf.go:53-119 · stdbuf].
2. **Thread-safe `WaitBuffer` (`wait_buffer.go`)**:
   - Maintains registered `wbWaiter` predicates under a `sync.Mutex`; every `Write` re-evaluates all waiters against the full accumulated string and closes matching waiter channels once (`sync.Once`) [E: testutil/wait_buffer.go:38-90 · WaitBuffer.Write].
3. **Memory Guard & Stall Detector (`memguard.go`, `stall.go`)**:
   - `StartMemoryGuard` polls `/memory/classes/total:bytes` every `1s`; upon exceeding `limit`, writes an immediate heap pprof and (if `runtime.GC()` completes within `5s`) a post-GC heap pprof to `RUNNER_TEMP` or `os.TempDir()`, sets `debug.SetTraceback("all")`, and panics to force a full goroutine dump [E: testutil/memguard.go:53-159 · StartMemoryGuard].
   - `StartStallDetector` compares `1s` ticker intervals against wall-clock `time.Now()` and logs heap/GC/goroutine metrics to `os.Stderr` when a tick is delayed by `>= threshold` [E: testutil/stall.go:16-57 · StartStallDetector].
4. **Terraform Provider Cache (`terraform_cache.go`, `terraform_cache_windows.go`)**:
   - On `linux || darwin`, hashes sorted template files and `testName` with SHA-256 to create an isolated cache dir, runs `terraform init` and `terraform providers mirror` with exponential retry (`5` attempts, `5s..30s`), and generates `terraform.rc` forcing `filesystem_mirror` with `direct { exclude = ["*/*"] }`; on `windows`, `CacheTFProviders` logs and returns `""` [E: testutil/terraform_cache.go:33-222 · CacheTFProviders; testutil/terraform_cache_windows.go:13-17 · CacheTFProviders].
5. **Retry Wrapper (`retry.go`)**:
   - `RunRetry` executes each attempt in a dedicated goroutine using a `fakeT` implementing `testing.TB`, capturing `runtime.Goexit()` (`FailNow`) and executing `Cleanup` callbacks in LIFO order before sleeping `2s` and retrying [E: testutil/retry.go:38-181 · RunRetry].

## Dependencies

- Internal: `github.com/coder/coder/v2/archive`, `coderd/database` (tests only), `coderd/promoauth`, `coderd/util/namesgenerator`, `cryptorand` [E: testutil/archive.go:14 · CreateZip; testutil/faker_test.go:10 · TestFake; testutil/oauth2.go:12 · OAuth2Config; testutil/names.go:6 · GetRandomName; testutil/rand.go:10 · MustRandString].
- External: `cdr.dev/slog/v3`, `github.com/acarl005/stripansi`, `github.com/brianvoe/gofakeit/v7`, `github.com/coder/retry`, `github.com/coder/serpent`, `github.com/google/go-cmp/cmp`, `github.com/google/pprof/profile` (test), `github.com/hashicorp/yamux`, `github.com/hinshun/vt10x`, `github.com/prometheus/client_model/go`, `github.com/stretchr/testify/{assert,require}`, `go.uber.org/atomic`, `go.uber.org/goleak`, `golang.org/x/crypto/ssh`, `golang.org/x/oauth2`, `golang.org/x/xerrors`, `gvisor.dev/gvisor/pkg/context` [E: testutil/expecter/expecter.go:16-23 · Expecter; testutil/faker.go:7 · Fake; testutil/pty.go:9 · TerminalReader; testutil/writer.go:9 · WriteLine].

## Data

- `PersistentCacheDir` stores cached test artifacts under `$HOME/.cache/coderv2-test` [E: testutil/cache.go:20-24 · PersistentCacheDir].
- `StartMemoryGuard` writes `heap-<bin>-<timestamp>{,-after-gc}.pprof` to `RUNNER_TEMP` or `os.TempDir()` [E: testutil/memguard.go:55-146 · writeHeapProfile].
- `TempDirUnixSocket` creates temporary directories under `/tmp` on non-Windows OSes to stay under Unix socket path length limits [E: testutil/unixsocket.go:25-42 · TempDirUnixSocket].

## Configuration

- Environment variables: `CI` (`InCI`), `CODER_TEST_MEMORY_LIMIT_MIB` (`MemoryLimitEnv`), `RUNNER_TEMP` (`StartMemoryGuard`) [E: testutil/ci.go:7-10 · InCI; testutil/memguard.go:23-58 · StartMemoryGuard].
- Build tags: `timing` (`enable_timing.go`), `race` / `!race` (`race_on.go`, `race_off.go`), `linux || darwin` / `windows` (`terraform_cache.go`, `terraform_cache_windows.go`) [E: testutil/enable_timing.go:1 · timing; testutil/race_on.go:1 · raceEnabled; testutil/terraform_cache.go:1 · CacheTFProviders].

## Side effects

- Spawns background goroutines (`StartMemoryGuard`, `StartStallDetector`, `expecter.New`, `Go`, `TerminalReader.ReadUntil`, `InMemWebsocketRoundTripper.RoundTrip`), runs `terraform` subprocesses (`terraform_cache.go`), creates/removes temp files/directories and heap pprof files, and sets `debug.SetTraceback("all")` + panics when memory guard trips [E: testutil/memguard.go:69-71 · StartMemoryGuard; testutil/terraform_cache.go:116-207 · DownloadTFProviders].

## Error handling and resilience

- Helpers consistently use `t.Helper()` and `require`/`assert` or `t.Fatalf`, while `expecter.doMatchWithDeadline` injects `WaitMedium` (`15s`) if `ctx` lacks a deadline and drains `r` to `io.Discard` after early close [E: testutil/expecter/expecter.go:91-102 · New; testutil/expecter/expecter.go:346-352 · doMatchWithDeadline].
- `Eventually` explicitly panics if `ctx` has no deadline or `msgAndArgs[0]` is not a `string` [E: testutil/eventually.go:27-38 · Eventually].

## Tests

- `eventually_test.go` (43 lines): tests `Eventually` success and deadline-missing panic, plus `TestMain` with `goleak.VerifyTestMain(..., testutil.GoleakOptions...)` [E: testutil/eventually_test.go:13-43 · TestEventually].
- `expecter/stdbuf_internal_test.go` (37 lines): tests concurrent `stdbuf` write/copy/close [E: testutil/expecter/stdbuf_internal_test.go:12-37 · TestStdbuf].
- `fake_sink_internal_test.go` (39 lines) & `fake_sink_test.go` (170 lines): tests `FakeSink` cleanup race protection, level/predicate filtering, and concurrency [E: testutil/fake_sink_internal_test.go:11-29 · TestFakeSinkCleanupDuringLogging; testutil/fake_sink_test.go:15-170 · TestFakeSink].
- `faker_test.go` (71 lines): tests `Fake` on simple, nested, and `database.APIKey` structs [E: testutil/faker_test.go:26-71 · TestFake].
- `http_server_test.go` (65 lines): tests `NewHTTPTestServer` keep-alive disabled default and override [E: testutil/http_server_test.go:16-65 · TestNewUnstartedHTTPServer].
- `memguard_test.go` (213 lines): unit and subprocess panic/pprof tests for `StartMemoryGuard` and `StartMemoryGuardFromEnv` [E: testutil/memguard_test.go:19-213 · TestStartMemoryGuardTrips].
- `stall_test.go` (24 lines): tests `StartStallDetector` clean shutdown [E: testutil/stall_test.go:10-24 · TestStartStallDetector].
- `wait_buffer_test.go` (271 lines): tests `WaitBuffer` blocking, concurrent writes, `WaitForNth`, `WaitForCond`, and `RequireWaitFor` [E: testutil/wait_buffer_test.go:15-271 · TestWaitBuffer_WaitFor_Blocks].

## Features implemented here

- Standardized test timeouts/intervals, context/goroutine/channel lifecycle guards, interactive CLI/SSH/PTY expecters, in-memory network/WebSocket/OAuth2 test doubles, Prometheus metric assertions, Terraform provider mirror caching, and CI OOM/stall diagnostics [E: testutil/duration.go:9-22 · WaitShort; testutil/memguard.go:53-73 · StartMemoryGuard; testutil/terraform_cache.go:153-222 · CacheTFProviders; testutil/websocket.go:30-63 · InMemWebsocketRoundTripper].

## Markers

- `// #nosec G115` in `port.go` (`uint16(minPort + x)`) [E: testutil/port.go:44-45 · RandomPortNoListen].
- `// #nosec G204` in `terraform_cache.go` (`exec.CommandContext`) [E: testutil/terraform_cache.go:114-116 · runCmd].
- `//nolint:gocritic` in `expecter/expecter.go` (`WithTimeout`) and `//nolint:revive` in `memguard_test.go` (`runtime.GC()`) [E: testutil/expecter/expecter.go:350-351 · doMatchWithDeadline; testutil/memguard_test.go:164-165 · TestWriteHeapProfiles].
- `//nolint:gosec` in `memguard_test.go` (`exec.CommandContext`) and `// nolint:gosec` in `port.go` (`math/rand`) [E: testutil/memguard_test.go:86-87 · TestStartMemoryGuardFromEnvTrips; testutil/port.go:14-15 · rnd].

## Findings

1. **`InMemWebsocketRoundTripper` writes `[]byte{}` instead of `p` in `Write(p []byte)` and closes `gotHeaders` without `sync.Once`**: `inMemWebsocketResponseWriter.Write` calls `rw.b.Write([]byte{})` (discarding any bytes written by an HTTP handler), and `WriteHeader` calls `close(rw.gotHeaders)` unconditionally, which panics if a handler calls `WriteHeader` twice or writes body without `Hijack` [E: testutil/websocket.go:93-101 · inMemWebsocketResponseWriter].
2. **`TerminalReader.ReadUntil` leaks a goroutine reading `tr.r.Read(b)` whenever `ctx` expires**: Each iteration spawns an unbuffered goroutine blocking on `tr.r.Read(b)` into a buffered-1 channel; if `ctx.Done()` fires while `tr.r.Read` is blocked, the goroutine remains blocked until `tr.r` produces a byte or closes [E: testutil/pty.go:69-88 · TerminalReader.ReadUntil].
3. **`InProcNet.Dial` holds `n.Lock()` while blocking on `l.c <- x` and leaves `net.Pipe()` ends open on timeout**: Holding `n.Lock()` across an unbuffered channel send `l.c <- x` blocks all concurrent `Listen`/`Dial`/`Close` calls on `InProcNet` (and can deadlock if `Accept` isn't running yet and someone calls `l.Close()`, which also calls `l.n.Lock()`), and `ctx.Done()` returns without closing `x` or `y` [E: testutil/net.go:61-75 · InProcNet.Dial; testutil/net.go:93-101 · inProcListener.Close].
4. **`WaitBuffer` never prunes satisfied `waiters` and holds `wb.mu` while evaluating arbitrary user `cond` predicates**: `Write` iterates every waiter ever registered even after its `w.ch` has been closed, and runs `cond(s)` under `wb.mu.Lock()`, which risks memory growth in long-running tests or deadlock if `cond` calls `WaitBuffer` methods [E: testutil/wait_buffer.go:38-83 · WaitBuffer.Write].
5. **`Fake` (`mergeZero`) panics on pointer-to-struct or non-struct fields and `PopulateStruct` dereferences unallocated pointers**: `mergeZero` assumes `dv` and `sv` are structs of identical shape without checking `dv.Kind() == reflect.Struct` before traversing `dv.Field(i)` if a nested field is a `struct`, and `PopulateStruct` case `reflect.Pointer` calls `populateValue(v.Elem(), r)` on a nil pointer, yielding an invalid zero `reflect.Value` that panics on `.Type()` [E: testutil/faker.go:50-65 · mergeZero; testutil/reflect.go:123-124 · populateValue].
6. **`fakeT` in `RunRetry` panics on `Output()`, `Attr()`, and `ArtifactDir()` or unimplemented `testing.TB` methods? Wait: `fakeT` embeds `*testing.T`, so `TempDir()`/`Setenv()` are explicitly overridden to panic, while `t.Log` inside `fakeT.Fail` after goroutine return? Actually `writer.go` imports `gvisor.dev/gvisor/pkg/context` instead of stdlib `context`**, pulling gVisor into `testutil` solely for `context.Background()` on line 60 [E: testutil/writer.go:9 · WriteLine; testutil/writer.go:60 · Writer.WriteLine].
7. **`expecter.go` compiles regex on every rune read in `ExpectRegexMatch` and `ExpectNoMatchBefore` checks whole buffer**: `ExpectRegexMatch` calls `regexp.MustCompile(pattern)` inside the callback invoked per rune (panicking on invalid regex and recompiling O(N) times), while `FakeSink.LogEntry` holds `s.mu.Lock()` across `s.t.Log(...)` (noted in `fake_sink_internal_test.go` as intentional to avoid post-cleanup `t.Log`, though it serializes all concurrent loggers) [E: testutil/expecter/expecter.go:204-228 · ExpectRegexMatch; testutil/fake_sink.go:34-42 · FakeSink.LogEntry].
8. **`CreateTar` only creates immediate parent directory (`filepath.Dir(path)`), ignoring deeper ancestor directories, and `GenerateTLSCertificate` duplicates `require.NoError(t, err)` on line 42**: `CreateTar` does not walk ancestor directories for `a/b/c.txt` (`a/` is omitted), and `GenerateTLSCertificate` checks `err` twice in a row before `certFile.Write` [E: testutil/archive.go:27-36 · CreateTar; testutil/certificate.go:39-43 · GenerateTLSCertificate].

## Doc discrepancies

- `testutil/http.go` comment on `RequireEventuallyResponseOK` states it waits until `200 OK` with a valid JSON response, and `testutil/terraform_cache.go` line 196 refers to `WriteCliConfig` whereas the function is named `WriteTFCliConfig` [E: testutil/http.go:21-25 · RequireEventuallyResponseOK; testutil/terraform_cache.go:70 · WriteTFCliConfig; testutil/terraform_cache.go:196 · DownloadTFProviders].
- `testutil/names.go` doc comment on `GetRandomName` states `"truncated to 32 characters"`, which describes `namesgenerator.UniqueName()` behavior rather than truncation performed in `names.go` itself [E: testutil/names.go:9-14 · GetRandomName].
- `testutil/goleak.go` comment on line 14 has a typo (`"by by agent"`), and `testutil/temp.go` line 27 has `"created created"` [E: testutil/goleak.go:14 · GoleakOptions; testutil/temp.go:27 · TempFile].

## Completeness

- Total files in module: `53` (`53` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `53 / 53` (`4,025 / 4,025` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `testutil/archive.go` | TEST | FULL | 100 | 100 | In-memory tar/zip creation and reading helpers |
| `testutil/cache.go` | TEST | FULL | 25 | 25 | `PersistentCacheDir` under `$HOME/.cache/coderv2-test` |
| `testutil/certificate.go` | TEST | FULL | 53 | 53 | Ephemeral ECDSA P-256 self-signed TLS cert generator |
| `testutil/chan.go` | TEST | FULL | 97 | 97 | Context-bounded channel send/receive assertions |
| `testutil/ci.go` | TEST | FULL | 10 | 10 | `InCI()` environment check |
| `testutil/ctx.go` | TEST | FULL | 13 | 13 | `Context(t, dur)` with `t.Cleanup(cancel)` |
| `testutil/duration.go` | TEST | FULL | 22 | 22 | Standard `Wait*` and `Interval*` duration constants |
| `testutil/enable_timing.go` | TEST | FULL | 8 | 8 | `//go:build timing` flag enabler |
| `testutil/eventually.go` | TEST | FULL | 56 | 56 | Context-aware `Eventually` polling helper |
| `testutil/eventually_test.go` | TEST | FULL | 43 | 43 | `TestMain` (`goleak`) and `TestEventually` |
| `testutil/expecter/expecter.go` | TEST | FULL | 389 | 389 | Interactive CLI/SSH stream `Expecter` |
| `testutil/expecter/stdbuf.go` | TEST | FULL | 119 | 119 | Thread-safe blocking byte buffer for `Expecter` |
| `testutil/expecter/stdbuf_internal_test.go` | TEST | FULL | 37 | 37 | `TestStdbuf` |
| `testutil/export_test.go` | TEST | FULL | 7 | 7 | Exports `WatchMemory`, `WriteHeapProfile`, `WriteHeapProfiles` |
| `testutil/fake_sink.go` | TEST | FULL | 88 | 88 | Thread-safe `slog.Sink` capturing entries |
| `testutil/fake_sink_internal_test.go` | TEST | FULL | 39 | 39 | Tests `FakeSink` cleanup lock behavior |
| `testutil/fake_sink_test.go` | TEST | FULL | 170 | 170 | Unit and concurrency tests for `FakeSink` |
| `testutil/faker.go` | TEST | FULL | 67 | 67 | `Fake[T]` struct zero-field populator via `gofakeit` |
| `testutil/faker_test.go` | TEST | FULL | 71 | 71 | Tests `Fake` on simple, nested, and DB structs |
| `testutil/go.go` | TEST | FULL | 23 | 23 | `Go(t, fn)` tracked goroutine launcher |
| `testutil/goleak.go` | TEST | FULL | 28 | 28 | Shared `GoleakOptions` ignore list |
| `testutil/http.go` | TEST | FULL | 48 | 48 | `RoundTripperFunc` and `RequireEventuallyResponseOK` |
| `testutil/http_server.go` | TEST | FULL | 25 | 25 | `NewHTTPTestServer` with keep-alives disabled by default |
| `testutil/http_server_test.go` | TEST | FULL | 65 | 65 | Tests `NewHTTPTestServer` keep-alive defaults and overrides |
| `testutil/json.go` | TEST | FULL | 27 | 27 | `RequireJSONEq` using `cmp.Diff` |
| `testutil/logger.go` | TEST | FULL | 84 | 84 | `Logger`, `IgnoreLoggedError`, `NewTestLogWriter` |
| `testutil/memguard.go` | TEST | FULL | 159 | 159 | Process memory guard writing heap pprofs before panic |
| `testutil/memguard_test.go` | TEST | FULL | 213 | 213 | Unit and subprocess tests for memory guard |
| `testutil/names.go` | TEST | FULL | 21 | 21 | `GetRandomName` and `GetRandomNameHyphenated` |
| `testutil/net.go` | TEST | FULL | 105 | 105 | `InProcNet` in-memory `net.Listener`/`net.Pipe` network |
| `testutil/oauth2.go` | TEST | FULL | 68 | 68 | Mock `OAuth2Config` and `OAuth2TokenSource` |
| `testutil/port.go` | TEST | FULL | 46 | 46 | `RandomPort` and `RandomPortNoListen` |
| `testutil/prometheus.go` | TEST | FULL | 94 | 94 | Prometheus metric family inspection helpers |
| `testutil/pty.go` | TEST | FULL | 100 | 100 | `TerminalReader` wrapping `vt10x` 80x80 terminal emulator |
| `testutil/race.go` | TEST | FULL | 10 | 10 | `RaceEnabled()` accessor |
| `testutil/race_off.go` | TEST | FULL | 7 | 7 | `//go:build !race` constant |
| `testutil/race_on.go` | TEST | FULL | 7 | 7 | `//go:build race` constant |
| `testutil/rand.go` | TEST | FULL | 34 | 34 | `MustRandString` and `RandomIPv6` |
| `testutil/reflect.go` | TEST | FULL | 143 | 143 | `PopulateStruct` deterministic reflection populator |
| `testutil/retry.go` | TEST | FULL | 241 | 241 | `RunRetry` wrapper with `fakeT` `testing.TB` |
| `testutil/rwconn.go` | TEST | FULL | 36 | 36 | `ReaderWriterConn` adapting `io.Reader`/`io.Writer` to `net.Conn` |
| `testutil/stall.go` | TEST | FULL | 57 | 57 | `StartStallDetector` ticker gap reporter |
| `testutil/stall_test.go` | TEST | FULL | 24 | 24 | Tests `StartStallDetector` clean stop |
| `testutil/temp.go` | TEST | FULL | 73 | 73 | `TempFile`, `CreateTemp`, `TempDirResolved` |
| `testutil/terraform_cache.go` | TEST | FULL | 222 | 222 | `linux || darwin` Terraform provider mirror cache |
| `testutil/terraform_cache_windows.go` | TEST | FULL | 17 | 17 | Windows no-op `CacheTFProviders` |
| `testutil/timing.go` | TEST | FULL | 20 | 20 | `SkipIfNotTiming` |
| `testutil/unixsocket.go` | TEST | FULL | 49 | 49 | `TempDirUnixSocket` and `AgentSocketPath` |
| `testutil/url.go` | TEST | FULL | 14 | 14 | `MustURL` |
| `testutil/wait_buffer.go` | TEST | FULL | 117 | 117 | Thread-safe `WaitBuffer` output matcher |
| `testutil/wait_buffer_test.go` | TEST | FULL | 271 | 271 | Unit and concurrency tests for `WaitBuffer` |
| `testutil/websocket.go` | TEST | FULL | 101 | 101 | `InMemWebsocketRoundTripper` over `net.Pipe` |
| `testutil/writer.go` | TEST | FULL | 62 | 62 | `Writer` CRLF line writer for CLI/SSH tests |
