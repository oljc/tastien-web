import type { FormItemProps, FormProps } from "antd";
import type { ComponentType, ReactNode } from "react";

export type FormValues = Record<string, unknown>;

export type FormFieldOption = { value: string | number; label: string };

type OptionInput = string | number | { value: string | number; label: string };

const normalizeOptions = (options?: readonly OptionInput[]): Array<{ value: string; label: string }> => {
	if (!options?.length) return [];
	return options.map((item) =>
		typeof item === "object"
			? { value: String(item.value), label: item.label }
			: { value: String(item), label: String(item) },
	);
};

export type FieldType =
	| "input"
	| "textarea"
	| "password"
	| "number"
	| "email"
	| "mobile"
	| "name"
	| "idCard"
	| "creditCode"
	| "select"
	| "multiSelect"
	| "radio"
	| "segmented"
	| "date"
	| "dateRange"
	| "cascader"
	| "switch"
	| "icon"
	| "richtext"
	| (string & {});

export type FieldRenderCtx = {
	field: FormField;
	values: FormValues;
	disabled: boolean;
};

export type FormField = {
	/** 提交字段名，对应表单值的 key。 */
	name: string;
	/** 标签文案；`hideLabel` 为 true 时仍用于校验文案与 aria-label。 */
	label: string;
	/** 不展示 Form.Item 标签，适合卡片、开关等自身已有清晰文案的字段。 */
	hideLabel?: boolean;
	/** 控件类型。内置见 `FieldType`，自定义需 `registerField`。 */
	type: FieldType;
	/** 是否必填 */
	required?: boolean;
	/** 占位符 */
	placeholder?: string;
	/** Schema 默认值。编辑时 `initialValues` 优先。 */
	defaultValue?: unknown;
	/** 控件下方的补充说明 */
	extra?: ReactNode;
	/** 标签旁问号提示 */
	tooltip?: FormItemProps["tooltip"];
	/** 选项。`select` / `multiSelect` / `radio` 等。字符串会转成 `{ value, label }`。 */
	options?: readonly (FormFieldOption | string | number)[];
	/** 文本最少字数，或数字最小值 */
	min?: number;
	/** 文本最多字数，或数字最大值 */
	max?: number;
	/** 占几列，默认 1，不会超过 `columns`。优先于 `wide` */
	span?: number;
	/** 占满整行。`textarea` 等类型默认就是 */
	wide?: boolean;
	/** 固定隐藏，不渲染 */
	hidden?: boolean;
	/** 固定禁用 */
	disabled?: boolean;
	/** 按当前表单值动态禁用 */
	disabledWhen?: (values: FormValues) => boolean;
	/** 按当前表单值动态隐藏 */
	hiddenWhen?: (values: FormValues) => boolean;
	/** 附加校验；勿再写与 `required` 重复的必填（无特殊文案时） */
	rules?: FormItemProps["rules"];
	/** 正则校验 */
	pattern?: RegExp;
	/** `pattern` 失败时的文案，默认「{label}格式不正确」 */
	patternMessage?: string;
	/** 浏览器自动填充，如 `new-password` */
	autoComplete?: string;
	/** 传给控件的额外 props，覆盖前面推导出的属性 */
	props?: Record<string, unknown>;
	/** 自定义渲染，不再走注册表控件 */
	render?: (ctx: FieldRenderCtx) => ReactNode;
	/**
	 * 纯展示，不绑定表单值、不参与校验和填写进度。
	 * 配合 `render` 使用；`required` 只显示星号。`name` 仅作字段标识。
	 */
	display?: boolean;
};

export type FormGroup = {
	/** 分组标题。 */
	title: ReactNode;
	/** 组内字段。 */
	fields: readonly FormField[];
};

export type FormSchemaItem = FormField | FormGroup;

export type FormSchema = readonly FormSchemaItem[];

export type FormProConfig = {
	columns?: number;
	layout?: FormProps["layout"];
	loading?: boolean;
};

export type FormProProps<T extends FormValues = FormValues> = Omit<FormProps<T>, "children"> &
	FormProConfig & {
		schema: FormSchema;
		intro?: ReactNode;
		children?: ReactNode;
	};

export type NormalizedField = {
	schema: FormField;
	span: number;
	itemProps: FormItemProps;
	props: Record<string, unknown>;
};

export type FieldComponent = ComponentType<Record<string, unknown>>;

/** 类型级默认：字段 schema 同名属性可覆盖。 */
export type FieldDefaults = {
	pattern?: RegExp;
	patternMessage?: string;
	min?: number;
	max?: number;
	placeholder?: string;
	autoComplete?: string;
	props?: Record<string, unknown>;
	rules?: FormItemProps["rules"];
};

export type FieldRegistration = {
	component: FieldComponent;
	valuePropName?: string;
	choice?: boolean;
	wide?: boolean;
	text?: boolean;
	number?: boolean;
	defaults?: FieldDefaults;
};

const registry = new Map<string, FieldRegistration>();

export const registerField = (
	type: string,
	component: FieldComponent,
	options?: Omit<FieldRegistration, "component">,
): void => {
	registry.set(type, { component, ...options });
};

export const getField = (type: string): FieldRegistration | undefined => registry.get(type);

type Rule = NonNullable<FormItemProps["rules"]>[number];

