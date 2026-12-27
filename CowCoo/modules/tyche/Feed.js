import { Unseal_Text } from "../infra/Calypso.js";
import { Zoned_To_Epoch, Local_Parts } from "./Session.js";

const Quote_Host = Unseal_Text(["yW5LvpmgZ80", "ZXt1bFIuyoh", "_Y0woRvtfF"]);
const Index_Host = Quote_Host;
const Sina_Quote_Host = Unseal_Text(["3Xrkwa_PI56ve", "Gt5qaqwMLUCFE", "-J1AVk2_d0Pw"]);
const Sina_Kline_Host = Unseal_Text(["Se78drPYc3dAU-xSQdV5LVaOfm_BxCYmA31", "EZqb7MNPnOZ9gcUzGtjCYUNnRSptlvNkcBW", "O37WXkylPvcIoXF7O9pSHzNlrHaFO9qaQ"]);
const Eastmoney_Host = Unseal_Text(["N5CGUksecwfF0CKdU0K0Wf", "u-Gdu7QmDRbhs5Y64jzM4i", "V1R5bk8rXQWnXC1suLzjcQ"]);
const Eastmoney_Delay_Host = Unseal_Text(["PJsmbUrQpAM7vDFbQTfpsQj", "wSA0CjkXMsQblBDIv1JLnMh", "FLwII_5sYd832ZrGobrOW_"]);
const Eastmoney_His_Host = Unseal_Text(["Qea23Gzmu43yBLQV4inPbM", "ZyXkUUArT6Pc7vnV1ImvnN", "aT63PlQbCoRHu0Bt-FQlEg"]);
const Eastmoney_Field_List = "f12,f14,f2,f3,f20,f21,f100";
const Eastmoney_Market_List = ["m:105+t:6", "m:106+t:6"];
const Default_Timeout = 8000;
const Default_Batch = 200;
const Default_Concurrency = 4;
const Calendar_Day_Count = 400;

const Cn_Headers = { Referer: Unseal_Text(["03SHIlZ3xpD", "vLKmHYBeDCb", "gy5WMAzhsg"]) };
const Sina_Headers = { Referer: Unseal_Text(["2H-uTHyqCtxe6", "5RTdMAnHNTaR_", "kZ6bT_gM5xICc"]) };
const Sw_Headers = { Referer: Unseal_Text(["S-wRMGtybrG2PB", "Huckt07Pkmy2h8", "hjeHjbJ2Hj-L"]) };
const Eastmoney_Headers = { Referer: Unseal_Text(["Gb4nkwkKdQD1wV", "OfSVQmx1QdIkfV", "vFl766QhR5Mi"]) };
const Sina_Industry_Host = Unseal_Text(["50BLtF58AfQDC_0zfMh_W-MgSEP", "HICnvGOhrKP9dWsCdAPDdeuTueQ", "RrjRKeDkdyuBrALnK2hWGu-nu2"]);
const Sina_Node_Host = Unseal_Text(["7EtIcAGqYVNcTQ5BEJjICKphEg9vOL2Ti6ZbOvdZaALX", "21KvttJryEzpFnEb6NwVw9tnKrA1MoRQUJnPjTVzGvb6", "72Km36lWFNTLoPKCJH1CGCzNJLuCNGAPFotzj1iS6I0"]);
const Sina_Hs_Node = "hs_a";
const Sina_Page_Size = 100;
const Nasdaq_Screener_Host = Unseal_Text(["Cq0LHDnCBUD8TC79lZP2", "E8Ot0VLDxLsBHswnNA25", "FoNtd8hl6ZE6vOh_gkc"]);
const Nasdaq_History_Host = Unseal_Text(["BaL3nxFtsr1IduiN", "osQ4du2QEHqjllFF", "6eSWJG2BT4i5Ong"]);
const KLine_Count_Default = 250;
const KLine_Day_Default = 240;
const KLine_Us_Window_List = [1, 1.5, 2];
const KLine_Us_Attempt = 2;
const KLine_Us_Timeout_Ms = 60000;
const KLine_Hk_Timeout_Ms = 20000;
const Hk_KLine_Host = Unseal_Text(["zmmkcXCR5Un3RGAtlTVEXr1M", "s_zVKeHELP8UugU2TinvA9E3", "HB8lN7FzVtggsAWqNL2h553q"]);
const Clist_Attempt = 4;
const Clist_Pause_Ms = 1500;
const Hk_Universe_Query = "m:116+t:3,m:116+t:4";
const Hk_Universe_Fields = "f12,f14,f20,f21,f100";
const Sina_Hk_List_Host = Unseal_Text(["8VYEmu8Cs_SU-uorCQssBGfmxX8VT6HB9i4U78j47KOw", "uwoSC2y-Go-5f3gfSxN7EQ-QM5x-hCa1N6S-m0YXhxjj", "6Lo3x0ESLkJKYnQ676S5j4kfecYfSyYYOnA7DR-zgBNA"]);
const Sina_Hk_Node = "qbgg_hk";
const Sina_Hk_Page_Size = 40;
const Sina_Hk_Max_Page = 80;
const Hk_List_Attempt = 3;
const Nasdaq_Headers = { Accept: "application/json, text/plain, */*", Origin: Unseal_Text(["9lGtNVHEbF2", "Ym4Pojkldfx", "e5qswfTY99"]), Referer: Unseal_Text(["-1zSBLiEIj6A", "dvFY_-KKiAve", "obCzYUBkuw"]) };
const Sw_Current_Base = Unseal_Text(["UPeKJSGIgT6w6dwzFUuXaRiJxc8cWditDzFG", "E3LCriJkbIUpW8t_mc6EERDUrnmSwwhkz3Lh", "_wMGhRxb43llIBaEEFnWAqkQTNQq4C6ifos"]);
const Sw_Detail_Base = Unseal_Text(["VfKFGwbbGeiKCjSjMrBkw6u76yxEAl0xN7S88kpMDNnG", "50XLdUZwl5xzDGceSwNy3-ANwcCUAVTPkTmVPav4M2Bq", "nUZJ350KAmu5ILCxQp5DdjJMrApkCzS1Qh_3Xg9lBnMn"]);
const Eastmoney_Qt_Base_List = [
  Unseal_Text(["gyT0pCah4qCnyuVoN", "pJT_KW1_PoOIBfpyi", "Y_R46V1iRmrzwvVA"]),
  Unseal_Text(["hCONIEXFlfzeV30bQj", "U2CUXM6a8X4P6o6Y8l", "a3jF_KbDekM4rie1jQ"]),
  Unseal_Text(["hSLvv5nglKbEpf7eFxP", "PS-ny2xWHyCpGz2xqVl", "tH9qEryjxb2_0esiDt"])
];
const Tencent_FqKLine_Host = Unseal_Text(["hiHoDKoqcRhRPLhfILEA7Law", "9IRoz9d15AbWOcHKXY7DsoKw", "o0oxnYjNstfs9KNJzCRAhA"]);
const Quote_Source_Order_Map = {
  cn: ["tencent", "sina", "eastmoney"],
  hk: ["tencent", "eastmoney", "sina"],
  us: ["tencent", "eastmoney", "sina"]
};
const Eastmoney_Quote_Fields = "f2,f3,f4,f5,f6,f12,f13,f14,f15,f16,f17,f18,f20,f21,f23,f124";
const Eastmoney_Quote_Batch = 80;
const Eastmoney_Detail_Fields = "f43,f44,f45,f46,f47,f48,f49,f50,f51,f52,f57,f58,f60,f107,f116,f117,f162,f167,f168,f169,f170,f171";

