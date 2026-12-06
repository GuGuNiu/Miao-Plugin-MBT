import { Normalize_Url } from "./UrlNormalizer.js";

const Valid_GitNotice_Intents = new Set([
  "subscribe",
  "unsubscribe",
  "master_notify",
  "event_switch",
  "push_list",
  "help",
  "none"
]);

const Write_GitNotice_Intents = new Set(["subscribe", "unsubscribe", "master_notify", "event_switch"]);

const GitNotice_Event_Aliases = {
  commit: "commit",
  提交: "commit",
  release: "release",
  发布: "release",
  版本: "release",
  pr: "pr",
  pull: "pr",
  pull_request: "pr",
  合并: "pr",
  合并请求: "pr",
  build: "build",
  构建: "build",
  ci: "ci",
  持续集成: "ci",
  流水线: "ci"
};

const GitNotice_System_Prompt = [
  "你是仓库推送指令解析器，只返回严格 JSON，禁止输出多余解释。",
  "可用意图 intent：",
  "- subscribe：订阅/监听 Git 仓库更新（提取 target 仓库地址/别名、groupIds 群号数组）",
  "- unsubscribe：退订/取消监听（提取 target 仓库地址/别名、可选 groupIds、allTargets 布尔）",
  "- master_notify：主人私聊推送开关（提取 enabled 布尔、可选 target 仓库别名）",
  "- event_switch：推送事件开关或查看开关看板（提取可选 eventKind: commit|release|pr|build|ci、allEvents 布尔、enabled 布尔/null）",
  "- push_list：查看已订阅仓库推送列表（提取可选 page 页码）",
  "- help：查看仓库推送帮助手册",
  "- none：与仓库推送无关或无法判断",
  "返回格式：{\"intent\":\"...\",\"confidence\":0.0-1.0,\"target\":\"\",\"groupIds\":[],\"allTargets\":false,\"enabled\":null,\"eventKind\":\"\",\"allEvents\":false,\"page\":1}"
].join("\n");

const Validate_GitNotice_Intent = (raw = {}, payload = {}) => {
  const intent = String(raw?.intent ?? "").trim();
  if (!Valid_GitNotice_Intents.has(intent)) {
    return { ok: false, reason: "invalid_intent" };
  }
  const confidence = Number(raw?.confidence ?? 0);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return { ok: false, reason: "invalid_confidence" };
  }
  if (intent === "none") {
    return { ok: true, data: { intent: "none", confidence } };
  }

  const rawTarget = String(raw?.target ?? "").trim();
  let target = rawTarget;
  if (rawTarget && intent === "subscribe") {
    const normalized = Normalize_Url(rawTarget, { yzPath: payload.yzPath });
    if (normalized.ok) target = normalized.url;
  }

  const groupIds = Array.isArray(raw?.groupIds)
    ? raw.groupIds.map((item) => String(item ?? "").trim()).filter((item) => /^\d{5,12}$/.test(item))
    : [];
  const allTargets = raw?.allTargets === true;
  const enabled = typeof raw?.enabled === "boolean" ? raw.enabled : null;
  const rawEvent = String(raw?.eventKind ?? "").trim().toLowerCase();
  const eventKind = GitNotice_Event_Aliases[rawEvent] ?? "";
  const allEvents = raw?.allEvents === true || rawEvent === "全部" || rawEvent === "all";
  const pageRaw = Number(raw?.page ?? 1);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  if (intent === "unsubscribe" && !target) {
    return { ok: false, reason: "missing_unsubscribe_target" };
  }
  if (intent === "master_notify" && enabled === null) {
    return { ok: false, reason: "missing_master_verb" };
  }

  return {
    ok: true,
    data: {
      intent,
      confidence,
      target,
      groupIds,
      allTargets,
      enabled,
      eventKind,
      allEvents,
      page,
      writeAction: Write_GitNotice_Intents.has(intent) && !(intent === "event_switch" && enabled === null)
    }
  };
};

const GitNotice_Command_Candidates = [
  { intent: "help", command: "#咕咕牛推送帮助" },
  { intent: "help", command: "#仓库推送帮助" },
  { intent: "subscribe", command: "#咕咕牛订阅 https://github.com/yo1001/miao-plugin" },
  { intent: "subscribe", command: "#咕咕牛监听 github.com/vuejs/core 123456" },
  { intent: "unsubscribe", command: "#咕咕牛退订 https://github.com/yo1001/miao-plugin" },
  { intent: "unsubscribe", command: "#咕咕牛取消订阅 miao-plugin" },
  { intent: "master_notify", command: "#咕咕牛主人推送开启" },
  { intent: "master_notify", command: "#咕咕牛主人推送 miao-plugin 关闭" },
  { intent: "event_switch", command: "#咕咕牛订阅事件 commit 开启" },
  { intent: "event_switch", command: "#咕咕牛事件开关 全部 关闭" },
  { intent: "event_switch", command: "#咕咕牛订阅事件" },
  { intent: "push_list", command: "#咕咕牛推送列表" },
  { intent: "push_list", command: "#咕咕牛推送 2" }
];

const GitNotice_Intent_Spec = {
  id: "gitnotice_intent",
  systemPrompt: GitNotice_System_Prompt,
  buildPrompt: (payload) => `用户输入：${String(payload?.text ?? "").trim()}`,
  commandCandidates: GitNotice_Command_Candidates,
  candidateLimit: 5,
  candidateMinScore: 0.16,
  validate: Validate_GitNotice_Intent,
  confidenceThreshold: 0.78,
  maxTokens: 256,
  temperature: 0,
  timeoutMs: 4500,
  cacheTtlMs: 60_000
};

export { GitNotice_Intent_Spec, Valid_GitNotice_Intents, Write_GitNotice_Intents, Validate_GitNotice_Intent };
export default { GitNotice_Intent_Spec, Validate_GitNotice_Intent };
