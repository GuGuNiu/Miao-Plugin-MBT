import { Resolve_Scene_Params, Scene_Key_Of } from "./SceneParams.js";
import { Scene_Layout_Map } from "./SceneLayout.js";
import { Build_Scene_Svg, Scene_Zone_Lumas } from "./SceneSvg.js";
import { Build_Fx_Svg } from "./SceneFx.js";

const Scene_Cache_Max = 8;

const Cache_Limit_Of = (cacheMax) => (typeof cacheMax === "number" && Number.isFinite(cacheMax) && cacheMax >= 0 ? Math.floor(cacheMax) : Scene_Cache_Max);

export function Scene(ctx = {}) {
  const { layout = Scene_Layout_Map } = ctx;
  const cache = new Map();
  const state = { hits: 0, misses: 0, evictions: 0, limit: Scene_Cache_Max, bytes: 0 };

  const resolveParams = (payload, options = {}) => Resolve_Scene_Params(payload, options);

  const render = (payload, options = {}) => {
    const { cacheMax = Scene_Cache_Max } = options ?? {};
    const startedAt = performance.now();
    const limit = Cache_Limit_Of(cacheMax);
    state.limit = limit;
    const params = resolveParams(payload, options);
    const key = Scene_Key_Of(params);
    const hit = limit > 0 ? cache.get(key) : undefined;
    if (hit !== undefined) {
      cache.delete(key);
      cache.set(key, hit);
      state.hits += 1;
      return { ...hit, cached: true, elapsedMs: performance.now() - startedAt };
    }
    state.misses += 1;
    const back = Build_Fx_Svg(params, layout, "back");
    const svg = Build_Scene_Svg(params, { layout, fxSvg: back });
    const front = Build_Fx_Svg(params, layout, "front");
    const zoneLumas = Scene_Zone_Lumas(params, { layout });
    const entry = {
      svg,
      fxSvg: front,
      luma: params.luma,
      ...zoneLumas,
      tone: params.tone,
      key,
      bytes: Buffer.byteLength(svg, "utf8") + Buffer.byteLength(front, "utf8")
    };
    if (limit > 0) {
      cache.set(key, entry);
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

  const stats = () => ({ entries: cache.size, limit: state.limit, hits: state.hits, misses: state.misses, evictions: state.evictions, bytes: state.bytes, keys: [...cache.keys()] });

  return { resolveParams, render, clear, stats };
}
