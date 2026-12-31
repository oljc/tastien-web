import type { ReactNode } from "react";
import { forwardRef } from "react";
import type { AntIconProps, IconName } from "./catalog";
import { getIcon } from "./catalog";

export type IconProps = AntIconProps & {
	/** 图标名，如 `TeamOutlined`；菜单等动态数据里允许传任意字符串，未注册时不渲染。 */
	name?: IconName | (string & {}) | null;
	/** 字号简写，等价于 `style.fontSize`。 */
	size?: number | string;
	/** 颜色简写，等价于 `style.color`。 */
	color?: string;
	/** 图标未注册时渲染的内容，默认不渲染。 */
	fallback?: ReactNode;
};

/**
 * 全项目统一图标入口。
 *
 * ```tsx
 * <Icon name="SearchOutlined" />
 * <Icon name="LoadingOutlined" spin />
 * <Icon name="BellOutlined" size={16} color="var(--ant-color-primary)" />
 * ```
 *
 * 图标名来自 `@/components/Icon/catalog` 的全量注册表，既支持静态字面量提示，
 * 也支持后端下发的字符串。业务代码不要直接引用 `@ant-design/icons`。
 */
export const Icon = forwardRef<HTMLSpanElement, IconProps>(function Icon(
	{ name, size, color, fallback = null, style, ...props },
	ref,
) {
	const Component = getIcon(name);
	if (!Component) return <>{fallback}</>;

	const mergedStyle =
		size != null || color != null
			? {
					...(color != null ? { color } : {}),
					...(size != null ? { fontSize: size } : {}),
					...style,
				}
			: style;

	return <Component ref={ref} {...props} style={mergedStyle} />;
});

export type { IconCatalogItem, IconName, IconTheme } from "./catalog";
