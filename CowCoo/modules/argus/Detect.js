import { Unseal_Text } from "../infra/Calypso.js";
import { Eigisu_Risk_Word } from "./Eigisu.js";
import { Classify_Reply, Challenge_Codes } from "./Reply.js";

const Cf_Challenge_Host = Unseal_Text(["gyTAHjqfRafn", "Z2gM7vAEI4mv", "E16oG6_1ZMoY"]);

const Challenge_Probe_Pat = /cdn-cgi\/challenge-platform|orchestrate\/chl_page|cf-chl-prog|cf_chl_prog|__cf_chl|cf-browser-verification|_cf_chl_opt/i;
const Benign_Cdn_Cgi_Pat = /\/cdn-cgi\/(?:challenge-platform\/(?:scripts\/jsd|h\/[a-z0-9]+\/(?:scripts\/jsd|jsd\/oneshot))|scripts|l\/email-protection|content)\/[^"'\\\s<>)]*/gi;

export const Cloudflare_Markers = [
  "cf-browser-verification",
  "checking your browser",
  "just a moment",
  "attention required",
  "cf_chl_prog",
  "_cf_chl_opt",
  Cf_Challenge_Host,
  "turnstile",
  "cf-ray"
];

export const Challenge_Markers = [
  Eigisu_Risk_Word,
  `h${Eigisu_Risk_Word}`,
  `g-re${Eigisu_Risk_Word}`,
  "verify you are human",
  "are you a robot",
  "验证码",
  "请输入验证码",
  "人机验证",
  "安全验证"
];

export const Js_Challenge_Markers = ["enable javascript", "please turn javascript on", "browser check", "ddos-guard"];

export const Generic_Waf_Markers = ["access denied", "request blocked", "forbidden", "rate limit", "too many requests", "bot detected"];

const Eos_Rate_Limit_Markers = ["too many requests", "访问过于频繁", "请求过于频繁"];
const Eos_Risk_Control_Markers = ["风控"];
const Eos_Cloudflare_Markers = ["__cfrlu", "cf-challenge", "cdn-cgi/challenge-platform", "cloudflare"];
const Eos_Challenge_Markers = [Eigisu_Risk_Word, "验证码"];
const Eos_Waf_Block_Markers = ["access denied", "request blocked", "waf"];
const Challenge_Marker_List = ["cdn-cgi/challenge-platform", "cf-challenge", "__cf_chl", "just a moment", "checking your browser"];
export const Reply_Risk_Codes = Challenge_Codes;

export function Detect_Reply_Risk(res, options = {}) {
  return Classify_Reply(res, options);
}

export function Header_Value(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") {
    try {
      const value = headers.get(name);
      return Array.isArray(value) ? value.map(String).join(", ") : String(value ?? "");
    } catch {
      return "";
    }
  }
  if (typeof headers !== "object") return "";
  const target = String(name || "").toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (String(key).toLowerCase() !== target) continue;
    return Array.isArray(value) ? value.map(String).join(", ") : String(value ?? "");
  }
  return "";
}

export function Contains_Any(lowerText, markers = []) {
  for (const marker of markers) {
    if (!marker) continue;
    if (lowerText.includes(String(marker).toLowerCase())) return true;
  }
  return false;
}

