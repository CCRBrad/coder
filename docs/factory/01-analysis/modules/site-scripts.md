# Module Dossier: `site-scripts`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-scripts`

## Purpose

Contains Node.js ESM maintenance, verification, and CI helper scripts for the frontend (`site/`): auditing docs URLs against `coder.com/redirects.json` (`audit-docs-paths.mjs`), checking React Compiler diagnostics and scope pruning (`check-compiler.mjs`), propagating Pixel Storybook build verdicts to CI exit codes (`pixelStorybookCi.mjs`), and pre-warming Vite's transform cache for stories (`warmup-storybook-cache.mjs`) [E: site/scripts/audit-docs-paths.mjs:1-19 · runCli; site/scripts/check-compiler.mjs:1-10 · compileFile; site/scripts/pixelStorybookCi.mjs:1-25 · configure; site/scripts/warmup-storybook-cache.mjs:1-27 · createServer].

## Public interface

- **`site/scripts/audit-docs-paths.mjs`**:
  - CLI (`node site/scripts/audit-docs-paths.mjs [--redirects=...] [--roots=...] [--out=...]`): scans `.ts`/`.tsx` trees for stale `/docs/*` links and emits a Markdown report [E: site/scripts/audit-docs-paths.mjs:8-17 · runCli; site/scripts/audit-docs-paths.mjs:387-453 · runCli].
  - Exported pure/helper functions & regexes: `loadRedirects`, `docsRedirects`, `matchRedirect`, `findMatchingRedirect`, `DOCS_LITERAL_RE`, `DOCS_TEMPLATE_RE`, `HARDCODED_URL_RE`, `MARKDOWN_LINK_RE`, `stripQueryAndFragment`, `literalPrefix`, `extractReferences`, `walk`, `repoForFile`, `relForFile`, `escapeMd`, `suggestedFixForKind`, `buildReport`, `runCli` [E: site/scripts/audit-docs-paths.mjs:29-450 · extractReferences].
- **`site/scripts/check-compiler.mjs`**:
  - CLI (`node scripts/check-compiler.mjs`): compiles opted-in directories with `babel-plugin-react-compiler` and exits `1` on compile errors/skips, missing directories, or unmemoized reactive closures [E: site/scripts/check-compiler.mjs:1-10 · compileFile; site/scripts/check-compiler.mjs:294-330 · findUnmemoizedClosureDeps].
  - Exported pure helpers: `shortenMessage`, `deduplicateDiagnostics`, `findUnmemoizedClosureDeps`, `shortPath` [E: site/scripts/check-compiler.mjs:99-264 · findUnmemoizedClosureDeps].
- **`site/scripts/pixelStorybookCi.mjs`**:
  - CLI entrypoint: patches `globalThis.fetch`, runs `@coder/pixel-storybook` `configure()` and `run()`, and sets `process.exitCode = 1` unless the final `PATCH .../api/build` payload reports `status === "complete"` [E: site/scripts/pixelStorybookCi.mjs:11-25 · run].
- **`site/scripts/warmup-storybook-cache.mjs`**:
  - CLI entrypoint: starts Vite with `site/vite.config.mts`, discovers `src/**/*.stories.tsx`, calls `server.environments.client.warmupRequest` in parallel, and closes the server [E: site/scripts/warmup-storybook-cache.mjs:11-27 · createServer].

## Internal structure and key flows

