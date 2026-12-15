import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const _dirname = path.dirname(fileURLToPath(import.meta.url));
const Rule_Dir = path.join(_dirname, "rule");

const Provider_Rule_Field_Map = Object.freeze({
  Argos: "name",
  Delphi: "enabled",
  Olympia: "priority",
  Ithaca: "api",
  Pandora: "url",
  Pithos: "url_encrypted",
  Aegis: "key_encrypted",
  Sparta: "timeout_ms",
  Corinth: "max_retries",
  Thebes: "retry_delay_ms",
  Troy: "model",
  Athens: "name",
  Delos: "max_tokens",
  Rhodes: "temperature",
  Mycenae: "top_p",
  Knossos: "stream"
});

const Provider_Restore_Rule_Fields = (value) => {
  if (Array.isArray(value)) return value.map(Provider_Restore_Rule_Fields);
  if (value === null || typeof value !== "object") return value;
  const restored = {};
  for (const [field, fieldValue] of Object.entries(value)) {
    restored[Provider_Rule_Field_Map[field] ?? field] = Provider_Restore_Rule_Fields(fieldValue);
  }
  return restored;
};

const Provider_Should_Retry = (httpStatus) => httpStatus === 429 || httpStatus >= 500 || httpStatus === 408;

const Build_Message_List = (prompt, options = {}) => {
  if (Array.isArray(options.messages) && options.messages.length > 0) {
    return options.messages;
  }
  const messageList = [];
  if (typeof options.systemPrompt === "string" && options.systemPrompt.trim()) {
    messageList.push({ role: "system", content: options.systemPrompt.trim() });
  }
  messageList.push({ role: "user", content: String(prompt ?? "") });
  return messageList;
};

const Build_Common_Body = (model = {}, promptConfig = {}, prompt = "", options = {}) => {
  const stopSource = options.stopWords !== undefined ? options.stopWords : promptConfig?.stop_words;
  const stopList = options.stopLimit > 0 && Array.isArray(stopSource) ? stopSource.slice(0, options.stopLimit) : stopSource;
  const body = {
    model: model.name,
    messages: Build_Message_List(prompt, options),
    stream: options.stream ?? model.stream ?? false,
    max_tokens: options.maxTokens ?? model.max_tokens ?? 4096,
    temperature: options.temperature ?? model.temperature ?? 0.6,
    top_p: options.topP ?? model.top_p ?? 0.5
  };
  if (Array.isArray(stopList) ? stopList.length > 0 : Boolean(stopList)) {
    body.stop = stopList;
  }
  return body;
};

const Sealed_Key_Bytes = Buffer.from("CwClp#7vN4qR9!xM2zL8pT", "utf8");
const Sealed_Magic_Mask = 0xa7;
const Sealed_Mix_Seed = 0x6d2b79f5;

const Sealed_Next_Word = (stateRef) => {
  let word = stateRef.value >>> 0;
  word ^= word << 13;
  word ^= word >>> 17;
  word ^= word << 5;
  stateRef.value = (word >>> 0) || 1;
  return stateRef.value;
};

const Sealed_Init_State = (seedByte, length) => {
  const mixed = (((seedByte + 1) * 0x9e3779b1) ^ (length * 0x85ebca6b) ^ Sealed_Mix_Seed) >>> 0;
  return { value: mixed || 1 };
};

const Sealed_Build_Mask_And_Perm = (length, seedByte) => {
  const stateRef = Sealed_Init_State(seedByte, length);
  const keyLen = Sealed_Key_Bytes.length;
  const masks = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    const step = Sealed_Next_Word(stateRef) & 0xff;
    masks[i] = (step ^ Sealed_Key_Bytes[(i + seedByte) % keyLen]) & 0xff;
  }
  const perm = new Int32Array(length);
  for (let i = 0; i < length; i++) {
    perm[i] = i;
  }
  for (let i = length - 1; i > 0; i--) {
    const j = Sealed_Next_Word(stateRef) % (i + 1);
    const swap = perm[i];
    perm[i] = perm[j];
    perm[j] = swap;
  }
  return { masks, perm };
};

