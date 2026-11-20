# A3 Deep Read: `aibridge` (Shard 1 of 4)

- **Module:** `aibridge`
- **Shard:** `part01of04` (85 FULL files, 15,881 lines read / 15,881 lines total)
- **Pinned Source:** `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d`
- **Scope:** Top-level `aibridge` facade, `RequestBridge` HTTP router and interception processor, `InflightGate` graceful shutdown barrier, `aibridgetest` helpers, `circuitbreaker`, `client`, `config`, `context`, `credential`, `headers`, and `fixtures` (all 59 embedded Anthropic and OpenAI `.txtar` fixtures).

## Shard Summary

`aibridge` implements Coder's AI Gateway HTTP proxy and interception core, mounted by `coderd` under `/api/v2/ai-gateway/<provider>/*` `[E: aibridge/README.md:L1-L26 · README]`. This shard covers the public entrypoints (`api.go`), the main HTTP request bridge (`bridge.go`), admission and drain control (`inflight.go`), per-endpoint-and-model circuit breaking (`circuitbreaker/`), client/session attribution (`client/`), provider configuration validation (`config/`), actor context propagation (`context/`), credential abstraction and masking (`credential/`), outbound header sanitization and Agent Firewall correlation (`headers/`), and the golden `.txtar` fixture corpus (`fixtures/`).

Across all 85 files, the design emphasizes strict fail-closed request boundaries: 32 MiB request body caps, encoded path traversal rejection, WebSocket 501 rejection, fail-closed Agent Firewall UUID/sequence parsing, actor header spoofing removal, provider credential re-injection, and graceful inflight drain with MCP proxy teardown `[E: aibridge/bridge.go:L64-L332 · RequestBridge]`, `[E: aibridge/headers/headers.go:L143-L250 · headers]`, `[E: aibridge/inflight.go:L12-L126 · InflightGate]`. Key architectural risks uncovered in this shard include unbounded per-model `sync.Map` and Prometheus label cardinality driven by client-supplied model names, circuit breaker blindness to transport errors and non-503/504 failures, unsanitized `Cookie` and `Coder-Session-Token` headers in `PrepareClientHeaders`, RFC 9110 `Connection`-nominated hop-by-hop header forwarding, double full-body buffering in `GuessSessionID`, and non-idempotent `InflightGate.Admit` release accounting.

## Architecture

### 1. Public Facade & Recorder Middleware (`api.go`)
- `aibridge/api.go` re-exports provider type constants (`ProviderTypeAnthropic`, `ProviderTypeBedrock`, `ProviderTypeOpenAI`, `ProviderTypeCopilot`), provider constructors (`NewAnthropicProvider`, `NewBedrockProvider`, `NewOpenAIProvider`, `NewCopilotProvider`, `NewDisabledProviderStub`), `AsActor`, `NewMetrics`, and `NewRecorder` `[E: aibridge/api.go:L17-L104 · api]`.
- `NewRecorder` wraps the base database recorder in a fixed middleware stack from outer to inner: `WithLogging` -> `WithValidation` -> caller-supplied custom middleware -> `WithTracing` -> base recorder `[E: aibridge/api.go:L88-L104 · NewRecorder]`.

### 2. RequestBridge Routing & Interception Pipeline (`bridge.go`, `inflight.go`)
- `NewRequestBridge` validates providers, constructs a `ProviderCircuitBreakers` pool, wires bridged routes from `provider.BridgedRoutes()` and passthrough handlers from `provider.PassthroughHandler()` onto an `http.ServeMux`, and wraps the mux in three middleware layers `[E: aibridge/bridge.go:L64-L135 · NewRequestBridge]`:
  1. `inflight.Middleware`: enforces request admission via `InflightGate`, rejecting requests with HTTP 503 (`"AI Gateway is shutting down"`) once shutdown starts and linking request contexts to forced `Close()` cancellation `[E: aibridge/inflight.go:L38-L50 · InflightGate.Middleware]`.
  2. `routing.RejectInvalidForwardPath`: rejects encoded traversal patterns (`%2e%2e`, `..%2F`, double-encoded `%252e%252e`) before routing `[E: aibridge/bridge.go:L131 · NewRequestBridge]`, `[E: aibridge/bridge_test.go:L349-L394 · TestRequestBridgePathTraversalRejected]`.
  3. `http.MaxBytesHandler(mux, routing.MaxRequestBodyBytes)`: caps request bodies at 32 MiB and works with `httpapi.RequestBodyLimitTracker` to emit HTTP 413 `[E: aibridge/bridge.go:L131 · NewRequestBridge]`, `[E: aibridge/bridge_test.go:L472-L547 · TestRequestBridgeBodySizeLimit]`.
