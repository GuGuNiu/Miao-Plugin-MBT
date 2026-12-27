const Command_Prefix = "#";
const Command_Alias_List = ["股票大盘", "华尔街之狼", "大盘", "dp"];
const Tyche_Rule_List = [{ reg: /^#(?:股票大盘|华尔街之狼|大盘|港股|美股|dp(?![a-zA-Z]))\s*/i, fnc: "Route" }];

const Watch_Verb_Map = {
  add: ["添加自选", "加自选", "新增自选", "自选添加", "添加"],
  remove: ["删除自选", "删自选", "移除自选", "自选删除", "删除"],
  list: ["我的自选列表", "自选列表", "我的自选", "自选"]
};

const Push_Head_List = ["大盘推送", "推送", "播报"];

const Detail_Head_List = ["查看", "详情", "档案", "detail"];
const Help_Head_List = ["帮助", "说明", "菜单", "help"];

const Period_Alias_Map = {
  "1天": "1d",
  "一天": "1d",
  "1日": "1d",
  "一日": "1d",
  "当日": "1d",
  "今日": "1d",
  "今天": "1d",
  "实时": "1d",
  "1d": "1d",
  "分时": "1d",
  "1周": "1w",
  "一周": "1w",
  "1星期": "1w",
  "一星期": "1w",
  "7天": "1w",
  "七天": "1w",
  "7日": "1w",
  "七日": "1w",
  "近一周": "1w",
  "近7天": "1w",
  "周线": "1w",
  "1w": "1w",
  "7d": "1w",
  "1个月": "1m",
  "一个月": "1m",
  "1月": "1m",
  "一月": "1m",
  "30天": "1m",
  "三十天": "1m",
  "30日": "1m",
  "三十日": "1m",
  "近一月": "1m",
  "近一个月": "1m",
  "近30天": "1m",
  "月线": "1m",
  "1m": "1m",
  "30d": "1m",
  "1mo": "1m",
  "3个月": "3m",
  "三个月": "3m",
  "3月": "3m",
  "三月": "3m",
  "90天": "3m",
  "九十天": "3m",
  "90日": "3m",
  "1季度": "3m",
  "一季度": "3m",
  "近三月": "3m",
  "近三个月": "3m",
  "近90天": "3m",
  "季线": "3m",
  "3m": "3m",
  "90d": "3m",
  "3mo": "3m",
  "6个月": "6m",
  "六个月": "6m",
  "6月": "6m",
  "六月": "6m",
  "半年": "6m",
  "180天": "6m",
  "180日": "6m",
  "近半年": "6m",
  "近6个月": "6m",
  "近六个月": "6m",
  "6m": "6m",
  "180d": "6m",
  "6mo": "6m",
  "年初至今": "ytd",
  "今年以来": "ytd",
  "今年来": "ytd",
  "今年": "ytd",
  "本年": "ytd",
  "ytd": "ytd",
  "1年": "1y",
  "一年": "1y",
  "12个月": "1y",
  "十二个月": "1y",
  "365天": "1y",
  "365日": "1y",
  "近一年": "1y",
  "近1年": "1y",
  "年线": "1y",
  "1y": "1y",
  "365d": "1y"
};

const Push_Action_Map = {
  open: ["开启", "打开", "开", "订阅"],
  close: ["关闭", "取消订阅", "取消", "退订", "关"],
  list: ["列表", "状态", "查看"]
};

const Group_Id_Reg = /^\d{5,12}$/;

const Board_Alias_Map = {
  "全部": "all",
  "全市场": "all",
  "沪深": "all",
  "a股": "all",
  "上证": "sh",
  "沪": "sh",
  "上海": "sh",
  "深证": "sz",
  "深": "sz",
  "深圳": "sz",
  "创业板": "cyb",
  "创业": "cyb",
  "科创板": "kcb",
  "科创": "kcb",
  "北交所": "bj",
  "北证": "bj",
  "港股": "hk",
  "港": "hk",
  "香港": "hk"
};

const Size_Alias_Map = {
  "总市值": "mktcap",
  "市值": "mktcap",
  "流通市值": "float",
  "流通": "float",
  "成交额": "amount",
  "成交": "amount",
  "额": "amount"
};

const Universe_Alias_Map = {
  "纳指100": "ndx100",
  "纳100": "ndx100",
  "标普500": "sp500",
  "市值500": "top500",
  "市值200": "top200",
  "市值100": "top100"
};

const Index_Alias_Map = {
  "纳斯达克": "usIXIC",
  "纳指": "usIXIC",
  "标普": "usINX",
  "道琼斯": "usDJI",
  "道指": "usDJI",
  "上证指数": "sh000001",
  "上证综指": "sh000001",
  "深证成指": "sz399001",
  "创业板指": "sz399006",
  "科创50": "sh000688",
  "恒生指数": "hkHSI",
  "恒生": "hkHSI",
  "恒指": "hkHSI",
  "国企指数": "hkHSCEI",
  "恒生国企": "hkHSCEI",
  "恒生科技": "hkHSTECH",
  "恒科": "hkHSTECH"
};

const Market_Alias_Map = {
  "美股": "us",
  "美": "us",
  "us": "us",
  "nasdaq": "us",
  "纳斯达克市场": "us",
  "a股": "cn",
  "国内": "cn",
  "cn": "cn",
  "港股": "hk",
  "港": "hk",
  "香港": "hk",
  "hk": "hk",
  "hkex": "hk"
};

const Chart_Alias_List = [...new Set([...Object.keys(Board_Alias_Map), ...Object.keys(Size_Alias_Map), ...Object.keys(Universe_Alias_Map), ...Object.keys(Index_Alias_Map), ...Object.keys(Market_Alias_Map)])].sort((left, right) => right.length - left.length);

const TopN_Max = 5000;

const Prefix_Alias_Order = ["华尔街之狼", "股票大盘", "港股", "美股", "大盘", "dp"];

const isAsciiAliasPrefix = (text, alias) => {
  if (!text.startsWith(alias)) return false;
  return !/[a-zA-Z]/.test(alias) || !/[a-zA-Z]/.test(text.charAt(alias.length));
};

const Resolve_Prefix = (text = "") => {
  const s = String(text ?? "").trim().replace(/^#\s*/, "").trim();
  const lowered = s.toLowerCase();
  for (const alias of Prefix_Alias_Order) {
    const target = alias.toLowerCase();
    if (!lowered.startsWith(target)) continue;
    if (alias === "dp" && /[a-zA-Z]/.test(s.charAt(alias.length))) continue;
    return { body: s.slice(alias.length).trim(), market: alias === "港股" ? "hk" : alias === "美股" ? "us" : "" };
  }
  return { body: s, market: "" };
};

const Strip_Prefix = (text = "") => Resolve_Prefix(text).body;

const isStockHashCommand = (text) => /^#(?:股票大盘|华尔街之狼|大盘|港股|美股|dp(?![a-zA-Z]))/i.test(String(text ?? "").trim());

const Verb_Action_Order = { add: 0, remove: 1, list: 2 };
const Watch_Verb_Candidates = Object.entries(Watch_Verb_Map)
  .flatMap(([action, aliasList]) => aliasList.map((alias) => ({ action, alias, lower: alias.toLowerCase() })))
  .sort((left, right) => right.alias.length - left.alias.length || Verb_Action_Order[left.action] - Verb_Action_Order[right.action]);
const Watch_Subverb_Candidates = Watch_Verb_Candidates.filter((item) => item.action === "add" || item.action === "remove");
const Watch_Suffix_Candidates = Watch_Verb_Candidates.filter((item) => item.alias.length >= 2);

const Match_Verb = (body = "") => {
  for (const item of Watch_Verb_Candidates) {
    if (!isAsciiAliasPrefix(body, item.alias)) continue;
    if (item.action === "list") {
      const rest0 = body.slice(item.alias.length).replace(/^[\s,，、]+/, "");
      for (const sub of Watch_Subverb_Candidates) {
        if (isAsciiAliasPrefix(rest0, sub.alias)) return { action: sub.action, rest: rest0.slice(sub.alias.length).trim() };
      }
    }
    return { action: item.action, rest: body.slice(item.alias.length).trim() };
  }
  for (const item of Watch_Suffix_Candidates) {
    if (!body.endsWith(item.alias)) continue;
    const rest = body.slice(0, -item.alias.length).trim();
    if (item.action === "list" || rest) return { action: item.action, rest };
  }
  return null;
};

const Split_Tokens = (text = "") =>
  String(text || "")
    .split(/[\s,，、;；|]+/)
    .map((token) => token.trim())
    .filter(Boolean);

const Split_Watch_Tokens = (text = "") => {
  const result = [];
  for (const token of Split_Tokens(text)) {
    if (/^\d+$/.test(token) && token.length >= 12 && token.length % 6 === 0) {
      for (let index = 0; index < token.length; index += 6) result.push(token.slice(index, index + 6));
      continue;
    }
    result.push(token);
  }
  return result;
};

const Split_Chart_Tokens = (text = "") => {
  const result = [];
  for (const token of Split_Tokens(text)) {
    if (/^\d+$/.test(token)) {
      result.push(token);
      continue;
    }
    let rest = token;
    while (rest) {
      const lowered = rest.toLowerCase();
      const alias = Chart_Alias_List.find((item) => lowered.startsWith(item.toLowerCase()));
      if (alias) {
        result.push(rest.slice(0, alias.length));
        rest = rest.slice(alias.length);
        continue;
      }
      const prefixedCount = rest.match(/^(?:前|top)(\d{1,4})/i);
      if (prefixedCount) {
        result.push(prefixedCount[1]);
        rest = rest.slice(prefixedCount[0].length);
        continue;
      }
      const count = rest.match(/^\d{1,4}/);
      if (count) {
        result.push(count[0]);
        rest = rest.slice(count[0].length);
        continue;
      }
      result.push(rest);
      break;
    }
  }
  return result;
};

const Push_Action_Alias_List = [...new Set(Object.values(Push_Action_Map).flat())].sort((left, right) => right.length - left.length);

const Push_Head_Order = [...Push_Head_List].sort((left, right) => right.length - left.length);

const Market_Alias_Order = Object.keys(Market_Alias_Map).sort((left, right) => right.length - left.length);

const Push_Lexicon_Order = [...new Set([...Push_Head_Order, ...Push_Action_Alias_List, ...Market_Alias_Order])].sort((left, right) => right.length - left.length);

const Split_Push_Tokens = (body = "") => {
  const result = [];
  for (const token of Split_Tokens(body)) {
    let rest = token;
    while (rest) {
      const groupMatch = rest.match(/^\d{5,12}/);
      if (groupMatch) {
        result.push(groupMatch[0]);
        rest = rest.slice(groupMatch[0].length);
        continue;
      }
      const lowered = rest.toLowerCase();
      const hit = Push_Lexicon_Order.find((alias) => lowered.startsWith(alias.toLowerCase()));
      if (hit) {
        result.push(rest.slice(0, hit.length));
        rest = rest.slice(hit.length);
        continue;
      }
      result.push(rest);
      break;
    }
  }
  return result;
};

const Parse_Push = (body = "", defaultMarket = "cn") => {
  const tokenList = Split_Push_Tokens(body);
  let headIndex = -1;
  for (let index = 0; index < tokenList.length; index += 1) {
    if (Push_Head_List.includes(tokenList[index])) {
      headIndex = index;
      break;
    }
  }
  if (headIndex < 0) return null;

  const result = { kind: "push", action: "list", market: defaultMarket, groupId: "" };
  let action = "";

  for (let index = 0; index < tokenList.length; index += 1) {
    if (index === headIndex) continue;
    const token = tokenList[index];
    const lowered = token.toLowerCase();
    if (!action) {
      for (const key of ["list", "close", "open"]) {
        const hit = Push_Action_Map[key].some((alias) => alias === token || alias === lowered);
        if (!hit) continue;
        action = key;
        break;
      }
      if (action) continue;
    }
    if (Group_Id_Reg.test(token)) {
      result.groupId = token;
      continue;
    }
    const mapped = Market_Alias_Map[token] ?? Market_Alias_Map[lowered];
    if (!mapped) return null;
    result.market = mapped;
  }

  if (action) result.action = action;
  return result;
};

export function Normalize_Code(token = "", options = {}) {
  const { market = "" } = options;
  const raw = String(token || "").trim();
  if (!raw) return null;
  const compact = raw.replace(/\s+/g, "");
  const prefixed = compact.match(/^(sh|sz|bj|us|hk)[.:]?(.+)$/i);
  if (prefixed) {
    const prefix = prefixed[1].toLowerCase();
    const body = prefixed[2].toUpperCase();
    if (prefix === "us") return /^[A-Z][A-Z0-9.-]{0,6}$/.test(body) ? { market: "us", code: "us" + body } : null;
    if (prefix === "hk") return /^\d{1,5}$/.test(body) ? { market: "hk", code: "hk" + body.padStart(5, "0") } : null;
    return /^\d{6}$/.test(body) ? { market: "cn", code: prefix + body } : null;
  }
  const hkSuffix = compact.match(/^(\d{1,5})\.hk$/i);
  if (hkSuffix) return { market: "hk", code: "hk" + hkSuffix[1].padStart(5, "0") };
  const suffix = compact.match(/^(\d{6})\.(sh|sz|bj)$/i);
  if (suffix) return { market: "cn", code: suffix[2].toLowerCase() + suffix[1] };
  if (/^\d{5}$/.test(compact)) return { market: "hk", code: "hk" + compact };
  if (/^\d{6}$/.test(compact)) {
    const head = compact[0];
    const prefix = head === "6" || head === "9" ? "sh" : head === "0" || head === "2" || head === "3" ? "sz" : "bj";
    return { market: "cn", code: prefix + compact };
  }
  if (market === "us" && /^[A-Za-z][A-Za-z0-9.-]{0,6}$/.test(compact)) return { market: "us", code: "us" + compact.toUpperCase() };
  if (/^[A-Za-z]{1,4}\.[A-Za-z]{1,2}$/.test(compact)) return { market: "us", code: "us" + compact.toUpperCase() };
  if (/^[A-Za-z]{1,5}$/.test(compact)) return { market: "us", code: "us" + compact.toUpperCase() };
  return null;
}

const Detail_Head_Order = [...Detail_Head_List].sort((left, right) => right.length - left.length);

const Period_Alias_Order = Object.keys(Period_Alias_Map).sort((left, right) => right.length - left.length);

const Can_Peel_Suffix_Period = (remaining = "", alias = "") => {
  if (!remaining) return false;
  if (!/^[a-z]+$/i.test(alias)) return true;
  if (/[\u4e00-\u9fa5\d.]/.test(remaining)) return true;
  return alias.toLowerCase() === "ytd" && remaining.length >= 2;
};

const Split_Detail_Remainder = (rest = "") => {
  let cursor = String(rest || "").trim();
  if (!cursor) return [];

  const prefixList = [];
  const suffixList = [];
  let peeledMarket = false;
  let peeledPeriod = false;

  for (let pass = 0; pass < 3 && cursor; pass += 1) {
    const lowerCursor = cursor.toLowerCase();
    let changed = false;

    if (!peeledMarket) {
      const leadMarket = Market_Alias_Order.find((alias) => lowerCursor.startsWith(alias.toLowerCase()) && cursor.length > alias.length);
      if (leadMarket) {
        prefixList.push(cursor.slice(0, leadMarket.length));
        cursor = cursor.slice(leadMarket.length).trim();
        peeledMarket = true;
        changed = true;
      }
    }

    if (!peeledPeriod && cursor) {
      const lowerNow = cursor.toLowerCase();
      const leadPeriod = Period_Alias_Order.find((alias) => lowerNow.startsWith(alias.toLowerCase()) && cursor.length > alias.length);
      if (leadPeriod) {
        prefixList.push(cursor.slice(0, leadPeriod.length));
        cursor = cursor.slice(leadPeriod.length).trim();
        peeledPeriod = true;
        changed = true;
      }
    }

    if (!peeledPeriod && cursor) {
      const lowerNow = cursor.toLowerCase();
      const tailPeriod = Period_Alias_Order.find(
        (alias) => lowerNow.endsWith(alias.toLowerCase()) && cursor.length > alias.length && Can_Peel_Suffix_Period(cursor.slice(0, -alias.length), alias)
      );
      if (tailPeriod) {
        suffixList.unshift(cursor.slice(-tailPeriod.length));
        cursor = cursor.slice(0, -tailPeriod.length).trim();
        peeledPeriod = true;
        changed = true;
      }
    }

    if (!peeledMarket && cursor) {
      const lowerNow = cursor.toLowerCase();
      const tailMarket = Market_Alias_Order.find((alias) => lowerNow.endsWith(alias.toLowerCase()) && cursor.length > alias.length);
      if (tailMarket) {
        const beforeMarket = cursor.slice(0, -tailMarket.length);
        const mapped = Market_Alias_Map[tailMarket] ?? Market_Alias_Map[tailMarket.toLowerCase()];
        if (Normalize_Code(beforeMarket, { market: mapped }) || /[\u4e00-\u9fa5]/.test(beforeMarket)) {
          suffixList.unshift(cursor.slice(-tailMarket.length));
          cursor = beforeMarket.trim();
          peeledMarket = true;
          changed = true;
        }
      }
    }

    if (!changed) break;
  }

  return [...prefixList, ...(cursor ? [cursor] : []), ...suffixList];
};

const Split_Detail_Tokens = (body = "") => {
  const result = [];
  for (const token of Split_Tokens(body)) {
    const lowered = token.toLowerCase();
    const head = Detail_Head_Order.find((alias) => lowered.startsWith(alias.toLowerCase()) && token.length > alias.length);
    if (head) {
      result.push(head, ...Split_Detail_Remainder(token.slice(head.length)));
      continue;
    }
    const tailHead = Detail_Head_Order.find((alias) => lowered.endsWith(alias.toLowerCase()) && token.length > alias.length);
    if (tailHead && !Period_Alias_Map[token] && !Period_Alias_Map[lowered] && !Market_Alias_Map[token] && !Market_Alias_Map[lowered]) {
      result.push(...Split_Detail_Remainder(token.slice(0, -tailHead.length)), tailHead);
      continue;
    }
    if (Period_Alias_Map[token] || Period_Alias_Map[lowered] || Market_Alias_Map[token] || Market_Alias_Map[lowered] || Normalize_Code(token)) {
      result.push(token);
      continue;
    }
    const split = Split_Detail_Remainder(token);
    if (split.length > 1) {
      result.push(...split);
      continue;
    }
    result.push(token);
  }
  return result;
};

const Parse_Detail = (body = "", defaultMarket = "cn") => {
  const tokenList = Split_Detail_Tokens(body);
  let headIndex = -1;
  for (let index = 0; index < tokenList.length; index += 1) {
    const token = tokenList[index];
    if (Detail_Head_List.includes(token) || Detail_Head_List.includes(token.toLowerCase())) {
      headIndex = index;
      break;
    }
  }
  if (headIndex < 0) return null;

  const result = { kind: "detail", code: "", market: defaultMarket, period: "" };
  const candidateList = [];
  for (let index = 0; index < tokenList.length; index += 1) {
    if (index === headIndex) continue;
    const token = tokenList[index];
    const lowered = token.toLowerCase();
    const period = Period_Alias_Map[token] ?? Period_Alias_Map[lowered];
    if (period) {
      if (result.period) return null;
      result.period = period;
      continue;
    }
    const mapped = Market_Alias_Map[token] ?? Market_Alias_Map[lowered];
    if (mapped) {
      result.market = mapped;
      continue;
    }
    candidateList.push(token);
  }

  for (const token of candidateList) {
    const normalized = Normalize_Code(token, { market: result.market });
    if (!normalized) return null;
    if (result.code) return null;
    result.code = normalized.code;
    result.market = normalized.market;
  }

  if (!result.code) return null;
  return result;
};

const Tyche_Filler_Reg = /(?:请帮我|帮我|麻烦|能不能|可不可以|想要|想看|我想看|查一下|查看一下|看下|看一下|查查|搜一下|找一下|告诉我|请问|最近|近期|的走势|走势怎么样|走势如何|怎么样|如何|行不行|股票行情|股票|吗|呢|吧|呀|啊|的(?=\s|$))/g;

export function Strip_Tyche_Filler(rawText = "") {
  return String(rawText || "")
    .replace(/[？?！!。，,、~～]+/g, " ")
    .replace(Tyche_Filler_Reg, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function Parse_Detail_Candidate(body = "", defaultMarket = "cn") {
  const tokenList = Split_Detail_Tokens(body);
  let headIndex = -1;
  for (let index = 0; index < tokenList.length; index += 1) {
    const token = tokenList[index];
    if (Detail_Head_List.includes(token) || Detail_Head_List.includes(token.toLowerCase())) {
      headIndex = index;
      break;
    }
  }

  let market = defaultMarket;
  let period = "";
  const extraList = [];
  for (let index = 0; index < tokenList.length; index += 1) {
    if (index === headIndex) continue;
    const token = tokenList[index];
    const lowered = token.toLowerCase();
    const mappedPeriod = Period_Alias_Map[token] ?? Period_Alias_Map[lowered];
    if (mappedPeriod && !period) {
      period = mappedPeriod;
      continue;
    }
    const mappedMarket = Market_Alias_Map[token] ?? Market_Alias_Map[lowered];
    if (mappedMarket) {
      market = mappedMarket;
      continue;
    }
    extraList.push(token);
  }

  if (extraList.length !== 1) return null;
  const nameToken = extraList[0];
  if (!nameToken || (headIndex < 0 && !/[\u4e00-\u9fa5]{2,}/.test(nameToken))) return null;
  return { kind: "detail_name", nameToken, market, period, explicitHead: headIndex >= 0 };
}

const Parse_Help = (body = "") => {
  const tokenList = Split_Tokens(body);
  if (tokenList.length !== 1) return null;
  const lowered = tokenList[0].toLowerCase();
  if (!Help_Head_List.some((alias) => alias === tokenList[0] || alias === lowered)) return null;
  return { kind: "help" };
};

export function Parse_Args(rawText = "", options = {}) {
  const { body, market: headMarket } = Resolve_Prefix(rawText);
  const defaultMarket = headMarket || options.market || "cn";
  const { sizeBy: defaultSizeBy = "amount", topN: defaultTopN = 0 } = options;
  if (!body) return { kind: "chart", market: defaultMarket, board: "", indexCode: "", universe: "", sizeBy: defaultSizeBy, topN: defaultTopN };

  const helpParsed = Parse_Help(body);
  if (helpParsed) return helpParsed;

  const pushParsed = Parse_Push(body, defaultMarket);
  if (pushParsed) return pushParsed;

  const detailParsed = Parse_Detail(body, defaultMarket);
  if (detailParsed) return detailParsed;

  const compactBody = body.replace(/\s+/g, "");
  if (/^(?:\d{5}|\d{6}|(?:sh|sz|bj|us|hk)[.:]?[A-Za-z0-9.]+)$/i.test(compactBody)) {
    const normalized = Normalize_Code(compactBody, { market: defaultMarket });
    if (normalized) return { kind: "detail", code: normalized.code, market: normalized.market, period: "" };
  }

  const verb = Match_Verb(body);
  if (verb) {
    const tokenList = Split_Watch_Tokens(verb.rest);
    if (verb.action !== "list" && tokenList.length > 0 && tokenList.every((token) => /^\d+$/.test(token)) && tokenList.some((token) => token.length >= 7)) return null;
    return { kind: "watch", action: verb.action, tokenList, market: defaultMarket };
  }

  const tokenList = Split_Chart_Tokens(body);
  const result = { kind: "chart", market: defaultMarket, board: "", indexCode: "", universe: "", sizeBy: defaultSizeBy, topN: defaultTopN };
  let matched = 0;

  for (const token of tokenList) {
    const lowered = token.toLowerCase();
    if (Universe_Alias_Map[token]) {
      result.universe = Universe_Alias_Map[token];
      result.market = "us";
      if (token === "纳指100" || token === "纳100") result.indexCode = "usNDX";
      matched += 1;
      continue;
    }
    if (Index_Alias_Map[token]) {
      result.indexCode = Index_Alias_Map[token];
      if (String(result.indexCode).startsWith("us")) result.market = "us";
      if (String(result.indexCode).startsWith("hk")) result.market = "hk";
      matched += 1;
      continue;
    }
    if (Board_Alias_Map[token] || Board_Alias_Map[lowered]) {
      result.board = Board_Alias_Map[token] ?? Board_Alias_Map[lowered];
      matched += 1;
      continue;
    }
    if (Size_Alias_Map[token]) {
      result.sizeBy = Size_Alias_Map[token];
      matched += 1;
      continue;
    }
    if (Market_Alias_Map[token] || Market_Alias_Map[lowered]) {
      result.market = Market_Alias_Map[token] ?? Market_Alias_Map[lowered];
      matched += 1;
      continue;
    }
    if (/^\d{1,4}$/.test(token)) {
      const value = Number(token);
      if (value >= 1 && value <= TopN_Max) {
        result.topN = value;
        matched += 1;
        continue;
      }
    }
    return null;
  }

  if (matched === 0) return null;
  if (result.market === "cn" && result.board === "us") result.market = "us";
  if (result.market === "cn" && result.board === "hk") result.market = "hk";
  return result;
}

export { Command_Prefix, Command_Alias_List, Tyche_Rule_List, Watch_Verb_Map, Push_Head_List, Push_Action_Map, Detail_Head_List, Help_Head_List, Period_Alias_Map, Board_Alias_Map, Size_Alias_Map, Universe_Alias_Map, Index_Alias_Map, Market_Alias_Map, Resolve_Prefix, isStockHashCommand };

export default { Parse_Args, Parse_Push, Parse_Detail, Normalize_Code, Tyche_Rule_List, Command_Prefix };
