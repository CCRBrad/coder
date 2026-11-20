# A3 Deep Read Notes: `cli` (Shard 5 of 7)

- **Repository:** `coder/coder` (`9839406ff7c97859434761d2a356d7b07183502d`)
- **Module:** `cli`
- **Shard:** `part05of07` (90 FULL files, 14,772 lines read / 14,772 lines total)

## Shard Summary

Shard 5 of `cli` covers six command families plus telemetry schema and 48 golden test fixtures:

1. **Workspace lifecycle & diagnostics (`start`, `stop`, `stat`, `state`, `ssh_windows.go`, `ssh_test.go`):**
   - `coder start` handles dormant activation, failed-start cleanup (auto-running a stop build before retrying), `--template-version` resolution (name-first with UUID fallback and cross-template ownership checks), automatic updates, and 403 fallback to active template version `[E: cli/start.go:19-294 · start]`.
   - `coder stop` prompts for confirmation, checks pending jobs, resolves `--template-version`, and submits a stop build `[E: cli/stop.go:15-106 · stop]`.
   - `coder stat` (and `cpu`, `mem`, `disk` subcommands) reads host/container resource metrics via `clistat` on a read-only `afero` OS filesystem with table/text/JSON output `[E: cli/stat.go:29-292 · stat]`.
   - `coder state pull` / `push` manages raw Terraform provisioner state by latest or `-b/--build` number, supporting stdin (`-`), `0o600` file writes, and `-n/--no-build` in-place state migration `[E: cli/state.go:14-161 · state]`.
   - `cli/ssh_windows.go` implements Windows window-size polling and GPG extra-socket TCP+cookie forwarding `[E: cli/ssh_windows.go:19-105 · listenWindowSize, forwardGPGAgent]`, while `cli/ssh_test.go` exercises SSH shell, stdio proxy, deterministic host keys, network info files, signal cleanup, SSH/GPG/container forwarding, Coder Connect dialing, one-shot command mode, usage tracking, and shell completion `[E: cli/ssh_test.go:82-2760 · TestSSH]`.

2. **Support bundle collection (`support.go`, `support_internal_test.go`, `support_test.go`):**
   - `coder support bundle` collects deployment config/health/stats/entitlements/licenses/prometheus, network diagnostics, workspace/template artifacts, agent logs/diagnostics, optional remote `--workspace-file` globs (with path-traversal validation and a 110 MiB unpacking budget), and optional `--pprof` profiles into a zip archive `[E: cli/support.go:81-743 · supportBundle, writeBundle, writeWorkspaceFilesArchive]`.

3. **Agent unit dependency synchronization (`sync*.go`, `sync_test.go`):**
   - `coder exp sync` (`ping`, `start`, `want`, `complete`, `status`, `list`) connects to the local workspace agent Unix/named-pipe socket (`--socket-path` / `CODER_AGENT_SOCKET_PATH`) to coordinate startup script ordering `[E: cli/sync.go:7-36 · syncCommand]`.

4. **Template management (`templates.go`, `templatecreate.go`, `templatedelete.go`, `templateedit.go`, `templateinit.go`, `templatelist.go`, `templatepresets.go`, `templatepull.go`, `templatepush.go`, `templateversionarchive.go`, `templateversions.go`):**
   - `coder templates` groups `push` (create or update with README.md front matter, tfvars discovery, interactive missing-variable prompting, provisioner tag inheritance, and tar/stdin upload), `edit` (metadata & licensed scheduling flags), `init` (bundled example extraction), `list`/`ls`, `delete`, `pull` (extract or stream `--tar`/`--zip`), `archive` (bulk unused/failed versions), `versions` (`list`, `archive`, `unarchive`, `promote`), `presets list`, and deprecated `create` `[E: cli/templates.go:15-44 · templates]`.

5. **CLI telemetry types & golden fixtures (`cli/telemetry/telemetry.go`, `cli/testdata/**`):**
   - `cli/telemetry/telemetry.go` defines JSON structs `Option` and `Invocation` for CLI invocation telemetry `[E: cli/telemetry/telemetry.go:5-15 · Option, Invocation]`.
   - 48 golden files lock CLI help output (`coder --help`, `agent`, `autoupdate`, `completion`, `config-ssh`, `create`, `delete`, `dotfiles`, `exp sync*`), error rendering (`exp example-error`), devcontainer tables, provisioner tables, and `exp sync` outputs.

