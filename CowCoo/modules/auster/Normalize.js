import { Unseal_Text } from "../infra/Calypso.js";

const Wttr_Host_Label = Unseal_Text(["O5y0SL", "fDq0fY"]);
const OpenMeteo_Label = Unseal_Text(["N5BaP7KBZ", "vPEbb-s5H", "y74dCLR2A"]);

const Round_1 = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num * 10) / 10 : null;
};

const Num_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const Wmo_Code_Table = Object.freeze({
  0: "晴",
  1: "大部晴朗",
  2: "多云",
  3: "阴",
  45: "雾",
  48: "冻雾",
  51: "毛毛雨",
  53: "小毛毛雨",
  55: "浓毛毛雨",
  56: "轻冻毛毛雨",
  57: "冻毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  66: "轻冻雨",
  67: "冻雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  77: "米雪",
  80: "阵雨",
  81: "中阵雨",
  82: "强阵雨",
  85: "小阵雪",
  86: "大阵雪",
  95: "雷暴",
  96: "雷暴伴冰雹",
  99: "强雷暴伴冰雹"
});

const Wwo_Code_Table = Object.freeze({
  113: "晴",
  116: "局部多云",
  119: "多云",
  122: "阴",
  143: "轻雾",
  149: "烟霾",
  176: "零星小雨",
  179: "零星雨夹雪",
  182: "零星冻雨",
  185: "零星冰毛毛雨",
  200: "局地雷阵雨",
  227: "吹雪",
  230: "暴风雪",
  248: "雾",
  260: "冻雾",
  263: "零星毛毛雨",
  266: "毛毛雨",
  281: "冻毛毛雨",
  284: "强冻毛毛雨",
  293: "间歇小雨",
  296: "小雨",
  299: "间歇中雨",
  302: "中雨",
  305: "间歇大雨",
  308: "大雨",
  311: "轻冻雨",
  314: "冻雨",
  317: "轻雨夹雪",
  320: "雨夹雪",
  323: "零星小雪",
  326: "小雪",
  329: "零星中雪",
  332: "中雪",
  335: "零星大雪",
  338: "大雪",
  350: "冰粒",
  353: "小阵雨",
  356: "中到大阵雨",
  359: "暴雨",
  362: "小阵雨夹雪",
  365: "中到大雨夹雪",
  368: "小阵雪",
  371: "中到大阵雪",
  374: "轻冰粒阵雨",
  377: "强冰粒阵雨",
  386: "零星小雨伴雷电",
  389: "中到大雨伴雷电",
  392: "零星小雪伴雷电",
  395: "大雪伴雷电"
});

const Beaufort_Mps_Table = Object.freeze([0.2, 1.0, 2.5, 4.4, 6.7, 9.3, 12.3, 15.5, 18.9, 22.6, 26.5, 30.6, 34.0]);

function Iso_Hour_Key(value) {
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2})/.exec(String(value ?? "").trim());
  return match ? `${match[1]}T${String(match[2]).padStart(2, "0")}` : "";
}

function Iso_Date_Key(value) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value ?? "").trim());
  return match ? match[1] : "";
}

function Find_Hourly_Probability(hourly, currentTime) {
  const times = Array.isArray(hourly?.time) ? hourly.time : [];
  const probs = Array.isArray(hourly?.precipitation_probability) ? hourly.precipitation_probability : [];
  if (!times.length || !probs.length) return null;
  const target = Iso_Hour_Key(currentTime);
  let index = target ? times.findIndex((time) => Iso_Hour_Key(time) === target) : -1;
  if (index < 0 && target) {
    const targetDate = target.slice(0, 10);
    const targetHour = Number(target.slice(-2));
    let bestIndex = -1;
    let bestDiff = 99;
    times.forEach((time, itemIndex) => {
      const key = Iso_Hour_Key(time);
      if (!key || key.slice(0, 10) !== targetDate) return;
      const diff = Math.abs(Number(key.slice(-2)) - targetHour);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIndex = itemIndex;
      }
    });
    index = bestIndex;
  }
  if (index < 0) index = 0;
  return Num_Or_Null(probs[index]);
}

function Find_Daily_Probability(daily, currentTime) {
  const times = Array.isArray(daily?.time) ? daily.time : [];
  const probs = Array.isArray(daily?.precipitation_probability_max) ? daily.precipitation_probability_max : [];
  if (!times.length || !probs.length) return null;
  const date = Iso_Date_Key(currentTime);
  const index = date ? times.findIndex((time) => String(time) === date) : -1;
  return Num_Or_Null(probs[index >= 0 ? index : 0]);
}

