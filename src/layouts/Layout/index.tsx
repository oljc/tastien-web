import { Alert, Button, Watermark } from "antd";
import { useEffect } from "react";
import { Outlet } from "react-router";
import { currentMaterial, materialStyle } from "@/app/material";
import surface from "@/app/material.module.css";
import { visibleMenus } from "@/app/menu-utils";
import { useMenus } from "@/app/permissions";
import { SettingsPanel } from "@/features/settings";
import { ContentSkeleton } from "@/layouts/ContentSkeleton";
import { HeaderBar } from "@/layouts/HeaderBar";
import { MultiTabs } from "@/layouts/MultiTabs";
import { useMeQuery } from "@/session";
import { workspaceOwner } from "@/session/queries";
import { useMaterialPreview, useUiStore } from "@/stores/ui-store";
import { ResizableBody } from "./ResizableBody";
import styles from "./index.module.css";

export function Layout() {
	const meQuery = useMeQuery();
	const menus = useMenus();
	const visible = visibleMenus(menus);
	const me = meQuery.data;
	const watermark = me?.account.name ?? "";
	const syncFailed = meQuery.isError && !meQuery.isFetching;

	useEffect(() => {
		const onOnline = () => {
			void meQuery.refetch();
		};
		window.addEventListener("online", onOnline);
		return () => window.removeEventListener("online", onOnline);
	}, [meQuery.refetch]);

	const frame = me ? <Outlet key={workspaceOwner(me)} /> : <ContentSkeleton />;
	const viewport = watermark ? (
		<Watermark inherit={false} content={watermark} font={{ fontSize: 14 }} className={styles.viewport}>
			{frame}
		</Watermark>
	) : (
		<div className={styles.viewport}>{frame}</div>
	);

	return (
		<div className={styles.layout}>
			<MaterialBackground />
			<HeaderBar menus={visible} />
			{syncFailed ? (
				<Alert
					className={styles.syncAlert}
					type="warning"
					showIcon
					banner
					message="用户信息暂未同步"
					action={
						<Button size="small" type="link" onClick={() => void meQuery.refetch()}>
							重试
						</Button>
					}
				/>
			) : null}
			<ResizableBody menus={visible} loading={!me}>
				{me && <MultiTabs />}
				{viewport}
			</ResizableBody>
			<SettingsPanel />
		</div>
	);
}

// 将高频变化的 CSS 变量限定在背景层，避免业务子树继承。
function MaterialBackground() {
	const saved = useUiStore((s) => s.material);
	const preview = useMaterialPreview((s) => s.value);
	const value = preview ?? currentMaterial(saved);
	return (
		<div
			aria-hidden="true"
			className={surface.material}
			data-grain={value.grain > 0 || undefined}
			style={materialStyle(value)}
		>
			{value.motif !== "无" && <span className={surface.pattern} />}
		</div>
	);
}
