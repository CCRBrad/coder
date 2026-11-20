# Module Dossier: `vpn`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `vpn`

## Purpose

Implements the CoderVPN tunnel daemon, tailnet client connector (`Client`, `Conn`), and length-prefixed Protobuf IPC protocol (`vpn.proto`, `speaker`, `serdes`) between native OS VPN managers (Coder Desktop on macOS/Windows/Linux) and the Go WireGuard/Tailscale tunnel, handling OS TUN/router/DNS integration, workspace/agent peer updates, periodic latency/DERP probes, log forwarding, and system wake rebinds [E: vpn/client.go:29-218 · Client; vpn/tunnel.go:39-182 · Tunnel; vpn/speaker.go:62-376 · speaker; vpn/vpn.proto:1-300 · ManagerMessage].

## Public interface

- **Tailnet VPN Client (`vpn/client.go`)**:
  - `Conn` interface (`CurrentWorkspaceState`, `GetPeerDiagnostics`, `Ping`, `Node`, `DERPMap`, `Rebind`, `Close`) [E: vpn/client.go:29-37 · Conn].
  - `Client` interface, `NewClient()`, `Options` (`Headers`, `Logger`, `DNSConfigurator`, `Router`, `TUNDevice`, `WireguardMonitor`, `UpdateHandler`, `DERPTLSConfig`) [E: vpn/client.go:63-81 · Client].
- **Tunnel Daemon & Options (`vpn/tunnel.go`)**:
  - `Tunnel`, `TunnelOption`, `NewTunnel(ctx, logger, mgrConn, client, opts...)`, `NetworkStack`, `UseOSNetworkingStack()`, `UseAsLogger()`, `WithClock(clock)` [E: vpn/tunnel.go:39-207 · NewTunnel].
  - `(*Tunnel).ApplyNetworkSettings`, `(*Tunnel).LogEntry`, `(*Tunnel).Sync`, `(*Tunnel).Update` (via embedded `updater`) [E: vpn/tunnel.go:210-393 · Tunnel].
- **OS Networking Stack (`tun_darwin.go`, `tun_linux.go`, `tun_windows.go`, `dns.go`, `router.go`, `pipe.go`)**:
  - `GetNetworkingStack(t, req, logger)` (platform-specific builds for `darwin`, `linux`, `windows`) [E: vpn/tun_darwin.go:15-39 · GetNetworkingStack; vpn/tun_linux.go:18-45 · GetNetworkingStack; vpn/tun_windows.go:35-105 · GetNetworkingStack].
  - `NewDNSConfigurator(t)` (`dns.OSConfigurator`), `NewRouter(t)` (`router.Router`), `BidirectionalPipe` (`NewBidirectionalPipe(readFd, writeFd)`) [E: vpn/dns.go:5-36 · NewDNSConfigurator; vpn/router.go:10-35 · NewRouter; vpn/pipe.go:13-69 · BidirectionalPipe].
- **Protocol Framing, Handshake & Versioning (`vpn.proto`, `serdes.go`, `speaker.go`, `version.go`)**:
  - `MaxLength` (`16 MiB`), `SpeakerRole` (`"manager"`, `"tunnel"`), `(*TunnelMessage).EnsureRPC`, `(*ManagerMessage).EnsureRPC` [E: vpn/serdes.go:16 · MaxLength; vpn/speaker.go:16-59 · SpeakerRole].
  - `CurrentSupportedVersions` (`1.3`), `RPCVersion`, `ParseRPCVersion`, `RPCVersionList`, `ParseRPCVersionList` [E: vpn/version.go:13-153 · CurrentSupportedVersions].
  - Protobuf schema `vpn/vpn.proto` and generated `vpn/vpn.pb.go` (`STRUCTURED`, `3,269` lines): `ManagerMessage`, `TunnelMessage`, `ClientMessage`, `ServiceMessage`, `StartRequest`/`Response`, `StopRequest`/`Response`, `WakeRequest`/`Response`, `NetworkSettingsRequest`/`Response`, `PeerUpdate`, `GetPeerUpdate`, `Log`, `Status`, `StartProgress` [E: vpn/vpn.proto:20-300 · ManagerMessage].

