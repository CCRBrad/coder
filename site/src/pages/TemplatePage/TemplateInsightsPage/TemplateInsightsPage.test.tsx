import { screen } from "@testing-library/react";
import type {
	TemplateInsightsResponse,
	UserActivityInsightsResponse,
} from "#/api/typesGenerated";
import { MockUserOwner } from "#/testHelpers/entities";
import { render } from "#/testHelpers/renderHelpers";
import { TemplateInsightsPageView } from "./TemplateInsightsPage";

describe("TemplateInsightsPageView", () => {
	it("handles malformed or non-array list(string) parameter values and <60s activity without crashing", () => {
		const templateInsightsData: TemplateInsightsResponse = {
			interval_reports: [],
			report: {
				start_time: "2026-01-01T00:00:00Z",
				end_time: "2026-01-02T00:00:00Z",
				template_ids: ["test-template"],
				active_users: 1,
				usage_total_seconds: 30,
				apps_usage: [],
				parameters_usage: [
					{
						template_ids: ["test-template"],
						display_name: "Packages",
						name: "packages",
						type: "list(string)",
						description: "Extra packages",
						values: [
							{ value: "[invalid-json", count: 2 },
							{ value: "123", count: 1 },
							{ value: '["git","curl"]', count: 3 },
						],
					},
				],
			},
		};
		const userActivityData: UserActivityInsightsResponse = {
			report: {
				start_time: "2026-01-01T00:00:00Z",
				end_time: "2026-01-02T00:00:00Z",
				template_ids: ["test-template"],
				users: [
					{
						user_id: MockUserOwner.id,
						username: MockUserOwner.username,
						avatar_url: MockUserOwner.avatar_url ?? "",
						template_ids: ["test-template"],
						seconds: 30,
					},
				],
			},
		};

		render(
			<TemplateInsightsPageView
				controls={<div />}
				interval="day"
				templateInsights={{ data: templateInsightsData, error: undefined }}
				userLatency={{ data: undefined, error: new Error("unused") }}
				userActivity={{ data: userActivityData, error: undefined }}
			/>,
		);

		screen.getByText("30 seconds");
		screen.getByText("[invalid-json");
		screen.getByText("123");
		screen.getByText("git");
		screen.getByText("curl");
	});
});
