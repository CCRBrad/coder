# A3 Deep Read Notes: `site-static` (Shard 1 of 2)

- **Module:** `site-static`
- **Shard:** `site-static__part01of02`
- **Pinned Source SHA:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Files Covered:** 90 FULL files (1,394 total lines; 1,394 lines read)

## Shard Summary

This shard covers the server-rendered proxy error page template (`site/static/error.html`), all 10 theme/status SVG favicons under `site/static/favicons/`, and the first 79 static SVG icon assets (`aider.svg` through `jupyter.svg`) under `site/static/icon/`.

- `site/static/error.html` is a self-contained Go `html/template` document rendered for workspace app subdomain and proxy errors, embedding inline CSS and inline SVGs so it makes zero external requests (`[E: site/static/error.html:L1-L9 · header comment]`, `[E: site/static/error.html:L20-L145 · style]`).
- `site/static/favicons/` provides light-ink (`white`) and dark-ink (`#090B0B`) Coder brand mark SVGs (`117x117` viewBox) in base, `error` (`#F44336`), `running` (`#409BF4`), `success` (`#6BBE00`), and `warning` (`#FFB74D`) status dot variants (`[E: site/static/favicons/favicon-dark.svg:L1-L3 · svg]`, `[E: site/static/favicons/favicon-warning-light.svg:L1-L4 · svg]`).
- `site/static/icon/` provides `256x256` SVG logos for cloud providers, OS distributions, IDEs, AI coding agents, developer tools, and generic UI glyphs (`container`, `database`, `desktop`, `dotfiles`, `folder`, `image`).

## Security, HTML, and SVG Findings

