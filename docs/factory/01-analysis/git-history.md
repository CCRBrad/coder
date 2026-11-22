# Git History & Repository Trajectory (A5)
Title: Git History and Repository Trajectory | Pack version: 1 | Generated: 2026-11-20T12:26:45-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [repo-census.md](repo-census.md), [intent-inventory.md](intent-inventory.md)

## Totals
- Total commits on `HEAD` (`9839406ff7c97859434761d2a356d7b07183502d`): **17,592** (plus 1 factory bootstrap commit on branch; `17,592` commits on `main`)
- Date range: **2022-01-03** (`[E: commit 8203bf0d2d]`) to **2026-11-02** (`[E: commit 9839406ff7]`)
- Distinct contributors (names/handles only, no emails): **305**

## Top 20 Contributors by Commit Count
| Contributor | Commits |
|---|---:|
| dependabot[bot] | 2,025 |
| Kyle Carberry | 1,208 |
| Bruno Quaresma | 993 |
| Mathias Fredriksson | 987 |
| Cian Johnston | 961 |
| Steven Masley | 829 |
| Spike Curtis | 600 |
| Michael Suchacz | 540 |
| Danielle Maywood | 532 |
| Ethan | 481 |
| Marcin Tojek | 433 |
| Colin Adler | 418 |
| Jake Howell | 409 |
| Muhammad Atif Ali | 356 |
| Dean Sheather | 330 |
| Ben Potter | 293 |
| Ammar Bandukwala | 277 |
| Jaayden Halko | 265 |
| Danny Kopping | 263 |
| Jon Ayers | 262 |

## Monthly Commit Cadence (Last 18 Months)
| Month | Commits |
|---|---:|
| `2025-06` | 318 |
| `2025-07` | 245 |
| `2025-08` | 302 |
| `2025-09` | 232 |
| `2025-10` | 354 |
| `2025-11` | 216 |
| `2025-12` | 253 |
| `2026-01` | 228 |
| `2026-02` | 377 |
| `2026-03` | 939 |
| `2026-04` | 583 |
| `2026-05` | 549 |
| `2026-06` | 555 |
| `2026-07` | 417 |
| `2026-08` | 608 |
| `2026-09` | 679 |
| `2026-10` | 724 |
| `2026-11` | 25 |

## Commit Conventions (Latest 200 Commits)
| Type | Count |
|---|---:|
| `fix` | 67 |
| `feat` | 43 |
| `refactor` | 31 |
| `test` | 21 |
| `chore` | 21 |
| `docs` | 13 |
| `ci` | 3 |
| `other` | 1 |

## Churn Hotspots (Last 500 Commits)
| File | Touches (last 500 commits) |
|---|---:|
| `coderd/database/queries.sql.go` | 39 |
| `site/src/api/typesGenerated.ts` | 39 |
| `coderd/apidoc/docs.go` | 35 |
| `coderd/apidoc/swagger.json` | 35 |
| `docs/reference/api/schemas.md` | 34 |
| `go.mod` | 31 |
| `coderd/database/querier.go` | 29 |
| `go.sum` | 28 |
| `coderd/x/chatd/chatd_test.go` | 24 |
| `coderd/database/dbauthz/dbauthz.go` | 24 |
| `codersdk/chats.go` | 23 |
| `coderd/database/dbmetrics/querymetrics.go` | 23 |
| `coderd/exp_chats_test.go` | 23 |
| `coderd/database/dbauthz/dbauthz_test.go` | 22 |
| `coderd/database/dbmock/dbmock.go` | 22 |
| `coderd/x/chatd/turn_environment.go` | 21 |
| `coderd/database/dump.sql` | 20 |
| `coderd/exp_chats.go` | 20 |
| `coderd/x/chatd/chatd.go` | 19 |
| `coderd/database/querier_test.go` | 18 |
| `docs/.style/style-guide/README.md` | 17 |
| `coderd/database/models.go` | 17 |
| `coderd/x/chatd/ARCHITECTURE.md` | 16 |
| `docs/ai-coder/agents/extending-agents.md` | 15 |
| `site/src/pages/AgentsPage/components/AgentChatInput.tsx` | 15 |

