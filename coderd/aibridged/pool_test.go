package aibridged_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"github.com/google/uuid"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.opentelemetry.io/otel/trace"
	"go.uber.org/mock/gomock"

	"cdr.dev/slog/v3/sloggers/slogtest"
	"github.com/coder/coder/v2/aibridge"
	"github.com/coder/coder/v2/aibridge/config"
	"github.com/coder/coder/v2/aibridge/keypool"
	"github.com/coder/coder/v2/aibridge/mcp"
	"github.com/coder/coder/v2/aibridge/mcpmock"
	"github.com/coder/coder/v2/coderd/aibridged"
	mock "github.com/coder/coder/v2/coderd/aibridged/aibridgedmock"
	"github.com/coder/coder/v2/testutil"
	"github.com/coder/quartz"
)

// TestPool validates the published behavior of [aibridged.CachedBridgePool].
// It is not meant to be an exhaustive test of the internal cache's functionality,
// since that is already covered by its library.
func TestPool(t *testing.T) {
	t.Parallel()

	logger := slogtest.Make(t, nil)

	ctrl := gomock.NewController(t)
	client := mock.NewMockDRPCClient(ctrl)
	mcpProxy := mcpmock.NewMockServerProxier(ctrl)

	opts := aibridged.PoolOptions{MaxItems: 1, TTL: time.Second}
	pool, err := aibridged.NewCachedBridgePool(opts, nil, logger, nil, testTracer)
	require.NoError(t, err)
	t.Cleanup(func() { pool.Shutdown(context.Background()) })

	id, id2, apiKeyID1, apiKeyID2 := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	clientFn := func(context.Context) (aibridged.DRPCClient, error) {
		return client, nil
	}

	// Once a pool instance is initialized, it will try setup its MCP proxier(s).
	// This is called exactly once since the instance below is only created once.
	mcpProxy.EXPECT().Init(gomock.Any()).Times(1).Return(nil)
	// This is part of the lifecycle.
	mcpProxy.EXPECT().Shutdown(gomock.Any()).AnyTimes().Return(nil)

	// Acquiring a pool instance will create one the first time it sees an
	// initiator ID...
	inst, err := pool.Acquire(t.Context(), aibridged.Request{
		SessionKey:  "key",
		InitiatorID: id,
		APIKeyID:    apiKeyID1.String(),
	}, clientFn, newMockMCPFactory(mcpProxy))
	require.NoError(t, err, "acquire pool instance")

	// ...and it will return it when acquired again.
	instB, err := pool.Acquire(t.Context(), aibridged.Request{
		SessionKey:  "key",
		InitiatorID: id,
		APIKeyID:    apiKeyID1.String(),
	}, clientFn, newMockMCPFactory(mcpProxy))
	require.NoError(t, err, "acquire pool instance")
	require.Same(t, inst, instB)

	cacheMetrics := pool.CacheMetrics()
	require.EqualValues(t, 1, cacheMetrics.KeysAdded())
	require.EqualValues(t, 0, cacheMetrics.KeysEvicted())
	require.EqualValues(t, 1, cacheMetrics.Hits())
	require.EqualValues(t, 1, cacheMetrics.Misses())

	// This will get called again because a new instance will be created.
	mcpProxy.EXPECT().Init(gomock.Any()).Times(1).Return(nil)

	// But that key will be evicted when a new initiator is seen (maxItems=1):
	inst2, err := pool.Acquire(t.Context(), aibridged.Request{
		SessionKey:  "key",
		InitiatorID: id2,
		APIKeyID:    apiKeyID1.String(),
	}, clientFn, newMockMCPFactory(mcpProxy))
	require.NoError(t, err, "acquire pool instance")
	require.NotSame(t, inst, inst2)

	cacheMetrics = pool.CacheMetrics()
	require.EqualValues(t, 2, cacheMetrics.KeysAdded())
	require.EqualValues(t, 1, cacheMetrics.KeysEvicted())
	require.EqualValues(t, 1, cacheMetrics.Hits())
	require.EqualValues(t, 2, cacheMetrics.Misses())

	// This will get called again because a new instance will be created.
	mcpProxy.EXPECT().Init(gomock.Any()).Times(1).Return(nil)

	// New instance is created for different api key id
	inst2B, err := pool.Acquire(t.Context(), aibridged.Request{
		SessionKey:  "key",
		InitiatorID: id2,
		APIKeyID:    apiKeyID2.String(),
	}, clientFn, newMockMCPFactory(mcpProxy))
	require.NoError(t, err, "acquire pool instance 2B")
	require.NotSame(t, inst2, inst2B)

	cacheMetrics = pool.CacheMetrics()
	require.EqualValues(t, 3, cacheMetrics.KeysAdded())
	require.EqualValues(t, 2, cacheMetrics.KeysEvicted())
	require.EqualValues(t, 1, cacheMetrics.Hits())
	require.EqualValues(t, 3, cacheMetrics.Misses())
}

