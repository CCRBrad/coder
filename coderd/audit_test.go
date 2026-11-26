package coderd_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"cdr.dev/slog/v3/sloggers/slogtest"
	"github.com/coder/coder/v2/coderd/audit"
	"github.com/coder/coder/v2/coderd/coderdtest"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbgen"
	"github.com/coder/coder/v2/coderd/database/dbtestutil"
	"github.com/coder/coder/v2/coderd/rbac"
	"github.com/coder/coder/v2/codersdk"
	"github.com/coder/coder/v2/provisioner/echo"
	"github.com/coder/coder/v2/provisionersdk/proto"
	"github.com/coder/coder/v2/testutil"
)

func TestAuditLogs(t *testing.T) {
	t.Parallel()

	t.Run("OK", func(t *testing.T) {
		t.Parallel()

		ctx := context.Background()
		client := coderdtest.New(t, nil)
		user := coderdtest.CreateFirstUser(t, client)

		err := client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			ResourceID:     user.UserID,
			OrganizationID: user.OrganizationID,
		})
		require.NoError(t, err)

		alogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 1,
			},
		})
		require.NoError(t, err)

		require.Equal(t, int64(1), alogs.Count)
		require.Len(t, alogs.AuditLogs, 1)
	})

	t.Run("IncludeUser", func(t *testing.T) {
		t.Parallel()

		ctx := context.Background()
		client := coderdtest.New(t, nil)
		user := coderdtest.CreateFirstUser(t, client)
		client2, user2 := coderdtest.CreateAnotherUser(t, client, user.OrganizationID, rbac.RoleOwner())

		err := client2.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			ResourceID:     user2.ID,
			OrganizationID: user.OrganizationID,
		})
		require.NoError(t, err)

		alogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 1,
			},
		})
		require.NoError(t, err)
		require.Equal(t, int64(1), alogs.Count)
		require.Len(t, alogs.AuditLogs, 1)

		// Make sure the returned user is fully populated.
		foundUser, err := client.User(ctx, user2.ID.String())
		foundUser.OrganizationIDs = []uuid.UUID{} // Not included.
		require.NoError(t, err)
		require.Equal(t, foundUser, *alogs.AuditLogs[0].User)

		// Delete the user and try again.  This is a soft delete so nothing should
		// change.  If users are hard deleted we should get nil, but there is no way
		// to test this at the moment.
		err = client.DeleteUser(ctx, user2.ID)
		require.NoError(t, err)

		alogs, err = client.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 1,
			},
		})
		require.NoError(t, err)
		require.Equal(t, int64(1), alogs.Count)
		require.Len(t, alogs.AuditLogs, 1)

		foundUser, err = client.User(ctx, user2.ID.String())
		foundUser.OrganizationIDs = []uuid.UUID{} // Not included.
		require.NoError(t, err)
		require.Equal(t, foundUser, *alogs.AuditLogs[0].User)
	})

	t.Run("WorkspaceBuildAuditLink", func(t *testing.T) {
		t.Parallel()

		var (
			ctx      = context.Background()
			client   = coderdtest.New(t, &coderdtest.Options{IncludeProvisionerDaemon: true})
			user     = coderdtest.CreateFirstUser(t, client)
			version  = coderdtest.CreateTemplateVersion(t, client, user.OrganizationID, nil)
			template = coderdtest.CreateTemplate(t, client, user.OrganizationID, version.ID)
		)

		coderdtest.AwaitTemplateVersionJobCompleted(t, client, version.ID)
		workspace := coderdtest.CreateWorkspace(t, client, template.ID)
		coderdtest.AwaitWorkspaceBuildJobCompleted(t, client, workspace.LatestBuild.ID)

		buildResourceInfo := audit.AdditionalFields{
			WorkspaceName: workspace.Name,
			BuildNumber:   strconv.FormatInt(int64(workspace.LatestBuild.BuildNumber), 10),
			BuildReason:   database.BuildReason(string(workspace.LatestBuild.Reason)),
		}

		wriBytes, err := json.Marshal(buildResourceInfo)
		require.NoError(t, err)

		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			Action:           codersdk.AuditActionStop,
			ResourceType:     codersdk.ResourceTypeWorkspaceBuild,
			ResourceID:       workspace.LatestBuild.ID,
			AdditionalFields: wriBytes,
			OrganizationID:   user.OrganizationID,
		})
		require.NoError(t, err)

		auditLogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 1,
			},
		})
		require.NoError(t, err)
		buildNumberString := strconv.FormatInt(int64(workspace.LatestBuild.BuildNumber), 10)
		require.Equal(t, auditLogs.AuditLogs[0].ResourceLink, fmt.Sprintf("/@%s/%s/builds/%s",
			workspace.OwnerName, workspace.Name, buildNumberString))
	})

	t.Run("MCPServerConfigAuditLink", func(t *testing.T) {
		t.Parallel()

		ctx := context.Background()
		db, ps := dbtestutil.NewDB(t)
		client := coderdtest.New(t, &coderdtest.Options{Database: db, Pubsub: ps})
		user := coderdtest.CreateFirstUser(t, client)
		auditor, _ := coderdtest.CreateAnotherUser(t, client, user.OrganizationID, rbac.RoleAuditor())
		organization := dbgen.Organization(t, db, database.Organization{
			Name: "mcp-audit-link-org",
		})
		require.NotEqual(t, user.OrganizationID, organization.ID)
		orgAdmin, _ := coderdtest.CreateAnotherUser(t, client, organization.ID, rbac.ScopedRoleOrgAdmin(organization.ID))

		config := dbgen.MCPServerConfig(t, db, database.MCPServerConfig{
			OrganizationID: organization.ID,
		})
		err := client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			Action:         codersdk.AuditActionCreate,
			ResourceType:   codersdk.ResourceTypeMCPServerConfig,
			ResourceID:     config.ID,
			OrganizationID: organization.ID,
		})
		require.NoError(t, err)

		auditorLogs, err := auditor.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 1,
			},
		})
		require.NoError(t, err)
		require.Len(t, auditorLogs.AuditLogs, 1)
		require.Empty(t, auditorLogs.AuditLogs[0].ResourceLink)

		// Organization admins hold MCP management permissions, and the
		// settings page now admits them.
		orgAdminLogs, err := orgAdmin.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 1,
			},
		})
		require.NoError(t, err)
		require.Len(t, orgAdminLogs.AuditLogs, 1)
		require.Equal(t, fmt.Sprintf("/ai/settings/mcp-servers/%s?org=mcp-audit-link-org", config.ID), orgAdminLogs.AuditLogs[0].ResourceLink)

		ownerLogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 1,
			},
		})
		require.NoError(t, err)
		require.Len(t, ownerLogs.AuditLogs, 1)
		require.Equal(t, fmt.Sprintf("/ai/settings/mcp-servers/%s?org=mcp-audit-link-org", config.ID), ownerLogs.AuditLogs[0].ResourceLink)
	})

	t.Run("Organization", func(t *testing.T) {
		t.Parallel()

		logger := slogtest.Make(t, &slogtest.Options{
			IgnoreErrors: true,
		})
		ctx := context.Background()
		client := coderdtest.New(t, &coderdtest.Options{
			Logger: &logger,
		})
		owner := coderdtest.CreateFirstUser(t, client)
		orgAdmin, _ := coderdtest.CreateAnotherUser(t, client, owner.OrganizationID, rbac.ScopedRoleOrgAdmin(owner.OrganizationID))

		err := client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			ResourceID:     owner.UserID,
			OrganizationID: owner.OrganizationID,
		})
		require.NoError(t, err)

		// Add an extra audit log in another organization
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			ResourceID:     owner.UserID,
			OrganizationID: uuid.New(),
		})
		require.NoError(t, err)

		// Fetching audit logs without an organization selector should only
		// return organization audit logs the org admin is an admin of.
		alogs, err := orgAdmin.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{
				Limit: 5,
			},
		})
		require.NoError(t, err)
		require.Len(t, alogs.AuditLogs, 1)

		// Using the organization selector allows the org admin to fetch audit logs
		alogs, err = orgAdmin.AuditLogs(ctx, codersdk.AuditLogsRequest{
			SearchQuery: fmt.Sprintf("organization:%s", owner.OrganizationID.String()),
			Pagination: codersdk.Pagination{
				Limit: 5,
			},
		})
		require.NoError(t, err)
		require.Len(t, alogs.AuditLogs, 1)

		// Also try fetching by organization name
		organization, err := orgAdmin.Organization(ctx, owner.OrganizationID)
		require.NoError(t, err)

		alogs, err = orgAdmin.AuditLogs(ctx, codersdk.AuditLogsRequest{
			SearchQuery: fmt.Sprintf("organization:%s", organization.Name),
			Pagination: codersdk.Pagination{
				Limit: 5,
			},
		})
		require.NoError(t, err)
		require.Len(t, alogs.AuditLogs, 1)
	})

	t.Run("Organization404", func(t *testing.T) {
		t.Parallel()

		logger := slogtest.Make(t, &slogtest.Options{
			IgnoreErrors: true,
		})
		ctx := context.Background()
		client := coderdtest.New(t, &coderdtest.Options{
			Logger: &logger,
		})
		owner := coderdtest.CreateFirstUser(t, client)
		orgAdmin, _ := coderdtest.CreateAnotherUser(t, client, owner.OrganizationID, rbac.ScopedRoleOrgAdmin(owner.OrganizationID))

		_, err := orgAdmin.AuditLogs(ctx, codersdk.AuditLogsRequest{
			SearchQuery: fmt.Sprintf("organization:%s", "random-name"),
			Pagination: codersdk.Pagination{
				Limit: 5,
			},
		})
		require.Error(t, err)
	})
}