## Recent Reverts (Sample from Last 1,000 Commits)
- `6c6b6fef2e/2026-09-29/revert(site/src/pages/AISettingsPage/SpendPage): restore provider, model, and client dropdowns (#30128)`

## Recent Deprecations & Removals (Sample from Last 1,000 Commits)
- `5bdd6c32c1/2026-10-30/docs: remove about/screenshots page (#31465)`
- `ea6267e02f/2026-10-29/Remove introductory description from README (#31464)`
- `8d643afee4/2026-10-29/fix: remove background from codeblock `[data-content]` (#31389)`
- `edd2e07041/2026-10-28/refactor: remove unused chat exports from codersdk (#30959)`
- `4fd3d7ef59/2026-10-28/fix: prompt instead of defaulting when a previous parameter option is removed (#30797)`
- `71cd5e67b3/2026-10-27/chore!: remove the deprecated advisor config request fields (#30982)`
- `c9204a5cff/2026-10-27/refactor(coderd/x/gitsync): remove unused Worker.RefreshChat (#30944)`
- `8b6f2c656c/2026-10-27/refactor(enterprise/coderd/x/chatd): remove the relay dialer's DialerFn bypass (#30920)`
- `c78ceccfaa/2026-10-26/test(coderd/x/chatd): remove end-to-end root and child tool list tests (#30992)`
- `ac62f2e760/2026-10-26/test(coderd/x/chatd): remove the end-to-end advisor gating tests (#30991)`
- `b1f5f0b4c1/2026-10-22/docs: remove beta label from JetBrains Toolbox (#31164)`
- `bd1b10673f/2026-10-21/chore: remove shadow from badge component (#31124)`
- `0187b967cb/2026-10-21/fix(site/src): remove borders from grey badges (#31043)`
- `45e392b8be/2026-10-20/chore: remove accidentally committed releaser binary (#31062)`
- `752da8d60f/2026-10-16/test(coderd/x/chatd): remove end-to-end tool policy tests (#30868)`

## Recently Deleted Files (Sample from Last 300 Commits)
- `docs/install/cli.md`
- `site/src/pages/AgentsPage/hooks/useConversationEditingState.test.ts`
- `docs/about/screenshots.md`
- `docs/images/screenshots/templates-listing.png`
- `site/src/pages/AgentsPage/components/ChatPageContent.test.ts`
- `coderd/x/chatd/options_internal_test.go`
- `site/src/pages/AgentsPage/components/VirtualDesktopSettings.tsx`
- `coderd/x/chatd/chattool/teststatuserror_test.go`
- `site/src/pages/AgentsPage/components/DiffViewer/annotationsVersion.test.ts`
- `releaser`
- `docs/admin/templates/extending-templates/dynamic-parameters.md`
- `docs/images/admin/templates/extend-templates/dyn-params/dynamic-params-compare.png`
- `coderd/chat_testhooks.go`
- `docs/about/why-coder.md`
- `docs/images/start/create-workspace.png`
- `docs/images/start/setup-page.png`
- `docs/images/start/template-preview.png`
- `docs/images/start/workspace-ready.png`
- `docs/images/templates/build-template.png`
- `docs/images/templates/edit-files.png`

## Latest 15 Git Tags
`v2.29.25`, `v2.34.17`, `v2.36.12`, `v2.37.9`, `v2.38.5`, `v2.29.24`, `v2.34.16`, `v2.36.11`, `v2.37.8`, `v2.38.4`, `v2.35.12`, `v2.29.23`, `v2.34.15`, `v2.36.10`, `v2.35.11`

## GitHub Metadata Snapshot (`coder/coder`, Read-Only)
- Recent Releases fetched: **10** (latest: `v2.29.29`).
- Last 50 GitHub Actions runs conclusions: {'success': 12, 'skipped': 19, 'in_progress': 2, 'pending': 1, 'failure': 16}
- Failing workflow names in last 50 runs: {'AI Documentation Check': 8, 'docs-pr-preview-cleanup': 8}

