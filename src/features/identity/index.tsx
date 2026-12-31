import { useQueryClient } from "@tanstack/react-query";
import { Button, Space, Typography } from "antd";
import { useState } from "react";
import { useNavigate } from "react-router";
import { env } from "@/app/env";
import { feedbackScope, message } from "@/components/Feedback";
import { changeOrganization, logoutSession, useMe } from "@/session";
import { useTabStore } from "@/stores/tab-store";
import styles from "./index.module.css";

export default function IdentityPage() {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const identities = useMe()?.identities ?? [];
	const [busy, setBusy] = useState(false);
	const select = async (id?: string, roleId?: string | null) => {
		const active = feedbackScope();
		setBusy(true);
		try {
			if (id) await changeOrganization(queryClient, id, roleId);
			else await logoutSession(queryClient);
			await navigate(id ? "/" : "/login", { replace: true });
			if (id) useTabStore.getState().resetTabs();
		} catch (e) {
			if (active()) message.error(e instanceof Error ? e.message : "操作失败");
		} finally {
			setBusy(false);
		}
	};
	return (
		<div className={styles.page}>
			<header className={`${styles.header} heading`}>
				<span className="brand-mark" style={{ width: 32 }} aria-hidden="true" />
				{env.title}
			</header>
			<main className={styles.box}>
				<Typography.Title level={4}>选择工作身份</Typography.Title>
				<Space orientation="vertical" style={{ width: "100%" }}>
					{identities.length === 0 && (
						<Typography.Paragraph>暂无可用工作身份，请联系管理员分配组织和角色。</Typography.Paragraph>
					)}
					{identities.map((item) => (
						<Button
							block
							disabled={busy}
							key={`${item.id}:${item.roleId ?? ""}`}
							onClick={() => void select(item.id, item.roleId)}
						>
							{item.orgName} · {item.title}
						</Button>
					))}
					<Button type="link" onClick={() => void navigate("/account/security")}>
						个人安全
					</Button>
					<Button type="link" disabled={busy} onClick={() => void select()}>
						退出登录
					</Button>
				</Space>
			</main>
			<footer className={`${styles.footer} caption`}>Copyright © 2026 {env.title}</footer>
		</div>
	);
}