func TestPoolReplaceProvidersClearsCacheAndUsesNewProviders(t *testing.T) {
	t.Parallel()

	oldUpstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "old")
	}))
	t.Cleanup(oldUpstream.Close)
	newUpstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "new")
	}))
	t.Cleanup(newUpstream.Close)

	logger := slogtest.Make(t, nil)
	ctrl := gomock.NewController(t)
	client := mock.NewMockDRPCClient(ctrl)
	mcpProxy := mcpmock.NewMockServerProxier(ctrl)
	mcpProxy.EXPECT().Init(gomock.Any()).AnyTimes().Return(nil)
	mcpProxy.EXPECT().Shutdown(gomock.Any()).AnyTimes().Return(nil)

	opts := aibridged.PoolOptions{MaxItems: 1, TTL: time.Minute}
	pool, err := aibridged.NewCachedBridgePool(opts, []aibridge.Provider{
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "old", BaseURL: oldUpstream.URL}),
	}, logger, nil, testTracer)
	require.NoError(t, err)
	t.Cleanup(func() { _ = pool.Shutdown(context.Background()) })

	req := aibridged.Request{
		SessionKey:  "key",
		InitiatorID: uuid.New(),
		APIKeyID:    uuid.New().String(),
	}
	clientFn := func(context.Context) (aibridged.DRPCClient, error) {
		return client, nil
	}

	inst, err := pool.Acquire(t.Context(), req, clientFn, newMockMCPFactory(mcpProxy))
	require.NoError(t, err)
	assertHandlerBody(t, inst, "/old/v1/models", "old")

	pool.ReplaceProviders([]aibridge.Provider{
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "new", BaseURL: newUpstream.URL}),
	})

	instAfterReload, err := pool.Acquire(t.Context(), req, clientFn, newMockMCPFactory(mcpProxy))
	require.NoError(t, err)
	require.NotSame(t, inst, instAfterReload)
	assertHandlerBody(t, instAfterReload, "/new/v1/models", "new")
}

