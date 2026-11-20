# Module Dossier: `coderd-cryptokeys`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-cryptokeys`

## Purpose

The `coderd/cryptokeys` module manages internal cryptographic key lifecycles and in-memory caching for Coder's signing, encryption, and NATS mTLS CA subsystems (`WorkspaceAppsToken`, `WorkspaceAppsAPIKey`, `OIDCConvert`, `ChatFilesToken`, `TailnetResume`, and `NATSCA`) [E: coderd/cryptokeys/doc.go:1-2 · cryptokeys; coderd/cryptokeys/rotate.go:48-56 · defaultRotatedFeatures]. It provides a periodic background key rotator (`StartRotator`), thread-safe caching with background refresh (`NewSigningCache`, `NewEncryptionCache`, `NoopSigningKeycache`), and self-signed ECDSA P-256 CA generation/parsing for NATS cluster mTLS (`NATSCA`) [E: coderd/cryptokeys/ca.go:34-149 · NATSCA; coderd/cryptokeys/cache.go:32-145 · NewSigningCache; coderd/cryptokeys/rotate.go:94-115 · StartRotator].

## Public interface

- Errors & interfaces (`cache.go`):
  - `ErrKeyNotFound`, `ErrKeyInvalid`, `ErrClosed`, `ErrInvalidFeature` [E: coderd/cryptokeys/cache.go:21-26 · ErrKeyNotFound].
  - `type Fetcher interface { Fetch(ctx context.Context, feature codersdk.CryptoKeyFeature) ([]codersdk.CryptoKey, error) }`, `type DBFetcher struct { DB database.Store }` [E: coderd/cryptokeys/cache.go:28-30 · Fetcher; coderd/cryptokeys/cache.go:85-96 · DBFetcher].
  - `type EncryptionKeycache interface { EncryptingKey(...); DecryptingKey(...); io.Closer }` [E: coderd/cryptokeys/cache.go:32-43 · EncryptionKeycache].
  - `type SigningKeycache interface { SigningKey(...); VerifyingKey(...); io.Closer }` [E: coderd/cryptokeys/cache.go:45-56 · SigningKeycache].
  - `type NoopSigningKeycache struct` [E: coderd/cryptokeys/cache.go:64-76 · NoopSigningKeycache].
  - `type CacheOption func(*cache)`, `func WithCacheClock(clock quartz.Clock) CacheOption` [E: coderd/cryptokeys/cache.go:116-122 · CacheOption].
  - `func NewSigningCache(...) (SigningKeycache, error)`, `func NewEncryptionCache(...) (EncryptionKeycache, error)` [E: coderd/cryptokeys/cache.go:126-144 · NewSigningCache].
- NATS CA (`ca.go`):
  - `type NATSCA struct { Sequence int32; Cert *x509.Certificate; Key crypto.Signer }` [E: coderd/cryptokeys/ca.go:34-41 · NATSCA].
- Key rotation (`rotate.go`):
  - Duration constants: `WorkspaceAppsTokenDuration` (`1m`), `OIDCConvertTokenDuration` (`5m`), `ChatFilesTokenDuration` (`5m`), `TailnetResumeTokenDuration` (`24h`), `NATSCAOverlap` (`30m`), `DefaultKeyDuration` (`30d`) [E: coderd/cryptokeys/rotate.go:20-41 · DefaultKeyDuration].
  - `func DefaultRotatedFeatures() []database.CryptoKeyFeature` [E: coderd/cryptokeys/rotate.go:60-62 · DefaultRotatedFeatures].
  - `type RotatorOption func(*rotator)`, `func WithClock(clock quartz.Clock) RotatorOption`, `func WithFeatures(features []database.CryptoKeyFeature) RotatorOption` [E: coderd/cryptokeys/rotate.go:74-89 · RotatorOption].
  - `func StartRotator(ctx context.Context, logger slog.Logger, db database.Store, opts ...RotatorOption)` [E: coderd/cryptokeys/rotate.go:94-115 · StartRotator].

## Internal structure and key flows

