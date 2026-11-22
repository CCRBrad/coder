# ADR-0008: Frontend Architecture (React 19, Tailwind v4, Org-Scoped React Query, Safe URLs, and FE1-FE10 Split)
Title: ADR-0008 Frontend Architecture and FE1-FE10 Testing Split | Pack version: 1 | Generated: 2026-11-22T02:41:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../../02-product/ux-spec.md](../../02-product/ux-spec.md), [../../05-plan/tasks/T-0008.md](../../05-plan/tasks/T-0008.md), [../../05-plan/tasks/T-0026.md](../../05-plan/tasks/T-0026.md)

## Status
Accepted (retroactive) and Enforced for Security/A11y Remediation | **Door Type:** Two-way door (component and query-key conventions within `site/src/`)

## Context and Problem Statement
`site/` migrated from MUI/Emotion to React 19 (`19.2.8`), shadcn/Radix UI, Tailwind CSS v4 (`4.3.3`), TanStack Query v5 (`5.82.0`), and React Compiler (`AgentsPage` + `aiModels`) governed by rules `FE1` through `FE10` [E: .claude/docs/FRONTEND_PATTERNS.md:L1-L268 · Frontend Patterns (FE rules)]. However, several pages bypass `api/queries/` key factories (causing cross-org cache collisions, `BUG-021`), render unvalidated external/agent URIs (`SEC-014`, `SEC-015`), mask secrets with WebKit-only CSS (`SEC-020`), and place behavioral assertions inside Storybook `play` functions (`DEBT-003`).

## Decision Drivers
- Eliminate `javascript:`/`data:` XSS, open redirects, cross-origin iframe leaks, and Firefox cleartext secret exposure.
- Prevent cross-organization React Query cache poisoning and 1s infinite polling storms.
- Enforce deterministic separation between Vitest (`userEvent` behavioral assertions) and Storybook + Pixel (visual DOM states without `expect(...)` in `play`).

## Considered Options
1. **Centralize `SafeExternalLink` / `sanitizeRedirect`, org-scoped `api/queries/` key factories, native `type="password"` inputs, WCAG 2.2 AA Radix primitives, and strict Vitest vs Storybook/Pixel separation (`FE1`-`FE10`)** (Chosen).
2. **Migrate Vitest behavioral coverage into `@storybook/addon-vitest` `play` assertions.**
3. **Allow inline React Query key arrays in route components.**

## Decision Outcome
Enforce Option 1 across all frontend tasks (`T-0008`, `T-0026`, `T-0027`, `T-0028`), using `T-0008` as the early `PH-0` frontend characterization and `FE1`-`FE10` exemplar that all `PH-3` UI tasks follow.

## Consequences
- **Good:** Single audit point for external URLs (`SafeExternalLink`), zero cross-org query collisions, cross-browser secret masking, and deterministic Pixel visual snapshots.
- **Bad:** Requires extracting behavioral `play` tests from legacy `.stories.tsx` files into companion `.test.tsx` files when touching those routes.

## Confirmation
Verified via `pnpm --dir site run lint` (`biome`, `oxlint`, `tsc`, `dpdm`, `check-compiler`, `knip`) and `pnpm --dir site test` (`Vitest`).
