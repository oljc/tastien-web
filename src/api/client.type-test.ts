import type { api as client } from "./client";

export async function checkSessionTypes(api: typeof client, payload: string, signal: AbortSignal) {
	const me = await api.get("/api/v1/me", { signal });
	const result = await api.post("/api/v1/auth/login", { username: "demo", password: payload, captcha: "ABCD" });
	if (me.identity) await api.put("/api/v1/me/identity", { identityId: me.identity.id });
	// @ts-expect-error 未注册路径
	api.get("/missing");
	// @ts-expect-error 登录只允许 POST
	api.get("/api/v1/auth/login");
	// @ts-expect-error 登录请求体必填
	api.post("/api/v1/auth/login");
	// @ts-expect-error 不允许明文密码
	api.post("/api/v1/auth/login", { payload: "" });
	// @ts-expect-error 身份 ID 必须是字符串
	api.put("/api/v1/me/identity", { identityId: 1 });
	// @ts-expect-error 退出不接收请求体
	api.post("/api/v1/auth/logout", {});
	// @ts-expect-error 当前用户接口没有查询参数
	api.get("/api/v1/me", { query: { id: 1 } });
	// @ts-expect-error 成功结果已解包
	me.data.account;
	return result;
}
