# Module Dossier: `coderd-aibridge`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-aibridge`

## Purpose

The `coderd/aibridge` module provides shared primitives for Coder's AI Bridge and AI Gateway subsystems: HTTP governance headers and token extraction (`aibridge.go`), AWS Bedrock settings translation (`bedrock.go`), in-process request context propagation and `TransportFactory` (`factory.go`), standalone replica API key generation (`keys`), user/group AI spend budget and period resolution (`budget`), and embedded model price book seeding (`prices`, `pricebook`, `providers`) [E: coderd/aibridge/aibridge.go:1-81 · ExtractAuthToken; coderd/aibridge/bedrock.go:19-40 · BedrockConfig; coderd/aibridge/factory.go:10-136 · TransportFactory; coderd/aibridge/budget/budget.go:1-134 · ResolveUserAIBudget; coderd/aibridge/prices/prices.go:1-41 · Seed].

## Public interface

- Root package (`aibridge.go`, `bedrock.go`, `factory.go`):
  - Headers & route constants: `HeaderCoderToken`, `HeaderCoderRequestID`, `HeaderAgentFirewallSessionID`, `HeaderAgentFirewallSequenceNumber`, `AIGatewayRootPath`, `AIBridgeRootPath`, Copilot & ChatGPT provider/host constants [E: coderd/aibridge/aibridge.go:17-55 · HeaderCoderToken].
  - `func IsBYOK(header http.Header) bool`, `func ExtractAuthToken(header http.Header) string` [E: coderd/aibridge/aibridge.go:59-81 · ExtractAuthToken].
  - `func BedrockConfig(baseURL string, bedrock *codersdk.AIProviderBedrockSettings) *aibridgeconfig.AWSBedrock` [E: coderd/aibridge/bedrock.go:19-40 · BedrockConfig].
  - Context propagation types and helpers: `Attribution` (`WithAttribution`, `AttributionFromContext`), `RequestOrganization` (`WithRequestOrganization`, `RequestOrganizationFromContext`), `Source` (`SourceAgents`, `WithSource`, `SourceFromContext`), `WithDelegatedAPIKeyID`, `DelegatedAPIKeyIDFromContext`, `WithDelegatedAttribution`, `DelegatedAttributionFromContext` [E: coderd/aibridge/factory.go:11-117 · Attribution].
  - `type TransportFactory interface { TransportFor(providerName string, source Source) (http.RoundTripper, error) }` [E: coderd/aibridge/factory.go:134-136 · TransportFactory].
- Budget resolution (`budget/budget.go`, `budget/period.go`):
  - `type Store interface`, `type EffectiveGroup struct`, `type Limit struct` [E: coderd/aibridge/budget/budget.go:20-44 · EffectiveGroup].
  - `func ResolveUserAIBudget(ctx context.Context, db Store, userID uuid.UUID, organizationID uuid.NullUUID, policy codersdk.AIBudgetPolicy) (EffectiveGroup, bool, error)` [E: coderd/aibridge/budget/budget.go:58-102 · ResolveUserAIBudget].
  - `func ResolveUserEffectiveGroup(ctx context.Context, db Store, userID uuid.UUID, organizationID uuid.NullUUID, policy codersdk.AIBudgetPolicy) (EffectiveGroup, bool, error)` [E: coderd/aibridge/budget/budget.go:109-134 · ResolveUserEffectiveGroup].
  - `type PeriodWindow struct`, `func CurrentPeriod(now time.Time, period codersdk.AIBudgetPeriod) (PeriodWindow, error)` [E: coderd/aibridge/budget/period.go:14-32 · CurrentPeriod].
- Key generation (`keys/keys.go`):
  - `KeyPrefixLength = 11`, `KeyLength = 43`, `func New(name string) (database.InsertAIGatewayKeyParams, string, error)` [E: coderd/aibridge/keys/keys.go:11-43 · New].
