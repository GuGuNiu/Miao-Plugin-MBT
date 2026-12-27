import path from "node:path";
import { fileURLToPath } from "node:url";
import { ProviderPool, loadProviderSpecs } from "./Providers.js";
import { Resolve_Hades } from "../infra/Hades.js";

const _dirname = path.dirname(fileURLToPath(import.meta.url));
const LocalPromptPath = path.join(_dirname, "rule", "Prompt.json");
const Oracle_Max_Attempts = 1;
const Oracle_Timeout_Cap_Ms = 20000;
const Intent_Timeout_Default_Ms = 4500;
const Intent_Min_Tokens = 192;
const Intent_Max_Tokens = 498;
const Intent_Default_Tokens = 192;
const Resolve_Intent_Max_Tokens = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return Intent_Default_Tokens;
  return Math.max(Intent_Min_Tokens, Math.min(Intent_Max_Tokens, Math.floor(numeric)));
};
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
  const baseTimeoutMs = options.timeoutMs ?? api?.timeout_ms ?? 30000;
  const deadlineAt = Number.isFinite(options.deadlineAt) ? options.deadlineAt : null;
  const resolveTimeout = () => {
    let candidate = baseTimeoutMs;
    if (deadlineAt !== null) {
      const remaining = deadlineAt - Date.now();
      if (remaining <= 0) return 0;
      candidate = Math.min(candidate, remaining);
    }
    const floor = deadlineAt !== null ? 50 : 500;
    return Math.max(floor, Math.min(candidate, timeoutCapMs));
  };
  let retryCount = 0;

  const magicWord = provider.decryptKey(api.key_encrypted);
  if (magicWord === null) return { success: false, content: `模型 ${name} 的密钥没读出来`, authError: true, failureKind: "config" };
  if (!magicWord) return { success: false, content: `模型 ${name} 的配置还不全`, authError: true, failureKind: "config" };
  if (!Hermes?.request) return { success: false, content: `模型 ${name} 的网络通道还没准备好`, failureKind: "transport" };

  while (retryCount < maxRetries) {
    retryCount += 1;
    try {
      const timeoutMs = resolveTimeout();
      if (timeoutMs <= 0) return { success: false, content: `模型 ${name} 的请求时间到了`, failureKind: "transport" };
      const extraHeaders = typeof provider.headers === "function" ? provider.headers(providerSpec) : provider.headers;
      const result = await Hermes.request(api.url, {
        method: "POST",
        headers: {
          ...(extraHeaders && typeof extraHeaders === "object" ? extraHeaders : {}),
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
          return { success: false, content: `模型 ${name} 登录验证没通过`, authError: true, failureKind: "http" };
        }
        if (status) {
          return { success: false, content: `模型 ${name} 请求没成功（HTTP ${status}）`, failureKind: "http" };
        }
        return { success: false, content: `模型 ${name} 连不上：${result?.error?.message ?? "网络请求没成功"}`, failureKind: "transport" };
      }

      const responseData = typeof result.body === "string" ? JSON.parse(result.body) : result.body;
      const parsed = provider.parseResponse(responseData);
      if (parsed && typeof parsed === "object" && parsed.success !== true && !parsed.failureKind) {
        parsed.failureKind = parsed.providerError === true ? "provider" : "http";
      }
      return parsed;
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
      return { success: false, content: `模型 ${name} 连不上：${message}`, failureKind: "transport" };
    }
  }
  return { success: false, content: `模型 ${name} 重试多次还是没响应`, failureKind: "transport" };
}

