# Enterprise CLI Deep Read: Shard 1 of 2

- **Module:** `enterprise-cli` (`enterprise/cli`)
- **Pinned SHA:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Shard Scope:** 90 FULL files, 14,842 total lines (14,842 lines read)
- **Breakdown:** 23 `SOURCE` files (4,307 lines), 34 `TEST` files (9,708 lines), 33 `DATA_FIXTURE` files (827 lines)

## Shard Summary

`enterprise/cli` extends the AGPL CLI (`github.com/coder/coder/v2/cli.RootCmd`) via struct embedding in `RootCmd` [E: enterprise/cli/root.go:L8-L10 · RootCmd]. It replaces or augments core commands (`server`, `provisioner`, `exp`) and registers enterprise-only top-level command groups: `ai-gateway`, `agent-firewall` (plus hidden deprecated `boundary`), `workspace-proxy`, `features`, `licenses`, `groups`, `prebuilds`, hidden `provisionerd`, and `external-workspaces` [E: enterprise/cli/root.go:L12-L43 · RootCmd.enterpriseOnly].

Heavy daemon/server runtimes (`aibridgeproxyd.go`, `aigatewaystart.go`, `exp_scaletest_agentfake.go`, `provisionerdaemonstart.go`, `proxyserver.go`, `server.go`, `server_dbcrypt.go`) are guarded behind `//go:build !slim`. Companion `//go:build slim` stubs (`aigatewaystart_slim.go`, `provisionerdaemonstart_slim.go`, `proxyserver_slim.go`) register hidden `RawArgs: true` placeholders that call `agplcli.SlimUnsupported` and return `nil` [E: enterprise/cli/aigatewaystart_slim.go:L10-L24 · RootCmd.aiGatewayStart].

This shard also contains enterprise integration tests validating AGPL CLI commands (`create`, `start`, `restart`, `update`, `stop`, `schedule`, `templates create/edit/list`, `organization`, `organization members`, `organization settings`, `sharing`) under enterprise licenses, multi-organization setups, custom RBAC roles, prebuilds, and database encryption.

## Public API, CLI Subcommands, and Flags

### Exported Entrypoints
- `RootCmd` struct embedding `agplcli.RootCmd` [E: enterprise/cli/root.go:L8-L10 · RootCmd]
- `(*RootCmd).EnterpriseSubcommands() []*serpent.Command` combines `CoreSubcommands()` with `enterpriseOnly()` [E: enterprise/cli/root.go:L40-L43 · RootCmd.EnterpriseSubcommands]
- `(*RootCmd).Server(_ func()) *serpent.Command` wraps AGPL `Server` with enterprise DERP mesh key generation, Postgres/slog auditor, trial generator, dormancy checks, DB encryption ciphers, Tallyman usage publisher, usage cron (`ai-seats`), usage generator, optional in-memory `aibridgeproxyd`, and the `dbcrypt` subcommand tree [E: enterprise/cli/server.go:L32-L187 · RootCmd.Server]
- `(*RootCmd).AGPLExperimental() []*serpent.Command` shadows embedded method to inject `agentfake` under `exp scaletest` (`!slim` only) [E: enterprise/cli/exp_scaletest_agentfake.go:L25-L33 · RootCmd.AGPLExperimental]

### Subcommand Tree Covered in Shard 1