- Pricing & providers (`prices/prices.go`, `prices/pricebook/pricebook.go`, `prices/providers/providers.go`):
  - `func Seed(ctx context.Context, db database.Store) error`, `func SeedFromBytes(ctx context.Context, db database.Store, data []byte) error` [E: coderd/aibridge/prices/prices.go:22-41 · SeedFromBytes].
  - `type Row struct`, `type Key struct`, `func Parse(data []byte) ([]Row, error)`, `func Write(w io.Writer, rows []Row) error`, `func (r Row) Key() Key`, `func (r Row) SamePrices(other Row) bool` [E: coderd/aibridge/prices/pricebook/pricebook.go:15-64 · Row].
  - `var Supported []database.AIProviderType`, `func SupportedStrings() []string` [E: coderd/aibridge/prices/providers/providers.go:10-28 · Supported].

## Internal structure and key flows

1. **Auth header & BYOK extraction (`aibridge.go`)**:
   - `IsBYOK` checks for a non-empty `X-Coder-AI-Governance-Token` header; `ExtractAuthToken` inspects `X-Coder-AI-Governance-Token`, then `Authorization: Bearer <token>` (case-insensitive scheme via `strings.Fields`), then `X-Api-Key` [E: coderd/aibridge/aibridge.go:59-81 · ExtractAuthToken].
2. **In-process delegation & context attribution (`factory.go`)**:
   - Attaches trusted `Attribution`, `RequestOrganization`, `Source`, and delegated API key ID/attribution onto `context.Context` for `TransportFactory` callers (`coderd/aibridged` and `chatd`) [E: coderd/aibridge/factory.go:19-136 · TransportFactory].
3. **Budget and period resolution (`budget`)**:
   - `ResolveUserAIBudget` checks `db.GetUserAIBudgetOverrideWithOrganization` first; on `sql.ErrNoRows`, switches on `policy` (only `AIBudgetPolicyHighest` supported) and calls `db.GetHighestGroupAIBudgetByUser` [E: coderd/aibridge/budget/budget.go:58-102 · ResolveUserAIBudget].
   - `ResolveUserEffectiveGroup` delegates to `ResolveUserAIBudget` and falls back to `db.GetUserEveryoneFallbackGroup` (returning unlimited `Limit: nil` with `GroupID == OrganizationID == groupID`) [E: coderd/aibridge/budget/budget.go:109-134 · ResolveUserEffectiveGroup].
   - `CurrentPeriod` normalizes `now.UTC()` and returns `[StartOfMonth, StartOfMonth + 1 month)` for `AIBudgetPeriodMonth` [E: coderd/aibridge/budget/period.go:23-32 · CurrentPeriod].
4. **AI Gateway key generation (`keys`)**:
   - Calls `apikey.GenerateSecret(43)`, slices the first `11` bytes as `SecretPrefix`, and builds `database.InsertAIGatewayKeyParams` with a new UUID and hashed secret [E: coderd/aibridge/keys/keys.go:24-43 · New].
