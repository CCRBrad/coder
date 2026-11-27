import { parseSafeHttpUrl } from "#/utils/safeExternalUrl";

type SafeExternalLinkProps = Omit<
	React.ComponentProps<"a">,
	"href" | "target" | "rel"
> & {
	href?: string | null;
	fallback?: React.ReactNode;
};

/**
 * Renders an external link that opens in a new tab with `rel="noopener noreferrer"`
 * when `href` validates as `http:` or `https:`. Invalid URLs render as a
 * non-interactive `<span>` (or `fallback`) without an `href`.
 */
export const SafeExternalLink: React.FC<SafeExternalLinkProps> = ({
	href,
	fallback,
	children,
	className,
	title,
	...rest
}) => {
	const safeUrl = parseSafeHttpUrl(href);
	if (!safeUrl) {
		if (fallback !== undefined) {
			return fallback;
		}
		return (
			<span className={className} title={title}>
				{children}
			</span>
		);
	}

	return (
		<a
			{...rest}
			className={className}
			title={title}
			href={safeUrl}
			target="_blank"
			rel="noopener noreferrer"
		>
			{children}
		</a>
	);
};
