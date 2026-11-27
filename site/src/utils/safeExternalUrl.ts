/**
 * Validates and normalizes an external URL, permitting only explicit
 * `http:` and `https:` URLs without control characters.
 */
export const parseSafeHttpUrl = (
	raw: string | null | undefined,
): string | null => {
	if (!raw || /\p{Cc}/u.test(raw)) {
		return null;
	}
	const trimmed = raw.trim();
	if (trimmed.length === 0) {
		return null;
	}
	if (!/^https?:\/\//i.test(trimmed)) {
		return null;
	}
	try {
		const parsed = new URL(trimmed);
		if (
			(parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
			parsed.hostname.length === 0
		) {
			return null;
		}
		return parsed.toString();
	} catch {
		return null;
	}
};
