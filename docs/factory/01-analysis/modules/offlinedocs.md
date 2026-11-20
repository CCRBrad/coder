# Module Dossier: `offlinedocs`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `offlinedocs`

## Purpose

The `offlinedocs` Next.js application (`coder-docs-generator`) statically exports the `docs/` Markdown tree and `docs/manifest.json` into standalone HTML/asset bundles for offline viewing inside Coder deployments [E: offlinedocs/next.config.js:1-8 · nextConfig; offlinedocs/package.json:1-14 · scripts; offlinedocs/pages/[[...slug]].tsx:70-263 · getStaticProps].

## Public interface

- **Package scripts (`offlinedocs/package.json`)**:
  - `dev`: runs `pnpm copy-images && next dev` [E: offlinedocs/package.json:5 · scripts].
  - `build`: runs `next build` [E: offlinedocs/package.json:6 · scripts].
  - `export`: runs `pnpm copy-images && next build` (producing static export under `out/` via `output: "export"`) [E: offlinedocs/package.json:8 · scripts; offlinedocs/next.config.js:3 · nextConfig].
  - `copy-images`: executes `sh ./scripts/copyImages.sh` (`cp -r ../docs/images/ public/images`) [E: offlinedocs/package.json:9 · scripts; offlinedocs/scripts/copyImages.sh:1-3 · copyImages].
  - `lint` / `lint:types`: runs `tsc --noEmit` [E: offlinedocs/package.json:10-11 · scripts].
  - `format` / `format:check`: runs Biome formatting [E: offlinedocs/package.json:12-13 · scripts].
- **Next.js pages & plugins**:
  - `MyApp` (`offlinedocs/pages/_app.tsx`): wraps pages with `<ChakraProvider>` and dark/light `<link>` favicon tags [E: offlinedocs/pages/_app.tsx:15-52 · MyApp].
  - `DocsPage`, `getStaticPaths`, `getStaticProps` (`offlinedocs/pages/[[...slug]].tsx`): catch-all static docs route [E: offlinedocs/pages/[[...slug]].tsx:217-263 · getStaticProps; offlinedocs/pages/[[...slug]].tsx:429-658 · DocsPage].
  - `coderGithubAlert` (`offlinedocs/lib/coderGithubAlert.ts`): default-exported rehype plugin transforming GitHub-style `[!note]`, `[!tip]`, `[!important]`, `[!warning]`, and `[!caution]` blockquotes into alert `<div>` elements with Octicon SVGs [E: offlinedocs/lib/coderGithubAlert.ts:38-215 · coderGithubAlert].

## Internal structure and key flows

1. **Manifest & content loading (`[[...slug]].tsx`)**:
   - `readContentFile` resolves files relative to `path.join(process.cwd(), "..", "docs")` [E: offlinedocs/pages/[[...slug]].tsx:70-74 · readContentFile].
   - `getManifest` reads and caches `../docs/manifest.json` (`Manifest` with `versions` and recursive `routes`) [E: offlinedocs/pages/[[...slug]].tsx:55 · Manifest; offlinedocs/pages/[[...slug]].tsx:171-179 · getManifest].
   - `transformFilePathToUrlPath` strips `.md` (anywhere in the path via `/\.md/g`), leading `./`, trailing `index`, leading `README`, and trailing slashes; `mapRoutes` flattens `manifest.routes` into a URL-to-`Route` map [E: offlinedocs/pages/[[...slug]].tsx:76-167 · mapRoutes].
   - `getStaticPaths` emits `{ params: { slug: urlPath.split("/") } }` for every mapped route with `fallback: false` [E: offlinedocs/pages/[[...slug]].tsx:217-228 · getStaticPaths].
   - `getStaticProps` parses YAML front matter with `front-matter`, prefers `attributes.title` over `route.title` to match hosted docs H1 behavior, builds sidebar `navigation` via `getNavigation`, and passes `content`, `navigation`, `route`, `title`, and `version` (`manifest.versions[0]`) [E: offlinedocs/pages/[[...slug]].tsx:183-263 · getStaticProps].
