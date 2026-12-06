
import { Unseal_List, Unseal_Text } from "../infra/Calypso.js";

const Sina_Headers = { Referer: Unseal_Text(["2H-uTHyqCtxe6", "5RTdMAnHNTaR_", "kZ6bT_gM5xICc"]) };
const Nasdaq_Headers = { Accept: "application/json", Referer: Unseal_Text(["-1zSBLiEIj6A", "dvFY_-KKiAve", "obCzYUBkuw"]) };
const Eastmoney_Headers = { ...Sina_Headers, Referer: Unseal_Text(["HrnmGXouz2qo", "mPX1hEmtMR7J", "XOIKooVqOP4d"]) };
const Html_Headers = { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" };
const Google_Trans_Base = Unseal_Text(["ZMMq9RTbVs2GxIQ8fx1ncJcyhBXbabqo0L6asRD", "MMnE_bV51hx0doxpj6UBbRLr0HPweAJqS-G-TcV", "to0OVjNuuQb4kZ6iiWD8TLRC_LGc23woSjuTeO"]);
const Mymemory_Trans_Base = Unseal_Text(["ac5QLwDdEgdFlqXLq7nz", "LYIyAxRHZ4BrPcSvjpgq", "V-9JdGcSB2nDMgLiJ6w"]);
const Em_Search_Base = Unseal_Text(["RuGW26TtqLCfDlZIxaTIzC6N53dSz", "1AP8WWispDeMiQyX0H8NzoEUCrSS0", "-dcNBXMcYXooT6YwEdMd3ZXRbnYQ"]);
const Nasdaq_News_Base = Unseal_Text(["D6iiy27rTdrfG4FkYsyIDJ9NZf", "IRyOqj2XGwYEChNLCs-o-g3MLg", "YmGb6uiT2Kz6c7CvNAROA6_E0A"]);
const Sa_Rss_Base = Unseal_Text(["bsnKgQZmOTJ3sbS-yLPD", "fV0Upt9mThftKBR_rMPG", "qqOfkXsLDG9YrDrbTg"]);
const Yahoo_Rss_Base = Unseal_Text(["c9SUeBHqfIjbJp0zzmV1bU1L", "S1IWedGuRAenbgbVJjGosrNx", "UUCpdUNWAf8ciF9st_GPXRM"]);

const News_Limit_Default = 5;
const News_Timeout_Ms = 15000;
const Translate_Timeout_Ms = 9000;
const Translate_Cache_TTL_S = 2592000;
const Translate_Memory_Limit = 2000;
const Duplicate_Threshold = 0.42;

const Sector_News_Limit_Default = 10;
const Sector_News_Sector_Max_Default = 4;
const Sector_News_Cache_TTL_S = 300;
const Sector_News_Page_Size = 20;
const Sector_News_Max_Age_Ms = 7 * 86400000;
const Other_Sector_Name = "其他";
const Sector_News_Noise_Map = {
  cn: /资金流向日报|融资净买入|融资净卖出|融资余额|两融|龙虎榜|大宗交易|ETF|港股|美股/,
  hk: /资金流向日报|融资净买入|融资净卖出|融资余额|两融|龙虎榜|大宗交易|ETF|沪指|深成指|创业板指|A股/,
  us: /ETF|ETFs|SPDR|Fund|Outlook|Dividend|Bullish|Bearish|Stock:|Estimates|Ratings|Analyst/
};
const Sector_News_Us_Reject_Pattern = /SPDR|State Street|iShares|What .* Sold:|Adds .* on /;
const Sector_News_Reject_Map = {
  cn: /韩股|日股|日经|欧股|亚太股市|美股|港股|台湾加权/,
  hk: /沪指|深成指|创业板指|北交所/
};

const Us_Sector_Etf_Map = {
  Technology: { etf: "XLK", label: "科技" },
  "Information Technology": { etf: "XLK", label: "科技" },
  Finance: { etf: "XLF", label: "金融" },
  Financials: { etf: "XLF", label: "金融" },
  "Health Care": { etf: "XLV", label: "医疗保健" },
  "Consumer Discretionary": { etf: "XLY", label: "可选消费" },
  Industrials: { etf: "XLI", label: "工业" },
  Energy: { etf: "XLE", label: "能源" },
  Telecommunications: { etf: "XLC", label: "通信" },
  "Consumer Staples": { etf: "XLP", label: "必选消费" },
  Utilities: { etf: "XLU", label: "公用事业" },
  "Basic Materials": { etf: "XLB", label: "基础材料" },
  "Real Estate": { etf: "XLRE", label: "房地产" }
};

const Hk_Sector_Alias_Map = {
  食物饮品: "食品饮料",
  工用运输: "交通运输",
  旅游及消闲设施: "旅游",
  资讯科技器材: "科技",
  药品及生物科技: "生物医药",
  其他金融: "金融",
  一般金属及矿石: "有色金属",
  农业产品: "农业"
};

const Month_Name_List = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const Company_Suffix_Pattern = /[,\s]+(Inc\.?|Incorporated|Corp\.?|Corporation|Company|Co\.?|Ltd\.?|Limited|plc|LLC|AG|S\.A\.|N\.V\.)$/i;

export function Short_Name_Of(rawName = "") {
  const text = String(rawName ?? "").trim();
  if (!text) return "";
  return text.replace(Company_Suffix_Pattern, "").trim() || text;
}

export function News_Date_Text(raw) {
  const text = String(raw ?? "");
  const cnMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (cnMatch) return cnMatch[2] + "-" + cnMatch[3];
  const usMatch = /([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/.exec(text);
  if (usMatch) {
    const monthIndex = Month_Name_List.indexOf(usMatch[1]) + 1;
    if (monthIndex > 0) return String(monthIndex).padStart(2, "0") + "-" + String(usMatch[2]).padStart(2, "0");
  }
  return "";
}

export function Rss_Date_Text(raw) {
  const stamp = Date.parse(String(raw ?? ""));
  if (!Number.isFinite(stamp)) return "";
  const parts = new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", timeZone: "Asia/Shanghai" }).formatToParts(new Date(stamp));
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  return month && day ? month + "-" + day : "";
}

export function Decode_Entity(text) {
  return String(text ?? "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function Rss_Item_List(body) {
  const itemList = [];
  const blockList = String(body ?? "").match(/<item>[\s\S]*?<\/item>/g) ?? [];
  for (const block of blockList) {
    const title = /<title>([\s\S]*?)<\/title>/.exec(block)?.[1] ?? "";
    const pubDate = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block)?.[1] ?? "";
    const clean = Decode_Entity(title);
    if (!clean) continue;
    itemList.push({ title: clean, stamp: Date.parse(pubDate) || 0, dateText: Rss_Date_Text(pubDate) });
  }
  return itemList;
}

const Gram_Set = (text, size) => {
  const set = new Set();
  for (let index = 0; index + size <= text.length; index += 1) set.add(text.slice(index, index + size));
  return set;
};

export function Gram_Similarity(textA, textB) {
  const setA = Gram_Set(textA, 2);
  const setB = Gram_Set(textB, 2);
  if (setA.size === 0 || setB.size === 0) return 0;
  let hit = 0;
  for (const gram of setA) if (setB.has(gram)) hit += 1;
  return hit / Math.min(setA.size, setB.size);
}

const Request_Text = async (feed, url, options = {}) => {
  const { method = "GET", headers = {}, body = null, timeoutMs = News_Timeout_Ms } = options;
  const init = { method, headers, buffer: false, timeout: Math.max(1000, Number(timeoutMs) || News_Timeout_Ms) };
  if (body != null) init.body = body;
  try {
    const result = await feed.Request(url, headers, init);
    if (!result?.ok) return { ok: false, status: result?.status ?? 0, text: "" };
    return { ok: true, status: result.status ?? 0, text: String(result.body ?? "") };
  } catch {
    return { ok: false, status: 0, text: "" };
  }
};

const Abbreviation_Map = [
  [/\bEPS\b/g, "earnings per share"],
  [/\bY\/Y\b/g, "year over year"],
  [/\bQoQ\b/g, "quarter over quarter"],
  [/\bQ([1-4])\b/g, "the Q$1 quarter"],
  [/\bCEO\b/g, "chief executive"],
  [/\bCFO\b/g, "chief financial officer"],
  [/\bFed\b/g, "Federal Reserve"],
  [/\bvs\.?\b/g, "versus"],
  [/\bS&P 500\b/g, "S&P 500 index"]
];

export function Expand_Abbreviation(text) {
  let result = String(text ?? "");
  for (const [pattern, replacement] of Abbreviation_Map) result = result.replace(pattern, replacement);
  return result;
}

const Translate_Memory = new Map();

const Remember_Translate = (key, value) => {
  if (Translate_Memory.has(key)) Translate_Memory.delete(key);
  Translate_Memory.set(key, value);
  while (Translate_Memory.size > Translate_Memory_Limit) Translate_Memory.delete(Translate_Memory.keys().next().value);
};

const Bing_Token = { host: "", key: "", token: "", ig: "", expireAt: 0 };
const Bing_Host_List = Unseal_List([
  ["Wv2xyvbKZ9", "7O5DyJa6Oc", "P4nM5POz"],
  ["X_hocuoQ1A", "BMktDbgLk-", "teKsfbyi1g"]
]);
const Bing_Page_Pattern = /params_AbusePreventionHelper\s*=\s*\[([^,\]]+),\s*"([^"]+)"(?:,\s*(\d+))?/;
const Bing_IG_Pattern = /IG:"([0-9A-F]+)"/;

const Bing_Ensure_Token = async (context) => {
  if (Bing_Token.key && Bing_Token.expireAt > Date.now() + 60000) return true;
  Bing_Token.key = "";
  for (const host of Bing_Host_List) {
    const result = await Request_Text(context.feed, host + "/translator", { headers: Html_Headers, timeoutMs: Math.min(context.timeoutMs, 8000) });
    if (!result.ok) continue;
    const abuse = Bing_Page_Pattern.exec(result.text);
    if (!abuse) continue;
    Bing_Token.host = host;
    Bing_Token.key = abuse[1].trim();
    Bing_Token.token = abuse[2];
    Bing_Token.expireAt = Number(abuse[3]) || Date.now() + 3600000;
    Bing_Token.ig = Bing_IG_Pattern.exec(result.text)?.[1] ?? "";
    return true;
  }
  return false;
};

const Bing_Translate = async (context, text) => {
  if (!(await Bing_Ensure_Token(context))) return "";
  const form = new URLSearchParams({ fromLang: "en", text, token: Bing_Token.token, key: Bing_Token.key, to: "zh-Hans" }).toString();
  const url = Bing_Token.host + "/ttranslatev3?isVertical=1&&IG=" + Bing_Token.ig + "&IID=translator.5028";
  const result = await Request_Text(context.feed, url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: Bing_Token.host + "/translator", "Accept-Language": "zh-CN,zh;q=0.9" },
    body: form,
    timeoutMs: context.timeoutMs
  });
  if (!result.ok) {
    Bing_Token.key = "";
    return "";
  }
  try {
    const payload = JSON.parse(result.text);
    return String(payload?.[0]?.translations?.[0]?.text ?? "").trim();
  } catch {
    Bing_Token.key = "";
    return "";
  }
};

