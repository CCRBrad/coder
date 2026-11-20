# Module Dossier: `coderd-coderdtest`

Pack version: 1 | Generated: 2026-11-20T17:45:00Z | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Draft | Related: `coderd`, `codersdk`, `testutil`, `provisionerd`

## Purpose

Provides the primary integration-testing harness and fakes for `coderd` across Go tests in the repository. It boots in-memory or localhost `coderd.API` instances backed by PostgreSQL/in-memory databases, NATS/PG pubsub, embedded DERP/STUN, and optional in-memory `echo` provisioner daemons, alongside RBAC assertion recorders (`RecordingAuthorizer`, `RBACAsserter`), a full-featured fake OIDC/OAuth2/external-auth/device-flow identity provider (`oidctest.FakeIDP`), Swagger annotation verifiers (`ParseSwaggerComments`, `VerifySwaggerDefinitions`), Prometheus metric readers (`promhelp`), cloud instance-identity fakers (AWS, Azure, GCP), chat/usage/user/dynamic-parameter test helpers, and a global `-test.parallel` cap [E: coderd/coderdtest/coderdtest.go:214-249 · New; coderd/coderdtest/authorize.go:32-75 · AssertRBAC; coderd/coderdtest/oidctest/idp.go:164-223 · FakeIDP; coderd/coderdtest/swaggerparser.go:50-84 · ParseSwaggerComments].

## Public interface

- **Server, Client & Provisioner Harness (`coderdtest.go`, `database.go`, `initflags.go`)**:
  - `Options`, `DefaultDERPMeshKey`, `FirstUserParams`, `TrialUserParams`, `MaxTestParallelism` (`8`) [E: coderd/coderdtest/coderdtest.go:112-211 · Options; coderd/coderdtest/coderdtest.go:854-869 · FirstUserParams; coderd/coderdtest/initflags.go:11-14 · MaxTestParallelism].
  - `New`, `NewWithDatabase`, `NewWithProvisionerCloser`, `NewWithAPI`, `NewOptions`, `NewIsolatedHTTPClient`, `DeploymentValues`, `SDKError` [E: coderd/coderdtest/coderdtest.go:214-251 · New; coderd/coderdtest/coderdtest.go:701-751 · NewWithAPI; coderd/coderdtest/coderdtest.go:1849-1867 · DeploymentValues].
  - `NewProvisionerDaemon`, `NewTaggedProvisionerDaemon`, `NewProvisionerDaemonCloser`, `ProvisionerdCloser`, `GetProvisionerForTags`, `UpdateProvisionerLastSeenAt`, `MustWaitForAnyProvisioner`, `MustWaitForProvisionersUnavailable`, `MustWaitForProvisionersAvailable`, `NextAutostartTick` [E: coderd/coderdtest/coderdtest.go:771-852 · NewTaggedProvisionerDaemon; coderd/coderdtest/coderdtest.go:1870-2016 · MustWaitForProvisionersAvailable].
  - `MockedDatabaseWithAuthz(t, logger)` wrapping `dbmock.MockStore` with `dbauthz.New` and `rbac.NewStrictCachingAuthorizer` [E: coderd/coderdtest/database.go:17-28 · MockedDatabaseWithAuthz].
