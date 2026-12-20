import { createHash } from "node:crypto";
import { Unseal_Text } from "../infra/Calypso.js";
import { Extract_Tag_Blocks, Find_Element_By_Class, Find_Tag_Openings, Has_Class, Strip_Tags } from "../aphrodite/Dom.js";
import { Normalize_City, Resolve_Country_Spec } from "./GeoLexicon.js";
import { Build_Weather_Payload, Parse_Wind_Direction, Wind_To_Mps } from "./Normalize.js";

const QWeather_Weather_Prefix = Unseal_Text(["Se42oIQa3kyML3ZBf", "2ks1TqMFoJuuxSjJu", "8naj4zzmW7VPXw7w"]);
const QWeather_Search_Prefix = Unseal_Text(["Se7aFznQgOfxXoj9d9A", "5rpuLzSgaj4EF6teRK2", "TR429MSXMh3nnhrbg"]);
const QWeather_Search_Middle = Unseal_Text(["Se5lm", "72Mnw"]);
const Page_Html_Suffix = Unseal_Text(["Se7l3", "h8MEw"]);
const Weaoo_Base_Url = Unseal_Text(["Se7eWY5hfQt", "1IIb_FRU7CN", "NHUB0dOqw"]);
const Weaoo_Search_Prefix = Unseal_Text(["Se4mRilWb_nw2", "KmLqUrlqSEI3H", "DxF7IhYi9Pfw8"]);
const Weaoo_Forecast_Marker = Unseal_Text(["Se5_EWZQ", "zOqNMG7X"]);
const Weaoo_Basic_Marker = Unseal_Text(["Se4l2w", "rx6hbp"]);
const Weaoo_Search_Salt = Unseal_Text(["XfoDtCJj7sDRZHIH-R","qyHnjJOgVyg_KVS-2F","qk0oOvZxgSVHGlJl"]);
const Weathercn_Search_Prefix = Unseal_Text(["Se7HZQgo_EpvdGu6YRZj", "3ZSyRCiG0VNlOErs3zf-", "6WY1yidLDXP2AZQBgDTb"]);
const Weathercn_Observation_Prefix = Unseal_Text(["Se5DWqaH5QtKhQP", "cVTK5xsZJjBLMHt", "p-OmLiH3A6O69R"]);
const Weathercn_Page_Prefix = Unseal_Text(["Se42AhAa3l2Lb3ZRV", "2ns-7z9poIEKyajB6", "sOaiYzzmW2hNOw7w"]);
const Weathercn_Referer = Unseal_Text(["Se4qRilWz6nwO", "PFJP0rb_yQf3H", "DxlrYh4i8MNA8"]);
const Weathercn_Page_Suffix = Unseal_Text(["Se49Oy", "ErvTM"]);
const Cookie_Token_Name = Unseal_Text(["Se4FG", "RupFw"]);
const Cookie_Secret_Name = Unseal_Text(["Se7_-U", "H-rTA"]);
const Cookie_T_Name = Unseal_Text(["Se", "6V"]);
const Cookie_R_Name = Unseal_Text(["Se", "71"]);

function Text_Value(value) {
  return String(value ?? "").trim();
}

function First_Text(...values) {
  for (const value of values) {
    const text = Text_Value(value);
    if (text) return text;
  }
  return "";
}

