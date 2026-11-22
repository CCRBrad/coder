# Data Model and Persistence Architecture
Title: PostgreSQL Schema, ERD, Migrations, Retention, and PII/Encryption Map | Pack version: 1 | Generated: 2026-11-22T02:37:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [architecture-target.md](architecture-target.md), [adr/ADR-0006-multi-tenant-organization-scoping-and-exemptions.md](adr/ADR-0006-multi-tenant-organization-scoping-and-exemptions.md), [adr/ADR-0007-single-transaction-non-widening-sql-migrations.md](adr/ADR-0007-single-transaction-non-widening-sql-migrations.md)

## 1. Entity-Relationship Diagram (Core Domains)

PostgreSQL 13+ is the sole authoritative state store (`84` SQLC `.sql` files + `README.md` in `coderd/database/queries/`, `1,276` migration `.sql` files across `638` pairs in `coderd/database/migrations/`, full schema snapshot in `coderd/database/dump.sql`, summarized in [cross-cutting.md](../01-analysis/cross-cutting.md)) [E: coderd/database/dump.sql:L1-L25 · agent_id_name_pair].

```mermaid
erDiagram
    organizations ||--o{ organization_members : "contains"
    users ||--o{ organization_members : "belongs_to"
    organizations ||--o{ groups : "scopes"
    groups ||--o{ group_members : "includes"
    organizations ||--o{ custom_roles : "defines"
    users ||--o{ api_keys : "owns"
    users ||--o{ user_links : "oidc_oauth"
    users ||--o{ external_auth_links : "git_tokens"
    users ||--o{ user_secrets : "stores"

    organizations ||--o{ templates : "owns"
    templates ||--o{ template_versions : "versions"
    template_versions ||--|| provisioner_jobs : "built_by"
    organizations ||--o{ workspaces : "scopes"
    users ||--o{ workspaces : "owns"
    workspaces ||--o{ workspace_builds : "transitions"
    workspace_builds ||--|| provisioner_jobs : "executes"
    workspace_builds ||--o{ workspace_resources : "provisions"
    workspace_resources ||--o{ workspace_agents : "runs"
    workspace_agents ||--o{ boundary_sessions : "firewall"

    organizations ||--o{ chat_model_configs : "configures"
    ai_providers ||--o{ ai_provider_keys : "holds_keys"
    ai_providers ||--o{ chat_model_configs : "backs"
    organizations ||--o{ mcp_server_configs : "configures"
    organizations ||--o{ chat_projects : "scopes"
    chat_projects ||--o{ chat_project_memories : "stores"
    organizations ||--o{ chats : "scopes"
    users ||--o{ chats : "owns"
    workspaces ||--o{ chats : "attaches"
    chats ||--o{ chat_messages : "appends"
    chats ||--o{ chat_queued_messages : "queues"
    chats ||--o{ chat_heartbeats : "leases_unlogged"
    chats ||--o{ chat_diff_statuses : "tracks_git"

    groups ||--o| group_ai_budgets : "caps_monthly_usd"
    users ||--o| user_ai_budget_overrides : "overrides"
    users ||--o{ aibridge_interceptions : "invokes"
    aibridge_interceptions ||--o{ aibridge_token_usages : "meters"
```

## 2. Core Entities, Constraints, and Special Table Semantics