const Numeric = (value, fallback = 0) => {
  const numeric = Number(String(value ?? "").replace(/[^0-9eE+\-.]/g, ""));
  return Number.isFinite(numeric) ? numeric : fallback;
};

const Split_Batches = (itemList, size) => {
  const batchList = [];
  const step = Math.max(1, Number(size) || Default_Batch);
  for (let index = 0; index < itemList.length; index += step) batchList.push(itemList.slice(index, index + step));
  return batchList;
};

const Prefix_Code = (code) => {
  const text = String(code || "").toUpperCase();
  if (/^US[A-Z.]+$/.test(text)) return text;
  if (/^(SH|SZ|BJ)\d{6}$/.test(text)) return text.toLowerCase();
  const digits = text.replace(/\D/g, "").slice(0, 6);
  if (digits.length !== 6) return "";
  const head = digits[0];
  if (head === "6" || head === "9") return "sh" + digits;
  if (head === "0" || head === "3" || head === "2") return "sz" + digits;
  if (head === "4" || head === "8") return "bj" + digits;
  return "sh" + digits;
};

const Prefix_Code_Us = (code) => {
  const raw = String(code || "").trim();
  if (!raw) return "";
  const upper = raw.toUpperCase();
  const body = /^us[A-Z]/.test(raw) ? upper.slice(2) : upper;
  return body ? "us" + body : "";
};

const Prefix_Code_Hk = (code) => {
  const raw = String(code || "").trim();
  if (!raw) return "";
  if (/^hk[0-9A-Z]{1,8}$/i.test(raw)) return "hk" + raw.slice(2).toUpperCase();
  if (/^[A-Z]{2,6}$/i.test(raw) && !/^\d+$/.test(raw)) return "hk" + raw.toUpperCase();
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return "hk" + digits.padStart(5, "0").slice(-5);
};

