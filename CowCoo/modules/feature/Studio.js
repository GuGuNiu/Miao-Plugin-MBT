import net from "node:net";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { Resolve_Hades } from "../infra/Hades.js";

const Health_Timeout_Ms = 1500;
const Ready_Timeout_Ms = 90 * 1000;
const Exit_Grace_Ms = 10 * 1000;
const Kill_Grace_Ms = 1000;
const Restart_Backoff_Ms = [2000, 5000, 15000];
const Crash_Window_Ms = 10 * 60 * 1000;
const Crash_Limit = 3;
const Log_Max_Bytes = 512 * 1024;
const Studio_Markers = ["express"];
const Studio_Locks = ["pnpm-lock.yaml", "package-lock.json", "yarn.lock"];
const Community_Headless_Symbol = Symbol.for("Yz.CowCoo.MBT.Community.Headless.v1");
const Studio_Min_Version = "5.3.1";

export const Studio_Version_Ok = (hostVersion, minVersion = Studio_Min_Version) => {
  const parse = value => {
    const text = typeof value === "string" ? value.trim().replace(/^v/i, "") : "";
    if (!/^\d+(?:\.\d+)*$/.test(text)) return null;
    return text.split(".").map(Number);
  };
  const host = parse(hostVersion);
  const min = parse(minVersion);
  if (!host || !min) return false;
  for (let i = 0; i < Math.max(host.length, min.length); i++) {
    const a = host[i] ?? 0,
      b = min[i] ?? 0;
    if (a !== b) return a > b;
  }
  return true;
};

export { Studio_Min_Version };

