import { Unseal_Text } from "../infra/Calypso.js";
import { Classify_Risk } from "../argus/Risk.js";
import { Local_Parts } from "./Session.js";

const Search_Url = Unseal_Text(["H7goIKKu8k5XOj57BdJOFR7f8G5WThP", "UfTmZN_lUsebTaJ8HM_aczmq0gz61jG", "hL0K2ylAHTqwOCp2fVjxAuMgStgdOY"]);
const Tencent_Url = Unseal_Text(["IIdRXaJiOIj", "zcF0jWzDazF", "F7CAZfzPkT"]);
const Val_Url = Unseal_Text(["IYa7DAaw8LkMdRJ_Bi_HRJnutXNAZF", "0DVTsooYKoE6TJGle5-kPHxM_4I7mA", "Tj3Pba4BI0sNyuzzFxfK7bek9ACqTw"]);
const Val_Backup_Url = Unseal_Text(["IoWety6fqKYiPhTbh1UBhsisRDGb", "sRAccqGVPzBXhUSFlHEcvSKuZCHf", "jWS0wXr4FUGHtoxnH9iEkyZb2pa-"]);
const Ping_Url = Unseal_Text(["I4QR7g-33f2YJ3ODR1ZA", "L7LbECrxiRXMF7w-AwKP", "mmLVsnkjsu4K4zsdFg"]);
const Lsjz_Url = Unseal_Text(["JINu1fuLAim3Qe4ByN5", "DLfHgyAefXx5jt8AgMA", "w3lVCB0bHbQEGaXe4"]);
const F10_Url = Unseal_Text(["JYIucNBpqIOOoRAp44GwFtpx", "tBzsf2sk8YGLYsBVRtZWWGfw", "i6kkIeFkqdIwBYKeD48mZa7L"]);
const Rank_Url = Unseal_Text(["JoHJYE8LU_SLrA7fjaDJRiV", "sMT5_tKalEHDditA2QzVkYP", "EcVKNiSLFSdeFUCxaCWZ8"]);
const Ref_F10 = Unseal_Text(["J4C-7gWzgkgCIhc", "4djK2m98rp9lMVe", "PePO5LS2mjvlQ"]);
const Ref_Jjjz = Unseal_Text(["KI_M5si4wqvcJv20Y", "5lmOEPqI0fMgFbS2I", "vZyf84UlaQywzXKQ"]);
const Ref_Ccmx = Unseal_Text(["KY7gQBrlFEWwr4R28", "VefKzcc_02dIVMziX", "0WQO1q5UZQvy3uEA"]);
const Ref_Rank = Unseal_Text(["Ko3uPb89bVSk7ygVaPs5f19", "anqlX9FPlEoP2KulG-YktWq", "NRKXaobX59_MDHWSXrjBc"]);
const Jbgk_Url = Unseal_Text(["K4yWxOJeZ9-EGLAEu", "azxXGshs-KzpSie4F", "ucLTnA6801Gw1_4g"]);

const Source_Spec_List = [
  { id: "eastmoney_search", label: "天天基金搜索", capability: "search", priority: 1, timeoutMs: 8000, maxBytes: 65536 },
  { id: "tencent_fund", label: "腾讯基金行情", capability: "quote", priority: 1, timeoutMs: 8000, maxBytes: 65536 },
  { id: "eastmoney_valuation", label: "天天基金估值", capability: "estimate", priority: 1, timeoutMs: 8000, maxBytes: 65536 },
  { id: "eastmoney_valuation_backup", label: "天天基金估值备域", capability: "estimate", priority: 2, timeoutMs: 8000, maxBytes: 65536 },
  { id: "eastmoney_pingzhong", label: "天天基金档案", capability: "history", priority: 1, timeoutMs: 12000, maxBytes: 1048576 },
  { id: "eastmoney_lsjz", label: "天天基金历史净值", capability: "history_backup", priority: 2, timeoutMs: 8000, maxBytes: 131072 },
  { id: "eastmoney_f10", label: "天天基金披露", capability: "disclosure", priority: 1, timeoutMs: 10000, maxBytes: 262144 },
  { id: "eastmoney_rank", label: "天天基金排行", capability: "rank", priority: 1, timeoutMs: 10000, maxBytes: 131072 }
];

