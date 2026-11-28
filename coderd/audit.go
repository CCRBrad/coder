package coderd

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sqlc-dev/pqtype"
	"golang.org/x/xerrors"

	"cdr.dev/slog/v3"
	"github.com/coder/coder/v2/coderd/audit"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/db2sdk"
	"github.com/coder/coder/v2/coderd/database/dbauthz"
	"github.com/coder/coder/v2/coderd/httpapi"
	"github.com/coder/coder/v2/coderd/httpmw"
	"github.com/coder/coder/v2/coderd/rbac/policy"
	"github.com/coder/coder/v2/coderd/searchquery"
	"github.com/coder/coder/v2/codersdk"
)

// Limit the count query to avoid a slow sequential scan due to joins
// on a large table. Set to 0 to disable capping (but also see the note
// in the SQL query).
const auditLogCountCap = 2000

// @Summary Get audit logs
// @ID get-audit-logs
// @Security CoderSessionToken
// @Produce json
// @Tags Audit
// @Param q query string false "Search query"
// @Param limit query int true "Page limit"
// @Param offset query int false "Page offset"
// @Success 200 {object} codersdk.AuditLogResponse
// @Router /api/v2/audit [get]
func (api *API) auditLogs(rw http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	apiKey := httpmw.APIKey(r)

	page, ok := ParsePagination(rw, r)
	if !ok {
		return
	}

	queryStr := r.URL.Query().Get("q")
	filter, countFilter, errs := searchquery.AuditLogs(ctx, api.Database, queryStr)
	if len(errs) > 0 {
		httpapi.Write(ctx, rw, http.StatusBadRequest, codersdk.Response{
			Message:     "Invalid audit search query.",
			Validations: errs,
		})
		return
	}
	// #nosec G115 - Safe conversion as pagination offset is expected to be within int32 range
	filter.OffsetOpt = int32(page.Offset)
	// #nosec G115 - Safe conversion as pagination limit is expected to be within int32 range
	filter.LimitOpt = int32(page.Limit)

	if filter.Username == "me" {
		filter.UserID = apiKey.UserID
		filter.Username = ""
		countFilter.UserID = apiKey.UserID
		countFilter.Username = ""
	}

	countFilter.CountCap = auditLogCountCap
	count, err := api.Database.CountAuditLogs(ctx, countFilter)
	if dbauthz.IsNotAuthorizedError(err) {
		httpapi.Forbidden(rw)
		return
	}
	if err != nil {
		httpapi.InternalServerError(rw, err)
		return
	}
	// If count is 0, then we don't need to query audit logs
	if count == 0 {
		httpapi.Write(ctx, rw, http.StatusOK, codersdk.AuditLogResponse{
			AuditLogs: []codersdk.AuditLog{},
			Count:     0,
			CountCap:  auditLogCountCap,
		})
		return
	}

	dblogs, err := api.Database.GetAuditLogsOffset(ctx, filter)
	if dbauthz.IsNotAuthorizedError(err) {
		httpapi.Forbidden(rw)
		return
	}
	if err != nil {
		httpapi.InternalServerError(rw, err)
		return
	}

	httpapi.Write(ctx, rw, http.StatusOK, codersdk.AuditLogResponse{
		AuditLogs: api.convertAuditLogs(ctx, dblogs),
		Count:     count,
		CountCap:  auditLogCountCap,
	})
}

