# Module Dossier: `enterprise-provisionerd`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `enterprise-provisionerd`

## Purpose

The `enterprise/provisionerd` package implements an ephemeral remote provisioner connector (`remoteConnector`) that spawns remote provisioners via an `Executor`, accepts reverse TLS 1.3 connections authenticated by `(jobID, token)`, and hands off the connection as a dRPC `ProvisionerClient` [E: enterprise/provisionerd/remoteprovisioners.go:59-97 · NewRemoteConnector; enterprise/provisionerd/remoteprovisioners.go:365-432 · AuthenticateProvisioner].

## Public interface

- `type Executor interface` defines `Execute(ctx context.Context, provisionerType database.ProvisionerType, jobID, token, daemonCert, daemonAddress string) (errCh <-chan error)` [E: enterprise/provisionerd/remoteprovisioners.go:42-50 · Executor].
- `func NewRemoteConnector(ctx context.Context, logger slog.Logger, exec Executor) (agpl.Connector, error)` binds a TCP listener on `:0`, generates an ephemeral self-signed ECDSA P-256 TLS 1.3 server certificate, and starts accepting remote provisioner connections [E: enterprise/provisionerd/remoteprovisioners.go:72-97 · NewRemoteConnector].
- `func GenCert() (*ecdsa.PrivateKey, []byte, error)` generates a 5-year self-signed ECDSA P-256 certificate for `ServerName` `"provisionerd"` (exported for testing) [E: enterprise/provisionerd/remoteprovisioners.go:121-150 · GenCert].
- `func EphemeralEcho(ctx context.Context, logger slog.Logger, cacheDir, jobID, token, daemonCert, daemonAddress string) error` runs a single-job Echo provisioner connecting back to the connector over TLS + dRPC [E: enterprise/provisionerd/remoteprovisioners.go:303-338 · EphemeralEcho].
- `func DialTLS(ctx context.Context, cert, addr string) (*tls.Conn, error)` dials `addr` with TLS 1.3 pinned to the provided PEM certificate (`ServerName: "provisionerd"`) and completes the handshake [E: enterprise/provisionerd/remoteprovisioners.go:342-363 · DialTLS].
- `func AuthenticateProvisioner(conn io.ReadWriter, token, jobID string) error` performs the client side of the line-based auth protocol (`jobID\n` + `token\n`, expects 3-byte `"OK\n"` response) [E: enterprise/provisionerd/remoteprovisioners.go:403-432 · AuthenticateProvisioner].

## Internal structure and key flows

1. **Connector initialization (`NewRemoteConnector`)**: Binds `net.Listen("tcp", ":0")`, spawns a goroutine closing the listener on `<-ctx.Done()`, generates an ephemeral ECDSA keypair/cert via `genCert()`, configures `tls.VersionTLS13`, and starts `listenLoop()` [E: enterprise/provisionerd/remoteprovisioners.go:72-116 · NewRemoteConnector].
2. **Job dispatch (`remoteConnector.Connect`)**:
   - Validates `database.ProvisionerType(job.Provisioner).Valid()` [E: enterprise/provisionerd/remoteprovisioners.go:224-227 · remoteConnector.Connect].
   - Generates a 128-bit base64 token from `crypto/rand.Read` [E: enterprise/provisionerd/remoteprovisioners.go:228-237 · remoteConnector.Connect].
   - Registers a `waiter{ctx, job, respCh, token}` in `r.waiters[job.JobId]` under `r.mu` [E: enterprise/provisionerd/remoteprovisioners.go:238-245 · remoteConnector.Connect].
   - Spawns `handleContextExpired`, calls `r.executor.Execute(...)`, and spawns `handleExecError` [E: enterprise/provisionerd/remoteprovisioners.go:246-248 · remoteConnector.Connect].
