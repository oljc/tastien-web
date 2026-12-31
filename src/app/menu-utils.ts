import { matchPath } from "react-router";
import type { MenuNode } from "@/app/menu-types";
import { normalizeMenuPath } from "@/app/menus";
import { type AppModule, getModule } from "@/app/modules";

export type ResolvedRoute = {
	menu: MenuNode;
	module: AppModule;
};

type LeafIndex = {
	byPath: Map<string, MenuNode>;
	prefix: MenuNode[];
};

const leafIndexCache = new WeakMap<MenuNode[], LeafIndex>();

function forEachMenu(nodes: MenuNode[], visit: (node: MenuNode) => void): void {
	const stack = nodes.slice();
	while (stack.length > 0) {
		const node = stack.pop();
		if (!node) continue;
		visit(node);
		if (!node.children) continue;
		for (let i = node.children.length - 1; i >= 0; i--) {
			const child = node.children[i];
			if (child) stack.push(child);
		}
	}
}

const pathOf = (node: MenuNode) => normalizeMenuPath(node.path);

function getLeafIndex(nodes: MenuNode[]): LeafIndex {
	const cached = leafIndexCache.get(nodes);
	if (cached) return cached;

	const byPath = new Map<string, MenuNode>();
	const prefix: MenuNode[] = [];
	forEachMenu(nodes, (node) => {
		if (!node.component || !node.path) return;
		byPath.set(pathOf(node), node);
		prefix.push(node);
	});
	prefix.sort((left, right) => pathOf(right).length - pathOf(left).length);

	const index = { byPath, prefix };
	leafIndexCache.set(nodes, index);
	return index;
}

export function findPageMenu(nodes: MenuNode[], pathname: string): MenuNode | undefined {
	const { byPath, prefix } = getLeafIndex(nodes);
	const path = normalizeMenuPath(pathname);
	const exact = byPath.get(path);
	if (exact) return exact;
	return prefix.find((node) => {
		const menuPath = pathOf(node);
		if (menuPath.includes(":")) return Boolean(matchPath({ path: menuPath, end: true }, path));
		return false;
	});
}

/** pathname → 菜单节点 → 模块注册表；鉴权 / 渲染 / Tab / 权限共用。 */
export function resolveRoute(pathname: string, menus: MenuNode[]): ResolvedRoute | null {
	const menu = findPageMenu(menus, pathname);
	const module = menu ? getModule(menu.component) : undefined;
	if (!menu || !module) return null;
	return { menu, module };
}

export function firstVisiblePath(nodes: MenuNode[]): string | undefined {
	for (const node of nodes) {
		if (node.visible === false) continue;
		if (node.component && node.path) return node.path;
		const child = node.children && firstVisiblePath(node.children);
		if (child) return child;
	}
	return undefined;
}

export function visibleMenus(nodes: MenuNode[]): MenuNode[] {
	return nodes
		.filter((node) => node.visible !== false)
		.map((node) => (node.children ? { ...node, children: visibleMenus(node.children) } : node))
		.filter((node) => node.component || (node.children && node.children.length > 0));
}