1. **Docs URL redirect audit (`audit-docs-paths.mjs`)**:
   - Filters `redirects.json` to rules whose `source` starts with `/docs/` [E: site/scripts/audit-docs-paths.mjs:35-44 · docsRedirects].
   - Walks `.ts`/`.tsx` files skipping build/cache/audit directories (`SKIP_DIRS`) [E: site/scripts/audit-docs-paths.mjs:200-231 · walk].
   - Extracts four reference patterns (`docs("...")`, `docs(\`...${...}\`)`, quoted `https?://(*.?)coder.com/docs/...`, and Markdown links `](/docs/...)`), strips `#fragment` and `?query`, maps string offset to 1-based line via binary search over `lineStarts`, and matches exact, `/:path*`, and `:slug(.*)` redirects in order [E: site/scripts/audit-docs-paths.mjs:48-195 · extractReferences].
   - Groups findings by repo (`coder/coder/site`, `coder/coder.com/src`, `unknown`), sorts dynamic findings last, and writes a dated Markdown table report [E: site/scripts/audit-docs-paths.mjs:268-377 · buildReport].
2. **React Compiler diagnostic & scope-pruning checker (`check-compiler.mjs`)**:
   - Recursively collects `.ts`/`.tsx` files under 4 opted-in dirs (`src/modules/aiModels`, `src/pages/AgentsPage`, `src/pages/AIBridgePage`, `src/pages/TemplateBuilder`), skipping `.test.`, `.stories.`, `.jest.` [E: site/scripts/check-compiler.mjs:21-77 · collectFiles].
   - Runs `@babel/core`'s `transformSync` with `@babel/plugin-syntax-typescript` and `babel-plugin-react-compiler` (`configFile: false`, `babelrc: false`), recording `CompileError` and `CompileSkip` events and counting `const $ = _c(N)` memoized functions [E: site/scripts/check-compiler.mjs:130-182 · compileFile].
   - `findUnmemoizedClosureDeps` performs a two-pass scan over compiled code to detect closures (`const name = (...) =>` or `function ()`) assigned directly (without `$[N]` temp) that still appear in `$[N] !== name` dependency checks due to `flattenScopesWithHooksOrUse` scope pruning [E: site/scripts/check-compiler.mjs:185-246 · findUnmemoizedClosureDeps].
3. **Pixel Storybook CI wrapper (`pixelStorybookCi.mjs`)**:
   - Intercepts `globalThis.fetch` to inspect `PATCH` requests ending in `/api/build`, captures `JSON.parse(init.body).status`, awaits `configure()` and `run()` from `@coder/pixel-storybook` internal build paths, and fails CI if `buildStatus !== "complete"` [E: site/scripts/pixelStorybookCi.mjs:8-25 · configure].
4. **Storybook Vite warmup (`warmup-storybook-cache.mjs`)**:
   - Boots Vite dev server, enumerates `src/**/*.stories.tsx`, warms each module in `server.environments.client` while swallowing individual warmup errors, and tears down Vite [E: site/scripts/warmup-storybook-cache.mjs:11-27 · createServer].

## Dependencies

- Node built-ins: `node:fs`, `node:path`, `node:url`, `node:util` (`parseArgs`), `node:os` (tests) [E: site/scripts/audit-docs-paths.mjs:21-24 · runCli; site/scripts/check-compiler.mjs:11-13 · collectFiles; site/scripts/warmup-storybook-cache.mjs:4-6 · createServer].
- External npm packages:
  - `@babel/core`, `@babel/plugin-syntax-typescript`, `babel-plugin-react-compiler` [E: site/scripts/check-compiler.mjs:14-140 · compileFile].
  - `@coder/pixel-storybook` (deep-imported from `../node_modules/@coder/pixel-storybook/build/{config,runner}.js`) [E: site/scripts/pixelStorybookCi.mjs:8-9 · configure].
  - `vite` [E: site/scripts/warmup-storybook-cache.mjs:3 · createServer].
  - `vitest` (in unit tests) [E: site/scripts/audit-docs-paths.test.mjs:1 · describe; site/scripts/check-compiler.test.mjs:1 · describe].

## Data

- `audit-docs-paths.mjs` reads `/home/coder/coder.com/redirects.json` and writes Markdown reports (default `/home/coder/coder/docs/.audit/redirects-audit-YYYY-MM-DD.md`) [E: site/scripts/audit-docs-paths.mjs:382-443 · runCli].

