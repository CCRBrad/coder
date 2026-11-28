package agentapi_test

import (
	"context"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/stretchr/testify/require"
	"go.uber.org/mock/gomock"
	"google.golang.org/protobuf/types/known/timestamppb"

	agentproto "github.com/coder/coder/v2/agent/proto"
	"github.com/coder/coder/v2/coderd/agentapi"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbauthz"
	"github.com/coder/coder/v2/coderd/database/dbgen"
	"github.com/coder/coder/v2/coderd/database/dbmock"
	"github.com/coder/coder/v2/coderd/database/dbtestutil"
	"github.com/coder/coder/v2/coderd/database/dbtime"
	"github.com/coder/coder/v2/coderd/rbac"
	"github.com/coder/coder/v2/testutil"
	"github.com/coder/quartz"
)

func TestScriptCompleted(t *testing.T) {
	t.Parallel()

	tests := []struct {
		scriptID     uuid.UUID
		timing       *agentproto.Timing
		expectInsert bool
		expectStatus database.WorkspaceAgentScriptTimingStatus
		expectError  string
	}{
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusOk,
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_STOP,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusOk,
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_CRON,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusOk,
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_TIMED_OUT,
				ExitCode: 255,
			},
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusTimedOut,
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_EXIT_FAILURE,
				ExitCode: 1,
			},
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusExitFailure,
		},
		{
			// Equal start and end passes the start-after-end check.
			scriptID: uuid.New(),
			timing: func() *agentproto.Timing {
				at := timestamppb.New(dbtime.Now())
				return &agentproto.Timing{
					Stage:    agentproto.Timing_START,
					Start:    at,
					End:      at,
					Status:   agentproto.Timing_SKIPPED,
					ExitCode: 0,
				}
			}(),
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusSkipped,
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_CANCELED,
				ExitCode: 255,
			},
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusCanceled,
		},
		{
			scriptID: uuid.New(),
			timing: func() *agentproto.Timing {
				at := timestamppb.New(dbtime.Now())
				return &agentproto.Timing{
					Stage:    agentproto.Timing_START,
					Start:    at,
					End:      at,
					Status:   agentproto.Timing_CANCELED,
					ExitCode: 0,
				}
			}(),
			expectInsert: true,
			expectStatus: database.WorkspaceAgentScriptTimingStatusCanceled,
		},
		{
			// A status this coderd does not know fails before the insert.
			// The value sits far outside the enum so a seventh status
			// does not turn this row into a known one.
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_Status(1000),
				ExitCode: 0,
			},
			expectInsert: false,
			expectError:  "unknown script timing status",
		},
		{
			// An unknown stage fails before reaching Postgres.
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_Stage(1000),
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: false,
			expectError:  "unknown script timing stage",
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    nil,
				End:      timestamppb.New(dbtime.Now().Add(time.Second)),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: false,
			expectError:  "script start time is required and cannot be zero",
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      nil,
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: false,
			expectError:  "script end time is required and cannot be zero",
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(time.Time{}),
				End:      timestamppb.New(dbtime.Now()),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: false,
			expectError:  "script start time is required and cannot be zero",
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(time.Time{}),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: false,
			expectError:  "script end time is required and cannot be zero",
		},
		{
			scriptID: uuid.New(),
			timing: &agentproto.Timing{
				Stage:    agentproto.Timing_START,
				Start:    timestamppb.New(dbtime.Now()),
				End:      timestamppb.New(dbtime.Now().Add(-time.Second)),
				Status:   agentproto.Timing_OK,
				ExitCode: 0,
			},
			expectInsert: false,
			expectError:  "script start time cannot be after end time",
		},
	}

	agentID := uuid.New()
	for _, tt := range tests {
		// Setup the script ID
		tt.timing.ScriptId = tt.scriptID[:]

		mDB := dbmock.NewMockStore(gomock.NewController(t))
		if tt.expectInsert {
			mDB.EXPECT().GetWorkspaceAgentScriptsByAgentIDs(gomock.Any(), []uuid.UUID{agentID}).
				Return([]database.GetWorkspaceAgentScriptsByAgentIDsRow{
					{ID: tt.scriptID, WorkspaceAgentID: agentID},
				}, nil)
			mDB.EXPECT().InsertWorkspaceAgentScriptTimings(gomock.Any(), database.InsertWorkspaceAgentScriptTimingsParams{
				ScriptID:  tt.scriptID,
				Stage:     protoScriptTimingStageToDatabase(tt.timing.Stage),
				Status:    tt.expectStatus,
				StartedAt: tt.timing.Start.AsTime(),
				EndedAt:   tt.timing.End.AsTime(),
				ExitCode:  tt.timing.ExitCode,
			})
		}

		api := &agentapi.ScriptsAPI{AgentID: agentID, Database: mDB}
		_, err := api.ScriptCompleted(context.Background(), &agentproto.WorkspaceAgentScriptCompletedRequest{
			Timing: tt.timing,
		})
		if tt.expectError != "" {
			require.Contains(t, err.Error(), tt.expectError, "expected error did not match")
		} else {
			require.NoError(t, err, "expected no error but got one")
		}
	}
}