3. **Inbound connection & authentication (`listenLoop` -> `handleConn` -> `authenticate`)**:
   - Accepts TCP connections and runs `handleConn` in a goroutine [E: enterprise/provisionerd/remoteprovisioners.go:152-160 · remoteConnector.listenLoop].
   - Wraps in `tls.Server(conn, r.tlsCfg)` and calls `HandshakeContext(r.ctx)` [E: enterprise/provisionerd/remoteprovisioners.go:177-182 · remoteConnector.handleConn].
   - `authenticate` reads two newline-delimited lines (`jobID`, `token`) via `bufio.NewScanner(conn)` and calls `pullWaiter(jobID, token)`, which looks up `jobID` in `r.waiters` and compares tokens with `subtle.ConstantTimeCompare` to mitigate timing attacks [E: enterprise/provisionerd/remoteprovisioners.go:204-219 · remoteConnector.pullWaiter; enterprise/provisionerd/remoteprovisioners.go:436-469 · remoteConnector.authenticate].
   - Writes 3-byte status (`"OK\n"`, `"IJ\n"`, or `"IT\n"`), then sends `agpl.ConnectResponse{Job, Client}` using `drpcconn.NewWithOptions` + `sdkproto.NewDRPCProvisionerClient` over `respCh` [E: enterprise/provisionerd/remoteprovisioners.go:190-196 · remoteConnector.handleConn; enterprise/provisionerd/remoteprovisioners.go:449-468 · remoteConnector.authenticate].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/database` (`ProvisionerType`) [E: enterprise/provisionerd/remoteprovisioners.go:29 · remoteConnector.Connect]
  - `github.com/coder/coder/v2/codersdk/drpcsdk` (`DefaultDRPCOptions`) [E: enterprise/provisionerd/remoteprovisioners.go:30 · remoteConnector.handleConn]
  - `github.com/coder/coder/v2/provisioner/echo` (`echo.Serve`, `echo.Tar` in tests) [E: enterprise/provisionerd/remoteprovisioners.go:31 · EphemeralEcho]
  - `github.com/coder/coder/v2/provisionerd` (`Connector`, `ConnectResponse`), `provisionerd/proto`, `provisionersdk`, `provisionersdk/proto` [E: enterprise/provisionerd/remoteprovisioners.go:32-35 · NewRemoteConnector]
  - `github.com/coder/coder/v2/testutil` in tests [E: enterprise/provisionerd/remoteprovisioners_test.go:19 · TestMain]
- External:
  - `storj.io/drpc/drpcconn`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: enterprise/provisionerd/remoteprovisioners.go:25-28 · remoteConnector.handleConn]
  - `go.uber.org/goleak`, `github.com/stretchr/testify/{assert,require}` in tests [E: enterprise/provisionerd/remoteprovisioners_test.go:8-10 · TestMain]

## Data

In-memory `waiters map[string]waiter` keyed by `jobID` holding per-job `token`, `ctx`, `job`, and `respCh`; ephemeral TLS cert PEM held on `remoteConnector.cert` [E: enterprise/provisionerd/remoteprovisioners.go:52-70 · remoteConnector].

## Configuration

Binds TCP `:0` on all interfaces and advertises `listener.Addr().String()` as `daemonAddress` to `Executor` [E: enterprise/provisionerd/remoteprovisioners.go:74-87 · NewRemoteConnector; enterprise/provisionerd/remoteprovisioners.go:247 · remoteConnector.Connect]. Uses TLS 1.3 minimum and fixed SAN/ServerName `"provisionerd"` [E: enterprise/provisionerd/remoteprovisioners.go:114 · remoteConnector.genCert; enterprise/provisionerd/remoteprovisioners.go:399 · serverName].

## Side effects

- Opens an unauthenticated TCP listening socket on `:0` (protected by TLS + `(jobID, token)` handshake) [E: enterprise/provisionerd/remoteprovisioners.go:74 · NewRemoteConnector].
- `EphemeralEcho` creates `<cacheDir>/echo` with `0o777` mode [E: enterprise/provisionerd/remoteprovisioners.go:311-315 · EphemeralEcho].

## Error handling and resilience

- Constant-time token comparison (`subtle.ConstantTimeCompare`) after map lookup by public `jobID` [E: enterprise/provisionerd/remoteprovisioners.go:207-218 · remoteConnector.pullWaiter].
- Context expiration (`handleContextExpired`) and executor errors (`handleExecError`) remove the waiter and deliver errors to `respCh` [E: enterprise/provisionerd/remoteprovisioners.go:251-292 · remoteConnector.handleContextExpired].
- Three-byte responses (`OK\n`, `IJ\n`, `IT\n`) avoid `bufio.Scanner` over-reading dRPC frames on the client side [E: enterprise/provisionerd/remoteprovisioners.go:386-392 · responseOK].

## Tests

`remoteprovisioners_test.go` enforces `goleak.VerifyTestMain` and runs 6 parallel tests against `EphemeralEcho` and a custom `fuzzExecutor`:
- `TestRemoteConnector_Mainline` (`NoSmokescreen` and `Smokescreen` concurrent bad-token connection) [E: enterprise/provisionerd/remoteprovisioners_test.go:26-92 · TestRemoteConnector_Mainline].
- `TestRemoteConnector_BadToken`, `TestRemoteConnector_BadJobID`, `TestRemoteConnector_BadCert` [E: enterprise/provisionerd/remoteprovisioners_test.go:94-184 · TestRemoteConnector_BadToken].
- `TestRemoteConnector_Fuzz` (sends random non-newline bytes until connector closes on `bufio.Scanner` token limit) [E: enterprise/provisionerd/remoteprovisioners_test.go:186-221 · TestRemoteConnector_Fuzz].
- `TestRemoteConnector_CancelConnect` [E: enterprise/provisionerd/remoteprovisioners_test.go:223-256 · TestRemoteConnector_CancelConnect].

## Features implemented here

- Ephemeral remote provisioner reverse-connection protocol (TLS 1.3 cert pinning + one-time token auth + dRPC over TLS) [E: enterprise/provisionerd/remoteprovisioners.go:72-469 · NewRemoteConnector].

## Markers

- `// TODO: this interface is where we will run Kubernetes Jobs in a future version; right now, only the unit tests implement this interface.` [E: enterprise/provisionerd/remoteprovisioners.go:40-41 · Executor].
- `// nolint: gosec` on `net.Listen("tcp", ":0")` [E: enterprise/provisionerd/remoteprovisioners.go:73-74 · NewRemoteConnector].

