# Module: root (.)
Pack version: 1 | Generated: 2026-11-20T12:28:30-05:00 | Status: Draft
Source 9839406ff7c97859434761d2a356d7b07183502d | Files 40 | Lines 11447 | Lines read 7099

## Purpose

Contains the repository-wide build system (`Makefile`), Go/Node/Nix/Mise dependency manifests, Docker Compose stacks, standalone installer (`install.sh`), linters/formatters, licensing, security/contribution policies, agent instructions, and metadata descriptors [E: Makefile:L1-L353 · build-fat] [E: go.mod:L1-L156 · module] [E: flake.nix:L1-L452 · devShells] [E: install.sh:L1-L873 · main].

## Public interface

- **Make targets (`Makefile`)**:
  - Build/release: `build-fat` (`.DEFAULT_GOAL`, aliased `build-full`, `build`), `build-slim`, `release`, `install`, `clean`, `build/.bin/develop`, `build/coder_<os>_<arch>`, `build/coder-slim_<os>_<arch>`, `build/coder_<version>_<os>_<arch>.(tar.gz|zip|apk|deb|rpm|tag)`, `build/coder_<version>_windows_amd64_installer.exe`, `build/(coder|provisioner|ai-gateway)_helm(_<version>)?.tgz`, `build/coder_docs_<version>.tgz` [E: Makefile:L15-L655 · release].
  - Codegen: `gen`, `gen/db`, `gen/golden-files`, `gen/mark-fresh`, `gen/docs-manifest`, `gen/aibridge-prices`, `clean/golden-files`, `update-terraform-testdata` [E: Makefile:L1153-L1654 · gen].
  - Lint & format: `fmt`, `fmt-light`, `fmt/(go|ts|biome|terraform|shfmt|markdown|docs-manifest)`, `lint`, `lint-light`, `lint/(shellcheck|go|go/new-code|ts|examples|helm|site-icons|markdown|docs-html|docs-manifest|docs-redirects|style-claims|check-scopes|check-experiment-keys|migrations|bootstrap|architecture|emdash|agents|mise-versions|docs-gen-filter|actions|typos|prose)` [E: Makefile:L663-L988 · lint].
  - Hooks & tests: `pre-commit`, `pre-commit-light`, `pre-push`, `test`, `test-race`, `test-cli`, `test-js`, `test-storybook`, `test-e2e`, `test-migrations`, `test-postgres-docker`, `test-tailnet-integration`, `test-timings`, `test-clean`, `sqlc-(push|verify|vet)`, `count-test-databases` [E: Makefile:L1033-L1937 · test].
- **Root npm scripts (`package.json`)**: `format-docs`, `lint-docs`, `check-docs`, `storybook` [E: package.json:L6-L11 · scripts].
- **Installer CLI (`install.sh`)**: Accepts `--dry-run`, `--mainline` / `--edge`, `--stable`, `--version`, `--method [detect|standalone]`, `--prefix`, `--binary-name`, `--rsh`, `--with-terraform`, `--net-admin`, `-h`/`--help`, and optional `[user@host]` [E: install.sh:L27-L75 · usage] [E: install.sh:L297-L388 · main].
- **Compose stacks**:
  - `compose.yaml`: End-user stack (`coder` on port `7080` + `postgres:17` `database`) [E: compose.yaml:L1-L54 · services].
  - `compose.dev.yaml`: Multi-service dev stack (`database`, `init-volumes`, `build-slim`, `coderd` on `3000`, `setup-init`, `setup-users`, `setup-template`, `site` on `8080`, plus profiles `proxy` (`wsproxy` on `3010`) and `multi-org` (`setup-multi-org`, `ext-provisioner`, `setup-multi-org-template`)) [E: compose.dev.yaml:L1-L364 · services].
