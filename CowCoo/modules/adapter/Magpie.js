import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { Build_Common_Body, Provider_Should_Retry } from "../agents/Providers.js";
import { Unseal_Text } from "../infra/Calypso.js";

const Magpie_Base_Prefix = Unseal_Text(["XfqvX4GhH", "SAzp2X7D_", "ZXztRfXw"]);
const Magpie_Chat_Path = Unseal_Text(["Xfps4uhYkP", "3BuJ4ttfbr", "NljhKr8IXg"]);
const Magpie_Loopback_Host = Unseal_Text(["{{SECRET_cvj6u2x1}}", "{{SECRET_4x49tfgc}}"]);

const Magpie_Default_Port = 3425;
const Magpie_App_Id = "cowcoos";
const Magpie_App_Name = "CowCoos";
const Magpie_Token = `magpie-${Magpie_App_Id}`;
const Magpie_Hello_Timeout_Ms = 1500;
const Magpie_Catalog_Timeout_Ms = 3000;
const Magpie_Refresh_Ttl_Ms = 60_000;
const Magpie_Cooldown_Ms = 30_000;
const Magpie_Max_Body_Bytes = 2 * 1024 * 1024;
const Magpie_Default_Max_Models = 8;
const Magpie_Effort_Order = ["none", "off", "disabled", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"];
const Magpie_Effort_Rank = new Map(Magpie_Effort_Order.map((name, index) => [name, index]));
const Magpie_Platform_Enabled = (platform) => platform === "win32" || platform === "darwin";

const Read_Json_File = (filePath) => {
  if (!filePath) return null;
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const Valid_Port = (value) => {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 0;
};

const Read_Settings_Port = () => {
  const base = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  const settings = Read_Json_File(path.join(base, "magpie", "settings.json"));
  return Valid_Port(settings?.port);
};

const Read_Magpie_Config = (getPaths) => {
  const envPath = String(process.env.MAGPIE_CONFIG_PATH || "").trim();
  const paths = typeof getPaths === "function" ? getPaths() : null;
  const filePath = envPath || (paths?.OpsPath ? path.join(paths.OpsPath, "data", "Magpie.json") : "");
  const raw = Read_Json_File(filePath);
  const config = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const requestedPort = Valid_Port(process.env.MAGPIE_PORT) || Valid_Port(config.port) || Read_Settings_Port() || Magpie_Default_Port;
  const maxModels = Number(config.max_models);
  const modelList = Array.isArray(config.models) ? config.models.filter((item) => typeof item === "string" && item.trim()) : [];
  return {
    enabled: config.enabled !== false,
    port: requestedPort,
    model: typeof config.model === "string" ? config.model.trim() : "",
    models: modelList,
    maxModels: Number.isFinite(maxModels) ? Math.max(1, Math.min(32, Math.floor(maxModels))) : Magpie_Default_Max_Models
  };
};

const Normalize_Levels = (raw) => {
  const levels = [];
  const push = (value) => {
    if (typeof value !== "string") return;
    const level = value.trim().toLowerCase();
    if (level && !levels.includes(level)) levels.push(level);
  };
  if (Array.isArray(raw?.supported_reasoning_levels)) {
    for (const entry of raw.supported_reasoning_levels) {
      if (typeof entry === "string") push(entry);
      else if (entry && typeof entry === "object") push(entry.effort ?? entry.level ?? entry.name);
    }
  }
  if (Array.isArray(raw?.reasoning_levels)) {
    for (const entry of raw.reasoning_levels) push(entry);
  }
  return levels;
};

const Lowest_Effort = (levels) => {
  if (!Array.isArray(levels) || levels.length === 0) return "";
  let best = "";
  let bestRank = Number.POSITIVE_INFINITY;
  for (const level of levels) {
    const rank = Magpie_Effort_Rank.get(level);
    if (rank !== undefined && rank < bestRank) {
      best = level;
      bestRank = rank;
    }
  }
  return best || levels[0];
};

const Normalize_Model = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.id !== "string") return null;
  const id = raw.id;
  if (!id || id.length > 200 || /[\s\u0000-\u001f\u007f]/.test(id)) return null;
  if (raw.type !== undefined && raw.type !== "model") return null;
  const output = raw.modalities?.output;
  if (Array.isArray(output) && !output.includes("text")) return null;
  const endpoints = raw.native_endpoints;
  if (Array.isArray(endpoints) && !endpoints.includes(Magpie_Chat_Path)) return null;
  const levels = Normalize_Levels(raw);
  const params = Array.isArray(raw.supported_parameters) ? raw.supported_parameters.map((item) => String(item).toLowerCase()) : null;
  const reasoningAllowed = raw.reasoning === true && levels.length > 0 && (params ? params.includes("reasoning") : true);
  const maxOutput = Number(raw.max_output_tokens);
  const context = Number(raw.context_window ?? raw.context_length ?? raw.max_input_tokens);
  return {
    id,
    displayName: typeof raw.display_name === "string" ? raw.display_name : id,
    maxOutputTokens: Number.isFinite(maxOutput) && maxOutput > 0 ? Math.floor(maxOutput) : 0,
    contextWindow: Number.isFinite(context) && context > 0 ? Math.floor(context) : 0,
    reasoning: raw.reasoning === true,
    reasoningLevels: levels,
    lowestReasoningEffort: reasoningAllowed ? Lowest_Effort(levels) : ""
  };
};

