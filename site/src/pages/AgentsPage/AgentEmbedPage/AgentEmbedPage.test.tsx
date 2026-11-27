import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { createMemoryRouter, Link, useOutletContext } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API } from "#/api/api";
import type { AgentsPageOutletContext } from "#/pages/AgentsPage/AgentsPageLayout";
import { renderWithRouter } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import AgentEmbedPage from "./AgentEmbedPage";

const AGENT_ID = "11111111-1111-4111-8111-111111111111";

const EmbedOutletProbe: React.FC = () => {
	const { onChatReady } = useOutletContext<AgentsPageOutletContext>();
	return (
		<div>
			<Link to="/workspaces">Go to workspaces</Link>
			<button type="button" onClick={onChatReady}>
				Notify ready
			</button>
		</div>
	);
};

const installMatchMediaStub = () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: false,
		media: query,
		onchange: null,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
		addListener: vi.fn(),
		removeListener: vi.fn(),
	}));
};

describe("AgentEmbedPage", () => {
	beforeEach(() => {
		installMatchMediaStub();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		delete document.documentElement.dataset.embedTheme;
	});

	const renderEmbed = (entry = `/agents/${AGENT_ID}/embed`) => {
		const router = createMemoryRouter(
			[
				{
					path: "/agents/:agentId/embed",
					element: <AgentEmbedPage />,
					children: [{ index: true, element: <EmbedOutletProbe /> }],
				},
				{
					path: "/workspaces",
					element: <div>Workspaces</div>,
				},
			],
			{ initialEntries: [entry] },
		);
		return renderWithRouter(router);
	};

	const mockSignedOutUser = () => {
		server.use(
			http.get("/api/v2/users/me", () =>
				HttpResponse.json({ message: "Unauthorized" }, { status: 401 }),
			),
		);
	};

	it("binds coder:vscode-ready to location.origin and ignores untrusted bootstrap origins", async () => {
		mockSignedOutUser();
		const setSessionTokenSpy = vi.spyOn(API, "setSessionToken");
		const postMessageSpy = vi
			.spyOn(window.parent, "postMessage")
			.mockImplementation(() => {});

		renderEmbed();

		await waitFor(() =>
			expect(postMessageSpy).toHaveBeenCalledWith(
				{ type: "coder:vscode-ready", payload: { agentId: AGENT_ID } },
				window.location.origin,
			),
		);
		for (const call of postMessageSpy.mock.calls) {
			expect(call[1]).not.toBe("*");
		}

		window.dispatchEvent(
			new MessageEvent("message", {
				origin: "https://evil.example",
				source: window.parent,
				data: {
					type: "coder:vscode-auth-bootstrap",
					payload: { token: "attacker-token" },
				},
			}),
		);
		window.dispatchEvent(
			new MessageEvent("message", {
				origin: "null",
				source: window.parent,
				data: {
					type: "coder:vscode-auth-bootstrap",
					payload: { token: "opaque-token" },
				},
			}),
		);
		expect(setSessionTokenSpy).not.toHaveBeenCalled();

		window.dispatchEvent(
			new MessageEvent("message", {
				origin: window.location.origin,
				source: window.parent,
				data: {
					type: "coder:vscode-auth-bootstrap",
					payload: { token: "valid-token" },
				},
			}),
		);

		await waitFor(() =>
			expect(setSessionTokenSpy).toHaveBeenCalledWith("valid-token"),
		);
	});

	it("accepts a trusted vscode-webview parentOrigin query parameter and rejects arbitrary cross-origin overrides", async () => {
		mockSignedOutUser();
		const setSessionTokenSpy = vi.spyOn(API, "setSessionToken");
		const postMessageSpy = vi
			.spyOn(window.parent, "postMessage")
			.mockImplementation(() => {});

		renderEmbed(
			`/agents/${AGENT_ID}/embed?parentOrigin=https://evil.example/path`,
		);

		await waitFor(() =>
			expect(postMessageSpy).toHaveBeenCalledWith(
				{ type: "coder:vscode-ready", payload: { agentId: AGENT_ID } },
				window.location.origin,
			),
		);
		expect(postMessageSpy).not.toHaveBeenCalledWith(
			expect.anything(),
			"https://evil.example",
		);

		postMessageSpy.mockClear();
		const trustedWebviewOrigin = "vscode-webview://coder-panel-1";
		renderEmbed(
			`/agents/${AGENT_ID}/embed?parentOrigin=${encodeURIComponent(trustedWebviewOrigin)}`,
		);

		await waitFor(() =>
			expect(postMessageSpy).toHaveBeenCalledWith(
				{ type: "coder:vscode-ready", payload: { agentId: AGENT_ID } },
				trustedWebviewOrigin,
			),
		);

		window.dispatchEvent(
			new MessageEvent("message", {
				origin: window.location.origin,
				source: window.parent,
				data: {
					type: "coder:vscode-auth-bootstrap",
					payload: { token: "wrong-origin-token" },
				},
			}),
		);
		expect(setSessionTokenSpy).not.toHaveBeenCalled();

		window.dispatchEvent(
			new MessageEvent("message", {
				origin: trustedWebviewOrigin,
				source: window.parent,
				data: {
					type: "coder:vscode-auth-bootstrap",
					payload: { token: "webview-token" },
				},
			}),
		);
		await waitFor(() =>
			expect(setSessionTokenSpy).toHaveBeenCalledWith("webview-token"),
		);
	});

	it("ignores coder:set-theme from untrusted origins and accepts matching origin", async () => {
		mockSignedOutUser();
		vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});

		renderEmbed();

		await screen.findByText("Waiting for VS Code authentication…");
		expect(document.documentElement.dataset.embedTheme).toBe("light");

		window.dispatchEvent(
			new MessageEvent("message", {
				origin: "https://evil.example",
				source: window.parent,
				data: { type: "coder:set-theme", payload: { theme: "dark" } },
			}),
		);
		expect(document.documentElement.dataset.embedTheme).toBe("light");

		window.dispatchEvent(
			new MessageEvent("message", {
				origin: window.location.origin,
				source: window.parent,
				data: { type: "coder:set-theme", payload: { theme: "dark" } },
			}),
		);
		expect(document.documentElement.dataset.embedTheme).toBe("dark");
	});

	it("blocks leaving the embed route and posts AgentEmbedNavigationBlockedMessage with bound targetOrigin", async () => {
		const user = userEvent.setup();
		const postMessageSpy = vi
			.spyOn(window.parent, "postMessage")
			.mockImplementation(() => {});

		const { router } = renderEmbed();

		const link = await screen.findByRole("link", { name: "Go to workspaces" });
		await user.click(link);

		expect(router.state.location.pathname).toBe(`/agents/${AGENT_ID}/embed`);
		expect(postMessageSpy).toHaveBeenCalledWith(
			{
				type: "coder:agent-embed:navigation-blocked",
				agentId: AGENT_ID,
				url: `${window.location.origin}/workspaces`,
			},
			window.location.origin,
		);

		await user.click(screen.getByRole("button", { name: "Notify ready" }));
		expect(postMessageSpy).toHaveBeenCalledWith(
			{ type: "coder:chat-ready" },
			window.location.origin,
		);
		for (const call of postMessageSpy.mock.calls) {
			expect(call[1]).not.toBe("*");
		}
	});
});
