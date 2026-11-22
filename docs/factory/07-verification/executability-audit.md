# Zero-Context Executability Audit
Title: Part D2.2 Five-Task Zero-Context Executability Audit | Pack version: 1 | Generated: 2026-11-22T04:35:00-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [../00-INDEX.md](../00-INDEX.md), [validation-report.txt](validation-report.txt), [claim-audit.md](claim-audit.md)

## Executive Summary & Audit Boundary

This independent adversarial zero-context executability audit simulates an isolated dark-factory coding agent that has never seen the repository before and cannot ask human maintainers clarifying questions. For each of the 5 selected tasks, inspection was strictly confined to:
1. Repository root `AGENTS.md` and proposed root `docs/factory/06-factory/AGENTS.md`
2. The assigned task specification `docs/factory/05-plan/tasks/T-XXXX.md`
3. Only the exact files listed in that task's `## Required reading` section

No other repository files, sibling task specs, or prior audit artifacts were opened or searched. Routine local implementation details that follow existing patterns in the read files are permitted per `AGENTS.md:L7-L12`, whereas missing types/signatures, spec-vs-code contradictions, or required edits outside `## Owns` are counted as blocking defects.

During Round 2 initial inspection, `2` genuine zero-context defects were caught (`1` on `T-0004` regarding unexported `correctCancelError` vs `package rbac_test` in `coderd/rbac/error_test.go`, and `1` on `T-0023` regarding `context.AfterFunc(drainCtx, ...)` vs `drainCtx`'s 5-second grace-period lifecycle in `coderd/aibridged/pool.go`). Both task specs were remediated and re-audited within the identical strict zero-context boundary.

| Task ID | Selection Cohort | Starting State Match | `Owns` Sufficiency | `Required reading` Sufficiency | AC / Test / Verification Clarity | Initial Round 2 Defects | Final Blocking Questions | Verdict |
|---|---|---|---|---|---|---|---|---|
| `T-0001` | First `PH-0` task | PASS | PASS | PASS | PASS | `0` | `0 questions (PASS)` | **PASS** |
| `T-0004` | Selected `exemplar` task | PASS | PASS | PASS | PASS | `1` (remediated & re-verified) | `0 questions (PASS)` | **PASS** |
| `T-0015` | Random draw 1/3 (`seed=20261122`) | PASS | PASS | PASS | PASS | `0` | `0 questions (PASS)` | **PASS** |
| `T-0023` | Random draw 2/3 (`seed=20261122`) | PASS | PASS | PASS | PASS | `1` (remediated & re-verified) | `0 questions (PASS)` | **PASS** |
| `T-0024` | Random draw 3/3 (`seed=20261122`) | PASS | PASS | PASS | PASS | `0` | `0 questions (PASS)` | **PASS** |

**Final Verified Result:** `5 / 5` audited tasks (`100%`) achieve **`0 questions (PASS)`**.

---

## 1. `T-0001` · First `PH-0` Task (`docs/factory/05-plan/tasks/T-0001.md`)

- **Files Read Within Boundary:** `AGENTS.md` (`L1-L96`), `docs/factory/06-factory/AGENTS.md` (`L1-L42`), `docs/factory/05-plan/tasks/T-0001.md` (`L1-L92`), `docs/factory/04-engineering/constitution.md` (`L1-L20`), `scripts/check_architecture.sh` (`L1-L15`).
- **Checklist Verification:**
  1. **Starting state accuracy:** Verified. Root `AGENTS.md` has exactly 96 lines covering task-specific guidance (`L14-L38`), workflow (`L40-L50`), essential commands (`L52-L68`), repository guardrails (`L70-L81`), code/writing style (`L83-L92`), and local config (`L94-L96`). It does not yet reference `docs/factory/04-engineering/constitution.md`, `task/t<NNNN>-<slug>` branch naming, or targeted `go build -tags slim` / package-scoped `go test` commands.
  2. **`Owns` coverage:** Verified. `Owns` lists `AGENTS.md` (`T-0001.md:L41-L42`), which is the sole repository file modified (editing `AGENTS.md` in place preserves the `CLAUDE.md` symlink without touching `CLAUDE.md`), plus self-spec `## Completion report` and optional `inbox.md` per `constitution.md:L6`. `Scope -> Out` (`T-0001.md:L32`) explicitly defers the multi-tenant table allowlist wording update to `T-0009`, preventing conflict between `AGENTS.md:L73` and `docs/factory/06-factory/AGENTS.md:L26`.
  3. **`Required reading` completeness:** Verified. All 12 factory laws (`constitution.md:L6-L20`), proposed root rules/commands (`docs/factory/06-factory/AGENTS.md:L7-L42`), existing root links/guardrails (`AGENTS.md:L1-L96`), and architecture script invocations (`scripts/check_architecture.sh:L12-L13`) are present.
  4. **Acceptance criteria, tests-first, and verification commands:** Verified. Manual count of `AGENTS.md` confirms `AC-2` (`T-0001.md:L54`) is exact: 17 local Markdown links in the guidance table (`AGENTS.md:L20-L36`) plus 5 local Markdown links in prose (`AGENTS.md:L38` has 4 local links and `AGENTS.md:L47` has 1 local link; `AGENTS.md:L85` is external `https://`), totaling 22 local Markdown links. All three verification commands (`./scripts/check_architecture.sh`, `go build -tags slim -o /tmp/coder-t0001 ./cmd/coder && rm -f /tmp/coder-t0001`, `test $(wc -l < AGENTS.md) -le 150`) are runnable and unambiguous.
- **Blocking Questions / Defects:** `0 questions (PASS)`

---

## 2. `T-0004` · Selected Exemplar Task (`docs/factory/05-plan/tasks/T-0004.md`)

- **Files Read Within Boundary:** `AGENTS.md`, `docs/factory/06-factory/AGENTS.md`, `docs/factory/05-plan/tasks/T-0004.md` (`L1-L112`), `docs/factory/04-engineering/constitution.md`, `docs/factory/03-architecture/adr/ADR-0002-dbauthz-decorator-and-regosql-compilation.md` (`L1-L31`), `coderd/rbac/error.go` (`L1-L127`), `coderd/rbac/error_test.go` (`L1-L32`), `coderd/rbac/regosql/compile.go` (`L1-L231`), `coderd/rbac/regosql/compile_test.go` (`L1-L482`), `coderd/rbac/regosql/sqltypes/gen.go` (`L1-L19`), `coderd/rbac/regosql/sqltypes/always_false.go` (`L1-L64`), `coderd/rbac/regosql/sqltypes/member.go` (`L1-L63`), `coderd/rbac/regosql/sqltypes/member_test.go` (`L1-L115`), `coderd/rbac/regosql/sqltypes/string.go` (`L1-L29`), `coderd/rbac/regosql/sqltypes/uuid.go` (`L1-L114`), `coderd/database/dbauthz/dbauthz.go` (`L1-L420`, `L800-L1150`, `L2380-L2430`, `L8170-L8185`), `coderd/database/dbauthz/dbauthz_test.go` (`L1-L350`, `L5200-L5300`, `L8000-L8522`).
- **Checklist Verification:**
  1. **Starting state accuracy:** Verified. `subjectCryptoKeyReader` (`coderd/database/dbauthz/dbauthz.go:L349-L365`) uses role `"keyrotator"` with `policy.WildcardSymbol`; `logNotAuthorizedError` (`dbauthz.go:L83`) and `correctCancelError` (`coderd/rbac/error.go:L123`) both use `||` instead of `&&`; `(*UnauthorizedError).As` (`coderd/rbac/error.go:L108-L113`) returns `true` without assigning `*target`; `convertExpression` (`coderd/rbac/regosql/compile.go:L79-L110`) ignores `e.Negated`, formats nil `err` at `L103`, and has dead `notequals`/`notequal` checks at `L135`; `AstString.SQLString` (`string.go:L18-L20`) and `astUUIDVar` (`uuid.go:L55-L114`) do not escape quotes or validate UUIDs; `compile_test.go:L462` and `member_test.go:L104` contain vacuous `gen.Errors()` checks.
  2. **`Owns` coverage (post-remediation):** Verified. Round 2 initial audit caught that `coderd/rbac/error_test.go:L1` is `package rbac_test` while `correctCancelError` (`coderd/rbac/error.go:L121`) is unexported in `package rbac` and `constitution.md:L9` forbids `//nolint:testpackage`. Remediated `T-0004.md` adds `coderd/rbac/error_internal_test.go` (`L56`) to `Owns` alongside all 9 other edited source and test files (`L54-L63`), matching the repository `*_internal_test.go` convention (`ADR-0002:L31`).
  3. **`Required reading` completeness:** Verified. `ForbiddenWithInternal`, `correctCancelError`, `topdown.Error`, `topdown.CancelErr`, `rbac.NewAuthorizer(prometheus.NewRegistry())` (`dbauthz_test.go:L8217`), `TestCryptoKeys` mock setup (`dbauthz_test.go:L5228-L5269`), `memberOf.SQLString` (`member.go:L40-L59`), `AstString` (`string.go`), and `astUUIDVar` (`uuid.go`) provide every symbol and signature required.
  4. **Acceptance criteria, tests-first, and verification commands:** Verified. `Implementation notes` (`T-0004.md:L71`), `AC-2` (`L75`), and `Tests to write first` (`L79`) cleanly assign `TestUnauthorizedErrorAs_PopulatesTarget` to `coderd/rbac/error_test.go` (`package rbac_test`) and `TestCorrectCancelError_NonCancelTopdown` to `coderd/rbac/error_internal_test.go` (`package rbac`), both executed by `go test -race -count=1 ./coderd/rbac/...` (`L84`).
- **Blocking Questions / Defects:** `0 questions (PASS)`

---

## 3. `T-0015` · Random Draw 1/3 (`docs/factory/05-plan/tasks/T-0015.md`)

- **Files Read Within Boundary:** `AGENTS.md`, `docs/factory/06-factory/AGENTS.md`, `docs/factory/05-plan/tasks/T-0015.md` (`L1-L113`), `docs/factory/04-engineering/constitution.md`, `coderd/awsidentity/awsidentity.go` (`L1-L321`), `coderd/awsidentity/awsidentity_test.go` (`L1-L53`), `coderd/azureidentity/azureidentity.go` (`L1-L800`), `coderd/azureidentity/azureidentity_test.go` (`L1-L281`), `coderd/oauthpki/oidcpki.go` (`L1-L283`), `coderd/oauthpki/okidcpki_test.go` (`L1-L355`), `coderd/apikey/apikey.go` (`L1-L214`), `coderd/apikey/apikey_test.go` (`L1-L253`), `coderd/apikey.go` (`L1-L632`), `coderd/apikey_test.go` (`L1-L938`), `coderd/authlink/authlink.go` (`L1-L141`), `coderd/authlink/authlink_test.go` (`L1-L387`), `coderd/database/dbtime/dbtime.go` (`L1-L30`).
- **Checklist Verification:**
  1. **Starting state accuracy:** Verified across all four subsystems:
     - `coderd/awsidentity/awsidentity.go:L65,L80-L84` mutates caller `certificates` in place and dereferences `regionBlock.Bytes` without a `nil` check.
     - `coderd/azureidentity/azureidentity.go:L36-L39` omits `"caissuers.microsoft.com": true` (even though hardcoded certs at `L631,L676,L721,L766` reference it) and `ParseCertificates` (`L327-L331`) dereferences `block.Bytes` without checking `block == nil`.
     - `coderd/oauthpki/oidcpki.go:L75-L116,L149` returns empty `xerrors.Errorf("")` when `ClientID == ""`, panics on `block.Bytes` when `PemEncodedCert` is empty for non-Microsoft `TokenURL` or malformed in `NewOauth2PKIConfig` / `decodeClientKey`, and unconditionally sets `token.Header["x5t"]`.
     - `coderd/apikey/apikey.go:L71-L76` passes `params.RemoteAddr` (`host:port`) straight to `net.ParseIP`; `coderd/apikey.go:L269-L287,L384,L416-L512` ignores `httpmw.UserParam(r)` on `{keyid}` routes, ignores `GetUsersByIDs` errors at `L384`, ignores `GetAPIKeyByID` errors at `L427-L432`, and uses `dbtime.Now()` instead of `dbtime.Time(api.Clock.Now())` at `L487`.
     - `coderd/authlink/authlink.go:L107-L112` decodes `resp.Body` without `io.LimitReader`.
  2. **`Owns` coverage:** Verified. All 12 source and test files (`awsidentity`, `azureidentity`, `oauthpki/oidcpki.go` + `okidcpki_test.go`, `apikey/apikey.go` + `apikey_test.go`, `coderd/apikey.go` + `apikey_test.go`, `authlink/authlink.go` + `authlink_test.go`) are listed in `Owns` (`T-0015.md:L52-L65`), and `Scope -> Out` (`L33`) explicitly instructs leaving Swagger comments in `coderd/apikey.go` untouched until `T-0029`.
  3. **`Required reading` completeness:** Verified. All struct definitions, `httpmw.UserParam(r)`, `httpapi.Is404Error(err)`, `httpapi.ResourceNotFound(rw)`, `dbtime.Time(...)`, `dbauthz.IsNotAuthorizedError(err)` (specified directly in `Target state` `L25` with package path documented in `docs/factory/06-factory/AGENTS.md:L5,L27`), and test harnesses (`coderdtest`, `oidctest`, `httptest`) are present.
  4. **Acceptance criteria, tests-first, and verification commands:** Verified. `AC-1`, `AC-2`, and `AC-3` are concrete, non-contradictory, and directly runnable via the two `go test` verification commands (`T-0015.md:L85-L86`).
- **Blocking Questions / Defects:** `0 questions (PASS)`

---

## 4. `T-0023` · Random Draw 2/3 (`docs/factory/05-plan/tasks/T-0023.md`)

- **Files Read Within Boundary:** `AGENTS.md`, `docs/factory/06-factory/AGENTS.md`, `docs/factory/05-plan/tasks/T-0023.md` (`L1-L107`), `docs/factory/04-engineering/constitution.md`, `aibridge/bridge.go` (`L1-L332`), `aibridge/inflight.go` (`L1-L126`), `aibridge/intercept/responses/base.go` (`L1-L572`), `aibridge/intercept/responses/blocking.go` (`L1-L261`), `aibridge/intercept/responses/streaming.go` (`L1-L318`), `aibridge/intercept/responses/base_internal_test.go` (`L1-L786`), `coderd/aibridged/aibridged.go` (`L1-L515`), `coderd/aibridged/pool.go` (`L1-L357`), `coderd/aibridged/pool_test.go` (`L1-L551`), `coderd/notifications/dispatch/smtp.go` (`L1-L644`), `coderd/notifications/dispatch/smtp_test.go` (`L1-L762`).
- **Checklist Verification:**
  1. **Starting state accuracy:** Verified. `aibridge/intercept/responses/base.go:L496-L519` wraps `resp.Body` in `io.NopCloser(io.TeeReader(...))` without retaining or closing the original `io.ReadCloser`; `coderd/aibridged/pool.go:L131-L357` lacks `OnReject`, leaves stale-version bridges unretired at `L318-L320`, calls `defer p.cache.Wait()` on every `Acquire` at `L262`, derives `providerVersion` from `UnixNano()` at `L205`, and blocks `p.cacheWG.Wait()` unconditionally in `Shutdown` at `L352`; `coderd/notifications/dispatch/smtp.go:L307-L310` mutates `s.cfg.TLS.StartTLS = false` without synchronization.
  2. **`Owns` & `Required reading` coverage:** Verified. All 8 implementation and test files needed (`responses/{base,blocking,streaming,base_internal_test}.go`, `aibridged/{pool,pool_test}.go`, `dispatch/{smtp,smtp_test}.go`) are in `Owns` (`T-0023.md:L50-L59`), and all required types/helpers (`RequestBridge.Shutdown`, `InflightGate`, `ristretto.Config.OnReject`, `quartz.Clock.AfterFunc`, `smtptest`) are in `Required reading`.
  3. **Acceptance criteria, tests-first, and verification commands (post-remediation):** Verified. Round 2 initial audit caught that `drainCtx` in `coderd/aibridged/pool.go:L130,L148,L349-L351` is not canceled immediately on a normal `pool.Shutdown(ctx)` (only after the 5-second `poolShutdownTimeout` or `ctx.Done()`). Remediated `T-0023.md` (`Target state` `L25` and `Implementation notes` `L66`) tracks uncached/rejected bridges in mutex-guarded `p.uncached map[*aibridge.RequestBridge]*quartz.Timer` with `p.clock.AfterFunc(p.options.TTL, ...)` AND stops all pending timers while draining/shutting down remaining uncached bridges (`bridge.Shutdown(shutdownCtx)` with `drainCtx`) inside `pool.Shutdown` after `p.cacheWG.Wait()` + `p.cache.Close()` (including from the background waiter when `Shutdown(ctx)` cancels early), preserving `synctest.Test` (`pool_test.go:L278`), `TestPoolReplaceProvidersDoesNotJoinStaleSingleflight` (`pool_test.go:L170-L248`), `TestPoolShutdownReplaceProviders` (`pool_test.go:L378`), and `AC-2` (`mcpProxy` deterministically closed on `pool.Shutdown` even under a frozen `quartz.NewMock` clock).
- **Blocking Questions / Defects:** `0 questions (PASS)`

---

## 5. `T-0024` · Random Draw 3/3 (`docs/factory/05-plan/tasks/T-0024.md`)

- **Files Read Within Boundary:** `AGENTS.md`, `docs/factory/06-factory/AGENTS.md`, `docs/factory/05-plan/tasks/T-0024.md` (`L1-L99`), `docs/factory/04-engineering/constitution.md`, `docs/factory/03-architecture/contracts/openapi-remediation-patch.yaml` (`L1-L123`), `.claude/docs/OAUTH2.md` (`L1-L152`), `codersdk/oauth2.go` (`L1-L771`), `coderd/httpapi/httpapi.go` (`L1-L607`), `coderd/oauth2provider/registration.go` (`L1-L714`), `coderd/oauth2provider/registration_test.go` (`L1-L950`), `coderd/oauth2provider/tokens.go` (`L1-L925`), `coderd/oauth2provider/tokens_test.go` (`L1-L1575`).
- **Checklist Verification:**
  1. **Starting state accuracy:** Verified. `writeOAuth2RegistrationError` (`coderd/oauth2provider/registration.go:L691-L703`) serializes `map[string]string` via `json.NewEncoder(rw).Encode` without `Cache-Control: no-store` or `Pragma: no-cache`, and `coderd/oauth2provider/tokens.go` omits `Cache-Control: no-store` / `Pragma: no-cache` in `writeRefusal` (`L353-L356`) while writing `codersdk.Response{Message, Detail: err.Error()}` on the two HTTP 500 paths at `L375-L379` and `L497-L501`.
  2. **`Owns` coverage:** Verified. `Owns` (`T-0024.md:L47-L52`) covers `registration.go`, `registration_test.go`, `tokens.go`, and `tokens_test.go`. Neither `coderd/httpapi/httpapi.go` nor `codersdk/oauth2.go` requires edits because `codersdk.OAuth2ErrorCode` is `type OAuth2ErrorCode string` (`codersdk/oauth2.go:L402`) and `httpapi.WriteOAuth2Error` (`coderd/httpapi/httpapi.go:L582-L593`) accepts any `codersdk.OAuth2ErrorCode(errorCode)`.
  3. **`Required reading` completeness:** Verified. `httpapi.WriteOAuth2Error`, `codersdk.OAuth2Error`, `codersdk.OAuth2ErrorCodeServerError`, `writeRefusal`, `sanitizeErrorDescription`/`capErrorDescription`, `dbmock.NewMockStore` (`registration_test.go:L288`), `barrierStore`-style `database.Store` wrapping (`tokens_test.go:L1053`), and `tryTokenRequest` (`tokens_test.go:L1342`, which returns status, `http.Header`, and body) are all visible in `Required reading`.
  4. **Acceptance criteria, tests-first, and verification commands:** Verified. `AC-1`, `AC-2`, and `AC-3` match `openapi-remediation-patch.yaml:L25-L33,L106-L123`, preserve all existing RFC 7591/7592 error codes expected by `registration_test.go`, redact internal DB error details on 500 responses, and verify cleanly via `go test -race -count=1 ./coderd/oauth2provider/...`.
- **Blocking Questions / Defects:** `0 questions (PASS)`
