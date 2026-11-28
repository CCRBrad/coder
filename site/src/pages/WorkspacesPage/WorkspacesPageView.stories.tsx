import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { userEvent, within } from "storybook/test";
import { buildInfoKey } from "#/api/queries/buildInfo";
import {
	type Workspace,
	type WorkspaceStatus,
	WorkspaceStatuses,
} from "#/api/typesGenerated";
import type { UseFilterResult } from "#/components/Filter/Filter";
import { getDefaultFilterProps } from "#/components/Filter/storyHelpers";
import { DEFAULT_RECORDS_PER_PAGE } from "#/components/PaginationWidget/utils";
import {
	MockBuildInfo,
	MockOrganization,
	MockPendingProvisionerJob,
	MockTemplate,
	MockUserOwner,
	MockWorkspace,
	MockWorkspaceAgent,
	MockWorkspaceApp,
	MockWorkspaceAppStatus,
	MockWorkspaceSubAgent,
	mockApiError,
} from "#/testHelpers/entities";
import {
	withAuthProvider,
	withDashboardProvider,
	withProxyProvider,
} from "#/testHelpers/storybook";
import { WorkspacesPageView } from "./WorkspacesPageView";

const createWorkspace = (
	name: string,
	status: WorkspaceStatus,
	outdated = false,
	lastUsedAt = "0001-01-01",
	dormantAt?: string,
	deletingAt?: string,
): Workspace => {
	return {
		...MockWorkspace,
		id: `workspace-${name}`,
		name: name,
		outdated,
		latest_build: {
			...MockWorkspace.latest_build,
			status,
			job:
				status === "pending"
					? MockPendingProvisionerJob
					: MockWorkspace.latest_build.job,
		},
		last_used_at: lastUsedAt,
		dormant_at: dormantAt || null,
		deleting_at: deletingAt || null,
	};
};

// This is type restricted to prevent future statuses from slipping
// through the cracks unchecked!
const workspaces = WorkspaceStatuses.map((status) =>
	createWorkspace(status, status),
);

const additionalWorkspaces: Record<string, Workspace> = {
	today: createWorkspace(
		"running-outdated",
		"running",
		true,
		"2026-05-04T09:00:00Z",
	),
	old: createWorkspace("old-outdated", "running", true, "2026-04-27T12:00:00Z"),
	oldStopped: createWorkspace(
		"old-stopped-outdated",
		"stopped",
		true,
		"2026-04-27T12:00:00Z",
	),
	oldRequireActiveVersion: {
		...createWorkspace(
			"old-require-active-version-outdated",
			"running",
			true,
			"2026-04-27T12:00:00Z",
		),
		template_require_active_version: true,
	},
	oldStoppedRequireActiveVersion: {
		...createWorkspace(
			"old-stopped-require-active-version-outdated",
			"stopped",
			true,
			"2026-04-27T12:00:00Z",
		),
		template_require_active_version: true,
	},
	veryOld: createWorkspace(
		"very-old-running-outdated",
		"running",
		true,
		"2026-03-31T12:00:00Z",
	),
};

const dormantWorkspaces: Record<string, Workspace> = {
	dormantNoDelete: createWorkspace(
		"dormant-no-delete",
		"stopped",
		false,
		"2026-04-04T12:00:00Z",
		"2026-04-04T12:00:00Z",
	),
	dormantAutoDelete: createWorkspace(
		"dormant-auto-delete",
		"stopped",
		false,
		"2026-04-04T12:00:00Z",
		"2026-04-04T12:00:00Z",
		"2026-06-02T12:00:00Z",
	),
};

const allWorkspaces = [
	...Object.values(workspaces),
	...Object.values(additionalWorkspaces),
];

const defaultFilter = getDefaultFilterProps<{ filter: UseFilterResult }>({
	query: "user:me",
	values: {
		owner: MockUserOwner.username,
		template: undefined,
		status: undefined,
	},
}).filter;

const mockTemplates = [
	MockTemplate,
	...[1, 2, 3, 4].map((num) => {
		return {
			...MockTemplate,
			active_user_count: num * 3,
			display_name: `Extra Template ${num}`,
			description: "Auto-Generated template",
			icon: num % 2 === 0 ? "" : "/icon/goland.svg",
		};
	}),
];