export function Resolve_OpenMeteo_Probability(data, currentTime, allowDaily = true) {
  const hourlyProb = Find_Hourly_Probability(data?.hourly, currentTime);
  if (hourlyProb !== null) return hourlyProb;
  const currentProb = Num_Or_Null(data?.current?.precipitation_probability);
  if (currentProb !== null) return currentProb;
  return allowDaily ? Find_Daily_Probability(data?.daily, currentTime) : null;
}

function Wmo_Code_Label(code) {
  const key = Num_Or_Null(code);
  if (key === null) return "";
  return Wmo_Code_Table[key] ?? `天气编码 ${key}`;
}

function Wwo_Code_Label(code) {
  const key = Num_Or_Null(code);
  if (key === null) return "";
  return Wwo_Code_Table[key] ?? "";
}

function Prefer_Cn_Condition(desc, code) {
  const raw = String(desc ?? "").trim();
  if (raw && /[\u4e00-\u9fa5]/.test(raw)) return raw;
  const mapped = Wwo_Code_Label(code);
  return mapped || raw || Map_Wwo_Code(code);
}

export function Map_Wmo_Code(code) {
  const key = Num_Or_Null(code);
  if (key === null) return "原因还不清楚";
  return Wmo_Code_Table[key] ?? `天气编码 ${key}`;
}

export function Map_Wwo_Code(code) {
  const key = Num_Or_Null(code);
  if (key === null) return "原因还不清楚";
  return Wwo_Code_Table[key] ?? `WWO ${key}`;
}

export function Map_Bing_Condition(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const rules = [
    [/thunder|雷/i, "雷暴"],
    [/heavy\s*rain|暴雨|大雨/i, "大雨"],
    [/shower|阵雨/i, "阵雨"],
    [/rain|drizzle|小雨|中雨|雨/i, "雨"],
    [/snow|flurr|雪/i, "雪"],
    [/fog|mist|haze|雾|霾/i, "雾/霾"],
    [/overcast|阴/i, "阴"],
    [/partly\s*cloudy|mostly\s*cloudy|cloudy|多云/i, "多云"],
    [/mostly\s*sunny|partly\s*sunny|clear|sunny|晴/i, "晴"]
  ];
  if (/[\u4e00-\u9fa5]/.test(raw) && raw.length <= 16) return raw;
  for (const [pat, label] of rules) {
    if (pat.test(raw)) return label;
  }
  return raw.slice(0, 24);
}

export function Map_Metar_Condition(rawOb = "", wxString = "", coverText = "") {
  const wx = String(wxString || "").trim().toUpperCase();
  if (wx) {
    if (wx.includes("TS")) return "雷暴";
    if (wx.includes("SN")) return "雪";
    if (wx.includes("FZRA") || wx.includes("FZDZ")) return "冻雨";
    if (wx.includes("SHRA")) return "阵雨";
    if (wx.includes("RA") || wx.includes("DZ")) return "雨";
    if (wx.includes("FG")) return "雾";
    if (wx.includes("BR") || wx.includes("HZ")) return "轻雾/霾";
  }
  const cover = String(coverText || rawOb || "").toUpperCase();
  if (/\bOVC\b/.test(cover)) return "阴";
  if (/\bBKN\b/.test(cover)) return "多云";
  if (/\bSCT\b/.test(cover)) return "疏云";
  if (/\b(FEW|CLR|SKC|CAVOK)\b/.test(cover)) return "晴";
  return null;
}

export function Temp_To_C(value, unit = "C") {
  const num = Num_Or_Null(value);
  if (num === null) return null;
  const u = String(unit || "C").trim().toUpperCase();
  if (u === "F" || u === "°F" || u === "FAHRENHEIT") return Round_1(((num - 32) * 5) / 9);
  return Round_1(num);
}

