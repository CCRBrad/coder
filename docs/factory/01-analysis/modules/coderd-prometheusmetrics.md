# Module Dossier: `coderd-prometheusmetrics`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-prometheusmetrics`

## Purpose

Implements `coderd` Prometheus metric collectors, periodic database scrapers, staged vector collectors (`CachedGaugeVec`), metric prefix aliasing (`NewMetricAliasRegisterer`), dynamic agent metric aggregation (`MetricsAggregator`), and template/app/parameter insights scraping (`insights.MetricsCollector`) [E: coderd/prometheusmetrics/prometheusmetrics.go:32-723 · Agents; coderd/prometheusmetrics/aggregator.go:45-521 · MetricsAggregator; coderd/prometheusmetrics/collector.go:19-94 · CachedGaugeVec; coderd/prometheusmetrics/insights/metricscollector.go:27-257 · MetricsCollector].

## Public interface

- `package prometheusmetrics`:
  - `func ActiveUsers(ctx, logger, registerer, db, duration) (func(), error)` (`coderd_api_active_users_duration_hour`) [E: coderd/prometheusmetrics/prometheusmetrics.go:32-77 · ActiveUsers].
  - `func Users(ctx, logger, clk, registerer, db, duration) (func(), error)` (`coderd_api_total_user_count`) [E: coderd/prometheusmetrics/prometheusmetrics.go:80-128 · Users].
  - `func Workspaces(ctx, logger, registerer, db, duration) (func(), error)` (`coderd_api_workspace_latest_build`, `coderd_workspace_latest_build_status`, `coderd_workspace_creation_total`) [E: coderd/prometheusmetrics/prometheusmetrics.go:131-246 · Workspaces].
  - `func Agents(ctx, logger, registerer, db, coordinator, derpMapFn, agentInactiveDisconnectTimeout, duration) (func(), error)` (`coderd_agents_up`, `coderd_agents_connections`, `coderd_agents_connection_latencies_seconds`, `coderd_agents_apps`, `coderd_prometheusmetrics_agents_execution_seconds`) [E: coderd/prometheusmetrics/prometheusmetrics.go:249-430 · Agents].
  - `func AgentStats(ctx, logger, registerer, db, initialCreateAfter, duration, aggregateByLabels, usage) (func(), error)` (`coderd_agentstats_*`, `coderd_prometheusmetrics_agentstats_execution_seconds`) [E: coderd/prometheusmetrics/prometheusmetrics.go:433-679 · AgentStats].
  - `func Experiments(registerer, active) error` (`coderd_experiments`) and `func BuildInfo(registerer, version, revision) error` (`coderd_build_info`) [E: coderd/prometheusmetrics/prometheusmetrics.go:682-723 · Experiments].
  - `type CachedGaugeVec struct`, `type VectorOperation int` (`VectorOperationAdd`, `VectorOperationSet`), `func NewCachedGaugeVec`, `Describe`, `Collect`, `WithLabelValues`, `Commit` [E: coderd/prometheusmetrics/collector.go:19-94 · CachedGaugeVec].
  - `var MetricLabelValueEncoder`, `type MetricsAggregator struct`, `type AgentMetricLabels struct`, `func NewMetricsAggregator`, `func WithClock`, `Run`, `Describe`, `Collect`, `Update` [E: coderd/prometheusmetrics/aggregator.go:38-521 · MetricsAggregator].
  - `func NewMetricAliasRegisterer(base, canonicalPrefix, aliasPrefixes...) prometheus.Registerer` [E: coderd/prometheusmetrics/metricalias.go:14-52 · NewMetricAliasRegisterer].
- `package insights` (`coderd/prometheusmetrics/insights`):
  - `type MetricsCollector struct`, `func NewMetricsCollector(db, logger, timeWindow, tickInterval) (*MetricsCollector, error)` (requires `timeWindow >= 5m`), `Run`, `Describe`, `Collect` (`coderd_insights_templates_active_users`, `coderd_insights_applications_usage_seconds`, `coderd_insights_parameters`) [E: coderd/prometheusmetrics/insights/metricscollector.go:22-257 · MetricsCollector].

## Internal structure and key flows

