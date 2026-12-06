export function QuantumFlux(options = {}) {
  const { random = Math.random, setTimer = setTimeout, clearTimer = clearTimeout, now = Date.now, salt = null } = options ?? {};
  const Slot_Salt = String(salt ?? Math.random());
  const Key_Map = new Map();
  const Pending_Set = new Set();
  const Running_Set = new Set();
  const state = { terminated: false };

  function Normalize_Delay(value, fallback) {
    try {
      const numeric = Number(value);
      return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : fallback;
    } catch {
      return fallback;
    }
  }

  function Normalize_Key(key) {
    return key === undefined || key === null || key === "" ? null : key;
  }

  function Hash_Ratio(key) {
    const text = Slot_Salt + "\u0000" + String(key);
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
    return (hash >>> 0) / 4294967296;
  }

  function Detach_Signal(record) {
    if (record.signal && record.abortListener) {
      record.signal.removeEventListener("abort", record.abortListener);
      record.abortListener = null;
    }
  }

  function Abort_Record(record, reason) {
    Detach_Signal(record);
    if (!record.controller.signal.aborted) record.controller.abort(reason);
  }

  function Cancel_Record(record, reason) {
    if (record.phase !== "pending") return false;
    if (record.timer !== null) clearTimer(record.timer);
    record.timer = null;
    record.phase = "settled";
    Pending_Set.delete(record);
    if (record.key !== null && Key_Map.get(record.key) === record) Key_Map.delete(record.key);
    Abort_Record(record, reason);
    record.resolve(false);
    return true;
  }

  async function Execute_Record(record) {
    if (record.phase !== "pending") return;
    record.timer = null;
    record.phase = "running";
    Pending_Set.delete(record);
    Running_Set.add(record);
    try {
      const result = await record.taskFn({ signal: record.controller.signal });
      record.resolve(result);
    } catch (error) {
      record.reject(error);
    } finally {
      record.phase = "settled";
      Running_Set.delete(record);
      if (record.key !== null && Key_Map.get(record.key) === record) Key_Map.delete(record.key);
      Detach_Signal(record);
    }
  }

  function Schedule(taskFn, options = {}) {
    const { key = null, minMs = 0, maxMs = 3600000, signal = null, jitterMode = "slot" } = options ?? {};
    if (state.terminated) return Promise.resolve(false);
    const taskKey = Normalize_Key(key);
    const existing = taskKey === null ? null : Key_Map.get(taskKey);
    if (existing) return existing.promise;
    if (signal?.aborted) return Promise.resolve(false);
    let minDelay = Normalize_Delay(minMs, 0);
    let maxDelay = Normalize_Delay(maxMs, 3600000);
    if (minDelay > maxDelay) [minDelay, maxDelay] = [maxDelay, minDelay];
    const ratio = taskKey !== null && jitterMode !== "full" ? Hash_Ratio(taskKey) : random();
    const delay = minDelay + Math.floor(ratio * (maxDelay - minDelay + 1));
    const record = {
      key: taskKey,
      taskFn,
      signal,
      controller: new AbortController(),
      phase: "pending",
      timer: null,
      promise: null,
      resolve: null,
      reject: null,
      abortListener: null,
      createdAt: now()
    };
    record.promise = new Promise((resolve, reject) => {
      record.resolve = resolve;
      record.reject = reject;
    });
    record.promise.catch(() => {});
    Pending_Set.add(record);
    if (taskKey !== null) Key_Map.set(taskKey, record);
    try {
      record.timer = setTimer(() => Execute_Record(record).catch(() => {}), delay);
      record.timer?.unref?.();
    } catch (error) {
      record.phase = "settled";
      Pending_Set.delete(record);
      if (taskKey !== null && Key_Map.get(taskKey) === record) Key_Map.delete(taskKey);
      record.reject(error);
      return record.promise;
    }
    if (signal && (record.phase === "pending" || record.phase === "running")) {
      record.abortListener = () => {
        if (record.phase === "pending") Cancel_Record(record, signal.reason);
        else if (record.phase === "running") Abort_Record(record, signal.reason);
      };
      signal.addEventListener("abort", record.abortListener, { once: true });
      if (signal.aborted) record.abortListener();
    }
    return record.promise;
  }

  function Backoff(taskFn, options = {}) {
    const { attempt = 0, baseMs = 1000, capMs = 60000, maxMs = capMs } = options ?? {};
    const retryAttempt = Math.min(30, Normalize_Delay(attempt, 0));
    const baseDelay = Normalize_Delay(baseMs, 1000);
    const capDelay = Normalize_Delay(capMs, 60000);
    const retryCap = Math.min(capDelay, Normalize_Delay(maxMs, capDelay));
    const ceiling = Math.min(retryCap, baseDelay * 2 ** retryAttempt);
    return Schedule(taskFn, { ...(options ?? {}), minMs: 0, maxMs: ceiling, jitterMode: "full" });
  }

  function Wrap(taskFn, options = {}) {
    return (...args) => Schedule(() => taskFn(...args), options);
  }

  function Cancel(key) {
    const taskKey = Normalize_Key(key);
    if (taskKey === null) return false;
    const record = Key_Map.get(taskKey);
    if (!record) return false;
    if (record.phase === "pending") return Cancel_Record(record);
    if (record.phase === "running") {
      Abort_Record(record);
      return true;
    }
    return false;
  }

  async function Terminate() {
    state.terminated = true;
    for (const record of [...Pending_Set]) Cancel_Record(record);
    const running = [...Running_Set];
    for (const record of running) Abort_Record(record);
    await Promise.allSettled(running.map((record) => record.promise));
    return true;
  }

  function Snapshot() {
    return { pending: Pending_Set.size, running: Running_Set.size, keys: [...Key_Map.keys()] };
  }

  const QuantumFluxSource = { Schedule, Backoff, Wrap, Cancel, Terminate, Snapshot };
  return QuantumFluxSource;
}