export function Wind_To_Mps(value, unit = "m/s") {
  if (typeof value === "string") {
    const scaleMatch = /(\d+)\s*级/.exec(value);
    if (scaleMatch) {
      const idx = Math.max(0, Math.min(12, Number(scaleMatch[1])));
      return Beaufort_Mps_Table[idx];
    }
    const inlineMatch = /(-?\d+(?:\.\d+)?)\s*(m\/s|mps|km\/h|kmh|mph|knots?|kts?)/i.exec(value);
    if (inlineMatch) return Wind_To_Mps(Number(inlineMatch[1]), inlineMatch[2]);
  }
  const num = Num_Or_Null(value);
  if (num === null || num < 0) return null;
  const u = String(unit || "m/s").trim().toLowerCase();
  if (u === "m/s" || u === "mps") return Round_1(num);
  if (u === "km/h" || u === "kmh" || u === "kph") return Round_1(num / 3.6);
  if (u === "mph") return Round_1(num * 0.44704);
  if (u === "kt" || u === "kts" || u === "knot" || u === "knots") return Round_1(num * 0.514444);
  return null;
}

export function Visibility_To_M(value) {
  const match = /^>?\s*(\d+(?:\.\d+)?)\s*\+?$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const meters = Number(match[1]) * 1609.344;
  return Number.isFinite(meters) ? Round_1(meters) : null;
}

export function Magnus_Humidity(tempC, dewpointC) {
  const t = Num_Or_Null(tempC);
  const td = Num_Or_Null(dewpointC);
  if (t === null || td === null) return null;
  const a = 17.625;
  const b = 243.04;
  const rh = 100 * (Math.exp((a * td) / (b + td)) / Math.exp((a * t) / (b + t)));
  if (!Number.isFinite(rh)) return null;
  return Math.max(0, Math.min(100, Math.round(rh)));
}

export function Parse_Wind_Direction(value) {
  if (value === null || value === undefined || value === "") return { dir: null, note: null };
  const text = String(value).trim().toUpperCase();
  if (text === "VRB" || text === "VARIABLE") return { dir: null, note: "VRB" };
  const num = Number(text);
  if (Number.isFinite(num) && num >= 0 && num <= 360) return { dir: Math.round(num), note: null };
  const compass = {
    N: 0, 东北偏北: 23, NNE: 23, NE: 45, 东北: 45, ENE: 68,
    E: 90, 东: 90, ESE: 113, SE: 135, 东南: 135, SSE: 158,
    S: 180, 南: 180, SSW: 203, SW: 225, 西南: 225, WSW: 248,
    W: 270, 西: 270, WNW: 293, NW: 315, 西北: 315, NNW: 338, 北: 0
  };
  if (Object.hasOwn(compass, text)) return { dir: compass[text], note: text };
  if (Object.hasOwn(compass, String(value).trim())) return { dir: compass[String(value).trim()], note: String(value).trim() };
  return { dir: null, note: String(value).trim().slice(0, 16) || null };
}

export function Build_Weather_Day(fields = {}) {
  const date = fields.date ? String(fields.date).trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const tempHighC = Round_1(fields.tempHighC);
  const tempLowC = Round_1(fields.tempLowC);
  const conditionDay = fields.conditionDay ? String(fields.conditionDay) : null;
  const conditionNight = fields.conditionNight ? String(fields.conditionNight) : null;
  if ([tempHighC, tempLowC, conditionDay, conditionNight].every((value) => value === null)) return null;
  const precipitationProbability = Num_Or_Null(fields.precipitationProbability);
  const precipitationMm = Round_1(fields.precipitationMm);
  const windSpeedMps = Round_1(fields.windSpeedMps);
  const windDir = Num_Or_Null(fields.windDir);
  const windDirNote = fields.windDirNote ? String(fields.windDirNote) : null;
  return { date, tempHighC, tempLowC, conditionDay, conditionNight, precipitationProbability, precipitationMm, windSpeedMps, windDir, windDirNote };
}

export function Estimate_Feels_Like(tempC, humidity = null, windSpeedMps = null) {
  const t = Num_Or_Null(tempC);
  if (t === null) return null;
  const rh = Num_Or_Null(humidity);
  const ws = Num_Or_Null(windSpeedMps);
  const vapour = rh !== null ? (Math.max(0, Math.min(100, rh)) / 100) * 6.105 * Math.exp((17.27 * t) / (237.7 + t)) : 0;
  const wind = ws !== null && ws > 0 ? ws : 0;
  const apparent = t + 0.33 * vapour - 0.7 * wind - 4;
  return Number.isFinite(apparent) ? Round_1(apparent) : null;
}

