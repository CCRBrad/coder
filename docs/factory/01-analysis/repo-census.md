# Repository Census
Title: Coder Repository Census | Pack version: 1 | Generated: 2026-11-19T21:45:30-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [coverage-ledger.csv](coverage-ledger.csv), [architecture-current.md](architecture-current.md)

## Executive Summary
- Total tracked files: **13,258** (untracked non-ignored outside `docs/factory/`: **0**).
- Total lines across tracked files: **2,128,811**.
- Git LFS in `.gitattributes`: **False**; Git submodules: **0**.

## Read Policy Breakdown (`STRICT_EVERY_LINE=false`)
| Read Policy | Files | Lines | Share of Files |
|---|---:|---:|---:|
| FULL | 9,074 | 1,864,032 | 68.4% |
| STRUCTURED | 93 | 264,779 | 0.7% |
| CATALOG | 4,091 | 0 | 30.9% |

## Category Totals
| Category | Files | Lines |
|---|---:|---:|
| BINARY | 4,091 | 0 |
| SOURCE | 3,034 | 667,855 |
| TEST | 2,335 | 842,387 |
| SCHEMA_MIGRATION | 1,485 | 57,712 |
| DOCS | 745 | 149,358 |
| INFRA | 615 | 89,291 |
| DATA_FIXTURE | 434 | 46,356 |
| UI_TEXT | 205 | 6,707 |
| CONFIG | 79 | 5,765 |
| BUILD_CI | 79 | 16,272 |
| AGENT_CONFIG | 75 | 8,457 |
| GENERATED | 56 | 207,537 |
| LOCKFILE | 14 | 27,902 |
| VENDORED | 11 | 3,212 |

## Lines of Code by Language
| Language | Lines |
|---|---:|
| Go | 1,241,470 |
| TypeScript | 442,061 |
| Markdown | 134,590 |
| JSON | 89,815 |
| Other | 67,126 |
| SQL | 56,604 |
| YAML | 40,194 |
| SVG | 18,998 |
| Shell | 12,111 |
| Terraform | 11,423 |
| GoTemplate | 3,402 |
| Protobuf | 2,620 |
| Makefile | 2,039 |
| JavaScript | 1,776 |
| CSS | 898 |
| Python | 816 |
| PowerShell | 667 |
| HTML | 636 |
| Dockerfile | 571 |
| Nix | 462 |
| TOML | 213 |
| INI | 114 |
| HCL | 114 |
| Text | 68 |
| XML | 12 |
| Env | 11 |
| Binary | 0 |

## Top-Level Directory Tree Summary
| Directory | Files | Lines |
|---|---:|---:|
| `coderd` | 3,112 | 837,889 |
| `site` | 6,258 | 469,522 |
| `docs` | 913 | 140,017 |
| `enterprise` | 346 | 119,820 |
| `agent` | 296 | 100,802 |
| `cli` | 466 | 88,214 |
| `codersdk` | 183 | 60,631 |
| `provisioner` | 341 | 55,600 |
| `aibridge` | 211 | 51,298 |
| `scripts` | 255 | 43,491 |
| `helm` | 219 | 24,748 |
| `scaletest` | 125 | 24,680 |
| `tailnet` | 56 | 22,491 |
| `examples` | 86 | 13,028 |
| `.github` | 60 | 12,151 |
| `<root>` | 40 | 11,447 |
| `provisionersdk` | 27 | 10,262 |
| `vpn` | 19 | 8,154 |
| `offlinedocs` | 17 | 6,902 |
| `provisionerd` | 14 | 6,869 |
| `.claude` | 39 | 5,598 |
| `testutil` | 53 | 4,025 |
| `.agents` | 29 | 2,505 |
| `pty` | 18 | 1,907 |
| `support` | 4 | 1,687 |
| `contributing` | 6 | 1,685 |
| `archive` | 7 | 637 |
| `cryptorand` | 8 | 634 |
| `dogfood` | 24 | 601 |
| `cmd` | 3 | 431 |
| `buildinfo` | 8 | 336 |
| `.devcontainer` | 7 | 287 |
| `apiversion` | 3 | 204 |
| `.vscode` | 3 | 139 |
| `httpmw` | 2 | 119 |