const Normalize_Catalog = (payload) => {
  if (!payload || !Array.isArray(payload.data)) return [];
  const seen = new Set();
  const models = [];
  for (const entry of payload.data) {
    const model = Normalize_Model(entry);
    if (!model || seen.has(model.id)) continue;
    seen.add(model.id);
    models.push(model);
  }
  return models;
};

const Select_Models = (models, config) => {
  const limit = config.maxModels;
  const pick = (ids) => {
    const selected = [];
    const seen = new Set();
    for (const id of ids) {
      if (seen.has(id)) continue;
      const model = models.find((item) => item.id === id);
      if (!model) continue;
      seen.add(id);
      selected.push(model);
      if (selected.length >= limit) break;
    }
    return selected;
  };
  if (config.model) return pick([config.model]);
  if (config.models.length > 0) return pick(config.models);
  const groups = models.filter((model) => model.id.startsWith("group/"));
  return (groups.length > 0 ? groups : models).slice(0, limit);
};

const Request_Json = (port, urlPath, { method = "GET", headers = {}, body = "", timeoutMs = 3000, active = null } = {}) =>
  new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      active?.delete(request);
      fn(value);
    };
    const payload = body ? Buffer.from(body, "utf8") : null;
    const request = http.request(
      {
        host: Magpie_Loopback_Host,
        port,
        path: urlPath,
        method,
        agent: false,
        headers: {
          Accept: "application/json",
          ...headers,
          ...(payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {})
        }
      },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on("data", (chunk) => {
          size += chunk.length;
          if (size > Magpie_Max_Body_Bytes) {
            request.destroy(new Error("response_too_large"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let data = null;
          try {
            data = text ? JSON.parse(text) : null;
          } catch {}
          finish(resolve, { status: Number(response.statusCode) || 0, data, text });
        });
        response.on("error", (error) => finish(reject, error));
      }
    );
    active?.add(request);
    const timer = setTimeout(() => {
      request.destroy(new Error("timeout"));
    }, timeoutMs);
    timer.unref?.();
    request.on("error", (error) => finish(reject, error));
    if (payload) request.write(payload);
    request.end();
  });

