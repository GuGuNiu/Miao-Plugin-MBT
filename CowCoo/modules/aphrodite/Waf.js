import { Unseal_Text } from "../infra/Calypso.js";
import { Escape_Reg } from "./Config.js";
import { First_Tag_Text } from "./Dom.js";

const Cf_Challenge_Host = Unseal_Text(["wWbj9bXkQj_R", "ZKmkdMyaG1Fk", "IdSpvgf1p3AQ"]);
const Cf_Turnstile_Path = Unseal_Text(["x2D5dpCFYzg3pvX6w", "8Lw5JeOTDYtouPh0R", "uXIW-iN8CAwuoEhg"]);
const Challenge_Probe_Pat = new RegExp(`cdn-cgi\\/challenge-platform|cf-chl|${Escape_Reg(Cf_Turnstile_Path)}`, "i");

const Cloudflare_Signatures = [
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

const Captcha_Signatures = ["captcha", "hcaptcha", "g-recaptcha", "verify you are human", "are you a robot"];

const Js_Challenge_Signatures = ["enable javascript", "please turn javascript on", "browser check", "ddos-guard"];

const Generic_Waf_Signatures = ["access denied", "request blocked", "forbidden", "rate limit", "too many requests", "bot detected"];

const Benign_Cdn_Cgi_Pat = /\/cdn-cgi\/(?:challenge-platform\/scripts\/jsd|scripts|l\/email-protection|content)\/[^\"'\\\s<>)]*/gi;

export function Detect_Waf(status, html = "", headers = {}) {
  const code = Number(status) || 0;
  const text = String(html || "");
  const lower = text.toLowerCase();
  const serverHeader = String(headers?.server || headers?.Server || "").toLowerCase();
  const hasCfHeader = Boolean(headers?.["cf-ray"] || headers?.["CF-Ray"]) || serverHeader.includes("cloudflare");

  if (code === 403 || code === 429) {
    return { blocked: true, reason: `HTTP状态异常 (${code})`, provider: hasCfHeader ? "cloudflare" : "http-gate" };
  }
  if (code === 503 && (hasCfHeader || Cloudflare_Signatures.some((sig) => lower.includes(sig)) || lower.includes("ddos-guard"))) {
    return { blocked: true, reason: "遇到站点盾验证 (503)", provider: "cloudflare" };
  }
  if (text.length < 15000 && Cloudflare_Signatures.some((sig) => lower.includes(sig))) {
    return { blocked: true, reason: "触发 Cloudflare 盾页挑战", provider: "cloudflare" };
  }
  if (text.length < 10000 && Captcha_Signatures.some((sig) => lower.includes(sig))) {
    return { blocked: true, reason: "触发人机验证码拦截", provider: "captcha" };
  }
  if (text.length < 8000 && Js_Challenge_Signatures.some((sig) => lower.includes(sig))) {
    return { blocked: true, reason: "触发浏览器脚本挑战", provider: "js-challenge" };
  }
  if (text.length < 5000 && Generic_Waf_Signatures.some((sig) => lower.includes(sig))) {
    return { blocked: true, reason: "访问被站点防火墙拦截", provider: "waf" };
  }

  const title = First_Tag_Text(text, "title").toLowerCase();
  if (title.includes("just a moment") || title.includes("attention required") || title === "access denied") {
    return { blocked: true, reason: `页面标题显示拦截挑战 (${title})`, provider: "cloudflare" };
  }
  const challengeProbe = text.replace(Benign_Cdn_Cgi_Pat, "");
  if (Challenge_Probe_Pat.test(challengeProbe)) {
    return { blocked: true, reason: "页面包含 Cloudflare 挑战脚本", provider: "cloudflare" };
  }

  if (text.length < 3000) {
    const hasArticle = /<article\b/i.test(text);
    const hasMainText = /<main\b|class=["'][^"']*entry-content/i.test(text);
    const blockTags = (text.match(/<(?:div|p|section|article|main)\b/gi) || []).length;
    if (!hasArticle && !hasMainText && blockTags <= 3) {
      return { blocked: true, reason: "响应正文为空或被占位页替代", provider: "empty-shell" };
    }
  }

  return { blocked: false, reason: "", provider: "" };
}

export function Should_Fallback_Browser(scrapeResult) {
  if (!scrapeResult) return true;
  const imageCount = Array.isArray(scrapeResult.images) ? scrapeResult.images.length : Number(scrapeResult.imageCount) || 0;
  const videoCount = Array.isArray(scrapeResult.videos) ? scrapeResult.videos.length : Number(scrapeResult.videoCount) || 0;
  const pageCount = Math.max(1, Number(scrapeResult.pageCount) || 1);
  const title = String(scrapeResult.title || scrapeResult.rawTitle || "").trim();

  if (imageCount === 0 && videoCount === 0) return true;
  if (!title || /\b(?:404|not found|error)\b/i.test(title)) return true;
  if (pageCount > 1 && imageCount < pageCount * 3) return true;

  const hintMatch = /(\d{2,4})\s*[pP]\b/.exec(title);
  if (hintMatch) {
    const expected = Number(hintMatch[1]);
    if (Number.isFinite(expected) && expected > 0 && imageCount / expected < 0.7) {
      return true;
    }
  }
  return false;
}
