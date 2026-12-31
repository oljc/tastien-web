import { Empty, TreeSelect, type TreeSelectProps } from "antd";
import { type ComponentRef, type Ref, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { type Department, DepartmentIcon } from "./DepartmentIcon";
import styles from "./index.module.css";

type Branch = Department & { children: Branch[] };
type Option = NonNullable<TreeSelectProps["treeData"]>[number];
type Selection = { value: string; label: string };
type Props = {
	units: Department[];
	allowed?: string[];
	disabled?: boolean;
	placeholder?: string;
	allowClear?: boolean;
	id?: string;
	ref?: Ref<ComponentRef<typeof TreeSelect>>;
} & (
	| { multiple: true; value?: string[]; onChange?: (v: string[]) => void }
	| { multiple?: false; value?: string; onChange?: (v: string | undefined) => void }
);

export type { Department } from "./DepartmentIcon";
export { DepartmentIcon } from "./DepartmentIcon";
export function DepartmentPicker({ units, allowed, multiple, value, onChange, placeholder, ref, ...props }: Props) {
	const [query, search] = useState("");
	const [expanded, expand] = useState<(string | number)[]>([]);
	const selected = Array.isArray(value) ? value : value ? [value] : [];
	const term = query.trim().toLowerCase();
	const { index, roots, parents, choices } = useMemo(() => {
		const index = new Map<string, Branch>(units.map((o) => [o.id, { ...o, children: [] }]));
		const roots: Branch[] = [];
		for (const node of index.values()) {
			const parent = index.get(node.parentId ?? "");
			if (parent) parent.children.push(node);
			else roots.push(node);
		}
		const parents = (node?: Department): Department[] => {
			const parent = index.get(node?.parentId ?? "");
			return parent ? [...parents(parent), parent] : [];
		};
		const choices = new Set(allowed ?? units.filter((o) => o.enabled).map((o) => o.id));
		return { index, roots, parents, choices };
	}, [units, allowed]);
	const path = (node: Department) =>
		parents(node)
			.map((p) => p.name)
			.join(" / ");
	const nodeData = (node: Branch): Option | null => {
		const children = term ? [] : node.children.map(nodeData).filter((x) => x !== null);
		const selectable = choices.has(node.id);
		if (!selectable && !children.length) return null;
		const picked = selected.includes(node.id);
		const caption = term ? path(node) : "";
		return {
			key: node.id,
			value: node.id,
			selectable,
			children,
			disabled: !selectable && !children.length,
			title: (
				<div
					className={styles.unitOption}
					data-muted={!selectable}
					title={[path(node), node.name].filter(Boolean).join(" / ")}
				>
					<DepartmentIcon unit={node} />
					<div>
						<span>{node.name}</span>
						{caption && <small>{caption}</small>}
					</div>
					{picked ? (
						<Icon name="CheckOutlined" className={styles.unitCheck} />
					) : !selectable ? (
						<small>仅浏览</small>
					) : (
						<code>{node.code}</code>
					)}
				</div>
			),
		};
	};
	const data = term
		? [...index.values()]
				.filter(
					(o) =>
						choices.has(o.id) &&
						term.split(/\s+/).every((t) => `${o.name} ${o.code} ${path(o)}`.toLowerCase().includes(t)),
				)
				.sort((a, b) => Number(b.name.toLowerCase().includes(term)) - Number(a.name.toLowerCase().includes(term)))
				.map(nodeData)
				.filter((x) => x !== null)
		: roots.map(nodeData).filter((x) => x !== null);
	const values = selected.map((id) => ({
		value: id,
		label: index.get(id)?.name ?? id,
	}));
	return (
		<TreeSelect<Selection | Selection[] | undefined>
			{...props}
			ref={ref}
			className={styles.departmentPicker}
			classNames={{ popup: { root: styles.unitPopup } }}
			style={{ width: "100%" }}
			multiple={!!multiple}
			labelInValue
			value={multiple ? values : values[0]}
			prefix={term ? <Icon name="SearchOutlined" /> : <Icon name="ApartmentOutlined" />}
			placeholder={placeholder || "选择部门或输入名称、编码搜索"}
			maxTagCount="responsive"
			virtual={!term}
			listHeight={245}
			treeData={data}
			treeExpandedKeys={expanded}
			onTreeExpand={expand}
			switcherIcon={({ expanded }: { expanded?: boolean }) =>
				expanded ? <Icon name="MinusSquareOutlined" /> : <Icon name="PlusSquareOutlined" />
			}
			showSearch={{
				filterTreeNode: false,
				searchValue: query,
				onSearch: search,
			}}
			onOpenChange={(visible) => {
				search("");
				if (visible)
					expand([
						...new Set([
							...roots.map((x) => x.id),
							...selected.flatMap((id) => parents(index.get(id)).map((x) => x.id)),
							...selected,
						]),
					]);
			}}
			onChange={(next) => {
				search("");
				if (multiple) onChange?.(Array.isArray(next) ? next.map((x) => x.value) : []);
				else if (!Array.isArray(next) && next?.value !== value) onChange?.(next?.value);
			}}
			notFoundContent={
				<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={term ? "未找到匹配项" : "暂无可选部门"} />
			}
			popupRender={(list) => (
				<>
					<div className={styles.unitHint}>
						{term ? (
							`搜索结果 · ${data.length}`
						) : (
							<>
								<Icon name="SearchOutlined" /> 输入名称或编码搜索
							</>
						)}
					</div>
					{list}
				</>
			)}
		/>
	);
}
