import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Badge, Button, Empty, Input, Skeleton, Switch, Tag, Tooltip } from "antd";
import { useRef, useState } from "react";
import { ApiError, api } from "@/api/client";
import { FilterBar } from "@/components/FilterBar";
import type { FormSchema } from "@/components/FormPro";
import { Icon } from "@/components/Icon";
import { ModalForm } from "@/components/ModalForm";
import { TablePro, type TableProProps } from "@/components/TablePro";
import { usePermissionCodes } from "@/session/permissions";
import type { components } from "@/types/openapi";
import { formatDateTime } from "@/utils/format";
import { usePlatformAction } from "../actions";
import { QueryFailure } from "../shared";
import styles from "./index.module.css";

type Dictionary = components["schemas"]["Dictionary"];
type Item = components["schemas"]["Item"];
type ItemValues = Omit<Item, "references">;
type Values = Pick<Dictionary, "code" | "name" | "enabled"> & { description?: string };
type ItemEditor = { dictionary: Dictionary; item?: Item };
type Filters = Record<string, string | undefined>;

const key = ["platform", "dictionaries"] as const;
const detailKey = (code: string | undefined) => [...key, "detail", code] as const;
const codeField = {
	name: "code",
	label: "编码",
	type: "input",
	required: true,
	max: 48,
	pattern: /^[A-Z][A-Z0-9_]*$/,
};

const itemFilters: FormSchema = [
	{ name: "keyword", label: "字典项", type: "input", placeholder: "名称 / 编码", props: { style: { width: 150 } } },
	{
		name: "status",
		label: "状态",
		type: "select",
		options: [
			{ value: "enabled", label: "启用" },
			{ value: "disabled", label: "停用" },
		],
		props: { style: { width: 104 } },
	},
];

function matches(keyword: string | undefined, name: string, code: string) {
	const query = keyword?.trim().toLowerCase() ?? "";
	return name.toLowerCase().includes(query) || code.toLowerCase().includes(query);
}

function Status({ enabled }: { enabled: boolean }) {
	return <Badge status={enabled ? "success" : "default"} text={enabled ? "启用" : "停用"} />;
}

