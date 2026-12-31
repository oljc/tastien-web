import { ConfigProvider, Typography } from "antd";
import { env } from "@/app/env";
import { BRAND_PRIMARY } from "@/app/theme";
import { AuthForm } from "@/features/auth";
import { usePageTitle } from "@/hooks/usePageTitle";
import styles from "./index.module.css";

export default function LoginPage() {
	usePageTitle("登录");
	return (
		<main className={styles.page}>
			<ConfigProvider
				componentSize="medium"
				theme={{
					cssVar: { prefix: "ant", key: "css-var-login" },
					token: { colorPrimary: BRAND_PRIMARY, colorLink: BRAND_PRIMARY },
				}}
			>
				<section className={styles.card} aria-labelledby="login-title">
					<header className={styles.brand}>
						<span className="brand-mark" style={{ width: 48 }} aria-hidden="true" />
						<Typography.Title level={1} id="login-title" className={styles.brandTitle}>
							{env.title}
						</Typography.Title>
					</header>
					<div className={styles.auth}>
						<AuthForm />
					</div>
				</section>
			</ConfigProvider>
		</main>
	);
}
