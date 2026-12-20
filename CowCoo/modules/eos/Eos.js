import { Signin_In_Browser } from "./Browser.js";
import { Clock_Date_Key, Clock_Minute_Count, Clock_Parts, Clock_Stamp } from "./Clock.js";
import { Config_Paths, Load_Accounts, Load_Config, Resolve_Password } from "./Config.js";
import { Order_Domains, Probe_All } from "./Domain.js";
import { CookieJar } from "./Jar.js";
import { Checkin_On_Domain } from "./Signin.js";
import { Default_Domain_List } from "./Site.js";
import { EosStore } from "./Store.js";
import { InstanceLock } from "../gitnotice/InstanceLock.js";

const Eos_Runtime_Symbol = Symbol.for("Yz.CowCoo.MBT.Eos.Runtime.v1");
const Tick_Interval_Ms = 30000;
const Domain_Pause_Base_Ms = 300;
const Domain_Pause_Step_Ms = 200;
const Pause_Jitter_Ratio = 0.3;
const Catch_Up_Delay_Ms = 15000;
const Stop_Wait_Ms = 1000;
const Default_Account_Gap_Ms = 4000;
const Default_Max_Attempts_Per_Day = 3;
const Default_Retry_Gap_Minute = 30;
const Default_Max_Domain_Attempts = 4;
const Default_Timeout_Ms = 20000;
const Minute_Ms = 60000;
const Terminal_Status_Set = new Set(["success", "already"]);
const Abort_Code_Set = new Set(["E_Safepoint_Paused", "ABORT_ERR", "AbortError"]);
const Silent_Hades = { O: () => {}, D: () => {}, W: () => {}, E: () => {} };

const resolveHades = (ctx = {}) => (typeof ctx?.Hades?.E === "function" ? ctx.Hades : Silent_Hades);

const sleep = (ms = 0) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, Math.max(0, Number(ms) || 0));
    timer.unref?.();
  });

const Jittered_Ms = (baseMs = 0) => {
  const base = Math.max(0, Number(baseMs) || 0);
  if (!base) return 0;
  return Math.round(base * (1 + (Math.random() * 2 - 1) * Pause_Jitter_Ratio));
};

const Wait_Jitter_Ms = (config = {}, parts = {}) => {
  const span = Math.max(0, Number(config?.jitterMinute) || 0);
  if (!span) return 0;
  const key = String(`${parts.year || ""}${parts.month || ""}${parts.day || ""}`);
  let hash = 7;
  for (let index = 0; index < key.length; index += 1) hash = (hash * 31 + key.charCodeAt(index)) % 100003;
  return hash % (span + 1);
};

