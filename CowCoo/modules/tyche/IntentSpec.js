import {
  Period_Alias_Map,
  Board_Alias_Map,
  Size_Alias_Map,
  Universe_Alias_Map,
  Index_Alias_Map,
  Market_Alias_Map,
  Normalize_Code
} from "./Rule.js";

const Valid_Tyche_Intents = new Set([
  "help",
  "chart",
  "detail",
  "watch_list",
  "watch_add",
  "watch_remove",
  "push_open",
  "push_close",
  "push_list",
  "none"
]);

const Write_Tyche_Intents = new Set(["watch_add", "watch_remove", "push_open", "push_close"]);

const Tyche_System_Prompt = [
  "你是股票大盘指令解析器，只返回严格 JSON，禁止输出多余解释。",
  "可用意图 intent：",
  "- help：查看大盘帮助/指令手册",
  "- chart：看大盘热力图/指数/板块/市场排行（如 A股、港股、美股、创业板、纳指100、按市值前100）",
  "- detail：查单只股票或指数K线详情（提取 code 或 stockName，及可选 period）",
  "- watch_list：查看我的自选股列表",
  "- watch_add：添加自选股（提取 tokens 数组，支持代码或名称）",
  "- watch_remove：删除自选股（只提取用户明确要删的具体标的 tokens，不要主动用 all:true 清空）",
  "- push_open：开启收盘大盘推送（提取可选 market、groupId）",
  "- push_close：关闭收盘大盘推送（提取可选 market、groupId）",
  "- push_list：查看大盘推送状态",
  "- none：完全无关或无法判断",
  "market 枚举：\"cn\" | \"us\" | \"hk\" | \"all\"；period 枚举：\"1d\" | \"1w\" | \"1m\" | \"3m\" | \"6m\" | \"ytd\" | \"1y\"。",
  "sizeBy 枚举：\"amount\" | \"mktcap\" | \"float\"。",
  "返回格式：{\"intent\":\"...\",\"confidence\":0.0-1.0,\"market\":\"\",\"board\":\"\",\"universe\":\"\",\"indexCode\":\"\",\"sizeBy\":\"\",\"topN\":0,\"code\":\"\",\"stockName\":\"\",\"period\":\"\",\"tokens\":[],\"all\":false,\"groupId\":\"\"}"
].join("\n");

const Clean_Period = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (["1d", "1w", "1m", "3m", "6m", "ytd", "1y"].includes(text.toLowerCase())) return text.toLowerCase();
  return Period_Alias_Map[text] ?? Period_Alias_Map[text.toLowerCase()] ?? "";
};

const Clean_Market = (value, fallback = "cn") => {
  const text = String(value ?? "").trim();
  if (!text) return fallback;
  if (["cn", "us", "hk", "all"].includes(text.toLowerCase())) return text.toLowerCase();
  return Market_Alias_Map[text] ?? Market_Alias_Map[text.toLowerCase()] ?? fallback;
};

