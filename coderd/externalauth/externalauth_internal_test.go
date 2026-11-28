package externalauth

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/oauth2"

	"cdr.dev/slog/v3"
	"cdr.dev/slog/v3/sloggers/slogjson"
	"github.com/coder/coder/v2/coderd/promoauth"
	"github.com/coder/coder/v2/codersdk"
	"github.com/coder/coder/v2/testutil"
)

func TestLogThrottle(t *testing.T) {
	t.Parallel()

	const interval = time.Minute
	var th logThrottle
	start := time.Now()

	suppressed, ok := th.shouldLog(start, interval)
	require.True(t, ok, "the first event should log")
	require.EqualValues(t, 0, suppressed)

	for i := range 3 {
		_, ok := th.shouldLog(start.Add(time.Duration(i+1)*time.Second), interval)
		require.False(t, ok, "events within the interval should be suppressed")
	}
	_, ok = th.shouldLog(start.Add(interval-time.Millisecond), interval)
	require.False(t, ok, "an event just inside the interval should be suppressed")

	suppressed, ok = th.shouldLog(start.Add(interval), interval)
	require.True(t, ok, "the first event after the interval should log")
	require.EqualValues(t, 4, suppressed, "suppressed should count events since the last log")

	suppressed, ok = th.shouldLog(start.Add(2*interval), interval)
	require.True(t, ok)
	require.EqualValues(t, 0, suppressed, "suppressed should reset after each log")

	// Suppress one event, then let more than two intervals elapse.
	_, ok = th.shouldLog(start.Add(2*interval+time.Second), interval)
	require.False(t, ok)
	suppressed, ok = th.shouldLog(start.Add(5*interval), interval)
	require.True(t, ok)
	require.EqualValues(t, 0, suppressed, "counts from a burst that ended more than an interval ago are discarded")
}

func TestLogThrottleConcurrent(t *testing.T) {
	t.Parallel()

	const (
		interval = time.Minute
		events   = 32
	)
	var th logThrottle
	now := time.Now()

	var (
		wg     sync.WaitGroup
		logged atomic.Int64
	)
	for range events {
		wg.Go(func() {
			if _, ok := th.shouldLog(now, interval); ok {
				logged.Add(1)
			}
		})
	}
	wg.Wait()
	require.EqualValues(t, 1, logged.Load(), "exactly one concurrent event should log")

	suppressed, ok := th.shouldLog(now.Add(interval), interval)
	require.True(t, ok)
	require.EqualValues(t, events-1, suppressed, "every other concurrent event should be counted")
}

// TestLogRateLimitedValidationSuppressed verifies the suppressed count
// reaches the emitted log line.
func TestLogRateLimitedValidationSuppressed(t *testing.T) {
	t.Parallel()

	logs := &bytes.Buffer{}
	c := &Config{Logger: slog.Make(slogjson.Sink(logs)).Leveled(slog.LevelDebug)}
	c.rateLimitLogThrottle.lastLog = time.Now().Add(-rateLimitLogInterval - time.Second)
	c.rateLimitLogThrottle.suppressed = 5

	c.logRateLimitedValidation(context.Background(), http.StatusTooManyRequests, "status_code")

	var entry struct {
		Fields struct {
			Suppressed *int64 `json:"suppressed"`
		} `json:"fields"`
	}
	require.NoError(t, json.Unmarshal(logs.Bytes(), &entry))
	require.NotNil(t, entry.Fields.Suppressed, "the log line should carry the suppressed field")
	require.EqualValues(t, 5, *entry.Fields.Suppressed)
}

