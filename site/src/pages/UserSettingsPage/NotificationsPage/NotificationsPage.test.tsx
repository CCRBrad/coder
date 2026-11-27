import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
	NotificationPreference,
	NotificationTemplate,
} from "#/api/typesGenerated";
import { toast } from "#/components/Toaster/toast";
import {
	MockCustomNotificationTemplates,
	MockNotificationMethodsResponse,
	MockSystemNotificationTemplates,
} from "#/testHelpers/entities";
import { renderWithAuth } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import NotificationsPage from "./NotificationsPage";

const mockSystemTemplates: NotificationTemplate[] =
	MockSystemNotificationTemplates.filter(
		(template) => template.group === "Workspace Events",
	).slice(0, 3);

const setupNotificationHandlers = ({
	preferences = [],
	system = mockSystemTemplates,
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

	it("disables all templates in group when toggling a partially disabled group switch", async () => {
		const user = userEvent.setup();
		const capturedRequests: unknown[] = [];
		setupNotificationHandlers({
			preferences: [
				{
					id: mockSystemTemplates[0].id,
					disabled: true,
					updated_at: "2026-01-01T00:00:00Z",
				},
			],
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
				[mockSystemTemplates[0].id]: true,
				[mockSystemTemplates[1].id]: true,
				[mockSystemTemplates[2].id]: true,
			},
		});
	});

	it("enables all templates in group when toggling an all-disabled group switch", async () => {
		const user = userEvent.setup();
		const capturedRequests: unknown[] = [];
		setupNotificationHandlers({
			preferences: mockSystemTemplates.map((tpl) => ({
				id: tpl.id,
				disabled: true,
				updated_at: "2026-01-01T00:00:00Z",
			})),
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
				[mockSystemTemplates[0].id]: false,
				[mockSystemTemplates[1].id]: false,
				[mockSystemTemplates[2].id]: false,
			},
		});
	});

	it("merges system and custom templates sharing the same group without overwriting", async () => {
		const user = userEvent.setup();
		const capturedRequests: unknown[] = [];
		const mockCustomSharedGroupTemplates: NotificationTemplate[] = [
			{
				...MockCustomNotificationTemplates[0],
				id: "custom-ws-1",
				name: "Custom Workspace Alert",
				group: "Workspace Events",
				method: "webhook",
			},
		];

		setupNotificationHandlers({
			custom: mockCustomSharedGroupTemplates,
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
				[mockSystemTemplates[0].id]: true,
				[mockSystemTemplates[1].id]: true,
				[mockSystemTemplates[2].id]: true,
				"custom-ws-1": true,
			},
		});
	});

	it("surfaces mutation errors via toast without an unhandled promise rejection", async () => {
		const user = userEvent.setup();
		const toastErrorSpy = vi.spyOn(toast, "error");
		const unhandledRejections: unknown[] = [];
		const onUnhandledRejection = (reason: unknown) => {
			unhandledRejections.push(reason);
		};
		process.on("unhandledRejection", onUnhandledRejection);

		try {
			setupNotificationHandlers({
				putErrorStatus: 500,
			});

			renderWithAuth(<NotificationsPage />);

			const itemSwitch = await screen.findByRole("switch", {
				name: "Workspace Autobuild Failed",
			});
			await user.click(itemSwitch);

			await waitFor(() => {
				expect(toastErrorSpy).toHaveBeenCalledWith(
					"Error updating notification preferences.",
					{
						description: "Please check the developer console for more details.",
					},
				);
			});
			expect(unhandledRejections).toHaveLength(0);
		} finally {
			process.off("unhandledRejection", onUnhandledRejection);
		}
	});

	it("disables the template from the disabled query param and clears it from router search params", async () => {
		const capturedRequests: unknown[] = [];
		const toastSuccessSpy = vi.spyOn(toast, "success");
		setupNotificationHandlers({
			onPut: (body) => {
				capturedRequests.push(body);
			},
		});

		const { router } = renderWithAuth(<NotificationsPage />, {
			route: `/settings/notifications?disabled=${mockSystemTemplates[0].id}`,
			path: "/settings/notifications",
		});

		await waitFor(() => {
			expect(capturedRequests).toEqual([
				{
					template_disabled_map: {
						[mockSystemTemplates[0].id]: true,
					},
				},
			]);
		});
		await waitFor(() => {
			expect(toastSuccessSpy).toHaveBeenCalledWith(
				"Notification has been disabled.",
			);
		});
		await waitFor(() => {
			expect(router.state.location.search).toBe("");
		});
	});
});
