# 参考索引

这里列出 `wx-link` 导出的常量、枚举、日志函数和常用类型。

## 常量与枚举

| 导出 | 说明 |
| --- | --- |
| `DEFAULT_BASE_URL` | 默认 API 地址 |
| `DEFAULT_CDN_BASE_URL` | 默认媒体 CDN 地址 |
| `DEFAULT_BOT_TYPE` | 默认机器人类型 |
| `DEFAULT_APP_ID` | 请求头中的默认应用 ID |
| `DEFAULT_CHANNEL_VERSION` | 默认渠道版本号 |
| `DEFAULT_BOT_AGENT` | 默认 `bot_agent` 值（`0.2.0+`） |
| `MessageType` | 消息主体类型枚举 |
| `MessageItemType` | 消息内容项类型枚举 |
| `MessageState` | 消息状态枚举 |
| `TypingStatus` | 输入状态枚举 |
| `UploadMediaType` | 上传媒体类型枚举 |
| `sanitizeBotAgent` | 把 `botAgent` 清洗为合法 UA 风格字符串（`0.2.0+`） |
| `buildClientVersion` | 把版本号字符串编码为整数形式的客户端版本号（`0.2.0+`） |

## `createLogger(options?)`

创建控制台日志对象，可传给 `WxLinkClient`、登录函数和底层协议接口。

```ts
createLogger(options?: { name?: string; level?: string }): LoggerLike
```

**参数**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | `string` | 日志前缀，默认 `wx-link` |
| `level` | `string` | 最低日志级别，默认读取 `WX_LINK_LOG_LEVEL` 或回退到 `info` |

**返回值**

```ts
interface LoggerLike {
  debug?: (...args: unknown[]) => void;
  info?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
  error?: (...args: unknown[]) => void;
}
```

**示例**

```ts
const logger = createLogger({ level: "debug" });
```

## 常用类型

- 客户端和发送参数
  `ClientOptions`、`SendTextOptions`、`SendMediaByPathOptions`、`SendMediaByBufferOptions`、`SendMediaByUrlOptions`、`SendResult`
- 底层消息发送
  `SendMessageReq`、`SendMessageResp`
- 登录相关
  `LoginCallbacks`、`LoginResult`、`QrLoginSession`、`PollQrLoginSessionResult`
- 轮询和消息
  `GetUpdatesReq`、`GetUpdatesResp`、`PollUpdatesResult`、`WeixinMessage`、`MessageItem`、`RefMessage`、`PartialText`、`TextItem`、`ImageItem`、`VoiceItem`、`FileItem`、`VideoItem`
- 上传和媒体
  `GetUploadUrlReq`、`GetUploadUrlResp`、`UploadedFileInfo`、`ResolvedInboundMedia`、`DownloadedInboundMedia`
- 配置和输入状态
  `GetConfigResp`、`SendTypingReq`

从 0.3.0 起，`WeixinMessage.message_id` 的类型为 `string | undefined`。引用信息可从 `MessageItem.ref_msg` 读取。

```ts
interface RefMessage {
  message_item?: MessageItem;
  title?: string;
  svr_id?: string;
  partial_text?: PartialText;
}

interface PartialText {
  start: string;
  end: string;
  startindex: number;
  endindex: number;
  quotemd5: string;
}
```

## 接口参数

- [登录 API](./login.md)
- [收发消息 API](./messaging.md)
- [媒体 API](./media.md)
- [底层协议 API](./protocol.md)

其中 `VoiceItem.text` 是可选的服务端语音转写结果。SDK 不会自行执行 ASR；字段缺失时仍可通过入站媒体 API 下载并解密语音。
