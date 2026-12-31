// 必须用 default import：named VChart 来自 ./core（无图表注册），生产构建 tree-shaking 会把
// vchart-all.js 里的 VChart.useRegisters([...]) 副作用删掉，导致 Factory.createChart 返回 null，
// 抛 "init chart fail"。default export 经由 vchart-all，保证柱/线/饼/漏斗等图表类型注册进包里。
import VChart, { type ISpec } from "@visactor/vchart";
import { useEffect, useRef } from "react";
import styles from "./index.module.css";

type VChartViewProps = {
	spec: ISpec;
	/** 图表高度；容器自身高度交给外层布局时可省略 */
	height?: number;
	className?: string;
	ariaLabel?: string;
};

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function prefersReducedMotion(): boolean {
	return typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/** 减弱动效偏好下关闭图表入场 / 交互动画（含组合图的各子系列） */
function withoutAnimation(spec: ISpec): ISpec {
	const next: Record<string, unknown> = { ...spec, animation: false, animationAppear: false };
	if (Array.isArray(next.series)) {
		next.series = (next.series as Record<string, unknown>[]).map((series) => ({
			...series,
			animation: false,
			animationAppear: false,
		}));
	}
	return next as unknown as ISpec;
}

/**
 * VChart React 容器：负责实例生命周期、容器尺寸同步与减弱动效适配。
 * spec 变化时重建实例（调用方用 useMemo 保持引用稳定）。
 */
export default function VChartView({ spec, height, className, ariaLabel }: VChartViewProps) {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const chartRef = useRef<VChart | null>(null);

	useEffect(() => {
		const dom = containerRef.current;
		if (!dom) return undefined;
		const chart = new VChart(prefersReducedMotion() ? withoutAnimation(spec) : spec, { dom });
		chartRef.current = chart;
		chart.renderSync();

		const observer = new ResizeObserver((entries) => {
			const rect = entries[0]?.contentRect;
			if (!rect || rect.width <= 0 || rect.height <= 0) return;
			void chart.resize(rect.width, rect.height);
		});
		observer.observe(dom);

		return () => {
			observer.disconnect();
			chartRef.current = null;
			chart.release();
		};
	}, [spec]);

	return (
		<div
			ref={containerRef}
			className={className ?? styles.chart}
			style={height ? { height } : undefined}
			role="img"
			aria-label={ariaLabel}
		/>
	);
}
