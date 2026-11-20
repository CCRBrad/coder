# Agent Module Deep Read - Shard 5 of 6

- **Module:** `agent` (Shard 5 of 6, Batch 19D)
- **Source Pin:** `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d`
- **Coverage:** 75 FULL files, 15,958 lines read (100% of manifest)

## Shard Summary

Shard 5 spans core workspace-agent subsystems and supporting libraries across 10 functional areas:

1. **Agent Diagnostics, Telemetry, and Transport Utilities (`agent/`):**
   - `debuglogs.go` serves active and lumberjack-rotated agent logs over HTTP with Go `os.OpenRoot` symlink confinement, a 10 MiB active cap, a 100 MiB combined cap, and a 5-minute response write deadline [E: agent/debuglogs.go:L20-L124 · HandleHTTPDebugLogs].
   - `health.go` exposes tailnet netcheck and host network interface health reports via `HandleNetcheck` [E: agent/health.go:L12-L31 · HandleNetcheck].
   - `metrics.go` collects Tailscale `clientmetric` gauges/counters (filtering ignored families like `dns_*`, `tstun_*`) plus agent Prometheus metrics (`connectionsTotal`, `reconnectingPTYErrors`, `startupScriptSeconds`, `currentConnections`) [E: agent/metrics.go:L16-L152 · collectMetrics].
   - `stats.go` bridges Tailnet connection stats callbacks (`maxConns=2048`) to `UpdateStats` DRPC with accumulation across unreported intervals and server-driven report intervals [E: agent/stats.go:L48-L147 · statsReporter.reportLoop].
   - `ports_supported.go` / `ports_unsupported.go` scan listening IPv4 and IPv6 TCP ports via `go-netstat` with caching on `linux` and `windows && amd64`, returning an empty slice on other platforms [E: agent/ports_supported.go:L22-L88 · osListeningPortsGetter.GetListeningPorts] [E: agent/ports_unsupported.go:L15-L20 · osListeningPortsGetter.GetListeningPorts].
   - `upgrade.go` implements HTTP `Upgrade: tcp` (`101 Switching Protocols`) via `http.Hijacker` on `/api/v0/tcp/{port}`, carrying W3C `baggage` `client_session_id` into SSH and ReconnectingPTY listeners [E: agent/upgrade.go:L67-L160 · httpUpgrader.handler].
   - `mcpcatalog.go` converts `agentmcp.ServerStatus` entries into `agentcontext.MCPServerStatus` snapshots to avoid package coupling [E: agent/mcpcatalog.go:L12-L36 · mcpCatalogToContext].
   - `connreporter_internal_test.go` and `write_secret_files_internal_test.go` verify connection reporting buffering/flushing and secret file materialization semantics [E: agent/connreporter_internal_test.go:L16-L189 · TestConnectionReporter] [E: agent/write_secret_files_internal_test.go:L14-L185 · TestWriteSecretFiles].

2. **In-Memory Fuzzy File Finder (`agent/filefinder/`):**
   - Append-only trigram and 1/2-byte basename-prefix inverted index with atomic immutable snapshots (`Index`, `Snapshot`, `Engine`), multi-signal relevance scoring (`scorePath`), and `fsnotify`-backed batched filesystem watching (`fsWatcher`) [E: agent/filefinder/delta.go:L23-L125 · Index] [E: agent/filefinder/engine.go:L37-L364 · Engine] [E: agent/filefinder/query.go:L96-L279 · searchSnapshot] [E: agent/filefinder/watcher_fs.go:L38-L213 · fsWatcher].

3. **Immortal Streams Backed Pipe (`agent/immortalstreams/backedpipe/`):**
   - Bidirectional byte stream (`BackedPipe`) coordinating `BackedReader`, `BackedWriter`, and a fixed-capacity `ringBuffer` (default 64 MiB) with generation-tracked reconnection, singleflight `ForceReconnect`, and sequence-number replay [E: agent/immortalstreams/backedpipe/backed_pipe.go:L68-L367 · BackedPipe] [E: agent/immortalstreams/backedpipe/backed_reader.go:L11-L166 · BackedReader] [E: agent/immortalstreams/backedpipe/backed_writer.go:L22-L243 · BackedWriter] [E: agent/immortalstreams/backedpipe/ring_buffer.go:L7-L129 · ringBuffer].

