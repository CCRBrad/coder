# Module Dossier: `provisionersdk`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `provisionersdk`

## Purpose

The `provisionersdk` module defines the dRPC/Protobuf wire protocol and Go SDK for Coder provisioner plugins (such as Terraform). It provides `Serve` and `Session` lifecycle orchestration (`Config`, `Init`, `Parse`, `Plan`, `Apply`, `Graph`, `Cancel`, chunked module streaming, and log streaming), embedded OS-specific agent bootstrap scripts (`linux`, `darwin`, `windows`), Terraform template archive packing/unpacking (`Tar`, `Untar`), provisioner daemon tag normalization (`MutateTags`), and workspace session directory management (`tfpath`) [E: provisionersdk/serve.go:43-116 · Serve; provisionersdk/session.go:28-368 · Session; provisionersdk/proto/provisioner.proto:597-623 · Provisioner].

## Public interface

- `provisionersdk`:
  - `ServeOptions`, `InitRequest`, `Server` interface (`Init`, `Parse`, `Plan`, `Apply`, `Graph`), `Serve(ctx, server, options)` [E: provisionersdk/serve.go:25-116 · Serve].
  - `Session` (`Logger`, `Files`, `Config`, `Context()`, `ProvisionLog(level, output)`) [E: provisionersdk/session.go:291-322 · Session].
  - `AgentScriptEnv() map[string]string`, `DefaultDisplayApps() *proto.DisplayApps` [E: provisionersdk/agent.go:45-66 · AgentScriptEnv].
  - `TemplateArchiveLimit`, `DirHasLockfile`, `Tar`, `Untar` [E: provisionersdk/archive.go:19-194 · Tar].
  - `HandleReceivingDataUpload(stream)` [E: provisionersdk/dataupload.go:13-85 · HandleReceivingDataUpload].
  - `ParseErrorf`, `InitErrorf`, `PlanErrorf`, `ApplyErrorf`, `GraphError` [E: provisionersdk/errors.go:9-27 · ParseErrorf].
  - `ProvisionerJobLogsNotifyMessage`, `ProvisionerJobLogsNotifyChannel(jobID)` [E: provisionersdk/logs.go:11-20 · ProvisionerJobLogsNotifyChannel].
  - `TagScope`, `TagOwner`, `ScopeUser`, `ScopeOrganization`, `MutateTags(userID, provided...)` [E: provisionersdk/provisionertags.go:5-43 · MutateTags].
- `provisionersdk/proto`:
  - Protobuf messages/enums and dRPC `Provisioner` service client/server bindings (`provisioner.proto`, `provisioner.pb.go`, `provisioner_drpc.pb.go`) [E: provisionersdk/proto/provisioner.proto:10-623 · Provisioner; provisionersdk/proto/provisioner_drpc.pb.go:38-150 · DRPCProvisionerClient].
  - `ProviderFormType`, `FormType` enum converters [E: provisionersdk/proto/converter.go:9-63 · FormType].
  - `ChunkSize`, `MaxFileSize`, `DataBuilder` (`NewDataBuilder`, `Add`, `IsDone`, `Complete`), `BytesToDataUpload` [E: provisionersdk/proto/dataupload.go:11-159 · DataBuilder].
  - `PrebuiltWorkspaceBuildStage.IsPrebuild()`, `IsPrebuiltWorkspaceClaim()` [E: provisionersdk/proto/prebuilt_workspace.go:3-9 · PrebuiltWorkspaceBuildStage].
- `provisionersdk/tfpath`:
  - `ReadmeFile`, `Session(parentDirPath, sessionID)`, `Layout` path helpers and `ExtractArchive`, `Cleanup`, `CleanStaleSessions` [E: provisionersdk/tfpath/tfpath.go:23-259 · Layout].

## Internal structure and key flows

