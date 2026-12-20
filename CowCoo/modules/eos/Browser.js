import { Build_Login_Body } from "./Auth.js";
import { Classify_Signin, Detect_Anti_Crawler, Extract_Formhash, Extract_Sign_Href, Has_Challenge_Marker, Is_Login_Href, Is_Login_Success, Parse_Stats } from "./Parser.js";
import { Auth_Cookie_Pat, Join_Url, Login_Action_Path, Sign_Page_Path } from "./Site.js";

const Poll_Interval_Ms = 250;
const Min_Settle_Ms = 1000;

const Sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

const Wait_Settle = async (page = null, timeoutMs = 20000, signal = null) => {
  const deadline = Date.now() + Math.max(Min_Settle_Ms, Number(timeoutMs) || 20000);
  while (Date.now() < deadline) {
    if (signal?.aborted) return;
    let ready = "";
    try {
      ready = String(await page.evaluate(() => document.readyState));
    } catch {
      ready = "";
    }
    let html = "";
    try {
      html = String(await page.content());
    } catch {
      html = "";
    }
    if (ready === "complete" && html && !Has_Challenge_Marker(html)) return;
    await Sleep(Poll_Interval_Ms);
  }
};

const Post_Login = async (page = null, url = "", body = "") =>
  await page.evaluate(
    (payload) =>
      new Promise((resolve) => {
        const request = new XMLHttpRequest();
        request.open("POST", payload.url, true);
        request.setRequestHeader("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
        request.setRequestHeader("X-Requested-With", "XMLHttpRequest");
        request.withCredentials = true;
        request.onload = () => resolve(String(request.responseText || ""));
        request.onerror = () => resolve("");
        request.send(payload.body);
      }),
    { url, body }
  );

const Read_Cookies = async (page = null) => {
  const map = {};
  let list = [];
  try {
    list = await page.cookies();
  } catch {
    list = [];
  }
  for (const item of list || []) {
    if (!item?.name) continue;
    map[item.name] = String(item.value ?? "");
  }
  return map;
};

const Has_Auth_Cookie = (cookies = {}) => {
  for (const name of Object.keys(cookies || {})) {
    if (Auth_Cookie_Pat.test(name) && cookies[name]) return true;
  }
  return false;
};

const Apply_Kind = (outcome = null, kind = "failed", stats = null) => {
  if (kind === "already" || kind === "success") {
    outcome.status = kind;
    outcome.success = true;
    outcome.already = kind === "already";
    outcome.stats = stats || {};
    outcome.message = kind === "already" ? "今日已经签到" : "签到成功";
    outcome.errorType = "";
    return outcome;
  }
  outcome.status = "failed";
  outcome.success = false;
  outcome.already = false;
  outcome.stats = stats || {};
  outcome.message = kind === "login_required" ? "签到页要求登录" : "签到结果无法识别";
  outcome.errorType = kind === "login_required" ? "login_failed" : "parse_failed";
  return outcome;
};

const Run_Flow = async (page = null, options = {}) => {
  const { signUrl = "", loginUrl = "", origin = "", username = "", password = "", timeoutMs = 20000, signal = null } = options;
  const startedMs = Date.now();
  const outcome = {
    username,
    domain: origin,
    status: "failed",
    success: false,
    already: false,
    message: "",
    errorType: "",
    httpStatus: 200,
    stats: {},
    attempts: 1,
    antiCrawler: [],
    loginUsed: false,
    loginOk: false,
    durationMs: 0
  };
  const Finish = () => {
    outcome.durationMs = Date.now() - startedMs;
    return outcome;
  };
  if (typeof page?.setDefaultNavigationTimeout === "function") page.setDefaultNavigationTimeout(Math.max(Min_Settle_Ms, Number(timeoutMs) || 20000));
  const Open = async (url = "") => {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await Wait_Settle(page, timeoutMs, signal);
    return String(await page.content());
  };
  try {
    let html = await Open(signUrl);
    if (Has_Challenge_Marker(html)) html = await Open(signUrl);
    let href = Extract_Sign_Href(html);
    let cookies = await Read_Cookies(page);
    let needLogin = Is_Login_Href(href) || !Has_Auth_Cookie(cookies);
    if (!needLogin && !href) {
      const probe = Parse_Stats(html);
      if (Classify_Signin(html, probe) === "login_required") needLogin = true;
    }
    if (needLogin) {
      const formhash = Extract_Formhash(html);
      if (!formhash) {
        outcome.message = "浏览器登录缺少 formhash";
        outcome.errorType = "domain_error";
        return { outcome: Finish(), cookies };
      }
      outcome.loginUsed = true;
      const text = await Post_Login(page, loginUrl, Build_Login_Body(formhash, username, password));
      cookies = await Read_Cookies(page);
      outcome.loginOk = Is_Login_Success(String(text || "")) || Has_Auth_Cookie(cookies);
      if (!outcome.loginOk) {
        outcome.message = "浏览器登录失败";
        outcome.errorType = "login_failed";
        return { outcome: Finish(), cookies };
      }
      html = await Open(signUrl);
      href = Extract_Sign_Href(html);
    }
    if (!href) {
      const stats = Parse_Stats(html);
      Apply_Kind(outcome, Classify_Signin(html, stats), stats);
      if (outcome.status === "failed" && (Has_Challenge_Marker(html) || Detect_Anti_Crawler(200, html).blocked)) {
        outcome.errorType = "anti_crawler";
        outcome.antiCrawler = Detect_Anti_Crawler(200, html).signals;
      }
      return { outcome: Finish(), cookies: await Read_Cookies(page) };
    }
    const signHtml = await Open(Join_Url(origin, href));
    const followHtml = await Open(signUrl);
    const stats = Parse_Stats(followHtml);
    Apply_Kind(outcome, Classify_Signin(signHtml + "\n" + followHtml, stats), stats);
    if (outcome.status === "failed" && (Has_Challenge_Marker(signHtml) || Detect_Anti_Crawler(200, signHtml).blocked)) {
      outcome.errorType = "anti_crawler";
      outcome.antiCrawler = Detect_Anti_Crawler(200, signHtml).signals;
    }
    return { outcome: Finish(), cookies: await Read_Cookies(page) };
  } catch (error) {
    outcome.message = String(error?.message || "浏览器签到失败");
    outcome.errorType = "browser_failed";
    return { outcome: Finish(), cookies: {} };
  }
};

export async function Signin_In_Browser(options = {}) {
  const { Morpheus = null, Hades = null, domain = "", username = "", password = "", timeoutMs = 20000, signal = null } = options;
  if (typeof Morpheus?.withPage !== "function") return null;
  const origin = domain;
  const signUrl = Join_Url(origin, Sign_Page_Path);
  const loginUrl = Join_Url(origin, Login_Action_Path);
  const captured = await Morpheus.withPage(
    async (page) => {
      const result = await Run_Flow(page, { signUrl, loginUrl, origin, username, password, timeoutMs, signal });
      let userAgent = "";
      try {
        userAgent = String((await page.evaluate(() => navigator.userAgent)) || "").trim();
      } catch {
        userAgent = "";
      }
      return { ...result, userAgent };
    },
    Hades,
    { kind: "eos_signin", priority: "P3", signal }
  );
  return captured || null;
}

export default { Signin_In_Browser };
