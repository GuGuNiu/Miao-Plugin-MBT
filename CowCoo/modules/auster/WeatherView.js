import { Scene } from "./Scene.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Format_Admin1_Label, Match_Blocked_Region, Normalize_City, Parse_Place_Query, Resolve_Country_Spec, Resolve_Place_Display_Name, Strip_Suffix } from "./GeoLexicon.js";

export const Weather_Image_Width = 540;
export const Weather_Image_Height = 1020;

const Unknown = "--";
const Trend_Day_Limit = 5;
const Source_Names = Object.freeze({
  openmeteo: "Open-Meteo",
  metno: "MET Norway",
  wttr: Unseal_Text(["XfoCj3", "mAA6Si"]),
  bing: "Bing 天气",
  baidu: "百度天气",
  qweather: "和风天气",
  weaoo: "Weaoo",
  weathercn: "中国天气网"
});

const Finite = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const Number_Text = (value, digits = 1) => {
  const number = Finite(value);
  if (number === null) return Unknown;
  return Number(number.toFixed(digits)).toString();
};

const Clamp_Percent = (value) => {
  const number = Finite(value);
  return number === null ? null : Math.max(0, Math.min(100, Math.round(number)));
};

const Tone_Of = (condition = "") => {
  const text = String(condition || "");
  if (/雷/.test(text)) return "storm";
  if (/雪|冰粒|米雪/.test(text)) return "snow";
  if (/雨|毛毛雨|冻雨/.test(text)) return "rain";
  if (/雾|霾|沙|尘/.test(text)) return "fog";
  if (/阴/.test(text)) return "cloudy";
  if (/多云|疏云|局部/.test(text)) return "partly";
  if (/晴/.test(text)) return "sunny";
  return "cloudy";
};

const Short_Day_Condition = (condition = "") => {
  const text = String(condition || "").trim();
  if (!text) return Unknown;
  if (text.length <= 5) return text;
  const parts = text.split(/[转,，]/).map((part) => part.trim()).filter(Boolean);
  return (parts[0] || text).slice(0, 5);
};

