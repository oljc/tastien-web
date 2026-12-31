import { createContext, type ReactNode, useContext } from "react";

/**
 * 与 Activity 显隐同步：覆盖渲染期仍需区分前后台的逻辑（冻结 URL query、refetchInterval 等）。
 * Effect 清理由 Activity 负责，不必在此重复。
 */
const AliveContext = createContext(true);

export function AliveScope({ active, children }: { active: boolean; children: ReactNode }) {
	// React 19：Context 即 Provider，无需旧式 .Provider 写法
	return <AliveContext value={active}>{children}</AliveContext>;
}

export function useAlive(): boolean {
	return useContext(AliveContext);
}
