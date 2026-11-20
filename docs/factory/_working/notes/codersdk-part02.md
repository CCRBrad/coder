# A3 Deep Read Dossier: `codersdk` (Shard 2 of 4)

- **Module:** `codersdk` (including subpackages `codersdk/drpcsdk` and `codersdk/healthsdk`)
- **Pinned Source SHA:** `9839406ff7c97859434761d2a356d7b07183502d`
- **Shard Scope:** 44 FULL files (`15,826` lines total; `15,826` lines read)
- **Manifest:** `docs/factory/_working/notes/manifest-codersdk__part02of04.txt`

## 1. Shard Summary

Shard 2 of `codersdk` spans deployment configuration and licensing (`deployment.go`, `licenses.go`, `premiumfunnel.go`), runtime experiment rules (`experimentrules.go`), workspace connection telemetry taxonomy (`disconnect.go`), dRPC transport and panic-recovery server wrappers (`drpcsdk`), deployment health diagnostics (`healthsdk`), authentication and authorization surfaces (`externalauth.go`, `oauth2.go`, `oauth2_validation.go`, `idpsync.go`), core domain clients (`organizations.go`, `groups.go`, `files.go`, `gitsshkey.go`, `initscript.go`, `mcp.go`, `notifications.go`, `inboxnotification.go`, `insights.go`, `parameters.go`, `prebuilds.go`, `presets.go`), shared pagination and validation helpers (`pagination.go`, `name.go`), and AI prompt sanitization (`promptsanitize.go`).

Key architectural themes in this shard:

1. **Centralized Deployment Configuration (`DeploymentValues`)**: `codersdk/deployment.go` defines over 150 server CLI/env/YAML options via `github.com/coder/serpent`, cross-field validation (`DeploymentValues.Validate`), secret redaction (`WithoutSecrets`, `DeploymentOptionsWithoutSecrets`), `__Host-` cookie prefix migration middleware (`HTTPCookieConfig.Middleware`), SSH config option sanitization (`ValidateSSHConfigOptions`), entitlement/addon comparison logic (`Feature.Compare`, `Entitlements.AddFeature`), and experiment registries (`ExperimentsKnown`, `ExperimentsSafe`, `ExperimentsUserScoped`) [E: codersdk/deployment.go:L35-L5884 · DeploymentValues].
2. **OAuth 2.1 / RFC 7591 & 7592 Authorization Server Contracts**: `codersdk/oauth2.go` and `codersdk/oauth2_validation.go` define Coder's OAuth2 provider apps, app secrets, deployment provider settings, RFC 8414 / RFC 9728 metadata, RFC 7591 dynamic client registration (DCR), RFC 7592 client management, RFC 7009 token revocation, RFC 8252 loopback/custom-scheme redirect URI validation, and S256-only PKCE enforcement [E: codersdk/oauth2.go:L17-L771 · OAuth2ProviderApp] [E: codersdk/oauth2_validation.go:L41-L407 · OAuth2ClientRegistrationRequest.Validate].
3. **Subpackages (`drpcsdk`, `healthsdk`)**: `codersdk/drpcsdk` wraps `storj.io/drpc` with panic recovery (`NewServer`), yamux stream multiplexing (`MultiplexedConn`), and in-memory test/local transport (`MemTransportPipe`) [E: codersdk/drpcsdk/server.go:L13-L39 · NewServer] [E: codersdk/drpcsdk/transport.go:L27-L153 · MultiplexedConn]. `codersdk/healthsdk` wraps `/api/v2/debug/health` and `/api/v2/debug/health/settings` and runs local network interface MTU checks (`safeMTU = 1378`) [E: codersdk/healthsdk/healthsdk.go:L19-L281 · HealthClient] [E: codersdk/healthsdk/interfaces.go:L16-L83 · RunInterfacesReport].
4. **AI Governance, MCP, and Prompt Security**: `codersdk/mcp.go` models org-scoped MCP server configs with ACLs, OAuth2 connect/disconnect, tool allow/deny lists, and secret-presence booleans [E: codersdk/mcp.go:L18-L342 · MCPServerConfig]. `codersdk/promptsanitize.go` provides deterministic invisible-Unicode stripping and scroll-padding collapse shared with API consumers like Terraform [E: codersdk/promptsanitize.go:L25-L165 · SanitizePromptText].

## 2. Public Go SDK Client, Types, and API Contracts

### 2.1 Deployment, Licensing, Experiments, and Telemetry (`deployment.go`, `experimentrules.go`, `licenses.go`, `premiumfunnel.go`, `disconnect.go`)

