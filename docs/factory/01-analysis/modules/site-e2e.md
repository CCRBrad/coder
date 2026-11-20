# Module Dossier: `site-e2e`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-e2e`

## Purpose

The `site/e2e` module implements the Playwright end-to-end test suite for the Coder web dashboard, spawning a live ephemeral `coder server` (`site/e2e/bin/coder`), configuring setup prerequisites (first owner user, seeded role users, optional enterprise license, and cached older Coder CLI releases), and verifying browser flows for authentication, RBAC, organizations, groups, custom roles, IdP sync, templates, dynamic/ephemeral workspace parameters, web terminal, workspace apps, and workspace proxies [E: site/e2e/playwright.config.ts:36-163 · defineConfig; site/e2e/setup/addUsersAndLicense.spec.ts:7-54 · setup deployment; site/e2e/helpers.ts:120-177 · createWorkspace].

## Public interface

- **Playwright Config & Custom Reporter (`playwright.config.ts`, `reporter.ts`, `setup/preflight.ts`)**:
  - Default Playwright configuration defining `testsSetup` (`setup/*.spec.ts`), `tests` (`tests/*.spec.ts`), and the managed `webServer` command [E: site/e2e/playwright.config.ts:36-163 · defineConfig].
  - `CoderReporter`: captures goroutine pprof dumps from `coderd` when any non-skipped test fails [E: site/e2e/reporter.ts:6-23 · CoderReporter].
  - `preflight.ts` default export: verifies `terraform` and `docker` executables and runs `make site/e2e/bin/coder` outside CI [E: site/e2e/setup/preflight.ts:4-45 · default].
- **Constants & URL Matchers (`constants.ts`, `expectUrl.ts`, `parameters.ts`)**:
  - `coderBinary`, `oldestSupportedCLIVersion` (`v2.8.0`), `oldestSupportedAgentVersion` (`v2.12.1`), `coderPort`, `prometheusPort`, `workspaceProxyPort`, `agentPProfPort`, `coderdPProfPort`, `defaultOrganizationName`, `defaultOrganizationId`, `defaultPassword`, `users`, `gitAuth`, `premiumTestsRequired`, `license`, `requireTerraformTests`, `e2eFakeExperiment1`, `e2eFakeExperiment2` [E: site/e2e/constants.ts:3-97 · users].
  - `expectUrl`: Playwright `expect.extend` adding `toHavePathName` and `toHavePathNameEndingWith` [E: site/e2e/expectUrl.ts:5-77 · expectUrl].
  - `emptyParameter`, `firstParameter`..`seventhParameter`, `randParamName`, `firstBuildOption`, `secondBuildOption` [E: site/e2e/parameters.ts:5-169 · firstParameter].
- **API, Hooks, Proxy & Browser Helpers (`api.ts`, `hooks.ts`, `proxy.ts`, `helpers.ts`)**:
  - `setupApiCalls`, `getCurrentOrgId`, `createUser` (API), `createOrganizationMember`, `createGroup` (API), `createOrganization` (API), `deleteOrganization`, `createOrganizationWithName`, `createOrganizationSyncSettings`, `createGroupSyncSettings`, `createRoleSyncSettings`, `createCustomRole`, `verifyConfigFlagBoolean`, `verifyConfigFlagNumber`, `verifyConfigFlagString`, `verifyConfigFlagArray`, `verifyConfigFlagEntries`, `verifyConfigFlagDuration`, `findConfigOption` [E: site/e2e/api.ts:18-312 · setupApiCalls].
  - `beforeCoderTest`, `resetExternalAuthKey` [E: site/e2e/hooks.ts:4-70 · beforeCoderTest].
  - `startWorkspaceProxy`, `stopWorkspaceProxy` [E: site/e2e/proxy.ts:5-36 · startWorkspaceProxy].
  - `requiresLicense`, `requiresUnlicensed`, `requireTerraformProvisioner`, `login`, `createWorkspace`, `verifyParameters`, `StarterTemplates`, `createTemplate`, `createGroup` (UI), `sshIntoWorkspace`, `stopWorkspace`, `startWorkspaceWithEphemeralParameters`, `startAgent`, `downloadCoderVersion`, `startAgentWithCommand`, `stopAgent`, `waitUntilUrlIsNotResponding`, `randomName`, `Awaiter`, `createServer`, `findSessionToken`, `echoResponsesWithParameters`, `echoResponsesWithExternalAuth`, `updateTemplate`, `updateTemplateSettings`, `updateWorkspace`, `updateWorkspaceParameters`, `openTerminalWindow`, `createUser` (UI), `createOrganization` (UI), `addUserToOrganization` [E: site/e2e/helpers.ts:49-1444 · login].