5. **Price book seeding (`prices`)**:
   - Embeds `data/prices.json` via `//go:embed`, parses and verifies non-emptiness with `pricebook.Parse`, and calls `db.UpsertAIModelPrices` with `AIModelPriceSourceDefault`, leaving `custom` prices and orphan rows untouched [E: coderd/aibridge/prices/prices.go:15-41 · SeedFromBytes].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/aibridge/config` (`AWSBedrock`, `BedrockProtocol`) [E: coderd/aibridge/bedrock.go:4 · BedrockConfig].
  - `github.com/coder/coder/v2/coderd/apikey`, `coderd/database`, `coderd/database/dbtime`, `coderd/util/ptr`, `codersdk` [E: coderd/aibridge/bedrock.go:5-6 · BedrockConfig; coderd/aibridge/budget/budget.go:14-15 · ResolveUserAIBudget; coderd/aibridge/budget/period.go:8-9 · CurrentPeriod; coderd/aibridge/keys/keys.go:7-8 · New].
  - `coderd/coderdtest`, `coderd/database/dbauthz`, `coderd/database/dbgen`, `coderd/database/dbtestutil`, `coderd/rbac`, `testutil` in tests [E: coderd/aibridge/budget/budget_test.go:14-17 · TestResolveUserAIBudget; coderd/aibridge/prices/prices_test.go:16-22 · TestSeedFromBytes].
- External:
  - `github.com/google/uuid`, `golang.org/x/xerrors` [E: coderd/aibridge/budget/budget.go:11-12 · ResolveUserAIBudget; coderd/aibridge/keys/keys.go:4-5 · New].
  - `github.com/stretchr/testify/require`, `github.com/prometheus/client_golang/prometheus`, `cdr.dev/slog/v3/sloggers/slogtest` in tests [E: coderd/aibridge/prices/prices_test.go:10-13 · TestSeedFromBytes].

## Data

- `prices/data/prices.json` (`8,850` lines, `1,106` items) holds embedded default `(provider, model, input_price, output_price, cache_read_price, cache_write_price)` records generated from `models.dev` via `make gen/aibridge-prices` and `scripts/aibridgepricesgen/overrides.jq` [E: coderd/aibridge/prices/data/README.md:1-13 · AI Bridge price seed; coderd/aibridge/prices/data/prices.json:1-30 · prices.json].
- `pricebook.Row` uses `*int64` pointer fields to distinguish SQL `NULL` (absent price) from explicit `0` (zero cost) [E: coderd/aibridge/prices/pricebook/pricebook.go:9-22 · Row].
- `budget` queries `user_ai_budget_overrides`, `group_ai_budgets`, `group_members_expanded`, and `organization_members` via `budget.Store` [E: coderd/aibridge/budget/budget.go:20-24 · Store].

## Configuration

- Static route prefixes (`AIGatewayRootPath`, `AIBridgeRootPath`), provider/host constants (Copilot Business/Enterprise, ChatGPT), HTTP header names (`X-Coder-AI-Governance-Token`, `X-Coder-AI-Governance-Request-Id`, `X-Coder-Agent-Firewall-*`), and opt-in `providers.Supported` slice (excluding `openai-compat`) [E: coderd/aibridge/aibridge.go:17-55 · HeaderCoderToken; coderd/aibridge/prices/providers/providers.go:5-20 · Supported].
- Bedrock runtime configuration mapped by `BedrockConfig` only when `settings.IsConfigured()` is true [E: coderd/aibridge/bedrock.go:19-40 · BedrockConfig].

## Side effects

- `prices.Seed` / `SeedFromBytes` upserts rows in `ai_model_prices` with `source = 'default'` [E: coderd/aibridge/prices/prices.go:29-41 · SeedFromBytes].
- `keys.New` reads cryptographic entropy via `apikey.GenerateSecret` (no DB write inside `keys.New`) [E: coderd/aibridge/keys/keys.go:24-42 · New].

## Error handling and resilience

- `budget.ResolveUserAIBudget` and `ResolveUserEffectiveGroup` distinguish `sql.ErrNoRows` (returns `ok = false, err = nil`) from database errors and reject unsupported `AIBudgetPolicy` values [E: coderd/aibridge/budget/budget.go:74-101 · ResolveUserAIBudget; coderd/aibridge/budget/budget.go:123-131 · ResolveUserEffectiveGroup].
- `budget.CurrentPeriod` returns an error for unknown `AIBudgetPeriod` values [E: coderd/aibridge/budget/period.go:29-31 · CurrentPeriod].
- `prices.SeedFromBytes` rejects invalid JSON or empty arrays before issuing `UpsertAIModelPrices` [E: coderd/aibridge/prices/prices.go:30-36 · SeedFromBytes].

## Tests

- `budget_test.go`: 26 DB-backed subtests covering `ResolveUserAIBudget` and `ResolveUserEffectiveGroup` across overrides, highest policy, org scoping, tie-breaking, deleted orgs, and Everyone fallback [E: coderd/aibridge/budget/budget_test.go:82-690 · TestResolveUserAIBudget].
- `period_test.go`: 6 subtests covering month boundaries, December rollover, UTC normalization, and unsupported periods [E: coderd/aibridge/budget/period_test.go:13-85 · TestCurrentPeriod].
- `factory_test.go`: `TestAttributionContext` (4 subtests) [E: coderd/aibridge/factory_test.go:13-64 · TestAttributionContext].
- `keys_test.go`: `TestNew` validating length, prefix, and `apikey.ValidateHash` [E: coderd/aibridge/keys/keys_test.go:12-22 · TestNew].
- `pricebook_test.go`: `TestParse`, `TestRowKey`, `TestWrite`, `TestRowSamePrices` [E: coderd/aibridge/prices/pricebook/pricebook_test.go:12-235 · TestParse].
- `prices_test.go`: `TestSeedFromBytes` (9 subtests including `dbauthz.AsAIBridged` and SQL tag sync) and `TestSeed` against embedded `prices.json` [E: coderd/aibridge/prices/prices_test.go:60-407 · TestSeedFromBytes].

## Features implemented here

- AI Bridge / AI Gateway shared HTTP headers, BYOK detection, Bedrock config mapping, in-process delegation context, AI Gateway replica key generation, hierarchical AI spend budget resolution, and embedded model pricing catalog seeder [E: coderd/aibridge/aibridge.go:59-81 · ExtractAuthToken; coderd/aibridge/budget/budget.go:58-134 · ResolveUserEffectiveGroup; coderd/aibridge/prices/prices.go:22-41 · Seed].

## Markers

- `//nolint:gosec // This is a header name, not a credential.` [E: coderd/aibridge/aibridge.go:17 · HeaderCoderToken].
- `// TODO(AIGOV-527): unify effective group resolution in a single place.` [E: coderd/aibridge/budget/budget.go:57 · ResolveUserAIBudget].

