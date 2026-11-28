import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { render } from "#/testHelpers/renderHelpers";
import WebSearchSources from "./WebSearchSources";

describe("WebSearchSources", () => {
	it("renders nothing when there are no valid source URLs", () => {
		render(<WebSearchSources sources={[{ title: "Empty", url: "" }]} />);

		expect(screen.queryByRole("button")).toBeNull();
	});

	it("deduplicates sources and renders external links with noopener noreferrer for http and https URLs", async () => {
		const user = userEvent.setup();
		render(
			<WebSearchSources
				sources={[
					{
						title: "Docs Guide",
						url: "https://docs.example.com/guides/agents",
					},
					{
						title: "Duplicate Docs Guide",
						url: "https://docs.example.com/guides/agents",
					},
					{
						title: "",
						url: "http://local.example.com/status",
					},
				]}
			/>,
		);

		await user.click(screen.getByRole("button", { name: "2 sources" }));

		const docsLink = screen.getByRole("link", { name: "Docs Guide" });
		expect(docsLink).toHaveAttribute(
			"href",
			"https://docs.example.com/guides/agents",
		);
		expect(docsLink).toHaveAttribute("target", "_blank");
		expect(docsLink).toHaveAttribute("rel", "noopener noreferrer");

		const hostPathLink = screen.getByRole("link", {
			name: "local.example.com/status",
		});
		expect(hostPathLink).toHaveAttribute(
			"href",
			"http://local.example.com/status",
		);
		expect(hostPathLink).toHaveAttribute("target", "_blank");
		expect(hostPathLink).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("renders blocked URIs as non-interactive text instead of links", async () => {
		const user = userEvent.setup();
		render(
			<WebSearchSources
				sources={[
					{ title: "JS Payload", url: `${"javascript"}:alert(1)` },
					{
						title: "Data Payload",
						url: "data:text/html,<script>alert(1)</script>",
					},
					{ title: "File Payload", url: "file:///etc/passwd" },
				]}
			/>,
		);

		await user.click(screen.getByRole("button", { name: "3 sources" }));

		expect(screen.queryByRole("link")).toBeNull();
		expect(screen.getByText("JS Payload")).not.toHaveAttribute("href");
		expect(screen.getByText("Data Payload")).not.toHaveAttribute("href");
		expect(screen.getByText("File Payload")).not.toHaveAttribute("href");
	});
});
