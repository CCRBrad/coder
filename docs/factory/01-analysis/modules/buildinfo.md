# Module: buildinfo (buildinfo/)
Pack version: 1 | Generated: 2026-11-20T12:27:30-05:00 | Status: Draft
Source 9839406ff7c97859434761d2a356d7b07183502d | Files 8 | Lines 336 | Lines read 336

## Purpose

Exposes build-time and VCS metadata (semantic version, dev/RC/slim/embed/AGPL/BoringCrypto flags, Git commit revision, commit timestamp, and GitHub commit URL) plus a placeholder `buildinfo/resources` package for Windows `.syso` resource embedding [E: buildinfo/buildinfo.go:L47-L171 · Version] [E: buildinfo/resources/resources.go:L1-L8 · resources].

## Public interface

- `Version() string`: Returns semver build string (`v<tag>[+<short_rev>]` or `v0.0.0-devel[+<short_rev>]` when `tag == ""`), cached via `sync.Once` [E: buildinfo/buildinfo.go:L49-L70 · Version].
- `VersionsMatch(v1, v2 string) bool`: Returns `true` if either version contains `"v0.0.0"` or if `semver.MajorMinor(v1) == semver.MajorMinor(v2)` [E: buildinfo/buildinfo.go:L76-L84 · VersionsMatch].
- `IsDevVersion(v string) bool`: Checks `strings.Contains(v, "-devel")` [E: buildinfo/buildinfo.go:L86-L88 · IsDevVersion].
- `IsRCVersion(v string) bool`: Checks `strings.Contains(v, "-rc.")` [E: buildinfo/buildinfo.go:L92-L94 · IsRCVersion].
- `IsDev() bool`: Equivalent to `IsDevVersion(Version())` [E: buildinfo/buildinfo.go:L98-L100 · IsDev].
- `IsSlim() bool`: Returns `true` when built with `-tags slim` [E: buildinfo/buildinfo.go:L103-L105 · IsSlim] [E: buildinfo/buildinfo_slim.go:L1-L7 · init].
- `HasSite() bool`: Returns `true` when built with `-tags embed` [E: buildinfo/buildinfo.go:L108-L110 · HasSite] [E: buildinfo/buildinfo_site.go:L1-L7 · init].
- `IsAGPL() bool`: Returns `strings.Contains(agpl, "t")` based on ldflags-injected `agpl` [E: buildinfo/buildinfo.go:L113-L115 · IsAGPL].
- `IsBoringCrypto() bool`: Returns `boring.Enabled()` when built with `boringcrypto`, else `false` [E: buildinfo/buildinfo.go:L117-L119 · IsBoringCrypto] [E: buildinfo/boring.go:L1-L7 · boringcrypto] [E: buildinfo/notboring.go:L1-L5 · boringcrypto].
- `ExternalURL() string`: Returns `https://github.com/coder/coder` or `https://github.com/coder/coder/commit/<revision>` [E: buildinfo/buildinfo.go:L124-L135 · ExternalURL].
- `Time() (time.Time, bool)`: Parses `vcs.time` build setting as `time.RFC3339` [E: buildinfo/buildinfo.go:L138-L148 · Time].
- `Revision() (string, bool)`: Looks up `vcs.revision` in `debug.ReadBuildInfo().Settings` [E: buildinfo/buildinfo.go:L151-L153 · Revision].
- `buildinfo/resources`: Empty package imported for blank side effect so `.syso` files placed there during Windows builds are linked into binaries [E: buildinfo/resources/resources.go:L1-L8 · resources].

## Internal structure and key flows

- **Build-tag toggles**:
  - `buildinfo_slim.go` (`//go:build slim`) sets `slim = true` in `init()` [E: buildinfo/buildinfo_slim.go:L1-L7 · init].
  - `buildinfo_site.go` (`//go:build embed`) sets `site = true` in `init()` [E: buildinfo/buildinfo_site.go:L1-L7 · init].
  - `boring.go` (`//go:build boringcrypto`) sets `boringcrypto = boring.Enabled()`; `notboring.go` (`//go:build !boringcrypto`) sets `boringcrypto = false` [E: buildinfo/boring.go:L1-L7 · boringcrypto] [E: buildinfo/notboring.go:L1-L5 · boringcrypto].
