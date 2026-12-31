import { Alert, Button, Flex, Tag } from "antd";
import type { ReactNode } from "react";
import styles from "./platform.module.css";

export function PlatformPage({
	title,
	actions,
	children,
}: {
	title: string;
	actions?: ReactNode;
	children: ReactNode;
}) {
	return (
		<main className={styles.page}>
			<header className={styles.header}>
				<h1 className="heading">{title}</h1>
				{actions && (
					<Flex wrap gap={8}>
						{actions}
					</Flex>
				)}
			</header>
			{children}
		</main>
	);
}

export function QueryFailure({ error, retry }: { error: Error | null; retry: () => unknown }) {
	if (!error) return null;
	return <Alert showIcon type="error" title={error.message} action={<Button onClick={retry}>重试</Button>} />;
}

export function StateLabel({ enabled }: { enabled: boolean }) {
	return <Tag color={enabled ? "success" : "default"}>{enabled ? "启用" : "停用"}</Tag>;
}
