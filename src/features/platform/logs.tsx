import { useQuery } from "@tanstack/react-query";
import { Button, Descriptions, Modal, Space, Tabs, Typography } from "antd";
import { useState } from "react";
import { api } from "@/api/client";
import { FilterBar } from "@/components/FilterBar";
import type { FormSchema } from "@/components/FormPro";
import { TablePro } from "@/components/TablePro";
import { usePermissionCodes } from "@/session/permissions";
import { formatTime } from "./actions";
import { PlatformPage } from "./shared";
import styles from "./platform.module.css";

const logFilters: FormSchema = [
	{ name: "action", label: "事件或操作", type: "input" },
	{ name: "traceId", label: "追踪号", type: "input" },
];

function LogList({ security }: { security: boolean }) {
	const [cursor, setCursor] = useState<string>();
	const [filters, setFilters] = useState<Record<string, string | undefined>>({});
	const { traceId, action } = filters;
	const [selected, setSelected] = useState<string>();
	const operational = useQuery({
		queryKey: ["platform", "logs", "operation", cursor, traceId, action],
		enabled: !security,
		queryFn: () =>
			api.get("/api/v1/admin/operation-logs", {
				query: { ...(cursor ? { cursor } : {}), ...(traceId ? { traceId } : {}), ...(action ? { action } : {}) },
			}),
	});
	const authentication = useQuery({
		queryKey: ["platform", "logs", "authentication", cursor, traceId, action],
		enabled: security,
		queryFn: () =>
			api.get("/api/v1/admin/auth/logs", {
				query: { ...(cursor ? { cursor } : {}), ...(traceId ? { traceId } : {}), ...(action ? { event: action } : {}) },
			}),
	});
	const detail = useQuery({
		queryKey: ["platform", "logs", "detail", security, selected],
		enabled: !!selected,
		queryFn: async () =>
			security
				? api.get("/api/v1/admin/auth/logs/{id}", { path: { id: selected ?? "" } })
				: api.get("/api/v1/admin/operation-logs/{id}", { path: { id: selected ?? "" } }),
	});
	const source = security ? authentication : operational;
	const rows = (source.data?.items ?? []).map((entry) => ({
		...entry,
		label: "event" in entry ? entry.event : entry.action,
	}));
	return (
		<>
			<FilterBar
				schema={logFilters}
				value={filters}
				onChange={(values) => {
					setFilters(values);
					setCursor(undefined);
				}}
			/>
			<TablePro
				rowKey="id"
				dataSource={rows}
				loading={source.isFetching}
				error={source.error}
				onRefresh={() => source.refetch()}
				pagination={false}
				toolbar={
					<Space wrap>
						<Button disabled={!cursor} onClick={() => setCursor(undefined)}>
							首页
						</Button>
						<Button disabled={!source.data?.nextCursor} onClick={() => setCursor(source.data?.nextCursor ?? undefined)}>
							下一页
						</Button>
					</Space>
				}
				columns={[
					{ title: "事件", dataIndex: "label" },
					{ title: "结果", dataIndex: "result" },
					{ title: "时间", dataIndex: "createdAt", render: formatTime },
					{
						title: "追踪号",
						dataIndex: "traceId",
						render: (value: string) => <Typography.Text copyable={!!value}>{value ?? "—"}</Typography.Text>,
					},
					{
						title: "操作",
						key: "actions",
						render: (_, row) => (
							<Button type="link" onClick={() => setSelected(row.id)}>
								详情
							</Button>
						),
					},
				]}
			/>
			{selected && (
				<Modal
					open
					title="事件详情"
					width={700}
					onCancel={() => setSelected(undefined)}
					footer={null}
					loading={detail.isFetching}
				>
					{detail.error && <Typography.Text type="danger">{detail.error.message}</Typography.Text>}
					{detail.data && (
						<Descriptions
							column={1}
							items={Object.entries(detail.data)
								.filter(([, value]) => value != null)
								.map(([key, value]) => ({
									key,
									label:
										(
											{
												createdAt: "时间",
												traceId: "追踪号",
												beforeData: "修改前",
												afterData: "修改后",
												event: "事件",
												action: "操作",
												result: "结果",
											} as Record<string, string>
										)[key] ?? key,
									children: (
										<code className={styles.code}>
											{key === "createdAt" ? formatTime(String(value)) : String(value)}
										</code>
									),
								}))}
						/>
					)}
				</Modal>
			)}
		</>
	);
}
export default function LogsPage() {
	const can = usePermissionCodes();
	const tabs = [];
	if (can("platform:audit:view"))
		tabs.push({ key: "operation", label: "操作审计", children: <LogList security={false} /> });
	if (can("iam:account:audit")) tabs.push({ key: "security", label: "登录安全", children: <LogList security /> });
	return (
		<PlatformPage title="日志中心">
			<Tabs items={tabs} />
		</PlatformPage>
	);
}
