import { describe, expect, it } from "vitest";
import { parseSafeHttpUrl } from "./safeExternalUrl";

describe("parseSafeHttpUrl", () => {
	it("accepts valid http and https URLs", () => {
		expect(parseSafeHttpUrl("http://localhost:3000/a?b=1#c")).toBe(
			"http://localhost:3000/a?b=1#c",
		);
		expect(parseSafeHttpUrl("https://git.example.com/coder/coder/pull/1")).toBe(
			"https://git.example.com/coder/coder/pull/1",
		);
		expect(parseSafeHttpUrl("  https://example.com/path  ")).toBe(
			"https://example.com/path",
		);
	});

	it.each([
		["javascript scheme", `${"javascript"}:alert(1)`],
		["uppercase javascript scheme", `${"JAVASCRIPT"}:alert(1)`],
		["data scheme", "data:text/html,<script>alert(1)</script>"],
		["vbscript scheme", "vbscript:msgbox('xss')"],
		["file scheme", "file:///etc/passwd"],
		["custom scheme", "vscode://coder.coder-remote/open"],
		["protocol-relative URL", "//evil.example/path"],
		["relative path", "/relative/path"],
		["bare domain", "example.com"],
		["empty string", ""],
		["whitespace only", "   "],
		["null", null],
		["undefined", undefined],
		["newline control character", "https://example.com/\n"],
		["tab control character", "java\tscript:alert(1)"],
		["malformed URL", "http://[invalid"],
	])("rejects %s", (_label, input) => {
		expect(parseSafeHttpUrl(input)).toBeNull();
	});
});
