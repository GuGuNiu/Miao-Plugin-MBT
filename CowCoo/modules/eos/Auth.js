import { createHash } from "node:crypto";
import { Detect_Anti_Crawler, Extract_Formhash, Is_Login_Success } from "./Parser.js";
import { Auth_Cookie_Pat, Join_Url, Login_Action_Path, Space_Page_Path } from "./Site.js";

const Login_Cookie_Ttl = "2592000";

export function Md5_Hex(text = "") {
  return createHash("md5").update(String(text ?? ""), "utf8").digest("hex");
}

export function Build_Login_Body(formhash = "", username = "", password = "") {
  const body = new URLSearchParams();
  body.set("formhash", String(formhash ?? ""));
  body.set("username", String(username ?? ""));
  body.set("password", Md5_Hex(password));
  body.set("questionid", "0");
  body.set("answer", "");
  body.set("cookietime", Login_Cookie_Ttl);
  return body.toString();
}

const Auth_Value = (jar = null) => {
  const source = typeof jar?.toJSON === "function" ? jar.toJSON() : {};
  for (const name of Object.keys(source)) {
    if (!Auth_Cookie_Pat.test(name)) continue;
    if (source[name]) return String(source[name]);
  }
  return "";
};

export async function Login(options = {}) {
  const { session = null, jar = null, origin = "", username = "", password = "" } = options;
  const result = { ok: false, transient: false, message: "" };
  if (!session) {
    result.message = "请求会话不可用";
    result.transient = true;
    return result;
  }
  const space = await session.get(Join_Url(origin, Space_Page_Path));
  if (!space.ok) {
    result.message = "打开登录页失败";
    result.transient = true;
    return result;
  }
  const formhash = Extract_Formhash(space.text);
  if (!formhash) {
    result.message = "缺少 formhash";
    result.transient = true;
    return result;
  }
  const previousAuth = Auth_Value(jar);
  const response = await session.post(Join_Url(origin, Login_Action_Path), Build_Login_Body(formhash, username, password), {
    Referer: origin + "/",
    Origin: origin,
    "X-Requested-With": "XMLHttpRequest"
  });
  if (!response.ok) {
    result.message = "登录请求失败";
    result.transient = true;
    return result;
  }
  if (Is_Login_Success(response.text)) {
    result.ok = true;
    result.message = "登录成功";
    return result;
  }
  const currentAuth = Auth_Value(jar);
  if (currentAuth && currentAuth !== previousAuth) {
    result.ok = true;
    result.message = "登录成功";
    return result;
  }
  const anti = Detect_Anti_Crawler(response.status, response.text, response.headers);
  if (anti.blocked) {
    result.message = "登录被站点拦截";
    result.transient = true;
    return result;
  }
  result.message = "登录失败，账号或密码不正确";
  return result;
}