- **HTTP Client Methods on `*Client`:**
  - `GET /api/v2/entitlements` -> `Entitlements` [E: codersdk/deployment.go:L590-L601 · Client.Entitlements]
  - `GET /api/v2/deployment/config` -> `*DeploymentConfig` [E: codersdk/deployment.go:L5341-L5358 · Client.DeploymentConfig]
  - `GET /api/v2/deployment/stats` -> `DeploymentStats` [E: codersdk/deployment.go:L5360-L5373 · Client.DeploymentStats]
  - `GET /api/v2/appearance` -> `AppearanceConfig`; `PUT /api/v2/appearance` (`UpdateAppearanceConfig`) [E: codersdk/deployment.go:L5406-L5429 · Client.Appearance]
  - `GET /api/v2/buildinfo` -> `BuildInfoResponse` (requires JSON MIME check via `ExpectJSONMime`) [E: codersdk/deployment.go:L5484-L5497 · Client.BuildInfo]
  - `GET /api/v2/experiments` -> `Experiments`; `GET /api/v2/experiments/available` -> `AvailableExperiments` [E: codersdk/deployment.go:L5611-L5641 · Client.Experiments]
  - `GET /api/v2/insights/daus?tz_offset=` -> `*DAUsResponse` (`DeploymentDAUs`, `DeploymentDAUsLocalTZ`) [E: codersdk/deployment.go:L5685-L5706 · Client.DeploymentDAUs]
  - `GET /api/v2/applications/host` -> `AppHostResponse` [E: codersdk/deployment.go:L5719-L5732 · Client.AppHost]
  - `GET /api/v2/deployment/ssh` -> `SSHConfigResponse` [E: codersdk/deployment.go:L5808-L5821 · Client.SSHConfiguration]
  - `POST /api/v2/licenses` (`AddLicenseRequest` -> `License`, `201`), `POST /api/v2/licenses/trial` (`CreateTrialLicenseRequest` -> `License`, `201`), `GET /api/v2/licenses` (`[]License`, uses `ReadBodyAsJSONUseNumber`), `DELETE /api/v2/licenses/{id}` [E: codersdk/licenses.go:L124-L174 · Client.AddLicense]
  - `POST /api/v2/deployment/premium-funnel-events` (`PremiumFunnelEventRequest`, `204`) [E: codersdk/premiumfunnel.go:L110-L120 · Client.ReportPremiumFunnelEvent]
- **HTTP Client Methods on `*ExperimentalClient`:**
  - `GET /api/experimental/experiments/rules` -> `[]ExperimentRuleEntry` [E: codersdk/experimentrules.go:L75-L86 · ExperimentalClient.ExperimentRules]
  - `PUT /api/experimental/experiments/rules/{ex}` (`PutExperimentRuleRequest` with optimistic locking `ExpectedRevision` -> `ExperimentRule`, `409` on conflict) [E: codersdk/experimentrules.go:L90-L101 · ExperimentalClient.PutExperimentRule]
- **Key Domain Helpers & Types:**
  - `Entitlement` (`entitled`, `grace_period`, `not_entitled`), `Addon` (`ai_governance`), `FeatureName` (27 features), `FeatureSet` (`enterprise`, `premium`), `Feature.Compare`, `Feature.Capable`, `Entitlements.AddFeature` [E: codersdk/deployment.go:L35-L588 · Feature.Compare]
  - `HTTPCookieConfig.Middleware` & `Apply` (`__Host-` prefix management for `SessionTokenCookie`) [E: codersdk/deployment.go:L1140-L1233 · HTTPCookieConfig.Middleware]
  - `ParseSSHConfigOption`, `ValidateSSHConfigOption(s)`, `ValidateWorkspaceHostnamePrefix/Suffix`, `SSHConfigResponse.Validate` [E: codersdk/deployment.go:L815-L934,L5792-L5804 · ValidateSSHConfigOption]
  - `NormalizeTemplateBuilderRegistryURL`, `AIBridgeConfig.ValidateActorHeaderNames`, `AIBridgeConfig.EmitsStructuredLogs`, `DeploymentValues.Validate`, `DeploymentValues.WithoutSecrets`, `DeploymentOptionsWithoutSecrets`, `ComputeMaxIdleConns`, `CryptoKey.CanSign/CanVerify` [E: codersdk/deployment.go:L5050-L5338,L5840-L5884 · DeploymentValues.Validate]
  - `DisconnectReason`, `DisconnectInitiator`, `ConnectionDirection`, `ConnectionMethod`, `SlogDisconnectDetail` structured logging enums [E: codersdk/disconnect.go:L8-L228 · DisconnectReason]

### 2.2 OAuth2 Provider, External Auth, and IDP Sync (`oauth2.go`, `oauth2_validation.go`, `externalauth.go`, `idpsync.go`)

- **OAuth2 Provider (`*Client`):**
  - `GET /api/v2/oauth2-provider/apps`, `GET/PUT/DELETE /api/v2/oauth2-provider/apps/{id}`, `POST /api/v2/oauth2-provider/apps` [E: codersdk/oauth2.go:L57-L168 · Client.OAuth2ProviderApps]
  - `GET/POST /api/v2/oauth2-provider/apps/{appID}/secrets`, `DELETE /api/v2/oauth2-provider/apps/{appID}/secrets/{secretID}` [E: codersdk/oauth2.go:L183-L223 · Client.OAuth2ProviderAppSecrets]
  - `GET/PUT /api/v2/oauth2-provider/settings` (`OAuth2ProviderSettings`) [E: codersdk/oauth2.go:L239-L264 · Client.OAuth2ProviderSettings]
  - `POST /oauth2/revoke` (RFC 7009 form-encoded), `DELETE /oauth2/tokens?client_id=` (`204`) [E: codersdk/oauth2.go:L491-L528 · Client.RevokeOAuth2Token]
  - `POST /oauth2/register` (RFC 7591, `201`), `GET/PUT/DELETE /oauth2/clients/{clientID}` (RFC 7592, Bearer registration access token) [E: codersdk/oauth2.go:L686-L747 · Client.PostOAuth2ClientRegistration]
  - Validation API: `ValidateOAuth2ScopeList`, `OAuth2ClientRegistrationRequest.Validate`, `ValidateRedirectURIScheme`, `ValidateRedirectURIShape`, `RedirectURIMatches`, `ValidateRedirectURIs`, `ValidateRedirectURI`, `ValidatePKCECodeChallengeMethod` [E: codersdk/oauth2_validation.go:L31-L363 · ValidateRedirectURI]
- **External Auth (`*Client`):**
  - `GET /api/v2/external-auth` -> `ListUserExternalAuthResponse`
  - `GET/DELETE /api/v2/external-auth/{provider}` -> `ExternalAuth` / `DeleteExternalAuthByIDResponse`
  - `GET/POST /api/v2/external-auth/{provider}/device` -> `ExternalAuthDevice` / `204` [E: codersdk/externalauth.go:L135-L208 · Client.ListExternalAuths]
