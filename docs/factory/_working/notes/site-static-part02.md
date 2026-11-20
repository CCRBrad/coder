# A3 Deep Read: `site-static` (Shard 2 of 2)

- **Module:** `site-static`
- **Pinned Source:** `coder/coder@9839406ff7c97859434761d2a356d7b07183502d`
- **Shard Scope:** 77 FULL files (2,134 lines total; 2,134 lines read)
- **Inventory Breakdown:** 73 icon SVGs under `site/static/icon/`, 1 badge SVG (`site/static/open-in-coder.svg`), 1 Go-templated POSIX shell installer (`site/static/install.sh`), 1 Go-templated OAuth2 consent page (`site/static/oauth2allow.html`), and 1 PWA web manifest (`site/static/manifest.json`).

## Shard Summary

This shard covers the second half of static web assets served by Coder, including the template/app icon catalog (`k8s.svg` through `zed.svg`), the "Open in Coder" badge (`open-in-coder.svg`), the PWA manifest for Coder Agents (`manifest.json`), the OAuth2 application authorization consent template (`oauth2allow.html`), and the self-hosted CLI installer script template (`install.sh`). All 74 SVG files are pure vector assets with zero `<script>` elements, zero inline event handlers, zero `<foreignObject>` tags, and zero external URL references. The primary security, correctness, and portability risks reside in `site/static/install.sh` (unquoted `sh -c "$*"` command evaluation, undefined `distro` function on `armv7`, broken remote SSH flag forwarding, missing binary integrity verification, predictable `/tmp` cache fallback, and `HOME` unbound-variable crash) and `site/static/oauth2allow.html` (500ms delayed form submit after telling the user they can close the window, inline script/style CSP friction, and missing `alt` text on `.app-icon`).

## Security, Script, HTML, and SVG Findings

### 1. `site/static/install.sh` (Security, Correctness, and Portability)

- **Command injection and word splitting via `sh_c` / `sudo_sh_c` (`sh -c "$*"`)** [E: site/static/install.sh:L266-L304 · fetch, install_standalone] [E: site/static/install.sh:L367-L390 · sh_c, sudo_sh_c]: `sh_c` flattens positional arguments into a single unescaped string and evaluates it with `sh -c "$*"` (L370). `sudo_sh_c` further interpolates `$*` into `"sudo $*"`, `"doas $*"`, or `"su - -c '$*'"` (L378-L382). Any space or shell metacharacter in `--prefix`, `--binary-name`, `--origin`, `$XDG_CACHE_HOME`, `$HOME`, or template values `{{ .Origin }}` / `{{ .Version }}` causes argument splitting or arbitrary command execution (including as `root` when `$STANDALONE_INSTALL_PREFIX` is not writable).
- **Undefined `distro` function breaks `armv7` installations** [E: site/static/install.sh:L310-L320 · has_standalone]: On `armv7`, `has_standalone` executes `[ "$(distro)" = "linux" ]` (L315), but no `distro` function is defined in the file (only `os` at L322 and unused `distro_name` at L333). Under `set -eu` (L2), `armv7l` Linux hosts fail with `distro: not found` and abort with `There is no binary for linux-armv7`.
- **Broken remote SSH forwarding (`ALL_FLAGS` and `RSH_ARGS`)** [E: site/static/install.sh:L132-L201 · main]:
  - `ALL_FLAGS="${ALL_FLAGS} $1"` (L135) only records tokens starting with `-`, dropping the separate value argument for `--prefix <dir>`, `--binary-name <name>`, `--origin <url>`, and `--rsh <bin>`.
  - `ALL_FLAGS` always acquires a leading space when non-empty, and L199 passes `"$ALL_FLAGS"` as a single quoted positional argument to remote `sh -s`. Because the leading space does not match `-*`, remote `main()` routes it to `*)` (`RSH_ARGS`), triggering recursive remote `ssh` invocations instead of parsing flags.
  - `RSH_ARGS="$*"` (L179, L188) collapses all remote arguments into a single string passed as one argument `"$RSH_ARGS"` to `"$RSH"` (L199), breaking multi-token SSH flags such as `-p 2222 user@host`.
