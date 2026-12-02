package awsiamrds_test

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"net"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
	"go.uber.org/goleak"
	"golang.org/x/xerrors"

	"github.com/coder/coder/v2/cli"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/awsiamrds"
	"github.com/coder/coder/v2/coderd/database/migrations"
	"github.com/coder/coder/v2/coderd/database/pubsub"
	"github.com/coder/coder/v2/testutil"
)

func TestDriver(t *testing.T) {
	t.Parallel()
	// Be sure to set AWS_DEFAULT_REGION to the database region as well.
	// Example:
	// export AWS_DEFAULT_REGION=us-east-2;
	// export DBAWSIAMRDS_TEST_URL="postgres://user@host:5432/dbname";
	dbURL := os.Getenv("DBAWSIAMRDS_TEST_URL")
	if dbURL == "" {
		t.Log("skipping test; no DBAWSIAMRDS_TEST_URL set")
		t.Skip()
	}

	logger := testutil.Logger(t)
	ctx, cancel := context.WithTimeout(context.Background(), testutil.WaitShort)
	defer cancel()

	sqlDriver, err := awsiamrds.Register(ctx, "postgres")
	require.NoError(t, err)

	db, err := cli.ConnectToPostgres(ctx, testutil.Logger(t), sqlDriver, dbURL, migrations.Up)
	require.NoError(t, err)
	defer func() {
		_ = db.Close()
	}()

	i, err := db.QueryContext(ctx, "select 1;")
	require.NoError(t, err)
	defer func() {
		_ = i.Close()
	}()

	require.True(t, i.Next())
	var one int
	require.NoError(t, i.Scan(&one))
	require.Equal(t, 1, one)

	ps, err := pubsub.New(ctx, logger, db, dbURL, nil)
	require.NoError(t, err)
	defer ps.Close()

	gotChan := make(chan struct{})
	subCancel, err := ps.Subscribe("test", func(_ context.Context, _ []byte) {
		close(gotChan)
	})
	require.NoError(t, err)
	defer subCancel()

	err = ps.Publish("test", []byte("hello"))
	require.NoError(t, err)

	select {
	case <-gotChan:
	case <-ctx.Done():
		require.Fail(t, "timed out waiting for message")
	}
}

type mockRDSParentDriver struct {
	onOpen func(dsn string) (driver.Conn, error)
}

func (m *mockRDSParentDriver) Open(dsn string) (driver.Conn, error) {
	return m.onOpen(dsn)
}

type mockDialer struct {
	called bool
}

func (m *mockDialer) Dial(_, _ string) (net.Conn, error) {
	m.called = true
	return nil, xerrors.New("mock dial failed")
}

func (m *mockDialer) DialTimeout(_, _ string, _ time.Duration) (net.Conn, error) {
	m.called = true
	return nil, xerrors.New("mock dial timeout failed")
}

