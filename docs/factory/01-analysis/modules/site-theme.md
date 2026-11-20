# Module Dossier: `site-theme`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-theme`

## Purpose

Defines Coder's frontend theme registry, semantic role/palette/branding/Monaco token contracts across six concrete themes (`dark`, `light`, `dark-protan-deuter`, `light-protan-deuter`, `dark-tritan`, `light-tritan`), theme preference migration and OS color-scheme sync hooks, built-in icon catalogs and external image CSS filter mapping, and terminal/body font definitions [E: site/src/theme/index.ts:34-112 · resolveThemeName; site/src/theme/themeMode.ts:73-188 · migrateLegacyPreference; site/src/theme/externalImages.ts:33-196 · getExternalImageStylesFromUrl].

## Public interface

- **Theme Registry & Context (`site/src/theme/index.ts`, `context.tsx`, `appearance.tsx`)**:
  - `Theme`, `DEFAULT_THEME` (`"dark"`), `CONCRETE_THEMES`, `ConcreteThemeName`, `isConcreteThemeName()`, `legacyAutoToSync()`, `resolveThemeName()`, `baseModeFor()`, and default-exported `theme` map [E: site/src/theme/index.ts:14-112 · resolveThemeName].
  - `ThemeContextProvider`, `useTheme()` [E: site/src/theme/context.tsx:11-26 · useTheme].
  - `AppearanceProvider`, `useAppearance()` (exposes `{ externalImages }`) [E: site/src/theme/appearance.tsx:27-49 · useAppearance].
- **Theme Mode & OS Color Scheme (`site/src/theme/themeMode.ts`, `usePreferredColorScheme.ts`)**:
  - `ThemeModeDraft`, `migrateLegacyPreference()`, `resolveActiveThemeName()`, `switchToSingle()`, `draftToUpdate()`, `draftFromState()` [E: site/src/theme/themeMode.ts:24-188 · ThemeModeDraft].
  - `usePreferredColorScheme()` returning `"dark" | "light"` via `useSyncExternalStore` [E: site/src/theme/usePreferredColorScheme.ts:40-46 · usePreferredColorScheme].
- **Theme Token Types (`roles.ts`, `palette.ts`, `branding.ts`, `experimental.ts`, `tailwindColors.ts`)**:
  - `Roles`, `ThemeRole`, `Role`, `InteractiveRole` (`error`, `warning`, `notice`, `info`, `success`, `active`, `inactive`, `danger`, `preview`) [E: site/src/theme/roles.ts:1-72 · Roles].
  - `Palette`, `Branding`, `NewTheme`, and static Tailwind v3/v4 hex palette (`tailwindColors.ts`) [E: site/src/theme/palette.ts:5-20 · Palette; site/src/theme/branding.ts:1-29 · Branding; site/src/theme/experimental.ts:3-11 · NewTheme; site/src/theme/tailwindColors.ts:1-291 · tailwindColors].
- **Fonts, Icons & External Images (`constants.ts`, `globalFonts.ts`, `deprecatedIcons.ts`, `icons.json`, `externalImages.ts`)**:
  - `MONOSPACE_FONT_FAMILY`, `terminalFonts`, `terminalFontLabels`, `DEFAULT_TERMINAL_FONT` (`"geist-mono"`), `navHeight` (`62`), `containerWidth` (`1380`), `containerWidthMedium` (`1080`), `sidePadding` (`24`) [E: site/src/theme/constants.ts:5-41 · terminalFonts].
  - `DEPRECATED_ICONS` list (`13` legacy `.svg`/`.png` icon filenames) and `icons.json` (`159` built-in icon filenames) [E: site/src/theme/deprecatedIcons.ts:8-32 · DEPRECATED_ICONS; site/src/theme/icons.json:1-161 · icons].
  - `ExternalImageModeStyles`, `forDarkThemes`, `forLightThemes`, `parseImageParameters()`, `getExternalImageStylesFromUrl()`, `defaultParametersForBuiltinIcons` (`47` entries) [E: site/src/theme/externalImages.ts:1-196 · getExternalImageStylesFromUrl].

## Internal structure and key flows

