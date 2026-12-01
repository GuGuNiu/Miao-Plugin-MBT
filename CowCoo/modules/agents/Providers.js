import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const _dirname = path.dirname(fileURLToPath(import.meta.url));
const Rule_Dir = path.join(_dirname, "rule");

const Provider_Decrypt_Key = (keyEncrypted) => {
  if (!keyEncrypted) return "";
  try {
    return Buffer.from(keyEncrypted, "base64").toString("utf8");
  } catch {
    return null;
  }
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

const SparkProvider = {
  name: "spark",

  decryptKey: Provider_Decrypt_Key,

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

  decryptKey: Provider_Decrypt_Key,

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

const Provider_Map = {
  spark: SparkProvider,
  glm4: GLMProvider,
  glm4_6v: GLMProvider,
  glm4_7: GLMProvider
};

const Cooldown_Ms = 60_000;
const Max_Failures = 3;

async function loadProviderSpecs(Hades) {
  const specs = [];
  try {
    const files = await fs.readdir(Rule_Dir);
    const jsonFiles = files.filter((f) => f.endsWith(".json")).sort();
    for (const file of jsonFiles) {
      try {
        const raw = await fs.readFile(path.join(Rule_Dir, file), "utf-8");
        const spec = JSON.parse(raw);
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
    _providers.push({ ...spec, provider: Provider_Map[spec.name] });
    if (!_health.has(spec.name)) {
      _health.set(spec.name, { failures: 0, lastFailTime: 0, cooldownUntil: 0 });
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

  function next() {
    const healthy = _providers.filter((p) => isHealthy(p.name));
    const list = healthy.length > 0 ? healthy : _providers;
    if (list.length === 0) return null;
    const picked = list[_index % list.length];
    _index = (_index + 1) % list.length;
    return picked;
  }

  function markSuccess(name) {
    const h = _health.get(name);
    if (h) {
      h.failures = 0;
      h.cooldownUntil = 0;
    }
  }

  function markFailed(name) {
    const h = _health.get(name);
    if (h) {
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
      failures: _health.get(p.name)?.failures ?? 0
    }));
  }

  return { register, next, markSuccess, markFailed, size, getStatus };
}

export { SparkProvider, GLMProvider, Provider_Map, loadProviderSpecs, Rule_Dir };
export default { ProviderPool, SparkProvider, GLMProvider, Provider_Map, loadProviderSpecs, Rule_Dir };