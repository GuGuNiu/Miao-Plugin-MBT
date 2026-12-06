const Valid_Auster_Intents = new Set(["place_qualify", "place_plain", "none"]);

const Auster_System_Prompt = [
  "你是天气地名解析器，只返回严格 JSON，禁止输出多余解释。",
  "任务：把用户给出的地名拆成行政区限定词与地点名。",
  "可用意图 intent：",
  "- place_qualify：地名里带国家、省、州、自治区、行政区或方位限定词，需要拆出 qualifier 与 place",
  "- place_plain：地名本身就是一个完整地点名，没有可拆的限定词",
  "- none：无法判断，或与天气地点无关",
  "qualifier 只填国家或行政区名，不要带「的」「里」「那边」这类口头修饰。",
  "place 填被限定的城市或地点名，保留原文字面，不要翻译成英文。",
  "候选地点只用来判断限定词属于哪个行政区，不要据此改写 place。",
  "返回格式：{\"intent\":\"...\",\"confidence\":0.0-1.0,\"qualifier\":\"\",\"place\":\"\"}"
].join("\n");

const Clean_Geo_Token = (value) => String(value ?? "").trim().replace(/[\s「」『』《》"'“”‘’·・,，、。]+/g, "");

const Validate_Auster_Intent = (raw = {}, payload = {}) => {
  const intent = String(raw?.intent ?? "").trim();
  if (!Valid_Auster_Intents.has(intent)) {
    return { ok: false, reason: "invalid_intent" };
  }
  const confidence = Number(raw?.confidence ?? 0);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return { ok: false, reason: "invalid_confidence" };
  }
  if (intent === "none") {
    return { ok: true, data: { intent: "none", confidence, qualifier: "", place: "" } };
  }
  const place = Clean_Geo_Token(raw.place);
  if (!place || place.length > 64) {
    return { ok: false, reason: "invalid_place" };
  }
  const qualifier = Clean_Geo_Token(raw.qualifier);
  const qualified = Boolean(qualifier) && qualifier !== place && !place.includes(qualifier) && !qualifier.includes(place);
  return {
    ok: true,
    data: {
      intent: qualified ? "place_qualify" : "place_plain",
      confidence,
      qualifier: qualified ? qualifier : "",
      place
    }
  };
};

const Auster_Command_Candidates = [
  { intent: "place_qualify", command: "#青海多伦多天气" },
  { intent: "place_qualify", command: "#加拿大多伦多天气" },
  { intent: "place_qualify", command: "#加拿大的多伦多天气" },
  { intent: "place_qualify", command: "#美国加州洛杉矶天气" },
  { intent: "place_qualify", command: "#中国浙江杭州天气" },
  { intent: "place_qualify", command: "#多伦多 加拿大天气" },
  { intent: "place_plain", command: "#多伦多天气" },
  { intent: "place_plain", command: "#上海天气" },
  { intent: "place_plain", command: "#纽约天气" },
  { intent: "place_plain", command: "#哈尔滨天气" },
  { intent: "none", command: "#天气" }
];

const Auster_Intent_Spec = {
  id: "auster_intent",
  systemPrompt: Auster_System_Prompt,
  buildPrompt: (payload) => {
    const text = String(payload?.text ?? "").trim();
    const candidates = Array.isArray(payload?.candidates)
      ? payload.candidates.map((item) => [item?.country, item?.admin1, item?.admin2, item?.name].filter(Boolean).join(" ")).filter(Boolean).slice(0, 5)
      : [];
    return ["用户输入：" + text, "候选地点：" + (candidates.length ? candidates.join("；") : "无")].join("\n");
  },
  commandCandidates: Auster_Command_Candidates,
  candidateLimit: 5,
  candidateMinScore: 0.16,
  validate: Validate_Auster_Intent,
  confidenceThreshold: 0.72,
  maxTokens: 256,
  temperature: 0,
  timeoutMs: 4500,
  cacheTtlMs: 60_000
};

export { Auster_Intent_Spec, Valid_Auster_Intents, Auster_Command_Candidates, Validate_Auster_Intent, Auster_System_Prompt };
export default { Auster_Intent_Spec, Validate_Auster_Intent, Valid_Auster_Intents };
