import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AssignableRoles } from "#/api/typesGenerated";
import { MockOrganization } from "#/testHelpers/entities";
import { render } from "#/testHelpers/renderHelpers";
import { CreateEditRolePageView } from "./CreateEditRolePageView";

const baseRoleWithNegatedPermission: AssignableRoles = {
	name: "custom-negated-role",
	display_name: "Custom Negated Role",
	assignable: true,
	built_in: false,
	site_permissions: [],
	user_permissions: [],
	organization_id: MockOrganization.id,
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
	organization_member_permissions: [],
};

describe("CreateEditRolePageView", () => {
	it("does not check negated permissions and preserves negate: true when toggling other permissions", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn();

		render(
			<CreateEditRolePageView
				role={baseRoleWithNegatedPermission}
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

		expect(negatedCheckbox).not.toBeChecked();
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
				role={baseRoleWithNegatedPermission}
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
});
