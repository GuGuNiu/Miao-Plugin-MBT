import path from "node:path";
import { Feed, Quote_Name_Map } from "./Feed.js";
import { Parse_Args, Plutus_Rule_List, Coin_Quote_Match, Normalize_Symbol } from "./Rule.js";
import { Paint_Heat, Heat_Stage_Inset_Total } from "./Heat.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Is_Group_Manager } from "../infra/Primitives.js";

const Disclaimer_Text = "数字资产波动很大，数据仅供参考，不构成投资建议";
const Chart_Size_Default = 760;
const Help_Size_Default = 920;
const Default_Top_N = 60;
const Default_Refresh_Ms = 120000;
const Default_Cmd_Cooldown_S = 15;
const Default_Watch_Cooldown_S = 5;
const Default_Watch_Cap = 30;
const Default_Watch_Add_Per_Call = 10;
const Default_Push_Group_Max = 40;
const Default_Push_Tick_Ms = 60000;
const Default_Push_Times = ["10:00", "17:00"];
const Default_Push_Jitter_Max_Ms = 5 * 60 * 1000;
const Metis_Refresh_TTL_Ms = 20000;
const Metis_Watch_TTL_Ms = 15000;
const Backpressure_Delay_Ms = 800;
const Delayed_Latency_Ms = 4000;
const Purge_Check_Interval_Ms = 30 * 60 * 1000;
const Push_Fail_Log_Interval_Ms = 600000;
const Max_Row_Count = 120;

const Cooldown_Store = new Map();
const Push_Fail_Log_Store = new Map();

const Cooldown_Key = (e, scope) => scope + ":" + String(e?.group_id ?? "private") + ":" + String(e?.user_id ?? "private");

const Cooldown_Check = (key, seconds) => {
  const expireAt = Cooldown_Store.get(key) ?? 0;
  const now = Date.now();
  if (expireAt > now) return Math.ceil((expireAt - now) / 1000);
  if (seconds > 0) Cooldown_Store.set(key, now + seconds * 1000);
  return 0;
};

const As_Number = (value, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const As_String = (value, fallback = "") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

const Push_Fail_Log_Allowed = (key, reason = "") => {
  const cacheKey = String(key ?? "") + "|" + String(reason ?? "");
  const now = Date.now();
  if (now - As_Number(Push_Fail_Log_Store.get(cacheKey), 0) < Push_Fail_Log_Interval_Ms) return false;
  Push_Fail_Log_Store.set(cacheKey, now);
  return true;
};

const Format_Price = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "--";
  if (numeric >= 1000) return numeric.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (numeric >= 1) return numeric.toFixed(4);
  if (numeric >= 0.0001) return numeric.toFixed(6);
  return numeric.toPrecision(4);
};

const Format_Compact = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "--";
  if (numeric >= 1e12) return (numeric / 1e12).toFixed(2) + "万亿";
  if (numeric >= 1e8) return (numeric / 1e8).toFixed(2) + "亿";
  if (numeric >= 1e4) return (numeric / 1e4).toFixed(2) + "万";
  return numeric.toFixed(2);
};

const Format_Clock = (epochMs) => {
  const numeric = Number(epochMs);
  if (!Number.isFinite(numeric) || numeric <= 0) return "--:--:--";
  const date = new Date(numeric);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return hh + ":" + mm + ":" + ss;
};

const Ratio_Of = (part = 0, total = 0) => {
  const divisor = Number(total);
  if (!Number.isFinite(divisor) || divisor <= 0) return 0;
  const numeric = Number(part);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.round((numeric / divisor) * 1000) / 10;
};

const Phase_Of = (state = "ok") => {
  if (state === "ok") return { phaseClass: "live", phaseText: "实时行情" };
  if (state === "delayed") return { phaseClass: "warn", phaseText: "降级展示" };
  if (state === "loading") return { phaseClass: "wait", phaseText: "加载中" };
  return { phaseClass: "error", phaseText: "异常状态" };
};

const Heat_Items_Of = (quoteList = []) => {
  const rawList = quoteList.map((quote) => {
    const cap = As_Number(quote.marketCap, 0);
    const amount = As_Number(quote.amount, 0);
    return {
      label: quote.symbol,
      name: quote.name || Quote_Name_Map[quote.symbol] || quote.symbol,
      value: cap > 0 ? cap : amount,
      by: cap > 0 ? "cap" : amount > 0 ? "amount" : "none",
      pct: As_Number(quote.pct, 0)
    };
  });
  const sizeByLabel = rawList.some((item) => item.by === "cap") ? "总市值" : rawList.some((item) => item.by === "amount") ? "24h 成交额" : "等权";
  const itemList = rawList.map((item) => ({ label: item.label, name: item.name, pct: item.pct, value: item.value > 0 ? item.value : 1 }));
  return { itemList, sizeByLabel };
};

