import { Scene } from "./Scene.js";

export const Weather_Image_Width = 540;
export const Weather_Image_Height = 960;

const Unknown = "--";
const Trend_Day_Limit = 5;
const Source_Names = Object.freeze({
  openmeteo: "Open-Meteo",
  metno: "MET Norway",
  wttr: "wttr.in",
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

const Location_View = (location = {}) => {
  const label = String(location.label || location.query || "当前地区").trim();
  const parts = label.split(/\s*[·•]\s*|\s+[-–—]\s+|\s*,\s*|\s*，\s*/).map((part) => part.trim()).filter(Boolean);
  const query = String(location.query || "").trim().replace(/市$/, "").toLowerCase();
  const cityIndex = query ? parts.findIndex((part) => part.replace(/市$/, "").toLowerCase() === query) : -1;
  const resolvedCityIndex = cityIndex >= 0 ? cityIndex : parts.length - 1;
  const city = (parts[resolvedCityIndex] || "当前地区").replace(/市$/, "") || "当前地区";
  const regionText = parts.length > 1 ? parts.filter((part, index) => index !== resolvedCityIndex).join(" · ") : "全球天气";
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

const Today_Range = (day) => {
  if (!day) return "最高 / 最低暂缺";
  return `${Number_Text(day.tempHighC, 0)}° / ${Number_Text(day.tempLowC, 0)}°`;
};

const Pad_2 = (value) => String(value).padStart(2, "0");

const Format_Host_Date = (date) => `${date.getFullYear()}-${Pad_2(date.getMonth() + 1)}-${Pad_2(date.getDate())}`;

const Format_Host_Clock = (date) => `${Pad_2(date.getHours())}:${Pad_2(date.getMinutes())}`;

const Build_Trend_Days = (rawDays, anchorDate) => {
  const byDate = new Map();
  for (const day of Array.isArray(rawDays) ? rawDays : []) {
    const date = Date_Parts(day?.date).date;
    const tMax = Finite(day?.tempHighC);
    const tMin = Finite(day?.tempLowC);
    if (!date || tMax === null || tMin === null || byDate.has(date)) continue;
    byDate.set(date, {
      date,
      tMax,
      tMin,
      precipProb: Clamp_Percent(day.precipitationProbability),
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

export function Build_Weather_View(data, options = {}) {
  if (!data || typeof data !== "object") throw new TypeError("weather data is required");
  const scene = Scene().render(data);
  const localParts = Date_Parts(data.localTime);
  const sourceParts = Date_Parts(data.sourceTime);
  const local = { date: localParts.date || sourceParts.date, clock: localParts.clock || sourceParts.clock };
  const { now = Date.now() } = options;
  const renderDate = new Date(now);
  const anchorDate = local.date || Format_Host_Date(renderDate);
  const trend = Build_Trend_Days(data.days, anchorDate);
  const temperatures = trend.flatMap((day) => [day.tMax, day.tMin]);
  const tMin = temperatures.length ? Math.min(...temperatures) : 0;
  const tMax = temperatures.length ? Math.max(...temperatures) : 0;
  const currentTemp = Finite(data.tempC);
  const feels = Finite(data.feelsLikeC);
  const humidity = Finite(data.humidity);
  const windSpeed = Finite(data.windSpeedMps);
  const precipitation = data.precipitation || {};
  const amount = Finite(precipitation.amountMm);
  const probability = Clamp_Percent(precipitation.probability);
  const today = (data.days || []).find((day) => Date_Parts(day?.date).date === anchorDate) || data.days?.[0] || null;
  const sourceKey = String(data.source || "").toLowerCase();
  const feelsNote = currentTemp === null || feels === null
    ? "暂无体感数据"
    : Math.abs(feels - currentTemp) < 1 ? "与实测温度相近" : feels > currentTemp ? `比实测高 ${Number_Text(feels - currentTemp)}°` : `比实测低 ${Number_Text(currentTemp - feels)}°`;
  const hasLocalClock = Boolean(local.date && local.clock);

  return {
    ...Location_View(data.location),
    width: Weather_Image_Width,
    height: Weather_Image_Height,
    tone: scene.tone,
    luma: scene.luma,
    headLuma: scene.headLuma || scene.luma,
    heroLuma: scene.heroLuma || scene.luma,
    axisLuma: scene.axisLuma || scene.luma,
    footLuma: scene.footLuma || scene.luma,
    sceneSvg: scene.svg,
    fxSvg: scene.fxSvg,
    sourceName: Source_Names[sourceKey] || String(data.source || "综合气象数据"),
    telemetryVerb: hasLocalClock ? "实况" : "更新",
    updateDate: (hasLocalClock ? local.date : local.date || Format_Host_Date(renderDate)).replaceAll("-", "."),
    updateClock: hasLocalClock ? local.clock : Format_Host_Clock(renderDate),
    dataDate: local.date ? local.date.replaceAll("-", ".") : "",
    dataClock: local.clock || "",
    tempText: currentTemp === null ? Unknown : Number_Text(currentTemp),
    condition: String(data.condition || "天气状况暂缺"),
    todayRange: Today_Range(today),
    feelsText: feels === null ? Unknown : `${Number_Text(feels)}°C`,
    feelsNote,
    humidityText: humidity === null ? Unknown : `${Math.round(humidity)}%`,
    humidityNote: humidity === null ? "暂无湿度数据" : humidity < 30 ? "空气偏干" : humidity > 80 ? "空气潮湿" : "湿度较舒适",
    windText: windSpeed === null ? Unknown : `${Number_Text(windSpeed)} m/s`,
    windNote: Wind_Direction(data),
    precipText: amount !== null ? `${Number_Text(amount)} mm` : probability !== null ? `${probability}%` : Unknown,
    precipNote: amount !== null
      ? precipitation.intervalMin ? `最近 ${Math.round(precipitation.intervalMin)} 分钟累计` : "观测降水量"
      : probability !== null ? "降水概率" : "暂无降水数据",
    chart: { tMin: Number(tMin.toFixed(1)), tMax: Number(tMax.toFixed(1)) },
    days: trend,
    attribution: Array.isArray(data.attribution) ? data.attribution.join(" · ") : "",
    ...options
  };
}

export default { Build_Weather_View, Weather_Image_Width, Weather_Image_Height };