## Findings

1. **Missing `return` statements on validation/read errors in `Connect`**: Both `if !pt.Valid()` (line 225) and `if n != 16` (line 234) spawn `go errResponse(...)` without returning, causing `Connect` to still register the waiter and invoke `r.executor.Execute` (and potentially send duplicate responses on `respCh`) [E: enterprise/provisionerd/remoteprovisioners.go:224-237 · remoteConnector.Connect].
2. **Hold `r.mu` across `r.executor.Execute(...)`**: `remoteConnector.Connect` locks `r.mu` on line 238 with `defer r.mu.Unlock()` and invokes `r.executor.Execute` on line 247 while still holding the lock, risking deadlock if an executor synchronously triggers `pullWaiter` or `Connect` [E: enterprise/provisionerd/remoteprovisioners.go:238-249 · remoteConnector.Connect].
3. **Unbounded goroutines and no per-connection handshake/auth timeout**: `listenLoop` spawns a goroutine per TCP connection without connection limits, and neither `tlsConn.HandshakeContext(r.ctx)` nor `authenticate` sets a connection deadline, allowing a slow/stalled TCP client to hold a goroutine until `r.ctx` is canceled [E: enterprise/provisionerd/remoteprovisioners.go:152-187 · remoteConnector.handleConn].
4. **Blocking sends on `respCh` without context `select`**: `handleConn`, `handleContextExpired`, and `handleExecError` send to `w.respCh` without selecting on `r.ctx.Done()` or `w.ctx.Done()`, which can leak goroutines if a caller abandons `respCh` [E: enterprise/provisionerd/remoteprovisioners.go:191-196 · remoteConnector.handleConn; enterprise/provisionerd/remoteprovisioners.go:263-291 · remoteConnector.handleExecError].
5. **`EphemeralEcho` creates workdir with `0o777` permissions**: `os.MkdirAll(workdir, 0o777)` uses world-writable permissions [E: enterprise/provisionerd/remoteprovisioners.go:311-312 · EphemeralEcho].
6. **Prototype status (`TODO` on `Executor`)**: No production `Executor` implementation exists inside this module; only unit tests implement `Executor` [E: enterprise/provisionerd/remoteprovisioners.go:40-41 · Executor].
7. **Fixed X.509 `SerialNumber: 1` in `GenCert`**: Every generated ephemeral CA/server cert uses serial number `1` [E: enterprise/provisionerd/remoteprovisioners.go:126-127 · GenCert].
8. **Missing `return` after `t.Errorf` in `TestRemoteConnector_Mainline` and `fuzzExecutor`**: Line 58 of `remoteprovisioners_test.go` uses `t.Error` instead of `t.Fatal`, and line 351 logs `e.t.Errorf` on `rand.Read` failure without returning [E: enterprise/provisionerd/remoteprovisioners_test.go:56-62 · TestRemoteConnector_Mainline; enterprise/provisionerd/remoteprovisioners_test.go:349-352 · fuzzExecutor.Execute].

## Doc discrepancies

None observed; protocol comments match implementation [E: enterprise/provisionerd/remoteprovisioners.go:365-399 · AuthenticateProvisioner].

## Completeness

- Total files in module: `2` (`2` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `2 / 2` (`841 / 841` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `enterprise/provisionerd/remoteprovisioners.go` | SOURCE | FULL | 469 | 469 | `Executor`, `NewRemoteConnector`, `EphemeralEcho`, `DialTLS`, `AuthenticateProvisioner` |
| `enterprise/provisionerd/remoteprovisioners_test.go` | TEST | FULL | 372 | 372 | Mainline, auth failure, fuzz, cancel, and `goleak` tests |
