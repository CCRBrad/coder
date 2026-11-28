import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SafeExternalLink } from "./SafeExternalLink";

describe("SafeExternalLink", () => {
	it.each([
		{
			scheme: "https",
			href: "https://docs.example.com/guides/workspaces",
			expectedHref: "https://docs.example.com/guides/workspaces",
		},
		{
			scheme: "http",
			href: "http://localhost:3000/callback?ok=1",
			expectedHref: "http://localhost:3000/callback?ok=1",
		},
		{
			scheme: "whitespace-trimmed https",
			href: "  https://git.example.com/coder/coder/pull/1  ",
			expectedHref: "https://git.example.com/coder/coder/pull/1",
		},
	])(
		"renders an external anchor with noopener noreferrer for $scheme URLs",
		({ href, expectedHref }) => {
			render(
				<SafeExternalLink href={href} title="External resource">
					Open docs
				</SafeExternalLink>,
			);

			const link = screen.getByRole("link", { name: "Open docs" });
			expect(link).toHaveAttribute("href", expectedHref);
			expect(link).toHaveAttribute("target", "_blank");
			expect(link).toHaveAttribute("rel", "noopener noreferrer");
			expect(link).toHaveAttribute("title", "External resource");
		},
	);

	it.each([
		{ label: "javascript scheme", href: `${"javascript"}:alert(1)` },
		{
			label: "data scheme",
			href: "data:text/html,<script>alert(1)</script>",
		},
		{ label: "file scheme", href: "file:///etc/passwd" },
		{ label: "vbscript scheme", href: "vbscript:msgbox('xss')" },
		{ label: "relative path", href: "/workspaces/main" },
		{ label: "null", href: null },
		{ label: "undefined", href: undefined },
	])(
		"renders fallback text without a link for blocked $label URIs",
		({ href }) => {
			render(
				<SafeExternalLink href={href} title="Blocked link">
					Unsafe target
				</SafeExternalLink>,
			);

			expect(screen.queryByRole("link", { name: "Unsafe target" })).toBeNull();
			const fallback = screen.getByText("Unsafe target");
			expect(fallback).not.toHaveAttribute("href");
			expect(fallback).toHaveAttribute("title", "Blocked link");
		},
	);
});
