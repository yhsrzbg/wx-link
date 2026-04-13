import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import express from "express";
import multer from "multer";
import QRCode from "qrcode";
import {
  DEFAULT_BASE_URL,
  DEFAULT_CDN_BASE_URL,
  MessageItemType,
  WxLinkClient,
  createQrLoginSession,
  downloadResolvedInboundMedia,
  pollQrLoginSession,
  resolveInboundMedia,
} from "wx-link";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const publicDir = path.join(projectRoot, "public");
const stateRoot = path.join(projectRoot, ".state");
const uploadRoot = path.join(stateRoot, "uploads");
const legacyAccountsDir = path.join(stateRoot, "accounts");
const runtimeStateFile = path.join(stateRoot, "web-demo-state.json");

const PORT = Number(process.env.PORT || 3180);
const HOST = process.env.HOST || "127.0.0.1";
const APP_URL = `http://${HOST}:${PORT}`;
const STATE_SCHEMA_VERSION = 2;

await fs.mkdir(uploadRoot, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadRoot),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "") || ".bin";
      const name = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}${ext}`;
      cb(null, name);
    },
  }),
  limits: {
    fileSize: 20 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype?.startsWith("image/")) {
      cb(new Error("目前只支持上传图片文件"));
      return;
    }
    cb(null, true);
  },
});

function createEmptyPersistedState() {
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    accountsById: {},
    chatsByAccount: {},
    cursorsByAccount: {},
    lastAccountId: "",
  };
}

const runtime = {
  client: null,
  polling: false,
  bindingRunId: 0,
  loginSession: null,
  serverPid: process.pid,
  serverStartedAt: Date.now(),
  activeAccountId: "",
  accounts: [],
  persisted: createEmptyPersistedState(),
  login: {
    phase: "starting",
    message: "服务启动中",
    qrText: "",
    qrImageDataUrl: "",
    accountId: "",
    userId: "",
    lastUpdatedAt: Date.now(),
  },
  chats: new Map(),
};

function cloneForJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeAccountId(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
  if (!value) {
    throw new Error("accountId is required");
  }
  const normalized = value
    .replace(/@/g, "-")
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!normalized) {
    throw new Error(`invalid accountId: ${raw}`);
  }
  return normalized;
}

async function readRuntimeState() {
  try {
    const raw = await fs.readFile(runtimeStateFile, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed?.schemaVersion !== STATE_SCHEMA_VERSION) {
      return createEmptyPersistedState();
    }
    return {
      schemaVersion: STATE_SCHEMA_VERSION,
      accountsById: parsed?.accountsById ?? {},
      chatsByAccount: parsed?.chatsByAccount ?? {},
      cursorsByAccount: parsed?.cursorsByAccount ?? {},
      lastAccountId: String(parsed?.lastAccountId || ""),
    };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return createEmptyPersistedState();
    }
    throw error;
  }
}

let persistChain = Promise.resolve();

function schedulePersistRuntimeState() {
  persistChain = persistChain
    .then(async () => {
      await fs.mkdir(stateRoot, { recursive: true });
      await fs.writeFile(runtimeStateFile, `${JSON.stringify(runtime.persisted, null, 2)}\n`, "utf8");
    })
    .catch((error) => {
      console.error("持久化本地状态失败:", error);
    });
}

function accountDisplayName(account) {
  return account.label || account.userId || account.rawAccountId || account.accountId;
}

function setLoginState(patch) {
  runtime.login = {
    ...runtime.login,
    ...patch,
    lastUpdatedAt: Date.now(),
  };
}

function isActiveBindingRun(runId) {
  return runId === runtime.bindingRunId;
}

function listStoredAccounts() {
  return Object.values(runtime.persisted.accountsById).sort((a, b) =>
    String(b.savedAt ?? "").localeCompare(String(a.savedAt ?? "")),
  );
}

function loadStoredAccount(accountId) {
  const normalizedAccountId = normalizeAccountId(accountId);
  return runtime.persisted.accountsById[normalizedAccountId] ?? null;
}

function saveStoredAccount(account) {
  runtime.persisted.accountsById[account.accountId] = cloneForJson(account);
  schedulePersistRuntimeState();
  return runtime.persisted.accountsById[account.accountId];
}

function saveAccountFromLogin(result) {
  const normalizedAccountId = normalizeAccountId(result.accountId);
  const previous = runtime.persisted.accountsById[normalizedAccountId];
  return saveStoredAccount({
    accountId: normalizedAccountId,
    rawAccountId: result.accountId,
    token: result.botToken,
    baseUrl: result.baseUrl || DEFAULT_BASE_URL,
    cdnBaseUrl: DEFAULT_CDN_BASE_URL,
    userId: result.userId || "",
    label: previous?.label || result.userId || result.accountId,
    savedAt: new Date().toISOString(),
  });
}

function serializeChatMap(chatsMap) {
  return [...chatsMap.values()]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((chat) => cloneForJson(chat));
}

function persistActiveChats() {
  if (!runtime.activeAccountId) {
    return;
  }
  runtime.persisted.chatsByAccount[runtime.activeAccountId] = serializeChatMap(runtime.chats);
  runtime.persisted.lastAccountId = runtime.activeAccountId;
  schedulePersistRuntimeState();
}

function persistActiveCursor(cursor) {
  if (!runtime.activeAccountId) {
    return;
  }
  if (runtime.persisted.cursorsByAccount[runtime.activeAccountId] === cursor) {
    return;
  }
  runtime.persisted.cursorsByAccount[runtime.activeAccountId] = cursor;
  runtime.persisted.lastAccountId = runtime.activeAccountId;
  schedulePersistRuntimeState();
}

function loadChatsForAccount(accountId) {
  runtime.chats.clear();
  const storedChats = runtime.persisted.chatsByAccount[accountId] ?? [];
  for (const chat of storedChats) {
    runtime.chats.set(chat.peerId, {
      peerId: String(chat.peerId || "").trim(),
      label: chat.label || "",
      lastContextToken: chat.lastContextToken || "",
      updatedAt: Number(chat.updatedAt || Date.now()),
      messages: Array.isArray(chat.messages) ? chat.messages : [],
    });
  }
}

function clearActiveSession() {
  runtime.client = null;
  runtime.loginSession = null;
  runtime.polling = false;
  runtime.activeAccountId = "";
  runtime.chats.clear();
}

async function refreshSavedAccounts() {
  runtime.accounts = listStoredAccounts();
}

function ensureChat(peerId, label) {
  const key = String(peerId || "").trim();
  if (!key) {
    throw new Error("peerId is required");
  }
  const existing = runtime.chats.get(key);
  if (existing) {
    if (label && !existing.label) {
      existing.label = label;
      persistActiveChats();
    }
    return existing;
  }
  const chat = {
    peerId: key,
    label: label || "",
    lastContextToken: "",
    updatedAt: Date.now(),
    messages: [],
  };
  runtime.chats.set(key, chat);
  persistActiveChats();
  return chat;
}

function getActiveCdnBaseUrl() {
  return runtime.client?.cdnBaseUrl || DEFAULT_CDN_BASE_URL;
}

function toProxyUrl(remoteUrl, aesKeyBase64 = "", fallbackType = "") {
  const params = new URLSearchParams({ url: remoteUrl });
  if (aesKeyBase64) {
    params.set("aesKey", aesKeyBase64);
  }
  if (fallbackType) {
    params.set("contentType", fallbackType);
  }
  return `/api/media-proxy?${params.toString()}`;
}

function createAttachment(type, name, url, extra = {}) {
  if (!url) {
    return null;
  }
  return {
    type,
    name,
    url,
    ...extra,
  };
}

function pushMessage(peerId, message) {
  const chat = ensureChat(peerId, "");
  chat.messages.push({
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    ...message,
    createdAt: Date.now(),
  });
  if (chat.messages.length > 200) {
    chat.messages.splice(0, chat.messages.length - 200);
  }
  chat.updatedAt = Date.now();
  persistActiveChats();
}

function buildMessagePayload(items = []) {
  const textParts = [];
  const attachments = [];

  for (const item of items) {
    if (item.type === MessageItemType.TEXT && item.text_item?.text) {
      textParts.push(item.text_item.text);
      continue;
    }
    if (item.type === MessageItemType.IMAGE) {
      const resolved = resolveInboundMedia(item, {
        cdnBaseUrl: getActiveCdnBaseUrl(),
      });
      const attachment = createAttachment("image", "图片", resolved?.url, {
        width: item.image_item?.width,
        height: item.image_item?.height,
      });
      if (attachment) {
        attachments.push({
          ...attachment,
          url: toProxyUrl(attachment.url, resolved?.aesKeyBase64 || "", resolved?.contentType || "image/jpeg"),
        });
      } else {
        textParts.push("[图片]");
      }
      continue;
    }
    if (item.type === MessageItemType.FILE) {
      const fileName = item.file_item?.file_name || "文件";
      const resolved = resolveInboundMedia(item, {
        cdnBaseUrl: getActiveCdnBaseUrl(),
      });
      const attachment = createAttachment("file", fileName, resolved?.url);
      if (attachment) {
        attachments.push({
          ...attachment,
          url: toProxyUrl(attachment.url, resolved?.aesKeyBase64 || "", resolved?.contentType || ""),
        });
      } else {
        textParts.push(`[文件] ${fileName}`.trim());
      }
      continue;
    }
    if (item.type === MessageItemType.VIDEO) {
      const resolved = resolveInboundMedia(item, {
        cdnBaseUrl: getActiveCdnBaseUrl(),
      });
      const attachment = createAttachment("video", "视频", resolved?.url, {
        posterUrl: item.video_item?.thumb_url ? toProxyUrl(item.video_item.thumb_url) : "",
      });
      if (attachment) {
        attachments.push({
          ...attachment,
          url: toProxyUrl(attachment.url, resolved?.aesKeyBase64 || "", resolved?.contentType || "video/mp4"),
        });
      } else {
        textParts.push("[视频]");
      }
      continue;
    }
    if (item.type === MessageItemType.VOICE) {
      const resolved = resolveInboundMedia(item, {
        cdnBaseUrl: getActiveCdnBaseUrl(),
      });
      const attachment = createAttachment("audio", "语音", resolved?.url);
      if (attachment) {
        attachments.push({
          ...attachment,
          url: toProxyUrl(attachment.url, resolved?.aesKeyBase64 || "", resolved?.contentType || "audio/mpeg"),
        });
      }
      textParts.push(item.voice_item?.text ? `[语音] ${item.voice_item.text}` : "[语音]");
    }
  }

  return {
    text: textParts.join("\n").trim(),
    attachments,
  };
}

function getAccountSummary(account) {
  return {
    accountId: account.accountId,
    rawAccountId: account.rawAccountId || account.accountId,
    userId: account.userId || "",
    label: accountDisplayName(account),
    savedAt: account.savedAt || "",
    isActive: account.accountId === runtime.activeAccountId,
    hasSavedChats: Boolean((runtime.persisted.chatsByAccount[account.accountId] ?? []).length),
  };
}

function serializeState() {
  const chats = serializeChatMap(runtime.chats);

  return {
    appUrl: APP_URL,
    hostname: os.hostname(),
    serverPid: runtime.serverPid,
    serverStartedAt: runtime.serverStartedAt,
    activeAccountId: runtime.activeAccountId,
    availableAccounts: runtime.accounts.map(getAccountSummary),
    login: runtime.login,
    chats,
  };
}

function setIdleState() {
  if (runtime.accounts.length > 0) {
    setLoginState({
      phase: "idle",
      message: "请选择一个已保存账号继续，或点击“新绑定”生成新的二维码。",
      qrText: "",
      qrImageDataUrl: "",
      accountId: "",
      userId: "",
    });
    return;
  }
  setLoginState({
    phase: "idle",
    message: "当前还没有已保存账号，请点击“新绑定”开始扫码绑定。",
    qrText: "",
    qrImageDataUrl: "",
    accountId: "",
    userId: "",
  });
}

async function clearLegacyStateArtifacts() {
  await fs.rm(legacyAccountsDir, { recursive: true, force: true });
}

async function initializeRuntime() {
  await clearLegacyStateArtifacts();
  runtime.persisted = await readRuntimeState();
  await refreshSavedAccounts();
  clearActiveSession();

  const lastAccountId = runtime.persisted.lastAccountId;
  if (lastAccountId && loadStoredAccount(lastAccountId)) {
    try {
      await activateAccount(lastAccountId, {
        message: "正在恢复上次使用的账号",
      });
    } catch (error) {
      console.error("恢复上次账号失败:", error);
      clearActiveSession();
      setIdleState();
    }
  } else {
    setIdleState();
  }

  schedulePersistRuntimeState();
}

async function handleQrCode(url, runId) {
  if (!isActiveBindingRun(runId)) {
    return;
  }
  const qrOptions = {
    errorCorrectionLevel: "M",
    margin: 1,
  };
  const qrImageDataUrl = await QRCode.toDataURL(url, {
    ...qrOptions,
    width: 280,
  });
  const terminalQr = await QRCode.toString(url, {
    ...qrOptions,
    small: true,
    type: "terminal",
  });
  setLoginState({
    phase: "waiting",
    message: "请使用微信扫描二维码完成绑定",
    qrText: url,
    qrImageDataUrl,
  });
  console.log("\n请使用微信扫码绑定：\n");
  console.log(terminalQr);
  console.log(`二维码原始链接：${url}`);
  console.log(`\n如果终端二维码显示不完整，请在浏览器打开：${APP_URL}\n`);
}

function handleStatusChange(status, runId) {
  if (!isActiveBindingRun(runId)) {
    return;
  }
  const messageMap = {
    waiting: "等待扫码中",
    scanned: "已扫码，请在微信上确认",
    expired: "二维码已过期，正在刷新",
    refreshing: "二维码刷新中",
  };
  setLoginState({
    phase: "waiting",
    message: messageMap[status] || "等待绑定中",
  });
}

async function activateAccount(accountId, options = {}) {
  const runId = ++runtime.bindingRunId;
  const account = loadStoredAccount(accountId);
  if (!account) {
    throw new Error("未找到指定的已保存账号");
  }

  runtime.client = null;
  runtime.loginSession = null;
  runtime.polling = false;
  runtime.activeAccountId = account.accountId;
  loadChatsForAccount(account.accountId);
  runtime.persisted.lastAccountId = account.accountId;
  runtime.persisted.cursorsByAccount[account.accountId] =
    runtime.persisted.cursorsByAccount[account.accountId] || "";
  schedulePersistRuntimeState();

  setLoginState({
    phase: "starting",
    message: options.message || "正在恢复本地绑定账号",
    qrText: "",
    qrImageDataUrl: "",
    accountId: account.accountId,
    userId: account.userId || "",
  });

  const client = WxLinkClient.fromAccount({
    token: account.token,
    baseUrl: account.baseUrl || DEFAULT_BASE_URL,
    cdnBaseUrl: account.cdnBaseUrl || DEFAULT_CDN_BASE_URL,
  });
  if (!isActiveBindingRun(runId)) {
    return;
  }

  runtime.client = client;
  setLoginState({
    phase: "bound",
    message: "已恢复本地绑定，可以继续聊天",
    qrText: "",
    qrImageDataUrl: "",
    accountId: account.accountId,
    userId: account.userId || "",
  });

  if (account.userId) {
    ensureChat(account.userId, "已绑定微信");
  }

  void startPollingLoop(client, runId, account.accountId);
}

async function startBindingFlow() {
  const runId = ++runtime.bindingRunId;
  try {
    clearActiveSession();
    setLoginState({
      phase: "starting",
      message: "正在申请二维码",
      qrText: "",
      qrImageDataUrl: "",
      accountId: "",
      userId: "",
    });

    runtime.loginSession = await createQrLoginSession();
    if (!isActiveBindingRun(runId) || !runtime.loginSession) {
      return;
    }

    await handleQrCode(runtime.loginSession.qrcodeUrl, runId);
    handleStatusChange("waiting", runId);

    const deadline = Date.now() + 480_000;
    while (Date.now() < deadline && runtime.loginSession) {
      const result = await pollQrLoginSession({
        session: runtime.loginSession,
      });
      if (!isActiveBindingRun(runId)) {
        return;
      }

      runtime.loginSession = result.session;

      switch (result.status) {
        case "wait":
          handleStatusChange("waiting", runId);
          break;
        case "scaned":
        case "scaned_but_redirect":
          handleStatusChange("scanned", runId);
          break;
        case "expired":
          if (result.done) {
            throw new Error(result.message);
          }
          await handleQrCode(result.session.qrcodeUrl, runId);
          handleStatusChange("refreshing", runId);
          break;
        case "confirmed": {
          if (!result.connected || !result.botToken || !result.accountId) {
            throw new Error(result.message || "绑定失败");
          }
          const account = saveAccountFromLogin(result);
          runtime.loginSession = null;
          await refreshSavedAccounts();
          await activateAccount(account.accountId, {
            message: "绑定成功，正在恢复会话",
          });
          if (account.userId) {
            pushMessage(account.userId, {
              role: "system",
              text: `绑定成功，当前账号：${account.accountId}`,
            });
          }
          return;
        }
      }
    }

    throw new Error("登录超时，请重试。");
  } catch (error) {
    if (!isActiveBindingRun(runId)) {
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    clearActiveSession();
    await refreshSavedAccounts();
    setLoginState({
      phase: "error",
      message: `绑定失败：${message}`,
      qrText: "",
      qrImageDataUrl: "",
      accountId: "",
      userId: "",
    });
    console.error("绑定失败:", error);
  }
}

async function startPollingLoop(client, runId, accountId) {
  if (!client || runtime.polling) {
    return;
  }
  runtime.polling = true;
  let cursor = String(runtime.persisted.cursorsByAccount[accountId] || "");

  while (
    runtime.client === client &&
    runtime.activeAccountId === accountId &&
    isActiveBindingRun(runId)
  ) {
    try {
      const updates = await client.poll(cursor);
      if (runtime.client !== client || runtime.activeAccountId !== accountId || !isActiveBindingRun(runId)) {
        break;
      }
      cursor = updates.nextCursor;
      persistActiveCursor(cursor);

      for (const msg of updates.msgs ?? []) {
        const peerId = msg.from_user_id || msg.to_user_id;
        if (!peerId) {
          continue;
        }
        const chat = ensureChat(peerId, peerId === runtime.login.userId ? "已绑定微信" : "");
        if (msg.context_token) {
          chat.lastContextToken = msg.context_token;
          persistActiveChats();
        }
        const payload = buildMessagePayload(msg.item_list);
        pushMessage(peerId, {
          role: "wx",
          text: payload.text || (payload.attachments.length ? "" : "[空消息]"),
          attachments: payload.attachments,
          meta: {
            messageId: msg.message_id,
            contextToken: msg.context_token || "",
          },
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("轮询消息失败:", error);
      if (runtime.client !== client || runtime.activeAccountId !== accountId || !isActiveBindingRun(runId)) {
        break;
      }
      setLoginState({
        message: `消息轮询异常：${message}`,
      });
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  if (runtime.client === client) {
    runtime.polling = false;
  }
}

async function sendTextMessage(peerId, text) {
  if (!runtime.client) {
    throw new Error("当前还没有完成绑定");
  }

  const chat = ensureChat(peerId, peerId === runtime.login.userId ? "已绑定微信" : "");
  const contextToken = chat.lastContextToken || undefined;

  await runtime.client.sendText({
    toUserId: peerId,
    text,
    contextToken,
  });

  pushMessage(peerId, {
    role: "web",
    text,
    meta: {
      contextToken: contextToken || "",
      warning: contextToken ? "" : "当前没有 contextToken，首次主动发送可能失败",
    },
  });
}

async function sendImageMessage(peerId, filePath, originalName, text = "") {
  if (!runtime.client) {
    throw new Error("当前还没有完成绑定");
  }

  const chat = ensureChat(peerId, peerId === runtime.login.userId ? "已绑定微信" : "");
  const contextToken = chat.lastContextToken || undefined;

  await runtime.client.sendImage({
    toUserId: peerId,
    filePath,
    text: text || undefined,
    contextToken,
  });

  pushMessage(peerId, {
    role: "web",
    text,
    attachments: [
      {
        type: "image",
        name: originalName || path.basename(filePath),
        url: `/media/${encodeURIComponent(path.basename(filePath))}`,
      },
    ],
    meta: {
      contextToken: contextToken || "",
      warning: contextToken ? "" : "当前没有 contextToken，首次主动发送可能失败",
    },
  });
}

const app = express();
app.use(express.json());
app.use(express.static(publicDir));
app.use("/media", express.static(uploadRoot));

app.get("/api/state", (_req, res) => {
  res.json(serializeState());
});

app.get("/api/media-proxy", async (req, res) => {
  const remoteUrl = String(req.query?.url || "").trim();
  const aesKeyBase64 = String(req.query?.aesKey || "").trim();
  const fallbackType = String(req.query?.contentType || "").trim() || "application/octet-stream";
  if (!remoteUrl) {
    res.status(400).send("url 不能为空");
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(remoteUrl);
  } catch {
    res.status(400).send("url 非法");
    return;
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    res.status(400).send("仅支持 http/https");
    return;
  }

  try {
    const downloaded = await downloadResolvedInboundMedia(
      {
        type: "file",
        url: parsedUrl.toString(),
        aesKeyBase64: aesKeyBase64 || undefined,
        contentType: fallbackType,
      },
      {
        fetchImpl: fetch,
      },
    );
    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("Content-Type", downloaded.contentType || fallbackType);
    res.send(downloaded.buffer);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).send(`远程媒体获取失败：${message}`);
  }
});

app.post("/api/use-account", async (req, res) => {
  const accountId = String(req.body?.accountId || "").trim();
  if (!accountId) {
    res.status(400).json({ ok: false, error: "accountId 不能为空" });
    return;
  }

  try {
    await activateAccount(accountId);
    await refreshSavedAccounts();
    res.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    clearActiveSession();
    await refreshSavedAccounts();
    setIdleState();
    res.status(500).json({ ok: false, error: message });
  }
});

app.post("/api/send", async (req, res) => {
  const peerId = String(req.body?.peerId || "").trim();
  const text = String(req.body?.text || "").trim();

  if (!peerId) {
    res.status(400).json({ ok: false, error: "peerId 不能为空" });
    return;
  }
  if (!text) {
    res.status(400).json({ ok: false, error: "text 不能为空" });
    return;
  }

  try {
    await sendTextMessage(peerId, text);
    res.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    pushMessage(peerId, {
      role: "system",
      text: `发送失败：${message}`,
    });
    res.status(500).json({ ok: false, error: message });
  }
});

app.post("/api/send-image", upload.single("image"), async (req, res) => {
  const peerId = String(req.body?.peerId || "").trim();
  const text = String(req.body?.text || "").trim();

  if (!peerId) {
    res.status(400).json({ ok: false, error: "peerId 不能为空" });
    return;
  }
  if (!req.file?.path) {
    res.status(400).json({ ok: false, error: "请先选择图片文件" });
    return;
  }

  try {
    await sendImageMessage(
      peerId,
      req.file.path,
      req.file.originalname || path.basename(req.file.path),
      text,
    );
    res.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    pushMessage(peerId, {
      role: "system",
      text: `发送图片失败：${message}`,
    });
    res.status(500).json({ ok: false, error: message });
  }
});

app.post("/api/rebind", async (_req, res) => {
  clearActiveSession();
  setLoginState({
    phase: "starting",
    message: "正在准备新的绑定二维码",
    qrText: "",
    qrImageDataUrl: "",
    accountId: "",
    userId: "",
  });
  void startBindingFlow();
  res.json({ ok: true });
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    res.status(400).json({ ok: false, error: `上传失败：${error.message}` });
    return;
  }
  if (error instanceof Error) {
    res.status(400).json({ ok: false, error: error.message });
    return;
  }
  res.status(500).json({ ok: false, error: "未知上传错误" });
});

await initializeRuntime();

app.listen(PORT, HOST, () => {
  console.log(`wx-link web demo 已启动，请在浏览器访问：${APP_URL}`);
});
