import { ConfigProvider, Menu, type MenuProps, theme } from "antd";
import { useLocation } from "react-router";
import type { MenuNode } from "@/app/menu-types";
import { Icon } from "@/components/Icon";
import { useMenuNavigation } from "../useMenuNavigation";
import styles from "./index.module.css";

function toItems(nodes: MenuNode[]): NonNullable<MenuProps["items"]> {
	return nodes.map((node) => {
		const children = node.children?.length ? toItems(node.children) : undefined;
		return {
			key: children ? node.id : node.path,
			icon: node.icon ? <Icon name={node.icon} /> : undefined,
			label: node.name,
			children,
		};
	});
}

function findOpenKeys(pathname: string, nodes: MenuNode[]): string[] | undefined {
	for (const node of nodes) {
		if (node.path === pathname) return [];
		if (!node.children?.length) continue;
		const keys = findOpenKeys(pathname, node.children);
		if (keys) return [node.id, ...keys];
	}
}

export function SideNav({ menus, collapsed }: { menus: MenuNode[]; collapsed: boolean }) {
	const openMenu = useMenuNavigation();
	const pathname = useLocation().pathname;
	const { token } = theme.useToken();
	const menuTheme = {
		components: {
			Menu: {
				itemBg: "transparent",
				subMenuItemBg: "transparent",
				subMenuItemBorderRadius: token.borderRadiusLG,
				itemMarginInline: collapsed ? token.marginXXS : token.marginXS,
				activeBarBorderWidth: 0,
				iconSize: token.fontSizeLG,
				collapsedIconSize: token.fontSizeLG,
				collapsedWidth: "100%",
				// 折叠子菜单挂在 body 下，使用 Ant 的悬浮和选中背景作为回退。
				itemHoverBg: "var(--shell-hover, var(--ant-color-fill-tertiary))",
				itemSelectedBg: "var(--shell-selected, var(--ant-color-primary-bg))",
				itemSelectedColor: "var(--ant-color-text)",
				subMenuItemSelectedColor: "var(--ant-color-text)",
			},
		},
	};

	return (
		<nav id="workspace-menu" className={styles.menuScroll} aria-label="侧栏导航">
			<ConfigProvider theme={menuTheme}>
				<Menu
					mode="inline"
					inlineCollapsed={collapsed}
					selectedKeys={[pathname]}
					defaultOpenKeys={findOpenKeys(pathname, menus) ?? []}
					items={toItems(menus)}
					onClick={({ key }) => openMenu(key)}
				/>
			</ConfigProvider>
		</nav>
	);
}
