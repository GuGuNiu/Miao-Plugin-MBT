import path from "node:path";
import { Feed, Quote_Name_Map } from "./Feed.js";
import { Parse_Args, Plutus_Rule_List, Coin_Quote_Match, Normalize_Symbol, isCryptoHashCommand } from "./Rule.js";
import { Plutus_Intent_Spec, Valid_Plutus_Intents, Write_Plutus_Intents } from "./IntentSpec.js";
import { Paint_Heat, Heat_Stage_Inset_Total } from "./Heat.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Is_Group_Manager } from "../infra/Primitives.js";
import { Fetch_News_List } from "../tyche/News.js";

const Disclaimer_Text = "仅供参考，不构成投资建议。";
const Chart_Size_Default = 700;
const Market_Size_Default = 660;
const Trend_TTL_Ms = 5 * 60 * 1000;
const Trend_Miss_TTL_Ms = 30 * 60 * 1000;
const Trend_Concurrency = 3;
const Transient_Map_Max = 256;
const Help_Size_Default = 920;
const Default_Top_N = 60;
const Default_Cmd_Cooldown_S = 15;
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
const L3_Read_Confidence = 0.78;
const L3_Write_Confidence = 0.85;
const L3_Miss_Max = 200;
const L3_Fallback_Text = "这条币圈指令没看懂，可以发 #币圈帮助 看看，或直接试 #币圈涨幅前50。";
const L3_Push_Action_Map = { push_open: "open", push_close: "close", push_list: "list" };

const Cooldown_Store = new Map();
const Push_Fail_Log_Store = new Map();

const Cooldown_Key = (e, scope) => scope + ":" + String(e?.group_id ?? "private") + ":" + String(e?.user_id ?? "private");

