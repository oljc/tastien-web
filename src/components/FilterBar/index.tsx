import { Button, Form } from "antd";
import dayjs from "dayjs";
import { useEffect, useRef } from "react";
import {
	type FormField,
	type FormGroup,
	FormPro,
	type FormSchema,
	type FormSchemaItem,
	type FormValues,
} from "@/components/FormPro";
import { Icon } from "@/components/Icon";
import { useTableQuery } from "@/components/TablePro/query";

export type FilterBarProps = {
	schema: FormSchema;
	value?: FormValues;
	onChange?: (values: Record<string, string | undefined>) => void;
	className?: string;
	/** 嵌入表格工具栏等区域时取消默认底边距 */
	flush?: boolean;
};

const isGroup = (item: FormSchemaItem): item is FormGroup => "fields" in item;

const flatten = (schema: FormSchema): FormField[] => {
	const fields: FormField[] = [];
	for (const item of schema) {
		if (isGroup(item)) fields.push(...item.fields);
		else fields.push(item);
	}
	return fields;
};

const splitPair = (raw: string): [string, string] => {
	const index = raw.indexOf(",");
	if (index < 0) return [raw, ""];
	return [raw.slice(0, index), raw.slice(index + 1)];
};

const dumpDay = (value: unknown): string | undefined => {
	if (!dayjs.isDayjs(value) || !value.isValid()) return undefined;
	return value.format("YYYY-MM-DD");
};

const dump = (field: FormField, value: unknown): string | undefined => {
	if (value == null || value === "") return undefined;
	if (field.type === "dateRange") {
		if (!Array.isArray(value) || value.length < 2) return undefined;
		const start = dumpDay(value[0]);
		const end = dumpDay(value[1]);
		if (!start && !end) return undefined;
		return `${start ?? ""},${end ?? ""}`;
	}
	if (field.type === "date") return dumpDay(value);
	if (Array.isArray(value)) {
		const list = value.map(String).filter(Boolean);
		return list.length > 0 ? list.join(",") : undefined;
	}
	if (typeof value === "string") return value.trim() || undefined;
	if (typeof value === "number" && Number.isFinite(value)) return String(value);
	if (typeof value === "boolean") return value ? "true" : "false";
	return String(value);
};

const load = (field: FormField, raw: unknown): unknown => {
	if (raw == null || raw === "") {
		if (field.type === "multiSelect") return [];
		if (field.type === "date" || field.type === "dateRange" || field.type === "number") return null;
		return undefined;
	}
	const text = String(raw);
	if (field.type === "date") {
		const day = dayjs(text);
		return day.isValid() ? day : null;
	}
	if (field.type === "dateRange") {
		const [startRaw, endRaw] = splitPair(text);
		const start = startRaw ? dayjs(startRaw) : null;
		const end = endRaw ? dayjs(endRaw) : null;
		if (start?.isValid() && end?.isValid()) return [start, end];
		return null;
	}
	if (field.type === "multiSelect") return text.split(",").filter(Boolean);
	if (field.type === "number") {
		const next = Number(text);
		return Number.isFinite(next) ? next : null;
	}
	return text;
};

const fromQuery = (fields: readonly FormField[], value: FormValues | undefined): FormValues => {
	const next: FormValues = {};
	for (const field of fields) next[field.name] = load(field, value?.[field.name]);
	return next;
};

const toQuery = (fields: readonly FormField[], values: FormValues): Record<string, string | undefined> => {
	const next: Record<string, string | undefined> = {};
	for (const field of fields) next[field.name] = dump(field, values[field.name]);
	return next;
};

export const FilterBar = ({
	schema,
	value: valueProp,
	onChange: onChangeProp,
	className,
	flush = false,
}: FilterBarProps) => {
	const [form] = Form.useForm<FormValues>();
	const tableQuery = useTableQuery();
	const value = valueProp ?? tableQuery.query;
	const onChange = onChangeProp ?? tableQuery.setFilters;
	const fields = flatten(schema);
	const parsed = fromQuery(fields, value);
	const signature = JSON.stringify(fields.map((field) => [field.name, value?.[field.name] ?? null]));
	const hasAny = fields.some((field) => {
		const raw = value?.[field.name];
		return raw !== undefined && raw !== null && raw !== "";
	});

	// 只在下发值真正变化时回填，避免父级任意重渲染覆盖用户尚未提交的输入。
	const syncedSignature = useRef(signature);
	useEffect(() => {
		if (syncedSignature.current === signature) return;
		syncedSignature.current = signature;
		form.setFieldsValue(parsed);
	}, [form, signature, parsed]);

	if (fields.length === 0) return null;

	const handleReset = () => {
		const next = fromQuery(fields, {});
		form.setFieldsValue(next);
		onChange(toQuery(fields, next));
	};

	return (
		<div className={className} style={{ marginBottom: flush ? 0 : 16, flexShrink: 0, maxWidth: "100%" }}>
			<FormPro
				form={form}
				schema={schema}
				layout="inline"
				initialValues={parsed}
				onFinish={(values) => onChange(toQuery(fields, values))}
			>
				<div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
					<Button type="primary" icon={<Icon name="FilterOutlined" />} htmlType="submit">
						搜索
					</Button>
					{hasAny ? <Button onClick={handleReset}>重置</Button> : null}
				</div>
			</FormPro>
		</div>
	);
};
