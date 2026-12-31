import { Button, Input, Modal } from "antd";
import clsx from "clsx";
import { type ComponentType, type ReactNode, useEffect, useId, useState } from "react";
import { grain, motifs, patternControls, schemeLabels, schemes, surfaceControls, tones } from "@/app/material";
import { Icon } from "@/components/Icon";
import { type SettingsSectionId, useUiStore } from "@/stores/ui-store";
import { AccountSection } from "./sections/Account";
import { AppearanceSection } from "./sections/Appearance";
import { SystemSection } from "./sections/System";
import styles from "./index.module.css";

type SettingsSectionDef = {
	id: SettingsSectionId;
	label: string;
	description: string;
	icon: ReactNode;
	keywords: string[];
	Component: ComponentType;
};

const SETTINGS_SECTIONS: SettingsSectionDef[] = [
	{
		id: "appearance",
		label: "外观",
		description: "调整显示模式、主题和布局，更改自动保存在本机。",
		icon: <Icon name="BgColorsOutlined" />,
		keywords: [
			"主题",
			"暗色",
			"浅色",
			"密度",
			"颜色",
			"主题色",
			"品牌色",
			"主题预设",
			"主题方案",
			"底色",
			"底纹",
			"装饰纹样",
			grain.label,
			"布局与导航",
			"显示模式",
			"深色",
			"桌面菜单宽度",
			"界面密度",
			"紧凑",
			"隐藏",
			"页签栏",
			...schemes,
			...Object.values(schemeLabels),
			...tones,
			...motifs,
			...surfaceControls.map(({ label }) => label),
			...patternControls.map(({ label }) => label),
			"侧边栏",
			"宽度",
			"显示页签栏",
			"标签页",
			"小箭头",
			"圆弧",
		],
		Component: AppearanceSection,
	},
	{
		id: "account",
		label: "账户",
		description: "查看当前登录账户的头像和姓名。",
		icon: <Icon name="UserOutlined" />,
		keywords: ["账号", "个人资料", "头像", "姓名"],
		Component: AccountSection,
	},
	{
		id: "system",
		label: "关于",
		description: "查看应用版本和 API 地址。",
		icon: <Icon name="InfoCircleOutlined" />,
		keywords: ["系统", "版本", "应用", "环境"],
		Component: SystemSection,
	},
];

/** 打开设置面板。 */
export const openSettings = (section?: SettingsSectionId): void => {
	useUiStore.getState().openSettings(section);
};

function filterSections(query: string): SettingsSectionDef[] {
	const normalized = query.trim().toLowerCase();
	if (!normalized) return SETTINGS_SECTIONS;
	return SETTINGS_SECTIONS.filter((section) => {
		const haystack = [section.label, ...section.keywords].join(" ").toLowerCase();
		return haystack.includes(normalized);
	});
}

export function SettingsPanel() {
	const entry = useUiStore((s) => s.settingsEntry);
	const closeSettings = useUiStore((s) => s.closeSettings);
	const titleId = useId();
	const [activeId, setActiveId] = useState<SettingsSectionId>(entry ?? "appearance");
	const [query, setQuery] = useState("");
	const visible = filterSections(query);
	const activeSection = SETTINGS_SECTIONS.find((section) => section.id === activeId);

	useEffect(() => {
		if (entry) {
			setActiveId(entry);
			setQuery("");
		}
	}, [entry]);

	const handleQueryChange = (value: string) => {
		setQuery(value);
		const matches = filterSections(value);
		if (value.trim() && matches.length > 0) {
			setActiveId(matches[0].id);
		}
	};

	if (!activeSection) return null;
	const { label, description, Component: Panel } = activeSection;
	return (
		<Modal
			width={960}
			open={entry !== null}
			centered
			footer={null}
			closable={false}
			destroyOnHidden
			focusable={{ trap: false }}
			onCancel={closeSettings}
			styles={{ mask: activeId === "appearance" ? { backgroundColor: "rgb(0 0 0 / 16%)" } : {} }}
			classNames={{
				container: styles.modal,
				body: styles.layout,
			}}
		>
			<aside className={styles.left}>
				<span className={styles.title}>设置</span>
				<Input
					aria-label="搜索设置"
					placeholder="搜索设置"
					value={query}
					variant="filled"
					onChange={(event) => handleQueryChange(event.target.value)}
				/>
				<nav className={styles.nav} aria-label="设置导航">
					{visible.length === 0 ? (
						<p className={clsx(styles.empty, "caption")}>无匹配项</p>
					) : (
						visible.map((section) => (
							<button
								key={section.id}
								type="button"
								className={clsx(styles.item, "pressable")}
								aria-current={section.id === activeId ? "page" : undefined}
								onClick={() => setActiveId(section.id)}
							>
								<span className={styles.icon} aria-hidden>
									{section.icon}
								</span>
								<span className={styles.label}>{section.label}</span>
							</button>
						))
					)}
				</nav>
			</aside>
			<section className={styles.right} aria-labelledby={titleId}>
				<header className={styles.header}>
					<h2 id={titleId}>{label}</h2>
					<p>{description}</p>
					<Button
						type="text"
						icon={<Icon name="CloseOutlined" />}
						aria-label="关闭设置"
						className={styles.close}
						onClick={closeSettings}
					/>
				</header>
				<div key={activeId} className={styles.content}>
					<Panel />
				</div>
			</section>
		</Modal>
	);
}
