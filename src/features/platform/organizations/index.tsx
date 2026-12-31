import { useQuery } from "@tanstack/react-query";
import {
	App,
	Avatar,
	Badge,
	Button,
	Checkbox,
	Drawer,
	Empty,
	Input,
	Modal,
	Result,
	Select,
	Space,
	Spin,
	Table,
	Tabs,
	Tag,
	Tooltip,
	Tree,
	type TreeDataNode,
	Typography,
} from "antd";
import { type Key, useState } from "react";
import { api } from "@/api/client";
import { type Department, DepartmentIcon } from "@/components/DepartmentPicker";
import { Icon } from "@/components/Icon";
import { ModalForm } from "@/components/ModalForm";
import { useMe, usePermissionCodes } from "@/session";
import { AccountActions } from "../accounts";
import { statuses } from "../accounts/actions";
import { usePlatformAction } from "../actions";
import { DirectoryEditor, type Edit } from "./DirectoryEditor";
import { descendants, directoryKey, type Employee, groupMembers, type Member, type Post } from "./directory";
import { RoleChips } from "./MemberRoles";
import { StaffRequests } from "./StaffRequests";
import styles from "./index.module.css";

function action(title: string, icon: string, click: () => void) {
	return (
		<Tooltip title={title}>
			<Button aria-label={title} type="text" size="small" icon={<Icon name={icon} />} onClick={click} />
		</Tooltip>
	);
}
function matches(query: string, ...fields: (string | null | undefined)[]) {
	return fields.join(" ").toLowerCase().includes(query.trim().toLowerCase());
}
function Sidebar({
	units,
	current,
	select,
	add,
}: {
	units: Department[];
	current: Department;
	select: (id: string) => void;
	add: (parent: string) => void;
}) {
	const [term, search] = useState("");
	const can = usePermissionCodes();
	const map = new Map(units.map((u) => [u.id, u]));
	const branches = new Map<string, Department[]>();
	for (const u of units) {
		const k = u.parentId && map.has(u.parentId) ? u.parentId : "";
		const list = branches.get(k) ?? [];
		list.push(u);
		branches.set(k, list);
	}
	const [expanded, expand] = useState<Key[]>(() => [...(branches.get("") ?? [])].map((x) => x.id));
	function nodes(parent: string): TreeDataNode[] {
		return (branches.get(parent) ?? []).flatMap((u) => {
			const children = nodes(u.id);
			if (term && !children.length && !matches(term, u.name, u.code)) return [];
			return [
				{
					key: u.id,
					children,
					title: (
						<div className={styles.twig} data-disabled={!u.enabled}>
							<DepartmentIcon unit={u} />
							<span title={u.name}>{u.name}</span>
							{can("iam:organization:edit") && u.enabled && (
								<button
									type="button"
									aria-label={`在${u.name}下新增部门`}
									onClick={(e) => {
										e.stopPropagation();
										add(u.id);
									}}
								>
									<Icon name="PlusOutlined" />
								</button>
							)}
						</div>
					),
				},
			];
		});
	}
	const [last, remember] = useState(current.id);
	const keys = new Set(expanded);
	if (current.id !== last) {
		remember(current.id);
		for (let p = current.parentId; p && !keys.has(p); p = map.get(p)?.parentId ?? null) keys.add(p);
		expand([...keys]);
		search("");
	}
	const tree = nodes("");
	return (
		<aside className={styles.sidebar}>
			<div className={styles.line}>
				<strong>
					部门 <small>{units.length}</small>
				</strong>
				{can("iam:organization:edit") && (
					<Button type="primary" size="small" icon={<Icon name="PlusOutlined" />} onClick={() => add(current.id)}>
						新建
					</Button>
				)}
			</div>
			<Input
				variant="filled"
				placeholder="搜索部门名称或编码"
				prefix={<Icon name="SearchOutlined" />}
				value={term}
				onChange={(e) => search(e.target.value)}
				allowClear
			/>
			<div className={styles.scroll}>
				{tree.length ? (
					<Tree
						blockNode
						selectedKeys={[current.id]}
						expandedKeys={term ? [...branches.keys()] : [...keys]}
						onExpand={expand}
						onSelect={(_, e) => select(String(e.node.key))}
						treeData={tree}
						switcherIcon={({ expanded }) => <Icon name={expanded ? "MinusSquareOutlined" : "PlusSquareOutlined"} />}
					/>
				) : (
					<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未找到部门" />
				)}
			</div>
		</aside>
	);
}

