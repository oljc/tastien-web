import type { ComponentType } from "react";
import platformPages from "./platform-pages.json";

/** 当前应用可用页面的路由元信息。 */
export type AppModule = {
	component: string;
	/** 页面路由。 */
	path: string;
	/** 组件文件来源，仅用于展示。 */
	source: string;
	title: string;
	icon: string;
	permission?: string;
	keepAlive?: boolean;
	load: () => Promise<{ default: ComponentType }>;
};

const platformLoaders: Readonly<Record<string, AppModule["load"]>> = {
	organizations: () => import("@/features/platform/organizations"),
	menus: () => import("@/features/platform/menus"),
	dictionaries: () => import("@/features/platform/dictionaries"),
	logs: () => import("@/features/platform/logs"),
	stores: () => import("@/features/platform/stores"),
};

export const APP_MODULES: readonly AppModule[] = [
	...platformPages.map(({ key, name, path, icon, permission }) => {
		const load = platformLoaders[key];
		if (!load) throw new Error(`未注册前端页面 ${key}`);
		return { component: key, title: name, path, source: `@/features/platform/${key}`, icon, permission, load };
	}),
	{
		component: "security",
		path: "/account/security",
		source: "@/features/platform/security",
		title: "个人安全",
		icon: "SafetyOutlined",
		load: () => import("@/features/platform/security"),
	},
];

const MODULE_BY_COMPONENT = new Map(APP_MODULES.map((module) => [module.component, module]));

export function getModule(component: string | null | undefined): AppModule | undefined {
	if (!component) return undefined;
	return MODULE_BY_COMPONENT.get(component);
}
