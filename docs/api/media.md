# 媒体 API

直接发送附件可用 [WxLinkClient 的媒体发送方法](./messaging.md#发送媒体方法)。以下函数适用于单独上传文件、解析附件或解密下载内容。

## `downloadRemoteMedia(params)`

将远程文件下载到内存，供后续处理或上传。

```ts
downloadRemoteMedia(params: {
  url: string;
  fetchImpl?: typeof fetch;
}): Promise<{ buffer: Buffer; contentType: string | null; fileName: string }>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `url` | `string` | 远程文件地址 |
| `fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |

**返回值**

```ts
{
  buffer: Buffer;
  contentType: string | null;
  fileName: string;
}
```

**字段说明**

- `fileName` 是 SDK 根据响应头或 URL 推断出的临时文件名

**示例**

```ts
const remote = await downloadRemoteMedia({ url: "https://example.com/demo.jpg" });
```

## 上传函数

上传示例共用请求上下文 `ctx` 和收件人 ID `toUserId`。

```ts
const ctx = createApiContext({
  baseUrl: process.env.WX_LINK_BASE_URL!,
  token: process.env.WX_LINK_BOT_TOKEN!,
});

const updates = await getUpdates(ctx, { get_updates_buf: "" });
const msg = updates.msgs?.find((message) => message.from_user_id);

if (!msg?.from_user_id) {
  throw new Error("尚未收到可回复的入站消息");
}

const toUserId = msg.from_user_id;
```

### `uploadImageToWeixin(params)` / `uploadVideoToWeixin(params)` / `uploadFileToWeixin(params)`

读取本地文件并上传，返回构造媒体消息所需的文件信息。

```ts
uploadImageToWeixin(params): Promise<UploadedFileInfo>
uploadVideoToWeixin(params): Promise<UploadedFileInfo>
uploadFileToWeixin(params): Promise<UploadedFileInfo>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `ctx` | `ApiContext` | API 上下文 |
| `filePath` | `string` | 本地文件路径 |
| `toUserId` | `string` | 目标微信用户 ID |
| `cdnBaseUrl` | `string` | CDN 地址，可选 |

**返回值**

```ts
interface UploadedFileInfo {
  filekey: string;
  downloadEncryptedQueryParam: string;
  aeskey: string;
  aesKeyBase64: string;
  fileSize: number;
  fileSizeCiphertext: number;
}
```

**字段说明**

- `filekey` 和 `aeskey` 是上传前生成的临时字段
- `downloadEncryptedQueryParam` 来自 CDN 上传成功响应

**示例**

```ts
const uploaded = await uploadImageToWeixin({
  ctx,
  filePath: "./demo.jpg",
  toUserId,
});
```

### `uploadImageBufferToWeixin(params)` / `uploadVideoBufferToWeixin(params)` / `uploadFileBufferToWeixin(params)`

上传内存中的 `Buffer`，返回构造媒体消息所需的文件信息。

```ts
uploadImageBufferToWeixin(params): Promise<UploadedFileInfo>
uploadVideoBufferToWeixin(params): Promise<UploadedFileInfo>
uploadFileBufferToWeixin(params): Promise<UploadedFileInfo>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `ctx` | `ApiContext` | API 上下文 |
| `buffer` | `Buffer` | 文件内容 |
| `toUserId` | `string` | 目标微信用户 ID |
| `cdnBaseUrl` | `string` | CDN 地址，可选 |

**返回值**

与 `UploadedFileInfo` 相同。

**字段说明**

- 各返回字段来源与路径上传版本相同

**示例**

```ts
import { readFile } from "node:fs/promises";

const buffer = await readFile("./demo.jpg");

const uploaded = await uploadImageBufferToWeixin({
  ctx,
  buffer,
  toUserId,
});
```

### `uploadBufferToCdn(params)`

将明文 `Buffer` 加密后上传到 CDN。

```ts
uploadBufferToCdn(params: {
  buffer: Buffer;
  uploadFullUrl?: string;
  uploadParam?: string;
  filekey: string;
  cdnBaseUrl?: string;
  aesKey: Buffer;
  fetchImpl?: typeof fetch;
}): Promise<{ downloadParam: string }>
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `buffer` | `Buffer` | 明文内容 |
| `uploadFullUrl` | `string` | 完整上传 URL，可选 |
| `uploadParam` | `string` | 加密上传参数，可选 |
| `filekey` | `string` | 文件标识 |
| `cdnBaseUrl` | `string` | CDN 地址，可选 |
| `aesKey` | `Buffer` | AES key |
| `fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |

**返回值**

```ts
{ downloadParam: string }
```

**字段说明**

- `downloadParam` 来自 CDN 响应头 `x-encrypted-param`

**示例**

```ts
// 这些值来自上传前的文件计算和 getUploadUrl() 响应。
declare const buffer: Buffer;
declare const filekey: string;
declare const aesKey: Buffer;
declare const uploadParam: string;

const uploaded = await uploadBufferToCdn({
  buffer,
  uploadParam,
  filekey,
  aesKey,
});
```

## 接收媒体

遍历 `client.poll()` 返回的每条消息，从 `item_list` 取出要处理的 `item`。

```ts
// 空字符串表示首次轮询；实际应用应传入已保存的 cursor
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    console.log(item.type);
  }
}
```

### `resolveInboundMedia(item, options?)`

从消息项中提取下载地址、媒体类型和文件名，不发起下载请求。

```ts
resolveInboundMedia(
  item: MessageItem,
  options?: { cdnBaseUrl?: string },
): ResolvedInboundMedia | null
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `item` | `MessageItem` | 入站消息项 |
| `options.cdnBaseUrl` | `string` | 自定义 CDN 地址，可选 |

**返回值**

```ts
ResolvedInboundMedia | null
```

**字段说明**

- 下载地址来自入站消息原始 URL、CDN URL 或 `encrypt_query_param`
- `aesKeyBase64` 来自消息体里的媒体密钥
- 图片、语音、文件和视频都可以通过该方法解析

**示例**

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    const media = resolveInboundMedia(item);
    if (media) {
      console.log(media.type, media.url);
    }
  }
}
```

### `downloadInboundMedia(item, options?)`

从消息项中解析媒体信息，下载并解密文件。

```ts
downloadInboundMedia(
  item: MessageItem,
  options?: { cdnBaseUrl?: string; fetchImpl?: typeof fetch },
): Promise<DownloadedInboundMedia | null>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `item` | `MessageItem` | 入站消息项 |
| `options.cdnBaseUrl` | `string` | 自定义 CDN 地址，可选 |
| `options.fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |

**返回值**

```ts
DownloadedInboundMedia | null
```

**字段说明**

- 解密所需的媒体密钥 来自消息体
- 语音消息的 `voice_item.text` 是独立的可选转写字段，不由下载或解密过程生成

**示例**

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    const downloaded = await downloadInboundMedia(item);
    if (downloaded) {
      console.log(downloaded.contentType, downloaded.buffer.length);
    }
  }
}
```

### `downloadResolvedInboundMedia(media, options?)`

复用 `resolveInboundMedia()` 的结果，下载并解密文件。

```ts
downloadResolvedInboundMedia(
  media: ResolvedInboundMedia,
  options?: { fetchImpl?: typeof fetch },
): Promise<DownloadedInboundMedia>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `media` | `ResolvedInboundMedia` | 已解析媒体对象 |
| `options.fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |

**返回值**

```ts
DownloadedInboundMedia
```

**字段说明**

- `media` 通常来自 `resolveInboundMedia()`

**示例**

```ts
const updates = await client.poll("");