- **Resource Creation & Waiters (`coderdtest.go`, `dynamicparameters.go`, `chat.go`, `stream.go`, `usage.go`, `users.go`, `uuids.go`)**:
  - Users, groups, templates, workspaces: `CreateFirstUser`, `CreateAnotherUser`, `CreateAnotherUserMutators`, `AuthzUserSubject`, `AuthzUserSubjectWithDB`, `CreateTemplateVersion`, `CreateTemplateVersionMimeType`, `UpdateTemplateVersion`, `UpdateActiveTemplateVersion`, `UpdateTemplateMeta`, `CreateTemplate`, `CreateGroup`, `CreateWorkspace`, `CreateWorkspaceBuild`, `MustTransitionWorkspace`, `MustWorkspace`, `RandomUsername`, `RandomName` [E: coderd/coderdtest/coderdtest.go:873-1226 · CreateFirstUser; coderd/coderdtest/coderdtest.go:1521-1575 · CreateWorkspace].
  - Job/agent waiters: `AwaitTemplateVersionJobRunning`, `AwaitTemplateVersionJobCompleted`, `AwaitTemplateVersionJobCompletedWithTimeout`, `AwaitWorkspaceBuildJobCompleted`, `AwaitWorkspaceBuildJobCompletedWithTimeout`, `AwaitWorkspaceAgents` (deprecated), `NewWorkspaceAgentWaiter`, `WorkspaceAgentWaiter.{AgentNames,MatchResources,WithContext,WaitFor,Wait}`, `WaitForAgentFn`, `AgentsReady`, `RequireWorkspaceAgentByName` [E: coderd/coderdtest/coderdtest.go:1229-1516 · WorkspaceAgentWaiter].
  - Cloud instance identity & external auth: `RequestExternalAuthCallback`, `NewGoogleInstanceIdentity`, `NewAWSInstanceIdentity`, `NewAzureInstanceIdentity` [E: coderd/coderdtest/coderdtest.go:1579-1824 · NewAzureInstanceIdentity].
  - Dynamic parameters: `DynamicParameterTemplateParams`, `DynamicParameterTemplate`, `ParameterAsserter`, `AssertParameter`, `(*ParameterAsserter).{NotExists,Exists,Value,Options}` [E: coderd/coderdtest/dynamicparameters.go:17-211 · DynamicParameterTemplate].
  - Chat runtime: `TestChatProviderOpenAICompat`, `TestChatProviderAPIKey`, `TestChatModelOpenAICompat`, `CreateOpenAICompatChatModel`, `WaitForChatSettled` [E: coderd/coderdtest/chat.go:19-86 · CreateOpenAICompatChatModel].
  - Usage, streams, user pagination/filtering, UUIDs: `UsageInserter`, `NewUsageInserter`, `HeartbeatEvent`, `SynchronousStream[R, W]`, `UsersPagination`, `UsersFilterOptions`, `UsersFilter`, `DeterministicUUIDGenerator`, `NewDeterministicUUIDGenerator` [E: coderd/coderdtest/usage.go:15-87 · UsageInserter; coderd/coderdtest/stream.go:12-25 · SynchronousStream; coderd/coderdtest/users.go:28-141 · UsersFilter; coderd/coderdtest/uuids.go:9-25 · DeterministicUUIDGenerator].
- **RBAC Recording & Fakes (`authorize.go`)**:
  - `RBACAsserter`, `AssertRBAC`, `AuthCalls`, `AuthCall`, `PrepareCall`, `RecordingAuthorizer`, `ActionObjectPair`, `PreparedRecorder`, `FakeAuthorizer`, `RandomRBACAction`, `RandomRBACObject`, `RandomRBACSubject`, `FakeAccessControlStore`, `AccessControlStorePointer` [E: coderd/coderdtest/authorize.go:32-451 · RecordingAuthorizer; coderd/coderdtest/authorize.go:455-528 · AccessControlStorePointer].
- **Swagger Verification (`swaggerparser.go`)**:
  - `SwaggerComment`, `ParseSwaggerComments`, `SwaggerOption`, `WithSwaggerRoutePrefix`, `VerifySwaggerDefinitions` [E: coderd/coderdtest/swaggerparser.go:20-242 · VerifySwaggerDefinitions].
- **OIDC / OAuth2 Fake IDP (`oidctest/idp.go`, `oidctest/helper.go`)**:
  - `FakeIDP`, `NewFakeIDP`, `FakeIDPOpt`, `HookRevokeTokenFn`, `StatusError`, `ProviderJSON`, `ExternalAuthConfigOptions`, `With429Arguments`, `FakeIDPKey`, and 20 `With*` option constructors (`WithPKCE`, `WithMiddlewares`, `WithAccessTokenJWTHook`, `WithHookWellKnown`, `WithRefresh`, `WithDefaultExpire`, `WithCallbackPath`, `WithStaticCredentials`, `WithMutateToken`, `WithCustomClientAuth`, `WithLogging`, `WithLogger`, `WithStaticUserInfo`, `WithRevokeTokenRFC`, `WithRevokeTokenGitHub`, `WithDefaultIDClaims`, `WithDynamicUserInfo`, `WithServing`, `WithIssuer`, `WithOmitEmailVerifiedDefault`, `With429`) [E: coderd/coderdtest/oidctest/idp.go:164-502 · NewFakeIDP].
  - `LoginHelper`, `NewLoginHelper`, `(*LoginHelper).{Login,AttemptLogin,ExpireOauthToken,ForceRefresh}`, `OAuth2GetCode` [E: coderd/coderdtest/oidctest/helper.go:25-167 · LoginHelper].
- **Prometheus & Cookie Jar Subpackages (`promhelp/metrics.go`, `testjar/cookiejar.go`)**:
  - `promhelp.{RegistryDump,Compare,HistogramValue,GaugeValue,CounterValue,MetricValue}` [E: coderd/coderdtest/promhelp/metrics.go:21-93 · MetricValue].
  - `testjar.New`, `testjar.Jar` (preserving all `http.Cookie` fields such as `Secure` and `SameSite`) [E: coderd/coderdtest/testjar/cookiejar.go:9-33 · Jar].