2. **Markdown sanitization & rendering (`DocsPage`)**:
   - Uses `ReactMarkdown` with `remarkGfm`, `rehypeRaw`, `rehypeSanitize` (extending `defaultSchema` with `small`, `video` [`autoPlay`, `loop`, `playsInline`], `source` [`src`, `type`], and `className` on `*`), and `coderGithubAlert` [E: offlinedocs/pages/[[...slug]].tsx:59-68 · markdownSanitizeSchema; offlinedocs/pages/[[...slug]].tsx:521-529 · DocsPage].
   - `transformLinkUriSource` rewrites non-HTTP/HTTPS relative links (stripping `.md`, prepending `../` when source is not an `index` page, stripping `index` and `README`), while `getImageUrl` extracts everything after `images/` and rewrites to `/images/${assetPath}` [E: offlinedocs/pages/[[...slug]].tsx:105-128 · transformLinkUriSource; offlinedocs/pages/[[...slug]].tsx:421-427 · getImageUrl].
   - `createHeadingIdGenerator` generates deduplicated kebab-case IDs for `h1`/`h2`/`h3` using `lodash.kebabCase` [E: offlinedocs/pages/[[...slug]].tsx:382-419 · createHeadingIdGenerator].
3. **GitHub Alert rehype plugin (`coderGithubAlert.ts`)**:
   - Adapted from `rehype-github-alert`, allows alert blockquotes inside `root`, `li`, `details`, or elements with class `tabs`, strips `[!<type>]` and trailing `<br>` or newline, and emits `<div class="markdown-alert markdown-alert-<type>">` with `<p class="markdown-alert-title">` and inline Octicon `<svg>` [E: offlinedocs/lib/coderGithubAlert.ts:69-215 · coderGithubAlert].
4. **Navigation UI**: Renders a fixed desktop `SidebarNav` (`300px` wide) and responsive `MobileNavbar` drawer using `useRouter().asPath` for active state [E: offlinedocs/pages/[[...slug]].tsx:265-380 · SidebarNav].

## Dependencies

- Internal content inputs: `../docs/manifest.json`, `../docs/**/*.md`, and `../docs/images/` [E: offlinedocs/pages/[[...slug]].tsx:70-179 · readContentFile; offlinedocs/scripts/copyImages.sh:3 · copyImages].
- Runtime npm dependencies: `next` (`15.5.28`), `react` / `react-dom` (`18.3.1`), `@chakra-ui/react` (`2.10.10`), `@emotion/react`, `@emotion/styled`, `framer-motion`, `front-matter`, `lodash`, `react-icons`, `react-markdown` (`10.1.0`), `rehype-raw`, `rehype-sanitize`, `remark-gfm`, `hast-util-whitespace`, `unist-util-visit`, `archiver` (`8.0.0`, listed in dependencies) [E: offlinedocs/package.json:15-33 · dependencies].
- Dev/lint tools: `typescript` (`6.0.3`), `@biomejs/biome` (`2.6.3`), `eslint` (`8.57.1`), `eslint-config-next` (`14.2.35`) [E: offlinedocs/package.json:34-44 · devDependencies; offlinedocs/.eslintrc.json:1-3 · extends].

## Data

- Reads Markdown and JSON from `../docs/` at build time; copies static images into `offlinedocs/public/images/` (gitignored) [E: offlinedocs/.gitignore:35-36 · public/images/; offlinedocs/scripts/copyImages.sh:3 · copyImages].
- Static SVG/PNG branding assets in `offlinedocs/public/`: `logo.svg`, `favicon-dark.svg`, `favicon-light.svg`, `favicon-dark.png`, `favicon-light.png` [E: offlinedocs/pages/_app.tsx:19-43 · MyApp; offlinedocs/pages/[[...slug]].tsx:337 · SidebarNav].

## Configuration

- `offlinedocs/next.config.js`: sets `output: "export"`, `reactStrictMode: true`, `trailingSlash: true` [E: offlinedocs/next.config.js:2-6 · nextConfig].
- `offlinedocs/.npmrc`: `save-exact=true`, `engine-strict=true`; `package.json` enforces `npm >=9.0.0 <10.0.0` and `node >=22.0.0 <25.0.0` [E: offlinedocs/.npmrc:1-2 · engine-strict; offlinedocs/package.json:45-48 · engines].
- `offlinedocs/tsconfig.json`: `strict: true`, `module: "preserve"`, `moduleResolution: "bundler"`, `jsx: "preserve"` [E: offlinedocs/tsconfig.json:1-20 · compilerOptions].

## Side effects