// @Summary Generate fake audit log
// @ID generate-fake-audit-log
// @Security CoderSessionToken
// @Accept json
// @Tags Audit
// @Param request body codersdk.CreateTestAuditLogRequest true "Audit log request"
// @Success 204
// @Router /api/v2/audit/testgenerate [post]
// @x-apidocgen {"skip": true}
func (api *API) generateFakeAuditLog(rw http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	key := httpmw.APIKey(r)
	user, err := api.Database.GetUserByID(ctx, key.UserID)
	if err != nil {
		httpapi.InternalServerError(rw, err)
		return
	}

	diff, err := json.Marshal(codersdk.AuditDiff{
		"foo": codersdk.AuditDiffField{Old: "bar", New: "baz"},
	})
	if err != nil {
		httpapi.InternalServerError(rw, err)
		return
	}

	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(host)
	if ip4 := ip.To4(); ip4 != nil {
		ip = ip4
	}
	ipNet := pqtype.Inet{}
	if ip != nil {
		ipNet = pqtype.Inet{
			IPNet: net.IPNet{
				IP:   ip,
				Mask: net.CIDRMask(len(ip)*8, len(ip)*8),
			},
			Valid: true,
		}
	}

	var params codersdk.CreateTestAuditLogRequest
	if !httpapi.Read(ctx, rw, r, &params) {
		return
	}
	if params.Action == "" {
		params.Action = codersdk.AuditActionWrite
	}
	if params.ResourceType == "" {
		params.ResourceType = codersdk.ResourceTypeUser
	}
	if params.ResourceID == uuid.Nil {
		params.ResourceID = uuid.New()
	}
	if params.Time.IsZero() {
		params.Time = time.Now()
	}
	if len(params.AdditionalFields) == 0 {
		params.AdditionalFields = json.RawMessage("{}")
	}

	_, err = api.Database.InsertAuditLog(ctx, database.InsertAuditLogParams{
		ID:               uuid.New(),
		Time:             params.Time,
		UserID:           user.ID,
		Ip:               ipNet,
		UserAgent:        sql.NullString{String: r.UserAgent(), Valid: true},
		ResourceType:     database.ResourceType(params.ResourceType),
		ResourceID:       params.ResourceID,
		ResourceTarget:   user.Username,
		Action:           database.AuditAction(params.Action),
		Diff:             diff,
		StatusCode:       http.StatusOK,
		AdditionalFields: params.AdditionalFields,
		RequestID:        params.RequestID,
		ResourceIcon:     "",
		OrganizationID:   params.OrganizationID,
	})
	if err != nil {
		httpapi.InternalServerError(rw, err)
		return
	}

	rw.WriteHeader(http.StatusNoContent)
}

func (api *API) convertAuditLogs(ctx context.Context, dblogs []database.GetAuditLogsOffsetRow) []codersdk.AuditLog {
	preload := api.preloadAuditLogResources(ctx, dblogs)
	alogs := make([]codersdk.AuditLog, 0, len(dblogs))

	for _, dblog := range dblogs {
		alogs = append(alogs, api.convertAuditLog(ctx, dblog, preload))
	}

	return alogs
}

type auditLogPreload struct {
	activeTemplates  map[uuid.UUID]database.Template
	templatesErr     error
	users            map[uuid.UUID]database.User
	usersErr         error
	activeWorkspaces map[uuid.UUID]database.GetWorkspacesRow
	workspacesErr    error
	builds           map[uuid.UUID]database.WorkspaceBuild
	buildNotFound    map[uuid.UUID]bool
	buildErr         map[uuid.UUID]error
	groups           map[uuid.UUID]database.GetGroupsRow
	groupsErr        error
	orgs             map[uuid.UUID]database.Organization
	orgsErr          error
}

func appendUniqueUUID(dst []uuid.UUID, seen map[uuid.UUID]struct{}, id uuid.UUID) []uuid.UUID {
	if id == uuid.Nil {
		return dst
	}
	if _, ok := seen[id]; ok {
		return dst
	}
	seen[id] = struct{}{}
	return append(dst, id)
}