func TestPoolReplaceProvidersDoesNotJoinStaleSingleflight(t *testing.T) {
	t.Parallel()

	oldUpstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "old")
	}))
	t.Cleanup(oldUpstream.Close)
	newUpstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "new")
	}))
	t.Cleanup(newUpstream.Close)

	logger := slogtest.Make(t, nil)
	ctrl := gomock.NewController(t)
	client := mock.NewMockDRPCClient(ctrl)

	opts := aibridged.PoolOptions{MaxItems: 1, TTL: time.Minute}
	pool, err := aibridged.NewCachedBridgePool(opts, []aibridge.Provider{
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "old", BaseURL: oldUpstream.URL}),
	}, logger, nil, testTracer)
	require.NoError(t, err)
	t.Cleanup(func() { _ = pool.Shutdown(context.Background()) })

	req := aibridged.Request{
		SessionKey:  "key",
		InitiatorID: uuid.New(),
		APIKeyID:    uuid.New().String(),
	}
	clientFn := func(context.Context) (aibridged.DRPCClient, error) {
		return client, nil
	}

	factory := newBlockingMCPFactory()
	firstDone := make(chan acquireResult, 1)
	go func() {
		handler, err := pool.Acquire(t.Context(), req, clientFn, factory)
		firstDone <- acquireResult{handler: handler, err: err}
	}()

	require.Eventually(t, factory.firstBuildStarted, testutil.WaitShort, testutil.IntervalFast)

	pool.ReplaceProviders([]aibridge.Provider{
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "new", BaseURL: newUpstream.URL}),
	})

	secondDone := make(chan acquireResult, 1)
	go func() {
		handler, err := pool.Acquire(t.Context(), req, clientFn, factory)
		secondDone <- acquireResult{handler: handler, err: err}
	}()

	var second acquireResult
	require.Eventually(t, func() bool {
		select {
		case second = <-secondDone:
			return true
		default:
			return false
		}
	}, testutil.WaitShort, testutil.IntervalFast)
	require.NoError(t, second.err)
	assertHandlerBody(t, second.handler, "/new/v1/models", "new")

	close(factory.releaseFirst)
	var first acquireResult
	require.Eventually(t, func() bool {
		select {
		case first = <-firstDone:
			return true
		default:
			return false
		}
	}, testutil.WaitShort, testutil.IntervalFast)
	require.NoError(t, first.err)

	third, err := pool.Acquire(t.Context(), req, clientFn, factory)
	require.NoError(t, err)
	require.Same(t, second.handler, third)
}

func TestPoolReplaceProvidersAfterShutdownIsNoop(t *testing.T) {
	t.Parallel()

	logger := slogtest.Make(t, nil)
	opts := aibridged.PoolOptions{MaxItems: 1, TTL: time.Minute}
	pool, err := aibridged.NewCachedBridgePool(opts, nil, logger, nil, testTracer)
	require.NoError(t, err)

	require.NoError(t, pool.Shutdown(t.Context()))
	require.NotPanics(t, func() {
		pool.ReplaceProviders([]aibridge.Provider{
			aibridge.NewOpenAIProvider(config.OpenAI{Name: "new", BaseURL: "https://example.com"}),
		})
	})

	_, err = pool.Acquire(t.Context(), aibridged.Request{
		SessionKey:  "key",
		InitiatorID: uuid.New(),
		APIKeyID:    uuid.New().String(),
	}, func(context.Context) (aibridged.DRPCClient, error) {
		return nil, context.Canceled
	}, newMockMCPFactory(nil))
	require.ErrorContains(t, err, "pool shutting down")
}

func TestPool_Expiry(t *testing.T) {
	t.Parallel()

	synctest.Test(t, func(t *testing.T) {
		logger := slogtest.Make(t, nil)
		ctrl := gomock.NewController(t)
		client := mock.NewMockDRPCClient(ctrl)
		mcpProxy := mcpmock.NewMockServerProxier(ctrl)
		mcpProxy.EXPECT().Init(gomock.Any()).AnyTimes().Return(nil)
		mcpProxy.EXPECT().Shutdown(gomock.Any()).AnyTimes().Return(nil)

		const ttl = time.Second
		opts := aibridged.PoolOptions{MaxItems: 1, TTL: ttl}
		pool, err := aibridged.NewCachedBridgePool(opts, nil, logger, nil, testTracer)
		require.NoError(t, err)
		t.Cleanup(func() { pool.Shutdown(context.Background()) })

		req := aibridged.Request{
			SessionKey:  "key",
			InitiatorID: uuid.New(),
			APIKeyID:    uuid.New().String(),
		}
		clientFn := func(context.Context) (aibridged.DRPCClient, error) {
			return client, nil
		}

		ctx := t.Context()

		// First acquire is a cache miss.
		_, err = pool.Acquire(ctx, req, clientFn, newMockMCPFactory(mcpProxy))
		require.NoError(t, err)

		// Second acquire is a cache hit.
		_, err = pool.Acquire(ctx, req, clientFn, newMockMCPFactory(mcpProxy))
		require.NoError(t, err)

		metrics := pool.CacheMetrics()
		require.EqualValues(t, 1, metrics.Misses())
		require.EqualValues(t, 1, metrics.Hits())

		// TTL expires
		time.Sleep(ttl + time.Millisecond)

		// Third acquire is a cache miss because the entry expired.
		_, err = pool.Acquire(ctx, req, clientFn, newMockMCPFactory(mcpProxy))
		require.NoError(t, err)

		metrics = pool.CacheMetrics()
		require.EqualValues(t, 2, metrics.Misses())
		require.EqualValues(t, 1, metrics.Hits())

		// Wait for all eviction goroutines to complete before gomock's ctrl.Finish()
		// runs in test cleanup. ristretto's OnEvict callback spawns goroutines that
		// need to finish calling mcpProxy.Shutdown() before ctrl.finish clears the
		// expectations.
		synctest.Wait()
	})
}

