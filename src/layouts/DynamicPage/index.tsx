import { Button, Result } from "antd";
import {
	Activity,
	Component,
	type ComponentType,
	type LazyExoticComponent,
	lazy,
	type ReactNode,
	Suspense,
	useRef,
} from "react";
import { useLocation } from "react-router";
import { useShallow } from "zustand/react/shallow";
import { resolveRoute } from "@/app/menu-utils";
import { useMenus } from "@/app/permissions";
import { AliveScope } from "@/hooks/useAlive";
import { ContentSkeleton } from "@/layouts/ContentSkeleton";
import { useTabStore } from "@/stores/tab-store";

const PAGE_FALLBACK = <ContentSkeleton />;

/** 未注册路由的 404：保持懒加载，与路由级 Error 页共用同一 chunk */
const NotFoundPage = lazy(() => import("@/features/error").then((module) => ({ default: module.NotFoundPage })));

const loaders = new Map<string, LazyExoticComponent<ComponentType>>();

function lazyPage(
	component: string,
	load: () => Promise<{ default: ComponentType }>,
): LazyExoticComponent<ComponentType> {
	const cached = loaders.get(component);
	if (cached) return cached;
	const Comp = lazy(load);
	loaders.set(component, Comp);
	return Comp;
}

export function DynamicPage() {
	const pathname = useLocation().pathname;
	const menus = useMenus();
	const tabKeys = useTabStore(useShallow((s) => s.tabs.map((tab) => tab.key)));
	const refreshTokens = useTabStore((s) => s.refreshTokens);
	const cache = useRef(new Map<string, LazyExoticComponent<ComponentType>>()).current;
	const resolved = resolveRoute(pathname, menus);
	const keepAlive = Boolean(resolved?.module.keepAlive);
	const Page = resolved ? lazyPage(resolved.module.component, resolved.module.load) : null;

	if (Page && keepAlive) cache.set(pathname, Page);

	const open = new Set(tabKeys);
	open.add(pathname);
	for (const path of cache.keys()) {
		if (!open.has(path)) cache.delete(path);
	}

	if (!Page || !resolved) {
		// 开发期给出登记指引；生产环境对用户展示标准 404，避免暴露内部文件路径
		return import.meta.env.DEV ? (
			<Result status="404" title="页面未注册" subTitle="请在 src/app/modules.ts 登记该模块，并在菜单中绑定组件。" />
		) : (
			<Suspense fallback={null}>
				<NotFoundPage />
			</Suspense>
		);
	}
	const panes: Array<[string, LazyExoticComponent<ComponentType>]> = [];
	if (keepAlive) {
		for (const [path, Comp] of cache) panes.push([path, Comp]);
		if (!cache.has(pathname)) panes.push([pathname, Page]);
	} else {
		panes.push([pathname, Page]);
	}

	return panes.map(([path, Comp]) => {
		const active = path === pathname;
		const generation = refreshTokens[path] ?? 0;
		return (
			<Activity key={`${path}:${generation}`} mode={active ? "visible" : "hidden"} name={path}>
				<AliveScope active={active}>
					<PaneErrorBoundary>
						<Suspense fallback={PAGE_FALLBACK}>
							<Comp />
						</Suspense>
					</PaneErrorBoundary>
				</AliveScope>
			</Activity>
		);
	});
}

class PaneErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
	state = { error: null as Error | null };

	static getDerivedStateFromError(error: Error) {
		return { error };
	}

	render() {
		const { error } = this.state;
		if (!error) return this.props.children;
		return (
			<Result
				status="error"
				title="页面发生异常"
				subTitle={error.message}
				extra={
					<Button type="primary" onClick={() => this.setState({ error: null })}>
						重试
					</Button>
				}
			/>
		);
	}
}