1. **Concrete Theme Composition (`dark/`, `light/`, `*ProtanDeuter/`, `*Tritan/`)**:
   - Base `dark` and `light` themes assemble `palette`, `externalImages` (`forDarkThemes`/`forLightThemes`), `experimental` (`l1`, `l2`, `pillDefault`), `branding`, `monaco` (`vs-dark` / `vs` token rules), and `roles` [E: site/src/theme/dark/index.ts:8-15 · dark; site/src/theme/light/index.ts:8-15 · light].
   - Colorblind variants (`darkProtanDeuter`, `lightProtanDeuter`, `darkTritan`, `lightTritan`) reuse base `palette`, `branding`, `experimental`, `monaco`, and `externalImages`, overriding only `roles.ts` to shift red/green or amber/blue axes (e.g., `success` to sky blue, `warning` to fuchsia, `danger` to orange) [E: site/src/theme/darkProtanDeuter/roles.ts:4-166 · roles; site/src/theme/darkTritan/roles.ts:45-106 · roles; site/src/theme/lightProtanDeuter/roles.ts:4-165 · roles; site/src/theme/lightTritan/roles.ts:45-106 · roles].
2. **Legacy Preference Migration & Sync State (`themeMode.ts`)**:
   - `migrateLegacyPreference` prioritizes explicit `theme_mode` (`"sync"` or `"single"`), else converts legacy `theme_preference` values (`"auto"`, `"auto-protan-deuter"`, `"auto-tritan"`) via `legacyAutoToSync`, falling back to `"single"` with `DEFAULT_THEME` (`"dark"`) [E: site/src/theme/themeMode.ts:73-107 · migrateLegacyPreference; site/src/theme/index.ts:61-82 · legacyAutoToSync].
   - `draftFromState` seeds `single` from `state.dark` when in sync mode or restores `light`/`dark` slots via `FAMILY_PAIR` when in single mode; `draftToUpdate` mirrors the active slot into `theme_preference` for backward compatibility [E: site/src/theme/themeMode.ts:54-67 · FAMILY_PAIR; site/src/theme/themeMode.ts:145-188 · draftFromState].
3. **OS Color Scheme Subscription (`usePreferredColorScheme.ts`)**:
   - Reads `window.matchMedia("(prefers-color-scheme: light)")`, returns `"dark"` for SSR (`getServerPreferredColorScheme`) and when `matchMedia` is absent, and subscribes to `"change"` events via `useSyncExternalStore` [E: site/src/theme/usePreferredColorScheme.ts:7-46 · usePreferredColorScheme].
4. **External Image & Built-in Icon Filtering (`externalImages.ts`)**:
   - `getExternalImageStylesFromUrl` parses URLs against `location.origin`, inspects `?monochrome`, `?whiteWithColor`, or `?blackWithColor` (plus validated `brightness` matching `/^\d+(\.\d+)?%?$/`), and falls back to `defaultParametersForBuiltinIcons` for same-origin `/icon/*` paths [E: site/src/theme/externalImages.ts:58-196 · getExternalImageStylesFromUrl].
5. **Typography (`globalFonts.ts`, `constants.ts`, `fonts/`)**:
   - Loads `@fontsource-variable/geist`, `@fontsource-variable/geist-mono`, `@fontsource/ibm-plex-mono`, `fira-code`, `source-code-pro`, `jetbrains-mono`, and `./fonts/coder-terminal-symbols.css` (`"Coder Terminal Symbols"` WOFF2 covering Powerline glyphs `U+E0A0, U+E0B0-E0BF`) [E: site/src/theme/globalFonts.ts:1-14 · globalFonts; site/src/theme/fonts/coder-terminal-symbols.css:5-12 · font-face].

## Dependencies

- Internal: `#/api/typesGenerated` (`TerminalFontName`), `../index.css`, `../../index.html`, `../../static/manifest.json` (in `cssVariables.test.ts`) [E: site/src/theme/constants.ts:1 · TerminalFontName; site/src/theme/cssVariables.test.ts:134-250 · cssVariables].
- External: `react`, `monaco-editor` (type-only), `@fontsource/*`, `@fontsource-variable/*` [E: site/src/theme/appearance.tsx:1 · useAppearance; site/src/theme/dark/monaco.ts:1 · monaco; site/src/theme/globalFonts.ts:2-14 · globalFonts].

## Data

