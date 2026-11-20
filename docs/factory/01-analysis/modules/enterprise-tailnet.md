# Module Dossier: `enterprise-tailnet`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `enterprise-tailnet`

## Purpose

Implements the enterprise high-availability PostgreSQL-backed Tailnet coordinator (`pgCoord`) for multi-replica `coderd` deployments, peer connection I/O (`connIO`), PubSub-driven mapping/tunnel/handshake distribution (`querier`, `binder`, `tunneler`, `handshaker`, `mapper`, `heartbeats`), the `/debug` HTML coordinator inspector (`ServeHTTPDebug`), and the workspace-proxy v2 multi-agent `ClientService` wrapper [E: enterprise/tailnet/pgcoord.go:100-278 · pgCoord; enterprise/tailnet/connio.go:21-305 · connIO; enterprise/tailnet/htmldebug.go:44-199 · pgCoord.ServeHTTPDebug; enterprise/tailnet/workspaceproxy.go:14-46 · ClientService].

## Public interface

- `package tailnet` (`github.com/coder/coder/v2/enterprise/tailnet`):
  - `const EventHeartbeats = "tailnet_coordinator_heartbeat"`, `const HeartbeatPeriod = 2 * time.Second`, `const MissedHeartbeats = 3`, `const CloseErrUnhealthy = "coordinator unhealthy"` [E: enterprise/tailnet/pgcoord.go:29-43 · CloseErrUnhealthy].
  - `func NewPGCoord(ctx, logger, ps, store) (agpl.Coordinator, error)` and `func NewTestPGCoord(ctx, logger, ps, store, clk) (agpl.Coordinator, error)` return a Postgres+PubSub-backed `agpl.Coordinator` implementing `Coordinate`, `Node`, `Close`, and `ServeHTTPDebug` [E: enterprise/tailnet/pgcoord.go:141-278 · NewPGCoord].
  - `type HTMLDebug struct`, `type HTMLPeer struct`, `type HTMLCoordinator struct`, `type HTMLTunnel struct`, `func (*pgCoord).ServeHTTPDebug(w, r)` [E: enterprise/tailnet/htmldebug.go:18-61 · pgCoord.ServeHTTPDebug].
  - `type ClientService struct`, `func NewClientService(options agpl.ClientServiceOptions) (*ClientService, error)`, `func (*ClientService).ServeMultiAgentClient(ctx, version, conn, id) error` (supports protocol major version `2` via `ServeConnV2`) [E: enterprise/tailnet/workspaceproxy.go:14-46 · ClientService.ServeMultiAgentClient].

## Internal structure and key flows

1. **Peer connection lifecycle (`connIO`, `pgCoord.Coordinate`)**:
   - `pgCoord.Coordinate` returns `CloseErrUnhealthy` immediately if `!c.querier.isHealthy()`, or spawns a `connIO` (`recvLoop` goroutine), registers it via `newConnections`, and watches `<-cIO.Done()` to notify `closeConnections` [E: enterprise/tailnet/pgcoord.go:246-278 · pgCoord.Coordinate].
   - `connIO.recvLoop` recovers panics into `agpl.CloseErrInternal`, validates requests via `agpl.ValidateCoordinateRequest`, authorizes via `c.auth.Authorize`, and routes `UpdateSelf` -> `bindings` (`NODE`), `AddTunnel`/`RemoveTunnel` -> `tunnels`, `ReadyForHandshake` (checking `c.getLatestMapping()`) -> `rfhs`, and `Disconnect` -> graceful withdrawal (`DISCONNECTED` binding + tunnel removal); ungraceful exits emit `LOST` binding only [E: enterprise/tailnet/connio.go:76-246 · connIO.recvLoop].
2. **Asynchronous DB persistence (`binder`, `tunneler`, `handshaker`, `workQ`)**:
   - `workQ[K]` coalesces duplicate keys (`bKey`, `tKey`, `uuid.UUID`, `mKey`) and serializes in-flight execution per key with `acquireBatch(maxBatchSize=50)` [E: enterprise/tailnet/pgcoord.go:1505-1594 · workQ].
   - `binder` (`10` workers) deduplicates identical `proto.Node` updates ignoring `AsOf` (`nodesEqual`), coalesces `LOST` with the last known node, upserts/deletes `tailnet_peers`, publishes `eventPeerUpdate`, and on shutdown marks all coordinator peers `TailnetStatusLost` within a 15s timeout [E: enterprise/tailnet/pgcoord.go:493-706 · binder].
   - `tunneler` (`10` workers) caches per-source tunnel maps (`dst == uuid.Nil` deletes all tunnels for `src`), upserts/deletes `tailnet_tunnels`, and publishes `eventTunnelUpdate` [E: enterprise/tailnet/pgcoord.go:292-480 · tunneler].
   - `handshaker` (`5` workers) publishes `"dst,src"` payloads on `eventReadyForHandshake` [E: enterprise/tailnet/handshaker.go:19-73 · handshaker].
