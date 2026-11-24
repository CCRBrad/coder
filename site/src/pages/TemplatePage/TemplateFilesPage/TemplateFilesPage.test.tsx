import { waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { createMemoryRouter } from "react-router";
import { API } from "#/api/api";
import { RequireAuth } from "#/contexts/auth/RequireAuth";
import { MockTemplate, MockTemplateVersion } from "#/testHelpers/entities";
import { renderWithRouter } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import { TemplateLayout } from "../TemplateLayout";
import TemplateFilesPage from "./TemplateFilesPage";

const syntaxHighlighterSpy = vi.fn();

// Mock SyntaxHighlighter to avoid HTML5 canvas errors in unit tests while
// capturing the file props passed by TemplateFiles.
vi.mock("#/components/SyntaxHighlighter/SyntaxHighlighter", () => ({
	SyntaxHighlighter: (props: {
		language?: string;
		value: string;
		compareWith?: string;
	}) => {
		syntaxHighlighterSpy(props);
		return <div />;
	},
}));

afterEach(() => {
	vi.restoreAllMocks();
	syntaxHighlighterSpy.mockReset();
});

test("displays the template files even when there is no previous version", async () => {
	let previousVersionRequested = false;
	const getFileSpy = vi.spyOn(API, "getFile");
	server.use(
		http.get(
			"/api/v2/organizations/:organizationId/templates/:template/versions/:version/previous",
			() => {
				previousVersionRequested = true;
				return new HttpResponse(null, { status: 404 });
			},
		),
	);

	renderWithRouter(
		createMemoryRouter(
			[
				{
					element: <RequireAuth />,
					children: [
						{
							element: <TemplateLayout />,
							children: [
								{
									path: "/templates/:template/files",
									element: <TemplateFilesPage />,
								},
							],
						},
					],
				},
			],
			{
				initialEntries: [`/templates/${MockTemplate.name}/files`],
			},
		),
	);

	await waitFor(() => expect(syntaxHighlighterSpy).toHaveBeenCalled(), {
		timeout: 5000,
	});
	expect(previousVersionRequested).toBe(true);
	expect(getFileSpy).toHaveBeenCalledTimes(1);
	expect(getFileSpy).toHaveBeenCalledWith(MockTemplateVersion.job.file_id);
	expect(syntaxHighlighterSpy).toHaveBeenCalledWith(
		expect.objectContaining({
			compareWith: undefined,
			value: expect.stringMatching(/\S/),
		}),
	);
});
