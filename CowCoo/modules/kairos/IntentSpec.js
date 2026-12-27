const Valid_Kairos_Intents = new Set([
  "help", "quote", "search", "history", "profile", "rank",
  "watch_list", "push_list", "watch_add", "watch_remove", "push_open", "push_close", "none"
]);
const Write_Kairos_Intents = new Set(["watch_add", "watch_remove", "push_open", "push_close"]);
const Kairos_System_Prompt = [
  "你是基金指令解析器，只返回严格 JSON，禁止输出多余解释。",
  "可用意图 intent：",
  "- help：查看基金帮助",
  "- quote：查单只基金净值与估值",
  "- search：按代码、名称或简拼搜索基金",
  "- history：查基金净值走势（提取 code 或 name 或 keyword 与 period）",
  "- profile：查基金档案（提取 code 或 name 或 keyword）",
  "- rank：查基金排行（提取 period）",
  "- watch_list：查看我的自选",
  "- push_list：查看当前群推送状态",
  "- watch_add：添加基金自选（tokens 数组仅填用户原文中的具体 6 位基金代码，禁止填「全部」或候选示例代码）",
  "- watch_remove：删除基金自选（tokens 数组仅填用户原文中的具体 6 位基金代码，禁止填「全部」或候选示例代码）",
  "- push_open：开启当前群基金推送（groupId 可选，仅填用户原文中 5 到 12 位群号）",
  "- push_close：关闭当前群基金推送（groupId 可选，仅填用户原文中 5 到 12 位群号）",
  "- none：无关或无法判断",
  "period 枚举：\"1m\" | \"3m\" | \"6m\" | \"1y\" | \"3y\" | \"all\"。",
  "tokens 仅用于 watch_add 和 watch_remove，且只能来自用户原始输入中的 6 位数字代码；groupId 只能来自用户原始输入。严禁从候选命令里抄参数，候选只用于理解意图。",
  "返回格式：{\"intent\":\"\",\"confidence\":0.0,\"code\":\"\",\"name\":\"\",\"keyword\":\"\",\"period\":\"\",\"tokens\":[],\"groupId\":\"\"}"
].join("\n");

const Clean_Period = (value = "") => {
  const text = String(value ?? "").trim().toLowerCase();
  return ["1m", "3m", "6m", "1y", "3y", "all"].includes(text) ? text : "";
};

const Validate_Kairos_Intent = (raw = {}, payload = {}) => {
  const intent = String(raw?.intent ?? "").trim();
  if (!Valid_Kairos_Intents.has(intent)) return { ok: false, reason: "invalid_intent" };
  const confidence = Number(raw?.confidence ?? 0);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) return { ok: false, reason: "invalid_confidence" };
  if (intent === "none") return { ok: true, data: { intent: "none", confidence } };
  const code = /^\d{6}$/.test(String(raw?.code ?? "").trim()) ? String(raw.code).trim() : "";
  const name = String(raw?.name ?? "").trim();
  const keyword = String(raw?.keyword ?? "").trim();
  const period = Clean_Period(raw?.period);
  const writeAction = Write_Kairos_Intents.has(intent);
  const rawText = String(payload?.text ?? "");
  const compactRaw = rawText.replace(/\s+/g, "");
  if (intent === "quote" && !code && !name && !keyword) return { ok: false, reason: "missing_quote_target" };
  if (intent === "search" && !keyword && !name && !code) return { ok: false, reason: "missing_search_keyword" };
  if (intent === "history" && !code && !name && !keyword) return { ok: false, reason: "missing_history_target" };
  if (intent === "profile" && !code && !name && !keyword) return { ok: false, reason: "missing_profile_target" };
  let tokenList = [];
  if (intent === "watch_add" || intent === "watch_remove") {
    const sourceList = Array.isArray(raw?.tokens) ? raw.tokens : (code ? [code] : []);
    tokenList = [...new Set(sourceList.map((item) => String(item ?? "").trim()).filter(Boolean))];
    if (tokenList.length === 0 || tokenList.length > 20 || tokenList.some((item) => !/^\d{6}$/.test(item))) {
      return { ok: false, reason: "invalid_watch_codes" };
    }
    if (compactRaw && tokenList.some((item) => !compactRaw.includes(item))) {
      return { ok: false, reason: "param_not_in_raw_text" };
    }
  }
  const groupId = String(raw?.groupId ?? "").trim();
  if (groupId && !/^\d{5,12}$/.test(groupId)) return { ok: false, reason: "invalid_group_id" };
  if (groupId && compactRaw && !compactRaw.includes(groupId)) return { ok: false, reason: "param_not_in_raw_text" };
  return {
    ok: true,
    data: {
      intent,
      confidence,
      code,
      name,
      keyword: keyword || name || code,
      period,
      tokenList,
      groupId,
      writeAction
    }
  };
};

const Kairos_Command_Candidates = [
  { intent: "help", command: "#基金 帮助" },
  { intent: "quote", command: "#基金 161725" },
  { intent: "search", command: "#基金 搜索 白酒" },
  { intent: "history", command: "#基金 走势 161725 1y" },
  { intent: "profile", command: "#基金 档案 161725" },
  { intent: "rank", command: "#基金 排行" },
  { intent: "watch_list", command: "#基金 自选" },
  { intent: "push_list", command: "#基金 推送 列表" },
  { intent: "watch_add", command: "#基金 自选 添加 161725" },
  { intent: "watch_remove", command: "#基金 自选 删除 161725" },
  { intent: "push_open", command: "#基金 推送 开启" },
  { intent: "push_close", command: "#基金 推送 关闭" }
];

const Kairos_Intent_Spec = {
  id: "kairos_intent",
  systemPrompt: Kairos_System_Prompt,
  buildPrompt: (payload) => `用户输入：${String(payload?.text ?? "").trim()}`,
  commandCandidates: Kairos_Command_Candidates,
  candidateLimit: 5,
  candidateMinScore: 0.16,
  validate: Validate_Kairos_Intent,
  confidenceThreshold: 0.78,
  maxTokens: 498,
  temperature: 0,
  timeoutMs: 4000,
  cacheTTLMs: 60000
};

export { Kairos_Intent_Spec, Valid_Kairos_Intents, Write_Kairos_Intents, Validate_Kairos_Intent, Kairos_Command_Candidates };
export default { Kairos_Intent_Spec, Valid_Kairos_Intents, Write_Kairos_Intents, Validate_Kairos_Intent, Kairos_Command_Candidates };