4. **Agent DRPC Protocol and Resource Monitor (`agent/proto/`, `agent/proto/resourcesmonitor/`):**
   - `agent.proto` defines the 19-RPC `coder.agent.v2.Agent` DRPC service (manifest, lifecycle, stats, app health/status, logs, scripts with dependencies, subagents, boundary logs, resource monitoring, connection reporting, workspace context state, ACP harness metadata) [E: agent/proto/agent.proto:L714-L734 · Agent].
   - `agent_drpc_old.go` and `version.go` track API evolution from v2.0 through v2.15 tied to `tailnet/proto.CurrentVersion` [E: agent/proto/agent_drpc_old.go:L12-L131 · DRPCAgentClient215] [E: agent/proto/version.go:L7-L10 · CurrentVersion].
   - `resourcesmonitor` polls container/host memory and disk usage via `clistat` on a `quartz.Clock` ticker into a fixed FIFO queue and pushes sliding windows over DRPC [E: agent/proto/resourcesmonitor/fetcher.go:L36-L81 · fetcher.FetchMemory] [E: agent/proto/resourcesmonitor/resources_monitor.go:L37-L93 · monitor.Start].

5. **PID 1 Zombie Reaper (`agent/reaper/`):**
   - Linux PID 1 helper (`IsInitProcess`, `ForkReap`) that starts `hashicorp/go-reap`, fork-execs the real agent child in a new session (`Setsid: true`), forwards configured signals, and translates `Wait4` exit/signal status into Unix exit codes (`128+sig`); stubbed on non-Linux [E: agent/reaper/reaper_unix.go:L18-L124 · ForkReap] [E: agent/reaper/reaper_stub.go:L6-L12 · ForkReap].

6. **Reconnecting PTY Server and Backends (`agent/reconnectingpty/`):**
   - Multiplexes web-terminal connections over length-prefixed JSON init (`AgentReconnectingPTYInit`) into either a GNU `screen`-backed PTY (default on Linux when `screen` is in PATH) or a 64 KiB `circbuf` fallback, with UTF-8 locale normalization and optional Docker container exec via `ExperimentalContainers` [E: agent/reconnectingpty/reconnectingpty.go:L36-L155 · New] [E: agent/reconnectingpty/server.go:L63-L290 · Server.handleConn] [E: agent/reconnectingpty/screen.go:L64-L408 · screenReconnectingPTY] [E: agent/reconnectingpty/buffered.go:L42-L241 · bufferedReconnectingPTY].

7. **Dependency Graph and Conditional Unit Manager (`agent/unit/`):**
   - Generic thread-safe DAG (`Graph[EdgeType, VertexType]` over `gonum`) with cycle detection and DOT export, backing `Manager` for both exact-status dependencies (`coder exp sync`) and outcome-aware conditional dependencies (`RequirementSuccess` / `RequirementCompletion`, `Evaluate`, `WaitForDecision`) used by declarative script ordering [E: agent/unit/graph.go:L21-L174 · Graph] [E: agent/unit/manager.go:L88-L320 · Manager] [E: agent/unit/conditional.go:L22-L294 · Manager.WaitForDecision].

8. **User Shell and Working Directory Resolution (`agent/usershell/`):**
   - Cross-platform `EnvInfoer` abstraction (`SystemEnvInfo`) that strips `GOTRACEBACK=none`, resolves working directories with home fallback, and looks up login shells via `dscl` (darwin), `/etc/passwd` (Unix), or `pwsh.exe`/`powershell.exe`/`cmd.exe` (Windows) [E: agent/usershell/usershell.go:L35-L92 · SystemEnvInfo] [E: agent/usershell/usershell_darwin.go:L15-L31 · get] [E: agent/usershell/usershell_other.go:L16-L36 · get] [E: agent/usershell/usershell_windows.go:L8-L18 · get].

9. **Agent ACP Local HTTP/WebSocket API (`agent/x/agentacp/`):**
   - Exposes `/api/v0/acp` harness catalog, session creation, transcript reads, message submission, interrupts, and WebSocket event streaming with strict JSON decoding (`DisallowUnknownFields`, `MaxBytesReader`) and redacted diagnostics; ACP client auto-approves permission requests [E: agent/x/agentacp/api.go:L62-L312 · API.Routes] [E: agent/x/agentacp/client.go:L17-L57 · client.RequestPermission].

---

## Key Architecture, Reliability, Bug, and Security Findings

### Critical and High Findings (Bugs, Panics, Leaks, Deadlocks)

1. **Nil-pointer dereference panic in screen reconnecting PTY error path (BUG/CRASH):**
   In `screenReconnectingPTY.doAttach`, when `conn.Write(part)` returns an error, line 300 calls `errors.Unwrap(err).Error()` without checking whether `errors.Unwrap(err)` is `nil` [E: agent/reconnectingpty/screen.go:L297-L305 · screenReconnectingPTY.doAttach]. Any non-wrapped `net.Conn` write error panics the agent process.

