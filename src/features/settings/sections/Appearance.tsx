import { InputNumber, Segmented } from "antd";
import {
	type DensityMode,
	SIDER_WIDTH_MAX,
	SIDER_WIDTH_MIN,
	type TabStyle,
	type ThemeMode,
	useUiStore,
} from "@/stores/ui-store";
import { MaterialSettings } from "./MaterialSettings";
import styles from "./appearance.module.css";

export function AppearanceSection() {
	const theme = useUiStore((s) => s.theme);
	const density = useUiStore((s) => s.density);
	const width = useUiStore((s) => s.siderWidth);
	const tabs = useUiStore((s) => (s.showTabs ? s.tabStyle : "hidden"));
	const { setTheme, setDensity, setSiderWidth, setTabStyle } = useUiStore.getState();
	return (
		<div className={styles.appearance}>
			<div className={styles.row}>
				显示模式
				<Segmented<ThemeMode>
					aria-label="显示模式"
					options={[
						{ label: "浅色", value: "light" },
						{ label: "深色", value: "dark" },
					]}
					value={theme}
					onChange={setTheme}
				/>
			</div>
			<MaterialSettings />
			<h3>布局与导航</h3>
			<div className={styles.row}>
				界面密度
				<Segmented<DensityMode>
					aria-label="界面密度"
					options={[
						{ label: "默认", value: "default" },
						{ label: "紧凑", value: "compact" },
					]}
					value={density}
					onChange={setDensity}
				/>
			</div>
			<div className={styles.row}>
				<span>
					桌面菜单宽度
					<small>
						拖动菜单边缘可调整宽度，范围为 {SIDER_WIDTH_MIN}–{SIDER_WIDTH_MAX} px
					</small>
				</span>
				<InputNumber
					aria-label="桌面菜单宽度"
					suffix="px"
					min={SIDER_WIDTH_MIN}
					max={SIDER_WIDTH_MAX}
					value={width}
					onChange={(value) => value !== null && setSiderWidth(value)}
				/>
			</div>
			<div className={styles.row}>
				<span>
					页签栏<small>隐藏后仍保留已打开的页签</small>
				</span>
				<Segmented<TabStyle | "hidden">
					aria-label="页签栏"
					options={[
						{ label: "隐藏", value: "hidden" },
						{ label: "小箭头", value: "arrow" },
						{ label: "圆弧", value: "arc" },
					]}
					value={tabs}
					onChange={setTabStyle}
				/>
			</div>
		</div>
	);
}
