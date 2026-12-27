import { Unseal_Text } from "../infra/Calypso.js";
import { Prefix_Code, Prefix_Code_Us, Prefix_Code_Hk } from "./Feed.js";
import { Fetch_News_List, Short_Name_Of } from "./News.js";
import { Fetch_Digest_List } from "./Digest.js";

const Detail_Quote_Host = Unseal_Text(["yW5LvpmgZ80", "ZXt1bFIuyoh", "_Y0woRvtfF"]);
const Detail_Qq_Referer = Unseal_Text(["03SHIlZ3xpD", "vLKmHYBeDCb", "gy5WMAzhsg"]);
const Detail_Nasdaq_Quote_Base = Unseal_Text(["BaL3nxFtsr1IduiN", "osQ4du2QEHqjllFF", "6eSWJG2BT4i5Ong"]);

const Detail_Width_Default = 820;
const Detail_Period_Default = "3m";
const Detail_Bar_Count = 250;
const Detail_Day_Scale = 240;
const Detail_Chart_Width = 760;
const Detail_Chart_Height = 372;
const Detail_Plot_Left = 0;
const Detail_Plot_Right = 700;
const Detail_Price_Top = 12;
const Detail_Price_Bottom = 246;
const Detail_Volume_Top = 262;
const Detail_Volume_Bottom = 330;
const Detail_Date_Y = 352;
const Detail_Baseline_Bottom = 364;
const Detail_Label_Slots = 6;
const Detail_Ma_Size_List = [5, 10, 20];
const Detail_Ma_Color_Map = { 5: "#fbbf24", 10: "#7dd3fc", 20: "#c4b5fd" };
const Detail_Note_Text = "不复权";
const Detail_Disclaimer_Text = "数据仅供参考，不构成投资建议";
const Detail_Neutral_Rgb = "148,163,184";
const Detail_Rise_Color = "#f87171";
const Detail_Fall_Color = "#4ade80";
const Detail_Us_Source_Text = "腾讯行情";
const Detail_Cn_KLine_Text = "新浪财经";
const Detail_Us_KLine_Text = "Nasdaq";
const Detail_Cn_Unit_Text = "元";
const Detail_Us_Unit_Text = "美元";
const Detail_Us_Phase_Text = "已收盘";
const Detail_Ytd_Count = 250;
const Detail_News_Limit = 5;
const Detail_News_Timeout_Ms = 15000;
const Detail_Bj_Zone_Text = "北京时间";
const Detail_Us_Zone_Text = "美东时间";
const Detail_Us_Amount_Unit_Text = "亿美元";
const Detail_Us_Share_Unit_Text = "亿股";
const Detail_Us_Regular_Strip_Text = "09:30–16:00";
const Detail_Hk_KLine_Text = "腾讯行情";
const Detail_Hk_Zone_Text = "香港时间";
const Detail_Hk_Amount_Unit_Text = "亿港元";
const Detail_Hk_Share_Unit_Text = "亿股";
const Detail_Hk_Strip_Url = Unseal_Text(["vxg6cpUN1JqPQ", "CEwz18VtQzect", "9A7ND6AkZESaE"]);
const Detail_Nasdaq_Referer = {
  Accept: "application/json",
  Referer: Unseal_Text(["-1zSBLiEIj6A", "dvFY_-KKiAve", "obCzYUBkuw"])
};
const Detail_Sina_Referer = {
  Referer: Unseal_Text(["2H-uTHyqCtxe6", "5RTdMAnHNTaR_", "kZ6bT_gM5xICc"])
};
const Detail_Exchange_Strip_Url = Unseal_Text(["xGPdlbWNUFy94W2oFDQ", "bsOMEzgMYSrJ1SEO7ce", "7yh2dhSoTq2FPlY0g"]);
const Detail_Weekday_Index_Map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const Detail_Month_Name_List = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const Detail_Brand_Name_Map = {
  usNVDA: "NVIDIA",
  usMSFT: "Microsoft",
  usTSLA: "Tesla",
  usAMZN: "Amazon",
  usSPCX: "SpaceX",
  usAAPL: "Apple",
  usGOOGL: "Alphabet",
  usMETA: "Meta",
  usNFLX: "Netflix",
  usAMD: "AMD",
  usINTC: "Intel",
  usBABA: "Alibaba",
  usDXYZ: "Destiny Tech100"
};

export const Detail_Period_List = [
  { id: "1d", label: "1天", scale: 5, count: 48, title: "5分钟K", axis: "minute", unitText: "个时间点" },
  { id: "1w", label: "1周", scale: 60, count: 20, title: "60分钟K", axis: "minute", unitText: "个时间点" },
  { id: "1m", label: "1个月", scale: Detail_Day_Scale, count: 22, title: "日K", axis: "day", unitText: "个交易日" },
  { id: "3m", label: "3个月", scale: Detail_Day_Scale, count: 63, title: "日K", axis: "day", unitText: "个交易日" },
  { id: "6m", label: "6个月", scale: Detail_Day_Scale, count: 126, title: "日K", axis: "day", unitText: "个交易日" },
  { id: "ytd", label: "年初至今", scale: Detail_Day_Scale, count: Detail_Ytd_Count, title: "日K", axis: "day", unitText: "个交易日", ytd: true },
  { id: "1y", label: "1年", scale: Detail_Day_Scale, count: Detail_Ytd_Count, title: "日K", axis: "day", unitText: "个交易日" }
];

