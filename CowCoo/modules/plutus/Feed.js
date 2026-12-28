import { Unseal_Text } from "../infra/Calypso.js";
import { Classify_Risk } from "../argus/Risk.js";
import { Argus_Current } from "../argus/Argus.js";

const Binance_Url = Unseal_Text(["C6xaiKcrINCvW7QyhzpO","MrySZhYS1iEjyjekw5of","-6Mjfgz9S9cIcw47ha8"]);
const Okx_Url = Unseal_Text(["F7BL_phNz100gs4tt4kB5gVlfp","HCMTvpuopktgyQMXXtR6P7U_CN","CwQnNmCPmodGThMaDkP7INrp"]);
const CoinGecko_Url = Unseal_Text(["JYLhKq46ID4NEOJcW8VKsORH4_5sDNFwdHjpS_PY4NG6U7bRyd4VJgdY6Q0w","e1tnAn64QRZqSd3TpLFr-BGSpr2dhg0naHVfa9K5w4VVwVMYRpCThdmXXqMU","i1uJk2dF-el_nUazGHJubNm5757-ruRCQrBaQ2tgd5gdhT65HD2lZ8eVc-0"]);
const CoinCap_Url = Unseal_Text(["KY5VAWkOB7qBZiV9UmzH","cJ8kY2_XI3lbM_47bfyv","JhCh4EvrkcNqcHfARIA"]);
const CryptoCompare_Url = Unseal_Text(["NZLr37FLfzMZ39yQBDf3XpIgdx7qFGVRw","IG-Erwz5O6tgjDQL2uHBrcZJyje7plGDS","4B3s1KBgBu6NBiQpBjQAAR8MyUqu77_lQ"]);
const Bitfinex_Url = Unseal_Text(["Q-SqMbkasCAFFn01s5g6zXu3","vob755NZMOCghkWv6clg03fN","bHpbIDVHnJVWxWlV998R_Lw"]);
const Kraken_Url = Unseal_Text(["R-AYUu5ln2gZenweFq","DNucZKlTmpzIj0nfZr","Gh3gjG5_mz8x_zXDzQ"]);
const Htx_Url = Unseal_Text(["U_RYgvg8lxvU1diQo","Nedst4ohZKpM1UPWq","v0UdzE2gnWEb57UjQ"]);
const Binance_Vision_Url = Unseal_Text(["YcY29mYIjlMhUuECPo2K9wXz","ZtGqXKdfo5UYzmuA1Pg08kZV","jubbZ1myBmyyZHwX3ugZ-Q"]);
const Bybit_Url = Unseal_Text(["ZcKGnOV-qJOrZbmjbU06iU_Jr","6qxm3aGp8CLibqc4fOAYZinO7","o0qeD3pPMyOW_V5A5cxFgAfA"]);
const Gate_Url = Unseal_Text(["ZsFm6RO2qBqtO6NfiyAM","JEluDR6nzzuepU9121Me","YNhE9Mky3PDQpMagVg"]);
const Kucoin_Url = Unseal_Text(["Z8Bl6hCiO11xutCqQ7zy_l","bACdUvOJQ0ceaaK1hanKdl","W0pjfZtsJNzQIVak23SLhg"]);
const Mexc_Url = Unseal_Text(["aM_AKosjoG5kywR-c67","8tjdj2Sn8UW-_eIM5Hb","ruavsHrNh005esVQQ"]);
const Bitget_Url = Unseal_Text(["ac4APVDtjxVRcg5D61xMX3B","gzHYQBdu_juAklDmrRc9DzI","Z_BW-LUbrX_NPzjiP2iqQ6"]);
const Binance_Kline_Url = Unseal_Text(["x2DNtgJ1PLNBSurL_N", "hUn5y-cFM2BNb55xSw", "foHcZGjEDrMMH3Gd"]);
const Binance_Vision_Kline_Url = Unseal_Text(["yG9zh8mgQT-gkhSVoG-Y7", "e3CdUM3svArNfnB8OA0ve", "3Z2V2kTTQwoKQgYJfM8Dw"]);
const Okx_Kline_Url = Unseal_Text(["Xfosq7UyaAxk6L3pC_eA", "fcXSi1C8AFkDA-144_yt", "qRLtpxb3vgABT7McOw"]);
const CryptoCompare_Kline_Url = Unseal_Text(["Xfqt7RRJ5URiPju_YVc9HTRp", "nm5fL16BkT0o07rVTfBbowdS", "XFNKWbuudCdN5BsJki0r4Tw"]);
const Bybit_Kline_Url = Unseal_Text(["b8hU4DO2v8uACiotqw","3HGISLBPKFsAoYm7up","8CVpJP8sIYhGMNP6"]);
const Gate_Kline_Url = Unseal_Text(["cNdPnJz8Nxeo70cgFsa2jx","IbNnmdlWf3hb9Pl4dUCFAR","YnljDeCsR9fNg-wxGyt-"]);
const Kucoin_Kline_Url = Unseal_Text(["cdY8a_tISPJNcn4R7UTFi","WQBEwD905nNPg74QURtB0","DLXta4z1nlEFKKDhlTNw"]);
const Bitget_Kline_Url = Unseal_Text(["ctXTBZP3ljzvxiBtrI3thKN","Lauvz2kKSobwRj1q4SYYCXw","v75G914UrsVn8hnjKIDtWj"]);
const Kline_Source_Spec_List = [
  { id: "binance_vision_kline", label: "Binance Vision 1h K线", url: Binance_Vision_Kline_Url, kind: "binance" },
  { id: "binance_kline", label: "Binance 1h K线", url: Binance_Kline_Url, kind: "binance" },
  { id: "okx_kline", label: "OKX 1h K线", url: Okx_Kline_Url, kind: "okx" },
  { id: "cryptocompare_kline", label: "CryptoCompare 1h K线", url: CryptoCompare_Kline_Url, kind: "cryptocompare" },
  { id: "bybit_kline", label: "Bybit 1h K线", url: Bybit_Kline_Url, kind: "bybit" },
  { id: "gate_kline", label: "Gate.io 1h K线", url: Gate_Kline_Url, kind: "gate" },
  { id: "kucoin_kline", label: "KuCoin 1h K线", url: Kucoin_Kline_Url, kind: "kucoin" },
  { id: "bitget_kline", label: "Bitget 1h K线", url: Bitget_Kline_Url, kind: "bitget" }
];

