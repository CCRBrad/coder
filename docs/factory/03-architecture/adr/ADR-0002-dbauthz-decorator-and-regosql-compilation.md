# ADR-0002: Store-Level RBAC Decorator (`dbauthz`) and Rego-to-SQL Partial Compilation (`regosql`)
Title: ADR-0002 dbauthz Store Decorator and Rego-to-SQL Compilation | Pack version: 1 | Generated: 2026-11-22T02:39:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../architecture-target.md](../architecture-target.md), [../../05-plan/tasks/T-0004.md](../../05-plan/tasks/T-0004.md), [../../05-plan/tasks/T-0011.md](../../05-plan/tasks/T-0011.md)

## Status
Accepted (retroactive) and Amended for Full Actor/SQL Hardening | **Door Type:** One-way door (core authorization model established in codebase)

## Context and Problem Statement
Coder enforces fine-grained RBAC across 55 concrete resource types (`56` entries including `ResourceWildcard`), 4 voting levels (`site`, `user`, `org`, `org_member`), custom roles, user/group/Everyone ACLs, and scoped token allow-lists, including paginated SQL queries over tens of thousands of workspaces, templates, audit logs, and chats [E: coderd/rbac/object_gen.go:L553-L611 · AllResources] [E: coderd/rbac/policy.rego:L18-L461 · allow] [E: coderd/database/dbauthz/dbauthz.go:L113-L136 · New].

## Decision Drivers
- Defense-in-depth so handlers forgetting manual `api.Authorize` checks still fail closed at the `database.Store` layer.
- Single source of policy truth (`policy.rego`) shared between single-object checks and paginated SQL `WHERE` clauses.
- Sub-millisecond authorization latency via AST value construction (`astvalue.go`) and TLRU caching.

## Considered Options
1. **Wrap `database.Store` with `dbauthz.querier` + compile OPA partial-eval ASTs to SQL via `regosql`** (Chosen in codebase, hardened by `T-0004` & `T-0011`).
2. **Enforce RBAC purely in HTTP middleware and route handlers.**
3. **Maintain hand-written SQL RBAC `WHERE` predicates separately from Go/OPA rules.**

## Decision Outcome
Retain and harden Option 1: every `database.Store` call flows through `dbauthz.querier`, extracting `ActorFromContext(ctx)` (or one of 27 least-privilege `As*` system subjects), with three mandatory amendments:
1. All 18 `*Authorized*` store methods must extract `ActorFromContext(ctx)` and re-prepare SQL filters internally rather than trusting caller-supplied `PreparedAuthorized` (`SEC-007`, `T-0011`).
2. `regosql` must SQL-escape string literals, validate UUID syntax, and fail closed with an error whenever `e.Negated` is true (`SEC-005`, `T-0004`).
3. `subjectCryptoKeyReader` must grant `ActionRead` only, `CancelErr` checks must use `&&`, and `policy.rego` `any_org` must evaluate `(org != -1 && member == 1)` per organization (`SEC-006`, `BUG-023`).

## Consequences
- **Good:** Eliminates drift between single-row and list-query authorization while closing all 7 pass-through and SQL-compilation gaps.
- **Bad:** Adding a new SQLC query requires implementing its `dbauthz` wrapper and `MethodTestSuite` case.

## Confirmation
Verified by `MethodTestSuite` and `NoActorErrorTest` in `coderd/database/dbauthz/dbauthz_test.go` plus full-vs-partial parity tests in `coderd/rbac/authz_internal_test.go` (`go test -race ./coderd/rbac/... ./coderd/database/dbauthz/...`).