function Finite_Number(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function Number_From_Text(value) {
  const match = /(-?\d+(?:\.\d+)?)/.exec(Text_Value(value).replace(/,/g, ""));
  return match ? Number(match[1]) : null;
}

function Clean_Html(value) {
  return Strip_Tags(String(value ?? ""));
}

function Class_Blocks(html, className, tagNames = ["div", "section", "p", "span", "a", "li", "h1", "h2"]) {
  return Find_Element_By_Class(String(html ?? ""), className, tagNames);
}

function Class_Text(html, className, tagNames) {
  const block = Class_Blocks(html, className, tagNames)[0];
  return block ? Clean_Html(block.innerHtml) : "";
}

function Query_Name(queryMeta = {}) {
  return First_Text(queryMeta.place, queryMeta.query).replace(/\s*(?:天气预报|天气)\s*$/, "").trim();
}

function Place_Match_Score(query, label) {
  const q = Normalize_City(query);
  const l = Normalize_City(label);
  if (!q || !l) return 0;
  if (l === q) return 100;
  if (l.startsWith(q) || q.startsWith(l)) return 60;
  if (q.length >= 2 && l.includes(q)) return 30;
  return 0;
}

function Place_Qualifier_Tokens(queryMeta = {}) {
  const list = [queryMeta.qualifier, ...(Array.isArray(queryMeta.adminTokens) ? queryMeta.adminTokens : [])]
    .map((item) => String(item ?? "").trim())
    .filter((item) => item && !Resolve_Country_Spec(item))
    .map((item) => Normalize_City(item.replace(/(?:特别行政区|自治区|壮族自治区|维吾尔自治区|回族自治区|省|市)$/g, "")))
    .filter(Boolean);
  return [...new Set(list)];
}

function Rank_Place_Candidates(entries = [], queryMeta = {}) {
  const query = Query_Name(queryMeta);
  const tokens = Place_Qualifier_Tokens(queryMeta);
  const scored = [];
  entries.forEach((item, index) => {
    if (!item || !item.label) return;
    let score = Place_Match_Score(query, item.label);
    if (!score) return;
    const hay = `${item.province || ""} ${item.matchText || item.label || ""}`;
    const hayNorm = Normalize_City(hay);
    if (tokens.length) {
      const matched = tokens.some((token) => hay.toLowerCase().includes(token.toLowerCase()) || hayNorm.includes(token));
      if (!matched) return;
      score += 20;
    }
    if (item.isScenic) score -= 25;
    scored.push({ ...item, index, score });
  });
  scored.sort((left, right) => right.score - left.score || left.index - right.index);
  return scored;
}

function Matches_Query(query, label) {
  const q = Text_Value(query).toLowerCase().replace(/(?:省|市|区|县|天气预报|天气)$/g, "");
  const l = Text_Value(label).toLowerCase();
  if (!q || !l) return true;
  const qCjk = q.match(/[\u4e00-\u9fa5]/g) ?? [];
  const lCjk = l.match(/[\u4e00-\u9fa5]/g) ?? [];
  if (qCjk.length > 0 && lCjk.length > 0) {
    const queryText = qCjk.join("");
    const labelText = lCjk.join("");
    return labelText.includes(queryText) || queryText.includes(labelText);
  }
  const qAscii = q.replace(/[^a-z0-9]/g, "");
  const lAscii = l.replace(/[^a-z0-9]/g, "");
  if (qAscii.length >= 2 && lAscii.length >= 2) return lAscii.includes(qAscii) || qAscii.includes(lAscii);
  return false;
}

function Location_Matches(queryMeta, label, extra = "") {
  const query = Query_Name(queryMeta);
  if (!query) return true;
  const candidate = queryMeta.geoCandidate ?? {};
  const names = [label, extra, candidate.name, candidate.label, candidate.displayName, candidate.country, candidate.adm1, candidate.adm2].filter(Boolean).join(" ");
  return Matches_Query(query, names);
}

function Location_Fields(queryMeta, label, source) {
  const candidate = queryMeta.geoCandidate ?? {};
  const useCandidate = queryMeta.kind === "place" || Boolean(queryMeta.place);
  const lat = Finite_Number((useCandidate ? candidate.lat : queryMeta.lat ?? candidate.lat) ?? queryMeta.lat);
  const lon = Finite_Number((useCandidate ? candidate.lon : queryMeta.lon ?? candidate.lon) ?? queryMeta.lon);
  return {
    query: First_Text(queryMeta.query, queryMeta.place),
    label: First_Text(queryMeta.label, label, queryMeta.place, queryMeta.query),
    lat,
    lon,
    timezone: First_Text(queryMeta.timezone, candidate.timezone) || null,
    country: Text_Value(candidate.country),
    admin1: Text_Value(candidate.admin1),
    source: First_Text(queryMeta.geoSource, source)
  };
}

function Wind_Fields(value) {
  const raw = Text_Value(value);
  const direction = Parse_Wind_Direction(raw.replace(/风$/, ""));
  return { windDir: direction.dir, windDirNote: direction.note ?? (raw || null) };
}

function Has_Valid_Day(days) {
  const keys = ["tempHighC", "tempLowC", "conditionDay", "conditionNight", "precipitationProbability", "precipitationMm", "windSpeedMps", "windDir", "windDirNote"];
  return days.some((day) => keys.some((key) => day?.[key] !== null && day?.[key] !== undefined && day?.[key] !== ""));
}

function Split_Condition(value, repeatSingle = false) {
  const raw = Clean_Html(value).replace(/\s+/g, "");
  if (!raw) return { conditionDay: null, conditionNight: null };
  const parts = raw.split("转").filter(Boolean);
  if (parts.length > 1) return { conditionDay: parts[0] || null, conditionNight: parts.slice(1).join("转") || null };
  return { conditionDay: raw, conditionNight: repeatSingle ? raw : null };
}

function Date_Parts_From_Value(value, allowCompact = true) {
  const text = Text_Value(value);
  let match = /(\d{4})\s*[-年]\s*(\d{1,2})\s*[-月]\s*(\d{1,2})/.exec(text);
  if (!match && allowCompact) match = /(\d{4})(\d{2})(\d{2})/.exec(text);
  if (!match) return null;
  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  return Iso_Date(parts.year, parts.month, parts.day) ? parts : null;
}

function Reference_Date(html, queryMeta = {}) {
  const explicit = Date_Parts_From_Value(queryMeta.referenceDate ?? queryMeta.date);
  if (explicit) return explicit;
  const inputDate = Read_Input_Value(html, "fc_24h_internal_update_time");
  const fromInput = Date_Parts_From_Value(inputDate);
  if (fromInput) return fromInput;
  const fromHtml = Date_Parts_From_Value(html, false);
  if (fromHtml) return fromHtml;
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

function Iso_Date(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function Date_From_Month_Day(value, reference) {
  const text = Text_Value(value);
  const full = Date_Parts_From_Value(text);
  if (full) return Iso_Date(full.year, full.month, full.day);
  const match = /(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(text);
  if (match) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    let year = reference.year;
    if (reference.month - month > 6) year += 1;
    if (month - reference.month > 6) year -= 1;
    return Iso_Date(year, month, day);
  }
  const dayOnly = /(\d{1,2})\s*日/.exec(text);
  if (!dayOnly) return null;
  let year = reference.year;
  let month = reference.month;
  const day = Number(dayOnly[1]);
  if (day < reference.day - 20) month += 1;
  if (day > reference.day + 20) month -= 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return Iso_Date(year, month, day);
}

function Read_Input_Value(html, id) {
  for (const opening of Find_Tag_Openings(String(html ?? ""), "input")) {
    if (opening.attrs.id === id) return Text_Value(opening.attrs.value);
  }
  return "";
}

function Parse_Json_Text(value) {
  let text = Text_Value(value).replace(/^\uFEFF/, "");
  if (!text) return null;
  if (text.endsWith(";")) text = text.slice(0, -1).trim();
  if (text.startsWith("(") && text.endsWith(")")) text = text.slice(1, -1).trim();
  if (text.endsWith(";")) text = text.slice(0, -1).trim();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function Read_Js_Object(html, marker) {
  const text = String(html ?? "");
  const expression = new RegExp("\\b" + marker + "\\s*=\\s*\\{", "i");
  const match = expression.exec(text);
  if (!match) return null;
  const start = text.indexOf("{", match.index);
  let depth = 0;
  let quote = "";
  let escaped = false;
  for (let index = start; index < text.length && index < start + 1024 * 1024; index += 1) {
    const character = text[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === quote) quote = "";
      continue;
    }
    if (character === "\"" || character === "'") {
      quote = character;
      continue;
    }
    if (character === "{") depth += 1;
    if (character === "}") {
      depth -= 1;
      if (depth === 0) return Parse_Json_Text(text.slice(start, index + 1));
    }
  }
  return null;
}

function Read_Observation(html, queryMeta = {}) {
  const supplied = queryMeta.observation ?? queryMeta.dataSK ?? queryMeta.observationText;
  if (supplied && typeof supplied === "object") return supplied;
  if (typeof supplied === "string") {
    const parsed = Parse_Json_Text(supplied);
    if (parsed && typeof parsed === "object") return parsed;
    const assigned = Read_Js_Object(supplied, "dataSK");
    if (assigned) return assigned;
  }
  return Read_Js_Object(html, "dataSK");
}

function Create_Request_Budget(cfg = {}, remainingMs) {
  const configured = Finite_Number(cfg.Weather_Request_Timeout_Ms);
  const requestLimit = configured !== null && configured > 0 ? configured : 1;
  const supplied = Finite_Number(remainingMs);
  const total = supplied !== null ? Math.max(0, supplied) : requestLimit;
  const startedAt = Date.now();
  const Remaining = () => Math.max(0, total - (Date.now() - startedAt));
  return { Remaining };
}

function Budget_Failure(reason) {
  return { ok: false, miss: true, reason, aborted: reason === "aborted", timeout: reason === "timeout" };
}

async function Request_Text(transport, url, options, cfg, budget, signal) {
  if (signal?.aborted) return Budget_Failure("aborted");
  const remainingMs = budget.Remaining();
  if (remainingMs <= 0) return Budget_Failure("timeout");
  const timeoutMs = Math.min(cfg.Weather_Request_Timeout_Ms ?? remainingMs, Math.max(1, Math.floor(remainingMs)));
  if (typeof transport?.Fetch_Text !== "function") return { ok: false, miss: true, reason: "transport_missing" };
  try {
    return await transport.Fetch_Text(url, { ...options, timeoutMs, signal });
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") return Budget_Failure("aborted");
    return { ok: false, status: 0, reason: "request_failed" };
  }
}

function Clean_Waf(waf) {
  if (!waf) return { blocked: true };
  return { blocked: true, status: waf.status, reason: Text_Value(waf.reason).slice(0, 80) || undefined };
}

function Response_Failure(response) {
  if (response?.reason === "aborted" || response?.reason === "timeout") return response;
  if (response?.waf?.blocked) return { ok: false, waf: Clean_Waf(response.waf), status: response.status };
  return {
    ok: false,
    status: response?.status,
    miss: response?.status === 400 || response?.status === 404 || response?.status === 204 || response?.status === undefined,
    reason: response?.reason
  };
}

function Location_Key(queryMeta = {}) {
  const explicit = First_Text(queryMeta.locationKey);
  if (explicit) return explicit;
  const name = Query_Name(queryMeta);
  if (name) return name;
  const lat = Finite_Number(queryMeta.lat ?? queryMeta.geoCandidate?.lat);
  const lon = Finite_Number(queryMeta.lon ?? queryMeta.geoCandidate?.lon);
  return lat !== null && lon !== null ? lat.toFixed(4) + "," + lon.toFixed(4) : "";
}

function Location_TTL(cfg = {}) {
  const value = Finite_Number(cfg.Weather_Geocode_TTL_S);
  return value !== null && value > 0 ? Math.floor(value) : 86400;
}

async function Read_Location(cache, provider, key, queryMeta, cfg) {
  if (!key || typeof cache?.Get_Page_Location !== "function") return null;
  try {
    return await cache.Get_Page_Location(provider, key, queryMeta.cacheConfig ?? cfg ?? {});
  } catch {
    return null;
  }
}

async function Write_Location(cache, provider, key, value, queryMeta, cfg) {
  if (!key || typeof cache?.Set_Page_Location !== "function") return;
  try {
    await cache.Set_Page_Location(provider, key, value, Location_TTL(cfg), queryMeta.cacheConfig ?? cfg ?? {});
  } catch {
    return;
  }
}

function QWeather_Hid(value) {
  const raw = typeof value === "string" ? value : value?.hid ?? value?.id;
  const hid = Text_Value(raw);
  return /^[A-Za-z0-9_-]{1,40}$/.test(hid) ? hid : null;
}

function QWeather_Page_Coordinates(html) {
  const match = /(-?\d+(?:\.\d+)?)\s*([NS])\s*[,，]\s*(-?\d+(?:\.\d+)?)\s*([EW])/i.exec(html);
  if (!match) return { lat: null, lon: null };
  const lat = Math.abs(Number(match[1])) * (match[2].toUpperCase() === "S" ? -1 : 1);
  const lon = Math.abs(Number(match[3])) * (match[4].toUpperCase() === "W" ? -1 : 1);
  return { lat, lon };
}

function QWeather_Coordinates_Match(html, queryMeta) {
  const page = QWeather_Page_Coordinates(html);
  const candidate = queryMeta.kind === "place" || queryMeta.place ? queryMeta.geoCandidate ?? {} : queryMeta;
  const lat = Finite_Number(candidate.lat);
  const lon = Finite_Number(candidate.lon);
  if (page.lat === null || page.lon === null || lat === null || lon === null) return true;
  return Math.abs(page.lat - lat) <= 2 && Math.abs(page.lon - lon) <= 2;
}

export function Extract_QWeather_Weather(html = "", queryMeta = {}) {
  queryMeta = queryMeta ?? {};
  if (queryMeta.fields === "forecast") return null;
  const text = String(html ?? "");
  if (!text) return null;
  const locationBlock = Class_Blocks(text, "c-submenu__location", ["h1", "span", "p", "div"])[0];
  const pageLabel = locationBlock ? Clean_Html(locationBlock.innerHtml) : "";
  const label = First_Text(pageLabel, queryMeta.label, queryMeta.place, queryMeta.query);
  const admin = Class_Blocks(text, "c-submenu__location-adm", ["p", "span", "div"]).map((block) => Clean_Html(block.innerHtml)).join(" ");
  if (!label || !Location_Matches(queryMeta, pageLabel || label, admin) || !QWeather_Coordinates_Match(text, queryMeta)) return null;
  const liveBlocks = Class_Blocks(text, "current-live__item", ["div", "section"]);
  const currentBlock = liveBlocks.find((block) => Extract_Tag_Blocks(block.innerHtml, "p").length >= 2);
  const currentParts = currentBlock ? Extract_Tag_Blocks(currentBlock.innerHtml, "p") : [];
  const tempC = Number_From_Text(currentParts[0]?.innerHtml);
  if (tempC === null) return null;
  const condition = currentParts[1] ? Clean_Html(currentParts[1].innerHtml) : null;
  const items = Class_Blocks(text, "current-basic___item", ["div"]);
  const values = items.map((item) => Extract_Tag_Blocks(item.innerHtml, "p").map((part) => Clean_Html(part.innerHtml)));
  const itemWithLabel = (word, fallback) => values.find((parts) => parts.some((part) => part.includes(word))) ?? values[fallback] ?? [];
  const wind = values[0] ?? [];
  const humidityValues = itemWithLabel("湿度", 1);
  const feelsValues = itemWithLabel("体感", 3);
  const precipitationValues = itemWithLabel("降水", 5);
  const sourceTime = Class_Text(text, "current-time", ["p", "span", "div"]) || null;
  const humidity = Number_From_Text(humidityValues[0]);
  const precipitationMm = Number_From_Text(precipitationValues[0]);
  const windFields = Wind_Fields(wind[1]);
  const firstNumber = (parts) => {
    for (const part of parts || []) {
      const num = Number_From_Text(part);
      if (num !== null) return num;
    }
    return null;
  };
  const uvIndex = firstNumber(itemWithLabel("紫外线", -1));
  const pm25Match = /class="value[^"]*"[^>]*>\s*(\d+(?:\.\d+)?)[\s\S]{0,240}?class="aqi-title[^"]*"[^>]*>\s*PM2\.5/i.exec(text);
  const pm25 = pm25Match ? Number(pm25Match[1]) : null;
  const aqi = firstNumber(itemWithLabel("空气质量", -1));
  return Build_Weather_Payload({
    location: Location_Fields(queryMeta, label, "qweather"),
    localTime: sourceTime,
    sourceTime,
    sourceKind: "observation",
    source: "qweather",
    tempC,
    feelsLikeC: Number_From_Text(feelsValues[0]),
    humidity,
    windSpeedMps: Wind_To_Mps(wind[0]),
    windDir: windFields.windDir,
    windDirNote: windFields.windDirNote,
    condition,
    uvIndex,
    pm25,
    aqi,
    precipitation: {
      amountMm: precipitationMm,
      state: precipitationMm === null ? "unknown" : precipitationMm > 0 ? "rain" : "none",
      intervalMin: null,
      intensityMmH: null,
      probability: null
    },
    days: [],
    attribution: ["Weather data via QWeather"]
  });
}

function Weaoo_Current(html) {
  const tempBlock = Class_Blocks(html, "temp", ["span"]).find((block) => Has_Class(block.attrs.class, "ml2")) ?? Class_Blocks(html, "temp", ["span"])[0];
  const textBlock = Class_Blocks(html, "text", ["span"]).find((block) => Has_Class(block.attrs.class, "ml2")) ?? Class_Blocks(html, "text", ["span"])[0];
  const tempC = Number_From_Text(tempBlock?.innerHtml);
  const conditionHtml = textBlock ? String(textBlock.innerHtml).split(/<br\s*\/?>/i)[0] : "";
  const condition = Clean_Html(conditionHtml) || null;
  const rangeText = textBlock ? Clean_Html(textBlock.innerHtml) : "";
  const range = /(-?\d+(?:\.\d+)?)\s*(?:°|℃)?\s*[~～]\s*(-?\d+(?:\.\d+)?)/.exec(rangeText);
  const prose = Extract_Tag_Blocks(String(html ?? ""), "p").map((block) => Clean_Html(block.innerHtml)).find((value) => value.includes("今天白天") && value.includes("晚间"));
  const proseMatch = prose ? /今天白天天气\s*([^,，]*)[,，]\s*晚间天气\s*([^,，]*)/.exec(prose) : null;
  const humidityMatch = /湿度\s*[：:]\s*(\d{1,3})\s*%/.exec(Clean_Html(html));
  const updateMatch = /天气更新于\s*(\d{4}-\d{1,2}-\d{1,2}\s+\d{1,2}:\d{2})/.exec(Clean_Html(html));
  const flat = Clean_Html(html);
  const uvMatch = /紫外线\s*[：:]\s*(?:指数\s*)?(?:最弱|弱|中等|强|很强|极强)?\s*(\d+(?:\.\d+)?)/.exec(flat);
  const pm25Match = /PM2\.5\s*[：:]?\s*(\d+(?:\.\d+)?)/i.exec(flat);
  const aqiMatch = /(?:AQI|空气质量指数)\s*[：:]?\s*(\d+)/i.exec(flat);
  const precipProbMatch = /(?:降水概率|降雨概率)\s*[：:]?\s*(\d{1,3})\s*%/.exec(flat);
  const precipAmountMatch = /(?:降水量|降雨量)\s*[：:]?\s*(\d+(?:\.\d+)?)\s*mm/i.exec(flat);
  return {
    tempC,
    condition,
    tempHighC: range ? Number(range[1]) : null,
    tempLowC: range ? Number(range[2]) : null,
    conditionDay: proseMatch?.[1] ?? condition,
    conditionNight: proseMatch?.[2] ?? null,
    humidity: humidityMatch ? Number(humidityMatch[1]) : null,
    sourceTime: updateMatch?.[1] ?? null,
    uvIndex: uvMatch ? Number(uvMatch[1]) : null,
    pm25: pm25Match ? Number(pm25Match[1]) : null,
    aqi: aqiMatch ? Number(aqiMatch[1]) : null,
    precipitationProbability: precipProbMatch ? Number(precipProbMatch[1]) : null,
    precipitationMm: precipAmountMatch ? Number(precipAmountMatch[1]) : null
  };
}

function Weaoo_Forecast_Days(html, queryMeta = {}) {
  const container = Class_Blocks(html, "fifteen-days", ["div", "section"])[0];
  if (!container) return [];
  const reference = Reference_Date(html, queryMeta);
  const rows = Extract_Tag_Blocks(container.innerHtml, "li");
  const days = [];
  for (const row of rows) {
    const spans = Extract_Tag_Blocks(row.innerHtml, "span").filter((span) => span.depth === 0);
    const dateText = First_Text(Extract_Tag_Blocks(row.innerHtml, "b")[0]?.innerHtml, spans[0]?.innerHtml);
    const date = Date_From_Month_Day(Clean_Html(dateText), reference);
    if (!date) continue;
    const conditionBlock = Class_Blocks(row.innerHtml, "text", ["span"])[0];
    const directTexts = spans.map((span) => Clean_Html(span.innerHtml));
    const conditionText = conditionBlock ? Clean_Html(conditionBlock.innerHtml) : directTexts.find((value) => value && !/星期|周|度|°|℃|空气|优|良|污染|\d/.test(value));
    const temperatures = directTexts.filter((value) => /^-?\d+(?:\.\d+)?\s*(?:°|℃)$/.test(value)).map(Number_From_Text);
    const conditionFields = Split_Condition(conditionText);
    const probabilityMatch = /(?:降水|降雨)概率\s*[：:]?\s*(\d{1,3})\s*%/.exec(Clean_Html(row.innerHtml));
    days.push({
      date,
      tempHighC: temperatures[0] ?? null,
      tempLowC: temperatures[1] ?? null,
      conditionDay: conditionFields.conditionDay,
      conditionNight: conditionFields.conditionNight,
      precipitationProbability: probabilityMatch ? Number(probabilityMatch[1]) : null,
      precipitationMm: null,
      windSpeedMps: null,
      windDir: null,
      windDirNote: null
    });
  }
  return days;
}

export function Extract_Weaoo_Weather(html = "", queryMeta = {}) {
  queryMeta = queryMeta ?? {};
  const text = String(html ?? "");
  if (!text) return null;
  const forecast = queryMeta.fields === "forecast";
  const currentText = forecast && queryMeta.currentHtml ? String(queryMeta.currentHtml) : text;
  const current = Weaoo_Current(currentText);
  const days = forecast ? Weaoo_Forecast_Days(text, queryMeta) : [];
  if (forecast && !Has_Valid_Day(days)) return null;
  if (!forecast && current.tempC === null) return null;
  const pageLabel = Class_Blocks(currentText, "ml1", ["h2"])[0];
  const label = First_Text(queryMeta.label, pageLabel ? Clean_Html(pageLabel.innerHtml) : "", queryMeta.place, queryMeta.query);
  if (!label || !Location_Matches(queryMeta, label)) return null;
  const location = Location_Fields(queryMeta, label, "weaoo");
  const precipAmount = current.precipitationMm ?? null;
  const precipProbability = current.precipitationProbability ?? null;
  return Build_Weather_Payload({
    location,
    localTime: current.sourceTime,
    sourceTime: current.sourceTime,
    sourceKind: "observation",
    source: "weaoo",
    tempC: current.tempC,
    feelsLikeC: null,
    humidity: current.humidity,
    windSpeedMps: null,
    windDir: null,
    windDirNote: null,
    condition: current.condition,
    uvIndex: current.uvIndex,
    pm25: current.pm25,
    aqi: current.aqi,
    precipitation: {
      amountMm: precipAmount,
      state: precipAmount === null ? "unknown" : precipAmount > 0 ? "rain" : "none",
      intervalMin: null,
      intensityMmH: null,
      probability: precipProbability
    },
    days,
    attribution: ["Weather data via Weaoo"]
  });
}

function Weathercn_Days(html, queryMeta = {}) {
  const reference = Reference_Date(html, queryMeta);
  const rows = Class_Blocks(html, "sky", ["li"]);
  const days = [];
  for (const row of rows) {
    const date = Date_From_Month_Day(Clean_Html(Extract_Tag_Blocks(row.innerHtml, "h1")[0]?.innerHtml), reference);
    if (!date) continue;
    const conditionBlock = Class_Blocks(row.innerHtml, "wea", ["p"])[0];
    const condition = conditionBlock?.attrs.title || Clean_Html(conditionBlock?.innerHtml);
    const conditionFields = Split_Condition(condition, true);
    const tempBlock = Class_Blocks(row.innerHtml, "tem", ["p"])[0];
    const high = Clean_Html(Extract_Tag_Blocks(tempBlock?.innerHtml ?? "", "span")[0]?.innerHtml);
    const low = Clean_Html(Extract_Tag_Blocks(tempBlock?.innerHtml ?? "", "i")[0]?.innerHtml);
    const tempMatches = Clean_Html(tempBlock?.innerHtml).match(/-?\d+(?:\.\d+)?/g) ?? [];
    const windBlock = Class_Blocks(row.innerHtml, "win", ["p"])[0];
    const direction = Find_Tag_Openings(windBlock?.innerHtml ?? "", "span").find((span) => span.attrs.title)?.attrs.title;
    const windText = Clean_Html(Extract_Tag_Blocks(windBlock?.innerHtml ?? "", "i")[0]?.innerHtml);
    const windFields = Wind_Fields(direction);
    days.push({
      date,
      tempHighC: Number_From_Text(high) ?? Number_From_Text(tempMatches[0]),
      tempLowC: Number_From_Text(low) ?? Number_From_Text(tempMatches[1]),
      conditionDay: conditionFields.conditionDay,
      conditionNight: conditionFields.conditionNight,
      precipitationProbability: null,
      precipitationMm: null,
      windSpeedMps: Wind_To_Mps(windText),
      windDir: windFields.windDir,
      windDirNote: windFields.windDirNote
    });
  }
  return days;
}

function Weathercn_Source_Time(html, observation, queryMeta) {
  const time = First_Text(observation?.time, Read_Input_Value(html, "update_time"));
  const date = Date_From_Month_Day(observation?.date, Reference_Date(html, queryMeta));
  if (date && time) return date + " " + time;
  const compact = Read_Input_Value(html, "fc_24h_internal_update_time");
  const match = /(\d{4})(\d{2})(\d{2})(\d{2})/.exec(compact);
  if (match) return match[1] + "-" + match[2] + "-" + match[3] + " " + match[4] + ":00";
  return First_Text(Read_Input_Value(html, "fc_3h_internal_update_time"), time) || null;
}

export function Extract_Weathercn_Weather(html = "", queryMeta = {}) {
  queryMeta = queryMeta ?? {};
  const text = String(html ?? "");
  if (!text && !queryMeta.observation) return null;
  const forecast = queryMeta.fields === "forecast";
  const observation = Read_Observation(text, queryMeta) ?? {};
  const title = Clean_Html(Extract_Tag_Blocks(text, "title")[0]?.innerHtml);
  const titleMatch = /(.+?)天气预报/.exec(title);
  const pageLabel = First_Text(observation.cityname, titleMatch?.[1], queryMeta.label, queryMeta.place, queryMeta.query);
  if (!pageLabel || !Location_Matches(queryMeta, pageLabel)) return null;
  const days = Weathercn_Days(text, queryMeta);
  if (forecast && !Has_Valid_Day(days)) return null;
  const tempC = Number_From_Text(observation.temp);
  if (!forecast && tempC === null) return null;
  const windFields = Wind_Fields(observation.WD);
  const precipitationMm = Number_From_Text(observation.rain24h ?? observation.rain);
  const sourceTime = Weathercn_Source_Time(text, observation, queryMeta);
  const aqi = Finite_Number(observation.aqi);
  const pm25 = Finite_Number(observation.aqi_pm25 ?? observation.aqi_pm2_5);
  return Build_Weather_Payload({
    location: Location_Fields(queryMeta, pageLabel, "weathercn"),
    localTime: sourceTime,
    sourceTime,
    sourceKind: "observation",
    source: "weathercn",
    tempC,
    feelsLikeC: null,
    humidity: Number_From_Text(observation.SD),
    windSpeedMps: Wind_To_Mps(observation.WS ?? observation.wse),
    windDir: windFields.windDir,
    windDirNote: windFields.windDirNote,
    condition: Text_Value(observation.weather) || null,
    aqi,
    pm25,
    precipitation: {
      amountMm: precipitationMm,
      state: precipitationMm === null ? "unknown" : precipitationMm > 0 ? "rain" : "none",
      intervalMin: null,
      intensityMmH: null,
      probability: null
    },
    days: forecast ? days : [],
    attribution: ["Weather data via WeatherCN"]
  });
}

function Weaoo_Link(value) {
  const link = Text_Value(value);
  if (!link || link.includes("\\") || link.includes("..") || link.includes("?") || link.includes("#")) return null;
  if (/^\/[A-Za-z0-9-]+\.html$/.test(link)) return link;
  const marker = link.startsWith(Weaoo_Forecast_Marker) ? Weaoo_Forecast_Marker : link.startsWith(Weaoo_Basic_Marker) ? Weaoo_Basic_Marker : "";
  if (!marker) return null;
  const remainder = link.slice(marker.length);
  return /^[A-Za-z0-9-]+\/$/.test(remainder) ? link : null;
}

function Weaoo_Link_For_Fields(link, fields) {
  const normalized = Weaoo_Link(link);
  if (!normalized) return null;
  if (/^\/[A-Za-z0-9-]+\.html$/.test(normalized)) return normalized;
  if (fields === "forecast") return normalized.startsWith(Weaoo_Forecast_Marker) ? normalized : Weaoo_Forecast_Marker + normalized.slice(Weaoo_Basic_Marker.length);
  return normalized.startsWith(Weaoo_Basic_Marker) ? normalized : Weaoo_Basic_Marker + normalized.slice(Weaoo_Forecast_Marker.length);
}

function Header_Cookie_Values(headers) {
  const values = [];
  if (!headers) return values;
  if (typeof headers.getSetCookie === "function") {
    const result = headers.getSetCookie();
    if (Array.isArray(result)) values.push(...result);
  }
  if (typeof headers.get === "function") {
    const result = headers.get("set-cookie");
    if (result) values.push(result);
  }
  if (typeof headers === "object") {
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() !== "set-cookie") continue;
      if (Array.isArray(value)) values.push(...value);
      else if (value) values.push(String(value));
    }
  }
  return values;
}

function Cookie_Values(cookieJar, url, headers) {
  const result = {};
  for (const line of Header_Cookie_Values(headers)) {
    const first = String(line).split(";", 1)[0];
    const separator = first.indexOf("=");
    if (separator > 0) result[first.slice(0, separator).trim()] = first.slice(separator + 1).trim();
  }
  const header = typeof cookieJar?.getHeader === "function" ? cookieJar.getHeader(url) : "";
  for (const part of Text_Value(header).split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0) result[part.slice(0, separator).trim()] = part.slice(separator + 1).trim();
  }
  return result;
}