1. **Agent metric ingestion & dynamic aggregation (`MetricsAggregator`)**:
   - `MetricsAggregator.Run` runs a single-actor event loop on `pproflabel.ServiceAgentMetricAggregator` handling `updateCh` (buffer `4096`), `collectCh` (buffer `10`), and `cleanupTicker` (default `2m`) [E: coderd/prometheusmetrics/aggregator.go:29-36 · defaultMetricsCleanupInterval; coderd/prometheusmetrics/aggregator.go:281-390 · MetricsAggregator.Run].
   - `Update` snapshots `ma.clock.Now()` and enqueues an `updateRequest` non-blockingly (`select` with `default` dropping when full); the loop stores/updates entries in `store` keyed by `(username, workspaceName, agentName, templateName, metricName, encodedLabels)` and refreshes `expiryDate` [E: coderd/prometheusmetrics/aggregator.go:97-114 · hashKey; coderd/prometheusmetrics/aggregator.go:292-316 · MetricsAggregator.Run; coderd/prometheusmetrics/aggregator.go:505-521 · MetricsAggregator.Update].
   - On `Collect`, if `len(aggregateByLabels) == len(agentmetrics.LabelAll)`, all stored metrics are converted via `asPrometheus` (using a `descCache` keyed by `name|baseLabels|extraLabels` and stack buffer `scratch [16]string`); otherwise `labelAggregator` sums values by `model.LabelSet.FastFingerprint()` over `aggregateByLabels` [E: coderd/prometheusmetrics/aggregator.go:227-279 · labelAggregator; coderd/prometheusmetrics/aggregator.go:317-361 · MetricsAggregator.Run; coderd/prometheusmetrics/aggregator.go:418-475 · MetricsAggregator.asPrometheus].
2. **Staged snapshot gauges (`CachedGaugeVec`) & periodic DB scrapers (`prometheusmetrics.go`)**:
   - `CachedGaugeVec` buffers `WithLabelValues` (`Add`/`Set`) operations under a mutex and atomically resets/applies them on `Commit()`, preventing partial scrapes during multi-row DB updates [E: coderd/prometheusmetrics/collector.go:19-94 · CachedGaugeVec].
   - `Agents` runs as `dbauthz.AsSystemRestricted(ctx)`, queries `GetWorkspaceAgentsForMetrics` and `GetWorkspaceAppsByAgentIDs`, inspects `(*coordinator.Load()).Node(agentID)` for DERP latencies mapped against `derpMapFn()`, and commits 4 `CachedGaugeVec`s [E: coderd/prometheusmetrics/prometheusmetrics.go:310-415 · Agents].
   - `AgentStats` filters out `template` via `filterAcceptableAgentLabels`, emits static `coderd_agentstats_app_info`, polls `GetWorkspaceAgentUsageStatsAndLabels` (if `usage`) or `GetWorkspaceAgentStatsAndLabels` since `createdAfter`, decodes `SessionCounts` via `codersdk.DecodeAppMap`, and commits gauges only when `len(stats) > 0` [E: coderd/prometheusmetrics/prometheusmetrics.go:433-674 · AgentStats].
   - `Workspaces`, `Users`, and `ActiveUsers` poll DB state on tickers; `Experiments` and `BuildInfo` set static gauges at registration time [E: coderd/prometheusmetrics/prometheusmetrics.go:32-246 · Workspaces; coderd/prometheusmetrics/prometheusmetrics.go:682-723 · BuildInfo].
3. **Insights collector (`insights.MetricsCollector`)**:
   - `Run` triggers an immediate nanosecond tick, fetches template, app, and parameter insights concurrently (`errgroup` limit 3), resolves template names and organization names via `GetTemplatesWithFilter` and `GetOrganizations`, folds excess unregistered session apps via `codersdk.FoldUnregisteredSessionApps`, and swaps an `atomic.Pointer[insightsData]` read lock-free by `Collect` [E: coderd/prometheusmetrics/insights/metricscollector.go:77-257 · MetricsCollector.Run].
4. **Metric prefix aliasing (`NewMetricAliasRegisterer`)**:
   - Wraps `prometheus.WrapRegistererWithPrefix` for `canonicalPrefix` plus `aliasPrefixes`, rolling back partial registrations on error [E: coderd/prometheusmetrics/metricalias.go:14-52 · NewMetricAliasRegisterer].

## Dependencies

