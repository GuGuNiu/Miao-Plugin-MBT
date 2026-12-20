import { Build_Geo_Cache_Key, Build_Weather_Cache_Key } from "./Cache.js";
import { Weather_Default_Providers } from "./Config.js";
import { Cn_Domain_Code_Set, Format_Admin1_Label, Match_Blocked_Region, Parse_Place_Query, Resolve_Country_Spec, Resolve_Query_Region, isCountryMatch, isLabelMatch, isPlaceFeature } from "./GeoLexicon.js";
import { Estimate_Feels_Like } from "./Normalize.js";
import { Merge_Weather_Payloads, Score_Weather_Coverage, Weather_Precipitation_Field_Names, Weather_Top_Field_Names } from "./Merge.js";
import { Resolve_Weather_Plan, Weather_Source_Catalog } from "./Rules.js";

const Fail_Threshold = 3;
const Base_Cooldown_Ms = 60 * 1000;
const Max_Cooldown_Ms = 15 * 60 * 1000;
const Stop_Coverage_Ratio = 0.85;
const Min_Usable_Coverage_Ratio = 0.30;
const Enrichment_Source = "enrichment:openmeteo";

export function Classify_Query(rawInput = "") {
  if (rawInput && typeof rawInput === "object") {
    const query = String(rawInput.query ?? rawInput.place ?? "").trim();
    const parsed = Parse_Place_Query(rawInput);
    if (!parsed.place && !query) return { ok: false, reason: "empty" };
    return {
      ok: true,
      kind: "place",
      query: query || parsed.place,
      place: parsed.place || query,
      placeEn: parsed.placeEn,
      displayName: parsed.displayName,
      qualifier: parsed.qualifier,
      countryCode: parsed.countryCode,
      adminTokens: parsed.adminTokens,
      locationKey: (query || parsed.place).toLowerCase().replace(/\s+/g, " ")
    };
  }
  const trimmed = String(rawInput ?? "").trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  const coordMatch = /^\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(trimmed);
  if (coordMatch) {
    const lon = Number(coordMatch[1]);
    const lat = Number(coordMatch[2]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      return { ok: false, reason: "invalid_coords" };
    }
    return {
      ok: true,
      kind: "coords",
      query: trimmed,
      lon,
      lat,
      locationKey: `${lon.toFixed(4)},${lat.toFixed(4)}`
    };
  }
  const icaoMatch = /^\s*(?:ICAO:([A-Za-z]{4})|([A-Z]{4}))\s*$/.exec(trimmed);
  if (icaoMatch) {
    const icao = (icaoMatch[1] || icaoMatch[2]).toUpperCase();
    return { ok: true, kind: "icao", query: trimmed, icao, locationKey: icao };
  }
  const parsed = Parse_Place_Query(trimmed);
  const countrySpec = Resolve_Country_Spec(trimmed);
  const isCountryOnly = Boolean(countrySpec?.capital) && parsed.place === countrySpec.capital;
  return {
    ok: true,
    kind: "place",
    query: isCountryOnly && parsed.place ? parsed.place : trimmed,
    place: parsed.place || trimmed,
    placeEn: parsed.placeEn,
    displayName: parsed.displayName,
    qualifier: parsed.qualifier,
    countryCode: parsed.countryCode,
    adminTokens: parsed.adminTokens,
    locationKey: trimmed.toLowerCase().replace(/\s+/g, " ")
  };
}

export function Parse_Retry_After_Ms(headerValue, now = Date.now()) {
  const raw = String(headerValue ?? "").trim();
  if (!raw) return 0;
  if (/^\d+$/.test(raw)) {
    const sec = Number(raw);
    return Number.isFinite(sec) && sec > 0 ? Math.min(Max_Cooldown_Ms, sec * 1000) : 0;
  }
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(Max_Cooldown_Ms, parsed - now));
}

export function Build_Provider_Matrix(kind, poolMode = "layered", allowedList = Weather_Default_Providers, fields = "basic") {
  return Resolve_Weather_Plan({ kind }, { Weather_Pool_Mode: poolMode, Weather_Fields: fields }, allowedList).steps.map((step) => step.source);
}

function Header_Value(headers, name) {
  if (typeof headers?.get === "function") return headers.get(name) || "";
  const target = String(name).toLowerCase();
  const key = Object.keys(headers || {}).find((entry) => entry.toLowerCase() === target);
  return key ? headers[key] || "" : "";
}

function isTimePresent(data) {
  return [data?.sourceTime, data?.localTime].some((value) => /^\d{4}-\d{1,2}-\d{1,2}(?:[T ]\d{1,2}:\d{2})?/.test(String(value || "").trim()));
}

