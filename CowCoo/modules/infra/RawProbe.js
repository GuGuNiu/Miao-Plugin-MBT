import { Resolve_Hades } from "./Hades.js";

export const Raw_Probe_Bytes = 4 * 1024 ** 2;
export const Raw_Probe_Timeout_Ms = 60 * 1000;
export const Raw_Probe_Ua = "Mozilla/5.0";
export const Raw_Probe_Batch_Size = 4;
export const Raw_Probe_Cache_Ttl_Ms = 5 * 60 * 1000;

export function RawProbe(ctx = {}) {
  const { Hermes, DFC } = ctx;
  let cachedRows = null;
  let cachedAt = 0;

  const Sweep = async (nodes, options = {}) => {
    const {
      probeBytes = Raw_Probe_Bytes,
      timeoutMs = Raw_Probe_Timeout_Ms,
      requestFn = null,
      logger = null,
      repos = null,
      probeUrl = null,
      rand = Math.random,
      batchSize = requestFn ? Infinity : Raw_Probe_Batch_Size,
      cacheTtlMs = requestFn ? 0 : Raw_Probe_Cache_Ttl_Ms,
      forceRefresh = false,
      allow200 = false,
      minHealthy = requestFn ? 0 : 2
    } = options;
    const Hades = Resolve_Hades(ctx, logger);

    if (!forceRefresh && cacheTtlMs > 0 && Array.isArray(cachedRows) && cachedRows.length > 0 && Date.now() - cachedAt < cacheTtlMs) {
      return cachedRows;
    }

    const list = Array.isArray(nodes) && nodes.length > 0 ? nodes : (DFC?.F2Pool ?? []);
    const pool = (Array.isArray(repos) ? repos : (DFC?.RawProbeRepos ?? [])).filter((entry) => entry?.raw);
    const target = probeUrl ?? (pool.length > 0 ? pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))].raw : null);
    if (!target) {
      return [];
    }

    const fetchRaw = requestFn || ((url, reqOptions) => Hermes.request(url, { ...reqOptions, buffer: true }));
    const candidates = list
      .filter((n) => n && n.rawCap !== false && (n.name === "GitHub" ? true : Boolean(n.TestUrlPrefix)))
      .slice()
      .sort((a, b) => (a.priority || 999) - (b.priority || 999));

    const rows = [];
    const step = Math.max(1, batchSize);
    let healthyCount = 0;

    for (let i = 0; i < candidates.length; i += step) {
      const batch = candidates.slice(i, i + step);
      const batchRows = await Promise.all(
        batch.map(async (node) => {
          const row = { name: node.name, priority: node.priority || 999, ClonePrefix: node.ClonePrefix, TestUrlPrefix: node.TestUrlPrefix, rawOk: false, rawBps: 0, status: 0 };
          const url = node.name === "GitHub" ? target : (Hermes?.BuildMirrProbe ? Hermes.BuildMirrProbe(node.TestUrlPrefix, target) : `${String(node.TestUrlPrefix || "").trim().replace(/\/+$/, "")}/${String(target).replace(/^\/+/, "")}`);
          const start = Date.now();
          const res = await fetchRaw(url, {
            timeout: timeoutMs,
            method: "GET",
            headers: { Range: `bytes=0-${probeBytes - 1}`, "User-Agent": Raw_Probe_Ua },
            max_body_bytes: probeBytes + 4096,
            skipUAPool: true,
            skipSense: true,
            buffer: true
          }).catch(() => null);
          const elapsedMs = Math.max(Date.now() - start, 1);
          const isOkStatus = allow200 ? (res?.status === 206 || res?.status === 200) : res?.status === 206;
          const bodyLen = res?.success && isOkStatus
            ? (Buffer.isBuffer(res.body) ? res.body.length : (typeof res.body === "string" ? Buffer.byteLength(res.body, "utf8") : 0))
            : 0;
          row.status = res?.status || 0;
          if (bodyLen >= Math.floor(probeBytes / 2)) {
            row.rawOk = true;
            row.rawBps = Math.round((bodyLen * 1000) / elapsedMs);
          }
          return row;
        })
      );

      for (const r of batchRows) {
        rows.push(r);
        if (r.rawOk && r.rawBps >= 1024 * 1024) healthyCount++;
      }

      if (minHealthy > 0 && healthyCount >= minHealthy && i + step < candidates.length) {
        for (let j = i + step; j < candidates.length; j++) {
          const rem = candidates[j];
          rows.push({ name: rem.name, priority: rem.priority || 999, ClonePrefix: rem.ClonePrefix, TestUrlPrefix: rem.TestUrlPrefix, rawOk: false, rawBps: 0, status: 0 });
        }
        break;
      }
    }

    rows.sort((a, b) => Number(b.rawOk) - Number(a.rawOk) || b.rawBps - a.rawBps || a.priority - b.priority);

    if (rows.length > 0 && rows.every((r) => !r.rawOk)) {
      Hades.W(`直连通道探测全部失败 (节点 ${rows.length} 个 · 样本 ${Math.floor(probeBytes / 1024 / 1024)}MB)`);
    }

    if (cacheTtlMs > 0 && rows.some((r) => r.rawOk)) {
      cachedRows = rows;
      cachedAt = Date.now();
    }

    return rows;
  };

  return { Sweep };
}

export default { RawProbe };