import { Resolve_Weather_Config } from "./Config.js";
import { Create_Cache } from "./Cache.js";
import { Create_Transport } from "./Transport.js";
import { Create_Providers } from "./Providers.js";
import { Create_Pool } from "./Pool.js";
import { Render_Weather_Card } from "./WeatherRender.js";
import { Auster_Intent_Spec } from "./IntentSpec.js";
import { Format_Region_Blocked_Copy, Match_Blocked_Region, Resolve_Region_Capital } from "./GeoLexicon.js";

const Query_Cmd_Pat = /^#(?:(.+?)天气|([1-5]))$/;
const Candidate_TTL_Ms = 5 * 60 * 1000;
const Candidate_Max_Entries = 512;
const Long_Query_Copy = "地名太长了，最多 128 个字符，简短点再发吧。";
const Bad_Coords_Copy = "经纬度格式不对，要按「经度,纬度」写（例如 #-79.3832,43.6532天气），经度 -180 到 180，纬度 -90 到 90。";
const Fail_Copy = "这次没取到天气，稍后再发一次。";
const Candidate_Expire_Copy = "这个地点选择已经超时了，重新发一次 #地名天气 就行。";
const No_Candidate_Copy = "这里没有等你选的地点，先发 #地名天气 查一个，再按提示回复 #1 到 #5 就行。";
const Cooldown_Max = 1024;
const Intent_Place_Max = 32;

const Cooldown_Reply = (remainS) => `刚查过一次天气，${remainS} 秒后再发一次就行。`;

const Source_Kind_Copy = {
  observation: "气象站观测",
  model: "模式当前值",
  mixed: "网络聚合检索"
};

export function Format_Weather_Reply(data) {
  if (!data) return Fail_Copy;
  const label = data.location?.label || data.location?.query || "当前地区";
  const tempPart = data.tempC !== null && data.tempC !== undefined ? `${data.tempC}°C` : "气温暂缺";
  const condPart = data.condition || "原因还不清楚";
  const feelsPart = data.feelsLikeC !== null && data.feelsLikeC !== undefined ? `（体感 ${data.feelsLikeC}°C）` : "";
  const humPart = data.humidity !== null && data.humidity !== undefined ? `湿度 ${data.humidity}%` : "湿度未知";
  let windPart = "风速未知";
  if (data.windSpeedMps !== null && data.windSpeedMps !== undefined) {
    const dirLabel = data.windDirNote === "VRB" ? "风向不定" : data.windDir !== null && data.windDir !== undefined ? `${data.windDir}°` : "";
    windPart = dirLabel ? `风速 ${data.windSpeedMps} m/s（${dirLabel}）` : `风速 ${data.windSpeedMps} m/s`;
  }
  let precipPart = "暂时没有降水数据。";
  const p = data.precipitation;
  if (p && p.amountMm !== null && p.amountMm !== undefined) {
    precipPart = p.intervalMin ? `最近 ${p.intervalMin} 分钟降水 ${p.amountMm} mm` : `降水记录 ${p.amountMm} mm`;
  } else if (p && p.probability !== null && p.probability !== undefined) {
    precipPart = `降水概率 ${p.probability}%`;
  }
  const extraParts = [];
  if (data.uvIndex !== null && data.uvIndex !== undefined) extraParts.push(`紫外线 ${data.uvIndex}`);
  if (data.pm25 !== null && data.pm25 !== undefined) extraParts.push(`PM2.5 ${data.pm25} μg/m³`);
  else if (data.pm10 !== null && data.pm10 !== undefined) extraParts.push(`PM10 ${data.pm10} μg/m³`);
  const kindDesc = Source_Kind_Copy[data.sourceKind] || "网络聚合检索";
  const timeText = data.sourceTime || data.localTime || "";
  const attrText = Array.isArray(data.attribution) && data.attribution.length ? data.attribution[0] : "";
  const footer = [kindDesc, timeText ? `数据时间 ${timeText}` : "", attrText].filter(Boolean).join(" · ");
  const lines = [label, `${tempPart} · ${condPart}${feelsPart}`, `${humPart} · ${windPart} · ${precipPart}`];
  if (extraParts.length) lines.push(extraParts.join(" · "));
  lines.push(footer);
  return lines.join("\n");
}

