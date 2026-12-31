import { Select } from "antd";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import type { MenuNode } from "@/app/menu-types";
import { Icon } from "@/components/Icon";
import { useMenuNavigation } from "../useMenuNavigation";
import styles from "./index.module.css";

function pageOptions(menus: MenuNode[], prefix = ""): { label: string; value: string }[] {
	return menus.flatMap(({ name, path, children }) => {
		const label = prefix + name;
		if (children?.length) return pageOptions(children, `${label} / `);
		return path ? [{ label, value: path }] : [];
	});
}

export function MenuSearch({ menus }: { menus: MenuNode[] }) {
	const ref = useRef<ComponentRef<typeof Select>>(null);
	const [open, setOpen] = useState(false);
	const openMenu = useMenuNavigation();
	const options = pageOptions(menus);

	useEffect(() => {
		function shortcut(event: KeyboardEvent) {
			if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || event.altKey || event.shiftKey)
				return;
			if (event.defaultPrevented || event.isComposing || document.querySelector('[aria-modal="true"]')) return;
			if (event.target instanceof HTMLElement && event.target.isContentEditable) return;
			event.preventDefault();
			setOpen(true);
			ref.current?.focus();
		}
		document.addEventListener("keydown", shortcut);
		return () => document.removeEventListener("keydown", shortcut);
	}, []);

	return (
		<Select<string>
			ref={ref}
			className={styles.search}
			aria-label="搜索菜单"
			aria-keyshortcuts="Control+k Meta+k"
			placeholder="搜索菜单"
			classNames={{ placeholder: styles.searchHint }}
			styles={{ placeholder: { color: "var(--ant-color-text-secondary)" } }}
			variant="filled"
			prefix={<Icon name="SearchOutlined" />}
			suffix={open ? null : <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>}
			showSearch={{ optionFilterProp: "label" }}
			options={options}
			notFoundContent={options.length ? "未找到匹配的菜单" : "暂无可用菜单"}
			value={null}
			open={open}
			onOpenChange={setOpen}
			onSelect={(path) => {
				ref.current?.blur();
				openMenu(path);
			}}
		/>
	);
}
