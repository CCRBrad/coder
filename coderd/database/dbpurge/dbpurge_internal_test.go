package dbpurge

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/sqlc-dev/pqtype"
	"github.com/stretchr/testify/require"
	"golang.org/x/xerrors"

	"github.com/coder/coder/v2/coderd/coderdtest"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbauthz"
	"github.com/coder/coder/v2/coderd/database/dbgen"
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

type failingAuditLogStore struct {
	database.Store
	err error
}

func (s failingAuditLogStore) InTx(fn func(database.Store) error, opts *database.TxOptions) error {
	return s.Store.InTx(func(tx database.Store) error {
		return fn(failingAuditLogStore{Store: tx, err: s.err})
	}, opts)
}

func (s failingAuditLogStore) DeleteOldAuditLogs(context.Context, database.DeleteOldAuditLogsParams) (int64, error) {
	return 0, s.err
}

func TestDBPurgeErrorIsolation(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitLong)
	rawDB, _, sqlDB := dbtestutil.NewDBWithSQLDB(t)

	now := time.Date(2025, 1, 15, 7, 30, 0, 0, time.UTC)
	user := dbgen.User(t, rawDB, database.User{})
	expiredKey, _ := dbgen.APIKey(t, rawDB, database.APIKey{
		UserID:    user.ID,
		ExpiresAt: now.Add(-8 * 24 * time.Hour),
	})
	auditLog := dbgen.AuditLog(t, rawDB, database.AuditLog{
		Time: now.Add(-8 * 24 * time.Hour),
	})
	org := dbgen.Organization(t, rawDB, database.Organization{})
	chatModel := dbgen.ChatModelConfig(t, rawDB, database.ChatModelConfig{
		OrganizationID: org.ID,
	})
	chat := dbgen.Chat(t, rawDB, database.Chat{
		OrganizationID:    org.ID,
		OwnerID:           user.ID,
		LastModelConfigID: chatModel.ID,
	})
	msg := dbgen.ChatMessage(t, rawDB, database.ChatMessage{
		ChatID:        chat.ID,
		CreatedBy:     uuid.NullUUID{UUID: user.ID, Valid: true},
		ModelConfigID: uuid.NullUUID{UUID: chatModel.ID, Valid: true},
		Role:          database.ChatMessageRoleUser,
		Visibility:    database.ChatMessageVisibilityBoth,
		Content: pqtype.NullRawMessage{
			RawMessage: json.RawMessage(fmt.Sprintf(`[{"type":"text","text":%q}]`, "isolated backfill message")),
			Valid:      true,
		},
	})

	simulatedErr := xerrors.New("transient audit log delete failure")
	store := failingAuditLogStore{Store: rawDB, err: simulatedErr}

	clk := quartz.NewMock(t)
	clk.Set(now)
	const retentionWindow = 7 * 24 * time.Hour
	inst := &instance{
		logger: testutil.Logger(t),
		vals: &codersdk.DeploymentValues{
			Retention: codersdk.RetentionConfig{
				APIKeys:   serpent.Duration(retentionWindow),
				AuditLogs: serpent.Duration(retentionWindow),
			},
		},
		clk:                          clk,
		chatSearchBackfillBatchSize:  chatSearchBackfillBatchSize,
		chatSearchBackfillMaxBatches: chatSearchBackfillMaxBatches,
	}

	err := inst.purgeTick(dbauthz.AsDBPurge(ctx), store, now)
	require.ErrorIs(t, err, simulatedErr)

	// Independent retention domain (expired API keys) must still commit.
	_, err = rawDB.GetAPIKeyByID(ctx, expiredKey.ID)
	require.ErrorIs(t, err, sql.ErrNoRows, "expired API key should be deleted despite audit log purge failure")

	// Independent chat search backfill must still commit.
	var searchTsvIsNull bool
	err = sqlDB.QueryRowContext(ctx, `SELECT search_tsv IS NULL FROM chat_messages WHERE id = $1`, msg.ID).Scan(&searchTsvIsNull)
	require.NoError(t, err)
	require.False(t, searchTsvIsNull, "chat search backfill should commit despite audit log purge failure")

	// Audit log row remains untouched because its step errored and rolled back.
	logs, err := rawDB.GetAuditLogsOffset(ctx, database.GetAuditLogsOffsetParams{LimitOpt: 10})
	require.NoError(t, err)
	var foundAudit bool
	for _, l := range logs {
		if l.AuditLog.ID == auditLog.ID {
			foundAudit = true
			break
		}
	}
	require.True(t, foundAudit, "audit log should still exist after DeleteOldAuditLogs failure")
}