- `newInterceptionProcessor` executes bridged endpoints in a strict sequence `[E: aibridge/bridge.go:L138-L299 · newInterceptionProcessor]`:
  1. Rejects WebSocket upgrades with HTTP 501 (`headers.IsWebSocketUpgrade`) `[E: aibridge/bridge.go:L141-L146 · newInterceptionProcessor]`.
  2. Infers client type (`client.GuessClient`) and session ID (`client.GuessSessionID`, which may read and restore `r.Body` for Claude Code) `[E: aibridge/bridge.go:L148-L152 · newInterceptionProcessor]`.
  3. Parses Agent Firewall correlation headers fail-closed (`headers.ExtractAgentFirewallHeaders`), returning HTTP 400 on partial or invalid headers `[E: aibridge/bridge.go:L156-L162 · newInterceptionProcessor]`.
  4. Calls `provider.CreateInterceptor(...)`, mapping `*http.MaxBytesError` to HTTP 413 `[E: aibridge/bridge.go:L164-L176 · newInterceptionProcessor]`.
  5. Requires an authenticated `Actor` via `aibcontext.ActorFromContext`, returning HTTP 500 if absent `[E: aibridge/bridge.go:L178-L185 · newInterceptionProcessor]`.
  6. Attaches OpenTelemetry trace attributes and structured `slog` context, starts `AsyncRecorder` (detached from request cancellation so recordings flush), and executes `interceptor.ProcessRequest` inside `cbs.Execute` `[E: aibridge/bridge.go:L187-L299 · newInterceptionProcessor]`.
  7. Categorizes errors via `interceptionerror.Categorize` and records latency, inflight gauge, and outcome count metrics `[E: aibridge/bridge.go:L259-L298 · newInterceptionProcessor]`.
- `RequestBridge.Shutdown(ctx)` drains admitted requests via `inflight.Shutdown(ctx)`, falls back to `inflight.Close()` on deadline expiration (canceling active request contexts without blocking), and always shuts down `mcpProxy` `[E: aibridge/bridge.go:L307-L332 · RequestBridge.Shutdown]`, `[E: aibridge/bridge_internal_test.go:L18-L87 · TestRequestBridgeShutdown_CancelsBlockedHandler]`.

### 3. Circuit Breaker (`circuitbreaker/`)
- `ProviderCircuitBreakers` maintains per-`endpoint:model` `sony/gobreaker/v2` state machines in a `sync.Map` `[E: aibridge/circuitbreaker/circuitbreaker.go:L37-L122 · ProviderCircuitBreakers]`.
- Default thresholds (`config.DefaultCircuitBreaker`): trips after 5 consecutive failures within a 10s interval, stays open for 30s, allows 3 half-open probe requests `[E: aibridge/config/config.go:L212-L227 · DefaultCircuitBreaker]`.
- `DefaultIsFailure` counts only HTTP 503 and 504 as circuit-breaking failures; HTTP 429 is deliberately excluded to allow API key failover `[E: aibridge/circuitbreaker/circuitbreaker.go:L23-L35 · DefaultIsFailure]`.
- `statusCapturingWriter` wraps `http.ResponseWriter` while preserving `http.Flusher`, `http.Hijacker`, and `Unwrap()` `[E: aibridge/circuitbreaker/circuitbreaker.go:L124-L163 · statusCapturingWriter]`. When open, `Execute` writes HTTP 503 with `Retry-After` and returns `ErrCircuitOpen` `[E: aibridge/circuitbreaker/circuitbreaker.go:L165-L209 · ProviderCircuitBreakers.Execute]`.

### 4. Client & Session Attribution (`client/`)
- `GuessClient(r)` classifies 13 known AI clients (`ClaudeCode`, `Codex`, `OpenCode`, `Goose`, `Aider`, `Cursor`, `Continue`, `Cline`, `Amp`, `Xum` including legacy `mux/`, `Copilot`, `MistralVibe`, `Pi`) plus `Unknown` using `User-Agent`, `originator`, and `x-cursor-client-version` headers `[E: aibridge/client/client.go:L9-L69 · GuessClient]`.
- `GuessSessionID` checks client-specific headers (`X-Claude-Code-Session-Id`, `session_id`, `X-Session-Id`, `X-Conversation-Id`, `X-Amp-Thread-Id`, `X-Cursor-Session-Id`, `X-Coder-Session-Id`, etc.) and falls back to parsing Claude Code's JSON request body `metadata.user_id` (supporting both JSON-encoded `{"session_id":...}` and legacy `_session_(.+)$` format) `[E: aibridge/client/session.go:L18-L121 · GuessSessionID]`.

### 5. Configuration, Context & Credentials (`config/`, `context/`, `credential/`)
- `config.go` defines configuration structs and validation for Anthropic (`Anthropic`, plus embedded `AWSClaudePlatform` with `ClaudePlatformSigningService = "aws-external-anthropic"`), AWS Bedrock (`AWSBedrock` supporting `invoke-model` and `mantle` protocols, optional STS `RoleARN`/`ExternalID`, model resolution), OpenAI (`OpenAI`), Copilot (`Copilot`), and `CircuitBreaker` `[E: aibridge/config/config.go:L15-L227 · config]`.
- `context.go` carries `Actor` (`ID`, `APIKeyID`, `Username`, `Email`) in `context.Context`; `Username` and `Email` are explicitly excluded from interception recordings and used only for optional upstream actor header forwarding `[E: aibridge/context/context.go:L11-L59 · Actor]`.
- `credential.go` models `Kind` (`centralized`, `byok`) and three `Credential` implementations (`BYOK`, `AWSSigV4`, `CentralizedPool`) whose `Hint()` values are constrained to `<= 15` characters for database storage (`"<failover key>"`, `"<aws chain>"`, or masked API keys) `[E: aibridge/credential/credential.go:L12-L138 · Credential]`.

