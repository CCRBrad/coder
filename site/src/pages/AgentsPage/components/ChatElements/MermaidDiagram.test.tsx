import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderComponent } from "#/testHelpers/renderHelpers";
import { MermaidDiagram } from "./MermaidDiagram";

const mockInitialize = vi.fn();
const mockRender = vi.fn();

vi.mock("mermaid", () => ({
	default: {
		initialize: mockInitialize,
		render: mockRender,
	},
}));

describe("MermaidDiagram", () => {
	beforeEach(() => {
		mockInitialize.mockClear();
		mockRender.mockReset();
	});

	it("rejects flowchart image nodes even when a quoted property contains a closing brace", async () => {
		const source =
			'flowchart LR\n  A@{ label: "x}y", img: "https://attacker.example/leak.png" }';

		renderComponent(
			<MermaidDiagram source={source} fallback={<pre>{source}</pre>} />,
		);

		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toContain(
			"Image nodes are not supported in chat diagrams.",
		);
		expect(mockRender).not.toHaveBeenCalled();
	});

	it("strips external url() CSS, @import, and foreignObject while keeping local fragment urls", async () => {
		mockRender.mockResolvedValue({
			svg: [
				'<svg viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg">',
				"<style>@import url('https://attacker.example/exfil.css'); #m .a { fill: url(https://attacker.example/leak1); marker-end: url(#arrow); }</style>",
				'<defs><marker id="arrow"><path d="M0,0 L4,2 L0,4 Z" /></marker></defs>',
				'<g style="stroke: url(https://attacker.example/leak2)" fill="url(//evil.example/leak3)">',
				"<foreignObject><div>untrusted</div></foreignObject>",
				'<rect width="10" height="10" />',
				"</g>",
				"</svg>",
			].join(""),
		});

		renderComponent(
			<MermaidDiagram source="flowchart LR\n A-->B" fallback={<pre>A</pre>} />,
		);

		const button = await screen.findByRole("button", {
			name: "View diagram full size",
		});
		const html = button.innerHTML;
		expect(html).not.toContain("attacker.example");
		expect(html).not.toContain("evil.example");
		expect(html).not.toContain("@import");
		expect(html.toLowerCase()).not.toContain("foreignobject");
		expect(html).toContain("url(#arrow)");
	});
});