func TestAuditLogsFilter(t *testing.T) {
	t.Parallel()

	t.Run("Filter", func(t *testing.T) {
		t.Parallel()

		var (
			ctx      = context.Background()
			client   = coderdtest.New(t, &coderdtest.Options{IncludeProvisionerDaemon: true})
			user     = coderdtest.CreateFirstUser(t, client)
			version  = coderdtest.CreateTemplateVersion(t, client, user.OrganizationID, completeWithAgentAndApp())
			template = coderdtest.CreateTemplate(t, client, user.OrganizationID, version.ID)
		)

		coderdtest.AwaitTemplateVersionJobCompleted(t, client, version.ID)
		workspace := coderdtest.CreateWorkspace(t, client, template.ID)
		workspace.LatestBuild = coderdtest.AwaitWorkspaceBuildJobCompleted(t, client, workspace.LatestBuild.ID)

		// Create two logs with "Create"
		err := client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionCreate,
			ResourceType:   codersdk.ResourceTypeTemplate,
			ResourceID:     template.ID,
			Time:           time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		})
		require.NoError(t, err)
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionCreate,
			ResourceType:   codersdk.ResourceTypeUser,
			ResourceID:     user.UserID,
			Time:           time.Date(2022, 8, 16, 14, 30, 45, 100, time.UTC), // 2022-8-16 14:30:45
		})
		require.NoError(t, err)

		// Create one log with "Delete"
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionDelete,
			ResourceType:   codersdk.ResourceTypeUser,
			ResourceID:     user.UserID,
			Time:           time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		})
		require.NoError(t, err)

		// Create one log with "Start"
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionStart,
			ResourceType:   codersdk.ResourceTypeWorkspaceBuild,
			ResourceID:     workspace.LatestBuild.ID,
			Time:           time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		})
		require.NoError(t, err)

		// Create one log with "Stop"
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionStop,
			ResourceType:   codersdk.ResourceTypeWorkspaceBuild,
			ResourceID:     workspace.LatestBuild.ID,
			Time:           time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		})
		require.NoError(t, err)

		// Create one log with "Connect" and "Disconect".
		connectRequestID := uuid.New()
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionConnect,
			RequestID:      connectRequestID,
			ResourceType:   codersdk.ResourceTypeWorkspaceAgent,
			ResourceID:     workspace.LatestBuild.Resources[0].Agents[0].ID,
			Time:           time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		})
		require.NoError(t, err)

		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionDisconnect,
			RequestID:      connectRequestID,
			ResourceType:   codersdk.ResourceTypeWorkspaceAgent,
			ResourceID:     workspace.LatestBuild.Resources[0].Agents[0].ID,
			Time:           time.Date(2022, 8, 15, 14, 35, 0o0, 100, time.UTC), // 2022-8-15 14:35:00
		})
		require.NoError(t, err)

		// Create one log with "Open" and "Close".
		openRequestID := uuid.New()
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionOpen,
			RequestID:      openRequestID,
			ResourceType:   codersdk.ResourceTypeWorkspaceApp,
			ResourceID:     workspace.LatestBuild.Resources[0].Agents[0].Apps[0].ID,
			Time:           time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		})
		require.NoError(t, err)
		err = client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			OrganizationID: user.OrganizationID,
			Action:         codersdk.AuditActionClose,
			RequestID:      openRequestID,
			ResourceType:   codersdk.ResourceTypeWorkspaceApp,
			ResourceID:     workspace.LatestBuild.Resources[0].Agents[0].Apps[0].ID,
			Time:           time.Date(2022, 8, 15, 14, 35, 0o0, 100, time.UTC), // 2022-8-15 14:35:00
		})
		require.NoError(t, err)

		// Test cases
		testCases := []struct {
			Name           string
			SearchQuery    string
			ExpectedResult int
			ExpectedError  bool
		}{
			{
				Name:           "FilterByCreateAction",
				SearchQuery:    "action:create",
				ExpectedResult: 2,
			},
			{
				Name:           "FilterByDeleteAction",
				SearchQuery:    "action:delete",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterByUserResourceType",
				SearchQuery:    "resource_type:user",
				ExpectedResult: 2,
			},
			{
				Name:           "FilterByTemplateResourceType",
				SearchQuery:    "resource_type:template",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterByEmail",
				SearchQuery:    "email:" + coderdtest.FirstUserParams.Email,
				ExpectedResult: 9,
			},
			{
				Name:           "FilterByUsername",
				SearchQuery:    "username:" + coderdtest.FirstUserParams.Username,
				ExpectedResult: 9,
			},
			{
				Name:           "FilterByResourceID",
				SearchQuery:    "resource_id:" + user.UserID.String(),
				ExpectedResult: 2,
			},
			{
				Name:          "FilterInvalidSingleValue",
				SearchQuery:   "invalid",
				ExpectedError: true,
			},
			{
				Name:          "FilterWithInvalidResourceType",
				SearchQuery:   "resource_type:invalid",
				ExpectedError: true,
			},
			{
				Name:          "FilterWithInvalidAction",
				SearchQuery:   "action:invalid",
				ExpectedError: true,
			},
			{
				Name:           "FilterOnCreateSingleDay",
				SearchQuery:    "action:create date_from:2022-08-15 date_to:2022-08-15",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnCreateDateFrom",
				SearchQuery:    "action:create date_from:2022-08-15",
				ExpectedResult: 2,
			},
			{
				Name:           "FilterOnCreateDateTo",
				SearchQuery:    "action:create date_to:2022-08-15",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceBuildStart",
				SearchQuery:    "resource_type:workspace_build action:start",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceBuildStop",
				SearchQuery:    "resource_type:workspace_build action:stop",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceBuildStartByInitiator",
				SearchQuery:    "resource_type:workspace_build action:start build_reason:initiator",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceAgentConnect",
				SearchQuery:    "resource_type:workspace_agent action:connect",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceAgentDisconnect",
				SearchQuery:    "resource_type:workspace_agent action:disconnect",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceAgentConnectionRequestID",
				SearchQuery:    "resource_type:workspace_agent request_id:" + connectRequestID.String(),
				ExpectedResult: 2,
			},
			{
				Name:           "FilterOnWorkspaceAppOpen",
				SearchQuery:    "resource_type:workspace_app action:open",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceAppClose",
				SearchQuery:    "resource_type:workspace_app action:close",
				ExpectedResult: 1,
			},
			{
				Name:           "FilterOnWorkspaceAppOpenRequestID",
				SearchQuery:    "resource_type:workspace_app request_id:" + openRequestID.String(),
				ExpectedResult: 2,
			},
		}

		for _, testCase := range testCases {
			// Test filtering
			t.Run(testCase.Name, func(t *testing.T) {
				t.Parallel()
				auditLogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
					SearchQuery: testCase.SearchQuery,
				})
				if testCase.ExpectedError {
					require.Error(t, err, "expected error")
				} else {
					require.NoError(t, err, "fetch audit logs")
					require.Len(t, auditLogs.AuditLogs, testCase.ExpectedResult, "expected audit logs returned")
					require.Equal(t, testCase.ExpectedResult, int(auditLogs.Count), "expected audit log count returned")
				}
			})
		}
	})
}

