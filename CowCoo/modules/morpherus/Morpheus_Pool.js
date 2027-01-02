import path from "node:path";
import crypto from "node:crypto";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";

const Default_Start_Timeout_Ms = 15000;
const Default_Wait_Timeout_Ms = 30000;
const Default_Stop_Timeout_Ms = 5000;
const Default_Capacity = 1;
const Default_Max_Capacity = 4;

export function MorpheusPool(ctx = {}) {
  const {
    MBTProcPool = null,
    cacheRoot = "",
    capacity = Default_Capacity,
    maxCapacity = Default_Max_Capacity,
    generationFn = () => 0,
    workerPath = fileURLToPath(new URL("./Morpheus_Pool_Worker.mjs", import.meta.url)),
    resolveRoot = ""
  } = ctx;
  const state = {
    disposed: false,
    seq: 0,
    capacity: Math.max(1, Math.min(Math.max(1, Number(maxCapacity) || Default_Max_Capacity), Math.floor(Number(capacity) || Default_Capacity))),
    maxCapacity: Math.max(1, Number(maxCapacity) || Default_Max_Capacity),
    workers: new Set(),
    waiters: []
  };

  const status = () => ({
    disposed: state.disposed,
    capacity: state.capacity,
    maxCapacity: state.maxCapacity,
    waiting: state.waiters.length,
    workers: Array.from(state.workers).map((worker) => ({
      id: worker.id,
      pid: worker.child?.pid ?? null,
      state: worker.state,
      jobId: worker.jobId ?? null,
      jobStartedAt: worker.jobStartedAt || 0
    }))
  });

  const workerCacheDir = (worker) => path.join(cacheRoot || path.join(process.cwd(), "temp", "shotium-cache"), `worker-${worker.id}`);

  const clearWaiter = (waiter) => {
    if (waiter.timer) clearTimeout(waiter.timer);
    waiter.timer = null;
    if (waiter.signal && waiter.onAbort) waiter.signal.removeEventListener("abort", waiter.onAbort);
    waiter.onAbort = null;
  };

  const rejectHeadWaiter = (err) => {
    while (state.waiters.length > 0) {
      const waiter = state.waiters.shift();
      if (waiter.settled) continue;
      waiter.settled = true;
      clearWaiter(waiter);
      waiter.reject(err);
      return true;
    }
    return false;
  };

  const rejectAllWaiters = (err) => {
    while (state.waiters.length > 0) {
      const waiter = state.waiters.shift();
      if (waiter.settled) continue;
      waiter.settled = true;
      clearWaiter(waiter);
      waiter.reject(err);
    }
  };

  const activeWorkerCount = () => {
    let count = 0;
    for (const worker of state.workers) {
      if (worker.state !== "dead" && worker.state !== "killing" && worker.state !== "unavailable") count += 1;
    }
    return count;
  };

  const handOffOrIdle = (worker) => {
    if (!state.workers.has(worker) || state.disposed || worker.wedged || worker.state === "killing" || worker.state === "dead") {
      return false;
    }
    while (state.waiters.length > 0) {
      const waiter = state.waiters.shift();
      if (waiter.settled) continue;
      waiter.settled = true;
      clearWaiter(waiter);
      worker.state = "busy";
      worker.jobStartedAt = Date.now();
      waiter.resolve(worker);
      return true;
    }
    worker.state = "idle";
    worker.jobStartedAt = 0;
    return false;
  };

  const removeWorker = (worker, reasonErr = null) => {
    if (!state.workers.has(worker)) return;
    const wasStarting = worker.state === "starting";
    state.workers.delete(worker);
    if (worker.readyTimer) clearTimeout(worker.readyTimer);
    worker.readyTimer = null;
    if (worker.jobReject) {
      const reject = worker.jobReject;
      worker.jobReject = null;
      worker.jobResolve = null;
      worker.jobId = null;
      worker.jobStartedAt = 0;
      worker.state = "dead";
      reject(reasonErr || Object.assign(new Error("渲染子进程已退出"), { code: "E_POOL_EXIT" }));
    } else {
      worker.state = "dead";
      worker.jobStartedAt = 0;
    }
    if (!state.disposed && state.waiters.length > 0) {
      if (wasStarting && reasonErr) {
        rejectHeadWaiter(reasonErr);
        if (activeWorkerCount() === 0) rejectAllWaiters(reasonErr);
      } else if (activeWorkerCount() < state.capacity) {
        startWorker();
      } else if (activeWorkerCount() === 0) {
        rejectAllWaiters(reasonErr || Object.assign(new Error("渲染子进程已退出"), { code: "E_POOL_EXIT" }));
      }
    }
  };

  const startWorker = () => {
    if (state.disposed || activeWorkerCount() >= state.maxCapacity) return null;
    const id = `W${++state.seq}`;
    const child = fork(workerPath, [], {
      serialization: "advanced",
      stdio: ["ignore", "pipe", "pipe", "ipc"]
    });
    const worker = { id, child, state: "starting", jobId: null, jobStartedAt: 0, jobResolve: null, jobReject: null, readyTimer: null, wedged: false };
    state.workers.add(worker);
    MBTProcPool?.register?.(child, { gen: generationFn() });
    child.stdout?.on("data", () => {});
    child.stderr?.on("data", () => {});
    child.on("message", (message) => {
      if (!message || typeof message !== "object") return;
      if (message.type === "ready") {
        if (worker.readyTimer) clearTimeout(worker.readyTimer);
        worker.readyTimer = null;
        if (!state.workers.has(worker) || worker.wedged || state.disposed) return;
        handOffOrIdle(worker);
        return;
      }
      if (message.type === "start-error") {
        if (worker.readyTimer) clearTimeout(worker.readyTimer);
        worker.readyTimer = null;
        worker.state = "unavailable";
        const err = Object.assign(new Error(String(message.error || "Shotium 子进程启动失败")), { code: "E_POOL_START" });
        rejectHeadWaiter(err);
        if (activeWorkerCount() === 0) rejectAllWaiters(err);
        void killWorker(worker);
        return;
      }
      if (message.type === "result" || message.type === "error") {
        const resolve = worker.jobResolve;
        const reject = worker.jobReject;
        worker.jobResolve = null;
        worker.jobReject = null;
        worker.jobId = null;
        worker.jobStartedAt = 0;
        if (!worker.wedged && state.workers.has(worker) && !state.disposed) {
          handOffOrIdle(worker);
        } else {
          worker.state = "dead";
        }
        if (message.type === "result") resolve?.({ image: message.image, stats: message.stats ?? null });
        else reject?.(Object.assign(new Error(String(message.error || "Shotium 子进程渲染失败")), { code: "E_POOL_RENDER" }));
      }
    });
    child.on("exit", () => removeWorker(worker));
    child.on("error", () => removeWorker(worker));
    worker.readyTimer = setTimeout(() => {
      worker.readyTimer = null;
      const err = Object.assign(new Error("渲染子进程启动超时"), { code: "E_POOL_START_TIMEOUT" });
      removeWorker(worker, err);
      void killWorker(worker);
    }, Default_Start_Timeout_Ms);
    worker.readyTimer.unref?.();
    try {
      child.send({ type: "start", cacheDir: workerCacheDir(worker), resolveRoot });
    } catch (err) {
      removeWorker(worker, Object.assign(new Error(String(err?.message || "渲染子进程启动发送失败")), { code: "E_POOL_START" }));
      return null;
    }
    return worker;
  };

  const ensureWorker = async (options = {}) => {
    if (state.disposed) throw Object.assign(new Error("渲染子进程池已关闭"), { code: "E_POOL_CLOSED" });
    const signal = options?.signal || null;
    if (signal?.aborted) {
      const err = new Error(`渲染排队收到取消：${String(signal.reason || "Abort")}`);
      err.name = "AbortError";
      err.code = "ABORT_ERR";
      throw err;
    }
    const idle = Array.from(state.workers).find((worker) => worker.state === "idle");
    if (idle) {
      idle.state = "busy";
      idle.jobStartedAt = Date.now();
      return idle;
    }
    if (activeWorkerCount() < state.capacity && activeWorkerCount() < state.maxCapacity) {
      startWorker();
    }
    const waitTimeoutMs = Number.isFinite(Number(options?.waitTimeoutMs)) && Number(options.waitTimeoutMs) > 0 ? Math.floor(Number(options.waitTimeoutMs)) : Default_Wait_Timeout_Ms;
    return await new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: null, signal, onAbort: null, settled: false };
      waiter.timer = setTimeout(() => {
        if (waiter.settled) return;
        waiter.settled = true;
        const idx = state.waiters.indexOf(waiter);
        if (idx >= 0) state.waiters.splice(idx, 1);
        clearWaiter(waiter);
        reject(Object.assign(new Error("渲染子进程等待超时"), { code: "E_POOL_WAIT_TIMEOUT" }));
      }, waitTimeoutMs);
      waiter.timer.unref?.();
      if (signal) {
        waiter.onAbort = () => {
          if (waiter.settled) return;
          waiter.settled = true;
          const idx = state.waiters.indexOf(waiter);
          if (idx >= 0) state.waiters.splice(idx, 1);
          clearWaiter(waiter);
          const err = new Error(`渲染排队收到取消：${String(signal.reason || "Abort")}`);
          err.name = "AbortError";
          err.code = "ABORT_ERR";
          reject(err);
        };
        signal.addEventListener("abort", waiter.onAbort, { once: true });
      }
      state.waiters.push(waiter);
    });
  };

  const shot = async (options = {}) => {
    if (state.disposed) throw Object.assign(new Error("渲染子进程池已关闭"), { code: "E_POOL_CLOSED" });
    const worker = await ensureWorker(options);
    if (!state.workers.has(worker) || worker.state !== "busy") {
      throw Object.assign(new Error("渲染子进程未就绪"), { code: "E_POOL_BUSY" });
    }
    const jobId = crypto.randomBytes(6).toString("hex");
    worker.jobId = jobId;
    if (!worker.jobStartedAt) worker.jobStartedAt = Date.now();
    return await new Promise((resolve, reject) => {
      worker.jobResolve = resolve;
      worker.jobReject = reject;
      worker.child.send({ type: "shot", jobId, options }, (err) => {
        if (!err) return;
        worker.jobResolve = null;
        worker.jobReject = null;
        worker.jobId = null;
        worker.jobStartedAt = 0;
        if (worker.child?.connected && state.workers.has(worker) && !worker.wedged) {
          handOffOrIdle(worker);
        } else {
          removeWorker(worker, err);
        }
        reject(err);
      });
    });
  };

  const killWorker = async (worker) => {
    if (!worker?.child) return false;
    const killed = MBTProcPool?.kill ? await MBTProcPool.kill(worker.child, "SIGTERM", null).catch(() => false) : worker.child.kill("SIGTERM");
    if (!killed) {
      try {
        worker.child.kill("SIGKILL");
      } catch {}
    }
    return Boolean(killed);
  };

  const replaceWedged = async (wedgeMs = 0) => {
    const thresholdMs = Number(wedgeMs);
    const now = Date.now();
    const targets = Array.from(state.workers).filter((worker) => {
      if (worker.state !== "busy") return false;
      if (!Number.isFinite(thresholdMs) || thresholdMs <= 0) return true;
      return worker.jobStartedAt > 0 && now - worker.jobStartedAt >= thresholdMs;
    });
    const wedgedErr = Object.assign(new Error("渲染子进程卡死已回收"), { code: "E_POOL_WEDGED" });
    for (const worker of targets) {
      worker.wedged = true;
      worker.state = "killing";
      await killWorker(worker);
      removeWorker(worker, wedgedErr);
    }
    if (!state.disposed && state.waiters.length > 0 && activeWorkerCount() < state.capacity) {
      startWorker();
    }
    return targets.length;
  };

  const dispose = async () => {
    if (state.disposed) return { stopped: true, closed: true, workers: 0 };
    state.disposed = true;
    rejectAllWaiters(Object.assign(new Error("渲染子进程池已关闭"), { code: "E_POOL_CLOSED" }));
    const workers = Array.from(state.workers);
    for (const worker of workers) {
      if (worker.readyTimer) clearTimeout(worker.readyTimer);
      worker.readyTimer = null;
      if (worker.child?.connected) {
        try {
          worker.child.send({ type: "stop" });
        } catch {}
      }
    }
    const deadline = Date.now() + Default_Stop_Timeout_Ms;
    while (state.workers.size > 0 && Date.now() < deadline) {
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    }
    for (const worker of Array.from(state.workers)) await killWorker(worker);
    state.workers.clear();
    return { stopped: true, closed: true, workers: workers.length };
  };

  const engine = {
    screenshot: (options) => shot(options),
    releaseMemory: () => {
      for (const worker of state.workers) {
        if (worker.state !== "idle") continue;
        try {
          worker.child.send({ type: "release" });
        } catch {}
      }
    },
    status,
    stop: () => dispose()
  };

  return {
    capacity: () => state.capacity,
    setCapacity: (next) => {
      state.capacity = Math.max(1, Math.min(state.maxCapacity, Math.floor(Number(next) || 1)));
      while (!state.disposed && state.waiters.length > 0 && activeWorkerCount() < state.capacity) {
        startWorker();
      }
      return state.capacity;
    },
    engine,
    shot,
    status,
    replaceWedged,
    dispose
  };
}

export default { MorpheusPool };
