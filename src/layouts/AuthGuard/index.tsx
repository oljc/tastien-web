import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { firstVisiblePath, resolveRoute } from "@/app/menu-utils";
import { useMenus } from "@/app/permissions";
import IdentityPage from "@/features/identity";
import { endSession, isSessionExpired, useMeQuery } from "@/session";
import { workspaceOwner } from "@/session/queries";
import { useTabStore } from "@/stores/tab-store";

/**
 * 仅在确认未登录时挡在壳外；网络/瞬时失败交给 Layout 显示骨架和重试入口。
 */
export function AuthGuard() {
	const queryClient = useQueryClient();
	const location = useLocation();
	const navigate = useNavigate();
	const owner = useRef<string | undefined>(undefined);
	const meQuery = useMeQuery();
	const menus = useMenus();
	const redirect = encodeURIComponent(location.pathname + location.search);
	const unauthorized = meQuery.isError && isSessionExpired(meQuery.error);

	useEffect(() => {
		if (!unauthorized) return;
		endSession(queryClient);
	}, [queryClient, unauthorized]);

	const me = meQuery.data;
	useLayoutEffect(() => {
		if (!me || unauthorized) return;
		const current = workspaceOwner(me);
		if (owner.current && owner.current !== current && me.identity)
			void Promise.resolve(navigate("/", { replace: true })).then(() => useTabStore.getState().resetTabs());
		owner.current = current;
		useTabStore.getState().setOwner(current);
	}, [me, navigate, unauthorized]);

	if (unauthorized) {
		return <Navigate to={`/login?redirect=${redirect}`} replace />;
	}

	// 请求未结束时菜单在会话同步后才可用于路由判断。
	const routeReady = meQuery.isSuccess;
	if (
		routeReady &&
		location.pathname !== "/account/security" &&
		(!meQuery.data.identity || location.pathname === "/identity")
	)
		return <IdentityPage />;
	if (routeReady && location.pathname === "/")
		return <Navigate to={firstVisiblePath(menus) ?? "/account/security"} replace />;
	if (routeReady && location.pathname !== "/" && !resolveRoute(location.pathname, menus)) {
		return <Navigate to="/404" replace />;
	}

	return <Outlet />;
}
