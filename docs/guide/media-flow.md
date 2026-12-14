# 收发媒体

## 发送图片、视频和文件

`WxLinkClient` 支持本地路径、内存中的 `Buffer` 和远程 URL。以下示例从 `client.poll()` 返回的消息中读取收件人和会话上下文。

```ts
// 这里用空字符串表示首次轮询；实际应用应传入已保存的 cursor
const updates = await client.poll("");
const msg = updates.msgs?.find((message) => message.from_user_id);

if (!msg?.from_user_id) {
  throw new Error("本轮没有可回复的入站消息");
}

const toUserId = msg.from_user_id;
const contextToken = msg.context_token;
```

### 按路径发送

```ts
await client.sendImage({
  toUserId,
  filePath: "./demo.jpg",
  contextToken,
});
```

### 按 Buffer 发送

```ts
import { readFile } from "node:fs/promises";

const buffer = await readFile("./demo.jpg");

await client.sendImageBuffer({
  toUserId,
  buffer,
  fileName: "demo.jpg",
  contextToken,
});
```

### 按 URL 发送

```ts
await client.sendMediaFromUrl({
  toUserId,
  url: "https://example.com/demo.jpg",
  contextToken,
});
```

## 上传时生成的字段

- `filekey`
  上传前生成的临时文件标识
- `aeskey`
  上传时生成的 AES 密钥
- `downloadEncryptedQueryParam`
  CDN 上传成功后返回，用于后续消息里的下载参数

这些参数通常只在本次上传和发送时使用。

## 接收媒体

一条消息可能包含多个附件。遍历 `msg.item_list`，逐项调用 `resolveInboundMedia()` 解析图片、语音、文件或视频。

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    const media = client.resolveInboundMedia(item);
    console.log(media);
  }
}
```

### 只解析，不下载

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    const media = client.resolveInboundMedia(item);
    if (media) {
      console.log(media.type, media.url);
    }
  }
}
```

只需显示附件列表时，读取 URL、媒体类型和文件名即可，无需下载文件。

### 下载并解密

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    const downloaded = await client.downloadInboundMedia(item);
    if (downloaded) {
      console.log(downloaded.contentType, downloaded.buffer.length);
    }
  }
}
```

需要保存或处理文件时，使用下载后得到的明文数据。

### 语音消息

语音消息的 `MessageItem.type` 是 `MessageItemType.VOICE`，内容位于 `voice_item`：

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  const voiceItem = msg.item_list?.find(
    (item) => item.type === MessageItemType.VOICE,
  );

  if (voiceItem) {
    const transcript = voiceItem.voice_item?.text;
    const downloaded = await client.downloadInboundMedia(voiceItem);

    console.log(transcript);
    console.log(downloaded?.contentType, downloaded?.buffer.length);
  }
}
```

`voice_item` 常见字段：

| 字段 | 说明 |
| --- | --- |
| `media` | 语音文件的 CDN 引用和解密信息 |
| `encode_type` | 服务端返回的音频编码类型 |
| `bits_per_sample` | 音频位深 |
| `sample_rate` | 采样率，单位 Hz |
| `playtime` | 播放时长，单位毫秒 |
| `text` | 可选的服务端语音转写结果 |

`voice_item.text` 随消息返回，下载和解密不会补上缺失的转写。需要文字时，可将解密后的音频交给语音识别服务。

## 下载地址为什么不能直接预览

CDN 上的文件可能经过加密。SDK 可以用 `encrypt_query_param` 构造下载地址，再用 `aes_key` 解密文件。预览时应使用解密后的内容。

## 何时直接调用媒体函数

一般收发使用 `WxLinkClient` 即可。需要单独上传到 CDN、复用已解析的下载信息或自行解密时，可直接调用对应的媒体函数。

- [媒体 API](../api/media.md)
- [状态与关键字段](./state-and-fields.md)
