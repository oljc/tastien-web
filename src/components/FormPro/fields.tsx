import { Input, InputNumber, Radio, Segmented, Select, Space, Switch } from "antd";
import { lazy, type ReactNode, Suspense } from "react";
import { Icon } from "@/components/Icon";
import { IconPicker, type IconPickerProps } from "@/components/IconPicker";
import {
	CREDIT_CODE_PATTERN,
	EMAIL_PATTERN,
	idNumberSchema,
	MOBILE_PATTERN,
	PERSON_NAME_PATTERN,
} from "@/utils/schemas";
import { registerField } from "./core";

const idCardRule = {
	validator: async (_: unknown, value?: string) => {
		const raw = String(value ?? "").trim();
		if (!raw) return;
		const result = idNumberSchema.safeParse(raw);
		if (!result.success) throw new Error(result.error.issues[0]?.message ?? "请输入正确的身份证号");
	},
};

const fieldPrefix = (name: "MailOutlined" | "MobileOutlined" | "UserOutlined" | "IdcardOutlined" | "BankOutlined") => (
	<Icon name={name} style={{ color: "var(--ant-color-text-quaternary)" }} />
);

const DatePicker = lazy(() => import("antd/es/date-picker"));
const RangePicker = lazy(() =>
	import("antd/es/date-picker").then(({ default: picker }) => ({ default: picker.RangePicker })),
);
const Cascader = lazy(() => import("antd/es/cascader"));
const DepartmentPicker = lazy(() =>
	import("@/components/DepartmentPicker").then(({ DepartmentPicker }) => ({ default: DepartmentPicker })),
);
const Editor = lazy(() => import("@/components/Editor").then((m) => ({ default: m.Editor })));

const FULL = { width: "100%" } as const;
// 仅挂起控件，保留 Form.Item 的字段注册、校验和布局。
const fieldPlaceholder = <div aria-busy="true" style={{ height: "var(--ant-control-height, 32px)" }} />;

const searchOf = (options: unknown) =>
	Array.isArray(options) && options.length >= 6 ? { optionFilterProp: "label" as const } : false;

/** antd 6：addonBefore/After 已弃用，改为 Space.Compact + Space.Addon */
const withAddon = (input: ReactNode, addonBefore?: ReactNode, addonAfter?: ReactNode) => {
	if (addonBefore == null && addonAfter == null) return input;
	return (
		<Space.Compact block style={FULL}>
			{addonBefore != null ? <Space.Addon>{addonBefore}</Space.Addon> : null}
			{input}
			{addonAfter != null ? <Space.Addon>{addonAfter}</Space.Addon> : null}
		</Space.Compact>
	);
};

export const InputField = (props: Record<string, unknown>) => {
	const { max, autoComplete, addonBefore, addonAfter, ...rest } = props;
	return withAddon(
		<Input
			allowClear
			placeholder="请输入"
			style={FULL}
			{...(typeof autoComplete === "string" ? { autoComplete } : {})}
			{...(typeof max === "number" ? { maxLength: max } : {})}
			{...rest}
		/>,
		addonBefore as ReactNode | undefined,
		addonAfter as ReactNode | undefined,
	);
};

export const PasswordField = (props: Record<string, unknown>) => {
	const { max, autoComplete, ...rest } = props;
	return (
		<Input.Password
			allowClear
			placeholder="请输入"
			maxLength={typeof max === "number" ? max : 64}
			{...(typeof autoComplete === "string" ? { autoComplete } : {})}
			{...rest}
		/>
	);
};

export const TextAreaField = (props: Record<string, unknown>) => {
	const { max, ...rest } = props;
	return (
		<Input.TextArea
			allowClear
			placeholder="请输入"
			rows={3}
			maxLength={typeof max === "number" ? max : 300}
			showCount={true}
			{...rest}
		/>
	);
};

export const NumberField = (props: Record<string, unknown>) => {
	const { addonBefore, addonAfter, ...rest } = props;
	return withAddon(
		<InputNumber style={FULL} placeholder="请输入" {...rest} />,
		addonBefore as ReactNode | undefined,
		addonAfter as ReactNode | undefined,
	);
};

export const SelectField = (props: Record<string, unknown>) => (
	<Select allowClear style={FULL} placeholder="请选择" showSearch={searchOf(props.options)} {...props} />
);