### 6. Header Sanitization & Agent Firewall (`headers/`)
- `PrepareClientHeaders` clones inbound headers and removes hop-by-hop headers, transport headers (`Host`, `Accept-Encoding`, `Content-Length`), auth headers (`Authorization`, `X-Api-Key`), proxy headers (`X-Forwarded-*`, `Forwarded`), Agent Firewall headers, `Anthropic-Workspace-Id`, and any case-insensitive `x-ai-bridge-actor*` keys `[E: aibridge/headers/headers.go:L44-L96,L192-L221 · PrepareClientHeaders]`.
- `BuildUpstreamHeaders` starts from `PrepareClientHeaders`, re-injects the provider SDK's configured auth header (`authHeaderName`), clears configured actor destination headers, and populates them from the authenticated `Actor` (never forwarding `APIKeyID`) `[E: aibridge/headers/headers.go:L109-L130,L223-L250 · BuildUpstreamHeaders]`.
- `ExtractAgentFirewallHeaders` enforces strict all-or-nothing pairing of `X-Coder-Agent-Firewall-Session-Id` (UUID) and `X-Coder-Agent-Firewall-Sequence-Number` (non-negative `int32`) `[E: aibridge/headers/headers.go:L150-L190 · ExtractAgentFirewallHeaders]`.

### 7. Golden Test Fixtures (`fixtures/`)
- `fixtures/fixtures.go` embeds 59 `.txtar` archives via `//go:embed` covering Anthropic (15), OpenAI ChatCompletions (9), OpenAI Responses blocking (16), and OpenAI Responses streaming (19) scenarios: basic completions, prompt caching, reasoning/thinking blocks, parallel built-in tools, `bmcp_` injected MCP tools (with and without preamble, non-zero index, invalid input, tool errors, `max_tokens` truncation), custom tools, web search, conversation/previous_response_id chaining, HTTP errors, and mid-stream SSE errors `[E: aibridge/fixtures/fixtures.go:L1-L277 · fixtures]`.

## Dependencies

### Internal `coder/coder` Packages
- `aibridge/interceptor`, `aibridge/interceptionerror`, `aibridge/mcpproxy`, `aibridge/metrics`, `aibridge/provider`, `aibridge/provider/anthropic`, `aibridge/provider/bedrock`, `aibridge/provider/copilot`, `aibridge/provider/openai`, `aibridge/recorder`, `aibridge/routing` `[E: aibridge/api.go:L6-L15 · imports]`, `[E: aibridge/bridge.go:L16-L31 · imports]`
- `coderd/aibridge` (Agent Firewall header name constants) `[E: aibridge/headers/headers.go:L16 · imports]`
- `coderd/httpapi` (`RequestBodyLimitTracker` in body-limit testing) `[E: aibridge/bridge_test.go:L28 · imports]`
- `testutil` (context timeouts and channel helpers in tests) `[E: aibridge/bridge_test.go:L30 · imports]`, `[E: aibridge/inflight_internal_test.go:L15 · imports]`

### External Go Modules
- `github.com/sony/gobreaker/v2` (circuit breaker state machine) `[E: aibridge/circuitbreaker/circuitbreaker.go:L11 · imports]`
- `github.com/google/uuid` (actor IDs and Agent Firewall UUID validation) `[E: aibridge/context/context.go:L6 · imports]`, `[E: aibridge/headers/headers.go:L11 · imports]`
- `github.com/coder/quartz` (deterministic clock traps for concurrency tests) `[E: aibridge/inflight.go:L9 · imports]`
- `cdr.dev/slog/v3` (structured logging) `[E: aibridge/bridge.go:L10 · imports]`
- `go.opentelemetry.io/otel`, `go.opentelemetry.io/otel/attribute`, `go.opentelemetry.io/otel/trace` (distributed tracing) `[E: aibridge/bridge.go:L12-L14 · imports]`
- `github.com/prometheus/client_golang/prometheus` (metrics registration and test collection) `[E: aibridge/circuitbreaker/circuitbreaker_test.go:L11 · imports]`
- `golang.org/x/net/http/httpguts` (RFC token matching for WebSocket upgrade detection) `[E: aibridge/headers/headers.go:L12 · imports]`
- `golang.org/x/tools/txtar` (parsing embedded `.txtar` test fixtures) `[E: aibridge/fixtures/fixtures.go:L14 · imports]`
- `golang.org/x/xerrors` (wrapped error construction) `[E: aibridge/headers/headers.go:L13 · imports]`

## Findings, Bugs, Risks, and Technical Debt

1. **[HIGH / Security & Reliability] Unbounded circuit-breaker `sync.Map` and Prometheus label cardinality driven by untrusted `model` input** `[E: aibridge/circuitbreaker/circuitbreaker.go:L43,L97-L121 · ProviderCircuitBreakers.Get]`, `[E: aibridge/bridge.go:L192,L265,L281,L287 · newInterceptionProcessor]`:
   `ProviderCircuitBreakers.breakers` stores a new `gobreaker.CircuitBreaker` per `endpoint + ":" + model` key with no size cap or eviction. Because `interceptor.Model()` is parsed from the client's JSON payload, an authenticated caller sending unique synthetic `model` strings causes unbounded memory growth in `sync.Map` and unbounded Prometheus time-series creation across `CircuitBreakerState`, `CircuitBreakerTrips`, `CircuitBreakerRejects`, `InterceptionDuration`, `InterceptionsInflight`, and `InterceptionCount` (which also uses `actorID` as a label).