export function Build_Weather_Payload(fields = {}) {
  const precip = fields.precipitation || {};
  const amount = Num_Or_Null(precip.amountMm);
  const interval = Num_Or_Null(precip.intervalMin);
  const intensity = interval !== null && interval > 0 && precip.allowIntensity === true && amount !== null ? Round_1((amount * 60) / interval) : Num_Or_Null(precip.intensityMmH);
  const state = precip.state || (amount === null ? "unknown" : amount > 0 ? "rain" : "none");
  const hum = Num_Or_Null(fields.humidity);
  const cloud = Num_Or_Null(fields.cloudCover);
  return {
    schemaVersion: 2,
    location: {
      query: String(fields.location?.query ?? ""),
      label: String(fields.location?.label ?? ""),
      lat: Num_Or_Null(fields.location?.lat),
      lon: Num_Or_Null(fields.location?.lon),
      timezone: fields.location?.timezone ? String(fields.location.timezone) : null,
      country: fields.location?.country ? String(fields.location.country) : "",
      admin1: fields.location?.admin1 ? String(fields.location.admin1) : "",
      source: String(fields.location?.source ?? "")
    },
    localTime: fields.localTime ? String(fields.localTime) : null,
    sourceTime: fields.sourceTime ? String(fields.sourceTime) : null,
    sourceKind: fields.sourceKind === "observation" || fields.sourceKind === "model" ? fields.sourceKind : "mixed",
    source: String(fields.source ?? ""),
    tempC: Round_1(fields.tempC),
    feelsLikeC: Round_1(fields.feelsLikeC),
    feelsLikeEstimated: Boolean(fields.feelsLikeEstimated),
    humidity: hum !== null ? Math.max(0, Math.min(100, Math.round(hum))) : null,
    dewPointC: Round_1(fields.dewPointC),
    cloudCover: cloud !== null ? Math.max(0, Math.min(100, Math.round(cloud))) : null,
    windSpeedMps: Round_1(fields.windSpeedMps),
    windGustMps: Round_1(fields.windGustMps),
    windDir: Num_Or_Null(fields.windDir),
    windDirNote: fields.windDirNote ? String(fields.windDirNote) : null,
    pressureHpa: Round_1(fields.pressureHpa),
    visibilityM: Round_1(fields.visibilityM),
    condition: fields.condition ? String(fields.condition) : null,
    uvIndex: Round_1(fields.uvIndex),
    pm25: Round_1(fields.pm25),
    pm10: Round_1(fields.pm10),
    aqi: Num_Or_Null(fields.aqi),
    precipitation: {
      state,
      intervalMin: interval,
      amountMm: amount,
      intensityMmH: intensity,
      probability: Num_Or_Null(precip.probability)
    },
    days: Array.isArray(fields.days) ? fields.days.map((day) => Build_Weather_Day(day)).filter(Boolean).slice(0, 15) : [],
    attribution: Array.isArray(fields.attribution) ? fields.attribution.map(String) : [],
    stale: false
  };
}

function Normalize_OpenMeteo_Days(daily = {}) {
  if (!Array.isArray(daily.time)) return [];
  return daily.time.slice(0, 15).map((date, index) => {
    const weatherCode = Num_Or_Null(daily.weather_code?.[index]);
    const dirInfo = Parse_Wind_Direction(daily.wind_direction_10m_dominant?.[index]);
    return {
      date,
      tempHighC: daily.temperature_2m_max?.[index],
      tempLowC: daily.temperature_2m_min?.[index],
      conditionDay: weatherCode === null ? null : Map_Wmo_Code(weatherCode),
      conditionNight: null,
      precipitationProbability: daily.precipitation_probability_max?.[index],
      precipitationMm: daily.precipitation_sum?.[index],
      windSpeedMps: Wind_To_Mps(daily.wind_speed_10m_max?.[index], "m/s"),
      windDir: dirInfo.dir,
      windDirNote: dirInfo.note
    };
  });
}