func assertHandlerBody(t *testing.T, handler http.Handler, path string, body string) {
	t.Helper()

	req := httptest.NewRequest(http.MethodGet, path, nil)
	rw := httptest.NewRecorder()
	handler.ServeHTTP(rw, req)
	resp := rw.Result()
	defer resp.Body.Close()

	got, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	require.Equal(t, body, string(got))
}

var _ aibridged.MCPProxyBuilder = &mockMCPFactory{}

type mockMCPFactory struct {
	proxy *mcpmock.MockServerProxier
}

func newMockMCPFactory(proxy *mcpmock.MockServerProxier) *mockMCPFactory {
	return &mockMCPFactory{proxy: proxy}
}

// TestPoolShutdownReplaceProviders ensures that concurrent
// pool shutdown does not race with provider replacement.
func TestPoolShutdownReplaceProviders(t *testing.T) {
	t.Parallel()

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "ok")
	}))
	t.Cleanup(upstream.Close)

	logger := slogtest.Make(t, &slogtest.Options{IgnoreErrors: true})
	ctrl := gomock.NewController(t)
	client := mock.NewMockDRPCClient(ctrl)
	mcpProxy := mcpmock.NewMockServerProxier(ctrl)
	mcpProxy.EXPECT().Init(gomock.Any()).AnyTimes().Return(nil)
	mcpProxy.EXPECT().Shutdown(gomock.Any()).AnyTimes().Return(nil)

	ctx := testutil.Context(t, testutil.WaitShort)
	clk := quartz.NewMock(t)
	trap := clk.Trap().Now("provider_reload_version")
	defer trap.Close()

	opts := aibridged.PoolOptions{MaxItems: 16, TTL: time.Minute, Clock: clk}
	pool, err := aibridged.NewCachedBridgePool(opts, []aibridge.Provider{
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "p", BaseURL: upstream.URL}),
	}, logger, nil, testTracer)
	require.NoError(t, err)

	clientFn := func(context.Context) (aibridged.DRPCClient, error) { return client, nil }

	// Populate the cache so ReplaceProviders' Clear has an entry to evict.
	_, err = pool.Acquire(ctx, aibridged.Request{
		SessionKey:  "key",
		InitiatorID: uuid.New(),
		APIKeyID:    uuid.New().String(),
	}, clientFn, newMockMCPFactory(mcpProxy))
	require.NoError(t, err)

	replaceDone := make(chan struct{})
	go func() {
		defer close(replaceDone)
		pool.ReplaceProviders([]aibridge.Provider{
			aibridge.NewOpenAIProvider(config.OpenAI{Name: "p2", BaseURL: upstream.URL}),
		})
	}()

	// ReplaceProviders is now parked at clock.Now, i.e. immediately before
	// cache.Clear/cache.Wait. Deterministic readiness, no require.Eventually.
	call := trap.MustWait(ctx)

	shutdownDone := make(chan struct{})
	go func() {
		defer close(shutdownDone)
		_ = pool.Shutdown(context.Background())
	}()
	call.MustRelease(ctx)

	_ = testutil.TryReceive(ctx, t, replaceDone)
	_ = testutil.TryReceive(ctx, t, shutdownDone)
}

