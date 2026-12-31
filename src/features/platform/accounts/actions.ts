import { Authorization } from "@/auth/authorization";
import type { components } from "@/types/openapi";

type Grant = components["schemas"]["Grant"];
export const statuses: Record<string, string> = {
	pending: "待激活",
	active: "正常",
	disabled: "已停用",
	closed: "已销户",
	recovering: "恢复中",
};
export async function issue(grant: Grant) {
	const flow = await Authorization.open("change");
	const password = crypto.randomUUID();
	await flow.issue(grant, password);
	return password;
}
