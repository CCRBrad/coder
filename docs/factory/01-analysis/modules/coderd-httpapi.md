# Module Dossier: `coderd-httpapi`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-httpapi`

## Purpose

Provides shared HTTP API primitives for `coderd` and related services: JSON body decoding and `go-playground/validator` validation (`Read`, `ReadLimit`, `Write`), structured HTTP/OAuth2 error responses (`httperror`, `WriteOAuth2Error`), query-parameter batch parsing (`QueryParamParser`), WebSocket liveness supervision (`WSWatcher`, `OneWayWebSocketEventSender`), SSE streaming, open-redirect sanitization (`SafeRedirectPath`), session cookie stripping, chat label validation, and request body limit tracking [E: coderd/httpapi/httpapi.go:34-607 · Write; coderd/httpapi/queryparams.go:23-475 · QueryParamParser; coderd/httpapi/websocket.go:47-139 · WSWatcher].

## Public interface

- `package httpapi`:
  - `var Validate *validator.Validate`, `const DefaultMaxRequestBodyBytes = 4 << 20`, `func Read(...) bool`, `func ReadLimit(...) bool`, `func Write(...)`, `func WriteIndent(...)` [E: coderd/httpapi/httpapi.go:28-319 · ReadLimit].
  - `func Is404Error(err error) bool`, `func IsUnauthorizedError(err error) bool`, `var ResourceNotFoundResponse`, `var ResourceForbiddenResponse`, `func ResourceNotFound(rw)`, `func Forbidden(rw)`, `func InternalServerError(rw, err)`, `func RouteNotFound(rw)` [E: coderd/httpapi/httpapi.go:134-195 · Is404Error].
  - `func WriteOAuth2Error(...)`, `func WriteOAuth2RequestTooLarge(...)` [E: coderd/httpapi/httpapi.go:582-607 · WriteOAuth2Error].
  - `func SetAuthzCheckRecorderHeader(ctx, rw)` (sets `x-authz-checks` truncated to 2,000 bytes in `!slim` builds; no-op in `slim`) [E: coderd/httpapi/authz.go:18-41 · SetAuthzCheckRecorderHeader; coderd/httpapi/authz_slim.go:10-13 · SetAuthzCheckRecorderHeader].
  - `func ValidateChatLabels(labels map[string]string) []codersdk.ValidationError` [E: coderd/httpapi/chatlabels.go:29-78 · ValidateChatLabels].
  - `func StripCoderCookies(header string) string` [E: coderd/httpapi/cookie.go:11-38 · StripCoderCookies].
  - `type Duration time.Duration` (`MarshalJSON`, `UnmarshalJSON`) [E: coderd/httpapi/json.go:17-52 · Duration].
  - `type QueryParamParser struct`, `func NewQueryParamParser()`, `type ValidEnum interface`, `func ParseEnum[T]`, `func ParseCustom[T]`, `func ParseCustomList[T]` [E: coderd/httpapi/queryparams.go:23-412 · QueryParamParser].
  - `func SafeRedirectPath(u string) string` [E: coderd/httpapi/redirect.go:11-31 · SafeRedirectPath].
  - `const XForwardedHostHeader`, `func IsWebsocketUpgrade(r *http.Request) bool` [E: coderd/httpapi/request.go:5-19 · IsWebsocketUpgrade].
  - `type RequestBodyLimitTracker struct`, `func WithRequestBodyLimitTracker(...)`, `func RecordRequestBodyLimit(...)` [E: coderd/httpapi/requestbodylimit.go:17-52 · RecordRequestBodyLimit].
  - `type EventSender`, `func ServerSentEventSender(...)`, `func ServerSentEventSenderWithClock(...)`, `func OneWayWebSocketEventSender(...)`, `func WebsocketCloseSprintf(...)` [E: coderd/httpapi/httpapi.go:325-578 · OneWayWebSocketEventSender].
  - `const HeartbeatInterval = 15 * time.Second`, `type ProbeResult`, `type ProbeRecorder`, `type PingCloser`, `type WSWatcher`, `func NewWSWatcher(...)`, `func (*WSWatcher).Watch(...)`, `func HeartbeatClose(...)` [E: coderd/httpapi/websocket.go:16-139 · WSWatcher].