func setMockAWSEnv(t *testing.T) {
	t.Helper()
	t.Setenv("AWS_REGION", "us-east-1")
	t.Setenv("AWS_ACCESS_KEY_ID", "AKIAIOSFODNN7EXAMPLE")
	t.Setenv("AWS_SECRET_ACCESS_KEY", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY")
	t.Setenv("AWS_EC2_METADATA_DISABLED", "true")
}

//nolint:paralleltest // uses t.Setenv via setMockAWSEnv
func TestDriver_OpenRedactsToken(t *testing.T) {
	setMockAWSEnv(t)

	var capturedDSN string
	parentName := "mock-awsiamrds-redact-" + uuid.NewString()
	sql.Register(parentName, &mockRDSParentDriver{
		onOpen: func(dsn string) (driver.Conn, error) {
			capturedDSN = dsn
			return nil, xerrors.New("dial failed")
		},
	})

	rdsDriverName, err := awsiamrds.Register(context.Background(), parentName)
	require.NoError(t, err)

	db, err := sql.Open(rdsDriverName, "")
	require.NoError(t, err)
	t.Cleanup(func() {
		_ = db.Close()
	})

	_, err = db.Driver().Open("postgres://myuser@rds.example.com:5432/coder?sslmode=require")
	require.Error(t, err)

	require.Contains(t, capturedDSN, "X-Amz-Signature=")
	parsed, parseErr := url.Parse(capturedDSN)
	require.NoError(t, parseErr)
	require.NotNil(t, parsed.User)
	token, hasPass := parsed.User.Password()
	require.True(t, hasPass)
	require.NotEmpty(t, token)

	require.Contains(t, err.Error(), "postgres://myuser:xxxxx@rds.example.com:5432/coder?sslmode=require")
	require.NotContains(t, err.Error(), "X-Amz-Signature")
	require.NotContains(t, err.Error(), token)
}

//nolint:paralleltest // uses t.Setenv via setMockAWSEnv
func TestDriver_OpenNilUserNoPanic(t *testing.T) {
	setMockAWSEnv(t)

	parentCalled := false
	parentName := "mock-awsiamrds-niluser-" + uuid.NewString()
	sql.Register(parentName, &mockRDSParentDriver{
		onOpen: func(string) (driver.Conn, error) {
			parentCalled = true
			return nil, xerrors.New("should not be reached")
		},
	})

	rdsDriverName, err := awsiamrds.Register(context.Background(), parentName)
	require.NoError(t, err)

	db, err := sql.Open(rdsDriverName, "")
	require.NoError(t, err)
	t.Cleanup(func() {
		_ = db.Close()
	})

	for _, dsn := range []string{
		"postgres://rds.example.com:5432/coder",
		"postgres://:pass@rds.example.com:5432/coder",
	} {
		require.NotPanics(t, func() {
			_, openErr := db.Driver().Open(dsn)
			require.ErrorContains(t, openErr, "username")
		})
	}
	require.False(t, parentCalled, "parent driver must not be called when username is missing")
}

//nolint:paralleltest // uses t.Setenv via setMockAWSEnv
func TestConnector_PropagatesContext(t *testing.T) {
	setMockAWSEnv(t)

	parentName := "mock-awsiamrds-ctx-" + uuid.NewString()
	sql.Register(parentName, &mockRDSParentDriver{
		onOpen: func(string) (driver.Conn, error) {
			return nil, xerrors.New("not used")
		},
	})

	rdsDriverName, err := awsiamrds.Register(context.Background(), parentName)
	require.NoError(t, err)

	db, err := sql.Open(rdsDriverName, "")
	require.NoError(t, err)
	t.Cleanup(func() {
		_ = db.Close()
	})

	cc, ok := db.Driver().(database.ConnectorCreator)
	require.True(t, ok)

	conn, err := cc.Connector("postgres://myuser@rds.example.com:5432/coder?sslmode=disable")
	require.NoError(t, err)

	dc, ok := conn.(database.DialerConnector)
	require.True(t, ok)
	dialer := &mockDialer{}
	dc.Dialer(dialer)

	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	_, err = dc.Connect(ctx)
	require.Error(t, err)
	require.True(t, errors.Is(err, context.Canceled) || strings.Contains(err.Error(), "context canceled"), "expected context cancellation error, got: %v", err)
}

//nolint:paralleltest // uses t.Setenv via setMockAWSEnv and goleak.VerifyNone
func TestRegister_ClosesTempDB(t *testing.T) {
	setMockAWSEnv(t)
	defer goleak.VerifyNone(t, goleak.IgnoreCurrent())

	parentName := "mock-awsiamrds-closedb-" + uuid.NewString()
	sql.Register(parentName, &mockRDSParentDriver{
		onOpen: func(string) (driver.Conn, error) {
			return nil, xerrors.New("not used")
		},
	})

	_, err := awsiamrds.Register(context.Background(), parentName)
	require.NoError(t, err)
}