- Internal:
  - `coderd/agentmetrics`, `coderd/database`, `coderd/database/dbauthz`, `coderd/database/dbtime`, `coderd/pproflabel`, `coderd/util/slice`, `codersdk`, `tailnet` [E: coderd/prometheusmetrics/aggregator.go:15-17 · MetricsAggregator; coderd/prometheusmetrics/prometheusmetrics.go:20-25 · Agents; coderd/prometheusmetrics/insights/metricscollector.go:15-18 · MetricsCollector].
  - Test helpers: `coderd/coderdtest{,/promhelp}`, `coderd/database/{dbgen,dbtestutil}`, `coderd/workspaceapps`, `coderd/workspacestats`, `codersdk/agentsdk`, `cryptorand`, `provisioner/echo`, `provisionersdk/proto`, `tailnet/tailnettest`, `testutil` [E: coderd/prometheusmetrics/prometheusmetrics_test.go:24-41 · TestAgents; coderd/prometheusmetrics/insights/metricscollector_test.go:22-32 · TestCollectInsights].
- External:
  - `github.com/prometheus/client_golang/prometheus`, `github.com/prometheus/common/model`, `github.com/google/uuid`, `github.com/coder/quartz`, `cdr.dev/slog/v3`, `golang.org/x/sync/errgroup`, `golang.org/x/xerrors`, `tailscale.com/tailcfg` [E: coderd/prometheusmetrics/aggregator.go:10-18 · MetricsAggregator; coderd/prometheusmetrics/prometheusmetrics.go:14-26 · Agents; coderd/prometheusmetrics/insights/metricscollector.go:9-14 · MetricsCollector].
  - Test deps: `github.com/prometheus/client_model/go`, `github.com/google/go-cmp/cmp`, `github.com/stretchr/testify/{assert,require}` [E: coderd/prometheusmetrics/aggregator_test.go:13-15 · TestUpdateMetrics_MetricsDoNotExpire; coderd/prometheusmetrics/insights/metricscollector_test.go:13-18 · TestCollectInsights].

## Data

- In-memory stores: `MetricsAggregator.store` (`map[metricKey]annotatedMetric`) and `descCache` (`map[string]descCacheEntry`), `CachedGaugeVec.records` (`[]vectorRecord`), and lock-free `insights.MetricsCollector.data` (`atomic.Pointer[insightsData]`) [E: coderd/prometheusmetrics/aggregator.go:45-61 · MetricsAggregator; coderd/prometheusmetrics/collector.go:19-24 · CachedGaugeVec; coderd/prometheusmetrics/insights/metricscollector.go:33-46 · insightsData].
- Database queries: `GetAPIKeysLastUsedAfter`, `GetUsers`, `GetWorkspacesForWorkspaceMetrics`, `GetRegularWorkspaceCreateMetrics`, `GetWorkspaceAgentsForMetrics`, `GetWorkspaceAppsByAgentIDs`, `GetWorkspaceAgentStatsAndLabels`, `GetWorkspaceAgentUsageStatsAndLabels`, `GetTemplateInsightsByTemplate`, `GetTemplateAppInsightsByTemplate`, `GetTemplateParameterInsights`, `GetTemplatesWithFilter`, `GetOrganizations` [E: coderd/prometheusmetrics/prometheusmetrics.go:61-603 · AgentStats; coderd/prometheusmetrics/insights/metricscollector.go:102-165 · MetricsCollector.Run].

## Configuration

- Refresh intervals: `defaultRefreshRate = 1m` (`Users` defaults to `5m`), `defaultMetricsCleanupInterval = 2m`, `insights.NewMetricsCollector` minimum `timeWindow = 5m` [E: coderd/prometheusmetrics/prometheusmetrics.go:29-84 · Users; coderd/prometheusmetrics/aggregator.go:35 · defaultMetricsCleanupInterval; coderd/prometheusmetrics/insights/metricscollector.go:59-68 · NewMetricsCollector].
- Channel capacities: `sizeCollectCh = 10`, `sizeUpdateCh = 4096`; label aggregation via `aggregateByLabels` and `usage` flag in `AgentStats` [E: coderd/prometheusmetrics/aggregator.go:32-33 · sizeUpdateCh; coderd/prometheusmetrics/prometheusmetrics.go:433-442 · AgentStats].

## Side effects

