import { Unseal_Text } from "../infra/Calypso.js";

const Digest_Data_Headers = { Referer: Unseal_Text(["FLNfWyqs_H5Kp", "YKFA2RvAwEyMV", "ZucpebL1fpN4s"]) };
const Digest_Quote_Headers = { Referer: Unseal_Text(["Gb4nkwkKdQD1wV", "OfSVQmx1QdIkfV", "vFl766QhR5Mi"]) };
const Digest_Data_Url = Unseal_Text(["I4TWr3mVrKcLrMv3CDTazw5P", "YnVeVz_SlukM0o221jQ2aTuB", "m9cXrTWaotCO_w25oaxYZUUo"]);
const Digest_Flow_Url = Unseal_Text(["KI96skom3NUTY5s4ARxTkg", "NXxYRZJIMrSUQnDzzy4vHI", "_wPJGQe6uAAiLqEPAA4nWw"]);
const Digest_Flow_Day_Url = Unseal_Text(["LYrxuIT9GWaHd-Z-Ms1xzGn5ARQ2W", "ZJ99Q7s93XsFyjw2w0FJ1I9lOyU48", "3ukyDl1u-oztmJBzjnAcU53N_x_w"]);
const Digest_Notice_Url = Unseal_Text(["MpWm_LxHspRtcJ0fVgJrBEKdzB", "8uJajPHIp_g_B4gkl_0-FZGA_D", "qCPjcIFfV7-p5bQzlX53iw92"]);
const Digest_Timeout_Ms = 15000;
const Digest_Value_Page_Size = 2000;
const Digest_Value_Year_List = [3, 5];
const Digest_Value_Min_Sample = 60;
const Digest_Event_Limit = 4;
const Digest_Risk_Day = 365;
const Digest_Risk_Market_Text = "风险警示板";
const Digest_Notice_Pattern = /立案|处罚|警示|监管|违规|处分|问询|谴责/;
const Digest_Arrow_Up = "▲";
const Digest_Arrow_Down = "▼";

const Num_Of = (value) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
};

const Fix_Of = (value, size = 2) => Num_Of(value).toFixed(size);

const Signed_Of = (value, size = 2) => {
  const result = Num_Of(value);
  return (result > 0 ? "+" : "") + result.toFixed(size);
};

const Tone_Of = (value) => {
  const result = Num_Of(value);
  return result > 0 ? "up" : result < 0 ? "down" : "";
};

const Arrow_Of = (tone) => (tone === "up" ? Digest_Arrow_Up : tone === "down" ? Digest_Arrow_Down : "");

const Cell_Of = (label, sub, value, tone = "", withArrow = false) => ({
  label,
  sub,
  value,
  tone,
  arrow: withArrow ? tone : "",
  arrowGlyph: withArrow ? Arrow_Of(tone) : ""
});

const Day_Text = (value) => String(value ?? "").slice(0, 10);

const Short_Date_Of = (value) => {
  const text = Day_Text(value);
  return text.length === 10 ? text.slice(5) : text;
};

const Secid_Of = (code) => (/^[69]/.test(String(code)) ? "1." : "0.") + String(code);

const Secucode_Of = (code) => String(code) + (/^[69]/.test(String(code)) ? ".SH" : ".SZ");

const Request_Text = async (feed, url, headers, timeoutMs = Digest_Timeout_Ms) => {
  try {
    const result = await feed.Request(url, headers, { buffer: false, timeout: Math.max(1000, Number(timeoutMs) || Digest_Timeout_Ms) });
    if (!result?.ok) return null;
    const text = String(result.body ?? "").trim();
    if (!text || text.startsWith("<")) return null;
    return text;
  } catch {
    return null;
  }
};

