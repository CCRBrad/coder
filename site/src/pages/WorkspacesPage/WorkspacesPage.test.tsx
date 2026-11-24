import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import type {
	CreateWorkspaceBuildRequest,
	Workspace,
} from "#/api/typesGenerated";
import {
	MockDormantOutdatedWorkspace,
	MockPendingWorkspace,
	MockRunningOutdatedWorkspace,
	MockStoppedWorkspace,
	MockWorkspace,
	MockWorkspaceBuild,
	MockWorkspaceBuildDelete,
	MockWorkspaceBuildStop,
	MockWorkspacesResponse,
} from "#/testHelpers/entities";
import { renderWithAuth } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import WorkspacesPage from "./WorkspacesPage";

const mockRunningWorkspace: Workspace = {
	...MockWorkspace,
	id: "ws-running",
	name: "ws-running",
};

const mockStoppedWorkspace: Workspace = {
	...MockStoppedWorkspace,
	id: "ws-stopped",
	name: "ws-stopped",
};

const mockPendingWorkspace: Workspace = {
	...MockPendingWorkspace,
	id: "ws-pending",
	name: "ws-pending",
};

const mockOutdatedWorkspace: Workspace = {
	...MockRunningOutdatedWorkspace,
	id: "ws-outdated",
	name: "ws-outdated",
};

const mockDormantWorkspace: Workspace = {
	...MockDormantOutdatedWorkspace,
	id: "ws-dormant",
	name: "ws-dormant",
};

type CapturedWorkspaceQuery = {
	q: string | null;
	limit: string | null;
	offset: string | null;
};

type CapturedBuildMutation = {
	workspaceId: string;
	body: CreateWorkspaceBuildRequest;
};

const setupWorkspaceHandlers = (
	workspaces: readonly Workspace[],
	count = workspaces.length,
) => {
	const workspaceQueries: CapturedWorkspaceQuery[] = [];
	const buildMutations: CapturedBuildMutation[] = [];

	server.use(
		http.get("/api/v2/workspaces", ({ request }) => {
			const url = new URL(request.url);
			workspaceQueries.push({
				q: url.searchParams.get("q"),
				limit: url.searchParams.get("limit"),
				offset: url.searchParams.get("offset"),
			});
			return HttpResponse.json({
				workspaces,
				count,
			});
		}),
		http.post<{ workspaceId: string }, CreateWorkspaceBuildRequest>(
			"/api/v2/workspaces/:workspaceId/builds",
			async ({ params, request }) => {
				const body = await request.json();
				const { workspaceId } = params;
				buildMutations.push({ workspaceId, body });

				if (body.transition === "stop") {
					return HttpResponse.json(MockWorkspaceBuildStop);
				}
				if (body.transition === "delete") {
					return HttpResponse.json(MockWorkspaceBuildDelete);
				}
				return HttpResponse.json(MockWorkspaceBuild);
			},
		),
	);

	return { workspaceQueries, buildMutations };
};