- **IDP Sync (`*Client`):**
  - Org-scoped groups & roles sync: `GET/PATCH /api/v2/organizations/{orgID}/settings/idpsync/{groups|roles}`, `PATCH .../config`, `PATCH .../mapping` [E: codersdk/idpsync.go:L42-L182 · Client.GroupIDPSyncSettings]
  - Deployment-wide org sync: `GET/PATCH /api/v2/settings/idpsync/organization`, `PATCH .../config`, `PATCH .../mapping` [E: codersdk/idpsync.go:L196-L261 · Client.OrganizationIDPSyncSettings]
  - Discovery helpers: `GET /api/v2/settings/idpsync/available-fields`, `GET /api/v2/organizations/{orgID}/settings/idpsync/available-fields`, `GET .../field-values?claimField=` [E: codersdk/idpsync.go:L263-L321 · Client.GetAvailableIDPSyncFields]

### 2.3 Organizations, Groups, Templates, Parameters, Presets, and Prebuilds (`organizations.go`, `groups.go`, `parameters.go`, `presets.go`, `prebuilds.go`, `pagination.go`)

- **Organizations & Templates (`*Client`):**
  - `GET/POST /api/v2/organizations`, `GET/PATCH/DELETE /api/v2/organizations/{orgID}` [E: codersdk/organizations.go:L272-L355 · Client.Organizations]
  - `GET /api/v2/organizations/default/provisionerdaemons` (`ProvisionerDaemons`), `GET /api/v2/organizations/{orgID}/provisionerdaemons`, `GET /api/v2/organizations/{orgID}/provisionerjobs`, `GET /api/v2/organizations/{orgID}/provisionerjobs/{jobID}` [E: codersdk/organizations.go:L358-L493 · Client.OrganizationProvisionerDaemons]
  - `POST /api/v2/organizations/{orgID}/templateversions`, `GET /api/v2/organizations/{orgID}/templates/{templateName}/versions/{versionName}`, `POST/GET /api/v2/organizations/{orgID}/templates`, `GET /api/v2/organizations/{orgID}/templates/{name}`, `GET /api/v2/templates?q=` [E: codersdk/organizations.go:L513-L668 · Client.CreateTemplateVersion]
  - `POST /api/v2/users/{user}/workspaces` (`CreateUserWorkspace`, deprecated `CreateWorkspace`) [E: codersdk/organizations.go:L673-L695 · Client.CreateUserWorkspace]
- **Groups (`*Client`):**
  - `POST /api/v2/organizations/{orgID}/groups`, `GET /api/v2/groups`, `GET /api/v2/organizations/{orgID}/groups/{name}`, `GET /api/v2/organizations/{orgID}/paginated-groups`, `GET/PATCH/DELETE /api/v2/groups/{group}`, `GET /api/v2/groups/{group}/members` [E: codersdk/groups.go:L97-L296 · Client.CreateGroup]
- **Dynamic Parameters, Presets, Prebuilds:**
  - WebSocket stream `WS /api/v2/templateversions/{version}/dynamic-parameters` returning `*wsjson.Stream[DynamicParametersResponse, DynamicParametersRequest]` [E: codersdk/parameters.go:L179-L194 · Client.TemplateVersionDynamicParameters]
  - `GET /api/v2/templateversions/{id}/presets` -> `[]Preset` [E: codersdk/presets.go:L28-L39 · Client.TemplateVersionPresets]
  - `GET/PUT /api/v2/prebuilds/settings` (`PrebuildsSettings`), constant `PrebuildsSystemUserID` [E: codersdk/prebuilds.go:L13-L50 · Client.GetPrebuildsSettings]
  - `Pagination` struct (`AfterID`, `Limit`, `Offset`) with `asRequestOption()` [E: codersdk/pagination.go:L11-L45 · Pagination]

### 2.4 MCP, Notifications, Insights, Files, Git SSH Keys, Init Script, Name Validation, and Prompt Sanitization

- **MCP (`*Client`):**
  - `MCPEndpoint = "/api/experimental/mcp/http"`
  - `MCPServerOAuth2ConnectURL` -> `{base}/api/v2/organizations/{orgID}/mcp-servers/{id}/oauth2/connect`
  - `DELETE /api/v2/mcp/servers/{id}/oauth2/disconnect` (`MCPServerOAuth2Disconnect`, `MCPServerOAuth2DisconnectWithResponse`)
  - CRUD & ACLs: `GET/POST /api/v2/organizations/{orgID}/mcp-servers`, `GET/PATCH/DELETE /api/v2/organizations/{orgID}/mcp-servers/{id}`, `GET/PATCH .../acl`, `GET .../acl/available` [E: codersdk/mcp.go:L13-L342 · Client.MCPServerConfigs]
- **Notifications & Inbox (`*Client`):**
  - `GET/PUT /api/v2/notifications/settings`, `PUT /api/v2/notifications/templates/{id}/method`, `GET /api/v2/notifications/templates/system`, `GET/PUT /api/v2/users/{userID}/notifications/preferences`, `GET /api/v2/notifications/dispatch-methods`, `POST /api/v2/notifications/test`, `POST /api/v2/notifications/custom`
  - WebPush: `POST/DELETE /api/v2/users/{user}/webpush/subscription`, `POST /api/v2/users/me/webpush/test` [E: codersdk/notifications.go:L45-L335 · Client.GetNotificationsSettings]
  - Inbox: `GET /api/v2/notifications/inbox`, `PUT /api/v2/notifications/inbox/{notifID}/read-status`, `PUT /api/v2/notifications/inbox/mark-all-as-read` [E: codersdk/inboxnotification.go:L72-L135 · Client.ListInboxNotifications]