## Findings

1. **Missing unit test coverage in root package and `providers`**: `IsBYOK`, `ExtractAuthToken`, `BedrockConfig`, `RequestOrganization` context helpers, `Source` context helpers, `DelegatedAPIKeyID` / `DelegatedAttribution` context helpers, and `providers.SupportedStrings` have zero unit tests in `coderd/aibridge` [E: coderd/aibridge/aibridge.go:59-81 · ExtractAuthToken; coderd/aibridge/bedrock.go:19-40 · BedrockConfig; coderd/aibridge/factory.go:48-117 · WithDelegatedAPIKeyID; coderd/aibridge/prices/providers/providers.go:22-28 · SupportedStrings].
2. **Typo in context key identifier `deletedAPIKeyIDCtxKey`**: `factory.go` names the delegated API key context key `deletedAPIKeyIDCtxKey` instead of `delegatedAPIKeyIDCtxKey` [E: coderd/aibridge/factory.go:84-108 · WithDelegatedAPIKeyID].
3. **Asymmetric `Attribution` validity checks**: `AttributionFromContext` returns `ok = false` when `WorkspaceID == uuid.Nil`, whereas `DelegatedAttributionFromContext` returns `ok = true` even when `WorkspaceID == uuid.Nil` (intentionally overloaded to signal delegated authentication presence) [E: coderd/aibridge/factory.go:28-31 · AttributionFromContext; coderd/aibridge/factory.go:111-117 · DelegatedAttributionFromContext].
4. **Dead constant-comparison guards and unchecked `name` in `keys.New`**: Checks `len(secret) != KeyLength` and `KeyLength < KeyPrefixLength` operate on fixed constants, while empty `name` is accepted without validation [E: coderd/aibridge/keys/keys.go:11-43 · New].
5. **`SeedFromBytes` passes raw JSON bytes straight to SQL**: `SeedFromBytes` parses `data` with `pricebook.Parse` only to check validity and non-emptiness, then passes the unnormalized `data` slice to `db.UpsertAIModelPrices`, so duplicate `(provider, model)` keys or extra JSON fields are handled solely by Postgres [E: coderd/aibridge/prices/prices.go:29-41 · SeedFromBytes].
6. **Single-variant policy and period implementations**: `ResolveUserAIBudget` only implements `AIBudgetPolicyHighest` and `CurrentPeriod` only implements `AIBudgetPeriodMonth` [E: coderd/aibridge/budget/budget.go:79-101 · ResolveUserAIBudget; coderd/aibridge/budget/period.go:25-31 · CurrentPeriod].