## Internal structure and key flows

1. **Test Server Boot (`coderdtest.go`)**:
   - `NewOptions` initializes defaults: `slogtest` logger, `idtoken.Validator`, `RecordingAuthorizer` (for `*testing.T`, bypassed for benchmarks to avoid skew), `dbtestutil.NewDB` (wrapped in `dbauthz.New`), NATS pubsub (`server.RANDOM_PORT`) plus `PGPubsub` or in-memory `ReplicaSyncPubsub`, loopback `MCPAllowedPrivateCIDRs`, `FakeEnqueuer`, deployment ID row, VAPID `webpush.New`, disabled rate limits (`-1`), `workspacestats.NewBatcher` and manual-tick `workspacestats.NewTracker`, `autobuild.Executor`, `jobreaper`, `httptest.NewUnstartedServer`, local `stuntest` server, and embedded `derp.Server` (`test-key`) [E: coderd/coderdtest/coderdtest.go:251-696 · NewOptions].
   - `NewOptions` checks for global RBAC mutation side effects from `DisableOwnerWorkspaceExec` and calls `t.Fatal` if an owner subject is unexpectedly denied `workspace:ssh` [E: coderd/coderdtest/coderdtest.go:365-377 · NewOptions].
   - `NewWithAPI` wires `coderd.New(newOptions)`, optional `APIMiddleware` via `chi.NewRouter`, optional in-memory `echo` provisioner daemon over `drpcsdk.MemTransportPipe()`, and an isolated `*http.Client` (`NewIsolatedHTTPClient`) so `CloseIdleConnections` at cleanup does not disturb `http.DefaultTransport` in parallel tests [E: coderd/coderdtest/coderdtest.go:701-768 · NewWithAPI].
2. **RBAC Call Recording (`authorize.go`)**:
   - `RecordingAuthorizer` wraps any `rbac.Authorizer`, recording `Authorize` calls (with 4-frame `runtime.Caller` stack traces) and `Prepare` calls under `sync.RWMutex`. `PreparedRecorder` delegates `Authorize` calls back to the parent recorder until `CompileToSQL` sets `usingSQL = true`, halting per-row recording to maintain parity between memory and SQL stores [E: coderd/coderdtest/authorize.go:275-389 · RecordingAuthorizer].
   - `AssertRBAC` inspects the client's API key directly via `dbauthz.AsSystemRestricted` to build an `RBACAsserter` scoped to that subject [E: coderd/coderdtest/authorize.go:41-75 · AssertRBAC].
3. **In-Memory & Live Fake OIDC IDP (`oidctest/idp.go`, `oidctest/helper.go`)**:
   - Serves `/.well-known/openid-configuration`, `/oauth2/authorize`, `/oauth2/token` (`authorization_code`, `refresh_token`, `urn:ietf:params:oauth:grant-type:device_code`), `/oauth2/userinfo`, `/oauth2/revoke` (RFC or GitHub basic-auth format), `/external-auth-validate/*`, `/oauth2/keys` (JWKS), `/login/device/code`, and `/login/device` [E: coderd/coderdtest/oidctest/idp.go:933-1457 · FakeIDP.httpHandler].
   - Operates either fully in-memory via `fakeRoundTripper` + `httptest.NewRecorder()` (intercepting only requests matching the issuer host) or as a real TCP `httptest.Server` when `WithServing()` is enabled; in `NotFound`, non-IDP paths return `421 Misdirected Request` without failing the test to isolate OS port-reuse contamination [E: coderd/coderdtest/oidctest/idp.go:538-568 · FakeIDP.realServer; coderd/coderdtest/oidctest/idp.go:1432-1454 · FakeIDP.httpHandler; coderd/coderdtest/oidctest/idp.go:1465-1497 · FakeIDP.HTTPClient].
4. **Swagger AST & Router Verification (`swaggerparser.go`, `swagger_test.go`)**:
   - `ParseSwaggerComments` parses Go directories via `go/parser` and extracts comment groups containing `@Router`; `VerifySwaggerDefinitions` walks a `chi.Router`, validates unique routes, single unique annotations (`@ID`, `@Summary`, `@Tags`, `@Router`), slug consistency between `@Summary` and `@ID`, Go doc comment ordering, path `@Param` coverage, `@Security` tags, `@Accept` parity with request bodies, and `@Produce` parity with response models [E: coderd/coderdtest/swaggerparser.go:50-440 · VerifySwaggerDefinitions].
   - `swagger_test.go` verifies all `coderd` API routes, checks `/api/v2/organizations/{organization}/chats/models/{model}` UUID path formatting in generated `apidoc.SwaggerInfo`, and inspects all `codersdk` struct fields to require `format:"uuid"` on `UUID` and `format:"date-time"` on `Time` JSON fields [E: coderd/coderdtest/swagger_test.go:18-99 · TestSDKFieldsFormatted].

