# Module Dossier: `coderd-jwtutils`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-jwtutils`

## Purpose

The `jwtutils` package provides JWE symmetric encryption/decryption (`A256GCMKW` + `A256GCM` with `DEFLATE` compression) and JWS signing/verification (`HS512`) over `go-jose/v4`, enforcing `kid` header lookup, algorithm pinning, and claims validation [E: coderd/jwtutils/jwe.go:13-127 · Encrypt; coderd/jwtutils/jws.go:40-155 · Sign].

## Public interface

- Errors & constants:
  - `var ErrMissingKeyID = xerrors.New("missing key ID")` [E: coderd/jwtutils/jws.go:13 · ErrMissingKeyID].
  - `const SigningAlgo = jose.HS512` [E: coderd/jwtutils/jws.go:41 · SigningAlgo].
- Claims types & validation:
  - `type Claims interface { Validate(jwt.Expected) error }` [E: coderd/jwtutils/jws.go:36-38 · Claims].
  - `type RegisteredClaims jwt.Claims` with `Validate(e jwt.Expected) error` requiring non-nil `Expiry` and non-zero `e.Time` [E: coderd/jwtutils/jws.go:21-32 · RegisteredClaims.Validate].
- Key provider interfaces & test helper:
  - `EncryptKeyProvider`, `DecryptKeyProvider` [E: coderd/jwtutils/jwe.go:18-24 · EncryptKeyProvider].
  - `SigningKeyManager`, `SigningKeyProvider`, `VerifyKeyProvider` [E: coderd/jwtutils/jws.go:44-55 · SigningKeyManager].
  - `type StaticKey struct { ID string; Key interface{} }` implementing signing, verifying, encrypting, decrypting, and `Close()` [E: coderd/jwtutils/jws.go:158-187 · StaticKey].
- JWE operations:
  - `func Encrypt(ctx context.Context, e EncryptKeyProvider, claims Claims) (string, error)` [E: coderd/jwtutils/jwe.go:27-66 · Encrypt].
  - `type DecryptOptions struct`, `func WithDecryptExpected(expected jwt.Expected) func(*DecryptOptions)`, `func Decrypt(ctx context.Context, d DecryptKeyProvider, token string, claims Claims, opts ...func(*DecryptOptions)) error` [E: coderd/jwtutils/jwe.go:68-127 · Decrypt].
- JWS operations:
  - `func Sign(ctx context.Context, s SigningKeyProvider, claims Claims) (string, error)` [E: coderd/jwtutils/jws.go:58-92 · Sign].
  - `type VerifyOptions struct`, `func WithVerifyExpected(expected jwt.Expected) func(*VerifyOptions)`, `func Verify(ctx context.Context, v VerifyKeyProvider, token string, claims Claims, opts ...func(*VerifyOptions)) error` [E: coderd/jwtutils/jws.go:95-155 · Verify].

## Internal structure and key flows

1. **JWE Encrypt/Decrypt**:
   - `Encrypt` fetches `(id, key)` from `EncryptKeyProvider.EncryptingKey(ctx)`, configures `jose.NewEncrypter` (`A256GCM` content, `A256GCMKW` key wrap, `DEFLATE` compression, `kid: id`), JSON-marshals `claims`, encrypts, and returns compact serialization [E: coderd/jwtutils/jwe.go:27-66 · Encrypt].
   - `Decrypt` defaults `RegisteredClaims.Time = time.Now()`, `KeyAlgorithm = jose.A256GCMKW`, `ContentEncryptionAlgorithm = jose.A256GCM`, applies `opts`, calls `jose.ParseEncrypted`, checks `object.Header.Algorithm == string(encryptKeyAlgo)`, extracts `kid` (returning `ErrMissingKeyID` if empty), fetches key via `DecryptingKey(ctx, kid)`, decrypts, JSON-unmarshals into `&claims`, and calls `claims.Validate(options.RegisteredClaims)` [E: coderd/jwtutils/jwe.go:82-127 · Decrypt].
