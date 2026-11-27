import { render, screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { QueryClient } from "react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AppProviders } from "#/App";
import { templateLayoutKey } from "#/api/queries/templates";
import { RequireAuth } from "#/contexts/auth/RequireAuth";
import {
	MockTemplate,
	MockTemplateVersion,
	MockWorkspaceResource,
} from "#/testHelpers/entities";
import { server } from "#/testHelpers/server";
import { TemplateLayout } from "../TemplateLayout";
import TemplateResourcesPage from "./TemplateResourcesPage";

describe("TemplateResourcesPage", () => {
	it("scopes resources cache by activeVersion.id across version updates on the same template", async () => {
		let currentVersion = "v1";
		const requestedVersions: string[] = [];

		server.use(
			http.get(
				"/api/v2/organizations/:organizationId/templates/:templateId",
				() => {
					return HttpResponse.json({
						...MockTemplate,
						active_version_id: currentVersion,
					});
				},
			),
			http.get("/api/v2/templateversions/:templateVersionId", ({ params }) => {
				return HttpResponse.json({
					...MockTemplateVersion,
					id: String(params.templateVersionId),
				});
			}),
			http.get(
				"/api/v2/templateversions/:templateVersionId/resources",
				({ params }) => {
					const versionId = String(params.templateVersionId);
					requestedVersions.push(versionId);
					return HttpResponse.json([
						{
							...MockWorkspaceResource,
							id: `resource-${versionId}`,
							name: `resource-${versionId}`,
						},
					]);
				},
			),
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
		const renderResources = () =>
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
											children: [
												{
													path: "resources",
													element: <TemplateResourcesPage />,
												},
											],
										},
									],
								},
							],
							{
								initialEntries: [
									`/templates/${MockTemplate.organization_name}/${MockTemplate.name}/resources`,
								],
							},
						)}
					/>
				</AppProviders>,
			);

		const firstRender = renderResources();
		await screen.findByText("resource-v1");
		firstRender.unmount();

		currentVersion = "v2";
		await sharedQueryClient.invalidateQueries({
			queryKey: templateLayoutKey(
				MockTemplate.organization_name,
				MockTemplate.name,
			),
		});
		renderResources();
		await screen.findByText("resource-v2");
		expect(requestedVersions).toContain("v2");
	});
});