| Command Path | Aliases / Visibility | Key Flags & Env Vars | Citation |
|---|---|---|---|
| `coder ai-gateway start` | `!slim` full / `slim` hidden stub | `--key` (`CODER_AI_GATEWAY_KEY`), `--key-file` (`CODER_AI_GATEWAY_KEY_FILE`), `--http-address` (`CODER_AI_GATEWAY_HTTP_ADDRESS`, default `127.0.0.1:4001`), `--tls-cert-file`, `--tls-key-file`, plus allowlisted `aiGatewayInheritedEnvs` (Logging, Tracing, Config, AI Gateway, Prometheus) | [E: enterprise/cli/aigatewaystart.go:L59-L252 · RootCmd.aiGatewayStart] |
| `coder ai-gateway keys create <name>` | public | `-o/--output` (`text\|json`) | [E: enterprise/cli/aigateway.go:L44-L83 · RootCmd.aiGatewayKeysCreate] |
| `coder ai-gateway keys list` | `ls` | `-c/--column`, `-o/--output` (`table\|json`) | [E: enterprise/cli/aigateway.go:L85-L125 · RootCmd.aiGatewayKeysList] |
| `coder ai-gateway keys delete <name\|id>` | `rm` | `-y/--yes` | [E: enterprise/cli/aigateway.go:L127-L169 · RootCmd.aiGatewayKeysDelete] |
| `coder agent-firewall [args...]` | wraps `github.com/coder/boundary/cli` | Inherits boundary flags (`--allow`, `--config`, `--jail-type`, `--proxy-port`, etc.); gates via `FeatureBoundary` entitlement unless `CHILD=true` | [E: enterprise/cli/boundary.go:L65-L88 · RootCmd.agentFirewall] |
| `coder boundary [args...]` | hidden, deprecated | Same as `agent-firewall`; prints deprecation notice | [E: enterprise/cli/boundary.go:L92-L113 · RootCmd.boundaryAlias] |
| `coder exp ai-model-prices list` | experimental | `--provider`, `--model`, `--source` (`default\|custom\|all`), `-c/--column`, `-o/--output` (`table\|json`) | [E: enterprise/cli/exp_aimodelprices.go:L79-L170 · RootCmd.aiModelPricesList] |
| `coder exp ai-model-prices update [file\|-]` | experimental | `--provider`, `--model`, `--input-price`, `--output-price`, `--cache-read-price`, `--cache-write-price`, `-y/--yes` | [E: enterprise/cli/exp_aimodelprices.go:L172-L282 · RootCmd.aiModelPricesUpdate] |
| `coder exp scaletest agentfake` | `!slim` experimental | `--template` (required), `--owner`, `--prometheus-address` (`0.0.0.0:21112`), `--expected-agents`, `--expected-agents-tolerance`, `--connection-report-interval` (`30s`), `--connection-report-duration` (`5s`), `--postgres-url` (`CODER_PG_CONNECTION_URL`, required), `--postgres-connection-auth` | [E: enterprise/cli/exp_scaletest_agentfake.go:L35-L205 · RootCmd.scaletestAgentFake] |
| `coder external-workspaces create [workspace]` | extends `r.Create` | Requires 1 arg and `--template`; validates `version.HasExternalAgent` in `BeforeCreate` and prints external agent attach scripts in `AfterCreate` | [E: enterprise/cli/externalworkspaces.go:L47-L94 · RootCmd.externalWorkspaceCreate] |
| `coder external-workspaces agent-instructions [user/]workspace[.agent]` | public | `-o/--output` (`text\|json`) | [E: enterprise/cli/externalworkspaces.go:L97-L150 · RootCmd.externalWorkspaceAgentInstructions] |
| `coder external-workspaces list` | `ls` | Workspace filter flags (`-a/--all`, `--search`), `-c/--column`, `-o/--output`; appends `has_external_agent:true` | [E: enterprise/cli/externalworkspaces.go:L152-L220 · RootCmd.externalWorkspaceList] |
| `coder features list` | `feature`, `ls` | `-c/--column`, `-o/--output` (`table\|json`) | [E: enterprise/cli/features.go:L18-L103 · RootCmd.featuresList] |
| `coder groups create\|list\|edit\|delete` | `group` | `-O/--org`; `create`: `-u/--avatar-url`, `--display-name`; `list`: `-c/--column`, `-o/--output`; `edit`: `-n/--name`, `-u/--avatar-url`, `--display-name`, `-a/--add-users`, `-r/--rm-users` | [E: enterprise/cli/groups.go:L5-L22 · RootCmd.groups] |
| `coder licenses add\|list\|delete` | `license`, `ls`, `del` | `add`: `-f/--file`, `-l/--license`, `--debug`, `-o/--output`; `list`: `-c/--column`, `-o/--output`; `delete`: `-o/--output` | [E: enterprise/cli/licenses.go:L23-L256 · RootCmd.licenses] |
| `coder prebuilds pause\|resume` | `prebuild` | No flags; calls `PutPrebuildsSettings` with `ReconciliationPaused` `true`/`false` | [E: enterprise/cli/prebuilds.go:L13-L91 · RootCmd.prebuilds] |
| `coder provisioner start` / `provisionerd start` | `provisionerd` hidden | `-c/--cache-dir`, `-t/--tag`, `--poll-interval` (deprecated), `--poll-jitter` (deprecated), `--psk` (deprecated, use `--key`), `--key`, `--name`, `--verbose`, `--log-*`, `--prometheus-*`, `--experiments`, `-O/--org` | [E: enterprise/cli/provisionerdaemons.go:L7-L33 · RootCmd.provisionerDaemons], [E: enterprise/cli/provisionerdaemonstart.go:L38-L396 · RootCmd.provisionerDaemonStart] |
| `coder provisioner keys create\|list\|delete` | `key`, `ls` | `-O/--org`; `create`: `-t/--tag`; `list`: `-c/--column`, `-o/--output`; `delete`: `-y/--yes` | [E: enterprise/cli/provisionerkeys.go:L16-L197 · RootCmd.provisionerKeys] |
| `coder workspace-proxy server` | `!slim` full / `slim` hidden stub | `--proxy-session-token` (required), `--primary-access-url` (required), `--derp-only`, plus `codersdk.IsWorkspaceProxies` deployment values | [E: enterprise/cli/proxyserver.go:L49-L386 · RootCmd.proxyServer] |
| `coder server dbcrypt rotate\|decrypt\|delete` | `!slim` | `rotate`: `--postgres-url`, `--postgres-connection-auth`, `--new-key`, `--old-keys`, `-y/--yes`; `decrypt`: `--postgres-url`, `--postgres-connection-auth`, `--keys`, `-y/--yes`; `delete`: `--postgres-url` (`CODER_EXTERNAL_TOKEN_ENCRYPTION_POSTGRES_URL`), `--postgres-connection-auth`, `-y/--yes` | [E: enterprise/cli/server_dbcrypt.go:L23-L398 · RootCmd.dbcryptCmd] |

## Dependencies

