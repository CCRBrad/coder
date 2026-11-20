# Module Dossier: `pty`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `pty`

## Purpose

Provides cross-platform pseudo-terminal (PTY) allocation, process execution inside a PTY (`Start`), SSH terminal-mode application, raw-mode terminal control (`MakeInputRaw`, `MakeOutputRaw`, `RestoreTerminal`), and a test harness subpackage (`pty/ptytest`) for Unix (`creack/pty` + `termios`) and Windows (ConPTY + Console API) [E: pty/pty.go:15-125 · New; pty/start.go:22-60 · Start; pty/terminal.go:13-31 · MakeInputRaw; pty/ptytest/ptytest.go:15-56 · Start].

## Public interface

- **Core PTY interfaces & constructors (`pty/pty.go`)**:
  - `var ErrClosed = xerrors.New("pty: closed")` [E: pty/pty.go:13 · ErrClosed].
  - `type PTYCmd interface`: `io.Closer`, `Resize(height, width uint16) error`, `OutputReader() io.Reader`, `InputWriter() io.Writer` [E: pty/pty.go:18-31 · PTYCmd].
  - `type PTY interface`: `io.Closer`, `Resize`, `Name() string`, `Output() ReadWriter`, `Input() ReadWriter` [E: pty/pty.go:36-60 · PTY].
  - `type Process interface`: `Wait() error`, `Kill() error`, `Signal(sig os.Signal) error` [E: pty/pty.go:67-78 · Process].
  - `type WithFlags interface`: embeds `PTY` + `EchoEnabled() (bool, error)` (implemented only on Linux via `pty_linux.go`) [E: pty/pty.go:82-87 · WithFlags; pty/pty_linux.go:10-24 · EchoEnabled].
  - `type Option func(*ptyOptions)`: `WithSSHRequest(req ssh.Pty)`, `WithLogger(logger *log.Logger)`, `WithGPGTTY()` [E: pty/pty.go:90-120 · WithGPGTTY].
  - `func New(opts ...Option) (PTY, error)` [E: pty/pty.go:123-125 · New].
  - `type ReadWriter struct` wrapping separate `io.Reader` and `io.Writer` [E: pty/pty.go:130-141 · ReadWriter].
- **Process startup (`pty/start.go`)**:
  - `type StartOption`, `WithPTYOption(opts ...Option)` [E: pty/start.go:9-20 · WithPTYOption].
  - `type Cmd struct`, `CommandContext(ctx, name, arg...)`, `Command(name, arg...)`, `(*Cmd).AsExec()`, `Start(cmd *Cmd, opt ...StartOption) (PTYCmd, Process, error)` [E: pty/start.go:27-60 · Start].
- **Raw terminal state (`pty/terminal.go`)**:
  - `type TerminalState struct`, `MakeInputRaw(fd uintptr)`, `MakeOutputRaw(fd uintptr)`, `RestoreTerminal(fd uintptr, state *TerminalState)` [E: pty/terminal.go:4-31 · RestoreTerminal].
- **Test harness (`pty/ptytest/ptytest.go`)**:
  - `New(t *testing.T, opts ...pty.Option) *PTY`, `Start(t *testing.T, cmd *pty.Cmd, opts ...pty.StartOption) (*PTYCmd, pty.Process)` [E: pty/ptytest/ptytest.go:15-56 · Start].
  - `(*PTY).Close()`, `(*PTY).Attach(inv *serpent.Invocation)`, `(*PTY).Write(r rune)`, `(*PTY).WriteLine(str string)`, `(*PTYCmd).Close()` [E: pty/ptytest/ptytest.go:68-126 · PTYCmd.Close].

## Internal structure and key flows