const Request_Json = async (feed, url, headers, timeoutMs) => {
  const text = await Request_Text(feed, url, headers, timeoutMs);
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const Data_Url_Of = (reportName, extra) => Digest_Data_Url + "?reportName=" + reportName + "&columns=ALL&source=WEB&client=WEB" + extra;

const Filter_Of = (expression) => "&filter=" + encodeURIComponent(expression);

const Query_Of = (code) => Filter_Of('(SECURITY_CODE="' + code + '")');

const Row_List_Of = (payload) => {
  const rows = payload?.result?.data;
  return Array.isArray(rows) ? rows : [];
};

const First_Row_Of = (payload) => Row_List_Of(payload)[0] ?? null;

const Percentile_Of = (rowList, key, yearCount) => {
  const latest = rowList[0];
  if (!latest) return null;
  const current = Num_Of(latest[key]);
  if (!(current > 0)) return null;
  const latestTime = new Date(Day_Text(latest.TRADE_DATE)).getTime();
  if (!Number.isFinite(latestTime)) return null;
  const startTime = latestTime - Math.round(yearCount * 365.25 * 86400000);
  const sampleList = [];
  for (const row of rowList) {
    const time = new Date(Day_Text(row.TRADE_DATE)).getTime();
    if (!Number.isFinite(time) || time < startTime) continue;
    const value = Num_Of(row[key]);
    if (value > 0) sampleList.push(value);
  }
  if (sampleList.length < Digest_Value_Min_Sample) return null;
  let below = 0;
  for (const value of sampleList) if (value <= current) below += 1;
  return { value: current, percentile: (below / sampleList.length) * 100, sample: sampleList.length };
};

const Fetch_Flow_Stat = async (feed, code, timeoutMs) => {
  const fields = "f12,f14,f62,f184,f66,f69,f72,f75,f78,f81,f84,f87";
  const payload = await Request_Json(feed, Digest_Flow_Url + "?secids=" + Secid_Of(code) + "&fields=" + fields, Digest_Quote_Headers, timeoutMs);
  const row = payload?.data?.diff?.[0];
  if (!row) return null;
  return {
    main: Num_Of(row.f62),
    mainRatio: Num_Of(row.f184) / 100,
    superOrder: Num_Of(row.f66),
    bigOrder: Num_Of(row.f72),
    midOrder: Num_Of(row.f78),
    smallOrder: Num_Of(row.f84)
  };
};

const Fetch_Flow_Day = async (feed, code, timeoutMs) => {
  const fields1 = "f1,f2,f3,f7";
  const fields2 = "f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65";
  const url = Digest_Flow_Day_Url + "?lmt=0&klt=101&secid=" + Secid_Of(code) + "&fields1=" + fields1 + "&fields2=" + fields2;
  const payload = await Request_Json(feed, url, Digest_Quote_Headers, timeoutMs);
  const rows = payload?.data?.klines;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const fieldList = rows.map((line) => String(line).split(",")).filter((item) => item.length >= 6);
  if (fieldList.length === 0) return null;
  const sum = (count) => fieldList.slice(-Math.max(1, count)).reduce((total, item) => total + Num_Of(item[1]), 0);
  return { day3: sum(3), day5: sum(5), day10: sum(10), day: fieldList.length };
};

const Fetch_Margin = async (feed, code, timeoutMs) => {
  const url = Data_Url_Of("RPTA_WEB_RZRQ_GGMX", "&sortColumns=DATE&sortTypes=-1&pageNumber=1&pageSize=2" + Filter_Of('(scode="' + code + '")'));
  const payload = await Request_Json(feed, url, Digest_Data_Headers, timeoutMs);
  const row = First_Row_Of(payload);
  if (!row) return null;
  const balance = Num_Of(row.RZYE);
  const previous = Row_List_Of(payload)[1];
  const previousBalance = Num_Of(previous?.RZYE);
  return {
    balance,
    netBuy: Num_Of(row.RZJME),
    ratio: balance > 0 && previousBalance > 0 ? (balance / previousBalance - 1) * 100 : 0,
    securities: Num_Of(row.RQYE),
    dateText: Short_Date_Of(row.DATE)
  };
};

const Fetch_Northbound = async (feed, code, timeoutMs) => {
  const url = Data_Url_Of("RPT_MUTUAL_HOLDSTOCKNORTH_STA", "&sortColumns=TRADE_DATE&sortTypes=-1&pageNumber=1&pageSize=1" + Query_Of(code));
  const row = First_Row_Of(await Request_Json(feed, url, Digest_Data_Headers, timeoutMs));
  if (!row) return null;
  return {
    shares: Num_Of(row.HOLD_SHARES),
    ratio: Num_Of(row.HOLD_SHARES_RATIO),
    marketCap: Num_Of(row.HOLD_MARKET_CAP),
    dateText: Short_Date_Of(row.TRADE_DATE)
  };
};

const Fetch_Value_Row_List = async (feed, code, timeoutMs) => {
  const columns = "SECURITY_CODE,TRADE_DATE,PE_TTM,PB_MRQ,PS_TTM,TOTAL_MARKET_CAP";
  const rowList = [];
  for (let page = 1; page <= 3; page += 1) {
    const url =
      Digest_Data_Url +
      "?reportName=RPT_VALUEANALYSIS_DET&columns=" +
      columns +
      "&sortColumns=TRADE_DATE&sortTypes=-1&pageNumber=" +
      page +
      "&pageSize=" +
      Digest_Value_Page_Size +
      "&source=WEB&client=WEB" +
      Query_Of(code);
    const rows = Row_List_Of(await Request_Json(feed, url, Digest_Data_Headers, timeoutMs));
    if (rows.length === 0) break;
    rowList.push(...rows);
    if (rows.length < Digest_Value_Page_Size) break;
  }
  return rowList;
};

const Pick_Event_Of = (rowList, dateKey, todayText, builder) => {
  if (!Array.isArray(rowList) || rowList.length === 0) return null;
  const sorted = rowList
    .map((row) => ({ row, dateText: Day_Text(row[dateKey]) }))
    .filter((item) => item.dateText.length === 10)
    .sort((left, right) => left.dateText.localeCompare(right.dateText));
  if (sorted.length === 0) return null;
  const upcoming = sorted.find((item) => item.dateText >= todayText);
  const picked = upcoming ?? sorted[sorted.length - 1];
  return builder(picked.row, picked.dateText, Boolean(upcoming));
};

const Fetch_Cn_Event_List = async (feed, code, todayText, timeoutMs) => {
  const query = Query_Of(code);
  const [appointPayload, liftPayload, bonusPayload, meetingPayload] = await Run_With_Limit(
    [
      () => Request_Json(feed, Data_Url_Of("RPT_PUBLIC_BS_APPOIN", "&sortColumns=FIRST_APPOINT_DATE&sortTypes=-1&pageNumber=1&pageSize=20" + query), Digest_Data_Headers, timeoutMs),
      () => Request_Json(feed, Data_Url_Of("RPT_LIFT_STAGE", "&sortColumns=FREE_DATE&sortTypes=-1&pageNumber=1&pageSize=10" + query), Digest_Data_Headers, timeoutMs),
      () => Request_Json(feed, Data_Url_Of("RPT_SHAREBONUS_DET", "&sortColumns=EX_DIVIDEND_DATE&sortTypes=-1&pageNumber=1&pageSize=10" + query), Digest_Data_Headers, timeoutMs),
      () => Request_Json(feed, Data_Url_Of("RPT_GENERALMEETING_DETAIL", "&sortColumns=NOTICE_DATE&sortTypes=-1&pageNumber=1&pageSize=10" + query), Digest_Data_Headers, timeoutMs)
    ],
    Digest_Cn_Concurrency
  );
  const itemList = [
    Pick_Event_Of(Row_List_Of(appointPayload), "FIRST_APPOINT_DATE", todayText, (row, dateText, upcoming) => ({
      dateText,
      past: !upcoming,
      title: "财报预约",
      detail: String(row.REPORT_TYPE_NAME ?? "").replace(/\s+/g, "")
    })),
    Pick_Event_Of(Row_List_Of(liftPayload), "FREE_DATE", todayText, (row, dateText, upcoming) => ({
      dateText,
      past: !upcoming,
      title: "限售解禁",
      detail: String(row.FREE_SHARES_TYPE ?? "") + " " + Fix_Of(Num_Of(row.CURRENT_FREE_SHARES), 2) + " 万股"
    })),
    Pick_Event_Of(Row_List_Of(bonusPayload), "EX_DIVIDEND_DATE", todayText, (row, dateText, upcoming) => ({
      dateText,
      past: !upcoming,
      title: "除权除息",
      detail: String(row.IMPL_PLAN_PROFILE ?? "")
    })),
    Pick_Event_Of(Row_List_Of(meetingPayload), "WEB_START_DATE", todayText, (row, dateText, upcoming) => ({
      dateText,
      past: !upcoming,
      title: "股东大会",
      detail: String(row.MEETING_TITLE ?? "")
    }))
  ].filter((item) => item && item.dateText);
  return itemList.sort((left, right) => left.dateText.localeCompare(right.dateText)).slice(0, Digest_Event_Limit);
};

const Fetch_Cn_Risk_List = async (feed, code, secucode, timeoutMs) => {
  const query = Query_Of(code);
  const noticeUrl = Digest_Notice_Url + "?sr=-1&page_size=100&page_index=1&ann_type=A&client_source=web&stock_list=" + code + "&f_node=0&s_node=0";
  const [orgPayload, goodwillPayload, pledgePayload, holderPayload, noticePayload] = await Run_With_Limit(
    [
      () =>
        Request_Json(
          feed,
          Data_Url_Of(
            "RPT_F10_ORG_BASICINFO",
            "&pageNumber=1&pageSize=1" + Filter_Of('(SECUCODE="' + secucode + '")')
          ),
          Digest_Data_Headers,
          timeoutMs
        ),
      () => Request_Json(feed, Data_Url_Of("RPT_GOODWILL_STOCKDETAILS", "&sortColumns=REPORT_DATE&sortTypes=-1&pageNumber=1&pageSize=1" + query), Digest_Data_Headers, timeoutMs),
      () => Request_Json(feed, Data_Url_Of("RPT_CSDC_LIST_NEWEST", "&pageNumber=1&pageSize=1" + query), Digest_Data_Headers, timeoutMs),
      () => Request_Json(feed, Data_Url_Of("RPT_SHARE_HOLDER_INCREASE", "&sortColumns=NOTICE_DATE&sortTypes=-1&pageNumber=1&pageSize=20" + query), Digest_Data_Headers, timeoutMs),
      () => Request_Json(feed, noticeUrl, Digest_Data_Headers, timeoutMs)
    ],
    Digest_Cn_Concurrency
  );
  const org = First_Row_Of(orgPayload);
  const riskBoard = String(org?.TRADE_MARKET ?? "").includes(Digest_Risk_Market_Text);
  const goodwill = First_Row_Of(goodwillPayload);
  const goodwillRatio = goodwill ? Num_Of(goodwill.SUMSHEQUITY_RATIO) * 100 : null;
  const pledge = First_Row_Of(pledgePayload);
  const pledgeRatio = pledge ? Num_Of(pledge.PLEDGE_RATIO) : null;
  const cutoffTime = Date.now() - Digest_Risk_Day * 86400000;
  const recentReduce = Row_List_Of(holderPayload).some((row) => {
    if (String(row.DIRECTION ?? "") !== "减持") return false;
    const time = new Date(Day_Text(row.NOTICE_DATE)).getTime();
    return Number.isFinite(time) && time >= cutoffTime;
  });
  const noticeList = Array.isArray(noticePayload?.data?.list) ? noticePayload.data.list : [];
  const noticeHit = noticeList.filter((item) => {
    if (!Digest_Notice_Pattern.test(String(item?.title ?? ""))) return false;
    const time = new Date(Day_Text(item.notice_date)).getTime();
    return Number.isFinite(time) && time >= cutoffTime;
  }).length;
  return [
    Cell_Of("上市状态", "", riskBoard ? "风险警示板" : "正常交易", riskBoard ? "warn" : ""),
    Cell_Of("商誉占比", "", goodwillRatio === null ? "无商誉" : Fix_Of(goodwillRatio) + "%", goodwillRatio !== null && goodwillRatio >= 10 ? "warn" : ""),
    Cell_Of("股权质押", "", pledgeRatio === null ? "无质押" : Fix_Of(pledgeRatio) + "%", pledgeRatio !== null && pledgeRatio >= 10 ? "warn" : ""),
    Cell_Of("股东减持", "近一年", recentReduce ? "有减持" : "无减持", recentReduce ? "warn" : ""),
    Cell_Of("监管处罚", "近一年", noticeHit > 0 ? noticeHit + " 条" : "无记录", noticeHit > 0 ? "warn" : "")
  ];
};

const Build_Cn_Fund_List = (flow, flowDay, margin, northbound) => {
  const list = [];
  if (flow) {
    Push_Cell(list, "主力净流入", "亿元", Signed_Of(flow.main / 1e8), Tone_Of(flow.main), true);
    Push_Cell(list, "超大单", "亿元", Signed_Of(flow.superOrder / 1e8), Tone_Of(flow.superOrder), true);
    Push_Cell(list, "大单", "亿元", Signed_Of(flow.bigOrder / 1e8), Tone_Of(flow.bigOrder), true);
  }
  if (flowDay) Push_Cell(list, "5日主力", "亿元", Signed_Of(flowDay.day5 / 1e8), Tone_Of(flowDay.day5), true);
  if (margin) {
    Push_Cell(list, "融资余额", "亿元", Fix_Of(margin.balance / 1e8), "", false);
    Push_Cell(list, "融资净买入", "亿元", Signed_Of(margin.netBuy / 1e8), Tone_Of(margin.netBuy), true);
  }
  if (list.length < 6 && northbound) Push_Cell(list, "北向持股", "占比", Fix_Of(northbound.ratio) + "%", "", false);
  if (list.length < 6 && flow) Push_Cell(list, "散户净流入", "亿元", Signed_Of(flow.smallOrder / 1e8), Tone_Of(flow.smallOrder), true);
  if (list.length < 6 && flow) Push_Cell(list, "主力占比", "", Signed_Of(flow.mainRatio) + "%", Tone_Of(flow.mainRatio), false);
  return list.slice(0, 6);
};

const Build_Cn_Value_List = (rowList) => {
  if (rowList.length === 0) return [];
  const latest = rowList[0];
  const list = [];
  for (const yearCount of Digest_Value_Year_List) {
    const pe = Percentile_Of(rowList, "PE_TTM", yearCount);
    Push_Cell(list, "PE " + yearCount + "年分位", "TTM", pe === null ? "-" : Fix_Of(pe.percentile) + "%", pe === null ? "" : pe.percentile >= 80 ? "warn" : pe.percentile <= 20 ? "accent" : "");
  }
  for (const yearCount of Digest_Value_Year_List) {
    const pb = Percentile_Of(rowList, "PB_MRQ", yearCount);
    Push_Cell(list, "PB " + yearCount + "年分位", "MRQ", pb === null ? "-" : Fix_Of(pb.percentile) + "%", pb === null ? "" : pb.percentile >= 80 ? "warn" : pb.percentile <= 20 ? "accent" : "");
  }
  const ps = Percentile_Of(rowList, "PS_TTM", 5);
  Push_Cell(list, "PS 5年分位", "TTM", ps === null ? "-" : Fix_Of(ps.percentile) + "%", "");
  Push_Cell(list, "总市值", "亿元", Fix_Of(Num_Of(latest.TOTAL_MARKET_CAP) / 1e8), "");
  return list.slice(0, 6);
};

const Fetch_Cn_Digest = async (feed, options) => {
  const { code, todayText, timeoutMs } = options;
  const secucode = Secucode_Of(code);
  const [flow, flowDay, margin, northbound, valueRowList, eventList, riskList] = await Run_With_Limit(
    [
      () => Fetch_Flow_Stat(feed, code, timeoutMs).catch(() => null),
      () => Fetch_Flow_Day(feed, code, timeoutMs).catch(() => null),
      () => Fetch_Margin(feed, code, timeoutMs).catch(() => null),
      () => Fetch_Northbound(feed, code, timeoutMs).catch(() => null),
      () => Fetch_Value_Row_List(feed, code, timeoutMs).catch(() => []),
      () => Fetch_Cn_Event_List(feed, code, todayText, timeoutMs).catch(() => []),
      () => Fetch_Cn_Risk_List(feed, code, secucode, timeoutMs).catch(() => [])
    ],
    Digest_Cn_Concurrency
  );
  return {
    fundList: Build_Cn_Fund_List(flow, flowDay, margin, northbound),
    eventList,
    riskList,
    valueList: Build_Cn_Value_List(valueRowList),
    metric: {
      flow,
      flowDay,
      margin,
      northbound,
      riskList,
      value: {
        pe3: Percentile_Of(valueRowList, "PE_TTM", 3),
        pe5: Percentile_Of(valueRowList, "PE_TTM", 5),
        pb3: Percentile_Of(valueRowList, "PB_MRQ", 3),
        pb5: Percentile_Of(valueRowList, "PB_MRQ", 5),
        ps5: Percentile_Of(valueRowList, "PS_TTM", 5)
      }
    }
  };
};

const Digest_Hk_Board_Risk_Text = "创业板";
const Digest_Hk_Debt_Limit = 80;
const Digest_Hk_Goodwill_Limit = 10;
const Digest_Hk_Concurrency = 3;
const Digest_Hk_Notice_Hit_Pattern = /處罰|处罚|警示|警告|監管措施|監管行動|違規|违规|問詢|问询|譴責|谴责|停牌|清盤|清盘|除牌|訴訟|诉讼|盈利警告|盈利預警|盈利预警|調查|调查/;
const Digest_Hk_Notice_Skip_Pattern = /海外監管公告|海外监管公告|翌日披露|月報表|月报表|董事會會議|董事会会议/;

const Hk_Secucode_Of = (code) => String(code).padStart(5, "0") + ".HK";

const Hk_Num_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};

