import type { Meta, StoryObj } from "@storybook/react-vite";
import { screen, userEvent, within } from "storybook/test";
import type { WorkspaceAppStatus } from "#/api/typesGenerated";
import {
	createTimestamp,
	MockWorkspace,
	MockWorkspaceAgent,
	MockWorkspaceApp,
	MockWorkspaceAppStatus,
	MockWorkspaceAppStatuses,
} from "#/testHelpers/entities";
import { withProxyProvider } from "#/testHelpers/storybook";
import { AppStatuses } from "./AppStatuses";

const meta: Meta<typeof AppStatuses> = {
	title: "pages/WorkspacePage/AppStatuses",
	component: AppStatuses,
	args: {
		referenceDate: new Date("2024-03-26T15:15:00Z"),
		agent: mockAgent(MockWorkspaceAppStatuses),
		workspace: MockWorkspace,
	},
	decorators: [withProxyProvider()],
};

export default meta;

type Story = StoryObj<typeof AppStatuses>;

export const Default: Story = {};

// Add a story with a "Working" status as the latest
export const WorkingState: Story = {
	args: {
		agent: mockAgent([
			{
				// This is now the latest (15:05:15) and is "working"
				...MockWorkspaceAppStatus,
				id: "status-8",
				icon: "", // Let the component handle the spinner icon
				message: "Processing final checks...",
				created_at: createTimestamp(5, 15), // 15:05:15 (after referenceDate)
				uri: "",
				state: "working" as const,
			},
			...MockWorkspaceAppStatuses,
		]),
	},
};

export const IdleState: Story = {
	args: {
		agent: mockAgent([
			{
				...MockWorkspaceAppStatus,
				id: "status-8",
				icon: "",
				message: "Done for now",
				created_at: createTimestamp(5, 20),
				uri: "",
				state: "idle" as const,
			},
			...MockWorkspaceAppStatuses,
		]),
	},
};

export const NoMessage: Story = {
	args: {
		agent: mockAgent([
			{
				...MockWorkspaceAppStatus,
				id: "status-8",
				icon: "",
				message: "",
				created_at: createTimestamp(5, 20),
				uri: "",
				state: "idle" as const,
			},
			...MockWorkspaceAppStatuses,
		]),
	},
};

export const LongStatusText: Story = {
	args: {
		agent: mockAgent([
			{
				// This is now the latest (15:05:15) and is "working"
				...MockWorkspaceAppStatus,
				id: "status-8",
				icon: "", // Let the component handle the spinner icon
				message:
					"Processing final checks with a very long message that exceeds the usual length to test how the component handles overflow and truncation in the UI. This should be long enough to ensure it wraps correctly and doesn't break the layout.",
				created_at: createTimestamp(5, 15), // 15:05:15 (after referenceDate)
				uri: "",
				state: "complete" as const,
			},
			...MockWorkspaceAppStatuses,
		]),
	},
};

export const SingleStatus: Story = {
	args: {
		agent: mockAgent([
			{
				...MockWorkspaceAppStatus,
				id: "status-1",
				icon: "",
				message: "Initial setup complete.",
				created_at: createTimestamp(5, 10), // 15:05:10 (after referenceDate)
				uri: "",
				state: "complete" as const,
			},
		]),
	},
};

export const MultipleStatuses: Story = {
	args: {
		agent: mockAgent([
			{
				...MockWorkspaceAppStatus,
				id: "status-1",
				icon: "",
				message: "Initial setup complete.",
				created_at: createTimestamp(5, 10), // 15:05:10 (after referenceDate)
				uri: "",
				state: "complete" as const,
			},
			{
				...MockWorkspaceAppStatus,
				id: "status-2",
				icon: "",
				message: "Working...",
				created_at: createTimestamp(5, 0), // 15:05:00 (after referenceDate)
				uri: "",
				state: "working" as const,
			},
		]),
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const submitButton = canvas.getByRole("button");
		await userEvent.click(submitButton);
		await canvas.findByText(/working/i);
	},
};

export const WithHttpsUri: Story = {
	args: {
		agent: mockAgent([
			{
				...MockWorkspaceAppStatus,
				id: "status-https",
				icon: "",
				message: "Opened pull request",
				created_at: createTimestamp(5, 15),
				uri: "https://git.example.com/coder/coder/pull/5678",
				state: "complete" as const,
			},
		]),
	},
};

export const WithFileUri: Story = {
	args: {
		agent: mockAgent([
			{
				...MockWorkspaceAppStatus,
				id: "status-file",
				icon: "",
				message: "Generated summary file",
				created_at: createTimestamp(5, 15),
				uri: "file:///home/coder/project/README.md",
				state: "complete" as const,
			},
		]),
	},
};

export const WithFileUriTooltip: Story = {
	args: WithFileUri.args,
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		await user.hover(
			within(canvasElement).getByRole("button", {
				name: "/home/coder/project/README.md",
			}),
		);
		await screen.findByRole("tooltip");
	},
};

const BLOCKED_STATUS_URI = `${"javascript"}:alert(1)`;

export const WithBlockedUri: Story = {
	args: {
		agent: mockAgent([
			{
				...MockWorkspaceAppStatus,
				id: "status-blocked",
				icon: "",
				message: "Blocked unsafe URI fallback",
				created_at: createTimestamp(5, 15),
				uri: BLOCKED_STATUS_URI,
				state: "complete" as const,
			},
		]),
	},
};

function mockAgent(statuses: WorkspaceAppStatus[]) {
	return {
		...MockWorkspaceAgent,
		apps: [
			{
				...MockWorkspaceApp,
				statuses,
			},
		],
	};
}
