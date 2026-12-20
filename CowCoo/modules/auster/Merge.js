const Observation_Rank = Object.freeze({ observation: 3, mixed: 2, model: 1 });
const Model_Rank = Object.freeze({ model: 3, mixed: 2, observation: 1 });

export const Weather_Field_Policy = Object.freeze({
  tempC: "observation",
  feelsLikeC: "observation",
  humidity: "observation",
  dewPointC: "observation",
  cloudCover: "observation",
  windSpeedMps: "observation",
  windGustMps: "observation",
  windDir: "observation",
  windDirNote: "observation",
  pressureHpa: "observation",
  visibilityM: "observation",
  condition: "observation",
  uvIndex: "observation",
  pm25: "observation",
  pm10: "observation",
  aqi: "observation",
  "precipitation.probability": "model",
  "precipitation.intervalMin": "observation",
  "precipitation.amountMm": "observation",
  "precipitation.intensityMmH": "observation",
  "precipitation.state": "observation",
  days: "model"
});

const Current_Fields = Object.freeze([
  "tempC",
  "feelsLikeC",
  "humidity",
  "dewPointC",
  "cloudCover",
  "windSpeedMps",
  "windGustMps",
  "windDir",
  "windDirNote",
  "pressureHpa",
  "visibilityM",
  "condition",
  "uvIndex",
  "pm25",
  "pm10",
  "aqi"
]);

const Day_Fields = Object.freeze([
  "tempHighC",
  "tempLowC",
  "conditionDay",
  "conditionNight",
  "precipitationProbability",
  "precipitationMm",
  "windSpeedMps",
  "windDir",
  "windDirNote"
]);

export const Weather_Top_Field_Names = Current_Fields;
export const Weather_Precipitation_Field_Names = Object.freeze(["state", "intervalMin", "amountMm", "intensityMmH", "probability"]);

const Coverage_Weights = Object.freeze({
  tempC: 22,
  condition: 10,
  humidity: 6,
  feelsLikeC: 5,
  dewPointC: 2,
  cloudCover: 2,
  windSpeedMps: 5,
  windGustMps: 1,
  pressureHpa: 1,
  visibilityM: 1,
  precipitationProbability: 8,
  precipitationAmount: 4,
  uvIndex: 7,
  pm25: 5,
  pm10: 3,
  aqi: 2,
  days: 12,
  daysProbability: 4
});

function Has_Value(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return value.trim() !== "";
  return true;
}

function Has_State(value) {
  return Has_Value(value) && value !== "unknown";
}

function Has_Finite(value) {
  if (value === null || value === undefined || value === "") return false;
  const number = Number(value);
  return Number.isFinite(number);
}

function Kind_Rank(entry, mode) {
  const table = mode === "model" ? Model_Rank : Observation_Rank;
  return table[entry?.data?.sourceKind] ?? 2;
}

function Pick_Field(entries, read, mode, valid) {
  let best = null;
  for (const entry of entries) {
    const value = read(entry.data);
    if (!valid(value)) continue;
    const rank = Kind_Rank(entry, mode);
    if (!best || rank > best.rank) {
      best = { value, source: entry.source, rank, entry };
    }
  }
  return best;
}

function Entry_Source(entry) {
  return String(entry?.source || entry?.data?.source || "");
}

function Normalize_Entries(entries = []) {
  const out = [];
  for (const item of Array.isArray(entries) ? entries : []) {
    const data = item?.data && typeof item.data === "object" ? item.data : null;
    if (!data) continue;
    out.push({ source: Entry_Source(item), data });
  }
  return out;
}