function Weaoo_Challenge(html) {
  const text = String(html ?? "");
  return text.length < 20000 && /<script\b/i.test(text) && /document/i.test(text) && /cookie/i.test(text) && /secret/i.test(text) && /token/i.test(text);
}

function Apply_Weaoo_Challenge(cookieJar, url, headers) {
  if (typeof cookieJar?.setCookies !== "function") return false;
  const values = Cookie_Values(cookieJar, url, headers);
  const token = Text_Value(values[Cookie_Token_Name]);
  const secret = Finite_Number(values[Cookie_Secret_Name]);
  if (!token || secret === null) return false;
  cookieJar.setCookies(url, [Cookie_T_Name + "=" + token + "; Path=/", Cookie_R_Name + "=" + String(secret - 100) + "; Path=/"]);
  return true;
}

async function Request_Weaoo(transport, cookieJar, url, options, cfg, budget, signal, retryOptions = {}) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const requestOptions = attempt > 0 ? { ...options, ...retryOptions } : options;
    const response = await Request_Text(transport, url, { ...requestOptions, cookieJar }, cfg, budget, signal);
    if (response.reason === "aborted" || response.reason === "timeout") return response;
    if (!Weaoo_Challenge(response.text)) return response;
    if (attempt > 0 || !Apply_Weaoo_Challenge(cookieJar, url, response.headers)) return { ok: false, status: response.status, waf: { blocked: true, reason: "weaoo_challenge" } };
  }
  return { ok: false, waf: { blocked: true, reason: "weaoo_challenge" } };
}

