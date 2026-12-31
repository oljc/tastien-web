import { useQuery } from "@tanstack/react-query";
import { Button, Modal, Space, Typography } from "antd";
import { useState } from "react";
import { api } from "@/api/client";
import { Authorization } from "@/auth/authorization";
import { ModalForm } from "@/components/ModalForm";
import { TablePro } from "@/components/TablePro";
import { useMe } from "@/session";
import { usePermissionCodes } from "@/session/permissions";
import type { components } from "@/types/openapi";
import { formatTime, usePlatformAction } from "../actions";

type Schema = components["schemas"];
const labels: Record<string, string> = {
	submitted: "待审核",
	approved: "待办理",
	rejected: "已拒绝",
	cancelled: "已撤回",
	completed: "已办理",
};

export function StaffRequests({
	orgs,
	orgId,
	scope,
}: {
	orgs: Schema["Organization"][];
	orgId: string;
	scope: Set<string>;
}) {
	const me = useMe();
	const can = usePermissionCodes();
	const { run } = usePlatformAction();
	const [open, setOpen] = useState(false);
	const [complete, setComplete] = useState<Schema["StaffRequestView"]>();
	const [password, setPassword] = useState<string>();
	const key = ["platform", "directory", "staff-requests"] as const;
	const list = useQuery({ queryKey: key, queryFn: () => api.get("/api/v1/admin/staff-requests") });
	const types: Record<string, string> = { onboard: "开户", disable: "停用", recover: "人工恢复" };
	const mayAct = (type: string) =>
		can(`iam:account:${type === "onboard" ? "create" : type}`) &&
		me?.identity &&
		(type !== "onboard" || can("iam:account:password"));
	return (
		<>
			<TablePro
				rowKey="id"
				dataSource={list.data?.filter((x) => scope.has(x.orgId)) ?? []}
				loading={list.isFetching}
				error={list.error}
				onRefresh={() => list.refetch()}
				toolbar={
					can("iam:membership:edit") && (
						<Button type="primary" onClick={() => setOpen(true)}>
							提交人员申请
						</Button>
					)
				}
				columns={[
					{ title: "类型", dataIndex: "type", render: (value: string) => types[value] ?? value },
					{ title: "部门", dataIndex: "orgId", render: (id: string) => orgs.find((org) => org.id === id)?.name ?? id },
					{ title: "理由", dataIndex: "reason" },
					{ title: "状态", dataIndex: "status", render: (value: string) => labels[value] ?? value },
					{ title: "提交时间", dataIndex: "createdAt", render: formatTime },
					{
						title: "操作",
						key: "actions",
						render: (_, row) => (
							<Space wrap>
								{mayAct(row.type) &&
									row.status === "submitted" &&
									[true, false].map((approve) => (
										<Button
											key={String(approve)}
											type="link"
											danger={!approve}
											onClick={() =>
												void run(
													() =>
														api.post(
															"/api/v1/admin/staff-requests/{id}/review",
															{ version: row.version, approve },
															{ path: { id: row.id } },
														),
													key,
												)
											}
										>
											{approve ? "批准" : "拒绝"}
										</Button>
									))}
								{mayAct(row.type) && row.status === "approved" && (
									<Button type="link" onClick={() => setComplete(row)}>
										办理
									</Button>
								)}
								{me?.account.id === row.applicantId && ["submitted", "approved"].includes(row.status) && (
									<Button
										type="link"
										onClick={() =>
											void run(
												() =>
													api.post(
														"/api/v1/admin/staff-requests/{id}/cancel",
														{ version: row.version },
														{ path: { id: row.id } },
													),
												key,
											)
										}
									>
										撤回
									</Button>
								)}
							</Space>
						),
					},
				]}
			/>
			{open && (
				<ModalForm<Schema["StaffCreateRequest"]>
					title="提交人员申请"
					initialValues={{ orgId }}
					onClose={() => setOpen(false)}
					onSubmit={(body) => run(() => api.post("/api/v1/admin/staff-requests", body), key)}
					open
					mode="create"
					schema={[
						{
							name: "type",
							label: "类型",
							type: "select",
							required: true,
							options: Object.entries(types).map(([value, label]) => ({ value, label })),
						},
						{
							name: "orgId",
							label: "所属部门",
							type: "department",
							wide: true,
							required: true,
							props: { units: orgs },
						},
						{
							name: "accountId",
							label: "目标账号 ID",
							type: "input",
							required: true,
							hiddenWhen: (values) => !values.type || values.type === "onboard",
						},
						{ name: "reason", label: "申请理由", type: "textarea", required: true, max: 300 },
					]}
				/>
			)}
			{complete && (
				<ModalForm<Schema["StaffCompleteRequest"]>
					title="办理人员申请"
					onClose={() => setComplete(undefined)}
					onSubmit={(body) =>
						run(async () => {
							const result = await api.post(
								"/api/v1/admin/staff-requests/{id}/complete",
								{ ...body, version: complete.version },
								{ path: { id: complete.id } },
							);
							if (result.authorization) {
								const value = crypto.randomUUID();
								const flow = await Authorization.open("change");
								await flow.issue(result.authorization, value);
								setPassword(value);
							}
						}, ["platform", "directory"])
					}
					open
					mode="action"
					schema={[
						{ name: "username", label: "账号", type: "input", required: true, hidden: complete.type !== "onboard" },
						{ name: "name", label: "姓名", type: "input", required: true, hidden: complete.type !== "onboard" },
						{ name: "phone", label: "预留手机号", type: "input", required: true, hidden: complete.type !== "onboard" },
						{
							name: "reviewRef",
							label: "核验工单",
							type: "input",
							required: true,
							hidden: complete.type !== "recover",
						},
					]}
					intro={complete.type === "disable" ? "确认停用此账号并结束其全部会话。" : undefined}
				/>
			)}
			{password && (
				<Modal open title="一次性口令" onCancel={() => setPassword(undefined)} onOk={() => setPassword(undefined)}>
					<Typography.Text code copyable>
						{password}
					</Typography.Text>
				</Modal>
			)}
		</>
	);
}
