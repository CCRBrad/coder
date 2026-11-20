# Module Dossier: `site-root`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-root`

## Purpose

Provides the Go HTTP static/SPA asset server, embedded binary extractor/compressor, SSR HTML metadata injector, static error/OAuth2 consent page renderers, and frontend build/lint/test tooling root configuration under `site/` [E: site/site.go:93-163 · New; site/bin.go:52-146 · binHandler.ServeHTTP; site/package.json:1-38 · scripts; site/vite.config.mts:49-259 · defineConfig].

## Public interface

- `package site`:
  - `func FS() fs.FS` returns the embedded `site/out` filesystem under the `embed` build tag, or a 1-file `fstest.MapFS` stub (`index.html`) when `!embed` [E: site/site_embed.go:15-24 · FS; site/site_slim.go:12-22 · FS].
  - `type Options struct` configures `CacheDir`, `Database`, `Authorizer`, `SiteFS`, `OAuth2Configs`, `DocsURL`, `BuildInfo`, `AppearanceFetcher`, `Entitlements`, `Telemetry`, `Logger`, `AIGatewayEnabled`, `UserSecretFilePathEnabled`, and `ExperimentEvaluator` [E: site/site.go:74-91 · Options].
  - `func New(opts *Options) (*Handler, error)` parses `.html` templates, initializes `/bin/` handler via `newBinHandler`, registers `OnlyFiles(opts.SiteFS)` file server, marshals `BuildInfo`, and preprocesses `install.sh` [E: site/site.go:93-143 · New].
  - `type Handler struct` implements `http.Handler` via `(*Handler).ServeHTTP(rw http.ResponseWriter, r *http.Request)` and exposes `RegionsFetcher` and `Entitlements` [E: site/site.go:145-239 · Handler.ServeHTTP].
  - `func ShouldCacheFile(reqFile string) bool` returns `false` for `.html` and `worker.js` suffixes and `true` otherwise [E: site/site.go:283-303 · ShouldCacheFile].
  - `type Action struct`, `type ErrorPageData struct`, `func RenderStaticErrorPage(rw http.ResponseWriter, r *http.Request, data ErrorPageData)` render embedded `static/error.html` [E: site/site.go:710-758 · RenderStaticErrorPage].
  - `func OnlyFiles(files fs.FS) fs.FS` wraps an `fs.FS` to return `os.ErrNotExist` for directories [E: site/site.go:770-797 · OnlyFiles].
  - `type RenderOAuthAllowData struct`, `func RenderOAuthAllowPage(rw http.ResponseWriter, r *http.Request, data RenderOAuthAllowData)` render embedded `static/oauth2allow.html` with anti-framing headers [E: site/site.go:801-856 · RenderOAuthAllowPage].
  - `const CompressionLevel = 5`, `var StandardEncoders`, `func ExtractOrReadBinFS(dest string, siteFS fs.FS) (http.FileSystem, map[string]string, error)` serve and unpack `/bin/` CLI binaries with brotli/zstd compression [E: site/bin.go:29-50 · StandardEncoders; site/bin.go:157-239 · ExtractOrReadBinFS].
- Frontend root artifacts:
  - `site/index.html` defines the SPA HTML template with Go template placeholders (`.ApplicationName`, `.CSRF.Token`, `.BuildInfo`, `.User`, `.Entitlements`, `.Appearance`, `.UserAppearance`, `.Experiments`, `.Regions`, `.DocsURL`, `.LogoURL`, `.AIGatewayEnabled`, `.UserSecretFilePathEnabled`, `.Permissions`, `.Organizations`) [E: site/index.html:29-48 · index.html].
  - `site/permissions.json` declares 46 named RBAC authorization checks embedded into `site` and shared with the TypeScript frontend [E: site/permissions.json:1-186 · permissions.json; site/site.go:557-566 · permissionChecks].
  - `site/package.json` defines scripts (`build`, `check`, `dev`, `format`, `lint`, `playwright:test`, `gen:provisioner`, `storybook`, `test`, `test:storybook`, `stats`, `update-emojis`) and `#/*` subpath import alias [E: site/package.json:8-41 · scripts].

## Internal structure and key flows

