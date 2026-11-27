import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { useState } from "react";
import { API } from "#/api/api";
import { templateByNameKey } from "#/api/queries/templates";
import { MockTemplate } from "#/testHelpers/entities";
import {
	renderWithTemplateSettingsLayout,
	waitForLoaderToBeRemoved,
} from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import { useTemplateSettings } from "./TemplateSettingsLayout";

type DraftFormChildProps = {
	onSave: (value: string) => void;
};

const DraftFormChild: React.FC<DraftFormChildProps> = ({ onSave }) => {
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

		const { queryClient } = renderWithTemplateSettingsLayout(
			<DraftFormChild onSave={onSave} />,
			{
				route: `/templates/${MockTemplate.name}/settings/general`,
				path: "/templates/:template/settings/general",
			},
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
