import axios, { type AxiosResponse, isAxiosError } from "axios";
import { z } from "zod";
import { env } from "@/app/env";
import type { ApiFailure, ApiResult, ReadArgs, Route, WriteArgs } from "@/types/api";
import type { paths } from "@/types/openapi";
import { signed } from "./signature";

export type ApiErrorType = "http" | "network" | "timeout" | "cancel" | "device" | "unknown";

type ErrorDetails = {
	captcha?: { captchaImage: string; captchaExpiresIn: number } | undefined;
	code?: number | undefined;
	status?: number | undefined;
	traceId?: string | undefined;
	errors?: ApiFailure["errors"];
};

// 原始 Axios 异常可能包含密码和 签名 请求头，不附加到业务异常。
export class ApiError extends Error {
	readonly code: number | undefined;
	readonly captcha: ErrorDetails["captcha"];
	readonly status: number | undefined;
	readonly traceId: string | undefined;
	readonly errors: ApiFailure["errors"];

	constructor(
		message: string,
		readonly type: ApiErrorType,
		details: ErrorDetails = {},
	) {
		super(message);
		this.name = "ApiError";
		this.code = details.code;
		this.captcha = details.captcha;
		this.status = details.status;
		this.traceId = details.traceId;
		this.errors = details.errors;
	}
}

export function isCancelError(error: unknown) {
	return (
		(error instanceof ApiError && error.type === "cancel") ||
		axios.isCancel(error) ||
		(error instanceof DOMException && error.name === "AbortError")
	);
}

const HTTP_MESSAGE: Record<number, string> = {
	400: "请求参数错误",
	401: "登录状态已失效",
	403: "没有权限执行此操作",
	404: "请求资源不存在",
	408: "请求超时，请稍后重试",
	409: "请求发生冲突",
	413: "请求内容过大",
	415: "不支持的媒体类型",
	422: "请求参数校验失败",
	429: "请求过于频繁，请稍后重试",
	500: "服务器异常，请稍后重试",
	502: "网关错误，请稍后重试",
	503: "服务暂不可用，请稍后重试",
	504: "网关超时，请稍后重试",
};

const common = z.object({ message: z.string(), traceId: z.string().min(1) });
const success = common.extend({ code: z.literal(0), data: z.unknown(), errors: z.never().optional() });
const failure = common.extend({
	code: z.int().positive(),
	data: z
		.object({ captchaImage: z.string().startsWith("data:image/png;base64,"), captchaExpiresIn: z.number() })
		.nullable(),
	errors: z
		.array(z.object({ field: z.string().min(1), message: z.string().min(1) }))
		.nonempty()
		.optional(),
});

function stringifyBooleanParams(params: unknown) {
	if (!params || typeof params !== "object" || Array.isArray(params) || params instanceof URLSearchParams)
		return params;
	const record = params as Record<string, unknown>;
	if (!Object.values(record).some((value) => typeof value === "boolean")) return params;
	return Object.fromEntries(
		Object.entries(record).map(([key, value]) => [key, typeof value === "boolean" ? String(value) : value]),
	);
}

function toApiError(error: unknown): ApiError {
	if (error instanceof ApiError) return error;
	if (isCancelError(error)) return new ApiError("请求已取消", "cancel");
	if (!isAxiosError<unknown>(error)) return new ApiError("未知错误", "unknown");

	if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
		return new ApiError("请求超时，请稍后重试", "timeout");
	}
	const status = error.response?.status;
	if (status == null) return new ApiError("网络异常，请稍后重试", "network");

	const body = failure.safeParse(error.response?.data).data;
	const fallback = HTTP_MESSAGE[status] ?? (status >= 500 ? "服务器异常，请稍后重试" : "请求失败");
	return new ApiError(body?.message || fallback, "http", {
		code: body?.code,
		status,
		traceId: body?.traceId ?? error.response?.headers["x-trace-id"],
		errors: body?.errors,
		captcha: body?.data ?? undefined,
	});
}

