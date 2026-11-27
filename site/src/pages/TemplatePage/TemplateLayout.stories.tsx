import type { Meta, StoryObj } from "@storybook/react-vite";
import { type QueryClient, useQueryClient } from "react-query";
import { spyOn, within } from "storybook/test";
import { reactRouterParameters } from "storybook-addon-remix-react-router";
import { API } from "#/api/api";
import { getAuthorizationKey } from "#/api/queries/authCheck";
import { templateLayoutKey } from "#/api/queries/templates";
import { workspacesKey } from "#/api/queries/workspaces";
import { workspacePermissionChecks } from "#/modules/permissions/workspaces";
import {
	MockTemplate,
	MockTemplateVersion,
	MockUserOwner,
	mockApiError,
} from "#/testHelpers/entities";
import {
	withAuthProvider,
	withDashboardProvider,
} from "#/testHelpers/storybook";
import { TemplateLayout } from "./TemplateLayout";

const mockLayoutData = {
	template: MockTemplate,
	activeVersion: MockTemplateVersion,
	permissions: {
		canUpdateTemplate: true,
		canReadInsights: true,
	},
};

const workspacePermissionsKey = getAuthorizationKey({
	checks: workspacePermissionChecks(
		MockTemplate.organization_id,
		MockUserOwner.id,
	),
});

const meta = {
	title: "pages/TemplatePage/TemplateLayout",
	component: TemplateLayout,
	decorators: [withAuthProvider, withDashboardProvider],
	parameters: {
		layout: "fullscreen",
		user: MockUserOwner,
		reactRouter: reactRouterParameters({
			location: {
				path: "/templates/:template/docs",
				pathParams: { template: MockTemplate.name },
			},
			routing: [
				{
					path: "/templates/:template",
					useStoryElement: true,
					children: [{ path: "docs", element: <div>Template docs</div> }],
				},
			],
		}),
		queries: [
			{
				key: templateLayoutKey("default", MockTemplate.name),
				data: mockLayoutData,
			},
			{
				key: workspacePermissionsKey,
				data: { createWorkspaceForUserID: true },
			},
			{
				key: workspacesKey({
					q: `organization:${MockTemplate.organization_name} template:${MockTemplate.name}`,
				}),
				data: { workspaces: [], count: 0 },
			},
		],
	},
} satisfies Meta<typeof TemplateLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};

export const InitialTemplateError: Story = {
	parameters: {
		queries: [],
	},
	beforeEach: () => {
		spyOn(API, "getTemplateByName").mockRejectedValue(
			mockApiError({
				message: "Template not found.",
				detail: "The requested template does not exist.",
			}),
		);
	},
};

export const WorkspacePermissionsError: Story = {
	parameters: {
		queries: [
			{
				key: templateLayoutKey("default", MockTemplate.name),
				data: mockLayoutData,
			},
		],
	},
	beforeEach: () => {
		spyOn(API, "checkAuthorization").mockRejectedValue(
			mockApiError({
				message: "Forbidden",
				detail: "Unable to check workspace creation permissions.",
			}),
		);
	},
};

let capturedQueryClient: QueryClient | undefined;

export const RefetchError: Story = {
	decorators: [
		(Story) => {
			capturedQueryClient = useQueryClient();
			return <Story />;
		},
	],
	beforeEach: () => {
		spyOn(API, "getTemplateByName").mockRejectedValue(
			mockApiError({
				message: "Failed to refresh template.",
				detail: "Temporary server error",
			}),
		);
	},
	play: async ({ canvasElement }) => {
		if (!capturedQueryClient) {
			throw new Error("query client was not captured by the story decorator");
		}
		await capturedQueryClient.refetchQueries({
			queryKey: templateLayoutKey("default", MockTemplate.name),
			exact: true,
		});
		await within(canvasElement).findByRole("alert");
	},
};