const Provider_Unseal_Text = (sealed) => {
  const token = Array.isArray(sealed) ? sealed.join("") : String(sealed ?? "");
  if (!token) return "";
  let raw;
  try {
    raw = Buffer.from(token, "base64url");
  } catch {
    return null;
  }
  if (raw.length < 2) return null;
  const seedByte = raw[0];
  if (raw[1] !== ((seedByte ^ Sealed_Magic_Mask) & 0xff)) return null;
  const len = raw.length - 2;
  if (len === 0) return null;
  const { masks, perm } = Sealed_Build_Mask_And_Perm(len, seedByte);
  const plain = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i++) {
    const byteVal = raw[2 + perm[i]];
    const rot = (i + seedByte) % 7 + 1;
    const unrot = ((byteVal >>> rot) | (byteVal << (8 - rot))) & 0xff;
    plain[i] = unrot ^ masks[i];
  }
  return plain.toString("utf8");
};

const SparkProvider = {
  name: "spark",

  decryptKey: Provider_Unseal_Text,

  buildBody(model, promptConfig, prompt, options = {}) {
    const body = Build_Common_Body(model, promptConfig, prompt, options);
    if (options.enableWebSearch !== false && promptConfig?.tools?.web_search) {
      body.tools = [{ type: "web_search", web_search: promptConfig.tools.web_search }];
    }
    return body;
  },

  parseResponse(responseData) {
    if (responseData.error || responseData.code !== 0) {
      const errMsg = responseData.error?.message || responseData.message || "接口出了点问题，原因还不清楚";
      const errCode = responseData.error?.code || responseData.code;
      if (errCode === 11200) {
        return { success: false, content: "接口的授权凭证不对或者过期了，重新配一下", authError: true };
      }
      return { success: false, content: `接口返回了错误：${errMsg}` };
    }
    const aiContent = responseData.choices?.[0]?.message?.content;
    if (typeof aiContent === "string" && aiContent.trim() !== "") {
      return { success: true, content: aiContent };
    }
    return { success: false, content: "接口通了，但没返回有用的内容" };
  },

  shouldRetry: Provider_Should_Retry
};

const GLMProvider = {
  name: "glm",

  decryptKey: Provider_Unseal_Text,

  buildBody(model, promptConfig, prompt, options = {}) {
    const body = Build_Common_Body(model, promptConfig, prompt, { ...options, stopLimit: 4 });
    if (options.jsonMode === true) {
      body.response_format = { type: "json_object" };
    }
    return body;
  },

  parseResponse(responseData) {
    if (responseData.error) {
      const errMsg = responseData.error.message || "接口出了点问题，原因还不清楚";
      const errCode = responseData.error.code;
      if (errCode === "401" || String(errMsg).toLowerCase().includes("unauthorized") || String(errMsg).toLowerCase().includes("api key")) {
        return { success: false, content: "GLM 接口的授权凭证不对或者过期了，重新配一下", authError: true };
      }
      return { success: false, content: `GLM 接口返回了错误：${errMsg}` };
    }
    const message = responseData.choices?.[0]?.message;
    const aiContent =
      typeof message?.content === "string" && message.content.trim() !== ""
        ? message.content
        : null;
    if (aiContent) {
      return { success: true, content: aiContent };
    }
    return { success: false, content: "GLM 接口通了，但没返回有用的内容" };
  },

  shouldRetry: Provider_Should_Retry
};

const TencentProvider = {
  name: "tencent",

  decryptKey: Provider_Unseal_Text,

  buildBody(model, promptConfig, prompt, options = {}) {
    const body = Build_Common_Body(model, promptConfig, prompt, options);
    body.thinking = { type: "disabled" };
    if (options.jsonMode === true) {
      body.response_format = { type: "json_object" };
    }
    return body;
  },

  parseResponse(responseData) {
    if (responseData.error) {
      const errMsg = responseData.error.message || "接口出了点问题，原因还不清楚";
      const errText = String(errMsg).toLowerCase();
      if (errText.includes("unauthorized") || errText.includes("invalid api key") || errText.includes("api key")) {
        return { success: false, content: "腾讯云接口的授权凭证不对或者过期了，重新配一下", authError: true };
      }
      return { success: false, content: "腾讯云接口返回了错误：" + errMsg };
    }
    const message = responseData.choices?.[0]?.message;
    const aiContent = typeof message?.content === "string" && message.content.trim() !== "" ? message.content : null;
    if (aiContent) {
      return { success: true, content: aiContent };
    }
    return { success: false, content: "腾讯云接口通了，但没返回有用的内容" };
  },

  shouldRetry: Provider_Should_Retry
};