## Dependencies

- Internal: `archive`, `coderd`, `coderd/agentapi/metadatabatcher`, `coderd/aibridge`, `coderd/apidoc` (test), `coderd/audit`, `coderd/autobuild`, `coderd/awsidentity`, `coderd/azureidentity`, `coderd/connectionlog`, `coderd/cryptokeys`, `coderd/database`, `coderd/database/db2sdk`, `coderd/database/dbauthz`, `coderd/database/dbmock`, `coderd/database/dbrollup`, `coderd/database/dbtestutil`, `coderd/database/dbtime`, `coderd/database/pubsub`, `coderd/externalauth`, `coderd/files`, `coderd/gitsshkey`, `coderd/healthcheck`, `coderd/httpapi`, `coderd/httpmw`, `coderd/jobreaper`, `coderd/nats`, `coderd/notifications`, `coderd/notifications/notificationstest`, `coderd/promoauth`, `coderd/provisionerdserver`, `coderd/rbac`, `coderd/rbac/policy`, `coderd/rbac/regosql`, `coderd/rbac/rolestore`, `coderd/runtimeconfig`, `coderd/schedule`, `coderd/telemetry`, `coderd/updatecheck`, `coderd/usage`, `coderd/usage/usagetypes`, `coderd/userpassword`, `coderd/util/namesgenerator`, `coderd/util/slice`, `coderd/util/syncmap`, `coderd/webpush`, `coderd/workspaceapps`, `coderd/workspaceapps/appurl`, `coderd/workspacestats`, `coderd/wsbuilder`, `coderd/x/chatd`, `coderd/x/chatd/chattest`, `codersdk`, `codersdk/agentsdk`, `codersdk/drpcsdk`, `codersdk/healthsdk`, `codersdk/wsjson`, `cryptorand`, `provisioner/echo`, `provisionerd`, `provisionerd/proto`, `provisionersdk`, `provisionersdk/proto`, `tailnet`, `testutil` [E: coderd/coderdtest/coderdtest.go:58-109 · Options; coderd/coderdtest/chat.go:10-16 · CreateOpenAICompatChatModel; coderd/coderdtest/oidctest/idp.go:41-47 · FakeIDP].
- External: `cdr.dev/slog/v3`, `cloud.google.com/go/compute/metadata`, `github.com/coder/quartz`, `github.com/coreos/go-oidc/v3/oidc`, `github.com/go-chi/chi/v5`, `github.com/go-jose/go-jose/v4`, `github.com/golang-jwt/jwt/v4`, `github.com/google/uuid`, `github.com/nats-io/nats-server/v2/server`, `github.com/prometheus/client_golang/prometheus`, `github.com/prometheus/client_model/go`, `github.com/smallstep/pkcs7`, `github.com/stretchr/testify/{assert,require}`, `go.uber.org/goleak`, `go.uber.org/mock/gomock`, `golang.org/x/oauth2`, `golang.org/x/sync/singleflight`, `golang.org/x/text/{cases,language}`, `golang.org/x/xerrors`, `google.golang.org/api/{idtoken,option}`, `tailscale.com/{derp,net/stun/stuntest,tailcfg,types/key,types/nettype}` [E: coderd/coderdtest/coderdtest.go:35-54 · Options; coderd/coderdtest/oidctest/idp.go:27-38 · FakeIDP].

## Data

- Creates ephemeral test databases (`dbtestutil.NewDB`), temporary HTTP cache directories (`t.TempDir()`), and echo provisioner working directories (`t.TempDir()`) [E: coderd/coderdtest/coderdtest.go:298-302 · NewOptions; coderd/coderdtest/coderdtest.go:496 · NewOptions; coderd/coderdtest/coderdtest.go:812 · NewTaggedProvisionerDaemon].
- Inserts synthetic deployment IDs, DERP mesh keys (`test-key`), VAPID keys, test users, templates, workspaces, and OIDC/external-auth token maps in memory [E: coderd/coderdtest/coderdtest.go:346-360 · NewOptions; coderd/coderdtest/coderdtest.go:559-565 · NewOptions; coderd/coderdtest/oidctest/idp.go:185-196 · FakeIDP].

## Configuration