const Date_Parts = (value) => {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(String(value || "").trim());
  if (!match) return { date: "", clock: "" };
  const [year, month, day] = match.slice(1, 4).map(Number);
  const hour = Number(match[4] ?? 0);
  const minute = Number(match[5] ?? 0);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (month < 1 || month > 12 || day < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || hour > 23 || minute > 59) {
    return { date: "", clock: "" };
  }
  const dateText = `${match[1]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { date: dateText, clock: match[4] ? `${String(hour).padStart(2, "0")}:${match[5]}` : "" };
};

const Weekday_Of = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Unknown;
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][day] || Unknown;
};

const Uv_Level_Colors = Object.freeze(["#10b981", "#eab308", "#f97316", "#ef4444", "#a855f7"]);
const Uv_Level_Texts = Object.freeze(["弱", "中等", "强", "很强", "极强"]);
const Pm_Breaks = Object.freeze([35, 75, 115, 150, 250]);
const Pm_Colors = Object.freeze(["#10b981", "#eab308", "#f97316", "#ef4444", "#a855f7", "#991b1b"]);
const Pm_Level_Texts = Object.freeze(["优", "良", "轻度污染", "中度污染", "重度污染", "严重污染"]);

const Uv_Level_Of = (uv) => (uv < 3 ? 0 : uv < 6 ? 1 : uv < 8 ? 2 : uv < 11 ? 3 : 4);

const Pm_Level_Of = (value) => {
  const index = Pm_Breaks.findIndex((limit) => value <= limit);
  return index === -1 ? Pm_Breaks.length : index;
};

const Build_Pm_Segments = (level) => Pm_Colors.map((color, index) => ({
  x: index * 30,
  color,
  opacity: level < 0 ? 0.22 : index === level ? 1 : 0.32,
  active: index === level
}));

const Segment_Split_Pat = /\s*[·•]\s*|\s+[-–—]\s+|\s*,\s*|\s*，\s*/;
const Coord_Segment_Pat = /^-?\d+(?:\.\d+)?$/;
const Cjk_Pat = /[\u4e00-\u9fa5]/;
const Non_Place_Query_Pat = /^[\s\d.,+\-°NSEW]+$/i;

const Segment_Role = (part) => {
  const text = String(part ?? "").trim();
  if (!text) return "empty";
  if (Resolve_Country_Spec(text)) return "country";
  if (Match_Blocked_Region(text)) return "region";
  return "place";
};

const Segment_Roles = (parts) => {
  const base = parts.map(Segment_Role);
  const countryIndex = base.indexOf("country");
  if (parts.length < 2 || countryIndex < 0) return base;
  const rest = parts.map((_, index) => index).filter((index) => index !== countryIndex);
  if (!rest.length) return base;
  const placeIndex = countryIndex === 0 ? rest[rest.length - 1] : rest[0];
  return base.map((role, index) => {
    if (index === countryIndex) return "country";
    return index === placeIndex ? "place" : "region";
  });
};

const Display_Region_Part = (part) => {
  const text = String(part ?? "").trim();
  if (!text) return "";
  const country = Resolve_Country_Spec(text);
  return country?.zhName || Format_Admin1_Label(text);
};

const Query_Place = (query) => {
  const text = String(query ?? "").trim();
  if (!text || Non_Place_Query_Pat.test(text)) return "";
  const parsed = Parse_Place_Query(text);
  if (!parsed?.place) return "";
  const place = Strip_Suffix(parsed.place);
  return Resolve_Place_Display_Name(place) || place;
};

const Resolve_Place_Label = (label = "", query = "") => {
  const parts = String(label || "").split(Segment_Split_Pat).map((part) => part.trim()).filter(Boolean);
  const usable = parts.length && parts.every((part) => Coord_Segment_Pat.test(part)) ? [] : parts;
  if (usable.length === 1 && Cjk_Pat.test(usable[0])) {
    const parsedLabel = Parse_Place_Query(usable[0]);
    if (parsedLabel?.place && parsedLabel.place !== usable[0] && parsedLabel.qualifier) {
      return { labelCity: parsedLabel.place, regionParts: [parsedLabel.qualifier, ...(parsedLabel.adminTokens ?? [])], preferQuery: true };
    }
  }
  const roles = Segment_Roles(usable);
  const queryText = String(query ?? "").trim();
  const queryKey = queryText && !Non_Place_Query_Pat.test(queryText) ? Normalize_City(queryText) : "";
  const placeIndexes = usable.map((_, index) => index).filter((index) => roles[index] === "place");
  let cityIndex = -1;
  let preferQuery = false;
  if (queryKey) {
    cityIndex = placeIndexes.find((index) => Normalize_City(usable[index]) === queryKey) ?? -1;
    if (cityIndex < 0 && queryText.length >= 2) {
      cityIndex = placeIndexes.find((index) => usable[index].includes(queryText) || queryText.includes(usable[index])) ?? -1;
    }
    if (cityIndex < 0) {
      const adminHit = usable.some((part, index) => roles[index] !== "place" && Normalize_City(part) === queryKey);
      cityIndex = placeIndexes[0] ?? -1;
      preferQuery = !adminHit;
    }
  } else {
    cityIndex = placeIndexes[0] ?? usable.length - 1;
  }
  if (cityIndex < 0) {
    cityIndex = usable.length - 1;
    preferQuery = Boolean(queryKey);
  }
  return {
    labelCity: cityIndex >= 0 ? usable[cityIndex] : "",
    regionParts: usable.filter((_, index) => index !== cityIndex),
    preferQuery
  };
};

const Dedup_Region_Parts = (parts, cityKey) => {
  const seen = new Set();
  const out = [];
  for (const part of parts) {
    const text = String(part ?? "").trim();
    const key = Normalize_City(text);
    if (!text || (cityKey && key === cityKey) || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
};

const Location_View = (location = {}) => {
  const label = String(location.label || location.query || "当前地区").trim();
  const { labelCity, regionParts: labelRegions, preferQuery } = Resolve_Place_Label(label, location.query);
  const queryPlace = Query_Place(location.query);
  const labelCityText = Resolve_Place_Display_Name(labelCity) || Strip_Suffix(labelCity);
  const city = (preferQuery && queryPlace)
    || labelCityText
    || queryPlace
    || Display_Region_Part(location.admin1)
    || Display_Region_Part(location.country)
    || "当前地区";
  const cityKey = Normalize_City(city);
  let regionParts = Dedup_Region_Parts(labelRegions.map(Display_Region_Part), cityKey);
  if (regionParts.length === 0) {
    regionParts = Dedup_Region_Parts([location.country, location.admin1].map(Display_Region_Part), cityKey);
  }
  const regionText = regionParts.length ? regionParts.join(" ") : "地区暂缺";
  const lat = Finite(location.lat ?? location.latitude);
  const lon = Finite(location.lon ?? location.longitude);
  const coordsText = lat === null || lon === null
    ? "坐标暂缺"
    : `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"} · ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
  return { city, regionText, coordsText };
};

const Wind_Direction = (data) => {
  if (data.windDirNote === "VRB") return "风向不定";
  const direction = Finite(data.windDir);
  if (direction === null) return data.windDirNote ? String(data.windDirNote) : "风向暂缺";
  const names = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];
  return `${names[Math.round((((direction % 360) + 360) % 360) / 45) % 8]}风 ${Math.round(direction)}°`;
};