func completeWithAgentAndApp() *echo.Responses {
	return &echo.Responses{
		Parse: echo.ParseComplete,
		ProvisionGraph: []*proto.Response{
			{
				Type: &proto.Response_Graph{
					Graph: &proto.GraphComplete{
						Resources: []*proto.Resource{
							{
								Type: "compute",
								Name: "main",
								Agents: []*proto.Agent{
									{
										Name:            "smith",
										OperatingSystem: "linux",
										Architecture:    "i386",
										Apps: []*proto.App{
											{
												Slug:        "app",
												DisplayName: "App",
											},
										},
									},
								},
							},
						},
					},
				},
			},
		},
	}
}

// TestDeprecatedConnEvents tests the deprecated connection and disconnection
// events in the audit logs. These events are no longer created, but need to be
// returned by the API.
func TestDeprecatedConnEvents(t *testing.T) {
	t.Parallel()
	var (
		ctx            = context.Background()
		client, _, api = coderdtest.NewWithAPI(t, &coderdtest.Options{IncludeProvisionerDaemon: true})
		user           = coderdtest.CreateFirstUser(t, client)
		version        = coderdtest.CreateTemplateVersion(t, client, user.OrganizationID, completeWithAgentAndApp())
		template       = coderdtest.CreateTemplate(t, client, user.OrganizationID, version.ID)
	)

	coderdtest.AwaitTemplateVersionJobCompleted(t, client, version.ID)
	workspace := coderdtest.CreateWorkspace(t, client, template.ID)
	workspace.LatestBuild = coderdtest.AwaitWorkspaceBuildJobCompleted(t, client, workspace.LatestBuild.ID)

	type additionalFields struct {
		audit.AdditionalFields
		ConnectionType string `json:"connection_type"`
	}

	sshFields := additionalFields{
		AdditionalFields: audit.AdditionalFields{
			WorkspaceName:  workspace.Name,
			BuildNumber:    "999",
			BuildReason:    "initiator",
			WorkspaceOwner: workspace.OwnerName,
			WorkspaceID:    workspace.ID,
		},
		ConnectionType: "SSH",
	}

	sshFieldsBytes, err := json.Marshal(sshFields)
	require.NoError(t, err)

	appFields := audit.AdditionalFields{
		WorkspaceName: workspace.Name,
		// Deliberately empty
		BuildNumber:    "",
		BuildReason:    "",
		WorkspaceOwner: workspace.OwnerName,
		WorkspaceID:    workspace.ID,
	}

	appFieldsBytes, err := json.Marshal(appFields)
	require.NoError(t, err)

	dbgen.AuditLog(t, api.Database, database.AuditLog{
		OrganizationID:   user.OrganizationID,
		Action:           database.AuditActionConnect,
		ResourceType:     database.ResourceTypeWorkspaceAgent,
		ResourceID:       workspace.LatestBuild.Resources[0].Agents[0].ID,
		ResourceTarget:   workspace.LatestBuild.Resources[0].Agents[0].Name,
		Time:             time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		AdditionalFields: sshFieldsBytes,
	})

	dbgen.AuditLog(t, api.Database, database.AuditLog{
		OrganizationID:   user.OrganizationID,
		Action:           database.AuditActionDisconnect,
		ResourceType:     database.ResourceTypeWorkspaceAgent,
		ResourceID:       workspace.LatestBuild.Resources[0].Agents[0].ID,
		ResourceTarget:   workspace.LatestBuild.Resources[0].Agents[0].Name,
		Time:             time.Date(2022, 8, 15, 14, 35, 0o0, 100, time.UTC), // 2022-8-15 14:35:00
		AdditionalFields: sshFieldsBytes,
	})

	dbgen.AuditLog(t, api.Database, database.AuditLog{
		OrganizationID:   user.OrganizationID,
		UserID:           user.UserID,
		Action:           database.AuditActionOpen,
		ResourceType:     database.ResourceTypeWorkspaceApp,
		ResourceID:       workspace.LatestBuild.Resources[0].Agents[0].Apps[0].ID,
		ResourceTarget:   workspace.LatestBuild.Resources[0].Agents[0].Apps[0].Slug,
		Time:             time.Date(2022, 8, 15, 14, 30, 45, 100, time.UTC), // 2022-8-15 14:30:45
		AdditionalFields: appFieldsBytes,
	})

	connLog, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
		SearchQuery: "action:connect",
	})
	require.NoError(t, err)
	require.Len(t, connLog.AuditLogs, 1)
	var sshOutFields additionalFields
	err = json.Unmarshal(connLog.AuditLogs[0].AdditionalFields, &sshOutFields)
	require.NoError(t, err)
	require.Equal(t, sshFields, sshOutFields)

	dcLog, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
		SearchQuery: "action:disconnect",
	})
	require.NoError(t, err)
	require.Len(t, dcLog.AuditLogs, 1)
	err = json.Unmarshal(dcLog.AuditLogs[0].AdditionalFields, &sshOutFields)
	require.NoError(t, err)
	require.Equal(t, sshFields, sshOutFields)

	openLog, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
		SearchQuery: "action:open",
	})
	require.NoError(t, err)
	require.Len(t, openLog.AuditLogs, 1)
	var appOutFields audit.AdditionalFields
	err = json.Unmarshal(openLog.AuditLogs[0].AdditionalFields, &appOutFields)
	require.NoError(t, err)
	require.Equal(t, appFields, appOutFields)
}