- `ActiveUsers`, `Users`, `Workspaces`, `Agents`, `AgentStats`, `MetricsAggregator.Run`, and `insights.MetricsCollector.Run` spawn background goroutines and register Prometheus metrics on the provided `prometheus.Registerer` [E: coderd/prometheusmetrics/prometheusmetrics.go:51-674 · AgentStats; coderd/prometheusmetrics/aggregator.go:286-385 · MetricsAggregator.Run; coderd/prometheusmetrics/insights/metricscollector.go:197-209 · MetricsCollector.Run].
- `insights/metricscollector.go:183` mutates the `SessionAppUsageSeconds` map on DB rows in-place via `codersdk.FoldUnregisteredSessionApps` [E: coderd/prometheusmetrics/insights/metricscollector.go:182-185 · MetricsCollector.Run].

## Error handling and resilience

- DB errors in periodic loops log warnings/errors and continue on the next tick; `Workspaces` resets gauges on `sql.ErrNoRows` [E: coderd/prometheusmetrics/prometheusmetrics.go:173-207 · Workspaces].
- `AgentStats` logs malformed `SessionCounts` JSON per agent and preserves the previous snapshot when queries return errors or empty windows [E: coderd/prometheusmetrics/prometheusmetrics.go:626-665 · AgentStats].
- `NewMetricAliasRegisterer.Register` rolls back previously registered prefixes if a later prefix fails [E: coderd/prometheusmetrics/metricalias.go:24-34 · metricAliasRegisterer.Register].

## Tests

- `aggregator_internal_test.go` (`94` lines) & `aggregator_test.go` (`725` lines): test `descCache` expiration and timestamp update, non-expiring/expiring agent metrics, label aggregation across 1-3 labels, invalid/empty label aggregation, and benchmarks [E: coderd/prometheusmetrics/aggregator_internal_test.go:17-94 · TestDescCacheTimestampUpdate; coderd/prometheusmetrics/aggregator_test.go:39-725 · Benchmark_MetricsAggregator_Run].
- `collector_test.go` (`141` lines): tests `CachedGaugeVec` `Add`, `Set`, and mixed `Set`+`Add` staging [E: coderd/prometheusmetrics/collector_test.go:16-117 · TestCollector_Set_Add].
- `metricalias_test.go` (`143` lines): tests counter/gauge/histogram prefix aliasing, rollback on duplicate registration, and unregister [E: coderd/prometheusmetrics/metricalias_test.go:13-123 · TestMetricAliasRegisterer].
- `prometheusmetrics_internal_test.go` (`89` lines) & `prometheusmetrics_test.go` (`1,276` lines): test `filterAcceptableAgentLabels`, `asPrometheus` benchmarks, `ActiveUsers`, `Users`, `Workspaces` (`TestWorkspaceLatestBuildTotals`, `TestWorkspaceLatestBuildStatuses`, `TestWorkspaceCreationTotal`), `Agents`, `AgentStats` (golden JSON + session counts + `usage` mode), `Experiments`, and `BuildInfo` [E: coderd/prometheusmetrics/prometheusmetrics_test.go:45-1053 · TestBuildInfo].
- `insights/metricscollector_test.go` (`280` lines): integration tests against real `coderd` + agents + `workspacestats.Reporter` matching `testdata/insights-metrics.json` and overflow folding (`TestCollectInsightsFoldsUnregisteredApps`) [E: coderd/prometheusmetrics/insights/metricscollector_test.go:35-272 · TestCollectInsights].

## Features implemented here

- Full Prometheus telemetry suite for `coderd`: active/total users, workspace build & creation metrics, live agent/DERP/app health gauges, agent network/session stats (including app-family aggregation), experiment/build info gauges, dynamic agent metric forwarding & cardinality aggregation, metric prefix aliasing, and template/app/parameter usage insights [E: coderd/prometheusmetrics/prometheusmetrics.go:32-723 · BuildInfo; coderd/prometheusmetrics/aggregator.go:45-521 · MetricsAggregator; coderd/prometheusmetrics/insights/metricscollector.go:27-257 · MetricsCollector].

## Markers

