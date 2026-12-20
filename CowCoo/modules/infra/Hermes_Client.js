import http from "node:http";
import https from "node:https";
import tls from "node:tls";
import net from "node:net";
import dns from "node:dns";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { Resolve_Hades } from "./Hades.js";

const Endpoint_Key_Bytes = Buffer.from("CwClp#7vN4qR9!xM2zL8pT", "utf8")
const Endpoint_Magic_Mask = 0xa7
const Endpoint_Mix_Seed = 0x6d2b79f5

function Next_Endpoint_Word(stateRef) {
  let word = stateRef.value >>> 0
  word ^= word << 13
  word ^= word >>> 17
  word ^= word << 5
  stateRef.value = (word >>> 0) || 1
  return stateRef.value
}

function Init_Endpoint_State(seedByte, length) {
  const mixed = (((seedByte + 1) * 0x9e3779b1) ^ (length * 0x85ebca6b) ^ Endpoint_Mix_Seed) >>> 0
  return { value: mixed || 1 }
}

function Build_Endpoint_Mask_And_Perm(length, seedByte) {
  const stateRef = Init_Endpoint_State(seedByte, length)
  const keyLen = Endpoint_Key_Bytes.length
  const masks = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    const step = Next_Endpoint_Word(stateRef) & 0xff
    masks[i] = (step ^ Endpoint_Key_Bytes[(i + seedByte) % keyLen]) & 0xff
  }
  const perm = new Int32Array(length)
  for (let i = 0; i < length; i++) perm[i] = i
  for (let i = length - 1; i > 0; i--) {
    const j = Next_Endpoint_Word(stateRef) % (i + 1)
    const swap = perm[i]
    perm[i] = perm[j]
    perm[j] = swap
  }
  return { masks, perm }
}

function Unseal_Endpoint_Text(sealed) {
  const token = Array.isArray(sealed) ? sealed.join("") : String(sealed ?? "")
  if (!token) return ""
  let raw
  try {
    raw = Buffer.from(token, "base64url")
  } catch {
    return ""
  }
  if (raw.length < 2) return ""
  const seedByte = raw[0]
  if (raw[1] !== ((seedByte ^ Endpoint_Magic_Mask) & 0xff)) return ""
  const len = raw.length - 2
  if (len === 0) return ""
  const { masks, perm } = Build_Endpoint_Mask_And_Perm(len, seedByte)
  const plain = Buffer.allocUnsafe(len)
  for (let i = 0; i < len; i++) {
    const byteVal = raw[2 + perm[i]]
    const rot = ((i + seedByte) % 7) + 1
    const unrot = ((byteVal >>> rot) | (byteVal << (8 - rot))) & 0xff
    plain[i] = unrot ^ masks[i]
  }
  return plain.toString("utf8")
}

const Gitcode_Host = Unseal_Endpoint_Text(["JIPlvGK1h", "pd4CL_-gA"])

const Default_Max_Body_Bytes = 1024 * 1024;
const Default_Max_Handshake_Bytes = 64 * 1024;
const Default_Ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36";
const Default_Timeout = 10000;
const Default_Connect_Timeout = 5000;
const Default_Header_Timeout = 12000;
const Default_Idle_Timeout = 10000;
const Max_Redirects = 5;
const Max_Retries = 2;
const Backoff_Base = 120;
const Backoff_Cap = 2000;
const Breaker_Fails = 5;
const Breaker_Cool = 30 * 1000;
const Sample_Size = 256;
const Traffic_Window_Ms = 30 * 1000;
const Traffic_Sample_Cap = 32;
const Traffic_Ewma_Alpha = 0.2;
const Cold_Start_Rate_Bps = 32 * 1024;
const Min_Chunk_Bytes = 256 * 1024;
const Max_Chunk_Bytes = 4 * 1024 * 1024;
const Cold_Start_Ttfb_Budget_Ms = 15 * 1000;
const Min_Ttfb_Budget_Ms = 5 * 1000;
const Max_Ttfb_Budget_Ms = 30 * 1000;
const Min_Chunk_Timeout_Ms = 15 * 1000;
const Max_Chunk_Timeout_Ms = 120 * 1000;
const Eval_Epoch_Ms = 5 * 1000;
const Min_Window_Limit = 1;
const Max_Window_Limit = 8;
const Retry_After_Cap_Sec = 30;
const Pool_Limit = 8;
const Pool_TTL = 10 * 60 * 1000;
const Agent_Opts = { keepAlive: true, keepAliveMsecs: 1000, maxSockets: 6, maxTotalSockets: 24, maxFreeSockets: 4, scheduling: "lifo", timeout: 30000 };
const Profile_TTL = 6 * 60 * 60 * 1000;
const Dns_TTL = 60 * 1000;
const Ua_TTL = 5 * 60 * 1000;
const Profile_Names = ["native", "browser-a", "browser-b", "browser-modern"];
const Profile_Platform = { native: "windows", "browser-a": "macos", "browser-b": "linux" };
const Cipher_List = tls.DEFAULT_CIPHERS.split(":");
const Modern_Ciphers = [
  "TLS_AES_128_GCM_SHA256",
  "TLS_CHACHA20_POLY1305_SHA256",
  "TLS_AES_256_GCM_SHA384",
  "ECDHE-ECDSA-AES128-GCM-SHA256",
  "ECDHE-RSA-AES128-GCM-SHA256",
  "ECDHE-ECDSA-CHACHA20-POLY1305",
  "ECDHE-RSA-CHACHA20-POLY1305",
  "ECDHE-ECDSA-AES256-GCM-SHA384",
  "ECDHE-RSA-AES256-GCM-SHA384"
].join(":");
const Tls_Profiles = {
  native: { minVersion: "TLSv1.2", ALPNProtocols: ["http/1.1"] },
  "browser-a": { ciphers: Cipher_List.join(":"), ecdhCurve: "X25519:P-256:P-384", minVersion: "TLSv1.2", ALPNProtocols: ["http/1.1"] },
  "browser-b": { ciphers: [...Cipher_List].reverse().join(":"), ecdhCurve: "X25519:P-256", minVersion: "TLSv1.2", ALPNProtocols: ["http/1.1"] },
  "browser-modern": { ciphers: Modern_Ciphers, ecdhCurve: "X25519:P-256:P-384", minVersion: "TLSv1.2", honorCipherOrder: true, ALPNProtocols: ["http/1.1"] }
};
const Stealth_Profiles = {
  chrome: {
    family: "chromium",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    acceptLanguage: "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
    secChUa: '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    secChUaMobile: "?0",
    secChUaPlatform: '"Windows"'
  },
  "chrome-mac": {
    family: "chromium",
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    acceptLanguage: "zh-CN,zh;q=0.9,en;q=0.8",
    secChUa: '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    secChUaMobile: "?0",
    secChUaPlatform: '"macOS"'
  },
  edge: {
    family: "chromium",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
    acceptLanguage: "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
    secChUa: '"Microsoft Edge";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    secChUaMobile: "?0",
    secChUaPlatform: '"Windows"'
  },
  firefox: {
    family: "gecko",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
    acceptLanguage: "zh-CN,zh;q=0.8,en-US;q=0.5,en;q=0.3"
  },
  safari: {
    family: "webkit",
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    acceptLanguage: "zh-CN,zh-Hans;q=0.9,en-US;q=0.8"
  }
};
const Stealth_Accept = {
  document: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
  api: "application/json, text/plain, */*",
  image: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8"
};
const Stealth_Names = ["chrome", "chrome-mac", "edge", "firefox", "safari"];
const Accept_Encoding = typeof zlib.createZstdDecompress === "function" ? "gzip, deflate, br, zstd" : "gzip, deflate, br";
const Fatal_Codes = new Set([
  "E_Http_Aborted",
  "E_Http_Target_Refused",
  "E_Http_Protocol_Refused",
  "E_Http_Url_Invalid",
  "E_Http_Tls",
  "E_Http_Body_Limit",
  "E_Http_Decompress_Failed",
  "E_Http_Proxy_Auth",
  "E_Http_Proxy_Tunnel",
  "E_Http_Breaker_Open",
  "E_Http_Redirect_Limit"
]);
const Sensitive_Headers = /^(authorization|cookie|proxy-authorization)$/i;
const Redirect_Codes = new Set([301, 302, 303, 307, 308]);
const Retriable_Codes = new Set([408, 425, 429, 500, 502, 503, 504]);

const Build_Limit_Error = (code, message) => {
  const err = new Error(message);
  err.code = code;
  return err;
};

const Resolve_Byte_Limit = (value, fallback) => {
  const numericValue = Number(value);
  if (Number.isFinite(numericValue) && numericValue > 0) return Math.floor(numericValue);
  return fallback;
};

const Decode_Text = (buffer, headers) => {
  const contentType = String(headers?.["content-type"] || "");
  const charsetMatch = contentType.match(/charset\s*=\s*"?([^";]+)"?/i);
  const label = (charsetMatch ? charsetMatch[1].trim().toLowerCase() : "utf-8").replace(/^utf8$/, "utf-8");
  if (label === "utf-8") return buffer.toString("utf-8");
  try {
    return new TextDecoder(label).decode(buffer);
  } catch {
    return buffer.toString("utf-8");
  }
};

const Build_Decoder = (encoding) => {
  const value = String(encoding || "").toLowerCase().trim();
  if (!value || value === "identity") return null;
  if (value.includes("br")) return zlib.createBrotliDecompress();
  if (value.includes("zstd")) return typeof zlib.createZstdDecompress === "function" ? zlib.createZstdDecompress() : false;
  if (value.includes("gzip") || value.includes("deflate")) return zlib.createUnzip();
  return false;
};

const Parse_Retry_After_Ms = (val, now = Date.now()) => {
  const raw = Array.isArray(val) ? val[0] : val;
  if (raw === undefined || raw === null || raw === "") return 0;
  const trimmed = String(raw).trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    if (!Number.isFinite(secs) || secs <= 0) return 0;
    return Math.min(secs, Retry_After_Cap_Sec) * 1000;
  }
  const at = Date.parse(trimmed);
  if (!Number.isFinite(at)) return 0;
  const deltaSec = Math.ceil((at - now) / 1000);
  if (deltaSec <= 0) return 0;
  return Math.min(deltaSec, Retry_After_Cap_Sec) * 1000;
};

const Collect_Body_Limit = (stream, maxBodyBytes, asBuffer = false, headers = null) => {
  const bodyLimit = Resolve_Byte_Limit(maxBodyBytes, Default_Max_Body_Bytes);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    let ended = false;
    const clearListeners = () => {
      stream.off("data", onData);
      stream.off("end", onEnd);
      stream.off("error", onError);
      stream.off("aborted", onAborted);
      stream.off("close", onClose);
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearListeners();
      reject(err);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      clearListeners();
      const buffer = Buffer.concat(chunks);
      try {
        resolve(asBuffer ? buffer : Decode_Text(buffer, headers));
      } catch (err) {
        reject(err);
      }
    };
    const onData = (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > bodyLimit) {
        const limitError = Build_Limit_Error("E_Http_Body_Limit", `HTTP响应体超限(${totalBytes}/${bodyLimit})`);
        if (typeof stream.destroy === "function") stream.destroy(limitError);
        return fail(limitError);
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      ended = true;
      if (stream.complete === false) return fail(Build_Limit_Error("E_Http_Premature_Close", "响应流在未完整接收前结束，已终止本次请求"));
      finish();
    };
    const onError = (err) => fail(err);
    const onAborted = () => fail(Build_Limit_Error("E_Http_Premature_Close", "响应传输中断，已终止本次请求"));
    const onClose = () => {
      if (settled) return;
      if (!ended || stream.complete === false) fail(Build_Limit_Error("E_Http_Premature_Close", "响应连接提前关闭，已终止本次请求"));
      else finish();
    };
    stream.on("data", onData);
    stream.on("end", onEnd);
    stream.on("error", onError);
    stream.on("aborted", onAborted);
    stream.on("close", onClose);
  });
};