## Internal structure and key flows

1. **Protocol Handshake & Framing (`speaker.go`, `serdes.go`, `version.go`)**:
   - `handshake` concurrently writes `codervpn <role> <versions>\n` and reads byte-by-byte up to `\n` (capped at `256` bytes), validating preamble, expected peer role, and highest compatible major/lowest minor `RPCVersion` [E: vpn/speaker.go:254-355 · handshake; vpn/version.go:70-153 · RPCVersionList.IsCompatibleWith].
   - `serdes` frames Protobuf messages with a 4-byte big-endian `uint32` length prefix (`<= MaxLength` 16 MiB) across `sendLoop` and `recvLoop`, closing `conn` idempotently on error/EOF [E: vpn/serdes.go:29-140 · serdes].
   - `speaker` multiplexes unary RPCs (`msg_id` / `response_to` correlation in `responseChans`) and inbound requests (`requests` channel) [E: vpn/speaker.go:147-251 · speaker].
2. **Tunnel Lifecycle & RPC Dispatch (`tunnel.go`)**:
   - `NewTunnel` initializes the `speaker`, `updater`, and starts `requestLoop()` and `netStatusLoop()` (`5s` ticker) [E: vpn/tunnel.go:60-101 · NewTunnel].
   - `requestLoop` dispatches `GetPeerUpdate`, `Start` (parsing URL/token/headers/`Coder-Desktop-Telemetry`, creating OS `NetworkStack`, calling `client.NewConn`), `Stop` (closing `conn`, canceling `updater.ctx`, closing `sendCh`), and `Wake` (debounced `5s` `conn.Rebind()`) [E: vpn/tunnel.go:103-297 · Tunnel.handleRPC; vpn/tunnel.go:573-595 · updater.rebind].
   - `netStatusLoop` fires every `5s`: `recordLatencies()` spawns per-agent `conn.Ping` goroutines (recording `pingDur`, `didP2p`, `preferredDerp`, `preferredDerpLatency`) and `sendAgentUpdate()` pushes `PeerUpdate` with `LastHandshake` (`GetPeerDiagnostics`) [E: vpn/tunnel.go:599-709 · updater.netStatusLoop].
   - `createPeerUpdateLocked` handles `tailnet.Snapshot` full-state updates by synthesizing `DeletedWorkspaces` and `DeletedAgents` via `processSnapshotUpdate` [E: vpn/tunnel.go:420-494 · updater.createPeerUpdateLocked; vpn/tunnel.go:716-749 · processSnapshotUpdate].
3. **Tailnet Client Connection (`client.go`)**:
   - `client.NewConn` queries `sdk.User("me")` and `AgentConnectionInfoGeneric`, configures `workspacesdk.NewWebsocketDialer` against `/api/v2/tailnet` with `WorkspaceUpdatesRequest` for `me.ID`, rewrites default DERP relay via `RewriteDERPMapDefaultRelay`, creates `tailnet.NewConn` on a random `CoderServicePrefix` `/128` IPv6 address, and runs `tailnet.Controller` with `TunnelSrcCoordController`, `BasicResumeTokenController`, `BasicDERPController`, and `TunnelAllWorkspaceUpdatesController` [E: vpn/client.go:96-218 · client.NewConn].