- **Internal Coder Packages:** `cli`, `cli/clilog`, `cli/cliui`, `cli/cliutil`, `codersdk`, `codersdk/drpcsdk`, `coderd`, `coderd/aibridge`, `coderd/aibridged`, `coderd/database`, `coderd/database/awsiamrds`, `coderd/database/dbauthz`, `coderd/httpmw`, `coderd/prometheusmetrics`, `coderd/tracing`, `coderd/workspaceapps/appurl`, `aibridge`, `aibridge/intercept/apidump`, `aibridge/metrics`, `cryptorand`, `provisioner/terraform`, `provisionerd`, `provisionerd/proto`, `provisionersdk`, `provisionersdk/proto`, `tailnet`.
- **Enterprise Packages:** `enterprise/aibridgeproxyd`, `enterprise/audit`, `enterprise/audit/backends`, `enterprise/coderd`, `enterprise/coderd/dormancy`, `enterprise/coderd/usage`, `enterprise/dbcrypt`, `enterprise/scaletest/agentfake`, `enterprise/trialer`, `enterprise/wsproxy`.
- **External Libraries:** `github.com/coder/serpent`, `github.com/coder/pretty`, `github.com/coder/retry`, `github.com/coder/quartz`, `github.com/coder/boundary/cli`, `cdr.dev/slog/v3`, `github.com/prometheus/client_golang/prometheus`, `go.opentelemetry.io/otel`, `github.com/coreos/go-systemd/daemon`, `github.com/charmbracelet/lipgloss`, `github.com/dustin/go-humanize`, `github.com/mattn/go-isatty`, `github.com/fatih/color`, `github.com/google/uuid`, `tailscale.com/derp`, `tailscale.com/types/key`, `golang.org/x/xerrors`.

## Findings: Bugs, Security Risks, Debt, and Discrepancies

### Security & Entitlements
1. **SEC / Key Exposure in Confirmation Prompt:** `dbcryptRotateCmd` prints raw base64-encoded encryption keys (`flags.New` and `flags.Old`) verbatim in the confirmation prompt text before prompting [E: enterprise/cli/server_dbcrypt.go:L84-L91 · RootCmd.dbcryptRotateCmd]. Terminal scrollback, audit logs, or CI logs capture sensitive encryption key material instead of key digests.
2. **SEC / Client-Side Entitlement Bypass via `CHILD=true`:** `agentFirewall` and `boundaryAlias` skip `verifyLicense` whenever `os.Getenv("CHILD") == "true"` [E: enterprise/cli/boundary.go:L15-L17 · isChild], [E: enterprise/cli/boundary.go:L76-L82 · RootCmd.agentFirewall]. Because the license check is enforced client-side in the CLI wrapper, any user can bypass the `FeatureBoundary` license check by running `CHILD=true coder agent-firewall ...`.
3. **Inconsistent Secret Handling in `proxyserver`:** `proxyServer` intentionally disables `ReadHeaderTimeout` on its `http.Server` (with `//nolint:gosec`) due to historical websocket/dev-tunnel issues, leaving it exposed to slow-header DoS [E: enterprise/cli/proxyserver.go:L289-L302 · RootCmd.proxyServer].

### Correctness Bugs
4. **BUG / Cross-User External Workspace Creation Failure:** `externalWorkspaceCreate` attaches an `AfterCreate` hook that fetches the newly created workspace via `client.WorkspaceByOwnerAndName(ctx, codersdk.Me, workspace.Name, ...)` [E: enterprise/cli/externalworkspaces.go:L60-L64 · RootCmd.externalWorkspaceCreate]. Because it inherits `coder create` (whose help text explicitly advertises `coder create <username>/<workspace_name>` [E: enterprise/cli/testdata/coder_external-workspaces_create_--help.golden:L8-L10 · help]), creating an external workspace for another user fails in `AfterCreate` with 404 or returns the wrong user's workspace.
5. **BUG / Single-Agent Truncation in `fetchExternalAgents`:** `fetchExternalAgents` only inspects `resource.Agents[0]` for each `coder_external_agent` resource, silently dropping any additional agents on multi-agent resources [E: enterprise/cli/externalworkspaces.go:L230-L247 · fetchExternalAgents].
6. **BUG / Silent Drop of Unknown Emails & Unpaginated User Scan in `groupEdit`:** `convertToUserIDs` silently ignores any syntactically valid email address not present in `users` instead of returning an error [E: enterprise/cli/groupedit.go:L136-L144 · convertToUserIDs]. Furthermore, `groupEdit` unconditionally calls `client.Users(ctx, codersdk.UsersRequest{})` even when `--add-users` and `--rm-users` are empty, and relies on default pagination which can miss users on large deployments [E: enterprise/cli/groupedit.go:L64-L77 · RootCmd.groupEdit].
7. **BUG / CRLF License File Rejection:** `licenseAdd` strips only spaces and `\n` via `strings.Trim(license, " \n")` before `validJWT` [E: enterprise/cli/licenses.go:L110-L114 · RootCmd.licenseAdd]. Files with Windows CRLF line endings (`\r\n`) or trailing tabs fail validation with `Invalid license`.
8. **BUG / `dbcrypt delete` Misleading Destructive Prompt & Inconsistent Env Var:** `dbcryptDeleteCmd` warns only that OAuth and Git auth tokens will be deleted [E: enterprise/cli/server_dbcrypt.go:L201-L205 · RootCmd.dbcryptDeleteCmd], omitting `user_secrets`, `gitsshkey` private keys, `chat_mcp_servers`, `ai_providers` settings/keys, and `user_ai_provider_keys` (confirmed deleted/cleared by tests [E: enterprise/cli/server_dbcrypt_test.go:L189-L202 · TestServerDBCrypt]). Additionally, `deleteFlags` binds `--postgres-url` to `CODER_EXTERNAL_TOKEN_ENCRYPTION_POSTGRES_URL` while `rotateFlags` and `decryptFlags` bind to `CODER_PG_CONNECTION_URL` [E: enterprise/cli/server_dbcrypt.go:L251-L256 · rotateFlags.attach], [E: enterprise/cli/server_dbcrypt.go:L374-L379 · deleteFlags.attach].
9. **BUG / `dbcrypt decrypt` Copy-Paste Error Context:** `dbcryptDecryptCmd` wraps `dbcrypt.Decrypt` errors with `"rotate ciphers: %w"` instead of `"decrypt ciphers: %w"` [E: enterprise/cli/server_dbcrypt.go:L174-L176 · RootCmd.dbcryptDecryptCmd].
10. **BUG / `validateProvisionerDaemonName` Length & Single-Char Mismatch:** `validateProvisionerDaemonName` checks `len(name) > 64` but applies regex `^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]$`, which enforces a max length of 63 (not 64) and rejects valid 1-character hostnames [E: enterprise/cli/provisionerdaemonstart.go:L398-L406 · validateProvisionerDaemonName].
11. **BUG / `ai-model-prices update` Sends Unchanged Rows and Rounds `>= $0.01`:** `aiModelPricesUpdate` sends the entire `requested` slice to `UpsertAIModelPrices` even when only a subset changed in `diffAIModelPrices` [E: enterprise/cli/exp_aimodelprices.go:L256-L278 · RootCmd.aiModelPricesUpdate]. Also `formatMicros` only preserves sub-cent decimals for `*price < 10_000` ($0.01), rounding values such as `$0.0155` to `$0.02` [E: enterprise/cli/exp_aimodelprices.go:L531-L540 · formatMicros].

