import {
  Already_Marker_List,
  Captcha_Marker_List,
  Challenge_Marker_List,
  Cloudflare_Marker_List,
  Continuous_Days_Field_Id,
  Level_Field_Id,
  Login_Required_Marker_List,
  Login_Success_Marker_List,
  Rank_Field_Id,
  Rate_Limit_Marker_List,
  Reward_Field_Id,
  Risk_Control_Marker_List,
  Sign_Link_Id,
  Success_Marker_List,
  Total_Days_Field_Id,
  Waf_Block_Marker_List
} from "./Site.js";

export function Decode_Entities(text = "") {
  return String(text ?? "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (match, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/gi, "&");
}

const Read_Attribute = (tag = "", name = "") => {
  const pattern = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+))", "i");
  const hit = pattern.exec(String(tag ?? ""));
  if (!hit) return "";
  return Decode_Entities(String(hit[1] ?? hit[2] ?? hit[3] ?? "").trim());
};

const Contains_Any = (text = "", markers = []) => {
  const source = String(text ?? "").toLowerCase();
  for (const marker of markers) {
    if (!marker) continue;
    if (source.includes(String(marker).toLowerCase())) return true;
  }
  return false;
};

const Read_Field_Value = (html = "", fieldId = "") => {
  const tags = String(html ?? "").match(/<input\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const tagId = Read_Attribute(tag, "id") || Read_Attribute(tag, "name");
    if (tagId !== fieldId) continue;
    const raw = Read_Attribute(tag, "value");
    if (!raw) return null;
    const number = Number(String(raw).replace(/[^\d-]/g, ""));
    return Number.isFinite(number) ? number : null;
  }
  return null;
};

export function Extract_Formhash(html = "") {
  const text = String(html ?? "");
  const tags = text.match(/<input\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const tagId = Read_Attribute(tag, "id") || Read_Attribute(tag, "name");
    if (tagId !== "formhash") continue;
    const value = Read_Attribute(tag, "value");
    if (value) return value;
  }
  const matched = /formhash=([0-9a-zA-Z]{4,})/.exec(text);
  return matched ? String(matched[1]) : "";
}

export function Extract_Sign_Href(html = "") {
  const tags = String(html ?? "").match(/<a\b[^>]*>/gi) || [];
  for (const tag of tags) {
    if (!tag.includes(Sign_Link_Id)) continue;
    const href = Read_Attribute(tag, "href");
    if (href) return href;
  }
  return "";
}

export function Is_Login_Href(href = "") {
  const text = String(href ?? "");
  if (!text) return false;
  return /mod=logging/i.test(text) || /action=login/i.test(text);
}

export function Parse_Stats(html = "") {
  const text = String(html ?? "");
  const rank = Read_Field_Value(text, Rank_Field_Id);
  const level = Read_Field_Value(text, Level_Field_Id);
  const continuousDays = Read_Field_Value(text, Continuous_Days_Field_Id);
  const totalDays = Read_Field_Value(text, Total_Days_Field_Id);
  const reward = Read_Field_Value(text, Reward_Field_Id);
  const points = /(?:积分|積分)[：:]\s*([\d,]+)/.exec(text);
  const totalPoints = points ? Number(String(points[1]).replace(/,/g, "")) : null;
  return {
    rank,
    level,
    continuousDays,
    totalDays,
    reward,
    totalPoints: Number.isFinite(totalPoints) ? totalPoints : null,
    todayCount: rank
  };
}

export function Detect_Anti_Crawler(status = 0, html = "", headers = {}) {
  const code = Number(status) || 0;
  const text = Decode_Entities(String(html ?? ""));
  const server = String(headers?.["server"] ?? "").toLowerCase();
  const signals = [];
  const push = (signal) => {
    if (!signals.includes(signal)) signals.push(signal);
  };
  if (code === 429) push("rate_limited");
  if (code === 403) push("forbidden");
  if (Contains_Any(text, Rate_Limit_Marker_List)) push("rate_limited");
  if (Contains_Any(text, Risk_Control_Marker_List)) push("risk_control");
  if (Contains_Any(text, Cloudflare_Marker_List)) push("cloudflare");
  if (code >= 400 && server.includes("cloudflare")) push("cloudflare");
  if (Contains_Any(text, Captcha_Marker_List)) push("captcha");
  if (Contains_Any(text, Waf_Block_Marker_List)) push("waf");
  return { blocked: signals.length > 0, signals };
}

export function Classify_Signin(html = "", stats = null) {
  const text = Decode_Entities(String(html ?? ""));
  if (Contains_Any(text, Already_Marker_List)) return "already";
  if (Contains_Any(text, Success_Marker_List)) return "success";
  if (Contains_Any(text, Login_Required_Marker_List)) return "login_required";
  if (Number.isFinite(stats?.rank) || Number.isFinite(stats?.continuousDays)) return "success";
  return "failed";
}

export function Is_Login_Success(html = "") {
  return Contains_Any(Decode_Entities(String(html ?? "")), Login_Success_Marker_List);
}

export function Has_Challenge_Marker(html = "") {
  return Contains_Any(String(html ?? ""), Challenge_Marker_List);
}
