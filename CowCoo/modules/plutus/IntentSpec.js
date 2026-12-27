import { Normalize_Symbol, Sort_Alias_Map } from "./Rule.js";

const Valid_Plutus_Intents = new Set(["help", "chart", "detail", "push_open", "push_close", "push_list", "none"]);
const Write_Plutus_Intents = new Set(["push_open", "push_close"]);
const Sort_By_Enum = ["default", "marketCap", "amount", "gain", "loss"];

const Plutus_System_Prompt = [
  "你是币圈指令解析器，只返回严格 JSON，禁止输出多余解释或 Markdown 代码块。",
  "可用意图 intent：",
  "- help：查看币圈帮助、指令说明、菜单",
  "- chart：全市场行情、涨跌排行、市值排行、成交额排行或指定币种列表（提取 sortBy、topN、symbols）",
  "- detail：查看单个币种行情或详情（提取 symbol）",
  "- push_open：开启群币圈推送（可选 groupId，必须是原文明确给出的 5-12 位群号）",
  "- push_close：关闭或取消群币圈推送（可选 groupId，必须是原文明确给出的 5-12 位群号）",
  "- push_list：查看推送状态、推送列表",
  "- none：与币圈行情、币圈推送无关或完全无法判断",
  "sortBy 枚举：\"default\" | \"marketCap\" | \"amount\" | \"gain\" | \"loss\"（未指定时留空字符串或 default）。",
  "topN 为 1 到 200 的整数，未指定时填 0；symbols 为币种代码数组，symbol 为单币种代码。",
  "所有参数只能来自用户原文，严禁照抄候选示例中的币种、数量或群号；没有明确给出就留空。",
  "返回格式：{\"intent\":\"\",\"confidence\":0.0,\"sortBy\":\"\",\"topN\":0,\"symbols\":[],\"symbol\":\"\",\"groupId\":\"\"}"
].join("\n");

const Clean_Sort = (value) => {
  const text = String(value ?? "").trim();
  if (!text || text === "default") return text === "default" ? "default" : "";
  if (Sort_By_Enum.includes(text)) return text;
  if (Object.hasOwn(Sort_Alias_Map, text)) return Sort_Alias_Map[text];
  return "";
};

const Validate_Plutus_Intent = (raw = {}, payload = {}) => {
  const intent = String(raw?.intent ?? "").trim();
  if (!Valid_Plutus_Intents.has(intent)) return { ok: false, reason: "invalid_intent" };
  const confidence = Number(raw?.confidence ?? 0);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) return { ok: false, reason: "invalid_confidence" };
  if (intent === "none") return { ok: true, data: { intent: "none", confidence } };

  const sortBy = Clean_Sort(raw?.sortBy);
  const numericTopN = Number(raw?.topN ?? 0);
  const topN = Number.isInteger(numericTopN) && numericTopN >= 1 && numericTopN <= 200 ? numericTopN : 0;
  const rawGroupId = String(raw?.groupId ?? "").trim();
  if (rawGroupId && !/^\d{5,12}$/.test(rawGroupId)) return { ok: false, reason: "invalid_group_id" };
  const groupId = rawGroupId;
  const payloadText = String(payload?.text ?? "");
  if (groupId && payloadText && !payloadText.replace(/\s+/g, "").includes(groupId)) {
    return { ok: false, reason: "param_not_in_raw_text" };
  }

  const rawSymbols = Array.isArray(raw?.symbols) ? raw.symbols : [];
  const symbols = [...new Set(rawSymbols.map((item) => Normalize_Symbol(item)).filter(Boolean))].slice(0, 20);
  const symbol = Normalize_Symbol(raw?.symbol) || symbols[0] || "";
  if (intent === "detail" && !symbol) return { ok: false, reason: "missing_detail_symbol" };

  return {
    ok: true,
    data: {
      intent,
      confidence,
      sortBy,
      topN,
      symbols: intent === "detail" ? [symbol] : symbols,
      symbol: symbol || "",
      groupId,
      writeAction: Write_Plutus_Intents.has(intent)
    }
  };
};

const Plutus_Command_Candidates = [
  { intent: "help", command: "#币圈帮助" },
  { intent: "chart", command: "#币圈 涨幅 20" },
  { intent: "chart", command: "#币圈市值前50" },
  { intent: "chart", command: "#币圈 BTC ETH" },
  { intent: "detail", command: "#币圈查看 BTC" },
  { intent: "detail", command: "#BTC行情" },
  { intent: "push_open", command: "#币圈推送开" },
  { intent: "push_close", command: "#币圈推送关" },
  { intent: "push_list", command: "#币圈推送状态" }
];

const Plutus_Intent_Spec = {
  id: "plutus_intent",
  systemPrompt: Plutus_System_Prompt,
  buildPrompt: (payload) => `用户输入：${String(payload?.text ?? "").trim()}`,
  commandCandidates: Plutus_Command_Candidates,
  candidateLimit: 5,
  candidateMinScore: 0.16,
  validate: Validate_Plutus_Intent,
  confidenceThreshold: 0.78,
  maxTokens: 498,
  temperature: 0,
  timeoutMs: 4000,
  cacheTTLMs: 60000
};

export { Plutus_Intent_Spec, Valid_Plutus_Intents, Write_Plutus_Intents, Validate_Plutus_Intent, Plutus_Command_Candidates };
export default {
  Plutus_Intent_Spec,
  Valid_Plutus_Intents,
  Write_Plutus_Intents,
  Validate_Plutus_Intent,
  Plutus_Command_Candidates
};