const rulesOf = (field: FormField, meta: FieldRegistration | undefined): Rule[] => {
	const defaults = meta?.defaults;
	const min = field.min ?? defaults?.min;
	const max = field.max ?? defaults?.max;
	const pattern = field.pattern ?? defaults?.pattern;
	const patternMessage = field.patternMessage ?? defaults?.patternMessage;
	const rules: Rule[] = [];
	const hasRequiredRule = field.rules?.some(
		(rule) => rule && typeof rule === "object" && "required" in rule && rule.required,
	);
	if (field.required && !hasRequiredRule) {
		rules.push({
			required: true,
			message: `请${meta?.choice ? "选择" : "输入"}${field.label}`,
		});
	}
	if (meta?.text) {
		if (min != null) rules.push({ min, message: `${field.label}至少 ${min} 个字符` });
		if (max != null) rules.push({ max, message: `${field.label}最多 ${max} 个字符` });
	}
	if (meta?.number) {
		if (min != null) rules.push({ type: "number", min, message: `${field.label}不能小于 ${min}` });
		if (max != null) rules.push({ type: "number", max, message: `${field.label}不能大于 ${max}` });
	}
	if (pattern) {
		rules.push({ pattern, message: patternMessage ?? `${field.label}格式不正确` });
	}
	if (defaults?.rules) rules.push(...defaults.rules);
	if (field.rules) rules.push(...field.rules);
	return rules;
};

const itemPropsOf = (field: FormField, meta: FieldRegistration | undefined): FormItemProps => {
	const next: FormItemProps = {};
	if (field.display) {
		if (field.required) next.required = true;
	} else {
		next.name = field.name;
		next.rules = rulesOf(field, meta);
		if (meta?.valuePropName) next.valuePropName = meta.valuePropName;
	}
	if (!field.hideLabel) next.label = field.label;
	if (field.extra != null) next.extra = field.extra;
	if (field.tooltip != null) next.tooltip = field.tooltip;
	return next;
};

const propsOf = (field: FormField, meta: FieldRegistration | undefined): Record<string, unknown> => {
	const defaults = meta?.defaults;
	const next: Record<string, unknown> = {};
	const placeholder = field.placeholder ?? defaults?.placeholder;
	const autoComplete = field.autoComplete ?? defaults?.autoComplete;
	const min = field.min ?? defaults?.min;
	const max = field.max ?? defaults?.max;
	if (placeholder) next.placeholder = placeholder;
	if (field.disabled) next.disabled = true;
	if (autoComplete) next.autoComplete = autoComplete;
	if (min != null) next.min = min;
	if (max != null) next.max = max;
	if (field.options) next.options = normalizeOptions(field.options);
	if (field.hideLabel) next["aria-label"] = field.label;
	if (meta?.choice) next.allowClear = !field.required;
	if (defaults?.props) Object.assign(next, defaults.props);
	if (field.props) Object.assign(next, field.props);
	return next;
};

export type FormSection = {
	key: string;
	title?: ReactNode;
	fields: NormalizedField[];
};

const isGroup = (item: FormSchemaItem): item is FormGroup => "fields" in item;

const toNormalized = (field: FormField, columns: number): NormalizedField => {
	const meta = getField(field.type);
	return {
		schema: field,
		span: field.span != null ? Math.min(columns, Math.max(1, field.span)) : field.wide || meta?.wide ? columns : 1,
		itemProps: itemPropsOf(field, meta),
		props: propsOf(field, meta),
	};
};

export const normalize = (
	schema: FormSchema,
	columns: number,
): { sections: FormSection[]; defaultValues: FormValues | undefined; hasHidden: boolean } => {
	const sections: FormSection[] = [];
	let defaultValues: FormValues | undefined;
	let hasHidden = false;

	const take = (field: FormField, section: FormSection) => {
		if (field.hiddenWhen) hasHidden = true;
		if (!field.display && field.defaultValue !== undefined) {
			defaultValues ??= {};
			defaultValues[field.name] = field.defaultValue;
		}
		section.fields.push(toNormalized(field, columns));
	};

	for (let i = 0; i < schema.length; i++) {
		const item = schema[i];
		if (!item) continue;

		if (isGroup(item)) {
			const section: FormSection = {
				key: typeof item.title === "string" ? item.title : `group-${i}`,
				title: item.title,
				fields: [],
			};
			for (const field of item.fields) take(field, section);
			sections.push(section);
			continue;
		}

		const last = sections.at(-1);
		if (last && last.title == null) {
			take(item, last);
			continue;
		}

		const section: FormSection = { key: item.name, fields: [] };
		take(item, section);
		sections.push(section);
	}

	return { sections, defaultValues, hasHidden };
};

type LayoutItem = {
	field: NormalizedField;
	span: number;
};

type LayoutGroup = {
	key: string;
	title?: ReactNode;
	items: LayoutItem[];
};

const fillRow = (items: LayoutItem[], columns: number) => {
	let used = 0;
	for (let i = 0; i < items.length; i++) {
		const item = items[i];
		if (!item) continue;
		const span = item.span;
		if (used + span > columns) used = 0;
		const leftover = columns - used - span;
		if (leftover > 0 && i === items.length - 1) item.span = span + leftover;
		used = (used + item.span) % columns;
	}
};

export const buildLayout = (
	sections: readonly FormSection[],
	values: FormValues,
	columns: number,
	stretch = true,
): LayoutGroup[] => {
	const groups: LayoutGroup[] = [];

	for (const section of sections) {
		const items: LayoutItem[] = [];
		for (const field of section.fields) {
			if (field.schema.hidden || field.schema.hiddenWhen?.(values)) continue;
			items.push({ field, span: field.span });
		}
		if (!items.length) continue;
		if (stretch) fillRow(items, columns);
		const group: LayoutGroup = { key: section.key, items };
		if (section.title != null) group.title = section.title;
		groups.push(group);
	}

	return groups;
};
