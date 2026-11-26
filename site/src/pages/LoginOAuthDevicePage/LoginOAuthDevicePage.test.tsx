import { screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { API } from "#/api/api";
import { renderWithRouter } from "#/testHelpers/renderHelpers";
import LoginOAuthDevicePage from "./LoginOAuthDevicePage";

const MALICIOUS_JAVASCRIPT_URL = `${"javascript"}:alert(1)`;

describe("LoginOAuthDevicePage", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	const setupLocationStub = () => {
		const hrefSetter = vi.fn<(value: string) => void>();
		const origin = window.location.origin;
		vi.stubGlobal("location", {
			origin,
			protocol: window.location.protocol,
			host: window.location.host,
			hostname: window.location.hostname,
			port: window.location.port,
			pathname: "/login/device",
			search: "?state=test-state",
			hash: "",
			assign: vi.fn(),
			replace: vi.fn(),
			reload: vi.fn(),
			toString: () => `${origin}/login/device?state=test-state`,
			get href() {
				return `${origin}/login/device?state=test-state`;
			},
			set href(value: string) {
				hrefSetter(value);
			},
		});
		return hrefSetter;
	};

	const renderDevicePage = () => {
		const router = createMemoryRouter(
			[
				{
					path: "/login/device",
					element: <LoginOAuthDevicePage />,
				},
			],
			{ initialEntries: ["/login/device?state=test-state"] },
		);
		return renderWithRouter(router);
	};

	it.each([
		"https://evil.example//evil.example",
		"//evil.example",
		"/.//evil.example",
		MALICIOUS_JAVASCRIPT_URL,
		"/\\evil.example",
	])("sanitizes malicious redirect_url %s to /", async (maliciousUrl) => {
		const hrefSetter = setupLocationStub();
		vi.spyOn(API, "getOAuth2GitHubDevice").mockResolvedValue({
			user_code: "ABCD-1234",
			verification_uri: "https://github.com/login/device",
			device_code: "dev-code-1",
			interval: 1,
			expires_in: 600,
		});
		vi.spyOn(API, "getOAuth2GitHubDeviceFlowCallback").mockResolvedValue({
			redirect_url: maliciousUrl,
		});

		renderDevicePage();

		await waitFor(() => expect(hrefSetter).toHaveBeenCalledWith("/"));
		expect(hrefSetter).not.toHaveBeenCalledWith(maliciousUrl);
		expect(
			screen.getByRole("link", { name: "Continue to Coder" }),
		).toHaveAttribute("href", "/");
	});

	it("preserves safe same-origin relative redirect_url", async () => {
		const hrefSetter = setupLocationStub();
		vi.spyOn(API, "getOAuth2GitHubDevice").mockResolvedValue({
			user_code: "ABCD-1234",
			verification_uri: "https://github.com/login/device",
			device_code: "dev-code-1",
			interval: 1,
			expires_in: 600,
		});
		vi.spyOn(API, "getOAuth2GitHubDeviceFlowCallback").mockResolvedValue({
			redirect_url: "/workspaces?filter=user:me",
		});

		renderDevicePage();

		await waitFor(() =>
			expect(hrefSetter).toHaveBeenCalledWith("/workspaces?filter=user:me"),
		);
		expect(
			screen.getByRole("link", { name: "Continue to Coder" }),
		).toHaveAttribute("href", "/workspaces?filter=user:me");
	});
});