const Logo_Mark_Map = {
  usNVDA: {
    tile: "#0c1207",
    ring: "rgba(118, 185, 0, 0.55)",
    markList: [
      { d: "M5 25 C15 12.5 35 10.5 44 21", stroke: "#76b900", width: 5.4 },
      { d: "M5 25 C15 37.5 35 39.5 44 29", stroke: "#76b900", width: 5.4 }
    ]
  },
  usMSFT: {
    tile: "#0d1017",
    ring: "rgba(148, 163, 184, 0.34)",
    markList: [
      { d: "M5 5 H23 V23 H5 Z", fill: "#f25022" },
      { d: "M27 5 H45 V23 H27 Z", fill: "#7fba00" },
      { d: "M5 27 H23 V45 H5 Z", fill: "#00a4ef" },
      { d: "M27 27 H45 V45 H27 Z", fill: "#ffb900" }
    ]
  },
  usTSLA: {
    tile: "#150b0b",
    ring: "rgba(232, 33, 39, 0.5)",
    markList: [{ d: "M24 7 L38 11 V17 L28 14 V42 H20 V14 L10 17 V11 Z", fill: "#e82127" }]
  },
  usAMZN: {
    tile: "#141008",
    ring: "rgba(255, 153, 0, 0.5)",
    markList: [
      { d: "M9 30 C18 39.5 32 39.5 41 30", stroke: "#ff9900", width: 5 },
      { d: "M39.5 26.5 L45 31.5 L38.5 33.5 Z", fill: "#ff9900" }
    ]
  },
  usSPCX: {
    tile: "#0b0d10",
    ring: "rgba(226, 232, 240, 0.42)",
    markList: [
      { d: "M10 12.5 C17.5 20 26.5 28.5 34.5 36.5", stroke: "#e8ecf4", width: 5.2 },
      { d: "M10 36.5 C19.5 26.5 33 13.5 45 6.5", stroke: "#e8ecf4", width: 5.2 }
    ]
  }
};

const Exchange_Tile_Map = {
  sh: { tile: "#16233a", ring: "rgba(148, 197, 255, 0.34)", initial: "SH" },
  sz: { tile: "#1a1a22", ring: "rgba(203, 213, 225, 0.28)", initial: "SZ" },
  bj: { tile: "#0e2224", ring: "rgba(45, 212, 191, 0.30)", initial: "BJ" }
};

