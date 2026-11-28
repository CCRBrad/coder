import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	type CreateUserSecretRequest,
	type ImportUserSecretsRequest,
	MaxSecretsFileBytes,
	type UpdateUserSecretRequest,
	type UserSecret,
} from "#/api/typesGenerated";
import { createDeferred } from "#/testHelpers/deferred";
import {
	MockDisabledFileOnlyUserSecret,
	MockImportedUserSecrets,
	MockUserSecrets,
	mockApiError,
} from "#/testHelpers/entities";
import { render } from "#/testHelpers/renderHelpers";
import { SecretsPageView } from "./SecretsPageView";

const mockVisibleSecrets = MockUserSecrets.slice(0, 4);
const TEST_SECRET_VALUE = "test-value";

const findVisibleSecretByName = (name: string): UserSecret => {
	const secret = mockVisibleSecrets.find((item) => item.name === name);
	if (!secret) {
		throw new Error(`Expected visible secret named ${name}`);
	}
	return secret;
};

const createSecretFromRequest = (
	request: CreateUserSecretRequest,
): UserSecret => ({
	id: `created-${request.name}`,
	name: request.name,
	description: request.description ?? "",
	env_name: request.env_name ?? "",
	file_path: request.file_path ?? "",
	enabled: request.enabled ?? true,
	created_at: "2026-05-04T00:00:00Z",
	updated_at: "2026-05-04T00:00:00Z",
});

type SecretsPageViewOverrides = Partial<
	React.ComponentProps<typeof SecretsPageView>
>;

const renderSecretsPageView = (overrides: SecretsPageViewOverrides = {}) => {
	const onCreateSecret = vi.fn(async (request: CreateUserSecretRequest) =>
		createSecretFromRequest(request),
	);
	const onUpdateSecret = vi.fn(
		async (name: string, _request: UpdateUserSecretRequest) =>
			findVisibleSecretByName(name),
	);
	const onImportSecrets = vi.fn(
		async (_request: ImportUserSecretsRequest) => MockImportedUserSecrets,
	);
	const onDeleteSecret = vi.fn(async (_secret: UserSecret) => {});
	const onToggleSecretEnabled = vi.fn(
		async (_secret: UserSecret, _enabled: boolean) => {},
	);

	render(
		<SecretsPageView
			secrets={mockVisibleSecrets}
			filePathEnabled
			isLoading={false}
			hasLoaded
			isCreating={false}
			isUpdating={false}
			isDeleting={false}
			onCreateSecret={onCreateSecret}
			onUpdateSecret={onUpdateSecret}
			onImportSecrets={onImportSecrets}
			onDeleteSecret={onDeleteSecret}
			onToggleSecretEnabled={onToggleSecretEnabled}
			{...overrides}
		/>,
	);

	return {
		onCreateSecret,
		onUpdateSecret,
		onImportSecrets,
		onDeleteSecret,
		onToggleSecretEnabled,
	};
};

const openEditSecretDialog = async (
	user: ReturnType<typeof userEvent.setup>,
	secretName: string,
) => {
	await user.click(
		screen.getByRole("button", {
			name: `Open secret actions for ${secretName}`,
		}),
	);
	await user.click(
		await screen.findByRole("menuitem", { name: "Edit secret" }),
	);
	return screen.findByRole("dialog");
};

const openDeleteSecretDialog = async (
	user: ReturnType<typeof userEvent.setup>,
	secretName: string,
) => {
	await user.click(
		screen.getByRole("button", {
			name: `Open secret actions for ${secretName}`,
		}),
	);
	await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
	await screen.findByRole("dialog");
};

