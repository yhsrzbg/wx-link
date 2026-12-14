# wx-link

用 TypeScript 接入微信 iLink 机器人，支持扫码登录、长轮询、文本与媒体收发。账号凭证、轮询游标和聊天记录由应用保存。

[在线文档](https://yhsrzbg.github.io/wx-link/) · [快速接入](https://yhsrzbg.github.io/wx-link/guide/quickstart) · [npm](https://www.npmjs.com/package/wx-link)

## 在应用中安装

```bash
npm install wx-link
```

## 仓库结构

- [packages/wx-link](./packages/wx-link) — SDK 源码、使用示例和测试。仅此目录发布至 npm。
- [apps/docs](./apps/docs) — VitePress 文档。
- [apps/web-demo](./apps/web-demo) — 本地扫码、收发消息的 Web 示例。

## 本地开发

使用 Node.js 22 或更高版本，在仓库根目录执行以下命令。

```bash
npm ci               # 安装全部工作区依赖
npm run build        # 构建 SDK
npm test             # 构建并运行 SDK 回归测试
npm run demo         # 构建本地 SDK 并启动 Web 示例
npm run docs:dev     # 启动文档站
npm run docs:build   # 构建静态文档
```

示例默认监听 http://127.0.0.1:3180 。账号和聊天数据保存在 `apps/web-demo/.state/`，请勿提交。修改 SDK 后重新运行 `npm run demo`。

## 发布

推送到 `main` 后自动部署文档。发布 SDK 时同步更新 SDK 版本、默认渠道版本、示例的依赖范围和根锁文件。手动运行 **Publish to npm** 或发布 GitHub Release 即可通过 OIDC 发布。

wx-link 基于微信 iLink 私有协议开发，属于第三方 SDK。