2. **Goroutine leak per reconnecting PTY session in `Server.handleConn` (BUG/LEAK):**
   `handleConn` creates `done := make(chan struct{})` and spawns a goroutine waiting on `<-done` or `<-ctx.Done()` to call `rpty.Close(ctx.Err())`, but `done` is never closed anywhere when `rpty.Wait()` finishes [E: agent/reconnectingpty/server.go:L272-L284 · Server.handleConn]. Every web terminal session leaks a goroutine until agent shutdown.

3. **Short-read corruption bug in ReconnectingPTY framing (BUG):**
   `Server.handleConn` reads the 2-byte length prefix and the JSON init payload using single `conn.Read(rawLen)` and `conn.Read(data)` calls instead of `io.ReadFull` [E: agent/reconnectingpty/server.go:L178-L194 · Server.handleConn]. Over TCP/tailnet/yamux streams, fragmented frames produce truncated buffers and spurious JSON unmarshal failures.

4. **Deadlock and connection leak in `BackedPipe` (`Close` vs `reconnectLocked`) (BUG/CONCURRENCY):**
   - `BackedPipe.Close()` acquires `bp.mu.Lock()` before calling `bp.cancel()`, while `reconnectLocked()` holds `bp.mu.Lock()` across the blocking `bp.reconnector.Reconnect(bp.ctx, readerSeqNum)` call [E: agent/immortalstreams/backedpipe/backed_pipe.go:L159-L169 · BackedPipe.Close] [E: agent/immortalstreams/backedpipe/backed_pipe.go:L210-L256 · BackedPipe.reconnectLocked]. Thus `Close()` cannot cancel an in-flight reconnect as its comments claim; it blocks until the reconnector returns on its own.
   - If `bp.writer.Reconnect` fails after `newR <- conn` has already handed `conn` to `bp.reader`, `bp.conn` remains `nil`, `conn` is never closed, `bp.state` reverts to `disconnected`, and `bp.reader` continues reading from an orphaned connection [E: agent/immortalstreams/backedpipe/backed_pipe.go:L259-L269 · BackedPipe.reconnectLocked].

5. **Upfront 64 MiB allocation per `BackedPipe` (RESOURCE/MEMORY):**
   `DefaultBufferSize` is `64 * 1024 * 1024` bytes and `newRingBuffer` eagerly executes `make([]byte, capacity)` on creation [E: agent/immortalstreams/backedpipe/backed_pipe.go:L43-L46 · DefaultBufferSize] [E: agent/immortalstreams/backedpipe/ring_buffer.go:L15-L23 · newRingBuffer]. Each active pipe immediately reserves 64 MiB of heap regardless of traffic volume.

6. **Deadlock and silent event loss in `filefinder.fsWatcher` (BUG):**
   - If `ctx` cancels while `fsWatcher.Start` blocks sending `initEvents`, `Start` returns without launching `go fw.loop(ctx)`, leaving `fw.done` unclosed so a subsequent `fsWatcher.Close()` deadlocks forever on `<-fw.done` [E: agent/filefinder/watcher_fs.go:L62-L86 · fsWatcher.Start].
   - Within the 50 ms batch window, `addToBatch` deduplicates solely by `ev.Path` without considering `ev.Op`, silently dropping create-then-remove or remove-then-create transitions within 50 ms [E: agent/filefinder/watcher_fs.go:L114-L124 · fsWatcher.loop].
   - Full `fw.events` channel drops batches with only a warning and no index rebuild trigger [E: agent/filefinder/watcher_fs.go:L97-L106 · fsWatcher.loop].

7. **Unbounded memory growth and path case loss in `filefinder.Index` (DESIGN/BUG):**
   - `Index.Add` and `Index.Remove` tombstone old doc IDs in `deleted` without compacting `docs`, `byGram`, `byPrefix1`, or `byPrefix2`; long-lived workspaces accumulate stale postings until `Rebuild` is explicitly invoked [E: agent/filefinder/delta.go:L52-L87 · Index.Add].
   - `Index.Add` lowercases stored paths via `normalizePathBytes`, causing `Result.Path` to return lowercased paths on case-sensitive Linux filesystems; multi-root `Engine.Search` also merges relative paths without root identifiers [E: agent/filefinder/delta.go:L52-L63 · Index.Add] [E: agent/filefinder/engine.go:L210-L215 · Engine.Search].

### Security and Operational Findings

