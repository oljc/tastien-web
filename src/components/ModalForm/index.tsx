import {
	App,
	Badge,
	Button,
	Flex,
	Form,
	type FormInstance,
	Modal,
	type ModalProps,
	Progress,
	Spin,
	Tag,
	Tooltip,
} from "antd";
import dayjs from "dayjs";
import { isEqual, isPlainObject } from "es-toolkit";
import { type ReactNode, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { feedbackScope, hasFeedback, message } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { FormPro, type FormSchema, type FormValues } from "../FormPro";
import styles from "./index.module.css";

const MODE = {
	create: { label: "新建", color: "success", submit: "创建", busy: "正在创建..." },
	edit: { label: "编辑", color: "processing", submit: "保存更改", busy: "正在保存..." },
	view: { label: "查看", color: "default", submit: "保存更改", busy: "正在保存..." },
	action: { label: "操作", color: "default", submit: "确认", busy: "正在提交..." },
};

const SCROLL = { behavior: "smooth", block: "nearest", scrollMode: "if-needed", focus: false } as const;

/** 空值 / dayjs / Attachment 归一化；省略空键，避免假脏。 */
function normalize(value: unknown): unknown {
	if (value == null || value === "") return null;
	if (dayjs.isDayjs(value)) return value.isValid() ? value.valueOf() : null;

	if (Array.isArray(value)) {
		if (value.length === 0) return null;
		if (value.every((item) => isPlainObject(item) && typeof item.id === "string")) {
			return value.map((item) => (item as { id: string }).id);
		}
		return value.map(normalize);
	}

	if (isPlainObject(value)) {
		const next: Record<string, unknown> = {};
		for (const [key, entry] of Object.entries(value)) {
			const n = normalize(entry);
			if (n !== null) next[key] = n;
		}
		return Object.keys(next).length ? next : null;
	}

	return value;
}

function normalizeFormValues(values: FormValues): FormValues {
	const next = normalize(values);
	return isPlainObject(next) ? next : {};
}

const isFilled = (value: unknown) =>
	value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0);

const requiredFieldsOf = (schema: FormSchema) =>
	schema
		.flatMap((item) => ("fields" in item ? item.fields : [item]))
		.filter(
			(field) =>
				!field.display &&
				!field.hidden &&
				(field.required || field.rules?.some((rule) => Boolean(rule && typeof rule === "object" && rule.required))),
		);

const progressOf = (schema: FormSchema, values: FormValues) => {
	const visible = requiredFieldsOf(schema).filter((field) => !field.hiddenWhen?.(values));
	return visible.length
		? Math.round((visible.filter((field) => isFilled(values[field.name])).length / visible.length) * 100)
		: null;
};