- `package httpapiconstraints`: `type IsUnauthorizedError interface { IsUnauthorized() bool }` [E: coderd/httpapi/httpapiconstraints/httpapiconstraints.go:8-10 · IsUnauthorizedError].
- `package httperror`: `type Responder interface`, `func IsResponder`, `func NewResponseError`, `func WrapResponseError`, `func StatusCode`, `func WriteResponseError`, `var ErrResourceNotFound`, `func WriteWorkspaceBuildError` [E: coderd/httpapi/httperror/responserror.go:13-91 · WriteResponseError; coderd/httpapi/httperror/wsbuild.go:11-23 · WriteWorkspaceBuildError].

## Internal structure and key flows

1. **JSON request decoding, validation, and body-size tracking (`httpapi.go`, `requestbodylimit.go`)**:
   - `init()` configures a singleton `Validate` using JSON tag names and custom validators (`username`, `organization_name`, `template_name`, `workspace_name`, `oauth2_app_name`, `organization_display_name`, `template_display_name`, `group_display_name`, `template_version_name`, `user_real_name`, `group_name`) delegating to `codersdk.*Valid` [E: coderd/httpapi/httpapi.go:34-129 · init].
   - `Read` delegates to `ReadLimit(..., DefaultMaxRequestBodyBytes, ...)` (`4 MiB`), wraps `r.Body` in `http.MaxBytesReader`, decodes JSON, reports `*http.MaxBytesError` via `RecordRequestBodyLimit(r.Context(), mbe.Limit)` and `413`, and validates with `Validate.Struct(value)` [E: coderd/httpapi/httpapi.go:249-319 · ReadLimit].
   - `Write` starts a tracing span, writes `x-authz-checks` (in `!slim`), sets `Content-Type: application/json; charset=utf-8`, and encodes JSON with HTML escaping enabled (indenting via `WriteIndent` if `flag.Lookup("test.v") != nil`) [E: coderd/httpapi/httpapi.go:204-243 · Write].
2. **Batch query parameter parsing (`queryparams.go`)**:
   - `QueryParamParser` parses typed params (`UInt`, `Int`, `Int64`, `PositiveInt32`, `PositiveInt64`, `NullableBoolean`, `Boolean`, `UUIDorName`, `UUIDorMe`, `UUID`, `UUIDs`, `RedirectURL`, `Time`, `Time3339Nano`, `String`, `Strings`, `JSONStringMap`, `ProvisionerDaemonStatuses`, `Duration`, `ParseCustom`, `ParseCustomList`), tracking `Parsed` keys for `ErrorExcessParams`, enforcing `RequiredNotEmptyParams`, and accumulating `codersdk.ValidationError` entries [E: coderd/httpapi/queryparams.go:23-475 · QueryParamParser].
3. **Streaming & WebSocket liveness (`httpapi.go`, `websocket.go`)**:
   - `OneWayWebSocketEventSender` upgrades the connection, attaches `WSWatcher.Watch`, spawns a writer goroutine (`wsjson.Write` with 10s write timeout) and a reader goroutine that closes the socket with `StatusProtocolError` if the client sends any frame [E: coderd/httpapi/httpapi.go:489-578 · OneWayWebSocketEventSender].
   - `WSWatcher.supervise` pings on `HeartbeatInterval` (`15s`), emits `ProbeResult` (`ok`, `timeout`, `peer_closed`, `canceled`, `error`) to `ProbeRecorder`, and closes the socket with `StatusGoingAway` on any failure [E: coderd/httpapi/websocket.go:80-125 · WSWatcher.supervise].
4. **Sanitization & decoupled error interfaces (`cookie.go`, `redirect.go`, `chatlabels.go`, `httperror/`, `httpapiconstraints/`)**:
   - `StripCoderCookies` removes `coder_session_token`, `oauth_state`, `oauth_redirect`, `coder_path_app_session_token`, `coder_signed_app_token`, and `coder_subdomain_app_session_token*` cookies [E: coderd/httpapi/cookie.go:11-38 · StripCoderCookies].
   - `SafeRedirectPath` parses a URL, rejects errors or non-empty `Opaque` (e.g., `javascript:`, `data:`), strips scheme/host, collapses multiple leading slashes to `/`, and preserves query and `EscapedFragment` [E: coderd/httpapi/redirect.go:11-31 · SafeRedirectPath].
   - `ValidateChatLabels` enforces max 50 labels, max 64-byte keys matching `^[a-zA-Z0-9][a-zA-Z0-9._/-]*$`, and non-empty values up to 256 bytes [E: coderd/httpapi/chatlabels.go:10-78 · ValidateChatLabels].

