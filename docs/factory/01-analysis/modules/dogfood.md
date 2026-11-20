# Module Dossier: `dogfood`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `dogfood`

## Purpose

Defines the container build inputs, apt repository pins, GPG keyrings, helper scripts, and `Makefile` used to build Coder's internal dogfood workspace base image (`codercom/oss-dogfood:26.04`) and the VS Code Coder dev image (`codercom/oss-dogfood-vscode-coder:latest`) [E: dogfood/README.md:1-19 · Dogfood workspace images; dogfood/coder/Makefile:1-67 · build-ubuntu-26.04].

## Public interface

- `dogfood/coder/Makefile` targets:
  - `build` (default alias for `build-ubuntu-26.04`): builds the base image then invokes `mise oci build` [E: dogfood/coder/Makefile:43-62 · build-ubuntu-26.04].
  - `build-base-ubuntu-26.04`: builds `dogfood/coder/ubuntu-26.04/Dockerfile.base` as `coderdev/oss-dogfood-base:26.04-local` using the repository root as build context [E: dogfood/coder/Makefile:53-57 · build-base-ubuntu-26.04].
  - `update-keys` / `update-keys-ubuntu-26.04`: executes `./ubuntu-26.04/update-keys.sh` to refresh apt GPG keyrings [E: dogfood/coder/Makefile:64-67 · update-keys-ubuntu-26.04].
- Container images produced:
  - `codercom/oss-dogfood:26.04` / `:latest` (Ubuntu 26.04 amd64 base + `mise.toml`/`mise.lock` OCI layer) [E: dogfood/README.md:6-14 · Dogfood workspace images; dogfood/coder/ubuntu-26.04/Dockerfile.base:1 · FROM].
  - `codercom/oss-dogfood-vscode-coder:latest` (`node:24-slim` image for `vscode-coder` CI/dev) [E: dogfood/README.md:9 · Dogfood workspace images; dogfood/vscode-coder/Dockerfile:1-33 · FROM].
- Wrapper CLI `/usr/local/bin/gh`: wraps `/usr/bin/gh` with `NO_COLOR=1` and `coder external-auth access-token github` fallback when `CODER=true` [E: dogfood/coder/ubuntu-26.04/files/usr/local/bin/gh:11-37 · REAL_GH].

## Internal structure and key flows

1. **Ubuntu 26.04 base image build (`Dockerfile.base`)**:
   - Starts from digest-pinned `ubuntu:26.04`, installs `ca-certificates`, `locales` (`en_US.UTF-8`), and runs `unminimize` to restore man pages [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:1-17 · FROM].
   - Copies `dogfood/coder/ubuntu-26.04/files/` into `/`, installing apt configs, pin preferences, third-party `.list` sources, GPG keyrings, Docker `daemon.json`, `/opt/configure-chrome-flags.sh`, and `/usr/local/bin/gh` [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:19 · COPY].
   - Configures passwordless sudo for `coder`, switches Ubuntu sources to `mirrors.edge.kernel.org/ubuntu/`, installs system/dev packages (including `postgresql-18`, `docker-ce`, `containerd.io`, `google-cloud-cli`, `kubectl`), and holds Docker packages (`apt-mark hold`) [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:23-117 · apt-mark].
   - Installs `google-chrome-stable` (triggering `/opt/configure-chrome-flags.sh` via `DPkg::Post-Invoke`), Rust via `rustup`, latest `docker-buildx` plugin from GitHub Releases, latest `gh` CLI from GitHub Releases, `initdb`/`postgres` alternatives, symlinks for injected `/var/tmp/coder/{coder-cli,code-server}`, systemd unit state (`postgresql` disabled, `docker` and `ssh` enabled), UID 1000 `coder` user (replacing `ubuntu`), SHA-256 verified `mise` (`v2026.5.12`) and Homebrew (`HOMEBREW_INSTALL_COMMIT`), `/etc/mise/conf.d/00-coder-trust.toml`, and SSH settings [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:124-276 · MISE_VERSION].
