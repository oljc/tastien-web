import { Empty, Input, Popover, Segmented } from "antd";
import clsx from "clsx";
import type { AriaAttributes, CSSProperties, MouseEvent } from "react";
import {
	forwardRef,
	memo,
	useDeferredValue,
	useEffect,
	useId,
	useImperativeHandle,
	useMemo,
	useRef,
	useState,
} from "react";
import { Icon } from "@/components/Icon";
import {
	ICON_CATALOG,
	type IconCatalogItem,
	type IconTheme,
	isIconName,
	normalizeIconKeyword,
} from "@/components/Icon/catalog";
import styles from "./index.module.css";

type PickerTheme = IconTheme | "all";

const THEME_OPTIONS = [
	{ label: "全部", value: "all" },
	{ label: "线框", value: "outlined" },
	{ label: "填充", value: "filled" },
	{ label: "双色", value: "twotone" },
] as const;

const EMPTY_IMAGE = Empty.PRESENTED_IMAGE_SIMPLE;

export type IconPickerProps = {
	value?: string | null;
	defaultValue?: string;
	onChange?: (value: string | undefined) => void;
	placeholder?: string;
	disabled?: boolean;
	/** 是否显示清空按钮，默认 `true` */
	allowClear?: boolean;
	size?: "small" | "middle" | "large";
	className?: string;
	style?: CSSProperties;
	/** antd Form.Item 注入 */
	id?: string;
	"aria-describedby"?: AriaAttributes["aria-describedby"];
	"aria-invalid"?: AriaAttributes["aria-invalid"];
	"aria-required"?: AriaAttributes["aria-required"];
};

const IconOption = memo(function IconOption({
	item,
	active,
	onSelect,
}: {
	item: IconCatalogItem;
	active: boolean;
	onSelect: (name: string) => void;
}) {
	return (
		<button
			type="button"
			role="option"
			aria-selected={active}
			aria-label={item.name}
			title={item.name}
			className={styles.item}
			data-active={active ? "true" : undefined}
			onClick={() => onSelect(item.name)}
		>
			<Icon name={item.name} className={styles.glyph} />
			<span className={styles.label}>{item.label}</span>
		</button>
	);
});

function IconPanel({
	value,
	onSelect,
	listboxId,
}: {
	value: string;
	onSelect: (name: string) => void;
	listboxId: string;
}) {
	const [keyword, setKeyword] = useState("");
	const [theme, setTheme] = useState<PickerTheme>("all");
	const deferredKeyword = useDeferredValue(keyword);
	const query = normalizeIconKeyword(deferredKeyword);
	const gridRef = useRef<HTMLDivElement>(null);
	const filtered = useMemo(
		() =>
			ICON_CATALOG.filter((item) => {
				if (theme !== "all" && item.theme !== theme) return false;
				return !query || item.search.includes(query);
			}),
		[query, theme],
	);

	const resetScroll = () => {
		if (gridRef.current) gridRef.current.scrollTop = 0;
	};

	const updateKeyword = (next: string) => {
		setKeyword(next);
		resetScroll();
	};

	const updateTheme = (next: PickerTheme) => {
		setTheme(next);
		resetScroll();
	};

	return (
		<div className={styles.panel}>
			<div className={styles.toolbar}>
				<Input
					autoFocus
					allowClear
					size="small"
					prefix={<Icon name="SearchOutlined" />}
					placeholder="搜索图标，如 user、setting"
					aria-label="搜索图标"
					value={keyword}
					onChange={(event) => updateKeyword(event.target.value)}
				/>
				<Segmented
					size="small"
					value={theme}
					options={[...THEME_OPTIONS]}
					aria-label="图标风格"
					onChange={(next) => updateTheme(next as PickerTheme)}
				/>
			</div>

			<div className={styles.summary}>
				<span className="caption">共 {filtered.length} 个图标</span>
				{value ? <span className={clsx("caption", styles.current)}>当前：{value}</span> : null}
			</div>

			{filtered.length > 0 ? (
				<div ref={gridRef} id={listboxId} className={styles.grid} role="listbox" aria-label="可选图标">
					{filtered.map((item) => (
						<IconOption key={item.name} item={item} active={item.name === value} onSelect={onSelect} />
					))}
				</div>
			) : (
				<div className={styles.empty}>
					<Empty image={EMPTY_IMAGE} description="没有匹配的图标" />
				</div>
			)}
		</div>
	);
}