## Dependencies

- Internal:
  - `coderd/httpmw/loggermw`, `coderd/rbac` (`!slim` only), `coderd/tracing`, `codersdk` [E: coderd/httpapi/authz.go:9 · SetAuthzCheckRecorderHeader; coderd/httpapi/httpapi.go:20-22 · Write; coderd/httpapi/requestbodylimit.go:7 · RecordRequestBodyLimit].
  - Test helpers: `coderd/database`, `coderd/httpmw/loggermw/loggermock`, `testutil` [E: coderd/httpapi/httpapi_test.go:26-29 · TestRecordRequestBodyLimit; coderd/httpapi/queryparams_test.go:14 · TestParseQueryParams].
- External:
  - `github.com/go-playground/validator/v10`, `github.com/coder/quartz`, `github.com/coder/websocket{,/wsjson}`, `github.com/google/uuid`, `cdr.dev/slog/v3`, `golang.org/x/xerrors` [E: coderd/httpapi/httpapi.go:16-25 · Write; coderd/httpapi/queryparams.go:14-15 · QueryParamParser].
  - Test deps: `github.com/prometheus/client_golang/prometheus`, `github.com/stretchr/testify/{assert,require}`, `go.uber.org/mock/gomock` [E: coderd/httpapi/httpapi_test.go:18-20 · TestRecordRequestBodyLimit; coderd/httpapi/websocket_internal_test.go:10-12 · TestWSWatcher].

## Data

- Context keys: `requestBodyLimitContextKey{}` storing `*RequestBodyLimitTracker` (`exceeded bool`) [E: coderd/httpapi/requestbodylimit.go:17-31 · WithRequestBodyLimitTracker].
- Package-level singleton `Validate *validator.Validate`, static `ResourceNotFoundResponse` and `ResourceForbiddenResponse`, and compiled `labelKeyRegex` [E: coderd/httpapi/httpapi.go:28 · Validate; coderd/httpapi/httpapi.go:162-173 · ResourceForbiddenResponse; coderd/httpapi/chatlabels.go:24 · labelKeyRegex].

## Configuration

- Constants: `DefaultMaxRequestBodyBytes = 4 << 20` (`4 MiB`), `HeartbeatInterval = 15 * time.Second`, `maxHeaderLength = 2000`, `websocketCloseMaxLen = 123`, `maxLabelsPerChat = 50`, `maxLabelKeyLength = 64`, `maxLabelValueLength = 256` [E: coderd/httpapi/httpapi.go:249 · DefaultMaxRequestBodyBytes; coderd/httpapi/httpapi.go:321 · websocketCloseMaxLen; coderd/httpapi/authz.go:18 · maxHeaderLength; coderd/httpapi/websocket.go:16 · HeartbeatInterval; coderd/httpapi/chatlabels.go:13-18 · ValidateChatLabels].
- Build tags: `//go:build !slim` vs `//go:build slim` in `authz.go` / `authz_slim.go` [E: coderd/httpapi/authz.go:1 · SetAuthzCheckRecorderHeader; coderd/httpapi/authz_slim.go:1 · SetAuthzCheckRecorderHeader].

## Side effects

- `SetAuthzCheckRecorderHeader` writes `x-authz-checks` response header in dev/test builds when `rbac.GetAuthzCheckRecorder(ctx)` is present [E: coderd/httpapi/authz.go:22-41 · SetAuthzCheckRecorderHeader].
- `RecordRequestBodyLimit` mutates the request logger fields (`max_request_body_bytes`) and `RequestBodyLimitTracker.exceeded` [E: coderd/httpapi/requestbodylimit.go:45-52 · RecordRequestBodyLimit].
- `ServerSentEventSender`, `OneWayWebSocketEventSender`, and `WSWatcher.Watch` spawn background goroutines tied to request/parent contexts [E: coderd/httpapi/httpapi.go:398-555 · OneWayWebSocketEventSender; coderd/httpapi/websocket.go:73-76 · WSWatcher.Watch].