export function Normalize_OpenMeteo(data, queryMeta = {}) {
  const cur = data?.current;
  if (!cur || Num_Or_Null(cur.temperature_2m) === null) return null;
  const intervalS = Num_Or_Null(cur.interval);
  const intervalMin = intervalS !== null && intervalS > 0 ? Math.round(intervalS / 60) : null;
  const precipAmount = Num_Or_Null(cur.precipitation);
  const rainAmount = Num_Or_Null(cur.rain);
  const amountMm = precipAmount !== null ? precipAmount : rainAmount;
  const dirInfo = Parse_Wind_Direction(cur.wind_direction_10m);
  const probability = Resolve_OpenMeteo_Probability(data, cur.time, queryMeta.fields === "forecast");
  return Build_Weather_Payload({
    location: {
      query: queryMeta.query || "",
      label: queryMeta.label || `${data.latitude ?? ""},${data.longitude ?? ""}`,
      lat: Num_Or_Null(data.latitude ?? queryMeta.lat),
      lon: Num_Or_Null(data.longitude ?? queryMeta.lon),
      timezone: data.timezone || queryMeta.timezone || null,
      country: queryMeta.geoCandidate?.country || "",
      admin1: queryMeta.geoCandidate?.admin1 || "",
      source: queryMeta.geoSource || "open-meteo"
    },
    localTime: cur.time || null,
    sourceTime: cur.time || null,
    sourceKind: "model",
    source: "openmeteo",
    tempC: cur.temperature_2m,
    feelsLikeC: cur.apparent_temperature,
    humidity: cur.relative_humidity_2m,
    dewPointC: cur.dew_point_2m,
    cloudCover: cur.cloud_cover,
    windSpeedMps: Wind_To_Mps(cur.wind_speed_10m, "m/s"),
    windGustMps: Wind_To_Mps(cur.wind_gusts_10m, "m/s"),
    windDir: dirInfo.dir,
    windDirNote: dirInfo.note,
    pressureHpa: cur.surface_pressure,
    visibilityM: cur.visibility,
    condition: Map_Wmo_Code(cur.weather_code),
    uvIndex: cur.uv_index,
    precipitation: {
      state: amountMm === null ? "unknown" : amountMm > 0 ? "rain" : "none",
      intervalMin,
      amountMm,
      intensityMmH: null,
      probability
    },
    days: queryMeta.fields === "forecast" ? Normalize_OpenMeteo_Days(data.daily) : [],
    attribution: [`Weather data by ${OpenMeteo_Label} (CC BY 4.0)`]
  });
}

function Wttr_Hour_At(hourly = [], target = "1200") {
  return hourly.find((hour) => String(hour?.time ?? "").padStart(4, "0") === target) ?? hourly[Math.min(hourly.length - 1, 4)] ?? null;
}

function Wttr_Condition(hour) {
  if (!hour) return null;
  const langDesc = hour.lang_zh?.[0]?.value || hour["lang_zh-cn"]?.[0]?.value || hour.weatherDesc?.[0]?.value || "";
  return Prefer_Cn_Condition(langDesc, hour.weatherCode);
}

function Parse_Clock_Minutes(value) {
  const match = /(\d{1,2}):(\d{2})\s*([AP]M)?/i.exec(String(value ?? ""));
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = String(match[3] ?? "").toUpperCase();
  if (period === "PM" && hour < 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function Parse_Hourly_Minutes(value) {
  const raw = String(value ?? "").trim();
  if (!/^\d{1,4}$/.test(raw)) return null;
  const num = Number(raw);
  const hour = Math.floor(num / 100);
  const minute = num % 100;
  return hour >= 0 && hour <= 24 && minute < 60 ? hour * 60 + minute : null;
}

function Wttr_Hour_Probability(data, cur) {
  const hourly = Array.isArray(data?.weather?.[0]?.hourly) ? data.weather[0].hourly : [];
  if (!hourly.length) return null;
  const obs = String(cur?.localObsDateTime ?? "").trim() || String(cur?.observation_time ?? "").trim();
  const target = Parse_Clock_Minutes(obs);
  let pick = hourly[4] ?? hourly[0];
  if (target !== null) {
    let best = pick;
    let bestDiff = 24 * 60 + 1;
    for (const hour of hourly) {
      const minutes = Parse_Hourly_Minutes(hour?.time);
      if (minutes === null) continue;
      const diff = Math.min(Math.abs(minutes - target), 1440 - Math.abs(minutes - target));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = hour;
      }
    }
    pick = best;
  }
  return Num_Or_Null(pick?.chanceofrain);
}

function Wttr_Time(cur = {}, data = {}) {
  const localTime = String(cur.localObsDateTime ?? "").trim();
  if (localTime) return localTime;
  const rawTime = String(cur.observation_time ?? "").trim();
  if (!rawTime) return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(rawTime)) return rawTime;
  const dayDate = String(data?.weather?.[0]?.date ?? "").trim();
  const timeMatch = /^(\d{1,2}):(\d{2})\s*([AP]M)?$/i.exec(rawTime);
  if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(dayDate) || !timeMatch) return rawTime;
  let hour = Number(timeMatch[1]);
  const period = String(timeMatch[3] ?? "").toUpperCase();
  if (period === "PM" && hour < 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;
  return `${dayDate} ${String(hour).padStart(2, "0")}:${timeMatch[2]}`;
}

