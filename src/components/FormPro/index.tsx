import { Form, Spin } from "antd";
import clsx from "clsx";
import { type CSSProperties, useMemo } from "react";
import {
	buildLayout,
	type FormProProps,
	type FormSection,
	type FormValues,
	getField,
	type NormalizedField,
	normalize,
} from "./core";
import styles from "./index.module.css";
import "./fields";

const EMPTY: FormValues = {};
const SCROLL_TO_FIRST_ERROR = { focus: true };
const watchAll = (all: FormValues) => all;
const watchNone = () => "";

const hiddenSigOf = (sections: readonly FormSection[], values: FormValues) =>
	sections
		.map((section) => section.fields.map((field) => (field.schema.hiddenWhen?.(values) ? "1" : "0")).join(""))
		.join("|");

const Field = ({
	field,
	span,
	disabled,
	values = EMPTY,
}: {
	field: NormalizedField;
	span: number;
	disabled: boolean;
	values?: FormValues;
}) => {
	const { schema, itemProps, props } = field;
	const meta = getField(schema.type);
	const Component = meta?.component;

	return (
		<Form.Item
			{...itemProps}
			data-field={schema.name}
			className={clsx(styles.cell, (schema.wide || meta?.wide) && styles.cellWide)}
			style={{ "--form-span": span } as CSSProperties}
		>
			{schema.render ? (
				schema.render({ field: schema, values, disabled })
			) : Component ? (
				<Component {...props} disabled={disabled} />
			) : null}
		</Form.Item>
	);
};

const LiveItem = ({ field, span, formDisabled }: { field: NormalizedField; span: number; formDisabled: boolean }) => {
	const { schema, props } = field;
	const watch = schema.render
		? watchAll
		: (all: FormValues) => Boolean(formDisabled || props.disabled || schema.disabledWhen?.(all));
	const snapshot = Form.useWatch(watch);
	const values = schema.render ? ((snapshot as FormValues | undefined) ?? EMPTY) : EMPTY;
	const disabled = schema.render
		? Boolean(formDisabled || props.disabled || schema.disabledWhen?.(values))
		: Boolean(snapshot);

	return <Field field={field} span={span} disabled={disabled} values={values} />;
};

const FieldItem = ({ field, span, formDisabled }: { field: NormalizedField; span: number; formDisabled: boolean }) =>
	field.schema.render || field.schema.disabledWhen ? (
		<LiveItem field={field} span={span} formDisabled={formDisabled} />
	) : (
		<Field field={field} span={span} disabled={formDisabled || Boolean(field.props.disabled)} />
	);

const FormRenderer = ({
	sections,
	columns,
	hasHidden,
	stretch,
	disabled,
}: {
	sections: readonly FormSection[];
	columns: number;
	hasHidden: boolean;
	stretch: boolean;
	disabled: boolean;
}) => {
	const form = Form.useFormInstance();
	const watchHidden = hasHidden ? (all: FormValues) => hiddenSigOf(sections, all) : watchNone;
	// 订阅隐藏变化；签名变化时重新读取表单值并重建网格
	const hiddenSig = Form.useWatch(watchHidden);
	const values = useMemo(
		// 签名参与计算：隐藏状态变化时重新读取表单值，确保 hiddenWhen 字段正确显隐
		() => (!hasHidden || hiddenSig === undefined ? EMPTY : form.getFieldsValue()),
		[form, hasHidden, hiddenSig],
	);
	const layout = buildLayout(sections, values, columns, stretch);

	return layout.map((group) => (
		<section
			key={group.key}
			className={styles.group}
			style={{ "--form-columns": columns } as CSSProperties}
			{...(typeof group.title === "string" ? { "aria-label": group.title } : {})}
		>
			{group.title ? <h3 className={`${styles.groupTitle} strong`}>{group.title}</h3> : null}

			{group.items.map((item) => (
				<FieldItem key={item.field.schema.name} field={item.field} span={item.span} formDisabled={disabled} />
			))}
		</section>
	));
};

export const FormPro = <T extends FormValues = FormValues>({
	schema,
	columns = 2,
	loading = false,
	intro,
	layout = "vertical",
	preserve = false,
	scrollToFirstError = SCROLL_TO_FIRST_ERROR,
	disabled,
	initialValues,
	children,
	className,
	...props
}: FormProProps<T>) => {
	const cols = Math.max(1, Math.trunc(columns) || 1);
	const inline = layout === "inline";
	const { sections, defaultValues, hasHidden } = normalize(schema, cols);
	const mergedInitials = defaultValues || initialValues ? { ...defaultValues, ...initialValues } : undefined;

	return (
		<Spin spinning={loading}>
			<Form
				layout={layout}
				preserve={preserve}
				scrollToFirstError={scrollToFirstError}
				{...(inline ? { labelAlign: "start" as const } : {})}
				{...props}
				className={clsx(inline && styles.inline, className)}
				disabled={disabled || loading}
				{...(mergedInitials ? { initialValues: mergedInitials as T } : {})}
			>
				{intro ? <div className={`${styles.intro} subtitle`}>{intro}</div> : null}
				<FormRenderer
					sections={sections}
					columns={cols}
					hasHidden={hasHidden}
					stretch={!inline}
					disabled={Boolean(disabled || loading)}
				/>
				{children}
			</Form>
		</Spin>
	);
};

export type {
	FieldDefaults,
	FieldRenderCtx,
	FieldType,
	FormField,
	FormFieldOption,
	FormGroup,
	FormProConfig,
	FormProProps,
	FormSchema,
	FormSchemaItem,
	FormValues,
} from "./core";
export { getField, registerField } from "./core";