3. **PubSub fan-out, mapping diffing & coordinator health (`querier`, `mapper`, `heartbeats`)**:
   - `heartbeats` upserts `tailnet_coordinators` and publishes `EventHeartbeats` every `2s` (`HeartbeatPeriod`), closes `firstHeartbeat` after the initial beat to unblock workers, tracks other coordinators' expiry (`MissedHeartbeats * HeartbeatPeriod = 6s`) using `quartz.Clock`, marks itself unhealthy after 3 consecutive DB heartbeat failures (recovering when beats succeed), and runs hourly DB cleanup (`CleanTailnetCoordinators`, `CleanTailnetLostPeers`, `CleanTailnetTunnels`) [E: enterprise/tailnet/pgcoord.go:1622-1879 · heartbeats].
   - `querier` subscribes to `eventPeerUpdate`, `eventTunnelUpdate`, and `eventReadyForHandshake`, handles `pubsub.ErrDroppedMessages` via `resyncPeerMappings()`, batches `GetTailnetTunnelPeerIDsBatch` (`peerUpdateWorker`) and `GetTailnetTunnelPeerBindingsBatch` (`mappingWorker`), and routes snapshots to per-peer `mapper`s (closing duplicate connections via `CoordinatorClose`) [E: enterprise/tailnet/pgcoord.go:881-1446 · querier].
   - `mapper` filters mappings via `heartbeats.filter` (marking peers from missing coordinators as `LOST`), selects the best mapping per peer (`NODE` beats `LOST`, newest `updatedAt` wins), diffs against `sent` (`new`, `found`, `lost`, `update`, `disconnected`), and pushes `Chunked()` updates to `connIO.Enqueue` [E: enterprise/tailnet/pgcoord.go:709-865 · mapper].
4. **HTML debug view & workspace proxy (`htmldebug.go`, `workspaceproxy.go`)**:
   - `ServeHTTPDebug` queries all coordinators, peers, and tunnels and renders an HTML table via `html/template` [E: enterprise/tailnet/htmldebug.go:44-199 · pgCoord.ServeHTTPDebug].
   - `ClientService.ServeMultiAgentClient` parses the API major version and delegates v2 clients to `agpl.ClientService.ServeConnV2` with `SingleTailnetCoordinateeAuth` [E: enterprise/tailnet/workspaceproxy.go:28-46 · ClientService.ServeMultiAgentClient].

## Dependencies

- Internal:
  - `apiversion`, `coderd/database`, `coderd/database/dbauthz`, `coderd/database/pubsub`, `coderd/rbac`, `coderd/rbac/policy`, `tailnet` (`agpl`), `tailnet/proto` [E: enterprise/tailnet/pgcoord.go:19-25 · pgCoord; enterprise/tailnet/workspaceproxy.go:10-11 · ClientService].
  - Test helpers: `coderd/database/dbmock`, `coderd/database/dbtestutil`, `tailnet/test` (`agpltest`), `testutil` [E: enterprise/tailnet/pgcoord_test.go:22-29 · TestPGCoordinatorSingle_ClientWithoutAgent].
- External:
  - `github.com/cenkalti/backoff/v4`, `github.com/google/uuid`, `github.com/coder/quartz`, `google.golang.org/protobuf/proto`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: enterprise/tailnet/pgcoord.go:13-26 · pgCoord].
  - Test deps: `go.uber.org/goleak`, `go.uber.org/mock/gomock`, `github.com/stretchr/testify/{assert,require}`, `google.golang.org/protobuf/types/known/timestamppb` [E: enterprise/tailnet/pgcoord_test.go:12-17 · TestMain; enterprise/tailnet/pgcoord_internal_test.go:14-19 · Test_nodesEqual].

## Data

