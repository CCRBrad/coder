import type { Meta, StoryObj } from "@storybook/react-vite";
import { SafeExternalLink } from "./SafeExternalLink";

const BLOCKED_JAVASCRIPT_URI = `${"javascript"}:alert(1)`;

const meta: Meta<typeof SafeExternalLink> = {
	title: "components/SafeExternalLink",
	component: SafeExternalLink,
	args: {
		href: "https://docs.example.com/guide",
		children: "Open external documentation",
		className: "text-content-link no-underline hover:underline",
	},
};

export default meta;
type Story = StoryObj<typeof SafeExternalLink>;

export const AllowedHttps: Story = {};

export const AllowedHttp: Story = {
	args: {
		href: "http://localhost:3000/status",
		children: "Open local HTTP status",
	},
};

export const BlockedJavascriptUri: Story = {
	args: {
		href: BLOCKED_JAVASCRIPT_URI,
		children: "Blocked unsafe URI fallback text",
		title: "Unsafe URI is rendered as plain text",
	},
};

export const BlockedDataUri: Story = {
	args: {
		href: "data:text/html,<script>alert(1)</script>",
		children: "Blocked data URI fallback text",
	},
};

export const MissingHrefFallback: Story = {
	args: {
		href: undefined,
		children: "Missing href fallback text",
	},
};
