import { useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Dropdown, type MenuProps, Tooltip } from "antd";
import clsx from "clsx";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { env } from "@/app/env";
import type { MenuNode } from "@/app/menu-types";
import { feedbackScope, message } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { changeOrganization, logoutSession, useMe } from "@/session";
import { useTabStore } from "@/stores/tab-store";
import { useUiStore } from "@/stores/ui-store";
import { MenuSearch } from "./MenuSearch";
import styles from "./index.module.css";

const ACTION_BTN_CLASS_NAMES = {
	root: styles.actionBtn,
	icon: styles.actionIcon,
} as const;

const ACTION_BTN_STYLES = {
	root: {
		width: 32,
		height: 32,
		minWidth: 32,
		padding: 0,
		lineHeight: 1,
	},
} as const;

function Brand() {
	return (
		<Link to="/" className={styles.brand} aria-label={env.title}>
			<span className={clsx(styles.brandName, "heading")}>一体化运营平台</span>
		</Link>
	);
}

const loadSettings = () => import("@/features/settings");
const preloadSettings = () => {
	void loadSettings().catch(() => {});
};

function HeaderActions() {
	const theme = useUiStore((s) => s.theme);
	const fullscreen = useUiStore((s) => s.fullscreen);
	const settingsOpen = useUiStore((s) => s.settingsEntry !== null);
	const toggleTheme = useUiStore((s) => s.toggleTheme);
	const toggleFullscreen = useUiStore((s) => s.toggleFullscreen);

	const [SettingsPanel, setSettingsPanel] = useState<typeof import("@/features/settings").SettingsPanel>();
	const [loading, setLoading] = useState(false);

	async function openSettings({ currentTarget }: MouseEvent<HTMLElement>) {
		if (loading) return;
		if (!SettingsPanel) {
			setLoading(true);
			try {
				const panel = await loadSettings();
				if (!currentTarget.isConnected) return;
				setSettingsPanel(() => panel.SettingsPanel);
			} catch {
				if (currentTarget.isConnected) message.error("设置加载失败，请刷新页面后重试");
				return;
			} finally {
				setLoading(false);
			}
		}
		useUiStore.getState().openSettings();
	}

	useEffect(() => {
		const sync = () => useUiStore.setState({ fullscreen: Boolean(document.fullscreenElement) });
		document.addEventListener("fullscreenchange", sync);
		return () => document.removeEventListener("fullscreenchange", sync);
	}, []);

	return (
		<div className={styles.actions}>
			<Tooltip title={fullscreen ? "退出全屏" : "全屏"}>
				<Button
					type="text"
					classNames={ACTION_BTN_CLASS_NAMES}
					styles={ACTION_BTN_STYLES}
					icon={fullscreen ? <Icon name="FullscreenExitOutlined" /> : <Icon name="FullscreenOutlined" />}
					onClick={() => void toggleFullscreen()}
				/>
			</Tooltip>
			<Tooltip title={theme === "dark" ? "切换亮色" : "切换暗色"}>
				<Button
					type="text"
					classNames={ACTION_BTN_CLASS_NAMES}
					styles={ACTION_BTN_STYLES}
					icon={theme === "dark" ? <Icon name="SunOutlined" /> : <Icon name="MoonOutlined" />}
					onClick={toggleTheme}
				/>
			</Tooltip>
			<Tooltip title="设置">
				<Button
					variant="text"
					color={settingsOpen ? "primary" : "default"}
					classNames={ACTION_BTN_CLASS_NAMES}
					styles={ACTION_BTN_STYLES}
					icon={<Icon name="SettingOutlined" />}
					aria-label="设置"
					aria-haspopup="dialog"
					aria-expanded={settingsOpen}
					loading={loading && { delay: 180 }}
					onPointerEnter={preloadSettings}
					onFocus={preloadSettings}
					onClick={openSettings}
				/>
			</Tooltip>
			{SettingsPanel && <SettingsPanel />}
		</div>
	);
}

function identityKey(identity: { id: string; roleId?: string | null }) {
	return `identity:${identity.id}:${identity.roleId ?? ""}`;
}