function Merge_Location(entries, primary) {
  const base = { ...(primary?.data?.location || {}) };
  const first = (field, valid) => {
    for (const entry of entries) {
      const value = entry.data?.location?.[field];
      if (valid(value)) return value;
    }
    return null;
  };
  const latRaw = Has_Finite(base.lat) ? base.lat : first("lat", Has_Finite);
  const lonRaw = Has_Finite(base.lon) ? base.lon : first("lon", Has_Finite);
  return {
    query: Has_Value(base.query) ? base.query : first("query", Has_Value) || "",
    label: Has_Value(base.label) ? base.label : first("label", Has_Value) || "",
    lat: latRaw === null ? null : Number(latRaw),
    lon: lonRaw === null ? null : Number(lonRaw),
    timezone: Has_Value(base.timezone) ? base.timezone : first("timezone", Has_Value),
    country: Has_Value(base.country) ? base.country : first("country", Has_Value) || "",
    admin1: Has_Value(base.admin1) ? base.admin1 : first("admin1", Has_Value) || "",
    source: Has_Value(base.source) ? base.source : first("source", Has_Value) || Entry_Source(primary)
  };
}

function Merge_Days(entries) {
  const byDate = new Map();
  for (const entry of entries) {
    const days = Array.isArray(entry.data?.days) ? entry.data.days : [];
    for (const day of days) {
      const date = String(day?.date ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const list = byDate.get(date) || [];
      list.push({ day, entry });
      byDate.set(date, list);
    }
  }
  const sources = {};
  const out = [];
  for (const date of [...byDate.keys()].sort().slice(0, 15)) {
    const candidates = byDate.get(date).map(({ day, entry }) => ({ source: Entry_Source(entry), data: { sourceKind: entry.data?.sourceKind, day } }));
    const merged = { date };
    for (const field of Day_Fields) {
      const best = Pick_Field(candidates, (data) => data.day?.[field], Weather_Field_Policy.days, Has_Value);
      merged[field] = best ? best.value : null;
      if (best) sources[`days.${date}.${field}`] = best.source;
    }
    if (![merged.tempHighC, merged.tempLowC, merged.conditionDay, merged.conditionNight].some((value) => Has_Value(value))) continue;
    out.push(merged);
  }
  return { days: out, sources };
}

function Merge_Precipitation(entries, fieldSources) {
  const amountBest = Pick_Field(entries, (data) => data?.precipitation?.amountMm, Weather_Field_Policy["precipitation.amountMm"], Has_Finite);
  if (amountBest) fieldSources["precipitation.amountMm"] = amountBest.source;
  const amountEntries = amountBest ? [amountBest.entry] : entries;
  const pick = (group, key, valid) => {
    const best = Pick_Field(group, (data) => data?.precipitation?.[key], Weather_Field_Policy[`precipitation.${key}`], valid);
    if (best) fieldSources[`precipitation.${key}`] = best.source;
    return best?.value ?? null;
  };
  const state = pick(amountEntries, "state", Has_State);
  const intervalMin = pick(amountEntries, "intervalMin", Has_Finite);
  const amountMm = amountBest?.value ?? null;
  const intensityMmH = pick(amountEntries, "intensityMmH", Has_Finite);
  const probability = pick(entries, "probability", Has_Finite);
  return {
    state: state || (amountMm === null ? "unknown" : Number(amountMm) > 0 ? "rain" : "none"),
    intervalMin,
    amountMm,
    intensityMmH,
    probability
  };
}

export function Merge_Weather_Payloads(entries = []) {
  const normalized = Normalize_Entries(entries);
  if (normalized.length === 0) return null;
  const tempBest = Pick_Field(normalized, (data) => data?.tempC, Weather_Field_Policy.tempC, Has_Finite);
  const primary = tempBest?.entry ?? normalized[0];
  const firstLocal = normalized.map((entry) => entry.data).find((data) => Has_Value(data?.localTime))?.localTime;
  const firstSourceTime = normalized.map((entry) => entry.data).find((data) => Has_Value(data?.sourceTime))?.sourceTime;
  const fieldSources = {};
  const merged = {
    schemaVersion: 2,
    location: Merge_Location(normalized, primary),
    localTime: Has_Value(primary.data.localTime) ? primary.data.localTime : firstLocal ?? null,
    sourceTime: Has_Value(primary.data.sourceTime) ? primary.data.sourceTime : firstSourceTime ?? null,
    sourceKind: primary.data.sourceKind === "observation" || primary.data.sourceKind === "model" ? primary.data.sourceKind : "mixed",
    source: Entry_Source(primary),
    tempC: null,
    feelsLikeC: null,
    feelsLikeEstimated: false,
    humidity: null,
    dewPointC: null,
    cloudCover: null,
    windSpeedMps: null,
    windGustMps: null,
    windDir: null,
    windDirNote: null,
    pressureHpa: null,
    visibilityM: null,
    condition: null,
    uvIndex: null,
    pm25: null,
    pm10: null,
    aqi: null,
    precipitation: null,
    days: [],
    attribution: [],
    stale: false,
    fieldSources
  };
  for (const field of Current_Fields) {
    const valid = field === "condition" || field === "windDirNote" ? Has_Value : Has_Finite;
    const best = Pick_Field(normalized, (data) => data?.[field], Weather_Field_Policy[field], valid);
    merged[field] = best ? best.value : null;
    if (best) fieldSources[field] = best.source;
  }
  const feelsBest = Pick_Field(normalized, (data) => data?.feelsLikeC, Weather_Field_Policy.feelsLikeC, Has_Finite);
  if (feelsBest) merged.feelsLikeEstimated = Boolean(feelsBest.entry?.data?.feelsLikeEstimated);
  merged.precipitation = Merge_Precipitation(normalized, fieldSources);
  const dayResult = Merge_Days(normalized);
  merged.days = dayResult.days;
  Object.assign(fieldSources, dayResult.sources);
  const attribution = [];
  const seenAttribution = new Set();
  for (const entry of normalized) {
    for (const line of Array.isArray(entry.data?.attribution) ? entry.data.attribution : []) {
      const text = String(line);
      if (!text || seenAttribution.has(text)) continue;
      seenAttribution.add(text);
      attribution.push(text);
    }
  }
  merged.attribution = attribution;
  return merged;
}

export function Score_Weather_Coverage(data, fields = "basic") {
  const forecast = fields === "forecast";
  const earnedFields = [];
  let earned = 0;
  let total = 0;
  const evaluate = (key, valid) => {
    const weight = Coverage_Weights[key];
    total += weight;
    if (valid()) {
      earned += weight;
      earnedFields.push(key);
    }
  };
  evaluate("tempC", () => Has_Finite(data?.tempC));
  evaluate("condition", () => Has_Value(data?.condition));
  evaluate("humidity", () => Has_Finite(data?.humidity));
  evaluate("feelsLikeC", () => Has_Finite(data?.feelsLikeC));
  evaluate("dewPointC", () => Has_Finite(data?.dewPointC));
  evaluate("cloudCover", () => Has_Finite(data?.cloudCover));
  evaluate("windSpeedMps", () => Has_Finite(data?.windSpeedMps));
  evaluate("windGustMps", () => Has_Finite(data?.windGustMps));
  evaluate("pressureHpa", () => Has_Finite(data?.pressureHpa));
  evaluate("visibilityM", () => Has_Finite(data?.visibilityM));
  evaluate("precipitationProbability", () => Has_Finite(data?.precipitation?.probability));
  evaluate("precipitationAmount", () => Has_Finite(data?.precipitation?.amountMm));
  evaluate("uvIndex", () => Has_Finite(data?.uvIndex));
  evaluate("pm25", () => Has_Finite(data?.pm25));
  evaluate("pm10", () => Has_Finite(data?.pm10));
  evaluate("aqi", () => Has_Finite(data?.aqi));
  if (forecast) {
    evaluate("days", () => Array.isArray(data?.days) && data.days.length > 0);
    evaluate("daysProbability", () => Array.isArray(data?.days) && data.days.length > 0 && data.days.every((day) => Has_Finite(day?.precipitationProbability)));
  }
  const ratio = total > 0 ? earned / total : 0;
  const missing = Object.keys(Coverage_Weights).filter((key) => {
    if (!forecast && (key === "days" || key === "daysProbability")) return false;
    return !earnedFields.includes(key);
  });
  return { score: Math.round(ratio * 100), ratio, earned, total, earnedFields, missing };
}

export default { Weather_Field_Policy, Merge_Weather_Payloads, Score_Weather_Coverage };
