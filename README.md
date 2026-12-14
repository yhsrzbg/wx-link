# wx-link

`wx-link` 是一个基于 TypeScript 的 iLink stateless core SDK，聚焦扫码登录、消息轮询、文本/媒体发送，以及入站媒体解析、下载和解密。

它只负责协议调用，不负责保存业务状态。`token`、`baseUrl`、`cursor`、会话和聊天记录都需要由你的应用自己保存。

通过微信的 ClawBot 实现微信自定义机器人的接入能力。

## 0.3.0 升级说明

- Node.js 22+ 下，轮询和发送响应中的 `message_id`、`msg_id`、`svr_id` 均按字符串读取。原来使用数字类型的 `message_id` 请改用字符串存储和比较，避免丢失精度。历史记录中已舍入的 ID 无法恢复。
- `sendText` 和媒体发送方法仍用 `messageId` 返回客户端 ID，新增可选的 `serverMessageId`。带说明文字的媒体返回最后一条媒体消息的两个 ID。`sendTextChunked` 仍返回发送段数。
- 底层 `sendMessage` 返回 `SendMessageResp`。非零 `ret` 或 `errcode`、空白响应和无效 JSON 都会抛错。分段或多条发送遇错会停止，之前成功的消息可能已经送达。
- 引用消息 `ref_msg` 可包含 `svr_id` 和局部引用信息 `partial_text`。若没有 `message_item`，应用可按账号和会话从自己的消息记录中查找原文。

## 安装

```bash
npm i wx-link
```

## 文档

[在线文档](https://yhsrzbg.github.io/wx-link-doc/)

## Quick Start

```ts
import { loginWithQR, WxLinkClient } from "wx-link";

const login = await loginWithQR({
  onQRCode: (url) => console.log("Scan QR:", url),
  // 可选：服务端要求配对码时回调，返回用户在手机微信上看到的数字
  onVerifyCode: async ({ retry }) => {
    console.log(retry ? "配对码不匹配，请重新输入" : "请输入手机微信显示的数字");
    return await readLineFromSomewhere();
  },
});

const client = new WxLinkClient({
  baseUrl: login.baseUrl,
  token: login.botToken,
  // 可选：UA 风格的上游应用标识，作为 base_info.bot_agent 随每个请求发送
  botAgent: "my-app/1.2.3 (prod)",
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

## 重要限制

1. 这套能力依赖 iLink 私有 HTTP / CDN 协议，不是微信官方公开 SDK。
2. `toUserId` 需要业务方自己掌握。
3. `contextToken` 在“回复已有会话”时最稳妥；没有它时是否允许首次主动发消息，要以实际环境验证为准。
4. 收到的图片或文件通常是 CDN 密文，浏览器不能直接显示，通常需要先走 SDK 下载并解密。
5. token、cursor、会话和聊天记录需要由业务方自己管理，生产环境建议放到数据库、KMS 或密钥托管方案里。
