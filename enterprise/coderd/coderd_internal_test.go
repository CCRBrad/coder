package coderd

import (
	"context"
	"sync/atomic"
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/stretchr/testify/require"
	"golang.org/x/xerrors"

	agplcoderd "github.com/coder/coder/v2/coderd"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/pubsub"
	"github.com/coder/coder/v2/coderd/entitlements"
	"github.com/coder/coder/v2/coderd/rbac"
	"github.com/coder/coder/v2/codersdk"
	"github.com/coder/coder/v2/enterprise/replicasync"
	"github.com/coder/coder/v2/testutil"
	"github.com/coder/quartz"
)

type failingLicenseStore struct {
	database.Store
	fail atomic.Bool
}

func (s *failingLicenseStore) GetUnexpiredLicenses(ctx context.Context) ([]database.License, error) {
	if s.fail.Load() {
		return nil, xerrors.New("transient license query error")
	}
	return s.Store.GetUnexpiredLicenses(ctx)
}

func TestRunEntitlementsLoop_CancelDuringBackoff(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitShort)
	mClock := quartz.NewMock(t)
	ps := pubsub.NewInMemory()
	t.Cleanup(func() {
		_ = ps.Close()
	})

	store := &failingLicenseStore{}
	store.fail.Store(true)

	logger := testutil.Logger(t)
	agplOpts := &agplcoderd.Options{
		Database:          store,
		Logger:            logger,
		Entitlements:      entitlements.New(),
		ReplicaSyncPubsub: ps,
		DeploymentValues:  &codersdk.DeploymentValues{},
		Clock:             mClock,
	}
	api := &API{
		AGPL: &agplcoderd.API{
			Options: agplOpts,
			HTTPAuth: &agplcoderd.HTTPAuthorizer{
				Authorizer: rbac.NewStrictAuthorizer(prometheus.NewRegistry()),
				Logger:     logger,
			},
		},
		Options: &Options{
			Options:                    agplOpts,
			LicenseKeys:                Keys,
			EntitlementsUpdateInterval: 10 * time.Minute,
		},
		replicaManager: &replicasync.Manager{},
	}

	backoffTrap := mClock.Trap().NewTimer("entitlements", "update-backoff")
	defer backoffTrap.Close()

	loopCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	done := make(chan struct{}, 1)
	go func() {
		api.runEntitlementsLoop(loopCtx)
		done <- struct{}{}
	}()

	call := backoffTrap.MustWait(ctx)
	require.Greater(t, call.Duration, time.Duration(0))
	call.MustRelease(ctx)

	cancel()
	testutil.RequireReceive(ctx, t, done)
}