function Weaoo_Search_Name(queryMeta = {}) {
  return Query_Name(queryMeta);
}

function Weaoo_Search_Result(data, queryMeta) {
  const entries = Array.isArray(data) ? data : [];
  const valid = entries.map((entry, index) => {
    const link = Weaoo_Link(entry?.link);
    const text = Clean_Html(entry?.text);
    const label = First_Text(text.split(/\s+-\s+/)[0], text);
    return { link, text, label, matchText: text, province: "", isScenic: /(?:景点|风景区)$/.test(text), index };
  }).filter((entry) => entry.link);
  if (!valid.length) return null;
  const ranked = Rank_Place_Candidates(valid, queryMeta);
  return ranked[0] ?? null;
}

function Weathercn_Code(value) {
  const code = Text_Value(typeof value === "string" ? value : value?.code ?? value?.id);
  return /^\d{5,12}$/.test(code) ? code : null;
}

function Geo_Candidate_High_Confidence(candidate) {
  if (!candidate) return false;
  const code = String(candidate.featureCode || "").toUpperCase();
  const population = Number(candidate.population);
  return code === "PPLC" || code === "PPLA" || (Number.isFinite(population) && population >= 1000000);
}

function Weathercn_Search_Result(data, queryMeta) {
  const entries = Array.isArray(data) ? data : [];
  const candidates = entries.map((entry, index) => {
    const fields = Text_Value(entry?.ref).split("~");
    const code = Weathercn_Code(fields[0]);
    if (!code) return null;
    const label = First_Text(fields[2], fields[1]);
    const enName = First_Text(fields[3], fields[5]);
    const province = First_Text(fields[9], fields[10]);
    const isScenic = /A$/i.test(code) || /(?:景区|景点|风景区|旅游区|公园|博物馆|植物园|动物园)$/.test(label);
    return { code, label, enName, province, isScenic, matchText: fields.join(" "), index };
  }).filter(Boolean);
  if (!candidates.length) return null;
  const ranked = Rank_Place_Candidates(candidates, queryMeta);
  if (!ranked.length) return null;
  const exact = ranked.filter((item) => Place_Match_Score(Query_Name(queryMeta), item.label) >= 100 && !item.isScenic);
  const geoCandidate = queryMeta.geoCandidate;
  let narrowed = exact;
  if (Geo_Candidate_High_Confidence(geoCandidate)) {
    const countryName = geoCandidate.countryCode ? Resolve_Country_Spec(geoCandidate.countryCode)?.zhName : "";
    const geoKeys = [geoCandidate.admin1, geoCandidate.country, countryName].map((value) => Normalize_City(value)).filter(Boolean);
    if (geoKeys.length) {
      const matched = exact.filter((item) => {
        const provinceKey = Normalize_City(item.province);
        return provinceKey && geoKeys.some((key) => provinceKey.includes(key) || key.includes(provinceKey));
      });
      if (matched.length) narrowed = matched;
    }
  }
  const top = narrowed[0] ?? ranked[0];
  const tokens = Place_Qualifier_Tokens(queryMeta);
  if (!tokens.length && narrowed.length > 1) {
    const provinceKeys = new Set(narrowed.map((item) => item.province || item.enName || item.label).filter(Boolean));
    if (provinceKeys.size > 1) {
      const ambiguous = narrowed.slice(0, 5).map((item) => ({
        name: item.label,
        admin1: item.province,
        admin2: "",
        country: "中国",
        countryCode: "CN",
        qualifier: item.province,
        adminTokens: item.province ? [item.province] : [],
        placeEn: item.enName,
        weathercnCode: item.code,
        lat: null,
        lon: null
      }));
      return { selected: null, ambiguous };
    }
  }
  return { selected: { code: top.code, label: top.label }, ambiguous: null };
}

