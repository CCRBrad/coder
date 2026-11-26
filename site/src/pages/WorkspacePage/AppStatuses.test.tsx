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
import { AppStatuses } from "./AppStatuses";

const JAVASCRIPT_URI = `${"javascript"}:alert(1)`;
const DATA_URI = "data:text/html,<script>alert(1)</script>";
const VBSCRIPT_URI = "vbscript:msgbox('xss')";

const agentWithStatusUri = (uri: string): WorkspaceAgent => ({
	...MockWorkspaceAgent,
	apps: [
		{
			...MockWorkspaceApp,
			statuses: [
				{
					...MockWorkspaceAppStatus,
					id: "status-1",
					uri,
					message: "Status message",
					created_at: "2024-03-26T15:10:00Z",
				},
			],
		},
	],
});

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
		["javascript", JAVASCRIPT_URI],
		["data", DATA_URI],
		["vbscript", VBSCRIPT_URI],
	])(
		"blocks dangerous %s scheme URI from rendering an active link",
		async (_label, uri) => {
			renderAppStatuses(agentWithStatusUri(uri));

			await screen.findByText("Status message");
			for (const link of screen.queryAllByRole("link")) {
				expect(link.getAttribute("href")).not.toBe(uri);
			}
		},
	);

	it("renders safe https status URIs with noopener noreferrer", async () => {
		const prUrl = "https://github.com/coder/coder/pull/5678";
		renderAppStatuses(agentWithStatusUri(prUrl));

		const statusLink = await screen.findByRole("link", { name: /github\./i });
		expect(statusLink).toHaveAttribute("href", prUrl);
		expect(statusLink).toHaveAttribute("target", "_blank");
		expect(statusLink).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("sorts statuses across multiple apps by created_at DESC and toggles accessible history state", async () => {
		const user = userEvent.setup();
		const multiAppAgent: WorkspaceAgent = {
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
							id: "status-newer",
							app_id: "app-newer",
							uri: "",
							message: "Newest app status",
							created_at: "2024-03-26T15:12:00Z",
						},
					],
				},
			],
		};

		renderAppStatuses(multiAppAgent);

		expect((await screen.findByText("Newest app status")).textContent).toBe(
			"Newest app status",
		);
		expect(screen.queryByText("Older app status")).toBeNull();

		const toggleButton = screen.getByRole("button", { name: "Show statuses" });
		expect(toggleButton).toHaveAttribute("aria-expanded", "false");

		await user.click(toggleButton);

		expect(
			screen.getByRole("button", { name: "Hide statuses" }),
		).toHaveAttribute("aria-expanded", "true");
		expect(screen.getByText("Older app status").textContent).toBe(
			"Older app status",
		);
	});
});