const Google_Translate = async (context, text) => {
  const url = Google_Trans_Base + encodeURIComponent(text.slice(0, 1500));
  const result = await Request_Text(context.feed, url, { timeoutMs: context.timeoutMs });
  if (!result.ok) return "";
  try {
    const payload = JSON.parse(result.text);
    const partList = Array.isArray(payload?.[0]) ? payload[0] : [];
    return partList.map((part) => String(part?.[0] ?? "")).join("").trim();
  } catch {
    return "";
  }
};

const Mymemory_Translate = async (context, text) => {
  const url = Mymemory_Trans_Base + encodeURIComponent(text.slice(0, 480)) + "&langpair=en%7Czh-CN";
  const result = await Request_Text(context.feed, url, { headers: Sina_Headers, timeoutMs: context.timeoutMs });
  if (!result.ok) return "";
  try {
    const payload = JSON.parse(result.text);
    const value = String(payload?.responseData?.translatedText ?? "").trim();
    if (!value || /MYMEMORY WARNING|QUOTA|INVALID|PLEASE SELECT/i.test(value)) return "";
    return value;
  } catch {
    return "";
  }
};

const Provider_List = [
  { id: "bing", run: Bing_Translate, cooldownMs: 600000 },
  { id: "google", run: Google_Translate, cooldownMs: 600000 },
  { id: "mymemory", run: Mymemory_Translate, cooldownMs: 300000 }
];

