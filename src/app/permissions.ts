import { useMemo } from "react";
import { useMe } from "@/session";
import type { MeMenu } from "@/types/session";
import type { MenuNode } from "./menu-types";
import { getModule } from "./modules";

const security: MenuNode = {
	id: "security",
	name: "个人安全",
	path: "/account/security",
	component: "security",
	visible: false,
};

function toMenus(input: readonly MeMenu[]): MenuNode[] {
	return input.flatMap((menu) => {
		const children = toMenus(menu.children);
		const component = menu.component ?? undefined;
		if (component ? !getModule(component) : children.length === 0) return [];
		return [
			{
				id: menu.id,
				name: menu.name,
				path: menu.path ?? "",
				...(component ? { component } : {}),
				...(menu.icon ? { icon: menu.icon } : {}),
				visible: menu.visible,
				children,
			},
		];
	});
}

export function buildMenus(menus: readonly MeMenu[]): MenuNode[] {
	return [security, ...toMenus(menus)];
}

export function useMenus(): MenuNode[] {
	const menus = useMe()?.menus;
	return useMemo(() => buildMenus(menus ?? []), [menus]);
}
