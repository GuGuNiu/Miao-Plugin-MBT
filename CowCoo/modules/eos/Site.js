import { Unseal_List } from "../infra/Calypso.js";

const Domain_Shard_List = [
  ["Se5gdUcggV", "YZw0_ehg95", "tAY415V0bg"],
  ["Se7W_IxBP", "vQbZKdejb", "8ZWQvJAA"],
  ["Se7W_IxBP", "vQbZKdejb", "8ZWQvJHg"],
  ["Se7W-IxBP", "vQbZKdejb", "8ZWQvJGg"],
  ["Se7W-MpBP", "vQbZHdejf", "4ZWQvJGg"],
  ["Se7SJ39A", "CkiywQF8", "UudVeYVr"],
  ["Se5gdUcgAl", "YZw0_ehg95", "tAY4q4N0bg"]
];

export const Default_Domain_List = Unseal_List(Domain_Shard_List).filter((domain) => typeof domain === "string" && domain.length > 0);

export const Sign_Page_Path = "/k_misign-sign.html";
export const Space_Page_Path = "/home.php?mod=space";
export const Login_Action_Path = "/member.php?mod=logging&action=login&inajax=1";

export const Rank_Field_Id = "qiandaobtnnum";
export const Level_Field_Id = "lxlevel";
export const Continuous_Days_Field_Id = "lxdays";
export const Total_Days_Field_Id = "lxtdays";
export const Reward_Field_Id = "lxreward";
export const Sign_Link_Id = "JD_sign";

export const Auth_Cookie_Pat = /(^|_)auth$/i;

export const Already_Marker_List = ["您今天已经签到", "今日已签到", "已经签到"];
export const Success_Marker_List = ["签到成功", "已签到"];
export const Login_Required_Marker_List = ["请先登录", "您需要登录", "登录后"];
export const Login_Success_Marker_List = ["欢迎您回来", "登录成功"];
export const Rate_Limit_Marker_List = ["too many requests", "访问过于频繁", "请求过于频繁"];
export const Risk_Control_Marker_List = ["风控"];
export const Cloudflare_Marker_List = ["__cfrlu", "cf-challenge", "cdn-cgi/challenge-platform", "cloudflare"];
export const Captcha_Marker_List = ["captcha", "验证码"];
export const Waf_Block_Marker_List = ["access denied", "request blocked", "waf"];
export const Challenge_Marker_List = ["cdn-cgi/challenge-platform", "cf-challenge", "__cf_chl", "just a moment", "checking your browser"];

export function Normalize_Domain(raw = "") {
  const text = String(raw ?? "").trim();
  if (!text) return "";
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    if (!parsed.hostname) return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

export function Join_Url(origin = "", target = "") {
  const base = String(origin ?? "").trim();
  const path = String(target ?? "").trim();
  if (!base) return path;
  if (/^https?:\/\//i.test(path)) return path;
  try {
    return new URL(path, base.endsWith("/") ? base : `${base}/`).toString();
  } catch {
    return `${base}/${path.replace(/^\/+/, "")}`;
  }
}