const Provider_State = new Map();

const Provider_Ready = (providerId) => {
  const state = Provider_State.get(providerId);
  return !state || state.skipUntil <= Date.now();
};

const Mark_Provider_Failed = (providerId, cooldownMs) => {
  const state = Provider_State.get(providerId) ?? { failCount: 0, skipUntil: 0 };
  Provider_State.set(providerId, { failCount: state.failCount + 1, skipUntil: Date.now() + cooldownMs });
};

const Mark_Provider_Healthy = (providerId) => Provider_State.set(providerId, { failCount: 0, skipUntil: 0 });

export async function Translate_To_Cn(context, text) {
  const source = String(text ?? "").trim();
  if (!source) return "";
  const memoryValue = Translate_Memory.get(source);
  if (typeof memoryValue === "string") return memoryValue;

  const cacheKey = "News:Translate:" + source;
  if (context?.cache && typeof context.cache.Read === "function") {
    const cached = await context.cache.Read(cacheKey).catch(() => null);
    if (cached?.hit && typeof cached.value === "string" && cached.value) {
      Remember_Translate(source, cached.value);
      return cached.value;
    }
  }

  const prepared = Expand_Abbreviation(source);
  let translated = "";
  for (const provider of Provider_List) {
    if (!Provider_Ready(provider.id)) continue;
    try {
      translated = await provider.run(context, prepared);
    } catch {
      translated = "";
    }
    if (translated) {
      Mark_Provider_Healthy(provider.id);
      break;
    }
    Mark_Provider_Failed(provider.id, provider.cooldownMs);
  }

  if (!translated) return "";
  Remember_Translate(source, translated);
  if (context?.cache && typeof context.cache.Write === "function") await context.cache.Write(cacheKey, translated, Translate_Cache_TTL_S).catch(() => null);
  return translated;
}

