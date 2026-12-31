<div align="center">
  <img src="banner.svg" width="360" alt="Tastien Web" />

  <h1>塔斯汀一体化运营平台</h1>

  <p>探索人与 AI Agent 协作开发企业级应用的新范式</p>

  <p>
    <a href="../AGENTS.md"><img src="https://img.shields.io/badge/AGENTS.md-E10600?style=flat&logo=markdown&logoColor=white" alt="AGENTS.md" /></a>
    <a href="workflows/verify.yml"><img src="https://github.com/oljc/tastien-web/actions/workflows/verify.yml/badge.svg" alt="CI Checks" /></a>
    <a href="../LICENSE"><img src="https://img.shields.io/badge/License-MIT-23C343?style=flat&logo=opensourceinitiative&logoColor=FAFAFA&labelColor=18181B" alt="MIT License" /></a>
    <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-23C343?style=flat&logo=git&logoColor=FAFAFA&labelColor=18181B" alt="PRs Welcome" /></a>
    <a href="https://github.com/oljc/tastien-web/commits"><img src="https://img.shields.io/github/last-commit/oljc/tastien-web?style=flat&label=Last%20commit&logo=github&logoColor=FAFAFA&labelColor=18181B&color=3F3F46" alt="Last Commit" /></a>
  </p>

  <p>
    <a href="https://react.dev"><img src="https://img.shields.io/github/package-json/dependency-version/oljc/tastien-web/react?style=flat&label=React&logo=react&logoColor=61DAFB&labelColor=18181B&color=61DAFB" alt="React" /></a>
    <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/github/package-json/dependency-version/oljc/tastien-web/dev/typescript?style=flat&label=TypeScript&logo=typescript&logoColor=3178C6&labelColor=18181B&color=3178C6" alt="TypeScript" /></a>
    <a href="https://vite.dev"><img src="https://img.shields.io/github/package-json/dependency-version/oljc/tastien-web/dev/vite?style=flat&label=Vite&logo=vite&logoColor=646CFF&labelColor=18181B&color=646CFF" alt="Vite" /></a>
    <a href="https://ant.design"><img src="https://img.shields.io/github/package-json/dependency-version/oljc/tastien-web/antd?style=flat&label=Ant%20Design&logo=antdesign&logoColor=1677FF&labelColor=18181B&color=1677FF" alt="Ant Design" /></a>
    <a href="https://tanstack.com/query"><img src="https://img.shields.io/badge/TanStack%20Query-FF4154?style=flat&logo=reactquery&logoColor=white" alt="TanStack Query" /></a>
    <a href="https://zustand.docs.pmnd.rs"><img src="https://img.shields.io/badge/Zustand-443E38?style=flat" alt="Zustand" /></a>
    <a href="https://zod.dev"><img src="https://img.shields.io/badge/Zod-408AFF?style=flat&logo=zod&logoColor=white" alt="Zod" /></a>
    <a href="https://motion.dev"><img src="https://img.shields.io/badge/Motion-18181B?style=flat&logo=motion&logoColor=FFF312" alt="Motion" /></a>
    <a href="https://tiptap.dev"><img src="https://img.shields.io/badge/Tiptap-18181B?style=flat&logo=tiptap&logoColor=white" alt="Tiptap" /></a>
    <a href="https://visactor.io/vchart"><img src="https://img.shields.io/badge/VChart-165DFF?style=flat" alt="VChart" /></a>
    <a href="https://biomejs.dev"><img src="https://img.shields.io/badge/Biome-60A5FA?style=flat&logo=biome&logoColor=white" alt="Biome" /></a>
    <a href="https://pnpm.io"><img src="https://img.shields.io/badge/pnpm-F69220?style=flat&logo=pnpm&logoColor=white" alt="pnpm" /></a>
  </p>
</div>

---

## 关于项目

**塔斯汀一体化运营平台** 是一个面向企业数字化建设的开源实践项目，旨在探索人与 AI Agent 协作开发企业级应用的新范式。

项目以一体化运营平台为载体，将 AI 协同研发融入产品设计、技术架构与工程交付的全过程，持续探索高质量软件系统的构建方式与演进机制。

## AI 协同研发

产品在迭代，参与开发的人和 Agent 也在变。我们把设计决策写进规范，把常用交互做成共享组件，让新成员和新会话都能沿用同一套设计语言。

```mermaid
flowchart TB
    A["团队 · 目标与验收标准"] --> C(["AI Agent · 交互设计与实现"])
    B["仓库 · 设计规范与组件"] --> C
    C --> D["自动化 · 代码检查与构建"]
    D --> E["团队 · 体验验收与评审"]
    E -->|沉淀设计决策| B
    classDef neutral fill:#F6F8FA,stroke:#8C959F,color:#24292F
    class A,B,D,E neutral
    style C fill:#E10600,stroke:#E10600,color:#FFFFFF
```

- **共享设计决策**　[AGENTS.md](../AGENTS.md) 引导 Agent 按任务查阅[界面规范](../rules/ui.mdc)和[专项 Skills](../.agents/skills/)，优先复用[现有组件](../src/components/)。
- **自动验证改动**　[提交检查](../lefthook.yml)提前发现代码问题，[持续集成](workflows/verify.yml)再验证代码规范、类型和生产构建。评审者把注意力留给操作路径和使用体验。
- **前后端独立演进**　前端基于[已采用的接口类型](../src/types/openapi.d.ts)独立构建。升级时，通过[生成脚本](../scripts/api-types.mjs)比对指定快照，团队再联调受影响的交互。

## 快速开始

### AI 安装

```text
请克隆 https://github.com/oljc/tastien-web，阅读 AGENTS.md，按项目锁定的版本安装依赖并启动前端。
请返回访问地址，分别说明页面能否打开、后端是否可用。保留已有配置，不升级依赖。
```

### 手动安装

准备 Node.js ≥ 22.12 和 Corepack，在终端运行以下命令。

```bash
git clone https://github.com/oljc/tastien-web.git
cd tastien-web
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

打开 [localhost:5176](http://localhost:5176)。登录和业务操作需要 Tastien Server。前端固定使用 5176 端口，默认将 API 请求代理至本机 8080 端口。后端端口不同时，可用 `VITE_API_PORT=8081 corepack pnpm dev` 启动。

## 参与共建

与开发者和 AI Agent 一起，探索项目建设的更多可能。

[问题反馈](https://github.com/oljc/tastien-web/issues) · [代码贡献](https://github.com/oljc/tastien-web/pulls) · [贡献指南](CONTRIBUTING.md) · [AI 协作规范](../AGENTS.md)

## 开源许可

本项目基于 [MIT License](../LICENSE) 开源。

> [!CAUTION]
> 本项目仅用于技术研究、学习交流与开源实践。
> 相关品牌名称、商标及视觉资产的权利归相应权利人所有，MIT License 不包含对第三方品牌资产的授权。

---
