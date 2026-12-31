import { useQuery } from "@tanstack/react-query";
import { App, Form, Result, Spin } from "antd";
import { api } from "@/api/client";
import type { Department } from "@/components/DepartmentPicker";
import type { FormField } from "@/components/FormPro";
import { ModalForm } from "@/components/ModalForm";
import { issue } from "../accounts/actions";
import { usePlatformAction } from "../actions";
import {
	type Directory,
	departmentField,
	descendants,
	directoryKey,
	type Job,
	type Member,
	type Post,
	suggestedRoles,
} from "./directory";
import { type Access, MemberRoles, RoleChips } from "./MemberRoles";

export type Edit =
	| { type: "department"; row?: Department; parent: string }
	| { type: "job"; row?: Job }
	| { type: "member"; person?: Member; post?: Post; transfer?: boolean }
	| { type: "store" };
type Props = {
	data: Directory;
	current: Department;
	edit: Edit;
	close: () => void;
	select: (id: string) => void;
	secret: (s: string) => void;
};
function basics(label: string, editing: boolean): FormField[] {
	return [
		{ name: "name", type: "input", label: `${label}名称`, required: true, max: 100 },
		{
			name: "code",
			type: "input",
			label: `${label}编码`,
			required: true,
			disabled: editing,
			max: 64,
			tooltip: `用于识别${label}，创建后不可修改。`,
		},
	];
}
const status: FormField = { name: "enabled", type: "switch", label: "启用" };
export function DirectoryEditor(props: Props) {
	const { data, edit, current, close, select } = props;
	const { run } = usePlatformAction();
	const { modal } = App.useApp();
	if (edit.type === "member") return <MemberEditor {...props} edit={edit} />;
	if (edit.type === "store") return <StoreEditor {...props} />;
	const row = edit.row;
	async function confirmChange(enabled: boolean, parentId = row && "parentId" in row ? row.parentId : null) {
		if (row?.enabled && !enabled)
			return modal.confirm({ title: `确认停用「${row.name}」？`, okButtonProps: { danger: true } });
		if (row && "parentId" in row && row.parentId !== parentId)
			return modal.confirm({ title: "确认调整上级部门？", content: "该部门及下级部门的管理范围可能发生变化。" });
		return true;
	}
	if (edit.type === "job")
		return <JobEditor data={data} current={current} close={close} job={edit.row} confirmChange={confirmChange} />;
	const unit = edit.row;
	const excluded = unit ? descendants(data.units, unit.id) : new Set();
	return (
		<ModalForm<{ name: string; code: string; enabled: boolean; parentId: string; icon?: string }>
			open
			mode={unit ? "edit" : "create"}
			title={unit ? "编辑部门" : "新建部门"}
			onClose={close}
			initialValues={{
				name: unit?.name ?? "",
				code: unit?.code ?? "",
				parentId: unit?.parentId ?? edit.parent,
				enabled: unit?.enabled ?? true,
				icon: unit?.icon ?? "",
			}}
			schema={[
				...basics("部门", !!unit),
				...(unit?.type === "HQ"
					? []
					: [
							departmentField(data.units, "parentId", "上级部门", {
								props: { allowed: data.units.filter((u) => u.enabled && !excluded.has(u.id)).map((u) => u.id) },
							}),
						]),
				{
					name: "icon",
					type: "icon",
					label: "部门图标",
					tooltip: "用于部门树和部门选择器。清除后恢复默认图标。",
					wide: true,
					placeholder: "选填，留空使用默认图标",
				},
				...(unit ? [status] : []),
			]}
			onSubmit={async ({ name, code, enabled, parentId, icon }) => {
				const parent = unit?.type === "HQ" ? null : parentId;
				if (!(await confirmChange(enabled, parent))) return false;
				const body = { name, ...(icon ? { icon } : {}) };
				return run(async () => {
					if (unit)
						await api.patch(
							"/api/v1/admin/organizations/{id}",
							{ ...body, parentId: parent, enabled, version: unit.version },
							{ path: { id: unit.id } },
						);
					else select((await api.post("/api/v1/admin/organizations", { ...body, parentId, code })).id);
				}, directoryKey);
			}}
		/>
	);
}