## Findings: Bugs, Security, UX, and Discrepancies

### High / Functional Bugs

1. **`coder start` drops build creation when confirming a pending workspace start:** In `cli/start.go:71-88 · start`, when `workspace.LatestBuild.Status == codersdk.WorkspaceStatusPending` and the user answers yes to `"Enqueue another start?"`, the `case` finishes without calling `startWorkspace(...)` or assigning `build`. Execution then calls `cliui.WorkspaceBuild(inv.Context(), inv.Stdout, client, build.ID)` at `cli/start.go:143 · start` with zero `uuid.Nil` (or prints a false no-wait success message at `cli/start.go:138-140 · start`).
2. **`coder templates edit` resets `DisableEveryoneGroupAccess` to `false` when `--private` is omitted:** `cli/templateedit.go:180-183,209 · templateEdit` initializes `var disableEveryoneGroup bool` (default `false`), only updates it if `userSetOption(inv, "private")`, and unconditionally sends `DisableEveryoneGroupAccess: &disableEveryoneGroup` in `UpdateTemplateMeta`. Editing any unrelated field on a private template sends `&false` unless server logic ignores it. A `TODO(Emyrk)` at `cli/templateedit.go:210-213 · templateEdit` already flags replacing the fetch-and-resend pattern with partial pointer updates.
3. **`coder templates push --always-prompt` is a no-op and dead code remains in `createValidTemplateVersion`:** `args.ReuseParameters = !alwaysPrompt` is set at `cli/templatepush.go:198 · templatePush`, but `args.ReuseParameters` is never read anywhere in `createValidTemplateVersion` or `handleMissingTemplateVariables` `[E: cli/templatepush.go:494-667 · createValidTemplateVersion]`. Similarly, `if !codersdk.JobIsMissingParameterErrorCode(jobErr.Code) { return nil, err }` at `cli/templatepush.go:537-541 · createValidTemplateVersion` immediately precedes an identical `return nil, err`.
4. **`coder support bundle` leaks output file handle and discards `--verbose` sink on `clientLog`:**
   - `w, err := os.Create(outputPath)` is never closed (`defer w.Close()` is missing; `zwr.Close()` does not close the underlying `*os.File`), which can hold the file open on Windows or fail to flush/report close errors `[E: cli/support.go:249-255 · supportBundle]`.
   - `clientLog.AppendSinks(sloghuman.Sink(inv.Stderr))` discards the returned `slog.Logger` value instead of reassigning `clientLog = ...`, so `--verbose` never streams SDK support collection logs to stderr (compare `cliLog = cliLog.AppendSinks(...)` on line 104) `[E: cli/support.go:103-105,256-259 · supportBundle]`.
5. **Windows GPG forwarding leaks the extra-socket file descriptor:** `f, err := os.Open(localSocket)` in `cli/ssh_windows.go:51-55 · forwardGPGAgent` never calls `f.Close()`, leaking the file handle on every `--forward-gpg` SSH connection on Windows.
6. **`coder stop --reason` is accepted as a flag but ignored:** `stop()` appends `bflags.cliOptions()` (which registers `--reason` and `--provisioner-log-debug`), yet `stopWorkspace` only copies `bflags.provisionerLogDebug` and omits `bflags.reason` from `CreateWorkspaceBuildRequest` (unlike `buildWorkspaceStartRequest` in `cli/start.go:221-223`) `[E: cli/stop.go:78,83-106 · stop, stopWorkspace]`. Additionally, line 84 warns `"The workspace is already stopping!"` for any pending job without checking if `Transition == WorkspaceTransitionStop` `[E: cli/stop.go:84-88 · stopWorkspace]`.
7. **`coder templates push` treats non-SDK errors on `TemplateByName` as "template does not exist":** `cli/templatepush.go:82-90 · templatePush` only returns `err` when `errors.As(err, &apiError) && apiError.StatusCode() != http.StatusNotFound`. Network failures, timeouts, or canceled contexts fall through and set `createTemplate = true`.
8. **`coder stat` measures `ContainerCPU()` twice in containerized environments:** `stat()` runs `st.ContainerCPU()` concurrently in a goroutine at `cli/stat.go:68-80 · stat`, then synchronously calls `st.ContainerCPU()` a second time at `cli/stat.go:107-113 · stat`, overwriting `sr.ContainerCPU` and doubling the CPU sampling latency.

