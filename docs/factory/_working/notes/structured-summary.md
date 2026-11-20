# Structured File Provenance & Extraction Summary (A3 STRUCTURED)
Pack version: 1 | Generated: 2026-11-20T12:25:00-05:00 | Source: https://github.com/coder/coder.git@56da8be1c13caa6453fe2f69b74ae3ccd2eb1f34 | Status: Draft | Related: [coverage-ledger.csv](../../01-analysis/coverage-ledger.csv)

- Total `STRUCTURED` files parsed and marked `PARSED`: **93** (264,779 lines).

| File | Category | Lines | Provenance / Extracted Summary |
|---|---|---:|---|
| `.devcontainer/tools/devcontainer-cli/package-lock.json` | LOCKFILE | 26 | Lockfile (26 lines) |
| `agent/agentcontainers/acmock/acmock.go` | GENERATED | 287 | Generator: MockGen; latest commit: 6ccd20d45f feat(agent): populate subagent ID for terraform-defined devcontainers (#21942) |
| `agent/agentcontainers/dcspec/dcspec_gen.go` | GENERATED | 600 | Generator: dcspec/gen; latest commit: 8ea9f587e8 chore: add import formatting to make fmt/go (#21453) |
| `agent/agentcontainers/dcspec/devContainer.base.schema.json` | DATA_FIXTURE | 771 | JSON object with 7 top-level keys: $schema, description, allowComments, allowTrailingCommas, definitions, oneOf, unevaluatedProperties |
| `agent/agentcontainers/dcspec/doc.go` | GENERATED | 5 | Generator: Code generator; latest commit: 13a3ddd964 fix(agent/agentcontainers): generate devcontainer metadata from schema (#16881) |
| `agent/agentsocket/proto/agentsocket.pb.go` | GENERATED | 2,308 | Generator: protoc-gen-go; latest commit: 27ecd17991 refactor: consolidate agent MCP onto a single persistent engine (#26599) |
| `agent/agentsocket/proto/agentsocket_drpc.pb.go` | GENERATED | 632 | Generator: protoc-gen-go-drpc; latest commit: 992b1ffed1 feat(agent): serve context sources over the agent socket (#26526) |
| `agent/boundarylogproxy/codec/boundary.pb.go` | GENERATED | 286 | Generator: protoc-gen-go; latest commit: 5b7377c375 feat: add Prometheus metrics for boundary log drop reporting (#22521) |
| `agent/proto/agent.pb.go` | GENERATED | 8,287 | Generator: protoc-gen-go; latest commit: 58276d2170 feat(agent): publish ACP harnesses in context snapshots (#31060) |
| `agent/proto/agent_drpc.pb.go` | GENERATED | 832 | Generator: protoc-gen-go-drpc; latest commit: cd3692c0c2 feat: add agent-side workspace context sources and Agent API v2.10 PushContextS |
| `aibridge/mcpmock/mcpmock.go` | GENERATED | 114 | Generator: MockGen; latest commit: c8e8b21a88 feat: migrate aibridge injected-MCP proxy to official MCP Go SDK (#28060) |
| `cli/testdata/coder_server_--help.golden` | DATA_FIXTURE | 1,050 | Structured DATA_FIXTURE (1050 lines); head: coder v0.0.0-devel |
| `cli/testdata/server-config.yaml.golden` | DATA_FIXTURE | 1,235 | Structured DATA_FIXTURE (1235 lines); head: mcp: |
| `coderd/aibridge/prices/data/README.md` | GENERATED | 13 | Generator: Code generator; latest commit: 257c6f1dca refactor: move shared AI model UI into `modules/aiModels` (#29040) |
| `coderd/aibridge/prices/data/prices.json` | DATA_FIXTURE | 8,850 | JSON array with 1106 items |
| `coderd/aibridged/aibridgedmock/clientmock.go` | GENERATED | 237 | Generator: MockGen; latest commit: affb359d13 feat: synchronise provider changes with `WatchAIProviders` (#27091) |
| `coderd/aibridged/aibridgedmock/poolmock.go` | GENERATED | 100 | Generator: MockGen; latest commit: c47eb47393 feat: add stateless AI Gateway proxy mode (#29349) |
| `coderd/aibridged/proto/aibridged.pb.go` | GENERATED | 2,843 | Generator: protoc-gen-go; latest commit: 15365c69cf feat: use the resolved organization for AI Gateway budgets and cost (1/2) (#311 |
| `coderd/aibridged/proto/aibridged_drpc.pb.go` | GENERATED | 684 | Generator: protoc-gen-go-drpc; latest commit: affb359d13 feat: synchronise provider changes with `WatchAIProviders` (#27091) |
| `coderd/apidoc/docs.go` | GENERATED | 37,631 | Generator: swaggo/swag; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/apidoc/swagger.json` | GENERATED | 34,814 | Generator: Protobuf/SQLC/OpenAPI/Mock/Snapshot; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/check_constraint.go` | GENERATED | 110 | Generator: scripts/dbgen/main; latest commit: 161b7233d9 feat(coderd): store the organization on AI Gateway interceptions (#31118) |
| `coderd/database/dbmetrics/querymetrics.go` | GENERATED | 7,370 | Generator: scripts/dbgen; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/dbmock/dbmock.go` | GENERATED | 13,529 | Generator: MockGen; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/dump.sql` | GENERATED | 6,074 | Generator: 'make coderd/database/generate'; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/foreign_key_constraint.go` | GENERATED | 187 | Generator: scripts/dbgen/main; latest commit: d1f308d9f3 feat: let organization members turn off organization skills in chats (#31134) |
| `coderd/database/models.go` | GENERATED | 7,291 | Generator: sqlc; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/pubsub/psmock/psmock.go` | GENERATED | 99 | Generator: MockGen; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `coderd/database/querier.go` | GENERATED | 1,905 | Generator: sqlc; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/database/queries.sql.go` | GENERATED | 44,263 | Generator: sqlc; latest commit: 55573833d0 fix(coderd/database): lock the workspaces row when claiming a prebuild (#31518) |
| `coderd/database/unique_constraint.go` | GENERATED | 204 | Generator: scripts/dbgen/main; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `coderd/dynamicparameters/rendermock/rendermock.go` | GENERATED | 71 | Generator: MockGen; latest commit: ddc0e99c69 chore: remove coder_secret Terraform integration (#25512) |
| `coderd/httpmw/loggermw/loggermock/loggermock.go` | GENERATED | 84 | Generator: MockGen; latest commit: 49b34a716a fix: fix slog to always use array of Fields (#21426) |
| `coderd/notifications/notificationsmock/notificationsmock.go` | GENERATED | 82 | Generator: MockGen; latest commit: 70d6efa311 feat: chat auto-archive owner digest notifications (#24643) |
| `coderd/rbac/object_gen.go` | GENERATED | 636 | Generator: typegen/main; latest commit: 7aef110ca2 feat: add workspace secrets table, queries, and RBAC (#30248) |
| `coderd/rbac/scopes_constants_gen.go` | GENERATED | 634 | Generator: Code generator; latest commit: 7aef110ca2 feat: add workspace secrets table, queries, and RBAC (#30248) |
| `coderd/x/chatd/docs.go` | GENERATED | 36 | Generator: Code generator; latest commit: 13bf0e11f1 docs(coderd/x/chatd): define AI provider glossary (#25411) |
| `codersdk/apikey_scopes_gen.go` | GENERATED | 337 | Generator: scripts/apikeyscopesgen; latest commit: 7aef110ca2 feat: add workspace secrets table, queries, and RBAC (#30248) |
| `codersdk/dbenums_gen.go` | GENERATED | 21 | Generator: typegen/main; latest commit: 5b060beeb1 feat: separate connection log methods from app names (#30466) |
| `codersdk/rbacresources_gen.go` | GENERATED | 148 | Generator: typegen/main; latest commit: 7aef110ca2 feat: add workspace secrets table, queries, and RBAC (#30248) |
| `codersdk/workspacesdk/agentconnmock/agentconnmock.go` | GENERATED | 855 | Generator: MockGen; latest commit: f10eabbb0c fix: confine read_skill_file reads to the skill directory (#31462) |
| `enterprise/cli/testdata/coder_server_--help.golden` | DATA_FIXTURE | 1,051 | Structured DATA_FIXTURE (1051 lines); head: coder v0.0.0-devel |
| `examples/examples.gen.json` | GENERATED | 234 | Generator: examplegen; latest commit: 8203b2ebaf feat!: hide Coder Tasks behind the enable-ai-tasks flag (#28008) |
| `examples/monitoring/dashboards/grafana/aibridge/dashboard.json` | DATA_FIXTURE | 1,657 | JSON object with 21 top-level keys: __inputs, __elements, __requires, annotations, editable, fiscalYearStartMonth, graphTooltip, id |
| `examples/monitoring/dashboards/grafana/dashboard.json` | DATA_FIXTURE | 1,005 | JSON object with 23 top-level keys: __inputs, __elements, __requires, annotations, editable, fiscalYearStartMonth, graphTooltip, id |
| `flake.lock` | LOCKFILE | 144 | Nix flake lockfile v7; inputs: drpc, flake-utils, nixpkgs, nixpkgs-pinned, nixpkgs-unstable, pnpm2nix, systems |
| `go.sum` | LOCKFILE | 1,625 | Go checksum lockfile covering 713 unique module paths |
| `helm/ai-gateway/Chart.lock` | LOCKFILE | 6 | Lockfile (6 lines) |
| `helm/coder/Chart.lock` | LOCKFILE | 6 | Lockfile (6 lines) |
| `helm/provisioner/Chart.lock` | LOCKFILE | 6 | Lockfile (6 lines) |
| `mise.lock` | LOCKFILE | 1,050 | Lockfile (1050 lines) |
| `offlinedocs/pnpm-lock.yaml` | LOCKFILE | 5,816 | pnpm lockfile (header: lockfileVersion: '9.0'); ~1253 package/snapshot entries |
| `pnpm-lock.yaml` | LOCKFILE | 1,529 | pnpm lockfile (header: lockfileVersion: '9.0'); ~399 package/snapshot entries |
| `provisioner/terraform/testdata/resources/.terraform.lock.hcl` | LOCKFILE | 72 | Lockfile (72 lines) |
| `provisionerd/proto/provisionerd.pb.go` | GENERATED | 2,269 | Generator: protoc-gen-go; latest commit: df1a910815 chore: remove AI task support from the provisioner protocol (#28790) |
| `provisionerd/proto/provisionerd_drpc.pb.go` | GENERATED | 507 | Generator: protoc-gen-go-drpc; latest commit: d2044c2ee9 chore: update protobuf to reuse file request (#21447) |
| `provisionersdk/proto/provisioner.pb.go` | GENERATED | 6,582 | Generator: protoc-gen-go; latest commit: a115896a58 feat: add script resource address and dependencies to Script (#30451) |
| `provisionersdk/proto/provisioner_drpc.pb.go` | GENERATED | 150 | Generator: protoc-gen-go-drpc; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `scaletest/scaletest_dashboard.json` | DATA_FIXTURE | 5,059 | JSON object with 22 top-level keys: __inputs, __elements, __requires, annotations, editable, fiscalYearStartMonth, graphTooltip, id |
| `scripts/apidocgen/pnpm-lock.yaml` | LOCKFILE | 1,525 | pnpm lockfile (header: lockfileVersion: '9.0'); ~404 package/snapshot entries |
| `scripts/harbor-coder/requirements.lock` | LOCKFILE | 2,508 | Lockfile (2508 lines) |
| `scripts/harbor-coder/template/.terraform.lock.hcl` | LOCKFILE | 42 | Lockfile (42 lines) |
| `scripts/releaser/docs.go` | GENERATED | 519 | Generator: Code generator; latest commit: d5a6047879 docs: restructure Install into the five phase deployment spine (#29304) |
| `site/e2e/google/protobuf/timestampGenerated.ts` | GENERATED | 129 | Generator: protoc-gen-ts_proto; latest commit: 41420aea3c chore: bump ts-proto from 1.164.0 to 1.181.2 in /site (#20080) |
| `site/e2e/provisionerGenerated.ts` | GENERATED | 1,779 | Generator: protoc-gen-ts_proto; latest commit: a115896a58 feat: add script resource address and dependencies to Script (#30451) |
| `site/pnpm-lock.yaml` | LOCKFILE | 13,547 | pnpm lockfile (header: lockfileVersion: '9.0'); ~2729 package/snapshot entries |
| `site/src/api/appFamiliesGenerated.ts` | GENERATED | 14 | Generator: typegen/main; latest commit: 28192213ab feat!: label the VS Code family and report built-in app usage per app (#29906) |
| `site/src/api/chatModelOptionsGenerated.json` | DATA_FIXTURE | 643 | JSON object with 3 top-level keys: general, providers, provider_aliases |
| `site/src/api/countriesGenerated.ts` | GENERATED | 1,001 | Generator: typegen/main; latest commit: 94f5d52fdc chore: adopt markdownlint and markdown-table-formatter for *.md (#15831) |
| `site/src/api/rbacresourcesGenerated.ts` | GENERATED | 322 | Generator: typegen/main; latest commit: 7aef110ca2 feat: add workspace secrets table, queries, and RBAC (#30248) |
| `site/src/api/typesGenerated.ts` | GENERATED | 13,237 | Generator: 'guts'; latest commit: c0f7663e95 feat: support editing queued chat messages (#29215) |
| `site/src/components/FileIcon/seti-icon-theme.json` | DATA_FIXTURE | 2,408 | JSON object with 9 top-level keys: information_for_contributors, fonts, iconDefinitions, file, fileExtensions, fileNames, languageIds, light |
| `site/src/modules/aiModels/knownModels/catalog.ts` | GENERATED | 164 | Generator: Protobuf/SQLC/OpenAPI/Mock/Snapshot; latest commit: b6dc7158b4 feat: use the Anthropic computer use toolset for Claude 4.8 and later (#31521) |
| `site/src/modules/aiModels/knownModels/knownModelsGenerated.json` | DATA_FIXTURE | 1,701 | JSON object with 7 top-level keys: anthropic, azure, bedrock, google, openai, openrouter, vercel |
| `site/src/vendor/LICENSE` | VENDORED | 21 | Structured VENDORED (21 lines); head: MIT License |
| `site/src/vendor/message-scroller/components.tsx` | VENDORED | 546 | Structured VENDORED (546 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/geometry.ts` | VENDORED | 391 | Structured VENDORED (391 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/index.ts` | VENDORED | 36 | Structured VENDORED (36 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/stores.ts` | VENDORED | 101 | Structured VENDORED (101 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/types.ts` | VENDORED | 261 | Structured VENDORED (261 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/use-message-scroller-commands.ts` | VENDORED | 338 | Structured VENDORED (338 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/use-message-scroller-controller.ts` | VENDORED | 1,093 | Structured VENDORED (1093 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/use-message-scroller-refs.ts` | VENDORED | 198 | Structured VENDORED (198 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/message-scroller/utils.ts` | VENDORED | 15 | Structured VENDORED (15 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `site/src/vendor/use-render/index.ts` | VENDORED | 212 | Structured VENDORED (212 lines); head: // Vendored from @shadcn/react 0.3.0 (MIT; see LICENSE in si |
| `tailnet/proto/tailnet.pb.go` | GENERATED | 3,052 | Generator: protoc-gen-go; latest commit: 3aeb7f85d9 feat: correlate coder CLI workspace sessions with client_session_id (#28313) |
| `tailnet/proto/tailnet_drpc.pb.go` | GENERATED | 366 | Generator: protoc-gen-go-drpc; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `tailnet/tailnettest/coordinateemock.go` | GENERATED | 93 | Generator: MockGen; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `tailnet/tailnettest/coordinatormock.go` | GENERATED | 100 | Generator: MockGen; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `tailnet/tailnettest/subscriptionmock.go` | GENERATED | 69 | Generator: MockGen; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `tailnet/tailnettest/workspaceupdatesprovidermock.go` | GENERATED | 72 | Generator: MockGen; latest commit: 1336925c9f feat(flake.nix): switch dogfood dev image to buildNixShellImage from dockerTool |
| `tailnet/testdata/tailscale_derpmap.json` | DATA_FIXTURE | 698 | JSON object with 1 top-level keys: Regions |
| `vpn/vpn.pb.go` | GENERATED | 3,269 | Generator: protoc-gen-go; latest commit: 2261f26ead fix(vpn): remove unused success field from WakeResponse (#27202) |