### Sample Open Issues (Latest 15)
- [E: GH#32542] feat: watch workspace agent resource usage (clistat) over WebSocket ()
- [E: GH#32525] bug: `coder templates push` does not work if token does not have `user:read` scope ()
- [E: GH#32516] bug: Workspace update can start the old template version when an SSH client reconnects between the stop and start builds ()
- [E: GH#32473] GitHub Authentication not working ()
- [E: GH#32471] docs: port forwarding "Allowed by default" table spans the wrong workspace header ()
- [E: GH#32461] bug: agent hangs on shutdown when a cron script is running (deadlock in agentscripts.Runner.Close) ()
- [E: GH#32455] Disabling Autostop fails with execute transaction: update workspace time until shutdown: unauthorized: rbac: forbidden ()
- [E: GH#32452] bug: OIDC/OAuth provider responses are decoded without a size limit ()
- [E: GH#32448] bug: Subdomain app and port URLs past the 63-character DNS label limit fail ()
- [E: GH#32336] dotfiles: `coder dotfiles` fails when the repo contains a directory that already exists in $HOME (e.g. `.config`) (bug)
- [E: GH#32279] Custom roles: return every ungrantable permission as validations, and render them in the role editor ()
- [E: GH#32263] Custom role editor offers workspace_dormant permissions that can never be granted ()
- [E: GH#32208] bug: AI Gateway returns 500 "invalid JSON request body" for zstd-compressed request bodies (Copilot CLI >= 1.0.106, VS Code Copilot Chat) ()
- [E: GH#32192] Scoped tokens can't read or activate dormant workspaces ()
- [E: GH#32186] bug: coder start/restart/update silently ignore --parameter for mutable params (bug)

### Sample Open PRs (Latest 15)
- [E: GH#32547] ci: stop contrib jobs from creating main deployments (draft=False)
- [E: GH#32546] fix(site/src): reconcile the scroll position before paint when the timeline regroups (draft=True)
- [E: GH#32545] fix(site/src/pages/AgentsPage/components/ChatElements/tools): label a running command "Running" (draft=True)
- [E: GH#32544] feat(site/src/pages/AgentsPage/components/ChatConversation): count reasoning as working block steps (draft=True)
- [E: GH#32543] test(site/e2e): add preview containment tests (draft=True)
- [E: GH#32541] fix(coderd): use a port outside the OS range in the TCP dial failure test (draft=True)
- [E: GH#32540] fix(coderd): let only one request create the first user (#32417) (conflicts) (draft=False)
- [E: GH#32539] fix(coderd): let only one request create the first user (#32417) (conflicts) (draft=False)
- [E: GH#32538] fix(coderd): let only one request create the first user (#32417) (conflicts) (draft=False)
- [E: GH#32537] fix(coderd): let only one request create the first user (#32417) (conflicts) (draft=False)
- [E: GH#32536] fix(coderd): let only one request create the first user (#32417) (conflicts) (draft=False)
- [E: GH#32535] fix(coderd/x/chatd): keep relay dial backoff on reconfiguration (draft=True)
- [E: GH#32534] fix: resume workspace context push after coderd rejects it (draft=False)
- [E: GH#32533] fix(provisioner/terraform): redact sensitive -var values from command logs and spans (draft=False)
- [E: GH#32532] fix: keep the provisioner key secret out of request paths and logs (draft=True)

## Trajectory Synthesis
- **Direction the project is moving in:** Heavy active velocity across AI coding agent integration (`aibridge`, `coderd/tasks`, `coderd/x/chatd`, `docs/ai-coder/`), organization-scoped RBAC and enterprise multi-org features (`enterprise/`, `coderd/database/queries/`), React dashboard/navbar modernization (`site/src/`), and agent-assisted engineering workflows (`.claude/`, `.agents/`).
- **What appears unfinished or in active transition:** Experimental subsystems under `coderd/x/` (`chatd` architecture doc explicitly tracks human-owned design updates), AI Bridge / AI tasks surfaces, ongoing migration of legacy deployment-wide settings to organization-scoped resources, and high-churn frontend modules.