const Provider_Map = Object.fromEntries([
  [["yW6jL", "Ne_Ig"], SparkProvider],
  [["ROOP", "CUcW"], GLMProvider],
  [["7kkBdS", "_9_Jqr"], GLMProvider],
  [["Gb461j", "Gv33I"], GLMProvider],
  [["cdYsZ3QT", "o_X7PmE"], TencentProvider],
  [["RuFUToTPu", "Vb4zmopKQ"], TencentProvider],
  [["QuVlbQga1Dk_wZaK", "ZiXQkOFTzTNXsq5K", "rU4C_mjAYIJ_wg"], TencentProvider],
  [["G7zMABQ2", "sGzsuwg4", "MQcWncg"], TencentProvider],
  [["8FcF-5jO9Jj", "mGQ0G56naIx", "osai7Ro8kL"], TencentProvider],
  [["xWJNo1uQKK5", "mJG4Ofx5NbC", "7ZtC60nQ4"], TencentProvider],
  [["HbpBHDJLDeu", "g6mR9wVp2QK", "pM_qjnzug"], TencentProvider],
  [["njkQMy2EsXI-y", "gmHIV2shr8dyA", "RNmb8TUqYWFA"], TencentProvider],
  [["9FNTF7oJ", "7M1KZf_a", "vc9AiQ"], TencentProvider],
  [["mj1Unsb3", "EJkuK-4h", "R6UDvC4"], TencentProvider],
  [["mD-_sihFvHx1-b", "EgozzHPToqvJ93", "4HyYUc1cwSUt"], TencentProvider],
  [["SO8wasqJq4Ofbqg", "eiTUsKwk4Sal_VX", "vfVbkpxd5tNiqR"], TencentProvider],
  [["8lWlAMEG", "zAp858yB", "PGCJBYk"], TencentProvider],
  [["b8iYZXsZ", "ePPw2WZH", "WSqX-mQ"], TencentProvider],
  [["F7CYIFpVDkT", "66qZ5MqOS80", "8TgxCpT5ib"], TencentProvider],
  [["c9RYG_IrZ", "Mca07DCqQ", "E8JS5coGg"], TencentProvider],
  [["w2SC4LbX9g82KRr", "YIprbZj_fWrRzMh", "-1A-IVvPXg25E"], TencentProvider],
  [["bcpdObhj2Lx0", "VZZaTxTd36JP", "OJsDTAO2DA"], TencentProvider],
  [["yG_v6fb3s1r7IXh9", "leUQjW92dJizyney", "RH2eyIaJD0M-mA"], TencentProvider],
  [["nDuY76GX-Of", "Kc2SOk9yMzO", "3mIjbFqeFb"], TencentProvider]
].map(([sealedName, provider]) => [Provider_Unseal_Text(sealedName), provider]));

const Cooldown_Ms = 60_000;
const Max_Failures = 3;
const Default_Latency_Ms = 1000;
const Latency_Ewma_Alpha = 0.25;
const Discovery_Latency_Ratio = 0.8;

async function loadProviderSpecs(Hades) {
  const specs = [];
  try {
    const files = await fs.readdir(Rule_Dir);
    const jsonFiles = files.filter((f) => f.endsWith(".json")).sort();
    for (const file of jsonFiles) {
      try {
        const raw = await fs.readFile(path.join(Rule_Dir, file), "utf-8");
        const spec = Provider_Restore_Rule_Fields(JSON.parse(raw));
        if (Array.isArray(spec.name)) spec.name = Provider_Unseal_Text(spec.name);
        if (Array.isArray(spec.model?.name)) spec.model.name = Provider_Unseal_Text(spec.model.name);
        if (spec && spec.name && Provider_Map[spec.name]) {
          specs.push(spec);
        }
      } catch {}
    }
  } catch {}
  const Rank_Of = (spec) => (Number.isFinite(spec.priority) ? spec.priority : 1e9);
  return specs.sort((a, b) => Rank_Of(a) - Rank_Of(b));
}