const Fetch_Hk_Risk_List = async (feed, code, timeoutMs) => {
  const secu = Hk_Secucode_Of(code);
  const noticeUrl = Digest_Notice_Url + "?sr=-1&page_size=100&page_index=1&ann_type=H&client_source=web&stock_list=" + code + "&f_node=0&s_node=0";
  const [infoPayload, mainPayload, goodwillPayload, noticePayload] = await Run_With_Limit(
    [
      () => Request_Json(feed, Data_Url_Of("RPT_HKF10_INFO_SECURITYINFO", "&pageNumber=1&pageSize=1" + Filter_Of('(SECUCODE="' + secu + '")')), Digest_Data_Headers, timeoutMs),
      () =>
        Request_Json(
          feed,
          Data_Url_Of("RPT_HKF10_FN_MAININDICATOR", "&sortColumns=REPORT_DATE&sortTypes=-1&pageNumber=1&pageSize=1" + Filter_Of('(SECUCODE="' + secu + '")')),
          Digest_Data_Headers,
          timeoutMs
        ),
      () =>
        Request_Json(
          feed,
          Data_Url_Of("RPT_HKF10_FN_BALANCE", "&sortColumns=REPORT_DATE&sortTypes=-1&pageNumber=1&pageSize=1" + Filter_Of('(SECUCODE="' + secu + '")(ITEM_NAME="商誉")')),
          Digest_Data_Headers,
          timeoutMs
        ),
      () => Request_Json(feed, noticeUrl, Digest_Data_Headers, timeoutMs)
    ],
    Digest_Hk_Concurrency
  );
  const info = First_Row_Of(infoPayload);
  const main = First_Row_Of(mainPayload);
  const goodwill = First_Row_Of(goodwillPayload);
  const gemBoard = String(info?.BOARD ?? "").includes(Digest_Hk_Board_Risk_Text);
  const profit = Hk_Num_Or_Null(main?.HOLDER_PROFIT);
  const debtRatio = Hk_Num_Or_Null(main?.DEBT_ASSET_RATIO);
  const equity = Hk_Num_Or_Null(main?.TOTAL_PARENT_EQUITY);
  const goodwillAmount = Hk_Num_Or_Null(goodwill?.AMOUNT);
  const goodwillRatio = goodwillAmount !== null && equity ? (goodwillAmount / equity) * 100 : null;
  const cutoffTime = Date.now() - Digest_Risk_Day * 86400000;
  const noticeList = Array.isArray(noticePayload?.data?.list) ? noticePayload.data.list : [];
  const noticeHit = noticeList.filter((item) => {
    const title = String(item?.title ?? "");
    if (!title || Digest_Hk_Notice_Skip_Pattern.test(title)) return false;
    if (!Digest_Hk_Notice_Hit_Pattern.test(title)) return false;
    const time = new Date(Day_Text(item.notice_date)).getTime();
    return Number.isFinite(time) && time >= cutoffTime;
  }).length;
  return [
    Cell_Of("上市板块", "", info ? (gemBoard ? "创业板" : "主板") : "无数据", gemBoard ? "warn" : ""),
    Cell_Of("净利润", "", profit === null ? "无数据" : Fix_Of(profit / 1e8, 1) + "亿港元", profit !== null && profit < 0 ? "warn" : ""),
    Cell_Of("资产负债率", "", debtRatio === null ? "无数据" : Fix_Of(debtRatio) + "%", debtRatio !== null && debtRatio >= Digest_Hk_Debt_Limit ? "warn" : ""),
    Cell_Of("商誉占比", "", goodwillRatio === null ? "无商誉" : Fix_Of(goodwillRatio) + "%", goodwillRatio !== null && goodwillRatio >= Digest_Hk_Goodwill_Limit ? "warn" : ""),
    Cell_Of("监管处罚", "近一年", noticeHit > 0 ? noticeHit + " 条" : "无记录", noticeHit > 0 ? "warn" : "")
  ];
};

