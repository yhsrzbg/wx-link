import { defineConfig } from "vitepress";

const base = process.env.GITHUB_ACTIONS ? "/wx-link/" : "/";
const llmsTxtUrl = `${base}llms.txt`;

export default defineConfig({
  base,
  lang: "zh-CN",
  title: "wx-link",
  description: "微信 iLink 机器人开发指南，介绍扫码登录、消息轮询、文本回复和媒体收发。",
  head: [
    ["link", { rel: "alternate", type: "text/markdown", href: llmsTxtUrl, title: "wx-link LLM context" }],
    ["link", { rel: "llms-txt", href: llmsTxtUrl }],
  ],
  cleanUrls: true,
  lastUpdated: true,
  themeConfig: {
    nav: [
      { text: "首页", link: "/" },
      { text: "接入指南", link: "/guide/" },
      { text: "API 参考", link: "/api/" },
      { text: "更新日志", link: "/changelog" },
    ],
    sidebar: {
      "/guide/": [
        {
          text: "接入指南",
          items: [
            { text: "总览", link: "/guide/" },
            { text: "快速接入", link: "/guide/quickstart" },
            { text: "状态与关键字段", link: "/guide/state-and-fields" },
            { text: "登录流程", link: "/guide/login-flow" },
            { text: "轮询与回复", link: "/guide/polling-and-reply" },
            { text: "收发媒体", link: "/guide/media-flow" },
          ],
        },
      ],
      "/api/": [
        {
          text: "API 参考",
          items: [
            { text: "首页", link: "/api/" },
            { text: "登录 API", link: "/api/login" },
            { text: "收发消息 API", link: "/api/messaging" },
            { text: "媒体 API", link: "/api/media" },
            { text: "底层协议 API", link: "/api/protocol" },
            { text: "参考索引", link: "/api/reference" },
          ],
        },
      ],
      "/changelog": [
        {
          text: "更新日志",
          items: [{ text: "版本变更", link: "/changelog" }],
        },
      ],
    },
    editLink: {
      pattern: "https://github.com/yhsrzbg/wx-link/edit/main/apps/docs/docs/:path",
      text: "在代码仓库中查看此页",
    },
    footer: {
      message: "wx-link 文档站由 VitePress 构建",
      copyright: "Copyright © wx-link contributors",
    },
  },
});