- `site/src/theme/icons.json`: JSON array of `159` icon filenames [E: site/src/theme/icons.json:1-161 · icons].
- `site/src/theme/fonts/coder-terminal-symbols-powerline.woff2`: `948`-byte Powerline fallback font (`CATALOG` binary asset), licensed under MIT in `coder-terminal-symbols-LICENSE.txt` [E: site/src/theme/fonts/coder-terminal-symbols-LICENSE.txt:1-21 · LICENSE; site/src/theme/fonts/coder-terminal-symbols.css:10 · font-face].

## Configuration

- `DEFAULT_THEME = "dark"`, `DEFAULT_TERMINAL_FONT = "geist-mono"`, `navHeight = 62`, `containerWidth = 1380`, `containerWidthMedium = 1080`, `sidePadding = 24` [E: site/src/theme/index.ts:34 · DEFAULT_THEME; site/src/theme/constants.ts:36-41 · DEFAULT_TERMINAL_FONT].
- `theme` CSS variables and `index.html` / `manifest.json` `theme-color` values are cross-checked by `cssVariables.test.ts` [E: site/src/theme/cssVariables.test.ts:133-260 · cssVariables].

## Side effects

- `globalFonts.ts` imports `@fontsource` CSS bundles and `coder-terminal-symbols.css` at module load for global `@font-face` registration [E: site/src/theme/globalFonts.ts:1-14 · globalFonts].
- `usePreferredColorScheme.ts` registers and cleans up `MediaQueryList` `"change"` listeners [E: site/src/theme/usePreferredColorScheme.ts:27-38 · subscribePreferredColorScheme].

## Error handling and resilience

- `useTheme()` and `useAppearance()` throw explicit errors if invoked outside `ThemeContextProvider` / `AppearanceProvider` [E: site/src/theme/context.tsx:20-26 · useTheme; site/src/theme/appearance.tsx:43-49 · useAppearance].
- `getExternalImageStylesFromUrl` catches `new URL(...)` errors for incomplete user-typed URLs and returns `undefined`; `parseInvertFilterParameters` validates `brightness` with a strict regex to block CSS injection [E: site/src/theme/externalImages.ts:58-126 · getExternalImageStylesFromUrl].
- `usePreferredColorScheme` guards `window.matchMedia?.` and `addEventListener?.` with optional chaining for older/headless environments [E: site/src/theme/usePreferredColorScheme.ts:7-38 · usePreferredColorScheme].

## Tests

- `colorblind.test.ts` (169 lines): tests `resolveThemeName`, registry completeness against `CONCRETE_THEMES`, `isConcreteThemeName`, `legacyAutoToSync`, `baseModeFor`, and protan-deuter/tritan role separations [E: site/src/theme/colorblind.test.ts:9-169 · resolveThemeName].
- `constants.test.ts` (9 lines): verifies every `terminalFonts` entry appends `'Coder Terminal Symbols', monospace` [E: site/src/theme/constants.test.ts:3-9 · terminalFonts].
- `cssVariables.test.ts` (260 lines): verifies `index.css` declares all `40` `REQUIRED_VARIABLES` across all concrete themes, checks CVD color separation, and matches `index.html` and `static/manifest.json` theme colors [E: site/src/theme/cssVariables.test.ts:10-260 · REQUIRED_VARIABLES].
- `externalImages.test.ts` (95 lines): tests built-in icon defaults, query overrides, invalid URLs, and XSS-safe `brightness` validation [E: site/src/theme/externalImages.test.ts:8-95 · externalImages].
- `themeMode.test.ts` (328 lines): tests `migrateLegacyPreference`, `resolveActiveThemeName`, `switchToSingle`, `draftToUpdate`, and `draftFromState` [E: site/src/theme/themeMode.test.ts:20-328 · migrateLegacyPreference].
- `usePreferredColorScheme.test.tsx` (68 lines): tests SSR `"dark"` snapshot, client `"light"` resolution, and `"change"` event updates [E: site/src/theme/usePreferredColorScheme.test.tsx:32-68 · usePreferredColorScheme].

## Features implemented here