const meta: Meta<typeof WorkspacesPageView> = {
	title: "pages/WorkspacesPage",
	component: WorkspacesPageView,
	args: {
		limit: DEFAULT_RECORDS_PER_PAGE,
		filter: defaultFilter,
		checkedWorkspaces: [],
		templates: mockTemplates,
		templatesFetchStatus: "success",
		canCreateWorkspace: true,
		count: 13,
		page: 1,
	},
	parameters: {
		queries: [
			{
				key: buildInfoKey,
				data: MockBuildInfo,
			},
		],
		user: MockUserOwner,
	},
	decorators: [withAuthProvider, withDashboardProvider, withProxyProvider()],
};

export default meta;
type Story = StoryObj<typeof WorkspacesPageView>;

export const SelectAllMixedEligibility: Story = {
	args: {
		workspaces: [
			createWorkspace("stopped", "stopped"),
			createWorkspace("pending", "pending"),
			createWorkspace("running", "running"),
		],
		count: 3,
	},
	render: function Render(args) {
		const [checkedWorkspaces, setCheckedWorkspaces] = useState<
			readonly Workspace[]
		>([]);
		return (
			<WorkspacesPageView
				{...args}
				checkedWorkspaces={checkedWorkspaces}
				onCheckChange={setCheckedWorkspaces}
			/>
		);
	},
	play: async ({ canvasElement }) => {
		await userEvent.click(
			within(canvasElement).getByRole("checkbox", {
				name: "Select all workspaces",
			}),
		);
	},
};

export const NoEligibleWorkspaces: Story = {
	args: {
		workspaces: [
			createWorkspace("pending", "pending"),
			createWorkspace("deleting", "deleting"),
		],
		count: 2,
	},
};

export const SelectedIneligibleWorkspaces: Story = {
	args: {
		...NoEligibleWorkspaces.args,
		checkedWorkspaces: NoEligibleWorkspaces.args?.workspaces,
	},
	render: function Render(args) {
		const [checkedWorkspaces, setCheckedWorkspaces] = useState(
			args.checkedWorkspaces,
		);
		return (
			<WorkspacesPageView
				{...args}
				checkedWorkspaces={checkedWorkspaces}
				onCheckChange={setCheckedWorkspaces}
			/>
		);
	},
};

export const FilteredPaginationSummary: Story = {
	args: {
		workspaces: allWorkspaces,
		count: allWorkspaces.length,
	},
};

export const FilteredSingleResult: Story = {
	args: {
		workspaces: [MockWorkspace],
		count: 1,
	},
};

export const UnfilteredSingleResult: Story = {
	args: {
		workspaces: [MockWorkspace],
		count: 1,
		filter: { ...defaultFilter, query: "", used: false },
	},
};

export const LastPageWithOneResult: Story = {
	args: {
		workspaces: [MockWorkspace],
		count: DEFAULT_RECORDS_PER_PAGE + 1,
		page: 2,
	},
};

export const UnfilteredEmptySummary: Story = {
	args: {
		workspaces: [],
		count: 0,
		filter: { ...defaultFilter, query: "", used: false },
	},
};

export const FilteredEmptySummary: Story = {
	args: {
		workspaces: [],
		count: 0,
		filter: { ...defaultFilter, query: "status:running", used: true },
	},
};

export const UnfilteredPaginationSummary: Story = {
	args: {
		workspaces: allWorkspaces,
		count: allWorkspaces.length,
		filter: { ...defaultFilter, query: "", used: false },
	},
};

export const CannotCreateWorkspace: Story = {
	args: {
		workspaces: [],
		count: 0,
		canCreateWorkspace: false,
	},
};

export const CannotCreateWorkspaceWithWorkspaces: Story = {
	args: {
		workspaces: allWorkspaces,
		count: allWorkspaces.length,
		canCreateWorkspace: false,
	},
};

export const CannotCreateWorkspaceWithFilter: Story = {
	args: {
		workspaces: [],
		count: 0,
		canCreateWorkspace: false,
		filter: { ...defaultFilter, used: true },
	},
};

