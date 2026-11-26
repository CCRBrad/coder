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

	it("rejects flowchart image nodes across quoted, escaped, and case-insensitive img keys while allowing img text inside values", async () => {
		const maliciousSources = [
			'flowchart LR\n  A@{ label: "x}y", img: "https://attacker.example/leak.png" }',
			'flowchart LR\n  A@{ "img": "https://attacker.example/leak.png" }',
			"flowchart LR\n  A@{ 'img': 'https://attacker.example/leak.png' }",
			'flowchart LR\n  A@{ "IMG": "https://attacker.example/leak.png" }',
			'flowchart LR\n  A@{ "i\\u006dg": "https://attacker.example/leak.png" }',
		];

		for (const source of maliciousSources) {
			const { unmount } = renderComponent(
				<MermaidDiagram source={source} fallback={<pre>{source}</pre>} />,
			);

			const alert = await screen.findByRole("alert");
			expect(alert.textContent).toContain(
				"Image nodes are not supported in chat diagrams.",
			);
			unmount();
		}
		expect(mockRender).not.toHaveBeenCalled();

		mockRender.mockResolvedValue({
			svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10" /></svg>',
		});
		const safeSource = 'flowchart LR\n  A@{ label: "img: safe text" }';
		renderComponent(
			<MermaidDiagram
				source={safeSource}
				fallback={<pre>{safeSource}</pre>}
			/>,
		);
		await screen.findByRole("button", { name: "View diagram full size" });
		expect(mockRender).toHaveBeenCalledTimes(1);
	});

	it("strips external url() CSS, escaped @import/url(), quoted url() delimiters, foreignObject, and feImage while keeping local fragment urls", async () => {
		mockRender.mockResolvedValue({
			svg: [
				'<svg viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg">',
				"<style>",
				"@import url('https://attacker.example/exfil.css');",
				' @\\69 mport "https://attacker.example/hex-import.css";',
				' \\40 import "https://attacker.example/hex-at.css";',
				' @\\i\\m\\p\\o\\r\\t "https://attacker.example/nonhex-import.css";',
				' @im/**/port "https://attacker.example/comment-import.css";',
				" #m .a { fill: url(https://attacker.example/leak1); }",
				" #m .b { fill: \\u\\r\\l(https://attacker.example/nonhex-url); }",
				" #m .c { fill: u/**/rl(https://attacker.example/comment-url); }",
				' #m .d { fill: url("https://attacker.example/a)b"); }',
				" #m .e { stroke: url(\"https://attacker.example/it's\"); }",
				' #m .f { background: url(\'https://attacker.example/a"b\'); }',
				" #m .g { marker-end: url(#arrow); }",
				"</style>",
				'<defs><marker id="arrow"><path d="M0,0 L4,2 L0,4 Z" /></marker><filter id="flt"><feImage href="https://attacker.example/feimage.png" /></filter></defs>',
				"<g style=\"stroke: url(https://attacker.example/leak2); mask: u\\rl(https://attacker.example/inline-nonhex); clip-path: url('https://attacker.example/hex\\29 leak')\" fill=\"url(//evil.example/leak3)\">",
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
		expect(html.toLowerCase()).not.toContain("feimage");
		expect(html).toContain("url(#arrow)");
	});
});
