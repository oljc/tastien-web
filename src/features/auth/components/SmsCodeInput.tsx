import { Input, type InputProps, type InputRef } from "antd";
import { AnimatePresence, domAnimation, LazyMotion, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, type Ref, useCallback, useSyncExternalStore } from "react";
import { Icon } from "@/components/Icon";
import styles from "./SmsCodeInput.module.css";

type SmsCodeInputProps = Omit<InputProps, "suffix"> & {
	ref?: Ref<InputRef>;
	onSend: () => void;
	isSending: boolean;
	canSend: boolean;
	/** 下次允许发送的时间戳（毫秒）。 */
	resendAt: number | undefined;
};

function useRemainingSeconds(resendAt = 0) {
	const subscribe = useCallback(
		(notify: () => void) => {
			let timer: number;
			const sync = () => {
				window.clearTimeout(timer);
				// 按截止时间对齐下一秒，后台标签页恢复后直接跳到实际余量。
				const remaining = resendAt - Date.now();
				if (remaining > 0) timer = window.setTimeout(sync, remaining % 1000 || 1000);
				notify();
			};
			if (resendAt <= Date.now()) return () => {};
			sync();
			document.addEventListener("visibilitychange", sync);
			return () => {
				window.clearTimeout(timer);
				document.removeEventListener("visibilitychange", sync);
			};
		},
		[resendAt],
	);
	return useSyncExternalStore(subscribe, () => Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
}

function Roll({ value, children = value }: { value: string; children?: ReactNode }) {
	const reduced = useReducedMotion();
	return reduced ? (
		<span aria-hidden="true">{children}</span>
	) : (
		<AnimatePresence initial={false}>
			<m.span
				key={value}
				aria-hidden="true"
				initial={{ opacity: 0, y: "85%" }}
				animate={{ opacity: 1, y: "0%" }}
				exit={{ opacity: 0, y: "-85%" }}
				transition={{ duration: 0.23, ease: [0.22, 0.75, 0.25, 1] }}
			>
				{children}
			</m.span>
		</AnimatePresence>
	);
}

export function SmsCodeInput({ onSend, isSending, canSend, resendAt, ...input }: SmsCodeInputProps) {
	const seconds = useRemainingSeconds(isSending ? undefined : resendAt);
	const label = isSending ? "发送中" : "获取验证码";
	const digits = String(seconds);

	return (
		<Input
			aria-label="短信验证码"
			placeholder="短信验证码"
			inputMode="numeric"
			maxLength={6}
			autoComplete="one-time-code"
			{...input}
			suffix={
				<button
					type="button"
					className={styles.send}
					aria-label={seconds ? `${seconds} 秒后重发` : label}
					aria-busy={isSending}
					disabled={!canSend || isSending || seconds > 0 || input.disabled}
					onClick={(event) => {
						event.stopPropagation();
						onSend();
					}}
				>
					<LazyMotion features={domAnimation}>
						<Roll value={seconds ? "countdown" : label}>
							{seconds ? (
								<>
									<span className={styles.digit}>
										<Roll value={digits.slice(0, -1)} />
									</span>
									<span className={styles.digit}>
										<Roll value={digits.slice(-1)} />
									</span>
									s 后重发
								</>
							) : isSending ? (
								<>
									<Icon name="LoadingOutlined" spin /> {label}
								</>
							) : (
								label
							)}
						</Roll>
					</LazyMotion>
				</button>
			}
		/>
	);
}
