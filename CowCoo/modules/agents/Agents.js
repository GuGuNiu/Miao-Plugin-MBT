import path from "node:path";
import { fileURLToPath } from "node:url";
import { ProviderPool, loadProviderSpecs } from "./Providers.js";
import { Resolve_Hades } from "../infra/Hades.js";

const _dirname = path.dirname(fileURLToPath(import.meta.url));
const LocalPromptPath = path.join(_dirname, "rule", "Prompt.json");
const Oracle_Max_Attempts = 1;
const Oracle_Timeout_Cap_Ms = 20000;
const Intent_Timeout_Default_Ms = 4500;
const Task_Cache_Max_Entries = 128;
const Task_Cache_Default_TTL_Ms = 60_000;
const Task_Breaker_Threshold = 3;
const Task_Breaker_Cooldown_Ms = 30_000;

const Build_Diagnosis_Prompt = (systemTemplate, operationName, error, context) =>
  String(systemTemplate ?? "")
    .replaceAll("${operationName}", operationName)
    .replaceAll("${error.message || 'N/A'}", error?.message ?? "N/A")
    .replaceAll("${error.code || 'N/A'}", error?.code ?? "N/A")
    .replaceAll("${context || '无'}", context || "无");

const Strip_Think_Tags = (content) => {
  if (!content || typeof content !== "string") return "";
  return content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
};

const Sanitize_Diagnosis_Text = (content) => {
  if (!content || typeof content !== "string") return content;
  let text = Strip_Think_Tags(content);
  const markerIdx = text.search(/##\s*核心原因/i);
  if (markerIdx > 0) {
    text = text.slice(markerIdx).trim();
  }
  return text;
};

const Extract_Json_Payload = (content) => {
  const cleaned = Strip_Think_Tags(content);
  if (!cleaned) return null;
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateText = fenceMatch ? fenceMatch[1].trim() : cleaned;
  try {
    return JSON.parse(candidateText);
  } catch {}
  const firstBrace = candidateText.indexOf("{");
  const lastBrace = candidateText.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      return JSON.parse(candidateText.slice(firstBrace, lastBrace + 1));
    } catch {}
  }
  return null;
};

