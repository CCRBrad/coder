# ADR-0004: Control-Plane-Hosted `chatd` Agent Loop Backed by PostgreSQL 19-State Machine
Title: ADR-0004 Control-Plane chatd Loop and PostgreSQL State Machine | Pack version: 1 | Generated: 2026-11-22T02:40:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../architecture-target.md](../architecture-target.md), [../../05-plan/tasks/T-0002.md](../../05-plan/tasks/T-0002.md), [../../05-plan/tasks/T-0014.md](../../05-plan/tasks/T-0014.md), [../../05-plan/tasks/T-0019.md](../../05-plan/tasks/T-0019.md)

## Status
Accepted (retroactive) | **Door Type:** One-way door (replaces retired Coder Tasks `FEAT-030`)

## Context and Problem Statement
Legacy Coder Tasks ran AI CLI harnesses inside developer workspaces, requiring LLM API keys inside workspace environments and coupling agent survival to workspace uptime. Coder needed an enterprise-governed AI coding architecture where workspaces hold zero LLM credentials [E: docs/ai-coder/agents/architecture.md:L202-L225 · What runs where] and multi-replica `coderd` clusters recover in-flight turns seamlessly across restarts [E: coderd/x/chatd/ARCHITECTURE.md:L861-L872 · Acquisition loop].

## Decision Drivers
- Keep LLM API keys, MCP server secrets, and lifecycle hooks strictly inside the `coderd` control plane (`CLM-056`).
- Guarantee crash-recoverable turn ownership and versioned message streaming across HA `coderd` replicas without external Redis/Kafka dependencies.
- Execute workspace file/shell tools lazily over the existing Tailnet tunnel (`CLM-055`, `CLM-057`).

## Considered Options
1. **Control-plane `coderd/x/chatd` engine + PostgreSQL 19-state machine (`chatstate`) + `UNLOGGED` `chat_heartbeats` + Tailnet workspace tools** (Chosen in codebase).
2. **Workspace-resident agent daemon holding scoped LLM tokens (Legacy Coder Tasks model).**
3. **External Temporal/Redis workflow cluster separate from `coderd` and PostgreSQL.**

## Decision Outcome
Adopt Option 1 [E: coderd/x/chatd/chatstate/state.go:L17-L60 · ExecutionState] [E: coderd/x/chatd/chatd.go:L1395-L1435 · New], hardened with origin-matched owner-only Git diff tokens (`T-0002`), org-validated `SubmitToolResults` overrides + fail-closed `pre_tool_use` hooks + symlink-safe plan mode (`T-0014`), deadlock-free `drainInflight` (`T-0019`), and 60s debounced workspace usage heartbeats (`T-0020`). Per `AGENTS.md`, `coderd/x/chatd/ARCHITECTURE.md` prose updates remain human-authored (`Q-003`).

## Consequences
- **Good:** Zero LLM secrets in workspaces, automatic dead-replica failover after 30s lease expiry, and zero additional infrastructure dependencies.
- **Bad:** High heartbeat frequency (9s) requires careful SQL query debouncing (`PERF-002`) so active chats do not overload PostgreSQL.

## Confirmation
Verified by `go test -race -count=1 ./coderd/x/chatd/...` and the offline `NFR-012` evaluation suite.
