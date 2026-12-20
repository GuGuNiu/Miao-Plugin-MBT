import { Detect_Challenge, Header_Value } from "./Detect.js";
import { Eigisu_Risk_Word } from "./Eigisu.js";

const Rate_Limit_Text_Pat = /too many requests|rate limit|访问过于频繁|请求过于频繁/i;
const Login_Wall_Pat = /<form[^>]+(?:login|signin|verify)/i;
const Benign_Cdn_Cgi_Pat = /\/cdn-cgi\/(?:challenge-platform\/(?:scripts\/jsd|h\/[a-z0-9]+\/(?:scripts\/jsd|jsd\/oneshot))|scripts|l\/email-protection|content)\/[^"'\\\s<>)]*/gi;
const Challenge_Marker_List = ["cdn-cgi/challenge-platform", "cf-challenge", "__cf_chl", "just a moment", "checking your browser"];
const Has_Strong_Challenge_Marker = (text = "") => {
  const cleaned = String(text || "").replace(Benign_Cdn_Cgi_Pat, "").toLowerCase();
  return Challenge_Marker_List.some((marker) => cleaned.includes(marker)) || /cf-chl-prog|cf_chl_prog|__cf_chl|_cf_chl_opt|cf-browser-verification|orchestrate\/chl_page|challenge-running|challenge-stage/i.test(cleaned);
};

export function Parse_Retry_After_Ms(headers = {}, now = Date.now()) {
  const raw = Header_Value(headers, "retry-after").trim();
  if (!raw) return 0;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds * 1000);
  const at = Date.parse(raw);
  return Number.isFinite(at) && at > now ? Math.round(at - now) : 0;
}

export function Classify_Risk(status = 0, body = "", headers = {}, options = {}) {
  const code = Number(status) || 0;
  const text = typeof body === "string" ? body : Buffer.isBuffer(body) ? body.toString("utf8") : String(body ?? "");
  const lower = text.toLowerCase();
  const verdict = Detect_Challenge(code, text, headers, options);
  const signals = Array.isArray(verdict.signals) ? verdict.signals : [];
  const retryAfterMs = Parse_Retry_After_Ms(headers, typeof options.now === "function" ? options.now() : Date.now());
  const mitigated = Header_Value(headers, "cf-mitigated").toLowerCase().includes("challenge");
  const titleText = String(verdict.title || "").toLowerCase();
  const markerChallenge = Has_Strong_Challenge_Marker(text);
  const strongChallenge = Boolean(options.forceChallenge) || mitigated || verdict.provider === Eigisu_Risk_Word || verdict.provider === "js-challenge" || (verdict.challenge && (code !== 403 && code !== 429 || markerChallenge || titleText.includes("just a moment") || titleText.includes("attention required") || signals.includes(Eigisu_Risk_Word)));
  const loginWall = code === 401 || (text.length > 0 && text.length < 512 && Login_Wall_Pat.test(text));
  const base = {
    outcome: "ok",
    blocked: false,
    challenge: false,
    kind: String(verdict.kind || ""),
    provider: String(verdict.provider || ""),
    reason: "",
    retryAfterMs: 0,
    challengeKind: "",
    challengeInfo: null,
    solvable: false,
    signals: signals.slice(),
    verdict
  };
  const challengeResult = () => {
    const kind = String(options.challengeKind || "cookie");
    return {
      ...base,
      outcome: "challenge",
      blocked: true,
      challenge: true,
      provider: String(verdict.provider || (mitigated ? "cloudflare" : "challenge")),
      reason: String(verdict.reason || "触发Cloudflare风控"),
      retryAfterMs,
      challengeKind: kind,
      challengeInfo: { kind, evidence: signals.slice(), headers: { cfMitigated: mitigated } },
      solvable: true
    };
  };
  if (code >= 200 && code < 400 && !strongChallenge && !verdict.challenge) return base;
  if (strongChallenge || (verdict.challenge && code !== 403 && code !== 429 && (signals.includes("cloudflare") || signals.includes(Eigisu_Risk_Word) || signals.includes("risk_control")))) return challengeResult();
  if (loginWall) return { ...base, outcome: "auth", blocked: true, reason: "需要登录或重新授权" };
  if (code === 429) return { ...base, outcome: "throttled", blocked: true, reason: "请求被限流", retryAfterMs };
  if (code === 503 && (retryAfterMs > 0 || Rate_Limit_Text_Pat.test(text))) return { ...base, outcome: "throttled", blocked: true, reason: "服务限流或暂时不可用", retryAfterMs };
  if (code === 403 || code === 451 || code === 503) return { ...base, outcome: "blocked", blocked: true, reason: `访问被拒绝 (${code})` };
  if (verdict.challenge && verdict.provider && !["waf", "empty-shell", "http-gate"].includes(verdict.provider)) return challengeResult();
  if (verdict.blocked) return { ...base, outcome: "blocked", blocked: true, reason: String(verdict.reason || "触发站点风控") };
  if (Rate_Limit_Text_Pat.test(lower)) return { ...base, outcome: "throttled", blocked: true, reason: "响应提示请求过于频繁", retryAfterMs };
  return base;
}

export default { Classify_Risk, Parse_Retry_After_Ms };
