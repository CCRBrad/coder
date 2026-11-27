import DOMPurify from "dompurify";
import { Maximize2Icon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useIsCodeFenceIncomplete } from "streamdown";
import { getErrorMessage } from "#/api/errors";
import { Spinner } from "#/components/Spinner/Spinner";
import { useTheme } from "#/theme/context";
import { generateUUID } from "#/utils/random";
import { Lightbox } from "../Lightbox";
import { LightboxSlot, useLightbox } from "../LightboxHost";

type RenderState =
	| { status: "pending" }
	| { status: "rendered"; svg: string }
	| { status: "error"; message: string };

type MermaidDiagramProps = {
	source: string;
	/** Rendered below the error message so the viewer can still read
	 * the diagram source when Mermaid rejects it. */
	fallback: React.ReactNode;
};

// Elements that can trigger a network request or navigation when the
// SVG is inserted into the page. Mermaid's strict security level
// already encodes HTML in labels, but shapes such as flowchart image
// nodes still emit <image href> pointing at attacker-chosen hosts,
// which would disclose the viewer's IP (same class as Cure53
// CDM-02-006 for markdown images).
const forbiddenTags = [
	"a",
	"audio",
	"embed",
	"feimage",
	"foreignobject",
	"iframe",
	"image",
	"img",
	"object",
	"script",
	"use",
	"video",
];

// Flowchart/swimlane image nodes (`id@{ img: "https://..." }`) and
// sequence diagram actor icons (`properties A: {"icon": "https://..."}`)
// make mermaid fetch the image or mount <image> on document.body while
// laying out the diagram, before any output can be sanitized, so the
// viewer's IP would leak to the host. Inspect the parsed diagram AST
// (`diagram.db.getVertices()`, `getActors()`, `getCreatedActors()`,
// `getDestroyedActors()`) before calling `mermaid.render`, with a
// fail-closed fallback only when a test mock omits
// `mermaidAPI.getDiagramFromText`.
let mermaidQueue: Promise<void> = Promise.resolve();

const enqueueMermaidTask = <T,>(task: () => Promise<T>): Promise<T> => {
	const run = mermaidQueue.then(task, task);
	mermaidQueue = run.then(
		() => undefined,
		() => undefined,
	);
	return run;
};

type DiagramVertex = {
	img?: unknown;
};

type DiagramActor = {
	properties?: {
		icon?: unknown;
	};
};

const hasVertexImage = (vertex: unknown): boolean =>
	typeof vertex === "object" &&
	vertex !== null &&
	Boolean((vertex as DiagramVertex).img);

const hasActorIcon = (actor: unknown): boolean =>
	typeof actor === "object" &&
	actor !== null &&
	Boolean((actor as DiagramActor).properties?.icon);

const collectionHasMatch = (
	collection: unknown,
	predicate: (item: unknown) => boolean,
): boolean => {
	if (!collection || typeof collection !== "object") {
		return false;
	}
	if (collection instanceof Map) {
		for (const item of collection.values()) {
			if (predicate(item)) {
				return true;
			}
		}
		return false;
	}
	if (Symbol.iterator in collection) {
		for (const item of collection as Iterable<unknown>) {
			if (predicate(item)) {
				return true;
			}
		}
		return false;
	}
	for (const item of Object.values(collection as Record<string, unknown>)) {
		if (predicate(item)) {
			return true;
		}
	}
	return false;
};

const diagramHasImageNodes = (db: unknown): boolean => {
	if (typeof db !== "object" || db === null) {
		return false;
	}
	const record = db as Record<string, unknown>;
	const getVertices = record.getVertices;
	if (
		typeof getVertices === "function" &&
		collectionHasMatch((getVertices as () => unknown).call(db), hasVertexImage)
	) {
		return true;
	}
	for (const methodName of [
		"getActors",
		"getCreatedActors",
		"getDestroyedActors",
	]) {
		const getter = record[methodName];
		if (
			typeof getter === "function" &&
			collectionHasMatch((getter as () => unknown).call(db), hasActorIcon)
		) {
			return true;
		}
	}
	return false;
};

const decodeMockYamlEscapes = (value: string): string =>
	value.replace(
		/\\(?:u\{([0-9a-fA-F]+)\}|U([0-9a-fA-F]{8})|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(.))/g,
		(
			_match,
			braced: string | undefined,
			hex8: string | undefined,
			hex4: string | undefined,
			hex2: string | undefined,
			other: string | undefined,
		) => {
			const hex = braced ?? hex8 ?? hex4 ?? hex2;
			if (hex !== undefined) {
				const codePoint = Number.parseInt(hex, 16);
				return codePoint > 0 && codePoint <= 0x10ffff
					? String.fromCodePoint(codePoint)
					: "";
			}
			return other ?? "";
		},
	);