- **Insights (`*Client`):**
  - `GET /api/v2/insights/user-latency`, `GET /api/v2/insights/user-activity`, `GET /api/v2/insights/templates`, `GET /api/v2/insights/user-status-counts` [E: codersdk/insights.go:L110-L315 · Client.TemplateInsights]
- **Files, Git SSH Keys, Init Script (`*Client`):**
  - `POST /api/v2/files` (`Upload`), `GET /api/v2/files/{id}?format=` (`Download`, `DownloadWithFormat`) [E: codersdk/files.go:L26-L61 · Client.Upload]
  - `GET/PUT /api/v2/users/{user}/gitsshkey` (`GitSSHKey`, `RegenerateGitSSHKey`) [E: codersdk/gitsshkey.go:L24-L53 · Client.GitSSHKey]
  - `GET /api/v2/init-script/{os}/{arch}` (`InitScript`) [E: codersdk/initscript.go:L10-L28 · Client.InitScript]
- **Validation & Sanitization:**
  - `UsernameFrom`, `NameValid`, `OAuth2AppNameValid`, `TemplateVersionNameValid`, `DisplayNameValid`, `UserRealNameValid`, `GroupNameValid`, `NormalizeRealUsername` [E: codersdk/name.go:L27-L152 · NameValid]
  - `SanitizePromptText` [E: codersdk/promptsanitize.go:L25-L49 · SanitizePromptText]

### 2.5 Subpackages (`drpcsdk`, `healthsdk`)

- **`codersdk/drpcsdk`:**
  - `NewServer(logger, handler, options) *drpcserver.Server` (recovers handler panics, logs stack, returns generic `drpc.InternalError`) [E: codersdk/drpcsdk/server.go:L13-L39 · NewServer]
  - `MaxMessageSize = 4 << 20`, `YamuxDefaultStreamWindowSize = 256 * 1024`, `DefaultDRPCOptions`, `MultiplexedConn(*yamux.Session) drpc.Conn`, `MemTransportPipe() (drpc.Conn, net.Listener)` [E: codersdk/drpcsdk/transport.go:L17-L153 · MultiplexedConn]
- **`codersdk/healthsdk`:**
  - `New(*codersdk.Client) *HealthClient`, `DebugHealth` (`GET /api/v2/debug/health`), `HealthSettings` (`GET /api/v2/debug/health/settings`), `PutHealthSettings` (`PUT /api/v2/debug/health/settings`) [E: codersdk/healthsdk/healthsdk.go:L19-L96 · HealthClient]
  - `HealthcheckReport.Summarize`, `BaseReport.Summarize`, `RunInterfacesReport` [E: codersdk/healthsdk/healthsdk.go:L120-L168 · HealthcheckReport.Summarize] [E: codersdk/healthsdk/interfaces.go:L31-L83 · RunInterfacesReport]

## 3. Dependencies

- **Internal Repo Dependencies (notable SDK coupling to `coderd` internals):**
  - `github.com/coder/coder/v2/buildinfo` (`deployment.go`) [E: codersdk/deployment.go:L28 · DefaultSupportLinks]
  - `github.com/coder/coder/v2/coderd/agentmetrics` (`deployment.go`) [E: codersdk/deployment.go:L29 · DeploymentValues.Options]
  - `github.com/coder/coder/v2/coderd/workspaceapps/appurl` (`deployment.go`) [E: codersdk/deployment.go:L30 · DeploymentValues.Options]
  - `github.com/coder/coder/v2/coderd/tracing` (`drpcsdk/transport.go`) [E: codersdk/drpcsdk/transport.go:L14 · memDRPC.Invoke]
  - `github.com/coder/coder/v2/coderd/healthcheck/health` (`healthsdk/healthsdk.go`, `healthsdk/interfaces.go`) [E: codersdk/healthsdk/healthsdk.go:L14 · HealthcheckReport]
  - `github.com/coder/coder/v2/coderd/util/namesgenerator` (`name.go`) [E: codersdk/name.go:L10 · UsernameFrom]
  - `github.com/coder/coder/v2/coderd/util/slice` (`parameters.go`) [E: codersdk/parameters.go:L10 · PreviewParameter.TemplateVersionParameter]
  - `github.com/coder/coder/v2/codersdk/wsjson` (`parameters.go`) [E: codersdk/parameters.go:L11 · Client.TemplateVersionDynamicParameters]
  - Test-only internal deps: `testutil`, `cryptorand`, and direct file read of `../scripts/rules.go` in `experiments_ruleguard_test.go` [E: codersdk/experiments_ruleguard_test.go:L59 · TestExperimentsUserScopedRuleguard].
- **External Third-Party Dependencies:**
  - `github.com/coder/serpent`, `github.com/coder/websocket`, `cdr.dev/slog/v3`, `github.com/google/uuid`, `github.com/coreos/go-oidc/v3/oidc`, `golang.org/x/xerrors`, `golang.org/x/mod/semver`, `golang.org/x/net/http/httpguts`, `golang.org/x/text/cases`, `golang.org/x/text/language`
  - `storj.io/drpc`, `github.com/hashicorp/yamux`, `github.com/valyala/fasthttp/fasthttputil` (`drpcsdk`)
  - `tailscale.com/derp`, `tailscale.com/net/netcheck`, `tailscale.com/tailcfg`, `tailscale.com/net/interfaces` (`healthsdk`)

## 4. Findings, Bugs, Risks, and Technical Debt