func protoScriptTimingStageToDatabase(stage agentproto.Timing_Stage) database.WorkspaceAgentScriptTimingStage {
	var dbStage database.WorkspaceAgentScriptTimingStage
	switch stage {
	case agentproto.Timing_START:
		dbStage = database.WorkspaceAgentScriptTimingStageStart
	case agentproto.Timing_STOP:
		dbStage = database.WorkspaceAgentScriptTimingStageStop
	case agentproto.Timing_CRON:
		dbStage = database.WorkspaceAgentScriptTimingStageCron
	}
	return dbStage
}

func TestScriptCompleted_CrossAgentRejected(t *testing.T) {
	t.Parallel()

	ctx, cancel := context.WithCancel(testutil.Context(t, testutil.WaitShort))
	defer cancel()

	db, _ := dbtestutil.NewDB(t)
	org := dbgen.Organization(t, db, database.Organization{})
	user := dbgen.User(t, db, database.User{})
	tmpl := dbgen.Template(t, db, database.Template{
		OrganizationID: org.ID,
		CreatedBy:      user.ID,
	})
	tmplVer := dbgen.TemplateVersion(t, db, database.TemplateVersion{
		TemplateID:     uuid.NullUUID{Valid: true, UUID: tmpl.ID},
		OrganizationID: org.ID,
		CreatedBy:      user.ID,
	})

	createAgent := func(wsName string) (database.Workspace, database.WorkspaceAgent, database.WorkspaceBuild) {
		wsTbl := dbgen.Workspace(t, db, database.WorkspaceTable{
			OrganizationID: org.ID,
			TemplateID:     tmpl.ID,
			OwnerID:        user.ID,
			Name:           wsName,
		})
		ws, err := db.GetWorkspaceByID(ctx, wsTbl.ID)
		require.NoError(t, err)
		job := dbgen.ProvisionerJob(t, db, nil, database.ProvisionerJob{
			Type:           database.ProvisionerJobTypeWorkspaceBuild,
			OrganizationID: org.ID,
		})
		build := dbgen.WorkspaceBuild(t, db, database.WorkspaceBuild{
			JobID:             job.ID,
			WorkspaceID:       ws.ID,
			TemplateVersionID: tmplVer.ID,
		})
		res := dbgen.WorkspaceResource(t, db, database.WorkspaceResource{
			JobID: build.JobID,
		})
		agent := dbgen.WorkspaceAgent(t, db, database.WorkspaceAgent{
			ResourceID: res.ID,
		})
		return ws, agent, build
	}

	ws1, agent1, _ := createAgent("ws-one")
	_, agent2, build2 := createAgent("ws-two")

	scripts2 := dbgen.WorkspaceAgentScripts(t, db, 1, database.WorkspaceAgentScript{
		WorkspaceAgentID: agent2.ID,
	})
	require.Len(t, scripts2, 1)

	log := testutil.Logger(t)
	auth := rbac.NewStrictCachingAuthorizer(prometheus.NewRegistry())
	acsPtr := &atomic.Pointer[dbauthz.AccessControlStore]{}
	var acs dbauthz.AccessControlStore = dbauthz.AGPLTemplateAccessControlStore{}
	acsPtr.Store(&acs)
	authzDB := dbauthz.New(db, auth, log, acsPtr)

	api1 := agentapi.New(agentapi.Options{
		AgentID:          agent1.ID,
		OwnerID:          user.ID,
		WorkspaceID:      ws1.ID,
		OrganizationID:   org.ID,
		AuthenticatedCtx: ctx,
		Log:              log,
		Clock:            quartz.NewMock(t),
		Database:         authzDB,
	}, ws1, agent1)

	now := dbtime.Now()
	_, err := api1.ScriptCompleted(ctx, &agentproto.WorkspaceAgentScriptCompletedRequest{
		Timing: &agentproto.Timing{
			ScriptId: scripts2[0].ID[:],
			Stage:    agentproto.Timing_START,
			Start:    timestamppb.New(now),
			End:      timestamppb.New(now.Add(time.Second)),
			Status:   agentproto.Timing_OK,
			ExitCode: 0,
		},
	})
	require.Error(t, err)

	timings, err := db.GetWorkspaceAgentScriptTimingsByBuildID(ctx, build2.ID)
	require.NoError(t, err)
	require.Empty(t, timings, "cross-agent ScriptCompleted must not persist timings for another agent's script")
}
