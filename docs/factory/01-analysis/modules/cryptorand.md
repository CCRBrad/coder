# Module Dossier: `cryptorand`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `cryptorand`

## Purpose

The `cryptorand` package provides cryptographically secure random number, slice-element, and unbiased random string generation backed by `crypto/rand.Reader` [E: cryptorand/numbers.go:17-66 · Int63; cryptorand/strings.go:71-125 · StringCharset].

## Public interface

- Numeric generators (`numbers.go`):
  - `func Int63() (int64, error)` returns a non-negative 63-bit random integer [E: cryptorand/numbers.go:45-48 · Int63].
  - `func Int63n(maxVal int64) (int64, error)` returns a uniform random `int64` in `[0, maxVal)` [E: cryptorand/numbers.go:51-54 · Int63n].
  - `func Intn(maxVal int) (int, error)` returns a uniform random `int` in `[0, maxVal)` [E: cryptorand/numbers.go:57-60 · Intn].
  - `func Float64() (float64, error)` returns a random `float64` in `[0.0, 1.0)` [E: cryptorand/numbers.go:63-66 · Float64].
- Slice helper (`slices.go`):
  - `func Element[T any](s []T) (out T, err error)` returns a random element of `s` or an error if empty [E: cryptorand/slices.go:9-20 · Element].
- Charset constants and string generators (`strings.go`):
  - Constants: `Numeric`, `Upper`, `Lower`, `Alpha`, `Default`, `Hex`, `Human` (unambiguous lowercase alphanumeric excluding `0,o,i,1,l`) [E: cryptorand/strings.go:12-35 · Human].
  - `func StringCharset(charSetStr string, size int) (string, error)` generates a random string of `size` runes from `charSetStr` [E: cryptorand/strings.go:71-109 · StringCharset].
  - `func String(size int) (string, error)` calls `StringCharset(Default, size)` [E: cryptorand/strings.go:112-114 · String].
  - `func HexString(size int) (string, error)` calls `StringCharset(Hex, size)` [E: cryptorand/strings.go:117-119 · HexString].
  - `func Sha1String() (string, error)` generates a 40-char lowercase hex string (160 bits) [E: cryptorand/strings.go:123-125 · Sha1String].

## Internal structure and key flows

1. **Numeric PRNG adapter**: `cryptoSource` implements `math/rand.Source` and `math/rand.Source64` (`Seed` is a no-op; `Int63` and `Uint64` read 8 big-endian bytes from `crypto/rand.Reader` via `binary.Read`, storing any read error in `c.err`) [E: cryptorand/numbers.go:9-35 · cryptoSource]. `secureRand()` wraps `&cs` in `math/rand.New` so standard `math/rand` unbiased range algorithms (`Int63n`, `Intn`, `Float64`) run over CSPRNG output [E: cryptorand/numbers.go:38-42 · secureRand].
2. **Unbiased string generation**: `StringCharset` validates non-empty `charSetStr` (when `size != 0`), converts to `[]rune`, pre-allocates `4*size` bytes of entropy via a single `rand.Read` call to amortize syscall overhead, and maps each big-endian `uint32` to `[0, len(charSet))` using Lemire's fast unbiased modulo algorithm (`unbiasedModulo32`), reading extra 32-bit values on rare rejection samples [E: cryptorand/strings.go:44-109 · StringCharset].
3. **Slice selection**: `Element[T]` checks `len(s) == 0`, calls `Intn(len(s))`, and returns `s[i]` [E: cryptorand/slices.go:9-20 · Element].

## Dependencies

- Internal: None [E: cryptorand/numbers.go:3-7 · cryptoSource; cryptorand/strings.go:3-9 · StringCharset; cryptorand/slices.go:3-5 · Element].
- External:
  - `golang.org/x/xerrors` [E: cryptorand/slices.go:4 · Element; cryptorand/strings.go:8 · StringCharset]
  - `github.com/stretchr/testify/require` in tests [E: cryptorand/numbers_test.go:6 · TestInt63]

## Data

Stateless; allocates temporary entropy byte slices (`4*size` bytes in `StringCharset`) and `strings.Builder` output in memory [E: cryptorand/strings.go:83-108 · StringCharset].

## Configuration

None; uses Go's global `crypto/rand.Reader` [E: cryptorand/numbers.go:19 · cryptoSource.Int63; cryptorand/strings.go:85 · StringCharset].

## Side effects

Reads from `crypto/rand.Reader` [E: cryptorand/numbers.go:19-34 · cryptoSource; cryptorand/strings.go:56-88 · StringCharset].

## Error handling and resilience

- `numbers.go` propagates `binary.Read` errors via `cs.err`, while invalid bounds (`maxVal <= 0` in `Int63n`/`Intn`) panic as documented and tested in `numbers_test.go` [E: cryptorand/numbers.go:17-60 · Intn; cryptorand/numbers_test.go:38-61 · TestInt63n].
- `StringCharset` returns `""` on `size == 0` even if `charSetStr` is empty, returns an error on empty `charSetStr` when `size != 0`, and returns `rand.Read` or `binary.Read` errors [E: cryptorand/strings.go:72-103 · StringCharset].
- `Element` returns an error on an empty slice [E: cryptorand/slices.go:10-12 · Element].

