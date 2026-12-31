/** 菜单路由只做基础归一：去首尾空格、补前导 `/`、去尾部 `/`。 */
export function normalizeMenuPath(path: string | null | undefined): string {
	const trimmed = path?.trim() ?? "";
	if (!trimmed) return "";
	if (/^https?:\/\//i.test(trimmed)) return trimmed;
	const prefixed = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
	return prefixed.length > 1 ? prefixed.replace(/\/+$/, "") : "/";
}
