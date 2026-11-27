import { useQuery } from "react-query";
import { resources as resourcesQueryOptions } from "#/api/queries/templates";
import { ErrorAlert } from "#/components/Alert/ErrorAlert";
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

			{error ? (
				<ErrorAlert error={error} />
			) : (
				<TemplateResourcesPageView resources={resources} template={template} />
			)}
		</>
	);
};

export default TemplateResourcesPage;