const Num_Of = (value) => {
  const parsed = Number(String(value ?? "").replace(/[^\d.+-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const Fix_Of = (value, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : "—");

const Signed_Of = (value, digits = 2) => (value >= 0 ? "+" : "") + value.toFixed(digits);

const Board_Of = (code) => {
  const lower = String(code ?? "").toLowerCase();
  if (lower.startsWith("hk08")) return "港交所GEM";
  if (lower.startsWith("hk")) return "港交所主板";
  if (lower.startsWith("bj")) return "北交所";
  if (lower.startsWith("sh688")) return "科创板";
  if (lower.startsWith("sh")) return "沪市主板";
  if (lower.startsWith("sz30")) return "创业板";
  if (lower.startsWith("sz")) return "深市主板";
  return "美股";
};

const Us_Board_Of = (code) => {
  const suffix = String(code ?? "").split(".")[1]?.toUpperCase() ?? "";
  if (suffix === "N") return "NYSE";
  if (suffix === "A") return "NYSE AMERICAN";
  return "NASDAQ";
};

const Index_Code_Set = new Set(["sh000001", "sh000002", "sh000300", "sh000688", "sz399001", "sz399006", "usIXIC", "usINX", "usDJI", "usNDX", "hkHSI", "hkHSCEI", "hkHSTECH"]);

export function Resolve_Detail_Symbol(input) {
  const text = String(input ?? "").trim();
  if (!text) return "";
  if (Index_Code_Set.has(text.toLowerCase())) return "";
  if (/^us[a-z.]+$/i.test(text)) return Prefix_Code_Us(text);
  if (/^hk[0-9a-z]{1,8}$/i.test(text)) return Prefix_Code_Hk(text);
  if (/^\d{1,5}\.hk$/i.test(text)) return Prefix_Code_Hk(text.replace(/\.hk$/i, ""));
  if (/^\d{5}$/.test(text)) return Prefix_Code_Hk(text);
  if (/^(sh|sz|bj)\d{6}$/i.test(text) || /^\d{6}$/.test(text)) return Prefix_Code(text);
  if (/^[a-z]{1,5}(\.[a-z]{1,2})?$/i.test(text)) return Prefix_Code_Us(text);
  return Prefix_Code(text);
}

export function Detail_Period_Of(periodId) {
  const text = String(periodId ?? "").trim().toLowerCase();
  return Detail_Period_List.find((item) => item.id === text) ?? Detail_Period_List.find((item) => item.id === Detail_Period_Default);
}

const Axis_Label = (day, axis) => (axis === "minute" ? day.slice(11, 16) : day.slice(5));

const Period_Bar_List = (dailyBar, period) => {
  if (period.ytd) {
    const lastDay = dailyBar[dailyBar.length - 1]?.day ?? "";
    const yearStart = lastDay.slice(0, 4) + "-01-01";
    return dailyBar.filter((item) => item.day >= yearStart);
  }
  return dailyBar.slice(-period.count);
};

const Build_Extra_Stat = (dailyBar, extended) => {
  const windowList = dailyBar.slice(-Detail_Ytd_Count);
  const highList = windowList.map((item) => item.high);
  const lowList = windowList.map((item) => item.low);
  const weekHigh = highList.length ? Math.max(...highList) : 0;
  const weekLow = lowList.length ? Math.min(...lowList) : 0;
  const weekAmplitude = weekLow > 0 ? ((weekHigh - weekLow) / weekLow) * 100 : 0;
  const avgList = windowList.slice(-60);
  const avgVolumeWan = avgList.length ? avgList.reduce((sum, item) => sum + item.volume, 0) / avgList.length / 1e4 : 0;
  const eps = extended.pe > 0 ? extended.price / extended.pe : 0;
  const returnList = [];
  for (let index = 1; index < windowList.length; index += 1) returnList.push(windowList[index].close / windowList[index - 1].close - 1);
  let volatility = 0;
  if (returnList.length > 1) {
    const mean = returnList.reduce((sum, value) => sum + value, 0) / returnList.length;
    const variance = returnList.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returnList.length - 1);
    volatility = Math.sqrt(variance) * Math.sqrt(250) * 100;
  }
  return { weekHigh, weekLow, weekAmplitude, avgVolumeWan, eps, volatility };
};

const Build_Chart_Props = (bar, prevClose, riseColor, fallColor, period) => {
  const closeList = bar.map((item) => item.close);
  const highList = bar.map((item) => item.high);
  const lowList = bar.map((item) => item.low);
  const maOf = (size) =>
    closeList.map((_, index) => {
      if (index < size - 1) return null;
      let sum = 0;
      for (let cursor = index - size + 1; cursor <= index; cursor += 1) sum += closeList[cursor];
      return sum / size;
    });
  const maMap = new Map();
  for (const size of Detail_Ma_Size_List) maMap.set(size, maOf(size));
  const maValueList = [];
  for (const valueList of maMap.values()) maValueList.push(...valueList.filter((value) => value != null));

  const rawMax = Math.max(...highList, ...closeList, ...maValueList);
  const rawMin = Math.min(...lowList, ...closeList, ...maValueList);
  const pad = Math.max((rawMax - rawMin) * 0.06, rawMax * 0.004, 0.01);
  const maxPrice = rawMax + pad;
  const minPrice = rawMin - pad;
  const scaleY = (value) => Detail_Price_Bottom - ((value - minPrice) / (maxPrice - minPrice)) * (Detail_Price_Bottom - Detail_Price_Top);

  const step = (Detail_Plot_Right - Detail_Plot_Left) / Math.max(bar.length, 1);
  const candleWidth = Math.max(3, Math.min(7, step * 0.6));

  const gridList = [];
  for (let index = 0; index <= 4; index += 1) {
    const value = minPrice + ((maxPrice - minPrice) * index) / 4;
    const y = Math.round(scaleY(value) * 10) / 10;
    gridList.push({ x1: Detail_Plot_Left, y, x2: Detail_Plot_Right, y, textX: Detail_Plot_Right + 7, textY: y + 3.4, label: value.toFixed(2) });
  }

  const maxVolume = Math.max(...bar.map((item) => item.volume), 1);
  const candleList = bar.map((item, index) => {
    const cx = Math.round((Detail_Plot_Left + step * (index + 0.5)) * 100) / 100;
    const color = item.close >= item.open ? riseColor : fallColor;
    const yOpen = scaleY(item.open);
    const yClose = scaleY(item.close);
    const yTop = Math.min(yOpen, yClose);
    return {
      cx,
      x: Math.round((cx - candleWidth / 2) * 100) / 100,
      w: candleWidth,
      yHigh: Math.round(scaleY(item.high) * 10) / 10,
      yLow: Math.round(scaleY(item.low) * 10) / 10,
      yTop: Math.round(yTop * 10) / 10,
      h: Math.round(Math.max(1, Math.abs(yOpen - yClose)) * 10) / 10,
      color,
      opacity: item.close >= item.open ? 0.92 : 0.22
    };
  });

  const volumeList = bar.map((item, index) => {
    const cx = Detail_Plot_Left + step * (index + 0.5);
    const height = Math.max(1, (item.volume / maxVolume) * (Detail_Volume_Bottom - Detail_Volume_Top - 4));
    return {
      x: Math.round((cx - candleWidth / 2) * 100) / 100,
      y: Math.round((Detail_Volume_Bottom - height) * 10) / 10,
      w: candleWidth,
      h: Math.round(height * 10) / 10,
      color: item.close >= item.open ? riseColor : fallColor,
      opacity: item.close >= item.open ? 0.55 : 0.3
    };
  });

  const maLabelOf = (size) => {
    if (period.axis !== "minute") return size + " 日均线";
    if (period.scale === 60) return size + " 小时均线";
    return Number(size) * period.scale + " 分钟均线";
  };

  const maList = [];
  for (const size of Detail_Ma_Size_List) {
    const points = [];
    maMap.get(size).forEach((value, index) => {
      if (value == null) return;
      points.push((Detail_Plot_Left + step * (index + 0.5)).toFixed(1) + "," + scaleY(value).toFixed(1));
    });
    if (points.length > 1) maList.push({ name: maLabelOf(size), color: Detail_Ma_Color_Map[size], points: points.join(" ") });
  }

  const labelIndex = new Set();
  for (let cursor = 0; cursor < Detail_Label_Slots; cursor += 1) labelIndex.add(Math.round((cursor * (bar.length - 1)) / (Detail_Label_Slots - 1)));
  const dateList = bar
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => labelIndex.has(index))
    .map(({ item, index }) => ({
      x: Math.round((Detail_Plot_Left + step * (index + 0.5)) * 10) / 10,
      label: Axis_Label(item.day, period.axis),
      anchor: index === 0 ? "start" : index === bar.length - 1 ? "end" : "middle"
    }));

  const prevCloseShow = prevClose > minPrice && prevClose < maxPrice;

  return {
    width: Detail_Chart_Width,
    height: Detail_Chart_Height,
    count: bar.length,
    title: period.title,
    unitText: period.unitText,
    plotLeft: Detail_Plot_Left,
    plotRight: Detail_Plot_Right,
    plotBottom: Detail_Baseline_Bottom - 4,
    volumeTop: Detail_Volume_Top,
    prevCloseShow,
    prevCloseY: prevCloseShow ? Math.round(scaleY(prevClose) * 10) / 10 : 0,
    prevCloseText: prevCloseShow ? prevClose.toFixed(2) : "",
    note: Detail_Note_Text,
    gridList,
    candleList,
    volumeList,
    maList,
    dateList,
    dateY: Detail_Date_Y
  };
};

const Build_Stat_Rows = (extended, tone, extra) => {
  const marketId = extended.market ?? "cn";
  const openTone = extended.open > extended.prevClose ? "up" : extended.open < extended.prevClose ? "down" : "";
  const highTone = extended.high > extended.prevClose ? "up" : "down";
  const lowTone = extended.low < extended.prevClose ? "down" : "up";
  const pick = (list) => list.map((item) => ({ ...item, tone: item.tone || "neutral" }));
  const withArrow = (list) => list.map((item) => ({ ...item, arrowGlyph: item.arrow === "up" ? "▲" : item.arrow === "down" ? "▼" : "" }));

  if (marketId === "us" || marketId === "hk") {
    const isHk = marketId === "hk";
    const shareUnit = isHk ? Detail_Hk_Share_Unit_Text : Detail_Us_Share_Unit_Text;
    const amountUnit = isHk ? Detail_Hk_Amount_Unit_Text : Detail_Us_Amount_Unit_Text;
    const amountValue = isHk ? extended.amount : extended.amountUsd;
    const weekSpan = Math.max(extra.weekHigh - extra.weekLow, 0.01);
    const avgVolumeShare = extra.avgVolumeWan * 100 * 1e4;
    const quoteList = pick([
      { label: "今开", sub: "OPEN", value: Fix_Of(extended.open), tone: openTone, arrow: openTone },
      { label: "最高", sub: "HIGH", value: Fix_Of(extended.high), tone: highTone, arrow: highTone },
      { label: "最低", sub: "LOW", value: Fix_Of(extended.low), tone: lowTone, arrow: lowTone },
      { label: "昨收", sub: "PREV", value: Fix_Of(extended.prevClose), tone: "" },
      { label: "均价", sub: "AVG", value: Fix_Of(extended.avgPrice), tone: "", arrow: extended.price >= extended.avgPrice ? "up" : "down" },
      { label: "振幅", sub: "AMPL", value: Fix_Of(extended.amplitude) + "%", tone: "accent" },
      { label: "成交量", sub: "VOL", value: Fix_Of(extended.volume / 1e8, 2) + shareUnit, tone: "" },
      { label: "成交额", sub: "AMOUNT", value: Fix_Of(amountValue / 1e8, 2) + amountUnit, tone: "" },
      { label: "涨跌额", sub: "CHG", value: Signed_Of(extended.chg), tone },
      { label: "涨跌幅", sub: "PCT", value: Signed_Of(extended.pct) + "%", tone },
      { label: "市盈率", sub: "P/E", value: Fix_Of(extended.pe), tone: "" },
      { label: "每股收益", sub: "EPS", value: Fix_Of(extra.eps), tone: "" }
    ]);
    const statList = pick([
      { label: "总市值", sub: "CAP", value: Fix_Of(extended.totalCapYi, 0) + amountUnit, tone: "" },
      { label: "流通市值", sub: "FLOAT", value: Fix_Of(extended.floatCapYi, 0) + amountUnit, tone: "" },
      { label: "52周最高", sub: "52W HI", value: Fix_Of(extra.weekHigh), tone: "" },
      { label: "52周最低", sub: "52W LO", value: Fix_Of(extra.weekLow), tone: "" },
      { label: "52周位置", sub: "POSITION", value: Fix_Of(((extended.price - extra.weekLow) / weekSpan) * 100, 0) + "%", tone: "accent" },
      { label: "距52周高", sub: "TO HI", value: Fix_Of((extended.price / extra.weekHigh - 1) * 100) + "%", tone: "down", arrow: "down" },
      { label: "距52周低", sub: "TO LO", value: Signed_Of((extended.price / extra.weekLow - 1) * 100) + "%", tone: "up", arrow: "up" },
      { label: "52周振幅", sub: "52W AMPL", value: Fix_Of(extra.weekAmplitude) + "%", tone: "" },
      { label: "平均成交量", sub: "AVG 60D", value: Fix_Of(avgVolumeShare / 1e8, 2) + shareUnit, tone: "" },
      { label: "年化波动", sub: "VOLAT", value: Fix_Of(extra.volatility) + "%", tone: "" },
      { label: "成交量比", sub: "VOL RATIO", value: avgVolumeShare > 0 ? Fix_Of(extended.volume / avgVolumeShare) : "—", tone: "accent", arrow: extended.volume >= avgVolumeShare ? "up" : "down" },
      { label: "开盘缺口", sub: "GAP", value: Signed_Of((extended.open / extended.prevClose - 1) * 100) + "%", tone: "accent", arrow: extended.open >= extended.prevClose ? "up" : "down" }
    ]);
    return [withArrow(quoteList), withArrow(statList)];
  }

  const volumeWan = extended.volume / 1e4;
  const amountYi = extended.amountWan / 1e4;
  const quoteList = pick([
    { label: "今开", sub: "OPEN", value: Fix_Of(extended.open), tone: openTone, arrow: openTone },
    { label: "最高", sub: "HIGH", value: Fix_Of(extended.high), tone: highTone, arrow: highTone },
    { label: "最低", sub: "LOW", value: Fix_Of(extended.low), tone: lowTone, arrow: lowTone },
    { label: "昨收", sub: "PREV", value: Fix_Of(extended.prevClose), tone: "" },
    { label: "均价", sub: "AVG", value: Fix_Of(extended.avgPrice), tone: "", arrow: extended.price >= extended.avgPrice ? "up" : "down" },
    { label: "振幅", sub: "AMPL", value: Fix_Of(extended.amplitude) + "%", tone: "accent" },
    { label: "成交量", sub: "VOL", value: Fix_Of(volumeWan, 1) + "万手", tone: "" },
    { label: "成交额", sub: "AMOUNT", value: Fix_Of(amountYi) + "亿", tone: "" },
    { label: "换手率", sub: "TURN", value: Fix_Of(extended.turnover) + "%", tone: "" },
    { label: "量比", sub: "RATIO", value: Fix_Of(extended.volumeRatio), tone: extended.volumeRatio >= 1 ? "accent" : "", arrow: extended.volumeRatio >= 1 ? "up" : "down" },
    { label: "外盘", sub: "BUY", value: Fix_Of(extended.outerVolume / 1e4, 1) + "万手", tone: "up" },
    { label: "内盘", sub: "SELL", value: Fix_Of(extended.innerVolume / 1e4, 1) + "万手", tone: "down" }
  ]);
  const statList = pick([
    { label: "市盈率", sub: "P/E", value: Fix_Of(extended.pe), tone: "" },
    { label: "市净率", sub: "P/B", value: Fix_Of(extended.pb), tone: "" },
    { label: "每股收益", sub: "EPS", value: Fix_Of(extra.eps), tone: "" },
    { label: "总市值", sub: "CAP", value: Fix_Of(extended.totalCapYi, 0) + "亿", tone: "" },
    { label: "流通市值", sub: "FLOAT", value: Fix_Of(extended.floatCapYi, 0) + "亿", tone: "" },
    { label: "52周最高", sub: "52W HI", value: Fix_Of(extra.weekHigh), tone: "up" },
    { label: "52周最低", sub: "52W LO", value: Fix_Of(extra.weekLow), tone: "down" },
    { label: "52周振幅", sub: "52W AMPL", value: Fix_Of(extra.weekAmplitude) + "%", tone: "" },
    { label: "平均成交量", sub: "AVG 60D", value: Fix_Of(extra.avgVolumeWan, 1) + "万手", tone: "" },
    { label: "年化波动", sub: "VOLAT", value: Fix_Of(extra.volatility) + "%", tone: "" },
    { label: "涨停价", sub: "LIMIT+", value: Fix_Of(extended.limitUp), tone: "up" },
    { label: "跌停价", sub: "LIMIT-", value: Fix_Of(extended.limitDown), tone: "down" }
  ]);
  return [withArrow(quoteList), withArrow(statList)];
};

const Build_Logo_Mark = (symbol) => {
  const preset = Logo_Mark_Map[symbol];
  if (preset) return { tile: preset.tile, ring: preset.ring, markList: preset.markList, initial: "" };
  const exchange = Exchange_Tile_Map[String(symbol ?? "").slice(0, 2).toLowerCase()];
  if (exchange) return { tile: exchange.tile, ring: exchange.ring, markList: [], initial: exchange.initial };
  const bare = String(symbol ?? "").replace(/^us/, "").replace(/^(sh|sz|bj)/, "");
  return { tile: "#111827", ring: "rgba(148, 163, 184, 0.3)", markList: [], initial: bare.slice(0, 1) };
};

const Build_Range_Props = (extended, convention) => {
  const rangeLow = Math.min(extended.low, extended.prevClose);
  const rangeHigh = Math.max(extended.high, extended.prevClose);
  const span = Math.max(rangeHigh - rangeLow, 0.01);
  const spanX = (value) => Math.max(0, Math.min(100, ((value - rangeLow) / span) * 100));
  const prevPct = Math.round(spanX(extended.prevClose) * 10) / 10;
  const prevLo = Math.max(0, Math.round((prevPct - 1.2) * 10) / 10);
  const prevHi = Math.min(100, Math.round((prevPct + 1.2) * 10) / 10);
  const reversed = convention === "green-up";
  const lowRgb = reversed ? "248, 113, 113" : "74, 222, 128";
  const highRgb = reversed ? "74, 222, 128" : "248, 113, 113";
  const gradient =
    "linear-gradient(90deg, rgba(" + lowRgb + ", 0.42) 0%, rgba(" + lowRgb + ", 0.42) " + prevLo + "%, " +
    "rgba(148, 163, 184, 0.30) " + prevPct + "%, rgba(" + highRgb + ", 0.42) " + prevHi + "%, rgba(" + highRgb + ", 0.42) 100%)";
  return {
    prevPct,
    gradient,
    curPct: Math.round(spanX(extended.price) * 10) / 10,
    lowText: Fix_Of(extended.low),
    highText: Fix_Of(extended.high),
    amplitudeText: "振幅 " + Fix_Of(extended.amplitude) + "%"
  };
};

export function Parse_Extended_Quote(symbol, body) {
  const match = String(body ?? "").match(/="([^"]*)"/);
  if (!match) return null;
  const fieldList = match[1].split("~");
  if (fieldList.length < 50) return null;
  if (String(symbol).startsWith("us")) {
    const price = Num_Of(fieldList[3]);
    const prevClose = Num_Of(fieldList[4]);
    const high = Num_Of(fieldList[33]);
    const low = Num_Of(fieldList[34]);
    const volume = Num_Of(fieldList[36]);
    const amountUsd = Num_Of(fieldList[37]);
    return {
      market: "us",
      name: fieldList[1] ?? "",
      enName: fieldList[46] ?? "",
      code: fieldList[2] ?? symbol,
      price,
      prevClose,
      open: Num_Of(fieldList[5]),
      time: fieldList[30] ?? "",
      chg: Num_Of(fieldList[31]),
      pct: Num_Of(fieldList[32]),
      high,
      low,
      volume,
      amountUsd,
      pe: Num_Of(fieldList[39]),
      amplitude: prevClose > 0 ? ((high - low) / prevClose) * 100 : 0,
      floatCapYi: Num_Of(fieldList[44]),
      totalCapYi: Num_Of(fieldList[45]),
      eps: Num_Of(fieldList[47]),
      avgPrice: Num_Of(fieldList[67]) || (volume > 0 ? amountUsd / volume : 0),
      currency: "USD"
    };
  }
  if (String(symbol).startsWith("hk")) {
    const price = Num_Of(fieldList[3]);
    const prevClose = Num_Of(fieldList[4]);
    const high = Num_Of(fieldList[33]);
    const low = Num_Of(fieldList[34]);
    const volume = Num_Of(fieldList[36]);
    const amount = Num_Of(fieldList[37]);
    const pe = Num_Of(fieldList[39]);
    return {
      market: "hk",
      name: fieldList[1] ?? "",
      enName: fieldList[46] ?? "",
      code: fieldList[2] ?? symbol,
      price,
      prevClose,
      open: Num_Of(fieldList[5]),
      time: fieldList[30] ?? "",
      chg: Num_Of(fieldList[31]),
      pct: Num_Of(fieldList[32]),
      high,
      low,
      volume,
      amount,
      turnover: Num_Of(fieldList[38]),
      pe,
      eps: pe > 0 ? price / pe : 0,
      amplitude: prevClose > 0 ? ((high - low) / prevClose) * 100 : 0,
      floatCapYi: Num_Of(fieldList[44]),
      totalCapYi: Num_Of(fieldList[45]),
      high52: Num_Of(fieldList[48]),
      low52: Num_Of(fieldList[49]),
      avgPrice: volume > 0 ? amount / volume : price,
      currency: "HKD"
    };
  }
  return {
    market: "cn",
    name: fieldList[1] ?? "",
    code: fieldList[2] ?? symbol,
    price: Num_Of(fieldList[3]),
    prevClose: Num_Of(fieldList[4]),
    open: Num_Of(fieldList[5]),
    time: fieldList[30] ?? "",
    chg: Num_Of(fieldList[31]),
    pct: Num_Of(fieldList[32]),
    high: Num_Of(fieldList[33]),
    low: Num_Of(fieldList[34]),
    outerVolume: Num_Of(fieldList[7]),
    innerVolume: Num_Of(fieldList[8]),
    volume: Num_Of(fieldList[36]),
    amountWan: Num_Of(fieldList[37]),
    turnover: Num_Of(fieldList[38]),
    pe: Num_Of(fieldList[39]),
    amplitude: Num_Of(fieldList[43]),
    floatCapYi: Num_Of(fieldList[44]),
    totalCapYi: Num_Of(fieldList[45]),
    pb: Num_Of(fieldList[46]),
    limitUp: Num_Of(fieldList[47]),
    limitDown: Num_Of(fieldList[48]),
    volumeRatio: Num_Of(fieldList[49]),
    avgPrice: Num_Of(fieldList[51]),
    currency: "CNY"
  };
}

const Clock_Of = (timeZone) => {
  const partList = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const pick = (type) => partList.find((part) => part.type === type)?.value ?? "";
  const hourText = String(pick("hour") ?? "00").padStart(2, "0");
  const minuteText = String(pick("minute") ?? "00").padStart(2, "0");
  return {
    weekday: Detail_Weekday_Index_Map[pick("weekday")] ?? 0,
    minutes: Number(hourText) * 60 + Number(minuteText),
    text: hourText + ":" + minuteText
  };
};

const Quote_Time_Parts = (raw) => {
  const text = String(raw ?? "").trim();
  const compact = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(text);
  if (compact) return { dateText: compact[1] + "-" + compact[2] + "-" + compact[3], timeText: compact[4] + ":" + compact[5] };
  const spaced = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(text);
  if (spaced) return { dateText: spaced[1] + "-" + spaced[2] + "-" + spaced[3], timeText: spaced[4] + ":" + spaced[5] };
  return { dateText: "", timeText: "" };
};

const Us_Session_Of = (extended) => {
  const clock = Clock_Of("America/New_York");
  const weekend = clock.weekday === 0 || clock.weekday === 6;
  const phase = weekend ? "closed" : clock.minutes < 570 ? "pre" : clock.minutes < 960 ? "open" : clock.minutes < 1200 ? "post" : "closed";
  const phaseText = weekend ? "周末休市" : phase === "pre" ? "盘前" : phase === "open" ? "盘中" : phase === "post" ? "盘后" : Detail_Us_Phase_Text;
  const parts = Quote_Time_Parts(extended?.time);
  return {
    phase,
    phaseText,
    timeText: parts.timeText || clock.text,
    zoneText: Detail_Us_Zone_Text,
    tradingDate: parts.dateText
  };
};

const Cn_Session_Of = async (sessionEngine, profile, extended) => {
  const resolved = typeof sessionEngine?.Resolve === "function" ? await sessionEngine.Resolve("cn", profile) : null;
  const base = resolved ?? { phase: "closed", phaseText: "休市", timeText: "", tradingDate: "" };
  const parts = Quote_Time_Parts(extended?.time);
  const snapshot = {
    ...base,
    timeText: parts.timeText || base.timeText,
    tradingDate: parts.dateText || base.tradingDate,
    zoneText: Detail_Bj_Zone_Text
  };
  const clock = Clock_Of("Asia/Shanghai");
  const workday = clock.weekday >= 1 && clock.weekday <= 5;
  if (workday && clock.minutes >= 691 && clock.minutes < 780) return { ...snapshot, phase: "noon", phaseText: "午间休市" };
  return snapshot;
};

const Fetch_Us_Extended_Price = async (feed, code, marketType) => {
  const bare = String(code ?? "").split(".")[0];
  if (!bare) return null;
  const url = Detail_Nasdaq_Quote_Base + bare + "/extended-trading?assetclass=stocks&markettype=" + marketType;
  const result = await feed.Request(url, Detail_Nasdaq_Referer, { timeout: 30000 });
  if (!result?.ok) return null;
  let payload = null;
  try {
    payload = JSON.parse(result.body);
  } catch {
    return null;
  }
  const data = payload?.data;
  const row = data?.infoTable?.rows?.[0];
  if (!row) return null;
  const priceMatch = /\$([\d.]+)/.exec(String(row.consolidated ?? ""));
  if (!priceMatch) return null;
  const stamp = String(data?.lastUpdateInfo?.[0] ?? "");
  const stampMatch = /([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) (\d{1,2}):(\d{2}) (AM|PM)/.exec(stamp);
  let stampText = "";
  if (stampMatch) {
    const monthIndex = Detail_Month_Name_List.indexOf(stampMatch[1]) + 1;
    const hourValue = (Number(stampMatch[4]) % 12) + (stampMatch[6] === "PM" ? 12 : 0);
    stampText = String(monthIndex).padStart(2, "0") + "-" + String(stampMatch[2]).padStart(2, "0") + " " + String(hourValue).padStart(2, "0") + ":" + stampMatch[5];
  }
  return { price: Num_Of(priceMatch[1]), stampText };
};

const Build_Us_Strip = async (feed, sessionInfo, extended) => {
  const marketType = sessionInfo.phase === "pre" ? "pre" : "post";
  const quote = await Fetch_Us_Extended_Price(feed, extended.code, marketType);
  if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) {
    return { label: "常规时段", value: Detail_Us_Regular_Strip_Text, tone: "", extra: Detail_Us_Zone_Text };
  }
  const delta = extended.price ? (quote.price / extended.price - 1) * 100 : 0;
  const baseLabel = marketType === "pre" ? "盘前" : "盘后";
  return {
    label: sessionInfo.phase === marketType ? baseLabel : "上次" + baseLabel,
    value: Fix_Of(quote.price),
    tone: delta >= 0 ? "up" : "down",
    extra: Signed_Of(delta) + "%" + (quote.stampText ? " · " + quote.stampText + " 美东" : "")
  };
};

const Fetch_Cn_Market_Strip = async (feed) => {
  const result = await feed.Request(Detail_Exchange_Strip_Url, Detail_Sina_Referer);
  if (!result?.ok) return null;
  const amountMap = {};
  const pattern = /v_((?:sh|sz)\d{6})="([^"]*)"/g;
  let match = pattern.exec(result.body);
  while (match) {
    const fieldList = match[2].split("~");
    amountMap[match[1]] = Num_Of(fieldList[37]) / 1e4;
    match = pattern.exec(result.body);
  }
  const shAmount = amountMap.sh000001 ?? 0;
  const szAmount = amountMap.sz399106 ?? 0;
  if (!shAmount && !szAmount) return null;
  return { label: "两市成交", value: Fix_Of(shAmount + szAmount, 0) + " 亿元", tone: "", extra: Detail_Bj_Zone_Text };
};