function Normalize_Wttr_Days(weather = []) {
  if (!Array.isArray(weather)) return [];
  return weather.slice(0, 15).map((day) => {
    const hourly = Array.isArray(day?.hourly) ? day.hourly : [];
    const noon = Wttr_Hour_At(hourly, "1200");
    const night = Wttr_Hour_At(hourly, "0");
    const probabilities = hourly.map((hour) => Num_Or_Null(hour?.chanceofrain)).filter((value) => value !== null);
    const precipValues = hourly.map((hour) => Num_Or_Null(hour?.precipMM)).filter((value) => value !== null);
    const windValues = hourly.map((hour) => Wind_To_Mps(hour?.windspeedKmph, "km/h")).filter((value) => value !== null);
    const dirInfo = Parse_Wind_Direction(noon?.winddirDegree ?? noon?.winddir16Point);
    return {
      date: day?.date,
      tempHighC: day?.maxtempC,
      tempLowC: day?.mintempC,
      conditionDay: Wttr_Condition(noon),
      conditionNight: Wttr_Condition(night),
      precipitationProbability: probabilities.length ? Math.max(...probabilities) : null,
      precipitationMm: precipValues.length ? precipValues.reduce((sum, value) => sum + value, 0) : null,
      windSpeedMps: windValues.length ? Math.max(...windValues) : null,
      windDir: dirInfo.dir,
      windDirNote: dirInfo.note
    };
  });
}

export function Normalize_Wttr(data, queryMeta = {}) {
  const cur = Array.isArray(data?.current_condition) ? data.current_condition[0] : null;
  if (!cur || Num_Or_Null(cur.temp_C) === null) return null;
  const area = Array.isArray(data?.nearest_area) ? data.nearest_area[0] : null;
  const areaName = area?.areaName?.[0]?.value || "";
  const country = area?.country?.[0]?.value || "";
  const label = queryMeta.label || [areaName, country].filter(Boolean).join(", ") || queryMeta.query || "";
  const langDesc = cur.lang_zh?.[0]?.value || cur["lang_zh-cn"]?.[0]?.value || "";
  const condition = Prefer_Cn_Condition(langDesc, cur.weatherCode);
  const dirInfo = Parse_Wind_Direction(cur.winddirDegree ?? cur.winddir16Point);
  const precip = Num_Or_Null(cur.precipMM);
  const observedTime = Wttr_Time(cur, data);
  const probability = Wttr_Hour_Probability(data, cur);
  return Build_Weather_Payload({
    location: {
      query: queryMeta.query || "",
      label,
      lat: Num_Or_Null(area?.latitude ?? queryMeta.lat),
      lon: Num_Or_Null(area?.longitude ?? queryMeta.lon),
      timezone: null,
      country,
      admin1: area?.region?.[0]?.value || "",
      source: "wttr"
    },
    localTime: cur.localObsDateTime || observedTime || null,
    sourceTime: observedTime,
    sourceKind: "mixed",
    source: "wttr",
    tempC: cur.temp_C,
    feelsLikeC: cur.FeelsLikeC,
    humidity: cur.humidity,
    cloudCover: cur.cloudcover,
    windSpeedMps: Wind_To_Mps(cur.windspeedKmph, "km/h"),
    windDir: dirInfo.dir,
    windDirNote: dirInfo.note,
    pressureHpa: cur.pressure,
    visibilityM: (() => {
      const visibilityKm = Num_Or_Null(cur.visibility);
      return visibilityKm === null ? null : Math.round(visibilityKm * 1000);
    })(),
    condition,
    uvIndex: cur.uvIndex,
    precipitation: {
      state: precip === null ? "unknown" : precip > 0 ? "rain" : "none",
      intervalMin: null,
      amountMm: precip,
      intensityMmH: null,
      probability
    },
    days: queryMeta.fields === "forecast" ? Normalize_Wttr_Days(data.weather) : [],
    attribution: [`Weather data via ${Wttr_Host_Label}`]
  });
}

