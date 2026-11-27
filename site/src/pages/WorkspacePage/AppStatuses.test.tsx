import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { WorkspaceAgent } from "#/api/typesGenerated";
import {
	MockWorkspace,
	MockWorkspaceAgent,
	MockWorkspaceApp,
	MockWorkspaceAppStatus,
} from "#/testHelpers/entities";
import { renderWithAuth } from "#/testHelpers/renderHelpers";
import { AppStatuses, sortAppStatusesByRecency } from "./AppStatuses";

const JAVASCRIPT_URI = `${"javascript"}:alert(1)`;

const mockJavascriptStatusAgent: WorkspaceAgent = {
	...MockWorkspaceAgent,
	apps: [
		{
			...MockWorkspaceApp,
			statuses: [
				{
					...MockWorkspaceAppStatus,
					id: "status-javascript",
					uri: JAVASCRIPT_URI,
					message: "Status message",
					created_at: "2024-03-26T15:10:00Z",
				},
			],
		},
	],
};

const mockDataStatusAgent: WorkspaceAgent = {
	...MockWorkspaceAgent,
	apps: [
		{
			...MockWorkspaceApp,
			statuses: [
				{
					...MockWorkspaceAppStatus,
					id: "status-data",
					uri: "data:text/html,<script>alert(1)</script>",
					message: "Status message",
					created_at: "2024-03-26T15:10:00Z",
				},
			],
		},
	],
};

const mockVbscriptStatusAgent: WorkspaceAgent = {
	...MockWorkspaceAgent,
	apps: [
		{
			...MockWorkspaceApp,
			statuses: [
				{
					...MockWorkspaceAppStatus,
					id: "status-vbscript",
					uri: "vbscript:msgbox('xss')",
					message: "Status message",
					created_at: "2024-03-26T15:10:00Z",
				},
			],
		},
	],
};

const httpsStatusUrl = "https://github.com/coder/coder/pull/5678";

const mockHttpsStatusAgent: WorkspaceAgent = {
	...MockWorkspaceAgent,
	apps: [
		{
			...MockWorkspaceApp,
			statuses: [
				{
					...MockWorkspaceAppStatus,
					id: "status-https",
					uri: httpsStatusUrl,
					message: "Status message",
					created_at: "2024-03-26T15:10:00Z",
				},
			],
		},
	],
};

const mockMultiAppAgent: WorkspaceAgent = {
	...MockWorkspaceAgent,
	apps: [
		{
			...MockWorkspaceApp,
			id: "app-older",
			slug: "app-older",
			display_name: "Older App",
			statuses: [
				{
					...MockWorkspaceAppStatus,
					id: "status-older",
					app_id: "app-older",
					uri: "",
					message: "Older app status",
					created_at: "2024-03-26T15:00:00Z",
				},
				{
					...MockWorkspaceAppStatus,
					id: "status-invalid-date",
					app_id: "app-older",
					uri: "",
					message: "Invalid date status",
					created_at: "not-a-date",
				},
			],
		},
		{
			...MockWorkspaceApp,
			id: "app-newer",
			slug: "app-newer",
			display_name: "Newer App",
			statuses: [
				{
					...MockWorkspaceAppStatus,
					id: "status-newer-a",
					app_id: "app-newer",
					uri: "",
					message: "Tiebreak A",
					created_at: "2024-03-26T15:12:00Z",
				},
				{
					...MockWorkspaceAppStatus,
					id: "status-newer-b",
					app_id: "app-newer",
					uri: "",
					message: "Tiebreak B",
					created_at: "2024-03-26T15:12:00Z",
				},
			],
		},
	],
};

describe("AppStatuses", () => {
	const renderAppStatuses = (agent: WorkspaceAgent) =>
		renderWithAuth(
			<AppStatuses
				workspace={MockWorkspace}
				agent={agent}
				referenceDate={new Date("2024-03-26T15:15:00Z")}
			/>,
		);

	it.each([
		["javascript", mockJavascriptStatusAgent, JAVASCRIPT_URI],
		["data", mockDataStatusAgent, "data:text/html,<script>alert(1)</script>"],
		["vbscript", mockVbscriptStatusAgent, "vbscript:msgbox('xss')"],
	])(
		"blocks dangerous %s scheme URI from rendering an active link",
		async (_label, agent, uri) => {
			renderAppStatuses(agent);

			await screen.findByText("Status message");
			for (const link of screen.queryAllByRole("link")) {
				expect(link).not.toHaveAttribute("href", uri);
			}
		},
	);

	it("renders safe https status URIs with noopener noreferrer", async () => {
		renderAppStatuses(mockHttpsStatusAgent);

		const statusLink = await screen.findByRole("link", { name: /github\./i });
		expect(statusLink).toHaveAttribute("href", httpsStatusUrl);
		expect(statusLink).toHaveAttribute("target", "_blank");
		expect(statusLink).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("sorts statuses across multiple apps by created_at DESC with valid-date and id tie-breaking", () => {
		const sorted = sortAppStatusesByRecency(mockMultiAppAgent.apps);
		expect(sorted.map((status) => status.id)).toEqual([
			"status-newer-b",
			"status-newer-a",
			"status-older",
			"status-invalid-date",
		]);
	});

	it("toggles status history button between Show statuses and Hide statuses", async () => {
		const user = userEvent.setup();
		renderAppStatuses(mockMultiAppAgent);

		const toggleButton = await screen.findByRole("button", {
			name: "Show statuses",
		});
		await user.click(toggleButton);
		expect(toggleButton).toHaveAccessibleName("Hide statuses");

		await user.click(toggleButton);
		expect(toggleButton).toHaveAccessibleName("Show statuses");
	});
});