const Hk_Session_Of = async (sessionEngine, profile, extended) => {
  const resolved = typeof sessionEngine?.Resolve === "function" ? await sessionEngine.Resolve("hk", profile) : null;
  const base = resolved ?? { phase: "closed", phaseText: "休市", timeText: "", tradingDate: "" };
  const parts = Quote_Time_Parts(extended?.time);
  return {
    ...base,
    timeText: parts.timeText || base.timeText,
    tradingDate: parts.dateText || base.tradingDate,
    zoneText: Detail_Hk_Zone_Text
  };
};

const Fetch_Hk_Market_Strip = async (feed) => {
  const result = await feed.Request(Detail_Hk_Strip_Url, Detail_Sina_Referer);
  if (!result?.ok) return null;
  const match = /v_(hk[A-Z]+)="([^"]*)"/.exec(result.body);
  if (!match) return null;
  const fieldList = match[2].split("~");
  const amountWan = Num_Of(fieldList[37]);
  if (!(amountWan > 0)) return null;
  return { label: "港股成交", value: Fix_Of(amountWan / 1e4, 0) + " 亿港元", tone: "", extra: Detail_Hk_Zone_Text };
};

const Build_Session_Info = async (options, marketId, profile, extended) => {
  if (marketId === "us") return Us_Session_Of(extended);
  if (marketId === "hk") return Hk_Session_Of(options?.Session, profile, extended);
  return Cn_Session_Of(options?.Session, profile, extended);
};