2. **JWS Sign/Verify**:
   - `Sign` fetches `(id, key)` from `SigningKeyProvider.SigningKey(ctx)`, creates an `HS512` signer with `kid: id`, JSON-marshals `claims`, signs, and compact-serializes [E: coderd/jwtutils/jws.go:58-92 · Sign].
   - `Verify` defaults `RegisteredClaims.Time = time.Now()` and `SignatureAlgorithm = HS512`, applies `opts`, parses with `jose.ParseSigned`, requires `len(object.Signatures) == 1`, checks `signature.Header.Algorithm == string(SigningAlgo)`, validates non-empty `kid`, fetches key via `VerifyingKey(ctx, kid)`, verifies payload, JSON-unmarshals into `&claims`, and calls `claims.Validate(options.RegisteredClaims)` [E: coderd/jwtutils/jws.go:107-155 · Verify].

## Dependencies

- Internal (tests only):
  - `github.com/coder/coder/v2/coderd/cryptokeys` (`DBFetcher`, `NewSigningCache`, `NewEncryptionCache`) [E: coderd/jwtutils/jwt_test.go:14 · TestJWS]
  - `github.com/coder/coder/v2/coderd/database`, `dbgen`, `dbtestutil`, `codersdk`, `testutil` [E: coderd/jwtutils/jwt_test.go:15-20 · TestJWS]
- External:
  - `github.com/go-jose/go-jose/v4` and `github.com/go-jose/go-jose/v4/jwt` [E: coderd/jwtutils/jwe.go:8-9 · Encrypt; coderd/jwtutils/jws.go:8-9 · Sign]
  - `golang.org/x/xerrors` [E: coderd/jwtutils/jwe.go:10 · Decrypt; coderd/jwtutils/jws.go:10 · Verify]
  - `github.com/google/uuid`, `github.com/stretchr/testify/require` in tests [E: coderd/jwtutils/jwt_test.go:11-12 · TestClaims]

## Data

Produces and parses compact JWE and JWS strings carrying JSON-marshaled `Claims` and a `"kid"` protected header [E: coderd/jwtutils/jwe.go:41-65 · Encrypt; coderd/jwtutils/jws.go:68-91 · Sign].

## Configuration

Algorithm selection is pinned (`A256GCMKW` / `A256GCM` for JWE, `HS512` for JWS) with options structs `DecryptOptions` and `VerifyOptions` [E: coderd/jwtutils/jwe.go:13-16 · Encrypt; coderd/jwtutils/jws.go:40-42 · SigningAlgo].

## Side effects

Calls caller-provided key providers (in integration tests backed by `cryptokeys` and Postgres via `dbtestutil`) and uses `time.Now()` as the default validation timestamp [E: coderd/jwtutils/jwe.go:85 · Decrypt; coderd/jwtutils/jws.go:110 · Verify; coderd/jwtutils/jwt_test.go:227-350 · TestJWS].

## Error handling and resilience

- Rejects missing `kid` headers with `ErrMissingKeyID` [E: coderd/jwtutils/jwe.go:107-110 · Decrypt; coderd/jwtutils/jws.go:134-137 · Verify].
- Rejects multi-signature JWS tokens (`len(object.Signatures) != 1`) [E: coderd/jwtutils/jws.go:124-126 · Verify].
- Note: `json.Unmarshal(decrypted, &claims)` passes `&claims` (pointer to interface) where callers must pass a pointer concrete value inside the `Claims` interface (e.g. `&actual`), otherwise unmarshaling fails [E: coderd/jwtutils/jwe.go:122 · Decrypt; coderd/jwtutils/jws.go:149 · Verify; coderd/jwtutils/jwt_test.go:172-176 · TestClaims].

## Tests

- `TestClaims`: tests JWE and JWS round-trip and validation (`OK`, `WrongIssuer`, `WrongSubject`, `WrongAudience`, `Expired`, `IssuedInFuture`, `IsBefore`) [E: coderd/jwtutils/jwt_test.go:23-188 · TestClaims].
- `TestJWS`: tests `WrongSignatureAlgorithm`, `CustomClaims`, and `WithKeycache` using `cryptokeys.NewSigningCache` and real test DB [E: coderd/jwtutils/jwt_test.go:190-259 · TestJWS].
- `TestJWE`: tests `WrongKeyAlgorithm`, `WrongContentyEncryption`, `CustomClaims`, and `WithKeycache` using `cryptokeys.NewEncryptionCache` and real test DB [E: coderd/jwtutils/jwt_test.go:261-350 · TestJWE].