func TestGitlabDefaults(t *testing.T) {
	t.Parallel()

	// The default cloud setup. Copying this here as hard coded
	// values.
	cloud := func() codersdk.ExternalAuthConfig {
		return codersdk.ExternalAuthConfig{
			Type:                          string(codersdk.EnhancedExternalAuthProviderGitLab),
			ID:                            string(codersdk.EnhancedExternalAuthProviderGitLab),
			AuthURL:                       "https://gitlab.com/oauth/authorize",
			TokenURL:                      "https://gitlab.com/oauth/token",
			ValidateURL:                   "https://gitlab.com/oauth/token/info",
			RevokeURL:                     "https://gitlab.com/oauth/revoke",
			DisplayName:                   "GitLab",
			DisplayIcon:                   "/icon/gitlab.svg",
			Regex:                         `^(https?://)?gitlab\.com(/.*)?$`,
			APIBaseURL:                    "https://gitlab.com/api/v4",
			Scopes:                        []string{"write_repository", "read_api"},
			CodeChallengeMethodsSupported: []string{string(promoauth.PKCEChallengeMethodSha256)},
		}
	}

	tests := []struct {
		name           string
		input          codersdk.ExternalAuthConfig
		expected       codersdk.ExternalAuthConfig
		mutateExpected func(*codersdk.ExternalAuthConfig)
	}{
		// Cloud
		{
			name: "OnlyType",
			input: codersdk.ExternalAuthConfig{
				Type: string(codersdk.EnhancedExternalAuthProviderGitLab),
			},
			expected: cloud(),
		},
		{
			// If someone was to manually configure the gitlab cli.
			name: "CloudByConfig",
			input: codersdk.ExternalAuthConfig{
				Type:    string(codersdk.EnhancedExternalAuthProviderGitLab),
				AuthURL: "https://gitlab.com/oauth/authorize",
			},
			expected: cloud(),
		},
		{
			// Changing some of the defaults of the cloud option
			name: "CloudWithChanges",
			input: codersdk.ExternalAuthConfig{
				Type: string(codersdk.EnhancedExternalAuthProviderGitLab),
				// Adding an extra query param intentionally to break simple
				// string comparisons.
				AuthURL:     "https://gitlab.com/oauth/authorize?foo=bar",
				DisplayName: "custom",
				Regex:       ".*",
			},
			expected: cloud(),
			mutateExpected: func(config *codersdk.ExternalAuthConfig) {
				config.AuthURL = "https://gitlab.com/oauth/authorize?foo=bar"
				config.DisplayName = "custom"
				config.Regex = ".*"
			},
		},
		// Self-hosted
		{
			// Dynamically figures out the Validate, Token, and Regex fields.
			name: "SelfHostedOnlyAuthURL",
			input: codersdk.ExternalAuthConfig{
				Type:    string(codersdk.EnhancedExternalAuthProviderGitLab),
				AuthURL: "https://gitlab.company.org/oauth/authorize?foo=bar",
			},
			expected: cloud(),
			mutateExpected: func(config *codersdk.ExternalAuthConfig) {
				config.AuthURL = "https://gitlab.company.org/oauth/authorize?foo=bar"
				config.ValidateURL = "https://gitlab.company.org/oauth/token/info"
				config.TokenURL = "https://gitlab.company.org/oauth/token"
				config.RevokeURL = "https://gitlab.company.org/oauth/revoke"
				config.Regex = `^(https?://)?gitlab\.company\.org(/.*)?$`
				config.APIBaseURL = "https://gitlab.company.org/api/v4"
			},
		},
		{
			// Strange values
			name: "RandomValues",
			input: codersdk.ExternalAuthConfig{
				Type:                          string(codersdk.EnhancedExternalAuthProviderGitLab),
				AuthURL:                       "https://auth.com/auth",
				ValidateURL:                   "https://validate.com/validate",
				TokenURL:                      "https://token.com/token",
				RevokeURL:                     "https://token.com/revoke",
				Regex:                         "random",
				CodeChallengeMethodsSupported: []string{"random"},
			},
			expected: cloud(),
			mutateExpected: func(config *codersdk.ExternalAuthConfig) {
				config.AuthURL = "https://auth.com/auth"
				config.ValidateURL = "https://validate.com/validate"
				config.TokenURL = "https://token.com/token"
				config.RevokeURL = "https://token.com/revoke"
				config.Regex = `random`
				config.CodeChallengeMethodsSupported = []string{"random"}
				config.APIBaseURL = "https://auth.com/api/v4"
			},
		},
	}
	for _, c := range tests {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			applyDefaultsToConfig(&c.input)
			if c.mutateExpected != nil {
				c.mutateExpected(&c.expected)
			}
			require.Equal(t, c.input, c.expected)
		})
	}
}