func (api *API) preloadAuditLogResources(ctx context.Context, dblogs []database.GetAuditLogsOffsetRow) *auditLogPreload {
	p := &auditLogPreload{
		activeTemplates:  make(map[uuid.UUID]database.Template),
		users:            make(map[uuid.UUID]database.User),
		activeWorkspaces: make(map[uuid.UUID]database.GetWorkspacesRow),
		builds:           make(map[uuid.UUID]database.WorkspaceBuild),
		buildNotFound:    make(map[uuid.UUID]bool),
		buildErr:         make(map[uuid.UUID]error),
		groups:           make(map[uuid.UUID]database.GetGroupsRow),
		orgs:             make(map[uuid.UUID]database.Organization),
	}
	if len(dblogs) == 0 {
		return p
	}

	var (
		templateIDs     []uuid.UUID
		seenTemplateIDs = make(map[uuid.UUID]struct{})
		userIDs         []uuid.UUID
		seenUserIDs     = make(map[uuid.UUID]struct{})
		workspaceIDs    []uuid.UUID
		seenWSIDs       = make(map[uuid.UUID]struct{})
		buildIDs        []uuid.UUID
		seenBuildIDs    = make(map[uuid.UUID]struct{})
		groupIDs        []uuid.UUID
		seenGroupIDs    = make(map[uuid.UUID]struct{})
		orgIDs          []uuid.UUID
		seenOrgIDs      = make(map[uuid.UUID]struct{})
	)

	for _, dblog := range dblogs {
		id := dblog.AuditLog.ResourceID
		switch dblog.AuditLog.ResourceType {
		case database.ResourceTypeTemplate:
			templateIDs = appendUniqueUUID(templateIDs, seenTemplateIDs, id)
		case database.ResourceTypeUser:
			userIDs = appendUniqueUUID(userIDs, seenUserIDs, id)
		case database.ResourceTypeWorkspace:
			workspaceIDs = appendUniqueUUID(workspaceIDs, seenWSIDs, id)
		case database.ResourceTypeWorkspaceBuild:
			buildIDs = appendUniqueUUID(buildIDs, seenBuildIDs, id)
		case database.ResourceTypeGroupAIBudget:
			groupIDs = appendUniqueUUID(groupIDs, seenGroupIDs, id)
		case database.ResourceTypeMCPServerConfig:
			orgIDs = appendUniqueUUID(orgIDs, seenOrgIDs, dblog.AuditLog.OrganizationID)
		}
	}

	for _, buildID := range buildIDs {
		build, err := api.Database.GetWorkspaceBuildByID(ctx, buildID)
		if err != nil {
			if xerrors.Is(err, sql.ErrNoRows) {
				p.buildNotFound[buildID] = true
			} else {
				p.buildErr[buildID] = err
				api.Logger.Error(ctx, "unable to fetch workspace build", slog.Error(err))
			}
			continue
		}
		p.builds[buildID] = build
		workspaceIDs = appendUniqueUUID(workspaceIDs, seenWSIDs, build.WorkspaceID)
	}

	if len(templateIDs) > 0 {
		templates, err := api.Database.GetTemplatesWithFilter(ctx, database.GetTemplatesWithFilterParams{
			Deleted: false,
			IDs:     templateIDs,
		})
		if err != nil {
			p.templatesErr = err
			api.Logger.Error(ctx, "unable to fetch templates", slog.Error(err))
		} else {
			for _, tpl := range templates {
				p.activeTemplates[tpl.ID] = tpl
			}
		}
	}

	if len(workspaceIDs) > 0 {
		workspaces, err := api.Database.GetWorkspaces(ctx, database.GetWorkspacesParams{
			Deleted:      false,
			WorkspaceIds: workspaceIDs,
		})
		if err != nil {
			p.workspacesErr = err
			api.Logger.Error(ctx, "unable to fetch workspaces", slog.Error(err))
		} else {
			for _, ws := range workspaces {
				p.activeWorkspaces[ws.ID] = ws
			}
		}
	}

	if len(userIDs) > 0 {
		users, err := api.Database.GetUsersByIDs(ctx, userIDs)
		if err != nil {
			p.usersErr = err
			api.Logger.Error(ctx, "unable to fetch users", slog.Error(err))
		} else {
			for _, u := range users {
				p.users[u.ID] = u
			}
		}
	}

	if len(groupIDs) > 0 {
		groups, err := api.Database.GetGroups(ctx, database.GetGroupsParams{
			GroupIds: groupIDs,
		})
		if err != nil {
			p.groupsErr = err
			api.Logger.Error(ctx, "unable to fetch groups", slog.Error(err))
		} else {
			for _, g := range groups {
				p.groups[g.Group.ID] = g
			}
		}
	}

	if len(orgIDs) > 0 {
		orgs, err := api.Database.GetOrganizations(ctx, database.GetOrganizationsParams{
			Deleted: false,
			IDs:     orgIDs,
		})
		if err != nil {
			p.orgsErr = err
			api.Logger.Error(ctx, "unable to fetch organizations", slog.Error(err))
		} else {
			for _, org := range orgs {
				p.orgs[org.ID] = org
			}
		}
	}

	return p
}

