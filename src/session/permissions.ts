import { useMe } from "./queries";

/** 读取当前会话的操作权限码。 */
export function usePermissionCodes() {
	const me = useMe();
	const codes = new Set(me?.permissions ?? []);
	return (code: string) => codes.has(code);
}
