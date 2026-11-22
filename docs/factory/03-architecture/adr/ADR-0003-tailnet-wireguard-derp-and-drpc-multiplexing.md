# ADR-0003: Outbound Tailnet WireGuard/DERP Overlay and Multiplexed dRPC Control Channels
Title: ADR-0003 Tailnet WireGuard/DERP Overlay and Multiplexed dRPC | Pack version: 1 | Generated: 2026-11-22T02:39:45-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../architecture-target.md](../architecture-target.md), [../../05-plan/tasks/T-0013.md](../../05-plan/tasks/T-0013.md), [../../05-plan/tasks/T-0016.md](../../05-plan/tasks/T-0016.md)

## Status
Accepted (retroactive) | **Door Type:** One-way door (core data-plane protocol established in codebase)

## Context and Problem Statement
Coder workspaces run inside customer VPCs, Kubernetes clusters, Docker hosts, and air-gapped networks with zero inbound firewall ports, yet must serve low-latency SSH, IDE tunnels, port forwarding, web apps, and control-plane AI agent tool calls across HA `coderd` replicas and regional `wsproxy` nodes [E: .claude/docs/ARCHITECTURE.md:L25-L48 · Network Architecture].

## Decision Drivers
- Zero inbound ports required on workspaces, provisioners, or regional proxies.
- End-to-end WireGuard encryption with automatic STUN direct UDP upgrade and HTTPS DERP fallback over port 443.
- Lightweight bidirectional RPC over single HTTP/1.1 WebSocket upgrades through corporate proxies/ALBs.

## Considered Options
1. **User-space WireGuard (`tailscale` + `gvisor`) with embedded/mesh DERP + `yamux`/Storj `drpc` over WebSockets** (Chosen in codebase).
2. **Standard HTTP/2 gRPC requiring inbound workspace listeners or HTTP/2 transparent proxies.**
3. **SSH reverse tunnels per port/application.**

## Decision Outcome
Adopt Option 1 [E: tailnet/conn.go:L162 · NewConn] [E: enterprise/wsproxy/wsproxy.go:L166 · New], hardened so every agent dRPC handler (`ScriptsAPI`, `SubAgentAPI`, `BoundaryLogsAPI`, `gitsync`) and proxy control endpoint (`deregisterWorkspaceProxy`, `derpMapper`) binds mutations strictly to the authenticated daemon/agent/proxy identity (`T-0012`, `T-0013`, `T-0016`).

## Consequences
- **Good:** Works seamlessly through NATs, HTTP/1.1 load balancers, and zero-egress workspace sandboxes (supporting Coder Agents with zero sidecars, `CLM-055`).
- **Bad:** Requires maintaining forked `tailscale`, `wireguard-go`, and `gvisor` replacements in `go.mod` [E: go.mod:L39-L48 · replace].

## Confirmation
Verified by `go test -race ./tailnet/... ./enterprise/tailnet/... ./enterprise/wsproxy/... ./coderd/agentapi/...`.
