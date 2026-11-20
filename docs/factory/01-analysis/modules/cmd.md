# Module: cmd (cmd/)
Pack version: 1 | Generated: 2026-11-20T12:27:30-05:00 | Status: Draft
Source 9839406ff7c97859434761d2a356d7b07183502d | Files 3 | Lines 431 | Lines read 431

## Purpose

Provides the open-source (AGPL) `coder` CLI/server binary entrypoint (`cmd/coder`) and a standalone developer visual-testing harness (`cmd/cliui`) for `cli/cliui` terminal components [E: cmd/coder/main.go:L15-L27 · main] [E: cmd/cliui/main.go:L25-L39 · main].

## Public interface

- **`cmd/coder` (`main`)**: Primary AGPL binary entrypoint.
  - Special-case fast path: if `os.Args[1] == "agent-exec"`, dispatches directly to `agentexec.CLI()` and exits `1` on return [E: cmd/coder/main.go:L16-L20 · main].
  - Otherwise initializes `tea.InitTerminal()`, constructs `cli.RootCmd`, and executes `rootCmd.RunWithSubcommands(rootCmd.AGPL())` [E: cmd/coder/main.go:L21-L26 · main].
- **`cmd/cliui` (`main`)**: Developer CLI harness built with `github.com/coder/serpent` exposing subcommands:
  - `colors` (hidden): prints all 10 `cliui.DefaultStyles` styles [E: cmd/cliui/main.go:L41-L77 · main].
  - `prompt`: interactive text, confirmation, and secret prompts [E: cmd/cliui/main.go:L79-L115 · main].
  - `select`: 5-fruit selection menu (`Size: 3`) [E: cmd/cliui/main.go:L117-L127 · main].
  - `job`: simulated `cliui.ProvisionerJob` lifecycle with staged logs and cancel handler [E: cmd/cliui/main.go:L129-L213 · main].
  - `agent`: simulated `cliui.Agent` startup, timeout, log streaming, and connection transitions [E: cmd/cliui/main.go:L215-L305 · main].
  - `resources`: renders mock `cliui.WorkspaceResources` (compute disks, instance, k8s pod) [E: cmd/cliui/main.go:L307-L355 · main].
  - `git-auth`: simulated `cliui.ExternalAuth` flow transitioning GitHub then GitLab auth [E: cmd/cliui/main.go:L357-L390 · main].

## Internal structure and key flows

- `cmd/coder/main.go` imports `_ "time/tzdata"` (embedded timezone database for minimal containers/Scratch images) and `_ "github.com/coder/coder/v2/buildinfo/resources"` (`.syso` Windows resource embedding) [E: cmd/coder/main.go:L6-L11 · main].
- `tea.InitTerminal()` is explicitly called after the `agent-exec` branch so web-terminal `agent-exec + screen` invocations do not receive unwanted Bubbletea terminal initialization sequences (paired with the forked `charmbracelet/bubbletea` replace in `go.mod`) [E: cmd/coder/main.go:L21-L23 · main] [E: go.mod:L67-L69 · replace].
- `cmd/cliui/main.go` uses a `closeFunc` adapter (`type closeFunc func() error`) implementing `io.Closer` for simulated agent log streams [E: cmd/cliui/main.go:L399-L403 · closeFunc].

## Dependencies

- `cmd/coder`: `github.com/charmbracelet/bubbletea`, `github.com/coder/coder/v2/agent/agentexec`, `github.com/coder/coder/v2/buildinfo/resources`, `github.com/coder/coder/v2/cli` [E: cmd/coder/main.go:L8-L12 · main].
- `cmd/cliui`: `github.com/google/uuid`, `golang.org/x/xerrors`, `github.com/coder/coder/v2/cli/cliui`, `github.com/coder/coder/v2/coderd/database/dbtime`, `github.com/coder/coder/v2/codersdk`, `github.com/coder/pretty`, `github.com/coder/serpent` [E: cmd/cliui/main.go:L15-L22 · main].

## Data

- `cmd/cliui` fabricates in-memory `codersdk.ProvisionerJob`, `codersdk.WorkspaceAgent`, `codersdk.WorkspaceResource`, and `codersdk.TemplateVersionExternalAuth` fixtures [E: cmd/cliui/main.go:L132-L386 · main].
- `cmd/coder/.gitignore` ignores built `coder` binary inside `cmd/coder/` [E: cmd/coder/.gitignore:L1 · .gitignore].