### Security, Privacy & Validation Findings

9. **SEC/Privacy - `support bundle` records full `os.Args` in `cli_logs.txt`:** `cli/support.go:129 · supportBundle` logs `strings.Join(os.Args, " ")` into `cliLogBuf` which is written into `cli_logs.txt` inside the support bundle zip `[E: cli/support.go:283,557 · supportBundle, writeBundle]`. If an operator invokes `coder --token <secret> support bundle`, the session token is embedded verbatim in `cli_logs.txt` (even though `coder --help` recommends `CODER_SESSION_TOKEN` `[E: cli/testdata/coder_--help.golden:128-130 · coder_--help.golden]`).
10. **Strong security controls verified in this shard:**
    - `safeWorkspaceFilesArchiveEntryName` and `writeWorkspaceFilesArchive` defend against zip-slip/tar-slip (rejecting backslashes, non-regular entries, `..`, paths outside `manifest.json` or `files/`), bound reads via `io.CopyN`, and cap total unpacked workspace files at 110 MiB `[E: cli/support.go:591-672 · writeWorkspaceFilesArchive, safeWorkspaceFilesArchiveEntryName]`.
    - `resolveTemplateVersionID` rejects `.` / `..`, escapes URL path segments via `url.PathEscape`, and enforces `version.TemplateID == templateID` to prevent cross-template version ID injection `[E: cli/start.go:256-289 · resolveTemplateVersionID]`.
    - `statePull` writes pulled Terraform state files with owner-only `0o600` permissions `[E: cli/state.go:70 · statePull]`.
    - `TestSupportBundle` verifies that seeded secret deployment options and agent `SECRET_VALUE` environment variables do not appear anywhere in the generated zip `[E: cli/support_test.go:55-89,391-392 · TestSupportBundle, assertBundleContents]`.
    - `cli/ssh_test.go:1906-1958 · TestSSH_ForwardGPG` contains an expired PGP **public** key block (`7BDFBA0CC7F5A96537C806C427BC6335EB5117F1`) for testing GPG ownertrust syncing; no private keys or real secrets are present in this shard.

### UX, Flag, and Test Discrepancies

11. **Sensitive template variable prompting with redacted default:** In `cli/templatepush.go:631,733-745 · handleMissingTemplateVariables, promptForStringVariable, createVariableValidator`, sensitive variables with `DefaultValue == "*redacted*"` are prompted with `Default: "*redacted*"`, and `createVariableValidator` permits empty input because `variable.DefaultValue != ""`, potentially submitting the literal `"*redacted*"`.
12. **Stale/inconsistent CLI UX across `templates` commands:**
    - `coder templates edit` blocks `--autostart-requirement-weekdays all` on AGPL/unentitled deployments even though `"all"` unsets the requirement (unlike `--autostop-requirement-weekdays none`, which is exempted) `[E: cli/templateedit.go:53-62 · templateEdit]`.
    - Both `templatecreate.go:62` and `templateedit.go:73` reference obsolete flag names `--inactivity-ttl` / `--inactivityTTL` instead of `--dormancy-threshold` / `--dormancy-auto-deletion`.
    - `coder templates presets list --output=json` writes plain text `"No presets found..."` to stdout instead of `[]` when zero presets exist `[E: cli/templatepresets.go:106-112 · templatePresetsList]`.
    - `coder templates list` help text says "for the organization" but does not attach `--org` and queries all organizations `[E: cli/templatelist.go:21-28 · templateList]`.
    - `coder templates push` hardcodes `"from README.md front matter"` in info logs even when `--display-name` / `--icon` came from CLI flags `[E: cli/templatepush.go:234-248 · templatePush]`, and `prettyDirectoryPath` matches `strings.HasPrefix(prettyDir, homeDir)` without a separator boundary `[E: cli/templatepush.go:598-601 · prettyDirectoryPath]`.
    - `coder templates edit` and `coder templates versions archive/unarchive` register unused `-y/--yes` (`cliui.SkipPromptOption`) flags despite never prompting `[E: cli/templateedit.go:337 · templateEdit]`, `[E: cli/templateversionarchive.go:39 · setArchiveTemplateVersion]`.
    - `coder templates push` silently switches to reading a tar stream from stdin whenever stdin is not a TTY and `--directory` was not explicitly passed, which can surprise CI scripts expecting `.` to be uploaded `[E: cli/templatepush.go:385 · templateUploadFlags.stdin]`.