## Internal structure and key flows

1. **Managed Server Lifecycle & Global Setup (`playwright.config.ts`, `setup/preflight.ts`, `setup/*.spec.ts`)**:
   - `preflight.ts` executes `terraform --version` and `docker --version` unconditionally (even when `CODER_E2E_DISABLE_TERRAFORM` is set), then builds `site/e2e/bin/coder` via `make` when `!process.env.CI` [E: site/e2e/setup/preflight.ts:10-45 · default].
   - Playwright starts `coderBinary server --ephemeral` with `--provisioner-types=echo[,terraform]`, `--provisioner-daemons 10`, `--web-terminal-renderer=dom`, `--pprof-enable`, two fake GitHub `gitauth` providers on ports `50515`/`50516`, fake experiments, and dummy OIDC settings [E: site/e2e/playwright.config.ts:80-161 · defineConfig].
   - The `testsSetup` project runs `addUsersAndLicense.spec.ts` (bootstrapping `owner`, `templateAdmin`, `userAdmin`, `auditor`, `member`, plus uploading `CODER_E2E_LICENSE` if present) and `downloadCoderVersions.spec.ts` (non-fatally prefetching `v2.8.0` via `install.sh`) before any `tests` project spec runs [E: site/e2e/setup/addUsersAndLicense.spec.ts:7-54 · setup deployment; site/e2e/setup/downloadCoderVersions.spec.ts:9-27 · download outdated Coder CLI].
2. **Echo Provisioner Tarball Construction (`helpers.ts`)**:
   - `createTemplateVersionTar` uses `TarWriter` and `protoc-gen-ts_proto` message encoders (`Response`, `Agent` from `provisionerGenerated.ts`) to serialize `*.parse.protobuf`, `*.init.protobuf`, `*.plan.protobuf`, `*.apply.protobuf`, and `*.graph.protobuf` plus optional `extraFiles` (such as `main.tf` in `echoResponsesWithParameters`) into an uploadable tarball for `/templates/new?provisioner_type=echo` or `coder templates push --test.provisioner echo` [E: site/e2e/helpers.ts:637-866 · createTemplateVersionTar; site/e2e/helpers.ts:1163-1210 · updateTemplate].
3. **Browser Session Tracking & Cleanup (`helpers.ts`, `hooks.ts`, `reporter.ts`)**:
   - `login` clears browser cookies, signs in via `/login`, waits for `/workspaces` and `"Workspaces - Coder"` document title, and stashes `LoginOptions` onto `BrowserContext` via `Symbol.for("currentUser")` [E: site/e2e/helpers.ts:79-97 · login].
   - `beforeCoderTest` attaches listeners for browser `console` (excluding `info`), failed `/api/v2` `response` payloads, `popup`, `pageerror`, and `crash` [E: site/e2e/hooks.ts:4-53 · beforeCoderTest].
   - On failure, `CoderReporter.onTestEnd` fetches `http://127.0.0.1:${coderdPProfPort}/debug/pprof/goroutine?debug=1` into `test-results/debug-pprof-goroutine-<title>.txt` [E: site/e2e/reporter.ts:7-36 · CoderReporter].
4. **Child Process & Mock HTTP Harness (`helpers.ts`, `proxy.ts`)**:
   - `startAgentWithCommand` and `startWorkspaceProxy` spawn `coder agent --no-reap` and `coder wsproxy server`, while `stopAgent`/`stopWorkspaceProxy` run `exec("kill <pid>")` and poll `waitUntilUrlIsNotResponding` [E: site/e2e/helpers.ts:549-606 · startAgentWithCommand; site/e2e/proxy.ts:5-36 · startWorkspaceProxy].
   - `sshIntoWorkspace` pipes `coder ssh --stdio` into an `ssh2.Client` stream; `createServer` launches an Express mock server after `waitForPort` [E: site/e2e/helpers.ts:376-415 · sshIntoWorkspace; site/e2e/helpers.ts:906-926 · createServer].

