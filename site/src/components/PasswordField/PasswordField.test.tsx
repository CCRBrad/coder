import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { QueryClientProvider } from "react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { API } from "#/api/api";
import { createTestQueryClient } from "#/testHelpers/renderHelpers";
import { PasswordField } from "./PasswordField";

const StatefulPasswordField: React.FC = () => {
	const [value, setValue] = useState("");
	return (
		<PasswordField
			label="Password"
			field={{
				id: "password",
				name: "password",
				value,
				error: false,
				onBlur: vi.fn(),
				onChange: (event) => setValue(event.currentTarget.value),
			}}
		/>
	);
};

describe("PasswordField", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("validates debounced passwords without storing plaintext passwords in React Query keys", async () => {
		const user = userEvent.setup();
		const queryClient = createTestQueryClient();
		const secret = "My$ecretP@ss99";
		const validateSpy = vi
			.spyOn(API, "validateUserPassword")
			.mockResolvedValue({ valid: true, details: "" });

		render(
			<QueryClientProvider client={queryClient}>
				<StatefulPasswordField />
			</QueryClientProvider>,
		);

		const input = screen.getByLabelText("Password");
		expect(input).toHaveAttribute("type", "password");

		await user.type(input, secret);

		await waitFor(() => expect(validateSpy).toHaveBeenCalledWith(secret));

		const cachedQueries = queryClient.getQueryCache().getAll();
		expect(cachedQueries.length).toBeGreaterThan(0);
		for (const query of cachedQueries) {
			expect(JSON.stringify(query.queryKey)).not.toContain(secret);
		}
	});

	it("surfaces validation errors from the API on the password input", async () => {
		const user = userEvent.setup();
		const queryClient = createTestQueryClient();
		vi.spyOn(API, "validateUserPassword").mockResolvedValue({
			valid: false,
			details: "Too weak",
		});

		render(
			<QueryClientProvider client={queryClient}>
				<StatefulPasswordField />
			</QueryClientProvider>,
		);

		const input = screen.getByLabelText("Password");
		await user.type(input, "weakpass");

		await waitFor(() => expect(input).toHaveAttribute("aria-invalid", "true"));
		expect(input).toHaveAccessibleDescription("Too weak");
	});
});
