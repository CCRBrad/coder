import { cn } from "cn";
import { Slot } from "radix-ui";

export const Sidebar: React.FC<React.ComponentProps<"nav">> = ({
	children,
	className,
	...attrs
}) => {
	return (
		<nav
			className={cn(
				"w-64 shrink-0 border-solid border-0 border-r",
				"h-full py-2 overflow-y-auto",
				className,
			)}
			{...attrs}
		>
			{children}
		</nav>
	);
};

type SidebarItemProps = React.ComponentProps<"button"> & {
	active?: boolean;
	asChild?: boolean;
};

export const SidebarItem: React.FC<SidebarItemProps> = ({
	children,
	active,
	asChild = false,
	className,
	type,
	...attrs
}) => {
	const Comp = asChild ? Slot.Root : "button";

	return (
		<Comp
			type={asChild ? undefined : (type ?? "button")}
			className={cn(
				"block py-2.5 px-6 border-0 text-sm w-full text-left no-underline cursor-pointer",
				"hover:bg-surface-tertiary hover:text-content-primary",
				active
					? "text-content-primary pointer-events-none bg-surface-secondary"
					: "text-content-secondary pointer-events-auto bg-transparent",
				className,
			)}
			{...attrs}
		>
			{children}
		</Comp>
	);
};

export const SidebarCaption: React.FC<React.ComponentProps<"div">> = ({
	children,
	className,
	...attrs
}) => {
	return (
		<div
			className={cn(
				"text-[10px] uppercase font-medium text-content-secondary",
				"px-6 py-3 tracking-[0.5px]",
				className,
			)}
			{...attrs}
		>
			{children}
		</div>
	);
};
