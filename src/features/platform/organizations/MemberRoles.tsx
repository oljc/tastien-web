import { Select, Tooltip } from "antd";
import { type MouseEvent, useState } from "react";
import { Icon } from "@/components/Icon";
import type { Role } from "./directory";
import styles from "./index.module.css";
export type Access = { roleIds: string[]; defaultRoleId: string | null };
type Props = {
	roles: Role[];
	value?: Access;
	onChange?: (v: Access | undefined) => void;
	disabled?: boolean;
	id?: string;
};
export function RoleChips({ roles, access }: { roles: Role[]; access: Access }) {
	const first = access.defaultRoleId;
	return (
		<span className={styles.roleChips}>
			{[...access.roleIds]
				.sort((a, b) => Number(b === first) - Number(a === first))
				.map((id) => {
					const name = roles.find((r) => r.id === id)?.name ?? "角色不可见";
					return (
						<Tooltip key={id} title={id === first ? "默认角色" : null}>
							<span className={styles.roleChip} data-primary={id === first}>
								{name}
								{id === first && <span className={styles.srOnly}>，默认角色</span>}
							</span>
						</Tooltip>
					);
				})}
		</span>
	);
}
export function MemberRoles({ roles, value, onChange, disabled, id }: Props) {
	const list = value?.roleIds ?? [],
		first = value?.defaultRoleId;
	const [pinned, pin] = useState<string[]>([]);
	const options = roles
		.map((r) => ({ value: r.id, label: r.name, title: `${r.name} · ${r.code}` }))
		.sort((a, b) => Number(pinned.includes(b.value)) - Number(pinned.includes(a.value)));
	function choose(ids: string[], preferred = first) {
		onChange?.(
			ids.length
				? { roleIds: ids, defaultRoleId: preferred && ids.includes(preferred) ? preferred : ids[0] }
				: undefined,
		);
	}
	function hold(e: MouseEvent) {
		e.preventDefault();
		e.stopPropagation();
	}
	function primary(e: MouseEvent, key: string) {
		hold(e);
		if (!disabled && key !== first) choose(list, key);
	}
	return (
		<Select
			{...(id ? { id } : {})}
			mode="multiple"
			menuItemSelectedIcon={null}
			className={styles.memberRoles}
			classNames={{ popup: { root: styles.roleChoices } }}
			aria-label="角色"
			notFoundContent={roles.length ? "未找到匹配角色" : "该部门暂无可分配角色"}
			placeholder={disabled ? "先选择岗位" : "搜索或选择角色，可多选"}
			disabled={!!disabled}
			value={list}
			options={options}
			onOpenChange={(v) => {
				if (v) pin(list);
			}}
			showSearch={{ optionFilterProp: "label" }}
			onChange={(ids) => choose(ids)}
			listHeight={216}
			tagRender={({ value: key, label, onClose, closable }) => (
				<span className={styles.roleChip} data-primary={key === first}>
					<Tooltip title={key === first ? "默认角色" : "设为默认角色"} trigger={["hover", "focus"]}>
						<button
							type="button"
							onMouseDown={hold}
							disabled={disabled}
							aria-pressed={key === first}
							onKeyDown={(e) => e.stopPropagation()}
							onClick={(e) => primary(e, key)}
						>
							{label}
						</button>
					</Tooltip>
					{closable && !disabled && (
						<button
							type="button"
							onMouseDown={hold}
							aria-label={`移除${label}`}
							onClick={(e) => {
								e.stopPropagation();
								onClose(e);
							}}
							onKeyDown={(e) => e.stopPropagation()}
						>
							<Icon name="CloseOutlined" />
						</button>
					)}
				</span>
			)}
			optionRender={({ data }) => (
				<div className={styles.roleChoice}>
					<span>{data.label}</span>
					{list.includes(data.value) && (
						<Tooltip title={data.value === first ? "默认角色" : "设为默认角色"}>
							<button
								type="button"
								className={styles.roleStar}
								tabIndex={-1}
								aria-pressed={data.value === first}
								aria-label={`${data.label}设为默认`}
								onMouseDown={hold}
								onClick={(e) => primary(e, data.value)}
							>
								<Icon name={data.value === first ? "StarFilled" : "StarOutlined"} />
							</button>
						</Tooltip>
					)}
				</div>
			)}
		/>
	);
}