| Domain | Key Tables / Views | Key Constraints, Triggers & Indexes | Verified Findings & Planned Changes |
|---|---|---|---|
| **Identity, RBAC & Tokens** | `users`, `organizations`, `organization_members`, `groups`, `group_members`, `group_members_expanded` (view), `custom_roles`, `api_keys` | `PrebuildsSystemUserID` system account; `api_keys` keyed by `id` with `hashed_secret`, `scope`, `allow_list`, `ip_address` (`inet`), `expires_at`, `lifetime_seconds`. | `group_members_expanded` (`000242`) currently exposes `users.hashed_password` and `PrebuildsSystemUserID` guard trigger is disabled (`SEC-018`); `users.sql:L514` has inverted `'member' != ANY(@rbac_role)` (`BUG-011`). Fixed in `000639` (`T-0018`). |
| **Workspaces, Templates & Agents** | `templates`, `template_versions`, `provisioner_jobs`, `workspaces`, `workspace_builds`, `workspace_resources`, `workspace_agents`, `workspace_agent_scripts`, `workspace_agent_script_timings`, `workspace_proxies` | `workspaces(organization_id, owner_id, name)` unique where `deleted = false`; `workspace_builds(workspace_id, build_number)` unique; `workspace_proxies` hostname lookup. | `workspaces.sql:L771` inverted `updated_at - INTERVAL '30 seconds' < NOW()`, `workspacebuilds.sql:L49-L61` reversed cursor pagination (`BUG-011`), and `proxies.sql:L102-L131` unescaped `_` in `SIMILAR TO` (`SEC-010`). |
| **Coder Agents (`chatd`)** | `chats`, `chat_messages`, `chat_queued_messages`, `chat_heartbeats` (`UNLOGGED`), `chat_files`, `chat_file_links`, `chat_diff_statuses`, `chat_projects`, `chat_project_memories`, `mcp_server_configs`, `mcp_server_user_tokens`, `skills` | `000519` triggers `set_chat_message_revision_before()` and `update_chat_history_after_message_insert()` enforce `snapshot_version` / `history_version` monotonic sync and forbid manual `revision` or `chat_id` edits [E: coderd/database/migrations/000519_chatd_core_state_machine.up.sql:L126-L220 · set_chat_message_revision_before]; `chat_heartbeats` is `UNLOGGED` (fast 9s lease writes; cleared on Postgres crash/failover, recovered automatically after 30s lease expiry). | `chat_messages.search_tsv` tsvector reindex in `dbpurge` shares a single giant `InTx` with 14 retention deletes (`DEBT-006`, split in `T-0018`). |
| **AI Gateway & Governance** | `ai_providers`, `ai_provider_keys`, `ai_model_prices`, `aigateway_keys`, `aibridge_interceptions`, `aibridge_token_usages`, `aibridge_prompt_usages`, `aibridge_tool_usages`, `aibridge_model_thoughts`, `user_ai_daily_spend`, `group_ai_budgets`, `user_ai_budget_overrides`, `boundary_sessions`, `boundary_logs` | Trigger `user_ai_budget_overrides_must_be_group_member` validates group membership; `ai_providers` / `ai_model_prices` / `aigateway_keys` are deployment-wide (`ADR-0006`). | Spend period upper-bound `[period.Start, period.End)` enforced in `T-0021`; session token totals moved to SQL aggregation (`PERF-004`). |
| **Security & Operations** | `crypto_keys`, `dbcrypt_keys`, `audit_logs`, `connection_logs`, `notification_messages`, `site_configs` | `dbcrypt_keys` tracks active/retired 7-byte SHA-256 key digests; `notification_messages` implements Postgres-backed multi-replica delivery queue. | Audit resource resolution batched in `T-0017` (`PERF-001`). |

## 3. Migration History and Planned Migration (`000639`)

- **Current Sequence:** Paired `{000001..000638}_{slug}.{up,down}.sql` files (`1,397` files in `coderd/database/migrations/`, with historical number gaps) executed inside a single PostgreSQL transaction by `pgTxnDriver` in `setup` / `Up` [E: coderd/database/migrations/migrate.go:L94-L118 · setup]. Because PostgreSQL forbids using a newly `ALTER TYPE ... ADD VALUE` enum label in the same transaction, enum extensions recreate the enum type (`CLM-026`).
- **Planned Migration Assignment (C6.4 Rule):** Only **`T-0018`** (`SP-05` Lane C) is authorized to allocate migration number **`000639_security_hardening_guards.{up,down}.sql`**:
  1. Redefine `group_members_expanded` to project explicit non-secret user columns (`id`, `username`, `email`, `name`, `avatar_url`, `created_at`, `updated_at`, `status`, `rbac_roles`, `login_type`), dropping `hashed_password` (`SEC-018`).
  2. Re-enable and tighten the `PrebuildsSystemUserID` protection trigger so regular user/API mutations cannot alter system identity fields while preserving legitimate group quota assignment (`PPR-010`).
  3. Ensure `000639.down.sql` restores prior view columns cleanly without widening any `api_keys`, `workspace_apps`, or `oauth2` privileges (`ADR-0007`).

## 4. Data Lifecycle and Retention (`dbpurge` & `chatd`)

