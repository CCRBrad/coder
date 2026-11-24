package dbpurge

import (
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/stretchr/testify/require"

	"github.com/coder/coder/v2/coderd/coderdtest"
	"github.com/coder/coder/v2/coderd/database/dbauthz"
	"github.com/coder/coder/v2/coderd/database/dbtestutil"
	"github.com/coder/coder/v2/coderd/rbac"
	"github.com/coder/coder/v2/codersdk"
	"github.com/coder/coder/v2/testutil"
	"github.com/coder/quartz"
	"github.com/coder/serpent"
)

func TestDBPurgeAuthorization(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitShort)
	rawDB, _ := dbtestutil.NewDB(t)

	// Explicitly enable positive chat and chat-debug retention windows so
	// DeleteOldChats, DeleteOldChatFiles, and DeleteOldChatDebugRuns execute
	// through the dbauthz-wrapped store under subjectDBPurge.
	require.NoError(t, rawDB.UpsertChatRetentionDays(ctx, 30))
	require.NoError(t, rawDB.UpsertChatDebugRetentionDays(ctx, 30))

	authz := rbac.NewAuthorizer(prometheus.NewRegistry())
	db := dbauthz.New(rawDB, authz, testutil.Logger(t), coderdtest.AccessControlStorePointer())

	ctx = dbauthz.AsDBPurge(ctx)

	clk := quartz.NewMock(t)
	now := time.Date(2025, 1, 15, 7, 30, 0, 0, time.UTC)
	clk.Set(now)

	// Configure positive retention durations across every retention knob so
	// purgeTick exercises all DeleteOld* queries through dbauthz.
	// Note (T-0018): dbpurge.go:L260 calls DeleteOldAIBridgeRecords with
	// dbauthz.AsAIBridged(ctx) instead of the caller's AsDBPurge context, even
	// though subjectDBPurge already grants ActionDelete on
	// ResourceAibridgeInterception.
	const retentionWindow = 7 * 24 * time.Hour
	vals := &codersdk.DeploymentValues{
		Retention: codersdk.RetentionConfig{
			WorkspaceAgentLogs: serpent.Duration(retentionWindow),
			APIKeys:            serpent.Duration(retentionWindow),
			ConnectionLogs:     serpent.Duration(retentionWindow),
			AuditLogs:          serpent.Duration(retentionWindow),
			BoundaryLogs:       serpent.Duration(retentionWindow),
		},
		AI: codersdk.AIConfig{
			BridgeConfig: codersdk.AIBridgeConfig{
				Retention: serpent.Duration(retentionWindow),
			},
		},
	}

	inst := &instance{
		logger: testutil.Logger(t),
		vals:   vals,
		clk:    clk,
		// metrics can be nil in this test
	}

	err := inst.purgeTick(ctx, db, now)
	require.NoError(t, err)
}
