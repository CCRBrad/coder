import { screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { MockTemplate } from "#/testHelpers/entities";
import {
	renderWithTemplateSettingsLayout,
	waitForLoaderToBeRemoved,
} from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";

describe("TemplateSettingsLayout", () => {
	it("surfaces the real server error alert instead of spinning on 403", async () => {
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

		renderWithTemplateSettingsLayout(<div>Settings body</div>, {
			route: `/templates/${MockTemplate.name}/settings/general`,
			path: "/templates/:template/settings/general",
		});

		await waitForLoaderToBeRemoved();

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Forbidden");
		expect(alert).toHaveTextContent("Missing update permission");
		expect(alert).not.toHaveTextContent("Something went wrong.");
		screen.getByRole("link", { name: "Go to workspaces" });
	});

	it("surfaces the real server error alert instead of spinning on 404", async () => {
		server.use(
			http.get(
				"/api/v2/organizations/:organizationId/templates/:templateId",
				() =>
					HttpResponse.json(
						{
							message: "Template not found.",
						},
						{ status: 404 },
					),
			),
		);

		renderWithTemplateSettingsLayout(<div>Settings body</div>, {
			route: `/templates/${MockTemplate.name}/settings/general`,
			path: "/templates/:template/settings/general",
		});

		await waitForLoaderToBeRemoved();

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Template not found.");
		expect(alert).not.toHaveTextContent("Something went wrong.");
	});
});