const Cooldown_Check = (key, seconds) => {
  const expireAt = Cooldown_Store.get(key) ?? 0;
  const now = Date.now();
  if (expireAt > now) return Math.ceil((expireAt - now) / 1000);
  if (seconds > 0) {
    if (Cooldown_Store.size >= Transient_Map_Max) {
      for (const [entryKey, ts] of Cooldown_Store.entries()) {
        if (ts <= now) Cooldown_Store.delete(entryKey);
      }
      while (Cooldown_Store.size >= Transient_Map_Max) {
        const oldest = Cooldown_Store.keys().next().value;
        if (oldest === undefined) break;
        Cooldown_Store.delete(oldest);
      }
    }
    Cooldown_Store.delete(key);
    Cooldown_Store.set(key, now + seconds * 1000);
  }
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
  if (Push_Fail_Log_Store.size >= Transient_Map_Max) {
    for (const [entryKey, ts] of Push_Fail_Log_Store.entries()) {
      if (now - ts >= Push_Fail_Log_Interval_Ms) Push_Fail_Log_Store.delete(entryKey);
    }
    while (Push_Fail_Log_Store.size >= Transient_Map_Max) {
      const oldest = Push_Fail_Log_Store.keys().next().value;
      if (oldest === undefined) break;
      Push_Fail_Log_Store.delete(oldest);
    }
  }
  Push_Fail_Log_Store.delete(cacheKey);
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

const Map_L3_Intent = (data, rawText) => {
  if (!data || !Valid_Plutus_Intents.has(data.intent)) return null;
  const intent = data.intent;
  if (intent === "help") return { kind: "help" };
  if (intent === "chart") {
    return {
      kind: "chart",
      sortBy: data.sortBy || "default",
      topN: data.topN || 0,
      symbols: Array.isArray(data.symbols) ? data.symbols.filter(Boolean) : []
    };
  }
  if (intent === "detail") {
    const rawSymbol = data.symbol || (Array.isArray(data.symbols) ? data.symbols[0] : "") || "";
    const symbol = Normalize_Symbol(rawSymbol);
    if (!symbol) return null;
    return { kind: "detail", symbol };
  }
  const action = L3_Push_Action_Map[intent];
  if (!action) return null;
  const groupId = String(data.groupId ?? "").trim();
  if (groupId) {
    if (!/^\d{5,12}$/.test(groupId)) return null;
    if (Write_Plutus_Intents.has(intent) && !String(rawText ?? "").replace(/\s+/g, "").includes(groupId)) return null;
  }
  return { kind: "push", action, groupId };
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
    Ananke = null,
    Nomos = null,
    AgentSource = null,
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

  const Render_Width = (sizeDefault = Chart_Size_Default) => Math.max(560, As_Number(Read_Config("Crypto_Render_Width", sizeDefault), sizeDefault));
  const Top_N = () => Math.min(Max_Row_Count, Math.max(1, As_Number(Read_Config("Crypto_Top_N", Default_Top_N), Default_Top_N)));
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
  const Handover_Of = () => (typeof ctx.getHandover === "function" ? ctx.getHandover() : null) ?? null;
  const Handover_TTL_Ms = 10 * 60 * 1000;
  const activeSlots = new Map();
  const inflightClaims = new Map();
  let pushAbort = null;
  let pushSerial = Promise.resolve();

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

  const Fetch_Quotes_Fresh = async () => {
    const scheduleResult = await Schedule_Net(async (meta) => {
      try {
        return await Run_Exclusive("Plutus:Quote:Refresh", Metis_Refresh_TTL_Ms, async () => {
          const result = await feed.Fetch_Quotes({ signal: meta?.signal ?? null });
          if (result.ok && result.quoteList.length > 0) {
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

  const Load_Quote_State = async (options = {}) => {
    if (refreshFlight) {
      return { status: "loading", quoteList: [], source: "none", sourceLabel: "加载中", latencyMs: 0, ageMs: 0, stale: false, delayed: false, waitedMs: 0, failedSources: [] };
    }
    refreshFlight = Promise.resolve().then(() => Fetch_Quotes_Fresh()).finally(() => {
      refreshFlight = null;
    });
    const fetched = await refreshFlight;
    if (fetched?.ok && Array.isArray(fetched.quoteList) && fetched.quoteList.length > 0) {
      const delayed = (fetched.waitedMs ?? 0) >= Backpressure_Delay_Ms || (fetched.latencyMs ?? 0) >= Delayed_Latency_Ms;
      return {
        status: delayed ? "delayed" : "ok",
        stateCode: delayed ? "delayed" : "",
        quoteList: fetched.quoteList,
        source: fetched.source,
        sourceLabel: fetched.sourceLabel ?? feed.sourceLabel(fetched.source),
        latencyMs: fetched.latencyMs ?? 0,
        ageMs: 0,
        stale: false,
        delayed,
        waitedMs: fetched.waitedMs ?? 0,
        failedSources: fetched.failedSources ?? []
      };
    }
    const kind = fetched?.kind ?? fetched?.errorKind ?? "hermes_failed";
    const waitedMs = fetched?.waitedMs ?? 0;
    const delayReason = waitedMs >= Backpressure_Delay_Ms ? "backpressure" : kind;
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
      stale: false,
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

  const Smooth_Interior = (values) => {
    const count = values.length;
    if (count < 4) return values;
    return values.map((val, idx) => {
      if (idx === 0 || idx === count - 1) return val;
      return values[idx - 1] * 0.2 + val * 0.6 + values[idx + 1] * 0.2;
    });
  };

  const Trend_Of = (closeList) => {
    if (!Array.isArray(closeList) || closeList.length < 2) {
      return { hasTrend: false, trendPath: "", trendArea: "", trendEndX: 0, trendEndY: 0, trendBaseY: 36 };
    }
    const smoothed = Smooth_Interior(closeList);
    const min = Math.min(...smoothed);
    const max = Math.max(...smoothed);
    const span = max - min || 1;
    const count = smoothed.length;
    const scaleX = (index) => 6 + (index / (count - 1)) * 228;
    const scaleY = (value) => 62 - ((value - min) / span) * 52;
    const points = smoothed.map((value, index) => ({ x: scaleX(index), y: scaleY(value) }));
    const secants = [];
    for (let i = 0; i < count - 1; i += 1) {
      const dx = points[i + 1].x - points[i].x || 1;
      secants.push((points[i + 1].y - points[i].y) / dx);
    }
    const tangents = new Array(count).fill(0);
    tangents[0] = secants[0];
    tangents[count - 1] = secants[count - 2];
    for (let i = 1; i < count - 1; i += 1) {
      const prev = secants[i - 1];
      const next = secants[i];
      if (prev === 0 || next === 0 || prev * next <= 0) {
        tangents[i] = 0;
      } else {
        tangents[i] = (2 * prev * next) / (prev + next);
      }
    }
    for (let i = 0; i < count - 1; i += 1) {
      const delta = secants[i];
      if (delta === 0) {
        tangents[i] = 0;
        tangents[i + 1] = 0;
        continue;
      }
      const alpha = tangents[i] / delta;
      const beta = tangents[i + 1] / delta;
      const sq = alpha * alpha + beta * beta;
      if (sq > 9) {
        const tau = 3 / Math.sqrt(sq);
        tangents[i] = tau * alpha * delta;
        tangents[i + 1] = tau * beta * delta;
      }
    }
    const cmdList = ["M" + points[0].x.toFixed(1) + " " + points[0].y.toFixed(1)];
    for (let i = 0; i < count - 1; i += 1) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const thirdDx = (p1.x - p0.x) / 3;
      const c1x = p0.x + thirdDx;
      const c1y = Math.max(4, Math.min(68, p0.y + thirdDx * tangents[i]));
      const c2x = p1.x - thirdDx;
      const c2y = Math.max(4, Math.min(68, p1.y - thirdDx * tangents[i + 1]));
      cmdList.push("C" + c1x.toFixed(1) + " " + c1y.toFixed(1) + " " + c2x.toFixed(1) + " " + c2y.toFixed(1) + " " + p1.x.toFixed(1) + " " + p1.y.toFixed(1));
    }
    const trendPath = cmdList.join(" ");
    const lastPoint = points[count - 1];
    return {
      hasTrend: true,
      trendPath,
      trendArea: trendPath + " L" + lastPoint.x.toFixed(1) + " 66 L6 66 Z",
      trendEndX: Number(lastPoint.x.toFixed(1)),
      trendEndY: Number(lastPoint.y.toFixed(1)),
      trendBaseY: Number(scaleY(smoothed[0]).toFixed(1))
    };
  };

  const Intraday_Series_Map = async (quoteList) => {
    const map = new Map();
    const symbolList = [...new Set((Array.isArray(quoteList) ? quoteList : []).map((q) => String(q?.symbol ?? "").toUpperCase()).filter(Boolean))];
    if (symbolList.length === 0) return map;
    const storedMap = store && typeof store.PL_Kline_Series === "function"
      ? await store.PL_Kline_Series(symbolList, { hours: 24, ttlMs: Trend_TTL_Ms, missTtlMs: Trend_Miss_TTL_Ms }).catch(() => new Map())
      : new Map();
    const pendingList = [];
    for (const symbol of symbolList) {
      const hit = storedMap.get(symbol);
      if (hit && hit.closeList.length > 1) map.set(symbol, hit.closeList);
      if (!hit || !hit.fresh) pendingList.push(symbol);
    }
    for (let index = 0; index < pendingList.length; index += Trend_Concurrency) {
      await Promise.all(
        pendingList.slice(index, index + Trend_Concurrency).map(async (symbol) => {
          const result = await feed.Fetch_Kline(symbol).catch(() => ({ ok: false, kind: "network_error", series: [] }));
          const series = result.ok ? result.series : [];
          const closeList = series.map((row) => Number(row.price)).filter((price) => Number.isFinite(price) && price > 0);
          if (closeList.length > 1) {
            map.set(symbol, closeList);
            if (store && typeof store.PL_Kline_Upsert === "function") {
              await store.PL_Kline_Upsert(symbol, series, { source: result.source, fetchedAt: Date.now() }).catch(() => false);
            }
          } else if (result.kind === "empty" || result.kind === "http_status" || result.kind === "invalid_symbol") {
            if (store && typeof store.PL_Kline_Upsert === "function") {
              await store.PL_Kline_Upsert(symbol, [], { miss: true, fetchedAt: Date.now() }).catch(() => false);
            }
          }
        })
      );
    }
    return map;
  };

  const Format_Cny = (usdValue, fx) => {
    const numeric = Number(usdValue);
    const rate = Number(fx?.rate);
    if (!Number.isFinite(numeric) || !Number.isFinite(rate) || rate <= 0) return "--";
    return Format_Compact(numeric * rate);
  };

  const FX_Pref_Caliber = () => {
    const raw = String(Read_Config("Crypto_FX_Caliber", "market")).trim().toLowerCase();
    if (raw === "central_parity" || raw === "pboc" || raw === "chinamoney") return "central_parity";
    if (raw === "reference") return "reference";
    return "market";
  };

  const FX_Spec_Map = () => new Map(feed.fxSourceList.map((spec) => [spec.id, spec]));

  const News_Adapter = {
    Request: (url, headers, init) => feed.Request_Raw(url, headers, { method: init?.method, timeout: init?.timeout })
  };

  const News_Title_Filter = /比特币|BTC|加密|以太坊|ETH|数字资产|稳定币|Web3|币安|OKX/i;

  const Load_Crypto_News = async (hit) => {
    const symbol = String(hit?.symbol || "BTC").trim();
    const queries = [...new Set([symbol, "BTC", "以太坊", "加密货币", "数字资产"])];
    const context = { feed: News_Adapter, timeoutMs: 8000 };
    const lists = await Promise.all(
      queries.map((kw) => Fetch_News_List(context.feed, { marketId: "cn", name: kw, limit: 30, timeoutMs: 8000 }).catch(() => []))
    );
    const merged = [];
    const seen = new Set();
    for (const list of lists) {
      for (const item of Array.isArray(list) ? list : []) {
        const title = String(item?.title || "").trim();
        if (!title || seen.has(title) || !News_Title_Filter.test(title)) continue;
        seen.add(title);
        merged.push({ dateText: String(item.dateText || "").trim(), title, source: String(item.source || "").trim() });
      }
    }
    const dayNum = (d) => {
      const m = /^(\d{2})-(\d{2})$/.exec(d);
      return m ? Number(m[1]) * 100 + Number(m[2]) : 0;
    };
    merged.sort((a, b) => {
      const aLong = a.title.length > 48 ? 1 : 0;
      const bLong = b.title.length > 48 ? 1 : 0;
      if (aLong !== bLong) return aLong - bLong;
      return dayNum(b.dateText) - dayNum(a.dateText);
    });
    return merged.slice(0, 10);
  };

  const Load_Fx_Rate = async () => {
    const now = Date.now();
    const pref = FX_Pref_Caliber();
    const fallbackOrder = pref === "central_parity" ? ["market", "reference"] : pref === "reference" ? ["market", "central_parity"] : ["reference", "central_parity"];
    const specById = FX_Spec_Map();
    const readCachedCaliber = async (caliber) => {
      if (!store || typeof store.Pl_Fx_Rate_Get !== "function") return null;
      const cached = await store.Pl_Fx_Rate_Get("USD", "CNY", { caliber, now }).catch(() => null);
      const rate = Number(cached?.rate);
      if (!cached || !Number.isFinite(rate) || rate <= 0) return null;
      const spec = specById.get(String(cached.source ?? "")) || {};
      return { ...spec, ...cached, ok: true, rate, caliber: cached.caliber || spec.caliber || caliber };
    };
    const saveFx = async (fetched) => {
      if (!store || typeof store.Pl_Fx_Rate_Upsert !== "function") return;
      await store
        .Pl_Fx_Rate_Upsert({
          base: "USD",
          quote: "CNY",
          rate: fetched.rate,
          source: String(fetched.source ?? ""),
          caliber: String(fetched.caliber ?? ""),
          fetched_at: fetched.fetchedAt || now,
          expires_at: now + fetched.ttlMs
        })
        .catch(() => false);
    };
    const primaryHit = await readCachedCaliber(pref);
    if (primaryHit) return { ...primaryHit, isFallback: false };
    const primaryFetched = await feed.Fetch_Fx_Rate({ calibers: [pref] }).catch(() => ({ ok: false }));
    if (primaryFetched?.ok && Number.isFinite(Number(primaryFetched.rate)) && Number(primaryFetched.rate) > 0) {
      await saveFx(primaryFetched);
      return { ...primaryFetched, isFallback: false };
    }
    for (const cal of fallbackOrder) {
      const fbFetched = await feed.Fetch_Fx_Rate({ calibers: [cal] }).catch(() => ({ ok: false }));
      if (fbFetched?.ok && Number.isFinite(Number(fbFetched.rate)) && Number(fbFetched.rate) > 0) {
        await saveFx(fbFetched);
        return { ...fbFetched, isFallback: true };
      }
    }
    for (const cal of fallbackOrder) {
      const fbCached = await readCachedCaliber(cal);
      if (fbCached) return { ...fbCached, isFallback: true };
    }
    return { ok: false, rate: NaN, isFallback: false };
  };

  const FX_View_Of = (fx) => {
    const valid = Number.isFinite(fx?.rate) && fx.rate > 0;
    const fxCaliber = valid ? String(fx.caliber || "") : "";
    const fxCaliberLabel = valid ? String(fx.caliberLabel || (fxCaliber === "central_parity" ? "央行中间价" : fxCaliber === "reference" ? "人民币参考汇率" : "人民币市场汇率")) : "";
    const fxShortLabel = valid ? (fxCaliber === "central_parity" ? "央行中间价" : fxCaliber === "reference" ? "参考汇率" : "市场汇率") : "";
    const fxSourceLabel = valid ? String(fx.label || fx.sourceLabel || fx.source || "") : "";
    const fetchedAt = Number(fx?.fetched_at ?? fx?.fetchedAt) || 0;
    return {
      fxLabel: fxCaliberLabel,
      fxRateText: valid ? fx.rate.toFixed(4) : "--",
      fxCaliber,
      fxCaliberLabel,
      fxShortLabel,
      fxSourceLabel,
      fxUpdatedText: valid && fetchedAt > 0 ? Format_Clock(fetchedAt) : "",
      fxIsFallback: valid ? Boolean(fx.isFallback) : false
    };
  };

  const Row_With_Trend = (quote, row, seriesMap, index, fx) => {
    const closeList = [...(seriesMap.get(quote.symbol) ?? [])];
    const price = Number(quote.price);
    if (Number.isFinite(price) && closeList[closeList.length - 1] !== price) closeList.push(price);
    return {
      ...row,
      indexText: "r" + index,
      ...Trend_Of(closeList),
      priceCnyText: Format_Cny(quote.price, fx),
      amountCnyText: Format_Cny(quote.amount, fx),
      marketCapCnyText: Format_Cny(quote.marketCap, fx)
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

  const Build_View = async (options = {}) => {
    const mode = options.mode || "market";
    const state = await Load_Quote_State();
    if (state.status === "loading") return { ok: false, empty: true, reason: "loading", message: "正在获取行情，稍等一下。" };
    if (state.quoteList.length === 0) {
      return { ok: false, empty: true, reason: state.stateCode || "empty", stateKind: state.stateKind || "", message: "暂时没有拿到行情数据，稍后再试。" };
    }
    if (mode === "detail") {
      const symbol = Normalize_Symbol(options.symbol || options.symbols?.[0] || "");
      const hit = state.quoteList.find((quote) => quote.symbol === symbol);
      if (!hit) {
        return { ok: false, empty: true, reason: "missing_symbol", missingSymbol: symbol, message: "没找到这个币种的行情，看看币种代码对不对，形如 BTC 或 ETH。" };
      }
      const [seriesMap, fx, newsList] = await Promise.all([Intraday_Series_Map([hit]), Load_Fx_Rate(), Load_Crypto_News(hit)]);
      const row = Row_With_Trend(hit, Row_Of(hit), seriesMap, 0, fx);
      const amplitude = Number(hit.open) > 0 ? ((Number(hit.high) - Number(hit.low)) / Number(hit.open)) * 100 : NaN;
      const summary = Build_Summary(state.quoteList);
      const viewProps = {
        ...Phase_Of(state.delayed ? "delayed" : "ok"),
        ...FX_View_Of(fx),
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
          amplitudeText: Number.isFinite(amplitude) && amplitude >= 0 ? amplitude.toFixed(2) + "%" : "--",
          range: Range_Of(hit)
        },
        rows: [row],
        newsList,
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
        return { ok: false, empty: true, reason: "missing_symbol", message: "这些币种暂时没取到行情，换个币种代码再试试。" };
      }
      quoteList = picked;
    }
    const sorted = Sort_Quotes(quoteList, options.sortBy || "default");
    const limit = options.topN && options.topN > 0 ? Math.min(Max_Row_Count, options.topN) : Top_N();
    const visibleQuotes = sorted.slice(0, limit);
    const [seriesMap, fx] = await Promise.all([Intraday_Series_Map(visibleQuotes), Load_Fx_Rate()]);
    const visibleList = visibleQuotes.map((quote, index) => Row_With_Trend(quote, Row_Of(quote), seriesMap, index, fx));
    const summary = Build_Summary(sorted);
    const heroQuote = quoteList.find((quote) => quote.symbol === "BTC") ?? visibleQuotes[0];
    const viewProps = {
      ...Phase_Of(state.delayed ? "delayed" : "ok"),
      ...FX_View_Of(fx),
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
      heat: Heat_Of(visibleQuotes, Render_Width(Market_Size_Default)),
      sourceLabel: state.sourceLabel,
      latencyMs: state.latencyMs,
      updatedText: Format_Clock(quoteList[0]?.ts ?? Date.now()),
      disclaimer: Disclaimer_Text,
      width: Render_Width(Market_Size_Default),
      sortBy: options.sortBy || "default"
    };
    return { ok: true, viewProps };
  };

  const Render_Shot = async (businessName, tplName, viewProps, signal = null) => {
    if (typeof Morpheus?.shot !== "function") return { ok: false, reason: "no_morpheus" };
    try {
      const buffer = await Morpheus.shot(businessName, {
        tplName,
        data: viewProps,
        width: viewProps.width,
        logger: Hades,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true,
        ...(signal ? { signal } : {})
      });
      if (!buffer) return { ok: false, reason: "render" };
      return { ok: true, buffer, viewProps };
    } catch (err) {
      if (signal?.aborted || err?.name === "AbortError" || err?.code === "ABORT_ERR" || err?.code === "E_Safepoint_Abort") return { ok: false, reason: "aborted" };
      Hades?.E?.("行情面板渲染失败:", err);
      return { ok: false, reason: "render", error: err };
    }
  };

  const Render_Chart = async (options = {}) => {
    const built = await Build_View(options);
    if (!built.ok) return built;
    const result = await Render_Shot("Plutus-" + (options.mode || "market"), "tools/crypto_market.html", built.viewProps, options.signal ?? null);
    if (!result.ok) return result;
    return { ...result, missingSymbol: built.missingSymbol || "" };
  };

  const Render_Help = async () => {
    const viewProps = {
      disclaimer: Disclaimer_Text,
      topN: Top_N(),
      pushTimes: Read_Config("Crypto_Push_Times", Default_Push_Times),
      sources: feed.sourceList.map((id) => feed.sourceLabel(id)),
      width: Help_Size_Default
    };
    const result = await Render_Shot("Plutus-Help", "help/crypto_help.html", viewProps);
    if (!result.ok) return result;
    return result;
  };

  const Reply_Build_Failure = async (e, result, opName) => {
    if (result.empty) {
      await Pheme?.send?.(e, result.message || "暂时没有拿到行情，稍后再试。");
      return true;
    }
    if (DocHub?.report) {
      try {
        await DocHub.report(e, opName, new Error(String(result.reason ?? "渲染失败")), result.stateKind || "", Hades);
      } catch (reportErr) {
        Hades?.E?.(opName + "执行失败:", reportErr);
      }
      return true;
    }
    Hades?.E?.(opName + ":" + String(result.reason ?? "渲染失败"));
    return true;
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
    if (!result.ok) return Reply_Build_Failure(e, result, "币圈行情");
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
    if (!result.ok) return Reply_Build_Failure(e, result, "币圈单币详情");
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

  const Push_Deliver = async (slot, day, seg, targetList, options = {}) => {
    const signal = options?.signal ?? null;
    let sentCount = 0;
    let failedCount = 0;
    for (let index = 0; index < targetList.length; index += 1) {
      if (signal?.aborted) break;
      const target = targetList[index];
      const groupId = target.startsWith("g:") ? target.slice(2) : target;
      const claimed = typeof store.Pl_Push_Claim === "function" ? await store.Pl_Push_Claim(target, slot, day).catch(() => false) : true;
      if (!claimed) continue;
      const claimKey = `${target}|${slot}|${day}`;
      inflightClaims.set(claimKey, { target, slot, day });
      if (signal?.aborted) {
        if (typeof store.Pl_Push_Release === "function") await store.Pl_Push_Release(target, slot, day).catch(() => false);
        inflightClaims.delete(claimKey);
        break;
      }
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
      inflightClaims.delete(claimKey);
      if (targetList.length > 1 && index < targetList.length - 1 && common?.sleep) {
        const jitter = 100 + Math.floor(Math.random() * 201);
        await common.sleep(jitter);
      }
    }
    if (failedCount > 0 && !signal?.aborted) Hades.W(`币圈行情推送失败: ${slot} (成功 ${sentCount} 个, 失败 ${failedCount} 个)`);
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
    const roundAbort = new AbortController();
    pushAbort = roundAbort;
    try {
      for (const item of dueList) {
        if (!started || disposed || roundAbort.signal.aborted) break;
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
        activeSlots.set(item.slotKey, { slot: item.slot, day, slotKey: item.slotKey });
        const rendered = await Render_Chart({ mode: "market", topN: Max_Row_Count, signal: roundAbort.signal });
        if (!rendered.ok || !rendered.buffer) {
          if (roundAbort.signal.aborted || Handover_Of()?.isParking?.()) break;
          activeSlots.delete(item.slotKey);
          if (Push_Fail_Log_Allowed(item.slot, rendered.reason || "render")) Hades.W(`币圈行情图生成失败: ${item.slot}`);
          if (typeof store?.Pl_Push_State_Save === "function") await store.Pl_Push_State_Save(item.slot, { last_push: String(stateRow?.last_push ?? ""), last_fail: rendered.reason || "render", last_fail_at: Date.now() }).catch(() => false);
          continue;
        }
        const seg = MiaoPluginMBT?.ToImgSeg?.(rendered.buffer);
        if (!seg) {
          activeSlots.delete(item.slotKey);
          continue;
        }
        const sentCount = await Push_Deliver(item.slot, day, seg, targetList, { signal: roundAbort.signal });
        if (roundAbort.signal.aborted || Handover_Of()?.isParking?.()) break;
        const pendingLeft = typeof store?.Pl_Push_Pending === "function" ? await store.Pl_Push_Pending(item.slot, day).catch(() => 0) : 0;
        activeSlots.delete(item.slotKey);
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
      if (pushAbort === roundAbort) pushAbort = null;
      pushBusy = false;
      settle();
      if (pushFlight === flight) pushFlight = null;
    }
  };

  const Purge_Core = async (now = new Date()) => {
    const dayText = now.toISOString().slice(0, 10);
    if (dayText === lastPurgeDay) return false;
    lastPurgeDay = dayText;
    if (!store || typeof store.Pl_Purge !== "function") return false;
    await store.Pl_Purge({ dailyKeepDays: As_Number(Read_Config("Crypto_Quote_Daily_Keep_D", 60), 60), receiptKeepDays: 30 }).catch(() => 0);
    return true;
  };

  const Purge_Once = async (now = new Date()) => {
    const dayText = now.toISOString().slice(0, 10);
    if (dayText === lastPurgeDay) return false;
    if (!store || typeof store.Pl_Purge !== "function") return false;
    const scheduleBg = Cerberus?.getInstance?.()?.schedule;
    if (typeof scheduleBg === "function") {
      try {
        return await scheduleBg({ channel: "periodic_bg", priority: "P3", orderingKey: "plutus:purge", kind: "plutus_purge" }, () => Purge_Core(now));
      } catch (err) {
        if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError") return false;
        throw err;
      }
    }
    return Purge_Core(now);
  };

  let cachedAgent = null;
  let cachedAgentVersion = null;
  const l3InflightMap = new Map();
  const l3MissCache = new Map();

  const Current_Agent_Version = () => {
    const snap = HotModule?.snapshot?.()?.agents;
    if (!snap) return null;
    return `${snap.gen ?? 0}:${snap.moiraiGen ?? 0}:${snap.reloadSeq ?? 0}:${snap.path ?? ""}`;
  };

  const Resolve_Agent = async () => {
    if (typeof AgentSource === "function") {
      try {
        return await AgentSource();
      } catch {
        return null;
      }
    }
    if (!HotModule?.load) return null;
    const version = Current_Agent_Version() ?? "static";
    if (cachedAgent && version === cachedAgentVersion) return cachedAgent;
    try {
      const mod = await HotModule.load("agents");
      const factory = mod?.Agent ?? mod?.default?.Agent;
      if (typeof factory !== "function") {
        cachedAgent = null;
        cachedAgentVersion = null;
        return null;
      }
      cachedAgent?.dispose?.();
      cachedAgent = factory({ Ananke, Nomos, Hermes, Cerberus, getCore: () => MiaoPluginMBT });
      cachedAgentVersion = version;
      return cachedAgent;
    } catch {
      cachedAgent = null;
      cachedAgentVersion = null;
      return null;
    }
  };

  const Execute_Parsed = async (e, parsed) => {
    if (parsed.kind === "help") return Handle_Help(e);
    if (parsed.kind === "push") {
      if (parsed.action === "open") return Handle_Push_Open(e, parsed);
      if (parsed.action === "close") return Handle_Push_Close(e, parsed);
      return Handle_Push_List(e, parsed);
    }
    if (parsed.kind === "detail") return Handle_Detail(e, parsed);
    return Handle_Chart(e, parsed);
  };

  const Store_L3_Miss = (cacheKey, missTtlMs) => {
    if (missTtlMs <= 0) return;
    while (l3MissCache.size >= L3_Miss_Max) {
      const oldest = l3MissCache.keys().next().value;
      if (oldest === undefined) break;
      l3MissCache.delete(oldest);
    }
    l3MissCache.delete(cacheKey);
    l3MissCache.set(cacheKey, Date.now() + missTtlMs);
  };

  const Reply_L3_Fallback = async (e, reason = "") => {
    Hades?.D?.(String(reason || "fallback"));
    if (typeof Pheme?.quote === "function") await Pheme.quote(e, L3_Fallback_Text);
    else await e?.reply?.(L3_Fallback_Text);
    return true;
  };

  const Resolve_L3 = async (e, rawText) => {
    const trimmed = String(rawText ?? "").trim();
    if (!isCryptoHashCommand(trimmed)) return false;
    const cacheKey = trimmed.toLowerCase();
    const missTtlMs = Math.max(0, As_Number(Read_Config("Crypto_L3_Miss_S", 5), 5)) * 1000;
    if (As_Number(l3MissCache.get(cacheKey), 0) > Date.now()) return Reply_L3_Fallback(e, "miss_cache");
    l3MissCache.delete(cacheKey);

    let inflight = l3InflightMap.get(cacheKey);
    if (!inflight) {
      const runVerdict = async () => {
        const agent = await Resolve_Agent();
        if (typeof agent?.classifyIntent !== "function") return { kind: "fallback", reason: "no_agent" };
        try {
          const res = await agent.classifyIntent(Plutus_Intent_Spec, trimmed, { confidenceThreshold: L3_Read_Confidence, logger: Hades });
          const data = res?.data;
          const threshold = data && Write_Plutus_Intents.has(data.intent) ? L3_Write_Confidence : L3_Read_Confidence;
          const accepted = Boolean(
            res?.ok &&
              data &&
              Valid_Plutus_Intents.has(data.intent) &&
              data.intent !== "none" &&
              Number.isFinite(Number(data.confidence)) &&
              Number(data.confidence) >= threshold
          );
          if (!accepted) return { kind: "fallback", reason: String(res?.reason ?? "low_confidence") };
          return { kind: "ok", data };
        } catch (err) {
          return { kind: "throw", error: err };
        }
      };
      const pending = runVerdict().finally(() => {
        if (l3InflightMap.get(cacheKey) === pending) l3InflightMap.delete(cacheKey);
      });
      l3InflightMap.set(cacheKey, pending);
      inflight = pending;
    }

    const verdict = await inflight;
    if (verdict.kind === "throw") throw verdict.error;
    if (verdict.kind === "ok") {
      const parsed = Map_L3_Intent(verdict.data, trimmed);
      if (parsed) return Execute_Parsed(e, parsed);
      Store_L3_Miss(cacheKey, missTtlMs);
      return Reply_L3_Fallback(e, "unmapped");
    }
    Store_L3_Miss(cacheKey, missTtlMs);
    return Reply_L3_Fallback(e, verdict.reason);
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
    if (parsed) return Execute_Parsed(e, parsed);
    return Resolve_L3(e, text);
  };

  const Push_Release_Orphans = async (slot, day) => {
    if (!store || typeof store.Pl_Push_Sub_List !== "function") return;
    const subList = await store.Pl_Push_Sub_List().catch(() => []);
    for (const row of Array.isArray(subList) ? subList : []) {
      if (Number(row.enabled) !== 1) continue;
      if (typeof store.Pl_Push_Release === "function") await store.Pl_Push_Release(String(row.target), slot, day).catch(() => false);
    }
  };

  const Run_Resume_Serial = async (taskFn) => {
    const next = pushSerial.then(async () => {
      while (pushBusy && pushFlight) await pushFlight.catch(() => {});
      if (!started || disposed) return false;
      pushBusy = true;
      let settleFlight = null;
      const flight = new Promise((resolve) => {
        settleFlight = resolve;
      });
      pushFlight = flight;
      try {
        return await taskFn();
      } finally {
        pushBusy = false;
        settleFlight();
        if (pushFlight === flight) pushFlight = null;
      }
    });
    pushSerial = next.catch(() => false);
    return await next.catch(() => false);
  };

  const Resume_Slot_Push = async (payload = {}) => {
    if (!started || disposed) return false;
    if (!Config_Bool("Crypto_Enabled", true)) return false;
    const slot = String(payload.slot || "");
    const day = String(payload.day || "");
    if (!slot || !day) return false;
    if (Beijing_Day(Date.now()) !== day) return false;
    const stateRow = typeof store?.Pl_Push_State_Get === "function" ? await store.Pl_Push_State_Get(slot).catch(() => null) : null;
    if (String(stateRow?.last_push ?? "") === day) return true;
    await Push_Release_Orphans(slot, day);
    const targetList = await Push_Target_List(slot, day);
    if (targetList.length === 0) return false;
    const roundAbort = new AbortController();
    const previousAbort = pushAbort;
    pushAbort = roundAbort;
    try {
      const rendered = await Render_Chart({ mode: "market", topN: Max_Row_Count, signal: roundAbort.signal });
      if (!rendered.ok || !rendered.buffer) {
        if (roundAbort.signal.aborted) return false;
        if (Push_Fail_Log_Allowed(slot, rendered.reason || "render")) Hades.W(`币圈行情图生成失败: ${slot}`);
        if (typeof store?.Pl_Push_State_Save === "function") await store.Pl_Push_State_Save(slot, { last_push: String(stateRow?.last_push ?? ""), last_fail: rendered.reason || "render", last_fail_at: Date.now() }).catch(() => false);
        return false;
      }
      const seg = MiaoPluginMBT?.ToImgSeg?.(rendered.buffer);
      if (!seg) return false;
      const sentCount = await Push_Deliver(slot, day, seg, targetList, { signal: roundAbort.signal });
      const pendingLeft = typeof store?.Pl_Push_Pending === "function" ? await store.Pl_Push_Pending(slot, day).catch(() => 0) : 0;
      if (pendingLeft === 0) {
        if (typeof store?.Pl_Push_State_Save === "function") await store.Pl_Push_State_Save(slot, { last_push: day, last_fail: "", last_fail_at: 0 }).catch(() => false);
        lastPushSlot = String(payload.slotKey || `${day}|${slot}`);
        return true;
      }
      if (roundAbort.signal.aborted) return false;
      if (Push_Fail_Log_Allowed(slot, "send")) Hades.W(`币圈行情推送未完成: ${slot} (成功 ${sentCount} 个, 共 ${targetList.length} 个)`);
      if (typeof store?.Pl_Push_State_Save === "function") await store.Pl_Push_State_Save(slot, { last_push: String(stateRow?.last_push ?? ""), last_fail: "send", last_fail_at: Date.now() }).catch(() => false);
      return false;
    } finally {
      if (pushAbort === roundAbort) pushAbort = previousAbort;
    }
  };

  const Take_Parked_Pushes = async () => {
    const Handover = Handover_Of();
    const items = Handover?.take?.("plutus_push") ?? [];
    for (const item of items) {
      if (!started || disposed) return;
      await Run_Resume_Serial(() => Resume_Slot_Push(item?.payload || {}));
    }
    const refreshItems = Handover?.take?.("plutus_refresh") ?? [];
    if (refreshItems.length > 0 && started && !disposed) void Load_Quote_State().catch(() => null);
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
    if (typeof store?.Register_Pruner === "function") {
      store.Register_Pruner("plutus", (nowDate) => Purge_Core(nowDate));
    } else if (!purgeTimer) {
      purgeTimer = setInterval(() => {
        Purge_Once().catch(() => {});
      }, Purge_Check_Interval_Ms);
      purgeTimer.unref?.();
      Hestia?.registerStrong?.("Timer", purgeRegId, purgeTimer, () => clearInterval(purgeTimer));
    }
    setImmediate(() => {
      void Take_Parked_Pushes().catch(() => {});
    });
    return true;
  };

  const stop = async () => {
    const activePush = pushFlight;
    const activeRefresh = refreshFlight;
    const Handover = Handover_Of();
    if (Handover?.isParking?.()) {
      const today = Beijing_Day(Date.now());
      for (const record of [...activeSlots.values()]) {
        if (record.day !== today) continue;
        try {
          Handover.park("plutus_push", `${record.slot}:${record.day}`, { slot: record.slot, day: record.day, slotKey: record.slotKey, savedAt: Date.now() }, { ttlMs: Handover_TTL_Ms });
        } catch {}
      }
      if (activeRefresh) {
        try {
          Handover.park("plutus_refresh", "quote", { savedAt: Date.now() }, { ttlMs: Handover_TTL_Ms });
        } catch {}
      }
    }
    started = false;
    try {
      pushAbort?.abort("Plutus_Stop");
    } catch {}
    if (pushTimer) {
      clearInterval(pushTimer);
      pushTimer = null;
    }
    store?.Register_Pruner?.("plutus", null);
    if (purgeTimer) {
      clearInterval(purgeTimer);
      purgeTimer = null;
    }
    Hestia?.unregister?.(pushRegId);
    Hestia?.unregister?.(purgeRegId);
    if (activePush) await activePush;
    if (activeRefresh) await activeRefresh.catch(() => null);
    for (const claim of [...inflightClaims.values()]) {
      if (typeof store?.Pl_Push_Release === "function") await store.Pl_Push_Release(claim.target, claim.slot, claim.day).catch(() => false);
    }
    inflightClaims.clear();
    activeSlots.clear();
    return true;
  };

  const syncGen = (generation) => {
    currentGen = generation ?? Moirai?.currentGen ?? currentGen;
    l3InflightMap.clear();
    l3MissCache.clear();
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
    cachedAgent?.dispose?.();
    cachedAgent = null;
    cachedAgentVersion = null;
    l3InflightMap.clear();
    l3MissCache.clear();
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