- `initflags.go` package `init()` calls `testing.Init()` and caps `-test.parallel` to `MaxTestParallelism` (`8`) before `flag.Parse()` whenever `coderdtest` is imported [E: coderd/coderdtest/initflags.go:18-55 · init].
- `DeploymentValues(t, ...)` applies defaults via `cfg.Options().SetDefaults()` and enables `cfg.OAuth2.Provider.Enable = true` (which is off by default in production) [E: coderd/coderdtest/coderdtest.go:1855-1867 · DeploymentValues].
- Rate limits (`APIRateLimit`, `LoginRateLimit`, `FilesRateLimit`) default to `-1` (unlimited) when unset (`0`), and `MCPAllowedPrivateCIDRs` defaults to loopback (`127.0.0.0/8`, `::1/128`) [E: coderd/coderdtest/coderdtest.go:323-330 · NewOptions; coderd/coderdtest/coderdtest.go:380-388 · NewOptions].

## Side effects

- Importing `coderdtest` mutates the global `flag.CommandLine` `-test.parallel` flag default via `init()` [E: coderd/coderdtest/initflags.go:18-55 · init].
- `NewOptions` / `NewWithAPI` binds localhost TCP and UDP ports (HTTP/HTTPS `httptest.Server`, NATS cluster port, `stuntest` listener), starts background goroutines (`autobuild.Executor`, `jobreaper`, `workspacestats` batcher/tracker, optional `echo` + `provisionerd`), and registers cleanup hooks via `t.Cleanup` [E: coderd/coderdtest/coderdtest.go:310-317 · NewOptions; coderd/coderdtest/coderdtest.go:450-456 · NewOptions; coderd/coderdtest/coderdtest.go:500-555 · NewOptions; coderd/coderdtest/coderdtest.go:822-850 · NewTaggedProvisionerDaemon].
- `RequestExternalAuthCallback` mutates `client.HTTPClient.CheckRedirect` in place on the caller's `codersdk.Client` [E: coderd/coderdtest/coderdtest.go:1579-1582 · RequestExternalAuthCallback].

## Error handling and resilience

- Most test helpers call `t.Helper()` and fail fast with `require.NoError` / `t.Fatal`; `createAnotherUserRetry` retries up to 5 times on `409 Conflict` username/email collisions [E: coderd/coderdtest/coderdtest.go:974-1007 · createAnotherUserRetry].
- `FakeIDP` translates custom `statusHookError` and `*oauth2.RetrieveError` into HTTP status codes or form-encoded OAuth2 errors via `httpError` [E: coderd/coderdtest/oidctest/idp.go:225-243 · StatusError; coderd/coderdtest/oidctest/idp.go:1760-1786 · httpError].

## Tests

- `authorize_test.go` (129 lines): tests `RecordingAuthorizer` with single/multiple subjects, prepared authorizer, out-of-order assertions, and `AllCalls` [E: coderd/coderdtest/authorize_test.go:15-102 · TestAuthzRecorder].
- `coderdtest_test.go` (52 lines): runs `goleak.VerifyTestMain`, exercises full server + provisioner + template + workspace + agent + GCP/AWS identity smoke flow (`TestNew`), and validates `RandomName` format [E: coderd/coderdtest/coderdtest_test.go:15-52 · TestNew].
- `httpclient_test.go` (86 lines): verifies `NewIsolatedHTTPClient` transport cloning and TLS settings, and `CreateAnotherUser` HTTP client isolation [E: coderd/coderdtest/httpclient_test.go:16-86 · TestNewIsolatedHTTPClient].
- `oidctest/idp_test.go` (150 lines): verifies in-memory `FakeIDP` OIDC exchange, userinfo, token refresh, and issuer mismatch flows [E: coderd/coderdtest/oidctest/idp_test.go:25-150 · TestFakeIDPBasicFlow].
- `swagger_test.go` (99 lines): verifies Swagger documentation completeness for all `coderd` routes, chat model UUID path parameters, and `codersdk` struct field `format` tags [E: coderd/coderdtest/swagger_test.go:18-99 · TestEndpointsDocumented].
- `uuids_test.go` (17 lines): verifies `DeterministicUUIDGenerator` consistency and uniqueness per name [E: coderd/coderdtest/uuids_test.go:11-17 · TestDeterministicUUIDGenerator].

## Features implemented here

- Full-stack `coderd` test server harness with isolated HTTP transports, RBAC call recorder/asserter, dynamic parameter template builder, chat runtime waiter, cloud instance-identity fakers (GCP/AWS/Azure), user pagination/filter test suites, in-memory/live OIDC + external-auth + device-flow Fake IDP, Swagger contract verifier, Prometheus metric assertion helpers, and attribute-preserving test cookie jar [E: coderd/coderdtest/coderdtest.go:214-249 · New; coderd/coderdtest/oidctest/idp.go:453-502 · NewFakeIDP; coderd/coderdtest/swaggerparser.go:182-242 · VerifySwaggerDefinitions].

## Markers

