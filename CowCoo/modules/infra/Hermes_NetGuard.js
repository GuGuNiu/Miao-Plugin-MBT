import dnsPromises from "node:dns/promises";
import net from "node:net";

const NetGuard_Page_Hooked = Symbol("CowCoo.Hermes.NetGuard.PageHooked");
const Blocked_Host_Suffix_List = [".localhost", ".local", ".internal", ".arpa"];

function Parse_Ipv4_Bytes(ip) {
  const parts = String(ip ?? "").split(".");
  if (parts.length !== 4) return null;
  const out = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return null;
    out.push(num);
  }
  return out;
}

function isPrivateIpv4Bytes(bytes) {
  if (!bytes || bytes.length !== 4) return true;
  const [a, b] = bytes;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (bytes[2] === 0 || bytes[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && bytes[2] === 100) return true;
  if (a === 203 && b === 0 && bytes[2] === 113) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateIp(rawIp) {
  const trimmed = String(rawIp ?? "").trim().replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  if (!trimmed) return true;
  const ipVer = net.isIP(trimmed);
  if (ipVer === 4) return isPrivateIpv4Bytes(Parse_Ipv4_Bytes(trimmed));
  if (ipVer !== 6) return true;
  if (trimmed === "::" || trimmed === "::1") return true;
  if (trimmed.startsWith("::ffff:")) {
    const tail = trimmed.slice(7);
    if (tail.includes(".")) return isPrivateIpv4Bytes(Parse_Ipv4_Bytes(tail));
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      return isPrivateIpv4Bytes([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
    }
    return true;
  }
  const firstGroup = trimmed.split(":")[0];
  const firstWord = parseInt(firstGroup || "0", 16);
  if (!Number.isFinite(firstWord)) return true;
  if ((firstWord & 0xfe00) === 0xfc00) return true;
  if ((firstWord & 0xffc0) === 0xfe80) return true;
  if ((firstWord & 0xff00) === 0xff00) return true;
  return false;
}

export async function Assert_Public_HTTP_Url(rawUrl, options = {}) {
  const { lookupFn = null, allowCredentials = false } = options;
  let parsed;
  try {
    parsed = new URL(String(rawUrl ?? ""));
  } catch {
    throw Object.assign(new Error("目标网址格式不对，打不开"), { code: "E_INVALID_URL" });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw Object.assign(new Error(`不支持访问 ${parsed.protocol} 协议的地址`), { code: "E_SSRF_PROTOCOL" });
  }
  if (!allowCredentials && (parsed.username || parsed.password)) {
    throw Object.assign(new Error("目标网址包含内嵌认证信息，已拦截"), { code: "E_SSRF_CREDENTIAL" });
  }
  const host = String(parsed.hostname ?? "").replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || Blocked_Host_Suffix_List.some((suffix) => host.endsWith(suffix))) {
    throw Object.assign(new Error("目标地址指向本机或内网域名，已拦截"), { code: "E_SSRF_BLOCKED" });
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw Object.assign(new Error("目标地址属于内网保留网段，已拦截"), { code: "E_SSRF_BLOCKED" });
    }
    return parsed.href;
  }
  const resolveIp = typeof lookupFn === "function" ? lookupFn : (h) => dnsPromises.lookup(h, { all: true, verbatim: true });
  let records;
  try {
    records = await resolveIp(host);
  } catch {
    throw Object.assign(new Error("目标域名解析没通，已拦截"), { code: "E_SSRF_DNS" });
  }
  const list = Array.isArray(records) ? records : records ? [records] : [];
  if (!list.length) {
    throw Object.assign(new Error("目标域名没有返回可用地址，已拦截"), { code: "E_SSRF_DNS" });
  }
  for (const item of list) {
    const ip = typeof item === "string" ? item : item?.address;
    if (!ip || isPrivateIp(ip)) {
      throw Object.assign(new Error("目标域名解析到了内网保留地址，已拦截"), { code: "E_SSRF_BLOCKED" });
    }
  }
  return parsed.href;
}

export async function Guard_Browser_Page(page, options = {}) {
  const { allowDataUrls = true, blockAssetTypes = null, lookupFn = null } = options;
  if (!page || page[NetGuard_Page_Hooked]) return false;
  page[NetGuard_Page_Hooked] = true;
  const blockedTypes = Array.isArray(blockAssetTypes) && blockAssetTypes.length ? new Set(blockAssetTypes) : null;
  if (typeof page.setRequestInterception === "function") {
    await page.setRequestInterception(true);
  }
  if (typeof page.on === "function") {
    page.on("request", (req) => {
      const url = typeof req.url === "function" ? req.url() : String(req?.url ?? "");
      const resourceType = typeof req.resourceType === "function" ? req.resourceType() : "";
      if (blockedTypes && blockedTypes.has(resourceType)) {
        req.abort("blockedbyclient").catch(() => {});
        return;
      }
      if (url === "about:blank" || (allowDataUrls && (url.startsWith("data:") || url.startsWith("blob:")))) {
        req.continue().catch(() => {});
        return;
      }
      Assert_Public_HTTP_Url(url, { lookupFn })
        .then(() => req.continue().catch(() => {}))
        .catch(() => req.abort("blockedbyclient").catch(() => {}));
    });
  }
  return true;
}