4. **Platform TUN/Router/DNS Stacks (`tun_*.go`, `dns.go`, `router.go`)**:
   - `darwin`: `unix.Dup`s `StartRequest.TunnelFileDescriptor`, sets non-blocking, wraps with `tun.CreateTUNFromFile`, and delegates routing/DNS back to the macOS manager over RPC via `NewRouter(t)` and `NewDNSConfigurator(t)` [E: vpn/tun_darwin.go:15-39 · GetNetworkingStack; vpn/dns.go:13-58 · dnsManager; vpn/router.go:24-131 · convertRouterConfig].
   - `linux`: creates `coder0` via `tstun.New`, `netmon.New`, `router.New`, and `dns.NewOSConfigurator` [E: vpn/tun_linux.go:18-45 · GetNetworkingStack].
   - `windows`: initializes COM (`wingoes/com`), sets `tun.WintunTunnelType = "Coder"` and static GUID `{0ed1515d-04a4-4c46-abae-11ad07cf0e6d}`, loads `wintun.dll` from application/system32 dirs, retries `tstun.New` up to `5m` logging `NetSetupSvc` state on `ERROR_DEVICE_NOT_AVAILABLE`, and creates Tailscale `router` and `dns` [E: vpn/tun_windows.go:35-130 · GetNetworkingStack].

## Dependencies

- Internal: `codersdk`, `codersdk/workspacesdk`, `tailnet`, `tailnet/proto`, `coderd/util/maps` (tests), `coderd/httpapi` (tests), `tailnet/tailnettest` (tests), `testutil` (tests) [E: vpn/client.go:21-24 · Client; vpn/client_test.go:20-26 · TestClient_WorkspaceUpdates; vpn/tunnel_internal_test.go:23-26 · setupTunnel].
- External: `cdr.dev/slog/v3`, `github.com/coder/quartz`, `github.com/coder/retry`, `github.com/coder/websocket`, `github.com/google/uuid`, `github.com/hashicorp/go-multierror`, `github.com/tailscale/wireguard-go/tun`, `golang.org/x/sys/{unix,windows}`, `golang.org/x/xerrors`, `golang.zx2c4.com/wintun`, `github.com/dblohm7/wingoes/com`, `google.golang.org/protobuf`, `tailscale.com/{ipn/ipnstate,net/dns,net/netmon,net/tstun,tailcfg,types/logger,util/dnsname,util/winutil,wgengine/router}` [E: vpn/client.go:11-26 · Client; vpn/pipe.go:7-8 · BidirectionalPipe; vpn/tun_windows.go:10-25 · GetNetworkingStack].

## Data