func TestIsFailedRefresh(t *testing.T) {
	t.Parallel()

	expiredToken := &oauth2.Token{
		RefreshToken: "refresh-token",
		// isFailedRefresh returns early at the existingToken.Valid()
		// guard if the token is valid. Valid() requires
		// AccessToken != "" AND not expired. This fixture has no
		// AccessToken so Valid() is always false, but we set an
		// expired time as a safety net in case someone later adds
		// an AccessToken field.
		Expiry: time.Now().Add(-time.Hour),
	}

	tests := []struct {
		name     string
		err      error
		expected bool
	}{
		{
			name: "IncorrectClientCredentials_StatusOK",
			err: &oauth2.RetrieveError{
				Response:  &http.Response{StatusCode: http.StatusOK},
				ErrorCode: "incorrect_client_credentials",
			},
			// StatusOK fallthrough also returns true, so this test
			// documents the combined behavior. See the 403-status
			// variant below for error-code-only isolation.
			expected: true,
		},
		{
			// Uses 403 status (excluded from the status code switch)
			// so the only path to true is the error code switch.
			name: "IncorrectClientCredentials_Status403",
			err: &oauth2.RetrieveError{
				Response:  &http.Response{StatusCode: http.StatusForbidden},
				ErrorCode: "incorrect_client_credentials",
			},
			expected: true,
		},
		{
			name: "InvalidClient_Status401",
			err: &oauth2.RetrieveError{
				Response:  &http.Response{StatusCode: http.StatusUnauthorized},
				ErrorCode: "invalid_client",
			},
			// StatusUnauthorized fallthrough also returns true, so
			// this test documents the combined behavior.
			expected: true,
		},
		{
			// Uses 403 status (excluded from the status code switch)
			// so the only path to true is the error code switch.
			name: "InvalidClient_Status403",
			err: &oauth2.RetrieveError{
				Response:  &http.Response{StatusCode: http.StatusForbidden},
				ErrorCode: "invalid_client",
			},
			expected: true,
		},
		{
			name: "UnknownErrorCode_Status403_Transient",
			err: &oauth2.RetrieveError{
				Response:  &http.Response{StatusCode: http.StatusForbidden},
				ErrorCode: "unknown_code",
			},
			// 403 with unknown error code should be transient (safe
			// default: retry rather than destroy the token).
			expected: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			got := isFailedRefresh(expiredToken, tt.err)
			assert.Equal(t, tt.expected, got)
		})
	}
}

func Test_bitbucketServerConfigDefaults(t *testing.T) {
	t.Parallel()

	bbType := string(codersdk.EnhancedExternalAuthProviderBitBucketServer)
	tests := []struct {
		name     string
		config   *codersdk.ExternalAuthConfig
		expected codersdk.ExternalAuthConfig
	}{
		{
			// Very few fields are statically defined for Bitbucket Server.
			name: "EmptyBitbucketServer",
			config: &codersdk.ExternalAuthConfig{
				Type: bbType,
			},
			expected: codersdk.ExternalAuthConfig{
				Type:                          bbType,
				ID:                            bbType,
				DisplayName:                   "Bitbucket Server",
				Scopes:                        []string{"PUBLIC_REPOS", "REPO_READ", "REPO_WRITE"},
				DisplayIcon:                   "/icon/bitbucket.svg",
				CodeChallengeMethodsSupported: []string{string(promoauth.PKCEChallengeMethodNone)},
			},
		},
		{
			// Only the AuthURL is required for defaults to work.
			name: "AuthURL",
			config: &codersdk.ExternalAuthConfig{
				Type:    bbType,
				AuthURL: "https://bitbucket.example.com/login/oauth/authorize",
			},
			expected: codersdk.ExternalAuthConfig{
				Type:                          bbType,
				ID:                            bbType,
				AuthURL:                       "https://bitbucket.example.com/login/oauth/authorize",
				TokenURL:                      "https://bitbucket.example.com/rest/oauth2/latest/token",
				ValidateURL:                   "https://bitbucket.example.com/rest/api/latest/inbox/pull-requests/count",
				Scopes:                        []string{"PUBLIC_REPOS", "REPO_READ", "REPO_WRITE"},
				Regex:                         `^(https?://)?bitbucket\.example\.com(/.*)?$`,
				DisplayName:                   "Bitbucket Server",
				DisplayIcon:                   "/icon/bitbucket.svg",
				CodeChallengeMethodsSupported: []string{string(promoauth.PKCEChallengeMethodNone)},
			},
		},
		{
			// Ensure backwards compatibility. The type should update to "bitbucket-cloud",
			// but the ID and other fields should remain the same.
			name: "BitbucketLegacy",
			config: &codersdk.ExternalAuthConfig{
				Type: "bitbucket",
			},
			expected: codersdk.ExternalAuthConfig{
				Type:                          string(codersdk.EnhancedExternalAuthProviderBitBucketCloud),
				ID:                            "bitbucket", // Legacy ID remains unchanged
				AuthURL:                       "https://bitbucket.org/site/oauth2/authorize",
				TokenURL:                      "https://bitbucket.org/site/oauth2/access_token",
				ValidateURL:                   "https://api.bitbucket.org/2.0/user",
				DisplayName:                   "BitBucket",
				DisplayIcon:                   "/icon/bitbucket.svg",
				Regex:                         `^(https?://)?bitbucket\.org(/.*)?$`,
				Scopes:                        []string{"account", "repository:write"},
				CodeChallengeMethodsSupported: []string{string(promoauth.PKCEChallengeMethodNone)},
			},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			applyDefaultsToConfig(tt.config)
			require.Equal(t, tt.expected, *tt.config)
		})
	}
}

