import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, screen, spyOn, userEvent, waitFor, within } from "storybook/test";
import { MaxSecretsFileBytes, type UserSecret } from "#/api/typesGenerated";
import {
	MockDisabledFileOnlyUserSecret,
	MockImportedUserSecrets,
	MockUserSecrets,
	mockApiError,
} from "#/testHelpers/entities";
import { SecretsPageView } from "./SecretsPageView";

const visibleSecrets = MockUserSecrets.slice(0, 4);
const PLACEHOLDER_INPUT = "placeholder input";

const meta: Meta<typeof SecretsPageView> = {
	title: "pages/UserSettingsPage/SecretsPageView",
	component: SecretsPageView,
	args: {
		secrets: visibleSecrets,
		filePathEnabled: true,
		isLoading: false,
		hasLoaded: true,
		isCreating: false,
		isUpdating: false,
		isDeleting: false,
		onCreateSecret: fn(),
		onUpdateSecret: fn(),
		onImportSecrets: fn(),
		onDeleteSecret: fn(),
		onToggleSecretEnabled: fn(),
	},
};

export default meta;
type Story = StoryObj<typeof SecretsPageView>;

const uploadImportFile = async (canvasElement: HTMLElement, file: File) => {
	const user = userEvent.setup({ applyAccept: false });
	const canvas = within(canvasElement);
	await user.click(canvas.getByRole("button", { name: "Add secret" }));
	const dialog = within(await screen.findByRole("dialog"));
	await user.upload(dialog.getByTestId("file-upload"), file);
	return { user, dialog };
};

const findVisibleSecretByName = (name: string): UserSecret => {
	const secret = visibleSecrets.find((item) => item.name === name);
	if (!secret) {
		throw new Error(`No visible secret named ${name}`);
	}
	return secret;
};

const openEditDialog = async (
	canvasElement: HTMLElement,
	secretName: string,
) => {
	const user = userEvent.setup();
	const canvas = within(canvasElement);
	await user.click(
		canvas.getByRole("button", {
			name: `Open secret actions for ${secretName}`,
		}),
	);
	await user.click(
		await screen.findByRole("menuitem", { name: "Edit secret" }),
	);
	const dialog = within(await screen.findByRole("dialog"));
	return { user, dialog };
};

const defaultSecret = findVisibleSecretByName("SERVICE_API_KEY");
const fileOnlySecret = findVisibleSecretByName("config-json");
const dualTargetSecret = findVisibleSecretByName("EXAMPLE_TOKEN");
const filePathDisabledSecrets = [
	...visibleSecrets,
	MockDisabledFileOnlyUserSecret,
];

export const Loaded: Story = {};

export const Empty: Story = {
	args: {
		secrets: [],
	},
};

export const Loading: Story = {
	args: {
		secrets: [],
		isLoading: true,
		hasLoaded: false,
	},
};

export const ListLoadError: Story = {
	args: {
		secrets: [],
		hasLoaded: true,
		getSecretsError: mockApiError({
			message: "Failed to load secrets.",
		}),
	},
};

export const AddDialogOpened: Story = {
	// Opens the Add secret dialog so the screenshot captures the empty form.
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		await user.click(
			within(canvasElement).getByRole("button", { name: "Add secret" }),
		);
		await screen.findByRole("dialog");
	},
};

export const AddDialogDuplicateEnvValidationError: Story = {
	args: {
		onCreateSecret: async () => {
			throw mockApiError({
				message: "Validation failed.",
				validations: [
					{
						field: "env_name",
						detail: "Variable already in use. Edit existing variable.",
					},
				],
			});
		},
	},
	// Submits a duplicate env name so the screenshot captures field validation.
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		await user.click(
			within(canvasElement).getByRole("button", { name: "Add secret" }),
		);
		const dialog = within(await screen.findByRole("dialog"));
		await user.type(dialog.getByLabelText("Name"), "duplicate-env");
		await user.type(
			dialog.getByLabelText("Environment variable"),
			"SERVICE_API_KEY",
		);
		await user.type(dialog.getByLabelText("Value"), PLACEHOLDER_INPUT);
		await user.click(dialog.getByRole("button", { name: "Save" }));
		await dialog.findByText("Variable already in use. Edit existing variable.");
	},
};