function JobEditor({
	data,
	current,
	close,
	job,
	confirmChange,
}: {
	data: Directory;
	current: Department;
	close: () => void;
	job: Job | undefined;
	confirmChange: (enabled: boolean) => Promise<boolean>;
}) {
	const { run } = usePlatformAction();
	const [form] = Form.useForm<{
		name: string;
		code: string;
		enabled: boolean;
		orgId: string;
		suggestedRoleId?: string | undefined;
	}>();
	const org = Form.useWatch("orgId", form);
	const initial = job?.orgId ?? current.id;
	return (
		<ModalForm
			open
			form={form}
			title={job ? "编辑岗位" : "新建岗位"}
			mode={job ? "edit" : "create"}
			onClose={close}
			initialValues={
				job ? { ...job, suggestedRoleId: job.suggestedRoleId ?? undefined } : { orgId: initial, enabled: true }
			}
			schema={[
				...basics("岗位", !!job),
				departmentField(data.units, "orgId", "所属部门", {
					disabled: !!job,
					props: { onChange: () => form.setFieldValue("suggestedRoleId", undefined) },
				}),
				{
					name: "suggestedRoleId",
					label: "建议角色",
					type: "select",
					wide: true,
					placeholder: "选填",
					tooltip: "为成员选择该岗位时自动带出，可单独调整。修改建议不会改变已授权的成员。",
					options: suggestedRoles(data, org ?? initial).map((r) => ({ value: r.id, label: r.name })),
				},
				...(job ? [status] : []),
			]}
			onSubmit={async ({ enabled, name, code, orgId, suggestedRoleId }) => {
				if (!(await confirmChange(enabled))) return false;
				const body = { name, ...(suggestedRoleId ? { suggestedRoleId } : {}) };
				return run(async () => {
					if (job)
						await api.patch(
							"/api/v1/admin/positions/{id}",
							{ ...body, enabled, version: job.version },
							{ path: { id: job.id } },
						);
					else await api.post("/api/v1/admin/positions", { ...body, orgId, code });
				}, directoryKey);
			}}
		/>
	);
}
type Values = {
	name: string;
	username: string;
	phone: string;
	employeeNo: string;
	orgId: string;
	position: string | string[];
	access: Access;
};
function MemberEditor({
	data,
	current,
	close,
	secret,
	edit,
}: Omit<Props, "edit"> & { edit: Extract<Edit, { type: "member" }> }) {
	const { person, post, transfer } = edit;
	const { modal } = App.useApp();
	const { run } = usePlatformAction();
	const [form] = Form.useForm<Values>();
	const permitted = data.units
		.filter((u) => u.enabled && !person?.posts.some((p) => p.orgId === u.id && (transfer || p.id !== post?.id)))
		.map((u) => u.id);
	const initial = transfer ? "" : (post?.orgId ?? (permitted.includes(current.id) ? current.id : ""));
	const orgId = Form.useWatch("orgId", form) ?? initial;
	const existing = transfer ? undefined : post;
	const many = !!existing && existing.positionIds.length > 1;
	const jobs = data.jobs.filter((j) => j.orgId === orgId && (j.enabled || existing?.positionIds.includes(j.id)));
	const roles = suggestedRoles(data, orgId);
	for (const r of data.roles) if (existing?.roleIds.includes(r.id) && !roles.includes(r)) roles.push(r);
	const title = !person ? "新建成员" : transfer ? "调动部门" : post ? "编辑任职" : "新增任职";
	const fields: FormField[] = person
		? []
		: [
				{ type: "input", name: "name", label: "姓名", max: 100, required: true },
				{ type: "input", name: "employeeNo", label: "工号", max: 64, required: true },
				{
					type: "input",
					name: "username",
					label: "登录账号",
					required: true,
					pattern: /^[A-Za-z0-9_.-]{4,64}$/,
					patternMessage: "请输入 4 至 64 位字母、数字、点、下划线或短横线",
				},
				{ type: "mobile", name: "phone", label: "预留手机号", required: true },
			];
	return (
		<ModalForm<Values>
			open
			form={form}
			title={title + (person ? ` · ${person.account.name}` : "")}
			onClose={close}
			mode={post ? "edit" : "create"}
			initialValues={{
				orgId: initial,
				...(existing
					? {
							position: many ? existing.positionIds : existing.positionIds[0],
							...(existing.roleIds.length
								? {
										access: { roleIds: existing.roleIds, defaultRoleId: existing.defaultRoleId ?? existing.roleIds[0] },
									}
								: {}),
						}
					: {}),
			}}
			schema={[
				...fields,
				departmentField(data.units, "orgId", transfer ? "调入部门" : "所属部门", {
					disabled: !!existing,
					props: {
						allowed: permitted,
						onChange: () => {
							form.setFieldValue("position", undefined);
							form.setFieldValue("access", undefined);
						},
					},
				}),
				{
					name: "position",
					label: "岗位",
					type: many ? "multiSelect" : "select",
					wide: true,
					required: true,
					disabled: !orgId,
					options: jobs.map((j) => ({ value: j.id, label: j.name })),
					props: {
						notFoundContent: "该部门暂无岗位，请先新建岗位",
						onChange: (id: string | string[]) => {
							if (Array.isArray(id) || existing) return;
							const r = jobs.find((j) => j.id === id)?.suggestedRoleId;
							if (r && roles.some((role) => role.id === r))
								form.setFieldValue("access", { roleIds: [r], defaultRoleId: r });
							else form.setFieldValue("access", undefined);
						},
					},
				},
				{
					name: "access",
					label: "角色",
					type: "roles",
					wide: true,
					required: true,
					tooltip: "可选择多个角色，点击已选角色或星标设置默认角色。",
					disabledWhen: (v) => !v.position,
					render: ({ disabled }) => <MemberRoles disabled={disabled} roles={roles} />,
				},
			]}
			onSubmit={async ({ position, access, orgId, ...info }) => {
				if (!access?.defaultRoleId) return false;
				const assignment = {
					orgId,
					roleIds: access.roleIds,
					defaultRoleId: access.defaultRoleId,
					positionIds: Array.isArray(position) ? position : [position],
					confirmed: true,
				};
				if (
					!(await modal.confirm({
						title: `确认${title}？`,
						content: (
							<>
								<p>
									{person?.account.name ?? info.name} · {data.units.find((u) => u.id === orgId)?.name}
								</p>
								<RoleChips roles={roles} access={access} />
								<p>{transfer ? "原部门任职将结束，" : ""}角色授权保存后立即生效。</p>
							</>
						),
					}))
				)
					return false;
				return run(async () => {
					if (person)
						await api.post("/api/v1/admin/member-posts", {
							accountId: person.account.id,
							membershipId: post?.id ?? null,
							version: post?.version ?? 1,
							assignment,
						});
					else {
						const created = await api.post("/api/v1/admin/members", { ...info, assignment });
						try {
							secret(await issue(created.authorization));
						} catch {
							modal.warning({
								title: "成员已创建，临时密码签发失败",
								content: "请在成员详情中重新签发密码，无需重复创建。",
							});
						}
					}
				}, directoryKey);
			}}
		/>
	);
}