type auditQueryCounterStore struct {
	database.Store
	counting          *atomic.Bool
	convertQueries    *atomic.Int64
	workspaceByIDCall *atomic.Int64
	failBuildLookupID uuid.UUID
}

func (s *auditQueryCounterStore) recordConvertQuery() {
	if s.counting.Load() {
		s.convertQueries.Add(1)
	}
}

func (s *auditQueryCounterStore) GetAuthorizedAuditLogsOffset(ctx context.Context, arg database.GetAuditLogsOffsetParams, prepared rbac.PreparedAuthorized) ([]database.GetAuditLogsOffsetRow, error) {
	rows, err := s.Store.GetAuthorizedAuditLogsOffset(ctx, arg, prepared)
	return rows, err
}

func (s *auditQueryCounterStore) GetTemplateByID(ctx context.Context, id uuid.UUID) (database.Template, error) {
	s.recordConvertQuery()
	return s.Store.GetTemplateByID(ctx, id)
}

func (s *auditQueryCounterStore) GetAuthorizedTemplates(ctx context.Context, arg database.GetTemplatesWithFilterParams, prepared rbac.PreparedAuthorized) ([]database.Template, error) {
	s.recordConvertQuery()
	return s.Store.GetAuthorizedTemplates(ctx, arg, prepared)
}

