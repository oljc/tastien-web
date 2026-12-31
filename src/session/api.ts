import { api, setContext } from "@/api/client";

export function logout() {
	return api.post("/api/v1/auth/logout");
}

export function switchOrganization(identityId: string, roleId?: string | null) {
	return api.put("/api/v1/me/identity", { identityId, ...(roleId ? { roleId } : {}) });
}
export async function getMe(signal?: AbortSignal) {
	const me = await api.get("/api/v1/me", { signal });
	if (!signal?.aborted) setContext(me.contextVersion);
	return me;
}
