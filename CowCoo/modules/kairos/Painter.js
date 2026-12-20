import { Avatar_Url_Of } from "./Profile.js";

const Format_Num = (value, digits = 4) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "--";
  return numeric.toFixed(digits);
};

const Format_Pct = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "--";
  return (numeric > 0 ? "+" : "") + numeric.toFixed(2) + "%";
};

const Format_Text = (value, fallback = "--") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

const Sample_Rows = (rows = [], max = 240) => {
  const list = Array.isArray(rows) ? rows.filter((row) => Number.isFinite(Number(row?.nav))) : [];
  if (list.length <= max) return list.map((row) => ({ ...row }));
  const bucketSize = Math.ceil(list.length / max);
  const output = [];
  for (let index = 0; index < list.length; index += bucketSize) {
    const bucket = list.slice(index, index + bucketSize);
    if (bucket.length === 0) continue;
    let low = bucket[0];
    let high = bucket[0];
    for (const row of bucket) {
      if (Number(row.nav) < Number(low.nav)) low = row;
      if (Number(row.nav) > Number(high.nav)) high = row;
    }
    const ordered = low.date <= high.date ? [low, high] : [high, low];
    for (const row of ordered) {
      if (output.length >= max) break;
      if (output.length === 0 || output[output.length - 1].date !== row.date) output.push({ ...row });
    }
  }
  return output;
};

const Build_Chart = (rows = [], width = 820, height = 220) => {
  const points = Sample_Rows(rows, 240);
  if (points.length === 0) return { points: [], path: "", area: "", min: 0, max: 0, first: null, last: null };
  const values = points.map((row) => Number(row.nav));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const padX = 18;
  const padY = 18;
  const plotWidth = Math.max(1, width - padX * 2);
  const plotHeight = Math.max(1, height - padY * 2);
  const stepX = points.length > 1 ? plotWidth / (points.length - 1) : 0;
  const coordList = points.map((row, index) => ({ x: Number((padX + stepX * index).toFixed(2)), y: Number((padY + plotHeight - ((Number(row.nav) - min) / span) * plotHeight).toFixed(2)) }));
  const path = coordList.map((point, index) => (index === 0 ? "M" : "L") + point.x + " " + point.y).join(" ");
  const area = path + " L" + coordList[coordList.length - 1].x + " " + (padY + plotHeight) + " L" + coordList[0].x + " " + (padY + plotHeight) + " Z";
  return { points: points.map((row, index) => ({ ...row, x: coordList[index].x, y: coordList[index].y, navText: Format_Num(row.nav), pctText: Format_Pct(row.dailyPct) })), path, area, min, max, first: points[0], last: points[points.length - 1] };
};

const Build_Quote_View = (quote = {}, options = {}) => {
  const width = Number(options.width) || 920;
  const estimateState = Format_Text(quote.estimateState, "unavailable");
  const code = Format_Text(quote.code);
  const name = Format_Text(quote.name, "基金");
  const periodLabel = Format_Text(options.periodLabel, "近一年");
  const history = Build_History_View(Array.isArray(options.historyRows) ? options.historyRows : [], { width, code, name, periodLabel, stale: options.historyStale });
  const detailSource = options.detailData && typeof options.detailData === "object" ? options.detailData : {};
  const detailName = Format_Text(detailSource.name || detailSource.profile?.name, name);
  const detail = Build_Detail_View({ ...detailSource, code, name: detailName }, { width });
  return {
    width,
    code,
    name,
    navText: Format_Num(quote.nav),
    accNavText: Format_Num(quote.accNav),
    navDate: Format_Text(quote.navDate),
    dailyPctText: Format_Pct(quote.dailyPct),
    dailyClass: Number(quote.dailyPct) > 0 ? "up" : Number(quote.dailyPct) < 0 ? "down" : "flat",
    estimateNavText: estimateState === "unavailable" ? "" : Format_Num(quote.estimateNav),
    estimatePctText: estimateState === "unavailable" ? "" : Format_Pct(quote.estimatePct),
    estimateAt: Format_Text(quote.estimateAt),
    estimateState,
    estimateLabel: estimateState === "live" ? "盘中估算，非官方净值" : estimateState === "settled" ? "官方净值已披露，估值仅参考" : estimateState === "stale" ? "估算时间较早，仅供参考" : "暂无盘中估值",
    sourceLabel: Format_Text(quote.source, "公开数据"),
    stale: Boolean(quote.stale),
    staleLabel: quote.stale || options.historyStale ? "数据源暂时不可用，显示最近一次缓存" : "",
    periodLabel,
    history,
    detail,
    disclaimer: "数据来自公开页面，仅供参考，以基金公司公告为准；披露数据按报告期更新。"
  };
};