## Configuration

- `cmd/coder` delegates CLI flags, environment variables, and subcommands to `cli.RootCmd.AGPL()` [E: cmd/coder/main.go:L25-L26 · main].
- `cmd/cliui` takes subcommand selection via `os.Args[1:]` [E: cmd/cliui/main.go:L392 · main].

## Side effects

- `cmd/coder`: runs `agentexec.CLI()` or full Coder CLI/server; initializes terminal via `tea.InitTerminal()` [E: cmd/coder/main.go:L17-L26 · main].
- `cmd/cliui`: writes styled terminal output and reads interactive TTY input [E: cmd/cliui/main.go:L45-L396 · main].

## Error handling and resilience

- `cmd/coder/main.go`: if `os.Args[1] == "agent-exec"`, prints `agentexec.CLI()` error to `os.Stderr` and always calls `os.Exit(1)` regardless of whether `err == nil` [E: cmd/coder/main.go:L16-L20 · main].
- `cmd/cliui/main.go`: prints `err.Error()` to stdout and exits `1` on command error; handles `cliui.ErrCanceled` gracefully in `prompt` [E: cmd/cliui/main.go:L92-L105 · main] [E: cmd/cliui/main.go:L392-L396 · main].

## Tests

No unit tests exist in `cmd/` (`0` `*_test.go` files) [E: cmd/coder/main.go:L1-L27 · main] [E: cmd/cliui/main.go:L1-L403 · main].

## Features implemented here

- Open-source AGPL Coder CLI/server binary entrypoint (`cmd/coder`) and interactive CLI UI preview harness (`cmd/cliui`) [E: cmd/coder/main.go:L15-L27 · main] [E: cmd/cliui/main.go:L25-L39 · main].

## Markers

- `//nolint:gosec` on `rand.Float64()` in `cmd/cliui/main.go` [E: cmd/cliui/main.go:L240 · main].

## Findings

1. **Unconditional `os.Exit(1)` after `agentexec.CLI()`**: In `cmd/coder/main.go`, `agent-exec` prints `err` (even `<nil>` if `agentexec.CLI()` ever returned `nil`) and unconditionally exits `1` instead of checking `if err != nil` (assuming `agentexec.CLI()` normally `os.Exit(0)` internally on success) [E: cmd/coder/main.go:L16-L20 · main].
2. **Data race in `cmd/cliui` `job` subcommand**: Background goroutine mutates `job.Status`, `job.StartedAt`, and `job.CompletedAt` concurrently while `Fetch`, `Logs`, and `Cancel` closures read/write the same `job` struct without synchronization [E: cmd/cliui/main.go:L132-L209 · main].
3. **Data race in `cmd/cliui` `agent` subcommand**: `FetchLogs` goroutine mutates `agent.LifecycleState` and `agent.ReadyAt` while `Fetch` reads/copies `agent` concurrently [E: cmd/cliui/main.go:L269-L290 · main].
4. **Direct `fmt.Printf` in `select` subcommand**: Writes to `os.Stdout` via `fmt.Printf` rather than `inv.Stdout` used by all other subcommands [E: cmd/cliui/main.go:L124 · main].
5. **`lastConnectedAt := firstConnectedAt.Add(0)` no-op**: Redundant `.Add(0)` call in `cmd/cliui` `agent` step [E: cmd/cliui/main.go:L254 · main].

## Doc discrepancies

None observed in `cmd/`.

## Completeness

All 3 files (`3` FULL, `431` lines) were read completely (`431/431` lines read, 100%) [E: cmd/cliui/main.go:L1-L403 · main] [E: cmd/coder/.gitignore:L1 · .gitignore] [E: cmd/coder/main.go:L1-L27 · main].

## File by file

| file | lines | lines_read | purpose (one line) | key symbols | notes |
|---|---:|---:|---|---|---|
| `cmd/cliui/main.go` | 403 | 403 | Visual testing CLI harness for `cli/cliui` prompts, selectors, jobs, agents, and auth | `main`, `closeFunc` | FULL |
| `cmd/coder/.gitignore` | 1 | 1 | Ignores locally built `coder` binary inside `cmd/coder/` | `coder` | FULL |
| `cmd/coder/main.go` | 27 | 27 | Main AGPL entrypoint handling `agent-exec` fast path, terminal init, and `cli.RootCmd.AGPL()` | `main` | FULL |