1. **HTTP request routing & SPA SSR state injection (`Handler.ServeHTTP`)**:
   - Applies `secureHeaders()` (`Permissions-Policy`, `Referrer-Policy: no-referrer`) on every response [E: site/site.go:163-167 · Handler.ServeHTTP; site/site.go:607-637 · secureHeaders].
   - Checks `serveHTML` for exact `reqFile` match; if matched, invokes `reportHTMLFirstServedAt` once via `sync.Once` and serves with `httpmw.NoStore` [E: site/site.go:179-181 · Handler.ServeHTTP; site/site.go:339-359 · Handler.serveHTML].
   - Routes `/bin/*` to `binHandler`, `/assets/*` and `/icon/*` with 1-year `immutable` `Cache-Control` (when `exists` and `ShouldCacheFile`), `/install.sh` from preprocessed buffer, and existing static files [E: site/site.go:183-217 · Handler.ServeHTTP].
   - Falls back to appending `.html` to `r.URL.Path`, then falls back to `/` (`index.html`) for client-side SPA routing [E: site/site.go:219-239 · Handler.ServeHTTP].
   - For HTML templates, `renderHTMLWithState` extracts optional session via `httpmw.ExtractAPIKey` (with `DisableSessionExpiryRefresh: true`). Unauthenticated requests populate only `ApplicationName` and `LogoURL`; authenticated requests fetch user, user appearance, org IDs, and RBAC-filtered orgs via `errgroup`, then `populateHTMLState` populates JSON metadata and evaluates `permissionChecks` via `renderPermissions` using `codersdk.Me` resolution [E: site/site.go:379-596 · Handler.renderHTMLWithState].
2. **CLI binary extraction and compressed serving (`binHandler`)**:
   - `ExtractOrReadBinFS` checks for `bin/coder.tar.zst` in `SiteFS`, parses `bin/coder.sha1`, verifies on-disk hashes concurrently (`errgroup` limit 3) via `verifyBinSha1IsCurrent`, and extracts tar entries with `zstd` (`extractBin`) when stale or missing; otherwise falls back to embedded `/bin` (excluding `GITKEEP`) or local cache dir [E: site/bin.go:157-291 · ExtractOrReadBinFS; site/bin.go:405-455 · verifyBinSha1IsCurrent].
   - `binHandler.ServeHTTP` normalizes `_` to `-`, blocks nested paths containing `/`, computes/caches size and SHA1 in `binMetadataCache` (guarded by `singleflight.Group` and a 4-slot semaphore), sets `X-Original-Content-Length` and quoted `ETag`, and delegates to `cachecompress.Compressor` (`br`, `zstd`) or `http.FileServer` [E: site/bin.go:52-146 · binHandler.ServeHTTP; site/bin.go:301-392 · binMetadataCache].
3. **Frontend Vite build, dev proxy, and test projects (`vite.config.mts`, `test/`)**:
   - Configures Tailwind CSS, React plugin, React Compiler via `@rolldown/plugin-babel` scoped to 4 directories (`src/modules/aiModels/`, `src/pages/AgentsPage/`, `src/pages/AIBridgePage/`, `src/pages/TemplateBuilder/`), TypeScript checker, and optional bundle visualizer [E: site/vite.config.mts:17-47 · compilerPreset].
   - Builds `index.html` and `src/serviceWorker.ts` (`serviceWorker.js` at root) with manual code-splitting groups (`monaco`, `xterm`, `emoji-mart`, `radix-ui`), optional profiling alias (`react-dom/profiling`) and source maps when `CODER_REACT_PROFILING=true` [E: site/vite.config.mts:15-85 · defineConfig].
   - Runs a dev proxy to `CODER_HOST` (default `http://localhost:3000`) for `//`, `/api` (with WebSocket support), `/swagger`, `/healthz`, and `/serviceWorker.js`, plus Vitest `unit` (`jsdom` + `./test/vitestSetup.ts`) and `storybook` (Playwright Chromium, `maxWorkers: 4`) projects [E: site/vite.config.mts:92-258 · defineConfig].

## Dependencies

- Internal:
  - `coderd/appearance`, `coderd/cachecompress`, `coderd/database`, `coderd/database/db2sdk`, `coderd/database/dbauthz`, `coderd/entitlements`, `coderd/experiments`, `coderd/httpapi`, `coderd/httpmw`, `coderd/rbac`, `coderd/rbac/policy`, `coderd/telemetry`, `coderd/util/slice`, `codersdk` [E: site/bin.go:26 · newBinHandler; site/site.go:32-44 · New].
  - Test helpers: `coderd/coderdtest`, `coderd/database/dbgen`, `coderd/database/dbtestutil`, `coderd/database/dbtime`, `testutil` [E: site/site_test.go:31-44 · TestInjection].