/**
 * 图标选择器：从 `@ant-design/icons` 全量目录里搜索、按风格筛选并选择，全部结果在弹层内滚动浏览。
 * 产出图标名（如 `TeamOutlined`），可直接存进后端 `icon` 字段。
 *
 * 支持受控 / 非受控；在 FormPro schema 中写 `type: "icon"` 即可使用。
 */
export const IconPicker = forwardRef<HTMLButtonElement, IconPickerProps>(function IconPicker(props, ref) {
	const {
		value,
		defaultValue,
		onChange,
		placeholder = "请选择图标",
		disabled = false,
		allowClear = true,
		size = "middle",
		className,
		style,
		id,
		"aria-describedby": ariaDescribedBy,
		"aria-invalid": ariaInvalid,
		"aria-required": ariaRequired,
	} = props;

	const triggerRef = useRef<HTMLButtonElement>(null);
	useImperativeHandle(ref, () => triggerRef.current as HTMLButtonElement, []);

	const listboxId = useId();
	const [innerValue, setInnerValue] = useState(defaultValue ?? "");
	const [open, setOpen] = useState(false);

	useEffect(() => {
		if (disabled) setOpen(false);
	}, [disabled]);
	// Form.Item 始终注入 value（清空后为 undefined），用于区分受控与非受控。
	const controlled = Object.hasOwn(props, "value");
	const current = controlled ? (value ?? "") : innerValue;
	const expanded = open && !disabled;
	const known = isIconName(current);

	const commit = (next?: string) => {
		if (!controlled) setInnerValue(next ?? "");
		onChange?.(next);
	};

	const select = (name: string) => {
		commit(name);
		setOpen(false);
		triggerRef.current?.focus();
	};

	const clear = (event: MouseEvent<HTMLButtonElement>) => {
		event.preventDefault();
		event.stopPropagation();
		commit(undefined);
		setOpen(false);
		triggerRef.current?.focus();
	};

	return (
		<div
			className={clsx(styles.root, className)}
			style={style}
			data-disabled={disabled ? "true" : undefined}
			data-clear={allowClear && current && !disabled ? "true" : undefined}
		>
			<Popover
				open={expanded}
				onOpenChange={(next) => {
					if (!disabled) setOpen(next);
				}}
				trigger="click"
				placement="bottomLeft"
				arrow={false}
				destroyOnHidden
				styles={{ container: { padding: 0, overflow: "hidden" } }}
				content={<IconPanel value={current} onSelect={select} listboxId={listboxId} />}
			>
				<button
					ref={triggerRef}
					type="button"
					id={id}
					disabled={disabled}
					className={styles.trigger}
					data-size={size}
					data-empty={current ? undefined : "true"}
					role="combobox"
					aria-label={current ? `选择图标，当前 ${current}` : "选择图标"}
					aria-haspopup="listbox"
					aria-controls={expanded ? listboxId : undefined}
					aria-expanded={expanded}
					aria-describedby={ariaDescribedBy}
					aria-invalid={ariaInvalid}
					aria-required={ariaRequired}
				>
					<Icon className={styles.preview} name={known ? current : "AppstoreOutlined"} aria-hidden="true" />
					<span className={styles.value}>{current || placeholder}</span>
					<Icon className={styles.arrow} name="DownOutlined" aria-hidden="true" />
				</button>
			</Popover>

			{allowClear && current && !disabled ? (
				<button type="button" className={styles.clear} aria-label="清除图标" title="清除" onClick={clear}>
					<Icon name="CloseCircleFilled" />
				</button>
			) : null}
		</div>
	);
});