export default function DictionariesPage() {
	const can = usePermissionCodes();
	const editable = can("platform:dictionary:edit");
	const { modal } = App.useApp();
	const client = useQueryClient();
	const { run, pending } = usePlatformAction();
	const saving = useRef(false);
	const [selection, setSelected] = useState<string>();
	const [typeSearch, setTypeSearch] = useState("");
	const [filters, setFilters] = useState<Filters>({});
	const [editor, setEditor] = useState<"create" | Dictionary>();
	const [itemEditor, setItemEditor] = useState<ItemEditor>();
	const list = useQuery({ queryKey: key, queryFn: ({ signal }) => api.get("/api/v1/admin/dictionaries", { signal }) });
	const selected = selection ?? list.data?.[0]?.code;
	const detail = useQuery({
		queryKey: detailKey(selected),
		enabled: !!selected,
		queryFn: ({ signal }) => api.get("/api/v1/admin/dictionaries/{code}", { path: { code: selected ?? "" }, signal }),
	});

	const dictionaries = list.data ?? [];
	const types = dictionaries.filter(({ name, code }) => matches(typeSearch, name, code));
	const dictionary = detail.data?.dictionary;
	const items = detail.data?.items ?? [];
	const visibleItems = items.filter(
		(item) =>
			matches(filters.keyword, item.label, item.code) &&
			(!filters.status || item.enabled === (filters.status === "enabled")),
	);
	const enabledCount = items.filter((item) => item.enabled).length;
	const nextOrder = Math.min(2_147_483_647, items.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 10);

	function selectType(code: string) {
		if (selected === code) return;
		setSelected(code);
		setFilters({});
	}

	async function commit(work: () => Promise<unknown>) {
		if (!editable || saving.current) return false;
		saving.current = true;
		try {
			return await run(async () => {
				try {
					await work();
				} catch (error) {
					if (error instanceof ApiError && error.code === 40904) {
						await client.invalidateQueries({ queryKey: key });
					}
					throw error;
				}
			}, key);
		} finally {
			saving.current = false;
		}
	}

	function saveDictionary(form: Values) {
		return commit(async () => {
			if (editor === "create") {
				const created = await api.post("/api/v1/admin/dictionaries", {
					code: form.code,
					name: form.name,
					...(form.description === undefined ? {} : { description: form.description }),
				});
				setTypeSearch("");
				selectType(created.code);
			} else if (editor) {
				await api.patch(
					"/api/v1/admin/dictionaries/{code}",
					{
						name: form.name,
						description: form.description ?? "",
						enabled: form.enabled,
						version: editor.version,
					},
					{ path: { code: editor.code } },
				);
			}
		});
	}

	async function confirmItemStatus(item: Item, enabled: boolean) {
		if (!item.enabled || enabled || item.references === 0) return true;
		return await modal.confirm({
			title: `停用「${item.label}」？`,
			content: `此项已被 ${item.references} 条记录引用。停用后，业务表单将无法新选此项，已有记录保留原值。`,
			okText: "停用",
			okButtonProps: { danger: true },
			autoFocusButton: "cancel",
		});
	}

	async function saveItem(target: ItemEditor, form: ItemValues) {
		const { dictionary, item } = target;
		if (!editable || saving.current || (item && !(await confirmItemStatus(item, form.enabled)))) return false;
		const { code, version } = dictionary;
		const { label, sortOrder, enabled } = form;
		const saved = await commit(async () => {
			const body = { label, sortOrder, enabled, version };
			const next = item
				? await api.patch("/api/v1/admin/dictionaries/{code}/items/{itemCode}", body, {
						path: { code, itemCode: item.code },
					})
				: await api.post("/api/v1/admin/dictionaries/{code}/items", { ...body, code: form.code }, { path: { code } });
			await client.cancelQueries({ queryKey: detailKey(code), exact: true });
			client.setQueryData(detailKey(code), next);
		});
		if (saved && !item) setFilters({});
		return saved;
	}

	const columns: TableProProps<Item>["columns"] = [
		{ title: "名称", dataIndex: "label", render: (name: string) => <span className="strong">{name}</span> },
		{
			title: "编码",
			dataIndex: "code",
			width: 150,
			render: (code: string) => <code className={styles.code}>{code}</code>,
		},
		{ title: "排序", dataIndex: "sortOrder", width: 68, align: "right" },
		{ title: "引用数", dataIndex: "references", width: 76, align: "right" },
		{
			title: "状态",
			dataIndex: "enabled",
			width: 96,
			render: (enabled: boolean, item) =>
				editable && dictionary ? (
					<Switch
						aria-label={`${item.label}的启用状态`}
						checked={enabled}
						checkedChildren="启用"
						unCheckedChildren="停用"
						disabled={pending || detail.isError}
						onChange={(next) => void saveItem({ dictionary, item }, { ...item, enabled: next })}
					/>
				) : (
					<Status enabled={enabled} />
				),
		},
	];
	if (editable && dictionary) {
		columns.push({
			title: "操作",
			key: "actions",
			width: 70,
			render: (_, item) => (
				<Button type="link" size="small" disabled={pending} onClick={() => setItemEditor({ dictionary, item })}>
					编辑
				</Button>
			),
		});
	}

	return (
		<main className={styles.page} aria-label="字典管理">
			<div className={styles.grid}>
				<section className={styles.typePanel} aria-labelledby="dictionary-types-title">
					<header className={styles.typeHeader}>
						<h2 id="dictionary-types-title">
							字典{" "}
							<Badge
								count={dictionaries.length}
								showZero
								overflowCount={9999}
								color="var(--ant-color-fill-secondary)"
								styles={{ indicator: { color: "var(--ant-color-text-secondary)", boxShadow: "none" } }}
							/>
						</h2>
						{editable && (
							<Button
								type="primary"
								size="small"
								icon={<Icon name="PlusOutlined" />}
								disabled={pending}
								onClick={() => setEditor("create")}
							>
								新建
							</Button>
						)}
					</header>
					<Input.Search
						variant="filled"
						allowClear
						placeholder="搜索名称 / 编码"
						aria-label="搜索字典类型"
						value={typeSearch}
						onChange={(event) => setTypeSearch(event.target.value)}
					/>
					<div className={styles.typeScroll}>
						<QueryFailure error={list.error} retry={list.refetch} />
						{list.isPending && <Skeleton active paragraph={{ rows: 3 }} />}
						{types.length > 0 && (
							<ul className={styles.typeList} aria-label="字典类型">
								{types.map((type) => (
									<li key={type.code} className={styles.typeItem} data-editable={editable || undefined}>
										<button
											type="button"
											className={styles.typeRow}
											aria-pressed={type.code === selected}
											onClick={() => selectType(type.code)}
										>
											<span className={styles.typeName}>
												<span className="strong">{type.name}</span>
												<code className={styles.code}>{type.code}</code>
											</span>
											{!type.enabled && <Tag variant="filled">停用</Tag>}
										</button>
										{editable && (
											<Tooltip title="编辑类型">
												<Button
													className={styles.typeEdit}
													type="text"
													size="small"
													aria-label={`编辑${type.name}`}
													icon={<Icon name="EditOutlined" />}
													disabled={pending}
													onClick={() => setEditor(type)}
												/>
											</Tooltip>
										)}
									</li>
								))}
							</ul>
						)}
						{list.isSuccess && !types.length && (
							<p className={styles.typeEmpty}>{dictionaries.length ? "没有匹配的字典类型" : "暂无字典类型"}</p>
						)}
					</div>
				</section>
				<section className={styles.detailPanel} aria-label="字典详情">
					{selected ? (
						dictionary ? (
							<>
								<header className={styles.detailHeader}>
									<div className={styles.detailText}>
										<div className={styles.detailTitle}>
											<h2>{dictionary.name}</h2>
											<Tag variant="filled">
												<code className={styles.code}>{dictionary.code}</code>
											</Tag>
											<Status enabled={dictionary.enabled} />
										</div>
										{dictionary.description && <p className={styles.description}>{dictionary.description}</p>}
										<ul className={styles.statistics} aria-label="字典项统计">
											<li>
												启用{" "}
												<strong>
													{enabledCount} / {items.length}
												</strong>
											</li>
											{dictionary.updatedAt && (
												<li>
													更新时间 <time dateTime={dictionary.updatedAt}>{formatDateTime(dictionary.updatedAt)}</time>
												</li>
											)}
										</ul>
									</div>
									{editable && (
										<Button
											type="primary"
											icon={<Icon name="PlusOutlined" />}
											disabled={pending || detail.isError}
											onClick={() => setItemEditor({ dictionary })}
										>
											新增字典项
										</Button>
									)}
								</header>
								<div className={styles.tableArea}>
									<TablePro<Item>
										key={dictionary.code}
										rowKey="code"
										columns={columns}
										dataSource={visibleItems}
										loading={detail.isFetching}
										error={detail.error}
										onRefresh={detail.refetch}
										storageKey="dictionary-items"
										pagination={false}
										scroll={{ x: editable ? 580 : 510 }}
										toolbar={<FilterBar schema={itemFilters} value={filters} onChange={setFilters} flush />}
										empty={
											<Empty
												image={Empty.PRESENTED_IMAGE_SIMPLE}
												description={items.length ? "没有符合筛选条件的字典项" : "暂无字典项"}
											/>
										}
									/>
								</div>
							</>
						) : detail.isError ? (
							<QueryFailure error={detail.error} retry={detail.refetch} />
						) : (
							<Skeleton active />
						)
					) : list.isPending ? (
						<Skeleton active />
					) : (
						<div className={styles.detailEmpty}>
							<Empty
								image={Empty.PRESENTED_IMAGE_SIMPLE}
								description={
									dictionaries.length
										? "请在左侧选择一个字典类型，查看并管理它的字典项"
										: list.isError
											? "字典类型加载失败"
											: "暂无字典类型"
								}
							/>
						</div>
					)}
				</section>
			</div>
			{editor && (
				<ModalForm<Values>
					open
					columns={1}
					mode={editor === "create" ? "create" : "edit"}
					title={editor === "create" ? "新建字典类型" : "编辑字典类型"}
					initialValues={editor === "create" ? { enabled: true } : { ...editor, description: editor.description ?? "" }}
					onClose={() => setEditor(undefined)}
					onSubmit={saveDictionary}
					schema={[
						{ name: "name", label: "名称", type: "input", required: true, max: 64 },
						{
							...codeField,
							disabled: editor !== "create",
							extra: "大写字母开头，可包含数字和下划线。创建后不可更改。",
						},
						{ name: "description", label: "备注", type: "textarea", max: 300 },
						{ name: "enabled", label: "启用", type: "switch", hidden: editor === "create" },
					]}
				/>
			)}
			{itemEditor && (
				<ModalForm<ItemValues>
					open
					columns={1}
					mode={itemEditor.item ? "edit" : "create"}
					title={itemEditor.item ? "编辑字典项" : "新增字典项"}
					intro={itemEditor.dictionary.name}
					initialValues={itemEditor.item ?? { enabled: true, sortOrder: nextOrder }}
					onClose={() => setItemEditor(undefined)}
					onSubmit={(form) => saveItem(itemEditor, form)}
					schema={[
						{ name: "label", label: "名称", type: "input", required: true, max: 64 },
						{ ...codeField, disabled: !!itemEditor.item },
						{
							name: "sortOrder",
							label: "排序",
							type: "number",
							required: true,
							min: -2_147_483_648,
							max: 2_147_483_647,
							props: { precision: 0 },
						},
						{ name: "enabled", label: "启用", type: "switch" },
					]}
				/>
			)}
		</main>
	);
}
