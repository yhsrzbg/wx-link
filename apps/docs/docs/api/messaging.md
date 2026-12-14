# 收发消息 API

`WxLinkClient` 用于轮询消息、发送文本和媒体，以及更新“正在输入”状态。

首次对话时，请用户先从微信发来一条消息。回复时把 `msg.context_token` 原样传给 `contextToken`。

## `new WxLinkClient(options)`

用登录返回的凭证创建客户端。

```ts
new WxLinkClient(options: ClientOptions)
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `baseUrl` | `string` | API 地址 |
| `token` | `string` | bot token |
| `cdnBaseUrl` | `string` | 媒体 CDN 地址，可选 |
| `botAgent` | `string` | UA 风格的上游应用标识，作为 `base_info.bot_agent` 随每个请求发送，可选（`0.2.0+`） |
| `fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |
| `logger` | `LoggerLike` | 自定义日志对象，可选 |

相关类型见[参考索引](./reference.md)。

> `botAgent` 形如 `"my-app/1.2.3 (prod)"`，会经 `sanitizeBotAgent` 清洗为合法格式；省略或非法时回退为 `"wx-link"`。

**返回值**

- `WxLinkClient`

**字段说明**

- `token` 取自登录结果 `LoginResult.botToken`
- `baseUrl` 取自登录结果 `LoginResult.baseUrl`

**示例**

```ts
const login = await loginWithQR({
  onQRCode: (url) => console.log(url),
});

const client = new WxLinkClient({
  baseUrl: login.baseUrl,
  token: login.botToken,
});
```

## `WxLinkClient.fromAccount(record, options?)`

从已保存的账号记录恢复客户端，可另外指定超时、日志等选项。

```ts
WxLinkClient.fromAccount(
  record: Pick<ClientOptions, "token" | "baseUrl" | "cdnBaseUrl">,
  options?: Omit<Partial<ClientOptions>, "token" | "baseUrl" | "cdnBaseUrl">,
): WxLinkClient
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `record.token` | `string` | 已保存的 bot token |
| `record.baseUrl` | `string` | 已保存的 API 地址 |
| `record.cdnBaseUrl` | `string` | 已保存的 CDN 地址，可选 |
| `options` | `Partial<ClientOptions>` | 其他附加选项，可选 |

**返回值**

- `WxLinkClient`

**字段说明**

- `record.token` 和 `record.baseUrl` 来自已保存的账号记录

**示例**

```ts
// savedAccount 是你的应用从数据库或状态文件中读取的账号记录
declare const savedAccount: {
  baseUrl: string;
  token: string;
  cdnBaseUrl?: string;
};

const client = WxLinkClient.fromAccount({
  baseUrl: savedAccount.baseUrl,
  token: savedAccount.token,
  cdnBaseUrl: savedAccount.cdnBaseUrl,
});
```

## `client.poll(cursor?)`

从指定游标开始长轮询，返回本批消息和下一轮的游标。

```ts
client.poll(cursor?: string): Promise<PollUpdatesResult>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `cursor` | `string` | 上一次保存的轮询游标，首次通常为空字符串 |

**返回值**

```ts
interface PollUpdatesResult extends GetUpdatesResp {
  nextCursor: string;
}
```

**字段说明**

- `cursor` 来自上一次轮询返回的 `nextCursor`
- `nextCursor` 由应用按账号保存

**示例**

```ts
// 首次运行传空字符串；恢复运行时改成上次保存的 nextCursor
let cursor = "";
const updates = await client.poll(cursor);
cursor = updates.nextCursor;

for (const msg of updates.msgs ?? []) {
  console.log(msg.from_user_id, msg.item_list);
}
```

### 消息 ID 和引用（0.3.0+）

`poll()` 和底层 `getUpdates()` 会把数字形式的 `message_id`、`msg_id` 和 `svr_id` 无损读为字符串。请按字符串存储和比较 ID，避免用 `Number()` 转换。旧数据中已经舍入的 ID 无法恢复。

消息项的 `ref_msg` 可能只有 `svr_id`，也可能带有 `message_item` 原文或 `partial_text` 局部引用信息。若需还原缺失的原文，可在当前账号和会话的历史记录中用 `svr_id` 查找对应的服务端消息 ID。

## 发送结果（0.3.0+）

`sendText` 和媒体发送方法返回以下结果。

```ts
interface SendResult {
  messageId: string;        // 客户端生成的 client_id
  serverMessageId?: string; // 服务端返回的 message_id，可能缺省
}
```