const Source_Spec_List = [
  { id: "binance", label: "Binance", url: Binance_Url, region: "intl", kind: "binance" },
  { id: "okx", label: "OKX", url: Okx_Url, region: "intl", kind: "okx" },
  { id: "coingecko", label: "CoinGecko", url: CoinGecko_Url, region: "intl", kind: "coingecko" },
  { id: "coincap", label: "CoinCap", url: CoinCap_Url, region: "intl", kind: "coincap" },
  { id: "cryptocompare", label: "CryptoCompare", url: CryptoCompare_Url, region: "intl", kind: "cryptocompare" },
  { id: "bitfinex", label: "Bitfinex", url: Bitfinex_Url, region: "intl", kind: "bitfinex" },
  { id: "kraken", label: "Kraken", url: Kraken_Url, region: "intl", kind: "kraken" },
  { id: "htx", label: "HTX", url: Htx_Url, region: "cn", kind: "htx" },
  { id: "binance_vision", label: "Binance Vision", url: Binance_Vision_Url, region: "intl", kind: "binance" },
  { id: "bybit", label: "Bybit", url: Bybit_Url, region: "intl", kind: "bybit" },
  { id: "gate", label: "Gate.io", url: Gate_Url, region: "intl", kind: "gate" },
  { id: "kucoin", label: "KuCoin", url: Kucoin_Url, region: "intl", kind: "kucoin" },
  { id: "mexc", label: "MEXC", url: Mexc_Url, region: "intl", kind: "mexc" },
  { id: "bitget", label: "Bitget", url: Bitget_Url, region: "intl", kind: "bitget" }
];

const Source_Spec_Map = Object.fromEntries(Source_Spec_List.map((spec) => [spec.id, spec]));
const Default_Source_List = Source_Spec_List.map((spec) => spec.id);
const Default_Timeout_Ms = 8000;
const Default_Max_Body_Bytes = 4 * 1024 * 1024;
const Waf_Signature_Profile = { signatureLimit: 30000, emptyShell: false };
const Detect_Waf = (status, text = "", headers = {}) => {
  const verdict = Classify_Risk(status, text, headers, Waf_Signature_Profile);
  if (!verdict.blocked) return { blocked: false, reason: "" };
  const code = Number(status) || 0;
  if (code === 403 || code === 429) return { blocked: true, reason: `http_${code}` };
  if (code === 503) return { blocked: true, reason: "waf_503" };
  return { blocked: true, reason: verdict.outcome === "throttled" ? "rate_limited" : "challenge" };
};
const Quote_Name_Map = {
  BTC: "比特币",
  ETH: "以太坊",
  USDT: "泰达币",
  BNB: "币安币",
  SOL: "索拉纳",
  XRP: "瑞波币",
  USDC: "美元硬币",
  ADA: "艾达币",
  DOGE: "狗狗币",
  TRX: "波场",
  TON: "电报币",
  AVAX: "雪崩",
  LINK: "链环",
  DOT: "波卡",
  BCH: "比特现金",
  LTC: "莱特币",
  SHIB: "柴犬币",
  UNI: "优尼斯瓦普",
  XLM: "恒星币",
  ATOM: "宇宙币",
  ETC: "以太经典",
  FIL: "文件币",
  APT: "阿普托斯",
  ARB: "阿比特龙",
  OP: "乐观",
  NEAR: "近协议",
  ICP: "互联网计算机",
  MATIC: "多边形",
  POL: "多边形生态",
  PEPE: "佩佩币"
};
const Stable_Set = new Set(["USDT", "USDC", "BUSD", "DAI", "TUSD", "FDUSD", "USDP", "USDE"]);
const Fiat_Quote_Set = new Set(["USDT", "USDC", "BUSD", "FDUSD", "TUSD", "USD", "USDP"]);