## Configuration

- `audit-docs-paths.mjs` flags: `--redirects`, `--roots` (comma-separated), `--out` [E: site/scripts/audit-docs-paths.mjs:388-403 · runCli].
- `check-compiler.mjs` hardcoded `targetDirs` list (comment notes it must match `site/vite.config.mts`) and `MAX_ERROR_LENGTH = 120` [E: site/scripts/check-compiler.mjs:19-31 · targetDirs].

## Side effects

- `audit-docs-paths.mjs` creates output parent directories (`fs.mkdirSync(..., { recursive: true })`) and writes the Markdown audit report [E: site/scripts/audit-docs-paths.mjs:442-443 · runCli].
- `pixelStorybookCi.mjs` monkey-patches `globalThis.fetch` and executes Pixel visual test uploads [E: site/scripts/pixelStorybookCi.mjs:13-25 · run].
- `warmup-storybook-cache.mjs` starts a Vite dev server listening on a port and populates Vite's transform cache [E: site/scripts/warmup-storybook-cache.mjs:11-27 · createServer].

## Error handling and resilience

- `audit-docs-paths.mjs` logs warnings and skips missing `--roots` directories; `walk` catches `ENOENT`/`ENOTDIR` and rethrows other filesystem errors; `docsRedirects` throws `TypeError` on non-array inputs [E: site/scripts/audit-docs-paths.mjs:36-40 · docsRedirects; site/scripts/audit-docs-paths.mjs:217-220 · walk; site/scripts/audit-docs-paths.mjs:413-416 · runCli].
- `check-compiler.mjs` sets `hadCollectionErrors = true` on missing target directories (`ENOENT`) and catches Babel transform exceptions as line-0 diagnostics so one malformed file does not abort scanning [E: site/scripts/check-compiler.mjs:56-62 · collectFiles; site/scripts/check-compiler.mjs:171-181 · compileFile].
- `warmup-storybook-cache.mjs` ignores individual story warmup rejections via `.catch(() => {})` [E: site/scripts/warmup-storybook-cache.mjs:23 · createServer].

## Tests

- `audit-docs-paths.test.mjs` (715 lines): unit and end-to-end temp-dir tests covering `docsRedirects`, `matchRedirect`, `findMatchingRedirect`, `stripQueryAndFragment`, `literalPrefix`, all 4 regexes, `extractReferences`, `repoForFile`/`relForFile`, `escapeMd`, `suggestedFixForKind`, `buildReport`, `walk`, and `runCli` [E: site/scripts/audit-docs-paths.test.mjs:27-715 · runCli].
- `check-compiler.test.mjs` (203 lines): unit tests for `shortenMessage`, `deduplicateDiagnostics`, `shortPath`, and `findUnmemoizedClosureDeps` (including documenting the IIFE false-positive limitation) [E: site/scripts/check-compiler.test.mjs:9-203 · findUnmemoizedClosureDeps].
- No tests exist for `pixelStorybookCi.mjs` or `warmup-storybook-cache.mjs` [E: site/scripts/pixelStorybookCi.mjs:1-25 · run; site/scripts/warmup-storybook-cache.mjs:1-27 · createServer].

## Features implemented here

- Automated detection of stale documentation links in frontend source, CI enforcement of React Compiler clean builds and memoization preservation, CI verdict enforcement for Pixel Storybook (`0.3.0` workaround), and Storybook Vite cache pre-warming [E: site/scripts/audit-docs-paths.mjs:1-19 · runCli; site/scripts/check-compiler.mjs:1-10 · compileFile; site/scripts/pixelStorybookCi.mjs:1-25 · run; site/scripts/warmup-storybook-cache.mjs:1-27 · createServer].

## Markers

- None (`TODO`, `FIXME`, `HACK`, `XXX` count: `0`; `pixelStorybookCi.mjs` documents a temporary workaround for `@coder/pixel-storybook` `0.3.0` exiting `0` on failure) [E: site/scripts/pixelStorybookCi.mjs:1-7 · run].

