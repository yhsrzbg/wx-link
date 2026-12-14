# 快速接入

使用 Node.js 22 或更高版本。下面的示例用微信扫码登录，轮询一次消息，并向发送者回复 `hello`。

## 安装

```bash
npm i wx-link
```

## 1. 扫码登录

```ts
import { loginWithQR } from "wx-link";

const login = await loginWithQR({
  onQRCode: (url) => console.log("Scan QR:", url),
  onStatusChange: (status) => console.log("Status:", status),
});
```

登录成功后，按账号保存 `login.botToken`、`login.baseUrl`、`login.accountId` 和 `login.userId`。下次启动时可以直接读取这些字段。

## 2. 创建客户端

```ts
import { WxLinkClient } from "wx-link";

const client = new WxLinkClient({
  baseUrl: login.baseUrl,
  token: login.botToken,
});
```

已有账号记录时，改用 `fromAccount()` 创建客户端。

```ts
// saved 是你的应用从数据库或状态文件中读取的账号记录
declare const saved: {
  baseUrl: string;
  botToken: string;
};

const client = WxLinkClient.fromAccount({
  baseUrl: saved.baseUrl,
  token: saved.botToken,
});
```

## 3. 轮询消息

```ts
// 首次登录可以从空游标开始；恢复运行时应读取上次保存的游标
let cursor = "";

const updates = await client.poll(cursor);
cursor = updates.nextCursor;
```

每轮处理完消息后，保存 `updates.nextCursor`。下次轮询或服务重启时，把它作为 `cursor` 传给 `poll()`。

## 4. 回复消息

首次测试时，先从微信给机器人发一条消息。回复时用 `msg.from_user_id` 指定收件人，并将 `msg.context_token` 原样传给 `contextToken`。

```ts
// msg 是本次 poll() 返回的 updates.msgs 中的一条消息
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
```

## 持续收发消息

将第 3、4 步放进循环即可持续接收和回复消息。示例只在内存中更新游标，聊天记录、用户映射和会话上下文由应用按需保存。

- [状态与关键字段](./state-and-fields.md)
- [轮询与回复](./polling-and-reply.md)
- [收发消息 API](../api/messaging.md)
- [让 LLM 使用 wx-link](./index.md#让-llm-使用-wx-link)