func (s *auditQueryCounterStore) GetTemplatesWithFilter(ctx context.Context, arg database.GetTemplatesWithFilterParams) ([]database.Template, error) {
	s.recordConvertQuery()
	return s.Store.GetTemplatesWithFilter(ctx, arg)
}

func (s *auditQueryCounterStore) GetUserByID(ctx context.Context, id uuid.UUID) (database.User, error) {
	// Only count GetUserByID when called inside convertAuditLogs, not auth middleware.
	// Note: auth middleware runs before CountAuditLogs, so the test sets counting=true
	// only after capturing GetAuditLogsOffset or via CountAuditLogs.
	s.recordConvertQuery()
	return s.Store.GetUserByID(ctx, id)
}

func (s *auditQueryCounterStore) GetUsersByIDs(ctx context.Context, ids []uuid.UUID) ([]database.User, error) {
	s.recordConvertQuery()
	return s.Store.GetUsersByIDs(ctx, ids)
}

func (s *auditQueryCounterStore) GetWorkspaceByID(ctx context.Context, id uuid.UUID) (database.Workspace, error) {
	s.recordConvertQuery()
	if s.counting.Load() {
		s.workspaceByIDCall.Add(1)
	}
	return s.Store.GetWorkspaceByID(ctx, id)
}

