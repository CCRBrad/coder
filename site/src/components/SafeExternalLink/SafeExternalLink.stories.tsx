import type { Meta, StoryObj } from "@storybook/react-vite";
import { SafeExternalLink } from "./SafeExternalLink";

const meta: Meta<typeof SafeExternalLink> = {
	title: "components/SafeExternalLink",
	component: SafeExternalLink,
	args: {
		href: "https://docs.example.com/guide",
		children: "Open external documentation",
	},
};

export default meta;
type Story = StoryObj<typeof SafeExternalLink>;

export const AllowedHttps: Story = {
	args: {
		className: "text-content-link no-underline hover:underline",
	},
};

export const BlockedFallback: Story = {
	args: {
		href: `${"javascript"}:alert(1)`,
		children: "Blocked unsafe URI fallback text",
		title: "Unsafe URI is rendered as plain text",
	},
};