## Findings

1. **Hardcoded `/home/coder/` default paths in `audit-docs-paths.mjs`**: Default `--redirects`, `--roots`, and `--out` assume a Coder dogfood workspace layout under `/home/coder/coder` and `/home/coder/coder.com`, rather than resolving relative to `import.meta.url` [E: site/scripts/audit-docs-paths.mjs:382-403 · runCli].
2. **Duplicated `targetDirs` allowlist in `check-compiler.mjs`**: `targetDirs` must be manually kept in sync with `vite.config.mts` (drift silently skips compiling newly opted-in directories) [E: site/scripts/check-compiler.mjs:19-26 · targetDirs].
3. **Brittle private `node_modules` imports and global `fetch` monkey-patch in `pixelStorybookCi.mjs`**: Imports unexported `../node_modules/@coder/pixel-storybook/build/{config,runner}.js` files directly and assumes `init?.body` is always a JSON string when `method === "PATCH"` to `/api/build` (throws if body is `FormData`/`Uint8Array` or omitted) [E: site/scripts/pixelStorybookCi.mjs:8-18 · run].
4. **Windows path separator bug in `warmup-storybook-cache.mjs`**: Uses `readdirSync(..., { recursive: true })` and prepends `/src/${f}` without normalizing backslashes on Windows, and calls `await server.listen()` on the default Vite port without passing port `0` or `--port` [E: site/scripts/warmup-storybook-cache.mjs:11-20 · createServer].
5. **`check-compiler.mjs` `CLOSURE_RHS` false positives on IIFEs and multi-line arrow definitions**: Documented by test `matches IIFEs` (`const config = (() => ...)()`), while single-line regex also misses multi-line `const fn =\n  () => {}` declarations [E: site/scripts/check-compiler.mjs:37 · CLOSURE_RHS; site/scripts/check-compiler.test.mjs:184-202 · findUnmemoizedClosureDeps].
6. **Inaccurate `new URL("..", import.meta.url).pathname` on paths with spaces or Windows drive letters in `check-compiler.mjs`**: Uses `.pathname` instead of `fileURLToPath(new URL("..", import.meta.url))` (unlike line 294 which uses `fileURLToPath`) [E: site/scripts/check-compiler.mjs:17 · siteDir; site/scripts/check-compiler.mjs:294 · targetDirs].

## Doc discrepancies

- `audit-docs-paths.mjs` header comment states `"The output file defaults to today's date"`, which matches `defaultOutForToday()`, though it hardcodes `/home/coder/coder/docs/.audit/...` even when invoked from another checkout path [E: site/scripts/audit-docs-paths.mjs:16-17 · runCli; site/scripts/audit-docs-paths.mjs:382-385 · defaultOutForToday].

## Completeness

- Total files in module: `6` (`6` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `6 / 6` (`1,753 / 1,753` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/scripts/audit-docs-paths.mjs` | SOURCE | FULL | 453 | 453 | Audits TS/TSX `/docs/*` references against `redirects.json` |
| `site/scripts/audit-docs-paths.test.mjs` | TEST | FULL | 715 | 715 | Unit and CLI integration tests for docs path auditing |
| `site/scripts/check-compiler.mjs` | SOURCE | FULL | 330 | 330 | React Compiler diagnostic & scope-pruning checker |
| `site/scripts/check-compiler.test.mjs` | TEST | FULL | 203 | 203 | Unit tests for compiler message/dep-check helpers |
| `site/scripts/pixelStorybookCi.mjs` | SOURCE | FULL | 25 | 25 | Pixel Storybook 0.3.0 CI exit-code wrapper |
| `site/scripts/warmup-storybook-cache.mjs` | SOURCE | FULL | 27 | 27 | Pre-warms Vite transform cache for `*.stories.tsx` |
