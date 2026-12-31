import { useQueryClient } from "@tanstack/react-query";
import { Button, Dropdown, type MenuProps } from "antd";
import { Fragment, startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { resolveRoute } from "@/app/menu-utils";
import { useMenus } from "@/app/permissions";
import { Icon } from "@/components/Icon";
import { usePageTitle } from "@/hooks/usePageTitle";
import { type AppTab, useTabStore } from "@/stores/tab-store";
import { useUiStore } from "@/stores/ui-store";
import styles from "./index.module.css";

type CloseOp = "closeTab" | "closeLeft" | "closeRight" | "closeOthers" | "closeAll";

function useIndicator(activeIndex: number, pathname: string, arc: boolean) {
	const list = useRef<HTMLDivElement>(null);
	const marker = useRef<HTMLSpanElement>(null);
	const active = useRef<HTMLButtonElement>(null);
	const previous = useRef("");
	useLayoutEffect(() => {
		const row = list.current,
			indicator = marker.current,
			label = active.current;
		const close = label?.nextElementSibling;
		if (!row || !indicator || !label || !(close instanceof HTMLElement)) return;
		const place = () => {
			const left = activeIndex === 0 ? 0 : label.offsetLeft;
			const right = close.offsetLeft + close.offsetWidth;
			const width = arc ? right - left : 18;
			// 标题左右内边距不同，箭头对齐文字中心。
			const x = arc ? left : left + (label.offsetWidth - width) / 2 + 3;
			const scroll = row.scrollLeft;
			const viewport = row.clientWidth;
			const animate =
				previous.current && previous.current !== pathname && !matchMedia("(prefers-reduced-motion: reduce)").matches;
			const old = animate ? indicator.getBoundingClientRect() : null;
			const origin = old ? old.left + old.width / 2 - row.getBoundingClientRect().left : 0;
			previous.current = pathname;
			if (left < scroll) row.scrollLeft = left;
			else if (right > scroll + viewport) row.scrollLeft = right - viewport;
			const distance = origin + row.scrollLeft - x - width / 2;
			indicator.style.width = `${width}px`;
			indicator.style.left = `${x}px`;
			if (!old) return;
			for (const animation of indicator.getAnimations()) animation.cancel();
			if (distance)
				indicator.animate(
					[
						{ transform: `translateX(${distance}px) scaleX(${old.width / width})`, easing: "ease-in" },
						{
							transform: `translateX(${distance * 0.55}px) scale(${arc ? 1.24 : 2.25},${arc ? 1 : 0.64})`,
							offset: 0.38,
							easing: "cubic-bezier(.14,.7,.23,1)",
						},
						{ transform: "none" },
					],
					240,
				);
		};
		place();
		const observer = new ResizeObserver(place);
		observer.observe(row);
		observer.observe(label);
		return () => observer.disconnect();
	}, [activeIndex, pathname, arc]);
	return { list, marker, active };
}

export function MultiTabs() {
	const showTabs = useUiStore((s) => s.showTabs);
	const { pathname, search } = useLocation();
	const tabs = useTabStore((s) => s.tabs);
	const menus = useMenus();
	const resolvedTitle = resolveRoute(pathname, menus)?.menu.name;
	const index = tabs.findIndex((tab) => tab.key === pathname);
	const title = resolvedTitle ?? tabs[index]?.title ?? "未命名页面";
	usePageTitle(title);
	useEffect(() => {
		const store = useTabStore.getState();
		for (const saved of store.tabs) if (!resolveRoute(saved.pathname, menus)) store.closeTab(saved.key);
	}, [menus]);
	useEffect(() => {
		if (showTabs && resolvedTitle)
			useTabStore.getState().openTab({ key: pathname, pathname, search, title: resolvedTitle });
	}, [showTabs, pathname, search, resolvedTitle]);

	if (!showTabs) return null;
	const pages = index < 0 ? [...tabs, { key: pathname, pathname, search, title }] : tabs;
	return <TabBar pages={pages} index={index < 0 ? tabs.length : index} />;
}

function TabBar({ pages, index }: { pages: AppTab[]; index: number }) {
	const navigate = useNavigate();
	const { pathname, search } = useLocation();
	const queryClient = useQueryClient();
	const arc = useUiStore((s) => s.tabStyle === "arc");
	const { list, marker, active } = useIndicator(index, pathname, arc);
	const [context, setContext] = useState<{ key: string; left: number }>();

	function go(tab?: AppTab) {
		const href = tab ? tab.pathname + tab.search : "/";
		if (href !== pathname + search) navigate(href);
	}
	function close(key: string, op: CloseOp = "closeTab") {
		const next = useTabStore.getState()[op](key);
		const remaining = useTabStore.getState().tabs;
		if (!remaining.some((t) => t.key === pathname)) go(remaining.find((t) => t.key === next));
	}
	function menu(key: string, more = false): MenuProps {
		const i = pages.findIndex((t) => t.key === key);
		const item = (op: CloseOp, label: string, icon: string, disabled = false) => ({
			key: op,
			label,
			icon: <Icon name={icon} />,
			disabled,
			onClick: () => close(key, op),
		});
		return {
			items: [
				{
					key: "refresh",
					icon: <Icon name="ReloadOutlined" />,
					label: "刷新",
					onClick: () => {
						void queryClient.invalidateQueries();
						startTransition(() => useTabStore.getState().refreshTab(key));
					},
				},
				{ type: "divider" },
				item("closeTab", "关闭", "CloseOutlined"),
				item("closeLeft", "关闭左侧", "DoubleLeftOutlined", i <= 0),
				item("closeRight", "关闭右侧", "DoubleRightOutlined", i === pages.length - 1),
				item("closeOthers", "关闭其他", "CloseCircleOutlined", pages.length < 2),
				{ type: "divider" },
				item("closeAll", "关闭全部", "MinusCircleOutlined"),
				more
					? {
							key: "pages",
							label: "切换页面",
							children: pages.map((t) => ({ key: t.key, label: t.title, onClick: () => go(t) })),
						}
					: null,
			],
		};
	}
	function focus(i: number) {
		const buttons = list.current?.querySelectorAll<HTMLButtonElement>("button[title]");
		if (buttons?.length) buttons[(i + buttons.length) % buttons.length]?.focus();
	}
	return (
		<nav
			className={styles.tabs}
			aria-label="已打开页面"
			data-arc-first={(arc && pages[0]?.key === pathname) || undefined}
		>
			<div
				ref={list}
				className={styles.list}
				onContextMenuCapture={(e) => {
					const target = e.target;
					if (!(target instanceof HTMLButtonElement)) return;
					e.preventDefault();
					const label = target.title ? target : target.previousElementSibling;
					if (label instanceof HTMLElement) setContext({ key: target.value, left: label.offsetLeft });
				}}
				onScroll={() => {
					if (context) setContext(undefined);
				}}
				onWheel={(e) => {
					if (!e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
				}}
				onAuxClick={(e) => {
					if (e.button === 1 && e.target instanceof HTMLButtonElement) close(e.target.value);
				}}
			>
				<span ref={marker} aria-hidden="true" className={arc ? styles.arc : styles.arrow} />
				{pages.map((tab, i) => {
					const current = tab.key === pathname;
					function dismiss() {
						const keyboard = list.current?.querySelector(":focus-visible");
						close(tab.key);
						if (keyboard) requestAnimationFrame(() => focus(Math.max(0, Math.min(i, pages.length - 2))));
					}
					return (
						<Fragment key={tab.key}>
							<button
								type="button"
								ref={current ? active : null}
								value={tab.key}
								title={tab.title}
								aria-current={current ? "page" : undefined}
								className={styles.label}
								onMouseDown={(e) => {
									if (e.button === 1) e.preventDefault();
								}}
								onClick={() => go(tab)}
								onKeyDown={(e) => {
									if (e.key === "ArrowLeft" || e.key === "ArrowRight") focus(i + (e.key === "ArrowLeft" ? -1 : 1));
									else if (e.key === "Delete") dismiss();
									else return;
									e.preventDefault();
								}}
							>
								{tab.title}
							</button>
							<button
								type="button"
								value={tab.key}
								className={styles.remove}
								aria-label={`关闭${tab.title}`}
								onClick={dismiss}
							>
								×
							</button>
						</Fragment>
					);
				})}
				{context && (
					<Dropdown
						key={context.key}
						open
						trigger={["click"]}
						placement="bottomLeft"
						menu={menu(context.key)}
						onOpenChange={() => setContext(undefined)}
					>
						<span
							aria-hidden="true"
							style={{ position: "absolute", left: context.left, bottom: 0, pointerEvents: "none" }}
						/>
					</Dropdown>
				)}
			</div>
			<Dropdown trigger={["click"]} menu={menu(pathname, true)}>
				<Button
					type="text"
					size="small"
					className={styles.more}
					icon={<Icon name="MoreOutlined" />}
					aria-label="页签操作"
				/>
			</Dropdown>
		</nav>
	);
}
