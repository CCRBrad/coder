# Module Dossier: `docs`

Pack version: 1 | Generated: 2026-11-20T14:27:13-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)

Compiled from 12 verified line-by-line shards covering 652 FULL files (140,017 lines).


## Part 1 of 12 (87 FULL files, 15985 lines)

Module: `docs` (Shard `docs__part01of12`, pinned HEAD `9839406ff7c97859434761d2a356d7b07183502d`).
Coverage: 87 files (`86 DOCS`, `1 AGENT_CONFIG`), 15,985 total lines, 15,985 lines read (`100%` FULL).

## Summary & Key Findings

### Architectural Claims & Product Capabilities

1. **Platform positioning and control-plane-hosted Coder Agents**: The docs landing page positions Coder around two self-hosted products under AGPLv3 (with a commercial Premium tier): **Coder Workspaces** (Terraform-defined cloud development environments over WireGuard tunnels with automatic shutdown) and **Coder Agents** (a native AI coding agent whose planning loop, model calls, LLM credentials, MCP servers, skills, and tool dispatch run in the control plane rather than inside workspaces) `[E: docs/README.md:L10-L44 · Coder Workspaces / Coder Agents]`, `[E: docs/README.md:L95-L153 · Why Coder / Pricing / What Coder is not]`.
2. **Networking, WireGuard/Tailscale P2P, DERP, HA clustering, and Workspace Proxies**: Networking relies on Tailscale open-source WebSocket/HTTPS logic, STUN (defaulting to Google STUN servers on UDP 3478) for NAT traversal, WireGuard P2P tunnels on ephemeral UDP ports, and an embedded DERP relay (or custom/Tailscale DERP maps) as fallback `[E: docs/admin/networking/index.md:L5-L128 · Requirements / Geo-distribution]`, `[E: docs/admin/networking/stun.md:L5-L126 · Overview / Hard NAT]`. High Availability (HA) mode activates automatically when multiple `coderd` replicas share one PostgreSQL endpoint, requiring per-node `CODER_DERP_SERVER_RELAY_URL` (embedded DERP) and `CODER_CLUSTER_HOST` with non-configurable inter-node pubsub on TCP port 6222 (no PostgreSQL fallback if port 6222 is blocked) `[E: docs/admin/networking/high-availability.md:L18-L51 · Setup]`. Workspace Proxies (Premium) terminate regional workspace apps, SSH, and DERP traffic over port 443 without connecting to PostgreSQL `[E: docs/admin/networking/workspace-proxies.md:L5-L24 · Deploy a workspace proxy]`.
3. **OAuth 2.1 Authorization Server (Provider)**: Off by default (`CODER_OAUTH2_PROVIDER_ENABLE=true`; the legacy `oauth2` experiment was removed and now only logs a warning), Coder implements an OAuth 2.1 authorization server supporting authorization code + mandatory S256 PKCE for both confidential (`client_secret_basic`, `client_secret_post`) and DCR-registered public (`none`) clients, RFC 8414/9728 discovery (including MCP protected resource metadata at `/.well-known/oauth-protected-resource/api/experimental/mcp/http`), RFC 7591 Dynamic Client Registration (off by default), RFC 7009 revocation, scope narrowing on refresh, and strict OAuth 2.1 rejections of `client_secret` and OAuth2 access tokens in URL query strings `[E: docs/admin/integrations/oauth2-provider/index.md:L5-L57 · Enable OAuth2 provider]`, `[E: docs/admin/integrations/oauth2-provider/integration-patterns.md:L12-L149 · Client authentication methods / Discovery endpoints / Standards compliance]`, `[E: docs/admin/integrations/oauth2-provider/troubleshooting.md:L129-L201 · client_secret / access token in query string]`.
4. **Experimental Chat Lifecycle Hooks (`agent-lifecycle-hooks`)**: Documented in high precision as a fail-closed, deployment-wide webhook mechanism dispatching 7 agent-loop events (`session_start`, `user_prompt_submit`, `pre_tool_use`, `post_tool_use`, `pre_compact`, `post_compact`, `stop`) signed with HS256 JWTs (`CODER_CHAT_HOOK_SECRET`, 32+ bytes, SHA-256 body binding, audience bound to `CODER_CHAT_HOOK_URL`), bounded per `coderd` replica to 256 concurrent dispatches (max 192 for prompt admission, 250 ms wait), with a Go consumer SDK (`codersdk/x/agenthooks`) and reference server (`scripts/agenthooks-server`) `[E: docs/admin/setup/chat-lifecycle-hooks.md:L5-L259 · Configure the deployment / Handle lifecycle events / Plan failure recovery]`.
5. **Security, Encryption at Rest, Secrets, and Audit/Connection Logs**: Database encryption uses AES-256-GCM with 32-byte base64 keys (`CODER_EXTERNAL_TOKEN_ENCRYPTION_KEYS`), `$C_key_id` columns storing the first 7 bytes of SHA-256 of the key, and key lifecycle via `coder server dbcrypt {rotate,decrypt,delete}` `[E: docs/admin/security/database-encryption.md:L8-L172 · How it works / Turn on encryption / Rotate keys]`. Secrets delivery distinguishes cleartext template parameters (warned as dangerous), in-memory user Git SSH keys (`$GIT_SSH_COMMAND`), user secrets, API-only workspace secrets (bypassing provisioners and Terraform state), Terraform dynamic secrets, and HashiCorp Vault `[E: docs/admin/security/secrets.md:L22-L120 · SSH Keys / User secrets / Workspace secrets / Dynamic Secrets]`. Premium Audit Logs track 44 generated resource structs with per-field diff tracking, and Premium Connection Logs plus `client_session_id` (32-char hex, `CODER_TRACE_SESSION_ID`) enable end-to-end session correlation across CLI, VS Code, JetBrains Toolbox, web terminal, `coderd`, and workspace agents `[E: docs/admin/security/audit-logs.md:L18-L934 · Tracked Events]`, `[E: docs/admin/monitoring/connection-logs.md:L28-L199 · SSH and IDE Sessions / Capture and export connection logs]`, `[E: docs/admin/monitoring/trace-connections.md:L26-L281 · How client session IDs work / Read disconnect reasons]`.
6. **Observability, Notifications, and Server Configuration Surface**: `prometheus.md` auto-generates 253 Prometheus metrics across `agent_*`, `coder_ai_gateway_*`, `coder_derp_server_*`, `coder_pubsub_*`, `coder_servertailnet_*`, `coder_workspaceapps_*`, `coderd_*` (including `chatd`, `db`, `dbpurge`, `insights`, `license`, `notifications`, `prebuilds`, `provisionerd`, `usage_events`), Go runtime, and process collectors, plus native histogram migration notes `[E: docs/admin/integrations/prometheus.md:L102-L428 · Available metrics / Native histogram support]`. Notifications use a PostgreSQL-backed multi-replica queue (`notification_messages`, 7-day retention) over Inbox, SMTP, or Webhook, with Slack Bolt and Teams Adaptive Card recipes `[E: docs/admin/monitoring/notifications/index.md:L58-L334 · Delivery Methods / Internals]` `[E: docs/admin/monitoring/notifications/slack.md:L1-L190 · Slack]` `[E: docs/admin/monitoring/notifications/teams.md:L1-L145 · Microsoft Teams]`. `configuration-reference.md` auto-generates the full `coder server` config matrix (General, AI Gateway, AI Gateway Proxy, Chat, Client, Config, Email, Introspection, MCP, Networking, Notifications, OAuth2, OIDC, Provisioning, Retention, Telemetry, Template Builder, User quiet hours, Workspace prebuilds, Dangerous) `[E: docs/admin/setup/configuration-reference.md:L5-L2383 · Configuration reference]`.
7. **Dev Containers vs. Envbuilder & Nix(OS)**: Envbuilder is explicitly in **maintenance mode** with no new features planned, superseded by the built-in Docker-based Dev Containers Integration (`CODER_AGENT_DEVCONTAINERS_ENABLE=true`, project discovery enabled by default since v2.25.0, `coder_devcontainer` Terraform resource with `subagent_id` support) `[E: docs/admin/integrations/devcontainers/index.md:L26-L58 · Dev Containers Integration / Envbuilder]`, `[E: docs/admin/integrations/devcontainers/integration.md:L74-L181 · Enable Dev Containers Integration / Attach Resources]`. Nix(OS) support is documented as Early Access (alpha) via `registry.coder.com/coder-labs/nix/coder` `[E: docs/admin/integrations/nix.md:L5-L108 · Nix develop shells / NixOS]`.

### Drift Risks, Broken/Deprecated References, & Style/Manifest Discrepancies

1. **Unremoved temporary Vale canary demo committed in HEAD**: `docs/.style/_vale-annotation-demo.md` and `Coder.DemoError.yml`, `Coder.DemoWarning.yml`, and `Coder.DemoSuggestion.yml` all explicitly state they were temporary rendering-check canaries for `DOCS-426` meant to be removed in a follow-up commit on the same PR before merge, yet all 4 files remain in HEAD `[E: docs/.style/_vale-annotation-demo.md:L3-L17 · Markers]`, `[E: docs/.style/styles/Coder/DemoError.yml:L1-L11 · DemoError]`, `[E: docs/.style/styles/Coder/DemoWarning.yml:L1-L11 · DemoWarning]`, `[E: docs/.style/styles/Coder/DemoSuggestion.yml:L1-L11 · DemoSuggestion]`.
2. **Style-guide self-audit arithmetic drift and rule/prose mismatches**: `docs/.style/style-guide/README.md` states "20 rows in the table above name 23 checks ... and those 23 checks cover 22 sections" `[E: docs/.style/style-guide/README.md:L25-L27 · What the tooling checks]`, `[E: docs/.style/style-guide/README.md:L105 · Coverage by section]`, whereas the "Checks that run today" table actually contains 21 rows naming 24 checks (17 Vale rules + 4 markdownlint rules + 3 scripts) and the "Coverage by section" table sums to 23 tool-checked sections `[E: docs/.style/style-guide/README.md:L34-L78 · Checks that run today / Coverage by section]`. In addition, `accessibility-and-inclusion.md` lists `man-in-the-middle` in the table attributed to `Coder.InclusiveLanguage`, but `Coder.InclusiveLanguage.yml` does not include `man-in-the-middle` in its `swap` map `[E: docs/.style/style-guide/accessibility-and-inclusion.md:L106-L115 · Inclusive-language substitutions]`, `[E: docs/.style/styles/Coder/InclusiveLanguage.yml:L29-L43 · swap]`. Also `Coder.GerundHeading.yml` uses `"See capitalization-and-punctuation.md..."` in its own message while the style guide bans `"see"` as a navigational verb `[E: docs/.style/styles/Coder/GerundHeading.yml:L22 · message]`, and `editor-setup.md` remains a 12-line placeholder `[E: docs/.style/style-guide/editor-setup.md:L1-L12 · Editor setup]`.
3. **Database encryption column list drift**: `docs/admin/security/database-encryption.md` lists only 8 encrypted database columns (`user_links.*`, `external_auth_links.*`, `crypto_keys.secret`, `user_secrets.value`, `gitsshkeys.private_key`, `chat_mcp_servers.headers`) `[E: docs/admin/security/database-encryption.md:L18-L29 · How it works]`, whereas the generated `audit-logs.md` exposes 6 additional `*_key_id` encrypted columns (`AIProvider.settings_key_id`, `AIProviderKey.api_key_key_id`, and `MCPServerConfig.{api_key_value,custom_headers,oauth2_client_secret,signing_secret}_key_id`) `[E: docs/admin/security/audit-logs.md:L52-L66 · AIProvider / AIProviderKey]`, `[E: docs/admin/security/audit-logs.md:L529-L554 · MCPServerConfig]`.
4. **Broken CLI commands and copy-paste defects in admin runbooks**:
   - `docs/admin/security/audit-logs.md` has an incomplete scale-up command missing the replica count: `kubectl scale deployment coder --replicas= -n coder` `[E: docs/admin/security/audit-logs.md:L1088-L1090 · Maintenance Procedures]`.
   - `docs/admin/setup/appearance.md` instructs CLI users to invoke `coder-server` (invalid hyphenated binary name) instead of `coder server`, and embeds an employee/workspace-specific Slack archive URL (`codercom.slack.com/archives/C014JH42DBJ`) `[E: docs/admin/setup/appearance.md:L77-L98 · Configuration]`.
   - `docs/admin/integrations/multiple-kube-clusters.md` creates a secret named `coder-v2` (and queries `coder-v2` on Linux/macOS), but the Windows fallback command queries a nonexistent secret named `coder-service-account-token` `[E: docs/admin/integrations/multiple-kube-clusters.md:L105-L107 · Create a ServiceAccount]`, `[E: docs/admin/integrations/multiple-kube-clusters.md:L217 · Create Coder template with managed variables]`.
   - `docs/admin/monitoring/notifications/teams.md` has a stray trailing backtick inside the `export CODER_NOTIFICATIONS_WEBHOOK_ENDPOINT=...` shell snippet `[E: docs/admin/monitoring/notifications/teams.md:L131-L133 · Enable Webhook Integration]`.
5. **Internal-only links, stale pinned SHAs, and contradictory WIP pages in published docs**:
   - `docs/admin/external-auth.md` links to the private repository `https://github.com/coder/internal/issues/new?...`, violating the published-docs rule against employee-only links `[E: docs/admin/external-auth.md:L19 · External authentication]`, `[E: docs/.style/style-guide/word-choice.md:L701-L713 · Keep internal-only references out of published docs]`.
   - `docs/admin/integrations/opentofu.md` contains an HTML placeholder comment, an IMPORTANT callout stating custom Terraform binaries are not officially supported, an immediately following sentence claiming deployments support any custom Terraform binary including OpenTofu, and a stale pinned commit link (`f57ce97b...`) `[E: docs/admin/integrations/opentofu.md:L3-L22 · Provisioning with OpenTofu]`.
   - `docs/admin/monitoring/logs.md` pins a stale commit SHA (`2cfadad0...`) for Windows agent log paths and has a missing space before a Markdown link (`the[\`CODER_LOG_FILTER\`]`) `[E: docs/admin/monitoring/logs.md:L14-L36 · coderd Logs / Workspace Logs]`.
6. **Configuration reference omissions and schema/naming inconsistencies**:
   - `configuration-reference.md` (auto-generated) does not list the five `CODER_CHAT_HOOK_*` options documented in `chat-lifecycle-hooks.md` (likely hidden behind the `agent-lifecycle-hooks` experiment) `[E: docs/admin/setup/chat-lifecycle-hooks.md:L35-L41 · Configure the deployment]`, `[E: docs/admin/setup/configuration-reference.md:L591-L695 · Chat]`.
   - `configuration-reference.md` retains legacy `X-AI-Bridge-Actor-*` header defaults while `word-choice.md` retires `AI Bridge` in favor of `AI Gateway` `[E: docs/admin/setup/configuration-reference.md:L348-L360 · Actor header ID / username]`, `[E: docs/.style/style-guide/word-choice.md:L37 · Coder product and feature names]`.
   - YAML keys in `configuration-reference.md` mix `camelCase`, `snake_case`, and one `kebab-case` outlier (`oidc.oidc-redirect-url`) `[E: docs/admin/setup/configuration-reference.md:L2034 · Redirect URL]`.
   - `configuration-reference.md` documents deprecated options (`CODER_NOTIFICATIONS_EMAIL_*` and `CODER_PROVISIONER_DAEMON_POLL_{INTERVAL,JITTER}`) `[E: docs/admin/setup/configuration-reference.md:L1587-L1735 · Notifications / Email]`, `[E: docs/admin/setup/configuration-reference.md:L2188-L2206 · Provisioning]`.
7. **Structural, heading, and em-dash hygiene defects in published docs**:
   - `docs/admin/integrations/devcontainers/integration.md` contains literal Unicode em dashes (U+2014) in its `customizations.coder` bullet list, conflicting with the repository em-dash ban `[E: docs/admin/integrations/devcontainers/integration.md:L187-L191 · Per-Container Customizations]`.
   - `docs/admin/monitoring/health-check.md` nests `EPD01` to `EPD03` (Provisioner Daemon errors) and `EUNKNOWN` directly under `## Workspace Proxy` with no `## Provisioner Daemon` H2, uses `###` instead of `####` for `Access URL not set` under `EACS01`, and has typo `STUN severs` `[E: docs/admin/monitoring/health-check.md:L22-L24 · EACS01]`, `[E: docs/admin/monitoring/health-check.md:L192 · ESTUN01]`, `[E: docs/admin/monitoring/health-check.md:L249-L339 · Workspace Proxy / EWP01..EUNKNOWN]`.
   - `docs/admin/networking/wildcard-access-url.md` links to an absolute URL `https://coder.com/docs/user-guides/workspace-access/port-forwarding#dashboard` while linking to local `port-forwarding.md#dashboard` later on the same page `[E: docs/admin/networking/wildcard-access-url.md:L14-L37 · Key benefits / Configuration]`.
   - `docs/admin/networking/workspace-proxies.md` includes a realistic-looking example proxy session token (redacted; prefix `2fb6500b-...`), duplicate `STATUS STATUS` table headers in sample CLI output, and an outdated comment `# Runtime variables for "coder start"` `[E: docs/admin/networking/workspace-proxies.md:L38-L83 · Step 1 / Step 2 / Configuration]`.
   - `docs/admin/integrations/devcontainers/envbuilder/add-envbuilder.md` uses `##` headings inside `<div class="tabs">` (rather than `###` per `formatting.md`), and `docs/admin/integrations/dx-data-cloud.md` places intro prose inside `<div class="tabs">` before the first `###` tab heading `[E: docs/admin/integrations/devcontainers/envbuilder/add-envbuilder.md:L17-L83 · Dashboard / CLI / Registry]`, `[E: docs/admin/integrations/dx-data-cloud.md:L24-L68 · Extract Your Coder User List]`.
   - `docs/admin/monitoring/notifications/index.md` links `"each of the supported Events"` to `#workspace-events` instead of `#event-types`, contains a `TODO(ssncferreira)` comment referencing issue `#19768`, and documents historical v2.15.x experiment behavior `[E: docs/admin/monitoring/notifications/index.md:L68 · Delivery Methods]`, `[E: docs/admin/monitoring/notifications/index.md:L255-L306 · Custom notifications / Troubleshooting]`.
   - `docs/admin/setup/chat-lifecycle-hooks.md` uses non-canonical code fence tags (`env` and `output`) instead of `dotenv` and `txt` prescribed by `formatting.md` `[E: docs/admin/setup/chat-lifecycle-hooks.md:L24-L246 · Configure the deployment / Start from the reference consumer]`, `[E: docs/.style/style-guide/formatting.md:L184-L187 · Code blocks with language fences]`.

---

## Part 2 of 12 (90 FULL files, 13522 lines)

## Summary & Key Findings

This shard covers 90 Markdown documentation files (13,522 total lines) across four administrative and AI product domains: control-plane setup (`docs/admin/setup/`), template authoring, lifecycle, and startup coordination (`docs/admin/templates/`), user identity, RBAC, organizations, quotas, and tokens (`docs/admin/users/`), and AI Coder documentation covering Agent Firewall, Agent Relay, and Coder Agents (`docs/ai-coder/agent-firewall/`, `docs/ai-coder/agent-relay/`, and `docs/ai-coder/agents/`). No raw secrets were found in any file (all example credentials use redacted placeholders or dummy tokens).

### 1. Critical Security, Policy, and Behavior Contradictions

