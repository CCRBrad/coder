import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API } from "#/api/api";
import type { Workspace, WorkspaceAgent } from "#/api/typesGenerated";
import { DashboardContext } from "#/modules/dashboard/DashboardProvider";
import type { WorkspacePermissions } from "#/modules/workspaces/permissions";
import {
	MockAppearanceConfig,
	MockBuildInfo,
	MockEntitlements,
	MockOrganization,
	MockTemplate,
	MockWorkspace,
	MockWorkspaceAgent,
	MockWorkspaceResource,
} from "#/testHelpers/entities";
import { render } from "#/testHelpers/renderHelpers";
import { WorkspaceNotifications } from "./WorkspaceNotifications";

const mockPermissions: WorkspacePermissions = {
	readWorkspace: true,
	shareWorkspace: true,
	updateWorkspace: true,
	updateWorkspaceVersion: true,
	deleteFailedWorkspace: true,
};

const mockStartErrorAgent: WorkspaceAgent = {
	...MockWorkspaceAgent,
	id: "agent-start-error",
	status: "connected",
	lifecycle_state: "start_error",
	health: { healthy: false },
};

const mockUnhealthyAgent: WorkspaceAgent = {
	...MockWorkspaceAgent,
	id: "agent-unhealthy",
	status: "disconnected",
	lifecycle_state: "ready",
	health: { healthy: false },
};

const mockSafeTroubleshootingWorkspace: Workspace = {
	...MockWorkspace,
	outdated: false,
	health: {
		healthy: false,
		failing_agents: [mockStartErrorAgent.id],
	},
	latest_build: {
		...MockWorkspace.latest_build,
		status: "running",
		resources: [
			{
				...MockWorkspaceResource,
				agents: [
					{
						...mockStartErrorAgent,
						troubleshooting_url: "https://docs.example.com/troubleshoot",
					},
				],
			},
		],
	},
};

const mockBlockedTroubleshootingWorkspace: Workspace = {
	...MockWorkspace,
	outdated: false,
	health: {
		healthy: false,
		failing_agents: [
			mockStartErrorAgent.id,
			"agent-data-uri",
			"agent-file-uri",
		],
	},
	latest_build: {
		...MockWorkspace.latest_build,
		status: "running",
		resources: [
			{
				...MockWorkspaceResource,
				agents: [
					{
						...mockStartErrorAgent,
						troubleshooting_url: `${"javascript"}:alert(1)`,
					},
					{
						...mockStartErrorAgent,
						id: "agent-data-uri",
						troubleshooting_url: "data:text/html,<script>alert(1)</script>",
					},
					{
						...mockStartErrorAgent,
						id: "agent-file-uri",
						troubleshooting_url: "file:///etc/passwd",
					},
				],
			},
		],
	},
};

const mockMixedAgentsWorkspace: Workspace = {
	...MockWorkspace,
	outdated: false,
	health: {
		healthy: false,
		failing_agents: [mockUnhealthyAgent.id, "agent-safe-fallback"],
	},
	latest_build: {
		...MockWorkspace.latest_build,
		status: "running",
		resources: [
			{
				...MockWorkspaceResource,
				agents: [
					{
						...mockUnhealthyAgent,
						troubleshooting_url: `${"javascript"}:alert(1)`,
					},
					{
						...mockUnhealthyAgent,
						id: "agent-safe-fallback",
						troubleshooting_url: "http://docs.example.com/agent-health",
					},
				],
			},
		],
	},
};

const renderWorkspaceNotifications = (workspace: Workspace) =>
	render(
		<DashboardContext.Provider
			value={{
				appearance: MockAppearanceConfig,
				entitlements: MockEntitlements,
				experiments: [],
				buildInfo: MockBuildInfo,
				organizations: [MockOrganization],
				showOrganizations: false,
				canViewOrganizationSettings: true,
			}}
		>
			<WorkspaceNotifications
				workspace={workspace}
				template={MockTemplate}
				permissions={mockPermissions}
				onRestartWorkspace={vi.fn()}
				onUpdateWorkspace={vi.fn()}
				onActivateWorkspace={vi.fn()}
			/>
		</DashboardContext.Provider>,
	);

describe("WorkspaceNotifications", () => {
	beforeEach(() => {
		vi.spyOn(API, "getWorkspaceResolveAutostart").mockResolvedValue({
			parameter_mismatch: false,
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("opens a safe http or https troubleshooting URL with noopener,noreferrer", async () => {
		const user = userEvent.setup();
		const windowOpenSpy = vi.spyOn(window, "open").mockReturnValue(null);

		renderWorkspaceNotifications(mockSafeTroubleshootingWorkspace);

		await user.click(screen.getByRole("button", { name: "1 notification" }));
		await user.click(
			await screen.findByRole("button", { name: "Troubleshooting" }),
		);

		expect(windowOpenSpy).toHaveBeenCalledWith(
			"https://docs.example.com/troubleshoot",
			"_blank",
			"noopener,noreferrer",
		);
	});

	it("omits Troubleshooting when all agent troubleshooting URLs have blocked schemes", async () => {
		const user = userEvent.setup();
		const windowOpenSpy = vi.spyOn(window, "open").mockReturnValue(null);

		renderWorkspaceNotifications(mockBlockedTroubleshootingWorkspace);

		await user.click(screen.getByRole("button", { name: "1 notification" }));
		await screen.findByText("A startup script has failed");

		expect(
			screen.queryByRole("button", { name: "Troubleshooting" }),
		).toBeNull();
		expect(windowOpenSpy).not.toHaveBeenCalled();
	});

	it("skips blocked troubleshooting URLs and uses the first safe URL for unhealthy agents", async () => {
		const user = userEvent.setup();
		const windowOpenSpy = vi.spyOn(window, "open").mockReturnValue(null);

		renderWorkspaceNotifications(mockMixedAgentsWorkspace);

		await user.click(screen.getByRole("button", { name: "1 notification" }));
		await user.click(
			await screen.findByRole("button", { name: "Troubleshooting" }),
		);

		expect(windowOpenSpy).toHaveBeenCalledWith(
			"http://docs.example.com/agent-health",
			"_blank",
			"noopener,noreferrer",
		);
	});
});
