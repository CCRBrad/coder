import { cn } from "cn";
import { ExternalLinkIcon, GlobeIcon } from "lucide-react";
import { SafeExternalLink } from "#/components/SafeExternalLink/SafeExternalLink";
import { parseSafeHttpUrl } from "#/utils/safeExternalUrl";
import type { SourceLink } from "../../ChatConversation/types";
import { ToolCall } from "./ToolCall";

type WebSearchSourcesProps = {
	sources: SourceLink[];
};

/** Collapsible row of the answer's source pills, styled as a ToolCall row. */
const WebSearchSources: React.FC<WebSearchSourcesProps> = ({ sources }) => {
	// Deduplicate sources by URL, keeping the first occurrence.
	const unique = (() => {
		const seen = new Set<string>();
		return sources.filter((s) => {
			if (!s.url || seen.has(s.url)) {
				return false;
			}
			seen.add(s.url);
			return true;
		});
	})();

	if (unique.length === 0) {
		return null;
	}

	return (
		<ToolCall.Root status="completed" hasContent={unique.length > 0}>
			<ToolCall.HeaderButton>
				<ToolCall.LeadingIcon>
					<GlobeIcon className="size-4 shrink-0 stroke-[1.5] text-current" />
				</ToolCall.LeadingIcon>
				<ToolCall.Label>
					{unique.length === 1 ? "1 source" : `${unique.length} sources`}
				</ToolCall.Label>
				<ToolCall.Chevron />
			</ToolCall.HeaderButton>
			<ToolCall.Content>
				<div className="mt-1.5 flex flex-wrap items-center gap-1.5">
					{unique.map((source) => (
						<SourcePill key={source.url} source={source} />
					))}
				</div>
			</ToolCall.Content>
		</ToolCall.Root>
	);
};

/**
 * Derives what a source pill shows: the title, or the hostname plus path
 * when there is no title, so pages from one site stay distinguishable.
 * href is set only for http and https URLs, because provider URLs with
 * other schemes must not become links.
 */
const getSourcePillDisplay = (
	source: SourceLink,
): { label: string; href: string | undefined } => {
	const safeHref = parseSafeHttpUrl(source.url) ?? undefined;
	let label = source.title;
	if (!label && safeHref) {
		const url = new URL(safeHref);
		const path = url.pathname !== "/" ? url.pathname : "";
		label = `${url.hostname}${path}`;
	}
	return {
		label: label || source.url,
		href: safeHref,
	};
};

/**
 * A source URL pill with a local globe icon and a truncated label from
 * getSourcePillDisplay. URLs without an http or https scheme render as text
 * instead of a link.
 */
export const SourcePill: React.FC<{ source: SourceLink }> = ({ source }) => {
	const { label, href } = getSourcePillDisplay(source);
	const className = cn(
		"inline-flex items-center gap-1.5 rounded-full",
		"border border-solid border-border bg-surface-secondary",
		"px-2.5 py-1 text-xs leading-none text-content-secondary",
		"max-w-[200px]",
	);

	if (!href) {
		return (
			<span title={source.url} className={className}>
				<span className="truncate">{label}</span>
			</span>
		);
	}

	return (
		<SafeExternalLink
			href={href}
			title={source.title || source.url}
			className={cn(
				className,
				"group no-underline transition-colors",
				"hover:bg-surface-tertiary hover:text-content-primary",
				"hover:border-border-secondary",
			)}
		>
			<GlobeIcon aria-hidden className="size-3.5 shrink-0" />
			<span className="truncate">{label}</span>
			<ExternalLinkIcon className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
		</SafeExternalLink>
	);
};

export default WebSearchSources;