- PostgreSQL tables accessed via `database.Store`: `tailnet_coordinators`, `tailnet_peers` (serialized `proto.Node` bytes + `TailnetStatus` `ok`/`lost`), and `tailnet_tunnels` (`coordinator_id`, `src_id`, `dst_id`) [E: enterprise/tailnet/pgcoord.go:424-630 · binder.writeOne; enterprise/tailnet/pgcoord_internal_test.go:223-243 · TestLostPeerCleanupQueries].
- PubSub topics: `tailnet_coordinator_heartbeat`, `tailnet_peer_update`, `tailnet_tunnel_update`, `tailnet_ready_for_handshake` [E: enterprise/tailnet/pgcoord.go:30-33 · EventHeartbeats].
- Static `pgCoordSubject` RBAC subject granting wildcard actions on `ResourceTailnetCoordinator` [E: enterprise/tailnet/pgcoord.go:123-137 · pgCoordSubject].

## Configuration

- Compile-time tuning constants: `HeartbeatPeriod = 2s`, `MissedHeartbeats = 3`, `numQuerierWorkers = 10`, `numBinderWorkers = 10`, `numTunnelerWorkers = 10`, `numHandshakerWorkers = 5`, `dbMaxBackoff = 10s`, `cleanupPeriod = 1h`, `maxBatchSize = 50` [E: enterprise/tailnet/pgcoord.go:34-41 · HeartbeatPeriod; enterprise/tailnet/pgcoord.go:1038 · maxBatchSize].

## Side effects

- Spawns background goroutines for `connIO`, `binder`, `tunneler`, `handshaker`, `querier`, `heartbeats`, and per-peer `mapper`s [E: enterprise/tailnet/pgcoord.go:170-189 · newPGCoordInternal].
- Continuously reads/writes PostgreSQL tailnet tables and publishes PubSub messages; `binder` updates all owned peers to `lost` on coordinator shutdown [E: enterprise/tailnet/pgcoord.go:548-560 · newBinder].

## Error handling and resilience

- Exponential backoff (`dbMaxBackoff = 10s`) on DB writes (`binder`, `tunneler`), DB reads (`querier`), and PubSub subscriptions [E: enterprise/tailnet/pgcoord.go:353-369 · tunneler.worker; enterprise/tailnet/pgcoord.go:1204-1268 · querier.subscribe].
- `connIO.recvLoop` and `mapper.run` recover panics, send `agpl.CloseErrInternal`, and cleanly withdraw bindings [E: enterprise/tailnet/connio.go:106-114 · connIO.recvLoop; enterprise/tailnet/pgcoord.go:746-755 · mapper.run].
- Marks coordinator unhealthy after 3 missed DB heartbeats, rejecting new connections and closing active connections with `CloseErrUnhealthy` without deleting `tailnet_peers` rows so other coordinators preserve `LOST` state [E: enterprise/tailnet/pgcoord.go:254-265 · pgCoord.Coordinate; enterprise/tailnet/pgcoord.go:1425-1440 · querier.unhealthyCloseAll; enterprise/tailnet/pgcoord.go:1833-1848 · heartbeats.sendBeat].

## Tests

- `connio_internal_test.go` (`89` lines): tests request validation before state mutation and `recvLoop` panic recovery [E: enterprise/tailnet/connio_internal_test.go:19-89 · TestConnIORecvLoopPanicAfterAuthorization].
- `mapper_internal_test.go` (`55` lines): tests `mapper.run` panic recovery [E: enterprise/tailnet/mapper_internal_test.go:15-55 · TestMapperPanic].
- `handshaker_test.go` (`41` lines), `requests_test.go` (`33` lines), `multiagent_test.go` (`332` lines), `pgcoord_internal_test.go` (`627` lines), and `pgcoord_test.go` (`1,010` lines) run `goleak.VerifyTestMain`, `agpltest` conformance suites, multi-coordinator failover, missed heartbeats, unhealthy disconnect/recovery, `workQ` batching, `nodesEqual`, `storeBinding`, SQL 24h cleanup, and HTML debug golden-file rendering (`testdata/debug.golden.html`) [E: enterprise/tailnet/pgcoord_test.go:33-939 · TestMain; enterprise/tailnet/pgcoord_internal_test.go:39-627 · Test_storeBinding; enterprise/tailnet/multiagent_test.go:24-332 · TestPGCoordinator_MultiAgent_TwoAgents].
- Note: `workspaceproxy.go` (`ServeMultiAgentClient`, `NewClientService`) and `pgCoord.ServeHTTPDebug` HTTP handler error paths have no direct unit tests in `enterprise/tailnet/`.

## Features implemented here