const Fetch_Hk_Digest = async (feed, options) => {
  const { code, timeoutMs } = options;
  const riskList = await Fetch_Hk_Risk_List(feed, code, timeoutMs).catch(() => []);
  return { fundList: [], eventList: [], riskList, valueList: [], metric: null };
};

const Run_With_Limit = async (taskList, limit) => {
  const resultList = new Array(taskList.length);
  const workerCount = Math.max(1, Math.min(limit, taskList.length));
  let cursor = 0;
  const worker = async () => {
    while (cursor < taskList.length) {
      const index = cursor;
      cursor += 1;
      resultList[index] = await taskList[index]();
    }
  };
  await Promise.all(Array.from({ length: workerCount }, worker));
  return resultList;
};

const Digest_Cache_Ttl_S = 300;
const Digest_Cache_Limit = 64;
const Digest_Cache = new Map();

const Digest_Cache_Read = (cacheKey) => {
  const cached = Digest_Cache.get(cacheKey);
  if (!cached) return null;
  if (cached.expireAt <= Date.now()) {
    Digest_Cache.delete(cacheKey);
    return null;
  }
  Digest_Cache.delete(cacheKey);
  Digest_Cache.set(cacheKey, cached);
  return cached.value;
};

const Digest_Cache_Write = (cacheKey, value) => {
  Digest_Cache.delete(cacheKey);
  Digest_Cache.set(cacheKey, { value, expireAt: Date.now() + Digest_Cache_Ttl_S * 1000 });
  while (Digest_Cache.size > Digest_Cache_Limit) {
    const oldestKey = Digest_Cache.keys().next().value;
    Digest_Cache.delete(oldestKey);
  }
};