1. **Unix PTY & process lifecycle (`pty_other.go`, `start_other.go`, `ssh_other.go`, `pty_linux.go`)**:
   - `newPty` opens a PTY pair via `github.com/creack/pty.Open()`, wraps `*os.File` handles in `otherPty`, and if `sshReq != nil`, applies window size, baud rates, control characters, and termios flags via `applyTerminalModesToFd` using `u-root/pkg/termios` (`GTTY`/`STTY`) [E: pty/pty_other.go:19-51 · newPty; pty/ssh_other.go:80-128 · applyTerminalModesToFd].
   - `otherPty.control` executes syscalls inside `tty.SyscallConn().Control(...)` and overrides errors with `p.err` (`ErrClosed` or close error) if closed [E: pty/pty_other.go:62-89 · otherPty.control].
   - `ptmReader.Read` translates `*fs.PathError` (returned when the child closes the slave TTY) into `io.EOF` so `io.Copy` terminates cleanly [E: pty/pty_other.go:187-202 · ptmReader.Read].
   - `startPty` sets `SSH_TTY` (if `sshReq != nil`) and `GPG_TTY` (if `setGPGTTY`), configures `Setsid: true, Setctty: true`, binds stdout/stderr/stdin to `opty.tty`, retries recursively on darwin `"bad file descriptor"` startup races, closes `opty.tty` only on Linux (leaving it open on darwin to avoid truncated output), and spawns `go oProcess.waitInternal()` keeping `opty.pty` alive (`runtime.KeepAlive`) until `cmd.Wait()` finishes [E: pty/start_other.go:15-83 · startPty; pty/pty_other.go:177-184 · otherProcess.waitInternal].
   - `pty_linux.go` implements `EchoEnabled()` by reading `termios.GetTermios` `Lflag & unix.ECHO` [E: pty/pty_linux.go:10-24 · EchoEnabled].
2. **Windows ConPTY & process lifecycle (`pty_windows.go`, `start_windows.go`)**:
   - `pty.New()` explicitly errors on Windows (`pty without process not supported on Windows; use ptytest.New() for tests`) after checking Windows build `>= 17763`; `newConPty` creates two `os.Pipe()` pairs, defaults size to `80x80` (overridden by `sshReq.Window`), and calls `kernel32.CreatePseudoConsole` [E: pty/pty_windows.go:25-99 · newConPty].
   - `startPty` resolves `exec.LookPath(cmd.Path)`, composes a Windows command line and case-insensitive deduplicated UTF-16 environment block (ensuring `SYSTEMROOT` is set), updates `PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE` (`0x20016`) via `NewProcThreadAttributeList`, launches `CreateProcess` with `EXTENDED_STARTUPINFO_PRESENT`, closes `outputWrite` and `inputRead` parent handles, and spawns `waitInternal()` (which closes the PseudoConsole handle on exit so `outputRead` reaches EOF) plus `killOnContext(cmd.Context)` [E: pty/start_windows.go:20-203 · startPty; pty/pty_windows.go:228-282 · windowsProcess.waitInternal].
   - `ptyWindows.Close` acquires `closeMutex`, closes the PseudoConsole (`ClosePseudoConsole`), and closes pipes writer-before-reader to prevent deadlocks [E: pty/pty_windows.go:196-226 · ptyWindows.Close].
3. **Raw terminal control (`terminal.go`, `terminal_other.go`, `terminal_windows.go`)**:
   - Non-Windows wraps `golang.org/x/term.MakeRaw` and `term.Restore`; `makeOutputRaw` is a no-op returning an empty `TerminalState` [E: pty/terminal_other.go:11-36 · makeInputRaw].
   - Windows reads/writes `GetConsoleMode`/`SetConsoleMode` to toggle `ENABLE_VIRTUAL_TERMINAL_INPUT` on input and `ENABLE_VIRTUAL_TERMINAL_PROCESSING` on output [E: pty/terminal_windows.go:18-65 · makeRaw].
4. **Test helpers (`pty/ptytest/`)**:
   - Wraps `pty.PTY` / `pty.PTYCmd` with `testutil/expecter.Expecter` and registers `t.Cleanup` handlers to kill processes and close handles [E: pty/ptytest/ptytest.go:15-56 · Start].
   - On Windows, `ptytest_windows.go` substitutes an `os.Pipe()`-backed `testPTY` instead of ConPTY because ConPTY without an attached child process invalidates pipe handles intermittently [E: pty/ptytest/ptytest_windows.go:14-44 · newTestPTY].

## Dependencies

- Internal: `github.com/coder/coder/v2/testutil` (tests) and `github.com/coder/coder/v2/testutil/expecter` (`ptytest`) [E: pty/ptytest/ptytest.go:11 · New; pty/start_test.go:15 · Test_Start_copy].
- External: `github.com/creack/pty`, `github.com/u-root/u-root/pkg/termios`, `github.com/gliderlabs/ssh`, `golang.org/x/crypto/ssh`, `golang.org/x/sys/unix`, `golang.org/x/sys/windows`, `golang.org/x/term`, `golang.org/x/xerrors`, `github.com/coder/serpent` (`ptytest`), `github.com/stretchr/testify`, `go.uber.org/goleak` (tests) [E: pty/pty.go:8-9 · WithSSHRequest; pty/pty_other.go:13-16 · newPty; pty/ssh_other.go:8-11 · applyTerminalModesToFd; pty/terminal_other.go:6 · makeInputRaw; pty/ptytest/ptytest.go:8-12 · Attach].

