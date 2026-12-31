# 参与贡献

欢迎[报告问题](https://github.com/oljc/tastien-web/issues/new/choose)或[提交 Pull Request](https://github.com/oljc/tastien-web/compare)。第一次参与可以从[页面清单](../src/app/platform-pages.json)找一个熟悉的功能，沿着[路由注册表](../src/app/modules.ts)找到对应组件。界面改动请附上截图和复现步骤，注明使用的角色。

<details>
<summary>提交前检查与 OpenAPI 类型更新</summary>

```sh
corepack pnpm check
corepack pnpm build
```

日常开发直接使用仓库内的[生成类型](../src/types/openapi.d.ts)。仅在明确升级契约时，使用后端交付的指定版本快照。以下示例假设快照保存在 `/tmp/openapi.json`。

```sh
corepack pnpm api:types /tmp/openapi.json
corepack pnpm api:types /tmp/openapi.json --check
```

核对文件头的版本和 SHA-256，检查受影响的请求调用，连同类型一起提交。不要手改生成文件。快照比对通过后，仍需单独验证真实接口。

</details>

## 反馈与审查

先查已有 Issue。用虚构门店与测试身份复现，附上浏览器版本、页面路径和脱敏截图。请围绕行为与证据讨论，尊重不同经验的参与者。不要公开漏洞细节、登录凭据、真实成员资料或整份配置。漏洞请按[安全报告指南](SECURITY.md)私下反馈。

每次 PR 聚焦一个行为。注明验证命令和未覆盖的场景，涉及授权时同时覆盖允许与拒绝路径。使用 Agent 时请遵循 [AGENTS.md](../AGENTS.md)。

## 检查与协作

[CI](workflows/verify.yml) 验证 PR、合并队列、main 推送和手动运行。新 PR 提交取消同一 PR 的旧运行。纯说明文档 PR 保留检查结果并跳过应用构建。前端执行冻结安装、Biome、类型检查和生产构建。标签构建还要求 pnpm audit 无高危及以上发现。

手动运行 CI 时可选 `check_api`。先将仓库变量 `API_REPOSITORY` 设置为公开后端的 `owner/repo`。任务按类型文件头下载对应的 api-v 快照，先核对 SHA-256 再重新生成比对。私有仓库使用上面的本地命令，无需配置跨仓库令牌。仅在处理可信快照时按需运行固定版本的生成器，首次执行需要访问 npm。

仓库内 PR 初次打开时，根据 `feat:`、`fix:`、`docs:` 标题前缀添加标签，支持括号内的范围。Fork PR 和改名后的标签由评审者核对。请在合并前写清兼容性、迁移步骤与验证范围，标签决定[发布说明分组](release.yml)。

## 发布与验证

1. 确认 main 检查通过，完成兼容性与授权审查。从 main 已包含的提交新建并推送受保护的稳定标签 `vX.Y.Z`。版本必须与 `package.json` 的 `version` 一致。应用包包含 dist 和许可证。
2. [Release](workflows/release.yml) 复用 CI，跳过依赖缓存，在独立作业中按产物 ID 下载和复验，自动生成说明并发布。应用附 CycloneDX 依赖清单。Actions 中转文件保留 7 天，正式文件从 Release 下载。不要移动已发布标签。失败时先核对运行日志和残留草稿，在 Actions 中重跑失败的发布。移动或删除标签不会重新发布。已发布版本的修复使用新版本。
3. 下载同一版本的全部附件后运行 `shasum -a 256 -c SHA256SUMS`。启用来源证明时，先运行 `gh attestation verify SHA256SUMS --repo OWNER/REPO` 并核对来源仓库、工作流和标签。校验和单独使用只能发现内容变化。

## 维护者首次配置

- 将 Actions 默认权限设为只读，允许工作流声明所需的作业权限，要求外部 Action 固定完整提交 SHA。PR 构建不需要密钥。仅发布作业需要写内容及签发证明的权限。启用 Issues 并保留 bug、enhancement、documentation、dependencies 标签。
- 开启依赖图、Dependabot 告警和安全更新。公开仓库运行依赖差异审查，私有仓库需有 GitHub Code Security 或相应高级安全授权，并设置仓库变量 `DEPENDENCY_REVIEW=true`。审查阻断新增高危及以上漏洞。维护 pnpm 版本时一并提交 package.json 和 pnpm-lock.yaml，在根目录执行冻结安装并运行 `pnpm peers check`。
- 为 main 设置 Ruleset，要求 PR、评审核准、解决讨论、禁止强推和删除。首次运行后选择 GitHub Actions 的 `verify` 和已启用的 `dependencies` 为必需检查。启用合并队列时验证 merge_group 结果。
- 为 `v*` 配置生效的标签 Ruleset，限制创建者为发布维护者，另设禁止更新与删除的规则。无保护时发布会失败。公开仓库默认生成来源证明，私有仓库需 Enterprise Cloud 并设置 `ATTESTATIONS=true`。可按可用性开启不可变发布、私密漏洞报告、密钥扫描及推送保护。

## For contributors

Include the affected role, store scope, expected behavior and checks run. Redact personal data and credentials. Keep vulnerability details out of public issues.
