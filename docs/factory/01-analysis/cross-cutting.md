# Cross-Cutting Repository Sweep (A4)
Title: Cross-Cutting Repository Sweep | Pack version: 1 | Generated: 2026-11-20T12:26:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [repo-census.md](repo-census.md), [coverage-ledger.csv](coverage-ledger.csv), [findings-register.md](findings-register.md)

## Executive Summary
- Go HTTP route registrations found: **783** in `coderd/` and **184** in `enterprise/coderd/`.
- Frontend route declarations (`<Route path=` / `path:`): **588** under `site/src/`.
- CLI command registrations (`Use:`): **190** under `cli/`.
- Authorization / `dbauthz` call sites: **1489** across Go packages.
- Database surface: **1397** migration files (`coderd/database/migrations/`), **85** SQLC query files (`coderd/database/queries/`), **256** `.InTx(` transaction call sites, **838** `QueryContext`/`ExecContext` sites.
- Configuration surface: **579** distinct `CODER_*` environment variable identifiers detected across Go code; **9** frontend env references (`import.meta.env` / `process.env`).
- Feature flags / Experiments: **536** `Experiment*` references across Go code.
- Redacted working-tree secret scan (`gitleaks dir --redact=100`): **136** candidate hits (all redacted below; triage test fixtures vs real secrets required in A8).

## 1. Security, Auth & RBAC Surface
- Total `dbauthz.As*` / `Authorize(` / `ExtractAPIKey` / `RequirePermission` occurrences: **1489**.
- Primary auth/RBAC packages: `coderd/httpmw/`, `coderd/rbac/`, `coderd/database/dbauthz/`, `coderd/oauth2/`, `coderd/jwtutils/`, `coderd/externalauth/`, `enterprise/coderd/`.

## 2. Redacted Secret Scan (`gitleaks dir --redact=100`)
- Exit code: `0`; Total findings: **136** (0 secrets reproduced).

### Findings by Rule ID
| Rule ID | Count |
|---|---:|
| `generic-api-key` | 112 |
| `private-key` | 18 |
| `github-oauth` | 4 |
| `jwt` | 1 |
| `curl-auth-header` | 1 |

### Findings by Top-Level Directory
| Directory | Count |
|---|---:|
| `provisioner` | 66 |
| `coderd` | 41 |
| `codersdk` | 10 |
| `aibridge` | 5 |
| `scaletest` | 4 |
| `site` | 4 |
| `enterprise` | 2 |
| `scripts` | 2 |
| `agent` | 1 |
| `docs` | 1 |

### Sample Redacted Locations (First 25, No Secret Values)
| File | Line | Rule |
|---|---:|---|
| `agent/agentssh/x11_internal_test.go` | 221 | `generic-api-key` |
| `aibridge/fixtures/openai/responses/streaming/cached_input_tokens.txtar` | 46 | `generic-api-key` |
| `aibridge/fixtures/openai/responses/streaming/codex_example.txtar` | 288 | `generic-api-key` |
| `aibridge/fixtures/openai/responses/streaming/codex_example.txtar` | 291 | `generic-api-key` |
| `aibridge/fixtures/openai/responses/streaming/codex_example.txtar` | 357 | `generic-api-key` |
| `aibridge/intercept/messages/base_internal_test.go` | 1782 | `generic-api-key` |
| `coderd/database/db2sdk/db2sdk_internal_test.go` | 357 | `generic-api-key` |
| `coderd/coderdtest/oidctest/idp.go` | 1797 | `private-key` |
| `coderd/database/migrations/testdata/fixtures/000022_initial_v0.6.6.up.sql` | 39 | `github-oauth` |
| `coderd/database/migrations/testdata/fixtures/000022_initial_v0.6.6.up.sql` | 59 | `private-key` |
| `coderd/database/migrations/testdata/fixtures/000022_initial_v0.6.6.up.sql` | 68 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.6.6/000022_dump_v0.6.6.up.sql` | 50 | `github-oauth` |
| `coderd/database/migrations/testdata/full_dumps/v0.6.6/000022_dump_v0.6.6.up.sql` | 70 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.6.6/000022_dump_v0.6.6.up.sql` | 79 | `private-key` |
| `coderd/httpapi/httpapi_test.go` | 438 | `generic-api-key` |
| `coderd/jwtutils/jwe.go` | 14 | `generic-api-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql` | 90 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql` | 99 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql` | 108 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql` | 117 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql` | 126 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.8.15/000049_dump_v0.8.15.up.sql` | 135 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.7.12/000028_dump_v0.7.12.up.sql` | 52 | `github-oauth` |
| `coderd/database/migrations/testdata/full_dumps/v0.7.12/000028_dump_v0.7.12.up.sql` | 76 | `private-key` |
| `coderd/database/migrations/testdata/full_dumps/v0.7.12/000028_dump_v0.7.12.up.sql` | 85 | `private-key` |