let contextVersion = 0;
export function setContext(version: number) {
	contextVersion = version;
}
const http = axios.create({
	baseURL: env.apiBaseUrl,
	timeout: env.timeout,
	withCredentials: true,
	withXSRFToken: false,
});
http.interceptors.response.use((response: AxiosResponse<unknown>) => {
	if (response.status === 204) {
		response.data = undefined;
		return response;
	}
	const body = success.safeParse(response.data).data;
	if (!body || !("data" in body)) {
		throw new ApiError("响应格式不正确", "unknown", {
			status: response.status,
			traceId: response.headers["x-trace-id"],
		});
	}
	response.data = body.data;
	return response;
});

type SessionIssue = "expired" | "context";
const sessionIssues = new EventTarget();
let sessionVersion = 0;

export function invalidateContext() {
	sessionVersion++;
	setContext(0);
}

export function onSessionIssue(listener: (issue: SessionIssue) => void) {
	const receive: EventListener = (event) => {
		if (event.type === "expired" || event.type === "context") listener(event.type);
	};
	sessionIssues.addEventListener("expired", receive);
	sessionIssues.addEventListener("context", receive);
	return () => {
		sessionIssues.removeEventListener("expired", receive);
		sessionIssues.removeEventListener("context", receive);
	};
}

type Options = {
	idempotencyKey?: string;
	signal?: AbortSignal | undefined;
	query?: unknown;
	path?: Record<string, unknown>;
};

async function send<Method extends "get" | "post" | "put" | "patch" | "delete", Path extends Route<Method>>(
	method: Method,
	path: Path,
	options?: Options,
	body?: unknown,
) {
	const url = path.replace(/\{([^}]+)\}/g, (_, name: string) => {
		const value = options?.path?.[name];
		if (value == null) throw new Error(`缺少路径参数 ${name}`);
		return encodeURIComponent(String(value));
	});
	const target = new URL(http.getUri({ url, params: stringifyBooleanParams(options?.query) }), location.origin);
	const version = sessionVersion;
	try {
		const request =
			path === "/api/v1/auth/bootstrap"
				? { data: body }
				: await signed(method, target, body, contextVersion ? String(contextVersion) : "", options?.idempotencyKey);
		if (version !== sessionVersion || options?.signal?.aborted) throw new ApiError("请求已取消", "cancel");
		if (!request) throw new ApiError("请重新登录", "device", { status: 401, code: 40102 });
		const response = await http.request<ApiResult<paths[Path][Method]>>({
			method,
			url: target.href,
			...request,
			...(options?.signal && { signal: options.signal }),
		});
		if (version !== sessionVersion || options?.signal?.aborted) throw new ApiError("请求已取消", "cancel");
		return response.data;
	} catch (error) {
		if (version !== sessionVersion || options?.signal?.aborted) throw new ApiError("请求已取消", "cancel");
		const failure = toApiError(error);
		if (path !== "/api/v1/me" && path !== "/api/v1/auth/logout") {
			if (failure.code === 40102) sessionIssues.dispatchEvent(new Event("expired"));
			if (failure.code === 40901) sessionIssues.dispatchEvent(new Event("context"));
		}
		throw failure;
	}
}

function write<Method extends "post" | "put" | "patch">(method: Method) {
	return <Path extends Route<Method>>(path: Path, ...[body, options]: WriteArgs<paths[Path][Method]>) =>
		send(method, path, options, body);
}

export const api = {
	get<Path extends Route<"get">>(path: Path, ...[options]: ReadArgs<paths[Path]["get"]>) {
		return send("get", path, options);
	},
	post: write("post"),
	put: write("put"),
	patch: write("patch"),
	delete<Path extends Route<"delete">>(path: Path, ...[options]: ReadArgs<paths[Path]["delete"]>) {
		return send("delete", path, options);
	},
};