## Dependencies

- Internal: `#/api/api` (`API`, `DeploymentConfig`), `#/api/typesGenerated`, `#/utils/time` (`humanDuration`), `#/utils/tar` (`TarWriter`), `#/theme` (`CONCRETE_THEMES`) [E: site/e2e/api.ts:6-12 · setupApiCalls; site/e2e/helpers.ts:11-17 · createTemplateVersionTar; site/e2e/tests/users/userSettings.spec.ts:2 · CONCRETE_THEMES].
- External: `@playwright/test`, `@octokit/types`, `dayjs`, `express`, `lodash/capitalize`, `ssh2`, `protobufjs` (via generated `provisionerGenerated.ts` and `timestampGenerated.ts`), Node stdlib (`node:child_process`, `node:crypto`, `node:fs/promises`, `node:http`, `node:net`, `node:path`, `node:stream`) [E: site/e2e/api.ts:1-5 · setupApiCalls; site/e2e/helpers.ts:1-10 · sshIntoWorkspace; site/e2e/reporter.ts:1-2 · CoderReporter].

## Data

- Predefined test accounts in `constants.ts` share `defaultPassword` (`"SomeSecurePassword!"`) across `owner`, `template-admin`, `user-admin`, `auditor`, and `member` [E: site/e2e/constants.ts:29-64 · users].
- Generated protobuf bindings (`google/protobuf/timestampGenerated.ts` and `provisionerGenerated.ts`, tracked as `STRUCTURED`) define `Response`, `Agent`, `App`, `RichParameter`, `ParseComplete`, `InitComplete`, `PlanComplete`, `ApplyComplete`, and `GraphComplete` payloads [E: site/e2e/helpers.ts:31-44 · createTemplateVersionTar].
- Cached Coder release binaries are written to `/tmp/coder-e2e-cache/bin/coder-e2e-<version>`, and artifacts/logs/pprof outputs are written under `test-results/` and `site/e2e/test-results/debug.log` [E: site/e2e/helpers.ts:476-479 · downloadCoderVersion; site/e2e/playwright.config.ts:39-100 · defineConfig].

## Configuration

- Environment variables:
  - `CODER_E2E_PORT` (default `3111`) [E: site/e2e/constants.ts:16-18 · coderPort]
  - `CODER_E2E_WS_ENDPOINT` (remote Playwright browser endpoint vs local Chromium `--disable-webgl`) [E: site/e2e/playwright.config.ts:13-77 · defineConfig]
  - `CODER_E2E_TEST_RETRIES` (integer >= 0) [E: site/e2e/playwright.config.ts:14-30 · retries]
  - `CODER_E2E_LICENSE` and `CODER_E2E_REQUIRE_PREMIUM_TESTS` [E: site/e2e/constants.ts:85-89 · license]
  - `CODER_E2E_DISABLE_TERRAFORM` [E: site/e2e/constants.ts:93 · requireTerraformTests]
  - `CI` (skips `make site/e2e/bin/coder` in `preflight.ts`) [E: site/e2e/setup/preflight.ts:39-44 · default]
- Test server OIDC/GitAuth configuration injects placeholder `CODER_GITAUTH_*` credentials (`"client"` / `"secret"`) and placeholder `CODER_OIDC_CLIENT_*` values in `playwright.config.ts` [E: site/e2e/playwright.config.ts:111-160 · defineConfig].

## Side effects

