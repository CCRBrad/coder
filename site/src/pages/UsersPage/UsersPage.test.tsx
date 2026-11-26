import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "#/api/typesGenerated";
import { permissionChecks } from "#/modules/permissions";
import { MockUserMember, MockUserOwner } from "#/testHelpers/entities";
import { render, renderWithAuth } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import UsersPage from "./UsersPage";
import { UsersTable } from "./UsersTable";

const oidcUser: User = {
	...MockUserMember,
	id: "oidc-user-1",
	username: "oidcuser",
	email: "oidcuser@coder.com",
	login_type: "oidc",
};

const setupUsersPageHandlers = (deploymentConfig: {
	config: {
		enable_terraform_debug_mode?: boolean;
		oidc?: { user_role_field: string };
	};
	options: [];
}) => {
	const permissions = Object.fromEntries(
		Object.keys(permissionChecks).map((key) => [key, true]),
	);

	server.use(
		http.post("/api/v2/authcheck", () => HttpResponse.json(permissions)),
		http.get("/api/v2/groups", () => HttpResponse.json([])),
		http.get("/api/v2/deployment/config", () =>
			HttpResponse.json(deploymentConfig),
		),
		http.get("/api/v2/users", () =>
			HttpResponse.json({
				users: [MockUserOwner, oidcUser],
				count: 2,
			}),
		),
	);
};

describe("UsersPage", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it("keeps Edit roles enabled for OIDC users when deploymentValues.config.oidc is undefined", async () => {
		const user = userEvent.setup();
		setupUsersPageHandlers({
			config: { enable_terraform_debug_mode: true },
			options: [],
		});

		renderWithAuth(<UsersPage />);

		const oidcRow = await screen.findByRole("row", {
			name: /oidcuser/i,
		});
		await user.click(
			within(oidcRow).getByRole("button", { name: /open menu/i }),
		);

		const editRolesItem = await screen.findByRole("menuitem", {
			name: "Edit roles",
		});
		expect(editRolesItem).not.toHaveAttribute("aria-disabled", "true");
	});

	it("disables Edit roles for OIDC users when OIDC user_role_field is configured", async () => {
		const user = userEvent.setup();
		setupUsersPageHandlers({
			config: {
				oidc: {
					user_role_field: "roles",
				},
			},
			options: [],
		});

		renderWithAuth(<UsersPage />);

		const oidcRow = await screen.findByRole("row", {
			name: /oidcuser/i,
		});
		await user.click(
			within(oidcRow).getByRole("button", { name: /open menu/i }),
		);

		const editRolesItem = await screen.findByRole("menuitem", {
			name: "Edit roles",
		});
		expect(editRolesItem).toHaveAttribute("aria-disabled", "true");
	});
});

describe("UsersTable", () => {
	it("matches header and cell counts when canEditUsers is true", () => {
		render(
			<UsersTable
				isLoading={false}
				users={[oidcUser]}
				groupsByUserId={new Map()}
				me={MockUserOwner.id}
				canEditUsers
				onAction={vi.fn()}
			/>,
		);

		const headers = screen.getAllByRole("columnheader");
		expect(headers).toHaveLength(5);

		const dataRow = screen.getByRole("row", { name: /oidcuser/i });
		const rowHeaderCount = within(dataRow).getAllByRole("rowheader").length;
		const cellCount = within(dataRow).getAllByRole("cell").length;
		expect(rowHeaderCount + cellCount).toBe(5);
	});

	it("matches header and cell counts when canEditUsers is false", () => {
		render(
			<UsersTable
				isLoading={false}
				users={[oidcUser]}
				groupsByUserId={new Map()}
				me={MockUserOwner.id}
				canEditUsers={false}
				onAction={vi.fn()}
			/>,
		);

		const headers = screen.getAllByRole("columnheader");
		expect(headers).toHaveLength(4);

		const dataRow = screen.getByRole("row", { name: /oidcuser/i });
		const rowHeaderCount = within(dataRow).getAllByRole("rowheader").length;
		const cellCount = within(dataRow).getAllByRole("cell").length;
		expect(rowHeaderCount + cellCount).toBe(4);
	});
});
