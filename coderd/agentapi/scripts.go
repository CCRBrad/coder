package agentapi

import (
	"context"

	"github.com/google/uuid"
	"golang.org/x/xerrors"
	"google.golang.org/grpc/codes"
	"storj.io/drpc/drpcerr"

	agentproto "github.com/coder/coder/v2/agent/proto"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbauthz"
)

type ScriptsAPI struct {
	AgentID  uuid.UUID
	Database database.Store
}

func (s *ScriptsAPI) ScriptCompleted(ctx context.Context, req *agentproto.WorkspaceAgentScriptCompletedRequest) (*agentproto.WorkspaceAgentScriptCompletedResponse, error) {
	res := &agentproto.WorkspaceAgentScriptCompletedResponse{}

	if s.AgentID == uuid.Nil {
		return nil, drpcerr.WithCode(xerrors.New("agent id is required"), uint64(codes.InvalidArgument))
	}

	if req.GetTiming() == nil {
		return nil, xerrors.New("script timing is required")
	}

	scriptID, err := uuid.FromBytes(req.GetTiming().GetScriptId())
	if err != nil {
		return nil, xerrors.Errorf("script id from bytes: %w", err)
	}

	scriptStart := req.GetTiming().GetStart()
	if !scriptStart.IsValid() || scriptStart.AsTime().IsZero() {
		return nil, xerrors.New("script start time is required and cannot be zero")
	}

	scriptEnd := req.GetTiming().GetEnd()
	if !scriptEnd.IsValid() || scriptEnd.AsTime().IsZero() {
		return nil, xerrors.New("script end time is required and cannot be zero")
	}

	if scriptStart.AsTime().After(scriptEnd.AsTime()) {
		return nil, xerrors.New("script start time cannot be after end time")
	}

	var stage database.WorkspaceAgentScriptTimingStage
	switch req.Timing.Stage {
	case agentproto.Timing_START:
		stage = database.WorkspaceAgentScriptTimingStageStart
	case agentproto.Timing_STOP:
		stage = database.WorkspaceAgentScriptTimingStageStop
	case agentproto.Timing_CRON:
		stage = database.WorkspaceAgentScriptTimingStageCron
	default:
		return nil, xerrors.Errorf("unknown script timing stage %q: the agent may be newer than coderd", req.Timing.Stage.String())
	}

	var status database.WorkspaceAgentScriptTimingStatus
	switch req.Timing.Status {
	case agentproto.Timing_OK:
		status = database.WorkspaceAgentScriptTimingStatusOk
	case agentproto.Timing_EXIT_FAILURE:
		status = database.WorkspaceAgentScriptTimingStatusExitFailure
	case agentproto.Timing_TIMED_OUT:
		status = database.WorkspaceAgentScriptTimingStatusTimedOut
	case agentproto.Timing_PIPES_LEFT_OPEN:
		status = database.WorkspaceAgentScriptTimingStatusPipesLeftOpen
	case agentproto.Timing_SKIPPED:
		status = database.WorkspaceAgentScriptTimingStatusSkipped
	case agentproto.Timing_CANCELED:
		status = database.WorkspaceAgentScriptTimingStatusCanceled
	default:
		// Without this the empty value reaches Postgres and fails with an
		// enum error that does not say where it came from.
		return nil, xerrors.Errorf("unknown script timing status %q: the agent may be newer than coderd", req.Timing.Status.String())
	}

	// Verify the script belongs to the calling agent before elevating to insert timings.
	//nolint:gocritic // Reading scripts by agent ID requires system-restricted scope.
	scripts, err := s.Database.GetWorkspaceAgentScriptsByAgentIDs(dbauthz.AsSystemRestricted(ctx), []uuid.UUID{s.AgentID})
	if err != nil {
		return nil, xerrors.Errorf("get workspace agent scripts: %w", err)
	}
	owned := false
	for _, script := range scripts {
		if script.ID == scriptID {
			owned = true
			break
		}
	}
	if !owned {
		return nil, drpcerr.WithCode(xerrors.Errorf("script %q does not belong to agent %q", scriptID, s.AgentID), uint64(codes.PermissionDenied))
	}

	//nolint:gocritic // We need permissions to write to the DB here and we are in the context of the agent.
	ctx = dbauthz.AsProvisionerd(ctx)
	_, err = s.Database.InsertWorkspaceAgentScriptTimings(ctx, database.InsertWorkspaceAgentScriptTimingsParams{
		ScriptID:  scriptID,
		Stage:     stage,
		Status:    status,
		StartedAt: req.Timing.Start.AsTime(),
		EndedAt:   req.Timing.End.AsTime(),
		ExitCode:  req.Timing.ExitCode,
	})
	if err != nil {
		return nil, xerrors.Errorf("insert workspace agent script timings into database: %w", err)
	}

	return res, nil
}