const Beijing_Day = (epochMs = Date.now()) => {
  const shifted = new Date(As_Number(epochMs, Date.now()) + 8 * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
};

const Beijing_Clock_Minutes = (epochMs = Date.now()) => {
  const shifted = new Date(As_Number(epochMs, Date.now()) + 8 * 3600 * 1000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
};

const Clock_Text_To_Minutes = (text, fallback = -1) => {
  const match = String(text ?? "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) return fallback;
  return hour * 60 + minute;
};

const State_Text_Map = {
  loading: { title: "正在拉取行情", message: "行情数据还在路上，稍等一会儿再试。" },
  empty: { title: "暂时没有行情", message: "数据源这次没返回可用币种，稍后再试。" },
  missing_hermes: { title: "网络核心未就绪", message: "行情网络核心还没准备好，稍后再试；一直这样的话，可以看看后台日志。" },
  waf_blocked: { title: "数据源被拦截", message: "行情源触发了站点防火墙拦截，已尝试备用源；如果一直不行，稍后再试。" },
  backpressure: { title: "系统繁忙排队中", message: "当前任务比较忙，行情请求在排队等资源，稍后再试。" },
  lock_wait: { title: "行情刷新占用中", message: "上一轮行情还在刷新，这次没等到锁，稍后再试。" },
  timeout: { title: "行情请求超时", message: "行情接口迟迟没响应，已尝试备用源；稍后再试。" },
  hermes_failed: { title: "行情请求失败", message: "行情接口暂时没请求成功，已尝试备用源；稍后再试。" },
  parse_error: { title: "行情解析失败", message: "数据源返回的内容没认出格式，已尝试备用源；稍后再试。" },
  aborted: { title: "请求已取消", message: "这次行情请求被取消了，稍后再试。" }
};

const State_Of_Kind = (kind) => {
  if (kind === "waf") return "waf_blocked";
  if (kind === "missing_hermes") return "missing_hermes";
  if (kind === "backpressure") return "backpressure";
  if (kind === "lock_wait") return "lock_wait";
  if (kind === "timeout") return "timeout";
  if (kind === "parse_error" || kind === "empty") return kind === "empty" ? "empty" : "parse_error";
  if (kind === "aborted") return "aborted";
  return "hermes_failed";
};

export function Plutus(ctx = {}) {
  const {
    MiaoPluginMBT = null,
    Hermes = null,
    DFC = null,
    Morpheus = null,
    MasterMsg = null,
    Pheme = null,
    common = null,
    Metis = null,
    Hestia = null,
    Moirai = null,
    Cerberus = null,
    QuantumFlux = null,
    DocHub = null,
    HotModule = null,
    CowStore: injectedCowStore = null,
    store: injectedAltStore = null,
    yzPath = "",
    opsPath = ""
  } = ctx;

  const Hades = Resolve_Hades(ctx);
  const Host_Version = String(MiaoPluginMBT?.Version ?? "");
  const configOf = () => MiaoPluginMBT?.MBTConfig ?? {};

  const Read_Config = (key, fallback) => {
    const live = configOf()?.[key];
    if (live !== undefined && live !== null && live !== "") return live;
    const preset = DFC?.[key];
    if (preset !== undefined && preset !== null && preset !== "") return preset;
    return fallback;
  };

  const Config_Bool = (key, fallback) => {
    const value = Read_Config(key, fallback);
    if (typeof value === "boolean") return value;
    const text = String(value ?? "").trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(text)) return true;
    if (["false", "0", "no", "off"].includes(text)) return false;
    return Boolean(fallback);
  };

  const Refresh_Ms = () => Math.max(30000, As_Number(Read_Config("Crypto_Refresh_Ms", Default_Refresh_Ms), Default_Refresh_Ms));
  const Render_Width = () => Math.max(560, As_Number(Read_Config("Crypto_Render_Width", Chart_Size_Default), Chart_Size_Default));
  const Top_N = () => Math.min(Max_Row_Count, Math.max(1, As_Number(Read_Config("Crypto_Top_N", Default_Top_N), Default_Top_N)));
  const Watch_Cap = () => Math.max(1, As_Number(Read_Config("Crypto_Watch_Cap", Default_Watch_Cap), Default_Watch_Cap));
  const Watch_Add_Per_Call = () => Math.max(1, As_Number(Read_Config("Crypto_Watch_Add_Per_Call", Default_Watch_Add_Per_Call), Default_Watch_Add_Per_Call));
  const Source_List = () => {
    const configured = Read_Config("Crypto_Sources", null);
    const list = Array.isArray(configured) ? configured.filter((id) => typeof id === "string") : [];
    return list.length > 0 ? list : undefined;
  };

  const comResPath = MiaoPluginMBT?.Paths?.ComResPath ?? opsPath;
  const externalStore = injectedCowStore ?? injectedAltStore ?? null;
  const ownsStore = !externalStore;
  const Create_Fallback_Store = () => {
    const CowStore = ctx.CowStoreFactory ?? null;
    if (typeof CowStore !== "function") return null;
    return CowStore({
      dir: String(Read_Config("CowStore_Dir", "") || comResPath || path.join(yzPath || opsPath || process.cwd(), "resources", "CowCoos", "CowCoo")),
      enabled: Config_Bool("CowStore_Enabled", true),
      walLimitMB: As_Number(Read_Config("CowStore_Wal_Limit_MB", 32), 32),
      pruneHour: As_Number(Read_Config("CowStore_Prune_Hour", 9), 9),
      Hestia,
      Metis,
      Hades,
      DocHub
    });
  };
  const store = externalStore ?? Create_Fallback_Store();

  const feed = new Feed({
    Hermes,
    Hades,
    timeout: As_Number(Read_Config("Crypto_Hermes_Timeout", 8000), 8000),
    sourceList: Source_List(),
    argus: () => ctx.Argus || null
  });

  const runtimeMetis = Metis ? new Metis("Plutus", Hades, { perId: true }) : null;
  const instanceId = Date.now().toString(36) + ":" + Math.random().toString(36).slice(2, 7);
  const pushRegId = "Plutus:Push:" + instanceId;
  const purgeRegId = "Plutus:Purge:" + instanceId;
  const Plutus_Runtime_Symbol = Symbol.for("Yz.CowCoo.MBT.Plutus.Runtime.v1");
  const cache = new Map();
  let pushTimer = null;
  let purgeTimer = null;
  let lastPurgeDay = "";
  let lastPushSlot = "";
  let pushBusy = false;
  let pushFlight = null;
  let refreshFlight = null;
  let currentGen = Moirai?.currentGen ?? 0;
  let started = false;
  let disposed = false;

  const Notify_Master = (text) => {
    if (!Config_Bool("Crypto_Notify_Master_On_Fail", true)) return;
    try {
      const sent = typeof MasterMsg?.oshirase === "function" ? MasterMsg.oshirase(text) : null;
      if (sent && typeof sent.catch === "function") sent.catch(() => false);
    } catch {}
  };

  const Run_Exclusive = async (id, ttl, taskFn) => {
    if (typeof runtimeMetis?.run !== "function") return taskFn();
    return runtimeMetis.run(taskFn, { id, ttl, wait: true });
  };

  const Schedule_Net = async (taskFn, options = {}) => {
    const schedule = Cerberus?.getInstance?.()?.schedule;
    if (typeof schedule !== "function") return taskFn();
    const queuedAt = Date.now();
    const run = async (taskCtx = null) => {
      const waitedMs = Date.now() - queuedAt;
      return taskFn({ waitedMs, signal: taskCtx?.signal ?? null });
    };
    try {
      return await schedule(
        {
          channel: "network_web",
          priority: options.priority ?? "P2",
          orderingKey: options.orderingKey ?? "plutus:quotes",
          kind: options.kind ?? "plutus_quote"
        },
        run
      );
    } catch (err) {
      if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError") {
        return { ok: false, kind: "backpressure", quoteList: [], attempts: [], latencyMs: 0 };
      }
      throw err;
    }
  };

  const Cache_Key = () => "quotes:v1";

  const Read_Cache = () => {
    const row = cache.get(Cache_Key());
    if (!row) return null;
    const ageMs = Date.now() - row.fetchedAt;
    if (ageMs > Math.max(Refresh_Ms() * 3, 10 * 60 * 1000)) return null;
    return { ...row, ageMs };
  };

  const Write_Cache = (record) => {
    cache.set(Cache_Key(), record);
    return record;
  };

  const Fetch_Quotes_Fresh = async () => {
    const scheduleResult = await Schedule_Net(async (meta) => {
      try {
        return await Run_Exclusive("Plutus:Quote:Refresh", Metis_Refresh_TTL_Ms, async () => {
          const cached = cache.get(Cache_Key());
          if (cached && Date.now() - cached.fetchedAt < Math.min(Refresh_Ms() / 2, 30000)) {
            return { ok: true, quoteList: cached.quoteList, source: cached.source, sourceLabel: cached.sourceLabel, latencyMs: cached.latencyMs, failedSources: [], fromLockCache: true, waitedMs: meta?.waitedMs ?? 0 };
          }
          const result = await feed.Fetch_Quotes({ signal: meta?.signal ?? null });
          if (result.ok && result.quoteList.length > 0) {
            const record = {
              quoteList: result.quoteList,
              source: result.source,
              sourceLabel: result.sourceLabel,
              latencyMs: result.latencyMs,
              failedSources: result.failedSources ?? [],
              fetchedAt: Date.now()
            };
            Write_Cache(record);
            if (currentGen === (Moirai?.currentGen ?? currentGen) && store) {
              await store.Pl_Quote_Upsert(result.quoteList).catch(() => false);
              await store.Pl_Quote_Daily_Upsert(result.quoteList, Beijing_Day()).catch(() => false);
              await store.Pl_Asset_Replace(result.quoteList).catch(() => false);
            }
            return { ...result, waitedMs: meta?.waitedMs ?? 0 };
          }
          return { ...result, waitedMs: meta?.waitedMs ?? 0 };
        });
      } catch (err) {
        if (err?.code === "Metis_Wait_Timeout" || err?.code === "Metis_Busy" || err?.code === "Metis_Reset") {
          return { ok: false, kind: "lock_wait", quoteList: [], attempts: [], latencyMs: 0, waitedMs: meta?.waitedMs ?? 0 };
        }
        if (err?.code === "Metis_TTL_Expired" || err?.code === "Metis_Aborted") {
          return { ok: false, kind: "lock_wait", quoteList: [], attempts: [], latencyMs: 0, waitedMs: meta?.waitedMs ?? 0 };
        }
        Hades?.D?.("行情刷新异常: " + String(err?.message ?? err));
        return { ok: false, kind: "hermes_failed", quoteList: [], attempts: [], latencyMs: 0, waitedMs: meta?.waitedMs ?? 0 };
      }
    }, { priority: "P2", orderingKey: "plutus:quotes", kind: "plutus_quote" });
    return scheduleResult;
  };

  const Load_Db_Quotes = async () => {
    if (!store || typeof store.Pl_Quote_List !== "function") return [];
    try {
      const rows = await store.Pl_Quote_List();
      if (!Array.isArray(rows) || rows.length === 0) return [];
      return rows.map((row) => ({
        symbol: row.symbol,
        rank: row.rank,
        name: row.name,
        price: row.price,
        pct: row.pct,
        chg: row.chg,
        open: row.open,
        high: row.high,
        low: row.low,
        volume: row.volume,
        amount: row.amount,
        marketCap: row.market_cap,
        circulating: row.circulating,
        ts: row.ts,
        src: row.src
      }));
    } catch {
      return [];
    }
  };

  const Load_Quote_State = async (options = {}) => {
    const cached = Read_Cache();
    if (cached && cached.ageMs < Refresh_Ms()) {
      return { status: "ok", quoteList: cached.quoteList, source: cached.source, sourceLabel: cached.sourceLabel, latencyMs: cached.latencyMs, ageMs: cached.ageMs, stale: false, failedSources: [] };
    }
    if (refreshFlight) {
      return { status: "loading", quoteList: [], source: "none", sourceLabel: "加载中", latencyMs: 0, ageMs: 0, stale: false, delayed: false, waitedMs: 0, failedSources: [] };
    }
    refreshFlight = Promise.resolve().then(() => Fetch_Quotes_Fresh()).finally(() => {
      refreshFlight = null;
    });
    const fetched = await refreshFlight;
    if (fetched?.ok && Array.isArray(fetched.quoteList) && fetched.quoteList.length > 0) {
      const ageMs = fetched.fromLockCache ? (Read_Cache()?.ageMs ?? 0) : 0;
      const delayed = (fetched.waitedMs ?? 0) >= Backpressure_Delay_Ms || (fetched.latencyMs ?? 0) >= Delayed_Latency_Ms;
      return {
        status: delayed ? "delayed" : "ok",
        stateCode: delayed ? "delayed" : "",
        quoteList: fetched.quoteList,
        source: fetched.source,
        sourceLabel: fetched.sourceLabel ?? feed.sourceLabel(fetched.source),
        latencyMs: fetched.latencyMs ?? 0,
        ageMs,
        stale: false,
        delayed,
        waitedMs: fetched.waitedMs ?? 0,
        failedSources: fetched.failedSources ?? []
      };
    }
    const kind = fetched?.kind ?? fetched?.errorKind ?? "hermes_failed";
    const waitedMs = fetched?.waitedMs ?? 0;
    const delayReason = waitedMs >= Backpressure_Delay_Ms ? "backpressure" : kind;
    if (cached && cached.quoteList?.length > 0) {
      return {
        status: "delayed",
        stateCode: State_Of_Kind(delayReason),
        stateKind: delayReason,
        quoteList: cached.quoteList,
        source: cached.source,
        sourceLabel: cached.sourceLabel,
        latencyMs: cached.latencyMs,
        ageMs: cached.ageMs,
        stale: true,
        delayed: true,
        waitedMs,
        failedSources: fetched?.failedSources ?? []
      };
    }
    const dbRows = await Load_Db_Quotes();
    if (dbRows.length > 0) {
      return {
        status: "delayed",
        stateCode: State_Of_Kind(delayReason),
        stateKind: delayReason,
        quoteList: dbRows,
        source: "db",
        sourceLabel: "库内快照",
        latencyMs: 0,
        ageMs: Math.max(0, Date.now() - As_Number(dbRows[0]?.ts, Date.now())),
        stale: true,
        delayed: true,
        waitedMs,
        failedSources: fetched?.failedSources ?? []
      };
    }
    const stateCode = State_Of_Kind(delayReason);
    return {
      status: stateCode === "empty" ? "empty" : "error",
      stateCode,
      stateKind: delayReason,
      quoteList: [],
      source: "none",
      sourceLabel: "无数据",
      latencyMs: 0,
      ageMs: 0,
      stale: true,
      delayed: false,
      waitedMs,
      failedSources: fetched?.failedSources ?? []
    };
  };

  const Sort_Quotes = (quoteList, sortBy = "default") => {
    const list = [...quoteList];
    if (sortBy === "gain") list.sort((left, right) => As_Number(right.pct, -999) - As_Number(left.pct, -999));
    else if (sortBy === "loss") list.sort((left, right) => As_Number(left.pct, 999) - As_Number(right.pct, 999));
    else if (sortBy === "amount") list.sort((left, right) => As_Number(right.amount, -1) - As_Number(left.amount, -1));
    else if (sortBy === "marketCap") list.sort((left, right) => As_Number(right.marketCap, -1) - As_Number(left.marketCap, -1));
    else list.sort((left, right) => As_Number(left.rank, 99999) - As_Number(right.rank, 99999));
    return list;
  };

  const Row_Of = (quote) => {
    const pct = As_Number(quote.pct, 0);
    const direction = pct > 0 ? "up" : pct < 0 ? "down" : "flat";
    return {
      symbol: quote.symbol,
      name: quote.name || Quote_Name_Map[quote.symbol] || quote.symbol,
      rank: As_Number(quote.rank, 0),
      priceText: Format_Price(quote.price),
      pctText: (pct > 0 ? "+" : "") + pct.toFixed(2) + "%",
      pctValue: Number(pct.toFixed(2)),
      direction,
      highText: Format_Price(quote.high),
      lowText: Format_Price(quote.low),
      openText: Format_Price(quote.open),
      amountText: Format_Compact(quote.amount),
      volumeText: Format_Compact(quote.volume),
      marketCapText: Format_Compact(quote.marketCap),
      circulatingText: Format_Compact(quote.circulating),
      chgText: (As_Number(quote.chg, 0) >= 0 ? "+" : "") + Format_Price(Math.abs(As_Number(quote.chg, 0))),
      timeText: Format_Clock(quote.ts),
      srcLabel: feed.sourceLabel(quote.src || "none")
    };
  };

  const Build_Summary = (quoteList) => {
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;
    let totalMarketCap = 0;
    let totalAmount = 0;
    let pctSum = 0;
    let pctCount = 0;
    for (const quote of quoteList) {
      const pct = As_Number(quote.pct, 0);
      if (pct > 0) upCount += 1;
      else if (pct < 0) downCount += 1;
      else flatCount += 1;
      if (Number.isFinite(Number(quote.marketCap))) totalMarketCap += Number(quote.marketCap);
      if (Number.isFinite(Number(quote.amount))) totalAmount += Number(quote.amount);
      if (Number.isFinite(Number(quote.pct))) {
        pctSum += Number(quote.pct);
        pctCount += 1;
      }
    }
    const avgPct = pctCount > 0 ? pctSum / pctCount : 0;
    return {
      totalCount: quoteList.length,
      upCount,
      downCount,
      flatCount,
      totalMarketCapText: Format_Compact(totalMarketCap),
      totalAmountText: Format_Compact(totalAmount),
      avgPctText: (avgPct > 0 ? "+" : "") + avgPct.toFixed(2) + "%",
      avgDirection: avgPct > 0 ? "up" : avgPct < 0 ? "down" : "flat"
    };
  };

  const Hero_Of = (quote) => {
    if (!quote) return null;
    const row = Row_Of(quote);
    return {
      symbol: row.symbol,
      name: row.name,
      rankText: row.rank > 0 ? "NO." + row.rank : "",
      priceText: row.priceText,
      chgText: row.chgText,
      pctText: row.pctText,
      direction: row.direction
    };
  };

  const Range_Of = (quote) => {
    const low = As_Number(quote.low, 0);
    const high = As_Number(quote.high, 0);
    const price = As_Number(quote.price, 0);
    const span = high - low;
    if (span <= 0 || price <= 0) return { isReady: false, posPct: 0 };
    return { isReady: true, posPct: Math.round(Math.max(0, Math.min(100, ((price - low) / span) * 100)) * 10) / 10 };
  };

  const Heat_Of = (quoteList, width) => {
    const built = Heat_Items_Of(quoteList);
    const heat = Paint_Heat(built.itemList, { width: Math.max(320, width - Heat_Stage_Inset_Total) });
    return { ...heat, sizeByLabel: built.sizeByLabel };
  };

  const Build_State_View = (stateCode, options = {}) => {
    const meta = State_Text_Map[stateCode] ?? State_Text_Map.hermes_failed;
    const cardState = stateCode === "loading" ? "loading" : stateCode === "empty" ? "empty" : "error";
    return {
      state: cardState,
      stateCard: true,
      isDegraded: stateCode !== "ok",
      stateTitle: meta.title,
      stateMessage: options.message || meta.message,
      stateCode,
      stateHint: options.hint || "",
      ...Phase_Of(cardState),
      rows: [],
      summary: { totalCount: 0, upCount: 0, downCount: 0, flatCount: 0, totalMarketCapText: "--", totalAmountText: "--", avgPctText: "--", avgDirection: "flat" },
      stat: { total: 0, shown: 0, up: 0, down: 0, flat: 0, marketCapText: "--", amountText: "--", avgPctText: "--", avgDirection: "flat" },
      gauge: { up: 0, down: 0, flat: 0, cover: 0 },
      hero: null,
      heat: null,
      sourceLabel: options.sourceLabel || "无数据",
      latencyMs: options.latencyMs ?? 0,
      updatedText: options.updatedText || "--:--:--",
      delayText: options.delayText || "",
      disclaimer: Disclaimer_Text,
      width: Render_Width(),
      mode: options.mode || "market"
    };
  };

  const Build_View = async (options = {}) => {
    const mode = options.mode || "market";
    if (options.forceState) {
      return { ok: true, viewProps: Build_State_View(options.forceState, { mode, sourceLabel: options.sourceLabel, delayText: options.delayText, message: options.message }) };
    }
    const state = await Load_Quote_State();
    if (state.status === "loading") return { ok: true, viewProps: Build_State_View("loading", { mode }) };
    if (state.quoteList.length === 0) {
      const viewProps = Build_State_View(state.stateCode || "empty", { mode, sourceLabel: state.sourceLabel, latencyMs: state.latencyMs });
      viewProps.delayText = state.waitedMs > 0 ? "请求排队 " + state.waitedMs + "ms" : "";
      return { ok: true, viewProps, stateCode: state.stateCode };
    }
    const delayText = state.waitedMs >= Backpressure_Delay_Ms ? "背压排队 " + state.waitedMs + "ms" : state.latencyMs >= Delayed_Latency_Ms ? "响应偏慢 " + state.latencyMs + "ms" : "";
    const staleHint = state.stale ? (state.stateCode ? (State_Text_Map[state.stateCode]?.title ?? "降级") + "，先展示缓存行情" : "展示缓存行情") : "";
    if (mode === "detail") {
      const symbol = Normalize_Symbol(options.symbol || options.symbols?.[0] || "");
      const hit = state.quoteList.find((quote) => quote.symbol === symbol);
      if (!hit) {
        const viewProps = Build_State_View("empty", { mode: "detail", message: "没找到这个币种的行情，看看币种代码对不对，形如 BTC 或 ETH。", sourceLabel: state.sourceLabel, latencyMs: state.latencyMs });
        return { ok: true, viewProps, missingSymbol: symbol };
      }
      const row = Row_Of(hit);
      const summary = Build_Summary(state.quoteList);
      const viewProps = {
        state: state.delayed ? "delayed" : "ok",
        stateCard: false,
        isDegraded: state.delayed,
        stateTitle: state.delayed ? (State_Text_Map[state.stateCode]?.title ?? "降级展示") : "",
        stateMessage: state.delayed ? (State_Text_Map[state.stateCode]?.message ?? "") : "",
        stateCode: state.stateCode || "",
        stateHint: staleHint,
        ...Phase_Of(state.delayed ? "delayed" : "ok"),
        mode: "detail",
        detail: {
          ...row,
          name: hit.name || Quote_Name_Map[hit.symbol] || hit.symbol,
          openText: Format_Price(hit.open),
          highText: Format_Price(hit.high),
          lowText: Format_Price(hit.low),
          amountText: Format_Compact(hit.amount),
          volumeText: Format_Compact(hit.volume),
          marketCapText: Format_Compact(hit.marketCap),
          circulatingText: Format_Compact(hit.circulating),
          timeText: Format_Clock(hit.ts),
          range: Range_Of(hit)
        },
        rows: [row],
        summary,
        stat: {
          total: summary.totalCount,
          shown: 1,
          up: summary.upCount,
          down: summary.downCount,
          flat: summary.flatCount,
          marketCapText: summary.totalMarketCapText,
          amountText: summary.totalAmountText,
          avgPctText: summary.avgPctText,
          avgDirection: summary.avgDirection
        },
        gauge: {
          up: Ratio_Of(summary.upCount, summary.totalCount),
          down: Ratio_Of(summary.downCount, summary.totalCount),
          flat: Ratio_Of(summary.flatCount, summary.totalCount),
          cover: Ratio_Of(1, summary.totalCount)
        },
        hero: Hero_Of(hit),
        heat: null,
        sourceLabel: state.sourceLabel,
        latencyMs: state.latencyMs,
        updatedText: Format_Clock(hit.ts),
        delayText: delayText || staleHint,
        disclaimer: Disclaimer_Text,
        width: Render_Width()
      };
      return { ok: true, viewProps, symbol: hit.symbol };
    }
    let quoteList = state.quoteList;
    if (Array.isArray(options.symbols) && options.symbols.length > 0) {
      const wanted = options.symbols.map((item) => Normalize_Symbol(item)).filter(Boolean);
      const picked = quoteList.filter((quote) => wanted.includes(quote.symbol));
      if (picked.length === 0) {
        const viewProps = Build_State_View("empty", { mode, message: "这些币种暂时没取到行情，换个币种代码再试试。", sourceLabel: state.sourceLabel, latencyMs: state.latencyMs });
        return { ok: true, viewProps };
      }
      quoteList = picked;
    }
    const sorted = Sort_Quotes(quoteList, options.sortBy || "default");
    const limit = options.topN && options.topN > 0 ? Math.min(Max_Row_Count, options.topN) : Top_N();
    const visibleQuotes = sorted.slice(0, limit);
    const visibleList = visibleQuotes.map(Row_Of);
    const summary = Build_Summary(sorted);
    const heroQuote = mode === "watch" ? visibleQuotes[0] : (quoteList.find((quote) => quote.symbol === "BTC") ?? visibleQuotes[0]);
    const viewProps = {
      state: state.delayed ? "delayed" : "ok",
      stateCard: false,
      isDegraded: state.delayed,
      stateTitle: state.delayed ? (State_Text_Map[state.stateCode]?.title ?? "降级展示") : "",
      stateMessage: state.delayed ? (State_Text_Map[state.stateCode]?.message ?? "") : "",
      stateCode: state.stateCode || "",
      stateHint: staleHint,
      ...Phase_Of(state.delayed ? "delayed" : "ok"),
      mode,
      rows: visibleList,
      hiddenCount: Math.max(0, sorted.length - visibleList.length),
      summary,
      stat: {
        total: summary.totalCount,
        shown: visibleList.length,
        up: summary.upCount,
        down: summary.downCount,
        flat: summary.flatCount,
        marketCapText: summary.totalMarketCapText,
        amountText: summary.totalAmountText,
        avgPctText: summary.avgPctText,
        avgDirection: summary.avgDirection
      },
      gauge: {
        up: Ratio_Of(summary.upCount, summary.totalCount),
        down: Ratio_Of(summary.downCount, summary.totalCount),
        flat: Ratio_Of(summary.flatCount, summary.totalCount),
        cover: Ratio_Of(visibleList.length, sorted.length)
      },
      hero: Hero_Of(heroQuote),
      heat: Heat_Of(visibleQuotes, Render_Width()),
      sourceLabel: state.sourceLabel,
      latencyMs: state.latencyMs,
      updatedText: Format_Clock(quoteList[0]?.ts ?? Date.now()),
      delayText: delayText || staleHint,
      disclaimer: Disclaimer_Text,
      width: Render_Width(),
      sortBy: options.sortBy || "default"
    };
    return { ok: true, viewProps };
  };

  const Render_Shot = async (businessName, tplName, viewProps) => {
    if (typeof Morpheus?.shot !== "function") return { ok: false, reason: "no_morpheus" };
    try {
      const buffer = await Morpheus.shot(businessName, {
        tplName,
        data: viewProps,
        width: viewProps.width,
        logger: Hades,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });
      if (!buffer) return { ok: false, reason: "render" };
      return { ok: true, buffer, viewProps };
    } catch (err) {
      Hades?.E?.("行情面板渲染失败:", err);
      return { ok: false, reason: "render", error: err };
    }
  };

  const Render_Chart = async (options = {}) => {
    const built = await Build_View(options);
    if (!built.ok) return built;
    const result = await Render_Shot("Plutus-" + (options.mode || "market"), "tools/crypto_market.html", built.viewProps);
    if (!result.ok) return result;
    return { ...result, stateCode: built.stateCode || built.viewProps.stateCode || "", missingSymbol: built.missingSymbol || "" };
  };

  const Render_Help = async () => {
    const viewProps = {
      disclaimer: Disclaimer_Text,
      watchCap: Watch_Cap(),
      addPerCall: Watch_Add_Per_Call(),
      topN: Top_N(),
      pushTimes: Read_Config("Crypto_Push_Times", Default_Push_Times),
      sources: feed.sourceList.map((id) => feed.sourceLabel(id)),
      width: Help_Size_Default
    };
    const result = await Render_Shot("Plutus-Help", "help/crypto_help.html", viewProps);
    if (!result.ok) return result;
    return result;
  };

  const Reply_Image = async (e, result) => {
    if (!result?.ok || !result.buffer) {
      await Pheme?.genFail?.(e, "img");
      return false;
    }
    const seg = MiaoPluginMBT?.ToImgSeg?.(result.buffer);
    if (!seg) {
      await Pheme?.genFail?.(e, "img");
      return false;
    }
    return Pheme?.send?.(e, seg);
  };

  const Handle_Chart = async (e, parsed) => {
    const remain = Cooldown_Check(Cooldown_Key(e, "chart"), As_Number(Read_Config("Crypto_Cmd_Cooldown_S", Default_Cmd_Cooldown_S), Default_Cmd_Cooldown_S));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    const result = await Render_Chart({ mode: "market", sortBy: parsed.sortBy, topN: parsed.topN, symbols: parsed.symbols });
    if (!result.ok) {
      await Pheme?.genFail?.(e, "img");
      return true;
    }
    await Reply_Image(e, result);
    return true;
  };

  const Handle_Detail = async (e, parsed) => {
    const remain = Cooldown_Check(Cooldown_Key(e, "detail"), As_Number(Read_Config("Crypto_Cmd_Cooldown_S", Default_Cmd_Cooldown_S), Default_Cmd_Cooldown_S));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    const result = await Render_Chart({ mode: "detail", symbol: parsed.symbol });
    if (!result.ok) {
      await Pheme?.genFail?.(e, "img");
      return true;
    }
    await Reply_Image(e, result);
    return true;
  };

  const Handle_Help = async (e) => {
    const result = await Render_Help();
    if (!result.ok) {
      await Pheme?.genFail?.(e, "img");
      return true;
    }
    await Reply_Image(e, result);
    return true;
  };

  const Ensure_Quotes_For_Resolve = async () => {
    const state = await Load_Quote_State();
    return state.quoteList ?? [];
  };

  const Resolve_Watch_Symbol = async (token) => {
    const normalized = Normalize_Symbol(token);
    if (!normalized) return null;
    const quoteList = await Ensure_Quotes_For_Resolve();
    const hit = quoteList.find((quote) => quote.symbol === normalized);
    if (hit) return { symbol: hit.symbol, name: hit.name || Quote_Name_Map[hit.symbol] || hit.symbol };
    if (Quote_Name_Map[normalized]) return { symbol: normalized, name: Quote_Name_Map[normalized] };
    return { symbol: normalized, name: normalized };
  };

  const Watch_List_Rows = async (uid) => {
    if (!store || typeof store.Pl_Watch_List !== "function") return [];
    const rowList = await store.Pl_Watch_List(String(uid)).catch(() => []);
    return Array.isArray(rowList) ? rowList : [];
  };

  const Watch_Count = async (uid) => {
    if (!store || typeof store.Pl_Watch_Count !== "function") return 0;
    return Number(await store.Pl_Watch_Count(String(uid)).catch(() => 0)) || 0;
  };

  const Handle_Watch_Add = async (e, parsed) => {
    const uid = String(e?.user_id ?? "");
    if (!uid) return true;
    const remain = Cooldown_Check(Cooldown_Key(e, "watch"), As_Number(Read_Config("Crypto_Watch_Cooldown_S", Default_Watch_Cooldown_S), Default_Watch_Cooldown_S));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    if (!store || typeof store.Pl_Watch_Add !== "function") {
      await Pheme?.quote?.(e, "自选功能还没准备好，稍后再试。");
      return true;
    }
    const limit = Watch_Add_Per_Call();
    const tokenList = (parsed.tokenList ?? []).slice(0, limit);
    if (tokenList.length === 0) {
      await Pheme?.quote?.(e, "要加哪个币？例如 #币圈添加自选 BTC ETH。");
      return true;
    }
    const resolvedList = (await Promise.all(tokenList.map((token) => Resolve_Watch_Symbol(token)))).filter(Boolean);
    if (resolvedList.length === 0) {
      await Pheme?.quote?.(e, "没认出这些币种代码，形如 BTC 或 ETH。");
      return true;
    }
    const result = await Run_Exclusive("Plutus:Watch:Write", Metis_Watch_TTL_Ms, async () => {
      const current = await Watch_Count(uid);
      const addedList = [];
      const skippedList = [];
      const seen = new Set();
      for (const item of resolvedList) {
        if (seen.has(item.symbol)) continue;
        seen.add(item.symbol);
        const has = await store.Pl_Watch_Has(String(uid), item.symbol).catch(() => false);
        if (has) {
          skippedList.push({ ...item, reason: "dup" });
          continue;
        }
        if (current + addedList.length >= Watch_Cap()) {
          skippedList.push({ ...item, reason: "cap" });
          continue;
        }
        addedList.push({ symbol: item.symbol, name: item.name, sort: current + addedList.length, added_at: Date.now() });
      }
      if (addedList.length === 0) return { ok: true, addedList, skippedList };
      const persisted = await store.Pl_Watch_Add(String(uid), addedList).catch(() => false);
      if (!persisted) return { ok: false, addedList: [], skippedList, reason: "write" };
      return { ok: true, addedList, skippedList };
    }).catch(() => ({ ok: false, addedList: [], skippedList: [], reason: "lock" }));
    if (!result.ok) {
      await Pheme?.quote?.(e, result.reason === "lock" ? "自选写入在排队等锁，稍后再试。" : "自选没保存成功，稍后再试。");
      return true;
    }
    const lineList = [];
    for (const row of result.addedList) lineList.push("已添加自选 " + (row.name || row.symbol) + " " + row.symbol);
    for (const row of result.skippedList) lineList.push(row.reason === "cap" ? "自选最多 " + Watch_Cap() + " 个，" + row.symbol + " 没能加进来" : (row.name || row.symbol) + " " + row.symbol + " 已经在自选里");
    if (lineList.length === 0) lineList.push("自选没有变化。");
    lineList.push("当前自选 " + (await Watch_Count(uid)) + " 个，最多 " + Watch_Cap() + " 个。");
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Handle_Watch_Remove = async (e, parsed) => {
    const uid = String(e?.user_id ?? "");
    if (!uid) return true;
    const remain = Cooldown_Check(Cooldown_Key(e, "watch"), As_Number(Read_Config("Crypto_Watch_Cooldown_S", Default_Watch_Cooldown_S), Default_Watch_Cooldown_S));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    if (!store || typeof store.Pl_Watch_Remove !== "function") {
      await Pheme?.quote?.(e, "自选功能还没准备好，稍后再试。");
      return true;
    }
    const tokenList = parsed.tokenList ?? [];
    const removeAll = tokenList.length === 0 || tokenList.some((token) => /^(全部|所有|all)$/i.test(String(token).trim()));
    const symbolList = removeAll ? [] : [...new Set(tokenList.map((token) => Normalize_Symbol(token)).filter(Boolean))];
    if (!removeAll && symbolList.length === 0) {
      await Pheme?.quote?.(e, "没认出这些币种代码，形如 BTC 或 ETH。");
      return true;
    }
    const currentRows = await Watch_List_Rows(uid);
    const removedRows = removeAll ? currentRows : currentRows.filter((row) => symbolList.includes(row.symbol));
    const result = await Run_Exclusive("Plutus:Watch:Write", Metis_Watch_TTL_Ms, async () => {
      const persisted = await store.Pl_Watch_Remove(String(uid), removeAll ? null : symbolList).catch(() => false);
      return { ok: Boolean(persisted) };
    }).catch(() => ({ ok: false }));
    if (!result.ok) {
      await Pheme?.quote?.(e, "自选没删成功，稍后再试。");
      return true;
    }
    if (removedRows.length === 0) {
      await Pheme?.quote?.(e, "自选里没有这些币种。");
      return true;
    }
    const lineList = removedRows.map((row) => "已移除 " + (row.name || row.symbol) + " " + row.symbol);
    lineList.push("当前自选 " + (await Watch_Count(uid)) + " 个。");
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Handle_Watch_List = async (e) => {
    const uid = String(e?.user_id ?? "");
    if (!uid) return true;
    const remain = Cooldown_Check(Cooldown_Key(e, "watchList"), As_Number(Read_Config("Crypto_Cmd_Cooldown_S", Default_Cmd_Cooldown_S), Default_Cmd_Cooldown_S));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    const rowList = await Watch_List_Rows(uid);
    if (rowList.length === 0) {
      await Pheme?.quote?.(e, "自选列表还是空的，发送 #币圈添加自选 BTC 就能加进来。");
      return true;
    }
    const symbols = rowList.map((row) => row.symbol);
    const result = await Render_Chart({ mode: "watch", symbols, userId: uid });
    if (result.ok) {
      await Reply_Image(e, result);
      return true;
    }
    const limit = 15;
    const lineList = ["我的自选（" + rowList.length + " 个）"];
    for (let index = 0; index < rowList.length && index < limit; index += 1) {
      const row = rowList[index];
      lineList.push(String(index + 1) + ". " + (row.name ? row.name + " " : "") + row.symbol);
    }
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Can_Manage_Group_Push = (e, groupId) => {
    if (e?.isMaster === true) return true;
    if (!Is_Group_Manager(e)) return false;
    const currentGroupId = String(e?.group_id ?? "");
    return Boolean(currentGroupId) && String(groupId ?? "") === currentGroupId;
  };

  const Push_Target_List = async (slot, day) => {
    if (!store || typeof store.Pl_Push_Sub_List !== "function") return [];
    const subList = await store.Pl_Push_Sub_List().catch(() => []);
    const enabled = (Array.isArray(subList) ? subList : []).filter((row) => Number(row.enabled) === 1).map((row) => String(row.target));
    if (enabled.length === 0) return [];
    const pending = typeof store.Pl_Push_Pending === "function" ? await store.Pl_Push_Pending(slot, day).catch(() => 0) : enabled.length;
    if (pending === 0) return [];
    return enabled;
  };

  const Handle_Push_Open = async (e, parsed) => {
    const groupId = parsed.groupId || String(e?.group_id ?? "");
    if (!groupId) {
      await Pheme?.quote?.(e, "推送开关要在群里用，或者由主人带群号操作。");
      return true;
    }
    if (!Can_Manage_Group_Push(e, groupId)) {
      await Pheme?.noPerm?.(e);
      return true;
    }
    if (!store || typeof store.Pl_Push_Sub_Add !== "function") {
      await Pheme?.quote?.(e, "推送功能还没准备好，稍后再试。");
      return true;
    }
    const pushKey = "crypto|g:" + groupId;
    const subList = await store.Pl_Push_Sub_List().catch(() => []);
    const enabledList = (Array.isArray(subList) ? subList : []).filter((row) => Number(row.enabled) === 1);
    const cap = Math.max(1, As_Number(Read_Config("Crypto_Push_Group_Max", Default_Push_Group_Max), Default_Push_Group_Max));
    const already = enabledList.some((row) => row.push_key === pushKey);
    if (!already && enabledList.length >= cap) {
      await Pheme?.quote?.(e, "币圈推送最多开 " + cap + " 个群，先关掉一些再加。");
      return true;
    }
    const persisted = await Run_Exclusive("Plutus:Push:Write", Metis_Watch_TTL_Ms, async () => {
      return store.Pl_Push_Sub_Add({ push_key: pushKey, target: "g:" + groupId, owner_uid: String(e?.user_id ?? ""), enabled: 1, created_at: Date.now() }).catch(() => false);
    }).catch(() => false);
    if (!persisted) {
      await Pheme?.quote?.(e, "推送订阅没保存成功，稍后再试。");
      return true;
    }
    const times = Read_Config("Crypto_Push_Times", Default_Push_Times);
    const timeText = Array.isArray(times) ? times.join("、") : String(times ?? "");
    const lineList = [
      "币圈推送已开启",
      "每天 " + (timeText || "10:00、17:00") + "（北京时间）会把全币种行情图发到这个群。",
      "当前已开启 " + (enabledList.length + (already ? 0 : 1)) + " 个群，最多 " + cap + " 个。",
      "不想收就发 #币圈推送关。"
    ];
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Handle_Push_Close = async (e, parsed) => {
    const groupId = parsed.groupId || String(e?.group_id ?? "");
    if (!groupId) {
      await Pheme?.quote?.(e, "推送开关要在群里用，或者由主人带群号操作。");
      return true;
    }
    if (!Can_Manage_Group_Push(e, groupId)) {
      await Pheme?.noPerm?.(e);
      return true;
    }
    if (!store || typeof store.Pl_Push_Sub_Remove !== "function") {
      await Pheme?.quote?.(e, "推送功能还没准备好，稍后再试。");
      return true;
    }
    const pushKey = "crypto|g:" + groupId;
    const subList = await store.Pl_Push_Sub_List().catch(() => []);
    if (!(Array.isArray(subList) ? subList : []).some((row) => row.push_key === pushKey && Number(row.enabled) === 1)) {
      await Pheme?.quote?.(e, "这个群还没开启币圈推送。");
      return true;
    }
    const persisted = await Run_Exclusive("Plutus:Push:Write", Metis_Watch_TTL_Ms, async () => store.Pl_Push_Sub_Remove(pushKey).catch(() => false)).catch(() => false);
    if (!persisted) {
      await Pheme?.quote?.(e, "推送订阅没删成功，稍后再试。");
      return true;
    }
    await Pheme?.quote?.(e, "币圈推送已关闭，这个群不会再收到行情图。");
    return true;
  };

  const Handle_Push_List = async (e, parsed) => {
    const groupId = parsed.groupId || String(e?.group_id ?? "");
    const subList = store && typeof store.Pl_Push_Sub_List === "function" ? await store.Pl_Push_Sub_List().catch(() => []) : [];
    const enabledList = (Array.isArray(subList) ? subList : []).filter((row) => Number(row.enabled) === 1);
    const times = Read_Config("Crypto_Push_Times", Default_Push_Times);
    const timeText = Array.isArray(times) ? times.join("、") : String(times ?? "");
    const lineList = ["币圈推送"];
    lineList.push("推送时间：" + (timeText || "10:00、17:00") + "（北京时间）");
    lineList.push("已开启 " + enabledList.length + " 个群");
    if (groupId) {
      const currentKey = "crypto|g:" + groupId;
      lineList.push(enabledList.some((row) => row.push_key === currentKey) ? "本群：已开启" : "本群：还没开启");
    }
    if (enabledList.length === 0) lineList.push("群主或管理员发 #币圈推送开 就能开启。");
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Push_Deliver = async (slot, day, seg, targetList) => {
    let sentCount = 0;
    let failedCount = 0;
    for (let index = 0; index < targetList.length; index += 1) {
      const target = targetList[index];
      const groupId = target.startsWith("g:") ? target.slice(2) : target;
      const claimed = typeof store.Pl_Push_Claim === "function" ? await store.Pl_Push_Claim(target, slot, day).catch(() => false) : true;
      if (!claimed) continue;
      let sent = false;
      try {
        const group = typeof Bot !== "undefined" && typeof Bot.pickGroup === "function" ? Bot.pickGroup(groupId) : null;
        if (group && typeof group.sendMsg === "function") {
          const deliverOutbox = Cerberus?.getInstance?.()?.deliverOutbox;
          if (typeof deliverOutbox === "function") {
            const outboxRes = await deliverOutbox(
              {
                outboxId: "plutus_push:" + slot + ":" + day + ":" + target,
                taskId: "plutus:" + slot + ":" + day,
                channel: "plutus_push",
                target,
                payload: { slot, day, suppressOnRestart: true }
              },
              () => group.sendMsg(seg)
            );
            sent = outboxRes?.ok === true && (outboxRes?.state === "sent" || outboxRes?.via === "direct");
          } else {
            await group.sendMsg(seg);
            sent = true;
          }
        }
      } catch {
        sent = false;
      }
      if (sent) {
        if (typeof store.Pl_Push_Mark === "function") await store.Pl_Push_Mark(target, slot, day, 1).catch(() => false);
        sentCount += 1;
      } else {
        if (typeof store.Pl_Push_Release === "function") await store.Pl_Push_Release(target, slot, day).catch(() => false);
        failedCount += 1;
      }
      if (targetList.length > 1 && index < targetList.length - 1 && common?.sleep) {
        const jitter = 100 + Math.floor(Math.random() * 201);
        await common.sleep(jitter);
      }
    }
    if (failedCount > 0) Hades.W(`币圈行情推送失败: ${slot} (成功 ${sentCount} 个, 失败 ${failedCount} 个)`);
    return sentCount;
  };

  const Push_Slot_Tick = async (nowMs = Date.now()) => {
    if (!started || disposed || pushBusy) return false;
    if (!Config_Bool("Crypto_Enabled", true)) return false;
    const times = Read_Config("Crypto_Push_Times", Default_Push_Times);
    const timeList = (Array.isArray(times) ? times : String(times ?? "").split(/[,，、\s]+/)).map((text) => Clock_Text_To_Minutes(text, -1)).filter((value) => value >= 0);
    if (timeList.length === 0) return false;
    const nowMinutes = Beijing_Clock_Minutes(nowMs);
    const day = Beijing_Day(nowMs);
    const jitterMax = Math.max(0, As_Number(Read_Config("Crypto_Push_Jitter_Max_Ms", Default_Push_Jitter_Max_Ms), Default_Push_Jitter_Max_Ms));
    const dueList = [];
    for (const minutes of timeList) {
      const slot = String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
      const slotKey = day + "|" + slot;
      if (lastPushSlot === slotKey) continue;
      const windowMinutes = Math.max(1, Math.floor(jitterMax / 60000));
      if (nowMinutes < minutes || nowMinutes > minutes + windowMinutes) continue;
      dueList.push({ slot, slotKey });
    }
    if (dueList.length === 0) return false;
    pushBusy = true;
    let settle = null;
    const flight = new Promise((resolve) => {
      settle = resolve;
    });
    pushFlight = flight;
    try {
      for (const item of dueList) {
        if (!started || disposed) break;
        const stateRow = typeof store?.Pl_Push_State_Get === "function" ? await store.Pl_Push_State_Get(item.slot).catch(() => null) : null;
        if (String(stateRow?.last_push ?? "") === day) {
          lastPushSlot = item.slotKey;
          continue;
        }
        const targetList = await Push_Target_List(item.slot, day);
        if (targetList.length === 0) {
          lastPushSlot = item.slotKey;
          continue;
        }
        const rendered = await Render_Chart({ mode: "market", topN: Max_Row_Count });
        if (!rendered.ok || !rendered.buffer) {
          if (Push_Fail_Log_Allowed(item.slot, rendered.reason || "render")) Hades.W(`币圈行情图生成失败: ${item.slot}`);
          if (typeof store?.Pl_Push_State_Save === "function") await store.Pl_Push_State_Save(item.slot, { last_push: String(stateRow?.last_push ?? ""), last_fail: rendered.reason || "render", last_fail_at: Date.now() }).catch(() => false);
          continue;
        }
        const seg = MiaoPluginMBT?.ToImgSeg?.(rendered.buffer);
        if (!seg) continue;
        const sentCount = await Push_Deliver(item.slot, day, seg, targetList);
        const pendingLeft = typeof store?.Pl_Push_Pending === "function" ? await store.Pl_Push_Pending(item.slot, day).catch(() => 0) : 0;
        if (pendingLeft === 0) {
          if (typeof store?.Pl_Push_State_Save === "function") await store.Pl_Push_State_Save(item.slot, { last_push: day, last_fail: "", last_fail_at: 0 }).catch(() => false);
          lastPushSlot = item.slotKey;
        } else {
          if (Push_Fail_Log_Allowed(item.slot, "send")) Hades.W(`币圈行情推送未完成: ${item.slot} (成功 ${sentCount} 个, 共 ${targetList.length} 个)`);
          if (typeof store?.Pl_Push_State_Save === "function") await store.Pl_Push_State_Save(item.slot, { last_push: String(stateRow?.last_push ?? ""), last_fail: "send", last_fail_at: Date.now() }).catch(() => false);
        }
      }
      return true;
    } finally {
      pushBusy = false;
      settle();
      if (pushFlight === flight) pushFlight = null;
    }
  };

  const Purge_Once = async (now = new Date()) => {
    const dayText = now.toISOString().slice(0, 10);
    if (dayText === lastPurgeDay) return false;
    lastPurgeDay = dayText;
    if (!store || typeof store.Pl_Purge !== "function") return false;
    const runPurge = async () => {
      await store.Pl_Purge({ dailyKeepDays: As_Number(Read_Config("Crypto_Quote_Daily_Keep_D", 60), 60), receiptKeepDays: 30 }).catch(() => 0);
      return true;
    };
    const scheduleBg = Cerberus?.getInstance?.()?.schedule;
    if (typeof scheduleBg === "function") {
      try {
        return await scheduleBg({ channel: "periodic_bg", priority: "P3", orderingKey: "plutus:purge", kind: "plutus_purge" }, runPurge);
      } catch (err) {
        if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError") return false;
        throw err;
      }
    }
    return runPurge();
  };

  const Dispatch = async (e) => {
    if (!Config_Bool("Crypto_Enabled", true)) return false;
    const text = String(e?.msg ?? "").trim();
    if (!text) return false;
    const quoteHit = Coin_Quote_Match(text);
    if (quoteHit) {
      return Handle_Detail(e, { symbol: quoteHit.symbol });
    }
    if (!Plutus_Rule_List.some((rule) => rule.reg.test(text))) return false;
    const parsed = Parse_Args(text);
    if (!parsed) {
      await Pheme?.quote?.(e, "没看懂这条币圈指令，可以发 #币圈帮助 看看支持的写法。");
      return true;
    }
    if (parsed.kind === "help") return Handle_Help(e);
    if (parsed.kind === "push") {
      if (parsed.action === "open") return Handle_Push_Open(e, parsed);
      if (parsed.action === "close") return Handle_Push_Close(e, parsed);
      return Handle_Push_List(e, parsed);
    }
    if (parsed.kind === "watch") {
      if (parsed.action === "add") return Handle_Watch_Add(e, parsed);
      if (parsed.action === "remove") return Handle_Watch_Remove(e, parsed);
      return Handle_Watch_List(e);
    }
    if (parsed.kind === "detail") return Handle_Detail(e, parsed);
    return Handle_Chart(e, parsed);
  };

  const start = async () => {
    if (disposed) return false;
    if (started) return true;
    started = true;
    currentGen = Moirai?.currentGen ?? currentGen;
    if (store && typeof store.Open === "function") await store.Open().catch(() => null);
    globalThis[Plutus_Runtime_Symbol] = PlutusSource;
    if (!pushTimer) {
      pushTimer = setInterval(() => {
        Push_Slot_Tick().catch(() => {});
      }, Math.max(15000, As_Number(Read_Config("Crypto_Push_Tick_Ms", Default_Push_Tick_Ms), Default_Push_Tick_Ms)));
      pushTimer.unref?.();
      Hestia?.registerStrong?.("Timer", pushRegId, pushTimer, () => clearInterval(pushTimer));
    }
    if (!purgeTimer) {
      purgeTimer = setInterval(() => {
        Purge_Once().catch(() => {});
      }, Purge_Check_Interval_Ms);
      purgeTimer.unref?.();
      Hestia?.registerStrong?.("Timer", purgeRegId, purgeTimer, () => clearInterval(purgeTimer));
    }
    return true;
  };

  const stop = async () => {
    const activePush = pushFlight;
    const activeRefresh = refreshFlight;
    started = false;
    if (pushTimer) {
      clearInterval(pushTimer);
      pushTimer = null;
    }
    if (purgeTimer) {
      clearInterval(purgeTimer);
      purgeTimer = null;
    }
    Hestia?.unregister?.(pushRegId);
    Hestia?.unregister?.(purgeRegId);
    if (activePush) await activePush;
    if (activeRefresh) await activeRefresh.catch(() => null);
    return true;
  };

  const syncGen = (generation) => {
    currentGen = generation ?? Moirai?.currentGen ?? currentGen;
    cache.clear();
    feed.resetHealth();
    Cooldown_Store.clear();
    return currentGen;
  };

  const commit = () => {
    if (disposed) return false;
    globalThis[Plutus_Runtime_Symbol] = PlutusSource;
    return true;
  };

  const dispose = async () => {
    if (disposed) return true;
    disposed = true;
    await stop();
    cache.clear();
    feed.resetHealth();
    Cooldown_Store.clear();
    Push_Fail_Log_Store.clear();
    if (globalThis[Plutus_Runtime_Symbol] === PlutusSource) delete globalThis[Plutus_Runtime_Symbol];
    if (ownsStore && typeof store?.Close === "function") await store.Close().catch(() => false);
    return true;
  };

  const terminate = dispose;

  class Controller extends plugin {
    constructor() {
      super({
        name: "『咕咕牛』数字加密货币",
        event: "message",
        priority: 44,
        rule: Plutus_Rule_List
      });
    }

    async Route(e) {
      const runtime = globalThis[Plutus_Runtime_Symbol];
      if (!runtime || typeof runtime.Dispatch !== "function") {
        await Pheme?.quote?.(e, "币圈行情还没准备好，稍后再试。");
        return true;
      }
      try {
        await runtime.Dispatch(e);
      } catch (err) {
        if (DocHub?.report) {
          await DocHub.report(e, "币圈行情指令", err, "", Hades).catch(() => {
            Hades?.E?.("币圈行情指令处理失败:", err);
          });
        } else {
          Hades?.E?.("币圈行情指令处理失败:", err);
        }
        await Pheme?.quote?.(e, "币圈行情这次没处理成功，稍后再试；一直这样的话，可以看看后台日志。");
      }
      return true;
    }
  }

  const PlutusSource = {
    instanceId,
    ownsStore,
    commit,
    start,
    stop,
    dispose,
    terminate,
    syncGen,
    Dispatch,
    Render_Chart,
    Render_Help,
    Build_View,
    Push_Slot_Tick,
    Purge_Once,
    feed,
    store,
    PluginClass: Controller,
    rules: Plutus_Rule_List,
    version: Host_Version
  };

  if (!globalThis[Plutus_Runtime_Symbol]) {
    globalThis[Plutus_Runtime_Symbol] = PlutusSource;
  }

  return PlutusSource;
}

export default { Plutus };
