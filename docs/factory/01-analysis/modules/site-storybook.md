# Module Dossier: `site-storybook`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `site-storybook`

## Purpose

Configures Storybook (`@storybook/react-vite`), global decorators/themes/viewports, Vitest Storybook browser/unit test setup, and static fixture media for `site/src/**/*.stories.tsx` and Pixel visual regression testing [E: site/.storybook/main.ts:1-37 · StorybookConfig; site/.storybook/preview.tsx:1-159 · decorators; site/.storybook/vitest.setup.ts:1-29 · setProjectAnnotations].

## Public interface

- `site/.storybook/main.ts` (default export `StorybookConfig`):
  - Story glob: `../src/**/*.stories.tsx` [E: site/.storybook/main.ts:4 · stories].
  - Addons: `@storybook/addon-a11y`, `@storybook/addon-docs`, `@storybook/addon-links`, `@storybook/addon-themes`, `storybook-addon-remix-react-router`, `@storybook/addon-vitest`, `@storybook/addon-mcp` [E: site/.storybook/main.ts:6-14 · addons].
  - Static dirs: `../static` and `./static` [E: site/.storybook/main.ts:16 · staticDirs].
  - `viteFinal`: injects `allowedHosts: [".coder", ".dogfood.cdr.dev"]` into `config.server` [E: site/.storybook/main.ts:27-36 · viteFinal].
- `site/.storybook/preview.tsx`:
  - `parameters`: `storySort` (`["design", "pages", "modules", "components"]`), expanded controls with color/date matchers, and custom viewports (`ipad`, `iphone12`, `desktopZoom200`, `terminal`) [E: site/.storybook/preview.tsx:40-95 · parameters].
  - `decorators`: `[withRouter, withQuery, withTheme, withSkipAnimations]` [E: site/.storybook/preview.tsx:154-159 · decorators].
- `site/.storybook/vitest.setup.ts`: applies project annotations for Vitest Storybook runs, preloads `@pierre/diffs` Shiki themes, and resets `document.body.style.pointerEvents` before each test [E: site/.storybook/vitest.setup.ts:6-29 · setProjectAnnotations].

## Internal structure and key flows

1. **Host allowlisting (`main.ts`)**: Configures `core.allowedHosts` and restores `config.server.allowedHosts` inside `viteFinal` because Storybook strips Vite's server allowlist, enabling access via Coder Desktop and port sharing (`.coder`, `.dogfood.cdr.dev`) [E: site/.storybook/main.ts:23-35 · viteFinal].
2. **Global story wrapper (`preview.tsx`)**:
   - Initializes theme switcher state across `Object.keys(themes)` with default `"dark"`, and sets `MotionGlobalConfig.skipAnimations = isPixel()` [E: site/.storybook/preview.tsx:15-17 · initializeThemeState].
   - Under `isPixel()`, injects a `<style>` tag disabling all CSS animations/transitions and forcing `pointer-events: auto !important` on `[role="dialog"]` and `[role="alertdialog"]` to prevent Radix DismissableLayer animation/commit races during Pixel play functions [E: site/.storybook/preview.tsx:19-38 · isPixel].
   - `withQuery` creates a fresh `QueryClient` per story (`staleTime: Infinity`, `refetchInterval: false`, `retry: false`) and seeds `parameters.queries` entries via `queryClient.setQueryData` [E: site/.storybook/preview.tsx:97-119 · withQuery].
   - `withTheme` resolves `themeOverride` or selected addon theme, falls back to `"dark"` via `isConcreteThemeName`, sets `<html class="${baseModeFor(concreteName)} ${concreteName}">` for Tailwind `dark:` selectors, and wraps the story in `<StrictMode>`, `<ThemeContextProvider>`, `<AppearanceProvider>`, and `<TooltipProvider delayDuration={100}>` [E: site/.storybook/preview.tsx:121-146 · withTheme].
   - `withSkipAnimations` wraps `<MotionConfig skipAnimations={isPixel()}>` [E: site/.storybook/preview.tsx:148-152 · withSkipAnimations].
3. **Font preloading (`preview-head.html`)**: Preloads `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` WOFF2 files from `/node_modules/` [E: site/.storybook/preview-head.html:1-4 · preview-head].
4. **Vitest Storybook setup (`vitest.setup.ts`)**: Calls `setProjectAnnotations([previewAnnotations])`, warms `@pierre/diffs` highlighter (`github-dark-high-contrast`, `github-light`) in `beforeAll` so StrictMode double-mounts render diffs synchronously, and clears `document.body.style.pointerEvents` in `beforeEach` to avoid Radix modal cleanup leaks across stories [E: site/.storybook/vitest.setup.ts:6-29 · preloadHighlighter].

## Dependencies

- Internal: `../src/index.css`, `../src/theme/globalFonts`, `../src/components/Tooltip/Tooltip`, `../src/theme`, `../src/theme/appearance`, `../src/theme/context` [E: site/.storybook/preview.tsx:1-13 · ThemeContextProvider].
- External: `@storybook/react-vite`, `@storybook/addon-a11y`, `@storybook/addon-docs`, `@storybook/addon-links`, `@storybook/addon-themes`, `@storybook/addon-vitest`, `@storybook/addon-mcp`, `storybook-addon-remix-react-router`, `@coder/pixel-storybook/storyapi`, `motion/react`, `react-query`, `@pierre/diffs`, `vitest` [E: site/.storybook/main.ts:1-19 · addons; site/.storybook/preview.tsx:3-9 · isPixel; site/.storybook/vitest.setup.ts:1-3 · preloadHighlighter].