- **Nix Flake (`flake.nix`, `shell.nix`)**: Exposes `devShells.default`, `formatter`, and packages `site`, `proto_gen_go`, `x86_64-linux`, `aarch64-linux`, `x86_64-darwin`, `aarch64-darwin`, `x86_64-windows`, `aarch64-windows` [E: flake.nix:L414-L451 · outputs] [E: shell.nix:L1-L10 · shellNix].
- **MCP / Backstage / Registry descriptors**:
  - `.mcp.json`: Configures `go-language-server`, `typescript-language-server`, and `storybook` (`http://localhost:6006/mcp`) MCP servers [E: .mcp.json:L1-L41 · mcpServers].
  - `server.json`: MCP Registry manifest (`io.github.coder/coder`) pointing to `https://{coder_hostname}/api/experimental/mcp/http` [E: server.json:L1-L47 · remotes].
  - `catalog-info.yaml`: Backstage `Component` (`coder`, `lifecycle: production`, `owner: rd`) [E: catalog-info.yaml:L1-L10 · metadata].
  - `release.key`: PGP public key block for `Coder Release Signing Key <security@coder.com>` [E: release.key:L1-L52 · release.key].

## Internal structure and key flows

1. **Two-stage fat binary build (`Makefile`)**:
   - `build-slim` compiles `CODER_SLIM_BINARIES` across 7 `OS_ARCHES` (`linux_amd64`, `linux_arm64`, `linux_armv7`, `darwin_amd64`, `darwin_arm64`, `windows_amd64.exe`, `windows_arm64.exe`) via `./scripts/build_go.sh`, copies each into `site/out/bin/coder-<os>-<arch>[.exe]` [E: Makefile:L290-L472 · CODER_ALL_BINARIES].
   - `site/out/bin/coder.sha1` hashes them; `build/coder-slim_<VERSION>.tar` archives them sorted by architecture (`sort -t- -k3`) for Zstd long-distance deduplication; `zstd` compresses to `build/coder-slim_<VERSION>.tar.zst` and copies to `site/out/bin/coder.tar.zst` [E: Makefile:L358-L382 · site/out/bin/coder.tar.zst].
   - `build-fat` builds `site/out/index.html` via `pnpm build` and then compiles fat binaries embedding the static site and slim tarball [E: Makefile:L404-L408 · CODER_FAT_BINARIES] [E: Makefile:L624-L632 · site/out/index.html].
2. **Codegen DAG (`Makefile`)**:
   - `make gen` runs `gen/db` (`dbdump` -> `dump.sql` -> grouped target `&:` running `./coderd/database/generate.sh` -> `dbmock`), `gen/golden-files` (unless `GEN_SKIP_GOLDEN=1`), 8 protobuf/dRPC targets via `./scripts/atomic_protoc.sh`, RBAC/enum/country/appfamily typegen (`_gen/bin/typegen`, `_gen/bin/apikeyscopesgen`), `apitypings`, `apidoc` (`.swaggo` + `swaginit`), `clidocgen`, `docsmanifestgen`, `configdocgen`, `scopesdocgen`, `auditdocgen`, `metricsdocgen`, `modeloptionsgen`, `examplegen`, `gensite`, and `dcspec` [E: Makefile:L1110-L1557 · gen].
   - `atomic_write` stages stdout into `_gen/` temp dirs and optionally formats before `mv` to avoid partial writes under `-j` [E: Makefile:L98-L103 · atomic_write].
3. **Hook & CI parity (`Makefile`)**: `pre-commit` runs `gen fmt` first, checks `git diff --name-only`, then runs `lint lint/typos build/coder-slim_*` and re-checks unstaged changes; `pre-commit-light` skips Go/TS/gen/build [E: Makefile:L1011-L1068 · pre-commit].
4. **Go dependency forks (`go.mod`)**: Declares `go 1.26.10`, 22 `replace` directives (including forks of `tailscale`, `wireguard-go`, `gvisor`, `gliderlabs/ssh`, `pq`, `bubbletea`, `trivy`, `charm.land/fantasy`, `anthropic-sdk-go`, `openai-go/v3`, `terraform-config-inspect`, `afero`, `chroma/v2`, `opencensus-go`, `glog`, `kcp-go`), and 6 `tool` dependencies (`gci`, `swag`, `mockgen`, `goimports`, `gofumpt`, `protoc-gen-go-drpc`) [E: go.mod:L1-L155 · replace] [E: go.mod:L720-L727 · tool].
5. **Installer resolution (`install.sh`)**: Parses flags, optionally recurses over `$RSH` (`ssh`), queries GitHub `/releases/latest` (stable) or `/repos/coder/coder/releases` (mainline strict `MAJOR.MINOR.PATCH`), optionally installs Terraform (`1.17.1`), dispatches by `DISTRO` (`darwin` via `brew`, `debian` `.deb`, `fedora|opensuse` `.rpm`, `alpine` `.apk`, fallback `install_standalone`), and optionally applies `CAP_NET_ADMIN` [E: install.sh:L94-L139 · echo_latest_mainline_version] [E: install.sh:L276-L500 · main].

