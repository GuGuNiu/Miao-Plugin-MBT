import path from "node:path";
import { Market } from "./Market.js";
import { Session, Local_Parts } from "./Session.js";
import { Feed, Prefix_Code, Prefix_Code_Us, Prefix_Code_Hk } from "./Feed.js";
import { Atlas } from "./Atlas.js";
import { Universe } from "./Universe.js";
import { Tree } from "./Tree.js";
import { Layout } from "./Layout.js";
import { Painter } from "./Painter.js";
import { Deck } from "./Deck.js";
import { Watch } from "./Watch.js";
import { CowStore } from "../infra/CowStore.js";
import { Tyche_Rule_List, Parse_Args, Normalize_Code, Strip_Tyche_Filler, Parse_Detail_Candidate, Resolve_Prefix, isStockHashCommand } from "./Rule.js";
import { Tyche_Intent_Spec, Write_Tyche_Intents, Valid_Tyche_Intents } from "./IntentSpec.js";
import { Build_Detail_View } from "./Detail.js";
import { Fetch_Sector_News } from "./News.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Is_Group_Manager } from "../infra/Primitives.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Hydrate_Avatar_Image } from "../gitnotice/MediaHydrator.js";

const Avatar_Base_Url = Unseal_Text(["eN8cWD60n7pKPCW", "l_souDj9AcSg1Ce", "q7bzBZElvDZ4w"]);

const Alias_Pattern = /^#(?:股票大盘|华尔街之狼|大盘|港股|美股|dp(?![a-zA-Z]))\s*/i;
const L3_Min_Confidence = 0.78;
const L3_Write_Confidence = 0.85;
const L3_Miss_Max = 200;
const Purge_Check_Interval_Ms = 30 * 60 * 1000;
const Disclaimer_Text = "数据仅供参考，不构成投资建议";
const Chart_Size_Default = 1048;
const Watch_Size_Default = 680;
const Watch_Wide_Default = 900;
const Watch_Spacious_Max = 8;
const Watch_Dual_Max = 24;
const Watch_Kline_Concurrency = 6;
const Detail_Size_Default = 820;
const Help_Size_Default = 920;
const Chart_Ratio = 1.32;
const Chart_Inset_Total = 36;
const Sector_News_Sector_Max = 4;
const Sector_News_Other_Name = "其他";
const Push_Tick_Default_Ms = 60000;
const Push_Delay_Default_Min = 3;
const Push_Window_Default_Min = 120;
const Push_Group_Max_Default = 40;
const Push_Group_Jitter_Min_Ms = 100;
const Push_Group_Jitter_Max_Ms = 300;
const Push_Jitter_Max_Default_Ms = 15 * 60 * 1000;
const Push_Retry_Base_Ms = 30000;
const Prewarm_Jitter_Max_Default_Ms = 5 * 60 * 1000;
const Push_Fail_Log_Interval_Ms = 600000;
const Metis_Quote_TTL_Ms = 20000;
const Metis_Atlas_TTL_Ms = 60000;
const Metis_Warm_TTL_Ms = 15000;

const Cooldown_Store_Max = 1000;
const Push_Fail_Log_Max = 200;
const Cooldown_Store = new Map();

const Push_Fail_Log_Store = new Map();

const Cooldown_Key = (e, scope) => scope + ":" + String(e?.group_id ?? "private") + ":" + String(e?.user_id ?? "private");

const isL3ParamSafe = (data = {}, rawText = "") => {
  const compactRaw = String(rawText ?? "").replace(/\s+/g, "").toLowerCase();
  if (data.intent === "watch_add" || data.intent === "watch_remove") {
    if (!Array.isArray(data.tokenList) || data.tokenList.length === 0 || data.tokenList.length > 20) return false;
    for (const token of data.tokenList) {
      if (typeof token !== "string" || !token || token.length > 20 || /^(?:全部|所有|all)$/i.test(token)) return false;
      if (!compactRaw.includes(token.toLowerCase())) return false;
    }
  }
  if (data.intent === "push_open" || data.intent === "push_close") {
    const groupId = String(data.groupId ?? "").trim();
    if (groupId && (!/^\d{5,12}$/.test(groupId) || !compactRaw.includes(groupId))) return false;
  }
  return true;
};

const Push_Fail_Log_Allowed = (marketId, reason = "") => {
  const key = String(marketId ?? "") + "|" + String(reason ?? "");
  const now = Date.now();
  if (now - As_Number(Push_Fail_Log_Store.get(key), 0) < Push_Fail_Log_Interval_Ms) return false;
  if (Push_Fail_Log_Store.size >= Push_Fail_Log_Max) {
    for (const [entryKey, ts] of Push_Fail_Log_Store.entries()) {
      if (now - ts >= Push_Fail_Log_Interval_Ms) Push_Fail_Log_Store.delete(entryKey);
    }
    while (Push_Fail_Log_Store.size >= Push_Fail_Log_Max) {
      const oldest = Push_Fail_Log_Store.keys().next().value;
      if (oldest === undefined) break;
      Push_Fail_Log_Store.delete(oldest);
    }
  }
  Push_Fail_Log_Store.delete(key);
  Push_Fail_Log_Store.set(key, now);
  return true;
};

const Cooldown_Check = (key, seconds) => {
  const expireAt = Cooldown_Store.get(key) ?? 0;
  const now = Date.now();
  if (expireAt > now) return Math.ceil((expireAt - now) / 1000);
  if (expireAt > 0) Cooldown_Store.delete(key);
  if (seconds > 0) {
    if (Cooldown_Store.size >= Cooldown_Store_Max) {
      for (const [entryKey, ts] of Cooldown_Store.entries()) {
        if (ts <= now) Cooldown_Store.delete(entryKey);
      }
      while (Cooldown_Store.size >= Cooldown_Store_Max) {
        const oldest = Cooldown_Store.keys().next().value;
        if (oldest === undefined) break;
        Cooldown_Store.delete(oldest);
      }
    }
    Cooldown_Store.set(key, now + seconds * 1000);
  }
  return 0;
};