export const AddSecretFormFilled: Story = {
	// Populates the required fields so the screenshot captures the enabled Save state.
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		await user.click(
			within(canvasElement).getByRole("button", { name: "Add secret" }),
		);
		const dialog = within(await screen.findByRole("dialog"));
		await user.type(dialog.getByLabelText("Name"), "example-secret");
		await user.type(
			dialog.getByLabelText("Environment variable"),
			"EXAMPLE_SECRET",
		);
		await user.type(dialog.getByLabelText("Value"), PLACEHOLDER_INPUT);
	},
};

export const EditDialogOpened: Story = {
	// Opens the Edit secret dialog for a dual-target secret.
	play: async ({ canvasElement }) => {
		await openEditDialog(canvasElement, dualTargetSecret.name);
	},
};

export const EditSecretClearValue: Story = {
	// Activates Clear so the screenshot captures the cleared-value confirmation state.
	play: async ({ canvasElement }) => {
		const { user, dialog } = await openEditDialog(
			canvasElement,
			defaultSecret.name,
		);
		await user.click(dialog.getByRole("button", { name: "Clear" }));
		await dialog.findByText("Saved value will be cleared when you update.");
	},
};

export const EditSecretMutationErrorDisplay: Story = {
	args: {
		onUpdateSecret: async () => {
			throw mockApiError({ message: "Failed to update secret." });
		},
	},
	// Submits a failing update so the screenshot captures the error alert in the dialog.
	play: async ({ canvasElement }) => {
		const { user, dialog } = await openEditDialog(
			canvasElement,
			defaultSecret.name,
		);
		const description = dialog.getByLabelText("Description");
		await user.clear(description);
		await user.type(description, "Updated example description");
		await user.type(dialog.getByLabelText("Value"), PLACEHOLDER_INPUT);
		await user.click(dialog.getByRole("button", { name: "Update" }));
		await dialog.findByText("Failed to update secret.");
	},
};

export const DeleteConfirmationOpened: Story = {
	// Opens the Delete secret confirmation dialog.
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		await user.click(
			within(canvasElement).getByRole("button", {
				name: `Open secret actions for ${defaultSecret.name}`,
			}),
		);
		await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
		await screen.findByRole("dialog");
	},
};

export const CreateMutationErrorDisplay: Story = {
	args: {
		onCreateSecret: async () => {
			throw mockApiError({
				message:
					"A secret with that name, environment variable, or file path already exists.",
			});
		},
	},
	// Submits a conflicting secret so the screenshot captures the form-level error.
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		await user.click(
			within(canvasElement).getByRole("button", { name: "Add secret" }),
		);
		const dialog = within(await screen.findByRole("dialog"));
		await user.type(dialog.getByLabelText("Name"), "conflict-secret");
		await user.type(dialog.getByLabelText("Value"), PLACEHOLDER_INPUT);
		await user.click(dialog.getByRole("button", { name: "Save" }));
		await dialog.findByText(
			"A secret with that name, environment variable, or file path already exists.",
		);
	},
};

export const ImportSecretsValidationError: Story = {
	args: {
		onImportSecrets: fn(async () => {
			throw mockApiError({
				message: "Validation failed.",
				validations: [
					{
						field: "secrets[1].value",
						detail: "Value is required.",
					},
				],
			});
		}),
	},
	// Uploads an invalid env file so the screenshot captures row-level import errors.
	play: async ({ canvasElement }) => {
		const { dialog } = await uploadImportFile(
			canvasElement,
			new File(["A=1\nB="], "secrets.env", { type: "text/plain" }),
		);
		await dialog.findByText("Value is required.");
	},
};

