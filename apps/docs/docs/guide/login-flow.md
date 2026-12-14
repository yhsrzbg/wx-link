# 登录流程

## 自动轮询

用 `loginWithQR()` 登录时，应用通过 `onQRCode` 展示二维码，通过 `onStatusChange` 更新页面提示。SDK 负责轮询扫码状态和刷新过期的二维码。

```ts
const login = await loginWithQR({
  onQRCode: (url) => console.log("请展示这个二维码地址：", url),
  onStatusChange: (status) => console.log(status),
});
```

登录成功后，保存 `botToken`、`accountId`、`baseUrl` 和 `userId`，以便恢复账号。

## 手动管理登录会话

如果前端分两次请求获取二维码和查询登录状态，服务端可以先用 `createQrLoginSession()` 创建会话。每次调用 `pollQrLoginSession()` 后，用返回的 `result.session` 替换旧会话。

```ts
let session = await createQrLoginSession();
console.log("请展示这个二维码地址：", session.qrcodeUrl);

const result = await pollQrLoginSession({ session });
session = result.session;
```

| 会话字段 | 用途 |
| --- | --- |
| `sessionKey` | 区分不同的登录会话 |
| `qrcode` | 轮询扫码状态时使用的二维码 ID |
| `qrcodeUrl` | 展示给用户的二维码地址 |
| `currentApiBaseUrl` | 当前登录节点的地址，切换节点时会更新 |
| `refreshCount` | 二维码已刷新的次数 |

## 登录状态如何变化

| 协议状态 | 含义 |
| --- | --- |
| `wait` | 等待扫码 |
| `scaned` | 已扫码，等待用户确认 |
| `scaned_but_redirect` | 已扫码，后续请求需要切换节点 |
| `confirmed` | 用户已确认登录 |
| `expired` | 二维码已过期 |

`0.2.0` 起还可能出现 `need_verifycode`、`verify_code_blocked`、`binded_redirect`，详见下方“配对码登录”。

`loginWithQR()` 通过 `onStatusChange` 通知页面更新，例如 `waiting`、`scanned`、`expired` 和 `refreshing`。

## 配对码登录（`0.2.0+`）

收到 `need_verifycode` 时，请用户输入微信上显示的数字。`loginWithQR()` 会把 `onVerifyCode` 返回的配对码带入下一次轮询。配对码有误时，SDK 会再次调用回调，并传入 `retry: true`。

```ts
const login = await loginWithQR({
  onQRCode: (url) => console.log("请展示这个二维码地址：", url),
  onVerifyCode: async ({ retry }) => {
    // promptUser 代表你的 CLI、网页表单或其他用户输入实现
    return await promptUser(retry ? "配对码不匹配，请重新输入" : "请输入手机微信显示的数字");
  },
});
```

手动管理会话时，在收到 `need_verifycode` 后，将配对码作为 `verifyCode` 传给下一次 `pollQrLoginSession()` 调用。

```ts
let session = await createQrLoginSession();
let result = await pollQrLoginSession({ session });

if (result.status === "need_verifycode") {
  // promptUser 代表你的 CLI、网页表单或其他用户输入实现
  const code = await promptUser("请输入手机微信显示的数字");
  result = await pollQrLoginSession({ session: result.session, verifyCode: code });
}
```

相关状态：

- `need_verifycode`
  服务端要求配对码，应展示提示并在下次轮询传入 `verifyCode`
- `verify_code_blocked`
  配对码错误次数过多；`pollQrLoginSession()` 会自动刷新二维码，并以可继续的 `expired` 结果返回
- `binded_redirect`
  机器人已绑定此应用。`pollQrLoginSession()` 返回 `done: true` 和 `alreadyConnected: true`，无需重复绑定。`loginWithQR()` 会抛出异常。

> 获取二维码时还可以传入 `localTokenList`（本地保存的机器人令牌，最多 10 个），让服务端识别已绑定的机器人 并返回 `binded_redirect`。

## 登录节点切换

服务端返回 `redirect_host` 时，`pollQrLoginSession()` 会更新 `session.currentApiBaseUrl`。下一轮继续使用返回的会话即可。

登录完成后，用 `botToken` 和 `baseUrl` 创建 `WxLinkClient`。

- [登录 API](../api/login.md)
- [状态与关键字段](./state-and-fields.md)
