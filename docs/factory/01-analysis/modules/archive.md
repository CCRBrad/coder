# Module Dossier: `archive`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `archive`

## Purpose

The `archive` module converts between ZIP and TAR archives with size-bounded streaming support (`archive`), exposes read-only `fs.FS` adapters over TAR and ZIP streams (`archive/fs`), and provides embedded test archive fixtures and assertions (`archive/archivetest`) [E: archive/archive.go:31-230 · CreateTarFromZip; archive/fs/tar.go:12-16 · FromTarReader; archive/archivetest/archivetest.go:16-113 · AssertSampleTarFile].

## Public interface

- Package `archive`:
  - `var ErrArchiveTooLarge` indicates archive expansion exceeds the configured size limit [E: archive/archive.go:25 · ErrArchiveTooLarge].
  - `var ErrInvalidZipContent` indicates malformed ZIP entry data or checksum/format mismatch [E: archive/archive.go:29 · ErrInvalidZipContent].
  - `func CreateTarFromZip(zipReader *zip.Reader, maxSize int64) ([]byte, error)` converts a `*zip.Reader` to TAR bytes bounded by `maxSize` [E: archive/archive.go:33-45 · CreateTarFromZip].
  - `func CreateZipFromTar(tarReader *tar.Reader, maxSize int64) ([]byte, error)` converts a `*tar.Reader` to ZIP bytes [E: archive/archive.go:180-187 · CreateZipFromTar].
  - `func WriteZip(w io.Writer, tarReader *tar.Reader, maxSize int64) error` streams TAR entries into a ZIP writer writing to `w` [E: archive/archive.go:190-230 · WriteZip].
- Package `archivefs` (`archive/fs`):
  - `func FromTarReader(r io.Reader) fs.FS` wraps `tar.NewReader(r)` in `afero.NewIOFS(tarfs.New(tr))` [E: archive/fs/tar.go:13-16 · FromTarReader].
  - `func FromZipReader(r io.ReaderAt, size int64) (fs.FS, error)` parses a ZIP reader and wraps it in `afero.NewIOFS(zipfs.New(zr))` [E: archive/fs/zip.go:13-19 · FromZipReader].
- Package `archivetest` (`archive/archivetest`):
  - `func TestTarFileBytes() []byte` and `func TestZipFileBytes() []byte` return copies of embedded `testdata/test.tar` and `testdata/test.zip` [E: archive/archivetest/archivetest.go:16-30 · TestTarFileBytes].
  - `func AssertSampleTarFile(t *testing.T, tarBytes []byte)` and `func AssertSampleZipFile(t *testing.T, zipBytes []byte)` validate contents and modtimes against the sample archives [E: archive/archivetest/archivetest.go:33-105 · AssertSampleTarFile].
  - `func ArchiveRefTime(t *testing.T) time.Time` returns the reference timestamp (`2006-01-02 03:04:05 MST`) used by the sample archives [E: archive/archivetest/archivetest.go:109-113 · ArchiveRefTime].

## Internal structure and key flows

1. **ZIP to TAR (`CreateTarFromZip`)**:
   - Calls `validateZipArchiveSize(zipReader, maxSize)` to preflight projected TAR output size: starts with `tarEndBlockBytes` (`1024` bytes) and adds `512` header bytes plus 512-byte-aligned `UncompressedSize64` per entry, guarding against `uint64` overflow [E: archive/archive.go:50-92 · validateZipArchiveSize].
   - Streams entries through `writeTarArchive` wrapped in `limitedWriter` (enforcing `maxSize` during actual writes) [E: archive/archive.go:94-139 · writeTarArchive].
   - `processFileInZipArchive` opens each ZIP entry, writes a TAR header with `Uid: 1000` and `Gid: 1000`, copies `file.FileInfo().Size()` bytes via `io.CopyN`, and normalizes `io.EOF`, `io.ErrUnexpectedEOF`, `zip.ErrChecksum`, and `zip.ErrFormat` to `ErrInvalidZipContent` [E: archive/archive.go:141-177 · processFileInZipArchive].