## Dependencies

- **Go toolchain & libraries**: `go 1.26.10` (`go.mod`, `mise.toml`, `flake.nix` `unstablePkgs.go_1_26`) [E: go.mod:L3 · go] [E: mise.toml:L12 · go] [E: flake.nix:L310 · devShellPackages].
- **JS/Docs toolchain**: `node 22.23.4`, `pnpm 10.33.2`, `bun 1.2.15`, `@biomejs/biome 2.4.10`, `markdownlint-cli2 ^0.16.0`, `markdown-table-formatter ^1.6.1`, `quicktype ^23.0.0` [E: mise.toml:L11-L14 · bun] [E: package.json:L5-L17 · devDependencies].
- **Codegen/infra tools (`mise.toml` & `flake.nix`)**: `protoc 23.4`, `protoc-gen-go 1.30.0`, custom `coder/sqlc`, `golangci-lint v2.0.2`, `terraform 1.17.1`, `helm 3.21.0`, `cosign`, `syft`, `crane`, `vale 3.7.1`, `typos 1.46.1`, `actionlint`, `zizmor`, `nfpm`, `swag`, `shfmt` [E: mise.toml:L17-L102 · tools] [E: flake.nix:L97-L358 · devShellPackages].
- **Container images**: `postgres:17`, `us-docker.pkg.dev/coder-v2-images-public/public/postgres:17`, `codercom/oss-dogfood:latest`, `ghcr.io/coder/coder:latest` [E: compose.yaml:L5-L33 · services] [E: compose.dev.yaml:L8-L44 · services] [E: Makefile:L250 · POSTGRES_IMAGE].

## Data

- Environment template `coder.env` declares `CODER_ACCESS_URL`, `CODER_HTTP_ADDRESS`, `CODER_PG_CONNECTION_URL`, `CODER_TLS_CERT_FILE`, `CODER_TLS_ENABLE`, `CODER_TLS_KEY_FILE` [E: coder.env:L1-L11 · CODER_ACCESS_URL].
- Lockfiles (`flake.lock`, `go.sum`, `mise.lock`, `pnpm-lock.yaml`) pin reproducible dependency hashes (categorized `STRUCTURED`) [E: flake.nix:L1-L452 · inputs] [E: mise.toml:L7 · lockfile].
- `LICENSE` (AGPLv3, 661 lines) and `LICENSE.enterprise` (commercial/source-available terms for `enterprise/`, prohibiting circumvention of license key checks and requiring Coder Terms of Service in production) [E: LICENSE:L1-L661 · LICENSE] [E: LICENSE.enterprise:L1-L31 · Acceptance].
- `CODEOWNERS` assigns mandatory reviewers for versioned proto APIs, `coderd/files/`, `coderd/rbac/policy.rego`, `coderd/schedule/autostop.go`, `coderd/usage/`, `.github/`, AI provider SQL/SDK/pricing files, and docs linting/publishing [E: CODEOWNERS:L1-L66 · CODEOWNERS].

## Configuration