export async function Fetch_News_Cn(context, symbol, name, limit = News_Limit_Default) {
  const keyword = String(name || symbol || "")
    .replace(/^(sh|sz|bj)/i, "")
    .replace(/\s+/g, "")
    .trim();
  if (!keyword) return [];
  const param = {
    uid: "",
    keyword,
    type: ["cmsArticleWebOld"],
    client: "web",
    clientType: "web",
    clientVersion: "curr",
    param: { cmsArticleWebOld: { searchScope: "title", sort: "time", pageIndex: 1, pageSize: 20 } }
  };
  const url = Em_Search_Base + encodeURIComponent(JSON.stringify(param));
  const result = await Request_Text(context.feed, url, { headers: Eastmoney_Headers, timeoutMs: context.timeoutMs });
  if (!result.ok) return [];
  let payload = null;
  try {
    payload = JSON.parse(result.text.replace(/^[^(]*\(/, "").replace(/\)\s*;?\s*$/, ""));
  } catch {
    return [];
  }
  const rawList = payload?.result?.cmsArticleWebOld ?? [];
  const keptList = [];
  const newsList = [];
  for (const item of rawList) {
    const title = String(item.title ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!title) continue;
    const fingerprint = title.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, "");
    if (keptList.some((kept) => Gram_Similarity(kept, fingerprint) >= Duplicate_Threshold)) continue;
    keptList.push(fingerprint);
    newsList.push({ dateText: News_Date_Text(item.date), title, source: String(item.mediaName ?? "").trim() });
    if (newsList.length >= limit) break;
  }
  return newsList;
}

