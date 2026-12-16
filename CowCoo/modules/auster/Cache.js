import { randomUUID } from "node:crypto";

export function Build_Weather_Cache_Key(parts = {}) {
  const kind = String(parts.kind || "place").toLowerCase();
  const units = String(parts.units || "metric").toLowerCase();
  const lang = String(parts.lang || "zh").toLowerCase();
  const fields = String(parts.fields || "basic").toLowerCase();
  let locKey = String(parts.locationKey || "").trim();
  if (kind === "coords" && Number.isFinite(Number(parts.lon)) && Number.isFinite(Number(parts.lat))) {
    locKey = `${Number(parts.lon).toFixed(4)},${Number(parts.lat).toFixed(4)}`;
  } else if (kind === "icao") {
    locKey = locKey.toUpperCase();
  } else {
    locKey = locKey.toLowerCase().replace(/\s+/g, " ");
  }
  return `auster:v3:${kind}:${locKey}:${units}:${lang}:${fields}`;
}

export function Build_Geo_Cache_Key(query = "") {
  const normalized = String(query || "").trim().toLowerCase().replace(/\s+/g, " ");
  return `auster:geo:v1:${normalized}`;
}

export function Build_Snapshot_Key(parts = {}) {
  const provider = String(parts.provider || "").trim().toLowerCase();
  const locKey = String(parts.locKey || "").trim().toLowerCase().replace(/\s+/g, " ");
  const units = String(parts.units || "metric").toLowerCase();
  const lang = String(parts.lang || "zh").toLowerCase();
  const fields = String(parts.fields || "basic").toLowerCase();
  return `auster:v2:snapshot:${provider}:${locKey}:${units}:${lang}:${fields}`;
}

export function Build_Page_Location_Key(provider = "", locationKey = "") {
  const source = String(provider || "").trim().toLowerCase();
  const normalized = String(locationKey || "").trim().toLowerCase().replace(/\s+/g, " ");
  return `auster:v2:pagegeo:${source}:${normalized}`;
}