- **Missing integrity verification and world-writable `/tmp` cache hijack fallback** [E: site/static/install.sh:L257-L282 · fetch, install_standalone] [E: site/static/install.sh:L392-L400 · echo_cache_dir]: `fetch` downloads `$ORIGIN/bin/coder-${OS}-${ARCH}` with `curl -C -` and reuses any pre-existing `$FILE` (L261-L264) without SHA-256 checksum or signature verification. If `XDG_CACHE_HOME` and `HOME` are unset, `echo_cache_dir` falls back to `/tmp/coder-cache/local_downloads` (L398), allowing a local attacker on shared hosts to pre-plant a trojanized cached binary that `sudo_sh_c` installs as root.
- **Unbound `HOME` crash and `sed` delimiter injection in `humanpath` / `prefix`** [E: site/static/install.sh:L402-L429 · echoh, humanpath, prefix]: Under `set -u` (L2), `humanpath` references `$HOME` without default expansion (`sed "s# $HOME# ~#g; ..."`, L417), causing any `echoh`/`echoerr` call to crash immediately if `HOME` is unset (contradicting the unset-`HOME` fallback in `echo_cache_dir`). Both `humanpath` (L417) and `prefix` (L427) use unescaped `#` `sed` delimiters, and `prefix` leaks its `mktemp -d` directory and FIFO with no cleanup trap (L425-L429).
- **Usage/code drift and dead code** [E: site/static/install.sh:L47-L50 · usage] [E: site/static/install.sh:L104-L115 · echo_path_conflict] [E: site/static/install.sh:L333-L350 · distro_name]: `usage` documents `~/.cache/coder` while `echo_cache_dir` uses `$HOME/.cache/coder/local_downloads`; `echo_path_conflict` hardcodes non-POSIX `which -a coder` regardless of `--binary-name`; `distro_name` is unused dead code.

### 2. `site/static/oauth2allow.html` (Security, UX Race, and Accessibility)

- **Premature "window can now be closed" message before 500ms delayed submit/redirect** [E: site/static/oauth2allow.html:L185-L205 · allowForm, cancelLink]: Both `allowForm` submit (L185-L194) and `cancelLink` click (L196-L205) call `e.preventDefault()`, immediately hide the buttons and tell the user "This window can now be closed.", and wait 500ms via `setTimeout` before actually submitting `allowForm.submit()` or redirecting to `cancelLink.href`. If the user closes the tab within 500ms, the OAuth2 grant POST or denial redirect is silently aborted.
- **Template escaping dependencies and inline CSP requirements** [E: site/static/oauth2allow.html:L10-L119 · style] [E: site/static/oauth2allow.html:L124-L207 · AppIcon, CancelURI, AppName, script]: The template injects `{{ .AppIcon }}` into `<img src>` (L125), `{{ .CancelURI }}` into `<a href>` (L161, later assigned to `window.location.href` at L203), and `{{ .AppName }}` into an inline JS string literal (`var appName = "{{ .AppName }}";`, L166). Safe rendering strictly depends on Go `html/template` contextual escaping plus server-side validation of `AppIcon` and `CancelURI`. Inline `<style>`, `style="display: inline;"` (L157), and inline `<script>` prevent strict CSP without nonces/hashes. Feedback updates safely use `description.textContent` (L182) and the POST form includes hidden `csrf_token` (L158).
- **Minor accessibility and formatting gaps** [E: site/static/oauth2allow.html:L69-L71 · .user-name] [E: site/static/oauth2allow.html:L125-L128 · app-icon]: `<img class="app-icon" src="{{ .AppIcon }}" />` (L125) omits an `alt` attribute (unlike `coder.svg` at L128); `.user-name` (L69) uses tab indentation while surrounding CSS uses 2 spaces.

