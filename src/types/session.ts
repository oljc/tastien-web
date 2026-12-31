import type { ApiResult } from "./api";
import type { operations } from "./openapi";

export type MeContext = ApiResult<operations["getMe"]>;
export type MeMenu = MeContext["menus"][number];