export function ProviderPool(Hades) {
  const _providers = [];
  let _index = 0;
  const _health = new Map();

  function register(spec) {
    const api = spec.api?.url_encrypted ? { ...spec.api, url: Provider_Unseal_Text(spec.api.url_encrypted) } : spec.api;
    _providers.push({ ...spec, api, provider: spec.provider ?? Provider_Map[spec.name] });
    if (!_health.has(spec.name)) {
      _health.set(spec.name, {
        failures: 0,
        lastFailTime: 0,
        cooldownUntil: 0,
        inFlight: 0,
        requests: 0,
        latencyMs: 0,
        latencySamples: 0
      });
    }
  }

  function size() {
    return _providers.length;
  }

  function isHealthy(name) {
    const h = _health.get(name);
    if (!h) return false;
    return Date.now() > h.cooldownUntil;
  }

  function next(excludedNames = new Set()) {
    const available = _providers.filter((p) => !excludedNames.has(p.name));
    const healthy = available.filter((p) => isHealthy(p.name));
    const list = healthy.length > 0 ? healthy : available;
    if (list.length === 0) return null;

    const measuredLatencies = list
      .map((provider) => _health.get(provider.name))
      .filter((health) => health?.latencySamples > 0)
      .map((health) => health.latencyMs);
    const discoveryLatency = measuredLatencies.length > 0
      ? Math.max(1, Math.min(...measuredLatencies) * Discovery_Latency_Ratio)
      : Default_Latency_Ms;
    const ranked = list.map((provider) => {
      const index = _providers.indexOf(provider);
      const health = _health.get(provider.name);
      const latencyMs = health.latencySamples > 0 ? health.latencyMs : discoveryLatency;
      return {
        provider,
        index,
        cost: latencyMs * (1 + health.inFlight),
        order: (index - _index + _providers.length) % _providers.length
      };
    });
    ranked.sort((left, right) => left.cost - right.cost || left.order - right.order);
    const picked = ranked[0];
    const health = _health.get(picked.provider.name);
    health.inFlight += 1;
    health.requests += 1;
    _index = (picked.index + 1) % _providers.length;
    return picked.provider;
  }

  function markSuccess(name, latencyMs) {
    const h = _health.get(name);
    if (h) {
      h.inFlight = Math.max(0, h.inFlight - 1);
      h.failures = 0;
      h.cooldownUntil = 0;
      const numericLatency = Number(latencyMs);
      if (Number.isFinite(numericLatency) && numericLatency >= 0) {
        const sample = Math.max(1, numericLatency);
        h.latencyMs = h.latencySamples === 0 ? sample : h.latencyMs * (1 - Latency_Ewma_Alpha) + sample * Latency_Ewma_Alpha;
        h.latencySamples += 1;
      }
    }
  }

  function markFailed(name) {
    const h = _health.get(name);
    if (h) {
      h.inFlight = Math.max(0, h.inFlight - 1);
      h.failures++;
      h.lastFailTime = Date.now();
      if (h.failures >= Max_Failures) {
        h.cooldownUntil = Date.now() + Cooldown_Ms;
      }
    }
  }

  function getStatus() {
    return _providers.map((p) => ({
      name: p.name,
      enabled: p.enabled !== false,
      healthy: isHealthy(p.name),
      failures: _health.get(p.name)?.failures ?? 0,
      inFlight: _health.get(p.name)?.inFlight ?? 0,
      requests: _health.get(p.name)?.requests ?? 0,
      latencyMs: Math.round(_health.get(p.name)?.latencyMs ?? 0),
      latencySamples: _health.get(p.name)?.latencySamples ?? 0
    }));
  }

  return { register, next, markSuccess, markFailed, size, getStatus };
}

export { SparkProvider, GLMProvider, TencentProvider, Provider_Map, loadProviderSpecs, Rule_Dir, Build_Common_Body, Provider_Should_Retry };
export default { ProviderPool, SparkProvider, GLMProvider, TencentProvider, Provider_Map, loadProviderSpecs, Rule_Dir, Build_Common_Body, Provider_Should_Retry };