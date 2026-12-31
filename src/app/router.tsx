import type { ComponentType } from "react";
import type { RouteObject } from "react-router";
import { createBrowserRouter } from "react-router";
import LoginPage from "@/features/login";
import { AuthGuard } from "@/layouts/AuthGuard";
import { DynamicPage } from "@/layouts/DynamicPage";
import { Layout } from "@/layouts/Layout";
import { SessionSync } from "@/session/SessionSync";

/** 次要懒加载路由第一次打开时的占位。登录和主壳是静态引入，刷新不会走到这里。 */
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
			{ path: "/login", Component: LoginPage },
			{ path: "/401", lazy: lazyNamed(() => import("@/features/error"), "UnauthorizedPage") },
			{ path: "/404", lazy: lazyNamed(() => import("@/features/error"), "NotFoundPage") },
			{ path: "/403", lazy: lazyNamed(() => import("@/features/error"), "ForbiddenPage") },
			{ path: "/500", lazy: lazyNamed(() => import("@/features/error"), "ServerErrorPage") },
			{
				Component: AuthGuard,
				children: [
					{
						Component: Layout,
						children: [{ path: "*", Component: DynamicPage }],
					},
				],
			},
			{ path: "*", lazy: lazyNamed(() => import("@/features/error"), "NotFoundPage") },
		],
	},
]);