const Collect_Decoded = (stream, decoder, maxBodyBytes, asBuffer, headers) => {
  const bodyLimit = Resolve_Byte_Limit(maxBodyBytes, Default_Max_Body_Bytes);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    let resEnded = false;
    const clearListeners = () => {
      decoder.off("data", onDecoderData);
      decoder.off("end", onDecoderEnd);
      decoder.off("error", onDecoderError);
      stream.off("end", onStreamEnd);
      stream.off("error", onStreamError);
      stream.off("aborted", onStreamAborted);
      stream.off("close", onStreamClose);
    };
    const stop = () => {
      clearListeners();
      if (typeof stream.unpipe === "function") stream.unpipe(decoder);
      if (typeof stream.destroy === "function") stream.destroy();
      if (typeof decoder.destroy === "function") decoder.destroy();
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      stop();
      reject(err);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      clearListeners();
      const buffer = Buffer.concat(chunks);
      try {
        resolve(asBuffer ? buffer : Decode_Text(buffer, headers));
      } catch (err) {
        reject(err);
      }
    };
    const onDecoderData = (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > bodyLimit) return fail(Build_Limit_Error("E_Http_Body_Limit", `HTTP响应体超限(${totalBytes}/${bodyLimit})`));
      chunks.push(chunk);
    };
    const onDecoderEnd = () => {
      if (stream.complete === false) return fail(Build_Limit_Error("E_Http_Premature_Close", "响应流在未完整接收前结束，已终止本次请求"));
      finish();
    };
    const onDecoderError = (err) => fail(Build_Limit_Error("E_Http_Decompress_Failed", `响应解压没有完成: ${err.message}`));
    const onStreamEnd = () => {
      resEnded = true;
      if (stream.complete === false) fail(Build_Limit_Error("E_Http_Premature_Close", "响应流在未完整接收前结束，已终止本次请求"));
    };
    const onStreamError = (err) => fail(err);
    const onStreamAborted = () => fail(Build_Limit_Error("E_Http_Premature_Close", "响应传输中断，已终止本次请求"));
    const onStreamClose = () => {
      if (settled) return;
      if (!resEnded || stream.complete === false) fail(Build_Limit_Error("E_Http_Premature_Close", "响应连接提前关闭，已终止本次请求"));
    };
    decoder.on("data", onDecoderData);
    decoder.on("end", onDecoderEnd);
    decoder.on("error", onDecoderError);
    stream.on("end", onStreamEnd);
    stream.on("error", onStreamError);
    stream.on("aborted", onStreamAborted);
    stream.on("close", onStreamClose);
    stream.pipe(decoder);
  });
};

const Collect_Response = (res, opts) => {
  const encoding = res.headers["content-encoding"];
  const decoder = Build_Decoder(encoding);
  if (decoder === false) {
    if (typeof res.destroy === "function") res.destroy();
    return Promise.reject(Build_Limit_Error("E_Http_Decompress_Failed", `响应声明为 ${encoding} 但本机不支持该压缩方式`));
  }
  if (!decoder) return Collect_Body_Limit(res, opts.max_body_bytes, opts.asBuffer, res.headers);
  return Collect_Decoded(res, decoder, opts.max_body_bytes, opts.asBuffer, res.headers);
};

const isPrivateHost = (hostname) => {
  const hn = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!hn) return true;
  if (hn === "localhost" || hn === "localhost.localdomain" || hn === "ip6-localhost" || hn === "ip6-loopback") return true;
  if (hn === "metadata" || hn === "metadata.google.internal" || hn === "metadata.goog" || hn === "instance-data") return true;
  if (hn.endsWith(".localhost") || hn.endsWith(".local") || hn.endsWith(".internal") || hn.endsWith(".localdomain")) return true;

  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hn);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && (b === 168 || b === 0)) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }

  if (hn.includes(":")) {
    if (hn === "::" || hn === "::1") return true;
    const mapped = /^::ffff:(.+)$/.exec(hn);
    if (mapped) {
      const dotted = /^(\d{1,3}\.){3}\d{1,3}$/.test(mapped[1]) ? mapped[1] : "";
      if (dotted) return isPrivateHost(dotted);
      const hex = mapped[1].split(":").filter(Boolean);
      if (hex.length === 2) {
        const hi = parseInt(hex[0], 16);
        const lo = parseInt(hex[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) return isPrivateHost(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
      }
    }
    if (/^f[cd]/.test(hn) || /^fe[89ab]/.test(hn) || /^ff/.test(hn)) return true;
  }
  return false;
};

const Num_Or = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const Host_Key = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return String(url || "").slice(0, 64);
  }
};

const Host_Hash = (host) => {
  let hash = 0;
  const value = String(host || "");
  for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  return hash;
};

const Build_Fail = (code, message, phase = "request", retriable = false) => ({
  success: false,
  status: 0,
  headers: null,
  body: null,
  notModified: false,
  attempts: 1,
  timings: null,
  reused: false,
  error: { code, message, phase, retriable }
});

const Build_Err = (code, message) => {
  const err = new Error(message);
  err.code = code;
  return err;
};

const Error_Code_Of = (err, externalAbort = false) => {
  let cur = err;
  for (let depth = 0; cur && depth < 6; depth += 1) {
    const code = String(cur?.code || "");
    if (code.startsWith("E_Http_")) return code;
    if (cur?.name === "TimeoutError") return "E_Http_Total_Timeout";
    cur = cur?.cause;
  }
  if (err?.name === "AbortError" || err?.code === "ABORT_ERR") {
    return externalAbort ? "E_Http_Aborted" : "E_Http_Network";
  }
  const code = String(err?.code || "");
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "E_Http_Dns";
  if (code === "CERT_HAS_EXPIRED" || code.startsWith("CERT_") || code.startsWith("ERR_TLS") || code === "EPROTO" || code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE") return "E_Http_Tls";
  return "E_Http_Network";
};

const From_Error = (err, phase, externalAbort = false) => {
  const code = Error_Code_Of(err, externalAbort);
  return {
    success: false,
    status: 0,
    headers: err?.headers || null,
    body: null,
    notModified: false,
    attempts: 1,
    reused: false,
    error: { code, message: err?.message || "请求没有完成", phase, retriable: !Fatal_Codes.has(code) }
  };
};

const Is_External_Abort = (opts) => Boolean(opts?.extSignal?.aborted || opts?.opSignal?.aborted);

const Await_With_Signal = async (promise, signal = null, buildErr = null) => {
  if (signal?.aborted) throw signal.reason || (buildErr ? buildErr() : Build_Err("E_Http_Aborted", "请求已取消"));
  if (!signal) return promise;
  let onAbort = null;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        onAbort = () => reject(signal.reason || (buildErr ? buildErr() : Build_Err("E_Http_Aborted", "请求已取消")));
        signal.addEventListener("abort", onAbort, { once: true });
      })
    ]);
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
};

const isNoProxy = (hostname, extraNoProxy = "") => {
  const combined = [process.env.NO_PROXY || process.env.no_proxy || "", String(extraNoProxy || "")].filter(Boolean).join(",");
  const hn = String(hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!hn) return false;
  if (hn === "localhost" || hn === "127.0.0.1" || hn === "::1" || hn === "host.docker.internal") return true;
  if (!combined) return false;
  const entries = combined
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  for (const rawEntry of entries) {
    if (rawEntry === "*") return true;
    if (rawEntry === "<local>") {
      if (!hn.includes(".")) return true;
      continue;
    }
    let hostPattern = rawEntry;
    if (hostPattern.startsWith("[")) {
      const endBracket = hostPattern.indexOf("]");
      if (endBracket > 0) hostPattern = hostPattern.slice(1, endBracket);
    } else if (!net.isIP(hostPattern)) {
      hostPattern = hostPattern.replace(/:\d+$/, "");
    }
    hostPattern = hostPattern.replace(/\.$/, "");
    if (!hostPattern) continue;
    if (hostPattern.startsWith("*.")) {
      const domain = hostPattern.slice(2);
      if (domain && (hn === domain || hn.endsWith(`.${domain}`))) return true;
      continue;
    }
    if (hostPattern.startsWith(".")) {
      const domain = hostPattern.slice(1);
      if (domain && (hn === domain || hn.endsWith(hostPattern))) return true;
      continue;
    }
    if (hn === hostPattern || (!net.isIP(hostPattern) && hn.endsWith(`.${hostPattern}`))) return true;
  }
  return false;
};

const Tunnel_Watch = (raw, tlsSocket, opts) => {
  const release = () => {
    if (!tlsSocket.destroyed) tlsSocket.destroy();
    if (!raw.destroyed) raw.destroy();
  };
  opts.signal?.addEventListener("abort", release, { once: true });
  tlsSocket.once("close", () => {
    opts.signal?.removeEventListener("abort", release);
    if (!raw.destroyed) raw.destroy();
  });
};

