import type { CSSProperties } from "react";
import { z } from "zod";
import bamboo from "@/assets/patterns/bamboo.svg";
import brocade from "@/assets/patterns/brocade.svg";
import clouds from "@/assets/patterns/clouds.svg";
import hills from "@/assets/patterns/hills.svg";
import leaf from "@/assets/patterns/leaf.svg";
import lotusScroll from "@/assets/patterns/lotus-scroll.svg";
import twinFish from "@/assets/patterns/twin-fish.svg";
import { BRAND_PRIMARY, normalizePrimaryColor } from "./theme";

// 仅用于微调布局底色的色温，明暗基底由 Ant Design 提供。
const toneColors = {
	冷灰: "#4D91E5",
	中性: "#919191",
	暖米: "#E58300",
	瓷白: "#007FFF",
};
export const tones = Object.keys(toneColors) as (keyof typeof toneColors)[];
const patterns = {
	无: null,
	远山叠翠: { image: hills, width: 300 },
	如意云纹: { image: clouds, width: 4200 },
	菱花锦: { image: brocade, width: 120 },
	四叶纹: { image: leaf, width: 68 },
	双鱼纹: { image: twinFish, width: 800 },
	疏竹纹: { image: bamboo, width: 1080 },
	缠枝莲纹: { image: lotusScroll, width: 440 },
};
export const motifs = Object.keys(patterns) as (keyof typeof patterns)[];
function control<const K extends string>(key: K, label: string, min = 0, max = 100, step = 1) {
	return { key, label, min, max, step, schema: z.int().min(min).max(max).multipleOf(step) };
}
const tint = control("tint", "背景染色");
const light = control("light", "光影强度");
export const grain = control("grain", "颗粒感");
const depth = control("depth", "纹样浓度");
const scale = control("scale", "纹样大小", 60, 180, 5);
const softness = control("softness", "纹样柔化");
export const surfaceControls = [tint, light];
export const patternControls = [depth, scale, softness];
const material = z.object({
	colorPrimary: z.string().transform(normalizePrimaryColor).default(BRAND_PRIMARY),
	tone: z.enum(tones),
	motif: z.enum(motifs),
	tint: tint.schema,
	light: light.schema,
	grain: grain.schema,
	depth: depth.schema,
	scale: scale.schema,
	softness: softness.schema,
});
export type Material = z.infer<typeof material>;
export const presets = {
	经典: {
		colorPrimary: BRAND_PRIMARY,
		tone: "冷灰",
		tint: 6,
		light: 0,
		grain: 0,
		motif: "无",
		depth: 26,
		scale: 100,
		softness: 0,
	},
	宣纸朱印: {
		colorPrimary: BRAND_PRIMARY,
		tone: "暖米",
		tint: 41,
		light: 53,
		grain: 38,
		motif: "如意云纹",
		depth: 28,
		scale: 90,
		softness: 12,
	},
	平湖秋月: {
		colorPrimary: "#C78A2C",
		tone: "冷灰",
		tint: 56,
		light: 48,
		grain: 0,
		motif: "四叶纹",
		depth: 32,
		scale: 100,
		softness: 0,
	},
	青花映雪: {
		colorPrimary: "#1677FF",
		tone: "瓷白",
		tint: 15,
		light: 24,
		grain: 16,
		motif: "缠枝莲纹",
		depth: 30,
		scale: 110,
		softness: 15,
	},
	竹影疏窗: {
		colorPrimary: "#50734E",
		tone: "暖米",
		tint: 6,
		light: 25,
		grain: 9,
		motif: "疏竹纹",
		depth: 15,
		scale: 100,
		softness: 0,
	},
} satisfies Record<string, Material>;
const builtIn = z.enum(Object.keys(presets) as (keyof typeof presets)[]);
export const schemes = [...builtIn.options, "自定义"] as const;
// 保持已保存的预设键稳定，显示名称可以独立调整。
export const schemeLabels: Record<(typeof schemes)[number], string> = {
	经典: "经典",
	宣纸朱印: "宣纸",
	平湖秋月: "织金",
	青花映雪: "青花瓷",
	竹影疏窗: "竹影",
	自定义: "自定义",
};
const custom = z.object({ values: material });
const preference = z
	.object({
		active: builtIn,
		custom: custom.optional(),
	})
	.or(z.object({ active: z.literal("自定义"), custom }))
	.catch({ active: "经典" });
export type Preference = z.infer<typeof preference>;
export function currentMaterial(p: Preference): Material {
	return p.active === "自定义" ? p.custom.values : presets[p.active];
}

export function readPreference(input: unknown): Preference {
	return preference.parse(input);
}

export function materialStyle(m: Material, primary = "var(--ant-color-primary)"): CSSProperties {
	const pattern = patterns[m.motif];
	return {
		"--mat-primary": primary,
		"--mat-tone": toneColors[m.tone],
		"--mat-tint": m.tint / 100,
		"--mat-light": m.light / 100,
		"--mat-grain": m.grain / 100,
		"--mat-softness": m.softness ? `blur(${m.softness * 0.022}px)` : "none",
		"--mat-pattern": pattern ? `url("${pattern.image}")` : "none",
		"--mat-depth": pattern ? m.depth / 100 : 0,
		"--mat-tile": `${((pattern?.width ?? 0) * m.scale) / 100}px`,
		"--mat-repeat": pattern?.image === clouds ? "no-repeat" : "repeat",
	} as CSSProperties;
}
