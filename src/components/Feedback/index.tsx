import {
	AnimatePresence,
	type MotionProps,
	type MotionStyle,
	motion,
	type Transition,
	useIsPresent,
	usePresenceData,
	useReducedMotion,
} from "motion/react";
import { type CSSProperties, type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "zustand";
import { Icon, type IconName } from "@/components/Icon";
import { feedbackStore, type MessageType, runFeedbackAction, updateFeedback } from "./message";
import { hasContent, type Notice } from "./scheduler";
import styles from "./index.module.css";

export type {
	LoadingOptions,
	LoadingPatch,
	MessageAction,
	MessageApi,
	MessageInstance,
	MessageKey,
	MessageOpenOptions,
	MessageOptions,
	MessagePatch,
	MessagePromiseOptions,
	MessageType,
} from "./message";
export { feedbackScope, hasFeedback, message, resetFeedback } from "./message";

function interact(value: boolean) {
	if (feedbackStore.getState().paused === value && !document.hidden) return;
	updateFeedback((queue) => {
		queue.interact(value);
	});
}

function syncVisibility() {
	updateFeedback((queue) => {
		queue.hidden = document.hidden;
	});
}

export function Feedback() {
	const { notices, expanded, paused, session } = useStore(feedbackStore);
	const reduced = useReducedMotion();
	const feedback = useRef<HTMLDivElement>(null);
	const keyboard = useRef(false);
	const touch = useRef(false);
	const hasNotices = notices.length > 0;
	const multiple = notices.length > 1;
	const layers = !expanded && multiple ? Math.min(notices.length - 1, 2) : 0;
	const layerColors = layers
		? {
				"--near-tone": messageTone(notices[1]),
				"--far-tone": layers === 2 ? messageTone(notices[2]) : undefined,
			}
		: undefined;

	useEffect(() => {
		syncVisibility();
		document.addEventListener("visibilitychange", syncVisibility);
		return () => document.removeEventListener("visibilitychange", syncVisibility);
	}, []);

	// 仅在队列超过可视高度时启用滚动，防止正常状态下裁掉阴影与退场动画。
	useEffect(() => {
		const element = feedback.current;
		if (!element || !hasNotices) return;
		const observer = new ResizeObserver(() => {
			// 动画的 transform 会暂时撑大 scrollHeight，用最后一条的布局位置判断。
			const last = element.querySelector<HTMLElement>(':scope > :nth-last-child(1 of [data-state="visible"])');
			element.toggleAttribute("data-scrollable", !!last && last.offsetTop + last.offsetHeight > element.clientHeight);
		});
		observer.observe(element);
		return () => {
			observer.disconnect();
			element.removeAttribute("data-scrollable");
		};
	}, [hasNotices]);

	useEffect(() => {
		if (!paused) {
			feedback.current?.scrollTo(0, 0);
			keyboard.current = false;
			return;
		}
		const outside = (event: PointerEvent) => {
			if (event.target instanceof Node && !feedback.current?.contains(event.target)) interact(false);
		};
		const handleEscape = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			if (feedback.current?.contains(document.activeElement)) feedback.current.focus({ preventScroll: true });
			interact(false);
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("keydown", handleEscape);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("keydown", handleEscape);
		};
	}, [paused]);

	// Portal 跨过根节点的层叠上下文，同时继承应用主题的 CSS 变量。
	return createPortal(
		// biome-ignore lint/a11y/useSemanticElements: 非表单反馈组，保留可选中文本与独立的操作焦点。
		<div
			role="group"
			key={session}
			ref={feedback}
			className={`css-var-app ${styles.feedback}`}
			data-layers={layers || undefined}
			style={layerColors as CSSProperties}
			aria-live="polite"
			aria-relevant="additions text"
			aria-label={multiple ? `${notices.length} 条反馈，按回车键${expanded ? "收起" : "展开"}` : "消息反馈"}
			tabIndex={multiple ? 0 : -1}
			onPointerEnter={(event) => {
				if (event.pointerType === "mouse") interact(true);
			}}
			onPointerLeave={(event) => {
				if (event.pointerType === "mouse" && !keyboard.current) interact(false);
			}}
			onPointerDown={(event) => {
				touch.current = event.pointerType !== "mouse";
				keyboard.current = false;
			}}
			onClick={(event) => {
				if (multiple && (event.detail === 0 || touch.current)) interact(!expanded);
			}}
			onKeyDown={(event) => {
				if (!multiple || event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;
				event.preventDefault();
				if (event.repeat) return;
				keyboard.current = !expanded;
				interact(!expanded);
			}}
			onFocus={(event) => {
				if (!event.target.matches(":focus-visible")) return;
				keyboard.current = true;
				if (event.target !== event.currentTarget) interact(true);
			}}
			onBlur={(event) => {
				if (event.currentTarget.contains(event.relatedTarget)) return;
				if (keyboard.current) interact(false);
				keyboard.current = false;
			}}
		>
			<AnimatePresence mode="popLayout" custom={!hasNotices}>
				{notices.map((notice, index) => (
					<Message
						key={notice.id}
						notice={notice}
						index={index}
						zIndex={notices.length - index}
						expanded={expanded}
						reduced={!!reduced}
					/>
				))}
			</AnimatePresence>
		</div>,
		document.body,
	);
}

function messageTone({ type, progress }: Pick<Notice, "type" | "progress">) {
	if (type === "info" || type === "loading" || progress !== undefined) return "var(--ant-blue-6)";
	return `var(--ant-color-${type})`;
}

const enter = { type: "spring", stiffness: 420, damping: 23 } as const;
const immediate = { duration: 0 };

function messageTransition(index: number, expanded: boolean, reduced: boolean): Transition {
	if (reduced) return immediate;
	const layout = {
		duration: 0.21,
		delay: expanded ? Math.min(5, Math.max(0, index - 1)) * 0.065 : 0,
		ease: [0.3, 0.06, 0.24, 1],
	} as const;
	return index === 0 ? { layout, y: enter, scale: enter, opacity: { duration: 0.14 } } : { ...layout, layout };
}

function messageExit(shrink: boolean, reduced: boolean) {
	if (reduced) return { opacity: 0, transition: immediate };
	if (shrink) return { opacity: 0, transition: { delay: 0.15, duration: 0.08 } };
	return { opacity: 0, y: -7, transition: { duration: 0.145, ease: "easeIn" as const } };
}

const STATUS_ICON_SIZE = 21;
const CLOSE_ICON_SIZE = 16;

const icons = {
	success: "CheckCircleFilled",
	info: "InfoCircleFilled",
	error: "CloseCircleFilled",
	warning: "ExclamationCircleFilled",
	loading: "ClockCircleOutlined",
} satisfies Record<MessageType, IconName>;

// 只在已显示的消息转入加载时延迟文案和图标，外框立即按新布局收放。
const RETRY_DELAY = 150;
type Presentation = { type: MessageType; title: string } & (
	| { phase: "pending"; previous: MessageType }
	| { phase: "idle" | "trace" | "direct" }
);

function usePresentation({ type, title, progress, icon }: Notice) {
	const [view, setView] = useState<Presentation>({
		type,
		title,
		phase: "idle",
	});
	const plainLoading = type === "loading" && progress === undefined && !icon;
	if (view.type !== type && plainLoading) {
		setView({ type, title: view.title, previous: view.type, phase: "pending" });
	} else if (view.type !== type) {
		const result = view.type === "loading" && (type === "success" || type === "error");
		setView({ type, title, phase: result ? (view.phase === "pending" ? "direct" : "trace") : "idle" });
	} else if ((view.phase === "pending" && !plainLoading) || (type !== "loading" && view.title !== title)) {
		setView({ type, title, phase: "idle" });
	}
	const pending = view.phase === "pending";
	useEffect(() => {
		if (!pending) return;
		const timer = setTimeout(
			() => setView((current) => (current === view ? { ...current, phase: "idle" } : current)),
			RETRY_DELAY,
		);
		return () => clearTimeout(timer);
	}, [pending, view]);
	return view;
}

function Status({ notice, reduced, phase }: { notice: Notice; reduced: boolean; phase: Presentation["phase"] }) {
	const { type, progress, icon } = notice;
	const result = phase === "trace" || phase === "direct";
	if (progress === undefined && (icon || reduced || (type !== "loading" && !result))) {
		return <Icon name={icon ?? icons[type]} size={STATUS_ICON_SIZE} />;
	}
	const spinning = type === "loading" && progress === undefined;
	return (
		<svg
			className={styles.ring}
			data-phase={spinning ? "spin" : phase}
			width={STATUS_ICON_SIZE}
			height={STATUS_ICON_SIZE}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			aria-hidden
		>
			{progress !== undefined && <circle cx="12" cy="12" r="10" opacity=".18" />}
			<circle
				className={styles.progressArc}
				cx="12"
				cy="12"
				r="10"
				pathLength="100"
				strokeDasharray="100"
				strokeDashoffset={result ? 0 : 100 - (progress ?? 25)}
			/>
			{result && (
				<path
					className={styles.resultMark}
					d={type === "success" ? "M7 12l3.5 4 6.5-8" : "M8 8l8 8M16 8l-8 8"}
					pathLength="1"
					stroke="white"
					strokeWidth="1.9"
				/>
			)}
		</svg>
	);
}

type LayoutProps = Pick<MotionProps, "layout" | "layoutDependency" | "transition">;
type ControlProps = {
	layoutProps?: LayoutProps;
	className: string;
	label: string;
	children: ReactNode;
	activate: () => void;
	disabled?: boolean;
};

function Control({ layoutProps, className, label, children, activate, disabled }: ControlProps) {
	return (
		<motion.span
			{...layoutProps}
			role="button"
			tabIndex={disabled ? -1 : 0}
			aria-disabled={disabled || undefined}
			className={className}
			aria-label={label}
			onClick={(event) => {
				event.stopPropagation();
				if (!disabled) activate();
			}}
			onKeyDown={(event) => {
				if (event.key !== "Enter" && event.key !== " ") return;
				event.preventDefault();
				event.stopPropagation();
				if (event.repeat) return;
				// 操作后当前控件可能卸载，先把焦点移回反馈组。
				event.currentTarget.closest<HTMLElement>('[role="group"]')?.focus({ preventScroll: true });
				if (!disabled) activate();
			}}
		>
			{children}
		</motion.span>
	);
}

// 短操作和中文句尾一起换行，避免操作独占一行。自定义节点保留原排版。
function description(content: ReactNode, action: ReactNode) {
	const tail =
		action && typeof content === "string" ? content.match(/[\p{Script=Han}\d ]{2,6}[。！？]?$/u)?.[0] : undefined;
	if (typeof content === "string" && tail) {
		return (
			<>
				{content.slice(0, -tail.length)}
				<span className={styles.tail}>
					{tail}
					{action}
				</span>
			</>
		);
	}
	return (
		<>
			{content}
			{action}
		</>
	);
}

type MessageProps = {
	ref?: Ref<HTMLDivElement>;
	notice: Notice;
	index: number;
	zIndex: number;
	expanded: boolean;
	reduced: boolean;
};

function Message({ ref, notice, index, zIndex, expanded, reduced }: MessageProps) {
	const present = useIsPresent();
	const empty = usePresenceData() === true;
	const stacked = !expanded && index > 0;
	const shrink = empty && index === 0 && !reduced;
	const state = present ? (stacked ? "stacked" : "visible") : shrink ? "shrinking" : "exiting";
	const { title, content, count, action, instance, progress, closable, busy } = notice;

	const view = usePresentation(notice);
	const pending = view.phase === "pending";
	const detail = hasContent(notice);
	const transition = messageTransition(index, expanded, reduced);
	const layoutDependency = stacked ? "stacked" : undefined;
	// 子元素共用外层时序，仅校正尺寸变化导致的图标和字形拉伸。
	const childLayout: LayoutProps = { layout: reduced ? false : "position", transition, layoutDependency };
	const inlineAction = action && (
		<Control
			className={styles.action}
			label={action.label}
			disabled={busy}
			activate={() => void runFeedbackAction(instance)}
		>
			{action.label}
		</Control>
	);

	// 同时过渡尺寸和位置，保持中线固定。折叠时跳过后排消息的重复布局测量。
	return (
		<motion.div
			ref={ref}
			layout={!reduced}
			layoutDependency={layoutDependency}
			className={styles.message}
			style={
				{
					zIndex,
					borderRadius: detail ? 19 : 20,
					"--tone": pending ? messageTone({ type: view.previous }) : messageTone(notice),
				} as MotionStyle
			}
			data-state={state}
			data-detail={detail || undefined}
			data-pending={pending || undefined}
			data-closable={closable || undefined}
			inert={stacked || !present}
			initial={reduced ? false : { opacity: 0, y: index ? 0 : -34, scale: 0.92 }}
			animate={{ opacity: stacked ? 0 : 1, scale: stacked ? 0.9 : 1, y: 0 }}
			exit={messageExit(shrink, reduced)}
			transition={transition}
		>
			<motion.span {...childLayout} className={styles.status} aria-hidden>
				{pending ? (
					<Icon name={icons[view.previous]} size={STATUS_ICON_SIZE} />
				) : (
					<Status notice={notice} reduced={reduced} phase={view.phase} />
				)}
			</motion.span>
			<motion.div {...childLayout} className={styles.content}>
				{pending && (
					<span aria-hidden className={styles.previous}>
						{view.title}
					</span>
				)}
				<span className={styles.title} key={title} aria-hidden={pending || undefined}>
					{title}
				</span>
				{count > 1 && (
					<span className={styles.repeatCount} key={count}>
						×{count}
					</span>
				)}
				{detail ? (
					<div className={styles.description} key={typeof content === "string" ? content : undefined}>
						{description(content, inlineAction)}
					</div>
				) : (
					inlineAction
				)}
			</motion.div>
			{progress !== undefined && (
				<motion.span
					{...childLayout}
					className={styles.progress}
					role="progressbar"
					aria-live="off"
					aria-label={title}
					aria-valuenow={progress}
				>
					{progress}%
				</motion.span>
			)}
			{closable && (
				<Control layoutProps={childLayout} className={styles.close} label={`关闭${title}`} activate={instance.close}>
					<Icon name="CloseOutlined" size={CLOSE_ICON_SIZE} />
				</Control>
			)}
		</motion.div>
	);
}
