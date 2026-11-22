# ADR-0006: Multi-Tenant Organization Scoping Enforcement and Explicit Deployment-Level Allowlist
Title: ADR-0006 Multi-Tenant Organization Scoping and Explicit Allowlist | Pack version: 1 | Generated: 2026-11-22T02:40:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../data-model.md](../data-model.md), [../../05-plan/open-questions.md](../../05-plan/open-questions.md), [../../05-plan/tasks/T-0009.md](../../05-plan/tasks/T-0009.md)

## Status
Proposed (Adopted Default via `ASM-002`; Pending Owner Sign-Off via `Q-002` + `T-0009` `A1` Gate) | **Door Type:** One-way door (core multi-tenancy schema boundary)

## Context and Problem Statement
`AGENTS.md` states that every new resource must be scoped to an organization (`organization_id` column, org-scoped RBAC and routes), never deployment-wide (`CLM-012`) [E: AGENTS.md:L73 · Repository guardrails]. However, verified docs and schema intentionally split ownership: `organizations.md` documents deployment-wide AI Providers vs organization-scoped models, MCP servers, skills, and conversations [E: docs/ai-coder/agents/platform-controls/organizations.md:L14-L40 · What each scope owns], while `dump.sql` places `ai_providers`, `ai_model_prices`, `aigateway_keys`, and `chat_advisor_config` at deployment scope, `user_secrets` at user-personal scope, and `chat_model_configs`, `mcp_server_configs`, `chats`, `chat_projects`, and `skills` (`organization_id`) at organization scope (`DRF-001`) [E: coderd/database/migrations/000621_skills.up.sql:L1-L25 · skills]. Without an automated schema gate, future resources risk accidentally omitting `organization_id`.

## Decision Drivers
- Prevent accidental cross-organization data exposure on new tables while respecting the intentional control-plane split documented in `organizations.md`.
- Avoid a disruptive breaking schema migration of `/api/v2/ai/providers` without explicit product-owner authorization (`PA-02`).
- Give autonomous factory agents a machine-checked SQL schema test enforcing tenancy on every new table.

## Considered Options
1. **Codify the 3-tier scoping contract (Organization-Scoped default, User-Personal, and Explicit Deployment-Control-Plane Allowlist) with an automated `dump.sql` unit test gate (`T-0009`)** (Chosen recommended default `ASM-002`).
2. **Immediately migrate `ai_providers`, `ai_model_prices`, and `aigateway_keys` to `organization_id` with breaking API route changes.**
3. **Remove the organization-scoping rule from `AGENTS.md`.**

## Decision Outcome
Adopt Option 1 via `T-0009` (`autonomy: A1`, gated on `Q-002`): every new PostgreSQL resource table must carry `organization_id UUID NOT NULL REFERENCES organizations(id)` unless explicitly classified in the tested User-Personal (`user_*`, `gitsshkeys`, `api_keys`) or Deployment-Control-Plane (`ai_providers`, `ai_model_prices`, `aigateway_keys`, `site_configs`, `licenses`, `crypto_keys`, `workspace_proxies`) allowlist, while `AGENTS.md` is updated to state this exact rule.

## Consequences
- **Good:** Reconciles `CLM-012` with `organizations.md`, prevents future unreviewed deployment-wide tables in CI, and preserves `/api/v2/ai/providers` API stability.
- **Bad:** Multi-org enterprises still share upstream `ai_providers` credentials across orgs (mitigated by org-scoped `chat_model_configs` ACLs) unless `PA-02` is scheduled later.

## Confirmation
Enforced by a reflection/schema test over `coderd/database/dump.sql` added in `T-0009` (`go test -count=1 ./coderd/database -run TestSchemaTenancyScoping`).
