import { Feed } from "./Feed.js";
import { Deck } from "./Deck.js";
import { Catalog } from "./Catalog.js";
import { Kairos_Rule_List, Parse_Args, Normalize_Code, Period_Days_Map } from "./Rule.js";
import { Local_Parts, Is_Trading_Time, Is_Disclosure_Window, Date_Range_Text, Cache_Fresh } from "./Session.js";
import { Build_Quote_View, Build_Watch_View, Build_Rank_View, Build_Help_View, Render_Shot, Format_Num, Format_Pct } from "./Painter.js";
import { Normalize_Profile, Has_Profile_Content } from "./Profile.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Is_Group_Manager } from "../infra/Primitives.js";

const Disclaimer_Text = "数据来自公开页面，仅供参考，以基金公司公告为准。";
const Period_Label_Map = { "1m": "近一月", "3m": "近三月", "6m": "近半年", "1y": "近一年", "3y": "近三年", all: "成立以来" };
const Fund_Defaults = {
  Fund_Sources: ["tencent", "eastmoney"],
  Fund_Refresh_Ms: 120000,
  Fund_Estimate_Enabled: true,
  Fund_Estimate_Poll_Ms: 180000,
  Fund_Estimate_TTL_S: 120,
  Fund_Nav_Poll_Ms: 300000,
  Fund_History_TTL_S: 86400,
  Fund_Profile_TTL_S: 86400,
  Fund_Rank_TTL_S: 1800,
  Fund_Request_Timeout_Ms: 8000,
  Fund_Max_Body_Bytes: 1048576,
  Fund_History_Days: 1095,
  Fund_History_Codes_Max: 30,
  Fund_Chart_Points_Max: 240,
  Fund_Heavy_Fetch_Hour_Max: 30,
  Fund_Heavy_Fetch_Day_Max: 100,
  Fund_Cmd_Cooldown_S: 10,
  Fund_Watch_Cooldown_S: 5,
  Fund_Watch_Cap: 30,
  Fund_Push_Enabled: true,
  Fund_Push_Window_Start: "20:00",
  Fund_Push_Window_Min: 240,
  Fund_Push_Tick_Ms: 60000,
  Fund_Push_Jitter_Max_Ms: 900000,
  Fund_Push_Group_Max: 40,
  Fund_Notify_Master_On_Fail: true,
  Fund_Audit_Retain_Days: 180,
  Fund_Nav_Retain_Days: 3650
};

const Cooldown_Store = new Map();
const Push_Alert_Store = new Map();
const Cooldown_Key = (e, scope) => scope + ":" + String(e?.group_id ?? "private") + ":" + String(e?.user_id ?? "private");
const Cooldown_Check = (key, seconds) => {
  const expireAt = Cooldown_Store.get(key) ?? 0;
  const now = Date.now();
  if (expireAt > now) return Math.ceil((expireAt - now) / 1000);
  if (seconds > 0) Cooldown_Store.set(key, now + seconds * 1000);
  return 0;
};

