import type { GetRef, MenuProps, TablePaginationConfig, TableProps, ThemeConfig } from "antd";
import { Button, Checkbox, ConfigProvider, Dropdown, Empty, Form, Input, Popover, Radio, Table, Tooltip } from "antd";
import clsx from "clsx";
import {
	type Key,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { feedbackScope, message } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { storageKey as appStorageKey } from "@/utils/storage";
import { downloadTableFile, type TableExportFormat } from "./export-file";
import { type TableQuery, type TableQueryPatch, useTableQuery } from "./query";
import styles from "./index.module.css";

export type { TableQuery, TableQueryPatch } from "./query";
export { pickFilterParams, useTableQuery } from "./query";

const EXPORT_FORM_THEME = {
	components: {
		Form: {
			itemMarginBottom: 12,
			labelFontSize: 12,
			labelHeight: 22,
			verticalLabelPadding: "0 0 2px",
		},
	},
} satisfies ThemeConfig;

const COL_CHECK_CLASS_NAMES = { root: styles.colCheck } as const;

type AnyColumn<T> = NonNullable<TableProps<T>["columns"]>[number];
type TableSize = NonNullable<TableProps["size"]>;
type TableClassNames = Exclude<NonNullable<TableProps["classNames"]>, (...args: never) => unknown>;

const SIZES: { key: TableSize; label: string }[] = [
	{ key: "large", label: "宽松" },
	{ key: "middle", label: "默认" },
	{ key: "small", label: "紧凑" },
];

type ColumnState = {
	order: string[];
	hidden: string[];
	size: TableSize;
};

export type TableProExportScope = "page" | "all" | "selected";

export type TableProExportOptions = {
	fileName: string;
	format: TableExportFormat;
	scope: TableProExportScope;
};

type TableProOwnProps<T extends object> = {
	virtualThreshold?: number;
	total?: number;
	error?: Error | null;
	onRefresh?: () => unknown;
	toolbar?: ReactNode;
	batch?: ReactNode;
	empty?: ReactNode;
	storageKey?: string;
	exportFileName?: string;
	onExport?: (options: TableProExportOptions) => Promise<readonly T[] | undefined> | readonly T[] | undefined;
	query?: TableQuery;
	onQueryChange?: (patch: TableQueryPatch) => void;
	selectedRowKeys?: Key[];
	onSelectChange?: (keys: Key[], rows: T[]) => void;
	pagination?: false | TablePaginationConfig;
};

export type TableProProps<T extends object> = Omit<TableProps<T>, "pagination" | "classNames"> &
	TableProOwnProps<T> & {
		classNames?: TableClassNames;
	};

const ACTION_KEYS = new Set(["ops", "operation", "action", "actions", "操作"]);

function columnKey<T>(col: AnyColumn<T>): string {
	if ("dataIndex" in col && col.dataIndex !== undefined) return String(col.dataIndex);
	return String(col.key ?? ("title" in col ? col.title : ""));
}

function columnTitle<T>(col: AnyColumn<T>): ReactNode {
	if (!("title" in col) || col.title === undefined || typeof col.title === "function") {
		return columnKey(col);
	}
	return col.title as ReactNode;
}

function columnFixed<T>(col: AnyColumn<T>): "left" | "right" | undefined {
	if (!("fixed" in col) || !col.fixed) return undefined;
	return col.fixed === "right" ? "right" : "left";
}

function isActionColumn<T>(col: AnyColumn<T>): boolean {
	const key = columnKey(col);
	return ACTION_KEYS.has(key) || ("title" in col && col.title === "操作");
}

function isTableSize(value: unknown): value is TableSize {
	return value === "large" || value === "middle" || value === "small";
}

function readState(key: string): Partial<ColumnState> {
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return {};
		const parsed = JSON.parse(raw) as Partial<ColumnState>;
		const next: Partial<ColumnState> = {};
		if (Array.isArray(parsed.order)) next.order = parsed.order.filter((item) => typeof item === "string");
		if (Array.isArray(parsed.hidden)) next.hidden = parsed.hidden.filter((item) => typeof item === "string");
		if (isTableSize(parsed.size)) next.size = parsed.size;
		return next;
	} catch {
		return {};
	}
}

function writeState(key: string, state: ColumnState) {
	try {
		localStorage.setItem(key, JSON.stringify(state));
	} catch {
		/* quota / private mode */
	}
}

