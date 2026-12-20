import fsSync from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { Resolve_Hades } from "./Hades.js";

const Kernel_Unlimited_Sentinel = 0x7ffffffffffff000;
const Default_Tick_Ms = 5000;
const Default_Bad_Threshold = 3;
const Default_Good_Threshold = 2;
const Default_Min_Free_Bytes = 256 * 1024 * 1024;
const Default_Disk_Floor_Bytes = 512 * 1024 * 1024;
const Default_Eld_P99_Warn_Ms = 250;
const Default_Elu_Warn = 0.85;
const Channel_Names = new Set(["network_git", "network_media", "network_web", "browser_render", "browser_fetch", "media_transcode", "disk_io", "llm_agent", "periodic_bg"]);
const Gradient_Excluded_Channels = new Set(["disk_io", "media_transcode", "periodic_bg"]);
const Gradient_Floor = 0.5;
const Gradient_Ceiling = 1;
const Gradient_Bad_Threshold = 0.72;
const Gradient_Stale_Ms = 30000;
const Bad_Decay_Ratio = 0.75;
const Good_Grow_Ratio = 0.25;

const Read_Text_Safe = (filePath) => {
  try {
    return fsSync.readFileSync(filePath, "utf8").trim();
  } catch {
    return "";
  }
};

const Parse_Stat_Field = (text, key) => {
  if (!text) return 0;
  const match = text.match(new RegExp(`^${key}\\s+(\\d+)`, "m"));
  return match ? Number(match[1]) || 0 : 0;
};

const Parse_Psi_Line = (text, kind = "some") => {
  if (!text) return 0;
  const match = text.match(new RegExp(`^${kind}\\s+avg10=([0-9.]+)`, "m"));
  return match ? Number(match[1]) || 0 : 0;
};

const Detect_Self_Cgroup_Path = (procCgroupPath = "/proc/self/cgroup") => {
  const raw = Read_Text_Safe(procCgroupPath);
  if (!raw) return "";
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(":");
    if (parts.length >= 3 && parts[0] === "0") return parts.slice(2).join(":");
  }
  for (const line of raw.split("\n")) {
    const parts = line.trim().split(":");
    if (parts.length >= 3 && parts[1].includes("memory")) return parts.slice(2).join(":");
  }
  return "";
};

const Build_Slice_Chain = (probeRoot, relPath = "") => {
  const rootResolved = path.resolve(probeRoot);
  const cleanRel = String(relPath || "").replace(/^\/+/, "");
  const targetDir = cleanRel ? path.resolve(rootResolved, cleanRel) : rootResolved;
  if (!targetDir.startsWith(rootResolved)) return [rootResolved];
  const chain = [];
  let cursor = targetDir;
  for (;;) {
    chain.push(cursor);
    if (cursor === rootResolved) break;
    const parent = path.dirname(cursor);
    if (!parent || parent === cursor || !parent.startsWith(rootResolved)) break;
    cursor = parent;
  }
  return chain;
};