- External (Go): `github.com/andybalholm/brotli`, `github.com/klauspost/compress/zstd`, `github.com/google/uuid`, `github.com/justinas/nosurf`, `github.com/unrolled/secure`, `cdr.dev/slog/v3`, `golang.org/x/sync/{errgroup,singleflight}`, `golang.org/x/xerrors` [E: site/bin.go:20-25 · StandardEncoders; site/site.go:25-31 · New].
- External (Node/npm): React 19.2.8, Vite 8.2.4, Vitest 4.1.11, Playwright 1.63.0, Storybook 10.6.2, Tailwind CSS 4.3.3, Biome 2.5.10, Oxlint 1.80.0, Knip 5.71.0, TanStack React Query 5.82.0, React Router 7.18.2, Radix UI, Monaco Editor, xterm.js, MSW 2.4.8 [E: site/package.json:42-181 · dependencies].

## Data

- Embedded static files (`static/error.html`, `static/oauth2allow.html`, `permissions.json`) and conditional build-tag `embed.FS` over `out/` and `out/bin/*` [E: site/site.go:50-58 · errorTemplate; site/site.go:557-566 · permissionChecks; site/site_embed.go:11-13 · site].
- Runtime telemetry item `TelemetryItemKeyHTMLFirstServedAt` inserted once into `database.Store` via `InsertTelemetryItemIfNotExists` on first served HTML [E: site/site.go:307-337 · Handler.reportHTMLFirstServedAt].
- In-memory caches: `binMetadataCache.metadata` (`map[string]binMetadata`) and `originalHashes` (`map[string]string`), plus disk cache `<CacheDir>/orig/bin/` and `<CacheDir>/compressed/` [E: site/bin.go:111-145 · newBinHandler; site/bin.go:301-331 · newBinMetadataCache].

## Configuration

- Go `Options` struct (`CacheDir`, `DocsURL`, `AIGatewayEnabled`, `UserSecretFilePathEnabled`, `AppearanceFetcher`, `ExperimentEvaluator`, etc.) [E: site/site.go:74-91 · Options].
- Frontend tooling configs: `.editorconfig` (tab indent), `.npmrc` (`save-exact=true`, `engine-strict=true`, `lockfile-include-tarball-url=true` for Nix), `tsconfig.json` (strict ESNext, `#/*` alias), `biome.jsonc`, `.oxlintrc.jsonc`, `.oxlintrc.design-system.jsonc` (`shadcn/no-raw-colors: warn`), `.knip.jsonc`, `components.json` (shadcn `new-york` / `zinc`), `pixel.jsonc` (`shotConcurrency: 32`, `desktop` / `dark` / `chrome`), and env vars `CODER_REACT_PROFILING`, `STATS`, `PORT`, `CODER_HOST`, `CODER_SESSION_TOKEN`, `VITEST`, `STORYBOOK` [E: site/.npmrc:1-5 · .npmrc; site/tsconfig.json:2-29 · compilerOptions; site/vite.config.mts:15-169 · defineConfig; site/pixel.jsonc:1-15 · pixel.jsonc].

## Side effects

- `newBinHandler` and `ExtractOrReadBinFS` create `<CacheDir>/compressed` and `<CacheDir>/orig/bin` (`0o700`) and extract/overwrite unpacked CLI binaries on disk [E: site/bin.go:116-127 · newBinHandler; site/bin.go:169-290 · extractBin].
- `serveHTML` spawns a background goroutine on first HTML serve to insert `TelemetryItemKeyHTMLFirstServedAt` in the database and emit a telemetry snapshot [E: site/site.go:307-349 · Handler.reportHTMLFirstServedAt].
- `site/test/setup/polyfills.ts` and `domStubs.ts` mutate `globalThis.Blob`, `globalThis.ResizeObserver`, `globalThis.matchMedia`, `document.queryCommandSupported`, and `HTMLElement.prototype` pointer/scroll methods; `msw.ts` starts/stops an MSW mock server [E: site/test/setup/polyfills.ts:11-29 · polyfills; site/test/setup/domStubs.ts:3-13 · domStubs; site/test/setup/msw.ts:5-21 · msw].

## Error handling and resilience