export async function Fetch_Digest_List(feed, options = {}) {
  if (typeof feed?.Request !== "function") return { fundList: [], eventList: [], riskList: [], valueList: [], metric: null };
  const marketId = String(options.marketId ?? "cn");
  const code = String(options.code ?? "").trim();
  if (!code) return { fundList: [], eventList: [], riskList: [], valueList: [], metric: null };
  const todayText = Day_Text(options.todayText) || new Date().toISOString().slice(0, 10);
  const timeoutMs = Math.max(1000, Number(options.timeoutMs) || Digest_Timeout_Ms);
  const cacheKey = marketId + ":" + code + ":" + todayText;
  const cached = Digest_Cache_Read(cacheKey);
  if (cached) return cached;
  if (marketId === "us") {
    const usBuilt = await Fetch_Us_Digest(feed, { ...options, code, todayText, timeoutMs }).catch(() => null);
    const usResult = usBuilt ?? { fundList: [], eventList: [], riskList: [], valueList: [], metric: null };
    if (usResult.fundList.length + usResult.valueList.length + usResult.riskList.length > 0) Digest_Cache_Write(cacheKey, usResult);
    return usResult;
  }
  if (marketId === "hk") {
    const hkBuilt = await Fetch_Hk_Digest(feed, { ...options, code, todayText, timeoutMs }).catch(() => null);
    const hkResult = hkBuilt ?? { fundList: [], eventList: [], riskList: [], valueList: [], metric: null };
    if (hkResult.riskList.length > 0) Digest_Cache_Write(cacheKey, hkResult);
    return hkResult;
  }
  const built = await Fetch_Cn_Digest(feed, { ...options, code, todayText, timeoutMs }).catch(() => null);
  const cnResult = built ?? { fundList: [], eventList: [], riskList: [], valueList: [], metric: null };
  if (cnResult.fundList.length + cnResult.valueList.length + cnResult.riskList.length > 0) Digest_Cache_Write(cacheKey, cnResult);
  return cnResult;
}

const Digest_Us_Api = Unseal_Text(["AKeKNqd7ZrOKY", "ooM5I8o_KP2Pl", "-CZoR1XyB_GA"]);
const Digest_Us_Headers = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  Origin: Unseal_Text(["9lGtNVHEbF2", "Ym4Pojkldfx", "e5qswfTY99"]),
  Referer: Unseal_Text(["-1zSBLiEIj6A", "dvFY_-KKiAve", "obCzYUBkuw"])
};
const Digest_Us_Option_Day = 45;
const Digest_Us_Earn_Day = 91;
const Digest_Us_Year = 5;
const Digest_Us_Short_Limit = 5;
const Digest_Us_Pcr_Limit = 1;
const Digest_Us_Debt_Limit = 80;
const Digest_Us_Filing_Day = 730;

const Us_Url_Of = (path) => Digest_Us_Api + path;

const Digest_Us_Retry = 3;
const Digest_Us_Concurrency = 4;
const Digest_Cn_Concurrency = 3;
const Digest_Us_Budget_Ms = 12000;
const Digest_Us_Floor_Ms = 1000;

