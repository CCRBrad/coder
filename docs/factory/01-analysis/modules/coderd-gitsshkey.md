# Module Dossier: `coderd-gitsshkey`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-gitsshkey`

## Purpose

The `gitsshkey` package parses supported SSH key algorithm names and generates SSH private/public key pairs (Ed25519, ECDSA P-256, and RSA-4096) in PEM-encoded private key and OpenSSH `authorized_keys` public key formats for user Git authentication [E: coderd/gitsshkey/gitsshkey.go:23-77 · Generate].

## Public interface

- `type Algorithm string` with constants `AlgorithmEd25519 = "ed25519"`, `AlgorithmECDSA = "ecdsa"`, `AlgorithmRSA4096 = "rsa4096"` [E: coderd/gitsshkey/gitsshkey.go:23-33 · Algorithm].
- `func ParseAlgorithm(t string) (Algorithm, error)` performs case-insensitive validation against the three supported algorithms [E: coderd/gitsshkey/gitsshkey.go:48-62 · ParseAlgorithm].
- `func Generate(algo Algorithm) (privateKey string, publicKey string, err error)` generates a PEM-encoded private key and OpenSSH authorized public key for the given algorithm [E: coderd/gitsshkey/gitsshkey.go:66-77 · Generate].
- `func MarshalED25519PrivateKey(key ed25519.PrivateKey) ([]byte, error)` encodes an Ed25519 private key in unencrypted `openssh-key-v1` binary format (adapted from `github.com/mikesmitty/edkey`) [E: coderd/gitsshkey/ed25519.go:1-125 · MarshalED25519PrivateKey].

## Internal structure and key flows

1. `ParseAlgorithm` iterates through `ed25519`, `ecdsa`, `rsa4096` with `strings.EqualFold` and returns the canonical lowercase `Algorithm` or an error listing valid types [E: coderd/gitsshkey/gitsshkey.go:48-62 · ParseAlgorithm].
2. `Generate` dispatches to `ed25519KeyGen`, `ecdsaKeyGen`, or `rsa4096KeyGen` [E: coderd/gitsshkey/gitsshkey.go:66-77 · Generate].
3. Each generator reads randomness from `entropy()`, which returns a `math/rand` stream seeded by `time.Now().UnixNano()` when `flag.Lookup("test.v") != nil`, or `bufio.NewReader(rand.Reader)` in production [E: coderd/gitsshkey/gitsshkey.go:35-45 · entropy].
4. Key marshaling by type:
   - Ed25519 uses `crypto/ed25519.GenerateKey`, marshals with `MarshalED25519PrivateKey` (`openssh-key-v1`, `"none"` cipher/kdf, random 32-bit check bytes from `crypto/rand.Reader`, 8-byte padding `1, 2, ...`), and wraps in a PEM block of type `"OPENSSH PRIVATE KEY"` [E: coderd/gitsshkey/gitsshkey.go:80-98 · ed25519KeyGen; coderd/gitsshkey/ed25519.go:46-125 · MarshalED25519PrivateKey].
   - ECDSA uses P-256 (`elliptic.P256()`), `x509.MarshalECPrivateKey`, and PEM type `"EC PRIVATE KEY"` [E: coderd/gitsshkey/gitsshkey.go:101-115 · ecdsaKeyGen].
   - RSA-4096 uses `rsa.GenerateKey(..., 4096)`, `x509.MarshalPKCS1PrivateKey`, and PEM type `"RSA PRIVATE KEY"` (comment notes Azure DevOps compatibility) [E: coderd/gitsshkey/gitsshkey.go:117-130 · rsa4096KeyGen].
