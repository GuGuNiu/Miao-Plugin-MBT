function Freeze_Source(entry) {
  return Object.freeze({
    ...entry,
    kinds: Object.freeze(entry.kinds),
    fields: Object.freeze(entry.fields)
  });
}

export const Weather_Source_Catalog = Object.freeze({
  noaa: Freeze_Source({
    source: "noaa",
    lane: "observation",
    kinds: ["icao"],
    fields: ["basic"],
    needsGeo: false,
    implemented: true
  }),
  openmeteo: Freeze_Source({
    source: "openmeteo",
    lane: "structured",
    kinds: ["place", "coords"],
    fields: ["basic", "forecast"],
    needsGeo: true,
    implemented: true
  }),
  wttr: Freeze_Source({
    source: "wttr",
    lane: "structured",
    kinds: ["place", "coords", "icao"],
    fields: ["basic", "forecast"],
    needsGeo: false,
    implemented: true
  }),
  metno: Freeze_Source({
    source: "metno",
    lane: "structured",
    kinds: ["place", "coords"],
    fields: ["basic"],
    needsGeo: true,
    implemented: true
  }),
  qweather: Freeze_Source({
    source: "qweather",
    lane: "directPage",
    kinds: ["place", "coords"],
    fields: ["basic"],
    needsGeo: true,
    implemented: true
  }),
  weaoo: Freeze_Source({
    source: "weaoo",
    lane: "directPage",
    kinds: ["place"],
    fields: ["basic", "forecast"],
    needsGeo: false,
    implemented: true
  }),
  weathercn: Freeze_Source({
    source: "weathercn",
    lane: "directPage",
    kinds: ["place"],
    fields: ["basic", "forecast"],
    needsGeo: false,
    implemented: true
  }),
  baidu: Freeze_Source({
    source: "baidu",
    lane: "searchPage",
    kinds: ["place"],
    fields: ["basic"],
    needsGeo: false,
    implemented: true
  }),
  bing: Freeze_Source({
    source: "bing",
    lane: "searchPage",
    kinds: ["place"],
    fields: ["basic"],
    needsGeo: false,
    implemented: true
  }),
  visualcrossing: Freeze_Source({
    source: "visualcrossing",
    lane: "structured",
    kinds: ["coords"],
    fields: ["basic", "forecast"],
    needsGeo: false,
    implemented: false
  }),
  seventimer: Freeze_Source({
    source: "seventimer",
    lane: "structured",
    kinds: ["coords"],
    fields: ["forecast"],
    needsGeo: false,
    implemented: false
  })
});

const Weather_Base_Order = Object.freeze(["noaa", "openmeteo", "wttr", "metno", "qweather", "weaoo", "weathercn", "baidu", "bing"]);
const Weather_Cn_Order = Object.freeze(["noaa", "weathercn", "weaoo", "qweather", "baidu", "bing", "openmeteo", "wttr", "metno"]);
const Weather_Cn_Geo_Order = Object.freeze(["noaa", "qweather", "weaoo", "weathercn", "baidu", "bing", "openmeteo", "wttr", "metno"]);
const Weather_Priority_Source = Object.freeze({ baidu_first: "baidu", bing_first: "bing" });
const Weather_Lane_Reasons = Object.freeze({
  observation: "observation_match",
  structured: "structured_match",
  directPage: "direct_page_match",
  searchPage: "search_page_match"
});
const Weather_Lane_Limits = Object.freeze({ observation: 1, structured: 3, directPage: 2, searchPage: 2, browser: 1 });

function Resolve_Rule(rawMode) {
  const mode = String(rawMode ?? "layered").trim().toLowerCase();
  return Object.hasOwn(Weather_Priority_Source, mode) || mode === "layered" ? mode : "layered";
}

function Resolve_Order(rule, profile, region, isGeoReady) {
  const baseOrder = profile === "place" && region === "cn" ? (isGeoReady ? Weather_Cn_Geo_Order : Weather_Cn_Order) : Weather_Base_Order;
  const prioritySource = profile === "place" ? Weather_Priority_Source[rule] : undefined;
  if (!prioritySource) return baseOrder;
  return [prioritySource, ...baseOrder.filter((source) => source !== prioritySource)];
}

function Resolve_Reason(entry, profile) {
  return entry.needsGeo && profile === "place" ? "geocode_required" : Weather_Lane_Reasons[entry.lane];
}

export function Resolve_Weather_Plan(classified = {}, cfg = {}, providers = []) {
  const profile = classified?.kind ?? "";
  const region = profile === "place" ? String(classified?.region ?? "").trim().toLowerCase() : "";
  const isGeoReady = region === "cn" && Boolean(classified?.isGeoReady);
  const rule = Resolve_Rule(cfg?.Weather_Pool_Mode);
  const fields = cfg?.Weather_Fields === "forecast" ? "forecast" : "basic";
  const allowedProviders = new Set(Array.isArray(providers) ? providers : []);
  const scheduledSources = new Set();
  const steps = [];

  for (const source of Resolve_Order(rule, profile, region, isGeoReady)) {
    const entry = Weather_Source_Catalog[source];
    if (!entry?.implemented || scheduledSources.has(source) || !allowedProviders.has(source)) continue;
    if (!entry.kinds.includes(profile) || !entry.fields.includes(fields)) continue;
    scheduledSources.add(source);
    steps.push({ source, lane: entry.lane, reason: Resolve_Reason(entry, profile) });
  }

  return { profile, rule, region, isGeoReady, fields, steps, limits: { ...Weather_Lane_Limits } };
}

export default { Weather_Source_Catalog, Resolve_Weather_Plan };