8. **ACP client auto-approves all harness permission prompts (SEC/AUTHZ):**
   `agentacp.client.RequestPermission` unconditionally selects `PermissionOptionKindAllowAlways` (falling back to `AllowOnce`) for every permission request from an ACP harness whenever `ctx` is not canceled [E: agent/x/agentacp/client.go:L17-L29 · client.RequestPermission]. Host FS and terminal callbacks are disabled (`MethodNotFound`), so confinement relies entirely on the workspace/boundary layer.

9. **Shared `/tmp/coder-screen/config` path in `screenReconnectingPTY` (SEC/RACE):**
   `newScreen` writes its screen config to a fixed global path `filepath.Join(os.TempDir(), "coder-screen", "config")` without user-UID or per-session scoping [E: agent/reconnectingpty/screen.go:L123-L134 · newScreen]. Concurrent sessions race on the same file, and on shared hosts another user could pre-create `/tmp/coder-screen` to tamper with screen behavior.

10. **Pre-existing secret file permissions preserved on overwrite (SEC):**
    `TestWriteSecretFiles/OverwritesExisting` explicitly codifies that overwriting a pre-existing file with a workspace secret preserves its existing mode (e.g., `0644`), whereas newly created files receive `0600` under `0700` dirs [E: agent/write_secret_files_internal_test.go:L31-L60 · TestWriteSecretFiles] [E: agent/write_secret_files_internal_test.go:L115-L137 · TestWriteSecretFiles]. If a template pre-creates a world-readable placeholder, injecting a secret into it leaves the secret world-readable.

11. **Positive security controls observed:**
    - `HandleHTTPDebugLogs` uses Go `os.OpenRoot(a.logDir)` and `info.Mode().IsRegular()` to block symlink escapes outside the log directory [E: agent/debuglogs.go:L46-L54 · HandleHTTPDebugLogs] [E: agent/debuglogs.go:L190-L192 · rotatedAgentLogFiles].
    - `agent.proto` intentionally keeps `MCPConfigBody` empty so `.mcp.json` environment secrets never leave the workspace agent [E: agent/proto/agent.proto:L670-L675 · MCPConfigBody].
    - `agentacp.readRequest` enforces `http.MaxBytesReader`, `DisallowUnknownFields`, single-JSON-value validation, and bounded error responses that omit secret prompt/config values [E: agent/x/agentacp/api.go:L138-L190 · readRequest] [E: agent/x/agentacp/api_internal_test.go:L172-L178 · TestReadRequest].
    - `usershell_darwin.go` validates `filepath.IsLocal(username)` before invoking `dscl` [E: agent/usershell/usershell_darwin.go:L18-L22 · get].

### Medium and Low Operational / Edge-Case Findings

12. **Transient stats loss on RPC failure in `statsReporter`:**
    `statsReporter.reportLoop` sets `s.unreported = false` before calling `s.reportLocked`; if `UpdateStats` returns an error, accumulated `s.networkStats` are discarded instead of retained for the next retry [E: agent/stats.go:L121-L125 · statsReporter.reportLoop].
13. **Panic risks on edge inputs:**
    - `agent/metrics.go:asMetricType` panics on unknown Tailscale `clientmetric.Type` [E: agent/metrics.go:L143-L152 · asMetricType].
    - `resourcesmonitor.Queue.Push` panics with slice-bounds out of range if `size == 0` (`q.items[1:]`) [E: agent/proto/resourcesmonitor/queue.go:L43-L49 · Queue.Push].
14. **Blocking lock during PTY fan-out in `bufferedReconnectingPTY`:**
    `newBuffered` holds `rpty.state.cond.L.Lock()` while calling `conn.Write(part)` for every attached connection, allowing one slow client to stall all other viewers and PTY reads [E: agent/reconnectingpty/buffered.go:L99-L119 · newBuffered].
15. **Reaper signal goroutine and `Wait4` race without `ReapLock`:**
    `startSignalForwarding` never exits or stops signal notification after `Wait4` finishes, and `ForkReap` launches `go reap.ReapChildren` before `ForkExec`/`Wait4`, which can race with `Wait4` unless callers coordinate via `WithReapLock` [E: agent/reaper/reaper_unix.go:L26-L109 · ForkReap].
16. **Minor `unit.Manager` and `httpUpgrader` edge cases:**
    - `unit.Manager.Register` does not recalculate readiness for dependents that previously registered a `StatusPending` edge on an unregistered unit [E: agent/unit/manager.go:L118-L138 · Manager.Register].
    - `httpUpgrader.handler` does not select on `r.Context().Done()` while waiting up to 30 seconds on `listener.conn <- uconn`, and `API.stream` does not tie `watchCtx` to `r.Context()` before `websocket.Accept` [E: agent/upgrade.go:L149-L160 · httpUpgrader.handler] [E: agent/x/agentacp/api.go:L233-L254 · API.stream].