## Module Map
| Module | Total Files | Total Lines | FULL Files | FULL Lines | Dossier |
|---|---:|---:|---:|---:|---|
| `site-pages` | 1,372 | 294,225 | 1,372 | 294,225 | `01-analysis/modules/site-pages.md` |
| `coderd-core` | 620 | 321,301 | 613 | 244,921 | `01-analysis/modules/coderd-core.md` |
| `coderd-x` | 412 | 182,980 | 411 | 182,944 | `01-analysis/modules/coderd-x.md` |
| `docs` | 913 | 140,017 | 652 | 140,017 | `01-analysis/modules/docs.md` |
| `coderd-database` | 1,579 | 204,393 | 1,569 | 123,361 | `01-analysis/modules/coderd-database.md` |
| `agent` | 296 | 100,802 | 287 | 86,794 | `01-analysis/modules/agent.md` |
| `cli` | 466 | 88,214 | 464 | 85,929 | `01-analysis/modules/cli.md` |
| `enterprise-coderd` | 165 | 74,961 | 165 | 74,961 | `01-analysis/modules/enterprise-coderd.md` |
| `codersdk` | 183 | 60,631 | 179 | 59,270 | `01-analysis/modules/codersdk.md` |
| `provisioner` | 341 | 55,600 | 340 | 55,528 | `01-analysis/modules/provisioner.md` |
| `aibridge` | 211 | 51,298 | 210 | 51,184 | `01-analysis/modules/aibridge.md` |
| `site-modules` | 286 | 42,516 | 284 | 40,651 | `01-analysis/modules/site-modules.md` |
| `scripts` | 255 | 43,491 | 249 | 38,897 | `01-analysis/modules/scripts.md` |
| `site-components` | 255 | 34,668 | 254 | 32,260 | `01-analysis/modules/site-components.md` |
| `helm` | 219 | 24,748 | 216 | 24,730 | `01-analysis/modules/helm.md` |
| `site-api` | 63 | 36,731 | 58 | 21,514 | `01-analysis/modules/site-api.md` |
| `scaletest` | 125 | 24,680 | 124 | 19,621 | `01-analysis/modules/scaletest.md` |
| `tailnet` | 56 | 22,491 | 49 | 18,041 | `01-analysis/modules/tailnet.md` |
| `enterprise-cli` | 111 | 17,120 | 110 | 16,069 | `01-analysis/modules/enterprise-cli.md` |
| `coderd-notifications` | 134 | 15,172 | 133 | 15,090 | `01-analysis/modules/coderd-notifications.md` |
| `coderd-rbac` | 54 | 16,143 | 52 | 14,873 | `01-analysis/modules/coderd-rbac.md` |
| `enterprise-core` | 29 | 14,872 | 29 | 14,872 | `01-analysis/modules/enterprise-core.md` |
| `coderd-httpmw` | 79 | 14,415 | 78 | 14,331 | `01-analysis/modules/coderd-httpmw.md` |
| `coderd-provisionerdserver` | 12 | 12,405 | 12 | 12,405 | `01-analysis/modules/coderd-provisionerdserver.md` |
| `meta-github` | 60 | 12,151 | 60 | 12,151 | `01-analysis/modules/meta-github.md` |
| `coderd-externalauth` | 25 | 10,866 | 25 | 10,866 | `01-analysis/modules/coderd-externalauth.md` |
| `examples` | 86 | 13,028 | 82 | 10,132 | `01-analysis/modules/examples.md` |
| `coderd-workspaceapps` | 21 | 9,825 | 21 | 9,825 | `01-analysis/modules/coderd-workspaceapps.md` |
| `site-testHelpers` | 22 | 9,114 | 21 | 9,114 | `01-analysis/modules/site-testHelpers.md` |
| `root` | 40 | 11,447 | 36 | 7,099 | `01-analysis/modules/root.md` |
| `coderd-coderdtest` | 22 | 6,831 | 22 | 6,831 | `01-analysis/modules/coderd-coderdtest.md` |
| `site-utils` | 71 | 6,499 | 71 | 6,499 | `01-analysis/modules/site-utils.md` |
| `site-e2e` | 54 | 7,888 | 52 | 5,980 | `01-analysis/modules/site-e2e.md` |
| `meta-claude` | 39 | 5,598 | 39 | 5,598 | `01-analysis/modules/meta-claude.md` |
| `vpn` | 19 | 8,154 | 18 | 4,885 | `01-analysis/modules/vpn.md` |
| `coderd-telemetry` | 2 | 4,787 | 2 | 4,787 | `01-analysis/modules/coderd-telemetry.md` |
| `enterprise-tailnet` | 13 | 4,766 | 13 | 4,766 | `01-analysis/modules/enterprise-tailnet.md` |
| `coderd-prometheusmetrics` | 14 | 4,566 | 14 | 4,566 | `01-analysis/modules/coderd-prometheusmetrics.md` |
| `coderd-httpapi` | 23 | 4,099 | 23 | 4,099 | `01-analysis/modules/coderd-httpapi.md` |
| `provisionerd` | 14 | 6,869 | 12 | 4,093 | `01-analysis/modules/provisionerd.md` |
| `site-root` | 28 | 17,619 | 27 | 4,072 | `01-analysis/modules/site-root.md` |
| `testutil` | 53 | 4,025 | 53 | 4,025 | `01-analysis/modules/testutil.md` |
| `coderd-healthcheck` | 18 | 3,732 | 18 | 3,732 | `01-analysis/modules/coderd-healthcheck.md` |
| `coderd-idpsync` | 9 | 3,617 | 9 | 3,617 | `01-analysis/modules/coderd-idpsync.md` |
| `site-theme` | 56 | 3,608 | 55 | 3,608 | `01-analysis/modules/site-theme.md` |
| `provisionersdk` | 27 | 10,262 | 25 | 3,530 | `01-analysis/modules/provisionersdk.md` |
| `site-static` | 3,981 | 3,528 | 167 | 3,528 | `01-analysis/modules/site-static.md` |
| `site-hooks` | 22 | 3,510 | 22 | 3,510 | `01-analysis/modules/site-hooks.md` |
| `coderd-util` | 31 | 2,963 | 31 | 2,963 | `01-analysis/modules/coderd-util.md` |
| `coderd-cryptokeys` | 8 | 2,827 | 8 | 2,827 | `01-analysis/modules/coderd-cryptokeys.md` |
| `enterprise-wsproxy` | 7 | 2,827 | 7 | 2,827 | `01-analysis/modules/enterprise-wsproxy.md` |
| `site-src-other` | 26 | 5,915 | 15 | 2,703 | `01-analysis/modules/site-src-other.md` |
| `meta-agents` | 29 | 2,505 | 29 | 2,505 | `01-analysis/modules/meta-agents.md` |
| `enterprise-audit` | 13 | 2,430 | 13 | 2,430 | `01-analysis/modules/enterprise-audit.md` |
| `coderd-schedule` | 9 | 2,150 | 9 | 2,150 | `01-analysis/modules/coderd-schedule.md` |
| `coderd-aibridge` | 17 | 10,972 | 15 | 2,109 | `01-analysis/modules/coderd-aibridge.md` |
| `enterprise-scaletest` | 6 | 2,003 | 6 | 2,003 | `01-analysis/modules/enterprise-scaletest.md` |
| `pty` | 18 | 1,907 | 18 | 1,907 | `01-analysis/modules/pty.md` |
| `site-scripts` | 6 | 1,753 | 6 | 1,753 | `01-analysis/modules/site-scripts.md` |
| `site-contexts` | 10 | 1,719 | 10 | 1,719 | `01-analysis/modules/site-contexts.md` |
| `support` | 4 | 1,687 | 4 | 1,687 | `01-analysis/modules/support.md` |
| `contributing` | 6 | 1,685 | 6 | 1,685 | `01-analysis/modules/contributing.md` |
| `coderd-audit` | 7 | 1,244 | 7 | 1,244 | `01-analysis/modules/coderd-audit.md` |
| `offlinedocs` | 17 | 6,902 | 14 | 1,086 | `01-analysis/modules/offlinedocs.md` |
| `coderd-files` | 6 | 863 | 6 | 863 | `01-analysis/modules/coderd-files.md` |
| `enterprise-provisionerd` | 2 | 841 | 2 | 841 | `01-analysis/modules/enterprise-provisionerd.md` |
| `coderd-jwtutils` | 3 | 749 | 3 | 749 | `01-analysis/modules/coderd-jwtutils.md` |
| `archive` | 7 | 637 | 5 | 637 | `01-analysis/modules/archive.md` |
| `cryptorand` | 8 | 634 | 8 | 634 | `01-analysis/modules/cryptorand.md` |
| `coderd-devtunnel` | 3 | 610 | 3 | 610 | `01-analysis/modules/coderd-devtunnel.md` |
| `dogfood` | 24 | 601 | 19 | 601 | `01-analysis/modules/dogfood.md` |
| `cmd` | 3 | 431 | 3 | 431 | `01-analysis/modules/cmd.md` |
| `coderd-gitsshkey` | 3 | 337 | 3 | 337 | `01-analysis/modules/coderd-gitsshkey.md` |
| `buildinfo` | 8 | 336 | 8 | 336 | `01-analysis/modules/buildinfo.md` |
| `.devcontainer` | 7 | 287 | 6 | 261 | `01-analysis/modules/.devcontainer.md` |
| `site-storybook` | 6 | 229 | 4 | 229 | `01-analysis/modules/site-storybook.md` |
| `apiversion` | 3 | 204 | 3 | 204 | `01-analysis/modules/apiversion.md` |
| `.vscode` | 3 | 139 | 3 | 139 | `01-analysis/modules/.vscode.md` |
| `httpmw` | 2 | 119 | 2 | 119 | `01-analysis/modules/httpmw.md` |
| `coderd-appearance` | 1 | 42 | 1 | 42 | `01-analysis/modules/coderd-appearance.md` |

