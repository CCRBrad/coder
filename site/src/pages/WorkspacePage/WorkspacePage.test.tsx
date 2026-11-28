import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockServerSocket from "jest-websocket-mock";
import { HttpResponse, http } from "msw";
import { useSearchParams } from "react-router";
import type { MockInstance } from "vitest";
import * as apiModule from "#/api/api";
import type { PreviewParameter, Workspace } from "#/api/typesGenerated";
import {
	DashboardContext,
	type DashboardProvider,
} from "#/modules/dashboard/DashboardProvider";
import type { WorkspacePermissions } from "#/modules/workspaces/permissions";
import {
	MockAppearanceConfig,
	MockBuildInfo,
	MockDeploymentConfig,
	MockEntitlements,
	MockFailedWorkspace,
	MockOrganization,
	MockOutdatedWorkspace,
	MockPendingWorkspace,
	MockPreviewParameter1,
	MockStartingWorkspace,
	MockStoppedWorkspace,
	MockTemplate,
	MockTemplateVersion2,
	MockWorkspace,
	MockWorkspaceBuild,
	MockWorkspaceBuildDelete,
	mockApiError,
} from "#/testHelpers/entities";
import {
	type RenderWithAuthOptions,
	render,
	renderWithAuth,
} from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import { WorkspaceBuildProgress } from "./WorkspaceBuildProgress";
import WorkspacePage from "./WorkspacePage";

const { API } = apiModule;

type RenderWorkspacePageOptions = Omit<RenderWithAuthOptions, "route" | "path">;

// Renders the workspace page and waits for it be loaded
const renderWorkspacePage = async (
	workspace: Workspace,
	options: RenderWorkspacePageOptions = {},
) => {
	vi.spyOn(API, "getWorkspaceByOwnerAndName").mockResolvedValue(workspace);
	vi.spyOn(API, "getTemplate").mockResolvedValueOnce(MockTemplate);
	vi.spyOn(API, "getDeploymentConfig").mockResolvedValueOnce(
		MockDeploymentConfig,
	);
	vi.spyOn(apiModule, "watchWorkspaceAgentLogs");

	const result = renderWithAuth(<WorkspacePage />, {
		...options,
		route: `/@${workspace.owner_name}/${workspace.name}`,
		path: "/:username/:workspace",
	});

	await screen.findByText(workspace.name);

	return result;
};

/**
 * Requests and responses related to workspace status are unrelated, so we can't
 * test in the usual way. Instead, test that button clicks produce the correct
 * requests and that responses produce the correct UI.
 *
 * We don't need to test the UI exhaustively because Storybook does that; just
 * enough to prove that the workspaceStatus was calculated correctly.
 */
const testButton = async (
	workspace: Workspace,
	name: string | RegExp,
	actionMock: MockInstance,
) => {
	await renderWorkspacePage(workspace);
	const workspaceActions = screen.getByTestId("workspace-actions");
	const button = within(workspaceActions).getByRole("button", { name });

	const user = userEvent.setup();
	await user.click(button);
	expect(actionMock).toHaveBeenCalled();
};

afterEach(() => {
	vi.useRealTimers();
	MockServerSocket.clean();
});

