import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { api, onSessionIssue } from "@/api/client";
import { useTabStore } from "@/stores/tab-store";
import { safeRedirectPath } from "@/utils/redirect";
import {
	endSession,
	onSessionChange,
	refreshSession,
	type SessionEvent,
	syncWorkingContext,
	useCachedMe,
} from "./queries";

export function SessionSync() {
	const queryClient = useQueryClient();
	const location = useLocation();
	const navigate = useNavigate();
	const me = useCachedMe();
	const watchEnabled = me != null && !/^\/login\/*$/i.test(location.pathname);
	const context = me?.contextVersion;
	const authorization = me?.authorizationVersion;

	const [loginVersion, setLoginVersion] = useState(0);

	const sync = useEffectEvent((event: SessionEvent | "expired" | "context") => {
		const onLogin = /^\/login\/*$/i.test(location.pathname);
		if (event === "expired" || event === "logout") {
			if (onLogin && event === "expired") return;
			endSession(queryClient);
			if (onLogin) {
				setLoginVersion((version) => version + 1);
			} else {
				const redirect = encodeURIComponent(location.pathname + location.search);
				void navigate(event === "expired" ? `/login?redirect=${redirect}` : "/login", { replace: true });
			}
		} else if (!onLogin && event === "identity") {
			void refreshSession(queryClient).then(async () => {
				await navigate("/", { replace: true });
				useTabStore.getState().resetTabs();
			});
		} else if (!onLogin) {
			void refreshSession(queryClient);
		} else if (event === "login") {
			const path = safeRedirectPath(new URLSearchParams(location.search).get("redirect"));
			endSession(queryClient);
			void navigate(path && !/^\/login\/*$/i.test(new URL(path, window.location.origin).pathname) ? path : "/", {
				replace: true,
			});
		}
	});

	useEffect(() => {
		const stopIssues = onSessionIssue((issue) => sync(issue));
		const stopChanges = onSessionChange((event) => sync(event));
		return () => {
			stopIssues();
			stopChanges();
		};
	}, []);

	const syncObservedChange = useEffectEvent((signal: AbortSignal) =>
		syncWorkingContext(queryClient, location.pathname, () => navigate("/", { replace: true }), signal),
	);

	useEffect(() => {
		if (!watchEnabled || context == null || authorization == null) return;
		const versions = { contextVersion: context, authorizationVersion: authorization };
		const controller = new AbortController();
		let retry: ReturnType<typeof setTimeout> | undefined;
		async function waitForChange(): Promise<void> {
			try {
				const changed = await api.get("/api/v1/me/changes", {
					query: versions,
					signal: controller.signal,
				});
				if (controller.signal.aborted) return;
				if (changed) {
					await syncObservedChange(controller.signal);
				} else {
					void waitForChange();
				}
			} catch {
				if (!controller.signal.aborted) retry = setTimeout(() => void waitForChange(), 3000);
			}
		}
		void waitForChange();
		return () => {
			controller.abort();
			clearTimeout(retry);
		};
	}, [watchEnabled, context, authorization]);

	return <Outlet key={loginVersion} />;
}