export function Format_Ambiguous_Reply(query, candidates = []) {
  const shown = candidates.slice(0, 5).map((item, index) => {
    const detail = [item.country, item.admin1, item.name].filter(Boolean).join(" ");
    const zone = item.timezone ? `（${item.timezone}）` : "";
    return `#${index + 1} ${detail}${zone}`;
  });
  return `找到几个${query}，5 分钟内回复 #1 这样的序号就能选（超时自动取消）：\n${shown.join("\n")}`;
}

export function Auster(ctx = {}) {
  const { Pheme, Hermes, Morpheus, Hades, Moirai, MiaoPluginMBT, HotModule, Ananke, Cerberus, Nomos, DocHub = null } = ctx;
  const nowFn = typeof ctx.now === "function" ? ctx.now : Date.now;
  let store = ctx.CowStore || null;
  let currentGen = Number(Moirai?.currentGen) || 0;
  let disposed = false;
  let stopPromise = null;
  const cooldownMap = new Map();
  const candidateMap = new Map();
  const activeControllers = new Set();
  const inFlightQueries = new Set();
  let cookieJar = null;
  try {
    cookieJar = Hermes?.createCookieJar?.() || null;
  } catch {
    cookieJar = null;
  }

  const cache = Create_Cache({ CowStore: store, Hades, now: nowFn });
  cache.Set_Query_Generation?.(currentGen);
  const transport = Create_Transport({ Hermes, Morpheus, Hades, Argus: ctx.Argus || null, jsonFetch: ctx.jsonFetch, textFetch: ctx.textFetch });
  const providers = Create_Providers({ transport, cookieJar, cache, Hades });
  const pool = Create_Pool({ providers, cache, now: nowFn, rand: ctx.rand });

  const Cfg = () => Resolve_Weather_Config(ctx);

  const Reply_Text = async (e, text, generation = currentGen) => {
    if (disposed || generation !== currentGen || !text) return;
    if (Pheme?.quote) await Pheme.quote(e, text);
    else await e?.reply?.(text);
  };

  const Reply_Image = async (e, data, generation = currentGen) => {
    if (disposed || generation !== currentGen) return { ok: false, reason: "stale_generation" };
    const fallbackText = `图没生成出来，改成文字。\n${Format_Weather_Reply(data)}`;
    if (typeof MiaoPluginMBT?.ReplyImg !== "function") {
      await Reply_Text(e, fallbackText, generation);
      return { ok: false, reason: "image_sender_unavailable", fallback: "text" };
    }
    const rendered = await Render_Weather_Card({ Morpheus, Hades }, data);
    if (disposed || generation !== currentGen) return { ok: false, reason: "stale_generation" };
    if (!rendered.ok) {
      await Reply_Text(e, fallbackText, generation);
      return { ...rendered, fallback: "text" };
    }
    const delivered = await MiaoPluginMBT.ReplyImg(e, rendered.buffer, fallbackText, Hades);
    return { ...rendered, delivered: delivered !== false, fallback: delivered === false ? "text" : "" };
  };

  const Reply_Region_Capital = async (e, region, generation = currentGen) => {
    const entry = Match_Blocked_Region(region?.name) ?? region ?? {};
    const capital = Resolve_Region_Capital(entry);
    if (!capital) {
      await Reply_Text(e, Format_Region_Blocked_Copy(entry), generation);
      return { ok: false, reason: "region_unresolved" };
    }
    const regionName = String(entry.name || "").trim();
    const regionQuery = regionName
      ? {
          query: capital,
          place: capital,
          placeEn: "",
          displayName: "",
          qualifier: regionName,
          countryCode: String(entry.countryCode || "CN").toUpperCase(),
          adminTokens: [regionName]
        }
      : capital;
    const result = await Query_Weather(regionQuery, { fields: "forecast" });
    if (disposed || generation !== currentGen) return { ok: false, reason: "stale_generation" };
    if (!result?.ok || !result.data) {
      await Reply_Text(e, Fail_Copy, generation);
      return { ok: false, reason: "region_query_failed" };
    }
    return Reply_Image(e, result.data, generation);
  };

  const Query_Weather = async (rawPlace, opts = {}) => {
    const generation = currentGen;
    const cfg = Cfg();
    if (!cfg.Weather_Enabled) return { ok: false, reason: "disabled" };
    if (disposed) return { ok: false, reason: "disposed" };
    const fields = String(opts.fields ?? "basic").trim().toLowerCase();
    if (fields !== "basic" && fields !== "forecast") throw new TypeError("fields must be basic or forecast");
    const ctrl = new AbortController();
    const record = { ctrl, generation, promise: null };
    const sig = opts.signal ? AbortSignal.any([opts.signal, ctrl.signal]) : ctrl.signal;
    const queryCfg = { ...cfg, Weather_Gen: generation };
    const task = (async () => {
      try {
        const result = await pool.Query(rawPlace, queryCfg, { ...opts, fields, signal: sig });
        if (disposed || generation !== currentGen) return { ok: false, reason: "stale_generation" };
        return result;
      } finally {
        activeControllers.delete(ctrl);
        inFlightQueries.delete(record);
      }
    })();
    record.promise = task;
    activeControllers.add(ctrl);
    inFlightQueries.add(record);
    return task;
  };

  let cachedAgent = null;
  let cachedAgentVersion = null;

  const Current_Agent_Version = () => {
    const snap = HotModule?.snapshot?.()?.agents;
    if (!snap) return null;
    return `${snap.gen ?? 0}:${snap.moiraiGen ?? 0}:${snap.reloadSeq ?? 0}:${snap.path ?? ""}`;
  };

  const Resolve_Agent = async () => {
    if (typeof ctx.AgentSource === "function") {
      try {
        return await ctx.AgentSource();
      } catch {
        return null;
      }
    }
    if (!HotModule?.load) return null;
    const version = Current_Agent_Version();
    if (cachedAgent && version && version === cachedAgentVersion) return cachedAgent;
    try {
      const mod = await HotModule.load("agents");
      const factory = mod?.Agent ?? mod?.default?.Agent;
      if (typeof factory !== "function") {
        cachedAgent = null;
        cachedAgentVersion = null;
        return null;
      }
      cachedAgent?.dispose?.();
      cachedAgent = factory({ Ananke, Nomos, Hermes, Cerberus, getCore: () => MiaoPluginMBT });
      cachedAgentVersion = Current_Agent_Version() || version;
      return cachedAgent;
    } catch {
      cachedAgent = null;
      cachedAgentVersion = null;
      return null;
    }
  };

  const Resolve_Qualified_Place = async (rawPlace, candidates = []) => {
    const text = String(rawPlace ?? "").trim();
    if (!text || text.length > Intent_Place_Max) return null;
    const agent = await Resolve_Agent();
    if (typeof agent?.classifyIntent !== "function") return null;
    try {
      const res = await agent.classifyIntent(Auster_Intent_Spec, text, {
        confidenceThreshold: Auster_Intent_Spec.confidenceThreshold,
        logger: Hades,
        context: { candidates }
      });
      const data = res?.ok ? res.data : null;
      if (!data || data.intent === "none" || !data.place) return null;
      if (data.adminType === "province" && data.confidence >= 0.85) {
        return {
          provinceBlocked: true,
          region: { name: data.place || text, kindLabel: "省级或州级行政区", examples: [] }
        };
      }
      const hasExpansion = Boolean(data.placeEn || data.countryCode || data.qualifier);
      if (!hasExpansion) return null;
      return {
        query: text,
        place: data.place,
        qualifier: data.qualifier || "",
        placeEn: data.placeEn || "",
        countryCode: data.countryCode || ""
      };
    } catch (error) {
      Hades?.E?.("地名语义拆解失败:", error);
      return null;
    }
  };

  const Cooldown_Remain = (userId) => {
    if (!userId) return 0;
    const until = cooldownMap.get(String(userId)) ?? 0;
    const now = nowFn();
    return now < until ? Math.max(1, Math.ceil((until - now) / 1000)) : 0;
  };

  const Arm_Cooldown = (userId, cooldownS) => {
    if (!cooldownS || cooldownS <= 0 || !userId) return;
    cooldownMap.set(String(userId), nowFn() + cooldownS * 1000);
    if (cooldownMap.size > Cooldown_Max) {
      const first = cooldownMap.keys().next().value;
      if (first !== undefined) cooldownMap.delete(first);
    }
  };

  const Candidate_Key = (e) => [e?.group_id || "private", e?.user_id ?? e?.sender?.user_id ?? "unknown"].join(":");

  const Save_Candidates = (e, candidates = []) => {
    const now = nowFn();
    for (const [existingKey, entry] of candidateMap.entries()) {
      if (!entry || now - entry.createdAt > Candidate_TTL_Ms) candidateMap.delete(existingKey);
    }
    while (candidateMap.size >= Candidate_Max_Entries) {
      const oldest = candidateMap.keys().next().value;
      if (oldest === undefined) break;
      candidateMap.delete(oldest);
    }
    candidateMap.set(Candidate_Key(e), { candidates: candidates.slice(0, 5), createdAt: now });
  };

  const Resolve_Candidate = (e, place, { silentWhenMissing = false } = {}) => {
    if (!/^[1-5]$/.test(place)) return { place, candidate: null };
    const key = Candidate_Key(e);
    const pending = candidateMap.get(key);
    if (!pending) {
      return silentWhenMissing ? { place, candidate: null, passThrough: true } : { place, candidate: null, expired: true };
    }
    if (nowFn() - pending.createdAt > Candidate_TTL_Ms) {
      candidateMap.delete(key);
      return { place, candidate: null, expired: true };
    }
    const candidate = pending.candidates[Number(place) - 1];
    if (!candidate) {
      return { place, candidate: null, outOfRange: true, maxIndex: pending.candidates.length };
    }
    candidateMap.delete(key);
    if (!Number.isFinite(candidate.lat) || !Number.isFinite(candidate.lon)) {
      if (candidate.name || candidate.place) {
        const name = candidate.name || candidate.place;
        return {
          place: {
            query: name,
            place: name,
            placeEn: candidate.placeEn || "",
            qualifier: candidate.qualifier || candidate.admin1 || "",
            countryCode: String(candidate.countryCode || "").toUpperCase(),
            adminTokens: Array.isArray(candidate.adminTokens) ? candidate.adminTokens : candidate.admin1 ? [candidate.admin1] : []
          },
          candidate
        };
      }
      return { place, candidate: null, expired: true };
    }
    return { place: `${candidate.lon},${candidate.lat}`, candidate };
  };

  const Start = async () => {
    const pendingStop = stopPromise;
    if (pendingStop) await pendingStop;
    if (stopPromise === pendingStop) stopPromise = null;
    cache.Set_Query_Generation?.(currentGen);
    disposed = false;
    return true;
  };

  const Stop = () => {
    if (stopPromise) return stopPromise;
    disposed = true;
    currentGen += 1;
    cache.Set_Query_Generation?.(currentGen);
    const records = Array.from(inFlightQueries);
    const pending = records.map((record) => record.promise).filter(Boolean);
    for (const record of records) {
      try {
        record.ctrl.abort("auster_stop");
      } catch {}
    }
    stopPromise = (async () => {
      const settled = await Promise.allSettled(pending);
      const failed = settled.filter((item) => item.status === "rejected").map((item) => item.reason);
      activeControllers.clear();
      cooldownMap.clear();
      candidateMap.clear();
      pool.Clear_Memory();
      try {
        await cache.Terminate();
      } catch (error) {
        failed.push(error);
      }
      try {
        cookieJar?.clear?.();
      } catch (error) {
        failed.push(error);
      }
      return { stopped: true, settled: true, failed };
    })();
    return stopPromise;
  };

  const Sync_Gen = (nextGen) => {
    const normalized = Number(nextGen);
    if (!Number.isFinite(normalized) || normalized === currentGen) return;
    currentGen = normalized;
    cache.Set_Query_Generation?.(currentGen);
    for (const record of Array.from(inFlightQueries)) {
      if (record.generation === currentGen) continue;
      try {
        record.ctrl.abort("auster_generation");
      } catch {}
    }
  };

  const Base_Plugin = ctx.plugin || globalThis.plugin || class {
    constructor(meta) {
      Object.assign(this, meta);
    }
  };

  const Auster_Rules = [
    { reg: Query_Cmd_Pat, fnc: "Weather", log: false }
  ];

  class Controller extends Base_Plugin {
    constructor() {
      super({
        name: "『咕咕牛』全球天气",
        event: "message",
        priority: 45,
        rule: Auster_Rules
      });
    }

    async Weather(e) {
      try {
        return await this._WeatherRun(e);
      } catch (err) {
        if (DocHub?.report) {
          await DocHub.report(e, "天气查询指令", err, "", Hades).catch(() => {
            Hades?.E?.("天气查询指令执行失败:", err);
          });
        } else {
          Hades?.E?.("天气查询指令执行失败:", err);
        }
        await Reply_Text(e, Fail_Copy, currentGen).catch(() => {});
        return true;
      }
    }

    async _WeatherRun(e) {
      const generation = currentGen;
      const cfg = Cfg();
      if (!cfg.Weather_Enabled || disposed) return false;
      const msg = String(e?.msg ?? "").trim();
      const match = Query_Cmd_Pat.exec(msg);
      if (!match) return false;
      const isDirectIndex = Boolean(match[2]);
      const rawPlace = String(match[1] ?? match[2] ?? "").trim();
      if (!rawPlace) return false;
      if (rawPlace.length > 128) {
        await Reply_Text(e, Long_Query_Copy, generation);
        return true;
      }
      const selected = Resolve_Candidate(e, rawPlace, { silentWhenMissing: isDirectIndex });
      if (selected.passThrough) {
        await Reply_Text(e, No_Candidate_Copy, generation);
        return true;
      }
      if (selected.outOfRange) {
        await Reply_Text(e, `可选序号是 1 到 ${selected.maxIndex}，发 #1 到 #${selected.maxIndex} 就行。`, generation);
        return true;
      }
      if (selected.expired) {
        await Reply_Text(e, Candidate_Expire_Copy, generation);
        return true;
      }
      if (!selected.candidate) {
        const userId = e?.user_id ?? e?.sender?.user_id ?? e?.group_id;
        const remainS = Cooldown_Remain(userId);
        if (remainS > 0) {
          await Reply_Text(e, Cooldown_Reply(remainS), generation);
          return true;
        }
        Arm_Cooldown(userId, cfg.Weather_Cmd_Cooldown_S);
      }
      let res = await Query_Weather(selected.place, { fields: "forecast" });
      if (disposed || generation !== currentGen || res.reason === "stale_generation") return true;
      if (res.reason === "province_not_allowed") {
        await Reply_Region_Capital(e, res.region, generation);
        return true;
      }
      let ambiguousQuery = rawPlace;
      if (cfg.Weather_Intent_Assist && !res.ok && !selected.candidate && (res.ambiguous || res.geoMiss || res.reason === "not_found" || res.reason === "qualifier_mismatch")) {
        const assisted = await Resolve_Qualified_Place(rawPlace, res.candidates ?? []);
        if (assisted?.provinceBlocked && !disposed && generation === currentGen) {
          await Reply_Region_Capital(e, assisted.region, generation);
          return true;
        }
        if (assisted && !disposed && generation === currentGen) {
          const retry = await Query_Weather(
            {
              query: assisted.query,
              place: assisted.place,
              placeEn: assisted.placeEn,
              qualifier: assisted.qualifier,
              countryCode: assisted.countryCode
            },
            { fields: "forecast" }
          );
          if (disposed || generation !== currentGen || retry.reason === "stale_generation") return true;
          if (retry.reason === "province_not_allowed") {
            await Reply_Region_Capital(e, retry.region, generation);
            return true;
          }
          if (retry.ok || retry.ambiguous) {
            res = retry;
            ambiguousQuery = assisted.qualifier ? `${assisted.qualifier}${assisted.place}` : assisted.place;
          }
        }
      }
      if (res.ok && res.data) {
        if (selected.candidate) {
          const candidate = selected.candidate;
          res.data = {
            ...res.data,
            location: {
              ...res.data.location,
              label: [candidate.country, candidate.admin1, candidate.name].filter(Boolean).join(" · ") || res.data.location?.label
            }
          };
        }
        await Reply_Image(e, res.data, generation);
        return true;
      }
      if (res.reason === "invalid_coords") {
        await Reply_Text(e, Bad_Coords_Copy, generation);
        return true;
      }
      if (res.ambiguous && Array.isArray(res.candidates)) {
        Save_Candidates(e, res.candidates);
        await Reply_Text(e, Format_Ambiguous_Reply(ambiguousQuery, res.candidates), generation);
        return true;
      }
      await Reply_Text(e, Fail_Copy, generation);
      return true;
    }
  }

  return {
    PluginClass: Controller,
    rules: Auster_Rules,
    queryWeather: Query_Weather,
    start: Start,
    stop: Stop,
    dispose: Stop,
    terminate: Stop,
    syncGen: Sync_Gen,
    setStore: (nextStore) => {
      if (nextStore) {
        store = nextStore;
        cache.Set_Store(nextStore);
      }
    },
    getHealthSnapshot: () => pool.Health_Snapshot(),
    getCacheStats: () => ({ memSize: cache.Mem_Size(), gen: currentGen, disposed })
  };
}

export default { Auster, Format_Weather_Reply, Format_Ambiguous_Reply };
