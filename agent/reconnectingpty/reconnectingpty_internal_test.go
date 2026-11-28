package reconnectingpty

import (
	"bytes"
	"context"
	"net"
	"runtime"
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/testutil"
	"github.com/stretchr/testify/require"
	"golang.org/x/xerrors"

	codertestutil "github.com/coder/coder/v2/testutil"
)

func TestWithTerminalEnv(t *testing.T) {
	t.Parallel()

	defaultLocale := "C.UTF-8"
	if runtime.GOOS == "darwin" {
		defaultLocale = "UTF-8"
	}

	tests := []struct {
		name           string
		env            []string
		wantLCCTYPE    string
		wantLCCTYPESet bool
	}{
		{
			name:           "adds locale when missing",
			env:            []string{"PATH=/bin"},
			wantLCCTYPE:    defaultLocale,
			wantLCCTYPESet: true,
		},
		{
			name:           "adds locale when lang is not utf8",
			env:            []string{"LANG=C"},
			wantLCCTYPE:    defaultLocale,
			wantLCCTYPESet: true,
		},
		{
			name: "keeps utf8 lang",
			env:  []string{"LANG=C.UTF-8"},
		},
		{
			name: "keeps unhyphenated utf8 lang",
			env:  []string{"LANG=C.UTF8"},
		},
		{
			name:           "keeps utf8 ctype",
			env:            []string{"LC_CTYPE=C.UTF-8"},
			wantLCCTYPE:    "C.UTF-8",
			wantLCCTYPESet: true,
		},
		{
			name:           "overrides non utf8 ctype",
			env:            []string{"LANG=C.UTF-8", "LC_CTYPE=C"},
			wantLCCTYPE:    defaultLocale,
			wantLCCTYPESet: true,
		},
		{
			name: "keeps utf8 lc all",
			env:  []string{"LC_ALL=C.UTF-8"},
		},
		{
			name: "preserves non empty lc all",
			env:  []string{"LC_ALL=C"},
		},
		{
			name:           "ignores empty lc all",
			env:            []string{"LC_ALL="},
			wantLCCTYPE:    defaultLocale,
			wantLCCTYPESet: true,
		},
		{
			name: "continues after empty lc all",
			env:  []string{"LC_ALL=", "LANG=C.UTF-8"},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			got := withTerminalEnv(tt.env)
			term, ok := envValue(got, "TERM")
			require.True(t, ok)
			require.Equal(t, xterm256Color, term)

			wantLCCTYPE := tt.wantLCCTYPE
			wantLCCTYPESet := tt.wantLCCTYPESet
			if runtime.GOOS == "windows" {
				wantLCCTYPE, wantLCCTYPESet = envValue(tt.env, "LC_CTYPE")
			}

			locale, ok := envValue(got, "LC_CTYPE")
			require.Equal(t, wantLCCTYPESet, ok)
			if wantLCCTYPESet {
				require.Equal(t, wantLCCTYPE, locale)
			}
		})
	}
}

type failingWriteConn struct {
	writeErr error
	closed   bool
}

func (*failingWriteConn) Read([]byte) (int, error) { return 0, nil }
func (c *failingWriteConn) Write([]byte) (int, error) {
	return 0, c.writeErr
}

func (c *failingWriteConn) Close() error {
	c.closed = true
	return nil
}
func (*failingWriteConn) LocalAddr() net.Addr              { return nil }
func (*failingWriteConn) RemoteAddr() net.Addr             { return nil }
func (*failingWriteConn) SetDeadline(time.Time) error      { return nil }
func (*failingWriteConn) SetReadDeadline(time.Time) error  { return nil }
func (*failingWriteConn) SetWriteDeadline(time.Time) error { return nil }

func TestScreenPipePTYToConn_NilUnwrapError(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name            string
		writeErr        error
		wantMetricValue float64
	}{
		{
			name:            "NilUnwrapErrorDoesNotPanic",
			writeErr:        xerrors.New("write failed"),
			wantMetricValue: 1,
		},
		{
			name:            "WrappedEndpointClosedSuppressed",
			writeErr:        xerrors.Errorf("send: %w", xerrors.New("endpoint is closed for send")),
			wantMetricValue: 0,
		},
		{
			name:            "UnwrappedEndpointClosedSuppressed",
			writeErr:        xerrors.New("endpoint is closed for send"),
			wantMetricValue: 0,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			metrics := prometheus.NewCounterVec(prometheus.CounterOpts{
				Name: "reconnectingpty_test_errors_total",
			}, []string{"error"})
			rpty := &screenReconnectingPTY{
				metrics: metrics,
			}
			conn := &failingWriteConn{writeErr: tc.writeErr}
			doneCalled := false

			require.NotPanics(t, func() {
				rpty.pipePTYToConn(
					context.Background(),
					bytes.NewReader([]byte("hello")),
					conn,
					codertestutil.Logger(t),
					func() { doneCalled = true },
				)
			})
			require.True(t, doneCalled)
			require.True(t, conn.closed)
			require.Equal(t, tc.wantMetricValue, testutil.ToFloat64(metrics.WithLabelValues("screen_write")))
		})
	}
}
