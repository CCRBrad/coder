package agentapi_test

import (
	"context"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/sync/errgroup"
	"google.golang.org/protobuf/types/known/timestamppb"

	agentproto "github.com/coder/coder/v2/agent/proto"
	"github.com/coder/coder/v2/coderd/agentapi"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbauthz"
	"github.com/coder/coder/v2/coderd/database/dbgen"
	"github.com/coder/coder/v2/coderd/database/dbtestutil"
	"github.com/coder/coder/v2/coderd/database/dbtime"
	"github.com/coder/coder/v2/coderd/rbac"
	"github.com/coder/coder/v2/coderd/wspubsub"
	"github.com/coder/coder/v2/testutil"
	"github.com/coder/quartz"
)

func TestPrebuildClaimRefreshesOwnerID(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitLong)
	logger := testutil.Logger(t)
	rawDB, _, sqlDB := dbtestutil.NewDBWithSQLDB(t)

	accessControlStore := &atomic.Pointer[dbauthz.AccessControlStore]{}
	var acs dbauthz.AccessControlStore = dbauthz.AGPLTemplateAccessControlStore{}
	accessControlStore.Store(&acs)
	authzDB := dbauthz.New(rawDB, rbac.NewStrictCachingAuthorizer(prometheus.NewRegistry()), logger, accessControlStore)

	org := dbgen.Organization(t, rawDB, database.Organization{})
	claimedUser := dbgen.User(t, rawDB, database.User{})
	tpl := dbgen.Template(t, rawDB, database.Template{
		OrganizationID: org.ID,
		CreatedBy:      claimedUser.ID,
	})
	tplVersion := dbgen.TemplateVersion(t, rawDB, database.TemplateVersion{
		TemplateID:     uuid.NullUUID{Valid: true, UUID: tpl.ID},
		OrganizationID: org.ID,
		CreatedBy:      claimedUser.ID,
	})
	workspace := dbgen.Workspace(t, rawDB, database.WorkspaceTable{
		OrganizationID: org.ID,
		TemplateID:     tpl.ID,
		OwnerID:        database.PrebuildsSystemUserID,
	})
	job := dbgen.ProvisionerJob(t, rawDB, nil, database.ProvisionerJob{
		Type:           database.ProvisionerJobTypeWorkspaceBuild,
		OrganizationID: org.ID,
	})
	build := dbgen.WorkspaceBuild(t, rawDB, database.WorkspaceBuild{
		JobID:             job.ID,
		WorkspaceID:       workspace.ID,
		TemplateVersionID: tplVersion.ID,
	})
	resource := dbgen.WorkspaceResource(t, rawDB, database.WorkspaceResource{
		JobID: build.JobID,
	})
	agent := dbgen.WorkspaceAgent(t, rawDB, database.WorkspaceAgent{
		ResourceID: resource.ID,
	})

	clock := quartz.NewMock(t)
	refreshTrap := clock.Trap().TickerFunc("cache_refresh")
	defer refreshTrap.Close()

	authCtx, cancelAuth := context.WithCancel(ctx)
	defer cancelAuth()
	//nolint:gocritic // Test harness simulates an authenticated agent connection context.
	systemAuthCtx := dbauthz.AsSystemRestricted(authCtx)
	memberCtx := func(userID uuid.UUID) context.Context {
		return dbauthz.As(ctx, rbac.Subject{
			ID:     userID.String(),
			Roles:  rbac.RoleIdentifiers{rbac.RoleMember()},
			Groups: []string{},
			Scope:  rbac.ScopeAll,
		})
	}

	var (
		pubMu        sync.Mutex
		publishedFor []uuid.UUID
	)
	api := agentapi.New(agentapi.Options{
		AgentID:           agent.ID,
		OwnerID:           database.PrebuildsSystemUserID,
		WorkspaceID:       workspace.ID,
		OrganizationID:    org.ID,
		TemplateVersionID: tplVersion.ID,
		WorkspaceBuildID:  build.ID,
		AuthenticatedCtx:  systemAuthCtx,
		Log:               logger,
		Clock:             clock,
		Database:          authzDB,
		PublishWorkspaceUpdateFn: func(_ context.Context, userID uuid.UUID, _ wspubsub.WorkspaceEvent) {
			pubMu.Lock()
			defer pubMu.Unlock()
			publishedFor = append(publishedFor, userID)
		},
	}, database.Workspace{
		ID:             workspace.ID,
		OrganizationID: org.ID,
		TemplateID:     tpl.ID,
		OwnerID:        database.PrebuildsSystemUserID,
		Name:           workspace.Name,
	}, agent)

	// Wait until startCacheRefreshLoop registers its ticker before advancing time.
	refreshTrap.MustWait(ctx).Release(ctx)

	// Before prebuild claim: SubAgentAPI, BoundaryLogsAPI, and publishWorkspaceUpdate
	// observe the initial prebuild system owner ID.
	_, err := api.ListSubAgents(ctx, &agentproto.ListSubAgentsRequest{})
	require.NoError(t, err)

	_, err = api.UpdateLifecycle(systemAuthCtx, &agentproto.UpdateLifecycleRequest{
		Lifecycle: &agentproto.Lifecycle{State: agentproto.Lifecycle_STARTING},
	})
	require.NoError(t, err)

	beforeSessionID := uuid.New()
	_, err = api.ReportBoundaryLogs(memberCtx(database.PrebuildsSystemUserID), newBoundaryLogsRequest(beforeSessionID, dbtime.Now()))
	require.NoError(t, err)

	beforeSess, err := rawDB.GetBoundarySessionByID(ctx, beforeSessionID)
	require.NoError(t, err)
	require.Equal(t, uuid.NullUUID{UUID: database.PrebuildsSystemUserID, Valid: true}, beforeSess.OwnerID)

	beforeLogs, err := rawDB.ListBoundaryLogsBySessionID(ctx, database.ListBoundaryLogsBySessionIDParams{
		SessionID: beforeSessionID,
	})
	require.NoError(t, err)
	require.Len(t, beforeLogs, 1)
	require.Equal(t, uuid.NullUUID{UUID: database.PrebuildsSystemUserID, Valid: true}, beforeLogs[0].OwnerID)

	pubMu.Lock()
	require.Equal(t, []uuid.UUID{database.PrebuildsSystemUserID}, publishedFor)
	publishedFor = nil
	pubMu.Unlock()

	// Simulate claiming the prebuild workspace in the database.
	_, err = sqlDB.ExecContext(ctx, `UPDATE workspaces SET owner_id = $1, name = $2 WHERE id = $3`,
		claimedUser.ID, "claimed-workspace", workspace.ID)
	require.NoError(t, err)

	// Exercise concurrent readers under -race while the cache refresh ticks.
	var eg errgroup.Group
	for range 4 {
		eg.Go(func() error {
			for range 5 {
				// Ignore transient NotAuthorizedError before refresh completes.
				_, _ = api.ListSubAgents(ctx, &agentproto.ListSubAgentsRequest{})
				if _, callErr := api.UpdateLifecycle(systemAuthCtx, &agentproto.UpdateLifecycleRequest{
					Lifecycle: &agentproto.Lifecycle{State: agentproto.Lifecycle_READY},
				}); callErr != nil {
					return callErr
				}
			}
			return nil
		})
	}

	clock.Advance(5 * time.Minute).MustWait(ctx)
	require.NoError(t, eg.Wait())

	// After cache refresh: all three surfaces must observe claimedUser.ID.
	pubMu.Lock()
	publishedFor = nil
	pubMu.Unlock()

	subResp, err := api.CreateSubAgent(ctx, &agentproto.CreateSubAgentRequest{
		Name:      "claimed-subagent",
		Directory: "/tmp",
	})
	require.NoError(t, err, "SubAgentAPI should authorize using the claimed owner ID")
	require.NotNil(t, subResp.GetAgent())

	listResp, err := api.ListSubAgents(ctx, &agentproto.ListSubAgentsRequest{})
	require.NoError(t, err)
	require.Len(t, listResp.GetAgents(), 1)

	_, err = api.UpdateLifecycle(systemAuthCtx, &agentproto.UpdateLifecycleRequest{
		Lifecycle: &agentproto.Lifecycle{State: agentproto.Lifecycle_READY},
	})
	require.NoError(t, err)

	pubMu.Lock()
	assert.Equal(t, []uuid.UUID{claimedUser.ID}, publishedFor)
	pubMu.Unlock()

	afterSessionID := uuid.New()
	_, err = api.ReportBoundaryLogs(memberCtx(claimedUser.ID), newBoundaryLogsRequest(afterSessionID, dbtime.Now()))
	require.NoError(t, err)

	afterSess, err := rawDB.GetBoundarySessionByID(ctx, afterSessionID)
	require.NoError(t, err)
	require.Equal(t, uuid.NullUUID{UUID: claimedUser.ID, Valid: true}, afterSess.OwnerID)

	afterLogs, err := rawDB.ListBoundaryLogsBySessionID(ctx, database.ListBoundaryLogsBySessionIDParams{
		SessionID: afterSessionID,
	})
	require.NoError(t, err)
	require.Len(t, afterLogs, 1)
	require.Equal(t, uuid.NullUUID{UUID: claimedUser.ID, Valid: true}, afterLogs[0].OwnerID)
}

func newBoundaryLogsRequest(sessionID uuid.UUID, now time.Time) *agentproto.ReportBoundaryLogsRequest {
	return &agentproto.ReportBoundaryLogsRequest{
		SessionId:           sessionID.String(),
		ConfinedProcessName: "bash",
		Logs: []*agentproto.BoundaryLog{
			{
				Allowed:        true,
				Time:           timestamppb.New(now),
				SequenceNumber: 0,
				Resource: &agentproto.BoundaryLog_HttpRequest_{
					HttpRequest: &agentproto.BoundaryLog_HttpRequest{
						Method: "GET",
						Url:    "https://example.com",
					},
				},
			},
		},
	}
}