export const MultiSelectField = (props: Record<string, unknown>) => (
	<Select
		mode="multiple"
		maxTagCount="responsive"
		allowClear
		style={FULL}
		placeholder="请选择"
		showSearch={searchOf(props.options)}
		{...props}
	/>
);

export const RadioField = (props: Record<string, unknown>) => <Radio.Group {...props} />;

/** 2–4 项模式切换；忽略 Select 系透传的 allowClear。 */
export const SegmentedField = (props: Record<string, unknown>) => {
	const { allowClear: _allowClear, options, ...rest } = props;
	return <Segmented block options={options as { value: string; label: string }[]} {...rest} />;
};

export const DateField = (props: Record<string, unknown>) => (
	<Suspense fallback={fieldPlaceholder}>
		<DatePicker allowClear style={FULL} placeholder="请选择" {...props} />
	</Suspense>
);

export const CascaderField = (props: Record<string, unknown>) => (
	<Suspense fallback={fieldPlaceholder}>
		<Cascader style={FULL} placeholder="请选择" {...props} />
	</Suspense>
);

export const DateRangeField = (props: Record<string, unknown>) => (
	<Suspense fallback={fieldPlaceholder}>
		<RangePicker allowClear style={FULL} placeholder={["开始日期", "结束日期"]} {...props} />
	</Suspense>
);

export const SwitchField = (props: Record<string, unknown>) => <Switch {...props} />;

/** 图标选择：产出 Ant Design 图标名，如 `TeamOutlined`。 */
export const IconField = (props: Record<string, unknown>) => <IconPicker {...(props as IconPickerProps)} />;

export const RichTextField = (props: Record<string, unknown>) => (
	<Suspense fallback={null}>
		<Editor {...props} />
	</Suspense>
);

registerField("input", InputField, { text: true });
registerField("password", PasswordField, { text: true });
registerField("textarea", TextAreaField, { text: true, wide: true });
registerField("number", NumberField, { number: true });
registerField("email", InputField, {
	text: true,
	defaults: {
		pattern: EMAIL_PATTERN,
		patternMessage: "请输入正确的邮箱",
		placeholder: "请输入邮箱",
		autoComplete: "email",
		max: 64,
		props: { inputMode: "email", prefix: fieldPrefix("MailOutlined") },
	},
});
registerField("mobile", InputField, {
	text: true,
	defaults: {
		pattern: MOBILE_PATTERN,
		patternMessage: "请输入正确的手机号",
		placeholder: "11 位手机号",
		autoComplete: "tel",
		max: 11,
		props: { inputMode: "tel", prefix: fieldPrefix("MobileOutlined") },
	},
});
registerField("name", InputField, {
	text: true,
	defaults: {
		pattern: PERSON_NAME_PATTERN,
		patternMessage: "请输入正确的姓名（2–20 个汉字，或英文姓名）",
		placeholder: "请输入姓名",
		autoComplete: "name",
		max: 40,
		props: { prefix: fieldPrefix("UserOutlined") },
	},
});
registerField("idCard", InputField, {
	text: true,
	defaults: {
		placeholder: "18 位身份证号",
		autoComplete: "off",
		max: 18,
		props: { inputMode: "text", prefix: fieldPrefix("IdcardOutlined") },
		rules: [idCardRule],
	},
});
registerField("creditCode", InputField, {
	text: true,
	defaults: {
		pattern: CREDIT_CODE_PATTERN,
		patternMessage: "请输入 18 位统一社会信用代码",
		placeholder: "18 位统一社会信用代码",
		autoComplete: "off",
		max: 18,
		props: { prefix: fieldPrefix("BankOutlined") },
	},
});
registerField("select", SelectField, { choice: true });
registerField("multiSelect", MultiSelectField, { choice: true, wide: true });
registerField("radio", RadioField, { choice: true });
registerField("segmented", SegmentedField, { choice: true, wide: true });
registerField("date", DateField, { choice: true });
registerField("cascader", CascaderField, { choice: true, wide: true });
registerField("dateRange", DateRangeField, { choice: true, wide: true });
registerField("switch", SwitchField, { valuePropName: "checked" });
registerField("icon", IconField, { choice: true });
registerField("richtext", RichTextField, { wide: true });

registerField(
	"department",
	({ units, ...props }) =>
		Array.isArray(units) ? (
			<Suspense fallback={fieldPlaceholder}>
				<DepartmentPicker units={units} {...props} />
			</Suspense>
		) : null,
	{ choice: true },
);
