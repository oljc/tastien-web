import { env } from "@/app/env";
import styles from "./section.module.css";
export function SystemSection() {
	return (
		<dl className={styles.details}>
			<dt>应用名称</dt>
			<dd>{env.title}</dd>
			<dt>版本</dt>
			<dd>{env.version || "—"}</dd>
			<dt>API 地址</dt>
			<dd>{env.apiBaseUrl || "—"}</dd>
		</dl>
	);
}
