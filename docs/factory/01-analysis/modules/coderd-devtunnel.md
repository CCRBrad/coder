# Module Dossier: `coderd-devtunnel`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-devtunnel`

## Purpose

The `devtunnel` package creates and manages WireGuard-backed developer tunnels (`coder/wgtunnel`) to expose a local Coder server over a public HTTPS URL, caching tunnel identity and node selection in the user's configuration directory [E: coderd/devtunnel/tunnel.go:53-68 · New; coderd/devtunnel/servers.go:31-73 · Regions].

## Public interface

- `type Region struct` and `type Node struct` describe available tunnel regions and endpoints [E: coderd/devtunnel/servers.go:17-29 · Region].
- `var Regions []Region` defines built-in tunnel regions (currently a single US East Pittsburgh region `pit-1.try.coder.app`) [E: coderd/devtunnel/servers.go:31-43 · Regions].
- `func Nodes(customTunnelHost string) ([]Node, error)` returns either a single synthetic node (`ID: 9999`, `RegionID: 9999`) for `customTunnelHost` or one randomly chosen node per region [E: coderd/devtunnel/servers.go:50-73 · Nodes].
- `func FindClosestNode(nodes []Node) (Node, error)` ICMP-pings all candidate nodes concurrently and returns the node with lowest `AvgLatency` [E: coderd/devtunnel/servers.go:76-122 · FindClosestNode].
- `type Config struct` holds `Version`, Noise `PrivateKey`/`PublicKey`, `Tunnel` node, and optional test `HTTPClient` [E: coderd/devtunnel/tunnel.go:24-33 · Config].
- `func NewWithConfig(ctx context.Context, logger slog.Logger, cfg Config) (*tunnelsdk.Tunnel, error)` launches a `tunnelsdk` WireGuard tunnel using an explicit `Config` [E: coderd/devtunnel/tunnel.go:36-51 · NewWithConfig].
- `func New(ctx context.Context, logger slog.Logger, customTunnelHost string) (*tunnelsdk.Tunnel, error)` loads or generates cached config and calls `NewWithConfig` [E: coderd/devtunnel/tunnel.go:61-68 · New].
- `func GenerateConfig(customTunnelHost string) (Config, error)` generates a Noise keypair, picks the closest node (with fallback), and builds a `TunnelVersion2` `Config` [E: coderd/devtunnel/tunnel.go:138-186 · GenerateConfig].

## Internal structure and key flows