### Lifecycle & Resource Leaks
12. **LEAK / Uncleaned Temp Dir in `provisionerDaemonStart`:** `os.MkdirTemp("", "provisionerd")` creates a temporary working directory for Terraform that is never removed with `os.RemoveAll` on exit [E: enterprise/cli/provisionerdaemonstart.go:L170-L174 · RootCmd.provisionerDaemonStart].
13. **LEAK / Goroutine Leak & Close Order in `server.go`:** `dormancy.CheckInactiveUsers` is spawned during option struct construction before decoding `ExternalTokenEncryptionKeys` or calling `coderd.New`; any subsequent startup error leaks the dormancy goroutine without invoking `CheckInactiveUsersCancelFunc` [E: enterprise/cli/server.go:L98-L127 · RootCmd.Server]. Also `multiCloser.Close` closes resources in FIFO order (`api` before `publisher`, `usageCron`, `usageGenerator`, `aibridgeproxyd`) instead of LIFO, and `usageCron.Register` error is ignored [E: enterprise/cli/server.go:L152-L157 · RootCmd.Server], [E: enterprise/cli/server.go:L199-L207 · multiCloser.Close].
14. **DEBT / Double/Triple Closing in `proxyServer`:** Almost every resource in `proxyServer` (`topCancel`, `logCloser`, `http.DefaultClient`, `httpServers`, `httpClient`, `pprof`/`prometheus` servers, `shutdownConns`, `httpServer`) is both `defer`-closed AND registered in `closers` which is called both explicitly at L368 and via `defer closers.Close()` at L117 [E: enterprise/cli/proxyserver.go:L116-L196 · RootCmd.proxyServer], [E: enterprise/cli/proxyserver.go:L356-L368 · RootCmd.proxyServer]. Comment at L353 states a 5s shutdown timeout while L356 uses `3*time.Second`.
15. **DEBT / Global Prometheus Registry in `exp_scaletest_agentfake`:** `scaletestAgentFake` registers `agentfake.NewMetrics(prometheus.DefaultRegisterer)`, which panics if invoked more than once in the same process [E: enterprise/cli/exp_scaletest_agentfake.go:L120-L121 · RootCmd.scaletestAgentFake].

