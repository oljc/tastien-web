import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App as AntdApp, ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";

import { Suspense, useState } from "react";
import { RouterProvider } from "react-router";
import { currentMaterial } from "@/app/material";
import { router } from "@/app/router";
import { buildAntdConfig } from "@/app/theme";
import { Feedback } from "@/components/Feedback";
import { useUiStore } from "@/stores/ui-store";

dayjs.locale("zh-cn");

export function AppProviders() {
	const [queryClient] = useState(
		() =>
			new QueryClient({
				defaultOptions: {
					queries: {
						staleTime: 30_000,
						retry: 1,
						refetchOnWindowFocus: false,
					},
				},
			}),
	);
	const theme = useUiStore((s) => s.theme);
	const density = useUiStore((s) => s.density);
	const colorPrimary = useUiStore((s) => currentMaterial(s.material).colorPrimary);
	const antdConfig = buildAntdConfig(theme, density === "compact", colorPrimary);

	return (
		<QueryClientProvider client={queryClient}>
			<ConfigProvider locale={zhCN} {...antdConfig}>
				<AntdApp notification={{ placement: "topRight" }}>
					<Feedback />
					<Suspense fallback={null}>
						<RouterProvider router={router} />
					</Suspense>
				</AntdApp>
			</ConfigProvider>
		</QueryClientProvider>
	);
}
