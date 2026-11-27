import { screen } from "@testing-library/react";
import type * as MermaidModule from "mermaid";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderComponent } from "#/testHelpers/renderHelpers";
import { MermaidDiagram } from "./MermaidDiagram";

const { mockRender } = vi.hoisted(() => ({
	mockRender: vi.fn(),
}));

vi.mock("mermaid", async () => {
	const actual = await vi.importActual<typeof MermaidModule>("mermaid");
	return {
		...actual,
		default: {
			...actual.default,
			render: mockRender,
		},
	};
});

describe("MermaidDiagram", () => {
	beforeAll(async () => {
		const { default: mermaid } = await import("mermaid");
		await mermaid.parse("flowchart LR\n  A-->B");
		await mermaid.parse("swimlane-beta\n  A-->B");
		await mermaid.parse("sequenceDiagram\n  A->>B: hi");
	}, 30_000);

	beforeEach(() => {
		mockRender.mockReset();
	});

	it("rejects flowchart image nodes across quoted and escaped img keys while allowing img text inside values", async () => {
		const maliciousSources = [
			'flowchart LR\n  A@{ label: "x}y", img: "https://attacker.example/leak.png" }',
			'flowchart LR\n  A@{ "img": "https://attacker.example/leak.png" }',
			"flowchart LR\n  A@{ 'img': 'https://attacker.example/leak.png' }",
			'flowchart LR\n  A@{ "i\\u006dg": "https://attacker.example/leak.png" }',
			'flowchart LR\n  A@{ "\\U00000069mg": "https://attacker.example/leak.png" }',
			'flowchart LR\n  A@{ "\\x69mg": "https://attacker.example/leak.png" }',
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
		const safeSources = [
			'flowchart LR\n  A@{ label: "img: safe text" }',
			// FlowDB only enables imageSquare on lowercase `img`.
			'flowchart LR\n  A@{ "IMG": "https://attacker.example/upper.png" }',
		];
		for (const safeSource of safeSources) {
			const { unmount } = renderComponent(
				<MermaidDiagram
					source={safeSource}
					fallback={<pre>{safeSource}</pre>}
				/>,
			);
			await screen.findByRole("button", { name: "View diagram full size" });
			unmount();
		}
		expect(mockRender).toHaveBeenCalledTimes(safeSources.length);
	}, 20_000);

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
			<MermaidDiagram
				source={"flowchart LR\n A-->B"}
				fallback={<pre>A</pre>}
			/>,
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
		const imageBypassPayloads = [
			'flowchart LR\n  A["@{"] --> B@{ img: "https://attacker.example/bypass1.png" }',
			'%% @{ "\nflowchart LR\n  B@{ img: "https://attacker.example/bypass2.png" }',
			'flowchart LR\n  A -->|"@{"| B@{ img: "https://attacker.example/bypass3.png" }',
			'flowchart LR\n  A["It\'s @{"] --> B@{ img: "https://attacker.example/bypass4.png" }',
			'flowchart LR\n  A["3#quot; @{"] --> B@{ img: "https://attacker.example/bypass5.png" }',
			'flowchart LR\n  A@{ label: It\'s a test, img: "https://attacker.example/bypass6.png" }',
			"flowchart LR\n  A@{ label: 'a\\', img: \"https://attacker.example/bypass7.png\" }",
		];

		for (const source of imageBypassPayloads) {
			const { unmount } = renderComponent(
				<MermaidDiagram source={source} fallback={<pre>{source}</pre>} />,
			);

			const alert = await screen.findByRole("alert");
			expect(alert.textContent).toContain(
				"Image nodes are not supported in chat diagrams.",
			);
			unmount();
		}

		// Invalid Mermaid syntax containing decoy @{ also fails before render.
		const invalidSyntaxPayloads = [
			'flowchart LR\n  A[It\'s @{] --> B@{ img: "https://attacker.example/invalid1.png" }',
			'flowchart LR\n  A[3" @{] --> B@{ img: "https://attacker.example/invalid2.png" }',
		];
		for (const source of invalidSyntaxPayloads) {
			const { unmount } = renderComponent(
				<MermaidDiagram source={source} fallback={<pre>{source}</pre>} />,
			);
			await screen.findByRole("alert");
			unmount();
		}
		expect(mockRender).not.toHaveBeenCalled();

		const safeControls = [
			'flowchart LR\n  A["@{"] --> B@{ label: "img: safe text" }',
			'%% @{ "\nflowchart LR\n  B@{ label: "img: safe text" }',
			'flowchart LR\n  A -->|"@{"| B@{ label: "img: safe text" }',
			'flowchart LR\n  A["It\'s @{"] --> B@{ label: "img: safe text" }',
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
	}, 20_000);

	it("rejects YAML block/flow/alias/explicit-key/swimlane image node bypasses via Mermaid AST inspection without invoking Image or render", async () => {
		const imageSpy = vi.spyOn(globalThis, "Image");
		try {
			const maliciousPayloads = [
				'flowchart LR\n  A@{\n    label: |\n      hello\n      world\n    img: "https://attacker.example/pipe.png"\n  }',
				'flowchart LR\n  A@{\n    label: >\n      hello\n      world\n    img: "https://attacker.example/folded.png"\n  }',
				'flowchart LR\n  A@{\n    label: |2-\n      hello\n    img: "https://attacker.example/chomped.png"\n  }',
				'flowchart LR\n  A@{\n    label: hello\n      world\n    img: "https://attacker.example/plain-ml.png"\n  }',
				'flowchart LR\n  A@{\n    arr:\n      - one\n      - two\n    img: "https://attacker.example/list.png"\n  }',
				'flowchart LR\n  A@{\n    arr:\n    - one\n    - two\n    img: "https://attacker.example/list-unindented.png"\n  }',
				'flowchart LR\n  A@{\n    label: &x\n      "hello"\n    img: "https://attacker.example/anchor.png"\n  }',
				'flowchart LR\n  A@{\n    foo.bar: 1\n    img: "https://attacker.example/dotkey.png"\n  }',
				'flowchart LR\n  A@{\n    foo bar: 1\n    img: "https://attacker.example/spacekey.png"\n  }',
				'flowchart LR\n  A@{\n    $id: 1\n    img: "https://attacker.example/dollarkey.png"\n  }',
				'flowchart LR\n  A@{\n    a/b: 1\n    img: "https://attacker.example/slashkey.png"\n  }',
				'flowchart LR\n  A@{ "\\U00000069mg": "https://attacker.example/u8.png" }',
				'flowchart LR\r\n  A@{\r\n    label: hello\r\n    img: "https://attacker.example/crlf.png"\r\n  }',
				'flowchart LR\n  A@{ ? img : "https://attacker.example/explicit.png" }',
				'flowchart LR\n  A@{\n    ? |-\n      img\n    : "https://attacker.example/explicit-ml.png"\n  }',
				'flowchart LR\n  A@{\n    x: &k "img"\n    *k : "https://attacker.example/alias.png"\n  }',
				'flowchart LR\n  A@{ !!str img: "https://attacker.example/tag.png" }',
				'flowchart LR\n  A@{ &k img: "https://attacker.example/key-anchor.png" }',
				'swimlane-beta\n  A@{ img: "https://attacker.example/swimlane.png" }',
				'flowchart LR\n  A@{ label: "line1\n  line2", img: "https://attacker.example/ml-comma.png" }',
				'flowchart LR\n  A@{\n    nested:\n      text: "line1\nline2"\n    img: "https://attacker.example/col0.png"\n  }',
			];

			for (const source of maliciousPayloads) {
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
			expect(imageSpy).not.toHaveBeenCalled();

			const safeControls = [
				'flowchart LR\n  A["@{"] --> B@{ label: "img: safe text" }',
				'flowchart LR\n  A@{ label: "|\n  img: safe" }',
				"flowchart LR\n  A@{\n    label: |\n      hello\n      img: safe\n  }",
				'flowchart LR\n  A@{\n    arr:\n      - "img: safe"\n    label: ok\n  }',
				'flowchart LR\n  A["It\'s @{"] --> B@{ shape: rect, label: "safe" }',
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
			expect(imageSpy).not.toHaveBeenCalled();
		} finally {
			imageSpy.mockRestore();
		}
	}, 20_000);

	it("serializes concurrent diagram renders cleanly", async () => {
		mockRender.mockResolvedValue({
			svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10" /></svg>',
		});
		renderComponent(
			<>
				<MermaidDiagram
					source={
						'flowchart LR\n  A@{ img: "https://attacker.example/concurrent.png" }'
					}
					fallback={<pre>blocked</pre>}
				/>
				<MermaidDiagram
					source={'flowchart LR\n  B@{ label: "safe" }'}
					fallback={<pre>safe</pre>}
				/>
			</>,
		);

		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toContain(
			"Image nodes are not supported in chat diagrams.",
		);
		await screen.findByRole("button", { name: "View diagram full size" });
		expect(mockRender).toHaveBeenCalledTimes(1);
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
			<MermaidDiagram
				source={"flowchart LR\n A-->B"}
				fallback={<pre>A</pre>}
			/>,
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

	it("rejects sequenceDiagram actor properties icon across participant, collections, queue, and create participant before render", async () => {
		const maliciousSequencePayloads = [
			'sequenceDiagram\n  participant A\n  properties A: {"icon": "https://attacker.example/seq-icon.png"}\n  A->>B: hello',
			'sequenceDiagram\n  participant A@{ type: collections }\n  properties A: {"icon": "https://attacker.example/seq-coll.png"}\n  A->>B: hello',
			'sequenceDiagram\n  participant A@{ type: queue }\n  properties A: {"icon": "https://attacker.example/seq-queue.png"}\n  A->>B: hello',
			'sequenceDiagram\n  participant A\n  A->>B: init\n  create participant C\n  properties C: {"icon": "https://attacker.example/seq-create.png"}\n  B->>C: hi',
			'sequenceDiagram\n  participant A\n  properties A: {"i\\u0063on": "https://attacker.example/seq-escaped.png"}\n  A->>B: hello',
		];

		for (const source of maliciousSequencePayloads) {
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
		const safeSequenceControls = [
			'sequenceDiagram\n  participant A\n  properties A: {"class": "highlight"}\n  A->>B: hello',
			"sequenceDiagram\n  participant A\n  A->>B: properties B icon is safe text",
		];
		for (const safeSource of safeSequenceControls) {
			const { unmount } = renderComponent(
				<MermaidDiagram
					source={safeSource}
					fallback={<pre>{safeSource}</pre>}
				/>,
			);
			await screen.findByRole("button", { name: "View diagram full size" });
			unmount();
		}
		expect(mockRender).toHaveBeenCalledTimes(safeSequenceControls.length);
	}, 20_000);

	it("strips non-fragment href/xlink:href and external cursor/marker URLs while keeping local fragment refs", async () => {
		mockRender.mockResolvedValue({
			svg: [
				'<svg viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg">',
				"<defs>",
				'<linearGradient id="lgBase"><stop offset="0%" /></linearGradient>',
				'<linearGradient id="lgExt" href="https://attacker.example/lg.svg"><stop offset="0%" /></linearGradient>',
				'<linearGradient id="lgLocal" href="#lgBase" />',
				'<pattern id="patExt" xlink:href="https://attacker.example/pat.svg" width="10" height="10" />',
				'<marker id="arrow"><path d="M0,0 L4,2 L0,4 Z" /></marker>',
				'<path id="txtPath" d="M0,0 L20,20" />',
				"</defs>",
				'<text><textPath href="https://attacker.example/tp.svg">ext</textPath><textPath href="#txtPath">ok</textPath></text>',
				'<rect width="10" height="10" cursor="url(https://attacker.example/cursor.png), auto" marker="url(https://attacker.example/marker.svg)" style="cursor: url(https://attacker.example/style-cursor.png), auto; marker: url(https://attacker.example/style-marker.svg)" />',
				'<rect width="10" height="10" marker-end="url(#arrow)" style="marker: url(#arrow)" />',
				"</svg>",
			].join(""),
		});

		renderComponent(
			<MermaidDiagram
				source={"flowchart LR\n A-->B"}
				fallback={<pre>A</pre>}
			/>,
		);

		const button = await screen.findByRole("button", {
			name: "View diagram full size",
		});
		const html = button.innerHTML;
		expect(html).not.toContain("attacker.example");
		expect(html).toContain('href="#lgBase"');
		expect(html).toContain('href="#txtPath"');
		expect(html).toContain("url(#arrow)");
	});

	it("handles single-quoted braces and sequenceDiagram properties in partial-mock fallback mode", async () => {
		const { default: mermaid } = await import("mermaid");
		const originalMermaidAPI = mermaid.mermaidAPI;
		Object.defineProperty(mermaid, "mermaidAPI", {
			configurable: true,
			writable: true,
			value: {
				...originalMermaidAPI,
				getDiagramFromText: undefined,
			},
		});
		try {
			const partialMockPayloads = [
				"flowchart LR\n  A@{ label: 'x}y', img: \"https://attacker.example/sq.png\" }",
				"flowchart LR\n  A@{ label: 'x''}y', img: \"https://attacker.example/sq-esc.png\" }",
				'sequenceDiagram\n  participant A\n  properties A: {"icon": "https://attacker.example/seq-mock.png"}\n  A->>B: hello',
				'sequenceDiagram\n  participant A\n  properties A: {"i\\u0063on": "https://attacker.example/seq-mock-esc.png"}\n  A->>B: hello',
			];
			for (const source of partialMockPayloads) {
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
			const safePartialControls = [
				"flowchart LR\n  A@{ label: 'x}y' }",
				'flowchart LR\n  A@{ label: It\'s a test } --> B@{ label: "safe" }',
				'sequenceDiagram\n  participant A\n  properties A: {"class": "highlight"}\n  A->>B: hello',
			];
			for (const safeSource of safePartialControls) {
				const { unmount } = renderComponent(
					<MermaidDiagram
						source={safeSource}
						fallback={<pre>{safeSource}</pre>}
					/>,
				);
				await screen.findByRole("button", { name: "View diagram full size" });
				unmount();
			}
			expect(mockRender).toHaveBeenCalledTimes(safePartialControls.length);
		} finally {
			Object.defineProperty(mermaid, "mermaidAPI", {
				configurable: true,
				writable: true,
				value: originalMermaidAPI,
			});
		}
	});
});
