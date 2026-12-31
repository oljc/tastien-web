import { type ReactNode, useRef, useState, useSyncExternalStore } from "react";
import type { MenuNode } from "@/app/menu-types";
import { SiderSkeleton } from "@/layouts/ContentSkeleton";
import { SideNav } from "@/layouts/SideNav";
import { SIDER_WIDTH_MAX, SIDER_WIDTH_MIN, useUiStore } from "@/stores/ui-store";
import styles from "./index.module.css";

const RAIL = 64;
const narrowScreen = window.matchMedia("(max-width: 720px)");
function subscribeScreen(change: () => void) {
	narrowScreen.addEventListener("change", change);
	return () => narrowScreen.removeEventListener("change", change);
}
function isNarrow() {
	return narrowScreen.matches;
}

// 收起与展开使用不同阈值，避免指针在边界附近抖动时反复切换。
function snap(width: number, folded: boolean) {
	if (width < (folded ? 132 : 108)) return RAIL;
	return Math.min(SIDER_WIDTH_MAX, Math.max(SIDER_WIDTH_MIN, Math.round(width)));
}

export function ResizableBody({
	menus,
	loading,
	children,
}: {
	menus: MenuNode[];
	loading: boolean;
	children: ReactNode;
}) {
	const collapsed = useUiStore((s) => s.collapsed);
	const saved = useUiStore((s) => s.siderWidth);
	const setCollapsed = useUiStore((s) => s.setCollapsed);
	const setWidth = useUiStore((s) => s.setSiderWidth);
	const drag = useRef<{ id: number; offset: number; size: number } | null>(null);
	const [preview, setPreview] = useState<number | null>(null);
	// 窄屏临时展开菜单，不覆盖桌面的布局偏好。
	const narrow = useSyncExternalStore(subscribeScreen, isNarrow);
	const [mobileWidth, setMobileWidth] = useState(RAIL);
	const maxWidth = narrow ? SIDER_WIDTH_MIN : SIDER_WIDTH_MAX;
	const width = Math.min(maxWidth, preview ?? (narrow ? mobileWidth : collapsed ? RAIL : saved));
	const folded = width === RAIL;
	function commit(next: number) {
		if (narrow) setMobileWidth(Math.min(next, maxWidth));
		else if (next === RAIL) setCollapsed(true);
		else setWidth(next);
	}
	return (
		<div className={styles.body}>
			<aside className={styles.siderPanel} style={{ width }}>
				{loading ? <SiderSkeleton collapsed={folded} /> : <SideNav menus={menus} collapsed={folded} />}
			</aside>
			<hr
				className={styles.dragger}
				aria-label="调整菜单宽度"
				aria-orientation="vertical"
				aria-valuemin={RAIL}
				aria-valuemax={maxWidth}
				aria-controls={loading ? undefined : "workspace-menu"}
				aria-valuenow={width}
				aria-valuetext={folded ? "已收起" : `${width} 像素`}
				tabIndex={0}
				title="拖动调整宽度，双击收起或展开"
				onPointerDown={(e) => {
					if (e.button !== 0 || !e.isPrimary || drag.current) return;
					e.currentTarget.setPointerCapture(e.pointerId);
					drag.current = { id: e.pointerId, offset: e.clientX - width, size: width };
				}}
				onPointerMove={(e) => {
					const d = drag.current;
					if (!d || d.id !== e.pointerId) return;
					d.size = snap(e.clientX - d.offset, d.size === RAIL);
					setPreview(d.size);
				}}
				onPointerUp={(e) => {
					const d = drag.current;
					if (!d || d.id !== e.pointerId) return;
					commit(d.size);
					drag.current = null;
					setPreview(null);
				}}
				onLostPointerCapture={(e) => {
					if (drag.current?.id === e.pointerId) {
						drag.current = null;
						setPreview(null);
					}
				}}
				onDoubleClick={() => commit(folded ? saved : RAIL)}
				onKeyDown={(e) => {
					switch (e.key) {
						case "ArrowLeft":
							commit(width <= SIDER_WIDTH_MIN ? RAIL : Math.max(SIDER_WIDTH_MIN, width - 12));
							break;
						case "ArrowRight":
							commit(folded ? saved : width + 12);
							break;
						case "Home":
							commit(RAIL);
							break;
						case "End":
							commit(maxWidth);
							break;
						case "Enter":
							commit(folded ? saved : RAIL);
							break;
						default:
							return;
					}
					e.preventDefault();
				}}
			/>
			{children}
		</div>
	);
}
