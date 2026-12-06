import { Hermes_Json_Fetch, Hermes_Text_Fetch, Require_Hermes } from "../infra/Hermes_Gate.js";
import { Unseal_Text } from "../infra/Calypso.js";

const Cf_Chall_Host = Unseal_Text(["RuHG5gS4OVAG", "_6SutKu57KV4", "0gK76pg0J4x_"]);
const Waf_Body_Sigs = [
  "cf-browser-verification",
  "checking your browser",
  "just a moment",
  "attention required",
  "cf_chl_prog",
  "_cf_chl_opt",
  "turnstile",
  Cf_Chall_Host,
  "verify you are human",
  "hcaptcha",
  "g-recaptcha",
  "请输入验证码",
  "安全验证",
  "人机验证",
  "ddos-guard"
];

export function Detect_Weather_Waf(status, body = "", headers = {}) {
  const code = Number(status) || 0;
  const text = String(body ?? "");
  const lower = text.toLowerCase();
  if (code === 401 || code === 403 || code === 429) {
    return { blocked: true, waf: true, status: code, reason: `http_${code}`, retryAfter: Header_Get(headers, "retry-after") };
  }
  const hasCf = Boolean(Header_Get(headers, "cf-ray")) || Header_Get(headers, "server").toLowerCase().includes("cloudflare");
  if (code === 503 && (hasCf || Waf_Body_Sigs.some((sig) => lower.includes(sig)))) {
    return { blocked: true, waf: true, status: code, reason: "waf_503", retryAfter: Header_Get(headers, "retry-after") };
  }
  if (text.length < 30000 && Waf_Body_Sigs.some((sig) => lower.includes(sig))) {
    return { blocked: true, waf: true, status: code || 403, reason: "captcha_or_challenge", retryAfter: "" };
  }
  if (text.length > 0 && text.length < 512 && /<form[^>]+(?:login|signin|verify)/i.test(text)) {
    return { blocked: true, waf: true, status: code || 403, reason: "login_wall", retryAfter: "" };
  }
  return { blocked: false, waf: false, status: code, reason: "", retryAfter: "" };
}

function Header_Get(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return String(headers.get(name) ?? "");
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return Array.isArray(v) ? String(v[0] ?? "") : String(v ?? "");
  }
  return "";
}

export function Create_Transport(ctx = {}) {
  const { Hermes, Morpheus = null, Hades = null } = ctx;
  const jsonFetch = ctx.jsonFetch || Hermes_Json_Fetch;
  const textFetch = ctx.textFetch || Hermes_Text_Fetch;

  const Fetch_Text = async (url, opts = {}) => {
    Require_Hermes(Hermes, Hades);
    const res = await textFetch(Hermes, url, {
      retries: 0,
      skipUAPool: false,
      timeout: opts.timeoutMs ?? 8000,
      maxBodyBytes: opts.maxBodyBytes ?? 2 * 1024 * 1024,
      stealth: opts.stealth,
      stealthAccept: opts.stealthAccept,
      profile: opts.profile,
      cookieJar: opts.cookieJar,
      headers: opts.headers,
      signal: opts.signal
    });
    const text = await res.text();
    const waf = Detect_Weather_Waf(res.status, text, res.headers);
    return {
      ok: res.ok && !waf.blocked,
      status: res.status,
      headers: res.headers,
      finalUrl: res.finalUrl || url,
      text,
      waf
    };
  };

  const Fetch_Json = async (url, opts = {}) => {
    Require_Hermes(Hermes, Hades);
    const res = await jsonFetch(Hermes, url, {
      retries: 0,
      timeout: opts.timeoutMs ?? 8000,
      maxBodyBytes: opts.maxBodyBytes ?? 512 * 1024,
      etag: opts.etag,
      lastModified: opts.lastModified,
      headers: opts.headers,
      signal: opts.signal
    });
    if (res.status === 204 || res.status === 304) {
      return {
        ok: true,
        status: res.status,
        notModified: res.status === 304,
        empty: res.status === 204,
        headers: res.headers,
        finalUrl: res.finalUrl || url,
        data: null,
        waf: { blocked: false, waf: false, status: res.status, reason: "", retryAfter: "" }
      };
    }
    const rawText = await res.text();
    const waf = Detect_Weather_Waf(res.status, rawText, res.headers);
    if (waf.blocked) {
      return {
        ok: false,
        status: res.status,
        notModified: false,
        empty: false,
        headers: res.headers,
        finalUrl: res.finalUrl || url,
        data: null,
        waf
      };
    }
    let data = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        const parseErr = new Error("天气接口返回非 JSON 内容");
        parseErr.code = "E_Auster_Json";
        parseErr.status = res.status;
        throw parseErr;
      }
    }
    return {
      ok: res.ok,
      status: res.status,
      notModified: false,
      empty: !rawText,
      headers: res.headers,
      finalUrl: res.finalUrl || url,
      data,
      waf
    };
  };

  const Fetch_Page_Dom = async (url, opts = {}) => {
    if (!Morpheus || typeof Morpheus.withPage !== "function") return null;
    if (opts.signal?.aborted) return null;
    return Morpheus.withPage(async (page) => {
      if (opts.signal?.aborted) throw new Error("aborted");
      let aborted = false;
      const onAbort = () => {
        aborted = true;
        try {
          page.close?.().catch?.(() => {});
        } catch {}
      };
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      try {
        if (typeof page.setDefaultNavigationTimeout === "function") {
          page.setDefaultNavigationTimeout(Math.max(2000, Math.min(8000, opts.timeoutMs ?? 6000)));
        }
        if (typeof page.setRequestInterception === "function") {
          await page.setRequestInterception(true);
          page.on("request", (req) => {
            const type = typeof req.resourceType === "function" ? req.resourceType() : "";
            if (type === "image" || type === "stylesheet" || type === "font" || type === "media") {
              req.abort?.().catch?.(() => {});
            } else {
              req.continue?.().catch?.(() => {});
            }
          });
        }
        const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: Math.max(2000, Math.min(8000, opts.timeoutMs ?? 6000)) });
        const status = typeof resp?.status === "function" ? resp.status() : 200;
        const headers = typeof resp?.headers === "function" ? resp.headers() : {};
        if (aborted) return null;
        if (typeof page.waitForSelector === "function") {
          await page.waitForSelector(opts.waitSelector || "#wtr_currTemp, .wtr_currTemp, [data-tag='weather']", { timeout: 1500 }).catch(() => {});
        }
        const html = await page.evaluate(() => document.documentElement?.outerHTML || "");
        const waf = Detect_Weather_Waf(status, html, headers);
        if (waf.blocked) return { ok: false, status, html: "", waf };
        return { ok: true, status, html, waf };
      } finally {
        opts.signal?.removeEventListener("abort", onAbort);
      }
    }, undefined, { signal: opts.signal, priority: "P1", kind: opts.kind || "auster_bing" });
  };

  return {
    Fetch_Text,
    Fetch_Json,
    Fetch_Page_Dom
  };
}

export default { Detect_Weather_Waf, Create_Transport };