func (api *API) convertAuditLog(ctx context.Context, dblog database.GetAuditLogsOffsetRow, preload *auditLogPreload) codersdk.AuditLog {
	ip, _ := netip.AddrFromSlice(dblog.AuditLog.Ip.IPNet.IP)

	diff := codersdk.AuditDiff{}
	_ = json.Unmarshal(dblog.AuditLog.Diff, &diff)

	var user *codersdk.User
	if dblog.UserUsername.Valid {
		// Leaving the organization IDs blank for now; not sure they are useful for
		// the audit query anyway?
		sdkUser := db2sdk.User(database.User{
			ID:                 dblog.AuditLog.UserID,
			Email:              dblog.UserEmail.String,
			Username:           dblog.UserUsername.String,
			CreatedAt:          dblog.UserCreatedAt.Time,
			UpdatedAt:          dblog.UserUpdatedAt.Time,
			Status:             dblog.UserStatus.UserStatus,
			RBACRoles:          dblog.UserRoles,
			LoginType:          dblog.UserLoginType.LoginType,
			AvatarURL:          dblog.UserAvatarUrl.String,
			Deleted:            dblog.UserDeleted.Bool,
			LastSeenAt:         dblog.UserLastSeenAt.Time,
			QuietHoursSchedule: dblog.UserQuietHoursSchedule.String,
			Name:               dblog.UserName.String,
		}, []uuid.UUID{})
		user = &sdkUser
	}

	var (
		additionalFieldsBytes = []byte(dblog.AuditLog.AdditionalFields)
		additionalFields      audit.AdditionalFields
		err                   = json.Unmarshal(additionalFieldsBytes, &additionalFields)
	)
	if err != nil {
		api.Logger.Error(ctx, "unmarshal additional fields", slog.Error(err))
		resourceInfo := audit.AdditionalFields{
			WorkspaceName:  "unknown",
			BuildNumber:    "unknown",
			BuildReason:    "unknown",
			WorkspaceOwner: "unknown",
		}

		dblog.AuditLog.AdditionalFields, err = json.Marshal(resourceInfo)
		if err != nil {
			api.Logger.Error(ctx, "marshal additional fields", slog.Error(err))
		}
	}

	var (
		isDeleted    = api.auditLogIsResourceDeletedWithPreload(ctx, dblog, preload)
		resourceLink string
	)
	if isDeleted {
		resourceLink = ""
	} else {
		resourceLink = api.auditLogResourceLink(ctx, dblog, additionalFields, preload)
	}

	alog := codersdk.AuditLog{
		ID:        dblog.AuditLog.ID,
		RequestID: dblog.AuditLog.RequestID,
		Time:      dblog.AuditLog.Time,
		// OrganizationID is deprecated.
		OrganizationID:   dblog.AuditLog.OrganizationID,
		IP:               ip,
		UserAgent:        dblog.AuditLog.UserAgent.String,
		ResourceType:     codersdk.ResourceType(dblog.AuditLog.ResourceType),
		ResourceID:       dblog.AuditLog.ResourceID,
		ResourceTarget:   dblog.AuditLog.ResourceTarget,
		ResourceIcon:     dblog.AuditLog.ResourceIcon,
		Action:           codersdk.AuditAction(dblog.AuditLog.Action),
		Diff:             diff,
		StatusCode:       dblog.AuditLog.StatusCode,
		AdditionalFields: dblog.AuditLog.AdditionalFields,
		User:             user,
		Description:      auditLogDescription(dblog),
		ResourceLink:     resourceLink,
		IsDeleted:        isDeleted,
	}

	if dblog.AuditLog.OrganizationID != uuid.Nil {
		alog.Organization = &codersdk.MinimalOrganization{
			ID:          dblog.AuditLog.OrganizationID,
			Name:        dblog.OrganizationName,
			DisplayName: dblog.OrganizationDisplayName,
			Icon:        dblog.OrganizationIcon,
		}
	}

	return alog
}