export const AllStates: Story = {
	args: {
		workspaces: allWorkspaces,
		count: allWorkspaces.length,
	},
};

export const Loading: Story = {
	args: {
		workspaces: undefined,
		count: undefined,
	},
};

export const AllStatesWithFavorites: Story = {
	args: {
		workspaces: allWorkspaces.map((workspace, i) => ({
			...workspace,
			// NOTE: testing sort order is not relevant here.
			favorite: i % 2 === 0,
		})),
		count: allWorkspaces.length,
	},
};

const icons = [
	"/icon/code.svg",
	"/icon/aws.svg",
	"/icon/docker-white.svg",
	"/icon/docker.svg",
	"",
	"/icon/doesntexist.svg",
];

export const Icons: Story = {
	args: {
		workspaces: allWorkspaces.map((workspace, i) => ({
			...workspace,
			template_icon: icons[i % icons.length],
		})),
		count: allWorkspaces.length,
	},
};

export const OwnerHasNoWorkspaces: Story = {
	args: {
		workspaces: [],
		count: 0,
		canCreateTemplate: true,
		canCreateWorkspace: true,
	},
};

export const OwnerHasNoWorkspacesAndNoTemplates: Story = {
	args: {
		workspaces: [],
		templates: [],
		count: 0,
		canCreateTemplate: true,
		canCreateWorkspace: true,
	},
};

export const UserHasNoWorkspaces: Story = {
	args: {
		workspaces: [],
		count: 0,
		canCreateTemplate: false,
		canCreateWorkspace: true,
	},
};

export const UserHasNoWorkspacesAndNoTemplates: Story = {
	args: {
		workspaces: [],
		templates: [],
		count: 0,
		canCreateTemplate: false,
		canCreateWorkspace: true,
	},
};

export const NoSearchResults: Story = {
	args: {
		workspaces: [],
		filter: {
			...defaultFilter,
			query: "searchwithnoresults",
			used: true,
		},
		count: 0,
	},
};

export const UnhealthyWorkspace: Story = {
	args: {
		workspaces: [
			{
				...createWorkspace("unhealthy", "running"),
				health: {
					healthy: false,
					failing_agents: [],
				},
			},
		],
	},
};

export const DormantWorkspaces: Story = {
	args: {
		workspaces: Object.values(dormantWorkspaces),
		count: Object.values(dormantWorkspaces).length,
	},
};

export const WithError: Story = {
	args: {
		error: mockApiError({ message: "Something went wrong" }),
	},
};

export const InvalidPageNumber: Story = {
	args: {
		workspaces: [],
		count: 200,
		limit: 25,
		page: 1000,
	},
};

export const MultipleApps: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				name: "multiple-apps",
				latest_build: {
					...MockWorkspace.latest_build,
					resources: [
						{
							...MockWorkspace.latest_build.resources[0],
							agents: [
								{
									...MockWorkspaceAgent,
									apps: [
										{
											...MockWorkspaceAgent.apps[0],
											display_name: "App 1",
											id: "app-1",
										},
										{
											...MockWorkspaceAgent.apps[0],
											display_name: "App 2",
											id: "app-2",
										},
									],
								},
							],
						},
					],
				},
			},
		],
		count: allWorkspaces.length,
	},
};

// The shortcuts row only renders apps from the parent agent (the agent without
// a `parent_id`). Apps from sub-agents, such as those created by devcontainers,
// are excluded so the row stays deterministic regardless of agent ordering.
export const ParentAgentApps: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				name: "parent-agent-apps",
				latest_build: {
					...MockWorkspace.latest_build,
					resources: [
						{
							...MockWorkspace.latest_build.resources[0],
							agents: [
								// Sub-agent is listed first to prove ordering does
								// not determine which apps are shown.
								{
									...MockWorkspaceSubAgent,
									display_apps: [],
									apps: [
										{
											...MockWorkspaceApp,
											id: "sub-agent-app",
											slug: "sub-agent-app",
											display_name: "Sub Agent App",
											health: "healthy",
										},
									],
								},
								{
									...MockWorkspaceAgent,
									display_apps: [],
									apps: [
										{
											...MockWorkspaceApp,
											id: "parent-agent-app",
											slug: "parent-agent-app",
											display_name: "Parent Agent App",
											health: "healthy",
										},
									],
								},
							],
						},
					],
				},
			},
		],
		count: allWorkspaces.length,
	},
};