| Data Category | Default Retention | Governing Config / Worker | Behavior |
|---|---|---|---|
| Expired `api_keys` & session tokens | `7d` past expiry | `dbpurge` (`DeleteExpiredAPIKeys`) | Purged periodically under `LockIDDBPurge` [E: coderd/database/dbpurge/dbpurge.go:L190-L280 · instance.purgeTick]. |
| `workspace_agent_logs` | `7d` | `CODER_AGENT_LOG_RETENTION` / `dbpurge` | Truncated/deleted after retention window. |
| `aibridge_*` interceptions, prompts, tools & thoughts | `60d` (or `0d` content when `--ai-gateway-disable-content-recording`) | `CODER_AI_GATEWAY_RETENTION` / `dbpurge` | Purged under dedicated subject (`T-0018` removes inline `AsAIBridged` privilege switch). |
| `chats`, `chat_messages` & `chat_debug_runs` | `30d` conversation retention (`0d` auto-archive default in `chat-auto-archive.md`) | Admin UI & `GET/PUT /api/v2/chats/config/retention-days` (`site_configs`), plus debug cleanup | `dbpurge` + `scheduleDebugCleanup` purge expired rows while `auto_archive.go` archives idle chat families [E: docs/ai-coder/agents/platform-controls/chat-retention.md:L26-L37 · Configuration]. |
| `notification_messages` | `7d` | `dbpurge` (`DeleteOldNotificationMessages`) | Purges delivered/expired queue entries older than seven days [E: docs/admin/monitoring/notifications/index.md:L308-L316 · Internals]. |
| `audit_logs`, `connection_logs`, `boundary_logs` | Infinite (`0` = disabled by default) | `DeploymentValues.Retention` (`data-retention.md` + `Retention.BoundaryLogs` in `dbpurge.go`) | Retained indefinitely unless explicit retention durations are configured [E: docs/admin/setup/data-retention.md:L18-L23 · Overview] [E: coderd/database/dbpurge/dbpurge.go:L292-L309 · instance.purgeTick]. |

## 5. PII and Encrypted-Secret Map (`dbcrypt`)

All 14 `dbcrypt` AES-256-GCM encrypted columns (`*_key_id` foreign keys to `dbcrypt_keys`) verified across `audit-logs.md` and `database-encryption.md` (`DRF-022`):

| Table | Column(s) | Classification | Protection at Rest & API Boundary (`db2sdk`) |
|---|---|---|---|
| `users` | `email`, `username`, `name`, `hashed_password` | PII + Auth Hash | `hashed_password` is PBKDF2-hashed, omitted from `db2sdk.User`, and removed from `group_members_expanded` in `000639`. |
| `user_links` | `oauth_access_token`, `oauth_refresh_token` (`*_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; never returned in `codersdk`. |
| `external_auth_links` | `oauth_access_token`, `oauth_refresh_token` (`*_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; `SEC-001` restricts chat diff usage to matching host + owner. |
| `crypto_keys` | `secret` (`secret_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; `SEC-006` restricts `AsKeyReader` to read-only. |
| `user_secrets` | `value` (`value_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; `db2sdk.UserSecret` omits value and key ID [E: coderd/database/db2sdk/db2sdk.go:L2445-L2471 · UserSecretFromFull]. |
| `gitsshkeys` | `private_key` (`private_key_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; delivered only to authorized workspace agent. |
| `ai_providers` | `settings` (`settings_key_id`, AWS Bedrock keys) | Secret (`dbcrypt`) | AES-256-GCM encrypted; `db2sdk.AIProvider` zeroes Bedrock `AccessKey`/`AccessKeySecret` [E: coderd/database/db2sdk/db2sdk.go:L94-L118 · maskAIProviderKeys]. |
| `ai_provider_keys` | `api_key` (`api_key_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; masked via `aibridgeutils.MaskSecret`. |
| `mcp_server_configs` | `api_key_value`, `custom_headers`, `oauth2_client_secret`, `signing_secret` (`*_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; `db2sdk` exposes only boolean presence flags. |
| `chat_mcp_servers` | `headers` (`headers_key_id`) | Secret (`dbcrypt`) | AES-256-GCM encrypted; `db2sdk.InlineMCPServer` returns only `HasCustomHeaders` [E: coderd/database/db2sdk/db2sdk.go:L2179-L2196 · InlineMCPServer]. |
| `aibridge_prompt_usages`, `aibridge_tool_usages`, `aibridge_model_thoughts`, `chat_messages` | `content` / `input` / `thought` | Customer Code / PII | Optional zero-persistence via `--ai-gateway-disable-content-recording=true`; `SEC-012` fixes marshal-error and non-JSON debug redaction. |
| `api_keys`, `audit_logs`, `connection_logs` | `ip_address` (`inet`), `user_agent` | Network PII | `BUG-004` (`T-0015`) fixes `net.SplitHostPort` so real client IPs replace `0.0.0.0`. |
