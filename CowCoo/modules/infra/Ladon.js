import path from "node:path";
import { Mirror_Join, Safe_Join } from "./Primitives.js";

const Node_Cooldown_Ms = 10 * 60 * 1000;
const Node_Fail_Limit = 3;
const Node_Candidates = 2;
const Batch_Hard_Cap_Ms = 10 * 60 * 1000;
const Byte_Pulse_Interval_Ms = 2000;
const Guard_Check_Interval_Ms = 15000;

const Top_Dir_Of = (entryPath) => {
  const idx = entryPath.indexOf("/");
  return idx === -1 ? "" : entryPath.slice(0, idx);
};

export function Ladon(ctx = {}) {
  const {
    logger = null,
    getHades = null,
    sisyphus = null,
    batchTargetBytes = 50 * 1024 ** 2,
    batchConcurrency = 3,
    noProgressFuseMs = 15 * 60 * 1000,
    nodeCooldownMs = Node_Cooldown_Ms,
    nodeFailLimit = Node_Fail_Limit,
    nodeCandidates = Node_Candidates,
    batchHardCapMs = Batch_Hard_Cap_Ms,
    urlOf = null,
    groupKeyOf = Top_Dir_Of
  } = ctx;
  const ctxBatchConcurrency = batchConcurrency;

  const Split_Batches = (entries, targetBytes) => {
    const groups = new Map();
    for (const entry of entries ?? []) {
      const top = groupKeyOf(String(entry.path ?? ""));
      if (!groups.has(top)) groups.set(top, []);
      groups.get(top).push(entry);
    }
    const batches = [];
    for (const [top, list] of groups) {
      const total = list.reduce((sum, entry) => sum + (Number.isFinite(entry.size) ? entry.size : 0), 0);
      if (total <= targetBytes || list.length === 1) {
        batches.push({ key: top || "(根目录)", entries: list, bytes: total });
        continue;
      }
      let cur = [];
      let curBytes = 0;
      let seq = 1;
      for (const entry of list) {
        const size = Number.isFinite(entry.size) ? entry.size : 0;
        if (cur.length > 0 && curBytes + size > targetBytes) {
          batches.push({ key: top + "#" + seq, entries: cur, bytes: curBytes });
          seq += 1;
          cur = [];
          curBytes = 0;
        }
        cur.push(entry);
        curBytes += size;
      }
      if (cur.length > 0) batches.push({ key: top + "#" + seq, entries: cur, bytes: curBytes });
    }
    return batches;
  };

  const Plan_Nodes = (nodes) =>
    (Array.isArray(nodes) ? nodes : [])
      .filter((n) => n?.rawOk && (n.name === "GitHub" || n.TestUrlPrefix))
      .sort((a, b) => (b.rawBps ?? 0) - (a.rawBps ?? 0))
      .slice(0, nodeCandidates);

  const Run = async (options = {}) => {
    const {
      entries = [],
      workTree = "",
      rawBase = "",
      branch = "HEAD",
      nodes = [],
      sessionId = null,
      cerberus = null,
      signal = null,
      onFileDone = null,
      onBatchDone = null,
      onPulse = null,
      atlas = null,
      ledgerUrl = null,
      batchConcurrency = ctxBatchConcurrency
    } = options;
    const rows = Plan_Nodes(nodes);
    const total = entries.length;
    const base = { bytes: 0, doneCount: 0, total, doneFiles: [], failures: [] };
    if (rows.length === 0) return { ...base, success: false, reason: "no-raw-node" };
    if (!sisyphus) return { ...base, success: false, reason: "no-executor" };

    const state = rows.map((row) => ({ row, fails: 0, cooldownUntil: 0 }));
    let streamedBytes = 0;
    let bytePulseAt = 0;
    let lastGuardAt = Date.now();
    const batches = Split_Batches(entries, batchTargetBytes);
    const now = () => Date.now();
    const startedAt = now();
    let lastBatchDoneAt = startedAt;

    const Pulse_Bytes = (delta) => {
      streamedBytes += delta;
      const at = now();
      if (at - bytePulseAt >= Byte_Pulse_Interval_Ms) {
        bytePulseAt = at;
        cerberus?.pulse?.(sessionId, { bytes: streamedBytes, state: "running" });
      }
    };

    const Pool_Now = () => {
      const live = state.filter((s) => now() >= s.cooldownUntil);
      return live.length > 0 ? live : state;
    };

    let dynamicConcurrency = Math.max(1, Math.min(batchConcurrency, 6));

    const Apply_Node_Hits = (nodeHits) => {
      for (const hit of nodeHits ?? []) {
        const node = state.find((s) => s.row.name === hit.name);
        if (!node) continue;
        if (hit.ok) {
          node.fails = 0;
          continue;
        }
        if (hit.status === 429) {
          node.cooldownUntil = now() + Math.min(nodeCooldownMs, Math.max(hit.retryMs ?? 0, 5000));
          dynamicConcurrency = Math.max(1, Math.floor(dynamicConcurrency / 2));
          continue;
        }
        node.fails += 1;
        if (node.fails >= nodeFailLimit) {
          node.fails = 0;
          node.cooldownUntil = now() + nodeCooldownMs;
        }
      }
    };

    const Guard_Check = () => {
      const err = cerberus?.guard?.(sessionId, { maxByteIdle: 90000, maxPulseIdle: 120000 });
      return err ? { code: err.code ?? "E_Cerberus_Guard", message: err.message } : null;
    };

    let cursor = 0;
    const Urls_Of = (entry) => {
      const rawUrl = urlOf ? urlOf(entry) : encodeURI(String(rawBase).replace(/\/+$/, "") + "/" + encodeURIComponent(branch) + "/" + String(entry.path ?? ""));
      const pool = Pool_Now();
      const primary = cursor % pool.length;
      cursor += 1;
      const ordered = pool.slice(primary).concat(pool.slice(0, primary));
      return ordered.map((s) => ({ name: s.row.name, url: s.row.name === "GitHub" ? rawUrl : Mirror_Join(s.row.TestUrlPrefix, rawUrl) }));
    };

    const Finish = (success, reason = null, extra = null) => ({
      success,
      reason,
      bytes: streamedBytes,
      doneCount: base.doneCount,
      total,
      doneFiles: base.doneFiles,
      failures: base.failures,
      elapsedMs: now() - startedAt,
      ...(extra ? { guard: extra } : {})
    });

    for (let bi = 0; bi < batches.length; bi++) {
      if (signal?.aborted) return Finish(false, "aborted");
      if (now() - lastBatchDoneAt > noProgressFuseMs) return Finish(false, "no-progress-fuse");
      const batch = batches[bi];
      const batchStart = now();
      const queue = [...batch.entries];
      let halt = null;


      const worker = async () => {
        while (true) {
          if (halt) return;
          if (signal?.aborted) {
            halt = { reason: "aborted" };
            return;
          }
          if (now() - batchStart > batchHardCapMs) {
            halt = { reason: "batch-hard-cap" };
            return;
          }
          if (now() - lastGuardAt > Guard_Check_Interval_Ms) {
            lastGuardAt = now();
            const guard = Guard_Check();
            if (guard) {
              halt = { reason: "cerberus-guard", guard };
              return;
            }
          }
          const entry = queue.shift();
          if (!entry) return;
          const destPath = Safe_Join(workTree, entry.path);
          if (!destPath) {
            base.failures.push({ path: entry.path, error: "路径校验未通过", attempts: 0 });
            continue;
          }
          const result = await sisyphus.Download({
            urls: Urls_Of(entry),
            destPath,
            size: entry.size,
            sha1: entry.sha,
            onBytes: Pulse_Bytes,
            signal
          });
          Apply_Node_Hits(result.nodeHits);
          if (result.success) {
            base.doneCount += 1;
            base.doneFiles.push(entry.path);
            if (atlas && ledgerUrl) await atlas.MarkDone?.(ledgerUrl, entry);
            await onFileDone?.(entry, result);
          } else if (!result.aborted) {
            base.failures.push({ path: entry.path, error: result.error, attempts: result.attempts });
          }
        }
      };

      await Promise.all(Array.from({ length: Math.max(1, Math.min(dynamicConcurrency, queue.length)) }, () => worker()));
      if (halt) return Finish(false, halt.reason, halt.guard ?? null);
      if (base.failures.length === 0) dynamicConcurrency = Math.min(6, dynamicConcurrency + 1);
      lastBatchDoneAt = now();
      if (atlas && ledgerUrl) await atlas.CancelDone?.(ledgerUrl);
      await onBatchDone?.({ ...batch, index: bi, batchTotal: batches.length, doneCount: base.doneCount });
      cerberus?.pulse?.(sessionId, {
        progress: total > 0 ? base.doneCount / total : 1,
        bytes: streamedBytes,
        event: "batch",
        state: "running",
        message: `${base.doneCount}/${total}`
      });
      await onPulse?.({ doneCount: base.doneCount, total, batchIndex: bi + 1, batchTotal: batches.length, bytes: streamedBytes });
      const guard = Guard_Check();
      if (guard) return Finish(false, "cerberus-guard", guard);
    }
    return Finish(base.failures.length === 0);
  };

  return { Run, Split_Batches, Plan_Nodes };
}

export default Ladon;