export function Studio(ctx = {}) {
  const { MiaoPluginMBT, Nomos, Ananke, DFC, Metis, Hestia, Moirai, Pheme, DocHub, Hermes, common, EnsureDeps, Morpheus, Channel, report, Auth, getCore, Version: Host_Version, Studio_Min_Version: Host_Min_Version } = ctx;
  if (!Studio_Version_Ok(Host_Version, Host_Min_Version)) return null;

  const Hades = Resolve_Hades(ctx);
  const Serial = Metis ? new Metis("CowStudio", Hades) : null;
  const Deps = EnsureDeps ?? null;
  const Gate = Auth ?? null;
  const ChannelMod = Channel ?? null;

  const state = {
    child: null,
    pid: null,
    port: 0,
    host: "127.0.0.1",
    status: "stopped",
    reason: "",
    starting: null,
    stopping: null,
    releasing: null,
    disposing: null,
    operation: 0,
    crashAt: [],
    backoffTimer: null,
    restarting: false,
    detached: false,
    released: false,
    adopted: false,
    managed: false,
    logStream: null,
    logPipes: new Map(),
    regId: `Studio:${Moirai?.currentGen ?? 0}:${Date.now()}`,
    installed: false,
    tasks: new Map(),
    taskSeq: 0,
    taskPending: new Map()
  };

  const Config = () => MiaoPluginMBT?.MBTConfig ?? DFC ?? {};

  const Port = () => {
    const raw = Number(Config().StudioPort ?? DFC?.StudioPort ?? 3322);
    return Number.isInteger(raw) && raw > 0 && raw < 65536 ? raw : 3322;
  };

  const Host = () => String(Config().StudioHost ?? DFC?.StudioHost ?? "127.0.0.1");

  const StudioPath = () => MiaoPluginMBT?.Paths?.StudioPath ?? null;

  const PackageJsonPath = () => {
    const root = StudioPath();
    return root ? path.join(root, "package.json") : null;
  };

  const readPackage = () => {
    const file = PackageJsonPath();
    if (!file) return null;
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return null;
    }
  };

  const resolveEntry = () => {
    const root = StudioPath();
    if (!root) return null;
    const candidates = [
      { file: path.join(root, "server", "index.js"), args: [] },
      { file: path.join(root, "node_modules", "tsx", "dist", "cli.mjs"), args: [path.join(root, "server", "index.ts")] }
    ];
    const tsEntry = path.join(root, "server", "index.ts");
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate.file)) continue;
      if (candidate.args.length > 0 && !fs.existsSync(tsEntry)) continue;
      return candidate;
    }
    return null;
  };

  const ensureDirs = async () => {
    const root = StudioPath();
    return root ? await Ananke.mkdirs(root).catch(() => false) : false;
  };

  const openLog = () => {
    const root = StudioPath();
    if (!root) return null;
    if (state.logStream) return state.logStream;
    try {
      const logFile = path.join(root, "studio.log");
      if (fs.existsSync(logFile) && fs.statSync(logFile).size > Log_Max_Bytes) fs.renameSync(logFile, `${logFile}.1`);
      state.logStream = fs.createWriteStream(logFile, { flags: "a" });
      return state.logStream;
    } catch {
      return null;
    }
  };

  const Detach_Pipes = child => {
    const owned = state.logPipes.get(child);
    if (!owned) return;
    state.logPipes.delete(child);
    for (const detach of owned) detach();
  };

  const pipeLog = (stream, level, logger, child) => {
    const Hades = Resolve_Hades(ctx, logger);
    const sink = openLog();
    let buffer = "";
    const onChunk = chunk => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const text = line.trim();
        if (!text) continue;
        if (sink && !sink.destroyed && !sink.writableEnded) sink.write(`${new Date().toISOString()} ${text}\n`);
        if (level === "error") Hades.W(`CowStudio 服务进程输出错误: ${text.slice(0, 120)}`);
      }
    };
    stream.on("data", onChunk);
    const detach = () => {
      stream.removeListener("data", onChunk);
      if (!stream.destroyed && !stream.readableEnded) stream.resume();
    };
    let owned = state.logPipes.get(child);
    if (!owned) {
      owned = new Set();
      state.logPipes.set(child, owned);
    }
    owned.add(detach);
  };

  const httpJson = (urlPath, options = {}) =>
    new Promise(resolve => {
      const host = state.host === "0.0.0.0" ? "127.0.0.1" : state.host;
      const payload = options.body ? JSON.stringify(options.body) : null;
      const headers = { Accept: "application/json" };
      if (payload) {
        headers["Content-Type"] = "application/json";
        headers["Content-Length"] = Buffer.byteLength(payload);
      }
      const control = Gate?.controlToken?.();
      if (control && (options.method ?? "GET").toUpperCase() !== "GET") {
        headers["X-CowStudio-Control"] = control;
      }
      const req = http.request(
        {
          hostname: host,
          port: state.port || Port(),
          path: urlPath,
          method: options.method ?? "GET",
          headers,
          timeout: options.timeout ?? Health_Timeout_Ms
        },
        res => {
          let data = "";
          res.on("data", chunk => (data += chunk));
          res.on("end", () => {
            try {
              resolve({ ok: res.statusCode === 200, status: res.statusCode, data: data ? JSON.parse(data) : null });
            } catch {
              resolve({ ok: res.statusCode === 200, status: res.statusCode, data: null });
            }
          });
        }
      );
      req.on("timeout", () => {
        req.destroy();
        resolve({ ok: false, status: 0, data: null });
      });
      req.on("error", () => resolve({ ok: false, status: 0, data: null }));
      if (payload) req.write(payload);
      req.end();
    });

  const probePort = (port, host) =>
    new Promise(resolve => {
      const socket = new net.Socket();
      const finish = value => {
        socket.destroy();
        resolve(value);
      };
      socket.setTimeout(1200);
      socket.once("connect", () => finish(true));
      socket.once("timeout", () => finish(false));
      socket.once("error", () => finish(false));
      socket.connect(port, host);
    });

  const health = async () => {
    const result = await httpJson("/api/system/health");
    return result.ok ? result.data : null;
  };

  const waitReady = async (child, operation, timeoutMs = Ready_Timeout_Ms) => {
    const deadline = Date.now() + timeoutMs;
    let failure = "";
    const onError = err => {
      if (!failure) failure = err?.message || "spawn error";
    };
    const onExit = (code, signal) => {
      if (!failure) failure = `code=${code} signal=${signal}`;
    };
    child.once("error", onError);
    child.once("exit", onExit);
    const hasFailed = () => failure || Number.isInteger(child.exitCode) || typeof child.signalCode === "string";
    try {
      while (Date.now() < deadline) {
        if (state.released || state.operation !== operation || state.child !== child || hasFailed()) return null;
        const data = await health();
        if (state.released || state.operation !== operation || state.child !== child || hasFailed()) return null;
        if (data?.status === "ok") return data;
        await new Promise(resolve => setTimeout(resolve, 800));
      }
      return null;
    } finally {
      child.removeListener("error", onError);
      child.removeListener("exit", onExit);
    }
  };

  const waitDown = async (timeoutMs = Exit_Grace_Ms) => {
    const host = state.host === "0.0.0.0" ? "127.0.0.1" : state.host;
    const port = state.port || Port();
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (!(await probePort(port, host))) return true;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    return false;
  };

  const Studio_Wait_Exit = (child, timeoutMs) => {
    if (!child || Number.isInteger(child.exitCode) || typeof child.signalCode === "string") return Promise.resolve(true);
    return new Promise(resolve => {
      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        child.removeListener?.("exit", onExit);
        child.removeListener?.("close", onExit);
        resolve(value);
      };
      const onExit = () => finish(true);
      const timer = setTimeout(() => finish(false), timeoutMs);
      child.once("exit", onExit);
      child.once("close", onExit);
    });
  };

  const CerberusTier = () => {
    try {
      return ctx.Cerberus?.getInstance?.()?.tier ?? 0;
    } catch {
      return 0;
    }
  };

  const ensureInstalled = async (logger, options = {}) => {
    const Hades = Resolve_Hades(ctx, logger);
    const root = StudioPath();
    if (!root) return { ok: false, reason: "CowStudio 的目录还没配置" };
    if (!(await ensureDirs())) return { ok: false, reason: "CowStudio 目录写不进去" };
    if (!readPackage()) {
      return { ok: false, reason: "没找到 CowStudio 的 package.json，确认部署包里有没有带 CowStudio" };
    }
    if (!Deps?.ensure) return { ok: false, reason: "依赖安装模块还没准备好" };
    if (CerberusTier() === 1) return { ok: false, reason: "内存不够，已跳过依赖安装" };

    const result = await Deps
      .ensure(root, {
        logger: Hades,
        force: !!options.force,
        label: "CowStudio",
        rid: "CowStudio",
        frozenFirst: true,
        respectMemory: true,
        lockFiles: Studio_Locks,
        markers: Studio_Markers,
        markerFile: ".mbt-installed.json"
      })
      .catch(err => ({ ok: false, reason: err?.message ?? String(err) }));

    if (!result.ok) {
      report?.({ code: "studio.install-failed", level: "warn", message: `CowStudio 依赖没装上：${result.reason ?? "原因还不清楚"}` });
      return { ok: false, reason: result.reason ?? "依赖没装上，可以看看日志" };
    }
    state.installed = true;
    return { ok: true, skipped: !!result.skipped, manager: result.manager ?? null };
  };

  const ipcSend = (child, payload) => {
    try {
      if (child && child.connected) child.send(payload);
    } catch {}
  };

  const abortTasks = () => {
    for (const controller of state.tasks.values()) controller.abort("bridge-teardown");
    state.tasks.clear();
    for (const [, entry] of state.taskPending) {
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(new Error("CowStudio 任务连接已断开"));
    }
    state.taskPending.clear();
  };

  const dispatchTask = (taskType, params = {}, options = {}) => {
    const child = state.child;
    if (!child || !child.connected) {
      return Promise.reject(new Error("CowStudio 任务连接不可用（进程没托管，或者已经脱离）"));
    }
    const id = ++state.taskSeq;
    const taskId = options.taskId || `mbt-${taskType.toLowerCase()}-${id}`;
    const timeoutMs = options.timeoutMs ?? 120000;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        state.taskPending.delete(id);
        reject(new Error(`CowStudio 任务超时：${taskType}（${timeoutMs}ms）`));
      }, timeoutMs);
      timer.unref();
      state.taskPending.set(id, { taskId, taskType, resolve, reject, timer, onProgress: options.onProgress });
      ipcSend(child, { type: "task:dispatch", id, payload: { taskId, taskType, params } });
    });
  };

  const cancelTask = (taskId, reason = "cancelled-by-plugin") => {
    const child = state.child;
    if (!child || !child.connected) return false;
    ipcSend(child, { type: "task:cancel", id: ++state.taskSeq, payload: { taskId, reason } });
    return true;
  };

  const settleTask = (msg, isError) => {
    const payload = msg?.payload ?? {};
    let entry = typeof msg?.id === "number" ? state.taskPending.get(msg.id) : null;
    let key = msg?.id;
    if (!entry && payload.taskId) {
      for (const [id, candidate] of state.taskPending) {
        if (candidate.taskId === payload.taskId) {
          entry = candidate;
          key = id;
          break;
        }
      }
    }
    if (!entry) return;
    state.taskPending.delete(key);
    if (entry.timer) clearTimeout(entry.timer);
    if (isError) entry.reject(new Error(String(payload.error ?? "CowStudio 任务没成功")));
    else entry.resolve(payload.result);
  };

  const relayTaskProgress = msg => {
    const payload = msg?.payload ?? {};
    if (!payload.taskId) return;
    for (const entry of state.taskPending.values()) {
      if (entry.taskId !== payload.taskId) continue;
      try {
        entry.onProgress?.(payload);
      } catch {}
    }
  };

  const onDownloadStart = async (child, payload, logger) => {
    const taskId = payload?.taskId || `ipc-${Date.now()}`;
    const repos = Array.isArray(payload?.repos) ? payload.repos : [];
    const options = payload?.options ?? {};
    const fail = error => ipcSend(child, { type: "download:error", payload: { taskId, sessionId: taskId, error } });
    const install = global[Community_Headless_Symbol];
    if (typeof install !== "function") return fail("社区图库模块没加载，下载不了");
    if (!options.url) return fail("没有仓库地址");
    if (state.tasks.has(taskId)) return;
    const controller = new AbortController();
    state.tasks.set(taskId, controller);
    const emit = (progress, taskState, detail) =>
      ipcSend(child, {
        type: "download:progress",
        payload: { taskId, sessionId: taskId, repo: repos[0] ?? 0, progress, bytes: 0, speed: 0, state: taskState, nodeName: detail || "" }
      });
    try {
      emit(0, "TRANSFERRING", "任务已受理");
      const result = await install({
        url: options.url,
        alias: options.alias,
        signal: controller.signal,
        onStage: ({ stage, progress, detail }) => emit(progress, stage === "done" ? "done" : "TRANSFERRING", detail)
      });
      emit(100, "done", `安装完成，同步 ${result?.syncedCount ?? 0} 个文件`);
      ipcSend(child, { type: "download:complete", payload: { taskId, sessionId: taskId, success: true, alias: result?.alias ?? "", syncedCount: result?.syncedCount ?? 0 } });
    } catch (err) {
      const message = err?.message ?? String(err);
      emit(0, "failed", message);
      fail(message);
    } finally {
      state.tasks.delete(taskId);
    }
  };

  const onIpcMessage = (msg, child, logger) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "download:start") void onDownloadStart(child, msg.payload ?? {}, logger);
    else if (msg.type === "download:cancel") {
      const controller = state.tasks.get(msg.payload?.taskId);
      if (controller) controller.abort("cowstudio-cancel");
    } else if (msg.type === "TASK_DONE") settleTask(msg, false);
    else if (msg.type === "TASK_ERROR") settleTask(msg, true);
    else if (msg.type === "TASK_PROGRESS") relayTaskProgress(msg);
    else if (msg.type === "TASK_STATS_ACK") {
      const entry = typeof msg.id === "number" ? state.taskPending.get(msg.id) : null;
      if (entry) {
        state.taskPending.delete(msg.id);
        if (entry.timer) clearTimeout(entry.timer);
        entry.resolve(msg.payload?.stats ?? null);
      }
    }
  };

  const markStatus = (status, reason = "") => {
    state.status = status;
    state.reason = reason;
  };

  const Required_Contract = [
    "COWSTUDIO_PROJECT_PATH",
    "COWSTUDIO_REPO_BASE_DIR",
    "COWCOO_YUNZAI_PATH",
    "COWCOO_RESOURCES_PATH",
    "MIAO_PLUGIN_PATH",
    "REPO_NAMES",
    "MAIN_REPO_NAME",
    "GALLERY_FOLDERS"
  ];

  const Bridge_Token_File = () => {
    const paths = MiaoPluginMBT?.Paths ?? {};
    const root = paths.YzPath ?? null;
    return root ? path.join(root, "temp", "CowCoo", "StudioBridgeToken") : null;
  };

  const Bridge_Token_Load = () => {
    const file = Bridge_Token_File();
    if (!file) return null;
    try {
      const raw = fs.readFileSync(file, "utf8").trim();
      return /^[0-9a-f]{64}$/i.test(raw) ? raw.toLowerCase() : null;
    } catch {
      return null;
    }
  };

  const Bridge_Token_Ensure = () => {
    const existing = Bridge_Token_Load();
    if (existing) return existing;
    const token = crypto.randomBytes(32).toString("hex");
    const file = Bridge_Token_File();
    if (file) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, token, { encoding: "utf8", mode: 0o600 });
        return token;
      } catch {
        return token;
      }
    }
    return token;
  };

  const Bridge_Token = Bridge_Token_Ensure();
  process.env.COWSTUDIO_BRIDGE_TOKEN = Bridge_Token;

  const runtimeEnv = () => {
    const paths = MiaoPluginMBT?.Paths ?? {};
    const yz = paths.YzPath ?? process.cwd();
    const repoRoot = paths.CowCooRepoRoot ?? path.join(yz, "resources", "CowCoos");
    return {
      COWSTUDIO_PROJECT_PATH: paths.StudioPath ?? "",
      COWSTUDIO_WORKSPACE_PATH: repoRoot,
      COWSTUDIO_REPO_BASE_DIR: repoRoot,
      COWSTUDIO_BRIDGE_TOKEN: Bridge_Token ?? "",
      COWCOO_YUNZAI_PATH: yz,
      COWCOO_RESOURCES_PATH: path.join(yz, "resources"),
      MIAO_PLUGIN_PATH: paths.MiaoPluginPath ?? "",
      COWSTUDIO_BROWSER_PATH: Morpheus?.BrowserPath ?? "",
      REPO_NAMES: repoList().join(","),
      MAIN_REPO_NAME: mainRepoName(),
      GALLERY_FOLDERS: galleryFolders().join(","),
      ...(Gate?.runtimeEnv?.() ?? {})
    };
  };

  const contractIssues = () => {
    const contract = runtimeEnv();
    const authReady = !!(contract.COWSTUDIO_AUTH_SEED && String(contract.COWSTUDIO_AUTH_SEED).trim());
    const required = [...Required_Contract, ...(authReady && Gate?.requiredKeys ? Gate.requiredKeys() : [])];
    return required.filter(key => !String(contract[key] ?? "").trim());
  };

  const repoList = () => {
    const paths = MiaoPluginMBT?.Paths ?? {};
    const names = [];
    for (let i = 1; i <= 6; i++) {
      const key = i === 1 ? "MountRepoPath" : `MountRepoPath${i}`;
      const value = paths[key];
      if (value) names.push(path.basename(value));
    }
    return names;
  };

  const mainRepoName = () => {
    const mount = MiaoPluginMBT?.Paths?.MountRepoPath;
    return mount ? path.basename(mount) : "Miao-Plugin-MBT";
  };

  const galleryFolders = () => Nomos?.DirNames ?? [];

  const spawnStudio = async (logger, operation) => {
    if (state.released || state.operation !== operation) return { ok: false, canceled: true };
    const Hades = Resolve_Hades(ctx, logger);
    const root = StudioPath();
    const entry = resolveEntry();
    if (!root || !entry) return { ok: false, reason: "没找到 CowStudio 的启动入口（server/index.js 或 server/index.ts）" };

    state.port = Port();
    state.host = Host();

    const occupied = await probePort(state.port, state.host === "0.0.0.0" ? "127.0.0.1" : state.host);
    if (state.released || state.operation !== operation) return { ok: false, canceled: true };
    if (occupied) {
      const existing = await health();
      if (state.released || state.operation !== operation) return { ok: false, canceled: true };
      if (existing?.status === "ok") {
        state.pid = existing.pid ?? null;
        state.detached = true;
        state.adopted = true;
        state.managed = false;
        markStatus("running", "复用已运行实例");
        return { ok: true, adopted: true, pid: state.pid };
      }
      return { ok: false, reason: `端口 ${state.port} 已被其它进程占用` };
    }

    const issues = contractIssues();
    if (issues.length > 0) {
      const reason = `启动参数少了 ${issues.join("、")}（CowStudio 没有本地模式，参数不齐启动不了）`;
      Hades.E("CowStudio 启动参数不完整:", new Error(reason));
      markStatus("failed", reason);
      return { ok: false, reason };
    }

    const env = {
      ...process.env,
      ...runtimeEnv(),
      PORT: String(state.port),
      HOST: state.host,
      MBT_MODE: "managed"
    };
    if (!env.UV_THREADPOOL_SIZE) env.UV_THREADPOOL_SIZE = "16";

    const stdio = ["ignore", "pipe", "pipe", "ipc"];
    if (state.released || state.operation !== operation) return { ok: false, canceled: true };
    const child = spawn(process.execPath, [entry.file, ...entry.args], {
      cwd: root,
      env,
      stdio,
      detached: false,
      windowsHide: true,
      shell: false
    });

    state.child = child;
    state.pid = child.pid ?? null;
    state.detached = false;
    state.adopted = false;
    state.managed = true;
    markStatus("starting");
    MiaoPluginMBT?.MBTProcc?.register?.(child);
    pipeLog(child.stdout, "info", logger, child);
    pipeLog(child.stderr, "error", logger, child);
    child.once("close", () => Detach_Pipes(child));
    child.on("message", msg => onIpcMessage(msg, child, logger));

    child.once("error", err => {
      if (state.child !== child) return;
      Hades.E("CowStudio 启动失败:", err);
      state.child = null;
      state.pid = null;
      markStatus("failed", err?.message ?? "spawn error");
    });

    child.once("exit", (code, signal) => onProcessExit(child, code, signal, logger));

    const ready = await waitReady(child, operation);
    if (state.released || state.operation !== operation) return { ok: false, canceled: true };
    if (state.child !== child) return { ok: false, reason: state.reason || "CowStudio 进程提前退出" };
    if (!ready) {
      markStatus("failed", "启动超时（健康检查没通过）");
      await stop(logger, { silent: true, skipStarting: true }).catch(() => {});
      return { ok: false, reason: `CowStudio 启动超时了，可以看看 ${path.join(root, "studio.log")}` };
    }
    markStatus("running");
    return { ok: true, pid: state.pid, mode: ready.mode ?? "standalone" };
  };

  const onProcessExit = (child, code, signal, logger) => {
    if (state.child !== child) return;
    state.child = null;
    state.pid = null;
    if (state.released) {
      if (state.backoffTimer) {
        clearTimeout(state.backoffTimer);
        state.backoffTimer = null;
      }
      markStatus("stopped");
      return;
    }
    if (state.status === "stopping" || state.restarting) {
      markStatus("stopped");
      return;
    }
    const Hades = Resolve_Hades(ctx, logger);
    Hades.W(`CowStudio 异常退出 (code=${code} signal=${signal})`);
    report?.({ code: "studio.crashed", level: "warn", message: `CowStudio 异常退出 (code=${code} signal=${signal})`, data: { code, signal } });
    markStatus("crashed", `code=${code} signal=${signal}`);
    scheduleRestart(logger, state.operation);
  };

  const scheduleRestart = async (logger, operation = state.operation) => {
    if (state.released || state.operation !== operation || state.restarting || state.backoffTimer) return;
    const now = Date.now();
    state.crashAt = state.crashAt.filter(at => now - at < Crash_Window_Ms).concat(now);
    if (state.crashAt.length > Crash_Limit) {
      markStatus("degraded", `10 分钟内崩溃 ${state.crashAt.length} 次，已停止自动拉起`);
      Resolve_Hades(ctx, logger).E(`CowStudio 连续崩溃 ${state.crashAt.length} 次，已停止自动拉起:`, new Error("查看 studio.log 后重新发 #咕咕牛登录"));
      report?.({ code: "studio.degraded", level: "error", message: `CowStudio 连续崩溃 ${state.crashAt.length} 次，已停止自动拉起` });
      return;
    }
    const delay = Restart_Backoff_Ms[Math.min(state.crashAt.length - 1, Restart_Backoff_Ms.length - 1)];
    const backoffTimer = setTimeout(async () => {
      if (state.backoffTimer === backoffTimer) state.backoffTimer = null;
      if (state.released || state.operation !== operation) return;
      state.restarting = true;
      try {
        const result = await start(logger, { silent: true, skipInstall: true });
        if (!result.ok) scheduleRestart(logger);
      } finally {
        state.restarting = false;
      }
    }, delay);
    state.backoffTimer = backoffTimer;
    state.backoffTimer?.unref();
  };

  const start = (logger, options = {}) => {
    if (state.status === "running" && state.child) return Promise.resolve({ ok: true, skipped: true, pid: state.pid });
    if (state.status === "stopping" && state.child && !state.stopping) return Promise.resolve({ ok: false, reason: "CowStudio 未能及时退出" });
    if (state.starting && !state.stopping && !state.releasing) return state.starting;
    const operation = ++state.operation;
    state.released = false;
    const runner = async () => {
      if (state.stopping) {
        const stopped = await state.stopping;
        if (!stopped?.ok) return stopped;
      }
      if (state.releasing) await state.releasing;
      if (state.released || state.operation !== operation) return { ok: false, canceled: true };
      const root = StudioPath();
      if (!root) return { ok: false, reason: "CowStudio 的目录还没配置" };
      await ChannelMod?.ensure?.(logger).catch(() => {});
      if (state.released || state.operation !== operation) return { ok: false, canceled: true };
      if (!options.skipInstall) {
        const install = await ensureInstalled(logger, { force: !!options.force });
        if (state.released || state.operation !== operation) return { ok: false, canceled: true };
        if (!install.ok) {
          markStatus("install-failed", install.reason);
          return install;
        }
      }
      return await spawnStudio(logger, operation);
    };
    const task = Serial ? Serial.run(runner, { id: "StudioStart", wait: 120000 }) : runner();
    const starting = Promise.resolve(task)
      .catch(err => ({ ok: false, reason: err?.message ?? String(err) }))
      .finally(() => {
        if (state.starting === starting) state.starting = null;
      });
    state.starting = starting;
    return starting;
  };

  const Studio_Stop = async (logger = getCore?.(), options = {}) => {
    if (state.backoffTimer) {
      clearTimeout(state.backoffTimer);
      state.backoffTimer = null;
    }
    abortTasks();
    const child = state.child;
    if (!child) {
      if (state.detached && state.port > 0) {
        await httpJson("/api/system/shutdown", { method: "POST", body: { reason: "plugin-control" } });
        const down = await waitDown();
        state.detached = false;
        if (!down) {
          markStatus("failed", "关停后端口未释放");
          return { ok: false, reason: "CowStudio 未能及时退出，端口仍被占用" };
        }
      }
      markStatus("stopped");
      return { ok: true, skipped: true };
    }
    markStatus("stopping");
    await httpJson("/api/system/shutdown", { method: "POST", body: { reason: "plugin-control" } });
    let exited = await Studio_Wait_Exit(child, Exit_Grace_Ms);
    if (!exited) {
      if (process.platform === "win32" && child.pid) {
        spawn("taskkill", ["/pid", String(child.pid), "/f", "/t"], { windowsHide: true, stdio: "ignore" }).on("error", () => {});
      } else if (child.pid) {
        try {
          process.kill(child.pid, "SIGKILL");
        } catch {}
      }
      exited = await Studio_Wait_Exit(child, Kill_Grace_Ms);
    }
    if (!exited) {
      if (state.child === child) markStatus("stopping");
      return { ok: false, reason: "CowStudio 未能及时退出" };
    }
    if (state.child === child) {
      state.child = null;
      state.pid = null;
    }
    markStatus("stopped");
    return { ok: true };
  };

  const stop = (logger = getCore?.(), options = {}) => {
    if (state.stopping) return state.stopping;
    state.operation++;
    const stopping = (async () => {
      const starting = state.starting;
      if (!options.skipStarting && starting) await starting;
      return await Studio_Stop(logger, options);
    })().finally(() => {
      if (state.stopping === stopping) state.stopping = null;
    });
    state.stopping = stopping;
    return stopping;
  };

  const restart = async (logger, options = {}) => {
    const stopped = await stop(logger);
    if (!stopped.ok) return stopped;
    return await start(logger, options);
  };

  const release = () => {
    if (state.releasing) return state.releasing;
    state.operation++;
    state.released = true;
    const releasing = (async () => {
      if (state.backoffTimer) {
        clearTimeout(state.backoffTimer);
        state.backoffTimer = null;
      }
      abortTasks();
      const starting = state.starting;
      if (starting) await starting;
      if (state.backoffTimer) {
        clearTimeout(state.backoffTimer);
        state.backoffTimer = null;
      }
      if (state.child) MiaoPluginMBT?.MBTProcc?.preserve?.(state.child);
      Detach_Pipes(state.child);
      state.child = null;
      state.detached = false;
      state.adopted = false;
      state.managed = false;
      state.logStream?.end?.();
      state.logStream = null;
      if (Hestia?.unregister && state.regId) Hestia.unregister(state.regId);
      state.regId = null;
      return true;
    })().finally(() => {
      if (state.releasing === releasing) state.releasing = null;
    });
    state.releasing = releasing;
    return releasing;
  };

  const detach = () => {
    const detached = !!state.child;
    void release().catch(() => {});
    return detached;
  };

  const adopt = async logger => {
    const data = await health();
    if (data?.status !== "ok") return { ok: false };
    state.pid = data.pid ?? state.pid;
    state.port = data.port ?? Port();
    state.detached = !state.child;
    state.released = false;
    state.adopted = !state.child;
    state.managed = !!state.child;
    if (state.status !== "running") markStatus("running");
    return { ok: true, pid: state.pid, managed: state.managed };
  };

  const address = () => {
    const port = state.port || Port();
    const host = state.host || Host();
    const visible = host === "0.0.0.0" ? "127.0.0.1" : host;
    return `http://${visible}:${port}`;
  };

  const publicBases = () => {
    const port = state.port || Port();
    const host = state.host || Host();
    if (host !== "0.0.0.0") return [address()];
    const lan = (() => {
      try {
        return Hermes?.getLanIps?.() ?? [];
      } catch {
        return [];
      }
    })();
    return [address(), ...lan.map(ip => `http://${ip.includes(":") ? `[${ip}]` : ip}:${port}`)];
  };

  const prepareAuth = async logger => {
    const allowUnauth = Config().StudioAllowUnauth === true;
    if (!Gate?.ensureSeed) {
      if (allowUnauth) {
        Resolve_Hades(ctx, logger).W("CowStudio 登录验证模块未部署，已按 StudioAllowUnauth 允许无验证启动");
        return { ok: true, fingerprint: "", degraded: true, reason: "登录验证模块未部署" };
      }
      Resolve_Hades(ctx, logger).E("CowStudio 登录验证模块未部署，已拒绝启动:", new Error("发 #更新咕咕牛 同步 CowCoo/modules，或在配置里打开 StudioAllowUnauth"));
      return { ok: false, reason: "登录验证模块未部署" };
    }
    const result = await Gate.ensureSeed().catch(err => ({ ok: false, reason: err?.message ?? String(err) }));
    if (!result.ok) {
      if (result.degraded && allowUnauth) {
        Resolve_Hades(ctx, logger).W(`CowStudio 登录验证模块不可用，已按 StudioAllowUnauth 允许无验证启动: ${result.reason}`);
        return { ok: true, fingerprint: "", degraded: true, reason: result.reason ?? "登录验证模块未部署" };
      }
      Resolve_Hades(ctx, logger).E("CowStudio 登录验证初始化失败，已拒绝启动:", new Error(String(result.reason ?? "原因还不清楚")));
      return { ok: false, reason: result.reason ?? "登录密钥没生成出来" };
    }
    if (result.persisted === false) {
      Resolve_Hades(ctx, logger).W("CowStudio 登录密钥写不进去，本次凭证在重启后失效");
    }
    return { ok: true, fingerprint: result.fingerprint };
  };

  const syncAuthFingerprint = async (logger, fingerprint) => {
    if (!fingerprint) return false;
    const data = await health();
    const remote = data?.auth?.fingerprint;
    if (!remote || remote === fingerprint) return false;
    const Hades = Resolve_Hades(ctx, logger);
    if (data?.auth?.enabled === false) return false;
    Hades.W(`CowStudio 登录指纹不一致 (服务端 ${remote} / 本地 ${fingerprint})，重启实例以同步密钥`);
    report?.({ code: "studio.auth-drift", level: "warn", message: "CowStudio 登录指纹不一致，已准备重启实例同步密钥" });
    await stop(logger, { silent: true }).catch(() => {});
    return true;
  };

  const verifyStudioAuthCapability = async logger => {
    const data = await health();
    if (!data) return { ok: false, reason: "读不到 CowStudio 的健康信息" };
    if (!data.auth || typeof data.auth !== "object") {
      return { ok: false, reason: "当前 CowStudio 没有登录验证模块，发 #更新咕咕牛 同步 CowStudio 后再试" };
    }
    if (data.auth.enabled !== true) {
      return { ok: false, reason: "CowStudio 没启用登录验证（密钥没注入），重启机器人后再试" };
    }
    return { ok: true, fingerprint: data.auth.fingerprint };
  };

  const TTLDaysLabel = () => `${Gate?.snapshot?.()?.TTLDays ?? 7} 天`;

  const reload = async logger => {
    const running = state.status === "running" || (await health())?.status === "ok";
    if (!running) {
      const started = await start(logger, { force: true });
      return started.ok ? { ok: true, action: "start", pid: started.pid } : { ok: false, reason: started.reason };
    }
    const started = await restart(logger, { force: true });
    return started.ok ? { ok: true, action: "restart", pid: started.pid } : { ok: false, reason: started.reason };
  };

  const login = async e => {
    const logger = getCore?.();
    const Hades = Resolve_Hades(ctx, logger);
    if (!e?.reply) return false;
    try {
      if (!(await MiaoPluginMBT?.ICI?.())) {
        return Pheme ? Pheme.noRepo(e) : e.reply("咕咕牛图库还没下载，先发 #下载咕咕牛。", true);
      }
      const auth = await prepareAuth(logger);
      if (!auth.ok) {
        if (DocHub?.report) await DocHub.report(e, "CowStudio登录验证初始化", new Error(auth.reason ?? "auth init failed"), "", logger).catch(() => {});
        await Pheme?.quote?.(e, `CowStudio 的登录验证没初始化好：${auth.reason}\n看看登录密钥文件所在的目录能不能写，再发一次 #咕咕牛登录 试试。`);
        return true;
      }

      const running = state.status === "running" || (await health())?.status === "ok";
      if (!running) {
        await Pheme?.quote?.(e, "CowStudio 还没跑起来，正在启动（首次要装依赖，可能要几分钟）...");
      } else if (await syncAuthFingerprint(logger, auth.fingerprint)) {
        await Pheme?.quote?.(e, "CowStudio 登录密钥已更新，正在重启...");
      }

      const result = await start(logger);
      if (!result.ok) {
        await Pheme?.quote?.(e, `CowStudio 没启动起来：${result.reason ?? "原因还不清楚"}\n日志：${path.join(StudioPath() ?? ".", "studio.log")}`);
        if (DocHub?.report) await DocHub.report(e, "启动 CowStudio", new Error(result.reason ?? "start failed"), "", logger).catch(() => {});
        return true;
      }

      const capability = await verifyStudioAuthCapability(logger);
      if (!capability.ok) {
        if (auth.degraded) {
          const legacyLines = ["咕咕牛 CowStudio 已就绪，访问地址：", ...publicBases()];
          legacyLines.push("\n当前部署没有登录验证模块，站点还没启用登录验证；发 #更新咕咕牛 同步后就能启用。");
          const sent = await Pheme?.forward?.(e, legacyLines, "咕咕牛🐂 - CowStudio");
          if (!sent) await Pheme?.quote?.(e, legacyLines.join("\n"));
          return true;
        }
        Hades.W(`CowStudio 登录验证能力检查没通过: ${capability.reason}`);
        if (DocHub?.report) await DocHub.report(e, "CowStudio登录验证检查", new Error(capability.reason ?? "auth verify failed"), "", logger).catch(() => {});
        await Pheme?.quote?.(e, `CowStudio 已经起来了，但登录验证没通过：${capability.reason}\n地址：${address()}（这次没带访问凭证）`);
        return true;
      }

      const issued = Gate.issue?.() ?? { ok: false, reason: "登录验证模块未部署" };
      if (!issued.ok) {
        if (DocHub?.report) await DocHub.report(e, "CowStudio凭证发放", new Error(issued.reason ?? "token issue failed"), "", logger).catch(() => {});
        await Pheme?.quote?.(e, `CowStudio 已经起来了，但访问凭证没发出去：${issued.reason}`);
        return true;
      }

      const token = issued.token;
      const bases = publicBases();
      const links = bases.map(base => `${base}/?token=${encodeURIComponent(token)}`);
      const lines = ["咕咕牛 CowStudio 已就绪，访问地址：", ...links];
      lines.push(`\n凭证 ${TTLDaysLabel()} 内有效，过期后重新发 #咕咕牛登录。链接带访问凭证，记得别转发到无关群聊。`);
      if ((state.host || Host()) !== "0.0.0.0") {
        lines.push("需要局域网访问的话，可以把设置里的监听地址改成 0.0.0.0（凭证一样生效）。");
      }
      const ok = await Pheme?.forward?.(e, lines, "咕咕牛🐂 - CowStudio");
      if (!ok) await Pheme?.quote?.(e, lines.join("\n"));
      return true;
    } catch (err) {
      Hades.E("CowStudio 登录失败:", err);
      if (DocHub?.report) await DocHub.report(e, "CowStudio登录", err, "", logger).catch(() => {});
      throw err;
    }
  };

  const healthReport = async () => {
    const data = await health();
    return {
      status: state.status,
      reason: state.reason,
      pid: state.pid,
      port: state.port || Port(),
      host: state.host || Host(),
      address: address(),
      ready: data?.status === "ok",
      mode: data?.mode ?? null,
      managed: state.managed,
      adopted: state.adopted,
      taskChannel: !!(state.child && state.child.connected),
      auth: {
        enabled: !!(Gate?.snapshot?.()?.enabled),
        fingerprint: Gate?.fingerprint?.() ?? "",
        remote: data?.auth?.fingerprint ?? "",
        TTLDays: Gate?.snapshot?.()?.TTLDays ?? null,
        drift: !!(data?.auth?.fingerprint && Gate?.fingerprint?.() && data.auth.fingerprint !== Gate.fingerprint())
      }
    };
  };

  const afterProvision = async logger => {
    if (Config().StudioAutoInstall !== true) {
      return { ok: true, skipped: true };
    }
    await ChannelMod?.ensure?.(logger).catch(() => {});
    const install = await ensureInstalled(logger);
    if (!install.ok) {
      Resolve_Hades(ctx, logger).W(`CowStudio 自动部署没装成功: ${install.reason}`);
      return { ok: false, reason: install.reason };
    }
    if (Config().StudioAutoStart) {
      const started = await start(logger, { skipInstall: true });
      return started.ok ? { ok: true, started: true } : { ok: false, reason: started.reason };
    }
    return { ok: true, started: false };
  };

  const dispose = logger => {
    if (state.disposing) return state.disposing;
    if (state.released) return state.releasing ? state.releasing.then(() => false) : Promise.resolve(false);
    state.released = true;
    state.operation++;
    const disposing = (async () => {
      const stopped = await stop(logger, { silent: true }).catch(() => null);
      if (stopped?.ok !== true) return stopped ?? { ok: false, reason: "CowStudio 未能及时退出" };
      Detach_Pipes(state.child);
      state.logStream?.end?.();
      state.logStream = null;
      state.detached = false;
      if (Hestia?.unregister && state.regId) Hestia.unregister(state.regId);
      state.regId = null;
      return true;
    })().finally(() => {
      if (state.disposing === disposing) state.disposing = null;
    });
    state.disposing = disposing;
    return disposing;
  };

  const sync = async (logger, options = {}) => {
    const cfg = Config();
    const adopted = await adopt(logger);
    if (adopted.ok) await ChannelMod?.ensure?.(logger).catch(() => {});
    if (!adopted.ok && (options.autoStart ?? cfg.StudioAutoStart)) {
      return await start(logger);
    }
    return await reload(logger);
  };

  const digest = async () => {
    const report = await healthReport().catch(() => null);
    const ownership = report?.ready && report.managed === false ? "（接管中，未托管）" : "";
    const studioLine = report?.ready
      ? `CowStudio: 运行中 PID ${report.pid} @ ${report.address}${ownership}`
      : `CowStudio: ${report?.status ?? "missing"}${report?.reason ? ` (${report.reason})` : ""}`;
    const authLine = `登录验证: ${Gate?.describe?.() ?? "未启用"}`;
    return { studioLine, authLine };
  };

  const StudioSource = {
    ensureInstalled,
    start,
    stop,
    restart,
    reload,
    detach,
    release,
    adopt,
    sync,
    health,
    healthReport,
    login,
    afterProvision,
    dispose,
    address,
    digest,
    dispatchTask,
    cancelTask,
    taskChannelReady: () => !!(state.child && state.child.connected),
    contract: () => runtimeEnv(),
    contractIssues,
    channelStatus: () => ChannelMod?.status?.() ?? null,
    authSnapshot: () => (Gate?.snapshot?.() ?? { enabled: false, reason: "登录验证模块未部署" }),
    snapshot: () => ({ status: state.status, reason: state.reason, pid: state.pid, port: state.port || Port(), host: state.host || Host(), detached: state.detached, released: state.released, adopted: state.adopted, managed: state.managed, auth: Gate?.snapshot?.() ?? null })
  };

  if (Hestia?.registerStrong) {
    Hestia.registerStrong("Studio", state.regId, StudioSource, () => {
      return release();
    });
  }

  return StudioSource;
}

export default { Studio };
