package migrations_test

import (
	"database/sql"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/testutil"
)

func TestMigration000639SecurityHardeningGuards(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitLong)
	sqlDB := testSQLDB(t)
	stepTo(t, sqlDB, 638)

	hasViewColumn := func(col string) bool {
		var exists bool
		err := sqlDB.QueryRowContext(ctx, `
			SELECT EXISTS (
				SELECT 1
				FROM information_schema.columns
				WHERE table_schema = current_schema()
				  AND table_name = 'group_members_expanded'
				  AND column_name = $1
			)`, col).Scan(&exists)
		require.NoError(t, err)
		return exists
	}

	execSingleTxn := func(filename string) {
		t.Helper()
		rawSQL, err := os.ReadFile(filename)
		require.NoError(t, err)
		tx, err := sqlDB.BeginTx(ctx, nil)
		require.NoError(t, err)
		_, err = tx.ExecContext(ctx, string(rawSQL))
		if err != nil {
			_ = tx.Rollback()
		}
		require.NoError(t, err, "execute %s in single transaction", filename)
		require.NoError(t, tx.Commit())
	}

	// Before 000639, group_members_expanded still projects user_hashed_password.
	require.True(t, hasViewColumn("user_hashed_password"))

	// Seed a regular user and organization/group to verify view & trigger behavior.
	orgID := uuid.New()
	groupID := uuid.New()
	userID := uuid.New()
	_, err := sqlDB.ExecContext(ctx, `
		INSERT INTO organizations (id, name, display_name, description, created_at, updated_at, default_org_member_roles)
		VALUES ($1, 'sec-org', 'sec-org', '', now(), now(), '{}')`, orgID)
	require.NoError(t, err)
	_, err = sqlDB.ExecContext(ctx, `
		INSERT INTO groups (id, name, display_name, organization_id, quota_allowance)
		VALUES ($1, 'sec-group', 'sec-group', $2, 10)`, groupID, orgID)
	require.NoError(t, err)
	_, err = sqlDB.ExecContext(ctx, `
		INSERT INTO users (id, email, username, name, hashed_password, created_at, updated_at)
		VALUES ($1, 'regular@example.com', 'regular', 'Regular', '\xdeadbeef', now(), now())`, userID)
	require.NoError(t, err)
	_, err = sqlDB.ExecContext(ctx, `
		INSERT INTO organization_members (organization_id, user_id, created_at, updated_at)
		VALUES ($1, $2, now(), now())`, orgID, userID)
	require.NoError(t, err)
	_, err = sqlDB.ExecContext(ctx, `
		INSERT INTO group_members (user_id, group_id)
		VALUES ($1, $2)`, userID, groupID)
	require.NoError(t, err)

	// Apply 000639 up inside a single pgTxnDriver-equivalent transaction.
	execSingleTxn("000639_security_hardening_guards.up.sql")

	// 1. group_members_expanded must omit user_hashed_password and retain non-secret user columns.
	require.False(t, hasViewColumn("user_hashed_password"))
	require.True(t, hasViewColumn("user_id"))
	require.True(t, hasViewColumn("user_username"))
	require.True(t, hasViewColumn("user_email"))
	require.True(t, hasViewColumn("user_is_service_account"))

	var gotUsername, gotGroupName string
	err = sqlDB.QueryRowContext(ctx, `
		SELECT user_username, group_name
		FROM group_members_expanded
		WHERE user_id = $1 AND group_id = $2`, userID, groupID).Scan(&gotUsername, &gotGroupName)
	require.NoError(t, err)
	require.Equal(t, "regular", gotUsername)
	require.Equal(t, "sec-group", gotGroupName)

	// 2. PrebuildsSystemUserID must reject non-telemetry UPDATE and DELETE on users,
	// while permitting metadata-only last_seen_at/updated_at updates from API key middleware.
	_, err = sqlDB.ExecContext(ctx, `
		UPDATE users SET last_seen_at = now(), updated_at = now() WHERE id = $1`, database.PrebuildsSystemUserID)
	require.NoError(t, err)

	_, err = sqlDB.ExecContext(ctx, `
		UPDATE users SET name = 'tampered' WHERE id = $1`, database.PrebuildsSystemUserID)
	require.ErrorContains(t, err, "Cannot modify or delete system users")

	_, err = sqlDB.ExecContext(ctx, `
		DELETE FROM users WHERE id = $1`, database.PrebuildsSystemUserID)
	require.ErrorContains(t, err, "Cannot modify or delete system users")

	// 3. Regular users can still be updated, and PrebuildsSystemUserID can still receive org/group memberships.
	_, err = sqlDB.ExecContext(ctx, `
		UPDATE users SET name = 'Regular Updated' WHERE id = $1`, userID)
	require.NoError(t, err)

	_, err = sqlDB.ExecContext(ctx, `
		INSERT INTO organization_members (organization_id, user_id, created_at, updated_at)
		VALUES ($1, $2, now(), now())`, orgID, database.PrebuildsSystemUserID)
	require.NoError(t, err)
	_, err = sqlDB.ExecContext(ctx, `
		INSERT INTO group_members (user_id, group_id)
		VALUES ($1, $2)`, database.PrebuildsSystemUserID, groupID)
	require.NoError(t, err)

	// 4. Down migration restores prior view & removes trigger cleanly inside a single transaction.
	execSingleTxn("000639_security_hardening_guards.down.sql")
	require.True(t, hasViewColumn("user_hashed_password"))

	var trigExists bool
	err = sqlDB.QueryRowContext(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM pg_trigger t
			JOIN pg_class c ON c.oid = t.tgrelid
			WHERE c.relname = 'users'
			  AND t.tgname = 'trigger_protect_system_users'
			  AND NOT t.tgisinternal
		)`).Scan(&trigExists)
	require.NoError(t, err)
	require.False(t, trigExists)

	// 5. Re-applying up migration succeeds cleanly.
	execSingleTxn("000639_security_hardening_guards.up.sql")
	require.False(t, hasViewColumn("user_hashed_password"))

	// Clean up test rows via sql.ErrNoRows check not needed; testSQLDB drops DB.
	_ = sql.ErrNoRows
}