2. **[HIGH / Security] `PrepareClientHeaders` does not strip `Cookie` or `Coder-Session-Token` headers before upstream forwarding** `[E: aibridge/headers/headers.go:L67-L75,L194-L221 · PrepareClientHeaders]`:
   `authHeaders` only strips `Authorization` and `X-Api-Key`. If a client authenticates to Coder's `/api/v2/ai-gateway/<provider>/*` routes using `Coder-Session-Token` or a `Cookie` header carrying `coder_session_token`, `PrepareClientHeaders` preserves those headers and `BuildUpstreamHeaders` forwards them to third-party LLM providers unless stripped by an upstream `coderd` middleware or provider-specific code.
3. **[HIGH / Reliability] Circuit breaker ignores `handlerErr` and treats unwritten/transport failures as successes** `[E: aibridge/circuitbreaker/circuitbreaker.go:L124-L133,L181-L190 · ProviderCircuitBreakers.Execute]`:
   `statusCapturingWriter` initializes `statusCode: http.StatusOK`, and `cb.Execute` evaluates only `p.isFailure(sw.statusCode)` (defaulting to HTTP 503 and 504). If `interceptor.ProcessRequest` fails with a DNS, TLS, connection-refused, or timeout error before writing HTTP headers (or writes HTTP 500/502) and returns a non-nil `handlerErr`, the breaker sees `statusCode == 200`, returns `nil` to `gobreaker`, and records a success (resetting `ConsecutiveFailures` instead of tripping).
4. **[MEDIUM / Security & HTTP Compliance] `PrepareClientHeaders` omits RFC 9110 `Connection`-nominated hop-by-hop headers and non-canonical key deletion for sensitive headers** `[E: aibridge/headers/headers.go:L48-L57,L194-L221 · PrepareClientHeaders]`:
   `PrepareClientHeaders` removes only a static list of hop-by-hop headers and does not parse and remove custom header names listed inside `Connection: <header-name>` per RFC 9110 Section 7.6.1. Additionally, while actor headers are deleted via raw map key iteration because `http.Header.Del` canonicalizes keys (`L214-L219`), `authHeaders`, `agentFirewallHeaders`, and `HeaderAnthropicWorkspaceID` rely on `prepared.Del(...)` and would be missed if a caller passes a map with non-canonical keys.
5. **[MEDIUM / Concurrency & Shutdown] `InflightGate.Admit` returns a non-idempotent shared `g.release` method value** `[E: aibridge/inflight.go:L54-L76 · InflightGate.Admit]`:
   Calling `release()` twice on a single admission while other requests are in flight decrements another active request's count instead of being a no-op, which can prematurely close `g.drained` during shutdown while handlers are still running. Wrapping the returned callback in a per-admission `sync.Once` eliminates this hazard.
6. **[MEDIUM / Performance & Correctness] Double full-body read and silent body corruption on read error in `GuessSessionID`** `[E: aibridge/client/session.go:L18-L33 · GuessSessionID]`, `[E: aibridge/bridge.go:L148-L151 · newInterceptionProcessor]`:
   When a Claude Code request omits `X-Claude-Code-Session-Id`, `GuessSessionID` reads the entire request body (up to 32 MiB) via `io.ReadAll` and re-wraps it in `io.NopCloser(bytes.NewReader(body))`, only for `CreateInterceptor` to read it a second time, even though `GuessSessionIDFromPayload` already exists. Furthermore, if `io.ReadAll` returns a non-`MaxBytesError` error after partial read, `GuessSessionID` returns `nil` without restoring `r.Body`, leaving a drained body for downstream parsing.
7. **[LOW / Validation] `AWSBedrock.Validate` allows empty `Region` when `BaseURL` is set for `invoke-model` protocol** `[E: aibridge/config/config.go:L153-L171 · AWSBedrock.Validate]`:
   Unlike `AWSClaudePlatform.Validate` (`L52-L60`) and `BedrockProtocolMantle` (`L165-L171`), which always require `Region` for SigV4 signing scope even with a custom `BaseURL`, `BedrockProtocolInvokeModel` skips the `Region` requirement whenever `BaseURL != ""`, risking invalid SigV4 signing scopes at runtime.
8. **[LOW / Maintainability] Hardcoded provider route prefix stripping diverges from `Provider.RoutePrefix()`** `[E: aibridge/bridge.go:L89,L108,L118,L154,L252 · newInterceptionProcessor]`:
   `NewRequestBridge` registers routes using `p.RoutePrefix()`, but `newInterceptionProcessor` strips `fmt.Sprintf("/%s", p.Name())` when computing `endpoint`, creating fragile coupling if a provider's route prefix differs from `/<name>`.
9. **[LOW / Concurrency] `CentralizedPool.currentKey` mutated without synchronization** `[E: aibridge/credential/credential.go:L78-L111 · CentralizedPool]`:
   `NextKey()` writes `c.currentKey` and `Hint()` reads it without a mutex or atomic; correctness depends on an undocumented invariant that each `CentralizedPool` instance is scoped to a single sequential request goroutine.
