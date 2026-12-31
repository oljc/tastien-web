import { Button, Space, Typography } from "antd";
import clsx from "clsx";
import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useMe } from "@/session";
import styles from "./index.module.css";

type ErrorStateProps = {
	code: string;
	title: string;
	description: string;
	path?: string;
	actions: ReactNode;
};

function ErrorState({ code, title, description, path, actions }: ErrorStateProps) {
	usePageTitle(title);

	return (
		<main className={styles.page}>
			<div className={styles.inner}>
				<p className={styles.stage} aria-hidden="true">
					{code}
				</p>
				<Typography.Title level={4} className={styles.title}>
					{title}
				</Typography.Title>
				<p className={clsx(styles.desc, "subtitle")}>{description}</p>
				{path ? <code className={clsx(styles.path, "caption", "ellipsis")}>{path}</code> : null}
				<Space className={styles.actions} align="center" wrap>
					{actions}
				</Space>
			</div>
		</main>
	);
}

function useErrorActions() {
	const navigate = useNavigate();
	const isSignedIn = Boolean(useMe());
	const home = isSignedIn ? "/" : "/login";
	const homeLabel = isSignedIn ? "返回首页" : "去登录";

	return {
		isSignedIn,
		homeLabel,
		handleGoHome: () => navigate(home),
		handleGoBack: () => {
			if (window.history.length > 1) navigate(-1);
			else navigate(home);
		},
	};
}

export function ForbiddenPage() {
	const { handleGoHome, handleGoBack, homeLabel } = useErrorActions();
	return (
		<ErrorState
			code="403"
			title="没有访问权限"
			description="当前角色无法打开这个页面，可返回首页或联系管理员开通菜单。"
			actions={
				<>
					<Button type="primary" onClick={handleGoHome}>
						{homeLabel}
					</Button>
					<Button onClick={handleGoBack}>返回上一页</Button>
				</>
			}
		/>
	);
}

export function NotFoundPage() {
	const location = useLocation();
	const { handleGoHome, handleGoBack, homeLabel, isSignedIn } = useErrorActions();
	const path = `${location.pathname}${location.search}`;

	return (
		<ErrorState
			code="404"
			title="找不到这个页面"
			description={
				isSignedIn
					? "地址可能写错了，或内容已被删除。请核对链接，或重新进入。"
					: "地址可能写错了，或内容已被删除。请核对链接后再试。"
			}
			path={path}
			actions={
				<>
					<Button type="primary" onClick={handleGoHome}>
						{homeLabel}
					</Button>
					<Button onClick={handleGoBack}>返回上一页</Button>
				</>
			}
		/>
	);
}

export function ServerErrorPage() {
	const navigate = useNavigate();
	const { handleGoHome, homeLabel } = useErrorActions();
	return (
		<ErrorState
			code="500"
			title="服务暂时不可用"
			description="系统没有响应这次请求。稍等片刻再试。"
			actions={
				<>
					<Button type="primary" onClick={() => navigate(0)}>
						重试
					</Button>
					<Button onClick={handleGoHome}>{homeLabel}</Button>
				</>
			}
		/>
	);
}

export function UnauthorizedPage() {
	const navigate = useNavigate();
	return (
		<ErrorState
			code="401"
			title="登录已失效"
			description="会话已过期或尚未登录。重新登录后即可继续。"
			actions={
				<Button type="primary" onClick={() => navigate("/login")}>
					去登录
				</Button>
			}
		/>
	);
}
