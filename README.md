# Tastien Web

塔斯汀一体化运营平台的前端，使用 React、Vite、TypeScript。安装、类型检查和构建只依赖本仓库，不需要检出后端。

## 本地开发

首次用 Homebrew 安装 Node.js 和 [Corepack](https://formulae.brew.sh/formula/corepack)。Corepack 按 [package.json](package.json) 的 `packageManager` 使用项目指定的 pnpm 版本。

```sh
brew install node corepack
export PATH="$(brew --prefix)/bin:$PATH"
corepack pnpm install --frozen-lockfile
```

日常在前端目录启动。如果当前终端也加载了其他 Node 版本管理器，先执行上面的 `export PATH`，让 Homebrew 的 Node 和 Corepack 优先。

```sh
corepack pnpm dev
```

打开 `http://localhost:5176`。Vite 在 5176 被占用时会提示错误，保持浏览器来源与[后端本地配置](../tastien-server/README.md#日常启动)一致。API 默认代理到本机 8080。后端使用其他端口时可运行 `VITE_API_PORT=8081 corepack pnpm dev`。

## 验证与贡献

```sh
pnpm check
pnpm typecheck
pnpm build
```

页面从 `src/features/` 进入，HTTP 调用从 `src/api/` 进入。接口开发使用本仓库的 [生成类型](src/types/openapi.d.ts)，不需要读取后端源码。只有明确升级到另一份 OpenAPI 快照时才运行 `pnpm api:types <快照路径>`；用 `pnpm api:types <快照路径> --check` 检查一致性。工程边界、按改动选择检查项及 Skills 入口见 [AGENTS.md](AGENTS.md)。提交前说明已验证和未验证的范围。