export async function Fetch_News_Us(context, code, name, limit = News_Limit_Default) {
  const bare = String(code ?? "").split(".")[0].toUpperCase();
  if (!bare) return [];
  const lower = bare.toLowerCase();
  const keywordList = [lower, String(name ?? "").toLowerCase().split(/\s+/)[0]].filter(Boolean);
  const rawList = [];

  const Related_Of = (title) => {
    const haystack = String(title ?? "").toLowerCase();
    return keywordList.some((word) => word && haystack.includes(word));
  };

  const nasdaqUrl = Nasdaq_News_Base + lower + "%7Cstocks&offset=0&limit=8&fallback=true";
  const nasdaqResult = await Request_Text(context.feed, nasdaqUrl, { headers: Nasdaq_Headers, timeoutMs: context.timeoutMs });
  if (nasdaqResult.ok) {
    let payload = null;
    try {
      payload = JSON.parse(nasdaqResult.text);
    } catch {
      payload = null;
    }
    for (const item of payload?.data?.rows ?? []) {
      const title = String(item.title ?? "").replace(/\s+/g, " ").trim();
      if (!title) continue;
      const symbolText = String(item.primarysymbol ?? "").toLowerCase();
      if (symbolText !== lower && !Related_Of(title)) continue;
      rawList.push({ title, dateText: News_Date_Text(item.created), stamp: Date.parse(item.created) || 0, source: "Nasdaq" });
    }
  }

  const saResult = await Request_Text(context.feed, Sa_Rss_Base + bare + ".xml", { headers: Sina_Headers, timeoutMs: context.timeoutMs });
  if (saResult.ok) {
    for (const item of Rss_Item_List(saResult.text).slice(0, 12)) {
      if (!Related_Of(item.title)) continue;
      rawList.push({ ...item, source: "Seeking Alpha" });
    }
  }

  const yahooResult = await Request_Text(context.feed, Yahoo_Rss_Base + bare + "&region=US&lang=en-US", { headers: Sina_Headers, timeoutMs: context.timeoutMs });
  if (yahooResult.ok) {
    for (const item of Rss_Item_List(yahooResult.text)) {
      if (!Related_Of(item.title)) continue;
      rawList.push({ ...item, source: "Yahoo Finance" });
    }
  }

  const bucketList = [];
  for (const source of ["Nasdaq", "Seeking Alpha", "Yahoo Finance"]) {
    const itemList = rawList.filter((item) => item.source === source).sort((left, right) => right.stamp - left.stamp);
    if (itemList.length > 0) bucketList.push(itemList);
  }
  const interleavedList = [];
  for (let index = 0; bucketList.some((bucket) => index < bucket.length); index += 1) {
    for (const bucket of bucketList) if (index < bucket.length) interleavedList.push(bucket[index]);
  }

  const keptList = [];
  const pickedList = [];
  for (const item of interleavedList) {
    const fingerprint = item.title.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
    if (keptList.some((kept) => Gram_Similarity(kept, fingerprint) >= Duplicate_Threshold)) continue;
    keptList.push(fingerprint);
    pickedList.push(item);
    if (pickedList.length >= limit) break;
  }
  if (pickedList.length === 0) return [];

  const zhList = await Promise.all(pickedList.map((item) => Translate_To_Cn(context, item.title).catch(() => "")));
  return pickedList.map((item, index) => {
    const titleZh = zhList[index];
    return { dateText: item.dateText, title: titleZh || item.title, originalTitle: titleZh ? item.title : "", source: item.source };
  });
}

const Interleave_Lists = (bucketList) => {
  const mergedList = [];
  const maxLength = bucketList.reduce((max, bucket) => Math.max(max, bucket.length), 0);
  for (let index = 0; index < maxLength; index += 1) for (const bucket of bucketList) if (index < bucket.length) mergedList.push(bucket[index]);
  return mergedList;
};