2. **Headless Chrome wrapper (`configure-chrome-flags.sh`)**: triggered after dpkg operations via `99-chrome-flags`, appends `--use-gl=angle`, `--use-angle=swiftshader`, `--disable-dev-shm-usage`, and related flags idempotently to Chrome `.desktop` `Exec=` lines [E: dogfood/coder/ubuntu-26.04/files/etc/apt/apt.conf.d/99-chrome-flags:1-3 · DPkg::Post-Invoke; dogfood/coder/ubuntu-26.04/files/opt/configure-chrome-flags.sh:10-31 · CHROME_FLAGS].
3. **Apt pinning & keyrings**: `preferences.d/*` assigns `Pin-Priority: 1` to third-party origins by default and elevates only allowlisted packages (`docker-ce` 5:27.*, `docker-ce-cli` 5:27.*, `containerd.io` 1.7.23-1, `docker-buildx-plugin`, `docker-compose-plugin`, `gh`, `google-cloud-cli`, `google-cloud-cli-datastore-emulator`, `kubectl`, `packer`, `terraform`) [E: dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/docker:1-35 · Pin-Priority; dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/google-cloud:1-19 · Pin-Priority]. `update-keys.sh` downloads and dearmors all 5 upstream GPG keys into `files/usr/share/keyrings/` [E: dogfood/coder/ubuntu-26.04/update-keys.sh:18-40 · PROJECT_ROOT].
4. **`vscode-coder` image**: starts from digest-pinned `node:24-slim`, installs minimal headless tooling, downloads latest `gh` CLI `.deb`, enables `corepack` for `pnpm`, sets UID 1000 `coder` user with passwordless sudo, and symlinks `/var/tmp/coder/{coder-cli,code-server}` [E: dogfood/vscode-coder/Dockerfile:1-33 · FROM].

## Dependencies

- Base images: `ubuntu:26.04` (sha256-pinned) and `node:24-slim` (sha256-pinned) [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:1 · FROM; dogfood/vscode-coder/Dockerfile:1 · FROM].
- Host/CI tooling: `docker` or macOS Apple `container` CLI, `mise`, and `scripts/dogfood/mise-oci-wrapper.sh` [E: dogfood/coder/Makefile:15-37 · CONTAINER_RUNTIME].
- Upstream package/release endpoints: `mirrors.edge.kernel.org`, `download.docker.com` (jammy), `packages.cloud.google.com`, `apt.releases.hashicorp.com`, `apt.postgresql.org`, `dl.google.com`, `sh.rustup.rs`, `api.github.com` (`docker/buildx`, `cli/cli`), `github.com/jdx/mise`, `raw.githubusercontent.com/Homebrew/install`, `mirror.gcr.io` [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:29-237 · MISE_VERSION; dogfood/coder/ubuntu-26.04/files/etc/docker/daemon.json:1-3 · registry-mirrors].

## Data

- Five binary `.gpg` keyrings committed under `dogfood/coder/ubuntu-26.04/files/usr/share/keyrings/` (`docker.gpg`, `github-cli.gpg`, `google-cloud.gpg`, `hashicorp.gpg`, `postgresql.gpg`) [E: dogfood/coder/ubuntu-26.04/update-keys.sh:18-39 · gpg_flags].
- External workspace Terraform templates are stored outside this repository in an internal Coder infrastructure repo [E: dogfood/README.md:16-19 · Dogfood workspace images].

## Configuration

- `dogfood/coder/Makefile`: `build_tag` (defaults to current git branch with `/` replaced by `-`), `CONTAINER_RUNTIME` (`container` or `docker` on macOS, `docker` on Linux) [E: dogfood/coder/Makefile:4-20 · build_tag].
- `Dockerfile.base` container environment: `RUSTUP_HOME=/usr/local/rustup`, `CARGO_HOME=/home/coder/.cargo` (after build), `MISE_DATA_DIR=/home/coder/.local/share/mise`, `MISE_SHARED_INSTALL_DIRS=/opt/mise/data/installs`, `NPM_CONFIG_PREFIX=/home/coder/.npm-global`, `GOPRIVATE="coder.com,cdr.dev,go.coder.com,github.com/cdr,github.com/coder"`, `NODE_OPTIONS="--max-old-space-size=8192"` [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:131-276 · GOPRIVATE].
- Apt configuration: `APT::Install-Recommends "0"`, `APT::Install-Suggests "0"`, `APT::Acquire::Retries "3"`, `DPkg::Post-Invoke` hook for Chrome [E: dogfood/coder/ubuntu-26.04/files/etc/apt/apt.conf.d/80-no-recommends:1-6 · APT::Install-Recommends; dogfood/coder/ubuntu-26.04/files/etc/apt/apt.conf.d/80-retries:1 · APT::Acquire::Retries].
- Docker daemon config: `"registry-mirrors": ["https://mirror.gcr.io"]` [E: dogfood/coder/ubuntu-26.04/files/etc/docker/daemon.json:1-3 · registry-mirrors].