## Error handling and resilience

- `Is404Error` unifies `IsUnauthorizedError` and `sql.ErrNoRows` so unauthorized lookups do not leak resource existence [E: coderd/httpapi/httpapi.go:134-144 · Is404Error].
- `WriteOAuth2Error` emits RFC 6749 JSON errors and adds `WWW-Authenticate: Basic realm="coder"` for `401` `invalid_client` [E: coderd/httpapi/httpapi.go:582-593 · WriteOAuth2Error].
- `RedirectURL` validates OAuth 2.1 / RFC 8252 loopback redirect URIs and returns `primary` instead of `nil` when `url.Parse` fails so callers do not panic on dereference [E: coderd/httpapi/queryparams.go:225-249 · QueryParamParser.RedirectURL].
- `WSWatcher` distinguishes `ProbeCanceled`, `ProbeTimeout`, and `ProbePeerClosed` (logged at Debug) from `ProbeError` (logged at Error) [E: coderd/httpapi/websocket.go:98-124 · WSWatcher.supervise].

## Tests

- `chatlabels_test.go` (`191` lines): covers `ValidateChatLabels` edge cases and limits [E: coderd/httpapi/chatlabels_test.go:13-191 · TestValidateChatLabels].
- `cookie_test.go` (`43` lines): covers `StripCoderCookies` across all Coder cookie types [E: coderd/httpapi/cookie_test.go:11-43 · TestStripCoderCookies].
- `httpapi_test.go` (`862` lines): tests `InternalServerError`, `Write`, `Read`, `ReadLimit` (`4 MiB` boundary, chunked, nested `MaxBytesReader`, `RecordRequestBodyLimit`), `WebsocketCloseSprintf`, `OneWayWebSocketEventSender`, `ServerSentEventSender`, and `RecordRequestBodyLimit` [E: coderd/httpapi/httpapi_test.go:33-862 · TestRecordRequestBodyLimit].
- `httperror/responserror_test.go` (`34` lines): tests `WrapResponseError` and `StatusCode` [E: coderd/httpapi/httperror/responserror_test.go:15-34 · TestWrapResponseError].
- `json_test.go` (`162` lines): tests `Duration` JSON marshaling/unmarshaling [E: coderd/httpapi/json_test.go:12-162 · TestDuration].
- `queryparams_test.go` (`726` lines): tests `Enum`, `EnumList`, `Time3339Nano`, `UUIDorMe`, `String`, `Boolean`, `NullableBoolean`, `Int`, `PositiveInt32`, `UInt`, `UUIDs`, `JSONStringMap`, `RequiredNotEmpty`, and `RedirectURL` [E: coderd/httpapi/queryparams_test.go:34-726 · TestRedirectURL].
- `redirect_test.go` (`48` lines): tests `SafeRedirectPath` including backslashes, `///`, `//`, `javascript:`, and `data:` [E: coderd/httpapi/redirect_test.go:9-48 · TestSafeRedirectPath].
- `websocket_internal_test.go` (`360` lines): uses `quartz.NewMock` to test `WSWatcher` close, cancel, ping success, Prometheus counter recording, timeout, and error logging [E: coderd/httpapi/websocket_internal_test.go:71-346 · TestWSWatcher].

## Features implemented here

- Standardized API JSON marshaling/validation, `MaxBytesError` 413 telemetry, OAuth2 RFC 6749 error formatting, batch query-param parsing with RFC 8252 redirect validation, SSE/WebSocket streaming with heartbeat liveness supervision, cookie redaction, and open-redirect prevention [E: coderd/httpapi/httpapi.go:204-607 · ReadLimit; coderd/httpapi/queryparams.go:23-475 · QueryParamParser; coderd/httpapi/websocket.go:47-139 · WSWatcher].

## Markers

- `//nolint:bodyclose` on `websocket.Dial` in `websocketPair` [E: coderd/httpapi/websocket_internal_test.go:39-40 · websocketPair].

## Findings