## Doc discrepancies

- `prices/data/README.md` accurately describes the `make gen/aibridge-prices` pipeline and `prices.json` [E: coderd/aibridge/prices/data/README.md:1-13 · AI Bridge price seed].

## Completeness

- Total files in module: `17` (`15` `FULL`, `2` `STRUCTURED`, `0` `CATALOG`).
- `FULL` files read completely (`lines_read == lines`): `15 / 15` (`2,109 / 2,109` lines).
- `STRUCTURED` files accounted for: `2 / 2` (`8,863` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/aibridge/aibridge.go` | SOURCE | FULL | 81 | 81 | Governance headers, provider hosts, `IsBYOK`, `ExtractAuthToken` |
| `coderd/aibridge/bedrock.go` | SOURCE | FULL | 40 | 40 | `BedrockConfig` mapper from SDK settings |
| `coderd/aibridge/budget/budget.go` | SOURCE | FULL | 134 | 134 | `ResolveUserAIBudget`, `ResolveUserEffectiveGroup` |
| `coderd/aibridge/budget/budget_test.go` | TEST | FULL | 690 | 690 | DB-backed budget and fallback resolution tests |
| `coderd/aibridge/budget/period.go` | SOURCE | FULL | 32 | 32 | `PeriodWindow`, `CurrentPeriod` |
| `coderd/aibridge/budget/period_test.go` | TEST | FULL | 85 | 85 | UTC month window boundary and rollover tests |
| `coderd/aibridge/factory.go` | SOURCE | FULL | 136 | 136 | Request attribution/org/source/delegated context & `TransportFactory` |
| `coderd/aibridge/factory_test.go` | TEST | FULL | 64 | 64 | `TestAttributionContext` |
| `coderd/aibridge/keys/keys.go` | SOURCE | FULL | 43 | 43 | `New` AI Gateway replica key generator |
| `coderd/aibridge/keys/keys_test.go` | TEST | FULL | 22 | 22 | `TestNew` hash and prefix assertions |
| `coderd/aibridge/prices/data/README.md` | GENERATED | STRUCTURED | 13 | 13 | `make gen/aibridge-prices` generator docs (`PARSED`) |
| `coderd/aibridge/prices/data/prices.json` | DATA_FIXTURE | STRUCTURED | 8850 | 8850 | Generated JSON array with 1,106 price entries (`PARSED`) |
| `coderd/aibridge/prices/pricebook/pricebook.go` | SOURCE | FULL | 71 | 71 | `Row`, `Key`, `Parse`, `Write`, `SamePrices` |
| `coderd/aibridge/prices/pricebook/pricebook_test.go` | TEST | FULL | 235 | 235 | Null vs. zero JSON round-trip and comparison tests |
| `coderd/aibridge/prices/prices.go` | SOURCE | FULL | 41 | 41 | Embedded `prices.json` loader, `Seed`, `SeedFromBytes` |
| `coderd/aibridge/prices/prices_test.go` | TEST | FULL | 407 | 407 | Seeder idempotency, custom price preservation, RBAC, embedded JSON tests |
| `coderd/aibridge/prices/providers/providers.go` | SOURCE | FULL | 28 | 28 | `Supported` priceable AI providers list |
