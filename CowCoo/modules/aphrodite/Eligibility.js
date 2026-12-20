import { Aphrodite_Limits, Aphrodite_Site_Config } from "./Config.js";
import { Rotate_Domain_Execution } from "./Health.js";
import { Extract_Ouo_Url } from "./Parser.js";
import { Detect_Waf } from "./Waf.js";
import { Detect_Challenge } from "../argus/Detect.js";
import { Unseal_List, Unseal_Text } from "../infra/Calypso.js";

const Esc_Host = (host) => String(host).replace(/\./g, "\\.");
const Ouo_Host_Group = Unseal_List([
  ["LYpdIO", "R0VzE"],
  ["LokrxjIz", "FOKahTw"]
]).map(Esc_Host).join("|");
const Ouo_Host_Pat = new RegExp(`(?:${Ouo_Host_Group})`, "i");
const Mediafire_Host_Esc = Esc_Host(Unseal_Text(["L4guIUlApN", "iH8oeLNt6N"]));
const Mediafire_Direct_Pat = new RegExp(`id=["']downloadButton["'][^>]*href=["'](https?://[^"']+)["']|href=["'](https?://download\\d*\\.${Mediafire_Host_Esc}/[^"']+)["']`, "i");

const Block_Reason_Map = {
  anon_login_required: "requiresLogin",
  login_required: "requiresLogin",
  email_unverified: "requiresEmail",
  verify_required: "requiresEmail"
};

async function Request_Eligibility_On_Domain({
  Hermes,
  domain,
  pageId,
  eligibilityEndpoint,
  nextUrl,
  pageUrl,
  cookieJar,
  userAgent = "",
  argus = null,
  Morpheus = null,
  Hades = null
}) {
  const cleanDomain = String(domain || "").replace(/\/+$/, "");
  const fallbackEndpoint = Aphrodite_Site_Config.eligibilityEndpoint;
  const cleanEndpoint = String(eligibilityEndpoint || fallbackEndpoint).startsWith("/")
    ? String(eligibilityEndpoint || fallbackEndpoint)
    : `/${String(eligibilityEndpoint)}`;
  const effectiveNext = String(nextUrl || `${Aphrodite_Site_Config.articleSegment}${pageId}/`).trim();
  const targetUrl = `${cleanDomain}${cleanEndpoint}?page_id=${encodeURIComponent(String(pageId))}&next=${encodeURIComponent(effectiveNext)}`;
  const referer = pageUrl && pageUrl.startsWith(cleanDomain) ? pageUrl : `${cleanDomain}${Aphrodite_Site_Config.articleSegment}${pageId}/`;
  const baseHeaders = {
    "X-Requested-With": "XMLHttpRequest",
    Accept: "application/json, text/plain, */*"
  };
  if (userAgent) baseHeaders["User-Agent"] = userAgent;
  const Send = async (activeJar, requestHeaders) =>
    await Hermes.request(targetUrl, {
      timeout: Aphrodite_Limits.Request_Timeout_Ms,
      stealth: "chrome",
      stealthAccept: "api",
      referer,
      cookieJar: activeJar,
      profile: "browser-modern",
      retries: 0,
      skipGate: true,
      headers: requestHeaders
    });

  let res = await Send(cookieJar, argus?.Bind_Request ? argus.Bind_Request(targetUrl, baseHeaders) : baseHeaders);
  const hostFides = argus?.Access_Fides?.(targetUrl) || null;
  const isClearanceHost = Boolean(hostFides && Number(hostFides.clearanceExpiresAt) > Date.now());
  if (isClearanceHost && res?.success && Detect_Challenge(res.status, res.body, res.headers).challenge === true && typeof Morpheus?.withPage === "function" && typeof argus?.Ensure_Clearance === "function") {
    argus.Note_Challenge?.(targetUrl, "aphrodite_eligibility");
    const solved = await argus.Ensure_Clearance({ url: targetUrl, Hermes, Morpheus, Hades, priority: "P3", kind: "aphrodite_eligibility" });
    if (solved.ok) {
      const retryHeaders = argus.Bind_Request(targetUrl, baseHeaders);
      const retried = await Send(solved.fides?.cookieJar || cookieJar, retryHeaders);
      if (retried?.success) res = retried;
    }
  }

  if (!res?.success) {
    return {
      ok: false,
      rateLimited: res?.status === 403 || res?.status === 429,
      status: Number(res?.status) || 0,
      reason: res?.error?.message || "下载资格接口不可达"
    };
  }

  if (res.status < 200 || res.status >= 300) {
    return {
      ok: false,
      rateLimited: res.status === 403 || res.status === 429,
      status: res.status,
      reason: `获取下载资格返回状态 ${res.status}`
    };
  }

  const rawBody = typeof res.body === "string" ? res.body : "";
  let payload = null;
  try {
    payload = typeof res.body === "string" ? JSON.parse(rawBody) : res.body;
  } catch {
    if (rawBody && Detect_Waf(res.status, rawBody, res.headers).blocked) {
      return { ok: false, rateLimited: true, status: res.status, reason: "资格接口触发站点风控" };
    }
    return { ok: false, status: res.status, reason: "下载资格接口未返回有效 JSON" };
  }

  if (!payload || typeof payload !== "object") {
    return { ok: false, status: res.status, reason: "下载资格接口未返回有效对象" };
  }

  return { ok: true, payload, status: res.status };
}