export const ImportSecretsUnsupportedFile: Story = {
	args: {
		onImportSecrets: fn(async () => MockImportedUserSecrets),
	},
	// Uploads an unsupported extension so the screenshot captures the file type error.
	play: async ({ canvasElement }) => {
		const { dialog } = await uploadImportFile(
			canvasElement,
			new File(["not a secret"], "bad.txt", { type: "text/plain" }),
		);
		await dialog.findByText(
			"Unsupported file type. Import a .env, .json, .yaml, or .yml file.",
		);
	},
};

export const ImportSecretsTooLarge: Story = {
	args: {
		onImportSecrets: fn(async () => MockImportedUserSecrets),
	},
	// Uploads an oversized file so the screenshot captures the size limit error.
	play: async ({ canvasElement }) => {
		const { dialog } = await uploadImportFile(
			canvasElement,
			new File([new Uint8Array(MaxSecretsFileBytes + 1)], "too-large.env"),
		);
		await dialog.findByText(
			"File is too large. Import a file of 1 MiB or smaller.",
		);
	},
};

export const ImportSecretsParseError: Story = {
	args: {
		onImportSecrets: fn(async () => {
			throw mockApiError({
				message: "Failed to parse secrets file.",
				detail: "Line 2 must contain KEY=VALUE.",
			});
		}),
	},
	// Uploads malformed content so the screenshot captures the parse error alert.
	play: async ({ canvasElement }) => {
		const { dialog } = await uploadImportFile(
			canvasElement,
			new File(["GOOD=1\nbad line"], "secrets.env"),
		);
		await dialog.findByText("Failed to parse secrets file.");
	},
};

export const ImportSecretsFileReadError: Story = {
	beforeEach: () => {
		const readAsText = spyOn(FileReader.prototype, "readAsText");
		readAsText.mockImplementation(function (this: FileReader) {
			this.dispatchEvent(new ProgressEvent("error"));
		});
		return () => readAsText.mockRestore();
	},
	// Triggers a FileReader error so the screenshot captures the read failure alert.
	play: async ({ canvasElement }) => {
		const { dialog } = await uploadImportFile(
			canvasElement,
			new File(["A=1"], "secrets.env"),
		);
		await dialog.findByText("Failed to read the selected file.");
	},
};

export const ImportSecretsPending: Story = {
	args: {
		onImportSecrets: fn(async () => new Promise<UserSecret[]>(() => {})),
	},
	// Holds the import promise open so the screenshot captures the uploading spinner.
	play: async ({ canvasElement }) => {
		const { dialog } = await uploadImportFile(
			canvasElement,
			new File(["A=1"], "secrets.env"),
		);
		await waitFor(() => {
			const input = dialog.getByTestId("file-upload");
			if (!(input instanceof HTMLInputElement) || !input.disabled) {
				throw new Error("Waiting for pending import state");
			}
		});
	},
};

export const FilePathDisabledStatus: Story = {
	args: {
		filePathEnabled: false,
		secrets: filePathDisabledSecrets,
	},
};

export const FilePathDisabledAddDialog: Story = {
	args: {
		filePathEnabled: false,
		secrets: filePathDisabledSecrets,
	},
	// Opens the Add secret dialog when file path delivery is disabled.
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		await user.click(
			within(canvasElement).getByRole("button", { name: "Add secret" }),
		);
		await screen.findByRole("dialog");
	},
};

export const FilePathDisabledCleanupDisablesSecret: Story = {
	args: {
		filePathEnabled: false,
	},
	// Marks the blocked file path for removal so the disable warning renders.
	play: async ({ canvasElement }) => {
		const { user, dialog } = await openEditDialog(
			canvasElement,
			fileOnlySecret.name,
		);
		await user.click(dialog.getByRole("button", { name: "Remove file path" }));
		await dialog.findByText(/which also disables this secret/);
	},
};

export const FilePathDisabledBlockedTooltip: Story = {
	args: {
		filePathEnabled: false,
		secrets: filePathDisabledSecrets,
	},
	// Hovers the disabled toggle so the screenshot captures the explanation tooltip.
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		const toggle = within(canvasElement).getByRole("switch", {
			name: `Toggle secret ${MockDisabledFileOnlyUserSecret.name}`,
		});
		await user.hover(toggle);
		await screen.findByRole("tooltip");
	},
};