- `// TODO(Emyrk): Implement for refresh token flow as well` on `FakeIDP.pkce` [E: coderd/coderdtest/oidctest/idp.go:173 · FakeIDP].
- `// Todo: add support for Now()` in `FakeIDP.internalOIDCConfig` [E: coderd/coderdtest/oidctest/idp.go:1712 · FakeIDP.internalOIDCConfig].
- Multiple `//nolint:gocritic` (system `dbauthz` contexts), `//nolint:gosec` (test TLS skip-verify, test RSA key, device code `math/rand`, path constant false positives), `//nolint:revive`, and `//nolint:bodyclose` directives [E: coderd/coderdtest/coderdtest.go:345-354 · NewOptions; coderd/coderdtest/coderdtest.go:748-749 · NewIsolatedHTTPClient; coderd/coderdtest/oidctest/idp.go:1395-1396 · FakeIDP.httpHandler; coderd/coderdtest/oidctest/idp.go:1796 · testRSAPrivateKey].

## Findings

1. **Bug: `jobReaperTicker` is stopped immediately when `NewOptions` returns**: `jobReaperTicker := time.NewTicker(...)` is followed by `defer jobReaperTicker.Stop()` inside `NewOptions`, so the ticker stops as soon as `NewOptions` returns and `jobReaper` never receives periodic ticks during a test (should be stopped in `t.Cleanup`) [E: coderd/coderdtest/coderdtest.go:452-456 · NewOptions].
2. **Bug: `FakeIDP` sets JWT `exp` claim in milliseconds (`UnixMilli`) instead of RFC 7519 seconds (`Unix`)**: Both `encodeClaims` and the `/oauth2/token` handler write `exp` using `.UnixMilli()`, producing timestamps roughly 1000x too large (year ~58,000) and masking token-expiry tests that rely on JWT `exp` [E: coderd/coderdtest/oidctest/idp.go:903-905 · FakeIDP.encodeClaims; coderd/coderdtest/oidctest/idp.go:1168-1169 · FakeIDP.httpHandler].
3. **Concurrency/State Bug: `FakeIDP.encodeClaims` mutates caller and shared `defaultIDClaims` maps in place**: `encodeClaims` writes `exp`, `aud`, `iss`, and `email_verified` directly into the `jwt.MapClaims` map returned by `getClaims`; when `WithDefaultIDClaims` is configured, concurrent requests share the same `f.defaultIDClaims` map, risking a concurrent map read/write panic and cross-request claim mutation [E: coderd/coderdtest/oidctest/idp.go:900-925 · FakeIDP.encodeClaims; coderd/coderdtest/oidctest/idp.go:1168-1178 · FakeIDP.httpHandler; coderd/coderdtest/oidctest/idp.go:1740-1749 · FakeIDP.getClaims].
4. **Bug: `createAnotherUserRetry` drops `mutators` on `409 Conflict` retry**: The recursive retry call passes `(t, client, organizationIDs, retries, roles)` without forwarding `mutators...`, silently reverting custom user fields (e.g., `ServiceAccount`, `UserLoginType`, `Name`) if a random username/email collides [E: coderd/coderdtest/coderdtest.go:1001-1006 · createAnotherUserRetry].
5. **Bug: `TestAuthzRecorder/AllCalls` vacuously passes with zero recorded calls**: The subtest never invokes `fuzzAuthz` or `rec.Authorize` before asserting `rec.AllCalls(&sub)`, so `calls` is always empty and `AllCalls` filtering is untested [E: coderd/coderdtest/authorize_test.go:83-101 · TestAuthzRecorder].
6. **Bug/Panic Risks in `oidctest/idp.go`**:
   - In `/oauth2/revoke`, when `!f.revokeTokenGitHubFormat` and `validateMW` fails, `validateMW` already writes `401 Unauthorized` and then line 1262 writes `403 Forbidden` via `httpError` (duplicate `WriteHeader`) [E: coderd/coderdtest/oidctest/idp.go:1211-1216 · FakeIDP.httpHandler; coderd/coderdtest/oidctest/idp.go:1260-1264 · FakeIDP.httpHandler].
   - Calling `/oauth2/revoke` without configuring `WithRevokeTokenRFC` or `WithRevokeTokenGitHub` panics on nil `f.hookRevokeToken()` [E: coderd/coderdtest/oidctest/idp.go:1267 · FakeIDP.httpHandler].
   - `ExternalAuthConfig` lazily initializes `custom.routes = make(...)` inside the HTTP handler without locking (data race under concurrent unknown-route requests), and `httpError` dereferences `oauthErr.Response.StatusCode` without checking `oauthErr.Response != nil` [E: coderd/coderdtest/oidctest/idp.go:1604-1607 · FakeIDP.ExternalAuthConfig; coderd/coderdtest/oidctest/idp.go:1768-1772 · httpError].
