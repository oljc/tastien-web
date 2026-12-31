import type { LoadingOptions, LoadingPatch, MessageInstance, MessageKey, MessageType } from "./message.ts";

// 调度时间统一使用毫秒，只有调用方传入的 duration 使用秒。
const PRIORITY = { error: 0, warning: 1, success: 2, info: 3, loading: 4 };
const DURATION = { error: 3500, warning: 3000, success: 2000, info: 2500, loading: Infinity };
const CONTENT_EXTRA = 800;
const ACTION_MIN = 4500;
const LOADING_DELAY = 250;
const MIN_READ = 800;
const MIN_RESUME = 1000;
const MAX_WAIT = 10000;
const MERGE_WINDOW = 1000;

export type Notice = Omit<LoadingOptions, "key" | "duration" | "progress"> & {
	id: number;
	instance: MessageInstance;
	type: MessageType;
	progress?: number;
	count: number;
	busy: boolean;
};

// 时间字段只在队列内修改，React 仅订阅不可变的 notice。
type Entry = {
	notice: Notice;
	source: string | undefined;
	order: number;
	created: number;
	ready: number;
	left: number;
	read: number;
	wait: number;
};

function lifetime(notice: Notice, seconds?: number) {
	if (seconds !== undefined && Number.isFinite(seconds) && seconds >= 0)
		return seconds === 0 ? Infinity : seconds * 1000;
	const duration = DURATION[notice.type] + (hasContent(notice) ? CONTENT_EXTRA : 0);
	return notice.action ? Math.max(duration, ACTION_MIN) : duration;
}

export function hasContent({ content }: Notice) {
	return content != null && typeof content !== "boolean" && content !== "";
}

function expiresInQueue({ notice, left }: Entry) {
	return !notice.busy && Number.isFinite(left) && (notice.type === "success" || notice.type === "info");
}

function canMerge(type: MessageType, options: LoadingOptions) {
	return (
		type !== "loading" &&
		options.key === undefined &&
		options.duration === undefined &&
		!options.action &&
		(options.content == null || typeof options.content === "string")
	);
}

function normalizeProgress(value: number | null | undefined) {
	return value != null && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : undefined;
}

/** 同类只改提供的字段，切换类型时只继承关闭选项，保留原来的 DOM 标识。 */
function compose(
	id: number,
	instance: MessageInstance,
	type: MessageType,
	patch: LoadingPatch,
	previous?: Notice,
): Notice {
	const same = previous?.type === type ? previous : undefined;
	const title = patch.title ?? same?.title;
	if (title === undefined) throw new TypeError("创建消息或切换类型时需要提供 title");
	const progress =
		type === "loading"
			? patch.progress === undefined
				? same?.progress
				: normalizeProgress(patch.progress)
			: undefined;
	return {
		id,
		instance,
		type,
		title,
		content: patch.content === undefined ? same?.content : patch.content,
		icon: patch.icon === undefined ? (same?.icon ?? null) : patch.icon,
		action: patch.action === undefined ? (same?.action ?? null) : patch.action,
		closable: patch.closable ?? previous?.closable ?? false,
		...(progress === undefined ? {} : { progress }),
		count: same?.title === title ? same.count : 1,
		busy: previous?.instance === instance && previous.busy,
	};
}

/** 每次事件先结算上一个可见区间，再更新队列。所有时间使用同一个单调时钟。 */
export class Scheduler {
	private sequence = 0;
	private last = 0;
	private items: Entry[] = [];
	private pending = new Map<MessageKey, Entry>();
	private interacting = false;
	hidden = false;

	get paused() {
		return this.interacting || this.hidden;
	}

	get expanded() {
		return this.interacting && this.items.length > 1;
	}

	get notices(): readonly Notice[] {
		return this.items.map((item) => item.notice);
	}

	interact(value: boolean) {
		if (this.interacting && !value && this.items.length) {
			const current = this.items[0];
			current.left = Math.max(MIN_RESUME, current.left);
		}
		this.interacting = value && this.items.length > 0;
	}

	advance(now: number) {
		const elapsed = now - this.last;
		this.last = now;
		if (!this.paused && elapsed > 0) {
			this.items = this.items.filter((item, i) => {
				if (i === 0) {
					if (!item.notice.busy) item.left -= elapsed;
					item.read += elapsed;
				} else if (!item.notice.busy) item.wait += elapsed;
				return item.left > 0 && (!expiresInQueue(item) || item.wait < MAX_WAIT);
			});
		}
		for (const [key, item] of this.pending) {
			if (item.ready > now) continue;
			this.pending.delete(key);
			this.items.push(item);
		}
	}

