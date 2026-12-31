import { ColorPicker, Segmented, Slider } from "antd";
import { useEffect } from "react";
import {
	currentMaterial,
	grain,
	type Material,
	materialStyle,
	motifs,
	patternControls,
	presets,
	schemeLabels,
	schemes,
	surfaceControls,
	tones,
} from "@/app/material";
import surface from "@/app/material.module.css";
import { PRIMARY_COLOR_PRESETS } from "@/app/theme";
import { Icon } from "@/components/Icon";
import { useMaterialPreview, useUiStore } from "@/stores/ui-store";
import styles from "./appearance.module.css";

function ThemeColor({ values }: { values: Material }) {
	const primary = values.colorPrimary;
	function setColorPrimary(colorPrimary: string) {
		if (primary.toUpperCase() !== colorPrimary.toUpperCase()) change({ ...values, colorPrimary });
	}
	return (
		<div className={styles.row}>
			主题色
			<div className={styles.swatches}>
				{PRIMARY_COLOR_PRESETS.map((color) => (
					<button
						type="button"
						key={color}
						className={styles.swatch}
						aria-label={`主题色 ${color}`}
						aria-pressed={primary.toLowerCase() === color.toLowerCase()}
						style={{ backgroundColor: color }}
						onClick={() => setColorPrimary(color)}
					/>
				))}
				<ColorPicker
					aria-label="自定义主题色"
					value={primary}
					disabledAlpha
					onChangeComplete={(color) => setColorPrimary(color.toHexString())}
				/>
			</div>
		</div>
	);
}

function preview(value: Material | null) {
	useMaterialPreview.setState({ value });
}

function MaterialSample({ name, custom }: { name: (typeof schemes)[number]; custom: Material | undefined }) {
	const value = useMaterialPreview((s) => (name === "自定义" ? (s.value ?? custom) : presets[name]));
	return value ? (
		<span aria-hidden="true" className={surface.material} style={materialStyle(value, value.colorPrimary)} />
	) : (
		<Icon name="SlidersOutlined" aria-hidden />
	);
}

type Control = (typeof surfaceControls | typeof patternControls)[number] | typeof grain;

function MaterialRange({ control, values }: { control: Control; values: Material }) {
	const { key, label, min, max, step } = control;
	const value = useMaterialPreview((s) => s.value?.[key] ?? values[key]);
	return (
		<div className={styles.range}>
			{label}
			<Slider
				ariaLabelForHandle={label}
				min={min}
				max={max}
				step={step}
				value={value}
				tooltip={{ open: false }}
				onChange={(n) => preview({ ...values, [key]: n })}
				onChangeComplete={(n) => change({ ...values, [key]: n })}
			/>
			<output aria-hidden="true">{value}%</output>
		</div>
	);
}

function change(values: Material) {
	useUiStore.getState().setMaterial({ active: "自定义", custom: { values } });
	preview(null);
}

export function MaterialSettings() {
	const saved = useUiStore((s) => s.material);
	const save = useUiStore((s) => s.setMaterial);
	const dragging = useMaterialPreview((s) => s.value !== null);
	const values = currentMaterial(saved);
	const active = dragging ? "自定义" : saved.active;
	useEffect(() => () => preview(null), []);
	function select(active: (typeof schemes)[number]) {
		if (active === saved.active) return;
		save(active === "自定义" ? { active, custom: saved.custom ?? { values } } : { active, custom: saved.custom });
	}
	return (
		<section className={styles.material} aria-label="主题">
			<h3>主题</h3>
			<div className={styles.row}>
				预设
				<div className={styles.schemes}>
					{schemes.map((name) => (
						<button
							key={name}
							className={styles.scheme}
							type="button"
							aria-pressed={active === name}
							onClick={() => select(name)}
						>
							<span className={styles.sample}>
								<MaterialSample name={name} custom={saved.custom?.values} />
							</span>
							{schemeLabels[name]}
						</button>
					))}
				</div>
			</div>
			<ThemeColor values={values} />
			<div className={styles.row}>
				底色
				<Segmented
					aria-label="底色"
					options={tones}
					value={values.tone}
					onChange={(tone) => change({ ...values, tone })}
				/>
			</div>
			<div className={styles.ranges}>
				{surfaceControls.map((c) => (
					<MaterialRange key={c.key} control={c} values={values} />
				))}
			</div>
			<MaterialRange control={grain} values={values} />
			<div className={styles.row}>
				装饰纹样
				<Segmented
					aria-label="装饰纹样"
					options={motifs}
					value={values.motif}
					onChange={(motif) => change({ ...values, motif })}
				/>
			</div>
			{values.motif !== "无" && (
				<div className={styles.ranges}>
					{patternControls.map((c) => (
						<MaterialRange key={c.key} control={c} values={values} />
					))}
				</div>
			)}
		</section>
	);
}
