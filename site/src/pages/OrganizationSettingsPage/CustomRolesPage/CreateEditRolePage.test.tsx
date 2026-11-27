import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AssignableRoles, RBACAction } from "#/api/typesGenerated";
import {
	MockOrganization,
	MockRoleWithOrgPermissions,
} from "#/testHelpers/entities";
import { render } from "#/testHelpers/renderHelpers";
import { CreateEditRolePageView } from "./CreateEditRolePageView";

const mockRoleWithNegatedPermission: AssignableRoles = {
	...MockRoleWithOrgPermissions,
	name: "custom-negated-role",
	display_name: "Custom Negated Role",
	organization_permissions: [
		{
			negate: true,
			resource_type: "workspace",
			action: "delete",
		},
		{
			negate: false,
			resource_type: "workspace",
			action: "read",
		},
	],
};

const wildcardAction = "*" as RBACAction;

describe("CreateEditRolePageView", () => {
	it("does not check negated permissions and preserves negate: true when toggling other permissions", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn();

		render(
			<CreateEditRolePageView
				role={mockRoleWithNegatedPermission}
				onSubmit={onSubmit}
				isLoading={false}
				organizationName={MockOrganization.name}
			/>,
		);

		const negatedCheckbox = screen.getByRole("checkbox", {
			name: "workspace:delete",
		});
		const grantedCheckbox = screen.getByRole("checkbox", {
			name: "workspace:read",
		});

		expect(negatedCheckbox).toBeDisabled();
		expect(negatedCheckbox).not.toBeChecked();
		expect(negatedCheckbox).toHaveAccessibleDescription("Denied");
		const negatedReasonTrigger = screen.getByRole("button", {
			name: "Why workspace:delete is disabled",
		});
		await user.click(negatedReasonTrigger);
		await waitFor(() =>
			expect(negatedReasonTrigger).toHaveAccessibleDescription(
				"This action is explicitly denied by this role.",
			),
		);
		expect(grantedCheckbox).toBeEnabled();
		expect(grantedCheckbox).toBeChecked();

		await user.click(screen.getByRole("checkbox", { name: "audit_log:read" }));
		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
		const submitted = onSubmit.mock.calls[0][0];
		expect(submitted.organization_permissions).toEqual(
			expect.arrayContaining([
				{
					negate: true,
					resource_type: "workspace",
					action: "delete",
				},
				{
					negate: false,
					resource_type: "workspace",
					action: "read",
				},
				{
					negate: false,
					resource_type: "audit_log",
					action: "read",
				},
			]),
		);
	});

	it("preserves negate: true permissions when toggling the parent resource checkbox", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn();

		render(
			<CreateEditRolePageView
				role={mockRoleWithNegatedPermission}
				onSubmit={onSubmit}
				isLoading={false}
				organizationName={MockOrganization.name}
			/>,
		);

		await user.click(screen.getByRole("checkbox", { name: "workspace" }));
		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
		const submitted = onSubmit.mock.calls[0][0];
		expect(submitted.organization_permissions).toEqual(
			expect.arrayContaining([
				{
					negate: true,
					resource_type: "workspace",
					action: "delete",
				},
			]),
		);
	});

	it("unchecks all non-negated actions when toggling parent checkbox on then off with negate: true present", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn();

		render(
			<CreateEditRolePageView
				role={{
					...mockRoleWithNegatedPermission,
					organization_permissions: [
						{
							negate: true,
							resource_type: "workspace",
							action: "delete",
						},
					],
				}}
				onSubmit={onSubmit}
				isLoading={false}
				organizationName={MockOrganization.name}
			/>,
		);

		const parentCheckbox = screen.getByRole("checkbox", { name: "workspace" });
		const readCheckbox = screen.getByRole("checkbox", {
			name: "workspace:read",
		});
		const deleteCheckbox = screen.getByRole("checkbox", {
			name: "workspace:delete",
		});

		expect(readCheckbox).not.toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();

		await user.click(parentCheckbox);
		expect(readCheckbox).toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();

		await user.click(parentCheckbox);
		expect(readCheckbox).not.toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();

		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
		const submitted = onSubmit.mock.calls[0][0];
		expect(submitted.organization_permissions).toEqual([
			{
				negate: true,
				resource_type: "workspace",
				action: "delete",
			},
		]);
	});

	it("clears all non-negated actions when toggling an indeterminate parent checkbox with negate: true present", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn();

		render(
			<CreateEditRolePageView
				role={mockRoleWithNegatedPermission}
				onSubmit={onSubmit}
				isLoading={false}
				organizationName={MockOrganization.name}
			/>,
		);

		const parentCheckbox = screen.getByRole("checkbox", { name: "workspace" });
		const readCheckbox = screen.getByRole("checkbox", {
			name: "workspace:read",
		});
		const createCheckbox = screen.getByRole("checkbox", {
			name: "workspace:create",
		});
		const deleteCheckbox = screen.getByRole("checkbox", {
			name: "workspace:delete",
		});

		expect(parentCheckbox).toBePartiallyChecked();
		expect(readCheckbox).toBeChecked();
		expect(createCheckbox).not.toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();

		await user.click(parentCheckbox);
		expect(parentCheckbox).toBeChecked();
		expect(createCheckbox).toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();

		await user.click(parentCheckbox);
		expect(parentCheckbox).not.toBeChecked();
		expect(readCheckbox).not.toBeChecked();
		expect(createCheckbox).not.toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();

		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
		const submitted = onSubmit.mock.calls[0][0];
		expect(submitted.organization_permissions).toEqual([
			{
				negate: true,
				resource_type: "workspace",
				action: "delete",
			},
		]);
	});

	it("disables and keeps parent checkbox unchecked when all actions on a resource are negated", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn();

		render(
			<CreateEditRolePageView
				role={{
					...mockRoleWithNegatedPermission,
					organization_permissions: [
						{
							negate: true,
							resource_type: "audit_log",
							action: wildcardAction,
						},
					],
				}}
				onSubmit={onSubmit}
				isLoading={false}
				organizationName={MockOrganization.name}
			/>,
		);

		const auditParentCheckbox = screen.getByRole("checkbox", {
			name: "audit_log",
		});
		const auditReadCheckbox = screen.getByRole("checkbox", {
			name: "audit_log:read",
		});

		expect(auditParentCheckbox).toBeDisabled();
		expect(auditReadCheckbox).toBeDisabled();
		expect(auditParentCheckbox).toHaveAccessibleDescription("Denied");
		expect(auditReadCheckbox).toHaveAccessibleDescription("Denied");
		const auditReasonTrigger = screen.getByRole("button", {
			name: "Why audit_log is disabled",
		});
		await user.click(auditReasonTrigger);
		await waitFor(() =>
			expect(auditReasonTrigger).toHaveAccessibleDescription(
				"All actions on this resource are explicitly denied by this role.",
			),
		);
		expect(auditParentCheckbox).not.toBeChecked();
		expect(auditReadCheckbox).not.toBeChecked();

		await user.click(auditParentCheckbox);
		await user.click(auditReadCheckbox);

		expect(auditParentCheckbox).not.toBeChecked();
		expect(auditReadCheckbox).not.toBeChecked();

		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
		const submitted = onSubmit.mock.calls[0][0];
		expect(submitted.organization_permissions).toEqual([
			{
				negate: true,
				resource_type: "audit_log",
				action: wildcardAction,
			},
		]);
	});

	it("keeps negated action unchecked and allows unchecking child action under wildcard action: '*'", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn();

		render(
			<CreateEditRolePageView
				role={{
					...mockRoleWithNegatedPermission,
					organization_permissions: [
						{
							negate: false,
							resource_type: "workspace",
							action: wildcardAction,
						},
						{
							negate: true,
							resource_type: "workspace",
							action: "delete",
						},
					],
				}}
				onSubmit={onSubmit}
				isLoading={false}
				organizationName={MockOrganization.name}
			/>,
		);

		const parentCheckbox = screen.getByRole("checkbox", { name: "workspace" });
		const deleteCheckbox = screen.getByRole("checkbox", {
			name: "workspace:delete",
		});
		const readCheckbox = screen.getByRole("checkbox", {
			name: "workspace:read",
		});
		const createCheckbox = screen.getByRole("checkbox", {
			name: "workspace:create",
		});

		expect(parentCheckbox).toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();
		expect(readCheckbox).toBeChecked();
		expect(createCheckbox).toBeChecked();

		await user.click(readCheckbox);
		expect(parentCheckbox).toBePartiallyChecked();
		expect(readCheckbox).not.toBeChecked();
		expect(createCheckbox).toBeChecked();
		expect(deleteCheckbox).not.toBeChecked();

		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
		const submitted = onSubmit.mock.calls[0][0];
		expect(submitted.organization_permissions).toEqual(
			expect.arrayContaining([
				{
					negate: true,
					resource_type: "workspace",
					action: "delete",
				},
				{
					negate: false,
					resource_type: "workspace",
					action: "create",
				},
			]),
		);
		expect(submitted.organization_permissions).not.toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					negate: false,
					resource_type: "workspace",
					action: "read",
				}),
			]),
		);
		expect(submitted.organization_permissions).not.toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					negate: false,
					resource_type: "workspace",
					action: wildcardAction,
				}),
			]),
		);
	});
});
