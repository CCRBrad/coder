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

// Flowchart image nodes (`id@{ img: "https://..." }`) make mermaid fetch
// the image while laying out the diagram, before any output can be
// sanitized, so the viewer's IP would leak to the host. They are
// rejected up front regardless of quoting, escaping, or key casing.
const unescapeKeyToken = (raw: string): string =>
	raw
		.replace(/\\u\{([0-9a-fA-F]+)\}/g, (_match, hex: string) => {
			const codePoint = Number.parseInt(hex, 16);
			return codePoint > 0 && codePoint <= 0x10ffff
				? String.fromCodePoint(codePoint)
				: "";
		})
		.replace(/\\u([0-9a-fA-F]{4})/g, (_match, hex: string) =>
			String.fromCharCode(Number.parseInt(hex, 16)),
		)
		.replace(/\\x([0-9a-fA-F]{2})/g, (_match, hex: string) =>
			String.fromCharCode(Number.parseInt(hex, 16)),
		)
		.replace(/\\(.)/g, "$1");

const readQuotedYamlString = (
	source: string,
	startIndex: number,
): { value: string; nextIndex: number } | null => {
	const quote = source[startIndex];
	let cursor = startIndex + 1;
	while (cursor < source.length) {
		const ch = source[cursor];
		if (quote === '"' && ch === "\\") {
			cursor += 2;
			continue;
		}
		if (quote === "'" && ch === "'" && source[cursor + 1] === "'") {
			cursor += 2;
			continue;
		}
		if (ch === quote) {
			return {
				value: source.slice(startIndex + 1, cursor),
				nextIndex: cursor + 1,
			};
		}
		cursor += 1;
	}
	return null;
};

const hasImageKeyInCandidate = (source: string, bodyStart: number): boolean => {
	let cursor = bodyStart;
	let depth = 1;
	let keyState: "strict" | "maybe" | "value" = "strict";
	let atValueStart = false;

	while (cursor < source.length && depth > 0) {
		const ch = source[cursor];

		if (ch === "\n" || ch === "\r") {
			if (depth === 1) {
				keyState = atValueStart ? "maybe" : "strict";
			}
			cursor += 1;
			continue;
		}

		if (/\s/.test(ch)) {
			cursor += 1;
			continue;
		}

		if (
			ch === "#" &&
			(depth === 1 && keyState !== "value"
				? true
				: cursor > bodyStart && /\s/.test(source[cursor - 1]))
		) {
			while (
				cursor < source.length &&
				source[cursor] !== "\n" &&
				source[cursor] !== "\r"
			) {
				cursor += 1;
			}
			continue;
		}

		if (ch === "}") {
			depth -= 1;
			cursor += 1;
			if (depth === 1) {
				keyState = "value";
				atValueStart = false;
			}
			continue;
		}

		if (depth > 1) {
			if (ch === "{" || ch === "[") {
				depth += 1;
				cursor += 1;
				continue;
			}
			if (ch === "]") {
				depth -= 1;
				cursor += 1;
				continue;
			}
			if (
				(ch === '"' || ch === "'") &&
				(cursor === bodyStart || /[\s:,[{]/.test(source[cursor - 1]))
			) {
				const quoted = readQuotedYamlString(source, cursor);
				if (!quoted) {
					return false;
				}
				cursor = quoted.nextIndex;
				continue;
			}
			cursor += 1;
			continue;
		}

		if (ch === ",") {
			keyState = "strict";
			atValueStart = false;
			cursor += 1;
			continue;
		}

		if (keyState === "strict" || keyState === "maybe") {
			if (ch === '"' || ch === "'") {
				const quoted = readQuotedYamlString(source, cursor);
				if (!quoted) {
					return false;
				}
				let lookahead = quoted.nextIndex;
				while (
					lookahead < source.length &&
					(source[lookahead] === " " || source[lookahead] === "\t")
				) {
					lookahead += 1;
				}
				if (source[lookahead] === ":") {
					const key = unescapeKeyToken(quoted.value).trim();
					if (key.toLowerCase() === "img") {
						return true;
					}
					cursor = lookahead + 1;
					keyState = "value";
					atValueStart = true;
					continue;
				}
				if (keyState === "strict") {
					return false;
				}
				cursor = quoted.nextIndex;
				keyState = "value";
				atValueStart = false;
				continue;
			}

			if (/[A-Za-z0-9_\\-]/.test(ch)) {
				const tokenStart = cursor;
				while (
					cursor < source.length &&
					/[A-Za-z0-9_\\-]/.test(source[cursor])
				) {
					cursor += 1;
				}
				let lookahead = cursor;
				while (
					lookahead < source.length &&
					(source[lookahead] === " " || source[lookahead] === "\t")
				) {
					lookahead += 1;
				}
				if (source[lookahead] === ":") {
					const key = unescapeKeyToken(source.slice(tokenStart, cursor)).trim();
					if (key.toLowerCase() === "img") {
						return true;
					}
					cursor = lookahead + 1;
					keyState = "value";
					atValueStart = true;
					continue;
				}
				if (keyState === "strict") {
					return false;
				}
				keyState = "value";
				atValueStart = false;
				continue;
			}

			if (keyState === "strict") {
				return false;
			}
			keyState = "value";
		}

		if (atValueStart) {
			if (ch === '"' || ch === "'") {
				const quoted = readQuotedYamlString(source, cursor);
				if (!quoted) {
					return false;
				}
				cursor = quoted.nextIndex;
				atValueStart = false;
				continue;
			}
			if (ch === "{" || ch === "[") {
				depth += 1;
				atValueStart = false;
				cursor += 1;
				continue;
			}
		}

		atValueStart = false;
		while (cursor < source.length) {
			const vch = source[cursor];
			if (vch === "," || vch === "\n" || vch === "\r" || vch === "}") {
				break;
			}
			if (vch === "#" && /\s/.test(source[cursor - 1])) {
				break;
			}
			cursor += 1;
		}
	}

	return false;
};

const hasImageNodeSyntax = (source: string): boolean => {
	let index = 0;
	while (index < source.length) {
		const start = source.indexOf("@{", index);
		if (start === -1) {
			return false;
		}
		if (hasImageKeyInCandidate(source, start + 2)) {
			return true;
		}
		index = start + 2;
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
	"marker-start",
	"marker-mid",
	"marker-end",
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
): Promise<string> => {
	if (hasImageNodeSyntax(source)) {
		throw new Error("Image nodes are not supported in chat diagrams.");
	}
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
	const { svg } = await mermaid.render(`mermaid-${generateUUID()}`, source);
	const sanitizeElementHook = (node: Node) => {
		if (node instanceof Element && node.tagName.toLowerCase() === "style") {
			node.textContent = stripUnsafeCssUrls(node.textContent ?? "");
		}
	};
	const sanitizeAttributeHook = (
		_node: Element,
		data: { attrName: string; attrValue: string },
	) => {
		const attrName = data.attrName.toLowerCase();
		if (attrName === "style" || cssUrlAttributes.has(attrName)) {
			data.attrValue = stripUnsafeCssUrls(data.attrValue);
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
};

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
