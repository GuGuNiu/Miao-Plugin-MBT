import http from "node:http";
import https from "node:https";
import tls from "node:tls";
import net from "node:net";
import dns from "node:dns";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { Resolve_Hades } from "./Hades.js";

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
const Pool_Limit = 8;
const Pool_Ttl = 10 * 60 * 1000;
const Agent_Opts = { keepAlive: true, keepAliveMsecs: 1000, maxSockets: 6, maxTotalSockets: 24, maxFreeSockets: 4, scheduling: "lifo", timeout: 30000 };
const Profile_Ttl = 6 * 60 * 60 * 1000;
const Dns_Ttl = 60 * 1000;
const Ua_Ttl = 5 * 60 * 1000;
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

const Collect_Body_Limit = (stream, maxBodyBytes, asBuffer = false, headers = null) => {
  const bodyLimit = Resolve_Byte_Limit(maxBodyBytes, Default_Max_Body_Bytes);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    const cleanup = () => {
      stream.off("data", onData);
      stream.off("end", onEnd);
      stream.off("error", onError);
      stream.off("aborted", onAborted);
      stream.off("close", onClose);
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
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
    const onEnd = () => finish();
    const onError = (err) => fail(err);
    const onAborted = () => fail(Build_Limit_Error("E_Http_Aborted", "响应传输中断，已终止本次请求"));
    const onClose = () => fail(Build_Limit_Error("E_Http_Aborted", "响应连接提前关闭，已终止本次请求"));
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
    const stop = () => {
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
      const buffer = Buffer.concat(chunks);
      try {
        resolve(asBuffer ? buffer : Decode_Text(buffer, headers));
      } catch (err) {
        reject(err);
      }
    };
    decoder.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > bodyLimit) return fail(Build_Limit_Error("E_Http_Body_Limit", `HTTP响应体超限(${totalBytes}/${bodyLimit})`));
      chunks.push(chunk);
    });
    decoder.on("end", finish);
    decoder.on("error", (err) => fail(Build_Limit_Error("E_Http_Decompress_Failed", `响应解压没有完成: ${err.message}`)));
    stream.on("error", (err) => fail(err));
    stream.on("aborted", () => fail(Build_Limit_Error("E_Http_Aborted", "响应传输中断，已终止本次请求")));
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