function moveKey(keys: string[], fromKey: string, toKey: string): string[] {
	const from = keys.indexOf(fromKey);
	const to = keys.indexOf(toKey);
	if (from < 0 || to < 0 || from === to) return keys;
	const next = [...keys];
	const item = next[from];
	if (item === undefined) return keys;
	next.splice(from, 1);
	next.splice(to, 0, item);
	return next;
}

function isSpinning(loading: TableProps["loading"]): boolean {
	if (!loading) return false;
	if (typeof loading === "boolean") return loading;
	return Boolean(loading.spinning);
}

function inspectColumns<T>(columns: readonly AnyColumn<T>[]) {
	const colMap = new Map<string, AnyColumn<T>>();
	const sourceKeys: string[] = [];
	const lockedKeys = new Set<string>();
	const left: string[] = [];
	const right: string[] = [];
	for (const col of columns) {
		const key = columnKey(col);
		colMap.set(key, col);
		sourceKeys.push(key);
		if (isActionColumn(col)) lockedKeys.add(key);
		const pin = columnFixed(col);
		if (pin === "left") left.push(key);
		else if (pin === "right") right.push(key);
	}
	const leftSet = new Set(left);
	const rightSet = new Set(right);
	const frozenRight = sourceKeys.filter((key) => rightSet.has(key) || (lockedKeys.has(key) && !leftSet.has(key)));
	return {
		colMap,
		sourceKeys,
		lockedKeys,
		left,
		frozenRight,
		orderLocked: new Set<string>([...left, ...frozenRight]),
	};
}

function loadColumnState(storageKey: string | undefined): Partial<ColumnState> {
	if (!storageKey) return {};
	return readState(appStorageKey(`tablepro-${storageKey}`));
}

function filterSignature(query: TableQuery | undefined): string {
	if (!query) return "";
	const parts: string[] = [];
	for (const [key, value] of Object.entries(query).sort(([left], [right]) => left.localeCompare(right))) {
		if (key === "pageNo" || key === "pageSize") continue;
		if (value === undefined || value === null || value === "") continue;
		parts.push(`${key}=${String(value)}`);
	}
	return parts.join("&");
}

function resolveSelection<T extends object>(
	selectedRowKeys: Key[] | undefined,
	onSelectChange: ((keys: Key[], rows: T[]) => void) | undefined,
	rowSelection: TableProps<T>["rowSelection"],
): TableProps<T>["rowSelection"] {
	if (selectedRowKeys === undefined && !onSelectChange && !rowSelection) return undefined;
	return {
		...rowSelection,
		...(selectedRowKeys !== undefined ? { selectedRowKeys } : {}),
		onChange: (keys, rows, info) => {
			onSelectChange?.(keys, rows);
			rowSelection?.onChange?.(keys, rows, info);
		},
	};
}

function resolvePagination(
	pagination: false | TablePaginationConfig | undefined,
	query: TableQuery,
	onQueryChange: ((patch: TableQueryPatch) => void) | undefined,
	total: number,
): false | TablePaginationConfig {
	if (pagination === false) return false;
	const extra = pagination && typeof pagination === "object" ? pagination : undefined;
	return {
		showSizeChanger: true,
		showTotal: (count) => `共 ${count} 条`,
		...extra,
		current: query.pageNo,
		pageSize: query.pageSize,
		total,
		onChange: (pageNo, pageSize) => {
			onQueryChange?.({ pageNo, pageSize });
			extra?.onChange?.(pageNo, pageSize);
		},
	};
}

function mergeOrder(columns: string[], stored?: string[]): string[] {
	if (!stored?.length) return columns;
	const known = new Set(columns);
	const kept = stored.filter((key) => known.has(key));
	const keptSet = new Set(kept);
	return [...kept, ...columns.filter((key) => !keptSet.has(key))];
}

function resolveColumnOrder(
	sourceKeys: string[],
	preference: string[] | undefined,
	left: string[],
	frozenRight: string[],
): string[] {
	const merged = mergeOrder(sourceKeys, preference);
	if (left.length === 0 && frozenRight.length === 0) return merged;
	const frozen = new Set([...left, ...frozenRight]);
	const movable = merged.filter((key) => !frozen.has(key));
	return [...left, ...movable, ...frozenRight];
}

