import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, Descriptions, Space, Spin, Tabs } from "antd";
import { Suspense, useState } from "react";
import { api } from "@/api/client";
import { TablePro } from "@/components/TablePro";
import { AuthForm } from "@/features/auth";
import { logoutSession } from "@/session";
import { formatTime, usePlatformAction } from "./actions";
import { PlatformPage } from "./shared";

const key = ["platform", "security"] as const;

export default function PersonalSecurityPage() {
	const { modal } = App.useApp();
	const client = useQueryClient();
	const [mode, setMode] = useState<"change" | "phone">();
	const [cursor, setCursor] = useState<string>();
	const { run } = usePlatformAction();
	const security = useQuery({ queryKey: [...key, "profile"], queryFn: () => api.get("/api/v1/me/security") });
	const devices = useQuery({ queryKey: [...key, "devices"], queryFn: () => api.get("/api/v1/me/sessions") });
	const events = useQuery({
		queryKey: [...key, "events", cursor],
		queryFn: () => api.get("/api/v1/me/logins", { query: { limit: 20, ...(cursor ? { cursor } : {}) } }),
	});
	return (
		<PlatformPage
			title="个人安全"
			actions={
				<>
					<Button onClick={() => setMode("change")}>修改密码</Button>
					<Button onClick={() => setMode("phone")}>更换手机号</Button>
					<Button
						danger
						onClick={() =>
							modal.confirm({
								title: "退出所有设备？",
								onOk: () => logoutSession(client, () => api.delete("/api/v1/me/sessions")),
							})
						}
					>
						退出全部设备
					</Button>
				</>
			}
		>
			<Card loading={security.isFetching}>
				<Descriptions
					items={[
						{ key: "name", label: "姓名", children: security.data?.name ?? "—" },
						{ key: "username", label: "账号", children: security.data?.username ?? "—" },
						{ key: "phone", label: "手机号", children: security.data?.phoneMask ?? "未绑定" },
					]}
				/>
			</Card>
			<Tabs
				items={[
					{
						key: "devices",
						label: "设备会话",
						children: (
							<TablePro
								rowKey="id"
								dataSource={devices.data ?? []}
								loading={devices.isFetching}
								error={devices.error}
								onRefresh={() => devices.refetch()}
								pagination={false}
								columns={[
									{ title: "客户端", dataIndex: "client" },
									{ title: "设备", dataIndex: "deviceName" },
									{ title: "最近活动", dataIndex: "lastSeenAt", render: formatTime },
									{
										title: "操作",
										key: "actions",
										render: (_, device) => (
											<Button
												danger
												type="link"
												onClick={() =>
													modal.confirm({
														title: "退出这台设备？",
														onOk: async () => {
															if (
																!(await run(
																	() => api.delete("/api/v1/me/sessions/{id}", { path: { id: device.id } }),
																	key,
																))
															)
																return Promise.reject();
														},
													})
												}
											>
												退出设备
											</Button>
										),
									},
								]}
							/>
						),
					},
					{
						key: "logs",
						label: "登录记录",
						children: (
							<TablePro
								rowKey="id"
								dataSource={events.data?.items ?? []}
								loading={events.isFetching}
								error={events.error}
								pagination={false}
								toolbar={
									<Space>
										<Button disabled={!cursor} onClick={() => setCursor(undefined)}>
											首页
										</Button>
										<Button
											disabled={!events.data?.nextCursor}
											onClick={() => setCursor(events.data?.nextCursor ?? undefined)}
										>
											下一页
										</Button>
									</Space>
								}
								columns={[
									{ title: "事件", dataIndex: "event" },
									{ title: "结果", dataIndex: "result" },
									{ title: "时间", dataIndex: "createdAt", render: formatTime },
								]}
							/>
						),
					},
				]}
			/>
			{mode && (
				<Suspense fallback={<Spin fullscreen delay={180} />}>
					<AuthForm initial={mode} onClose={() => setMode(undefined)} />
				</Suspense>
			)}
		</PlatformPage>
	);
}