## Side effects

- `Dockerfile.base` disables `postgresql` systemd service, enables `docker` and `ssh`, touches `/tmp/.envbuilder-systemctl-enable-docker-ssh-workaround`, deletes `ubuntu` user, creates `coder` UID 1000 with passwordless `sudo`, and enables `PermitUserEnvironment` and `X11Forwarding` in `sshd_config` [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:161-180 · userdel; dogfood/coder/ubuntu-26.04/Dockerfile.base:243-246 · sshd_config].
- `update-keys.sh` overwrites the 5 `.gpg` keyrings in place via `gpg --dearmor --yes` [E: dogfood/coder/ubuntu-26.04/update-keys.sh:13-39 · gpg_flags].

## Error handling and resilience

- `configure-chrome-flags.sh` and `update-keys.sh` run with `set -euo pipefail` [E: dogfood/coder/ubuntu-26.04/files/opt/configure-chrome-flags.sh:8 · CHROME_FLAGS; dogfood/coder/ubuntu-26.04/update-keys.sh:3 · set].
- `/usr/local/bin/gh` wrapper falls back silently on `coder external-auth` failure and execs `/usr/bin/gh` so the real CLI surfaces its own auth error [E: dogfood/coder/ubuntu-26.04/files/usr/local/bin/gh:29-37 · REAL_GH].
- `99-chrome-flags` ignores errors from `/opt/configure-chrome-flags.sh` (`2>/dev/null || true`) so `dpkg` operations cannot be blocked by desktop-file edits [E: dogfood/coder/ubuntu-26.04/files/etc/apt/apt.conf.d/99-chrome-flags:3 · DPkg::Post-Invoke].
- `Dockerfile.base` verifies SHA-256 digests for `mise` and Homebrew installer downloads, while `gh`, `docker-buildx`, `google-chrome-stable`, and `rustup` downloads rely solely on HTTPS transport [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:125-237 · MISE_SHA256].

## Tests

- No unit or shellcheck/bats test files exist inside `dogfood/`. Validation is performed in CI via `.github/workflows/dogfood.yaml` running `make gen`, `fmt`, `lint`, and a Linux build inside the built image [E: dogfood/README.md:11-14 · Dogfood workspace images].

## Features implemented here

- Reproducible Ubuntu 26.04 dogfood workspace base image with sysbox-compatible Docker 27 / containerd 1.7.23 pinning, headless Chrome configuration, `mise` OCI integration, Homebrew, Rust, PostgreSQL 18, and Coder external-auth `gh` wrapper [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:1-276 · FROM; dogfood/coder/ubuntu-26.04/files/usr/local/bin/gh:1-37 · REAL_GH].
- Lightweight Node 24 container base for `vscode-coder` [E: dogfood/vscode-coder/Dockerfile:1-33 · FROM].

## Markers

- Workaround touchfile `/tmp/.envbuilder-systemctl-enable-docker-ssh-workaround` for envbuilder cache probing [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:168-169 · envbuilder].
- `ENG-2842` reference in `/usr/local/bin/gh` setting `NO_COLOR=1` [E: dogfood/coder/ubuntu-26.04/files/usr/local/bin/gh:13-16 · NO_COLOR].

## Findings

