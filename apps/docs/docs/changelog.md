# 更新日志

`wx-link` 采用语义化版本（SemVer）。

## 0.3.1（2026-12-14）

SDK、文档和 Web 示例迁入同一仓库。[在线文档](https://yhsrzbg.github.io/wx-link/)地址已更新，接口保持不变。

## 0.3.0（2026-12-14）

### 升级注意事项

- `WeixinMessage.message_id` 从可选数字改为可选字符串。请同步调整数据库字段、去重逻辑和 ID 比较。轮询与发送响应中的 `message_id`、`msg_id`、`svr_id` 均按字符串无损读取。
- [底层发送接口](./api/protocol.md) `sendMessage` 现在返回 `SendMessageResp`。业务错误、空白响应和无效 JSON 会抛出异常，请检查调用方的错误处理。

### 新增

- [文本与媒体发送](./api/messaging.md) 返回 `SendResult`，保留客户端 `messageId`，新增可选的 `serverMessageId`。分段文本仍返回发送段数。
- [引用消息类型](./api/reference.md) 支持 `RefMessage.svr_id` 和 `RefMessage.partial_text`，并导出 `PartialText`。

## 0.2.0（2026-06-22）

原有接口保持兼容。配对码回调和应用标识均为可选项。

### 修复

- **Node.js 24 兼容性**：修复部分请求因手动设置 `Content-Length` 而失败的问题，现在由 `fetch` 自动计算请求长度。

### 新增

- **配对码登录**：扫码后需要输入手机端配对码时，可以通过 `loginWithQR()` 的 `onVerifyCode` 回调完成验证。
- **更多登录状态**：新增 `need_verifycode`、`verify_code_blocked` 和 `binded_redirect`，便于应用展示更准确的登录进度和处理结果。
- **已绑定账号识别**：获取二维码时可以通过 `localTokenList` 提交最近使用的 bot token，最多支持 10 个。
- **应用标识**：`ClientOptions` 新增可选的 `botAgent`，用于声明当前接入应用；SDK 会在发送前自动校验和清洗其格式。
- **工具导出**：新增 `sanitizeBotAgent`、`DEFAULT_BOT_AGENT` 和 `buildClientVersion`。

### API 变化

- `loginWithQR()` 新增可选回调 `onVerifyCode`
- `loginWithQR()` 和 `createQrLoginSession()` 新增可选参数 `localTokenList`
- `pollQrLoginSession()` 和 `pollQrStatus()` 新增可选参数 `verifyCode`
- `PollQrLoginSessionResult` 新增可选字段 `alreadyConnected`
- `ClientOptions` 新增可选字段 `botAgent`

详见 [登录 API](/api/login)、[登录流程](/guide/login-flow)、[收发消息 API](/api/messaging)。

## 0.1.1

- 初始公开版本：扫码登录、消息轮询、文本/媒体收发、入站媒体解析与下载。
