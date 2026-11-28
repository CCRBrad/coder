import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "#/testHelpers/renderHelpers";
import { Response } from "./Response";

const mockFileViewerSpy = vi.hoisted(() => vi.fn());

// jsdom's stylesheet parser throws on the real FileViewer's shadow-DOM styles.
vi.mock("@pierre/diffs/react", () => ({
	File: ({
		file,
	}: {
		file: { name: string; lang?: string; contents: string };
	}) => {
		mockFileViewerSpy(file);
		return <pre>{file.contents}</pre>;
	},
}));

afterEach(() => {
	mockFileViewerSpy.mockClear();
});

const sampleFileCode = `package auth

import "errors"

func ValidateToken(token string) error {
	if token == "" {
		return errors.New("token is empty")
	}
	return nil
}`;

describe("Response", () => {
	it("copies a multi-line fenced code block's raw text, without the fence markers or trailing newline", async () => {
		const user = userEvent.setup();
		const writeText = vi
			.spyOn(navigator.clipboard, "writeText")
			.mockResolvedValue();

		render(<Response>{`\`\`\`go\n${sampleFileCode}\n\`\`\`\n`}</Response>);

		await user.click(await screen.findByRole("button", { name: "Copy code" }));

		expect(writeText).toHaveBeenCalledWith(sampleFileCode);
	});

	it.each([
		{ fenceLang: "unknownlang", expectedLang: "text" },
		{ fenceLang: "nonexistent-syntax-xyz", expectedLang: "text" },
		{ fenceLang: "text", expectedLang: "text" },
		{ fenceLang: "bash", expectedLang: "bash" },
		{ fenceLang: "TERRAFORM", expectedLang: "terraform" },
		{ fenceLang: "py", expectedLang: "py" },
	])(
		"resolves fenced code block language '$fenceLang' to '$expectedLang'",
		async ({ fenceLang, expectedLang }) => {
			render(<Response>{`\`\`\`${fenceLang}\necho hello\n\`\`\`\n`}</Response>);

			await screen.findByText("echo hello");

			expect(mockFileViewerSpy).toHaveBeenLastCalledWith(
				expect.objectContaining({
					lang: expectedLang,
					name: `block.${expectedLang}`,
				}),
			);
		},
	);
});
