import { Tooltip } from "antd";
import { Icon } from "@/components/Icon";
import type { components } from "@/types/openapi";
import styles from "./index.module.css";
export type Department = components["schemas"]["Organization"];

const departmentKinds: Record<string, string> = {
	HQ: "总部",
	DEPARTMENT: "职能部门",
	REGION: "战区",
	PROVINCE: "省区",
	CITY: "城市",
	STORE: "门店",
	FRANCHISE: "加盟商",
	WAREHOUSE: "仓库",
	FACTORY: "工厂",
};
const types: Record<string, string> = {
	总部: "BankOutlined",
	职能部门: "TeamOutlined",
	战区: "FlagOutlined",
	省区: "EnvironmentOutlined",
	城市: "CompassOutlined",
	加盟商: "SolutionOutlined",
	门店: "ShopOutlined",
};
const buildings: Record<string, string> = {
	工厂: "M2 21V10l7-4v5l6-4v5h2l.7-9h3L22 21H2Z M6 16h1m4 0h1m4 0h1",
	仓库: "M2 21V8l10-5 10 5v13H2Z M6 21V10h12v11 M6 14h12M6 17.5h12",
};
export function DepartmentIcon({ unit }: { unit: Department }) {
	const kind = departmentKinds[unit.type] ?? unit.type;
	const name = unit.icon || types[kind] || "ApartmentOutlined";
	const path = !unit.icon && buildings[kind];
	return (
		<Tooltip title={kind} mouseEnterDelay={0.5}>
			<span className={styles.unitSymbol} role="img" aria-label={kind}>
				{path ? (
					<svg
						aria-hidden="true"
						viewBox="0 0 24 24"
						width="1em"
						height="1em"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.8"
						strokeLinejoin="round"
						strokeLinecap="round"
					>
						<path d={path} />
					</svg>
				) : (
					<Icon name={name} />
				)}
			</span>
		</Tooltip>
	);
}
