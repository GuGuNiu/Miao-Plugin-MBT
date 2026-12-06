export const Weather_Allowed_Providers = Object.freeze([
  "baidu",
  "bing",
  "openmeteo",
  "wttr",
  "noaa",
  "visualcrossing",
  "metno",
  "seventimer",
  "qweather",
  "weaoo",
  "weathercn"
]);

export const Weather_Default_Providers = Object.freeze(["openmeteo", "wttr", "noaa", "metno", "qweather", "weaoo", "weathercn", "baidu", "bing"]);

export const Weather_Pool_Modes = Object.freeze(["layered", "baidu_first", "bing_first", "api_first"]);

export const Weather_Defaults = Object.freeze({
  Weather_Enabled: true,
  Weather_Pool_Mode: "layered",
  Weather_Browser_Fallback: true,
  Weather_Default_Units: "metric",
  Weather_Request_Timeout_Ms: 8000,
  Weather_Total_Budget_Ms: 12000,
  Weather_Cache_TTL_S: 1800,
  Weather_Stale_After_S: 600,
  Weather_Geocode_TTL_S: 604800,
  Weather_Snapshot_TTL_S: 604800,
  Weather_Db_Cache_Enabled: true,
  Weather_Cache_Max_Entries: 2048,
  Weather_Cache_Payload_Max_Bytes: 131072,
  Weather_Cmd_Cooldown_S: 15,
  Weather_Max_Concurrency: 2,
  Weather_Ambiguous_Budget_Ms: 4000,
  Weather_Geo_Auto_Resolve: true,
  Weather_Intent_Assist: true,
  Weather_Providers: [...Weather_Default_Providers]
});

const Allowed_Provider_Set = new Set(Weather_Allowed_Providers);

export function Escape_Reg(text) {
  return String(text ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Clamp_Int(value, fallback, minVal, maxVal) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(minVal, Math.min(maxVal, Math.round(n)));
}

export function Normalize_Provider_List(rawList) {
  if (!Array.isArray(rawList)) return [...Weather_Default_Providers];
  const out = [];
  const seen = new Set();
  for (const item of rawList) {
    const key = String(item ?? "").trim().toLowerCase();
    if (!Allowed_Provider_Set.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

export function Resolve_Weather_Config(ctx = {}) {
  const source = ctx.MiaoPluginMBT?.MBTConfig ?? ctx.DFC ?? ctx.config ?? {};
  const fallback = ctx.DFC ?? Weather_Defaults;
  const pick = (key) => (source[key] !== undefined ? source[key] : fallback[key] !== undefined ? fallback[key] : Weather_Defaults[key]);
  const modeRaw = String(pick("Weather_Pool_Mode") ?? Weather_Defaults.Weather_Pool_Mode).trim().toLowerCase();
  const modeAlias = modeRaw === "api_first" ? "layered" : modeRaw;
  const poolMode = Weather_Pool_Modes.includes(modeAlias) ? modeAlias : Weather_Defaults.Weather_Pool_Mode;
  const unitsRaw = String(pick("Weather_Default_Units") ?? Weather_Defaults.Weather_Default_Units).trim().toLowerCase();
  const units = unitsRaw === "metric" ? "metric" : Weather_Defaults.Weather_Default_Units;
  const rawProviders = source.Weather_Providers !== undefined ? source.Weather_Providers : fallback.Weather_Providers;
  const providers = rawProviders !== undefined ? Normalize_Provider_List(rawProviders) : [...Weather_Default_Providers];
  return {
    Weather_Enabled: pick("Weather_Enabled") !== false,
    Weather_Pool_Mode: poolMode,
    Weather_Browser_Fallback: pick("Weather_Browser_Fallback") !== false,
    Weather_Default_Units: units,
    Weather_Request_Timeout_Ms: Clamp_Int(pick("Weather_Request_Timeout_Ms"), Weather_Defaults.Weather_Request_Timeout_Ms, 2000, 12000),
    Weather_Total_Budget_Ms: Clamp_Int(pick("Weather_Total_Budget_Ms"), Weather_Defaults.Weather_Total_Budget_Ms, 4000, 30000),
    Weather_Cache_TTL_S: Clamp_Int(pick("Weather_Cache_TTL_S"), Weather_Defaults.Weather_Cache_TTL_S, 60, 86400),
    Weather_Stale_After_S: Clamp_Int(pick("Weather_Stale_After_S"), Weather_Defaults.Weather_Stale_After_S, 60, 3600),
    Weather_Geocode_TTL_S: Clamp_Int(pick("Weather_Geocode_TTL_S"), Weather_Defaults.Weather_Geocode_TTL_S, 3600, 2592000),
    Weather_Snapshot_TTL_S: Clamp_Int(pick("Weather_Snapshot_TTL_S"), Weather_Defaults.Weather_Snapshot_TTL_S, 3600, 2592000),
    Weather_Db_Cache_Enabled: pick("Weather_Db_Cache_Enabled") !== false,
    Weather_Cache_Max_Entries: Clamp_Int(pick("Weather_Cache_Max_Entries"), Weather_Defaults.Weather_Cache_Max_Entries, 64, 10000),
    Weather_Cache_Payload_Max_Bytes: Clamp_Int(pick("Weather_Cache_Payload_Max_Bytes"), Weather_Defaults.Weather_Cache_Payload_Max_Bytes, 4096, 524288),
    Weather_Cmd_Cooldown_S: Clamp_Int(pick("Weather_Cmd_Cooldown_S"), Weather_Defaults.Weather_Cmd_Cooldown_S, 0, 300),
    Weather_Max_Concurrency: Clamp_Int(pick("Weather_Max_Concurrency"), Weather_Defaults.Weather_Max_Concurrency, 1, 8),
    Weather_Ambiguous_Budget_Ms: Clamp_Int(pick("Weather_Ambiguous_Budget_Ms"), Weather_Defaults.Weather_Ambiguous_Budget_Ms, 1000, 12000),
    Weather_Geo_Auto_Resolve: pick("Weather_Geo_Auto_Resolve") !== false,
    Weather_Intent_Assist: pick("Weather_Intent_Assist") !== false,
    Weather_Providers: providers
  };
}

export default {
  Weather_Allowed_Providers,
  Weather_Default_Providers,
  Weather_Pool_Modes,
  Weather_Defaults,
  Normalize_Provider_List,
  Resolve_Weather_Config,
  Escape_Reg
};
