import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { ApiError, invalidateContext, setContext } from "@/api/client";
import { forget } from "@/api/signature";
import { resolveRoute } from "@/app/menu-utils";
import { buildMenus } from "@/app/permissions";
import { message, resetFeedback } from "@/components/Feedback";
import { useTabStore } from "@/stores/tab-store";
import type { MeContext } from "@/types/session";
import { getMe, logout, switchOrganization } from "./api";

const ME_STALE_TIME = 5 * 60_000;
const meQueryKey = ["session", "me"] as const;

const meQueryOptions = () =>
	queryOptions({
		queryKey: meQueryKey,
		queryFn: ({ signal }) => getMe(signal),
		staleTime: ME_STALE_TIME,
		refetchOnWindowFocus: "always",
		retry: (failureCount, error) => isTransientMeError(error) && failureCount < 2,
	});

/** 从服务端会话拉取当前用户信息。 */
export function useMeQuery() {
	return useQuery(meQueryOptions());
}

export function useCachedMe(): MeContext | undefined {
	return useQuery({ ...meQueryOptions(), enabled: false }).data;
}

export function workspaceOwner(me: MeContext) {
	return `${me.account.id}:${me.identity?.id ?? ""}:${me.identity?.roleId ?? ""}`;
}

export function useMe(): MeContext | null {
	return useMeQuery().data ?? null;
}

function clearSession(queryClient: QueryClient) {
	invalidateContext();
	void queryClient.cancelQueries();
	resetFeedback();
	useTabStore.getState().setOwner();
}

function applySession(queryClient: QueryClient, me: MeContext) {
	clearSession(queryClient);
	queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "session" });
	queryClient.getMutationCache().clear();
	setContext(me.contextVersion);
	useTabStore.getState().setOwner(workspaceOwner(me));
	queryClient.setQueryData(meQueryKey, me);
}

export function startSession(queryClient: QueryClient, me: MeContext) {
	applySession(queryClient, me);
	notifySession("login");
}

export async function changeOrganization(queryClient: QueryClient, identityId: string, roleId?: string | null) {
	const me = await switchOrganization(identityId, roleId);
	applySession(queryClient, me);
	notifySession("identity");
}

export async function syncWorkingContext(
	queryClient: QueryClient,
	pathname: string,
	goHome: () => void | Promise<void>,
	signal?: AbortSignal,
) {
	const previous = queryClient.getQueryData<MeContext>(meQueryKey);
	const me = await getMe(signal);
	if (signal?.aborted) return null;
	const switched =
		previous != null &&
		(workspaceOwner(previous) !== workspaceOwner(me) || previous.contextVersion !== me.contextVersion);
	if (switched) {
		await goHome();
		if (signal?.aborted) return;
		applySession(queryClient, me);
		return;
	}
	const before = buildMenus(previous?.menus ?? []);
	const after = buildMenus(me.menus);
	const invalidated = (path: string) => {
		const original = resolveRoute(path, before);
		const current = resolveRoute(path, after);
		return (
			!!original && (original.menu.id !== current?.menu.id || original.module.component !== current.module.component)
		);
	};
	const tabs = useTabStore.getState();
	for (const tab of tabs.tabs) {
		if (invalidated(tab.pathname)) tabs.closeTab(tab.key);
	}
	if (invalidated(pathname)) await goHome();
	if (signal?.aborted) return;
	queryClient.setQueryData(meQueryKey, me);
	if (previous?.authorizationVersion !== me.authorizationVersion)
		void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "session" });
}

export function refreshSession(queryClient: QueryClient) {
	clearSession(queryClient);
	queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "session" });
	queryClient.getMutationCache().clear();
	return queryClient.resetQueries({ queryKey: meQueryKey });
}

export function endSession(queryClient: QueryClient) {
	clearSession(queryClient);
	queryClient.clear();
}

async function clearDevice(queryClient: QueryClient) {
	endSession(queryClient);
	notifySession("logout");
	try {
		await forget();
	} catch {
		message.warning("已退出登录，设备记录暂未清理。");
	}
}

export function completeLogout(queryClient: QueryClient) {
	return navigator.locks.request("tastien.auth", () => clearDevice(queryClient));
}

export async function logoutSession(queryClient: QueryClient, revoke: () => Promise<unknown> = logout) {
	await navigator.locks.request("tastien.auth", async () => {
		try {
			await revoke();
		} catch (error) {
			if (!(error instanceof ApiError && error.type === "http" && isSessionExpired(error))) throw error;
		}
		await clearDevice(queryClient);
	});
}

export function isSessionExpired(error: unknown) {
	return error instanceof ApiError && error.status === 401 && error.code !== 40101;
}

/** 网络、超时和服务端错误可恢复，保留后台壳并提示用户信息暂未同步。 */
export function isTransientMeError(error: unknown) {
	if (!(error instanceof ApiError)) return true;
	if (isSessionExpired(error)) return false;
	if (error.type === "network" || error.type === "timeout" || error.type === "unknown") return true;
	const status = error.status;
	return status == null || status >= 500;
}

export type SessionEvent = "login" | "logout" | "identity" | "revalidate";
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("tastien.session");

export function notifySession(event: SessionEvent) {
	channel?.postMessage(event);
}

export function onSessionChange(listener: (event: SessionEvent) => void) {
	const receive = ({ data }: MessageEvent<unknown>) => {
		if (data === "login" || data === "logout" || data === "identity" || data === "revalidate") listener(data);
	};
	channel?.addEventListener("message", receive);
	return () => channel?.removeEventListener("message", receive);
}
