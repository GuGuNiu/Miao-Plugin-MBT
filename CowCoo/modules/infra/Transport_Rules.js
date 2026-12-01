export const Ultra_Threshold_Bytes = 5 * 1024 ** 3;
export const Disk_Floor_Bytes = 4.9 * 1024 ** 3;
const Fast_Raw_Bps = 4 * 1024 ** 2;
const Mid_Raw_Bps = 1024 ** 2;
const Slow_Raw_Bps = 256 * 1024;
const Batch_Concurrency_Cap = 6;

const Validate_Pick = (raw) => {
  const V = String(raw ?? "").trim().toLowerCase();
  if (V === "batch" || V === "clone") return V;
  return null;
};

const Attach_Depth = (verdict, F) => (F.pinnedDepth !== undefined ? { ...verdict, depth: F.pinnedDepth } : verdict);

const Attach_Concurrency = (verdict, F) => {
  if (verdict.transport !== "batch") return verdict;
  if (!Number.isFinite(F.rawAvailableNodes) && !Number.isFinite(F.rawFastestBps)) return verdict;
  const concurrency = Resolve_Concurrency(F);
  return concurrency === null ? verdict : { ...verdict, concurrency };
};

export function Resolve_Execution_Bound(facts = {}) {
  const hasValidManifest = !facts.manifestTruncated && facts.sizeSource !== "unknown" && Number.isFinite(facts.sizeBytes) && facts.sizeBytes > 0;
  const isPinnedShallow = facts.pinnedDepth === 1 || facts.hasPinnedDepth || Boolean(facts.cloneArgsPinned && facts.cloneArgs?.includes?.("--depth 1"));
  const isBatch = facts.transport === "batch";

  if (isBatch || hasValidManifest || isPinnedShallow) {
    return {
      bound: "bounded",
      sizeBytes: Number.isFinite(facts.sizeBytes) ? facts.sizeBytes : null,
      shallow: Boolean(isPinnedShallow),
      deterministic: true
    };
  }
  return {
    bound: "unbounded",
    reason: facts.manifestTruncated ? "manifest-truncated" : (facts.sizeSource === "unknown" || !Number.isFinite(facts.sizeBytes) ? "size-unknown" : "full-history"),
    deterministic: false
  };
}

const Attach_Execution_Bound = (verdict, F) => {
  const boundInfo = Resolve_Execution_Bound({ ...F, transport: verdict.transport });
  return { ...verdict, bound: boundInfo.bound, executionBound: boundInfo };
};

export const Transport_Rule_Table = [
  { name: "disk-overflow", when: (F) => Number.isFinite(F.sizeBytes) && Number.isFinite(F.diskFreeBytes) && F.sizeBytes > F.diskFreeBytes, pick: () => "abort", reason: "磁盘空间不足" },
  { name: "disk-floor", when: (F) => Number.isFinite(F.diskFreeBytes) && F.domain === "main" && F.diskFreeBytes < Disk_Floor_Bytes, pick: () => "clone", reason: "磁盘红线单流克隆" },
  { name: "user-pin", when: (F) => F.userPick, pick: (F) => F.userPick, reason: "用户指定" },
  { name: "repo-pin", when: (F) => F.repoPick, pick: (F) => F.repoPick, reason: "仓库指定" },
  { name: "platform-gate", when: (F) => F.platform && F.platform !== "github" && F.platform !== "unknown", pick: () => "clone", reason: "批次下载只支持 GitHub" },
  { name: "clone-args-gate", when: (F) => F.cloneArgsPinned, pick: () => "clone", reason: "填了克隆参数" },
  { name: "manifest-blind", when: (F) => F.manifestTruncated || F.sizeSource === "unknown", pick: () => "clone", reason: "清单或体积未知" },
  { name: "net-batch-dead", when: (F) => F.rawAvailableNodes === 0 && (F.isUltraLarge || (Number.isFinite(F.sizeBytes) && F.sizeBytes >= Ultra_Threshold_Bytes)), pick: () => "clone", reason: "批次镜像全部不通" },
  { name: "ultra", when: (F) => F.isUltraLarge || (Number.isFinite(F.sizeBytes) && F.sizeBytes >= Ultra_Threshold_Bytes), pick: () => "batch", reason: "超大型仓库" },
  { name: "default", when: () => true, pick: () => "clone", reason: "默认克隆" }
];

export function Extract_Net_Facts(rows) {
  const alive = (Array.isArray(rows) ? rows : []).filter((R) => R?.rawOk);
  return { rawAvailableNodes: alive.length, rawFastestBps: alive.reduce((M, R) => Math.max(M, Number.isFinite(R.rawBps) ? R.rawBps : 0), 0) };
}

export function Resolve_Concurrency(facts = {}) {
  const nodes = Number.isFinite(facts.rawAvailableNodes) ? facts.rawAvailableNodes : null;
  if (nodes === 0) return null;
  const bps = Number.isFinite(facts.rawFastestBps) ? facts.rawFastestBps : null;
  const base = bps === null ? 3 : bps >= Fast_Raw_Bps ? 4 : bps >= Mid_Raw_Bps ? 3 : bps >= Slow_Raw_Bps ? 2 : 1;
  const capped = nodes !== null ? Math.min(base, nodes) : base;
  return Math.max(1, Math.min(capped, Batch_Concurrency_Cap));
}

export function Resolve_Transport(facts = {}) {
  const F = { ...facts, userPick: Validate_Pick(facts.userPick), repoPick: Validate_Pick(facts.repoPick) };
  for (const Rule of Transport_Rule_Table) {
    if (!Rule.when(F)) continue;
    return Attach_Execution_Bound(Attach_Depth(Attach_Concurrency({ transport: Rule.pick(F), rule: Rule.name, reason: Rule.reason }, F), F), F);
  }
  return Attach_Execution_Bound(Attach_Depth(Attach_Concurrency({ transport: "clone", rule: "none", reason: "没有匹配到规则" }, F), F), F);
}

export default { Ultra_Threshold_Bytes, Disk_Floor_Bytes, Extract_Net_Facts, Resolve_Concurrency, Resolve_Execution_Bound, Transport_Rule_Table, Resolve_Transport };