const Build_History_View = (rows = [], options = {}) => {
  const width = Number(options.width) || 920;
  const chart = Build_Chart(rows, width - 60, 220);
  const first = chart.first;
  const last = chart.last;
  const change = first && last && Number(first.nav) > 0 ? ((Number(last.nav) - Number(first.nav)) / Number(first.nav)) * 100 : null;
  return {
    width,
    code: Format_Text(options.code),
    name: Format_Text(options.name, "基金"),
    periodLabel: Format_Text(options.periodLabel, "近一年"),
    chart,
    firstDate: first?.date ?? "--",
    lastDate: last?.date ?? "--",
    firstNav: first ? Format_Num(first.nav) : "--",
    lastNav: last ? Format_Num(last.nav) : "--",
    changeText: Format_Pct(change),
    changeClass: Number(change) > 0 ? "up" : Number(change) < 0 ? "down" : "flat",
    rowCount: rows.length,
    empty: chart.points.length === 0,
    staleLabel: options.stale ? "数据源暂时不可用，显示最近一次缓存" : "",
    disclaimer: "单位净值走势，数据来自公开页面，以基金公司公告为准。"
  };
};

const Pct_Class = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "flat";
  return numeric > 0 ? "up" : numeric < 0 ? "down" : "flat";
};

const Rate_Text = (value) => {
  const text = Format_Text(value, "");
  return text ? text + "%" : "--";
};

const Quartile_Class_Map = { 优秀: "great", 良好: "good", 一般: "mid", 不佳: "poor" };

const Build_Detail_View = (data = {}, options = {}) => {
  const width = Number(options.width) || 920;
  const profile = data.profile ?? {};
  const cells = [
    { label: "近一年", value: Format_Pct(profile.return1y), cls: Pct_Class(profile.return1y) },
    { label: "近六月", value: Format_Pct(profile.return6m), cls: Pct_Class(profile.return6m) },
    { label: "近三月", value: Format_Pct(profile.return3m), cls: Pct_Class(profile.return3m) },
    { label: "近一月", value: Format_Pct(profile.return1m), cls: Pct_Class(profile.return1m) },
    { label: "原费率", value: Rate_Text(profile.sourceRate), cls: "" },
    { label: "现费率", value: Rate_Text(profile.rate), cls: "" }
  ];
  const managerList = Array.isArray(profile.manager) ? profile.manager : [];
  const lead = managerList[0] ?? null;
  const managerName = Format_Text(lead?.name || profile.managerName, "");
  const profitData = Array.isArray(lead?.profit) ? lead.profit : [];
  const metaText = [lead?.workTime ? "任职 " + lead.workTime : "", lead?.fundSize ? "在管 " + lead.fundSize : ""].filter(Boolean).join(" · ");
  const manager = managerName
    ? {
        name: managerName,
        initial: managerName.slice(0, 1),
        starText: "★".repeat(Math.max(0, Math.min(5, Math.round(Number(lead?.star) || 0)))),
        metaText,
        avatar: Avatar_Url_Of(lead?.avatarUrl),
        profitList: profitData.slice(0, 3).map((item) => ({ name: Format_Text(item?.name, ""), valueText: Format_Pct(item?.y), cls: Pct_Class(item?.y) }))
      }
    : null;
  const performanceRaw = profile.performance ?? {};
  const peCategories = Array.isArray(performanceRaw.categories) ? performanceRaw.categories : [];
  const peValues = Array.isArray(performanceRaw.data) ? performanceRaw.data : [];
  const scoreList = peCategories
    .map((label, index) => {
      const value = Number(peValues[index]) || 0;
      return { label: Format_Text(label, ""), valueText: value.toFixed(1), widthPct: Math.max(0, Math.min(100, value)) };
    })
    .filter((row) => row.label);
  const avrNum = Number(performanceRaw.avr);
  const performance = { avrText: Number.isFinite(avrNum) ? avrNum.toFixed(0) : "", scoreList, empty: scoreList.length === 0 };
  const rankSource = Array.isArray(data.ranks) ? data.ranks : Array.isArray(profile.ranks) ? profile.ranks : [];
  const rankList = rankSource
    .map((row) => ({
      title: Format_Text(row?.title, ""),
      pctText: Format_Text(row?.pct, "--"),
      pctClass: String(row?.pct ?? "").startsWith("-") ? "down" : "up",
      rankText: row?.rank && row?.total ? row.rank + " / " + row.total : "--",
      quartile: Format_Text(row?.quartile, ""),
      quartileClass: Quartile_Class_Map[row?.quartile] ?? "mid"
    }))
    .filter((row) => row.title);
  const alloc = profile.allocation && typeof profile.allocation === "object" ? profile.allocation : null;
  const stockPct = Number(alloc?.stockPct) || 0;
  const bondPct = Number(alloc?.bondPct) || 0;
  const cashPct = Number(alloc?.cashPct) || 0;
  const netAsset = Number(alloc?.netAsset) || 0;
  const sharesNum = profile.sharesPosition === null || profile.sharesPosition === undefined ? NaN : Number(profile.sharesPosition);
  const allocation = {
    stockPct,
    bondPct,
    cashPct,
    stockText: stockPct.toFixed(2) + "%",
    bondText: bondPct.toFixed(2) + "%",
    cashText: cashPct.toFixed(2) + "%",
    netAssetText: netAsset > 0 ? netAsset.toFixed(2) + "亿" : "--",
    sharesText: Number.isFinite(sharesNum) ? sharesNum.toFixed(2) + "%" : "--",
    empty: !alloc
  };
  const scaleTrendRaw = profile.scaleTrend ?? {};
  const scaleCats = Array.isArray(scaleTrendRaw.categories) ? scaleTrendRaw.categories : [];
  const scaleSeries = Array.isArray(scaleTrendRaw.series) ? scaleTrendRaw.series : [];
  const scaleMax = Math.max(1, ...scaleSeries.map((item) => Number(item?.y) || 0));
  const scaleBars = scaleSeries.map((item, index) => {
    const value = Number(item?.y) || 0;
    return { label: String(scaleCats[index] ?? "").slice(0, 7), valueText: value.toFixed(0), heightPx: Math.max(6, Math.round((value / scaleMax) * 66)) };
  });
  const scaleTrend = { bars: scaleBars, empty: scaleBars.length === 0 };
  return {
    width,
    code: Format_Text(data.code),
    name: Format_Text(data.name, "基金"),
    profile,
    cells,
    manager,
    performance,
    rankList,
    allocation,
    scaleTrend,
    holdings: Array.isArray(data.holdings) ? data.holdings.slice(0, 10) : [],
    scale: Array.isArray(data.scale) ? data.scale.slice(0, 8) : [],
    holders: Array.isArray(data.holders) ? data.holders.slice(0, 8) : [],
    disclosureState: Format_Text(data.disclosureState, ""),
    disclaimer: "披露数据来自公开页面，持仓与规模按报告期更新，以基金公司公告为准。"
  };
};