## Features implemented here

- Symmetric JWS signing/verification and JWE authenticated encryption/decryption for tokens backed by rotating DB `cryptokeys` [E: coderd/jwtutils/jwe.go:27-127 · Encrypt; coderd/jwtutils/jws.go:58-155 · Sign].

## Markers

None found in `coderd/jwtutils` [E: coderd/jwtutils/jwe.go:1-127 · Decrypt; coderd/jwtutils/jws.go:1-187 · Verify].

## Findings

1. **`Decrypt` and `Verify` ignore overridden algorithm options in post-parse check**: `DecryptOptions.KeyAlgorithm` and `VerifyOptions.SignatureAlgorithm` are passed to `jose.ParseEncrypted` / `jose.ParseSigned`, but line 103 in `jwe.go` hardcodes `string(encryptKeyAlgo)` and line 130 in `jws.go` hardcodes `string(SigningAlgo)`. Any caller setting a different algorithm option will always fail even if parsing succeeds [E: coderd/jwtutils/jwe.go:95-105 · Decrypt; coderd/jwtutils/jws.go:119-132 · Verify].
2. **`WithDecryptExpected` and `WithVerifyExpected` wipe default `Time: time.Now()`**: Replacing `opts.RegisteredClaims = expected` clears the default `Time: time.Now()` when callers pass `jwt.Expected{Issuer: ...}` without `Time`, which causes `RegisteredClaims.Validate` to fail with `"expected time is required"` [E: coderd/jwtutils/jwe.go:68-86 · WithDecryptExpected; coderd/jwtutils/jws.go:27-29 · RegisteredClaims.Validate; coderd/jwtutils/jws.go:100-111 · WithVerifyExpected].
3. **Broken `"WrongAudience"` test case in `TestClaims`**: The `"WrongAudience"` testcase in `jwt_test.go` omits `expectedClaims` and `expectedErr`, so it does not actually test an audience validation failure [E: coderd/jwtutils/jwt_test.go:95-104 · TestClaims].
4. **`RegisteredClaims` and `StaticKey` and `ErrMissingKeyID` lack direct tests**: `jwt_test.go` uses `jwt.Claims` instead of `jwtutils.RegisteredClaims`, uses a private test `key` type instead of `jwtutils.StaticKey`, and never tests missing `kid` or multi-signature JWS rejection [E: coderd/jwtutils/jwt_test.go:55-435 · TestClaims].
5. **`WithDecryptExpected` / `WithVerifyExpected` duplicated in `jwt_test.go`**: `jwt_test.go` defines unexported `withDecryptExpected` / `withVerifyExpected` duplicating exported `jwtutils.WithDecryptExpected` / `jwtutils.WithVerifyExpected` [E: coderd/jwtutils/jwt_test.go:366-375 · withDecryptExpected].

## Doc discrepancies

- `StaticKey` doc comment references nonexistent interfaces `SigningKeycache` and `EncryptionKeycache` (`SigningKeyManager` / `EncryptKeyProvider` / `DecryptKeyProvider` are the actual interfaces) [E: coderd/jwtutils/jws.go:157-158 · StaticKey].

## Completeness

- Total files in module: `3` (`3` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `3 / 3` (`749 / 749` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/jwtutils/jwe.go` | SOURCE | FULL | 127 | 127 | `Encrypt`, `Decrypt`, `DecryptOptions` |
| `coderd/jwtutils/jws.go` | SOURCE | FULL | 187 | 187 | `Sign`, `Verify`, `RegisteredClaims`, `StaticKey` |
| `coderd/jwtutils/jwt_test.go` | TEST | FULL | 435 | 435 | Claims, JWS, JWE, and keycache tests |
