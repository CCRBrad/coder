package agentapi

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/google/uuid"
	"golang.org/x/xerrors"
	"google.golang.org/grpc/codes"
	"storj.io/drpc/drpcerr"

	"cdr.dev/slog/v3"
	agentproto "github.com/coder/coder/v2/agent/proto"
	"github.com/coder/coder/v2/coderd/boundaryusage"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbauthz"
	"github.com/coder/coder/v2/coderd/database/dbtime"
)

const (
	maxBoundaryLogsPerBatch = 1000
	maxEnsuredSessions      = 1024
)

var errBoundarySessionAgentMismatch = xerrors.New("boundary session belongs to a different agent")

// ErrBatchSizeExceeded matches any BatchSizeExceededError via errors.Is.
var ErrBatchSizeExceeded = xerrors.New("boundary logs batch size exceeded")

// BatchSizeExceededError is returned when a ReportBoundaryLogs request
// exceeds maxBoundaryLogsPerBatch. Match it with errors.As for the sizes,
// or errors.Is(err, ErrBatchSizeExceeded) for the category.
type BatchSizeExceededError struct {
	BatchSize int
	MaxSize   int
}

func (e BatchSizeExceededError) Error() string {
	return fmt.Sprintf("batch size %d exceeds maximum of %d", e.BatchSize, e.MaxSize)
}

func (BatchSizeExceededError) Is(target error) bool {
	return target == ErrBatchSizeExceeded
}

type BoundaryLogsAPI struct {
	Log         slog.Logger
	Database    database.Store
	AgentID     uuid.UUID
	WorkspaceID uuid.UUID
	OwnerID     uuid.UUID
	// OwnerIDFn overrides OwnerID when set so long-lived agent connections
	// observe workspace owner changes (such as prebuild claims).
	OwnerIDFn            func() uuid.UUID
	TemplateID           uuid.UUID
	TemplateVersionID    uuid.UUID
	BoundaryUsageTracker *boundaryusage.Tracker

	// mu guards ensuredSessions, which records session IDs already persisted
	// by this connection so repeated batches skip the existence check and
	// insert. The API is one instance per agent connection, so this lives for
	// the session's lifetime and is bounded to maxEnsuredSessions entries.
	mu                  sync.Mutex
	ensuredSessions     map[uuid.UUID]struct{}
	ensuredSessionRing  []uuid.UUID
	ensuredSessionIndex int
}

func (a *BoundaryLogsAPI) ownerID() uuid.UUID {
	if a.OwnerIDFn != nil {
		return a.OwnerIDFn()
	}
	return a.OwnerID
}

func (a *BoundaryLogsAPI) ReportBoundaryLogs(ctx context.Context, req *agentproto.ReportBoundaryLogsRequest) (*agentproto.ReportBoundaryLogsResponse, error) {
	var allowed, denied int64

	if len(req.Logs) == 0 {
		a.Log.Debug(ctx, "empty boundary logs request, skipping")
		return &agentproto.ReportBoundaryLogsResponse{}, nil
	}

	if len(req.Logs) > maxBoundaryLogsPerBatch {
		return nil, BatchSizeExceededError{BatchSize: len(req.Logs), MaxSize: maxBoundaryLogsPerBatch}
	}

	for i, l := range req.Logs {
		if l == nil {
			return nil, drpcerr.WithCode(xerrors.Errorf("boundary log at index %d is required", i), uint64(codes.InvalidArgument))
		}
	}

	now := dbtime.Now()

	// Parse session_id if present. Old boundary clients may not send it,
	// so a missing or invalid session_id disables DB persistence but
	// structured logging and usage tracking still run.
	var sessionID uuid.UUID
	persistEnabled := false
	if raw := req.GetSessionId(); raw != "" {
		parsed, parseErr := uuid.Parse(raw)
		if parseErr != nil {
			a.Log.Warn(ctx, "invalid session_id, persistence disabled for this batch",
				slog.F("raw_session_id", raw),
				slog.Error(parseErr))
		} else {
			sessionID = parsed
			persistEnabled = true
		}
	}

	ownerID := a.ownerID()

	if persistEnabled && !a.sessionEnsured(sessionID) {
		// Lazy-create the boundary session on first log arrival.
		// Ownership mismatches fail closed; transient DB errors allow
		// log persistence to continue and retry session creation later.
		if sessionErr := a.ensureSession(ctx, sessionID, ownerID, req.GetConfinedProcessName(), now); sessionErr != nil {
			if errors.Is(sessionErr, errBoundarySessionAgentMismatch) {
				return nil, sessionErr
			}
			a.Log.Error(ctx, "failed to ensure boundary session",
				slog.F("session_id", sessionID.String()),
				slog.Error(sessionErr))
		} else {
			a.markSessionEnsured(sessionID)
		}
	}

	// Collect batch insert params while iterating.
	batch := database.InsertBoundaryLogsParams{
		SessionID:      sessionID,
		OwnerID:        ownerID,
		ID:             nil,
		SequenceNumber: nil,
		CapturedAt:     nil,
		CreatedAt:      nil,
		Proto:          nil,
		Method:         nil,
		Detail:         nil,
		MatchedRule:    nil,
	}

	for _, l := range req.Logs {
		logTime := now
		if l.Time != nil {
			logTime = l.Time.AsTime()
		}

		switch r := l.Resource.(type) {
		case *agentproto.BoundaryLog_HttpRequest_:
			if r.HttpRequest == nil {
				a.Log.Warn(ctx, "empty http request resource",
					slog.F("workspace_id", a.WorkspaceID.String()))
				continue
			}

			if l.Allowed {
				allowed++
			} else {
				denied++
			}

			fields := []slog.Field{
				slog.F("decision", allowBoolToString(l.Allowed)),
				slog.F("session_id", req.SessionId),
				slog.F("sequence_number", l.SequenceNumber),
				slog.F("workspace_id", a.WorkspaceID.String()),
				slog.F("template_id", a.TemplateID.String()),
				slog.F("template_version_id", a.TemplateVersionID.String()),
				slog.F("http_method", r.HttpRequest.Method),
				slog.F("http_url", r.HttpRequest.Url),
				slog.F("event_time", logTime.Format(time.RFC3339Nano)),
			}
			if l.Allowed {
				fields = append(fields, slog.F("matched_rule", r.HttpRequest.MatchedRule))
			}

			a.Log.With(fields...).Info(ctx, "boundary_request")

			var matchedRule string
			if l.Allowed && r.HttpRequest.MatchedRule != "" {
				matchedRule = r.HttpRequest.MatchedRule
			}
			batch.ID = append(batch.ID, uuid.New())
			batch.SequenceNumber = append(batch.SequenceNumber, l.SequenceNumber)
			batch.CapturedAt = append(batch.CapturedAt, now)
			batch.CreatedAt = append(batch.CreatedAt, logTime)
			batch.Proto = append(batch.Proto, "http")
			batch.Method = append(batch.Method, r.HttpRequest.Method)
			batch.Detail = append(batch.Detail, r.HttpRequest.Url)
			batch.MatchedRule = append(batch.MatchedRule, matchedRule)
		default:
			a.Log.Warn(ctx, "unknown resource type",
				slog.F("workspace_id", a.WorkspaceID.String()))
		}
	}

	// Batch-insert all collected logs in a single query.
	if persistEnabled && len(batch.ID) > 0 {
		if insertErr := a.insertLogs(ctx, batch); insertErr != nil {
			a.Log.Error(ctx, "failed to insert boundary logs",
				slog.F("session_id", sessionID.String()),
				slog.F("count", len(batch.ID)),
				slog.Error(insertErr))
		}
	}

	if a.BoundaryUsageTracker != nil && (allowed > 0 || denied > 0) {
		a.BoundaryUsageTracker.Track(a.WorkspaceID, ownerID, allowed, denied)
	}

	return &agentproto.ReportBoundaryLogsResponse{}, nil
}