- Distributed multi-replica Tailnet coordination over PostgreSQL + PubSub, coordinator heartbeat health fencing, peer mapping diffing/chunking, ready-for-handshake signaling, HTML debug endpoint, and v2 workspace-proxy multi-agent client serving [E: enterprise/tailnet/pgcoord.go:100-1879 · pgCoord; enterprise/tailnet/htmldebug.go:44-61 · pgCoord.ServeHTTPDebug; enterprise/tailnet/workspaceproxy.go:20-46 · ClientService.ServeMultiAgentClient].

## Markers

- `//nolint:forcetypeassert` on `gProto.Clone(a).(*proto.Node)` [E: enterprise/tailnet/pgcoord.go:682-683 · nodesEqual].

## Findings

1. **`mapper.run` mutates `m.sent` before `connIO.Enqueue` succeeds, causing permanent state desync on `ErrWouldBlock`**: `bestToUpdate` updates `m.sent[k] = mpng` (line 847) and deletes disconnected entries (line 857) before `mapper.run` loops over `update.Chunked()` calling `m.c.Enqueue(chunk)`; if `Enqueue` returns `agpl.ErrWouldBlock` and `mapper.run` breaks (lines 774-779), future diffs treat the dropped update as already delivered [E: enterprise/tailnet/pgcoord.go:769-781 · mapper.run; enterprise/tailnet/pgcoord.go:841-858 · mapper.bestToUpdate; enterprise/tailnet/connio.go:264-279 · connIO.Enqueue].
2. **Untracked goroutines in `Coordinate`, `querier.updateAll`, `querier.unhealthyCloseAll`, and `heartbeats.subscribe`**: `Coordinate` (lines 272-275), `updateAll` (lines 1415-1419), `unhealthyCloseAll` (lines 1431-1437), and `heartbeats.subscribe` cleanup (lines 1713-1717) spawn goroutines not tracked by `querier.wg` or `heartbeats.wg`, allowing `pgCoord.Close()` to return while they are still running [E: enterprise/tailnet/pgcoord.go:272-275 · pgCoord.Coordinate; enterprise/tailnet/pgcoord.go:1415-1437 · querier.unhealthyCloseAll; enterprise/tailnet/pgcoord.go:1713-1717 · heartbeats.subscribe].
3. **Single corrupt `proto.Node` row aborts entire peer lookup/mapping batch**: `pgCoord.Node` returns `nil` immediately if any row in `GetTailnetPeers` fails `gProto.Unmarshal` (lines 204-207), and `mappingQuery` skips sending all mappings for a peer if any bound peer's node fails to unmarshal (lines 1151-1182) [E: enterprise/tailnet/pgcoord.go:201-207 · pgCoord.Node; enterprise/tailnet/pgcoord.go:1151-1182 · querier.bindingsToMappings].
4. **`connIO.handleRequest` skips remaining `ReadyForHandshake` entries after one unpeered destination**: When `slices.ContainsFunc` is false for one entry in `req.ReadyForHandshake`, line 233 returns `nil` immediately instead of `continue`, dropping valid subsequent destinations in the same request [E: enterprise/tailnet/connio.go:214-243 · connIO.handleRequest].
5. **`pgCoord.ServeHTTPDebug` writes `WriteHeader(500)` after `debugTempl.Execute` may have already started streaming**: On template execution error, line 57 calls `w.WriteHeader(http.StatusInternalServerError)` after `debugTempl.Execute(w, debug)` may have already flushed headers/partial HTML, and appends raw `err.Error()` to the body [E: enterprise/tailnet/htmldebug.go:53-60 · pgCoord.ServeHTTPDebug].
6. **`heartbeats.resetExpiryTimerWithLock` invokes `h.clock.Until` even when `h.coordinators` is empty**: Line 1770 calls `h.clock.Until(oldestTime.Add(...))` with zero-value `oldestTime` before checking `if len(h.coordinators) == 0 { return }` on line 1774 [E: enterprise/tailnet/pgcoord.go:1763-1776 · heartbeats.resetExpiryTimerWithLock].
7. **`NewPGCoord` blocks synchronously if initial PubSub subscription fails**: Both `querier.subscribe` (`<-subscribed`) and `heartbeats.subscribe` (synchronous `backoff.Retry` loop) block `newPGCoordInternal` indefinitely until PubSub subscriptions succeed or `ctx` is canceled [E: enterprise/tailnet/pgcoord.go:1200-1282 · querier.subscribe; enterprise/tailnet/pgcoord.go:1691-1718 · heartbeats.subscribe].
8. **Silent `ErrWouldBlock` drop on `READY_FOR_HANDSHAKE` and `O(n)` scan in `workQ.enqueue`**: `listenReadyForHandshake` discards `mpr.c.Enqueue` errors [E: enterprise/tailnet/pgcoord.go:1368-1373 · querier.listenReadyForHandshake], and `workQ.enqueue` scans `q.pending` linearly via `slices.Contains` [E: enterprise/tailnet/pgcoord.go:1530-1540 · workQ.enqueue].
9. **Test flaws in `pgcoord_internal_test.go` and `pgcoord_test.go`**: `assertEventuallyStatus` returns `true` when `GetTailnetPeers` returns 0 rows (`len(peers) == 0`) [E: enterprise/tailnet/pgcoord_test.go:943-957 · assertEventuallyStatus]; `TestPGCoordinatorPropogatedPeerContext` discards `testutil.TryReceive` [E: enterprise/tailnet/pgcoord_test.go:938 · TestPGCoordinatorPropogatedPeerContext]; `TestLostPeerCleanupQueries` ignores `sqlDB.Exec` errors [E: enterprise/tailnet/pgcoord_internal_test.go:223-243 · TestLostPeerCleanupQueries]; and `TestPGCoordinatorUnhealthy` uses `time.Sleep` [E: enterprise/tailnet/pgcoord_internal_test.go:435 · TestPGCoordinatorUnhealthy].