const Pick_Sector_Item_List = (candidateList, limit, noisePattern) => {
  const keptList = [];
  const pickedList = [];
  const Accept_Of = (item) => {
    const fingerprint = String(item.title ?? "").replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, "");
    if (!fingerprint) return false;
    if (keptList.some((kept) => Gram_Similarity(kept, fingerprint) >= Duplicate_Threshold)) return false;
    keptList.push(fingerprint);
    pickedList.push(item);
    return true;
  };
  for (const item of candidateList) {
    if (pickedList.length >= limit) break;
    if (noisePattern && noisePattern.test(String(item.title ?? ""))) continue;
    Accept_Of(item);
  }
  for (const item of candidateList) {
    if (pickedList.length >= limit) break;
    if (!noisePattern || !noisePattern.test(String(item.title ?? ""))) continue;
    Accept_Of(item);
  }
  return pickedList;
};

const Fetch_Sector_Item_List = async (context, keyword, rejectPattern = null) => {
  const param = {
    uid: "",
    keyword,
    type: ["cmsArticleWebOld"],
    client: "web",
    clientType: "web",
    clientVersion: "curr",
    param: { cmsArticleWebOld: { searchScope: "title", sort: "time", pageIndex: 1, pageSize: Sector_News_Page_Size } }
  };
  const url = Em_Search_Base + encodeURIComponent(JSON.stringify(param));
  const result = await Request_Text(context.feed, url, { headers: Eastmoney_Headers, timeoutMs: context.timeoutMs });
  if (!result.ok) return [];
  let payload = null;
  try {
    payload = JSON.parse(result.text.replace(/^[^(]*\(/, "").replace(/\)\s*;?\s*$/, ""));
  } catch {
    return [];
  }
  const itemList = [];
  const stampLimit = Date.now() - Sector_News_Max_Age_Ms;
  const core = keyword.length >= 3 ? keyword.slice(0, 2) : keyword;
  for (const item of payload?.result?.cmsArticleWebOld ?? []) {
    const title = String(item.title ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!title || (!title.includes(keyword) && !title.includes(core))) continue;
    if (rejectPattern && rejectPattern.test(title)) continue;
    const stamp = Date.parse(String(item.date ?? "").replace(" ", "T"));
    if (Number.isFinite(stamp) && stamp < stampLimit) continue;
    itemList.push({ title, dateText: News_Date_Text(item.date), source: String(item.mediaName ?? "").trim() });
  }
  return itemList;
};

const Collect_Sector_Item_List = async (context, marketId, nameList) => {
  const rejectPattern = Sector_News_Reject_Map[marketId] ?? null;
  const bucketList = await Promise.all(
    nameList.map(async (name) => {
      let itemList = await Fetch_Sector_Item_List(context, name, rejectPattern).catch(() => []);
      const alias = marketId === "hk" ? Hk_Sector_Alias_Map[name] ?? "" : "";
      if (itemList.length < 2 && alias && alias !== name) {
        const aliasList = await Fetch_Sector_Item_List(context, alias, rejectPattern).catch(() => []);
        if (aliasList.length > 0) itemList = itemList.concat(aliasList);
      }
      return itemList.map((item) => ({ ...item, sector: name }));
    })
  );
  return Interleave_Lists(bucketList);
};

const Collect_Us_Sector_Item_List = async (context, nameList) => {
  const bucketList = await Promise.all(
    nameList.map(async (name) => {
      const record = Us_Sector_Etf_Map[name];
      const etf = record?.etf ?? "";
      if (!etf) return [];
      const url = Yahoo_Rss_Base + etf + "&region=US&lang=en-US";
      const result = await Request_Text(context.feed, url, { headers: Sina_Headers, timeoutMs: context.timeoutMs });
      if (!result.ok) return [];
      return Rss_Item_List(result.text)
        .slice(0, 15)
        .filter((item) => !Sector_News_Us_Reject_Pattern.test(item.title))
        .map((item) => ({ sector: record.label, title: item.title, dateText: item.dateText, source: "Yahoo Finance" }));
    })
  );
  return Interleave_Lists(bucketList);
};

export async function Fetch_Sector_News(feed, options = {}) {
  if (typeof feed?.Request !== "function") return [];
  const {
    marketId = "cn",
    sectorNameList = [],
    limit = Sector_News_Limit_Default,
    sectorMax = Sector_News_Sector_Max_Default,
    cache = null,
    timeoutMs = News_Timeout_Ms
  } = options;
  const nameList = (Array.isArray(sectorNameList) ? sectorNameList : [])
    .map((name) => String(name ?? "").trim())
    .filter((name) => name && name !== Other_Sector_Name)
    .slice(0, Math.max(1, Number(sectorMax) || Sector_News_Sector_Max_Default));
  if (nameList.length === 0) return [];
  const context = { feed, cache, timeoutMs: Math.max(1000, Number(timeoutMs) || News_Timeout_Ms) };
  const cacheKey = "Sector-News:" + [marketId, nameList.join("|"), limit].join(":");
  if (cache && typeof cache.Read === "function") {
    const cached = await cache.Read(cacheKey).catch(() => null);
    if (cached?.hit && Array.isArray(cached.value)) return cached.value;
  }
  const noisePattern = Sector_News_Noise_Map[marketId] ?? Sector_News_Noise_Map.cn;
  let newsList = [];
  try {
    if (marketId === "us") {
      const pickedList = Pick_Sector_Item_List(await Collect_Us_Sector_Item_List(context, nameList), limit, noisePattern);
      const zhList = await Promise.all(pickedList.map((item) => Translate_To_Cn(context, item.title).catch(() => "")));
      newsList = pickedList.map((item, index) => {
        const titleZh = String(zhList[index] ?? "").trim();
        return { sector: item.sector, dateText: item.dateText, title: titleZh || item.title, originalTitle: titleZh ? item.title : "", source: item.source };
      });
    } else {
      const pickedList = Pick_Sector_Item_List(await Collect_Sector_Item_List(context, marketId, nameList), limit, noisePattern);
      newsList = pickedList.map((item) => ({ sector: item.sector, dateText: item.dateText, title: item.title, source: item.source }));
    }
  } catch {
    return [];
  }
  if (cache && typeof cache.Write === "function") await cache.Write(cacheKey, newsList, Sector_News_Cache_TTL_S).catch(() => null);
  return newsList;
}

export async function Fetch_News_List(feed, options = {}) {
  if (typeof feed?.Request !== "function") return [];
  const {
    marketId = "cn",
    symbol = "",
    code = "",
    name = "",
    limit = News_Limit_Default,
    cache = null,
    timeoutMs = News_Timeout_Ms
  } = options;
  const context = { feed, cache, timeoutMs: Math.max(1000, Number(timeoutMs) || News_Timeout_Ms) };
  try {
    if (marketId === "us") return await Fetch_News_Us(context, code || symbol, name, limit);
    return await Fetch_News_Cn(context, symbol, name, limit);
  } catch {
    return [];
  }
}

export function Reset_Translate_State() {
  Translate_Memory.clear();
  Provider_State.clear();
  Bing_Token.host = "";
  Bing_Token.key = "";
  Bing_Token.token = "";
  Bing_Token.ig = "";
  Bing_Token.expireAt = 0;
}

export { Translate_Timeout_Ms, News_Limit_Default, Duplicate_Threshold, Sector_News_Limit_Default };

export default {
  Fetch_News_List,
  Fetch_Sector_News,
  Fetch_News_Cn,
  Fetch_News_Us,
  Translate_To_Cn,
  Short_Name_Of,
  News_Date_Text,
  Rss_Date_Text,
  Rss_Item_List,
  Decode_Entity,
  Gram_Similarity,
  Expand_Abbreviation,
  Reset_Translate_State
};