const Today_Range_Text = (day) => {
  if (!day) return "";
  const low = Number_Text(day.tempLowC, 0);
  const high = Number_Text(day.tempHighC, 0);
  if (low === Unknown || high === Unknown) return "";
  return `${low} ~ ${high}°C`;
};

const Pad_2 = (value) => String(value).padStart(2, "0");

const Format_Host_Date = (date) => `${date.getFullYear()}-${Pad_2(date.getMonth() + 1)}-${Pad_2(date.getDate())}`;

const Format_Host_Clock = (date) => `${Pad_2(date.getHours())}:${Pad_2(date.getMinutes())}`;

const Precip_Bar_Count = 5;

const Precip_Bars = (probability) => {
  const level = probability === null ? 0 : Math.max(0, Math.min(Precip_Bar_Count, Math.ceil(probability / (100 / Precip_Bar_Count))));
  return Array.from({ length: Precip_Bar_Count }, (_, index) => index < level);
};

const Build_Trend_Days = (rawDays, anchorDate) => {
  const byDate = new Map();
  for (const day of Array.isArray(rawDays) ? rawDays : []) {
    const date = Date_Parts(day?.date).date;
    const tMax = Finite(day?.tempHighC);
    const tMin = Finite(day?.tempLowC);
    if (!date || tMax === null || tMin === null || byDate.has(date)) continue;
    const precipProb = Clamp_Percent(day.precipitationProbability);
    byDate.set(date, {
      date,
      tMax,
      tMin,
      precipProb,
      precipBars: Precip_Bars(precipProb),
      isToday: Boolean(anchorDate && date === anchorDate),
      weekday: anchorDate && date === anchorDate ? "今天" : Weekday_Of(date),
      dateText: date.slice(5).replace("-", "/"),
      icon: Tone_Of(day.conditionDay || day.conditionNight),
      conditionText: Short_Day_Condition(day.conditionDay || day.conditionNight)
    });
  }
  const ordered = [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date));
  const anchored = anchorDate ? ordered.filter((day) => day.date >= anchorDate) : ordered;
  const chosen = (anchored.length > 0 ? anchored : ordered.slice(-Trend_Day_Limit)).slice(0, Trend_Day_Limit);
  return chosen;
};

const City_Clock = (now, timezone) => {
  if (!timezone) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date(now));
    const value = (type) => parts.find((part) => part.type === type)?.value ?? "";
    const year = value("year");
    const month = value("month");
    const day = value("day");
    const hour = value("hour");
    const minute = value("minute");
    if (!year || !month || !day || !hour || !minute) return null;
    return { date: `${year}-${month}-${day}`, clock: `${hour === "24" ? "00" : hour}:${minute}` };
  } catch {
    return null;
  }
};