function EmployeeEditor({ employee, close }: { employee: Employee; close: () => void }) {
	const { run } = usePlatformAction();
	const { modal } = App.useApp();
	return (
		<ModalForm<{ name: string; status: string }>
			open
			title="编辑成员档案"
			mode="edit"
			onClose={close}
			initialValues={employee}
			schema={[
				{ name: "name", type: "input", label: "姓名", required: true, max: 100 },
				{
					name: "status",
					type: "select",
					label: "任用状态",
					required: true,
					options: [
						{ value: "active", label: "在职" },
						{ value: "left", label: "离职" },
					],
				},
			]}
			onSubmit={async ({ name, status }) => {
				if (status !== employee.status && !(await modal.confirm({ title: "确认变更任用状态？" }))) return false;
				return run(
					() =>
						api.patch(
							"/api/v1/admin/employees/{id}",
							{ name, status, version: employee.version },
							{ path: { id: employee.id } },
						),
					directoryKey,
				);
			}}
		/>
	);
}

export default function OrganizationsPage() {
	const can = usePermissionCodes(),
		me = useMe();
	const [selected, select] = useState(""),
		[mobile, drawer] = useState(false),
		[include, includeChildren] = useState(true),
		[keyword, search] = useState(""),
		[status, filter] = useState<string>(),
		[tab, setTab] = useState("members");
	const [edit, open] = useState<Edit>(),
		[personId, show] = useState<string>(),
		[employee, modify] = useState<Employee>(),
		[secret, password] = useState<string>();
	const [accounts, browse] = useState(false),
		[page, go] = useState(1),
		[accountTerm, findAccount] = useState("");
	const { run } = usePlatformAction();
	const { modal } = App.useApp();
	const orgs = useQuery({
		queryKey: [...directoryKey, "organizations"],
		enabled: can("iam:organization:view"),
		queryFn: () => api.get("/api/v1/admin/organizations"),
	});
	const units = orgs.data ?? [];
	const map = new Map(units.map((u) => [u.id, u]));
	const home = map.get(me?.identity?.orgId ?? "");
	const current = map.get(selected) ?? home ?? units[0];
	const admin = can("iam:account:view") && home?.type === "HQ";
	const combined = admin && can("iam:membership:view");
	const positions = useQuery({
		queryKey: [...directoryKey, "positions"],
		enabled: can("iam:position:view"),
		queryFn: () => api.get("/api/v1/admin/positions"),
	});
	const roleList = useQuery({
		queryKey: [...directoryKey, "roles"],
		enabled: can("iam:role:view"),
		queryFn: () => api.get("/api/v1/admin/roles"),
	});
	const members = useQuery({
		queryKey: [...directoryKey, "posts"],
		enabled: combined,
		queryFn: () => api.get("/api/v1/admin/member-posts"),
	});
	const scoped = useQuery({
		queryKey: [...directoryKey, "memberships"],
		enabled: !admin && can("iam:membership:view") && !!current,
		queryFn: () => api.get("/api/v1/admin/memberships"),
	});
	const employeeOrg = can("iam:membership:view") ? undefined : current?.id;
	const staff = useQuery({
		queryKey: [...directoryKey, "employees", employeeOrg],
		enabled: can("iam:employee:view"),
		queryFn: () => api.get("/api/v1/admin/employees", { query: employeeOrg ? { orgId: employeeOrg } : {} }),
	});
	const allAccounts = useQuery({
		queryKey: [...directoryKey, "accounts", page, accountTerm],
		enabled: admin && accounts,
		queryFn: () => api.get("/api/v1/admin/accounts", { query: { page, pageSize: 15, keyword: accountTerm } }),
	});
	const queries = [orgs, positions, roleList, members, staff, scoped];
	const failure = queries.find((q) => q.isError);
	if (failure)
		return (
			<Result
				status="error"
				title="成员与组织加载失败"
				subTitle={failure.error?.message}
				extra={<Button onClick={() => void failure.refetch()}>重试</Button>}
			/>
		);
	if (queries.some((q) => q.isLoading))
		return (
			<Spin tip="正在加载成员与组织…">
				<div style={{ height: 300 }} />
			</Spin>
		);
	if (!current) return <Empty description="暂无可查看的部门" />;
	const jobs = positions.data ?? [],
		roles = roleList.data ?? [],
		employees = staff.data ?? [];
	const scope = descendants(units, current.id, include);
	const people = groupMembers(members.data ?? [], employees);
	const person = people.find((p) => p.account.id === personId);
	const visible = people
		.map((p) => ({
			...p,
			posts: p.posts
				.filter((post) => scope.has(post.orgId))
				.sort((a, b) => Number(b.orgId === current.id) - Number(a.orgId === current.id)),
		}))
		.filter((p) => p.posts.length);
	const jobNames = new Map(jobs.map((j) => [j.id, j.name]));
	const roleNames = new Map(roles.map((r) => [r.id, r.name]));
	const jobLabel = (p: Post) => p.positionIds.map((id) => jobNames.get(id)).join("、");
	const list = visible.filter(
		(p) =>
			(!status || p.account.status === status) &&
			(!keyword ||
				matches(
					keyword,
					p.employee?.name,
					p.account.name,
					p.employee?.employeeNo,
					p.account.username,
					p.account.phoneMask,
					...p.posts.flatMap((post) => [jobLabel(post), ...post.roleIds.map((r) => roleNames.get(r))]),
				)),
	);
	const jobCounts = new Map<string, number>();
	for (const p of visible)
		for (const post of p.posts) for (const id of post.positionIds) jobCounts.set(id, (jobCounts.get(id) ?? 0) + 1);
	const positionsHere = jobs.filter((j) => scope.has(j.orgId));
	const assign =
		combined &&
		["membership:assign", "membership:edit", "position:view", "role:view", "role:grant"].every((k) => can(`iam:${k}`));
	const create =
		assign && ["account:create", "account:password", "employee:edit", "employee:view"].every((k) => can(`iam:${k}`));
	const canEdit = (p: Member) => p.account.id !== me?.account.id && p.account.status !== "closed";
	function choose(id: string) {
		select(id);
		drawer(false);
		search("");
		filter(undefined);
	}
	const nav = (
		<Sidebar units={units} current={current} select={choose} add={(parent) => open({ type: "department", parent })} />
	);
	const personName = (p: Member) => p.employee?.name ?? p.account.name;
	const identity = (p: Member) => (
		<span className={styles.person}>
			<Avatar size={32}>{personName(p).slice(-2)}</Avatar>
			<span>
				<b>{personName(p)}</b>
				<small>{p.employee?.employeeNo ?? p.account.username}</small>
			</span>
		</span>
	);
	const badge = (s: string) => (
		<Badge status={s === "active" ? "success" : s === "pending" ? "warning" : "default"} text={statuses[s] ?? s} />
	);
	const editPost = (person: Member, post: Post) =>
		assign &&
		post.complete &&
		canEdit(person) &&
		action("编辑任职", "EditOutlined", () => open({ type: "member", person, post }));
	const staffIds = new Set(
		scoped.data
			?.filter(
				(p) =>
					scope.has(p.orgId) &&
					!p.revokedAt &&
					Date.parse(p.validFrom) <= Date.now() &&
					(!p.validUntil || Date.parse(p.validUntil) > Date.now()),
			)
			.map((p) => p.accountId),
	);
	const tabs = [
		...(admin || can("iam:employee:view") ? [{ key: "members", label: "成员" }] : []),
		...(can("iam:position:view") ? [{ key: "jobs", label: "岗位" }] : []),
		...(can("iam:membership:view") ? [{ key: "requests", label: "人员申请" }] : []),
	];
	const active = tabs.find((t) => t.key === tab)?.key ?? tabs[0]?.key;
	return (
		<main className={styles.layout}>
			{nav}
			<Drawer title="选择部门" placement="left" size={304} open={mobile} onClose={() => drawer(false)}>
				{nav}
			</Drawer>
			<section className={styles.panel}>
				<header>
					<div className={styles.line}>
						<div className={styles.title}>
							<Button className={styles.mobile} size="small" onClick={() => drawer(true)}>
								部门
							</Button>
							<h2>{current.name}</h2>
							{!current.enabled && <Tag>已停用</Tag>}
							{can("iam:organization:edit") &&
								action("编辑部门", "EditOutlined", () =>
									open({ type: "department", row: current, parent: current.parentId ?? "" }),
								)}
							{current.type === "STORE" && can("iam:organization:edit") && (
								<Button size="small" onClick={() => open({ type: "store" })}>
									门店资料
								</Button>
							)}
						</div>
						<Checkbox
							disabled={!!employeeOrg && active === "members"}
							checked={include && !(employeeOrg && active === "members")}
							onChange={(e) => includeChildren(e.target.checked)}
						>
							包含下级部门
						</Checkbox>
					</div>
					<div className={styles.meta}>
						<code>{current.code}</code>
						{combined && (
							<>
								<i />
								{visible.length} 位成员
							</>
						)}
						{positions.data && (
							<>
								<i />
								{positionsHere.length} 个岗位
							</>
						)}
					</div>
				</header>
				<Tabs
					items={tabs}
					activeKey={active}
					onChange={(v) => {
						setTab(v);
						search("");
						filter(undefined);
					}}
				/>
				<div className={styles.scroll}>
					{active === "requests" ? (
						<StaffRequests orgs={units} orgId={current.id} scope={scope} />
					) : active ? (
						<>
							<div className={styles.toolbar}>
								<Input
									prefix={<Icon name="SearchOutlined" />}
									allowClear
									value={keyword}
									onChange={(e) => search(e.target.value)}
									placeholder={active === "jobs" ? "搜索岗位名称或编码" : "搜索姓名、工号、账号或岗位"}
								/>
								{active === "members" ? (
									<>
										{combined && (
											<Select
												allowClear
												placeholder="账号状态"
												value={status}
												onChange={filter}
												options={Object.entries(statuses).map(([value, label]) => ({ value, label }))}
											/>
										)}
										{admin && <Button onClick={() => browse(true)}>全部账号</Button>}
										{create && (
											<Button
												type="primary"
												icon={<Icon name="PlusOutlined" />}
												onClick={() => open({ type: "member" })}
											>
												新增成员
											</Button>
										)}
									</>
								) : (
									can("iam:position:edit") && (
										<Button type="primary" icon={<Icon name="PlusOutlined" />} onClick={() => open({ type: "job" })}>
											新增岗位
										</Button>
									)
								)}
							</div>
							{active === "jobs" ? (
								<Table
									size="small"
									rowKey="id"
									scroll={{ x: 650 }}
									dataSource={positionsHere.filter((j) =>
										matches(keyword, j.name, j.code, roleNames.get(j.suggestedRoleId ?? "")),
									)}
									pagination={{ hideOnSinglePage: true, pageSize: 15 }}
									columns={[
										{
											title: "岗位",
											render: (_, j) => (
												<>
													{j.name}
													<small>{j.code}</small>
												</>
											),
										},
										{ title: "所属部门", render: (_, j) => map.get(j.orgId)?.name },
										{ title: "建议角色", render: (_, j) => roleNames.get(j.suggestedRoleId ?? "") ?? "—" },
										{
											title: "任职人数",
											render: (_, j) => (combined ? (jobCounts.get(j.id) ?? 0) : "—"),
										},
										{
											title: "状态",
											render: (_, j) => (
												<Badge status={j.enabled ? "success" : "default"} text={j.enabled ? "启用" : "已停用"} />
											),
										},
										{
											title: "操作",
											render: (_, j) =>
												can("iam:position:edit") && (
													<Space>{action("编辑岗位", "EditOutlined", () => open({ type: "job", row: j }))}</Space>
												),
										},
									]}
								/>
							) : combined ? (
								<Table<Member>
									size="small"
									scroll={{ x: 790 }}
									dataSource={list}
									rowKey={(p) => p.account.id}
									pagination={{ hideOnSinglePage: true, pageSize: 15 }}
									columns={[
										{
											title: "成员",
											render: (_, p) => (
												<button type="button" className={styles.name} onClick={() => show(p.account.id)}>
													{identity(p)}
												</button>
											),
										},
										{
											title: "部门 / 岗位",
											render: (_, p) => (
												<button className={styles.name} type="button" onClick={() => show(p.account.id)}>
													{map.get(p.posts[0].orgId)?.name} {p.posts.length > 1 && <Tag>+{p.posts.length - 1}</Tag>}
													<small>{jobLabel(p.posts[0])}</small>
												</button>
											),
										},
										{
											title: "角色",
											width: "23%",
											render: (_, p) =>
												p.posts[0].roleIds.length ? <RoleChips roles={roles} access={p.posts[0]} /> : "—",
										},
										{
											title: "账号",
											render: (_, p) => (
												<>
													{p.account.username}
													<small>{p.account.phoneMask}</small>
												</>
											),
										},
										{ title: "账号状态", render: (_, p) => badge(p.account.status) },
										{
											title: "操作",
											width: 86,
											render: (_, p) => (
												<Space size={2}>
													{editPost(p, p.posts[0])}
													{action("成员详情", "MoreOutlined", () => show(p.account.id))}
												</Space>
											),
										},
									]}
								/>
							) : (
								<Table
									rowKey="id"
									size="small"
									dataSource={employees.filter(
										(e) => (!!employeeOrg || staffIds.has(e.accountId ?? "")) && matches(keyword, e.name, e.employeeNo),
									)}
									columns={[
										{ title: "姓名", dataIndex: "name" },
										{ title: "工号", dataIndex: "employeeNo" },
										{
											title: "操作",
											render: (_, e) =>
												can("iam:employee:edit") && (
													<Button type="link" onClick={() => modify(e)}>
														编辑
													</Button>
												),
										},
									]}
								/>
							)}
						</>
					) : (
						<Empty />
					)}
				</div>
			</section>
			<Drawer title="成员详情" size={456} open={!!person} onClose={() => show(undefined)}>
				{person && (
					<div className={styles.profile}>
						<div className={styles.line}>
							{identity(person)}
							{badge(person.account.status)}
						</div>
						<h3>账号信息</h3>
						{person.account.username} · {person.account.phoneMask ?? "未绑定手机"}
						<AccountActions row={person.account} />
						{person.employee && (
							<h3>
								成员档案 · {person.employee.status === "left" ? "离职" : "在职"}
								{can("iam:employee:edit") && action("编辑档案", "EditOutlined", () => modify(person.employee))}
							</h3>
						)}
						<h3>
							任职与角色
							{assign && canEdit(person) && (
								<Button size="small" onClick={() => open({ type: "member", person })}>
									新增任职
								</Button>
							)}
						</h3>
						{person.posts.map((post) => (
							<div className={styles.post} key={post.id}>
								<div className={styles.line}>
									<b>{map.get(post.orgId)?.name}</b>
									<Space>
										{editPost(person, post)}
										{canEdit(person) && assign && post.complete && (
											<Button size="small" onClick={() => open({ type: "member", person, post, transfer: true })}>
												调动
											</Button>
										)}
										{canEdit(person) && can("iam:membership:edit") && (
											<Button
												danger
												type="text"
												size="small"
												onClick={() =>
													modal.confirm({
														title: "确认结束该部门任职？",
														content: "成员将失去该任职下的全部角色和页面访问权限。",
														okButtonProps: { danger: true },
														onOk: async () => {
															if (
																!(await run(
																	() =>
																		api.patch(
																			"/api/v1/admin/memberships/{id}",
																			{ version: post.version, revoked: true, positionIds: [] },
																			{ path: { id: post.id } },
																		),
																	directoryKey,
																))
															)
																throw Error("结束失败");
														},
													})
												}
											>
												结束任职
											</Button>
										)}
									</Space>
								</div>
								<small>{jobLabel(post)}</small>
								<RoleChips roles={roles} access={post} />
							</div>
						))}
					</div>
				)}
			</Drawer>
			<Drawer open={accounts} title="全部账号" size={560} onClose={() => browse(false)}>
				<Input.Search
					allowClear
					placeholder="搜索姓名或登录账号"
					onSearch={(v) => {
						go(1);
						findAccount(v);
					}}
				/>
				<Table
					size="small"
					locale={{
						emptyText: allAccounts.isError ? (
							<Button onClick={() => void allAccounts.refetch()}>加载失败，重试</Button>
						) : (
							<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
						),
					}}
					loading={allAccounts.isLoading}
					rowKey="id"
					dataSource={allAccounts.data?.items ?? []}
					pagination={{
						current: page,
						total: allAccounts.data?.total ?? 0,
						pageSize: 15,
						onChange: go,
						showSizeChanger: false,
					}}
					columns={[
						{
							title: "账号",
							render: (_, a) => (
								<>
									{a.name}
									<small>{a.username}</small>
								</>
							),
						},
						{ title: "状态", render: (_, a) => badge(a.status) },
						{
							title: "操作",
							render: (_, a) => (
								<>
									<AccountActions row={a} />
									{assign && a.id !== me?.account.id && a.status !== "closed" && (
										<Button
											type="link"
											onClick={() =>
												open({
													type: "member",
													person: people.find((p) => p.account.id === a.id) ?? {
														account: a,
														posts: [],
														employee: undefined,
													},
												})
											}
										>
											新增任职
										</Button>
									)}
								</>
							),
						},
					]}
				/>
			</Drawer>
			{employee && <EmployeeEditor employee={employee} close={() => modify(undefined)} />}
			{edit && (
				<DirectoryEditor
					data={{ units, jobs, roles }}
					current={current}
					edit={edit}
					close={() => open(undefined)}
					select={choose}
					secret={password}
				/>
			)}
			<Modal
				title="成员已创建，请安全转交临时密码"
				open={!!secret}
				footer={null}
				onCancel={() => password(undefined)}
				destroyOnHidden
			>
				<Typography.Text copyable>{secret}</Typography.Text>
			</Modal>
		</main>
	);
}