export function HermesClient(ctx = {}) {
  const { Hestia, Proteus, Nomos } = ctx;
  const Hades = Resolve_Hades(ctx);
  const nowMs = typeof ctx.now === "function" ? ctx.now : Date.now;
  const pools = typeof ctx.getPools === "function" ? ctx.getPools() : new Map();
  const hosts = new Map();
  const retryBudget = new Map();
  const flight = new Map();
  const dnsCache = new Map();
  const uaCache = new Map();
  const activeOps = new Set();
  const socksRest = new WeakMap();
  let blockV4 = null;
  let blockV6 = null;

  const V4_List = () => {
    if (!blockV4) {
      const list = new net.BlockList();
      [
        ["0.0.0.0", 8],
        ["10.0.0.0", 8],
        ["100.64.0.0", 10],
        ["127.0.0.0", 8],
        ["169.254.0.0", 16],
        ["172.16.0.0", 12],
        ["192.0.0.0", 24],
        ["192.0.2.0", 24],
        ["192.168.0.0", 16],
        ["198.18.0.0", 15],
        ["198.51.100.0", 24],
        ["203.0.113.0", 24],
        ["224.0.0.0", 4],
        ["240.0.0.0", 4]
      ].forEach(([address, prefix]) => list.addSubnet(address, prefix, "ipv4"));
      blockV4 = list;
    }
    return blockV4;
  };

  const V6_List = () => {
    if (!blockV6) {
      const list = new net.BlockList();
      [
        ["::", 128],
        ["::1", 128],
        ["fc00::", 7],
        ["fe80::", 10],
        ["ff00::", 8],
        ["2001:db8::", 32]
      ].forEach(([address, prefix]) => list.addSubnet(address, prefix, "ipv6"));
      blockV6 = list;
    }
    return blockV6;
  };

  const isFakeIpV4 = (address) => {
    const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(address || ""));
    if (!v4) return false;
    return Number(v4[1]) === 198 && (Number(v4[2]) === 18 || Number(v4[2]) === 19);
  };

  const isBlockedAddress = (address, allowFakeIp = false) => {
    const raw = String(address || "").replace(/^\[|\]$/g, "");
    const mapped = raw.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i);
    if (mapped) return isBlockedAddress(mapped[1], allowFakeIp);
    const version = net.isIP(raw);
    if (version === 0) return true;
    if (allowFakeIp && version === 4 && isFakeIpV4(raw)) return false;
    const list = version === 4 ? V4_List() : V6_List();
    return list.check(raw, version === 4 ? "ipv4" : "ipv6");
  };

  const Lookup_Pinned = async (hostname, signal = null) => {
    const key = String(hostname || "").toLowerCase();
    const allowFakeIp = net.isIP(key.replace(/^\[|\]$/g, "")) === 0;
    const now = Date.now();
    const cached = dnsCache.get(key);
    let list = cached && now - cached.at < Dns_TTL ? cached.list : null;
    if (!list) {
      try {
        list = await Await_With_Signal(
          dns.promises.lookup(key, { all: true, verbatim: true }),
          signal,
          () => Build_Err("E_Http_Aborted", "请求已取消")
        );
      } catch (err) {
        if (String(err?.code || "").startsWith("E_Http_") || err?.name === "AbortError" || err?.name === "TimeoutError") throw err;
        throw Build_Limit_Error("E_Http_Dns", `域名 ${hostname} 无法解析: ${err.code || err.message}`);
      }
      if (!list || list.length === 0) throw Build_Limit_Error("E_Http_Dns", `域名 ${hostname} 无法解析`);
      const blocked = list.find((item) => isBlockedAddress(item.address, allowFakeIp));
      if (blocked) throw Build_Limit_Error("E_Http_Target_Refused", `域名 ${hostname} 解析到本机或内网地址(${blocked.address})，已拒绝访问`);
      dnsCache.set(key, { list, at: now });
    }
    return (name, options, callback) => {
      if (options && options.all) return callback(null, list);
      return callback(null, list[0].address, list[0].family);
    };
  };

  const Block_Private = (url) => {
    try {
      const target = new URL(url);
      if (target.protocol !== "http:" && target.protocol !== "https:") {
        return Build_Fail("E_Http_Protocol_Refused", `仅支持 http 与 https 地址，当前地址以 ${target.protocol} 开头`, "guard", false);
      }
      if (isPrivateHost(target.hostname)) {
        return Build_Fail("E_Http_Target_Refused", "目标地址指向本机或内网，已拒绝访问", "guard", false);
      }
    } catch {
      return Build_Fail("E_Http_Url_Invalid", "地址没认出来，要填完整的链接，例如 https://example.com/path", "guard", false);
    }
    return null;
  };

  const createCookieJar = () => {
    const entries = new Map();
    const parseAttrs = (rawCookie, requestUrl) => {
      const target = new URL(requestUrl);
      const parts = String(rawCookie || "").split(";").map((part) => part.trim()).filter(Boolean);
      if (parts.length === 0) return null;
      const eqIdx = parts[0].indexOf("=");
      if (eqIdx <= 0) return null;
      const name = parts[0].slice(0, eqIdx).trim();
      const value = parts[0].slice(eqIdx + 1).trim();
      const reqHost = target.hostname.toLowerCase();
      let domain = reqHost;
      let hostOnly = true;
      let cookiePath = "/";
      let secure = false;
      let expiresAt = 0;

      for (let i = 1; i < parts.length; i++) {
        const seg = parts[i];
        const segEq = seg.indexOf("=");
        const attrKey = (segEq >= 0 ? seg.slice(0, segEq) : seg).trim().toLowerCase();
        const attrVal = segEq >= 0 ? seg.slice(segEq + 1).trim() : "";
        if (attrKey === "domain" && attrVal) {
          const cleanDomain = attrVal.replace(/^\.+/, "").toLowerCase();
          if (cleanDomain.includes(".") && (reqHost === cleanDomain || reqHost.endsWith(`.${cleanDomain}`))) {
            domain = cleanDomain;
            hostOnly = false;
          } else {
            return null;
          }
        } else if (attrKey === "path" && attrVal.startsWith("/")) {
          cookiePath = attrVal;
        } else if (attrKey === "secure") {
          secure = true;
        } else if (attrKey === "max-age") {
          const sec = Number(attrVal);
          if (Number.isFinite(sec)) expiresAt = sec <= 0 ? 1 : Date.now() + sec * 1000;
        } else if (attrKey === "expires" && !expiresAt) {
          const ts = Date.parse(attrVal);
          if (Number.isFinite(ts)) expiresAt = ts;
        }
      }
      return { name, value, domain, hostOnly, path: cookiePath, secure, expiresAt };
    };

    const setCookies = (requestUrl, setCookieHeaders) => {
      const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : setCookieHeaders ? [setCookieHeaders] : [];
      for (const raw of list) {
        let parsed = null;
        try {
          parsed = parseAttrs(raw, requestUrl);
        } catch {
          parsed = null;
        }
        if (!parsed) continue;
        const key = `${parsed.domain}|${parsed.path}|${parsed.name}`;
        if (parsed.expiresAt > 0 && parsed.expiresAt <= Date.now()) entries.delete(key);
        else entries.set(key, parsed);
      }
    };

    const getHeader = (requestUrl) => {
      let target = null;
      try {
        target = new URL(requestUrl);
      } catch {
        return "";
      }
      const now = Date.now();
      const host = target.hostname.toLowerCase();
      const isHTTPS = target.protocol === "https:";
      const reqPath = target.pathname || "/";
      const matched = [];
      for (const [key, item] of entries.entries()) {
        if (item.expiresAt > 0 && item.expiresAt <= now) {
          entries.delete(key);
          continue;
        }
        if (item.secure && !isHTTPS) continue;
        const isDomainMatch = item.hostOnly ? host === item.domain : host === item.domain || host.endsWith(`.${item.domain}`);
        if (!isDomainMatch || !reqPath.startsWith(item.path)) continue;
        matched.push(`${item.name}=${item.value}`);
      }
      return matched.join("; ");
    };

    return {
      setCookies,
      getHeader,
      clear: () => entries.clear(),
      get size() {
        return entries.size;
      }
    };
  };

  const buildStealthHeaders = (targetUrl, options = {}) => {
    let target = null;
    try {
      target = new URL(targetUrl);
    } catch {
      target = null;
    }
    const host = target?.hostname || "";
    const profileKey =
      typeof options.stealth === "string" && Stealth_Profiles[options.stealth]
        ? options.stealth
        : Stealth_Names[Host_Hash(host) % Stealth_Names.length];
    const recipe = Stealth_Profiles[profileKey] || Stealth_Profiles.chrome;
    const acceptMode = options.stealthAccept === "api" || options.stealthAccept === "image" ? options.stealthAccept : "document";
    let fetchSite = "none";
    if (options.referer && target) {
      try {
        const refUrl = new URL(options.referer, target.href);
        if (refUrl.origin === target.origin) fetchSite = "same-origin";
        else if (refUrl.hostname.split(".").slice(-2).join(".") === target.hostname.split(".").slice(-2).join(".")) fetchSite = "same-site";
        else fetchSite = "cross-site";
      } catch {}
    }
    const headers = {
      "User-Agent": recipe.userAgent,
      Accept: Stealth_Accept[acceptMode],
      "Accept-Language": options.acceptLanguage || recipe.acceptLanguage,
      "Sec-Fetch-Site": fetchSite,
      "Sec-Fetch-Mode": acceptMode === "api" ? "cors" : acceptMode === "image" ? "no-cors" : "navigate",
      "Sec-Fetch-Dest": acceptMode === "api" ? "empty" : acceptMode === "image" ? "image" : "document"
    };
    if (acceptMode === "document") {
      headers["Sec-Fetch-User"] = "?1";
      headers["Upgrade-Insecure-Requests"] = "1";
    }
    if (recipe.family === "chromium") {
      headers["sec-ch-ua"] = recipe.secChUa;
      headers["sec-ch-ua-mobile"] = recipe.secChUaMobile;
      headers["sec-ch-ua-platform"] = recipe.secChUaPlatform;
    }
    if (options.referer) headers.Referer = String(options.referer);
    return headers;
  };

  const Read_Jar_Cookie = (cookieJar, targetUrl) => {
    if (!cookieJar || typeof cookieJar.getHeader !== "function") return "";
    try {
      return String(cookieJar.getHeader(targetUrl) || "");
    } catch {
      return "";
    }
  };

  const Store_Response_Cookies = (targetUrl, res, opts) => {
    const jar = opts?.cookieJar;
    const setCookie = res?.headers?.["set-cookie"];
    if (!jar || !setCookie || typeof jar.setCookies !== "function") return;
    try {
      jar.setCookies(targetUrl, setCookie);
    } catch {}
  };

  const Release_Agent = (key) => {
    const pool = pools.get(key);
    if (!pool) return;
    pools.delete(key);
    try {
      pool.agent.destroy();
    } catch {}
    if (typeof Hestia?.unregister === "function") {
      try {
        Hestia.unregister(`HTTP_Agent:${key}`);
      } catch {}
    }
  };

  const Trim_Pools = () => {
    const now = Date.now();
    const entries = Array.from(pools.entries()).sort((left, right) => left[1].used - right[1].used);
    for (const [key, pool] of entries) {
      if (now - pool.used > Pool_TTL || pools.size > Pool_Limit) Release_Agent(key);
    }
  };

  const Acquire_Agent = (isHTTP, profile) => {
    const key = `${isHTTP ? "http" : "https"}|${profile}`;
    const now = Date.now();
    const hit = pools.get(key);
    if (hit && now - hit.born < Pool_TTL) {
      hit.used = now;
      return hit.agent;
    }
    if (hit) Release_Agent(key);
    const recipe = Tls_Profiles[profile] || Tls_Profiles.native;
    const agent = isHTTP ? new http.Agent({ ...Agent_Opts }) : new https.Agent({ ...recipe, ...Agent_Opts });
    pools.set(key, { agent, born: now, used: now, profile });
    const agentId = `HTTP_Agent:${key}`;
    if (typeof Hestia?.register === "function") {
      Hestia.register("HTTP_Agent", agentId, agent, () => {
        try {
          agent.destroy();
        } catch {}
      });
    }
    Trim_Pools();
    return agent;
  };

  const Pick_Ua = async (platform = "") => {
    const key = String(platform || "").trim().toLowerCase() || "shared";
    const now = Date.now();
    const hit = uaCache.get(key);
    if (hit?.value && now - hit.at < Ua_TTL) return hit.value;
    if (hit?.pending) return hit.pending;
    const slot = hit || { value: null, at: 0, pending: null };
    slot.pending = (async () => {
      try {
        const ua = await Nomos?.CleanDataPool?.("UA_Pool", Hades, { randomUA: true, platform });
        if (ua) {
          slot.value = ua;
          slot.at = Date.now();
        }
        return ua || slot.value || Default_Ua;
      } catch {
        return slot.value || Default_Ua;
      } finally {
        slot.pending = null;
      }
    })();
    uaCache.set(key, slot);
    return slot.pending;
  };

  const Proxy_Entry = (sysProxy, proxyContext = null) => {
    if (sysProxy && Array.isArray(sysProxy.entries) && sysProxy.entries.length > 0) {
      const pick = (schemes) => sysProxy.entries.find((entry) => schemes.includes(String(entry.scheme || "").toLowerCase()));
      return pick(["http"]) || pick(["https"]) || pick(["socks5", "socks"]) || sysProxy.entries[0];
    }
    if (sysProxy && sysProxy.host && Number.isFinite(Number(sysProxy.port))) {
      return { host: sysProxy.host, port: Number(sysProxy.port), scheme: sysProxy.scheme || "http", auth: sysProxy.auth || null };
    }
    if (proxyContext && proxyContext.host && proxyContext.port) {
      return { host: proxyContext.host, port: Number(proxyContext.port), scheme: proxyContext.protocol || "http", auth: proxyContext.auth || null };
    }
    return null;
  };

  const Resolve_Route = async (target, opts, isGitcode, budgetSignal = null) => {
    const family = Number(opts.family) > 0 ? Number(opts.family) : 0;
    const slot = Math.floor(Date.now() / Profile_TTL);
    const profile = opts.profile && Tls_Profiles[opts.profile] ? opts.profile : Profile_Names[(Host_Hash(target.hostname) + slot) % Profile_Names.length];
    const direct = { useProxy: false, proxy: null, family, profile };
    if (opts.proxy && opts.proxy.host && Number.isFinite(Number(opts.proxy.port))) {
      const noProxy = isNoProxy(target.hostname, opts.proxy.noProxy || "");
      if (!noProxy || opts.forceProxy) return { useProxy: true, proxy: Proxy_Entry(opts.proxy), family, profile };
      return direct;
    }
    if (opts.skipRoute || opts.skipSense || opts.skipProxy) return direct;
    if (isGitcode && !opts.forceProxy) return direct;
    const env = typeof ctx.getCachedEnv === "function" ? ctx.getCachedEnv() : null;
    const sense =
      typeof ctx.getSenseSnapshot === "function"
        ? await Await_With_Signal(ctx.getSenseSnapshot(env, { blocking: false, signal: budgetSignal }), budgetSignal)
        : null;
    const mode = sense?.mode;
    let finalFamily = family;
    if (mode === Proteus?.State?.V6_TURBO) finalFamily = 6;
    const sysProxy =
      typeof ctx.getSystemProxy === "function"
        ? await Await_With_Signal(ctx.getSystemProxy({ signal: budgetSignal }), budgetSignal)
        : null;
    const noProxy = isNoProxy(target.hostname, sysProxy?.noProxy || "");
    const entry = Proxy_Entry(sysProxy, sense?.vector?.proxyContext || null);
    if (entry && mode !== Proteus?.State?.AIRLOCK && !noProxy) return { useProxy: true, proxy: entry, family: finalFamily, profile };
    return { useProxy: false, proxy: null, family: finalFamily, profile };
  };

  const Build_Headers = async (target, opts, profile = "", budgetSignal = null) => {
    const headers = {};
    if (opts.stealth) Object.assign(headers, buildStealthHeaders(target.href, opts));
    const setHeaderCI = (name, value) => {
      const lower = name.toLowerCase();
      for (const existing of Object.keys(headers)) {
        if (existing.toLowerCase() === lower) delete headers[existing];
      }
      headers[name] = value;
    };
    for (const [key, value] of Object.entries(opts.headers || {})) setHeaderCI(key, value);
    const isHeaderSet = (name) => Object.keys(headers).some((key) => key.toLowerCase() === name);
    if (!isHeaderSet("host")) headers.Host = target.host;
    if (!isHeaderSet("user-agent") && !opts.skipUAPool) {
      const ua = await Await_With_Signal(Pick_Ua(Profile_Platform[profile] || ""), budgetSignal);
      if (ua) headers["User-Agent"] = ua;
    }
    if (!isHeaderSet("cookie") && opts.cookieJar) {
      const jarCookie = Read_Jar_Cookie(opts.cookieJar, target.href);
      if (jarCookie) headers.Cookie = jarCookie;
    }
    const isRange = Object.keys(headers).some((name) => /^range$/i.test(name));
    if (!isHeaderSet("accept-encoding") && !isRange) headers["Accept-Encoding"] = opts.streamRaw ? "identity" : Accept_Encoding;
    if (!isHeaderSet("connection")) headers.Connection = "keep-alive";
    if (opts.etag) headers["If-None-Match"] = opts.etag;
    if (opts.lastModified) headers["If-Modified-Since"] = opts.lastModified;
    if (opts.body !== null && opts.body !== undefined && typeof opts.body?.pipe !== "function" && !isHeaderSet("content-length")) {
      headers["Content-Length"] = String(Buffer.byteLength(opts.body));
    }
    return headers;
  };

  const Create_Direction_Traffic = (now) => ({
    samples: [],
    rateEwma: null,
    ttfbEwmaMs: null,
    jitterEwmaMs: null,
    lastActiveMs: null,
    windowLimit: Min_Window_Limit,
    active: 0,
    waiters: [],
    epochStart: now,
    epochBytes: 0,
    epochActiveMs: 0,
    epochHadFault: false,
    epochSaturated: false,
    prevEpochThroughput: 0,
    consecutiveGainWindows: 0
  });

  const Normalize_Direction = (direction) => (direction === "upload" ? "upload" : "download");

  const Host_State = (host) => {
    let slot = hosts.get(host);
    const now = nowMs();
    if (!slot) {
      slot = {
        requests: 0,
        success: 0,
        failures: 0,
        retries: 0,
        limited: 0,
        reused: 0,
        consecutive: 0,
        samples: [],
        last_code: null,
        last_at: 0,
        breaker: { state: "closed", at: 0 },
        traffic: {
          download: Create_Direction_Traffic(now),
          upload: Create_Direction_Traffic(now)
        }
      };
      hosts.set(host, slot);
    }
    if (hosts.size > 64) {
      const entries = Array.from(hosts.entries())
        .filter(([, entry]) => entry.traffic.download.active === 0 && entry.traffic.upload.active === 0 && entry.traffic.download.waiters.length === 0 && entry.traffic.upload.waiters.length === 0)
        .sort((left, right) => left[1].last_at - right[1].last_at);
      const overflow = hosts.size - 64;
      for (let index = 0; index < Math.min(overflow, entries.length); index += 1) hosts.delete(entries[index][0]);
    }
    return slot;
  };

  const Prune_Traffic_Samples = (dir, now) => {
    while (dir.samples.length > 0 && now - dir.samples[0].at > Traffic_Window_Ms) dir.samples.shift();
    while (dir.samples.length > Traffic_Sample_Cap) dir.samples.shift();
  };

  const Drain_Gate = (dir) => {
    while (dir.active < dir.windowLimit && dir.waiters.length > 0) {
      const waiter = dir.waiters.shift();
      waiter.wake();
    }
  };

  const Eval_Traffic_Epoch = (dir, now) => {
    if (now - dir.epochStart < Eval_Epoch_Ms) return;
    if (dir.epochBytes > 0) {
      const epochSec = Math.max(0.001, dir.epochActiveMs / 1000);
      const throughput = dir.epochBytes / epochSec;
      if (!dir.epochHadFault && dir.epochSaturated && dir.prevEpochThroughput > 0 && throughput >= dir.prevEpochThroughput * 1.1) {
        dir.consecutiveGainWindows += 1;
        if (dir.consecutiveGainWindows >= 2 && dir.windowLimit < Max_Window_Limit) {
          dir.windowLimit = Math.min(Max_Window_Limit, dir.windowLimit * 2);
          dir.consecutiveGainWindows = 0;
          Drain_Gate(dir);
        }
      } else if (dir.prevEpochThroughput > 0 && throughput <= dir.prevEpochThroughput * 0.75) {
        dir.windowLimit = Math.max(Min_Window_Limit, Math.floor(dir.windowLimit / 2));
        dir.consecutiveGainWindows = 0;
      } else if (dir.prevEpochThroughput > 0 && throughput < dir.prevEpochThroughput * 1.1) {
        dir.consecutiveGainWindows = 0;
      }
      dir.prevEpochThroughput = throughput;
    }
    dir.epochStart = now;
    dir.epochBytes = 0;
    dir.epochActiveMs = 0;
    dir.epochHadFault = false;
    dir.epochSaturated = dir.active >= dir.windowLimit || dir.waiters.length > 0;
  };

  const Record_Ttfb = (host, direction, ttfbMs) => {
    if (!Number.isFinite(ttfbMs) || ttfbMs < 0) return;
    const slot = Host_State(host);
    const dir = slot.traffic[Normalize_Direction(direction)];
    dir.ttfbEwmaMs = dir.ttfbEwmaMs === null ? ttfbMs : Traffic_Ewma_Alpha * ttfbMs + (1 - Traffic_Ewma_Alpha) * dir.ttfbEwmaMs;
  };

  const isFaultOutcome = (status, errCode, hasRetryAfter = false) => {
    const code = Number(status) || 0;
    if (code === 408 || code === 429 || (code === 503 && hasRetryAfter)) return true;
    return errCode === "E_Http_Total_Timeout" || errCode === "E_Http_Header_Timeout" || errCode === "E_Http_Idle_Timeout" || errCode === "E_Http_Connect_Timeout";
  };

  const Record_Transfer = (host, direction, info = {}) => {
    const slot = Host_State(host);
    const dir = slot.traffic[Normalize_Direction(direction)];
    const now = nowMs();
    Prune_Traffic_Samples(dir, now);
    Eval_Traffic_Epoch(dir, now);
    const bytes = Math.max(0, Number(info.bytes) || 0);
    const activeMs = Number(info.activeMs) || 0;
    if (bytes > 0) {
      const durMs = Math.max(1, activeMs);
      dir.samples.push({ at: now, bytes, activeMs: durMs });
      Prune_Traffic_Samples(dir, now);
      const sampleRate = bytes / (durMs / 1000);
      dir.rateEwma = dir.rateEwma === null ? sampleRate : Traffic_Ewma_Alpha * sampleRate + (1 - Traffic_Ewma_Alpha) * dir.rateEwma;
      if (dir.lastActiveMs !== null) {
        const diff = Math.abs(durMs - dir.lastActiveMs);
        dir.jitterEwmaMs = dir.jitterEwmaMs === null ? diff : Traffic_Ewma_Alpha * diff + (1 - Traffic_Ewma_Alpha) * dir.jitterEwmaMs;
      }
      dir.lastActiveMs = durMs;
      dir.epochBytes += bytes;
      dir.epochActiveMs += durMs;
    }
    if (info.fault) {
      dir.epochHadFault = true;
      dir.windowLimit = Math.max(Min_Window_Limit, Math.floor(dir.windowLimit / 2));
      dir.consecutiveGainWindows = 0;
    }
  };

  const Snapshot_Direction = (host, direction, dir, slot = null) => {
    const now = nowMs();
    const valid = dir ? dir.samples.filter((sample) => now - sample.at <= Traffic_Window_Ms).slice(-Traffic_Sample_Cap) : [];
    let windowRateBps = Cold_Start_Rate_Bps;
    let ewmaRateBps = Cold_Start_Rate_Bps;
    let conservativeRateBps = Cold_Start_Rate_Bps;
    if (valid.length > 0) {
      let sumBytes = 0;
      let sumMs = 0;
      for (const sample of valid) {
        sumBytes += sample.bytes;
        sumMs += sample.activeMs;
      }
      windowRateBps = sumBytes / Math.max(0.001, sumMs / 1000);
      ewmaRateBps = dir.rateEwma ?? windowRateBps;
      conservativeRateBps = Math.max(Cold_Start_Rate_Bps, 0.75 * Math.min(ewmaRateBps, windowRateBps));
    }
    const chunkBytes = Math.round(Math.min(Max_Chunk_Bytes, Math.max(Min_Chunk_Bytes, 2 * conservativeRateBps)));
    const ttfbBudgetMs = dir?.ttfbEwmaMs === null || dir?.ttfbEwmaMs === undefined ? Cold_Start_Ttfb_Budget_Ms : Math.min(Max_Ttfb_Budget_Ms, Math.max(Min_Ttfb_Budget_Ms, Math.round(2 * dir.ttfbEwmaMs)));
    const jitterMs = dir?.jitterEwmaMs === null || dir?.jitterEwmaMs === undefined ? 0 : Math.round(dir.jitterEwmaMs);
    const chunkTimeoutMs = Math.min(Max_Chunk_Timeout_Ms, Math.max(Min_Chunk_Timeout_Ms, Math.round(ttfbBudgetMs + (chunkBytes / conservativeRateBps) * 1000 + 2 * jitterMs)));
    return {
      host,
      direction,
      conservativeRateBps: Math.round(conservativeRateBps),
      ewmaRateBps: Math.round(ewmaRateBps),
      windowRateBps: Math.round(windowRateBps),
      chunkBytes,
      concurrency: dir ? dir.windowLimit : Min_Window_Limit,
      ttfbBudgetMs,
      jitterMs,
      chunkTimeoutMs,
      sampleCount: valid.length,
      hasSamples: valid.length > 0,
      breakerState: slot?.breaker?.state || "closed"
    };
  };

  const getTrafficSnapshot = (target = "", direction = "download") => {
    const dirName = Normalize_Direction(direction);
    if (!target) return Snapshot_Direction("", dirName, null, null);
    let host = String(target || "");
    if (host.includes("://")) host = Host_Key(host);
    const slot = hosts.get(host) || null;
    return Snapshot_Direction(host, dirName, slot ? slot.traffic[dirName] : null, slot);
  };

  const Acquire_Host_Gate = (host, direction, signal) => {
    if (signal?.aborted) {
      return Promise.resolve({ acquired: false, error: From_Error(signal.reason || Build_Err("E_Http_Aborted", "请求已取消"), "queue") });
    }
    const slot = Host_State(host);
    const dir = slot.traffic[Normalize_Direction(direction)];
    if (dir.active < dir.windowLimit) {
      dir.active += 1;
      if (dir.active >= dir.windowLimit) dir.epochSaturated = true;
      let released = false;
      return Promise.resolve({
        acquired: true,
        release: () => {
          if (released) return;
          released = true;
          dir.active = Math.max(0, dir.active - 1);
          Drain_Gate(dir);
        }
      });
    }
    dir.epochSaturated = true;
    return new Promise((resolve) => {
      let settled = false;
      const waiter = {
        wake: () => {
          if (settled) return;
          settled = true;
          if (signal) signal.removeEventListener("abort", onAbort);
          dir.active += 1;
          if (dir.active >= dir.windowLimit) dir.epochSaturated = true;
          let released = false;
          resolve({
            acquired: true,
            release: () => {
              if (released) return;
              released = true;
              dir.active = Math.max(0, dir.active - 1);
              Drain_Gate(dir);
            }
          });
        },
        cancel: (err) => {
          if (settled) return;
          settled = true;
          if (signal) signal.removeEventListener("abort", onAbort);
          resolve({ acquired: false, error: From_Error(err || Build_Err("E_Http_Aborted", "请求已取消"), "queue") });
        }
      };
      const onAbort = () => {
        const idx = dir.waiters.indexOf(waiter);
        if (idx >= 0) dir.waiters.splice(idx, 1);
        waiter.cancel(signal?.reason || Build_Err("E_Http_Aborted", "请求已取消"));
      };
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
      dir.waiters.push(waiter);
    });
  };

  const Host_Note = (host, ok, result) => {
    const slot = Host_State(host);
    const now = nowMs();
    slot.requests += 1;
    slot.last_at = now;
    const ttfbMs = result?.timings?.firstByte;
    if (Number.isFinite(ttfbMs) && ttfbMs >= 0) Record_Ttfb(host, "download", ttfbMs);
    if (ok) {
      slot.success += 1;
      slot.consecutive = 0;
      slot.breaker.state = "closed";
      slot.last_code = result?.status || null;
      if (result?.reused) slot.reused += 1;
      const ms = result?.timings?.total;
      if (Number.isFinite(ms)) {
        slot.samples.push(ms);
        if (slot.samples.length > Sample_Size) slot.samples.shift();
      }
      return;
    }
    slot.failures += 1;
    slot.consecutive += 1;
    slot.last_code = result?.status || result?.error?.code || null;
    if (result?.status === 429) slot.limited += 1;
    const hasRetryAfter = Boolean(result?.headers?.["retry-after"]);
    if (isFaultOutcome(result?.status, result?.error?.code, hasRetryAfter)) {
      const dirName = result?.direction === "upload" ? "upload" : "download";
      Record_Transfer(host, dirName, { bytes: 0, activeMs: 0, ok: false, fault: true, status: result?.status || 0 });
    }
    const ratioOpen = slot.requests >= 10 && slot.failures / slot.requests >= 0.5;
    if (slot.breaker.state === "half" || slot.consecutive >= Breaker_Fails || ratioOpen) {
      slot.breaker.state = "open";
      slot.breaker.at = now;
    }
  };

  const isBreakerBlocked = (host) => {
    const slot = hosts.get(host);
    if (!slot || slot.breaker.state === "closed" || slot.breaker.state === "half") return false;
    if (nowMs() - slot.breaker.at < Breaker_Cool) return true;
    slot.breaker.state = "half";
    return false;
  };

  const Budget_Take = (host) => {
    const now = nowMs();
    const slot = retryBudget.get(host) || { retry: 0, minute: 0, minute_at: now };
    if (now - slot.minute_at >= 60000) {
      slot.minute = 0;
      slot.minute_at = now;
    }
    const stats = hosts.get(host);
    const total = stats ? stats.requests : 0;
    const allowed = slot.retry < Math.max(3, total * 0.1) && slot.minute < 20;
    if (allowed) {
      slot.retry += 1;
      slot.minute += 1;
    }
    retryBudget.set(host, slot);
    return allowed;
  };

  const Track_Wire_Push = (res) => {
    let wireBytes = 0;
    const origPush = res.push.bind(res);
    res.push = (chunk, encoding) => {
      if (Buffer.isBuffer(chunk)) wireBytes += chunk.length;
      else if (typeof chunk === "string") wireBytes += Buffer.byteLength(chunk, encoding || "utf8");
      return origPush(chunk, encoding);
    };
    return () => wireBytes;
  };

  const Dispatch_Response = (res, url, opts, redirects, finish, req) => {
    const host = Host_Key(url);
    const transferStarted = performance.now();
    const readWireBytes = Track_Wire_Push(res);
    Store_Response_Cookies(url, res, opts);
    if (Redirect_Codes.has(Number(res.statusCode)) && res.headers.location && opts.followRedirects !== false) {
      res.resume();
      return finish(Follow_Redirect(url, res, opts, redirects));
    }
    if (opts.streamRaw) {
      const encoding = String(res.headers["content-encoding"] || "identity").trim().toLowerCase();
      if (encoding && encoding !== "identity" && opts.method !== "HEAD" && res.statusCode !== 204 && res.statusCode !== 304) {
        res.resume();
        return finish(Build_Fail("E_Http_Content_Encoding", `原始下载收到了 ${encoding} 压缩数据，已停止写入`, "response", false));
      }
      let rawSettled = false;
      let resEnded = false;
      const gateCallbacks = new Set();
      const settleStream = (ok, err = null) => {
        if (rawSettled) return;
        rawSettled = true;
        res.off("end", onEnd);
        res.off("close", onClose);
        res.off("error", onError);
        res.off("aborted", onAborted);
        const fault = !ok && isFaultOutcome(res.statusCode, Error_Code_Of(err), Boolean(res.headers?.["retry-after"]));
        Record_Transfer(host, "download", {
          bytes: readWireBytes(),
          activeMs: Math.max(1, performance.now() - transferStarted),
          ok,
          fault,
          status: res.statusCode
        });
        for (const fn of gateCallbacks) fn();
        gateCallbacks.clear();
      };
      const onEnd = () => {
        resEnded = true;
        settleStream(res.complete !== false);
      };
      const onClose = () => settleStream(resEnded && res.complete !== false);
      const onError = (err) => settleStream(false, err);
      const onAborted = () => settleStream(false);
      res.on("end", onEnd);
      res.on("close", onClose);
      res.on("error", onError);
      res.on("aborted", onAborted);
      res._cowcooOnSettle = (fn) => {
        if (rawSettled) fn();
        else gateCallbacks.add(fn);
      };
      const hasRetryAfter = Boolean(res.headers?.["retry-after"]);
      if (isFaultOutcome(res.statusCode, "", hasRetryAfter)) {
        Record_Transfer(host, "download", { bytes: 0, activeMs: 0, ok: false, fault: true, status: res.statusCode });
      }
      return finish({ success: true, status: res.statusCode, headers: res.headers, stream: res, finalUrl: url, notModified: res.statusCode === 304, attempts: 1 });
    }
    Collect_Response(res, opts)
      .then((body) => {
        const hasRetryAfter = Boolean(res.headers?.["retry-after"]);
        const statusFault = isFaultOutcome(res.statusCode, "", hasRetryAfter);
        Record_Transfer(host, "download", {
          bytes: readWireBytes(),
          activeMs: Math.max(1, performance.now() - transferStarted),
          ok: !statusFault,
          fault: statusFault,
          status: res.statusCode
        });
        finish({ success: true, status: res.statusCode, headers: res.headers, body, notModified: res.statusCode === 304, attempts: 1, finalUrl: url });
      })
      .catch((err) => {
        Record_Transfer(host, "download", {
          bytes: readWireBytes(),
          activeMs: Math.max(1, performance.now() - transferStarted),
          ok: false,
          fault: isFaultOutcome(res.statusCode, Error_Code_Of(err), Boolean(res.headers?.["retry-after"])),
          status: res.statusCode
        });
        if (!req.destroyed) req.destroy();
        finish(From_Error(err, "body", Is_External_Abort(opts)));
      });
  };

  const Follow_Redirect = (url, res, opts, redirects) => {
    let nextUrl = null;
    try {
      nextUrl = new URL(res.headers.location, url).href;
    } catch {
      return Build_Fail("E_Http_Url_Invalid", "重定向目标的地址无法解析", "redirect", false);
    }
    const from = new URL(url);
    const to = new URL(nextUrl);
    if (from.protocol === "https:" && to.protocol === "http:" && !opts.allowDowngrade) {
      return Build_Fail("E_Http_Protocol_Refused", `重定向要求从 https 降到 http(${to.host})，已拒绝`, "redirect", false);
    }
    const nextOptions = { ...opts.raw };
    const callerHeaders = {};
    for (const [name, value] of Object.entries(nextOptions.headers || {})) {
      if (to.host !== from.host && Sensitive_Headers.test(name)) continue;
      callerHeaders[name] = value;
    }
    nextOptions.headers = callerHeaders;
    if (opts.stealth && !nextOptions.referer) nextOptions.referer = url;
    if (res.statusCode === 303) {
      nextOptions.method = "GET";
      nextOptions.body = null;
    }
    return request(nextUrl, nextOptions, redirects + 1, { holdGate: true, signal: opts.opSignal });
  };

  const Read_Exact = (socket, size, timeout, signal, maxHandshakeBytes) => {
    const maxBytes = Resolve_Byte_Limit(maxHandshakeBytes, Default_Max_Handshake_Bytes);
    if (size > maxBytes) return Promise.reject(Build_Limit_Error("E_Socks_Handshake_Limit", `SOCKS读取长度超限(${size}/${maxBytes})`));
    let buffer = socksRest.get(socket) || Buffer.alloc(0);
    socksRest.delete(socket);
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const clearListeners = () => {
        if (timer) clearTimeout(timer);
        socket.off("data", onData);
        socket.off("error", onError);
        socket.off("close", onClose);
        if (signal) signal.removeEventListener("abort", onAbort);
      };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        clearListeners();
        reject(err);
      };
      const succeed = () => {
        if (settled) return;
        settled = true;
        const out = buffer.slice(0, size);
        const rest = buffer.slice(size);
        if (rest.length) socksRest.set(socket, rest);
        clearListeners();
        socket.pause();
        resolve(out);
      };
      const onData = (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        if (buffer.length > maxBytes) return fail(Build_Limit_Error("E_Socks_Handshake_Limit", `SOCKS握手数据超限(${buffer.length}/${maxBytes})`));
        if (buffer.length >= size) succeed();
      };
      const onError = (err) => fail(err);
      const onClose = () => fail(new Error("连接已关闭"));
      const onAbort = () => fail(new Error("请求中止"));
      if (buffer.length >= size) return succeed();
      if (timeout) timer = setTimeout(() => fail(new Error("请求超时")), timeout);
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
      socket.on("data", onData);
      socket.on("error", onError);
      socket.on("close", onClose);
      socket.resume();
    });
  };

  const Socks_Connect = (targetHost, targetPort, proxy, timeout, signal, maxHandshakeBytes) =>
    new Promise((resolve, reject) => {
      let connectTimer = null;
      const onAbort = () => socket.destroy(Build_Err("E_Http_Aborted", "请求已取消"));
      const clearConnectWatch = () => {
        if (connectTimer) clearTimeout(connectTimer);
        connectTimer = null;
        if (signal) signal.removeEventListener("abort", onAbort);
      };
      const socket = net.connect({ host: proxy.host, port: proxy.port }, async () => {
        clearConnectWatch();
        socket.pause();
        try {
          socket.write(Buffer.from([0x05, 0x01, 0x00]));
          const greet = await Read_Exact(socket, 2, timeout, signal, maxHandshakeBytes);
          if (greet[1] !== 0x00) throw new Error("SOCKS 代理不接受免认证，握手就断了");
          const addrType = net.isIPv4(targetHost) ? 0x01 : 0x03;
          let addrBuf;
          if (addrType === 0x01) addrBuf = Buffer.from(targetHost.split(".").map((n) => parseInt(n, 10)));
          else {
            const hostBuf = Buffer.from(targetHost, "utf8");
            addrBuf = Buffer.concat([Buffer.from([hostBuf.length]), hostBuf]);
          }
          const portBuf = Buffer.from([(targetPort >> 8) & 0xff, targetPort & 0xff]);
          socket.write(Buffer.concat([Buffer.from([0x05, 0x01, 0x00, addrType]), addrBuf, portBuf]));
          const head = await Read_Exact(socket, 4, timeout, signal, maxHandshakeBytes);
          if (head[1] !== 0x00) throw new Error(`SOCKS 代理没能连上目标，返回码 ${head[1]}`);
          const repType = head[3];
          if (repType === 0x01) await Read_Exact(socket, 6, timeout, signal, maxHandshakeBytes);
          else if (repType === 0x04) await Read_Exact(socket, 18, timeout, signal, maxHandshakeBytes);
          else if (repType === 0x03) {
            const lenBuf = await Read_Exact(socket, 1, timeout, signal, maxHandshakeBytes);
            await Read_Exact(socket, lenBuf[0] + 2, timeout, signal, maxHandshakeBytes);
          }
          socket.resume();
          resolve(socket);
        } catch (err) {
          socket.destroy();
          reject(err);
        }
      });
      socket.on("error", reject);
      socket.once("close", clearConnectWatch);
      connectTimer = setTimeout(() => socket.destroy(Build_Err("E_Http_Connect_Timeout", "代理没连上，看看代理设置对不对")), timeout);
      connectTimer.unref?.();
      if (signal?.aborted) onAbort();
      else signal?.addEventListener("abort", onAbort, { once: true });
    });

  const Write_Request_Body = (req, opts, host) => {
    const body = opts.body;
    if (body === null || body === undefined) {
      req.end();
      return;
    }
    const uploadStart = performance.now();
    let uploadedBytes = 0;
    let settled = false;
    const settleUpload = (ok, err = null) => {
      if (settled) return;
      settled = true;
      req.off("finish", onFinish);
      req.off("error", onError);
      req.off("close", onClose);
      const fault = !ok && isFaultOutcome(0, Error_Code_Of(err), false);
      Record_Transfer(host, "upload", {
        bytes: uploadedBytes,
        activeMs: Math.max(1, performance.now() - uploadStart),
        ok,
        fault
      });
    };
    const onFinish = () => {
      if (typeof body?.pipe !== "function") uploadedBytes = Buffer.isBuffer(body) ? body.length : Buffer.byteLength(String(body));
      settleUpload(true);
    };
    const onError = (err) => settleUpload(false, err);
    const onClose = () => {
      if (!settled) settleUpload(Boolean(req.writableFinished));
    };
    req.on("finish", onFinish);
    req.on("error", onError);
    req.on("close", onClose);
    if (typeof body?.pipe === "function") {
      const onData = (chunk) => {
        uploadedBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      };
      const onStreamError = (err) => {
        body.off("data", onData);
        if (!req.destroyed) req.destroy(err);
      };
      body.on("data", onData);
      body.once("end", () => body.off("data", onData));
      body.once("error", onStreamError);
      body.pipe(req);
      return;
    }
    req.end(body);
  };

  const HTTP_Via_Proxy = (url, opts, proxy, redirects) =>
    new Promise((resolve) => {
      const target = new URL(url);
      const started = performance.now();
      const timings = { connect: 0, tls: 0, firstByte: 0, total: 0 };
      const headers = { ...opts.headers, Host: target.host };
      if (proxy?.auth) headers["Proxy-Authorization"] = `Basic ${Buffer.from(String(proxy.auth)).toString("base64")}`;
      let settled = false;
      let req = null;
      let connectTimer = null;
      let headerTimer = null;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        if (connectTimer) clearTimeout(connectTimer);
        if (headerTimer) clearTimeout(headerTimer);
        if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
        timings.total = Math.round(performance.now() - started);
        if (value && typeof value === "object") value.timings = { ...timings };
        resolve(value);
      };
      const onAbort = () => {
        const err = opts.signal?.reason instanceof Error ? opts.signal.reason : Build_Err("E_Http_Aborted", "请求已取消");
        if (req && !req.destroyed) req.destroy(err);
        else finish(From_Error(err, "abort", Is_External_Abort(opts)));
      };
      const proxyFamily = net.isIP(String(proxy.host || "").replace(/^\[|\]$/g, "")) || undefined;
      req = http.request({ host: proxy.host, port: proxy.port, method: opts.method, timeout: opts.idleTimeout, headers, path: url, family: proxyFamily, signal: opts.signal }, (res) => {
        timings.firstByte = Math.round(performance.now() - started);
        if (headerTimer) {
          clearTimeout(headerTimer);
          headerTimer = null;
        }
        if (res.statusCode === 407) {
          res.resume();
          return finish(Build_Fail("E_Http_Proxy_Auth", "代理要账号密码，看看代理账号和密码填得对不对", "connect", false));
        }
        return Dispatch_Response(res, url, opts, redirects, finish, req);
      });
      req.on("socket", (socket) => {
        if (socket.connecting) {
          connectTimer = setTimeout(() => {
            req.destroy(Build_Err("E_Http_Connect_Timeout", "代理没连上，看看代理设置对不对"));
          }, opts.connectTimeout);
          connectTimer.unref?.();
          const clearConnect = () => {
            if (connectTimer) {
              clearTimeout(connectTimer);
              connectTimer = null;
            }
          };
          socket.once("connect", () => {
            timings.connect = Math.round(performance.now() - started);
            clearConnect();
          });
          socket.once("close", clearConnect);
        }
      });
      req.on("error", (err) => finish(From_Error(err, "connect", Is_External_Abort(opts))));
      req.on("timeout", () => req.destroy(Build_Err("E_Http_Idle_Timeout", "代理连接长时间没有新数据，已终止")));
      if (opts.signal?.aborted) {
        onAbort();
        return;
      }
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      if (!opts.streamRaw) {
        headerTimer = setTimeout(() => {
          req.destroy(Build_Err("E_Http_Header_Timeout", `目标在 ${Math.min(opts.headerTimeout, opts.timeout)}ms 内没有返回响应头`));
        }, Math.min(opts.headerTimeout, opts.timeout));
        headerTimer.unref?.();
      }
      Write_Request_Body(req, opts, Host_Key(url));
    });

  const HTTPS_Via_Proxy = (url, opts, proxy, redirects) =>
    new Promise((resolve) => {
      const target = new URL(url);
      const started = performance.now();
      const timings = { connect: 0, tls: 0, firstByte: 0, total: 0 };
      const targetPort = target.port ? Number(target.port) : 443;
      let settled = false;
      let activeSocket = null;
      let activeTls = null;
      let activeReq = null;
      let headerTimer = null;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        if (headerTimer) clearTimeout(headerTimer);
        if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
        timings.total = Math.round(performance.now() - started);
        if (value && typeof value === "object") value.timings = { ...timings };
        resolve(value);
      };
      const destroyActive = (err) => {
        if (activeReq && !activeReq.destroyed) activeReq.destroy(err);
        if (activeTls && !activeTls.destroyed) activeTls.destroy();
        if (activeSocket && !activeSocket.destroyed) activeSocket.destroy();
      };
      const onAbort = () => {
        const err = opts.signal?.reason instanceof Error ? opts.signal.reason : Build_Err("E_Http_Aborted", "请求已取消");
        destroyActive(err);
        if (connectReq && !connectReq.destroyed) connectReq.destroy(err);
        finish(From_Error(err, "abort", Is_External_Abort(opts)));
      };
      const connectHeaders = { Host: `${target.hostname}:${targetPort}`, Connection: "keep-alive", "Proxy-Connection": "keep-alive" };
      if (proxy?.auth) connectHeaders["Proxy-Authorization"] = `Basic ${Buffer.from(String(proxy.auth)).toString("base64")}`;
      const connectReq = http.request({
        host: proxy.host,
        port: proxy.port,
        method: "CONNECT",
        path: `${target.hostname}:${targetPort}`,
        timeout: opts.connectTimeout,
        headers: connectHeaders,
        signal: opts.signal
      });
      connectReq.on("connect", (res, socket) => {
        activeSocket = socket;
        timings.connect = Math.round(performance.now() - started);
        if (res.statusCode === 407) {
          socket.destroy();
          return finish(Build_Fail("E_Http_Proxy_Auth", "代理要账号密码，看看代理账号和密码填得对不对", "connect", false));
        }
        if (res.statusCode !== 200) {
          socket.destroy();
          return finish(Build_Fail("E_Http_Proxy_Tunnel", `代理隧道建立失败(状态 ${res.statusCode})`, "connect", true));
        }
        if (opts.signal?.aborted) {
          socket.destroy();
          return finish(From_Error(opts.signal.reason || Build_Err("E_Http_Aborted", "请求已取消"), "abort", Is_External_Abort(opts)));
        }
        const tlsSocket = tls.connect({ socket, servername: target.hostname, ...(opts.tls || {}) });
        activeTls = tlsSocket;
        Tunnel_Watch(socket, tlsSocket, opts);
        socket.resume();
        tlsSocket.once("secureConnect", () => {
          timings.tls = Math.round(performance.now() - started);
        });
        tlsSocket.once("error", (err) => finish(From_Error(err, "tls", Is_External_Abort(opts))));
        const req = https.request(
          {
            host: target.hostname,
            port: targetPort,
            method: opts.method,
            path: `${target.pathname}${target.search}`,
            headers: opts.headers,
            createConnection: () => tlsSocket,
            agent: false,
            timeout: opts.idleTimeout,
            signal: opts.signal
          },
          (res2) => {
            timings.firstByte = Math.round(performance.now() - started);
            if (headerTimer) {
              clearTimeout(headerTimer);
              headerTimer = null;
            }
            return Dispatch_Response(res2, url, opts, redirects, finish, req);
          }
        );
        activeReq = req;
        req.on("error", (err) => finish(From_Error(err, "connect", Is_External_Abort(opts))));
        req.on("timeout", () => req.destroy(Build_Err("E_Http_Idle_Timeout", "代理连接长时间没有新数据，已终止")));
        if (opts.signal?.aborted) {
          onAbort();
          return;
        }
        if (!opts.streamRaw) {
          headerTimer = setTimeout(() => {
            req.destroy(Build_Err("E_Http_Header_Timeout", `目标在 ${Math.min(opts.headerTimeout, opts.timeout)}ms 内没有返回响应头`));
          }, Math.min(opts.headerTimeout, opts.timeout));
          headerTimer.unref?.();
        }
        Write_Request_Body(req, opts, Host_Key(url));
      });
      connectReq.on("error", (err) => finish(From_Error(err, "connect", Is_External_Abort(opts))));
      connectReq.on("timeout", () => connectReq.destroy(Build_Err("E_Http_Connect_Timeout", "代理没连上，看看代理设置对不对")));
      if (opts.signal?.aborted) {
        onAbort();
        return;
      }
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      connectReq.end();
    });

  const Via_Socks = (url, opts, proxy, redirects, isHTTP) =>
    new Promise(async (resolve) => {
      const started = performance.now();
      const timings = { connect: 0, tls: 0, firstByte: 0, total: 0 };
      let settled = false;
      let activeRaw = null;
      let activeTls = null;
      let activeReq = null;
      let headerTimer = null;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        if (headerTimer) clearTimeout(headerTimer);
        if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
        timings.total = Math.round(performance.now() - started);
        if (value && typeof value === "object") value.timings = { ...timings };
        resolve(value);
      };
      const onAbort = () => {
        const err = opts.signal?.reason instanceof Error ? opts.signal.reason : Build_Err("E_Http_Aborted", "请求已取消");
        if (activeReq && !activeReq.destroyed) activeReq.destroy(err);
        if (activeTls && !activeTls.destroyed) activeTls.destroy();
        if (activeRaw && !activeRaw.destroyed) activeRaw.destroy();
        finish(From_Error(err, "abort", Is_External_Abort(opts)));
      };
      if (opts.signal?.aborted) {
        onAbort();
        return;
      }
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      try {
        const target = new URL(url);
        const port = target.port ? Number(target.port) : isHTTP ? 80 : 443;
        const rawSocket = await Socks_Connect(target.hostname, port, proxy, opts.connectTimeout, opts.signal, opts.max_handshake_bytes);
        activeRaw = rawSocket;
        timings.connect = Math.round(performance.now() - started);
        let connSocket = rawSocket;
        if (!isHTTP) {
          const tlsSocket = tls.connect({ socket: rawSocket, servername: target.hostname, ...(opts.tls || {}) });
          activeTls = tlsSocket;
          Tunnel_Watch(rawSocket, tlsSocket, opts);
          rawSocket.resume();
          tlsSocket.once("secureConnect", () => {
            timings.tls = Math.round(performance.now() - started);
          });
          tlsSocket.once("error", (err) => finish(From_Error(err, "tls", Is_External_Abort(opts))));
          connSocket = tlsSocket;
        }
        const lib = isHTTP ? http : https;
        const req = lib.request(
          {
            host: target.hostname,
            port,
            method: opts.method,
            path: `${target.pathname}${target.search}`,
            headers: opts.headers,
            createConnection: () => connSocket,
            agent: false,
            timeout: opts.idleTimeout,
            signal: opts.signal
          },
          (res) => {
            timings.firstByte = Math.round(performance.now() - started);
            if (headerTimer) {
              clearTimeout(headerTimer);
              headerTimer = null;
            }
            return Dispatch_Response(res, url, opts, redirects, finish, req);
          }
        );
        activeReq = req;
        req.on("error", (err) => finish(From_Error(err, "connect", Is_External_Abort(opts))));
        req.on("timeout", () => req.destroy(Build_Err("E_Http_Idle_Timeout", "代理连接长时间没有新数据，已终止")));
        if (opts.signal?.aborted) {
          onAbort();
          return;
        }
        if (!opts.streamRaw) {
          headerTimer = setTimeout(() => {
            req.destroy(Build_Err("E_Http_Header_Timeout", `目标在 ${Math.min(opts.headerTimeout, opts.timeout)}ms 内没有返回响应头`));
          }, Math.min(opts.headerTimeout, opts.timeout));
          headerTimer.unref?.();
        }
        Write_Request_Body(req, opts, Host_Key(url));
      } catch (err) {
        finish(From_Error(err, "connect", Is_External_Abort(opts)));
      }
    });

  const Proxy_Request = (url, opts, proxy, redirects) => {
    const scheme = String(proxy.scheme || "http").toLowerCase();
    const isHTTP = url.startsWith("http:");
    if (scheme.startsWith("socks")) return Via_Socks(url, opts, proxy, redirects, isHTTP);
    return isHTTP ? HTTP_Via_Proxy(url, opts, proxy, redirects) : HTTPS_Via_Proxy(url, opts, proxy, redirects);
  };

  const Send_Direct = (url, target, opts, redirects, isGitcode) => {
    const isHTTP = target.protocol === "http:";
    const lib = isHTTP ? http : https;
    const started = performance.now();
    const timings = { connect: 0, tls: 0, firstByte: 0, total: 0 };
    return new Promise((resolve) => {
      let settled = false;
      let req = null;
      let headerTimer = null;

      const finish = (value) => {
        if (settled) return;
        settled = true;
        if (headerTimer) clearTimeout(headerTimer);
        if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
        timings.total = Math.round(performance.now() - started);
        if (value && typeof value === "object") {
          value.timings = { ...timings };
          value.reused = Boolean(req?.reusedSocket);
        }
        resolve(value);
      };

      const onAbort = () => {
        const reason = opts.signal?.reason;
        const err =
          reason && reason.name === "TimeoutError"
            ? Build_Err("E_Http_Total_Timeout", `本次请求总耗时超过 ${Math.round(opts.timeout / 1000)}s，已终止`)
            : reason instanceof Error && String(reason.code || "").startsWith("E_Http_")
              ? reason
              : Build_Err("E_Http_Aborted", "请求已取消");
        if (req && !req.destroyed) req.destroy(err);
        else finish(From_Error(err, "abort", Is_External_Abort(opts)));
      };

      req = lib.request(
        {
          protocol: target.protocol,
          hostname: target.hostname,
          port: target.port || (isHTTP ? 80 : 443),
          method: opts.method,
          path: `${target.pathname}${target.search}`,
          headers: opts.headers,
          agent: opts.agent,
          signal: opts.signal,
          family: opts.family,
          lookup: opts.lookup
        },
        (res) => {
          timings.firstByte = Math.round(performance.now() - started);
          if (headerTimer) {
            clearTimeout(headerTimer);
            headerTimer = null;
          }
          if (isGitcode && res.statusCode === 418) {
            res.resume();
            req.destroy();
            return finish({
              success: false,
              status: 418,
              headers: res.headers,
              body: null,
              notModified: false,
              attempts: 1,
              error: { code: "E_Http_Gitcode_Gate", message: "站点这会儿限流了，过会儿再试", phase: "response", retriable: true }
            });
          }
          return Dispatch_Response(res, url, opts, redirects, finish, req);
        }
      );

      req.on("socket", (socket) => {
        if (socket.connecting) {
          socket.once("connect", () => {
            timings.connect = Math.round(performance.now() - started);
          });
          if (!isHTTP) {
            socket.once("secureConnect", () => {
              timings.tls = Math.round(performance.now() - started);
            });
          }
          const timer = setTimeout(() => {
            req.destroy(Build_Err("E_Http_Connect_Timeout", `连了 ${Math.round(opts.connectTimeout / 1000)}s 一直没连上，看看网络或代理设置`));
          }, opts.connectTimeout);
          timer.unref?.();
          const clear = () => clearTimeout(timer);
          socket.once("connect", clear);
          socket.once("close", clear);
        }
      });

      req.setTimeout(opts.idleTimeout, () => {
        req.destroy(Build_Err("E_Http_Idle_Timeout", `响应传输超过 ${Math.round(opts.idleTimeout / 1000)}s 没有新数据，已终止`));
      });
      req.on("error", (err) => finish(From_Error(err, "connect", Is_External_Abort(opts))));

      if (opts.signal?.aborted) return finish(From_Error(opts.signal.reason || Build_Err("E_Http_Aborted", "请求已取消"), "abort", Is_External_Abort(opts)));
      opts.signal?.addEventListener("abort", onAbort, { once: true });

      headerTimer = setTimeout(() => {
        req.destroy(Build_Err("E_Http_Header_Timeout", `目标在 ${Math.min(opts.headerTimeout, opts.timeout)}ms 内没有返回响应头`));
      }, Math.min(opts.headerTimeout, opts.timeout));
      headerTimer.unref?.();

      Write_Request_Body(req, opts, Host_Key(url));
    });
  };

  const Run_Once = async (url, opts, redirects) => {
    let target = null;
    try {
      target = new URL(url);
    } catch {
      return Build_Fail("E_Http_Url_Invalid", "地址没认出来，要填完整的链接，例如 https://example.com/path", "parse", false);
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      return Build_Fail("E_Http_Protocol_Refused", `仅支持 http 与 https 地址，当前地址以 ${target.protocol} 开头`, "parse", false);
    }
    const isHTTP = target.protocol === "http:";
    const isGitcode = url.includes(Gitcode_Host);
    const controller = new AbortController();
    const signals = [controller.signal];
    let timer = null;
    if (!opts.streamRaw) {
      timer = setTimeout(() => {
        controller.abort(Build_Err("E_Http_Total_Timeout", `本次请求总耗时超过 ${Math.round(opts.timeout / 1000)}s，已终止`));
      }, opts.timeout);
      timer.unref?.();
    }
    if (opts.signal) signals.push(opts.signal);
    if (opts.opSignal) signals.push(opts.opSignal);
    const budgetSignal = AbortSignal.any(signals);
    const extSignal = opts.signal || null;
    try {
      const route = await Resolve_Route(target, opts, isGitcode, budgetSignal);
      if (budgetSignal.aborted) {
        return From_Error(budgetSignal.reason || Build_Err("E_Http_Aborted", "请求已取消"), "abort", Boolean(extSignal?.aborted || opts.opSignal?.aborted));
      }
      const lookup = route.useProxy || opts.allowPrivate ? null : await Lookup_Pinned(target.hostname, budgetSignal);
      const headers = await Build_Headers(target, opts, route.profile, budgetSignal);
      const sendOpts = {
        ...opts,
        headers,
        signal: budgetSignal,
        extSignal,
        family: route.family,
        lookup,
        tls: Tls_Profiles[route.profile] || Tls_Profiles.native
      };
      if (route.useProxy) return await Proxy_Request(url, sendOpts, route.proxy, redirects);
      sendOpts.agent = opts.agent || Acquire_Agent(isHTTP, route.profile);
      return await Send_Direct(url, target, sendOpts, redirects, isGitcode);
    } catch (err) {
      return From_Error(err, "connect", Boolean(extSignal?.aborted || opts.opSignal?.aborted));
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const Sleep_Abortable = (ms, signal) =>
    new Promise((resolve) => {
      if (signal?.aborted) return resolve(false);
      const onAbort = () => {
        clearTimeout(timer);
        resolve(false);
      };
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve(true);
      }, Math.max(0, ms));
      timer.unref?.();
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
    });

  const Run_With_Retry = async (url, opts, redirects) => {
    const host = Host_Key(url);
    const maxAttempts = opts.retries + 1;
    const sleepSignal = opts.opSignal && opts.signal ? AbortSignal.any([opts.opSignal, opts.signal]) : opts.signal || opts.opSignal || null;
    let attempt = 0;
    let result = null;
    while (attempt < maxAttempts) {
      if (sleepSignal?.aborted) return From_Error(sleepSignal.reason || Build_Err("E_Http_Aborted", "请求已取消"), "abort", true);
      if (isBreakerBlocked(host)) {
        const open = Build_Fail("E_Http_Breaker_Open", `${host} 连续失败，先暂停访问，30s 后再放一个请求试试`, "breaker", false);
        open.attempts = attempt;
        return open;
      }
      result = await Run_Once(url, opts, redirects);
      attempt += 1;
      result.attempts = attempt;
      const retriableStatus = Boolean(result.success) && Retriable_Codes.has(Number(result.status));
      const ok = Boolean(result.success) && !retriableStatus;
      Host_Note(host, ok, result);
      if (ok || attempt >= maxAttempts) return result;
      if (!result.success && result.error?.retriable === false) return result;
      const isReplayable = opts.retryOnPost || opts.method === "GET" || opts.method === "HEAD" || opts.method === "OPTIONS";
      if (!isReplayable || !Budget_Take(host)) return result;
      Host_State(host).retries += 1;
      const retryAfterMs = Parse_Retry_After_Ms(result?.headers?.["retry-after"], nowMs());
      const delayMs = retryAfterMs > 0 ? retryAfterMs : Math.round(Math.random() * Math.min(Backoff_Cap, Backoff_Base * 2 ** (attempt - 1)));
      const waited = await Sleep_Abortable(delayMs, sleepSignal);
      if (!waited) return From_Error(sleepSignal?.reason || Build_Err("E_Http_Aborted", "请求已取消"), "abort", true);
    }
    return result;
  };

  const Normalize_Options = (options = {}, url = "", internal = null) => {
    const headers = {};
    for (const [name, value] of Object.entries(options.headers || {})) {
      if (value === undefined || value === null) continue;
      headers[name] = value;
    }
    let body = options.body ?? options.data ?? null;
    if (body && typeof body === "object" && !Buffer.isBuffer(body) && typeof body.pipe !== "function") {
      body = JSON.stringify(body);
      if (!Object.keys(headers).some((name) => /^content-type$/i.test(name))) headers["Content-Type"] = "application/json; charset=utf-8";
    }
    const direction = body !== null && body !== undefined ? "upload" : "download";
    const snapshot = url ? getTrafficSnapshot(url, direction) : null;
    const hasTimeout = options.timeout !== undefined && options.timeout !== null && Number.isFinite(Number(options.timeout)) && Number(options.timeout) > 0;
    const hasConnect = options.connectTimeout !== undefined && options.connectTimeout !== null && Number.isFinite(Number(options.connectTimeout)) && Number(options.connectTimeout) > 0;
    const hasHeader = options.headerTimeout !== undefined && options.headerTimeout !== null && Number.isFinite(Number(options.headerTimeout)) && Number(options.headerTimeout) > 0;
    const hasIdle = options.idleTimeout !== undefined && options.idleTimeout !== null && Number.isFinite(Number(options.idleTimeout)) && Number(options.idleTimeout) > 0;
    const dynamicBudget = snapshot?.chunkTimeoutMs || Default_Timeout;
    const ttfbBudget = snapshot?.ttfbBudgetMs || Default_Header_Timeout;
    let timeout;
    if (hasTimeout) timeout = Number(options.timeout);
    else {
      const explicitMax = Math.max(
        hasConnect ? Number(options.connectTimeout) : 0,
        hasHeader ? Number(options.headerTimeout) : 0,
        hasIdle ? Number(options.idleTimeout) : 0
      );
      timeout = Math.max(dynamicBudget, explicitMax);
    }
    const connectTimeout = hasConnect ? (hasTimeout ? Math.min(Number(options.connectTimeout), timeout) : Number(options.connectTimeout)) : Math.min(Default_Connect_Timeout, timeout);
    const headerTimeout = hasHeader ? (hasTimeout ? Math.min(Number(options.headerTimeout), timeout) : Number(options.headerTimeout)) : Math.min(ttfbBudget, timeout);
    const idleTimeout = hasIdle ? (hasTimeout ? Math.min(Number(options.idleTimeout), timeout) : Number(options.idleTimeout)) : Math.min(dynamicBudget, timeout);
    const retries = Number.isInteger(options.retries) && options.retries > 0 ? Math.min(options.retries, Max_Retries) : 0;
    return {
      ...options,
      raw: options,
      direction,
      opSignal: internal?.signal || null,
      holdGate: Boolean(internal?.holdGate),
      skipGate: Boolean(options.skipGate),
      timeout,
      retries,
      method: String(options.method || "GET").toUpperCase(),
      headers,
      body,
      connectTimeout,
      headerTimeout,
      idleTimeout,
      max_body_bytes: Resolve_Byte_Limit(options.max_body_bytes ?? options.maxBodyBytes, Default_Max_Body_Bytes),
      max_handshake_bytes: Resolve_Byte_Limit(options.max_handshake_bytes ?? options.maxHandshakeBytes, Default_Max_Handshake_Bytes),
      asBuffer: Boolean(options.buffer || options.binary)
    };
  };

  const Flight_Key = (url, opts, redirects) => {
    if (opts.singleFlight === false || opts.streamRaw || opts.signal || (opts.body !== null && opts.body !== undefined) || opts.cookieJar || opts.followRedirects === false) return null;
    if (opts.method !== "GET") return null;
    const headers = Object.entries(opts.headers).map(([name, value]) => [name.toLowerCase(), value]).sort(([left], [right]) => left.localeCompare(right));
    const proxy = opts.proxy
      ? {
          scheme: String(opts.proxy.scheme || "http").toLowerCase(),
          host: String(opts.proxy.host || "").toLowerCase(),
          port: Number(opts.proxy.port) || 0,
          auth: opts.proxy.auth ?? null
        }
      : null;
    const fingerprint = JSON.stringify({
      url,
      redirects,
      headers,
      proxy,
      asBuffer: opts.asBuffer,
      timeout: opts.timeout,
      connectTimeout: opts.connectTimeout,
      headerTimeout: opts.headerTimeout,
      idleTimeout: opts.idleTimeout,
      maxBodyBytes: opts.max_body_bytes,
      maxHandshakeBytes: opts.max_handshake_bytes,
      retries: opts.retries,
      allowPrivate: Boolean(opts.allowPrivate),
      allowDowngrade: Boolean(opts.allowDowngrade),
      forceProxy: Boolean(opts.forceProxy),
      skipGate: Boolean(opts.skipGate),
      skipRoute: Boolean(opts.skipRoute),
      skipSense: Boolean(opts.skipSense),
      skipProxy: Boolean(opts.skipProxy),
      skipUAPool: Boolean(opts.skipUAPool),
      stealth: opts.stealth || false,
      stealthAccept: opts.stealthAccept || "",
      referer: opts.referer || "",
      family: Number(opts.family) > 0 ? Number(opts.family) : 0,
      profile: opts.profile || "",
      etag: opts.etag || "",
      lastModified: opts.lastModified || ""
    });
    return `${url}|${crypto.createHash("sha256").update(fingerprint).digest("hex")}`;
  };

  const request = async (url, options = {}, redirects = 0, internal = null) => {
    const opCtrl = internal?.signal ? null : new AbortController();
    const opts = Normalize_Options(options, url, internal || (opCtrl ? { signal: opCtrl.signal, holdGate: false } : null));
    if (redirects > Max_Redirects) return Build_Fail("E_Http_Redirect_Limit", `重定向次数超过 ${Max_Redirects} 次，已停止`, "redirect", false);
    if (!opts.allowPrivate) {
      const blocked = Block_Private(url);
      if (blocked) return blocked;
    }
    const key = Flight_Key(url, opts, redirects);
    if (key) {
      const running = flight.get(key);
      if (running) return running;
    }
    const execute = async () => {
      const host = Host_Key(url);
      let gate = null;
      let opEntry = null;
      let gateHandedOff = false;
      try {
        if (!opts.holdGate && !opts.skipGate && redirects === 0) {
          const gateCtrl = new AbortController();
          const gateSignals = [gateCtrl.signal];
          let gateTimer = null;
          if (!opts.streamRaw && opts.timeout > 0) {
            gateTimer = setTimeout(() => {
              gateCtrl.abort(Build_Err("E_Http_Total_Timeout", `排队等待超过 ${Math.round(opts.timeout / 1000)}s，已终止`));
            }, opts.timeout);
            gateTimer.unref?.();
          }
          if (opts.opSignal) gateSignals.push(opts.opSignal);
          if (opts.signal) gateSignals.push(opts.signal);
          const gateSignal = AbortSignal.any(gateSignals);
          try {
            gate = await Acquire_Host_Gate(host, opts.direction, gateSignal);
          } finally {
            if (gateTimer) clearTimeout(gateTimer);
          }
          if (!gate.acquired) {
            const errObj = gate.error;
            if (!errObj?.error?.code?.startsWith("E_Http_") && !opts.signal?.aborted && !opts.opSignal?.aborted && gateCtrl.signal.aborted) {
              return From_Error(gateCtrl.signal.reason, "queue", false);
            }
            return errObj;
          }
        }
        if (opCtrl) {
          let settleOp;
          const donePromise = new Promise((resolve) => {
            settleOp = resolve;
          });
          opEntry = {
            abort: (reason) => opCtrl.abort(Build_Err("E_Http_Aborted", String(reason || "请求已取消"))),
            donePromise,
            settle: settleOp
          };
          activeOps.add(opEntry);
        }
        const res = await Run_With_Retry(url, opts, redirects);
        if (gate?.release && opts.streamRaw && res?.success && res?.stream && typeof res.stream._cowcooOnSettle === "function") {
          gateHandedOff = true;
          res.stream._cowcooOnSettle(() => {
            gate.release();
            if (opEntry) {
              activeOps.delete(opEntry);
              opEntry.settle();
            }
          });
        }
        return res;
      } finally {
        if (gate?.release && !gateHandedOff) gate.release();
        if (opEntry && !gateHandedOff) {
          activeOps.delete(opEntry);
          opEntry.settle();
        }
      }
    };
    if (!key) return execute();
    const task = execute();
    flight.set(key, task);
    try {
      return await task;
    } finally {
      flight.delete(key);
    }
  };

  const cleanup = async (options = {}) => {
    const timeoutMs = Num_Or(options?.timeoutMs, 2000);
    let cancelled = 0;
    for (const slot of hosts.values()) {
      for (const dir of [slot.traffic.download, slot.traffic.upload]) {
        while (dir.waiters.length > 0) {
          const waiter = dir.waiters.shift();
          cancelled += 1;
          waiter.cancel(Build_Err("E_Http_Aborted", "网络客户端正在清理，请求已取消"));
        }
      }
    }
    const pending = [];
    for (const op of Array.from(activeOps)) {
      cancelled += 1;
      try {
        op.abort("Hermes_Cleanup");
      } catch {}
      pending.push(op.donePromise);
    }
    for (const key of Array.from(pools.keys())) Release_Agent(key);
    pools.clear();
    if (pending.length > 0 && timeoutMs > 0) {
      let timer = null;
      await Promise.race([
        Promise.allSettled(pending),
        new Promise((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
          timer.unref?.();
        })
      ]);
      if (timer) clearTimeout(timer);
    }
    const remaining = activeOps.size;
    flight.clear();
    hosts.clear();
    retryBudget.clear();
    dnsCache.clear();
    uaCache.clear();
    return {
      stopped: remaining === 0,
      closed: remaining === 0 && pools.size === 0,
      socketsDone: remaining === 0 && pools.size === 0,
      cancelled,
      remaining,
      failed: remaining > 0 ? [`hermes_in_flight:${remaining}`] : []
    };
  };

  const resolveRoute = async (url, options = {}) => {
    let target = null;
    try {
      target = new URL(String(url || ""));
    } catch {
      return { useProxy: false, proxy: null, profile: "", family: 0 };
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") return { useProxy: false, proxy: null, profile: "", family: 0 };
    let route = null;
    try {
      route = await Resolve_Route(target, options || {}, false, options?.signal || null);
    } catch {
      route = null;
    }
    if (!route) return { useProxy: false, proxy: null, profile: "", family: 0 };
    const proxy = route.useProxy && route.proxy
      ? { scheme: String(route.proxy.scheme || "http").toLowerCase(), host: String(route.proxy.host || ""), port: Number(route.proxy.port) || 0, auth: route.proxy.auth ?? null }
      : null;
    return { useProxy: Boolean(route.useProxy && proxy), proxy, profile: route.profile || "", family: Number(route.family) || 0 };
  };

  const HermesClientSource = { request, createCookieJar, buildStealthHeaders, getTrafficSnapshot, resolveRoute, cleanup };
  return HermesClientSource;
}

export default { HermesClient };