- `renderHTMLWithState` uses `noopResponseWriter` so failed session extraction or OAuth refresh never corrupts HTML responses; DB query failures inside `errgroup` skip authenticated hydration and still render unauthenticated HTML [E: site/site.go:394-462 · Handler.renderHTMLWithState].
- `binMetadataCache.getMetadata` validates basenames (`fs.ValidPath`, no slashes/backslashes) and limits concurrent SHA1 hashing using `singleflight.Group` and a 4-slot semaphore [E: site/bin.go:342-385 · binMetadataCache.getMetadata].
- `vite.config.mts` disables the API proxy during Vitest runs (`process.env.VITEST ? undefined : ...`) to prevent retry sockets from hanging test teardown, and uses a `storybook-test-setup` middleware returning `502` on `/api/`, `/swagger/`, and `/healthz` [E: site/vite.config.mts:109-238 · defineConfig].

## Tests

- `site/site_test.go` (`1,213` lines) tests:
  - HTML attribute XSS escaping for `ApplicationName` and `LogoURL` (`TestInjectionAppearanceEscapesMetaAttributes`) [E: site/site_test.go:55-121 · TestInjectionAppearanceEscapesMetaAttributes].
  - Hydrated `User`, `UserAppearance`, `Permissions` (`codersdk.Me`, `any_org`, ban role), `Organizations` (owner vs member, soft-deleted exclusion), `UserSecretFilePathEnabled`, `Experiments`, and clean HTML on expired OAuth refresh (`TestInjectionFailureProducesCleanHTML`) [E: site/site_test.go:123-575 · TestInjection].
  - `Cache-Control` headers (`TestCaching`), SPA fallback & file routing (`TestServingFiles`), `ShouldCacheFile` (`TestShouldCacheFile`), `/bin/` extraction/ETag/compression/error cases (`TestServingBin`, `TestExtractOrReadBinFS`), `RenderStaticErrorPage` (`TestRenderStaticErrorPage`, `TestRenderStaticErrorPageNoStatus`), and `OnlyFiles` (`TestJustFilesSystem`) [E: site/site_test.go:577-1213 · TestServingBin].
- Note: `RenderOAuthAllowPage` has no direct unit test in `site/site_test.go`.
- Vitest test harness files (`site/test/vitestSetup.ts`, `site/test/setup/*.ts`) configure polyfills, DOM stubs, `useProxyLatency` mock, and MSW lifecycle [E: site/test/vitestSetup.ts:1-5 · vitestSetup; site/test/setup/msw.ts:1-21 · msw].

## Features implemented here

- Go-embedded SPA static server with SSR metadata injection, RBAC permission pre-evaluation, `install.sh` templating, `/bin/` compressed CLI binary distribution, static error & OAuth2 consent pages, and frontend build/lint/test toolchain [E: site/site.go:93-856 · New; site/bin.go:52-498 · binHandler.ServeHTTP; site/package.json:1-214 · package.json].

## Markers

- `// TODO(hugodutka): Add a telemetry context in RBAC.` [E: site/site.go:309 · Handler.reportHTMLFirstServedAt].
- `// TODO: Add "phone" and "tablet" when upgrading to pixel-storybook 0.3.` [E: site/pixel.jsonc:11 · matrix].
- `// nolint: gosec`, `//#nosec`, `//nolint:forcetypeassert`, `// nolint:gocritic`, `//nolint:gosec`, `//nolint` across `bin.go`, `site.go`, `site_test.go` [E: site/bin.go:6 · binHandler; site/bin.go:278 · extractBin; site/bin.go:390 · binMetadataCache.getMetadata; site/site.go:749 · RenderStaticErrorPage].
- `@ts-expect-error` on `globalThis.Blob = NativeBlob` [E: site/test/setup/polyfills.ts:8-11 · polyfills].

## Findings