const Verdict_Risk_Text = (riskList) => {
  const warnList = (riskList ?? []).filter((item) => item.tone === "warn" && item.label).map((item) => item.label);
  if (warnList.length === 0) return "未见明显风险标记";
  return "需留意" + warnList.slice(0, 2).join("、");
};

const Verdict_Week_Position = (extended, extra) => {
  const weekHigh = Number(extra?.weekHigh);
  const weekLow = Number(extra?.weekLow);
  if (!Number.isFinite(weekHigh) || !Number.isFinite(weekLow) || weekHigh <= weekLow) return null;
  const position = ((extended.price - weekLow) / (weekHigh - weekLow)) * 100;
  return Math.min(100, Math.max(0, position));
};

const Build_Verdict_Text = (extended, extra, digest, marketId, profile) => {
  const clauseList = [];
  const unitText = marketId === "us" ? Detail_Us_Unit_Text : profile?.unitLabel ?? Detail_Cn_Unit_Text;
  const trendText = extended.chg > 0 ? "上涨" : extended.chg < 0 ? "下跌" : "持平";
  clauseList.push("今日" + trendText + " " + Fix_Of(Math.abs(extended.pct)) + "%，报 " + Fix_Of(extended.price) + " " + unitText);
  const weekPosition = Verdict_Week_Position(extended, extra);
  if (weekPosition !== null) clauseList.push("处于 52 周区间 " + Fix_Of(weekPosition) + "% 分位");
  const metric = digest?.metric ?? {};
  if (marketId === "us") {
    const shortInterest = metric.short;
    const shareTotal = Num_Of(metric.institution?.totalShares) * 1e6;
    if (shortInterest && shareTotal > 0) {
      clauseList.push("做空占比 " + Fix_Of((shortInterest.interest / shareTotal) * 100) + "%、回补 " + Fix_Of(shortInterest.daysToCover, 1) + " 天");
    }
    const price5 = metric.value?.price5;
    if (price5 && Number.isFinite(price5.percentile)) clauseList.push("现价处于近 5 年 " + Fix_Of(price5.percentile) + "% 分位");
    const pe = Num_Of(metric.value?.pe);
    if (pe > 0) clauseList.push("市盈率 " + Fix_Of(pe) + " 倍");
  } else {
    const flow = metric.flow;
    if (flow) clauseList.push("主力" + (flow.main >= 0 ? "净流入 " : "净流出 ") + Fix_Of(Math.abs(flow.main) / 1e8) + " 亿元");
    const pe5 = metric.value?.pe5;
    if (pe5 && Number.isFinite(pe5.percentile)) clauseList.push("PE " + Fix_Of(pe5.value) + " 倍处近 5 年 " + Fix_Of(pe5.percentile) + "% 分位");
  }
  clauseList.push(Verdict_Risk_Text(digest?.riskList));
  const eventList = Array.isArray(digest?.eventList) ? digest.eventList : [];
  const upcoming = eventList.find((item) => !item.past);
  if (upcoming) clauseList.push("下一步关注 " + upcoming.dateText + " " + upcoming.title);
  return "牛博士认为，" + clauseList.join("；") + "。";
};