const Build_Watch_View = (rows = [], options = {}) => {
  const width = Number(options.width) || (rows.length > 8 ? 1048 : 920);
  return {
    width,
    rows: (Array.isArray(rows) ? rows : []).map((row) => ({
      code: Format_Text(row.code),
      name: Format_Text(row.name, "基金"),
      navText: Format_Num(row.nav),
      navDate: Format_Text(row.navDate),
      dailyPctText: Format_Pct(row.dailyPct),
      dailyClass: Number(row.dailyPct) > 0 ? "up" : Number(row.dailyPct) < 0 ? "down" : "flat",
      estimateText: row.estimateNav === null || row.estimateNav === undefined ? "暂无估值" : Format_Num(row.estimateNav) + " / " + Format_Pct(row.estimatePct),
      stale: Boolean(row.stale)
    })),
    empty: rows.length === 0,
    staleLabel: options.stale ? "部分数据源暂时不可用，显示最近一次缓存" : "",
    disclaimer: "数据来自公开页面，仅供参考，以基金公司公告为准。"
  };
};

const Build_Rank_View = (rows = [], options = {}) => {
  const width = Number(options.width) || 1048;
  const metricMap = { "1m": "monthPct", "3m": "quarterPct", "6m": "halfYearPct", "1y": "yearPct", "3y": "threeYearPct" };
  const metricKey = metricMap[options.period] ?? "yearPct";
  return {
    width,
    periodLabel: Format_Text(options.periodLabel, "近一年"),
    rows: (Array.isArray(rows) ? rows : []).slice(0, 20).map((row, index) => {
      const metric = row[metricKey];
      return {
        rank: index + 1,
        code: Format_Text(row.code),
        name: Format_Text(row.name, "基金"),
        navText: Format_Num(row.nav),
        yearPctText: Format_Pct(metric),
        yearClass: Number(metric) > 0 ? "up" : Number(metric) < 0 ? "down" : "flat"
      };
    }),
    empty: rows.length === 0,
    disclaimer: "排行数据来自公开页面，仅供参考，不构成投资建议。"
  };
};

const Build_Help_View = (options = {}) => ({
  width: Number(options.width) || 920,
  disclaimer: "数据来自公开页面，仅供参考，以基金公司公告为准；盘中估算不是官方净值。",
  estimateEnabled: options.estimateEnabled !== false,
  watchCap: Number(options.watchCap) || 30
});

const Render_Shot = async (Morpheus, Hades, businessName, tplName, viewProps) => {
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
    Hades?.E?.("基金面板渲染失败:", err);
    return { ok: false, reason: "render", error: err };
  }
};

export { Format_Num, Format_Pct, Sample_Rows, Build_Chart, Build_Quote_View, Build_History_View, Build_Detail_View, Build_Watch_View, Build_Rank_View, Build_Help_View, Render_Shot };
export default { Build_Quote_View, Build_History_View, Build_Detail_View, Build_Watch_View, Build_Rank_View, Build_Help_View, Render_Shot };
