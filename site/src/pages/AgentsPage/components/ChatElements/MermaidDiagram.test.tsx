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
			<MermaidDiagram source={safeSource} fallback={<pre>{safeSource}</pre>} />,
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
				' #m .e { stroke: url("https://attacker.example/it\'s"); }',
				" #m .f { background: url('https://attacker.example/a\"b'); }",
				" #m .g { marker-end: url(#arrow); }",
				"</style>",
				'<defs><marker id="arrow"><path d="M0,0 L4,2 L0,4 Z" /></marker><filter id="flt"><feImage href="https://attacker.example/feimage.png" /></filter></defs>',
				'<g style="stroke: url(https://attacker.example/leak2); mask: u\\rl(https://attacker.example/inline-nonhex); clip-path: url(\'https://attacker.example/hex\\29 leak\')" fill="url(//evil.example/leak3)">',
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

	it("rejects flowchart image nodes preceded by decoy @{ tokens in labels, comments, or unmatched quotes while allowing safe @{ blocks", async () => {
		const bypassPayloads = [
			'flowchart LR\n  A["@{"] --> B@{ img: "https://attacker.example/bypass1.png" }',
			'%% @{ "\nflowchart LR\n  B@{ img: "https://attacker.example/bypass2.png" }',
			'flowchart LR\n  A -->|"@{"| B@{ img: "https://attacker.example/bypass3.png" }',
			'flowchart LR\n  A[It\'s @{] --> B@{ img: "https://attacker.example/bypass4.png" }',
			'flowchart LR\n  A[3" @{] --> B@{ img: "https://attacker.example/bypass5.png" }',
			'flowchart LR\n  A@{ label: It\'s a test, img: "https://attacker.example/bypass6.png" }',
			"flowchart LR\n  A@{ label: 'a\\', img: \"https://attacker.example/bypass7.png\" }",
		];

		for (const source of bypassPayloads) {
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

		const safeControls = [
			'flowchart LR\n  A["@{"] --> B@{ label: "img: safe text" }',
			'%% @{ "\nflowchart LR\n  B@{ label: "img: safe text" }',
			'flowchart LR\n  A -->|"@{"| B@{ label: "img: safe text" }',
			'flowchart LR\n  A[It\'s @{] --> B@{ label: "img: safe text" }',
		];

		mockRender.mockResolvedValue({
			svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10" /></svg>',
		});
		for (const safeSource of safeControls) {
			const { unmount } = renderComponent(
				<MermaidDiagram
					source={safeSource}
					fallback={<pre>{safeSource}</pre>}
				/>,
			);
			await screen.findByRole("button", { name: "View diagram full size" });
			unmount();
		}
		expect(mockRender).toHaveBeenCalledTimes(safeControls.length);
	});

	it("strips image-set(), -webkit-image-set(), image(), src(), and cross-fade() CSS external URLs in style tags and inline styles", async () => {
		mockRender.mockResolvedValue({
			svg: [
				'<svg viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg">',
				"<style>",
				'.a { background-image: image-set("https://attacker.example/imageset.png" 1x); }',
				'.b { background-image: -webkit-image-set("https://attacker.example/wimageset.png" 1x); }',
				'.c { background-image: im/**/age-set("https://attacker.example/comment-imageset.png" 1x); }',
				'.d { background-image: -web\\6b it-image-set("https://attacker.example/escaped-wimageset.png" 1x); }',
				'.e { background-image: image-set(type("image/png"), "https://attacker.example/nested-paren.png" 1x); }',
				'.f { background-image: image-set("https://attacker.example/a)b.png" 1x, "https://attacker.example/second.png" 2x); }',
				'.g { background-image: image("https://attacker.example/css-image.png"); }',
				'.h { background-image: src("https://attacker.example/css-src.png"); }',
				'.i { background-image: cross-fade("https://attacker.example/css-crossfade.png" 50%, white); }',
				".j { marker-end: url(#arrow); }",
				'.k { background-image: image-set("https://attacker.example/unclosed.png" 1x',
				"</style>",
				'<defs><marker id="arrow"><path d="M0,0 L4,2 L0,4 Z" /></marker></defs>',
				'<rect width="10" height="10" style="background-image: image-set(\'https://attacker.example/inline-is.png\' 1x); mask-image: -webkit-image-set(&quot;https://attacker.example/inline-wis.png&quot; 1x)" />',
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
		expect(html.toLowerCase()).not.toContain("image-set");
		expect(html.toLowerCase()).not.toContain("cross-fade");
		expect(html).toContain("url(#arrow)");
	});
});
