# CI/CD, Environments, Secrets, and Configuration Inventory
Title: Build Pipeline, Environments, Release Channels, and CODER_* Env Inventory | Pack version: 1 | Generated: 2026-11-22T02:43:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../01-analysis/build-and-run-report.md](../01-analysis/build-and-run-report.md), [../01-analysis/cross-cutting.md](../01-analysis/cross-cutting.md), [constitution.md](constitution.md)

## 1. Environments and Local Isolation

| Environment | Purpose & Topology | Isolation & Access Rules |
|---|---|---|
| **Factory / Agent Sandbox** | Isolated detached/branched git worktree (`--port-offset` via FNV-64a over 50 buckets x 20 ports; `.coderv2` local state) [E: .claude/docs/DEV_ISOLATION.md:L9-L45 · Default local ports]. | Default ports `3000` (API), `8080` (Vite), `3010` (`wsproxy`), `2114` (Prom), `9090` (Prom UI), `12345` (Delve). **Zero** external cloud/production network calls. |
| **Dogfood / Ephemeral PR** | Shared Coder preview deployment (`eph-pr-<num>`, `.github/workflows/dogfood.yaml` & `pr-deploy.yaml`). | Triggered only by human maintainers / approved CI workflows; never deployed directly from autonomous sandbox sessions. |
| **Mainline & ESR Release Channels** | `main` -> `release/2.39` (mainline), `release/2.38` (Latest), `release/2.37`, plus ESR channels `2.34` and `2.29` (`scripts/release_channels/esr_versions.txt`) [E: CONTRIBUTING.md:L314-L361 · Backporting fixes]. | Automated via `cherry-pick.yaml` and `backport.yaml` (`fix:` PR titles required for backports). |

## 2. CI Pipeline Stages, Required Checks, and Budget Guardrail

- **Local Pre-Commit & Pre-Push Hooks (`scripts/githooks`):** Classifies staged diffs into `make pre-commit-light` vs `make pre-commit` (`gofmt`, `biome`, `oxlint`, `lint-docs`, `check_architecture.sh`). Never bypass with `--no-verify` [E: scripts/githooks/pre-commit:L87 · pre-commit].
- **GitHub Actions Workflows (`.github/workflows/`, 28 files):**
  - `ci.yaml` & `contrib.yaml`: Go build (`full` & `slim`), `golangci-lint`, PostgreSQL integration & `-race` suites (`test-go-pg-self-hosted`), `site/` lint (`biome`, `oxlint`, `tsc`, `dpdm`, `check-compiler`, `knip`), Vitest, Pixel Storybook visual checks, Playwright e2e, and `make gen` cleanliness check.
  - `doc-check.yaml` & `audit-docs-paths.yaml`: Markdown style, manifest sync, and redirect checks.
  - `security.yaml` & `scorecard.yml`: Trivy/vulnerability scans and OpenSSF Scorecard.
  - `eval-coder-agents.yaml`: Coder Agents (`chatd`) evaluation pipeline.
- **GitHub Actions Budget Guardrail (`Q-004`):** Do **not** add new workflow files, re-enable disabled workflows, add cron triggers, or modify `.github/workflows/*` without explicit owner sign-off.

## 3. Secrets and Encryption Handling

- **Control-Plane Secrets:** Loaded from environment variables or `0600` files (`CODER_PG_CONNECTION_URL`, `CODER_EXTERNAL_TOKEN_ENCRYPTION_KEYS`, `CODER_OIDC_CLIENT_SECRET`, `CODER_OAUTH2_GITHUB_CLIENT_SECRET`, `CODER_CHAT_HOOK_SECRET`).
- **Database Encryption at Rest (`dbcrypt`):** AES-256-GCM using comma-separated 32-byte base64 keys in `CODER_EXTERNAL_TOKEN_ENCRYPTION_KEYS`; managed via `coder server dbcrypt {rotate,decrypt,delete}` [E: docs/admin/security/database-encryption.md:L8-L172 · How it works].
- **Release Signing:** `scripts/sign_with_gpg.sh` imports `CODER_GPG_RELEASE_KEY_BASE64` into an ephemeral `mktemp -d` directory (`T-0025` adds mandatory `EXIT` trap cleanup, `SEC-016`).

## 4. Environment Variable Inventory (`CODER_*` Surface)

`cross-cutting.md` detected **579** distinct `CODER_*` identifiers across Go packages (`codersdk/deployment.go` auto-generates `docs/admin/setup/configuration-reference.md`) plus **9** frontend build-time variables (`STORYBOOK`, `STATS`, `NODE_ENV`, `VITE_*`). Key operational families, defaults, and secret flags are summarized below (full generated reference: [E: docs/admin/setup/configuration-reference.md:L5-L2383 · Configuration reference]):

