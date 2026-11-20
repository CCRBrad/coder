# Shard Dossier: coderd-core (Part 12 of 17)

Pinned HEAD: 9839406ff7c97859434761d2a356d7b07183502d. Scope: 67 files, 13631 lines, all read in full (lines_read == lines).
Areas: `coderd/templatebuilder/*` (embedded module catalog, renderer, validator, golden fixtures), `coderd/templatebuilder_handler.go`, `coderd/templates.go`, `coderd/templates_meta_update.go`, `coderd/templateversions.go` and their tests.

## Summary & Key Findings

Severity legend: P1 = likely real bug or security-relevant, P2 = correctness or API drift, P3 = hygiene or test gap.

### Bugs and correctness

1. **P1 double HTTP write inside `InTx` on template name race (template builder create).** The closure writes a 409 response and returns `nil`, so the outer code continues and writes a second 201 response with a zero-value `dbTemplate`. The audit commit also runs with a zero template. [E: coderd/templatebuilder_handler.go:L656-L662 · templateBuilderCreateTemplate] and the fallthrough write [E: coderd/templatebuilder_handler.go:L712-L714 · templateBuilderCreateTemplate]. Fix: return a sentinel error, map it after the tx.
2. **P1 nil-pointer panic on `err.Error()` when the query returns zero rows and a nil error.** The guard is `if err != nil || len(jobs) == 0` and the body calls `err.Error()`. Six sites: [E: coderd/templateversions.go:L65-L70 · templateVersion], [E: coderd/templateversions.go:L197-L202 · patchTemplateVersion], [E: coderd/templateversions.go:L796-L801 · fetchTemplateVersionDryRunJob], [E: coderd/templateversions.go:L996-L1001 · templateVersionByName], [E: coderd/templateversions.go:L1079-L1084 · templateVersionByOrganizationTemplateAndName], [E: coderd/templateversions.go:L1183-L1188 · previousTemplateVersionByOrganizationTemplateAndName].
3. **P1 double response write in `templateVersionsByTemplate`.** When a job is missing for a version, the code writes a 500 and then does `return err` where `err` is nil in that scope. The tx commits, the outer `err != nil` check is false, and a second 200 is written. [E: coderd/templateversions.go:L937-L944 · templateVersionsByTemplate] and [E: coderd/templateversions.go:L955 · templateVersionsByTemplate]. HTTP writes inside `InTx` closures (also at L868-L915) are an anti-pattern: a response is sent for a tx that may roll back or retry.
4. **P1 map aliasing mutates the audit "Old" template.** `groupACL: template.GroupACL` shares the map, and `delete(out.groupACL, ...)` removes the everyone group from `template` itself. `aReq.Old = template` in the handler therefore loses the entry, so the audit diff will not show the removal. The unit test compares only the resolved struct, not the input. [E: coderd/templates_meta_update.go:L102 · resolveTemplateMetaUpdate], [E: coderd/templates_meta_update.go:L168-L173 · resolveTemplateMetaUpdate], [E: coderd/templates.go:L675 · patchTemplateMeta], test gap [E: coderd/templates_meta_update_internal_test.go:L413-L419 · TestResolveTemplateMetaUpdate]. Fix: clone the map before delete.
5. **P2 create-template error path loses unique-violation handling.** `InsertTemplate` errors are wrapped with `%s` (not `%w`) and there is no `IsUniqueViolation` mapping, so a name race between the pre-check at L231 and the insert returns 500 instead of 409. The patch path does map it. [E: coderd/templates.go:L457 · postTemplateByOrganization], [E: coderd/templates.go:L231-L251 · postTemplateByOrganization], contrast [E: coderd/templates.go:L851-L863 · patchTemplateMeta]. Same `%s` wrapping at L471, L495, L511.
6. **P2 wrong or inconsistent validation field names.** `dormantTTL < 0` reports field `time_til_dormant_autodeletion_ms` (copy of the next check) [E: coderd/templates.go:L402-L407 · postTemplateByOrganization]. Patch uses `time_til_dormant_ms` and `time_til_dormant_autodelete_ms` [E: coderd/templates.go:L728-L733 · patchTemplateMeta]. Create reports `max_port_share_level` while patch reports `max_port_sharing_level` [E: coderd/templates.go:L373 · postTemplateByOrganization], [E: coderd/templates.go:L741 · patchTemplateMeta].
7. **P2 deprecation notifications use the caller's authz context.** `GetWorkspaces` runs as the requesting admin, so owners of workspaces the admin cannot see are silently skipped. Delete uses `AsSystemRestricted` for the same query. [E: coderd/templates.go:L877-L879 · notifyUsersOfTemplateDeprecation] vs [E: coderd/templates.go:L85-L87 · deleteTemplate]. Notification and admin lookups are also synchronous in the request path [E: coderd/templates.go:L124-L138 · deleteTemplate].
8. **P2 template-to-organization consistency not checked on version create.** `req.TemplateID` is loaded with `GetTemplateByID` but the template's `OrganizationID` is never compared with the route organization before `InsertTemplateVersion` links it. Relies on store authz only. Needs confirmation against middleware. [E: coderd/templateversions.go:L1513-L1529 · postTemplateVersionsByOrganization], [E: coderd/templateversions.go:L1743-L1758 · postTemplateVersionsByOrganization].
9. **P2 `err`/`file` shadowing in `postTemplateVersionsByOrganization`.** `var file`, `var err` are redeclared with `:=` inside the example branch (`tar, err :=`, `file, err :=`). It works only because `req.FileID` is re-read at L1608, but it is fragile. [E: coderd/templateversions.go:L1538-L1608 · postTemplateVersionsByOrganization]. `req.Provisioner` flows into `database.ProvisionerType(...)` unvalidated in this file [E: coderd/templateversions.go:L1681 · postTemplateVersionsByOrganization].
10. **P3 closures in `InTx` reuse the outer `err` variable** (data race free but unidiomatic and flagged by the repo's InTx guidance): [E: coderd/templates.go:L432-L436 · postTemplateByOrganization], [E: coderd/templates.go:L756-L773 · patchTemplateMeta], [E: coderd/templateversions.go:L1449-L1459 · patchActiveTemplateVersion], [E: coderd/templatebuilder_handler.go:L630-L634 · templateBuilderCreateTemplate]. A single-statement `InTx` in patchActiveTemplateVersion adds no atomicity.

### Template builder (security and robustness)

11. **P2 template builder create endpoint resolves the org before authorizing.** `GetOrganizationByID` runs first and returns a distinct 404 message ("Organization not found.") versus the generic `ResourceNotFound` used after authz, giving a small org-existence oracle; also telemetry is emitted for it. [E: coderd/templatebuilder_handler.go:L343-L364 · templateBuilderCreateTemplate]. Template name, display name, description, icon are not validated here (the classic path relies on the SDK request type) [E: coderd/templatebuilder_handler.go:L366-L371 · templateBuilderCreateTemplate].
12. **P2 request holds an HTTP worker for up to 2 minutes polling the DB and does not cancel the provisioner job on timeout.** [E: coderd/templatebuilder_handler.go:L265-L267 · templateBuilderCreateTemplate], [E: coderd/templatebuilder_handler.go:L717-L752 · waitForProvisionerJob], [E: coderd/templatebuilder_handler.go:L548-L561 · templateBuilderCreateTemplate]. Orphan unlinked template versions result on timeout or failure.
13. **P2 unbounded request surfaces.** Module list, per-module variable maps, and session `ModuleIDs`/`EventType` strings are forwarded to telemetry without a size or enum check in the handler. [E: coderd/templatebuilder_handler.go:L762-L794 · templateBuilderSession], [E: coderd/templatebuilder_handler.go:L229-L240 · templateBuilderCompose]. Tests expect 400 for a missing session ID and invalid event type, so validation must live in the SDK request type (not visible in this shard). [E: coderd/templatebuilder_handler_test.go:L346-L380 · TestTemplateBuilderSession].
14. **P2 sensitive value handled inconsistently in the catalog.** `claude-code` declares `anthropic_api_key` as `sensitive:false` and the template inlines it as `{{ .Variables.anthropic_api_key }}`, so the key is written into the generated `.tf` and tar (stored in the files table), whereas aider, amazon-q, claude-code OAuth and codex route secrets via `var.*` with `sensitive = true`. [E: coderd/templatebuilder/modules/claude-code/module.json:L28-L36 · anthropic_api_key], [E: coderd/templatebuilder/modules/claude-code/claude-code.tf.tmpl:L13 · module "claude-code"], contrast [E: coderd/templatebuilder/modules/codex/codex.tf.tmpl:L2-L7 · variable "openai_api_key"]. No secret values were found in this shard; this is a design finding only.
15. **P2 HCL injection defence is blacklist-style.** `validateStringValue` rejects `${` and `%{` and escapes `\`, `"`, `\n`, `\r`, but not tabs or other control characters, and callers pass already-quoted HCL expressions in tests (`"\"https://...\""`), so the contract of what `Variables` values mean (raw vs HCL literal) is unclear between wizard path and the compose test. [E: coderd/templatebuilder/validate.go:L54-L86 · validateStringValue, hclQuote], [E: coderd/templatebuilder_compose_test.go:L56-L58 · TestTemplateBuilderCompose]. `isSimpleJSONValue` uses `interface{}` and accepts `float64` only. [E: coderd/templatebuilder/validate.go:L104-L118 · isSimpleJSONValue].
16. **P3 `ExtractAgentResourceNames` always suffixes `[0]` for `for_each`** which is wrong for map/set keyed agents (index 0 is invalid for `for_each`). Comment and tests cover `count` only. [E: coderd/templatebuilder/render.go:L155-L159 · ExtractAgentResourceNames].
17. **P3 `ExtractModuleNames` silently returns nil on parse error**, hiding broken templates from callers. [E: coderd/templatebuilder/render.go:L198-L202 · ExtractModuleNames].
18. **P3 fixture quality.** `digitalocean-linux.tf.golden` snapshots a default `project_uuid` of `test-project_uuid` that fails the file's own 36-char validation, and the Osaka/Mumbai/Singapore/Sydney options in `aws-windows.tf.golden` reuse the Korean flag emoji (copy error in the base template); `kubernetes.tf.golden` renders `config_path = false == true ? ... : null` (template artifact). Goldens embed workspace agent tokens in user_data/env as references only (no literal secrets). [E: coderd/templatebuilder/testdata/digitalocean-linux.tf.golden:L14-L29 · variable "project_uuid"], [E: coderd/templatebuilder/testdata/aws-windows.tf.golden:L30-L48 · coder_parameter.region], [E: coderd/templatebuilder/testdata/kubernetes.tf.golden:L17 · provider "kubernetes"].
19. **P3 module catalog pins and defaults.** Modules default `agentapi_version` to `v0.10.0`, and `claude-code` `claude_code_version` default is `latest` and `codex_version` is `latest` (unpinned installs at workspace start). `q_install_url` is user-overridable (download source; SSRF-like only at workspace side). [E: coderd/templatebuilder/modules/claude-code/module.json:L56-L63 · claude_code_version], [E: coderd/templatebuilder/modules/codex/module.json:L38-L46 · codex_version], [E: coderd/templatebuilder/modules/amazon-q/module.json:L151-L159 · q_install_url]. `jetbrains` `download_base_link`/`releases_base_link` and `code-server`/`vscode-web` `offline`, `use_cached` are also operator-overridable. Template headers: module templates `aider`, `amazon-q`, `claude-code`, `codex` begin with an empty line and declare top-level `variable` blocks inside module snippets, which would collide if two such modules ever share a variable name (e.g. both declare `api_key`).

### API and Swagger drift

20. **P2 Swagger says `Response` but the handler writes a bare JSON string** on archive/unarchive. [E: coderd/templateversions.go:L1373 · setArchiveTemplateVersion] vs [E: coderd/templateversions.go:L1283 · postArchiveTemplateVersion].
21. **P2 `templateVersionByName` documents `{array} codersdk.TemplateVersion` but returns a single object.** [E: coderd/templateversions.go:L965 · templateVersionByName], [E: coderd/templateversions.go:L1019 · templateVersionByName].
22. **P2 `convertTemplateVersion` always emits a non-nil `TemplateID` pointer, producing the zero UUID for versions without a template** instead of null. [E: coderd/templateversions.go:L2001 · convertTemplateVersion].
23. **P3 status code inconsistency for unfinished import jobs:** rich-parameters returns 425, variables returns 403, dry-run create returns 425. [E: coderd/templateversions.go:L300-L304 · templateVersionRichParameters], [E: coderd/templateversions.go:L477-L481 · templateVersionVariables], [E: coderd/templateversions.go:L533-L537 · postTemplateVersionDryRun].
24. **P3 Swagger on `fetchTemplates` documents `/api/v2/templates` on a factory func**, and `templatesByOrganization` carries the org route. Create response documents 200 while handler returns 201. [E: coderd/templates.go:L181 · postTemplateByOrganization], [E: coderd/templates.go:L535 · postTemplateByOrganization]. Builder compose swagger lacks `@Failure` entries (400/404) while the handler returns both. [E: coderd/templatebuilder_handler.go:L200-L208 · templateBuilderCompose].
25. **P3 dry-run job access returns 403 for wrong job type but 404 for missing job** (existence oracle limited to UUID space). [E: coderd/templateversions.go:L790-L807 · fetchTemplateVersionDryRunJob].

### RBAC / tenant isolation observations (no confirmed bypass)

26. Builder endpoints authorize `ActionRead`/`ActionCreate` on `ResourceTemplate.AnyOrganization()`, and the create path re-authorizes `InOrg`. Session telemetry requires `ActionCreate` (template admin). [E: coderd/templatebuilder_handler.go:L50, L148, L212, L361, L768 · Authorize calls]. No compose test covers a non-admin member (only the session test does). [E: coderd/templatebuilder_handler_test.go:L405-L423 · MemberCannotSubmit].
27. Dry-run create/cancel/read gate on workspace-in-org RBAC, with a version/job binding check. Good. [E: coderd/templateversions.go:L514-L518, L726-L730, L809-L829 · dry-run handlers].
28. `templateVersionExternalAuth` escalates to `AsExternalAuthCoordinator` only after a create-workspace-for-owner authz check. [E: coderd/templateversions.go:L359-L366 · templateVersionExternalAuth].
29. `dynamicTemplateVersionTags` evaluates user-supplied Terraform via `preview.Preview` in the coderd process from an in-memory tar/zip; there is no size cap visible in this file and a TODO notes non-string TFVars are coerced to string. [E: coderd/templateversions.go:L1826-L1861 · dynamicTemplateVersionTags], [E: coderd/templateversions.go:L1847-L1852 · dynamicTemplateVersionTags]. The classic path extracts the archive to `CacheDir` temp dir. [E: coderd/templateversions.go:L1890-L1904 · classicTemplateVersionTags].

### Tests and gaps

30. **P3 test gaps for the builder create path:** no success path, no timeout/cancel/provisioner-failure (network/auth classification) end-to-end, no cross-org or non-admin create test, no test for the 409 inside-tx race (finding 1). [E: coderd/templatebuilder_handler_test.go:L426-L523 · TestTemplateBuilderCreateTemplateFailureTelemetry].
31. **P3 stale comments in patch tests** describe a 304 Not Modified path ("surfaced as an error by the SDK") that the handler no longer implements; assertions use `NoError`. [E: coderd/templates_test.go:L1830-L1835 · TestPatchTemplateMeta], [E: coderd/templates_test.go:L1969-L1971 · TestPatchTemplateMeta], handler returns 200 always [E: coderd/templates.go:L873 · patchTemplateMeta].
32. **P3 `time.Sleep` used to force `updatedAt` ordering** (against repo testing guidance) and a non-parallel subtest group. [E: coderd/templates_test.go:L1016 · TestPatchTemplateMeta], [E: coderd/templates_test.go:L512-L513 · TestPostTemplateByOrganization]. `TestTemplateMetrics` is skipped for flakiness. [E: coderd/templates_test.go:L2252 · TestTemplateMetrics].
33. **P3 no tests visible in this shard for** `postArchiveTemplateVersions`, `patchActiveTemplateVersion`, dry-run endpoints, deprecation notifications, and `templateVersionsByTemplate` double-write (these may live in `templateversions_test.go`, another shard).
34. Positive: `TestTemplatesListSingleAuthorizePrepare` guards against redundant partial evaluation [E: coderd/templates_test.go:L46-L72 · TestTemplatesListSingleAuthorizePrepare]; `TestResolveTemplateMetaUpdate` table covers nil-vs-zero semantics per field [E: coderd/templates_meta_update_internal_test.go:L100-L476 · TestResolveTemplateMetaUpdate]; golden snapshots cover all ten bases [E: coderd/templatebuilder/render_test.go:L425-L467 · TestBaseTemplateSnapshot].

## File by file

| Path | Policy | Lines | Lines Read | Purpose & Key Symbols |
|---|---|---|---|---|
| coderd/templatebuilder/errors_test.go | TEST | 311 | 311 | Tests `ClassifyProvisionerError` and `ClassifyProvisionerErrorCategory`: network beats auth, 20 line log cap with truncation marker, message and telemetry category agree |
| coderd/templatebuilder/modules/aider/aider.tf.tmpl | UI_TEXT | 32 | 32 | Module snippet for Aider; declares sensitive `api_key` variable and wires `{{ .Variables.* }}` |
| coderd/templatebuilder/modules/aider/module.json | CONFIG | 193 | 193 | Manifest for aider 2.0.1, linux only, `model` required, `agent_id` computed |
| coderd/templatebuilder/modules/amazon-q/amazon-q.tf.tmpl | UI_TEXT | 33 | 33 | Amazon Q snippet; sensitive `auth_tarball` variable passed via `var.` |
| coderd/templatebuilder/modules/amazon-q/module.json | CONFIG | 205 | 205 | Manifest amazon-q 3.0.1; `workdir` required; `q_install_url` default AWS release host; long default MCP instruction prompt |
| coderd/templatebuilder/modules/antigravity/antigravity.tf.tmpl | UI_TEXT | 9 | 9 | Antigravity IDE button snippet (folder, mcp, open_recent) |
| coderd/templatebuilder/modules/antigravity/module.json | CONFIG | 56 | 56 | Manifest antigravity 1.0.1 with explicit `namespace` coder |
| coderd/templatebuilder/modules/claude-code/claude-code.tf.tmpl | UI_TEXT | 26 | 26 | Claude Code snippet; OAuth token via sensitive var but `anthropic_api_key` inlined (finding 14) |
| coderd/templatebuilder/modules/claude-code/module.json | CONFIG | 143 | 143 | Manifest claude-code 5.2.0; `anthropic_api_key` marked non-sensitive; `claude_code_version` default latest |
| coderd/templatebuilder/modules/code-server/code-server.tf.tmpl | UI_TEXT | 17 | 17 | code-server snippet with 12 variables incl. `offline`, `use_cached` |
| coderd/templatebuilder/modules/code-server/module.json | CONFIG | 128 | 128 | Manifest code-server 1.5.0; `conflicts_with` vscode-web; port 13337 |
| coderd/templatebuilder/modules/codex/codex.tf.tmpl | UI_TEXT | 24 | 24 | Codex CLI snippet from `coder-labs` namespace; sensitive `openai_api_key` var |
| coderd/templatebuilder/modules/codex/module.json | CONFIG | 126 | 126 | Manifest codex 5.3.0 namespace coder-labs; `base_config_toml` description documents default config |
| coderd/templatebuilder/modules/cursor/cursor.tf.tmpl | UI_TEXT | 9 | 9 | Cursor IDE snippet (folder, mcp, open_recent) |
| coderd/templatebuilder/modules/cursor/module.json | CONFIG | 54 | 54 | Manifest cursor 1.4.1 |
| coderd/templatebuilder/modules/dotfiles/dotfiles.tf.tmpl | UI_TEXT | 14 | 14 | Dotfiles module snippet; `post_clone_script` free-form shell |
| coderd/templatebuilder/modules/dotfiles/module.json | CONFIG | 94 | 94 | Manifest dotfiles 1.4.2 category Utility |
| coderd/templatebuilder/modules/filebrowser/filebrowser.tf.tmpl | UI_TEXT | 10 | 10 | Filebrowser snippet (agent_name, database_path, folder, port) |
| coderd/templatebuilder/modules/filebrowser/module.json | CONFIG | 61 | 61 | Manifest filebrowser 1.1.5; port default 13339 |
| coderd/templatebuilder/modules/git-clone/git-clone.tf.tmpl | UI_TEXT | 12 | 12 | git-clone snippet; also bundled by quickstart base so excluded from list |
| coderd/templatebuilder/modules/git-clone/module.json | CONFIG | 77 | 77 | Manifest git-clone 2.0.1; `url` required |
| coderd/templatebuilder/modules/git-commit-signing/git-commit-signing.tf.tmpl | UI_TEXT | 6 | 6 | Minimal snippet, only agent wiring |
| coderd/templatebuilder/modules/git-commit-signing/module.json | CONFIG | 26 | 26 | Manifest git-commit-signing 1.0.32 |
| coderd/templatebuilder/modules/git-config/git-config.tf.tmpl | UI_TEXT | 8 | 8 | git-config snippet (allow_email_change, allow_username_change) |
| coderd/templatebuilder/modules/git-config/module.json | CONFIG | 44 | 44 | Manifest git-config 1.0.33 |
| coderd/templatebuilder/modules/jetbrains/jetbrains.tf.tmpl | UI_TEXT | 13 | 13 | JetBrains Toolbox snippet incl. download and releases base links |
| coderd/templatebuilder/modules/jetbrains/module.json | CONFIG | 88 | 88 | Manifest jetbrains 1.4.0; `folder` required |
| coderd/templatebuilder/modules/jupyterlab/jupyterlab.tf.tmpl | UI_TEXT | 8 | 8 | JupyterLab snippet (config JSON string, port) |
| coderd/templatebuilder/modules/jupyterlab/module.json | CONFIG | 45 | 45 | Manifest jupyterlab 1.2.2; port 19999 |
| coderd/templatebuilder/modules/kasmvnc/kasmvnc.tf.tmpl | UI_TEXT | 9 | 9 | KasmVNC snippet |
| coderd/templatebuilder/modules/kasmvnc/module.json | CONFIG | 54 | 54 | Manifest kasmvnc 1.3.0 namespace coder; `desktop_environment` required |
| coderd/templatebuilder/modules/kiro/kiro.tf.tmpl | UI_TEXT | 9 | 9 | Kiro IDE snippet |
| coderd/templatebuilder/modules/kiro/module.json | CONFIG | 55 | 55 | Manifest kiro 1.2.1 |
| coderd/templatebuilder/modules/personalize/module.json | CONFIG | 35 | 35 | Manifest personalize 1.0.32; `path` default ~/personalize |
| coderd/templatebuilder/modules/personalize/personalize.tf.tmpl | UI_TEXT | 7 | 7 | Personalize snippet |
| coderd/templatebuilder/modules/vscode-desktop/module.json | CONFIG | 44 | 44 | Manifest vscode-desktop 1.2.1 |
| coderd/templatebuilder/modules/vscode-desktop/vscode-desktop.tf.tmpl | UI_TEXT | 8 | 8 | VS Code Desktop snippet |
| coderd/templatebuilder/modules/vscode-web/module.json | CONFIG | 137 | 137 | Manifest vscode-web 1.5.0; conflicts_with code-server; `accept_license` flag |
| coderd/templatebuilder/modules/vscode-web/vscode-web.tf.tmpl | UI_TEXT | 18 | 18 | VS Code Web snippet |
| coderd/templatebuilder/modules/windsurf/module.json | CONFIG | 54 | 54 | Manifest windsurf 1.3.1 |
| coderd/templatebuilder/modules/windsurf/windsurf.tf.tmpl | UI_TEXT | 9 | 9 | Windsurf snippet |
| coderd/templatebuilder/modules/zed/module.json | CONFIG | 54 | 54 | Manifest zed 1.1.4; `settings` JSON string |
| coderd/templatebuilder/modules/zed/zed.tf.tmpl | UI_TEXT | 9 | 9 | Zed snippet |
| coderd/templatebuilder/prerequisites.go | SOURCE | 45 | 45 | `ExtractPrerequisites`, `StripPrerequisitesMarkers`, marker regexp for README prerequisites section |
| coderd/templatebuilder/prerequisites_test.go | TEST | 142 | 142 | Table tests for marker extraction and stripping edge cases |
| coderd/templatebuilder/render.go | SOURCE | 210 | 210 | `RenderBaseTemplate`, `RenderModuleTemplate` (`missingkey=error`), `parseRenderedHCL`, `ExtractAgentResourceNames`, `ExtractAgentResourceName`, `ExtractModuleNames`, `DefaultRegistryBase` |
| coderd/templatebuilder/render_test.go | TEST | 468 | 468 | Render, agent extraction, module name extraction, all-bases and golden snapshot tests with `-update` flag |
| coderd/templatebuilder/testdata/aws-linux.tf.golden | DATA_FIXTURE | 264 | 264 | Golden render of aws-linux base (agent `dev` with count, cloud-init) |
| coderd/templatebuilder/testdata/aws-windows.tf.golden | DATA_FIXTURE | 214 | 214 | Golden render of aws-windows base; emoji icon copy errors |
| coderd/templatebuilder/testdata/azure-linux.tf.golden | DATA_FIXTURE | 293 | 293 | Golden render of azure-linux base using azure-region module |
| coderd/templatebuilder/testdata/digitalocean-linux.tf.golden | DATA_FIXTURE | 328 | 328 | Golden render of digitalocean-linux base; default project UUID fails own validation |
| coderd/templatebuilder/testdata/docker.tf.golden | DATA_FIXTURE | 188 | 188 | Golden render of docker base with default image and agent token env |
| coderd/templatebuilder/testdata/gcp-linux.tf.golden | DATA_FIXTURE | 153 | 153 | Golden render of gcp-linux base (gcp-region module, startup script creates sudo user) |
| coderd/templatebuilder/testdata/gcp-windows.tf.golden | DATA_FIXTURE | 97 | 97 | Golden render of gcp-windows base |
| coderd/templatebuilder/testdata/kubernetes.tf.golden | DATA_FIXTURE | 304 | 304 | Golden render of kubernetes base; `config_path = false == true ? ...` artifact |
| coderd/templatebuilder/testdata/quickstart.tf.golden | DATA_FIXTURE | 262 | 262 | Golden render of quickstart base with presets, `coder_script`, bundled git-clone module |
| coderd/templatebuilder/testdata/scratch.tf.golden | DATA_FIXTURE | 40 | 40 | Golden render of minimal scratch base |
| coderd/templatebuilder/validate.go | SOURCE | 118 | 118 | `validateVariableValue`, `toHCLLiteral`, `hclQuote`, `validateStringValue` (4096 byte cap, rejects `${` and `%{`), number and bool validators, `isSimpleJSONValue` |
| coderd/templatebuilder/validate_internal_test.go | TEST | 169 | 169 | Internal table tests for the validators and `isSimpleJSONValue` |
| coderd/templatebuilder_compose_test.go | TEST | 202 | 202 | HTTP tests for compose endpoint (base only, modules, agent name, unknown ids, disabled 404) and `extractTarFiles` helper |
| coderd/templatebuilder_handler.go | SOURCE | 794 | 794 | `templateBuilderBases`, `templateBuilderModules`, `templateBuilderCompose`, `templateBuilderCreateTemplate` (tar to file, import job, wait, create template), `waitForProvisionerJob`, `templateBuilderSession`, failure telemetry helpers |
| coderd/templatebuilder_handler_test.go | TEST | 538 | 538 | Tests for bases, modules, session endpoint (member 404) and create-template failure telemetry |
| coderd/templates.go | SOURCE | 1079 | 1079 | Template CRUD handlers: `template`, `deleteTemplate`, `postTemplateByOrganization`, `fetchTemplates`, `patchTemplateMeta`, deprecation and deletion notifications, `convertTemplate`, `findTemplateAdmins` |
| coderd/templates_meta_update.go | SOURCE | 185 | 185 | `templateMetaUpdate` struct and `resolveTemplateMetaUpdate` (nil falls back to existing values, group ACL mutation bug) |
| coderd/templates_meta_update_internal_test.go | TEST | 567 | 567 | Table test for `resolveTemplateMetaUpdate`, schedule fallback and module-cache-by-deployment tests |
| coderd/templates_test.go | TEST | 2538 | 2538 | Integration tests for template create, list, patch, delete, notifications, filters, authorize-prepare guard |
| coderd/templateversions.go | SOURCE | 2059 | 2059 | Template version handlers: get/patch/cancel, parameters, external auth, variables, dry-run lifecycle, listing, archive, active version, create (example or file), dynamic and classic tag parsing, `convertTemplateVersion` |

## Totals

Files: 67. Lines: 13631. Lines read: 13631.