2. **TAR to ZIP (`CreateZipFromTar` / `WriteZip`)**:
   - Loops over `tarReader.Next()`, converts headers via `zip.FileInfoHeader`, appends a trailing `"/"` to directory names lacking one for `unzip` compatibility, creates each entry, and calls `io.CopyN(zipEntry, tarReader, maxSize)` [E: archive/archive.go:190-230 · WriteZip].
3. **Virtual FS adapters (`archive/fs`)**:
   - Delegate directly to `github.com/spf13/afero/tarfs` and `github.com/spf13/afero/zipfs` wrapped via `afero.NewIOFS` [E: archive/fs/tar.go:13-16 · FromTarReader; archive/fs/zip.go:13-19 · FromZipReader].

## Dependencies

- Internal: None in production code; `archive_test.go` imports `archive/archivetest` and `testutil` [E: archive/archive_test.go:19-21 · TestCreateTarFromZip].
- External:
  - `github.com/spf13/afero` (`tarfs`, `zipfs`, `NewIOFS`) [E: archive/fs/tar.go:8-9 · FromTarReader; archive/fs/zip.go:8-9 · FromZipReader]
  - `golang.org/x/xerrors` [E: archive/archive.go:12 · ErrArchiveTooLarge; archive/archivetest/archivetest.go:13 · AssertSampleTarFile]
  - `github.com/stretchr/testify/assert` and `require` in tests [E: archive/archive_test.go:16-17 · TestCreateTarFromZip; archive/archivetest/archivetest.go:12 · AssertSampleTarFile]

## Data

- In-memory byte buffers for archive conversions (`tarBuffer`, `zipBuffer`) [E: archive/archive.go:39 · CreateTarFromZip; archive/archive.go:181 · CreateZipFromTar].
- Two embedded binary fixtures (`testdata/test.tar` at 10,240 bytes, `testdata/test.zip` at 636 bytes) compiled into `archivetest` via `//go:embed` [E: archive/archivetest/archivetest.go:16-20 · TestTarFileBytes].

## Configuration

- `maxSize int64` limits output size in `CreateTarFromZip` and per-entry copy length in `WriteZip` [E: archive/archive.go:33 · CreateTarFromZip; archive/archive.go:190 · WriteZip].
- `ArchiveRefTime` loads the `"MST"` timezone via `time.LoadLocation("MST")` [E: archive/archivetest/archivetest.go:109-113 · ArchiveRefTime].

## Side effects

- Purely in-memory in production functions (`WriteZip` writes to caller-supplied `io.Writer`); `archive_test.go` executes external `tar` and `unzip` binaries in temporary directories on Linux [E: archive/archive_test.go:50-51 · TestCreateTarFromZip; archive/archive_test.go:167-168 · TestCreateZipFromTar].

## Error handling and resilience

- `CreateTarFromZip` protects against ZIP bombs via both metadata preflight (`validateZipArchiveSize`) and streaming write cap (`limitedWriter`), plus `ErrInvalidZipContent` on truncated/corrupt entries [E: archive/archive.go:33-177 · CreateTarFromZip].
- `WriteZip` defers `zipWriter.Close()` and returns `nil`, discarding any central directory flush/close error [E: archive/archive.go:191-229 · WriteZip].

## Tests

- `archive_test.go` tests:
  - `TestCreateTarFromZip` (Linux-only, extracts via `tar` CLI) [E: archive/archive_test.go:24-53 · TestCreateTarFromZip].
  - `TestCreateTarFromZip_RejectsOversizedAggregateExpansion`, `_RejectsInvalidZipMetadata`, `_RejectsOversizedTarOverhead` [E: archive/archive_test.go:72-144 · TestCreateTarFromZip_RejectsOversizedAggregateExpansion].
  - `TestCreateZipFromTar` (`OK` Linux-only via `unzip` CLI; `MissingSlashInDirectoryHeader` cross-platform) [E: archive/archive_test.go:146-208 · TestCreateZipFromTar].