const hasMockedImageNodeSyntax = (source: string): boolean => {
	const cleaned = source
		.replace(/\r\n?/g, "\n")
		.replace(/^\s*%%(?!\{)[^\n]*\n?/gm, "");
	const sequencePropertiesPattern =
		/^\s*properties\s+[^:\n]+:\s*(\{[^\n]*\})/gim;
	let propMatch = sequencePropertiesPattern.exec(cleaned);
	while (propMatch !== null) {
		const decodedProps = decodeMockYamlEscapes(propMatch[1]);
		if (/(?:^|[\s,{])["']?icon["']?\s*:/i.test(decodedProps)) {
			return true;
		}
		propMatch = sequencePropertiesPattern.exec(cleaned);
	}
	let index = 0;
	while (index < cleaned.length) {
		const start = cleaned.indexOf("@{", index);
		if (start === -1) {
			return false;
		}
		index = start + 2;
		let cursor = index;
		let depth = 1;
		let inDoubleQuote = false;
		let inSingleQuote = false;
		while (cursor < cleaned.length && depth > 0) {
			const ch = cleaned[cursor];
			if (inDoubleQuote) {
				if (ch === "\\") {
					cursor += 2;
					continue;
				}
				if (ch === '"') {
					inDoubleQuote = false;
				}
				cursor += 1;
				continue;
			}
			if (inSingleQuote) {
				if (ch === "'") {
					if (cleaned[cursor + 1] === "'") {
						cursor += 2;
						continue;
					}
					inSingleQuote = false;
				}
				cursor += 1;
				continue;
			}
			const atTokenStart =
				cursor === index || /[\s:,[{?-]/.test(cleaned[cursor - 1]);
			if (ch === '"' && atTokenStart) {
				inDoubleQuote = true;
			} else if (ch === "'" && atTokenStart) {
				inSingleQuote = true;
			} else if (ch === "{") {
				depth += 1;
			} else if (ch === "}") {
				depth -= 1;
			}
			cursor += 1;
		}
		const candidate = cleaned.slice(index, cursor);
		const decoded = decodeMockYamlEscapes(candidate);
		if (/(?:^|[\s,{?])(?:["']?img["']?)\s*:/i.test(decoded)) {
			return true;
		}
	}
	return false;
};

const localFragmentUrlPattern = /^#[A-Za-z0-9_.:-]+$/;

const cssUrlAttributes = new Set([
	"fill",
	"stroke",
	"filter",
	"clip-path",
	"mask",
	"marker",
	"marker-start",
	"marker-mid",
	"marker-end",
	"cursor",
]);

const decodeCssEscapesAndComments = (css: string): string => {
	let current = css;
	for (let pass = 0; pass < 8; pass += 1) {
		const next = current
			.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "")
			.replace(
				/\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?/g,
				(_match, hex: string) => {
					const codePoint = Number.parseInt(hex, 16);
					if (
						!Number.isFinite(codePoint) ||
						codePoint <= 0 ||
						codePoint > 0x10ffff ||
						(codePoint >= 0xd800 && codePoint <= 0xdfff)
					) {
						return "";
					}
					return String.fromCodePoint(codePoint);
				},
			)
			.replace(/\\(?:\r\n|[\r\n\f])/g, "")
			.replace(/\\([^\r\n\f0-9a-fA-F])/g, "$1");
		if (next === current) {
			break;
		}
		current = next;
	}
	return current;
};

const unsafeCssImageFunctionPattern =
	/((?:-webkit-)?(?:image-set|image|cross-fade)|src)\s*\(/gi;

const stripUnsafeCssImageFunctions = (css: string): string => {
	let result = "";
	let lastIndex = 0;
	unsafeCssImageFunctionPattern.lastIndex = 0;

	let match = unsafeCssImageFunctionPattern.exec(css);
	while (match !== null) {
		if (match.index > 0 && /[A-Za-z0-9_-]/.test(css[match.index - 1])) {
			match = unsafeCssImageFunctionPattern.exec(css);
			continue;
		}
		const openParenIndex = match.index + match[0].length - 1;
		let cursor = openParenIndex + 1;
		let depth = 1;
		while (cursor < css.length && depth > 0) {
			const ch = css[cursor];
			if (ch === '"' || ch === "'") {
				const quote = ch;
				cursor += 1;
				while (cursor < css.length) {
					if (css[cursor] === "\\") {
						cursor += 2;
						continue;
					}
					if (css[cursor] === quote) {
						cursor += 1;
						break;
					}
					cursor += 1;
				}
				continue;
			}
			if (ch === "(") {
				depth += 1;
			} else if (ch === ")") {
				depth -= 1;
			}
			cursor += 1;
		}
		result += `${css.slice(lastIndex, match.index)}none`;
		lastIndex = cursor;
		unsafeCssImageFunctionPattern.lastIndex = cursor;
		match = unsafeCssImageFunctionPattern.exec(css);
	}

	return result + css.slice(lastIndex);
};

const stripUnsafeCssUrls = (css: string): string => {
	const normalized = decodeCssEscapesAndComments(css);
	const withoutImports = normalized.replace(/@import\b[^;]*(?:;|$)/gi, "");
	const replaced = withoutImports.replace(
		/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]+))\s*\)/gi,
		(
			fullMatch,
			doubleQuoted: string | undefined,
			singleQuoted: string | undefined,
			unquoted: string | undefined,
		) => {
			const target = (doubleQuoted ?? singleQuoted ?? unquoted ?? "").trim();
			if (localFragmentUrlPattern.test(target)) {
				return fullMatch;
			}
			return "none";
		},
	);
	const withoutUnclosedOrComplexUrls = replaced.replace(
		/url\(\s*(?!(['"]?)#[A-Za-z0-9_.:-]+\1\s*\))[^)]*(?:\)|$)/gi,
		"none",
	);
	return stripUnsafeCssImageFunctions(withoutUnclosedOrComplexUrls);
};

const renderDiagram = async (
	source: string,
	isDark: boolean,
): Promise<string> =>
	enqueueMermaidTask(async () => {
		const { default: mermaid } = await import("mermaid");
		mermaid.initialize({
			startOnLoad: false,
			securityLevel: "strict",
			suppressErrorRendering: true,
			theme: isDark ? "dark" : "neutral",
			// Emitted as font-family in the SVG's own stylesheet, so the
			// diagram picks up the app font from its container.
			fontFamily: "inherit",
			htmlLabels: false,
			flowchart: { htmlLabels: false },
			// Keys that %%{init}%% directives inside the diagram source may
			// not override, on top of mermaid's defaults (securityLevel,
			// maxTextSize, maxEdges, ...). Directive-supplied CSS and HTML
			// labels have been the vector for most mermaid advisories.
			secure: [
				"secure",
				"securityLevel",
				"startOnLoad",
				"maxTextSize",
				"suppressErrorRendering",
				"maxEdges",
				"htmlLabels",
				"flowchart",
				"themeCSS",
				"fontFamily",
				"altFontFamily",
			],
		});
		if (typeof mermaid.mermaidAPI?.getDiagramFromText === "function") {
			if (typeof mermaid.parse === "function") {
				await mermaid.parse(source);
			}
			const diagram = await mermaid.mermaidAPI.getDiagramFromText(source);
			if (diagramHasImageNodes(diagram.db)) {
				throw new Error("Image nodes are not supported in chat diagrams.");
			}
		} else if (hasMockedImageNodeSyntax(source)) {
			throw new Error("Image nodes are not supported in chat diagrams.");
		}
		const { svg } = await mermaid.render(`mermaid-${generateUUID()}`, source);
		const sanitizeElementHook = (node: Node) => {
			if (node instanceof Element && node.tagName.toLowerCase() === "style") {
				node.textContent = stripUnsafeCssUrls(node.textContent ?? "");
			}
		};
		const sanitizeAttributeHook = (
			_node: Element,
			data: { attrName: string; attrValue: string; keepAttr: boolean },
		) => {
			const attrName = data.attrName.toLowerCase();
			if (attrName === "style" || cssUrlAttributes.has(attrName)) {
				data.attrValue = stripUnsafeCssUrls(data.attrValue);
				return;
			}
			if (
				(attrName === "href" || attrName === "xlink:href") &&
				!localFragmentUrlPattern.test(data.attrValue.trim())
			) {
				data.keepAttr = false;
			}
		};
		DOMPurify.addHook("uponSanitizeElement", sanitizeElementHook);
		DOMPurify.addHook("uponSanitizeAttribute", sanitizeAttributeHook);
		try {
			return DOMPurify.sanitize(svg, {
				USE_PROFILES: { html: true, svg: true, svgFilters: true },
				FORBID_TAGS: forbiddenTags,
			});
		} finally {
			DOMPurify.removeHook("uponSanitizeElement", sanitizeElementHook);
			DOMPurify.removeHook("uponSanitizeAttribute", sanitizeAttributeHook);
		}
	});

/**
 * Renders a fenced ```mermaid block from chat markdown as an SVG
 * diagram once the fence is closed.
 */
export const MermaidDiagram = ({ source, fallback }: MermaidDiagramProps) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const isIncomplete = useIsCodeFenceIncomplete();
	const [state, setState] = useState<RenderState>({ status: "pending" });
	const { openLightbox, lightbox } = useLightbox();
	const triggerRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (isIncomplete) {
			return;
		}
		// The previous SVG stays on screen until the new one is ready so a
		// theme switch or a late source edit does not flash the spinner.
		let cancelled = false;
		renderDiagram(source, isDark).then(
			(svg) => {
				if (!cancelled) {
					setState({ status: "rendered", svg });
				}
			},
			(error: unknown) => {
				if (!cancelled) {
					setState({
						status: "error",
						message: getErrorMessage(error, "Unknown error"),
					});
				}
			},
		);
		return () => {
			cancelled = true;
		};
	}, [source, isDark, isIncomplete]);

	if (state.status === "error") {
		return (
			<div className="my-4 overflow-hidden rounded-md border border-solid border-border">
				<div
					role="alert"
					className="flex items-start gap-2 border-0 border-b border-solid border-border bg-surface-orange px-3 py-2 text-xs text-content-warning"
				>
					<TriangleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
					<div className="min-w-0">
						<p className="m-0 font-medium">Could not render Mermaid diagram</p>
						<pre className="m-0 mt-1 whitespace-pre-wrap break-words font-mono text-[11px] leading-snug opacity-90">
							{state.message.trim()}
						</pre>
					</div>
				</div>
				<div className="[&>*]:my-0 [&>*]:rounded-none [&>*]:border-0">
					{fallback}
				</div>
			</div>
		);
	}

	if (state.status === "pending") {
		return (
			<div
				role="status"
				className="my-4 flex min-h-40 items-center justify-center gap-2 rounded-md border border-solid border-border bg-surface-primary text-xs text-content-secondary"
			>
				<Spinner loading size="sm" />
				Rendering diagram
			</div>
		);
	}

	return (
		<>
			<button
				ref={triggerRef}
				type="button"
				aria-label="View diagram full size"
				onClick={() =>
					openLightbox((close) => (
						<Lightbox
							title="Diagram preview"
							onClose={close}
							onCloseAutoFocus={(event) => {
								event.preventDefault();
								triggerRef.current?.focus();
							}}
						>
							<div
								style={{ width: fittedWidth(state.svg) }}
								className="max-h-[85vh] max-w-[90vw] overflow-auto rounded-md border border-solid border-border bg-surface-primary p-6 [&>svg]:block [&>svg]:h-auto [&>svg]:w-full [&>svg]:!max-w-none"
								// oxlint-disable-next-line react/no-danger -- DOMPurify sanitizes the SVG.
								dangerouslySetInnerHTML={{ __html: state.svg }}
							/>
						</Lightbox>
					))
				}
				className="group relative my-4 block w-full cursor-zoom-in overflow-x-auto rounded-md border border-solid border-border bg-surface-primary p-4 text-left hover:border-border-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-content-link"
			>
				<span
					className="block [&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full"
					// Output is sanitized by DOMPurify before it reaches React, so
					// the only HTML here is Mermaid's own SVG markup.
					// oxlint-disable-next-line react/no-danger -- DOMPurify sanitizes the SVG.
					dangerouslySetInnerHTML={{ __html: state.svg }}
				/>
				<span
					aria-hidden
					className="absolute right-2 top-2 rounded-md border border-solid border-border bg-surface-secondary p-1 text-content-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
				>
					<Maximize2Icon className="size-3.5" />
				</span>
			</button>
			<LightboxSlot lightbox={lightbox} />
		</>
	);
};

// Mermaid emits a viewBox, so the SVG scales with its container. The
// lightbox sizes its padded (3rem) frame to the largest width that
// keeps the whole diagram inside the 90vw by 85vh bounds.
const fittedWidth = (svg: string): string | undefined => {
	const viewBox = svg
		.match(/viewBox="([^"]+)"/)?.[1]
		.trim()
		.split(/\s+/);
	const width = Number(viewBox?.[2]);
	const height = Number(viewBox?.[3]);
	if (!(width > 0 && height > 0)) {
		return undefined;
	}
	return `min(90vw, calc((85vh - 3rem) * ${width / height} + 3rem))`;
};
