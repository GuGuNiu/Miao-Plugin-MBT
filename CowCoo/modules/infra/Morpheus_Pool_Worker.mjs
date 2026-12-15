import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

let engine = null;
let stopping = false;

const send = (message) => {
  if (process.send) process.send(message);
};

const loadEngine = async (resolveRoot = "") => {
  let mod = null;
  const requireFromRoot = resolveRoot ? createRequire(path.join(resolveRoot, "package.json")) : null;
  for (const specifier of ["shotium", "@pixel.js/shotium"]) {
    try {
      const resolved = requireFromRoot ? requireFromRoot.resolve(specifier) : null;
      mod = resolved ? await import(pathToFileURL(resolved).href) : await import(specifier);
      break;
    } catch {}
  }
  if (!mod) throw new Error("Shotium 模块不可用");
  const candidate = mod.default ?? mod;
  if (typeof candidate?.start !== "function" || typeof candidate?.screenshot !== "function") throw new Error("Shotium 模块接口不可用");
  return candidate;
};

const start = async (message) => {
  const cacheDir = String(message.cacheDir || "");
  await mkdir(cacheDir, { recursive: true });
  engine = await loadEngine(message.resolveRoot);
  await Promise.resolve(engine.start({ cacheDir, cacheMaxBytes: 256 * 1024 * 1024 }));
  send({ type: "ready" });
};

const shot = async (message) => {
  if (!engine) throw new Error("Shotium 子进程尚未启动");
  const result = await engine.screenshot(message.options ?? {});
  const image = result?.image ? (Buffer.isBuffer(result.image) ? result.image : Buffer.from(result.image)) : null;
  send({ type: "result", jobId: message.jobId, image, stats: result?.stats ?? null });
};

const release = async () => {
  try {
    await Promise.resolve(engine?.releaseMemory?.({ releaseWorkingSet: false }));
  } catch {}
};

const stop = async () => {
  if (stopping) return;
  stopping = true;
  try {
    await Promise.resolve(engine?.stop?.());
  } catch {}
  send({ type: "stopped" });
  process.exit(0);
};

process.on("message", (message) => {
  if (!message || typeof message !== "object") return;
  if (message.type === "start") {
    void start(message).catch((err) => send({ type: "start-error", error: String(err?.message ?? err) }));
    return;
  }
  if (message.type === "shot") {
    void shot(message).catch((err) => send({ type: "error", jobId: message.jobId, error: String(err?.message ?? err) }));
    return;
  }
  if (message.type === "release") {
    void release();
    return;
  }
  if (message.type === "stop") void stop();
});

process.on("disconnect", () => process.exit(0));
process.on("uncaughtException", (err) => {
  send({ type: "error", jobId: null, error: String(err?.message ?? err) });
  process.exit(1);
});
