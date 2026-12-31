import * as AntIcons from "@ant-design/icons";
import type { ComponentProps } from "react";

/**
 * Ant Design 图标全量目录。
 *
 * 这里用命名空间整包引入 `@ant-design/icons`，换取后端菜单图标可任意配置：
 * 目录、选择器、`<Icon name="..." />` 共用同一份注册表。图标库会单独进入构建产物，
 * 业务代码请不要再直接 `import { XxxOutlined } from "@ant-design/icons"`。
 */

export type IconComponent = typeof AntIcons.AimOutlined;
export type AntIconProps = Omit<ComponentProps<IconComponent>, "ref">;

type IconSuffix = "Outlined" | "Filled" | "TwoTone";

/** 全部合法图标名，作为 `<Icon name>` 的字面量提示。 */
export type IconName = Extract<keyof typeof AntIcons, `${string}${IconSuffix}`>;

/** 图标风格：线框 / 实底 / 双色。 */
export type IconTheme = "outlined" | "filled" | "twotone";

export type IconCatalogItem = {
	name: IconName;
	/** 去掉风格后缀的名称，如 `UserAdd`，用于网格展示。 */
	label: string;
	theme: IconTheme;
	Component: IconComponent;
	/** 归一化后的检索串，包含完整名与分词后的名称。 */
	search: string;
};

const ICON_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*(?:Outlined|Filled|TwoTone)$/;
const SUFFIX_PATTERN = /(?:Outlined|Filled|TwoTone)$/;

const normalizeText = (value: string) => value.toLowerCase().replace(/[\s_-]+/g, "");

const themeOf = (name: string): IconTheme => {
	if (name.endsWith("TwoTone")) return "twotone";
	if (name.endsWith("Filled")) return "filled";
	return "outlined";
};

const isRenderable = (value: unknown): boolean =>
	typeof value === "function" || (typeof value === "object" && value !== null);

const buildCatalog = (): IconCatalogItem[] => {
	const items: IconCatalogItem[] = [];
	for (const [name, value] of Object.entries(AntIcons)) {
		if (!ICON_NAME_PATTERN.test(name) || !isRenderable(value)) continue;
		const label = name.replace(SUFFIX_PATTERN, "");
		// `UserAdd` → `User Add`，让「user add」这类带空格的搜索也能命中。
		const words = label.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
		items.push({
			name: name as IconName,
			label,
			theme: themeOf(name),
			Component: value as IconComponent,
			search: normalizeText(`${name} ${words}`),
		});
	}
	return items.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
};

/** 按名称升序的全部图标。 */
export const ICON_CATALOG: readonly IconCatalogItem[] = buildCatalog();

const ICON_MAP = new Map<string, IconCatalogItem>(ICON_CATALOG.map((item) => [item.name, item]));

/** 归一化关键词，供选择器复用。 */
export const normalizeIconKeyword = normalizeText;

/** 是否为已注册的 Ant Design 图标名（含后端历史数据校验）。 */
export const isIconName = (name: string | null | undefined): name is IconName =>
	typeof name === "string" && ICON_MAP.has(name);

/** 按名称取图标组件，未注册时返回 `undefined`。 */
export const getIcon = (name: string | null | undefined): IconComponent | undefined =>
	name ? ICON_MAP.get(name)?.Component : undefined;
