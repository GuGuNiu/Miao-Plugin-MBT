import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";

const Priority_Map = Object.freeze({ P0: 0, P1: 1, P2: 2, P3: 3, P4: 4 });
const Channel_Spec_Map = Object.freeze({
  network_git: { cap: 4, weight: 2 },
  network_media: { cap: 3, weight: 2 },
  network_web: { cap: 6, weight: 3 },
  browser_render: { cap: 2, weight: 2 },
  browser_fetch: { cap: 2, weight: 2 },
  media_transcode: { cap: 1, weight: 1 },
  disk_io: { cap: 4, weight: 2 },
  llm_agent: { cap: 2, weight: 1 },
  periodic_bg: { cap: 2, weight: 1 }
});
const Channel_Order = Object.keys(Channel_Spec_Map);
const Default_Global_Cap = 16;
const Default_Aging_Step_Ms = 15000;

const Create_Abort_Error = (message, code = "ABORT_ERR") => {
  const err = new Error(message);
  err.name = "AbortError";
  err.code = code;
  return err;
};

const Normalize_Abort_Reason = (reason, fallback = "任务已中止") => {
  if (reason instanceof Error) return reason;
  if (reason && typeof reason === "object" && typeof reason.message === "string") {
    const err = new Error(reason.message);
    err.name = typeof reason.name === "string" && reason.name ? reason.name : "AbortError";
    if (reason.code !== undefined) err.code = reason.code;
    return err;
  }
  if (typeof reason === "string" && reason.trim()) {
    return Create_Abort_Error(reason.trim());
  }
  return Create_Abort_Error(fallback);
};

