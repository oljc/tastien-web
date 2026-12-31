import { type ComponentType, lazy, Suspense } from "react";
import type { RouteObject } from "react-router";
import { createBrowserRouter } from "react-router";
import { AuthGuard } from "@/layouts/AuthGuard";
import { SessionSync } from "@/session/SessionSync";

// 保持守卫同步挂载，会话查询与工作台资源下载并行。
const Workspace = lazy(() => import("@/layouts/Layout").then(({ Layout }) => ({ default: Layout })));

function AppHydrateFallback() {
	return (
		<div
			style={{
				minHeight: "100vh",
				display: "grid",
				placeItems: "center",
				background: "var(--ant-color-bg-layout, #f5f5f5)",
			}}
		>
			<span className="brand-mark" style={{ width: 40 }} aria-hidden="true" />
		</div>
	);
}

function lazyNamed<K extends string>(
	load: () => Promise<Record<K, ComponentType>>,
	name: K,
): NonNullable<RouteObject["lazy"]> {
	return async () => ({ Component: (await load())[name] });
}

export const router = createBrowserRouter([
	{
		HydrateFallback: AppHydrateFallback,
		Component: SessionSync,
		children: [
			{ path: "/login", lazy: lazyNamed(() => import("@/features/login"), "default") },
			{ path: "/401", lazy: lazyNamed(() => import("@/features/error"), "UnauthorizedPage") },
			{ path: "/404", lazy: lazyNamed(() => import("@/features/error"), "NotFoundPage") },
			{ path: "/403", lazy: lazyNamed(() => import("@/features/error"), "ForbiddenPage") },
			{ path: "/500", lazy: lazyNamed(() => import("@/features/error"), "ServerErrorPage") },
			{
				Component: AuthGuard,
				children: [
					{
						path: "*",
						element: (
							<Suspense fallback={<AppHydrateFallback />}>
								<Workspace />
							</Suspense>
						),
					},
				],
			},
		],
	},
]);