## Data

- Stateful OS file descriptors (`pty`, `tty` `*os.File` on Unix; `windows.Handle` + 4 pipe `*os.File`s on Windows) protected by mutexes and `sync.Once` (`ptytest.PTY`) [E: pty/pty_other.go:53-60 · otherPty; pty/pty_windows.go:101-112 · ptyWindows; pty/ptytest/ptytest.go:60-66 · PTY].

## Configuration

- `Option`: `WithSSHRequest(ssh.Pty)` (window size + Unix termios modes + `SSH_TTY` env var), `WithLogger(*log.Logger)` (logs unsupported SSH terminal modes), `WithGPGTTY()` (sets `GPG_TTY` on non-Windows) [E: pty/pty.go:98-120 · WithGPGTTY; pty/start_other.go:27-32 · startPty].
- Windows ConPTY default dimensions: `80x80` if `WithSSHRequest` is not supplied or out of `1..65535` [E: pty/pty_windows.go:71-80 · newConPty].

## Side effects

- Allocates OS PTY devices (`/dev/pts/*` on Linux, `/dev/ttys*` on macOS) or Windows PseudoConsole + `conhost.exe` processes [E: pty/pty_other.go:25 · newPty; pty/pty_windows.go:84-90 · newConPty].
- Spawns child processes in a new session (`Setsid`, `Setctty`) or via Windows `CreateProcess`, and mutates process-level terminal console modes (`MakeInputRaw`, `MakeOutputRaw`, `RestoreTerminal`) [E: pty/start_other.go:38-45 · startPty; pty/start_windows.go:79-91 · startPty; pty/terminal_windows.go:32 · makeRaw].

## Error handling and resilience

- `newPty` and `start_windows.go` clean up partially allocated PTY/ConPTY handles and kill started processes on setup errors via deferred error checks [E: pty/pty_other.go:35-39 · newPty; pty/start_windows.go:53-59 · startPty; pty/start_windows.go:107-113 · startPty].
- `start_other.go` works around a macOS PTY descriptor race by retrying `startPty` when `cmdExec.Start()` returns `"bad file descriptor"` on `darwin` [E: pty/start_other.go:48-54 · startPty].
- `ptyWindows.Close` only marks `p.closed = true` after `closeConsoleNoLock()` succeeds [E: pty/pty_windows.go:206-212 · ptyWindows.Close].

## Tests