func (s *auditQueryCounterStore) GetAuthorizedWorkspaces(ctx context.Context, arg database.GetWorkspacesParams, prepared rbac.PreparedAuthorized) ([]database.GetWorkspacesRow, error) {
	s.recordConvertQuery()
	return s.Store.GetAuthorizedWorkspaces(ctx, arg, prepared)
}

func (s *auditQueryCounterStore) GetWorkspaces(ctx context.Context, arg database.GetWorkspacesParams) ([]database.GetWorkspacesRow, error) {
	s.recordConvertQuery()
	return s.Store.GetWorkspaces(ctx, arg)
}

func (s *auditQueryCounterStore) GetWorkspaceBuildByID(ctx context.Context, id uuid.UUID) (database.WorkspaceBuild, error) {
	s.recordConvertQuery()
	if s.failBuildLookupID != uuid.Nil && id == s.failBuildLookupID {
		return database.WorkspaceBuild{}, errors.New("injected build lookup failure")
	}
	return s.Store.GetWorkspaceBuildByID(ctx, id)
}

func (s *auditQueryCounterStore) GetGroupByID(ctx context.Context, id uuid.UUID) (database.Group, error) {
	s.recordConvertQuery()
	return s.Store.GetGroupByID(ctx, id)
}

func (s *auditQueryCounterStore) GetGroups(ctx context.Context, arg database.GetGroupsParams) ([]database.GetGroupsRow, error) {
	s.recordConvertQuery()
	return s.Store.GetGroups(ctx, arg)
}

func (s *auditQueryCounterStore) GetOrganizationByID(ctx context.Context, id uuid.UUID) (database.Organization, error) {
	s.recordConvertQuery()
	return s.Store.GetOrganizationByID(ctx, id)
}

func (s *auditQueryCounterStore) GetOrganizations(ctx context.Context, arg database.GetOrganizationsParams) ([]database.Organization, error) {
	s.recordConvertQuery()
	return s.Store.GetOrganizations(ctx, arg)
}

func (s *auditQueryCounterStore) GetMCPServerConfigByID(ctx context.Context, id uuid.UUID) (database.MCPServerConfig, error) {
	s.recordConvertQuery()
	return s.Store.GetMCPServerConfigByID(ctx, id)
}

func (s *auditQueryCounterStore) GetAuthorizedAuditLogsOffsetForCounting(ctx context.Context) {}

// countOnAuditFetchStore activates query counting right as GetAuthorizedAuditLogsOffset
// completes (immediately before convertAuditLogs executes).
type countOnAuditFetchStore struct {
	*auditQueryCounterStore
}

func (s *countOnAuditFetchStore) GetAuditLogsOffset(ctx context.Context, arg database.GetAuditLogsOffsetParams) ([]database.GetAuditLogsOffsetRow, error) {
	rows, err := s.Store.GetAuditLogsOffset(ctx, arg)
	s.counting.Store(true)
	return rows, err
}

func (s *countOnAuditFetchStore) GetAuthorizedAuditLogsOffset(ctx context.Context, arg database.GetAuditLogsOffsetParams, prepared rbac.PreparedAuthorized) ([]database.GetAuditLogsOffsetRow, error) {
	rows, err := s.Store.GetAuthorizedAuditLogsOffset(ctx, arg, prepared)
	s.counting.Store(true)
	return rows, err
}

