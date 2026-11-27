import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { useState } from "react";
import { QueryClient } from "react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AppProviders } from "#/App";
import { API } from "#/api/api";
import { getAuthorizationKey } from "#/api/queries/authCheck";
import { RequireAuth } from "#/contexts/auth/RequireAuth";
import { workspacePermissionChecks } from "#/modules/permissions/workspaces";
import {
	MockTemplate,
	MockTemplateVersion,
	MockUserOwner,
} from "#/testHelpers/entities";
import { renderWithRouter } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import { TemplateLayout, useTemplateLayoutContext } from "./TemplateLayout";

const DocsConsumer: React.FC = () => {
	const { template } = useTemplateLayoutContext();
	return <div>Active template: {template.display_name}</div>;
};

type DraftDocsChildProps = {
	onSave: (value: string) => void;
};

const DraftDocsChild: React.FC<DraftDocsChildProps> = ({ onSave }) => {
	const { template } = useTemplateLayoutContext();
	const [draft, setDraft] = useState(template.display_name);

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				onSave(draft);
			}}
		>
			<label htmlFor="draft-docs-note">Draft note</label>
			<input
				id="draft-docs-note"
				value={draft}
				onChange={(event) => setDraft(event.target.value)}
			/>
			<button type="submit">Save note</button>
		</form>
	);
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

	it("surfaces workspacePermissionsQuery failure after template layout loads", async () => {
		const checkAuthSpy = vi.spyOn(API, "checkAuthorization");
		const expectedChecks = workspacePermissionChecks(
			MockTemplate.organization_id,
			MockUserOwner.id,
		);

		server.use(
			http.post("/api/v2/authcheck", async ({ request }) => {
				const body: unknown = await request.json();
				const isWorkspacePermsCheck =
					typeof body === "object" &&
					body !== null &&
					"checks" in body &&
					typeof body.checks === "object" &&
					body.checks !== null &&
					"createWorkspaceForUserID" in body.checks;
				if (isWorkspacePermsCheck) {
					return HttpResponse.json(
						{
							message: "Forbidden",
							detail: "Missing workspace creation check",
						},
						{ status: 403 },
					);
				}
				return HttpResponse.json({
					canUpdateTemplate: true,
					canReadInsights: true,
				});
			}),
		);

		renderWithRouter(
			createMemoryRouter(
				[
					{
						element: <RequireAuth />,
						children: [
							{
								path: "/templates/:template",
								element: <TemplateLayout />,
								children: [{ path: "docs", element: <DocsConsumer /> }],
							},
						],
					},
				],
				{ initialEntries: [`/templates/${MockTemplate.name}/docs`] },
			),
		);

		await screen.findByRole("alert");
		expect(checkAuthSpy).toHaveBeenCalledWith({ checks: expectedChecks });
	});

	it("preserves child form state when workspacePermissionsQuery background refetch fails", async () => {
		const user = userEvent.setup();
		const onSave = vi.fn();
		let failWorkspacePerms = false;
		const expectedChecks = workspacePermissionChecks(
			MockTemplate.organization_id,
			MockUserOwner.id,
		);

		server.use(
			http.post("/api/v2/authcheck", async ({ request }) => {
				const body: unknown = await request.json();
				const isWorkspacePermsCheck =
					typeof body === "object" &&
					body !== null &&
					"checks" in body &&
					typeof body.checks === "object" &&
					body.checks !== null &&
					"createWorkspaceForUserID" in body.checks;
				if (isWorkspacePermsCheck) {
					if (failWorkspacePerms) {
						return HttpResponse.json(
							{ message: "Temporary authcheck error" },
							{ status: 500 },
						);
					}
					return HttpResponse.json({ createWorkspaceForUserID: true });
				}
				return HttpResponse.json({
					canUpdateTemplate: true,
					canReadInsights: true,
				});
			}),
		);

		const { queryClient } = renderWithRouter(
			createMemoryRouter(
				[
					{
						element: <RequireAuth />,
						children: [
							{
								path: "/templates/:template",
								element: <TemplateLayout />,
								children: [
									{
										path: "docs",
										element: <DraftDocsChild onSave={onSave} />,
									},
								],
							},
						],
					},
				],
				{ initialEntries: [`/templates/${MockTemplate.name}/docs`] },
			),
		);

		const input = await screen.findByRole("textbox", { name: "Draft note" });
		await user.clear(input);
		await user.type(input, "Unsaved Docs Note");

		failWorkspacePerms = true;
		await queryClient.invalidateQueries({
			queryKey: getAuthorizationKey({ checks: expectedChecks }),
		});

		await screen.findByRole("alert");
		await user.click(screen.getByRole("button", { name: "Save note" }));
		await waitFor(() => {
			expect(onSave).toHaveBeenCalledWith("Unsaved Docs Note");
		});
	});
});
