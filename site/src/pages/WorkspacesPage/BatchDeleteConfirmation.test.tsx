import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { MockWorkspace } from "#/testHelpers/entities";
import { renderComponent } from "#/testHelpers/renderHelpers";
import { BatchDeleteConfirmation } from "./BatchDeleteConfirmation";

function BatchDeleteHarness({ onConfirm }: { onConfirm: () => void }) {
	const [open, setOpen] = useState(true);
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				Open delete dialog
			</button>
			<BatchDeleteConfirmation
				checkedWorkspaces={[MockWorkspace]}
				open={open}
				isLoading={false}
				onClose={() => setOpen(false)}
				onConfirm={onConfirm}
			/>
		</>
	);
}

describe("BatchDeleteConfirmation", () => {
	it("resets stage back to consequences when closed and reopened", async () => {
		const user = userEvent.setup();
		const onConfirm = vi.fn();

		renderComponent(<BatchDeleteHarness onConfirm={onConfirm} />);

		await user.click(
			await screen.findByRole("button", { name: /Review selected workspaces/ }),
		);
		expect(
			screen.getByRole("button", { name: /Confirm 1 workspace/ }),
		).toBeEnabled();
		expect(onConfirm).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await user.click(
			screen.getByRole("button", { name: "Open delete dialog" }),
		);

		const stageOneButton = await screen.findByRole("button", {
			name: /Review selected workspaces/,
		});
		expect(
			screen.queryByRole("button", { name: /Confirm 1 workspace/ }),
		).toBeNull();

		await user.click(stageOneButton);
		expect(
			screen.getByRole("button", { name: /Confirm 1 workspace/ }),
		).toBeEnabled();
		expect(onConfirm).not.toHaveBeenCalled();
	});
});