1. **`RenderOAuthAllowPage` returns HTTP 200 OK on template execution failure**: When `oauthTemplate.Execute(rw, data)` fails, line 851 calls `httpapi.Write(r.Context(), rw, http.StatusOK, ...)` after already setting `Content-Type: text/html; charset=utf-8` [E: site/site.go:842-855 · RenderOAuthAllowPage].
2. **`RenderStaticErrorPage` writes status headers before `errorTemplate.Execute`**: Calling `rw.WriteHeader(data.Status)` on line 745 prevents `httpapi.Write` on line 752 from setting `500` or `application/json` if template execution fails, appending JSON to partial HTML [E: site/site.go:744-756 · RenderStaticErrorPage].
3. **`RenderStaticErrorPage` injects raw `data.Description` as `htmltemplate.HTML`**: Line 749 wraps `data.Description` in `htmltemplate.HTML` (`//nolint:gosec`), disabling `html/template` escaping if any caller passes dynamic or user-controlled text [E: site/site.go:747-750 · RenderStaticErrorPage].
4. **`text/template` used for HTML rendering while `state.DocsURL` is not HTML-escaped**: `findAndParseHTMLFiles` uses `text/template` rather than `html/template`, so every `htmlState` field must be manually escaped; `state.DocsURL = h.opts.DocsURL` is assigned raw without `html.EscapeString`, unlike `ApplicationName` and `LogoURL` [E: site/site.go:22 · New; site/site.go:175 · Handler.ServeHTTP; site/site.go:410-411 · Handler.renderHTMLWithState].
5. **File descriptor leaks in `justFilesSystem.Open` and `findAndParseHTMLFiles`**: `justFilesSystem.Open` returns `nil, os.ErrNotExist` for directories without closing `f` [E: site/site.go:779-794 · justFilesSystem.Open], and `findAndParseHTMLFiles` opens each `.html` file inside `WalkDir` without calling `file.Close()` [E: site/site.go:660-668 · findAndParseHTMLFiles].
6. **Nil error formatting bug in `parseSHA1`**: Lines 489 and 494 wrap `err` (`%w`) after `fs.ReadFile` succeeded (`err == nil`), producing `"malformed sha1 file: %!w(<nil>)"` [E: site/bin.go:480-495 · parseSHA1].
7. **Silent error suppression in `renderHTMLWithState` org ID lookup**: Line 440-442 returns `nil` on `GetOrganizationIDsByMemberIDs` failure, making line 444 `return err` unreachable non-nil and silently dropping org memberships on DB errors [E: site/site.go:436-445 · Handler.renderHTMLWithState].
8. **Static CSRF cookie in Vite dev server**: `vite.config.mts` sets a hardcoded `csrf_token` cookie on dev server responses so Vite matches a hardcoded frontend dev token [E: site/vite.config.mts:95-104 · defineConfig].
9. **In-place mutation of `r.URL.Path` during SPA fallback**: `Handler.ServeHTTP` overwrites `r.URL.Path` (`+= ".html"`, then `"/"`) on the incoming `*http.Request`, visible to any wrapping middleware after `ServeHTTP` returns [E: site/site.go:221-233 · Handler.ServeHTTP].
10. **Outdated `dompurify` pnpm override**: `site/package.json` specifies `"dompurify": "3.4.14"` under `pnpm.overrides` while `dependencies` requires `"dompurify": "3.4.17"` [E: site/package.json:77 · dependencies; site/package.json:199 · pnpm].

## Doc discrepancies

- `site/AGENTS.md:82` lists `src/pages/AgentsPage/`, `components/ChatElements/`, and `src/modules/aiModels/` as using React Compiler, omitting `src/pages/AIBridgePage/` and `src/pages/TemplateBuilder/` configured in `site/vite.config.mts:22-27` [E: site/AGENTS.md:82 · Performance; site/vite.config.mts:22-27 · compilerPreset].
- `site/pixel.jsonc:11` has a `TODO` about upgrading to `pixel-storybook 0.3`, whereas `site/package.json:123` already pins `"@coder/pixel-storybook": "0.3.0"` [E: site/pixel.jsonc:11 · matrix; site/package.json:123 · devDependencies].
- `site/site_test.go:864-874` test names refer to `sha256` (`missing sha256`, `malformed sha256 file`, `SHA256MismatchCausesReExtract`), whereas `site/bin.go` actually parses and verifies SHA1 (`coder.sha1`) [E: site/site_test.go:864-874 · TestServingBin; site/site_test.go:1069 · TestExtractOrReadBinFS; site/bin.go:405-498 · parseSHA1].
- `site/site.go:1011` test comment references `site.go` for the `X-Original-Content-Length` comment, which actually lives in `site/bin.go:89-100` [E: site/site_test.go:1009-1011 · TestServingBin; site/bin.go:89-100 · binHandler.ServeHTTP].

## Completeness