- `// FIXME errorGroup will be used to fetch insights for apps and parameters` (already implemented) [E: coderd/prometheusmetrics/insights/metricscollector.go:92 · MetricsCollector.Run].
- `// nolint:revive // This will be removed alongside the workspaceusage experiment` on `AgentStats` [E: coderd/prometheusmetrics/prometheusmetrics.go:432 · AgentStats].
- `//nolint:gocritic` on `dbauthz.AsSystemRestricted` in `Users` and `Agents` [E: coderd/prometheusmetrics/prometheusmetrics.go:111 · Users; coderd/prometheusmetrics/prometheusmetrics.go:311 · Agents].
- `// nolint:revive` on `cacheKeyForDesc` [E: coderd/prometheusmetrics/aggregator.go:399 · cacheKeyForDesc].

## Findings

1. **`AgentStats` advances `createdAfter = checkpoint` even when the DB query fails**: `checkpoint := time.Now()` is captured at line 589 and `createdAfter = checkpoint` is executed unconditionally at line 671 even if `db.GetWorkspaceAgentStatsAndLabels` / `GetWorkspaceAgentUsageStatsAndLabels` failed at line 604, permanently skipping stats created before the failed poll [E: coderd/prometheusmetrics/prometheusmetrics.go:589-672 · AgentStats].
2. **`AgentStats` overwrites collapsed series with `VectorOperationSet` while `session_count` uses `VectorOperationAdd`**: When `aggregateByLabels` collapses multiple agents onto one label tuple (e.g., `username`), `agentStatsConnectionCountGauge`, `agentStatsConnectionMedianLatencyGauge`, and `agentStatsSessionCount{JetBrains,ReconnectingPTY,SSH,VSCode}Gauge` use `VectorOperationSet` (overwriting prior agents in the batch), whereas `agentStatsSessionCountGauge` and Rx/Tx bytes use `VectorOperationAdd` [E: coderd/prometheusmetrics/prometheusmetrics.go:620-650 · AgentStats].
3. **`Agents` dereferences `coordinator.Load()` and `derpMap.Regions` without nil guards**: `(*coordinator.Load()).Node(...)` on line 369 and `derpMap.Regions[regionID]` on line 390 will panic if `coordinator` holds a nil pointer or `derpMapFn()` returns `nil` [E: coderd/prometheusmetrics/prometheusmetrics.go:331-390 · Agents].
4. **`labelAggregator.aggregate` produces non-deterministic extra labels and `Run` checks `len(aggregateByLabels) == len(LabelAll)` by length alone**: When `aggregateByLabels` reduces cardinality, `labelAggregator` keys only on `Name` + base labels (ignoring `am.Labels`), so metrics with different extra labels are summed and keep whichever extra labels appeared first in map iteration; additionally, line 331 treats any 4-element `aggregateByLabels` slice as `LabelAll` even if invalid or duplicated [E: coderd/prometheusmetrics/aggregator.go:239-270 · labelAggregator.aggregate; coderd/prometheusmetrics/aggregator.go:331-349 · MetricsAggregator.Run].
5. **`MetricsAggregator.Run` ignores `ma.clock` for `cleanupTicker` and silently drops full-queue updates/collects**: `Run` uses `time.NewTicker(ma.metricsCleanupInterval)` instead of `ma.clock`, even though `WithClock` injects `ma.clock` for `Update` and `cleanupDescCache`; `Update` and `Collect` drop messages when `updateCh` (`4096`) or `collectCh` (`10`) is full [E: coderd/prometheusmetrics/aggregator.go:285 · MetricsAggregator.Run; coderd/prometheusmetrics/aggregator.go:488-521 · MetricsAggregator.Update].
6. **High-cardinality Prometheus labels on workspace, agent, and insights parameter metrics**: `coderd_workspace_latest_build_status`, `coderd_agents_*`, and `coderd_insights_parameters` export `workspace_owner`/`username`, `workspace_name`, `template_version`, and raw `parameter_value` as Prometheus labels, risking series explosion [E: coderd/prometheusmetrics/prometheusmetrics.go:146-293 · Workspaces; coderd/prometheusmetrics/insights/metricscollector.go:24 · parametersDesc].
7. **`Workspaces` registers `coderd_workspace_creation_total` as a `CounterVec` and calls `Reset()` + `Add()` on every tick**: Resetting a Prometheus Counter on every scrape interval violates counter monotonicity when underlying totals change or `sql.ErrNoRows` occurs [E: coderd/prometheusmetrics/prometheusmetrics.go:155-218 · Workspaces].
8. **Buggy test helpers in `collector_test.go` and `time.Sleep` in `aggregator_test.go`**: `collector_test.go` calls `agentsGauge.Collect(ch)` into an unread local channel before `collectAndSortMetrics`, and `collectAndSortMetrics` compares `metrics[i].Label[0]` against `metrics[j].Label[1]` (`username` vs `workspace_name`) inside `sort.Slice`; `aggregator_test.go:288` sleeps `10ms` instead of using a mock clock [E: coderd/prometheusmetrics/collector_test.go:35-38 · TestCollector_Add; coderd/prometheusmetrics/collector_test.go:137-139 · collectAndSortMetrics; coderd/prometheusmetrics/aggregator_test.go:288 · TestUpdateMetrics_MetricsExpire].