export function Create_Page_Providers(ctx = {}) {
  const transport = ctx.transport;
  const cookieJar = ctx.cookieJar;
  const cache = ctx.cache;

  const Query_QWeather = async (queryMeta = {}, cfg = {}, signal, remainingMs) => {
    queryMeta = queryMeta ?? {};
    cfg = cfg ?? {};
    if (signal?.aborted) return Budget_Failure("aborted");
    if (queryMeta.fields === "forecast") return { ok: false, miss: true, reason: "forecast_unsupported" };
    const budget = Create_Request_Budget(cfg, remainingMs);
    if (budget.Remaining() <= 0) return Budget_Failure("timeout");
    const isPlace = queryMeta.kind === "place" || Boolean(queryMeta.place);
    const candidate = isPlace ? queryMeta.geoCandidate ?? {} : queryMeta;
    const lat = Finite_Number(candidate.lat);
    const lon = Finite_Number(candidate.lon);
    if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return { ok: false, miss: true };
    const key = Location_Key(queryMeta);
    let hid = QWeather_Hid(await Read_Location(cache, "qweather", key, queryMeta, cfg));
    if (!hid) {
      const searchUrl = QWeather_Search_Prefix + encodeURIComponent(String(lon)) + QWeather_Search_Middle + encodeURIComponent(String(lat));
      const search = await Request_Text(transport, searchUrl, { maxBodyBytes: 128 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern", cookieJar }, cfg, budget, signal);
      if (!search.ok || !search.text) return Response_Failure(search);
      const data = Parse_Json_Text(search.text);
      hid = QWeather_Hid(data?.success === true && data?.code === "0" ? data.data : null);
      if (!hid) return { ok: false, miss: true };
      await Write_Location(cache, "qweather", key, { hid }, queryMeta, cfg);
    }
    const pageUrl = QWeather_Weather_Prefix + encodeURIComponent(hid) + Page_Html_Suffix;
    const page = await Request_Text(transport, pageUrl, { maxBodyBytes: 2 * 1024 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern", cookieJar }, cfg, budget, signal);
    if (!page.ok || !page.text) return Response_Failure(page);
    const data = Extract_QWeather_Weather(page.text, queryMeta);
    return data ? { ok: true, data } : { ok: false, miss: true, status: page.status };
  };

  const Query_Weaoo = async (queryMeta = {}, cfg = {}, signal, remainingMs) => {
    queryMeta = queryMeta ?? {};
    cfg = cfg ?? {};
    if (signal?.aborted) return Budget_Failure("aborted");
    const budget = Create_Request_Budget(cfg, remainingMs);
    if (budget.Remaining() <= 0) return Budget_Failure("timeout");
    const searchName = Weaoo_Search_Name(queryMeta);
    if (!searchName) return { ok: false, miss: true };
    const key = Location_Key(queryMeta);
    const cached = await Read_Location(cache, "weaoo", key, queryMeta, cfg);
    let selected = { link: Weaoo_Link(typeof cached === "string" ? cached : cached?.link), text: Text_Value(cached?.text) };
    if (!selected.link) {
      const digest = createHash("md5").update(searchName + Weaoo_Search_Salt, "utf8").digest("hex");
      const searchUrl = Weaoo_Search_Prefix + encodeURIComponent(searchName) + "/" + digest;
      const search = await Request_Weaoo(transport, cookieJar, searchUrl, { maxBodyBytes: 128 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern" }, cfg, budget, signal, { stealthAccept: "api", headers: { "X-Requested-With": "XMLHttpRequest", Referer: new URL(Weaoo_Search_Prefix).origin + "/" } });
      if (!search.ok || !search.text) return Response_Failure(search);
      selected = Weaoo_Search_Result(Parse_Json_Text(search.text), queryMeta);
      if (!selected) return { ok: false, miss: true, status: search.status };
      await Write_Location(cache, "weaoo", key, { link: selected.link, text: selected.text }, queryMeta, cfg);
    }
    const link = Weaoo_Link_For_Fields(selected.link, queryMeta.fields);
    if (!link) return { ok: false, miss: true };
    const page = await Request_Weaoo(transport, cookieJar, Weaoo_Base_Url + link, { maxBodyBytes: 2 * 1024 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern" }, cfg, budget, signal);
    if (!page.ok || !page.text) return Response_Failure(page);
    const extractionMeta = { ...queryMeta, label: First_Text(queryMeta.label, selected.text) };
    if (queryMeta.fields === "forecast") {
      const currentLink = Weaoo_Link_For_Fields(selected.link, "basic");
      const currentPage = await Request_Weaoo(transport, cookieJar, Weaoo_Base_Url + currentLink, { maxBodyBytes: 2 * 1024 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern" }, cfg, budget, signal);
      if (!currentPage.ok || !currentPage.text) return Response_Failure(currentPage);
      extractionMeta.currentHtml = currentPage.text;
    }
    const data = Extract_Weaoo_Weather(page.text, extractionMeta);
    if (!data) return { ok: false, miss: true, status: page.status };
    return { ok: true, data };
  };

  const Query_Weathercn = async (queryMeta = {}, cfg = {}, signal, remainingMs) => {
    queryMeta = queryMeta ?? {};
    cfg = cfg ?? {};
    if (signal?.aborted) return Budget_Failure("aborted");
    const budget = Create_Request_Budget(cfg, remainingMs);
    if (budget.Remaining() <= 0) return Budget_Failure("timeout");
    const key = Location_Key(queryMeta);
    const cached = await Read_Location(cache, "weathercn", key, queryMeta, cfg);
    let code = Weathercn_Code(cached);
    let locationLabel = Text_Value(cached?.label);
    if (!code) {
      const rawName = Query_Name(queryMeta);
      const searchName = rawName.endsWith("市") && rawName.length >= 3 ? rawName.slice(0, -1) : rawName;
      if (!searchName) return { ok: false, miss: true };
      const search = await Request_Text(transport, Weathercn_Search_Prefix + encodeURIComponent(searchName), { maxBodyBytes: 128 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern", cookieJar, headers: { Referer: Weathercn_Referer, "X-Requested-With": "XMLHttpRequest" } }, cfg, budget, signal);
      if (!search.ok || !search.text) return Response_Failure(search);
      const searchResult = Weathercn_Search_Result(Parse_Json_Text(search.text), queryMeta);
      if (searchResult?.ambiguous?.length) return { ok: false, ambiguous: true, candidates: searchResult.ambiguous, status: search.status };
      const selected = searchResult?.selected;
      if (!selected) return { ok: false, miss: true, status: search.status };
      code = selected.code;
      locationLabel = selected.label;
      await Write_Location(cache, "weathercn", key, { code, label: locationLabel }, queryMeta, cfg);
    }
    const page = await Request_Text(transport, Weathercn_Page_Prefix + code + Weathercn_Page_Suffix, { maxBodyBytes: 2 * 1024 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern", cookieJar, headers: { Referer: Weathercn_Referer } }, cfg, budget, signal);
    if (!page.ok || !page.text) return Response_Failure(page);
    const observation = await Request_Text(transport, Weathercn_Observation_Prefix + code + Page_Html_Suffix, { maxBodyBytes: 128 * 1024, stealth: "chrome", stealthAccept: "document", profile: "browser-modern", cookieJar, headers: { Referer: Weathercn_Referer } }, cfg, budget, signal);
    if (!observation.ok || !observation.text) return Response_Failure(observation);
    const observationText = observation.text;
    const extractionMeta = { ...queryMeta, label: First_Text(queryMeta.label, locationLabel) };
    const data = Extract_Weathercn_Weather(page.text + "\n" + observationText, extractionMeta);
    if (!data) return { ok: false, miss: true, status: page.status };
    return { ok: true, data };
  };

  return { qweather: Query_QWeather, weaoo: Query_Weaoo, weathercn: Query_Weathercn };
}