## Largest 25 Files by Line Count
| File | Lines | Language | Category | Policy |
|---|---:|---|---|---|
| `coderd/database/queries.sql.go` | 44,263 | Go | GENERATED | STRUCTURED |
| `coderd/apidoc/docs.go` | 37,631 | Go | GENERATED | STRUCTURED |
| `coderd/apidoc/swagger.json` | 34,814 | JSON | GENERATED | STRUCTURED |
| `docs/reference/api/schemas.md` | 23,953 | Markdown | DOCS | FULL |
| `coderd/database/querier_test.go` | 21,109 | Go | TEST | FULL |
| `coderd/exp_chats_test.go` | 19,692 | Go | TEST | FULL |
| `docs/images/oidc-sequence-diagram.svg` | 15,136 | SVG | DOCS | FULL |
| `coderd/x/chatd/chatd_test.go` | 15,068 | Go | TEST | FULL |
| `site/pnpm-lock.yaml` | 13,547 | YAML | LOCKFILE | STRUCTURED |
| `coderd/database/dbmock/dbmock.go` | 13,529 | Go | GENERATED | STRUCTURED |
| `site/src/api/typesGenerated.ts` | 13,237 | TypeScript | GENERATED | STRUCTURED |
| `coderd/database/dbauthz/dbauthz.go` | 10,098 | Go | SOURCE | FULL |
| `coderd/exp_chats.go` | 9,710 | Go | SOURCE | FULL |
| `coderd/aibridge/prices/data/prices.json` | 8,850 | JSON | DATA_FIXTURE | STRUCTURED |
| `coderd/database/dbauthz/dbauthz_test.go` | 8,522 | Go | TEST | FULL |
| `agent/proto/agent.pb.go` | 8,287 | Go | GENERATED | STRUCTURED |
| `coderd/database/dbmetrics/querymetrics.go` | 7,370 | Go | GENERATED | STRUCTURED |
| `coderd/database/models.go` | 7,291 | Go | GENERATED | STRUCTURED |
| `coderd/workspaces_test.go` | 7,205 | Go | TEST | FULL |
| `enterprise/coderd/aibridge_test.go` | 7,005 | Go | TEST | FULL |
| `provisionersdk/proto/provisioner.pb.go` | 6,582 | Go | GENERATED | STRUCTURED |
| `site/src/pages/AgentsPage/components/ChatConversation/chatStore.test.tsx` | 6,466 | TypeScript | TEST | FULL |
| `site/src/api/queries/chats.test.ts` | 6,096 | TypeScript | TEST | FULL |
| `coderd/database/dump.sql` | 6,074 | SQL | GENERATED | STRUCTURED |
| `codersdk/deployment.go` | 5,884 | Go | SOURCE | FULL |