## Data

- Static story test fixtures under `site/.storybook/static/`: `tiny-recording.mp4` (`1,582` bytes) and `tiny-thumbnail.png` (`1x1`, `69` bytes) [E: site/.storybook/main.ts:16 · staticDirs].

## Configuration

- Viewport presets: `ipad` (`768x1024`), `iphone12` (`390x844`), `desktopZoom200` (`720x450`), `terminal` (`400x400`) [E: site/.storybook/preview.tsx:55-94 · parameters].
- Default theme: `"dark"`; tooltip delay: `100ms`; React Query `retry: false`, `staleTime: Number.POSITIVE_INFINITY` [E: site/.storybook/preview.tsx:15-139 · withQuery].

## Side effects

- `preview.tsx` mutates `MotionGlobalConfig.skipAnimations`, appends a `<style>` element to `document.head` when `isPixel()` is true, and mutates `document.querySelector("html")` `class` attribute on every story render [E: site/.storybook/preview.tsx:17-38 · isPixel; site/.storybook/preview.tsx:131 · withTheme].
- `vitest.setup.ts` preloads Shiki themes globally and resets `document.body.style.pointerEvents = ""` before each test [E: site/.storybook/vitest.setup.ts:16-29 · beforeEach].

## Error handling and resilience

- `withTheme` guards against unknown theme names using `isConcreteThemeName(selected) ? selected : "dark"` [E: site/.storybook/preview.tsx:125 · withTheme].
- `preview.tsx` and `vitest.setup.ts` explicitly work around StrictMode remount races with `@pierre/diffs` and Radix `DismissableLayer` pointer-event locks [E: site/.storybook/preview.tsx:19-38 · isPixel; site/.storybook/vitest.setup.ts:10-29 · preloadHighlighter].

## Tests

- `site/.storybook/vitest.setup.ts` is the Vitest setup harness enabling all `*.stories.tsx` files to execute as Vitest browser/unit tests with `play` functions [E: site/.storybook/vitest.setup.ts:1-29 · setProjectAnnotations].

## Features implemented here

- Storybook 9/Vite dev environment, Coder MCP addon (`@storybook/addon-mcp`), accessibility addon, Pixel deterministic visual snapshot mode, React Router/React Query/Theme decorators, and Vitest story test integration [E: site/.storybook/main.ts:6-36 · addons; site/.storybook/preview.tsx:15-159 · decorators].

## Markers

- None (`TODO`, `FIXME`, `HACK`, `XXX` count: `0`) [E: site/.storybook/main.ts:1-37 · StorybookConfig; site/.storybook/preview.tsx:1-159 · decorators].

## Findings

1. **Invalid CSS pixel units omitted on `terminal` viewport**: `viewport.options.terminal.styles` specifies `"400"` instead of `"400px"`, whereas `ipad`, `iphone12`, and `desktopZoom200` all include `"px"` units [E: site/.storybook/preview.tsx:59-92 · parameters].
2. **Global `<style>` tag injected at module load under `isPixel()`**: The `if (isPixel())` block appends an inline `<style>` tag to `document.head` at module evaluation time without cleanup, and mutates `MotionGlobalConfig.skipAnimations` globally [E: site/.storybook/preview.tsx:17-38 · isPixel].
3. **Hardcoded `/node_modules/` preload URLs in `preview-head.html`**: Preload `<link>` tags point directly to `/node_modules/@fontsource-variable/geist/...`, which works in Vite dev server but 404s in a static `storybook-static` build unless served from root `/node_modules/` [E: site/.storybook/preview-head.html:1-4 · preview-head].
4. **Hardcoded `viteFinal` host allowlist and Pixel workaround comment**: `allowedHosts` allows `.coder` and `.dogfood.cdr.dev` [E: site/.storybook/main.ts:24-33 · viteFinal].

## Doc discrepancies

- None observed inside `site/.storybook/` [E: site/.storybook/main.ts:1-37 · StorybookConfig; site/.storybook/preview.tsx:1-159 · decorators].

## Completeness

- Total files in module: `6` (`4` `FULL`, `0` `STRUCTURED`, `2` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `4 / 4` (`229 / 229` lines).
- CATALOG files accounted for via ledger metadata: `2` binary media assets (`0` text lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `site/.storybook/main.ts` | SOURCE | FULL | 37 | 37 | Storybook Vite config, addons, staticDirs, allowedHosts |
| `site/.storybook/preview-head.html` | UI_TEXT | FULL | 4 | 4 | Font preload tags for Geist and Geist Mono |
| `site/.storybook/preview.tsx` | SOURCE | FULL | 159 | 159 | Global parameters, Pixel Radix fixes, React Query/Theme/Router decorators |
| `site/.storybook/static/tiny-recording.mp4` | BINARY | CATALOG | 0 | 0 | Binary asset (.mp4, 1582 bytes) |
| `site/.storybook/static/tiny-thumbnail.png` | BINARY | CATALOG | 0 | 0 | Binary asset (.png, 1x1) |
| `site/.storybook/vitest.setup.ts` | SOURCE | FULL | 29 | 29 | Vitest story annotations, `@pierre/diffs` preload, Radix body reset |