- `scripts/copyImages.sh` copies `../docs/images/` recursively into `public/images` [E: offlinedocs/scripts/copyImages.sh:3 · copyImages].
- `next build` reads all docs files from `../docs/` and writes static HTML/JS output to `out/` [E: offlinedocs/next.config.js:3 · nextConfig; offlinedocs/.gitignore:12-13 · .next].

## Error handling and resilience

- No fallback error handling around `readContentFile`, `JSON.parse`, or `routes[urlPath]` lookup in `getStaticProps`: missing manifest or unmapped routes throw at static build time [E: offlinedocs/pages/[[...slug]].tsx:70-74 · readContentFile; offlinedocs/pages/[[...slug]].tsx:230-240 · getStaticProps].
- `rehypeSanitize` runs before `coderGithubAlert` so user/author HTML is sanitized before trusted SVG alert elements are injected [E: offlinedocs/pages/[[...slug]].tsx:522-527 · DocsPage].

## Tests

- No unit or integration test suite exists in `offlinedocs/`; `package.json` defines only typecheck (`tsc --noEmit`) and Biome formatting checks [E: offlinedocs/package.json:4-14 · scripts].

## Features implemented here

- Offline documentation static site generator supporting front-matter titles, nested sidebar navigation, sanitized raw HTML (`<video>`, `<small>`), GFM tables, and GitHub-style alert callouts [E: offlinedocs/pages/[[...slug]].tsx:59-658 · DocsPage; offlinedocs/lib/coderGithubAlert.ts:69-215 · coderGithubAlert].

## Markers

- `// NOTE: This file should not be edited` (standard Next.js generated header in `next-env.d.ts`) [E: offlinedocs/next-env.d.ts:5 · next-env].
- No `TODO`, `FIXME`, `HACK`, or `XXX` markers present [E: offlinedocs/pages/[[...slug]].tsx:1-658 · DocsPage; offlinedocs/lib/coderGithubAlert.ts:1-215 · coderGithubAlert].

## Findings

1. **Nested sidebar child routes drop `parentPath` in `getNavigation`**: `getNavItem(route, parentPath)` accepts `parentPath`, yet the recursive call `navItem.children.push(getNavItem(childRoute))` omits `parentPath`, assuming `childRoute.path` is always full/root-relative; if a manifest child uses a relative path, its nav href breaks [E: offlinedocs/pages/[[...slug]].tsx:188-205 · getNavigation].
2. **`getNavItem` constructs absolute link `/` + `item.path` vs `trailingSlash: true` check**: `SidebarNavItem` checks `homeNavPaths.includes(router.asPath)` using `/${item.path}/`, while `isActive = router.asPath.startsWith("/" + item.path)` matches any sibling route sharing a prefix (e.g., `/admin` matches `/admin-extra`) [E: offlinedocs/pages/[[...slug]].tsx:270-283 · SidebarNavItem].
3. **Regex bug in `removeMkdExtension`, `removeIndexFilename`, and `removeREADMEName`**: `removeMkdExtension` uses `/\.md/g` (unanchored, matching `.mdx` or `.md` inside directory names), and `removeIndexFilename` uses `endsWith("index")` + `.replace("index", "")` (replacing the *first* occurrence of `"index"` in the path if a directory is named `index`, e.g., `index/foo/index` becomes `/foo/index`) [E: offlinedocs/pages/[[...slug]].tsx:78-94 · removeIndexFilename].
4. **`copyImages.sh` fails on non-Linux or repeated runs if nested**: `cp -r ../docs/images/ public/images` copies `images/` *into* `public/images/images/` if `public/images` already exists on disk (standard POSIX `cp -r` behavior when destination directory exists) [E: offlinedocs/scripts/copyImages.sh:3 · copyImages].
5. **`getImageUrl` throws/produces `/images/undefined` on images outside `images/`**: `src.split("images/")[1]` returns `undefined` if a Markdown image URL does not contain `images/` (e.g., external `https://...` image), breaking external images in offline docs [E: offlinedocs/pages/[[...slug]].tsx:421-427 · getImageUrl].
6. **Unused `archiver` dependency and ESLint/Next version skew**: `package.json` declares `archiver: "8.0.0"` in `dependencies` with no import in `offlinedocs/`, and pairs `next: "15.5.28"` with `eslint-config-next: "14.2.35"` and no `lint:eslint` script [E: offlinedocs/package.json:19-42 · dependencies].
7. **`SidebarNav` and `MobileNavbar` accept unused `version` prop**: Both components take `version: string` (sourced from `manifest.versions[0]`) and never render it [E: offlinedocs/pages/[[...slug]].tsx:243 · getStaticProps; offlinedocs/pages/[[...slug]].tsx:315-350 · SidebarNav].
8. **Empty `slug` handling for root path**: `getStaticPaths` splits `""` into `[""]`, while `getStaticProps` defaults `slug = [""]`, and `Home` route active-check expects `router.asPath === "/"` [E: offlinedocs/pages/[[...slug]].tsx:220-237 · getStaticPaths; offlinedocs/pages/[[...slug]].tsx:273-274 · SidebarNavItem].

