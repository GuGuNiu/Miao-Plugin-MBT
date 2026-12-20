import { Unseal_Text } from "../infra/Calypso.js";
import {
  Build_Weather_Payload,
  Map_Bing_Condition,
  Normalize_Baidu_Card,
  Normalize_Bing_Card,
  Normalize_Noaa_Metar,
  Normalize_OpenMeteo,
  Normalize_Wttr,
  Parse_Wind_Direction,
  Resolve_OpenMeteo_Probability,
  Temp_To_C,
  Wind_To_Mps
} from "./Normalize.js";
import { Create_Page_Providers } from "./Pages.js";
import { Normalize_Admin1_Label, Normalize_City, Parse_Place_Query, Resolve_Country_Spec, isCountryMatch, isPlaceFeature } from "./GeoLexicon.js";

const Baidu_Search_Url = Unseal_Text(["EbYEpvg5jPo6", "kVSae5fw3QWH", "qYu6u4KhNQ"]);
const Bing_Cn_Url = Unseal_Text(["MpU8d48RVTsGu", "JO2frfphxhG7I", "jhcKZDBT-kLw"]);
const Bing_Www_Url = Unseal_Text(["NJN9nHXPKqbv-", "R4sCz2jaJ_l8P", "qwUEeAXpYMjDg"]);
const OpenMeteo_Url = Unseal_Text(["NpH9on3oBrXbDtaS_P", "cuRBHVIYDVkiFp8K7D", "I7x10aDlsHn6DcY9Dw"]);
const OpenMeteo_Geo_Url = Unseal_Text(["OJ_jN6kg87O4UzXKzNtL9r", "XdUeWj1fuEzLbaI5Wl-Cv9", "dG1K51ZCiM9bMz-dvj7U"]);
const OpenMeteo_Air_Url = Unseal_Text(["W_zE75tTcj_sWNhdH8h-1YfD8", "K2RtiAbZV3VbvuOY5FZY-IexG", "BZH-5c6jKsYTZxLXZTPNHlYQ"]);
const Wttr_In_Url = Unseal_Text(["Op22Ep6M", "-I1fymgn", "USJuWna1"]);
const Wttr_Is_Url = Unseal_Text(["PJvD6xPr", "0D8gm8rM", "zDmMtM-U"]);
const Noaa_Metar_Url = Unseal_Text(["PpmF9pQzYwUKMPQ3sNld", "4DfIR6I0_BBqHxhsBpyz", "ZObdzB7aEHxIg4NhLwM"]);
const MetNo_Url = Unseal_Text(["QOdh8xMT8H0P4t4Y0mmNqoUUFXi", "VkCuFFrFqIAubBzGUJwr9pntNRD", "QUMrQZJC1fYohGh9CtRBTMOtXx"]);
const VisualCrossing_Url = Unseal_Text(["QuXVAXC0fXS-XhDliQjIN1Le9BYFVIKfLXPSrdG", "St3CqJxk6PBv47lV1G3UPHhc2mjCAedol7SgLs1", "0a34Kb92RBlr-H7v_kdnBC0dmIqdmYJepAguY"]);
const SevenTimer_Url = Unseal_Text(["ROP4tDGrcxkIjREn", "6dAcXFitcDPcSrYW", "-nu3h19WkVAts5QR"]);

function Decode_Code_Point(value, radix = 10) {
  const code = Number.parseInt(value, radix);
  return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}