const Source_Map = Object.fromEntries(Source_Spec_List.map((spec) => [spec.id, spec]));
const Source_Default_Timeout_Ms = 8000;
const Source_Default_Max_Bytes = 131072;
const Batch_Max = 20;
const Backoff_List = [30 * 1000, 2 * 60 * 1000, 10 * 60 * 1000, 30 * 60 * 1000];
const Blocked_Cooldown_Ms = 30 * 60 * 1000;

const Numeric_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

const Text_Of = (value) => String(value ?? "").trim();

const Decode_Gbk = (buffer) => {
  try {
    return new TextDecoder("gbk").decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
};

const Decode_Response = (buffer, headers = {}, keepBuffer = false) => {
  if (keepBuffer) return buffer;
  const contentType = String(headers?.["content-type"] ?? headers?.["Content-Type"] ?? "");
  if (/gbk|gb2312|gb18030/i.test(contentType)) return Decode_Gbk(buffer);
  return new TextDecoder("utf-8").decode(buffer);
};

const Strip_Html = (text = "") =>
  String(text ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

const Chunk = (list = [], size = Batch_Max) => {
  const output = [];
  for (let index = 0; index < list.length; index += size) output.push(list.slice(index, index + size));
  return output;
};

const Var_Text = (script = "", name = "") => {
  const match = new RegExp("var\\s+" + name + "\\s*=\\s*\"([^\"]*)\"").exec(script);
  return match ? match[1] : "";
};

const Var_Json = (script = "", name = "", fallback = null) => {
  const match = new RegExp("var\\s+" + name + "\\s*=\\s*([\\s\\S]*?);").exec(script);
  if (!match) return fallback;
  try {
    return JSON.parse(match[1]);
  } catch {
    return fallback;
  }
};

const Shares_Position_Of = (script = "") => {
  const series = Var_Json(script, "Data_fundSharesPositions", []);
  const last = Array.isArray(series) && series.length > 0 ? series[series.length - 1] : null;
  return Array.isArray(last) ? Numeric_Or_Null(last[1]) : null;
};

const Parse_Period_Rank = (body = "") => {
  const output = [];
  for (const block of String(body ?? "").matchAll(/<ul>([\s\S]*?)<\/ul>/gi)) {
    const html = block[1];
    const titleMatch = /class=['"]title['"]>([^<]*)</i.exec(html);
    const title = titleMatch ? Strip_Html(titleMatch[1]) : "";
    if (!title) continue;
    const torList = [...html.matchAll(/class=['"]tor[^'"]*['"]>([^<]*)</gi)].map((match) => Strip_Html(match[1]));
    const rankMatch = /class=['"]tlpm['"]>([\s\S]*?)<\/li>/i.exec(html);
    const rankText = rankMatch ? Strip_Html(rankMatch[1]).replace(/\s+/g, "") : "";
    const [rankRaw, totalRaw] = rankText.split("|");
    const quartileMatch = /class=['"]sifen['"]>([^<]*)</i.exec(html);
    output.push({
      title,
      pct: torList[0] || "",
      rank: Numeric_Or_Null(rankRaw),
      total: Numeric_Or_Null(totalRaw),
      quartile: quartileMatch ? Strip_Html(quartileMatch[1]) : ""
    });
  }
  return output;
};

const Parse_Table = (html = "") => {
  const tableMatch = /<table[\s\S]*?<\/table>/i.exec(String(html ?? ""));
  const source = tableMatch ? tableMatch[0] : String(html ?? "");
  const headerMatch = /<tr[\s\S]*?<\/tr>/i.exec(source);
  const headerList = [];
  if (headerMatch) {
    for (const cell of headerMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)) headerList.push(Strip_Html(cell[1]));
  }
  const rowList = [];
  for (const row of source.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cellList = [];
    for (const cell of row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)) cellList.push(Strip_Html(cell[1]));
    if (cellList.length > 0) rowList.push(cellList);
  }
  return { headers: headerList, rows: rowList };
};

export function Feed(ctx = {}) {
  const { Hermes = null, Hades = null, DocHub = null, timeoutMs = Source_Default_Timeout_Ms, maxBodyBytes = Source_Default_Max_Bytes } = ctx;
  const health = new Map();
  const flight = new Map();
  const stats = { requests: 0, bytes: 0, failures: 0 };

  const Health_Key = (sourceId, capability) => String(sourceId) + "|" + String(capability);

  const Health_Get = (sourceId, capability) => {
    const key = Health_Key(sourceId, capability);
    if (!health.has(key)) health.set(key, { source_id: sourceId, capability, state: "ok", fail_count: 0, last_ok_at: 0, last_fail_at: 0, next_retry_at: 0, last_error: "", latency_ms: 0 });
    return health.get(key);
  };

  const Can_Try = (sourceId, capability, now = Date.now()) => {
    const entry = Health_Get(sourceId, capability);
    return entry.next_retry_at <= now && entry.state !== "retired";
  };

  const Record_Ok = (sourceId, capability, latencyMs = 0) => {
    const entry = Health_Get(sourceId, capability);
    entry.state = "ok";
    entry.fail_count = 0;
    entry.last_ok_at = Date.now();
    entry.next_retry_at = 0;
    entry.last_error = "";
    entry.latency_ms = latencyMs;
  };

  const Record_Fail = (sourceId, capability, reason = "", blocked = false) => {
    const entry = Health_Get(sourceId, capability);
    entry.fail_count += 1;
    entry.state = blocked ? "blocked" : "degraded";
    entry.last_fail_at = Date.now();
    entry.last_error = String(reason ?? "");
    const delay = blocked ? Blocked_Cooldown_Ms : Backoff_List[Math.min(entry.fail_count - 1, Backoff_List.length - 1)];
    entry.next_retry_at = Date.now() + delay;
    stats.failures += 1;
  };

  const Once = (key, task) => {
    if (flight.has(key)) return flight.get(key);
    const promise = Promise.resolve().then(task).finally(() => {
      if (flight.get(key) === promise) flight.delete(key);
    });
    flight.set(key, promise);
    return promise;
  };

  const Request = async (sourceId, capability, url, options = {}) => {
    const spec = Source_Map[sourceId] ?? {};
    const startedAt = Date.now();
    const headerMap = { ...(options.headers ?? {}) };
    if (options.referer) headerMap.Referer = String(options.referer);
    const requestOptions = {
      method: "GET",
      timeout: Math.max(1000, Number(options.timeoutMs ?? timeoutMs ?? spec.timeoutMs ?? Source_Default_Timeout_Ms)),
      max_body_bytes: Math.max(1024, Number(options.maxBodyBytes ?? maxBodyBytes ?? spec.maxBytes ?? Source_Default_Max_Bytes)),
      buffer: options.buffer === true,
      signal: options.signal,
      headers: headerMap
    };
    if (options.etag) requestOptions.etag = options.etag;
    if (options.lastModified) requestOptions.lastModified = options.lastModified;
    if (typeof Hermes?.request !== "function") {
      Record_Fail(sourceId, capability, "no_hermes");
      return { ok: false, code: "E_FD_Source", error: "网络客户端不可用" };
    }
    stats.requests += 1;
    let result = null;
    try {
      result = await Hermes.request(url, requestOptions);
    } catch (err) {
      Record_Fail(sourceId, capability, err?.code ?? err?.message ?? "request");
      return { ok: false, code: err?.code ?? "E_FD_Source", error: String(err?.message ?? err), latencyMs: Date.now() - startedAt };
    }
    const latencyMs = Date.now() - startedAt;
    if (!result?.success) {
      const status = Number(result?.status) || 0;
      const text = result?.body ? (Buffer.isBuffer(result.body) ? Decode_Gbk(result.body) : String(result.body)) : "";
      const verdict = Classify_Risk(status, text, result?.headers ?? {}, { signatureLimit: 30000, emptyShell: false });
      const blocked = Boolean(verdict?.blocked) || status === 403 || status === 429 || status === 503;
      const code = blocked ? "E_FD_Challenge" : status >= 400 ? "E_FD_Source" : "E_FD_Timeout";
      Record_Fail(sourceId, capability, code, blocked);
      return { ok: false, code, status, error: result?.error?.message ?? result?.message ?? "", latencyMs };
    }
    const body = Buffer.isBuffer(result.body) ? Decode_Response(result.body, result.headers ?? {}, options.buffer === true) : String(result.body ?? "");
    const textBody = Buffer.isBuffer(body) ? Decode_Gbk(body) : body;
    const successVerdict = Classify_Risk(Number(result.status) || 200, textBody, result?.headers ?? {}, { signatureLimit: 30000, emptyShell: false });
    if (successVerdict?.blocked) {
      Record_Fail(sourceId, capability, "E_FD_Challenge", true);
      return { ok: false, code: "E_FD_Challenge", status: result.status, error: "challenge", latencyMs };
    }
    if (typeof body === "string") stats.bytes += Buffer.byteLength(body);
    else if (Buffer.isBuffer(body)) stats.bytes += body.length;
    Record_Ok(sourceId, capability, latencyMs);
    return { ok: true, body, status: result.status, headers: result.headers ?? {}, notModified: result.notModified === true, latencyMs };
  };

  const Fetch_Search = async (keyword = "", options = {}) => {
    const text = Text_Of(keyword);
    if (!text) return [];
    const key = "search:" + text;
    return Once(key, async () => {
      const url = Search_Url + "?m=1&key=" + encodeURIComponent(text);
      const result = await Request("eastmoney_search", "search", url, { signal: options.signal });
      if (!result.ok) return [];
      let payload = null;
      try {
        payload = JSON.parse(result.body);
      } catch {
        Record_Fail("eastmoney_search", "search", "parse");
        return [];
      }
      const rows = Array.isArray(payload?.Datas) ? payload.Datas : [];
      const output = [];
      for (const row of rows) {
        if (Number(row?.CATEGORY) !== 700) continue;
        const code = Text_Of(row?.CODE ?? row?.BACKCODE);
        if (!/^\d{6}$/.test(code)) continue;
        const base = row?.FundBaseInfo ?? {};
        output.push({ code, name: Text_Of(row?.NAME ?? base?.SHORTNAME), type: Text_Of(base?.FTYPE), company: Text_Of(base?.JJGS), pinyin: Text_Of(row?.JP), nav: Numeric_Or_Null(base?.DWJZ), navDate: Text_Of(base?.FSRQ) });
        if (output.length >= 20) break;
      }
      return output;
    });
  };

  const Parse_Tencent = (body = "") => {
    const text = typeof body === "string" ? body : Decode_Gbk(body);
    const output = [];
    for (const match of String(text).matchAll(/v_jj(\d{6})="([^"]*)";/g)) {
      const fields = match[2].split("~");
      const nav = Numeric_Or_Null(fields[5]);
      if (nav === null) continue;
      output.push({ code: match[1], name: Text_Of(fields[1]), nav, accNav: Numeric_Or_Null(fields[6]), dailyPct: Numeric_Or_Null(fields[7]), navDate: Text_Of(fields[8]), source: "tencent" });
    }
    return output;
  };

  const Fetch_Quote = async (codes = [], options = {}) => {
    const cleanList = [...new Set((Array.isArray(codes) ? codes : [codes]).map((code) => Text_Of(code)).filter((code) => /^\d{6}$/.test(code)))];
    if (cleanList.length === 0) return [];
    const output = [];
    for (const batch of Chunk(cleanList, Batch_Max)) {
      const key = "quote:" + batch.join(",");
      const rows = await Once(key, async () => {
        const url = Tencent_Url + batch.map((code) => "jj" + code).join(",");
        const result = await Request("tencent_fund", "quote", url, { buffer: true, signal: options.signal });
        if (!result.ok) return [];
        return Parse_Tencent(result.body);
      });
      output.push(...rows);
    }
    return output;
  };

  const Parse_Valuation = (body = "") => {
    let payload = null;
    try {
      payload = JSON.parse(String(body ?? ""));
    } catch {
      return null;
    }
    const rows = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.Datas) ? payload.Datas : null;
    if (!rows) return null;
    return rows.map((row) => ({
      code: Text_Of(row?.FCODE ?? row?.fundcode),
      name: Text_Of(row?.SHORTNAME ?? row?.name),
      nav: Numeric_Or_Null(row?.NAV ?? row?.dwjz),
      navDate: Text_Of(row?.PDATE ?? row?.jzrq),
      estimateNav: Numeric_Or_Null(row?.GSZ ?? row?.gsz),
      estimatePct: Numeric_Or_Null(row?.GSZZL ?? row?.gszzl),
      estimateAt: Text_Of(row?.GZTIME ?? row?.gztime),
      source: "eastmoney_valuation"
    }));
  };

  const Fetch_Valuation = async (codes = [], options = {}) => {
    const cleanList = [...new Set((Array.isArray(codes) ? codes : [codes]).map((code) => Text_Of(code)).filter((code) => /^\d{6}$/.test(code)))];
    if (cleanList.length === 0) return [];
    const output = [];
    for (const batch of Chunk(cleanList, Batch_Max)) {
      const key = "valuation:" + batch.join(",");
      const rows = await Once(key, async () => {
        for (const [sourceId, baseUrl] of [["eastmoney_valuation", Val_Url], ["eastmoney_valuation_backup", Val_Backup_Url]]) {
          if (!Can_Try(sourceId, "estimate")) continue;
          const url = baseUrl + "?FCODES=" + encodeURIComponent(batch.join(",")) + "&FIELDS=" + encodeURIComponent("FCODE,SHORTNAME,GSZZL,GZTIME,GSZ,NAV,PDATE");
          const result = await Request(sourceId, "estimate", url, { signal: options.signal });
          if (!result.ok) continue;
          const parsed = Parse_Valuation(result.body);
          if (parsed === null) {
            Record_Fail(sourceId, "estimate", "parse");
            continue;
          }
          if (parsed.length === 0) {
            Record_Fail(sourceId, "estimate", "empty");
            continue;
          }
          return parsed;
        }
        return [];
      });
      output.push(...rows);
    }
    return output;
  };

  const Parse_Pingzhong = (script = "", code = "", days = 1095) => {
    const name = Var_Text(script, "fS_name");
    const trend = Var_Json(script, "Data_netWorthTrend", []);
    const accTrend = Var_Json(script, "Data_ACWorthTrend", []);
    const accMap = new Map();
    if (Array.isArray(accTrend)) {
      for (const item of accTrend) {
        if (!Array.isArray(item) || item.length < 2) continue;
        const date = Local_Parts(new Date(Number(item[0]))).dateText;
        accMap.set(date, Numeric_Or_Null(item[1]));
      }
    }
    const cutoff = Date.now() - Math.max(1, Number(days) || 1095) * 86400000;
    const rowList = [];
    if (Array.isArray(trend)) {
      for (const item of trend) {
        if (!item || typeof item !== "object") continue;
        const stamp = Number(item.x);
        if (!Number.isFinite(stamp) || stamp < cutoff) continue;
        const date = Local_Parts(new Date(stamp)).dateText;
        const nav = Numeric_Or_Null(item.y);
        if (!date || nav === null) continue;
        rowList.push({ date, nav, accNav: accMap.get(date) ?? null, dailyPct: Numeric_Or_Null(item.equityReturn) });
      }
    }
    rowList.sort((left, right) => left.date.localeCompare(right.date));
    const profile = {
      code,
      name,
      sourceRate: Text_Of(Var_Text(script, "fund_sourceRate")),
      rate: Text_Of(Var_Text(script, "fund_Rate")),
      return1m: Text_Of(Var_Text(script, "syl_1y")),
      return3m: Text_Of(Var_Text(script, "syl_3y")),
      return6m: Text_Of(Var_Text(script, "syl_6y")),
      return1y: Text_Of(Var_Text(script, "syl_1n")),
      manager: Var_Json(script, "Data_currentFundManager", []),
      allocation: Var_Json(script, "Data_assetAllocation", null),
      performance: Var_Json(script, "Data_performanceEvaluation", null),
      scaleTrend: Var_Json(script, "Data_fluctuationScale", null),
      sharesPosition: Shares_Position_Of(script)
    };
    return { code, name, profile, rows: rowList, source: "eastmoney_pingzhong" };
  };

  const Fetch_Pingzhong = async (code = "", options = {}) => {
    const key = Text_Of(code);
    if (!/^\d{6}$/.test(key)) return null;
    return Once("pingzhong:" + key + ":" + String(options.days ?? 1095), async () => {
      const url = Ping_Url + key + ".js";
      const result = await Request("eastmoney_pingzhong", "history", url, { signal: options.signal, maxBodyBytes: 1048576 });
      if (!result.ok) return null;
      return Parse_Pingzhong(result.body, key, options.days ?? 1095);
    });
  };

  const Parse_Lsjz = (body = "", code = "") => {
    let payload = null;
    try {
      payload = JSON.parse(String(body ?? ""));
    } catch {
      return null;
    }
    if (Number(payload?.ErrCode) !== 0) return null;
    const list = Array.isArray(payload?.Data?.LSJZList) ? payload.Data.LSJZList : [];
    return {
      code,
      total: Number(payload?.TotalCount) || list.length,
      rows: list.map((row) => ({ date: Text_Of(row?.FSRQ), nav: Numeric_Or_Null(row?.DWJZ), accNav: Numeric_Or_Null(row?.LJJZ), dailyPct: Numeric_Or_Null(row?.JZZZL), subscribe: Text_Of(row?.SGZT), redeem: Text_Of(row?.SHZT) })).filter((row) => row.date && row.nav !== null),
      source: "eastmoney_lsjz"
    };
  };

  const Fetch_Lsjz = async (code = "", options = {}) => {
    const key = Text_Of(code);
    if (!/^\d{6}$/.test(key)) return null;
    const pageIndex = Math.max(1, Number(options.pageIndex) || 1);
    const pageSize = Math.min(20, Math.max(1, Number(options.pageSize) || 20));
    const params = new URLSearchParams({ fundCode: key, pageIndex: String(pageIndex), pageSize: String(pageSize) });
    if (options.startDate) params.set("startDate", String(options.startDate));
    if (options.endDate) params.set("endDate", String(options.endDate));
    return Once("lsjz:" + key + ":" + params.toString(), async () => {
      const result = await Request("eastmoney_lsjz", "history_backup", Lsjz_Url + "?" + params.toString(), { referer: Ref_Jjjz + key + ".html", signal: options.signal });
      if (!result.ok) return null;
      return Parse_Lsjz(result.body, key);
    });
  };

  const Profile_Field_Map = {
    基金全称: "fullName", 基金简称: "shortName", 基金类型: "type", 发行日期: "issueDate", "成立日期/规模": "founded", 资产规模: "scale",
    基金管理人: "company", 基金托管人: "custodian", 基金经理人: "managerName", 管理费率: "manageFee", 托管费率: "custodyFee",
    销售服务费率: "serviceFee", 最高申购费率: "buyFee", 最高赎回费率: "redeemFee", 业绩比较基准: "benchmark", 跟踪标的: "track"
  };

  const Field_Of = (html = "", label = "") => {
    const match = new RegExp("<th>\\s*" + label + "\\s*</th>\\s*<td[^>]*>([\\s\\S]*?)</td>", "i").exec(String(html ?? ""));
    return match ? Strip_Html(match[1]) : "";
  };

  const Fetch_Profile_Page = async (code = "", options = {}) => {
    const key = Text_Of(code);
    if (!/^\d{6}$/.test(key)) return {};
    return Once("jbgk:" + key, async () => {
      const result = await Request("eastmoney_f10", "profile", Jbgk_Url + key + ".html", { referer: Ref_F10 + "jbgk_" + key + ".html", signal: options.signal, maxBodyBytes: 131072 });
      if (!result.ok) return {};
      const output = {};
      for (const [label, field] of Object.entries(Profile_Field_Map)) {
        const value = Field_Of(result.body, label);
        if (value) output[field] = value;
      }
      return output;
    });
  };

  const Parse_F10_Content = (body = "") => {
    const text = String(body ?? "");
    const start = text.indexOf("content:\"");
    if (start < 0) return "";
    let index = start + "content:\"".length;
    let output = "";
    while (index < text.length) {
      const char = text[index];
      if (char === "\\") {
        output += text[index + 1] ?? "";
        index += 2;
        continue;
      }
      if (char === '"') break;
      output += char;
      index += 1;
    }
    return output;
  };

  const Fetch_Archive = async (type = "", code = "", options = {}) => {
    const kind = Text_Of(type);
    const key = Text_Of(code);
    if (!kind || !/^\d{6}$/.test(key)) return null;
    return Once("f10:" + kind + ":" + key, async () => {
      const params = new URLSearchParams({ type: kind, code: key, topline: String(options.topline ?? 10), year: String(options.year ?? ""), month: String(options.month ?? "") });
      const referer = kind === "jjcc" ? Ref_Ccmx + key + ".html" : kind === "gmbd" ? Ref_F10 + "gmbd_" + key + ".html" : Ref_F10 + "cyrjg_" + key + ".html";
      const result = await Request("eastmoney_f10", "disclosure", F10_Url + "?" + params.toString(), { referer, signal: options.signal, maxBodyBytes: 262144 });
      if (!result.ok) return null;
      const content = Parse_F10_Content(result.body);
      if (!content) {
        Record_Fail("eastmoney_f10", "disclosure", "empty");
        return null;
      }
      const table = Parse_Table(content);
      const dateMatch = /截止至：<font[^>]*>([^<]+)<\/font>/.exec(content);
      return { headers: table.headers, rows: table.rows, reportDate: dateMatch ? dateMatch[1] : "", source: "eastmoney_f10" };
    });
  };

  const Parse_Rank = (body = "") => {
    const match = /datas:\s*(\[[\s\S]*?\]),\s*allRecords/.exec(String(body ?? ""));
    if (!match) return [];
    let rawList = [];
    try {
      rawList = JSON.parse(match[1]);
    } catch {
      return [];
    }
    return rawList.map((line) => {
      const cells = String(line).split(",");
      return {
        code: cells[0] ?? "",
        name: cells[1] ?? "",
        navDate: cells[3] ?? "",
        nav: Numeric_Or_Null(cells[4]),
        accNav: Numeric_Or_Null(cells[5]),
        dailyPct: Numeric_Or_Null(cells[6]),
        weekPct: Numeric_Or_Null(cells[7]),
        monthPct: Numeric_Or_Null(cells[8]),
        quarterPct: Numeric_Or_Null(cells[9]),
        halfYearPct: Numeric_Or_Null(cells[10]),
        yearPct: Numeric_Or_Null(cells[11]),
        threeYearPct: Numeric_Or_Null(cells[13])
      };
    }).filter((row) => /^\d{6}$/.test(row.code));
  };

  const Fetch_Rank = async (options = {}) => {
    const count = Math.max(1, Math.min(50, Number(options.count) || 20));
    const sortCode = { "1m": "1yzf", "3m": "3yzf", "6m": "6yzf", "3y": "3nzf" }[options.period] ?? "1nzf";
    const startDate = options.startDate ?? "";
    const endDate = options.endDate ?? "";
    return Once(`rank:${sortCode}:${count}:${startDate}:${endDate}`, async () => {
      const params = new URLSearchParams({ op: "ph", dt: "kf", ft: "all", rs: "", gs: "0", sc: sortCode, st: "desc", sd: startDate, ed: endDate, qdii: "", tabSubtype: ",,,,,", pi: "1", pn: String(count), dx: "1" });
      const result = await Request("eastmoney_rank", "rank", Rank_Url + "?" + params.toString(), { referer: Ref_Rank, signal: options.signal });
      if (!result.ok) return [];
      return Parse_Rank(result.body);
    });
  };

  const Fetch_Period_Rank = async (code = "", options = {}) => {
    const key = Text_Of(code);
    if (!/^\d{6}$/.test(key)) return [];
    return Once("jdzf:" + key, async () => {
      const params = new URLSearchParams({ type: "jdzf", code: key, rt: "0" });
      const result = await Request("eastmoney_f10", "period_rank", F10_Url + "?" + params.toString(), { referer: Ref_F10 + "tsdata_" + key + ".html", signal: options.signal, maxBodyBytes: 131072 });
      if (!result.ok) return [];
      return Parse_Period_Rank(result.body);
    });
  };

  const Stats = () => ({ ...stats, inFlight: flight.size });
  const Reset = () => {
    flight.clear();
    health.clear();
  };

  return {
    Request,
    Fetch_Search,
    Fetch_Quote,
    Fetch_Valuation,
    Fetch_Pingzhong,
    Fetch_Lsjz,
    Fetch_Archive,
    Fetch_Profile_Page,
    Fetch_Rank,
    Fetch_Period_Rank,
    Parse_Tencent,
    Parse_Period_Rank,
    Parse_Valuation,
    Parse_Pingzhong,
    Parse_Lsjz,
    Parse_Rank,
    Parse_F10_Content,
    Parse_Table,
    Stats,
    Reset,
    sourceList: Source_Spec_List.map((spec) => ({ ...spec }))
  };
}

export { Source_Spec_List, Chunk, Numeric_Or_Null, Strip_Html };
export default { Feed };