for (const msg of updates.msgs ?? []) {
  for (const item of msg.item_list ?? []) {
    const resolved = resolveInboundMedia(item);
    if (resolved) {
      const downloaded = await downloadResolvedInboundMedia(resolved);
      console.log(downloaded.contentType, downloaded.buffer.length);
    }
  }
}
```

## 媒体工具函数

### `buildCdnDownloadUrl(encryptedQueryParam, cdnBaseUrl?)`

根据加密查询参数和 CDN 地址生成下载 URL。

```ts
buildCdnDownloadUrl(encryptedQueryParam: string, cdnBaseUrl?: string): string
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `encryptedQueryParam` | `string` | 加密下载参数 |
| `cdnBaseUrl` | `string` | CDN 地址，可选 |

**返回值**

- `string`

**字段说明**

- `encryptedQueryParam` 典型来源是入站消息媒体字段里的 `encrypt_query_param`

**示例**

```ts
// msg 是 updates.msgs 中的一条消息
declare const msg: WeixinMessage;

const voiceItem = msg.item_list?.find(
  (item) => item.type === MessageItemType.VOICE,
);
const encryptedQueryParam = voiceItem?.voice_item?.media?.encrypt_query_param;

if (encryptedQueryParam) {
  const url = buildCdnDownloadUrl(encryptedQueryParam);
  console.log(url);
}
```

### `parseInboundAesKey(aesKeyBase64)`

将消息中的媒体密钥转换为解密所需的 `Buffer`。

```ts
parseInboundAesKey(aesKeyBase64: string): Buffer
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `aesKeyBase64` | `string` | base64 形式的媒体密钥 |

**返回值**

- `Buffer`

**字段说明**

- `aesKeyBase64` 典型来源是入站媒体里的 `aes_key`

**示例**

```ts
// msg 是 updates.msgs 中的一条消息
declare const msg: WeixinMessage;

const voiceItem = msg.item_list?.find(
  (item) => item.type === MessageItemType.VOICE,
);
const aesKeyBase64 = voiceItem?.voice_item?.media?.aes_key;

if (aesKeyBase64) {
  const key = parseInboundAesKey(aesKeyBase64);
  console.log(key.length);
}
```

### `decryptInboundMedia(ciphertext, aesKeyBase64)`

用媒体密钥解密已下载的密文。

```ts
decryptInboundMedia(ciphertext: Buffer, aesKeyBase64: string): Buffer
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `ciphertext` | `Buffer` | 下载到的密文 |
| `aesKeyBase64` | `string` | 媒体密钥 |

**返回值**

- `Buffer`

**字段说明**

- `ciphertext` 来自 CDN 下载结果
- `aesKeyBase64` 来自入站媒体字段

**示例**

```ts
// item 是 msg.item_list 中的一项
declare const item: MessageItem;

const resolved = resolveInboundMedia(item);

if (resolved?.aesKeyBase64) {
  const response = await fetch(resolved.url);
  const ciphertext = Buffer.from(await response.arrayBuffer());
  const plaintext = decryptInboundMedia(ciphertext, resolved.aesKeyBase64);
  console.log(plaintext.length);
}
```

### `detectMediaContentType(buffer, fallbackType?)`

读取文件头，判断媒体的 MIME 类型。

```ts
detectMediaContentType(buffer: Buffer, fallbackType?: string): string
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `buffer` | `Buffer` | 文件内容 |
| `fallbackType` | `string` | 推断失败时回退的 MIME 类型，可选 |

**返回值**

- `string`

**示例**

```ts
// item 是 msg.item_list 中的一项
declare const item: MessageItem;

const downloaded = await downloadInboundMedia(item);

if (downloaded) {
  const contentType = detectMediaContentType(downloaded.buffer);
  console.log(contentType);
}
```

## 相关指南

- [收发媒体](../guide/media-flow.md)