const Request_Us_Json = async (feed, url, timeoutMs) => {
  let payload = null;
  const deadline = Date.now() + Math.max(1000, Number(timeoutMs) || Digest_Timeout_Ms);
  for (let attempt = 1; attempt <= Digest_Us_Retry; attempt += 1) {
    const remain = deadline - Date.now();
    if (remain < Digest_Us_Floor_Ms) return payload;
    payload = await Request_Json(feed, url, Digest_Us_Headers, remain);
    if (payload) return payload;
    if (attempt < Digest_Us_Retry && deadline - Date.now() > Digest_Us_Floor_Ms) await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
  }
  return payload;
};

const Cell_Or_Null = (label, sub, value, tone = "", withArrow = false) => (String(value) === "-" || String(value) === "" ? null : Cell_Of(label, sub, value, tone, withArrow));

const Us_Day_Text = (value) => {
  const text = String(value ?? "").trim();
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) return match[3] + "-" + match[1].padStart(2, "0") + "-" + match[2].padStart(2, "0");
  return Day_Text(text);
};

const Us_Count_Of = (value) => Num_Of(String(value ?? "").replace(/[$,]/g, ""));

const Us_Signed_Count_Of = (value) => {
  const text = String(value ?? "").replace(/,/g, "");
  const negative = /^\(.*\)$/.test(text);
  const number = Num_Of(text.replace(/[()]/g, ""));
  return negative ? -number : number;
};

const Fetch_Short_Interest = async (feed, code, timeoutMs) => {
  const payload = await Request_Us_Json(feed, Us_Url_Of("/quote/" + code + "/short-interest?assetclass=stocks"), timeoutMs);
  const row = payload?.data?.shortInterestTable?.rows?.[0];
  if (!row) return null;
  return {
    interest: Us_Count_Of(row.interest),
    avgVolume: Us_Count_Of(row.avgDailyShareVolume),
    daysToCover: Num_Of(row.daysToCover),
    dateText: Us_Day_Text(row.settlementDate)
  };
};

const Fetch_Option_Pcr = async (feed, code, todayText, timeoutMs) => {
  const todayTime = new Date(todayText).getTime();
  if (!Number.isFinite(todayTime)) return null;
  const fromText = new Date(todayTime).toISOString().slice(0, 10);
  const toText = new Date(todayTime + Digest_Us_Option_Day * 86400000).toISOString().slice(0, 10);
  const url = Us_Url_Of("/quote/" + code + "/option-chain?assetclass=stocks&limit=5000&fromdate=" + fromText + "&todate=" + toText);
  const payload = await Request_Us_Json(feed, url, timeoutMs);
  const rows = payload?.data?.table?.rows;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  let call = 0;
  let put = 0;
  for (const row of rows) {
    if (!row || row.strike === null) continue;
    call += Us_Count_Of(row.c_Volume);
    put += Us_Count_Of(row.p_Volume);
  }
  if (!(call > 0) && !(put > 0)) return null;
  return { call, put, pcr: call > 0 ? put / call : 0, rows: rows.length };
};

const Fetch_Institution = async (feed, code, timeoutMs) => {
  const payload = await Request_Us_Json(feed, Us_Url_Of("/company/" + code + "/institutional-holdings?limit=100"), timeoutMs);
  const summary = payload?.data?.ownershipSummary;
  if (!summary) return null;
  return {
    percent: Num_Of(String(summary.SharesOutstandingPCT?.value ?? "").replace("%", "")),
    totalShares: Us_Count_Of(summary.ShareoutstandingTotal?.value),
    value: Us_Count_Of(summary.TotalHoldingsValue?.value)
  };
};

const Fetch_Insider = async (feed, code, timeoutMs) => {
  const payload = await Request_Us_Json(feed, Us_Url_Of("/company/" + code + "/insider-trades"), timeoutMs);
  const rows = payload?.data?.numberOfSharesTraded?.rows;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const pick = (pattern) => rows.find((row) => pattern.test(String(row?.insiderTrade ?? "")));
  const net = pick(/net activity/i);
  const sold = pick(/sold/i);
  const bought = pick(/bought/i);
  return {
    net3: net ? Us_Signed_Count_Of(net.months3) : 0,
    net12: net ? Us_Signed_Count_Of(net.months12) : 0,
    sold12: sold ? Us_Signed_Count_Of(sold.months12) : 0,
    bought12: bought ? Us_Signed_Count_Of(bought.months12) : 0
  };
};

const Fetch_Dividend = async (feed, code, timeoutMs) => {
  const payload = await Request_Us_Json(feed, Us_Url_Of("/quote/" + code + "/dividends?assetclass=stocks"), timeoutMs);
  const data = payload?.data;
  if (!data) return null;
  const headerList = Array.isArray(data.dividendHeaderValues) ? data.dividendHeaderValues : [];
  const peRow = headerList.find((item) => /P\/E/i.test(String(item?.label ?? "")));
  const yieldText = String(data.yield ?? "").replace("%", "");
  return {
    exDate: Us_Day_Text(data.exDividendDate),
    payDate: Us_Day_Text(data.dividendPaymentDate),
    yieldPercent: Num_Of(yieldText),
    annualDividend: Us_Count_Of(data.annualizedDividend),
    pe: peRow ? Num_Of(peRow.value) : Num_Of(data.payoutRatio)
  };
};

const Fetch_Earnings = async (feed, code, timeoutMs) => {
  const payload = await Request_Us_Json(feed, Us_Url_Of("/company/" + code + "/earnings-surprise"), timeoutMs);
  const rows = payload?.data?.earningsSurpriseTable?.rows;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const latest = rows[0];
  const reported = Us_Day_Text(latest.dateReported);
  const reportedTime = new Date(reported).getTime();
  return {
    reported,
    nextText: Number.isFinite(reportedTime) ? new Date(reportedTime + Digest_Us_Earn_Day * 86400000).toISOString().slice(0, 10) : "",
    quarter: String(latest.fiscalQtrEnd ?? ""),
    eps: Num_Of(latest.eps),
    consensus: Num_Of(latest.consensusForecast),
    surprise: Num_Of(latest.percentageSurprise)
  };
};

