# 状态与关键字段

服务重启后，应用需要恢复每个账号的登录凭证和轮询游标。聊天记录与上下文按会话保存。媒体上传时生成的临时参数通常只在本次发送中使用。

## 常见字段一览

| 字段 | 典型来源 | 是否建议保存 |
| --- | --- | --- |
| `token` | 扫码登录成功后的 `LoginResult.botToken` | 是 |
| `baseUrl` | 扫码登录成功后的 `LoginResult.baseUrl` | 是 |
| `accountId` | 扫码登录成功后的 `LoginResult.accountId` | 是 |
| `userId` | 扫码登录成功后的 `LoginResult.userId` | 建议保存 |
| `cursor` | 每次 `client.poll(cursor)` 返回的 `nextCursor` | 是 |
| `contextToken` | 入站消息 `msg.context_token` | 需要后续回复时按会话保存 |
| `toUserId` | 入站消息 `msg.from_user_id` 或业务系统目标用户 | 需要记录收件人时保存 |
| `typing_ticket` | `getConfig()` 返回值 | 否 |
| `sessionKey` | 创建登录会话时由应用或 SDK 生成 | 登录期间保存即可 |
| `qrcode` | `fetchQrCode()` 返回的二维码 ID | 登录期间保存即可 |
| `qrcodeUrl` | `fetchQrCode()` 返回的二维码展示地址 | 登录期间保存即可 |
| `filekey` | 上传媒体时生成 | 通常不需要 |
| `aeskey` / `aesKeyBase64` | 上传生成或入站媒体自带 | 通常不需要长期保存 |
| `downloadEncryptedQueryParam` | CDN 上传成功后返回 | 仅复用媒体时需要 |

## 恢复登录凭证

创建客户端时，把登录返回的 `LoginResult.botToken` 传给 `token`。SDK 不会自动续期。重启后从数据库或状态文件读取已保存的凭证。

## 保存登录节点

登录返回的 `baseUrl` 可能与默认地址不同。把它和同一账号的 `botToken` 一起保存、一起恢复。

## 轮询游标 `cursor`

`cursor` 对应协议字段 `get_updates_buf`，记录账号的轮询进度。首次轮询传空字符串，之后保存每次返回的 `nextCursor`，供下一轮或重启时使用。

## 会话上下文 `contextToken`

回复时，把收到的 `msg.context_token` 原样传给 `contextToken`。它只适用于对应会话，不能替代登录凭证。首次联系时，通常需要用户先从微信发来消息，应用才能取得这个字段。

## “正在输入”凭证 `typing_ticket`

`client.sendTyping()` 会自动获取凭证。直接调用底层接口时，先用 `getConfig` 查询用户配置，再将返回的 `typing_ticket` 传给 `sendTyping`。

## 按账号保存的字段

每个账号分别记录 `accountId`、`userId`、`botToken`、`baseUrl` 和 `cursor`，避免在多个账号间混用凭证或轮询进度。