1. **Inline `onclick` handler in `error.html` (CSP compatibility):** When an error action has no `.URL`, the template renders `<button onclick="window.location.reload()">{{ $v.Text }}</button>` (`[E: site/static/error.html:L194-L198 · button[onclick]]`). If a strict `Content-Security-Policy` without `'unsafe-inline'` in `script-src` is applied to proxy error responses, this reload action will be blocked.
2. **Pre-rendered Markdown HTML slot in `error.html` (XSS trust boundary):** When `.Error.RenderDescriptionMarkdown` is true, the template interpolates `{{ .ErrorDescriptionHTML }}` directly inside `<header>` (`[E: site/static/error.html:L165-L168 · .ErrorDescriptionHTML]`). Assuming `ErrorDescriptionHTML` is typed as `template.HTML` in Go, XSS safety depends entirely on server-side HTML sanitization before passing the value into the template. Link actions bind `<a href="{{ $v.URL }}">` (`[E: site/static/error.html:L195-L195 · a[href]]`), relying on Go `html/template` URL contextual escaping unless callers supply `template.URL`.
3. **Self-contained error page constraint honored, with minor SVG attribute quirk:** `error.html` loads zero external resources (no `<script src>`, `<link>`, or external `<img>`), inlining both the Coder logo and warning icon (`[E: site/static/error.html:L151-L159 · svg.coder-svg]`, `[E: site/static/error.html:L177-L180 · svg]`). The warning `<svg>` sets `width="auto"` (`[E: site/static/error.html:L177-L177 · svg[width="auto"]]`), which relies on CSS/SVG2 sizing rather than strict SVG 1.1 length syntax.
4. **Zero active scripts or external URLs across all 89 SVGs:** Full inspection confirmed no `<script>`, `<foreignObject>`, inline `on*` event handlers, or external HTTP/HTTPS `href`/`xlink:href` references in any favicon or icon SVG. All `xmlns` URIs are standard W3C namespace URIs (`http://www.w3.org/2000/svg` and `http://www.w3.org/1999/xlink`).
5. **Embedded base64 PNG raster inside SVG (`aider.svg`):** `site/static/icon/aider.svg` wraps a 384x384 base64 PNG (`data:image/png;base64,...`) in a `<pattern>` using deprecated `xlink:href` (`[E: site/static/icon/aider.svg:L6-L12 · image#image0_2115_1556]`), rather than vector paths.
6. **Oversized auto-traced vector payload (`apache-guacamole.svg`):** `site/static/icon/apache-guacamole.svg` is 97,537 bytes across 4 massive `<path>` elements (`[E: site/static/icon/apache-guacamole.svg:L3-L6 · path]`), disproportionately larger than peer icons.
7. **Font-dependent Unicode emoji inside SVG (`charm-crush.svg`):** `site/static/icon/charm-crush.svg` renders a heart-with-arrow emoji inside `<text>` rather than vector outlines (`[E: site/static/icon/charm-crush.svg:L1-L3 · text]`), making visual output OS/font-dependent and prone to missing-glyph fallback on headless or minimal Linux systems.
8. **Heavy blur filters and duplicate layer in `antigravity.svg`:** `site/static/icon/antigravity.svg` applies 11 `<feGaussianBlur>` filters with `stdDeviation` up to `56.0764` (`[E: site/static/icon/antigravity.svg:L41-L95 · filter1_f_18_2]`), and duplicates an identical `#00B95C` path and filter (`filter2_f_18_2` and `filter3_f_18_2`, `[E: site/static/icon/antigravity.svg:L12-L17 · g]`, `[E: site/static/icon/antigravity.svg:L51-L60 · filter3_f_18_2]`).
9. **Inline `style` attributes in SVGs (inline-DOM CSP note):** `code.svg`, `gateway.svg`, and mask elements in `airflow.svg`, `almalinux.svg`, `antigravity.svg`, `code-insiders.svg`, `code.svg`, and `github.svg` use inline `style="..."` attributes (`mix-blend-mode:overlay`, `mask-type:alpha`, `mask-type:luminance`) (`[E: site/static/icon/code.svg:L14-L14 · g[style]]`, `[E: site/static/icon/gateway.svg:L7-L12 · path[style]]`). Safe when served via `<img>` or CSS background, but requires care if ever inlined into HTML under strict `style-src`.
10. **Duplicate/unoptimized icon artifacts:**
    - `site/static/icon/apple-black.svg` and `site/static/icon/apple.svg` are byte-for-byte identical (`[E: site/static/icon/apple-black.svg:L1-L3 · svg]`, `[E: site/static/icon/apple.svg:L1-L3 · svg]`).
    - `site/static/icon/go.svg` defines `linearGradient#paint0_linear_2115_2031` with `x1="52579.3"` on a `256x256` viewBox (`[E: site/static/icon/go.svg:L4-L7 · linearGradient]`), effectively flattening the gradient across the visible icon to the end stop `#00ADD8`.
    - `site/static/icon/argo-workflows.svg` repeats identical white mouth paths three times and immediately paints `#070909` over an identical white path (`[E: site/static/icon/argo-workflows.svg:L2-L16 · path]`).
    - `site/static/icon/aws-dark.svg` renders dark ink (`#232F3E`) on a white square while `site/static/icon/aws-light.svg` renders white ink on a dark (`#242F3E`) square (`[E: site/static/icon/aws-dark.svg:L3-L4 · path]`, `[E: site/static/icon/aws-light.svg:L3-L4 · path]`), mirroring the favicon ink-based naming convention (`favicon-dark.svg` uses `#090B0B`, `favicon-light.svg` uses `white`).
    - `site/static/icon/github.svg` uses a `width="262"` mask on a `256x256` viewBox (`[E: site/static/icon/github.svg:L3-L5 · mask#mask0_2118_1435]`), and `site/static/icon/gemini-monochrome.svg` nests two identical `256x256` `<clipPath>` wrappers (`[E: site/static/icon/gemini-monochrome.svg:L2-L13 · clipPath]`).

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
| --- | ---: | ---: | --- | --- | --- |
| `site/static/error.html` | 204 | 204 | UI_TEXT | FULL | Self-contained Go `html/template` proxy error page with inline CSS, inline Coder/warning SVGs, optional Markdown HTML description slot, warning list, and URL or inline-`onclick` reload action buttons. |
| `site/static/favicons/favicon-dark.svg` | 3 | 3 | UI_TEXT | FULL | `117x117` Coder logo favicon in dark ink (`#090B0B`) for light UI chrome. |
| `site/static/favicons/favicon-error-dark.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` dark-ink (`#090B0B`) Coder favicon with notched cutout and red (`#F44336`) error badge dot. |
| `site/static/favicons/favicon-error-light.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` white-ink Coder favicon with notched cutout and red (`#F44336`) error badge dot. |
| `site/static/favicons/favicon-light.svg` | 3 | 3 | UI_TEXT | FULL | `117x117` Coder logo favicon in white ink (`white`) for dark UI chrome. |
| `site/static/favicons/favicon-running-dark.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` dark-ink (`#090B0B`) Coder favicon with blue (`#409BF4`) running status dot. |
| `site/static/favicons/favicon-running-light.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` white-ink Coder favicon with blue (`#409BF4`) running status dot. |
| `site/static/favicons/favicon-success-dark.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` dark-ink (`#090B0B`) Coder favicon with green (`#6BBE00`) success status dot. |
| `site/static/favicons/favicon-success-light.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` white-ink Coder favicon with green (`#6BBE00`) success status dot. |
| `site/static/favicons/favicon-warning-dark.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` dark-ink (`#090B0B`) Coder favicon with amber (`#FFB74D`) warning status dot. |
| `site/static/favicons/favicon-warning-light.svg` | 4 | 4 | UI_TEXT | FULL | `117x117` white-ink Coder favicon with amber (`#FFB74D`) warning status dot. |
| `site/static/icon/aider.svg` | 14 | 14 | UI_TEXT | FULL | `256x256` Aider icon embedding a base64-encoded 384x384 PNG raster via `<pattern>` and `xlink:href`. |
| `site/static/icon/airflow.svg` | 23 | 23 | UI_TEXT | FULL | `256x256` Apache Airflow pinwheel icon using luminance mask and 9 colored vector paths. |
| `site/static/icon/almalinux.svg` | 17 | 17 | UI_TEXT | FULL | `256x256` AlmaLinux 5-color swirl emblem inside a `256x251` luminance mask. |
| `site/static/icon/amazon-q.svg` | 18 | 18 | UI_TEXT | FULL | `256x256` Amazon Q hexagonal badge with 5-stop blue-to-purple linear gradient and white Q glyph. |
| `site/static/icon/amp.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path white Amp wordmark icon. |
| `site/static/icon/android-studio.svg` | 17 | 17 | UI_TEXT | FULL | `256x256` Android Studio drafting compass and Android head vector icon. |
| `site/static/icon/ansible.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` Ansible black circular badge with white stylized A glyph. |
| `site/static/icon/anthropic.svg` | 10 | 10 | UI_TEXT | FULL | `256x256` clipped single-path white Anthropic A-slash logo. |
| `site/static/icon/antigravity.svg` | 97 | 97 | UI_TEXT | FULL | `256x256` alpha-masked multicolor glow icon using 11 `feGaussianBlur` filters (includes duplicate `filter2`/`filter3` layer). |
| `site/static/icon/apache-guacamole.svg` | 13 | 13 | UI_TEXT | FULL | `256x256` 97.5 KB auto-traced vector icon of Apache Guacamole bowl with 4 dense `<path>` elements. |
| `site/static/icon/apple-black.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path black Apple logo (`fill="black"`), identical to `apple.svg`. |
| `site/static/icon/apple-grey.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path grey Apple logo (`fill="#B3B3B3"`). |
| `site/static/icon/apple.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path black Apple logo (`fill="black"`), identical to `apple-black.svg`. |
| `site/static/icon/argo-workflows.svg` | 23 | 23 | UI_TEXT | FULL | `256x256` Argo mascot octopus-in-helmet vector icon (contains redundant overlapping mouth paths). |
| `site/static/icon/auggie.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` off-white (`#F8F7F7`) Auggie mascot face built from curly braces, dots, and quotes. |
| `site/static/icon/auto-dev-server.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path white gear surrounded by 4 circular refresh arrows. |
| `site/static/icon/aws-dark.svg` | 11 | 11 | UI_TEXT | FULL | `256x256` AWS logo in dark ink (`#232F3E`) on a solid white background. |
| `site/static/icon/aws-light.svg` | 11 | 11 | UI_TEXT | FULL | `256x256` AWS logo in white ink on a solid dark (`#242F3E`) background. |
| `site/static/icon/aws-monochrome.svg` | 6 | 6 | UI_TEXT | FULL | `256x256` transparent-background monochrome white AWS wordmark and smile arrow. |
| `site/static/icon/aws.svg` | 6 | 6 | UI_TEXT | FULL | `256x256` transparent-background AWS logo with white letters and orange (`#FF9900`) smile arrow. |
| `site/static/icon/azure-devops.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` Azure DevOps ribbon icon in solid `#0078D7` blue. |
| `site/static/icon/azure.svg` | 23 | 23 | UI_TEXT | FULL | `256x256` Microsoft Azure folded A mark with 3 linear gradients and `#0078D4` base facet. |
| `site/static/icon/bitbucket.svg` | 15 | 15 | UI_TEXT | FULL | `256x256` Atlassian Bitbucket bucket mark in `#2684FF` with `#0052CC` shadow gradient. |
| `site/static/icon/centos.svg` | 13 | 13 | UI_TEXT | FULL | `256x256` CentOS circular purple (`#A14F8C`) badge with white and gold (`#EFA724`) geometric symbol. |
| `site/static/icon/charm-crush.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` SVG rendering a heart-with-arrow Unicode emoji inside a `<text>` element. |
| `site/static/icon/claude.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path terracotta (`#D97757`) Claude starburst icon. |
| `site/static/icon/clion.svg` | 24 | 24 | UI_TEXT | FULL | `256x256` JetBrains CLion tile with blue-green/magenta gradients, black center square, and `CL` glyph. |
| `site/static/icon/code-insiders.svg` | 42 | 42 | UI_TEXT | FULL | `256x256` VS Code Insiders green ribbon icon with alpha mask and 2 drop-shadow `<filter>` definitions. |
| `site/static/icon/code.svg` | 46 | 46 | UI_TEXT | FULL | `256x256` VS Code blue ribbon icon with alpha mask, 2 drop-shadow filters, and `mix-blend-mode:overlay` sheen. |
| `site/static/icon/coder.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path white Coder brand mark. |
| `site/static/icon/conda.svg` | 9 | 9 | UI_TEXT | FULL | `256x256` Anaconda/Conda ringed C emblem with green vertical linear gradient (`#50D133` to `#3DA126`). |
| `site/static/icon/confluence.svg` | 14 | 14 | UI_TEXT | FULL | `256x256` Atlassian Confluence dual curved wave mark with `#0052CC`-to-`#2684FF` linear gradients. |
| `site/static/icon/container.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path white isometric shipping container glyph. |
| `site/static/icon/copyparty.svg` | 17 | 17 | UI_TEXT | FULL | `256x256` Copyparty cassette tape icon with yellow-orange gradient label and outlined lettering paths. |
| `site/static/icon/cpp.svg` | 8 | 8 | UI_TEXT | FULL | `256x256` C++ blue hexagonal badge with white C and double plus signs. |
| `site/static/icon/cursor.svg` | 21 | 21 | UI_TEXT | FULL | `256x256` Cursor isometric cube logo using 3 grayscale linear gradients and light top/right facets. |
| `site/static/icon/database.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path white stacked cylinder database glyph. |
| `site/static/icon/datagrip.svg` | 24 | 24 | UI_TEXT | FULL | `256x256` JetBrains DataGrip tile with purple-green/pink gradients, black center square, and `DG` glyph. |
| `site/static/icon/dataspell.svg` | 24 | 24 | UI_TEXT | FULL | `256x256` JetBrains DataSpell tile with blue-green/yellow gradients, black center square, and `DS` glyph. |
| `site/static/icon/dcv.svg` | 4 | 4 | UI_TEXT | FULL | `256x256` Amazon DCV solid orange (`#ED7100`) square with white orbital rings mark. |
| `site/static/icon/debian.svg` | 21 | 21 | UI_TEXT | FULL | `256x256` Debian crimson (`#A80030`) swirl logo composed of 12 clipped vector paths. |
| `site/static/icon/delta.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path light grey (`#F5F6F6`) nested triangle Delta emblem. |
| `site/static/icon/desktop.svg` | 5 | 5 | UI_TEXT | FULL | `256x256` desktop monitor icon with blue screen (`#2197F3`), indigo bottom bar (`#3F51B5`), and amber stand (`#FFC10A`). |
| `site/static/icon/devcontainers.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path dark grey (`#212121`) Dev Containers hexagonal cube icon. |
| `site/static/icon/devin.svg` | 5 | 5 | UI_TEXT | FULL | `256x256` white 3-path interlocking hexagonal node mark for Devin. |
| `site/static/icon/discord.svg` | 10 | 10 | UI_TEXT | FULL | `256x256` Discord Clyde logo in blurple (`#5865F2`). |
| `site/static/icon/do.svg` | 13 | 13 | UI_TEXT | FULL | `256x256` DigitalOcean blue (`#0069FF`) ring and descending square blocks logo. |
| `site/static/icon/docker-white.svg` | 10 | 10 | UI_TEXT | FULL | `256x256` monochrome white Docker whale-and-containers icon. |
| `site/static/icon/docker.svg` | 10 | 10 | UI_TEXT | FULL | `256x256` Docker blue (`#1D63ED`) whale-and-containers icon. |
| `site/static/icon/dotfiles.svg` | 5 | 5 | UI_TEXT | FULL | `256x256` dark document (`#333333`) with blue folded corner and center dot (`#3FA9F5`) dotfiles icon. |
| `site/static/icon/dotnet.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` purple (`#5C2D91`) circular `.NET` badge with diagonal highlight and white lettering. |
| `site/static/icon/elixir.svg` | 42 | 42 | UI_TEXT | FULL | `256x256` Elixir purple droplet logo layered from 10 paths and 7 translucent linear gradients. |
| `site/static/icon/fedora.svg` | 15 | 15 | UI_TEXT | FULL | `256x256` Fedora dark-blue (`#294172`) speech-bubble badge with infinity-f mark and TM lettering. |
| `site/static/icon/filebrowser.svg` | 26 | 26 | UI_TEXT | FULL | `256x256` Filebrowser circular blue-ring badge containing a stylized blue floppy disk illustration. |
| `site/static/icon/fly.io.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` Fly.io hot-air balloon emblem over a purple radial-gradient rounded tile. |
| `site/static/icon/folder.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path white outline folder glyph. |
| `site/static/icon/gateway.svg` | 64 | 64 | UI_TEXT | FULL | `256x256` JetBrains Gateway isometric cube with 10 linear gradients and two `mix-blend-mode:overlay` facets. |
| `site/static/icon/gcp.svg` | 6 | 6 | UI_TEXT | FULL | `256x256` Google Cloud Platform 4-color cloud mark (`#EA4535`, `#557EBF`, `#36A852`, `#F9BC15`). |
| `site/static/icon/gemini-monochrome.svg` | 15 | 15 | UI_TEXT | FULL | `256x256` monochrome white 4-point Gemini star with redundant nested `256x256` clipPaths. |
| `site/static/icon/gemini.svg` | 20 | 20 | UI_TEXT | FULL | `256x256` multicolor 4-point Gemini star built from `#3186FF` base and 3 transparent linear gradient overlays. |
| `site/static/icon/git.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path orange-red (`#F05133`) Git branching diamond logo. |
| `site/static/icon/gitea.svg` | 5 | 5 | UI_TEXT | FULL | `256x256` Gitea green (`#609926`) teacup logo with white branch tag cutout. |
| `site/static/icon/github-copilot.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` monochrome white GitHub Copilot visor and eyes icon. |
| `site/static/icon/github.svg` | 15 | 15 | UI_TEXT | FULL | `256x256` monochrome white GitHub Octocat mark inside a `262x256` luminance mask. |
| `site/static/icon/gitlab.svg` | 6 | 6 | UI_TEXT | FULL | `256x256` GitLab tanuki fox icon in `#E24329`, `#FC6D26`, and `#FCA326`. |
| `site/static/icon/go.svg` | 9 | 9 | UI_TEXT | FULL | `256x256` Go speed-lines wordmark using a linear gradient with out-of-viewport `x1="52579.3"`. |
| `site/static/icon/goland.svg` | 24 | 24 | UI_TEXT | FULL | `256x256` JetBrains GoLand tile with green/blue/purple gradients, black center square, and `GO` glyph. |
| `site/static/icon/google.svg` | 6 | 6 | UI_TEXT | FULL | `256x256` 4-color Google G icon (`#4285F4`, `#34A853`, `#FBBC05`, `#EA4335`). |
| `site/static/icon/goose.svg` | 11 | 11 | UI_TEXT | FULL | `256x256` rounded white tile containing black stylized Goose bird illustration. |
| `site/static/icon/image.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path white framed mountain picture glyph. |
| `site/static/icon/intellij.svg` | 24 | 24 | UI_TEXT | FULL | `256x256` JetBrains IntelliJ IDEA tile with orange/red/blue gradients, black center square, and `IJ` glyph. |
| `site/static/icon/java.svg` | 15 | 15 | UI_TEXT | FULL | `256x256` Java steaming coffee cup and wordmark in `#E76F00` and `#5382A1`. |
| `site/static/icon/javascript.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` JavaScript yellow (`#F7DF1E`) square badge with black `JS` letters. |
| `site/static/icon/jax.svg` | 40 | 40 | UI_TEXT | FULL | `256x256` JAX geometric tessellated letters built from 38 stroked blue/teal/purple polygon facets. |
| `site/static/icon/jetbrains-toolbox.svg` | 12 | 12 | UI_TEXT | FULL | `256x256` JetBrains Toolbox isometric cube with orange-pink-purple gradient and black/white right face. |
| `site/static/icon/jetbrains.svg` | 17 | 17 | UI_TEXT | FULL | `256x256` JetBrains rounded diamond gradient badge with black inner square and white underline bar. |
| `site/static/icon/jfrog.svg` | 3 | 3 | UI_TEXT | FULL | `256x256` single-path green (`#41BF47`) JFrog frog and wordmark logo. |
| `site/static/icon/junie.svg` | 5 | 5 | UI_TEXT | FULL | `256x256` JetBrains Junie geometric J mark in bright green (`#48E054`). |
| `site/static/icon/jupyter.svg` | 14 | 14 | UI_TEXT | FULL | `256x256` Jupyter logo with `#F37726` orbital arcs, grey moons, and `#4E4E4E` wordmark paths. |
