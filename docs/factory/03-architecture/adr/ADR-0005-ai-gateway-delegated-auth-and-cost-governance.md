# ADR-0005: Transport-Bound Delegated Authentication and Bounded Spend Governance for AI Gateway
Title: ADR-0005 Transport-Bound AI Gateway Delegated Auth and Spend Governance | Pack version: 1 | Generated: 2026-11-22T02:40:15-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../architecture-target.md](../architecture-target.md), [../../05-plan/tasks/T-0005.md](../../05-plan/tasks/T-0005.md), [../../05-plan/tasks/T-0021.md](../../05-plan/tasks/T-0021.md)

## Status
Proposed (Target Remediation) | **Door Type:** Two-way door (internal dRPC server constructor and handler gating)

## Context and Problem Statement
`coderd` runs AI Gateway (`aibridgedserver`) in two topologies: (a) embedded in-process inside `coderd` where `chatd` forwards delegated synthetic key IDs (`KeyId`), and (b) over a network-exposed WebSocket/dRPC endpoint (`/api/v2/ai-gateway/serve`) for standalone `coder ai-gateway start` replicas. Currently, `aibridgedserver.Server.IsAuthorized` accepts `in.KeyId != ""` without `apikey.ValidateHash` on both surfaces and skips key `Scope` and `LifetimeSeconds` checks (`SEC-004`) [E: coderd/aibridgedserver/aibridgedserver.go:L792-L872 · Server.IsAuthorized], `detectBudgetThresholdCrossings` sums spend without a `period.End` upper bound (`BUG-013`) [E: coderd/aibridgedserver/notifications.go:L80-L150 · Server.detectBudgetThresholdCrossings], and `enterprise/coderd/aibridge.go` buffers entire session threads and CSV exports in memory (`PERF-004`) [E: enterprise/coderd/aibridge.go:L398-L434 · API.aiBridgeGetSessionThreads] [E: enterprise/coderd/aibridge.go:L1327-L1395 · exportOrganizationAISpend].

## Decision Drivers
- Prevent a compromised standalone AI Gateway replica from impersonating arbitrary users or reading arbitrary users' MCP OAuth tokens via `KeyId` alone (`THR-12`).
- Enforce identical API key scope and idle-lifetime semantics across REST and AI Gateway surfaces.
- Keep spend threshold notifications accurate across calendar-month boundaries and bounded in heap memory.

## Considered Options
1. **Bind `allowDelegatedKeyID` to transport construction (enabled ONLY for in-process `coderd` loop; disabled on `/api/v2/ai-gateway/serve`), enforce scope/lifetime, bound spend `[period.Start, period.End)`, and stream CSVs** (Chosen).
2. **Mint short-lived cryptographic HMAC tokens for every in-process `chatd` request and remove `KeyId` from `aibridged.proto`.**
3. **Leave `/api/v2/ai-gateway/serve` trusting `KeyId` because gateway keys are owner-scoped.**

## Decision Outcome
Adopt Option 1: preserve wire compatibility on `aibridged.proto` while passing an explicit `AllowDelegatedKeyID: false` server capability on network `/api/v2/ai-gateway/serve` connections (`T-0005`), enforcing `key.Scope` and `LifetimeSeconds`, moving `SetPoolForTest` out of non-test builds (`BUG-005`), and bounding spend/CSV queries (`T-0021`, `T-0023`).

## Consequences
- **Good:** Closes `SEC-004` and `BUG-005` with zero breaking protobuf wire changes for standalone v2.36+ gateways.
- **Bad:** Requires distinct `aibridgedserver` option wiring for in-process vs WebSocket `aiGatewayServe` listeners.

## Confirmation
Verified by `go test -race ./coderd/aibridged/... ./coderd/aibridgedserver/... ./enterprise/coderd -run TestAIGateway` and `go list -deps ./cmd/coder`.