describe("WorkspacePage", () => {
	it("requests a delete job when the user presses Delete and confirms", async () => {
		const user = userEvent.setup({ delay: 0 });
		const deleteWorkspaceMock = vi
			.spyOn(API, "deleteWorkspace")
			.mockResolvedValueOnce(MockWorkspaceBuild);
		await renderWorkspacePage(MockWorkspace);

		// open the workspace action popover so we have access to all available ctas
		const trigger = screen.getByTestId("workspace-options-button");
		await user.click(trigger);

		// Click on delete
		const button = await screen.findByTestId("delete-button");
		await user.click(button);

		// Get dialog and confirm
		const dialog = await screen.findByTestId("dialog");
		const labelText = "Workspace name";
		const textField = within(dialog).getByLabelText(labelText);
		await user.type(textField, MockWorkspace.name);
		const confirmButton = within(dialog).getByRole("button", {
			name: "Delete",
			hidden: false,
		});
		await user.click(confirmButton);
		expect(deleteWorkspaceMock).toBeCalled();
	});

	it("orphans the workspace on delete if option is selected", async () => {
		const user = userEvent.setup({ delay: 0 });

		// set permissions
		server.use(
			http.post("/api/v2/authcheck", async () => {
				const permissions: WorkspacePermissions = {
					readWorkspace: true,
					shareWorkspace: true,
					updateWorkspace: true,
					updateWorkspaceVersion: true,
					deleteFailedWorkspace: true,
				};
				return HttpResponse.json(permissions);
			}),
		);

		const deleteWorkspaceMock = vi
			.spyOn(API, "deleteWorkspace")
			.mockResolvedValueOnce(MockWorkspaceBuildDelete);
		await renderWorkspacePage(MockFailedWorkspace);

		// open the workspace action popover so we have access to all available ctas
		const trigger = screen.getByTestId("workspace-options-button");
		await user.click(trigger);

		// Click on delete
		const button = await screen.findByTestId("delete-button");
		await user.click(button);

		// Get dialog and enter confirmation text
		const dialog = await screen.findByTestId("dialog");
		const labelText = "Workspace name";
		const textField = within(dialog).getByLabelText(labelText);
		await user.type(textField, MockFailedWorkspace.name);

		// check orphan option
		const orphanCheckbox = screen.getByTestId("orphan-checkbox");

		await user.click(orphanCheckbox);

		// confirm
		const confirmButton = within(dialog).getByRole("button", {
			name: "Delete",
			hidden: false,
		});
		await user.click(confirmButton);
		// arguments are workspace.name, log level (undefined), and orphan
		expect(deleteWorkspaceMock).toBeCalledWith<
			[string, apiModule.DeleteWorkspaceOptions]
		>(MockFailedWorkspace.id, {
			log_level: undefined,
			orphan: true,
		});
	});

	it("requests a start job when the user presses Start", async () => {
		server.use(
			http.get("/api/v2/users/:userId/workspace/:workspaceName", () => {
				return HttpResponse.json(MockStoppedWorkspace);
			}),
		);

		const startWorkspaceMock = vi
			.spyOn(API, "startWorkspace")
			.mockImplementation(() => Promise.resolve(MockWorkspaceBuild));

		await testButton(MockStoppedWorkspace, "Start", startWorkspaceMock);
	});

	it("requests a stop job when the user presses Stop", async () => {
		const stopWorkspaceMock = vi
			.spyOn(API, "stopWorkspace")
			.mockResolvedValueOnce(MockWorkspaceBuild);

		await testButton(MockWorkspace, "Stop", stopWorkspaceMock);
	});

	it("requests a stop when the user presses Restart", async () => {
		const stopWorkspaceMock = vi
			.spyOn(API, "stopWorkspace")
			.mockResolvedValueOnce(MockWorkspaceBuild);

		// Render
		await renderWorkspacePage(MockWorkspace);

		// Actions
		const user = userEvent.setup();
		await user.click(screen.getByTestId("workspace-restart-button"));
		const confirmButton = await screen.findByTestId("confirm-button");
		await user.click(confirmButton);

		// Assertions
		await waitFor(() => {
			expect(stopWorkspaceMock).toBeCalled();
		});
	});

	it("requests cancellation when the user presses Cancel", async () => {
		server.use(
			http.get("/api/v2/users/:userId/workspace/:workspaceName", () => {
				return HttpResponse.json(MockStartingWorkspace);
			}),
		);

		const user = userEvent.setup({ delay: 0 });
		const cancelWorkspaceMock = vi
			.spyOn(API, "cancelWorkspaceBuild")
			.mockImplementation(() => Promise.resolve({ message: "job canceled" }));
		await renderWorkspacePage(MockStartingWorkspace);

		// Click on Cancel
		const cancelButton = await screen.findByRole("button", { name: "Cancel" });
		await user.click(cancelButton);

		// Get dialog and confirm
		const dialog = await screen.findByTestId("dialog");
		const confirmButton = within(dialog).getByRole("button", {
			name: "Confirm",
			hidden: false,
		});
		await user.click(confirmButton);

		expect(cancelWorkspaceMock).toHaveBeenCalledWith(
			MockStartingWorkspace.latest_build.id,
			undefined,
		);
	});

	it("requests cancellation when the user presses Cancel and the workspace is pending", async () => {
		server.use(
			http.get("/api/v2/users/:userId/workspace/:workspaceName", () => {
				return HttpResponse.json(MockPendingWorkspace);
			}),
		);

		const user = userEvent.setup({ delay: 0 });
		const cancelWorkspaceMock = vi
			.spyOn(API, "cancelWorkspaceBuild")
			.mockImplementation(() => Promise.resolve({ message: "job canceled" }));
		await renderWorkspacePage(MockPendingWorkspace);

		// Click on Cancel
		const cancelButton = await screen.findByRole("button", { name: "Cancel" });
		await user.click(cancelButton);

		// Get dialog and confirm
		const dialog = await screen.findByTestId("dialog");
		const confirmButton = within(dialog).getByRole("button", {
			name: "Confirm",
			hidden: false,
		});
		await user.click(confirmButton);

		expect(cancelWorkspaceMock).toHaveBeenCalledWith(
			MockPendingWorkspace.latest_build.id,
			{ expect_status: "pending" },
		);
	});

	it("requests an update when the user presses Update", async () => {
		// Mocks
		vi.spyOn(API, "getWorkspaceByOwnerAndName").mockResolvedValueOnce(
			MockOutdatedWorkspace,
		);

		const updateWorkspaceMock = vi
			.spyOn(API, "updateWorkspace")
			.mockResolvedValueOnce(MockWorkspaceBuild);

		// Render
		await renderWorkspacePage(MockWorkspace);

		// Actions
		const user = userEvent.setup();
		await user.click(screen.getByTestId("workspace-update-button"));
		const confirmButton = await screen.findByTestId("confirm-button");
		await user.click(confirmButton);

		// Assertions
		await waitFor(() => {
			expect(updateWorkspaceMock).toBeCalled();
		});
	});

	describe("Retrying failed workspaces", () => {
		const retryButtonRe = /^Retry$/i;
		const retryDebugButtonRe = /^Debug$/i;

		describe("Retries a failed 'Start' transition", () => {
			const mockRetry = vi
				.spyOn(API, "retryWorkspace")
				.mockResolvedValue(MockWorkspaceBuild);
			const failedStart: Workspace = {
				...MockFailedWorkspace,
				latest_build: {
					...MockFailedWorkspace.latest_build,
					transition: "start",
				},
			};

			test("Retry with no debug", async () => {
				await testButton(failedStart, retryButtonRe, mockRetry);

				expect(mockRetry).toBeCalledWith(
					failedStart,
					failedStart.latest_build.template_version_id,
					undefined,
					undefined,
				);
			});

			test("Retry with debug logs", async () => {
				await testButton(failedStart, retryDebugButtonRe, mockRetry);

				expect(mockRetry).toBeCalledWith(
					failedStart,
					failedStart.latest_build.template_version_id,
					"debug",
					undefined,
				);
			});
		});

		describe("Retries a failed 'Stop' transition", () => {
			const mockStop = vi.spyOn(API, "stopWorkspace");
			const failedStop: Workspace = {
				...MockFailedWorkspace,
				latest_build: {
					...MockFailedWorkspace.latest_build,
					transition: "stop",
				},
			};

			test("Retry with no debug", async () => {
				await testButton(failedStop, retryButtonRe, mockStop);
				expect(mockStop).toBeCalledWith(failedStop.id, undefined);
			});

			test("Retry with debug logs", async () => {
				await testButton(failedStop, retryDebugButtonRe, mockStop);
				expect(mockStop).toBeCalledWith(failedStop.id, "debug");
			});
		});

		describe("Retries a failed 'Delete' transition", () => {
			const mockDelete = vi.spyOn(API, "deleteWorkspace");
			const failedDelete: Workspace = {
				...MockFailedWorkspace,
				latest_build: {
					...MockFailedWorkspace.latest_build,
					transition: "delete",
				},
			};

			test("Retry with no debug", async () => {
				await testButton(failedDelete, retryButtonRe, mockDelete);
				expect(mockDelete).toBeCalledWith(failedDelete.id, {
					logLevel: undefined,
				});
			});

			test("Retry with debug logs", async () => {
				await testButton(failedDelete, retryDebugButtonRe, mockDelete);
				expect(mockDelete).toBeCalledWith<
					[string, apiModule.DeleteWorkspaceOptions]
				>(failedDelete.id, {
					log_level: "debug",
				});
			});
		});

		it("sends users who must use the active version to its parameters when a retry fails", async () => {
			const workspace: Workspace = {
				...MockFailedWorkspace,
				outdated: true,
				template_require_active_version: true,
				template_active_version_id: MockTemplateVersion2.id,
			};
			server.use(
				http.post("/api/v2/authcheck", () => {
					const permissions: WorkspacePermissions = {
						readWorkspace: true,
						shareWorkspace: true,
						updateWorkspace: true,
						updateWorkspaceVersion: false,
						deleteFailedWorkspace: false,
					};
					return HttpResponse.json(permissions);
				}),
			);
			vi.spyOn(API, "retryWorkspace").mockRejectedValueOnce({
				...mockApiError({ message: "cannot use non-active version" }),
				code: "ERR_BAD_REQUEST",
			});

			const ParametersPage: React.FC = () => {
				const [searchParams] = useSearchParams();
				return (
					<div>Parameters for {searchParams.get("templateVersionId")}</div>
				);
			};
			await renderWorkspacePage(workspace, {
				extraRoutes: [
					{
						path: "/:username/:workspace/settings/parameters",
						element: <ParametersPage />,
					},
				],
			});

			const user = userEvent.setup();
			const workspaceActions = screen.getByTestId("workspace-actions");
			await user.click(
				within(workspaceActions).getByRole("button", { name: retryButtonRe }),
			);
			await user.click(
				await screen.findByRole("button", {
					name: "Review workspace settings",
				}),
			);

			expect(
				await screen.findByText(`Parameters for ${MockTemplateVersion2.id}`),
			).toBeInTheDocument();
		});
	});

	describe("Navigation to other pages", () => {
		it("Shows a quota link when quota budget is greater than 0. Link navigates user to /workspaces route with the URL params populated with the corresponding organization", async () => {
			vi.spyOn(API, "getWorkspaceQuota").mockResolvedValueOnce({
				budget: 25,
				credits_consumed: 2,
			});

			const MockDashboardProvider: typeof DashboardProvider = ({
				children,
			}) => (
				<DashboardContext.Provider
					value={{
						appearance: MockAppearanceConfig,
						entitlements: MockEntitlements,
						experiments: [],
						buildInfo: {
							...MockBuildInfo,
							version: "v0.0.0-test",
						},
						organizations: [MockOrganization],
						showOrganizations: true,
						canViewOrganizationSettings: true,
					}}
				>
					{children}
				</DashboardContext.Provider>
			);

			const MockWorkspacesPage: React.FC = () => {
				return <h1>Workspaces</h1>;
			};

			const workspace: Workspace = {
				...MockWorkspace,
				organization_name: MockOrganization.name,
			};

			const { router } = await renderWorkspacePage(workspace, {
				mockAuthProviders: {
					DashboardProvider: MockDashboardProvider,
				},
				extraRoutes: [
					{
						path: "/workspaces",
						element: <MockWorkspacesPage />,
					},
				],
			});

			const quotaLink = await screen.findByRole<HTMLAnchorElement>("link", {
				name: /\d+ credits of \d+/i,
			});

			const orgName = encodeURIComponent(MockOrganization.name);
			expect(
				quotaLink.href.endsWith(`/workspaces?filter=organization:${orgName}`),
			).toBe(true);

			const user = userEvent.setup();
			await user.click(quotaLink);

			await waitFor(() => screen.findByText("Workspaces"));
			expect(router.state.location.pathname).toBe("/workspaces");
			expect(router.state.location.search).toBe(
				`?filter=organization:${orgName}`,
			);
		});
	});

	describe("PERF-003: timings polling and build progress throttling", () => {
		it.each([
			["failed", MockFailedWorkspace],
			["stopped", MockStoppedWorkspace],
		])(
			"does not poll workspaceBuildTimings every 1s for a %s workspace",
			async (_, workspace) => {
				vi.useFakeTimers({ shouldAdvanceTime: true });
				const timingsSpy = vi
					.spyOn(API, "workspaceBuildTimings")
					.mockResolvedValue({
						provisioner_timings: [],
						agent_script_timings: [],
						agent_connection_timings: [],
					});

				await renderWorkspacePage(workspace);
				await waitFor(() => {
					expect(timingsSpy).toHaveBeenCalledTimes(1);
				});

				await act(async () => {
					await vi.advanceTimersByTimeAsync(5_000);
				});

				expect(timingsSpy).toHaveBeenCalledTimes(1);
			},
		);

		it("updates WorkspaceBuildProgress at 250ms intervals", async () => {
			vi.useFakeTimers();
			vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
			const mockRunningWorkspace: Workspace = {
				...MockStartingWorkspace,
				latest_build: {
					...MockStartingWorkspace.latest_build,
					job: {
						...MockStartingWorkspace.latest_build.job,
						status: "running",
						started_at: new Date(Date.now() - 200).toISOString(),
					},
				},
			};

			render(
				<WorkspaceBuildProgress
					workspace={mockRunningWorkspace}
					transitionStats={{ P50: 5_000, P95: 10_000 }}
				/>,
			);

			const progressBar = screen.getByRole("progressbar");
			const initialProgress = Number(progressBar.getAttribute("aria-valuenow"));
			expect(initialProgress).toBe(4);

			await act(async () => {
				await vi.advanceTimersByTimeAsync(250);
			});
			const midProgress = Number(progressBar.getAttribute("aria-valuenow"));
			expect(midProgress).toBeGreaterThan(initialProgress);
			expect(midProgress).toBe(9);

			await act(async () => {
				await vi.advanceTimersByTimeAsync(250);
			});
			const nextProgress = Number(progressBar.getAttribute("aria-valuenow"));
			expect(nextProgress).toBeGreaterThan(midProgress);
			expect(nextProgress).toBe(14);
		});
	});

	describe("BUG-020: retry and debug with ephemeral parameters", () => {
		const mockEphemeralParam: PreviewParameter = {
			...MockPreviewParameter1,
			ephemeral: true,
		};

		it("preserves retry and debug logLevel across ephemeral parameters for failed start", async () => {
			const user = userEvent.setup();
			vi.spyOn(API, "getTemplateVersionDynamicParameters").mockResolvedValue({
				id: 1,
				parameters: [mockEphemeralParam],
				diagnostics: [],
			});
			const retrySpy = vi
				.spyOn(API, "retryWorkspace")
				.mockResolvedValue(MockWorkspaceBuild);

			const mockFailedStart: Workspace = {
				...MockFailedWorkspace,
				latest_build: {
					...MockFailedWorkspace.latest_build,
					transition: "start",
				},
			};

			await renderWorkspacePage(mockFailedStart);
			const workspaceActions = screen.getByTestId("workspace-actions");

			await user.click(
				within(workspaceActions).getByRole("button", { name: /^Retry$/i }),
			);
			const retryDialog = await screen.findByRole("dialog");
			await user.click(
				within(retryDialog).getByRole("button", { name: /continue/i }),
			);

			await waitFor(() => {
				expect(retrySpy).toHaveBeenCalledWith(
					mockFailedStart,
					mockFailedStart.latest_build.template_version_id,
					undefined,
					undefined,
				);
			});

			retrySpy.mockClear();

			await user.click(
				within(workspaceActions).getByRole("button", { name: /^Debug$/i }),
			);
			const debugDialog = await screen.findByRole("dialog");
			await user.click(
				within(debugDialog).getByRole("button", { name: /continue/i }),
			);

			await waitFor(() => {
				expect(retrySpy).toHaveBeenCalledWith(
					mockFailedStart,
					mockFailedStart.latest_build.template_version_id,
					"debug",
					undefined,
				);
			});
		});

		it("preserves stop and delete retry transitions across ephemeral parameters", async () => {
			const user = userEvent.setup();
			vi.spyOn(API, "getTemplateVersionDynamicParameters").mockResolvedValue({
				id: 1,
				parameters: [mockEphemeralParam],
				diagnostics: [],
			});
			const stopSpy = vi
				.spyOn(API, "stopWorkspace")
				.mockResolvedValue(MockWorkspaceBuild);
			const deleteSpy = vi
				.spyOn(API, "deleteWorkspace")
				.mockResolvedValue(MockWorkspaceBuildDelete);

			const mockFailedStop: Workspace = {
				...MockFailedWorkspace,
				latest_build: {
					...MockFailedWorkspace.latest_build,
					transition: "stop",
				},
			};

			const firstRender = await renderWorkspacePage(mockFailedStop);
			await user.click(
				within(screen.getByTestId("workspace-actions")).getByRole("button", {
					name: /^Debug$/i,
				}),
			);
			await user.click(
				within(await screen.findByRole("dialog")).getByRole("button", {
					name: /continue/i,
				}),
			);
			await waitFor(() => {
				expect(stopSpy).toHaveBeenCalledWith(mockFailedStop.id, "debug");
			});
			firstRender.unmount();

			const mockFailedDelete: Workspace = {
				...MockFailedWorkspace,
				latest_build: {
					...MockFailedWorkspace.latest_build,
					transition: "delete",
				},
			};

			await renderWorkspacePage(mockFailedDelete);
			await user.click(
				within(screen.getByTestId("workspace-actions")).getByRole("button", {
					name: /^Retry$/i,
				}),
			);
			await user.click(
				within(await screen.findByRole("dialog")).getByRole("button", {
					name: /continue/i,
				}),
			);
			await waitFor(() => {
				expect(deleteSpy).toHaveBeenCalledWith(mockFailedDelete.id, {
					log_level: undefined,
				});
			});
		});
	});

	describe("A11Y-001: keyboard-accessible topbar breadcrumbs", () => {
		it("opens and dismisses owner, organization, and workspace breadcrumb popovers via keyboard", async () => {
			const user = userEvent.setup();
			const MockDashboardProvider: typeof DashboardProvider = ({
				children,
			}) => (
				<DashboardContext.Provider
					value={{
						appearance: MockAppearanceConfig,
						entitlements: MockEntitlements,
						experiments: [],
						buildInfo: {
							...MockBuildInfo,
							version: "v0.0.0-test",
						},
						organizations: [MockOrganization],
						showOrganizations: true,
						canViewOrganizationSettings: true,
					}}
				>
					{children}
				</DashboardContext.Provider>
			);

			const mockWorkspace: Workspace = {
				...MockWorkspace,
				organization_name: MockOrganization.name,
			};

			await renderWorkspacePage(mockWorkspace, {
				mockAuthProviders: {
					DashboardProvider: MockDashboardProvider,
				},
			});

			const ownerTrigger = screen.getByRole("button", {
				name: mockWorkspace.owner_name,
			});
			const orgTrigger = screen.getByRole("button", {
				name: MockOrganization.display_name,
			});
			const workspaceTrigger = screen.getByRole("button", {
				name: mockWorkspace.name,
			});

			ownerTrigger.focus();
			await user.keyboard("{Enter}");
			screen.getByRole("button", {
				name: mockWorkspace.owner_name,
				expanded: true,
			});
			await user.keyboard("{Escape}");
			screen.getByRole("button", {
				name: mockWorkspace.owner_name,
				expanded: false,
			});

			orgTrigger.focus();
			await user.keyboard("{Enter}");
			screen.getByRole("button", {
				name: MockOrganization.display_name,
				expanded: true,
			});
			await user.keyboard("{Escape}");
			screen.getByRole("button", {
				name: MockOrganization.display_name,
				expanded: false,
			});

			workspaceTrigger.focus();
			await user.keyboard("{Enter}");
			screen.getByRole("button", {
				name: mockWorkspace.name,
				expanded: true,
			});
			await user.keyboard("{Escape}");
			screen.getByRole("button", {
				name: mockWorkspace.name,
				expanded: false,
			});
		});
	});
});