1. **Key cache (`cache.go`)**:
   - `newCache` validates the feature (`isSigningKeyFeature` vs. `isEncryptionKeyFeature`), initializes a `sync.Cond` over `mu`, wraps `ctx` with `dbauthz.AsKeyReader`, arms a `10m` `AfterFunc` refresh timer, and performs an immediate fetch (logging `Critical` on failure) [E: coderd/cryptokeys/cache.go:126-170 · newCache].
   - `SigningKey` / `EncryptingKey` query `latestSequence` (`-1`); `VerifyingKey` / `DecryptingKey` parse the decimal sequence ID and look up that exact sequence [E: coderd/cryptokeys/cache.go:172-228 · cache.SigningKey].
   - `cryptoKey` deduplicates concurrent cache-miss fetches with `c.fetching` and `c.cond.Wait()`, checks validity via `CanSign` (for `latestSequence`) or `CanVerify` (for explicit sequences, allowing pre-`StartsAt` clock skew), and decodes secrets via `idSecret` (hex bytes for token/API-key features, PEM cert+key `*NATSCA` for `nats_ca`) [E: coderd/cryptokeys/cache.go:253-345 · cache.cryptoKey].
   - `refresh` skips work if `c.closed`, `c.fetching`, or `now.Sub(c.lastFetch) < refreshInterval`, fetches under `c.ctx`, and re-arms `c.refresher` in a `defer` unless `Close()` ran [E: coderd/cryptokeys/cache.go:348-394 · cache.refresh].
2. **NATS CA generation & validation (`ca.go`)**:
   - `generateCASecret` generates an ECDSA P-256 key and a 128-bit serial self-signed CA certificate (`CN=coder-nats-ca`) valid from `anchorTime - 1h` (`clockSkewTolerance`) to `anchorTime + keyDuration + 30m` (`NATSCAOverlap`), PEM-encoded into one string [E: coderd/cryptokeys/ca.go:54-93 · generateCASecret].
   - `parseCASecret` strictly validates single `CERTIFICATE` and `EC PRIVATE KEY` blocks, matching public keys, `IsCA`, `BasicConstraintsValid`, and `KeyUsageCertSign` [E: coderd/cryptokeys/ca.go:97-149 · parseCASecret].
