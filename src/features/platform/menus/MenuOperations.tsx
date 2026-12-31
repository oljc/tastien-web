import { Alert, App, Button, Collapse, Empty, Input, Modal, Segmented, Select, Space, Tooltip } from "antd";
import { useState } from "react";
import { type Department, DepartmentPicker } from "@/components/DepartmentPicker";
import { Icon } from "@/components/Icon";
import type { components } from "@/types/openapi";
import styles from "./index.module.css";

type Workspace = components["schemas"]["RoleMenuWorkspace"];
type Operation = Workspace["operations"][number];
type Rule = Workspace["role"]["permissions"][number];
type Draft = Record<string, Rule | null>;

const scopes: Record<string, string> = {
	current: "当前组织",
	subtree: "组织及下级",
	managed_stores: "负责运营的门店",
	owned_stores: "自有门店",
	food_stores: "负责食安的门店",
	supplied_stores: "负责供货的门店",
	selected: "指定组织",
	all: "全部数据",
};

function sameRule(left: Rule | null | undefined, right: Rule | undefined) {
	if (!left || !right) return !left && !right;
	return (
		left.scope === right.scope &&
		left.denied === right.denied &&
		left.orgIds.length === right.orgIds.length &&
		left.orgIds.every((id) => right.orgIds.includes(id))
	);
}