const Builtin_Task_Spec_Table = {
  intent: {
    mode: "intent",
    responseType: "json",
    maxTokens: Intent_Default_Tokens,
    temperature: 0,
    topP: 0.1,
    stopWords: [],
    enableWebSearch: false,
    jsonMode: true,
    timeoutMs: Intent_Timeout_Default_Ms,
    confidenceThreshold: 0.72,
    maxProviderAttempts: 3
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
  const { Ananke, Nomos, Hermes = null, Cerberus = null, getCore = null, fallbackConfig = null, poolSource = null, specLoader = null } = ctx;

  const Run_Llm_Scheduled = (spec, fn) => {
    const schedule = Cerberus?.getInstance?.()?.schedule;
    if (typeof schedule === "function") {
      return schedule(spec, fn);
    }
    return fn({ signal: spec?.signal ?? null });
  };

  let _pool = null;
  let _lastMagpiePool = null;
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

  const Use_Model_Gateway = () => typeof poolSource !== "function" && typeof specLoader !== "function";

  const Get_Magpie_Runtime = () => {
    if (!Use_Model_Gateway()) return null;
    try {
      const core = typeof getCore === "function" ? getCore() : null;
      return core?.MagpieRuntime ?? null;
    } catch {
      return null;
    }
  };

  async function getLocalPool(Hades) {
    if (_pool) return _pool;

    _pool = ProviderPool(Hades);
    const specs = typeof specLoader === "function" ? await specLoader(Hades) : await loadProviderSpecs(Hades);

    for (const spec of Array.isArray(specs) ? specs : []) {
      if (spec?.enabled === false) continue;
      _pool.register(spec);
    }

    return _pool;
  }

  const Has_Image_Messages = (messages = []) =>
    Array.isArray(messages) &&
    messages.some(
      (message) =>
        Array.isArray(message?.content) &&
        message.content.some((part) => part && (part.type === "image_url" || part.type === "input_image" || part.type === "image" || part.image_url))
    );

  function getMagpiePool(Hades, options = {}) {
    if (!Use_Model_Gateway()) return null;
    const runtime = Get_Magpie_Runtime();
    if (!runtime || typeof runtime.resolvePoolSpecs !== "function") return null;
    let specs = null;
    try {
      specs = runtime.resolvePoolSpecs(options.requireImage ? { requireImage: true } : undefined);
    } catch {
      return null;
    }
    if (!Array.isArray(specs) || specs.length === 0) return null;
    const pool = ProviderPool(Hades);
    for (const spec of specs) {
      if (spec?.enabled === false || !spec?.provider) continue;
      pool.register(spec);
    }
    if (pool.size() === 0) return null;
    _lastMagpiePool = pool;
    return { runtime, pool };
  }

  async function getPool(Hades) {
    if (typeof poolSource === "function") {
      return await poolSource(Hades);
    }
    return await getLocalPool(Hades);
  }

  async function invokePool(pool, buildRequest, callOptions, Hades, inspectContent = null) {
    const configuredAttempts = Number(callOptions.maxProviderAttempts ?? pool.size());
    const maxAttempts = Math.min(pool.size(), Number.isFinite(configuredAttempts) ? Math.max(1, Math.floor(configuredAttempts)) : pool.size());
    const attemptedNames = new Set();
    let lastError = "原因还不清楚";
    let lastFailureKind = "provider";
    let semanticFailure = null;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const providerSpec = pool.next(attemptedNames);
      if (!providerSpec) break;
      const { provider, model, name } = providerSpec;
      attemptedNames.add(name);
      const startedAt = Date.now();
      const requestBody = buildRequest(provider, model ?? {}, name);
      const result = await callProvider(providerSpec, requestBody, Hades, Hermes, callOptions);
      const latencyMs = Date.now() - startedAt;

      if (!result.success) {
        pool.markFailed(name);
        lastError = result.content;
        lastFailureKind = result.providerError === true ? "provider" : result.failureKind || "provider";
        continue;
      }

      pool.markSuccess(name, latencyMs);
      if (typeof inspectContent !== "function") {
        return { ok: true, content: result.content, provider: name };
      }

      const inspected = inspectContent(result.content);
      if (inspected?.ok) {
        return { ok: true, data: inspected.data, provider: name };
      }

      semanticFailure = {
        ok: false,
        reason: inspected?.reason ?? "validation_failed",
        provider: name,
        ...(inspected?.reason === "invalid_json" ? { raw: result.content } : {}),
        ...(Number.isFinite(inspected?.confidence) ? { confidence: inspected.confidence } : {})
      };
    }

    if (semanticFailure) return { ...semanticFailure, failureKind: "semantic" };
    return {
      ok: false,
      content: lastError,
      reason: lastFailureKind === "transport" ? "gateway_failed" : "provider_failed",
      failureKind: lastFailureKind
    };
  }

  async function invokeWithFallback(buildRequest, callOptions, Hades, inspectContent = null) {
    if (!Use_Model_Gateway()) {
      const pool = await getPool(Hades);
      if (!pool || pool.size() === 0) return { ok: false, reason: "no_provider", content: "没有可用的模型" };
      return await invokePool(pool, buildRequest, callOptions, Hades, inspectContent);
    }

    const startedAt = Date.now();
    const capMs = Number(callOptions.timeoutCapMs ?? Oracle_Timeout_Cap_Ms);
    const requested = Number(callOptions.timeoutMs ?? 10000);
    const overallMs = Math.max(500, Math.min(Number.isFinite(requested) ? requested : 10000, capMs));
    const deadlineAt = startedAt + overallMs;
    let lastOutcome = null;
    let gatewayTried = false;
    const gateway = getMagpiePool(Hades, { requireImage: callOptions.requireImage === true });

    if (gateway) {
      gatewayTried = true;
      const gatewayAttempts = Math.max(1, Math.min(gateway.pool.size(), Number(callOptions.gatewayMaxAttempts ?? 1) || 1));
      const gatewayDeadline = callOptions.requireImage === true ? deadlineAt : startedAt + Math.min(overallMs, Math.max(300, Math.floor(overallMs * 0.55)));
      const gatewayOptions = {
        ...callOptions,
        maxProviderAttempts: gatewayAttempts,
        timeoutMs: overallMs,
        timeoutCapMs: Math.min(capMs, overallMs),
        deadlineAt: gatewayDeadline
      };
      const outcome = await invokePool(gateway.pool, buildRequest, gatewayOptions, Hades, inspectContent);
      if (outcome?.ok) {
        gateway.runtime.markSuccess?.();
        return outcome;
      }
      if (outcome?.reason === "gateway_failed" || ["transport", "http", "semantic"].includes(outcome?.failureKind)) {
        gateway.runtime.markFailure?.(outcome?.reason ?? outcome?.content ?? "magpie_failed");
      }
      lastOutcome = outcome;
    }

    const localPool = await getLocalPool(Hades);
    if (callOptions.requireImage === true) {
      return lastOutcome ?? { ok: false, reason: "no_vision_provider", content: "没有可用的视觉模型" };
    }
    if (!localPool || localPool.size() === 0) {
      return lastOutcome ?? { ok: false, reason: "no_provider", content: "没有可用的模型" };
    }
    if (gatewayTried && Date.now() >= deadlineAt) {
      return lastOutcome ?? { ok: false, content: "模型请求时间到了" };
    }
    const localOptions = gatewayTried ? { ...callOptions, timeoutCapMs: capMs, deadlineAt } : callOptions;
    return await invokePool(localPool, buildRequest, localOptions, Hades, inspectContent);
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

    const prompt = Build_Diagnosis_Prompt(promptConfig.system, operationName, error, context);
    const outcome = await Run_Llm_Scheduled(
      { channel: "llm_agent", priority: "P2", kind: "oracle_consult" },
      () =>
        invokeWithFallback(
          (provider, model) => provider.buildBody(model, promptConfig, prompt),
          { timeoutMs: Oracle_Timeout_Cap_Ms },
          Hades
        )
    );

    if (outcome?.reason === "no_provider") return "云露分析没做成：没有可用的 AI 模型。";
    if (outcome?.ok) {
      return Sanitize_Diagnosis_Text(outcome.content);
    }

    return `云露分析没做成：所有 AI 模型都没法用。最后一次报错：${outcome?.content ?? "原因还不清楚"}`;
  }

  async function executeTask(taskTypeOrSpec, payload = {}, options = {}) {
    const spec = resolveTaskSpec(taskTypeOrSpec);
    const Hades = Resolve_Hades(ctx, options.logger);
    const skipBreaker = options.skipBreaker === true;

    const cacheKey = options.cacheKey ?? spec.cacheKey?.(payload, options) ?? "";
    const cached = readCache(cacheKey);
    if (cached) return { ...cached, cached: true };

    if (!skipBreaker && breakerOpenUntil > Date.now()) {
      return { ok: false, reason: "circuit_open" };
    }

    const runCore = async () => {
      const systemPrompt = typeof spec.systemPrompt === "function" ? spec.systemPrompt(payload, options) : spec.systemPrompt ?? options.systemPrompt ?? "";
      const userPrompt = typeof spec.buildPrompt === "function" ? spec.buildPrompt(payload, options) : String(payload?.text ?? payload ?? "");
      const requestedMaxTokens = options.maxTokens ?? spec.maxTokens;
      const resolvedMaxTokens = spec.mode === "intent" ? Resolve_Intent_Max_Tokens(requestedMaxTokens) : requestedMaxTokens;
      const bodyOptions = {
        systemPrompt,
        messages: options.messages,
        maxTokens: resolvedMaxTokens,
        temperature: options.temperature ?? spec.temperature,
        topP: options.topP ?? spec.topP,
        stopWords: options.stopWords ?? spec.stopWords ?? [],
        enableWebSearch: options.enableWebSearch ?? spec.enableWebSearch ?? false,
        jsonMode: (options.responseType ?? spec.responseType) === "json" && (options.jsonMode ?? spec.jsonMode) !== false
      };

      const callOptions = {
        timeoutMs: options.timeoutMs ?? spec.timeoutMs ?? Intent_Timeout_Default_Ms,
        timeoutCapMs: options.timeoutCapMs ?? spec.timeoutCapMs ?? Oracle_Timeout_Cap_Ms,
        maxProviderAttempts: options.maxProviderAttempts ?? spec.maxProviderAttempts,
        gatewayMaxAttempts: options.gatewayMaxAttempts,
        requireImage: options.requireImage === true || Has_Image_Messages(bodyOptions.messages),
        skipBreaker
      };

      const Inspect_Content = (content) => {
        const expectsJson = (options.responseType ?? spec.responseType) === "json";
        const parsedRaw = expectsJson ? Extract_Json_Payload(content) : Strip_Think_Tags(content);
        if (expectsJson && (!parsedRaw || typeof parsedRaw !== "object")) {
          return { ok: false, reason: "invalid_json" };
        }

        const customResult =
          typeof spec.parse === "function"
            ? spec.parse(parsedRaw, payload, options)
            : typeof spec.validate === "function"
              ? spec.validate(parsedRaw, payload, options)
              : { ok: true, data: parsedRaw };

        if (!customResult?.ok) {
          return { ok: false, reason: customResult?.reason ?? "validation_failed" };
        }

        if (spec.mode === "intent") {
          const confidence = Number(customResult.data?.confidence ?? 1);
          const minConfidence = options.confidenceThreshold ?? spec.confidenceThreshold ?? 0.72;
          if (!Number.isFinite(confidence) || confidence < minConfidence) {
            return { ok: false, reason: "low_confidence", confidence };
          }
        }
        return { ok: true, data: customResult.data };
      };

      const outcome = await Run_Llm_Scheduled(
        {
          channel: "llm_agent",
          priority: options.priority ?? "P2",
          kind: spec.mode || "llm_task",
          signal: options.signal ?? null
        },
        () =>
          invokeWithFallback(
            (provider, model) => provider.buildBody(model, {}, userPrompt, bodyOptions),
            callOptions,
            Hades,
            Inspect_Content
          )
      );

      if (outcome?.reason === "no_provider") {
        return { ok: false, reason: "no_provider" };
      }
      if (!outcome?.ok) {
        if (skipBreaker) {
          return { ok: false, reason: outcome?.reason || "provider_failed", error: outcome?.content || "模型请求没有成功" };
        }
        if (outcome.reason && outcome.reason !== "provider_failed") {
          breakerFailures = 0;
          breakerOpenUntil = 0;
          return outcome;
        }
        breakerFailures += 1;
        if (breakerFailures >= Task_Breaker_Threshold) {
          breakerOpenUntil = Date.now() + Task_Breaker_Cooldown_Ms;
          Hades?.W?.("语义识别连续多次失败，暂时进入冷却窗口: " + outcome.content);
        }
        return { ok: false, reason: "provider_failed", error: outcome.content };
      }

      breakerFailures = 0;
      breakerOpenUntil = 0;
      const finalResult = { ok: true, data: outcome.data, provider: outcome.provider };
      const ttlMs = options.cacheTTLMs ?? spec.cacheTTLMs ?? Task_Cache_Default_TTL_Ms;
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

    const { Rank_Intent_Commands, Build_Match_Prompt } = await import("./IntentMatcher.js");
    const matchResult = Rank_Intent_Commands(text, intentSpec?.commandCandidates ?? [], {
      limit: options.candidateLimit ?? intentSpec?.candidateLimit,
      minScore: options.candidateMinScore ?? intentSpec?.candidateMinScore
    });
    const mergedSpec = {
      ...Builtin_Task_Spec_Table.intent,
      ...intentSpec,
      mode: "intent",
      responseType: "json"
    };

    const payload = { text, ...(options.context ?? {}) };
    const basePrompt = typeof mergedSpec.buildPrompt === "function" ? mergedSpec.buildPrompt(payload, options) : text;
    mergedSpec.buildPrompt = () => Build_Match_Prompt(text, matchResult, basePrompt);
    const scopeKey = mergedSpec.id ? mergedSpec.id + ":" : "intent:";
    const cacheKey = options.cacheKey ?? scopeKey + text.toLowerCase();
    const intentMaxTokens = Resolve_Intent_Max_Tokens(intentSpec?.maxTokens);
    const res = await executeTask(mergedSpec, payload, { ...options, maxTokens: intentMaxTokens, cacheKey });
    if (!res.ok) return { ...res, localMatch: matchResult };

    const confidence = Number(res.data?.confidence ?? 1);
    const minConfidence = options.confidenceThreshold ?? mergedSpec.confidenceThreshold ?? 0.72;
    if (!Number.isFinite(confidence) || confidence < minConfidence) {
      return { ok: false, reason: "low_confidence", confidence, provider: res.provider, localMatch: matchResult };
    }
    return { ...res, localMatch: matchResult };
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
    const local = _pool?.getStatus?.().map((item) => ({ ...item, source: "local" })) ?? [];
    const gateway = _lastMagpiePool?.getStatus?.().map((item) => ({ ...item, source: "magpie" })) ?? [];
    return [...gateway, ...local];
  }

  function dispose() {
    taskCache.clear();
    inflightMap.clear();
    breakerFailures = 0;
    breakerOpenUntil = 0;
    _pool = null;
    _lastMagpiePool = null;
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