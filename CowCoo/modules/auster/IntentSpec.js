const Valid_Auster_Intents = new Set(["place_qualify", "place_plain", "none"]);
const Valid_Admin_Types = new Set(["city", "province", ""]);

const Auster_System_Prompt = [
  "你是天气地名解析器，只返回严格 JSON，禁止输出多余解释。",
  "任务：把用户给出的地名拆成国家/行政区限定词与目标地点，并在需要时补充英文标准地名与国家两位代码。",
  "可用意图 intent：",
  "- place_qualify：地名里带国家、省、州、自治区或地区限定词，或需要将缩写展开并限定国家/地区",
  "- place_plain：地名本身就是一个完整地点名，没有可拆的限定词",
  "- none：无法判断，或与天气地点无关",
  "qualifier 只填国家或行政区名，不要带「的」「里」「那边」这类口头修饰。",
  "place 填被限定的城市或地点名，保留中文或原有常用写法。",
  "englishPlace 仅在海外地名、英文缩写或中文地名可能需要英文检索时填写英文标准城市名（如 Incheon、Sydney、New York），否则留空字符串。",
  "countryCode 填 ISO 两位大写国家代码（如 KR、AU、US、CN），不确定则留空字符串。",
  "adminType：若输入只是省/州/自治区且没有具体城市则填 province，否则填 city。",
  "候选地点只用来判断限定词属于哪个行政区，不要据此改写 place。",
  "返回格式：{\"intent\":\"...\",\"confidence\":0.0-1.0,\"qualifier\":\"\",\"place\":\"\",\"englishPlace\":\"\",\"countryCode\":\"\",\"adminType\":\"city\"}"
].join("\n");

const Clean_Geo_Token = (value) => String(value ?? "").trim().replace(/[\s「」『』《》"'“”‘’·・,，、。]+/g, "");
const Clean_English_Token = (value) => String(value ?? "").trim().replace(/[^A-Za-z0-9\s'-]/g, "").replace(/\s+/g, " ").trim();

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
    return { ok: true, data: { intent: "none", confidence, qualifier: "", place: "", englishPlace: "", countryCode: "", adminType: "" } };
  }
  const place = Clean_Geo_Token(raw.place);
  if (!place || place.length > 64) {
    return { ok: false, reason: "invalid_place" };
  }
  const qualifier = Clean_Geo_Token(raw.qualifier);
  const englishPlace = Clean_English_Token(raw.englishPlace).slice(0, 64);
  const rawCode = String(raw.countryCode ?? "").trim().toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(rawCode) ? rawCode : "";
  const rawAdminType = String(raw.adminType ?? "city").trim().toLowerCase();
  const adminType = Valid_Admin_Types.has(rawAdminType) ? rawAdminType : "city";
  const qualified = Boolean(qualifier) && qualifier !== place && !place.includes(qualifier) && !qualifier.includes(place);
  return {
    ok: true,
    data: {
      intent: qualified || englishPlace || countryCode ? (qualified ? "place_qualify" : intent) : "place_plain",
      confidence,
      qualifier: qualified ? qualifier : "",
      place,
      englishPlace,
      countryCode,
      adminType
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
  timeoutCapMs: 6000,
  maxProviderAttempts: 2,
  cacheTtlMs: 60_000
};

export { Auster_Intent_Spec, Valid_Auster_Intents, Auster_Command_Candidates, Validate_Auster_Intent, Auster_System_Prompt };
export default { Auster_Intent_Spec, Validate_Auster_Intent, Valid_Auster_Intents };