1. **`Write` changes serialization format under `go test` via global `flag.Lookup("test.v")`**: `Write` inspects `flag.Lookup("test.v") != nil` on every HTTP response and switches to indented JSON (`WriteIndent`), causing test wire payloads to differ from production [E: coderd/httpapi/httpapi.go:204-209 · Write].
2. **Error helpers drop request context and tracing/authz headers**: `ResourceNotFound`, `Forbidden`, `InternalServerError`, and `RouteNotFound` invoke `Write(context.Background(), ...)`, discarding request tracing spans and `x-authz-checks` headers [E: coderd/httpapi/httpapi.go:166-195 · ResourceNotFound].
3. **Raw `err.Error()` exposed in HTTP `Detail` responses**: `InternalServerError`, `httperror.WriteResponseError`, and `httperror.WriteWorkspaceBuildError` forward internal `err.Error()` strings directly to API callers; `httperror.WriteResponseError` also panics if passed `nil` [E: coderd/httpapi/httpapi.go:179-189 · InternalServerError; coderd/httpapi/httperror/responserror.go:50-62 · WriteResponseError; coderd/httpapi/httperror/wsbuild.go:11-23 · WriteWorkspaceBuildError].
4. **`IsWebsocketUpgrade` performs case-sensitive `"websocket"` header match**: `v == "websocket"` fails if a client or proxy sends `Upgrade: WebSocket` (RFC 6455 specifies case-insensitive matching) [E: coderd/httpapi/request.go:11-19 · IsWebsocketUpgrade].
5. **`QueryParamParser` treats empty param `?k=` as absent and returns `Valid: true` on duplicate `NullableBoolean`**: `parseQueryParamSet` checks `vals.Get(queryParam) == ""` to return `def`, ignoring explicit empty strings unless `RequiredNotEmpty` is set, and `parseSingle` returns `def, nil` on `len(set) > 1` so `parseNullableQueryParam` marks `Valid: true` on error [E: coderd/httpapi/queryparams.go:414-475 · parseQueryParamSet; coderd/httpapi/queryparams_test.go:266-276 · TestParseQueryParams].
6. **`JSONStringMap` uses `json.NewDecoder` instead of `json.Unmarshal`, and `queryparams_test.go` skips error assertions when `ExpectedErrorContains == ""`**: `json.NewDecoder(strings.NewReader(v)).Decode(&m)` ignores trailing non-whitespace tokens after a valid JSON object; in `queryparams_test.go`, the `"undefined"` test case omits `ExpectedErrorContains`, so `testQueryParams` silently ignores the parse error [E: coderd/httpapi/queryparams.go:302-317 · QueryParamParser.JSONStringMap; coderd/httpapi/queryparams_test.go:511-515 · TestParseQueryParams; coderd/httpapi/queryparams_test.go:579-585 · testQueryParams].
7. **`Time3339Nano` uppercases the entire query string**: Calling `strings.ToUpper` on the full timestamp string mutates any non-numeric timezone/suffix characters instead of normalizing `t`/`z` [E: coderd/httpapi/queryparams.go:256-261 · QueryParamParser.Time3339Nano].
8. **Direct panics on missing `http.Flusher` or `nil` `*WSWatcher`**: `newServerSentEventSender` panics if `rw` does not implement `http.Flusher` [E: coderd/httpapi/httpapi.go:384-387 · newServerSentEventSender], and `WSWatcher.Watch` panics if `w == nil` [E: coderd/httpapi/websocket.go:69-71 · WSWatcher.Watch].
9. **Several exported helpers lack unit tests inside `coderd/httpapi/`**: `ErrorExcessParams`, `Int64`, `PositiveInt64`, `UUIDorName`, `Time`, `Strings`, `ProvisionerDaemonStatuses`, `Duration` (`QueryParamParser`), `WriteOAuth2Error`, `WriteOAuth2RequestTooLarge`, `IsWebsocketUpgrade`, `HeartbeatClose`, `SetAuthzCheckRecorderHeader`, `WriteResponseError`, `WriteWorkspaceBuildError`, and `ErrResourceNotFound` have no unit tests in this module.

## Doc discrepancies

- `coderd/httpapi/httpapi.go:253` doc comment for `Read` states `"It uses go-validator to validate the incoming request body."` whereas the dependency is `github.com/go-playground/validator/v10` (`go-playground/validator`) [E: coderd/httpapi/httpapi.go:16 · Read; coderd/httpapi/httpapi.go:251-253 · Read].
- `coderd/httpapi/httpapi_test.go:611` and `783` subtest names contain typo `"fixed internal of time"` instead of `"fixed interval of time"` [E: coderd/httpapi/httpapi_test.go:611 · TestOneWayWebSocketEventSender; coderd/httpapi/httpapi_test.go:783 · TestServerSentEventSender].