3. **Background rotator (`rotate.go`)**:
   - `StartRotator` wraps `ctx` in `dbauthz.AsKeyRotator(ctx)`, executes an initial synchronous `rotateKeys(ctx)` pass, and launches `go kr.start(ctx)` ticking every `10m` (`defaultRotationInterval`) [E: coderd/cryptokeys/rotate.go:94-129 · StartRotator].
   - `rotateKeys` runs a `LevelRepeatableRead` DB transaction holding `database.LockIDCryptoKeyRotation`, groups rows to managed `k.features` via `keysByFeature`, deletes keys past `DeletesAt`, rotates keys within `1h` of `ExpiresAt(keyDuration)` (`rotateKey`), and inserts a fresh key if `validKeys == 0` [E: coderd/cryptokeys/rotate.go:134-204 · rotator.rotateKeys].
   - `rotateKey` schedules the replacement key at `max(key.ExpiresAt(keyDuration), now + 30m)` and sets the old key's `DeletesAt = startsAt + 1h + tokenDuration(feature)` [E: coderd/cryptokeys/rotate.go:236-262 · rotator.rotateKey; coderd/cryptokeys/rotate.go:353-360 · minStartsAt].
   - `generateNewSecret` generates 32 random bytes (hex) for `WorkspaceAppsAPIKey`, 64 random bytes (hex) for token features, and a PEM CA bundle for `NATSCA` [E: coderd/cryptokeys/rotate.go:268-293 · generateNewSecret].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/database`, `coderd/database/dbauthz`, `coderd/database/dbtime`, `codersdk` [E: coderd/cryptokeys/cache.go:15-17 · DBFetcher; coderd/cryptokeys/rotate.go:14-16 · StartRotator].
  - `coderd/database/{dbgen,dbtestutil}`, `testutil` in tests [E: coderd/cryptokeys/ca_internal_test.go:16-21 · TestNATSCASigningCache; coderd/cryptokeys/cache_test.go:18 · TestMain].
- External:
  - `github.com/coder/quartz`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: coderd/cryptokeys/cache.go:12-18 · newCache; coderd/cryptokeys/rotate.go:11-17 · StartRotator].
  - `go.uber.org/goleak`, `github.com/stretchr/testify/require`, `cdr.dev/slog/v3/sloggers/slogtest` in tests [E: coderd/cryptokeys/cache_test.go:11-15 · TestMain].

## Data

- Reads and writes `crypto_keys` rows (`Feature`, `Sequence`, `StartsAt`, `DeletesAt`, `Secret`, `SecretKeyID`) via `database.Store` (`GetCryptoKeys`, `GetCryptoKeysByFeature`, `GetLatestCryptoKeyByFeature`, `InsertCryptoKey`, `UpdateCryptoKeyDeletesAt`, `DeleteCryptoKey`) and acquires `database.LockIDCryptoKeyRotation` [E: coderd/cryptokeys/cache.go:90 · DBFetcher.Fetch; coderd/cryptokeys/rotate.go:137-256 · rotator.rotateKeys].
- Converts `database.CryptoKey` to `codersdk.CryptoKey` locally in `toSDKKeys` to avoid a circular dependency on `db2sdk` [E: coderd/cryptokeys/cache.go:438-455 · toSDKKeys].

## Configuration

- Cache refresh cadence `refreshInterval = 10m` (`WithCacheClock`) [E: coderd/cryptokeys/cache.go:82 · refreshInterval; coderd/cryptokeys/cache.go:118-122 · WithCacheClock].
- Rotator cadence `defaultRotationInterval = 10m`, `DefaultKeyDuration = 30d`, feature lifetimes (`1m`, `5m`, `24h`, `30m`), and options `WithClock`, `WithFeatures` [E: coderd/cryptokeys/rotate.go:20-89 · DefaultRotatedFeatures].

## Side effects

- `StartRotator` acquires advisory lock `LockIDCryptoKeyRotation`, inserts/updates/deletes rows in `crypto_keys`, and spawns a background goroutine [E: coderd/cryptokeys/rotate.go:114-203 · StartRotator].
- `newCache` spawns a `quartz.Clock.AfterFunc` background timer (`Close()` cancels `c.ctx` and stops the timer) [E: coderd/cryptokeys/cache.go:161-162 · newCache; coderd/cryptokeys/cache.go:422-436 · cache.Close].

## Error handling and resilience

- `cache` prevents thundering-herd DB fetches via `c.fetching` + `sync.Cond`, wakes waiters on fetch errors so another caller retries instead of wedging, re-arms the refresh timer on transient failures, and respects `Close()` [E: coderd/cryptokeys/cache.go:271-394 · cache.cryptoKey].
- `StartRotator` logs `Critical` if the initial rotation fails and `Error` on periodic failures, continuing to tick [E: coderd/cryptokeys/rotate.go:109-129 · StartRotator].

## Tests

- `ca_internal_test.go`: `TestCASecretRoundTrip`, `TestParseCASecretErrors` (10 malformed bundle cases), `TestNATSCASigningCache` (`ActiveAndVerifyingByID`, `RefreshesOnRotation`), `TestNoopSigningKeycache` [E: coderd/cryptokeys/ca_internal_test.go:25-251 · TestCASecretRoundTrip].
- `cache_test.go`: `TestMain` (`goleak`), `TestCryptoKeyCache` (`Signing/*`, `Verifying/*`, `CacheRefreshes`, `RefreshNoDoubleFetch`, `CloseDuringRefreshDoesNotRearmTimer`, `Closed`, `FetchErrorDoesNotWedge`, `RefreshErrorDoesNotWedge`, `WaiterRetriesAfterFetchError`) [E: coderd/cryptokeys/cache_test.go:22-698 · TestCryptoKeyCache].
- `rotate_internal_test.go`: `Test_rotateKeys` (10 cases covering expiration rotation, `NATSCA`, unmanaged keys, valid keys, expired/deleting/missing keys, all 6 features, unknown feature, `MinStartsAt`, extensively expired keys) [E: coderd/cryptokeys/rotate_internal_test.go:19-685 · Test_rotateKeys].
- `rotate_test.go`: `TestRotator` (`NoKeysOnInit`, `RotateKeys`) [E: coderd/cryptokeys/rotate_test.go:17-107 · TestRotator].

## Features implemented here

- Multi-feature cryptographic key rotation, high-availability key propagation overlap windows, single-flight in-memory key caching with periodic refresh, and NATS cluster mTLS root CA lifecycle management [E: coderd/cryptokeys/ca.go:54-149 · generateCASecret; coderd/cryptokeys/cache.go:126-436 · NewSigningCache; coderd/cryptokeys/rotate.go:94-360 · StartRotator].

## Markers

- `// TODO: this hard-coded switch on feature is the simplest way to support a second secret encoding, but it couples this generic cache to nats_ca specifics.` [E: coderd/cryptokeys/cache.go:248-252 · idSecret].
- `//nolint:gocritic` (6 occurrences) on `dbauthz.AsKeyReader(ctx)` and `dbauthz.AsKeyRotator(ctx)` [E: coderd/cryptokeys/cache.go:160-220 · newCache; coderd/cryptokeys/rotate.go:95 · StartRotator].

## Findings

1. **`EncryptionKeycache` (`NewEncryptionCache`, `EncryptingKey`, `DecryptingKey`), `ErrInvalidFeature`, and invalid ID parsing are untested**: `cache_test.go` only exercises `NewSigningCache`; no test calls `NewEncryptionCache`, `EncryptingKey`, `DecryptingKey`, mismatched feature/method calls returning `ErrInvalidFeature`, or malformed non-int32 key IDs [E: coderd/cryptokeys/cache.go:136-228 · NewEncryptionCache; coderd/cryptokeys/cache_test.go:26-698 · TestCryptoKeyCache].
2. **`StartRotator` swallows initial rotation error and returns no error/handle**: If `kr.rotateKeys(ctx)` fails at startup, `StartRotator` only logs `Critical` and proceeds to spawn `go kr.start(ctx)`, leaving callers unable to detect missing initial keys [E: coderd/cryptokeys/rotate.go:109-115 · StartRotator].
3. **`newCache` silently ignores initial `Fetcher.Fetch` errors and leaves `lastFetch` zero**: On initial fetch failure `newCache` logs `Critical` and returns a cache with `keys == nil`; `lastFetch` is also uninitialized until the first miss or refresh [E: coderd/cryptokeys/cache.go:164-169 · newCache].
4. **`cryptoKey` uses the first caller's `ctx` for a shared fetch**: When multiple callers miss concurrently, the first caller's request context drives `c.fetcher.Fetch(ctx, ...)`; if that caller's context cancels early, the fetch aborts and forces queued waiters to retry from scratch [E: coderd/cryptokeys/cache.go:282-306 · cache.cryptoKey].
5. **`toKeyMap` assumes positive key sequences and `WithFeatures` is untested externally**: `toKeyMap` initializes `var latest codersdk.CryptoKey` with `Sequence == 0` so non-positive sequences would never become `latest`, and `rotate.WithFeatures` has no external test in `rotate_test.go` [E: coderd/cryptokeys/cache.go:409-420 · toKeyMap; coderd/cryptokeys/rotate.go:85-89 · WithFeatures].
6. **Hardcoded feature switch in `idSecret`**: `idSecret` branches specifically on `CryptoKeyFeatureNATSCA` vs. hex decoding (flagged by an inline `TODO`) [E: coderd/cryptokeys/cache.go:248-269 · idSecret].

## Doc discrepancies

- `doc.go` describes the package as `mainly for JWT signing and verification`, omitting symmetric encryption (`WorkspaceAppsAPIKey`) and NATS cluster mTLS CA management (`NATSCA`) [E: coderd/cryptokeys/doc.go:1 · cryptokeys].
- `ca.go` comment references `SigningKeycache.SigningKey` (matching the inconsistent lowercase `c` in exported `SigningKeycache` / `EncryptionKeycache` vs. `WithCacheClock` / `CacheOption`) [E: coderd/cryptokeys/ca.go:30 · NATSCA; coderd/cryptokeys/cache.go:32-45 · EncryptionKeycache].

## Completeness

- Total files in module: `8` (`8` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `8 / 8` (`2,827 / 2,827` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/cryptokeys/ca.go` | SOURCE | FULL | 149 | 149 | `NATSCA`, `generateCASecret`, `parseCASecret` |
| `coderd/cryptokeys/ca_internal_test.go` | TEST | FULL | 251 | 251 | CA PEM round-trip, error cases, `NATSCA` cache, `NoopSigningKeycache` |
| `coderd/cryptokeys/cache.go` | SOURCE | FULL | 455 | 455 | `SigningKeycache`, `EncryptionKeycache`, `DBFetcher`, single-flight refresh cache |
| `coderd/cryptokeys/cache_test.go` | TEST | FULL | 765 | 765 | Signing/verifying cache hits, misses, concurrency, refresh, `goleak` |
| `coderd/cryptokeys/doc.go` | SOURCE | FULL | 2 | 2 | Package doc comment |
| `coderd/cryptokeys/rotate.go` | SOURCE | FULL | 360 | 360 | `StartRotator`, advisory-locked key rotation & deletion |
| `coderd/cryptokeys/rotate_internal_test.go` | TEST | FULL | 726 | 726 | Rotation, deletion, `NATSCA`, `MinStartsAt`, multi-feature tests |
| `coderd/cryptokeys/rotate_test.go` | TEST | FULL | 119 | 119 | `StartRotator` initialization and ticker rotation tests |
