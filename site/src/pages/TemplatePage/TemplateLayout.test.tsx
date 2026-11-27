import { render, screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { QueryClient } from "react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AppProviders } from "#/App";
import { RequireAuth } from "#/contexts/auth/RequireAuth";
import { MockTemplate, MockTemplateVersion } from "#/testHelpers/entities";
import { server } from "#/testHelpers/server";
import { TemplateLayout, useTemplateLayoutContext } from "./TemplateLayout";

const DocsConsumer: React.FC = () => {
	const { template } = useTemplateLayoutContext();
	return <div>Active template: {template.display_name}</div>;
};

describe("TemplateLayout", () => {
	it("scopes template cache by organization name when two organizations share a template name", async () => {
		const requestedOrgs: string[] = [];

		server.use(
			http.get(
				"/api/v2/organizations/:organizationId/templates/:templateId",
				({ params }) => {
					const org = String(params.organizationId);
					requestedOrgs.push(org);
					return HttpResponse.json({
						...MockTemplate,
						id: `template-${org}`,
						organization_id: `org-id-${org}`,
						organization_name: org,
						organization_display_name: org,
						name: "docker",
						display_name: `Docker in ${org}`,
						active_version_id: `version-${org}`,
					});
				},
			),
			http.get("/api/v2/templateversions/:templateVersionId", ({ params }) => {
				return HttpResponse.json({
					...MockTemplateVersion,
					id: String(params.templateVersionId),
				});
			}),
		);

		const sharedQueryClient = new QueryClient({
			defaultOptions: {
				queries: {
					retry: false,
					gcTime: 60_000,
					staleTime: 60_000,
					refetchOnWindowFocus: false,
					networkMode: "offlineFirst",
				},
			},
		});
		const renderForOrg = (org: string) =>
			render(
				<AppProviders queryClient={sharedQueryClient}>
					<RouterProvider
						router={createMemoryRouter(
							[
								{
									element: <RequireAuth />,
									children: [
										{
											path: "/templates/:organization/:template",
											element: <TemplateLayout />,
											children: [{ path: "docs", element: <DocsConsumer /> }],
										},
									],
								},
							],
							{ initialEntries: [`/templates/${org}/docker/docs`] },
						)}
					/>
				</AppProviders>,
			);

		const firstRender = renderForOrg("org-a");
		await screen.findByText("Active template: Docker in org-a");
		firstRender.unmount();

		renderForOrg("org-b");
		await screen.findByText("Active template: Docker in org-b");
		expect(requestedOrgs).toEqual(["org-a", "org-b"]);
	});
});