- Spawns `coder server`, `coder agent --no-reap`, `coder wsproxy server`, `coder templates push`, `coder ssh --stdio`, and `install.sh` (which downloads binaries from GitHub into `/tmp/coder-e2e-cache`) [E: site/e2e/playwright.config.ts:84-103 · defineConfig; site/e2e/helpers.ts:384-556 · downloadCoderVersion; site/e2e/proxy.ts:8-15 · startWorkspaceProxy].
- Mutates shared global singleton `API` host and session token (`API.setHost`, `API.setSessionToken`) and creates/modifies/deletes persistent users, groups, organizations, custom roles, IdP sync settings, templates, workspaces, and appearance config against the shared E2E `coderd` server [E: site/e2e/api.ts:18-167 · setupApiCalls; site/e2e/tests/deployment/appearance.spec.ts:11-89 · set application name].
- `tests/deployment/appearance.spec.ts` launches standalone Chromium browsers via `chromium.launch()` outside Playwright's `browser` fixture [E: site/e2e/tests/deployment/appearance.spec.ts:26-66 · set application name].

## Error handling and resilience

- `downloadCoderVersion` retries `install.sh` up to 5 times with exponential backoff and jitter; `downloadCoderVersions.spec.ts` catches failures so a GitHub outage does not abort the entire dependent `tests` project [E: site/e2e/helpers.ts:527-545 · downloadCoderVersion; site/e2e/setup/downloadCoderVersions.spec.ts:18-26 · download outdated Coder CLI].
- `fillParameters` retries filling `string`/`number` inputs up to 3 times to survive dynamic parameter re-hydration overwriting early fills [E: site/e2e/helpers.ts:1132-1147 · fillParameters].
- `stopAgent`, `stopWorkspaceProxy`, and `waitUntilWorkspaceProxyIsHealthy` poll with 1s intervals up to 30 retries before throwing timeouts [E: site/e2e/helpers.ts:587-605 · waitUntilUrlIsNotResponding; site/e2e/tests/deployment/workspaceProxies.spec.ts:81-106 · waitUntilWorkspaceProxyIsHealthy].

## Tests

- **Setup specs (`site/e2e/setup/*.spec.ts`)**: `addUsersAndLicense.spec.ts` (bootstraps initial owner, role users, and license) and `downloadCoderVersions.spec.ts` (prefetches `v2.8.0` CLI) [E: site/e2e/setup/addUsersAndLicense.spec.ts:7-54 · setup deployment; site/e2e/setup/downloadCoderVersions.spec.ts:9-27 · download outdated Coder CLI].
- **Active E2E specs (`site/e2e/tests/**/*.spec.ts`)**:
  - Agents & terminal/apps: `agents/chatSearch.spec.ts`, `app.spec.ts`, `webTerminal.spec.ts`, `outdatedCLI.spec.ts` [E: site/e2e/tests/agents/chatSearch.spec.ts:10-31 · chatSearch; site/e2e/tests/app.spec.ts:20-95 · app; site/e2e/tests/webTerminal.spec.ts:18-75 · webTerminal; site/e2e/tests/outdatedCLI.spec.ts:21-69 · outdatedCLI].
  - Deployment & audit: `auditLogs.spec.ts`, `deployment/{appearance,general,idpOrgSync,licenses,network,observability,security,userAuth,workspaceProxies}.spec.ts` [E: site/e2e/tests/auditLogs.spec.ts:39-131 · audit logs; site/e2e/tests/deployment/network.spec.ts:20-47 · enabled network settings].
  - Orgs, groups, roles & users: `groups/{addMembers,addUsersToDefaultGroup,createGroup,removeGroup,removeMember}.spec.ts`, `organizations.spec.ts`, `organizationGroups.spec.ts`, `organizationMembers.spec.ts`, `organizations/{auditLogs,customRoles/customRoles,idpGroupSync,idpRoleSync}.spec.ts`, `roles.spec.ts`, `users/{createUserWithPassword,removeUser,userSettings}.spec.ts` [E: site/e2e/tests/roles.spec.ts:51-177 · roles admin settings access; site/e2e/tests/organizations/customRoles/customRoles.spec.ts:21-202 · CustomRolesPage].
  - Templates & workspaces: `templates/{listTemplates,updateTemplateSchedule}.spec.ts`, `updateTemplate.spec.ts`, `workspaces/{autoCreateWorkspace,createWorkspace,startWorkspace}.spec.ts`, `workspaces/updateWorkspace.spec.ts` [E: site/e2e/tests/templates/updateTemplateSchedule.spec.ts:14-68 · updateTemplateSchedule; site/e2e/tests/workspaces/createWorkspace.spec.ts:32-163 · createWorkspace].
