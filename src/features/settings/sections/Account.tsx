import { Avatar } from "antd";
import { useMeQuery } from "@/session";
import styles from "./section.module.css";

export function AccountSection() {
	const { data, isPending } = useMeQuery();
	const account = data?.account;
	if (!account) return <small>{isPending ? "正在加载账户信息…" : "暂时无法获取账户信息。"}</small>;
	return (
		<dl className={styles.details}>
			<dt>头像</dt>
			<dd>
				<Avatar size={40} src={account.avatar || undefined} style={{ backgroundColor: "var(--ant-color-primary)" }}>
					{account.name?.slice(0, 1) || "用"}
				</Avatar>
			</dd>
			<dt>姓名</dt>
			<dd>{account.name || "—"}</dd>
		</dl>
	);
}
