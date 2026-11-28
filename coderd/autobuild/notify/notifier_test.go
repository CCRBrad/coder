package notify_test

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	"go.uber.org/goleak"

	"github.com/coder/coder/v2/coderd/autobuild/notify"
	"github.com/coder/coder/v2/testutil"
	"github.com/coder/quartz"
)

func TestNotifier(t *testing.T) {
	t.Parallel()

	now := time.Date(2022, 5, 13, 0, 0, 0, 0, time.UTC)

	testCases := []struct {
		Name              string
		Countdown         []time.Duration
		PollInterval      time.Duration
		NTicks            int
		ConditionDeadline time.Time
		NumConditions     int
		NumCallbacks      int
	}{
		{
			Name:              "zero deadline",
			Countdown:         durations(),
			PollInterval:      time.Second,
			NTicks:            0,
			ConditionDeadline: time.Time{},
			NumConditions:     1,
			NumCallbacks:      0,
		},
		{
			Name:              "no calls",
			Countdown:         durations(),
			PollInterval:      time.Second,
			NTicks:            0,
			ConditionDeadline: now,
			NumConditions:     1,
			NumCallbacks:      0,
		},
		{
			Name:              "exactly one call",
			Countdown:         durations(time.Second),
			PollInterval:      time.Second,
			NTicks:            1,
			ConditionDeadline: now.Add(time.Second),
			NumConditions:     2,
			NumCallbacks:      1,
		},
		{
			Name:              "two calls",
			Countdown:         durations(4*time.Second, 2*time.Second),
			PollInterval:      time.Second,
			NTicks:            5,
			ConditionDeadline: now.Add(5 * time.Second),
			NumConditions:     6,
			NumCallbacks:      2,
		},
		{
			Name:              "wrong order should not matter",
			Countdown:         durations(2*time.Second, 4*time.Second),
			PollInterval:      time.Second,
			NTicks:            5,
			ConditionDeadline: now.Add(5 * time.Second),
			NumConditions:     6,
			NumCallbacks:      2,
		},
		{
			Name:              "ssh autostop notify",
			Countdown:         durations(5*time.Minute, time.Minute),
			PollInterval:      30 * time.Second,
			NTicks:            120,
			ConditionDeadline: now.Add(30 * time.Minute),
			NumConditions:     121,
			NumCallbacks:      2,
		},
	}

	for _, testCase := range testCases {
		t.Run(testCase.Name, func(t *testing.T) {
			t.Parallel()
			ctx := testutil.Context(t, testutil.WaitShort)
			mClock := quartz.NewMock(t)
			mClock.Set(now).MustWait(ctx)
			numConditions := 0
			numCalls := 0
			cond := func(time.Time) (time.Time, func()) {
				numConditions++
				return testCase.ConditionDeadline, func() {
					numCalls++
				}
			}

			trap := mClock.Trap().TickerFunc("notifier", "poll")
			defer trap.Close()

			n := notify.New(cond, testCase.PollInterval, testCase.Countdown, notify.WithTestClock(mClock))
			defer n.Close()

			trap.MustWait(ctx).MustRelease(ctx) // ensure ticker started
			for i := 0; i < testCase.NTicks; i++ {
				interval, w := mClock.AdvanceNext()
				w.MustWait(ctx)
				require.Equal(t, testCase.PollInterval, interval)
			}

			require.Equal(t, testCase.NumCallbacks, numCalls)
			require.Equal(t, testCase.NumConditions, numConditions)
		})
	}
}

func durations(ds ...time.Duration) []time.Duration {
	return ds
}

func TestNotifier_DescendingOrderAndCloseInCallback(t *testing.T) {
	t.Parallel()

	t.Run("DescendingOrder", func(t *testing.T) {
		t.Parallel()

		ctx := testutil.Context(t, testutil.WaitShort)
		now := time.Date(2025, 1, 1, 0, 0, 0, 0, time.UTC)
		mClock := quartz.NewMock(t)
		mClock.Set(now).MustWait(ctx)

		var (
			mu       sync.Mutex
			deadline = now.Add(4 * time.Minute)
			calls    int
		)
		cond := func(time.Time) (time.Time, func()) {
			mu.Lock()
			dl := deadline
			mu.Unlock()
			return dl, func() {
				mu.Lock()
				calls++
				mu.Unlock()
			}
		}

		trap := mClock.Trap().TickerFunc("notifier", "poll")
		defer trap.Close()

		// Initialize with unsorted countdown [1m, 10m, 5m].
		// At t=0, timeRemaining is 4m, which satisfies both 10m and 5m.
		// Descending order must consume 10m first (not 5m).
		n := notify.New(cond, time.Minute, durations(time.Minute, 10*time.Minute, 5*time.Minute), notify.WithTestClock(mClock))
		defer n.Close()

		trap.MustWait(ctx).MustRelease(ctx)

		mu.Lock()
		require.Equal(t, 1, calls, "initial poll at 4m remaining should fire 10m warning")
		// Extend deadline to now+8m so at t=1m timeRemaining is 7m.
		// If 10m was already consumed, 7m > 5m must not trigger another callback.
		// If ascending order consumed 5m instead, 7m <= 10m falsely triggers here.
		deadline = now.Add(8 * time.Minute)
		mu.Unlock()

		_, w := mClock.AdvanceNext()
		w.MustWait(ctx)
		mu.Lock()
		require.Equal(t, 1, calls, "10m warning must have fired before 5m")
		mu.Unlock()

		// Advance to t=3m (timeRemaining = 5m): 5m warning must now fire.
		_, w = mClock.AdvanceNext()
		w.MustWait(ctx)
		_, w = mClock.AdvanceNext()
		w.MustWait(ctx)
		mu.Lock()
		require.Equal(t, 2, calls, "5m warning should fire after 10m")
		mu.Unlock()
	})

	t.Run("CloseInCallback", func(t *testing.T) {
		t.Parallel()

		ctx := testutil.Context(t, testutil.WaitShort)
		now := time.Date(2025, 1, 1, 0, 0, 0, 0, time.UTC)
		mClock := quartz.NewMock(t)
		mClock.Set(now).MustWait(ctx)

		var (
			nPtr      atomic.Pointer[notify.Notifier]
			closedCh  = make(chan struct{})
			closeOnce sync.Once
		)
		cond := func(time.Time) (time.Time, func()) {
			return now.Add(2 * time.Minute), func() {
				if n := nPtr.Load(); n != nil {
					n.Close()
					closeOnce.Do(func() {
						close(closedCh)
					})
				}
			}
		}

		trap := mClock.Trap().TickerFunc("notifier", "poll")
		defer trap.Close()

		// Start with deadline 20m in the future on initial poll, or wait until
		// nPtr is stored before firing. Use a gated deadline so initial poll
		// skips and the first AdvanceNext fires after nPtr is populated.
		var armed atomic.Bool
		gatedCond := func(ts time.Time) (time.Time, func()) {
			if !armed.Load() {
				return time.Time{}, nil
			}
			return cond(ts)
		}

		n := notify.New(gatedCond, time.Minute, durations(time.Minute, 10*time.Minute, 5*time.Minute), notify.WithTestClock(mClock))
		nPtr.Store(n)
		defer n.Close()

		trap.MustWait(ctx).MustRelease(ctx)
		armed.Store(true)

		_, w := mClock.AdvanceNext()
		w.MustWait(ctx)

		select {
		case <-closedCh:
		case <-ctx.Done():
			t.Fatal("timed out waiting for callback to close notifier without deadlock")
		}
	})
}

func TestMain(m *testing.M) {
	goleak.VerifyTestMain(m, testutil.GoleakOptions...)
}
