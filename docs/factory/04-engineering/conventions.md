# Codebase Conventions and Canonical Exemplars
Title: Backend, Database, RBAC, and Frontend Conventions with Exemplars | Pack version: 1 | Generated: 2026-11-22T02:42:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [constitution.md](constitution.md), [repo-structure.md](repo-structure.md), [testing-strategy.md](testing-strategy.md)

Where legacy files diverge from newer patterns, factory agents follow the canonical convention and exemplar file specified below.

## 1. Go Backend, HTTP, and Concurrency Conventions

| Domain | Rule to Obey | Canonical Exemplar to Imitate |
|---|---|---|
| **Style & Errors** | Follow Uber Go Style Guide; wrap errors with context (`xerrors.Errorf("do thing: %w", err)`); use modern Go 1.26 stdlib (`slices`, `maps`, `errors.AsType`, `strings.Cut`); 80-col doc comments; zero em/en/spaced-double hyphens. | [E: .claude/docs/GO.md:L1-L295 · Modern Go (1.18-1.26)] |
| **Structured Logging** | Log exclusively with `cdr.dev/slog/v3` (`api.Logger.Info/Warn/Error(ctx, "msg", slog.F("k", v))`); never import stdlib `log/slog` except documented 3rd-party SDK bridges (`CLM-074`). | [E: coderd/httpmw/loggermw/logger.go:L1-L50 · Logger] |
| **HTTP Handlers & DTOs** | Parse route resources from `httpmw.*Param(r)`, write JSON via `httpapi.Write(ctx, rw, status, payload)`, return immediately after writing any response, and map DB structs through `coderd/database/db2sdk` (masking secrets). | [E: enterprise/coderd/aigatewaykeys.go:L32-L120 · postAIGatewayKey] [E: coderd/database/db2sdk/db2sdk.go:L51-L118 · AIProvider] |
| **OAuth 2.1 Endpoints** | Return all OAuth2 protocol errors via `httpapi.WriteOAuth2Error(ctx, rw, status, codersdk.OAuth2Error{...})`; enforce mandatory `S256` PKCE (`VerifyPKCE`) and RFC 8707 resource indicators (`ADR-0002`, `CLM-021`). | [E: coderd/oauth2provider/pkce.go:L50-L58 · VerifyPKCE] [E: coderd/oauth2provider/authorize.go:L262-L380 · extractAuthorizeRequest] |
| **Outbound HTTP Clients** | Never mutate `http.DefaultClient` or shared `http.Transport` instances; clone `*http.Client` / `*http.Transport` and cap untrusted external bodies with `io.LimitReader` (`<= 1 MiB`). | [E: enterprise/coderd/coderdenttest/proxytest.go:L67-L120 · NewWorkspaceProxyReplica] |
| **Deterministic Clocks** | Inject `quartz.Clock` into all workers, batchers, and tickers (`clock.NewTicker`, `clock.AfterFunc`); never call `time.Sleep` in loops or tests (`CLM-067`). | [E: coderd/x/chatd/chatloop/stage_internal_test.go:L49-L90 · stageSeries] |

## 2. PostgreSQL, SQLC, `InTx`, `dbauthz`, and Audit Conventions

| Domain | Rule to Obey | Canonical Exemplar to Imitate |
|---|---|---|
| **SQLC & Audit Loop** | Author queries in `coderd/database/queries/*.sql` using `sqlc.narg` for optional filters; run `make gen`; classify any new auditable column in `enterprise/audit/table.go` (`ActionTrack`, `ActionIgnore`, `ActionSecret`); re-run `make gen` (`CLM-025`, `CLM-029`). | [E: coderd/database/chatfiles.go:L14-L59 · LinkChatFiles] [E: enterprise/audit/diff.go:L77-L82 · Diff] |
| **`InTx` Transaction Purity** | Inside `db.InTx(func(tx database.Store) error { ... }, opts)`, call **only** `tx.*` (never outer `api.Database` / `p.db`), never write HTTP responses or send notifications/audits inside the closure, and return results via local variables returned on commit (`CLM-027`, `DRF-026`). | [E: coderd/aibridgedserver/aibridgedserver.go:L447-L514 · Server.recordTokenUsageAndSpend] |
| **`dbauthz` & System Actors** | Wrap every new `database.Store` method in `coderd/database/dbauthz/dbauthz.go`, re-prepare `*Authorized*` filters from `ActorFromContext(ctx)`, use narrowest `As*` subject (never wildcard `*` for read-only actors), and add `MethodTestSuite` + `NoActorErrorTest` cases (`ADR-0002`). | [E: coderd/database/dbauthz/dbauthz.go:L9974-L10000 · querier.GetAuthorizedTemplates] [E: coderd/database/dbauthz/mcptokensauth_test.go:L90-L139 · TestMCPServerUserTokensAuth] |
| **Migrations (`000602+`)** | Never edit `000001`..`000601`; write paired `{num}_{slug}.up.sql` and `.down.sql` compatible with single-transaction `pgTxnDriver` (recreate enums instead of `ALTER TYPE ADD VALUE` + immediate use), with non-widening rollbacks (`ADR-0007`). | [E: coderd/database/migrations/migrate.go:L94-L140 · Up] |

## 3. Frontend Conventions (`site/` & `FE1` through `FE10`)

Full rule definitions live in `.claude/docs/FRONTEND_PATTERNS.md` [E: .claude/docs/FRONTEND_PATTERNS.md:L1-L268 · Frontend Patterns (FE rules)]:
- **`FE1` (Testing Split):** Behavioral logic (callbacks, API payloads, router navigation, URL/origin blocking) goes in `*.test.tsx` (`Vitest` + `userEvent`) with **zero** `.toBeInTheDocument()` / `.toBeVisible()` assertions. Visual states go in `*.stories.tsx` (Storybook + Pixel) with **zero** `expect(...)` assertions inside `play`.
- **`FE2` (Strict Types):** Reuse `site/src/api/typesGenerated.ts`; never write `any`, `as unknown as`, or `!` non-null assertions.
- **`FE3` & `FE4` (Reuse & Comments):** Reuse `site/src/components/` shadcn/Tailwind v4 semantic tokens (zero `dark:` prefix); delete unused props/helpers; write concise substantive comments explaining *why*, never edit history.
- **`FE5` & `FE6` (State Matrix & A11y):** Handle initial loading, empty, real `<ErrorAlert error={query.error} />`, refetch preservation (avoid `enableReinitialize: true` on live forms), and permission-denied states; use `React.useId()`, `<button>` popover triggers, Radix `Tabs`, and `aria-label` on icon buttons.
- **`FE7` & `FE8` (React Query & Effects):** Route all server reads/writes through `site/src/api/queries/*` exported key factories scoped by `organizationName`; invalidate caches on both success and partial chained failure; reserve `useEffect` strictly for external subscriptions (WebSockets, DOM listeners).
- **`FE9`, `FE10` & React Compiler:** Use `Mock*` fixtures from `site/src/testHelpers/entities.ts` (never `Math.random()`, `new Date()`, `Object.defineProperty`, or `querySelector`); inside `site/src/pages/AgentsPage/` and `site/src/modules/aiModels/`, omit manual `useMemo`/`useCallback` (`babel-plugin-react-compiler`) [E: site/vite.config.mts:L21-L26 · reactCompilerInclude].