export function Build_Weather_View(data, options = {}) {
  if (!data || typeof data !== "object") throw new TypeError("weather data is required");
  const scene = Scene().render(data);
  const localParts = Date_Parts(data.localTime);
  const sourceParts = Date_Parts(data.sourceTime);
  const local = { date: localParts.date || sourceParts.date, clock: localParts.clock || sourceParts.clock };
  const { now = Date.now() } = options;
  const renderDate = new Date(now);
  const cityClock = City_Clock(now, data.location?.timezone);
  const anchorDate = local.date || Format_Host_Date(renderDate);
  const trend = Build_Trend_Days(data.days, anchorDate);
  const temperatures = trend.flatMap((day) => [day.tMax, day.tMin]);
  const tMin = temperatures.length ? Math.min(...temperatures) : 0;
  const tMax = temperatures.length ? Math.max(...temperatures) : 0;
  const currentTemp = Finite(data.tempC);
  const feels = Finite(data.feelsLikeC);
  const humidity = Finite(data.humidity);
  const windSpeed = Finite(data.windSpeedMps);
  const uvIndex = Finite(data.uvIndex);
  const pm25 = Finite(data.pm25);
  const pm10 = Finite(data.pm10);
  const precipitation = data.precipitation || {};
  const amount = Finite(precipitation.amountMm);
  const probability = Clamp_Percent(precipitation.probability);
  const precipInterval = Finite(precipitation.intervalMin);
  const precipLabel = precipInterval !== null && precipInterval > 0 ? `最近 ${Math.round(precipInterval)} 分钟累计` : "观测降水量";
  const precipShortLabel = precipInterval !== null && precipInterval > 0 ? `${Math.round(precipInterval)}分钟` : "降水量";
  const today = (data.days || []).find((day) => Date_Parts(day?.date).date === anchorDate) || data.days?.[0] || null;
  const sourceKey = String(data.source || "").toLowerCase();
  const feelsNote = currentTemp === null || feels === null
    ? "暂无体感数据"
    : data.feelsLikeEstimated ? "按温湿风估算"
    : Math.abs(feels - currentTemp) < 1 ? "与实测温度相近" : feels > currentTemp ? `比实测高 ${Number_Text(feels - currentTemp)}°` : `比实测低 ${Number_Text(currentTemp - feels)}°`;
  const uvText = uvIndex === null ? Unknown : Number_Text(uvIndex, 1);
  const uvNote = uvIndex === null
    ? "暂无紫外线数据"
    : uvIndex < 3 ? "紫外线较弱" : uvIndex < 6 ? "紫外线中等" : uvIndex < 8 ? "紫外线较强" : uvIndex < 11 ? "紫外线很强" : "紫外线极强";
  const uvLevel = uvIndex === null ? -1 : Uv_Level_Of(uvIndex);
  const uvColor = uvLevel < 0 ? "#94a3b8" : Uv_Level_Colors[uvLevel];
  const uvLevelText = uvLevel < 0 ? "" : Uv_Level_Texts[uvLevel];
  const pmValue = pm25 !== null ? pm25 : pm10;
  const pmLabel = pm25 !== null ? "PM2.5" : pm10 !== null ? "PM10" : "PM2.5";
  const pmText = pmValue === null ? Unknown : `${Number_Text(pmValue, 1)} μg/m³`;
  const pmNote = pmValue === null
    ? "暂无空气质量数据"
    : pm25 !== null && pm10 !== null ? `PM10 ${Number_Text(pm10, 1)} μg/m³` : pmLabel;
  const pmLevel = pmValue === null ? -1 : Pm_Level_Of(pmValue);
  const pmLevelText = pmLevel < 0 ? "" : Pm_Level_Texts[pmLevel];
  const pmSegments = Build_Pm_Segments(pmLevel);
  const isUvReady = uvIndex !== null;
  const isPmReady = pmValue !== null;
  const isPrecipColumn = trend.length > 0;
  const hasLocalClock = Boolean(local.date && local.clock);

  return {
    ...Location_View(data.location),
    width: Weather_Image_Width,
    height: Weather_Image_Height,
    tone: scene.tone,
    luma: scene.luma,
    headLuma: scene.headLuma || scene.luma,
    heroLuma: scene.heroLuma || scene.luma,
    metricLuma: scene.metricLuma || scene.luma,
    axisLuma: scene.axisLuma || scene.luma,
    footLuma: scene.footLuma || scene.luma,
    sceneDataUri: scene.dataUri,
    sourceName: Source_Names[sourceKey] || String(data.source || "综合气象数据"),
    telemetryVerb: hasLocalClock ? "实况" : "更新",
    updateDate: (cityClock?.date || (hasLocalClock ? local.date : local.date || Format_Host_Date(renderDate))).replaceAll("-", "."),
    updateClock: cityClock?.clock || (hasLocalClock ? local.clock : Format_Host_Clock(renderDate)),
    dataDate: local.date ? local.date.replaceAll("-", ".") : "",
    dataClock: local.clock || "",
    tempText: currentTemp === null ? Unknown : Number_Text(currentTemp),
    condition: String(data.condition || "天气状况暂缺"),
    todayRangeText: Today_Range_Text(today),
    feelsText: feels === null ? Unknown : `${Number_Text(feels)}°C`,
    feelsNote,
    uvText,
    uvNote,
    uvColor,
    uvLevelText,
    pmLabel,
    pmText,
    pmNote,
    pmLevelText,
    pmSegments,
    pmColor: pmLevel < 0 ? "#94a3b8" : Pm_Colors[pmLevel],
    isUvReady,
    isPmReady,
    isPrecipColumn,
    humidityText: humidity === null ? Unknown : `${Math.round(humidity)}%`,
    humidityNote: humidity === null ? "暂无湿度数据" : humidity < 30 ? "空气偏干" : humidity > 80 ? "空气潮湿" : "湿度较舒适",
    windText: windSpeed === null ? Unknown : `${Number_Text(windSpeed)} m/s`,
    windNote: Wind_Direction(data),
    precipText: probability !== null ? `${probability}%` : amount !== null ? `${Number_Text(amount)} mm` : Unknown,
    precipNote: probability !== null
      ? amount !== null
        ? `${precipShortLabel} ${Number_Text(amount)} mm`
        : "降水概率"
      : amount !== null
        ? precipLabel
        : "暂无降水数据",
    chart: { tMin: Number(tMin.toFixed(1)), tMax: Number(tMax.toFixed(1)) },
    days: trend,
    attribution: Array.isArray(data.attribution) ? data.attribution.join(" · ") : "",
    ...options
  };
}

export default { Build_Weather_View, Weather_Image_Width, Weather_Image_Height };