10. **[LOW / Hygiene & Docs Drift] Duplicate header literals, raw un-normalized firewall UUID, and outdated `README.md`** `[E: aibridge/headers/headers.go:L92-L95,L156-L157,L175-L189 · ExtractAgentFirewallHeaders]`, `[E: aibridge/README.md:L3,L97,L101-L117 · README]`, `[E: aibridge/api.go:L19-L22 · ProviderType]`:
    - `headers.go` hardcodes `agentFirewallHeaders` string literals instead of reusing imported `agplaibridge.HeaderAgentFirewallSessionID` and `HeaderAgentFirewallSequenceNumber`, and returns `&rawSessionID` rather than the canonical `parsed.String()`.
    - `aibridge/README.md` omits the `bedrock` provider and Claude Platform for AWS mode, and documents narrow Copilot passthrough routes whereas `bridge_test.go:L312-L319` verifies catch-all Copilot passthrough.
    - **Security Scan Note (no raw secrets):** No production secrets appear in this shard. `aibridge/credential/credential_test.go:L63` contains the public AWS documentation example access key identifier (`AKIA...EXAMPLE`) strictly as a unit test fixture for SigV4 credential masking.

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
|---|---|---|---|---|---|
| `aibridge/AGENTS.md` | 99 | 99 | AGENT_CONFIG | FULL | Package agent guide covering `RequestBridge`, `Provider`, `Interceptor`, `Recorder`, `MCP Proxy`, `go test ./aibridge/...`, `go generate ./aibridge/mcpmock/`, SSE streaming/goroutine cleanup rules, and commit scopes. |
| `aibridge/README.md` | 117 | 117 | DOCS | FULL | Architecture overview of `coderd` mounting at `/api/v2/ai-gateway/<provider>/*`, 5-step request lifecycle, `bmcp_` MCP tool loop, 11 Prometheus metrics, 6-method `Recorder` interface, 5 DB tables, and bridged/passthrough route table (missing `bedrock`). |
| `aibridge/aibridgetest/aibridgetest.go` | 37 | 37 | SOURCE | FULL | Test helpers `NewAnthropicProvider`, `NewClaudePlatformProvider`, and `NewBedrockProvider` wrapping provider constructors with `require.NoError`. |
| `aibridge/api.go` | 104 | 104 | SOURCE | FULL | Public `aibridge` facade re-exporting provider constants/types/constructors, `AsActor`, `NewMetrics`, and `NewRecorder` middleware pipeline (`WithLogging` -> `WithValidation` -> custom -> `WithTracing` -> base). |
| `aibridge/bridge.go` | 332 | 332 | SOURCE | FULL | Core `RequestBridge` HTTP handler, `NewRequestBridge`, `WithClock`, `newInterceptionProcessor`, `ServeHTTP`, and `Shutdown` integrating inflight gate, traversal filter, 32 MiB body cap, Agent Firewall parsing, circuit breaker, OTel/slog, and async recording. |
| `aibridge/bridge_internal_test.go` | 87 | 87 | TEST | FULL | Exposes `RequestBridge.InflightRequests()` for tests and verifies `Shutdown` cancels blocked handlers on deadline expiry while shutting down `mcpProxy` and returning 503 to new admissions. |
| `aibridge/bridge_test.go` | 634 | 634 | TEST | FULL | Tests admission/shutdown races using quartz `serve_admission` trap, deadline cancellation, `ValidateProviders`, passthrough path joining, encoded traversal rejection, bridged precedence, WebSocket 501, 32 MiB body limit + `RequestBodyLimitTracker`, and disabled provider 503. |
| `aibridge/circuitbreaker/circuitbreaker.go` | 219 | 219 | SOURCE | FULL | Per-`endpoint:model` `gobreaker` pool (`ProviderCircuitBreakers`) in `sync.Map`, `DefaultIsFailure` (503/504 only), `statusCapturingWriter` (with `Flusher`/`Hijacker`/`Unwrap`), `Execute` returning 503 + `Retry-After` on open state, and `StateToGaugeValue`. |
| `aibridge/circuitbreaker/circuitbreaker_test.go` | 211 | 211 | TEST | FULL | Unit tests verifying per-model and per-endpoint isolation, custom `IsFailure`, `OnStateChange` Prometheus metrics updates, `DefaultIsFailure` status table, and `StateToGaugeValue`. |
| `aibridge/client/client.go` | 69 | 69 | SOURCE | FULL | Defines 14 `Type` client constants (including `Unknown`) and `GuessClient(r)` matching `User-Agent`, `originator`, and `x-cursor-client-version`. |
| `aibridge/client/client_test.go` | 145 | 145 | TEST | FULL | Table-driven unit tests for all `GuessClient` patterns including legacy `mux/` mapping to `Xum`. |
| `aibridge/client/session.go` | 121 | 121 | SOURCE | FULL | `GuessSessionID` and `GuessSessionIDFromPayload` extracting per-client session IDs from headers plus JSON body fallback (`metadata.user_id` JSON object or legacy `_session_` regex) for Claude Code. |
| `aibridge/client/session_test.go` | 370 | 370 | TEST | FULL | Tests header extraction, Claude Code body fallback, body restoration, skipping body reads when headers exist, and nil/empty/unreadable bodies. |
| `aibridge/config/config.go` | 227 | 227 | SOURCE | FULL | Configuration structs and validation for `AWSClaudePlatform` (`aws-external-anthropic`), `Anthropic`, `AWSBedrock` (`invoke-model` and `mantle`, STS `RoleARN`/`ExternalID`), `OpenAI`, `Copilot`, and `CircuitBreaker` (`DefaultCircuitBreaker`). |
| `aibridge/config/config_test.go` | 171 | 171 | TEST | FULL | Validation unit tests for `AWSBedrock` (both protocols), `AWSClaudePlatform`, and `ResolvedBaseURL`. |
| `aibridge/context/context.go` | 59 | 59 | SOURCE | FULL | `Actor` struct (`ID`, `APIKeyID`, `Username`, `Email`), `ErrMissingAPIKeyID`, `AsActor`, `ActorFromContext`, `ActorIDFromContext`, and `APIKeyIDFromContext`. |
| `aibridge/context/context_test.go` | 146 | 146 | TEST | FULL | Tests `Actor` copy isolation, `context.WithoutCancel` preservation, and missing/empty ID error behavior. |
| `aibridge/credential/credential.go` | 138 | 138 | SOURCE | FULL | `Kind` (`centralized`/`byok`), 15-char DB-safe hint constants, `Credential` interface, `BYOK`, `AWSSigV4`, `CentralizedPool` failover tracking, and helper functions (`AsBYOK`, `AsCentralizedPool`, `WithCredentialInfo`). |
| `aibridge/credential/credential_test.go` | 144 | 144 | TEST | FULL | Tests all three `Credential` types, key masking, 15-char `credential_hint` constraint, failover transitions, and type conversion helpers. |
| `aibridge/fixtures/README.md` | 25 | 25 | DOCS | FULL | Documents the `LoggingMiddleware` snippet used to capture raw provider request/response fixtures into `.txtar` files. |
| `aibridge/fixtures/anthropic/fallthrough.txtar` | 64 | 64 | SOURCE | FULL | Anthropic fixture for fallthrough request/response capture without tool interception. |
| `aibridge/fixtures/anthropic/haiku_simple.txtar` | 155 | 155 | SOURCE | FULL | Anthropic Claude Haiku simple request with streaming and non-streaming responses. |
| `aibridge/fixtures/anthropic/injected_tool_invalid_input.txtar` | 42 | 42 | SOURCE | FULL | Anthropic fixture testing an injected `bmcp_` tool call with invalid JSON input. |
| `aibridge/fixtures/anthropic/max_tokens_truncated_injected_tool.txtar` | 42 | 42 | SOURCE | FULL | Anthropic fixture where `stop_reason: max_tokens` truncates an injected `bmcp_` tool call. |
| `aibridge/fixtures/anthropic/max_tokens_truncated_tool.txtar` | 49 | 49 | SOURCE | FULL | Anthropic fixture where `stop_reason: max_tokens` truncates a built-in tool call. |
| `aibridge/fixtures/anthropic/max_tokens_truncated_tool_no_block_stop.txtar` | 46 | 46 | SOURCE | FULL | Anthropic fixture where `max_tokens` truncates a streamed tool call without a `content_block_stop` event. |
| `aibridge/fixtures/anthropic/multi_thinking_builtin_tool.txtar` | 152 | 152 | SOURCE | FULL | Anthropic fixture with multiple extended thinking blocks followed by a built-in tool call. |
| `aibridge/fixtures/anthropic/non_stream_error.txtar` | 35 | 35 | SOURCE | FULL | Anthropic non-streaming HTTP error response fixture. |
| `aibridge/fixtures/anthropic/simple.txtar` | 152 | 152 | SOURCE | FULL | Anthropic standard simple text completion fixture (streaming and non-streaming). |
| `aibridge/fixtures/anthropic/simple_bedrock.txtar` | 51 | 51 | SOURCE | FULL | Anthropic-on-Bedrock simple completion fixture. |
| `aibridge/fixtures/anthropic/single_builtin_tool.txtar` | 181 | 181 | SOURCE | FULL | Anthropic fixture with a single client built-in tool call (streaming and non-streaming). |
| `aibridge/fixtures/anthropic/single_builtin_tool_parallel.txtar` | 175 | 175 | SOURCE | FULL | Anthropic fixture with parallel built-in tool calls (streaming and non-streaming). |
| `aibridge/fixtures/anthropic/single_injected_tool.txtar` | 163 | 163 | SOURCE | FULL | Anthropic fixture with a single injected `bmcp_` tool call round-trip and preamble text. |
| `aibridge/fixtures/anthropic/single_injected_tool_no_preamble.txtar` | 42 | 42 | SOURCE | FULL | Anthropic fixture with an injected `bmcp_` tool call emitted immediately with no preamble text. |
| `aibridge/fixtures/anthropic/stream_error.txtar` | 34 | 34 | SOURCE | FULL | Anthropic mid-stream SSE error event fixture. |
| `aibridge/fixtures/fixtures.go` | 277 | 277 | SOURCE | FULL | Embeds all 59 Anthropic and OpenAI `.txtar` fixtures via `go:embed` and exposes `Fixture` parsing/request helpers. |
| `aibridge/fixtures/openai/chatcompletions/fallthrough.txtar` | 524 | 524 | SOURCE | FULL | OpenAI ChatCompletions fallthrough fixture without tool injection. |
| `aibridge/fixtures/openai/chatcompletions/non_stream_error.txtar` | 43 | 43 | SOURCE | FULL | OpenAI ChatCompletions non-streaming HTTP error fixture. |
| `aibridge/fixtures/openai/chatcompletions/simple.txtar` | 537 | 537 | SOURCE | FULL | OpenAI ChatCompletions standard text completion fixture (streaming and non-streaming). |
| `aibridge/fixtures/openai/chatcompletions/single_builtin_tool.txtar` | 102 | 102 | SOURCE | FULL | OpenAI ChatCompletions single built-in tool call fixture. |
| `aibridge/fixtures/openai/chatcompletions/single_injected_tool.txtar` | 296 | 296 | SOURCE | FULL | OpenAI ChatCompletions single injected `bmcp_` tool call fixture (streaming and non-streaming). |
| `aibridge/fixtures/openai/chatcompletions/stream_error.txtar` | 25 | 25 | SOURCE | FULL | OpenAI ChatCompletions mid-stream SSE error fixture. |
| `aibridge/fixtures/openai/chatcompletions/streaming_cumulative_usage_injected_tool.txtar` | 30 | 30 | SOURCE | FULL | OpenAI ChatCompletions streaming fixture verifying cumulative usage accounting across injected tool turns. |
| `aibridge/fixtures/openai/chatcompletions/streaming_injected_tool_no_preamble.txtar` | 73 | 73 | SOURCE | FULL | OpenAI ChatCompletions streaming injected tool fixture with no leading text delta. |
| `aibridge/fixtures/openai/chatcompletions/streaming_injected_tool_nonzero_index.txtar` | 72 | 72 | SOURCE | FULL | OpenAI ChatCompletions streaming injected tool fixture where tool call index is non-zero. |
| `aibridge/fixtures/openai/responses/blocking/cached_input_tokens.txtar` | 82 | 82 | SOURCE | FULL | OpenAI Responses blocking fixture recording cached input token usage metrics. |
| `aibridge/fixtures/openai/responses/blocking/commentary_builtin_tool.txtar` | 139 | 139 | SOURCE | FULL | OpenAI Responses blocking fixture with commentary output and a built-in tool call. |
| `aibridge/fixtures/openai/responses/blocking/conversation.txtar` | 82 | 82 | SOURCE | FULL | OpenAI Responses blocking fixture using stateful `conversation` IDs. |
| `aibridge/fixtures/openai/responses/blocking/custom_tool.txtar` | 93 | 93 | SOURCE | FULL | OpenAI Responses blocking fixture invoking a custom tool (`custom_tool_call`). |
| `aibridge/fixtures/openai/responses/blocking/custom_tool_result.txtar` | 120 | 120 | SOURCE | FULL | OpenAI Responses blocking fixture returning a `custom_tool_call_output` result. |
| `aibridge/fixtures/openai/responses/blocking/http_error.txtar` | 21 | 21 | SOURCE | FULL | OpenAI Responses blocking HTTP error response fixture. |
| `aibridge/fixtures/openai/responses/blocking/multi_reasoning_builtin_tool.txtar` | 142 | 142 | SOURCE | FULL | OpenAI Responses blocking fixture with multiple reasoning items and a built-in tool call. |
| `aibridge/fixtures/openai/responses/blocking/prev_response_id.txtar` | 78 | 78 | SOURCE | FULL | OpenAI Responses blocking fixture chaining turns via `previous_response_id`. |
| `aibridge/fixtures/openai/responses/blocking/simple.txtar` | 77 | 77 | SOURCE | FULL | OpenAI Responses blocking simple text response fixture. |
| `aibridge/fixtures/openai/responses/blocking/single_builtin_tool.txtar` | 132 | 132 | SOURCE | FULL | OpenAI Responses blocking single built-in tool call fixture. |
| `aibridge/fixtures/openai/responses/blocking/single_builtin_tool_parallel.txtar` | 140 | 140 | SOURCE | FULL | OpenAI Responses blocking parallel built-in tool calls fixture. |
| `aibridge/fixtures/openai/responses/blocking/single_injected_tool.txtar` | 1524 | 1524 | SOURCE | FULL | OpenAI Responses blocking injected `bmcp_` tool call round-trip fixture. |
| `aibridge/fixtures/openai/responses/blocking/single_injected_tool_error.txtar` | 1524 | 1524 | SOURCE | FULL | OpenAI Responses blocking injected `bmcp_` tool call returning an execution error. |
| `aibridge/fixtures/openai/responses/blocking/summary_and_commentary_builtin_tool.txtar` | 146 | 146 | SOURCE | FULL | OpenAI Responses blocking fixture with reasoning summary, commentary, and built-in tool call. |
| `aibridge/fixtures/openai/responses/blocking/web_search.txtar` | 114 | 114 | SOURCE | FULL | OpenAI Responses blocking fixture with native `web_search_call` output item. |
| `aibridge/fixtures/openai/responses/blocking/wrong_response_format.txtar` | 39 | 39 | SOURCE | FULL | OpenAI Responses blocking fixture returning an unexpected/malformed JSON payload. |
| `aibridge/fixtures/openai/responses/streaming/builtin_tool.txtar` | 98 | 98 | SOURCE | FULL | OpenAI Responses streaming single built-in tool call fixture. |
| `aibridge/fixtures/openai/responses/streaming/cached_input_tokens.txtar` | 47 | 47 | SOURCE | FULL | OpenAI Responses streaming fixture recording cached input token counts. |
| `aibridge/fixtures/openai/responses/streaming/codex_example.txtar` | 358 | 358 | SOURCE | FULL | OpenAI Responses streaming fixture captured from a real Codex CLI session. |
| `aibridge/fixtures/openai/responses/streaming/commentary_builtin_tool.txtar` | 80 | 80 | SOURCE | FULL | OpenAI Responses streaming fixture with commentary text and built-in tool call. |
| `aibridge/fixtures/openai/responses/streaming/conversation.txtar` | 540 | 540 | SOURCE | FULL | OpenAI Responses streaming fixture using `conversation` IDs ending with a mid-stream `event: error`. |
| `aibridge/fixtures/openai/responses/streaming/custom_tool.txtar` | 54 | 54 | SOURCE | FULL | OpenAI Responses streaming `custom_tool_call` fixture. |
| `aibridge/fixtures/openai/responses/streaming/custom_tool_result.txtar` | 74 | 74 | SOURCE | FULL | OpenAI Responses streaming `custom_tool_call_output` follow-up fixture. |
| `aibridge/fixtures/openai/responses/streaming/http_error.txtar` | 21 | 21 | SOURCE | FULL | OpenAI Responses streaming HTTP error response fixture. |
| `aibridge/fixtures/openai/responses/streaming/multi_reasoning_builtin_tool.txtar` | 94 | 94 | SOURCE | FULL | OpenAI Responses streaming fixture with multiple reasoning items and a built-in tool call. |
| `aibridge/fixtures/openai/responses/streaming/prev_response_id.txtar` | 576 | 576 | SOURCE | FULL | OpenAI Responses streaming fixture chaining turns via `previous_response_id`. |
| `aibridge/fixtures/openai/responses/streaming/simple.txtar` | 83 | 83 | SOURCE | FULL | OpenAI Responses streaming simple text completion fixture. |
| `aibridge/fixtures/openai/responses/streaming/single_builtin_tool_parallel.txtar` | 86 | 86 | SOURCE | FULL | OpenAI Responses streaming parallel built-in tool calls fixture. |
| `aibridge/fixtures/openai/responses/streaming/single_injected_tool.txtar` | 595 | 595 | SOURCE | FULL | OpenAI Responses streaming injected `bmcp_` tool call round-trip fixture. |
| `aibridge/fixtures/openai/responses/streaming/single_injected_tool_error.txtar` | 250 | 250 | SOURCE | FULL | OpenAI Responses streaming injected `bmcp_` tool call error fixture. |
| `aibridge/fixtures/openai/responses/streaming/stream_error.txtar` | 20 | 20 | SOURCE | FULL | OpenAI Responses streaming `event: error` fixture. |
| `aibridge/fixtures/openai/responses/streaming/stream_failure.txtar` | 20 | 20 | SOURCE | FULL | OpenAI Responses streaming `response.failed` SSE event fixture. |
| `aibridge/fixtures/openai/responses/streaming/summary_and_commentary_builtin_tool.txtar` | 94 | 94 | SOURCE | FULL | OpenAI Responses streaming fixture with reasoning summary, commentary, and built-in tool call. |
| `aibridge/fixtures/openai/responses/streaming/web_search.txtar` | 60 | 60 | SOURCE | FULL | OpenAI Responses streaming `web_search_call` fixture. |
| `aibridge/fixtures/openai/responses/streaming/wrong_response_format.txtar` | 21 | 21 | SOURCE | FULL | OpenAI Responses streaming fixture with malformed/unexpected SSE payload. |
| `aibridge/headers/headers.go` | 250 | 250 | SOURCE | FULL | Shared HTTP header constants and helpers: actor headers, bearer token extraction, WebSocket upgrade check, fail-closed Agent Firewall UUID/sequence parsing, `PrepareClientHeaders` sanitization, and `BuildUpstreamHeaders` auth/actor injection. |
| `aibridge/headers/headers_internal_test.go` | 115 | 115 | TEST | FULL | Internal unit tests for `headersFromActor` verifying attribute mapping, nil/empty omission, unknown key rejection, and never forwarding `APIKeyID`. |
| `aibridge/headers/headers_test.go` | 706 | 706 | TEST | FULL | Comprehensive external tests for actor header helpers, `ExtractBearerToken`, `IsWebSocketUpgrade`, `ExtractAgentFirewallHeaders`, `PrepareClientHeaders`, and `BuildUpstreamHeaders` anti-spoofing and immutability. |
| `aibridge/inflight.go` | 126 | 126 | SOURCE | FULL | `InflightGate` mutex-guarded request admission counter, HTTP 503 shutdown middleware, `RequestContext` linking parent/forced-close cancellation, graceful `Shutdown(ctx)` drain, and non-blocking `Close()`. |
| `aibridge/inflight_internal_test.go` | 243 | 243 | TEST | FULL | Unit tests for `InflightGate` middleware (accepted/rejected/panic), admission/double-release logging, `RequestContext` cancellation sources, drain semantics, graceful vs canceled `Shutdown`, and concurrent release/shutdown races. |