### Documentation, Debt, and Test Bugs
16. **TEST BUG / Reversed `assert.Contains` Arguments in `licenses_test.go`:** Line 211 asserts `assert.Contains(t, testWarning, stderr.String())` with arguments reversed; since `stderr.String()` is empty when JSON output is `"[]"`, `strings.Contains("This is a test warning", "")` vacuously passes without testing anything [E: enterprise/cli/licenses_test.go:L210-L212 · TestLicensesListReal]. Lines 150 and 263 similarly reverse arguments in `assert.Contains` [E: enterprise/cli/licenses_test.go:L150-L150 · TestLicensesAddReal], [E: enterprise/cli/licenses_test.go:L263-L263 · TestLicensesDeleteReal].
17. **DEBT / Hardcoded Static Ports in Prometheus Tests:** `TestProvisionerDaemon_PrometheusEnabled` hardcodes port `32001` [E: enterprise/cli/provisionerdaemonstart_test.go:L458-L463 · TestProvisionerDaemon_PrometheusEnabled] and `TestWorkspaceProxy_Server_PrometheusEnabled` hardcodes port `32002` [E: enterprise/cli/proxyserver_test.go:L59-L64 · TestWorkspaceProxy_Server_PrometheusEnabled], disabling parallel execution.
18. **DEBT / Deprecations, Unused Fields, and Doc Drift:**
    - `aibridgeproxyd.go` carries `TODO(deprecation)` to remove `coder_aibridgeproxyd_` metric alias in v2.37 (AIGOV-447) [E: enterprise/cli/aibridgeproxyd.go:L48-L52 · newAIBridgeProxyDaemon].
    - `resolveAIGatewayKey` doc comment states "If neither is set, an empty string is returned." whereas the code returns `keyFlagsMissingErr` [E: enterprise/cli/aigatewaystart.go:L551-L559 · resolveAIGatewayKey].
    - `deleteFlags.Confirm` in `server_dbcrypt.go` is unused [E: enterprise/cli/server_dbcrypt.go:L365-L369 · deleteFlags].
    - `externalWorkspaces()` attaches `orgContext` on the parent command even though `list` and `agent-instructions` ignore it [E: enterprise/cli/externalworkspaces.go:L26-L44 · RootCmd.externalWorkspaces].
    - `featuresList` has no `Short` description (renders blank in `coder features --help`) [E: enterprise/cli/features.go:L40-L44 · RootCmd.featuresList].
    - `groupEdit` has a flag description typo (`"Remove users to the group."`) and ignores `CODER_DISPLAY_NAME` env changes because it checks `ParsedFlags().Lookup("display-name").Changed` [E: enterprise/cli/groupedit.go:L60-L62 · RootCmd.groupEdit], [E: enterprise/cli/groupedit.go:L115-L119 · RootCmd.groupEdit].
    - `provisionerDaemonStart` retains deprecated ignored flags `--poll-interval` and `--poll-jitter` [E: enterprise/cli/provisionerdaemonstart.go:L307-L319 · RootCmd.provisionerDaemonStart].

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `enterprise/cli/aibridgeproxyd.go` | 176 | 176 | SOURCE | FULL | `!slim` in-memory `aibridgeproxyd` daemon bootstrap, pubsub reload wiring, target URL resolution, and `classifyProviderRow` first-wins hostname routing. |
| `enterprise/cli/aibridgeproxyd_internal_test.go` | 156 | 156 | TEST | FULL | Unit tests for `resolveAIGatewayProxyTarget` and every branch of `classifyProviderRow` (enabled, disabled, empty/malformed URL, duplicate hostname, lowercasing). |
| `enterprise/cli/aigateway.go` | 194 | 194 | SOURCE | FULL | `coder ai-gateway` parent command and `keys create/list/delete` subcommands with name-over-ID key lookup. |
| `enterprise/cli/aigateway_test.go` | 264 | 264 | TEST | FULL | Integration tests for `ai-gateway keys` CRUD, UUID-name collision precedence, invalid key name, JSON output, and member RBAC denial. |
| `enterprise/cli/aigatewaystart.go` | 568 | 568 | SOURCE | FULL | `!slim` `coder ai-gateway start` standalone AI Gateway server: option inheritance, DRPC daemon lifecycle, initial/watch provider reload, `/healthz` & `/readyz`, tracing middleware, graceful shutdown ordering. |
| `enterprise/cli/aigatewaystart_internal_test.go` | 641 | 641 | TEST | FULL | Internal unit tests for `loadProviders` retries, health/readiness transitions, graceful shutdown ordering, key flag resolution, tracing middleware, and `aiGatewayInheritedEnvs` drift guard. |
| `enterprise/cli/aigatewaystart_slim.go` | 24 | 24 | SOURCE | FULL | `slim` hidden stub for `ai-gateway start` printing `SlimUnsupported` and returning `nil`. |
| `enterprise/cli/aigatewaystart_test.go` | 1063 | 1063 | TEST | FULL | End-to-end tests for `ai-gateway start`: proxying LLM traffic, reverse-proxy experiment & MCP fallback, invalid/revoked key exit, chaos-proxy reconnect, parked/streaming disconnect behavior, YAML config, and content-recording/SIEM export. |
| `enterprise/cli/boundary.go` | 113 | 113 | SOURCE | FULL | `coder agent-firewall` and hidden deprecated `boundary` commands wrapping `github.com/coder/boundary/cli` with `FeatureBoundary` entitlement check (skipped when `CHILD=true`). |
| `enterprise/cli/boundary_test.go` | 321 | 321 | TEST | FULL | Tests for `agent-firewall` and `boundary` help output, entitlement checks (entitled, not entitled, disabled, AGPL 404), and `CHILD=true` bypass. |
| `enterprise/cli/create_test.go` | 631 | 631 | TEST | FULL | Enterprise tests for `coder create` across multiple organizations (ambiguous template names, `--org`, owner non-member access) and preset prebuild claiming vs `--preset None`. |
| `enterprise/cli/exp_aimodelprices.go` | 540 | 540 | SOURCE | FULL | Experimental `coder exp ai-model-prices list` and `update` (file, stdin, or single-model flags) with diff preview, confirmation prompt, and micro-unit dollar formatting. |
| `enterprise/cli/exp_aimodelprices_internal_test.go` | 131 | 131 | TEST | FULL | Unit tests for `formatMicros` dollar formatting and `diffAIModelPrices` addition/change/no-op classification. |
| `enterprise/cli/exp_aimodelprices_test.go` | 567 | 567 | TEST | FULL | Integration tests for `exp ai-model-prices update` and `list`: invalid flag combos, stdin/file/flag upserts, confirmation default yes, diff previews, reapply no-op, price-book overrides, and source/provider filters. |
| `enterprise/cli/exp_scaletest_agentfake.go` | 205 | 205 | SOURCE | FULL | `!slim` `AGPLExperimental` override adding `coder exp scaletest agentfake` to supervise fake external agents via direct Postgres connection and Prometheus metrics. |
| `enterprise/cli/externalworkspaces.go` | 270 | 270 | SOURCE | FULL | `coder external-workspaces` (`create`, `agent-instructions`, `list`) extending `r.Create` with external-agent validation and attach-command formatting. |
| `enterprise/cli/externalworkspaces_test.go` | 520 | 520 | TEST | FULL | Integration tests for `external-workspaces create`, `list` (table/JSON/empty), and `agent-instructions` (text/JSON/error cases). |
| `enterprise/cli/features.go` | 129 | 129 | SOURCE | FULL | `coder features list` displaying enterprise license features and entitlements in table or JSON format, with AGPL 404 handling. |
| `enterprise/cli/features_test.go` | 61 | 61 | TEST | FULL | Tests for `features list` in table and JSON formats on an unlicensed enterprise deployment. |
| `enterprise/cli/groupcreate.go` | 86 | 86 | SOURCE | FULL | `coder groups create <name>` with org context, `--avatar-url`, `--display-name`, and client-side name/display-name validation. |
| `enterprise/cli/groupcreate_test.go` | 53 | 53 | TEST | FULL | Integration test for `groups create` by a user-admin with `--avatar-url`. |
| `enterprise/cli/groupdelete.go` | 54 | 54 | SOURCE | FULL | `coder groups delete <name>` resolving group by org and name then deleting by ID. |
| `enterprise/cli/groupdelete_test.go` | 70 | 70 | TEST | FULL | Integration tests for `groups delete` success and missing-argument error. |
| `enterprise/cli/groupedit.go` | 150 | 150 | SOURCE | FULL | `coder groups edit <name>` supporting rename, avatar/display-name updates, and user add/remove via UUID or email translation. |
| `enterprise/cli/groupedit_test.go` | 102 | 102 | TEST | FULL | Integration tests for `groups edit` (OK, invalid user identifier, missing arg). |
| `enterprise/cli/grouplist.go` | 98 | 98 | SOURCE | FULL | `coder groups list` rendering organization groups with member emails in table or JSON format. |
| `enterprise/cli/grouplist_test.go` | 145 | 145 | TEST | FULL | Integration tests for `groups list` default name sorting, built-in `Everyone` group, and JSON output. |
| `enterprise/cli/groups.go` | 22 | 22 | SOURCE | FULL | `coder groups` (`group` alias) parent command wiring `create`, `list`, `edit`, and `delete`. |
| `enterprise/cli/licenses.go` | 256 | 256 | SOURCE | FULL | `coder licenses` (`add`, `list`, `delete`) with JWT regex check, file/stdin/flag/secret-prompt input, `--debug`, and human expiry enrichment. |
| `enterprise/cli/licenses_test.go` | 377 | 377 | TEST | FULL | Fake HTTP server and real enterprise server tests for `licenses add/list/delete` (flags, prompt, file, stdin, debug, JSON, errors). |
| `enterprise/cli/main_test.go` | 17 | 17 | TEST | FULL | `TestMain` starting `testutil.StartStallDetector(5s)` and `testutil.StartMemoryGuardFromEnv()`. |
| `enterprise/cli/organization_test.go` | 551 | 551 | TEST | FULL | Enterprise tests for `organization roles create/update`, `organizations show` across multiple orgs, and `organizations edit --default-org-member-roles`. |
| `enterprise/cli/organizationmembers_test.go` | 164 | 164 | TEST | FULL | Enterprise tests for `organization members remove`, `list` (custom role display names), and `edit-roles`. |
| `enterprise/cli/organizationsettings_test.go` | 165 | 165 | TEST | FULL | Enterprise tests for `organization settings set/show` for `groupsync`, `rolesync`, and `organization-sync`. |
| `enterprise/cli/prebuilds.go` | 91 | 91 | SOURCE | FULL | `coder prebuilds` (`pause`, `resume`) toggling `ReconciliationPaused` via `PutPrebuildsSettings`. |
| `enterprise/cli/prebuilds_test.go` | 488 | 488 | TEST | FULL | Tests for `prebuilds pause/resume` (RBAC, licensing, idempotency, help) and `schedule start/stop/extend` rejection on unclaimed prebuilds vs success after claiming. |
| `enterprise/cli/provisionerdaemons.go` | 33 | 33 | SOURCE | FULL | Extends AGPL `Provisioners()` with `start` and `keys`, and provides hidden backwards-compatible `provisionerd` command group. |
| `enterprise/cli/provisionerdaemonstart.go` | 406 | 406 | SOURCE | FULL | `!slim` `provisioner start` daemon runner: auth via user/PSK/provisioner-key, in-memory Terraform DRPC server, Prometheus endpoint, graceful stop vs interrupt shutdown. |
| `enterprise/cli/provisionerdaemonstart_slim.go` | 24 | 24 | SOURCE | FULL | `slim` hidden stub for `provisioner start` printing `SlimUnsupported` and returning `nil`. |
| `enterprise/cli/provisionerdaemonstart_test.go` | 542 | 542 | TEST | FULL | Integration tests for `provisionerd start` using PSK, user session tokens (user/org scope), provisioner keys (tags, errors, multi-org), and Prometheus metrics. |
| `enterprise/cli/provisionerkeys.go` | 197 | 197 | SOURCE | FULL | `coder provisioner keys` (`create`, `list`, `delete`) with org context, tag parsing, table/JSON listing, and delete confirmation prompt. |
| `enterprise/cli/provisionerkeys_test.go` | 100 | 100 | TEST | FULL | End-to-end CRUD test for `provisioner keys create/ls/delete` verifying key format validation and tag display. |
| `enterprise/cli/proxyserver.go` | 392 | 392 | SOURCE | FULL | `!slim` `workspace-proxy server` command configuring HTTP/TLS listeners, header transport, wildcard app URLs, real-IP, pprof, Prometheus, `wsproxy.New`, systemd notify, and shutdown. |
| `enterprise/cli/proxyserver_slim.go` | 25 | 25 | SOURCE | FULL | `slim` hidden stub for `workspace-proxy server` printing `SlimUnsupported` and returning `nil`. |
| `enterprise/cli/proxyserver_test.go` | 144 | 144 | TEST | FULL | Tests for `wsproxy server` custom `--header`/`--header-command` forwarding and Prometheus endpoint exposure. |
| `enterprise/cli/root.go` | 43 | 43 | SOURCE | FULL | Defines enterprise `RootCmd` embedding `agplcli.RootCmd`, assembling `enterpriseOnly()`, `enterpriseExperimental()`, and `EnterpriseSubcommands()`. |
| `enterprise/cli/root_internal_test.go` | 26 | 26 | TEST | FULL | Golden-file CLI help regression test runner (`TestEnterpriseCommandHelp`) covering `enterpriseOnly()` commands. |
| `enterprise/cli/root_test.go` | 79 | 79 | TEST | FULL | `newCLI` test helper, `TestEnterpriseHandlersOK` handler validation, and `TestCheckWarnings` license-expiry stderr warnings for privileged vs regular users. |
| `enterprise/cli/server.go` | 207 | 207 | SOURCE | FULL | `!slim` enterprise `Server` override wiring DERP mesh key lock/generation, Postgres/slog auditor, trialer, dormancy check, `dbcrypt` ciphers, Tallyman publisher, usage cron/generator, `aibridgeproxyd`, and `dbcrypt` subcommand. |
| `enterprise/cli/server_dbcrypt.go` | 398 | 398 | SOURCE | FULL | `!slim` `coder server dbcrypt` (`rotate`, `decrypt`, `delete`) direct-Postgres key rotation, decryption, and destructive wipe subcommands. |
| `enterprise/cli/server_dbcrypt_test.go` | 496 | 496 | TEST | FULL | End-to-end Postgres tests for `server dbcrypt rotate/decrypt/delete` across all encrypted tables plus live `server` AI provider key encryption verification. |
| `enterprise/cli/server_test.go` | 81 | 81 | TEST | FULL | Smoke test (`TestServer_Single`) launching enterprise `coder server` against test Postgres and asserting `/healthz` returns `OK`. |
| `enterprise/cli/sharing_test.go` | 390 | 390 | TEST | FULL | Enterprise tests for `coder sharing share/status/remove` with groups (single, multiple, admin role, no member PII leakage). |
| `enterprise/cli/start_test.go` | 300 | 300 | TEST | FULL | Enterprise tests for `start`, `restart`, `stop`, and `update` enforcing `require_active_version`, activating dormant workspaces, and checking template-version permissions. |
| `enterprise/cli/templatecreate_test.go` | 202 | 202 | TEST | FULL | Enterprise tests for `templates create` and `push` covering `--require-active-version`, workspace cleanup TTLs, unlicensed error, and second-org custom role. |
| `enterprise/cli/templateedit_test.go` | 315 | 315 | TEST | FULL | Enterprise tests for `templates edit` covering `--require-active-version`, entitlement denial, workspace cleanup TTLs, and non-overwriting of omitted defaults. |
| `enterprise/cli/templatelist_test.go` | 67 | 67 | TEST | FULL | Enterprise test verifying `templates list --output=json` returns templates across multiple organizations for a site-wide template admin. |
| `enterprise/cli/testdata/coder_--help.golden` | 106 | 106 | DATA_FIXTURE | FULL | Golden help snapshot for enterprise root command (`coder --help`) listing enterprise subcommands and global options. |
| `enterprise/cli/testdata/coder_agent-firewall_--help.golden` | 76 | 76 | DATA_FIXTURE | FULL | Golden help snapshot for `coder agent-firewall --help` showing inherited boundary flags and env vars. |
| `enterprise/cli/testdata/coder_ai-gateway_--help.golden` | 13 | 13 | DATA_FIXTURE | FULL | Golden help snapshot for `coder ai-gateway --help`. |
| `enterprise/cli/testdata/coder_ai-gateway_keys_--help.golden` | 14 | 14 | DATA_FIXTURE | FULL | Golden help snapshot for `coder ai-gateway keys --help`. |
| `enterprise/cli/testdata/coder_ai-gateway_keys_create_--help.golden` | 13 | 13 | DATA_FIXTURE | FULL | Golden help snapshot for `coder ai-gateway keys create --help`. |
| `enterprise/cli/testdata/coder_ai-gateway_keys_delete_--help.golden` | 15 | 15 | DATA_FIXTURE | FULL | Golden help snapshot for `coder ai-gateway keys delete --help`. |
| `enterprise/cli/testdata/coder_ai-gateway_keys_list_--help.golden` | 18 | 18 | DATA_FIXTURE | FULL | Golden help snapshot for `coder ai-gateway keys list --help`. |
| `enterprise/cli/testdata/coder_ai-gateway_start_--help.golden` | 152 | 152 | DATA_FIXTURE | FULL | Golden help snapshot for `coder ai-gateway start --help` including standalone and inherited AI Gateway, Config, Logging, Prometheus, and Tracing options. |
| `enterprise/cli/testdata/coder_external-workspaces_--help.golden` | 18 | 18 | DATA_FIXTURE | FULL | Golden help snapshot for `coder external-workspaces --help`. |
| `enterprise/cli/testdata/coder_external-workspaces_agent-instructions_--help.golden` | 13 | 13 | DATA_FIXTURE | FULL | Golden help snapshot for `coder external-workspaces agent-instructions --help`. |
| `enterprise/cli/testdata/coder_external-workspaces_create_--help.golden` | 84 | 84 | DATA_FIXTURE | FULL | Golden help snapshot for `coder external-workspaces create --help` showing inherited `coder create` flags and usage example. |
| `enterprise/cli/testdata/coder_external-workspaces_list_--help.golden` | 24 | 24 | DATA_FIXTURE | FULL | Golden help snapshot for `coder external-workspaces list --help`. |
| `enterprise/cli/testdata/coder_features_--help.golden` | 14 | 14 | DATA_FIXTURE | FULL | Golden help snapshot for `coder features --help` (note blank `list` short description). |
| `enterprise/cli/testdata/coder_features_list_--help.golden` | 16 | 16 | DATA_FIXTURE | FULL | Golden help snapshot for `coder features list --help`. |
| `enterprise/cli/testdata/coder_groups_--help.golden` | 17 | 17 | DATA_FIXTURE | FULL | Golden help snapshot for `coder groups --help`. |
| `enterprise/cli/testdata/coder_groups_create_--help.golden` | 19 | 19 | DATA_FIXTURE | FULL | Golden help snapshot for `coder groups create --help`. |
| `enterprise/cli/testdata/coder_groups_delete_--help.golden` | 15 | 15 | DATA_FIXTURE | FULL | Golden help snapshot for `coder groups delete --help`. |
| `enterprise/cli/testdata/coder_groups_edit_--help.golden` | 28 | 28 | DATA_FIXTURE | FULL | Golden help snapshot for `coder groups edit --help`. |
| `enterprise/cli/testdata/coder_groups_list_--help.golden` | 19 | 19 | DATA_FIXTURE | FULL | Golden help snapshot for `coder groups list --help`. |
| `enterprise/cli/testdata/coder_licenses_--help.golden` | 16 | 16 | DATA_FIXTURE | FULL | Golden help snapshot for `coder licenses --help`. |
| `enterprise/cli/testdata/coder_licenses_add_--help.golden` | 22 | 22 | DATA_FIXTURE | FULL | Golden help snapshot for `coder licenses add --help`. |
| `enterprise/cli/testdata/coder_licenses_delete_--help.golden` | 15 | 15 | DATA_FIXTURE | FULL | Golden help snapshot for `coder licenses delete --help`. |
| `enterprise/cli/testdata/coder_licenses_list_--help.golden` | 18 | 18 | DATA_FIXTURE | FULL | Golden help snapshot for `coder licenses list --help`. |
| `enterprise/cli/testdata/coder_prebuilds_--help.golden` | 24 | 24 | DATA_FIXTURE | FULL | Golden help snapshot for `coder prebuilds --help`. |
| `enterprise/cli/testdata/coder_prebuilds_pause_--help.golden` | 9 | 9 | DATA_FIXTURE | FULL | Golden help snapshot for `coder prebuilds pause --help`. |
| `enterprise/cli/testdata/coder_prebuilds_resume_--help.golden` | 9 | 9 | DATA_FIXTURE | FULL | Golden help snapshot for `coder prebuilds resume --help`. |
| `enterprise/cli/testdata/coder_provisioner_--help.golden` | 17 | 17 | DATA_FIXTURE | FULL | Golden help snapshot for `coder provisioner --help`. |
| `enterprise/cli/testdata/coder_provisioner_jobs_--help.golden` | 15 | 15 | DATA_FIXTURE | FULL | Golden help snapshot for `coder provisioner jobs --help`. |
| `enterprise/cli/testdata/coder_provisioner_jobs_cancel_--help.golden` | 13 | 13 | DATA_FIXTURE | FULL | Golden help snapshot for `coder provisioner jobs cancel --help`. |
| `enterprise/cli/testdata/coder_provisioner_jobs_list_--help.golden` | 30 | 30 | DATA_FIXTURE | FULL | Golden help snapshot for `coder provisioner jobs list --help`. |
| `enterprise/cli/testdata/coder_provisioner_keys_--help.golden` | 16 | 16 | DATA_FIXTURE | FULL | Golden help snapshot for `coder provisioner keys --help`. |
| `enterprise/cli/testdata/coder_provisioner_keys_create_--help.golden` | 16 | 16 | DATA_FIXTURE | FULL | Golden help snapshot for `coder provisioner keys create --help`. |
| `enterprise/cli/testdata/coder_provisioner_keys_delete_--help.golden` | 18 | 18 | DATA_FIXTURE | FULL | Golden help snapshot for `coder provisioner keys delete --help`. |
