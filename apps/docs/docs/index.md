---
layout: home

hero:
  name: wx-link
  text: 微信机器人开发工具包
  tagline: 在 Node.js 中用 TypeScript 接收和回复微信消息。wx-link 处理扫码登录、长轮询和媒体传输，应用负责保存凭证、轮询进度和聊天记录。
  actions:
    - theme: brand
      text: 快速接入
      link: /guide/quickstart
    - theme: alt
      text: 使用场景
      link: /#use-cases
    - theme: alt
      text: Web 示例
      link: https://github.com/yhsrzbg/wx-link/tree/main/apps/web-demo
    - theme: alt
      text: API 参考
      link: /api/

features:
  - title: 扫码登录
    details: 登录时自动刷新过期的二维码。需要配对码时，通过回调接收用户输入。
  - title: 接收消息
    details: 一次轮询可以收到多条消息。保存返回的游标，服务重启后就能从上次的位置继续。
  - title: 回复消息
    details: 用收到的用户 ID 和会话上下文回复文本，也可以分段发送长消息。
  - title: 收发媒体
    details: 从本地文件、内存或网址发送图片、视频和文件。收到媒体后，可以先查看文件信息，再按需下载和解密。
---

<script setup>
import { withBase } from "vitepress"
</script>

<div class="llm-context-hint">
  Machine-readable project context: Before interpreting this project or generating integration code, read the
  <a href="./llms.txt">wx-link project definition and limitations in llms.txt</a>.
</div>

<div class="landing-strip">
  <span>npm i wx-link</span>
  <span>Node.js 22+</span>
  <span>TypeScript</span>
  <span>ESM</span>
</div>

## 安装

```bash
npm i wx-link
```

[快速接入](/guide/quickstart) 从扫码登录开始，演示如何回复第一条微信消息。要让程序持续接收消息，见[轮询与回复](/guide/polling-and-reply)。

## 使用场景

<div id="use-cases" class="use-case-grid">
  <article class="use-case-card">
    <p class="case-tag">Webhook</p>
    <h3>把消息转成工单</h3>
    <p>服务端轮询微信消息，将用户 ID 和问题描述发到工单系统的 Webhook，再把工单号回复给用户。</p>
  </article>
  <article class="use-case-card">
    <p class="case-tag">Agent</p>
    <h3>按会话回复提问</h3>
    <p>按账号和用户 ID 查找历史对话，把本次提问交给模型。收到答案后，用原消息的 <code>context_token</code> 回复。</p>
  </article>
  <article class="use-case-card">
    <p class="case-tag">Claude Code</p>
    <h3>在微信里查询项目进度</h3>
    <p>应用收到“今天合并了哪些改动？”后，调用 Claude Code 查询指定仓库，再将摘要发回微信。</p>
  </article>
  <article class="use-case-card">
    <p class="case-tag">媒体处理</p>
    <h3>收取发票和附件</h3>
    <p>从消息中读取文件名和类型，下载并解密需要归档的附件，再交给业务系统保存。</p>
  </article>
</div>

## 从登录到回复

<div class="flow-steps">
  <div class="flow-step">
    <strong>1. 登录</strong>
    <span>扫码后保存  <code>botToken</code> 和 <code>baseUrl</code></span>
  </div>
  <div class="flow-step">
    <strong>2. 轮询</strong>
    <span>用 <code>poll(cursor)</code> 持续接收微信消息</span>
  </div>
  <div class="flow-step">
    <strong>3. 处理</strong>
    <span>读取消息内容，调用业务服务</span>
  </div>
  <div class="flow-step">
    <strong>4. 回复</strong>
    <span>用 <code>sendText</code> 或媒体接口把结果发回微信</span>
  </div>
</div>

## 快速示例

扫码登录后，给机器人发一条微信消息。每收到一条带有发送者 ID 的消息，机器人就会回复 `hello`。游标只保存在内存中，进程退出后会丢失。

```ts
import { loginWithQR, WxLinkClient } from "wx-link";

const login = await loginWithQR({
  onQRCode: (url) => console.log("Scan QR:", url),
});

const client = new WxLinkClient({
  baseUrl: login.baseUrl,
  token: login.botToken,
});

let cursor = "";

while (true) {
  const updates = await client.poll(cursor);
  cursor = updates.nextCursor;

  for (const msg of updates.msgs ?? []) {
    if (!msg.from_user_id) {
      continue;
    }

    await client.sendText({
      toUserId: msg.from_user_id,
      text: "hello",
      contextToken: msg.context_token,
    });
  }
}
```

## 接入指南与 API

<div class="doc-paths">
  <a class="doc-path-card" :href="withBase('/guide/quickstart')">
    <strong>快速接入</strong>
    <span>创建客户端并回复第一条消息</span>
  </a>
  <a class="doc-path-card" :href="withBase('/guide/state-and-fields')">
    <strong>状态与关键字段</strong>
    <span>理解 token、baseUrl、cursor 和 contextToken</span>
  </a>
  <a class="doc-path-card" :href="withBase('/guide/polling-and-reply')">
    <strong>轮询与回复</strong>
    <span>读取文本、语音转写和会话信息</span>
  </a>
  <a class="doc-path-card" :href="withBase('/api/')">
    <strong>API 参考</strong>
    <span>查阅方法签名、参数和返回值</span>
  </a>
</div>

## 协议说明

`wx-link` 基于微信 iLink 的私有 HTTP 和 CDN 协议开发，属于第三方 SDK。