func auditLogDescription(alog database.GetAuditLogsOffsetRow) string {
	b := strings.Builder{}

	// NOTE: WriteString always returns a nil error, so we never check it

	// Requesting a password reset can be performed by anyone that knows the email
	// of a user so saying the user performed this action might be slightly misleading.
	if alog.AuditLog.Action != database.AuditActionRequestPasswordReset {
		_, _ = b.WriteString("{user} ")
	}

	// Chat write operations get semantic descriptions derived from the diff.
	if desc, ok := chatAuditLogDescription(alog); ok {
		_, _ = b.WriteString(desc)
		return b.String()
	}

	switch {
	case alog.AuditLog.StatusCode == int32(http.StatusSeeOther):
		_, _ = b.WriteString("was redirected attempting to ")
		_, _ = b.WriteString(string(alog.AuditLog.Action))
	case alog.AuditLog.StatusCode >= 400:
		_, _ = b.WriteString("unsuccessfully attempted to ")
		_, _ = b.WriteString(string(alog.AuditLog.Action))
	default:
		_, _ = b.WriteString(codersdk.AuditAction(alog.AuditLog.Action).Friendly())
	}

	// API Key resources (used for authentication) do not have targets and follow the below format:
	// "User {logged in | logged out | registered}"
	if alog.AuditLog.ResourceType == database.ResourceTypeApiKey &&
		(alog.AuditLog.Action == database.AuditActionLogin || alog.AuditLog.Action == database.AuditActionLogout || alog.AuditLog.Action == database.AuditActionRegister) {
		return b.String()
	}

	// We don't display the name (target) for git ssh keys. It's fairly long and doesn't
	// make too much sense to display.
	if alog.AuditLog.ResourceType == database.ResourceTypeGitSshKey {
		_, _ = b.WriteString(" the ")
		_, _ = b.WriteString(codersdk.ResourceType(alog.AuditLog.ResourceType).FriendlyString())
		return b.String()
	}

	if alog.AuditLog.Action == database.AuditActionRequestPasswordReset {
		_, _ = b.WriteString(" for")
	} else {
		_, _ = b.WriteString(" ")
		_, _ = b.WriteString(codersdk.ResourceType(alog.AuditLog.ResourceType).FriendlyString())
	}

	if alog.AuditLog.ResourceType == database.ResourceTypeConvertLogin {
		_, _ = b.WriteString(" to")
	}

	_, _ = b.WriteString(" {target}")

	return b.String()
}