export function Probe_Cgroup_Memory(options = {}) {
  const root = options.root ?? "/sys/fs/cgroup";
  const relPath = options.cgroupPath ?? Detect_Self_Cgroup_Path(options.procCgroupPath);
  let limitBytes = null;
  let freeBytes = null;
  let workingSetBytes = null;
  let inactiveFileBytes = 0;
  let memPsiSome = 0;
  let memPsiFull = 0;
  let cpuPsiSome = 0;
  let ioPsiSome = 0;
  let version = null;

  const v2Chain = Build_Slice_Chain(root, relPath);
  for (const dir of v2Chain) {
    const maxRaw = Read_Text_Safe(path.join(dir, "memory.max"));
    const curRaw = Read_Text_Safe(path.join(dir, "memory.current"));
    if (maxRaw && curRaw) {
      version = "v2";
      const statRaw = Read_Text_Safe(path.join(dir, "memory.stat"));
      const inactive = Parse_Stat_Field(statRaw, "inactive_file");
      const current = Number(curRaw) || 0;
      const working = Math.max(0, current - inactive);
      workingSetBytes = workingSetBytes === null ? working : Math.max(workingSetBytes, working);
      inactiveFileBytes = Math.max(inactiveFileBytes, inactive);
      const highRaw = Read_Text_Safe(path.join(dir, "memory.high"));
      const maxNum = maxRaw === "max" ? Infinity : Number(maxRaw);
      const highNum = highRaw === "max" || !highRaw ? Infinity : Number(highRaw);
      const effectiveCap = Math.min(Number.isFinite(maxNum) ? maxNum : Infinity, Number.isFinite(highNum) ? highNum : Infinity);
      if (Number.isFinite(effectiveCap) && effectiveCap > 0) {
        limitBytes = limitBytes === null ? effectiveCap : Math.min(limitBytes, effectiveCap);
        const avail = Math.max(0, effectiveCap - working);
        freeBytes = freeBytes === null ? avail : Math.min(freeBytes, avail);
      }
      memPsiSome = Math.max(memPsiSome, Parse_Psi_Line(Read_Text_Safe(path.join(dir, "memory.pressure")), "some"));
      memPsiFull = Math.max(memPsiFull, Parse_Psi_Line(Read_Text_Safe(path.join(dir, "memory.pressure")), "full"));
      cpuPsiSome = Math.max(cpuPsiSome, Parse_Psi_Line(Read_Text_Safe(path.join(dir, "cpu.pressure")), "some"));
      ioPsiSome = Math.max(ioPsiSome, Parse_Psi_Line(Read_Text_Safe(path.join(dir, "io.pressure")), "some"));
    }
  }

  if (version === null) {
    const v1Base = fsSync.existsSync(path.join(root, "memory")) ? path.join(root, "memory") : root;
    const v1Chain = Build_Slice_Chain(v1Base, relPath);
    for (const dir of v1Chain) {
      const limRaw = Read_Text_Safe(path.join(dir, "memory.limit_in_bytes"));
      const useRaw = Read_Text_Safe(path.join(dir, "memory.usage_in_bytes"));
      if (limRaw && useRaw) {
        version = "v1";
        const statRaw = Read_Text_Safe(path.join(dir, "memory.stat"));
        const inactive = Parse_Stat_Field(statRaw, "total_inactive_file") || Parse_Stat_Field(statRaw, "inactive_file");
        const usage = Number(useRaw) || 0;
        const working = Math.max(0, usage - inactive);
        workingSetBytes = workingSetBytes === null ? working : Math.max(workingSetBytes, working);
        inactiveFileBytes = Math.max(inactiveFileBytes, inactive);
        const limNum = Number(limRaw);
        if (Number.isFinite(limNum) && limNum > 0 && limNum < Kernel_Unlimited_Sentinel) {
          limitBytes = limitBytes === null ? limNum : Math.min(limitBytes, limNum);
          const avail = Math.max(0, limNum - working);
          freeBytes = freeBytes === null ? avail : Math.min(freeBytes, avail);
        }
      }
    }
  }

  return {
    version,
    limitBytes,
    freeBytes,
    workingSetBytes,
    inactiveFileBytes,
    memPsiSome,
    memPsiFull,
    cpuPsiSome,
    ioPsiSome
  };
}

export function Parse_Retry_After(headerVal, nowMs = Date.now()) {
  if (headerVal === null || headerVal === undefined) return null;
  const text = String(headerVal).trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) {
    return Math.max(0, Number(text) * 1000);
  }
  const parsed = Date.parse(text);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, parsed - Number(nowMs || Date.now()));
}