---

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `agent/connreporter_internal_test.go` | 204 | 204 | TEST | FULL | Unit tests for `connectionReporter` connect/disconnect event fields, IP parsing, channel overflow dropping, and `waitUntilReported` blocking/cancellation. |
| `agent/debuglogs.go` | 203 | 203 | SOURCE | FULL | HTTP handler `HandleHTTPDebugLogs` streaming active and lumberjack-rotated agent logs with `os.OpenRoot` confinement, size caps (10/100 MiB), and 5m write deadline. |
| `agent/debuglogs_internal_test.go` | 103 | 103 | TEST | FULL | Tests active log capping, 500 error handling when opening active log fails (unix socket fixture), and literal logDir reading with glob characters. |
| `agent/filefinder/bench_test.go` | 314 | 314 | TEST | FULL | Benchmarks for index build (1K-100K files), search by query type/scale, concurrent reads, delta updates, and memory allocation per file. |
| `agent/filefinder/delta.go` | 125 | 125 | SOURCE | FULL | Append-only in-memory `Index` (trigrams, 1/2-byte basename prefixes, path map, tombstones) and zero-copy-slice immutable `Snapshot`. |
| `agent/filefinder/delta_test.go` | 120 | 120 | TEST | FULL | Tests for `Index` Add, Has, Remove, overwrite tombstoning, snapshot isolation, trigram/prefix population, and case-insensitive normalization. |
| `agent/filefinder/engine.go` | 364 | 364 | SOURCE | FULL | Thread-safe `Engine` managing multiple watched roots, background event forwarding/application, atomic snapshot publishing, `Search`, `Rebuild`, and `Close`. |
| `agent/filefinder/engine_test.go` | 233 | 233 | TEST | FULL | Integration tests for `Engine` search, fuzzy match, live watcher create/delete updates, multi-root search, idempotency, root removal, rebuild, and close. |
| `agent/filefinder/export_test.go` | 85 | 85 | TEST | FULL | Test-only export bridge exposing internal `filefinder` helpers, types, and snapshot builders to `filefinder_test`. |
| `agent/filefinder/query.go` | 299 | 299 | SOURCE | FULL | Query planner (`newQueryPlan`), short-prefix/trigram/fuzzy-fallback snapshot candidate retrieval, sorted posting intersection, and min-heap top-K `mergeAndScore`. |
| `agent/filefinder/query_test.go` | 343 | 343 | TEST | FULL | Unit tests for query planning, trigram/short/fuzzy snapshot search, deleted doc exclusion, sorted list intersections, and top-K scoring order. |
| `agent/filefinder/text.go` | 288 | 288 | SOURCE | FULL | ASCII normalization, trigram/basename/segment/prefix extraction, subsequence/boundary/contiguous-run matchers, and weighted `scorePath` function. |
| `agent/filefinder/text_test.go` | 388 | 388 | TEST | FULL | Unit tests and benchmark for query/path normalization, trigrams, basenames, segments, prefixes, subsequence/contiguous/boundary matching, and scoring invariants. |
| `agent/filefinder/watcher_fs.go` | 213 | 213 | SOURCE | FULL | `fsnotify`-based recursive directory watcher skipping build/VCS dirs, batching events over a 50 ms window, and translating ops to `FSEvent`. |
| `agent/health.go` | 31 | 31 | SOURCE | FULL | `HandleNetcheck` HTTP handler returning Tailnet `NetInfo` and host interface reports as `healthsdk.AgentNetcheckReport`. |
| `agent/immortalstreams/backedpipe/backed_pipe.go` | 367 | 367 | SOURCE | FULL | `BackedPipe` bidirectional reconnecting stream state machine coordinating `BackedReader`, `BackedWriter`, generation-filtered error events, and singleflight `ForceReconnect`. |
| `agent/immortalstreams/backedpipe/backed_pipe_test.go` | 987 | 987 | TEST | FULL | Comprehensive tests and benchmarks for `BackedPipe` connect, blocking I/O, automatic and forced reconnection, singleflight dedupe, EOF reconnect, and close. |
| `agent/immortalstreams/backedpipe/backed_reader.go` | 166 | 166 | SOURCE | FULL | `BackedReader` wrapping an unreliable `io.Reader` with byte sequence counting, condvar blocking while disconnected, channel-coordinated `Reconnect`, and error reporting. |
| `agent/immortalstreams/backedpipe/backed_reader_test.go` | 603 | 603 | TEST | FULL | Tests and benchmark for `BackedReader` sequence tracking, blocking reads, EOF/failure reconnection, partial reads, and close while blocked. |
| `agent/immortalstreams/backedpipe/backed_writer.go` | 243 | 243 | SOURCE | FULL | `BackedWriter` buffering outbound writes in a ring buffer for sequence-based replay on `Reconnect`, blocking callers across disconnects/partial writes. |
| `agent/immortalstreams/backedpipe/backed_writer_test.go` | 990 | 990 | TEST | FULL | Tests and benchmarks for `BackedWriter` blocking writes, partial-write handling, full/partial replay, buffer eviction errors, and concurrent write/reconnect/close. |
| `agent/immortalstreams/backedpipe/ring_buffer.go` | 129 | 129 | SOURCE | FULL | Fixed-size circular byte buffer (`ringBuffer`) supporting evicting writes and `ReadLast(n)` wrap-around copies. |
| `agent/immortalstreams/backedpipe/ring_buffer_internal_test.go` | 261 | 261 | TEST | FULL | Internal unit tests and benchmarks for `ringBuffer` overflow eviction, large writes, wrap-around, edge cases, and `goleak` verification. |
| `agent/mcpcatalog.go` | 36 | 36 | SOURCE | FULL | Adapter `mcpCatalogToContext` converting `agentmcp.ServerStatus` slices into `agentcontext.MCPServerStatus` snapshots. |
| `agent/metrics.go` | 152 | 152 | SOURCE | FULL | Agent Prometheus metrics registration (`newAgentMetrics`) and `collectMetrics` combining filtered Tailscale `clientmetric` values with Prometheus families. |
| `agent/ports_supported.go` | 88 | 88 | SOURCE | FULL | Linux and Windows/amd64 TCP IPv4+IPv6 listening port scanner (`osListeningPortsGetter`) using `go-netstat` with mutex-guarded TTL cache. |
| `agent/ports_supported_internal_test.go` | 75 | 75 | TEST | FULL | Tests verifying `osListeningPortsGetter` detects live IPv4 and IPv6 listening sockets and honors cache duration. |
| `agent/ports_unsupported.go` | 20 | 20 | SOURCE | FULL | Stub `osListeningPortsGetter` returning an empty listening-port slice on unsupported platforms (e.g., darwin, windows/arm64). |
| `agent/proto/agent.proto` | 760 | 760 | SOURCE | FULL | Protobuf schema for `coder.agent.v2.Agent` (19 RPCs) covering manifest, scripts/dependencies, secrets, stats, lifecycle, subagents, boundary logs, context state, and ACP harnesses. |
| `agent/proto/agent_drpc_old.go` | 131 | 131 | SOURCE | FULL | Versioned DRPC client compatibility interfaces `DRPCAgentClient20` through `DRPCAgentClient215` documenting per-minor-version RPC and field additions. |
| `agent/proto/compare.go` | 26 | 26 | SOURCE | FULL | `LabelsEqual` comparing two `Stats_Metric_Label` slices while treating empty-value labels as absent per Prometheus semantics. |
| `agent/proto/compare_test.go` | 76 | 76 | TEST | FULL | Symmetric unit tests for `LabelsEqual` covering equality, empty values, extra labels, and differing values. |
| `agent/proto/reporter.go` | 38 | 38 | SOURCE | FULL | `ConnectionReporter`/`DisconnectionReporter` interfaces, no-op implementations, and `ConnectEvent`/`DisconnectEvent` structs. |
| `agent/proto/resourcesmonitor/fetcher.go` | 81 | 81 | SOURCE | FULL | `Fetcher` wrapping `clistat` `Statter` to query container memory (with host total fallback when unlimited), host memory, and disk volume usage. |
| `agent/proto/resourcesmonitor/fetcher_test.go` | 108 | 108 | TEST | FULL | Unit tests for `FetchMemory` in containerized (limited and unlimited) and host modes. |
| `agent/proto/resourcesmonitor/queue.go` | 85 | 85 | SOURCE | FULL | Fixed-size FIFO `Queue` of resource `Datapoint` entries with protobuf conversion via `ItemsAsProto`. |
| `agent/proto/resourcesmonitor/queue_test.go` | 90 | 90 | TEST | FULL | Table-driven tests verifying FIFO eviction and `IsFull` behavior for `resourcesmonitor.Queue`. |
| `agent/proto/resourcesmonitor/resources_monitor.go` | 93 | 93 | SOURCE | FULL | `monitor` polling memory and enabled volumes on a `quartz.Clock` ticker and pushing full sliding windows via `PushResourcesMonitoringUsage`. |
| `agent/proto/resourcesmonitor/resources_monitor_test.go` | 234 | 234 | TEST | FULL | Mock-clock tests verifying sliding-window push counts and resilience when push, memory fetch, or volume fetch fails. |
| `agent/proto/script_test.go` | 78 | 78 | TEST | FULL | Protobuf round-trip test for script dependencies and wire-format backward-compatibility check for unordered scripts. |
| `agent/proto/version.go` | 10 | 10 | SOURCE | FULL | Exports `CurrentVersion` aliased to `tailnet/proto.CurrentVersion` for shared WebSocket API versioning. |
| `agent/reaper/doc.go` | 4 | 4 | SOURCE | FULL | Package documentation describing subprocess zombie reaping for the agent. |
| `agent/reaper/reaper.go` | 84 | 84 | SOURCE | FULL | Functional `Option` builders (`WithExecArgs`, `WithPIDCallback`, `WithCatchSignals`, `WithLogger`, `WithReaperStop`, `WithReaperStopped`, `WithReapLock`). |
| `agent/reaper/reaper_stub.go` | 12 | 12 | SOURCE | FULL | Non-Linux stub implementation where `IsInitProcess` returns false and `ForkReap` is a no-op. |
| `agent/reaper/reaper_test.go` | 214 | 214 | TEST | FULL | Linux subprocess-isolated tests (skipped in CI) verifying zombie reaping, exit/signal codes, and `SIGINT` forwarding. |
| `agent/reaper/reaper_unix.go` | 124 | 124 | SOURCE | FULL | Linux PID 1 check (`os.Getpid()==1`), `go-reap` launcher, `Setsid` `syscall.ForkExec`, signal forwarding, and `Wait4` exit status mapping. |
| `agent/reconnectingpty/buffered.go` | 241 | 241 | SOURCE | FULL | Fallback `bufferedReconnectingPTY` using a 64 KiB `circbuf.Buffer` to replay scrollback and multiplex PTY output across attached connections. |
| `agent/reconnectingpty/reconnectingpty.go` | 298 | 298 | SOURCE | FULL | `ReconnectingPTY` interface, backend selection (`screen` on Linux if available else `buffered`), UTF-8/TERM env injection, heartbeat timer, `ptyState`, and JSON input `readConnLoop`. |
| `agent/reconnectingpty/reconnectingpty_internal_test.go` | 98 | 98 | TEST | FULL | Unit tests verifying `withTerminalEnv` sets `TERM=xterm-256color` and preserves/normalizes UTF-8 `LC_CTYPE` precedence across `LC_ALL`/`LANG`. |
| `agent/reconnectingpty/screen.go` | 418 | 418 | SOURCE | FULL | GNU `screen`-backed `screenReconnectingPTY` writing `/tmp/coder-screen/config`, spawning `screen -UxRRqc`, polling `screen -X version`, and quitting on close. |
| `agent/reconnectingpty/server.go` | 316 | 316 | SOURCE | FULL | `Server` accepting reconnecting PTY connections, tracking Rx/Tx bytes and disconnect reports, decoding `AgentReconnectingPTYInit`, supporting optional Docker exec, and sharing PTYs by ID. |
| `agent/stats.go` | 147 | 147 | SOURCE | FULL | `statsReporter` installing Tailnet connstats callbacks, accumulating unreported traffic maps, and pushing `UpdateStats` at server-configured intervals. |
| `agent/stats_internal_test.go` | 223 | 223 | TEST | FULL | Internal unit tests verifying initial interval negotiation, stats accumulation while collecting, dynamic interval updates, and clean cancellation. |
| `agent/unit/conditional.go` | 294 | 294 | SOURCE | FULL | Outcome-aware conditional dependencies (`RequirementSuccess`, `RequirementCompletion`, `Outcome`, `Decision`, `AddConditionalDependency`, `UpdateOutcome`, `Evaluate`, `WaitForDecision`). |
| `agent/unit/conditional_test.go` | 659 | 659 | TEST | FULL | Exhaustive tests for conditional dependency validation, outcome transitions/terminality, requirement-by-outcome matrix, skip propagation, and 50-waiter concurrency. |
| `agent/unit/doc.go` | 17 | 17 | SOURCE | FULL | Package doc explaining status vs conditional graphs, `Manager` isolation boundaries, and per-graph cycle detection. |
| `agent/unit/graph.go` | 174 | 174 | SOURCE | FULL | Generic thread-safe directed `Graph[EdgeType, VertexType]` wrapping `gonum` `simple.DirectedGraph` with cycle checks (`topo.PathExistsIn`), forward/reverse adjacency, and DOT export. |
| `agent/unit/graph_test.go` | 439 | 439 | TEST | FULL | Golden-file DOT tests, concurrent read/write/cycle/ToDOT thread-safety tests, and mixed-operation benchmark for `unit.Graph`. |
| `agent/unit/manager.go` | 320 | 320 | SOURCE | FULL | `Manager` tracking unit registration, exact-status dependencies (`AddDependency`, `UpdateStatus`, `IsReady`, `GetAllDependencies`, `GetUnmetDependencies`), and DOT export. |
| `agent/unit/manager_test.go` | 743 | 743 | TEST | FULL | Unit tests for `Manager` validation, registration, unregistered dependencies, cycles, dependency updates, status chains, unmet dependencies, `IsReady`, and DOT export. |
| `agent/unit/testdata/Cycle.golden` | 8 | 8 | DATA_FIXTURE | FULL | Expected DOT output for `TestGraph/Cycle` (nodes 1, 2; edge 1 -> 2). |
| `agent/unit/testdata/ForwardAndReverseEdges.golden` | 10 | 10 | DATA_FIXTURE | FULL | Expected DOT output for `TestGraph/ForwardAndReverseEdges` (nodes 1-3; edges 1 -> 2, 1 -> 3). |
| `agent/unit/testdata/MultipleDependenciesSameStatus.golden` | 12 | 12 | DATA_FIXTURE | FULL | Expected DOT output for `TestGraph/MultipleDependenciesSameStatus` (nodes 1-4; edges 1 -> 2, 3, 4). |
| `agent/unit/testdata/SelfReference.golden` | 4 | 4 | DATA_FIXTURE | FULL | Expected DOT output for `TestGraph/SelfReference` (node 1 with no edges after self-edge rejection). |
| `agent/upgrade.go` | 160 | 160 | SOURCE | FULL | `httpUpgrader` and `httpUpgradeListener` upgrading HTTP requests on `/api/v0/tcp/{port}` to raw TCP connections preserving buffered bytes and `clientSessionID`. |
| `agent/upgrade_test.go` | 385 | 385 | TEST | FULL | End-to-end tests for TCP upgrade error cases and SSH/ReconnectingPTY upgrades validating W3C baggage `client_session_id`, stats, disconnect reports, and shutdown logs. |
| `agent/usershell/usershell.go` | 92 | 92 | SOURCE | FULL | `EnvInfoer` interface, `ResolveWorkingDirectory`, and `SystemEnvInfo` stripping `GOTRACEBACK=none` from inherited environment. |
| `agent/usershell/usershell_darwin.go` | 31 | 31 | SOURCE | FULL | macOS shell resolution validating `filepath.IsLocal(username)` before querying `dscl . -read /Users/<user> UserShell`, with `$SHELL` fallback. |
| `agent/usershell/usershell_other.go` | 36 | 36 | SOURCE | FULL | Unix shell resolution parsing `/etc/passwd` for `<username>:` and returning field 7, with `$SHELL` fallback. |
| `agent/usershell/usershell_test.go` | 153 | 153 | TEST | FULL | Tests for `SystemEnvInfo.Shell` fallback, `GOTRACEBACK=none` removal, and `ResolveWorkingDirectory` including symlink-to-dir and symlink-to-file cases. |
| `agent/usershell/usershell_windows.go` | 18 | 18 | SOURCE | FULL | Windows shell lookup preferring `pwsh.exe`, then `powershell.exe`, falling back to `cmd.exe`. |
| `agent/write_secret_files_internal_test.go` | 185 | 185 | TEST | FULL | Tests for `writeSecretFiles` covering absolute/tilde paths, 0600/0700 perms, missing home dir, env-only skips, existing-perm preservation, path collisions, and binary payloads. |
| `agent/x/agentacp/api.go` | 312 | 312 | SOURCE | FULL | Agent-local HTTP/WebSocket API (`/api/v0/acp`) for harness catalog, session CRUD/messages/interrupts, cursor replay, strict JSON decoding, write deadline middleware, and WS streaming. |
| `agent/x/agentacp/api_internal_test.go` | 427 | 427 | TEST | FULL | Internal tests for `readRequest` validation/redaction, write deadline extension across session recovery, stream replay, secret redaction in harness failures, and stream completion states. |
| `agent/x/agentacp/client.go` | 60 | 60 | SOURCE | FULL | ACP SDK `client` and `discoveryClient` auto-approving `RequestPermission` (`AllowAlways`/`AllowOnce`) while returning `MethodNotFound` for FS and terminal RPCs. |
