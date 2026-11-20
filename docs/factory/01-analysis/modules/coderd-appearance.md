# Module Dossier: `coderd-appearance`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-appearance`

## Purpose

The `appearance` package provides UI appearance configuration fetching for Coder's AGPL server build, supplying announcement banners, documentation URL, support links, and the Codernauts feature toggle to API callers [E: coderd/appearance/appearance.go:12-32 · Fetcher].

## Public interface

- `type Fetcher interface` defines `Fetch(ctx context.Context) (codersdk.AppearanceConfig, error)` [E: coderd/appearance/appearance.go:12-14 · Fetcher].
- `type AGPLFetcher struct` implements `Fetcher` for open-source (AGPL) deployments [E: coderd/appearance/appearance.go:16-32 · AGPLFetcher].
- `func (f AGPLFetcher) Fetch(ctx context.Context) (codersdk.AppearanceConfig, error)` queries the database for the Codernauts setting and constructs an `AppearanceConfig` [E: coderd/appearance/appearance.go:21-32 · AGPLFetcher.Fetch].
- `func NewDefaultFetcher(db database.Store, docsURL string) Fetcher` constructs an `*AGPLFetcher` and falls back to `codersdk.DefaultDocsURL()` when `docsURL` is empty [E: coderd/appearance/appearance.go:34-42 · NewDefaultFetcher].

## Internal structure and key flows

`NewDefaultFetcher` normalizes an empty `docsURL` using `codersdk.DefaultDocsURL()` and returns an `*AGPLFetcher` holding the `database.Store` handle and resolved `docsURL` [E: coderd/appearance/appearance.go:34-42 · NewDefaultFetcher]. When `Fetch` is called, it queries `f.database.GetCodernautsEnabled(ctx)` and returns a `codersdk.AppearanceConfig` populated with an empty non-nil `AnnouncementBanners` slice, `codersdk.DefaultSupportLinks(f.docsURL)`, `f.docsURL`, and `CodernautsEnabled` [E: coderd/appearance/appearance.go:21-32 · AGPLFetcher.Fetch].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/database` (`database.Store`, `GetCodernautsEnabled`) [E: coderd/appearance/appearance.go:8 · AGPLFetcher; coderd/appearance/appearance.go:22 · AGPLFetcher.Fetch]
  - `github.com/coder/coder/v2/codersdk` (`AppearanceConfig`, `BannerConfig`, `DefaultSupportLinks`, `DefaultDocsURL`) [E: coderd/appearance/appearance.go:9 · AGPLFetcher.Fetch; coderd/appearance/appearance.go:36 · NewDefaultFetcher]
- External:
  - `golang.org/x/xerrors` for error wrapping [E: coderd/appearance/appearance.go:6 · AGPLFetcher.Fetch; coderd/appearance/appearance.go:24 · AGPLFetcher.Fetch]

## Data

Reads the Codernauts boolean flag from `database.Store.GetCodernautsEnabled(ctx)` [E: coderd/appearance/appearance.go:22 · AGPLFetcher.Fetch]. Returns `codersdk.AppearanceConfig` with `AnnouncementBanners` initialized as an empty slice `[]codersdk.BannerConfig{}` rather than `nil` [E: coderd/appearance/appearance.go:26-31 · AGPLFetcher.Fetch].

## Configuration

Configured via `docsURL string` passed to `NewDefaultFetcher`; when `""`, it defaults to `codersdk.DefaultDocsURL()` [E: coderd/appearance/appearance.go:34-37 · NewDefaultFetcher].

## Side effects

Performs a read-only database query (`GetCodernautsEnabled`) on each `Fetch` call with no local caching [E: coderd/appearance/appearance.go:21-25 · AGPLFetcher.Fetch].

## Error handling and resilience

Wraps errors from `f.database.GetCodernautsEnabled(ctx)` with `xerrors.Errorf("get codernauts enabled: %w", err)` and returns an empty `codersdk.AppearanceConfig{}` [E: coderd/appearance/appearance.go:22-25 · AGPLFetcher.Fetch].

## Tests

There are no unit tests inside `coderd/appearance` (0 test files out of 1 file in the module) [E: coderd/appearance/appearance.go:1-42 · appearance].

## Features implemented here

- Default AGPL appearance configuration provider (`AnnouncementBanners`, `SupportLinks`, `DocsURL`, `CodernautsEnabled`) [E: coderd/appearance/appearance.go:16-32 · AGPLFetcher].

## Markers

None found in `coderd/appearance/appearance.go` [E: coderd/appearance/appearance.go:1-42 · appearance].

## Findings

1. **Missing unit tests**: The `coderd/appearance` package has no `*_test.go` file covering `NewDefaultFetcher` default URL fallback or `AGPLFetcher.Fetch` error propagation [E: coderd/appearance/appearance.go:21-42 · AGPLFetcher.Fetch].
2. **Value vs. pointer receiver mismatch**: `AGPLFetcher.Fetch` uses a value receiver while `NewDefaultFetcher` returns `&AGPLFetcher{...}` [E: coderd/appearance/appearance.go:21 · AGPLFetcher.Fetch; coderd/appearance/appearance.go:38 · NewDefaultFetcher].
3. **Exported struct fields unexported**: `AGPLFetcher` is exported with unexported fields `database` and `docsURL`, requiring callers outside the package to construct via `NewDefaultFetcher` [E: coderd/appearance/appearance.go:16-19 · AGPLFetcher].

## Doc discrepancies

None observed within module files (no local README or package doc comment exists) [E: coderd/appearance/appearance.go:1-42 · appearance].

## Completeness

- Total files in module: `1` (`1` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `1 / 1` (`42 / 42` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/appearance/appearance.go` | SOURCE | FULL | 42 | 42 | `Fetcher`, `AGPLFetcher`, `NewDefaultFetcher` |