const Fetch_Historical = async (feed, code, todayText, timeoutMs) => {
  const todayTime = new Date(todayText).getTime();
  if (!Number.isFinite(todayTime)) return [];
  const fromText = new Date(todayTime - Math.round(Digest_Us_Year * 365.25 * 86400000)).toISOString().slice(0, 10);
  const toText = new Date(todayTime).toISOString().slice(0, 10);
  const url = Us_Url_Of("/quote/" + code + "/historical?assetclass=stocks&fromdate=" + fromText + "&todate=" + toText + "&limit=2000");
  const payload = await Request_Us_Json(feed, url, timeoutMs);
  const rows = payload?.data?.tradesTable?.rows;
  if (!Array.isArray(rows)) return [];
  const itemList = [];
  for (const row of rows) {
    const dateText = Us_Day_Text(row?.date);
    const close = Us_Count_Of(row?.close);
    if (dateText.length !== 10 || !(close > 0)) continue;
    itemList.push({ dateText, close });
  }
  return itemList.sort((left, right) => right.dateText.localeCompare(left.dateText));
};

const Fetch_Financials = async (feed, code, timeoutMs) => {
  const payload = await Request_Us_Json(feed, Us_Url_Of("/company/" + code + "/financials?frequency=1&limit=5"), timeoutMs);
  const data = payload?.data;
  if (!data) return null;
  const pick = (table, pattern, key = "value2") => {
    const rows = Array.isArray(table?.rows) ? table.rows : [];
    const row = rows.find((item) => pattern.test(String(item?.value1 ?? "").trim()));
    return row ? Us_Count_Of(row[key]) : null;
  };
  const assets = pick(data.balanceSheetTable, /^Total Assets$/i);
  const liabilities = pick(data.balanceSheetTable, /^Total Liabilities$/i);
  const revenue = pick(data.incomeStatementTable, /^Total Revenue$/i);
  const netIncome = pick(data.incomeStatementTable, /^Net Income$/i);
  return {
    assets,
    liabilities,
    revenue,
    netIncome,
    debtRatio: assets !== null && liabilities !== null && assets > 0 ? (liabilities / assets) * 100 : null
  };
};

const Fetch_Filings = async (feed, code, timeoutMs) => {
  const payload = await Request_Us_Json(feed, Us_Url_Of("/company/" + code + "/sec-filings?limit=100"), timeoutMs);
  const rows = payload?.data?.rows;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const cutoffTime = Date.now() - Digest_Us_Filing_Day * 86400000;
  const itemList = rows.map((row) => ({ formType: String(row?.formType ?? "").trim(), filed: Us_Day_Text(row?.filed) }));
  const recent = itemList.filter((item) => {
    const time = new Date(item.filed).getTime();
    return Number.isFinite(time) && time >= cutoffTime;
  });
  const restatement = recent.filter((item) => /^(10-K|10-Q)\/A$/i.test(item.formType));
  const late = recent.filter((item) => /^NT 10-/i.test(item.formType));
  return {
    total: itemList.length,
    restatement: restatement.length,
    restatementText: restatement[0]?.filed ?? "",
    late: late.length,
    lateText: late[0]?.filed ?? "",
    latestForm: itemList[0]?.formType ?? "",
    latestDate: itemList[0]?.filed ?? ""
  };
};

const Us_Price_Percentile = (rowList, price, yearCount) => {
  if (!(price > 0) || rowList.length === 0) return null;
  const latestTime = new Date(rowList[0].dateText).getTime();
  if (!Number.isFinite(latestTime)) return null;
  const startTime = latestTime - Math.round(yearCount * 365.25 * 86400000);
  const sampleList = [];
  for (const item of rowList) {
    const time = new Date(item.dateText).getTime();
    if (!Number.isFinite(time) || time < startTime) continue;
    sampleList.push(item.close);
  }
  if (sampleList.length < Digest_Value_Min_Sample) return null;
  let below = 0;
  for (const value of sampleList) if (value <= price) below += 1;
  return { percentile: (below / sampleList.length) * 100, sample: sampleList.length };
};

const Push_Cell = (list, label, sub, value, tone = "", withArrow = false) => {
  const cell = Cell_Or_Null(label, sub, value, tone, withArrow);
  if (cell) list.push(cell);
};

const Build_Us_Fund_List = (short, pcr, institution, insider) => {
  const list = [];
  const shareTotal = institution && institution.totalShares > 0 ? institution.totalShares * 1e6 : 0;
  const shortRatio = short && shareTotal > 0 ? (short.interest / shareTotal) * 100 : null;
  if (short) {
    Push_Cell(list, "做空占比", "流通股", shortRatio === null ? "-" : Fix_Of(shortRatio) + "%", shortRatio !== null && shortRatio >= Digest_Us_Short_Limit ? "warn" : "");
    Push_Cell(list, "回补天数", "做空", Fix_Of(short.daysToCover, 1), short.daysToCover >= 5 ? "warn" : "");
  }
  if (pcr) Push_Cell(list, "Put/Call", "期权", Fix_Of(pcr.pcr), pcr.pcr >= Digest_Us_Pcr_Limit ? "warn" : "accent");
  if (institution) Push_Cell(list, "机构持股", "占比", Fix_Of(institution.percent) + "%", "");
  if (insider) Push_Cell(list, "内部人净买入", "近12月", Signed_Of(insider.net12 / 1e4) + " 万股", insider.net12 > 0 ? "up" : "down", true);
  if (short) Push_Cell(list, "做空股数", "万股", Fix_Of(short.interest / 1e4, 0), "");
  if (list.length < 6 && insider) Push_Cell(list, "内部人净买入", "近3月", Signed_Of(insider.net3 / 1e4) + " 万股", insider.net3 > 0 ? "up" : "down", true);
  return list.slice(0, 6);
};

const Us_Pe_Of = (dividend, pe) => (dividend && dividend.pe > 0 ? dividend.pe : Num_Of(pe));