export function Magpie(ctx = {}) {
  const { getPaths = null, Version = "0.0.0", platform = process.platform } = ctx;
  if (!Magpie_Platform_Enabled(platform)) {
    const noop = () => {};
    const status = () => ({ enabled: false, usable: false, port: 0, version: "", selected: [], modelCount: 0 });
    return { warm: noop, resolvePoolSpecs: () => null, status, markSuccess: noop, markFailure: noop, dispose: noop, terminate: noop };
  }
  const version = String(Version || "0.0.0");
  const userAgent = `${Magpie_App_Name}/${version}`;
  const config = Read_Magpie_Config(getPaths);
  const activeRequests = new Set();
  let disposed = false;
  let epoch = 0;
  let retryAt = 0;
  let snapshot = null;
  let probePromise = null;

  const baseHeaders = Object.freeze({
    Accept: "application/json",
    "User-Agent": userAgent,
    Authorization: `Bearer ${Magpie_Token}`
  });

  const provider = {
    name: "magpie",
    decryptKey() {
      return Magpie_Token;
    },
    headers() {
      return { "User-Agent": userAgent };
    },
    buildBody(model, promptConfig, prompt, options = {}) {
      const requested = Number(options.maxTokens ?? model?.max_tokens ?? 4096);
      const outputCap = Number(model?.max_output_tokens);
      const maxTokens = Number.isFinite(outputCap) && outputCap > 0 ? Math.max(1, Math.min(Number.isFinite(requested) ? requested : outputCap, outputCap)) : requested;
      const body = Build_Common_Body(model, promptConfig, prompt, { ...options, maxTokens, stream: false });
      body.stream = false;
      if (model?.reasoning_effort) body.reasoning_effort = model.reasoning_effort;
      else delete body.reasoning_effort;
      return body;
    },
    parseResponse(responseData) {
      if (responseData?.error) {
        return { success: false, content: "Magpie 接口返回了错误" };
      }
      const message = responseData?.choices?.[0]?.message;
      let content = message?.content ?? responseData?.choices?.[0]?.text ?? responseData?.output_text ?? "";
      if (Array.isArray(content)) {
        content = content
          .map((part) => (typeof part === "string" ? part : part?.text ?? part?.content ?? ""))
          .join("");
      }
      if (typeof content !== "string" || !content.trim()) {
        return { success: false, content: "Magpie 接口通了，但没返回有用的内容" };
      }
      return { success: true, content };
    },
    shouldRetry: Provider_Should_Retry
  };

  const Clear_Runtime = () => {
    snapshot = null;
  };

  const Perform_Refresh = async (runEpoch) => {
    if (disposed || !config.enabled) return null;
    try {
      const hello = await Request_Json(config.port, "/api/hello", {
        headers: baseHeaders,
        timeoutMs: Magpie_Hello_Timeout_Ms,
        active: activeRequests
      });
      if (hello.status !== 200 || hello.data?.name !== "magpie") throw new Error("not_magpie");
      const catalog = await Request_Json(config.port, "/v1/models", {
        headers: baseHeaders,
        timeoutMs: Magpie_Catalog_Timeout_Ms,
        active: activeRequests
      });
      if (catalog.status !== 200) throw new Error(`catalog_${catalog.status}`);
      const models = Normalize_Catalog(catalog.data);
      const selected = Select_Models(models, config);
      if (selected.length === 0) throw new Error("empty_catalog");
      if (disposed || runEpoch !== epoch) return snapshot;
      snapshot = {
        version: typeof hello.data?.version === "string" ? hello.data.version : "",
        models,
        selected,
        expiresAt: Date.now() + Magpie_Refresh_Ttl_Ms
      };
      retryAt = 0;
      return snapshot;
    } catch {
      if (!disposed && runEpoch === epoch) {
        snapshot = null;
        retryAt = Date.now() + Magpie_Cooldown_Ms;
      }
      return null;
    }
  };

  const Refresh = () => {
    if (disposed || !config.enabled) return Promise.resolve(null);
    if (probePromise) return probePromise;
    const runEpoch = epoch;
    const task = Perform_Refresh(runEpoch).finally(() => {
      if (probePromise === task) probePromise = null;
    });
    probePromise = task;
    return task;
  };

  const Background_Refresh = () => {
    if (disposed || !config.enabled || probePromise) return;
    void Refresh().catch(() => {});
  };

  const Current = () => {
    if (disposed || !config.enabled) return null;
    const now = Date.now();
    if (snapshot) {
      if (now >= snapshot.expiresAt) Background_Refresh();
      return snapshot;
    }
    if (now >= retryAt) Background_Refresh();
    return null;
  };

  const Specs = () => {
    const current = Current();
    if (!current) return null;
    const url = `${Magpie_Base_Prefix}${config.port}${Magpie_Chat_Path}`;
    return current.selected.map((model, index) => ({
      name: model.id,
      enabled: true,
      priority: index + 1,
      provider,
      model: {
        name: model.id,
        max_tokens: 4096,
        stream: false,
        max_output_tokens: model.maxOutputTokens,
        reasoning_effort: model.lowestReasoningEffort
      },
      api: {
        url,
        key_encrypted: Magpie_Token,
        timeout_ms: 20000,
        max_retries: 1,
        retry_delay_ms: 200
      }
    }));
  };

  const Warm = () => {
    if (disposed || !config.enabled) return;
    Background_Refresh();
  };

  const Mark_Success = () => {
    if (disposed) return;
    retryAt = 0;
  };

  const Mark_Failure = () => {
    if (disposed) return;
    epoch += 1;
    Clear_Runtime();
    retryAt = Date.now() + Magpie_Cooldown_Ms;
  };

  const Status = () => {
    const current = Current();
    return {
      enabled: config.enabled,
      usable: Boolean(current),
      port: config.port,
      version: current?.version ?? "",
      selected: current?.selected.map((model) => model.id) ?? [],
      modelCount: current?.models.length ?? 0
    };
  };

  const Dispose = () => {
    if (disposed) return;
    disposed = true;
    epoch += 1;
    snapshot = null;
    probePromise = null;
    for (const request of activeRequests) {
      try {
        request.destroy(new Error("disposed"));
      } catch {}
    }
    activeRequests.clear();
  };

  Background_Refresh();

  return {
    warm: Warm,
    resolvePoolSpecs: Specs,
    status: Status,
    markSuccess: Mark_Success,
    markFailure: Mark_Failure,
    dispose: Dispose,
    terminate: Dispose
  };
}

export default { Magpie };
