import { Resolve_Scene_Params, Scene_Key_Of } from "./SceneParams.js";
import { Scene_Layout_Map } from "./SceneLayout.js";
import { Scene_Zone_Lumas } from "./SceneLuma.js";
import { Paint_Weather_Scene } from "./SceneRaster.js";

const Default_Cache_Max = 8;

const Positive_Limit = (value, fallback) => {
  if (value === 0) return 0;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
};

export function Scene(ctx = {}) {
  const layout = ctx.layout ?? Scene_Layout_Map;
  const defaultMax = Positive_Limit(ctx.cacheMax, Default_Cache_Max);
  const cache = new Map();
  const state = { limit: defaultMax, hits: 0, misses: 0, evictions: 0, bytes: 0 };

  const resolveParams = (weatherData = {}, options = {}) => Resolve_Scene_Params(weatherData, options);

  const render = (weatherData = {}, options = {}) => {
    const startedAt = performance.now();
    const limit = Positive_Limit(options.cacheMax, state.limit);
    const params = Resolve_Scene_Params(weatherData, options);
    const key = Scene_Key_Of(params);
    const cacheKey = key + ":" + String(options.moonShape ?? "");
    if (limit > 0 && cache.has(cacheKey)) {
      const hit = cache.get(cacheKey);
      cache.delete(cacheKey);
      cache.set(cacheKey, hit);
      state.hits += 1;
      return { ...hit, cached: true, elapsedMs: performance.now() - startedAt };
    }
    state.misses += 1;
    const painted = Paint_Weather_Scene(params, { layout, moonShape: options.moonShape });
    const fallbackLumas = Scene_Zone_Lumas(params, { layout });
    const entry = {
      dataUri: painted.dataUri,
      width: painted.width,
      height: painted.height,
      luma: params.luma,
      headLuma: painted.headLuma || fallbackLumas.headLuma,
      heroLuma: painted.heroLuma || fallbackLumas.heroLuma,
      metricLuma: painted.metricLuma || fallbackLumas.metricLuma,
      axisLuma: painted.axisLuma || fallbackLumas.axisLuma,
      footLuma: painted.footLuma || fallbackLumas.footLuma,
      tone: params.tone,
      key,
      bytes: painted.bytes
    };
    if (limit > 0) {
      state.limit = limit;
      cache.set(cacheKey, entry);
      state.bytes += entry.bytes;
      while (cache.size > limit) {
        const oldestKey = cache.keys().next().value;
        const oldest = cache.get(oldestKey);
        cache.delete(oldestKey);
        state.bytes -= oldest?.bytes ?? 0;
        state.evictions += 1;
      }
    }
    return { ...entry, cached: false, elapsedMs: performance.now() - startedAt };
  };

  const clear = () => {
    cache.clear();
    state.bytes = 0;
  };

  const stats = () => ({ entries: cache.size, limit: state.limit, hits: state.hits, misses: state.misses, evictions: state.evictions, bytes: state.bytes, keys: [...cache.values()].map((item) => item.key) });

  return { resolveParams, render, clear, stats };
}