export function Kairos(ctx = {}) {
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
    DocHub = null,
    HotModule = null,
    AgentSource = null,
    CowStore: injectedStore = null,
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
    if (Fund_Defaults[key] !== undefined) return Fund_Defaults[key];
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
  const Config_Num = (key, fallback) => {
    const numeric = Number(Read_Config(key, fallback));
    return Number.isFinite(numeric) ? numeric : fallback;
  };

  const feed = Feed({ Hermes, Hades, DocHub, timeoutMs: Config_Num("Fund_Request_Timeout_Ms", 8000), maxBodyBytes: Config_Num("Fund_Max_Body_Bytes", 1048576) });
  const deck = Deck({ Store: injectedStore, Hades });
  const catalog = Catalog(feed);
  const instanceId = Date.now().toString(36) + ":" + Math.random().toString(36).slice(2, 7);
  const pollRegId = "Kairos:Poll:" + instanceId;
  const pushRegId = "Kairos:Push:" + instanceId;
  let pollTimer = null;
  let pushTimer = null;
  let started = false;
  let disposed = false;
  let pollBusy = false;
  let pushBusy = false;
  let currentGen = Moirai?.currentGen ?? 0;
  const rankCache = new Map();
  const heavyBudget = { hourKey: "", hourCount: 0, dayKey: "", dayCount: 0 };

  const Reply = async (e, text) => {
    if (Pheme?.quote) return Pheme.quote(e, text);
    if (typeof e?.reply === "function") return e.reply(text);
    return false;
  };
  const Send = async (e, payload) => {
    if (Pheme?.send) return Pheme.send(e, payload);
    if (typeof e?.reply === "function") return e.reply(payload);
    return false;
  };
  const Send_Image = async (e, buffer) => {
    const seg = MiaoPluginMBT?.ToImgSeg?.(buffer);
    if (seg) return Send(e, seg);
    return false;
  };
  const Role_Of = (e) => {
    if (e?.isMaster === true) return "master";
    if (Is_Group_Manager(e)) return "group_manager";
    return "user";
  };
  const Audit = async (e, action, target, result, detail = "") => {
    await deck.Audit_Append({ at: Date.now(), actor_uid: String(e?.user_id ?? ""), group_id: String(e?.group_id ?? ""), role: Role_Of(e), action, target: String(target ?? ""), result: String(result ?? ""), detail: String(detail ?? "") });
  };
  const Can_Manage_Group_Push = (e, groupId) => {
    if (e?.isMaster === true) return true;
    if (!Is_Group_Manager(e)) return false;
    const current = String(e?.group_id ?? "");
    return Boolean(current) && String(groupId ?? "") === current;
  };
  const Heavy_Allowed = (cost = 1) => {
    const now = new Date();
    const hourKey = now.toISOString().slice(0, 13);
    const dayKey = now.toISOString().slice(0, 10);
    if (heavyBudget.hourKey !== hourKey) {
      heavyBudget.hourKey = hourKey;
      heavyBudget.hourCount = 0;
    }
    if (heavyBudget.dayKey !== dayKey) {
      heavyBudget.dayKey = dayKey;
      heavyBudget.dayCount = 0;
    }
    if (heavyBudget.hourCount + cost > Config_Num("Fund_Heavy_Fetch_Hour_Max", 30)) return false;
    if (heavyBudget.dayCount + cost > Config_Num("Fund_Heavy_Fetch_Day_Max", 100)) return false;
    heavyBudget.hourCount += cost;
    heavyBudget.dayCount += cost;
    return true;
  };
  const Alert_Push_Fail = async (target, detail) => {
    if (!Config_Bool("Fund_Notify_Master_On_Fail", true)) return;
    const now = Date.now();
    const last = Push_Alert_Store.get(target) ?? 0;
    if (now - last < 30 * 60 * 1000) return;
    Push_Alert_Store.set(target, now);
    try {
      await MasterMsg?.oshirase?.(`基金推送失败：${target}（${String(detail ?? "").slice(0, 60)}）`);
    } catch {}
  };
  const Run_Scheduled = async (kind, taskFn) => {
    const schedule = Cerberus?.getInstance?.()?.schedule;
    if (typeof schedule !== "function") return taskFn();
    try {
      return await schedule({ channel: "periodic_bg", priority: "P3", orderingKey: "kairos:" + kind, kind: "kairos_" + kind }, taskFn);
    } catch (err) {
      if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError") return false;
      throw err;
    }
  };

  const Resolve_Target = async (token = "", options = {}) => {
    const code = Normalize_Code(token);
    if (code) return { code, name: "" };
    return catalog.Resolve(token, options);
  };
  const Estimate_State = (quote = {}, now = new Date()) => {
    if (quote.estimateNav === null || quote.estimateNav === undefined) return "unavailable";
    const today = Local_Parts(now).dateText;
    const estimateDate = String(quote.estimateAt ?? "").slice(0, 10);
    if (quote.navDate && quote.navDate === today && !Is_Trading_Time(now)) return "settled";
    if (estimateDate && estimateDate !== today) return "stale";
    return "live";
  };
  const Quote_Record = (base = {}, valuation = null, now = Date.now()) => {
    const nav = base.nav ?? valuation?.nav ?? null;
    const navDate = base.navDate || valuation?.navDate || "";
    const record = {
      code: base.code ?? valuation?.code ?? "",
      name: base.name || valuation?.name || "",
      nav,
      accNav: base.accNav ?? null,
      navDate,
      dailyPct: base.dailyPct ?? null,
      estimateNav: valuation?.estimateNav ?? null,
      estimatePct: valuation?.estimatePct ?? null,
      estimateAt: valuation?.estimateAt ?? "",
      estimateState: "unavailable",
      source: base.source || (valuation ? "eastmoney_valuation" : "tencent"),
      fetchedAt: now,
      expiresAt: now + Math.max(30, Config_Num("Fund_Refresh_Ms", 120000) / 1000) * 1000,
      lastAccessAt: now
    };
    record.estimateState = Estimate_State(record);
    return record;
  };

  const Load_Quotes = async (codes = [], options = {}) => {
    const cleanList = [...new Set((Array.isArray(codes) ? codes : [codes]).map((code) => String(code ?? "").trim()).filter((code) => /^\d{6}$/.test(code)))];
    if (cleanList.length === 0) return [];
    const now = Date.now();
    const output = new Map();
    const missing = [];
    for (const code of cleanList) {
      const cached = options.force ? null : await deck.Quote_Get(code);
      if (cached && Cache_Fresh(cached, now)) {
        const normalized = {
          ...cached,
          accNav: cached.accNav ?? cached.acc_nav ?? null,
          navDate: cached.navDate ?? cached.nav_date ?? "",
          dailyPct: cached.dailyPct ?? cached.daily_pct ?? null,
          estimateNav: cached.estimateNav ?? cached.estimate_nav ?? null,
          estimatePct: cached.estimatePct ?? cached.estimate_pct ?? null,
          estimateAt: cached.estimateAt ?? cached.estimate_at ?? "",
          estimateState: cached.estimateState ?? cached.estimate_state ?? ""
        };
        output.set(code, { ...normalized, stale: false, estimateState: Estimate_State(normalized) });
      } else missing.push(code);
    }
    if (missing.length > 0) {
      const quotes = await feed.Fetch_Quote(missing, { signal: options.signal });
      const quoteMap = new Map(quotes.map((row) => [row.code, row]));
      const estimateEnabled = Config_Bool("Fund_Estimate_Enabled", true);
      const missingQuoteList = missing.filter((code) => !quoteMap.has(code));
      let valuationMap = new Map();
      if (estimateEnabled || missingQuoteList.length > 0) {
        const valuations = await feed.Fetch_Valuation(estimateEnabled ? missing : missingQuoteList, { signal: options.signal });
        valuationMap = new Map(valuations.map((row) => [row.code, row]));
      }
      for (const code of missing) {
        const valuation = valuationMap.get(code) ?? null;
        const safeValuation = estimateEnabled ? valuation : valuation ? { ...valuation, estimateNav: null, estimatePct: null, estimateAt: "" } : null;
        const base = quoteMap.get(code) ?? { code, name: valuation?.name ?? "", nav: valuation?.nav ?? null, navDate: valuation?.navDate ?? "", source: "eastmoney_valuation" };
        const record = Quote_Record(base, safeValuation, Date.now());
        if (record.nav !== null || record.estimateNav !== null) await deck.Quote_Upsert(record);
        if (record.nav !== null || record.estimateNav !== null) output.set(code, { ...record, stale: false });
        else {
          const fallback = await deck.Quote_Get(code);
          if (fallback) {
            const normalized = {
              ...fallback,
              accNav: fallback.accNav ?? fallback.acc_nav ?? null,
              navDate: fallback.navDate ?? fallback.nav_date ?? "",
              dailyPct: fallback.dailyPct ?? fallback.daily_pct ?? null,
              estimateNav: fallback.estimateNav ?? fallback.estimate_nav ?? null,
              estimatePct: fallback.estimatePct ?? fallback.estimate_pct ?? null,
              estimateAt: fallback.estimateAt ?? fallback.estimate_at ?? "",
              estimateState: fallback.estimateState ?? fallback.estimate_state ?? ""
            };
            output.set(code, { ...normalized, stale: true, estimateState: Estimate_State(normalized) });
          }
        }
      }
    }
    return cleanList.map((code) => output.get(code)).filter(Boolean);
  };
  const Load_Quote = async (code, options = {}) => {
    const list = await Load_Quotes([code], options);
    return list[0] ?? null;
  };

  const Nav_Payload_Of = (rows = []) => ({
    dates: rows.map((row) => row.date),
    nav: rows.map((row) => row.nav),
    acc: rows.map((row) => row.accNav ?? null),
    pct: rows.map((row) => row.dailyPct ?? null)
  });
  const Rows_From_Payload = (payload = {}) => {
    const dates = Array.isArray(payload?.dates) ? payload.dates : [];
    return dates.map((date, index) => ({ date, nav: payload.nav?.[index] ?? null, accNav: payload.acc?.[index] ?? null, dailyPct: payload.pct?.[index] ?? null })).filter((row) => row.date && Number.isFinite(Number(row.nav)));
  };
  const Merge_Nav = (left = [], right = []) => {
    const map = new Map();
    for (const row of left) if (row?.date) map.set(row.date, { ...row });
    for (const row of right) if (row?.date) map.set(row.date, { ...(map.get(row.date) ?? {}), ...row });
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  };
  const Load_History = async (code, period = "1y", options = {}) => {
    const days = Math.min(Config_Num("Fund_History_Days", 1095), Period_Days_Map[period] ?? 366);
    const now = Date.now();
    const cached = await deck.Nav_Get(code);
    const cachedRows = cached?.payload ? Rows_From_Payload(cached.payload) : [];
    const cacheFresh = cached && Cache_Fresh({ expires_at: Number(cached.fetched_at ?? 0) + Config_Num("Fund_History_TTL_S", 86400) * 1000 }, now);
    let rows = cachedRows;
    let profile = null;
    if (options.force || !cacheFresh) {
      if (!Heavy_Allowed(1)) return { rows: cachedRows.filter((row) => row.date >= Date_Range_Text(days).startDate), profile: null, stale: true, blocked: true };
      let fetchedRows = [];
      if (days <= 93) {
        const range = Date_Range_Text(days);
        for (let page = 1; page <= 3; page += 1) {
          const pageData = await feed.Fetch_Lsjz(code, { pageIndex: page, startDate: range.startDate, endDate: range.endDate, signal: options.signal });
          if (!pageData || pageData.rows.length === 0) break;
          fetchedRows = Merge_Nav(fetchedRows, pageData.rows);
          if (fetchedRows.length >= days || pageData.total <= page * 20) break;
        }
      }
      if (fetchedRows.length === 0) {
        const ping = await feed.Fetch_Pingzhong(code, { days: Config_Num("Fund_History_Days", 1095), signal: options.signal });
        if (ping) {
          fetchedRows = ping.rows;
          profile = ping.profile;
        }
      }
      if (fetchedRows.length > 0) {
        rows = Merge_Nav(cachedRows, fetchedRows);
        const cutoff = Date_Range_Text(Config_Num("Fund_History_Days", 1095)).startDate;
        rows = rows.filter((row) => row.date >= cutoff);
        await deck.Nav_Save(code, Nav_Payload_Of(rows), { from_date: rows[0]?.date ?? "", to_date: rows[rows.length - 1]?.date ?? "", source: "eastmoney", fetched_at: now });
      }
    }
    const cutoff = Date_Range_Text(days).startDate;
    const filtered = rows.filter((row) => row.date >= cutoff);
    return { rows: filtered, profile, stale: !cacheFresh && filtered.length > 0 };
  };

  const Header_Index = (headers = [], name = "") => {
    const target = String(name).replace(/\s+/g, "");
    return headers.findIndex((item) => String(item).replace(/\s+/g, "").includes(target));
  };
  const Map_Archive = (archive = {}, names = []) => {
    const headers = archive.headers ?? [];
    const indexList = names.map((name) => Header_Index(headers, name));
    if (indexList.every((index) => index < 0)) return [];
    return (archive.rows ?? []).map((cells) => {
      const row = {};
      names.forEach((name, index) => {
        row[name] = indexList[index] >= 0 ? String(cells[indexList[index]] ?? "").trim() : "";
      });
      return row;
    });
  };
  const Load_Profile = async (code, options = {}) => {
    const now = Date.now();
    const cached = await deck.Profile_Get(code);
    const cachedProfile = cached ? Normalize_Profile(cached.payload ?? {}, code) : {};
    if (!options.force && cached && Cache_Fresh(cached, now)) {
      let holdings = (await deck.Disclosure_Get(code, "holdings"))?.payload?.rows ?? [];
      let scale = (await deck.Disclosure_Get(code, "scale"))?.payload?.rows ?? [];
      let holders = (await deck.Disclosure_Get(code, "holders"))?.payload?.rows ?? [];
      if (holdings.length === 0 && scale.length === 0 && holders.length === 0) {
        const holdingsArchive = await feed.Fetch_Archive("jjcc", code, { topline: 10, signal: options.signal });
        const scaleArchive = await feed.Fetch_Archive("gmbd", code, { signal: options.signal });
        const holdersArchive = await feed.Fetch_Archive("cyrjg", code, { signal: options.signal });
        holdings = Map_Archive(holdingsArchive ?? {}, ["股票代码", "股票名称", "占净值比例", "持股数", "持仓市值"]);
        scale = Map_Archive(scaleArchive ?? {}, ["日期", "期间申购", "期间赎回", "期末总份额", "期末净资产"]);
        holders = Map_Archive(holdersArchive ?? {}, ["公告日期", "机构持有比例", "个人持有比例", "内部持有比例", "总份额"]);
        const expiresAt = now + Config_Num("Fund_Profile_TTL_S", 86400) * 1000;
        if (holdings.length > 0) await deck.Disclosure_Save(code, "holdings", holdingsArchive?.reportDate ?? "", { rows: holdings }, { source: "eastmoney_f10", fetched_at: now, expires_at: expiresAt });
        if (scale.length > 0) await deck.Disclosure_Save(code, "scale", scaleArchive?.reportDate ?? "", { rows: scale }, { source: "eastmoney_f10", fetched_at: now, expires_at: expiresAt });
        if (holders.length > 0) await deck.Disclosure_Save(code, "holders", holdersArchive?.reportDate ?? "", { rows: holders }, { source: "eastmoney_f10", fetched_at: now, expires_at: expiresAt });
      }
      return { profile: cachedProfile, holdings, scale, holders, ranks: cachedProfile.ranks ?? [], stale: false };
    }
    if (!Heavy_Allowed(1)) return { profile: cachedProfile, holdings: [], scale: [], holders: [], ranks: cachedProfile.ranks ?? [], stale: true, blocked: true };
    const ping = await feed.Fetch_Pingzhong(code, { days: 365, signal: options.signal });
    const profilePage = await feed.Fetch_Profile_Page(code, { signal: options.signal });
    const periodRanks = await feed.Fetch_Period_Rank(code, { signal: options.signal });
    const profile = Normalize_Profile({ ...(ping?.profile ?? {}), ...profilePage, ranks: periodRanks }, code);
    const holdingsArchive = await feed.Fetch_Archive("jjcc", code, { topline: 10, signal: options.signal });
    const scaleArchive = await feed.Fetch_Archive("gmbd", code, { signal: options.signal });
    const holdersArchive = await feed.Fetch_Archive("cyrjg", code, { signal: options.signal });
    const holdings = Map_Archive(holdingsArchive ?? {}, ["股票代码", "股票名称", "占净值比例", "持股数", "持仓市值"]);
    const scale = Map_Archive(scaleArchive ?? {}, ["日期", "期间申购", "期间赎回", "期末总份额", "期末净资产"]);
    const holders = Map_Archive(holdersArchive ?? {}, ["公告日期", "机构持有比例", "个人持有比例", "内部持有比例", "总份额"]);
    const expiresAt = now + Config_Num("Fund_Profile_TTL_S", 86400) * 1000;
    if (Has_Profile_Content(profile)) await deck.Profile_Save(code, profile, { source: "eastmoney_pingzhong", fetched_at: now, expires_at: expiresAt });
    if (holdings.length > 0) await deck.Disclosure_Save(code, "holdings", holdingsArchive?.reportDate ?? "", { rows: holdings }, { source: "eastmoney_f10", fetched_at: now, expires_at: expiresAt });
    if (scale.length > 0) await deck.Disclosure_Save(code, "scale", scaleArchive?.reportDate ?? "", { rows: scale }, { source: "eastmoney_f10", fetched_at: now, expires_at: expiresAt });
    if (holders.length > 0) await deck.Disclosure_Save(code, "holders", holdersArchive?.reportDate ?? "", { rows: holders }, { source: "eastmoney_f10", fetched_at: now, expires_at: expiresAt });
    return { profile, holdings, scale, holders, ranks: profile.ranks ?? [], stale: false };
  };

  const Load_Rank = async (period = "1y", options = {}) => {
    const now = Date.now();
    const cached = rankCache.get(period);
    if (!options.force && cached && cached.expiresAt > now) return cached.rows;
    if (!Heavy_Allowed(1)) return cached?.rows ?? [];
    const range = Date_Range_Text(Period_Days_Map[period] ?? 366);
    const rows = await feed.Fetch_Rank({ count: 20, startDate: range.startDate, endDate: range.endDate, signal: options.signal });
    if (rows.length > 0) rankCache.set(period, { rows, expiresAt: now + Config_Num("Fund_Rank_TTL_S", 1800) * 1000 });
    return rows;
  };

  const Render_Quote = async (e, target, parsed, quote) => {
    const period = parsed.period || "1y";
    const [historyResult, detailResult] = await Promise.all([
      Load_History(target.code, period),
      Load_Profile(target.code)
    ]);
    const displayName = detailResult.profile?.name || quote.name || target.name || "基金";
    const detailData = {
      code: target.code,
      name: displayName,
      profile: detailResult.profile ?? {},
      ranks: detailResult.ranks ?? detailResult.profile?.ranks ?? [],
      holdings: detailResult.holdings ?? [],
      scale: detailResult.scale ?? [],
      holders: detailResult.holders ?? []
    };
    const view = Build_Quote_View({ ...quote, name: displayName }, {
      width: 920,
      periodLabel: Period_Label_Map[period] ?? period,
      historyRows: historyResult.rows ?? [],
      historyStale: Boolean(historyResult.stale),
      detailData
    });
    const rendered = await Render_Shot(Morpheus, Hades, "Kairos-Fund-Quote", "fund/fund_quote.html", view);
    if (rendered.ok && (await Send_Image(e, rendered.buffer))) return true;
    const lineList = [
      `${displayName} ${target.code}`,
      `单位净值 ${view.navText}（${view.navDate || "--"}） 日涨跌 ${view.dailyPctText}`,
      view.estimateState === "unavailable" ? "暂无盘中估值" : `${view.estimateLabel} ${view.estimateNavText} / ${view.estimatePctText}${view.estimateAt ? "（" + view.estimateAt + "）" : ""}`,
      view.history.empty ? "暂无净值走势数据" : `区间走势 ${view.periodLabel}：${view.history.firstDate} ${view.history.firstNav} → ${view.history.lastDate} ${view.history.lastNav}（${view.history.changeText}）`,
      view.detail.profile?.type ? `基金类型 ${view.detail.profile.type}${view.detail.profile.company ? " / " + view.detail.profile.company : ""}` : "",
      Disclaimer_Text
    ].filter(Boolean);
    return Send(e, lineList.join("\n"));
  };
  const Render_Rank = async (e, period, rows) => {
    const view = Build_Rank_View(rows, { width: 1048, period, periodLabel: Period_Label_Map[period] ?? period });
    const rendered = await Render_Shot(Morpheus, Hades, "Kairos-Fund-Rank", "fund/fund_rank.html", view);
    if (rendered.ok && (await Send_Image(e, rendered.buffer))) return true;
    const lines = rows.slice(0, 10).map((row, index) => `${index + 1}. ${row.name} ${row.code} ${Format_Pct(row.yearPct)}`);
    return Send(e, lines.length > 0 ? lines.join("\n") : "排行数据暂时取不到，稍后再试。");
  };
  const Render_Help = async (e) => {
    const view = Build_Help_View({ width: 920, estimateEnabled: Config_Bool("Fund_Estimate_Enabled", true), watchCap: Config_Num("Fund_Watch_Cap", 30) });
    const rendered = await Render_Shot(Morpheus, Hades, "Kairos-Fund-Help", "help/fund_help.html", view);
    if (rendered.ok && (await Send_Image(e, rendered.buffer))) return true;
    return Send(e, ["#基金 帮助", "用法：#基金 161725 [周期]｜#基金 搜索 白酒｜#基金 排行 1y｜#基金 自选 添加 161725｜#基金 推送 开启", Disclaimer_Text].join("\n"));
  };

  const Handle_Quote = async (e, parsed) => {
    const remain = Cooldown_Check(Cooldown_Key(e, "quote"), Config_Num("Fund_Cmd_Cooldown_S", 10));
    if (remain > 0) return Reply(e, `别急，${remain} 秒后再查。`);
    if (!parsed.keyword) return Reply(e, "要看哪只基金？带上代码或名称，例如 #基金 161725。");
    const target = await Resolve_Target(parsed.keyword, { signal: undefined });
    if (!target) return Reply(e, "没找到这只基金，看看代码或名称对不对。");
    const quote = await Load_Quote(target.code);
    if (!quote) return Reply(e, "这次没取到基金数据，稍后再试。");
    return Render_Quote(e, target, parsed, { ...quote, name: quote.name || target.name });
  };
  const Handle_Search = async (e, parsed) => {
    if (!parsed.keyword) return Reply(e, "要搜什么？例如 #基金 搜索 白酒。");
    const rows = await feed.Fetch_Search(parsed.keyword);
    if (rows.length === 0) return Reply(e, "没搜到相关基金，换个代码或名称试试。");
    return Send(e, rows.slice(0, 10).map((row) => `${row.code} ${row.name}${row.type ? "（" + row.type + "）" : ""}`).join("\n"));
  };
  const Handle_Rank = async (e, parsed) => {
    const remain = Cooldown_Check(Cooldown_Key(e, "rank"), 10);
    if (remain > 0) return Reply(e, `排行刚查过，${remain} 秒后再看。`);
    const rows = await Load_Rank(parsed.period);
    return Render_Rank(e, parsed.period, rows);
  };
  const Handle_Watch = async (e, parsed) => {
    const uid = String(e?.user_id ?? "");
    if (!uid) return Reply(e, "先在聊天里发一次自选指令再试。");
    const cap = Math.max(1, Config_Num("Fund_Watch_Cap", 30));
    if (parsed.subAction === "add") {
      const remain = Cooldown_Check(Cooldown_Key(e, "watch"), Config_Num("Fund_Watch_Cooldown_S", 5));
      if (remain > 0) return Reply(e, `别急，${remain} 秒后再加。`);
      const tokens = parsed.tokenList.length > 0 ? parsed.tokenList : [parsed.keyword];
      const resolved = [];
      for (const token of tokens) {
        const target = await Resolve_Target(token);
        if (target) resolved.push(target);
      }
      if (resolved.length === 0) return Reply(e, "没找到要添加的基金，看看代码或名称对不对。");
      const count = await deck.Watch_Count(uid);
      if (count + resolved.length > cap) return Reply(e, `自选最多 ${cap} 只，先删掉一些再加。`);
      const existing = await deck.Watch_List(uid);
      const nextSort = existing.reduce((max, row) => Math.max(max, Number(row.sort) || 0), 0) + 1;
      const rows = resolved.map((row, index) => ({ code: row.code, name: row.name, sort: nextSort + index, added_at: Date.now() }));
      const ok = await deck.Watch_Add(uid, rows);
      if (!ok) return Reply(e, "自选没保存成功，稍后再试。");
      await Audit(e, "watch_add", rows.map((row) => row.code).join(","), "ok");
      return Send(e, `已加入自选：${rows.map((row) => row.code + (row.name ? " " + row.name : "")).join("、")}`);
    }
    if (parsed.subAction === "remove") {
      const codes = parsed.tokenList.map((token) => Normalize_Code(token)).filter(Boolean);
      const all = parsed.tokenList.some((token) => ["全部", "all"].includes(String(token).toLowerCase()));
      if (!all && codes.length === 0) return Reply(e, "要删哪只？例如 #基金 自选 删除 161725。");
      const ok = await deck.Watch_Remove(uid, all ? null : codes);
      if (!ok) return Reply(e, "自选没删成功，稍后再试。");
      await Audit(e, "watch_remove", all ? "all" : codes.join(","), "ok");
      return Send(e, all ? "自选已清空。" : `已从自选删除：${codes.join("、")}`);
    }
    const rows = await deck.Watch_List(uid);
    if (rows.length === 0) return Reply(e, "自选里还没有基金，发送「#基金 自选 添加 161725」添加。");
    const quotes = await Load_Quotes(rows.map((row) => row.code));
    const quoteMap = new Map(quotes.map((row) => [row.code, row]));
    const view = Build_Watch_View(rows.map((row) => ({ ...row, ...(quoteMap.get(row.code) ?? {}) })));
    const rendered = await Render_Shot(Morpheus, Hades, "Kairos-Fund-Watch", "fund/fund_watch.html", view);
    if (rendered.ok && (await Send_Image(e, rendered.buffer))) return true;
    return Send(e, rows.map((row) => {
      const quote = quoteMap.get(row.code);
      return `${row.code} ${row.name || quote?.name || ""} ${quote ? Format_Num(quote.nav) + " " + Format_Pct(quote.dailyPct) : "暂无"}`;
    }).join("\n"));
  };
  const Handle_Push = async (e, parsed) => {
    const currentGroup = String(e?.group_id ?? "");
    const groupId = parsed.groupId || currentGroup;
    if (parsed.subAction === "list") {
      const list = (await deck.Push_Sub_List()).filter((row) => !currentGroup || row.target === "g:" + currentGroup || e?.isMaster === true);
      if (list.length === 0) return Reply(e, "当前没有开启基金推送。");
      return Send(e, list.map((row) => `${row.target} ${row.enabled ? "已开启" : "已关闭"}`).join("\n"));
    }
    if (!groupId) return Reply(e, "推送需要在群里开启，或由主人指定群号。");
    if (!Can_Manage_Group_Push(e, groupId)) return Reply(e, "只有当前群管理员或主人可以开关基金推送。");
    const key = "fund:g:" + groupId;
    if (parsed.subAction === "open") {
      const list = await deck.Push_Sub_List();
      const enabledCount = list.filter((row) => row.enabled && row.target.startsWith("g:")).length;
      if (enabledCount >= Config_Num("Fund_Push_Group_Max", 40) && !list.some((row) => row.push_key === key)) return Reply(e, "基金推送群数已达上限，先关掉一些再加。");
      const ok = await deck.Push_Sub_Add({ push_key: key, kind: "nav", target: "g:" + groupId, owner_uid: String(e?.user_id ?? ""), enabled: 1, created_at: Date.now() });
      if (!ok) return Reply(e, "推送没开成功，稍后再试。");
      await Audit(e, "push_open", "g:" + groupId, "ok");
      return Send(e, "基金推送已开启，净值披露后会发到本群。");
    }
    if (parsed.subAction === "close") {
      const ok = await deck.Push_Sub_Remove(key);
      if (!ok) return Reply(e, "推送没关成功，稍后再试。");
      await Audit(e, "push_close", "g:" + groupId, "ok");
      return Send(e, "基金推送已关闭。");
    }
    return Reply(e, "用法：#基金 推送 开启｜#基金 推送 关闭｜#基金 推送 列表。");
  };
  const Handle_Admin = async (e, parsed) => {
    if (e?.isMaster !== true) return Reply(e, "只有主人可以查看数据源和审计。");
    const sub = String(parsed.subAction ?? "");
    if (sub === "数据源") {
      const list = feed.Health_List();
      if (list.length === 0) return Send(e, "还没有数据源请求记录。");
      for (const row of list) await deck.Source_Save(row);
      return Send(e, list.map((row) => `${row.source_id}/${row.capability} ${row.state} 失败${row.fail_count} ${row.last_error || ""}`).join("\n"));
    }
    if (sub === "审计") {
      const rows = await deck.Audit_List(Number(parsed.keyword) || 20);
      if (rows.length === 0) return Send(e, "审计记录为空。");
      return Send(e, rows.map((row) => `${new Date(row.at).toISOString().slice(0, 19)} ${row.role} ${row.action} ${row.target} ${row.result}`).join("\n"));
    }
    if (sub === "巡检") {
      const list = feed.Health_List();
      return Send(e, `数据源 ${list.length} 项，失败 ${list.filter((row) => row.state !== "ok").length} 项；请求 ${feed.Stats().requests} 次。`);
    }
    if (sub === "刷新") {
      const target = await Resolve_Target(parsed.keyword || parsed.code);
      if (!target) return Reply(e, "没找到要刷新的基金。");
      const quote = await Load_Quote(target.code, { force: true });
      await Audit(e, "refresh", target.code, quote ? "ok" : "fail");
      return Send(e, quote ? `已刷新 ${target.code} ${quote.name || ""}` : "刷新没取到数据。");
    }
    return Reply(e, "用法：#基金 数据源｜#基金 巡检｜#基金 审计｜#基金 刷新 161725。");
  };

  const Dispatch = async (e) => {
    const text = String(e?.msg ?? "");
    const parsed = Parse_Args(text);
    if (parsed.action === "help") return Render_Help(e);
    if (parsed.action === "admin") return Handle_Admin(e, parsed);
    if (parsed.action === "search") return Handle_Search(e, parsed);
    if (parsed.action === "history" || parsed.action === "profile") return Handle_Quote(e, parsed);
    if (parsed.action === "rank") return Handle_Rank(e, parsed);
    if (parsed.action === "watch") return Handle_Watch(e, parsed);
    if (parsed.action === "push") return Handle_Push(e, parsed);
    return Handle_Quote(e, parsed);
  };

  const Poll_Once = async () => {
    if (!started || disposed || pollBusy) return false;
    if (!Is_Trading_Time(new Date())) return false;
    if (Cerberus?.getInstance?.()?.tier === 1) return false;
    pollBusy = true;
    try {
      const subList = (await deck.Push_Sub_List()).filter((row) => row.enabled);
      const ownerList = [...new Set(subList.map((row) => row.owner_uid).filter(Boolean))];
      const codeSet = new Set();
      for (const uid of ownerList) {
        for (const row of await deck.Watch_List(uid)) codeSet.add(row.code);
      }
      if (codeSet.size === 0) return false;
      await Load_Quotes([...codeSet]);
      return true;
    } finally {
      pollBusy = false;
    }
  };
  const Push_Once = async () => {
    if (!started || disposed || pushBusy) return false;
    if (!Config_Bool("Fund_Push_Enabled", true)) return false;
    const now = new Date();
    if (!Is_Disclosure_Window(now, String(Read_Config("Fund_Push_Window_Start", "20:00")), Config_Num("Fund_Push_Window_Min", 240))) return false;
    pushBusy = true;
    try {
      const today = Local_Parts(now).dateText;
      const subList = (await deck.Push_Sub_List()).filter((row) => row.enabled && row.target.startsWith("g:"));
      let sent = 0;
      for (const sub of subList) {
        const groupId = sub.target.slice(2);
        const watchList = sub.owner_uid ? await deck.Watch_List(sub.owner_uid) : [];
        if (watchList.length === 0) continue;
        const quotes = await Load_Quotes(watchList.map((row) => row.code));
        const freshList = quotes.filter((row) => row.navDate === today);
        if (freshList.length === 0) continue;
        const claimed = await deck.Push_Claim(sub.target, "nav", today);
        if (!claimed) continue;
        let ok = false;
        try {
          const group = typeof Bot !== "undefined" && typeof Bot.pickGroup === "function" ? Bot.pickGroup(groupId) : null;
          if (group && typeof group.sendMsg === "function") {
            const text = freshList.map((row) => `${row.name || row.code} ${row.code} 净值 ${Format_Num(row.nav)}（${row.navDate}）${row.estimateState === "unavailable" ? "" : " 估值 " + Format_Num(row.estimateNav)}`).join("\n");
            const payload = `${text}\n${Disclaimer_Text}`;
            const deliverOutbox = Cerberus?.getInstance?.()?.deliverOutbox;
            if (typeof deliverOutbox === "function") {
              const outboxRes = await deliverOutbox({ outboxId: `kairos_push:${sub.target}:${today}`, taskId: `kairos:${sub.target}:${today}`, channel: "kairos_push", target: sub.target, payload: { day: today, suppressOnRestart: true } }, () => group.sendMsg(payload));
              ok = outboxRes?.ok === true && (outboxRes?.state === "sent" || outboxRes?.via === "direct");
            } else {
              await group.sendMsg(payload);
              ok = true;
            }
          }
        } catch {
          ok = false;
        }
        if (ok) {
          await deck.Push_Mark(sub.target, "nav", today, 1);
          sent += 1;
        } else {
          await deck.Push_Release(sub.target, "nav", today);
          await deck.Push_Sub_Bump(sub.push_key, 5);
          await Alert_Push_Fail(sub.target, "投递失败");
        }
      }
      return sent > 0;
    } finally {
      pushBusy = false;
    }
  };

  const start = async () => {
    if (disposed) return false;
    if (started) return true;
    started = true;
    currentGen = Moirai?.currentGen ?? currentGen;
    await deck.Open();
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        Run_Scheduled("poll", () => Poll_Once()).catch(() => {});
      }, Math.max(60000, Config_Num("Fund_Estimate_Poll_Ms", 180000)));
      pollTimer.unref?.();
      Hestia?.registerStrong?.("Timer", pollRegId, pollTimer, () => clearInterval(pollTimer));
    }
    if (!pushTimer) {
      pushTimer = setInterval(() => {
        Run_Scheduled("push", () => Push_Once()).catch(() => {});
      }, Math.max(30000, Config_Num("Fund_Push_Tick_Ms", 60000)));
      pushTimer.unref?.();
      Hestia?.registerStrong?.("Timer", pushRegId, pushTimer, () => clearInterval(pushTimer));
    }
    return true;
  };
  const stop = async () => {
    started = false;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (pushTimer) {
      clearInterval(pushTimer);
      pushTimer = null;
    }
    Hestia?.unregister?.(pollRegId);
    Hestia?.unregister?.(pushRegId);
    await deck.Checkpoint();
    return true;
  };
  const dispose = async () => {
    if (disposed) return true;
    disposed = true;
    await stop();
    catalog.Reset();
    rankCache.clear();
    return true;
  };
  const syncGen = (generation) => {
    currentGen = generation ?? Moirai?.currentGen ?? currentGen;
    catalog.Reset();
    return currentGen;
  };
  const commit = () => !disposed;

  class Controller extends plugin {
    constructor() {
      super({ name: "『咕咕牛』基金", event: "message", priority: 45, rule: Kairos_Rule_List });
    }
    async Route(e) {
      try {
        await Dispatch(e);
      } catch (err) {
        if (DocHub?.report) {
          await DocHub.report(e, "基金指令", err, "", Hades).catch(() => {
            Hades?.E?.("基金指令处理失败:", err);
          });
        } else {
          Hades?.E?.("基金指令处理失败:", err);
        }
        await Reply(e, "基金这次没处理成功，稍后再试。");
      }
      return true;
    }
  }

  return {
    instanceId,
    commit,
    start,
    stop,
    dispose,
    terminate: dispose,
    syncGen,
    Dispatch,
    Poll_Once,
    Push_Once,
    Render_Help,
    deck,
    feed,
    catalog,
    store: injectedStore,
    PluginClass: Controller,
    rules: Kairos_Rule_List,
    version: Host_Version
  };
}

export default { Kairos };