export async function Query_Download_Eligibility({
  Hermes,
  domain = Aphrodite_Site_Config.baseUrl,
  candidateDomains = [],
  pageId,
  eligibilityEndpoint = Aphrodite_Site_Config.eligibilityEndpoint,
  nextUrl = "",
  pageUrl = "",
  cookieJar = null,
  userAgent = "",
  health = null,
  pool = null,
  config = Aphrodite_Site_Config,
  argus = null,
  Morpheus = null,
  Hades = null
}) {
  if (!Hermes || typeof Hermes.request !== "function" || !pageId) {
    return { canDownload: false, resolvedLinks: [], ouoUrl: "", requiresLogin: false, requiresEmail: false, reason: "缺少站点会话或作品标识" };
  }
  const discovered = Array.isArray(candidateDomains) && candidateDomains.length > 0
    ? candidateDomains
    : pool && typeof pool.Get_Domains === "function"
      ? await pool.Get_Domains(Hermes)
      : [];
  const merged = Array.from(new Set([domain, ...discovered, config?.baseUrl].filter(Boolean)));

  const hit = await Rotate_Domain_Execution({
    domains: merged,
    preferredUrl: domain,
    health,
    pool,
    Hermes,
    defaultReason: "下载资格接口暂时不可用",
    attempt: (mirrorDomain) =>
      Request_Eligibility_On_Domain({
        Hermes,
        domain: mirrorDomain,
        pageId,
        eligibilityEndpoint,
        nextUrl,
        pageUrl,
        cookieJar,
        userAgent,
        argus,
        Morpheus,
        Hades
      })
  });

  if (!hit.ok) {
    return {
      canDownload: false,
      resolvedLinks: [],
      ouoUrl: "",
      requiresLogin: false,
      requiresEmail: false,
      status: 0,
      reason: hit.reason
    };
  }

  const payload = hit.payload;
  const rawLinks = Array.isArray(payload?.resolved_links) ? payload.resolved_links : Array.isArray(payload?.links) ? payload.links : [];
  const resolvedLinks = rawLinks.map((item) => (typeof item === "string" ? item : item?.url || item?.href || "")).filter(Boolean);
  const blockReason = String(payload?.block_reason || "").trim().toLowerCase();
  const mappedFlag = Block_Reason_Map[blockReason] || "";
  const ouoUrl = resolvedLinks.find((link) => Ouo_Host_Pat.test(link)) || Extract_Ouo_Url(JSON.stringify(payload || {}));

  return {
    canDownload: Boolean(payload?.can_download) || resolvedLinks.length > 0,
    resolvedLinks,
    primaryUrl: resolvedLinks[0] || "",
    ouoUrl,
    requiresLogin: mappedFlag === "requiresLogin" || Boolean(payload?.requires_login),
    requiresEmail: mappedFlag === "requiresEmail" || Boolean(payload?.requires_email),
    blockReason,
    usedDomain: hit.domain,
    status: hit.status
  };
}

export async function Resolve_Ouo_Shortlink(ouoUrl, { Morpheus, Hades, timeoutMs = 45000 } = {}) {
  if (!ouoUrl || typeof Morpheus?.withPage !== "function") {
    return { ok: false, url: "", reason: "渲染引擎未就绪" };
  }
  try {
    return await Morpheus.withPage(async (page) => {
      page.setDefaultNavigationTimeout(timeoutMs);
      await page.goto(ouoUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs });
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const currentUrl = page.url();
        if (!Ouo_Host_Pat.test(currentUrl) && /^https?:\/\//i.test(currentUrl)) {
          return { ok: true, url: currentUrl, reason: "" };
        }
        const clicked = await page.evaluate(() => {
          const getBtn = document.querySelector("#btn-main, button[type='submit'], input[type='submit'], a.btn");
          if (getBtn && !getBtn.disabled) {
            getBtn.click();
            return true;
          }
          return false;
        }).catch(() => false);
        await new Promise((resolve) => setTimeout(resolve, clicked ? 1600 : 1200));
      }
      return { ok: false, url: page.url(), reason: "短链跳转等待超时" };
    }, Hades, { deadlineMs: timeoutMs + 5000 });
  } catch (err) {
    return { ok: false, url: "", reason: err?.message || "短链跳转没有完成" };
  }
}

export async function Resolve_Mediafire_Direct(mediafireUrl, { Hermes, cookieJar = null } = {}) {
  if (!mediafireUrl || typeof Hermes?.request !== "function") {
    return { ok: false, directUrl: "", reason: "网络核心未注入" };
  }
  const res = await Hermes.request(mediafireUrl, {
    timeout: Aphrodite_Limits.Request_Timeout_Ms,
    stealth: "chrome",
    stealthAccept: "document",
    profile: "browser-modern",
    cookieJar,
    maxBodyBytes: Aphrodite_Limits.Max_Html_Bytes
  });
  if (!res?.success || !res.body) {
    return { ok: false, directUrl: "", reason: res?.error?.message || "网盘页面读取没有完成" };
  }
  const downloadBtnMatch = Mediafire_Direct_Pat.exec(res.body);
  const directUrl = downloadBtnMatch ? (downloadBtnMatch[1] || downloadBtnMatch[2] || "") : "";
  return directUrl ? { ok: true, directUrl, reason: "" } : { ok: false, directUrl: "", reason: "页面中未提取到网盘直链" };
}