- **Go linting**: `.golangci.yaml` enables 31 linters including `depguard` (`aibridge` import isolation allowing only stdlib, `aibridge`, and `buildinfo`; denying `log/slog` in favor of `cdr.dev/slog/v3`), `exhaustruct` on `httpmw.\w+` and DB mutating `Params`, `gocritic` `ruleguard` (`scripts/rules.go`), `revive`, `paralleltest`, `tparallel`, `usetesting` (`os-setenv: true`), and `goimports` formatter [E: .golangci.yaml:L1-L226 · linters]. `.golangci.new-code.yaml` adds incremental `--new-from-merge-base` enforcement for `errcheck` (`check-blank`), `forbidigo` (banning `time.Sleep` in tests), and `nolintlint` [E: .golangci.new-code.yaml:L1-L49 · linters].
- **Frontend/CSS linting**: `biome.jsonc` configures VCS integration, excludes `pnpm-lock.yaml` and Go-template `static/*.html`, disables rules owned by `oxlint`, restricts imports of `react.forwardRef`, raw `@pierre/diffs` parsers (choke point `DiffViewer/parseDiff.ts`), raw `sonner.toast` (choke point `components/Toaster/toast.ts`), and bare `lodash`, and enables `css.parser.tailwindDirectives` [E: biome.jsonc:L1-L137 · linter].
- **Docs linting**: `.markdownlint.jsonc` configures `MD010` (`spaces_per_tab: 4`) and disables `MD013`, `MD033`, `MD034`, `MD041`, `MD052`, `MD055`, `MD056` [E: .markdownlint.jsonc:L1-L31 · MD010]; `.markdownlint-cli2.jsonc` ignores `PLAN.md` and synced Vale packages [E: .markdownlint-cli2.jsonc:L1-L11 · ignores]; `.vale.ini` enforces `Coder` style rules, rolls out `Coder.OneSentencePerLine` per directory, and suppresses specific rules on generated CLI/API reference docs and `docs/.style/style-guide/**` [E: .vale.ini:L28-L114 · StylesPath].
- **Git/Docker/Editor**: `.editorconfig` (LF, UTF-8, tab default, 2-space YAML/TF/Nix/proto, 4-space `dump.sql` and 4-tab `queries/*.sql` + `migrations/*.sql`) [E: .editorconfig:L1-L28 · root]; `.gitattributes` (LF checkout, binary/raw SMTP golden exemptions, `linguist-generated=true` markers) [E: .gitattributes:L1-L54 · linguist-generated]; `.gitignore` (build outputs, test results, `.harbor-coder/`, Vale synced packages, `AGENTS.local.md`, `license.txt`, `PLAN.md`) [E: .gitignore:L1-L145 · .gitignore]; `.dockerignore` (strict allowlist permitting only `dogfood/coder/ubuntu-26.04/**`) [E: .dockerignore:L15-L23 · .dockerignore]; `.git-blame-ignore-revs` (2 formatting commits) [E: .git-blame-ignore-revs:L1-L7 · .git-blame-ignore-revs]; `.swaggo` (5 type replacements for Swagger) [E: .swaggo:L1-L10 · replace].

## Side effects

- `Makefile` runs `mkdir -p build site/out/bin` unconditionally at parse time (`$(shell mkdir -p build site/out/bin)`) and executes `./scripts/version.sh` and `go env` on every Make invocation [E: Makefile:L242-L247 · VERSION].
- `make clean` runs `rm -rf build/ site/build/ site/out/ _gen/bin` and `git restore site/out/` [E: Makefile:L339-L343 · clean].
- `make test-postgres-docker` starts a detached privileged-memory (`--memory 16GB`, `--tmpfs /tmp`) `postgres:17` container on host port `5432` [E: Makefile:L1789-L1850 · test-postgres-docker].
- `install.sh` downloads release packages/tarballs into `${CACHE_DIR}`, writes binaries to `/usr/local/bin` (with `sudo`/`doas`/`su`), installs system packages (`dpkg`, `rpm`, `apk`, `brew`), and optionally runs `setcap CAP_NET_ADMIN=+ep` [E: install.sh:L502-L699 · install_standalone].
- `compose.dev.yaml` mounts `/var/run/docker.sock` and runs `chown -R 1000:1000` as `0:0` on named caches via `init-volumes` [E: compose.dev.yaml:L23-L65 · init-volumes].

## Error handling and resilience

- `Makefile` sets `SHELL := bash`, `.SHELLFLAGS := -ceu`, `.ONESHELL:`, `.DELETE_ON_ERROR:`, `.PRECIOUS:` (protecting 46+ tracked generated artifacts from deletion on Ctrl-C), and `atomic_write` temp staging [E: Makefile:L18-L103 · atomic_write].
- `Makefile` retries `docker pull` up to 2 extra times in `test-postgres-docker` and warns if PostgreSQL is already listening on `127.0.0.1:5432` [E: Makefile:L1796-L1813 · test-postgres-docker].
- `install.sh` sets `set -eu`, validates HTTP `200` from GitHub endpoints, resumes partial downloads with `curl -C -` via `.incomplete` temp files, and removes existing target binaries before copying to avoid ETXTBSY (`issues/2086`) [E: install.sh:L2-L127 · echo_latest_mainline_version] [E: install.sh:L550-L694 · fetch].