- **Agent Firewall allowlist wildcard semantics directly contradict across sibling docs (high security risk):** `docs/ai-coder/agent-firewall/index.md` states `domain=github.com` "allows the domain and all its subdomains" [E: docs/ai-coder/agent-firewall/index.md:L95-L97 · Configuration Parameters], whereas `docs/ai-coder/agent-firewall/rules-engine.md` explicitly states that patterns without `*` match **exact** domains only ("no automatic subdomain matching") and that matching both base domain and subdomains requires two rules (`domain=github.com` and `domain=*.github.com`) [E: docs/ai-coder/agent-firewall/rules-engine.md:L51-L62 · Wildcard Symbol for Domains]. `example-policy.md` lists `github.com`, `www.github.com`, and `api.github.com` separately, confirming `rules-engine.md` is authoritative and `index.md` is dangerously inaccurate [E: docs/ai-coder/agent-firewall/example-policy.md:L30-L33 · Example policy].
- **Default GitHub App privacy/access statement contradicts itself within 5 lines:** `docs/admin/users/github-auth.md` first states "To the best of our knowledge, Coder, the company, does not gain access to this data by administering the GitHub app" [E: docs/admin/users/github-auth.md:L10-L11 · GitHub], then immediately warns in an `IMPORTANT` callout that "Installation of the default GitHub app grants Coder (the company) access to your organization's GitHub data" [E: docs/admin/users/github-auth.md:L15-L18 · Default Configuration].
- **Workspace access RBAC contradiction between `users/index.md` and `groups-roles.md`:** `docs/admin/users/index.md` claims the `Member` role allows developers to create workspaces [E: docs/admin/users/index.md:L26-L27 · Roles], while `docs/admin/users/groups-roles.md` and `docs/admin/users/organizations.md` clarify that `Member` grants no workspace access on its own; workspace creation and Coder Agents access come from `default_org_member_roles` (`["organization-workspace-access", "agents-access"]`), which service accounts do not inherit for `agents-access` [E: docs/admin/users/groups-roles.md:L40-L44 · Roles] [E: docs/admin/users/organizations.md:L115-L126 · Default member roles].
- **Password reset capability contradiction:** `docs/admin/users/password-auth.md` claims "An admin must reset passwords on behalf of users" [E: docs/admin/users/password-auth.md:L24-L27 · Reset a user's password], contradicting `docs/admin/users/index.md`, which documents self-service "Forgot Password" reset since v2.17.0 when SMTP is configured [E: docs/admin/users/index.md:L133-L136 · Reset a password].
- **IdP organization sync permission contradiction:** `docs/admin/users/idp-sync.md` states viewing and editing organization sync requires deployment admin (`UserAdmin` or `Owner`) [E: docs/admin/users/idp-sync.md:L288-L288 · Organization Sync], then in the Dashboard tab tells "a Coder organization user admin or site-wide user admin" to open Deployment settings [E: docs/admin/users/idp-sync.md:L306-L306 · Dashboard].
- **`coder_workspace_tags` input rules conflict with prebuilt workspaces guide:** `docs/admin/templates/extending-templates/workspace-tags.md` states `coder_workspace_tags` only accepts static values, template variables, and `coder_parameter`, explicitly forbidding other data sources [E: docs/admin/templates/extending-templates/workspace-tags.md:L76-L84 · Mutability] [E: docs/admin/templates/extending-templates/workspace-tags.md:L100-L104 · Not supported]. However, `docs/admin/templates/extending-templates/prebuilt-workspaces.md` recommends `data "coder_workspace_tags" "prebuilds"` conditioned on `data.coder_workspace_owner.me.name == "prebuilds"` [E: docs/admin/templates/extending-templates/prebuilt-workspaces.md:L455-L466 · Setup].
- **Admin visibility into Coder Agents chat data vs debug logs:** `docs/ai-coder/agents/architecture.md` claims "An administrator can inspect any chat for audit or debugging" [E: docs/ai-coder/agents/architecture.md:L239-L240 · Chat state and persistence], whereas `docs/ai-coder/agents/platform-controls/chat-debug-logging.md` clarifies that only the chat owner or users with explicit read access can fetch debug runs, and "Administrators do not get blanket access to all users' debug data" [E: docs/ai-coder/agents/platform-controls/chat-debug-logging.md:L23-L27 · Chat debug logging].

### 2. Broken Examples, Invalid HCL/Cron, and Technical Bugs in Docs

- **Invalid Kubernetes Terraform HCL in `process-logging.md`:** Step 5 places an `env { name = "CODER_AGENT_SUBSYSTEM" value = "exectrace" }` block directly inside `kubernetes_pod.spec` instead of inside a `container` block [E: docs/admin/templates/extending-templates/process-logging.md:L212-L225 · Configure custom templates to use workspace process logging].
- **Undefined Terraform variable and mismatched references:**
  - `docs/admin/templates/extending-templates/docker-in-workspaces.md` declares `variable "workspaces_namespace"` but references `var.namespace` inside `kubernetes_pod.main` [E: docs/admin/templates/extending-templates/docker-in-workspaces.md:L400-L416 · Use a privileged sidecar container in Kubernetes-based templates].
  - `docs/admin/templates/extending-templates/resource-persistence.md` omits `.me` in `coder-${data.coder_workspace.id}-home` [E: docs/admin/templates/extending-templates/resource-persistence.md:L65-L69 · Persistence pitfalls].
  - `docs/admin/templates/extending-templates/web-ides.md` defines `coder_agent.main` in the VS Code Web snippet, then references `coder_agent.coder.id` in the accompanying `coder_app` [E: docs/admin/templates/extending-templates/web-ides.md:L116-L140 · VS Code Web]; the JupyterLab snippet runs `jupyter lab` in the foreground without `&`, blocking startup completion [E: docs/admin/templates/extending-templates/web-ides.md:L175-L179 · JupyterLab].
  - `docs/admin/users/quotas.md` references `docker_container.workspace.id` on a resource with `count = data.coder_workspace.me.start_count` (missing `[0]`/`[count.index]`), and names `docker_volume.home_volume` with mutable `owner` and `workspace.me.name`, violating `resource-persistence.md` [E: docs/admin/users/quotas.md:L31-L56 · Establish costs].
  - `docs/admin/templates/extending-templates/parameters/identity-aware-parameters.md` uses `local.groups[0]` without guarding against an empty group list, and the Group-aware regions snippet omits `data "coder_workspace_owner" "me" {}` [E: docs/admin/templates/extending-templates/parameters/identity-aware-parameters.md:L88-L90 · Group-aware regions] [E: docs/admin/templates/extending-templates/parameters/identity-aware-parameters.md:L132-L132 · Groups as Kubernetes namespaces].
- **Wrong cron weekday expression in `prebuilt-workspaces.md`:** The 24/7 schedule example writes `cron = "* 19-23,0-7 * * 1,5"` with comment "Mon-Fri", which actually matches Monday and Friday only (`1-5` is Mon-Fri) [E: docs/admin/templates/extending-templates/prebuilt-workspaces.md:L205-L208 · Scheduling].
- **Inverted ordering claim in `resource-ordering.md`:** Prose says `project_id` appears *before* `account_id`, while the HCL assigns `project_id` `order = 2` and `account_id` `order = 1` (lower order renders first) [E: docs/admin/templates/extending-templates/resource-ordering.md:L17-L34 · Coder parameters].
- **Staging/dev registry URL leaked into production docs:** `docs/ai-coder/agent-firewall/version.md` uses `source = "dev.registry.coder.com/coder/claude-code/coder"` in both Terraform examples instead of `registry.coder.com` [E: docs/ai-coder/agent-firewall/version.md:L38-L44 · Coder before v2.30.0 with Claude Code module v4.7.0+] [E: docs/ai-coder/agent-firewall/version.md:L55-L60 · Claude Code module before v4.7.0].
- **Non-existent CLI command and broken doc links:** `docs/admin/templates/startup-coordination/example.md` cites `coder exp sync wait` (actual command is `coder exp sync start`) [E: docs/admin/templates/startup-coordination/example.md:L213-L214 · After]. `docs/admin/templates/extending-templates/jetbrains-airgapped.md` tells readers to "follow our guide here until step 16" without a link and embeds a stale URL path in its GitHub issue template [E: docs/admin/templates/extending-templates/jetbrains-airgapped.md:L11-L11 · JetBrains IDEs in an air-gapped environment] [E: docs/admin/templates/extending-templates/jetbrains-airgapped.md:L145-L145 · 5. Setup SSH connection with JetBrains Gateway]. `docs/admin/users/idp-sync.md` has a broken Markdown link `[Windows Server documentation] (https://...)` and an invalid UUID containing `q` [E: docs/admin/users/idp-sync.md:L352-L352 · CLI] [E: docs/admin/users/idp-sync.md:L483-L483 · Active Directory Federation Services (ADFS)]. `docs/admin/users/index.md` links the `role` user filter to `codersdk#TemplateRole` instead of site/org roles and exemplifies `role:admin` [E: docs/admin/users/index.md:L173-L194 · User filtering].

### 3. Architectural Claims, Product Capabilities & Governance Model

- **Coder Agents control-plane architecture:** The native agent loop runs inside `coderd` (no separate service), keeps LLM API keys encrypted in the database (never in workspaces), routes LLM requests through AI Gateway (with optional global BYOK including AWS Bedrock bearer keys), and invokes workspace tools (`read_file`, `write_file`, `edit_files`, `execute`, `process_*`, `attach_file`) lazily over the existing Tailnet/DERP workspace daemon HTTP API with zero inbound workspace ports [E: docs/ai-coder/agents/architecture.md:L11-L59 · Architecture at a glance] [E: docs/ai-coder/agents/architecture.md:L108-L132 · Workspace connection lifecycle] [E: docs/ai-coder/agents/models.md:L82-L109 · Credential selection].
- **Coder Agents extensibility & experimental controls:**
  - Workspace agent pushes shallow context snapshots (64 KiB/file, 2 MiB total, 500 resources) covering instruction files (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`), skills across four sources (workspace, personal, organization, project, up to 100 stored skills each, qualified aliases on collision), and `.mcp.json` tools (`serverName__toolName`), pinned per chat [E: docs/ai-coder/agents/extending-agents.md:L8-L65 · How the workspace shares context with chats] [E: docs/ai-coder/agents/extending-agents.md:L332-L348 · Skills with the same name]. Note: `agents/index.md` and `agents/architecture.md` still state `read_skill` only activates for `.agents/skills/`, lagging behind `extending-agents.md` [E: docs/ai-coder/agents/index.md:L265-L265 · Built-in tools] [E: docs/ai-coder/agents/architecture.md:L190-L194 · Workspace extension tools].
  - Experimental ACP subagents (`CODER_EXPERIMENTS=chat-acp-subagents`) delegate from execute mode to external workspace harnesses (`~/.coder/acp/*.json`), use harness credentials directly, and **automatically approve all tool permission requests** received through the adapter [E: docs/ai-coder/agents/acp-subagents.md:L11-L60 · Configure a harness].
  - Dual-pod Kubernetes sandboxing selects the top-level `coder_agent` whose name ends in `-coderd-chat` and pairs it with a `NetworkPolicy` blocking all egress except Coder's fixed IP/port (no DNS) while sharing a single `ReadWriteOnce` PVC via `pod_affinity`; AWS VPC CNI requires Deployment-managed Pods rather than standalone Pods [E: docs/ai-coder/agents/platform-controls/agent-isolation.md:L54-L55 · 1. Configure the template] [E: docs/ai-coder/agents/platform-controls/agent-isolation.md:L330-L332 · 1. Configure the template].
  - **Multi-org scoping and breaking upgrade note:** AI providers, system prompts, tool config, and Advisor runtime limits are deployment-wide; models, org instructions, org skills, and admin/personal model overrides are organization-scoped. Upgrading from older deployment-wide override storage deletes existing admin and personal overrides without migration [E: docs/ai-coder/agents/models.md:L314-L334 · Model overrides] [E: docs/ai-coder/agents/platform-controls/advisor.md:L13-L31 · Configuration].
  - **Licensing & Tallyman usage reporting:** Community/Premium allow 5 concurrent agents deployment-wide; AI Premium uses pooled Agent Hours reported hourly (`hb_agent_runtime_v1`, `runtime_ms`) to `https://tallyman-prod.coder.com/api/v1/events/ingest` (shared with Metronome) every ~17 min with 7-day offline backfill [E: docs/ai-coder/agents/licensing-usage.md:L7-L106 · Agent Time usage reporting].
- **Agent Relay (Early Access / Closed Preview):** Connects cloud-hosted Claude Code (`claude.ai/code`) and Cursor Cloud Agents sessions to ephemeral self-hosted Coder workspaces (`ghcr.io/coder/agent-relay`, `oci://ghcr.io/coder/chart/coder-agent-relay`); Coder does not proxy or observe inference [E: docs/ai-coder/agent-relay/index.md:L20-L56 · What Agent Relay is and isn't] [E: docs/ai-coder/agent-relay/claude-code.md:L8-L19 · Claude Code] [E: docs/ai-coder/agent-relay/cursor.md:L6-L15 · Cursor].
- **Agent Firewall (formerly "Agent Boundaries"):** Embedded in Coder binary since v2.30.0 (`coder agent-firewall`), supports `nsjail` (namespaces + veth + iptables; PID namespace and UDP controls marked `implementation in-progress`) and `landjail` (Landlock V4, Linux 6.7+, medium bypass resistance via `evil.com:<HTTP_PROXY_PORT>`), and streams structured `boundary_request` audit logs to `coderd` [E: docs/ai-coder/agent-firewall/index.md:L150-L206 · Implementation Comparison: Namespaces+iptables vs Landlock V4] [E: docs/ai-coder/agent-firewall/version.md:L12-L21 · Coder v2.30.0+].
- **Template & Lifecycle Architecture:**
  - **Declarative script ordering (`coder_script_order`)** requires provider v2.20.0+ and Coder control plane/provisioners/agents v2.39.0+, replacing `coder exp sync` (v2.30+, in-memory DAG over Unix socket) for whole-script start/stop ordering including devcontainer sub-agents [E: docs/admin/templates/extending-templates/script-ordering.md:L13-L23 · Requirements] [E: docs/admin/templates/startup-coordination/usage.md:L10-L29 · Requirements].
  - **Template builder & module caching:** Builder enabled by default (`CODER_DISABLE_TEMPLATE_BUILDER`, mirror via `CODER_TEMPLATE_BUILDER_REGISTRY_URL`); module caching archives `.terraform/modules` up to 20 MB per template version [E: docs/admin/templates/creating-templates.md:L66-L74 · Turn off the template builder] [E: docs/admin/templates/extending-templates/modules.md:L47-L64 · Module caching].
  - **Deprecations & maintenance mode:** Envbuilder is in maintenance mode (use Dev Containers Integration) [E: docs/admin/templates/index.md:L51-L55 · Best Practices]; classic parameter flow (`use_classic_parameter_flow`) is deprecated (upgrade requires provider `>= 2.5.3`) [E: docs/admin/templates/extending-templates/parameters/compatibility-mode.md:L6-L28 · Upgrade from parameter compatibility mode]; `CODER_ALLOW_WORKSPACE_RENAMES` is deprecated in favor of per-template setting [E: docs/admin/templates/managing-templates/index.md:L129-L132 · Enable renaming for a template]; max lifetime is deprecated in favor of autostop requirement [E: docs/admin/templates/managing-templates/schedule.md:L81-L82 · Autostop requirement]; opt-in RFC 7644 SCIM 2.0 handler via `CODER_SCIM_USE_LEGACY=false` [E: docs/admin/users/oidc-auth/index.md:L139-L164 · SCIM 2.0 handler].

### 4. Drift Risks, Omissions, and Repository Style Violations

- **Incomplete retention summary & cross-links:** `docs/admin/setup/data-retention.md` says only API keys and workspace agent logs have non-zero defaults (`7d`), omitting AI Gateway (`60d`) listed 14 lines later, and fails to cross-link Coder Agents' separate conversation retention (`30d`), auto-archive (`0d`), and debug data retention (`30d`) [E: docs/admin/setup/data-retention.md:L20-L36 · Overview] [E: docs/ai-coder/agents/platform-controls/chat-retention.md:L10-L37 · Configuration] [E: docs/ai-coder/agents/platform-controls/chat-auto-archive.md:L53-L57 · Configuration] [E: docs/ai-coder/agents/platform-controls/chat-debug-retention.md:L19-L25 · Configuration].
- **Stale provider/resource patterns across older template docs:** Multiple docs still use deprecated `coder_agent.startup_script`, deprecated `data.coder_workspace.me.owner`, or ancient provider pins (`>= 0.2, < 0.3` in `dependencies.md`) [E: docs/admin/templates/managing-templates/dependencies.md:L44-L57 · Lock your provider and module versions] [E: docs/admin/templates/troubleshooting.md:L5-L106 · Startup script issues] [E: docs/admin/templates/extending-templates/docker-in-workspaces.md:L28-L44 · Use Sysbox in Docker-based templates].
- **External third-party assets & missing frontmatter:** `docs/admin/templates/extending-templates/external-auth.md` lacks YAML frontmatter [E: docs/admin/templates/extending-templates/external-auth.md:L1-L6 · External authentication]; `web-ides.md` hotlinks a personal GitHub repo icon (`matifali/logos`) [E: docs/admin/templates/extending-templates/web-ides.md:L327-L327 · File Browser]; `nsjail/index.md` hotlinks a GitHub `user-attachments` asset [E: docs/ai-coder/agent-firewall/nsjail/index.md:L27-L27 · Architecture]; `agents/index.md` hotlinks `raw.githubusercontent.com` for its video [E: docs/ai-coder/agents/index.md:L13-L16 · Coder Agents].
- **Repository style-guide violations (Unicode em/en dashes, broken headings, duplicates):**
  - Unicode em/en dashes appear in `prebuilt-workspaces.md` L98, `process-priority.md` L9 & L31, `nsjail/ecs.md` L24, and `agents/getting-started.md` L207 (en dash), L233, & L313 [E: docs/admin/templates/extending-templates/process-priority.md:L9-L31 · Prerequisites] [E: docs/ai-coder/agents/getting-started.md:L207-L313 · Pilot with a small group].
  - Duplicated prose/bullets: `parameters/form-types.md` L15-L16 duplicates the `form_type` sentence [E: docs/admin/templates/extending-templates/parameters/form-types.md:L15-L16 · Form types]; `agents/index.md` L286 & L289 duplicate the plan-mode external MCP bullet [E: docs/ai-coder/agents/index.md:L286-L289 · Plan mode]; `open-in-coder.md` L108-L110 splits a heading mid-sentence [E: docs/admin/templates/open-in-coder.md:L108-L110 · 5. Optional]; `chat-auto-archive.md` L59 uses `AI Settings` instead of `Admin settings > AI` used by sibling pages [E: docs/ai-coder/agents/platform-controls/chat-auto-archive.md:L59-L59 · Configuration].

---

## Part 3 of 12 (90 FULL files, 10136 lines)

- **Module:** `docs` (Part 3 of 12, shard `docs__part03of12`)
- **Pinned HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Files Covered:** 90 / 90 (45 Markdown docs, 45 SVG assets)
- **Total Lines Read:** 10,136 / 10,136 (`FULL` read policy across all 90 files)

## Summary & Key Findings

### Architectural Claims & Product Capabilities
- **Control-Plane Agent Architecture:** Coder Agents executes the agent loop, LLM inference, tool dispatch, and chat state persistence inside the Coder control plane (`coderd`) rather than inside workspaces, allowing workspaces to be fully network-isolated except for control-plane and Git egress [E: docs/ai-coder/agents/platform-controls/index.md:L27-L30 · Design philosophy] [E: docs/ai-coder/agents/platform-controls/template-optimization.md:L119-L131 · Configure network boundaries]. Built-in tools (`list_templates`, `read_template`, `create_workspace`) execute with the chat owner's RBAC identity and return deterministic `next_step` directives alongside an affinity-weighted template ranking formula [E: docs/ai-coder/agents/tools.md:L23-L31 · How tool calls work] [E: docs/ai-coder/agents/tools.md:L60-L114 · How templates are ranked].
- **Deployment vs. Organization Configuration Split:** AI providers (upstream endpoints and credentials), deployment system prompt, plan-mode instructions, personal override toggle, Advisor runtime limits, lifecycle/autostop fallback, and retention are deployment-scoped; chat models, default model, admin model overrides (including computer use), MCP servers, organization instructions, and organization skills are organization-scoped with per-resource group/user ACLs defaulting to `Everyone` [E: docs/ai-coder/agents/platform-controls/organizations.md:L14-L40 · What each scope owns] [E: docs/ai-coder/agents/platform-controls/organizations.md:L115-L131 · Manage model and MCP server access].
- **AI Gateway Topologies & Governance:** AI Gateway (Premium / AI Governance, GA v2.30, enabled by default as of v2.34) runs either embedded in `coderd` (`/api/v2/ai-gateway/<provider>/`) or as a standalone data-plane service (`coder ai-gateway start`, v2.36+, Helm chart `oci://ghcr.io/coder/chart/coder-ai-gateway`) connected to `coderd` via a versioned control RPC using deployment-level owner-only gateway keys [E: docs/ai-coder/ai-governance.md:L60-L63 · GA status and availability] [E: docs/ai-coder/ai-gateway/setup.md:L14-L29 · Activation] [E: docs/ai-coder/ai-gateway/reference.md:L8-L60 · Deployment topologies / Version compatibility] [E: docs/ai-coder/ai-gateway/standalone.md:L14-L127 · Before you begin / Run AI Gateway in Kubernetes]. AI Gateway Proxy always runs in-process inside `coderd`, performing MITM TLS interception for enabled provider hostnames and tunneling other destinations (blocking private/reserved IPs atomically against DNS rebinding) [E: docs/ai-coder/ai-gateway/ai-gateway-proxy/setup.md:L5-L105 · Setup / Restrict proxy access].
- **Cost Controls, Pricing, & Content-Free Governance:** v2.36 replaces native Coder Agents cost tracking with AI Governance Cost Control using per-group monthly USD budgets (max $1,000,000, `highest` policy, UTC calendar month), per-user overrides, and bundled `models.dev` pricing (overridable via experimental `coder exp ai-model-prices`) [E: docs/ai-coder/ai-gateway/cost-controls.md:L34-L280 · Deployment settings / Budget / How spend is calculated]. Setting `--ai-gateway-disable-content-recording=true` drops verbatim prompts, tool inputs, and model thoughts from the DB while preserving budgets/spend and optionally streaming records to SIEM via `--ai-gateway-structured-logging-source=gateway` [E: docs/ai-coder/ai-gateway/setup.md:L188-L229 · Disable content recording] [E: docs/ai-coder/ai-gateway/cost-controls.md:L368-L377 · Cost controls without conversation content].
- **Coder Tasks Removal & Migration:** Coder Tasks (`/api/v2/tasks`, `coder task` CLI, `coder_ai_task`, `coder_task`, `CODER_TASK_ID`/`CODER_TASK_PROMPT`) was deprecated in v2.34 and removed; all integrations must migrate to the Chats API (`/api/v2/chats`) and `coder/create-agent-chat-action` [E: docs/ai-coder/agents/tasks-to-chats-migration.md:L5-L23 · When to migrate] [E: docs/ai-coder/agents/tasks-to-chats-migration.md:L267-L321 · Update GitHub Actions integrations] [E: docs/ai-coder/agents/tasks-to-chats-migration.md:L419-L421 · What to remove from migrated task templates].
- **Security Controls & Experimental Surfaces:** MCP server outgoing identity headers (`X-Coder-Owner-Id`, `X-Coder-Chat-Id`, `X-Coder-Subchat-Id`, `X-Coder-Workspace-Id`) support HMAC-SHA256 `v1=` request signing with a 300s replay bound [E: docs/ai-coder/agents/platform-controls/mcp-servers.md:L153-L222 · Coder identity headers]. Experimental capabilities documented in this shard include `chat-virtual-desktop` (Anthropic/OpenAI Responses API computer use), `chat-inline-mcp-servers` (with kill switch `--disable-chat-caller-supplied-tools`), `mcp-server-http` (`/api/experimental/mcp/http`), early-access Projects and memory APIs (`/api/experimental/organizations/{organization}/chats/projects/{project}/memories`), and organization skill preference APIs [E: docs/ai-coder/agents/platform-controls/virtual-desktop.md:L5-L65 · Virtual desktop] [E: docs/ai-coder/agents/platform-controls/mcp-servers.md:L257-L379 · Inline MCP servers (experimental)] [E: docs/ai-coder/agents/projects.md:L5-L116 · Projects] [E: docs/ai-coder/mcp-server.md:L84-L110 · Remote MCP Server].

### Critical Drift, Contradictions & Broken / Deprecated References
1. **Quickstart vs. Customize-Your-Template Guide Drift (High Impact):** `docs/get-started/index.md` Step 4 was updated to use the **Template Builder** creating `my-docker-template` from the **Docker** base template [E: docs/get-started/index.md:L209-L243 · Step 4: Create your first template and workspace], yet its own "What's next?" section (L331) and ALL FOUR guides in `docs/get-started/customize-your-template/` (`index.md`, `add-a-language.md`, `install-command-line-tools.md`, `authenticate-to-github.md`) still assume the older **Coder Quickstart** (`quickstart`) template with `install-languages.sh.tftpl`, `Programming Languages` parameter, `Git Repository (Optional)` parameter, and presets [E: docs/get-started/index.md:L329-L333 · Make the workspace fit how you work] [E: docs/get-started/customize-your-template/index.md:L5-L105 · Open the template for editing] [E: docs/get-started/customize-your-template/add-a-language.md:L7-L159 · Step 1 / Step 4]. Additionally, three guides link to `./index.md#open-the-template-for-editing` using the stale title "Customize workspace startup" instead of "Customize your template" [E: docs/get-started/customize-your-template/add-a-language.md:L13 · intro note] [E: docs/get-started/customize-your-template/authenticate-to-github.md:L15 · intro note] [E: docs/get-started/customize-your-template/install-command-line-tools.md:L187,L265 · Step 4 / Step 5].
2. **Self-Contradiction on MCP Prompts Support:** `docs/ai-coder/mcp-server.md` explicitly states under Remote MCP Server that "The server exposes tools only. MCP resources, prompts, structured tool output, elicitation, and the MCP Tasks extension are not implemented" [E: docs/ai-coder/mcp-server.md:L90-L91 · Remote MCP Server], then contradicts itself later on the same page under `## Available Prompts` by listing `coder_agents_delegate` and `coder_agents_check` without distinguishing local stdio vs. remote HTTP [E: docs/ai-coder/mcp-server.md:L207-L213 · Available Prompts].
3. **Legacy Metric Removal Timeline Contradiction:** `docs/ai-coder/ai-gateway/monitoring.md` states legacy `coder_aibridged_*` and `coder_aibridgeproxyd_*` metric names are "planned for removal in v2.37" [E: docs/ai-coder/ai-gateway/monitoring.md:L93-L95 · Metric name migration], whereas `docs/ai-coder/ai-gateway/rebranding-migration.md` states "The old prefixes are retained for backward compatibility with no planned removal date" [E: docs/ai-coder/ai-gateway/rebranding-migration.md:L140 · Metrics].
4. **Legacy Spend Page Availability Contradiction:** `docs/ai-coder/agents/platform-controls/spend-management.md` says native cost tracking and the native **Spend** page "are removed from the application" and "unavailable" after upgrading [E: docs/ai-coder/agents/platform-controls/spend-management.md:L27-L37 · Budgets], whereas `docs/ai-coder/ai-gateway/cost-controls.md` says "The legacy Coder Agents Spend page remains available until v2.37" [E: docs/ai-coder/ai-gateway/cost-controls.md:L339-L340 · Migrate from Coder Agents Cost Control].
5. **Misplaced Structured Logging Table in `setup.md`:** In `docs/ai-coder/ai-gateway/setup.md`, the structured logging filter note and `record_type` schema table (`interception_start`, `interception_end`, `token_usage`, `prompt_usage`, `tool_usage`, `model_thought`) are misplaced at the end of `### What you lose` under `## Disable content recording` instead of under `## Structured Logging` [E: docs/ai-coder/ai-gateway/setup.md:L218-L241 · What you lose].
6. **Contradictory Request Body in `tasks-to-chats-migration.md`:** Step 2 of Migration Steps states "`organization_id` is required in the request body" [E: docs/ai-coder/agents/tasks-to-chats-migration.md:L112 · Update task creation calls], yet the verification `curl` example in "How to test your migration" Step 2 omits `organization_id` [E: docs/ai-coder/agents/tasks-to-chats-migration.md:L490-L497 · 2. Create a chat and confirm the response]. The same file also contains an absolute doc URL (`https://coder.com/docs/ai-coder/agents/getting-started`) instead of a relative link, a no-op Terraform diff (`- version = ">= 2.13"` / `+ version = ">= 2.13"`), and unresolved `<!-- NEEDS REVIEW -->` / `<!-- TODO -->` comments [E: docs/ai-coder/agents/tasks-to-chats-migration.md:L73,L325-L327,L358-L359,L385-L386 · Migration steps / Template recommendations].
7. **Deprecated Feature Still Promoted as Core Pillar:** `docs/ai-coder/ai-gateway/mcp.md` marks Injected MCP in AI Gateway as deprecated (security-only patches) [E: docs/ai-coder/ai-gateway/mcp.md:L10-L13 · MCP], yet `docs/ai-coder/ai-gateway/index.md` and `docs/ai-coder/ai-governance.md` still market centralized MCP administration in AI Gateway as a core value proposition without mentioning deprecation [E: docs/ai-coder/ai-gateway/index.md:L21-L22 · AI Gateway] [E: docs/ai-coder/ai-governance.md:L11,L50-L53 · Standardize MCP tools and servers].
8. **AI Gateway Proxy Architecture Misstatement in `providers.md`:** `docs/ai-coder/ai-gateway/providers.md` refers to AI Gateway Proxy as "the external proxy" [E: docs/ai-coder/ai-gateway/providers.md:L329 · Monitoring and reloads], conflicting with `ai-gateway-proxy/setup.md` and `reference.md` which state the proxy runs in-process inside `coderd` [E: docs/ai-coder/ai-gateway/ai-gateway-proxy/setup.md:L5-L6 · Setup] [E: docs/ai-coder/ai-gateway/reference.md:L45 · Standalone gateway].
9. **Commented-Out JetBrains Module vs. Active Presets in Quickstart Examples:** All three Customize-Your-Template final `main.tf` listings comment out `module "jetbrains"` with a `TODO` citing a ghost-parameter bug in Coder's dynamic parameter system when `count = 0`, yet the `Backend (Go)` and newly added `Ruby Development` presets still specify `ides = jsonencode(["code-server", "jetbrains"])` and `jetbrains_ides` [E: docs/get-started/customize-your-template/add-a-language.md:L215-L225,L598-L609,L651-L660 · Step 5 / Final code].
10. **Style, Formatting, Typos, & Asset Hygiene:**
    - **Em-dash policy violations** (against `AGENTS.md` / docs style guide) in `mcp-servers.md` (L72, L101-L103), `template-optimization.md` (L61, L128-L129), and `audit.md` (L132-L134) [E: docs/ai-coder/agents/platform-controls/mcp-servers.md:L72,L101-L103 · OAuth2] [E: docs/ai-coder/agents/platform-controls/template-optimization.md:L61,L128-L129 · Examples / Configure network boundaries] [E: docs/ai-coder/ai-gateway/audit.md:L132-L134 · Next steps].
    - **Broken Markdown / JSON syntax & typos:** Extra pipe cell in `audit.md` L15 [E: docs/ai-coder/ai-gateway/audit.md:L15 · Concepts]; stray trailing `|` row in `clients/index.md` L65 [E: docs/ai-coder/ai-gateway/clients/index.md:L65 · Compatibility]; `json` code fence containing `//` comments and trailing commas in `zed.md` L17-L41 [E: docs/ai-coder/ai-gateway/clients/zed.md:L17-L41 · Centralized API Key]; "Factort's Droid agent" typo in `factory.md` L8 [E: docs/ai-coder/ai-gateway/clients/factory.md:L8 · Factory]; "theleft side bar" typo in `jetbrains.md` L37 [E: docs/ai-coder/ai-gateway/clients/jetbrains.md:L37 · Use the AI Assistant]; dangling word "last" in `ai-gateway/index.md` L41 [E: docs/ai-coder/ai-gateway/index.md:L41 · When to use AI Gateway]; raw `&amp;` HTML entity in heading of `ide-agents.md` L33 [E: docs/ai-coder/ide-agents.md:L33 · Pre-Configuring Extensions & Plugins].
    - **Unresolved TODOs:** `TODO(AIGOV-685)` comments for experimental User Spend UI/API in `spend-management.md` (L58-L61) and `cost-controls.md` (L296-L302, L328-L330) [E: docs/ai-coder/agents/platform-controls/spend-management.md:L58-L61 · Spend details] [E: docs/ai-coder/ai-gateway/cost-controls.md:L296-L302,L328-L330 · Monitor spend].
    - **SVG asset hygiene:** `licensing.svg` and `orgs.svg` are duplicate building icons with identical paths [E: docs/images/icons/licensing.svg:L1-L3 · svg] [E: docs/images/icons/orgs.svg:L1-L3 · svg]; `dependency.svg` retains raw draw.io `<mxfile>` XML metadata including browser user-agent [E: docs/images/icons/dependency.svg:L1-L4 · svg]; `access.svg` (`\n\r` LFCR sequences) and `computer-code.svg` (`\r\n` CRLF) contain non-LF line endings [E: docs/images/icons/access.svg:L1-L16 · svg] [E: docs/images/icons/computer-code.svg:L1-L20 · svg]; several icons mix hardcoded light (`#e8eaed`/`#fff`) and dark (`#000000`) fills [E: docs/images/icons/lan.svg:L1 · svg] [E: docs/images/icons/generic.svg:L1-L8 · svg]; and legacy `images/aibridge/` asset paths remain across AI Gateway docs [E: docs/ai-coder/ai-gateway/index.md:L5 · AI Gateway].

---

## Part 4 of 12 (22 FULL files, 901 lines)

## Summary & Key Findings

This shard covers 22 SVG documentation image assets (901 total lines) under `docs/images/icons/` (20 UI/product icons) and `docs/images/` (2 composite/product logos: `ide-icons.svg` and `k8s.svg`). No Markdown prose, configuration files, or secrets appear in this shard; all findings concern documentation visual asset hygiene, theming compatibility, SVG optimization, and standards compliance.

- **Mixed icon libraries and inconsistent theming/fill conventions (dark-mode & CSS drift risk):** The 20 files under `docs/images/icons/` pull from at least five distinct sources with conflicting color models and viewBoxes:
  - Material Icons (24x24 default fill, no stroke): `rbac.svg`, `scale.svg`, `science.svg`, `secrets.svg`, `speed.svg`, `system.svg`, `table-rows.svg`, `toggle_on.svg`, `upgrade.svg`, `users.svg`, plus widthless `star.svg` and `wrench.svg` [E: docs/images/icons/rbac.svg:L1-L5 · svg] [E: docs/images/icons/star.svg:L1-L3 · svg].
  - Material Symbols (48x48, `viewBox="0 96 960 960"`): `security.svg` [E: docs/images/icons/security.svg:L1-L3 · svg].
  - Feather Icons (24x24, `stroke="currentColor"`): `rocket.svg` and `terminal.svg` [E: docs/images/icons/rocket.svg:L1-L6 · svg.feather-rocket] [E: docs/images/icons/terminal.svg:L1-L3 · svg.feather-terminal].
  - SVG Repo exports (800px x 800px with hardcoded colors): `stairs.svg` (`fill:#000000`), `stopwatch.svg` (`stroke="#000000"`), and `trash.svg` (`fill="#1C274C"`) [E: docs/images/icons/stairs.svg:L5-L9 · style.st0] [E: docs/images/icons/stopwatch.svg:L2-L3 · path] [E: docs/images/icons/trash.svg:L2-L4 · path].
  - Custom/brand SVGs with hardcoded fills or strokes: `rancher.svg` uses hardcoded `fill="white"` on a 201x94 canvas (invisible on light backgrounds without container styling) [E: docs/images/icons/rancher.svg:L1-L4 · path], and `wand.svg` uses `version="1.2"` with hardcoded `stroke:#000` [E: docs/images/icons/wand.svg:L1-L1 · style.a].
- **Responsive scaling bug in `k8s.svg` (missing `viewBox`):** `docs/images/k8s.svg` specifies fixed `width="777"` and `height="753.91779"` attributes without a `viewBox`, which prevents clean responsive scaling when embedded in docs containers [E: docs/images/k8s.svg:L4-L20 · svg#svg2]. It also ships unstripped Inkscape 1.2.1 editor metadata (`<sodipodi:namedview>` and RDF `<metadata>` containing a humorous pronunciation note for `kubectl`) [E: docs/images/k8s.svg:L25-L63 · sodipodi:namedview, metadata#metadata7].
- **Heavy embedded raster PNG and deprecated `xlink` in `ide-icons.svg`:** `docs/images/ide-icons.svg` (1107x138) displays six supported IDE/editor integrations (an embedded raster icon in slot 1, followed by vector VS Code, JetBrains GoLand, JetBrains IntelliJ IDEA, JetBrains PyCharm, and Jupyter logos) [E: docs/images/ide-icons.svg:L1-L117 · svg]. Slot 1 (`<pattern id="a">`) embeds a 470x470 base64-encoded PNG (`#aD`) on a single ~146 KB line, inflating the SVG to ~196 KB and hindering diffability [E: docs/images/ide-icons.svg:L713-L716 · pattern#a, image#aD]. It also uses deprecated `xmlns:xlink`/`xlink:href` attributes, two separate `<defs>` blocks, Figma filter IDs (`effect1_dropShadow_23_86`), and short IDs (`a` through `aD`) susceptible to DOM collisions if inlined [E: docs/images/ide-icons.svg:L1-L4 · defs] [E: docs/images/ide-icons.svg:L689-L716 · clipPath#b, filter#d, image#aD].
- **Inline CSS class and external DOCTYPE hygiene risks:** `stairs.svg` includes an external SVG 1.1 `<!DOCTYPE svg PUBLIC ...>` declaration and generic `.st0` CSS class [E: docs/images/icons/stairs.svg:L3-L9 · DOCTYPE, style.st0], and `wand.svg` defines a generic `.a` CSS class [E: docs/images/icons/wand.svg:L1-L1 · style.a]; both risk style leakage if inlined in HTML/MDX pages.
- **Minor asset hygiene and naming inconsistencies:**
  - Four files omit a trailing newline (`stairs.svg`, `stopwatch.svg`, `trash.svg`, `wand.svg`), while `rancher.svg` has an extra trailing blank line [E: docs/images/icons/stairs.svg:L17-L17 · svg#_x32_] [E: docs/images/icons/stopwatch.svg:L4-L4 · svg] [E: docs/images/icons/trash.svg:L5-L5 · svg] [E: docs/images/icons/wand.svg:L1-L1 · svg] [E: docs/images/icons/rancher.svg:L4-L5 · svg].
  - `secrets.svg` repeats an empty 24x24 bounding-box subpath four times (`M0 0h24v24H0z`) [E: docs/images/icons/secrets.svg:L2-L2 · path].
  - Filename conventions mix hyphens (`table-rows.svg`) and underscores (`toggle_on.svg`) [E: docs/images/icons/table-rows.svg:L1-L4 · svg] [E: docs/images/icons/toggle_on.svg:L1-L4 · svg].
  - `users.svg` renders a single-person silhouette (Material `person`) despite its plural filename [E: docs/images/icons/users.svg:L1-L4 · path].
- **Product capability signal from visual assets:** The logos in this shard reflect documented Coder ecosystem integrations with Kubernetes (`k8s.svg`), Rancher (`rancher.svg`), VS Code, JetBrains IDEs (GoLand, IntelliJ IDEA, PyCharm), and Jupyter (`ide-icons.svg`) [E: docs/images/k8s.svg:L21-L22 · title#title1221] [E: docs/images/icons/rancher.svg:L1-L4 · svg] [E: docs/images/ide-icons.svg:L7-L117 · mask#c, g, path].

---

## Part 5 of 12 (8 FULL files, 15899 lines)

- **Module:** `docs` (Part 5 of 12, shard `docs__part05of12`)
- **Pinned HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Files Covered:** 8 of 8 (`FULL` policy)
- **Total Lines Read:** 15,899 of 15,899

## Summary & Key Findings

### Architectural Claims & Product Capabilities

1. **Five-phase installation lifecycle and single-server defaults:** `docs/install/index.md` organizes deployment into five phases (1. Plan, 2. Prepare prerequisites, 3. Install control plane, 4. Validate, 5. Operate and maintain) alongside a 10-minute single-server quickstart `[E: docs/install/index.md:L9-L53 · Choose your path,The five phases]`. Unset `CODER_ACCESS_URL` automatically opens a `try.coder.app` tunnel, and unset `CODER_PG_CONNECTION_URL` uses built-in PostgreSQL (migrating later to an external DB requires a dump/restore downtime window) `[E: docs/install/index.md:L30-L37,L101-L103 · Run Coder on a single server,Decisions worth making deliberately]`. Eight cross-team operational roles are mapped across phases 1 to 5 `[E: docs/install/index.md:L110-L129 · Who does the work]`.
2. **External provisioner isolation, concurrency, and tag-routing model:** External provisioner daemons (`coder provisioner start`) decouple Terraform execution from `coderd` for build isolation, API isolation, secret isolation, and control-plane offload; each daemon executes 1 concurrent build at a time, and built-in daemons are disabled with `coder server --provisioner-daemons=0` `[E: docs/install/operate/provisioners/index.md:L5-L28,L328-L335 · External provisioners,Disable built-in provisioners]`. Three authentication mechanisms are documented: Scoped Key (recommended, org- and tag-scoped via `coder provisioner keys create` / `CODER_PROVISIONER_DAEMON_KEY`), User Tokens (`Template Admin` or `Owner`, or any user for user-scoped daemons), and Global PSK (not recommended, `--provisioner-daemon-psk` / `--psk`, always org-scoped) `[E: docs/install/operate/provisioners/index.md:L30-L111,L217-L221 · Authentication,Types of provisioners]`. A 21-row truth table generated from `TestAcquirer_MatchTags/GenTable` defines implicit `scope`/`owner` and explicit tag-matching semantics, and notes `coder_workspace_tags` does not apply to template import jobs `[E: docs/install/operate/provisioners/index.md:L113-L210 · Provisioner Tags]`. Provisioner daemons expose Prometheus metrics on `http://localhost:2112/` when `CODER_PROMETHEUS_ENABLE` / `--prometheus-enable` is set `[E: docs/install/operate/provisioners/index.md:L337-L345 · Prometheus metrics]`.
3. **Provisioner job lifecycle and operations boundary:** `docs/install/operate/index.md` separates Phase 5 deployment operations (external provisioners, upgrades including Extended Support Release paths, and uninstall) from day-to-day administration in `../../admin/index.md` `[E: docs/install/operate/index.md:L1-L19 · Operate and maintain]`. `manage-provisioner-jobs.md` documents five job states (`Pending`, `Running`, `Completed`, `Failed`, `Canceled`) and management via Dashboard, CLI (`coder provisioner jobs list`, `coder provisioner jobs cancel <job-id>`), and API `[E: docs/install/operate/provisioners/manage-provisioner-jobs.md:L12-L88 · How to find provisioner jobs,Provisioner job status,Troubleshoot provisioner jobs]`.
4. **Upgrade safety policy (no rollback):** `docs/install/operate/upgrade.md` explicitly warns in a `[!CAUTION]` block that Coder does not support rollbacks and operators must take a database snapshot before upgrading `[E: docs/install/operate/upgrade.md:L7-L10 · Upgrade]`.

### Drift Risks, Factual Bugs, & Broken/Deprecated References

1. **Inverted OIDC boolean logic in `oidc-sequence-diagram.svg` (High severity config bug):** The embedded draw.io diagram (modified `2023-08-14`, diagrams.net `21.6.6`, glyph-outlined SVG spanning 15,136 lines) labels the "Fetch user info" step with `$CODER_OIDC_IGNORE_USERINFO` and `"Configurable step, will skip if set to false"` `[E: docs/images/oidc-sequence-diagram.svg:L10 · mxCell#eYKO086i2hVpJxTEME1l-69]`. That condition is inverted: setting `CODER_OIDC_IGNORE_USERINFO=true` skips the userinfo request, whereas `false` fetches it.
2. **Wrong environment variable in Group Sync step of `oidc-sequence-diagram.svg` (High severity copy/paste bug):** Inside the "Group Sync" box, step 2 instructs `"Rename groups in list with CODER_OIDC_USER_ROLE_MAPPING"` `[E: docs/images/oidc-sequence-diagram.svg:L10 · mxCell#eYKO086i2hVpJxTEME1l-84]`. Group renaming uses `CODER_OIDC_GROUP_MAPPING`; `CODER_OIDC_USER_ROLE_MAPPING` belongs to the Roles Sync box (`mxCell#eYKO086i2hVpJxTEME1l-112`) `[E: docs/images/oidc-sequence-diagram.svg:L10 · mxCell#eYKO086i2hVpJxTEME1l-112]`.
3. **Non-standard OAuth2/OIDC parameter and response depiction in `oidc-sequence-diagram.svg`:** The authorize redirect uses `redirect_url=...` instead of standard `redirect_uri=...` and comma-delimited `scope=openid,profile,email` instead of space-delimited scopes, while the `POST /oauth/token` response payload depicts `"email": "alice@coder.com"` at top level alongside `id_token`/`access_token` `[E: docs/images/oidc-sequence-diagram.svg:L10 · mxCell#eYKO086i2hVpJxTEME1l-12,eYKO086i2hVpJxTEME1l-41]`. The asset is also bloated (15,136 lines of outlined Inkscape/Cairo glyph paths and `<use>` references from lines 11 to 15,136) `[E: docs/images/oidc-sequence-diagram.svg:L11-L15136 · defs#defs888,svg#svg6042]`.
4. **Provisioner job API path drift and cancel/delete terminology mismatch:** `manage-provisioner-jobs.md` cites `/api/v2/provisioner/jobs` (candidate drift against org-scoped v2 provisioner job routes in `coderd`) and says `"To delete a job, select the 🚫"` while the rest of the document refers exclusively to canceling jobs `[E: docs/install/operate/provisioners/manage-provisioner-jobs.md:L27-L28,L38,L52,L68,L84-L88 · How to find provisioner jobs,Manage provisioner jobs from the dashboard,When to cancel provisioner jobs]`.
5. **Broken Windows uninstall command and missing deployment targets in `uninstall.md`:** The Windows tab uses a `ps1` fence containing cmd syntax `rmdir %AppData%\coderv2` without `/s /q` (fails on non-empty directories in both PowerShell and cmd), Linux package removal still cites `yum` for Fedora/RHEL/SUSE, macOS/Windows tabs omit cache cleanup, and the guide omits Helm/Kubernetes (`helm uninstall`), Docker Compose, and systemd service stop/disable/unit removal steps before deleting `/etc/coder.d/coder.env` `[E: docs/install/operate/uninstall.md:L24-L28,L64-L68,L79-L94 · Fedora, CentOS, RHEL, SUSE,Coder as a system service configuration,Windows]`.
6. **Outdated upgrade commands and missing platforms in `upgrade.md`:** Uses deprecated Compose v1 `docker-compose pull coder && docker-compose up -d coder`, instructs `winget install Coder.Coder` instead of `winget upgrade Coder.Coder`, omits `sudo` on `systemctl` calls (inconsistent with `uninstall.md`), and omits `brew upgrade` and native Linux package-manager upgrade steps `[E: docs/install/operate/upgrade.md:L26-L29,L35-L41,L59-L70 · Coder install script,docker-compose,Coder AMI on AWS,Windows]`.
7. **Example inconsistencies in `provisioners/index.md`:** The Helm walkthrough creates `my-cool-key` but prints output `Successfully created provisioner key kubernetes-key!` `[E: docs/install/operate/provisioners/index.md:L259-L264 · Example: Running an external provisioner with Helm]`. The VM and Docker examples still authenticate via `CODER_SESSION_TOKEN` (user token) instead of the recommended `CODER_PROVISIONER_DAEMON_KEY` (scoped key) `[E: docs/install/operate/provisioners/index.md:L308-L326 · Example: Running an external provisioner on a VM,Example: Running an external provisioner via Docker]`.

### Security, Configuration, & Style/Manifest Observations

1. **Secrets hygiene:** No real credentials or tokens appear in any of the 8 shard files; all examples use placeholders (`your_token`, `my-key`, `coder_session_token=<>`). `provisioners/index.md` properly flags Global PSK as not recommended and recommends scoped keys `[E: docs/install/operate/provisioners/index.md:L30-L111 · Authentication]`.
2. **Style and markdown issues:**
   - `docs/install/operate/provisioners/index.md` contains irregular extra spaces in sample CLI output (`provisioner key   my-key!`, `will not be shown    again.`), single-hyphen `-tag=scope=<scope>` alongside `--tag`, and double-plural typo `"provisioners daemons"` `[E: docs/install/operate/provisioners/index.md:L49,L61,L214,L344 · Scoped Key (Recommended),Types of provisioners,Prometheus metrics]`.
   - `docs/install/operate/provisioners/manage-provisioner-jobs.md` uses a curly apostrophe `wasn’t` `[E: docs/install/operate/provisioners/manage-provisioner-jobs.md:L66 · When to cancel provisioner jobs]`.
   - `docs/install/operate/uninstall.md` uses `<!-- markdownlint-disable MD024 -->` to permit repeated OS tab headings `[E: docs/install/operate/uninstall.md:L5 · markdownlint-disable]`.
   - `docs/install/index.md` relies on the custom `<children></children>` rendering tag `[E: docs/install/index.md:L108 · children]`.

---

## Part 6 of 12 (90 FULL files, 9067 lines)

## Summary & Key Findings

This shard covers 90 documentation and manifest files (9,067 total lines read across 90 FULL files) spanning four areas of `docs/`:
1. **Install lifecycle documentation** (`docs/install/plan/*`, `prepare/*`, `server/*`, `validate/*`, and `operate/upgrade/*`).
2. **Documentation navigation manifest source tree and compiled artifacts** (`docs/manifest/**/*.yml`, `docs/manifest/generated/{cli,rest-api}.json`, and compiled `docs/manifest.json`).
3. **URL redirects** (`docs/redirects.json`).
4. **Agent Debug API reference** (`docs/reference/agent-api/{index,debug}.md`).

### Architectural Claims & Product Capabilities

- **Control plane, provisioner, and AI governance topology**: `coderd` (`coder server`) is the only component communicating with PostgreSQL (recommended external PostgreSQL 13+); it serves UI, HTTP API, Dev URLs, workspace web apps, and agent registration, while `provisionerd` executes Terraform (default 3 built-in daemons per `coderd` replica; external provisioners isolate builds and scale horizontally at 1 concurrent build per daemon) [E: docs/install/plan/architecture.md:L22-L87 · Primary components / Data Layer] [E: docs/install/plan/sizing/index.md:L46-L88 · Coder control plane / Provisioner].
- **AI Gateway embedded vs. standalone architecture**: AI Gateway supports embedded mode inside `coderd` and standalone replicas (`oci://ghcr.io/coder/chart/coder-ai-gateway`) that hold no authoritative database state and connect back to `coderd` over a control connection for Coder API key validation, provider configuration snapshots, and AI session recording [E: docs/install/plan/architecture.md:L116-L135 · AI Gateway] [E: docs/install/server/kubernetes/index.md:L186-L190 · Standalone AI gateway chart].
- **ESR 2.24 to 2.29 to 2.34 product evolution**: Coder Tasks reached GA in 2.29 and was deprecated in 2.34 in favor of Coder Agents (control-plane native AI coding agent introduced in 2.32, Beta in 2.33, Chats API) [E: docs/install/operate/upgrade/esr-2.24-2.29-upgrade.md:L15-L26 · Coder Tasks] [E: docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md:L15-L49 · Coder Agents]. AI Bridge was renamed to AI Gateway (`CODER_AI_GATEWAY_ENABLED`, now defaulting to `true`), provider config moved from env vars into the database (seeding once then failing startup on drift), and Agent Boundaries was renamed to Agent Firewall with Landjail mode [E: docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md:L50-L78 · AI Gateway and AI Governance / Agent Firewall] [E: docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md:L161-L162 · Changes to be Aware of].
- **Upgrade and database migration mechanics**: Direct 2.29 to 2.34 upgrades apply 108 migrations on startup, including exclusive-lock conversions of `tailnet_peers`, `tailnet_tunnels`, and `tailnet_coordinators` to PostgreSQL `UNLOGGED` tables (not replicated to standbys, truncated on crash recovery), exclusive-lock rebuilds on `users`, and bulk updates on `workspace_agents`, `workspaces`, and `usage_events` [E: docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md:L182-L211 · Upgrade recommendations / Database migrations to watch]. Starting in v2.30.0, Kubernetes Helm chart liveness probes are disabled by default to prevent `CrashLoopBackOff` pod kills during long migrations, and HA deployments are advised to scale down to 0 or 1 replica before `helm upgrade` [E: docs/install/operate/upgrade/best-practices.md:L26-L100 · Pre-upgrade strategy / Kubernetes liveness probes].
- **Offline licensing and air-gapped operation**: License keys are signed JWTs validated locally without outbound connectivity; air-gapped deployments require external PostgreSQL, bundled Terraform binary and provider mirrors, disabling STUN/telemetry/update-check, and setting `CODER_DISABLE_TEMPLATE_BUILDER=true` or `CODER_TEMPLATE_BUILDER_REGISTRY_URL` for JFrog Artifactory mirroring [E: docs/install/prepare/licensing.md:L11-L16 · Offline license validation] [E: docs/install/prepare/airgap.md:L9-L245 · Air-gapped Deployments / Template builder] [E: docs/install/prepare/registry-mirror.md:L144-L158 · Step 6: Point the template builder at your mirror].
- **Agent Debug API**: Exposes four unauthenticated-documented local HTTP GET endpoints on `$CODER_AGENT_DEBUG_ADDRESS`: `/debug/logs` (first 10 MiB of `coder-agent.log`), `/debug/magicsock`, `/debug/magicsock/debug-logging/{state}`, and `/debug/manifest` (returning `agentsdk.Manifest`) [E: docs/reference/agent-api/debug.md:L5-L76 · Debug endpoints].
- **Manifest compilation pipeline**: `docs/manifest/index.yml` defines 8 top-level sidebar sections composed from modular YAML files via `include:` directives plus `children_from:` references to `docs/manifest/generated/cli.json` and `docs/manifest/generated/rest-api.json`, compiled into `docs/manifest.json` via `make gen/docs-manifest` [E: docs/manifest/index.yml:L1-L27 · sections].

### Drift Risks, Broken/Incorrect Configs & Discrepancies

- **Conflicting database and agent sizing numbers across CVA and scale-testing docs**:
  - `docs/install/plan/sizing/index.md` states "Reference architectures for up to 3,000 users" even though it links to `10k-users.md` on line 188 [E: docs/install/plan/sizing/index.md:L32 · CVA Guidance] [E: docs/install/plan/sizing/index.md:L188 · Node sizing].
  - Cloud DB sizing in `sizing/index.md` recommends `2 vCPU / 8-16 GB` (<1000 users), `4 vCPU / 16-32 GB` (1000-2000), and `8 vCPU / 32-64 GB` (2000+), which contradicts the tier reference pages recommending `8 vCPU / 30 GB` (1k), `16 vCPU / 60 GB` (2k), `32 vCPU / 120 GB` (3k), and `64 vCPU / 240 GB` (10k) [E: docs/install/plan/sizing/index.md:L255-L296 · Performance efficiency] [E: docs/install/plan/sizing/1k-users.md:L54-L56 · Database] [E: docs/install/plan/sizing/2k-users.md:L71-L73 · Database] [E: docs/install/plan/sizing/3k-users.md:L70-L72 · Database] [E: docs/install/plan/sizing/10k-users.md:L70-L72 · Database].
  - Idle workspace agent minimum memory is documented as `128 MB` across all four sizing pages (`1k-users.md` through `10k-users.md`) vs. `256 MB` in `scale-testing.md` [E: docs/install/plan/sizing/1k-users.md:L69-L71 · Workspaces] [E: docs/install/validate/scale-testing.md:L170 · Data plane: Workspaces].
  - Scale-test cluster sizing table lists `minimal` (`1 vCPU, 2 Gi`) as having double the RAM of `small` (`1 vCPU, 1 Gi`), and the "Recent scale tests" table is stale (latest entry April 26, 2024 on `v2.10.2`, vs. current mainline `2.38.0`) [E: docs/install/validate/scale-testing/utility.md:L18-L25 · Recent scale tests] [E: docs/install/validate/scale-testing/utility.md:L155-L160 · Kubernetes cluster].
- **Broken/invalid configuration snippets in installation guides**:
  - **Air-gap Dockerfile & Compose errors**: `airgap.md` specifies `ARG TERRAFORM_VERSION=1.17.1` (non-existent/implausible Terraform version), extracts `terraform-provider-aws` into `aws/aws` instead of `hashicorp/aws`, mounts `./plugins:/opt/terraform/plugins` in `compose.yaml` while `filesystem-mirror-example.tfrc` points to `/home/coder/.terraform.d/plugins`, and mis-indents `environment:` at the top-level `services:` mapping instead of under `coder:` [E: docs/install/prepare/airgap.md:L53-L93 · Air-gapped container images] [E: docs/install/prepare/airgap.md:L113-L166 · Docker].
  - **Artifactory module source syntax inconsistency**: `registry-mirror.md` Step 4 uses `source = "https://<your-artifactory-host>/coder/code-server/coder"` (with an invalid `https://` scheme for a Terraform registry address), contradicting its own format rule `source = "<your-artifactory-host>/<namespace>/<module>/coder"` on line 184 [E: docs/install/prepare/registry-mirror.md:L86-L91 · Step 4: Update Template Module Sources] [E: docs/install/prepare/registry-mirror.md:L183-L185 · Supported Namespaces].
  - **OpenShift Route spec and legacy CLI command**: `openshift.md` sets `spec.host: https://coder-example.apps.openshiftapps.com` (OpenShift `Route.spec.host` expects a bare hostname without scheme) and uses legacy `coderv2 templates init` in Step 7 (while using `coder template push` 13 lines later) [E: docs/install/server/openshift.md:L129-L135 · 4. Create the OpenShift route] [E: docs/install/server/openshift.md:L295-L308 · 7. Create an OpenShift-compatible template].
  - **Azure App Gateway guide code fences and stale chart pin**: `kubernetes-azure-app-gateway.md` labels 15 Azure CLI shell blocks as `sql` instead of `sh`, pins outdated Helm chart `--version 2.25.2` without an `autoversion` tag, and sets Bitnami `--set persistence.size=10Gi` (same in `rancher.md`) rather than `--set primary.persistence.size=10Gi` used in `kubernetes/index.md` [E: docs/install/server/kubernetes/kubernetes-azure-app-gateway.md:L22-L102 · Deploy Coder on Azure] [E: docs/install/server/kubernetes/kubernetes-azure-app-gateway.md:L120-L183 · Deploy Coder to AKS cluster] [E: docs/install/server/kubernetes/index.md:L48 · In-Cluster PostgreSQL] [E: docs/install/server/rancher.md:L65 · In-Cluster PostgreSQL].
  - **Rancher version numbers lack autoversion markers**: `rancher.md` hardcodes `2.38.0` and `2.37.5` without `<!-- autoversion(...) -->` comments, creating version drift risk compared to `kubernetes/index.md` [E: docs/install/server/rancher.md:L135-L141 · Install Coder through the Rancher UI] [E: docs/install/server/kubernetes/index.md:L120-L162 · 4. Install Coder with Helm].
- **Leaked/copy-pasted URLs, wrong cloud text, and typos**:
  - `compute-engine.md` embeds personal/internal GCP Console query params (`?inv=1&invt=Ab45rg&project=secret-beacon-468405-p5`) in both Google Cloud Marketplace links and reuses an AWS screenshot (`../../../images/platforms/aws/workspace.png`) for a GCP VM [E: docs/install/server/cloud/compute-engine.md:L17-L18 · Launch a Coder instance] [E: docs/install/server/cloud/compute-engine.md:L46 · Launch a Coder instance].
  - `cloud/index.md` under the `## Azure` tab instructs readers to install Coder on "an existing GKE cluster" (copy-paste error from GCP) [E: docs/install/server/cloud/index.md:L29-L35 · Azure].
  - `architecture.md` splits the Azure PostgreSQL bullet onto the GCP line (`- Flexible Server For GCP: Cloud SQL for PostgreSQL`) [E: docs/install/plan/architecture.md:L84-L85 · PostgreSQL (Recommended)].
  - Minor typos/formatting defects: `aws-marketplace.md` ("from the from AWS Marketplace", "lastest", "this platforms") [E: docs/install/server/cloud/aws-marketplace.md:L15-L37 · Launch Coder Community Edition], `sizing/index.md` ("Not that Coder's control plane filesystem is ephemeral") [E: docs/install/plan/sizing/index.md:L235 · Storage], `scale-testing.md` (empty bullet `-` at L89) [E: docs/install/validate/scale-testing.md:L89 · Available reference architectures].
- **Security/RBAC and manifest metadata issues**:
  - `docs/manifest/ai-coder/ai-governance/ai-gateway.yml` (and compiled `docs/manifest.json`) omits `state: [premium]` on `MCP tools injection` (`./ai-coder/ai-gateway/mcp.md`), unlike every other sibling under `AI Gateway` [E: docs/manifest/ai-coder/ai-governance/ai-gateway.yml:L20-L22 · MCP tools injection] [E: docs/manifest.json:L1390-L1393 · MCP tools injection].
  - Generated `docs/manifest/generated/cli.json` (and compiled `docs/manifest.json`) omits the leading `./` on all CLI route paths (`reference/cli/...`) while every other route uses `./...`, and carries a CLI source typo on `organizations members remove`: `"Remove a new member to the current organization."` [E: docs/manifest/generated/cli.json:L5 · agent-firewall] [E: docs/manifest/generated/cli.json:L316-L318 · organizations members remove] [E: docs/manifest.json:L1760-L2077 · Command Line].
  - `docs/install/server/openshift.md` lists overly broad `*` / `*.apps` / `*.rbac.authorization.k8s.io` wildcard verbs as "minimum required" OpenShift RBAC permissions [E: docs/install/server/openshift.md:L171-L200 · 5. Install Coder], and `docs/install/server/kubernetes/index.md` explicitly warns that Pod Security Standards `restricted` requires manually adding `coder.securityContext.capabilities.drop: ["ALL"]` because the chart leaves it unset [E: docs/install/server/kubernetes/index.md:L220-L221 · Kubernetes Security Reference].
  - `docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md` documents security tightenings: PKCE enabled by default for unknown external OAuth providers, automatic secure auth cookies on HTTPS `CODER_ACCESS_URL`, AI Gateway Proxy blocking CONNECT to private/reserved IPs, per-user rate limiting, RBAC narrowing of AI Gateway interceptions to owners/auditors only, confirmation dialogs for `mode=auto` workspace creation and terminal command URLs, and deprecation of `--login-type none` in favor of Premium service accounts [E: docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md:L99-L109 · Security and Networking] [E: docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md:L153-L173 · Changes to be Aware of].

---

## Part 7 of 12 (12 FULL files, 11386 lines)

## Summary & Key Findings

This shard covers 12 API reference documents (11,386 lines total) spanning the legacy agent manifest schema, API key scopes, and 10 REST API reference pages (`agents`, `aigateway`, `aiproviders`, `applications`, `audit`, `authentication`, `authorization`, `builds`, `chats`, and `debug`). Eleven of the 12 files are generated by `make gen` (`<!-- DO NOT EDIT | GENERATED CONTENT -->`); only `docs/reference/agent-api/schemas.md` is hand-authored.

### Architecture & Product Capabilities

1. **Clear Product Split Between Workspace Agent Daemon and AI Coder Agents (Chats):** `agents.md` explicitly notes that `/api/v2/workspaceagents/*` endpoints power the `coder_agent` Terraform resource daemon and are distinct from AI Coder Agents, directing programmatic AI agent consumers to the Chats API `[E: docs/reference/api/agents.md:L4-L9 · Agents]` `[E: docs/reference/api/chats.md:L4-L9 · Chats]`.
2. **Coder Agents (Chats) Is the Largest API Surface in the Shard (5,694 lines):** `chats.md` documents full lifecycle management for AI coding agent sessions, including structured search queries (`q` supporting `title:`, `archived:`, `has_unread:`, `status:`, `pr_status:`, `source:`, `diff_url:`, `pr:`, `repo:`, `pr_title:`, `search:` with English stemming) `[E: docs/reference/api/chats.md:L55-L62 · List chats]`, depth-1 subagent `children` `[E: docs/reference/api/chats.md:L240-L240 · List chats]`, pinned workspace context snapshots with `dirty` drift tracking across instruction files, skills, MCP configs/servers, and ACP harnesses `[E: docs/reference/api/chats.md:L242-L257 · List chats]`, multi-repo git/PR `diff_statuses` `[E: docs/reference/api/chats.md:L259-L281 · List chats]`, message queuing/editing/promotion (`busy_behavior`, `editing_since`, `/queue/{queuedMessage}/promote`) `[E: docs/reference/api/chats.md:L3199-L3199 · Send chat message]` `[E: docs/reference/api/chats.md:L3796-L3923 · Delete/Edit/Promote chat queued message]`, client-side tool-result submission (`/tool-results`) `[E: docs/reference/api/chats.md:L4754-L4796 · Submit chat tool results]`, organization-scoped model configs across 6 provider option blocks (`anthropic`, `google`, `openai`, `openaicompat`, `openrouter`, `vercel`) `[E: docs/reference/api/chats.md:L4929-L5533 · List/Create AI models in an organization]`, BYOK user provider keys (`/users/{user}/ai-provider-keys`) `[E: docs/reference/api/chats.md:L5535-L5694 · List/Update/Delete user AI provider keys]`, and an experimental binary desktop WebSocket stream (`/api/experimental/chats/{chat}/stream/desktop`) `[E: docs/reference/api/chats.md:L11-L38 · Connect to chat workspace desktop via WebSockets]`.
3. **AI Gateway Naming Transition (`aibridge` to `ai-gateway`) and Provider Registry:** `aigateway.md` exposes `/api/v2/ai-gateway/{clients,models,providers,sessions,sessions/{session_id}}` while retaining `/api/v2/aibridge/*` backward-compatibility aliases on 4 of the 5 endpoints (omitting an alias for `/providers`) and still using `codersdk.AIBridge*` schema names `[E: docs/reference/api/aigateway.md:L8-L405 · List AI Gateway clients / providers / sessions / Get AI Gateway session threads]`. Session threads capture `agent_firewall_session_id`, `network_call_logs`, `network_calls` (blocked/total), `thinking`, `tool_calls` (including `injected` flag), `priced_model`, and `cost_micros` `[E: docs/reference/api/aigateway.md:L264-L395 · Get AI Gateway session threads]`. `aiproviders.md` manages 9 `AIProviderType` values (`anthropic`, `azure`, `bedrock`, `copilot`, `google`, `openai`, `openai-compat`, `openrouter`, `vercel`) with masked multi-key storage and runtime routing `status.warnings` `[E: docs/reference/api/aiproviders.md:L25-L89 · List AI providers]`.
4. **Chat Cost Attribution Depends on Independent AI Gateway Retention:** `GET /api/v2/chats/{chat}/cost` aggregates spend across the entire root plus subagent tree from AI Gateway records, explicitly warning that AI Gateway's 60-day default retention is independent of chat retention so older purged chats report zero cost `[E: docs/reference/api/chats.md:L2557-L2605 · Get chat cost]`.
5. **Security, RBAC Scopes, and Secret Handling:**
   - `api-key-scopes.md` documents strict scope narrowing (scopes never widen user RBAC), 2 built-in scopes (`coder:all`, `coder:application_connect`), 7 composite task scopes (`apikeys.manage_self`, `templates.author`, `templates.build`, `workspaces.{access,create,delete,operate}`), 11 low-level resource namespaces (including `chat_model_config`, `inbox_notification`, `organization_skill`, `user_secret`, `user_skill`), and 2 deprecated aliases (`all`, `application_connect`) `[E: docs/reference/api-key-scopes.md:L10-L216 · Built-in scopes / Composite scopes / Low-level scopes / Deprecated scope names]`.
   - `GET /api/v2/workspacebuilds/{workspacebuild}/secrets` guarantees secret values are never returned, tracks `cleared_at` when superseded by later builds, and redacts `env_replaces`/`file_replaces` if the caller lacks read access to the workspace owner's user secrets `[E: docs/reference/api/builds.md:L1044-L1120 · Get workspace build secrets]`.
   - `POST /api/v2/chats/{chat}/workspace-files` streams uploads directly into the workspace with explicitly "no server-imposed size cap", contrasting sharply with `POST /api/v2/chats/files` (10 MiB cap, HTTP 413) and `POST /api/v2/chats` (256 KiB cap, HTTP 413) `[E: docs/reference/api/chats.md:L766-L770 · Create chat]` `[E: docs/reference/api/chats.md:L1535-L1539 · Upload chat file]` `[E: docs/reference/api/chats.md:L4812-L4819 · Upload a file to a chat's workspace]`.
   - `POST /api/v2/chats` exposes `unsafe_dynamic_tools` and experimental `inline_mcp_servers` (headers accepted on write, hidden on read, and `url` blanked for non-owners) `[E: docs/reference/api/chats.md:L313-L323 · List chats]` `[E: docs/reference/api/chats.md:L406-L447 · Create chat]`.
6. **Observability, Audit, and Deployment Health:** `audit.md` documents `GET /api/v2/audit` with per-field `diff` objects carrying a `secret` boolean flag and `count_cap` `[E: docs/reference/api/audit.md:L34-L100 · Get audit logs]`. `debug.md` covers WireGuard coordinator (`/debug/coordinator`), Tailnet (`/debug/tailnet`), multi-subsystem deployment healthchecks (`access_url`, `database`, `derp`/STUN/netcheck, `provisioner_daemons`, `websocket`, `workspace_proxy`), and dismissible healthcheck settings (`GET`/`PUT /debug/health/settings`) `[E: docs/reference/api/debug.md:L8-L531 · Debug Info Deployment Health / Get health settings / Debug Info Tailnet]`.

### Drift Risks, Schema Bugs, & Documentation Discrepancies

1. **Stale Hand-Authored `agent-api/schemas.md`:** Unlike all generated API docs, `docs/reference/agent-api/schemas.md` has no generator header, leaves every `Description` column empty, and documents an older 16-field `agentsdk.Manifest` (referencing `git_auth_configs` and omitting newer manifest fields such as workspace secrets injection noted in `builds.md`) `[E: docs/reference/agent-api/schemas.md:L1-L126 · agentsdk.Manifest]` `[E: docs/reference/api/builds.md:L1109-L1109 · Get workspace build secrets]`.
2. **Wrong Response Schema on Provisioner State Read (`builds.md`):** `GET /api/v2/workspacebuilds/{workspacebuild}/state` documents its `200 OK` response schema as `codersdk.WorkspaceBuild` (with a full build JSON body) instead of raw Terraform state data, conflicting with its paired `PUT /api/v2/workspacebuilds/{workspacebuild}/state` which accepts `{"state": [0]}` (`codersdk.UpdateWorkspaceBuildStateRequest`) `[E: docs/reference/api/builds.md:L1122-L1421 · Get provisioner state for workspace build / Update workspace build state]`.
3. **Removed Endpoints Still Published With 200 OK Docs:** Three endpoints prefixed with `Removed:` remain in generated API docs with full `200 OK` response schemas: `GET /api/v2/workspaceagents/me/gitauth` `[E: docs/reference/api/agents.md:L297-L340 · Removed: Get workspace agent git auth]`, `GET /api/v2/workspaceagents/{workspaceagent}/startup-logs` `[E: docs/reference/api/agents.md:L1250-L1314 · Removed: Get logs by workspace agent]`, and `GET /api/v2/workspacebuilds/{workspacebuild}/resources` `[E: docs/reference/api/builds.md:L712-L1042 · Removed: Get workspace resources for workspace build]`.
4. **Incorrect Auth & HTTP Status Annotations on Generated Endpoints:**
   - Cloud instance-identity authentication endpoints (`POST /api/v2/workspaceagents/{aws,azure,google}-instance-identity`) falsely include `-H 'Coder-Session-Token: API_KEY'` and "you must be authenticated" even though they exchange cloud identity documents for a `session_token` `[E: docs/reference/api/agents.md:L51-L193 · Authenticate agent on AWS/Azure/Google Cloud instance]`.
   - `GET /api/v2/chats/watch`, `GET /api/v2/chats/{chat}/stream`, and `GET /api/v2/chats/{chat}/stream/git` are WebSocket endpoints that document HTTP `200 OK` rather than `101 Switching Protocols` (inconsistent with `GET /api/experimental/chats/{chat}/stream/desktop` and `agents.md` WebSocket routes) `[E: docs/reference/api/chats.md:L1568-L1784 · Watch chat events for a user via WebSockets]` `[E: docs/reference/api/chats.md:L4258-L4715 · Stream chat events via WebSockets]`.
5. **Internal Types and Stripped Internal Fields Exposed in Public API Docs:**
   - `GET /api/v2/chats/by-workspace` exposes an unexported Go type name `coderd.chatsByWorkspaceResponse` in its Responses schema table `[E: docs/reference/api/chats.md:L774-L810 · List chats by workspace]`.
   - `codersdk.ChatMessagePart` includes fields whose own descriptions state "Internal only: stripped before API responses" (`context_file_content`, `context_file_directory`, `context_file_os`, `context_file_skill_meta_file`, `provider_metadata`, `skill_dir`) in public JSON response examples `[E: docs/reference/api/chats.md:L3024-L3062 · List chat messages]` `[E: docs/reference/api/chats.md:L4575-L4601 · Stream chat events via WebSockets]`.
6. **Swagger Generator Artifacts & Minor Doc Issues:**
   - `Enumerated Values` tables collide identically named nested properties across types: `chats.md` merges `ChatErrorKind` + `ChatContextResourceKind` under `kind` and `ChatStatus` + `ChatContextResourceStatus` under `status` `[E: docs/reference/api/chats.md:L357-L366 · List chats]`; `builds.md` merges 4 status enums (`ProvisionerJobStatus`, `WorkspaceStatus`, `WorkspaceAgentStatus`, `WorkspaceAgentScriptStatus`) under a single `status` row `[E: docs/reference/api/builds.md:L1942-L1960 · Get workspace builds by workspace ID]`.
   - `GET /api/v2/auth/scopes` example still displays deprecated scope `"all"` instead of canonical `"coder:all"`, and `POST /api/v2/users/{user}/convert-login` displays `"to_type": ""` `[E: docs/reference/api/authorization.md:L24-L30 · List API key scopes]` `[E: docs/reference/api/authorization.md:L279-L304 · Convert user from password to oauth authentication]`.
   - `authentication.md` is minimal (19 lines), uses non-TLS `http://coder-server:8080`, and has a minor grammar error ("with the Coder's REST API") `[E: docs/reference/api/authentication.md:L14-L19 · Authentication]`.
   - `GET /api/v2/audit` curl sample passes `?limit=0` `[E: docs/reference/api/audit.md:L14-L14 · Get audit logs]`; `GET /api/v2/debug/coordinator` and `GET /api/v2/debug/tailnet` omit response schemas and content types `[E: docs/reference/api/debug.md:L8-L26 · Debug Info Wireguard Coordinator]` `[E: docs/reference/api/debug.md:L513-L531 · Debug Info Tailnet]`; `PUT /api/v2/chats/config/advisor` and `PATCH /api/v2/chats/{chat}` emit empty `> 400 Response` example blocks `[E: docs/reference/api/chats.md:L874-L878 · Update chat advisor config]` `[E: docs/reference/api/chats.md:L2158-L2161 · Update chat]`.

---

## Part 8 of 12 (14 FULL files, 9935 lines)

## Summary & Key Findings

This shard covers 14 generated REST API reference pages under `docs/reference/api/` (9,935 total lines), all marked `# Code generated by make gen. DO NOT EDIT.` and `<!-- DO NOT EDIT | GENERATED CONTENT -->`. They document Coder's REST API landing page, Enterprise APIs (AI Governance/Gateway, Agent Firewall, Entitlements/Licensing, Groups, IdP Sync, OAuth2 Provider, Provisioner Keys, Replicas, Template ACLs, Workspace Proxies, Workspace Sharing, Quiet Hours, SCIM 2.0), Files, General deployment/config/stats, Git/External Auth, InitScript, Insights, MCP, Organization Members & Custom Roles, Notifications, Organizations & Provisioner Jobs, Port Sharing, Prebuilds, and Provisioner Daemons.

### Architectural Claims & Product Capabilities

1. **Global request body limit policy**: `docs/reference/api/index.md` declares a fixed, non-configurable default 4 MiB (`4194304` bytes) request body limit across endpoints, returning `413 Payload Too Large` with a detail string naming the limit; endpoints with custom limits declare `413` explicitly (for example, `POST /api/v2/files` allows 100 MiB including expanded `.zip` archives, and `POST /api/v2/csp/reports` enforces 64 KiB) `[E: docs/reference/api/index.md:L32-L51 · Request size limits]` `[E: docs/reference/api/files.md:L49-L53 · Upload file]` `[E: docs/reference/api/general.md:L115-L118 · Report CSP violations]`.
2. **Enterprise AI Governance, Gateway & Firewall surface**: `enterprise.md` documents AI Gateway key lifecycle and WebSocket/upgrade serve endpoint (`GET /api/v2/ai-gateway/serve` returning `101 Switching Protocols` using header `X-AI-Governance-Gateway-Key`), Agent Firewall session inspection and sequenced log pagination (`seq_after`/`seq_before`), group and user AI budgets/overrides (`spend_limit_micros`), batch group/member AI spend lookups (capped at 100 IDs per request with silent omission of unauthorized/non-member IDs), and organization CSV spend export bounded to 31 days within configured AI Gateway retention `[E: docs/reference/api/enterprise.md:L92-L330 · Agent Firewall & AI Gateway]` `[E: docs/reference/api/enterprise.md:L977-L1250 · Group AI budgets & spend]` `[E: docs/reference/api/enterprise.md:L1999-L2035 · Export organization AI spend as CSV]` `[E: docs/reference/api/enterprise.md:L4215-L4377 · User AI budget & spend]`.
3. **OAuth2 Authorization Server & Dynamic Client Registration**: `enterprise.md` documents RFC 8414 authorization server metadata (`/.well-known/oauth-authorization-server`), RFC 9728 protected resource metadata (`/.well-known/oauth-protected-resource`), PKCE `S256`-only authorization (`/oauth2/authorize`) with RFC 8707 `resource` indicators, RFC 7591 dynamic client registration (`/oauth2/register`), RFC 7592 client configuration CRUD (`/oauth2/clients/{client_id}`), RFC 7009 token revocation (`/oauth2/revoke`), and admin OAuth2 app/secret management (`/api/v2/oauth2-provider/*`), all returning `codersdk.OAuth2Error` on OAuth2 protocol errors `[E: docs/reference/api/enterprise.md:L8-L91 · OAuth2 metadata]` `[E: docs/reference/api/enterprise.md:L1498-L1997 · OAuth2 provider apps]` `[E: docs/reference/api/enterprise.md:L4929-L5446 · OAuth2 protocol endpoints]`.
4. **RBAC surface & multi-org scoping**: `members.md` exposes custom organization role CRUD and enumerates 19 `codersdk.RBACAction` values and 56 `codersdk.RBACResource` types spanning AI (`ai_gateway_key`, `ai_model_price`, `ai_provider`, `ai_seat`, `aibridge_interception`), chat (`chat`, `chat_model_config`, `chat_project`, `chat_project_memory`), skills (`organization_skill`, `user_skill`), `mcp_server_config`, `boundary_log`, `boundary_usage`, `prebuilt_workspace`, and `workspace_build_orchestration`; `organizations.md` documents `default_org_member_roles` unioned at request time `[E: docs/reference/api/members.md:L199-L205 · Get member roles by organization]` `[E: docs/reference/api/organizations.md:L53-L64 · Get organizations]`.
5. **Deployment configuration & operational APIs**: `general.md` exposes full `codersdk.DeploymentConfig` (`GET /api/v2/deployment/config`) including AI Bridge/Chat/Proxy, DERP, OIDC, GitHub OAuth2, notifications, retention, TLS, prebuilds, and SCIM settings, plus `buildinfo`, `deployment/ssh`, `deployment/stats`, `deployment/user-secrets/capabilities`, `experiments`, `updatecheck`, and `tokenconfig`; `notifications.md` covers custom/system templates, inbox list/watch/read-status, pause settings, and per-user preferences; `portsharing.md` and `prebuilds.md` cover workspace port-share CRUD and prebuilds reconciliation pause toggles `[E: docs/reference/api/general.md:L122-L1000 · Get deployment config & general endpoints]` `[E: docs/reference/api/notifications.md:L8-L634 · Notifications]` `[E: docs/reference/api/portsharing.md:L8-L142 · PortSharing]` `[E: docs/reference/api/prebuilds.md:L8-L84 · Prebuilds]`.

### Drift Risks, Swagger Generation Defects & Broken/Deprecated References

1. **Empty generated MCP API page**: `docs/reference/api/mcp.md` contains only frontmatter and the generated-content comment (6 lines, zero endpoints), indicating either missing Swagger annotations on MCP routes or an orphaned generated tag file `[E: docs/reference/api/mcp.md:L1-L6 · MCP]`.
2. **Phantom path parameter on global IdP Sync endpoints**: In `enterprise.md`, `GET /api/v2/settings/idpsync/available-fields` and `GET /api/v2/settings/idpsync/field-values` have no `{organization}` path segment in the route, yet their Parameters tables both list `organization` (`In: path`, `string(uuid)`, `Required: true`), a copy-paste Swagger annotation error from the organization-scoped `/api/v2/organizations/{organization}/settings/idpsync/*` routes `[E: docs/reference/api/enterprise.md:L3586-L3663 · Get the available idp sync claim fields & field values]`.
3. **Copy-pasted job filters & merged status enums on Provisioner Daemons**: In `provisioning.md`, `GET /api/v2/organizations/{organization}/provisionerdaemons` documents `ids` as `Filter results by job IDs` and lists job statuses (`canceled`, `canceling`, `failed`, `pending`, `running`, `succeeded`, `unknown`) as the `status` query enum instead of daemon statuses (`busy`, `idle`, `offline`); its Response Schema `Enumerated Values` table also merges `ProvisionerDaemonStatus` and `ProvisionerJobStatus` under one `status` row `[E: docs/reference/api/provisioning.md:L21-L36 · Get provisioner daemons]` `[E: docs/reference/api/provisioning.md:L113-L118 · Enumerated Values]`.
4. **Severely drifted SCIM 2.0 reference (legacy schema & missing 200)**: In `enterprise.md`, SCIM endpoints still bind the internal `legacyscim.SCIMUser` type, `GET /scim/v2/Users/{id}` documents only `404 Not Found` (no `200 OK`), `PUT`/`PATCH /scim/v2/Users/{id}` advertise `Accept: application/scim+json` while documenting `codersdk.User` responses (and `PATCH` documents `legacyscim.SCIMUser` rather than RFC 7644 `PatchOp`), and `GET /scim/v2/ServiceProviderConfig` and `GET /scim/v2/Users` lack response schemas `[E: docs/reference/api/enterprise.md:L5448-L5786 · SCIM 2.0]`.
5. **Missing request bodies & incorrect required/array annotations across generated docs**:
   - Missing documented request body on mutating endpoints: `POST /api/v2/external-auth/{externalauth}/device` `[E: docs/reference/api/git.md:L186-L210 · Post external auth device by ID]`, `PUT /api/v2/notifications/inbox/{id}/read-status` `[E: docs/reference/api/notifications.md:L259-L301 · Update read status of a notification]`, `PUT /api/v2/notifications/templates/{notification_template}/method` `[E: docs/reference/api/enterprise.md:L1471-L1496 · Update notification template dispatch method]`, and `POST /api/v2/organizations/{organization}/provisionerkeys` `[E: docs/reference/api/enterprise.md:L2642-L2677 · Create provisioner key]`.
   - `GET /api/v2/groups` marks all three filter query params (`organization`, `has_member`, `group_ids`) as `Required: true` `[E: docs/reference/api/enterprise.md:L679-L686 · Get groups]`.
   - Probable single-object-as-array Swagger annotation mismatches: `GET /api/v2/organizations/{organization}/paginated-members` (`array of codersdk.PaginatedMembersResponse`), `PUT`/`POST`/`DELETE` custom org roles (`array of codersdk.Role`), `GET /api/v2/notifications/dispatch-methods` (`array of codersdk.NotificationMethodsResponse`), `POST /api/v2/oauth2-provider/apps/{app}/secrets` (`array of codersdk.OAuth2ProviderAppSecretFull`), `GET /api/v2/templates/{template}/acl/available` (`array of codersdk.ACLAvailable`), `GET`/`PUT /api/v2/users/{user}/quiet-hours` (`array of codersdk.UserQuietHoursScheduleResponse`), and `GET /api/v2/workspaceproxies` (`array of codersdk.RegionsResponse-codersdk_WorkspaceProxy`, also showing Go generic type-name mangling) `[E: docs/reference/api/members.md:L208-L567 · Custom org roles]` `[E: docs/reference/api/members.md:L770-L843 · Paginated organization members]` `[E: docs/reference/api/notifications.md:L67-L111 · Get notification dispatch methods]` `[E: docs/reference/api/enterprise.md:L1844-L1893 · Create OAuth2 application secret]` `[E: docs/reference/api/enterprise.md:L4047-L4128 · Get template available acl users/groups]` `[E: docs/reference/api/enterprise.md:L4379-L4503 · User quiet hours schedule]` `[E: docs/reference/api/enterprise.md:L4543-L4601 · Get workspace proxies]`.
   - Conversely, plural `GET /api/v2/external-auth` ("Get user external auths") documents a single `codersdk.ExternalAuthLink` object rather than an array `[E: docs/reference/api/git.md:L8-L43 · Get user external auths]`.
6. **Internal type leaks & raw Go struct serialization in docs**: `POST /api/v2/csp/reports` references unexported internal type `coderd.cspViolation` `[E: docs/reference/api/general.md:L105-L108 · Report CSP violations]`; `GET /api/v2/deployment/config` renders raw `net/url.URL` struct fields (`forceQuery`, `omitHost`, `rawFragment`, `user`) for 9 URL config fields and shows secret-bearing config keys (`hook_secret`, `external_token_encryption_keys`, `password`, `client_secret`, `pg_connection_url`, `daemon_psk`, `scim_api_key`, `honeycomb_api_key`) without documenting server-side redaction `[E: docs/reference/api/general.md:L142-L661 · Get deployment config]`.
7. **Auth & parameter inconsistencies**:
   - `GET /api/v2/provisionerkeys/{provisionerkey}` omits any auth header in its curl sample while claiming authentication is required `[E: docs/reference/api/enterprise.md:L3489-L3530 · Fetch provisioner key details]`.
   - RFC 7592 endpoints `GET`/`PUT`/`DELETE /oauth2/clients/{client_id}` omit any `Authorization: Bearer` header or auth notice in their samples/parameters `[E: docs/reference/api/enterprise.md:L5027-L5206 · OAuth2 client configuration]`.
   - `POST /oauth2/tokens` enumerates 5 `grant_type` values (`authorization_code`, `client_credentials`, `implicit`, `password`, `refresh_token`), whereas `GET /.well-known/oauth-authorization-server` advertises only `authorization_code` `[E: docs/reference/api/enterprise.md:L30-L32 · OAuth2 authorization server metadata]` `[E: docs/reference/api/enterprise.md:L5393-L5398 · OAuth2 token exchange]`.
   - `DELETE /api/v2/workspaces/{workspace}/port-share` requires a JSON request body on an HTTP `DELETE` request `[E: docs/reference/api/portsharing.md:L107-L142 · Delete workspace agent port share]`.
   - Path parameter typing drifts between `string(uuid)` and `string` even when descriptions say "ID or name" (for example, `workspaceproxy` typed `string(uuid)` with description `Proxy ID or name`; `organization` on `idpsync` config/mapping endpoints typed `string(uuid)` with description `Organization ID or name`; `group` on `DELETE`/`PATCH /api/v2/groups/{group}` says `Group name` while `GET` says `Group id`) `[E: docs/reference/api/enterprise.md:L834-L932 · Group endpoints]` `[E: docs/reference/api/enterprise.md:L3062-L3372 · IdP sync endpoints]` `[E: docs/reference/api/enterprise.md:L4725-L4846 · Workspace proxy endpoints]`.
   - Organization provisioner job endpoints (`provisionerjobs`) are grouped in `organizations.md`, while `provisionerdaemons` is in `provisioning.md` and `provisionerdaemons/serve` + `provisionerkeys` are in `enterprise.md` `[E: docs/reference/api/organizations.md:L281-L493 · Get provisioner jobs]` `[E: docs/reference/api/provisioning.md:L8-L119 · Get provisioner daemons]` `[E: docs/reference/api/enterprise.md:L2556-L2829 · Provisioner daemon serve & keys]`.
8. **Documented deprecations**:
   - `GET /api/v2/workspace-quota/{user}` is deprecated in favor of `GET /api/v2/organizations/{organization}/members/{user}/workspace-quota` `[E: docs/reference/api/enterprise.md:L4505-L4541 · Get workspace quota by user deprecated]`.
   - `tz_offset` query param on `GET /api/v2/insights/user-status-counts` is deprecated in favor of IANA `timezone`, while `GET /api/v2/insights/daus` still requires `tz_offset` with no `timezone` alternative `[E: docs/reference/api/insights.md:L23-L25 · Get deployment DAUs]` `[E: docs/reference/api/insights.md:L285-L288 · Get insights about user status counts]`.
   - `callback_url` on `codersdk.OAuth2ProviderApp` is deprecated in favor of `redirect_uris` `[E: docs/reference/api/enterprise.md:L1557 · Get OAuth2 applications]`.
   - `theme_preference` on group member user objects is deprecated in favor of `codersdk.UserPreferenceSettings` `[E: docs/reference/api/enterprise.md:L750 · Get groups]`.
9. **Style / formatting artifacts**: `docs/reference/api/enterprise.md` has trailing periods in several generated HTML heading IDs (`get-oauth2-applications.-responseschema`, `get-oauth2-application-secrets.-responseschema`, `create-oauth2-application-secret.-responseschema`), a slash in `get-template-available-acl-users/groups-responseschema`, and unauthenticated `POST /oauth2/revoke` curl example uses base64 placeholder `Y2xpZW50X2lkOmNsaWVudF9zZWNyZXQ=` (`client_id:client_secret`, non-secret) `[E: docs/reference/api/enterprise.md:L1550 · Response Schema]` `[E: docs/reference/api/enterprise.md:L4129 · Response Schema]` `[E: docs/reference/api/enterprise.md:L5310 · Revoke OAuth2 tokens]`.

---

## Part 9 of 12 (1 FULL files, 23953 lines)

## Summary & Key Findings

This shard consists of a single generated API reference file, `docs/reference/api/schemas.md` (23,953 lines, 689 OpenAPI schema definitions across 16 Go package namespaces), generated by `make gen` [E: docs/reference/api/schemas.md:L1-L6 · frontmatter]. The namespace breakdown is: `codersdk` (622), `healthsdk` (14), `agentsdk` (12), `serpent` (9), `workspacesdk` (6), `wsproxysdk` (6), `tailcfg` (4), `workspaceapps` (4), `health` (3), `coderd` (2), `derp` (2), `key` (1), `legacyscim` (1), `netcheck` (1), `regexp` (1), and `url` (1).

### Architectural Claims & Product Capabilities

1. **Broad AI Bridge, AI Governance, and Agentic Chat Surface**: The schema catalog documents a full AI Gateway / AI Bridge and Chat subsystem spanning provider configuration (`anthropic`, `azure`, `bedrock`, `copilot`, `google`, `openai`, `openai-compat`, `openrouter`, `vercel`), per-model pricing (`AIModelPrice`), group and per-user micro-unit spend budgets (`GroupAIBudget`, `GroupAISpend`, `UserAIBudgetOverride`, `OrganizationAISpendReport`), session/thread interception with Agent Firewall correlation (`AIBridgeSession`, `AIBridgeThread`, `AgentFirewallLog`, `AgentFirewallSession`), and streaming multi-turn agentic chat with subagents (nesting depth capped at 1), projects, memories, personal/org/project/workspace skills, plan mode, lifecycle hooks, and client-executed dynamic tools [E: docs/reference/api/schemas.md:L319-L1415 · codersdk.AIBridgeAgenticAction..codersdk.AIProviderType] [E: docs/reference/api/schemas.md:L2366-L6251 · codersdk.Chat..codersdk.ChatWorkspaceTTLResponse] [E: docs/reference/api/schemas.md:L10654-L10757 · codersdk.GroupAIBudget..codersdk.GroupMembersAISpend] [E: docs/reference/api/schemas.md:L12672-L12768 · codersdk.OrganizationAISpendReport..codersdk.OrganizationAISpendUser].
2. **Fine-Grained RBAC, API Key Scopes, and OAuth 2.1 Authorization Server**: `codersdk.RBACResource` defines 55 resource types plus `*`, paired with 19 actions in `codersdk.RBACAction` and granular `resource:action` plus legacy `coder:*` scopes in `codersdk.APIKeyScope` [E: docs/reference/api/schemas.md:L1482-L1495 · codersdk.APIKeyScope] [E: docs/reference/api/schemas.md:L14628-L14655 · codersdk.RBACAction..codersdk.RBACResource]. `BuildInfoResponse.oauth2_provider` describes an OAuth 2.1 authorization server with Dynamic Client Registration, Protected Resource Metadata, and `Bearer`/`DPoP` token types [E: docs/reference/api/schemas.md:L2245-L2278 · codersdk.BuildInfoResponse] [E: docs/reference/api/schemas.md:L11913-L12459 · codersdk.OAuth2AuthorizationServerMetadata..codersdk.OAuth2TokenType].
3. **Workspace Provisioning, Prebuilds, Dynamic Parameters, Template Builder, and Secrets**: Schemas document Terraform and Echo provisioners, workspace prebuilds with failure hard limits and reinitialization events (`prebuild_claimed`), dynamic parameter evaluation with diagnostics, the Template Builder wizard API, workspace build chaining (`on_success` stop-then-start), devcontainer discovery, and user/workspace secrets injected via environment variables or files with replacement tracking [E: docs/reference/api/schemas.md:L198-L229 · agentsdk.ReinitializationEvent..agentsdk.ReinitializationReason] [E: docs/reference/api/schemas.md:L7792-L7903 · codersdk.CreateWorkspaceBuildOnSuccessRequest..codersdk.CreateWorkspaceBuildRequest] [E: docs/reference/api/schemas.md:L9626-L9731 · codersdk.DynamicParametersRequest..codersdk.DynamicParametersResponse] [E: docs/reference/api/schemas.md:L15714-L16180 · codersdk.TemplateBuilderBase..codersdk.TemplateBuilderVariableType] [E: docs/reference/api/schemas.md:L18846-L18887 · codersdk.UserSecret..codersdk.UserSecretsCapabilities] [E: docs/reference/api/schemas.md:L21204-L21263 · codersdk.WorkspaceSecret..codersdk.WorkspaceSecretInput].
4. **Networking, Workspace Proxies, Health Checks, and Runtime Experiment Rules**: Control-plane and proxy schemas cover DERP relay topologies, STUN/netcheck diagnostics, workspace proxy registration/deregistration and DERP mesh keys, crypto key rotation (`chat_files_token`, `nats_ca`, `oidc_convert`, `tailnet_resume`, `workspace_apps_api_key`, `workspace_apps_token`), and CEL-based runtime experiment rules with optimistic concurrency (`expected_revision`) [E: docs/reference/api/schemas.md:L7967-L8002 · codersdk.CryptoKey..codersdk.CryptoKeyFeature] [E: docs/reference/api/schemas.md:L10088-L10163 · codersdk.Experiment..codersdk.ExperimentRuleMode] [E: docs/reference/api/schemas.md:L14566-L14589 · codersdk.PutExperimentRuleRequest] [E: docs/reference/api/schemas.md:L21652-L22896 · health.Code..healthsdk.WorkspaceProxyReport] [E: docs/reference/api/schemas.md:L23758-L23953 · wsproxysdk.CryptoKeysResponse..wsproxysdk.ReportAppStatsRequest].

### Security, Configuration, and Internal-Type Exposure Risks

1. **Sensitive Deployment Config and Control-Plane Secret Fields in Public Schema**: `codersdk.DeploymentValues` (embedded in `DeploymentConfig`) documents secret-bearing fields as plain strings without redaction annotations, including `ai.chat.hook_secret`, `external_token_encryption_keys`, `notifications.email.auth.password`, `oauth2.github.client_secret`, `oidc.client_secret`, `pg_connection_url`, `provisioner.daemon_psk`, `scim_api_key`, and `trace.honeycomb_api_key` [E: docs/reference/api/schemas.md:L8387-L8825 · codersdk.DeploymentConfig] [E: docs/reference/api/schemas.md:L9025-L9566 · codersdk.DeploymentValues]. Similarly, `wsproxysdk.CryptoKeysResponse` (`secret`), `wsproxysdk.RegisterWorkspaceProxyResponse` (`derp_mesh_key`), and `wsproxysdk.IssueSignedAppTokenResponse` (`signed_token_str`) expose internal control-plane credential structures in the same reference page [E: docs/reference/api/schemas.md:L23758-L23928 · wsproxysdk.CryptoKeysResponse..wsproxysdk.RegisterWorkspaceProxyResponse].
2. **Documented Security Footguns in Config Schemas**: `codersdk.OIDCConfig.email_fallback` explicitly warns `INSECURE: weakens the linked_id check` for IdP brokers without stable `sub` claims; `codersdk.DangerousConfig` exposes `allow_all_cors`, `allow_path_app_sharing`, and `allow_path_app_site_owner_access`; `codersdk.NotificationsEmailTLSConfig.insecure_skip_verify` and `codersdk.TLSConfig.allow_insecure_ciphers` expose TLS downgrade toggles; `codersdk.ChatConfig.hook_allow_insecure` allows insecure hook endpoints [E: docs/reference/api/schemas.md:L2919-L2952 · codersdk.ChatConfig] [E: docs/reference/api/schemas.md:L8237-L8254 · codersdk.DangerousConfig] [E: docs/reference/api/schemas.md:L11818-L11818 · codersdk.NotificationsEmailTLSConfig] [E: docs/reference/api/schemas.md:L12599-L12599 · codersdk.OIDCConfig] [E: docs/reference/api/schemas.md:L15399-L15399 · codersdk.TLSConfig].
3. **Internal-Only Fields and Unexported/Internal Go Types Leaked into Public API Docs**:
   - `codersdk.ChatMessagePart` exposes six fields explicitly documented as internal-only and stripped before API responses (`context_file_content`, `context_file_directory`, `context_file_os`, `context_file_skill_meta_file`, `provider_metadata`, `skill_dir`) [E: docs/reference/api/schemas.md:L3583-L3609 · codersdk.ChatMessagePart].
   - Unexported Go handler types `coderd.chatsByWorkspaceResponse` and `coderd.cspViolation` appear in public schemas [E: docs/reference/api/schemas.md:L230-L258 · coderd.chatsByWorkspaceResponse..coderd.cspViolation].
   - Go generic type mangling leaks into schema identifiers: `codersdk.RegionsResponse-codersdk_Region`, `codersdk.RegionsResponse-codersdk_WorkspaceProxy`, `serpent.Struct-array_codersdk_ExternalAuthConfig`, and `serpent.Struct-array_codersdk_LinkConfig` [E: docs/reference/api/schemas.md:L14740-L14805 · codersdk.RegionsResponse-codersdk_Region..codersdk.RegionsResponse-codersdk_WorkspaceProxy] [E: docs/reference/api/schemas.md:L23177-L23240 · serpent.Struct-array_codersdk_ExternalAuthConfig..serpent.Struct-array_codersdk_LinkConfig].
   - `serpent.URL` serializes Go `net/url.URL` internal struct fields (`forceQuery`, `omitHost`, `opaque`, `rawFragment`, `user`) rather than a string URL across 9 config properties, while `key.NodePublic`, `regexp.Regexp`, `serpent.Regexp`, `url.Userinfo`, and `codersdk.AIProviderSettings` render as empty `{}` objects with `Properties: None` [E: docs/reference/api/schemas.md:L1350-L1359 · codersdk.AIProviderSettings] [E: docs/reference/api/schemas.md:L22897-L22906 · key.NodePublic] [E: docs/reference/api/schemas.md:L23018-L23027 · regexp.Regexp] [E: docs/reference/api/schemas.md:L23167-L23176 · serpent.Regexp] [E: docs/reference/api/schemas.md:L23241-L23276 · serpent.URL] [E: docs/reference/api/schemas.md:L23473-L23482 · url.Userinfo].
   - Internal repository paths and developer implementation comments leak into descriptions: `./coderd/rbac/object.go` in `AuthorizationObject.resource_type`, `enterprise/coderd/license/license.go` in `Feature.usage_period`, `legacy_variable_name was removed (= 14)` in `PreviewParameter.order`, `Keep the leading comma in the enums struct tag` in `TemplateVersionParameter.form_type`, and a TODO in `WorkspaceBuildTimings.agent_script_timings` [E: docs/reference/api/schemas.md:L2160-L2160 · codersdk.AuthorizationObject] [E: docs/reference/api/schemas.md:L10427-L10427 · codersdk.Feature] [E: docs/reference/api/schemas.md:L13948-L13948 · codersdk.PreviewParameter] [E: docs/reference/api/schemas.md:L16714-L16714 · codersdk.TemplateVersionParameter] [E: docs/reference/api/schemas.md:L20770-L20770 · codersdk.WorkspaceBuildTimings].

### Drift Risks, Schema Bugs, and Broken/Deprecated References

1. **18 Broken Markdown Table Rows from Unescaped Newlines in Go Doc Comments**: Multi-line Go comments break out of GFM table pipes in 12 schemas (`CreateTemplateRequest.template_version_id`, `ExternalAuthConfig.regex`, `TemplateAutostopRequirement.days_of_week`, `UpdateChatRequest.read`, `UpdateUserQuietHoursScheduleRequest.schedule`, `derp.ServerInfoMessage`, `serpent.URL`, `tailcfg.DERPHomeParams`, `tailcfg.DERPMap`, `tailcfg.DERPNode`, `tailcfg.DERPRegion`, `wsproxysdk.RegisterWorkspaceProxyRequest`) [E: docs/reference/api/schemas.md:L7543-L7544 · codersdk.CreateTemplateRequest] [E: docs/reference/api/schemas.md:L10319-L10320 · codersdk.ExternalAuthConfig] [E: docs/reference/api/schemas.md:L15689-L15690 · codersdk.TemplateAutostopRequirement] [E: docs/reference/api/schemas.md:L17418-L17419 · codersdk.UpdateChatRequest] [E: docs/reference/api/schemas.md:L17994-L17996 · codersdk.UpdateUserQuietHoursScheduleRequest] [E: docs/reference/api/schemas.md:L21647-L21650 · derp.ServerInfoMessage] [E: docs/reference/api/schemas.md:L23269-L23272 · serpent.URL] [E: docs/reference/api/schemas.md:L23306-L23470 · tailcfg.DERPHomeParams..tailcfg.DERPRegion] [E: docs/reference/api/schemas.md:L23832-L23833 · wsproxysdk.RegisterWorkspaceProxyRequest].
2. **Broken OpenAPI Types (`array of integer` for Raw JSON/Bytes and `array of undefined`)**:
   - Ten `json.RawMessage` / `[]byte` fields are wrongly documented as `array of integer` (with JSON example `[0]`): `ChatMessagePart.{args,data,provider_metadata,result}`, `CreateTestAuditLogRequest.additional_fields`, `CreateWorkspaceBuildRequest.state`, `DynamicTool.input_schema`, `TemplateBuilderModuleVariable.default`, `ToolResult.output`, and `UpdateWorkspaceBuildStateRequest.state` [E: docs/reference/api/schemas.md:L3578-L3605 · codersdk.ChatMessagePart] [E: docs/reference/api/schemas.md:L7643-L7643 · codersdk.CreateTestAuditLogRequest] [E: docs/reference/api/schemas.md:L7891-L7891 · codersdk.CreateWorkspaceBuildRequest] [E: docs/reference/api/schemas.md:L9749-L9749 · codersdk.DynamicTool] [E: docs/reference/api/schemas.md:L16073-L16073 · codersdk.TemplateBuilderModuleVariable] [E: docs/reference/api/schemas.md:L16888-L16888 · codersdk.ToolResult] [E: docs/reference/api/schemas.md:L18086-L18086 · codersdk.UpdateWorkspaceBuildStateRequest].
   - `legacyscim.SCIMUser.groups` renders with broken type `array of undefined` [E: docs/reference/api/schemas.md:L22948-L22948 · legacyscim.SCIMUser].
   - `workspacesdk.WatchErrorCode` exposes bare integer enum values `0..6` with no labels or descriptions [E: docs/reference/api/schemas.md:L23744-L23757 · workspacesdk.WatchErrorCode].
3. **Inline Enum Drift and Spec Contradictions**:
   - `codersdk.UserStatus` includes `dormant` (`active`, `dormant`, `suspended`), but inline `status` enums on `User`, `ReducedUser`, `TemplateUser`, and `OrganizationMemberWithUserData` omit `dormant` [E: docs/reference/api/schemas.md:L13127-L13127 · codersdk.OrganizationMemberWithUserData] [E: docs/reference/api/schemas.md:L14712-L14712 · codersdk.ReducedUser] [E: docs/reference/api/schemas.md:L16555-L16555 · codersdk.TemplateUser] [E: docs/reference/api/schemas.md:L18368-L18368 · codersdk.User] [E: docs/reference/api/schemas.md:L18888-L18901 · codersdk.UserStatus].
   - `codersdk.WorkspaceBuild` inline `reason` enum lists only 3 values (`autostart`, `autostop`, `initiator`), whereas `codersdk.BuildReason` lists 9 values [E: docs/reference/api/schemas.md:L2279-L2292 · codersdk.BuildReason] [E: docs/reference/api/schemas.md:L20692-L20692 · codersdk.WorkspaceBuild].
   - `codersdk.APIKey` inline `scope` enum lists only `all`, `application_connect` vs the full RBAC scope set in `codersdk.APIKeyScope`, and its `login_type` enum omits `""` and `none` present in `codersdk.LoginType` [E: docs/reference/api/schemas.md:L1477-L1495 · codersdk.APIKey..codersdk.APIKeyScope] [E: docs/reference/api/schemas.md:L11259-L11272 · codersdk.LoginType].
   - `codersdk.OAuth2ProviderGrantType` lists `implicit` and `password` grants and `OAuth2PKCECodeChallengeMethod` lists `plain`, which conflicts with the OAuth 2.1 claim in `BuildInfoResponse.oauth2_provider` if enforced at runtime [E: docs/reference/api/schemas.md:L2271-L2271 · codersdk.BuildInfoResponse] [E: docs/reference/api/schemas.md:L12241-L12254 · codersdk.OAuth2PKCECodeChallengeMethod] [E: docs/reference/api/schemas.md:L12366-L12379 · codersdk.OAuth2ProviderGrantType].
   - `codersdk.UpdateTemplateMeta.use_classic_parameter_flow` references experiment `"dynamic-parameters"`, which is no longer listed in `codersdk.Experiment` [E: docs/reference/api/schemas.md:L10088-L10101 · codersdk.Experiment] [E: docs/reference/api/schemas.md:L17814-L17814 · codersdk.UpdateTemplateMeta].
   - `codersdk.UpdateUserQuietHoursScheduleRequest.schedule` contradicts itself in the same description ("Schedule must not be empty" followed by "If the schedule is empty, the user will be updated to use the default schedule") [E: docs/reference/api/schemas.md:L17994-L17996 · codersdk.UpdateUserQuietHoursScheduleRequest].
   - `codersdk.Workspace.dormant_at` has a truncated field reference `time_til_` (missing `dormant_autodelete_ms`) [E: docs/reference/api/schemas.md:L19314-L19314 · codersdk.Workspace].
4. **Extensive Deprecated Surface (47 mentions across ~35 fields)**: Notable deprecated fields still present in generated schemas include `agentsdk.ExternalAuthResponse.username` (`L82`), `agentsdk.PatchAppStatus.{icon,needs_user_attention}` (`L152`, `L154`), `codersdk.AIBridgeConfig.inject_coder_mcp_tools` (`L445`), `codersdk.APIKey.scope` / `CreateTokenRequest.scope` (`L1469`, `L7684`), `AppearanceConfig.service_banner` / `UpdateAppearanceConfig.service_banner` (`L1769`, `L17016`), `AuditLog.organization_id` (`L1973`), `ConnectionLog.type` (`L6357`), `DeploymentValues.{address,allow_workspace_renames}` (`L9490`, `L9494`), `ExternalAuthConfig.{mcp_tool_allow_regex,mcp_tool_deny_regex,mcp_url}` (`L10314-L10316`), `GroupMemberAISpend.group_budget` (`L10722`), `GroupSyncSettings.legacy_group_name_mapping` (`L10831`), `OAuth2ProviderApp.callback_url` / `PostOAuth2ProviderAppRequest.callback_url` / `PutOAuth2ProviderAppRequest.callback_url` (`L12308`, `L13705`, `L14622`), `User`/`ReducedUser`/`TemplateUser.theme_preference` (`L14704`, `L16546`, `L18360`), `SSHConfigResponse.hostname_prefix` (`L15028`), `SessionCountDeploymentStats.{jetbrains,reconnecting_pty,ssh,vscode}` (`L15128-L15131`), `UpdateWorkspaceSharingSettingsRequest.sharing_disabled` / `WorkspaceSharingSettings.sharing_disabled` (`L18130`, `L21279`), `WorkspaceAgent.startup_script_behavior` (`L19579`), `WorkspaceAppStatus.{icon,needs_user_attention}` (`L20403`, `L20406`), and `healthy` across 8 `healthsdk.*` report schemas (`L21724`, `L21967`, `L22044`, `L22156`, `L22195`, `L22620`, `L22822`, `L22886`) [E: docs/reference/api/schemas.md:L82-L22886 · deprecated fields].
5. **Naming & Style Inconsistencies**: Mixed casing appears across SDK payloads (`agentID` in `IssueReconnectingPTYSignedTokenRequest`, `desiredPrebuildInstances` in `Preset`, `iconUrl`/`signInText` in `OIDCAuthMethod`, `deploymentName`/`sshconfigOptions` in `SSHConfig`, `providerOptions`/`logprobs` in `ChatModelVercelProviderOptions`, `canSTUN` in `healthsdk.STUNReport`), and singular `group` vs plural `users` in `TemplateACL` and `WorkspaceACL` contrasts with `groups` + `users` in newer ACL schemas [E: docs/reference/api/schemas.md:L4929-L4940 · codersdk.ChatModelVercelProviderOptions] [E: docs/reference/api/schemas.md:L11082-L11097 · codersdk.IssueReconnectingPTYSignedTokenRequest] [E: docs/reference/api/schemas.md:L12480-L12497 · codersdk.OIDCAuthMethod] [E: docs/reference/api/schemas.md:L13826-L13856 · codersdk.Preset] [E: docs/reference/api/schemas.md:L14993-L15010 · codersdk.SSHConfig] [E: docs/reference/api/schemas.md:L15555-L15626 · codersdk.TemplateACL] [E: docs/reference/api/schemas.md:L19348-L19401 · codersdk.WorkspaceACL] [E: docs/reference/api/schemas.md:L22761-L22778 · healthsdk.STUNReport]. Minor typos in source docstrings propagate directly into published docs (`it's type` at `L10319`, `lower the change` at `L11739-L11740`, `it's use` at `L12608`, `DEPRMap` at `L23381`, `in use active` at `L23578`, `it's peers` at `L23832`).

---

## Part 10 of 12 (90 FULL files, 12721 lines)

## Summary & Key Findings

All 90 files in this shard (12,721 total lines) are machine-generated reference documentation produced by `make gen` (`# Code generated by make gen. DO NOT EDIT.`), consisting of 6 REST API v2 specification pages (8,803 lines) and 84 CLI command reference pages covering `coder` global options through `coder provisioner jobs` (3,918 lines) `[E: docs/reference/api/secrets.md:1-6 · frontmatter]`, `[E: docs/reference/cli/index.md:1-8 · frontmatter]`.

### Product Capabilities & Architecture Captured

- **User & Workspace Secrets**: `secrets.md` documents CRUD and batch `.env` import (`POST /api/v2/users/{user}/secrets/batch`, capped at 8 MiB with HTTP 413) for user-scoped secrets with `enabled` toggles, `env_name`, and `file_path` injection into agent manifests, while omitting plaintext `value` from all responses `[E: docs/reference/api/secrets.md:8-188 · List user secrets / Import user secrets from a file]`. Workspace creation also supports inline `secrets` including `ephemeral` entries `[E: docs/reference/api/workspaces.md:40-48 · Create user workspace by organization]`.
- **Composable Template Builder**: `templatebuilder.md` exposes a wizard API to list base templates (`GET /api/v2/templatebuilder/bases`), filter OS-compatible modules (`GET /api/v2/templatebuilder/modules?base=...`), compose templates (`POST /compose`, `POST /compose/template` with 504 timeout handling), and emit session telemetry (`POST /sessions`) `[E: docs/reference/api/templatebuilder.md:8-352 · TemplateBuilder]`.
- **Templates, Scheduling, Dynamic Parameters & Prebuilds**: `templates.md` documents org-scoped and deployment-wide template CRUD, Premium scheduling controls (`allow_user_autostart`, `allow_user_autostop`, `autostop_requirement` aligned to epoch week January 2, 2023, `failure_ttl_ms`, `time_til_dormant_ms`, `time_til_dormant_autodelete_ms`), Terraform module cache disablement (`disable_module_cache`, `module_cache_disabled_by_deployment`), dynamic parameter WebSocket and HTTP evaluation (`/dynamic-parameters`, `/dynamic-parameters/evaluate`), dry-run jobs, and presets with `desiredPrebuildInstances` `[E: docs/reference/api/templates.md:116-157 · Get templates by organization]`, `[E: docs/reference/api/templates.md:2750-2894 · Open dynamic parameters WebSocket / Evaluate dynamic parameters]`, `[E: docs/reference/api/templates.md:3058-3123 · Get template version presets]`.
- **Standalone AI Gateway & Agent Firewall**: `ai-gateway/start.md` documents standalone AI Gateway replicas authenticating to `coderd` via `--key`/`--key-file` (no user token required), TLS termination, concurrency and rate limits, `--ai-gateway-disable-content-recording`, SIEM structured logging (`coderd|gateway|both`), upstream actor identity headers (`X-AI-Bridge-Actor-*`), BYOK control (`--ai-gateway-allow-byok`), and 503/529 circuit breaking `[E: docs/reference/cli/ai-gateway/start.md:17-311 · coder ai-gateway start]`. `agent-firewall.md` documents `nsjail`/`landjail` process network isolation, transparent allowlist HTTP/HTTPS proxying, dummy DNS (noting `--use-real-dns` enables DNS exfiltration), audit socket forwarding, and AI Gateway session correlation header injection `[E: docs/reference/cli/agent-firewall.md:17-172 · coder agent-firewall]`.
- **RBAC, Service Accounts, OAuth2 DCR & External Workspaces**: `users.md` enumerates 54 `codersdk.RBACResource` types (covering AI Gateway, AI Bridge interceptions, boundary logs/usage, chat, MCP server configs, org/user skills, and user/workspace secrets), `is_service_account`, `has_ai_seat`, AI chat UI preferences, and `default_org_member_roles` unioned at request time `[E: docs/reference/api/users.md:38-62 · Get users]`, `[E: docs/reference/api/users.md:820-827 · Enumerated Values]`, `[E: docs/reference/api/users.md:1153 · default_org_member_roles]`, `[E: docs/reference/api/users.md:1249-1343 · UserPreferenceSettings]`. CLI commands document RFC 7591 OAuth2 dynamic client registration (`coder oauth2-provider dcr enable|disable`), default member roles (`organization-workspace-access,agents-access`), prebuild pause/resume, and external workspaces `[E: docs/reference/cli/oauth2-provider/index.md:19-30 · Description]`, `[E: docs/reference/cli/organizations/edit.md:35-42 · --default-org-member-roles]`, `[E: docs/reference/cli/prebuilds/index.md:23-32 · Description]`, `[E: docs/reference/cli/external-workspaces/index.md:17-24 · Subcommands]`.
- **CLI Security & Transport Controls**: Global CLI flags cover mTLS for API and DERP (`--client-tls-ca-file`, `--client-tls-cert-file`, `--client-tls-key-file`), OS keyring session storage (macOS/Windows default; plaintext file on Linux or when `--global-config` is set), and JWT-auto-refreshing `--header-command` `[E: docs/reference/cli/index.md:149-249 · Options]`, `[E: docs/reference/cli/login/index.md:19-21 · Description]`.

### Drift Risks, API Spec Defects & Style Issues

- **OpenAPI Response Schema & Status Mismatches**:
  - `GET /api/v2/templates/{template}/versions/{templateversionname}` documents returning an `array of codersdk.TemplateVersion`, conflicting with the singular `codersdk.TemplateVersion` returned by the org-scoped equivalent `[E: docs/reference/api/templates.md:459-559 · Get template version by organization, template, and name]`, `[E: docs/reference/api/templates.md:1607-1707 · Get template version by template ID and name]`.
  - `GET /api/v2/workspaces/{workspace}/watch` (SSE) specifies schema `codersdk.Response` instead of `codersdk.ServerSentEvent`, while `GET /api/v2/workspaces/{workspace}/watch-ws` (WebSocket) lists HTTP `200 OK` (instead of `101 Switching Protocols`) with `codersdk.ServerSentEvent` `[E: docs/reference/api/workspaces.md:2647-2714 · Watch workspace by ID / Watch workspace by ID via WebSockets]`.
  - `POST /api/v2/templatebuilder/compose` leaves its 200 response schema blank `[E: docs/reference/api/templatebuilder.md:108-112 · Responses]`.
  - Unauthenticated bootstrap and OAuth2/OIDC callback endpoints (`GET/POST /api/v2/users/first`, `GET /api/v2/users/authmethods`, `GET /api/v2/users/oauth2/github/callback`, `GET /api/v2/users/oidc/callback`) all emit boilerplate `Coder-Session-Token: API_KEY` headers and `"To perform this operation, you must be authenticated."` notes `[E: docs/reference/api/users.md:155-443 · Get authentication methods / OpenID Connect Callback]`.
  - `GET /api/v2/organizations/{organization}/templates` and `GET /api/v2/templates` instruct callers to pass `deprecated:true` in the search query, but neither endpoint documents a `q` query parameter `[E: docs/reference/api/templates.md:19-30 · Get templates by organization]`, `[E: docs/reference/api/templates.md:804-810 · Get all templates]`.
- **Removed & Deprecated Surface Still Generated**: `GET /api/v2/templateversions/{templateversion}/parameters` and `/schema` remain in generated API docs as `## Removed:` with empty `200 OK` responses `[E: docs/reference/api/templates.md:3032-3056 · Removed: Get parameters by template version]`, `[E: docs/reference/api/templates.md:3556-3580 · Removed: Get schema by template version]`. Deprecated fields remain in schemas: `APIKey.scope`, `WorkspaceAgent.startup_script_behavior`, `WorkspaceAppStatus.icon`, and `WorkspaceAppStatus.needs_user_attention` `[E: docs/reference/api/users.md:814 · scope]`, `[E: docs/reference/api/templates.md:2639-2642 · statuses]`, `[E: docs/reference/api/templates.md:2714 · startup_script_behavior]`.
- **Broken Markdown Tables & JSON Naming Asymmetries**: Raw newlines inside the `autostop_requirement.days_of_week` description break Markdown table rendering twice in `templates.md` `[E: docs/reference/api/templates.md:123-124 · days_of_week]`, `[E: docs/reference/api/templates.md:902-903 · days_of_week]`. Schema payloads show mixed conventions: `WorkspaceACL` uses singular `group` next to plural `users` `[E: docs/reference/api/workspaces.md:1788-1829 · Get workspace ACLs]`, `Preset` uses camelCase `desiredPrebuildInstances` `[E: docs/reference/api/templates.md:3086 · desiredPrebuildInstances]`, and `AuthMethods.oidc` uses camelCase `iconUrl`/`signInText` `[E: docs/reference/api/users.md:180-181 · AuthMethods]`.
- **Legacy Naming Drift (Boundary / AI Bridge)**: `coder agent-firewall` still uses `boundary` in its description, `$BOUNDARY_*` env vars, unprefixed `$PROXY_PORT` and `$DISABLE_AUDIT_LOGS`, and `/api/v2/aibridge/*` in examples; `coder ai-gateway start` defaults actor headers to `X-AI-Bridge-Actor-*` and maps `--ai-gateway-dump-dir` to YAML key `ai_gateway.api_dump_dir` `[E: docs/reference/cli/agent-firewall.md:19-172 · Description / Options]`, `[E: docs/reference/cli/ai-gateway/start.md:247-290 · actor headers / --ai-gateway-dump-dir]`.
- **CLI Help Copy-Paste Bugs, Missing Frontmatter & Style Violations**:
  - Generated CLI pages contain Unicode em dashes originating from Go CLI help strings, violating repository prose rules `[E: docs/reference/cli/index.md:19 · Description]`, `[E: docs/reference/cli/logs.md:32 · --build-number]`.
  - `features/list.md` lacks a `description` frontmatter field, producing an empty Purpose cell in `features/index.md` `[E: docs/reference/cli/features/list.md:1-4 · frontmatter]`, `[E: docs/reference/cli/features/index.md:25 · Subcommands]`.
  - Copy-paste/typo errors in CLI help: `external-workspaces/create.md` example invokes `$ coder create` instead of `coder external-workspaces create` `[E: docs/reference/cli/external-workspaces/create.md:22 · Description]`; `organizations/members/remove.md` and `members/index.md` state `"Remove a new member to the current organization"` `[E: docs/reference/cli/organizations/members/remove.md:4-9 · description]`; `organizations/roles/update.md` example drops `organizations` (`$ coder roles update`) `[E: docs/reference/cli/organizations/roles/update.md:22 · Description]`; `organizations/roles/create.md` example omits `<role_name>` and `--dry-run` refers to `"updated role"` `[E: docs/reference/cli/organizations/roles/create.md:14-41 · Usage / --dry-run]`; `groups/edit.md` reads `"Remove users to the group"` `[E: docs/reference/cli/groups/edit.md:58 · --rm-users]`; `config-ssh.md` has `"so set SSH options"` and `'config ssh'` `[E: docs/reference/cli/config-ssh.md:20-49 · Description / --coder-binary-path]`.

---

## Part 11 of 12 (90 FULL files, 6910 lines)

- **Module:** `docs` (Part 11 of 12, `docs/reference/cli/provisioner/jobs/list.md` through `docs/reference/cli/workspace-proxy/ls.md`)
- **Commit:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Coverage:** 90 of 90 files read in full (`6910 / 6910` lines; every file has `lines_read == lines`)
- **Provenance:** All 90 files carry `# Code generated by make gen. DO NOT EDIT.` and `<!-- DO NOT EDIT | GENERATED CONTENT -->` headers, reflecting the Go CLI command definitions directly.

## Summary & Key Findings

### 1. Control Plane Architecture & Product Capabilities Documented in `coder server`
- **Core server & networking surface:** `coder server` documents HTTP/TLS listeners (including mTLS client auth policies and TLS cipher controls), embedded DERP relay with HA relay URL (`--derp-server-relay-url`), STUN P2P discovery (`--derp-server-stun-addresses`, default Google STUN servers, `'disable'` opt-out), direct-connection blocking (`--block-direct-connections`), WebSocket DERP fallback (`--derp-force-websockets`), and reverse proxy trust controls (`--proxy-trusted-headers`, `--proxy-trusted-origins`) [E: docs/reference/cli/server/index.md:L80-L287 · Options networking/tls/derp] [E: docs/reference/cli/server/index.md:L1015-L1034 · --proxy-trusted-headers].
- **Embedded AI Gateway & MITM Proxy:** `coder server` runs an in-memory AI Gateway enabled by default (`--ai-gateway-enabled`, default `true`, `60d` retention), supporting per-replica concurrency/rate limits, SIEM structured logging (`coderd|gateway|both`), content-recording opt-out (`--ai-gateway-disable-content-recording`), authenticated actor header injection (`X-AI-Bridge-Actor-ID`, `X-AI-Bridge-Actor-Metadata-Username`, optional email), BYOK toggle (`--ai-gateway-allow-byok`, default `true`), upstream overload circuit breaker (`503`/`529`), and group AI budgets (`highest` policy, `month` period) [E: docs/reference/cli/server/index.md:L1880-L2053 · --ai-gateway-enabled]. An optional AI Gateway MITM Proxy (`--ai-gateway-proxy-enabled`, default `false`, `:8888`) adds HTTPS interception with custom CA cert/key, listener TLS, upstream proxy chaining, and private-CIDR SSRF allowlisting [E: docs/reference/cli/server/index.md:L2054-L2165 · --ai-gateway-proxy-enabled].
- **Chatd & MCP guardrails:** Server flags bound chat turns (`--chat-max-steps-per-turn`, default `1200`), generation retries (`25`), queued messages (`20`), attachments (`50`), prompt size (`131072` bytes), concurrent virtual desktop recording uploads (`25`, up to `110 MB` in memory each), and stream silence timeout (`10m0s`) [E: docs/reference/cli/server/index.md:L1792-L1879 · --chat-debug-logging-enabled]. Kill switches exist for chat sharing (`--disable-chat-sharing`), caller-supplied dynamic/inline MCP tools (`--disable-chat-caller-supplied-tools`), workspace agent context snapshot sync (`--disable-workspace-agent-context-sync`), and MCP SSRF private CIDR exemptions (`--mcp-allowed-private-cidrs`) [E: docs/reference/cli/server/index.md:L29-L38 · --mcp-allowed-private-cidrs] [E: docs/reference/cli/server/index.md:L1241-L1270 · --disable-chat-sharing].
- **OAuth 2.1 Authorization Server, OIDC/GitHub/SCIM, & Template Builder:** An OAuth 2.1 authorization server for external/MCP clients is gated behind `--oauth2-provider-enable` (default `false`; returns `404` when disabled) [E: docs/reference/cli/server/index.md:L464-L474 · --oauth2-provider-enable]. OIDC supports PKI/JWT client certs, group/role sync and regex filtering, and an offline `fix-oidc-links` repair command [E: docs/reference/cli/server/index.md:L475-L755 · --oidc-allow-signups] [E: docs/reference/cli/server/fix-oidc-links.md:L1-L71 · coder server fix-oidc-links]. SCIM still defaults to legacy mode (`--scim-use-legacy`, default `true`) [E: docs/reference/cli/server/index.md:L1182-L1201 · --scim-use-legacy]. Guided Template Builder can be disabled (`--disable-template-builder`) or pointed at a custom registry (`--template-builder-registry-url`, default `registry.coder.com`) [E: docs/reference/cli/server/index.md:L2221-L2240 · --disable-template-builder].
- **User Secrets, Scoped Tokens, Prebuilds, & Data Retention:** `coder secret` manages per-user workspace secrets injected as env vars or files (with build-secret precedence tracked in the `replaced by` column, all-or-nothing file import, and server-level file delivery kill switch `--disable-user-secret-file-path`) [E: docs/reference/cli/secret/index.md:L1-L59 · coder secret] [E: docs/reference/cli/secret/list.md:L21-L63 · coder secret list] [E: docs/reference/cli/server/index.md:L1271-L1280 · --disable-user-secret-file-path]. `coder tokens` supports scoped personal access tokens (`--scope`, `--allow <type>:<uuid>`) and audit-preserving soft expiration versus `--delete` hard deletion [E: docs/reference/cli/tokens/create.md:L46-L60 · --scope] [E: docs/reference/cli/tokens/remove.md:L22-L36 · --delete]. Retention timers cover `audit_logs`, `connection_logs`, `api_keys` (`7d`), `workspace_agent_logs` (`7d`), and `boundary_logs` [E: docs/reference/cli/server/index.md:L2166-L2220 · --audit-logs-retention].

### 2. Security Configuration & Hygiene Observations
- **Secret-bearing server flags intentionally omit YAML bindings:** Flags carrying sensitive credentials (`--oauth2-github-client-secret`, `--oidc-client-secret`, `--trace-honeycomb-api-key`, `--provisioner-daemon-psk`, `--postgres-url`, `--scim-auth-header`, `--external-token-encryption-keys`, `--email-auth-password`, `--notifications-email-auth-password`) omit a `YAML` row so secrets are not serialized via `--write-config` [E: docs/reference/cli/server/index.md:L383-L391 · --oauth2-github-client-secret] [E: docs/reference/cli/server/index.md:L1202-L1210 · --external-token-encryption-keys].
- **Security posture flags & upgrade caveats:** `--host-prefix-cookie` (default `false`) enables `__Host-` cookie prefixing but disrupts workspaces built before release `2.31` [E: docs/reference/cli/server/index.md:L1109-L1119 · --host-prefix-cookie]. Path-based apps carry explicit XSS/API-access warnings (`--disable-path-apps`, `--dangerous-allow-path-app-sharing`, `--dangerous-allow-path-app-site-owner-access`) [E: docs/reference/cli/server/index.md:L922-L939 · --dangerous-allow-path-app-sharing] [E: docs/reference/cli/server/index.md:L1211-L1220 · --disable-path-apps]. `--ssh-config-options` enforces a deny-list of dangerous OpenSSH directives (`ProxyCommand`, `LocalCommand`, `RemoteCommand`, etc.) [E: docs/reference/cli/server/index.md:L1332-L1341 · --ssh-config-options].
- **Database encryption (`dbcrypt`) & offline DB utilities:** AES-256-GCM encryption of OIDC and Git auth tokens is managed via `--external-token-encryption-keys` and offline `coder server dbcrypt {decrypt|delete|rotate}` commands [E: docs/reference/cli/server/index.md:L1202-L1210 · --external-token-encryption-keys] [E: docs/reference/cli/server/dbcrypt/index.md:L1-L23 · coder server dbcrypt]. Direct-DB admin commands (`reset-password`, `create-admin-user`, `fix-oidc-links`, `dbcrypt`) support `password|awsiamrds` Postgres auth [E: docs/reference/cli/reset-password.md:L19-L36 · --postgres-connection-auth].
- **No raw secrets detected:** All 90 files contain only flag/command metadata and placeholder examples (such as sample token ID `WuoWs4ZsMX` in `tokens/index.md`) [E: docs/reference/cli/tokens/index.md:L37-L40 · Description].

### 3. Concrete Drift, Flag Leaks, Deprecations, & CLI Inconsistencies
- **Leaked `--raw-url` flag on `create-admin-user` and `postgres-builtin-serve`:** Both `coder server create-admin-user` and `coder server postgres-builtin-serve` expose `--raw-url` ("Output the raw connection URL instead of a psql command."), a flag belonging to `postgres-builtin-url` that leaked via shared built-in Postgres CLI flag wiring [E: docs/reference/cli/server/create-admin-user.md:L84-L90 · --raw-url] [E: docs/reference/cli/server/postgres-builtin-serve.md:L19-L25 · --raw-url] [E: docs/reference/cli/server/postgres-builtin-url.md:L19-L25 · --raw-url].
- **Inconsistent PostgreSQL flag and environment variable names:** `coder server` uses `--postgres-auth` / `$CODER_PG_AUTH` while subcommands (`create-admin-user`, `fix-oidc-links`, `dbcrypt`, `reset-password`) use `--postgres-connection-auth` / `$CODER_PG_CONNECTION_AUTH` [E: docs/reference/cli/server/index.md:L1055-L1065 · --postgres-auth] [E: docs/reference/cli/server/create-admin-user.md:L28-L37 · --postgres-connection-auth]. Worse, `coder server dbcrypt delete` binds `--postgres-url` to `$CODER_EXTERNAL_TOKEN_ENCRYPTION_POSTGRES_URL`, whereas sibling commands `dbcrypt decrypt` and `dbcrypt rotate` bind `--postgres-url` to `$CODER_PG_CONNECTION_URL` [E: docs/reference/cli/server/dbcrypt/delete.md:L19-L30 · --postgres-url] [E: docs/reference/cli/server/dbcrypt/decrypt.md:L19-L26 · --postgres-url] [E: docs/reference/cli/server/dbcrypt/rotate.md:L19-L26 · --postgres-url].
- **Deprecated commands, flags, and values still published:** `coder templates create` is `DEPRECATED` in favor of `coder templates push` [E: docs/reference/cli/templates/create.md:L4-L9 · title]; `--poll-interval`/`--poll-jitter` on `provisioner start` and `--provisioner-daemon-poll-interval`/`--provisioner-daemon-poll-jitter` on `server` are "Deprecated and ignored" [E: docs/reference/cli/provisioner/start.md:L38-L56 · --poll-interval] [E: docs/reference/cli/server/index.md:L807-L828 · --provisioner-daemon-poll-interval]; `--login-type none` on `users create` is deprecated in favor of Premium `--service-account` [E: docs/reference/cli/users/create.md:L51-L65 · --login-type].
- **Flag/doc bugs and formatting defects in generated CLI help:**
  - `server/index.md` documents `--default-quiet-hours-schedule` default as `CRON_TZ=UTC 0 0 ** *` (missing space between `*` fields) [E: docs/reference/cli/server/index.md:L1392-L1401 · --default-quiet-hours-schedule].
  - `server/index.md` `--derp-server-stun-addresses` references `--derp-server-region-id + 1`, which is not documented in `server/index.md` [E: docs/reference/cli/server/index.md:L227-L237 · --derp-server-stun-addresses].
  - `server/index.md` `--write-config` emits a raw `<br/>` tag, and `--oidc-user-role-mapping` mistakenly says "groups in Coder" / "will ignored" [E: docs/reference/cli/server/index.md:L1352-L1358 · --write-config] [E: docs/reference/cli/server/index.md:L684-L694 · --oidc-user-role-mapping].
  - `state/pull.md` and `state/push.md` type `-b, --build` as `int` while describing it as "target by name" [E: docs/reference/cli/state/pull.md:L19-L25 · -b, --build] [E: docs/reference/cli/state/push.md:L19-L25 · -b, --build].
  - `ssh.md` binds `--ssh-host-prefix` to `$CODER_SSH_SSH_HOST_PREFIX` (duplicated `SSH_`) [E: docs/reference/cli/ssh.md:L47-L54 · --ssh-host-prefix].
  - `stat/disk.md` and `stat/mem.md` describe IEC binary prefixes (`Ki|Mi|Gi|Ti`) as "SI Prefix" and state "in gigabytes" while defaulting to `Gi` [E: docs/reference/cli/stat/disk.md:L4-L35 · --prefix] [E: docs/reference/cli/stat/mem.md:L4-L34 · --prefix].
  - `templates/create.md` and `templates/edit.md` have missing whitespace around punctuation in `--failure-ttl` (`cleanup.This`, `cleanup"in`) [E: docs/reference/cli/templates/create.md:L77-L85 · --failure-ttl] [E: docs/reference/cli/templates/edit.md:L107-L115 · --failure-ttl].
- **UX/command-tree asymmetries:** `coder users delete` lacks `-y, --yes` unlike sibling destructive commands [E: docs/reference/cli/users/delete.md:L1-L19 · coder users delete]; `coder templates list` lacks `-O, --org` unlike sibling template commands [E: docs/reference/cli/templates/list.md:L1-L39 · coder templates list]; `coder templates versions promote` requires `--template`/`--template-version` flags instead of positional args [E: docs/reference/cli/templates/versions/promote.md:L13-L42 · Usage]; `coder workspace-proxy` uses `ls` as primary subcommand (`list` alias), reversing the convention of `provisioner`, `secret`, `templates`, `tokens`, and `users` [E: docs/reference/cli/workspace-proxy/ls.md:L1-L19 · coder workspace-proxy ls].

---

## Part 12 of 12 (58 FULL files, 9602 lines)

- **Module:** `docs` (Part 12 of 12)
- **Pinned HEAD:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Coverage:** 58 files, 9,602 lines read (58 FULL, 0 partial, `lines_read == lines` for every file)

## Summary & Key Findings

### Architectural Claims & Product Capabilities

1. **Workspace Proxy Server Surface & Security Controls:** The generated CLI reference for `coder workspace-proxy server` specifies TLS minimum version (`tls12` default), cipher controls, mTLS client auth (`none` default), HSTS, cookie flags (`--secure-auth-cookie`, `--samesite-auth-cookie`, `--host-prefix-cookie` with `__Host-` prefix noted as disruptive to pre-2.31 workspaces), `--disable-path-apps`, `--disable-owner-workspace-access`, embedded DERP relay (`--derp-server-enable`, `--derp-only`), and proxy token/primary URL configuration [E: docs/reference/cli/workspace-proxy/server.md:L19-L447 · Options].
2. **Runtime Experiment Rules & Feature Stages:** User-scoped early access experiments support runtime CEL targeting via hidden `coder exp experiment-rules` (modes `inherit`, `on`, `off`, `condition`), capped at 4,096 chars and CEL cost 10,000, audited under `experiment_rule`, and fail-closed on read/compile/eval errors; rules are explicitly documented as non-authorization feature gates [E: docs/reference/feature-stages.md:L60-L150 · Target experiments at runtime].
3. **Glossary & AI Product Naming Taxonomy:** The canonical glossary disambiguates "agent" terminology across Coder Agents (control-plane AI loop), Agent Relay (cloud-hosted AI session worker, Early Access), workspace agent (`coder agent`), and `coder_agent` (Terraform resource), plus AI Governance (Premium: AI Gateway `aibridged`, AI Gateway Proxy `aibridgeproxyd`, Agent Firewall `nsjail`/`landjail` formerly Agent Boundaries), Envbuilder maintenance mode, and Devin Desktop (rebranded from Windsurf on June 2, 2026) [E: docs/reference/glossary.md:L8-L62 · Glossary; E: docs/reference/glossary.md:L280-L289 · Envbuilder; E: docs/user-guides/workspace-access/devin-desktop.md:L5-L7 · Devin Desktop].
4. **Release Channels & Calendar:** Monthly releases cut on the first Tuesday (Mainline, Stable N-1, Security Support N-2, biannual ESR, ad-hoc RCs); calendar lists 2.29 (ESR), 2.34 (latest ESR `v2.34.14`), 2.36 (Security Support), 2.37 (Stable), and 2.38 (Mainline `v2.38.3`) [E: docs/reference/releases.md:L5-L97 · Release channels].
5. **Support Bundles & IDE Telemetry Diagnostics:** `coder support bundle` collects deployment, network, workspace, and agent diagnostics, with v2.35.0+ rotated agent logs (10 MiB active / 100 MiB 24h cap) and v2.36.0+ opt-in `--workspace-file` collection (unredacted, 10,000 files / 100 MiB total / 10 MiB tail per file); VS Code (`vscode-coder` >=1.16.0) and JetBrains Toolbox (>=3.9.0 with Coder plugin >=0.9.5) bundle local logs alongside `coder support bundle` [E: docs/support/support-bundle.md:L14-L255 · Bundle contents; E: docs/user-guides/workspace-access/vscode.md:L32-L90 · Local telemetry].
6. **User Secrets Lifecycle & Caps:** User secrets (`coder secret` / Account UI) inject env vars and/or files on workspace start or agent reconnect, enforce an enabled-must-have-target invariant, never delete written files on disable/delete, and cap users at 50 secrets, 200 KiB stored total, 24 KiB env-injected total, 24 KiB per secret, and 256-byte env names; stored in plaintext unless database encryption is enabled [E: docs/user-guides/user-secrets.md:L7-L118 · How user secrets work].
7. **Workspace Sharing, Dev Containers, Desktop & Web Terminal Security:** Workspace sharing (`use`/`admin` roles, org policies Everyone / Service Accounts Only / Disabled, deployment flag `CODER_DISABLE_WORKSPACE_SHARING`) requires workspace restart to enforce revocation and `subdomain = true` for non-owner app access [E: docs/user-guides/shared-workspaces.md:L48-L140 · Get started; E: docs/tutorials/persistent-shared-workspaces.md:L133-L190 · Rotate access]. Dev container custom apps reject dangerous URI schemes (`javascript`, `vbscript`, `data`, `blob`, `file`, `filesystem`) and strip `$SESSION_TOKEN` [E: docs/user-guides/devcontainers/customizing-dev-containers.md:L160-L166 · Custom apps]. Web Terminal prompts for confirmation on `?command=` URLs while trusting template `?app=` commands [E: docs/user-guides/workspace-access/web-terminal.md:L161-L175 · Custom Commands].

### Drift Risks, Broken Examples & Security/Config Issues

1. **Broken Kubernetes/SSL & Cloud Federation Tutorials:**
   - `postgres-ssl.md` uses `kubectl create secret tls` (which writes `tls.crt`/`tls.key`, not `postgres.crt`/`postgres.key`), puts unexpanded `$HOME` in Kubernetes `volumeMounts.mountPath`, mounts a directory onto a file path without `subPath`, wraps two query parameters inside one quote in `sslcert="$HOME/.postgresql/postgres.crt&sslkey=..."`, and tells clients to pass a CA private key (`postgres-root.key`) for server verification [E: docs/tutorials/postgres-ssl.md:L22-L71 · Client verification].
   - `azure-federation.md` creates `client.crt` in Step 1, tells users to upload `service-principal.crt` in Step 3, and sets `ARM_CLIENT_CERTIFICATE_PATH` to a directory (`/home/coder/az/`) instead of `/home/coder/az/client.pfx` [E: docs/tutorials/azure-federation.md:L25-L90 · Step 1].
   - `gcp-to-aws.md` has a missing closing angle bracket in the IAM trust condition, wraps a service account email across two lines (`12345-compute@de\nveloper.gserviceaccount.com`), mounts a Kubernetes Secret directory at `/home/coder/.aws/gcp-identity-token` (putting the file at `.../token`) while pointing `web_identity_token_file` to the directory path, and stores a short-lived GCP identity token statically [E: docs/tutorials/gcp-to-aws.md:L46-L170 · 2. Create AWS role].
2. **Broken Reverse-Proxy, Template & CI Examples:**
   - `reverse-proxy-apache.md` omits the dot in `CODER_WILDCARD_ACCESS_URL=*coder.example.com`, omits `a2enmod proxy_wstunnel`, and puts an invalid inline `# required for websockets` comment on `ProxyPass` [E: docs/tutorials/reverse-proxy-apache.md:L12-L120 · Requirements].
   - `reverse-proxy-caddy.md` has broken YAML indentation in `compose.yaml` (`coder`, `database`, `caddy` not nested under `services:`; `condition` not nested under `database:`), pins outdated `caddy:2.6.2`, and proxies standalone Caddy to Docker hostname `coder:7080` while prose documents `localhost:3000` and `email@example.com` [E: docs/tutorials/reverse-proxy-caddy.md:L19-L148 · With docker compose].
   - `template-from-scratch.md` leaves the user in `template-tour/build` before editing `main.tf`, claims `--no-create-home` creates a home directory, zips `Dockerfile main.tf` flat instead of `build/Dockerfile`, and mislinks remote `coder_agent` auth to external OAuth (`../admin/external-auth.md`) [E: docs/tutorials/template-from-scratch.md:L40-L385 · 1. Create template files].
   - `testing-templates.md` runs `terraform validate` before `terraform init`, links `coder/setup-action` to `github.com/coder/setup-coder`, and writes `coder template version promote` (singular `template`) [E: docs/tutorials/testing-templates.md:L16-L131 · Example GitHub Action Workflow].
   - `emacs-tramp.md` uses invalid `coder_agent.env` map syntax (`env = { name = "CODER_WORKSPACE_NAME", value = ... }`) [E: docs/user-guides/workspace-access/emacs-tramp.md:L52-L58 · ansi-term].
   - `faqs.md` states Azure's 15-character `computer_name` limit then truncates with `substr(..., 0, 16)` (16 chars), references missing JetBrains templates "below", writes `usr/bin` without leading slash, conflates `127.0.0.1:3000` with `CODER_ACCESS_URL`, and cites YAML `accessURL` instead of `networking.accessURL` [E: docs/tutorials/faqs.md:L195-L487 · FAQs].
3. **Security Guidance Conflicts:**
   - `external-database.md` instructs `CREATE ROLE coder LOGIN SUPERUSER PASSWORD 'secret42'`, conflicting with least-privilege DB hardening [E: docs/tutorials/external-database.md:L17-L18 · Basic configuration].
   - `remote-desktops.md` embeds a plaintext password (`?username=Administrator&password=coderRDP!`) inside a `coder_app` URL query string (also mislabeling the Desktop Client RDP module as opening in the browser) [E: docs/user-guides/workspace-access/remote-desktops.md:L22-L55 · Coder Desktop].
   - `faqs.md` clarifies `CODER_AGENT_BLOCK_FILE_TRANSFER` is a soft `ssh-exec`/`sftp` blocklist (`nc`, `rsync`, `scp`, `sftp`) that does not block Coder Agents chat file APIs, breaks SFTP file browsers, and breaks Coder Desktop Mutagen sync [E: docs/tutorials/faqs.md:L444-L478 · How can I restrict inbound/outbound file transfers].
4. **Cross-Doc Drift & Broken/Internal Links:**
   - **Flag & Metric Drift:** `scale-coder.md` calls the Postgres pool flags `--postgres-conn-max-open`/`--postgres-conn-max-idle` at L186-L188 and `--pg-conn-max-open`/`--pg-conn-max-idle` at L207-L208 [E: docs/tutorials/best-practices/scale-coder.md:L186-L208 · Connection pool tuning].
   - **Log Size Limit Drift:** `workspace-management.md` claims logs truncate at 5 MB, conflicting with `support-bundle.md` describing 10 MiB active logs and 100 MiB rotated retention for v2.35.0+ agents [E: docs/user-guides/workspace-management.md:L197-L208 · Logging; E: docs/support/support-bundle.md:L17-L45 · Bundle contents].
   - **SSH Hostname Format Drift:** `workspace-access/index.md`, `emacs-tramp.md`, `jetbrains/gateway.md`, `port-forwarding.md`, and `zed.md` still show legacy `coder.<workspace>` prefix format, while `working-with-dev-containers.md` and `customizing-dev-containers.md` use `<agent>.<workspace>.<owner>.coder` suffix format [E: docs/user-guides/workspace-access/index.md:L123-L126 · Configure SSH; E: docs/user-guides/devcontainers/working-with-dev-containers.md:L50-L55 · Use OpenSSH].
   - **JetBrains & IDE Drift:** `workspace-access/index.md` still directs users to JetBrains Gateway only (omitting Toolbox, PhpStorm, and RustRover) even though `jetbrains/gateway.md` warns against Gateway in favor of Toolbox [E: docs/user-guides/workspace-access/index.md:L167-L180 · JetBrains IDEs; E: docs/user-guides/workspace-access/jetbrains/gateway.md:L7-L10 · JetBrains Gateway]. `jetbrains/gateway.md` also concatenates two Windows truststore paths on one line and omits `-keystore` in PowerShell `keytool.exe` commands [E: docs/user-guides/workspace-access/jetbrains/gateway.md:L109-L119 · Windows].
   - **Private/Stale Links & Copy-Paste Artifacts:** Both `feature-stages.md` and `best-practices/organizations.md` link public readers to private `https://github.com/coder/internal/issues/new` [E: docs/reference/feature-stages.md:L195 · General Availability; E: docs/tutorials/best-practices/organizations.md:L96 · Custom Roles]. `workspace-management.md` links Go SDK docs without `/v2/` and duplicates repair/filtering text [E: docs/user-guides/workspace-management.md:L65-L186 · Workspace filtering]. `reference/index.md` uses a hardcoded `2019-08-24T14:15:22Z` deadline [E: docs/reference/index.md:L87-L91 · Workspace agents]. `workspace-lifecycle.md` links "Connecting to your workspace" to `./index.md` instead of `./workspace-access/index.md` [E: docs/user-guides/workspace-lifecycle.md:L53-L103 · Next steps]. `web-terminal.md` writes `export CTERM=xterm-256color` instead of `TERM` [E: docs/user-guides/workspace-access/web-terminal.md:L226 · Shell Configuration]. `vscode.md` still points to `https://extensions.coder.com/api` and uses proprietary `GitHub.copilot` as an Open VSX example [E: docs/user-guides/workspace-access/vscode.md:L255-L261 · Install from a marketplace]. `shared-workspaces.md` has an unresolved `<!-- Insert screenshot of UI here -->` placeholder [E: docs/user-guides/shared-workspaces.md:L7 · Shared workspaces]. `persistent-shared-workspaces.md` (L47) and `desktop/index.md` (L42) contain Unicode em dashes (U+2014) in violation of repo prose rules [E: docs/tutorials/persistent-shared-workspaces.md:L47 · 1. Create a service account; E: docs/user-guides/desktop/index.md:L42 · How It Works].

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `docs/.style/README.md` | 137 | 137 | SOURCE | FULL |  |
| `docs/.style/_vale-annotation-demo.md` | 17 | 17 | SOURCE | FULL |  |
| `docs/.style/content-guidelines.md` | 397 | 397 | SOURCE | FULL |  |
| `docs/.style/style-guide/README.md` | 211 | 211 | SOURCE | FULL |  |
| `docs/.style/style-guide/accessibility-and-inclusion.md` | 578 | 578 | SOURCE | FULL |  |
| `docs/.style/style-guide/audience-and-scope.md` | 400 | 400 | SOURCE | FULL |  |
| `docs/.style/style-guide/capitalization-and-punctuation.md` | 297 | 297 | SOURCE | FULL |  |
| `docs/.style/style-guide/editor-setup.md` | 12 | 12 | SOURCE | FULL |  |
| `docs/.style/style-guide/formatting.md` | 524 | 524 | SOURCE | FULL |  |
| `docs/.style/style-guide/numbers-units-and-dates.md` | 184 | 184 | SOURCE | FULL |  |
| `docs/.style/style-guide/procedural-writing.md` | 197 | 197 | SOURCE | FULL |  |
| `docs/.style/style-guide/voice-and-tone.md` | 419 | 419 | SOURCE | FULL |  |
| `docs/.style/style-guide/word-choice.md` | 737 | 737 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/AbbreviationFirstUse.yml` | 140 | 140 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/AcronymPeriods.yml` | 21 | 21 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/AmbiguousWords.yml` | 34 | 34 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/BrandNames.yml` | 28 | 28 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/CheckOut.yml` | 44 | 44 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/DemoError.yml` | 11 | 11 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/DemoSuggestion.yml` | 11 | 11 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/DemoWarning.yml` | 11 | 11 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/GerundHeading.yml` | 67 | 67 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/ImperativeNegation.yml` | 28 | 28 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/InclusiveLanguage.yml` | 43 | 43 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/LGBTQ.yml` | 79 | 79 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/LatinAbbreviations.yml` | 30 | 30 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/OneSentencePerLine.yml` | 35 | 35 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/Please.yml` | 12 | 12 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/README.md` | 40 | 40 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/SelectClick.yml` | 18 | 18 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/Semicolons.yml` | 26 | 26 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/StepLength.yml` | 437 | 437 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/USSpelling.yml` | 131 | 131 | SOURCE | FULL |  |
| `docs/.style/styles/Coder/UnitSpacing.yml` | 34 | 34 | SOURCE | FULL |  |
| `docs/.style/styles/config/vocabularies/Coder/accept.txt` | 1 | 1 | SOURCE | FULL |  |
| `docs/AGENTS.md` | 63 | 63 | SOURCE | FULL |  |
| `docs/README.md` | 159 | 159 | SOURCE | FULL |  |
| `docs/admin/external-auth.md` | 407 | 407 | SOURCE | FULL |  |
| `docs/admin/index.md` | 58 | 58 | SOURCE | FULL |  |
| `docs/admin/integrations/devcontainers/envbuilder/add-envbuilder.md` | 127 | 127 | SOURCE | FULL |  |
| `docs/admin/integrations/devcontainers/envbuilder/envbuilder-releases-known-issues.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/admin/integrations/devcontainers/envbuilder/envbuilder-security-caching.md` | 56 | 56 | SOURCE | FULL |  |
| `docs/admin/integrations/devcontainers/envbuilder/index.md` | 42 | 42 | SOURCE | FULL |  |
| `docs/admin/integrations/devcontainers/index.md` | 58 | 58 | SOURCE | FULL |  |
| `docs/admin/integrations/devcontainers/integration.md` | 283 | 283 | SOURCE | FULL |  |
| `docs/admin/integrations/dx-data-cloud.md` | 87 | 87 | SOURCE | FULL |  |
| `docs/admin/integrations/index.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/admin/integrations/island.md` | 141 | 141 | SOURCE | FULL |  |
| `docs/admin/integrations/istio.md` | 33 | 33 | SOURCE | FULL |  |
| `docs/admin/integrations/jfrog-artifactory.md` | 148 | 148 | SOURCE | FULL |  |
| `docs/admin/integrations/kubernetes-logs.md` | 48 | 48 | SOURCE | FULL |  |
| `docs/admin/integrations/multiple-kube-clusters.md` | 224 | 224 | SOURCE | FULL |  |
| `docs/admin/integrations/nix.md` | 131 | 131 | SOURCE | FULL |  |
| `docs/admin/integrations/oauth2-provider/callback-url-schemes.md` | 36 | 36 | SOURCE | FULL |  |
| `docs/admin/integrations/oauth2-provider/index.md` | 235 | 235 | SOURCE | FULL |  |
| `docs/admin/integrations/oauth2-provider/integration-patterns.md` | 154 | 154 | SOURCE | FULL |  |
| `docs/admin/integrations/oauth2-provider/scopes.md` | 57 | 57 | SOURCE | FULL |  |
| `docs/admin/integrations/oauth2-provider/security.md` | 58 | 58 | SOURCE | FULL |  |
| `docs/admin/integrations/oauth2-provider/token-management.md` | 104 | 104 | SOURCE | FULL |  |
| `docs/admin/integrations/oauth2-provider/troubleshooting.md` | 279 | 279 | SOURCE | FULL |  |
| `docs/admin/integrations/opentofu.md` | 24 | 24 | SOURCE | FULL |  |
| `docs/admin/integrations/platformx.md` | 65 | 65 | SOURCE | FULL |  |
| `docs/admin/integrations/prometheus.md` | 428 | 428 | SOURCE | FULL |  |
| `docs/admin/integrations/vault.md` | 42 | 42 | SOURCE | FULL |  |
| `docs/admin/monitoring/connection-logs.md` | 209 | 209 | SOURCE | FULL |  |
| `docs/admin/monitoring/health-check.md` | 339 | 339 | SOURCE | FULL |  |
| `docs/admin/monitoring/index.md` | 20 | 20 | SOURCE | FULL |  |
| `docs/admin/monitoring/logs.md` | 48 | 48 | SOURCE | FULL |  |
| `docs/admin/monitoring/metrics.md` | 20 | 20 | SOURCE | FULL |  |
| `docs/admin/monitoring/notifications/index.md` | 334 | 334 | SOURCE | FULL |  |
| `docs/admin/monitoring/notifications/slack.md` | 190 | 190 | SOURCE | FULL |  |
| `docs/admin/monitoring/notifications/teams.md` | 145 | 145 | SOURCE | FULL |  |
| `docs/admin/monitoring/trace-connections.md` | 286 | 286 | SOURCE | FULL |  |
| `docs/admin/networking/high-availability.md` | 75 | 75 | SOURCE | FULL |  |
| `docs/admin/networking/index.md` | 236 | 236 | SOURCE | FULL |  |
| `docs/admin/networking/port-forwarding.md` | 283 | 283 | SOURCE | FULL |  |
| `docs/admin/networking/stun.md` | 126 | 126 | SOURCE | FULL |  |
| `docs/admin/networking/troubleshooting.md` | 110 | 110 | SOURCE | FULL |  |
| `docs/admin/networking/wildcard-access-url.md` | 178 | 178 | SOURCE | FULL |  |
| `docs/admin/networking/workspace-proxies.md` | 222 | 222 | SOURCE | FULL |  |
| `docs/admin/security/audit-logs.md` | 1119 | 1119 | SOURCE | FULL |  |
| `docs/admin/security/database-encryption.md` | 184 | 184 | SOURCE | FULL |  |
| `docs/admin/security/index.md` | 14 | 14 | SOURCE | FULL |  |
| `docs/admin/security/secrets.md` | 123 | 123 | SOURCE | FULL |  |
| `docs/admin/setup/appearance.md` | 99 | 99 | SOURCE | FULL |  |
| `docs/admin/setup/chat-lifecycle-hooks.md` | 259 | 259 | SOURCE | FULL |  |
| `docs/admin/setup/configuration-reference.md` | 2383 | 2383 | SOURCE | FULL |  |
| `docs/admin/setup/data-retention.md` | 207 | 207 | SOURCE | DOCS |  |
| `docs/admin/setup/index.md` | 157 | 157 | SOURCE | DOCS |  |
| `docs/admin/setup/telemetry.md` | 43 | 43 | SOURCE | DOCS |  |
| `docs/admin/templates/creating-templates.md` | 203 | 203 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/agent-metadata.md` | 142 | 142 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/devcontainers.md` | 15 | 15 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/docker-in-workspaces.md` | 527 | 527 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/environment-variables.md` | 130 | 130 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/external-auth.md` | 104 | 104 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/icons.md` | 70 | 70 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/index.md` | 195 | 195 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/jetbrains-airgapped.md` | 158 | 158 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/jetbrains-preinstall.md` | 99 | 99 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/modules.md` | 199 | 199 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/compatibility-mode.md` | 46 | 46 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/conditional-parameters.md` | 118 | 118 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/form-types.md` | 267 | 267 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/identity-aware-parameters.md` | 146 | 146 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/index.md` | 303 | 303 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/troubleshooting.md` | 54 | 54 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/validation.md` | 111 | 111 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/parameters/workspace-presets.md` | 91 | 91 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/prebuilt-workspaces.md` | 517 | 517 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/process-logging.md` | 290 | 290 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/process-priority.md` | 134 | 134 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/provider-authentication.md` | 45 | 45 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/resource-metadata.md` | 111 | 111 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/resource-monitoring.md` | 43 | 43 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/resource-ordering.md` | 178 | 178 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/resource-persistence.md` | 90 | 90 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/script-ordering.md` | 362 | 362 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/variables.md` | 106 | 106 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/web-ides.md` | 354 | 354 | SOURCE | DOCS |  |
| `docs/admin/templates/extending-templates/workspace-tags.md` | 104 | 104 | SOURCE | DOCS |  |
| `docs/admin/templates/index.md` | 57 | 57 | SOURCE | DOCS |  |
| `docs/admin/templates/managing-templates/change-management.md` | 96 | 96 | SOURCE | DOCS |  |
| `docs/admin/templates/managing-templates/dependencies.md` | 94 | 94 | SOURCE | DOCS |  |
| `docs/admin/templates/managing-templates/envbuilder.md` | 22 | 22 | SOURCE | DOCS |  |
| `docs/admin/templates/managing-templates/external-workspaces.md` | 145 | 145 | SOURCE | DOCS |  |
| `docs/admin/templates/managing-templates/image-management.md` | 82 | 82 | SOURCE | DOCS |  |
| `docs/admin/templates/managing-templates/index.md` | 157 | 157 | SOURCE | DOCS |  |
| `docs/admin/templates/managing-templates/schedule.md` | 103 | 103 | SOURCE | DOCS |  |
| `docs/admin/templates/open-in-coder.md` | 134 | 134 | SOURCE | DOCS |  |
| `docs/admin/templates/startup-coordination/example.md` | 218 | 218 | SOURCE | DOCS |  |
| `docs/admin/templates/startup-coordination/index.md` | 39 | 39 | SOURCE | DOCS |  |
| `docs/admin/templates/startup-coordination/troubleshooting.md` | 111 | 111 | SOURCE | DOCS |  |
| `docs/admin/templates/startup-coordination/usage.md` | 239 | 239 | SOURCE | DOCS |  |
| `docs/admin/templates/template-permissions.md` | 22 | 22 | SOURCE | DOCS |  |
| `docs/admin/templates/troubleshooting.md` | 181 | 181 | SOURCE | DOCS |  |
| `docs/admin/users/github-auth.md` | 152 | 152 | SOURCE | DOCS |  |
| `docs/admin/users/groups-roles.md` | 125 | 125 | SOURCE | DOCS |  |
| `docs/admin/users/headless-auth.md` | 38 | 38 | SOURCE | DOCS |  |
| `docs/admin/users/idp-sync.md` | 534 | 534 | SOURCE | DOCS |  |
| `docs/admin/users/index.md` | 251 | 251 | SOURCE | DOCS |  |
| `docs/admin/users/oidc-auth/google.md` | 65 | 65 | SOURCE | DOCS |  |
| `docs/admin/users/oidc-auth/index.md` | 179 | 179 | SOURCE | DOCS |  |
| `docs/admin/users/oidc-auth/microsoft.md` | 74 | 74 | SOURCE | DOCS |  |
| `docs/admin/users/oidc-auth/refresh-tokens.md` | 201 | 201 | SOURCE | DOCS |  |
| `docs/admin/users/organizations.md` | 152 | 152 | SOURCE | DOCS |  |
| `docs/admin/users/password-auth.md` | 27 | 27 | SOURCE | DOCS |  |
| `docs/admin/users/quotas.md` | 103 | 103 | SOURCE | DOCS |  |
| `docs/admin/users/sessions-tokens.md` | 178 | 178 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/example-policy.md` | 231 | 231 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/index.md` | 206 | 206 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/landjail.md` | 17 | 17 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/nsjail/docker.md` | 84 | 84 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/nsjail/ecs.md` | 39 | 39 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/nsjail/index.md` | 27 | 27 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/nsjail/k8s.md` | 127 | 127 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/rules-engine.md` | 109 | 109 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-firewall/version.md` | 69 | 69 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-relay/claude-code.md` | 43 | 43 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-relay/cursor.md` | 38 | 38 | SOURCE | DOCS |  |
| `docs/ai-coder/agent-relay/index.md` | 66 | 66 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/acp-subagents.md` | 113 | 113 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/architecture.md` | 306 | 306 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/chat-search-syntax.md` | 106 | 106 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/chat-sharing.md` | 36 | 36 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/extending-agents.md` | 465 | 465 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/getting-started.md` | 316 | 316 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/index.md` | 292 | 292 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/licensing-usage.md` | 115 | 115 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/models.md` | 400 | 400 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/advisor.md` | 31 | 31 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/agent-isolation.md` | 411 | 411 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/chat-auto-archive.md` | 77 | 77 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/chat-debug-logging.md` | 108 | 108 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/chat-debug-retention.md` | 43 | 43 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/chat-retention.md` | 49 | 49 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/git-providers.md` | 100 | 100 | SOURCE | DOCS |  |
| `docs/ai-coder/agents/platform-controls/index.md` | 239 | 239 | SOURCE | FULL |  |
| `docs/ai-coder/agents/platform-controls/mcp-servers.md` | 379 | 379 | SOURCE | FULL |  |
| `docs/ai-coder/agents/platform-controls/organizations.md` | 165 | 165 | SOURCE | FULL |  |
| `docs/ai-coder/agents/platform-controls/spend-management.md` | 75 | 75 | SOURCE | FULL |  |
| `docs/ai-coder/agents/platform-controls/template-optimization.md` | 266 | 266 | SOURCE | FULL |  |
| `docs/ai-coder/agents/platform-controls/virtual-desktop.md` | 65 | 65 | SOURCE | FULL |  |
| `docs/ai-coder/agents/projects.md` | 116 | 116 | SOURCE | FULL |  |
| `docs/ai-coder/agents/tasks-to-chats-migration.md` | 657 | 657 | SOURCE | FULL |  |
| `docs/ai-coder/agents/tools.md` | 190 | 190 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/ai-gateway-proxy/index.md` | 41 | 41 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/ai-gateway-proxy/setup.md` | 474 | 474 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/audit.md` | 134 | 134 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/auth.md` | 191 | 191 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/claude-code.md` | 94 | 94 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/cline.md` | 71 | 71 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/codex.md` | 168 | 168 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/copilot.md` | 165 | 165 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/factory.md` | 78 | 78 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/index.md` | 144 | 144 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/jetbrains.md` | 58 | 58 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/junie.md` | 122 | 122 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/kilo-code.md` | 52 | 52 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/opencode.md` | 154 | 154 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/vscode.md` | 83 | 83 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/xum.md` | 103 | 103 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/clients/zed.md` | 78 | 78 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/cost-controls.md` | 383 | 383 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/index.md` | 55 | 55 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/mcp.md` | 93 | 93 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/monitoring.md` | 319 | 319 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/providers.md` | 372 | 372 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/rebranding-migration.md` | 158 | 158 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/reference.md` | 172 | 172 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/setup.md` | 241 | 241 | SOURCE | FULL |  |
| `docs/ai-coder/ai-gateway/standalone.md` | 326 | 326 | SOURCE | FULL |  |
| `docs/ai-coder/ai-governance.md` | 64 | 64 | SOURCE | FULL |  |
| `docs/ai-coder/best-practices.md` | 63 | 63 | SOURCE | FULL |  |
| `docs/ai-coder/ide-agents.md` | 35 | 35 | SOURCE | FULL |  |
| `docs/ai-coder/index.md` | 72 | 72 | SOURCE | FULL |  |
| `docs/ai-coder/mcp-server.md` | 234 | 234 | SOURCE | FULL |  |
| `docs/get-started/customize-your-template/add-a-language.md` | 813 | 813 | SOURCE | FULL |  |
| `docs/get-started/customize-your-template/authenticate-to-github.md` | 610 | 610 | SOURCE | FULL |  |
| `docs/get-started/customize-your-template/index.md` | 114 | 114 | SOURCE | FULL |  |
| `docs/get-started/customize-your-template/install-command-line-tools.md` | 888 | 888 | SOURCE | FULL |  |
| `docs/get-started/index.md` | 509 | 509 | SOURCE | FULL |  |
| `docs/images/admin/admin-settings-general.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1290x783); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/index.md |
| `docs/images/admin/deployment-id-copy-clipboard.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 634x542); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/install/prepare/licensing.md |
| `docs/images/admin/git-auth-template.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2328x1298); refs: docs/admin/templates/extending-templates/external-auth.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/github-app-install.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1233x897); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/external-auth.md |
| `docs/images/admin/github-app-permissions.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1329x476); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/external-auth.md |
| `docs/images/admin/github-app-register.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1172x574); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/external-auth.md |
| `docs/images/admin/group-allowlist.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 551x531); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/idp-sync.md |
| `docs/images/admin/integrations/coder-logstream-kube-logs-normal.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1247x280); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/integrations/kubernetes-logs.md |
| `docs/images/admin/integrations/coder-logstream-kube-logs-pod-crashed.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1417x312); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/integrations/kubernetes-logs.md |
| `docs/images/admin/integrations/coder-logstream-kube-logs-quota-exceeded.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1632x287); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/integrations/kubernetes-logs.md |
| `docs/images/admin/integrations/coder-logstream-kube-logs-wrong-image.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1247x280); refs: docs/admin/integrations/kubernetes-logs.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/integrations/kube-region-picker.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/integrations/multiple-kube-clusters.md |
| `docs/images/admin/licenses/add-license-ui.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/faqs.md, docs/install/prepare/licensing.md |
| `docs/images/admin/licenses/licenses-nolicense.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x352); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/faqs.md, docs/install/prepare/licensing.md |
| `docs/images/admin/licenses/licenses-screen.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/install/prepare/licensing.md |
| `docs/images/admin/monitoring/grafana-dashboard.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2560x1294); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/monitoring/index.md |
| `docs/images/admin/monitoring/health-check.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3328x1682); refs: docs/admin/monitoring/health-check.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/monitoring/logstream-kube.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/monitoring/logs.md |
| `docs/images/admin/monitoring/notifications/notification-admin-prefs.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512); refs: docs/admin/monitoring/notifications/index.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/monitoring/notifications/notification-states.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1504x1024); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/monitoring/notifications/index.md |
| `docs/images/admin/monitoring/notifications/user-notification-preferences.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/monitoring/notifications/index.md |
| `docs/images/admin/networking/workspace-proxies/ws-proxy-picker.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/networking/workspace-proxies.md |
| `docs/images/admin/provisioner-tags.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 336x329); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/install/operate/provisioners/index.md |
| `docs/images/admin/provisioners/provisioner-jobs-status-flow.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 543x704); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/install/operate/provisioners/manage-provisioner-jobs.md |
| `docs/images/admin/provisioners/provisioner-jobs.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 831x502); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/install/operate/provisioners/manage-provisioner-jobs.md |
| `docs/images/admin/quota-buildlog.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2846x2066); refs: docs/admin/users/quotas.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/secret-metadata.PNG` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 743x451); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/security/secrets.md |
| `docs/images/admin/setup/appearance/announcement_banner_settings.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x420); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/setup/appearance.md |
| `docs/images/admin/setup/appearance/application-name-logo-url.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x882); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/setup/appearance.md |
| `docs/images/admin/setup/appearance/multiple-banners.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/setup/appearance.md |
| `docs/images/admin/setup/appearance/service-banner-secret.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x712); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/setup/appearance.md |
| `docs/images/admin/setup/appearance/support-links.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/setup/appearance.md |
| `docs/images/admin/templates/agent-metadata-ui.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2558x1156); refs: docs/admin/templates/extending-templates/agent-metadata.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/templates/coder-apps-ui.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2558x1156); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/extending-templates/index.md |
| `docs/images/admin/templates/coder-metadata-ui.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2558x1156); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/extending-templates/resource-metadata.md |
| `docs/images/admin/templates/duplicate-menu.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1906x837); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/creating-templates.md |
| `docs/images/admin/templates/duplicate-page.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1902x1368); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/creating-templates.md |
| `docs/images/admin/templates/extend-templates/dyn-params/dynamic-parameters-in-action.gif` | 0 | 0 | BINARY | CATALOG | Binary asset (.gif, 8135481 bytes); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/extending-templates/parameters/conditional-parameters.md |
| `docs/images/admin/templates/extend-templates/prebuilt/prebuilt-workspaces.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x686); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/extending-templates/prebuilt-workspaces.md |
| `docs/images/admin/templates/extend-templates/prebuilt/replacement-notification.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/extending-templates/prebuilt-workspaces.md |
| `docs/images/admin/templates/extend-templates/template-preset-dropdown.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/admin/templates/extending-templates/parameters/workspace-presets.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/templates/external-workspace.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2440x502); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/managing-templates/external-workspaces.md |
| `docs/images/admin/templates/new-duplicate-template.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1893x1464); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/creating-templates.md |
| `docs/images/admin/templates/schedule/template-schedule-settings.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2552x1710); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/managing-templates/schedule.md |
| `docs/images/admin/templates/schedule/user-quiet-hours.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2286x1000); refs: docs/user-guides/workspace-scheduling.md, docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/managing-templates/schedule.md |
| `docs/images/admin/templates/troubleshooting/workspace-build-timings-ui.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1330x1108); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-lifecycle.md, docs/admin/templates/troubleshooting.md |
| `docs/images/admin/users/create-token.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3044x1284); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/sessions-tokens.md |
| `docs/images/admin/users/headless-user.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2362x1086); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/headless-auth.md |
| `docs/images/admin/users/organizations/admin-settings-orgs.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 433x255); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/organizations.md |
| `docs/images/admin/users/organizations/default-organization-settings.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 852x688); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/organizations.md |
| `docs/images/admin/users/organizations/diagram.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2829x1796); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/organizations.md, docs/ai-coder/ai-gateway/index.md |
| `docs/images/admin/users/organizations/group-sync-empty.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 905x550); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/idp-sync.md |
| `docs/images/admin/users/organizations/group-sync.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 982x735); refs: docs/admin/users/idp-sync.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/users/organizations/idp-org-sync.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 856x677); refs: docs/admin/users/idp-sync.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/users/organizations/new-organization.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 579x574); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/organizations.md |
| `docs/images/admin/users/organizations/org-dropdown-create.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 361x212); refs: docs/admin/users/organizations.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/users/organizations/organization-members.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 490x365); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/organizations.md |
| `docs/images/admin/users/organizations/role-sync-empty.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 719x477); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/idp-sync.md |
| `docs/images/admin/users/organizations/role-sync.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 759x719); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/idp-sync.md |
| `docs/images/admin/users/organizations/template-org-picker.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1095x844); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/organizations.md |
| `docs/images/admin/users/organizations/workspace-list.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1259x403); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/organizations.md |
| `docs/images/admin/users/quotas/quota-groups.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2846x2066); refs: docs/admin/users/quotas.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/users/roles/assigning-custom-role.PNG` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1164x741); refs: docs/admin/users/groups-roles.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/admin/users/roles/creating-custom-role.PNG` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1266x1291); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/users/groups-roles.md |
| `docs/images/admin/users/roles/custom-roles.PNG` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1566x1029); refs: docs/admin/users/groups-roles.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/agents-hero-image.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1479x852); refs: docs/README.md, docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/index.md |
| `docs/images/aibridge/ai-gateway-proxy-modes.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2352x762); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/ai-gateway-proxy/index.md |
| `docs/images/aibridge/ai-gateway-proxy-upstream.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2352x441); refs: docs/ai-coder/ai-gateway/ai-gateway-proxy/setup.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/aibridge/aibridge-implementation-details.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1753x2509); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/reference.md |
| `docs/images/aibridge/aibridge_diagram.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1810x740); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/index.md |
| `docs/images/aibridge/clients/byok_auth_flow.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 4011x1605); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/auth.md |
| `docs/images/aibridge/clients/cline-anthropic.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1064x1202); refs: docs/ai-coder/ai-gateway/clients/cline.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/aibridge/clients/cline-byok-openai.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1284x1476); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/clients/cline.md |
| `docs/images/aibridge/clients/cline-openai.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1008x1072); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/clients/cline.md |
| `docs/images/aibridge/clients/cline-setup.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1008x1006); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/clients/cline.md |
| `docs/images/aibridge/clients/jetbrains-ai-chat.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1406x1828); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/clients/jetbrains.md |
| `docs/images/aibridge/clients/jetbrains-ai-settings.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2188x1734); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/clients/jetbrains.md |
| `docs/images/aibridge/clients/kilo-code-anthropic.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1008x1172); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/clients/kilo-code.md |
| `docs/images/aibridge/clients/kilo-code-openai.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1008x1172); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/clients/kilo-code.md |
| `docs/images/aibridge/grafana_user_leaderboard.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1496x623); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/monitoring.md |
| `docs/images/aibridge/grafana_user_prompts_logging.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1842x724); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/monitoring.md |
| `docs/images/aibridge/group-ai-budget.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 800x306); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/cost-controls.md |
| `docs/images/aibridge/jaeger_interception_trace.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2206x1812); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/monitoring.md |
| `docs/images/aibridge/openai_key_scope.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 422x489); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/providers.md |
| `docs/images/aibridge/provider-add-anthropic.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1185x640); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/setup.md |
| `docs/images/aibridge/provider-edit-anthropic.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1174x642); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/setup.md |
| `docs/images/aibridge/providers-list.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1155x539); refs: docs/ai-coder/ai-gateway/setup.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/aibridge/session_detail.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1406x1088); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/ai-gateway/audit.md |
| `docs/images/aibridge/sessions.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1433x500); refs: docs/ai-coder/ai-gateway/audit.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/aibridge/user-override-ai-budget.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 800x899); refs: docs/ai-coder/ai-gateway/cost-controls.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/airflow-port-forward.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1960x1296); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/web-ides.md, docs/admin/templates/extending-templates/web-ides.md |
| `docs/images/architecture-multi-region.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 5780x7730); refs: docs/install/plan/architecture.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/aws.svg` | 8 | 8 | SOURCE | FULL |  |
| `docs/images/azure.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/banner-black.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1442x72); refs: README.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/banner-white.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1442x72); refs: README.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/best-practice/build-timeline.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 940x678); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/best-practices/speed-up-templates.md |
| `docs/images/best-practice/organizations-architecture.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2544x2019); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/best-practices/organizations.md |
| `docs/images/code-server-ide.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1323x739); refs: docs/admin/templates/extending-templates/web-ides.md, docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/code-server.md |
| `docs/images/creating-workspace-ui.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 984x700); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-management.md |
| `docs/images/delete-template.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/admin/templates/managing-templates/index.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/external-apps.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1433x472); refs: docs/user-guides/workspace-access/web-ides.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/file-browser.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/filebrowser.md, docs/admin/templates/extending-templates/web-ides.md |
| `docs/images/gateway/gateway-add-ssh-configuration.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1648x1370); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/gateway-choose-ide.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1590x1286); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/gateway-continue.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1590x1286); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/gateway-create-ssh-configuration.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1648x1370); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/gateway-home.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1582x1284); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/gateway-intellij-opened.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2290x1380); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/gateway-new-connection.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1582x1282); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/gateway-welcome.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1590x1286); refs: docs/user-guides/workspace-access/jetbrains/gateway.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/gateway/jetbrains-offline-windows.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1141x262); refs: docs/admin/templates/extending-templates/jetbrains-airgapped.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/gateway/offline-gateway.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1586x1292); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/extending-templates/jetbrains-airgapped.md |
| `docs/images/gateway/plugin-connect-to-coder.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 800x650); refs: docs/user-guides/workspace-access/jetbrains/gateway.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/gateway/plugin-ide-list.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 928x646); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/plugin-select-ide.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 928x646); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/plugin-session-token.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 928x646); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gateway/plugin-settings-marketplace.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 965x708); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/jetbrains/gateway.md |
| `docs/images/gcp.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1200x630); refs: examples/examples.gen.json, examples/templates/gcp-devcontainer/README.md, examples/templates/gcp-windows/README.md |
| `docs/images/google-cloud.svg` | 9 | 9 | SOURCE | FULL |  |
| `docs/images/guides/ai-agents/acp-context-popup.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1840x528); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agents/acp-subagents.md |
| `docs/images/guides/ai-agents/acp-delegation.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1840x1020); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agents/acp-subagents.md |
| `docs/images/guides/ai-agents/agent-loop-detailed.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1300x1340); refs: docs/ai-coder/agents/architecture.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/guides/ai-agents/agent-loop.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1300x678); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agents/index.md |
| `docs/images/guides/ai-agents/agent-relay-stack.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1314x808); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agent-relay/index.md |
| `docs/images/guides/ai-agents/agent-relay-workflow.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1314x2046); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agent-relay/index.md |
| `docs/images/guides/ai-agents/boundary.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2264x1007); refs: docs/ai-coder/agent-firewall/index.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/guides/ai-agents/coder-agents-ui.mp4` | 0 | 0 | BINARY | CATALOG | Binary asset (.mp4, 3283994 bytes); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agents/index.md |
| `docs/images/guides/ai-agents/llm-providers.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1479x805); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agents/index.md |
| `docs/images/guides/ai-agents/models-add-model.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1479x806); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agents/models.md |
| `docs/images/guides/ai-agents/models-list.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1479x808); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/ai-coder/agents/models.md |
| `docs/images/guides/ai-agents/workspace-page.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2644x1802); refs: docs/ai-coder/ide-agents.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/guides/gcp-to-aws/aws-create-role.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1138x996); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/gcp-to-aws.md |
| `docs/images/guides/okta/add_attribute.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 709x1018); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/configuring-okta.md |
| `docs/images/guides/okta/add_claim.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 693x591); refs: docs/tutorials/configuring-okta.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/guides/okta/add_claim_with_roles.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 693x591); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/configuring-okta.md |
| `docs/images/guides/okta/add_scope.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 696x711); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/configuring-okta.md |
| `docs/images/guides/okta/api_view.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1018x322); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/configuring-okta.md |
| `docs/images/guides/okta/oidc_id_token.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 760x422); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/configuring-okta.md |
| `docs/images/guides/okta/token_preview.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1094x1214); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/tutorials/configuring-okta.md |
| `docs/images/hero-image.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3936x2090); refs: README.md, docs/README.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/icons-gallery.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3712x1760); refs: docs/admin/templates/extending-templates/icons.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/icons/access.svg` | 9 | 9 | SOURCE | FULL |  |
| `docs/images/icons/ai_intelligence.svg` | 1 | 1 | SOURCE | FULL |  |
| `docs/images/icons/api.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/art-pad.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/circle-dot.svg` | 13 | 13 | SOURCE | FULL |  |
| `docs/images/icons/cloud.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/code.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/computer-code.svg` | 20 | 20 | SOURCE | FULL |  |
| `docs/images/icons/container.svg` | 2 | 2 | SOURCE | FULL |  |
| `docs/images/icons/dependency.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/docker.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/document.svg` | 24 | 24 | SOURCE | FULL |  |
| `docs/images/icons/dollar.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/download.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/frontend.svg` | 15 | 15 | SOURCE | FULL |  |
| `docs/images/icons/gear.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/generic.svg` | 8 | 8 | SOURCE | FULL |  |
| `docs/images/icons/git.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/group.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/health.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/home.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/hydra.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/infinity.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/info.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/key.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/kubernetes.svg` | 2 | 2 | SOURCE | FULL |  |
| `docs/images/icons/lan.svg` | 1 | 1 | SOURCE | FULL |  |
| `docs/images/icons/layers.svg` | 5 | 5 | SOURCE | FULL |  |
| `docs/images/icons/licensing.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/link.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/lock.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/networking.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/nix.svg` | 1 | 1 | SOURCE | FULL |  |
| `docs/images/icons/notes.svg` | 1 | 1 | SOURCE | FULL |  |
| `docs/images/icons/openshift.svg` | 12 | 12 | SOURCE | FULL |  |
| `docs/images/icons/orgs.svg` | 3 | 3 | SOURCE | FULL |  |
| `docs/images/icons/picture.svg` | 5 | 5 | SOURCE | FULL |  |
| `docs/images/icons/plug.svg` | 5 | 5 | SOURCE | FULL |  |
| `docs/images/icons/protractor.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/puzzle.svg` | 21 | 21 | SOURCE | FULL |  |
| `docs/images/icons/queue.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/radar.svg` | 4 | 4 | SOURCE | FULL |  |
| `docs/images/icons/rancher.svg` | 5 | 5 | SOURCE | DOCS |  |
| `docs/images/icons/rbac.svg` | 5 | 5 | SOURCE | DOCS |  |
| `docs/images/icons/rocket.svg` | 6 | 6 | SOURCE | DOCS |  |
| `docs/images/icons/scale.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/science.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/secrets.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/security.svg` | 3 | 3 | SOURCE | DOCS |  |
| `docs/images/icons/speed.svg` | 5 | 5 | SOURCE | DOCS |  |
| `docs/images/icons/stairs.svg` | 17 | 17 | SOURCE | DOCS |  |
| `docs/images/icons/star.svg` | 3 | 3 | SOURCE | DOCS |  |
| `docs/images/icons/stopwatch.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/system.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/table-rows.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/terminal.svg` | 3 | 3 | SOURCE | DOCS |  |
| `docs/images/icons/toggle_on.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/trash.svg` | 5 | 5 | SOURCE | DOCS |  |
| `docs/images/icons/upgrade.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/users.svg` | 4 | 4 | SOURCE | DOCS |  |
| `docs/images/icons/wand.svg` | 1 | 1 | SOURCE | DOCS |  |
| `docs/images/icons/wrench.svg` | 3 | 3 | SOURCE | DOCS |  |
| `docs/images/ide-icons.svg` | 718 | 718 | SOURCE | DOCS |  |
| `docs/images/ide-row.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x512); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/web-ides.md |
| `docs/images/ides/code-web-extensions.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1184x658); refs: docs/user-guides/workspace-access/vscode.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/ides/copilot.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2332x1920); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/vscode.md |
| `docs/images/install/coder-rancher.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 919x584); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/install/server/rancher.md |
| `docs/images/install/install_from_deployment.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2790x1770); refs: docs/user-guides/workspace-access/index.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/install/windows-installer.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2758x1446); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/zed.md |
| `docs/images/integrations/platformx-screenshot.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 942x508); refs: docs/admin/integrations/platformx.md, docs/factory/01-analysis/coverage-ledger.csv |
| `docs/images/jupyter-notebook.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2894x1604); refs: docs/factory/01-analysis/coverage-ledger.csv, docs/user-guides/workspace-access/web-ides.md, docs/admin/templates/extending-templates/web-ides.md |
| `docs/images/jupyter.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1423x1069); refs: docs/user-guides/workspace-access/web-ides.md, docs/factory/01-analysis/coverage-ledger.csv, docs/admin/templates/extending-templates/web-ides.md |
| `docs/images/k8s.svg` | 91 | 91 | SOURCE | DOCS |  |
| `docs/images/logo-black.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 894x136) |
| `docs/images/logo-white.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 894x136) |
| `docs/images/networking/annotatedports.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 996x1106) |
| `docs/images/networking/listeningports.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1072x734) |
| `docs/images/networking/portforwarddashboard.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2824x1424) |
| `docs/images/networking/portsharingmax.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2060x656) |
| `docs/images/networking/stun1.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1049x977) |
| `docs/images/networking/stun2.1.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1099x424) |
| `docs/images/networking/stun2.2.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1104x370) |
| `docs/images/networking/stun3.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1100x1107) |
| `docs/images/oidc-sequence-diagram.svg` | 15136 | 15136 | SOURCE | FULL |  |
| `docs/images/parameters.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024) |
| `docs/images/platforms/aws/aws-coder-refarch-v1.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1110x667) |
| `docs/images/platforms/aws/marketplace-ce.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 952x1124) |
| `docs/images/platforms/aws/marketplace-launch.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1228x780) |
| `docs/images/platforms/aws/marketplace-output.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1627x580) |
| `docs/images/platforms/aws/marketplace-parm.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1315x1081) |
| `docs/images/platforms/aws/marketplace-stack.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1313x761) |
| `docs/images/platforms/aws/marketplace-sub.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1015x751) |
| `docs/images/platforms/aws/workspace.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3380x1978) |
| `docs/images/platforms/azure/azure1.jpg` | 0 | 0 | BINARY | CATALOG | Binary asset (.jpg, 60468 bytes) |
| `docs/images/platforms/azure/azure10.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1248x248) |
| `docs/images/platforms/azure/azure2.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1558x804) |
| `docs/images/platforms/azure/azure3.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1534x444) |
| `docs/images/platforms/azure/azure4.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1548x576) |
| `docs/images/platforms/azure/azure5.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x594) |
| `docs/images/platforms/azure/azure6.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2222x992) |
| `docs/images/platforms/azure/azure9.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1492x1240) |
| `docs/images/platforms/gcp/launch.mp4` | 0 | 0 | BINARY | CATALOG | Binary asset (.mp4, 10401300 bytes) |
| `docs/images/platforms/gcp/marketplace.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1998x1408) |
| `docs/images/platforms/gcp/start.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2572x1102) |
| `docs/images/providers-compute.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1757x517) |
| `docs/images/rstudio-port-forward.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1960x1296) |
| `docs/images/schedule.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 240x172) |
| `docs/images/screenshots/admin-settings.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1000x786) |
| `docs/images/screenshots/audit.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 900x605) |
| `docs/images/screenshots/change-directory-vscode.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1202x344) |
| `docs/images/screenshots/coder-login.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512) |
| `docs/images/screenshots/healthcheck.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1000x735) |
| `docs/images/screenshots/login-with-github-logged-in.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1492x356) |
| `docs/images/screenshots/login-with-github-logged-out.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1492x356) |
| `docs/images/screenshots/quickstart-default-presets.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1068x788) |
| `docs/images/screenshots/quickstart-language-param-ruby.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1068x788) |
| `docs/images/screenshots/quickstart-language-param.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1068x788) |
| `docs/images/screenshots/quickstart-ruby-preset.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2160x2800) |
| `docs/images/screenshots/quickstart-updated-presets.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1068x788) |
| `docs/images/screenshots/template-insights.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512) |
| `docs/images/screenshots/template-web-editor.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3840x2160) |
| `docs/images/screenshots/terraform.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512) |
| `docs/images/screenshots/welcome-create-admin-user.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512) |
| `docs/images/screenshots/workspace-running-with-topbar.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512) |
| `docs/images/screenshots/workspaces-listing.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 896x512) |
| `docs/images/single-region-architecture.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1227x920) |
| `docs/images/ssh-keys.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1792x1024) |
| `docs/images/templatebuilder_01_bases.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2574x1248) |
| `docs/images/templatebuilder_02_modules.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2672x1374) |
| `docs/images/templatebuilder_03_module_customization.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2674x1376) |
| `docs/images/templatebuilder_04_customizations.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2654x1378) |
| `docs/images/templates/auto-create-consent-dialog.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 820x475) |
| `docs/images/templates/choosing-edit-template.gif` | 0 | 0 | BINARY | CATALOG | Binary asset (.gif, 537376 bytes) |
| `docs/images/templates/coder-session-token.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 469x342) |
| `docs/images/templates/devcontainers.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2358x1322) |
| `docs/images/templates/healthy-workspace-agent.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2404x1044) |
| `docs/images/templates/open-in-coder.mp4` | 0 | 0 | BINARY | CATALOG | Binary asset (.mp4, 1580565 bytes) |
| `docs/images/templates/open-in-coder.svg` | 11 | 11 | SOURCE | FULL |  |
| `docs/images/templates/permissions.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1416x470) |
| `docs/images/templates/pre-filled-parameters.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1224x371) |
| `docs/images/templates/template-architecture.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 888x533) |
| `docs/images/templates/template-menu-settings.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 305x255) |
| `docs/images/templates/template-tour.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1365x557) |
| `docs/images/templates/template-variables.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2527x1304) |
| `docs/images/templates/update-policies.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1548x370) |
| `docs/images/templates/update.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1202x361) |
| `docs/images/templates/upload-create-template-form.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 846x751) |
| `docs/images/templates/upload-create-your-first-template.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 886x483) |
| `docs/images/templates/workspace-apps.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 672x563) |
| `docs/images/user-guides/claude-desktop-coder-workspace-status.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1552x1080) |
| `docs/images/user-guides/desktop/chrome-insecure-origin.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 735x244) |
| `docs/images/user-guides/desktop/coder-desktop-file-sync-add.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 751x470) |
| `docs/images/user-guides/desktop/coder-desktop-file-sync-conflicts-mouseover.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1009x504) |
| `docs/images/user-guides/desktop/coder-desktop-file-sync-watching.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 751x470) |
| `docs/images/user-guides/desktop/coder-desktop-file-sync.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 644x403) |
| `docs/images/user-guides/desktop/coder-desktop-workspaces.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 788x526) |
| `docs/images/user-guides/desktop/firefox-insecure-origin.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 784x146) |
| `docs/images/user-guides/devcontainers/devcontainer-apps-bar.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2410x594) |
| `docs/images/user-guides/devcontainers/devcontainer-discovery.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2410x630) |
| `docs/images/user-guides/devcontainers/devcontainer-outdated.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2410x728) |
| `docs/images/user-guides/devcontainers/devcontainer-running.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2410x872) |
| `docs/images/user-guides/devcontainers/devcontainer-web-terminal.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1486x886) |
| `docs/images/user-guides/dotfiles-module.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2134x1490) |
| `docs/images/user-guides/ides/windsurf-coder-extension.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 613x321) |
| `docs/images/user-guides/jetbrains/toolbox/certificate.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 923x707) |
| `docs/images/user-guides/jetbrains/toolbox/install.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 893x721) |
| `docs/images/user-guides/jetbrains/toolbox/login-token.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 940x826) |
| `docs/images/user-guides/jetbrains/toolbox/login-url.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 916x771) |
| `docs/images/user-guides/jetbrains/toolbox/workspaces.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 940x748) |
| `docs/images/user-guides/remote-desktops/amazon-dcv-windows-demo.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 5114x2648) |
| `docs/images/user-guides/remote-desktops/rdp-button.gif` | 0 | 0 | BINARY | CATALOG | Binary asset (.gif, 2647966 bytes) |
| `docs/images/user-guides/remote-desktops/vnc-desktop.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3056x2024) |
| `docs/images/user-guides/remote-desktops/web-rdp-demo.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 3818x1598) |
| `docs/images/user-guides/remote-desktops/windows_rdp_client.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 407x253) |
| `docs/images/user-guides/schedule-settings-workspace.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2526x1102) |
| `docs/images/user-guides/terminal-access.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2534x2106) |
| `docs/images/user-guides/workspace-bulk-actions.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2880x1460) |
| `docs/images/user-guides/workspace-settings-location.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1218x1104) |
| `docs/images/user-guides/workspace-sharing-button-highlight.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1486x280) |
| `docs/images/user-guides/workspace-sharing-roles.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1320x950) |
| `docs/images/user-guides/workspace-sharing-shared-view.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 948x1200) |
| `docs/images/user-guides/workspace-view-connection-annotated.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 2468x1104) |
| `docs/images/vscode-web.gif` | 0 | 0 | BINARY | CATALOG | Binary asset (.gif, 5404103 bytes) |
| `docs/images/workspace-automatic-updates.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 1626x774) |
| `docs/images/workspace-update.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 967x105) |
| `docs/images/workspaces/autostart.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 512x200) |
| `docs/images/workspaces/autostop.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 512x160) |
| `docs/images/zed/zed-ssh-open-remote.png` | 0 | 0 | BINARY | CATALOG | Binary asset (.png, 976x672) |
| `docs/install/index.md` | 129 | 129 | SOURCE | FULL |  |
| `docs/install/operate/index.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/install/operate/provisioners/index.md` | 348 | 348 | SOURCE | FULL |  |
| `docs/install/operate/provisioners/manage-provisioner-jobs.md` | 88 | 88 | SOURCE | FULL |  |
| `docs/install/operate/uninstall.md` | 96 | 96 | SOURCE | FULL |  |
| `docs/install/operate/upgrade.md` | 72 | 72 | SOURCE | FULL |  |
| `docs/install/operate/upgrade/best-practices.md` | 182 | 182 | SOURCE | FULL |  |
| `docs/install/operate/upgrade/esr-2.24-2.29-upgrade.md` | 110 | 110 | SOURCE | FULL |  |
| `docs/install/operate/upgrade/esr-2.29-2.34-upgrade.md` | 239 | 239 | SOURCE | FULL |  |
| `docs/install/plan/architecture.md` | 141 | 141 | SOURCE | FULL |  |
| `docs/install/plan/index.md` | 33 | 33 | SOURCE | FULL |  |
| `docs/install/plan/sizing/10k-users.md` | 92 | 92 | SOURCE | FULL |  |
| `docs/install/plan/sizing/1k-users.md` | 76 | 76 | SOURCE | FULL |  |
| `docs/install/plan/sizing/2k-users.md` | 93 | 93 | SOURCE | FULL |  |
| `docs/install/plan/sizing/3k-users.md` | 92 | 92 | SOURCE | FULL |  |
| `docs/install/plan/sizing/index.md` | 361 | 361 | SOURCE | FULL |  |
| `docs/install/prepare/airgap.md` | 278 | 278 | SOURCE | FULL |  |
| `docs/install/prepare/index.md` | 32 | 32 | SOURCE | FULL |  |
| `docs/install/prepare/licensing.md` | 79 | 79 | SOURCE | FULL |  |
| `docs/install/prepare/registry-mirror.md` | 206 | 206 | SOURCE | FULL |  |
| `docs/install/server/cloud/aws-marketplace.md` | 60 | 60 | SOURCE | FULL |  |
| `docs/install/server/cloud/azure-vm.md` | 126 | 126 | SOURCE | FULL |  |
| `docs/install/server/cloud/compute-engine.md` | 74 | 74 | SOURCE | FULL |  |
| `docs/install/server/cloud/index.md` | 42 | 42 | SOURCE | FULL |  |
| `docs/install/server/community.md` | 21 | 21 | SOURCE | FULL |  |
| `docs/install/server/docker.md` | 148 | 148 | SOURCE | FULL |  |
| `docs/install/server/index.md` | 30 | 30 | SOURCE | FULL |  |
| `docs/install/server/kubernetes/index.md` | 299 | 299 | SOURCE | FULL |  |
| `docs/install/server/kubernetes/kubernetes-azure-app-gateway.md` | 198 | 198 | SOURCE | FULL |  |
| `docs/install/server/openshift.md` | 316 | 316 | SOURCE | FULL |  |
| `docs/install/server/rancher.md` | 164 | 164 | SOURCE | FULL |  |
| `docs/install/server/rpm.md` | 140 | 140 | SOURCE | FULL |  |
| `docs/install/validate/index.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/install/validate/scale-testing.md` | 188 | 188 | SOURCE | FULL |  |
| `docs/install/validate/scale-testing/utility.md` | 215 | 215 | SOURCE | FULL |  |
| `docs/manifest.json` | 2733 | 2733 | SOURCE | FULL |  |
| `docs/manifest/about.yml` | 6 | 6 | SOURCE | FULL |  |
| `docs/manifest/about/support.yml` | 7 | 7 | SOURCE | FULL |  |
| `docs/manifest/admin.yml` | 16 | 16 | SOURCE | FULL |  |
| `docs/manifest/admin/integrations.yml` | 36 | 36 | SOURCE | FULL |  |
| `docs/manifest/admin/integrations/devcontainers.yml` | 8 | 8 | SOURCE | FULL |  |
| `docs/manifest/admin/integrations/devcontainers/envbuilder.yml` | 13 | 13 | SOURCE | FULL |  |
| `docs/manifest/admin/integrations/oauth2-provider.yml` | 22 | 22 | SOURCE | FULL |  |
| `docs/manifest/admin/monitoring.yml` | 22 | 22 | SOURCE | FULL |  |
| `docs/manifest/admin/monitoring/notifications.yml` | 10 | 10 | SOURCE | FULL |  |
| `docs/manifest/admin/networking.yml` | 25 | 25 | SOURCE | FULL |  |
| `docs/manifest/admin/security.yml` | 16 | 16 | SOURCE | FULL |  |
| `docs/manifest/admin/setup.yml` | 22 | 22 | SOURCE | FULL |  |
| `docs/manifest/admin/templates.yml` | 20 | 20 | SOURCE | FULL |  |
| `docs/manifest/admin/templates/extending-templates.yml` | 69 | 69 | SOURCE | FULL |  |
| `docs/manifest/admin/templates/extending-templates/parameters.yml` | 26 | 26 | SOURCE | FULL |  |
| `docs/manifest/admin/templates/extending-templates/startup-coordination.yml` | 14 | 14 | SOURCE | FULL |  |
| `docs/manifest/admin/templates/managing-templates.yml` | 23 | 23 | SOURCE | FULL |  |
| `docs/manifest/admin/users.yml` | 35 | 35 | SOURCE | FULL |  |
| `docs/manifest/admin/users/oidc-auth.yml` | 13 | 13 | SOURCE | FULL |  |
| `docs/manifest/ai-coder.yml` | 18 | 18 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/agent-relay.yml` | 13 | 13 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/agents.yml` | 40 | 40 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/agents/platform-controls.yml` | 44 | 44 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/ai-governance.yml` | 7 | 7 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/ai-governance/agent-firewall.yml` | 18 | 18 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/ai-governance/agent-firewall/nsjail.yml` | 13 | 13 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/ai-governance/ai-gateway.yml` | 47 | 47 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/ai-governance/ai-gateway/ai-gateway-proxy.yml` | 9 | 9 | SOURCE | FULL |  |
| `docs/manifest/ai-coder/ai-governance/ai-gateway/clients.yml` | 53 | 53 | SOURCE | FULL |  |
| `docs/manifest/generated/cli.json` | 948 | 948 | SOURCE | FULL |  |
| `docs/manifest/generated/rest-api.json` | 122 | 122 | SOURCE | FULL |  |
| `docs/manifest/get-started.yml` | 6 | 6 | SOURCE | FULL |  |
| `docs/manifest/get-started/customize-your-template.yml` | 13 | 13 | SOURCE | FULL |  |
| `docs/manifest/index.yml` | 27 | 27 | SOURCE | FULL |  |
| `docs/manifest/install.yml` | 10 | 10 | SOURCE | FULL |  |
| `docs/manifest/install/operate.yml` | 11 | 11 | SOURCE | FULL |  |
| `docs/manifest/install/operate/provisioners.yml` | 10 | 10 | SOURCE | FULL |  |
| `docs/manifest/install/operate/upgrade.yml` | 14 | 14 | SOURCE | FULL |  |
| `docs/manifest/install/plan.yml` | 9 | 9 | SOURCE | FULL |  |
| `docs/manifest/install/plan/sizing.yml` | 16 | 16 | SOURCE | FULL |  |
| `docs/manifest/install/prepare.yml` | 16 | 16 | SOURCE | FULL |  |
| `docs/manifest/install/server.yml` | 27 | 27 | SOURCE | FULL |  |
| `docs/manifest/install/server/cloud.yml` | 14 | 14 | SOURCE | FULL |  |
| `docs/manifest/install/server/kubernetes.yml` | 8 | 8 | SOURCE | FULL |  |
| `docs/manifest/install/validate.yml` | 6 | 6 | SOURCE | FULL |  |
| `docs/manifest/install/validate/scale-testing.yml` | 10 | 10 | SOURCE | FULL |  |
| `docs/manifest/reference.yml` | 22 | 22 | SOURCE | FULL |  |
| `docs/manifest/reference/agent-api.yml` | 9 | 9 | SOURCE | FULL |  |
| `docs/manifest/reference/api.yml` | 10 | 10 | SOURCE | FULL |  |
| `docs/manifest/reference/cli.yml` | 5 | 5 | SOURCE | FULL |  |
| `docs/manifest/tutorials.yml` | 73 | 73 | SOURCE | FULL |  |
| `docs/manifest/tutorials/best-practices.yml` | 16 | 16 | SOURCE | FULL |  |
| `docs/manifest/user-guides.yml` | 32 | 32 | SOURCE | FULL |  |
| `docs/manifest/user-guides/desktop.yml` | 8 | 8 | SOURCE | FULL |  |
| `docs/manifest/user-guides/devcontainers.yml` | 14 | 14 | SOURCE | FULL |  |
| `docs/manifest/user-guides/workspace-access.yml` | 45 | 45 | SOURCE | FULL |  |
| `docs/manifest/user-guides/workspace-access/jetbrains.yml` | 10 | 10 | SOURCE | FULL |  |
| `docs/redirects.json` | 14 | 14 | SOURCE | FULL |  |
| `docs/reference/agent-api/debug.md` | 76 | 76 | SOURCE | FULL |  |
| `docs/reference/agent-api/index.md` | 7 | 7 | SOURCE | FULL |  |
| `docs/reference/agent-api/schemas.md` | 126 | 126 | SOURCE | DOCS |  |
| `docs/reference/api-key-scopes.md` | 216 | 216 | SOURCE | DOCS |  |
| `docs/reference/api/agents.md` | 1314 | 1314 | SOURCE | DOCS |  |
| `docs/reference/api/aigateway.md` | 405 | 405 | SOURCE | DOCS |  |
| `docs/reference/api/aiproviders.md` | 328 | 328 | SOURCE | DOCS |  |
| `docs/reference/api/applications.md` | 63 | 63 | SOURCE | DOCS |  |
| `docs/reference/api/audit.md` | 109 | 109 | SOURCE | DOCS |  |
| `docs/reference/api/authentication.md` | 19 | 19 | SOURCE | DOCS |  |
| `docs/reference/api/authorization.md` | 312 | 312 | SOURCE | DOCS |  |
| `docs/reference/api/builds.md` | 2269 | 2269 | SOURCE | DOCS |  |
| `docs/reference/api/chats.md` | 5694 | 5694 | SOURCE | DOCS |  |
| `docs/reference/api/debug.md` | 531 | 531 | SOURCE | DOCS |  |
| `docs/reference/api/enterprise.md` | 5786 | 5786 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/files.md` | 81 | 81 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/general.md` | 1000 | 1000 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/git.md` | 210 | 210 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/index.md` | 57 | 57 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/initscript.md` | 31 | 31 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/insights.md` | 319 | 319 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/mcp.md` | 6 | 6 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/members.md` | 973 | 973 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/notifications.md` | 634 | 634 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/organizations.md` | 493 | 493 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/portsharing.md` | 142 | 142 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/prebuilds.md` | 84 | 84 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/provisioning.md` | 119 | 119 | SOURCE | DOCS / FULL |  |
| `docs/reference/api/schemas.md` | 23953 | 23953 | SOURCE | DOCS |  |
| `docs/reference/api/secrets.md` | 338 | 338 | SOURCE | FULL |  |
| `docs/reference/api/templatebuilder.md` | 352 | 352 | SOURCE | FULL |  |
| `docs/reference/api/templates.md` | 3690 | 3690 | SOURCE | FULL |  |
| `docs/reference/api/users.md` | 1662 | 1662 | SOURCE | FULL |  |
| `docs/reference/api/workspaceproxies.md` | 47 | 47 | SOURCE | FULL |  |
| `docs/reference/api/workspaces.md` | 2714 | 2714 | SOURCE | FULL |  |
| `docs/reference/cli/agent-firewall.md` | 172 | 172 | SOURCE | FULL |  |
| `docs/reference/cli/ai-gateway/index.md` | 22 | 22 | SOURCE | FULL |  |
| `docs/reference/cli/ai-gateway/keys/create.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/ai-gateway/keys/delete.md` | 29 | 29 | SOURCE | FULL |  |
| `docs/reference/cli/ai-gateway/keys/index.md` | 23 | 23 | SOURCE | FULL |  |
| `docs/reference/cli/ai-gateway/keys/list.md` | 39 | 39 | SOURCE | FULL |  |
| `docs/reference/cli/ai-gateway/start.md` | 311 | 311 | SOURCE | FULL |  |
| `docs/reference/cli/autoupdate.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/completion.md` | 33 | 33 | SOURCE | FULL |  |
| `docs/reference/cli/config-ssh.md` | 141 | 141 | SOURCE | FULL |  |
| `docs/reference/cli/create.md` | 194 | 194 | SOURCE | FULL |  |
| `docs/reference/cli/delete.md` | 45 | 45 | SOURCE | FULL |  |
| `docs/reference/cli/dotfiles.md` | 60 | 60 | SOURCE | FULL |  |
| `docs/reference/cli/external-auth/access-token.md` | 106 | 106 | SOURCE | FULL |  |
| `docs/reference/cli/external-auth/index.md` | 27 | 27 | SOURCE | FULL |  |
| `docs/reference/cli/external-workspaces/agent-instructions.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/external-workspaces/create.md` | 194 | 194 | SOURCE | FULL |  |
| `docs/reference/cli/external-workspaces/index.md` | 34 | 34 | SOURCE | FULL |  |
| `docs/reference/cli/external-workspaces/list.md` | 56 | 56 | SOURCE | FULL |  |
| `docs/reference/cli/favorite.md` | 20 | 20 | SOURCE | FULL |  |
| `docs/reference/cli/features/index.md` | 25 | 25 | SOURCE | FULL |  |
| `docs/reference/cli/features/list.md` | 36 | 36 | SOURCE | FULL |  |
| `docs/reference/cli/groups/create.md` | 44 | 44 | SOURCE | FULL |  |
| `docs/reference/cli/groups/delete.md` | 30 | 30 | SOURCE | FULL |  |
| `docs/reference/cli/groups/edit.md` | 67 | 67 | SOURCE | FULL |  |
| `docs/reference/cli/groups/index.md` | 28 | 28 | SOURCE | FULL |  |
| `docs/reference/cli/groups/list.md` | 44 | 44 | SOURCE | FULL |  |
| `docs/reference/cli/index.md` | 249 | 249 | SOURCE | FULL |  |
| `docs/reference/cli/licenses/add.md` | 50 | 50 | SOURCE | FULL |  |
| `docs/reference/cli/licenses/delete.md` | 31 | 31 | SOURCE | FULL |  |
| `docs/reference/cli/licenses/index.md` | 27 | 27 | SOURCE | FULL |  |
| `docs/reference/cli/licenses/list.md` | 39 | 39 | SOURCE | FULL |  |
| `docs/reference/cli/list.md` | 56 | 56 | SOURCE | FULL |  |
| `docs/reference/cli/login/index.md` | 145 | 145 | SOURCE | FULL |  |
| `docs/reference/cli/login/token.md` | 21 | 21 | SOURCE | FULL |  |
| `docs/reference/cli/logout.md` | 25 | 25 | SOURCE | FULL |  |
| `docs/reference/cli/logs.md` | 41 | 41 | SOURCE | FULL |  |
| `docs/reference/cli/netcheck.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/notifications/custom.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/notifications/index.md` | 53 | 53 | SOURCE | FULL |  |
| `docs/reference/cli/notifications/pause.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/notifications/resume.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/notifications/test.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/oauth2-provider/dcr/disable.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/oauth2-provider/dcr/enable.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/oauth2-provider/dcr/index.md` | 22 | 22 | SOURCE | FULL |  |
| `docs/reference/cli/oauth2-provider/index.md` | 36 | 36 | SOURCE | FULL |  |
| `docs/reference/cli/open/app.md` | 27 | 27 | SOURCE | FULL |  |
| `docs/reference/cli/open/index.md` | 22 | 22 | SOURCE | FULL |  |
| `docs/reference/cli/open/vscode.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/create.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/delete.md` | 29 | 29 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/edit.md` | 58 | 58 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/index.md` | 45 | 45 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/list.md` | 45 | 45 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/members/add.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/members/edit-roles.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/members/index.md` | 28 | 28 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/members/list.md` | 35 | 35 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/members/remove.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/roles/create.md` | 49 | 49 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/roles/index.md` | 27 | 27 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/roles/show.md` | 35 | 35 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/roles/update.md` | 67 | 67 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/index.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/set/group-sync.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/set/index.md` | 32 | 32 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/set/organization-sync.md` | 21 | 21 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/set/role-sync.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/set/workspace-sharing.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/show/group-sync.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/show/index.md` | 32 | 32 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/show/organization-sync.md` | 21 | 21 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/show/role-sync.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/settings/show/workspace-sharing.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/organizations/show.md` | 63 | 63 | SOURCE | FULL |  |
| `docs/reference/cli/ping.md` | 77 | 77 | SOURCE | FULL |  |
| `docs/reference/cli/port-forward.md` | 75 | 75 | SOURCE | FULL |  |
| `docs/reference/cli/prebuilds/index.md` | 39 | 39 | SOURCE | FULL |  |
| `docs/reference/cli/prebuilds/pause.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/prebuilds/resume.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/index.md` | 28 | 28 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/jobs/cancel.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/jobs/index.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/jobs/list.md` | 76 | 76 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/keys/create.md` | 35 | 35 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/keys/delete.md` | 38 | 38 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/keys/index.md` | 27 | 27 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/keys/list.md` | 48 | 48 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/list.md` | 85 | 85 | SOURCE | FULL |  |
| `docs/reference/cli/provisioner/start.md` | 169 | 169 | SOURCE | FULL |  |
| `docs/reference/cli/publickey.md` | 37 | 37 | SOURCE | FULL |  |
| `docs/reference/cli/rename.md` | 33 | 33 | SOURCE | FULL |  |
| `docs/reference/cli/reset-password.md` | 36 | 36 | SOURCE | FULL |  |
| `docs/reference/cli/restart.md` | 104 | 104 | SOURCE | FULL |  |
| `docs/reference/cli/schedule/extend.md` | 50 | 50 | SOURCE | FULL |  |
| `docs/reference/cli/schedule/index.md` | 24 | 24 | SOURCE | FULL |  |
| `docs/reference/cli/schedule/show.md` | 63 | 63 | SOURCE | FULL |  |
| `docs/reference/cli/schedule/start.md` | 53 | 53 | SOURCE | FULL |  |
| `docs/reference/cli/schedule/stop.md` | 54 | 54 | SOURCE | FULL |  |
| `docs/reference/cli/secret/create.md` | 64 | 64 | SOURCE | FULL |  |
| `docs/reference/cli/secret/delete.md` | 30 | 30 | SOURCE | FULL |  |
| `docs/reference/cli/secret/disable.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/secret/enable.md` | 15 | 15 | SOURCE | FULL |  |
| `docs/reference/cli/secret/import.md` | 31 | 31 | SOURCE | FULL |  |
| `docs/reference/cli/secret/index.md` | 59 | 59 | SOURCE | FULL |  |
| `docs/reference/cli/secret/list.md` | 63 | 63 | SOURCE | FULL |  |
| `docs/reference/cli/secret/update.md` | 63 | 63 | SOURCE | FULL |  |
| `docs/reference/cli/server/create-admin-user.md` | 90 | 90 | SOURCE | FULL |  |
| `docs/reference/cli/server/dbcrypt/decrypt.md` | 53 | 53 | SOURCE | FULL |  |
| `docs/reference/cli/server/dbcrypt/delete.md` | 48 | 48 | SOURCE | FULL |  |
| `docs/reference/cli/server/dbcrypt/index.md` | 23 | 23 | SOURCE | FULL |  |
| `docs/reference/cli/server/dbcrypt/rotate.md` | 62 | 62 | SOURCE | FULL |  |
| `docs/reference/cli/server/fix-oidc-links.md` | 71 | 71 | SOURCE | FULL |  |
| `docs/reference/cli/server/index.md` | 2240 | 2240 | SOURCE | FULL |  |
| `docs/reference/cli/server/postgres-builtin-serve.md` | 25 | 25 | SOURCE | FULL |  |
| `docs/reference/cli/server/postgres-builtin-url.md` | 25 | 25 | SOURCE | FULL |  |
| `docs/reference/cli/sharing/add.md` | 43 | 43 | SOURCE | FULL |  |
| `docs/reference/cli/sharing/index.md` | 27 | 27 | SOURCE | FULL |  |
| `docs/reference/cli/sharing/remove.md` | 44 | 44 | SOURCE | FULL |  |
| `docs/reference/cli/sharing/status.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/show.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/speedtest.md` | 69 | 69 | SOURCE | FULL |  |
| `docs/reference/cli/ssh.md` | 173 | 173 | SOURCE | FULL |  |
| `docs/reference/cli/start.md` | 120 | 120 | SOURCE | FULL |  |
| `docs/reference/cli/stat/cpu.md` | 34 | 34 | SOURCE | FULL |  |
| `docs/reference/cli/stat/disk.md` | 44 | 44 | SOURCE | FULL |  |
| `docs/reference/cli/stat/index.md` | 43 | 43 | SOURCE | FULL |  |
| `docs/reference/cli/stat/mem.md` | 43 | 43 | SOURCE | FULL |  |
| `docs/reference/cli/state/index.md` | 22 | 22 | SOURCE | FULL |  |
| `docs/reference/cli/state/pull.md` | 25 | 25 | SOURCE | FULL |  |
| `docs/reference/cli/state/push.md` | 33 | 33 | SOURCE | FULL |  |
| `docs/reference/cli/stop.md` | 33 | 33 | SOURCE | FULL |  |
| `docs/reference/cli/support/bundle.md` | 85 | 85 | SOURCE | FULL |  |
| `docs/reference/cli/support/index.md` | 21 | 21 | SOURCE | FULL |  |
| `docs/reference/cli/templates/archive.md` | 42 | 42 | SOURCE | FULL |  |
| `docs/reference/cli/templates/create.md` | 154 | 154 | SOURCE | FULL |  |
| `docs/reference/cli/templates/delete.md` | 38 | 38 | SOURCE | FULL |  |
| `docs/reference/cli/templates/edit.md` | 203 | 203 | SOURCE | FULL |  |
| `docs/reference/cli/templates/index.md` | 44 | 44 | SOURCE | FULL |  |
| `docs/reference/cli/templates/init.md` | 25 | 25 | SOURCE | FULL |  |
| `docs/reference/cli/templates/list.md` | 39 | 39 | SOURCE | FULL |  |
| `docs/reference/cli/templates/presets/index.md` | 37 | 37 | SOURCE | FULL |  |
| `docs/reference/cli/templates/presets/list.md` | 52 | 52 | SOURCE | FULL |  |
| `docs/reference/cli/templates/pull.md` | 58 | 58 | SOURCE | FULL |  |
| `docs/reference/cli/templates/push.md` | 133 | 133 | SOURCE | FULL |  |
| `docs/reference/cli/templates/versions/archive.md` | 34 | 34 | SOURCE | FULL |  |
| `docs/reference/cli/templates/versions/index.md` | 36 | 36 | SOURCE | FULL |  |
| `docs/reference/cli/templates/versions/list.md` | 52 | 52 | SOURCE | FULL |  |
| `docs/reference/cli/templates/versions/promote.md` | 50 | 50 | SOURCE | FULL |  |
| `docs/reference/cli/templates/versions/unarchive.md` | 34 | 34 | SOURCE | FULL |  |
| `docs/reference/cli/tokens/create.md` | 60 | 60 | SOURCE | FULL |  |
| `docs/reference/cli/tokens/index.md` | 49 | 49 | SOURCE | FULL |  |
| `docs/reference/cli/tokens/list.md` | 55 | 55 | SOURCE | FULL |  |
| `docs/reference/cli/tokens/remove.md` | 36 | 36 | SOURCE | FULL |  |
| `docs/reference/cli/tokens/view.md` | 35 | 35 | SOURCE | FULL |  |
| `docs/reference/cli/unfavorite.md` | 20 | 20 | SOURCE | FULL |  |
| `docs/reference/cli/update.md` | 126 | 126 | SOURCE | FULL |  |
| `docs/reference/cli/users/activate.md` | 44 | 44 | SOURCE | FULL |  |
| `docs/reference/cli/users/create.md` | 74 | 74 | SOURCE | FULL |  |
| `docs/reference/cli/users/delete.md` | 19 | 19 | SOURCE | FULL |  |
| `docs/reference/cli/users/edit-roles.md` | 42 | 42 | SOURCE | FULL |  |
| `docs/reference/cli/users/index.md` | 32 | 32 | SOURCE | FULL |  |
| `docs/reference/cli/users/list.md` | 47 | 47 | SOURCE | FULL |  |
| `docs/reference/cli/users/oidc-claims.md` | 47 | 47 | SOURCE | FULL |  |
| `docs/reference/cli/users/show.md` | 41 | 41 | SOURCE | FULL |  |
| `docs/reference/cli/users/suspend.md` | 40 | 40 | SOURCE | FULL |  |
| `docs/reference/cli/version.md` | 26 | 26 | SOURCE | FULL |  |
| `docs/reference/cli/whoami.md` | 35 | 35 | SOURCE | FULL |  |
| `docs/reference/cli/workspace-proxy/create.md` | 75 | 75 | SOURCE | FULL |  |
| `docs/reference/cli/workspace-proxy/delete.md` | 29 | 29 | SOURCE | FULL |  |
| `docs/reference/cli/workspace-proxy/edit.md` | 59 | 59 | SOURCE | FULL |  |
| `docs/reference/cli/workspace-proxy/index.md` | 36 | 36 | SOURCE | FULL |  |
| `docs/reference/cli/workspace-proxy/ls.md` | 39 | 39 | SOURCE | FULL |  |
| `docs/reference/cli/workspace-proxy/regenerate-token.md` | 43 | 43 | SOURCE | DOCS (FULL) |  |
| `docs/reference/cli/workspace-proxy/server.md` | 447 | 447 | SOURCE | DOCS (FULL) |  |
| `docs/reference/feature-stages.md` | 198 | 198 | SOURCE | DOCS (FULL) |  |
| `docs/reference/glossary.md` | 653 | 653 | SOURCE | DOCS (FULL) |  |
| `docs/reference/index.md` | 100 | 100 | SOURCE | DOCS (FULL) |  |
| `docs/reference/releases.md` | 109 | 109 | SOURCE | DOCS (FULL) |  |
| `docs/support/index.md` | 7 | 7 | SOURCE | DOCS (FULL) |  |
| `docs/support/support-bundle.md` | 263 | 263 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/azure-federation.md` | 120 | 120 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/best-practices/index.md` | 7 | 7 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/best-practices/organizations.md` | 106 | 106 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/best-practices/scale-coder.md` | 286 | 286 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/best-practices/security-best-practices.md` | 383 | 383 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/best-practices/speed-up-templates.md` | 123 | 123 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/cloning-git-repositories.md` | 59 | 59 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/configuring-okta.md` | 176 | 176 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/external-database.md` | 87 | 87 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/faqs.md` | 502 | 502 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/gcp-to-aws.md` | 184 | 184 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/image-pull-secret.md` | 97 | 97 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/index.md` | 10 | 10 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/persistent-shared-workspaces.md` | 236 | 236 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/postgres-ssl.md` | 73 | 73 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/reverse-proxy-apache.md` | 162 | 162 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/reverse-proxy-caddy.md` | 250 | 250 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/reverse-proxy-nginx.md` | 171 | 171 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/template-from-scratch.md` | 407 | 407 | SOURCE | DOCS (FULL) |  |
| `docs/tutorials/testing-templates.md` | 132 | 132 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/desktop/desktop-connect-sync.md` | 162 | 162 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/desktop/index.md` | 396 | 396 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/devcontainers/customizing-dev-containers.md` | 290 | 290 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/devcontainers/index.md` | 134 | 134 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/devcontainers/troubleshooting-dev-containers.md` | 122 | 122 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/devcontainers/working-with-dev-containers.md` | 144 | 144 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/index.md` | 12 | 12 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/shared-workspaces.md` | 140 | 140 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/user-secrets.md` | 316 | 316 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/antigravity.md` | 66 | 66 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/claude-desktop.md` | 79 | 79 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/code-server.md` | 31 | 31 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/cursor.md` | 59 | 59 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/devin-desktop.md` | 60 | 60 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/emacs-tramp.md` | 141 | 141 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/filebrowser.md` | 7 | 7 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/index.md` | 234 | 234 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/jetbrains/gateway.md` | 194 | 194 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/jetbrains/index.md` | 23 | 23 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/jetbrains/toolbox.md` | 99 | 99 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/port-forwarding.md` | 153 | 153 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/remote-desktops.md` | 174 | 174 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/vscode.md` | 272 | 272 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/web-ides.md` | 67 | 67 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/web-terminal.md` | 255 | 255 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-access/zed.md` | 65 | 65 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-dotfiles.md` | 63 | 63 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-lifecycle.md` | 105 | 105 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-management.md` | 208 | 208 | SOURCE | DOCS (FULL) |  |
| `docs/user-guides/workspace-scheduling.md` | 140 | 140 | SOURCE | DOCS (FULL) |  |