- **Skipped tests**: `tests/externalAuth.spec.ts` (`test.describe.skip`), `tests/outdatedAgent.spec.ts` (`test.skip`), `tests/workspaces/createWorkspace.spec.ts:167` (`create docker workspace` `test.skip`), and `tests/workspaces/updateWorkspace.spec.ts:33` (`update workspace, new optional, immutable parameter added` `test.skip`) [E: site/e2e/tests/externalAuth.spec.ts:15-16 · externalAuth; site/e2e/tests/outdatedAgent.spec.ts:21 · outdatedAgent; site/e2e/tests/workspaces/createWorkspace.spec.ts:167 · create docker workspace; site/e2e/tests/workspaces/updateWorkspace.spec.ts:33 · updateWorkspace].

## Features implemented here

- Full-stack browser integration verification for Coder dashboard workflows, echo-provisioned template/workspace lifecycles, compatibility testing against `v2.8.0` CLI, workspace proxy registration/health checks, and enterprise RBAC/IdP/audit features [E: site/e2e/helpers.ts:286-348 · createTemplate; site/e2e/tests/outdatedCLI.spec.ts:21-69 · outdatedCLI; site/e2e/tests/deployment/workspaceProxies.spec.ts:35-71 · custom proxy is online].

## Markers

- `TODO: Enable some terraform provisioners` in `playwright.config.ts:94` [E: site/e2e/playwright.config.ts:94-95 · defineConfig].
- `TODO: this needs to be fixed for the new dynamic parameters flow` in `updateWorkspace.spec.ts:28-33` [E: site/e2e/tests/workspaces/updateWorkspace.spec.ts:28-33 · updateWorkspace].
- Temporary debug `try-catch` referencing GitHub Actions run in `webTerminal.spec.ts:59-72` [E: site/e2e/tests/webTerminal.spec.ts:59-72 · webTerminal].
- Skipped `test.describe.skip("externalAuth")` and `test.skip` on `outdatedAgent.spec.ts` and `create docker workspace` [E: site/e2e/tests/externalAuth.spec.ts:15-16 · externalAuth; site/e2e/tests/outdatedAgent.spec.ts:21 · outdatedAgent].

## Findings

1. **Duplicate `--provisioner-daemons` flags in `playwright.config.ts` `webServer.command`**: Lines 93 and 96 pass both `--provisioner-daemons 10` and `--provisioner-daemons=10` to `coderBinary server` [E: site/e2e/playwright.config.ts:93-96 · defineConfig].
2. **Unawaited async calls in `api.ts` and `helpers.ts`**:
   - `createOrganizationMember` calls `API.updateOrganizationMemberRoles(org, user.id, roles)` inside a loop without `await`, so roles may not be applied before the function returns [E: site/e2e/api.ts:72-74 · createOrganizationMember].
   - `verifyConfigFlagEntries` calls `.map(async ([item]) => { await expect(...).toBeVisible(); })` without `Promise.all(...)`, meaning visibility assertions never block or fail the test before returning [E: site/e2e/api.ts:274-282 · verifyConfigFlagEntries].
   - `chatSearch.spec.ts` writes `await expect((await searchResponse).status()).toBe(200)` (`expect` is synchronous; `await` on `expect(...)` is a no-op) [E: site/e2e/tests/agents/chatSearch.spec.ts:26 · chatSearch].
3. **Unresolved `new Error(...)` inside `child.on("exit")` and `exec(...)` callbacks in `helpers.ts` and `proxy.ts`**:
   - `updateTemplate` throws `new Error(...)` inside `child.on("exit")` (`spawn` EventEmitter callback) instead of rejecting a promise, which triggers an uncaught exception rather than rejecting `await uploaded.wait()` [E: site/e2e/helpers.ts:1197-1204 · updateTemplate].
   - `stopAgent` and `stopWorkspaceProxy` throw inside `exec("kill ...")` callbacks, which cannot be caught by callers awaiting `stopAgent`/`stopWorkspaceProxy` [E: site/e2e/helpers.ts:579-583 · stopAgent; site/e2e/proxy.ts:30-34 · stopWorkspaceProxy].
