import { Button, Spin } from "antd";
import { useLayoutEffect, useRef } from "react";
import { startShatter } from "./captchaShatter";
import styles from "../index.module.css";

export function CaptchaSuffix({
	image,
	state,
	disabled,
	onRefresh,
}: {
	image: HTMLImageElement | undefined;
	state: "loading" | "ready" | "failed";
	disabled: boolean;
	onRefresh: (assemble?: ReturnType<typeof startShatter>) => void;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const loading = state === "loading";
	const failed = state === "failed";

	// Keep the final frame visible until React has committed the decoded replacement.
	useLayoutEffect(() => {
		if (!loading && canvas.current) canvas.current.hidden = true;
	}, [loading]);

	return (
		<span className={styles.captchaSlot}>
			<Button
				type="text"
				className={styles.captchaButton}
				styles={{ root: { border: 0, padding: 0, background: "transparent" } }}
				aria-label={failed ? "重试加载图形验证码" : "刷新图形验证码"}
				aria-busy={loading}
				aria-disabled={disabled || loading}
				disabled={disabled}
				onMouseDown={(event) => event.preventDefault()}
				onClick={(event) => {
					if (loading) return;
					if (!image || !canvas.current || failed) return onRefresh();
					const bounds = event.currentTarget.getBoundingClientRect();
					const origin = {
						x: event.detail ? (event.clientX - bounds.left) / bounds.width : 0.5,
						y: event.detail ? (event.clientY - bounds.top) / bounds.height : 0.5,
					};
					onRefresh(startShatter(canvas.current, image, origin));
				}}
			>
				<span className={styles.captchaImage} data-muted={failed || undefined} aria-hidden="true">
					{image && <img src={image.src} alt="图形验证码图片" draggable={false} />}
					<canvas ref={canvas} hidden />
					{loading && <Spin size="small" delay={120} />}
					{failed && <span className={styles.captchaRetry}>重试</span>}
				</span>
			</Button>
			<span className={styles.srOnly} role="status">
				{failed ? "图形验证码加载失败" : loading ? "" : "图形验证码已更新"}
			</span>
		</span>
	);
}