### 3. `site/static/manifest.json` (PWA Configuration)

- **Combined `any maskable` icon purpose** [E: site/static/manifest.json:L1-L24 · manifest.json]: Configures the "Coder Agents" standalone PWA (`/agents`, scope `/`, theme `#09090b`) and declares `/pwa-icon-512.png?v=3` with `"purpose": "any maskable"` (L21); combining `any` and `maskable` in one asset is discouraged because maskable safe-zone padding differs from standard icons.

### 4. SVG Asset Audit (74 SVG Files)

- **Zero active-content security issues:** Every SVG in this shard (73 under `site/static/icon/` plus `site/static/open-in-coder.svg`) was inspected end-to-end; none contain `<script>`, event-handler attributes, `<foreignObject>`, `javascript:` URIs, or external `http(s)` references.
- **Oversized auto-traced asset (`texlive.svg`)** [E: site/static/icon/texlive.svg:L1-L317 · svg]: 131,638 bytes (317 lines, 299 `<path>` elements with `transform="translate(0,0)"` and `scale(0.25)`), vastly larger than every other icon in this shard and missing a trailing newline.
- **Exact duplicate SVG (`mux.svg` and `xum.svg`)** [E: site/static/icon/mux.svg:L1-L11 · svg] [E: site/static/icon/xum.svg:L1-L11 · svg]: Byte-for-byte identical files (both use `clip0_147_2` and hardcoded `fill="black"`).
- **Hardcoded monochrome fills without `currentColor`:** 4 icons hardcode black (`kilo-code.svg`, `mux.svg`, `openai.svg`, `xum.svg`) risking low contrast on dark surfaces, while 15 icons hardcode white (`linear.svg`, `memory.svg`, `okta.svg`, `openai-codex.svg`, `openrouter.svg`, `openwebui.svg`, `roo-code.svg`, `rust.svg`, `sourcegraph-amp.svg`, `tasks.svg`, `terminal.svg`, `vercel.svg`, `widgets.svg`, `windsurf.svg`, `zed.svg`) risking invisibility on light surfaces.
- **SVG structural redundancies and generic IDs:**
  - Nested `<svg>` tags in `nixos-rainbow.svg` [E: site/static/icon/nixos-rainbow.svg:L1-L3 · svg] and `nixos-trans.svg` [E: site/static/icon/nixos-trans.svg:L1-L3 · svg].
  - Overdrawn duplicate paths in `nix.svg` [E: site/static/icon/nix.svg:L3-L7 · path], `nodejs.svg` [E: site/static/icon/nodejs.svg:L9-L10 · path], and `microsoft-teams.svg` [E: site/static/icon/microsoft-teams.svg:L4-L5 · path].
  - Redundant nested identical masks in `opencode.svg` [E: site/static/icon/opencode.svg:L2-L9 · mask0_126_43, mask1_126_43].
  - Generic `<linearGradient>` IDs in `supabase.svg` (`paint0_linear`, `paint1_linear`, missing trailing newline) [E: site/static/icon/supabase.svg:L6-L13 · defs] and `texlive.svg` (`Gradient1`..`Gradient3`) [E: site/static/icon/texlive.svg:L3-L16 · defs] that could collide if inlined into a shared DOM.

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `site/static/icon/k8s.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 Kubernetes blue heptagon and white helm wheel SVG icon with clipPath. |
| `site/static/icon/kasmvnc.svg` | 6 | 6 | UI_TEXT | FULL | 256x256 KasmVNC blue/white isometric hexagonal K-mark SVG icon. |
| `site/static/icon/keycloak.svg` | 23 | 23 | UI_TEXT | FULL | 256x256 Keycloak geometric grey/cyan faceted SVG icon with clipPath. |
| `site/static/icon/kilo-code.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 Kilo Code pixelated monochrome SVG icon with hardcoded `fill="black"`. |
| `site/static/icon/kiro.svg` | 5 | 5 | UI_TEXT | FULL | 256x256 Kiro ghost mascot SVG icon with white body and black eyes. |
| `site/static/icon/kotlin.svg` | 15 | 15 | UI_TEXT | FULL | 256x256 Kotlin diagonal pink-purple-violet linear-gradient SVG icon. |
| `site/static/icon/lakefs.svg` | 5 | 5 | UI_TEXT | FULL | 256x256 lakeFS teal/mint axolotl mascot SVG icon (3 paths). |
| `site/static/icon/linear.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 Linear striped circle SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/lxc.svg` | 18 | 18 | UI_TEXT | FULL | 256x256 LXC stacked isometric cubes SVG icon in grey, orange (`#DD4814`), and white strokes. |
| `site/static/icon/matlab.svg` | 31 | 31 | UI_TEXT | FULL | 256x256 MATLAB L-shaped membrane SVG icon using 3 linear gradients. |
| `site/static/icon/memory.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 CPU/memory chip glyph SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/microsoft-teams.svg` | 46 | 46 | UI_TEXT | FULL | 256x256 Microsoft Teams indigo gradient SVG icon with alpha mask and overdrawn circle at L4-L5. |
| `site/static/icon/microsoft.svg` | 14 | 14 | UI_TEXT | FULL | 256x256 Microsoft four-color tiled square SVG icon on `#F3F3F3` background. |
| `site/static/icon/mlflow.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 MLflow wordmark SVG icon in charcoal (`#333333`) and blue (`#0194E2`/`#43C9ED`). |
| `site/static/icon/mux.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 Mux black wordmark/block SVG icon; byte-for-byte duplicate of `xum.svg`. |
| `site/static/icon/nextflow.svg` | 6 | 6 | UI_TEXT | FULL | 256x256 Nextflow four-quadrant teal (`#0DC09D`) flow SVG icon. |
| `site/static/icon/nexus-repository.svg` | 5 | 5 | UI_TEXT | FULL | 256x256 Sonatype Nexus Repository green/navy hexagonal SVG icon. |
| `site/static/icon/nix.svg` | 51 | 51 | UI_TEXT | FULL | 256x256 Nix blue-gradient lambda snowflake SVG icon with duplicate path at L3 and L7. |
| `site/static/icon/nixos-rainbow.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 NixOS pride-rainbow snowflake SVG using nested `<svg>` and 6 rotated gradient polygons. |
| `site/static/icon/nixos-trans.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 NixOS trans-pride snowflake SVG using nested `<svg>` and 6 rotated gradient polygons. |
| `site/static/icon/node.svg` | 43 | 43 | UI_TEXT | FULL | 256x256 Node.js full wordmark and green masked-gradient hexagon SVG icon. |
| `site/static/icon/nodejs.svg` | 46 | 46 | UI_TEXT | FULL | 256x256 Node.js green gradient hexagon-only SVG icon with duplicate path at L9-L10. |
| `site/static/icon/nomad.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 HashiCorp Nomad mint-green (`#06D092`) hexagonal N-mark SVG icon. |
| `site/static/icon/novnc.svg` | 21 | 21 | UI_TEXT | FULL | 256x256 noVNC dark rounded-square badge with green/yellow shadowed text paths. |
| `site/static/icon/okta.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 white radial starburst/ring SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/omnigent.svg` | 44 | 44 | UI_TEXT | FULL | 256x256 Omnigent pink/green stylized character mascot SVG icon (42 paths). |
| `site/static/icon/openai-codex.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 OpenAI Codex white circular prompt (`>_`) SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/openai.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 OpenAI blossom knot SVG icon with hardcoded `fill="black"`. |
| `site/static/icon/opencode.svg` | 14 | 14 | UI_TEXT | FULL | 256x256 OpenCode grey/off-white block glyph SVG with redundant nested identical masks. |
| `site/static/icon/openrouter.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 OpenRouter white R-loop SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/openwebui.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 Open WebUI white "OI" circle SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/personalize.svg` | 7 | 7 | UI_TEXT | FULL | 256x256 artist palette with four colored paint dots SVG icon. |
| `site/static/icon/php.svg` | 13 | 13 | UI_TEXT | FULL | 256x256 PHP indigo circle (`#7577AB`) with black "php" letter paths. |
| `site/static/icon/phpstorm.svg` | 24 | 24 | UI_TEXT | FULL | 256x256 JetBrains PhpStorm magenta/purple gradient and black square "PS" SVG icon. |
| `site/static/icon/pi.svg` | 5 | 5 | UI_TEXT | FULL | 256x256 Pi coral/blue/yellow geometric block SVG icon (3 paths). |
| `site/static/icon/positron.svg` | 5 | 5 | UI_TEXT | FULL | 256x256 Positron blue rounded-square SVG icon with white stylized P-mark. |
| `site/static/icon/postgres.svg` | 21 | 21 | UI_TEXT | FULL | 256x256 PostgreSQL Slonik elephant SVG icon in `#336791` blue, black, and white. |
| `site/static/icon/projector.svg` | 37 | 37 | UI_TEXT | FULL | 256x256 JetBrains Projector gradient polygon and dark square "PJ" SVG icon. |
| `site/static/icon/pycharm.svg` | 24 | 24 | UI_TEXT | FULL | 256x256 JetBrains PyCharm green/yellow/cyan gradient and black square "PC" SVG icon. |
| `site/static/icon/python.svg` | 14 | 14 | UI_TEXT | FULL | 256x256 Python blue-and-yellow gradient interlocking snakes SVG icon. |
| `site/static/icon/pytorch.svg` | 4 | 4 | UI_TEXT | FULL | 256x256 PyTorch orange-red (`#EE4C2C`) flame ring and dot SVG icon. |
| `site/static/icon/rdp.svg` | 29 | 29 | UI_TEXT | FULL | 256x256 Microsoft Remote Desktop red-orange circle with opposing white chevron arrows SVG icon. |
| `site/static/icon/rider.svg` | 24 | 24 | UI_TEXT | FULL | 256x256 JetBrains Rider blue/gold/crimson gradient and black square "RD" SVG icon. |
| `site/static/icon/rockylinux.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 Rocky Linux emerald green (`#10B981`) mountain-cut circle SVG icon. |
| `site/static/icon/roo-code.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 Roo Code white kangaroo silhouette SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/rproject.svg` | 14 | 14 | UI_TEXT | FULL | 256x256 R Project metallic grey ring and blue gradient "R" SVG icon. |
| `site/static/icon/rstudio.svg` | 4 | 4 | UI_TEXT | FULL | 256x256 RStudio sky-blue (`#75AADB`) circle with white serif "R" SVG icon. |
| `site/static/icon/ruby.svg` | 125 | 125 | UI_TEXT | FULL | 256x256 Ruby faceted crimson gemstone SVG icon with 14 linear and 2 radial gradients. |
| `site/static/icon/rubymine.svg` | 22 | 22 | UI_TEXT | FULL | 256x256 JetBrains RubyMine orange/red/purple gradient and black square "RM" SVG icon. |
| `site/static/icon/rust.svg` | 5 | 5 | UI_TEXT | FULL | 256x256 Rust toothed gear and "R" SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/rustdesk.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 RustDesk blue (`#0071FF`) rounded square with white split-ring glyph. |
| `site/static/icon/rustrover.svg` | 24 | 24 | UI_TEXT | FULL | 256x256 JetBrains RustRover green/amber/red gradient and black square "RR" SVG icon. |
| `site/static/icon/slack.svg` | 6 | 6 | UI_TEXT | FULL | 256x256 Slack four-color octothorpe SVG icon (4 paths). |
| `site/static/icon/sourcegraph-amp.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 Sourcegraph Amp white wordmark SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/supabase.svg` | 15 | 15 | UI_TEXT | FULL | 256x256 Supabase green lightning-bolt SVG icon with generic gradient IDs and no trailing newline. |
| `site/static/icon/swift.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 Swift orange-red (`#F05138`) squircle with white swift bird glyph. |
| `site/static/icon/tasks.svg` | 5 | 5 | UI_TEXT | FULL | 256x256 Coder Tasks white robot-face outline SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/tensorflow.svg` | 12 | 12 | UI_TEXT | FULL | 256x256 TensorFlow three-tone orange/gold isometric "TF" cube SVG icon. |
| `site/static/icon/terminal.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 terminal window (`>_`) SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/texlive.svg` | 317 | 317 | UI_TEXT | FULL | 256x256 TeX Live auto-traced blue circle/lion SVG (131.6 KB, 299 paths, no trailing newline). |
| `site/static/icon/theia.svg` | 7 | 7 | UI_TEXT | FULL | 256x256 Eclipse Theia black circle with white stylized globe/bars glyph. |
| `site/static/icon/tmux.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 tmux dark split-pane window with green (`#1BB91F`) status bar SVG icon. |
| `site/static/icon/typescript.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 TypeScript blue (`#3178C6`) rounded square with white "TS" glyph. |
| `site/static/icon/ubuntu.svg` | 20 | 20 | UI_TEXT | FULL | 256x256 Ubuntu orange (`#F47421`) circle with white Circle of Friends SVG icon. |
| `site/static/icon/vault.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 HashiCorp Vault yellow (`#FFD814`) inverted triangle with dot-grid cutouts. |
| `site/static/icon/vercel.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 Vercel triangle SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/vsphere.svg` | 6 | 6 | UI_TEXT | FULL | 256x256 VMware vSphere cyan/green/blue interlocking rounded squares SVG icon. |
| `site/static/icon/webstorm.svg` | 24 | 24 | UI_TEXT | FULL | 256x256 JetBrains WebStorm yellow/cyan/blue gradient and black square "WS" SVG icon. |
| `site/static/icon/widgets.svg` | 3 | 3 | UI_TEXT | FULL | 256x256 Material-style widgets grid SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/windows.svg` | 34 | 34 | UI_TEXT | FULL | 256x256 Windows 11 four-pane cyan-blue gradient SVG icon with rounded luminance mask. |
| `site/static/icon/windsurf.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 Windsurf ribbon-wave SVG icon with hardcoded `fill="white"`. |
| `site/static/icon/xum.svg` | 11 | 11 | UI_TEXT | FULL | 256x256 black wordmark/block SVG icon; byte-for-byte duplicate of `mux.svg`. |
| `site/static/icon/zed.svg` | 10 | 10 | UI_TEXT | FULL | 256x256 Zed geometric Z-frame SVG icon with hardcoded `fill="white"`. |
| `site/static/install.sh` | 431 | 431 | SOURCE | FULL | Go-templated POSIX CLI installer with `sh -c "$*"` injection, broken `armv7` `distro` call, broken remote SSH flags, and unverified `/tmp` fallback cache. |
| `site/static/manifest.json` | 24 | 24 | CONFIG | FULL | Web App Manifest for Coder Agents standalone PWA (`/agents`, dark `#09090b` theme, 192/512 PNG icons). |
| `site/static/oauth2allow.html` | 209 | 209 | UI_TEXT | FULL | Go HTML template for OAuth2 consent with CSRF token, scope list, inline CSS/JS, and 500ms delayed submit/cancel race. |
| `site/static/open-in-coder.svg` | 11 | 11 | UI_TEXT | FULL | 206x47 purple-gradient pill badge SVG with white Coder mark and "Open in Coder" vector text. |