13. **Test coverage defects:**
    - `TestTemplatePull_LatestStdout` passes `"latest"` as a positional destination argument instead of `--version latest` and asserts against `source1` (active version), so `--version latest` is not actually tested `[E: cli/templatepull_test.go:209-230 · TestTemplatePull_LatestStdout]`.
    - `assertBundleContents` in `cli/support_test.go:407-431` checks `require.NotNil` on non-pointer structs (`Entitlements`, `DeploymentStats`, `Workspace` instead of `[]Workspace`), and line 414 passes `f` (`*zip.File`) instead of `v` as the first argument to `require.NotEmpty`.

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `cli/ssh_test.go` | 2789 | 2789 | TEST | FULL | Comprehensive integration tests for `coder ssh` covering session IDs, workspace name formats, autostart/conflict/auto-update, timeouts, stop exit, deterministic host keys, network info, stdio proxy, signal handling, SSH/GPG/TCP/Unix forwarding, containers, Coder Connect, one-shot commands, usage tracking, and completions. |
| `cli/ssh_windows.go` | 105 | 105 | SOURCE | FULL | Windows-specific SSH helpers: 1s ticker window-size poller (`listenWindowSize`) and GPG extra-socket TCP+16-byte-cookie remote forwarder (`forwardGPGAgent`, missing `f.Close()`). |
| `cli/start.go` | 294 | 294 | SOURCE | FULL | `coder start` command, parameter/build request builder (`buildWorkspaceStartRequest`), dormancy activation (`startWorkspace`), failed-start cleanup, 403 active-version fallback, and `resolveTemplateVersionID`; bug when confirming pending start leaves `build` zero-valued. |
| `cli/start_test.go` | 669 | 669 | TEST | FULL | Tests for `coder start` covering ephemeral/immutable/mutable parameters, `--use-parameter-defaults`, auto-update on start/restart, already-running/starting states, `--no-wait`, `--reason`, and failed-start cleanup stop. |
| `cli/stat.go` | 292 | 292 | SOURCE | FULL | `coder stat` and `cpu`/`mem`/`disk` subcommands using `clistat` on read-only OS FS with table/text/JSON output; redundantly calls `ContainerCPU()` twice in containerized environments. |
| `cli/stat_test.go` | 185 | 185 | TEST | FULL | Smoke and JSON/table/text formatting tests for `coder stat`, `stat cpu`, `stat mem`, and `stat disk` (including positional path arg error handling). |
| `cli/state.go` | 161 | 161 | SOURCE | FULL | `coder state pull` (stdout or `0o600` file, latest or `-b/--build`) and `coder state push` (file or stdin `-`, optional `-n/--no-build` direct state update vs new build). |
| `cli/state_test.go` | 207 | 207 | TEST | FULL | Integration tests for `state pull` (file, stdout, other user's build) and `state push` (file, stdin, other user's build, `--no-build` without creating a new build). |
| `cli/stop.go` | 106 | 106 | SOURCE | FULL | `coder stop` command with confirmation prompt, `--template-version` resolution, pending-job warning, and `stopWorkspace`; ignores `--reason` from `buildFlags` and warns "already stopping" for any pending job. |
| `cli/support.go` | 783 | 783 | SOURCE | FULL | `coder support bundle` command: confirmation prompt, rate-limit bypass for owners, env workspace inference, org/template resolution, zip bundle serialization, safe tar unpacking (`writeWorkspaceFilesArchive` with 110 MiB cap), and pprof/log/license formatting; missing `w.Close()`, discarded `clientLog.AppendSinks`, and raw `os.Args` logging. |
| `cli/support_internal_test.go` | 124 | 124 | TEST | FULL | Unit tests for `safeWorkspaceFilesArchiveEntryName` path traversal/backslash rejection and `writeWorkspaceFilesArchive` unpacking, budget enforcement, and malformed tar resilience. |
| `cli/support_test.go` | 691 | 691 | TEST | FULL | Integration tests for `coder support bundle` covering agents, rotated logs, no-workspace, env ID/name inference, member role, fake-server non-panic across HTTP status codes, secret redaction, and `--workspace-file` glob collection. |
| `cli/sync.go` | 36 | 36 | SOURCE | FULL | `coder exp sync` parent command defining shared `--socket-path` (`CODER_AGENT_SOCKET_PATH`) flag and registering `ping`, `start`, `want`, `complete`, `status`, and `list` children. |
| `cli/sync_complete.go` | 47 | 47 | SOURCE | FULL | `coder exp sync complete <unit>` command connecting to `agentsocket` and signaling unit completion. |
| `cli/sync_list.go` | 67 | 67 | SOURCE | FULL | `coder exp sync list` command querying registered units over `agentsocket` and rendering table (`unit`, `status`, `ready`) or JSON output. |
| `cli/sync_ping.go` | 42 | 42 | SOURCE | FULL | `coder exp sync ping` command verifying connectivity to the local workspace agent socket. |
| `cli/sync_start.go` | 124 | 124 | SOURCE | FULL | `coder exp sync start <unit>` command polling `SyncReady` every 1s up to `--timeout` (default 5m) until dependencies are satisfied, then calling `SyncStart`. |
| `cli/sync_status.go` | 87 | 87 | SOURCE | FULL | `coder exp sync status <unit>` command displaying unit state, readiness, and dependency table or JSON output via `agentsocket`. |
| `cli/sync_test.go` | 306 | 306 | TEST | FULL | Golden and behavioral tests for `coder exp sync` (`ping`, `start`, `want`, `complete`, `status`, `list`) against a real local `agentsocket` server. |
| `cli/sync_want.go` | 52 | 52 | SOURCE | FULL | `coder exp sync want <unit> <depends-on>...` command registering one or more unit dependencies on the local agent socket. |
| `cli/telemetry/telemetry.go` | 15 | 15 | SOURCE | FULL | Defines JSON telemetry structs `Option` (`name`, `value_source`) and `Invocation` (`command`, `options`, `invoked_at`). |
| `cli/templatecreate.go` | 258 | 258 | SOURCE | FULL | Deprecated `coder templates create` command with entitlement checks, lockfile check, tfvars discovery, variable parsing, template version creation, and template creation; stale `--inactivity-ttl` error text. |
| `cli/templatecreate_test.go` | 372 | 372 | TEST | FULL | Tests for `templates create` covering interactive upload, `--agents-allowed`, missing/ignored lockfile, stdin tar, recreate after delete, variables file/flag, and AGPL entitlement errors. |
| `cli/templatedelete.go` | 86 | 86 | SOURCE | FULL | `coder templates delete [name...]` command supporting multi-name deletion or interactive org template selector with confirmation prompt defaulting to No. |
| `cli/templatedelete_test.go` | 150 | 150 | TEST | FULL | Tests for `templates delete` covering single prompted deletion, multiple with `--yes`, multiple prompted, and interactive selector. |
| `cli/templateedit.go` | 342 | 342 | SOURCE | FULL | `coder templates edit <template>` command updating template metadata and licensed scheduling/access-control settings; bug sends `&false` for `DisableEveryoneGroupAccess` when `--private` is omitted, blocks `--autostart-requirement-weekdays all` on AGPL, and registers unused `--yes`. |
| `cli/templateedit_test.go` | 950 | 950 | TEST | FULL | Integration tests for `templates edit` covering metadata updates, `--agents-allowed`, invalid display name, clearing fields, autostop/autostart requirements and user scheduling across AGPL/unentitled/entitled proxies, `--require-active-version`, and defaults preservation. |
| `cli/templateinit.go` | 141 | 141 | SOURCE | FULL | `coder templates init [directory]` command listing bundled examples, prompting selection if `--id` omitted, and untarring the chosen example into target directory. |
| `cli/templateinit_test.go` | 44 | 44 | TEST | FULL | Tests for `templates init` covering default extraction, `--id docker`, and invalid ID rejection. |
| `cli/templatelist.go` | 52 | 52 | SOURCE | FULL | `coder templates list` (`ls`) command listing templates across organizations in table or JSON format; lacks `--org` option despite Short description mentioning organization. |
| `cli/templatelist_test.go` | 111 | 111 | TEST | FULL | Tests for `templates list` verifying alphabetical table listing, JSON array output, and empty-state prompt on stderr. |
| `cli/templatepresets.go` | 184 | 184 | SOURCE | FULL | `coder templates presets` (`preset`) and `list <template>` commands displaying active or `--template-version` presets in table/JSON; prints plain text to stdout on empty presets even in JSON mode. |
| `cli/templatepresets_test.go` | 297 | 297 | TEST | FULL | Tests for `templates presets list` covering empty presets, active version presets, specific `--template-version`, and JSON serialization. |
| `cli/templatepull.go` | 196 | 196 | SOURCE | FULL | `coder templates pull <name> [destination]` command downloading active/latest/named version as extracted directory (prompting if non-empty) or streaming `--tar`/`--zip` to stdout. |
| `cli/templatepull_test.go` | 430 | 430 | TEST | FULL | Tests for `templates pull` covering missing name, tar/zip stdout, old-active warning, specified `--version`, directory extraction paths, and non-empty directory conflict; `TestTemplatePull_LatestStdout` mistakenly passes `"latest"` as destination arg instead of `--version latest`. |
| `cli/templatepush.go` | 785 | 785 | SOURCE | FULL | `coder templates push [template]` command, `templateUploadFlags`, README.md front matter parsing, provisioner tag reuse/clearing, `createValidTemplateVersion`, and interactive missing-variable prompting; `--always-prompt` (`ReuseParameters`) is unused, non-SDK errors trigger create path, and sensitive `"*redacted*"` default leaks into prompt validation. |
| `cli/templatepush_test.go` | 1615 | 1615 | TEST | FULL | Integration tests for `templates push` covering create/update, README front matter, CLI overrides, message warnings, lockfile checks, `--activate=false`, working-dir inference, stdin tar, provisioner tags, tfvars/flags/interactive variable prompting, and validation. |
| `cli/templates.go` | 114 | 114 | SOURCE | FULL | `coder templates` (`template`) root subcommand wiring 10 child commands, interactive `selectTemplate` helper, and `templateTableRow` / `templatesToRows` formatter conversion. |
| `cli/templateversionarchive.go` | 188 | 188 | SOURCE | FULL | `coder templates versions archive` / `unarchive` (`setArchiveTemplateVersion`, unused `--yes`) and `coder templates archive` (`archiveTemplateVersions` with `--all` and `--verbose` JSON dump). |
| `cli/templateversionarchive_test.go` | 109 | 109 | TEST | FULL | Integration tests for archiving/unarchiving a single template version and bulk archiving failed/unused versions with `templates archive --all`. |
| `cli/templateversions.go` | 246 | 246 | SOURCE | FULL | `coder templates versions` (`version`) parent command plus `list <template>` (with dynamic `Archived` column middleware on `--include-archived`) and `promote` (`--template`, `--template-version`). |
| `cli/templateversions_test.go` | 156 | 156 | TEST | FULL | Tests for `templates versions list` (table and JSON) and `templates versions promote` (success, nonexistent version, invalid template). |
| `cli/testdata/TestProvisioners_Golden/jobs_list.golden` | 6 | 6 | DATA_FIXTURE | FULL | Golden table output for `coder provisioner jobs list` showing job IDs, timestamps, statuses, tags, worker IDs, types, available workers, org, and queue position. |
| `cli/testdata/TestProvisioners_Golden/list.golden` | 4 | 4 | DATA_FIXTURE | FULL | Golden full-column table output for `coder provisioner list` across idle and busy daemons. |
| `cli/testdata/TestProvisioners_Golden/list_provisioner_daemons_by_max_age.golden` | 4 | 4 | DATA_FIXTURE | FULL | Golden table output for provisioner daemons filtered by max age (excluding offline daemon). |
| `cli/testdata/TestProvisioners_Golden/list_provisioner_daemons_by_status.golden` | 5 | 5 | DATA_FIXTURE | FULL | Golden table output for provisioner daemons filtered by status including idle, busy, and offline daemons. |
| `cli/testdata/TestProvisioners_Golden/list_provisioner_daemons_without_offline.golden` | 4 | 4 | DATA_FIXTURE | FULL | Golden table output for provisioner daemons excluding offline daemons. |
| `cli/testdata/TestProvisioners_Golden/list_with_offline_provisioner_daemons.golden` | 5 | 5 | DATA_FIXTURE | FULL | Golden table output for provisioner daemons including offline daemons. |
| `cli/testdata/TestShowDevcontainers_Golden/error_devcontainer.golden` | 9 | 9 | DATA_FIXTURE | FULL | Golden resource tree output for `coder show` with a failed devcontainer showing truncated image pull timeout error. |
| `cli/testdata/TestShowDevcontainers_Golden/long_error_message.golden` | 9 | 9 | DATA_FIXTURE | FULL | Golden resource tree output for `coder show` truncating a long devcontainer dockerfile error when detail flag is off. |
| `cli/testdata/TestShowDevcontainers_Golden/long_error_message_with_detail.golden` | 9 | 9 | DATA_FIXTURE | FULL | Golden resource tree output for `coder show` displaying the full untruncated devcontainer dockerfile error with detail flag enabled. |
| `cli/testdata/TestShowDevcontainers_Golden/mixed_devcontainer_states.golden` | 13 | 13 | DATA_FIXTURE | FULL | Golden resource tree output for `coder show` displaying connected (with open ports), stopped, and errored devcontainers simultaneously. |
| `cli/testdata/TestShowDevcontainers_Golden/running_devcontainer_with_agent.golden` | 11 | 11 | DATA_FIXTURE | FULL | Golden resource tree output for a connected devcontainer agent with two open TCP ports. |
| `cli/testdata/TestShowDevcontainers_Golden/running_devcontainer_with_agent_and_error.golden` | 11 | 11 | DATA_FIXTURE | FULL | Golden resource tree output for a connected devcontainer agent displaying both a warning error line and open ports. |
| `cli/testdata/TestShowDevcontainers_Golden/running_devcontainer_without_agent.golden` | 8 | 8 | DATA_FIXTURE | FULL | Golden resource tree output for a running devcontainer without a sub-agent. |
| `cli/testdata/TestShowDevcontainers_Golden/starting_devcontainer.golden` | 8 | 8 | DATA_FIXTURE | FULL | Golden resource tree output for a starting devcontainer. |
| `cli/testdata/TestShowDevcontainers_Golden/stopped_devcontainer.golden` | 8 | 8 | DATA_FIXTURE | FULL | Golden resource tree output for a stopped devcontainer. |
| `cli/testdata/TestSyncCommands_Golden/complete_success.golden` | 1 | 1 | DATA_FIXTURE | FULL | Golden output (`Success`) for `coder exp sync complete`. |
| `cli/testdata/TestSyncCommands_Golden/list_json_format.golden` | 7 | 7 | DATA_FIXTURE | FULL | Golden JSON output for `coder exp sync list --output json`. |
| `cli/testdata/TestSyncCommands_Golden/list_no_units.golden` | 1 | 1 | DATA_FIXTURE | FULL | Golden output (`No units registered`) for `coder exp sync list` when empty. |
| `cli/testdata/TestSyncCommands_Golden/list_with_units.golden` | 4 | 4 | DATA_FIXTURE | FULL | Golden table output for `coder exp sync list` with started, completed, and pending units. |
| `cli/testdata/TestSyncCommands_Golden/ping_success.golden` | 1 | 1 | DATA_FIXTURE | FULL | Golden output (`Success`) for `coder exp sync ping`. |
| `cli/testdata/TestSyncCommands_Golden/start_no_dependencies.golden` | 1 | 1 | DATA_FIXTURE | FULL | Golden output for `coder exp sync start` on a unit with no dependencies. |
| `cli/testdata/TestSyncCommands_Golden/start_with_dependencies.golden` | 2 | 2 | DATA_FIXTURE | FULL | Golden output for `coder exp sync start` waiting on and finishing unsatisfied dependencies. |
| `cli/testdata/TestSyncCommands_Golden/start_with_satisfied_dependencies.golden` | 1 | 1 | DATA_FIXTURE | FULL | Golden output for `coder exp sync start` when all dependencies are already satisfied. |
| `cli/testdata/TestSyncCommands_Golden/status_completed.golden` | 6 | 6 | DATA_FIXTURE | FULL | Golden table output for `coder exp sync status` on a completed unit with no dependencies. |
| `cli/testdata/TestSyncCommands_Golden/status_json_format.golden` | 13 | 13 | DATA_FIXTURE | FULL | Golden JSON output for `coder exp sync status --output json` showing satisfied dependency metadata. |
| `cli/testdata/TestSyncCommands_Golden/status_pending.golden` | 7 | 7 | DATA_FIXTURE | FULL | Golden table output for `coder exp sync status` on a pending unit with an unregistered dependency. |
| `cli/testdata/TestSyncCommands_Golden/status_started.golden` | 6 | 6 | DATA_FIXTURE | FULL | Golden table output for `coder exp sync status` on a started unit with no dependencies. |
| `cli/testdata/TestSyncCommands_Golden/status_with_dependencies.golden` | 8 | 8 | DATA_FIXTURE | FULL | Golden table output for `coder exp sync status` with mixed completed and unregistered dependencies. |
| `cli/testdata/TestSyncCommands_Golden/want_success.golden` | 1 | 1 | DATA_FIXTURE | FULL | Golden output for `coder exp sync want` declaring a dependency. |
| `cli/testdata/coder_--help.golden` | 146 | 146 | DATA_FIXTURE | FULL | Golden help snapshot for root `coder --help` enumerating 44 top-level subcommands and 18 global options (TLS, keyring, headers, flight recorder, telemetry). |
| `cli/testdata/coder_agent_--help.golden` | 102 | 102 | DATA_FIXTURE | FULL | Golden help snapshot for `coder agent --help` listing auth, logging, firewall audit socket, file-transfer/port-forward blocks, devcontainers, debug/pprof/prometheus, and SSH timeout options. |
| `cli/testdata/coder_autoupdate_--help.golden` | 9 | 9 | DATA_FIXTURE | FULL | Golden help snapshot for `coder autoupdate --help`. |
| `cli/testdata/coder_completion_--help.golden` | 16 | 16 | DATA_FIXTURE | FULL | Golden help snapshot for `coder completion --help` (`--print`, `--shell`). |
| `cli/testdata/coder_config-ssh_--help.golden` | 66 | 66 | DATA_FIXTURE | FULL | Golden help snapshot for `coder config-ssh --help` listing SSH config path, prefix/suffix, wildcard toggle, wait mode, dry-run, and custom SSH options. |
| `cli/testdata/coder_create_--help.golden` | 84 | 84 | DATA_FIXTURE | FULL | Golden help snapshot for `coder create --help` listing template/version/preset, rich/ephemeral parameters, schedule flags, and deprecated build-option aliases. |
| `cli/testdata/coder_delete_--help.golden` | 24 | 24 | DATA_FIXTURE | FULL | Golden help snapshot for `coder delete --help` (`rm` alias, `--orphan`, `-y`). |
| `cli/testdata/coder_dotfiles_--help.golden` | 30 | 30 | DATA_FIXTURE | FULL | Golden help snapshot for `coder dotfiles --help` (`--branch`, `--repo-dir`, `--symlink-dir`, `-y`). |
| `cli/testdata/coder_exp_example-error_api.golden` | 5 | 5 | DATA_FIXTURE | FULL | Golden error output for formatted SDK API error with validation field details and suggestion. |
| `cli/testdata/coder_exp_example-error_arg-required.golden` | 2 | 2 | DATA_FIXTURE | FULL | Golden error output for missing required positional argument. |
| `cli/testdata/coder_exp_example-error_cmd.golden` | 2 | 2 | DATA_FIXTURE | FULL | Golden error output for wrapped command error. |
| `cli/testdata/coder_exp_example-error_multi-error.golden` | 9 | 9 | DATA_FIXTURE | FULL | Golden error output for multi-error list containing a wrapped SDK API validation error. |
| `cli/testdata/coder_exp_example-error_multi-multi-error.golden` | 6 | 6 | DATA_FIXTURE | FULL | Golden error output for nested multi-error formatting. |
| `cli/testdata/coder_exp_example-error_validation.golden` | 1 | 1 | DATA_FIXTURE | FULL | Golden error output for missing required flag (`magic-word`). |
| `cli/testdata/coder_exp_sync_--help.golden` | 28 | 28 | DATA_FIXTURE | FULL | Golden help snapshot for `coder exp sync --help` listing 6 subcommands and `--socket-path`. |
| `cli/testdata/coder_exp_sync_complete_--help.golden` | 12 | 12 | DATA_FIXTURE | FULL | Golden help snapshot for `coder exp sync complete --help`. |
| `cli/testdata/coder_exp_sync_list_--help.golden` | 19 | 19 | DATA_FIXTURE | FULL | Golden help snapshot for `coder exp sync list --help` (`--column`, `--output`). |
| `cli/testdata/coder_exp_sync_ping_--help.golden` | 13 | 13 | DATA_FIXTURE | FULL | Golden help snapshot for `coder exp sync ping --help`. |
| `cli/testdata/coder_exp_sync_start_--help.golden` | 17 | 17 | DATA_FIXTURE | FULL | Golden help snapshot for `coder exp sync start --help` (`--timeout`, default 5m). |