## Tests

- No unit test files live directly in `root` (`0` `*_test.go`); instead `Makefile` orchestrates Go (`gotestsum`, `-tags=testsmallbatch`, `-race`, `test-timings`), JS (`pnpm test:ci`), Storybook (`vitest run --project=storybook`), Playwright e2e (`test-e2e`), migration tests (`test-migrations`), and Tailnet integration tests (`test-tailnet-integration`) [E: Makefile:L1656-L1930 · test].

## Features implemented here

- Multi-arch fat/slim binary & OS package build pipeline, deterministic polyglot codegen DAG, dev/prod Docker Compose environments, Nix/Mise toolchain pinning, self-service OS installer, and repository governance/linting rules [E: Makefile:L1-L1937 · release] [E: install.sh:L1-L873 · main] [E: AGENTS.md:L1-L96 · Workflow].

## Markers

- `.markdownlint.jsonc`: `TODO` for `scripts/release/generate_release_notes.sh` MD041 compliance and `TODO` for MD056 auto-generated markdown tables [E: .markdownlint.jsonc:L18-L28 · MD041].
- `biome.jsonc`: `TODO` for `useUniqueElementIds`, `TODO` for `noNestedComponentDefinitions`, and `TODO` for `noImportantStyles` [E: biome.jsonc:L30-L95 · linter].
- `AGENTS.md` / `CLAUDE.md` / `.cursorrules`: Documents `TODO` marker convention for `coderd/x/chatd/ARCHITECTURE.md` [E: AGENTS.md:L75-L76 · Repository guardrails].

## Findings

1. **`install.sh` armv7 Terraform unzip filename mismatch**: `with_terraform()` fetches `terraform_${TERRAFORM_VERSION}_${OS}_${TERRAFORM_ARCH}.zip` (where `TERRAFORM_ARCH=arm` on `armv7l`), but line 591 unzips `terraform_${TERRAFORM_VERSION}_${OS}_${ARCH}.zip` (where `ARCH=armv7`), causing extraction to fail on 32-bit ARM hosts [E: install.sh:L580-L591 · with_terraform] [E: install.sh:L782-L802 · terraform_arch].
2. **`install.sh` `--net-admin` skipped on standalone installs and ignores `--binary-name`**: When `METHOD=standalone` (including `--prefix`, `--binary-name`, or macOS `--version`/`--stable`), `main()` calls `exit 0` at line 468 before reaching `cap_net_admin` at line 497; additionally, `cap_net_admin()` hardcodes `command -v coder` instead of `$STANDALONE_BINARY_NAME` [E: install.sh:L465-L499 · main] [E: install.sh:L510 · cap_net_admin].
3. **`install.sh` installs unverified packages/binaries**: `install_apk()` passes `--allow-untrusted` to `apk add`, and `install_deb()`, `install_rpm()`, and `install_standalone()` perform no GPG signature or SHA-256 checksum verification against `release.key` or release checksums [E: install.sh:L621-L699 · install_apk].
4. **`install.sh` remote `--rsh` flag quoting bug**: `main()` collapses `ALL_FLAGS` into a single quoted string `"$ALL_FLAGS"` and `"$RSH_ARGS"` when piping over `prefix "$RSH_ARGS" "$RSH" "$RSH_ARGS" sh -s`, breaking multi-flag or multi-arg remote invocations [E: install.sh:L389-L394 · main].
5. **`flake.nix` Terraform derivation name vs version mismatch and Postgres version drift**: Derivation is named `terraform_1_15_5` on line 193 while downloading `terraform-1.17.1` on lines 216-220; additionally `flake.nix` provides `postgresql_16` while `Makefile`, `compose.yaml`, and `compose.dev.yaml` target Postgres 17 [E: flake.nix:L193-L220 · terraform_1_15_5] [E: flake.nix:L337 · devShellPackages] [E: Makefile:L249 · POSTGRES_VERSION] [E: compose.yaml:L33 · services].
6. **`Makefile` `release` target builds only `coder` Helm chart**: Line 586 defines `charts = coder provisioner ai-gateway`, yet `release` on line 352 only includes `build/coder_helm_$(VERSION).tgz` [E: Makefile:L352 · release] [E: Makefile:L586 · charts].
7. **`Makefile` `helm/ai-gateway` golden target lacks `command -v helm` guard**: Unlike `helm/coder` and `helm/provisioner` golden targets, `helm/ai-gateway/tests/testdata/.gen-golden` invokes `go test` unconditionally without checking for `helm` [E: Makefile:L1601-L1619 · gen/golden-files].
8. **Hardcoded default dev credentials in `compose.dev.yaml`**: `CODER_DEV_ADMIN_PASSWORD` and `CODER_DEV_MEMBER_PASSWORD` default to `SomeSecurePassword!`, and Postgres uses `coder`/`coder` (local dev stack only, `postgres:17` bound internally except `coderd:3000` and `wsproxy:3010`) [E: compose.dev.yaml:L10-L166 · services].
9. **Symlinked agent config files and `AGENTS.md` / `.cursorrules` / `CLAUDE.md`**: `.cursorrules` and `CLAUDE.md` are symlinks to `AGENTS.md` (1 line in git tree, 96 lines resolved), ensuring unified instructions across Cursor, Claude Code, and Codex [E: AGENTS.md:L1-L96 · Workflow] [E: CLAUDE.md:L1 · CLAUDE.md] [E: .cursorrules:L1 · .cursorrules].
10. **`.gitignore` ignores `license.txt` while `compose.dev.yaml` mounts it**: `setup-multi-org` defaults `CODER_DEV_LICENSE_FILE` to `./license.txt`, which is gitignored for local enterprise dev testing [E: compose.dev.yaml:L271-L279 · services] [E: .gitignore:L133 · .gitignore].

