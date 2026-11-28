import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as apiModule from "#/api/api";
import { API } from "#/api/api";
import type { ProvisionerJobLog, WorkspaceBuild } from "#/api/typesGenerated";
import {
	MockWorkspace,
	MockWorkspaceAgent,
	MockWorkspaceAgentLogs,
	MockWorkspaceBuild,
	MockWorkspaceBuildLogs,
} from "#/testHelpers/entities";
import { renderWithAuth } from "#/testHelpers/renderHelpers";
import {
	createMockWebSocket,
	type MockWebSocketServer,
} from "#/testHelpers/websockets";
import { OneWayWebSocket } from "#/utils/OneWayWebSocket";
import WorkspaceBuildPage from "./WorkspaceBuildPage";
import { LOGS_TAB_KEY } from "./WorkspaceBuildPageView";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("WorkspaceBuildPage", () => {
	test("gets the right workspace build", async () => {
		const getWorkspaceBuildSpy = vi
			.spyOn(API, "getWorkspaceBuildByNumber")
			.mockResolvedValue(MockWorkspaceBuild);
		renderWithAuth(<WorkspaceBuildPage />, {
			route: `/@${MockWorkspace.owner_name}/${MockWorkspace.name}/builds/${MockWorkspace.latest_build.build_number}`,
			path: "/:username/:workspace/builds/:buildNumber",
		});
		await waitFor(() =>
			expect(getWorkspaceBuildSpy).toBeCalledWith(
				MockWorkspace.owner_name,
				MockWorkspace.name,
				MockWorkspaceBuild.build_number,
			),
		);
	});

	test("streams build logs over WebSocket", async () => {
		let mockServer: MockWebSocketServer | undefined;
		const watchBuildLogsSpy = vi
			.spyOn(apiModule, "watchBuildLogsByBuildId")
			.mockImplementation((buildId, { onMessage }) => {
				const [socket, server] = createMockWebSocket(
					`ws://localhost/api/v2/workspacebuilds/${buildId}/logs`,
				);
				mockServer = server;
				socket.addEventListener("message", (event) => {
					const parsed: ProvisionerJobLog = JSON.parse(event.data);
					onMessage(parsed);
				});
				return socket;
			});

		renderWithAuth(<WorkspaceBuildPage />, {
			route: `/@${MockWorkspace.owner_name}/${MockWorkspace.name}/builds/${MockWorkspace.latest_build.build_number}`,
			path: "/:username/:workspace/builds/:buildNumber",
		});

		await waitFor(() =>
			expect(watchBuildLogsSpy).toHaveBeenCalledWith(
				MockWorkspaceBuild.id,
				expect.objectContaining({ after: -1 }),
			),
		);

		const log = MockWorkspaceBuildLogs[3];
		expect(mockServer).toBeDefined();
		act(() => {
			mockServer?.publishMessage(
				new MessageEvent("message", { data: JSON.stringify(log) }),
			);
		});

		await screen.findByText(log.stage);
		await screen.findByText(log.output);
	});

	test("shows selected agent logs", async () => {
		let mockServer: MockWebSocketServer | undefined;

		vi.spyOn(apiModule, "watchWorkspaceAgentLogs").mockImplementation(
			(agentId, params) => {
				return new OneWayWebSocket({
					apiRoute: `/api/v2/workspaceagents/${agentId}/logs`,
					searchParams: new URLSearchParams({
						follow: "true",
						after: params?.after?.toString() || "0",
					}),
					websocketInit: (url, protocol) => {
						const [socket, server] = createMockWebSocket(url, protocol);
						mockServer = server;
						return socket;
					},
				});
			},
		);
		const user = userEvent.setup();

		renderWithAuth(<WorkspaceBuildPage />, {
			route: `/@${MockWorkspace.owner_name}/${MockWorkspace.name}/builds/${MockWorkspace.latest_build.build_number}?${LOGS_TAB_KEY}=${MockWorkspaceAgent.id}`,
			path: "/:username/:workspace/builds/:buildNumber",
		});

		await screen.findByText(`Build #${MockWorkspaceBuild.build_number}`);

		await user.click(
			screen.getByRole("tab", {
				name: `coder_agent.${MockWorkspaceAgent.name}`,
			}),
		);

		expect(mockServer).toBeDefined();
		act(() => {
			mockServer?.publishMessage(
				new MessageEvent("message", {
					data: JSON.stringify(MockWorkspaceAgentLogs),
				}),
			);
		});

		await screen.findByText(MockWorkspaceAgentLogs[0].output);
	});

	test("renders build sidebar entries as non-nested links with active current-page semantics", async () => {
		const mockPreviousBuild: WorkspaceBuild = {
			...MockWorkspaceBuild,
			id: "previous-build-id",
			build_number: MockWorkspaceBuild.build_number - 1,
		};
		vi.spyOn(API, "getWorkspaceBuildByNumber").mockResolvedValue(
			MockWorkspaceBuild,
		);
		vi.spyOn(API, "getWorkspaceBuilds").mockResolvedValue([
			MockWorkspaceBuild,
			mockPreviousBuild,
		]);

		renderWithAuth(<WorkspaceBuildPage />, {
			route: `/@${MockWorkspace.owner_name}/${MockWorkspace.name}/builds/${MockWorkspaceBuild.build_number}`,
			path: "/:username/:workspace/builds/:buildNumber",
		});

		const sidebar = await screen.findByRole("navigation");
		const [activeLink, previousLink] =
			await within(sidebar).findAllByRole("link");

		expect(within(sidebar).queryByRole("button")).toBeNull();
		expect(activeLink).toHaveAttribute("aria-current", "page");
		expect(activeLink).toHaveAttribute(
			"href",
			`/@${MockWorkspaceBuild.workspace_owner_name}/${MockWorkspaceBuild.workspace_name}/builds/${MockWorkspaceBuild.build_number}`,
		);
		expect(activeLink).not.toHaveAttribute("type");

		expect(previousLink).not.toHaveAttribute("aria-current");
		expect(previousLink).toHaveAttribute(
			"href",
			`/@${mockPreviousBuild.workspace_owner_name}/${mockPreviousBuild.workspace_name}/builds/${mockPreviousBuild.build_number}`,
		);
		expect(previousLink).not.toHaveAttribute("type");
	});
});