4. **Hardcoded global ports & single shared `/tmp/coder-e2e-cache` path limit concurrent execution**: `constants.ts` pins fixed ports (`3111`, `2114`, `3112`, `6061`, `6062`, `50515`, `50516`), and `downloadCoderVersion` writes to a fixed `/tmp/coder-e2e-cache` directory [E: site/e2e/constants.ts:16-73 · coderPort; site/e2e/helpers.ts:477-513 · downloadCoderVersion].
5. **`preflight.ts` unconditionally requires `terraform` and `docker` even when `CODER_E2E_DISABLE_TERRAFORM` is set**: `preflight.ts` throws if `terraform` or `docker` is missing without checking `requireTerraformTests` [E: site/e2e/setup/preflight.ts:10-37 · default; site/e2e/constants.ts:93 · requireTerraformTests].
6. **Duplicate assertions and missing cleanups across several specs**:
   - `deployment/network.spec.ts` checks `"derp-server-region-code"` twice (`lines 30-31`) and `deployment/observability.spec.ts` checks `"enable-terraform-debug-mode"` twice (`lines 27-28`) [E: site/e2e/tests/deployment/network.spec.ts:30-31 · enabled network settings; site/e2e/tests/deployment/observability.spec.ts:27-28 · enabled observability settings].
   - `organizations/idpRoleSync.spec.ts` checks `"fbd2116a-8961-4954-87ae-e4575bd29ce0"` twice in `add new IdP role mapping with API` instead of checking `"6b39f0f1-6ad8-4981-b2fc-d52aef53ff1b"` for `idp-role-2`, and omits `await deleteOrganization(org.name)` in `export policy button is enabled` (while `idpGroupSync.spec.ts` omits `deleteOrganization` in 3 tests and closes no context in `auditLogs.spec.ts` `beforeAll`) [E: site/e2e/tests/organizations/idpRoleSync.spec.ts:48-55 · add new IdP role mapping with API; site/e2e/tests/organizations/idpGroupSync.spec.ts:65-149 · IdpGroupSyncPage; site/e2e/tests/auditLogs.spec.ts:42-47 · audit logs].
   - `tests/externalAuth.spec.ts:95` calls `await page.getByText(device.user_code).isVisible()` without asserting with `expect(...)` [E: site/e2e/tests/externalAuth.spec.ts:95 · externalAuth].
7. **`CoderReporter.onTestEnd` fails unguarded if `coderd` pprof server is unreachable or `test-results` is missing**: `exportDebugPprof` throws when `response.status !== 200` or connection fails, and does not create `test-results/` before `fs.writeFile` [E: site/e2e/reporter.ts:16-36 · exportDebugPprof].
8. **`hooks.ts` `resetExternalAuthKey` passes `coder_session_token=undefined` if cookie is absent and embeds token in URL query string** [E: site/e2e/hooks.ts:58-79 · resetExternalAuthKey].

## Doc discrepancies

- `site/e2e/README.md` instructs `pnpm build` then `pnpm playwright:test` without noting that `setup/preflight.ts` requires both `terraform` and `docker` on `PATH` and rebuilds `site/e2e/bin/coder` via `make` when `CI` is unset [E: site/e2e/README.md:10-24 · e2e; site/e2e/setup/preflight.ts:10-44 · default].
- `site/e2e/api.ts` error message in `findConfigOption` says `"Option with env ${flag} has undefined value."` even though `flag` is matched against `option.flag` (CLI flag name), not an environment variable name [E: site/e2e/api.ts:292-310 · findConfigOption].
- `site/e2e/tests/organizations/idpGroupSync.spec.ts:115` names the test `"toggle off auto create missing groups"`, whereas the test starts from a freshly created org where the switch is off and clicks it to turn it ON (`await expect(toggle).toBeChecked()`) [E: site/e2e/tests/organizations/idpGroupSync.spec.ts:115-132 · IdpGroupSyncPage].

## Completeness

