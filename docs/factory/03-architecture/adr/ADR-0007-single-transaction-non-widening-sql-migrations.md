# ADR-0007: Forward-Only Corrective SQL Migrations and Non-Widening Rollback Policy
Title: ADR-0007 Forward Corrective SQL Migrations and Non-Widening Rollback Policy | Pack version: 1 | Generated: 2026-11-22T02:40:45-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../data-model.md](../data-model.md), [../../05-plan/open-questions.md](../../05-plan/open-questions.md), [../../05-plan/tasks/T-0009.md](../../05-plan/tasks/T-0009.md), [../../05-plan/tasks/T-0018.md](../../05-plan/tasks/T-0018.md)

## Status
Proposed (Adopted Default via `ASM-003`; Pending Owner Sign-Off via `Q-002` + `T-0009` `A1` Gate) | **Door Type:** One-way door (database migration immutability & rollback security)

## Context and Problem Statement
Historical SQL migrations (`000242` projecting `users.*` including `hashed_password` in `group_members_expanded`, `000336.down` and `000371.down` widening app shares/scopes on rollback, `000389` rewriting empty `api_keys.allow_list` to `ARRAY['*:*']`, and disabled `PrebuildsSystemUserID` trigger, `SEC-018`) [E: coderd/database/migrations/000242_group_members_view.up.sql:L1-L25 · group_members_expanded] [E: coderd/database/migrations/000389_api_key_allow_list_constraint.up.sql:L3-L10 · api_keys_allow_list_not_empty] run through single-transaction `pgTxnDriver` [E: coderd/database/migrations/migrate.go:L94-L118 · setup]. Editing already-shipped migration files breaks existing customer databases across ESR releases (`v2.29`..`v2.39`).

## Decision Drivers
- Never mutate historical `{000001..000638}_*.sql` files already applied in production deployments.
- Ensure every new migration runs cleanly inside single-transaction `pgTxnDriver` (`CLM-026`).
- Guarantee `.down.sql` rollbacks fail safe (restricting or deleting out-of-range enum/scope rows rather than escalating to `'all'` or `'authenticated'`).

## Considered Options
1. **Immutable historical migrations + forward corrective migration `000639_security_hardening_guards.{up,down}.sql` + automated non-widening `.down.sql` lint/test** (Chosen recommended default `ASM-003`).
2. **Rewrite historical migrations `000242`, `000336`, `000371`, and `000389` in place.**
3. **Drop `.down.sql` support altogether.**

## Decision Outcome
Adopt Option 1: historical migrations `000001`..`000638` are frozen read-only; `T-0018` ships forward migration `000639` removing `hashed_password` from `group_members_expanded` and re-enabling the `PrebuildsSystemUserID` protection trigger, while `T-0009` codifies the non-widening `.down.sql` rule.

## Consequences
- **Good:** Zero migration checksum breakage for upgrading customers, immediate closure of `group_members_expanded` hash projection and prebuild system-user tampering on upgrade.
- **Bad:** Historical down-migrations below `000400` remain unmodified on legacy versions (acceptable as downgrades across 200+ migrations are unsupported).

## Confirmation
Verified by `go test -count=1 ./coderd/database/migrations/... ./coderd/database -run "TestMigrations|TestUpdateSystemUser"` (`T-0018`).
