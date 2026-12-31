import type { ReactNode } from "react";
import { createStore } from "zustand/vanilla";
import type { IconName } from "@/components/Icon";
import { type Notice, Scheduler } from "./scheduler.ts";

export type MessageKey = string | number;
export type MessageType = "info" | "success" | "warning" | "error" | "loading";
export type MessageAction = {
	label: string;
	onClick: (message: MessageInstance) => void | Promise<void>;
};

export type MessageOptions = {
	key?: MessageKey;
	title: string;
	/** 显示在标题下方的补充内容。 */
	content?: ReactNode;
	icon?: IconName | null;
	closable?: boolean;
	action?: MessageAction | null;
	/** 秒。默认按消息类型和内容计算，0 表示常驻。 */
	duration?: number;
};

export type LoadingOptions = MessageOptions & {
	/** 0–100，null 恢复旋转图标。达到 100 仍等待真实结果。 */
	progress?: number | null;
};

export type MessageOpenOptions =
	(MessageOptions & { type?: Exclude<MessageType, "loading"> }) | (LoadingOptions & { type: "loading" });

type Patch<T> = { [K in Exclude<keyof T, "key">]?: T[K] | undefined };
export type MessagePatch = Patch<MessageOptions>;
export type LoadingPatch = Patch<LoadingOptions>;
type Change = (input: string | MessagePatch) => void;

/** 同类型局部覆盖，undefined 保留，null 清除。切换类型需要新标题。 */
export type MessageInstance = {
	readonly key: MessageKey;
	success: Change;
	info: Change;
	warning: Change;
	error: Change;
	loading: (input: string | LoadingPatch) => void;
	close: () => void;
};

export type MessagePromiseOptions<T> = Pick<MessageOptions, "key" | "closable"> & {
	loading: string;
	/** 返回 null 可静默结束，例如业务已有专用结果弹窗。 */
	success: string | ((data: T) => string | null);
	error: string | ((error: unknown) => string);
};

type Snapshot = { notices: readonly Notice[]; expanded: boolean; paused: boolean; session: number };
const queue = new Scheduler();
let session = 0;
export const feedbackStore = createStore<Snapshot>(() => ({ notices: [], expanded: false, paused: false, session }));
let timer: ReturnType<typeof setTimeout> | undefined;
let frame: number | undefined;

function publish() {
	frame = undefined;
	feedbackStore.setState({ notices: queue.notices, expanded: queue.expanded, paused: queue.paused, session });
}

// 全局只唤醒最近一次到期事件。进度连续变化时每帧只推送一次，切换状态和关闭立即生效。
export function updateFeedback<T>(update: (queue: Scheduler) => T, batch = false): T {
	queue.advance(performance.now());
	try {
		return update(queue);
	} finally {
		clearTimeout(timer);
		const delay = queue.schedule();
		if (Number.isFinite(delay)) {
			timer = setTimeout(() => updateFeedback(() => {}), Math.min(Math.ceil(delay), 2_147_483_647));
		}
		if (batch && typeof requestAnimationFrame === "function") {
			frame ??= requestAnimationFrame(publish);
		} else {
			if (frame !== undefined) cancelAnimationFrame(frame);
			publish();
		}
	}
}

export function resetFeedback() {
	session++;
	updateFeedback((queue) => queue.destroy());
}

/** 旧业务回调在 await 后补发提示前确认会话仍然有效。 */
export function feedbackScope() {
	const current = session;
	return () => current === session;
}

function createInstance(key: MessageKey): MessageInstance {
	function change(type: MessageType) {
		return (input: string | LoadingPatch) => {
			if (!queue.isActive(instance)) return;
			const patch = typeof input === "string" ? { title: input } : input;
			updateFeedback((q) => q.change(instance, type, patch), type === "loading" && patch.progress !== undefined);
		};
	}
	const instance: MessageInstance = {
		key,
		success: change("success"),
		info: change("info"),
		warning: change("warning"),
		error: change("error"),
		loading: change("loading"),
		close() {
			if (queue.isActive(instance)) updateFeedback((q) => q.close(instance));
		},
	};
	return Object.freeze(instance);
}

function send(type: MessageType, input: string | LoadingOptions, task = false) {
	const options = typeof input === "string" ? { title: input } : input;
	const instance = createInstance(options.key ?? crypto.randomUUID());
	const source = typeof location === "undefined" ? "" : location.pathname;
	return updateFeedback((q) => q.send(instance, type, options, source, task));
}

// 仅在同一次拒绝向外传播时抑制表单兜底，避免吞掉后续重复使用的异常。
const reported = new Set<unknown>();

export function hasFeedback(error: unknown) {
	return reported.has(error);
}

function isCancelled(error: unknown) {
	return error instanceof Error && (error.name === "AbortError" || ("type" in error && error.type === "cancel"));
}

export async function runFeedbackAction(instance: MessageInstance) {
	const action = updateFeedback((q) => q.beginAction(instance));
	if (!action) return;
	try {
		await action.onClick(instance);
	} catch (error) {
		if (isCancelled(error) || hasFeedback(error)) instance.close();
		else instance.error({ title: "操作失败，请稍后重试", action });
	} finally {
		if (queue.isActive(instance)) updateFeedback((q) => q.endAction(instance));
	}
}

function resolveText<T>(text: string | ((value: T) => string | null), value: T, fallback: string) {
	if (typeof text === "string") return text;
	try {
		return text(value);
	} catch {
		// 文案生成失败不能改变业务结果或遗留永久加载提示。
		return fallback;
	}
}

async function promise<T>(task: Promise<T>, description: string | MessagePromiseOptions<T>): Promise<T> {
	const options =
		typeof description === "string"
			? { loading: `正在${description}`, success: `${description}成功`, error: `${description}失败` }
			: description;
	const { loading, success, error, ...settings } = options;
	const instance = send("loading", { ...settings, title: loading }, true);
	let value: T;
	try {
		value = await task;
	} catch (reason) {
		reported.add(reason);
		setTimeout(() => reported.delete(reason), 0);
		if (queue.isActive(instance)) {
			const title = isCancelled(reason) ? null : resolveText(error, reason, "操作失败");
			if (title === null) instance.close();
			else instance.error(title);
		}
		throw reason;
	}
	if (queue.isActive(instance)) {
		const title = resolveText(success, value, "操作成功");
		if (title === null) instance.close();
		else instance.success(title);
	}
	return value;
}

/** 每次显式指定相同 key 的调用都会接管原消息，旧实例随即失效。 */
export const message = {
	info: (input: string | MessageOptions) => send("info", input),
	success: (input: string | MessageOptions) => send("success", input),
	warning: (input: string | MessageOptions) => send("warning", input),
	error: (input: string | MessageOptions) => send("error", input),
	loading: (input: string | LoadingOptions) => send("loading", input),
	open({ type = "info", ...options }: MessageOpenOptions) {
		return send(type, options);
	},
	promise,
	destroy(key?: MessageKey) {
		updateFeedback((q) => q.destroy(key));
	},
};

export type MessageApi = typeof message;
