# Coder Root Agent Instructions (Proposed PH-0 Root Adoption)
Title: Proposed Repository Root AGENTS.md (<=150 Lines) | Pack version: 1 | Generated: 2026-11-22T03:17:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../04-engineering/constitution.md](../04-engineering/constitution.md), [orchestration-guide.md](orchestration-guide.md), [handoff-protocol.md](handoff-protocol.md)

## 1. Project Overview
Coder (`github.com/coder/coder/v2`) is a self-hosted Cloud Development Environment (CDE) and control-plane-native AI coding platform (`coderd`, `coderd/x/chatd`, `aibridge`, `provisionerd`, `agent`, `tailnet`, `wsproxy`, and React 19 `site/`). `coderd` is the sole component that connects directly to PostgreSQL; satellite daemons connect over multiplexed WebSocket + `yamux` + Storj `drpc`. Tool-specific files (`CLAUDE.md`, `site/CLAUDE.md`) symlink to `AGENTS.md` / `site/AGENTS.md` rather than duplicating instructions.

## 2. Exact Commands
| Task | Command | Status |
|---|---|---|
| Setup hooks | `git config core.hooksPath scripts/githooks` | Verified |
| Local dev server | `./scripts/develop.sh` (use `--port-offset` in parallel worktrees) | `[UNVERIFIED]` in sandbox |
| Build slim CLI | `go build -tags slim -o /tmp/coder-slim ./cmd/coder` | Verified |
| Build full binary | `make build` | `[UNVERIFIED]` in sandbox |
| Test one Go test | `go test -race -count=1 -run TestName ./path/to/pkg` | Verified |
| Test all Go | `make test` / `make test-race` | `[UNVERIFIED]` full run |
| Lint & architecture | `./scripts/check_architecture.sh && go vet ./...` / `make lint` | Verified (`go vet` + arch) |
| Frontend typecheck & lint | `pnpm --dir site run lint` (`biome`, `oxlint`, `tsc`, `dpdm`, `check-compiler`, `knip`) | `[UNVERIFIED]` in sandbox |
| Frontend unit test | `pnpm --dir site test <pattern>` (`vitest run --project=unit`) | `[UNVERIFIED]` in sandbox |
| DB migrations test | `go test -count=1 ./coderd/database/migrations/...` | `[UNVERIFIED]` in sandbox |
| Codegen (SQLC/OpenAPI/TS) | `make gen` (update `enterprise/audit/table.go` if audit check fails, then `make gen`) | `[UNVERIFIED]` full run |
| Docs lint & manifest | `pnpm run format-docs && pnpm run lint-docs && make gen/docs-manifest` | `[UNVERIFIED]` in sandbox |

## 3. Repository Map & Architecture Rules
- `coderd/` (AGPL control plane) must **never** import `enterprise/`; `codersdk/` must **never** import server/CLI/agent packages (`./scripts/check_architecture.sh`).
- `-tags slim` and production `cmd/coder` binaries must **never** link `coderd/rbac` (`no_slim.go`) or Go `"testing"`.
- Every new tenant DB table requires `organization_id` and org-scoped RBAC/routes unless explicitly allowlisted under `docs/factory/03-architecture/adr/ADR-0006-multi-tenant-organization-scoping-and-exemptions.md`.
- Every `database.Store` method must be wrapped in `coderd/database/dbauthz/dbauthz.go` with `ActorFromContext` enforcement.
- **Human-Owned File:** Do **not** rewrite prose in `coderd/x/chatd/ARCHITECTURE.md`; leave concise `TODO` markers in affected sections.
- **Historical Migrations:** Never edit `coderd/database/migrations/000001..000601`; add new paired `{num}_{slug}.{up,down}.sql` files compatible with single-transaction `pgTxnDriver`.

## 4. Code & Testing Conventions (Canonical Exemplars)
- **Go & Logging:** Uber Go Style Guide; log exclusively with `cdr.dev/slog/v3` (`coderd/httpmw/loggermw/logger.go`); map DB rows via `coderd/database/db2sdk/db2sdk.go`; return OAuth2 errors via `httpapi.WriteOAuth2Error` (`coderd/oauth2provider/pkce.go`).
- **Transactions (`InTx`):** Use only the `tx` handle inside `db.InTx`; never write HTTP responses or emit audits/notifications before commit (`coderd/aibridgedserver/aibridgedserver.go`).
- **Outbound HTTP:** Never mutate `http.DefaultClient`; clone `*http.Client` and cap external bodies with `io.LimitReader`.
- **Go Tests:** Call `t.Parallel()`, inject `quartz.NewMock(t)` (zero `time.Sleep`), and never call `require.*`/`t.FailNow` inside `httptest.Server` handler goroutines.
- **Frontend (`site/`):** Follow `.claude/docs/FRONTEND_PATTERNS.md` (`FE1`-`FE10`) and `site/AGENTS.md`: shadcn + Tailwind v4 semantic tokens (no `dark:`), org-scoped `site/src/api/queries/*` keys, `SafeExternalLink` (`http:`/`https:` only), Vitest + `userEvent` for behavior (no `.toBeInTheDocument()`), Storybook + Pixel for visuals (zero `expect` in `play`), and no manual `useMemo`/`useCallback` in `AgentsPage`/`aiModels`.

## 5. Git, Commit, PR, and Factory Constitution Rules
- **Isolation & Branches:** One task = one worktree + branch `task/t<NNNN>-<slug>` or `issue-<num>-t<NNNN>-<slug>` (never bare `<key>-<number>` tokens that trigger Linear auto-linking) + one PR (`type(scope): summary [T-NNNN]`).
- **Hooks & Safety:** Never pass `--no-verify` or force-push; never commit secrets; never delete, skip, or weaken tests; stay strictly inside your task's `Owns` list; append out-of-scope discoveries to `docs/factory/05-plan/inbox.md`.
- **Zero Forbidden Dashes:** Never emit em dashes (`U+2014`), en dashes (`U+2013`), or spaced double hyphens anywhere.
- **Planning Pack Index:** Start at `docs/factory/00-INDEX.md`, `docs/factory/04-engineering/constitution.md`, and your assigned `docs/factory/05-plan/tasks/T-####.md`.