func (m *mockMCPFactory) Build(ctx context.Context, req aibridged.Request, tracer trace.Tracer) (mcp.ServerProxier, error) {
	return m.proxy, nil
}

type acquireResult struct {
	handler http.Handler
	err     error
}

type blockingMCPFactory struct {
	calls        atomic.Int32
	firstStarted chan struct{}
	releaseFirst chan struct{}
}

func newBlockingMCPFactory() *blockingMCPFactory {
	return &blockingMCPFactory{
		firstStarted: make(chan struct{}),
		releaseFirst: make(chan struct{}),
	}
}

func (m *blockingMCPFactory) firstBuildStarted() bool {
	select {
	case <-m.firstStarted:
		return true
	default:
		return false
	}
}

func (m *blockingMCPFactory) Build(ctx context.Context, _ aibridged.Request, _ trace.Tracer) (mcp.ServerProxier, error) {
	if m.calls.Add(1) == 1 {
		close(m.firstStarted)
		select {
		case <-m.releaseFirst:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	return nil, context.Canceled
}

// TestPoolKeyPools verifies KeyPools returns the providers' pools and the state
// collector reflects live pool state, on both the initial set and reload.
func TestPoolKeyPools(t *testing.T) {
	t.Parallel()

	// Setup.
	logger := slogtest.Make(t, &slogtest.Options{IgnoreErrors: true})
	opts := aibridged.PoolOptions{MaxItems: 1, TTL: time.Minute}
	clk := quartz.NewMock(t)
	reg := prometheus.NewRegistry()
	m := aibridge.NewMetrics(reg)

	// markRateLimited drives one rate-limit transition on the pool's first
	// key, recording a metric only if the pool has metrics attached.
	markRateLimited := func(t *testing.T, pool *keypool.Pool) {
		key, kpErr := pool.Walker().Next()
		require.Nil(t, kpErr)
		pool.MarkKeyOnStatus(context.Background(), key,
			&http.Response{StatusCode: http.StatusTooManyRequests, Header: make(http.Header)}, logger)
	}

	// Given: provider "a" (2 keys), a BYOK provider with no key pool, and
	// provider "b" (1 key).
	poolA, err := keypool.New("a", []string{"a-key-0", "a-key-1"}, clk, m)
	require.NoError(t, err)
	poolB, err := keypool.New("b", []string{"b-key-0"}, clk, m)
	require.NoError(t, err)

	// When: the providers are loaded into a new bridge pool.
	aibridgePool, err := aibridged.NewCachedBridgePool(opts, []aibridge.Provider{
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "a", KeyPool: poolA}),
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "byok"}),
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "b", KeyPool: poolB}),
	}, logger, m, testTracer)
	require.NoError(t, err)
	t.Cleanup(func() { _ = aibridgePool.Shutdown(context.Background()) })

	reg.MustRegister(keypool.NewStateCollector(aibridgePool.KeyPools))

	// Then: KeyPools returns the non-BYOK pools, and the collector reports
	// every key as valid.
	require.Equal(t, []*keypool.Pool{poolA, poolB}, aibridgePool.KeyPools())
	gathered, err := reg.Gather()
	require.NoError(t, err)
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 2, "key_pool_state", "a", "valid"))
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 1, "key_pool_state", "b", "valid"))

	// When: a key in pool "a" is rate-limited.
	markRateLimited(t, poolA)

	// Then: the transition is recorded (metrics were attached) and the key
	// moves to temporary, which the collector reflects.
	gathered, err = reg.Gather()
	require.NoError(t, err)
	assert.True(t, testutil.PromCounterHasValue(t, gathered, 1, "key_pool_state_transitions_total", "a", "rate_limited"))
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 1, "key_pool_state", "a", "valid"))
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 1, "key_pool_state", "a", "temporary"))

	// When: the providers reload, dropping a key from "a", adding one to "b",
	// and introducing a new provider "c".
	poolA, err = keypool.New("a", []string{"a-key-0"}, clk, m)
	require.NoError(t, err)
	poolB, err = keypool.New("b", []string{"b-key-0", "b-key-1"}, clk, m)
	require.NoError(t, err)
	poolC, err := keypool.New("c", []string{"c-key-0"}, clk, m)
	require.NoError(t, err)
	aibridgePool.ReplaceProviders([]aibridge.Provider{
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "a", KeyPool: poolA}),
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "b", KeyPool: poolB}),
		aibridge.NewOpenAIProvider(config.OpenAI{Name: "c", KeyPool: poolC}),
	})

	// Then: KeyPools and metrics follow the new provider set.
	require.Equal(t, []*keypool.Pool{poolA, poolB, poolC}, aibridgePool.KeyPools())
	gathered, err = reg.Gather()
	require.NoError(t, err)
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 1, "key_pool_state", "a", "valid"))
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 2, "key_pool_state", "b", "valid"))
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 1, "key_pool_state", "c", "valid"))

	// When: a key in the new pool "c" is rate-limited.
	markRateLimited(t, poolC)

	// Then: the transition is recorded and the key moves to temporary.
	gathered, err = reg.Gather()
	require.NoError(t, err)
	assert.True(t, testutil.PromCounterHasValue(t, gathered, 1, "key_pool_state_transitions_total", "c", "rate_limited"))
	assert.True(t, testutil.PromGaugeHasValue(t, gathered, 1, "key_pool_state", "c", "temporary"))
}