## Doc discrepancies

- `coderd/prometheusmetrics/insights/metricscollector.go:92` contains stale `// FIXME errorGroup will be used to fetch insights for apps and parameters`, whereas lines 100-133 already run all three queries inside `errgroup` [E: coderd/prometheusmetrics/insights/metricscollector.go:91-134 · MetricsCollector.Run].
- `coderd/prometheusmetrics/prometheusmetrics.go:248` doc comment on `Agents` says `"Agents tracks the total number of workspaces with labels on status."` (copy-pasted from `Workspaces`), whereas `Agents` tracks active agents, agent connections, DERP latencies, and agent apps [E: coderd/prometheusmetrics/prometheusmetrics.go:248-296 · Agents].
- `coderd/prometheusmetrics/aggregator.go:479-480` comment references `agentMetricsLabels`, while the actual variable is `defaultAgentMetricsLabels` [E: coderd/prometheusmetrics/aggregator.go:477-481 · AgentMetricLabels].

## Completeness

- Total files in module: `14` (`14` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `14 / 14` (`4,566 / 4,566` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/prometheusmetrics/aggregator.go` | SOURCE | FULL | 542 | 542 | `MetricsAggregator`, `labelAggregator`, `descCache`, `asPrometheus` |
| `coderd/prometheusmetrics/aggregator_internal_test.go` | TEST | FULL | 94 | 94 | `descCache` expiry and timestamp update tests |
| `coderd/prometheusmetrics/aggregator_test.go` | TEST | FULL | 725 | 725 | Expiry, label aggregation tests, and `Benchmark_MetricsAggregator_*` |
| `coderd/prometheusmetrics/collector.go` | SOURCE | FULL | 94 | 94 | `CachedGaugeVec` atomic staging wrapper |
| `coderd/prometheusmetrics/collector_test.go` | TEST | FULL | 141 | 141 | `CachedGaugeVec` `Add` and `Set` tests |
| `coderd/prometheusmetrics/insights/metricscollector.go` | SOURCE | FULL | 339 | 339 | `insights.MetricsCollector` scraping template/app/parameter insights |
| `coderd/prometheusmetrics/insights/metricscollector_test.go` | TEST | FULL | 280 | 280 | End-to-end insights collector and overflow folding tests |
| `coderd/prometheusmetrics/insights/testdata/insights-metrics.json` | DATA_FIXTURE | FULL | 16 | 16 | Golden JSON fixture for `TestCollectInsights` |
| `coderd/prometheusmetrics/metricalias.go` | SOURCE | FULL | 52 | 52 | `NewMetricAliasRegisterer` multi-prefix registerer |
| `coderd/prometheusmetrics/metricalias_test.go` | TEST | FULL | 143 | 143 | Alias parity, rollback, and unregister tests |
| `coderd/prometheusmetrics/prometheusmetrics.go` | SOURCE | FULL | 737 | 737 | `ActiveUsers`, `Users`, `Workspaces`, `Agents`, `AgentStats`, `Experiments`, `BuildInfo` |
| `coderd/prometheusmetrics/prometheusmetrics_internal_test.go` | TEST | FULL | 89 | 89 | `TestFilterAcceptableAgentLabels` and `Benchmark_asPrometheus` |
| `coderd/prometheusmetrics/prometheusmetrics_test.go` | TEST | FULL | 1276 | 1276 | DB-backed tests for all collectors and golden `AgentStats` |
| `coderd/prometheusmetrics/testdata/agent-stats.json` | DATA_FIXTURE | FULL | 38 | 38 | Golden JSON fixture for `TestAgentStats` |