1. **[BUG / HIGH] `Entitlements.AddFeature` bypasses usage-period validation and clearing on first insert**: When `!ok` (feature not yet in `e.Features`), `AddFeature` inserts `add` and returns immediately at lines 566-570, skipping both the mandatory non-zero `UsagePeriod` check for `UsesUsagePeriod()` features and the `add.UsagePeriod = nil` cleanup for non-usage-period features (lines 574-580). A malformed usage-period feature can therefore be inserted as the initial entry [E: codersdk/deployment.go:L565-L588 · Entitlements.AddFeature].
2. **[BUG / MEDIUM] `multiplexedDRPC.NewStream` leaks yamux stream and dRPC conn on error**: When `dConn.NewStream(ctx, rpc, enc)` returns a non-nil error, `multiplexedDRPC.NewStream` returns without closing `dConn` or the underlying `yamux` stream `conn` (unlike `memDRPC.NewStream` at lines 139-143, which explicitly closes both on error) [E: codersdk/drpcsdk/transport.go:L71-L87 · multiplexedDRPC.NewStream].
3. **[SECURITY / MEDIUM] `AIBridgeProxyConfig.UpstreamProxy` can contain embedded credentials but is not marked secret**: Option `aiGatewayProxyUpstreamProxy` documents `Format: http://[user:pass@]host:port or https://[user:pass@]host:port` (line 2272), yet lacks `annotationSecretKey`. Consequently, `DeploymentValues.WithoutSecrets()` and `DeploymentOptionsWithoutSecrets()` do not redact embedded proxy credentials when `/api/v2/deployment/config` is served [E: codersdk/deployment.go:L2270-L2279,L5294-L5338 · DeploymentValues.WithoutSecrets].
4. **[SECURITY / MEDIUM] Unescaped string path interpolation across multiple SDK client methods**: Unlike `Client.CreateUserWorkspace` (which explicitly calls `validateWorkspacePathSegment(user)` to block path/query injection) and `ExperimentalClient.PutExperimentRule` (which uses `url.PathEscape`), numerous methods interpolate caller-supplied strings directly into URL paths via `fmt.Sprintf` without escaping or validation: `ExternalAuthByID`, `ExternalAuthDeviceByID`, `ExternalAuthDeviceExchange`, `UnlinkExternalAuthByID` [E: codersdk/externalauth.go:L135-L193 · Client.ExternalAuthByID]; `GitSSHKey`, `RegenerateGitSSHKey` [E: codersdk/gitsshkey.go:L24-L53 · Client.GitSSHKey]; `GroupByOrgAndName` [E: codersdk/groups.go:L163-L178 · Client.GroupByOrgAndName]; 10 org-scoped IDP sync methods (`orgID`) [E: codersdk/idpsync.go:L42-L321 · Client.GroupIDPSyncSettings]; `UpdateInboxNotificationReadStatus` [E: codersdk/inboxnotification.go:L100-L117 · Client.UpdateInboxNotificationReadStatus]; `InitScript` [E: codersdk/initscript.go:L10-L28 · Client.InitScript]; `PostWebpushSubscription` / `DeleteWebpushSubscription` [E: codersdk/notifications.go:L243-L269 · Client.PostWebpushSubscription]; `Get/Put/DeleteOAuth2ClientConfiguration` [E: codersdk/oauth2.go:L700-L747 · Client.GetOAuth2ClientConfiguration]; `OrganizationByName`, `UpdateOrganization`, `DeleteOrganization`, `TemplateVersionByOrganizationAndName`, `TemplateByName` [E: codersdk/organizations.go:L272-L355,L531-L547,L649-L668 · Client.TemplateByName]; and query value `format` in `DownloadWithFormat` [E: codersdk/files.go:L47-L61 · Client.DownloadWithFormat].
5. **[BUG / MEDIUM] Byte-level UTF-8 truncation and post-truncation trailing whitespace in `NormalizeRealUsername` and `GenerateClientName`**:
   - `NormalizeRealUsername` trims whitespace first, then slices `s[:128]` by byte index, which can split a multi-byte UTF-8 rune mid-sequence and can also expose a trailing space at index 127, causing its output to fail `UserRealNameValid` [E: codersdk/name.go:L146-L152 · NormalizeRealUsername].
   - `OAuth2ClientRegistrationRequest.GenerateClientName` similarly slices `req.ClientName[:maxPrefix]` and `name[:64]` by byte index (corrupting multi-byte UTF-8), and because `ApplyDefaults` populates `ClientName = "Dynamically Registered Client"` when empty, calling `GenerateClientName` after `ApplyDefaults` makes the `ClientURI` and `RedirectURIs` fallback branches unreachable [E: codersdk/oauth2.go:L576-L658 · OAuth2ClientRegistrationRequest.GenerateClientName].
6. **[BUG / LOW-MEDIUM] Tag typo and missing JSON tags on wire DTOs**:
   - `StatsCollectionConfig.UsageStats` has a typo in its struct tag: `tyescript:",notnull"` instead of `typescript:",notnull"`, affecting TypeScript code generation [E: codersdk/deployment.go:L1001-L1003 · StatsCollectionConfig].
   - `Preset` and `PresetParameter` in `presets.go`, `STUNReport` in `healthsdk.go`, `WorkspaceConnectionLatencyMS` in `deployment.go`, and `IDPSyncMapping` / `Patch*IDPSyncMappingRequest` in `idpsync.go` omit `json:` struct tags, causing PascalCase JSON keys instead of the SDK's snake_case convention [E: codersdk/presets.go:L12-L25 · Preset] [E: codersdk/healthsdk/healthsdk.go:L225-L229 · STUNReport] [E: codersdk/deployment.go:L5734-L5737 · WorkspaceConnectionLatencyMS] [E: codersdk/idpsync.go:L14-L19,L91-L94,L165-L168,L244-L247 · IDPSyncMapping].
   - `OrganizationSyncSettings.AssignDefault` uses `json:"organization_assign_default"` while `PatchOrganizationIDPSyncConfigRequest.AssignDefault` uses `json:"assign_default"` [E: codersdk/idpsync.go:L184-L194,L224-L227 · OrganizationSyncSettings].
