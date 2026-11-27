import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
	NotificationPreference,
	NotificationTemplate,
} from "#/api/typesGenerated";
import { Toaster } from "#/components/Toaster/Toaster";
import {
	MockNotificationMethodsResponse,
	MockUserOwner,
} from "#/testHelpers/entities";
import { renderWithAuth } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import NotificationsPage from "./NotificationsPage";

const systemTemplates: NotificationTemplate[] = [
	{
		id: "sys-ws-1",
		name: "Workspace Autobuild Failed",
		title_template: "Autobuild failed",
		body_template: "Body",
		actions: "[]",
		group: "Workspace Events",
		method: "smtp",
		kind: "system",
		enabled_by_default: true,
	},
	{
		id: "sys-ws-2",
		name: "Workspace Deleted",
		title_template: "Deleted",
		body_template: "Body",
		actions: "[]",
		group: "Workspace Events",
		method: "smtp",
		kind: "system",
		enabled_by_default: true,
	},
	{
		id: "sys-ws-3",
		name: "Workspace Dormant",
		title_template: "Dormant",
		body_template: "Body",
		actions: "[]",
		group: "Workspace Events",
		method: "smtp",
		kind: "system",
		enabled_by_default: true,
	},
];

const setupNotificationHandlers = ({
	preferences = [],
	system = systemTemplates,
	custom = [],
	onPut,
	putErrorStatus,
}: {
	preferences?: NotificationPreference[];
	system?: NotificationTemplate[];
	custom?: NotificationTemplate[];
	onPut?: (body: unknown) => void;
	putErrorStatus?: number;
}) => {
	server.use(
		http.get("/api/v2/users/:userId/notifications/preferences", () =>
			HttpResponse.json(preferences),
		),
		http.get("/api/v2/notifications/templates/system", () =>
			HttpResponse.json(system),
		),
		http.get("/api/v2/notifications/templates/custom", () =>
			HttpResponse.json(custom),
		),
		http.get("/api/v2/notifications/dispatch-methods", () =>
			HttpResponse.json(MockNotificationMethodsResponse),
		),
		http.put(
			"/api/v2/users/:userId/notifications/preferences",
			async ({ request }) => {
				const body = await request.json();
				onPut?.(body);
				if (putErrorStatus) {
					return HttpResponse.json(
						{ message: "Update failed" },
						{ status: putErrorStatus },
					);
				}
				const map =
					typeof body === "object" &&
					body !== null &&
					"template_disabled_map" in body &&
					typeof body.template_disabled_map === "object" &&
					body.template_disabled_map !== null
						? body.template_disabled_map
						: {};
				return HttpResponse.json(
					Object.entries(map).map(([id, disabled]) => ({
						id,
						disabled: Boolean(disabled),
						updated_at: "2026-01-01T00:00:00Z",
					})),
				);
			},
		),
	);
};

describe("NotificationsPage", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it("keeps group switch checked when only 1 of 3 templates is disabled", async () => {
		setupNotificationHandlers({
			preferences: [
				{
					id: "sys-ws-1",
					disabled: true,
					updated_at: "2026-01-01T00:00:00Z",
				},
			],
		});

		renderWithAuth(<NotificationsPage />);

		const groupSwitch = await screen.findByRole("switch", {
			name: "Workspace Events",
		});
		expect(groupSwitch).toBeChecked();
	});

	it("unchecks group switch when all 3 templates are disabled", async () => {
		setupNotificationHandlers({
			preferences: systemTemplates.map((tpl) => ({
				id: tpl.id,
				disabled: true,
				updated_at: "2026-01-01T00:00:00Z",
			})),
		});

		renderWithAuth(<NotificationsPage />);

		const groupSwitch = await screen.findByRole("switch", {
			name: "Workspace Events",
		});
		expect(groupSwitch).not.toBeChecked();
	});

	it("merges system and custom templates sharing the same group without overwriting", async () => {
		const user = userEvent.setup();
		const capturedRequests: unknown[] = [];
		const customSharedGroup: NotificationTemplate[] = [
			{
				id: "custom-ws-1",
				name: "Custom Workspace Alert",
				title_template: "Custom",
				body_template: "Body",
				actions: "[]",
				group: "Workspace Events",
				method: "webhook",
				kind: "custom",
				enabled_by_default: true,
			},
		];

		setupNotificationHandlers({
			custom: customSharedGroup,
			onPut: (body) => {
				capturedRequests.push(body);
			},
		});

		renderWithAuth(<NotificationsPage />);

		const groupSwitch = await screen.findByRole("switch", {
			name: "Workspace Events",
		});
		await user.click(groupSwitch);

		await waitFor(() => {
			expect(capturedRequests).toHaveLength(1);
		});
		expect(capturedRequests[0]).toEqual({
			template_disabled_map: {
				"sys-ws-1": true,
				"sys-ws-2": true,
				"sys-ws-3": true,
				"custom-ws-1": true,
			},
		});
	});

	it("surfaces mutation errors via toast without an unhandled promise rejection", async () => {
		const user = userEvent.setup();
		const unhandledRejections: unknown[] = [];
		const onUnhandledRejection = (reason: unknown) => {
			unhandledRejections.push(reason);
		};
		process.on("unhandledRejection", onUnhandledRejection);

		try {
			setupNotificationHandlers({
				putErrorStatus: 500,
			});

			renderWithAuth(
				<>
					<Toaster />
					<NotificationsPage />
				</>,
			);

			const itemSwitch = await screen.findByRole("switch", {
				name: "Workspace Autobuild Failed",
			});
			await user.click(itemSwitch);

			await screen.findByText("Error updating notification preferences.");
			await new Promise((resolve) => setTimeout(resolve, 20));
			expect(unhandledRejections).toHaveLength(0);
		} finally {
			process.off("unhandledRejection", onUnhandledRejection);
		}
	});

	it("disables the template from the disabled query param and clears it from router search params", async () => {
		const capturedRequests: unknown[] = [];
		setupNotificationHandlers({
			onPut: (body) => {
				capturedRequests.push(body);
			},
		});

		const { router } = renderWithAuth(
			<>
				<Toaster />
				<NotificationsPage />
			</>,
			{
				route: `/settings/notifications?disabled=${systemTemplates[0].id}`,
				path: "/settings/notifications",
			},
		);

		await screen.findByText("Notification has been disabled.");
		expect(capturedRequests).toEqual([
			{
				template_disabled_map: {
					[systemTemplates[0].id]: true,
				},
			},
		]);
		await waitFor(() => {
			expect(router.state.location.search).toBe("");
		});
		expect(MockUserOwner.id).toBeTruthy();
	});
});