export async function Build_Detail_View(options = {}) {
  const feed = options.Feed ?? null;
  const market = options.Market ?? null;
  const deck = options.Deck ?? null;
  if (typeof feed?.Request !== "function" || !market) return { ok: false, reason: "runtime" };
  const symbol = Resolve_Detail_Symbol(options.token ?? options.symbol ?? "");
  if (!symbol) return { ok: false, reason: "symbol" };
  const symbolMarketId = String(symbol).startsWith("us") ? "us" : String(symbol).startsWith("hk") ? "hk" : "cn";
  const quoteResult = await feed.Request(Detail_Quote_Host + symbol, { Referer: Detail_Qq_Referer });
  let extended = quoteResult?.ok ? Parse_Extended_Quote(symbol, quoteResult.body) : null;
  if (!extended && typeof feed.Fetch_Detail_Quote_Eastmoney === "function") {
    extended = await feed.Fetch_Detail_Quote_Eastmoney(symbolMarketId, symbol).catch(() => null);
  }
  if (!extended) return { ok: false, reason: "quote" };
  const marketId = extended.market ?? "cn";
  const isUs = marketId === "us";
  const isHk = marketId === "hk";
  let period = Detail_Period_Of(options.period);
  if ((isUs || isHk) && period.scale !== Detail_Day_Scale) period = Detail_Period_Of("3m");

  const dailyResult = await feed.Fetch_KLine(marketId, symbol, { scale: Detail_Day_Scale, count: Detail_Bar_Count });
  let dailyBar = dailyResult?.barList ?? [];
  if (dailyBar.length === 0) return { ok: false, reason: "kline" };
  if (typeof deck?.Kline_Upsert === "function") {
    await deck.Kline_Upsert(marketId, symbol, Detail_Day_Scale, dailyBar, Date.now()).catch(() => false);
    const storedDaily = await deck.Kline_List(marketId, symbol, Detail_Day_Scale, Detail_Bar_Count);
    if (storedDaily.length > 0) dailyBar = storedDaily;
  }

  let bar = [];
  if (period.scale === Detail_Day_Scale) bar = Period_Bar_List(dailyBar, period);
  else if (isUs || isHk) bar = dailyBar.slice(-period.count);
  else {
    const intradayResult = await feed.Fetch_KLine(marketId, symbol, { scale: period.scale, count: period.count });
    bar = intradayResult?.barList ?? [];
    if (bar.length > 0 && typeof deck?.Kline_Upsert === "function") {
      await deck.Kline_Upsert(marketId, symbol, period.scale, bar, Date.now()).catch(() => false);
      const storedBar = await deck.Kline_List(marketId, symbol, period.scale, period.count);
      if (storedBar.length > 0) bar = storedBar;
    }
  }
  if (bar.length === 0) return { ok: false, reason: "kline" };

  const profile = market.profileOf(marketId);
  const sessionInfo = await Build_Session_Info(options, marketId, profile, extended);
  const reversed = profile.convention === "green-up";
  const riseColor = reversed ? Detail_Fall_Color : Detail_Rise_Color;
  const fallColor = reversed ? Detail_Rise_Color : Detail_Fall_Color;
  const tone = extended.price > extended.prevClose ? "up" : extended.price < extended.prevClose ? "down" : "flat";
  const extra = Build_Extra_Stat(dailyBar, extended);
  const [quoteList, statList] = Build_Stat_Rows(extended, tone, extra);
  const visiblePeriodList = isUs || isHk ? Detail_Period_List.filter((item) => item.scale === Detail_Day_Scale) : Detail_Period_List;
  const width = Math.max(640, Math.round(Number(options.width) || Detail_Width_Default));
  const upRgb = reversed ? "74,222,128" : "248,113,113";
  const downRgb = reversed ? "248,113,113" : "74,222,128";
  const displayName = isUs
    ? Detail_Brand_Name_Map[symbol] || Short_Name_Of(extended.enName) || String(extended.code || symbol).split(".")[0]
    : String(extended.name ?? "").replace(/\s+/g, "") || symbol.toUpperCase();
  const strip = isUs ? await Build_Us_Strip(feed, sessionInfo, extended) : isHk ? await Fetch_Hk_Market_Strip(feed) : await Fetch_Cn_Market_Strip(feed);
  const digestCode = String(extended.code || symbol).replace(/^(us|hk)/i, "").split(".")[0];
  const [newsList, digest] = await Promise.all([
    Fetch_News_List(feed, {
      marketId,
      symbol,
      code: extended.code,
      name: displayName,
      limit: Detail_News_Limit,
      timeoutMs: Detail_News_Timeout_Ms
    }),
    Fetch_Digest_List(feed, {
      marketId,
      code: digestCode,
      todayText: sessionInfo.tradingDate,
      price: extended.price,
      marketCap: Num_Of(extended.totalCapYi) * 1e8,
      pe: extended.pe,
      timeoutMs: Detail_News_Timeout_Ms
    })
  ]);

  const viewProps = {
    name: displayName,
    code: isUs ? String(extended.code || symbol).split(".")[0] : extended.code || symbol.toUpperCase(),
    boardLabel: isUs ? Us_Board_Of(extended.code) : Board_Of(symbol),
    marketLabel: isUs ? "" : profile.label,
    logo: Build_Logo_Mark(symbol),
    reversed,
    tone,
    toneRgb: tone === "up" ? upRgb : tone === "down" ? downRgb : Detail_Neutral_Rgb,
    priceText: Fix_Of(extended.price),
    chgText: Signed_Of(extended.chg),
    pctText: Signed_Of(extended.pct) + "%",
    unitLabel: isUs ? Detail_Us_Unit_Text : profile.unitLabel ?? Detail_Cn_Unit_Text,
    phase: sessionInfo.phase,
    phaseText: sessionInfo.phaseText,
    asOfText: (sessionInfo.zoneText ?? Detail_Bj_Zone_Text) + " " + sessionInfo.timeText,
    tradingDate: sessionInfo.tradingDate,
    sourceText: Detail_Us_Source_Text,
    klineText: isUs ? Detail_Us_KLine_Text : isHk ? Detail_Hk_KLine_Text : Detail_Cn_KLine_Text,
    disclaimer: String(options.disclaimer || Detail_Disclaimer_Text),
    width,
    currentRenderWidth: width,
    range: Build_Range_Props(extended, profile.convention),
    chart: Build_Chart_Props(bar, extended.prevClose, riseColor, fallColor, period),
    periodList: visiblePeriodList.map((item) => ({ label: item.label, active: item.id === period.id ? "active" : "" })),
    quoteList,
    statList,
    strip,
    newsList,
    fundList: digest.fundList,
    valueList: digest.valueList,
    eventList: digest.eventList,
    riskList: digest.riskList,
    verdictText: Build_Verdict_Text(extended, extra, digest, marketId, profile)
  };

  return { ok: true, symbol, market: marketId, period, viewProps, width };
}

export default { Build_Detail_View, Detail_Period_List, Detail_Period_Of, Resolve_Detail_Symbol, Parse_Extended_Quote };
