import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { Resolve_Hades } from "../infra/Hades.js";

const Install_Chain = [
  { name: "pnpm", cmd: "pnpm", args: ["install", "--no-frozen-lockfile"] },
  { name: "npx", cmd: "npx", args: ["--yes", "pnpm", "install", "--no-frozen-lockfile"] },
  { name: "cnpm", cmd: "cnpm", args: ["install"] },
  { name: "npm", cmd: "npm", args: ["install"] },
  { name: "ynpm", cmd: "ynpm", args: ["install"] }
];

const Lock_Candidates = ["pnpm-lock.yaml", "package-lock.json", "yarn.lock", "npm-shrinkwrap.json"];
const Marker_File = ".mbt-deps.json";
const Default_Timeout_Ms = 10 * 60 * 1000;
const Deny_Reason = "没有权限安装依赖";
const Abort_Reason = "依赖安装已中止";
const Terminate_Wait_Ms = 5000;

const Probe_Cache = new Map();
const Probe_TTL = 10 * 60 * 1000;

const probe = async (MBTPipeControl, cmd, cwd, signal) => {
  const cached = Probe_Cache.get(cmd);
  if (cached && Date.now() - cached.at < Probe_TTL) return cached.ok;
  const { command, args } =
    process.platform === "win32"
      ? { command: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", `${cmd} --version`] }
      : { command: cmd, args: ["--version"] };
  let ok = false;
  try {
    const result = await MBTPipeControl(
      command,
      args,
      { cwd, Rid: "DEPS:Probe", ...(signal ? { signal } : {}), constraints: { hardTimeout: 15000 } },
      15000
    );
    ok = (result?.exitCode ?? result?.code ?? 0) === 0;
  } catch {
    ok = false;
  }
  if (!signal?.aborted) Probe_Cache.set(cmd, { ok, at: Date.now() });
  return ok;
};

export const resetProbeCache = () => Probe_Cache.clear();

const isAbortError = (err, signal) =>
  signal?.aborted === true || err?.name === "AbortError" || err?.code === "ABORT_ERR" || err?.code === "ERR_ABORTED" || err?.code === "Scheduler_Abort";

export function EnsureDeps(ctx = {}) {
  const { MBTPipeControl, Ananke, Cerberus = null } = ctx;

  const state = { installed: false, manager: null, lastAt: 0, lastError: "", running: new Map() };
  const controllers = new Map();

  const toPosixSafe = value => String(value ?? "").replace(/\\/g, "/");

  const invoke = (cmd, args) => {
    if (process.platform !== "win32") return { command: cmd, args };
    const line = [cmd, ...args].map(token => (/[\s"]/.test(token) ? `"${token}"` : token)).join(" ");
    return { command: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", line] };
  };

  const hasPkgJson = async targetPath => Ananke.Audit(path.join(targetPath, "package.json"), false);

  const lockOf = (root, lockFiles = Lock_Candidates) => {
    for (const name of lockFiles) {
      const file = path.join(root, name);
      try {
        if (!fs.existsSync(file)) continue;
        const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 16);
        return { file, name, hash };
      } catch {}
    }
    return { file: null, name: null, hash: "no-lock" };
  };

  const probeMarkers = (root, markers = []) => markers.every(item => fs.existsSync(path.join(root, "node_modules", item)));

  const readMarker = markerPath => {
    try {
      return JSON.parse(fs.readFileSync(markerPath, "utf8"));
    } catch {
      return null;
    }
  };

  const writeMarker = async (markerPath, payload) => Ananke.writeText(markerPath, JSON.stringify(payload));

  const tier = () => Cerberus.getInstance()?.tier ?? 3;

  const attemptsOf = (frozenFirst, lockHit) => {
    const list = [];
    if (frozenFirst && lockHit) list.push({ name: "pnpm", cmd: "pnpm", args: ["install", "--frozen-lockfile"] });
    return [...list, ...Install_Chain];
  };

  const runOnce = async (entry, root, options) => {
    const { command, args } = invoke(entry.cmd, entry.args);
    const timeout = options.timeoutMs ?? Default_Timeout_Ms;
    const result = await MBTPipeControl(
      command,
      args,
      {
        cwd: root,
        env: { CI: "1", PUPPETEER_SKIP_DOWNLOAD: "1" },
        Rid: options.rid ?? "DEPS",
        ...(options.signal ? { signal: options.signal } : {}),
        constraints: { hardTimeout: timeout }
      },
      timeout
    );
    const code = result?.exitCode ?? result?.code ?? 0;
    return { code, stderr: result?.stderr ?? "" };
  };

  const install = async (targetPath, options = {}) => {
    const attempts = [];
    const Hades = Resolve_Hades(ctx, options.logger);
    const Abort_Result = (lock = null) => ({ success: false, manager: null, skipped: false, reason: Abort_Reason, attempts, ...(lock ? { lock } : {}) });

    if (!targetPath) return { success: false, manager: null, skipped: false, reason: "还没给依赖安装目录", attempts };
    if (options.signal?.aborted) return Abort_Result();
    if (!(await hasPkgJson(targetPath))) {
      return { success: true, manager: null, skipped: true, attempts };
    }
    if (options.respectMemory === true && tier() === 1) {
      return { success: false, manager: null, skipped: false, reason: "内存不太够，先跳过依赖安装", attempts };
    }

    const lock = lockOf(targetPath, options.lockFiles ?? Lock_Candidates);
    const chain = attemptsOf(options.frozenFirst === true, lock.hash !== "no-lock");

    const runChain = async (effSignal) => {
      for (const entry of chain) {
        if (effSignal?.aborted) return Abort_Result(lock);
        const available = await probe(MBTPipeControl, entry.cmd, targetPath, effSignal);
        if (effSignal?.aborted) return Abort_Result(lock);
        if (!available) {
          attempts.push({ manager: entry.name, code: "ENOENT" });
          continue;
        }
        try {
          const runOpts = effSignal ? { ...options, signal: effSignal } : options;
          const { code, stderr } = await runOnce(entry, targetPath, runOpts);
          attempts.push({ manager: entry.name, code });
          if (effSignal?.aborted) return Abort_Result(lock);
          if (code === 0) {
            state.installed = true;
            state.manager = entry.name;
            state.lastAt = Date.now();
            state.lastError = "";
            return { success: true, manager: entry.name, skipped: false, lock, attempts };
          }
          const tail = String(stderr ?? "").trim().split("\n").filter(Boolean).slice(-1)[0] ?? "";
          if (/EACCES|EPERM|permission denied/i.test(tail)) {
            return { success: false, manager: null, skipped: false, reason: Deny_Reason, lock, attempts };
          }
        } catch (err) {
          attempts.push({ manager: entry.name, code: err?.code ?? "ERR" });
          if (isAbortError(err, effSignal)) return Abort_Result(lock);
          if (/EACCES|EPERM/.test(String(err?.message ?? ""))) {
            return { success: false, manager: null, skipped: false, reason: Deny_Reason, lock, attempts };
          }
        }
      }

      Hades.W(`依赖安装失败: (已尝试 ${chain.length} 个管理器)`);
      state.lastError = "依赖没装上，详情可以看日志";
      return { success: false, manager: null, skipped: false, reason: "依赖没装上，详情可以看日志", lock, attempts };
    };

    const scheduleDeps = Cerberus?.getInstance?.()?.schedule;
    if (typeof scheduleDeps === "function") {
      try {
        return await scheduleDeps(
          {
            channel: "disk_io",
            priority: options.priority ?? "P2",
            orderingKey: `deps:${targetPath}`,
            kind: "deps_install",
            signal: options.signal ?? null
          },
          (taskCtx) => runChain(taskCtx?.signal || options.signal)
        );
      } catch (err) {
        if (isAbortError(err, options.signal)) return Abort_Result(lock);
        throw err;
      }
    }

    return runChain(options.signal);
  };

  const ensure = async (targetPath, options = {}) => {
    if (!targetPath) return { ok: false, skipped: false, manager: null, reason: "还没给依赖安装目录" };

    const key = path.resolve(targetPath).toLowerCase();
    const inflight = state.running.get(key);
    if (inflight) return await inflight;

    const controller = new AbortController();
    const signal = controller.signal;
    const onExternalAbort = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) onExternalAbort();
    else options.signal?.addEventListener("abort", onExternalAbort, { once: true });

    const Abort_Ensure = () => ({ ok: false, skipped: false, manager: null, reason: Abort_Reason });
    const task = Promise.resolve()
      .then(async () => {
        if (signal.aborted) return Abort_Ensure();

        let pkgExists;
        try {
          pkgExists = await hasPkgJson(targetPath);
        } catch (err) {
          if (signal.aborted) return Abort_Ensure();
          throw err;
        }
        if (signal.aborted) return Abort_Ensure();
        if (!pkgExists) {
          return { ok: false, skipped: false, manager: null, reason: `${path.basename(targetPath)} 下没有 package.json` };
        }

        const markerPath = path.join(targetPath, "node_modules", options.markerFile ?? Marker_File);
        const lock = lockOf(targetPath, options.lockFiles ?? Lock_Candidates);
        const markers = options.markers ?? [];

        const installed = () =>
          markers.length > 0
            ? probeMarkers(targetPath, markers)
            : fs.existsSync(path.join(targetPath, "node_modules"));

        if (!options.force && !signal.aborted) {
          const saved = readMarker(markerPath);
          if (saved?.lockHash === lock.hash && installed()) {
            state.installed = true;
            state.manager = saved.manager ?? null;
            return { ok: true, skipped: true, manager: state.manager };
          }
        }
        if (signal.aborted) return Abort_Ensure();

        let result;
        try {
          result = await install(targetPath, {
            logger: options.logger,
            timeoutMs: options.timeoutMs,
            rid: options.rid,
            label: options.label,
            frozenFirst: options.frozenFirst,
            lockFiles: options.lockFiles,
            respectMemory: options.respectMemory,
            signal
          });
        } catch (err) {
          if (signal.aborted) return Abort_Ensure();
          throw err;
        }
        if (signal.aborted || !result.success) {
          return signal.aborted ? Abort_Ensure() : { ok: false, skipped: false, manager: null, reason: result.reason ?? "依赖没装上，详情可以看日志" };
        }

        try {
          await writeMarker(markerPath, { lockHash: result.lock?.hash ?? lock.hash, manager: result.manager, at: Date.now() });
        } catch (err) {
          if (signal.aborted) return Abort_Ensure();
          throw err;
        }
        if (signal.aborted) return Abort_Ensure();
        state.installed = true;
        state.manager = result.manager;
        return { ok: true, skipped: false, manager: result.manager };
      })
      .finally(() => {
        options.signal?.removeEventListener("abort", onExternalAbort);
        if (state.running.get(key) !== task) return;
        state.running.delete(key);
        controllers.delete(key);
      });

    controllers.set(key, controller);
    state.running.set(key, task);
    return await task;
  };

  const snapshot = () => ({ ...state, running: [...state.running.keys()], chain: Install_Chain.map(item => item.name) });

  const terminate = async () => {
    const entries = [...state.running.entries()];
    for (const [key] of entries) controllers.get(key)?.abort(Abort_Reason);
    if (entries.length === 0) return;
    let timer;
    const timeout = new Promise(resolve => {
      timer = setTimeout(resolve, Terminate_Wait_Ms);
    });
    try {
      await Promise.race([Promise.allSettled(entries.map(([, task]) => task)), timeout]);
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    install,
    ensure,
    hasPkgJson,
    chain: Install_Chain.map(item => item.name),
    markerFile: Marker_File,
    lockOf,
    refresh: resetProbeCache,
    snapshot,
    terminate,
    toPosixSafe
  };
}

export function DepsInstaller(ctx = {}) {
  const deps = EnsureDeps(ctx);
  return {
    install: (targetPath, logger, options = {}) => deps.install(targetPath, { ...options, logger }),
    hasPkgJson: deps.hasPkgJson,
    ensure: deps.ensure,
    terminate: deps.terminate,
    snapshot: deps.snapshot,
    deps
  };
}

export default { EnsureDeps, DepsInstaller, resetProbeCache };
