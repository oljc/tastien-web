# 塔斯汀 · 前端

React 19 + Vite 8 客户端 SPA，TypeScript 严格模式，React Router 7、Ant Design 6、React Compiler。Node ≥22.12，pnpm。路径和命令相对此 Git 仓库，`@/` 指向 `src/`。

## 定位与实施

- 先查目标符号、调用点和相邻实现，按需展开片段。跳过无关文档、技能、依赖、产物和锁文件。保护未跟踪文件，不依赖 Git 差异发现全部工作。
- 业务页在 `src/features`，默认导出并注册到 `src/app/modules.ts` 的 APP_MODULES，菜单 component 必须匹配。会话在 `src/session`，HTTP 客户端在 `src/api/client.ts`。
- 复用现有组件，保持改动聚焦。接口和类型变更同步调用方。校验外部输入，禁止泄露凭据；前端权限不能替代服务端鉴权。
- 依据本仓库的契约类型、调用方和相邻实现独立开发、构建。任务缺少会改变实现的业务决策时，先标明缺口，不自行推断。环境准备见 [快速开始](.github/README.md#快速开始)。

## 接口契约

- 先定位业务模块，再按路径或 operationId 在 `src/types/openapi.d.ts` 检索相关 `paths`、`operations` 和所引用的 `components`，然后读请求函数。避免全量读取生成文件。仅当契约缺失、真实行为异常或规则需核实时深入后端。
- 请求使用 `api.get/post/put` 等方法，参数与返回值由路径推断。保留必要的派生业务类型，禁止抄写接口结构、手改生成文件或用类型断言规避契约。
- 只在明确升级时导入指定版本的独立快照。执行 `pnpm api:types <openapi.json>`，在命令末尾追加 `--check` 可只读比较。核对文件头的版本与 SHA-256，检查破坏性变更及受影响调用，验证后随业务修改提交类型。日常构建不拉取契约。

## 按需参考

仅打开命中的规则：依赖与技术选型用 `rules/project.mdc`，模块、菜单与状态用 `rules/architecture.mdc`，命名、导出和类型用 `rules/conventions.mdc`，界面与交互用 `rules/ui.mdc`。

需要专项指导时选对应技能；未自动发现时读取本仓库 `.agents/skills/<名称>/SKILL.md`，再按需查引用。普通页面改动不批量加载。

- `antd` 组件能力、复杂交互与主题；`vchart-development-assistant` 图表配置和排错。
- `tanstack-query` 查询缓存、失效与异步状态。
- `vercel-react-best-practices` 渲染与性能；`vercel-composition-patterns` 组件组合与 API 设计。仅采纳适用于客户端 SPA 的建议。

## 验证（选覆盖本次改动的最高档）

- 文档与规则：核对引用、路径、命令及一致性。
- 样式与文案：`pnpm exec biome check <文件…>`，可见变化检查实际界面。普通 TS/TSX 改动另跑 `pnpm typecheck`。
- 公共组件、请求层、状态管理：`pnpm check` + `pnpm typecheck`。
- 路由、构建、依赖或重大变更：`pnpm check` + `pnpm build`（含类型检查）。

覆盖受影响的交互和异常场景。用 `pnpm dev` 启动前端，默认代理到本机 8080 端口的 Java 服务，接口变化核对真实联调结果。避免全仓自动改写。中文简报结果、失败原因及未验证项，只摘关键日志。