1. **dRPC Server & Session Lifecycle (`serve.go`, `session.go`)**:
   - `Serve` validates `Listener` vs. `Conn` (defaulting to stdio multiplexed via `hashicorp/yamux`), creates a temp `WorkDirectory` if unset, registers `protoServer` on `drpcmux`, and serves via `drpcsdk.NewServer` wrapped in `tracing.DRPCHandler` [E: provisionersdk/serve.go:52-116 · Serve].
   - `protoServer.Session` assigns a UUID session ID, prepares `tfpath.Session`, registers deferred `Cleanup`, requires the first message to be `Config`, cleans stale sessions older than 7 days (`CleanStaleSessions`), and enters `handleRequests` [E: provisionersdk/session.go:28-62 · protoServer.Session].
   - `handleRequests` spawns `requestReader` to pump `stream.Recv()` onto a channel so `request.do()` can `select` between `serverFn` completion and incoming `CancelRequest` messages, closing `canceledOrComplete` to signal cancellation [E: provisionersdk/session.go:64-187 · Session.handleRequests; provisionersdk/session.go:342-368 · request.do].
   - Sequencing invariants enforced: `Init` runs at most once per session; `Parse`, `Plan`, and `Graph` require `s.initialized`; `Apply` requires a prior error-free `Plan`; `Parse` centrally reads `README.md` from `s.Files.ReadmeFilePath()` [E: provisionersdk/session.go:100-180 · Session.handleRequests].
2. **Chunked File Upload / Download (`dataupload.go`, `proto/dataupload.go`, `session.go`)**:
   - Large `.terraform/modules` archives exceeding `drpcsdk.MaxMessageSize` are split into `2 MiB` (`ChunkSize`) SHA-256-verified chunks up to `100 MiB` (`MaxFileSize`) via `BytesToDataUpload` and streamed as `DataUpload` + `ChunkPiece` messages [E: provisionersdk/proto/dataupload.go:11-159 · BytesToDataUpload; provisionersdk/session.go:242-269 · Session.handleInitRequest].
   - Incoming `InitRequest` with `InitialModuleTarHash` receives chunks via `HandleReceivingDataUpload` and `DataBuilder`, verifying chunk ordering, total size, and final SHA-256 [E: provisionersdk/dataupload.go:13-85 · HandleReceivingDataUpload; provisionersdk/session.go:215-226 · Session.handleInitRequest].
3. **Archive Packing & Session Extraction (`archive.go`, `tfpath/tfpath.go`)**:
   - `Tar` verifies `.tf` or `.tf.json` presence, skips hidden directories/files (except `.terraform.lock.hcl`), skips `.tfstate` and `.tfvars` files, preserves symlinks without following them, and enforces `limit-1` bytes via `xio.LimitWriter` [E: provisionersdk/archive.go:44-147 · Tar].
   - `tfpath.Layout.ExtractArchive` unpacks template source and optional module archives using `afero.Fs`, checking `filepath.IsLocal`, capping individual regular files at 10 MiB via `io.CopyN`, and logging CRC32 checksums [E: provisionersdk/tfpath/tfpath.go:77-184 · extractArchive].