// chatAuditLogDescription returns a description for successful chat write
// operations based on the diff contents. It returns false for non-chat
// resources, non-write actions, or error/redirect status codes, letting
// the caller fall through to the generic description.
func chatAuditLogDescription(alog database.GetAuditLogsOffsetRow) (string, bool) {
	if alog.AuditLog.ResourceType != database.ResourceTypeChat ||
		alog.AuditLog.Action != database.AuditActionWrite ||
		alog.AuditLog.StatusCode >= 400 ||
		alog.AuditLog.StatusCode == int32(http.StatusSeeOther) {
		return "", false
	}

	var diff codersdk.AuditDiff
	if err := json.Unmarshal(alog.AuditLog.Diff, &diff); err != nil {
		return "", false
	}

	// Single "archived" field: archive or unarchive.
	if len(diff) == 1 {
		if field, ok := diff["archived"]; ok {
			oldVal, oldOK := field.Old.(bool)
			newVal, newOK := field.New.(bool)
			if oldOK && newOK {
				if !oldVal && newVal {
					return "archived chat {target}", true
				}
				if oldVal && !newVal {
					return "unarchived chat {target}", true
				}
			}
		}
	}

	// All fields are ACL changes: sharing update.
	if len(diff) > 0 {
		aclOnly := true
		for field := range diff {
			if field != "user_acl" && field != "group_acl" {
				aclOnly = false
				break
			}
		}
		if aclOnly {
			return "updated sharing for chat {target}", true
		}
	}

	return "", false
}

func (api *API) auditLogIsResourceDeleted(ctx context.Context, alog database.GetAuditLogsOffsetRow) bool {
	preload := api.preloadAuditLogResources(ctx, []database.GetAuditLogsOffsetRow{alog})
	return api.auditLogIsResourceDeletedWithPreload(ctx, alog, preload)
}

func (api *API) auditLogIsResourceDeletedWithPreload(ctx context.Context, alog database.GetAuditLogsOffsetRow, preload *auditLogPreload) bool {
	switch alog.AuditLog.ResourceType {
	case database.ResourceTypeTask:
		// Task audit history is retained, but the Tasks feature and its
		// tables were removed, so the resource is always gone.
		return true
	case database.ResourceTypeTemplate:
		if preload.templatesErr != nil {
			return false
		}
		template, ok := preload.activeTemplates[alog.AuditLog.ResourceID]
		if !ok {
			return true
		}
		return template.Deleted
	case database.ResourceTypeUser:
		if preload.usersErr != nil {
			return false
		}
		user, ok := preload.users[alog.AuditLog.ResourceID]
		if !ok {
			return true
		}
		return user.Deleted
	case database.ResourceTypeWorkspace:
		if preload.workspacesErr != nil {
			return false
		}
		workspace, ok := preload.activeWorkspaces[alog.AuditLog.ResourceID]
		if !ok {
			return true
		}
		return workspace.Deleted
	case database.ResourceTypeWorkspaceBuild:
		if preload.buildNotFound[alog.AuditLog.ResourceID] {
			return true
		}
		if preload.buildErr[alog.AuditLog.ResourceID] != nil {
			return false
		}
		workspaceBuild, ok := preload.builds[alog.AuditLog.ResourceID]
		if !ok {
			return true
		}
		if preload.workspacesErr != nil {
			return false
		}
		// We use workspace as a proxy for workspace build here
		workspace, ok := preload.activeWorkspaces[workspaceBuild.WorkspaceID]
		if !ok {
			return true
		}
		return workspace.Deleted
	case database.ResourceTypeWorkspaceAgent:
		// We use workspace as a proxy for workspace agents.
		workspace, err := api.Database.GetWorkspaceByAgentID(ctx, alog.AuditLog.ResourceID)
		if err != nil {
			if xerrors.Is(err, sql.ErrNoRows) {
				return true
			}
			api.Logger.Error(ctx, "unable to fetch workspace", slog.Error(err))
		}
		return workspace.Deleted
	case database.ResourceTypeWorkspaceApp:
		// We use workspace as a proxy for workspace apps.
		workspace, err := api.Database.GetWorkspaceByWorkspaceAppID(ctx, alog.AuditLog.ResourceID)
		if err != nil {
			if xerrors.Is(err, sql.ErrNoRows) {
				return true
			}
			api.Logger.Error(ctx, "unable to fetch workspace", slog.Error(err))
		}
		return workspace.Deleted
	case database.ResourceTypeOauth2ProviderApp:
		_, err := api.Database.GetOAuth2ProviderAppByID(ctx, alog.AuditLog.ResourceID)
		if xerrors.Is(err, sql.ErrNoRows) {
			return true
		} else if err != nil {
			api.Logger.Error(ctx, "unable to fetch oauth2 app", slog.Error(err))
		}
		return false
	case database.ResourceTypeOauth2ProviderAppSecret:
		_, err := api.Database.GetOAuth2ProviderAppSecretByID(ctx, alog.AuditLog.ResourceID)
		if xerrors.Is(err, sql.ErrNoRows) {
			return true
		} else if err != nil {
			api.Logger.Error(ctx, "unable to fetch oauth2 app secret", slog.Error(err))
		}
		return false
	case database.ResourceTypeChat:
		// Chats are hard-deleted, so a 404 means deleted.
		_, err := api.Database.GetChatByID(ctx, alog.AuditLog.ResourceID)
		if xerrors.Is(err, sql.ErrNoRows) {
			return true
		}
		if err != nil {
			api.Logger.Error(ctx, "unable to fetch chat", slog.Error(err))
		}
		return false
	case database.ResourceTypeMCPServerConfig:
		// MCP server configs are hard-deleted, so a 404 means deleted.
		_, err := api.Database.GetMCPServerConfigByID(ctx, alog.AuditLog.ResourceID)
		if xerrors.Is(err, sql.ErrNoRows) {
			return true
		}
		// Config reads are org-scoped, so an auditor can lack read on
		// the config's organization. That is not worth logging.
		if err != nil && !dbauthz.IsNotAuthorizedError(err) {
			api.Logger.Error(ctx, "unable to fetch mcp server config", slog.Error(err))
		}
		return false
	case database.ResourceTypeUserSecret:
		_, err := api.Database.GetUserSecretByID(ctx, alog.AuditLog.ResourceID)
		if xerrors.Is(err, sql.ErrNoRows) {
			return true
		}
		// Only users have user_secret:read on their own secrets. If dbauthz returns
		// ErrUnauthorized, it's not an error worth logging because we have enough
		// information to know it's not deleted.
		if err != nil && !dbauthz.IsNotAuthorizedError(err) {
			api.Logger.Error(ctx, "unable to fetch user secret", slog.Error(err))
		}
		return false
	default:
		return false
	}
}