1. `New` calls `readOrGenerateConfig(customTunnelHost)` [E: coderd/devtunnel/tunnel.go:61-68 · New].
2. `readOrGenerateConfig` resolves `<UserConfigDir>/coderv2/devtunnel` via `cfgPath()`, creates the directory with `0o750`, and reads the JSON file [E: coderd/devtunnel/tunnel.go:70-108 · readOrGenerateConfig].
3. If the file does not exist or `cfg.Version == 0` (deprecated tunnel version), it calls `GenerateConfig` and persists the new config via `writeConfig` (`0o600`) [E: coderd/devtunnel/tunnel.go:93-133 · readOrGenerateConfig; coderd/devtunnel/tunnel.go:188-205 · writeConfig].
4. `GenerateConfig` generates a WireGuard Noise keypair via `tunnelsdk.GeneratePrivateKey()`, starts an interactive CLI spinner, fetches candidates via `Nodes(customTunnelHost)`, and calls `FindClosestNode(nodes)` [E: coderd/devtunnel/tunnel.go:138-157 · GenerateConfig].
5. `FindClosestNode` launches an `errgroup` pinging each node (`Count = 5`, `Timeout = 5s`, privileged ICMP on Windows) and sorts by `AvgLatency` [E: coderd/devtunnel/servers.go:76-122 · FindClosestNode]. If `FindClosestNode` fails, `GenerateConfig` falls back to a random node in `Regions[0]` [E: coderd/devtunnel/tunnel.go:158-167 · GenerateConfig].
6. `NewWithConfig` constructs an `https://` URL for `cfg.Tunnel.HostnameHTTPS`, attaches `cfg.HTTPClient` if non-nil, and calls `tunnelsdk.New(u).LaunchTunnel(...)` [E: coderd/devtunnel/tunnel.go:36-51 · NewWithConfig].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/cli/cliui` (`DefaultStyles`, `Keyword`, `Code`) [E: coderd/devtunnel/tunnel.go:18 · GenerateConfig]
  - `github.com/coder/coder/v2/coderd/util/slice` (`slice.Ascending`) [E: coderd/devtunnel/servers.go:13 · FindClosestNode]
  - `github.com/coder/coder/v2/cryptorand` (`cryptorand.Intn`) [E: coderd/devtunnel/servers.go:14 · Nodes; coderd/devtunnel/tunnel.go:19 · GenerateConfig]
  - `github.com/coder/coder/v2/testutil` (in tests) [E: coderd/devtunnel/tunnel_test.go:24 · TestTunnel]
- External:
  - `github.com/coder/wgtunnel/tunnelsdk` and `github.com/coder/wgtunnel/tunneld` (tests) [E: coderd/devtunnel/tunnel.go:21 · NewWithConfig; coderd/devtunnel/tunnel_test.go:25-26 · newTunnelServer]
  - `github.com/tailscale/wireguard-go/device` (`NoisePrivateKey`, `NoisePublicKey`) [E: coderd/devtunnel/tunnel.go:14 · Config]
  - `github.com/prometheus-community/pro-bing` (ICMP ping) [E: coderd/devtunnel/servers.go:9 · FindClosestNode]
  - `github.com/briandowns/spinner` and `github.com/coder/pretty` (terminal UI output) [E: coderd/devtunnel/tunnel.go:13 · GenerateConfig; coderd/devtunnel/tunnel.go:20 · readOrGenerateConfig]
  - `cdr.dev/slog/v3`, `golang.org/x/sync/errgroup`, `golang.org/x/xerrors` [E: coderd/devtunnel/servers.go:10-11 · FindClosestNode; coderd/devtunnel/tunnel.go:15-17 · NewWithConfig]

## Data

Stores JSON-serialized `Config` (including `version`, `private_key`, `public_key`, and `tunnel` node metadata) on disk at `filepath.Join(os.UserConfigDir(), "coderv2", "devtunnel")` [E: coderd/devtunnel/tunnel.go:24-33 · Config; coderd/devtunnel/tunnel.go:70-83 · cfgPath].

## Configuration

- `customTunnelHost`: overrides `Regions` with a custom HTTPS host (`ID: 9999`, `RegionID: 9999`) when generating config; ignored if a valid cached config (`Version != 0`) already exists on disk [E: coderd/devtunnel/servers.go:53-61 · Nodes; coderd/devtunnel/tunnel.go:85-136 · readOrGenerateConfig].
- Cached config path: derived from `os.UserConfigDir()` [E: coderd/devtunnel/tunnel.go:71-82 · cfgPath].

## Side effects

- Creates `<UserConfigDir>/coderv2` (`0o750`) and writes `<UserConfigDir>/coderv2/devtunnel` (`0o600`) with plaintext WireGuard Noise private key [E: coderd/devtunnel/tunnel.go:76-82 · cfgPath; coderd/devtunnel/tunnel.go:194-204 · writeConfig].
- Writes progress spinner and colored status/upgrade messages directly to stdout (`fmt.Println`, `fmt.Printf`, `pretty.Printf`, `spinner.New`) [E: coderd/devtunnel/tunnel.go:117-120 · readOrGenerateConfig; coderd/devtunnel/tunnel.go:149-178 · GenerateConfig].
- Sends ICMP packets (`pro-bing`) to tunnel nodes and establishes outbound WireGuard/HTTPS connections via `tunnelsdk` [E: coderd/devtunnel/servers.go:90-101 · FindClosestNode; coderd/devtunnel/tunnel.go:46-50 · NewWithConfig].

## Error handling and resilience

- `FindClosestNode` returns an error on empty `nodes`, and `errgroup` aborts with the first error if any node ping fails rather than choosing among reachable nodes [E: coderd/devtunnel/servers.go:77-116 · FindClosestNode].
- `GenerateConfig` catches `FindClosestNode` failures and falls back to a random node in `Regions[0]` [E: coderd/devtunnel/tunnel.go:157-167 · GenerateConfig].

## Tests

- `TestTunnel` spins up an in-process `tunneld.API` over `httptest.NewTLSServer` and tests `NewWithConfig` end-to-end for both `TunnelVersion1` and `TunnelVersion2` (skipped on Windows due to flakiness) [E: coderd/devtunnel/tunnel_test.go:34-145 · TestTunnel].
- `goleak.VerifyTestMain` is commented out with a note that the tunnel leaks goroutines [E: coderd/devtunnel/tunnel_test.go:29-32 · TestTunnel].
- No tests cover `Nodes`, `FindClosestNode`, `GenerateConfig`, `New`, or `readOrGenerateConfig` [E: coderd/devtunnel/tunnel_test.go:1-283 · tunnel_test].

## Features implemented here

- Developer WireGuard tunnel (`--dev-tunnel`) client provisioning, latency-based node selection, and config caching [E: coderd/devtunnel/tunnel.go:53-186 · New].

## Markers

- `//nolint:gosec` on `InsecureSkipVerify: true` in test client [E: coderd/devtunnel/tunnel_test.go:240-242 · tunnelServer.client].
- Commented-out `TestMain` for `goleak.VerifyTestMain` noting leaked goroutines [E: coderd/devtunnel/tunnel_test.go:29-32 · TestTunnel].