async function callProvider(providerSpec, requestBody, Hades, Hermes, options = {}) {
  const { provider, api, name } = providerSpec;
  const maxRetries = Math.min(options.maxRetries ?? api?.max_retries ?? 2, options.maxAttemptsCap ?? Oracle_Max_Attempts);
  const timeoutCapMs = options.timeoutCapMs ?? Oracle_Timeout_Cap_Ms;
  const timeoutMs = Math.max(500, Math.min(options.timeoutMs ?? api?.timeout_ms ?? 30000, timeoutCapMs));
  let retryCount = 0;

  const magicWord = provider.decryptKey(api.key_encrypted);
  if (magicWord === null) return { success: false, content: `模型 ${name} 的密钥没读出来`, authError: true };
  if (!magicWord) return { success: false, content: `模型 ${name} 的配置还不全`, authError: true };
  if (!Hermes?.request) return { success: false, content: `模型 ${name} 的网络通道还没准备好` };

  while (retryCount < maxRetries) {
    retryCount += 1;
    try {
      const result = await Hermes.request(api.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${magicWord}`
        },
        body: JSON.stringify(requestBody),
        timeout: timeoutMs,
        buffer: false,
        retries: 0
      });
      const status = Number(result?.status) || 0;

      if (!result?.success || status < 200 || status >= 300) {
        const retriable = status ? provider.shouldRetry(status) : result?.error?.retriable === true;
        if (retriable && retryCount < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, (api.retry_delay_ms ?? 500) * retryCount));
          continue;
        }
        if (status === 401) {
          return { success: false, content: `模型 ${name} 登录验证没通过`, authError: true };
        }
        if (status) {
          return { success: false, content: `模型 ${name} 请求没成功（HTTP ${status}）` };
        }
        return { success: false, content: `模型 ${name} 连不上：${result?.error?.message ?? "网络请求没成功"}` };
      }

      const responseData = typeof result.body === "string" ? JSON.parse(result.body) : result.body;
      return provider.parseResponse(responseData);
    } catch (aiError) {
      const message = aiError?.message ?? String(aiError);
      const retriable =
        aiError?.retriable === true ||
        aiError?.name === "AbortError" ||
        aiError?.name === "TimeoutError" ||
        message.includes("network") ||
        message.includes("fetch");
      if (retriable && retryCount < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, (api.retry_delay_ms ?? 500) * retryCount));
        continue;
      }
      return { success: false, content: `模型 ${name} 连不上：${message}` };
    }
  }
  return { success: false, content: `模型 ${name} 重试多次还是没响应` };
}

const Builtin_Task_Spec_Table = {
  intent: {
    mode: "intent",
    responseType: "json",
    maxTokens: 256,
    temperature: 0,
    topP: 0.1,
    stopWords: [],
    enableWebSearch: false,
    jsonMode: true,
    timeoutMs: Intent_Timeout_Default_Ms,
    confidenceThreshold: 0.72
  },
  structured: {
    mode: "structured",
    responseType: "json",
    maxTokens: 512,
    temperature: 0.1,
    topP: 0.3,
    stopWords: [],
    enableWebSearch: false,
    jsonMode: true,
    timeoutMs: 10_000
  },
  text: {
    mode: "text",
    responseType: "text",
    maxTokens: 1024,
    temperature: 0.4,
    topP: 0.5,
    stopWords: [],
    enableWebSearch: false,
    jsonMode: false,
    timeoutMs: 12_000
  }
};

export function Agent(ctx = {}) {
  const { Ananke, Nomos, Hermes = null, fallbackConfig = null, poolSource = null, specLoader = null } = ctx;

  let _pool = null;
  const taskRegistry = new Map();
  const taskCache = new Map();
  const inflightMap = new Map();
  let breakerFailures = 0;
  let breakerOpenUntil = 0;

  async function loadConfig(logger) {
    const Hades = Resolve_Hades(ctx, logger);

    try {
      const raw = await Ananke.readFile(LocalPromptPath, "utf-8");
      if (raw) return JSON.parse(raw);
    } catch {}

    if (Nomos?.getCRPData) {
      try {
        const crppRaw = await Nomos.getCRPData("prompt", Hades);
        if (crppRaw) return JSON.parse(crppRaw);
      } catch {}
    }

    if (typeof fallbackConfig === "function") {
      return await fallbackConfig(Hades);
    }

    return null;
  }

  async function getPool(Hades) {
    if (typeof poolSource === "function") {
      return await poolSource(Hades);
    }
    if (_pool) return _pool;

    _pool = ProviderPool(Hades);
    const specs = typeof specLoader === "function" ? await specLoader(Hades) : await loadProviderSpecs(Hades);

    for (const spec of Array.isArray(specs) ? specs : []) {
      if (spec?.enabled === false) continue;
      _pool.register(spec);
    }

    return _pool;
  }

  async function invokePool(pool, buildRequest, callOptions, Hades) {
    const maxAttempts = pool.size();
    let lastError = "原因还不清楚";

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const providerSpec = pool.next();
      if (!providerSpec) break;
      const { provider, model, name } = providerSpec;
      const requestBody = buildRequest(provider, model ?? {}, name);
      const result = await callProvider(providerSpec, requestBody, Hades, Hermes, callOptions);

      if (result.success) {
        pool.markSuccess(name);
        return { ok: true, content: result.content, provider: name };
      }

      pool.markFailed(name);
      lastError = result.content;
    }

    return { ok: false, content: lastError };
  }

  function readCache(cacheKey) {
    if (!cacheKey) return null;
    const hit = taskCache.get(cacheKey);
    if (!hit) return null;
    if (hit.expireAt <= Date.now()) {
      taskCache.delete(cacheKey);
      return null;
    }
    taskCache.delete(cacheKey);
    taskCache.set(cacheKey, hit);
    return hit.value;
  }

  function writeCache(cacheKey, value, ttlMs) {
    if (!cacheKey || !(ttlMs > 0)) return;
    if (taskCache.size >= Task_Cache_Max_Entries) {
      const oldestKey = taskCache.keys().next().value;
      if (oldestKey !== undefined) taskCache.delete(oldestKey);
    }
    taskCache.set(cacheKey, { value, expireAt: Date.now() + ttlMs });
  }

  function resolveTaskSpec(taskTypeOrSpec) {
    if (typeof taskTypeOrSpec === "string") {
      const registered = taskRegistry.get(taskTypeOrSpec);
      if (registered) return registered;
      return Builtin_Task_Spec_Table[taskTypeOrSpec] ?? Builtin_Task_Spec_Table.text;
    }
    if (taskTypeOrSpec && typeof taskTypeOrSpec === "object") {
      const base = Builtin_Task_Spec_Table[taskTypeOrSpec.mode ?? "text"] ?? Builtin_Task_Spec_Table.text;
      return { ...base, ...taskTypeOrSpec };
    }
    return Builtin_Task_Spec_Table.text;
  }

  async function consult(operationName, error, context, logger) {
    const Hades = Resolve_Hades(ctx, logger);

    const config = await loadConfig(Hades);
    if (!config?.ai_config) return "云露分析没法继续：AI 配置没加载出来。";

    const promptConfig = config.ai_config.prompt;
    if (!promptConfig?.system) return "云露分析没法继续：诊断方案没同步上。";

    const pool = await getPool(Hades);
    if (!pool || pool.size() === 0) return "云露分析没做成：没有可用的 AI 模型。";

    const prompt = Build_Diagnosis_Prompt(promptConfig.system, operationName, error, context);
    const outcome = await invokePool(
      pool,
      (provider, model) => provider.buildBody(model, promptConfig, prompt),
      { timeoutMs: Oracle_Timeout_Cap_Ms },
      Hades
    );

    if (outcome.ok) {
      return Sanitize_Diagnosis_Text(outcome.content);
    }

    return `云露分析没做成：所有 AI 模型都没法用。最后一次报错：${outcome.content}`;
  }

  async function executeTask(taskTypeOrSpec, payload = {}, options = {}) {
    const spec = resolveTaskSpec(taskTypeOrSpec);
    const Hades = Resolve_Hades(ctx, options.logger);

    const cacheKey = options.cacheKey ?? spec.cacheKey?.(payload, options) ?? "";
    const cached = readCache(cacheKey);
    if (cached) return { ...cached, cached: true };

    if (breakerOpenUntil > Date.now()) {
      return { ok: false, reason: "circuit_open" };
    }

    const runCore = async () => {
      const pool = await getPool(Hades);
      if (!pool || pool.size() === 0) {
        return { ok: false, reason: "no_provider" };
      }

      const systemPrompt = typeof spec.systemPrompt === "function" ? spec.systemPrompt(payload, options) : spec.systemPrompt ?? options.systemPrompt ?? "";
      const userPrompt = typeof spec.buildPrompt === "function" ? spec.buildPrompt(payload, options) : String(payload?.text ?? payload ?? "");
      const bodyOptions = {
        systemPrompt,
        messages: options.messages,
        maxTokens: options.maxTokens ?? spec.maxTokens,
        temperature: options.temperature ?? spec.temperature,
        topP: options.topP ?? spec.topP,
        stopWords: options.stopWords ?? spec.stopWords ?? [],
        enableWebSearch: options.enableWebSearch ?? spec.enableWebSearch ?? false,
        jsonMode: (options.responseType ?? spec.responseType) === "json" && (options.jsonMode ?? spec.jsonMode) !== false
      };

      const callOptions = {
        timeoutMs: options.timeoutMs ?? spec.timeoutMs ?? Intent_Timeout_Default_Ms,
        timeoutCapMs: options.timeoutCapMs ?? spec.timeoutCapMs ?? Oracle_Timeout_Cap_Ms
      };

      const outcome = await invokePool(
        pool,
        (provider, model) => provider.buildBody(model, {}, userPrompt, bodyOptions),
        callOptions,
        Hades
      );

      if (!outcome.ok) {
        breakerFailures += 1;
        if (breakerFailures >= Task_Breaker_Threshold) {
          breakerOpenUntil = Date.now() + Task_Breaker_Cooldown_Ms;
          Hades?.W?.("语义识别连续多次失败，暂时进入冷却窗口: " + outcome.content);
        }
        return { ok: false, reason: "provider_failed", error: outcome.content };
      }

      breakerFailures = 0;
      breakerOpenUntil = 0;

      const parsedRaw =
        (options.responseType ?? spec.responseType) === "json"
          ? Extract_Json_Payload(outcome.content)
          : Strip_Think_Tags(outcome.content);

      if ((options.responseType ?? spec.responseType) === "json" && (!parsedRaw || typeof parsedRaw !== "object")) {
        return { ok: false, reason: "invalid_json", raw: outcome.content, provider: outcome.provider };
      }

      const customResult =
        typeof spec.parse === "function"
          ? spec.parse(parsedRaw, payload, options)
          : typeof spec.validate === "function"
            ? spec.validate(parsedRaw, payload, options)
            : { ok: true, data: parsedRaw };

      if (!customResult?.ok) {
        return { ok: false, reason: customResult?.reason ?? "validation_failed", provider: outcome.provider };
      }

      const finalResult = { ok: true, data: customResult.data, provider: outcome.provider };
      const ttlMs = options.cacheTtlMs ?? spec.cacheTtlMs ?? Task_Cache_Default_TTL_Ms;
      writeCache(cacheKey, finalResult, ttlMs);
      return finalResult;
    };

    if (!cacheKey) {
      return await runCore();
    }

    const inflight = inflightMap.get(cacheKey);
    if (inflight) return await inflight;

    const pending = runCore().finally(() => {
      if (inflightMap.get(cacheKey) === pending) inflightMap.delete(cacheKey);
    });
    inflightMap.set(cacheKey, pending);
    return await pending;
  }

  async function classifyIntent(intentSpec, rawText, options = {}) {
    const text = String(rawText ?? "").trim();
    if (!text) return { ok: false, reason: "empty_input" };

    const mergedSpec = {
      ...Builtin_Task_Spec_Table.intent,
      ...intentSpec,
      mode: "intent",
      responseType: "json"
    };

    const scopeKey = mergedSpec.id ? mergedSpec.id + ":" : "intent:";
    const cacheKey = options.cacheKey ?? scopeKey + text.toLowerCase();
    const res = await executeTask(mergedSpec, { text, ...(options.context ?? {}) }, { ...options, cacheKey });
    if (!res.ok) return res;

    const confidence = Number(res.data?.confidence ?? 1);
    const minConfidence = options.confidenceThreshold ?? mergedSpec.confidenceThreshold ?? 0.72;
    if (!Number.isFinite(confidence) || confidence < minConfidence) {
      return { ok: false, reason: "low_confidence", confidence, provider: res.provider };
    }
    return res;
  }

  function registerTask(taskId, taskSpec) {
    if (!taskId || !taskSpec || typeof taskSpec !== "object") return false;
    taskRegistry.set(String(taskId), taskSpec);
    return true;
  }

  function clearCache() {
    taskCache.clear();
  }

  function getPoolStatus() {
    return _pool?.getStatus?.() ?? [];
  }

  function dispose() {
    taskCache.clear();
    inflightMap.clear();
    breakerFailures = 0;
    breakerOpenUntil = 0;
    _pool = null;
  }

  return {
    consult,
    executeTask,
    classifyIntent,
    registerTask,
    clearCache,
    getPoolStatus,
    dispose,
    loadConfig,
    LocalPromptPath
  };
}

export { Extract_Json_Payload, Strip_Think_Tags, Sanitize_Diagnosis_Text, Builtin_Task_Spec_Table };
export default { Agent, Extract_Json_Payload, Strip_Think_Tags, Sanitize_Diagnosis_Text };