func TestDBPurgeStaleReindexPeriodicRecheck(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitLong)
	rawDB, _, sqlDB := dbtestutil.NewDBWithSQLDB(t)

	org := dbgen.Organization(t, rawDB, database.Organization{})
	user := dbgen.User(t, rawDB, database.User{})
	chatModel := dbgen.ChatModelConfig(t, rawDB, database.ChatModelConfig{
		OrganizationID: org.ID,
	})
	chat := dbgen.Chat(t, rawDB, database.Chat{
		OrganizationID:    org.ID,
		OwnerID:           user.ID,
		LastModelConfigID: chatModel.ID,
	})
	msg := dbgen.ChatMessage(t, rawDB, database.ChatMessage{
		ChatID:        chat.ID,
		CreatedBy:     uuid.NullUUID{UUID: user.ID, Valid: true},
		ModelConfigID: uuid.NullUUID{UUID: chatModel.ID, Valid: true},
		Role:          database.ChatMessageRoleUser,
		Visibility:    database.ChatMessageVisibilityBoth,
		Content: pqtype.NullRawMessage{
			RawMessage: json.RawMessage(fmt.Sprintf(`[{"type":"text","text":%q}]`, "rolling upgrade stale vector")),
			Valid:      true,
		},
	})

	makeStale := func() {
		_, execErr := sqlDB.ExecContext(ctx, `
			UPDATE chat_messages
			SET search_tsv = to_tsvector('simple', chat_message_search_text(content)),
			    search_tsv_config = NULL
			WHERE id = $1`, msg.ID)
		require.NoError(t, execErr)
	}
	countStale := func() int {
		var count int
		scanErr := sqlDB.QueryRowContext(ctx, `
			SELECT COUNT(*) FROM chat_messages
			WHERE id = $1
			  AND search_tsv IS NOT NULL
			  AND search_tsv_config IS DISTINCT FROM 'english'`, msg.ID).Scan(&count)
		require.NoError(t, scanErr)
		return count
	}

	makeStale()
	require.Equal(t, 1, countStale())

	clk := quartz.NewMock(t)
	now := time.Date(2025, 1, 15, 7, 30, 0, 0, time.UTC)
	clk.Set(now)

	inst := &instance{
		logger:                       testutil.Logger(t),
		vals:                         &codersdk.DeploymentValues{},
		clk:                          clk,
		chatSearchBackfillBatchSize:  chatSearchBackfillBatchSize,
		chatSearchBackfillMaxBatches: chatSearchBackfillMaxBatches,
	}

	// First tick drains the stale vector and latches off for normal 10m ticks.
	require.NoError(t, inst.purgeTick(dbauthz.AsDBPurge(ctx), rawDB, clk.Now()))
	require.Equal(t, 0, countStale())

	makeStale()
	clk.Set(now.Add(delay))
	require.NoError(t, inst.purgeTick(dbauthz.AsDBPurge(ctx), rawDB, clk.Now()))
	require.Equal(t, 1, countStale(), "stale scan stays latched off within recheck interval")

	// After the recheck interval elapses, purgeTick re-checks and repairs stale rows.
	clk.Set(now.Add(chatSearchStaleRecheckInterval))
	require.NoError(t, inst.purgeTick(dbauthz.AsDBPurge(ctx), rawDB, clk.Now()))
	require.Equal(t, 0, countStale(), "stale scan must re-run after recheck interval")
}
