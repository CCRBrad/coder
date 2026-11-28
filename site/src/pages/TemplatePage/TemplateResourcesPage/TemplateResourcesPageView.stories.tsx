import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	MockTemplate,
	MockWorkspaceResource,
	MockWorkspaceVolumeResource,
	mockApiError,
} from "#/testHelpers/entities";
import { TemplateResourcesPageView } from "./TemplateResourcesPageView";

const meta: Meta<typeof TemplateResourcesPageView> = {
	title: "pages/TemplatePage/TemplateResourcesPageView",
	component: TemplateResourcesPageView,
};

export default meta;
type Story = StoryObj<typeof TemplateResourcesPageView>;

export const Example: Story = {
	args: {
		template: MockTemplate,
		resources: [MockWorkspaceResource, MockWorkspaceVolumeResource],
	},
};

export const NoIcon: Story = {
	args: {
		template: { ...MockTemplate, icon: "" },
		resources: [MockWorkspaceResource, MockWorkspaceVolumeResource],
	},
};

export const WithError: Story = {
	args: {
		template: MockTemplate,
		resources: undefined,
		error: mockApiError({
			message: "Failed to load template resources.",
			detail: "Provisioner job state unavailable.",
		}),
	},
};

export const RefetchError: Story = {
	args: {
		template: MockTemplate,
		resources: [MockWorkspaceResource, MockWorkspaceVolumeResource],
		error: mockApiError({
			message: "Failed to refresh template resources.",
		}),
	},
};
