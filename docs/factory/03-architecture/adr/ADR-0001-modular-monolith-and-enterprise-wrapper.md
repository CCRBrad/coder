# ADR-0001: Single-Binary Modular Monolith with Enterprise Wrapper and Slim CLI Build
Title: ADR-0001 Single-Binary Modular Monolith and Enterprise Wrapper | Pack version: 1 | Generated: 2026-11-22T02:39:15-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../architecture-target.md](../architecture-target.md), [ADR-0003-tailnet-wireguard-derp-and-drpc-multiplexing.md](ADR-0003-tailnet-wireguard-derp-and-drpc-multiplexing.md)

## Status
Accepted (retroactive) | **Door Type:** One-way door (already established in production codebase)

## Context and Problem Statement
Coder distributes a self-hosted control plane (`coderd`), provisioner daemon (`provisionerd`), workspace agent (`coder agent`), regional workspace proxy (`wsproxy`), standalone AI Gateway (`ai-gateway`), and developer CLI (`coder`) from a single Go module (`github.com/coder/coder/v2`) while maintaining a clean legal and architectural boundary between AGPLv3 open-source packages (`coderd/`, `cli/`, `agent/`, `codersdk/`) and commercial Enterprise capabilities (`enterprise/`) [E: .claude/docs/ARCHITECTURE.md:L99-L104 · Open Source and Enterprise Components].

## Decision Drivers
- Zero version skew when `coderd` embeds and serves matching workspace `agent` binaries and SPA assets.
- Strict compile-time isolation so AGPL packages never import `enterprise/` and `codersdk/` remains lightweight.
- Fast, small developer CLI binaries via `-tags slim` without linking OPA, server handlers, or `"testing"` flags.

## Considered Options
1. **Single Go module + thin `enterprise/coderd` wrapper + `-tags slim` build constraints** (Chosen in codebase).
2. **Separate Git repositories for AGPL core, Enterprise server, CLI, and Agent.**
3. **Microservices per domain (auth, provisioning, chat, gateway) each writing directly to PostgreSQL.**

## Decision Outcome
Adopt Option 1: `cmd/coder` builds one full binary (embedding `site/out`) and a `-tags slim` CLI binary; `enterprise/coderd.New` wraps `coderd.API` (`AGPL`) and hot-swaps 14 entitlement-gated implementations atomically via PostgreSQL pubsub (`runEntitlementsLoop`), while `coderd` remains the sole component connected directly to PostgreSQL [E: site/site_embed.go:L11-L18 · FS] [E: enterprise/coderd/coderd.go:L75-L260 · New] [E: enterprise/coderd/coderd.go:L975-L1232 · updateEntitlements] [E: enterprise/coderd/coderd.go:L1436-L1501 · runEntitlementsLoop].

## Consequences
- **Good:** Single artifact deployment, atomic cross-layer refactoring, hot-swappable license entitlements without server restarts, and strict DB writer ownership.
- **Bad:** Accidental non-test imports (such as `"testing"` in `coderd/aibridged/testhooks.go`, `BUG-005`) or global `http.DefaultClient` mutations (`SEC-003`) affect the entire server process.

## Confirmation
Enforced automatically by `./scripts/check_architecture.sh` (`check_enterprise_imports.sh` + `check_codersdk_imports.sh`) [E: scripts/check_architecture.sh:L1-L15 · check_architecture.sh], `coderd/rbac/no_slim.go` (`//go:build slim`), `go build -tags slim ./cmd/coder`, and `T-0005` (`go list -deps ./cmd/coder` banning `"testing"`).