export function MenuOperations({
	data,
	orgs,
	draft,
	update,
	pending,
	submit,
	error,
}: {
	data: Workspace;
	orgs: Department[];
	draft: Draft;
	update: (draft: Draft) => void;
	pending: boolean;
	error: string;
	submit: (confirmed: boolean) => Promise<boolean>;
}) {
	const { modal } = App.useApp();
	const [search, setSearch] = useState("");
	const [codes, showCodes] = useState(false);
	const [filter, setFilter] = useState("全部");
	const [preview, showPreview] = useState(false);
	const [confirmOpen, setConfirmOpen] = useState(false);
	const saved = new Map(data.role.permissions.map((rule) => [rule.permissionCode, rule]));
	const current = (code: string) => (code in draft ? draft[code] : saved.get(code));
	const highRisk = (entry: Operation) =>
		entry.highRisk || saved.get(entry.code)?.scope === "all" || current(entry.code)?.scope === "all";
	const disabled = !data.canEditPermissions || pending;
	const keys = Object.keys(draft);
	const sensitive = data.operations.filter((entry) => entry.code in draft && highRisk(entry));
	const describe = (rule: Rule | null | undefined) => {
		if (!rule) return "未授予";
		const names = rule.orgIds.map((id) => orgs.find((org) => org.id === id)?.name ?? id);
		const range = rule.scope === "selected" ? `指定组织（${names.join("、")}）` : (scopes[rule.scope] ?? rule.scope);
		return `${rule.denied ? "拒绝" : "允许"} · ${range}`;
	};
	const unconfigured = Object.values(draft).some((rule) => rule?.scope === "selected" && !rule.orgIds.length);
	const labels = new Map(data.components.map((entry) => [entry.key, entry.name]));
	const groups = new Map<string, Operation[]>();
	for (const entry of data.operations) {
		const name = labels.get(entry.componentKeys[0]) ?? "其他操作";
		const group = groups.get(name);
		if (group) group.push(entry);
		else groups.set(name, [entry]);
	}
	const keyword = search.trim().toLowerCase();
	const entriesFor = (name: string, entries: Operation[]) =>
		entries
			.filter((entry) => {
				if (filter === "已修改") return entry.code in draft;
				const rule = current(entry.code);
				if (filter === "拒绝") return rule?.denied;
				if (filter === "未授予") return !rule;
				if (filter === "已授予") return rule && !rule.denied;
				return true;
			})
			.filter((entry) => [name, entry.name, entry.code].some((label) => label.toLowerCase().includes(keyword)));
	const setRules = (patch: Draft) => {
		const next = { ...draft, ...patch };
		for (const code of Object.keys(patch)) if (sameRule(next[code], saved.get(code))) delete next[code];
		update(next);
	};

	const cards = Array.from(groups, ([name, entries]) => {
		const matches = entriesFor(name, entries);
		if (!matches.length) return [];
		const count = entries.filter((entry) => current(entry.code) && !current(entry.code)?.denied).length;
		return [
			{
				key: name,
				label: (
					<span className={styles.groupTitle}>
						{name}
						<span className="caption">
							{count} / {entries.length} 已授予
						</span>
					</span>
				),
				children: matches.map((entry) => {
					const rule = current(entry.code);
					return (
						<div key={entry.code} className={styles.operation} data-dirty={entry.code in draft}>
							<div className={styles.operationName}>
								<div className={styles.groupTitle}>
									<Tooltip title={entry.code}>
										<strong>{entry.name}</strong>
									</Tooltip>
									{entry.code in draft && (
										<Button
											size="small"
											disabled={disabled}
											type="text"
											aria-label={`撤销${entry.name}`}
											icon={<Icon name="UndoOutlined" />}
											onClick={() => setRules({ [entry.code]: saved.get(entry.code) ?? null })}
										/>
									)}
								</div>
								{codes && <code>{entry.code}</code>}
							</div>
							{!data.canEditPermissions ? (
								<span>{!rule ? "未授予" : rule.denied ? "拒绝" : "允许"}</span>
							) : (
								<Segmented
									size="small"
									aria-label={`${entry.name}授权状态`}
									disabled={disabled}
									options={["未授予", "允许", "拒绝"]}
									value={!rule ? "未授予" : rule.denied ? "拒绝" : "允许"}
									onChange={(v) =>
										setRules({
											[entry.code]:
												v === "未授予"
													? null
													: {
															permissionCode: entry.code,
															denied: v === "拒绝",
															scope: rule?.scope ?? entry.scopes[0],
															orgIds: rule?.orgIds ?? [],
														},
										})
									}
								/>
							)}
							<Space wrap size={6}>
								{!rule ? (
									"—"
								) : entry.scopes.length === 1 || !data.canEditPermissions ? (
									(scopes[rule.scope] ?? rule.scope)
								) : (
									<Select
										size="small"
										variant="borderless"
										className={styles.scope}
										aria-label={`${entry.name}数据范围`}
										value={rule.scope}
										disabled={disabled}
										options={entry.scopes.map((value) => ({ value, label: scopes[value] ?? value }))}
										onChange={(scope) =>
											setRules({ [entry.code]: { ...rule, scope, orgIds: scope === "selected" ? rule.orgIds : [] } })
										}
									/>
								)}
								{rule?.scope === "selected" && (
									<DepartmentPicker
										multiple
										units={orgs}
										aria-label={`${entry.name}指定部门`}
										placeholder="选择部门"
										value={rule.orgIds}
										disabled={disabled}
										onChange={(orgIds) => setRules({ [entry.code]: { ...rule, orgIds } })}
									/>
								)}
							</Space>
						</div>
					);
				}),
			},
		];
	}).flat();

	return (
		<div className={styles.operations}>
			<div className={styles.row}>
				<Input
					size="small"
					className={styles.search}
					allowClear
					prefix={<Icon name="SearchOutlined" />}
					aria-label="搜索操作权限"
					placeholder="搜索权限名称 / 编码"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
				/>
				<Segmented
					size="small"
					value={filter}
					onChange={setFilter}
					options={["全部", "已授予", "未授予", "拒绝", "已修改"]}
				/>
				<Button
					size="small"
					type="text"
					aria-pressed={codes}
					aria-label="显示权限编码"
					icon={<Icon name="CodeOutlined" />}
					onClick={() => showCodes(!codes)}
				/>
				{!data.canEditPermissions && (
					<span className="caption">
						{data.role.role.kind === "system" ? "内置角色 · 操作权限只读" : "操作权限只读"}
					</span>
				)}
			</div>
			<div className={styles.heading}>
				<span>操作权限</span>
				<span>授权状态</span>
				<span>数据范围</span>
			</div>
			{cards.length ? (
				<Collapse key={keyword} size="small" ghost items={cards} defaultActiveKey={[...groups.keys()]} />
			) : (
				<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={keyword ? "没有匹配的操作权限" : "暂无可配置的操作"} />
			)}
			{error && !confirmOpen && <Alert type="error" title={error} showIcon />}
			{unconfigured && <Alert type="warning" title="请为使用「指定组织」的权限选择组织。" showIcon />}
			<Modal title="权限变更" open={preview} footer={null} onCancel={() => showPreview(false)}>
				{data.operations
					.filter((x) => x.code in draft)
					.map((x) => (
						<p key={x.code}>
							<strong>{x.name}</strong> {describe(saved.get(x.code))} → {describe(current(x.code))}
						</p>
					))}
			</Modal>
			{!!keys.length && (
				<footer className={styles.permissionFooter}>
					<Button type="link" onClick={() => showPreview(true)}>
						查看变更
					</Button>
					<span className="caption" aria-live="polite">
						{keys.length
							? `${keys.length} 项未保存${sensitive.length ? `，其中 ${sensitive.length} 项为高风险变更` : ""}`
							: "没有待保存的更改"}
					</span>
					<Space wrap>
						<Button
							disabled={disabled || !keys.length}
							onClick={() =>
								modal.confirm({
									title: "放弃未保存的修改？",
									content: "恢复当前角色已保存的操作权限。",
									okText: "重置",
									onOk: () => {
										update({});
									},
								})
							}
						>
							重置
						</Button>
						<Button
							type="primary"
							disabled={disabled || unconfigured || !keys.length}
							loading={pending && !confirmOpen}
							onClick={() => (sensitive.length ? setConfirmOpen(true) : void submit(false))}
						>
							保存权限
						</Button>
					</Space>
				</footer>
			)}
			<Modal
				open={confirmOpen}
				title={`确认修改「${data.role.role.name}」的权限？`}
				okText="确认并立即生效"
				cancelText="取消"
				confirmLoading={pending}
				closable={!pending}
				mask={{ closable: !pending }}
				keyboard={!pending}
				cancelButtonProps={{ disabled: pending }}
				okButtonProps={{ disabled: unconfigured || !sensitive.length || !data.canEditPermissions }}
				onCancel={() => setConfirmOpen(false)}
				onOk={async () => {
					await submit(true);
					setConfirmOpen(false);
				}}
			>
				<p>
					共修改 {keys.length} 项权限，保存后立即影响使用该角色的成员。请核对以下 {sensitive.length} 项高风险变更。
				</p>
				<div style={{ maxHeight: "45vh", overflow: "auto" }}>
					{sensitive.map((entry) => (
						<p key={entry.code}>
							<Tooltip title={entry.code}>
								<strong>{entry.name}</strong>
							</Tooltip>
							<br />
							{describe(saved.get(entry.code))} → {describe(current(entry.code))}
						</p>
					))}
				</div>
			</Modal>
		</div>
	);
}