type trackingBlockingMCPFactory struct {
	calls        atomic.Int32
	firstStarted chan struct{}
	releaseFirst chan struct{}
	firstProxy   mcp.ServerProxier
}

func newTrackingBlockingMCPFactory(firstProxy mcp.ServerProxier) *trackingBlockingMCPFactory {
	return &trackingBlockingMCPFactory{
		firstStarted: make(chan struct{}),
		releaseFirst: make(chan struct{}),
		firstProxy:   firstProxy,
	}
}

func (m *trackingBlockingMCPFactory) firstBuildStarted() bool {
	select {
	case <-m.firstStarted:
		return true
	default:
		return false
	}
}

func (m *trackingBlockingMCPFactory) Build(ctx context.Context, _ aibridged.Request, _ trace.Tracer) (mcp.ServerProxier, error) {
	if m.calls.Add(1) == 1 {
		close(m.firstStarted)
		select {
		case <-m.releaseFirst:
			return m.firstProxy, nil
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	//nolint:nilnil // returning a nil proxier with nil error disables MCP proxying on subsequent Acquire calls
	return nil, nil
}

func TestCachedBridgePool_ReloadRaceClosesBridgeAndFrozenClock(t *testing.T) {
	t.Parallel()

	t.Run("frozen_clock_reload_race_serves_200_and_shutdown_closes_mcpProxy", func(t *testing.T) {
		t.Parallel()

		oldUpstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			_, _ = io.WriteString(w, "old")
		}))
		t.Cleanup(oldUpstream.Close)
		newUpstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			_, _ = io.WriteString(w, "new")
		}))
		t.Cleanup(newUpstream.Close)

		logger := slogtest.Make(t, nil)
		ctrl := gomock.NewController(t)
		client := mock.NewMockDRPCClient(ctrl)
		mcpProxy := mcpmock.NewMockServerProxier(ctrl)
		mcpProxy.EXPECT().Init(gomock.Any()).Times(1).Return(nil)
		proxyClosed := make(chan struct{})
		mcpProxy.EXPECT().Shutdown(gomock.Any()).Times(1).DoAndReturn(func(context.Context) error {
			close(proxyClosed)
			return nil
		})

		clk := quartz.NewMock(t)
		opts := aibridged.PoolOptions{MaxItems: 4, TTL: time.Minute, Clock: clk}
		pool, err := aibridged.NewCachedBridgePool(opts, []aibridge.Provider{
			aibridge.NewOpenAIProvider(config.OpenAI{Name: "old", BaseURL: oldUpstream.URL}),
		}, logger, nil, testTracer)
		require.NoError(t, err)
		t.Cleanup(func() { _ = pool.Shutdown(context.Background()) })

		req := aibridged.Request{
			SessionKey:  "key",
			InitiatorID: uuid.New(),
			APIKeyID:    uuid.New().String(),
		}
		clientFn := func(context.Context) (aibridged.DRPCClient, error) {
			return client, nil
		}

		factory := newTrackingBlockingMCPFactory(mcpProxy)
		firstDone := make(chan acquireResult, 1)
		go func() {
			handler, err := pool.Acquire(t.Context(), req, clientFn, factory)
			firstDone <- acquireResult{handler: handler, err: err}
		}()

		require.Eventually(t, factory.firstBuildStarted, testutil.WaitShort, testutil.IntervalFast)

		// Multiple reloads under a frozen mock clock must produce distinct
		// monotonic provider versions and never collide.
		pool.ReplaceProviders([]aibridge.Provider{
			aibridge.NewOpenAIProvider(config.OpenAI{Name: "mid", BaseURL: newUpstream.URL}),
		})
		pool.ReplaceProviders([]aibridge.Provider{
			aibridge.NewOpenAIProvider(config.OpenAI{Name: "new", BaseURL: newUpstream.URL}),
		})

		secondHandler, err := pool.Acquire(t.Context(), req, clientFn, factory)
		require.NoError(t, err)
		assertHandlerBody(t, secondHandler, "/new/v1/models", "new")

		close(factory.releaseFirst)
		var first acquireResult
		require.Eventually(t, func() bool {
			select {
			case first = <-firstDone:
				return true
			default:
				return false
			}
		}, testutil.WaitShort, testutil.IntervalFast)
		require.NoError(t, first.err)

		// Uncached bridge from reload race must still admit immediate requests
		// with 200 OK instead of being synchronously shut down in Acquire.
		require.NotSame(t, secondHandler, first.handler)
		assertHandlerBody(t, first.handler, "/new/v1/models", "new")

		// Even with the clock frozen, pool.Shutdown must retire the uncached
		// bridge and close its mcpProxy deterministically.
		require.NoError(t, pool.Shutdown(context.Background()))
		select {
		case <-proxyClosed:
		case <-time.After(testutil.WaitShort):
			t.Fatal("mcpProxy.Shutdown was not called for uncached reload-race bridge")
		}
	})

	t.Run("ristretto_on_reject_serves_200_and_shutdown_closes_mcpProxy", func(t *testing.T) {
		t.Parallel()

		synctest.Test(t, func(t *testing.T) {
			prov := &drainTestProvider{
				Provider: aibridge.NewOpenAIProvider(config.OpenAI{}),
				transport: testutil.RoundTripperFunc(func(r *http.Request) (*http.Response, error) {
					return &http.Response{
						StatusCode: http.StatusOK,
						Header:     make(http.Header),
						Body:       io.NopCloser(strings.NewReader("fresh")),
					}, nil
				}),
			}

			logger := slogtest.Make(t, nil)
			ctrl := gomock.NewController(t)
			client := mock.NewMockDRPCClient(ctrl)

			proxyB := mcpmock.NewMockServerProxier(ctrl)
			proxyB.EXPECT().Init(gomock.Any()).Times(1).Return(nil)
			rejectedClosed := make(chan struct{})
			proxyB.EXPECT().Shutdown(gomock.Any()).Times(1).DoAndReturn(func(context.Context) error {
				close(rejectedClosed)
				return nil
			})

			opts := aibridged.PoolOptions{MaxItems: 1, TTL: time.Minute}
			pool, err := aibridged.NewCachedBridgePool(opts, []aibridge.Provider{prov}, logger, nil, testTracer)
			require.NoError(t, err)
			defer func() {
				_ = pool.Shutdown(context.Background())
				synctest.Wait()
			}()

			clientFn := func(context.Context) (aibridged.DRPCClient, error) {
				return client, nil
			}

			// Lower MaxCost to 0 so Ristretto's admission policy deterministically
			// invokes OnReject (cost 1 > MaxCost 0) even under -race.
			pool.UpdateMaxCostForTest(t, 0)

			reqB := aibridged.Request{SessionKey: "b", InitiatorID: uuid.New(), APIKeyID: uuid.NewString()}
			bridgeB, err := pool.Acquire(t.Context(), reqB, clientFn, newMockMCPFactory(proxyB))
			require.NoError(t, err)
			synctest.Wait()

			// Verify Ristretto rejected reqB rather than adding it.
			metrics := pool.CacheMetrics()
			require.EqualValues(t, 0, metrics.KeysAdded())
			require.EqualValues(t, 0, metrics.KeysEvicted())

			// Rejected bridge must still serve immediate requests with 200 OK.
			assertHandlerBody(t, bridgeB, "/openai/v1/models", "fresh")

			require.NoError(t, pool.Shutdown(context.Background()))
			synctest.Wait()
			select {
			case <-rejectedClosed:
			default:
				t.Fatal("mcpProxy.Shutdown was not called for Ristretto-rejected bridge")
			}
		})
	})

	t.Run("shutdown_canceled_ctx_returns_canceled_without_racing_cache_close", func(t *testing.T) {
		t.Parallel()

		logger := slogtest.Make(t, nil)
		ctrl := gomock.NewController(t)
		client := mock.NewMockDRPCClient(ctrl)
		mcpProxy := mcpmock.NewMockServerProxier(ctrl)
		mcpProxy.EXPECT().Init(gomock.Any()).Times(1).Return(nil)
		proxyClosed := make(chan struct{})
		mcpProxy.EXPECT().Shutdown(gomock.Any()).Times(1).DoAndReturn(func(context.Context) error {
			close(proxyClosed)
			return nil
		})

		clk := quartz.NewMock(t)
		opts := aibridged.PoolOptions{MaxItems: 4, TTL: time.Minute, Clock: clk}
		pool, err := aibridged.NewCachedBridgePool(opts, nil, logger, nil, testTracer)
		require.NoError(t, err)

		req := aibridged.Request{SessionKey: "k", InitiatorID: uuid.New(), APIKeyID: uuid.NewString()}
		clientFn := func(context.Context) (aibridged.DRPCClient, error) {
			return client, nil
		}

		factory := newTrackingBlockingMCPFactory(mcpProxy)
		acquireDone := make(chan acquireResult, 1)
		go func() {
			handler, err := pool.Acquire(context.Background(), req, clientFn, factory)
			acquireDone <- acquireResult{handler: handler, err: err}
		}()

		require.Eventually(t, factory.firstBuildStarted, testutil.WaitShort, testutil.IntervalFast)

		canceledCtx, cancel := context.WithCancel(context.Background())
		cancel()
		err = pool.Shutdown(canceledCtx)
		require.ErrorIs(t, err, context.Canceled)

		close(factory.releaseFirst)
		var res acquireResult
		require.Eventually(t, func() bool {
			select {
			case res = <-acquireDone:
				return true
			default:
				return false
			}
		}, testutil.WaitShort, testutil.IntervalFast)
		require.NoError(t, res.err)

		select {
		case <-proxyClosed:
		case <-time.After(testutil.WaitShort):
			t.Fatal("mcpProxy.Shutdown was not called after in-flight Acquire finished")
		}
	})
}