function Weather_Data_Failure(data, fields) {
  if (fields === "forecast" && (!Array.isArray(data?.days) || data.days.length === 0)) {
    return { ok: false, miss: true, reason: "forecast_missing" };
  }
  if (!Number.isFinite(data?.tempC)) return { ok: false, miss: true, reason: "temperature_missing" };
  if (fields === "forecast" && !isTimePresent(data)) return { ok: false, miss: true, reason: "observation_time_missing" };
  const coverage = Score_Weather_Coverage(data, fields);
  if (coverage.ratio < Min_Usable_Coverage_Ratio) return { ok: false, miss: false, reason: "coverage_low", coverage };
  return null;
}

function Matches_Geo_Candidate(label, candidates = []) {
  const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, "");
  const normalizedLabel = normalize(label);
  if (!normalizedLabel) return false;
  return candidates.some((candidate) => {
    const name = normalize(candidate?.name);
    const country = normalize(candidate?.country || candidate?.countryCode);
    const admin = normalize(candidate?.admin1);
    return Boolean(name && normalizedLabel.includes(name) && ((country && normalizedLabel.includes(country)) || (admin && normalizedLabel.includes(admin))));
  });
}

function isGeoUsable(geoOutcome, classified) {
  if (!geoOutcome?.resolved || !geoOutcome.candidate) return false;
  if (!isPlaceFeature(geoOutcome.candidate)) return false;
  if (classified?.countryCode || classified?.qualifier) {
    return isCountryMatch(geoOutcome.candidate, classified.countryCode, classified.qualifier);
  }
  return true;
}