const Build_Us_Value_List = (rowList, price, dividend, marketCap, pe) => {
  const list = [];
  const percentile5 = Us_Price_Percentile(rowList, price, 5);
  const percentile3 = Us_Price_Percentile(rowList, price, 3);
  Push_Cell(list, "价格分位", "5年", percentile5 === null ? "-" : Fix_Of(percentile5.percentile) + "%", percentile5 === null ? "" : percentile5.percentile >= 80 ? "warn" : percentile5.percentile <= 20 ? "accent" : "");
  Push_Cell(list, "价格分位", "3年", percentile3 === null ? "-" : Fix_Of(percentile3.percentile) + "%", percentile3 === null ? "" : percentile3.percentile >= 80 ? "warn" : percentile3.percentile <= 20 ? "accent" : "");
  const peValue = Us_Pe_Of(dividend, pe);
  if (peValue > 0) Push_Cell(list, "市盈率", "TTM", Fix_Of(peValue), "");
  if (dividend) {
    Push_Cell(list, "股息率", "年化", dividend.yieldPercent > 0 ? Fix_Of(dividend.yieldPercent) + "%" : "无", "");
    if (dividend.annualDividend > 0) Push_Cell(list, "每股股息", "美元", Fix_Of(dividend.annualDividend), "");
  }
  if (marketCap > 0) Push_Cell(list, "总市值", "亿美元", Fix_Of(marketCap / 1e8), "");
  return list.slice(0, 6);
};

const Build_Us_Event_List = (earnings, dividend, todayText) => {
  const itemList = [];
  const Push_Of = (dateText, title, detail) => {
    if (!dateText || dateText.length !== 10) return;
    itemList.push({ dateText, title, detail, past: dateText < todayText });
  };
  if (earnings?.nextText) Push_Of(earnings.nextText, "财报发布", "按上季推算");
  if (dividend?.exDate) Push_Of(dividend.exDate, "除权除息", dividend.annualDividend > 0 ? "每股 " + Fix_Of(dividend.annualDividend) + " 美元" : "");
  if (dividend?.payDate) Push_Of(dividend.payDate, "股息派发", "");
  if (earnings?.reported) Push_Of(earnings.reported, "财报披露", earnings.quarter + " EPS " + Fix_Of(earnings.eps));
  return itemList.sort((left, right) => left.dateText.localeCompare(right.dateText)).slice(0, Digest_Event_Limit);
};

const Build_Us_Risk_List = (financials, filings, insider, short, institution) => {
  const list = [];
  const debtRatio = financials?.debtRatio ?? null;
  Push_Cell(list, "资产负债率", "最近财年", debtRatio === null ? "-" : Fix_Of(debtRatio) + "%", debtRatio !== null && debtRatio >= Digest_Us_Debt_Limit ? "warn" : "");
  const revenue = financials?.revenue ?? null;
  Push_Cell(list, "营业收入", "最近财年", revenue === null ? "-" : Fix_Of(revenue / 1e6) + " 十亿", "");
  const netIncome = financials?.netIncome ?? null;
  Push_Cell(list, "净利润", "最近财年", netIncome === null ? "-" : Fix_Of(netIncome / 1e6) + " 十亿", netIncome !== null && netIncome < 0 ? "warn" : "");
  if (filings) {
    Push_Cell(list, "财务重述", "近两年", filings.restatement > 0 ? filings.restatement + " 次" : "无", filings.restatement > 0 ? "warn" : "");
    Push_Cell(list, "延迟申报", "近两年", filings.late > 0 ? filings.late + " 次" : "无", filings.late > 0 ? "warn" : "");
    Push_Cell(list, "最新申报", Short_Date_Of(filings.latestDate), filings.latestForm, "");
  }
  return list.slice(0, 6);
};

const Fetch_Us_Digest_Of = async (feed, options) => {
  const { code, todayText, timeoutMs } = options;
  const price = Num_Of(options.price);
  const marketCap = Num_Of(options.marketCap);
  const pe = Num_Of(options.pe);
  const deadline = Date.now() + Math.min(Digest_Us_Budget_Ms, Math.max(1000, Number(timeoutMs) || Digest_Us_Budget_Ms));
  const remainOf = () => Math.max(Digest_Us_Floor_Ms, deadline - Date.now());
  const [short, pcr, institution, insider, dividend, earnings, rowList, financials, filings] = await Run_With_Limit(
    [
      () => Fetch_Short_Interest(feed, code, remainOf()).catch(() => null),
      () => Fetch_Option_Pcr(feed, code, todayText, remainOf()).catch(() => null),
      () => Fetch_Institution(feed, code, remainOf()).catch(() => null),
      () => Fetch_Insider(feed, code, remainOf()).catch(() => null),
      () => Fetch_Dividend(feed, code, remainOf()).catch(() => null),
      () => Fetch_Earnings(feed, code, remainOf()).catch(() => null),
      () => Fetch_Historical(feed, code, todayText, remainOf()).catch(() => []),
      () => Fetch_Financials(feed, code, remainOf()).catch(() => null),
      () => Fetch_Filings(feed, code, remainOf()).catch(() => null)
    ],
    Digest_Us_Concurrency
  );
  return {
    fundList: Build_Us_Fund_List(short, pcr, institution, insider),
    eventList: Build_Us_Event_List(earnings, dividend, todayText),
    riskList: Build_Us_Risk_List(financials, filings, insider, short, institution),
    valueList: Build_Us_Value_List(rowList, price, dividend, marketCap, pe),
    metric: {
      short,
      pcr,
      institution,
      insider,
      dividend,
      earnings,
      financials,
      filings,
      priceSample: rowList.length,
      value: {
        price5: Us_Price_Percentile(rowList, price, 5),
        price3: Us_Price_Percentile(rowList, price, 3),
        pe: Us_Pe_Of(dividend, pe) > 0 ? Us_Pe_Of(dividend, pe) : null,
        yieldPercent: dividend?.yieldPercent ?? null,
        marketCap: marketCap > 0 ? marketCap : null
      }
    }
  };
};

export const Fetch_Us_Digest = async (feed, options) => {
  if (typeof feed?.Request !== "function") return null;
  const built = await Fetch_Us_Digest_Of(feed, options).catch(() => null);
  return built;
};

export { Num_Of, Fix_Of, Signed_Of, Tone_Of, Cell_Of, Day_Text, Short_Date_Of, Percentile_Of };

export default { Fetch_Digest_List };