export function CerberusScheduler(ctx = {}) {
  const {
    CerberusStore = null,
    CerberusAdaptive = null,
    globalCap = Default_Global_Cap,
    agingStepMs = Default_Aging_Step_Ms,
    generationFn = () => 0,
    channelCapFn = null,
    monoFn = () => performance.now(),
    nowFn = Date.now
  } = ctx;

  const channels = new Map();
  for (const name of Channel_Order) {
    const spec = Channel_Spec_Map[name];
    channels.set(name, {
      name,
      cap: spec.cap,
      weight: spec.weight,
      deficitCounter: 0,
      active: 0,
      queue: []
    });
  }

  let capGlobal = Math.max(1, Math.round(Number(globalCap) || Default_Global_Cap));
  let activeGlobal = 0;
  let seqCounter = 0;
  let rrCursor = 0;
  let safepointMode = "running";
  const runningMap = new Map();
  const activeOrderingKeys = new Set();
  const waitingUserMap = new Map();
  const executorMap = new Map();
  const Task_Context = new AsyncLocalStorage();
  const lastAbortState = { value: null };

  const Record_Abort = (item, state, reason) => {
    const normalized = Normalize_Abort_Reason(reason, "任务已取消");
    lastAbortState.value = {
      taskId: item.taskId,
      kind: item.kind,
      channel: item.channel,
      state,
      reason: String(normalized.message ?? normalized),
      at: Number(nowFn()) || Date.now()
    };
  };

  const Race_Abort = (promise, signal) => {
    if (!signal) return Promise.resolve(promise);
    if (signal.aborted) return Promise.reject(Normalize_Abort_Reason(signal.reason, "任务已中止"));
    return new Promise((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        reject(Normalize_Abort_Reason(signal.reason, "任务已中止"));
      };
      signal.addEventListener("abort", onAbort, { once: true });
      Promise.resolve(promise).then(
        (value) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener("abort", onAbort);
          resolve(value);
        },
        (error) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener("abort", onAbort);
          reject(error);
        }
      );
    });
  };

  const Bind_External_Signal = (item) => {
    if (!item.externalSignal) return;
    if (item.externalSignal.aborted) {
      const reason = Normalize_Abort_Reason(item.externalSignal.reason, "任务开始前已取消");
      item.controller.abort(reason);
      Record_Abort(item, "pending", reason);
      return;
    }
    const onAbort = () => {
      const reason = Normalize_Abort_Reason(item.externalSignal.reason, "任务收到外部取消");
      const ch = channels.get(item.channel);
      const isQueued = Boolean(ch && ch.queue.includes(item));
      item.controller.abort(reason);
      Record_Abort(item, isQueued ? "queued" : "running", reason);
      Remove_Queued_Item(item, reason);
    };
    item.onExternalAbort = onAbort;
    item.externalSignal.addEventListener("abort", onAbort, { once: true });
  };

  const Unbind_External_Signal = (item) => {
    if (item.externalSignal && item.onExternalAbort) {
      item.externalSignal.removeEventListener("abort", item.onExternalAbort);
      item.onExternalAbort = null;
    }
  };

  const Remove_Queued_Item = (item, err) => {
    const ch = channels.get(item.channel);
    if (!ch) return false;
    const idx = ch.queue.indexOf(item);
    if (idx < 0) return false;
    ch.queue.splice(idx, 1);
    if (ch.queue.length === 0) ch.deficitCounter = 0;
    Unbind_External_Signal(item);
    if (item.durable && CerberusStore && item.fencingToken) {
      CerberusStore.Settle_Task(item.taskId, item.fencingToken, "cancelled", { error: err?.message ?? "cancelled" });
    }
    item.reject(err);
    return true;
  };

  const Effective_Priority = (item, monoNow) => {
    if (item.basePriority <= 1) return item.basePriority;
    const stepMs = Math.max(100, Number(agingStepMs) || Default_Aging_Step_Ms);
    const elapsed = Math.max(0, monoNow - item.enqueuedMono);
    const boost = Math.floor(elapsed / stepMs);
    return Math.max(1, item.basePriority - boost);
  };

  const Pick_Runnable_Index = (ch, monoNow) => {
    let bestIdx = -1;
    let bestPrio = 99;
    let bestSeq = Infinity;
    for (let i = 0; i < ch.queue.length; i += 1) {
      const item = ch.queue[i];
      if (item.orderingKey && activeOrderingKeys.has(item.orderingKey)) continue;
      if (safepointMode !== "running" && !item.allowDuringSafepoint) continue;
      const prio = Effective_Priority(item, monoNow);
      if (prio < bestPrio || (prio === bestPrio && item.seq < bestSeq)) {
        bestPrio = prio;
        bestSeq = item.seq;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const Release_Slot = (item, execStartMono, outcome, err = null) => {
    const ch = channels.get(item.channel);
    runningMap.delete(item.taskId);
    if (item.holdingSlot) {
      item.holdingSlot = false;
      activeGlobal = Math.max(0, activeGlobal - 1);
      if (ch) ch.active = Math.max(0, ch.active - 1);
      if (item.orderingKey) activeOrderingKeys.delete(item.orderingKey);
    }
    Unbind_External_Signal(item);
    const monoNow = Number(monoFn()) || 0;
    const execMs = Math.max(0.1, monoNow - execStartMono);
    const sojournMs = Math.max(execMs, monoNow - item.enqueuedMono);
    CerberusAdaptive?.Record_Latency?.({ channel: item.channel, execMs, sojournMs, outcome });
    if (item.durable && CerberusStore && item.fencingToken) {
      CerberusStore.Settle_Task(item.taskId, item.fencingToken, outcome, {
        error: err ? String(err?.message ?? err) : "",
        metrics: { execMs, sojournMs, channel: item.channel }
      });
    }
    queueMicrotask(Dispatch_Next);
  };

  const Launch_Item = (ch, item) => {
    const monoNow = Number(monoFn()) || 0;
    if (item.durable && CerberusStore) {
      const claim = CerberusStore.Claim_Dispatch(item.taskId, { leaseMs: item.leaseMs });
      if (!claim.ok) {
        Unbind_External_Signal(item);
        item.reject(new Error(`任务认领没成功: ${claim.reason}`));
        return;
      }
      item.fencingToken = claim.fencingToken;
    }
    item.holdingSlot = true;
    item.generation = Number(generationFn?.() ?? item.generation ?? 0);
    ch.active += 1;
    activeGlobal += 1;
    if (item.orderingKey) activeOrderingKeys.add(item.orderingKey);

    const execStartMono = monoNow;
    const taskCtx = {
      taskId: item.taskId,
      channel: item.channel,
      priority: item.basePriority,
      fencingToken: item.fencingToken,
      signal: item.controller.signal,
      heartbeat: (leaseMs) => (item.durable && CerberusStore ? CerberusStore.Heartbeat(item.taskId, item.fencingToken, leaseMs) : { ok: true })
    };

    const runPromise = Race_Abort(
      Promise.resolve().then(() => {
        if (item.controller.signal.aborted) {
          throw Normalize_Abort_Reason(item.controller.signal.reason, "任务执行前已中止");
        }
        return Task_Context.run(item, () => item.taskFn(taskCtx));
      }),
      item.controller.signal
    );
    let finished = false;
    const finish = (ok, payload) => {
      if (finished) return;
      finished = true;
      if (waitingUserMap.has(item.taskId)) waitingUserMap.delete(item.taskId);
      if (ok) {
        Release_Slot(item, execStartMono, "succeeded");
        item.resolve(payload);
        return;
      }
      const err = payload;
      const outcome = item.controller.signal.aborted || err?.name === "AbortError" ? "cancelled" : "failed";
      Release_Slot(item, execStartMono, outcome, err);
      item.reject(err);
    };
    const settledPromise = runPromise.then(
      (res) => {
        finish(true, res);
        return res;
      },
      (err) => {
        finish(false, err);
        throw err;
      }
    );
    settledPromise.catch(() => {});
    runningMap.set(item.taskId, { item, promise: settledPromise, startedMono: execStartMono });
  };

  const Dispatch_Next = () => {
    const monoNow = Number(monoFn()) || 0;
    let progressed = true;
    while (progressed && activeGlobal < capGlobal) {
      progressed = false;
      for (let step = 0; step < Channel_Order.length; step += 1) {
        if (activeGlobal >= capGlobal) break;
        const idx = (rrCursor + step) % Channel_Order.length;
        const ch = channels.get(Channel_Order[idx]);
        if (!ch || ch.queue.length === 0) {
          if (ch) ch.deficitCounter = 0;
          continue;
        }
        if (ch.active >= ch.cap) continue;
        const pickIdx = Pick_Runnable_Index(ch, monoNow);
        if (pickIdx < 0) continue;
        ch.deficitCounter += ch.weight;
        while (activeGlobal < capGlobal && ch.active < ch.cap && ch.deficitCounter >= 1 && ch.queue.length > 0) {
          const nextIdx = Pick_Runnable_Index(ch, monoNow);
          if (nextIdx < 0) break;
          const [picked] = ch.queue.splice(nextIdx, 1);
          ch.deficitCounter -= 1;
          progressed = true;
          Launch_Item(ch, picked);
          if (ch.queue.length === 0) {
            ch.deficitCounter = 0;
            break;
          }
        }
        if (ch.queue.length === 0) ch.deficitCounter = 0;
        if (progressed) {
          rrCursor = (idx + 1) % Channel_Order.length;
          break;
        }
      }
    }
  };

  const Enqueue = (spec = {}, taskFn = null) => {
    const channel = String(spec.channel ?? "").trim();
    const ch = channels.get(channel);
    if (!ch) {
      return { ok: false, reason: `unknown_channel:${channel}`, promise: Promise.reject(new Error(`没有这个任务通道: ${channel}`)) };
    }
    const basePriority = typeof spec.priority === "string" ? (Priority_Map[spec.priority.toUpperCase()] ?? 2) : Math.max(0, Math.min(4, Math.round(Number(spec.priority ?? 2))));
    const allowDuringSafepoint = Boolean(spec.allowDuringSafepoint && basePriority === 0);
    if (safepointMode !== "running" && !allowDuringSafepoint) {
      const err = Create_Abort_Error("调度器正在进入安全点暂停入队", "E_Safepoint_Paused");
      return { ok: false, reason: "safepoint_paused", promise: Promise.reject(err) };
    }
    const fn = typeof taskFn === "function" ? taskFn : executorMap.get(String(spec.kind ?? ""));
    if (typeof fn !== "function") {
      return { ok: false, reason: "missing_executor", promise: Promise.reject(new Error(`缺少任务执行器: ${spec.kind ?? "unknown"}`)) };
    }
    const parent = Task_Context.getStore();
    if (parent && parent.channel === channel && spec.durable !== true) {
      const parentSignal = parent.controller.signal;
      const specSignal = spec.signal ?? null;
      if (parentSignal.aborted) {
        const err = parentSignal.reason || Create_Abort_Error("任务执行前已中止");
        return { ok: false, reason: "aborted", promise: Promise.reject(err) };
      }
      if (specSignal?.aborted) {
        const err = specSignal.reason || Create_Abort_Error("任务提交前已中止");
        return { ok: false, reason: "aborted", promise: Promise.reject(err) };
      }
      const nestedController = new AbortController();
      const nestedSources = specSignal && specSignal !== parentSignal ? [parentSignal, specSignal] : [parentSignal];
      const onNestedAbort = (sig) => nestedController.abort(Normalize_Abort_Reason(sig.reason, "任务已中止"));
      const nestedHandlers = [];
      for (const sig of nestedSources) {
        if (sig.aborted) {
          onNestedAbort(sig);
          break;
        }
        const handler = () => onNestedAbort(sig);
        sig.addEventListener("abort", handler, { once: true });
        nestedHandlers.push([sig, handler]);
      }
      const nestedTaskId = String(spec.taskId ?? "").trim() || parent.taskId;
      const nestedCtx = {
        taskId: nestedTaskId,
        channel,
        priority: basePriority,
        fencingToken: 0,
        signal: nestedController.signal,
        nested: true,
        heartbeat: () => ({ ok: true })
      };
      const nestedPromise = Race_Abort(
        Promise.resolve().then(() => {
          if (nestedController.signal.aborted) throw Normalize_Abort_Reason(nestedController.signal.reason, "任务执行前已中止");
          return fn(nestedCtx);
        }),
        nestedController.signal
      ).finally(() => {
        for (const [sig, handler] of nestedHandlers) sig.removeEventListener("abort", handler);
      });
      nestedPromise.catch(() => {});
      return { ok: true, taskId: nestedTaskId, channel, priority: basePriority, fencingToken: 0, nested: true, promise: nestedPromise };
    }
    const now = Number(nowFn()) || Date.now();
    const taskId = String(spec.taskId ?? "").trim() || `cbs_${now.toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
    let fencingToken = 0;
    if (spec.durable === true) {
      if (!CerberusStore || !CerberusStore.isWritable()) {
        return { ok: false, reason: "durable_store_unavailable", promise: Promise.reject(new Error("持久化调度库不可用")) };
      }
      const saved = CerberusStore.Enqueue_Durable({
        ...spec,
        taskId,
        priority: basePriority,
        durable: true,
        generation: Number(generationFn?.() ?? 0)
      });
      if (!saved.ok) {
        const msg = saved.duplicated ? "这个任务已经提交过了" : `任务排队没成功: ${saved.reason}`;
        return { ok: false, duplicated: saved.duplicated, reason: saved.reason, promise: Promise.reject(new Error(msg)) };
      }
      fencingToken = saved.fencingToken;
    }

    let resolveRef;
    let rejectRef;
    const promise = new Promise((resolve, reject) => {
      resolveRef = resolve;
      rejectRef = reject;
    });

    const item = {
      taskId,
      kind: String(spec.kind ?? channel),
      channel,
      basePriority,
      orderingKey: String(spec.orderingKey ?? "").trim(),
      durable: spec.durable === true,
      leaseMs: spec.leaseMs,
      fencingToken,
      allowDuringSafepoint,
      externalSignal: spec.signal ?? null,
      onExternalAbort: null,
      controller: new AbortController(),
      seq: ++seqCounter,
      enqueuedMono: Number(monoFn()) || 0,
      holdingSlot: false,
      generation: Number(generationFn?.() ?? 0),
      taskFn: fn,
      resolve: resolveRef,
      reject: rejectRef
    };

    Bind_External_Signal(item);
    if (item.controller.signal.aborted) {
      if (item.durable && CerberusStore && item.fencingToken) {
        CerberusStore.Settle_Task(item.taskId, item.fencingToken, "cancelled", { error: "aborted_before_enqueue" });
      }
      Unbind_External_Signal(item);
      item.reject(item.controller.signal.reason || Create_Abort_Error("任务提交前已中止"));
      return { ok: false, reason: "aborted", taskId, promise };
    }

    ch.queue.push(item);
    Dispatch_Next();
    return { ok: true, taskId, channel, priority: basePriority, fencingToken, promise };
  };

  const Run = (spec, taskFn) => Enqueue(spec, taskFn).promise;

  const Enter_Waiting_User = (taskId) => {
    const entry = runningMap.get(String(taskId ?? ""));
    if (!entry) return { ok: false, reason: "not_running" };
    const { item } = entry;
    if (item.basePriority !== Priority_Map.P2) {
      return { ok: false, reason: "priority_mismatch" };
    }
    if (!item.holdingSlot) return { ok: true, alreadyWaiting: true };
    const ch = channels.get(item.channel);
    item.holdingSlot = false;
    activeGlobal = Math.max(0, activeGlobal - 1);
    if (ch) ch.active = Math.max(0, ch.active - 1);
    if (item.orderingKey) activeOrderingKeys.delete(item.orderingKey);
    waitingUserMap.set(item.taskId, { taskId: item.taskId, channel: item.channel, enteredMono: Number(monoFn()) || 0 });
    queueMicrotask(Dispatch_Next);
    return { ok: true, taskId: item.taskId };
  };

  const Resume_Waiting_User = (taskId) => {
    const id = String(taskId ?? "");
    const rec = waitingUserMap.get(id);
    if (!rec) return { ok: false, reason: "not_waiting" };
    const entry = runningMap.get(id);
    waitingUserMap.delete(id);
    if (!entry) return { ok: false, reason: "not_running" };
    const { item } = entry;
    if (!item.holdingSlot) {
      const ch = channels.get(item.channel);
      item.holdingSlot = true;
      activeGlobal += 1;
      if (ch) ch.active += 1;
      if (item.orderingKey) activeOrderingKeys.add(item.orderingKey);
    }
    return { ok: true, taskId: id };
  };

  const Prepare_Safepoint = async (options = {}) => {
    const timeoutMs = Math.max(50, Number(options.timeoutMs ?? 5000));
    const startMono = Number(monoFn()) || 0;
    safepointMode = "suspending";
    let cancelledCount = 0;
    let suspendedCount = 0;

    for (const ch of channels.values()) {
      const remaining = [];
      for (const item of ch.queue) {
        if (item.allowDuringSafepoint) {
          remaining.push(item);
          continue;
        }
        Unbind_External_Signal(item);
        if (item.durable && CerberusStore && item.fencingToken) {
          CerberusStore.Settle_Task(item.taskId, item.fencingToken, "suspended", { error: "safepoint_suspended" });
          suspendedCount += 1;
          item.reject(Create_Abort_Error("任务因系统安全点挂起", "E_Safepoint_Suspended"));
        } else {
          cancelledCount += 1;
          item.reject(Create_Abort_Error("任务因系统安全点取消", "E_Safepoint_Cancelled"));
        }
      }
      ch.queue = remaining;
      if (ch.queue.length === 0) ch.deficitCounter = 0;
    }

    for (const { item } of runningMap.values()) {
      if (!item.allowDuringSafepoint) {
        const reason = Create_Abort_Error("系统进入安全点", "E_Safepoint_Abort");
        Record_Abort(item, "running", reason);
        item.controller.abort(reason);
      }
    }

    const inFlightList = [...runningMap.values()].map((entry) => entry.promise.catch(() => {}));
    if (inFlightList.length > 0) {
      let timer = null;
      await Promise.race([
        Promise.allSettled(inFlightList),
        new Promise((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
        })
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });
    }

    for (const id of [...waitingUserMap.keys()]) {
      if (!runningMap.has(id)) waitingUserMap.delete(id);
    }
    const inFlightLeft = runningMap.size;
    if (inFlightLeft === 0) safepointMode = "suspended";
    return {
      ok: inFlightLeft === 0,
      stopped: inFlightLeft === 0,
      settled: inFlightLeft === 0,
      state: safepointMode,
      inFlight: inFlightLeft,
      forced: inFlightLeft,
      cancelledCount,
      suspendedCount,
      elapsedMs: Math.max(0, (Number(monoFn()) || 0) - startMono)
    };
  };

  const Resume_Safepoint = () => {
    safepointMode = "running";
    Dispatch_Next();
    return { ok: true, state: safepointMode };
  };

  const Reconcile = (options = {}) => {
    const currentGen = Number(options.generation ?? generationFn?.() ?? 0);
    let genCancelled = 0;
    for (const [taskId, { item }] of runningMap.entries()) {
      if (currentGen > 0 && item.generation !== currentGen && !item.allowDuringSafepoint) {
        item.controller.abort(Create_Abort_Error("热重载已取消仍在执行的任务", "E_Generation_Mismatch"));
        genCancelled += 1;
      }
    }
    let recalActive = 0;
    for (const ch of channels.values()) {
      const chRunning = [...runningMap.values()].filter((entry) => entry.item.channel === ch.name && entry.item.holdingSlot).length;
      ch.active = chRunning;
      recalActive += chRunning;
      if (ch.queue.length === 0) ch.deficitCounter = 0;
    }
    activeGlobal = recalActive;

    let recovered = [];
    if (CerberusStore && !CerberusStore.isDegraded()) {
      let cursor = "";
      for (;;) {
        const page = CerberusStore.Recover_Page({ nowMs: options.nowMs ?? nowFn(), cursor, limit: options.limit ?? 100 });
        if (!page.ok) break;
        recovered = recovered.concat(page.items);
        if (!page.hasMore) break;
        cursor = page.nextCursor;
      }
      if (options.requeue !== false && safepointMode === "running") {
        for (const row of recovered) {
          if (runningMap.has(row.taskId)) continue;
          const fn = executorMap.get(row.kind);
          if (typeof fn !== "function") continue;
          const ch = channels.get(row.channel);
          if (!ch || ch.queue.some((q) => q.taskId === row.taskId)) continue;
          let resolveRef;
          let rejectRef;
          const p = new Promise((r, j) => {
            resolveRef = r;
            rejectRef = j;
          });
          p.catch(() => {});
          ch.queue.push({
            taskId: row.taskId,
            kind: row.kind,
            channel: row.channel,
            basePriority: row.priority,
            orderingKey: row.orderingKey,
            durable: true,
            fencingToken: row.fencingToken,
            allowDuringSafepoint: false,
            externalSignal: null,
            onExternalAbort: null,
            controller: new AbortController(),
            seq: ++seqCounter,
            enqueuedMono: Number(monoFn()) || 0,
            holdingSlot: false,
            generation: currentGen,
            taskFn: fn,
            resolve: resolveRef,
            reject: rejectRef
          });
        }
        Dispatch_Next();
      }
    }
    return { ok: true, genCancelled, recoveredCount: recovered.length, recovered };
  };

  const Set_Channel_Cap = (channelName, nextCap) => {
    const ch = channels.get(String(channelName ?? ""));
    if (!ch) return false;
    ch.cap = Math.max(1, Math.round(Number(nextCap) || 1));
    Dispatch_Next();
    return true;
  };

  const Set_Global_Cap = (nextCap) => {
    capGlobal = Math.max(1, Math.round(Number(nextCap) || 1));
    Dispatch_Next();
    return true;
  };

  const Register_Executor = (kind, fn) => {
    if (!kind || typeof fn !== "function") return false;
    executorMap.set(String(kind), fn);
    return true;
  };

  const Snapshot = () => {
    const channelStats = {};
    for (const [name, ch] of channels.entries()) {
      channelStats[name] = {
        cap: ch.cap,
        weight: ch.weight,
        active: ch.active,
        queued: ch.queue.length,
        deficitCounter: ch.deficitCounter
      };
    }
    return {
      safepointMode,
      globalCap: capGlobal,
      activeGlobal,
      runningCount: runningMap.size,
      waitingUserCount: waitingUserMap.size,
      lastAbort: lastAbortState.value ? { ...lastAbortState.value } : null,
      channels: channelStats
    };
  };

  const Dispose = async (options = {}) => {
    const res = await Prepare_Safepoint(options);
    waitingUserMap.clear();
    return res;
  };

  if (CerberusAdaptive?.Subscribe) {
    CerberusAdaptive.Subscribe((directive) => {
      if (directive?.changed) {
        Set_Global_Cap(directive.currentCap);
      }
      if (typeof channelCapFn === "function") {
        const channelCaps = channelCapFn(directive) ?? {};
        for (const [name, cap] of Object.entries(channelCaps)) Set_Channel_Cap(name, cap);
      }
    });
  }

  return {
    Enqueue,
    Run,
    Enter_Waiting_User,
    Resume_Waiting_User,
    Prepare_Safepoint,
    Resume_Safepoint,
    Reconcile,
    Set_Channel_Cap,
    Set_Global_Cap,
    Register_Executor,
    Snapshot,
    Dispose
  };
}

export { Channel_Spec_Map, Channel_Order, Priority_Map };

export default { CerberusScheduler, Channel_Spec_Map, Priority_Map };