func TestUntyped(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name     string
		input    codersdk.ExternalAuthConfig
		expected codersdk.ExternalAuthConfig
	}{
		{
			// Unknown Type uses S256 by default.
			name: "RandomValues",
			input: codersdk.ExternalAuthConfig{
				Type:        "unknown",
				AuthURL:     "https://auth.com/auth",
				ValidateURL: "https://validate.com/validate",
				TokenURL:    "https://token.com/token",
				RevokeURL:   "https://token.com/revoke",
				Regex:       "random",
			},
			expected: codersdk.ExternalAuthConfig{
				ID:                            "unknown",
				Type:                          "unknown",
				DisplayName:                   "unknown",
				DisplayIcon:                   "/emojis/1f511.png",
				AuthURL:                       "https://auth.com/auth",
				ValidateURL:                   "https://validate.com/validate",
				TokenURL:                      "https://token.com/token",
				RevokeURL:                     "https://token.com/revoke",
				Regex:                         `random`,
				CodeChallengeMethodsSupported: []string{string(promoauth.PKCEChallengeMethodSha256)},
			},
		},
	}
	for _, c := range tests {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			applyDefaultsToConfig(&c.input)
			require.Equal(t, c.input, c.expected)
		})
	}
}

//nolint:paralleltest // Exercises global http.DefaultClient; must not run in parallel.
func TestExchangeWithClientSecret_DoesNotMutateDefaultClient(t *testing.T) {
	origTransport := http.DefaultClient.Transport
	t.Cleanup(func() {
		http.DefaultClient.Transport = origTransport
	})

	const clientSecret = "test-client-secret"
	var (
		tokenRequests     atomic.Int64
		tokenAuthMismatch atomic.Int64
		leakedAuthHeaders atomic.Int64
	)

	tokenSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tokenRequests.Add(1)
		if r.Header.Get("Authorization") != "Bearer "+clientSecret {
			tokenAuthMismatch.Add(1)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"access_token":"tok","token_type":"bearer","expires_in":3600}`))
	}))
	defer tokenSrv.Close()

	unrelatedSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "" {
			leakedAuthHeaders.Add(1)
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer unrelatedSrv.Close()

	exchanger := &exchangeWithClientSecret{
		Config: &oauth2.Config{
			ClientID:     "client-id",
			ClientSecret: clientSecret,
			Endpoint: oauth2.Endpoint{
				TokenURL: tokenSrv.URL,
			},
		},
	}

	const workers = 20
	ctx := testutil.Context(t, testutil.WaitShort)
	exchangeErrs := make([]error, workers)
	getErrs := make([]error, workers)

	var wg sync.WaitGroup
	for i := range workers {
		wg.Go(func() {
			// Pass ctx without oauth2.HTTPClient (nil lookup) so Exchange falls
			// back to http.DefaultClient when resolving its base client.
			_, err := exchanger.Exchange(ctx, "auth-code")
			exchangeErrs[i] = err
		})
		wg.Go(func() {
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, unrelatedSrv.URL, nil)
			if err != nil {
				getErrs[i] = err
				return
			}
			resp, err := http.DefaultClient.Do(req)
			if resp != nil {
				_ = resp.Body.Close()
			}
			getErrs[i] = err
		})
	}
	wg.Wait()

	for i := range workers {
		require.NoError(t, exchangeErrs[i], "exchange goroutine %d failed", i)
		require.NoError(t, getErrs[i], "unrelated GET goroutine %d failed", i)
	}
	if origTransport == nil {
		require.Nil(t, http.DefaultClient.Transport, "http.DefaultClient.Transport must remain unmodified")
	} else {
		require.Same(t, origTransport, http.DefaultClient.Transport, "http.DefaultClient.Transport must remain unmodified")
	}
	require.EqualValues(t, 0, leakedAuthHeaders.Load(), "unrelated server must not receive Authorization headers")
	require.EqualValues(t, workers, tokenRequests.Load())
	require.EqualValues(t, 0, tokenAuthMismatch.Load(), "token endpoint must receive Bearer ClientSecret")

	// Also verify a typed-nil *http.Client in ctx does not mutate http.DefaultClient.
	typedNilCtx := context.WithValue(ctx, oauth2.HTTPClient, (*http.Client)(nil))
	_, err := exchanger.Exchange(typedNilCtx, "auth-code")
	require.NoError(t, err)
	if origTransport == nil {
		require.Nil(t, http.DefaultClient.Transport, "typed-nil HTTPClient must not mutate http.DefaultClient.Transport")
	} else {
		require.Same(t, origTransport, http.DefaultClient.Transport, "typed-nil HTTPClient must not mutate http.DefaultClient.Transport")
	}
}

func TestExchangeWithClientSecret_DoesNotMutateCustomClient(t *testing.T) {
	t.Parallel()

	const clientSecret = "custom-client-secret"
	var seenAuth atomic.Int64
	baseRT := roundTripper(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("Authorization") == "Bearer "+clientSecret {
			seenAuth.Add(1)
		}
		rec := httptest.NewRecorder()
		rec.Header().Set("Content-Type", "application/json")
		rec.WriteHeader(http.StatusOK)
		_, err := rec.WriteString(`{"access_token":"ok","token_type":"bearer","expires_in":3600}`)
		return rec.Result(), err
	})
	customClient := &http.Client{Transport: baseRT}

	exchanger := &exchangeWithClientSecret{
		Config: &oauth2.Config{
			ClientID:     "client-id",
			ClientSecret: clientSecret,
			Endpoint: oauth2.Endpoint{
				TokenURL: "https://example.invalid/token",
			},
		},
	}

	ctx := context.WithValue(testutil.Context(t, testutil.WaitShort), oauth2.HTTPClient, customClient)
	_, err := exchanger.Exchange(ctx, "auth-code")
	require.NoError(t, err)
	require.EqualValues(t, 1, seenAuth.Load())

	// Passing a fresh request through customClient directly must not carry any
	// wrapped roundTripper or injected Authorization header.
	req, err := http.NewRequestWithContext(testutil.Context(t, testutil.WaitShort), http.MethodGet, "https://example.invalid/other", nil)
	require.NoError(t, err)
	resp, err := customClient.Do(req)
	require.NoError(t, err)
	_ = resp.Body.Close()
	require.Empty(t, req.Header.Get("Authorization"), "custom client must not mutate requests after Exchange")
	require.EqualValues(t, 1, seenAuth.Load(), "custom client Transport must not retain Bearer wrapper")
}

func TestExternalAuthPathBounds(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name         string
		authURL      string
		wantTokenURL string
	}{
		{
			name:         "Empty",
			authURL:      "",
			wantTokenURL: "",
		},
		{
			name:         "RootSlash",
			authURL:      "/",
			wantTokenURL: "",
		},
		{
			name:         "SingleSegment",
			authURL:      "/tenant",
			wantTokenURL: "",
		},
		{
			name:         "EmptyTenantID",
			authURL:      "//oauth2/authorize",
			wantTokenURL: "",
		},
		{
			name:         "WrongSegment",
			authURL:      "/tenant/wrong/authorize",
			wantTokenURL: "",
		},
		{
			name:         "URLEmptyPath",
			authURL:      "https://login.microsoftonline.com",
			wantTokenURL: "",
		},
		{
			name:         "URLRootSlash",
			authURL:      "https://login.microsoftonline.com/",
			wantTokenURL: "",
		},
		{
			name:         "URLSingleSegment",
			authURL:      "https://login.microsoftonline.com/tenant",
			wantTokenURL: "",
		},
		{
			name:         "URLTwoSegments",
			authURL:      "https://login.microsoftonline.com/tenant/oauth2",
			wantTokenURL: "",
		},
		{
			name:         "URLEmptyTenantID",
			authURL:      "https://login.microsoftonline.com//oauth2/authorize",
			wantTokenURL: "",
		},
		{
			name:         "URLWrongSegment",
			authURL:      "https://login.microsoftonline.com/tenant/wrong/authorize",
			wantTokenURL: "",
		},
		{
			name:         "URLValidEntraPath",
			authURL:      "https://login.microsoftonline.com/tenant-123/oauth2/authorize",
			wantTokenURL: "https://login.microsoftonline.com/tenant-123/oauth2/token",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			var got codersdk.ExternalAuthConfig
			require.NotPanics(t, func() {
				got = azureDevopsEntraDefaults(&codersdk.ExternalAuthConfig{
					AuthURL: tc.authURL,
				})
			})
			require.Equal(t, tc.wantTokenURL, got.TokenURL)
		})
	}
}