- Six-theme design system (`dark`, `light`, `dark-protan-deuter`, `light-protan-deuter`, `dark-tritan`, `light-tritan`) with semantic roles, Monaco editor themes, OS-synced vs single-theme user preference state machine, CVD-safe palette guarantees, built-in icon catalog, CSS filter tinting for external logos, and Nerd Font Powerline terminal glyph fallback [E: site/src/theme/index.ts:36-112 · CONCRETE_THEMES; site/src/theme/themeMode.ts:73-188 · migrateLegacyPreference; site/src/theme/externalImages.ts:110-196 · getExternalImageStylesFromUrl].

## Markers

- `@deprecated prefer roles or CSS variables when possible` on `Theme.palette` [E: site/src/theme/index.ts:15 · Theme].
- No `TODO`, `FIXME`, `HACK`, or `XXX` markers present [E: site/src/theme/index.ts:1-112 · Theme].

## Findings

1. **`usePreferredColorScheme` crashes when `window` is undefined (Node SSR without JSDOM) and omits legacy `addListener` fallback**: `getPreferredColorScheme` and `subscribePreferredColorScheme` invoke `getColorSchemeQuery()` inside `useSyncExternalStore`, which calls `window.matchMedia` directly; while `renderToString` uses `getServerPreferredColorScheme`, calling `getPreferredColorScheme` or `subscribePreferredColorScheme` in any non-browser context throws `ReferenceError: window is not defined`, and Safari <14 `MediaQueryList.addListener` is not wired [E: site/src/theme/usePreferredColorScheme.ts:7-38 · getColorSchemeQuery].
2. **`getExternalImageStylesFromUrl` throws `ReferenceError` if `location` is undefined and skips `defaultParametersForBuiltinIcons` when any query string is present**: `new URL(urlString, location.origin)` assumes global `location`, and `if (url.search)` returns before checking `defaultParametersForBuiltinIcons`, so appending `?v=2` to `/icon/aws.svg` loses its default `whiteWithColor&brightness=1.5` filter [E: site/src/theme/externalImages.ts:123-140 · getExternalImageStylesFromUrl].
3. **`dark/roles.ts` and `light/roles.ts` mix Tailwind hex literals with dynamic CSS variable `hsl(var(--...))` only for `error`**: `roles.error` uses `hsl(var(--surface-destructive))`, `hsl(var(--border-destructive))`, and `hsl(var(--content-destructive))`, whereas all other roles (`danger`, `warning`, `success`, etc.) hardcode static hex strings from `tailwindColors`, and CVD `roles.ts` files hardcode `colors.red[...]` for `error` instead of CSS variables [E: site/src/theme/dark/roles.ts:35-44 · roles; site/src/theme/darkProtanDeuter/roles.ts:41-50 · roles; site/src/theme/light/roles.ts:35-44 · roles].
4. **Inconsistent `disabled.text` token contrast in `light/roles.ts`, `lightProtanDeuter/roles.ts`, and `lightTritan/roles.ts` for `active`**: `light/roles.ts` (and both light CVD variants) sets `active.disabled.text` to `colors.sky[200]` on `colors.sky[50]` background, whereas `success.disabled.text` uses `colors.sky[800]` / `colors.green[800]` and `danger.disabled.text` uses `colors.orange[800]` [E: site/src/theme/light/roles.ts:84-123 · roles; site/src/theme/lightProtanDeuter/roles.ts:92-131 · roles; site/src/theme/lightTritan/roles.ts:86-125 · roles].
5. **`DEPRECATED_ICONS` are still listed in `icons.json`**: All `13` deprecated icon filenames (e.g., `"apple-black.svg"`, `"aws.png"`, `"node.svg"`) remain present in `icons.json`, relying on UI callers to filter `DEPRECATED_ICONS` manually [E: site/src/theme/deprecatedIcons.ts:8-32 · DEPRECATED_ICONS; site/src/theme/icons.json:12-134 · icons].
6. **Stale comment in `externalImages.ts`**: Line 49 in `forLightThemes` reads `// black on a dark background` above `whiteWithColor` (copy-pasted from `forDarkThemes`) instead of `white on a light background` [E: site/src/theme/externalImages.ts:49-50 · forLightThemes].

## Doc discrepancies

