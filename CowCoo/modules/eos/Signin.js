import { Login } from "./Auth.js";
import { Classify_Signin, Detect_Anti_Crawler, Extract_Sign_Href, Is_Login_Href, Parse_Stats } from "./Parser.js";
import { HTTP_Fides } from "./Fides.js";
import { Join_Url, Sign_Page_Path } from "./Site.js";

export async function Checkin_On_Domain(options = {}) {
  const { Hermes = null, jar = null, origin = "", username = "", password = "", timeoutMs = 20000, signal = null, userAgent = "", argus = null, Morpheus = null, Hades = null } = options;
  const startedMs = Date.now();
  const outcome = {
    username,
    domain: origin,
    status: "failed",
    success: false,
    already: false,
    message: "",
    errorType: "",
    httpStatus: 0,
    stats: {},
    attempts: 1,
    antiCrawler: [],
    loginUsed: false,
    loginOk: false,
    durationMs: 0
  };
  let activeUserAgent = userAgent || "";
  const fides = HTTP_Fides({ Hermes, jar, timeoutMs, signal, getUserAgent: () => activeUserAgent });
  const Try_Clearance = async (targetUrl = "") => {
    if (!targetUrl || !argus || typeof argus.Ensure_Clearance !== "function" || typeof Morpheus?.withPage !== "function") return false;
    argus.Note_Challenge?.(targetUrl, "eos_signin");
    const solved = await argus.Ensure_Clearance({ url: targetUrl, Hermes, Morpheus, Hades, signal, priority: "P3", kind: "eos_signin" });
    if (!solved?.ok) return false;
    if (solved.userAgent) activeUserAgent = solved.userAgent;
    if (jar && typeof jar.setCookies === "function") {
      for (const cookie of Array.isArray(solved.cookies) ? solved.cookies : []) {
        if (!cookie?.name) continue;
        jar.setCookies(origin, `${cookie.name}=${cookie.value ?? ""}; Path=/`);
      }
    }
    return true;
  };
  const Fail = (errorType, message) => {
    outcome.errorType = errorType;
    outcome.message = message;
    return outcome;
  };
  const Done = (kind, stats, message) => {
    outcome.status = kind === "already" ? "already" : "success";
    outcome.success = true;
    outcome.already = kind === "already";
    outcome.stats = stats || {};
    outcome.message = message;
    return outcome;
  };
  try {
    let page = await fides.get(Join_Url(origin, Sign_Page_Path));
    if (!page.ok) return Fail("domain_error", "无法访问签到页");
    outcome.httpStatus = page.status;
    let anti = Detect_Anti_Crawler(page.status, page.text, page.headers);
    if (anti.blocked && (await Try_Clearance(Join_Url(origin, Sign_Page_Path)))) {
      page = await fides.get(Join_Url(origin, Sign_Page_Path));
      if (!page.ok) return Fail("domain_error", "无法访问签到页");
      outcome.httpStatus = page.status;
      anti = Detect_Anti_Crawler(page.status, page.text, page.headers);
    }
    if (anti.blocked) {
      outcome.antiCrawler = anti.signals;
      return Fail("anti_crawler", "签到页被站点拦截");
    }
    let href = Extract_Sign_Href(page.text);
    let needLogin = !jar?.hasAuth?.() || Is_Login_Href(href);
    if (!needLogin && !href) {
      const probe = Parse_Stats(page.text);
      if (Classify_Signin(page.text, probe) === "login_required") needLogin = true;
    }
    if (needLogin) {
      outcome.loginUsed = true;
      const login = await Login({ fides, jar, origin, username, password });
      outcome.loginOk = login.ok;
      if (!login.ok) return login.transient ? Fail("domain_error", login.message) : Fail("login_failed", login.message);
      page = await fides.get(Join_Url(origin, Sign_Page_Path));
      if (!page.ok) return Fail("domain_error", "无法访问签到页");
      outcome.httpStatus = page.status;
      anti = Detect_Anti_Crawler(page.status, page.text, page.headers);
      if (anti.blocked && (await Try_Clearance(Join_Url(origin, Sign_Page_Path)))) {
        page = await fides.get(Join_Url(origin, Sign_Page_Path));
        if (!page.ok) return Fail("domain_error", "无法访问签到页");
        outcome.httpStatus = page.status;
        anti = Detect_Anti_Crawler(page.status, page.text, page.headers);
      }
      if (anti.blocked) {
        outcome.antiCrawler = anti.signals;
        return Fail("anti_crawler", "签到页被站点拦截");
      }
      href = Extract_Sign_Href(page.text);
    }
    if (!href) {
      const stats = Parse_Stats(page.text);
      const kind = Classify_Signin(page.text, stats);
      if (kind === "already") return Done("already", stats, "今日已经签到");
      if (kind === "success") return Done("success", stats, "签到成功");
      if (kind === "login_required") return outcome.loginUsed ? Fail("domain_error", "登录之后签到页仍然要求登录") : Fail("login_failed", "签到页要求登录");
      return Fail("parse_failed", "没有找到签到链接");
    }
    if (Is_Login_Href(href)) return outcome.loginUsed ? Fail("domain_error", "签到链接仍然指向登录页") : Fail("login_failed", "签到链接指向登录页");
    const signUrl = Join_Url(origin, href);
    let sign = await fides.get(signUrl);
    let signAnti = Detect_Anti_Crawler(sign.status, sign.text, sign.headers);
    if (signAnti.blocked && (await Try_Clearance(signUrl))) {
      sign = await fides.get(signUrl);
      signAnti = Detect_Anti_Crawler(sign.status, sign.text, sign.headers);
    }
    if (!sign.ok) {
      outcome.antiCrawler = signAnti.signals;
      return signAnti.blocked ? Fail("anti_crawler", "签到请求被站点拦截") : Fail("domain_error", "签到请求失败");
    }
    outcome.httpStatus = sign.status;
    if (signAnti.blocked) {
      outcome.antiCrawler = signAnti.signals;
      return Fail("anti_crawler", "签到请求被站点拦截");
    }
    const follow = await fides.get(Join_Url(origin, Sign_Page_Path));
    const followText = follow.ok ? follow.text : sign.text;
    const stats = Parse_Stats(followText);
    const kind = Classify_Signin(sign.text + "\n" + followText, stats);
    if (kind === "already") return Done("already", stats, "今日已经签到");
    if (kind === "success") return Done("success", stats, "签到成功");
    if (kind === "login_required") return outcome.loginUsed ? Fail("domain_error", "登录之后签到页仍然要求登录") : Fail("login_failed", "签到页要求登录");
    return Fail("parse_failed", "签到结果无法识别");
  } finally {
    fides.close();
    outcome.durationMs = Date.now() - startedMs;
  }
}
