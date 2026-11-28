import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { User } from "#/api/typesGenerated";
import {
	MockUserMember,
	MockUserOwner,
	SuspendedMockUser,
} from "#/testHelpers/entities";
import { render } from "#/testHelpers/renderHelpers";
import { UserMoreActions } from "./UserMoreActions";

const passwordUser: User = {
	...MockUserMember,
	login_type: "password",
};

const oidcUser: User = {
	...MockUserMember,
	login_type: "oidc",
};

describe("UserMoreActions", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("invokes onAction when enabled items are clicked", async () => {
		const user = userEvent.setup();
		const onAction = vi.fn();

		render(
			<UserMoreActions
				user={passwordUser}
				me={MockUserOwner.id}
				onAction={onAction}
			/>,
		);

		await user.click(screen.getByRole("button", { name: /open menu/i }));
		await user.click(
			await screen.findByRole("menuitem", { name: "Edit roles" }),
		);
		expect(onAction).toHaveBeenLastCalledWith({
			type: "editRoles",
			user: passwordUser,
		});

		await user.click(screen.getByRole("button", { name: /open menu/i }));
		await user.click(
			await screen.findByRole("menuitem", { name: /Reset password/ }),
		);
		expect(onAction).toHaveBeenLastCalledWith({
			type: "resetPassword",
			user: passwordUser,
		});

		await user.click(screen.getByRole("button", { name: /open menu/i }));
		await user.click(await screen.findByRole("menuitem", { name: /Suspend/ }));
		expect(onAction).toHaveBeenLastCalledWith({
			type: "suspend",
			user: passwordUser,
		});

		await user.click(screen.getByRole("button", { name: /open menu/i }));
		await user.click(await screen.findByRole("menuitem", { name: /Delete/ }));
		expect(onAction).toHaveBeenLastCalledWith({
			type: "delete",
			user: passwordUser,
		});
	});

	it("invokes onAction for Activate on suspended users and supports keyboard Enter selection", async () => {
		const user = userEvent.setup();
		const onAction = vi.fn();

		render(
			<UserMoreActions
				user={SuspendedMockUser}
				me={MockUserOwner.id}
				onAction={onAction}
			/>,
		);

		await user.click(screen.getByRole("button", { name: /open menu/i }));
		const activateItem = await screen.findByRole("menuitem", {
			name: /Activate/,
		});
		activateItem.focus();
		await user.keyboard("{Enter}");

		expect(onAction).toHaveBeenCalledTimes(1);
		expect(onAction).toHaveBeenCalledWith({
			type: "activate",
			user: SuspendedMockUser,
		});
	});

	it("does not invoke onAction when disabled items are clicked or activated via keyboard", async () => {
		const user = userEvent.setup();
		const onAction = vi.fn();
		const selfOidcUser: User = {
			...oidcUser,
			id: MockUserOwner.id,
		};

		render(
			<UserMoreActions
				user={selfOidcUser}
				me={selfOidcUser.id}
				oidcRoleSyncEnabled
				onAction={onAction}
			/>,
		);

		await user.click(screen.getByRole("button", { name: /open menu/i }));
		const editRolesItem = await screen.findByRole("menuitem", {
			name: "Edit roles",
		});
		const resetPasswordItem = screen.getByRole("menuitem", {
			name: /Reset password/,
		});
		const deleteItem = screen.getByRole("menuitem", { name: /Delete/ });

		await user.click(editRolesItem);
		await user.click(resetPasswordItem);
		await user.click(deleteItem);

		editRolesItem.focus();
		await user.keyboard("{Enter}");
		await user.keyboard(" ");
		resetPasswordItem.focus();
		await user.keyboard("{Enter}");
		deleteItem.focus();
		await user.keyboard("{Enter}");

		expect(onAction).not.toHaveBeenCalled();
	});
});