export function Title_Of(html = "") {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(String(html ?? ""));
  if (!match) return "";
  return match[1].replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

export function Is_Json_Text(trimmed = "") {
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

export function Has_Challenge_Marker(html = "") {
  const cleaned = String(html ?? "").replace(Benign_Cdn_Cgi_Pat, "");
  const lower = cleaned.toLowerCase();
  if (Contains_Any(lower, Challenge_Marker_List)) return true;
  return Challenge_Probe_Pat.test(cleaned);
}

export function Detect_Challenge(status = 0, body = "", headers = {}, options = {}) {
  const code = Number(status) || 0;
  const text = typeof body === "string" ? body : Buffer.isBuffer(body) ? body.toString("utf8") : String(body ?? "");
  const lower = text.toLowerCase();
  const length = text.length;
  const trimmed = text.trim();
  const serverHeader = Header_Value(headers, "server").toLowerCase();
  const hasCfHeader = Boolean(Header_Value(headers, "cf-ray")) || serverHeader.includes("cloudflare");
  const mitigated = Header_Value(headers, "cf-mitigated").toLowerCase().includes("challenge");
  const isJson = Is_Json_Text(trimmed);
  const markerLimit = Number(options.signatureLimit) > 0 ? Number(options.signatureLimit) : 0;
  const emptyShell = options.emptyShell !== false;
  const limitCf = markerLimit || 15000;
  const limitChallenge = markerLimit || 10000;
  const limitJs = markerLimit || 8000;
  const limitWaf = markerLimit || 5000;
  const cfSig = Contains_Any(lower, Cloudflare_Markers);
  const challengeSig = Contains_Any(lower, Challenge_Markers);
  const jsSig = Contains_Any(lower, Js_Challenge_Markers);
  const wafSig = Contains_Any(lower, Generic_Waf_Markers);
  const ddgSig = lower.includes("ddos-guard");
  const title = Title_Of(text).toLowerCase();
  const titleHit = title.includes("just a moment") || title.includes("attention required") || title === "access denied";
  const probeHit = Challenge_Probe_Pat.test(text.replace(Benign_Cdn_Cgi_Pat, ""));

  const markers = [];
  const pushMarker = (marker) => {
    if (!markers.includes(marker)) markers.push(marker);
  };
  if (code === 429) pushMarker("rate_limited");
  if (code === 403) pushMarker("forbidden");
  if (Contains_Any(lower, Eos_Rate_Limit_Markers)) pushMarker("rate_limited");
  if (Contains_Any(lower, Eos_Risk_Control_Markers)) pushMarker("risk_control");
  if (Contains_Any(lower, Eos_Cloudflare_Markers)) pushMarker("cloudflare");
  if (code >= 400 && serverHeader.includes("cloudflare")) pushMarker("cloudflare");
  if (mitigated) pushMarker("cloudflare");
  if (Contains_Any(lower, Eos_Challenge_Markers)) pushMarker(Eigisu_Risk_Word);
  if (Contains_Any(lower, Eos_Waf_Block_Markers)) pushMarker("waf");

  const challenge =
    mitigated ||
    (!isJson &&
      (((code === 403 || code === 503) && (hasCfHeader || cfSig || ddgSig)) ||
        (length > 0 && length < limitCf && cfSig) ||
        (length > 0 && length < limitChallenge && (challengeSig || jsSig)) ||
        (code === 403 && /<html[\s>]/i.test(text) && length < 12000) ||
        titleHit ||
        probeHit));

  const base = { blocked: false, kind: "", provider: "", reason: "", challenge, mitigated, isJson, title, signals: markers };

  if (mitigated) return { ...base, blocked: true, kind: "cloudflare", provider: "cloudflare", reason: "触发Cloudflare风控" };
  if (code === 403 || code === 429) {
    return { ...base, blocked: true, kind: "http-gate", provider: hasCfHeader ? "cloudflare" : "http-gate", reason: `HTTP状态异常 (${code})` };
  }
  if (code === 503 && (hasCfHeader || cfSig || ddgSig)) {
    return { ...base, blocked: true, kind: "cloudflare", provider: "cloudflare", reason: "触发Cloudflare风控 (503)" };
  }
  if (length < limitCf && cfSig) return { ...base, blocked: true, kind: "cloudflare", provider: "cloudflare", reason: "触发Cloudflare风控" };
  if (length < limitChallenge && challengeSig) return { ...base, blocked: true, kind: Eigisu_Risk_Word, provider: Eigisu_Risk_Word, reason: "触发人机验证" };
  if (length < limitJs && jsSig) return { ...base, blocked: true, kind: "js-challenge", provider: "js-challenge", reason: "触发浏览器脚本验证" };
  if (length < limitWaf && wafSig) return { ...base, blocked: true, kind: "waf", provider: "waf", reason: "触发站点防火墙拦截" };
  if (titleHit) return { ...base, blocked: true, kind: "cloudflare", provider: "cloudflare", reason: `触发Cloudflare风控 (${title})` };
  if (probeHit) return { ...base, blocked: true, kind: "cloudflare", provider: "cloudflare", reason: "触发Cloudflare风控" };
  if (emptyShell && length < 3000) {
    const hasArticle = /<article\b/i.test(text);
    const hasMainText = /<main\b|class=["'][^"']*entry-content/i.test(text);
    const blockTags = (text.match(/<(?:div|p|section|article|main)\b/gi) || []).length;
    if (!hasArticle && !hasMainText && blockTags <= 3) {
      return { ...base, blocked: true, kind: "empty-shell", provider: "empty-shell", reason: "响应正文为空或被占位页替代" };
    }
  }
  return base;
}

export default { Detect_Challenge, Detect_Reply_Risk, Has_Challenge_Marker, Header_Value, Cloudflare_Markers, Challenge_Markers, Reply_Risk_Codes };
