import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { API } from "#/api/api";
import type { OAuthConversionResponse } from "#/api/typesGenerated";
import {
	MockAuthMethodsAll,
	MockAuthMethodsPasswordOnly,
	mockApiError,
} from "#/testHelpers/entities";
import {
	renderWithAuth,
	waitForLoaderToBeRemoved,
} from "#/testHelpers/renderHelpers";
import SecurityPage from "./SecurityPage";
import * as SSO from "./SingleSignOnSection";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const renderPage = async () => {
	const utils = renderWithAuth(<SecurityPage />);
	await waitForLoaderToBeRemoved();
	return utils;
};

const newSecurityFormValues = {
	old_password: "password1",
	password: "password2",
	confirm_password: "password2",
};

const fillAndSubmitSecurityForm = () => {
	fireEvent.change(screen.getByLabelText("Old password"), {
		target: { value: newSecurityFormValues.old_password },
	});
	fireEvent.change(screen.getByLabelText("New password"), {
		target: { value: newSecurityFormValues.password },
	});
	fireEvent.change(screen.getByLabelText("Confirm password"), {
		target: { value: newSecurityFormValues.confirm_password },
	});
	fireEvent.click(screen.getByText("Update password"));
};

beforeEach(() => {
	vi.spyOn(API, "getAuthMethods").mockResolvedValue(MockAuthMethodsAll);
	vi.spyOn(API, "getUserLoginType").mockResolvedValue({
		login_type: "password",
	});
});

test("sets a page title that identifies the page", async () => {
	await renderPage();
	expect(document.title).toBe("Security - Settings - Coder");
});

test("update password successfully", async () => {
	vi.spyOn(API, "updateUserPassword").mockImplementationOnce((_userId, _data) =>
		Promise.resolve(undefined),
	);
	const { user } = await renderPage();
	fillAndSubmitSecurityForm();

	const successMessage = await screen.findByText("Updated password.");
	expect(successMessage).toBeDefined();
	expect(API.updateUserPassword).toBeCalledTimes(1);
	expect(API.updateUserPassword).toBeCalledWith(user.id, newSecurityFormValues);

	await waitFor(() => expect(location.pathname).toBe("/"));
});

test("update password with incorrect old password", async () => {
	vi.spyOn(API, "updateUserPassword").mockRejectedValueOnce(
		mockApiError({
			message: "Incorrect password.",
			validations: [{ detail: "Incorrect password.", field: "old_password" }],
		}),
	);

	const { user } = await renderPage();
	fillAndSubmitSecurityForm();

	const errorMessage = await screen.findAllByText("Incorrect password.");
	expect(errorMessage).toBeDefined();
	expect(errorMessage).toHaveLength(2);
	expect(API.updateUserPassword).toBeCalledTimes(1);
	expect(API.updateUserPassword).toBeCalledWith(user.id, newSecurityFormValues);
});

test("update password when submit returns an unknown error", async () => {
	vi.spyOn(API, "updateUserPassword").mockRejectedValueOnce({
		data: "unknown error",
	});

	const { user } = await renderPage();
	fillAndSubmitSecurityForm();

	const errorMessage = await screen.findByText("Something went wrong.");
	expect(errorMessage).toBeDefined();
	expect(API.updateUserPassword).toBeCalledTimes(1);
	expect(API.updateUserPassword).toBeCalledWith(user.id, newSecurityFormValues);
});

test("change login type to OIDC", async () => {
	const user = userEvent.setup();
	const { user: userData } = await renderPage();
	const convertToOAUTHSpy = vi.spyOn(API, "convertToOAUTH").mockResolvedValue({
		state_string: "some-state-string",
		expires_at: "2021-01-01T00:00:00Z",
		to_type: "oidc",
		user_id: userData.id,
	} as OAuthConversionResponse);

	vi.spyOn(SSO, "redirectToOIDCAuth").mockImplementation(() => {
		// Does a noop
		return "";
	});

	const ssoSection = screen.getByTestId("sso-section");
	const githubButton = within(ssoSection).getByText("GitHub", { exact: false });
	await user.click(githubButton);

	const confirmationDialog = await screen.findByTestId("dialog");
	const confirmPasswordField = within(confirmationDialog).getByLabelText(
		"Confirm your password",
	);
	await user.type(confirmPasswordField, "password123");
	const updateButton = within(confirmationDialog).getByText("Update");
	await user.click(updateButton);

	await waitFor(() => {
		expect(convertToOAUTHSpy).toHaveBeenCalledWith({
			password: "password123",
			to_type: "github",
		});
	});
});

test("URL-encodes oidc_merge_state when redirecting to OIDC auth", () => {
	const hrefSetter = vi.fn<(value: string) => void>();
	vi.stubGlobal("location", {
		get href() {
			return "";
		},
		set href(value: string) {
			hrefSetter(value);
		},
	});

	SSO.redirectToOIDCAuth("github", "state+1/2=3&extra=evil", "%2Fworkspaces");
	expect(hrefSetter).toHaveBeenLastCalledWith(
		"/api/v2/users/oauth2/github/callback?oidc_merge_state=state%2B1%2F2%3D3%26extra%3Devil&redirect=%2Fworkspaces",
	);

	SSO.redirectToOIDCAuth("oidc", "state with spaces/=", "%2F");
	expect(hrefSetter).toHaveBeenLastCalledWith(
		"/api/v2/users/oidc/callback?oidc_merge_state=state%20with%20spaces%2F%3D&redirect=%2F",
	);
});

test("clears the confirmation password when the SSO modal is closed and reopened", async () => {
	const user = userEvent.setup();
	await renderPage();

	const ssoSection = screen.getByTestId("sso-section");
	await user.click(within(ssoSection).getByRole("button", { name: /GitHub/i }));

	const firstDialog = await screen.findByRole("dialog");
	await user.type(
		within(firstDialog).getByLabelText("Confirm your password"),
		"secret-password",
	);
	await user.click(within(firstDialog).getByRole("button", { name: "Cancel" }));

	await user.click(within(ssoSection).getByRole("button", { name: /GitHub/i }));
	const reopenedDialog = await screen.findByRole("dialog");
	expect(
		within(reopenedDialog).getByLabelText("Confirm your password"),
	).toHaveValue("");
});

test("renders the empty SSO provider docs link with noopener noreferrer", async () => {
	vi.spyOn(API, "getAuthMethods").mockResolvedValue(
		MockAuthMethodsPasswordOnly,
	);
	await renderPage();

	const docsLink = screen.getByRole("link", {
		name: /Learn how to add a provider/i,
	});
	expect(docsLink).toHaveAttribute("target", "_blank");
	expect(docsLink).toHaveAttribute("rel", "noopener noreferrer");
});
