const Valid_Aphrodite_Intents = new Set(["help", "random", "search", "gallery", "none"]);

const Write_Aphrodite_Intents = new Set();

const Aphrodite_System_Prompt = [
  "你是图站指令解析器，只返回严格 JSON，禁止输出多余解释。",
  "可用意图 intent：",
  "- help：查看图站帮助/指令手册",
  "- random：随机来一份图、看妹子写真类随机请求",
  "- search：搜索图集，提取 keyword 与可选页码 page",
  "- gallery：解析或查看图集画册，提取编号或链接 target、可选 page 和 pageSize",
  "- none：完全无关或无法判断",
  "target 与 keyword 必须来自用户原文，不得照抄候选命令中的编号或关键词。",
  "返回格式：{\"intent\":\"\",\"confidence\":0.0,\"keyword\":\"\",\"target\":\"\",\"page\":0,\"pageSize\":0}"
].join("\n");

const Validate_Aphrodite_Intent = (raw = {}, payload = {}) => {
  const intent = String(raw?.intent ?? "").trim();
  if (!Valid_Aphrodite_Intents.has(intent)) {
    return { ok: false, reason: "invalid_intent" };
  }
  const confidence = Number(raw?.confidence ?? 0);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return { ok: false, reason: "invalid_confidence" };
  }
  if (intent === "none") {
    return { ok: true, data: { intent: "none", confidence } };
  }

  const pageNum = Number(raw?.page ?? 0);
  const page = Number.isFinite(pageNum) && Number.isInteger(pageNum) && pageNum >= 1 ? pageNum : 0;
  const rawSize = raw?.pageSize;
  let pageSize = 0;
  if (rawSize === undefined || rawSize === null || rawSize === "" || Number(rawSize) === 0) {
    pageSize = 0;
  } else {
    const sizeNum = Number(rawSize);
    if (!Number.isInteger(sizeNum) || sizeNum < 6 || sizeNum > 36) {
      return { ok: false, reason: "invalid_page_size" };
    }
    pageSize = sizeNum;
  }

  const payloadText = String(payload?.text ?? "");

  const keyword = String(raw?.keyword ?? "").trim();
  const target = String(raw?.target ?? "").trim();

  if (intent === "search" && (!keyword || keyword.length > 64)) {
    return { ok: false, reason: "missing_search_keyword" };
  }
  if (intent === "gallery") {
    if (!target || target.length > 200) {
      return { ok: false, reason: "missing_target" };
    }
    if (payloadText && !payloadText.includes(target)) {
      return { ok: false, reason: "param_not_in_raw_text" };
    }
  }

  return {
    ok: true,
    data: {
      intent,
      confidence,
      keyword,
      target,
      page,
      pageSize,
      writeAction: Write_Aphrodite_Intents.has(intent)
    }
  };
};

const Aphrodite_Command_Candidates = [
  { intent: "help", command: "#图站帮助" },
  { intent: "random", command: "#图站我要看妹子" },
  { intent: "search", command: "#图站 搜索 白丝" },
  { intent: "gallery", command: "#图站 解析 123 2 24" },
  { intent: "search", command: "#图站搜索白丝 2" }
];

const Aphrodite_Intent_Spec = {
  id: "aphrodite_intent",
  systemPrompt: Aphrodite_System_Prompt,
  buildPrompt: (payload) => `用户输入：${String(payload?.text ?? "").trim()}`,
  commandCandidates: Aphrodite_Command_Candidates,
  candidateLimit: 5,
  candidateMinScore: 0.16,
  validate: Validate_Aphrodite_Intent,
  confidenceThreshold: 0.78,
  maxTokens: 192,
  temperature: 0,
  timeoutMs: 4000,
  cacheTTLMs: 60000
};

export { Aphrodite_Intent_Spec, Valid_Aphrodite_Intents, Write_Aphrodite_Intents, Validate_Aphrodite_Intent, Aphrodite_Command_Candidates };
export default { Aphrodite_Intent_Spec, Validate_Aphrodite_Intent };