describe("SecretsPageView", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("submits create secret payload when required fields are provided", async () => {
		const user = userEvent.setup();
		const { onCreateSecret } = renderSecretsPageView();

		await user.click(screen.getByRole("button", { name: "Add secret" }));
		await screen.findByRole("dialog");

		await user.click(screen.getByLabelText("Name"));
		await user.paste("example-secret");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(onCreateSecret).not.toHaveBeenCalled();

		await user.click(screen.getByLabelText("Environment variable"));
		await user.paste("EXAMPLE_SECRET");
		await user.click(screen.getByLabelText("File path"));
		await user.paste("~/secrets/example");
		await user.click(screen.getByLabelText("Value"));
		await user.paste(TEST_SECRET_VALUE);
		await user.click(screen.getByLabelText("Description"));
		await user.paste("Example secret");
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => expect(onCreateSecret).toHaveBeenCalledTimes(1));
		expect(onCreateSecret).toHaveBeenCalledWith({
			name: "example-secret",
			env_name: "EXAMPLE_SECRET",
			file_path: "~/secrets/example",
			value: TEST_SECRET_VALUE,
			description: "Example secret",
		});
	});

	it("retains form values on create validation error so the user can fix and resubmit", async () => {
		const user = userEvent.setup();
		const onCreateSecret = vi
			.fn<(request: CreateUserSecretRequest) => Promise<UserSecret>>()
			.mockRejectedValueOnce(
				mockApiError({
					message: "Validation failed.",
					validations: [
						{
							field: "env_name",
							detail: "Variable already in use. Edit existing variable.",
						},
					],
				}),
			)
			.mockImplementationOnce(async (request) =>
				createSecretFromRequest(request),
			);

		renderSecretsPageView({ onCreateSecret });

		await user.click(screen.getByRole("button", { name: "Add secret" }));
		await screen.findByRole("dialog");

		await user.click(screen.getByLabelText("Name"));
		await user.paste("duplicate-env");
		await user.click(screen.getByLabelText("Environment variable"));
		await user.paste("SERVICE_API_KEY");
		await user.click(screen.getByLabelText("Value"));
		await user.paste(TEST_SECRET_VALUE);
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => expect(onCreateSecret).toHaveBeenCalledTimes(1));

		await user.clear(screen.getByLabelText("Environment variable"));
		await user.paste("UNIQUE_API_KEY");
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => expect(onCreateSecret).toHaveBeenCalledTimes(2));
		expect(onCreateSecret).toHaveBeenLastCalledWith({
			name: "duplicate-env",
			env_name: "UNIQUE_API_KEY",
			value: TEST_SECRET_VALUE,
		});
	});

	it("requires env_name when file path delivery is disabled", async () => {
		const user = userEvent.setup();
		const { onCreateSecret } = renderSecretsPageView({
			filePathEnabled: false,
		});

		await user.click(screen.getByRole("button", { name: "Add secret" }));
		await screen.findByRole("dialog");

		await user.click(screen.getByLabelText("Name"));
		await user.paste("example-secret");
		await user.click(screen.getByLabelText("Value"));
		await user.paste(TEST_SECRET_VALUE);
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(onCreateSecret).not.toHaveBeenCalled();

		await user.click(screen.getByLabelText("Environment variable"));
		await user.paste("EXAMPLE_SECRET");
		await user.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => expect(onCreateSecret).toHaveBeenCalledTimes(1));
		expect(onCreateSecret).toHaveBeenCalledWith({
			name: "example-secret",
			env_name: "EXAMPLE_SECRET",
			value: TEST_SECRET_VALUE,
		});
	});

	it("submits only changed fields when editing a secret", async () => {
		const user = userEvent.setup();
		const secret = findVisibleSecretByName("SERVICE_API_KEY");
		const { onUpdateSecret } = renderSecretsPageView();

		await openEditSecretDialog(user, secret.name);

		await user.clear(screen.getByLabelText("Description"));
		await user.paste("Updated example description");
		await user.click(screen.getByRole("button", { name: "Update" }));

		await waitFor(() => expect(onUpdateSecret).toHaveBeenCalledTimes(1));
		expect(onUpdateSecret).toHaveBeenCalledWith(secret.name, {
			description: "Updated example description",
		});
	});

	it("clears and restores the saved secret value before submitting an update", async () => {
		const user = userEvent.setup();
		const secret = findVisibleSecretByName("SERVICE_API_KEY");
		const { onUpdateSecret } = renderSecretsPageView();

		await openEditSecretDialog(user, secret.name);

		await user.click(screen.getByRole("button", { name: "Clear" }));
		await user.click(screen.getByRole("button", { name: "Undo" }));
		await user.click(screen.getByRole("button", { name: "Update" }));
		expect(onUpdateSecret).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Clear" }));
		await user.click(screen.getByRole("button", { name: "Update" }));

		await waitFor(() => expect(onUpdateSecret).toHaveBeenCalledTimes(1));
		expect(onUpdateSecret).toHaveBeenCalledWith(secret.name, { value: "" });
	});

	it("removes a blocked file path and disables a file-only secret when file path delivery is disabled", async () => {
		const user = userEvent.setup();
		const fileOnlySecret = findVisibleSecretByName("config-json");
		const { onUpdateSecret } = renderSecretsPageView({
			filePathEnabled: false,
		});

		await openEditSecretDialog(user, fileOnlySecret.name);

		await user.click(screen.getByRole("button", { name: "Remove file path" }));
		await user.click(screen.getByRole("button", { name: "Keep file path" }));
		await user.click(screen.getByRole("button", { name: "Update" }));
		expect(onUpdateSecret).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Remove file path" }));
		await user.click(screen.getByRole("button", { name: "Update" }));

		await waitFor(() => expect(onUpdateSecret).toHaveBeenCalledTimes(1));
		expect(onUpdateSecret).toHaveBeenCalledWith(fileOnlySecret.name, {
			file_path: "",
			enabled: false,
		});
	});

	it("keeps edit inputs on update failure and retries successfully", async () => {
		const user = userEvent.setup();
		const secret = findVisibleSecretByName("SERVICE_API_KEY");
		const onUpdateSecret = vi
			.fn<
				(name: string, request: UpdateUserSecretRequest) => Promise<UserSecret>
			>()
			.mockRejectedValueOnce(
				mockApiError({ message: "Failed to update secret." }),
			)
			.mockResolvedValueOnce(secret);

		renderSecretsPageView({ onUpdateSecret });

		await openEditSecretDialog(user, secret.name);

		await user.clear(screen.getByLabelText("Description"));
		await user.paste("Retried description");
		await user.click(screen.getByLabelText("Value"));
		await user.paste(TEST_SECRET_VALUE);
		await user.click(screen.getByRole("button", { name: "Update" }));

		await waitFor(() => expect(onUpdateSecret).toHaveBeenCalledTimes(1));
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Update" })).toBeEnabled(),
		);

		await user.click(screen.getByRole("button", { name: "Update" }));
		await waitFor(() => expect(onUpdateSecret).toHaveBeenCalledTimes(2));
		expect(onUpdateSecret).toHaveBeenLastCalledWith(secret.name, {
			description: "Retried description",
			value: TEST_SECRET_VALUE,
		});
	});

	it("restores trigger focus when canceling the edit secret dialog", async () => {
		const user = userEvent.setup();
		const secret = findVisibleSecretByName("SERVICE_API_KEY");
		const { onUpdateSecret } = renderSecretsPageView();

		const trigger = screen.getByRole("button", {
			name: `Open secret actions for ${secret.name}`,
		});
		await openEditSecretDialog(user, secret.name);
		await user.click(screen.getByRole("button", { name: "Cancel" }));

		expect(onUpdateSecret).not.toHaveBeenCalled();
		await waitFor(() => expect(trigger).toHaveFocus());
	});

	it("deletes a secret on confirmation and skips deletion on cancel", async () => {
		const user = userEvent.setup();
		const secret = findVisibleSecretByName("SERVICE_API_KEY");
		const { onDeleteSecret } = renderSecretsPageView();

		await openDeleteSecretDialog(user, secret.name);
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onDeleteSecret).not.toHaveBeenCalled();

		await openDeleteSecretDialog(user, secret.name);
		await user.click(screen.getByRole("button", { name: "Delete" }));

		await waitFor(() => expect(onDeleteSecret).toHaveBeenCalledTimes(1));
		expect(onDeleteSecret).toHaveBeenCalledWith(secret);
	});

	it("imports secrets from a valid file and rejects unsupported or oversized files", async () => {
		const user = userEvent.setup({ applyAccept: false });
		const { onImportSecrets } = renderSecretsPageView();

		await user.click(screen.getByRole("button", { name: "Add secret" }));
		await screen.findByRole("dialog");

		await user.upload(
			screen.getByTestId("file-upload"),
			new File(["not a secret"], "bad.txt", { type: "text/plain" }),
		);
		await user.click(
			await screen.findByRole("button", { name: "Remove file" }),
		);
		expect(onImportSecrets).not.toHaveBeenCalled();

		await user.upload(
			screen.getByTestId("file-upload"),
			new File([new Uint8Array(MaxSecretsFileBytes + 1)], "too-large.env"),
		);
		await user.click(
			await screen.findByRole("button", { name: "Remove file" }),
		);
		expect(onImportSecrets).not.toHaveBeenCalled();

		await user.upload(
			screen.getByTestId("file-upload"),
			new File(["A=1\nB=2"], "secrets.ENV", { type: "text/plain" }),
		);

		await waitFor(() => expect(onImportSecrets).toHaveBeenCalledTimes(1));
		expect(onImportSecrets).toHaveBeenCalledWith({
			format: "env",
			content: "A=1\nB=2",
		});
	});

	it("ignores duplicate uploads while an import is pending", async () => {
		const user = userEvent.setup({ applyAccept: false });
		const deferred = createDeferred<UserSecret[]>();
		const onImportSecrets = vi.fn(() => deferred.promise);
		renderSecretsPageView({ onImportSecrets });

		await user.click(screen.getByRole("button", { name: "Add secret" }));
		await screen.findByRole("dialog");

		const input = screen.getByTestId("file-upload");
		await user.upload(input, new File(["A=1"], "secrets.env"));
		await waitFor(() => expect(onImportSecrets).toHaveBeenCalledTimes(1));

		await user.upload(input, new File(["B=2"], "second.env"));
		expect(onImportSecrets).toHaveBeenCalledTimes(1);

		await act(async () => {
			deferred.resolve(MockImportedUserSecrets);
			await deferred.promise;
		});
	});

	it("skips import when reading the selected file fails", async () => {
		const user = userEvent.setup({ applyAccept: false });
		vi.spyOn(FileReader.prototype, "readAsText").mockImplementation(function (
			this: FileReader,
		) {
			this.dispatchEvent(new ProgressEvent("error"));
		});
		const { onImportSecrets } = renderSecretsPageView();

		await user.click(screen.getByRole("button", { name: "Add secret" }));
		await screen.findByRole("dialog");
		await user.upload(
			screen.getByTestId("file-upload"),
			new File(["A=1"], "secrets.env"),
		);

		await screen.findByRole("button", { name: "Remove file" });
		expect(onImportSecrets).not.toHaveBeenCalled();
	});

	it("toggles enabled secrets and blocks toggling targetless secrets", async () => {
		const user = userEvent.setup();
		const enabledSecret = findVisibleSecretByName("EXAMPLE_TOKEN");
		const targetlessSecret = findVisibleSecretByName("SERVICE_PASSWORD");
		const { onToggleSecretEnabled } = renderSecretsPageView({
			secrets: [...mockVisibleSecrets, MockDisabledFileOnlyUserSecret],
			filePathEnabled: false,
		});

		await user.click(
			screen.getByRole("switch", {
				name: `Toggle secret ${enabledSecret.name}`,
			}),
		);

		await waitFor(() => expect(onToggleSecretEnabled).toHaveBeenCalledTimes(1));
		expect(onToggleSecretEnabled).toHaveBeenCalledWith(enabledSecret, false);

		await user.click(
			screen.getByRole("switch", {
				name: `Toggle secret ${targetlessSecret.name}`,
			}),
		);
		await user.click(
			screen.getByRole("switch", {
				name: `Toggle secret ${MockDisabledFileOnlyUserSecret.name}`,
			}),
		);
		expect(onToggleSecretEnabled).toHaveBeenCalledTimes(1);
	});

	it("masks secret values by default and toggles visibility in the Add secret dialog", async () => {
		const user = userEvent.setup();
		renderSecretsPageView();

		await user.click(screen.getByRole("button", { name: "Add secret" }));
		await screen.findByRole("dialog");

		const valueInput = screen.getByLabelText("Value");
		expect(valueInput).toHaveAttribute("type", "password");

		await user.click(valueInput);
		await user.paste(TEST_SECRET_VALUE);

		await user.click(screen.getByRole("button", { name: "Show secret value" }));
		expect(valueInput).toHaveAttribute("type", "text");

		await user.click(screen.getByRole("button", { name: "Hide secret value" }));
		expect(valueInput).toHaveAttribute("type", "password");
	});

	it("resets secret masking and clear state when the Edit secret dialog is canceled and reopened", async () => {
		const user = userEvent.setup();
		const secret = findVisibleSecretByName("SERVICE_API_KEY");
		renderSecretsPageView();

		await openEditSecretDialog(user, secret.name);
		expect(screen.getByLabelText("Value")).toHaveAttribute("type", "password");
		expect(
			screen.queryByRole("button", { name: "Show secret value" }),
		).toBeNull();

		await user.click(screen.getByLabelText("Value"));
		await user.paste(TEST_SECRET_VALUE);
		await user.click(screen.getByRole("button", { name: "Show secret value" }));
		expect(screen.getByLabelText("Value")).toHaveAttribute("type", "text");

		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await openEditSecretDialog(user, secret.name);

		expect(screen.getByLabelText("Value")).toHaveAttribute("type", "password");
		expect(
			screen.queryByRole("button", { name: "Show secret value" }),
		).toBeNull();

		await user.click(screen.getByRole("button", { name: "Clear" }));
		expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
		await user.click(screen.getByRole("button", { name: "Cancel" }));

		await openEditSecretDialog(user, secret.name);
		expect(screen.getByRole("button", { name: "Clear" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Update" })).toBeDisabled();
	});
});