## Doc discrepancies

- `.dockerignore:L3` comment refers to `dogfood/coder/ubuntu-{22,26}.04/Dockerfile.base`, whereas lines 18-23 only allow `dogfood/coder/ubuntu-26.04/` (`ubuntu-22.04` is excluded by `**`) [E: .dockerignore:L2-L23 · .dockerignore].
- `install.sh:L485-L490` comments state `"we have no choice but to use npm here"` and `"fall back to npm"`, whereas the code actually runs `install_apk` and `install_standalone` (npm distribution was removed) [E: install.sh:L485-L494 · main].
- `install.sh:L5-L8` header points to `https://github.com/coder/coder#install`, while `README.md` uses `#quickstart` (`## Quickstart`) instead of `#install` [E: install.sh:L5 · install.sh] [E: README.md:L51 · Quickstart].
- `CONTRIBUTING.md:L26-L33` instructs users to run `nix-shell`, while `CONTRIBUTING.md:L19` links `flake.nix` (`shell.nix` wraps `flake.nix` via `flake-compat`) [E: CONTRIBUTING.md:L19-L33 · Nix] [E: shell.nix:L1-L10 · shellNix].
- `README.md:L28` links `pkg.go.dev/github.com/coder/coder` without the `/v2` module path declared in `go.mod:L1` [E: README.md:L28 · README.md] [E: go.mod:L1 · module].
- `AGENTS.md:L57` lists `make build` as the build command; `Makefile:L15` sets `.DEFAULT_GOAL := build-fat` (with `build` as a phony alias for `build-fat` at line 349) [E: AGENTS.md:L57 · Essential commands] [E: Makefile:L15-L350 · build-fat].
- `CONTRIBUTING.md:L84` describes `make build` as `"compiles binaries and release packages"`, whereas `Makefile:L349` aliases `build` to `build-fat` (binaries only; archives/packages/images/helm require `release` or explicit targets) [E: CONTRIBUTING.md:L84 · Development workflow] [E: Makefile:L349-L353 · release].

## Completeness

