# 登录 API

只需展示二维码并等待登录结果时，用 `loginWithQR()`。要把二维码展示和状态查询分成两个请求，可用 `createQrLoginSession()` 和 `pollQrLoginSession()`。

## `loginWithQR(callbacks, options?)`

展示二维码后自动轮询。二维码过期时，SDK 会刷新并再次调用 `onQRCode`。

```ts
loginWithQR(
  callbacks: LoginCallbacks,
  options?: {
    baseUrl?: string;
    botType?: string;
    fetchImpl?: typeof fetch;
    localTokenList?: string[];
  },
): Promise<LoginResult>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `callbacks.onQRCode` | `(url: string) => void` | 二维码可展示时回调 |
| `callbacks.onStatusChange` | `(status) => void` | 状态变化回调，可选；`status` 取值见下 |
| `callbacks.onVerifyCode` | `(info: { retry: boolean }) => Promise<string \| undefined> \| string \| undefined` | 服务端要求配对码时回调，返回用户在手机微信上看到的数字；`retry` 为 `true` 表示上一次输入被拒绝。可选（`0.2.0+`） |
| `options.baseUrl` | `string` | 自定义登录 API 地址，可选 |
| `options.botType` | `string` | bot 类型，可选 |
| `options.fetchImpl` | `typeof fetch` | 自定义 `fetch` 实现，可选 |
| `options.localTokenList` | `string[]` | 本地已有的 bot token（最多 10 个），让服务端识别已绑定的 bot，可选（`0.2.0+`） |

`onStatusChange` 的取值：`"waiting"`、`"scanned"`、`"expired"`、`"refreshing"`，以及 `0.2.0` 新增的 `"need_verifycode"`、`"verify_code_blocked"`。

**返回值**

```ts
interface LoginResult {
  botToken: string;
  accountId: string;
  baseUrl: string;
  userId?: string;
}
```

**字段说明**

- `botToken`、`accountId`、`baseUrl`、`userId` 都来自登录成功结果
- 应用需要保存这些登录字段

**配对码登录（`0.2.0+`）**

服务端有时会在扫码后要求输入手机微信上显示的数字（配对码）。提供 `onVerifyCode` 回调即可处理，`loginWithQR` 会自动把数字带入下一次轮询，错误时会再次回调（`retry: true`）：

```ts
const login = await loginWithQR({
  onQRCode: (url) => console.log(url),
  onVerifyCode: async ({ retry }) => {
    console.log(retry ? "配对码不匹配，请重新输入" : "请输入手机微信显示的数字");
    // readLineFromSomewhere 代表你的 CLI、网页表单或其他用户输入实现
    return await readLineFromSomewhere();
  },
});
```

如果不提供 `onVerifyCode` 而服务端又要求配对码，登录会抛出错误。

**示例**

```ts
const login = await loginWithQR({
  onQRCode: (url) => console.log(url),
});
```

## `createQrLoginSession(options?)`

创建登录会话。用 `qrcodeUrl` 展示二维码，保留会话对象供后续轮询使用。

```ts
createQrLoginSession(options?: CreateQrLoginSessionOptions): Promise<QrLoginSession>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `options.sessionKey` | `string` | 业务自定义 session ID，可选 |
| `options.botType` | `string` | bot 类型，可选 |
| `options.fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |
| `options.logger` | `LoggerLike` | 自定义日志对象，可选 |
| `options.localTokenList` | `string[]` | 本地已有的 bot token（最多 10 个），让服务端识别已绑定的 bot，可选（`0.2.0+`） |

**返回值**

```ts
interface QrLoginSession {
  sessionKey: string;
  botType: string;
  qrcode: string;
  qrcodeUrl: string;
  startedAt: number;
  currentApiBaseUrl: string;
  refreshCount: number;
  pendingVerifyCode?: string; // 0.2.0+：等待下一次轮询发送的配对码
}
```

**字段说明**

- `sessionKey` 由业务传入或由 SDK 自动生成
- `qrcode` 和 `qrcodeUrl` 来自二维码获取接口

**示例**

```ts
const session = await createQrLoginSession();
console.log(session.qrcodeUrl);
```

## `pollQrLoginSession(options)`

查询一次扫码状态。下一次查询时传入本次返回的 `session`。

```ts
pollQrLoginSession(options: PollQrLoginSessionOptions): Promise<PollQrLoginSessionResult>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `options.session` | `QrLoginSession` | 上一次创建或轮询返回的 session |
| `options.fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |
| `options.logger` | `LoggerLike` | 自定义日志对象，可选 |
| `options.verifyCode` | `string` | 本次轮询要发送的配对码，用于回应上一次的 `need_verifycode`，可选（`0.2.0+`） |

**返回值**

```ts
interface PollQrLoginSessionResult {
  session: QrLoginSession;
  status:
    | "wait"
    | "scaned"
    | "confirmed"
    | "expired"
    | "scaned_but_redirect"
    | "need_verifycode"      // 0.2.0+
    | "verify_code_blocked"  // 0.2.0+
    | "binded_redirect";     // 0.2.0+
  done: boolean;
  connected: boolean;
  alreadyConnected?: boolean; // 0.2.0+：该 bot 已绑定过此应用
  message: string;
  botToken?: string;
  accountId?: string;
  baseUrl?: string;
  userId?: string;
}
```

**字段说明**

- `session` 是更新后的登录会话
- `botToken`、`accountId`、`baseUrl`、`userId` 只会在确认登录成功时出现

**配对码与已绑定账号（0.2.0+）**

| 服务端状态 | 处理方式 |
| --- | --- |
| `need_verifycode` | 提示用户输入微信上的配对码，下一轮通过 `verifyCode` 提交。 |
| `verify_code_blocked` | 配对码错误次数过多。`pollQrLoginSession()` 自动刷新二维码，返回 `expired`。展示新二维码后继续轮询。 |
| `binded_redirect` | 机器人已绑定此应用。`pollQrLoginSession()` 返回 `done: true`、`connected: false`、`alreadyConnected: true`，无需重复绑定。`loginWithQR()` 遇到此状态会抛出异常。 |

**示例**

```ts
let session = await createQrLoginSession();
const result = await pollQrLoginSession({ session });
session = result.session;
```

## `fetchQrCode(botType, fetchImpl?, logger?, localTokenList?)`

获取二维码接口的原始响应，供应用自行管理登录流程。

```ts
fetchQrCode(
  botType: string,
  fetchImpl?: typeof fetch,
  logger?: LoginCallbacks["onStatusChange"] | { info?: (...args: unknown[]) => void },
  localTokenList?: string[],
): Promise<QRCodeResponse>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `botType` | `string` | bot 类型 |
| `fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |
| `logger` | `LoggerLike` 风格对象 | 日志对象，可选 |
| `localTokenList` | `string[]` | 本地已有的 bot token（最多 10 个），可选（`0.2.0+`） |

> `0.2.0` 起，该接口以 POST 携带 `local_token_list`，服务端据此识别已绑定的 bot，并在后续轮询返回 `binded_redirect`。

**返回值**

```ts
interface QRCodeResponse {
  qrcode: string;
  qrcode_img_content: string;
}
```

**字段说明**

- `qrcode` 是二维码 ID
- `qrcode_img_content` 是二维码展示地址

**示例**

```ts
const qr = await fetchQrCode("3");
console.log(qr.qrcode_img_content);
```

## `pollQrStatus(qrcode, baseUrl, fetchImpl?, logger?, verifyCode?)`

按二维码 ID 查询原始扫码状态。应用需要自行处理节点切换和二维码过期。

```ts
pollQrStatus(
  qrcode: string,
  baseUrl: string,
  fetchImpl?: typeof fetch,
  logger?: { warn?: (...args: unknown[]) => void },
  verifyCode?: string,
): Promise<QRStatusResponse>
```

**参数**

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `qrcode` | `string` | 二维码 ID |
| `baseUrl` | `string` | 当前登录节点地址 |
| `fetchImpl` | `typeof fetch` | 自定义 `fetch`，可选 |
| `logger` | `LoggerLike` 风格对象 | 日志对象，可选 |
| `verifyCode` | `string` | 配对码，作为查询参数 `verify_code` 发送，可选（`0.2.0+`） |

**返回值**

```ts
interface QRStatusResponse {
  status:
    | "wait"
    | "scaned"
    | "confirmed"
    | "expired"
    | "scaned_but_redirect"
    | "need_verifycode"      // 0.2.0+
    | "verify_code_blocked"  // 0.2.0+
    | "binded_redirect";     // 0.2.0+
  bot_token?: string;
  ilink_bot_id?: string;
  baseurl?: string;
  ilink_user_id?: string;
  redirect_host?: string;
}
```

**字段说明**

- `redirect_host` 只在服务端要求切换登录节点时出现
- `bot_token` 等凭证字段只在登录成功时出现

**示例**

```ts
const session = await createQrLoginSession();
const status = await pollQrStatus(session.qrcode, session.currentApiBaseUrl);
```

## 相关指南

- [登录流程](../guide/login-flow.md)
- [状态与关键字段](../guide/state-and-fields.md)
