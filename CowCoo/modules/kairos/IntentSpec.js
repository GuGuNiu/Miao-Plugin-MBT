const Valid_Kairos_Intents = new Set(["help", "quote", "search", "history", "profile", "rank", "watch_list", "push_list", "none"]);
const Write_Kairos_Intents = new Set([]);
const Kairos_System_Prompt = [
  "你是基金指令解析器，只返回严格 JSON，禁止输出多余解释。",
  "可用意图 intent：",
  "- help：查看基金帮助",
  "- quote：查单只基金净值与估值",
  "- search：按代码、名称或简拼搜索基金",
  "- history：查基金净值走势（提取 code 或 name 与 period）",
  "- profile：查基金档案（提取 code 或 name）",
  "- rank：查基金排行（提取 period）",
  "- watch_list：查看我的自选",
  "- push_list：查看当前群推送状态",
  "- none：无关或无法判断",
  "period 枚举：\"1m\" | \"3m\" | \"6m\" | \"1y\" | \"3y\" | \"all\"。",
  "返回格式：{\"intent\":\"...\",\"confidence\":0.0-1.0,\"code\":\"\",\"name\":\"\",\"keyword\":\"\",\"period\":\"\"}"
].join("\n");

const Clean_Period = (value = "") => {
  const text = String(value ?? "").trim().toLowerCase();
  return ["1m", "3m", "6m", "1y", "3y", "all"].includes(text) ? text : "";
};

const Validate_Kairos_Intent = (raw = {}) => {
  const intent = String(raw?.intent ?? "").trim();
  if (!Valid_Kairos_Intents.has(intent)) return { ok: false, reason: "invalid_intent" };
  const confidence = Number(raw?.confidence ?? 0);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) return { ok: false, reason: "invalid_confidence" };
  if (intent === "none") return { ok: true, data: { intent: "none", confidence } };
  const code = /^\d{6}$/.test(String(raw?.code ?? "").trim()) ? String(raw.code).trim() : "";
  const name = String(raw?.name ?? "").trim();
  const keyword = String(raw?.keyword ?? "").trim();
  if (intent === "quote" && !code && !name && !keyword) return { ok: false, reason: "missing_quote_target" };
  if (intent === "search" && !keyword && !name && !code) return { ok: false, reason: "missing_search_keyword" };
  if (intent === "history" && !code && !name) return { ok: false, reason: "missing_history_target" };
  if (intent === "profile" && !code && !name) return { ok: false, reason: "missing_profile_target" };
  return { ok: true, data: { intent, confidence, code, name, keyword, period: Clean_Period(raw?.period), writeAction: Write_Kairos_Intents.has(intent) } };
};

const Kairos_Command_Candidates = [
  { intent: "help", command: "#基金 帮助" },
  { intent: "quote", command: "#基金 161725" },
  { intent: "search", command: "#基金 搜索 白酒" },
  { intent: "history", command: "#基金 走势 161725 1y" },
  { intent: "profile", command: "#基金 档案 161725" },
  { intent: "rank", command: "#基金 排行" },
  { intent: "watch_list", command: "#基金 自选" },
  { intent: "push_list", command: "#基金 推送 列表" }
];

const Kairos_Intent_Spec = {
  id: "kairos_intent",
  systemPrompt: Kairos_System_Prompt,
  buildPrompt: (payload) => `用户输入：${String(payload?.text ?? "").trim()}`,
  commandCandidates: Kairos_Command_Candidates,
  candidateLimit: 5,
  candidateMinScore: 0.16,
  validate: Validate_Kairos_Intent,
  confidenceThreshold: 0.8,
  maxTokens: 192,
  temperature: 0,
  timeoutMs: 4000,
  cacheTTLMs: 60000
};

export { Kairos_Intent_Spec, Valid_Kairos_Intents, Write_Kairos_Intents, Validate_Kairos_Intent };
export default { Kairos_Intent_Spec, Validate_Kairos_Intent };
