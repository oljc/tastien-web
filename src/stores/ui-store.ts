import { create } from "zustand";
import { persist } from "zustand/middleware";
import { type Material, type Preference, readPreference } from "@/app/material";
import { readPersistedState, storageKey } from "@/utils/storage";

export type ThemeMode = "light" | "dark";
export type TabStyle = "arrow" | "arc";
export type DensityMode = "default" | "compact";
export type SettingsSectionId = "appearance" | "account" | "system";

export const UI_STORAGE_KEY = storageKey("ui");

export const SIDER_WIDTH_MIN = 180;
export const SIDER_WIDTH_MAX = 420;

function clampSiderWidth(width: unknown): number {
	const value = Number(width);
	if (!Number.isFinite(value)) return 184;
	return Math.min(SIDER_WIDTH_MAX, Math.max(SIDER_WIDTH_MIN, Math.round(value)));
}

type PersistedUi = {
	material?: unknown;
	theme?: ThemeMode;
	showTabs?: boolean;
	tabStyle?: TabStyle;
	density?: DensityMode;
	collapsed?: boolean;
	siderWidth?: number;
};

type UiState = {
	material: Preference;
	setMaterial: (material: Preference) => void;
	theme: ThemeMode;
	showTabs: boolean;

	tabStyle: TabStyle;
	setTabStyle: (style: TabStyle | "hidden") => void;
	density: DensityMode;
	collapsed: boolean;
	siderWidth: number;
	fullscreen: boolean;
	settingsEntry: SettingsSectionId | null;
	setTheme: (theme: ThemeMode) => void;
	setDensity: (density: DensityMode) => void;
	toggleTheme: () => void;
	toggleDensity: () => void;
	setCollapsed: (collapsed: boolean) => void;
	setSiderWidth: (siderWidth: number) => void;
	toggleFullscreen: () => Promise<void>;
	openSettings: (section?: SettingsSectionId) => void;
	closeSettings: () => void;
};

function applyThemeAttr(theme: ThemeMode): void {
	document.documentElement.dataset.theme = theme;
}

const persisted = readPersistedState<PersistedUi>(localStorage, UI_STORAGE_KEY);
const initialTheme: ThemeMode = persisted?.theme === "dark" ? "dark" : "light";
const initialDensity: DensityMode = persisted?.density === "compact" ? "compact" : "default";
const initialSiderWidth = clampSiderWidth(persisted?.siderWidth);

export const useUiStore = create<UiState>()(
	persist(
		(set) => ({
			material: readPreference(persisted?.material),
			setMaterial: (material) => set({ material }),
			theme: initialTheme,
			showTabs: persisted?.showTabs !== false,

			tabStyle: persisted?.tabStyle === "arc" ? "arc" : "arrow",
			setTabStyle: (tabStyle) => set(tabStyle === "hidden" ? { showTabs: false } : { showTabs: true, tabStyle }),
			density: initialDensity,
			collapsed: Boolean(persisted?.collapsed),
			siderWidth: initialSiderWidth,
			fullscreen: false,
			settingsEntry: null,
			setTheme: (theme) => set({ theme }),
			setDensity: (density) => set({ density }),
			toggleTheme: () => set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
			toggleDensity: () => set((s) => ({ density: s.density === "compact" ? "default" : "compact" })),
			setCollapsed: (collapsed) => set({ collapsed }),
			setSiderWidth: (siderWidth) => set({ siderWidth: clampSiderWidth(siderWidth), collapsed: false }),
			toggleFullscreen: async () => {
				if (document.fullscreenElement) {
					await document.exitFullscreen();
					set({ fullscreen: false });
					return;
				}
				await document.documentElement.requestFullscreen();
				set({ fullscreen: true });
			},
			openSettings: (section = "appearance") => set({ settingsEntry: section }),
			closeSettings: () => set({ settingsEntry: null }),
		}),
		{
			name: UI_STORAGE_KEY,
			// 初始值已在上方读取并校验，避免持久化中间件再次覆盖。
			skipHydration: true,
			partialize: (s) => ({
				material: s.material,
				theme: s.theme,
				showTabs: s.showTabs,
				tabStyle: s.tabStyle,
				density: s.density,
				collapsed: s.collapsed,
				siderWidth: s.siderWidth,
			}),
		},
	),
);

applyThemeAttr(useUiStore.getState().theme);
useUiStore.subscribe((state, prev) => {
	if (state.theme !== prev.theme) applyThemeAttr(state.theme);
});

// 拖动时实时预览，结束拖动后再持久化。
export const useMaterialPreview = create<{ value: Material | null }>(() => ({ value: null }));