7. **[BUG / LOW-MEDIUM] Lossy conversions and panic in public SDK helpers**:
   - `Feature.Compare` returns `int(*f.Limit - *b.Limit)` and `int(*f.Actual - *b.Actual)` (`int64` subtraction cast to `int`), risking signed overflow or 32-bit truncation sign flip [E: codersdk/deployment.go:L497-L502,L519-L524 · Feature.Compare].
   - `PreviewParameter.TemplateVersionParameter` only converts `p.Validations[0]` (silently dropping any additional validations) and narrows `int64` `Min`/`Max` to `int32` with `//nolint:gosec` [E: codersdk/parameters.go:L91-L108 · PreviewParameter.TemplateVersionParameter].
   - `InsightsReportInterval.Days()` panics on unrecognized interval values instead of returning an error or zero [E: codersdk/insights.go:L24-L33 · InsightsReportInterval.Days].
8. **[SECURITY / LOW-MEDIUM] Validation gaps and security tradeoffs**:
   - `OAuth2ClientRegistrationRequest.Validate()` omits `ValidateOAuth2ScopeList(req.Scope)` and `OAuth2AppNameValid(req.ClientName)`, and `validateURIField` accepts hostless HTTP(S) URLs such as `http:///foo` (since `url.URL.IsAbs()` only checks non-empty scheme) [E: codersdk/oauth2_validation.go:L41-L106,L366-L391 · OAuth2ClientRegistrationRequest.Validate].
   - `SanitizePromptText` intentionally preserves Unicode Tag characters (`U+E0001` through `U+E007F`) to keep subdivision flag emoji intact; this is an explicit security tradeoff since Unicode Tags are a known LLM invisible-text prompt-injection vector [E: codersdk/promptsanitize.go:L16-L24,L54-L133 · SanitizePromptText].
   - `Client.SSHConfiguration` does not automatically invoke `sshConfig.Validate()`; callers must remember to validate server-supplied SSH directives before writing to local `~/.ssh/config` [E: codersdk/deployment.go:L5792-L5821 · Client.SSHConfiguration].
9. **[TECH DEBT / LOW] Inconsistent HTTP client error/body handling, stale comments, and pending TODOs**:
   - Four methods in `notifications.go` use manual `io.ReadAll` + `json.Unmarshal` instead of `ReadBodyAsJSON` [E: codersdk/notifications.go:L98-L195 · Client.GetSystemNotificationTemplates].
   - `HealthClient.PutHealthSettings` accepts `HealthSettings` (leaving `UpdateHealthSettings` unused) and returns an error on HTTP `204 No Content` (`"health settings not modified"`) [E: codersdk/healthsdk/healthsdk.go:L48-L54,L82-L96 · HealthClient.PutHealthSettings].
   - `UnlinkExternalAuthByID` doc comment falsely states `"This does not revoke the token from the IDP"` despite returning `DeleteExternalAuthByIDResponse{TokenRevoked, TokenRevocationError}` [E: codersdk/externalauth.go:L75-L79,L175-L193 · Client.UnlinkExternalAuthByID].
   - `FeatureSet.Features()` carries TODOs to restore `f.IsAddonFeature()` exclusion for Enterprise/Premium sets (meaning AI Governance addon features are currently granted by base Enterprise/Premium feature sets) [E: codersdk/deployment.go:L350-L378 · FeatureSet.Features].
   - `SessionLifetime` carries a multi-line TODO highlighting undocumented/ambiguous interaction across browser, CLI, OAuth2, and API token lifetimes [E: codersdk/deployment.go:L936-L970 · SessionLifetime].
   - `Addon.Humanize` and `FeatureName.Humanize` call deprecated `strings.Title` even though `golang.org/x/text/cases` is already imported and used by `Experiment.DisplayName` [E: codersdk/deployment.go:L160-L167,L255-L268,L5554-L5558 · FeatureName.Humanize].
   - `deployment.go` reuses `validateCircuitBreakerPercent` (`1..100`) to validate count-based options `CircuitBreakerFailureThreshold` and `CircuitBreakerMaxRequests` [E: codersdk/deployment.go:L2127-L2188 · DeploymentValues.Options].
   - `BenchmarkHTTPCookieConfigMiddleware` allocates `make([]*http.Cookie, 1, len(baseCookies))` before `copy`, copying only 1 of 3 `baseCookies`; `TestFeatureComparison` contains a duplicate `"NotNils"` subtest [E: codersdk/deployment_test.go:L1469-L1485,L2173-L2176 · BenchmarkHTTPCookieConfigMiddleware].
   - `MCPServerOAuth2ConnectURL` is organization-scoped (`/api/v2/organizations/{orgID}/mcp-servers/{id}/oauth2/connect`), whereas `MCPServerOAuth2DisconnectWithResponse` is not (`/api/v2/mcp/servers/{id}/oauth2/disconnect`) [E: codersdk/mcp.go:L18-L54 · Client.MCPServerOAuth2DisconnectWithResponse].

## File by file