export function CerberusAdaptive(ctx = {}) {
  const {
    platform = process.platform,
    cgroupRoot = "/sys/fs/cgroup",
    diskPath = process.cwd(),
    minFreeBytes = Default_Min_Free_Bytes,
    diskFloorBytes = Default_Disk_Floor_Bytes,
    tickMs = Default_Tick_Ms,
    minCap = 1,
    maxCap = 32,
    initialCap = 8,
    statfsFn = (target) => fsPromises.statfs(target, { bigint: true }),
    nowFn = Date.now,
    monoFn = () => performance.now()
  } = ctx;

  const Hades = Resolve_Hades(ctx);

  const capFloor = Math.max(1, Math.round(Number(minCap) || 1));
  const capCeiling = Math.max(capFloor, Math.round(Number(maxCap) || 32));
  const state = {
    currentCap: Math.max(capFloor, Math.min(capCeiling, Math.round(Number(initialCap) || 8))),
    badStreak: 0,
    goodStreak: 0,
    shortExecMs: 0,
    longExecMs: 0,
    shortSojournMs: 0,
    gradient: 1,
    retryAfterUntil: 0,
    lastElu: performance.eventLoopUtilization(),
    lastSample: null,
    timer: null,
    eld: null,
    channels: new Map(),
    subscribers: new Set()
  };

  try {
    state.eld = monitorEventLoopDelay({ resolution: 20 });
    state.eld.enable();
  } catch {
    state.eld = null;
  }

  const Channel_Of = (name) => (Channel_Names.has(name) ? name : "other");

  const Compute_Gradient = (entry) => {
    const baseRatio = entry.longExecMs / Math.max(1, entry.shortExecMs);
    const queueInflation = entry.shortSojournMs > entry.shortExecMs * 3 ? Math.max(Gradient_Floor, entry.shortExecMs / entry.shortSojournMs) : 1;
    return Math.min(Gradient_Ceiling, Math.max(Gradient_Floor, baseRatio * queueInflation));
  };

  const Compute_State_Gradient = (nowMs = Number(nowFn()) || Date.now()) => {
    let floor = Gradient_Ceiling;
    let fresh = 0;
    for (const [name, entry] of state.channels) {
      if (Gradient_Excluded_Channels.has(name)) continue;
      if (!entry.updatedAt || nowMs - entry.updatedAt > Gradient_Stale_Ms) continue;
      floor = Math.min(floor, entry.gradient);
      fresh += 1;
    }
    return fresh > 0 ? floor : Gradient_Ceiling;
  };

  const Accumulate = (entry, execMs, sojournMs) => {
    if (entry.shortExecMs === 0) {
      entry.shortExecMs = execMs;
      entry.longExecMs = execMs;
      entry.shortSojournMs = sojournMs;
      return;
    }
    entry.shortExecMs = entry.shortExecMs * 0.75 + execMs * 0.25;
    entry.longExecMs = entry.longExecMs * 0.95 + execMs * 0.05;
    entry.shortSojournMs = entry.shortSojournMs * 0.75 + sojournMs * 0.25;
  };

  const Channel_Entry = (name) => {
    let entry = state.channels.get(name);
    if (!entry) {
      entry = { name, shortExecMs: 0, longExecMs: 0, shortSojournMs: 0, gradient: 1, samples: 0, updatedAt: 0, outcomes: { succeeded: 0, failed: 0, cancelled: 0 } };
      state.channels.set(name, entry);
    }
    return entry;
  };

  const Snapshot_Channels = () => {
    const channels = {};
    for (const [name, entry] of state.channels) {
      channels[name] = {
        shortExecMs: Number(entry.shortExecMs.toFixed(3)),
        longExecMs: Number(entry.longExecMs.toFixed(3)),
        sojournMs: Number(entry.shortSojournMs.toFixed(3)),
        gradient: Number(entry.gradient.toFixed(4)),
        samples: entry.samples,
        outcomes: { ...entry.outcomes }
      };
    }
    return channels;
  };

  const Record_Latency = (metric = {}) => {
    const channel = Channel_Of(metric?.channel);
    const execMs = Math.max(0.1, Number(metric.execMs) || 0.1);
    const sojournMs = Math.max(execMs, Number(metric.sojournMs ?? execMs) || execMs);
    const entry = Channel_Entry(channel);
    Accumulate(entry, execMs, sojournMs);
    entry.gradient = Compute_Gradient(entry);
    entry.samples += 1;
    entry.updatedAt = Number(nowFn()) || Date.now();
    const outcome = metric.outcome === "failed" ? "failed" : metric.outcome === "cancelled" ? "cancelled" : "succeeded";
    entry.outcomes[outcome] += 1;
    if (!Gradient_Excluded_Channels.has(channel)) {
      Accumulate(state, execMs, sojournMs);
      state.gradient = Compute_State_Gradient(entry.updatedAt);
    }
    return state.gradient;
  };

  const Note_HTTP_Response = (statusCode = 200, retryAfterHeader = null) => {
    const now = Number(nowFn()) || Date.now();
    const delayMs = Parse_Retry_After(retryAfterHeader, now);
    if ((Number(statusCode) === 429 || Number(statusCode) === 503) && delayMs !== null) {
      state.retryAfterUntil = Math.max(state.retryAfterUntil, now + Math.min(delayMs, 300000));
    } else if (Number(statusCode) === 429) {
      state.retryAfterUntil = Math.max(state.retryAfterUntil, now + 15000);
    }
    return state.retryAfterUntil;
  };

  const Probe_Disk = async () => {
    try {
      const stats = await statfsFn(diskPath);
      const bavail = typeof stats.bavail === "bigint" ? stats.bavail : BigInt(stats.bavail ?? 0);
      const bsize = typeof stats.bsize === "bigint" ? stats.bsize : BigInt(stats.bsize ?? 0);
      return Number(bavail * bsize);
    } catch {
      return null;
    }
  };

  const Probe_Signals = async (overrides = {}) => {
    const now = Number(overrides.nowMs ?? nowFn()) || Date.now();
    const cg = overrides.cgroup ?? (platform === "linux" ? Probe_Cgroup_Memory({ root: cgroupRoot }) : Probe_Cgroup_Memory({ root: cgroupRoot, cgroupPath: "" }));
    const osFree = Number.isFinite(Number(overrides.osFreeBytes)) ? Number(overrides.osFreeBytes) : os.freemem();
    const constrained = Number(overrides.constrainedBytes ?? (typeof process.constrainedMemory === "function" ? process.constrainedMemory() : 0)) || 0;
    const availableMem = Number(overrides.availableBytes ?? (typeof process.availableMemory === "function" ? process.availableMemory() : 0)) || 0;

    let memCandidates = [osFree];
    if (cg.freeBytes !== null) memCandidates.push(cg.freeBytes);
    if (availableMem > 0) memCandidates.push(availableMem);
    if (constrained > 0 && cg.workingSetBytes !== null) {
      memCandidates.push(Math.max(0, constrained - cg.workingSetBytes));
    }
    const freeMemBytes = Math.min(...memCandidates.filter((v) => Number.isFinite(v) && v >= 0));

    let eluUtil = Number.isFinite(Number(overrides.eluUtil)) ? Number(overrides.eluUtil) : null;
    if (eluUtil === null) {
      const currentElu = performance.eventLoopUtilization(state.lastElu);
      state.lastElu = performance.eventLoopUtilization();
      eluUtil = Number(currentElu?.utilization) || 0;
    }

    let eldP99Ms = Number.isFinite(Number(overrides.eldP99Ms)) ? Number(overrides.eldP99Ms) : null;
    if (eldP99Ms === null && state.eld) {
      eldP99Ms = Number((Number(state.eld.percentile(99)) / 1e6).toFixed(2)) || 0;
      state.eld.reset();
    } else if (eldP99Ms === null) {
      eldP99Ms = 0;
    }

    const loadAvg1m = platform === "win32" ? null : Number(os.loadavg()?.[0] ?? 0);
    const diskFreeBytes = overrides.diskFreeBytes !== undefined ? overrides.diskFreeBytes : await Probe_Disk();
    const retryAfterActive = state.retryAfterUntil > now || overrides.retryAfterActive === true;

    const effectiveGradient = overrides.gradient === undefined ? Compute_State_Gradient(now) : Number(overrides.gradient);
    if (overrides.gradient === undefined) state.gradient = effectiveGradient;

    return {
      at: now,
      monoAt: Number(monoFn()) || 0,
      platform,
      cgroup: cg,
      freeMemBytes,
      eluUtil,
      eldP99Ms,
      loadAvg1m,
      diskFreeBytes,
      gradient: effectiveGradient,
      retryAfterActive,
      memPressureHigh: freeMemBytes < minFreeBytes || cg.memPsiSome >= 10 || cg.memPsiFull >= 2,
      cpuPressureHigh: eluUtil >= Default_Elu_Warn || eldP99Ms >= Default_Eld_P99_Warn_Ms || cg.cpuPsiSome >= 20,
      diskLow: diskFreeBytes !== null && diskFreeBytes < diskFloorBytes
    };
  };

  const Evaluate_Step = (signals) => {
    const isBad =
      signals.memPressureHigh ||
      signals.cpuPressureHigh ||
      signals.diskLow ||
      signals.retryAfterActive ||
      signals.forcedBad === true;

    const prevCap = state.currentCap;
    if (isBad) {
      state.badStreak += 1;
      state.goodStreak = 0;
      if (state.badStreak >= Default_Bad_Threshold) {
        state.currentCap = Math.max(capFloor, Math.floor(state.currentCap * Bad_Decay_Ratio));
      }
    } else {
      state.goodStreak += 1;
      state.badStreak = 0;
      if (state.goodStreak >= Default_Good_Threshold) {
        state.currentCap = Math.min(capCeiling, state.currentCap + Math.max(1, Math.floor(state.currentCap * Good_Grow_Ratio)));
      }
    }

    const directive = {
      isBad,
      pressure: state.badStreak >= Default_Bad_Threshold,
      prevCap,
      currentCap: state.currentCap,
      changed: state.currentCap !== prevCap,
      badStreak: state.badStreak,
      goodStreak: state.goodStreak,
      channels: Snapshot_Channels(),
      signals
    };
    if (directive.changed) {
      Hades.W(`调度并发上限调整: (${prevCap} → ${state.currentCap}, 判定 ${isBad ? "压力" : "正常"}, 梯度 ${state.gradient.toFixed(3)}, 连续压力 ${state.badStreak}, 事件循环延迟 p99 ${signals.eldP99Ms}ms, 事件循环利用率 ${signals.eluUtil})`);
    }
    state.lastSample = directive;
    for (const listener of state.subscribers) {
      try {
        listener(directive);
      } catch {}
    }
    return directive;
  };

  const Tick = async (overrides = {}) => {
    const signals = await Probe_Signals(overrides);
    if (overrides.forcedBad !== undefined) signals.forcedBad = overrides.forcedBad;
    return Evaluate_Step(signals);
  };

  const Subscribe = (fn) => {
    if (typeof fn !== "function") return () => {};
    state.subscribers.add(fn);
    return () => state.subscribers.delete(fn);
  };

  const Start = () => {
    if (state.timer) return true;
    state.timer = setInterval(() => {
      void Tick().catch(() => {});
    }, Math.max(500, Number(tickMs) || Default_Tick_Ms));
    state.timer.unref?.();
    return true;
  };

  const Stop = () => {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    if (state.eld) {
      try {
        state.eld.disable();
      } catch {}
      state.eld = null;
    }
    state.subscribers.clear();
    return true;
  };

  const Snapshot = () => ({
    currentCap: state.currentCap,
    badStreak: state.badStreak,
    goodStreak: state.goodStreak,
    gradient: Compute_State_Gradient(),
    shortExecMs: state.shortExecMs,
    longExecMs: state.longExecMs,
    retryAfterUntil: state.retryAfterUntil,
    channels: Snapshot_Channels(),
    lastSample: state.lastSample
  });

  return {
    Start,
    Stop,
    Tick,
    Probe_Signals,
    Evaluate_Step,
    Record_Latency,
    Note_HTTP_Response,
    Subscribe,
    Snapshot
  };
}

export default { CerberusAdaptive, Probe_Cgroup_Memory, Parse_Retry_After };