/** 三段式弹窗表单：头部（信息 + 操作）/ 内容（FormPro 表单）/ 页脚；提交中整窗进入加载态，关闭行为与提交流程由组件统一管理。 */
export function ModalForm<T extends FormValues>({
	open,
	title,
	mode,
	form: formProp,
	schema,
	initialValues,
	intro,
	columns,
	preserve,

	onClose,
	onSubmit,

	description,
	tooltip,
	headerExtra,

	submitting,

	okText,
	primaryDanger,
	secondaryText,
	secondaryDanger,
	onSecondary,
	width,

	...modalProps
}: ModalFormProps<T>) {
	const [form] = Form.useForm<T>(formProp);
	const { modal } = App.useApp();
	const [pending, setPending] = useState(false);
	const [dirty, setDirty] = useState(false);
	const sessionRef = useRef(0);
	const submitLockRef = useRef(false);
	const closeLockRef = useRef(false);
	const baselineRef = useRef<FormValues>({});
	const bodyRef = useRef<HTMLDivElement>(null);

	const isView = mode === "view";
	const isSubmitting = Boolean(submitting) || pending;

	const sessionData = useEffectEvent(() => ({ schema, initialValues }));

	useLayoutEffect(() => {
		if (!open) return;

		sessionRef.current += 1;
		submitLockRef.current = false;
		closeLockRef.current = false;
		setPending(false);
		setDirty(false);

		const { schema, initialValues } = sessionData();
		const base: FormValues = {};
		const names = [];
		for (const item of schema) {
			for (const field of "fields" in item ? item.fields : [item]) {
				if (field.display) continue;
				names.push(field.name);
				if (field.defaultValue !== undefined) base[field.name] = field.defaultValue;
			}
		}
		Object.assign(base, initialValues);
		// antd FormInstance<T> 的 FieldData<T> 把 name 限定为 T 的键路径，而字段名来自运行时 schema，
		// 无法静态对应，故在此收窄一次
		form.setFields(
			names.map((name) => ({
				name,
				value: base[name],
				touched: false,
				validating: false,
				errors: [],
				warnings: [],
			})) as unknown as Parameters<FormInstance<T>["setFields"]>[0],
		);
		baselineRef.current = normalizeFormValues(form.getFieldsValue(true));
	}, [open, form]);

	const focusNoScroll = (name: Parameters<FormInstance<FormValues>["scrollToField"]>[0]) =>
		form.getFieldInstance(name)?.focus?.({ preventScroll: true });

	const scrollToFirstError = () => {
		const first = form.getFieldsError().find((field) => field.errors.length);
		if (!first) return;

		focusNoScroll(first.name);
		const fieldName = String(first.name[0] ?? "");
		const fieldItem = fieldName
			? bodyRef.current?.querySelector<HTMLElement>(`[data-field="${CSS.escape(fieldName)}"]`)
			: null;
		if (fieldItem) {
			const target = fieldItem.closest<HTMLElement>(".ant-form-item") ?? fieldItem;
			target.scrollIntoView({ behavior: "smooth", block: "start" });
			return;
		}

		form.scrollToField(first.name, SCROLL);
	};

	const runAction = async (handler: ((values: T) => unknown) | undefined, values: T) => {
		if (isView || isSubmitting || submitLockRef.current || !handler) return;

		submitLockRef.current = true;
		setPending(true);
		const session = sessionRef.current;
		const active = feedbackScope();

		try {
			if ((await handler(values)) === false) {
				scrollToFirstError();
			} else if (sessionRef.current === session) {
				onClose();
			}
		} catch (error) {
			if (!active() || hasFeedback(error)) return;
			// 提交抛出未预期异常时给用户明确反馈，弹窗保持打开可重试
			console.error("[ModalForm] 提交失败：", error);
			message.error(error instanceof Error ? error.message : "提交失败，请稍后重试");
		} finally {
			if (sessionRef.current === session) {
				submitLockRef.current = false;
				setPending(false);
			}
		}
	};

	const submitValidated = async (handler: ((values: T) => unknown) | undefined) => {
		if (!handler || isView || isSubmitting || submitLockRef.current) return;
		try {
			const values = (await form.validateFields()) as T;
			await runAction(handler, values);
		} catch {
			scrollToFirstError();
		}
	};

	const handleClose = () => {
		if (isSubmitting || closeLockRef.current) return;

		if (isView || !dirty) {
			onClose();
			return;
		}

		closeLockRef.current = true;
		modal.confirm({
			title: "放弃本次修改？",
			content: "当前表单存在尚未保存的修改，关闭后这些内容将会丢失。",
			okText: "放弃修改",
			cancelText: "继续编辑",
			okButtonProps: { danger: true },
			onOk: () => {
				closeLockRef.current = false;
				onClose();
			},
			onCancel: () => {
				closeLockRef.current = false;
			},
		});
	};

	const progress = Form.useWatch((values) => (isView || mode === "action" ? null : progressOf(schema, values)), form);

	return (
		<Modal
			{...modalProps}
			open={open}
			width={width ?? 640}
			closable={false}
			onCancel={handleClose}
			title={
				<div className={styles.header}>
					<div className={styles.titleRow}>
						<span className={styles.title}>{title}</span>

						{mode !== "action" ? (
							<Tag className={styles.modeTag} color={MODE[mode].color} variant="filled">
								{MODE[mode].label}
							</Tag>
						) : null}

						{mode !== "action" && dirty && (
							<Badge
								className={styles.status}
								status="warning"
								text={<span className={styles.statusText}>有未保存的更改</span>}
							/>
						)}

						{tooltip && (
							<Tooltip title={tooltip}>
								<span className={styles.help}>
									<Icon name="QuestionCircleOutlined" aria-label="说明" />
								</span>
							</Tooltip>
						)}
					</div>

					{description ? <div className={styles.description}>{description}</div> : null}

					<div className={styles.headerActions}>
						{headerExtra ? <div className={styles.headerExtra}>{headerExtra}</div> : null}

						{progress != null && (
							<Progress
								className={styles.progress}
								type="circle"
								size={16}
								strokeWidth={12}
								percent={progress}
								status={progress >= 100 ? "success" : "normal"}
								format={(number) => `已填写${number}%`}
							/>
						)}

						<button
							type="button"
							className={styles.closeBtn}
							onClick={handleClose}
							disabled={isSubmitting}
							aria-label="关闭"
						>
							<Icon name="CloseOutlined" />
						</button>
					</div>
				</div>
			}
			footer={
				isView ? (
					<Button onClick={handleClose}>关闭</Button>
				) : (
					<Flex wrap justify="end" gap={8}>
						<Button disabled={isSubmitting} onClick={handleClose}>
							取消
						</Button>

						{onSecondary && secondaryText ? (
							<Button
								danger={Boolean(secondaryDanger)}
								disabled={isSubmitting}
								onClick={() => void submitValidated(onSecondary)}
							>
								{secondaryText}
							</Button>
						) : null}

						{onSubmit && (
							<Button
								type="primary"
								danger={Boolean(primaryDanger)}
								disabled={isSubmitting}
								onClick={() => form.submit()}
							>
								{okText ?? MODE[mode].submit}
							</Button>
						)}
					</Flex>
				)
			}
		>
			<div className={styles.body} ref={bodyRef}>
				<FormPro
					form={form}
					schema={schema}
					columns={columns ?? 2}
					layout="vertical"
					{...(preserve !== undefined ? { preserve } : {})}
					disabled={isView || isSubmitting}
					onValuesChange={(_changed, all) => {
						setDirty(!isEqual(normalizeFormValues(all), baselineRef.current));
					}}
					onFinish={(values) => void runAction(onSubmit, values as T)}
					onFinishFailed={() => scrollToFirstError()}
					scrollToFirstError={false}
					{...(initialValues ? { initialValues } : {})}
					intro={intro}
				/>
			</div>

			{isSubmitting && (
				<div className={styles.loading}>
					<Spin size="large" description={<span className={styles.statusText}>{MODE[mode].busy}</span>} />
				</div>
			)}
		</Modal>
	);
}