const links = [
	["operates", "经营主体", ["HQ", "FRANCHISE"], false],
	["manages", "运营归属", ["HQ", "REGION", "PROVINCE", "CITY"], false],
	["food_safety", "食安管理", ["HQ", "REGION", "PROVINCE", "CITY"], true],
	["supplies", "供货单位", ["FACTORY", "WAREHOUSE"], true],
] as const;
function StoreEditor({ current, data, close }: Props) {
	const { modal } = App.useApp();
	const { run } = usePlatformAction();
	const query = useQuery({
		queryKey: [...directoryKey, "relations"],
		queryFn: () => api.get("/api/v1/admin/organization-relations"),
	});
	const before = query.data?.filter((r) => r.targetId === current.id && !r.validUntil) ?? [];
	const initial: Record<string, string | string[]> = {};
	const schema = links.map(([name, label, kinds, multiple]) => {
		const ids = before.filter((r) => r.type === name).map((r) => r.sourceId);
		if (ids.length) initial[name] = multiple ? ids : ids[0];
		return departmentField(data.units, name, label, {
			required: false,
			props: {
				multiple,
				allowed: data.units.filter((u) => u.enabled && kinds.some((k) => k === u.type)).map((u) => u.id),
			},
		});
	});
	return (
		<ModalForm<Record<string, string | string[]>>
			open
			title={`门店资料 · ${current.name}`}
			mode={query.data ? "edit" : "view"}
			onClose={close}
			key={query.status}
			schema={query.data ? schema : []}
			intro={query.isError ? <Result status="error" title="加载失败" /> : query.isPending ? <Spin /> : null}
			initialValues={initial}
			onSubmit={async (values) => {
				if (!query.data || !(await modal.confirm({ title: "确认更新门店的管理范围？" }))) return false;
				return run(
					() =>
						api.put(
							"/api/v1/admin/organizations/{id}/store-links",
							{
								previousIds: before.map((r) => r.id),
								links: links.flatMap(([type]) =>
									[values[type]]
										.flat()
										.filter(Boolean)
										.map((sourceId) => ({ type, targetId: current.id, sourceId })),
								),
							},
							{ path: { id: current.id } },
						),
					directoryKey,
				);
			}}
		/>
	);
}