1. **Unverified binary/script downloads in `Dockerfile.base` and `vscode-coder/Dockerfile`**: `mise` and Homebrew installer downloads verify pinned SHA-256 checksums, whereas `google-chrome-stable_current_amd64.deb`, `sh.rustup.rs`, `docker-buildx` (`releases/latest`), and `gh` (`releases/latest`) are fetched and installed/executed without checksum or signature verification [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:125-149 · GH_CLI_VERSION; dogfood/vscode-coder/Dockerfile:13-16 · GH_CLI_VERSION].
2. **Stale `github-cli` apt preference and keyring**: `preferences.d/github-cli` and `files/usr/share/keyrings/github-cli.gpg` (updated by `update-keys.sh`) are still maintained even though there is no `sources.list.d/github-cli.list` and `Dockerfile.base` explicitly installs `gh` from GitHub Releases because the apt repo is unreliable [E: dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/github-cli:1-8 · gh; dogfood/coder/ubuntu-26.04/Dockerfile.base:143-149 · GH_CLI_VERSION; dogfood/coder/ubuntu-26.04/update-keys.sh:24-26 · gpg_flags].
3. **Unused apt pins for `packer`, `terraform`, and `google-cloud-cli-datastore-emulator`**: `preferences.d/hashicorp` and `preferences.d/google-cloud` pin these packages, and `sources.list.d/hashicorp.list` targets `noble`, yet none of them are installed in `Dockerfile.base` [E: dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/hashicorp:6-14 · terraform; dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/google-cloud:11-14 · google-cloud-cli-datastore-emulator; dogfood/coder/ubuntu-26.04/Dockerfile.base:30-106 · apt-get].
4. **Redundant `docker-buildx` installation**: `preferences.d/docker` pins `docker-buildx-plugin` (priority 500) even though `apt-get install` does not install `docker-buildx-plugin` (only `apt-mark hold` lists it) and `Dockerfile.base` instead downloads `docker-buildx` directly into `/usr/local/lib/docker/cli-plugins/` [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:110-141 · docker-buildx-plugin; dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/docker:33-35 · docker-buildx-plugin].
5. **`/usr/local/bin/gh` overrides user PATH precedence without checking `realpath`**: Hardcodes `REAL_GH="/usr/bin/gh"`, so if a newer `gh` is installed via Homebrew or `mise` later on `PATH`, `/usr/local/bin/gh` shadows or redirects it to `/usr/bin/gh` depending on `PATH` order (currently `/opt/mise` and `/home/linuxbrew` precede `/usr/local/bin`, bypassing the wrapper if `gh` is installed there) [E: dogfood/coder/ubuntu-26.04/files/usr/local/bin/gh:11 · REAL_GH; dogfood/coder/ubuntu-26.04/Dockerfile.base:261 · PATH].
6. **Stale mirror comment vs actual sed target in `Dockerfile.base`**: Comment on lines 8-10 says config replaces the default mirror with "teraswitch mirror", while line 29 rewrites `ubuntu.sources` to `mirrors.edge.kernel.org/ubuntu/` [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:8-10 · teraswitch; dogfood/coder/ubuntu-26.04/Dockerfile.base:29 · ubuntu.sources].
7. **Unquoted `$TOKEN` check and word-splitting risk in `gh` wrapper**: Line 31 uses `[ -n "$TOKEN" ]` properly, but if `GH_CLI_VERSION` API curl hits GitHub rate limits in `Dockerfile.base` or `vscode-coder/Dockerfile`, `grep | sed` yields an empty string and `dpkg -i` fails late on a 404 HTML payload [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:146-149 · GH_CLI_VERSION; dogfood/vscode-coder/Dockerfile:13-16 · GH_CLI_VERSION].

## Doc discrepancies

- `Dockerfile.base` comments on lines 207 and 224 still point to `dogfood/coder/main.tf`, whereas `dogfood/README.md` states that workspace templates were moved out of this repository into an internal Coder infrastructure repository [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:206-225 · dogfood/coder/main.tf; dogfood/README.md:16-19 · Dogfood workspace images].
- `Dockerfile.base` lines 8-10 reference a "teraswitch mirror", while line 29 configures `mirrors.edge.kernel.org` [E: dogfood/coder/ubuntu-26.04/Dockerfile.base:8-29 · teraswitch].