服务端返回非零 `ret` 或 `errcode`、空白响应体或无效 JSON 时，发送方法会抛出异常。分段文本和带说明的媒体会依次发送，遇错即停。重试前请核对已送达的部分，避免重复发送。`sendTextChunked` 成功时仍返回段数。

## `client.sendText(options)`

向指定用户发送一条文本消息。回复已有会话时，传入原消息的 `context_token`。

```ts
client.sendText(options: SendTextOptions): Promise<SendResult>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `toUserId` | `string` | 目标微信用户 ID |
| `text` | `string` | 文本内容 |
| `contextToken` | `string` | 会话上下文 token，可选 |

**返回值**

[`SendResult`](#发送结果-0-3-0)，包含客户端 ID 和可选的服务端 ID。

**字段说明**

- `toUserId` 取自收到的消息 `msg.from_user_id`
- `contextToken` 取自收到的消息 `msg.context_token`

**示例**

```ts
// 空字符串表示首次轮询；实际应用应传入已保存的 cursor
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  if (!msg.from_user_id) continue;

  try {
    const { messageId, serverMessageId } = await client.sendText({
      toUserId: msg.from_user_id,
      text: "hello",
      contextToken: msg.context_token,
    });
    console.log({ messageId, serverMessageId });
  } catch (error) {
    console.error("回复失败", error);
  }
}
```

## `client.sendTextChunked(toUserId, text, contextToken?, maxLength?)`

按 `maxLength` 拆分长文本，依次发送各段。

```ts
client.sendTextChunked(
  toUserId: string,
  text: string,
  contextToken?: string,
  maxLength?: number,
): Promise<number>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `toUserId` | `string` | 目标微信用户 ID |
| `text` | `string` | 长文本内容 |
| `contextToken` | `string` | 会话上下文 token，可选 |
| `maxLength` | `number` | 每条消息最大长度，默认 `4000` |

**返回值**

- `Promise<number>`，表示发送了多少条消息

**字段说明**

- `toUserId` 和 `contextToken` 的典型来源与 `sendText()` 相同

**示例**

```ts
const longText = "这里放需要自动拆分的长文本";
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  if (!msg.from_user_id) continue;
  await client.sendTextChunked(msg.from_user_id, longText, msg.context_token);
}
```

## `client.sendTyping(userId, contextToken?)`

向用户显示“正在输入”，可在等待业务处理结果时调用。

```ts
client.sendTyping(userId: string, contextToken?: string): Promise<void>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `userId` | `string` | 目标微信用户 ID |
| `contextToken` | `string` | 会话上下文 token，可选 |

**返回值**

- `Promise<void>`

**字段说明**

- 方法内部会自动先调用 `getConfig()` 获取 `typing_ticket`

**示例**

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  if (!msg.from_user_id) continue;
  await client.sendTyping(msg.from_user_id, msg.context_token);
}
```

## 发送媒体方法

传入非空说明文字时，SDK 先发送文字，再发送媒体。返回的两个 ID 都对应最后一条媒体消息。

```ts
const { messageId, serverMessageId } = await client.sendImage({
  toUserId,
  filePath: "./photo.jpg",
  contextToken,
  text: "现场照片",
});
```

### `client.sendImage(options)` / `client.sendVideo(options)` / `client.sendFile(options)`

从本地路径读取文件，按指定的媒体类型上传并发送。

```ts
client.sendImage(options: SendMediaByPathOptions): Promise<SendResult>
client.sendVideo(options: SendMediaByPathOptions): Promise<SendResult>
client.sendFile(options: SendMediaByPathOptions): Promise<SendResult>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `toUserId` | `string` | 目标微信用户 ID |
| `filePath` | `string` | 本地文件路径 |
| `text` | `string` | 可选文本 |
| `contextToken` | `string` | 会话上下文 token，可选 |

**返回值**

[`SendResult`](#发送结果-0-3-0)，包含客户端 ID 和可选的服务端 ID。

**字段说明**

- `toUserId` 和 `contextToken` 的典型来源来自入站消息

**示例**

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  if (!msg.from_user_id) continue;

  await client.sendImage({
    toUserId: msg.from_user_id,
    filePath: "./demo.jpg",
    contextToken: msg.context_token,
  });
}
```

### `client.sendMediaFromPath(options)`

根据文件扩展名选择图片、视频或文件发送接口。

