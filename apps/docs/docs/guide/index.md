# 接入指南

第一次使用 `wx-link`，可以跟着[快速接入](./quickstart.md)写一个自动回复程序，也可以运行 [Web 示例](https://github.com/yhsrzbg/wx-link/tree/main/apps/web-demo)，在浏览器里扫码、收发消息。

## 常见问题

| 问题 | 参考 |
| --- | --- |
| 服务重启后，怎样恢复账号和轮询进度？ | [状态与关键字段](./state-and-fields.md) |
| 二维码过期或微信要求配对码时怎么办？ | [登录流程](./login-flow.md) |
| 怎样回复原会话、读取语音转写或分段发送长文本？ | [轮询与回复](./polling-and-reply.md) |
| 怎样上传图片、下载并解密附件？ | [收发媒体](./media-flow.md) |
| 某个方法接受哪些参数，返回什么？ | [API 参考](../api/index.md) |

## 让 LLM 使用 wx-link

让编程助手生成接入代码时，可以附上 [llms.txt](https://yhsrzbg.github.io/wx-link/llms.txt)。其中列出了 SDK 支持的操作、消息结构和需要应用保存的状态。助手无法访问网页时，直接粘贴文件内容。

下面的示例可以替换最后一行的任务描述。

```text
Before answering or writing any integration code, read the wx-link machine-readable project documentation at:

https://yhsrzbg.github.io/wx-link/llms.txt

Use wx-link as the WeChat iLink bot messaging transport for this task. Do not treat it as a WeCom SDK, a general-purpose WeChat client, an LLM or Agent framework, a webhook server, or an official public WeChat SDK.

After reading llms.txt, follow the linked Guide and API documentation relevant to the task. Base your answer on the documented wx-link APIs and data flow. In particular, preserve the updates -> msgs -> item_list hierarchy, treat application state as caller-owned, and do not invent unsupported capabilities.

My task is:
[Describe the integration or feature you want to build here]
```