4. **Agent Bootstrap Scripts & Provisioner Tags (`agent.go`, `scripts/*`, `provisionertags.go`)**:
   - `AgentScriptEnv` embeds `bootstrap_linux.sh`, `bootstrap_darwin.sh`, and `bootstrap_windows.ps1`, substitutes `${ARCH}`, and keys them as `CODER_AGENT_SCRIPT_<os>_<arch>` [E: provisionersdk/agent.go:14-54 · AgentScriptEnv].
   - `MutateTags` merges tag maps (ignoring empty-string overrides in later maps) and normalizes `scope`/`owner` so `user` scope sets `owner=userID` and `organization` (or unknown) scope sets `owner=""` to satisfy partial unique DB index requirements [E: provisionersdk/provisionertags.go:23-60 · MutateTags].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/tracing` (`DRPCHandler`) [E: provisionersdk/serve.go:18 · Serve]
  - `github.com/coder/coder/v2/coderd/util/xio` (`LimitWriter`, `ErrLimitReached`) [E: provisionersdk/archive.go:14 · Tar]
  - `github.com/coder/coder/v2/codersdk` (`Experiments`), `codersdk/drpcsdk` (`MaxMessageSize`, `DefaultDRPCOptions`, `NewServer`, `MemTransportPipe`) [E: provisionersdk/serve.go:19-20 · Serve; provisionersdk/session.go:17 · Session]
  - `github.com/coder/coder/v2/testutil` in tests [E: provisionersdk/agent_test.go:26 · TestAgentScript; provisionersdk/serve_test.go:16 · TestMain]
- External:
  - `storj.io/drpc`, `drpc/drpcmux`, `drpc/drpcserver`, `drpc/drpcerr`, `drpc/drpcconn` [E: provisionersdk/serve.go:13-15 · Serve; provisionersdk/proto/provisioner_drpc.pb.go:12-13 · DRPCProvisionerClient]
  - `google.golang.org/protobuf` (`proto`, `protoreflect`, `protoimpl`, `timestamppb`, `protojson`, `protowire`) [E: provisionersdk/session.go:14 · handleInitRequest; provisionersdk/proto/script_test.go:7-8 · TestScriptWithoutNewFieldsEncodesAsBefore]
  - `github.com/hashicorp/yamux`, `github.com/valyala/fasthttp/fasthttputil`, `github.com/spf13/afero`, `github.com/google/uuid`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: provisionersdk/serve.go:10-17 · Serve; provisionersdk/session.go:11-16 · protoServer.Session]
  - `github.com/coder/terraform-provider-coder/v2/provider` (`ParameterFormType`) [E: provisionersdk/proto/converter.go:6 · FormType]
  - `go.uber.org/goleak`, `github.com/stretchr/testify/require`, `assert` in tests [E: provisionersdk/serve_test.go:8-10 · TestMain]

## Data

- `provisioner.proto` defines the `Provisioner` service schema, including `Agent`, `Script`, `ScriptDependency`, `Devcontainer`, `App`, `Resource`, `RichParameter`, `Preset`, `Prebuild`, `Metadata`, `Timing`, and chunked `FileUpload`/`DataUpload`/`ChunkPiece` messages [E: provisionersdk/proto/provisioner.proto:13-595 · Provisioner].
- `tfpath.Layout` organizes ephemeral session directories under `<WorkDirectory>/Session<uuid>`, cleaning directories whose mtime exceeds `7 * 24 * time.Hour` [E: provisionersdk/tfpath/tfpath.go:25-73 · Layout; provisionersdk/tfpath/tfpath.go:217-259 · CleanStaleSessions].
- `logs.go` defines the PostgreSQL NOTIFY payload `ProvisionerJobLogsNotifyMessage` and channel `provisioner-log-logs:<jobID>` [E: provisionersdk/logs.go:11-20 · ProvisionerJobLogsNotifyChannel].

## Configuration

- `ServeOptions`: `Listener`, `Conn`, `Logger`, `WorkDirectory` (defaults to `os.MkdirTemp("", "coderprovisioner")`), `ExternalProvisioner`, `Experiments` [E: provisionersdk/serve.go:25-34 · ServeOptions].
- `Config` proto: `provisioner_log_level`, `template_id`, `template_version_id` [E: provisionersdk/proto/provisioner.proto:400-408 · Config].
- Bootstrap scripts accept substituted `${ACCESS_URL}`, `${AUTH_TYPE}`, `${ARCH}`, and optional `BINARY_DIR` / `USE_CAP_NET_ADMIN` env vars on Linux [E: provisionersdk/agent.go:22-50 · AgentScriptEnv; provisionersdk/scripts/bootstrap_linux.sh:11-59].

## Side effects

- Filesystem: `Serve` creates a temp work directory if empty; `Session` unpacks archives under `Session<uuid>`, removes stale session directories, and retries `RemoveAll` on cleanup [E: provisionersdk/serve.go:76-82 · Serve; provisionersdk/tfpath/tfpath.go:102-259 · extractArchive].
- Network & processes: `Serve` opens a yamux/dRPC server over stdio, `net.Listener`, or `drpc.Transport`; bootstrap scripts download `coder` binaries in an infinite retry loop, run `setcap` via `sudo` if configured on Linux, or disable Windows Defender real-time monitoring via `Set-MpPreference` on Windows before execing `coder agent` [E: provisionersdk/serve.go:60-103 · Serve; provisionersdk/scripts/bootstrap_linux.sh:18-97; provisionersdk/scripts/bootstrap_windows.ps1:29-61].

## Error handling and resilience

- `Serve` treats `io.EOF`, `context.Canceled`, `io.ErrClosedPipe`, `yamux.ErrSessionShutdown`, and `fasthttputil.ErrInmemoryListenerClosed` as clean shutdown (`nil`) [E: provisionersdk/serve.go:104-112 · Serve].
- `HandleReceivingDataUpload` converts premature `io.EOF` into a non-EOF error so clients do not treat mid-upload stream drops as retryable [E: provisionersdk/dataupload.go:22-28 · HandleReceivingDataUpload].
- `tfpath.Cleanup` retries `fs.RemoveAll` 5 times with 250 ms sleeps (for Windows file-lock release) and logs errors without failing the caller [E: provisionersdk/tfpath/tfpath.go:191-212 · Cleanup].
- Bootstrap scripts install `EXIT` traps (`sleep 86400`) so operators can inspect failed workspace logs before container teardown [E: provisionersdk/scripts/bootstrap_linux.sh:6-10; provisionersdk/scripts/bootstrap_darwin.sh:6-10; provisionersdk/scripts/bootstrap_windows.ps1:2-5].

## Tests

- `agent_test.go` (`!windows`): executes embedded sh bootstrap scripts against a mock HTTP binary server (`Valid` and `Invalid` version checks) [E: provisionersdk/agent_test.go:41-151 · TestAgentScript].
- `archive_test.go`: tests `Tar` symlink handling, size limits, `.tf`/`.tf.json` validation, hidden/state/tfvars exclusion, and `Untar` overwrite behavior [E: provisionersdk/archive_test.go:17-252 · TestTar].
- `cleanup_test.go` and `tfpath/tfpath_test.go`: test `CleanStaleSessions` retention boundaries and fatal vs. non-fatal `RemoveAll` errors [E: provisionersdk/cleanup_test.go:22-112 · TestStaleSessions; provisionersdk/tfpath/tfpath_test.go:16-77 · TestCleanStaleSessions].
- `serve_test.go`: uses `goleak.VerifyTestMain` and tests `Serve` over `MemTransportPipe`, closed pipes, and `net.Pipe` [E: provisionersdk/serve_test.go:19-146 · TestProvisionerSDK].
- `proto/converter_test.go`, `proto/dataupload_test.go`, `proto/script_test.go`, and `provisionertags_test.go`: verify enum parity with `terraform-provider-coder`, `DataBuilder` validation + `FuzzBytesToDataUpload`, protobuf wire backwards compatibility, and `MutateTags` [E: provisionersdk/proto/converter_test.go:15-26 · TestProviderFormTypeEnum; provisionersdk/proto/dataupload_test.go:14-200 · FuzzBytesToDataUpload; provisionersdk/proto/script_test.go:13-74 · TestScriptWithoutNewFieldsEncodesAsBefore].

## Features implemented here

- Provisioner dRPC session state machine, cancellation plumbing, chunked SHA-256 module upload/download, template tar packaging/extraction, session cleanup, OS agent bootstrap scripts, and provisioner daemon tag scoping [E: provisionersdk/session.go:28-368 · Session; provisionersdk/archive.go:44-194 · Tar; provisionersdk/provisionertags.go:23-43 · MutateTags].

## Markers

- `// TODO: Maybe we should include the afero.FS here as well` on `tfpath.Layout` [E: provisionersdk/tfpath/tfpath.go:40-41 · Layout].
- `// TODO: Should we abort earlier if the context is done?` in `tfpath.Cleanup` [E: provisionersdk/tfpath/tfpath.go:199 · Cleanup].
- `// #nosec` / `// nolint:gosec` markers in `archive.go`, `tfpath.go`, `dataupload.go`, `agent_test.go`, `dataupload_test.go` [E: provisionersdk/archive.go:163-179 · Untar; provisionersdk/tfpath/tfpath.go:127 · extractArchive].

