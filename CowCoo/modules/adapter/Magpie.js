import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { Build_Common_Body, Provider_Should_Retry } from "../agents/Providers.js";
import { Unseal_Text } from "../infra/Calypso.js";

const Magpie_Chat_Path = Unseal_Text(["Xfps4uhYkP", "3BuJ4ttfbr", "NljhKr8IXg"]);
const Magpie_Default_Port = 3425;
const Magpie_App_Id = "Yunara";
const Magpie_App_Name = "Yunara";
const Magpie_Token = `magpie-${Magpie_App_Id}`;
const Magpie_Hello_Timeout_Ms = 1500;
const Magpie_Catalog_Timeout_Ms = 3000;
const Magpie_Refresh_TTL_Ms = 60_000;
const Magpie_Cooldown_Ms = 30_000;
const Magpie_Max_Body_Bytes = 2 * 1024 * 1024;
const Magpie_Usage_Timeout_Ms = 4000;
const Magpie_Default_Max_Models = 8;
const Magpie_Discovery_Timeout_Ms = 1500;
const Magpie_Discovery_Hello_Timeout_Ms = 900;
const Magpie_Gateway_Key_Min = 8;
const Magpie_Gateway_Key_Max = 512;
const Magpie_Master_Key_Bytes = 32;
const Magpie_Effort_Order = ["none", "off", "disabled", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"];
const Magpie_Effort_Rank = new Map(Magpie_Effort_Order.map((name, index) => [name, index]));
const Magpie_Source_List = ["manual", "windows_discovery", "legacy"];

const Read_Json_File = (filePath) => {
  if (!filePath) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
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
  const requestedPort = Valid_Port(process.env.MAGPIE_PORT) || Valid_Port(config.port) || Read_Settings_Port() || 0;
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

const Format_Host_For_Url = (host) => (String(host).includes(":") ? `[${host}]` : String(host));
const Format_Gateway_Id = (host, port) => `${Format_Host_For_Url(host)}:${Number(port)}`;
const Gateway_Display_Address = (gateway) => `${gateway.scheme || "http"}://${Format_Host_For_Url(gateway.host)}:${Number(gateway.port)}`;
const Is_Loopback_Host = (host) => {
  const value = String(host || "").toLowerCase();
  return value === "localhost" || value === "::1" || /^127\./.test(value);
};
const Is_Unspecified_Host = (host) => {
  const value = String(host || "").toLowerCase();
  return value === "0.0.0.0" || value === "::" || value === "0:0:0:0:0:0:0:0";
};
const Normalize_Host = (host) => String(host || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
const Valid_Hostname = (host) => {
  if (!host || host.length > 253 || host.includes("..")) return false;
  return host.split(".").every((label) => label.length > 0 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/i.test(label));
};

export const Parse_Gateway_Address = (raw, options = {}) => {
  const allowUnspecified = options.allowUnspecified === true;
  let text = String(raw ?? "").trim().replace(/：/g, ":");
  if (!text) return { ok: false, code: "empty" };
  let scheme = "http";
  const schemeMatch = text.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (schemeMatch) {
    if (!/^https?$/i.test(schemeMatch[1])) return { ok: false, code: "scheme" };
    scheme = schemeMatch[1].toLowerCase();
    text = text.slice(schemeMatch[0].length);
  }
  if (!text || /\s/.test(text) || /[/?#@]/.test(text)) return { ok: false, code: "address" };
  let host = "";
  let portText = "";
  if (text.startsWith("[")) {
    const match = text.match(/^\[([^\]]+)\]:(\d{1,5})$/);
    if (!match) return { ok: false, code: "address" };
    host = Normalize_Host(match[1]);
    portText = match[2];
    if (net.isIP(host) !== 6 || host.includes("%")) return { ok: false, code: "host" };
  } else {
    const index = text.lastIndexOf(":");
    if (index <= 0 || text.indexOf(":") !== index) return { ok: false, code: "address" };
    host = Normalize_Host(text.slice(0, index));
    portText = text.slice(index + 1);
    if (!/^\d{1,5}$/.test(portText)) return { ok: false, code: "port" };
    if (!net.isIP(host) && !Valid_Hostname(host)) return { ok: false, code: "host" };
  }
  if (!/^\d{1,5}$/.test(portText)) return { ok: false, code: "port" };
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, code: "port" };
  if (Is_Unspecified_Host(host)) {
    if (!allowUnspecified) return { ok: false, code: "unspecified" };
    host = host === "::" || host === "0:0:0:0:0:0:0:0" ? "::1" : "127.0.0.1";
  }
  const gatewayId = Format_Gateway_Id(host, port);
  return { ok: true, scheme, host, port, gatewayId, address: gatewayId };
};

export const Parse_Gateway_Key = (raw) => {
  const key = String(raw ?? "").trim();
  if (!key) return { ok: false, code: "empty" };
  if (key.length < Magpie_Gateway_Key_Min || key.length > Magpie_Gateway_Key_Max) return { ok: false, code: "length" };
  if (!/^[\x21-\x7e]+$/.test(key)) return { ok: false, code: "chars" };
  return { ok: true, key };
};

export const Mask_Gateway_Key = (raw) => {
  const key = String(raw ?? "");
  if (!key) return "";
  if (key.length >= 12) return `${key.slice(0, 3)}••••${key.slice(-4)}`;
  if (key.length >= 8) return `${key.slice(0, 2)}••••${key.slice(-2)}`;
  return "••••";
};

export const Derive_Gateway_Key = (masterSecret) =>
  crypto.createHash("sha256").update(String(masterSecret ?? ""), "utf8").digest();

export const Encrypt_Gateway_Key = (plain, gatewayId, masterSecret) => {
  const text = String(plain ?? "");
  const secret = String(masterSecret ?? "").trim();
  if (!text || !secret) return "";
  try {
    const master = Derive_Gateway_Key(secret);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", master, iv);
    cipher.setAAD(Buffer.from(String(gatewayId ?? ""), "utf8"));
    const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v2:${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
  } catch {
    return "";
  }
};

export const Decrypt_Gateway_Key = (cipherText, gatewayId, masterSecret) => {
  const text = String(cipherText ?? "");
  const secret = String(masterSecret ?? "").trim();
  if (!text.startsWith("v2:") || !secret) return "";
  const parts = text.slice(3).split(".");
  if (parts.length !== 3) return "";
  try {
    const master = Derive_Gateway_Key(secret);
    const iv = Buffer.from(parts[0], "base64");
    const tag = Buffer.from(parts[1], "base64");
    const encrypted = Buffer.from(parts[2], "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", master, iv);
    decipher.setAAD(Buffer.from(String(gatewayId ?? ""), "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
};

const Read_Windows_Gateway_Info = () => {
  const override = String(process.env.MAGPIE_GATEWAY_INFO_PATH || "").trim();
  const base = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  const filePath = override || path.join(base, "magpie", "gateway.json");
  const raw = Read_Json_File(filePath);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return {
    addr: typeof raw.addr === "string" ? raw.addr.trim() : "",
    pid: Number(raw.pid) || 0,
    version: typeof raw.version === "string" ? raw.version.trim() : "",
    host: typeof raw.host === "string" ? raw.host.trim() : "",
    started: typeof raw.started === "string" ? raw.started.trim() : "",
    serves: typeof raw.serves === "string" ? raw.serves.trim() : ""
  };
};

export const Run_Windows_Process_Scan = (timeoutMs = Magpie_Discovery_Timeout_Ms, active = null) =>
  new Promise((resolve) => {
    const script = [
      '$p = Get-CimInstance Win32_Process | Where-Object { $_.Name -like "magpie*.exe" }',
      '$out = foreach ($x in $p) { $c = Get-NetTCPConnection -State Listen -OwningProcess $x.ProcessId -ErrorAction SilentlyContinue; foreach ($y in $c) { [pscustomobject]@{ pid=$x.ProcessId; name=$x.Name; path=$x.ExecutablePath; addr=$y.LocalAddress; port=$y.LocalPort } } }',
      "$out | ConvertTo-Json -Compress"
    ].join("; ");
    let child;
    let settled = false;
    let timer = null;
    let size = 0;
    const chunks = [];
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      active?.delete(child);
      resolve(value);
    };
    try {
      child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch {
      resolve([]);
      return;
    }
    active?.add(child);
    child.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size > 128 * 1024) {
        try {
          child.kill();
        } catch {}
        finish([]);
        return;
      }
      chunks.push(chunk);
    });
    child.on("error", () => finish([]));
    child.on("close", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return finish([]);
      try {
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        finish(
          list
            .filter((item) => item && typeof item === "object")
            .map((item) => ({
              pid: Number(item.pid) || 0,
              name: String(item.name || ""),
              path: String(item.path || ""),
              host: Normalize_Host(item.addr),
              port: Number(item.port) || 0
            }))
            .filter((item) => item.pid > 0 && item.port > 0)
        );
      } catch {
        finish([]);
      }
    });
    timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      finish([]);
    }, timeoutMs);
    timer.unref?.();
  });

const Build_Gateway_Headers = (gateway, token, userAgent) => ({
  Accept: "application/json",
  "User-Agent": userAgent,
  ...(token ? { Authorization: `Bearer ${token}` } : {})
});

const Request_Json = (gateway, urlPath, { method = "GET", headers = {}, body = "", timeoutMs = 3000, active = null } = {}) =>
  new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    const transport = gateway.scheme === "https" ? https : http;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      active?.delete(request);
      fn(value);
    };
    const payload = body ? Buffer.from(body, "utf8") : null;
    const request = transport.request(
      {
        hostname: gateway.host,
        port: gateway.port,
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
    timer = setTimeout(() => {
      request.destroy(new Error("timeout"));
    }, timeoutMs);
    timer.unref?.();
    request.on("error", (error) => finish(reject, error));
    if (payload) request.write(payload);
    request.end();
  });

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
  const inputRaw = raw.modalities?.input ?? raw.input_modalities ?? raw.architecture?.input_modalities;
  const inputModalities = Array.isArray(inputRaw) ? [...new Set(inputRaw.map((item) => String(item || "").toLowerCase()).filter(Boolean))] : [];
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
    lowestReasoningEffort: reasoningAllowed ? Lowest_Effort(levels) : "",
    inputModalities,
    supportsImage: inputModalities.includes("image")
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