const Validate_Tyche_Intent = (raw = {}, payload = {}) => {
  const intent = String(raw?.intent ?? "").trim();
  if (!Valid_Tyche_Intents.has(intent)) {
    return { ok: false, reason: "invalid_intent" };
  }
  const confidence = Number(raw?.confidence ?? 0);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return { ok: false, reason: "invalid_confidence" };
  }
  if (intent === "none") {
    return { ok: true, data: { intent: "none", confidence } };
  }

  const market = Clean_Market(raw.market, "");
  const board = Board_Alias_Map[raw.board] ?? Board_Alias_Map[String(raw.board ?? "").toLowerCase()] ?? (["all", "sh", "sz", "cyb", "kcb", "bj", "hk", "us"].includes(raw.board) ? raw.board : "");
  const sizeBy = Size_Alias_Map[raw.sizeBy] ?? (["amount", "mktcap", "float"].includes(raw.sizeBy) ? raw.sizeBy : "");
  const universe = Universe_Alias_Map[raw.universe] ?? (["ndx100", "sp500", "top500", "top200", "top100"].includes(raw.universe) ? raw.universe : "");
  const indexCode = Index_Alias_Map[raw.indexCode] ?? (raw.indexCode && /^(?:sh|sz|hk|us)[A-Za-z0-9]+$/.test(raw.indexCode) ? raw.indexCode : "");
  const numericTopN = Number(raw.topN ?? 0);
  const topN = Number.isFinite(numericTopN) && numericTopN >= 1 && numericTopN <= 5000 ? Math.floor(numericTopN) : 0;
  const period = Clean_Period(raw.period);
  const groupId = /^\d{5,12}$/.test(String(raw.groupId ?? "").trim()) ? String(raw.groupId).trim() : "";

  const normalizedCode = raw.code ? Normalize_Code(raw.code, { market: market || "cn" }) : null;
  const stockName = String(raw.stockName ?? "").trim();
  if (intent === "detail" && !normalizedCode && !stockName) {
    return { ok: false, reason: "missing_detail_target" };
  }

  const rawTokens = Array.isArray(raw.tokens) ? raw.tokens.map((item) => String(item ?? "").trim()).filter(Boolean) : [];
  const tokenList = raw.all === true ? ["全部"] : rawTokens;
  const compactRaw = String(payload?.text ?? "").replace(/\s+/g, "").toLowerCase();
  if (intent === "watch_add" || intent === "watch_remove") {
    if (raw.all === true) return { ok: false, reason: "watch_all_not_allowed" };
    if (tokenList.length === 0 || tokenList.length > 20) return { ok: false, reason: "missing_watch_tokens" };
    if (tokenList.some((token) => /^(?:全部|所有|all)$/i.test(token))) return { ok: false, reason: "missing_watch_tokens" };
    if (compactRaw && tokenList.some((token) => !compactRaw.includes(token.toLowerCase()))) return { ok: false, reason: "param_not_in_raw_text" };
  }
  if (String(raw.groupId ?? "").trim() && groupId && compactRaw && !compactRaw.includes(groupId)) {
    return { ok: false, reason: "param_not_in_raw_text" };
  }

  return {
    ok: true,
    data: {
      intent,
      confidence,
      market: normalizedCode?.market ?? market,
      board,
      universe,
      indexCode,
      sizeBy,
      topN,
      code: normalizedCode?.code ?? "",
      stockName,
      period,
      tokenList,
      groupId,
      writeAction: Write_Tyche_Intents.has(intent)
    }
  };
};

const Tyche_Command_Candidates = [
  { intent: "help", command: "#大盘帮助" },
  { intent: "help", command: "#华尔街之狼说明" },
  { intent: "chart", command: "#大盘" },
  { intent: "chart", command: "#大盘 A股 成交额 前100" },
  { intent: "chart", command: "#港股 恒生指数" },
  { intent: "chart", command: "#美股 纳指100" },
  { intent: "chart", command: "#大盘 创业板 总市值 前50" },
  { intent: "detail", command: "#大盘查看 贵州茅台 最近7天" },
  { intent: "detail", command: "#大盘详情 600000 一个月" },
  { intent: "detail", command: "#大盘档案 纳斯达克 年初至今" },
  { intent: "watch_list", command: "#大盘自选" },
  { intent: "watch_list", command: "#大盘我的自选列表" },
  { intent: "watch_add", command: "#大盘添加自选 600000 贵州茅台" },
  { intent: "watch_add", command: "#大盘加自选 纳斯达克" },
  { intent: "watch_remove", command: "#大盘删除自选 600000" },
  { intent: "watch_remove", command: "#大盘移除自选 全部" },
  { intent: "push_open", command: "#大盘推送开启" },
  { intent: "push_open", command: "#大盘开启收盘推送 美股" },
  { intent: "push_close", command: "#大盘推送关闭" },
  { intent: "push_close", command: "#大盘取消收盘推送" },
  { intent: "push_list", command: "#大盘推送列表" },
  { intent: "push_list", command: "#大盘播报状态" }
];

const Tyche_Intent_Spec = {
  id: "tyche_intent",
  systemPrompt: Tyche_System_Prompt,
  buildPrompt: (payload) => `用户输入：${String(payload?.text ?? "").trim()}`,
  commandCandidates: Tyche_Command_Candidates,
  candidateLimit: 5,
  candidateMinScore: 0.16,
  validate: Validate_Tyche_Intent,
  confidenceThreshold: 0.78,
  maxTokens: 498,
  temperature: 0,
  timeoutMs: 4500,
  cacheTTLMs: 60_000
};

export { Tyche_Intent_Spec, Valid_Tyche_Intents, Write_Tyche_Intents, Validate_Tyche_Intent };
export default { Tyche_Intent_Spec, Validate_Tyche_Intent };
