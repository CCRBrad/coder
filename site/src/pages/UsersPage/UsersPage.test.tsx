import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeploymentConfig, OIDCConfig, User } from "#/api/typesGenerated";
import { permissionChecks } from "#/modules/permissions";
import {
	MockDeploymentConfig,
	MockUserAdminRole,
	MockUserMember,
	MockUserOwner,
} from "#/testHelpers/entities";
import { renderWithAuth } from "#/testHelpers/renderHelpers";
import { server } from "#/testHelpers/server";
import UsersPage from "./UsersPage";

const mockOidcUser: User = {
	...MockUserMember,
	id: "oidc-user-1",
	username: "oidcuser",
	email: "oidcuser@example.com",
	login_type: "oidc",
};

const mockOidcConfig: OIDCConfig = {
	allow_signups: false,
	client_id: "",
	client_secret: "",
	client_key_file: "",
	client_cert_file: "",
	email_domain: "",
	issuer_url: "",
	scopes: "",
	ignore_email_verified: false,
	username_field: "",
	name_field: "",
	email_field: "",
	auth_url_params: {},
	ignore_user_info: false,
	source_user_info_from_access_token: false,
	organization_field: "",
	organization_mapping: {},
	organization_assign_default: false,
	group_auto_create: false,
	group_regex_filter: "",
	group_allow_list: "",
	groups_field: "",
	group_mapping: {},
	user_role_field: "",
	user_role_mapping: {},
	user_roles_default: "",
	sign_in_text: "",
	icon_url: "",
	signups_disabled_text: "",
	skip_issuer_checks: false,
	redirect_url: "",
	auto_repair_links: false,
	email_fallback: false,
	redirect_allowed_hosts: "",
};

const setupUsersPageHandlers = (deploymentConfig: DeploymentConfig) => {
	let rolesRequested = false;
	let deploymentConfigRequested = false;
	const permissions = Object.fromEntries(
		Object.keys(permissionChecks).map((key) => [key, true]),
	);

	server.use(
		http.post("/api/v2/authcheck", () => HttpResponse.json(permissions)),
		http.get("/api/v2/groups", () => HttpResponse.json([])),
		http.get("/api/v2/users/roles", () => {
			rolesRequested = true;
			return HttpResponse.json([MockUserAdminRole]);
		}),
		http.get("/api/v2/deployment/config", () => {
			deploymentConfigRequested = true;
			return HttpResponse.json(deploymentConfig);
		}),
		http.get("/api/v2/users", () =>
			HttpResponse.json({
				users: [MockUserOwner, mockOidcUser],
				count: 2,
			}),
		),
	);

	return {
		wasRolesRequested: () => rolesRequested,
		wasDeploymentConfigRequested: () => deploymentConfigRequested,
	};
};

describe("UsersPage", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it("opens Edit roles dialog for OIDC users when deploymentValues.config.oidc is undefined", async () => {
		const user = userEvent.setup();
		const { wasRolesRequested, wasDeploymentConfigRequested } =
			setupUsersPageHandlers({
				...MockDeploymentConfig,
				config: {
					...MockDeploymentConfig.config,
					enable_terraform_debug_mode: true,
				},
			});

		renderWithAuth(<UsersPage />);

		await waitFor(() => expect(wasDeploymentConfigRequested()).toBe(true));
		const oidcRow = await screen.findByRole("row", {
			name: /oidcuser/i,
		});
		await user.click(
			within(oidcRow).getByRole("button", { name: /open menu/i }),
		);

		const editRolesItem = await screen.findByRole("menuitem", {
			name: "Edit roles",
		});
		await user.click(editRolesItem);

		await waitFor(() => expect(wasRolesRequested()).toBe(true));
		await screen.findByRole("dialog", { name: "Edit roles" });
	});

	it("does not open Edit roles dialog for OIDC users when OIDC user_role_field is configured", async () => {
		const user = userEvent.setup();
		const { wasRolesRequested, wasDeploymentConfigRequested } =
			setupUsersPageHandlers({
				...MockDeploymentConfig,
				config: {
					...MockDeploymentConfig.config,
					oidc: {
						...mockOidcConfig,
						user_role_field: "roles",
					},
				},
			});

		renderWithAuth(<UsersPage />);

		await waitFor(() => expect(wasDeploymentConfigRequested()).toBe(true));
		const oidcRow = await screen.findByRole("row", {
			name: /oidcuser/i,
		});
		await user.click(
			within(oidcRow).getByRole("button", { name: /open menu/i }),
		);

		const editRolesItem = await screen.findByRole("menuitem", {
			name: "Edit roles",
		});
		// UserMoreActions attaches onClick rather than onSelect on DropdownMenuItem,
		// so Enter exercises Radix's disabled guard in jsdom where CSS pointer-events are absent.
		fireEvent.keyDown(editRolesItem, { key: "Enter" });

		expect(wasRolesRequested()).toBe(false);
		expect(screen.queryByRole("dialog")).toBeNull();
	});
});