const Error_Code_Of = (err) => {
  const code = String(err?.code || "");
  if (code.startsWith("E_Http_")) return code;
  if (err?.name === "AbortError") return "E_Http_Aborted";
  if (err?.name === "TimeoutError") return "E_Http_Total_Timeout";
  if (code === "ENOTFOUND") return "E_Http_Dns";
  if (code === "CERT_HAS_EXPIRED" || code.startsWith("CERT_") || code.startsWith("ERR_TLS") || code === "EPROTO" || code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE") return "E_Http_Tls";
  return "E_Http_Network";
};

const From_Error = (err, phase) => {
  const code = Error_Code_Of(err);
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

const isNoProxy = (hostname) => {
  const val = process.env.NO_PROXY || process.env.no_proxy || "";
  if (!val) return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  if (val === "*") return true;
  const list = val.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).map((entry) => entry.split(":")[0]);
  const hn = String(hostname || "").toLowerCase();
  if (!hn) return false;
  if (hn === "localhost" || hn === "127.0.0.1" || hn === "::1") return true;
  return list.some((entry) => (entry.startsWith(".") ? hn.endsWith(entry) : hn === entry));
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
  const pools = typeof ctx.getPools === "function" ? ctx.getPools() : new Map();
  const hosts = new Map();
  const retryBudget = new Map();
  const flight = new Map();
  const dnsCache = new Map();
  const uaCache = new Map();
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

  const isBlockedAddress = (address) => {
    const raw = String(address || "").replace(/^\[|\]$/g, "");
    const mapped = raw.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i);
    if (mapped) return isBlockedAddress(mapped[1]);
    const version = net.isIP(raw);
    if (version === 0) return true;
    const list = version === 4 ? V4_List() : V6_List();
    return list.check(raw, version === 4 ? "ipv4" : "ipv6");
  };

  const Lookup_Pinned = async (hostname) => {
    const key = String(hostname || "").toLowerCase();
    const now = Date.now();
    const cached = dnsCache.get(key);
    let list = cached && now - cached.at < Dns_Ttl ? cached.list : null;
    if (!list) {
      try {
        list = await dns.promises.lookup(key, { all: true, verbatim: true });
      } catch (err) {
        throw Build_Limit_Error("E_Http_Dns", `域名 ${hostname} 无法解析: ${err.code || err.message}`);
      }
      if (!list || list.length === 0) throw Build_Limit_Error("E_Http_Dns", `域名 ${hostname} 无法解析`);
      const blocked = list.find((item) => isBlockedAddress(item.address));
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
      return Build_Fail("E_Http_Url_Invalid", "请求地址无法解析，请确认地址完整，例如 https://example.com/path", "guard", false);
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
      const isHttps = target.protocol === "https:";
      const reqPath = target.pathname || "/";
      const matched = [];
      for (const [key, item] of entries.entries()) {
        if (item.expiresAt > 0 && item.expiresAt <= now) {
          entries.delete(key);
          continue;
        }
        if (item.secure && !isHttps) continue;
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
        Hestia.unregister(`HttpAgent:${key}`);
      } catch {}
    }
  };

  const Trim_Pools = () => {
    const now = Date.now();
    const entries = Array.from(pools.entries()).sort((left, right) => left[1].used - right[1].used);
    for (const [key, pool] of entries) {
      if (now - pool.used > Pool_Ttl || pools.size > Pool_Limit) Release_Agent(key);
    }
  };

  const Acquire_Agent = (isHttp, profile) => {
    const key = `${isHttp ? "http" : "https"}|${profile}`;
    const now = Date.now();
    const hit = pools.get(key);
    if (hit && now - hit.born < Pool_Ttl) {
      hit.used = now;
      return hit.agent;
    }
    if (hit) Release_Agent(key);
    const recipe = Tls_Profiles[profile] || Tls_Profiles.native;
    const agent = isHttp ? new http.Agent({ ...Agent_Opts }) : new https.Agent({ ...recipe, ...Agent_Opts });
    pools.set(key, { agent, born: now, used: now, profile });
    const agentId = `HttpAgent:${key}`;
    if (typeof Hestia?.register === "function") {
      Hestia.register("HttpAgent", agentId, agent, () => {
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
    if (hit?.value && now - hit.at < Ua_Ttl) return hit.value;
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

  const Resolve_Route = async (target, opts, isGitcode) => {
    const noProxy = isNoProxy(target.hostname);
    const family = Number(opts.family) > 0 ? Number(opts.family) : 0;
    const slot = Math.floor(Date.now() / Profile_Ttl);
    const profile = opts.profile && Tls_Profiles[opts.profile] ? opts.profile : Profile_Names[(Host_Hash(target.hostname) + slot) % Profile_Names.length];
    const direct = { useProxy: false, proxy: null, family, profile };
    if (opts.proxy && opts.proxy.host && Number.isFinite(Number(opts.proxy.port))) {
      if (!noProxy || opts.forceProxy) return { useProxy: true, proxy: Proxy_Entry(opts.proxy), family, profile };
      return direct;
    }
    if (opts.skipRoute || opts.skipSense || opts.skipProxy) return direct;
    if (isGitcode && !opts.forceProxy) return direct;
    const env = typeof ctx.getCachedEnv === "function" ? ctx.getCachedEnv() : null;
    const sense = typeof ctx.getSenseSnapshot === "function" ? await ctx.getSenseSnapshot(env) : null;
    const mode = sense?.mode;
    let finalFamily = family;
    if (mode === Proteus?.State?.V6_TURBO) finalFamily = 6;
    const sysProxy = typeof ctx.getSystemProxy === "function" ? await ctx.getSystemProxy() : null;
    const entry = Proxy_Entry(sysProxy, sense?.vector?.proxyContext || null);
    if (entry && mode !== Proteus?.State?.AIRLOCK && !noProxy) return { useProxy: true, proxy: entry, family: finalFamily, profile };
    return { useProxy: false, proxy: null, family: finalFamily, profile };
  };

  const Build_Headers = async (target, opts, profile = "") => {
    const headers = {};
    if (opts.stealth) Object.assign(headers, buildStealthHeaders(target.href, opts));
    for (const [key, value] of Object.entries(opts.headers || {})) headers[key] = value;
    const isHeaderSet = (name) => Object.keys(headers).some((key) => key.toLowerCase() === name);
    if (!isHeaderSet("host")) headers.Host = target.host;
    if (!isHeaderSet("user-agent") && !opts.skipUAPool) {
      const ua = await Pick_Ua(Profile_Platform[profile] || "");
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
    if (opts.body !== null && opts.body !== undefined && !isHeaderSet("content-length")) headers["Content-Length"] = String(Buffer.byteLength(opts.body));
    return headers;
  };

  const Host_State = (host) => {
    let slot = hosts.get(host);
    if (!slot) {
      slot = { requests: 0, success: 0, failures: 0, retries: 0, limited: 0, reused: 0, consecutive: 0, samples: [], last_code: null, last_at: 0, breaker: { state: "closed", at: 0 } };
      hosts.set(host, slot);
    }
    if (hosts.size > 64) {
      const entries = Array.from(hosts.entries()).sort((left, right) => left[1].last_at - right[1].last_at);
      const overflow = entries.length - 64;
      for (let index = 0; index < overflow; index += 1) hosts.delete(entries[index][0]);
    }
    return slot;
  };

  const Host_Note = (host, ok, result) => {
    const slot = Host_State(host);
    slot.requests += 1;
    slot.last_at = Date.now();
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
    const ratioOpen = slot.requests >= 10 && slot.failures / slot.requests >= 0.5;
    if (slot.breaker.state === "half" || slot.consecutive >= Breaker_Fails || ratioOpen) {
      slot.breaker.state = "open";
      slot.breaker.at = Date.now();
    }
  };

  const isBreakerBlocked = (host) => {
    const slot = hosts.get(host);
    if (!slot || slot.breaker.state === "closed" || slot.breaker.state === "half") return false;
    if (Date.now() - slot.breaker.at < Breaker_Cool) return true;
    slot.breaker.state = "half";
    return false;
  };

  const Budget_Take = (host) => {
    const now = Date.now();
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

  const Dispatch_Response = (res, url, opts, redirects, finish, req) => {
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
      return finish({ success: true, status: res.statusCode, headers: res.headers, stream: res, finalUrl: url, notModified: res.statusCode === 304, attempts: 1 });
    }
    Collect_Response(res, opts)
      .then((body) => finish({ success: true, status: res.statusCode, headers: res.headers, body, notModified: res.statusCode === 304, attempts: 1, finalUrl: url }))
      .catch((err) => {
        if (!req.destroyed) req.destroy();
        finish(From_Error(err, "body"));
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
    return request(nextUrl, nextOptions, redirects + 1);
  };

  const Read_Exact = (socket, size, timeout, signal, maxHandshakeBytes) => {
    const maxBytes = Resolve_Byte_Limit(maxHandshakeBytes, Default_Max_Handshake_Bytes);
    if (size > maxBytes) return Promise.reject(Build_Limit_Error("E_Socks_Handshake_Limit", `SOCKS读取长度超限(${size}/${maxBytes})`));
    let buffer = socksRest.get(socket) || Buffer.alloc(0);
    socksRest.delete(socket);
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const cleanupHandlers = () => {
        if (timer) clearTimeout(timer);
        socket.off("data", onData);
        socket.off("error", onError);
        socket.off("close", onClose);
        if (signal) signal.removeEventListener("abort", onAbort);
      };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        cleanupHandlers();
        reject(err);
      };
      const succeed = () => {
        if (settled) return;
        settled = true;
        const out = buffer.slice(0, size);
        const rest = buffer.slice(size);
        if (rest.length) socksRest.set(socket, rest);
        cleanupHandlers();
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
      connectTimer = setTimeout(() => socket.destroy(Build_Err("E_Http_Connect_Timeout", "代理连接超时，请检查代理是否可用")), timeout);
      connectTimer.unref?.();
      if (signal?.aborted) onAbort();
      else signal?.addEventListener("abort", onAbort, { once: true });
    });

  const Http_Via_Proxy = (url, opts, proxy, redirects) =>
    new Promise((resolve) => {
      const target = new URL(url);
      const headers = { ...opts.headers, Host: target.host };
      if (proxy?.auth) headers["Proxy-Authorization"] = `Basic ${Buffer.from(String(proxy.auth)).toString("base64")}`;
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const req = http.request({ host: proxy.host, port: proxy.port, method: opts.method, timeout: opts.idleTimeout, headers, path: url, family: opts.family, signal: opts.signal }, (res) => {
        if (res.statusCode === 407) {
          res.resume();
          return finish(Build_Fail("E_Http_Proxy_Auth", "代理需要身份校验，请检查代理账号与密码", "connect", false));
        }
        return Dispatch_Response(res, url, opts, redirects, finish, req);
      });
      req.on("error", (err) => finish(From_Error(err, "connect")));
      req.on("timeout", () => req.destroy(Build_Err("E_Http_Idle_Timeout", "代理连接长时间没有新数据，已终止")));
      if (opts.body === null || opts.body === undefined) req.end();
      else req.end(opts.body);
    });

  const Https_Via_Proxy = (url, opts, proxy, redirects) =>
    new Promise((resolve) => {
      const target = new URL(url);
      const targetPort = target.port ? Number(target.port) : 443;
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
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
        if (res.statusCode === 407) {
          socket.destroy();
          return finish(Build_Fail("E_Http_Proxy_Auth", "代理需要身份校验，请检查代理账号与密码", "connect", false));
        }
        if (res.statusCode !== 200) {
          socket.destroy();
          return finish(Build_Fail("E_Http_Proxy_Tunnel", `代理隧道建立失败(状态 ${res.statusCode})`, "connect", true));
        }
        const tlsSocket = tls.connect({ socket, servername: target.hostname, ...(opts.tls || {}) });
        Tunnel_Watch(socket, tlsSocket, opts);
        socket.resume();
        tlsSocket.once("error", (err) => finish(From_Error(err, "tls")));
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
          (res2) => Dispatch_Response(res2, url, opts, redirects, finish, req)
        );
        req.on("error", (err) => finish(From_Error(err, "connect")));
        req.on("timeout", () => req.destroy(Build_Err("E_Http_Idle_Timeout", "代理连接长时间没有新数据，已终止")));
        if (opts.signal?.aborted) return finish(From_Error(Build_Err("E_Http_Aborted", "请求已取消"), "abort"));
        if (opts.body === null || opts.body === undefined) req.end();
        else req.end(opts.body);
      });
      connectReq.on("error", (err) => finish(From_Error(err, "connect")));
      connectReq.on("timeout", () => connectReq.destroy(Build_Err("E_Http_Connect_Timeout", "代理连接超时，请检查代理是否可用")));
      connectReq.end();
    });

  const Via_Socks = (url, opts, proxy, redirects, isHttp) =>
    new Promise(async (resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      try {
        const target = new URL(url);
        const port = target.port ? Number(target.port) : isHttp ? 80 : 443;
        const rawSocket = await Socks_Connect(target.hostname, port, proxy, opts.connectTimeout, opts.signal, opts.max_handshake_bytes);
        let connSocket = rawSocket;
        if (!isHttp) {
          const tlsSocket = tls.connect({ socket: rawSocket, servername: target.hostname, ...(opts.tls || {}) });
          Tunnel_Watch(rawSocket, tlsSocket, opts);
          rawSocket.resume();
          tlsSocket.once("error", (err) => finish(From_Error(err, "tls")));
          connSocket = tlsSocket;
        }
        const lib = isHttp ? http : https;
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
          (res) => Dispatch_Response(res, url, opts, redirects, finish, req)
        );
        req.on("error", (err) => finish(From_Error(err, "connect")));
        req.on("timeout", () => req.destroy(Build_Err("E_Http_Idle_Timeout", "代理连接长时间没有新数据，已终止")));
        if (opts.body === null || opts.body === undefined) req.end();
        else req.end(opts.body);
      } catch (err) {
        finish(From_Error(err, "connect"));
      }
    });

  const Proxy_Request = (url, opts, proxy, redirects) => {
    const scheme = String(proxy.scheme || "http").toLowerCase();
    const isHttp = url.startsWith("http:");
    if (scheme.startsWith("socks")) return Via_Socks(url, opts, proxy, redirects, isHttp);
    return isHttp ? Http_Via_Proxy(url, opts, proxy, redirects) : Https_Via_Proxy(url, opts, proxy, redirects);
  };

  const Send_Direct = (url, target, opts, redirects, isGitcode) => {
    const isHttp = target.protocol === "http:";
    const lib = isHttp ? http : https;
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
        else finish(From_Error(err, "abort"));
      };

      req = lib.request(
        {
          protocol: target.protocol,
          hostname: target.hostname,
          port: target.port || (isHttp ? 80 : 443),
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
              error: { code: "E_Http_Gitcode_Gate", message: "目标站点返回 418，请稍后重试", phase: "response", retriable: true }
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
          if (!isHttp) {
            socket.once("secureConnect", () => {
              timings.tls = Math.round(performance.now() - started);
            });
          }
          const timer = setTimeout(() => {
            req.destroy(Build_Err("E_Http_Connect_Timeout", `连接超时(${Math.round(opts.connectTimeout / 1000)}s)，请检查网络或代理设置`));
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
      req.on("error", (err) => finish(From_Error(err, "connect")));

      if (opts.signal?.aborted) return finish(From_Error(Build_Err("E_Http_Aborted", "请求已取消"), "abort"));
      opts.signal?.addEventListener("abort", onAbort, { once: true });

      headerTimer = setTimeout(() => {
        req.destroy(Build_Err("E_Http_Header_Timeout", `目标在 ${Math.min(opts.headerTimeout, opts.timeout)}ms 内没有返回响应头`));
      }, Math.min(opts.headerTimeout, opts.timeout));
      headerTimer.unref?.();

      if (opts.body === null || opts.body === undefined) req.end();
      else req.end(opts.body);
    });
  };

  const Run_Once = async (url, opts, redirects) => {
    let target = null;
    try {
      target = new URL(url);
    } catch {
      return Build_Fail("E_Http_Url_Invalid", "请求地址无法解析，请确认地址完整，例如 https://example.com/path", "parse", false);
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      return Build_Fail("E_Http_Protocol_Refused", `仅支持 http 与 https 地址，当前地址以 ${target.protocol} 开头`, "parse", false);
    }
    const isHttp = target.protocol === "http:";
    const isGitcode = url.includes("gitcode.com");
    const controller = new AbortController();
    const signals = [controller.signal];
    let timer = null;
    if (!opts.streamRaw) {
      timer = setTimeout(() => {
        controller.abort(Build_Err("E_Http_Total_Timeout", `本次请求总耗时超过 ${Math.round(opts.timeout / 1000)}s，已终止`));
      }, opts.timeout);
      timer.unref?.();
      signals.push(AbortSignal.timeout(opts.timeout));
    }
    if (opts.signal) signals.push(opts.signal);
    const budgetSignal = AbortSignal.any(signals);
    try {
      const lookup = opts.allowPrivate ? null : await Lookup_Pinned(target.hostname);
      const route = await Resolve_Route(target, opts, isGitcode);
      const headers = await Build_Headers(target, opts, route.profile);
      const sendOpts = {
        ...opts,
        headers,
        signal: budgetSignal,
        family: route.family,
        lookup,
        tls: Tls_Profiles[route.profile] || Tls_Profiles.native
      };
      if (route.useProxy) return await Proxy_Request(url, sendOpts, route.proxy, redirects);
      sendOpts.agent = Acquire_Agent(isHttp, route.profile);
      return await Send_Direct(url, target, sendOpts, redirects, isGitcode);
    } catch (err) {
      return From_Error(err, "connect");
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const Run_With_Retry = async (url, opts, redirects) => {
    const host = Host_Key(url);
    const maxAttempts = opts.retries + 1;
    let attempt = 0;
    let result = null;
    while (attempt < maxAttempts) {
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
      const isReplayable = opts.retryOnPost || opts.method === "GET" || opts.method === "HEAD" || opts.method === "OPTIONS";
      if (!isReplayable || !Budget_Take(host)) return result;
      Host_State(host).retries += 1;
      const val = result?.headers?.["retry-after"];
      let retryAfter = 0;
      if (val) {
        const secs = Number(val);
        if (Number.isFinite(secs) && secs > 0) retryAfter = Math.min(secs, 30);
        else {
          const at = Date.parse(String(val));
          if (Number.isFinite(at)) retryAfter = Math.max(0, Math.min(30, Math.ceil((at - Date.now()) / 1000)));
        }
      }
      const delayMs = retryAfter > 0 ? retryAfter * 1000 : Math.round(Math.random() * Math.min(Backoff_Cap, Backoff_Base * 2 ** (attempt - 1)));
      await new Promise((resolve) => {
        const t = setTimeout(resolve, delayMs);
        t.unref?.();
      });
    }
    return result;
  };

  const Normalize_Options = (options = {}) => {
    const timeout = Num_Or(options.timeout, Default_Timeout);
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
    const retries = Number.isInteger(options.retries) && options.retries > 0 ? Math.min(options.retries, Max_Retries) : 0;
    return {
      ...options,
      raw: options,
      timeout,
      retries,
      method: String(options.method || "GET").toUpperCase(),
      headers,
      body,
      connectTimeout: Math.min(Num_Or(options.connectTimeout, Default_Connect_Timeout), timeout),
      headerTimeout: Math.min(Num_Or(options.headerTimeout, Default_Header_Timeout), timeout),
      idleTimeout: Math.min(Num_Or(options.idleTimeout, Default_Idle_Timeout), timeout),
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

  const request = async (url, options = {}, redirects = 0) => {
    const opts = Normalize_Options(options);
    if (redirects > Max_Redirects) return Build_Fail("E_Http_Redirect_Limit", `重定向次数超过 ${Max_Redirects} 次，已停止`, "redirect", false);
    if (!opts.allowPrivate) {
      const blocked = Block_Private(url);
      if (blocked) return blocked;
    }
    const key = Flight_Key(url, opts, redirects);
    if (!key) return Run_With_Retry(url, opts, redirects);
    const running = flight.get(key);
    if (running) return running;
    const task = Run_With_Retry(url, opts, redirects);
    flight.set(key, task);
    try {
      return await task;
    } finally {
      flight.delete(key);
    }
  };

  const cleanup = () => {
    flight.clear();
    hosts.clear();
    retryBudget.clear();
    dnsCache.clear();
    uaCache.clear();
    for (const key of Array.from(pools.keys())) Release_Agent(key);
    pools.clear();
  };

  const HermesClientSource = { request, createCookieJar, buildStealthHeaders, cleanup };
  return HermesClientSource;
}

export default { HermesClient };