- No tests exist for `archive/fs` (`tar.go`, `zip.go`) [E: archive/fs/tar.go:1-16 · FromTarReader; archive/fs/zip.go:1-19 · FromZipReader].

## Features implemented here

- Template/file archive format conversion (`zip` <-> `tar`) with zip-bomb size guarding (`CreateTarFromZip`) and virtual `fs.FS` mounting for template archives [E: archive/archive.go:33-230 · CreateTarFromZip; archive/fs/tar.go:13-16 · FromTarReader].

## Markers

- `// nolint:revive // this is a control flag but it's in a unit test` in `archive_test.go` [E: archive/archive_test.go:210-211 · assertExtractedFiles].

## Findings

1. **`WriteZip` / `CreateZipFromTar` enforces `maxSize` per entry instead of total size and silently truncates**: `io.CopyN(zipEntry, tarReader, maxSize)` limits each individual entry rather than the aggregate output, and if a tar entry is larger than `maxSize`, `io.CopyN` returns `err == nil`, silently truncating the file instead of returning `ErrArchiveTooLarge` [E: archive/archive.go:190-229 · WriteZip].
2. **`WriteZip` discards `zipWriter.Close()` errors**: `defer zipWriter.Close()` ignores any error when finalizing the ZIP central directory [E: archive/archive.go:191-229 · WriteZip].
3. **Hardcoded `Uid: 1000, Gid: 1000` in `processFileInZipArchive`**: All TAR entries converted from ZIP receive `Uid: 1000` and `Gid: 1000` [E: archive/archive.go:153-161 · processFileInZipArchive].
4. **Unchecked `tw.WriteHeader` error in test**: `TestCreateZipFromTar/MissingSlashInDirectoryHeader` ignores the return value of `tw.WriteHeader` [E: archive/archive_test.go:181-185 · TestCreateZipFromTar].
5. **Untested `archive/fs` subpackage**: Neither `FromTarReader` nor `FromZipReader` has dedicated tests in the module [E: archive/fs/tar.go:13-16 · FromTarReader; archive/fs/zip.go:13-19 · FromZipReader].
6. **Platform-gated round-trip tests**: Both `TestCreateTarFromZip` and `TestCreateZipFromTar/OK` skip on non-Linux hosts (`runtime.GOOS != "linux"`) [E: archive/archive_test.go:26-28 · TestCreateTarFromZip; archive/archive_test.go:148-150 · TestCreateZipFromTar].

## Doc discrepancies

- `archivetest.go` doc comment on line 32 writes `AssertSampleTarfile` (lowercase `f`) for `AssertSampleTarFile` [E: archive/archivetest/archivetest.go:32-33 · AssertSampleTarFile].
- `archivetest.go` doc comment on line 107 writes `archiveRefTime` (unexported) for `ArchiveRefTime` [E: archive/archivetest/archivetest.go:107-109 · ArchiveRefTime].

## Completeness

- Total files in module: `7` (`5` `FULL`, `0` `STRUCTURED`, `2` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `5 / 5` (`637 / 637` lines).
- CATALOG files accounted for: `2 / 2` (`0` lines read).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `archive/archive.go` | SOURCE | FULL | 230 | 230 | `CreateTarFromZip`, `CreateZipFromTar`, `WriteZip` |
| `archive/archive_test.go` | TEST | FULL | 259 | 259 | Conversion and size/corruption rejection tests |
| `archive/archivetest/archivetest.go` | SOURCE | FULL | 113 | 113 | Embedded fixtures and assertion helpers |
| `archive/archivetest/testdata/test.tar` | BINARY | CATALOG | 0 | 0 | CATALOGED binary (10,240 bytes) |
| `archive/archivetest/testdata/test.zip` | BINARY | CATALOG | 0 | 0 | CATALOGED binary (636 bytes) |
| `archive/fs/tar.go` | SOURCE | FULL | 16 | 16 | `FromTarReader` |
| `archive/fs/zip.go` | SOURCE | FULL | 19 | 19 | `FromZipReader` |