7. **Bug/Debt in `coderdtest.go`**:
   - `options.NotificationsEnqueuer == nil` initialization is duplicated at lines 332-334 and 401-403, and `const derpMeshKey = "test-key"` at line 559 duplicates exported `DefaultDERPMeshKey` at line 112 [E: coderd/coderdtest/coderdtest.go:112 · DefaultDERPMeshKey; coderd/coderdtest/coderdtest.go:332-334 · NewOptions; coderd/coderdtest/coderdtest.go:401-403 · NewOptions; coderd/coderdtest/coderdtest.go:559 · NewOptions].
   - `WorkspaceAgentWaiter.WaitFor` and `Wait` ignore the `bool` return of `testutil.Eventually` (unlike `AwaitTemplateVersionJobCompletedWithTimeout` which calls `t.FailNow()`), allowing tests to continue with `nil` resources after timeout, and `RequestExternalAuthCallback` permanently mutates `client.HTTPClient.CheckRedirect` [E: coderd/coderdtest/coderdtest.go:1433-1461 · WorkspaceAgentWaiter.WaitFor; coderd/coderdtest/coderdtest.go:1481-1515 · WorkspaceAgentWaiter.Wait; coderd/coderdtest/coderdtest.go:1579-1582 · RequestExternalAuthCallback].
8. **Bug/Debt in `users.go`, `swaggerparser.go`, `uuids.go`, and `testjar/cookiejar.go`**:
   - `UsersFilter` test case `"DormantUserWithLoginTypeNone"` filters `UserStatusSuspended` instead of `UserStatusDormant`, and `UsersPagination` calls `require.NoError(t, err)` at lines 108 and 120 against a stale `err` from line 37 [E: coderd/coderdtest/users.go:103-120 · UsersPagination; coderd/coderdtest/users.go:604-612 · UsersFilter].
   - `parseSwaggerComment` slices `args[1][1 : len(args[1])-1]` for `@Router` and accesses `args[1]` for `@Param` without length checks (panic on malformed annotations) [E: coderd/coderdtest/swaggerparser.go:109-135 · parseSwaggerComment].
   - `DeterministicUUIDGenerator.ID` uses an unsynchronized map (not concurrency-safe) and generates fresh random UUIDv4s per instance; `testjar.Jar.SetCookies` appends without replacing existing cookies of the same name [E: coderd/coderdtest/uuids.go:19-25 · DeterministicUUIDGenerator.ID; coderd/coderdtest/testjar/cookiejar.go:20-27 · Jar.SetCookies].
9. **SEC (Informational / Test Fixture): Hardcoded RSA-1024 Private Key**: `oidctest/idp.go` embeds a static test-only PKCS#1 RSA private key (`testRSAPrivateKey`, 1024-bit, redacted fingerprint `RSA-PKCS1 MIICXQ...bnI8`, annotated `//nolint:gosec // these are test credentials`) used solely by `FakeIDPKey()` for fast deterministic test signing [E: coderd/coderdtest/oidctest/idp.go:1796-1816 · FakeIDPKey].

## Doc discrepancies

- `coderd/coderdtest/coderdtest.go` comment on `NewWithAPI` warns `"Do not expose the API or wrath shall descend upon thee"`, contradicting the fact that `NewWithAPI` is exported and directly returns `*coderd.API` [E: coderd/coderdtest/coderdtest.go:698-701 · NewWithAPI].
- `coderd/coderdtest/oidctest/idp.go` comment above `WithMutateToken` says `// WithExtra returns extra fields...` instead of `WithMutateToken`, and comment on `UpdateRefreshClaims` claims `"no mutex because it's a sync.Map"` while `refreshIDTokenClaims` is `*syncmap.Map` (mutex-backed generic wrapper) [E: coderd/coderdtest/oidctest/idp.go:302-304 · WithMutateToken; coderd/coderdtest/oidctest/idp.go:1509-1511 · FakeIDP.UpdateRefreshClaims].
- `coderd/coderdtest/oidctest/helper.go` `ForceRefresh` failure message says `"Did you forget to call the returned function from this call?"` even though `ForceRefresh` returns nothing (`void`) and calls `user.User(...)` directly [E: coderd/coderdtest/oidctest/helper.go:103-118 · LoginHelper.ForceRefresh].
- `coderd/coderdtest/users.go` timezone comment states `2023-01-16T00:00:00+12:00 (Asia/Anadyr)` equals `2023-01-18T12:00:00Z` (it is actually `2023-01-15T12:00:00Z`, 3 days earlier) [E: coderd/coderdtest/users.go:151-156 · UsersFilter].