const Select_Models = (models, config, options = {}) => {
  const requiredInputs = Array.isArray(options.input) ? options.input.map((item) => String(item || "").toLowerCase()) : [];
  const requireImage = options.requireImage === true || requiredInputs.includes("image");
  const pool = requireImage ? models.filter((model) => model.supportsImage) : models;
  if (pool.length === 0) return [];
  const limit = config.maxModels;
  const pick = (ids) => {
    const selected = [];
    const seen = new Set();
    for (const id of ids) {
      if (seen.has(id)) continue;
      const model = pool.find((item) => item.id === id);
      if (!model) continue;
      seen.add(id);
      selected.push(model);
      if (selected.length >= limit) break;
    }
    return selected;
  };
  if (config.model) {
    const picked = pick([config.model]);
    if (picked.length > 0 || !requireImage) return picked;
  }
  if (config.models.length > 0) {
    const picked = pick(config.models);
    if (picked.length > 0 || !requireImage) return picked;
  }
  const groups = pool.filter((model) => model.id.startsWith("group/"));
  return (groups.length > 0 ? groups : pool).slice(0, limit);
};

const Discovery_Candidate = (host, port, pid, version, hostName, startedAt) => {
  const normalizedHost = Normalize_Host(host);
  const addressText = Format_Gateway_Id(normalizedHost, port);
  const parsed = Parse_Gateway_Address(addressText, { allowUnspecified: true });
  if (!parsed.ok || !Is_Loopback_Host(parsed.host)) return null;
  return {
    scheme: "http",
    host: parsed.host,
    port: parsed.port,
    gatewayId: parsed.gatewayId,
    pid: Number(pid) || 0,
    version: String(version || ""),
    hostName: String(hostName || ""),
    startedAt: String(startedAt || "")
  };
};