## 3. Configuration & Feature Flags
- Distinct `CODER_*` env vars detected (579 total; first 60 shown):
  `CODER_ACCESS_URL`, `CODER_ACP_TEST_HELPER`, `CODER_ACP_TEST_MODE`, `CODER_ACP_TEST_MODEL`, `CODER_ACP_TEST_READY_ADDR`, `CODER_ADDITIONAL_CSP_POLICY`, `CODER_ADDRESS`, `CODER_AGENTHOOKS_AUDIENCE`, `CODER_AGENTHOOKS_DENY_TOOL_PATTERN`, `CODER_AGENTHOOKS_ISSUER`, `CODER_AGENTHOOKS_REDACT_PROMPT_PATTERN`, `CODER_AGENTHOOKS_SECRET`, `CODER_AGENTHOOKS_TLS_CERT`, `CODER_AGENTHOOKS_TLS_KEY`, `CODER_AGENT_ACP_TEST_HELPER`, `CODER_AGENT_ACP_TEST_READY_ADDR`, `CODER_AGENT_BLOCK_FILE_TRANSFER`, `CODER_AGENT_BLOCK_LOCAL_PORT_FORWARDING`, `CODER_AGENT_BLOCK_REVERSE_PORT_FORWARDING`, `CODER_AGENT_BOUNDARY_LOG_PROXY_SOCKET_PATH`, `CODER_AGENT_DEBUG_ADDRESS`, `CODER_AGENT_DEVCONTAINERS_DISCOVERY_AUTOSTART_ENABLE`, `CODER_AGENT_DEVCONTAINERS_ENABLE`, `CODER_AGENT_DEVCONTAINERS_PROJECT_DISCOVERY_ENABLE`, `CODER_AGENT_FALLBACK_TROUBLESHOOTING_URL`, `CODER_AGENT_FIREWALL_LOG_PROXY_SOCKET_PATH`, `CODER_AGENT_FLIGHT_RECORDER_SIZE`, `CODER_AGENT_HEADER`, `CODER_AGENT_HEADER_COMMAND`, `CODER_AGENT_LOGGING_HUMAN`, `CODER_AGENT_LOGGING_JSON`, `CODER_AGENT_LOGGING_STACKDRIVER`, `CODER_AGENT_LOG_DIR`, `CODER_AGENT_PPROF_ADDRESS`, `CODER_AGENT_PROMETHEUS_ADDRESS`, `CODER_AGENT_SCRIPT_DATA_DIR`, `CODER_AGENT_SOCKET_PATH`, `CODER_AGENT_SOCKET_SERVER_ENABLED`, `CODER_AGENT_SSH_MAX_TIMEOUT`, `CODER_AGENT_STATS_REFRESH_INTERVAL`, `CODER_AGENT_TAILNET_LISTEN_PORT`, `CODER_AGENT_TOKEN`, `CODER_AGENT_URL`, `CODER_AIBRIDGE_ALLOW_BYOK`, `CODER_AIBRIDGE_CIRCUIT_BREAKER_ENABLED`, `CODER_AIBRIDGE_CIRCUIT_BREAKER_FAILURE_THRESHOLD`, `CODER_AIBRIDGE_CIRCUIT_BREAKER_INTERVAL`, `CODER_AIBRIDGE_CIRCUIT_BREAKER_MAX_REQUESTS`, `CODER_AIBRIDGE_CIRCUIT_BREAKER_TIMEOUT`, `CODER_AIBRIDGE_ENABLED`, `CODER_AIBRIDGE_INJECT_CODER_MCP_TOOLS`, `CODER_AIBRIDGE_MAX_CONCURRENCY`, `CODER_AIBRIDGE_PROXY_ALLOWED_PRIVATE_CIDRS`, `CODER_AIBRIDGE_PROXY_CERT_FILE`, `CODER_AIBRIDGE_PROXY_DOMAIN_ALLOWLIST`, `CODER_AIBRIDGE_PROXY_DUMP_DIR`, `CODER_AIBRIDGE_PROXY_ENABLED`, `CODER_AIBRIDGE_PROXY_KEY_FILE`, `CODER_AIBRIDGE_PROXY_LISTEN_ADDR`, `CODER_AIBRIDGE_PROXY_TLS_CERT_FILE`
- Go `Experiment*` references: **536**.

## 4. Interfaces & Entry Points
- `coderd/**/*.go` chi router registrations: **783**.
- `enterprise/coderd/**/*.go` chi router registrations: **184**.
- `site/src/**` UI route declarations: **588**.
- `cli/**/*.go` command definitions: **190**.

## 5. Persistence & Concurrency
- Migration files (`coderd/database/migrations/`): **1397**.
- SQLC query files (`coderd/database/queries/`): **85**.
- `InTx(` transaction blocks: **256**.
- Direct `QueryContext` / `ExecContext` sites: **838**.

## 6. Code Hygiene Markers
| Marker | Occurrences |
|---|---:|
| `TODO` | 465 |
| `FIXME` | 8 |
| `HACK` | 6 |
| `XXX` | 33 |
| `Deprecated:` | 640 |

## 7. Licensing
- License files tracked (54): `LICENSE`, `LICENSE.enterprise`, `cli/cliutil/license.go`, `coderd/cachecompress/LICENSE`, `coderd/database/migrations/000037_jwt_licenses.down.sql`, `coderd/database/migrations/000037_jwt_licenses.up.sql`, `coderd/database/migrations/000080_license_ids.down.sql`, `coderd/database/migrations/000080_license_ids.up.sql`, `coderd/database/migrations/000097_license_not_null_uuid.down.sql`, `coderd/database/migrations/000097_license_not_null_uuid.up.sql`, `coderd/database/migrations/000098_add_resource_type_license.down.sql`, `coderd/database/migrations/000098_add_resource_type_license.up.sql`, `coderd/database/queries/licenses.sql`, `codersdk/licenses.go`, `codersdk/licenses_test.go`, `docs/images/admin/licenses/add-license-ui.png`, `docs/images/admin/licenses/licenses-nolicense.png`, `docs/images/admin/licenses/licenses-screen.png`, `enterprise/cli/licenses.go`, `enterprise/cli/licenses_test.go`
- `AGPL` references: **464**; `Enterprise License` references: **0**.