## Doc discrepancies

- `offlinedocs/pages/[[...slug]].tsx` comments on lines 245-248 document alignment with the hosted docs renderer (`front matter -> manifest title`) so exactly one `<h1>` appears, enforced via CSS `sx={{ "& + h1": { display: "none" } }}` on the outer `<Heading>` [E: offlinedocs/pages/[[...slug]].tsx:245-252 · getStaticProps; offlinedocs/pages/[[...slug]].tsx:509-519 · DocsPage]. No contradictory docs were observed inside `offlinedocs/`.

## Completeness

- Total files in module: `17` (`14` `FULL`, `1` `STRUCTURED`, `2` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `14 / 14` (`1,086 / 1,086` lines).
- STRUCTURED file (`offlinedocs/pnpm-lock.yaml`, `5,816` lines) and CATALOG files (`2` `.png` assets) are tracked from the coverage ledger.

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `offlinedocs/.eslintrc.json` | DOCS | FULL | 3 | 3 | Extends `next/core-web-vitals` |
| `offlinedocs/.gitignore` | DOCS | FULL | 36 | 36 | Ignores `node_modules`, `.next`, `out`, `public/images/` |
| `offlinedocs/.npmrc` | DOCS | FULL | 2 | 2 | Sets `save-exact=true` and `engine-strict=true` |
| `offlinedocs/lib/coderGithubAlert.ts` | DOCS | FULL | 215 | 215 | Rehype plugin rendering `[!note]`/`[!warning]` etc. alerts |
| `offlinedocs/next-env.d.ts` | DOCS | FULL | 6 | 6 | Next.js TypeScript ambient references |
| `offlinedocs/next.config.js` | DOCS | FULL | 8 | 8 | Enables static `output: "export"` and `trailingSlash` |
| `offlinedocs/package.json` | BUILD_CI | FULL | 62 | 62 | Scripts, Next 15 / React 18 / Chakra / Markdown deps |
| `offlinedocs/pages/[[...slug]].tsx` | DOCS | FULL | 658 | 658 | Static route generator and Markdown docs renderer |
| `offlinedocs/pages/_app.tsx` | DOCS | FULL | 52 | 52 | Chakra theme provider and dark/light favicon setup |
| `offlinedocs/pnpm-lock.yaml` | LOCKFILE | STRUCTURED | 5816 | 5816 | Lockfile (STRICT_EVERY_LINE=false); pnpm lockfile (header: lockfileVersion: '9.0'); ~1253 package/snapshot entries |
| `offlinedocs/public/favicon-dark.png` | BINARY | CATALOG | 0 | 0 | Binary asset (.png, 117x117) |
| `offlinedocs/public/favicon-dark.svg` | DOCS | FULL | 3 | 3 | Dark Coder mark SVG favicon |
| `offlinedocs/public/favicon-light.png` | BINARY | CATALOG | 0 | 0 | Binary asset (.png, 117x117) |
| `offlinedocs/public/favicon-light.svg` | DOCS | FULL | 3 | 3 | White Coder mark SVG favicon |
| `offlinedocs/public/logo.svg` | DOCS | FULL | 15 | 15 | Coder wordmark SVG rendered in sidebar/mobile nav |
| `offlinedocs/scripts/copyImages.sh` | DOCS | FULL | 3 | 3 | Copies `../docs/images/` to `public/images` |
| `offlinedocs/tsconfig.json` | DOCS | FULL | 20 | 20 | Strict TypeScript config for Next.js bundler resolution |