## Findings

1. **Shell syntax defects in `bootstrap_linux.sh`**: `haslibcap2()` writes `command -v setcap /dev/null 2>&1` (missing `>` redirection), and `printnetadminmissing()` plus line 81 use Python-style `+ \` string concatenation inside `echo`, which prints literal `+` tokens to stdout [E: provisionersdk/scripts/bootstrap_linux.sh:46-55; provisionersdk/scripts/bootstrap_linux.sh:81-82].
2. **`tfpath.Cleanup` logs `<nil>` on failure due to shadowed `err`**: Line 188 declares `var err error`, line 192 shadows it with `err := fs.RemoveAll(path)`, and line 211 logs the outer `err`, which is always `nil` [E: provisionersdk/tfpath/tfpath.go:188-212 · Cleanup].
3. **`tfpath.extractArchive` omits `os.O_TRUNC`, omits parent `MkdirAll` for `TypeReg`, and silently truncates files > 10 MiB**: Unlike `Untar`, extracting into an existing directory will leave trailing bytes when overwriting shorter files, fail if a tar archive omits directory entries before nested files, and silently truncate >10 MiB files (both `tfpath.go:163` and `archive.go:184` treat `io.CopyN` reaching 10 MiB with `err == nil` as success) [E: provisionersdk/tfpath/tfpath.go:154-170 · extractArchive; provisionersdk/archive.go:183-190 · Untar].
4. **`Untar` path validation uses `strings.Contains(header.Name, "..")` and leaks file handles on error**: Valid filenames containing `..` (e.g., `foo..bar.tf`) are skipped, leading `/` is not rejected before `filepath.Join`, and an error from `io.CopyN` returns without closing `file` [E: provisionersdk/archive.go:160-191 · Untar].
5. **`Tar` calls `tarWriter.Flush()` instead of `tarWriter.Close()`**: The resulting archive lacks the standard tar end-of-archive 1024-byte zero trailer [E: provisionersdk/archive.go:142-146 · Tar].
6. **`handleInitRequest` marks `s.initialized = true` even when streaming module chunks fails, and logs `"plan response"`**: If sending `DataUpload` or `ChunkPiece` fails, `complete.Error` is populated, `s.initialized` is still set to `true`, and `handleRequests` attempts another `stream.Send` on the errored stream [E: provisionersdk/session.go:246-273 · Session.handleInitRequest].
7. **`request.do()` ignores unexpected non-file/non-cancel messages if `cancels` closes, and `handleRequests` sends an empty `Response` on unmatched `Request`**: When `req.GetFile()` arrives outside `handleInitRequest` (or an empty `Request` arrives), `handleRequests` leaves `resp.Type` nil and calls `s.stream.Send(&proto.Response{})`; in `request.do()`, if `r.cancels` closes, it blocks indefinitely waiting on `<-result` [E: provisionersdk/session.go:94-185 · Session.handleRequests; provisionersdk/session.go:350-364 · request.do].
8. **`bootstrap_windows.ps1` constructs a double-slash URL and disables Windows Defender real-time monitoring**: Line 16 uses `"${ACCESS_URL}/bin/..."` (whereas Linux/Darwin omit `/`) and line 32 calls `Set-MpPreference -DisableRealtimeMonitoring $true` globally rather than only adding an exclusion path [E: provisionersdk/scripts/bootstrap_windows.ps1:16-33].
9. **`Serve` leaks auto-created `WorkDirectory` and `HandleReceivingDataUpload` / `errors.go` / `ExtractArchive` lack unit tests**: When `ServeOptions.WorkDirectory` is empty, the temp dir from `os.MkdirTemp("", "coderprovisioner")` is never removed on exit, and `HandleReceivingDataUpload`, `errors.go`, `DefaultDisplayApps`, and `tfpath.ExtractArchive`/`Cleanup` have no direct tests in this module [E: provisionersdk/serve.go:76-82 · Serve; provisionersdk/dataupload.go:13-85 · HandleReceivingDataUpload].

## Doc discrepancies

- `provisionersdk/session.go:246` logs `"plan response too large, sending modules as stream"` inside `handleInitRequest` rather than `"init response"` [E: provisionersdk/session.go:246 · Session.handleInitRequest].
- `provisionersdk/tfpath/tfpath.go:31` doc comment says `terraform asserts` (typo for `terraform assets`) [E: provisionersdk/tfpath/tfpath.go:31 · Session].
- `provisionersdk/logs.go:19` uses `"provisioner-log-logs:%s"` (duplicated `log-logs` segment) [E: provisionersdk/logs.go:19 · ProvisionerJobLogsNotifyChannel].

## Completeness

- Total files in module: `27` (`25` `FULL`, `2` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `25 / 25` (`3,530 / 3,530` lines).
- STRUCTURED files inspected: `provisioner_drpc.pb.go` (`150 / 150` lines), `provisioner.pb.go` (`60 / 6,582` header lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `provisionersdk/agent.go` | SOURCE | FULL | 66 | 66 | `AgentScriptEnv`, `DefaultDisplayApps` |
| `provisionersdk/agent_test.go` | TEST | FULL | 151 | 151 | `TestAgentScript` (`!windows`) |
| `provisionersdk/archive.go` | SOURCE | FULL | 194 | 194 | `DirHasLockfile`, `Tar`, `Untar` |
| `provisionersdk/archive_test.go` | TEST | FULL | 252 | 252 | `TestTar`, `TestUntar` |
| `provisionersdk/cleanup_test.go` | TEST | FULL | 120 | 120 | `TestStaleSessions` |
| `provisionersdk/dataupload.go` | SOURCE | FULL | 85 | 85 | `HandleReceivingDataUpload` |
| `provisionersdk/errors.go` | SOURCE | FULL | 27 | 27 | `*Errorf` proto response constructors |
| `provisionersdk/logs.go` | SOURCE | FULL | 20 | 20 | `ProvisionerJobLogsNotifyChannel` & payload |
| `provisionersdk/proto/converter.go` | SOURCE | FULL | 63 | 63 | `ParameterFormType` <-> `provider` converters |
| `provisionersdk/proto/converter_test.go` | TEST | FULL | 26 | 26 | `TestProviderFormTypeEnum` |
| `provisionersdk/proto/dataupload.go` | SOURCE | FULL | 159 | 159 | `DataBuilder`, `BytesToDataUpload` |
| `provisionersdk/proto/dataupload_test.go` | TEST | FULL | 200 | 200 | `TestNewDataBuilderValidation`, `FuzzBytesToDataUpload`, `TestBytesToDataUpload` |
| `provisionersdk/proto/prebuilt_workspace.go` | SOURCE | FULL | 9 | 9 | `PrebuiltWorkspaceBuildStage` helpers |
| `provisionersdk/proto/provisioner.pb.go` | GENERATED | STRUCTURED | 6582 | 60 | Generated `protoc-gen-go` v1.30.0 message structs |
| `provisionersdk/proto/provisioner.proto` | SOURCE | FULL | 623 | 623 | Provisioner gRPC/dRPC service & message schema |
| `provisionersdk/proto/provisioner_drpc.pb.go` | GENERATED | STRUCTURED | 150 | 150 | Generated `protoc-gen-go-drpc` v0.0.34 `Provisioner` bindings |
| `provisionersdk/proto/script_test.go` | TEST | FULL | 74 | 74 | Script dependency proto round-trip & wire compatibility |
| `provisionersdk/provisionertags.go` | SOURCE | FULL | 60 | 60 | `MutateTags`, `mergeTags` |
| `provisionersdk/provisionertags_test.go` | TEST | FULL | 194 | 194 | `TestMutateTags` |
| `provisionersdk/scripts/bootstrap_darwin.sh` | SOURCE | FULL | 42 | 42 | Darwin agent bootstrap shell script |
| `provisionersdk/scripts/bootstrap_linux.sh` | SOURCE | FULL | 97 | 97 | Linux agent bootstrap shell script |
| `provisionersdk/scripts/bootstrap_windows.ps1` | SOURCE | FULL | 61 | 61 | Windows agent bootstrap PowerShell script |
| `provisionersdk/serve.go` | SOURCE | FULL | 121 | 121 | `Serve`, `ServeOptions`, `Server`, `InitRequest` |
| `provisionersdk/serve_test.go` | TEST | FULL | 170 | 170 | `TestProvisionerSDK`, `TestMain` (`goleak`) |
| `provisionersdk/session.go` | SOURCE | FULL | 368 | 368 | `Session`, `protoServer`, `handleRequests`, `request.do` |
| `provisionersdk/tfpath/tfpath.go` | SOURCE | FULL | 259 | 259 | `Layout`, `ExtractArchive`, `Cleanup`, `CleanStaleSessions` |
| `provisionersdk/tfpath/tfpath_test.go` | TEST | FULL | 89 | 89 | `TestCleanStaleSessions` |