const Numeric = (value, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const Numeric_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

const Classify_Error = (result = {}) => {
  const error = result?.error ?? {};
  const code = String(error.code ?? result?.code ?? "");
  const message = String(error.message ?? result?.message ?? "");
  const status = Number(result?.status) || 0;
  if (/Timeout|timeout|超时/i.test(code) || /timeout|超时/i.test(message)) return "timeout";
  if (/Abort|abort/i.test(code)) return "aborted";
  if (/Size|TooLarge|maxBody/i.test(code)) return "size_limit";
  if (status === 403 || status === 429) return "waf";
  if (status >= 400) return "http_status";
  if (!code && !status) return "network_error";
  return "network_error";
};

const Decode_Body = (result) => {
  const raw = result?.body;
  if (Buffer.isBuffer(raw)) return raw.toString("utf8");
  return String(raw ?? "");
};

const Map_Symbol_Name = (symbol, name = "") => {
  const clean = String(name ?? "").trim();
  const key = String(symbol ?? "").toUpperCase();
  if (Quote_Name_Map[key] && (!clean || /^[a-z0-9 .-]+$/i.test(clean))) return Quote_Name_Map[key];
  return clean || Quote_Name_Map[key] || key;
};

const Finalize_Quotes = (rawList, src) => {
  const seen = new Map();
  for (const raw of rawList) {
    const symbol = String(raw?.symbol ?? "").toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    const price = Numeric_Or_Null(raw.price);
    if (price === null || price <= 0) continue;
    const pct = Numeric_Or_Null(raw.pct);
    const chg = Numeric_Or_Null(raw.chg) ?? (pct !== null ? (price * pct) / (100 + pct) : null);
    seen.set(symbol, {
      symbol,
      rank: 0,
      name: Map_Symbol_Name(symbol, raw.name),
      price,
      pct: pct ?? 0,
      chg: chg ?? 0,
      open: Numeric_Or_Null(raw.open),
      high: Numeric_Or_Null(raw.high),
      low: Numeric_Or_Null(raw.low),
      volume: Numeric_Or_Null(raw.volume),
      amount: Numeric_Or_Null(raw.amount),
      marketCap: Numeric_Or_Null(raw.marketCap),
      circulating: Numeric_Or_Null(raw.circulating),
      ts: Numeric(raw.ts) || Date.now(),
      src: raw.src || src
    });
  }
  const list = [...seen.values()];
  list.sort((left, right) => {
    const lCap = left.marketCap ?? -1;
    const rCap = right.marketCap ?? -1;
    if (rCap !== lCap) return rCap - lCap;
    const lAmt = left.amount ?? -1;
    const rAmt = right.amount ?? -1;
    return rAmt - lAmt;
  });
  list.forEach((row, index) => {
    row.rank = index + 1;
  });
  return list;
};

const Parse_Binance = (payload) => {
  const list = Array.isArray(payload) ? payload : [];
  const rawList = [];
  for (const item of list) {
    const pair = String(item?.symbol ?? "").toUpperCase();
    if (!pair.endsWith("USDT")) continue;
    const base = pair.slice(0, -4);
    if (Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.lastPrice);
    if (price === null || price <= 0) continue;
    const quoteVolume = Numeric_Or_Null(item.quoteVolume) ?? 0;
    rawList.push({
      symbol: base,
      price,
      pct: Numeric_Or_Null(item.priceChangePercent),
      chg: Numeric_Or_Null(item.priceChange),
      open: Numeric_Or_Null(item.openPrice),
      high: Numeric_Or_Null(item.highPrice),
      low: Numeric_Or_Null(item.lowPrice),
      volume: Numeric_Or_Null(item.volume),
      amount: quoteVolume,
      marketCap: null,
      circulating: null,
      ts: Numeric(item.closeTime) || Date.now(),
      src: "binance"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Okx = (payload) => {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const rawList = [];
  for (const item of list) {
    const inst = String(item?.instId ?? "").toUpperCase();
    if (!inst.endsWith("-USDT")) continue;
    const base = inst.slice(0, -5);
    if (Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.last);
    if (price === null || price <= 0) continue;
    const open = Numeric_Or_Null(item.open24h);
    const pct = open && open > 0 ? ((price - open) / open) * 100 : null;
    rawList.push({
      symbol: base,
      price,
      pct,
      chg: open !== null ? price - open : null,
      open,
      high: Numeric_Or_Null(item.high24h),
      low: Numeric_Or_Null(item.low24h),
      volume: Numeric_Or_Null(item.vol24h),
      amount: Numeric_Or_Null(item.volCcy24h),
      marketCap: null,
      circulating: null,
      ts: Numeric(item.ts) || Date.now(),
      src: "okx"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_CoinGecko = (payload) => {
  const list = Array.isArray(payload) ? payload : [];
  const rawList = [];
  for (const item of list) {
    const symbol = String(item?.symbol ?? "").toUpperCase();
    const price = Numeric_Or_Null(item?.current_price);
    if (!symbol || price === null || price <= 0) continue;
    rawList.push({
      symbol,
      name: String(item?.name ?? ""),
      price,
      pct: Numeric_Or_Null(item?.price_change_percentage_24h),
      chg: Numeric_Or_Null(item?.price_change_24h),
      open: null,
      high: Numeric_Or_Null(item?.high_24h),
      low: Numeric_Or_Null(item?.low_24h),
      volume: Numeric_Or_Null(item?.total_volume),
      amount: Numeric_Or_Null(item?.total_volume),
      marketCap: Numeric_Or_Null(item?.market_cap),
      circulating: Numeric_Or_Null(item?.circulating_supply),
      ts: Date.parse(String(item?.last_updated ?? "")) || Date.now(),
      src: "coingecko"
    });
  }
  return rawList.slice(0, 120);
};

const Parse_CoinCap = (payload) => {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const rawList = [];
  for (const item of list) {
    const symbol = String(item?.symbol ?? "").toUpperCase();
    const price = Numeric_Or_Null(item?.priceUsd);
    if (!symbol || price === null || price <= 0) continue;
    const pct = Numeric_Or_Null(item?.changePercent24Hr);
    rawList.push({
      symbol,
      name: String(item?.name ?? ""),
      price,
      pct,
      chg: pct !== null ? (price * pct) / (100 + pct) : null,
      open: null,
      high: null,
      low: null,
      volume: Numeric_Or_Null(item?.volumeUsd24Hr),
      amount: Numeric_Or_Null(item?.volumeUsd24Hr),
      marketCap: Numeric_Or_Null(item?.marketCapUsd),
      circulating: Numeric_Or_Null(item?.supply),
      ts: Date.parse(String(item?.updated ?? "")) || Date.now(),
      src: "coincap"
    });
  }
  return rawList.slice(0, 120);
};

const Parse_CryptoCompare = (payload) => {
  const list = Array.isArray(payload?.Data) ? payload.Data : [];
  const rawList = [];
  for (const item of list) {
    const info = item?.CoinInfo ?? {};
    const raw = item?.RAW?.USD ?? {};
    const symbol = String(info.Name ?? "").toUpperCase();
    const price = Numeric_Or_Null(raw.PRICE);
    if (!symbol || price === null || price <= 0) continue;
    rawList.push({
      symbol,
      name: String(info.FullName ?? ""),
      price,
      pct: Numeric_Or_Null(raw.CHANGEPCT24HOUR),
      chg: Numeric_Or_Null(raw.CHANGE24HOUR),
      open: Numeric_Or_Null(raw.OPEN24HOUR),
      high: Numeric_Or_Null(raw.HIGH24HOUR),
      low: Numeric_Or_Null(raw.LOW24HOUR),
      volume: Numeric_Or_Null(raw.VOLUME24HOUR),
      amount: Numeric_Or_Null(raw.VOLUME24HOURTO),
      marketCap: Numeric_Or_Null(raw.MKTCAP),
      circulating: Numeric_Or_Null(raw.SUPPLY),
      ts: Numeric(raw.LASTUPDATE) ? Numeric(raw.LASTUPDATE) * 1000 : Date.now(),
      src: "cryptocompare"
    });
  }
  return rawList.slice(0, 120);
};

const Parse_Bitfinex = (payload) => {
  const list = Array.isArray(payload) ? payload : [];
  const rawList = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 12) continue;
    const pair = String(row[0] ?? "");
    if (!/^t[A-Z0-9]+:USD$/.test(pair)) continue;
    const base = pair.slice(1, pair.indexOf(":"));
    if (Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(row[6]);
    if (price === null || price <= 0) continue;
    const pct = Numeric_Or_Null(row[5]);
    rawList.push({
      symbol: base,
      price,
      pct: pct !== null ? pct * 100 : null,
      chg: Numeric_Or_Null(row[4]),
      open: null,
      high: Numeric_Or_Null(row[8]),
      low: Numeric_Or_Null(row[9]),
      volume: Numeric_Or_Null(row[7]),
      amount: Numeric_Or_Null(row[7]) !== null ? Numeric(row[7]) * price : null,
      marketCap: null,
      circulating: null,
      ts: Date.now(),
      src: "bitfinex"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Kraken = (payload) => {
  const result = payload?.result && typeof payload.result === "object" ? payload.result : {};
  const rawList = [];
  for (const [pair, info] of Object.entries(result)) {
    if (!/USD$/.test(pair)) continue;
    if (!info || typeof info !== "object") continue;
    const baseRaw = pair.replace(/^X/, "").replace(/USD$/, "");
    const base = baseRaw.replace(/^Z/, "");
    if (!/^[A-Z0-9]{2,10}$/.test(base) || Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(info.c?.[0]);
    if (price === null || price <= 0) continue;
    const open = Numeric_Or_Null(info.o);
    rawList.push({
      symbol: base,
      price,
      pct: open && open > 0 ? ((price - open) / open) * 100 : null,
      chg: open !== null ? price - open : null,
      open,
      high: Numeric_Or_Null(info.h?.[1]),
      low: Numeric_Or_Null(info.l?.[1]),
      volume: Numeric_Or_Null(info.v?.[1]),
      amount: Numeric_Or_Null(info.v?.[1]) !== null ? Numeric(info.v[1]) * price : null,
      marketCap: null,
      circulating: null,
      ts: Date.now(),
      src: "kraken"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Htx = (payload) => {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const rawList = [];
  for (const item of list) {
    const pair = String(item?.symbol ?? "").toLowerCase();
    if (!pair.endsWith("usdt")) continue;
    const base = pair.slice(0, -4).toUpperCase();
    if (Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.close);
    if (price === null || price <= 0) continue;
    const open = Numeric_Or_Null(item.open);
    rawList.push({
      symbol: base,
      price,
      pct: open && open > 0 ? ((price - open) / open) * 100 : null,
      chg: open !== null ? price - open : null,
      open,
      high: Numeric_Or_Null(item.high),
      low: Numeric_Or_Null(item.low),
      volume: Numeric_Or_Null(item.vol),
      amount: Numeric_Or_Null(item.amount),
      marketCap: null,
      circulating: null,
      ts: Numeric(item.ts) || Date.now(),
      src: "htx"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Bybit = (payload) => {
  const list = Array.isArray(payload?.result?.list) ? payload.result.list : [];
  const rawList = [];
  for (const item of list) {
    const pair = String(item?.symbol ?? "").toUpperCase();
    if (!pair.endsWith("USDT")) continue;
    const base = pair.slice(0, -4);
    if (Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.lastPrice);
    if (price === null || price <= 0) continue;
    const open = Numeric_Or_Null(item.prevPrice24h);
    const pct = Numeric_Or_Null(item.price24hPcnt);
    rawList.push({
      symbol: base,
      price,
      pct: open && open > 0 ? ((price - open) / open) * 100 : (pct !== null ? pct * 100 : null),
      chg: open !== null ? price - open : null,
      open,
      high: Numeric_Or_Null(item.highPrice24h),
      low: Numeric_Or_Null(item.lowPrice24h),
      volume: Numeric_Or_Null(item.volume24h),
      amount: Numeric_Or_Null(item.turnover24h),
      marketCap: null,
      circulating: null,
      ts: Date.now(),
      src: "bybit"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Gate = (payload) => {
  const list = Array.isArray(payload) ? payload : [];
  const rawList = [];
  for (const item of list) {
    const pair = String(item?.currency_pair ?? "").toUpperCase();
    if (!pair.endsWith("_USDT")) continue;
    const base = pair.slice(0, -5);
    if (!/^[A-Z0-9]{2,15}$/.test(base) || Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.last);
    if (price === null || price <= 0) continue;
    rawList.push({
      symbol: base,
      price,
      pct: Numeric_Or_Null(item.change_percentage),
      chg: null,
      open: null,
      high: Numeric_Or_Null(item.high_24h),
      low: Numeric_Or_Null(item.low_24h),
      volume: Numeric_Or_Null(item.base_volume),
      amount: Numeric_Or_Null(item.quote_volume),
      marketCap: null,
      circulating: null,
      ts: Date.now(),
      src: "gate"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Kucoin = (payload) => {
  const list = Array.isArray(payload?.data?.ticker) ? payload.data.ticker : [];
  const rawList = [];
  for (const item of list) {
    const pair = String(item?.symbol ?? "").toUpperCase();
    if (!pair.endsWith("-USDT")) continue;
    const base = pair.slice(0, -5);
    if (!/^[A-Z0-9]{2,15}$/.test(base) || Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.last);
    if (price === null || price <= 0) continue;
    const open = Numeric_Or_Null(item.open);
    const pct = Numeric_Or_Null(item.changeRate);
    rawList.push({
      symbol: base,
      price,
      pct: open && open > 0 ? ((price - open) / open) * 100 : (pct !== null ? pct * 100 : null),
      chg: open !== null ? price - open : Numeric_Or_Null(item.changePrice),
      open,
      high: Numeric_Or_Null(item.high),
      low: Numeric_Or_Null(item.low),
      volume: Numeric_Or_Null(item.vol),
      amount: Numeric_Or_Null(item.volValue),
      marketCap: null,
      circulating: null,
      ts: Date.now(),
      src: "kucoin"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Mexc = (payload) => {
  const list = Array.isArray(payload) ? payload : [];
  const rawList = [];
  for (const item of list) {
    const pair = String(item?.symbol ?? "").toUpperCase();
    if (!pair.endsWith("USDT")) continue;
    const base = pair.slice(0, -4);
    if (Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.lastPrice);
    if (price === null || price <= 0) continue;
    const open = Numeric_Or_Null(item.openPrice);
    const pct = Numeric_Or_Null(item.priceChangePercent);
    rawList.push({
      symbol: base,
      price,
      pct: open && open > 0 ? ((price - open) / open) * 100 : (pct !== null ? pct * 100 : null),
      chg: open !== null ? price - open : Numeric_Or_Null(item.priceChange),
      open,
      high: Numeric_Or_Null(item.highPrice),
      low: Numeric_Or_Null(item.lowPrice),
      volume: Numeric_Or_Null(item.volume),
      amount: Numeric_Or_Null(item.quoteVolume),
      marketCap: null,
      circulating: null,
      ts: Numeric(item.closeTime) || Date.now(),
      src: "mexc"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parse_Bitget = (payload) => {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const rawList = [];
  for (const item of list) {
    const pair = String(item?.symbol ?? "").toUpperCase();
    if (!pair.endsWith("USDT")) continue;
    const base = pair.slice(0, -4);
    if (Stable_Set.has(base)) continue;
    const price = Numeric_Or_Null(item.lastPr);
    if (price === null || price <= 0) continue;
    const open = Numeric_Or_Null(item.open);
    const pct = Numeric_Or_Null(item.changeUtc24h);
    rawList.push({
      symbol: base,
      price,
      pct: open && open > 0 ? ((price - open) / open) * 100 : (pct !== null ? pct * 100 : null),
      chg: open !== null ? price - open : null,
      open,
      high: Numeric_Or_Null(item.high24h),
      low: Numeric_Or_Null(item.low24h),
      volume: Numeric_Or_Null(item.baseVolume),
      amount: Numeric_Or_Null(item.quoteVolume),
      marketCap: null,
      circulating: null,
      ts: Numeric(item.ts) || Date.now(),
      src: "bitget"
    });
  }
  return rawList.sort((left, right) => (right.amount ?? 0) - (left.amount ?? 0)).slice(0, 120);
};

const Parser_Map = {
  binance: Parse_Binance,
  okx: Parse_Okx,
  coingecko: Parse_CoinGecko,
  coincap: Parse_CoinCap,
  cryptocompare: Parse_CryptoCompare,
  bitfinex: Parse_Bitfinex,
  kraken: Parse_Kraken,
  htx: Parse_Htx,
  bybit: Parse_Bybit,
  gate: Parse_Gate,
  kucoin: Parse_Kucoin,
  mexc: Parse_Mexc,
  bitget: Parse_Bitget
};

const Er_Api_Url = Unseal_Text(["XfrBtDY5bwBVTMbr-d", "uygJDrhHZiw4IVRQhE", "Nl0z-0A1w6QAGuYh"]);
const Currency_Api_Url = Unseal_Text(["XfqZl9SeTOkkWl3Z5PE90vBKmyCYK8q8Ti3arx3", "LOJJuZNVlrByClmXydRNGsSQQQwlHVS_F95UzPB", "AjuXgLdTqM_BvkvaNkrFwDAis8It3wY7ssyRY"]);
const China_Money_Url = Unseal_Text(["Xfrwcafcw7xp1jS4E_VvpGY_lPM9U81W", "hEGe6pRDxfB_Dev3DqWlLExQv1Z5sV0j", "e8e5xZQuRO4nRn-jQGRdXwzR0rG42A"]);
const Frankfurter_Url = Unseal_Text(["XfppRKGWPp3Sydp9mLBLcBF-H", "uMNSGAVBO5Ym_Rbm5judCWROp", "28YcTdoRoVPmwHk599HiujEw"]);

const FX_Market_TTL_Ms = 6 * 3600 * 1000;
const FX_Reference_TTL_Ms = 24 * 3600 * 1000;
const FX_Central_TTL_Ms = 24 * 3600 * 1000;
const FX_Source_Spec_List = [
  { id: "erapi", label: "ExchangeRate-API", url: Er_Api_Url, kind: "erapi", caliber: "market", caliberLabel: "人民币市场汇率", ttlMs: FX_Market_TTL_Ms },
  { id: "currencyapi", label: "Currency-API", url: Currency_Api_Url, kind: "currencyapi", caliber: "market", caliberLabel: "人民币市场汇率", ttlMs: FX_Market_TTL_Ms },
  { id: "frankfurter", label: "Frankfurter", url: Frankfurter_Url, kind: "frankfurter", caliber: "reference", caliberLabel: "人民币参考汇率", ttlMs: FX_Reference_TTL_Ms },
  { id: "chinamoney", label: "中国货币网中间价", url: China_Money_Url, kind: "chinamoney", caliber: "central_parity", caliberLabel: "央行中间价", ttlMs: FX_Central_TTL_Ms }
];

const Parse_Er_Api = (payload) => payload?.rates?.CNY;
const Parse_Currency_Api = (payload) => payload?.usd?.cny;
const Parse_China_Money = (payload) => {
  const records = Array.isArray(payload?.records) ? payload.records : [];
  const hit = records.find((row) => String(row?.vrtName ?? "").includes("美元/人民币")) ?? records[0];
  return hit?.price;
};
const Parse_Frankfurter = (payload) => payload?.rates?.CNY;

const Fx_Parser_Map = {
  erapi: Parse_Er_Api,
  currencyapi: Parse_Currency_Api,
  chinamoney: Parse_China_Money,
  frankfurter: Parse_Frankfurter
};

export class Feed {
  constructor(options = {}) {
    const { Hermes = null, Hades = null, timeout = Default_Timeout_Ms, sourceList = Default_Source_List, argus = null } = options;
    this._Hermes = Hermes;
    this._Hades = Hades;
    this._Argus = argus;
    this._Timeout = Math.max(1000, Number(timeout) || Default_Timeout_Ms);
    this._Source_List = (Array.isArray(sourceList) ? sourceList : Default_Source_List).filter((id) => Boolean(Source_Spec_Map[id]));
    if (this._Source_List.length === 0) this._Source_List = [...Default_Source_List];
    this._Health = new Map();
  }

  get isReady() {
    return typeof this._Hermes?.request === "function";
  }

  get sourceList() {
    return [...this._Source_List];
  }

  get fxSourceList() {
    return FX_Source_Spec_List.map(({ id, label, caliber, caliberLabel, ttlMs }) => ({ id, label, caliber, caliberLabel, ttlMs }));
  }

  sourceLabel(id) {
    return Source_Spec_Map[id]?.label ?? "公开行情";
  }

  healthOf(id) {
    const row = this._Health.get(id);
    return row ? { ...row } : { failCount: 0, nextRetryAt: 0, latencyMs: 0, lastOkAt: 0, lastError: "" };
  }

  resetHealth() {
    this._Health.clear();
  }

  Mark_Failure(id, kind, latencyMs) {
    const row = this._Health.get(id) ?? { failCount: 0, nextRetryAt: 0, latencyMs: 0, lastOkAt: 0, lastError: "" };
    row.failCount += 1;
    row.lastError = kind;
    row.latencyMs = latencyMs;
    const backoff = Math.min(5 * 60 * 1000, 15000 * 2 ** Math.min(5, row.failCount - 1));
    row.nextRetryAt = Date.now() + backoff;
    this._Health.set(id, row);
  }

  Mark_Success(id, latencyMs) {
    const row = this._Health.get(id) ?? { failCount: 0, nextRetryAt: 0, latencyMs: 0, lastOkAt: 0, lastError: "" };
    row.failCount = 0;
    row.nextRetryAt = 0;
    row.latencyMs = Math.round(latencyMs);
    row.lastOkAt = Date.now();
    row.lastError = "";
    this._Health.set(id, row);
  }

  Candidate_Order(now = Date.now()) {
    const healthy = [];
    const cooling = [];
    for (const id of this._Source_List) {
      const row = this._Health.get(id);
      if (!row || row.nextRetryAt <= now) healthy.push(id);
      else cooling.push(id);
    }
    healthy.sort((left, right) => {
      const l = this._Health.get(left);
      const r = this._Health.get(right);
      const lf = l?.failCount ?? 0;
      const rf = r?.failCount ?? 0;
      if (lf !== rf) return lf - rf;
      return (l?.latencyMs ?? 0) - (r?.latencyMs ?? 0);
    });
    cooling.sort((left, right) => (this._Health.get(left)?.nextRetryAt ?? 0) - (this._Health.get(right)?.nextRetryAt ?? 0));
    return [...healthy, ...cooling];
  }

  async Request_Raw(url, headers = {}, options = {}) {
    if (!this._Hermes || typeof this._Hermes.request !== "function") return { ok: false, status: 0, body: "" };
    try {
      const requestOptions = {
        method: options.method || "GET",
        headers: { Accept: "application/json, text/plain, */*", ...headers },
        timeout: Math.max(1000, Number(options.timeout) || this._Timeout),
        buffer: false,
        retries: 0,
        max_body_bytes: Default_Max_Body_Bytes
      };
      const result = await this._Hermes.request(url, requestOptions);
      if (!result?.success) return { ok: false, status: Number(result?.status) || 0, body: "" };
      return { ok: true, status: Number(result?.status) || 200, body: Decode_Body(result) };
    } catch {
      return { ok: false, status: 0, body: "" };
    }
  }

  async Request_Source(spec, options = {}) {
    const { timeout = this._Timeout, signal = null } = options;
    const startedAt = Date.now();
    if (!this.isReady) return { ok: false, kind: "missing_hermes", source: spec.id, latencyMs: 0 };
    try {
      const argus = (typeof this._Argus === "function" ? this._Argus() : this._Argus) || Argus_Current();
      const fides = argus?.Access_Fides?.(spec.url) || null;
      const baseHeaders = { Accept: "application/json, text/plain, */*" };
      const headers = argus?.Bind_Request ? argus.Bind_Request(spec.url, baseHeaders) : baseHeaders;
      const requestOptions = {
        timeout,
        method: "GET",
        headers,
        buffer: false,
        retries: 1,
        max_body_bytes: Default_Max_Body_Bytes,
        ...(signal ? { signal } : {})
      };
      if (fides?.cookieJar?.size > 0) requestOptions.cookieJar = fides.cookieJar;
      const result = await this._Hermes.request(spec.url, requestOptions);
      const latencyMs = Date.now() - startedAt;
      if (!result?.success) {
        const status = Number(result?.status) || 0;
        const bodyText = Decode_Body(result);
        const waf = Detect_Waf(status, bodyText, result?.headers ?? {});
        if (waf.blocked) return { ok: false, kind: "waf", status, source: spec.id, latencyMs };
        return { ok: false, kind: Classify_Error(result), status, source: spec.id, latencyMs };
      }
      const text = Decode_Body(result);
      const waf = Detect_Waf(result?.status, text, result?.headers ?? {});
      if (waf.blocked) return { ok: false, kind: "waf", status: result?.status, source: spec.id, latencyMs };
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        return { ok: false, kind: "parse_error", status: result?.status, source: spec.id, latencyMs };
      }
      const parser = Parser_Map[spec.kind];
      const rawList = typeof parser === "function" ? parser(payload) : [];
      const quoteList = Finalize_Quotes(rawList, spec.id);
      if (quoteList.length === 0) return { ok: false, kind: "empty", status: result?.status, source: spec.id, latencyMs };
      return { ok: true, kind: "ok", source: spec.id, sourceLabel: spec.label, quoteList, latencyMs };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const code = String(err?.code ?? "");
      if (code === "E_Safepoint_Paused" || err?.name === "AbortError") return { ok: false, kind: "aborted", source: spec.id, latencyMs };
      return { ok: false, kind: /timeout|超时/i.test(code + String(err?.message ?? "")) ? "timeout" : "network_error", source: spec.id, latencyMs };
    }
  }

  async Fetch_Quotes(options = {}) {
    const { signal = null, timeout = this._Timeout } = options;
    if (!this.isReady) return { ok: false, quoteList: [], source: "none", kind: "missing_hermes", errorKind: "missing_hermes", attempts: [], latencyMs: 0 };
    const order = this.Candidate_Order();
    const attempts = [];
    const failures = [];
    for (const id of order) {
      const spec = Source_Spec_Map[id];
      if (!spec) continue;
      if (signal?.aborted) break;
      const result = await this.Request_Source(spec, { timeout, signal });
      attempts.push({ source: id, ok: Boolean(result.ok), kind: result.kind, latencyMs: result.latencyMs });
      if (result.ok) {
        this.Mark_Success(id, result.latencyMs);
        return {
          ok: true,
          quoteList: result.quoteList,
          source: id,
          sourceLabel: result.sourceLabel,
          errorKind: "",
          attempts,
          latencyMs: result.latencyMs,
          failedSources: failures
        };
      }
      this.Mark_Failure(id, result.kind, result.latencyMs);
      failures.push({ source: id, kind: result.kind });
      if (result.kind === "aborted" || result.kind === "missing_hermes") break;
    }
    const dominant = failures.find((item) => item.kind === "waf")?.kind ?? failures[0]?.kind ?? "network_error";
    return { ok: false, quoteList: [], source: "none", kind: dominant, errorKind: dominant, attempts, latencyMs: 0, failedSources: failures };
  }

  async Fetch_Kline(symbol, options = {}) {
    const { signal = null, timeout = this._Timeout } = options;
    const base = String(symbol ?? "").toUpperCase();
    if (!this.isReady) return { ok: false, kind: "missing_hermes", series: [], latencyMs: 0 };
    if (!/^[A-Z0-9]{2,15}$/.test(base)) return { ok: false, kind: "invalid_symbol", series: [], latencyMs: 0 };
    const attempts = [];
    for (const spec of Kline_Source_Spec_List) {
      if (signal?.aborted) break;
      const result = await this.Request_Kline_Source(spec, base, { timeout, signal });
      attempts.push({ source: spec.id, ok: Boolean(result.ok), kind: result.kind, latencyMs: result.latencyMs });
      if (result.ok) return { ...result, attempts };
      if (result.kind === "aborted" || result.kind === "missing_hermes") break;
    }
    const kind = attempts.find((item) => item.kind === "waf")?.kind ?? attempts[0]?.kind ?? "network_error";
    return { ok: false, kind, series: [], attempts, latencyMs: 0 };
  }

  async Request_Kline_Source(spec, base, options = {}) {
    const { timeout = this._Timeout, signal = null } = options;
    const url = new URL(spec.url);
    if (spec.kind === "okx") {
      url.searchParams.set("instId", base + "-USDT");
      url.searchParams.set("bar", "1H");
      url.searchParams.set("limit", "24");
    } else if (spec.kind === "cryptocompare") {
      url.searchParams.set("fsym", base);
      url.searchParams.set("tsym", "USD");
      url.searchParams.set("limit", "24");
    } else if (spec.kind === "bybit") {
      url.searchParams.set("category", "spot");
      url.searchParams.set("symbol", base + "USDT");
      url.searchParams.set("interval", "60");
      url.searchParams.set("limit", "24");
    } else if (spec.kind === "gate") {
      url.searchParams.set("currency_pair", base + "_USDT");
      url.searchParams.set("interval", "1h");
      url.searchParams.set("limit", "24");
    } else if (spec.kind === "kucoin") {
      const endAt = Math.floor(Date.now() / 1000);
      url.searchParams.set("symbol", base + "-USDT");
      url.searchParams.set("type", "1hour");
      url.searchParams.set("startAt", String(endAt - 24 * 3600));
      url.searchParams.set("endAt", String(endAt));
    } else if (spec.kind === "bitget") {
      url.searchParams.set("symbol", base + "USDT");
      url.searchParams.set("granularity", "1hour");
      url.searchParams.set("limit", "24");
    } else {
      url.searchParams.set("symbol", base + "USDT");
      url.searchParams.set("interval", "1h");
      url.searchParams.set("limit", "24");
    }
    const startedAt = Date.now();
    try {
      const argus = (typeof this._Argus === "function" ? this._Argus() : this._Argus) || Argus_Current();
      const fides = argus?.Access_Fides?.(url.toString()) || null;
      const baseHeaders = { Accept: "application/json, text/plain, */*" };
      const headers = argus?.Bind_Request ? argus.Bind_Request(url.toString(), baseHeaders) : baseHeaders;
      const requestOptions = { timeout, method: "GET", headers, buffer: false, retries: 0, max_body_bytes: 256 * 1024, ...(signal ? { signal } : {}) };
      if (fides?.cookieJar?.size > 0) requestOptions.cookieJar = fides.cookieJar;
      const result = await this._Hermes.request(url.toString(), requestOptions);
      const latencyMs = Date.now() - startedAt;
      if (!result?.success) {
        const status = Number(result?.status) || 0;
        const waf = Detect_Waf(status, Decode_Body(result), result?.headers ?? {});
        if (waf.blocked) return { ok: false, kind: "waf", status, source: spec.id, series: [], latencyMs };
        return { ok: false, kind: Classify_Error(result), status, source: spec.id, series: [], latencyMs };
      }
      const text = Decode_Body(result);
      const waf = Detect_Waf(result?.status, text, result?.headers ?? {});
      if (waf.blocked) return { ok: false, kind: "waf", status: result?.status, source: spec.id, series: [], latencyMs };
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        return { ok: false, kind: "parse_error", status: result?.status, source: spec.id, series: [], latencyMs };
      }
      let rawSeries = [];
      if (spec.kind === "okx") {
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        rawSeries = rows.map((row) => ({ ts: Numeric(row?.[0]), price: Numeric_Or_Null(row?.[4]) }));
      } else if (spec.kind === "cryptocompare") {
        const rows = Array.isArray(payload?.Data?.Data) ? payload.Data.Data : [];
        rawSeries = rows.map((row) => ({ ts: Numeric(row?.time) * 1000, price: Numeric_Or_Null(row?.close) }));
      } else if (spec.kind === "bybit") {
        const rows = Array.isArray(payload?.result?.list) ? payload.result.list : [];
        rawSeries = rows.map((row) => ({ ts: Numeric(row?.[0]), price: Numeric_Or_Null(row?.[4]) }));
      } else if (spec.kind === "gate") {
        const rows = Array.isArray(payload) ? payload : [];
        rawSeries = rows.map((row) => ({ ts: Numeric(row?.[0]) * 1000, price: Numeric_Or_Null(row?.[2]) }));
      } else if (spec.kind === "kucoin") {
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        rawSeries = rows.map((row) => ({ ts: Numeric(row?.[0]) * 1000, price: Numeric_Or_Null(row?.[2]) }));
      } else if (spec.kind === "bitget") {
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        rawSeries = rows.map((row) => ({ ts: Numeric(row?.[0]), price: Numeric_Or_Null(row?.[4]) }));
      } else {
        rawSeries = (Array.isArray(payload) ? payload : []).map((row) => ({ ts: Numeric(row?.[0]), price: Numeric_Or_Null(row?.[4]) }));
      }
      const dedup = new Map();
      for (const item of rawSeries) {
        if (item.ts > 0 && item.price !== null && item.price > 0) dedup.set(item.ts, item.price);
      }
      const series = [...dedup.entries()].sort((left, right) => left[0] - right[0]).map(([ts, price]) => ({ ts, price }));
      if (series.length < 2) return { ok: false, kind: "empty", status: result?.status, source: spec.id, series: [], latencyMs };
      return { ok: true, kind: "ok", source: spec.id, sourceLabel: spec.label, series, latencyMs };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const code = String(err?.code ?? "");
      if (code === "E_Safepoint_Paused" || err?.name === "AbortError") return { ok: false, kind: "aborted", source: spec.id, series: [], latencyMs };
      return { ok: false, kind: /timeout|超时/i.test(code + String(err?.message ?? "")) ? "timeout" : "network_error", source: spec.id, series: [], latencyMs };
    }
  }

  async Fetch_Fx_Rate(options = {}) {
    const { signal = null, timeout = this._Timeout, calibers = null } = options;
    const attempts = [];
    if (!this.isReady) return { ok: false, kind: "missing_hermes", attempts, latencyMs: 0 };
    const allowSet = Array.isArray(calibers) && calibers.length > 0
      ? new Set(calibers.map((item) => String(item || "")))
      : typeof calibers === "string" && calibers
        ? new Set([calibers])
        : null;
    const specList = allowSet ? FX_Source_Spec_List.filter((spec) => allowSet.has(spec.caliber)) : FX_Source_Spec_List;
    for (const spec of specList) {
      if (signal?.aborted) break;
      const result = await this.Request_Fx_Source(spec, { timeout, signal });
      attempts.push({ source: spec.id, caliber: spec.caliber, ok: Boolean(result.ok), kind: result.kind, latencyMs: result.latencyMs });
      if (result.ok) {
        return {
          ok: true,
          rate: result.rate,
          source: spec.id,
          sourceLabel: spec.label,
          caliber: spec.caliber,
          caliberLabel: spec.caliberLabel,
          ttlMs: spec.ttlMs,
          fetchedAt: Date.now(),
          attempts,
          latencyMs: result.latencyMs
        };
      }
      if (result.kind === "aborted" || result.kind === "missing_hermes") break;
    }
    const kind = attempts.find((item) => item.kind === "waf")?.kind ?? attempts[0]?.kind ?? "network_error";
    return { ok: false, kind, attempts, latencyMs: 0 };
  }

  async Request_Fx_Source(spec, options = {}) {
    const { timeout = this._Timeout, signal = null } = options;
    const startedAt = Date.now();
    if (!this.isReady) return { ok: false, kind: "missing_hermes", source: spec.id, latencyMs: 0 };
    try {
      const argus = (typeof this._Argus === "function" ? this._Argus() : this._Argus) || Argus_Current();
      const fides = argus?.Access_Fides?.(spec.url) || null;
      const baseHeaders = { Accept: "application/json, text/plain, */*" };
      const headers = argus?.Bind_Request ? argus.Bind_Request(spec.url, baseHeaders) : baseHeaders;
      const requestOptions = {
        timeout,
        method: "GET",
        headers,
        buffer: false,
        retries: 1,
        max_body_bytes: Default_Max_Body_Bytes,
        ...(signal ? { signal } : {})
      };
      if (fides?.cookieJar?.size > 0) requestOptions.cookieJar = fides.cookieJar;
      const result = await this._Hermes.request(spec.url, requestOptions);
      const latencyMs = Date.now() - startedAt;
      if (!result?.success) {
        const status = Number(result?.status) || 0;
        const waf = Detect_Waf(status, Decode_Body(result), result?.headers ?? {});
        if (waf.blocked) return { ok: false, kind: "waf", status, source: spec.id, latencyMs };
        return { ok: false, kind: Classify_Error(result), status, source: spec.id, latencyMs };
      }
      const text = Decode_Body(result);
      const waf = Detect_Waf(result?.status, text, result?.headers ?? {});
      if (waf.blocked) return { ok: false, kind: "waf", status: result?.status, source: spec.id, latencyMs };
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        return { ok: false, kind: "parse_error", status: result?.status, source: spec.id, latencyMs };
      }
      const parser = Fx_Parser_Map[spec.kind];
      const rate = typeof parser === "function" ? Number(parser(payload)) : NaN;
      if (!Number.isFinite(rate) || rate <= 0) return { ok: false, kind: "empty", status: result?.status, source: spec.id, latencyMs };
      return { ok: true, kind: "ok", source: spec.id, rate, latencyMs };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const code = String(err?.code ?? "");
      if (code === "E_Safepoint_Paused" || err?.name === "AbortError") return { ok: false, kind: "aborted", source: spec.id, latencyMs };
      return { ok: false, kind: /timeout|超时/i.test(code + String(err?.message ?? "")) ? "timeout" : "network_error", source: spec.id, latencyMs };
    }
  }
}

export { Source_Spec_List, Default_Source_List, Detect_Waf, Classify_Error, Finalize_Quotes, Quote_Name_Map };

export default { Feed };
