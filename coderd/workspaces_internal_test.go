package coderd

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbgen"
	"github.com/coder/coder/v2/coderd/database/dbtestutil"
	"github.com/coder/coder/v2/coderd/httpmw"
	"github.com/coder/coder/v2/codersdk"
	"github.com/coder/coder/v2/testutil"
)

func TestNormalizeUsageAppName(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name    string
		appName string
		want    string
	}{
		{"Empty", "", ""},
		{"Whitespace", "   \t\n ", ""},
		{"NullBytes", "\x00\x00", ""},
		// Control characters carry no name, so they must read as an absent
		// app name rather than a session under the unknown family.
		{"ControlOnly", "\x1b\x07\x01", ""},
		{"ControlAndWhitespace", " \x1b \x07\t", ""},
		{"EscapeSequenceKeepsPrintableText", "\x1b[31m", "[31m"},
		{"Normalized", "Some-Future-IDE", "some_future_ide"},
		{"ControlStripped", "cur\x1bsor", "cursor"},
		{"LongWhitespace", strings.Repeat(" ", 300), ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			require.Equal(t, tc.want, normalizeUsageAppName(tc.appName))
		})
	}
}

type nilUserAPIKeyStore struct {
	database.Store
	realUserID uuid.UUID
}

func (s nilUserAPIKeyStore) GetAPIKeyByID(ctx context.Context, id string) (database.APIKey, error) {
	key, err := s.Store.GetAPIKeyByID(ctx, id)
	if err == nil {
		key.UserID = uuid.Nil
	}
	return key, err
}

func (s nilUserAPIKeyStore) GetUserByID(ctx context.Context, id uuid.UUID) (database.User, error) {
	if id == uuid.Nil {
		return s.Store.GetUserByID(ctx, s.realUserID)
	}
	return s.Store.GetUserByID(ctx, id)
}

func (s nilUserAPIKeyStore) GetAuthorizationUserRoles(ctx context.Context, userID uuid.UUID) (database.GetAuthorizationUserRolesRow, error) {
	if userID == uuid.Nil {
		return s.Store.GetAuthorizationUserRoles(ctx, s.realUserID)
	}
	return s.Store.GetAuthorizationUserRoles(ctx, userID)
}

func TestWatchWorkspace_ConvertErrorReturnsWithoutTrailingDataEvent(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitLong)
	db, ps := dbtestutil.NewDB(t)

	org := dbgen.Organization(t, db, database.Organization{})
	user := dbgen.User(t, db, database.User{})
	_ = dbgen.OrganizationMember(t, db, database.OrganizationMember{
		OrganizationID: org.ID,
		UserID:         user.ID,
	})
	job := dbgen.ProvisionerJob(t, db, nil, database.ProvisionerJob{
		OrganizationID: org.ID,
		Type:           database.ProvisionerJobTypeTemplateVersionImport,
		Provisioner:    database.ProvisionerTypeEcho,
	})
	tv := dbgen.TemplateVersion(t, db, database.TemplateVersion{
		OrganizationID: org.ID,
		JobID:          job.ID,
		CreatedBy:      user.ID,
	})
	tpl := dbgen.Template(t, db, database.Template{
		OrganizationID:  org.ID,
		ActiveVersionID: tv.ID,
		CreatedBy:       user.ID,
	})
	ws := dbgen.Workspace(t, db, database.WorkspaceTable{
		OwnerID:        user.ID,
		OrganizationID: org.ID,
		TemplateID:     tpl.ID,
	})
	buildJob := dbgen.ProvisionerJob(t, db, nil, database.ProvisionerJob{
		OrganizationID: org.ID,
		InitiatorID:    user.ID,
		Type:           database.ProvisionerJobTypeWorkspaceBuild,
		Provisioner:    database.ProvisionerTypeEcho,
	})
	_ = dbgen.WorkspaceBuild(t, db, database.WorkspaceBuild{
		WorkspaceID:       ws.ID,
		TemplateVersionID: tv.ID,
		JobID:             buildJob.ID,
		InitiatorID:       user.ID,
	})
	_, token := dbgen.APIKey(t, db, database.APIKey{
		UserID: user.ID,
	})

	wrappedDB := nilUserAPIKeyStore{Store: db, realUserID: user.ID}
	api := &API{
		Options: &Options{
			Database: wrappedDB,
			Pubsub:   ps,
			Logger:   testutil.Logger(t),
		},
	}

	reqCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	wsRow, err := db.GetWorkspaceByID(ctx, ws.ID)
	require.NoError(t, err)

	req := httptest.NewRequestWithContext(reqCtx, http.MethodGet, "/api/v2/workspaces/"+ws.ID.String()+"/watch", nil)
	req.Header.Set(codersdk.SessionTokenHeader, token)
	req = req.WithContext(httpmw.WithWorkspaceParam(req.Context(), wsRow))

	var events []codersdk.ServerSentEvent
	var eventsMu sync.Mutex
	var closeOnce sync.Once
	senderClosed := make(chan struct{})
	connect := func(_ http.ResponseWriter, _ *http.Request) (func(codersdk.ServerSentEvent) error, <-chan struct{}, error) {
		return func(ev codersdk.ServerSentEvent) error {
			eventsMu.Lock()
			events = append(events, ev)
			eventsMu.Unlock()
			if ev.Type == codersdk.ServerSentEventTypeError {
				closeOnce.Do(func() {
					cancel()
					close(senderClosed)
				})
			}
			return nil
		}, senderClosed, nil
	}

	handler := httpmw.ExtractAPIKeyMW(httpmw.ExtractAPIKeyConfig{
		DB:                          wrappedDB,
		DisableSessionExpiryRefresh: true,
	})(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		api.watchWorkspace(rw, r, connect)
	}))

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	require.Equal(t, http.StatusOK, rec.Code, "body: %s", rec.Body.String())

	eventsMu.Lock()
	defer eventsMu.Unlock()
	var errEvents, dataEvents int
	for _, ev := range events {
		switch ev.Type {
		case codersdk.ServerSentEventTypeError:
			errEvents++
			resp, ok := ev.Data.(codersdk.Response)
			require.True(t, ok)
			require.Equal(t, "Internal error converting workspace.", resp.Message)
		case codersdk.ServerSentEventTypeData:
			dataEvents++
		}
	}
	require.Equal(t, 1, errEvents, "expected convertWorkspace error event, got events=%+v", events)
	require.Zero(t, dataEvents, "expected no trailing data event after convertWorkspace error, got events=%+v", events)
}
