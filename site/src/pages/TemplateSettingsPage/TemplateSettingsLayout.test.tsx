import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AppProviders } from "#/App";
import { API } from "#/api/api";
import { templateByNameKey } from "#/api/queries/templates";
import { RequireAuth } from "#/contexts/auth/RequireAuth";
import { DashboardLayout } from "#/modules/dashboard/DashboardLayout";
import { MockTemplate } from "#/testHelpers/entities";
import {
	createTestQueryClient,
	renderWithTemplateSettingsLayout,
	waitForLoaderToBeRemoved,
} from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import {
	TemplateSettingsLayout,
	useTemplateSettings,
} from "./TemplateSettingsLayout";

const DraftFormChild: React.FC<{ onSave: (value: string) => void }> = ({
	onSave,
}) => {
	const { template } = useTemplateSettings();
	const [draft, setDraft] = useState(template.display_name);

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				onSave(draft);
			}}
		>
			<label htmlFor="draft-display-name">Display name</label>
			<input
				id="draft-display-name"
				value={draft}
				onChange={(event) => setDraft(event.target.value)}
			/>
			<button type="submit">Save draft</button>
		</form>
	);
};

describe("TemplateSettingsLayout", () => {
	it("skips authorization check when initial template fetch fails with 403", async () => {
		const checkAuthSpy = vi.spyOn(API, "checkAuthorization");
		const onSave = vi.fn();

		server.use(
			http.get(
				"/api/v2/organizations/:organizationId/templates/:templateId",
				() =>
					HttpResponse.json(
						{
							message: "Forbidden",
							detail: "Missing update permission",
						},
						{ status: 403 },
					),
			),
		);

		renderWithTemplateSettingsLayout(<DraftFormChild onSave={onSave} />, {
			route: `/templates/${MockTemplate.name}/settings/general`,
			path: "/templates/:template/settings/general",
		});

		await waitForLoaderToBeRemoved();
		await screen.findByRole("alert");
		expect(checkAuthSpy).not.toHaveBeenCalledWith(
			expect.objectContaining({
				checks: expect.objectContaining({
					canUpdateTemplate: expect.anything(),
				}),
			}),
		);
		expect(screen.queryByRole("textbox", { name: "Display name" })).toBeNull();
	});

	it("preserves child form state when a background refetch fails", async () => {
		const user = userEvent.setup();
		const onSave = vi.fn();
		let failRefetch = false;

		server.use(
			http.get(
				"/api/v2/organizations/:organizationId/templates/:templateId",
				() => {
					if (failRefetch) {
						return HttpResponse.json(
							{ message: "Temporary server error" },
							{ status: 500 },
						);
					}
					return HttpResponse.json(MockTemplate);
				},
			),
		);

		const queryClient = createTestQueryClient();
		const router = createMemoryRouter(
			[
				{
					element: <RequireAuth />,
					children: [
						{
							element: <DashboardLayout />,
							children: [
								{
									element: <TemplateSettingsLayout />,
									children: [
										{
											path: "/templates/:template/settings/general",
											element: <DraftFormChild onSave={onSave} />,
										},
									],
								},
							],
						},
					],
				},
			],
			{ initialEntries: [`/templates/${MockTemplate.name}/settings/general`] },
		);

		render(
			<AppProviders queryClient={queryClient}>
				<RouterProvider router={router} />
			</AppProviders>,
		);

		const input = await screen.findByRole("textbox", { name: "Display name" });
		await user.clear(input);
		await user.type(input, "Unsaved Template Name");

		failRefetch = true;
		await queryClient.invalidateQueries({
			queryKey: templateByNameKey("default", MockTemplate.name),
		});

		await screen.findByRole("alert");
		expect(input).toHaveValue("Unsaved Template Name");

		await user.click(screen.getByRole("button", { name: "Save draft" }));
		await waitFor(() => {
			expect(onSave).toHaveBeenCalledWith("Unsaved Template Name");
		});
	});
});