export const Discover_Windows_Gateway = async ({ userAgent = `${Magpie_App_Name}/0.0.0`, activeChildren = null, activeRequests = null } = {}) => {
  const info = Read_Windows_Gateway_Info();
  const scanned = await Run_Windows_Process_Scan(Magpie_Discovery_Timeout_Ms, activeChildren);
  const candidates = [];
  const seen = new Set();
  const push = (candidate) => {
    if (!candidate || seen.has(candidate.gatewayId)) return;
    seen.add(candidate.gatewayId);
    candidates.push(candidate);
  };
  if (info?.addr) {
    const parsed = Parse_Gateway_Address(info.addr, { allowUnspecified: true });
    if (parsed.ok) push(Discovery_Candidate(parsed.host, parsed.port, info.pid, info.version, info.host, info.started));
  }
  for (const item of scanned) {
    const matched = info && (info.pid === item.pid || (info.addr && info.addr.includes(`:${item.port}`)));
    push(Discovery_Candidate(item.host, item.port, item.pid, matched ? info.version : "", matched ? info.host : "", matched ? info.started : ""));
  }
  for (const candidate of candidates) {
    const gateway = { scheme: candidate.scheme, host: candidate.host, port: candidate.port };
    const headers = Build_Gateway_Headers(gateway, Magpie_Token, userAgent);
    try {
      const hello = await Request_Json(gateway, "/api/hello", {
        headers,
        timeoutMs: Magpie_Discovery_Hello_Timeout_Ms,
        active: activeRequests
      });
      if (hello.status === 200 && hello.data?.name === "magpie") {
        return {
          ...candidate,
          version: typeof hello.data?.version === "string" && hello.data.version ? hello.data.version : candidate.version
        };
      }
    } catch {}
  }
  return null;
};

