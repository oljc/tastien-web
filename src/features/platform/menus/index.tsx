import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Drawer, Empty, Input, Popconfirm, Skeleton, Tabs, Tag } from "antd";
import { useRef, useState } from "react";
import { ApiError, api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { ModalForm } from "@/components/ModalForm";
import { useMe, usePermissionCodes } from "@/session";
import type { components } from "@/types/openapi";
import { usePlatformAction } from "../actions";
import { QueryFailure } from "../shared";
import { MenuOperations } from "./MenuOperations";
import { MenuTree } from "./MenuTree";
import { help } from "./menu-help";
import { RoleMembers } from "./RoleMembers";
import { useCanReadBindings, useRoleBindings } from "./useRoleBindings";
import styles from "./index.module.css";

type Workspace = components["schemas"]["RoleMenuWorkspace"];
type Role = Workspace["role"]["role"];

type Rule = Workspace["role"]["permissions"][number];

const cacheKey = ["platform", "role-menus"] as const;
type RoleFields = Pick<Role, "name" | "description" | "code">;
function badge(role: Role) {
	return (
		<Tag variant="filled" color={role.kind === "system" ? "geekblue" : "cyan"}>
			{role.kind === "system" ? "内置" : "自定义"}
		</Tag>
	);
}
export default function MenusPage() {
	const { modal, message } = App.useApp();
	const can = usePermissionCodes(),
		me = useMe(),
		client = useQueryClient();
	const { run, pending } = usePlatformAction();
	const [mobile, setMobile] = useState(false);
	const [selection, select] = useState<string>();
	const [search, setSearch] = useState("");
	const [roleEditor, setRoleEditor] = useState<"new" | "edit">();
	const [mode, setMode] = useState<"menu" | "operations" | "members">("menu");
	const [draft, setDraft] = useState<Record<string, Rule | null>>({});
	const [draftVersion, setVersion] = useState<number>();
	const [permissionError, setError] = useState("");
	const saving = useRef(false);
	const [submitting, setSubmitting] = useState(false);
	const busy = pending || submitting;
	const roles = useQuery({ queryKey: [...cacheKey, "roles"], queryFn: () => api.get("/api/v1/admin/roles") });
	const id = selection ?? roles.data?.[0]?.id;
	const detailKey = [...cacheKey, "detail", id] as const;
	const detail = useQuery({
		queryKey: detailKey,
		enabled: !!id,
		queryFn: ({ signal }) => api.get("/api/v1/admin/roles/{id}/menu-workspace", { path: { id: id ?? "" }, signal }),
	});
	const data = detail.data,
		role = data?.role.role;
	const bindings = useRoleBindings(id);
	const canReadBindings = useCanReadBindings();
	const orgs = useQuery({
		queryKey: [...cacheKey, "orgs"],
		enabled: mode === "operations" && can("iam:organization:view"),
		queryFn: () => api.get("/api/v1/admin/organizations"),
	});

	const roleEditable = can("iam:role:edit") && role?.kind !== "system";
	function updateDraft(next: typeof draft) {
		setDraft(next);
		setError("");
		if (!Object.keys(next).length) setVersion(undefined);
		else if (role && draftVersion === undefined) {
			select(role.id);
			setVersion(role.version);
		}
	}
	async function savePermissions(confirmed: boolean) {
		if (!id || !data?.canEditPermissions || busy || saving.current || draftVersion === undefined) return false;
		const conflict = "角色已更新，请重置草稿后重新配置。";
		if (data.role.role.version !== draftVersion) {
			setError(conflict);
			return false;
		}
		saving.current = true;
		setSubmitting(true);
		setError("");
		try {
			const rules = new Map(data.role.permissions.map((x) => [x.permissionCode, x]));
			for (const [code, value] of Object.entries(draft))
				if (value) rules.set(code, value);
				else rules.delete(code);
			await client.cancelQueries({ queryKey: detailKey });
			const saved = await api.put(
				"/api/v1/admin/roles/{id}/permissions",
				{ permissions: [...rules.values()], version: draftVersion, confirmed },
				{ path: { id } },
			);
			client.setQueryData<Workspace>(detailKey, (prev) => ({ ...(prev ?? data), role: saved }));
			updateDraft({});
			message.success("权限已保存并生效");
			return true;
		} catch (e) {
			if (e instanceof ApiError && e.status === 409) {
				void detail.refetch();
				setError(conflict);
			} else setError(e instanceof Error ? e.message : "保存失败，草稿已保留");
			return false;
		} finally {
			saving.current = false;
			setSubmitting(false);
		}
	}
	function choose(next: string) {
		setMobile(false);
		if (next === id) return;
		const change = () => {
			select(next);
			updateDraft({});
		};
		if (draftVersion !== undefined) modal.confirm({ title: "切换角色并放弃未保存的权限修改？", onOk: change });
		else change();
	}
	function editRole(fields: RoleFields) {
		return run(async () => {
			const name = fields.name.trim(),
				description = fields.description ?? "";
			if (roleEditor === "edit" && role)
				await api.patch(
					"/api/v1/admin/roles/{id}",
					{ name, description, enabled: role.enabled, delegable: role.delegable, version: role.version },
					{ path: { id: role.id } },
				);
			else {
				if (!me?.identity?.orgId) throw Error("当前身份不可用");
				const created = await api.post("/api/v1/admin/roles", {
					name,
					description,
					code: fields.code,
					orgId: me.identity.orgId,
					delegable: true,
				});
				select(created.role.id);
				setSearch("");
				setMode("menu");
			}
		}, cacheKey);
	}
	async function deleteRole() {
		if (!role) return;
		await run(async () => {
			await api.delete("/api/v1/admin/roles/{id}", { path: { id: role.id }, query: { version: role.version } });
			select(undefined);
			setSearch("");
		}, cacheKey);
	}
	const visible = (roles.data ?? []).filter((x) =>
		[x.code, x.name].some((v) => v.toLowerCase().includes(search.trim().toLowerCase())),
	);
	const navigation = (
		<aside className={styles.sidebar}>
			<header className={styles.row}>
				<h2>
					角色 <small>{roles.data?.length}</small>
				</h2>
				<Button
					type="primary"
					size="small"
					icon={<Icon name="PlusOutlined" />}
					disabled={busy || draftVersion !== undefined || !can("iam:role:edit")}
					onClick={() => {
						setMobile(false);
						setRoleEditor("new");
					}}
				>
					新建
				</Button>
			</header>
			<Input
				variant="filled"
				prefix={<Icon name="SearchOutlined" />}
				placeholder="搜索名称或编码"
				allowClear
				value={search}
				onChange={(e) => setSearch(e.target.value)}
			/>
			{roles.isLoading ? (
				<Skeleton active />
			) : visible.length ? (
				<ul className={styles.roleList}>
					{visible.map((x) => (
						<li key={x.id}>
							<Button
								block
								type="text"
								className={styles.role}
								disabled={busy}
								aria-pressed={id === x.id}
								onClick={() => choose(x.id)}
							>
								<span className={styles.roleCopy}>
									<span className={styles.roleTitle}>
										<strong>{x.name}</strong>
										{badge(x)}
									</span>
									<code>{x.code}</code>
								</span>
							</Button>
						</li>
					))}
				</ul>
			) : (
				<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
			)}
		</aside>
	);
	return (
		<main className={styles.workspace}>
			<QueryFailure
				error={roles.error ?? detail.error}
				retry={() => {
					void roles.refetch();
					if (id) void detail.refetch();
				}}
			/>
			<div className={styles.layout}>
				{navigation}
				<Drawer title="选择角色" placement="left" size="min(90vw,320px)" open={mobile} onClose={() => setMobile(false)}>
					{navigation}
				</Drawer>
				<div className={styles.mobile}>
					<Button type="text" icon={<Icon name="MenuOutlined" />} onClick={() => setMobile(true)}>
						切换角色
					</Button>
				</div>
				<section className={styles.panel} data-mode={mode}>
					{detail.isLoading ? (
						<Skeleton active />
					) : data && role ? (
						<>
							<header className={styles.detailHeader}>
								<div>
									<div className={styles.roleTitle}>
										<h2>{role.name}</h2>
										{badge(role)}
										{!role.enabled && <Tag>已停用</Tag>}
										{roleEditable && (
											<>
												<Button
													type="text"
													size="small"
													aria-label="编辑角色"
													disabled={busy || draftVersion !== undefined}
													icon={<Icon name="EditOutlined" />}
													onClick={() => setRoleEditor("edit")}
												/>
												<Popconfirm
													title={`删除「${role.name}」？`}
													description="仅可删除尚未分配给成员的自定义角色。"
													okText="删除"
													okButtonProps={{ danger: true }}
													onConfirm={deleteRole}
												>
													<Button
														type="text"
														size="small"
														disabled={busy || draftVersion !== undefined}
														aria-label="删除角色"
														icon={<Icon name="DeleteOutlined" />}
													/>
												</Popconfirm>
											</>
										)}
									</div>
									<p className="caption">{role.description || "暂无角色描述"}</p>
								</div>
								{canReadBindings && bindings.data && (
									<Button
										type="text"
										size="small"
										disabled={busy}
										onClick={() => setMode("members")}
										icon={<Icon name="TeamOutlined" />}
									>
										{bindings.data.byAccount.size} 名成员 <Icon name="RightOutlined" />
									</Button>
								)}
							</header>
							<Tabs
								className={styles.navigation}
								activeKey={mode}
								onChange={(key) => {
									if (key === "menu" || key === "operations" || key === "members") setMode(key);
								}}
								items={[
									{ key: "menu", label: "菜单配置", icon: <Icon name="MenuOutlined" />, disabled: busy },
									{
										key: "operations",
										label: draftVersion ? "权限配置 •" : "权限配置",
										icon: <Icon name="SafetyOutlined" />,
										disabled: busy,
									},
									...(canReadBindings
										? [{ key: "members", label: "角色成员", icon: <Icon name="TeamOutlined" />, disabled: busy }]
										: []),
								]}
							/>
							<div hidden={mode !== "operations"} className={styles.content}>
								{mode === "operations" && (
									<MenuOperations
										key={role.id}
										data={data}
										orgs={orgs.data ?? []}
										draft={draft}
										update={updateDraft}
										pending={busy}
										submit={savePermissions}
										error={permissionError}
									/>
								)}
							</div>
							{mode === "members" && canReadBindings && <RoleMembers roleId={role.id} />}
							{mode === "menu" && <MenuTree key={role.id} data={data} detailKey={detailKey} pending={busy} run={run} />}
						</>
					) : (
						!detail.error && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="请选择角色" />
					)}
				</section>
			</div>
			{roleEditor && (
				<ModalForm<RoleFields>
					open
					title="角色信息"
					width={560}
					mode={roleEditor === "new" ? "create" : "edit"}
					initialValues={roleEditor === "edit" ? role : {}}
					onClose={() => setRoleEditor(undefined)}
					onSubmit={editRole}
					schema={[
						{
							name: "name",
							label: "角色名称",
							type: "input",
							required: true,
							max: 100,
							placeholder: "例如：区域运营经理",
							rules: [{ whitespace: true, message: "请输入角色名称" }],
						},
						{
							name: "code",
							label: "角色编码",
							type: "input",
							required: true,
							disabled: roleEditor === "edit",
							max: 64,
							placeholder: "例如：REGION_OPS",
							tooltip: help(
								"角色编码",
								"系统用它区分角色，创建后不能修改。以大写字母开头，可包含数字和下划线，例如 REGION_OPS。",
							),
							pattern: /^[A-Z][A-Z0-9_]*$/,
							patternMessage: "请以大写字母开头，仅使用大写字母、数字和下划线",
							rules: [
								{
									validator: async (_, v) => {
										if (roleEditor === "new" && roles.data?.some((x) => x.code === v))
											throw Error("该编码已被其他角色使用");
									},
								},
							],
						},
						{
							name: "description",
							label: "角色描述",
							type: "textarea",
							max: 300,
							placeholder: "说明这个角色负责的工作",
							props: { rows: 3 },
						},
					]}
				/>
			)}
		</main>
	);
}
