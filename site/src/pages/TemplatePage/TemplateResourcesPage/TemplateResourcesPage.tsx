import { useQuery } from "react-query";
import { resources as resourcesQueryOptions } from "#/api/queries/templates";
import { useTemplateLayoutContext } from "#/pages/TemplatePage/TemplateLayout";
import { getTemplatePageTitle } from "../utils";
import { TemplateResourcesPageView } from "./TemplateResourcesPageView";

const TemplateResourcesPage: React.FC = () => {
	const { template, activeVersion } = useTemplateLayoutContext();
	const { data: resources, error } = useQuery(
		resourcesQueryOptions(activeVersion.id),
	);

	return (
		<>
			<title>{getTemplatePageTitle("Template", template)}</title>

			<TemplateResourcesPageView
				resources={resources}
				template={template}
				error={error}
			/>
		</>
	);
};

export default TemplateResourcesPage;