export function Magpie(ctx = {}) {
  const { getPaths = null, getStore = null, Version = "0.0.0", platform = process.platform, isDocker = null, discoverWindows = null } = ctx;
  const version = String(Version || "0.0.0");
  const userAgent = `${Magpie_App_Name}/${version}`;
  const state = {
    disposed: false,
    ready: false,
    initPromise: null,
    discoveryPromise: null,
    discoveryState: "idle",
    epoch: 0,
    retryAt: 0,
    snapshot: null,
    probePromise: null,
    activeGateway: null,
    gateways: [],
    prefs: null,
    masterSecret: "",
    activeRequests: new Set(),
    activeChildren: new Set()
  };

  const Is_Docker = () => {
    try {
      return typeof isDocker === "function" ? isDocker() === true : false;
    } catch {
      return false;
    }
  };
  const Prefs = () => {
    if (!state.prefs) {
      state.prefs =
        platform === "win32" || platform === "darwin"
          ? Read_Magpie_Config(getPaths)
          : { enabled: true, port: 0, model: "", models: [], maxModels: Magpie_Default_Max_Models };
    }
    return state.prefs;
  };
  const Store = async () => {
    if (typeof getStore !== "function") return null;
    try {
      return await getStore();
    } catch {
      return null;
    }
  };
  const Load_Master_Secret = async (store = null, create = false) => {
    const source = store || (await Store());
    if (!source || typeof source.Meta_Get !== "function") {
      state.masterSecret = "";
      return "";
    }
    let secret = "";
    try {
      secret = String((await source.Meta_Get("magpie", "gateway_master_secret")) ?? "").trim();
    } catch {}
    if (!secret && create && typeof source.Meta_Set === "function") {
      const next = crypto.randomBytes(Magpie_Master_Key_Bytes).toString("hex");
      try {
        const saved = await source.Meta_Set("magpie", "gateway_master_secret", next);
        secret = saved ? next : "";
      } catch {}
    }
    state.masterSecret = secret;
    return secret;
  };
  const Read_Stored_Gateways = async () => {
    const store = await Store();
    if (!store || typeof store.Mg_Gateway_List !== "function") return [];
    try {
      return await store.Mg_Gateway_List();
    } catch {
      return [];
    }
  };
  const Auth_Ready = (gateway) => {
    if (!gateway) return false;
    if (gateway.key_cipher && !gateway.keyReadable) return false;
    if (Is_Loopback_Host(gateway.host)) return true;
    return Boolean(gateway.keyPlain);
  };
  const Auth_Token = (gateway) => {
    if (!gateway) return "";
    if (gateway.keyPlain) return gateway.keyPlain;
    return Is_Loopback_Host(gateway.host) ? Magpie_Token : "";
  };
  const Decorate_Gateway = (row) => {
    if (!row) return null;
    const keyPlain = row.key_cipher ? Decrypt_Gateway_Key(row.key_cipher, row.gateway_id, state.masterSecret) : "";
    const keyReadable = !row.key_cipher || Boolean(keyPlain);
    return {
      ...row,
      keyPlain,
      keyReadable,
      keyMasked: row.key_mask || (keyPlain ? Mask_Gateway_Key(keyPlain) : "")
    };
  };
  const Public_Gateway = (row) => {
    if (!row) return null;
    const gateway = Decorate_Gateway(row);
    const loopback = Is_Loopback_Host(gateway.host);
    const keySet = Boolean(gateway.key_cipher);
    const keyStatusText = keySet
      ? gateway.keyReadable
        ? "密钥已配置"
        : "密钥不可用"
      : loopback
        ? "未配置（本机免密钥）"
        : "未配置（需要密钥）";
    return {
      gatewayId: gateway.gateway_id,
      scheme: gateway.scheme,
      host: gateway.host,
      port: Number(gateway.port) || 0,
      address: gateway.gateway_id,
      displayAddress: Gateway_Display_Address(gateway),
      source: gateway.source,
      isDefault: Number(gateway.is_default) === 1,
      isLoopback: loopback,
      keySet,
      keyReadable: gateway.keyReadable,
      keyMasked: gateway.keyMasked,
      keyStatusText,
      lastStatus: gateway.last_status || "",
      lastCheckedAt: Number(gateway.last_checked_at) || 0,
      version: gateway.version || "",
      pid: Number(gateway.pid) || 0,
      hostName: gateway.host_name || "",
      startedAt: gateway.started_at || "",
      updatedAt: Number(gateway.updated_at) || 0
    };
  };
  const Persist_Status = async (gatewayId, status, extra = {}) => {
    const now = Date.now();
    const patch = { last_status: status, last_checked_at: now, ...extra };
    const store = await Store();
    if (store && typeof store.Mg_Gateway_Update_Status === "function") {
      try {
        await store.Mg_Gateway_Update_Status(gatewayId, patch);
      } catch {}
    }
    if (state.activeGateway?.gateway_id === gatewayId) {
      state.activeGateway = { ...state.activeGateway, ...patch };
    }
  };
  const Apply_Gateway = (row) => {
    const gateway = Decorate_Gateway(row);
    state.activeGateway = gateway;
    state.snapshot = null;
    state.retryAt = 0;
    state.epoch += 1;
    if (gateway && !Auth_Ready(gateway)) {
      void Persist_Status(gateway.gateway_id, "auth_required");
    }
  };
  const Load_Config = async (autoRefresh = true) => {
    const store = await Store();
    await Load_Master_Secret(store, false);
    const rows = await Read_Stored_Gateways();
    state.gateways = rows;
    let active = rows.find((row) => Number(row.is_default) === 1) || null;
    if (!active && rows.length > 0) {
      active = rows.find((row) => row.source === "manual" || row.source === "legacy") || rows[0];
      try {
        await store?.Mg_Gateway_Set_Default?.(active.gateway_id);
      } catch {}
    }
    Apply_Gateway(active);
    state.ready = true;
    if (autoRefresh && active && Auth_Ready(state.activeGateway) && Prefs().enabled !== false) {
      Background_Refresh();
    }
    return active;
  };
  const Import_Legacy_If_Empty = async () => {
    if (platform !== "win32" && platform !== "darwin") return false;
    if (state.disposed) return false;
    const rows = await Read_Stored_Gateways();
    if (rows.length > 0) return false;
    const config = Read_Magpie_Config(getPaths);
    const port = Valid_Port(config.port) || 0;
    if (!port) return false;
    const parsed = Parse_Gateway_Address(`127.0.0.1:${port}`);
    if (!parsed.ok) return false;
    const store = await Store();
    if (!store?.Mg_Gateway_Save) return false;
    try {
      const saved = await store.Mg_Gateway_Save({
        gateway_id: parsed.gatewayId,
        scheme: "http",
        host: parsed.host,
        port: parsed.port,
        source: "legacy"
      });
      if (!saved) return false;
      await store.Mg_Gateway_Set_Default?.(parsed.gatewayId);
    } catch {
      return false;
    }
    await Load_Config(false);
    if (state.activeGateway && Auth_Ready(state.activeGateway)) Background_Refresh();
    return true;
  };
  const Upsert_Discovered = async (found) => {
    const store = await Store();
    if (!store?.Mg_Gateway_Save) return false;
    let existing = null;
    try {
      existing = await store.Mg_Gateway_Get?.(found.gatewayId);
    } catch {}
    const rows = await Read_Stored_Gateways();
    const source = existing && (existing.source === "manual" || existing.source === "legacy") ? existing.source : "windows_discovery";
    try {
      const saved = await store.Mg_Gateway_Save({
        gateway_id: found.gatewayId,
        scheme: found.scheme || "http",
        host: found.host,
        port: found.port,
        source,
        pid: found.pid || 0,
        version: found.version || "",
        host_name: found.hostName || "",
        started_at: found.startedAt || "",
        last_status: "online",
        last_checked_at: Date.now()
      });
      if (!saved) return false;
      const defaultRow = rows.find((row) => Number(row.is_default) === 1) || null;
      const hasManual = rows.some((row) => row.source === "manual" || row.source === "legacy");
      if (!defaultRow || (!hasManual && defaultRow.source === "windows_discovery")) {
        await store.Mg_Gateway_Set_Default?.(found.gatewayId);
      }
    } catch {
      return false;
    }
    await Load_Config(false);
    if (state.activeGateway && Auth_Ready(state.activeGateway)) Background_Refresh();
    return true;
  };
  const Run_Discovery = () => {
    if (state.discoveryPromise) return state.discoveryPromise;
    if (platform !== "win32" || Is_Docker() || state.disposed) {
      state.discoveryState = "skipped";
      return Promise.resolve(false);
    }
    state.discoveryState = "running";
    state.discoveryPromise = (async () => {
      let found = null;
      try {
        const discover = typeof discoverWindows === "function" ? discoverWindows : Discover_Windows_Gateway;
        found = await discover({ userAgent, activeChildren: state.activeChildren, activeRequests: state.activeRequests });
      } catch {
        found = null;
      }
      if (state.disposed) return false;
      if (found?.gatewayId) {
        const saved = await Upsert_Discovered(found);
        state.discoveryState = saved ? "found" : "failed";
        return saved;
      }
      state.discoveryState = "not_found";
      if (platform === "win32") await Import_Legacy_If_Empty();
      return false;
    })().finally(() => {
      state.discoveryPromise = null;
    });
    return state.discoveryPromise;
  };
  const Init = () => {
    if (state.initPromise) return state.initPromise;
    state.initPromise = (async () => {
      await Load_Config(true);
      if (state.disposed) return;
      if (platform === "win32" && !Is_Docker()) {
        void Run_Discovery();
      } else if (platform === "darwin" && !state.activeGateway) {
        await Import_Legacy_If_Empty();
      }
    })();
    return state.initPromise;
  };
  const Perform_Refresh = async (runEpoch) => {
    const gateway = state.activeGateway;
    if (state.disposed || !gateway || Prefs().enabled === false || !Auth_Ready(gateway)) return null;
    const token = Auth_Token(gateway);
    if (!token) return null;
    const headers = Build_Gateway_Headers(gateway, token, userAgent);
    let authFailed = false;
    try {
      const hello = await Request_Json(gateway, "/api/hello", {
        headers,
        timeoutMs: Magpie_Hello_Timeout_Ms,
        active: state.activeRequests
      });
      if (hello.status === 401 || hello.status === 403) authFailed = true;
      if (hello.status !== 200 || hello.data?.name !== "magpie") throw new Error("not_magpie");
      const catalog = await Request_Json(gateway, "/v1/models", {
        headers,
        timeoutMs: Magpie_Catalog_Timeout_Ms,
        active: state.activeRequests
      });
      if (catalog.status === 401 || catalog.status === 403) authFailed = true;
      if (catalog.status !== 200) throw new Error(`catalog_${catalog.status}`);
      const models = Normalize_Catalog(catalog.data);
      const selected = Select_Models(models, Prefs());
      if (selected.length === 0) throw new Error("empty_catalog");
      if (state.disposed || runEpoch !== state.epoch) return state.snapshot;
      state.snapshot = {
        version: typeof hello.data?.version === "string" ? hello.data.version : "",
        models,
        selected,
        expiresAt: Date.now() + Magpie_Refresh_TTL_Ms
      };
      state.retryAt = 0;
      void Persist_Status(gateway.gateway_id, "online", { version: state.snapshot.version || gateway.version || "" });
      return state.snapshot;
    } catch {
      if (!state.disposed && runEpoch === state.epoch) {
        state.snapshot = null;
        state.retryAt = Date.now() + Magpie_Cooldown_Ms;
        void Persist_Status(gateway.gateway_id, authFailed ? "auth_required" : "unreachable");
      }
      return null;
    }
  };
  const Refresh = () => {
    const gateway = state.activeGateway;
    if (state.disposed || !gateway || Prefs().enabled === false || !Auth_Ready(gateway)) return Promise.resolve(null);
    if (state.probePromise) return state.probePromise;
    const runEpoch = state.epoch;
    const task = Perform_Refresh(runEpoch).finally(() => {
      if (state.probePromise === task) state.probePromise = null;
    });
    state.probePromise = task;
    return task;
  };
  const Background_Refresh = () => {
    const gateway = state.activeGateway;
    if (state.disposed || !gateway || Prefs().enabled === false || !Auth_Ready(gateway) || state.probePromise) return;
    void Refresh().catch(() => {});
  };
  const Current = () => {
    if (state.disposed || !state.activeGateway || Prefs().enabled === false) return null;
    const now = Date.now();
    if (state.snapshot) {
      if (now >= state.snapshot.expiresAt) Background_Refresh();
      return state.snapshot;
    }
    if (now >= state.retryAt) Background_Refresh();
    return null;
  };
  const Probe_Gateway_Status = async (gateway) => {
    if (!gateway) return "unconfigured";
    const token = Auth_Token(gateway);
    if (!token) {
      await Persist_Status(gateway.gateway_id, "auth_required");
      return "auth_required";
    }
    try {
      const hello = await Request_Json(gateway, "/api/hello", {
        headers: Build_Gateway_Headers(gateway, token, userAgent),
        timeoutMs: Magpie_Hello_Timeout_Ms,
        active: state.activeRequests
      });
      if (hello.status === 200 && hello.data?.name === "magpie") {
        const nextVersion = typeof hello.data?.version === "string" && hello.data.version ? hello.data.version : gateway.version || "";
        await Persist_Status(gateway.gateway_id, "online", { version: nextVersion });
        return "online";
      }
      if (hello.status === 401 || hello.status === 403) {
        await Persist_Status(gateway.gateway_id, "auth_required");
        return "auth_required";
      }
    } catch {}
    await Persist_Status(gateway.gateway_id, "unreachable");
    return "unreachable";
  };
  const Probe_Active = async () => {
    const gateway = state.activeGateway;
    if (!gateway) return "unconfigured";
    const status = await Probe_Gateway_Status(gateway);
    if (status === "online" && state.activeGateway?.gateway_id === gateway.gateway_id) Background_Refresh();
    return status;
  };
  const Probe_Row = async (row) => {
    const gateway = Decorate_Gateway(row);
    if (!gateway) return "unconfigured";
    const status = await Probe_Gateway_Status(gateway);
    if (status === "online" && state.activeGateway?.gateway_id === gateway.gateway_id) Background_Refresh();
    return status;
  };
  const Make_Provider = (token) => ({
    name: "magpie",
    decryptKey() {
      return token;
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
        return { success: false, content: "Magpie 接口返回了错误", providerError: true };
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
  });
  const Specs = (options = {}) => {
    const current = Current();
    const gateway = state.activeGateway;
    if (!current || !gateway) return null;
    const token = Auth_Token(gateway);
    if (!token) return null;
    const selected = Select_Models(current.models, Prefs(), options);
    if (selected.length === 0) return null;
    const provider = Make_Provider(token);
    const url = `${gateway.scheme || "http"}://${Format_Host_For_Url(gateway.host)}:${gateway.port}${Magpie_Chat_Path}`;
    return selected.map((model, index) => ({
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
        key_encrypted: token,
        timeout_ms: 20000,
        max_retries: 1,
        retry_delay_ms: 200
      }
    }));
  };
  const Warm = () => {
    if (state.disposed) return;
    void Init()
      .then(() => {
        if (state.activeGateway && Auth_Ready(state.activeGateway)) Background_Refresh();
      })
      .catch(() => {});
  };
  const Mark_Success = () => {
    if (state.disposed) return;
    state.retryAt = 0;
  };
  const Mark_Failure = () => {
    if (state.disposed) return;
    state.epoch += 1;
    state.snapshot = null;
    state.retryAt = Date.now() + Magpie_Cooldown_Ms;
  };
  const Status = () => {
    const gateway = state.activeGateway;
    const current = Current();
    return {
      enabled: Boolean(gateway) && Prefs().enabled !== false && !state.disposed,
      configured: Boolean(gateway),
      usable: Boolean(current),
      port: Number(gateway?.port) || 0,
      address: gateway ? Gateway_Display_Address(gateway) : "",
      gatewayId: gateway?.gateway_id ?? "",
      scheme: gateway?.scheme ?? "",
      host: gateway?.host ?? "",
      source: gateway?.source ?? "",
      keySet: Boolean(gateway?.key_cipher),
      keyReadable: gateway ? gateway.keyReadable : false,
      keyMasked: gateway?.keyMasked ?? "",
      platform,
      isDocker: Is_Docker(),
      gatewayCount: state.gateways.length,
      defaultGatewayId: gateway?.gateway_id ?? "",
      version: current?.version ?? gateway?.version ?? "",
      selected: current?.selected.map((model) => model.id) ?? [],
      modelCount: current?.models.length ?? 0
    };
  };
  const Gateway_List = async () => {
    await Load_Master_Secret(await Store(), false);
    const rows = await Read_Stored_Gateways();
    state.gateways = rows;
    const gateways = rows
      .map((row) => Public_Gateway(row))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || (b.updatedAt || 0) - (a.updatedAt || 0) || String(a.gatewayId).localeCompare(String(b.gatewayId)));
    const platformLabel = Is_Docker() ? "Docker" : platform === "win32" ? "Windows" : platform === "darwin" ? "macOS" : platform === "linux" ? "Linux" : platform;
    const defaultGateway = gateways.find((item) => item.isDefault) || null;
    return {
      gateways,
      count: gateways.length,
      platform,
      platformLabel,
      isWindows: platform === "win32",
      isDocker: Is_Docker(),
      hasDefault: Boolean(defaultGateway),
      defaultGatewayId: defaultGateway?.gatewayId ?? "",
      defaultAddress: defaultGateway?.displayAddress ?? "",
      commandExample: "#咕咕牛配置网关192.168.31.6:1229"
    };
  };
  const Configure_Gateway = async (address) => {
    const parsed = Parse_Gateway_Address(address);
    if (!parsed.ok) return { ok: false, code: parsed.code };
    const store = await Store();
    if (!store?.Mg_Gateway_Save || !store?.Mg_Gateway_Set_Default) return { ok: false, code: "store_unavailable" };
    let existing = null;
    try {
      existing = await store.Mg_Gateway_Get?.(parsed.gatewayId);
    } catch {}
    let saved = false;
    try {
      saved = await store.Mg_Gateway_Save({
        gateway_id: parsed.gatewayId,
        scheme: parsed.scheme,
        host: parsed.host,
        port: parsed.port,
        source: "manual",
        pid: existing?.pid || 0,
        version: existing?.version || "",
        host_name: existing?.host_name || "",
        started_at: existing?.started_at || ""
      });
    } catch {
      saved = false;
    }
    if (!saved) return { ok: false, code: "store_failed" };
    let defaulted = false;
    try {
      defaulted = await store.Mg_Gateway_Set_Default(parsed.gatewayId);
    } catch {}
    if (!defaulted) return { ok: false, code: "default_failed" };
    await Load_Config(false);
    const status = await Probe_Active();
    const updated = (await Read_Stored_Gateways()).find((row) => row.gateway_id === parsed.gatewayId) || null;
    return { ok: true, gateway: Public_Gateway(updated), status };
  };
  const Set_Gateway_Key = async (key, address = "") => {
    const parsedKey = Parse_Gateway_Key(key);
    if (!parsedKey.ok) return { ok: false, code: parsedKey.code };
    const store = await Store();
    if (!store?.Mg_Gateway_Set_Key) return { ok: false, code: "store_unavailable" };
    let target = null;
    if (address) {
      const parsed = Parse_Gateway_Address(address);
      if (!parsed.ok) return { ok: false, code: parsed.code };
      try {
        target = await store.Mg_Gateway_Get?.(parsed.gatewayId);
      } catch {}
      if (!target) return { ok: false, code: "gateway_missing", address: parsed.address };
    } else {
      target = state.activeGateway;
      if (!target) return { ok: false, code: "no_gateway" };
    }
    const masterSecret = await Load_Master_Secret(store, true);
    if (!masterSecret) return { ok: false, code: "secret_unavailable" };
    const cipher = Encrypt_Gateway_Key(parsedKey.key, target.gateway_id, masterSecret);
    if (!cipher) return { ok: false, code: "secret_unavailable" };
    const mask = Mask_Gateway_Key(parsedKey.key);
    let saved = false;
    try {
      saved = await store.Mg_Gateway_Set_Key(target.gateway_id, cipher, mask);
    } catch {}
    if (!saved) return { ok: false, code: "store_failed" };
    await Load_Config(false);
    const rows = await Read_Stored_Gateways();
    const updated = rows.find((row) => row.gateway_id === target.gateway_id) || null;
    let status = "unknown";
    if (state.activeGateway?.gateway_id === target.gateway_id) status = await Probe_Active();
    else if (updated) status = await Probe_Row(updated);
    return { ok: true, gateway: Public_Gateway(updated), keyMasked: mask, status };
  };
  const Usage = async (period = "today") => {
    const gateway = state.activeGateway;
    if (state.disposed || !gateway || Prefs().enabled === false || !Auth_Ready(gateway)) return null;
    const token = Auth_Token(gateway);
    if (!token) return null;
    const range = String(period ?? "today").trim() || "today";
    try {
      const response = await Request_Json(gateway, "/v1/magpie/usage?period=" + encodeURIComponent(range), {
        headers: Build_Gateway_Headers(gateway, token, userAgent),
        timeoutMs: Magpie_Usage_Timeout_Ms,
        active: state.activeRequests
      });
      if (response.status !== 200 || !response.data || typeof response.data !== "object") return null;
      return response.data;
    } catch {
      return null;
    }
  };
  const Dispose = () => {
    if (state.disposed) return;
    state.disposed = true;
    state.epoch += 1;
    state.snapshot = null;
    state.probePromise = null;
    state.discoveryPromise = null;
    for (const request of state.activeRequests) {
      try {
        request.destroy(new Error("disposed"));
      } catch {}
    }
    for (const child of state.activeChildren) {
      try {
        child.kill();
      } catch {}
    }
    state.activeRequests.clear();
    state.activeChildren.clear();
  };

  return {
    init: Init,
    reloadConfig: () => Load_Config(true),
    configureGateway: Configure_Gateway,
    setGatewayKey: Set_Gateway_Key,
    gatewayList: Gateway_List,
    parseGatewayAddress: Parse_Gateway_Address,
    parseGatewayKey: Parse_Gateway_Key,
    discover: Run_Discovery,
    warm: Warm,
    resolvePoolSpecs: Specs,
    status: Status,
    usage: Usage,
    markSuccess: Mark_Success,
    markFailure: Mark_Failure,
    dispose: Dispose,
    terminate: Dispose
  };
}

export default { Magpie };