function Finite_Coord(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function Has_Place_Coords(data, classified) {
  if (classified?.kind !== "place") return true;
  const location = data?.location || {};
  return Finite_Coord(location.lat) !== null && Finite_Coord(location.lon) !== null;
}

function Format_Place_Label(candidate = {}) {
  const country = String(candidate.country ?? "").trim();
  const admin1 = Format_Admin1_Label(candidate.admin1, candidate.countryCode ?? candidate.country_code);
  const name = String(candidate.name ?? "").trim();
  return [country, admin1, name].filter(Boolean).join(" · ");
}

const Coord_Label_Pat = /^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/;

function isReplaceable(label) {
  const text = String(label ?? "").trim();
  return !text || Coord_Label_Pat.test(text);
}

const Enrich_Budget_Ms = 5000;
const Enrich_Partial_TTL_S = 60;

function Needs_Enrichment(data, fields) {
  if (!data || typeof data !== "object") return false;
  const location = data.location || {};
  if (Finite_Coord(location.lat) === null || Finite_Coord(location.lon) === null) return false;
  if (Finite_Coord(data.uvIndex) === null || Finite_Coord(data.pm25) === null || Finite_Coord(data.pm10) === null) return true;
  if (Finite_Coord(data.precipitation?.probability) === null) return true;
  if (Finite_Coord(data.dewPointC) === null || Finite_Coord(data.cloudCover) === null || Finite_Coord(data.windGustMps) === null || Finite_Coord(data.pressureHpa) === null || Finite_Coord(data.visibilityM) === null) return true;
  if (fields === "forecast" && Array.isArray(data.days) && data.days.some((day) => Finite_Coord(day?.precipitationProbability) === null)) return true;
  return false;
}

function Fill_Feels_Like(data) {
  if (!data || typeof data !== "object") return data;
  if (Finite_Coord(data.feelsLikeC) !== null) return data;
  const estimated = Estimate_Feels_Like(data.tempC, data.humidity, data.windSpeedMps);
  if (estimated === null) return data;
  return { ...data, feelsLikeC: estimated, feelsLikeEstimated: true };
}

function isWeatherUsable(payload, fields, classified) {
  if (Weather_Data_Failure(payload, fields)) return false;
  if (!Has_Place_Coords(payload, classified)) return false;
  if (classified?.countryCode || classified?.qualifier) {
    const label = String(payload?.location?.label ?? "").trim();
    if (!label) return true;
    return isLabelMatch(label, classified.countryCode, classified.qualifier);
  }
  return true;
}

function isOffTarget(outcome, classified) {
  if (!outcome?.ok || !(classified?.countryCode || classified?.qualifier)) return false;
  const label = String(outcome?.data?.location?.label ?? "").trim();
  return Boolean(label) && !isLabelMatch(label, classified.countryCode, classified.qualifier);
}

function Build_Geocode_Input(classified) {
  if (classified.placeEn || classified.countryCode || classified.qualifier || classified.adminTokens?.length) {
    return {
      query: classified.query,
      place: classified.place,
      placeEn: classified.placeEn,
      displayName: classified.displayName,
      qualifier: classified.qualifier,
      countryCode: classified.countryCode,
      adminTokens: classified.adminTokens
    };
  }
  return classified.place;
}

function Failure_Reason(outcome = {}) {
  if (outcome.reason) return String(outcome.reason);
  if (outcome.browserNeeded) return "browser_deferred";
  if (outcome.ambiguous) return "ambiguous";
  if (outcome.empty204) return "empty_204";
  if (outcome.miss) return "miss";
  if (outcome.waf?.blocked) return "waf_blocked";
  if (outcome.status) return `http_${outcome.status}`;
  return "request_failed";
}

export function Create_Pool(ctx = {}) {
  const { providers, cache, now = Date.now, rand = Math.random } = ctx;
  const healthMap = new Map();
  const activeCountMap = new Map();
  const probeInFlightSet = new Set();

  const State_Of = async (name, cfg) => {
    let slot = healthMap.get(name);
    if (!slot) {
      const persisted = await cache.Get_Provider_State(`provider:${name}`, cfg);
      slot = {
        request_key: `provider:${name}`,
        etag: persisted?.etag || "",
        last_modified: persisted?.last_modified || "",
        provider_expires_at: Number(persisted?.provider_expires_at) || 0,
        fail_count: Number(persisted?.fail_count) || 0,
        next_retry_at: Number(persisted?.next_retry_at) || 0,
        disabled: Boolean(persisted?.disabled),
        last_success_at: Number(persisted?.last_success_at) || 0
      };
      healthMap.set(name, slot);
    }
    return slot;
  };

  const Save_State = async (slot, cfg) => {
    await cache.Save_Provider_State(slot, cfg);
  };

  const Can_Enter = async (name, cfg) => {
    const slot = await State_Of(name, cfg);
    if (slot.disabled) return { allowed: false, probe: false, reason: "disabled" };
    const ts = now();
    if (slot.next_retry_at > ts) return { allowed: false, probe: false, reason: "cooldown" };
    const active = activeCountMap.get(name) || 0;
    const cap = Math.max(1, Number(cfg?.Weather_Max_Concurrency) || 2);
    if (active >= cap) return { allowed: false, probe: false, reason: "busy" };
    const probe = slot.fail_count >= Fail_Threshold;
    if (probe) {
      if (probeInFlightSet.has(name)) return { allowed: false, probe: false, reason: "half_open_busy" };
      probeInFlightSet.add(name);
    }
    activeCountMap.set(name, active + 1);
    return { allowed: true, probe, slot };
  };

  const Mark_Success = async (name, cfg) => {
    probeInFlightSet.delete(name);
    const slot = await State_Of(name, cfg);
    slot.fail_count = 0;
    slot.next_retry_at = 0;
    slot.last_success_at = now();
    await Save_State(slot, cfg);
  };

  const Mark_Failure = async (name, cfg, outcome = {}) => {
    probeInFlightSet.delete(name);
    const slot = await State_Of(name, cfg);
    const ts = now();
    if (outcome.permanentDisable) {
      slot.disabled = true;
      slot.fail_count += 1;
      await Save_State(slot, cfg);
      return;
    }
    const status = Number(outcome.status) || 0;
    if (status === 304 || status === 400 || status === 404 || outcome.reason === "snapshot_missing" || outcome.empty204 || outcome.miss || outcome.ambiguous || outcome.browserNeeded) return;
    slot.fail_count += 1;
    let cooldownMs = 0;
    if (status === 429) {
      const ra = Parse_Retry_After_Ms(outcome.waf?.retryAfter, ts);
      cooldownMs = Math.max(Base_Cooldown_Ms, ra);
    } else if (status === 401 || status === 403 || outcome.waf?.blocked) {
      cooldownMs = Base_Cooldown_Ms * Math.pow(2, Math.max(0, slot.fail_count - 1));
    } else if (slot.fail_count >= Fail_Threshold) {
      cooldownMs = Base_Cooldown_Ms * Math.pow(2, slot.fail_count - Fail_Threshold);
    }
    if (cooldownMs > 0) {
      const clamped = Math.min(Max_Cooldown_Ms, cooldownMs);
      const jitter = Math.round(clamped * 0.2 * Math.max(0, Math.min(1, rand())));
      slot.next_retry_at = ts + Math.min(Max_Cooldown_Ms, clamped + jitter);
    }
    await Save_State(slot, cfg);
  };

  const Backfill_Place_Coords = async (data, classified, runtimeCfg, signal, deadlineAt) => {
    if (!data || classified?.kind !== "place") return data;
    if (typeof providers.geocode !== "function") return data;
    if (now() >= deadlineAt || signal?.aborted) return data;
    const geoKey = Build_Geo_Cache_Key(classified.query || classified.place);
    const rawCachedGeo = await cache.Get(geoKey, runtimeCfg);
    const cachedGeo = isGeoUsable(rawCachedGeo, classified) ? rawCachedGeo : null;
    let geoOutcome = cachedGeo;
    if (!geoOutcome) {
      geoOutcome = await providers.geocode(Build_Geocode_Input(classified), runtimeCfg, signal, deadlineAt - now()).catch(() => null);
      if (geoOutcome?.resolved && isGeoUsable(geoOutcome, classified)) {
        await cache.Set(geoKey, geoOutcome, runtimeCfg.Weather_Geocode_TTL_S, runtimeCfg, { source: "openmeteo-geo", sourceKind: "geo" });
      }
    }
    const candidate = geoOutcome?.resolved && isGeoUsable(geoOutcome, classified) ? geoOutcome.candidate : null;
    if (!candidate) return data;
    const location = data.location || {};
    return {
      ...data,
      location: {
        ...location,
        lat: Finite_Coord(location.lat) ?? Finite_Coord(candidate.lat),
        lon: Finite_Coord(location.lon) ?? Finite_Coord(candidate.lon),
        timezone: location.timezone || candidate.timezone || null,
        country: location.country || String(candidate.country ?? ""),
        admin1: location.admin1 || String(candidate.admin1 ?? ""),
        label: isReplaceable(location.label) ? (Format_Place_Label(candidate) || location.label) : location.label
      }
    };
  };

  const Enrich_Final = async (data, fields, runtimeCfg, signal, deadlineAt = null) => {
    if (!Needs_Enrichment(data, fields)) return data;
    if (typeof providers.enrich !== "function" || signal?.aborted) return data;
    const remaining = Number.isFinite(deadlineAt) ? deadlineAt - now() : Enrich_Budget_Ms;
    const budgetMs = Math.min(Enrich_Budget_Ms, Math.max(1, remaining));
    if (budgetMs < 300) return data;
    return providers.enrich(data, { cfg: runtimeCfg, budgetMs, signal, fields }).catch(() => data);
  };

  const Query = async (rawLocation, cfg, runtime = {}) => {
    const options = typeof runtime?.aborted === "boolean" && typeof runtime?.addEventListener === "function" ? { signal: runtime } : runtime || {};
    const signal = options.signal || null;
    const fields = String(options.fields ?? cfg.Weather_Fields ?? "basic").trim().toLowerCase();
    if (fields !== "basic" && fields !== "forecast") throw new TypeError("fields must be basic or forecast");
    const runtimeCfg = { ...cfg, Weather_Fields: fields };
    const classified = Classify_Query(rawLocation);
    if (!classified.ok) return { ok: false, reason: classified.reason, trace: [] };
    if (classified.kind === "place") {
      const blockedRegion = Match_Blocked_Region(classified.query || classified.place);
      if (blockedRegion) {
        return {
          ok: false,
          reason: "province_not_allowed",
          query: classified.query,
          region: blockedRegion,
          trace: [{ source: "region_guard", lane: "guard", reason: "province_not_allowed", status: "blocked", elapsedMs: 0 }]
        };
      }
    }
    const cacheKey = Build_Weather_Cache_Key({
      kind: classified.kind,
      locationKey: classified.locationKey,
      lon: classified.lon,
      lat: classified.lat,
      units: runtimeCfg.Weather_Default_Units,
      lang: runtimeCfg.Weather_Lang || "zh",
      fields
    });
    const cached = await cache.Get(cacheKey, runtimeCfg);
    if (cached && isWeatherUsable(cached, fields, classified)) {
      return { ok: true, cacheHit: true, data: await With_Cache_Age(cached, cacheKey, runtimeCfg), trace: [{ source: "cache", lane: "cache", reason: "fresh", status: "hit", elapsedMs: 0 }] };
    }

    return cache.Run_Single_Flight(cacheKey, runtimeCfg, async () => {
      const recheck = await cache.Get(cacheKey, runtimeCfg);
      if (recheck && isWeatherUsable(recheck, fields, classified)) {
        return { ok: true, cacheHit: true, data: await With_Cache_Age(recheck, cacheKey, runtimeCfg), trace: [{ source: "cache", lane: "cache", reason: "single_flight", status: "hit", elapsedMs: 0 }] };
      }

      let region = Resolve_Query_Region(classified);
      let isGeoReady = false;
      if (classified.kind === "place") {
        const cachedGeo = await cache.Get(Build_Geo_Cache_Key(classified.query || classified.place), runtimeCfg);
        if (isGeoUsable(cachedGeo, classified)) {
          if (!region) region = Resolve_Query_Region(classified, cachedGeo.candidate);
          isGeoReady = true;
        }
      }
      let plan = Resolve_Weather_Plan({ ...classified, region, isGeoReady }, runtimeCfg, runtimeCfg.Weather_Providers);
      let deadlineAt = now() + (Number(runtimeCfg.Weather_Total_Budget_Ms) || 12000);
      const budgetCtrl = new AbortController();
      const querySignal = budgetCtrl.signal;
      let budgetTimer = null;
      let onExtAbort = null;
      const Arm_Budget_Timer = () => {
        if (budgetTimer) clearTimeout(budgetTimer);
        const ms = Math.max(1, deadlineAt - now());
        budgetTimer = setTimeout(() => {
          if (!budgetCtrl.signal.aborted) {
            const err = new Error("天气查询超出总预算");
            err.name = "AbortError";
            err.code = "E_Weather_Budget";
            budgetCtrl.abort(err);
          }
        }, ms);
      };
      if (signal) {
        if (signal.aborted) {
          budgetCtrl.abort(signal.reason || new Error("天气查询已取消"));
        } else {
          onExtAbort = () => budgetCtrl.abort(signal.reason || new Error("天气查询已取消"));
          signal.addEventListener("abort", onExtAbort, { once: true });
        }
      }
      Arm_Budget_Timer();
      const queryMeta = {
        ...classified,
        fields,
        cacheConfig: runtimeCfg,
        units: runtimeCfg.Weather_Default_Units,
        lang: runtimeCfg.Weather_Lang || "zh"
      };
      const trace = [];
      const laneAttempts = new Map();
      let browserCandidate = null;
      let geoAttempted = false;
      let geoResult = null;
      let ambiguousCandidates = null;
      let hasGeoMiss = false;
      let hasNetworkFailure = false;
      let aborted = false;
      const acceptedEntries = [];
      let metnoSnapshot = null;
      let mergedEnough = false;

      const Mark_Enriched = (before, after, fieldSources) => {
        if (!after || !fieldSources) return;
        for (const field of Weather_Top_Field_Names) {
          const prior = before?.[field];
          const next = after[field];
          if ((prior === null || prior === undefined || prior === "") && next !== null && next !== undefined && next !== "") {
            fieldSources[field] = fieldSources[field] || Enrichment_Source;
          }
        }
        for (const key of Weather_Precipitation_Field_Names) {
          const prior = before?.precipitation?.[key];
          const next = after?.precipitation?.[key];
          if ((prior === null || prior === undefined || prior === "") && next !== null && next !== undefined && next !== "") {
            fieldSources[`precipitation.${key}`] = fieldSources[`precipitation.${key}`] || Enrichment_Source;
          }
        }
        const beforeDays = new Map((Array.isArray(before?.days) ? before.days : []).map((day) => [day?.date, day]));
        for (const day of Array.isArray(after?.days) ? after.days : []) {
          const prior = beforeDays.get(day?.date);
          if ((prior?.precipitationProbability === null || prior?.precipitationProbability === undefined) && day?.precipitationProbability !== null && day?.precipitationProbability !== undefined) {
            fieldSources[`days.${day.date}.precipitationProbability`] = fieldSources[`days.${day.date}.precipitationProbability`] || Enrichment_Source;
          }
        }
      };

      const Finalize_Accepted = async (conditionalHit, traceEntries) => {
        let finalData = Merge_Weather_Payloads(acceptedEntries);
        if (!finalData) return null;
        if (!Has_Place_Coords(finalData, classified)) {
          finalData = await Backfill_Place_Coords(finalData, classified, runtimeCfg, querySignal, deadlineAt);
        }
        const beforeFill = finalData;
        finalData = Fill_Feels_Like(finalData);
        if ((beforeFill.feelsLikeC === null || beforeFill.feelsLikeC === undefined) && finalData.feelsLikeC !== null && finalData.feelsLikeC !== undefined && finalData.fieldSources) {
          finalData.fieldSources.feelsLikeC = finalData.fieldSources.feelsLikeC || "derived";
        }
        const beforeEnrich = finalData;
        finalData = await Enrich_Final(finalData, fields, runtimeCfg, querySignal, deadlineAt);
        Mark_Enriched(beforeEnrich, finalData, finalData.fieldSources);
        if (metnoSnapshot && typeof cache.Set_Snapshot === "function") {
          await cache.Set_Snapshot({
            provider: "metno",
            locKey: classified.locationKey,
            units: runtimeCfg.Weather_Default_Units,
            lang: runtimeCfg.Weather_Lang || "zh",
            fields
          }, {
            data: finalData,
            etag: Header_Value(metnoSnapshot.headers, "etag"),
            lastModified: Header_Value(metnoSnapshot.headers, "last-modified"),
            storedAt: now()
          }, runtimeCfg.Weather_Snapshot_TTL_S, runtimeCfg);
        }
        if (Has_Place_Coords(finalData, classified)) {
          const coverage = Score_Weather_Coverage(finalData, fields);
          const partial = Needs_Enrichment(finalData, fields) || coverage.ratio < Stop_Coverage_Ratio;
          const ttl = partial ? Math.min(Enrich_Partial_TTL_S, runtimeCfg.Weather_Cache_TTL_S) : runtimeCfg.Weather_Cache_TTL_S;
          await cache.Set(cacheKey, finalData, ttl, runtimeCfg);
        }
        const coverage = Score_Weather_Coverage(finalData, fields);
        return { ok: true, cacheHit: false, conditionalHit, data: finalData, trace: traceEntries, coverage: coverage.score };
      };

      let stepQueue = [...plan.steps];
      const Replan_With_Candidate = (candidate) => {
        if (!candidate || laneAttempts.size > 0) return false;
        if (plan.region !== "cn" && Resolve_Query_Region(classified, candidate) !== "cn") return false;
        if (plan.region === "cn" && plan.isGeoReady) return false;
        plan = Resolve_Weather_Plan({ ...classified, region: "cn", isGeoReady: true }, runtimeCfg, runtimeCfg.Weather_Providers);
        stepQueue = [...plan.steps];
        return true;
      };
      try {
        while (stepQueue.length > 0) {
          const step = stepQueue.shift();
          if (querySignal.aborted) {
            aborted = true;
            trace.push({ ...step, status: "aborted", reason: "aborted", elapsedMs: 0 });
            break;
          }
          const remainingMs = deadlineAt - now();
          if (remainingMs < 500) {
            trace.push({ ...step, status: "skipped", reason: "deadline", elapsedMs: 0 });
            break;
          }
          const attempts = laneAttempts.get(step.lane) || 0;
          if (attempts >= (plan.limits[step.lane] || Number.MAX_SAFE_INTEGER)) {
            trace.push({ ...step, status: "skipped", reason: "lane_limit", elapsedMs: 0 });
            continue;
          }
          const fn = providers[step.source];
          if (typeof fn !== "function") {
            trace.push({ ...step, status: "skipped", reason: "unavailable", elapsedMs: 0 });
            continue;
          }
          if (step.source === "weathercn" && classified.countryCode && !Cn_Domain_Code_Set.has(classified.countryCode)) {
            trace.push({ ...step, status: "skipped", reason: "country_excluded", elapsedMs: 0 });
            continue;
          }
          const gate = await Can_Enter(step.source, runtimeCfg);
          if (!gate.allowed) {
            trace.push({ ...step, status: "skipped", reason: gate.reason, elapsedMs: 0 });
            continue;
          }

          const startedAt = now();
          try {
            const descriptor = Weather_Source_Catalog[step.source];
            if (descriptor?.needsGeo && classified.kind === "place" && !queryMeta.geoCandidate) {
              if (!geoAttempted) {
                geoAttempted = true;
                const geoKey = Build_Geo_Cache_Key(classified.query || classified.place);
                const cachedGeo = await cache.Get(geoKey, runtimeCfg);
                geoResult = isGeoUsable(cachedGeo, classified) ? cachedGeo : null;
                if (!geoResult && typeof providers.geocode === "function") {
                  try {
                    geoResult = await providers.geocode(Build_Geocode_Input(classified), runtimeCfg, querySignal, deadlineAt - now());
                    if (geoResult?.resolved && isGeoUsable(geoResult, classified)) {
                      await cache.Set(geoKey, geoResult, runtimeCfg.Weather_Geocode_TTL_S, runtimeCfg, { source: "openmeteo-geo", sourceKind: "geo" });
                    }
                  } catch (error) {
                    if (querySignal.aborted || error?.name === "AbortError") throw error;
                    geoResult = { resolved: false, reason: "geocode_failed" };
                  }
                }
              }
              if (geoResult?.ambiguous) {
                ambiguousCandidates = geoResult.candidates || [];
                queryMeta.geoCandidates = ambiguousCandidates;
                deadlineAt = Math.min(deadlineAt, now() + (Number(runtimeCfg.Weather_Ambiguous_Budget_Ms) || 4000));
                Arm_Budget_Timer();
                trace.push({ ...step, status: "skipped", reason: "ambiguous", elapsedMs: now() - startedAt });
                await Mark_Failure(step.source, runtimeCfg, { ambiguous: true });
                continue;
              }
              if (!geoResult?.resolved) {
                const geoReason = geoResult?.reason || "geocode_failed";
                if (geoReason === "not_found" || geoReason === "qualifier_mismatch") hasGeoMiss = true;
                else hasNetworkFailure = true;
                trace.push({ ...step, status: "skipped", reason: geoReason, elapsedMs: now() - startedAt });
                await Mark_Failure(step.source, runtimeCfg, { miss: true });
                continue;
              }
              queryMeta.geoCandidate = geoResult.candidate;
              queryMeta.label = Format_Place_Label(geoResult.candidate);
              queryMeta.timezone = geoResult.candidate.timezone || null;
              if (Replan_With_Candidate(geoResult.candidate)) {
                trace.push({ ...step, status: "skipped", reason: "region_replan", elapsedMs: now() - startedAt });
                continue;
              }
            } else if (descriptor?.lane === "directPage" && classified.kind === "place" && !queryMeta.geoCandidate && typeof providers.geocode === "function") {
              const geoKey = Build_Geo_Cache_Key(classified.query || classified.place);
              const rawCachedGeo = await cache.Get(geoKey, runtimeCfg);
              const cachedGeo = isGeoUsable(rawCachedGeo, classified) ? rawCachedGeo : null;
              const geoOutcome = cachedGeo ?? await providers.geocode(Build_Geocode_Input(classified), runtimeCfg, querySignal, deadlineAt - now()).catch(() => null);
              const candidate = geoOutcome?.resolved && isGeoUsable(geoOutcome, classified) ? geoOutcome.candidate : null;
              if (candidate) {
                if (!cachedGeo) await cache.Set(geoKey, geoOutcome, runtimeCfg.Weather_Geocode_TTL_S, runtimeCfg, { source: "openmeteo-geo", sourceKind: "geo" });
                queryMeta.geoCandidate = candidate;
                queryMeta.label = Format_Place_Label(candidate);
                queryMeta.timezone = candidate.timezone || null;
                if (Replan_With_Candidate(candidate)) {
                  trace.push({ ...step, status: "skipped", reason: "region_replan", elapsedMs: now() - startedAt });
                  continue;
                }
              }
            }

            laneAttempts.set(step.lane, attempts + 1);
            const callRemainingMs = Math.max(1, deadlineAt - now());
            let snapshot = null;
            if (step.source === "metno" && typeof cache.Get_Snapshot === "function") {
              snapshot = await cache.Get_Snapshot({
                provider: step.source,
                locKey: classified.locationKey,
                units: runtimeCfg.Weather_Default_Units,
                lang: runtimeCfg.Weather_Lang || "zh",
                fields
              }, runtimeCfg);
            }
            const outcome = step.source === "metno"
              ? await fn(queryMeta, runtimeCfg, querySignal, callRemainingMs, snapshot)
              : await fn(queryMeta, runtimeCfg, querySignal, callRemainingMs, gate.slot);
            const elapsedMs = now() - startedAt;
            if (outcome?.ambiguous && Array.isArray(outcome.candidates) && outcome.candidates.length) {
              ambiguousCandidates = outcome.candidates;
              deadlineAt = Math.min(deadlineAt, now() + (Number(runtimeCfg.Weather_Ambiguous_Budget_Ms) || 4000));
              Arm_Budget_Timer();
              trace.push({ ...step, status: "skipped", reason: "ambiguous", elapsedMs });
              await Mark_Failure(step.source, runtimeCfg, { ambiguous: true });
              break;
            }
            if (outcome?.browserNeeded && outcome.browser && !browserCandidate) browserCandidate = outcome.browser;
            const dataFailure = outcome?.ok ? Weather_Data_Failure(outcome.data, fields) : null;
            const geoMismatch = step.source === "wttr" && outcome?.ok && queryMeta.geoCandidates?.length > 0 && !Matches_Geo_Candidate(outcome.data?.location?.label, queryMeta.geoCandidates);
            const qualifierMismatch = isOffTarget(outcome, classified);
            if (outcome?.ok && !dataFailure && !geoMismatch && !qualifierMismatch) {
              await Mark_Success(step.source, runtimeCfg);
              if (step.source === "metno" && !outcome.notModified) metnoSnapshot = { headers: outcome.headers };
              acceptedEntries.push({ source: step.source, data: outcome.data });
              const merged = Merge_Weather_Payloads(acceptedEntries);
              const coverage = Score_Weather_Coverage(merged, fields);
              trace.push({ ...step, reason: outcome.notModified ? "not_modified" : step.reason, status: "success", elapsedMs, coverage: coverage.score });
              if (coverage.ratio >= Stop_Coverage_Ratio) {
                mergedEnough = true;
                break;
              }
              continue;
            }
            const failure = geoMismatch || qualifierMismatch ? { ok: false, miss: true, reason: "geo_mismatch" } : dataFailure || outcome || {};
            if (failure.miss) hasGeoMiss = true;
            else if (!failure.browserNeeded) hasNetworkFailure = true;
            await Mark_Failure(step.source, runtimeCfg, failure);
            trace.push({
              source: step.source,
              lane: step.lane,
              reason: Failure_Reason(failure),
              status: failure.browserNeeded ? "deferred" : "failed",
              elapsedMs,
              ...(Number(failure.status) > 0 ? { httpStatus: Number(failure.status) } : {})
            });
          } catch (error) {
            const elapsedMs = now() - startedAt;
            if (querySignal.aborted || error?.name === "AbortError") {
              aborted = true;
              trace.push({ ...step, status: "aborted", reason: "aborted", elapsedMs });
              break;
            }
            hasNetworkFailure = true;
            const failure = { status: error?.status || 0, waf: error?.waf || null, reason: error?.code || "exception" };
            await Mark_Failure(step.source, runtimeCfg, failure);
            trace.push({ ...step, reason: failure.reason, status: "failed", elapsedMs, ...(failure.status ? { httpStatus: failure.status } : {}) });
          } finally {
            probeInFlightSet.delete(step.source);
            activeCountMap.set(step.source, Math.max(0, (activeCountMap.get(step.source) || 1) - 1));
          }
        }

        if (!aborted && !mergedEnough && browserCandidate && runtimeCfg.Weather_Browser_Fallback && typeof providers.browser === "function") {
          const source = browserCandidate.source;
          const remainingMs = deadlineAt - now();
          if (remainingMs >= 3000 && !querySignal.aborted) {
            const gate = await Can_Enter(source, runtimeCfg);
            if (gate.allowed) {
              const startedAt = now();
              try {
                const outcome = await providers.browser(browserCandidate, runtimeCfg, querySignal, remainingMs);
                const elapsedMs = now() - startedAt;
                const dataFailure = outcome?.ok ? Weather_Data_Failure(outcome.data, fields) : null;
                const qualifierMismatch = isOffTarget(outcome, classified);
                if (outcome?.ok && !dataFailure && !qualifierMismatch) {
                  await Mark_Success(source, runtimeCfg);
                  acceptedEntries.push({ source, data: outcome.data });
                  const merged = Merge_Weather_Payloads(acceptedEntries);
                  const coverage = Score_Weather_Coverage(merged, fields);
                  trace.push({ source, lane: "browser", reason: "browser_fallback", status: "success", elapsedMs, coverage: coverage.score });
                } else {
                  const failure = qualifierMismatch ? { ok: false, miss: true, reason: "geo_mismatch" } : dataFailure || outcome || {};
                  if (failure.miss) hasGeoMiss = true;
                  else hasNetworkFailure = true;
                  await Mark_Failure(source, runtimeCfg, failure);
                  trace.push({ source, lane: "browser", reason: Failure_Reason(failure), status: "failed", elapsedMs });
                }
              } catch (error) {
                const elapsedMs = now() - startedAt;
                if (querySignal.aborted || error?.name === "AbortError") {
                  aborted = true;
                  trace.push({ source, lane: "browser", reason: "aborted", status: "aborted", elapsedMs });
                } else {
                  hasNetworkFailure = true;
                  await Mark_Failure(source, runtimeCfg, { status: error?.status || 0, waf: error?.waf || null });
                  trace.push({ source, lane: "browser", reason: error?.code || "exception", status: "failed", elapsedMs });
                }
              } finally {
                probeInFlightSet.delete(source);
                activeCountMap.set(source, Math.max(0, (activeCountMap.get(source) || 1) - 1));
              }
            } else {
              trace.push({ source, lane: "browser", reason: gate.reason, status: "skipped", elapsedMs: 0 });
            }
          } else {
            trace.push({ source, lane: "browser", reason: querySignal.aborted ? "aborted" : "deadline", status: "skipped", elapsedMs: 0 });
          }
        }

        if (acceptedEntries.length > 0 && !signal?.aborted) {
          const finalized = await Finalize_Accepted(Boolean(acceptedEntries.length > 0 && trace.some((entry) => entry.status === "success" && entry.reason === "not_modified")), trace);
          if (finalized) return finalized;
        }
        if (aborted || querySignal.aborted) {
          const budgetExceeded = budgetCtrl.signal.reason?.code === "E_Weather_Budget";
          return { ok: false, reason: signal?.aborted ? "aborted" : budgetExceeded ? "all_failed" : "aborted", query: classified.query, trace };
        }
        if (ambiguousCandidates?.length) return { ok: false, ambiguous: true, candidates: ambiguousCandidates, query: classified.query, trace };
        return {
          ok: false,
          reason: plan.steps.length ? "all_failed" : "no_provider",
          ...(hasGeoMiss && !hasNetworkFailure ? { geoMiss: true } : {}),
          query: classified.query,
          trace
        };
      } finally {
        if (budgetTimer) clearTimeout(budgetTimer);
        if (signal && onExtAbort) signal.removeEventListener("abort", onExtAbort);
      }
    });
  };

  const With_Cache_Age = async (data, cacheKey, cfg) => {
    if (typeof cache.Get_Entry !== "function") return data;
    const entry = await cache.Get_Entry(cacheKey, cfg);
    if (!entry) return data;
    const ageS = Math.max(0, Math.round((now() - Number(entry.fetched_at)) / 1000));
    return { ...data, cacheAgeS: ageS, stale: ageS > Math.max(60, Number(cfg.Weather_Stale_After_S) || 600) };
  };

  const Health_Snapshot = () => {
    const out = {};
    for (const [key, value] of healthMap.entries()) {
      out[key] = {
        failCount: value.fail_count,
        nextRetryAt: value.next_retry_at,
        disabled: value.disabled,
        lastSuccessAt: value.last_success_at,
        active: activeCountMap.get(key) || 0
      };
    }
    return out;
  };

  return {
    Query,
    Health_Snapshot,
    Clear_Memory: () => {
      healthMap.clear();
      activeCountMap.clear();
      probeInFlightSet.clear();
    }
  };
}

export default { Classify_Query, Parse_Retry_After_Ms, Build_Provider_Matrix, Create_Pool };