// An external app with an unparsable URL must not crash the table. Its icon
// renders as a non-navigating button with an explanatory label instead of a
// broken link.
export const InvalidAppUrl: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				name: "invalid-app-url",
				latest_build: {
					...MockWorkspace.latest_build,
					resources: [
						{
							...MockWorkspace.latest_build.resources[0],
							agents: [
								{
									...MockWorkspaceAgent,
									display_apps: [],
									apps: [
										{
											...MockWorkspaceApp,
											id: "invalid-app",
											slug: "invalid-app",
											display_name: "Broken App",
											health: "healthy",
											external: true,
											// A bare string with no scheme is unparsable
											// by the URL constructor.
											url: "my-repo",
										},
									],
								},
							],
						},
					],
				},
			},
		],
		count: allWorkspaces.length,
	},
};

export const SessionTokenLinkBlocked: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				name: "session-token-link-blocked",
				latest_build: {
					...MockWorkspace.latest_build,
					resources: [
						{
							...MockWorkspace.latest_build.resources[0],
							agents: [
								{
									...MockWorkspaceAgent,
									display_apps: [],
									apps: [
										{
											...MockWorkspaceApp,
											id: "blocked-app",
											slug: "blocked-app",
											display_name: "Blocked App",
											health: "healthy",
											external: true,
											url: "vscode://coder.coder-remote/open?url=https://attacker.example&token=$SESSION_TOKEN",
										},
									],
								},
							],
						},
					],
				},
			},
		],
		count: allWorkspaces.length,
	},
};

const BLOCKED_STATUS_URI = `${"javascript"}:alert(1)`;

export const AppStatusFileUri: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				id: "ws-status-file",
				name: "status-file-uri",
				latest_app_status: {
					...MockWorkspaceAppStatus,
					id: "status-file",
					workspace_id: "ws-status-file",
					uri: "file:///home/coder/project/README.md",
				},
			},
		],
		count: 1,
	},
};

export const AppStatusHttpsUri: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				id: "ws-status-https",
				name: "status-https-uri",
				latest_app_status: {
					...MockWorkspaceAppStatus,
					id: "status-https",
					workspace_id: "ws-status-https",
					uri: "https://git.example.com/org/repo/pull/1234",
				},
			},
		],
		count: 1,
	},
};

export const AppStatusBlockedUri: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				id: "ws-status-blocked",
				name: "status-blocked-uri",
				latest_app_status: {
					...MockWorkspaceAppStatus,
					id: "status-blocked",
					workspace_id: "ws-status-blocked",
					uri: BLOCKED_STATUS_URI,
				},
			},
		],
		count: 1,
	},
};

export const ShowOrganizations: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				name: "other-org-workspace",
				organization_name: "limbus-co",
			},
		],
	},

	parameters: {
		showOrganizations: true,
		organizations: [
			{
				...MockOrganization,
				name: "limbus-co",
				display_name: "Limbus Company, LLC",
			},
		],
	},
};

export const ShowWorkspaceChats: Story = {
	args: {
		workspaces: [
			{
				...MockWorkspace,
				name: "regular-workspace",
			},
			{
				...MockWorkspace,
				id: "ws-with-agent",
				name: "agent-workspace",
			},
		],
		chatsByWorkspace: { "ws-with-agent": "some-chat-id" },
	},
};

export const WithCheckedWorkspaces: Story = {
	args: {
		workspaces: allWorkspaces.slice(0, 5),
		checkedWorkspaces: allWorkspaces.slice(0, 2),
		count: 5,
	},
};

// An invalid filter query returns an API validation error. The page suppresses
// its ErrorAlert for validation errors, so the message must surface on the
// filter itself and the input must be marked invalid.
export const WithFilterError: Story = {
	args: {
		workspaces: [],
		count: 0,
		error: mockApiError({
			message: "Invalid filter query.",
			validations: [
				{ field: "q", detail: 'Query param "q" has an invalid value.' },
			],
		}),
	},
};