- `site/src/theme/externalImages.ts` JSDoc on line 19 shows `eg. /icon/aws.svg?blackWithColor&brightness=1.5` under `whiteWithColor` (instead of `?whiteWithColor`), and line 49 comment says `"black on a dark background"` inside `forLightThemes.whiteWithColor` [E: site/src/theme/externalImages.ts:18-19 · ExternalImageModeStyles; site/src/theme/externalImages.ts:49-50 · forLightThemes].
- `site/src/theme/index.ts` JSDoc on `resolveThemeName` vs `themeMode.ts` `migrateLegacyPreference`: `resolveThemeName` resolves unknown/`""` preferences to `osScheme` (making light OS default to `"light"`), whereas `migrateLegacyPreference` resolves empty/`""` `theme_preference` to `DEFAULT_THEME` (`"dark"`) [E: site/src/theme/index.ts:84-95 · resolveThemeName; site/src/theme/themeMode.ts:103-106 · migrateLegacyPreference].

## Completeness

- Total files in module: `56` (`55` `FULL`, `0` `STRUCTURED`, `1` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `55 / 55` (`3,608 / 3,608` lines).
- CATALOG file (`site/src/theme/fonts/coder-terminal-symbols-powerline.woff2`, `0` text lines / `948` bytes) is tracked from the coverage ledger.

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/src/theme/appearance.tsx` | SOURCE | FULL | 49 | 49 | `AppearanceProvider` and `useAppearance` context |
| `site/src/theme/branding.ts` | SOURCE | FULL | 29 | 29 | `Branding` token type for enterprise/premium/featureStage |
| `site/src/theme/colorblind.test.ts` | TEST | FULL | 169 | 169 | Tests theme registry, `resolveThemeName`, and CVD role separation |
| `site/src/theme/constants.test.ts` | TEST | FULL | 9 | 9 | Verifies terminal font fallback chain |
| `site/src/theme/constants.ts` | SOURCE | FULL | 41 | 41 | Terminal font stacks, labels, layout dimension constants |
| `site/src/theme/context.tsx` | SOURCE | FULL | 26 | 26 | `ThemeContextProvider` and `useTheme` hook |
| `site/src/theme/cssVariables.test.ts` | TEST | FULL | 260 | 260 | Verifies `index.css` variables, CVD separation, `index.html`/`manifest.json` parity |
| `site/src/theme/dark/branding.ts` | SOURCE | FULL | 33 | 33 | Dark theme branding colors |
| `site/src/theme/dark/experimental.ts` | SOURCE | FULL | 52 | 52 | Dark theme `l1`/`l2`/`pillDefault` experimental tokens |
| `site/src/theme/dark/index.ts` | SOURCE | FULL | 15 | 15 | Dark theme bundle export |
| `site/src/theme/dark/monaco.ts` | SOURCE | FULL | 37 | 37 | Dark Monaco editor theme |
| `site/src/theme/dark/palette.ts` | SOURCE | FULL | 21 | 21 | Dark theme base palette |
| `site/src/theme/dark/roles.ts` | SOURCE | FULL | 157 | 157 | Dark theme semantic role colors |
| `site/src/theme/darkProtanDeuter/branding.ts` | SOURCE | FULL | 4 | 4 | Re-exports `../dark/branding` |
| `site/src/theme/darkProtanDeuter/experimental.ts` | SOURCE | FULL | 3 | 3 | Re-exports `../dark/experimental` |
| `site/src/theme/darkProtanDeuter/index.ts` | SOURCE | FULL | 15 | 15 | Dark protanopia/deuteranopia theme bundle |
| `site/src/theme/darkProtanDeuter/monaco.ts` | SOURCE | FULL | 3 | 3 | Re-exports `../dark/monaco` |
| `site/src/theme/darkProtanDeuter/roles.ts` | SOURCE | FULL | 166 | 166 | CVD-safe dark protan-deuter role colors |
| `site/src/theme/darkTritan/branding.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../dark/branding` |
| `site/src/theme/darkTritan/experimental.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../dark/experimental` |
| `site/src/theme/darkTritan/index.ts` | SOURCE | FULL | 15 | 15 | Dark tritanopia theme bundle |
| `site/src/theme/darkTritan/monaco.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../dark/monaco` |
| `site/src/theme/darkTritan/roles.ts` | SOURCE | FULL | 159 | 159 | CVD-safe dark tritan role colors |
| `site/src/theme/deprecatedIcons.ts` | SOURCE | FULL | 32 | 32 | `DEPRECATED_ICONS` exclusion list |
| `site/src/theme/experimental.ts` | SOURCE | FULL | 11 | 11 | `NewTheme` experimental token contract |
| `site/src/theme/externalImages.test.ts` | TEST | FULL | 95 | 95 | External image URL filter and XSS brightness tests |
| `site/src/theme/externalImages.ts` | SOURCE | FULL | 196 | 196 | Dark/light icon filter styles and built-in icon defaults |
| `site/src/theme/fonts/coder-terminal-symbols-LICENSE.txt` | SOURCE | FULL | 21 | 21 | MIT license for Powerline terminal symbol font |
| `site/src/theme/fonts/coder-terminal-symbols-powerline.woff2` | BINARY | CATALOG | 0 | 0 | Binary asset (.woff2, 948 bytes) |
| `site/src/theme/fonts/coder-terminal-symbols.css` | UI_TEXT | FULL | 12 | 12 | `@font-face` for `Coder Terminal Symbols` |
| `site/src/theme/globalFonts.ts` | SOURCE | FULL | 14 | 14 | Imports Fontsource fonts and terminal symbols CSS |
| `site/src/theme/icons.json` | CONFIG | FULL | 161 | 161 | Catalog of 159 built-in workspace/template icons |
| `site/src/theme/index.ts` | SOURCE | FULL | 112 | 112 | Concrete theme registry and resolution helpers |
| `site/src/theme/light/branding.ts` | SOURCE | FULL | 33 | 33 | Light theme branding colors |
| `site/src/theme/light/experimental.ts` | SOURCE | FULL | 52 | 52 | Light theme `l1`/`l2`/`pillDefault` experimental tokens |
| `site/src/theme/light/index.ts` | SOURCE | FULL | 15 | 15 | Light theme bundle export |
| `site/src/theme/light/monaco.ts` | SOURCE | FULL | 37 | 37 | Light Monaco editor theme |
| `site/src/theme/light/palette.ts` | SOURCE | FULL | 21 | 21 | Light theme base palette |
| `site/src/theme/light/roles.ts` | SOURCE | FULL | 157 | 157 | Light theme semantic role colors |
| `site/src/theme/lightProtanDeuter/branding.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../light/branding` |
| `site/src/theme/lightProtanDeuter/experimental.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../light/experimental` |
| `site/src/theme/lightProtanDeuter/index.ts` | SOURCE | FULL | 15 | 15 | Light protanopia/deuteranopia theme bundle |
| `site/src/theme/lightProtanDeuter/monaco.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../light/monaco` |
| `site/src/theme/lightProtanDeuter/roles.ts` | SOURCE | FULL | 165 | 165 | CVD-safe light protan-deuter role colors |
| `site/src/theme/lightTritan/branding.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../light/branding` |
| `site/src/theme/lightTritan/experimental.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../light/experimental` |
| `site/src/theme/lightTritan/index.ts` | SOURCE | FULL | 15 | 15 | Light tritanopia theme bundle |
| `site/src/theme/lightTritan/monaco.ts` | SOURCE | FULL | 1 | 1 | Re-exports `../light/monaco` |
| `site/src/theme/lightTritan/roles.ts` | SOURCE | FULL | 159 | 159 | CVD-safe light tritan role colors |
| `site/src/theme/palette.ts` | SOURCE | FULL | 20 | 20 | `Palette` type definition |
| `site/src/theme/roles.ts` | SOURCE | FULL | 72 | 72 | `Roles`, `Role`, and `InteractiveRole` types |
| `site/src/theme/tailwindColors.ts` | SOURCE | FULL | 291 | 291 | Static Tailwind color scale hex map |
| `site/src/theme/themeMode.test.ts` | TEST | FULL | 328 | 328 | Tests theme mode migration and draft serialization |
| `site/src/theme/themeMode.ts` | SOURCE | FULL | 188 | 188 | Theme sync/single state machine and legacy migration |
| `site/src/theme/usePreferredColorScheme.test.tsx` | TEST | FULL | 68 | 68 | Tests `usePreferredColorScheme` SSR and matchMedia updates |
| `site/src/theme/usePreferredColorScheme.ts` | SOURCE | FULL | 46 | 46 | `useSyncExternalStore` OS color scheme hook |
