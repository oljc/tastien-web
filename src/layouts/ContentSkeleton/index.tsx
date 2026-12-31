import clsx from "clsx";
import styles from "./index.module.css";

const CONTENT_ROWS = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const SIDER_ITEMS = ["a", "b", "c", "d", "e", "f", "g"] as const;

function Bone({ className }: { className?: string }) {
	return <span className={clsx(styles.bone, className)} />;
}

/** 内容区占位：页头、筛选行、表格行。路由 chunk 和会话未就绪时共用。 */
export function ContentSkeleton() {
	return (
		<div className={styles.page} role="status" aria-busy="true" aria-label="页面加载中">
			<Bone className={styles.title} />
			<div className={styles.filters}>
				<Bone className={styles.filter} />
				<Bone className={styles.filter} />
				<Bone className={styles.filterShort} />
			</div>
			<div className={styles.table}>
				{CONTENT_ROWS.map((key) => (
					<Bone key={key} className={styles.row} />
				))}
			</div>
		</div>
	);
}

/** 菜单尚未到达时的侧栏占位，避免空菜单或开发菜单闪一下。 */
export function SiderSkeleton({ collapsed }: { collapsed: boolean }) {
	const items = collapsed ? SIDER_ITEMS.slice(0, 5) : SIDER_ITEMS;
	return (
		<div className={styles.sider} aria-hidden="true">
			{items.map((key) => (
				<Bone key={key} className={collapsed ? styles.siderDot : styles.siderItem} />
			))}
		</div>
	);
}
