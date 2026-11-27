import { Navigate, useLocation } from "react-router";
import type { Template, WorkspaceResource } from "#/api/typesGenerated";
import { ErrorAlert } from "#/components/Alert/ErrorAlert";
import { Loader } from "#/components/Loader/Loader";
import { TemplateResourcesTable } from "#/modules/templates/TemplateResourcesTable/TemplateResourcesTable";

type TemplateResourcesPageViewProps = {
	resources?: WorkspaceResource[];
	template: Template;
	error?: unknown;
};

export const TemplateResourcesPageView: React.FC<
	TemplateResourcesPageViewProps
> = ({ resources, error }) => {
	const location = useLocation();

	if (location.hash === "#readme") {
		return <Navigate to="docs" replace />;
	}

	if (error && !resources) {
		return <ErrorAlert error={error} />;
	}

	if (!resources) {
		return <Loader />;
	}

	const getStartedResources = (resources: WorkspaceResource[]) => {
		return resources.filter(
			(resource) => resource.workspace_transition === "start",
		);
	};

	return (
		<>
			{error && <ErrorAlert error={error} className="mb-4" />}
			<TemplateResourcesTable resources={getStartedResources(resources)} />
		</>
	);
};
