/** 前端导航节点。 */
export type MenuNode = {
	id: string;
	name: string;
	path: string;
	/** 前端模块注册表中的组件标识；目录节点为空 */
	component?: string;
	icon?: string;
	/** visible=false 的菜单保留路由但不进侧栏 */
	visible?: boolean;
	children?: MenuNode[];
};
