import { describe, expect, it } from "vitest";
import { parseSafeHttpUrl } from "./safeExternalUrl";

const JAVASCRIPT_URL = `${"javascript"}:alert(1)`;
const JAVASCRIPT_UPPER_URL = `${"JAVASCRIPT"}:alert(1)`;
const DATA_HTML_URL = "data:text/html,<script>alert(1)</script>";
const VBSCRIPT_URL = "vbscript:msgbox('xss')";

describe("parseSafeHttpUrl", () => {
	it("accepts valid http and https URLs", () => {
		expect(parseSafeHttpUrl("http://localhost:3000/a?b=1#c")).toBe(
			"http://localhost:3000/a?b=1#c",
		);
		expect(parseSafeHttpUrl("https://github.com/coder/coder/pull/1")).toBe(
			"https://github.com/coder/coder/pull/1",
		);
		expect(parseSafeHttpUrl("  https://example.com/path  ")).toBe(
			"https://example.com/path",
		);
	});

	it.each([
		["javascript scheme", JAVASCRIPT_URL],
		["uppercase javascript scheme", JAVASCRIPT_UPPER_URL],
		["data scheme", DATA_HTML_URL],
		["vbscript scheme", VBSCRIPT_URL],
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