func TestAuditLogs_BatchedQueryCount(t *testing.T) {
	t.Parallel()

	realDB, ps := dbtestutil.NewDB(t)
	counter := &countOnAuditFetchStore{
		auditQueryCounterStore: &auditQueryCounterStore{
			Store:             realDB,
			counting:          &atomic.Bool{},
			convertQueries:    &atomic.Int64{},
			workspaceByIDCall: &atomic.Int64{},
		},
	}

	// IgnoreErrors: false verifies zero spurious slog.Error calls during convertAuditLogs
	// (including the fixed marshal error log guard).
	logger := slogtest.Make(t, &slogtest.Options{IgnoreErrors: false})
	client := coderdtest.New(t, &coderdtest.Options{
		Database: counter,
		Pubsub:   ps,
		Logger:   &logger,
	})
	owner := coderdtest.CreateFirstUser(t, client)

	// Create 20 distinct templates, 20 distinct workspaces, 20 distinct groups,
	// 20 distinct users, and 20 workspace build audit logs (100 rows total).
	var (
		templates  = make([]database.Template, 20)
		workspaces = make([]database.WorkspaceTable, 20)
		builds     = make([]database.WorkspaceBuild, 20)
		groups     = make([]database.Group, 20)
		users      = make([]database.User, 20)
	)
	for i := range 20 {
		u := dbgen.User(t, realDB, database.User{
			Username: fmt.Sprintf("audituser-%d", i),
		})
		users[i] = u

		tv := dbgen.TemplateVersion(t, realDB, database.TemplateVersion{
			OrganizationID: owner.OrganizationID,
			CreatedBy:      owner.UserID,
		})
		tpl := dbgen.Template(t, realDB, database.Template{
			OrganizationID:  owner.OrganizationID,
			CreatedBy:       owner.UserID,
			Name:            fmt.Sprintf("tpl-%d", i),
			ActiveVersionID: tv.ID,
		})
		templates[i] = tpl

		ws := dbgen.Workspace(t, realDB, database.WorkspaceTable{
			OrganizationID: owner.OrganizationID,
			OwnerID:        owner.UserID,
			TemplateID:     tpl.ID,
			Name:           fmt.Sprintf("ws-%d", i),
		})
		workspaces[i] = ws

		job := dbgen.ProvisionerJob(t, realDB, ps, database.ProvisionerJob{
			OrganizationID: owner.OrganizationID,
			InitiatorID:    owner.UserID,
			Type:           database.ProvisionerJobTypeWorkspaceBuild,
			JobStatus:      database.ProvisionerJobStatusSucceeded,
		})
		builds[i] = dbgen.WorkspaceBuild(t, realDB, database.WorkspaceBuild{
			WorkspaceID:       ws.ID,
			TemplateVersionID: tpl.ActiveVersionID,
			JobID:             job.ID,
			BuildNumber:       1,
			InitiatorID:       owner.UserID,
		})

		grp := dbgen.Group(t, realDB, database.Group{
			OrganizationID: owner.OrganizationID,
			Name:           fmt.Sprintf("group %d#special", i),
		})
		groups[i] = grp
	}

	build := builds[0]
	buildFields, err := json.Marshal(audit.AdditionalFields{
		WorkspaceName: "ws 0/special",
		BuildNumber:   "1",
		BuildReason:   database.BuildReasonInitiator,
	})
	require.NoError(t, err)

	baseTime := time.Date(2025, 2, 1, 12, 0, 0, 0, time.UTC)
	for i := range 20 {
		dbgen.AuditLog(t, realDB, database.AuditLog{
			UserID:           owner.UserID,
			OrganizationID:   owner.OrganizationID,
			ResourceType:     database.ResourceTypeTemplate,
			ResourceID:       templates[i].ID,
			ResourceTarget:   "tpl/with space",
			Action:           database.AuditActionCreate,
			Time:             baseTime.Add(time.Duration(i) * time.Second),
			AdditionalFields: json.RawMessage("{}"),
		})
		dbgen.AuditLog(t, realDB, database.AuditLog{
			UserID:           owner.UserID,
			OrganizationID:   owner.OrganizationID,
			ResourceType:     database.ResourceTypeWorkspace,
			ResourceID:       workspaces[i].ID,
			ResourceTarget:   "ws/with space",
			Action:           database.AuditActionCreate,
			Time:             baseTime.Add(time.Duration(20+i) * time.Second),
			AdditionalFields: json.RawMessage("{}"),
		})
		dbgen.AuditLog(t, realDB, database.AuditLog{
			UserID:           owner.UserID,
			OrganizationID:   owner.OrganizationID,
			ResourceType:     database.ResourceTypeGroupAIBudget,
			ResourceID:       groups[i].ID,
			ResourceTarget:   groups[i].Name,
			Action:           database.AuditActionWrite,
			Time:             baseTime.Add(time.Duration(40+i) * time.Second),
			AdditionalFields: json.RawMessage("{}"),
		})
		dbgen.AuditLog(t, realDB, database.AuditLog{
			UserID:           owner.UserID,
			OrganizationID:   owner.OrganizationID,
			ResourceType:     database.ResourceTypeUser,
			ResourceID:       users[i].ID,
			ResourceTarget:   "user with space",
			Action:           database.AuditActionCreate,
			Time:             baseTime.Add(time.Duration(60+i) * time.Second),
			AdditionalFields: json.RawMessage("{}"),
		})
		dbgen.AuditLog(t, realDB, database.AuditLog{
			UserID:           owner.UserID,
			OrganizationID:   owner.OrganizationID,
			ResourceType:     database.ResourceTypeWorkspaceBuild,
			ResourceID:       build.ID,
			ResourceTarget:   workspaces[0].Name,
			Action:           database.AuditActionStart,
			Time:             baseTime.Add(time.Duration(80+i) * time.Second),
			AdditionalFields: buildFields,
		})
	}

	counter.convertQueries.Store(0)
	counter.counting.Store(false)

	ctx := testutil.Context(t, testutil.WaitLong)
	alogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
		Pagination: codersdk.Pagination{Limit: 100},
	})
	counter.counting.Store(false)
	require.NoError(t, err)
	require.Len(t, alogs.AuditLogs, 100)
	require.Positive(t, counter.convertQueries.Load())
	require.LessOrEqual(t, counter.convertQueries.Load(), int64(8),
		"convertAuditLogs must batch-preload resources in <= 8 SQL queries for 100 rows")

	// Verify URL-escaping on resource links across all resource types.
	seen := map[codersdk.ResourceType]string{}
	for _, alog := range alogs.AuditLogs {
		if _, ok := seen[alog.ResourceType]; !ok {
			seen[alog.ResourceType] = alog.ResourceLink
		}
	}
	require.Equal(t, "/templates/tpl%2Fwith%20space", seen[codersdk.ResourceTypeTemplate])
	require.Equal(t, "/users?filter=user+with+space", seen[codersdk.ResourceTypeUser])
	require.Contains(t, seen[codersdk.ResourceTypeWorkspace], "/ws%2Fwith%20space")
	require.Contains(t, seen[codersdk.ResourceTypeWorkspaceBuild], "/ws%200%2Fspecial/builds/1")
	require.Contains(t, seen[codersdk.ResourceTypeGroupAIBudget], "/groups/group%2019%23special")
}

