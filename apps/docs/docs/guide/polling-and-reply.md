# 轮询与回复

每次 `poll()` 返回一批消息和下一轮的游标。下面的示例从已保存的账号记录开始，分别演示如何读取消息和回复用户。

## 创建客户端

```ts
// saved 是你的应用从数据库或状态文件中读取的账号记录
declare const saved: {
  baseUrl: string;
  botToken: string;
  cursor?: string;
};

const client = WxLinkClient.fromAccount({
  baseUrl: saved.baseUrl,
  token: saved.botToken,
});
```

## 轮询消息

```ts
let cursor = saved.cursor ?? "";
const updates = await client.poll(cursor);
cursor = updates.nextCursor;

for (const msg of updates.msgs ?? []) {
  console.log(msg.from_user_id, msg.item_list);
}
```

处理完这一批消息后，按账号保存 `nextCursor`。示例中的 `msg` 指 `updates.msgs` 数组里的单条消息。

## 回复时用到的字段

| 消息字段 | 用法 |
| --- | --- |
| `msg.from_user_id` | 作为回复的 `toUserId` |
| `msg.context_token` | 原样传给 `contextToken`，沿用当前会话 |
| `msg.item_list` | 逐项读取文本、图片、语音、文件或视频 |

## 读取文本和语音转写

`item_list` 中每一项的 `type` 决定具体内容字段。文本消息使用 `text_item.text`，语音消息使用 `voice_item`：

```ts
const updates = await client.poll(cursor);

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    if (item.type === MessageItemType.TEXT) {
      console.log(item.text_item?.text);
    }

    if (item.type === MessageItemType.VOICE) {
      const transcript = item.voice_item?.text?.trim();
      const displayText = transcript ? `[语音] ${transcript}` : "[语音]";
      console.log(displayText);
    }
  }
}
```

`voice_item.text` 是服务端提供的可选转写。即使音频可以下载，也可能没有转写。SDK 不执行语音识别，缺少文本时可用 `voice_item.media` 下载并解密音频，再交给自己的语音识别服务。

## 回复文本

```ts
const updates = await client.poll(cursor);

for (const msg of updates.msgs ?? []) {
  if (!msg.from_user_id) continue;

  await client.sendText({
    toUserId: msg.from_user_id,
    text: "hello",
    contextToken: msg.context_token,
  });
}
```

## 显示“正在输入”

```ts
const updates = await client.poll(cursor);

for (const msg of updates.msgs ?? []) {
  if (!msg.from_user_id) continue;
  await client.sendTyping(msg.from_user_id, msg.context_token);
}
```

`client.sendTyping()` 会先调用 `getConfig()` 获取 `typing_ticket`。

## 发送长文本

```ts
const longText = "这里放需要自动拆分的长文本";
const updates = await client.poll(cursor);

for (const msg of updates.msgs ?? []) {
  if (!msg.from_user_id) continue;

  await client.sendTextChunked(
    msg.from_user_id,
    longText,
    msg.context_token,
  );
}
```

`sendTextChunked()` 按顺序发送各段，成功后返回发送段数。中途出错时，已发送的部分可能已经送达。

## 首次联系用户

首次对话通常还没有 `contextToken`。可先提示用户从微信发一条消息，再用收到的上下文回复。缺少上下文时，主动发送不保证成功。

- [收发消息 API](../api/messaging.md)
- [底层协议 API](../api/protocol.md)
- [收发媒体](./media-flow.md)