describe("WorkspacesPage", () => {
	it("fetches default user:me query, applies a status filter, and clears empty filtered results", async () => {
		const user = userEvent.setup();
		const { workspaceQueries } = setupWorkspaceHandlers([]);

		const { router } = renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		await waitFor(() =>
			expect(workspaceQueries.length).toBeGreaterThanOrEqual(1),
		);
		expect(workspaceQueries[0]).toEqual({
			q: "user:me",
			limit: "25",
			offset: "0",
		});

		await user.click(await screen.findByRole("button", { name: "Filters" }));
		await user.click(await screen.findByRole("option", { name: /running/i }));

		await waitFor(() => {
			const params = new URLSearchParams(router.state.location.search);
			expect(params.get("filter")).toBe("user:me status:running");
		});
		await waitFor(() =>
			expect(workspaceQueries.at(-1)).toEqual({
				q: "user:me status:running",
				limit: "25",
				offset: "0",
			}),
		);

		await user.click(await screen.findByRole("button", { name: /clear all/i }));

		await waitFor(() => {
			const params = new URLSearchParams(router.state.location.search);
			expect(params.get("filter")).toBe("");
		});
		await waitFor(() =>
			expect(workspaceQueries.at(-1)).toEqual({
				q: null,
				limit: "25",
				offset: "0",
			}),
		);
	}, 15_000);

	it("updates pagination offset in API requests and resets selected workspaces on page change", async () => {
		const user = userEvent.setup();
		const { workspaceQueries } = setupWorkspaceHandlers(
			[mockRunningWorkspace, mockStoppedWorkspace],
			MockWorkspacesResponse.count,
		);

		const { router } = renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		const firstCheckbox = await screen.findByRole("checkbox", {
			name: `Select workspace ${mockRunningWorkspace.name}`,
		});
		await user.click(firstCheckbox);
		expect(firstCheckbox).toBeChecked();

		await user.click(screen.getByRole("button", { name: "Last Page" }));

		await waitFor(() => {
			const params = new URLSearchParams(router.state.location.search);
			expect(params.get("page")).toBe("2");
		});
		await waitFor(() =>
			expect(workspaceQueries.at(-1)).toEqual({
				q: "user:me",
				limit: "25",
				offset: "25",
			}),
		);
		expect(firstCheckbox).not.toBeChecked();
	}, 15_000);

	it("starts only eligible stopped workspaces when select all is used", async () => {
		const user = userEvent.setup();
		const { workspaceQueries, buildMutations } = setupWorkspaceHandlers([
			mockStoppedWorkspace,
			mockPendingWorkspace,
			mockRunningWorkspace,
		]);

		renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		const selectAll = await screen.findByRole("checkbox", {
			name: "Select all workspaces",
		});
		await waitFor(() => expect(selectAll).toBeEnabled());
		await user.click(selectAll);

		expect(
			screen.getByRole("checkbox", {
				name: `Select workspace ${mockPendingWorkspace.name}`,
			}),
		).not.toBeChecked();

		await user.click(screen.getByRole("button", { name: "Bulk actions" }));
		await user.click(await screen.findByRole("menuitem", { name: "Start" }));

		await waitFor(() => expect(buildMutations).toHaveLength(1));
		expect(buildMutations).toEqual([
			{
				workspaceId: mockStoppedWorkspace.id,
				body: {
					transition: "start",
					template_version_id:
						mockStoppedWorkspace.latest_build.template_version_id,
					reason: "dashboard",
				},
			},
		]);
		await waitFor(() =>
			expect(workspaceQueries.length).toBeGreaterThanOrEqual(2),
		);
	}, 15_000);

	it("stops only running selected workspaces after confirmation", async () => {
		const user = userEvent.setup();
		const { buildMutations } = setupWorkspaceHandlers([
			mockStoppedWorkspace,
			mockRunningWorkspace,
		]);

		renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		const selectAll = await screen.findByRole("checkbox", {
			name: "Select all workspaces",
		});
		await waitFor(() => expect(selectAll).toBeEnabled());
		await user.click(selectAll);

		await user.click(screen.getByRole("button", { name: "Bulk actions" }));
		await user.click(await screen.findByRole("menuitem", { name: "Stop" }));
		await user.click(await screen.findByRole("button", { name: "Stop" }));

		await waitFor(() => expect(buildMutations).toHaveLength(1));
		expect(buildMutations).toEqual([
			{
				workspaceId: mockRunningWorkspace.id,
				body: { transition: "stop" },
			},
		]);
	}, 15_000);

	it("updates only non-dormant outdated workspaces after risk acknowledgement", async () => {
		const user = userEvent.setup();
		const { buildMutations } = setupWorkspaceHandlers([
			mockOutdatedWorkspace,
			mockDormantWorkspace,
			mockStoppedWorkspace,
		]);

		renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		const selectAll = await screen.findByRole("checkbox", {
			name: "Select all workspaces",
		});
		await waitFor(() => expect(selectAll).toBeEnabled());
		await user.click(selectAll);

		await user.click(screen.getByRole("button", { name: "Bulk actions" }));
		await user.click(await screen.findByRole("menuitem", { name: /Update/ }));
		await user.click(
			await screen.findByRole("checkbox", {
				name: "I acknowledge these risks.",
			}),
		);
		await user.click(screen.getByRole("button", { name: "Update" }));

		await waitFor(() => expect(buildMutations).toHaveLength(2), {
			timeout: 3000,
		});
		expect(buildMutations).toEqual([
			{
				workspaceId: mockOutdatedWorkspace.id,
				body: { transition: "stop" },
			},
			{
				workspaceId: mockOutdatedWorkspace.id,
				body: {
					transition: "start",
					template_version_id: mockOutdatedWorkspace.template_active_version_id,
					rich_parameter_values: [],
				},
			},
		]);
	}, 15_000);

	it("deletes all checked workspaces across the three-stage confirmation", async () => {
		const user = userEvent.setup();
		const { buildMutations } = setupWorkspaceHandlers([
			mockStoppedWorkspace,
			mockRunningWorkspace,
		]);

		renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		const selectAll = await screen.findByRole("checkbox", {
			name: "Select all workspaces",
		});
		await waitFor(() => expect(selectAll).toBeEnabled());
		await user.click(selectAll);

		await user.click(screen.getByRole("button", { name: "Bulk actions" }));
		await user.click(await screen.findByRole("menuitem", { name: /Delete/ }));
		await user.click(
			await screen.findByRole("button", { name: /Review selected workspaces/ }),
		);
		await user.click(
			await screen.findByRole("button", { name: /Confirm 2 workspaces/ }),
		);
		await user.click(
			await screen.findByRole("button", {
				name: "Delete 2 workspaces and 2 resources",
			}),
		);

		await waitFor(() => expect(buildMutations).toHaveLength(2));
		expect(buildMutations).toEqual([
			{ workspaceId: mockStoppedWorkspace.id, body: { transition: "delete" } },
			{ workspaceId: mockRunningWorkspace.id, body: { transition: "delete" } },
		]);
	}, 15_000);
});