const Decode_Cookies = (text = "") => {
  const raw = String(text || "");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const Is_Abort = (error = null) => Abort_Code_Set.has(String(error?.code || error?.name || ""));

const Error_Of = (error = null) => (error instanceof Error ? error : new Error(String(error?.message || error || "未知错误")));

const Summarize = (outcome = {}) => ({
  username: String(outcome.username || ""),
  status: String(outcome.status || "failed"),
  success: outcome.success === true,
  already: outcome.already === true,
  message: String(outcome.message || ""),
  domain: String(outcome.domain || ""),
  errorType: String(outcome.errorType || ""),
  loginUsed: outcome.loginUsed === true,
  loginOk: outcome.loginOk === true,
  stats: outcome.stats && typeof outcome.stats === "object" ? outcome.stats : {},
  attempts: Number(outcome.attempts) || 1,
  antiCrawler: Array.isArray(outcome.antiCrawler) ? outcome.antiCrawler : [],
  durationMs: Number(outcome.durationMs) || 0
});

export function Eos(ctx = {}) {
  const { MiaoPluginMBT = null, Hermes = null, Morpheus = null, Cerberus = null, Moirai = null, Metis = null, DocHub = null } = ctx;
  const Hades = resolveHades(ctx);
  const argusOf = () => (typeof ctx.getArgus === "function" ? ctx.getArgus() : null) || ctx.Argus || null;

  const Diagnose_Advice = (opName, err, contextInfo = "") => {
    try {
      const diagnosis = DocHub?._diagnose?.(opName, err, contextInfo);
      const listed = Array.isArray(diagnosis?.suggestionList) ? diagnosis.suggestionList[0] : "";
      return String(listed || "").trim();
    } catch {
      return "";
    }
  };

  const state = {
    gen: 0,
    started: false,
    stopping: false,
    paths: null,
    config: null,
    accounts: [],
    store: null,
    controller: null,
    timer: null,
    catchUpTimer: null,
    lock: null,
    running: false,
    runPromise: null,
    stopPromise: null,
    domains: [],
    domainsAt: 0,
    browserWarned: false
  };

  const Timeout_Of = () => Math.max(5000, Number(state.config?.timeoutMs) || Default_Timeout_Ms);

  const Config_Domains = () => {
    const configured = Array.isArray(state.config?.domains) ? state.config.domains.filter((item) => typeof item === "string" && item.trim()) : [];
    return configured.length ? configured : Default_Domain_List;
  };

  const Store_Dir = () => String(MiaoPluginMBT?.Paths?.ComResPath || "") || String(state.paths?.dir || "");

  const Resolve_Paths = () =>
    Config_Paths({
      OpsPath: String(MiaoPluginMBT?.Paths?.OpsPath || ""),
      YzPath: String(MiaoPluginMBT?.Paths?.YzPath || ctx?.YzPath || "")
    });

  const Resolve_Domains = async (refreshMs = 300000) => {
    if (state.domains.length && Date.now() - state.domainsAt < refreshMs) return state.domains.slice();
    const rowsMap = await state.store.domainRows().catch(() => new Map());
    const domains = Order_Domains(Config_Domains(), Array.from(rowsMap.values()));
    state.domains = domains;
    state.domainsAt = Date.now();
    return domains.slice();
  };

  const Mark_Domain = async (origin = "", ok = false, outcome = {}) => {
    await state.store
      .recordDomain({
        domain: origin,
        ok: ok === true,
        latencyMs: Number(outcome.durationMs) || 0,
        error: ok === true ? "" : String(outcome.errorType || outcome.message || "站点不可用")
      })
      .catch(() => false);
    state.domainsAt = 0;
  };

  const Save_Account = async (username = "", outcome = {}, jar = null) => {
    const name = String(username || "");
    if (!name) return false;
    const current = (await state.store.accountState([name]).catch(() => new Map())).get(name) || {};
    const cookies = jar ? JSON.stringify(jar.toJSON()) : "";
    const patch = { cookieJson: cookies || String(current.cookieJson || "") };
    if (outcome.loginUsed === true && outcome.loginOk === true) patch.lastLoginAt = Clock_Stamp();
    if (outcome.success === true) {
      patch.lastSigninAt = Clock_Stamp();
      patch.signCount = (Number(current.signCount) || 0) + 1;
      patch.healthStatus = "healthy";
      patch.lastError = "";
    } else {
      patch.failCount = (Number(current.failCount) || 0) + 1;
      patch.healthStatus = String(outcome.errorType || "") === "login_failed" ? "login_failed" : "unreachable";
      patch.lastError = String(outcome.message || "");
    }
    return await state.store.saveAccountState(name, patch).catch(() => false);
  };

  const Try_Browser = async (origin = "", username = "", password = "", jar = null, signal = null) => {
    const captured = await Signin_In_Browser({ Morpheus, Hades, domain: origin, username, password, timeoutMs: Timeout_Of(), signal }).catch(() => null);
    if (!captured) {
      if (state.browserWarned !== true) {
        state.browserWarned = true;
        Hades.W("司机社站点的浏览器回退用不了，本轮只走接口通道");
      }
      return null;
    }
    if (jar && captured.cookies && typeof captured.cookies === "object") jar.load(captured.cookies);
    const argus = argusOf();
    if (argus && typeof argus.Adopt_Cookies === "function" && captured.cookies && typeof captured.cookies === "object") {
      await argus.Adopt_Cookies(origin, captured.cookies, captured.userAgent || "").catch(() => false);
    }
    return captured;
  };

  const Checkin_Account = async (account = {}, dateKey = "") => {
    const username = String(account.username || "");
    const password = Resolve_Password(account);
    if (!password) {
      const missing = { username, status: "failed", success: false, already: false, message: "账号没有可用的密码", errorType: "no_password", domain: "", stats: {}, durationMs: 0 };
      await Save_Account(username, missing, null);
      await state.store
        .recordSignin({ username, signDate: dateKey, status: "failed", message: missing.message, domain: "" })
        .catch(() => false);
      return Summarize(missing);
    }
    const stored = (await state.store.accountState([username]).catch(() => new Map())).get(username) || null;
    const jar = CookieJar(Decode_Cookies(stored?.cookieJson));
    const domains = await Resolve_Domains();
    const attemptLimit = Math.max(1, Math.min(Number(state.config?.maxDomainAttempts) || Default_Max_Domain_Attempts, domains.length || 1));
    const signal = state.controller?.signal || null;
    let outcome = null;
    for (let index = 0; index < attemptLimit; index += 1) {
      if (signal?.aborted) break;
      const origin = domains[index];
      if (!origin) break;
      const argus = argusOf();
      const userAgent = argus?.Access_Fides?.(origin)?.userAgent || "";
      const result = await Checkin_On_Domain({ Hermes, jar, origin, username, password, timeoutMs: Timeout_Of(), signal, userAgent, argus, Morpheus, Hades });
      if (result.success === true) {
        outcome = result;
        await Mark_Domain(origin, true, result);
        break;
      }
      if (result.errorType === "anti_crawler" && state.config?.browserFallback !== false) {
        const captured = await Try_Browser(origin, username, password, jar, signal);
        if (captured?.outcome?.success === true) {
          outcome = captured.outcome;
          await Mark_Domain(origin, true, captured.outcome);
          break;
        }
      }
      await Mark_Domain(origin, false, result);
      outcome = result;
      if (result.errorType === "login_failed" || result.errorType === "parse_failed") break;
      if (index < attemptLimit - 1) await sleep(Jittered_Ms(Domain_Pause_Base_Ms + index * Domain_Pause_Step_Ms));
    }
    const finalOutcome =
      outcome ||
      { username, status: "failed", success: false, already: false, message: "所有域名都没能签到", errorType: "all_domains_failed", domain: "", stats: {}, durationMs: 0 };
    if (finalOutcome.success !== true && String(finalOutcome.errorType || "") === "all_domains_failed") Hades.W("司机社签到所有域名都没能到达");
    await Save_Account(username, finalOutcome, jar);
    const stats = finalOutcome.stats && typeof finalOutcome.stats === "object" ? finalOutcome.stats : {};
    await state.store
      .recordSignin({
        username,
        signDate: dateKey,
        status: finalOutcome.success === true ? String(finalOutcome.status || "success") : "failed",
        domain: String(finalOutcome.domain || ""),
        message: String(finalOutcome.message || ""),
        rank: stats.rank,
        level: stats.level,
        continuousDays: stats.continuousDays,
        totalDays: stats.totalDays,
        reward: stats.reward,
        totalPoints: stats.totalPoints,
        todayCount: stats.todayCount,
        attempts: Number(finalOutcome.attempts) || 1,
        antiCrawler: Array.isArray(finalOutcome.antiCrawler) ? finalOutcome.antiCrawler : [],
        durationMs: Number(finalOutcome.durationMs) || 0,
        signedAt: finalOutcome.success === true ? Clock_Stamp() : ""
      })
      .catch(() => false);
    return Summarize(finalOutcome);
  };

  const Run_Checkin = async (trigger = "tick") => {
    if (state.running || state.started !== true) return null;
    state.running = true;
    const startedMs = Date.now();
    const runId = `eos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const lock = InstanceLock({ lockFile: String(state.paths?.lockFile || "") });
    let holder = false;
    const run = (async () => {
      try {
        const acquired = await lock.Acquire();
        state.lock = lock;
        if (acquired?.ok !== true) return null;
        holder = true;
        const dateKey = Clock_Date_Key();
        const accounts = state.accounts.slice();
        if (!accounts.length) return null;
        await state.store.createRun({ runId, triggerType: trigger, totalAccounts: accounts.length, startedAt: Clock_Stamp() }).catch(() => false);
        const results = [];
        let success = 0;
        let already = 0;
        let failed = 0;
        for (let index = 0; index < accounts.length; index += 1) {
          if (state.controller?.signal?.aborted) break;
          const result = await Checkin_Account(accounts[index], dateKey);
          results.push(result);
          if (result.status === "success") success += 1;
          else if (result.status === "already") already += 1;
          else failed += 1;
          if (index < accounts.length - 1) await sleep(Jittered_Ms(Number(state.config?.accountGapMs) || Default_Account_Gap_Ms));
        }
        const durationMs = Date.now() - startedMs;
        const status = failed === 0 ? "success" : success + already > 0 ? "partial" : "failed";
        await state.store
          .finishRun(runId, { status, successCount: success, alreadyCount: already, failedCount: failed, durationMs, results, finishedAt: Clock_Stamp() })
          .catch(() => false);
        if (success + already === 0 && failed > 0) Hades.W("司机社签到本轮全部失败，稍后再试");
        return { runId, status, success, already, failed, durationMs };
      } catch (error) {
        if (Is_Abort(error)) return null;
        const failure = Error_Of(error);
        await state.store.finishRun(runId, { status: "failed", error: String(failure.message || ""), finishedAt: Clock_Stamp() }).catch(() => false);
        const advice = Diagnose_Advice("司机社签到", failure, "定时签到批次");
        Hades.E(`司机社签到批次失败${advice ? `，可尝试 ${advice}` : ""}:`, failure);
        return null;
      } finally {
        if (holder) {
          await lock.Release().catch(() => false);
          state.lock = null;
        }
        state.running = false;
      }
    })();
    state.runPromise = run;
    return run;
  };

  const Queue_Checkin = async (trigger = "tick") => {
    if (state.running) return null;
    const cerberus = typeof Cerberus?.getInstance === "function" ? Cerberus.getInstance() : null;
    const schedule = typeof cerberus?.schedule === "function" ? cerberus.schedule.bind(cerberus) : null;
    if (!schedule) return await Run_Checkin(trigger);
    try {
      return await schedule({ channel: "periodic_bg", priority: "P3", kind: "eos_signin", orderingKey: "eos:signin" }, () => Run_Checkin(trigger));
    } catch (error) {
      if (Is_Abort(error)) return null;
      Hades.E("司机社签到批次调度失败:", Error_Of(error));
      return null;
    }
  };

  const Should_Run = async () => {
    const config = state.config || {};
    if (config.enabled === false) return false;
    if (state.running || !state.accounts.length) return false;
    const parts = Clock_Parts();
    const dueMinute = (Number(config.signHour) || 0) * 60 + (Number(config.signMinute) || 0) + Wait_Jitter_Ms(config, parts);
    if (Clock_Minute_Count() < dueMinute) return false;
    const dateKey = Clock_Date_Key();
    const records = await state.store.recordsForDate(dateKey).catch(() => new Map());
    if (state.accounts.every((account) => Terminal_Status_Set.has(String(records.get(account.username)?.status || "")))) return false;
    const runs = await state.store.runsToday(dateKey).catch(() => ({ count: 0, lastStartedAt: 0 }));
    if (Number(runs.count) >= (Number(config.maxAttemptsPerDay) || Default_Max_Attempts_Per_Day)) return false;
    const gapMs = (Number(config.retryGapMinute) || Default_Retry_Gap_Minute) * Minute_Ms;
    if (runs.lastStartedAt && Date.now() - Number(runs.lastStartedAt) < gapMs) return false;
    return true;
  };

  const Tick = async () => {
    if (state.started !== true || state.stopping === true) return false;
    const shouldRun = await Should_Run().catch(() => false);
    if (!shouldRun) return false;
    await Queue_Checkin("scheduled");
    return true;
  };

  const Unmount_Timer = () => {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    if (state.catchUpTimer) {
      clearTimeout(state.catchUpTimer);
      state.catchUpTimer = null;
    }
  };

  const Mount_Timer = () => {
    Unmount_Timer();
    state.timer = setInterval(() => {
      void Tick().catch(() => false);
    }, Tick_Interval_Ms);
    state.timer.unref?.();
  };

  const Schedule_Catch_Up = () => {
    if (state.catchUpTimer) clearTimeout(state.catchUpTimer);
    state.catchUpTimer = setTimeout(() => {
      state.catchUpTimer = null;
      void Tick().catch(() => false);
    }, Catch_Up_Delay_Ms);
    state.catchUpTimer.unref?.();
  };

  const Start = async () => {
    if (state.started === true || state.stopping === true) return EosSource;
    const existing = globalThis[Eos_Runtime_Symbol];
    if (existing && existing !== EosSource) {
      try {
        await existing.stop?.();
      } catch {
        void 0;
      }
    }
    state.paths = Resolve_Paths();
    const store = EosStore({ dir: Store_Dir(), Hades, Metis, DocHub });
    state.store = store;
    await store.open();
    await store.ensureTables();
    state.config = await Load_Config(state.paths, Hades);
    state.accounts = await Load_Accounts(state.paths, Hades);
    state.gen = Number(Moirai?.currentGen) || 0;
    state.controller = new AbortController();
    state.started = true;
    state.browserWarned = false;
    Mount_Timer();
    globalThis[Eos_Runtime_Symbol] = EosSource;
    Schedule_Catch_Up();
    return EosSource;
  };

  const Stop = async () => {
    if (state.started !== true) return false;
    if (state.stopPromise) return state.stopPromise;
    state.stopping = true;
    state.stopPromise = (async () => {
      state.started = false;
      Unmount_Timer();
      try {
        state.controller?.abort("Eos_Stop");
      } catch {
        void 0;
      }
      const pending = state.runPromise;
      if (pending) await Promise.race([pending.catch(() => false), sleep(Stop_Wait_Ms)]);
      if (globalThis[Eos_Runtime_Symbol] === EosSource) delete globalThis[Eos_Runtime_Symbol];
      await state.lock?.Release?.().catch(() => false);
      state.lock = null;
      await state.store?.close?.().catch(() => false);
      state.store = null;
      state.domains = [];
      state.domainsAt = 0;
      state.stopping = false;
      state.stopPromise = null;
      return true;
    })();
    return state.stopPromise;
  };

  const Checkin = async (trigger = "manual") => await Queue_Checkin(trigger);

  const Refresh_Domains = async () => {
    const configured = Config_Domains();
    const results = await Probe_All({ Hermes, domains: configured, timeoutMs: Timeout_Of(), signal: state.controller?.signal || null }).catch(() => []);
    for (const item of results || []) {
      await state.store.recordDomain({ domain: item.domain, ok: item.ok === true, latencyMs: Number(item.latencyMs) || 0, error: String(item.error || "") }).catch(() => false);
    }
    state.domainsAt = 0;
    return results;
  };

  const Status = async () => {
    const dateKey = Clock_Date_Key();
    const store = state.store;
    if (!store) {
      return { started: false, running: false, mode: "none", accounts: state.accounts.length, domains: [], today: null, runs: { count: 0, lastStartedAt: 0 }, records: [] };
    }
    const records = await store.recordsForDate(dateKey).catch(() => new Map());
    const overview = await store.overview(dateKey).catch(() => null);
    const runs = await store.runsToday(dateKey).catch(() => ({ count: 0, lastStartedAt: 0 }));
    return {
      started: state.started === true,
      running: state.running === true,
      mode: String(store.mode || "none"),
      accounts: state.accounts.length,
      domains: await Resolve_Domains().catch(() => []),
      today: overview,
      runs,
      records: Array.from(records.values())
    };
  };

  const EosSource = { Start, Stop, terminate: Stop, dispose: Stop, stop: Stop, Checkin, Refresh_Domains, Status, gen: () => state.gen };

  return EosSource;
}

export default { Eos };
