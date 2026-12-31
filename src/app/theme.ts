import { type ConfigProviderProps, type ThemeConfig, theme } from "antd";

/** 从塔斯汀 Logo 主色提取的品牌红。 */
export const BRAND_PRIMARY = "#E10600";

/** 设置面板主题色预设 */
export const PRIMARY_COLOR_PRESETS = [
	BRAND_PRIMARY,
	"#F28C28",
	"#C78A2C",
	"#13C2C2",
	"#52C41A",
	"#1677FF",
	"#722ED1",
	"#EB2F96",
	"#F5222D",
] as const;

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/;

export function normalizePrimaryColor(value: unknown): string {
	if (typeof value !== "string") return BRAND_PRIMARY;
	const color = value.trim();
	return HEX_COLOR_RE.test(color) ? color : BRAND_PRIMARY;
}

type ModalTokens = NonNullable<NonNullable<ThemeConfig["components"]>["Modal"]>;

export function buildAntdConfig(
	mode: "light" | "dark",
	compact: boolean,
	colorPrimary = BRAND_PRIMARY,
): ConfigProviderProps {
	const primary = normalizePrimaryColor(colorPrimary);
	const algorithms = [mode === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm];
	if (compact) algorithms.push(theme.compactAlgorithm);
	return {
		theme: {
			algorithm: algorithms,
			hashed: false,
			cssVar: { prefix: "ant", key: "css-var-app" },
			token: {
				colorPrimary: primary,
				colorInfo: primary,
				colorLink: primary,
				borderRadius: 6,
				fontFamily: '"Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
			},
			components: {
				Modal: {
					contentPadding: "16px 0",
					headerPadding: "0 24px",
					bodyPadding: "0 24px",
					footerPadding: "0 24px",
					confirmBodyPadding: "0 24px",
				} as ModalTokens,
				Drawer: {
					padding: 15.5,
					footerPaddingInline: 24,
				},
				Tabs: {
					cardGutter: 4,
					cardHeightSM: 26,
					cardPaddingSM: "0 8px",
					titleFontSizeSM: 13,
				},
				Button: {
					iconGap: 4,
				},
			},
		},
		modal: { centered: true },
		drawer: {
			closable: { placement: "end" },
			styles: {
				body: { paddingTop: 16 },
				footer: {
					display: "flex",
					flexWrap: "wrap",
					justifyContent: "flex-end",
					alignItems: "center",
					gap: 8,
					borderTop: "none",
					padding: "8px var(--ant-drawer-footer-padding-inline) 24px",
				},
			},
		},
	};
}
