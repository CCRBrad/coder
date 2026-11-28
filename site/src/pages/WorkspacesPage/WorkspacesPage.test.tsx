import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, vi } from "vitest";
import { API } from "#/api/api";
import type {
	CreateWorkspaceBuildRequest,
	Workspace,
} from "#/api/typesGenerated";
import { toast } from "#/components/Toaster/toast";
import {
	MockDormantOutdatedWorkspace,
	MockOutdatedStoppedWorkspaceAlwaysUpdate,
	MockPendingWorkspace,
	MockRunningOutdatedWorkspace,
	MockStoppedWorkspace,
	MockWorkspace,
	MockWorkspaceAppStatus,
	MockWorkspaceBuild,
	MockWorkspaceBuildDelete,
	MockWorkspaceBuildStop,
	MockWorkspacesResponse,
	mockApiError,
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
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	const setupLocationStub = () => {
		const hrefSetter = vi.fn<(value: string) => void>();
		const origin = location.origin;
		vi.stubGlobal("location", {
			origin,
			protocol: location.protocol,
			host: location.host,
			hostname: location.hostname,
			port: location.port,
			pathname: "/workspaces",
			search: "",
			hash: "",
			assign: vi.fn(),
			replace: vi.fn(),
			reload: vi.fn(),
			toString: () => `${origin}/workspaces`,
			get href() {
				return `${origin}/workspaces`;
			},
			set href(value: string) {
				hrefSetter(value);
			},
		});
		return hrefSetter;
	};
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
			MockDormantOutdatedWorkspace,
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

	it("skips stopped workspaces that must be updated during batch start", async () => {
		const user = userEvent.setup();
		const mockMustUpdateStoppedWorkspace: Workspace = {
			...MockOutdatedStoppedWorkspaceAlwaysUpdate,
			id: "ws-must-update-stopped",
			name: "ws-must-update-stopped",
		};
		const { buildMutations } = setupWorkspaceHandlers([
			mockStoppedWorkspace,
			mockMustUpdateStoppedWorkspace,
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
	}, 15_000);

	it("renders safe links and badges in WorkspaceAppStatusLinks and blocks javascript: URIs", async () => {
		const javascriptUri = `${"javascript"}:alert(1)`;
		const fileUri = "file:///workspace/README.md";
		const httpsUri = "https://github.com/coder/coder/pull/1234";

		const mockWorkspaceStatusJs: Workspace = {
			...MockWorkspace,
			id: "ws-status-js",
			name: "ws-status-js",
			latest_app_status: {
				...MockWorkspaceAppStatus,
				id: "status-js",
				workspace_id: "ws-status-js",
				uri: javascriptUri,
			},
		};
		const mockWorkspaceStatusFile: Workspace = {
			...MockWorkspace,
			id: "ws-status-file",
			name: "ws-status-file",
			latest_app_status: {
				...MockWorkspaceAppStatus,
				id: "status-file",
				workspace_id: "ws-status-file",
				uri: fileUri,
			},
		};
		const mockWorkspaceStatusHttps: Workspace = {
			...MockWorkspace,
			id: "ws-status-https",
			name: "ws-status-https",
			latest_app_status: {
				...MockWorkspaceAppStatus,
				id: "status-https",
				workspace_id: "ws-status-https",
				uri: httpsUri,
			},
		};

		setupWorkspaceHandlers([
			mockWorkspaceStatusJs,
			mockWorkspaceStatusFile,
			mockWorkspaceStatusHttps,
		]);

		renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		const externalLink = await screen.findByRole("link", { name: httpsUri });
		expect(externalLink).toHaveAttribute("href", httpsUri);
		expect(externalLink).toHaveAttribute("target", "_blank");
		expect(externalLink).toHaveAttribute("rel", "noopener noreferrer");

		const fileBadge = screen.getByRole("img", { name: fileUri });
		fileBadge.focus();
		expect(fileBadge).toHaveFocus();
		expect(screen.queryByRole("link", { name: fileUri })).toBeNull();

		expect(screen.queryByRole("link", { name: /javascript/i })).toBeNull();
		expect(screen.queryByRole("img", { name: /javascript/i })).toBeNull();
	}, 15_000);

	it("purges minted key from MutationCache after VSCodeIconLink opens VS Code", async () => {
		const user = userEvent.setup();
		const hrefSetter = setupLocationStub();
		const mintedKey = "minted-vscode-secret-token";
		vi.spyOn(API, "getApiKey").mockResolvedValue({ key: mintedKey });
		setupWorkspaceHandlers([mockRunningWorkspace]);

		const { queryClient } = renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		await user.click(
			await screen.findByRole("button", { name: "Open VSCode" }),
		);

		await waitFor(() =>
			expect(hrefSetter).toHaveBeenCalledWith(
				expect.stringContaining(`token=${mintedKey}`),
			),
		);
		await waitFor(() =>
			expect(queryClient.getMutationCache().getAll()).toHaveLength(0),
		);
	}, 15_000);

	it("surfaces an error toast and skips navigation when VSCodeIconLink key minting fails", async () => {
		const user = userEvent.setup();
		const hrefSetter = setupLocationStub();
		const toastError = vi.spyOn(toast, "error");
		vi.spyOn(API, "getApiKey").mockRejectedValue(
			mockApiError({ message: "Key minting failed" }),
		);
		setupWorkspaceHandlers([mockRunningWorkspace]);

		const { queryClient } = renderWithAuth(<WorkspacesPage />, {
			route: "/workspaces",
			path: "/workspaces",
		});

		await user.click(
			await screen.findByRole("button", { name: "Open VSCode" }),
		);

		await waitFor(() =>
			expect(toastError).toHaveBeenCalledWith(
				"Key minting failed",
				expect.objectContaining({ description: undefined }),
			),
		);
		expect(hrefSetter).not.toHaveBeenCalled();
		await waitFor(() =>
			expect(queryClient.getMutationCache().getAll()).toHaveLength(0),
		);
	}, 15_000);
});