const Us_Date_Text = (raw) => {
  const match = String(raw ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? match[3] + "-" + match[1] + "-" + match[2] : "";
};

const Decode_Gbk = (buffer) => {
  try {
    return new TextDecoder("gbk").decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
};

const Sleep_Abortable = (ms, signal = null) => {
  const waitMs = Math.max(0, Number(ms) || 0);
  if (waitMs === 0) return Promise.resolve(!signal?.aborted);
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    let done = false;
    let timer = null;
    const finish = (ok) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve(ok);
    };
    const onAbort = () => finish(false);
    timer = setTimeout(() => finish(true), waitMs);
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
};

const Classify_Feed_Error = (res = {}) => {
  const code = String(res?.code ?? "");
  const msg = String(res?.message ?? "");
  const status = Number(res?.status) || 0;
  if (code === "Feed_No_Hermes") return "missing_hermes";
  if (code === "Feed_Aborted" || code === "ABORT_ERR" || /abort/i.test(code)) return "aborted";
  if (code === "Hermes_Timeout" || /timeout/i.test(code) || /超时/.test(msg)) return "timeout";
  if (/Size|TooLarge|maxBody/i.test(code) || /字节|体积|上限/.test(msg)) return "size_limit";
  if (status === 429 || status === 403) return "rate_limited";
  if (status >= 400) return "http_status";
  if (code === "Feed_Parse_Error") return "parse_error";
  if (code === "Feed_Empty") return "empty";
  return "network_error";
};

const Payload_Of = (text) => {
  const payloadMap = new Map();
  for (const line of String(text || "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("v_")) continue;
    const match = trimmed.match(/^v_([^=]+)="([^"]*)"/);
    if (!match) continue;
    payloadMap.set(match[1].toLowerCase(), match[2]);
  }
  return payloadMap;
};

const Ts_Of = (marketId, text, timeZone) => {
  const raw = String(text || "").trim();
  if (!raw) return Date.now();
  const compact = raw.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (compact) {
    return Zoned_To_Epoch(timeZone, Number(compact[1]), Number(compact[2]), Number(compact[3]), Number(compact[4]), Number(compact[5]), Number(compact[6]));
  }
  const spaced = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (spaced) {
    return Zoned_To_Epoch(timeZone, Number(spaced[1]), Number(spaced[2]), Number(spaced[3]), Number(spaced[4]), Number(spaced[5]), Number(spaced[6]));
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : Date.now();
};

const Weekday_Of = (dateText) => new Date(dateText + "T00:00:00Z").getUTCDay();

const Day_Text = (date) => date.toISOString().slice(0, 10);

const Nth_Weekday = (year, month, weekday, nth) => {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return Day_Text(new Date(Date.UTC(year, month - 1, 1 + offset + (nth - 1) * 7)));
};

const Last_Weekday = (year, month, weekday) => {
  const last = new Date(Date.UTC(year, month, 0));
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return Day_Text(new Date(Date.UTC(year, month, 0 - offset)));
};

const Easter_Text = (year) => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return Day_Text(new Date(Date.UTC(year, month - 1, day)));
};

const Observed_Text = (dateText) => {
  const weekday = Weekday_Of(dateText);
  if (weekday === 6) return Day_Shift_Text(dateText, -1);
  if (weekday === 0) return Day_Shift_Text(dateText, 1);
  return dateText;
};

const Day_Shift_Text = (dateText, offset) => {
  const base = new Date(dateText + "T00:00:00Z");
  base.setUTCDate(base.getUTCDate() + offset);
  return Day_Text(base);
};

const Us_Holiday_Set = (year) => {
  const holidaySet = new Set();
  holidaySet.add(Observed_Text(year + "-01-01"));
  holidaySet.add(Nth_Weekday(year, 1, 1, 3));
  holidaySet.add(Nth_Weekday(year, 2, 1, 3));
  holidaySet.add(Day_Shift_Text(Easter_Text(year), -2));
  holidaySet.add(Last_Weekday(year, 5, 1));
  holidaySet.add(Observed_Text(year + "-06-19"));
  holidaySet.add(Observed_Text(year + "-07-04"));
  holidaySet.add(Nth_Weekday(year, 9, 1, 1));
  holidaySet.add(Nth_Weekday(year, 11, 4, 4));
  holidaySet.add(Observed_Text(year + "-12-25"));
  return holidaySet;
};

export class Feed {
  constructor(options = {}) {
    const {
      Hermes = null,
      timeout = Default_Timeout,
      batchSize = Default_Batch,
      concurrency = Default_Concurrency,
      timeZoneMap = { cn: "Asia/Shanghai", us: "America/New_York" }
    } = options;
    this._Hermes = Hermes;
    this._Timeout = Math.max(1000, Number(timeout) || Default_Timeout);
    this._Batch = Math.max(1, Number(batchSize) || Default_Batch);
    this._Concurrency = Math.max(1, Number(concurrency) || Default_Concurrency);
    this._Zone_Map = timeZoneMap;
  }

  get isReady() {
    return typeof this._Hermes?.request === "function";
  }

  async Request(url, headers, options = {}) {
    if (options?.signal?.aborted) {
      return { ok: false, body: "", code: "Feed_Aborted", message: "请求已取消", phase: "abort", retriable: false };
    }
    if (!this.isReady) return { ok: false, body: "", code: "Feed_No_Hermes" };
    const reqOpts = {
      timeout: this._Timeout,
      method: "GET",
      headers,
      buffer: true,
      ...options
    };
    const result = await this._Hermes.request(url, reqOpts);
    if (!result?.success) {
      const error = result?.error ?? {};
      return {
        ok: false,
        body: "",
        code: error.code ?? result?.code ?? "Feed_Request_Failed",
        message: error.message ?? result?.message ?? "",
        phase: error.phase ?? result?.phase ?? "",
        retriable: error.retriable ?? result?.retriable ?? false
      };
    }
    const body = Buffer.isBuffer(result.body) ? Decode_Gbk(result.body) : String(result.body ?? "");
    return { ok: true, body, status: result.status };
  }

  Parse_Quote(marketId, code, payload) {
    const fieldList = String(payload || "").split("~");
    if (fieldList.length < 46) return null;
    const timeZone = this._Zone_Map[marketId] ?? "Asia/Shanghai";
    const ts = Ts_Of(marketId, fieldList[30], timeZone);
    const base = {
      market: marketId,
      code,
      name: fieldList[1] ?? "",
      price: Numeric(fieldList[3]),
      prevClose: Numeric(fieldList[4]),
      open: Numeric(fieldList[5]),
      high: Numeric(fieldList[33]),
      low: Numeric(fieldList[34]),
      chg: Numeric(fieldList[31]),
      pct: Numeric(fieldList[32]),
      ts,
      sessionDate: Local_Parts(timeZone, new Date(ts)).dateText,
      src: "tencent",
      stopped: false
    };
    if (marketId === "us") {
      const volume = Numeric(fieldList[36]) || Numeric(fieldList[6]);
      const amount = Numeric(fieldList[37]);
      const floatCap = Numeric(fieldList[44]) * 1e8;
      const totalCap = Numeric(fieldList[45]) * 1e8;
      if (!(totalCap > 0) || !(base.price > 0)) return null;
      return {
        ...base,
        nameEn: String(fieldList[46] ?? "").trim(),
        volume,
        amount,
        turnover: Numeric(fieldList[38]),
        pe: Numeric(fieldList[39]),
        pb: 0,
        floatCap,
        totalCap,
        high52: Numeric(fieldList[48]),
        currency: "USD"
      };
    }
    if (marketId === "hk") {
      const volume = Numeric(fieldList[36]) || Numeric(fieldList[6]);
      const amount = Numeric(fieldList[37]);
      const floatCap = Numeric(fieldList[44]) * 1e8;
      const totalCap = Numeric(fieldList[45]) * 1e8;
      if (!(base.price > 0)) return null;
      return {
        ...base,
        nameEn: String(fieldList[46] ?? "").trim(),
        volume,
        amount,
        turnover: Numeric(fieldList[38]),
        pe: Numeric(fieldList[39]),
        pb: 0,
        floatCap,
        totalCap,
        high52: Numeric(fieldList[48]),
        low52: Numeric(fieldList[49]),
        currency: "HKD",
        stopped: !(base.price > 0) || !(amount > 0)
      };
    }
    const volume = Numeric(fieldList[36]) * 100 || Numeric(fieldList[6]) * 100;
    const amount = Numeric(fieldList[37]) * 1e4;
    return {
      ...base,
      volume,
      amount,
      turnover: Numeric(fieldList[38]),
      pe: Numeric(fieldList[39]),
      pb: Numeric(fieldList[46]),
      floatCap: Numeric(fieldList[44]) * 1e8,
      totalCap: Numeric(fieldList[45]) * 1e8,
      limitUp: Numeric(fieldList[47]),
      limitDown: Numeric(fieldList[48]),
      currency: "CNY",
      stopped: !(base.price > 0) || !(amount > 0)
    };
  }

  Quote_Key_Of(marketId, code) {
    return marketId === "us" ? Prefix_Code_Us(code) : marketId === "hk" ? Prefix_Code_Hk(code) : Prefix_Code(code);
  }

  Quote_Code_Of(marketId, key) {
    if (marketId === "us") return String(key).replace(/^us/i, "").toUpperCase();
    if (marketId === "hk") {
      const raw = String(key);
      return /^hk/i.test(raw) ? "hk" + raw.slice(2).toUpperCase() : Prefix_Code_Hk(raw);
    }
    return String(key).replace(/^(sh|sz|bj)/i, "");
  }

  async Fetch_Quotes_Tencent(marketId, keyList, options = {}) {
    const signal = options?.signal ?? null;
    const batchList = Split_Batches(keyList, this._Batch);
    const quoteList = [];
    let lastError = null;
    for (let index = 0; index < batchList.length; index += this._Concurrency) {
      if (signal?.aborted) break;
      const slice = batchList.slice(index, index + this._Concurrency);
      const reqOpts = signal ? { signal } : {};
      const resultList = await Promise.all(slice.map((batch) => this.Request(Quote_Host + batch.join(","), Cn_Headers, reqOpts)));
      for (const result of resultList) {
        if (!result.ok) {
          lastError = result;
          continue;
        }
        const payloadMap = Payload_Of(result.body);
        for (const [key, payload] of payloadMap) {
          const code = this.Quote_Code_Of(marketId, key);
          const quote = this.Parse_Quote(marketId, code, payload);
          if (quote) quoteList.push(quote);
        }
      }
    }
    return { ok: quoteList.length > 0, quoteList, error: lastError };
  }

  async Fetch_Quotes_Sina(marketId, keyList, options = {}) {
    if (keyList.length === 0) return { ok: false, quoteList: [], error: null };
    const signal = options?.signal ?? null;
    const quoteList = [];
    let lastError = null;
    const reqKeyList = marketId === "us" ? keyList.map((key) => "gb_" + String(key).replace(/^us/i, "").toLowerCase()) : keyList;
    for (const batch of Split_Batches(reqKeyList, 400)) {
      if (signal?.aborted) break;
      const result = await this.Request(Sina_Quote_Host + batch.join(","), Sina_Headers, signal ? { signal } : {});
      if (!result.ok) {
        lastError = result;
        continue;
      }
      for (const line of String(result.body).split("\n")) {
        const match = line.match(/^var hq_str_([A-Za-z0-9_.]+)="([^"]*)"/);
        if (!match) continue;
        const fieldList = match[2].split(",");
        if (marketId === "cn") {
          if (fieldList.length < 32) continue;
          const price = Numeric(fieldList[3]);
          const prevClose = Numeric(fieldList[2]);
          const amount = Numeric(fieldList[9]);
          quoteList.push({
            market: "cn",
            code: match[1].slice(2),
            name: fieldList[0] ?? "",
            price,
            prevClose,
            open: Numeric(fieldList[1]),
            high: Numeric(fieldList[4]),
            low: Numeric(fieldList[5]),
            chg: Number((price - prevClose).toFixed(4)),
            pct: prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(4)) : 0,
            volume: Numeric(fieldList[8]),
            amount,
            turnover: 0,
            pe: 0,
            pb: 0,
            floatCap: 0,
            totalCap: 0,
            ts: Ts_Of("cn", String(fieldList[30] ?? "") + String(fieldList[31] ?? ""), "Asia/Shanghai"),
            sessionDate: String(fieldList[30] ?? ""),
            src: "sina",
            currency: "CNY",
            stopped: !(price > 0) || !(amount > 0)
          });
          continue;
        }
        if (marketId === "hk") {
          if (fieldList.length < 18) continue;
          const price = Numeric(fieldList[6]);
          const prevClose = Numeric(fieldList[3]);
          const dateText = String(fieldList[17] ?? "").replace(/\//g, "-");
          const timeText = String(fieldList[18] ?? "");
          quoteList.push({
            market: "hk",
            code: "hk" + String(match[1]).replace(/^hk/i, ""),
            name: fieldList[1] ?? "",
            price,
            prevClose,
            open: Numeric(fieldList[2]),
            high: Numeric(fieldList[4]),
            low: Numeric(fieldList[5]),
            chg: Numeric(fieldList[7]),
            pct: Numeric(fieldList[8]),
            volume: Numeric(fieldList[12]),
            amount: Numeric(fieldList[11]),
            turnover: 0,
            pe: 0,
            pb: 0,
            floatCap: 0,
            totalCap: 0,
            high52: Numeric(fieldList[15]),
            low52: Numeric(fieldList[16]),
            ts: Ts_Of("hk", dateText + (timeText ? " " + timeText + ":00" : ""), "Asia/Shanghai"),
            sessionDate: dateText,
            src: "sina",
            currency: "HKD",
            stopped: !(price > 0)
          });
          continue;
        }
        if (fieldList.length < 15) continue;
        const price = Numeric(fieldList[1]);
        const chg = Numeric(fieldList[4]);
        const prevClose = Number((price - chg).toFixed(4));
        const ts = Ts_Of("us", String(fieldList[3] ?? ""), "America/New_York");
        quoteList.push({
          market: "us",
          code: String(match[1]).replace(/^gb_/i, "").toUpperCase(),
          name: fieldList[0] ?? "",
          price,
          prevClose,
          open: Numeric(fieldList[5]),
          high: Numeric(fieldList[6]),
          low: Numeric(fieldList[7]),
          chg,
          pct: Numeric(fieldList[2]),
          volume: Numeric(fieldList[10]),
          amount: 0,
          turnover: 0,
          pe: Numeric(fieldList[13]),
          pb: 0,
          floatCap: 0,
          totalCap: Numeric(fieldList[12]),
          high52: Numeric(fieldList[8]),
          low52: Numeric(fieldList[9]),
          ts,
          sessionDate: Local_Parts("America/New_York", new Date(ts)).dateText,
          src: "sina",
          currency: "USD",
          stopped: !(price > 0)
        });
      }
    }
    return { ok: quoteList.length > 0, quoteList, error: lastError };
  }

  Eastmoney_Secid_List(marketId, keyList) {
    const secidList = [];
    for (const key of keyList) {
      if (marketId === "us") {
        const ticker = String(key).replace(/^us/i, "").toUpperCase();
        if (!ticker) continue;
        for (const prefix of ["105", "106", "107"]) secidList.push(prefix + "." + ticker);
        continue;
      }
      if (marketId === "hk") {
        const digits = String(key).replace(/^hk/i, "").replace(/\D/g, "").padStart(5, "0").slice(-5);
        if (digits) secidList.push("116." + digits);
        continue;
      }
      const probe = Prefix_Code(key);
      const digits = probe.replace(/^[a-z]+/i, "");
      if (digits) secidList.push((/^sh/i.test(probe) ? "1." : "0.") + digits);
    }
    return secidList;
  }

  async Fetch_Quotes_Eastmoney(marketId, keyList, options = {}) {
    const signal = options?.signal ?? null;
    const secidList = this.Eastmoney_Secid_List(marketId, keyList);
    if (secidList.length === 0) return { ok: false, quoteList: [], error: null };
    const keySet = new Set(keyList.map((key) => this.Quote_Key_Of(marketId, key)).filter(Boolean));
    const quoteMap = new Map();
    let lastError = null;
    for (const batch of Split_Batches(secidList, Eastmoney_Quote_Batch)) {
      if (signal?.aborted) break;
      let rowList = null;
      for (const base of Eastmoney_Qt_Base_List) {
        const url = base + "ulist.np/get?fltt=2&invt=2&fields=" + Eastmoney_Quote_Fields + "&secids=" + encodeURIComponent(batch.join(","));
        const result = await this.Request(url, Eastmoney_Headers, { buffer: false, ...(signal ? { signal } : {}) });
        if (!result.ok) {
          lastError = result;
          continue;
        }
        const parsed = this.Parse_Json(result.body);
        const diff = parsed?.data?.diff;
        const list = Array.isArray(diff) ? diff : diff ? Object.values(diff) : [];
        if (list.length > 0) {
          rowList = list;
          break;
        }
      }
      if (!rowList) continue;
      for (const row of rowList) {
        const marketCode = Number(row?.f13);
        const rawCode = String(row?.f12 ?? "").trim();
        if (!rawCode) continue;
        const isCn = marketCode === 0 || marketCode === 1;
        const code = marketCode === 116 ? "hk" + rawCode.padStart(5, "0") : marketId === "us" ? rawCode.toUpperCase() : rawCode;
        const price = Numeric(row.f2);
        const amount = Numeric(row.f6);
        const ts = Numeric(row.f124) > 0 ? Numeric(row.f124) * 1000 : Date.now();
        const timeZone = this._Zone_Map[marketId] ?? "Asia/Shanghai";
        const quote = {
          market: marketId,
          code,
          name: String(row.f14 ?? ""),
          price,
          prevClose: Numeric(row.f18),
          open: Numeric(row.f17),
          high: Numeric(row.f15),
          low: Numeric(row.f16),
          chg: Numeric(row.f4),
          pct: Numeric(row.f3),
          volume: Numeric(row.f5) * (isCn ? 100 : 1),
          amount,
          turnover: Numeric(row.f8),
          pe: Numeric(row.f9),
          pb: Numeric(row.f23),
          floatCap: Numeric(row.f21),
          totalCap: Numeric(row.f20),
          ts,
          sessionDate: Local_Parts(timeZone, new Date(ts)).dateText,
          src: "eastmoney",
          currency: marketId === "us" ? "USD" : marketId === "hk" ? "HKD" : "CNY",
          stopped: !(price > 0) || !(amount > 0)
        };
        const key = this.Quote_Key_Of(marketId, quote.code);
        if (!keySet.has(key)) continue;
        if (!quoteMap.has(key)) quoteMap.set(key, quote);
      }
    }
    const quoteList = [...quoteMap.values()];
    return { ok: quoteList.length > 0, quoteList, error: lastError };
  }

  async Fetch_Quotes(marketId, codeList = [], options = {}) {
    const codeTextList = [...new Set(codeList.map((code) => String(code || "").trim()).filter(Boolean))];
    if (codeTextList.length === 0) return { ok: true, quoteList: [], source: "empty" };
    const keyList = [...new Set(codeTextList.map((code) => this.Quote_Key_Of(marketId, code)).filter(Boolean))];
    const quoteMap = new Map();
    const sourceList = [];
    let missingKeyList = [...keyList];
    let lastError = null;
    const orderList = Quote_Source_Order_Map[marketId] ?? ["tencent", "eastmoney", "sina"];
    for (const source of orderList) {
      if (missingKeyList.length === 0) break;
      const result = source === "tencent" ? await this.Fetch_Quotes_Tencent(marketId, missingKeyList, options) : source === "sina" ? await this.Fetch_Quotes_Sina(marketId, missingKeyList, options) : await this.Fetch_Quotes_Eastmoney(marketId, missingKeyList, options);
      if (result.error) lastError = result.error;
      if (!result.ok || result.quoteList.length === 0) continue;
      let added = 0;
      for (const quote of result.quoteList) {
        const key = this.Quote_Key_Of(marketId, quote.code);
        if (!quoteMap.has(key)) {
          quoteMap.set(key, quote);
          added += 1;
        }
      }
      if (added > 0) sourceList.push(source);
      missingKeyList = missingKeyList.filter((key) => !quoteMap.has(key));
    }
    const quoteList = keyList.map((key) => quoteMap.get(key)).filter(Boolean);
    if (quoteList.length > 0) return { ok: true, quoteList, source: sourceList.length > 1 ? "mixed" : sourceList[0] };
    return { ok: false, quoteList: [], source: "empty", ...(lastError ? { errorCode: lastError.code, errorCategory: Classify_Feed_Error(lastError) } : {}) };
  }

  async Fetch_Index_Tencent(marketId, codeList, options = {}) {
    const signal = options?.signal ?? null;
    const keyList = codeList.map((code) => (marketId === "us" ? Prefix_Code_Us(code) : marketId === "hk" ? Prefix_Code_Hk(code) : code.toLowerCase()));
    const result = await this.Request(Index_Host + keyList.join(","), Cn_Headers, signal ? { signal } : {});
    if (!result.ok) return { ok: false, quoteList: [], errorCode: result.code, errorCategory: Classify_Feed_Error(result) };
    const quoteList = [];
    const payloadMap = Payload_Of(result.body);
    for (const [key, payload] of payloadMap) {
      const fieldList = String(payload).split("~");
      if (fieldList.length < 33) continue;
      quoteList.push({
        market: marketId,
        code: key.toUpperCase().startsWith("US") ? key.replace(/^us/i, "").toUpperCase() : key.toLowerCase().startsWith("hk") ? key : key.replace(/^(sh|sz|bj)/i, ""),
        name: fieldList[1] ?? "",
        price: Numeric(fieldList[3]),
        prevClose: Numeric(fieldList[4]),
        chg: Numeric(fieldList[31]),
        pct: Numeric(fieldList[32]),
        amount: Numeric(fieldList[37]) * (marketId === "us" ? 1 : 1e4),
        ts: Ts_Of(marketId, fieldList[30], this._Zone_Map[marketId] ?? "Asia/Shanghai"),
        src: "tencent"
      });
    }
    return { ok: quoteList.length > 0, quoteList };
  }

  async Fetch_Index_Sina(marketId, codeList, options = {}) {
    const signal = options?.signal ?? null;
    const keyList = codeList.map((code) => {
      if (marketId === "us") return "gb_" + String(code).replace(/^us/i, "").toLowerCase();
      if (marketId === "hk") return String(code).replace(/^hk/i, "hk");
      return "s_" + String(code).toLowerCase();
    });
    const result = await this.Request(Sina_Quote_Host + keyList.join(","), Sina_Headers, signal ? { signal } : {});
    if (!result.ok) return { ok: false, quoteList: [], errorCode: result.code, errorCategory: Classify_Feed_Error(result) };
    const quoteList = [];
    for (const line of String(result.body).split("\n")) {
      const match = line.match(/^var hq_str_([A-Za-z0-9_]+)="([^"]*)"/);
      if (!match) continue;
      const fieldList = match[2].split(",");
      if (marketId === "cn") {
        if (fieldList.length < 4) continue;
        const price = Numeric(fieldList[1]);
        const chg = Numeric(fieldList[2]);
        quoteList.push({
          market: "cn",
          code: match[1].replace(/^s_/i, "").replace(/^(sh|sz|bj)/i, ""),
          name: fieldList[0] ?? "",
          price,
          prevClose: Number((price - chg).toFixed(4)),
          chg,
          pct: Numeric(fieldList[3]),
          amount: Numeric(fieldList[5]),
          ts: Date.now(),
          src: "sina"
        });
        continue;
      }
      if (marketId === "hk") {
        if (fieldList.length < 9) continue;
        quoteList.push({
          market: "hk",
          code: match[1],
          name: fieldList[1] ?? "",
          price: Numeric(fieldList[6]),
          prevClose: Numeric(fieldList[3]),
          chg: Numeric(fieldList[7]),
          pct: Numeric(fieldList[8]),
          amount: Numeric(fieldList[12]),
          ts: Date.now(),
          src: "sina"
        });
        continue;
      }
      if (fieldList.length < 5) continue;
      quoteList.push({
        market: "us",
        code: match[1].replace(/^gb_/i, "").toUpperCase(),
        name: fieldList[0] ?? "",
        price: Numeric(fieldList[1]),
        prevClose: Number((Numeric(fieldList[1]) - Numeric(fieldList[4])).toFixed(4)),
        chg: Numeric(fieldList[4]),
        pct: Numeric(fieldList[2]),
        amount: 0,
        ts: Ts_Of("us", String(fieldList[3] ?? ""), "America/New_York"),
        src: "sina"
      });
    }
    return { ok: quoteList.length > 0, quoteList };
  }

  async Fetch_Index(marketId, codeList = [], options = {}) {
    if (!codeList.length) return { ok: true, quoteList: [] };
    const primary = await this.Fetch_Index_Tencent(marketId, codeList, options);
    if (primary.ok && primary.quoteList.length > 0) return primary;
    const secondary = await this.Fetch_Index_Sina(marketId, codeList, options);
    if (secondary.ok && secondary.quoteList.length > 0) return secondary;
    return { ok: false, quoteList: [], errorCode: primary.errorCode, errorCategory: primary.errorCategory };
  }

  async Fetch_Sina_Quotes(marketId, codeList = []) {
    const keyList = codeList.map((code) => this.Quote_Key_Of(marketId, code)).filter(Boolean);
    const result = await this.Fetch_Quotes_Sina(marketId, keyList, {});
    return { ok: result.ok, quoteList: result.quoteList, source: "sina" };
  }

  async Request_Clist(query, options = {}) {
    const signal = options?.signal ?? null;
    for (let attempt = 1; attempt <= Clist_Attempt; attempt += 1) {
      if (signal?.aborted) return null;
      for (const host of [Eastmoney_Host, Eastmoney_Delay_Host, Eastmoney_His_Host]) {
        const result = await this.Request(host + "?" + query, Eastmoney_Headers, { buffer: false, ...(signal ? { signal } : {}) });
        if (!result.ok) continue;
        const parsed = this.Parse_Json(result.body);
        if (parsed?.data) return parsed;
      }
      if (attempt < Clist_Attempt && !(await Sleep_Abortable(Clist_Pause_Ms * attempt, signal))) return null;
    }
    return null;
  }

  async Fetch_Us_Universe(options = {}) {
    const { limit = 300, pageSize = 100, maxPage = 4, signal = null } = options;
    const rowList = [];
    for (const marketFilter of Eastmoney_Market_List) {
      for (let page = 1; page <= maxPage; page += 1) {
        if (signal?.aborted) break;
        const query = "pn=" + page + "&pz=" + pageSize + "&po=1&np=1&fltt=2&invt=2&fid=f3&fs=" + encodeURIComponent(marketFilter) + "&fields=" + Eastmoney_Field_List;
        const parsed = await this.Request_Clist(query, { signal });
        if (!parsed) break;
        const diff = parsed?.data?.diff;
        const itemList = Array.isArray(diff) ? diff : diff ? Object.values(diff) : [];
        if (itemList.length === 0) break;
        for (const item of itemList) rowList.push(item);
        const total = Number(parsed?.data?.total) || 0;
        if (page * pageSize >= total) break;
      }
    }
    const seen = new Set();
    const uniqueList = [];
    for (const row of rowList) {
      const code = String(row?.f12 ?? "").toUpperCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      uniqueList.push(row);
    }
    const sorted = uniqueList.sort((left, right) => Numeric(right.f20) - Numeric(left.f20)).slice(0, Math.max(1, limit));
    const instrumentList = sorted
      .filter((row) => Numeric(row.f20) > 0 && Numeric(row.f2) > 0)
      .map((row) => ({
        market: "us",
        code: String(row.f12 ?? "").toUpperCase(),
        name: String(row.f14 ?? ""),
        nameEn: String(row.f14 ?? ""),
        currency: "USD",
        sector: String(row.f100 ?? "").trim() || "其他",
        industry: String(row.f100 ?? "").trim() || "其他",
        exch: "us",
        status: "open"
      }));
    const classified = instrumentList.filter((instrument) => instrument.sector !== "其他").length;
    return { ok: instrumentList.length > 0 && classified > 0, instrumentList, total: uniqueList.length, classified };
  }

  async Fetch_Hk_Universe(options = {}) {
    const eastmoney = await this.Fetch_Hk_Universe_Eastmoney(options);
    if (eastmoney.ok) return eastmoney;
    return this.Fetch_Hk_Universe_Sina(options);
  }

  async Fetch_Hk_Universe_Eastmoney(options = {}) {
    const { limit = 300, pageSize = 100, maxPage = 4 } = options;
    const rowList = [];
    for (let page = 1; page <= maxPage; page += 1) {
      const query = "pn=" + page + "&pz=" + pageSize + "&po=1&np=1&fltt=2&invt=2&fid=f20&fs=" + encodeURIComponent(Hk_Universe_Query) + "&fields=" + Hk_Universe_Fields;
      const parsed = await this.Request_Clist(query);
      if (!parsed) break;
      const diff = parsed?.data?.diff;
      const itemList = Array.isArray(diff) ? diff : diff ? Object.values(diff) : [];
      if (itemList.length === 0) break;
      for (const item of itemList) rowList.push(item);
      const total = Number(parsed?.data?.total) || 0;
      if (page * pageSize >= total) break;
    }
    const seen = new Set();
    const uniqueList = [];
    for (const row of rowList) {
      const code = String(row?.f12 ?? "").trim();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      uniqueList.push(row);
    }
    const sorted = uniqueList.sort((left, right) => Numeric(right.f20) - Numeric(left.f20)).slice(0, Math.max(1, limit));
    const instrumentList = sorted
      .filter((row) => Numeric(row.f20) > 0 && !String(row.f14 ?? "").trim().endsWith("-R"))
      .map((row) => ({
        market: "hk",
        code: "hk" + String(row.f12 ?? "").trim(),
        name: String(row.f14 ?? "").trim(),
        nameEn: "",
        currency: "HKD",
        sector: String(row.f100 ?? "").trim() || "其他",
        industry: String(row.f100 ?? "").trim() || "其他",
        exch: "hk",
        status: "open"
      }));
    return { ok: instrumentList.length > 0, instrumentList, total: uniqueList.length, source: "eastmoney" };
  }

  async Fetch_Hk_Universe_Sina(options = {}) {
    const { limit = 300, pageSize = Sina_Hk_Page_Size, maxPage = Sina_Hk_Max_Page, signal = null } = options;
    const size = Math.min(Sina_Hk_Page_Size, Math.max(1, Number(pageSize) || Sina_Hk_Page_Size));
    const cap = Math.max(1, Number(maxPage) || Sina_Hk_Max_Page);
    const rowList = [];
    for (let page = 1; page <= cap; page += 1) {
      if (signal?.aborted) break;
      const url = Sina_Hk_List_Host + "?page=" + page + "&num=" + size + "&sort=amount&asc=0&node=" + encodeURIComponent(Sina_Hk_Node) + "&_s_r_a=page";
      let itemList = null;
      for (let attempt = 1; attempt <= Hk_List_Attempt; attempt += 1) {
        const result = await this.Request(url, Sina_Headers, { buffer: false, ...(signal ? { signal } : {}) });
        itemList = result.ok ? this.Parse_Json(result.body) : null;
        if (Array.isArray(itemList) && itemList.length > 0) break;
        if (attempt < Hk_List_Attempt && !(await Sleep_Abortable(800 * attempt, signal))) break;
      }
      if (!Array.isArray(itemList) || itemList.length === 0) break;
      for (const item of itemList) rowList.push(item);
      if (itemList.length < size) break;
    }
    const seen = new Set();
    const uniqueList = [];
    for (const row of rowList) {
      const code = String(row?.symbol ?? "").trim().toUpperCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      uniqueList.push(row);
    }
    const sorted = uniqueList.sort((left, right) => Numeric(right.amount) - Numeric(left.amount)).slice(0, Math.max(1, limit));
    const instrumentList = sorted
      .filter((row) => {
        const name = String(row?.name ?? "").trim();
        return name && !name.endsWith("-R");
      })
      .map((row) => ({
        market: "hk",
        code: Prefix_Code_Hk(row.symbol),
        name: String(row.name ?? "").trim(),
        nameEn: String(row.engname ?? "").trim(),
        currency: "HKD",
        sector: "",
        industry: "",
        exch: "hk",
        status: "open"
      }));
    return { ok: instrumentList.length > 0, instrumentList, total: uniqueList.length, source: "sina" };
  }

  async Fetch_Us_Universe_Nasdaq(options = {}) {
    const { limit = 300, maxAttempts = 2, signal = null } = options;
    const url = Nasdaq_Screener_Host + "?tableonly=true&limit=10000&offset=0&download=true";
    let result = { ok: false, body: "" };
    for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt += 1) {
      if (signal?.aborted) break;
      result = await this.Request(url, Nasdaq_Headers, {
        buffer: false,
        timeout: Math.max(this._Timeout * 2, 15000),
        maxBodyBytes: 10 * 1024 * 1024,
        ...(signal ? { signal } : {})
      });
      if (result.ok) break;
      if (attempt < Math.max(1, maxAttempts) && !(await Sleep_Abortable(1200 * attempt, signal))) break;
    }
    if (!result.ok) {
      return { ok: false, instrumentList: [], total: 0, source: "nasdaq", errorCode: result.code, errorCategory: Classify_Feed_Error(result) };
    }
    const parsed = this.Parse_Json(result.body);
    const rowList = Array.isArray(parsed?.data?.rows) ? parsed.data.rows : [];
    const sorted = rowList
      .map((row) => ({
        code: String(row?.symbol ?? "").toUpperCase(),
        name: String(row?.name ?? ""),
        totalCap: Numeric(row?.marketCap),
        sector: String(row?.sector ?? "").trim(),
        industry: String(row?.industry ?? "").trim()
      }))
      .filter((row) => row.code && row.totalCap > 0)
      .sort((left, right) => right.totalCap - left.totalCap)
      .slice(0, Math.max(1, limit));
    const instrumentList = sorted.map((row) => ({
      market: "us",
      code: row.code,
      name: row.name,
      nameEn: row.name,
      currency: "USD",
      sector: row.sector || row.industry || "",
      industry: row.industry || row.sector || "",
      exch: "us",
      status: "open"
    }));
    return { ok: instrumentList.length > 0, instrumentList, total: rowList.length, source: "nasdaq" };
  }

  async Fetch_Sina_Industry() {
    const result = await this.Request(Sina_Industry_Host, Sina_Headers);
    if (!result.ok) return { ok: false, sectorList: [], source: "sina" };
    const start = result.body.indexOf("{");
    const end = result.body.lastIndexOf("}");
    if (start < 0 || end <= start) return { ok: false, sectorList: [], source: "sina" };
    const parsed = this.Parse_Json(result.body.slice(start, end + 1));
    const sectorList = Object.entries(parsed ?? {})
      .map(([key, record], index) => {
        const fieldList = String(record ?? "").split(",");
        return {
          market: "cn",
          name: String(fieldList[1] ?? "").trim(),
          code: String(fieldList[0] ?? key).trim(),
          order_no: index,
          color: "",
          count: Numeric(fieldList[2]),
          pct: Numeric(fieldList[5])
        };
      })
      .filter((item) => item.name && item.code);
    return { ok: sectorList.length > 0, sectorList, source: "sina" };
  }

  async Fetch_Sina_Board_Members(nodeCode, options = {}) {
    const { maxPage = 6 } = options;
    if (!nodeCode) return { ok: false, codeList: [], source: "sina" };
    const codeMap = new Map();
    for (let page = 1; page <= maxPage; page += 1) {
      const url = Sina_Node_Host + "?page=" + page + "&num=" + Sina_Page_Size + "&sort=symbol&asc=1&node=" + encodeURIComponent(nodeCode);
      const result = await this.Request(url, Sina_Headers, { buffer: false });
      if (!result.ok) break;
      const itemList = this.Parse_Json(result.body);
      if (!Array.isArray(itemList) || itemList.length === 0) break;
      for (const item of itemList) {
        const code = String(item?.code ?? "").trim() || String(item?.symbol ?? "").replace(/^[a-z]+/i, "");
        if (!/^\d{6}$/.test(code) || codeMap.has(code)) continue;
        codeMap.set(code, { code, name: String(item?.name ?? "").trim() });
      }
      if (itemList.length < Sina_Page_Size) break;
    }
    return { ok: codeMap.size > 0, codeList: [...codeMap.values()], source: "sina" };
  }

  async Fetch_Sina_Universe(options = {}) {
    const { maxPage = 80 } = options;
    const result = await this.Fetch_Sina_Board_Members(Sina_Hs_Node, { maxPage });
    return { ok: result.ok, codeList: result.codeList, source: "sina" };
  }

  Parse_Json(text) {
    const raw = String(text ?? "").trim();
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      const start = raw.search(/[\[{]/);
      if (start < 0) return null;
      const end = Math.max(raw.lastIndexOf("}"), raw.lastIndexOf("]"));
      if (end <= start) return null;
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
  }

  async Fetch_Sw_Industry() {
    const url = Sw_Current_Base + encodeURIComponent("一级行业") + "&page=1&page_size=100";
    const result = await this.Request(url, Sw_Headers, { buffer: false });
    if (!result.ok) return { ok: false, sectorList: [] };
    const parsed = this.Parse_Json(result.body);
    const dataList = parsed?.data?.results ?? parsed?.data?.list ?? parsed?.data ?? parsed?.results ?? [];
    const itemList = Array.isArray(dataList) ? dataList : [];
    const sectorList = itemList
      .map((item, index) => {
        const code = String(item.swindexcode ?? item.indexcode ?? item.code ?? item.swcode ?? "").trim();
        const name = String(item.swindexname ?? item.indexname ?? item.name ?? item.l3 ?? "").trim();
        const prevClose = Numeric(item.l4);
        const latest = Numeric(item.l6);
        const pct = prevClose > 0 ? Number((((latest - prevClose) / prevClose) * 100).toFixed(4)) : 0;
        return { market: "cn", name, code, order_no: index, color: "", pct };
      })
      .filter((item) => item.name && item.code);
    return { ok: sectorList.length > 0, sectorList };
  }

  async Fetch_Sw_Components(indexCode) {
    const url = Sw_Detail_Base + encodeURIComponent(indexCode) + "&page=1&page_size=10000";
    const result = await this.Request(url, Sw_Headers, { buffer: false });
    if (!result.ok) return { ok: false, codeList: [] };
    const parsed = this.Parse_Json(result.body);
    const dataList = parsed?.data?.results ?? parsed?.data?.list ?? parsed?.data ?? parsed?.results ?? [];
    const itemList = Array.isArray(dataList) ? dataList : [];
    return {
      ok: itemList.length > 0,
      codeList: itemList
        .map((item) => ({ code: String(item.stockcode ?? item.code ?? "").trim(), name: String(item.stockname ?? item.name ?? "").trim() }))
        .filter((item) => item.code)
    };
  }

  async Fetch_KLine_Sina(code, scale, count) {
    const symbol = Prefix_Code(code);
    if (!symbol) return [];
    const barCount = Math.max(1, Math.round(Number(count) || KLine_Count_Default));
    const barScale = Math.max(1, Math.round(Number(scale) || KLine_Day_Default));
    const url = Sina_Kline_Host + "?symbol=" + symbol + "&scale=" + barScale + "&ma=no&datalen=" + barCount;
    const result = await this.Request(url, Sina_Headers, { buffer: false });
    if (!result.ok) return [];
    const parsed = this.Parse_Json(result.body);
    const itemList = Array.isArray(parsed) ? parsed : [];
    return itemList
      .map((item) => ({
        day: String(item?.day ?? ""),
        open: Numeric(item?.open),
        high: Numeric(item?.high),
        low: Numeric(item?.low),
        close: Numeric(item?.close),
        volume: Numeric(item?.volume) / 100
      }))
      .filter((item) => item.day && item.close > 0);
  }

  async Fetch_KLine_Us(code, count) {
    const ticker = String(code ?? "").replace(/^us/i, "").replace(/\..*$/, "").toUpperCase();
    if (!ticker) return [];
    const barCount = Math.max(1, Math.round(Number(count) || KLine_Count_Default));
    let rowList = null;
    for (const factor of KLine_Us_Window_List) {
      const windowDay = Math.round(barCount * factor) + 20;
      const toText = Day_Text(new Date());
      const fromText = Day_Text(new Date(Date.now() - windowDay * 86400000));
      const url = Nasdaq_History_Host + encodeURIComponent(ticker) + "/historical?assetclass=stocks&fromdate=" + fromText + "&limit=" + Math.min(barCount + 20, 9999) + "&todate=" + toText;
      for (let attempt = 0; attempt < KLine_Us_Attempt; attempt += 1) {
        const result = await this.Request(url, Nasdaq_Headers, { buffer: false, timeout: KLine_Us_Timeout_Ms });
        if (!result.ok) continue;
        const parsed = this.Parse_Json(result.body);
        const rows = parsed?.data?.tradesTable?.rows;
        if (Array.isArray(rows) && rows.length > 0) {
          rowList = rows;
          break;
        }
      }
      if (rowList) break;
    }
    if (!rowList) return [];
    return rowList
      .map((row) => ({
        day: Us_Date_Text(row?.date),
        open: Numeric(row?.open),
        high: Numeric(row?.high),
        low: Numeric(row?.low),
        close: Numeric(row?.close),
        volume: Numeric(row?.volume) / 100
      }))
      .filter((item) => item.day && item.close > 0)
      .sort((left, right) => (left.day < right.day ? -1 : 1))
      .slice(-barCount);
  }

  async Fetch_KLine_Hk(code, count) {
    const symbol = Prefix_Code_Hk(code);
    if (!symbol) return [];
    const barCount = Math.max(1, Math.round(Number(count) || KLine_Count_Default));
    const url = Hk_KLine_Host + "?param=" + symbol + ",day,,," + barCount + ",qfq";
    const result = await this.Request(url, Cn_Headers, { buffer: false, timeout: KLine_Hk_Timeout_Ms });
    if (!result.ok) return [];
    const parsed = this.Parse_Json(result.body);
    const bucket = parsed?.data?.[symbol] ?? {};
    const rowList = Array.isArray(bucket.qfqday) ? bucket.qfqday : Array.isArray(bucket.day) ? bucket.day : [];
    return rowList
      .map((row) => ({
        day: String(row?.[0] ?? "").slice(0, 10),
        open: Numeric(row?.[1]),
        high: Numeric(row?.[3]),
        low: Numeric(row?.[4]),
        close: Numeric(row?.[2]),
        volume: Numeric(row?.[5])
      }))
      .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.day) && item.close > 0)
      .sort((left, right) => (left.day < right.day ? -1 : 1))
      .slice(-barCount);
  }

  async Fetch_KLine_Tencent(marketId, code, scale, count) {
    const barCount = Math.max(1, Math.round(Number(count) || KLine_Count_Default));
    const periodMap = { 1: "m1", 5: "m5", 15: "m15", 30: "m30", 60: "m60", 240: "day" };
    const period = periodMap[Number(scale)] ?? "day";
    let symbolList = [];
    if (marketId === "us") {
      const raw = String(code ?? "").trim().replace(/^us/i, "").toUpperCase();
      if (!raw) return [];
      symbolList = raw.includes(".") ? ["us" + raw] : ["us" + raw + ".OQ", "us" + raw + ".N", "us" + raw + ".A", "us" + raw];
    } else if (marketId === "hk") {
      const symbol = Prefix_Code_Hk(code);
      if (symbol) symbolList = [symbol];
    } else {
      const symbol = Prefix_Code(code);
      if (symbol) symbolList = [symbol];
    }
    for (const symbol of symbolList) {
      const url = Tencent_FqKLine_Host + "?param=" + symbol + "," + period + ",,," + barCount + ",qfq";
      const result = await this.Request(url, Cn_Headers, { buffer: false });
      if (!result.ok) continue;
      const parsed = this.Parse_Json(result.body);
      const bucket = parsed?.data?.[symbol] ?? Object.values(parsed?.data ?? {})[0] ?? {};
      const rowList = Array.isArray(bucket.qfqday)
        ? bucket.qfqday
        : Array.isArray(bucket.day)
          ? bucket.day
          : Array.isArray(bucket.qfqweek)
            ? bucket.qfqweek
            : Array.isArray(bucket.week)
              ? bucket.week
              : Array.isArray(bucket.qfqmonth)
                ? bucket.qfqmonth
                : Array.isArray(bucket.month)
                  ? bucket.month
                  : [];
      const barList = rowList
        .map((row) => ({
          day: String(row?.[0] ?? "").slice(0, 16),
          open: Numeric(row?.[1]),
          close: Numeric(row?.[2]),
          high: Numeric(row?.[3]),
          low: Numeric(row?.[4]),
          volume: Numeric(row?.[5])
        }))
        .filter((item) => item.day && item.close > 0)
        .sort((left, right) => (left.day < right.day ? -1 : 1))
        .slice(-barCount);
      if (barList.length > 0) return barList;
    }
    return [];
  }

  async Fetch_KLine(marketId, code, options = {}) {
    const { scale = KLine_Day_Default, count = KLine_Count_Default } = options;
    const sourceList =
      marketId === "us"
        ? [() => this.Fetch_KLine_Us(code, count), () => this.Fetch_KLine_Tencent(marketId, code, scale, count)]
        : marketId === "hk"
          ? [() => this.Fetch_KLine_Hk(code, count), () => this.Fetch_KLine_Tencent(marketId, code, scale, count)]
          : [() => this.Fetch_KLine_Sina(code, scale, count), () => this.Fetch_KLine_Tencent(marketId, code, scale, count)];
    for (const load of sourceList) {
      const barList = await load();
      if (barList.length > 0) return { ok: true, barList };
    }
    return { ok: false, barList: [] };
  }

  async Fetch_Detail_Quote_Eastmoney(marketId, code) {
    const keyList = [this.Quote_Key_Of(marketId, code)].filter(Boolean);
    const secidList = this.Eastmoney_Secid_List(marketId, keyList);
    if (secidList.length === 0) return null;
    const timeZone = this._Zone_Map[marketId] ?? "Asia/Shanghai";
    for (const secid of secidList) {
      for (const base of Eastmoney_Qt_Base_List) {
        const url = base + "stock/get?secid=" + encodeURIComponent(secid) + "&fltt=2&invt=2&fields=" + Eastmoney_Detail_Fields;
        const result = await this.Request(url, Eastmoney_Headers, { buffer: false });
        if (!result.ok) continue;
        const data = this.Parse_Json(result.body)?.data;
        if (!data || data.f43 === undefined || data.f57 === undefined) continue;
        const price = Numeric(data.f43);
        if (!(price > 0)) continue;
        const prevClose = Numeric(data.f60);
        const high = Numeric(data.f44);
        const low = Numeric(data.f45);
        const local = Local_Parts(timeZone, new Date());
        const rawCode = String(data.f57 ?? "").trim();
        const codeText = marketId === "us" ? rawCode.toUpperCase() : marketId === "hk" ? "hk" + rawCode.padStart(5, "0") : rawCode;
        const volume = Numeric(data.f47);
        const amount = Numeric(data.f48);
        return {
          market: marketId,
          name: String(data.f58 ?? ""),
          enName: String(data.f58 ?? ""),
          code: codeText,
          price,
          prevClose,
          open: Numeric(data.f46),
          time: local.dateText + " " + local.timeText,
          chg: Numeric(data.f169),
          pct: Numeric(data.f170),
          high,
          low,
          volume,
          amount,
          turnover: Numeric(data.f168),
          pe: Numeric(data.f162),
          pb: Numeric(data.f167),
          amplitude: Numeric(data.f171) || (prevClose > 0 ? ((high - low) / prevClose) * 100 : 0),
          floatCapYi: Numeric(data.f117) / 1e8,
          totalCapYi: Numeric(data.f116) / 1e8,
          high52: Numeric(data.f51),
          low52: Numeric(data.f52),
          avgPrice: volume > 0 ? amount / volume : price,
          currency: marketId === "us" ? "USD" : marketId === "hk" ? "HKD" : "CNY"
        };
      }
    }
    return null;
  }

  async Fetch_Calendar(marketId, profile = {}) {
    if (marketId === "us") {
      const now = new Date();
      const year = now.getUTCFullYear();
      const holidaySet = new Set([...Us_Holiday_Set(year), ...Us_Holiday_Set(year + 1), ...Us_Holiday_Set(year - 1)]);
      const dayList = [];
      const cursor = new Date(Date.UTC(year - 1, 11, 1));
      for (let step = 0; step < Calendar_Day_Count; step += 1) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        const dateText = Day_Text(cursor);
        const weekday = Weekday_Of(dateText);
        if (weekday === 0 || weekday === 6) continue;
        if (holidaySet.has(dateText)) continue;
        dayList.push({ tradingDate: dateText, isOpen: true });
      }
      return { ok: dayList.length > 0, dayList, source: "rule" };
    }
    if (marketId === "hk") {
      const barList = await this.Fetch_KLine_Hk(profile?.indexCode || "hkHSI", Calendar_Day_Count);
      const dayList = barList.map((item) => ({ tradingDate: item.day, isOpen: true }));
      return { ok: dayList.length > 0, dayList, source: "tencent" };
    }
    const symbol = profile?.indexCode === "sh000002" ? "sh000001" : profile?.indexCode ?? "sh000001";
    const url = Sina_Kline_Host + "?symbol=" + symbol + "&scale=240&ma=no&datalen=" + Calendar_Day_Count;
    const result = await this.Request(url, Sina_Headers, { buffer: false });
    if (!result.ok) return { ok: false, dayList: [], source: "sina" };
    const parsed = this.Parse_Json(result.body);
    const itemList = Array.isArray(parsed) ? parsed : [];
    const dayList = itemList
      .map((item) => String(item?.day ?? "").slice(0, 10))
      .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
      .map((day) => ({ tradingDate: day, isOpen: true }));
    return { ok: dayList.length > 0, dayList, source: "sina" };
  }
}

export { Split_Batches, Prefix_Code, Prefix_Code_Us, Prefix_Code_Hk, Us_Holiday_Set, Numeric, Classify_Feed_Error };

export default { Feed };
