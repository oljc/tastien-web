import type { FormItemProps } from "antd";
import { Icon } from "@/components/Icon";
import styles from "./index.module.css";
export function help(name: string, title: string): FormItemProps["tooltip"] {
	return {
		title,
		trigger: ["hover", "focus", "click"],
		icon: (
			<button className={styles.help} type="button" aria-label={`${name}说明`}>
				<Icon name="QuestionCircleOutlined" />
			</button>
		),
	};
}