## Findings

1. **Cached config ignores `customTunnelHost` changes**: Once `devtunnel` config is cached with `Version != 0`, `readOrGenerateConfig` returns the cached `Config` without checking whether `customTunnelHost` changed [E: coderd/devtunnel/tunnel.go:85-136 · readOrGenerateConfig].
2. **All-or-nothing ping failure in `FindClosestNode`**: If multiple regions/nodes exist and one node fails ICMP ping (e.g., blocked ICMP or unreachable host), `eg.Wait()` returns an error instead of selecting from healthy nodes, forcing `GenerateConfig` to fall back to `Regions[0]` [E: coderd/devtunnel/servers.go:89-116 · FindClosestNode; coderd/devtunnel/tunnel.go:158-167 · GenerateConfig].
3. **Unchecked negative `RegionID` index**: `GenerateConfig` checks `if node.RegionID < len(Regions)` without verifying `node.RegionID >= 0`, which would panic on a negative index [E: coderd/devtunnel/tunnel.go:169-172 · GenerateConfig].
4. **Hardcoded single tunnel node and stdout coupling**: Only `pit-1.try.coder.app` is configured in `Regions`, and `GenerateConfig` directly prints to stdout and runs a terminal spinner inside a `coderd` package [E: coderd/devtunnel/servers.go:31-43 · Regions; coderd/devtunnel/tunnel.go:149-178 · GenerateConfig].
5. **Ignored `cryptorand.Intn` error in fallback**: `n, _ := cryptorand.Intn(len(region.Nodes))` discards the error (safe only when `n == 0` and `len(region.Nodes) > 0`) [E: coderd/devtunnel/tunnel.go:162-163 · GenerateConfig].
6. **Goroutine leak and Windows test skip**: `TestTunnel` is skipped on Windows and `goleak.VerifyTestMain` is disabled due to leaked tunnel goroutines [E: coderd/devtunnel/tunnel_test.go:29-39 · TestTunnel].

## Doc discrepancies

None observed in the module files [E: coderd/devtunnel/tunnel.go:53-60 · New].

## Completeness

- Total files in module: `3` (`3` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `3 / 3` (`610 / 610` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/devtunnel/servers.go` | SOURCE | FULL | 122 | 122 | `Regions`, `Nodes`, `FindClosestNode` |
| `coderd/devtunnel/tunnel.go` | SOURCE | FULL | 205 | 205 | `Config`, `New`, `NewWithConfig`, `GenerateConfig` |
| `coderd/devtunnel/tunnel_test.go` | TEST | FULL | 283 | 283 | `TestTunnel` integration test |