All 36 FULL files (`7,099` lines) were read completely (`7,099/7,099` lines read, 100%); 4 STRUCTURED lockfiles (`4,348` lines) are deferred to `_working/notes/structured-summary.md` [E: Makefile:L1-L1937 · release] [E: go.mod:L1-L727 · module] [E: install.sh:L1-L873 · main].

## File by file

| file | lines | lines_read | purpose (one line) | key symbols | notes |
|---|---:|---:|---|---|---|
| `.cursorrules` | 1 | 1 | Symlink to `AGENTS.md` providing Cursor repository instructions | `AGENTS.md` | FULL; symlink to `AGENTS.md` (96 lines) |
| `.dockerignore` | 23 | 23 | Allowlist-only Docker build context excluding all paths except `dogfood/coder/ubuntu-26.04` | `dogfood/coder/ubuntu-26.04` | FULL |
| `.editorconfig` | 28 | 28 | Defines LF line endings, UTF-8, and per-language indentation rules | `root`, `indent_style` | FULL |
| `.git-blame-ignore-revs` | 7 | 7 | Lists 2 bulk formatting commits to exclude from `git blame` | `988c9af0`, `95a7c0c4` | FULL |
| `.gitattributes` | 54 | 54 | Enforces LF checkout, SMTP golden `-text`, and `linguist-generated=true` markers | `linguist-generated` | FULL |
| `.gitignore` | 145 | 145 | Ignores build artifacts, test outputs, local caches, Vale synced styles, and dev overrides | `AGENTS.local.md`, `license.txt` | FULL |
| `.golangci.new-code.yaml` | 49 | 49 | Incremental Go linter rules for new code (`errcheck`, `forbidigo` `time.Sleep`, `nolintlint`) | `forbidigo`, `nolintlint` | FULL |
| `.golangci.yaml` | 226 | 226 | Primary Go linter config enabling 31 linters, `depguard` isolation, `ruleguard`, and `goimports` | `depguard`, `exhaustruct`, `revive` | FULL |
| `.markdownlint-cli2.jsonc` | 11 | 11 | Ignores `PLAN.md` and synced third-party Vale style packages in markdownlint-cli2 | `ignores` | FULL |
| `.markdownlint.jsonc` | 31 | 31 | Configures markdownlint rules (`MD010` 4-space tabs, disables `MD013`/`MD033`/`MD034`/`MD041`/`MD052`/`MD055`/`MD056`) | `MD010`, `MD041` | FULL |
| `.mcp.json` | 41 | 41 | Configures `go-language-server`, `typescript-language-server`, and `storybook` MCP servers | `mcpServers` | FULL |
| `.swaggo` | 10 | 10 | Maps `NullTime`, `time.Duration`, `ProvisionerType`, `netip.Addr`, and `NullUUID` for Swagger | `replace` | FULL |
| `.vale.ini` | 114 | 114 | Configures Vale `Coder` style rules and directory/file-specific overrides for docs linting | `StylesPath`, `BasedOnStyles`, `Coder.OneSentencePerLine` | FULL |
| `AGENTS.md` | 96 | 96 | Canonical AI coding agent guidelines, essential commands, and repository guardrails | `Workflow`, `Essential commands`, `Repository guardrails` | FULL |
| `CLAUDE.md` | 1 | 1 | Symlink to `AGENTS.md` providing Claude Code repository instructions | `AGENTS.md` | FULL; symlink to `AGENTS.md` (96 lines) |
| `CODEOWNERS` | 66 | 66 | Maps sensitive API, RBAC, scheduling, usage, AI pricing, CI, and docs paths to owners | `CODEOWNERS` | FULL |
| `CODE_OF_CONDUCT.md` | 52 | 52 | Contributor Covenant v1.4 code of conduct with reporting contact `opensource@coder.com` | `Enforcement` | FULL |
| `CONTRIBUTING.md` | 426 | 426 | Contributor onboarding for Nix/DevContainer/Mise, dev server, PRs, releases, and backports | `Requirements`, `Releases`, `Troubleshooting` | FULL |
| `LICENSE` | 661 | 661 | GNU Affero General Public License v3 (AGPL-3.0) full license text | `AGPL-3.0` | FULL |
| `LICENSE.enterprise` | 31 | 31 | Enterprise license terms governing code under `enterprise/` and license-key protections | `Limitations`, `Additional Terms` | FULL |
| `Makefile` | 1937 | 1937 | Master build, release, codegen, lint, format, pre-commit/pre-push, and test orchestrator | `build-fat`, `build-slim`, `release`, `gen`, `lint`, `pre-commit`, `pre-push`, `test` | FULL |
| `README.md` | 126 | 126 | Project overview, quickstart (`curl install.sh`, `coder server`), docs links, and integrations | `Quickstart`, `Integrations` | FULL |
| `SECURITY.md` | 82 | 82 | Vulnerability disclosure policy (`security@coder.com`), out-of-scope rules, and safe harbor | `Out of Scope`, `Our Commitments` | FULL |
| `biome.jsonc` | 137 | 137 | Biome linter/CSS config with restricted import choke points (`forwardRef`, `@pierre/diffs`, `sonner`, `lodash`) | `noRestrictedImports`, `overrides` | FULL |
| `catalog-info.yaml` | 10 | 10 | Backstage service catalog metadata for `coder` (`owner: rd`, `lifecycle: production`) | `Component` | FULL |
| `coder.env` | 11 | 11 | Sample environment variable template for `coder server` URL, HTTP, Postgres, and TLS settings | `CODER_ACCESS_URL`, `CODER_PG_CONNECTION_URL` | FULL |
| `compose.dev.yaml` | 364 | 364 | Full multi-container development stack (`postgres:17`, `coderd`, `site`, `wsproxy`, `multi-org`) | `database`, `build-slim`, `coderd`, `site`, `wsproxy`, `ext-provisioner` | FULL |
| `compose.yaml` | 54 | 54 | Minimal production-style Docker Compose stack running `coder` and `postgres:17` | `coder`, `database` | FULL |
| `flake.lock` | 144 | 0 | Nix flake lockfile pinning nixpkgs, flake-utils, pnpm2nix, and drpc inputs | `nodes` | STRUCTURED; see `_working/notes/structured-summary.md` |
| `flake.nix` | 452 | 452 | Nix flake defining `devShells.default`, `site`, `proto_gen_go`, and multi-OS/arch `buildFat` packages | `devShellPackages`, `buildSite`, `buildFat`, `sqlc-custom` | FULL |
| `go.mod` | 727 | 727 | Go module `github.com/coder/coder/v2` (`go 1.26.10`) with 20 fork `replace` and 6 `tool` entries | `replace`, `require`, `tool` | FULL |
| `go.sum` | 1625 | 0 | Go module cryptographic checksums lockfile | `go.sum` | STRUCTURED; see `_working/notes/structured-summary.md` |
| `install.sh` | 873 | 873 | POSIX shell installer supporting distro package managers, standalone archives, Terraform, and `cap_net_admin` | `main`, `install_standalone`, `with_terraform`, `cap_net_admin` | FULL |
| `mise.lock` | 1050 | 0 | Mise tool version lockfile with platform download checksums | `tools` | STRUCTURED; see `_working/notes/structured-summary.md` |
| `mise.toml` | 115 | 115 | Pins Go, Node, pnpm, bun, codegen, lint, cloud CLIs, and `[oci]` dogfood image settings | `tools`, `oci` | FULL |
| `package.json` | 29 | 29 | Root workspace npm manifest for docs formatting/linting, Biome, quicktype, and pnpm overrides | `scripts`, `devDependencies`, `pnpm.overrides` | FULL |
| `pnpm-lock.yaml` | 1529 | 0 | Root pnpm lockfile for documentation and Biome devDependencies | `lockfileVersion` | STRUCTURED; see `_working/notes/structured-summary.md` |
| `release.key` | 52 | 52 | ASCII-armored PGP public key block for `Coder Release Signing Key <security@coder.com>` | `PGP PUBLIC KEY BLOCK` | FULL |
| `server.json` | 47 | 47 | MCP Registry server metadata pointing to `/api/experimental/mcp/http` | `remotes`, `_meta` | FULL |
| `shell.nix` | 10 | 10 | `flake-compat` wrapper enabling legacy `nix-shell` entry into `flake.nix` `devShells` | `shellNix` | FULL |