// sessionEnsured reports whether this connection has already persisted the
// session, letting repeated batches skip the database round-trip.
func (a *BoundaryLogsAPI) sessionEnsured(sessionID uuid.UUID) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	_, ok := a.ensuredSessions[sessionID]
	return ok
}

// markSessionEnsured records that the session has been persisted, evicting the
// oldest entry once maxEnsuredSessions is reached.
func (a *BoundaryLogsAPI) markSessionEnsured(sessionID uuid.UUID) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.ensuredSessions == nil {
		a.ensuredSessions = make(map[uuid.UUID]struct{})
	}
	if _, ok := a.ensuredSessions[sessionID]; ok {
		return
	}
	if len(a.ensuredSessionRing) < maxEnsuredSessions {
		a.ensuredSessionRing = append(a.ensuredSessionRing, sessionID)
	} else {
		evict := a.ensuredSessionRing[a.ensuredSessionIndex]
		delete(a.ensuredSessions, evict)
		a.ensuredSessionRing[a.ensuredSessionIndex] = sessionID
		a.ensuredSessionIndex = (a.ensuredSessionIndex + 1) % maxEnsuredSessions
	}
	a.ensuredSessions[sessionID] = struct{}{}
}

// ensureSession creates the boundary_sessions row if it does not
// already exist, or verifies that an existing row belongs to this agent.
func (a *BoundaryLogsAPI) ensureSession(ctx context.Context, sessionID, ownerID uuid.UUID, confinedProcess string, now time.Time) error {
	if a.Database == nil {
		return nil
	}

	_, err := a.Database.InsertBoundarySession(ctx, database.InsertBoundarySessionParams{
		ID:                  sessionID,
		WorkspaceAgentID:    a.AgentID,
		OwnerID:             uuid.NullUUID{UUID: ownerID, Valid: true},
		ConfinedProcessName: confinedProcess,
		StartedAt:           now,
		UpdatedAt:           now,
	})
	if err != nil {
		if database.IsUniqueViolation(err, database.UniqueBoundarySessionsPkey) {
			// Verify the colliding session belongs to this agent before reusing it.
			//nolint:gocritic // Reading boundary sessions requires system-restricted scope.
			existing, getErr := a.Database.GetBoundarySessionByID(dbauthz.AsSystemRestricted(ctx), sessionID)
			if getErr != nil {
				return xerrors.Errorf("get existing boundary session: %w", getErr)
			}
			if existing.WorkspaceAgentID != a.AgentID {
				return drpcerr.WithCode(
					xerrors.Errorf("%w: session %q", errBoundarySessionAgentMismatch, sessionID),
					uint64(codes.PermissionDenied),
				)
			}
			a.Log.Debug(ctx, "boundary session already created",
				slog.F("session_id", sessionID.String()))
			return nil
		}
		return xerrors.Errorf("insert boundary session: %w", err)
	}

	return nil
}

// insertLogs persists a batch of boundary log entries.
func (a *BoundaryLogsAPI) insertLogs(ctx context.Context, batch database.InsertBoundaryLogsParams) error {
	if a.Database == nil {
		return nil
	}
	_, err := a.Database.InsertBoundaryLogs(ctx, batch)
	return err
}

//nolint:revive // This stringifies the boolean argument.
func allowBoolToString(b bool) string {
	if b {
		return "allow"
	}
	return "deny"
}