const As_Number = (value, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const As_Of_Text = (timeZone = "Asia/Shanghai", epochMs = Date.now()) => {
  try {
    const parts = Local_Parts(timeZone, new Date(As_Number(epochMs, Date.now())));
    return parts.timeText;
  } catch {
    return "";
  }
};

const As_String = (value, fallback = "") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

export function Tyche(ctx = {}) {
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
    Ananke = null,
    Nomos = null,
    HotModule = null,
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

  const Market_Config = Read_Config("Stock_Markets", ["cn", "us", "hk"]);
  const enabledMarketList = Array.isArray(Market_Config) ? Market_Config.filter((id) => typeof id === "string") : ["cn", "us", "hk"];
  const market = new Market({ enabledList: enabledMarketList, defaultMarket: As_String(Read_Config("Stock_Default_Market", "cn"), "cn") });

  const comResPath = MiaoPluginMBT?.Paths?.ComResPath ?? opsPath;

  const externalStore = injectedCowStore ?? injectedAltStore ?? null;
  const ownsStore = !externalStore;
  const Create_Fallback_Store = () => {
  const store = CowStore({
    dir: String(Read_Config("CowStore_Dir", "") || comResPath || path.join(yzPath || opsPath || process.cwd(), "resources", "CowCoos", "CowCoo")),
    enabled: Config_Bool("CowStore_Enabled", true),
    walLimitMB: As_Number(Read_Config("CowStore_Wal_Limit_MB", 32), 32),
    pruneHour: As_Number(Read_Config("CowStore_Prune_Hour", 9), 9),
    Hestia,
    Metis,
    Hades,
    DocHub
  });
    return store;
  };
  const store = externalStore ?? Create_Fallback_Store();

  const deck = new Deck({
    Store: store,
    mode: As_String(Read_Config("Stock_Db_Mode", "auto"), "auto"),
    Hades
  });

  const feed = new Feed({
    Hermes,
    timeout: As_Number(Read_Config("Stock_Hermes_Timeout", 8000), 8000),
    batchSize: As_Number(Read_Config("Stock_Quote_Batch", 200), 200),
    concurrency: As_Number(Read_Config("Stock_Quote_Concurrency", 4), 4)
  });

  const sessionEngine = new Session({ Deck: deck, fetchCalendar: (marketId, profile) => feed.Fetch_Calendar(marketId, profile) });

  const atlas = new Atlas({
    Deck: deck,
    Feed: feed,
    ttlMs: As_Number(Read_Config("Stock_Atlas_TTL_S", 86400), 86400) * 1000,
    concurrency: As_Number(Read_Config("Stock_Quote_Concurrency", 4), 4),
    usLimit: Math.max(As_Number(Read_Config("Stock_Us_Top_N", 200), 200), 200)
  });

  const universe = new Universe({ Market: market });
  const watch = new Watch({
    Store: store,
    Atlas: atlas,
    Metis: Metis ? new Metis("TycheWatch", Hades, { perId: true }) : null,
    cap: As_Number(Read_Config("Stock_Watch_Cap", 60), 60),
    addPerCall: As_Number(Read_Config("Stock_Watch_Add_Per_Call", 10), 10),
    textLimit: As_Number(Read_Config("Stock_Watch_Text_Limit", 15), 15)
  });

  const runtimeMetis = Metis ? new Metis("Tyche", Hades, { perId: true }) : null;
  const instanceId = Date.now().toString(36) + ":" + Math.random().toString(36).slice(2, 7);
  const purgeRegId = "Tyche:Purge:" + instanceId;
  const pushRegId = "Tyche:Push:" + instanceId;
  const prewarmPendingKeys = new Set();
  const pushPendingKeys = new Set();
  const pushAttempts = new Map();
  const pushPrepared = new Map();
  const pushCompleted = new Map();
  const l3InflightMap = new Map();
  const l3MissCache = new Map();
  const Tyche_Runtime_Symbol = Symbol.for("Yz.CowCoo.MBT.Tyche.Runtime.v1");
  let purgeTimer = null;
  let lastPurgeDay = "";
  let pushTimer = null;
  let prewarmImmediate = null;
  let pushBusy = false;
  let pushFlight = null;
  let prewarmFlight = null;
  let currentGen = Moirai?.currentGen ?? 0;
  let started = false;
  let disposed = false;
  let warming = false;
  const Handover_Of = () => (typeof ctx.getHandover === "function" ? ctx.getHandover() : null) ?? null;
  const Handover_TTL_Ms = 10 * 60 * 1000;
  const activeMarketPushes = new Map();
  const inflightClaims = new Map();
  let pushAbort = null;
  let pushSerial = Promise.resolve();

  const Notify_Master = (text) => {
    if (!Config_Bool("Stock_Notify_Master_On_Fail", true)) return;
    try {
      const sent = typeof MasterMsg?.oshirase === "function" ? MasterMsg.oshirase(text) : null;
      if (sent && typeof sent.catch === "function") sent.catch(() => false);
    } catch {}
  };

  const Push_Sub_Key = (marketId, groupId) => "close|" + marketId + "|g:" + groupId + "|";

  const Push_Switch_Get = async () => (await store.Meta_Get("stock", "stock_push_enabled")) !== "0";

  const Push_Switch_Set = async (enabled) => store.Meta_Set("stock", "stock_push_enabled", enabled ? "1" : "0");

  const Push_Target_List = async (marketId, tradingDate) => {
    const subList = await store.St_Push_Sub_List(marketId);
    const targetList = subList.filter((row) => Number(row.enabled) === 1).map((row) => String(row.target));
    if (targetList.length === 0) return [];
    const pending = await store.St_Push_Pending(marketId, tradingDate);
    if (pending === 0) return [];
    return targetList;
  };

  const Push_Market_Of = (parsed) => (market.isSupported(parsed?.market) ? parsed.market : market.defaultMarket);

  const Clock_Minutes = (text, fallback = 0) => {
    const parts = String(text ?? "").split(":");
    const hour = Number(parts[0]);
    const minute = Number(parts[1]);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return fallback;
    return hour * 60 + minute;
  };

  const Run_Exclusive = async (id, taskFn) => {
    if (typeof runtimeMetis?.run !== "function") return taskFn();
    return runtimeMetis.run(taskFn, { id, ttl: Metis_Quote_TTL_Ms, wait: true });
  };

  const Ensure_Atlas = async (marketId, options = {}) => {
    const record = atlas.Record_Of(marketId);
    if (record && record.codeMap.size > 0) return record;
    const ttl = options.warm ? Metis_Warm_TTL_Ms : Metis_Atlas_TTL_Ms;
    return runtimeMetis?.run
      ? runtimeMetis.run(() => atlas.Ensure(marketId, { limit: As_Number(Read_Config("Stock_Us_Top_N", 200), 200) }), { id: "Tyche:Atlas:" + marketId, ttl, wait: true })
      : atlas.Ensure(marketId, { limit: As_Number(Read_Config("Stock_Us_Top_N", 200), 200) });
  };

  const Code_List_Of_Board = (marketId, boardId) => {
    const codeMap = atlas.Map_Of(marketId);
    const codeList = [];
    for (const code of codeMap.keys()) {
      const probe = marketId === "us" ? Prefix_Code_Us(code) : marketId === "hk" ? Prefix_Code_Hk(code) : Prefix_Code(code);
      if (market.matchBoard(probe, boardId)) codeList.push(code);
    }
    return codeList;
  };

  const Fetch_Quote_List = async (marketId, codeList) => {
    const loaded = await feed.Fetch_Quotes(marketId, codeList);
    if (loaded.ok && loaded.quoteList.length > 0) return loaded;
    return { ok: false, quoteList: [], source: "none" };
  };

  const Load_Quote_List = async (marketId, boardId, sessionInfo) => {
    const boardCodeList = Code_List_Of_Board(marketId, boardId);
    if (boardCodeList.length === 0) return { ok: false, quoteList: [], source: "empty" };
    const loaded = await Run_Exclusive("Tyche:Quote:" + marketId + ":" + boardId, async () => {
      const fetched = await Fetch_Quote_List(marketId, boardCodeList);
      if (!fetched.ok) return { ok: false, quoteList: [], source: "fail" };
      if (currentGen === (Moirai?.currentGen ?? currentGen)) {
        await deck.Upsert_Quotes_Daily(marketId, fetched.quoteList, sessionInfo.tradingDate);
      }
      return { ok: true, quoteList: fetched.quoteList, source: fetched.source };
    });
    return loaded ?? { ok: false, quoteList: [], source: "fail" };
  };

  const Load_Sector_News = async (marketId, sectorList) => {
    const nameList = (sectorList ?? [])
      .map((sector) => String(sector?.name ?? "").trim())
      .filter((name) => name && name !== Sector_News_Other_Name)
      .slice(0, Sector_News_Sector_Max);
    if (nameList.length === 0) return [];
    return await Fetch_Sector_News(feed, { marketId, sectorNameList: nameList }).catch(() => []);
  };

  const Build_View = async (options = {}) => {
    const selection = market.validateSelection({ market: options.market, board: options.board, universe: options.universe });
    if (!selection.ok) return { ok: false, reason: selection.reason, message: selection.message, market: selection.market };
    const marketId = selection.market;
    const profile = market.profileOf(marketId);
    const boardId = selection.board;
    const sizeBy = As_String(options.sizeBy, As_String(Read_Config("Stock_Size_By", "amount"), "amount"));
    const topN = Math.max(0, As_Number(options.topN, As_Number(Read_Config("Stock_Top_N", 1000), 1000)));
    const defaultUniverse = marketId === "us" ? As_String(Read_Config("Stock_Us_Universe", "ndx100"), "ndx100") : "";
    const limit = universe.Resolve({ market: marketId, universe: options.universe, topN, defaultUniverse });
    const sessionInfo = await sessionEngine.Resolve(marketId, profile);
    await Ensure_Atlas(marketId);
    const loaded = await Load_Quote_List(marketId, boardId, sessionInfo);
    if (!loaded.ok || loaded.quoteList.length === 0) return { ok: false, reason: "empty", market: marketId };
    const filtered = marketId === "us" ? universe.Filter(loaded.quoteList, limit.limit) : topN > 0 ? universe.Filter(loaded.quoteList, topN) : loaded.quoteList;
    const indexCode = options.indexCode || (marketId === "cn" ? As_String(Read_Config("Stock_Index_Code", profile.indexCode), profile.indexCode) : profile.indexCode);
    const indexResult = await feed.Fetch_Index(marketId, [indexCode]);
    const indexQuote = indexResult.quoteList?.[0] ?? null;
    const tree = new Tree({ sizeBy, topN, showStopped: Config_Bool("Stock_Show_Stopped", false), showUnclassified: Config_Bool("Stock_Show_Unclassified", false) }).Build({
      market: marketId,
      quoteList: filtered,
      instrumentMap: atlas.Map_Of(marketId),
      indexQuote,
      sizeBy,
      topN,
      showStopped: Config_Bool("Stock_Show_Stopped", false),
      showUnclassified: Config_Bool("Stock_Show_Unclassified", false)
    });
    const width = Math.max(640, As_Number(Read_Config("Stock_Render_Width", Chart_Size_Default), Chart_Size_Default));
    const convention = market.conventionOf(marketId, Read_Config("Stock_Color_Convention", "auto"));
    const clampPct = market.clampOf(marketId, marketId === "us" ? Read_Config("Stock_Us_Clamp_Pct", 5) : marketId === "hk" ? Read_Config("Stock_Hk_Clamp_Pct", 20) : Read_Config("Stock_Clamp_Pct", 10));
    const chartWidth = Math.max(320, width - Chart_Inset_Total);
    const painter = new Painter({ width: chartWidth, ratio: Chart_Ratio });
    const viewProps = painter.Paint({
      tree,
      layout: new Layout({ gap: 3 }),
      market: marketId,
      marketLabel: profile.label,
      boardLabel: market.boardLabelOf(boardId),
      phase: sessionInfo.phase,
      phaseText: sessionInfo.phaseText,
      asOf: loaded.quoteList[0]?.ts ? new Date(loaded.quoteList[0].ts).toISOString() : "",
      asOfText: loaded.quoteList[0]?.ts ? As_Of_Text(profile.timeZone, loaded.quoteList[0].ts) : sessionInfo.timeText,
      tradingDate: sessionInfo.tradingDate,
      zoneLabel: profile.zoneLabel || (marketId === "us" ? "美东时间" : "北京时间"),
      convention,
      clampPct,
      unitLabel: profile.unitLabel,
      source: loaded.source,
      disclaimer: Disclaimer_Text,
      indexName: indexQuote?.name || profile.indexLabel,
      indexPct: indexQuote?.pct ?? tree.stat.indexPct,
      indexPrice: indexQuote?.price ?? tree.stat.indexPrice,
      indexChg: indexQuote?.chg ?? tree.stat.indexChg,
      currency: profile.currency
    });
    viewProps.sourceText = Source_Text_Of(loaded.source);
    viewProps.width = width;
    viewProps.currentRenderWidth = width;
    viewProps.sectorText = Sector_Text_Of(atlas.Record_Of(marketId)?.source);
    viewProps.sectorNewsList = await Load_Sector_News(marketId, tree.sectorList);
    return { ok: true, viewProps, market: marketId, phase: sessionInfo.phase };
  };

  const Source_Text_Of = (source) => {
    const map = { tencent: "腾讯行情", sina: "新浪行情", eastmoney: "东方财富行情", mixed: "多源行情", rule: "内置日历", empty: "无数据", none: "无数据", fail: "无数据" };
    return map[source] ?? "公开行情";
  };

  const Sector_Text_Of = (source) => {
    const map = { sw: "申万行业指数", sina: "新浪行业分类", db: "库内行业快照", eastmoney: "东方财富行业分类", nasdaq: "Nasdaq 行业分类", empty: "", none: "" };
    return map[source] ?? "行业分类";
  };

  const Build_Watch_Sparkline = (barList = []) => {
    const closeList = barList.map((bar) => Number(bar?.close)).filter((value) => Number.isFinite(value) && value > 0).slice(-30);
    if (closeList.length < 2) return { hasTrend: false, trendPath: "", trendArea: "", trendEndX: 0, trendEndY: 0, trendBaseY: 38 };
    const width = 320;
    const height = 76;
    const rawMin = Math.min(...closeList);
    const rawMax = Math.max(...closeList);
    const padding = Math.max((rawMax - rawMin) * 0.12, rawMax * 0.002, 0.01);
    const minValue = rawMin - padding;
    const maxValue = rawMax + padding;
    const stepX = (width - 8) / (closeList.length - 1);
    const scaleY = (value) => 7 + ((maxValue - value) / (maxValue - minValue)) * (height - 15);
    const pointList = closeList.map((value, index) => ({ x: 4 + stepX * index, y: scaleY(value) }));
    const trendPath = pointList.map((point, index) => (index === 0 ? "M" : "L") + point.x.toFixed(1) + " " + point.y.toFixed(1)).join(" ");
    const lastPoint = pointList[pointList.length - 1];
    const trendArea = trendPath + " L" + lastPoint.x.toFixed(1) + " 73 L4 73 Z";
    return { hasTrend: true, trendPath, trendArea, trendEndX: Number(lastPoint.x.toFixed(1)), trendEndY: Number(lastPoint.y.toFixed(1)), trendBaseY: Number(scaleY(closeList[0]).toFixed(1)) };
  };

  const Watch_Board_Of = (marketId, code) => {
    const raw = String(code ?? "").trim();
    const lower = raw.toLowerCase();
    if (marketId === "hk") {
      const bare = lower.replace(/^hk/, "");
      const isGem = bare.startsWith("08") && bare.length >= 5;
      return isGem ? { boardClass: "hk-gem", marketTag: "HK", boardLabel: "GEM" } : { boardClass: "hk-main", marketTag: "HK", boardLabel: "港股" };
    }
    if (marketId === "us") {
      if (/\.N$/i.test(raw)) return { boardClass: "us-nyse", marketTag: "US", boardLabel: "NYSE" };
      if (/\.A$/i.test(raw)) return { boardClass: "us-amex", marketTag: "US", boardLabel: "AMEX" };
      return { boardClass: "us-main", marketTag: "US", boardLabel: "美股" };
    }
    if (lower.startsWith("bj") || /^(4|8|920)\d{3,5}$/.test(lower)) return { boardClass: "cn-bj", marketTag: "A", boardLabel: "北交" };
    if (lower.startsWith("sh688") || lower.startsWith("sh689") || /^68[89]\d{3}$/.test(lower)) return { boardClass: "cn-kcb", marketTag: "A", boardLabel: "科创" };
    if (lower.startsWith("sz30") || /^30\d{4}$/.test(lower)) return { boardClass: "cn-cyb", marketTag: "A", boardLabel: "创业" };
    if (lower.startsWith("sh") || /^[69]\d{5}$/.test(lower)) return { boardClass: "cn-sh", marketTag: "A", boardLabel: "沪市" };
    if (lower.startsWith("sz") || /^[023]\d{5}$/.test(lower)) return { boardClass: "cn-sz", marketTag: "A", boardLabel: "深市" };
    return { boardClass: "cn-sh", marketTag: "A", boardLabel: "A股" };
  };

  const Run_Pool = async (itemList, concurrency, taskFn) => {
    const size = Math.max(1, Math.min(concurrency, itemList.length || 1));
    const resultList = new Array(itemList.length);
    let cursor = 0;
    const workers = Array.from({ length: size }, async () => {
      while (cursor < itemList.length) {
        const current = cursor;
        cursor += 1;
        resultList[current] = await taskFn(itemList[current], current);
      }
    });
    await Promise.all(workers);
    return resultList;
  };

  const Watch_Quote_Key = (marketId, code) => {
    const market = String(marketId || "cn").toLowerCase();
    const probe = market === "us" ? Prefix_Code_Us(code) : market === "hk" ? Prefix_Code_Hk(code) : Prefix_Code(code);
    return market + ":" + (probe || String(code ?? "").trim().toUpperCase());
  };

  const Build_Watch_View = (rowList, quoteList, trendList, limit, avatarUrl) => {
    const marketMeta = {
      cn: { label: "A股", mark: "A", currency: "CNY", boardClass: "cn-sh" },
      hk: { label: "港股", mark: "HK", currency: "HKD", boardClass: "hk-main" },
      us: { label: "美股", mark: "US", currency: "USD", boardClass: "us-main" }
    };
    const quoteMap = new Map(quoteList.map((quote) => [Watch_Quote_Key(quote.market, quote.code), quote]));
    const visibleList = rowList.slice(0, limit);
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;
    const marketOrder = ["cn", "hk", "us"];
    const bucketMap = new Map();
    const rows = visibleList.map((row, index) => {
      const marketId = String(row.market || "cn");
      const meta = marketMeta[marketId] ?? marketMeta.cn;
      const board = Watch_Board_Of(marketId, row.code);
      const quote = quoteMap.get(Watch_Quote_Key(marketId, row.code));
      const price = Number(quote?.price);
      const available = Number.isFinite(price) && price > 0;
      const digits = available && price < 1 ? 3 : 2;
      const prevClose = Number(quote?.prevClose);
      const rawChange = Number(quote?.chg);
      const change = available ? (Number.isFinite(rawChange) ? rawChange : price - prevClose) : 0;
      const rawPct = Number(quote?.pct);
      const pct = available ? (Number.isFinite(rawPct) ? rawPct : prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0) : 0;
      const direction = !available ? "unavailable" : pct > 0 ? "up" : pct < 0 ? "down" : "flat";
      if (direction === "up") upCount += 1;
      else if (direction === "down") downCount += 1;
      else if (direction === "flat") flatCount += 1;
      const pctSign = pct > 0 ? "+" : "";
      const item = {
        indexText: String(index + 1).padStart(2, "0"),
        name: String(row.name || quote?.name || row.code),
        code: String(row.code).toUpperCase(),
        marketId,
        marketLabel: meta.label,
        marketClass: marketId,
        marketTag: board.marketTag,
        boardLabel: board.boardLabel,
        boardClass: board.boardClass,
        markText: meta.mark,
        unitLabel: quote?.currency ?? meta.currency,
        priceText: available ? price.toFixed(digits) : "--",
        pctText: available ? pctSign + pct.toFixed(2) + "%" : "--",
        changeText: available ? (change > 0 ? "+" : "") + change.toFixed(digits) : "行情暂不可用",
        quoteClass: direction,
        ...Build_Watch_Sparkline(trendList[index])
      };
      if (!bucketMap.has(marketId)) {
        bucketMap.set(marketId, { id: marketId, label: meta.label, boardClass: meta.boardClass, count: 0, upCount: 0, downCount: 0, flatCount: 0, rows: [] });
      }
      const bucket = bucketMap.get(marketId);
      bucket.count += 1;
      if (direction === "up") bucket.upCount += 1;
      else if (direction === "down") bucket.downCount += 1;
      else if (direction === "flat") bucket.flatCount += 1;
      bucket.rows.push(item);
      return item;
    });
    const marketSummary = [...bucketMap.values()].sort((left, right) => {
      const lIdx = marketOrder.indexOf(left.id);
      const rIdx = marketOrder.indexOf(right.id);
      return (lIdx < 0 ? 99 : lIdx) - (rIdx < 0 ? 99 : rIdx);
    });
    const marketCount = new Set(rowList.map((row) => row.market)).size;
    const densityMode = rows.length <= Watch_Spacious_Max ? "spacious" : rows.length <= Watch_Dual_Max ? "dual" : "dense";
    const isGrouped = rows.length > Watch_Spacious_Max;
    const groups = isGrouped ? marketSummary : [{ id: "all", label: "自选行情", boardClass: "cn-sh", count: rows.length, upCount, downCount, flatCount, rows }];
    const baseTotal = Math.max(1, rows.length);
    const unavailableCount = rows.length - upCount - downCount - flatCount;
    const upPct = Number(((upCount / baseTotal) * 100).toFixed(2));
    const downPct = Number(((downCount / baseTotal) * 100).toFixed(2));
    const flatPct = Number(((flatCount / baseTotal) * 100).toFixed(2));
    const unavailablePct = Math.max(0, Number((100 - upPct - downPct - flatPct).toFixed(2)));
    const defaultWidth = rows.length <= Watch_Spacious_Max ? Watch_Size_Default : Watch_Wide_Default;
    const configuredWidth = As_Number(Read_Config("Stock_Watch_Width", 0), 0);
    const localTime = Local_Parts("Asia/Shanghai", new Date());
    const dateText = localTime.dateText.replace(/-/g, "/");
    const clockText = localTime.timeText;
    return {
      rows,
      groups,
      marketSummary: marketSummary.map(({ rows: _ignored, ...rest }) => rest),
      isGrouped,
      densityMode,
      pulse: { upPct, downPct, flatPct, unavailablePct },
      avatarUrl,
      totalCount: rowList.length,
      visibleCount: visibleList.length,
      hiddenCount: Math.max(0, rowList.length - visibleList.length),
      watchCap: watch.cap,
      marketCount,
      upCount,
      downCount,
      flatCount,
      unavailableCount,
      dateText,
      clockText,
      timeText: dateText + " " + clockText,
      width: configuredWidth > 0 ? configuredWidth : defaultWidth,
      disclaimer: Disclaimer_Text
    };
  };

  const Load_Watch_Quotes = async (marketId, codeList, sessionInfo) => {
    const tradingDate = String(sessionInfo?.tradingDate ?? "");
    const fetched = await Run_Exclusive("Tyche:Watch:Quote:" + marketId, async () => {
      const result = await feed.Fetch_Quotes(marketId, codeList);
      if (!result.ok || result.quoteList.length === 0) {
        Hades?.D?.(`自选行情回源失败 ${marketId}: ${result.errorCategory || result.errorCode || "empty"}`);
        return [];
      }
      if (tradingDate && currentGen === (Moirai?.currentGen ?? currentGen)) {
        await deck.Upsert_Quotes_Daily(marketId, result.quoteList, tradingDate);
      }
      return result.quoteList;
    }).catch((err) => {
      Hades?.D?.(`自选行情回源异常 ${marketId}: ${err?.message ?? err}`);
      return [];
    });
    return { quoteList: fetched, dbHit: 0, fetched: fetched.length };
  };

  const Load_Watch_Kline = async (row) => {
    const scale = 240;
    const barList = await Run_Exclusive("Tyche:Watch:Kline:" + row.market + ":" + row.code, async () => {
      let result = null;
      try {
        result = await feed.Fetch_KLine(row.market, row.code, { scale, count: 30 });
      } catch (err) {
        Hades?.D?.(`自选K线回源失败 ${row.code}: ${err?.message ?? err}`);
        return [];
      }
      const fetchedList = result?.barList ?? [];
      if (fetchedList.length === 0) return [];
      await deck.Kline_Upsert(row.market, row.code, scale, fetchedList, Date.now()).catch(() => false);
      const storedList = await deck.Kline_List(row.market, row.code, scale, 30);
      return storedList.length > 0 ? storedList : fetchedList;
    }).catch(() => []);
    return { barList, hit: false };
  };

  const Render_Watch = async (rowList, options = {}) => {
    if (typeof Morpheus?.shot !== "function") return { ok: false, reason: "no_morpheus" };
    const limit = Math.max(1, watch.cap);
    const visibleList = rowList.slice(0, limit);
    const groupMap = new Map();
    for (const row of visibleList) {
      if (!groupMap.has(row.market)) groupMap.set(row.market, []);
      groupMap.get(row.market).push(row.code);
    }
    const sessionMap = new Map(
      await Promise.all(
        [...groupMap.keys()].map(async (marketId) => [marketId, await sessionEngine.Resolve(marketId, market.profileOf(marketId)).catch(() => null)])
      )
    );
    const quotePromise = Promise.all([...groupMap.entries()].map(([marketId, codeList]) => Load_Watch_Quotes(marketId, codeList, sessionMap.get(marketId))));
    const trendPromise = Run_Pool(visibleList, Watch_Kline_Concurrency, (row) => Load_Watch_Kline(row));
    const userId = String(options.userId ?? "");
    const fallbackAvatar = /^\d{5,11}$/.test(userId) ? Avatar_Base_Url + userId + "&s=160" : "";
    const avatarPromise = fallbackAvatar
      ? Hydrate_Avatar_Image(fallbackAvatar, { Hermes, Hades }).then((image) => image?.base64 ?? fallbackAvatar).catch(() => fallbackAvatar)
      : Promise.resolve("");
    const [quoteResultList, trendList, avatarUrl] = await Promise.all([quotePromise, trendPromise, avatarPromise]);
    const viewProps = Build_Watch_View(rowList, quoteResultList.flatMap((item) => item.quoteList), trendList.map((item) => item.barList), limit, avatarUrl);
    Hades?.W?.(
      `自选缓存: 报价 库内 ${quoteResultList.reduce((sum, item) => sum + item.dbHit, 0)} / 回源 ${quoteResultList.reduce((sum, item) => sum + item.fetched, 0)}，` +
        `K线 库内 ${trendList.filter((item) => item.hit).length} / 回源 ${trendList.filter((item) => !item.hit).length}`
    );
    try {
      const buffer = await Morpheus.shot("Stock-Watch", {
        tplName: "stock/stock_watch.html",
        data: viewProps,
        width: viewProps.width,
        logger: Hades,
        navOpts: { waitUntil: "networkidle2", timeout: 20000 },
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });
      if (!buffer) return { ok: false, reason: "render" };
      return { ok: true, buffer, viewProps };
    } catch (err) {
      Hades?.E?.("自选行情渲染失败:", err);
      return { ok: false, reason: "render", error: err };
    }
  };

  const Render_Chart = async (options = {}) => {
    const built = await Build_View(options);
    if (!built.ok) return built;
    if (typeof Morpheus?.shot !== "function") return { ok: false, reason: "no_morpheus", market: built.market };
    try {
      const buffer = await Morpheus.shot("Stock-" + built.market, {
        tplName: "stock/stock_market.html",
        data: built.viewProps,
        width: built.viewProps.width,
        logger: Hades,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true,
        ...(options.signal ? { signal: options.signal } : {})
      });
      if (!buffer) return { ok: false, reason: "render", market: built.market };
      return { ok: true, buffer, viewProps: built.viewProps, market: built.market };
    } catch (err) {
      if (options.signal?.aborted || err?.name === "AbortError" || err?.code === "ABORT_ERR" || err?.code === "E_Safepoint_Abort") {
        return { ok: false, reason: "aborted", market: built.market };
      }
      Hades?.E?.("行情大盘渲染失败:", err);
      return { ok: false, reason: "render", market: built.market, error: err };
    }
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
    const remain = Cooldown_Check(Cooldown_Key(e, "chart"), As_Number(Read_Config("Stock_Cmd_Cooldown_S", 15), 15));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    const result = await Render_Chart({ market: parsed.market, board: parsed.board, sizeBy: parsed.sizeBy, topN: parsed.topN, universe: parsed.universe, indexCode: parsed.indexCode });
    if (!result.ok) {
      if (result.reason === "invalid_market" || result.reason === "invalid_board" || result.reason === "invalid_universe") {
        await Pheme?.quote?.(e, result.message || "市场或板块参数不对，看看输入对不对。");
      } else if (result.reason === "empty") {
        Notify_Master("行情大盘没取到任何数据，先看看网络和数据源是否正常。");
        await Pheme?.quote?.(e, "这次没取到行情数据，稍后再试。");
      } else {
        await Pheme?.genFail?.(e, "img");
      }
      return true;
    }
    await Reply_Image(e, result);
    return true;
  };

  const Render_Detail = async (options = {}) => {
    if (typeof Morpheus?.shot !== "function") return { ok: false, reason: "no_morpheus" };
    const built = await Build_Detail_View({
      Feed: feed,
      Market: market,
      Session: sessionEngine,
      token: options.token,
      period: options.period,
      Deck: deck,
      width: As_Number(Read_Config("Stock_Detail_Width", Detail_Size_Default), Detail_Size_Default),
      disclaimer: Disclaimer_Text
    });
    if (!built.ok) return built;
    try {
      const buffer = await Morpheus.shot("Stock-Detail-" + built.symbol, {
        tplName: "stock/stock_detail.html",
        data: built.viewProps,
        width: built.viewProps.width,
        logger: Hades,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });
      if (!buffer) return { ok: false, reason: "render" };
      return { ok: true, buffer, viewProps: built.viewProps, market: built.market };
    } catch (err) {
      Hades?.E?.("个股档案渲染失败:", err);
      return { ok: false, reason: "render", error: err };
    }
  };

  const Handle_Detail = async (e, parsed) => {
    const remain = Cooldown_Check(Cooldown_Key(e, "detail"), As_Number(Read_Config("Stock_Detail_Cooldown_S", 10), 10));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    const result = await Render_Detail({ token: parsed.code, period: parsed.period });
    if (!result.ok) {
      if (result.reason === "symbol" || result.reason === "quote") await Pheme?.quote?.(e, "没找到这只股票，看看代码对不对，形如 600519 或 NVDA。");
      else await Pheme?.genFail?.(e, "img");
      return true;
    }
    await Reply_Image(e, result);
    const verdictText = String(result.viewProps?.verdictText ?? "").trim();
    if (verdictText) await Pheme?.send?.(e, verdictText);
    return true;
  };

  const Render_Help = async () => {
    if (typeof Morpheus?.shot !== "function") return { ok: false, reason: "no_morpheus" };
    const viewProps = {
      disclaimer: Disclaimer_Text,
      watchCap: watch.cap,
      addPerCall: watch.addPerCall,
      topN: As_Number(Read_Config("Stock_Top_N", 1000), 1000),
      width: Help_Size_Default
    };
    try {
      const buffer = await Morpheus.shot("Stock-Help", {
        tplName: "help/stock_help.html",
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
      Hades?.E?.("股票指令手册渲染失败:", err);
      return { ok: false, reason: "render", error: err };
    }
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

  const Ensure_Name_Catalog = async (marketHint) => {
    const marketList =
      marketHint && marketHint !== "all" && market.enabledList.includes(marketHint)
        ? [marketHint]
        : market.enabledList;
    for (const marketId of marketList) {
      await Ensure_Atlas(marketId).catch(() => null);
    }
  };

  const Resolve_By_Name = async (nameToken, marketHint) => {
    await Ensure_Name_Catalog(marketHint);
    return atlas.Search_By_Name(nameToken, { market: marketHint, preferredMarkets: market.enabledList });
  };

  const Resolve_Watch_Target = async (token, marketHint) => {
    const normalized = Normalize_Code(token, { market: marketHint });
    if (normalized?.code) {
      const instrument = atlas.By_Code(normalized.market, normalized.code);
      return { market: normalized.market, code: normalized.code, name: instrument?.name ?? "" };
    }
    const namedHit = await Resolve_By_Name(token, marketHint);
    if (namedHit?.instrument?.code) {
      return { market: namedHit.market, code: namedHit.instrument.code, name: namedHit.instrument.name ?? "" };
    }
    return null;
  };

  const Handle_Watch_Add = async (e, parsed) => {
    const uid = String(e?.user_id ?? "");
    if (!uid) return true;
    const limit = Math.max(1, As_Number(Read_Config("Stock_Watch_Add_Per_Call", 10), 10));
    const tokenList = (parsed.tokenList ?? []).slice(0, limit);
    if (tokenList.length === 0) {
      await Pheme?.quote?.(e, "要加哪只？带上代码或名字，例如 #大盘添加自选 600519。");
      return true;
    }
    const remain = Cooldown_Check(Cooldown_Key(e, "watch"), As_Number(Read_Config("Stock_Watch_Cmd_Cooldown_S", 5), 5));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    await Ensure_Atlas(parsed.market || market.defaultMarket);
    const resolvedList = await Promise.all(tokenList.map((token) => Resolve_Watch_Target(token, parsed.market)));
    const targetList = resolvedList.filter(Boolean);
    if (targetList.length === 0) {
      await Pheme?.quote?.(e, "没找到要添加的股票，看看代码或名称对不对，形如 600000 或 贵州茅台。");
      return true;
    }
    const result = await watch.Add(uid, targetList);
    if (!result.ok) {
      await Pheme?.quote?.(e, "自选没保存成功，稍后再试。");
      return true;
    }
    const lineList = [];
    for (const row of result.addedList) lineList.push("已添加自选 " + (row.name || row.code) + " " + row.code);
    for (const row of result.skippedList) lineList.push(row.reason === "cap" ? "自选最多 " + watch.cap + " 只，" + row.code + " 没能加进来" : (row.name || row.code) + " " + row.code + " 已经在自选里");
    if (lineList.length === 0) lineList.push("自选没有变化。");
    lineList.push("当前自选 " + (await watch.Count(uid)) + " 只，最多 " + watch.cap + " 只。");
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Handle_Watch_Remove = async (e, parsed) => {
    const uid = String(e?.user_id ?? "");
    if (!uid) return true;
    const remain = Cooldown_Check(Cooldown_Key(e, "watch"), As_Number(Read_Config("Stock_Watch_Cmd_Cooldown_S", 5), 5));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    const tokenList = parsed.tokenList ?? [];
    const removeAll = tokenList.length === 0 || tokenList.some((token) => /^(全部|所有|all)$/i.test(String(token).trim()));
    const resolvedList = removeAll ? [] : await Promise.all(tokenList.map((token) => Resolve_Watch_Target(token, parsed.market)));
    const keyList = removeAll ? [] : resolvedList.filter(Boolean).map((item) => ({ market: item.market, code: item.code }));
    if (!removeAll && keyList.length === 0) {
      await Pheme?.quote?.(e, "自选里没有这些股票。");
      return true;
    }
    const result = await watch.Remove(uid, keyList);
    if (!result.ok) {
      await Pheme?.quote?.(e, "自选没删成功，稍后再试。");
      return true;
    }
    if (result.removedList.length === 0) {
      await Pheme?.quote?.(e, "自选里没有这些股票。");
      return true;
    }
    const lineList = result.removedList.map((row) => "已移除 " + (row.name || row.code) + " " + row.code);
    lineList.push("当前自选 " + (await watch.Count(uid)) + " 只。");
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Handle_Watch_List = async (e) => {
    const uid = String(e?.user_id ?? "");
    if (!uid) return true;
    const remain = Cooldown_Check(Cooldown_Key(e, "watchList"), As_Number(Read_Config("Stock_Watch_List_Cooldown_S", 10), 10));
    if (remain > 0) {
      await Pheme?.cooldown?.(e, remain);
      return true;
    }
    const rowList = await watch.List(uid);
    if (rowList.length === 0) {
      await Pheme?.quote?.(e, "自选列表还是空的，发送 #大盘添加自选 600000 就能加进来。");
      return true;
    }
    await Promise.all([...new Set(rowList.map((row) => row.market))].map((marketId) => Ensure_Atlas(marketId).catch(() => null)));
    const namedRowList = rowList.map((row) => ({ ...row, name: row.name || atlas.Resolve_Name(row.market, row.code) || "" }));
    const result = await Render_Watch(namedRowList, { userId: uid });
    if (result.ok) {
      await Reply_Image(e, result);
      return true;
    }
    const limit = Math.max(1, watch.textLimit);
    const lineList = ["我的自选（" + rowList.length + " 只）"];
    for (let index = 0; index < namedRowList.length && index < limit; index += 1) {
      const row = namedRowList[index];
      lineList.push(String(index + 1) + ". " + (row.name ? row.name + " " : "") + row.code);
    }
    if (rowList.length > limit) lineList.push("还有 " + (rowList.length - limit) + " 只没显示，发送 #大盘删除自选 600000 可以删掉。");
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Can_Manage_Group_Push = (e, groupId) => {
    if (e?.isMaster === true) return true;
    if (!Is_Group_Manager(e)) return false;
    const currentGroupId = String(e?.group_id ?? "");
    return Boolean(currentGroupId) && String(groupId ?? "") === currentGroupId;
  };

  const Push_Label_Of = (marketId) => market.profileOf(marketId)?.label ?? "";

  const Push_Prepare = async (marketId, signal = null) => {
    const result = await Render_Chart({ market: marketId, signal });
    if (!result?.ok || !result.buffer) return { ok: false, reason: result?.reason ?? "render" };
    const seg = MiaoPluginMBT?.ToImgSeg?.(result.buffer);
    if (!seg) return { ok: false, reason: "segment" };
    return { ok: true, seg };
  };

  const Push_Prepare_Once = (marketId, tradingDate, signal = null) => {
    const cached = pushPrepared.get(marketId);
    if (cached?.tradingDate === tradingDate) return cached.promise;
    const entry = { tradingDate, promise: null };
    entry.promise = Promise.resolve().then(() => Push_Prepare(marketId, signal));
    pushPrepared.set(marketId, entry);
    entry.promise.then((result) => {
      if (!result?.ok && pushPrepared.get(marketId) === entry) pushPrepared.delete(marketId);
    }, () => {
      if (pushPrepared.get(marketId) === entry) pushPrepared.delete(marketId);
    });
    return entry.promise;
  };

  const Push_Deliver = async (marketId, tradingDate, seg, targetList, options = {}) => {
    const signal = options?.signal ?? null;
    const profile = market.profileOf(marketId);
    let sentCount = 0;
    let failedCount = 0;
    for (let index = 0; index < targetList.length; index += 1) {
      if (signal?.aborted) break;
      const target = targetList[index];
      const groupId = target.startsWith("g:") ? target.slice(2) : target;
      const claimed = await store.St_Push_Claim(marketId, target, tradingDate);
      if (!claimed) continue;
      const claimKey = `${marketId}|${target}|${tradingDate}`;
      inflightClaims.set(claimKey, { marketId, target, tradingDate });
      if (signal?.aborted) {
        await store.St_Push_Release(marketId, target, tradingDate);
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
                outboxId: `tyche_push:${marketId}:${tradingDate}:${target}`,
                taskId: `tyche:${marketId}:${tradingDate}`,
                channel: "tyche_push",
                target,
                payload: { marketId, tradingDate, suppressOnRestart: true }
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
        await store.St_Push_Mark(marketId, target, tradingDate, 1);
        sentCount += 1;
      } else {
        await store.St_Push_Release(marketId, target, tradingDate);
        failedCount += 1;
      }
      inflightClaims.delete(claimKey);
      if (targetList.length > 1 && index < targetList.length - 1 && common?.sleep) {
        const jitter = Math.floor(Math.random() * (Push_Group_Jitter_Max_Ms - Push_Group_Jitter_Min_Ms + 1)) + Push_Group_Jitter_Min_Ms;
        await common.sleep(jitter);
      }
    }
    if (failedCount > 0 && !signal?.aborted) Hades.W(`收盘大盘图群发送失败: [${profile?.label ?? marketId}] (成功 ${sentCount} 个, 失败 ${failedCount} 个)`);
    return sentCount;
  };

  const Push_Market_Dispatch = async (taskFn) => {
    const scheduleBg = Cerberus?.getInstance?.()?.schedule;
    if (typeof scheduleBg !== "function") return taskFn();
    try {
      return await scheduleBg(
        {
          channel: "periodic_bg",
          priority: "P3",
          orderingKey: "tyche:broadcast",
          kind: "tyche_broadcast"
        },
        taskFn
      );
    } catch (err) {
      if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError") return false;
      throw err;
    }
  };

  const Broadcast_Tick = async (now = new Date()) => {
    if (!started || pushBusy) return false;
    pushBusy = true;
    let settleFlight = null;
    const flight = new Promise((resolve) => {
      settleFlight = resolve;
    });
    pushFlight = flight;
    const roundAbort = new AbortController();
    pushAbort = roundAbort;
    try {
      if ((await Push_Switch_Get()) === false) return false;
      const configured = Read_Config("Stock_Push_Markets", enabledMarketList);
      const pushMarketList = (Array.isArray(configured) ? configured : enabledMarketList).filter((id) => market.isSupported(id));
      for (const record of [...activeMarketPushes.values()]) {
        const recordProfile = market.profileOf(record.marketId);
        if (!recordProfile || Local_Parts(recordProfile.timeZone, now).dateText !== record.dateText) activeMarketPushes.delete(record.marketId);
      }
      const delayMin = Math.max(0, As_Number(Read_Config("Stock_Push_Delay_Min", Push_Delay_Default_Min), Push_Delay_Default_Min));
      const windowMin = Math.max(delayMin, As_Number(Read_Config("Stock_Push_Window_Min", Push_Window_Default_Min), Push_Window_Default_Min));
      const jitterMax = Math.max(0, As_Number(Read_Config("Stock_Push_Jitter_Max_Ms", Push_Jitter_Max_Default_Ms), Push_Jitter_Max_Default_Ms));
      const scheduled = [];
      for (const marketId of pushMarketList) {
        if (!started || disposed) break;
        const profile = market.profileOf(marketId);
        const local = Local_Parts(profile.timeZone, now);
        if (local.weekday === 0 || local.weekday === 6) continue;
        const sessionList = Array.isArray(profile.sessionList) ? profile.sessionList : [];
        if (sessionList.length === 0) continue;
        const closeMinutes = Clock_Minutes(sessionList[sessionList.length - 1][1], 0);
        if (local.minutes < closeMinutes + delayMin) continue;
        const remainingMs = (closeMinutes + windowMin - local.minutes) * 60000 - local.second * 1000 - now.getMilliseconds();
        if (remainingMs <= 0) continue;
        const key = `tyche:push:${instanceId}:${marketId}:${local.dateText}`;
        if (pushCompleted.get(marketId) === local.dateText) continue;
        const attemptState = pushAttempts.get(marketId);
        const retryAttempt = attemptState?.dateText === local.dateText ? attemptState.attempt : null;
        activeMarketPushes.set(marketId, { marketId, dateText: local.dateText, tradingDate: "", attempt: retryAttempt ?? 0 });
        const runMarket = async (taskCtx = null) => {
          const mergedSignal = taskCtx?.signal
            ? (typeof AbortSignal.any === "function" ? AbortSignal.any([taskCtx.signal, roundAbort.signal]) : roundAbort.signal)
            : roundAbort.signal;
          if (!started || disposed || mergedSignal.aborted) return false;
          const sessionInfo = await sessionEngine.Resolve(marketId, profile, now);
          if (sessionInfo.phase !== "closed" && sessionInfo.phase !== "post") return false;
          const tradingDate = String(sessionInfo.tradingDate ?? "");
          if (!tradingDate) return false;
          const activeRecord = activeMarketPushes.get(marketId);
          if (activeRecord) {
            activeRecord.tradingDate = tradingDate;
            activeRecord.attempt = retryAttempt ?? 0;
          }
          const stateRow = await store.St_Push_State_Get(marketId);
          if (String(stateRow.last_push ?? "") === tradingDate) return true;
          const targetList = await Push_Target_List(marketId, tradingDate);
          if (targetList.length === 0) return false;
          const prepared = await Push_Prepare_Once(marketId, tradingDate, mergedSignal);
          if (!prepared.ok) {
            if (mergedSignal.aborted || Handover_Of()?.isParking?.()) return false;
            if (Push_Fail_Log_Allowed(marketId, prepared.reason)) Hades.W(`收盘大盘图生成失败: [${profile.label}]`);
            await store.St_Push_State_Save(marketId, { last_push: String(stateRow.last_push ?? ""), last_fail: prepared.reason, last_fail_at: Date.now() });
            return false;
          }
          const sentCount = await Push_Deliver(marketId, tradingDate, prepared.seg, targetList, { signal: mergedSignal });
          if (mergedSignal.aborted || Handover_Of()?.isParking?.()) return false;
          const pendingLeft = await store.St_Push_Pending(marketId, tradingDate);
          if (pendingLeft === 0) {
            await store.St_Push_State_Save(marketId, { last_push: tradingDate, last_fail: "", last_fail_at: 0 });
            return true;
          }
          if (Push_Fail_Log_Allowed(marketId, "send")) Hades.W(`收盘大盘图推送未完成: [${profile.label}] (成功 ${sentCount} 个, 共 ${targetList.length} 个)`);
          await store.St_Push_State_Save(marketId, { last_push: String(stateRow.last_push ?? ""), last_fail: "send", last_fail_at: Date.now() });
          return false;
        };
        pushPendingKeys.add(key);
        let marketFlight;
        try {
          if (typeof QuantumFlux?.Schedule !== "function") marketFlight = Push_Market_Dispatch(runMarket);
          else if (retryAttempt !== null && typeof QuantumFlux?.Backoff === "function") {
            marketFlight = QuantumFlux.Backoff(() => Push_Market_Dispatch(runMarket), {
              key,
              attempt: retryAttempt,
              baseMs: Push_Retry_Base_Ms,
              capMs: jitterMax,
              maxMs: remainingMs
            });
          } else {
            marketFlight = QuantumFlux.Schedule(() => Push_Market_Dispatch(runMarket), { key, minMs: 0, maxMs: Math.min(jitterMax, remainingMs) });
          }
        } catch (error) {
          pushPendingKeys.delete(key);
          throw error;
        }
        scheduled.push(Promise.resolve(marketFlight).then((result) => {
          if (result === true) {
            pushAttempts.delete(marketId);
            pushCompleted.set(marketId, local.dateText);
            activeMarketPushes.delete(marketId);
          } else {
            pushAttempts.set(marketId, { dateText: local.dateText, attempt: retryAttempt === null ? 0 : Math.min(30, retryAttempt + 1) });
          }
          return result;
        }, (error) => {
          pushAttempts.set(marketId, { dateText: local.dateText, attempt: retryAttempt === null ? 0 : Math.min(30, retryAttempt + 1) });
          throw error;
        }).finally(() => {
          pushPendingKeys.delete(key);
        }));
      }
      const results = await Promise.allSettled(scheduled);
      const failed = results.find((result) => result.status === "rejected");
      if (failed) throw failed.reason;
      return true;
    } finally {
      if (pushAbort === roundAbort) pushAbort = null;
      pushBusy = false;
      settleFlight();
      if (pushFlight === flight) pushFlight = null;
    }
  };

  const Handle_Push_Open = async (e, parsed) => {
    const marketId = Push_Market_Of(parsed);
    const groupId = parsed.groupId || String(e?.group_id ?? "");
    if (!groupId) {
      if (!e?.isMaster) {
        await Pheme?.noPerm?.(e);
        return true;
      }
      await Push_Switch_Set(true);
      await Pheme?.quote?.(e, "大盘推送已全部开启，收盘后会把大盘图发到开启的群。");
      return true;
    }
    if (!Can_Manage_Group_Push(e, groupId)) {
      await Pheme?.noPerm?.(e);
      return true;
    }
    const pushKey = Push_Sub_Key(marketId, groupId);
    const enabledList = (await store.St_Push_Sub_List(marketId)).filter((row) => Number(row.enabled) === 1);
    const cap = Math.max(1, As_Number(Read_Config("Stock_Push_Group_Max", Push_Group_Max_Default), Push_Group_Max_Default));
    const already = enabledList.some((row) => row.push_key === pushKey);
    if (!already) {
      if (enabledList.length >= cap) {
        await Pheme?.quote?.(e, "大盘推送最多开 " + cap + " 个群，先关掉一些再加。");
        return true;
      }
      await store.St_Push_Sub_Add({ push_key: pushKey, market: marketId, target: "g:" + groupId, enabled: 1 });
    }
    const lineList = [
      "✅ " + Push_Label_Of(marketId) + "大盘推送已开启",
      "收盘后会把大盘图发到这个群。",
      "当前已开启 " + (enabledList.length + (already ? 0 : 1)) + " 个群，最多 " + cap + " 个。",
      "不想收就发 #大盘推送关。"
    ];
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  const Handle_Push_Close = async (e, parsed) => {
    const marketId = Push_Market_Of(parsed);
    const groupId = parsed.groupId || String(e?.group_id ?? "");
    if (!groupId) {
      if (!e?.isMaster) {
        await Pheme?.noPerm?.(e);
        return true;
      }
      await Push_Switch_Set(false);
      await Pheme?.quote?.(e, "大盘推送已全部关闭，所有群都不会再收到大盘图。");
      return true;
    }
    if (!Can_Manage_Group_Push(e, groupId)) {
      await Pheme?.noPerm?.(e);
      return true;
    }
    const pushKey = Push_Sub_Key(marketId, groupId);
    const subList = await store.St_Push_Sub_List(marketId);
    if (!subList.some((row) => row.push_key === pushKey && Number(row.enabled) === 1)) {
      await Pheme?.quote?.(e, "这个群还没开启大盘推送。");
      return true;
    }
    await store.St_Push_Sub_Remove(pushKey);
    await Pheme?.quote?.(e, "大盘推送已关闭，这个群不会再收到大盘图。");
    return true;
  };

  const Handle_Push_List = async (e, parsed) => {
    const marketId = Push_Market_Of(parsed);
    const groupList = (await store.St_Push_Sub_List(marketId)).filter((row) => Number(row.enabled) === 1).map((row) => String(row.target));
    const stateRow = await store.St_Push_State_Get(marketId);
    const currentTarget = "g:" + String(e?.group_id ?? "");
    const lineList = ["大盘推送（" + Push_Label_Of(marketId) + "）"];
    lineList.push((await Push_Switch_Get()) ? "总开关：已开启" : "总开关：已关闭");
    lineList.push("已开启 " + groupList.length + " 个群");
    if (currentTarget !== "g:") lineList.push(groupList.includes(currentTarget) ? "本群：已开启" : "本群：还没开启");
    if (stateRow.last_push) lineList.push("最近一次推送：" + stateRow.last_push);
    if (groupList.length === 0) lineList.push("群主或管理员发 #大盘推送开 就能开启。");
    await Pheme?.send?.(e, lineList.join("\n"));
    return true;
  };

  let cachedAgent = null;
  let cachedAgentVersion = null;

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
    const version = Current_Agent_Version();
    const cacheTag = version ?? "static";
    if (cachedAgent && cachedAgentVersion === cacheTag) return cachedAgent;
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
      cachedAgentVersion = cacheTag;
      return cachedAgent;
    } catch {
      cachedAgent = null;
      cachedAgentVersion = null;
      return null;
    }
  };

  const Execute_Tyche_Parsed = async (e, parsed) => {
    if (parsed.kind === "help") return Handle_Help(e);
    if (parsed.kind === "push") {
      if (parsed.action === "open") return Handle_Push_Open(e, parsed);
      if (parsed.action === "close") return Handle_Push_Close(e, parsed);
      return Handle_Push_List(e, parsed);
    }
    if (parsed.kind === "watch") {
      const action = parsed.action;
      if (action === "add") return Handle_Watch_Add(e, parsed);
      if (action === "remove") return Handle_Watch_Remove(e, parsed);
      if (action === "list") return Handle_Watch_List(e);
      return true;
    }
    if (parsed.kind === "detail") return Handle_Detail(e, parsed);
    return Handle_Chart(e, parsed);
  };

  const Resolve_Tyche_L2 = async (bodyText, parseOptions) => {
    const cleaned = Strip_Tyche_Filler(bodyText);
    if (cleaned && cleaned !== bodyText) {
      const reparsed = Parse_Args(cleaned, parseOptions);
      if (reparsed) return reparsed;
    }
    const candidate = Parse_Detail_Candidate(cleaned || bodyText, parseOptions.market);
    if (!candidate) return null;
    const hit = await Resolve_By_Name(candidate.nameToken, candidate.market);
    if (!hit?.instrument?.code) return null;
    return { kind: "detail", code: hit.instrument.code, market: hit.market, period: candidate.period };
  };

  const Map_L3_Tyche_Intent = async (data, parseOptions, rawText = "") => {
    if (!isL3ParamSafe(data, rawText)) return null;
    const marketId = data.market || parseOptions.market;
    if (data.intent === "detail") {
      let code = data.code;
      let detailMarket = marketId;
      if (!code && data.stockName) {
        const hit = await Resolve_By_Name(data.stockName, detailMarket);
        if (!hit?.instrument?.code) {
          return null;
        }
        code = hit.instrument.code;
        detailMarket = hit.market;
      }
      return { kind: "detail", code, market: detailMarket || "cn", period: data.period || "" };
    }
    const intentTable = {
      help: () => ({ kind: "help" }),
      watch_list: () => ({ kind: "watch", action: "list", tokenList: [], market: marketId }),
      watch_add: () => ({ kind: "watch", action: "add", tokenList: data.tokenList ?? [], market: marketId }),
      watch_remove: () => ({ kind: "watch", action: "remove", tokenList: data.tokenList ?? [], market: marketId }),
      push_open: () => ({ kind: "push", action: "open", market: marketId, groupId: data.groupId ?? "" }),
      push_close: () => ({ kind: "push", action: "close", market: marketId, groupId: data.groupId ?? "" }),
      push_list: () => ({ kind: "push", action: "list", market: marketId, groupId: data.groupId ?? "" }),
      chart: () => ({
        kind: "chart",
        market: data.market || parseOptions.market,
        board: data.board || "",
        indexCode: data.indexCode || "",
        universe: data.universe || "",
        sizeBy: data.sizeBy || parseOptions.sizeBy,
        topN: data.topN || parseOptions.topN
      })
    };
    const buildFn = intentTable[data.intent];
    return buildFn ? buildFn() : null;
  };

  const Reply_L3_Fallback = async (e, reason = "") => {
    if (reason) Hades?.D?.(`L3意图判定: [${reason}]`);
    await Pheme?.quote?.(e, "这条大盘指令没看懂，可以发 #大盘帮助 看看，或直接试 #大盘查看 600519。");
    return true;
  };

  const Store_L3_Miss = (key, missTtlMs) => {
    if (missTtlMs <= 0) return;
    const now = Date.now();
    for (const [entryKey, expireAt] of l3MissCache.entries()) {
      if (expireAt <= now) l3MissCache.delete(entryKey);
    }
    while (l3MissCache.size >= L3_Miss_Max) {
      const oldest = l3MissCache.keys().next().value;
      if (oldest === undefined) break;
      l3MissCache.delete(oldest);
    }
    l3MissCache.set(key, now + missTtlMs);
  };

  const Resolve_Tyche_L3 = async (e, rawText, parseOptions) => {
    const trimmed = String(rawText ?? "").trim();
    if (trimmed.length < 2 || !isStockHashCommand(trimmed)) return false;
    const missTtlMs = Math.max(0, As_Number(Read_Config("Stock_L3_Cooldown_S", 5), 5)) * 1000;
    const key = `${parseOptions.market}|${trimmed.replace(/\s+/g, " ").toLowerCase()}`;
    const missUntil = l3MissCache.get(key) ?? 0;
    if (missUntil > Date.now()) return Reply_L3_Fallback(e, "cached_miss");
    if (missUntil) l3MissCache.delete(key);

    let flight = l3InflightMap.get(key);
    if (!flight) {
      flight = (async () => {
        try {
          const agent = await Resolve_Agent();
          if (!agent?.classifyIntent) return { kind: "fallback", reason: "no_agent" };
          const res = await agent.classifyIntent(Tyche_Intent_Spec, String(e?.msg ?? rawText).trim(), {
            confidenceThreshold: L3_Min_Confidence,
            logger: Hades,
            context: {
              defaultMarket: parseOptions.market,
              defaultSizeBy: parseOptions.sizeBy,
              defaultTopN: parseOptions.topN
            }
          });
          const data = res?.data;
          if (!res?.ok || !data || data.intent === "none" || !Valid_Tyche_Intents.has(data.intent)) {
            return { kind: "fallback", reason: res?.reason ?? "no_intent" };
          }
          const isWrite = Write_Tyche_Intents.has(data.intent);
          const confidence = Number(data.confidence ?? 0);
          if (!Number.isFinite(confidence) || confidence < (isWrite ? L3_Write_Confidence : L3_Min_Confidence)) {
            return { kind: "fallback", reason: "low_confidence" };
          }
          return { kind: "ok", data };
        } catch (error) {
          return { kind: "throw", error };
        }
      })();
      l3InflightMap.set(key, flight);
    }

    let verdict;
    try {
      verdict = await flight;
    } finally {
      if (l3InflightMap.get(key) === flight) l3InflightMap.delete(key);
    }

    if (verdict.kind === "throw") throw verdict.error;
    if (verdict.kind === "fallback") {
      Store_L3_Miss(key, missTtlMs);
      return Reply_L3_Fallback(e, verdict.reason);
    }

    const parsed = await Map_L3_Tyche_Intent(verdict.data, parseOptions, trimmed);
    if (!parsed) {
      Store_L3_Miss(key, missTtlMs);
      return Reply_L3_Fallback(e, "unmapped");
    }
    return Execute_Tyche_Parsed(e, parsed);
  };

  const Dispatch = async (e) => {
    if (!Config_Bool("Stock_Enabled", true)) return false;
    const text = String(e?.msg ?? "").trim();
    if (!text) return false;
    if (!Alias_Pattern.test(text)) return false;
    const rawText = text.replace(Alias_Pattern, "");
    const parseOptions = {
      market: market.defaultMarket,
      sizeBy: As_String(Read_Config("Stock_Size_By", "amount"), "amount"),
      topN: As_Number(Read_Config("Stock_Top_N", 1000), 1000)
    };
    const parsed = Parse_Args(text, parseOptions);
    if (parsed) return Execute_Tyche_Parsed(e, parsed);

    if (/^(?:查看|详情|档案|detail)$/i.test(rawText.trim())) {
      await Pheme?.quote?.(e, "要看哪只股票？带上代码或名字，例如 #大盘查看 600519。");
      return true;
    }

    const { body: bodyText, market: headMarket } = Resolve_Prefix(text);
    const l2Options = headMarket ? { ...parseOptions, market: headMarket } : parseOptions;
    const l2Parsed = await Resolve_Tyche_L2(bodyText, l2Options);
    if (l2Parsed) return Execute_Tyche_Parsed(e, l2Parsed);

    return Resolve_Tyche_L3(e, text, l2Options);
  };

  const Purge_Core = async (now = new Date()) => {
    const dayText = now.toISOString().slice(0, 10);
    if (dayText === lastPurgeDay) return false;
    lastPurgeDay = dayText;
    const result = await deck.Purge({
      klineKeepDays: As_Number(Read_Config("Stock_Kline_Keep_D", 1095), 1095),
      quoteDailyKeepDays: As_Number(Read_Config("Stock_Quote_Daily_Keep_D", 60), 60),
      calendarKeepYears: As_Number(Read_Config("Stock_Calendar_Keep_Y", 2), 2)
    });
    await deck.Checkpoint();
    return result;
  };

  const Purge_Once = async (now = new Date()) => {
    const dayText = now.toISOString().slice(0, 10);
    if (dayText === lastPurgeDay) return false;
    const scheduleBg = Cerberus?.getInstance?.()?.schedule;
    if (typeof scheduleBg === "function") {
      try {
        return await scheduleBg(
          {
            channel: "periodic_bg",
            priority: "P3",
            orderingKey: "tyche:purge",
            kind: "tyche_purge"
          },
          () => Purge_Core(now)
        );
      } catch (err) {
        if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError") return false;
        throw err;
      }
    }
    return Purge_Core(now);
  };

  const Push_Release_Orphans = async (marketId, tradingDate) => {
    const subList = await store.St_Push_Sub_List(marketId);
    for (const row of subList) {
      if (Number(row.enabled) !== 1) continue;
      await store.St_Push_Release(marketId, String(row.target), tradingDate).catch(() => false);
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

  const Resume_Market_Push = async (payload = {}) => {
    if (!started || disposed) return false;
    const marketId = String(payload.marketId || "");
    const profile = market.profileOf(marketId);
    if (!profile || !market.isSupported(marketId)) return false;
    if ((await Push_Switch_Get()) === false) return false;
    const configured = Read_Config("Stock_Push_Markets", enabledMarketList);
    const pushMarketList = (Array.isArray(configured) ? configured : enabledMarketList).filter((id) => market.isSupported(id));
    if (!pushMarketList.includes(marketId)) return false;
    const sessionInfo = await sessionEngine.Resolve(marketId, profile, new Date());
    if (sessionInfo.phase !== "closed" && sessionInfo.phase !== "post") return false;
    const tradingDate = String(sessionInfo.tradingDate ?? "");
    if (!tradingDate) return false;
    if (payload.tradingDate && payload.tradingDate !== tradingDate) return false;
    const stateRow = await store.St_Push_State_Get(marketId);
    if (String(stateRow.last_push ?? "") === tradingDate) return true;
    await Push_Release_Orphans(marketId, tradingDate);
    const targetList = await Push_Target_List(marketId, tradingDate);
    if (targetList.length === 0) return false;
    const roundAbort = new AbortController();
    const previousAbort = pushAbort;
    pushAbort = roundAbort;
    try {
      const prepared = await Push_Prepare_Once(marketId, tradingDate, roundAbort.signal);
      if (!prepared.ok) {
        if (roundAbort.signal.aborted) return false;
        if (Push_Fail_Log_Allowed(marketId, prepared.reason)) Hades.W(`收盘大盘图生成失败: [${profile.label}]`);
        await store.St_Push_State_Save(marketId, { last_push: String(stateRow.last_push ?? ""), last_fail: prepared.reason, last_fail_at: Date.now() });
        return false;
      }
      const sentCount = await Push_Deliver(marketId, tradingDate, prepared.seg, targetList, { signal: roundAbort.signal });
      const pendingLeft = await store.St_Push_Pending(marketId, tradingDate);
      if (pendingLeft === 0) {
        await store.St_Push_State_Save(marketId, { last_push: tradingDate, last_fail: "", last_fail_at: 0 });
        pushAttempts.delete(marketId);
        pushCompleted.set(marketId, String(payload.dateText || tradingDate));
        return true;
      }
      if (roundAbort.signal.aborted) return false;
      if (Push_Fail_Log_Allowed(marketId, "send")) Hades.W(`收盘大盘图推送未完成: [${profile.label}] (成功 ${sentCount} 个, 共 ${targetList.length} 个)`);
      await store.St_Push_State_Save(marketId, { last_push: String(stateRow.last_push ?? ""), last_fail: "send", last_fail_at: Date.now() });
      return false;
    } finally {
      if (pushAbort === roundAbort) pushAbort = previousAbort;
    }
  };

  const Take_Parked_Pushes = async () => {
    const Handover = Handover_Of();
    const items = Handover?.take?.("tyche_push") ?? [];
    for (const item of items) {
      if (!started || disposed) return;
      await Run_Resume_Serial(() => Resume_Market_Push(item?.payload || {}));
    }
  };

  const start = async () => {
    if (disposed) return false;
    if (started) return true;
    started = true;
    currentGen = Moirai?.currentGen ?? currentGen;
    await store.Open();
    await deck.Ensure();
    globalThis[Tyche_Runtime_Symbol] = TycheSource;
    if (!warming) {
      warming = true;

      prewarmImmediate = setImmediate(async () => {
        prewarmImmediate = null;
        let settleFlight = null;
        const flight = new Promise((resolve) => {
          settleFlight = resolve;
        });
        prewarmFlight = flight;
        try {
          const jitterMax = Math.max(0, As_Number(Read_Config("Stock_Prewarm_Jitter_Max_Ms", Prewarm_Jitter_Max_Default_Ms), Prewarm_Jitter_Max_Default_Ms));
          for (const marketId of market.enabledList) {
            if (!started || disposed) break;
            const key = `tyche:prewarm:${instanceId}:${marketId}`;
            const warmMarket = async () => {
              await Ensure_Atlas(marketId, { warm: true }).catch(() => null);
            };
            prewarmPendingKeys.add(key);
            try {
              if (typeof QuantumFlux?.Schedule === "function") {
                await QuantumFlux.Schedule(warmMarket, { key, minMs: 0, maxMs: jitterMax });
              } else {
                await warmMarket();
              }
            } finally {
              prewarmPendingKeys.delete(key);
            }
          }
        } finally {
          warming = false;
          settleFlight();
          if (prewarmFlight === flight) prewarmFlight = null;
        }
      });
    }
    if (typeof store?.Register_Pruner === "function") {
      store.Register_Pruner("tyche", (nowDate) => Purge_Core(nowDate));
    } else if (!purgeTimer) {
      purgeTimer = setInterval(() => {
        Purge_Once().catch(() => {});
      }, Purge_Check_Interval_Ms);
      purgeTimer.unref?.();
      Hestia?.registerStrong?.("Timer", purgeRegId, purgeTimer, () => clearInterval(purgeTimer));
    }
    if (!pushTimer) {
      pushTimer = setInterval(() => {
        Broadcast_Tick().catch(() => {});
      }, Math.max(15000, As_Number(Read_Config("Stock_Push_Tick_Ms", Push_Tick_Default_Ms), Push_Tick_Default_Ms)));
      pushTimer.unref?.();
      Hestia?.registerStrong?.("Timer", pushRegId, pushTimer, () => clearInterval(pushTimer));
    }
    setImmediate(() => {
      void Take_Parked_Pushes().catch(() => {});
    });
    return true;
  };

  const stop = async () => {
    const activePrewarm = prewarmFlight;
    const activePush = pushFlight;
    const Handover = Handover_Of();
    if (Handover?.isParking?.()) {
      const nowDate = new Date();
      for (const record of [...activeMarketPushes.values()]) {
        const profile = market.profileOf(record.marketId);
        if (!profile || record.dateText !== Local_Parts(profile.timeZone, nowDate).dateText || pushCompleted.get(record.marketId) === record.dateText) continue;
        try {
          Handover.park("tyche_push", `${record.marketId}:${record.dateText}`, { marketId: record.marketId, dateText: record.dateText, tradingDate: record.tradingDate || "", attempt: Number(record.attempt) || 0, savedAt: Date.now() }, { ttlMs: Handover_TTL_Ms });
        } catch {}
      }
    }
    started = false;
    try {
      pushAbort?.abort("Tyche_Stop");
    } catch {}
    for (const key of prewarmPendingKeys) QuantumFlux?.Cancel?.(key);
    for (const key of pushPendingKeys) QuantumFlux?.Cancel?.(key);
    warming = false;
    if (prewarmImmediate) {
      clearImmediate(prewarmImmediate);
      prewarmImmediate = null;
      warming = false;
    }
    store?.Register_Pruner?.("tyche", null);
    if (purgeTimer) {
      clearInterval(purgeTimer);
      purgeTimer = null;
    }
    if (pushTimer) {
      clearInterval(pushTimer);
      pushTimer = null;
    }
    Hestia?.unregister?.(purgeRegId);
    Hestia?.unregister?.(pushRegId);
    if (activePrewarm) await activePrewarm;
    if (activePush) await activePush;
    for (const claim of [...inflightClaims.values()]) {
      await store.St_Push_Release(claim.marketId, claim.target, claim.tradingDate).catch(() => false);
    }
    inflightClaims.clear();
    activeMarketPushes.clear();
    pushAttempts.clear();
    pushPrepared.clear();
    pushCompleted.clear();
    await deck.Checkpoint();
    await deck.Close();
    return true;
  };

  const syncGen = (generation) => {
    currentGen = generation ?? Moirai?.currentGen ?? currentGen;
    atlas.Reset();
    sessionEngine.Reset();
    l3InflightMap.clear();
    l3MissCache.clear();
    return currentGen;
  };

  const commit = () => {
    if (disposed) return false;
    globalThis[Tyche_Runtime_Symbol] = TycheSource;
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
    atlas.Reset();
    sessionEngine.Reset();
    Cooldown_Store.clear();
    Push_Fail_Log_Store.clear();
    if (globalThis[Tyche_Runtime_Symbol] === TycheSource) {
      delete globalThis[Tyche_Runtime_Symbol];
    }
    if (ownsStore) {
      await store?.Close?.();
    }
    return true;
  };

  const terminate = dispose;

  class Controller extends plugin {
    constructor() {
      super({
        name: "『咕咕牛』坐吃山空之我是天才交易员",
        event: "message",
        priority: 44,
        rule: Tyche_Rule_List
      });
    }

    async Route(e) {
      const runtime = globalThis[Symbol.for("Yz.CowCoo.MBT.Tyche.Runtime.v1")];
      if (!runtime || typeof runtime.Dispatch !== "function") {
        await Pheme?.quote?.(e, "股票大盘还没准备好，稍后再试。");
        return true;
      }
      try {
        await runtime.Dispatch(e);
      } catch (err) {
        if (DocHub?.report) {
          await DocHub.report(e, "股票大盘指令", err, "", Hades).catch(() => {
            Hades?.E?.("股票大盘指令处理失败:", err);
          });
        } else {
          Hades?.E?.("股票大盘指令处理失败:", err);
        }
        await Pheme?.quote?.(e, "股票大盘这次没处理成功，稍后再试；一直这样的话，可以看看后台日志。");
      }
      return true;
    }
  }

  const TycheSource = {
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
    Render_Watch,
    Build_View,
    Purge_Once,
    Broadcast_Tick,
    deck,
    feed,
    atlas,
    watch,
    market,
    sessionEngine,
    universe,
    store,
    PluginClass: Controller,
    rules: Tyche_Rule_List,
    version: Host_Version
  };

  if (!globalThis[Tyche_Runtime_Symbol]) {
    globalThis[Tyche_Runtime_Symbol] = TycheSource;
  }

  return TycheSource;
}

export default { Tyche };
