import path from "node:path";
import crypto from "node:crypto";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";

const Default_Start_Timeout_Ms = 15000;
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
    workers: new Set()
  };

  const status = () => ({
    disposed: state.disposed,
    capacity: state.capacity,
    maxCapacity: state.maxCapacity,
    workers: Array.from(state.workers).map((worker) => ({
      id: worker.id,
      pid: worker.child?.pid ?? null,
      state: worker.state,
      jobId: worker.jobId ?? null
    }))
  });

  const workerCacheDir = (worker) => path.join(cacheRoot || path.join(process.cwd(), "temp", "shotium-cache"), `worker-${worker.id}`);

  const removeWorker = (worker) => {
    if (!state.workers.has(worker)) return;
    state.workers.delete(worker);
    if (worker.readyTimer) clearTimeout(worker.readyTimer);
    if (worker.readyReject) {
      const reject = worker.readyReject;
      worker.readyReject = null;
      worker.readyResolve = null;
      reject(Object.assign(new Error("渲染子进程启动前已退出"), { code: "E_POOL_EXIT" }));
    }
    if (worker.jobReject) {
      const reject = worker.jobReject;
      worker.jobReject = null;
      worker.jobResolve = null;
      worker.jobId = null;
      worker.state = "dead";
      reject(Object.assign(new Error("渲染子进程已退出"), { code: "E_POOL_EXIT" }));
    }
  };

  const startWorker = () => {
    if (state.disposed || state.workers.size >= state.maxCapacity) return null;
    const id = `W${++state.seq}`;
    const child = fork(workerPath, [], {
      serialization: "advanced",
      stdio: ["ignore", "pipe", "pipe", "ipc"]
    });
    const worker = { id, child, state: "starting", jobId: null, jobResolve: null, jobReject: null, readyTimer: null, readyResolve: null, readyReject: null };
    state.workers.add(worker);
    MBTProcPool?.register?.(child, { gen: generationFn() });
    child.stdout?.on("data", () => {});
    child.stderr?.on("data", () => {});
    child.on("message", (message) => {
      if (!message || typeof message !== "object") return;
      if (message.type === "ready") {
        if (worker.readyTimer) clearTimeout(worker.readyTimer);
        worker.readyTimer = null;
        worker.state = "idle";
        const resolve = worker.readyResolve;
        worker.readyResolve = null;
        worker.readyReject = null;
        resolve?.(worker);
        return;
      }
      if (message.type === "start-error") {
        if (worker.readyTimer) clearTimeout(worker.readyTimer);
        worker.readyTimer = null;
        worker.state = "unavailable";
        const reject = worker.readyReject;
        worker.readyResolve = null;
        worker.readyReject = null;
        reject?.(Object.assign(new Error(String(message.error || "Shotium 子进程启动失败")), { code: "E_POOL_START" }));
        void killWorker(worker);
        return;
      }
      if (message.type === "result" || message.type === "error") {
        const resolve = worker.jobResolve;
        const reject = worker.jobReject;
        worker.jobResolve = null;
        worker.jobReject = null;
        worker.jobId = null;
        worker.state = "idle";
        if (message.type === "result") resolve?.({ image: message.image, stats: message.stats ?? null });
        else reject?.(Object.assign(new Error(String(message.error || "Shotium 子进程渲染失败")), { code: "E_POOL_RENDER" }));
      }
    });
    child.on("exit", () => removeWorker(worker));
    child.on("error", () => removeWorker(worker));
    const ready = new Promise((resolve, reject) => {
      worker.readyResolve = resolve;
      worker.readyReject = reject;
      worker.readyTimer = setTimeout(() => {
        worker.readyTimer = null;
        reject(Object.assign(new Error("渲染子进程启动超时"), { code: "E_POOL_START_TIMEOUT" }));
        void killWorker(worker);
      }, Default_Start_Timeout_Ms);
      worker.readyTimer.unref?.();
    });
    ready.catch(() => {});
    child.send({ type: "start", cacheDir: workerCacheDir(worker), resolveRoot });
    return ready;
  };

  const ensureWorker = async () => {
    const idle = Array.from(state.workers).find((worker) => worker.state === "idle");
    if (idle) return idle;
    if (state.workers.size >= state.capacity) {
      const starting = Array.from(state.workers).find((worker) => worker.state === "starting");
      if (starting?.readyResolve) {
        return await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Object.assign(new Error("渲染子进程未就绪"), { code: "E_POOL_START_TIMEOUT" })), Default_Start_Timeout_Ms);
          timer.unref?.();
          const check = () => {
            if (starting.state === "idle") {
              clearTimeout(timer);
              resolve(starting);
              return;
            }
            if (starting.state !== "starting") {
              clearTimeout(timer);
              reject(Object.assign(new Error("渲染子进程未就绪"), { code: "E_POOL_START" }));
              return;
            }
            setTimeout(check, 20).unref?.();
          };
          check();
        });
      }
      throw Object.assign(new Error("渲染子进程都在忙"), { code: "E_POOL_BUSY" });
    }
    const ready = startWorker();
    if (!ready) throw Object.assign(new Error("渲染子进程都在忙"), { code: "E_POOL_BUSY" });
    return await ready;
  };

  const shot = async (options = {}) => {
    if (state.disposed) throw Object.assign(new Error("渲染子进程池已关闭"), { code: "E_POOL_CLOSED" });
    const worker = await ensureWorker();
    if (worker.state !== "idle") throw Object.assign(new Error("渲染子进程未就绪"), { code: "E_POOL_BUSY" });
    const jobId = crypto.randomBytes(6).toString("hex");
    worker.state = "busy";
    worker.jobId = jobId;
    return await new Promise((resolve, reject) => {
      worker.jobResolve = resolve;
      worker.jobReject = reject;
      worker.child.send({ type: "shot", jobId, options }, (err) => {
        if (!err) return;
        worker.jobResolve = null;
        worker.jobReject = null;
        worker.jobId = null;
        worker.state = "idle";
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

  const replaceWedged = async () => {
    const busy = Array.from(state.workers).filter((worker) => worker.state === "busy");
    for (const worker of busy) await killWorker(worker);
    return busy.length;
  };

  const dispose = async () => {
    if (state.disposed) return { stopped: true, closed: true, workers: 0 };
    state.disposed = true;
    const workers = Array.from(state.workers);
    for (const worker of workers) {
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