5. `generateKeys` encodes the PEM block and converts `cp.Public()` via `ssh.NewPublicKey` and `ssh.MarshalAuthorizedKey` [E: coderd/gitsshkey/gitsshkey.go:132-144 · generateKeys].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/cryptorand` (used only in `gitsshkey_test.go`) [E: coderd/gitsshkey/gitsshkey_test.go:10 · TestGitSSHKeys]
- External:
  - `golang.org/x/crypto/ssh` (`KeyAlgoED25519`, `Marshal`, `NewPublicKey`, `MarshalAuthorizedKey`, `ParsePrivateKey`, `ParsePublicKey`) [E: coderd/gitsshkey/ed25519.go:42 · MarshalED25519PrivateKey; coderd/gitsshkey/gitsshkey.go:19 · generateKeys]
  - `golang.org/x/crypto/ed25519` (in `ed25519.go`, while `gitsshkey.go` imports stdlib `crypto/ed25519`) [E: coderd/gitsshkey/ed25519.go:41 · MarshalED25519PrivateKey; coderd/gitsshkey/gitsshkey.go:7 · ed25519KeyGen]
  - `golang.org/x/xerrors` for error formatting [E: coderd/gitsshkey/ed25519.go:43 · MarshalED25519PrivateKey; coderd/gitsshkey/gitsshkey.go:20 · ParseAlgorithm]
  - `github.com/stretchr/testify/require` in tests [E: coderd/gitsshkey/gitsshkey_test.go:6 · TestGitSSHKeys]

## Data

Produces unencrypted PEM private keys (`OPENSSH PRIVATE KEY`, `EC PRIVATE KEY`, `RSA PRIVATE KEY`) and OpenSSH authorized public key strings in memory; performs no database or filesystem I/O [E: coderd/gitsshkey/gitsshkey.go:80-144 · generateKeys]. Elsewhere in docs, `gitsshkeys.private_key` is listed as database-encrypted [E: docs/admin/security/database-encryption.md:26 · database-encryption].

## Configuration

Algorithm selection is passed explicitly as a parameter (`ed25519`, `ecdsa`, `rsa4096`) [E: coderd/gitsshkey/gitsshkey.go:25-33 · Algorithm].

## Side effects

Reads system CSPRNG (`crypto/rand.Reader`) in production, or seeds a `math/rand` PRNG with `time.Now().UnixNano()` when `flag.Lookup("test.v") != nil` [E: coderd/gitsshkey/gitsshkey.go:35-45 · entropy]. `MarshalED25519PrivateKey` always reads 4 bytes from `crypto/rand.Reader` for the OpenSSH check integers [E: coderd/gitsshkey/ed25519.go:71-74 · MarshalED25519PrivateKey].

## Error handling and resilience

Wraps key generation, marshaling, and invalid algorithm errors with `xerrors.Errorf`; `generateKeys` returns the raw `ssh.NewPublicKey` error without wrapping [E: coderd/gitsshkey/gitsshkey.go:61 · ParseAlgorithm; coderd/gitsshkey/gitsshkey.go:137-140 · generateKeys].

## Tests

- `TestGitSSHKeys` tests `Generate` for `Ed25519`, `ECDSA`, and `RSA4096` by parsing the private key with `ssh.ParsePrivateKey` and verifying the derived public key matches, plus `ParseAlgorithm` valid/invalid inputs [E: coderd/gitsshkey/gitsshkey_test.go:13-57 · TestGitSSHKeys].
- `BenchmarkGenerate` benchmarks `AlgorithmRSA4096` key generation [E: coderd/gitsshkey/gitsshkey_test.go:59-68 · BenchmarkGenerate].

## Features implemented here

- Per-user Git SSH key pair generation in `ed25519`, `ecdsa`, and `rsa4096` formats [E: coderd/gitsshkey/gitsshkey.go:25-77 · Generate].
- OpenSSH v1 private key binary marshaler for Ed25519 keys [E: coderd/gitsshkey/ed25519.go:46-125 · MarshalED25519PrivateKey].

## Markers

- `NOTE: as of the time of writing, x/crypto/ssh is unable to marshal an ED25519 private key...` [E: coderd/gitsshkey/gitsshkey.go:86-88 · ed25519KeyGen] and matching header comment in `ed25519.go` [E: coderd/gitsshkey/ed25519.go:7-9 · MarshalED25519PrivateKey].
- `//nolint:gosec` on `insecurerand.New(...)` in `entropy()` [E: coderd/gitsshkey/gitsshkey.go:39-40 · entropy].

## Findings

1. **Test-mode insecure PRNG via `flag.Lookup("test.v")`**: `entropy()` switches to `math/rand` seeded by `time.Now().UnixNano()` whenever `flag.Lookup("test.v") != nil`, meaning any `go test` run (including integration tests or benchmarks) generates non-cryptographic RSA/ECDSA/Ed25519 keys [E: coderd/gitsshkey/gitsshkey.go:35-45 · entropy].
2. **Legacy third-party Ed25519 marshaler**: `ed25519.go` retains an adapted 2017 `MarshalED25519PrivateKey` implementation (and imports `golang.org/x/crypto/ed25519` instead of stdlib `crypto/ed25519`) even though `golang.org/x/crypto/ssh.MarshalPrivateKey` supports Ed25519 keys [E: coderd/gitsshkey/ed25519.go:1-46 · MarshalED25519PrivateKey; coderd/gitsshkey/gitsshkey.go:86-92 · ed25519KeyGen].
3. **No test for invalid `Generate` algorithm or case-insensitive `ParseAlgorithm`**: `TestGitSSHKeys` does not test `Generate("unknown")` error handling or uppercase/mixed-case inputs to `ParseAlgorithm` [E: coderd/gitsshkey/gitsshkey_test.go:43-56 · TestGitSSHKeys].
4. **Inconsistent case sensitivity**: `ParseAlgorithm` is case-insensitive via `strings.EqualFold`, whereas `Generate` requires exact lowercase `Algorithm` constants [E: coderd/gitsshkey/gitsshkey.go:55-58 · ParseAlgorithm; coderd/gitsshkey/gitsshkey.go:67-76 · Generate].

## Doc discrepancies

- `BenchmarkGenerate` comments state `Note that this is using dumbRand under the hood`, referencing a removed/renamed symbol (`entropy` is now used) [E: coderd/gitsshkey/gitsshkey_test.go:61 · BenchmarkGenerate; coderd/gitsshkey/gitsshkey.go:35 · entropy].
- `docs/reference/api/users.md` and `docs/reference/api/agents.md` document the HTTP `/gitsshkey` endpoints rather than internal package algorithms [E: docs/reference/api/users.md:631-701 · gitsshkey; docs/reference/api/agents.md:348-370 · gitsshkey].

## Completeness

- Total files in module: `3` (`3` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `3 / 3` (`337 / 337` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/gitsshkey/ed25519.go` | SOURCE | FULL | 125 | 125 | `MarshalED25519PrivateKey` (MIT adapted) |
| `coderd/gitsshkey/gitsshkey.go` | SOURCE | FULL | 144 | 144 | `Algorithm`, `ParseAlgorithm`, `Generate` |
| `coderd/gitsshkey/gitsshkey_test.go` | TEST | FULL | 68 | 68 | `TestGitSSHKeys`, `BenchmarkGenerate` |