## Completeness

- Total files in module: `23` (`23` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `23 / 23` (`4,099 / 4,099` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/httpapi/authz.go` | SOURCE | FULL | 41 | 41 | `SetAuthzCheckRecorderHeader` (`!slim`) writing truncated `x-authz-checks` |
| `coderd/httpapi/authz_slim.go` | SOURCE | FULL | 13 | 13 | `SetAuthzCheckRecorderHeader` (`slim`) no-op stub |
| `coderd/httpapi/chatlabels.go` | SOURCE | FULL | 78 | 78 | `ValidateChatLabels` enforcing count, key regex, and byte lengths |
| `coderd/httpapi/chatlabels_test.go` | TEST | FULL | 191 | 191 | `TestValidateChatLabels` boundary and invalid key/value tests |
| `coderd/httpapi/cookie.go` | SOURCE | FULL | 38 | 38 | `StripCoderCookies` removing Coder auth/OAuth/app cookies |
| `coderd/httpapi/cookie_test.go` | TEST | FULL | 43 | 43 | `TestStripCoderCookies` across all Coder cookie types |
| `coderd/httpapi/httpapi.go` | SOURCE | FULL | 607 | 607 | `Validate`, `Read`, `ReadLimit`, `Write`, `WriteOAuth2Error`, SSE, one-way WS |
| `coderd/httpapi/httpapi_test.go` | TEST | FULL | 862 | 862 | Tests for errors, JSON `Read`/`ReadLimit`, WS close, SSE, `OneWayWebSocketEventSender` |
| `coderd/httpapi/httpapiconstraints/httpapiconstraints.go` | SOURCE | FULL | 10 | 10 | `IsUnauthorizedError` interface decoupling 404 detection |
| `coderd/httpapi/httperror/doc.go` | SOURCE | FULL | 4 | 4 | Package comment explaining cycle avoidance |
| `coderd/httpapi/httperror/responserror.go` | SOURCE | FULL | 91 | 91 | `Responder`, `NewResponseError`, `WrapResponseError`, `StatusCode`, `WriteResponseError` |
| `coderd/httpapi/httperror/responserror_test.go` | TEST | FULL | 34 | 34 | `TestWrapResponseError` and `TestStatusCode` |
| `coderd/httpapi/httperror/wsbuild.go` | SOURCE | FULL | 23 | 23 | `WriteWorkspaceBuildError` |
| `coderd/httpapi/json.go` | SOURCE | FULL | 52 | 52 | `Duration` string/integer JSON marshaler/unmarshaler |
| `coderd/httpapi/json_test.go` | TEST | FULL | 162 | 162 | `TestDuration` marshal/unmarshal/error cases |
| `coderd/httpapi/queryparams.go` | SOURCE | FULL | 475 | 475 | `QueryParamParser`, `ParseEnum`, `ParseCustom`, `ParseCustomList`, `RedirectURL` |
| `coderd/httpapi/queryparams_test.go` | TEST | FULL | 726 | 726 | `TestParseQueryParams` and `TestRedirectURL` (RFC 8252 / 6749) |
| `coderd/httpapi/redirect.go` | SOURCE | FULL | 31 | 31 | `SafeRedirectPath` open-redirect/XSS sanitizer |
| `coderd/httpapi/redirect_test.go` | TEST | FULL | 48 | 48 | `TestSafeRedirectPath` |
| `coderd/httpapi/request.go` | SOURCE | FULL | 19 | 19 | `XForwardedHostHeader` and `IsWebsocketUpgrade` |
| `coderd/httpapi/requestbodylimit.go` | SOURCE | FULL | 52 | 52 | `RequestBodyLimitTracker`, `WithRequestBodyLimitTracker`, `RecordRequestBodyLimit` |
| `coderd/httpapi/websocket.go` | SOURCE | FULL | 139 | 139 | `WSWatcher`, `ProbeResult`, `HeartbeatClose` |
| `coderd/httpapi/websocket_internal_test.go` | TEST | FULL | 360 | 360 | `TestWSWatcher` with `quartz.NewMock` and Prometheus counter assertions |