- `pty/start_test.go` (141 lines): cross-platform tests for `io.Copy` EOF (`Test_Start_copy`), 1000-line post-exit output without truncation (`Test_Start_truncation`), and context cancellation (`Test_Start_cancel_context`) [E: pty/start_test.go:20-141 · Test_Start_copy].
- `pty/start_other_test.go` (109 lines): non-Windows `goleak.VerifyTestMain` and `TestStart` (`Echo`, `Kill`, `Interrupt`, `SSH_TTY`) [E: pty/start_other_test.go:21-81 · TestStart].
- `pty/start_windows_test.go` (91 lines): Windows `goleak.VerifyTestMain` and `TestStart` (`Echo`, `Resize`, `Kill`, `Interrupt`) [E: pty/start_windows_test.go:22-70 · TestStart].
- `pty/ptytest/ptytest_test.go` (78 lines): tests `Echo`, `ReadLine` (skipped on Windows due to glitchy final line), and large unconsumed output up to 10,241 bytes (issue #2122 macOS buffer hang) [E: pty/ptytest/ptytest_test.go:16-78 · TestPtytest].
- No dedicated unit tests cover `WithGPGTTY`, `EchoEnabled`, `applyTerminalModesToFd`, or `MakeInputRaw`/`MakeOutputRaw`/`RestoreTerminal` [E: pty/pty_linux.go:10-24 · EchoEnabled; pty/ssh_other.go:80-128 · applyTerminalModesToFd; pty/terminal.go:13-31 · MakeInputRaw].

## Features implemented here

- Portable PTY and ConPTY command runner, SSH PTY mode/size negotiation, raw terminal helpers, and expect-style CLI test harness [E: pty/pty.go:18-125 · New; pty/ssh_other.go:80-128 · applyTerminalModesToFd; pty/ptytest/ptytest.go:15-56 · New].

## Markers

- `// nolint:revive`, `//nolint: gosec`, `//nolint:govet`, `// nolint:paralleltest`, `// #nosec G115` [E: pty/pty.go:17 · PTYCmd; pty/start.go:49 · AsExec; pty/ssh_other.go:108 · applyTerminalModesToFd; pty/ptytest/ptytest.go:58 · PTY; pty/ptytest/ptytest_test.go:60 · TestPtytest].

## Findings

1. **Unbounded recursion on darwin `"bad file descriptor"` in `startPty`**: If `cmdExec.Start()` repeatedly fails with `"bad file descriptor"` on macOS, `startPty` recurses indefinitely without a retry limit; also `cmdPty.Env = origEnv` mutates the caller's `*Cmd` before retrying, and `cmdPty.Context` is mutated on line 34 [E: pty/start_other.go:26-55 · startPty].
2. **Error leak / panic risk if `cmd.Args` is empty in `AsExec` and `ptytest.Start`**: `cmd.Args[1:]` in `AsExec()` and `cmd.Args[0]` in `ptytest.Start()` panic if a caller constructs `&pty.Cmd{Path: ...}` directly with `Args == nil` [E: pty/start.go:50 · AsExec; pty/ptytest/ptytest.go:45 · Start].
3. **Duplicate `Close()` on `otherPty` after `Start()` can close an already-closed `tty` on darwin vs Linux, and `startPty` closes `opty.tty` error path skips `opty.Close()`**: On Linux, if `opty.tty.Close()` fails at line 70, `cmdExec.Process.Kill()` runs without closing `opty.pty` or waiting on `cmdExec`, leaking the zombie process and `ptm` FD [E: pty/start_other.go:70-75 · startPty].
4. **Windows `ProcThreadAttributeList` never freed (`attrs.Delete()`) and `SYSTEMROOT=` empty fallback**: `start_windows.go` calls `windows.NewProcThreadAttributeList(1)` without calling `attrs.Delete()`, leaking the attribute list allocation on every Windows `pty.Start`, and `addCriticalEnv` appends `"SYSTEMROOT="` even if `os.Getenv("SYSTEMROOT")` is empty [E: pty/start_windows.go:64-73 · startPty; pty/start_windows.go:202 · addCriticalEnv].
5. **`windows.CreateProcess` `createEnvBlock` UTF-16 encoding corrupts non-ASCII env vars**: `createEnvBlock` packs UTF-8 bytes into `b []byte` and casts `[]rune(string(b))` for `utf16.Encode`, which works for ASCII/UTF-8 round-trips only because `string(b)` decodes UTF-8, though preallocating `len(s)` bytes works for UTF-8; however, `sshReq` on Windows sets `SSH_TTY=` (empty string since `winPty.Name()` returns `""`) [E: pty/start_windows.go:60-62 · startPty; pty/start_windows.go:139-160 · createEnvBlock; pty/pty_windows.go:125-127 · ptyWindows.Name].
6. **Nil-pointer panic in `restoreTerminal` on Windows**: `terminal_other.go` checks `if state == nil || state.state == nil`, whereas `terminal_windows.go` dereferences `state.state` unconditionally (`uint32(state.state)`), panicking if `RestoreTerminal(fd, nil)` is called on Windows [E: pty/terminal_other.go:30-33 · restoreTerminal; pty/terminal_windows.go:63-65 · restoreTerminal].
7. **`otherPty.Close()` data race with `ptmReader` / `Name()`? `Output()`/`Input()` return `ReadWriter` unprotected, while `otherPty.Close()` mutates `p.closed` and `p.err` under `p.mutex`, and `otherPty.control` reads `p.closed` in defer; however `startPty` mutates `opty.tty = nil` without lock and `PTYCmd.Close()` in `ptytest.go` is NOT guarded by `sync.Once` (unlike `ptytest.PTY.Close()`)**: [E: pty/pty_other.go:62-153 · otherPty.Close; pty/start_other.go:74 · startPty; pty/ptytest/ptytest.go:118-126 · PTYCmd.Close].
8. **Missing `WithFlags` implementation on macOS/BSD**: `EchoEnabled()` is only implemented in `pty_linux.go`, so type-asserting `pty.(pty.WithFlags)` fails on darwin and Windows [E: pty/pty.go:82-87 · WithFlags; pty/pty_linux.go:10-24 · EchoEnabled].
9. **Potential buffer truncation/deadlock in `ptytest.PTY.Write(r rune)` for non-ASCII runes**: `byte(r)` truncates multi-byte Unicode runes to a single byte [E: pty/ptytest/ptytest.go:92-98 · PTY.Write].

## Doc discrepancies

- `pty/pty.go` doc comment on `Option` has a typo (`// Options represents a an option for a PTY.`), and `WithSSHRequest` says `Only partially supported on Windows (e.g. window size)` while `start_windows.go` also sets `SSH_TTY=` to `""` [E: pty/pty.go:89-101 · WithSSHRequest; pty/start_windows.go:60-62 · startPty].
- `pty/pty_windows.go` line 35-36 comment says `"we fall back to a simpler implementation that doesn't create an actual PTY - just uses os.Pipe"`, whereas lines 37 & 44 actually return errors rather than falling back to `os.Pipe` (the pipe fallback was moved to `pty/ptytest/ptytest_windows.go`) [E: pty/pty_windows.go:35-44 · newPty; pty/ptytest/ptytest_windows.go:14-44 · newTestPTY].

## Completeness

- Total files in module: `18` (`18` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `18 / 18` (`1,907 / 1,907` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `pty/pty.go` | SOURCE | FULL | 141 | 141 | Core `PTY`, `PTYCmd`, `Process`, `WithFlags`, `Option`, `New` |
| `pty/pty_linux.go` | SOURCE | FULL | 24 | 24 | Linux `EchoEnabled()` via `termios.GetTermios` |
| `pty/pty_other.go` | SOURCE | FULL | 202 | 202 | Unix `creack/pty` wrapper, `control`, `ptmReader`, `otherProcess` |
| `pty/pty_windows.go` | SOURCE | FULL | 290 | 290 | Windows ConPTY lifecycle, `Resize`, `Close`, `windowsProcess` |
| `pty/ptytest/ptytest.go` | SOURCE | FULL | 126 | 126 | `expecter`-backed `PTY` and `PTYCmd` test wrappers |
| `pty/ptytest/ptytest_other.go` | SOURCE | FULL | 9 | 9 | Non-Windows `newTestPTY` delegating to `pty.New` |
| `pty/ptytest/ptytest_test.go` | TEST | FULL | 78 | 78 | `Echo`, `ReadLine`, and large unconsumed output tests |
| `pty/ptytest/ptytest_windows.go` | SOURCE | FULL | 90 | 90 | Windows `os.Pipe`-backed `testPTY` for `ptytest.New` |
| `pty/ssh_other.go` | SOURCE | FULL | 128 | 128 | SSH PTY terminal mode mapping to Unix `termios` (`GTTY`/`STTY`) |
| `pty/start.go` | SOURCE | FULL | 60 | 60 | `Cmd`, `Command`, `CommandContext`, `AsExec`, `Start` |
| `pty/start_other.go` | SOURCE | FULL | 83 | 83 | Unix `startPty`, `Setsid`/`Setctty`, darwin retry, `SSH_TTY`/`GPG_TTY` |
| `pty/start_other_test.go` | TEST | FULL | 109 | 109 | Unix `TestStart` (`Echo`, `Kill`, `Interrupt`, `SSH_TTY`) & `goleak` |
| `pty/start_test.go` | TEST | FULL | 141 | 141 | Cross-platform `Test_Start_copy`, `truncation`, `cancel_context` |
| `pty/start_windows.go` | SOURCE | FULL | 203 | 203 | Windows ConPTY `CreateProcess`, env block, `killOnContext` |
| `pty/start_windows_test.go` | TEST | FULL | 91 | 91 | Windows `TestStart` (`Echo`, `Resize`, `Kill`, `Interrupt`) & `goleak` |
| `pty/terminal.go` | SOURCE | FULL | 31 | 31 | `TerminalState`, `MakeInputRaw`, `MakeOutputRaw`, `RestoreTerminal` |
| `pty/terminal_other.go` | SOURCE | FULL | 36 | 36 | Unix `golang.org/x/term` raw terminal implementation |
| `pty/terminal_windows.go` | SOURCE | FULL | 65 | 65 | Windows Console VT100 raw mode and restore implementation |