| Path | Lines | Lines Read | Category | Policy | Summary |
| --- | ---: | ---: | --- | --- | --- |
| `codersdk/deployment.go` | 5884 | 5884 | SOURCE | FULL | Central server `DeploymentValues` options/validation/secret-stripping, licensing entitlements/addons/feature sets, `__Host-` cookie middleware, SSH config validation, experiment registry, and deployment/appearance/buildinfo/stats/DAU/SSH/crypto-key SDK clients. |
| `codersdk/deployment_internal_test.go` | 60 | 60 | TEST | FULL | Internal unit tests for `removeTrailingVersionInfo` covering release, `-devel`, `-rc`, and `+build` version strings. |
| `codersdk/deployment_registry_test.go` | 118 | 118 | TEST | FULL | Unit tests for `NormalizeTemplateBuilderRegistryURL` and `DeploymentValues.Validate` template builder registry checks, including credential non-echoing and disabled-builder bypass. |
| `codersdk/deployment_test.go` | 2196 | 2196 | TEST | FULL | Comprehensive tests for experiment display names/safe list, option flag/env/YAML configurability, AI budget/actor-header/aibridge compatibility aliases, SSH option validation, `DeploymentValues.Validate`, duration annotations, external auth YAML round-trip, `Feature.Compare`, `FeatureSet` superset, retention/notifications/prebuilds/max-idle-conns, and `HTTPCookieConfig.Middleware` tests/benchmarks. |
| `codersdk/disconnect.go` | 228 | 228 | SOURCE | FULL | Structured disconnect telemetry enums (`DisconnectReason`, `DisconnectInitiator`, `ConnectionDirection`, `ConnectionMethod`) with `Valid`, `Expected`, and `slog.Field` helpers. |
| `codersdk/disconnect_test.go` | 94 | 94 | TEST | FULL | Unit tests verifying `Valid()` and `Expected()` classification across `DisconnectReason`, `DisconnectInitiator`, and `ConnectionMethod`. |
| `codersdk/drpcsdk/server.go` | 39 | 39 | SOURCE | FULL | `NewServer` constructor wrapping `drpc.Handler` with `recoverHandler` to log recovered panics and return a sanitized `drpc.InternalError`. |
| `codersdk/drpcsdk/server_internal_test.go` | 85 | 85 | TEST | FULL | Internal tests for `recoverHandler` verifying panic recovery, log fields (`rpc`, `panic`, `stack`), client error redaction, and normal error pass-through. |
| `codersdk/drpcsdk/server_test.go` | 94 | 94 | TEST | FULL | End-to-end dRPC test over `MemTransportPipe` proving `NewServer` recovers panics without crashing subsequent RPCs or leaking panic values. |
| `codersdk/drpcsdk/transport.go` | 153 | 153 | SOURCE | FULL | dRPC transport defaults (`MaxMessageSize = 4 MiB`, `YamuxDefaultStreamWindowSize`), `MultiplexedConn` over yamux, and `MemTransportPipe` in-memory dRPC conn/listener with tracing wrapper. |
| `codersdk/experimentrules.go` | 101 | 101 | SOURCE | FULL | Runtime experiment rule models (`ExperimentRuleMode`, `ExperimentRule`, `ExperimentRuleEntry`, `PutExperimentRuleRequest`) and `ExperimentalClient` GET/PUT rule methods. |
| `codersdk/experiments_ruleguard_test.go` | 77 | 77 | TEST | FULL | AST and regex drift test ensuring `scripts/rules.go`'s `userScopedExperimentStaticCheck` matches `codersdk.ExperimentsUserScoped`. |
| `codersdk/externalauth.go` | 208 | 208 | SOURCE | FULL | External auth provider enums (`EnhancedExternalAuthProvider`), response/link/device DTOs, and `*Client` methods for listing, querying, device-flow exchange, and unlinking external auth. |
| `codersdk/files.go` | 61 | 61 | SOURCE | FULL | Archive content-type constants, `UploadResponse`, and `*Client` `Upload`, `Download`, and `DownloadWithFormat` methods for `/api/v2/files`. |
| `codersdk/gitsshkey.go` | 53 | 53 | SOURCE | FULL | `GitSSHKey` model and `*Client` `GitSSHKey` / `RegenerateGitSSHKey` methods for `/api/v2/users/{user}/gitsshkey`. |
| `codersdk/groups.go` | 296 | 296 | SOURCE | FULL | Group/paginated-group/member DTOs (`GroupSource`, `Group`, `PaginatedGroup`, `PatchGroupRequest`), `Group.IsEveryone`, and full group CRUD/list/member `*Client` methods. |
| `codersdk/healthsdk/healthsdk.go` | 281 | 281 | SOURCE | FULL | `HealthClient` for `/api/v2/debug/health` and `/settings`, health report models (DERP, AccessURL, Websocket, Database, WorkspaceProxy, ProvisionerDaemons, Netcheck), and `Summarize` formatters. |
| `codersdk/healthsdk/healthsdk_test.go` | 160 | 160 | TEST | FULL | Unit tests for `HealthcheckReport.Summarize` and `BaseReport.Summarize` with/without prefixes and custom docs URLs. |
| `codersdk/healthsdk/interfaces.go` | 83 | 83 | SOURCE | FULL | Local network interface diagnostics (`RunInterfacesReport`, `generateInterfacesReport`) filtering down/link-local interfaces and warning when MTU is below `safeMTU` (1378). |
| `codersdk/healthsdk/interfaces_internal_test.go` | 191 | 191 | TEST | FULL | Internal table tests for `generateInterfacesReport` covering empty, normal, disabled, link-local-only, no-address, and small-MTU tunnel interfaces. |
| `codersdk/idpsync.go` | 321 | 321 | SOURCE | FULL | IDP group, role, and organization sync settings/mapping DTOs (`IDPSyncMapping`, `GroupSyncSettings`, `RoleSyncSettings`, `OrganizationSyncSettings`) and `*Client` GET/PATCH/discovery methods. |
| `codersdk/inboxnotification.go` | 135 | 135 | SOURCE | FULL | Inbox notification fallback icons, DTOs (`InboxNotification`, `ListInboxNotificationsRequest`), query option builder, and `*Client` list/read-status/mark-all-read methods. |
| `codersdk/initscript.go` | 28 | 28 | SOURCE | FULL | `*Client.InitScript` method fetching `/api/v2/init-script/{os}/{arch}` as a plain string. |
| `codersdk/insights.go` | 315 | 315 | SOURCE | FULL | Insights interval/section enums, latency/activity/template/user-status report DTOs, `TemplateInsightsMaxUnregisteredApps`, and four `*Client` `/api/v2/insights/*` query methods. |
| `codersdk/licenses.go` | 174 | 174 | SOURCE | FULL | License warning/error message constants, `AddLicenseRequest`, `CreateTrialLicenseRequest`, `License` JWT claim helpers (`ExpiresAt`, `Trial`, `AllFeaturesClaim`, `FeaturesClaims`), and license CRUD/trial `*Client` methods. |
| `codersdk/licenses_test.go` | 50 | 50 | TEST | FULL | Prefix-disjointness tests guarding frontend `LicenseBanner` matching of AI Governance and Agent Runtime Hours license warning strings. |
| `codersdk/mcp.go` | 342 | 342 | SOURCE | FULL | `MCPEndpoint`, org-scoped `MCPServerConfig` create/update/ACL models, OAuth2 connect URL helper, disconnect methods, and MCP server CRUD/ACL `*Client` methods. |
| `codersdk/name.go` | 152 | 152 | SOURCE | FULL | Name regexes and validators (`UsernameFrom`, `NameValid`, `OAuth2AppNameValid`, `TemplateVersionNameValid`, `DisplayNameValid`, `UserRealNameValid`, `GroupNameValid`, `NormalizeRealUsername`). |
| `codersdk/name_test.go` | 328 | 328 | TEST | FULL | Unit tests covering username, display name, template version name, generated version names, `UsernameFrom`, real name validation/normalization, group name, and OAuth2 app name validators. |
| `codersdk/notifications.go` | 335 | 335 | SOURCE | FULL | Notification settings, templates, user preferences, dispatch methods, WebPush subscription/test, and custom notification validation/dispatch `*Client` methods. |
| `codersdk/oauth2.go` | 771 | 771 | SOURCE | FULL | OAuth 2.1 provider app/secret/settings/RFC 8414/9728/7591/7592/7009 DTOs, enum validators, DCR default/client-type/name helpers, and full `*Client` OAuth2 management methods. |
| `codersdk/oauth2_test.go` | 129 | 129 | TEST | FULL | Unit tests for `OAuth2ClientRegistrationRequest.DetermineClientType` (with/without `ApplyDefaults`) and `RedirectURIMatches` loopback-port semantics. |
| `codersdk/oauth2_validation.go` | 407 | 407 | SOURCE | FULL | RFC 7591/8252/OAuth 2.1 validators for scope lists, DCR requests, redirect URI schemes/shapes/caps/matching, grant/response types, auth methods, S256-only PKCE, and loopback/localhost helpers. |
| `codersdk/oauth2_validation_internal_test.go` | 19 | 19 | TEST | FULL | Internal unit test for `isLoopbackAddress` checking `localhost`, `127.0.0.1`, `::1`, and rejecting non-loopback/bracketed inputs. |
| `codersdk/oauth2_validation_test.go` | 165 | 165 | TEST | FULL | Unit tests for `ValidateRedirectURIShape`, redirect URI count/byte limits, size-before-parse ordering, and `ValidateOAuth2ScopeList` caps. |
| `codersdk/organizations.go` | 695 | 695 | SOURCE | FULL | Organization, member, provisioner daemon/job, template/version, and workspace creation DTOs (`DefaultOrganization`, `ProvisionerTypeValid`, `TemplateFilter`), plus `*Client` organization/provisioner/template/workspace methods. |
| `codersdk/pagination.go` | 45 | 45 | SOURCE | FULL | Shared `Pagination` struct (`AfterID`, `Limit`, `Offset`) and `asRequestOption()` query parameter encoder. |
| `codersdk/pagination_internal_test.go` | 58 | 58 | TEST | FULL | Internal unit test verifying `Pagination.asRequestOption` query encoding for `after_id`, `limit`, and `offset`. |
| `codersdk/parameters.go` | 194 | 194 | SOURCE | FULL | Dynamic parameter preview types (`ParameterFormType`, `OptionType`, `PreviewParameter`, `DynamicParametersRequest/Response`), converter to `TemplateVersionParameter`, and WebSocket stream client `TemplateVersionDynamicParameters`. |
| `codersdk/prebuilds.go` | 50 | 50 | SOURCE | FULL | `PrebuildsSystemUserID` constant, `PrebuildsSettings`, and `*Client` `GetPrebuildsSettings` / `PutPrebuildsSettings` methods. |
| `codersdk/premiumfunnel.go` | 120 | 120 | SOURCE | FULL | `PremiumFunnelSource` and `PremiumFunnelVariant` telemetry enums with `Valid()` checks, `PremiumFunnelEventRequest`, and `*Client.ReportPremiumFunnelEvent`. |
| `codersdk/presets.go` | 39 | 39 | SOURCE | FULL | `Preset` and `PresetParameter` structs and `*Client.TemplateVersionPresets` method for `/api/v2/templateversions/{id}/presets`. |
| `codersdk/promptsanitize.go` | 165 | 165 | SOURCE | FULL | `SanitizePromptText` stripping 29 invisible Unicode codepoints (preserving ZWNJ and flag tag chars), normalizing CRLF/CR, collapsing 3+ blank lines, and trimming whitespace. |
| `codersdk/promptsanitize_test.go` | 327 | 327 | TEST | FULL | Extensive tests for `SanitizePromptText` covering scripts, emoji, steganography, scroll-padding, idempotency, and canonical codepoint list parity with frontend tests. |