- In-memory state in `updater`: `agents map[uuid.UUID]agentWithPing` and `workspaces map[uuid.UUID]tailnet.Workspace` guarded by `u.mu` [E: vpn/tunnel.go:343-354 · updater].
- Wire protocol messages defined in `vpn/vpn.proto` (also generating C# namespace `Coder.Desktop.Vpn.Proto`) [E: vpn/vpn.proto:1-300 · ManagerMessage].

## Configuration

- Constants: `MaxLength = 16 MiB` (`serdes.go`), `netStatusInterval = 5s`, `wakeRebindDebounce = 5s` (`tunnel.go`), `CurrentSupportedVersions = 1.3` (`version.go`), `defaultTunName = "coder0"` (`tun_linux.go`), Windows `tunName = "Coder"` and `tunGUID = "{0ed1515d-04a4-4c46-abae-11ad07cf0e6d}"` (`tun_windows.go`) [E: vpn/serdes.go:16 · MaxLength; vpn/tunnel.go:37 · netStatusInterval; vpn/tunnel.go:573 · wakeRebindDebounce; vpn/version.go:13 · CurrentSupportedVersions].

## Side effects

- Opens/configures OS TUN devices, routing tables, and DNS resolvers (`tun_*.go`), loads `wintun.dll` and initializes process-wide COM on Windows (`tun_windows.go`), opens WebSocket + WireGuard/DERP connections (`client.go`), and spawns background goroutines for `serdes`, `speaker`, `requestLoop`, `netStatusLoop`, and `recordLatencies` pings [E: vpn/tunnel.go:97-99 · NewTunnel; vpn/tun_windows.go:38-79 · GetNetworkingStack].

## Error handling and resilience

- `serdes` enforces `MaxLength` (16 MiB) before allocating message buffers and closes the underlying pipe/conn idempotently on any framing or proto unmarshal error [E: vpn/serdes.go:39-105 · serdes.recvLoop].
- `speaker.unaryRPC` cleans up `responseChans[msgID]` on context cancellation and returns `io.ErrUnexpectedEOF` if `recvLoopDone` closes [E: vpn/speaker.go:191-237 · speaker.unaryRPC].
- `tun_windows.go` pre-validates `wintun.dll` loadability to fail fast rather than waiting `5m` in `tstunNewWithWindowsRetries` [E: vpn/tun_windows.go:58-79 · GetNetworkingStack].

## Tests

- `client_test.go` (247 lines): tests `Client.NewConn` end-to-end against `tailnet.ClientService` over WebSocket (`2.3`), validating `HostnameSuffix` DNS mapping and `CurrentWorkspaceState` [E: vpn/client_test.go:31-221 · TestClient_WorkspaceUpdates].
- `dns_internal_test.go` (72 lines) & `router_internal_test.go` (67 lines): unit tests for `convertDNSConfig` and `convertRouterConfig` [E: vpn/dns_internal_test.go:12-72 · TestConvertDNSConfig; vpn/router_internal_test.go:11-67 · TestConvertRouterConfig].
- `speaker_internal_test.go` (452 lines): `TestMain` (`goleak`), raw-peer protocol framing, handshake failure/timeout/oversize/invalid header cases, corrupt payload hangup, and `unaryRPC` mainline/cancel/hangup/sendLoop tests [E: vpn/speaker_internal_test.go:21-417 · TestSpeaker_RawPeer].
- `tunnel_internal_test.go` (1,275 lines): tests `Tunnel` start/stop, wake debounce, peer updates, `ApplyNetworkSettings`, `createPeerUpdateLocked`, `netStatusLoop` pings & slow pings, stop mid-ping, reconnect snapshots, and `processSnapshotUpdate` [E: vpn/tunnel_internal_test.go:139-1275 · TestTunnel_StartStop].
- `version_test.go` (260 lines): tests `CurrentSupportedVersions.Validate`, `ParseRPCVersion`, `IsCompatibleWith`, `ParseRPCVersionList`, and `Validate` [E: vpn/version_test.go:11-260 · TestRPCVersionLatest].

## Features implemented here

- Bidirectional Coder Desktop VPN daemon IPC (`vpn.proto`), version-negotiated protocol handshake, cross-platform (`darwin`/`linux`/`windows`) WireGuard/Tailscale TUN/router/DNS orchestration, real-time workspace/agent peer status & ping latency reporting, and wake-from-sleep network rebinding [E: vpn/client.go:96-218 · client.NewConn; vpn/tunnel.go:122-297 · Tunnel.handleRPC; vpn/speaker.go:254-355 · handshake].

## Markers

- `// TODO: actually use the common version to perform different behavior once we have multiple versions` in `speaker.go` [E: vpn/speaker.go:323-324 · handshake].
- `// TODO(@dean): implement a way to install/uninstall the wintun driver...` and `// TODO(@dean): remove` in `tun_windows.go` [E: vpn/tun_windows.go:142-160 · uninstallWinTun].
- `//nolint:govet` (`tunnel.go`), `// nolint: revive` (`serdes.go`, `speaker.go`, `tunnel_internal_test.go`), `// #nosec G115` (`router.go`, `serdes.go`, `tunnel.go`, `speaker_internal_test.go`), `// nolint:paralleltest` (`speaker_internal_test.go`, `version_test.go`) [E: vpn/tunnel.go:75 · NewTunnel; vpn/serdes.go:84 · serdes.sendLoop].

## Findings

1. **`tun_windows.go` silently discards `err` from `netmon.New(...)` and returns `WireguardMonitor: nil` instead of `wireguardMonitor`**: Line 87 assigns `wireguardMonitor, err := netmon.New(...)` and immediately overwrites `err` on line 89 (`coderRouter, err := router.New(...)`) without checking `err`, and line 100 hardcodes `WireguardMonitor: nil` instead of passing `wireguardMonitor` [E: vpn/tun_windows.go:87-104 · GetNetworkingStack].
2. **`speaker.go` comment vs code mismatch and unbuffered `responseChans` channel can deadlock `recvFromSerdes` if caller exits between `sendCh` and `<-respCh`**: Line 228 creates `c := make(chan R)` (unbuffered!) whereas line 247 comments `"Since the channels are buffered with size 1, send will never block"`; if `unaryRPC` returns on `<-ctx.Done()` right as `tryToDeliverResponse` executes `c <- resp` (after `ok` check, before `rmResponseChan` acquires `s.mu`), `c <- resp` blocks `recvFromSerdes` forever [E: vpn/speaker.go:208-251 · speaker.tryToDeliverResponse].
3. **`BidirectionalPipe.Close()` checks `if err != nil` instead of `if wErr != nil` on `b.write.Close()`**: Line 65 writes `if err != nil` instead of `if wErr != nil`, so if `b.read.Close()` succeeds (`err == nil`) and `b.write.Close()` fails, the write close error is silently dropped [E: vpn/pipe.go:58-69 · BidirectionalPipe.Close].
4. **`Tunnel.handleRPC` stops `requestLoop` and closes `t.sendCh` on `ManagerMessage_Stop`, causing potential send-on-closed-channel panics from concurrent `LogEntry`, `Update`, or `sendAgentUpdate`**: `LogEntry` (when `UseAsLogger()` is enabled) and `updater` methods (`Update`, `sendAgentUpdate`) select on `t.sendCh <- msg` / `u.uSendCh <- msg` guarded only by `u.ctx.Done()` and `t.ctx.Done()`, yet `requestLoop` calls `close(t.sendCh)` on `ManagerMessage_Stop` while `t.ctx` is not canceled and `u.ctx` is only canceled if `u.conn != nil` inside `u.stop()` (meaning a `Stop` before `Start` leaves `u.ctx` uncanceled while `t.sendCh` is closed!) [E: vpn/tunnel.go:108-111 · Tunnel.requestLoop; vpn/tunnel.go:307-313 · Tunnel.LogEntry; vpn/tunnel.go:557-568 · updater.stop; vpn/tunnel.go:622-626 · updater.sendAgentUpdate].
5. **`client.NewConn` leaks `sdk.HTTPClient` idle connections or `controller` goroutines if `initCtx` expires before `dialer.Connected()`**: When `<-initCtx.Done()` fires on line 202, `NewConn` returns an error and the `defer`s cancel `ctx` and close `conn`, but `NewConn` does not wait for `<-controller.Closed()` before returning [E: vpn/client.go:197-210 · client.NewConn].
6. **`Tunnel.ApplyNetworkSettings` / `dnsManager.SetDNS` / `vpnRouter.Set` use `v.tunnel.ctx` after `Stop` and `sendUpdateResponse` panics if `u.conn == nil`**: Calling `GetPeerUpdate` before `Start` (or after `Stop`) executes `u.conn.CurrentWorkspaceState()` when `u.conn == nil`, causing a nil pointer dereference; also `dns.go` hardcodes `DomainName: "coder"` instead of `HostnameSuffix` [E: vpn/dns.go:13-55 · convertDNSConfig; vpn/tunnel.go:397-404 · updater.sendUpdateResponse].
7. **`serdes.recvLoop` does not return after `<-s.ctx.Done()` in `select` on line 60 and `formatValue` panics on non-JSON-marshalable struct fields**: If `s.ctx` is canceled while delivering to `s.recvCh`, `recvLoop` logs and continues the `for` loop instead of returning; additionally `formatValue` panics if `json.Marshal(v)` returns an error in `UseAsLogger()` log formatting [E: vpn/serdes.go:57-63 · serdes.recvLoop; vpn/tunnel.go:782-787 · formatValue].
8. **`Tunnel.start` returns `err` (which is `nil`) even when `t.setConn(conn)` returns `false` (already running), leaking the newly created `conn`**: If `Start` is called twice, `NewConn` creates a second live `conn` that is never assigned to `u.conn` and never closed [E: vpn/tunnel.go:289-292 · Tunnel.start].

## Doc discrepancies

- `vpn/speaker.go` comment on lines 247-248 claims `"Since the channels are buffered with size 1, send will never block"`, whereas `newRPC()` on line 228 allocates an unbuffered `make(chan R)` [E: vpn/speaker.go:228 · speaker.newRPC; vpn/speaker.go:246-248 · speaker.tryToDeliverResponse].
- `vpn/client.go` comments on lines 199, 206, and 209 log `"tailnet API v2+"`, and `vpn/speaker.go` line 323 has an unresolved `TODO` about using negotiated `common_version` (while `version.go` currently negotiates `1.3` without branching on minor versions) [E: vpn/client.go:199-209 · client.NewConn; vpn/speaker.go:322-325 · handshake; vpn/version.go:13-29 · CurrentSupportedVersions].
- `vpn/tun_windows.go` line 107 doc comment names `tstunNewOrRetry` while the function is `tstunNewWithWindowsRetries` [E: vpn/tun_windows.go:107-112 · tstunNewWithWindowsRetries].

## Completeness

- Total files in module: `19` (`18` `FULL`, `1` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `18 / 18` (`4,885 / 4,885` lines).
- STRUCTURED file (`vpn/vpn.pb.go`, `3,269` lines, `protoc-gen-go` generated) is tracked from the coverage ledger (`PARSED`).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `vpn/client.go` | SOURCE | FULL | 218 | 218 | Tailnet VPN `Client` and `Conn` dialer/controller setup |
| `vpn/client_test.go` | TEST | FULL | 247 | 247 | WebSocket `Client.NewConn` workspace update integration tests |
| `vpn/dns.go` | SOURCE | FULL | 58 | 58 | `dns.OSConfigurator` forwarding settings over tunnel RPC |
| `vpn/dns_internal_test.go` | TEST | FULL | 72 | 72 | Unit tests for `convertDNSConfig` |
| `vpn/pipe.go` | SOURCE | FULL | 69 | 69 | `BidirectionalPipe` wrapping read/write FDs |
| `vpn/router.go` | SOURCE | FULL | 131 | 131 | `router.Router` converting IPv4/IPv6 routes to protobuf |
| `vpn/router_internal_test.go` | TEST | FULL | 67 | 67 | Unit tests for `convertRouterConfig` |
| `vpn/serdes.go` | SOURCE | FULL | 140 | 140 | 4-byte length-prefixed Protobuf frame reader/writer |
| `vpn/speaker.go` | SOURCE | FULL | 376 | 376 | Protocol handshake and unary RPC multiplexer |
| `vpn/speaker_internal_test.go` | TEST | FULL | 452 | 452 | Raw-peer, handshake, corrupt message, and RPC tests |
| `vpn/tun_darwin.go` | SOURCE | FULL | 39 | 39 | macOS FD-based TUN and RPC router/DNS stack |
| `vpn/tun_linux.go` | SOURCE | FULL | 45 | 45 | Linux `coder0` TUN, netmon, router, and OS DNS stack |
| `vpn/tun_windows.go` | SOURCE | FULL | 160 | 160 | Windows COM, `wintun.dll`, `Coder` TUN retry stack |
| `vpn/tunnel.go` | SOURCE | FULL | 823 | 823 | `Tunnel` daemon, `updater`, pings, wake debounce, slog sink |
| `vpn/tunnel_internal_test.go` | TEST | FULL | 1275 | 1275 | Unit tests for tunnel lifecycle, peer updates, pings, snapshots |
| `vpn/version.go` | SOURCE | FULL | 153 | 153 | `RPCVersion` and `RPCVersionList` negotiation |
| `vpn/version_test.go` | TEST | FULL | 260 | 260 | Version parsing, validation, and compatibility tests |
| `vpn/vpn.pb.go` | GENERATED | STRUCTURED | 3269 | 3269 | Generated by `protoc-gen-go` from `vpn/vpn.proto` |
| `vpn/vpn.proto` | SOURCE | FULL | 300 | 300 | Protobuf schema for CoderVPN IPC messages |