- Total files in module: `28` (`27` `FULL`, `1` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `27 / 27` (`4,072 / 4,072` lines).
- STRUCTURED files accounted for via ledger metadata: `1` (`site/pnpm-lock.yaml`, `13,547` lines, `0` lines read).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/.editorconfig` | CONFIG | FULL | 6 | 6 | Tab indentation and `node_modules` ignore |
| `site/.knip.jsonc` | CONFIG | FULL | 22 | 22 | Unused code/dependency detection config |
| `site/.npmrc` | CONFIG | FULL | 5 | 5 | `save-exact`, `engine-strict`, tarball URLs for Nix |
| `site/.oxlintrc.design-system.jsonc` | CONFIG | FULL | 17 | 17 | `@shadcn/lint` `no-raw-colors` warning config |
| `site/.oxlintrc.jsonc` | CONFIG | FULL | 422 | 422 | Oxlint rules, Biome migration backlog, `components/` import guards |
| `site/AGENTS.md` | AGENT_CONFIG | FULL | 93 | 93 | Frontend FE1-FE10 rules, commands, testing, React Compiler notes |
| `site/CLAUDE.md` | AGENT_CONFIG | FULL | 1 | 1 | Symlink/pointer to `AGENTS.md` |
| `site/bin.go` | SOURCE | FULL | 498 | 498 | `binHandler`, `ExtractOrReadBinFS`, `extractBin`, `binMetadataCache`, `parseSHA1` |
| `site/biome.jsonc` | SOURCE | FULL | 7 | 7 | Biome root extension and generated/vendor exclusions |
| `site/components.json` | CONFIG | FULL | 21 | 21 | shadcn UI configuration (`new-york`, `zinc`, `lucide`) |
| `site/index.html` | UI_TEXT | FULL | 80 | 80 | SPA HTML shell with Go template metadata injection tags |
| `site/out/GITKEEP` | SOURCE | FULL | 0 | 0 | Empty directory keepfile for `embed` |
| `site/out/bin/GITKEEP` | SOURCE | FULL | 0 | 0 | Empty `/bin` keepfile for `embed` |
| `site/package.json` | BUILD_CI | FULL | 214 | 214 | Scripts, `#/*` import map, React 19/Vite 8/Storybook 10/Vitest 4 deps |
| `site/permissions.json` | CONFIG | FULL | 186 | 186 | 46 embedded RBAC checks shared between Go SSR and TS frontend |
| `site/pixel.jsonc` | SOURCE | FULL | 15 | 15 | Pixel visual regression Storybook build and shot matrix config |
| `site/pnpm-lock.yaml` | LOCKFILE | STRUCTURED | 13547 | 0 | pnpm lockfile (structured metadata only; not full-read) |
| `site/site.go` | SOURCE | FULL | 856 | 856 | `Handler`, `ServeHTTP`, SSR hydration, `RenderStaticErrorPage`, `RenderOAuthAllowPage` |
| `site/site_embed.go` | SOURCE | FULL | 24 | 24 | `//go:build embed` `FS()` embedding `out` and `out/bin/*` |
| `site/site_slim.go` | SOURCE | FULL | 22 | 22 | `//go:build !embed` `FS()` returning stub `index.html` |
| `site/site_test.go` | TEST | FULL | 1213 | 1213 | SSR injection, RBAC permissions, caching, `/bin/` extraction, error page tests |
| `site/test/setup/domStubs.ts` | SOURCE | FULL | 13 | 13 | JSDOM stubs for Monaco and Radix pointer capture |
| `site/test/setup/mocks.ts` | SOURCE | FULL | 11 | 11 | Global `useProxyLatency` Vitest mock |
| `site/test/setup/msw.ts` | SOURCE | FULL | 21 | 21 | MSW lifecycle hooks and Radix FocusScope timer flush |
| `site/test/setup/polyfills.ts` | SOURCE | FULL | 29 | 29 | `Blob`, `ResizeObserver`, and `window.matchMedia` JSDOM polyfills |
| `site/test/vitestSetup.ts` | SOURCE | FULL | 5 | 5 | Entry importing polyfills, stubs, mocks, and MSW setup |
| `site/tsconfig.json` | CONFIG | FULL | 32 | 32 | TypeScript strict config with `#/*` path mapping |
| `site/vite.config.mts` | SOURCE | FULL | 259 | 259 | Vite build/dev proxy, React Compiler filter, Vitest unit & storybook projects |