## Completeness

- Total files in module: `24` (`19` `FULL`, `0` `STRUCTURED`, `5` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `19 / 19` (`601 / 601` lines).
- CATALOG files accounted for via ledger metadata: `5` binary `.gpg` keyrings (`0` text lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `dogfood/README.md` | INFRA | FULL | 19 | 19 | Dogfood image inventory and template split |
| `dogfood/coder/Makefile` | BUILD_CI | FULL | 67 | 67 | Local `build` and `update-keys` targets |
| `dogfood/coder/ubuntu-26.04/Dockerfile.base` | BUILD_CI | FULL | 276 | 276 | Ubuntu 26.04 base image for dogfood workspaces |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/apt.conf.d/80-no-recommends` | INFRA | FULL | 6 | 6 | Disables apt recommended/suggested packages |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/apt.conf.d/80-retries` | INFRA | FULL | 1 | 1 | Sets `APT::Acquire::Retries "3"` |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/apt.conf.d/99-chrome-flags` | INFRA | FULL | 3 | 3 | Post-dpkg hook invoking Chrome flag script |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/docker` | INFRA | FULL | 35 | 35 | Pins Docker 27 and containerd 1.7.23-1 for sysbox |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/github-cli` | INFRA | FULL | 8 | 8 | Apt pin for `gh` (unused by `Dockerfile.base`) |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/google-cloud` | INFRA | FULL | 19 | 19 | Apt pins for `google-cloud-cli`, datastore emulator, `kubectl` |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/preferences.d/hashicorp` | INFRA | FULL | 14 | 14 | Apt pins for `packer` and `terraform` |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/sources.list.d/docker.list` | INFRA | FULL | 6 | 6 | Jammy Docker apt repo for Docker 27 compatibility |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/sources.list.d/google-cloud.list` | INFRA | FULL | 1 | 1 | Google Cloud SDK apt source |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/sources.list.d/hashicorp.list` | INFRA | FULL | 1 | 1 | HashiCorp noble apt source |
| `dogfood/coder/ubuntu-26.04/files/etc/apt/sources.list.d/postgresql.list` | INFRA | FULL | 1 | 1 | PostgreSQL resolute-pgdg apt source |
| `dogfood/coder/ubuntu-26.04/files/etc/docker/daemon.json` | INFRA | FULL | 3 | 3 | Configures `mirror.gcr.io` Docker registry mirror |
| `dogfood/coder/ubuntu-26.04/files/opt/configure-chrome-flags.sh` | INFRA | FULL | 31 | 31 | Idempotently injects headless flags into Chrome `.desktop` |
| `dogfood/coder/ubuntu-26.04/files/usr/local/bin/gh` | INFRA | FULL | 37 | 37 | `gh` wrapper with `coder external-auth` fallback |
| `dogfood/coder/ubuntu-26.04/files/usr/share/keyrings/docker.gpg` | BINARY | CATALOG | 0 | 0 | Binary asset (.gpg, 2760 bytes) |
| `dogfood/coder/ubuntu-26.04/files/usr/share/keyrings/github-cli.gpg` | BINARY | CATALOG | 0 | 0 | Binary asset (.gpg, 4528 bytes) |
| `dogfood/coder/ubuntu-26.04/files/usr/share/keyrings/google-cloud.gpg` | BINARY | CATALOG | 0 | 0 | Binary asset (.gpg, 695 bytes) |
| `dogfood/coder/ubuntu-26.04/files/usr/share/keyrings/hashicorp.gpg` | BINARY | CATALOG | 0 | 0 | Binary asset (.gpg, 1213 bytes) |
| `dogfood/coder/ubuntu-26.04/files/usr/share/keyrings/postgresql.gpg` | BINARY | CATALOG | 0 | 0 | Binary asset (.gpg, 3494 bytes) |
| `dogfood/coder/ubuntu-26.04/update-keys.sh` | INFRA | FULL | 40 | 40 | Refreshes all 5 apt GPG keyrings from upstream |
| `dogfood/vscode-coder/Dockerfile` | BUILD_CI | FULL | 33 | 33 | Node 24 slim workspace image for `vscode-coder` |
