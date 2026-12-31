import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { storageKey } from "@/utils/storage";

export const TAB_STORAGE_KEY = storageKey("tabs");
const MAX_TABS = 30;

export type AppTab = {
	key: string;
	pathname: string;
	search: string;
	title: string;
};

type TabState = {
	owner?: string | undefined;
	tabs: AppTab[];
	refreshTokens: Record<string, number>;
	openTab: (tab: AppTab) => void;
	closeTab: (key: string) => string;
	closeLeft: (key: string) => string;
	closeRight: (key: string) => string;
	closeOthers: (key: string) => string;
	closeAll: () => string;
	refreshTab: (key: string) => void;
	resetTabs: () => void;
	setOwner: (owner?: string) => void;
};

function sameTab(current: AppTab, incoming: AppTab): boolean {
	return (
		current.pathname === incoming.pathname && current.search === incoming.search && current.title === incoming.title
	);
}

function pickActive(tabs: AppTab[], preferred: string): string {
	if (tabs.some((tab) => tab.key === preferred)) return preferred;
	return tabs[0]?.key ?? "/";
}

function commit(set: (partial: Pick<TabState, "tabs">) => void, tabs: AppTab[], preferred: string): string {
	set({ tabs });
	return pickActive(tabs, preferred);
}

export const useTabStore = create<TabState>()(
	persist(
		(set, get) => ({
			tabs: [],
			refreshTokens: {},
			openTab: (incoming) => {
				const state = get();
				let tabs = state.tabs;
				const index = tabs.findIndex((tab) => tab.key === incoming.key);
				if (index >= 0) {
					const current = tabs[index];
					if (current && sameTab(current, incoming)) return;
					tabs = tabs.map((tab, i) =>
						i === index
							? {
									...tab,
									pathname: incoming.pathname,
									search: incoming.search,
									title: incoming.title || tab.title,
								}
							: tab,
					);
					set({ tabs });
					return;
				}
				set({ tabs: [...tabs.slice(1 - MAX_TABS), incoming] });
			},
			closeTab: (key) => {
				const { tabs } = get();
				const index = tabs.findIndex((tab) => tab.key === key);
				const target = index >= 0 ? tabs[index] : undefined;
				if (!target) return pickActive(tabs, key);
				const next = tabs.filter((tab) => tab.key !== key);
				const neighbor = next[index] ?? next[index - 1];
				return commit(set, next, neighbor?.key ?? "/");
			},
			closeLeft: (key) => {
				const { tabs } = get();
				const index = tabs.findIndex((tab) => tab.key === key);
				if (index <= 0) return pickActive(tabs, key);
				return commit(set, tabs.slice(index), key);
			},
			closeRight: (key) => {
				const { tabs } = get();
				const index = tabs.findIndex((tab) => tab.key === key);
				if (index < 0) return pickActive(tabs, key);
				return commit(set, tabs.slice(0, index + 1), key);
			},
			closeOthers: (key) => {
				const { tabs } = get();
				return commit(
					set,
					tabs.filter((tab) => tab.key === key),
					key,
				);
			},
			closeAll: () => {
				set({ tabs: [] });
				return "/";
			},
			refreshTab: (key) => {
				set((state) => ({
					refreshTokens: { ...state.refreshTokens, [key]: (state.refreshTokens[key] ?? 0) + 1 },
				}));
			},
			resetTabs: () => set({ tabs: [], refreshTokens: {} }),
			setOwner: (owner) => {
				if (!owner || owner !== get().owner) set({ owner, tabs: [], refreshTokens: {} });
			},
		}),
		{
			name: TAB_STORAGE_KEY,
			storage: createJSONStorage(() => sessionStorage),
			partialize: (state) => ({ owner: state.owner, tabs: state.tabs }),
		},
	),
);