func TestAuditLogs_LocalizedBugFixes(t *testing.T) {
	t.Parallel()

	t.Run("GenerateFakeAuditLogParsesHostPort", func(t *testing.T) {
		t.Parallel()

		ctx := testutil.Context(t, testutil.WaitLong)
		client := coderdtest.New(t, nil)
		user := coderdtest.CreateFirstUser(t, client)

		err := client.CreateTestAuditLog(ctx, codersdk.CreateTestAuditLogRequest{
			ResourceID:     user.UserID,
			OrganizationID: user.OrganizationID,
		})
		require.NoError(t, err)

		alogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{Limit: 1},
		})
		require.NoError(t, err)
		require.Len(t, alogs.AuditLogs, 1)
		require.True(t, alogs.AuditLogs[0].IP.IsValid(), "IP must be parsed from RemoteAddr host:port")
	})

	t.Run("BuildLookupErrorReturnsEarlyWithoutNilWorkspaceQuery", func(t *testing.T) {
		t.Parallel()

		ctx := testutil.Context(t, testutil.WaitLong)
		realDB, ps := dbtestutil.NewDB(t)
		failingBuildID := uuid.New()
		counter := &countOnAuditFetchStore{
			auditQueryCounterStore: &auditQueryCounterStore{
				Store:             realDB,
				counting:          &atomic.Bool{},
				convertQueries:    &atomic.Int64{},
				workspaceByIDCall: &atomic.Int64{},
				failBuildLookupID: failingBuildID,
			},
		}
		logger := slogtest.Make(t, &slogtest.Options{IgnoreErrors: true})
		client := coderdtest.New(t, &coderdtest.Options{
			Database: counter,
			Pubsub:   ps,
			Logger:   &logger,
		})
		owner := coderdtest.CreateFirstUser(t, client)

		dbgen.AuditLog(t, realDB, database.AuditLog{
			UserID:           owner.UserID,
			OrganizationID:   owner.OrganizationID,
			ResourceType:     database.ResourceTypeWorkspaceBuild,
			ResourceID:       failingBuildID,
			ResourceTarget:   "ws",
			Action:           database.AuditActionStart,
			AdditionalFields: json.RawMessage("{}"),
		})

		counter.workspaceByIDCall.Store(0)
		counter.counting.Store(false)

		alogs, err := client.AuditLogs(ctx, codersdk.AuditLogsRequest{
			Pagination: codersdk.Pagination{Limit: 1},
		})
		counter.counting.Store(false)
		require.NoError(t, err)
		require.Len(t, alogs.AuditLogs, 1)
		require.False(t, alogs.AuditLogs[0].IsDeleted)
		require.Equal(t, int64(0), counter.workspaceByIDCall.Load(),
			"non-ErrNoRows build lookup failure must return early without querying GetWorkspaceByID(uuid.Nil)")
	})
}