function Strip_Html(text) {
  return String(text ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&deg;/gi, "°")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/gi, (_, code) => Decode_Code_Point(code))
    .replace(/&#x([\da-f]+);/gi, (_, code) => Decode_Code_Point(code, 16))
    .replace(/\\u([\da-f]{4})/gi, (_, code) => String.fromCharCode(Number.parseInt(code, 16)))
    .replace(/\\\//g, "/")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function Match_Pattern_Group(html, patterns = []) {
  for (const pat of patterns) {
    const m = pat.exec(html);
    if (m && m[1]) {
      const cleaned = Strip_Html(m[1]);
      if (cleaned) return cleaned;
    }
  }
  return "";
}

function Script_Matches_Query(query, label) {
  const q = String(query || "").trim().toLowerCase().replace(/(?:省|市|区|县|天气)$/g, "");
  const l = String(label || "").trim().toLowerCase();
  if (!q || !l) return false;
  const qCjk = (q.match(/[\u4e00-\u9fa5]/g) || []).join("");
  const lCjk = (l.match(/[\u4e00-\u9fa5]/g) || []).join("");
  if (qCjk || lCjk) {
    return Boolean(qCjk && lCjk && (lCjk.includes(qCjk) || qCjk.includes(lCjk)));
  }
  const qAscii = q.replace(/[^a-z0-9]/g, "");
  const lAscii = l.replace(/[^a-z0-9]/g, "");
  return qAscii.length >= 2 && lAscii.length >= 2 && (lAscii.includes(qAscii) || qAscii.includes(lAscii));
}

export function Extract_Bing_Weather_Html(html = "", queryMeta = {}) {
  const text = String(html || "");
  if (!text) return { matched: false, hasWeatherShell: false, card: null };
  const hasShellTokens = /(?:id=["']?wtr_|class=["'][^"']*(?:\bwtr_|\bb_wpt\b)|data-tag\s*=\s*["']weather["']|"WeatherAnswer"|"currentTemperature")/i.test(text);
  const ansStart = text.search(/id=["']?wtr_|class=["'][^"']*(?:\bwtr_|\bb_wpt\b)|data-tag=["']weather["']|"WeatherAnswer"/i);
  const slice = ansStart >= 0 ? text.slice(Math.max(0, ansStart - 400), ansStart + 40000) : text;

  let locationLabel = Match_Pattern_Group(slice, [
    /id=["']wtr_loc["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /class=["'][^"']*wtr_loc[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /class=["'][^"']*wtr_title[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /data-loc=["']([^"']+)["']/i,
    /"(?:locationName|displayName|formattedLocation|cityName)"\s*:\s*"([^"]+)"/i
  ]);

  let tempValue = null;
  let tempUnit = queryMeta.defaultUnit || "C";

  const unitAttrMatch = /data-unit=["']([CF])["']/i.exec(slice) || /"temperatureUnit"\s*:\s*"([CF])"/i.exec(slice);
  if (unitAttrMatch) tempUnit = unitAttrMatch[1].toUpperCase();

  const tempRaw = Match_Pattern_Group(slice, [
    /id=["']wtr_currTemp["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /class=["'][^"']*wtr_currTemp[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /data-temp=["'](-?\d+(?:\.\d+)?)["']/i,
    /"currentTemperature"\s*:\s*(-?\d+(?:\.\d+)?)/i
  ]);
  if (tempRaw) {
    const m = /(-?\d+(?:\.\d+)?)\s*(?:°\s*([CF]))?/i.exec(tempRaw);
    if (m) {
      tempValue = Number(m[1]);
      if (m[2]) tempUnit = m[2].toUpperCase();
    }
  }
  if (tempValue === null && hasShellTokens) {
    const unitSpanMatch = /<div[^>]+class=["'][^"']*wtr_currTemp[^"']*["'][^>]*>[\s\S]*?(-?\d+(?:\.\d+)?)[\s\S]*?(?:°\s*([CF]))?/i.exec(slice);
    if (unitSpanMatch) {
      tempValue = Number(unitSpanMatch[1]);
      if (unitSpanMatch[2]) tempUnit = unitSpanMatch[2].toUpperCase();
    }
  }
  const activeUnitMatch = /class=["'][^"']*wtr_unit[^"']*["'][^>]*>[\s\S]*?<[^>]+aria-selected=["']true["'][^>]*>[^<]*([CF])/i.exec(slice);
  if (activeUnitMatch) tempUnit = activeUnitMatch[1].toUpperCase();
  else {
    const nearbyUnitMatch = /class=["'][^"']*wtr_currUnit[^"']*["'][^>]*>[\s\S]*?([CF])\b/i.exec(slice) || /class=["'][^"']*wtr_unit[^"']*["'][^>]*>[\s\S]*?(?:°|&deg;)?\s*([CF])\b/i.exec(slice);
    if (nearbyUnitMatch) tempUnit = nearbyUnitMatch[1].toUpperCase();
  }

  if (!locationLabel || !Number.isFinite(tempValue)) {
    return { matched: false, hasWeatherShell: hasShellTokens, card: null };
  }
  if (queryMeta.query && !Script_Matches_Query(queryMeta.query, locationLabel)) {
    return { matched: false, hasWeatherShell: false, card: null };
  }

  const conditionText = Match_Pattern_Group(slice, [
    /id=["']wtr_caption["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /class=["'][^"']*wtr_caption[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /class=["'][^"']*wtr_condition[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /<img[^>]+id=["']?wtr_svg_[^"'>]*["']?[^>]+(?:alt|title|aria-label)=["']([^"']+)["']/i,
    /"currentCondition"\s*:\s*"([^"]+)"/i,
    /"skytext"\s*:\s*"([^"]+)"/i
  ]);

  const humRaw = Match_Pattern_Group(slice, [
    /id=["']wtr_currHumi["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /class=["'][^"']*wtr_currHumi[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /(?:湿度|Humidity)\s*[:：]?\s*(\d{1,3})\s*%/i,
    /"humidity"\s*:\s*(\d{1,3})/i
  ]);
  const humNumMatch = /(\d{1,3})/.exec(humRaw);
  const humidity = humNumMatch ? Number(humNumMatch[1]) : null;

  const windRaw = Match_Pattern_Group(slice, [
    /id=["']wtr_currWind["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /class=["'][^"']*wtr_currWind[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /(?:风力|风速|Wind)\s*[:：]?\s*([^<\n;]{1,40})/i,
    /"windSpeed"\s*:\s*"?([^",}]+)"?/i
  ]);
  let windValue = null;
  let windUnit = "m/s";
  let windDir = null;
  if (windRaw) {
    const wMatch = /(-?\d+(?:\.\d+)?)\s*(m\/s|mps|km\/h|kmh|mph|knots?|kts?)/i.exec(windRaw);
    if (wMatch) {
      windValue = Number(wMatch[1]);
      windUnit = wMatch[2];
    } else if (/\d+\s*级/.test(windRaw)) {
      windValue = windRaw;
    }
    const dirMatch = /(东北|东南|西北|西南|东|南|西|北|NNE|NNW|SSE|SSW|ENE|ESE|WNW|WSW|NE|NW|SE|SW|N|E|S|W|VRB)(?=$|[^A-Z])/i.exec(windRaw);
    if (dirMatch) windDir = dirMatch[1];
  }

  const precipRaw = Match_Pattern_Group(slice, [
    /(?:降水|降雨)\s*[:：]?\s*(\d{1,3})\s*%/i,
    /"precip(?:Probability)?"\s*:\s*(\d{1,3})/i
  ]);
  const precipMatch = /(\d{1,3})/.exec(precipRaw);

  const card = {
    locationLabel,
    tempValue,
    tempUnit,
    conditionText: Map_Bing_Condition(conditionText),
    humidity,
    windValue,
    windUnit,
    windDir,
    precipProb: precipMatch ? Number(precipMatch[1]) : null,
    observedAt: null
  };
  return { matched: true, hasWeatherShell: true, card };
}

function Normalize_Place_Token(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .split(/[·,，|/]/)[0]
    .replace(/\s+/g, "")
    .replace(/^中国/, "")
    .replace(/(?:天气|省|市|区|县)+$/g, "");
}

function Baidu_Matches_Query(query, label) {
  const q = Normalize_Place_Token(query);
  const l = Normalize_Place_Token(label);
  if (!q || !l) return false;
  if (q === l) return true;
  if (q.length < 2 || l.length < 2) return false;
  return l.includes(q) || q.includes(l);
}

export function Extract_Baidu_Weather_Html(html = "", queryMeta = {}) {
  const text = String(html || "");
  if (!text) return { matched: false, hasWeatherShell: false, card: null };
  const shellPattern = /(?:data-)?tpl\s*=\s*["'][^"']*weather|data-module\s*=\s*["'][^"']*weather|class=["'][^"']*(?:weather-current|weather-card|weather-general|weather-now)[^"']*["']|id=["'][^"']*weather[^"']*["']/i;
  const shellStart = text.search(shellPattern);
  const hasShellTokens = shellStart >= 0 || /"(?:currentTemperature|currentTemp|weatherText)"\s*:/i.test(text);
  const slice = shellStart >= 0 ? text.slice(Math.max(0, shellStart - 300), shellStart + 60000) : text;

  const locationLabel = Match_Pattern_Group(slice, [
    /class=["'][^"']*(?:weather-city|weather-location|current-city|current-location)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /data-(?:city|location)=["']([^"']+)["']/i,
    /"(?:cityName|locationName|displayName|districtName|city)"\s*:\s*"([^"]+)"/i
  ]);
  const tempRaw = Match_Pattern_Group(slice, [
    /class=["'][^"']*(?:weather-current-temp|current-temp|temp-now|now-temp|weather-temp)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /data-(?:current-temp|temperature)=["'](-?\d+(?:\.\d+)?(?:\s*°?\s*[CF])?)["']/i,
    /"(?:currentTemperature|currentTemp|temperatureNow)"\s*:\s*"?(-?\d+(?:\.\d+)?)/i
  ]);
  let tempValue = null;
  let tempUnit = "C";
  const unitAttrMatch = /data-unit=["']([CF])["']/i.exec(slice) || /"temperatureUnit"\s*:\s*"([CF])"/i.exec(slice);
  if (unitAttrMatch) tempUnit = unitAttrMatch[1].toUpperCase();
  const tempMatch = /(-?\d+(?:\.\d+)?)\s*(?:°\s*([CF]))?/i.exec(tempRaw);
  if (tempMatch) {
    tempValue = Number(tempMatch[1]);
    if (tempMatch[2]) tempUnit = tempMatch[2].toUpperCase();
  }
  if (!locationLabel || !Number.isFinite(tempValue)) {
    return { matched: false, hasWeatherShell: hasShellTokens, card: null };
  }
  if (queryMeta.query && !Baidu_Matches_Query(queryMeta.query, locationLabel)) {
    return { matched: false, hasWeatherShell: false, card: null };
  }

  const conditionText = Match_Pattern_Group(slice, [
    /class=["'][^"']*(?:weather-current-weather|weather-condition|current-condition|weather-text)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /"(?:weatherText|currentCondition|conditionText)"\s*:\s*"([^"]+)"/i
  ]);
  const feelsRaw = Match_Pattern_Group(slice, [
    /(?:体感温度|体感)\s*[:：]?\s*(-?\d+(?:\.\d+)?)\s*(?:°\s*[CF])?/i,
    /"(?:feelsLike|apparentTemperature)"\s*:\s*"?(-?\d+(?:\.\d+)?)/i
  ]);
  const feelsMatch = /(-?\d+(?:\.\d+)?)/.exec(feelsRaw);
  const humRaw = Match_Pattern_Group(slice, [
    /class=["'][^"']*(?:weather-humidity|current-humidity)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /(?:湿度|Humidity)\s*[:：]?\s*(\d{1,3})\s*%/i,
    /"humidity"\s*:\s*"?(\d{1,3})/i
  ]);
  const humMatch = /(\d{1,3})/.exec(humRaw);
  const windRaw = Match_Pattern_Group(slice, [
    /class=["'][^"']*(?:weather-wind|current-wind)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i,
    /(?:风力|风速|Wind)\s*[:：]?\s*([^<\n;]{1,50})/i,
    /"wind(?:Text|Speed)"\s*:\s*"?([^",}]+)"?/i
  ]);
  let windValue = null;
  let windUnit = "m/s";
  let windDir = null;
  if (windRaw) {
    const windMatch = /(-?\d+(?:\.\d+)?)\s*(m\/s|mps|km\/h|kmh|mph|knots?|kts?)/i.exec(windRaw);
    if (windMatch) {
      windValue = Number(windMatch[1]);
      windUnit = windMatch[2];
    } else if (/\d+\s*级/.test(windRaw)) {
      windValue = windRaw;
    }
    const dirMatch = /(东北偏北|西北偏北|东南偏南|西南偏南|东北|东南|西北|西南|东风|南风|西风|北风|东|南|西|北|NNE|NNW|SSE|SSW|ENE|ESE|WNW|WSW|NE|NW|SE|SW|N|E|S|W|VRB)/i.exec(windRaw);
    if (dirMatch) windDir = dirMatch[1].replace(/风$/, "");
  }
  const precipRaw = Match_Pattern_Group(slice, [
    /(?:降水|降雨)(?:概率)?\s*[:：]?\s*(\d{1,3})\s*%/i,
    /"precip(?:Probability)?"\s*:\s*"?(\d{1,3})/i
  ]);
  const precipMatch = /(\d{1,3})/.exec(precipRaw);
  const observedAt = Match_Pattern_Group(slice, [
    /(?:更新时间|观测时间|发布于)\s*[:：]?\s*([^<\n;]{1,40})/i,
    /"(?:observationTime|updateTime|observedAt)"\s*:\s*"([^"]+)"/i
  ]);
  return {
    matched: true,
    hasWeatherShell: true,
    card: {
      locationLabel,
      tempValue,
      tempUnit,
      conditionText: Map_Bing_Condition(conditionText),
      feelsLikeValue: feelsMatch ? Number(feelsMatch[1]) : null,
      humidity: humMatch ? Number(humMatch[1]) : null,
      windValue,
      windUnit,
      windDir,
      precipProb: precipMatch ? Number(precipMatch[1]) : null,
      observedAt: observedAt || null
    }
  };
}

export function Build_OpenMeteo_Url(lat, lon, fields = "basic") {
  const vars = "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,surface_pressure,dew_point_2m,visibility,precipitation_probability";
  const daily = fields === "forecast" ? "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant&forecast_days=15" : "&forecast_days=1";
  return `${OpenMeteo_Url}?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&current=${vars}&hourly=precipitation_probability${daily}&wind_speed_unit=ms&timezone=auto`;
}

export function Build_Air_Quality_Url(lat, lon) {
  const vars = "pm2_5,pm10,uv_index,us_aqi";
  return `${OpenMeteo_Air_Url}?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&current=${vars}&timezone=auto`;
}

export async function Fetch_Air_Quality(transport, lat, lon, cfg = {}, signal = null, remainingMs = null, Hades = null) {
  if (signal?.aborted) return null;
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!Number.isFinite(latNum) || !Number.isFinite(lonNum) || latNum < -90 || latNum > 90 || lonNum < -180 || lonNum > 180) return null;
  if (typeof transport?.Fetch_Json !== "function") return null;
  const budget = Number.isFinite(Number(remainingMs)) ? Math.max(1, Number(remainingMs)) : Number(cfg.Weather_Request_Timeout_Ms) || 8000;
  const timeoutMs = Math.min(Number(cfg.Weather_Request_Timeout_Ms) || 8000, budget);
  try {
    const res = await transport.Fetch_Json(Build_Air_Quality_Url(latNum, lonNum), { timeoutMs, maxBodyBytes: 256 * 1024, signal });
    if (!res?.ok || !res.data?.current) return null;
    const cur = res.data.current;
    const pm25 = Number.isFinite(Number(cur.pm2_5)) && cur.pm2_5 !== null ? Number(cur.pm2_5) : null;
    const pm10 = Number.isFinite(Number(cur.pm10)) && cur.pm10 !== null ? Number(cur.pm10) : null;
    const uvIndex = Number.isFinite(Number(cur.uv_index)) && cur.uv_index !== null ? Number(cur.uv_index) : null;
    const aqi = Number.isFinite(Number(cur.us_aqi)) && cur.us_aqi !== null ? Number(cur.us_aqi) : null;
    if (pm25 === null && pm10 === null && uvIndex === null && aqi === null) return null;
    return { pm25, pm10, uvIndex, aqi };
  } catch (err) {
    Hades?.D?.(`空气质量补数失败: ${err?.message ?? err}`);
    return null;
  }
}

function Enrich_Number(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function Merge_Enrichment_Days(days, daily) {
  const times = Array.isArray(daily?.time) ? daily.time : [];
  if (!times.length || !Array.isArray(days) || !days.length) return days;
  const indexByDate = new Map(times.map((date, index) => [String(date), index]));
  return days.map((day) => {
    const index = indexByDate.get(String(day?.date ?? ""));
    if (index === undefined) return day;
    const probability = Enrich_Number(daily.precipitation_probability_max?.[index]);
    const amount = Enrich_Number(daily.precipitation_sum?.[index]);
    if (probability === null && amount === null) return day;
    return {
      ...day,
      precipitationProbability: day.precipitationProbability ?? probability,
      precipitationMm: day.precipitationMm ?? amount
    };
  });
}

function Needs_Weather_Leg(payload, fields) {
  if (Enrich_Number(payload?.uvIndex) === null) return true;
  if (Enrich_Number(payload?.precipitation?.probability) === null) return true;
  if (Enrich_Number(payload?.dewPointC) === null || Enrich_Number(payload?.cloudCover) === null || Enrich_Number(payload?.windGustMps) === null || Enrich_Number(payload?.pressureHpa) === null || Enrich_Number(payload?.visibilityM) === null) return true;
  if (fields === "forecast" && Array.isArray(payload?.days) && payload.days.some((day) => Enrich_Number(day?.precipitationProbability) === null)) return true;
  return false;
}

function Needs_Air_Leg(payload) {
  if (Enrich_Number(payload?.pm25) === null || Enrich_Number(payload?.pm10) === null) return true;
  return Enrich_Number(payload?.uvIndex) === null;
}

function Merge_Enrichment(payload, enrichment) {
  const current = enrichment.current ?? {};
  const air = enrichment.air ?? null;
  const base = payload.precipitation ?? {};
  const amount = Enrich_Number(current.precipitation) ?? Enrich_Number(current.rain);
  const baseProbability = Enrich_Number(base.probability);
  const probability = baseProbability ?? Enrich_Number(enrichment.probability);
  const next = {
    ...payload,
    feelsLikeC: payload.feelsLikeC ?? Enrich_Number(current.apparent_temperature),
    dewPointC: payload.dewPointC ?? Enrich_Number(current.dew_point_2m),
    cloudCover: payload.cloudCover ?? Enrich_Number(current.cloud_cover),
    windSpeedMps: payload.windSpeedMps ?? Enrich_Number(current.wind_speed_10m),
    windGustMps: payload.windGustMps ?? Enrich_Number(current.wind_gusts_10m),
    windDir: payload.windDir ?? Parse_Wind_Direction(current.wind_direction_10m).dir,
    windDirNote: payload.windDirNote ?? Parse_Wind_Direction(current.wind_direction_10m).note,
    pressureHpa: payload.pressureHpa ?? Enrich_Number(current.surface_pressure),
    visibilityM: payload.visibilityM ?? Enrich_Number(current.visibility),
    uvIndex: payload.uvIndex ?? Enrich_Number(current.uv_index) ?? air?.uvIndex ?? null,
    pm25: payload.pm25 ?? air?.pm25 ?? null,
    pm10: payload.pm10 ?? air?.pm10 ?? null,
    aqi: payload.aqi ?? air?.aqi ?? null
  };
  const nextPrecip = { ...base };
  if (nextPrecip.amountMm === null || nextPrecip.amountMm === undefined) {
    nextPrecip.amountMm = amount;
    nextPrecip.state = amount === null ? "unknown" : amount > 0 ? "rain" : "none";
  }
  if (nextPrecip.probability === null || nextPrecip.probability === undefined) {
    nextPrecip.probability = probability;
  }
  next.precipitation = nextPrecip;
  if (enrichment.daily) next.days = Merge_Enrichment_Days(payload.days, enrichment.daily);
  return next;
}

export async function Enrich_Weather_Payload(transport, payload, options = {}) {
  const { cfg = {}, budgetMs = null, signal = null, fields = "basic", Hades = null, cache = null } = options;
  if (!payload || typeof transport?.Fetch_Json !== "function") return payload;
  const lat = Enrich_Number(payload.location?.lat);
  const lon = Enrich_Number(payload.location?.lon);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return payload;
  const wantWeather = Needs_Weather_Leg(payload, fields);
  const wantAir = Needs_Air_Leg(payload);
  if (!wantWeather && !wantAir) return payload;
  const budget = budgetMs !== null && budgetMs !== undefined && Number.isFinite(Number(budgetMs)) ? Math.max(1, Number(budgetMs)) : Number(cfg.Weather_Request_Timeout_Ms) || 8000;
  const deadlineAt = Date.now() + budget;
  const maxTimeout = Number(cfg.Weather_Request_Timeout_Ms) || 8000;
  const wantForecast = fields === "forecast";
  const cacheKey = cache ? `auster:enrich:v1:${lat.toFixed(3)},${lon.toFixed(3)}:${wantForecast ? "forecast" : "basic"}` : null;
  let cached = null;
  if (cacheKey && typeof cache.Get === "function") {
    cached = await cache.Get(cacheKey, cfg).catch(() => null);
  }
  let weatherData = cached?.weatherData ?? null;
  let air = cached?.air ?? null;
  const cacheComplete = Boolean(cached)
    && (!wantWeather || Boolean(weatherData))
    && (!wantAir || Boolean(air));
  if (!cacheComplete) {
    const requestJson = async (url, maxBodyBytes, label) => {
      let lastError = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const remaining = deadlineAt - Date.now();
        if (remaining <= 50) break;
        const timeoutMs = Math.min(maxTimeout, remaining);
        try {
          const res = await transport.Fetch_Json(url, { timeoutMs, maxBodyBytes, signal });
          if (res?.ok && res.data) return res;
          if (res?.status >= 400 && res?.status < 500) return res;
          lastError = new Error(`${label}状态 ${res?.status ?? 0}`);
        } catch (err) {
          lastError = err;
        }
      }
      if (lastError) throw lastError;
      return null;
    };
    const [weatherResult, airResult] = await Promise.allSettled([
      wantWeather ? requestJson(Build_OpenMeteo_Url(lat, lon, wantForecast ? "forecast" : "basic"), 512 * 1024, "天气补数") : Promise.resolve(null),
      wantAir ? requestJson(Build_Air_Quality_Url(lat, lon), 256 * 1024, "空气质量补数") : Promise.resolve(null)
    ]);
    const settle = (result, label) => {
      if (result.status === "fulfilled") return result.value;
      Hades?.D?.(`${label}失败: ${result.reason?.message ?? result.reason}`);
      return null;
    };
    const weatherRes = settle(weatherResult, "天气补数");
    const airRes = settle(airResult, "空气质量补数");
    weatherData = weatherRes?.ok && weatherRes.data ? weatherRes.data : null;
    const airCurrent = airRes?.ok ? airRes.data?.current : null;
    air = airCurrent
      ? {
          pm25: Enrich_Number(airCurrent.pm2_5),
          pm10: Enrich_Number(airCurrent.pm10),
          uvIndex: Enrich_Number(airCurrent.uv_index),
          aqi: Enrich_Number(airCurrent.us_aqi)
        }
      : null;
  }
  if (!weatherData && !air) return payload;
  const current = weatherData?.current ?? {};
  const probability = weatherData ? Resolve_OpenMeteo_Probability(weatherData, payload.localTime || current.time, wantForecast) : null;
  const merged = Merge_Enrichment(payload, {
    current,
    daily: wantForecast ? weatherData?.daily ?? null : null,
    air,
    probability
  });
  if (!cacheComplete && cacheKey && typeof cache?.Set === "function" && !Needs_Weather_Leg(merged, fields) && !Needs_Air_Leg(merged)) {
    await cache.Set(cacheKey, { weatherData, air }, 300, cfg).catch(() => null);
  }
  return merged;
}

export function Deduplicate_Geo_Candidates(results = []) {
  const out = [];
  const seen = new Set();
  for (const item of results) {
    if (!item || !Number.isFinite(Number(item.latitude)) || !Number.isFinite(Number(item.longitude))) continue;
    const key = `${String(item.name || "").toLowerCase()}|${String(item.country_code || item.country || "").toLowerCase()}|${String(item.admin1 || "").toLowerCase()}|${Number(item.latitude).toFixed(4)}|${Number(item.longitude).toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: item.id ?? null,
      name: String(item.name || ""),
      country: String(item.country || ""),
      countryCode: String(item.country_code || ""),
      admin1: Normalize_Admin1_Label(item.admin1 || ""),
      admin2: String(item.admin2 || ""),
      admin3: String(item.admin3 || ""),
      featureCode: String(item.feature_code || "").toUpperCase(),
      population: Number.isFinite(Number(item.population)) ? Number(item.population) : 0,
      timezone: String(item.timezone || ""),
      lat: Number(item.latitude),
      lon: Number(item.longitude)
    });
  }
  return out;
}

const Geo_Capital_Codes = new Set(["PPLC", "PPLA", "PPLA2"]);
const Geo_Split_Attempt_Max = 4;
const Min_Population = 50000;
const Population_Ratio = 5;
const Geo_Token_Pat = /[\s,，、·・]+/;
const Geo_Qualifier_Tail_Pat = /(特别行政区|自治区|自治州|地区|省|市)$/;

function Geo_Tier(candidate = {}) {
  const code = String(candidate.featureCode || "").toUpperCase();
  return Geo_Capital_Codes.has(code) ? 2 : code ? 1 : 0;
}

function Geo_Population(candidate = {}) {
  const value = Number(candidate.population);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function Rank_Geo_Candidates(candidates = []) {
  return [...candidates].sort((a, b) => Geo_Population(b) - Geo_Population(a) || Geo_Tier(b) - Geo_Tier(a));
}

function Pick_Dominant_Geo_Candidate(candidates = []) {
  if (candidates.length < 2) return null;
  const [top, second] = Rank_Geo_Candidates(candidates);
  if (Geo_Tier(top) >= 2 && Geo_Tier(top) > Geo_Tier(second)) return top;
  const topPopulation = Geo_Population(top);
  const secondPopulation = Geo_Population(second);
  return topPopulation > 0 && (secondPopulation === 0 || topPopulation >= secondPopulation * 5) ? top : null;
}

const City_Feature_Set = new Set(["PPLC", "PPLA", "PPLA2"]);
const City_Population_Min = 100000;

function Merge_Geo_Candidates(...lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const item of list || []) {
      const key = `${String(item.name || "").toLowerCase()}|${String(item.countryCode || item.country_code || "").toLowerCase()}|${String(item.admin1 || "").toLowerCase()}|${Number(item.lat ?? item.latitude).toFixed(4)}|${Number(item.lon ?? item.longitude).toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

function Geo_Is_City_Level(candidate = {}) {
  const code = String(candidate.featureCode || candidate.feature_code || "").toUpperCase();
  if (City_Feature_Set.has(code)) return true;
  const population = Number(candidate.population);
  return code.startsWith("PPL") && Number.isFinite(population) && population >= City_Population_Min;
}

function Build_Qualifier_Splits(raw = "") {
  const text = String(raw || "").trim();
  const splits = [];
  if (!text) return splits;
  const parts = text.split(Geo_Token_Pat).filter(Boolean);
  if (parts.length >= 2) {
    for (let index = 1; index < parts.length; index += 1) {
      const place = parts.slice(index).join(" ");
      if (place.length < 2) continue;
      splits.push({ qualifier: parts.slice(0, index).join(" "), place });
    }
  }
  const compact = parts.join("");
  if (compact.length >= 4 && parts.length === 1) {
    for (let cut = 2; cut <= compact.length - 2; cut += 1) {
      splits.push({ qualifier: compact.slice(0, cut), place: compact.slice(cut) });
    }
  }
  const seen = new Set();
  return splits.filter((split) => {
    const key = split.qualifier + "|" + split.place;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function Split_Qualifier_Tokens(qualifier = "") {
  return String(qualifier || "")
    .split(Geo_Token_Pat)
    .map((token) => token.replace(Geo_Qualifier_Tail_Pat, "").trim())
    .filter((token) => token.length >= 2);
}

function isQualifierMatch(candidate = {}, tokens = []) {
  if (!tokens.length) return true;
  const haystack = [candidate.country, candidate.admin1, candidate.admin2, candidate.admin3].filter(Boolean).join(" ").toLowerCase();
  return tokens.every((token) => haystack.includes(token.toLowerCase()));
}

export function Create_Providers(ctx = {}) {
  const { transport, cookieJar = null } = ctx;

  const Query_Baidu = async (queryMeta, cfg, signal, remainingMs) => {
    if (queryMeta.kind && queryMeta.kind !== "place") return { ok: false, miss: true };
    const query = String(queryMeta.place || queryMeta.query || "").trim();
    if (!query) return { ok: false, miss: true };
    const searchKeyword = String((queryMeta.qualifier && queryMeta.query) || query).trim();
    const searchUrl = Baidu_Search_Url + "?wd=" + encodeURIComponent(searchKeyword + "天气") + "&ie=utf-8";
    const timeoutMs = Math.min(cfg.Weather_Request_Timeout_Ms, Math.max(1, remainingMs));
    const ssrRes = await transport.Fetch_Text(searchUrl, {
      timeoutMs,
      maxBodyBytes: 2 * 1024 * 1024,
      stealth: "chrome",
      stealthAccept: "document",
      profile: "browser-modern",
      cookieJar,
      signal
    });
    const baiduBrowser = () => ({
      ok: false,
      browserNeeded: true,
      browser: {
        source: "baidu",
        url: searchUrl,
        queryMeta: { query },
        waitSelector: "[data-tpl='weather'], [tpl='weather'], [data-module='weather'], .weather-current, .weather-card, #wtr_currTemp",
        kind: "auster_baidu"
      },
      status: ssrRes.status
    });
    if (ssrRes.waf?.blocked) {
      return { ok: false, waf: ssrRes.waf, status: ssrRes.status };
    }
    const extracted = Extract_Baidu_Weather_Html(ssrRes.text, { query });
    if (!extracted.matched && (extracted.hasWeatherShell || cfg.Weather_Browser_Fallback)) {
      return baiduBrowser();
    }
    if (!extracted.matched) return { ok: false, miss: true, status: ssrRes.status };
    const normalized = Normalize_Baidu_Card(extracted.card, { query });
    if (!normalized) return { ok: false, miss: true };
    return { ok: true, data: normalized };
  };

  const Query_Bing = async (queryMeta, cfg, signal, remainingMs) => {
    const query = String(queryMeta.place || queryMeta.query || "").trim();
    if (!query) return { ok: false, miss: true };
    const searchKeyword = String((queryMeta.qualifier && queryMeta.query) || query).trim();
    const useCn = !/^[a-zA-Z0-9\s,.-]+$/.test(searchKeyword);
    const baseUrl = useCn ? Bing_Cn_Url : Bing_Www_Url;
    const qParam = useCn ? `${searchKeyword}天气` : `${searchKeyword} weather`;
    const searchUrl = `${baseUrl}?q=${encodeURIComponent(qParam)}&setlang=${useCn ? "zh-hans&cc=cn" : "en-us"}`;
    const timeoutMs = Math.min(cfg.Weather_Request_Timeout_Ms, Math.max(1, remainingMs));
    const ssrRes = await transport.Fetch_Text(searchUrl, {
      timeoutMs,
      maxBodyBytes: 2 * 1024 * 1024,
      stealth: "chrome",
      stealthAccept: "document",
      profile: "browser-modern",
      cookieJar,
      signal
    });
    const bingBrowser = () => ({
      ok: false,
      browserNeeded: true,
      browser: {
        source: "bing",
        url: searchUrl,
        queryMeta: { query, defaultUnit: "C" },
        waitSelector: "#wtr_currTemp, .wtr_currTemp, [data-tag='weather'], #wtr_loc, .b_weather",
        kind: "auster_bing"
      },
      status: ssrRes.status
    });
    if (ssrRes.waf?.blocked) {
      return { ok: false, waf: ssrRes.waf, status: ssrRes.status };
    }
    const extracted = Extract_Bing_Weather_Html(ssrRes.text, { query, defaultUnit: "C" });
    if (!extracted.matched && (extracted.hasWeatherShell || cfg.Weather_Browser_Fallback)) {
      return bingBrowser();
    }
    if (!extracted.matched) return { ok: false, miss: true, status: ssrRes.status };
    const normalized = Normalize_Bing_Card(extracted.card, { query });
    if (!normalized) return { ok: false, miss: true };
    return { ok: true, data: normalized };
  };

  const Query_Browser = async (candidate, cfg, signal, remainingMs) => {
    if (!candidate?.url) return { ok: false, miss: true };
    const domRes = await transport.Fetch_Page_Dom(candidate.url, {
      timeoutMs: Math.min(6000, Math.max(1, remainingMs)),
      waitSelector: candidate.waitSelector,
      kind: candidate.kind || `auster_${candidate.source}`,
      signal
    });
    if (domRes?.waf?.blocked) return { ok: false, waf: domRes.waf, status: domRes.status };
    if (!domRes?.ok || !domRes.html) return { ok: false, miss: true, status: domRes?.status };
    const extracted = candidate.source === "baidu"
      ? Extract_Baidu_Weather_Html(domRes.html, candidate.queryMeta)
      : Extract_Bing_Weather_Html(domRes.html, candidate.queryMeta);
    if (!extracted.matched) return { ok: false, miss: true, status: domRes.status };
    const normalized = candidate.source === "baidu"
      ? Normalize_Baidu_Card(extracted.card, candidate.queryMeta)
      : Normalize_Bing_Card(extracted.card, candidate.queryMeta);
    return normalized ? { ok: true, data: normalized } : { ok: false, miss: true };
  };

  const Geocode_Place = async (query, cfg, signal, remainingMs) => {
    const deadlineAt = Date.now() + Math.max(0, Number(remainingMs) || 0);
    const parsed = Parse_Place_Query(query);
    const raw = parsed.raw;
    if (!raw) return { resolved: false, candidates: [] };
    let targetName = parsed.place || raw;
    let countryCode = parsed.countryCode || "";
    let hint = parsed.qualifier || "";
    let cityFilter = "";
    let qualifierTokens = [...(parsed.adminTokens || [])];
    const placeEn = parsed.placeEn || "";
    const displayName = parsed.displayName || "";

    const fetchGeo = async (name, cc = "") => {
      if (Date.now() >= deadlineAt || !name) return [];
      const countryParam = cc ? `&countryCode=${encodeURIComponent(cc)}` : "";
      const url = `${OpenMeteo_Geo_Url}?name=${encodeURIComponent(name)}&count=10&language=zh${countryParam}&format=json`;
      const res = await transport.Fetch_Json(url, {
        timeoutMs: Math.min(cfg.Weather_Request_Timeout_Ms, Math.max(1, deadlineAt - Date.now())),
        maxBodyBytes: 512 * 1024,
        signal
      });
      if (res.waf?.blocked) throw Object.assign(new Error("地理编码受限"), { waf: res.waf, status: res.status });
      return Deduplicate_Geo_Candidates(res.data?.results || []).filter(isPlaceFeature);
    };

    const filterCandidates = (list) => {
      let filtered = [...list];
      if (countryCode || hint) {
        filtered = filtered.filter((candidate) => (countryCode ? isCountryMatch(candidate, countryCode, hint) : isQualifierMatch(candidate, [hint])));
      }
      if (qualifierTokens.length) {
        filtered = filtered.filter((candidate) => isQualifierMatch(candidate, qualifierTokens));
      }
      if (cityFilter) {
        const stem = cityFilter.replace(/市$/, "");
        const narrowedCity = filtered.filter((candidate) =>
          [candidate.admin1, candidate.admin2, candidate.name].some((field) => field && (field === cityFilter || field.includes(cityFilter) || field === stem))
        );
        if (narrowedCity.length > 0) filtered = narrowedCity;
      }
      return filtered;
    };

    let candidates = [];
    if (raw === targetName) {
      candidates = filterCandidates(await fetchGeo(raw, countryCode));
    } else {
      const directRaw = filterCandidates(await fetchGeo(raw, countryCode));
      if (directRaw.length) {
        candidates = directRaw;
      } else {
        candidates = filterCandidates(await fetchGeo(targetName, countryCode));
        if (!candidates.length && targetName.endsWith("市") && targetName.length >= 3) {
          cityFilter = targetName;
          targetName = targetName.slice(0, -1);
          candidates = filterCandidates(await fetchGeo(targetName, countryCode));
        }
      }
    }

    if (!candidates.length && placeEn) {
      candidates = filterCandidates(await fetchGeo(placeEn, countryCode));
      if (candidates.length) targetName = placeEn;
    }

    if (!candidates.length && !countryCode && !hint && raw.endsWith("市") && raw.length >= 3) {
      cityFilter = raw;
      targetName = raw.slice(0, -1);
      candidates = filterCandidates(await fetchGeo(targetName, ""));
    }

    if (!candidates.length && !countryCode && !hint && /\s+/.test(raw)) {
      const parts = raw.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        const countrySpec = Resolve_Country_Spec(parts[0]);
        if (countrySpec) {
          countryCode = countrySpec.code;
          hint = countrySpec.zhName;
        } else {
          hint = parts[0];
        }
        targetName = parts.slice(1).join(" ");
        candidates = filterCandidates(await fetchGeo(targetName, countryCode));
      }
    }

    if (!candidates.length && !countryCode && !hint) {
      const splits = Build_Qualifier_Splits(raw).slice(0, Geo_Split_Attempt_Max);
      for (const split of splits) {
        const countrySpec = Resolve_Country_Spec(split.qualifier);
        const tokens = countrySpec ? [] : Split_Qualifier_Tokens(split.qualifier);
        if (!countrySpec && !tokens.length) continue;
        const fetched = await fetchGeo(split.place, countrySpec?.code || "");
        if (!fetched.length) continue;
        const matched = fetched.filter((candidate) => (countrySpec ? isCountryMatch(candidate, countrySpec.code, countrySpec.zhName) : isQualifierMatch(candidate, tokens)));
        if (!matched.length) continue;
        candidates = matched;
        targetName = split.place;
        if (countrySpec) {
          countryCode = countrySpec.code;
          hint = countrySpec.zhName;
        } else {
          qualifierTokens = tokens;
        }
        break;
      }
    }

    const Is_Weak_Cn_Target = /^[\u4e00-\u9fa5]+$/.test(targetName) && !/[区县镇村乡]$/.test(targetName);
    if (!candidates.some(Geo_Is_City_Level) && Is_Weak_Cn_Target && !qualifierTokens.length && !hint && deadlineAt - Date.now() > 1200) {
      if (!targetName.endsWith("市")) {
        const cityResults = filterCandidates(await fetchGeo(targetName + "市", countryCode || "CN"));
        if (cityResults.length) candidates = Merge_Geo_Candidates(cityResults, candidates);
      }
      if (!candidates.some(Geo_Is_City_Level) && placeEn && deadlineAt - Date.now() > 1200) {
        const enResults = filterCandidates(await fetchGeo(placeEn, countryCode || "CN"));
        if (enResults.length) {
          candidates = Merge_Geo_Candidates(enResults, candidates);
          targetName = placeEn;
        }
      }
    }
    const City_Level = candidates.filter(Geo_Is_City_Level);
    if (City_Level.length > 0) candidates = City_Level;
    candidates = filterCandidates(candidates);
    if (candidates.length > 1) {
      const expected = targetName.trim().toLowerCase();
      const expectedDisplay = displayName.trim().toLowerCase();
      const exactName = candidates.filter((candidate) => {
        const name = String(candidate.name || "").trim().toLowerCase();
        return name === expected || (expectedDisplay && name === expectedDisplay);
      });
      if (exactName.length > 0 && exactName.length < candidates.length) {
        const topOverall = Rank_Geo_Candidates(candidates)[0];
        const topExact = Rank_Geo_Candidates(exactName)[0];
        const overallPop = Geo_Population(topOverall);
        const exactPop = Geo_Population(topExact);
        const strongOther = overallPop >= Min_Population && overallPop >= Math.max(exactPop, 1) * Population_Ratio;
        if (!strongOther) candidates = exactName;
      }
    }

    if (!candidates.length) {
      return { resolved: false, reason: countryCode || hint || qualifierTokens.length ? "qualifier_mismatch" : "not_found", candidates: [] };
    }
    const Format_Candidate = (candidate, forceName = false) => {
      if (!displayName) return candidate;
      const candidateName = String(candidate.name ?? "").trim().toLowerCase();
      const candKey = Normalize_City(candidate.name);
      const targetKey = Normalize_City(targetName);
      const displayKey = Normalize_City(displayName);
      const sameEn = placeEn && candidateName === placeEn.toLowerCase();
      const candidateCode = String(candidate.countryCode ?? candidate.country_code ?? "").trim().toUpperCase();
      const sameCountry = forceName && Boolean(countryCode) && candidateCode === countryCode.toUpperCase();
      const matchesQuery = candKey === targetKey || candKey === displayKey;
      if (!sameEn && !matchesQuery && !sameCountry) return candidate;
      const admin1 = String(candidate.admin1 ?? "").trim();
      const adminKey = Normalize_City(admin1);
      const enKey = Normalize_City(placeEn);
      const admin1Clean = admin1 && (adminKey === enKey || adminKey === candKey) ? "" : candidate.admin1;
      return { ...candidate, name: displayName, admin1: admin1Clean ? Normalize_Admin1_Label(admin1Clean) : admin1Clean };
    };
    if (candidates.length === 1) return { resolved: true, candidate: Format_Candidate(candidates[0], true), candidates: candidates.map((item) => Format_Candidate(item)) };
    const ranked = Rank_Geo_Candidates(candidates);
    if (cfg?.Weather_Geo_Auto_Resolve !== false) {
      const dominant = Pick_Dominant_Geo_Candidate(ranked);
      if (dominant) return { resolved: true, candidate: Format_Candidate(dominant, true), candidates: ranked.map((item) => Format_Candidate(item)) };
    }
    return { resolved: false, ambiguous: true, candidates: ranked.slice(0, 5).map((item) => Format_Candidate(item)) };
  };

  const Query_OpenMeteo = async (queryMeta, cfg, signal, remainingMs) => {
    const deadlineAt = Date.now() + Math.max(0, Number(remainingMs) || 0);
    let lat = queryMeta.lat;
    let lon = queryMeta.lon;
    let label = queryMeta.label || "";
    let timezone = queryMeta.timezone || null;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      if (queryMeta.geoCandidate) {
        lat = queryMeta.geoCandidate.lat;
        lon = queryMeta.geoCandidate.lon;
        label = [queryMeta.geoCandidate.country, queryMeta.geoCandidate.admin1, queryMeta.geoCandidate.name].filter(Boolean).join(" · ");
        timezone = queryMeta.geoCandidate.timezone || null;
      } else {
        return { ok: false, miss: true };
      }
    }
    const url = Build_OpenMeteo_Url(lat, lon, queryMeta.fields);
    const res = await transport.Fetch_Json(url, {
      timeoutMs: Math.min(cfg.Weather_Request_Timeout_Ms, Math.max(1, remainingMs)),
      maxBodyBytes: 512 * 1024,
      signal
    });
    if (res.waf?.blocked) return { ok: false, waf: res.waf, status: res.status };
    if (!res.ok || !res.data) return { ok: false, status: res.status, miss: res.status === 400 || res.status === 404 };
    const normalized = Normalize_OpenMeteo(res.data, {
      query: queryMeta.query,
      label: label || `${lon.toFixed(4)},${lat.toFixed(4)}`,
      lat,
      lon,
      timezone,
      geoCandidate: queryMeta.geoCandidate ?? null,
      geoSource: queryMeta.geoCandidate ? "open-meteo-geo" : "coords",
      fields: queryMeta.fields
    });
    if (!normalized) return { ok: false, miss: true };
    if (signal?.aborted) return { ok: false, reason: "aborted" };
    const air = await Fetch_Air_Quality(transport, lat, lon, cfg, signal, deadlineAt - Date.now(), ctx.Hades ?? null);
    if (air) {
      normalized.uvIndex = air.uvIndex ?? normalized.uvIndex;
      normalized.pm25 = air.pm25 ?? normalized.pm25;
      normalized.pm10 = air.pm10 ?? normalized.pm10;
      normalized.aqi = air.aqi ?? normalized.aqi;
    }
    return { ok: true, data: normalized };
  };

  const Wttr_Query_Accepted = (data, queryMeta = {}) => {
    const label = String(data?.location?.label ?? "").toLowerCase();
    const query = String(queryMeta.place || queryMeta.query || "").trim().toLowerCase();
    const placeEn = String(queryMeta.placeEn || "").trim().toLowerCase();
    const displayName = String(queryMeta.displayName || "").trim().toLowerCase();
    if (!label) return false;
    if (query && label.includes(query)) return true;
    if (placeEn && label.includes(placeEn)) return true;
    if (displayName && label.includes(displayName)) return true;
    return !query && !placeEn && !displayName;
  };

  const Query_Wttr = async (queryMeta, cfg, signal, remainingMs) => {
    const deadlineAt = Date.now() + Math.max(0, Number(remainingMs) || 0);
    const target = Number.isFinite(queryMeta.lat) && Number.isFinite(queryMeta.lon)
      ? `${queryMeta.lat.toFixed(4)},${queryMeta.lon.toFixed(4)}`
      : queryMeta.geoCandidate
        ? `${queryMeta.geoCandidate.lat.toFixed(4)},${queryMeta.geoCandidate.lon.toFixed(4)}`
        : queryMeta.placeEn || (queryMeta.qualifier && queryMeta.query) || queryMeta.place || queryMeta.icao || queryMeta.query;
    if (!target) return { ok: false, miss: true };
    const bases = [Wttr_In_Url, Wttr_Is_Url];
    let lastFail = { ok: false, miss: true };
    for (const base of bases) {
      if (signal?.aborted) break;
      if (Date.now() >= deadlineAt) {
        lastFail = { ok: false, reason: "deadline" };
        break;
      }
      const url = `${base}${encodeURIComponent(String(target))}?format=j1&m&lang=zh-cn`;
      const res = await transport.Fetch_Json(url, {
        timeoutMs: Math.min(cfg.Weather_Request_Timeout_Ms, Math.max(1, deadlineAt - Date.now())),
        maxBodyBytes: 512 * 1024,
        signal
      });
      if (res.waf?.blocked) {
        lastFail = { ok: false, waf: res.waf, status: res.status };
        continue;
      }
      if (!res.ok || !res.data || typeof res.data === "string" && /unknown location/i.test(res.data)) {
        lastFail = { ok: false, status: res.status, miss: res.status === 404 || res.status === 400 };
        continue;
      }
      const normalized = Normalize_Wttr(res.data, { query: queryMeta.query, label: queryMeta.label, fields: queryMeta.fields });
      if (normalized && Wttr_Query_Accepted(normalized, queryMeta)) return { ok: true, data: normalized };
      lastFail = { ok: false, miss: true, reason: "geo_mismatch" };
    }
    return lastFail;
  };

  const Query_Noaa = async (queryMeta, cfg, signal, remainingMs) => {
    const icao = String(queryMeta.icao || "").trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(icao)) return { ok: false, miss: true };
    const url = `${Noaa_Metar_Url}?ids=${encodeURIComponent(icao)}&format=json`;
    const res = await transport.Fetch_Json(url, {
      timeoutMs: Math.min(cfg.Weather_Request_Timeout_Ms, Math.max(1, remainingMs)),
      maxBodyBytes: 512 * 1024,
      signal
    });
    if (res.waf?.blocked) return { ok: false, waf: res.waf, status: res.status };
    if (res.status === 204 || res.empty) return { ok: false, empty204: true, status: 204 };
    if (!res.ok || !res.data) return { ok: false, status: res.status, miss: res.status === 404 || res.status === 400 };
    const normalized = Normalize_Noaa_Metar(res.data, { query: queryMeta.query });
    if (!normalized) return { ok: false, empty204: true };
    return { ok: true, data: normalized };
  };

  const Query_MetNo = async (queryMeta, cfg, signal, remainingMs, snapshot = null) => {
    const lat = queryMeta.lat ?? queryMeta.geoCandidate?.lat;
    const lon = queryMeta.lon ?? queryMeta.geoCandidate?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { ok: false, miss: true };
    const url = `${MetNo_Url}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`;
    const res = await transport.Fetch_Json(url, {
      timeoutMs: Math.min(cfg.Weather_Request_Timeout_Ms, Math.max(1, remainingMs)),
      maxBodyBytes: 512 * 1024,
      lastModified: snapshot?.lastModified || undefined,
      etag: snapshot?.etag || undefined,
      signal
    });
    if (res.status === 403 || res.waf?.status === 403) {
      return { ok: false, status: 403, waf: { blocked: true, status: 403, reason: "metno_403" } };
    }
    if (res.status === 304 || res.notModified) {
      return snapshot?.data
        ? { ok: true, notModified: true, status: 304, data: snapshot.data, snapshotHit: true }
        : { ok: false, status: 304, reason: "snapshot_missing" };
    }
    if (res.waf?.blocked) return { ok: false, waf: res.waf, status: res.status };
    if (!res.ok || !res.data) return { ok: false, status: res.status, miss: res.status === 400 || res.status === 404 };
    const firstSeries = res.data?.properties?.timeseries?.[0];
    const details = firstSeries?.data?.instant?.details;
    if (!details || details.air_temperature === null || details.air_temperature === undefined || details.air_temperature === "" || !Number.isFinite(Number(details.air_temperature))) return { ok: false, miss: true };
    const sourceTime = firstSeries?.time || null;
    const next1 = firstSeries?.data?.next_1_hours;
    const next6 = firstSeries?.data?.next_6_hours;
    const symbol = next1?.summary?.symbol_code || next6?.summary?.symbol_code || "";
    const next1Amount = Enrich_Number(next1?.details?.precipitation_amount);
    const next6Amount = Enrich_Number(next6?.details?.precipitation_amount);
    const precipAmount = next1Amount ?? next6Amount;
    const intervalMin = next1Amount !== null ? 60 : next6Amount !== null ? 360 : null;
    const condition = [next1?.summary?.symbol_code, next6?.summary?.symbol_code].map((item) => [item, null]).length ? (() => {
      const codes = [next1?.summary?.symbol_code, next6?.summary?.symbol_code].filter(Boolean);
      for (const code of codes) {
        const raw = String(code).toLowerCase().replace(/[_-]+/g, "");
        if (raw.includes("thunder")) return raw.includes("snow") ? "雷阵雪" : "雷阵雨";
        if (raw.includes("sleet")) return raw.includes("light") ? "小雨夹雪" : "雨夹雪";
        if (raw.includes("snow")) return raw.includes("heavy") ? "大雪" : raw.includes("shower") ? "阵雪" : raw.includes("light") ? "小雪" : "雪";
        if (raw.includes("rain")) return raw.includes("heavy") ? "大雨" : raw.includes("shower") ? "阵雨" : raw.includes("light") ? "小雨" : "雨";
        if (raw.includes("fog")) return "雾";
        if (raw.includes("partlycloudy")) return "多云";
        if (raw.includes("cloudy")) return raw.includes("partly") ? "多云" : "阴";
        if (raw.includes("fair") || raw.includes("clearsky")) return "晴";
      }
      return null;
    })() : null;
    return {
      ok: true,
      headers: res.headers,
      data: Build_Weather_Payload({
        location: { query: queryMeta.query || "", label: queryMeta.label || `${lon.toFixed(4)},${lat.toFixed(4)}`, lat, lon, timezone: null, source: "metno" },
        localTime: sourceTime,
        sourceTime,
        sourceKind: "model",
        source: "metno",
        tempC: Temp_To_C(details.air_temperature, "C"),
        humidity: Number.isFinite(Number(details.relative_humidity)) ? Math.round(Number(details.relative_humidity)) : null,
        windSpeedMps: Wind_To_Mps(details.wind_speed, "m/s"),
        windGustMps: Wind_To_Mps(details.wind_speed_of_gust, "m/s"),
        windDir: Number.isFinite(Number(details.wind_from_direction)) ? Math.round(Number(details.wind_from_direction)) : null,
        pressureHpa: Enrich_Number(details.air_pressure ?? details.air_pressure_at_sea_level),
        cloudCover: Enrich_Number(details.cloud_area_fraction),
        visibilityM: (() => {
          const visibility = Enrich_Number(details.visibility_in_air);
          return visibility === null ? null : Math.round(visibility * 1000);
        })(),
        condition,
        precipitation: {
          state: precipAmount === null ? "unknown" : precipAmount > 0 ? "rain" : "none",
          intervalMin,
          amountMm: precipAmount,
          intensityMmH: null,
          probability: null
        },
        attribution: ["Weather data from MET Norway"]
      })
    };
  };

  const Query_VisualCrossing = async () => ({ ok: false, miss: true, reason: "unimplemented" });
  const Query_SevenTimer = async () => ({ ok: false, miss: true, reason: "unimplemented" });
  const pageProviders = Create_Page_Providers({ transport, cookieJar: ctx.cookieJar, cache: ctx.cache });

  return {
    ...pageProviders,
    airQuality: (lat, lon, cfg, signal, remainingMs) => Fetch_Air_Quality(transport, lat, lon, cfg, signal, remainingMs, ctx.Hades ?? null),
    enrich: (payload, options = {}) => Enrich_Weather_Payload(transport, payload, { ...options, cache: options.cache ?? ctx.cache ?? null, Hades: ctx.Hades ?? null }),
    browser: Query_Browser,
    baidu: Query_Baidu,
    bing: Query_Bing,
    geocode: Geocode_Place,
    openmeteo: Query_OpenMeteo,
    wttr: Query_Wttr,
    noaa: Query_Noaa,
    metno: Query_MetNo,
    visualcrossing: Query_VisualCrossing,
    seventimer: Query_SevenTimer
  };
}

export default {
  Extract_Baidu_Weather_Html,
  Extract_Bing_Weather_Html,
  Build_OpenMeteo_Url,
  Build_Air_Quality_Url,
  Fetch_Air_Quality,
  Enrich_Weather_Payload,
  Deduplicate_Geo_Candidates,
  Create_Providers,
  Urls: Object.freeze({
    Baidu_Search_Url,
    Bing_Cn_Url,
    Bing_Www_Url,
    OpenMeteo_Url,
    OpenMeteo_Geo_Url,
    OpenMeteo_Air_Url,
    Wttr_In_Url,
    Wttr_Is_Url,
    Noaa_Metar_Url,
    MetNo_Url,
    VisualCrossing_Url,
    SevenTimer_Url
  })
};
