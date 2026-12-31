import { Button } from "antd";
import { Icon } from "@/components/Icon";
import styles from "../index.module.css";

type State = "idle" | "shrinking" | "loading" | "success" | "failure" | "expanding";

export function LoginSubmit({ state, blocked }: { state: State; blocked: boolean }) {
	const busy = state !== "idle";
	const waiting = state === "shrinking" || state === "loading";
	const icon = state === "success" ? "CheckOutlined" : state === "failure" ? "CloseOutlined" : undefined;

	return (
		<>
			<Button
				type="primary"
				htmlType="submit"
				className={styles.submit}
				data-state={state}
				aria-disabled={blocked || busy}
				aria-busy={waiting}
				aria-label="登录"
				onClick={(event) => {
					if (blocked || busy) event.preventDefault();
				}}
			>
				{icon ? (
					<Icon name={icon} aria-hidden="true" />
				) : state === "loading" ? (
					<span className={styles.spinner} aria-hidden="true" />
				) : (
					<span className={styles.submitLabel} aria-hidden="true">
						登录
					</span>
				)}
			</Button>
			<span className={styles.srOnly} role="status">
				{state === "success" ? "登录成功" : waiting ? "正在登录" : ""}
			</span>
		</>
	);
}
