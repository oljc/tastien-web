import type { components, paths } from "./openapi";

type Json<T> = T extends { content: { "application/json": infer Data } } ? Data : never;
export type RequestBody<Operation> = Operation extends { requestBody?: infer Body } ? Json<Body> : never;

export type ApiFailure = Json<components["responses"]["Error"]>;

type ResultOf<T> = T extends { data: infer Value } ? Value : never;
export type ApiResult<Operation> = Operation extends { responses: infer Responses }
	? ResultOf<Json<Responses[keyof Responses & (200 | 201 | 202)]>> | (204 extends keyof Responses ? undefined : never)
	: never;

// openapi-typescript 将不支持的 HTTP 方法标记为可选 never。
export type Route<Method extends string> = {
	[Path in keyof paths]: paths[Path] extends Record<Method, unknown> ? Path : never;
}[keyof paths];

type Options<Operation> = Operation extends { parameters: infer Params }
	? Pick<Params, keyof Params & ("query" | "path")> & { signal?: AbortSignal | undefined; idempotencyKey?: string }
	: never;

export type ReadArgs<Operation> =
	Record<never, never> extends Options<Operation> ? [options?: Options<Operation>] : [options: Options<Operation>];

export type WriteArgs<Operation> = Operation extends { requestBody: unknown }
	? [body: RequestBody<Operation>, ...ReadArgs<Operation>]
	: [body?: RequestBody<Operation>, ...ReadArgs<Operation>];