## Doc discrepancies

- `enterprise/tailnet/pgcoord.go:396` comment states `// retrieveBinding gets the latest tunnel for a key.` above `func (t *tunneler) retrieve(k tKey) tunnel` (copy-pasted from `binder.retrieveBinding`) [E: enterprise/tailnet/pgcoord.go:396-397 · tunneler.retrieve].
- `enterprise/tailnet/pgcoord_internal_test.go:242` comment states `// set the age of the tunnel to >24h` while the SQL query on line 243 updates `tailnet_peers`, not `tailnet_tunnels` [E: enterprise/tailnet/pgcoord_internal_test.go:242-243 · TestLostPeerCleanupQueries].
- `enterprise/tailnet/pgcoord_test.go:909-911` test and comment spell `"Propogated"` instead of `"Propagated"` [E: enterprise/tailnet/pgcoord_test.go:909-911 · TestPGCoordinatorPropogatedPeerContext].

## Completeness

- Total files in module: `13` (`13` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `13 / 13` (`4,766 / 4,766` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `enterprise/tailnet/connio.go` | SOURCE | FULL | 305 | 305 | `connIO` peer request/response loop, auth/validation, panic recovery |
| `enterprise/tailnet/connio_internal_test.go` | TEST | FULL | 89 | 89 | Request validation rejection and `recvLoop` panic recovery tests |
| `enterprise/tailnet/handshaker.go` | SOURCE | FULL | 73 | 73 | `handshaker` PubSub `readyForHandshake` workers |
| `enterprise/tailnet/handshaker_test.go` | TEST | FULL | 41 | 41 | `ReadyForHandshake` permission and delivery tests |
| `enterprise/tailnet/htmldebug.go` | SOURCE | FULL | 199 | 199 | `pgCoord.ServeHTTPDebug` HTML coordinator/peer/tunnel inspector |
| `enterprise/tailnet/mapper_internal_test.go` | TEST | FULL | 55 | 55 | `TestMapperPanic` verifying `CloseErrInternal` and binding withdrawal |
| `enterprise/tailnet/multiagent_test.go` | TEST | FULL | 332 | 332 | Multi-agent, multi-coordinator, and tunnel unsubscribe tests |
| `enterprise/tailnet/pgcoord.go` | SOURCE | FULL | 1879 | 1879 | `pgCoord`, `binder`, `tunneler`, `querier`, `mapper`, `workQ`, `heartbeats` |
| `enterprise/tailnet/pgcoord_internal_test.go` | TEST | FULL | 627 | 627 | Heartbeats, skew, 24h cleanup SQL, HTML golden, unhealthy, `workQ`, `storeBinding` tests |
| `enterprise/tailnet/pgcoord_test.go` | TEST | FULL | 1010 | 1010 | `goleak`, single/dual/multi coordinator, reconnect, IP validation, unhealthy tests |
| `enterprise/tailnet/requests_test.go` | TEST | FULL | 33 | 33 | Invalid coordinate request and panic conformance tests |
| `enterprise/tailnet/testdata/debug.golden.html` | DATA_FIXTURE | FULL | 77 | 77 | Golden HTML output for `TestDebugTemplate` |
| `enterprise/tailnet/workspaceproxy.go` | SOURCE | FULL | 46 | 46 | `ClientService.ServeMultiAgentClient` v2 wrapper |