export function Normalize_Noaa_Metar(rows, queryMeta = {}) {
  const row = Array.isArray(rows) ? rows[0] : rows;
  const tempC = Num_Or_Null(row?.temp);
  if (!row || tempC === null) return null;
  const dewpC = Num_Or_Null(row.dewp);
  const dirInfo = Parse_Wind_Direction(row.wdir);
  const windSpeedMps = Wind_To_Mps(row.wspd, "knots");
  const visibilityM = Visibility_To_M(row.visib);
  const humidity = Magnus_Humidity(tempC, dewpC);
  const condition = Map_Metar_Condition(row.rawOb, row.wxString, row.cover) || "实况观测";
  const label = row.name ? `${row.icaoId || queryMeta.query || ""} · ${row.name}` : String(row.icaoId || queryMeta.query || "").toUpperCase();
  const obsTime = Num_Or_Null(row.obsTime);
  const reportTime = row.reportTime || (obsTime !== null ? new Date(obsTime * 1000).toISOString() : null);
  return Build_Weather_Payload({
    location: {
      query: queryMeta.query || "",
      label,
      lat: Num_Or_Null(row.lat),
      lon: Num_Or_Null(row.lon),
      timezone: null,
      source: "noaa-metar"
    },
    localTime: null,
    sourceTime: reportTime,
    sourceKind: "observation",
    source: "noaa",
    tempC,
    feelsLikeC: null,
    dewPointC: dewpC,
    humidity,
    windSpeedMps,
    visibilityM,
    windDir: dirInfo.dir,
    windDirNote: dirInfo.note,
    condition,
    precipitation: {
      state: "unknown",
      intervalMin: null,
      amountMm: null,
      intensityMmH: null,
      probability: null
    },
    attribution: ["Aviation METAR via NOAA Aviation Weather"]
  });
}

function Normalize_Search_Card(card, queryMeta = {}, source = "bing") {
  const rawTemp = Num_Or_Null(card?.tempValue);
  if (!card || !card.locationLabel || rawTemp === null) return null;
  const tempC = Temp_To_C(rawTemp, card.tempUnit || "C");
  if (tempC === null) return null;
  const sourceName = source === "baidu" ? "baidu" : "bing";
  const sourceLabel = sourceName === "baidu" ? "Baidu" : "Bing";
  const windMps = Wind_To_Mps(card.windValue ?? card.windText, card.windUnit || "m/s");
  const dirInfo = Parse_Wind_Direction(card.windDir);
  return Build_Weather_Payload({
    location: {
      query: queryMeta.query || "",
      label: card.locationLabel,
      lat: null,
      lon: null,
      timezone: null,
      source: sourceName + "-serp"
    },
    localTime: card.observedAt || null,
    sourceTime: card.observedAt || null,
    sourceKind: "mixed",
    source: sourceName,
    tempC,
    feelsLikeC: card.feelsLikeValue !== undefined && card.feelsLikeValue !== null ? Temp_To_C(card.feelsLikeValue, card.tempUnit || "C") : null,
    humidity: card.humidity,
    windSpeedMps: windMps,
    windDir: dirInfo.dir,
    windDirNote: dirInfo.note,
    condition: Map_Bing_Condition(card.conditionText),
    precipitation: {
      state: Num_Or_Null(card.precipProb) !== null && Number(card.precipProb) > 0 ? "possible" : "unknown",
      intervalMin: null,
      amountMm: null,
      intensityMmH: null,
      probability: Num_Or_Null(card.precipProb)
    },
    attribution: ["Weather data via " + sourceLabel + " Search"]
  });
}

export function Normalize_Bing_Card(card, queryMeta = {}) {
  return Normalize_Search_Card(card, queryMeta, "bing");
}

export function Normalize_Baidu_Card(card, queryMeta = {}) {
  return Normalize_Search_Card(card, queryMeta, "baidu");
}

export default {
  Map_Wmo_Code,
  Map_Wwo_Code,
  Map_Bing_Condition,
  Map_Metar_Condition,
  Temp_To_C,
  Wind_To_Mps,
  Visibility_To_M,
  Magnus_Humidity,
  Estimate_Feels_Like,
  Parse_Wind_Direction,
  Build_Weather_Payload,
  Build_Weather_Day,
  Normalize_OpenMeteo,
  Normalize_Wttr,
  Normalize_Noaa_Metar,
  Normalize_Bing_Card,
  Normalize_Baidu_Card
};
