import { Login } from "./Auth.js";
import { Classify_Signin, Detect_Anti_Crawler, Extract_Sign_Href, Is_Login_Href, Parse_Stats } from "./Parser.js";
import { Http_Session } from "./Session.js";
import { Join_Url, Sign_Page_Path } from "./Site.js";

export async function Checkin_On_Domain(options = {}) {
  const { Hermes = null, jar = null, origin = "", username = "", password = "", timeoutMs = 20000, signal = null } = options;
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
  const session = Http_Session({ Hermes, jar, timeoutMs, signal });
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
    let page = await session.get(Join_Url(origin, Sign_Page_Path));
    if (!page.ok) return Fail("domain_error", "无法访问签到页");
    outcome.httpStatus = page.status;
    let anti = Detect_Anti_Crawler(page.status, page.text, page.headers);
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
      const login = await Login({ session, jar, origin, username, password });
      outcome.loginOk = login.ok;
      if (!login.ok) return login.transient ? Fail("domain_error", login.message) : Fail("login_failed", login.message);
      page = await session.get(Join_Url(origin, Sign_Page_Path));
      if (!page.ok) return Fail("domain_error", "无法访问签到页");
      outcome.httpStatus = page.status;
      anti = Detect_Anti_Crawler(page.status, page.text, page.headers);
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
    const sign = await session.get(Join_Url(origin, href));
    if (!sign.ok) {
      const signAnti = Detect_Anti_Crawler(sign.status, sign.text, sign.headers);
      outcome.antiCrawler = signAnti.signals;
      return signAnti.blocked ? Fail("anti_crawler", "签到请求被站点拦截") : Fail("domain_error", "签到请求失败");
    }
    outcome.httpStatus = sign.status;
    const signAnti = Detect_Anti_Crawler(sign.status, sign.text, sign.headers);
    if (signAnti.blocked) {
      outcome.antiCrawler = signAnti.signals;
      return Fail("anti_crawler", "签到请求被站点拦截");
    }
    const follow = await session.get(Join_Url(origin, Sign_Page_Path));
    const followText = follow.ok ? follow.text : sign.text;
    const stats = Parse_Stats(followText);
    const kind = Classify_Signin(sign.text + "\n" + followText, stats);
    if (kind === "already") return Done("already", stats, "今日已经签到");
    if (kind === "success") return Done("success", stats, "签到成功");
    if (kind === "login_required") return outcome.loginUsed ? Fail("domain_error", "登录之后签到页仍然要求登录") : Fail("login_failed", "签到页要求登录");
    return Fail("parse_failed", "签到结果无法识别");
  } finally {
    session.close();
    outcome.durationMs = Date.now() - startedMs;
  }
}