function CurrentUser() {
	const me = useMe();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [open, setOpen] = useState(false);
	const [pending, setPending] = useState<string | null>(null);
	const inFlight = useRef(false);
	const displayName = me?.account.name || "用户";
	const identity = me?.identity;
	const identities = me?.identities ?? [];

	const handleAction: MenuProps["onClick"] = async ({ key }) => {
		if (inFlight.current) return;
		if (key === "profile") {
			setOpen(false);
			void navigate("/account/security");
			return;
		}
		const target = identities.find((item) => identityKey(item) === key);
		if (key !== "logout" && (!target || (identity && identityKey(target) === identityKey(identity)))) return;

		const active = feedbackScope();
		inFlight.current = true;
		setPending(key);
		try {
			if (target) {
				await changeOrganization(queryClient, target.id, target.roleId);
				await navigate("/", { replace: true });
				useTabStore.getState().resetTabs();
			} else {
				await logoutSession(queryClient);
				void navigate("/login", { replace: true });
			}
			setOpen(false);
		} catch (error) {
			if (active()) {
				message.error(
					error instanceof Error ? error.message : target ? "切换工作身份失败，请重试。" : "未能确认退出，请重试。",
				);
			}
		} finally {
			inFlight.current = false;
			setPending(null);
		}
	};

	const items: MenuProps["items"] = [];
	if (identities.length > 1) {
		const ordered = [
			...identities.filter((item) => identity && identityKey(item) === identityKey(identity)),
			...identities.filter((item) => !identity || identityKey(item) !== identityKey(identity)),
		];
		items.push(
			{
				key: "identities",
				type: "group",
				label: "工作身份",
				children: ordered.map((item) => {
					const key = identityKey(item);
					const current = identity && identityKey(item) === identityKey(identity);
					return {
						key,
						disabled: pending !== null,
						icon: <Icon name={pending === key ? "LoadingOutlined" : "ApartmentOutlined"} spin={pending === key} />,
						label: (
							<span className={styles.identityItem} aria-current={current || undefined}>
								<span className={styles.meta}>
									<span className="strong">{item.orgName}</span>
									<span className="caption">{item.title}</span>
								</span>
								{current && <Icon name="CheckOutlined" aria-hidden />}
							</span>
						),
					};
				}),
			},
			{ type: "divider" },
		);
	}
	items.push(
		{ key: "profile", label: "个人资料", icon: <Icon name="UserOutlined" />, disabled: pending !== null || !me },
		{ type: "divider" },
		{
			key: "logout",
			label: "退出登录",
			icon: <Icon name={pending === "logout" ? "LoadingOutlined" : "LogoutOutlined"} spin={pending === "logout"} />,
			danger: true,
			disabled: pending !== null,
		},
	);

	return (
		<Dropdown
			trigger={["click"]}
			placement="bottomRight"
			autoFocus
			styles={{ menu: { boxShadow: "none" } }}
			open={open}
			onOpenChange={(next, { source }) => {
				if (source === "trigger" && !inFlight.current) setOpen(next);
			}}
			menu={{
				items,
				selectable: true,
				selectedKeys: identity ? [identityKey(identity)] : [],
				onClick: handleAction,
			}}
			popupRender={(menu) => (
				<div className={styles.accountPopup}>
					<div className={styles.accountSummary}>
						<Avatar size={34} className={styles.avatar} src={me?.account.avatar || undefined}>
							{displayName.slice(0, 1)}
						</Avatar>
						<span className={styles.meta}>
							<span className="strong">{displayName}</span>
							{identities.length <= 1 && identity && (
								<span className="caption">
									{identity.orgName} · {identity.title}
								</span>
							)}
						</span>
					</div>
					{menu}
				</div>
			)}
		>
			<button
				type="button"
				className={styles.account}
				aria-haspopup="menu"
				aria-expanded={open}
				aria-label={`用户菜单：${displayName}${identity ? `，${identity.title}` : ""}`}
			>
				<Avatar size={32} className={styles.avatar} src={me?.account.avatar || undefined}>
					{displayName.slice(0, 1)}
				</Avatar>
				<span className={styles.meta}>
					<span className="strong ellipsis">{displayName}</span>
					{identity && (
						<span className="caption ellipsis">
							{identity.orgName} · {identity.title}
						</span>
					)}
				</span>
			</button>
		</Dropdown>
	);
}

export function HeaderBar({ menus }: { menus: MenuNode[] }) {
	return (
		<header className={styles.header}>
			<Brand />
			<div className={styles.toolbar}>
				<MenuSearch menus={menus} />
				<HeaderActions />
				<span className={styles.split} aria-hidden />
				<CurrentUser />
			</div>
		</header>
	);
}