export type ModalFormProps<T extends FormValues = FormValues> = Omit<
	ModalProps,
	"open" | "title" | "footer" | "onCancel" | "onOk" | "confirmLoading" | "closable" | "children"
> & {
	/** 主标题 */
	title: ReactNode;
	/** 模式：决定标签（新建 / 编辑 / 查看）与默认按钮文案；view 为只读 */
	mode: "create" | "edit" | "view" | "action";
	/** 表单实例；需要读写表单值的场景（如下拉联动）在外部持有 */
	form?: FormInstance<T>;
	/** 表单字段定义，由内置的 FormPro 渲染 */
	schema: FormSchema;
	/** 每次打开时应用的初始值，优先于 schema 中的 defaultValue */
	initialValues?: Partial<T> | undefined;
	/** 表单上方的自定义信息区，如摘要、步骤条 */
	intro?: ReactNode;
	/** 表单栅格列数，见 FormPro，默认 2 */
	columns?: number;
	/** 保留被 `hiddenWhen` 隐藏字段的值，默认 false（跟随 FormPro） */
	preserve?: boolean;

	open: boolean;
	onClose: () => void;
	/** 主操作（含回车）；返回 false 拦截本次提交（弹窗保持打开），否则成功后自动关闭 */
	onSubmit?: (values: T) => unknown;
	/** 主操作按钮使用危险样式 */
	primaryDanger?: boolean;
	/** 次要操作文案（如「保存草稿」）；需与 onSecondary 同时提供 */
	secondaryText?: ReactNode;
	/** 次要操作；校验通过后调用，语义同 onSubmit */
	onSecondary?: (values: T) => unknown;
	/** 次要操作按钮使用危险样式 */
	secondaryDanger?: boolean;

	/** 标题下方的描述行，超出单行省略 */
	description?: ReactNode;
	/** 可选帮助说明，展示为 Tooltip 图标 */
	tooltip?: ReactNode;
	/** 头部操作区（填写进度左侧）的自定义入口，如模板填写 */
	headerExtra?: ReactNode;

	/** 提交中：整个弹窗进入加载态（与内部提交状态取并集），期间表单与操作均不可用 */
	submitting?: boolean;
};