	private find(key: MessageKey) {
		return this.pending.get(key) ?? this.items.find(({ notice }) => notice.instance.key === key);
	}

	// 实例本身就是所有权凭据。键相同的旧实例和异步回调不能修改新消息。
	private owned(instance: MessageInstance) {
		const item = this.find(instance.key);
		return item?.notice.instance === instance ? item : undefined;
	}

	isActive(instance: MessageInstance) {
		return !!this.owned(instance);
	}

	send(instance: MessageInstance, type: MessageType, options: LoadingOptions, source: string, task = false) {
		const merge = !task && canMerge(type, options);
		if (merge) {
			const same = this.items.find(
				({ notice, source: path, created }) =>
					path === source &&
					this.last - created < MERGE_WINDOW &&
					notice.type === type &&
					notice.title === options.title &&
					(notice.content ?? null) === (options.content ?? null) &&
					notice.icon === (options.icon ?? null) &&
					notice.closable === !!options.closable,
			);
			if (same) {
				same.notice = { ...same.notice, count: same.notice.count + 1 };
				return same.notice.instance;
			}
		}

		const current = this.find(instance.key);
		const pending = this.pending.delete(instance.key);
		if (current && !pending && !task) {
			this.replace(current, instance, type, options);
			return instance;
		}

		// 新任务不能继承上一任务的进度和操作。已有可见消息时直接原位切换。
		const order = ++this.sequence;
		const notice = compose(current?.notice.id ?? order, instance, type, {
			...options,
			closable: options.closable ?? current?.notice.closable ?? false,
		});
		const entry: Entry = {
			notice,
			order,
			source: merge ? source : undefined,
			created: this.last,
			ready: this.last,
			left: lifetime(notice, options.duration),
			read: 0,
			wait: 0,
		};
		if (current && !pending) this.items[this.items.indexOf(current)] = entry;
		else if (task) {
			entry.ready += LOADING_DELAY;
			this.pending.set(instance.key, entry);
		} else this.items.push(entry);
		return instance;
	}

	private replace(item: Entry, instance: MessageInstance, type: MessageType, patch: LoadingPatch) {
		const previous = item.notice;
		item.notice = compose(previous.id, instance, type, patch, previous);
		item.source = undefined;
		if (type !== previous.type || patch.duration !== undefined) {
			item.left = lifetime(item.notice, patch.duration);
			item.read = item.wait = 0;
			if (type !== previous.type) item.order = ++this.sequence;
		}
	}

	change(instance: MessageInstance, type: MessageType, patch: LoadingPatch) {
		const item = this.owned(instance);
		if (!item) return;
		this.replace(item, instance, type, patch);
		if (this.pending.delete(instance.key)) this.items.push(item);
	}

	beginAction(instance: MessageInstance) {
		const item = this.owned(instance);
		if (!item?.notice.action || item.notice.busy) return;
		item.notice = { ...item.notice, busy: true };
		return item.notice.action;
	}

	endAction(instance: MessageInstance) {
		const item = this.owned(instance);
		if (item?.notice.busy) item.notice = { ...item.notice, busy: false };
	}

	close(instance: MessageInstance) {
		if (this.owned(instance)) this.destroy(instance.key);
	}

	destroy(key?: MessageKey) {
		if (key === undefined) {
			this.pending.clear();
			this.items = [];
		} else {
			this.pending.delete(key);
			this.items = this.items.filter(({ notice }) => notice.instance.key !== key);
		}
		if (!this.items.length) this.interacting = false;
	}

	/** 展开时不排序。折叠时同级按到达次序，普通抢占需给前台留出最短阅读时间。 */
	schedule() {
		let delay = Infinity;
		for (const task of this.pending.values()) delay = Math.min(delay, task.ready - this.last);
		if (this.paused || !this.items.length) return delay;

		const current = this.items[0];
		this.items.sort((a, b) => PRIORITY[a.notice.type] - PRIORITY[b.notice.type] || a.order - b.order);
		const best = this.items[0];
		if (
			current !== best &&
			best.notice.type !== "error" &&
			current.notice.type !== "loading" &&
			current.read < MIN_READ
		) {
			delay = Math.min(delay, MIN_READ - current.read);
			this.items.splice(this.items.indexOf(current), 1);
			this.items.unshift(current);
		}
		if (!this.items[0].notice.busy) delay = Math.min(delay, this.items[0].left);
		for (const item of this.items.slice(1)) {
			if (expiresInQueue(item)) delay = Math.min(delay, MAX_WAIT - item.wait);
		}
		return delay;
	}
}