- **Linker flag injection**: Package vars `tag` and `agpl` are injected via `-ldflags` by `scripts/build_go.sh` [E: buildinfo/buildinfo.go:L30-L32 · tag].
- **Lazy build info caching**: `sync.Once` guards `readBuildInfo`, `readExternalURL`, and `readVersion` [E: buildinfo/buildinfo.go:L16-L22 · readBuildInfo].

## Dependencies

- Go standard library: `crypto/boring` (under `boringcrypto` build tag), `fmt`, `runtime/debug`, `strings`, `sync`, `time` [E: buildinfo/boring.go:L5 · boringcrypto] [E: buildinfo/buildinfo.go:L3-L9 · Version].
- External: `golang.org/x/mod/semver` [E: buildinfo/buildinfo.go:L10 · VersionsMatch].
- Test-only: `github.com/stretchr/testify/require` [E: buildinfo/buildinfo_test.go:L7 · TestBuildInfo].

## Data

- Package-level cached state (`buildInfo`, `buildInfoValid`, `externalURL`, `version`) and build-time flags (`slim`, `site`, `tag`, `agpl`, `boringcrypto`) [E: buildinfo/buildinfo.go:L13-L33 · buildInfo] [E: buildinfo/notboring.go:L5 · boringcrypto].
- `buildinfo/resources/.gitignore` excludes temporary `*.syso` artifacts [E: buildinfo/resources/.gitignore:L1 · .gitignore].

## Configuration

- Build tags: `slim`, `embed`, `boringcrypto` [E: buildinfo/buildinfo_slim.go:L1 · init] [E: buildinfo/buildinfo_site.go:L1 · init] [E: buildinfo/boring.go:L1 · boringcrypto].
- Linker flags (`-X github.com/coder/coder/v2/buildinfo.tag=...` and `...agpl=true|false`) [E: buildinfo/buildinfo.go:L30-L32 · tag].

## Side effects

- `init()` in `buildinfo_slim.go` and `buildinfo_site.go` mutates package globals `slim` and `site` [E: buildinfo/buildinfo_slim.go:L5-L7 · init] [E: buildinfo/buildinfo_site.go:L5-L7 · init].
- `Version()`, `ExternalURL()`, `Time()`, and `Revision()` trigger `debug.ReadBuildInfo()` once via `sync.Once` [E: buildinfo/buildinfo.go:L157-L163 · find].

## Error handling and resilience

- `find(key)` panics if `debug.ReadBuildInfo()` returns `false` (`!buildInfoValid`) [E: buildinfo/buildinfo.go:L161-L163 · find].
- `Time()` panics if `vcs.time` cannot be parsed as `time.RFC3339` [E: buildinfo/buildinfo.go:L143-L146 · Time].

## Tests

- `buildinfo/buildinfo_test.go` (`130` lines) tests `Version()`, `ExternalURL()`, `Time()` (asserting invalid under `go test`), `VersionsMatch` (7 table cases), and `IsRCVersion` (8 table cases) [E: buildinfo/buildinfo_test.go:L13-L130 · TestBuildInfo].
- Missing unit tests for `IsDevVersion`, `IsDev`, `IsSlim`, `HasSite`, `IsAGPL`, `IsBoringCrypto`, `Revision`, and tag-injected `Version()` paths [E: buildinfo/buildinfo_test.go:L13-L130 · TestIsRCVersion].

## Features implemented here

- Version reporting, client/server major.minor compatibility checks, RC/dev/slim/AGPL/site/BoringCrypto build introspection, and Windows resource embedding hook [E: buildinfo/buildinfo.go:L47-L153 · VersionsMatch] [E: buildinfo/resources/resources.go:L1-L8 · resources].