## Completeness

- Total files in module: `22` (`22` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- FULL files read completely (`lines_read == lines`): `22 / 22` (`6,831 / 6,831` lines).

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---:|---:|---|---|---|
| `coderd/coderdtest/authorize.go` | 528 | 528 | SOURCE | FULL | `RBACAsserter`, `RecordingAuthorizer`, `PreparedRecorder`, `FakeAuthorizer`, random RBAC generators, and `FakeAccessControlStore` |
| `coderd/coderdtest/authorize_test.go` | 129 | 129 | TEST | FULL | Unit tests for `RecordingAuthorizer` (`Authorize`, multi-subject, prepared, out-of-order, `AllCalls`) |
| `coderd/coderdtest/chat.go` | 113 | 113 | SOURCE | FULL | Chat test helpers `CreateOpenAICompatChatModel` and `WaitForChatSettled` |
| `coderd/coderdtest/coderdtest.go` | 2016 | 2016 | SOURCE | FULL | Core `coderd` test server/client/provisioner harness, resource builders, waiters, and GCP/AWS/Azure instance-identity fakers |
| `coderd/coderdtest/coderdtest_test.go` | 52 | 52 | TEST | FULL | `TestMain` (`goleak`), end-to-end `TestNew` smoke test, and `TestRandomName` |
| `coderd/coderdtest/database.go` | 28 | 28 | SOURCE | FULL | `MockedDatabaseWithAuthz` wrapping `dbmock.MockStore` with `dbauthz` and strict caching RBAC |
| `coderd/coderdtest/dynamicparameters.go` | 211 | 211 | SOURCE | FULL | `DynamicParameterTemplate` echo builder and fluent `ParameterAsserter` helpers |
| `coderd/coderdtest/httpclient_test.go` | 86 | 86 | TEST | FULL | Tests `NewIsolatedHTTPClient` TLS/transport cloning and `CreateAnotherUser` client isolation |
| `coderd/coderdtest/initflags.go` | 55 | 55 | SOURCE | FULL | Package `init()` capping default `-test.parallel` to `MaxTestParallelism` (`8`) |
| `coderd/coderdtest/oidctest/helper.go` | 167 | 167 | SOURCE | FULL | `LoginHelper` (`Login`, `AttemptLogin`, `ExpireOauthToken`, `ForceRefresh`) and `OAuth2GetCode` |
| `coderd/coderdtest/oidctest/idp.go` | 1816 | 1816 | SOURCE | FULL | Full in-memory/live `FakeIDP` supporting OIDC, PKCE, refresh, userinfo, revocation, external auth, and device flow |
| `coderd/coderdtest/oidctest/idp_test.go` | 150 | 150 | TEST | FULL | Tests `FakeIDP` basic OIDC/refresh flow and issuer-mismatch handling |
| `coderd/coderdtest/promhelp/doc.go` | 9 | 9 | SOURCE | FULL | Package doc warning about separate registry gathers across metric reads |
| `coderd/coderdtest/promhelp/metrics.go` | 93 | 93 | SOURCE | FULL | Prometheus registry dump, text comparison, and label-matched histogram/gauge/counter readers |
| `coderd/coderdtest/stream.go` | 25 | 25 | SOURCE | FULL | `SynchronousStream[R, W]` request/response wrapper around `wsjson.Stream` |
| `coderd/coderdtest/swagger_test.go` | 99 | 99 | TEST | FULL | Validates Swagger coverage of `coderd` routes, chat model path UUIDs, and `codersdk` struct tags |
| `coderd/coderdtest/swaggerparser.go` | 440 | 440 | SOURCE | FULL | AST Swagger comment parser and `chi.Router` annotation verifier (`VerifySwaggerDefinitions`) |
| `coderd/coderdtest/testjar/cookiejar.go` | 33 | 33 | SOURCE | FULL | Minimal `http.CookieJar` preserving full `http.Cookie` attributes per host |
| `coderd/coderdtest/usage.go` | 87 | 87 | SOURCE | FULL | Thread-safe in-memory `UsageInserter` fake recording discrete and deduplicated heartbeat events |
| `coderd/coderdtest/users.go` | 652 | 652 | SOURCE | FULL | Reusable `UsersPagination` and `UsersFilter` table-driven test suites |
| `coderd/coderdtest/uuids.go` | 25 | 25 | SOURCE | FULL | `DeterministicUUIDGenerator` mapping logical test names to stable UUIDs per instance |
| `coderd/coderdtest/uuids_test.go` | 17 | 17 | TEST | FULL | Unit test verifying `DeterministicUUIDGenerator` repeat and distinct name behavior |