```ts
client.sendMediaFromPath(options: SendMediaByPathOptions): Promise<SendResult>
```

**参数**

与 `SendMediaByPathOptions` 相同。

**返回值**

[`SendResult`](#发送结果-0-3-0)，包含客户端 ID 和可选的服务端 ID。

**字段说明**

- 类型判断来自文件名扩展名

**示例**

```ts
const updates = await client.poll("");
const msg = updates.msgs?.find((message) => message.from_user_id);

if (!msg?.from_user_id) {
  throw new Error("本轮没有可回复的入站消息");
}

await client.sendMediaFromPath({
  toUserId: msg.from_user_id,
  filePath: "./demo.mp4",
  contextToken: msg.context_token,
});
```

### `client.sendImageBuffer(options)` / `client.sendVideoBuffer(options)` / `client.sendFileBuffer(options)` / `client.sendMediaFromBuffer(options)`

直接发送内存中的 `Buffer`，无需将下载或生成的内容写入临时文件。

```ts
client.sendImageBuffer(options: SendMediaByBufferOptions): Promise<SendResult>
client.sendVideoBuffer(options: SendMediaByBufferOptions): Promise<SendResult>
client.sendFileBuffer(options: SendMediaByBufferOptions): Promise<SendResult>
client.sendMediaFromBuffer(options: SendMediaByBufferOptions): Promise<SendResult>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `toUserId` | `string` | 目标微信用户 ID |
| `buffer` | `Buffer` | 文件内容 |
| `fileName` | `string` | 文件名，可选 |
| `contentType` | `string` | MIME 类型，可选 |
| `text` | `string` | 可选文本 |
| `contextToken` | `string` | 会话上下文 token，可选 |

**返回值**

[`SendResult`](#发送结果-0-3-0)，包含客户端 ID 和可选的服务端 ID。

**字段说明**

- `sendMediaFromBuffer()` 会根据 `contentType` 或 `fileName` 推断媒体类型

**示例**

```ts
import { readFile } from "node:fs/promises";

const updates = await client.poll("");
const msg = updates.msgs?.find((message) => message.from_user_id);
const buffer = await readFile("./demo.jpg");

if (!msg?.from_user_id) {
  throw new Error("本轮没有可回复的入站消息");
}

await client.sendMediaFromBuffer({
  toUserId: msg.from_user_id,
  buffer,
  fileName: "demo.jpg",
  contextToken: msg.context_token,
});
```

### `client.sendMediaFromUrl(options)`

从 HTTP 或 HTTPS 地址下载文件，再按文件类型发送。

```ts
client.sendMediaFromUrl(options: SendMediaByUrlOptions): Promise<SendResult>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `toUserId` | `string` | 目标微信用户 ID |
| `url` | `string` | 远程文件 URL |
| `text` | `string` | 可选文本 |
| `contextToken` | `string` | 会话上下文 token，可选 |

**返回值**

[`SendResult`](#发送结果-0-3-0)，包含客户端 ID 和可选的服务端 ID。

**字段说明**

- `url` 由应用提供

**示例**

```ts
const updates = await client.poll("");
const msg = updates.msgs?.find((message) => message.from_user_id);

if (!msg?.from_user_id) {
  throw new Error("本轮没有可回复的入站消息");
}

await client.sendMediaFromUrl({
  toUserId: msg.from_user_id,
  url: "https://example.com/demo.jpg",
  contextToken: msg.context_token,
});
```

## `client.getConfig(userId, contextToken?)`

查询用户配置。需要自行发送输入状态时，可从结果中读取 `typing_ticket`。

```ts
client.getConfig(userId: string, contextToken?: string): Promise<GetConfigResp>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `userId` | `string` | 目标微信用户 ID |
| `contextToken` | `string` | 会话上下文 token，可选 |

**返回值**

```ts
interface GetConfigResp {
  ret?: number;
  errmsg?: string;
  typing_ticket?: string;
}
```

**字段说明**

- `typing_ticket` 由服务端返回

**示例**

```ts
const updates = await client.poll("");
const msg = updates.msgs?.find((message) => message.from_user_id);

if (msg?.from_user_id) {
  const config = await client.getConfig(msg.from_user_id, msg.context_token);
  console.log(config.typing_ticket);
}
```

## 相关指南

- [快速接入](../guide/quickstart.md)
- [状态与关键字段](../guide/state-and-fields.md)
- [轮询与回复](../guide/polling-and-reply.md)
- [收发媒体](../guide/media-flow.md)