## Markers

None (`TODO`, `FIXME`, `HACK`, `XXX` count: `0`) [E: buildinfo/buildinfo.go:L1-L171 · Version].

## Findings

1. **Unchecked slice length in `Version()`**: `revision = "+" + revision[:7]` panics with slice bounds out of range if `vcs.revision` is present and shorter than 7 characters [E: buildinfo/buildinfo.go:L51-L54 · Version].
2. **Loose `IsAGPL()` check**: `IsAGPL()` checks `strings.Contains(agpl, "t")` instead of `agpl == "true"`, meaning any string containing `'t'` (for example `"not"`) evaluates to `true` [E: buildinfo/buildinfo.go:L113-L115 · IsAGPL].
3. **`VersionsMatch` treats any version containing `"v0.0.0"` as matching**: `strings.Contains(v1, noVersion)` matches `"v1.0.0-v0.0.0"` or `"v0.0.0"` even outside `-devel` [E: buildinfo/buildinfo.go:L79-L81 · VersionsMatch].
4. **Hardcoded GitHub repository URL**: `ExternalURL()` hardcodes `https://github.com/coder/coder` [E: buildinfo/buildinfo.go:L126 · ExternalURL].

## Doc discrepancies

- `buildinfo/buildinfo.go:L155-L156` doc comment states `// find panics if a setting with the specific key was not found in the build info.`, which contradicts the implementation: `find` panics only if `debug.ReadBuildInfo()` fails (`!buildInfoValid`), and returns `"", false` when a setting key is not found [E: buildinfo/buildinfo.go:L155-L171 · find].
- `buildinfo/buildinfo.go:L122-L123` doc comment states `ExternalURL()` links directly to a release for production builds and to a commit for development builds, whereas the implementation always links to `/commit/<revision>` when `Revision()` is valid and never constructs a release URL [E: buildinfo/buildinfo.go:L121-L135 · ExternalURL].

## Completeness

All 8 files (`8` FULL, `336` lines) were read completely (`336/336` lines read, 100%) [E: buildinfo/buildinfo.go:L1-L171 · Version] [E: buildinfo/buildinfo_test.go:L1-L130 · TestBuildInfo].

## File by file

| file | lines | lines_read | purpose (one line) | key symbols | notes |
|---|---:|---:|---|---|---|
| `buildinfo/boring.go` | 7 | 7 | Enables `boringcrypto` flag via `crypto/boring` under `boringcrypto` tag | `boringcrypto` | FULL |
| `buildinfo/buildinfo.go` | 171 | 171 | Implements build version, compatibility, VCS metadata, and build-mode accessors | `Version`, `VersionsMatch`, `IsDevVersion`, `IsRCVersion`, `IsDev`, `IsSlim`, `HasSite`, `IsAGPL`, `IsBoringCrypto`, `ExternalURL`, `Time`, `Revision`, `find` | FULL |
| `buildinfo/buildinfo_site.go` | 7 | 7 | Sets `site = true` in `init()` when built with `-tags embed` | `init`, `site` | FULL |
| `buildinfo/buildinfo_slim.go` | 7 | 7 | Sets `slim = true` in `init()` when built with `-tags slim` | `init`, `slim` | FULL |
| `buildinfo/buildinfo_test.go` | 130 | 130 | Unit tests for `Version`, `ExternalURL`, `Time`, `VersionsMatch`, and `IsRCVersion` | `TestBuildInfo`, `TestIsRCVersion` | FULL |
| `buildinfo/notboring.go` | 5 | 5 | Sets `boringcrypto = false` when built without `boringcrypto` tag | `boringcrypto` | FULL |
| `buildinfo/resources/.gitignore` | 1 | 1 | Ignores generated Windows `.syso` resource files during build | `*.syso` | FULL |
| `buildinfo/resources/resources.go` | 8 | 8 | Empty package imported by binaries to embed `.syso` Windows resources | `resources` | FULL |
