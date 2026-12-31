import { useQuery } from "@tanstack/react-query";
import { App, Button, Modal, Space, Typography } from "antd";
import { useState } from "react";
import { api } from "@/api/client";
import { ModalForm } from "@/components/ModalForm";
import { TablePro } from "@/components/TablePro";
import { useMe } from "@/session";
import { usePermissionCodes } from "@/session/permissions";
import type { components } from "@/types/openapi";
import { formatTime, usePlatformAction } from "../actions";
import { issue } from "./actions";

type Account = components["schemas"]["Summary"];

const key = ["platform", "directory"] as const;
export function AccountActions({ row }: { row: Account }) {
	const me = useMe();
	const can = usePermissionCodes();
	const { modal } = App.useApp();
	const { run, pending } = usePlatformAction();
	const [editor, setEditor] = useState<Account>();
	const [recovery, setRecovery] = useState<Account>();
	const [devices, setDevices] = useState<Account>();
	const [secret, setSecret] = useState<string>();
	const deviceList = useQuery({
		queryKey: [...key, "devices", devices?.id],
		enabled: !!devices,
		queryFn: () => api.get("/api/v1/admin/accounts/{id}/sessions", { path: { id: devices?.id ?? "" } }),
	});
	const confirm = (title: string, mutation: () => Promise<unknown>, danger = false) => {
		modal.confirm({
			title,
			okButtonProps: { danger },
			onOk: async () => {
				if (!(await run(mutation, key))) return Promise.reject();
			},
		});
	};
	const path = { id: row.id };
	const other = row.id !== me?.account.id && row.status !== "closed";
	return (
		<>
			<Space wrap>
				<Button type="link" onClick={() => setDevices(row)}>
					设备
				</Button>
				{other && can("iam:account:edit") && (
					<Button type="link" onClick={() => setEditor(row)}>
						编辑
					</Button>
				)}
				{other && row.status === "pending" && can("iam:account:password") && (
					<Button
						type="link"
						disabled={pending}
						onClick={() =>
							void run(
								async () =>
									setSecret(await issue(await api.post("/api/v1/admin/accounts/{id}/password", undefined, { path }))),
								key,
							)
						}
					>
						补发口令
					</Button>
				)}
				{other && can("iam:account:recover") && row.status !== "disabled" && (
					<Button type="link" onClick={() => setRecovery(row)}>
						人工恢复
					</Button>
				)}
				{other && can("iam:account:recover") && row.status === "recovering" && (
					<Button
						type="link"
						danger
						onClick={() =>
							confirm("取消恢复并停用账号？", () => api.delete("/api/v1/admin/accounts/{id}/recover", { path }), true)
						}
					>
						取消恢复
					</Button>
				)}
				{other &&
					can("iam:account:disable") &&
					(row.status === "disabled" ? (
						<Button
							type="link"
							onClick={() =>
								confirm("启用账号？", () => api.post("/api/v1/admin/accounts/{id}/enable", undefined, { path }))
							}
						>
							启用
						</Button>
					) : (
						["active", "pending"].includes(row.status) && (
							<Button
								type="link"
								danger
								onClick={() =>
									confirm(
										"停用账号并结束全部会话？",
										() => api.post("/api/v1/admin/accounts/{id}/disable", undefined, { path }),
										true,
									)
								}
							>
								停用
							</Button>
						)
					))}
				{other && can("iam:account:close") && (
					<Button
						type="link"
						danger
						onClick={() =>
							confirm(
								"销户后无法重新启用，确认继续？",
								() => api.post("/api/v1/admin/accounts/{id}/close", undefined, { path }),
								true,
							)
						}
					>
						销户
					</Button>
				)}
			</Space>
			{editor && (
				<ModalForm<{ name: string }>
					title="编辑账号"
					initialValues={{ name: editor.name }}
					onClose={() => setEditor(undefined)}
					onSubmit={({ name }) =>
						run(
							() =>
								api.patch(
									"/api/v1/admin/accounts/{id}",
									{ name, version: editor.version },
									{ path: { id: editor.id } },
								),
							key,
						)
					}
					open
					mode="edit"
					schema={[{ name: "name", label: "姓名", type: "input", required: true, max: 100 }]}
				/>
			)}
			{recovery && (
				<ModalForm<components["schemas"]["IssueRequest"]>
					title="签发人工恢复口令"
					primaryDanger
					onClose={() => setRecovery(undefined)}
					onSubmit={(body) =>
						run(
							async () =>
								setSecret(
									await issue(
										await api.post("/api/v1/admin/accounts/{id}/recover", body, { path: { id: recovery.id } }),
									),
								),
							key,
						)
					}
					open
					mode="action"
					schema={[
						{ name: "reviewRef", label: "核验工单", type: "input", required: true },
						{ name: "reason", label: "恢复原因", type: "textarea", required: true },
					]}
				/>
			)}
			{secret && (
				<Modal
					open
					title="一次性口令"
					onCancel={() => setSecret(undefined)}
					onOk={() => setSecret(undefined)}
					cancelButtonProps={{ style: { display: "none" } }}
				>
					<Typography.Paragraph>请通过安全渠道交给本人。关闭后只能重新签发。</Typography.Paragraph>
					<Typography.Text code copyable>
						{secret}
					</Typography.Text>
				</Modal>
			)}
			{devices && (
				<Modal
					open
					title={`${devices.name}的设备会话`}
					width={760}
					onCancel={() => setDevices(undefined)}
					footer={
						can("iam:account:revoke") &&
						devices.id !== me?.account.id && (
							<Button
								danger
								onClick={() =>
									confirm(
										"强制结束此账号全部设备会话？",
										() => api.delete("/api/v1/admin/accounts/{id}/sessions", { path: { id: devices.id } }),
										true,
									)
								}
							>
								强制全部下线
							</Button>
						)
					}
				>
					<TablePro
						rowKey="id"
						dataSource={deviceList.data ?? []}
						loading={deviceList.isFetching}
						error={deviceList.error}
						pagination={false}
						columns={[
							{ title: "设备", dataIndex: "deviceName" },
							{ title: "客户端", dataIndex: "client" },
							{ title: "最近活动", dataIndex: "lastSeenAt", render: formatTime },
						]}
					/>
				</Modal>
			)}
		</>
	);
}