func (api *API) auditLogResourceLink(ctx context.Context, alog database.GetAuditLogsOffsetRow, additionalFields audit.AdditionalFields, preload *auditLogPreload) string {
	switch alog.AuditLog.ResourceType {
	case database.ResourceTypeTemplate:
		return fmt.Sprintf("/templates/%s",
			url.PathEscape(alog.AuditLog.ResourceTarget))

	case database.ResourceTypeUser:
		return fmt.Sprintf("/users?filter=%s",
			url.QueryEscape(alog.AuditLog.ResourceTarget))

	case database.ResourceTypeWorkspace:
		workspace, ok := preload.activeWorkspaces[alog.AuditLog.ResourceID]
		if !ok {
			return ""
		}
		return fmt.Sprintf("/@%s/%s",
			url.PathEscape(workspace.OwnerUsername), url.PathEscape(alog.AuditLog.ResourceTarget))

	case database.ResourceTypeWorkspaceBuild:
		if len(additionalFields.WorkspaceName) == 0 || len(additionalFields.BuildNumber) == 0 {
			return ""
		}
		workspaceBuild, ok := preload.builds[alog.AuditLog.ResourceID]
		if !ok {
			return ""
		}
		workspace, ok := preload.activeWorkspaces[workspaceBuild.WorkspaceID]
		if !ok {
			return ""
		}
		return fmt.Sprintf("/@%s/%s/builds/%s",
			url.PathEscape(workspace.OwnerUsername), url.PathEscape(additionalFields.WorkspaceName), url.PathEscape(additionalFields.BuildNumber))

	case database.ResourceTypeWorkspaceAgent:
		if additionalFields.WorkspaceOwner != "" && additionalFields.WorkspaceName != "" {
			return fmt.Sprintf("/@%s/%s", url.PathEscape(additionalFields.WorkspaceOwner), url.PathEscape(additionalFields.WorkspaceName))
		}
		workspace, getWorkspaceErr := api.Database.GetWorkspaceByAgentID(ctx, alog.AuditLog.ResourceID)
		if getWorkspaceErr != nil {
			return ""
		}
		return fmt.Sprintf("/@%s/%s", url.PathEscape(workspace.OwnerName), url.PathEscape(workspace.Name))

	case database.ResourceTypeWorkspaceApp:
		if additionalFields.WorkspaceOwner != "" && additionalFields.WorkspaceName != "" {
			return fmt.Sprintf("/@%s/%s", url.PathEscape(additionalFields.WorkspaceOwner), url.PathEscape(additionalFields.WorkspaceName))
		}
		workspace, getWorkspaceErr := api.Database.GetWorkspaceByWorkspaceAppID(ctx, alog.AuditLog.ResourceID)
		if getWorkspaceErr != nil {
			return ""
		}
		return fmt.Sprintf("/@%s/%s", url.PathEscape(workspace.OwnerName), url.PathEscape(workspace.Name))

	case database.ResourceTypeOauth2ProviderApp:
		return fmt.Sprintf("/deployment/oauth2-provider/apps/%s", alog.AuditLog.ResourceID)

	case database.ResourceTypeOauth2ProviderAppSecret:
		secret, err := api.Database.GetOAuth2ProviderAppSecretByID(ctx, alog.AuditLog.ResourceID)
		if err != nil {
			return ""
		}
		return fmt.Sprintf("/deployment/oauth2-provider/apps/%s", secret.AppID)

	case database.ResourceTypeChat:
		// Chats are surfaced at /agents/{id}. They are owner-scoped but
		// not username-scoped in the URL like workspaces or tasks.
		return fmt.Sprintf("/agents/%s", alog.AuditLog.ResourceID)
	case database.ResourceTypeMCPServerConfig:
		// Mutation-only administrators may lack read access, so fetch
		// with system access; the explicit checks below authorize.
		//nolint:gocritic // The requester is authorized against the fetched config right below.
		config, err := api.Database.GetMCPServerConfigByID(dbauthz.AsSystemRestricted(ctx), alog.AuditLog.ResourceID)
		if err != nil {
			return ""
		}
		actor, ok := dbauthz.ActorFromContext(ctx)
		if !ok {
			return ""
		}
		// The MCP settings page admits anyone who can manage the
		// config, so emit the link only for callers it will accept.
		if err := api.HTTPAuth.Authorizer.Authorize(ctx, actor, policy.ActionUpdate, config.RBACObject()); err != nil {
			if err := api.HTTPAuth.Authorizer.Authorize(ctx, actor, policy.ActionDelete, config.RBACObject()); err != nil {
				return ""
			}
		}
		organization, ok := preload.orgs[alog.AuditLog.OrganizationID]
		if !ok {
			return ""
		}
		return fmt.Sprintf("/ai/settings/mcp-servers/%s?org=%s", alog.AuditLog.ResourceID, url.QueryEscape(organization.Name))
	case database.ResourceTypeUserSecret:
		// TODO(PLAT-102): point at the user secrets management page once
		// it ships. Until then, the audit row links nowhere.
		return ""
	case database.ResourceTypeGroupAIBudget:
		// The resource_id is the group's UUID; link to the group's
		// settings page.
		group, ok := preload.groups[alog.AuditLog.ResourceID]
		if !ok {
			return ""
		}
		return fmt.Sprintf("/organizations/%s/groups/%s", url.PathEscape(group.OrganizationName), url.PathEscape(group.Group.Name))
	case database.ResourceTypeUserAIBudgetOverride:
		// TODO: point at the user's AI budget override management page
		// once it ships. Until then, the audit row links nowhere.
		return ""
	default:
		return ""
	}
}