| Env Var / Family | Purpose | Default | Required? | Secret? | Primary Reader `[E:]` |
|---|---|---|---|---|---|
| `CODER_ACCESS_URL` | External base URL of `coderd` (`*.try.coder.app` if unset in quickstart) | `""` | Prod: Yes | No | `cli/server.go`, `codersdk/deployment.go` |
| `CODER_ADDRESS` / `CODER_TLS_*` | HTTP/HTTPS bind address, cert, key, and CA paths | `127.0.0.1:3000` | No | `TLS_KEY`: Yes | `codersdk/deployment.go`, `cli/server.go` |
| `CODER_PG_CONNECTION_URL` | PostgreSQL 13+ DSN (embedded Postgres started if empty) | `""` | Prod: Yes | Yes | `cli/server.go:L563`, `coderd/database/awsiamrds` |
| `CODER_EXTERNAL_TOKEN_ENCRYPTION_KEYS` | Comma-separated 32-byte base64 AES-256-GCM `dbcrypt` keys | `[]` | For `dbcrypt` | **Yes** | `enterprise/coderd/coderd.go:L120`, `enterprise/dbcrypt` |
| `CODER_EXPERIMENTS` | Enabled experimental features (`chat-acp-subagents`, `agent-lifecycle-hooks`, `chat-virtual-desktop`, `chat-inline-mcp-servers`, `mcp-server-http`, `chat-stage-metrics`, `workspace_capable_licensing`) | `[]` | No | No | `coderd/coderd.go:L2656` |
| `CODER_DERP_SERVER_ENABLE` / `CODER_DERP_SERVER_RELAY_URL` / `CODER_CLUSTER_HOST` | Embedded DERP relay and HA cluster NATS/DERP peering | `true` / `""` | HA: Yes | No | `enterprise/coderd/coderd.go:L1093`, `tailnet/` |
| `CODER_OAUTH2_PROVIDER_ENABLE` / `CODER_OAUTH2_PROVIDER_ALLOW_DCR` | Enable OAuth 2.1 Authorization Server and RFC 7591 DCR | `false` / `false` | No | No | `coderd/oauth2.go`, `coderd/oauth2provider/registration.go` |
| `CODER_OIDC_*` / `CODER_EXTERNAL_AUTH_*` | OIDC IdP client ID/secret/issuer & Git external auth array configs | `""` | If OIDC/Git | `*_SECRET`: **Yes** | `coderd/externalauth/externalauth.go`, `coderd/userauth.go` |
| `CODER_SCIM_USE_LEGACY` | Toggle legacy `imulab/go-scim` (`true`) vs native SCIM 2.0 (`false`) | `true` | No | No | `enterprise/coderd/legacyscim/legacyscim.go` |
| `CODER_AIBRIDGE_ENABLED` / `CODER_AIBRIDGE_ALLOW_BYOK` / `CODER_AI_GATEWAY_*` | AI Gateway activation, BYOK allowance, concurrency/rate limits, content-free mode, structured logging | `true` (v2.34+) / `false` | No | Gateway key: **Yes** | `enterprise/coderd/aibridge.go:L93`, `coderd/aibridged/` |
| `CODER_AIBRIDGE_PROXY_*` | MITM TLS forward proxy for workspace AI CLI interception & CIDR SSRF rules | `false` | No | `*_KEY_FILE`: **Yes** | `enterprise/coderd/aibridgeproxy.go` |
| `CODER_CHAT_MAX_ATTACHMENTS_PER_CHAT` / `MAX_GENERATION_RETRIES` / `MAX_STEPS_PER_TURN` | `chatd` per-chat attachment cap, retry limit, and assistant step ceiling | `50` / `25` / `1200` | No | No | `coderd/x/chatd/chatd.go`, `codersdk/chats.go` |
| `CODER_CHAT_RETENTION_DAYS` / `AUTO_ARCHIVE_DAYS` / `DEBUG_RETENTION_DAYS` | `chatd` conversation purge, idle family archive, and debug run retention | `30` / `0` / `30` | No | No | `coderd/database/dbpurge/dbpurge.go`, `auto_archive.go` |
| `CODER_CHAT_HOOK_URL` / `CODER_CHAT_HOOK_SECRET` / `CODER_CHAT_HOOK_*` | Experimental `agent-lifecycle-hooks` webhook endpoint and 32+ byte HS256 signing secret (omitted from generated `configuration-reference.md`, `DRF-025`) | `""` | If hooks enabled | `*_SECRET`: **Yes** | `coderd/x/agenthooks/dispatch/dispatcher.go` |
| `CODER_AGENT_TOKEN` / `CODER_AGENT_URL` / `CODER_AGENT_DEVCONTAINERS_ENABLE` / `CODER_AGENT_FIREWALL_*` | Workspace `coder agent` auth token, control-plane URL, Dev Containers discovery, and Agent Firewall log socket | `""` / `false` | On agent: Yes | `AGENT_TOKEN`: **Yes** | `agent/`, `enterprise/cli/boundary.go` |
| `CODER_PROVISIONER_DAEMON_KEY` / `CODER_PROXY_SESSION_TOKEN` | External `provisionerd` and regional `wsproxy` authentication secrets | `""` | On daemon: Yes | **Yes** | `provisionerd/`, `enterprise/wsproxy/` |
| `CODER_DISABLE_TEMPLATE_BUILDER` / `CODER_TEMPLATE_BUILDER_REGISTRY_URL` | Toggle visual Template Builder and custom Terraform registry mirror | `false` / `registry.coder.com` | No | No | `coderd/templatebuilder_handler.go` |
| `CODER_PROMETHEUS_ENABLE` / `CODER_TRACE_ENABLE` / `CODER_ADDITIONAL_CSP_POLICY` | Observability exporters (`2114`) and custom Content-Security-Policy directives | `false` / `[]` | No | No | `coderd/coderd.go:L2157`, `coderd/tracing/` |