function headerLabel<T>(col: AnyColumn<T>): string {
	const title = columnTitle(col);
	return typeof title === "string" || typeof title === "number" ? String(title) : columnKey(col);
}

function readCell<T extends object>(row: T, col: AnyColumn<T>): string {
	if (!("dataIndex" in col) || col.dataIndex === undefined) return "";
	const parts = Array.isArray(col.dataIndex) ? col.dataIndex : [col.dataIndex];
	let current: unknown = row;
	for (const part of parts) {
		if (current == null || typeof current !== "object") return "";
		current = (current as Record<string, unknown>)[String(part)];
	}
	if (current == null) return "";
	if (typeof current === "string" || typeof current === "number" || typeof current === "boolean")
		return String(current);
	return JSON.stringify(current);
}

function rowKeyOf<T extends object>(row: T, index: number, rowKey: TableProps<T>["rowKey"]): string {
	if (typeof rowKey === "function") return String(rowKey(row, index));
	const record = row as Record<string, unknown>;
	if (typeof rowKey === "string" && rowKey in record) return String(record[rowKey]);
	// 与 antd 默认行键行为对齐：未传 rowKey 时取 record.key，避免行选择与导出匹配错位
	if (record.key != null) return String(record.key);
	return String(index);
}

export function TablePro<T extends object>({
	columns = [],
	virtualThreshold = 200,
	total = 0,
	error = null,
	onRefresh,
	toolbar,
	batch,
	empty,
	storageKey,
	exportFileName,
	onExport,
	query: queryProp,
	onQueryChange: onQueryChangeProp,
	selectedRowKeys,
	onSelectChange,
	size: sizeProp = "middle",
	scroll,
	loading = false,
	className,
	classNames,
	style,
	pagination,
	dataSource,
	rowSelection,
	rowKey,
	locale,
	...rest
}: TableProProps<T>) {
	const tableRef = useRef<GetRef<typeof Table>>(null);
	const virtual = total >= virtualThreshold;
	const [virtualHeight, setVirtualHeight] = useState(320);
	const persistKey = storageKey ? appStorageKey(`tablepro-${storageKey}`) : undefined;
	const [stored] = useState(() => loadColumnState(storageKey));
	const { colMap, sourceKeys, lockedKeys, left, frozenRight, orderLocked } = inspectColumns(columns ?? []);

	const [hidden, setHidden] = useState<string[]>(() =>
		(stored.hidden ?? []).filter((key) => sourceKeys.includes(key) && !lockedKeys.has(key)),
	);
	const [order, setOrder] = useState<string[]>(() => resolveColumnOrder(sourceKeys, stored.order, left, frozenRight));
	const [tableSize, setTableSize] = useState<TableSize>(stored.size ?? sizeProp);
	const [fullscreen, setFullscreen] = useState(false);
	const [exportOpen, setExportOpen] = useState(false);
	const [columnsOpen, setColumnsOpen] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [dragging, setDragging] = useState<string | null>(null);
	const dragKeyRef = useRef<string | null>(null);
	const [exportForm] = Form.useForm<TableProExportOptions>();
	const spinning = isSpinning(loading);
	const urlState = useTableQuery();
	const query = queryProp ?? urlState.query;
	const onQueryChange = onQueryChangeProp ?? urlState.setQuery;
	const filtersSig = filterSignature(query);
	const clearSelection = useEffectEvent(() => onSelectChange?.([], []));
	const previousFilters = useRef(filtersSig);

	const resolvedOrder = resolveColumnOrder(sourceKeys, order, left, frozenRight);

	useEffect(() => {
		if (!persistKey) return;
		writeState(persistKey, { order: resolvedOrder, hidden, size: tableSize });
	}, [persistKey, resolvedOrder, hidden, tableSize]);

	useEffect(() => {
		if (previousFilters.current === filtersSig) return;
		previousFilters.current = filtersSig;
		clearSelection();
	}, [filtersSig]);

	useEffect(() => {
		if (!fullscreen) return;
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = prevOverflow;
		};
	}, [fullscreen]);

	// 普通表格由 Flex 分配高度。虚拟列表需要像素值，直接观察已扣除分页的表格区域。
	useLayoutEffect(() => {
		if (!virtual) return;
		const section = tableRef.current?.nativeElement.querySelector<HTMLElement>(`.${styles.section}`);
		if (!section) return;
		const header = rest.showHeader === false ? null : section.querySelector<HTMLElement>(":scope > .ant-table-header");
		const measure = () => {
			const height = section.clientHeight - (header?.offsetHeight ?? 0);
			if (height > 0) setVirtualHeight(height);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(section);
		if (header) observer.observe(header);
		return () => observer.disconnect();
	}, [virtual, rest.showHeader]);

	const hiddenSet = new Set(hidden);
	const visible = resolvedOrder.flatMap((key) => {
		const col = colMap.get(key);
		return col && (lockedKeys.has(key) || !hiddenSet.has(key)) ? [col] : [];
	});

	const visibleCount = visible.length;
	const selectedKeys = selectedRowKeys ?? rowSelection?.selectedRowKeys ?? [];
	const selectedCount = Array.isArray(selectedKeys) ? selectedKeys.length : 0;
	const defaultExportName = exportFileName ?? storageKey ?? "export";
	const exportDefaults = (): TableProExportOptions => ({
		fileName: defaultExportName,
		format: "xlsx",
		scope: selectedCount > 0 ? "selected" : "page",
	});
	const resolvedPagination = resolvePagination(pagination, query, onQueryChange, total);
	const mergedSelection = resolveSelection(selectedRowKeys, onSelectChange, rowSelection);
	const emptyText = error ? (
		<Empty description={error.message || "加载失败"} />
	) : (
		(empty ?? locale?.emptyText ?? <Empty description={filtersSig ? "没有符合筛选条件的数据" : "暂无数据"} />)
	);

	const handleExportOpenChange = (open: boolean) => {
		if (exporting && !open) return;
		setExportOpen(open);
		if (open) exportForm.setFieldsValue(exportDefaults());
	};

	const submitExport = async (values: TableProExportOptions) => {
		const exportCols = visible.filter((col) => !isActionColumn(col));
		if (exportCols.length === 0) {
			message.warning("当前没有可导出的列");
			return;
		}
		const active = feedbackScope();
		const exportRows = async () => {
			const extra = await onExport?.(values);
			if (!active()) return 0;
			const pageRows = (dataSource ?? []) as T[];
			const selectedSet = new Set(selectedKeys.map(String));
			const scoped = Array.isArray(extra)
				? [...extra]
				: values.scope === "selected"
					? pageRows.filter((row, index) => selectedSet.has(rowKeyOf(row, index, rowKey)))
					: pageRows;
			if (scoped.length === 0) return 0;
			downloadTableFile({
				fileName: values.fileName,
				format: values.format,
				headers: exportCols.map((col) => headerLabel(col)),
				rows: scoped.map((row) => exportCols.map((col) => readCell(row, col))),
			});
			return scoped.length;
		};
		setExporting(true);
		try {
			const count = await message.promise(exportRows(), {
				loading: "正在导出数据",
				success: (total) => (total ? `已导出 ${total} 条` : null),
				error: (error) => (error instanceof Error ? error.message : "导出失败"),
			});
			if (!active()) return;
			if (count) setExportOpen(false);
			else message.warning("没有可导出的数据");
		} catch {
			// 任务已提示失败，保留导出设置。
		} finally {
			setExporting(false);
		}
	};

	const toggleHidden = (key: string, checked: boolean) => {
		setHidden((prev) => {
			if (lockedKeys.has(key)) return prev;
			if (checked) return prev.filter((item) => item !== key);
			const remaining = resolvedOrder.filter((item) => !lockedKeys.has(item) && !prev.includes(item) && item !== key);
			if (remaining.length === 0 && lockedKeys.size === 0) return prev;
			return prev.includes(key) ? prev : [...prev, key];
		});
	};

	const resetColumns = () => {
		setHidden([]);
		setOrder(resolveColumnOrder(sourceKeys, sourceKeys, left, frozenRight));
		setTableSize(sizeProp);
	};

	const endColumnDrag = (event: PointerEvent<HTMLElement>) => {
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}
		dragKeyRef.current = null;
		setDragging(null);
	};

	const handleColumnHandlePointerDown = (event: PointerEvent<HTMLElement>, key: string) => {
		if (event.button !== 0 || orderLocked.has(key)) return;
		const list = event.currentTarget.closest("[data-col-list]");
		if (!(list instanceof HTMLElement)) return;
		event.preventDefault();
		list.setPointerCapture(event.pointerId);
		dragKeyRef.current = key;
		setDragging(key);
	};

	const handleColumnListPointerMove = (event: PointerEvent<HTMLElement>) => {
		const fromKey = dragKeyRef.current;
		if (!fromKey || orderLocked.has(fromKey)) return;
		const items = event.currentTarget.querySelectorAll<HTMLElement>("[data-col-key]");
		for (const el of items) {
			const rect = el.getBoundingClientRect();
			if (event.clientY < rect.top || event.clientY > rect.bottom) continue;
			const toKey = el.dataset.colKey;
			if (!toKey || toKey === fromKey || orderLocked.has(toKey)) break;
			setOrder((prev) => {
				const current = resolveColumnOrder(sourceKeys, prev, left, frozenRight);
				const next = moveKey(current, fromKey, toKey);
				return next === current ? prev : next;
			});
			break;
		}
	};

	const densityMenu: MenuProps = {
		selectable: true,
		selectedKeys: [tableSize],
		onClick: ({ key }) => setTableSize(key as TableSize),
		items: SIZES.map((item) => ({
			key: item.key,
			label: item.label,
		})),
	};

	const mergedScroll = {
		x: 1100,
		...scroll,
		y: virtual ? virtualHeight : (scroll?.y ?? "100%"),
	};
	const filledClassNames = {
		...classNames,
		root: clsx(classNames?.root, styles.tableFill),
		section: clsx(classNames?.section, styles.section),
	};

	const exportPanel = (
		<div className={styles.panel}>
			<div className={styles.panelHead}>
				<span className={clsx(styles.panelTitle, "strong")}>导出设置</span>
			</div>
			<ConfigProvider theme={EXPORT_FORM_THEME}>
				<Form
					form={exportForm}
					layout="vertical"
					size="small"
					preserve={false}
					requiredMark={false}
					initialValues={exportDefaults()}
					onFinish={(values) => void submitExport(values)}
				>
					<Form.Item name="fileName" label="文件名" rules={[{ required: true, message: "请输入文件名" }]}>
						<Input placeholder="导出文件名" maxLength={80} />
					</Form.Item>
					<Form.Item name="format" label="文件格式" rules={[{ required: true, message: "请选择文件格式" }]}>
						<Radio.Group optionType="button" size="small" block>
							<Radio value="xlsx">Excel</Radio>
							<Radio value="csv">CSV</Radio>
							<Radio value="json">JSON</Radio>
						</Radio.Group>
					</Form.Item>
					<Form.Item name="scope" label="导出范围" rules={[{ required: true, message: "请选择导出范围" }]}>
						<Radio.Group orientation="vertical" className={styles.exportScope}>
							<Radio value="page">当前页</Radio>
							<Radio value="all">全部筛选结果</Radio>
							<Radio value="selected" disabled={selectedCount === 0}>
								已选{selectedCount > 0 ? `（${selectedCount}）` : ""}
							</Radio>
						</Radio.Group>
					</Form.Item>
					<div className={clsx(styles.panelFoot, styles.exportFoot, "caption")}>
						<Button type="primary" size="small" htmlType="submit" loading={exporting}>
							导出
						</Button>
					</div>
				</Form>
			</ConfigProvider>
		</div>
	);

	const columnPanel = (
		<div className={styles.panel}>
			<div className={styles.panelHead}>
				<span className={clsx(styles.panelTitle, "strong")}>列配置</span>
				<Button type="link" size="small" onClick={resetColumns}>
					重置
				</Button>
			</div>
			<p className={clsx(styles.panelHint, "caption")}>拖拽调整顺序，固定列不可移动</p>
			<div
				className={styles.list}
				data-col-list
				onPointerMove={handleColumnListPointerMove}
				onPointerUp={endColumnDrag}
				onPointerCancel={endColumnDrag}
			>
				{resolvedOrder.map((key) => {
					const col = colMap.get(key);
					if (!col) return null;
					const pinned = columnFixed(col);
					const locked = lockedKeys.has(key);
					const dragLocked = orderLocked.has(key);
					const checked = locked || !hiddenSet.has(key);
					return (
						<div key={key} data-col-key={key} className={clsx(styles.item, dragging === key && styles.itemDragging)}>
							<span
								className={clsx(styles.handle, dragLocked && styles.handleLocked)}
								title={dragLocked ? (pinned ? "固定列不可排序" : "操作列不可排序") : "拖拽排序"}
								onPointerDown={
									dragLocked
										? undefined
										: (event: PointerEvent<HTMLElement>) => handleColumnHandlePointerDown(event, key)
								}
							>
								<Icon name="HolderOutlined" />
							</span>
							<Checkbox
								classNames={COL_CHECK_CLASS_NAMES}
								checked={checked}
								disabled={locked || (checked && visibleCount <= 1)}
								onChange={(event) => toggleHidden(key, event.target.checked)}
							>
								<span className={clsx(styles.label, "ellipsis")}>{columnTitle(col)}</span>
							</Checkbox>
							{pinned ? (
								<span className={clsx(styles.pin, "caption")}>{pinned === "right" ? "右固定" : "左固定"}</span>
							) : null}
						</div>
					);
				})}
			</div>
		</div>
	);

	return (
		<div className={clsx(styles.root, fullscreen && styles.rootFullscreen, className)}>
			<div className={styles.toolbar}>
				{(toolbar != null || batch != null) && (
					<div className={styles.toolbarLeft}>
						{toolbar}
						{batch}
					</div>
				)}
				<div className={styles.actions}>
					<Tooltip title="刷新">
						<Button
							type="text"
							className={styles.actionBtn}
							aria-label="刷新表格"
							icon={<Icon name="ReloadOutlined" className={spinning ? styles.spin : undefined} />}
							disabled={!onRefresh}
							onClick={() => void onRefresh?.()}
						/>
					</Tooltip>
					{onExport ? (
						<Tooltip title="导出数据">
							<Popover
								trigger="click"
								placement="bottomRight"
								arrow={false}
								destroyOnHidden
								open={exportOpen}
								onOpenChange={handleExportOpenChange}
								content={exportPanel}
							>
								<Button
									type="text"
									className={clsx(styles.actionBtn, exportOpen && styles.actionBtnActive)}
									aria-label="导出表格"
									aria-expanded={exportOpen}
									icon={<Icon name="DownloadOutlined" />}
								/>
							</Popover>
						</Tooltip>
					) : null}
					<Tooltip title="表格密度">
						<Dropdown trigger={["click"]} placement="bottomRight" menu={densityMenu}>
							<Button
								type="text"
								className={clsx(styles.actionBtn, tableSize !== "middle" && styles.actionBtnActive)}
								aria-label="表格密度"
								icon={<Icon name="ColumnHeightOutlined" />}
							/>
						</Dropdown>
					</Tooltip>
					<Tooltip title={fullscreen ? "退出全屏" : "全屏"}>
						<Button
							type="text"
							className={clsx(styles.actionBtn, fullscreen && styles.actionBtnActive)}
							aria-label={fullscreen ? "退出全屏" : "全屏显示表格"}
							aria-pressed={fullscreen}
							icon={fullscreen ? <Icon name="FullscreenExitOutlined" /> : <Icon name="FullscreenOutlined" />}
							onClick={() => setFullscreen((value) => !value)}
						/>
					</Tooltip>
					<Tooltip title="列配置">
						<Popover
							trigger="click"
							placement="bottomRight"
							arrow={false}
							destroyOnHidden
							open={columnsOpen}
							onOpenChange={setColumnsOpen}
							content={columnPanel}
						>
							<Button
								type="text"
								className={clsx(styles.actionBtn, columnsOpen && styles.actionBtnActive)}
								aria-label="列配置"
								aria-expanded={columnsOpen}
								icon={<Icon name="SettingOutlined" />}
							/>
						</Popover>
					</Tooltip>
				</div>
			</div>
			<Table<T>
				{...rest}
				ref={tableRef}
				columns={visible}
				dataSource={error ? [] : dataSource}
				size={tableSize}
				scroll={mergedScroll}
				virtual={virtual}
				locale={{ ...locale, emptyText }}
				pagination={resolvedPagination}
				loading={loading}
				classNames={filledClassNames}
				{...(style === undefined ? {} : { style })}
				{...(rowKey === undefined ? {} : { rowKey })}
				{...(mergedSelection ? { rowSelection: mergedSelection } : {})}
			/>
		</div>
	);
}
