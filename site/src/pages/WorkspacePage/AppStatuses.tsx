import capitalize from "lodash/capitalize";
import { ExternalLinkIcon, FileIcon, LayoutGridIcon } from "lucide-react";
import { useState } from "react";
import type {
	WorkspaceAppStatus as APIWorkspaceAppStatus,
	Workspace,
	WorkspaceAgent,
	WorkspaceApp,
} from "#/api/typesGenerated";
import { ChevronDownIcon } from "#/components/AnimatedIcons/ChevronDown";
import { Button } from "#/components/Button/Button";
import { ExternalImage } from "#/components/ExternalImage/ExternalImage";
import { SafeExternalLink } from "#/components/SafeExternalLink/SafeExternalLink";
import { ScrollArea } from "#/components/ScrollArea/ScrollArea";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/Tooltip/Tooltip";
import { AppStatusStateIcon } from "#/modules/apps/AppStatusStateIcon";
import { useAppLink } from "#/modules/apps/useAppLink";
import { parseSafeHttpUrl } from "#/utils/safeExternalUrl";
import { timeFrom } from "#/utils/time";
import { truncateURI } from "#/utils/uri";

type AppStatusesProps = {
	workspace: Workspace;
	agent: WorkspaceAgent;
	/** Optional reference date for calculating relative time. Defaults to Date.now(). Useful for Storybook. */
	referenceDate?: Date;
};

type StatusWithAppInfo = APIWorkspaceAppStatus & {
	app?: WorkspaceApp;
};

export const sortAppStatusesByRecency = (
	apps: readonly WorkspaceApp[],
): StatusWithAppInfo[] =>
	apps
		.flatMap((app) =>
			app.statuses.map((status) => ({
				...status,
				app,
			})),
		)
		.sort((a, b) => {
			const aTime = Date.parse(a.created_at);
			const bTime = Date.parse(b.created_at);
			const aValid = Number.isFinite(aTime);
			const bValid = Number.isFinite(bTime);
			if (aValid && bValid && aTime !== bTime) {
				return bTime - aTime;
			}
			if (aValid !== bValid) {
				return bValid ? 1 : -1;
			}
			return b.id.localeCompare(a.id);
		});

export const AppStatuses: React.FC<AppStatusesProps> = ({
	workspace,
	agent,
	referenceDate,
}) => {
	const [displayStatuses, setDisplayStatuses] = useState(false);
	const allStatuses = sortAppStatusesByRecency(agent.apps);

	if (allStatuses.length === 0) {
		return null;
	}

	const comparisonDate = referenceDate ?? new Date();
	const latestStatus = allStatuses[0];
	const otherStatuses = allStatuses.slice(1);
	const safeStatusUri = parseSafeHttpUrl(latestStatus.uri);
	const toggleLabel = displayStatuses ? "Hide statuses" : "Show statuses";

	return (
		<div className="flex flex-col border border-solid border-border rounded-lg">
			<div
				className={`
					flex items-center justify-between px-4 py-3 gap-6
					border-0 not-last:border-b border-solid border-border
				`}
			>
				<div className="flex flex-col overflow-hidden">
					<div className="text-sm font-medium text-content-primary flex items-center gap-2 ">
						<AppStatusStateIcon state={latestStatus.state} latest />
						<span className="block flex-1 whitespace-nowrap overflow-hidden text-ellipsis">
							{latestStatus.message || capitalize(latestStatus.state)}
						</span>
					</div>
					<time className="text-xs text-content-secondary first-letter:uppercase block pl-[26px]">
						{timeFrom(new Date(latestStatus.created_at), comparisonDate)}
					</time>
				</div>

				<div className="flex items-center gap-2">
					{latestStatus.app && (
						<AppLink
							app={latestStatus.app}
							agent={agent}
							workspace={workspace}
						/>
					)}

					{latestStatus.uri &&
						(latestStatus.uri.startsWith("file://") ? (
							<Tooltip>
								<TooltipTrigger>
									<span className="flex items-center gap-1">
										<FileIcon className="size-icon-xs" />
										{truncateURI(latestStatus.uri)}
									</span>
								</TooltipTrigger>
								<TooltipContent>
									This file is located in your workspace
								</TooltipContent>
							</Tooltip>
						) : safeStatusUri ? (
							<Button asChild variant="outline" size="sm">
								<SafeExternalLink href={safeStatusUri}>
									<ExternalLinkIcon />
									{truncateURI(latestStatus.uri)}
								</SafeExternalLink>
							</Button>
						) : (
							<span className="text-xs text-content-secondary">
								{truncateURI(latestStatus.uri)}
							</span>
						))}

					<Tooltip>
						<TooltipTrigger asChild>
							<Button
								disabled={otherStatuses.length === 0}
								size="icon"
								variant="subtle"
								aria-label={toggleLabel}
								aria-expanded={displayStatuses}
								onClick={() => {
									setDisplayStatuses((display) => !display);
								}}
							>
								<ChevronDownIcon />
							</Button>
						</TooltipTrigger>
						<TooltipContent>{toggleLabel}</TooltipContent>
					</Tooltip>
				</div>
			</div>

			{displayStatuses && (
				<ScrollArea className="h-[200px]">
					{otherStatuses.map((status) => {
						const statusTime = new Date(status.created_at);
						const formattedTimestamp = timeFrom(statusTime, comparisonDate);

						return (
							<div
								key={status.id}
								className={`
							flex items-center justify-between px-4 py-3
							border-0 not-last:border-b border-solid border-border
						`}
							>
								<div className="flex items-center justify-between w-full text-content-secondary">
									<span className="text-xs flex items-center gap-2">
										<AppStatusStateIcon
											state={status.state}
											latest={false}
											className="size-icon-xs w-[18px]"
										/>
										{status.message || capitalize(status.state)}
									</span>
									<span className="text-2xs text-content-secondary first-letter:uppercase block pl-[26px]">
										{formattedTimestamp}
									</span>
								</div>
							</div>
						);
					})}
				</ScrollArea>
			)}
		</div>
	);
};

type AppLinkProps = {
	app: WorkspaceApp;
	agent: WorkspaceAgent;
	workspace: Workspace;
};

const AppLink: React.FC<AppLinkProps> = ({ app, agent, workspace }) => {
	const link = useAppLink(app, { agent, workspace });

	return (
		<Button asChild variant="outline" size="sm">
			<a
				href={link.href}
				onClick={link.onClick}
				target="_blank"
				rel="noopener noreferrer"
			>
				{app.icon ? <ExternalImage src={app.icon} /> : <LayoutGridIcon />}
				{link.label}
			</a>
		</Button>
	);
};