export function Create_Cache(ctx = {}) {
  let store = ctx.CowStore || null;
  const Hades = ctx.Hades || null;
  const nowFn = typeof ctx.now === "function" ? ctx.now : Date.now;
  const memLru = new Map();
  const inFlight = new Map();
  const heldClaims = new Map();
  const ownerId = `auster-${randomUUID()}`;
  const flights = new Set();
  let queryGeneration = null;
  let flightSequence = 0;
  let cacheEpoch = 0;
  let warnedDegraded = false;

  const Use_Db = (cfg) => {
    if (!cfg?.Weather_Db_Cache_Enabled) return false;
    if (!store || typeof store.Au_Cache_Get !== "function") {
      if (!warnedDegraded) {
        warnedDegraded = true;
      }
      return false;
    }
    if (typeof store.Is_Degraded === "function" && store.Is_Degraded("weather")) {
      if (!warnedDegraded) {
        warnedDegraded = true;
      }
      return false;
    }
    return true;
  };

  const Set_Query_Generation = (nextGen) => {
    const normalized = Number(nextGen);
    queryGeneration = Number.isFinite(normalized) ? normalized : null;
  };

  const Generation_Of = (cfg) => {
    if (cfg?.Weather_Gen === undefined || cfg?.Weather_Gen === null) return null;
    return Number(cfg.Weather_Gen);
  };

  const isQueryGenerationCurrent = (cfg) => {
    const generation = Generation_Of(cfg);
    return queryGeneration === null || generation === null || generation === queryGeneration;
  };

  const Mem_Get = (key) => {
    const entry = memLru.get(key);
    if (!entry) return null;
    if (entry.expires_at <= nowFn()) {
      memLru.delete(key);
      return null;
    }
    memLru.delete(key);
    memLru.set(key, entry);
    return entry.value;
  };

  const Mem_Set = (key, value, ttlS, maxEntries = 2048, meta = {}) => {
    const limit = Math.max(16, Number(maxEntries) || 2048);
    if (memLru.has(key)) memLru.delete(key);
    while (memLru.size >= limit) {
      const oldest = memLru.keys().next().value;
      if (oldest === undefined) break;
      memLru.delete(oldest);
    }
    const fetchedAt = Number(meta.fetchedAt) || nowFn();
    const expiresAt = Number(meta.expiresAt) || fetchedAt + Math.max(1, Number(ttlS) || 1800) * 1000;
    memLru.set(key, {
      cache_key: key,
      value,
      fetched_at: fetchedAt,
      expires_at: expiresAt,
      source: meta.source || "",
      source_kind: meta.sourceKind || "",
      observed_at: meta.observedAt || ""
    });
  };

  const Cache_Get = async (key, cfg) => {
    const now = nowFn();
    const memHit = Mem_Get(key);
    if (memHit) return memHit;
    if (!Use_Db(cfg)) {
      if (!store && !warnedDegraded && cfg?.Weather_Db_Cache_Enabled) {
        warnedDegraded = true;
      }
      return null;
    }
    try {
      const row = await store.Au_Cache_Get(key, now);
      if (!row || (Number(row.expires_at) || 0) <= now) return null;
      const parsed = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
      if (parsed && typeof parsed === "object") {
        const remainS = Math.max(1, Math.floor(((Number(row.expires_at) || now) - now) / 1000));
        Mem_Set(key, parsed, remainS, cfg?.Weather_Cache_Max_Entries, { fetchedAt: Number(row.fetched_at) || now, expiresAt: Number(row.expires_at) || now + remainS * 1000, source: row.source, sourceKind: row.source_kind, observedAt: row.observed_at });
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const Cache_Set = async (key, value, ttlS, cfg, meta = {}) => {
    if (!isQueryGenerationCurrent(cfg)) return false;
    if (!key || !value) return false;
    const encoded = JSON.stringify(value);
    const maxBytes = Number(cfg?.Weather_Cache_Payload_Max_Bytes) || 131072;
    const byteSize = Buffer.byteLength(encoded, "utf8");
    if (byteSize > maxBytes) {
      Hades?.D?.(`天气缓存未落库: ${key} 超出上限 ${byteSize}/${maxBytes}`);
      return false;
    }
    Mem_Set(key, value, ttlS, cfg?.Weather_Cache_Max_Entries, meta);
    if (!Use_Db(cfg)) return true;
    const now = nowFn();
    try {
      await store.Au_Cache_Set({
        cache_key: key,
        payload: encoded,
        fetched_at: now,
        expires_at: now + Math.max(1, Number(ttlS) || 1800) * 1000,
        source: String(meta.source ?? value.source ?? ""),
        source_kind: String(meta.sourceKind ?? value.sourceKind ?? ""),
        observed_at: String(meta.observedAt ?? value.sourceTime ?? value.localTime ?? "")
      });
      return true;
    } catch (err) {
      Hades?.D?.(`天气缓存写入失败: ${key} ${err?.message ?? err}`);
      return false;
    }
  };

  const Get_Snapshot = async (parts, cfg) => Cache_Get(Build_Snapshot_Key(parts), cfg);

  const Set_Snapshot = async (parts, value, ttlS, cfg) => Cache_Set(Build_Snapshot_Key(parts), value, ttlS, cfg, { source: parts.provider, sourceKind: "snapshot" });

  const Get_Page_Location = async (provider, locationKey, cfg = {}) => Cache_Get(Build_Page_Location_Key(provider, locationKey), cfg);

  const Set_Page_Location = async (provider, locationKey, value, ttlS, cfg = {}) => Cache_Set(Build_Page_Location_Key(provider, locationKey), value, ttlS, cfg, { source: provider, sourceKind: "pagegeo" });

  const Get_Provider_State = async (requestKey, cfg) => {
    if (!Use_Db(cfg) || typeof store?.Au_Provider_Get !== "function") return null;
    try {
      return await store.Au_Provider_Get(requestKey);
    } catch {
      return null;
    }
  };

  const Save_Provider_State = async (entry, cfg) => {
    if (!isQueryGenerationCurrent(cfg)) return false;
    if (!Use_Db(cfg) || typeof store?.Au_Provider_Save !== "function") return false;
    try {
      return await store.Au_Provider_Save(entry);
    } catch {
      return false;
    }
  };

  const Run_Single_Flight = async (key, cfg, worker) => {
    const generation = Generation_Of(cfg);
    const running = inFlight.get(key);
    if (running) {
      if (running.generation === generation) {
        return isQueryGenerationCurrent(cfg) ? running.task : { ok: false, reason: "stale_generation" };
      }
      return { ok: false, reason: "single_flight_busy" };
    }
    if (!isQueryGenerationCurrent(cfg)) return { ok: false, reason: "stale_generation" };
    const record = {
      key,
      generation,
      epoch: cacheEpoch,
      owner: `${ownerId}:${++flightSequence}`,
      store,
      task: null,
      claimed: false
    };
    const task = (async () => {
      try {
        if (Use_Db(cfg) && typeof record.store?.Au_Claim_Try === "function") {
          let claimResult;
          try {
            claimResult = await record.store.Au_Claim_Try(key, record.owner, 120000, nowFn());
          } catch {
            claimResult = null;
          }
          if (claimResult === false) return { ok: false, reason: "single_flight_busy" };
          if (claimResult === true) {
            record.claimed = true;
            heldClaims.set(key, record);
          }
        }
        if (!isQueryGenerationCurrent(cfg)) return { ok: false, reason: "stale_generation" };
        return await worker();
      } finally {
        if (record.claimed && typeof record.store?.Au_Claim_Release === "function") {
          if (heldClaims.get(key) === record) heldClaims.delete(key);
          await record.store.Au_Claim_Release(key, record.owner).catch(() => {});
        }
        flights.delete(record);
      }
    })();
    record.task = task;
    flights.add(record);
    inFlight.set(key, record);
    try {
      return await task;
    } finally {
      if (inFlight.get(key) === record) inFlight.delete(key);
    }
  };

  const Set_Store = (nextStore) => {
    if (nextStore) store = nextStore;
  };

  const Terminate = async () => {
    const epoch = ++cacheEpoch;
    const records = Array.from(flights);
    for (const [key, record] of Array.from(inFlight.entries())) {
      if (record.epoch < epoch) inFlight.delete(key);
    }
    memLru.clear();
    await Promise.allSettled(records.map((record) => record.task));
    for (const record of records) {
      if (!record.claimed || heldClaims.get(record.key) !== record) continue;
      heldClaims.delete(record.key);
      if (typeof record.store?.Au_Claim_Release === "function") {
        await record.store.Au_Claim_Release(record.key, record.owner).catch(() => {});
      }
    }
  };

  const Get_Entry = async (key, cfg) => {
    const memHit = Mem_Get(key);
    if (memHit) return memLru.get(key) ?? null;
    const value = await Cache_Get(key, cfg);
    return value ? memLru.get(key) ?? null : null;
  };

  return {
    Get: Cache_Get,
    Get_Entry,
    Set: Cache_Set,
    Get_Snapshot,
    Set_Snapshot,
    Get_Page_Location,
    Set_Page_Location,
    Get_Provider_State,
    Save_Provider_State,
    Run_Single_Flight,
    Set_Query_Generation,
    Set_Store,
    Terminate,
    Mem_Size: () => memLru.size
  };
}

export default { Build_Weather_Cache_Key, Build_Geo_Cache_Key, Build_Snapshot_Key, Build_Page_Location_Key, Create_Cache };
