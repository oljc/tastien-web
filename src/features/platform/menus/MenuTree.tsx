import { useQueryClient } from "@tanstack/react-query";
import { App, Button, Empty, Form, Input, Popconfirm, Tooltip, Tree } from "antd";
import type { DataNode } from "antd/es/tree";
import { useRef, useState } from "react";
import { ApiError, api } from "@/api/client";
import { getModule } from "@/app/modules";
import { Icon } from "@/components/Icon";
import { ModalForm } from "@/components/ModalForm";
import type { components } from "@/types/openapi";
import type { usePlatformAction } from "../actions";
import { help } from "./menu-help";
import styles from "./index.module.css";

type Workspace = components["schemas"]["RoleMenuWorkspace"];
type Node = Workspace["menu"]["nodes"][number];
type Fields = {
	name: string;
	parent: string;
	component?: string | undefined;
	path?: string | undefined;
	icon?: string | undefined;
	order: number;
	visible: boolean;
};
export function MenuTree({
	data,
	detailKey,
	pending,
	run,
}: {
	data: Workspace;
	detailKey: readonly unknown[];
	pending: boolean;
	run: ReturnType<typeof usePlatformAction>["run"];
}) {
	const { modal } = App.useApp(),
		client = useQueryClient();
	const { nodes, version, roleId: id } = data.menu;
	const writable = data.canEditMenu;
	const [find, search] = useState("");
	const [closed, fold] = useState<React.Key[]>([]);
	const [edit, set] = useState<Node>();
	const [form] = Form.useForm<Fields>();
	const previous = useRef<string | null>(null);
	const lock = useRef(false);
	const editorVersion = useRef(version);
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const groups = new Map<string | null, Node[]>();
	for (const n of nodes) {
		const list = groups.get(n.parentId) ?? [];
		list.push(n);
		groups.set(n.parentId, list);
	}
	for (const list of groups.values()) list.sort((a, b) => a.sortOrder - b.sortOrder);
	const children = (p: string | null) => groups.get(p) ?? [];
	function parents(n: Node): Node[] {
		const p = n.parentId && byId.get(n.parentId);
		return p ? [p, ...parents(p)] : [];
	}
	function branch(n: Node): Node[] {
		return [n, ...children(n.id).flatMap(branch)];
	}
	async function save(upserts: Node[], removedIds: string[] = []) {
		if (!writable || pending || lock.current) return false;
		if (!upserts.length && !removedIds.length) return true;
		lock.current = true;
		try {
			return await run(async () => {
				await client.cancelQueries({ queryKey: detailKey });
				const changed = new Map(upserts.map((n) => [n.id, n]));
				const removed = new Set(removedIds);
				const next = nodes
					.filter((n) => !removed.has(n.id))
					.map((n) => changed.get(n.id) ?? n)
					.concat(upserts.filter((n) => !byId.has(n.id)));
				if (data.role.role.code === "SUPER_ADMIN") {
					const visible = new Map(next.map((n) => [n.id, n]));
					function shown(n: Node | undefined): boolean {
						return !!n && n.enabled && n.visible && (!n.parentId || shown(visible.get(n.parentId)));
					}
					if (!next.some((n) => n.componentKey === "menus" && shown(n)))
						throw Error("需保留超级管理员可见的角色与菜单入口");
				}
				try {
					const revision = await api.patch(
						"/api/v1/admin/roles/{id}/menus",
						{ version, upserts, removedIds },
						{ path: { id } },
					);
					client.setQueryData<Workspace>(detailKey, (current) =>
						current && current.menu.version > revision.version
							? current
							: { ...(current ?? data), menu: { roleId: id, version: revision.version, nodes: next } },
					);
				} catch (e) {
					if (e instanceof ApiError && e.status === 409) {
						set(undefined);
						await client.invalidateQueries({ queryKey: detailKey });
						throw Error("菜单发生冲突，已重新加载，请核对后重试。");
					}
					throw e;
				}
			});
		} finally {
			lock.current = false;
		}
	}
	async function move(n: Node, p: string | null, index: number) {
		const old = byId.get(n.id);
		const siblings = children(p).filter((x) => x.id !== n.id);
		const at = Math.min(siblings.length, Math.max(0, index));
		let changes: Node[];
		if (old && old.parentId === p && children(p).indexOf(old) === at) {
			if (old === n) return true;
			changes = [n];
		} else {
			const left = siblings[at - 1]?.sortOrder,
				right = siblings[at]?.sortOrder;
			const rank =
				right === undefined ? (left ?? 0) + 10 : left === undefined ? right - 10 : Math.floor((left + right) / 2);
			if (rank >= 0 && rank <= 2147483647 && (left === undefined || rank > left)) {
				changes = [{ ...n, parentId: p, sortOrder: rank }];
			} else {
				siblings.splice(at, 0, { ...n, parentId: p });
				changes = siblings.flatMap((x, i) =>
					x.id === n.id || x.sortOrder !== (i + 1) * 10 ? [{ ...x, sortOrder: (i + 1) * 10 }] : [],
				);
			}
		}
		if (!(await save(changes))) return false;
		const parent = p && byId.get(p);
		if (parent) {
			const keys = new Set(branchToRoot(parent));
			fold(closed.filter((k) => !keys.has(String(k))));
		}
		search("");
		return true;
	}
	function branchToRoot(n: Node) {
		return [n, ...parents(n)].map((x) => x.id);
	}
	function open(n: Node) {
		editorVersion.current = version;
		previous.current = n.componentKey;
		set(n);
	}
	function add(p: string | null) {
		open({
			id: crypto.randomUUID(),
			name: "",
			kind: "group",
			parentId: p,
			visible: true,
			enabled: true,
			sortOrder: 0,
			icon: "FolderOutlined",
			componentKey: null,
			path: null,
			routeName: null,
		});
	}
	const term = find.trim().toLowerCase();
	function tree(p: string | null, all = false, hidden = false): DataNode[] {
		return children(p).flatMap((n) => {
			const show = all || [n.name, n.path ?? ""].some((x) => x.toLowerCase().includes(term));
			const muted = hidden || !n.visible;
			const sub = tree(n.id, show, muted);
			if (!show && !sub.length) return [];
			const action = hidden ? "上级目录已隐藏" : muted ? "在侧栏显示" : "从侧栏隐藏";
			return [
				{
					key: n.id,
					isLeaf: !sub.length,
					children: sub,
					title: (
						<div className={styles.treeRow}>
							<button
								type="button"
								className={styles.label}
								disabled={pending}
								data-muted={muted}
								onClick={() => open(n)}
							>
								<Icon size={16} name={n.icon || (n.componentKey ? "FileOutlined" : "FolderOutlined")} />
								<span>{n.name}</span>
								{n.path ? <code>{n.path}</code> : <small>{children(n.id).length || "空目录"}</small>}
							</button>
							{writable && (
								<div className={styles.treeActions}>
									<Tooltip title={`编辑${n.name}`}>
										<Button
											size="small"
											type="text"
											disabled={pending}
											aria-label={`编辑${n.name}`}
											icon={<Icon name="EditOutlined" />}
											onClick={() => open(n)}
										/>
									</Tooltip>
									<Tooltip title={action}>
										<Button
											type="text"
											size="small"
											aria-label={`${n.name} · ${action}`}
											aria-pressed={!muted}
											disabled={pending || hidden}
											icon={<Icon name={muted ? "EyeInvisibleOutlined" : "EyeOutlined"} />}
											onClick={() => void save([{ ...n, visible: !n.visible }])}
										/>
									</Tooltip>
									{!n.componentKey && (
										<Tooltip title="新增子级">
											<Button
												type="text"
												size="small"
												disabled={pending}
												aria-label={`新增子级 ${n.name}`}
												icon={<Icon name="PlusOutlined" />}
												onClick={() => add(n.id)}
											/>
										</Tooltip>
									)}
									<Popconfirm
										title={`删除「${n.name}」？`}
										description={() => {
											const pages = branch(n)
												.filter((x) => x.componentKey)
												.map((x) => x.name);
											return (
												<div className={styles.impact}>
													{pages.length
														? `该角色将失去「${pages.join("」、「")}」页面访问入口。`
														: "将删除该目录及其子目录。"}
												</div>
											);
										}}
										okText="删除"
										okButtonProps={{ danger: true }}
										onConfirm={() =>
											save(
												[],
												branch(n).map((x) => x.id),
											)
										}
									>
										<Button
											type="text"
											size="small"
											aria-label={`删除${n.name}`}
											disabled={pending}
											icon={<Icon name="DeleteOutlined" />}
										/>
									</Popconfirm>
								</div>
							)}
						</div>
					),
				},
			];
		});
	}
	const treeData = tree(null);
	const expandable = nodes.filter((x) => children(x.id).length).map((x) => x.id);
	const original = edit && byId.get(edit.id);
	const locked = edit && children(edit.id).length > 0;
	function bind(key?: string | undefined) {
		const page = getModule(key),
			before = getModule(previous.current);
		previous.current = key ?? null;
		const values = form.getFieldsValue(true);
		form.setFieldsValue({
			path: page && (!values.path || values.path === before?.path) ? page.path : page ? values.path : undefined,
			name: page && (!values.name || values.name === before?.title) ? page.title : values.name,
			icon:
				!values.icon || values.icon === "FolderOutlined" || values.icon === before?.icon
					? (page?.icon ?? "FolderOutlined")
					: values.icon,
		});
	}
	async function submit(v: Fields) {
		if (!edit) return false;
		if (editorVersion.current !== version) {
			modal.warning({ title: "菜单已更新", content: "请关闭表单，核对最新菜单后重新编辑。" });
			return false;
		}
		if (
			original?.componentKey &&
			!v.component &&
			!(await modal.confirm({
				title: "移除原页面绑定？",
				content: `保存为目录后，原地址 ${original.path} 将不可用。`,
			}))
		)
			return false;
		return move(
			{
				...edit,
				name: v.name.trim(),
				icon: v.icon || null,
				visible: v.visible,
				kind: v.component ? "page" : "group",
				componentKey: v.component || null,
				path: v.component ? (v.path?.trim() ?? null) : null,
				routeName: v.component ? (edit.routeName ?? `menu-${edit.id}`) : null,
			},
			v.parent === "root" ? null : v.parent,
			v.order - 1,
		);
	}
	return (
		<>
			<div className={styles.toolbar}>
				<Input
					allowClear
					className={styles.search}
					prefix={<Icon name="SearchOutlined" />}
					placeholder="搜索菜单或路由"
					value={find}
					onChange={(e) => {
						search(e.target.value);
						fold([]);
					}}
				/>
				{writable && (
					<Button type="primary" disabled={pending} icon={<Icon name="PlusOutlined" />} onClick={() => add(null)}>
						新增菜单
					</Button>
				)}
			</div>
			{treeData.length ? (
				<Tree
					className={styles.tree}
					blockNode
					selectable={false}
					switcherIcon={({ expanded }) => (
						<Icon size={16} name={expanded ? "MinusSquareOutlined" : "PlusSquareOutlined"} />
					)}
					draggable={writable && !term && { icon: <Icon name="HolderOutlined" /> }}
					treeData={treeData}
					expandedKeys={expandable.filter((k) => !closed.includes(k))}
					onExpand={(keys) => fold(expandable.filter((k) => !keys.includes(k)))}
					allowDrop={({ dropNode, dragNode, dropPosition }) => {
						const target = byId.get(String(dropNode.key));
						return (
							!pending &&
							!!target &&
							!branchToRoot(target).includes(String(dragNode.key)) &&
							(dropPosition !== 0 || !target.componentKey)
						);
					}}
					onDrop={({ dragNode, node, dropPosition, dropToGap }) => {
						const n = byId.get(String(dragNode.key)),
							target = byId.get(String(node.key));
						if (!n || !target) return;
						if (!dropToGap) {
							void move(n, target.id, 0);
							return;
						}
						const index = children(target.parentId)
							.filter((x) => x !== n)
							.indexOf(target);
						void move(n, target.parentId, index + Number(dropPosition > Number(node.pos.split("-").pop())));
					}}
				/>
			) : term ? (
				<Empty description="没有匹配的菜单">
					<Button onClick={() => search("")}>清除搜索</Button>
				</Empty>
			) : (
				<Empty />
			)}
			{edit && (
				<ModalForm<Fields>
					open
					form={form}
					mode={!writable ? "view" : original ? "edit" : "create"}
					title="菜单信息"
					okText="保存菜单"
					width={600}
					onClose={() => set(undefined)}
					onSubmit={submit}
					initialValues={{
						name: edit.name,
						parent: edit.parentId ?? "root",
						component: edit.componentKey ?? undefined,
						path: edit.path ?? undefined,
						icon: edit.icon ?? undefined,
						order: original ? children(edit.parentId).indexOf(original) + 1 : children(edit.parentId).length + 1,
						visible: edit.visible,
					}}
					schema={[
						{
							name: "parent",
							label: "上级目录",
							type: "select",
							required: true,
							tooltip: help("上级目录", "选择菜单在侧栏里的位置。选“顶级菜单”会直接显示在第一层。"),
							options: [
								{ value: "root", label: "顶级菜单" },
								...nodes
									.filter((x) => !x.componentKey && x.id !== edit.id && !parents(x).some((n) => n.id === edit.id))
									.map((x) => ({
										value: x.id,
										label: [
											...parents(x)
												.reverse()
												.map((n) => n.name),
											x.name,
										].join(" / "),
									})),
							],
							props: {
								"aria-label": "上级目录",
								onChange: (v: string) =>
									form.setFieldValue(
										"order",
										children(v === "root" ? null : v).filter((x) => x.id !== edit.id).length + 1,
									),
							},
						},
						{
							name: "name",
							label: "菜单名称",
							type: "input",
							required: true,
							max: 64,
							placeholder: "例如：门店资料",
							rules: [{ whitespace: true, message: "请输入菜单名称" }],
						},
						...(locked
							? []
							: ([
									{
										name: "component",
										type: "select",
										wide: true,
										label: "页面组件",
										placeholder: "留空作为目录",
										options: data.components.map((x) => ({ value: x.key, label: x.name })),
										tooltip: help(
											"页面组件",
											"选择点击菜单后要打开的页面。系统会自动填入默认路由和图标。留空时，该菜单用来容纳子菜单。",
										),
										props: {
											"aria-label": "页面组件",
											allowClear: true,
											showSearch: { optionFilterProp: "label" },
											onChange: bind,
										},
									},
									{
										name: "path",
										type: "input",
										wide: true,
										label: "路由地址",
										placeholder: "/stores",
										max: 240,
										hiddenWhen: (v: Record<string, unknown>) => !v.component,
										required: true,
										tooltip: help(
											"路由地址",
											"浏览器地址中域名后面的部分，例如 /stores。同一角色内不能重复。修改后，旧地址将失效。",
										),
										pattern: /^(\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/,
										patternMessage: "以 / 开头，使用小写字母、数字和连字符",
										rules: [
											{
												validator: async (_: unknown, path: string) => {
													if (
														/^\/(login|identity|account\/security|401|403|404|500|api|assets|brand|actuator)(\/|$)/.test(
															path,
														)
													)
														throw Error("该地址为系统保留地址");
													if (path && nodes.some((x) => x.id !== edit.id && x.path === path))
														throw Error("该角色已使用此地址，请换一个路由");
												},
											},
										],
									},
								] satisfies import("@/components/FormPro").FormSchema)),
						{ name: "icon", label: "菜单图标", type: "icon", props: { "aria-label": "菜单图标" } },
						{
							name: "order",
							label: "同级顺序",
							type: "number",
							required: true,
							min: 1,
							props: { precision: 0 },
							tooltip: help("同级顺序", "数字越小，位置越靠前。也可以在菜单树上直接拖动调整。"),
						},
						{
							name: "visible",
							label: "侧栏显示",
							type: "switch",
							props: { checkedChildren: "显示", unCheckedChildren: "隐藏" },
							tooltip: help(
								"侧栏显示",
								"隐藏只会从侧栏移除入口，成员仍可通过原地址打开页面。隐藏目录会同时隐藏它的子菜单。",
							),
						},
					]}
				/>
			)}
		</>
	);
}