- Total files in module: `54` (`52` `FULL`, `2` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `52 / 52` (`5,980 / 5,980` lines).
- STRUCTURED files (`2` generated protobuf files, `1,908` lines total) are tracked from the coverage ledger (`PARSED`).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/e2e/README.md` | DOCS | FULL | 67 | 67 | E2E quickstart, nix, enterprise license, UI debug guide |
| `site/e2e/api.ts` | TEST | FULL | 312 | 312 | API fixture creators and deployment config flag assertions |
| `site/e2e/constants.ts` | TEST | FULL | 97 | 97 | Ports, binary paths, compatibility versions, seeded users, env flags |
| `site/e2e/expectUrl.ts` | TEST | FULL | 77 | 77 | Custom `toHavePathName` and `toHavePathNameEndingWith` matchers |
| `site/e2e/google/protobuf/timestampGenerated.ts` | GENERATED | STRUCTURED | 129 | 129 | Generated `protoc-gen-ts_proto` Timestamp bindings (PARSED) |
| `site/e2e/helpers.ts` | TEST | FULL | 1444 | 1444 | Auth, template/workspace/user/org UI & CLI helpers, echo tar builder |
| `site/e2e/hooks.ts` | TEST | FULL | 96 | 96 | Browser console/API error hooks and external auth link reset |
| `site/e2e/parameters.ts` | TEST | FULL | 169 | 169 | Rich parameter and ephemeral build option fixtures |
| `site/e2e/playwright.config.ts` | TEST | FULL | 163 | 163 | Playwright projects, reporters, and managed `coder server` config |
| `site/e2e/provisionerGenerated.ts` | GENERATED | STRUCTURED | 1779 | 1779 | Generated `protoc-gen-ts_proto` provisioner SDK bindings (PARSED) |
| `site/e2e/proxy.ts` | TEST | FULL | 36 | 36 | `startWorkspaceProxy` and `stopWorkspaceProxy` child process helpers |
| `site/e2e/reporter.ts` | TEST | FULL | 38 | 38 | `CoderReporter` exporting goroutine pprof on test failure |
| `site/e2e/setup/addUsersAndLicense.spec.ts` | TEST | FULL | 54 | 54 | First-user creation, seeded user setup, optional license upload |
| `site/e2e/setup/downloadCoderVersions.spec.ts` | TEST | FULL | 27 | 27 | Non-fatal prefetch of `oldestSupportedCLIVersion` binary |
| `site/e2e/setup/preflight.ts` | TEST | FULL | 45 | 45 | Global setup checking `terraform`/`docker` and building `coder` |
| `site/e2e/tests/agents/chatSearch.spec.ts` | TEST | FULL | 31 | 31 | Agent chat full-text search smoke test |
| `site/e2e/tests/app.spec.ts` | TEST | FULL | 95 | 95 | Workspace app HTTP backend and slim-window proxy test |
| `site/e2e/tests/auditLogs.spec.ts` | TEST | FULL | 131 | 131 | Login, template/workspace audit log rendering and filtering |
| `site/e2e/tests/deployment/appearance.spec.ts` | TEST | FULL | 89 | 89 | Application name, logo URL, and service banner settings |
| `site/e2e/tests/deployment/general.spec.ts` | TEST | FULL | 45 | 45 | Experiments visibility on deployment overview |
| `site/e2e/tests/deployment/idpOrgSync.spec.ts` | TEST | FULL | 187 | 187 | Deployment IdP organization sync CRUD and policy export |
| `site/e2e/tests/deployment/licenses.spec.ts` | TEST | FULL | 32 | 32 | Uploaded license card verification |
| `site/e2e/tests/deployment/network.spec.ts` | TEST | FULL | 47 | 47 | Deployment network config flags display verification |
| `site/e2e/tests/deployment/observability.spec.ts` | TEST | FULL | 49 | 49 | Deployment observability config flags display verification |
| `site/e2e/tests/deployment/security.spec.ts` | TEST | FULL | 53 | 53 | Deployment security and HSTS config flags display verification |
| `site/e2e/tests/deployment/userAuth.spec.ts` | TEST | FULL | 40 | 40 | Deployment OIDC userauth config flags display verification |
| `site/e2e/tests/deployment/workspaceProxies.spec.ts` | TEST | FULL | 107 | 107 | Default and custom `wsproxy` registration and health verification |
| `site/e2e/tests/externalAuth.spec.ts` | TEST | FULL | 188 | 188 | Skipped external auth device and web flow suite with mock GitHub API |
| `site/e2e/tests/groups/addMembers.spec.ts` | TEST | FULL | 40 | 40 | Adding members to an organization group |
| `site/e2e/tests/groups/addUsersToDefaultGroup.spec.ts` | TEST | FULL | 40 | 40 | Verifying new users appear in default `Everyone` group |
| `site/e2e/tests/groups/createGroup.spec.ts` | TEST | FULL | 39 | 39 | Group creation UI flow |
| `site/e2e/tests/groups/removeGroup.spec.ts` | TEST | FULL | 32 | 32 | Group deletion confirmation dialog flow |
| `site/e2e/tests/groups/removeMember.spec.ts` | TEST | FULL | 43 | 43 | Group member removal flow |
| `site/e2e/tests/organizationGroups.spec.ts` | TEST | FULL | 132 | 132 | Org group redirects, membership isolation, deletion, and quota settings |
| `site/e2e/tests/organizationMembers.spec.ts` | TEST | FULL | 47 | 47 | Org member addition, role assignment, and removal |
| `site/e2e/tests/organizations.spec.ts` | TEST | FULL | 57 | 57 | Organization creation, slug rename, and deletion |
| `site/e2e/tests/organizations/auditLogs.spec.ts` | TEST | FULL | 92 | 92 | Organization-scoped auditor visibility tests |
| `site/e2e/tests/organizations/customRoles/customRoles.spec.ts` | TEST | FULL | 202 | 202 | Custom org role CRUD and unlicensed upsell behavior |
| `site/e2e/tests/organizations/idpGroupSync.spec.ts` | TEST | FULL | 200 | 200 | Organization IdP group sync UI/API tests |
| `site/e2e/tests/organizations/idpRoleSync.spec.ts` | TEST | FULL | 177 | 177 | Organization IdP role sync UI/API tests |
| `site/e2e/tests/outdatedAgent.spec.ts` | TEST | FULL | 66 | 66 | Skipped `v2.12.1` agent SSH compatibility test |
| `site/e2e/tests/outdatedCLI.spec.ts` | TEST | FULL | 69 | 69 | `v2.8.0` CLI SSH compatibility test |
| `site/e2e/tests/roles.spec.ts` | TEST | FULL | 177 | 177 | Site-wide and org-scoped role admin settings menu matrix |
| `site/e2e/tests/templates/listTemplates.spec.ts` | TEST | FULL | 14 | 14 | Templates list page smoke test |
| `site/e2e/tests/templates/updateTemplateSchedule.spec.ts` | TEST | FULL | 68 | 68 | Template autostop and activity bump persistence test |
| `site/e2e/tests/updateTemplate.spec.ts` | TEST | FULL | 83 | 83 | Template rename, group permissions, and `require_active_version` tests |
| `site/e2e/tests/users/createUserWithPassword.spec.ts` | TEST | FULL | 16 | 16 | Password user creation with and without full name |
| `site/e2e/tests/users/removeUser.spec.ts` | TEST | FULL | 29 | 29 | User deletion confirmation dialog test |
| `site/e2e/tests/users/userSettings.spec.ts` | TEST | FULL | 63 | 63 | User theme preference persistence across navigation |
| `site/e2e/tests/webTerminal.spec.ts` | TEST | FULL | 75 | 75 | Interactive xterm DOM web terminal command execution |
| `site/e2e/tests/workspaces/autoCreateWorkspace.spec.ts` | TEST | FULL | 77 | 77 | Auto-mode workspace creation and `match` query handling |
| `site/e2e/tests/workspaces/createWorkspace.spec.ts` | TEST | FULL | 199 | 199 | Parameterized workspace creation and `disable_params` tests |
| `site/e2e/tests/workspaces/startWorkspace.spec.ts` | TEST | FULL | 61 | 61 | Ephemeral workspace parameter start/stop lifecycle |
| `site/e2e/tests/workspaces/updateWorkspace.spec.ts` | TEST | FULL | 163 | 163 | Workspace update with new required/ephemeral parameters |