## Tests

- `numbers_test.go`: tests `Int63`, `Int63n` (including 64-bit `1<<35` and `<=0` panic), `Intn` (including 64-bit `1<<35` and `<=0` panic), and `Float64` [E: cryptorand/numbers_test.go:11-74 · TestInt63].
- `slices_test.go`: tests `Element` on empty and populated `int`/`string` slices [E: cryptorand/slices_test.go:11-56 · TestRandomElement].
- `strings_test.go`: tests `String`, `StringCharset` (multi-byte emoji charsets, `Empty`, `Numeric`, `Upper`, `Lower`, `Alpha`, `Default`, `Hex`, `Human`), `Sha1String`, plus 4 benchmarks (`BenchmarkString20`, `BenchmarkStringUnsafe20`, `BenchmarkStringBigint20`, `BenchmarkStringRuneCast`) [E: cryptorand/strings_test.go:16-209 · TestString].
- `errors_test.go` & `errors_go123_test.go`: non-parallel tests replacing `rand.Reader` with `iotest.ErrReader(io.ErrShortBuffer)`; the `HexString` error test is gated behind `//go:build !go1.24` because `crypto/rand.Read` panics on error in Go 1.24+ [E: cryptorand/errors_test.go:1-49 · TestRandError; cryptorand/errors_go123_test.go:1-35 · TestRandError_pre_Go1_24].

## Features implemented here

- CSPRNG primitives for tokens, IDs, random selection, and human-distinguishable codes across Coder [E: cryptorand/strings.go:12-125 · StringCharset; cryptorand/numbers.go:45-66 · Intn; cryptorand/slices.go:9-20 · Element].

## Markers

- `//nolint:gosec` on `math/rand.New(&cs)` [E: cryptorand/numbers.go:40-41 · secureRand].
- `#nosec G115` annotations in `unbiasedModulo32` and `StringCharset` [E: cryptorand/strings.go:45-67 · unbiasedModulo32; cryptorand/strings.go:99 · StringCharset].
- `//nolint:paralleltest` in `errors_test.go` and `errors_go123_test.go` [E: cryptorand/errors_test.go:19 · TestRandError; cryptorand/errors_go123_test.go:21 · TestRandError_pre_Go1_24].

## Findings

1. **Negative `size` causes panic in `StringCharset`**: `StringCharset` only checks `if size == 0`, so passing a negative `size` panics at `make([]byte, 4*size)` [E: cryptorand/strings.go:72-83 · StringCharset].
2. **Stale doc comment on `Int63`**: The doc comment on `Int63` reads `// Int64 returns a non-negative random 63-bit integer as a int64.` [E: cryptorand/numbers.go:44-45 · Int63].
3. **Mutating `rand.Reader` in `errors_test.go` on Go 1.24+**: `errors_go123_test.go` disables `StringCharset` error testing on Go 1.24+ because `rand.Read` panics on error, while `errors_test.go` continues to replace `rand.Reader` because `binary.Read(rand.Reader, ...)` in `numbers.go` does not trigger Go 1.24's `rand.Read` panic [E: cryptorand/errors_go123_test.go:30-34 · TestRandError_pre_Go1_24; cryptorand/errors_test.go:26-46 · TestRandError].
4. **Benchmark bug in `strings_test.go`**: `BenchmarkStringBigint20` computes `bi := big.NewInt(int64(size))` instead of `len(charSet)` and then reduces modulo `len(charSet)`, skewing its comparison benchmark [E: cryptorand/strings_test.go:182-190 · BenchmarkStringBigint20].
5. **`StringCharset` `size == 0` bypasses empty charset validation**: Calling `StringCharset("", 0)` returns `"", nil` whereas `StringCharset("", 1)` returns an error [E: cryptorand/strings.go:72-78 · StringCharset].

## Doc discrepancies

- `Int63` doc comment names `Int64` instead of `Int63` [E: cryptorand/numbers.go:44-45 · Int63].

## Completeness

- Total files in module: `8` (`8` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `8 / 8` (`634 / 634` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `cryptorand/errors_go123_test.go` | TEST | FULL | 35 | 35 | Pre-Go 1.24 `StringCharset` error test |
| `cryptorand/errors_test.go` | TEST | FULL | 49 | 49 | `rand.Reader` failure tests for `numbers.go` |
| `cryptorand/numbers.go` | SOURCE | FULL | 66 | 66 | `Int63`, `Int63n`, `Intn`, `Float64` |
| `cryptorand/numbers_test.go` | TEST | FULL | 74 | 74 | Numeric generator and panic tests |
| `cryptorand/slices.go` | SOURCE | FULL | 20 | 20 | Generic `Element[T]` |
| `cryptorand/slices_test.go` | TEST | FULL | 56 | 56 | `TestRandomElement` |
| `cryptorand/strings.go` | SOURCE | FULL | 125 | 125 | `StringCharset`, `String`, `HexString`, `Sha1String` |
| `cryptorand/strings_test.go` | TEST | FULL | 209 | 209 | Charset tests and benchmarks |
