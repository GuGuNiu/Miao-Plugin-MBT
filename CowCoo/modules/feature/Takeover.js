import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { Unseal_Text } from "../infra/Calypso.js";
import { Mirror_Join, Repo_Path_Of } from "../infra/Primitives.js";
import { Fault_Verdict_Of } from "../infra/Fault_Rules.js";
import { Resolve_Hades } from "../infra/Hades.js";

const Gh_Host_Name = Unseal_Text(["NJM6BB6o", "YryLjePn"]);
const Gh_Origin_Prefix = Unseal_Text(["RuE7wWiNQL", "66snvAIsbc", "z9XS_jtq"]);
const Gh_Ssh_Prefix = Unseal_Text(["T-gX9kBH", "9p8omiwJ", "CMYUz6g"]);
const Gh_Host_Esc = Gh_Host_Name.replace(/\./g, "\\.");
const Gh_Host_Pat = new RegExp(Gh_Host_Esc, "i");
const Gh_Ssh_Pat = new RegExp(`^${Gh_Ssh_Prefix.replace(/\./g, "\\.")}`, "i");
const Gh_Exact_Origin_Pat = new RegExp(`^https?:\\/\\/${Gh_Host_Esc}\\/?$`, "i");

const UpdateHook_Symbol = Symbol.for("Yz.CowCoo.MBT.UpdateHook.Patch.v2");
const Node_Reuse_TTL_Ms = 600000;
const Node_Attempt_Max = 3;
const Node_Relay_Ms = 120000;
const Relay_Deadline_Ms = 300000;
const Stall_Default_Ms = 120000;
const ByteIdle_Default_Ms = 45000;
const Pipe_Kill_Codes = new Set(["Scheduler_Abort", "E_Handshake_Timeout", "E_Git_Io_Stall", "E_Git_Byte_Idle_Timeout", "E_Git_Zombie_Idle", "E_Git_Speed_Floor", "ETIMEDOUT"]);
const Silence_Watchdog_Ms = 900000;
const Logger_Keys = ["trace", "debug", "info", "warn", "error", "fatal", "mark"];
const Never_Relay_Pat = /Authentication failed|not found|does not (?:exist|appear)|be overwritten by merge|Merge conflict|divergent branches|not a git repository/i;

let Active = null;
const Node_Routes = new Map();
const InFlight = new Set();

const originOf = (text) => {
  let inOrigin = false;
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    const section = line.match(/^\[([^\]]+)\]$/);
    if (section) {
      inOrigin = /^remote\s+"origin"$/i.test(section[1].trim());
      continue;
    }
    if (!inOrigin) continue;
    const url = line.match(/^url\s*=\s*(.+)$/i);
    if (url) return url[1].trim();
  }
  return "";
};

const routeKeyOf = (remote) => {
  const raw = String(remote ?? "").trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^[^/@]*@/, "").replace(/\/+$/, "").replace(/\.git$/i, "");
  const head = raw.replace(/^([^:/]+)[\/:].*$/, "$1").toLowerCase();
  const tail = raw.slice(head.length).replace(/^[\/:]/, "");
  return tail ? `${head}/${tail}` : head;
};

const pruneRoutes = () => {
  const now = Date.now();
  for (const [key, entry] of Node_Routes) if (now - entry.at >= Node_Reuse_TTL_Ms) Node_Routes.delete(key);
};

const scopeOf = (command) => String(command ?? "").match(/^\s*cd\s+"?plugins\/([^"\s]+?)"?\s*&&\s*/i)?.[1] ?? "";

const chainOf = (command) =>
  String(command ?? "")
    .replace(/^\s*cd\s+"?plugins\/[^"\s]+?"?\s*&&\s*/i, "")
    .split("&&")
    .map((sub) => sub.trim())
    .filter(Boolean);

const argvOf = (sub) => {
  const out = [];
  let buf = "";
  let quote = "";
  let quoted = false;
  for (const ch of String(sub ?? "")) {
    if (quote) {
      if (ch === quote) quote = "";
      else buf += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      quoted = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (buf || quoted) out.push(buf);
      buf = "";
      quoted = false;
      continue;
    }
    buf += ch;
  }
  if (buf || quoted) out.push(buf);
  return out;
};

const isUpdateChain = (chain) => (Array.isArray(chain) ? chain : []).some((sub) => /^git\s+(?:pull|fetch)(?:\s|$)/i.test(String(sub ?? "").trim()));

const faultOf = (text) => {
  const raw = String(text ?? "");
  if (!raw.trim()) return { relay: false, reason: "" };
  if (Never_Relay_Pat.test(raw)) return { relay: false, reason: "" };
  const reason = Fault_Verdict_Of(raw);
  return reason ? { relay: true, reason } : { relay: false, reason: "" };
};

const Instead_Of_Configs = (prefix, remoteUrl) => {
  const cleanPrefix = String(prefix ?? "").trim().replace(/\/+$/, "");
  const remote = String(remoteUrl ?? "").trim();
  if (!cleanPrefix || !Gh_Host_Pat.test(remote)) return [];
  const list = [`url.${Mirror_Join(cleanPrefix, `${Gh_Host_Name}/`)}.insteadOf=${Gh_Origin_Prefix}`];
  if (Gh_Ssh_Pat.test(remote)) list.push(`url.${cleanPrefix}/.insteadOf=${Gh_Ssh_Prefix}`);
  return list.filter((item) => /^[^\s=]+=[^\r\n]*$/.test(item));
};

const changeSummaryOf = (stdout, oldCommitId) => {
  const raw = String(stdout ?? "");
  const range = raw.match(/Updating\s+([0-9a-f]{4,40})\.\.([0-9a-f]{4,40})/i);
  const files = raw.match(/(\d+)\s+files?\s+changed/i);
  const parts = [];
  if (range) parts.push(`${range[1]}..${range[2]}`);
  else if (String(oldCommitId ?? "").trim()) parts.push(`原提交 ${String(oldCommitId).trim()}`);
  if (files) parts.push(`${files[1]} 个文件变更`);
  return parts.join("，");
};

const isUpToDate = (stdout) => /Already up|已经是最新/i.test(String(stdout ?? ""));

const noticeOf = (session) => {
  const plugin = String(session?.plugin ?? "").trim() || "该插件";
  if (session?.lock) return `【更新接管】${plugin} 已经在另一个更新流程里，这次不重复处理`;
  if (!session?.node && !session?.reason) return "";
  if (session?.node) {
    const head = session.upToDate ? `【更新接管】${plugin} 已通过 ${session.node} 节点确认已是最新` : `【更新接管】${plugin} 已通过 ${session.node} 节点完成更新`;
    const parts = [`耗时 ${Number(session.ms) || 0}s`];
    if (session.changeSummary) parts.push(session.changeSummary);
    return `${head}\n${parts.join("，")}${session.depsNote ?? ""}${session.restartNote ?? ""}`;
  }
  return `【更新接管】${plugin} 更新没成功（${session.reason || "打不开目标仓库"}）\n已尝试 ${Number(session.tried) || 0} 个节点，均未能完成\n等网络恢复后再试一次，或者发 #强制更新`;
};

export function Takeover(ctx = {}) {
  const { MiaoPluginMBT, DFC, MBTPipeControl, PoseidonSpear, YzPath, Cerberus = null, DocHub = null } = ctx;
  const Hades = Resolve_Hades(ctx);

  const Diagnose_Advice = (opName, err, contextInfo = "") => {
    try {
      const diagnosis = DocHub?._diagnose?.(opName, err, contextInfo);
      const listed = Array.isArray(diagnosis?.suggestionList) ? diagnosis.suggestionList[0] : "";
      return String(listed || "").trim();
    } catch {
      return "";
    }
  };

  const Config_Value = (key) => MiaoPluginMBT?.MBTConfig?.[key] ?? DFC?.[key];
  const Enabled = () => Config_Value("Takeover_Ops") === true;
  const sanitize = (text) => {
    const raw = String(text ?? "");
    try {
      return typeof PoseidonSpear?.sanitize === "function" ? PoseidonSpear.sanitize(raw) : raw;
    } catch {
      return raw;
    }
  };

  const PluginsRoot = () => path.join(YzPath, "plugins");
  const repoDirOf = (pluginName) => {
    const candidates = [path.join(PluginsRoot(), pluginName), path.resolve(process.cwd(), "plugins", pluginName)];
    for (const dir of candidates) {
      try {
        if (fs.existsSync(path.join(dir, ".git"))) return dir;
      } catch {}
    }
    return candidates[0];
  };

  const runDirect = async (repoDir, chain, stallMs, byteIdleMs, signal = null) => {
    const outs = [];
    let stderr = "";
    for (const sub of chain) {
      if (signal?.aborted) break;
      const argv = argvOf(sub);
      if (!argv.length || !/^git$/i.test(argv[0])) continue;
      try {
        const rst = await MBTPipeControl("git", argv.slice(1), { cwd: repoDir, Rid: "TAKEOVER", ...(signal ? { signal } : {}), constraints: { stallThreshold: stallMs, byteidleThreshold: byteIdleMs } });
        outs.push(String(rst?.stdout ?? ""));
        stderr += String(rst?.stderr ?? "");
      } catch (err) {
        const out = outs.filter(Boolean).join("\n").trim();
        const errText = (stderr + String(err?.stderr ?? "")).trim();
        const killed = Pipe_Kill_Codes.has(err?.code);
        const failErr = killed ? new Error(`更新接管：直连更新被中止（${err?.message ?? "未知原因"}）`) : new Error(`命令没跑成功：${err?.message ?? "未知错误"}`);
        failErr.code = err?.code ?? "FAILED";
        if (err?.signal) failErr.signal = err.signal;
        if (killed) failErr.relayReason = String(err?.message ?? "");
        return { error: failErr, stdout: out, stderr: errText, raw: { stdout: outs.join("\n"), stderr: errText } };
      }
    }
    const out = outs.filter(Boolean).join("\n").trim();
    return { error: null, stdout: out, stderr: String(stderr).trim(), raw: { stdout: outs.join("\n"), stderr } };
  };

  const clean = async (repoDir) => {
    const gitDir = path.join(repoDir, ".git");
    try {
      if (fs.existsSync(path.join(gitDir, "MERGE_HEAD"))) {
        try {
          await MBTPipeControl("git", ["merge", "--abort"], { cwd: repoDir, Rid: "TAKEOVER" }, 15000);
        } catch {
          try {
            await MBTPipeControl("git", ["reset", "--hard", "HEAD"], { cwd: repoDir, Rid: "TAKEOVER" }, 30000);
          } catch {}
        }
      }
    } catch {}
    const drops = [path.join(gitDir, "index.lock")];
    try {
      const packDir = path.join(gitDir, "objects", "pack");
      for (const name of fs.readdirSync(packDir)) if (/^(?:tmp_pack_|tmp_idx_)/.test(name)) drops.push(path.join(packDir, name));
    } catch {}
    for (const file of drops) {
      try {
        fs.rmSync(file, { force: true });
      } catch {}
    }
  };

  const eolConfigsOf = (repoDir) =>
    new Promise((resolve) => {
      execFile("git", ["config", "--get-regexp", "^core\\.(autocrlf|eol|safecrlf)$"], { cwd: repoDir, windowsHide: true, encoding: "utf8" }, (error, stdout) => {
        if (error) return resolve([]);
        resolve(
          String(stdout ?? "")
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => line.replace(/\s+/, "="))
            .filter((item) => /^[^\s=]+=[^\r\n]*$/.test(item))
        );
      });
    });

  const isLive = (name) => {
    try {
      return typeof PoseidonSpear?.isLive === "function" ? PoseidonSpear.isLive(name) !== false : true;
    } catch {
      return true;
    }
  };

  const pickNodes = (routeKey) => {
    const pool = Array.isArray(DFC?.F2Pool) ? DFC.F2Pool : [];
    const usable = pool
      .filter((node) => node && node.name && node.ClonePrefix)
      .filter((node) => node.name !== "GitHub" && !Gh_Exact_Origin_Pat.test(String(node.ClonePrefix).trim()))
      .filter((node) => isLive(node.name))
      .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
    if (usable.length === 0) return [];
    const cached = Node_Routes.get(routeKey);
    const reused = cached?.name ? usable.find((node) => node.name === cached.name) : null;
    if (reused && Date.now() - cached.at < Node_Reuse_TTL_Ms) return [reused, ...usable.filter((node) => node !== reused)].slice(0, Node_Attempt_Max);
    if (cached) Node_Routes.delete(routeKey);
    return usable.slice(0, Node_Attempt_Max);
  };

  const relay = async (session, repoDir, chain, remote, signal = null) => {
    const routeKey = routeKeyOf(remote);
    const nodes = pickNodes(routeKey);
    if (nodes.length === 0) return { ok: false, tried: 0 };
    const eolConfigs = await eolConfigsOf(repoDir);
    const deadline = Date.now() + Relay_Deadline_Ms;
    let tried = 0;
    let lastError = null;
    for (const node of nodes) {
      if (signal?.aborted || Date.now() >= deadline) break;
      tried++;
      await clean(repoDir);
      try {
        if (eolConfigs.length > 0) await MBTPipeControl("git", ["update-index", "--refresh"], { cwd: repoDir, Rid: "TAKEOVER", ...(signal ? { signal } : {}), gitConfigs: eolConfigs }, Node_Relay_Ms).catch(() => {});
        const gitConfigs = [...eolConfigs, ...Instead_Of_Configs(node.ClonePrefix, remote)];
        const outs = [];
        for (const sub of chain) {
          if (signal?.aborted) break;
          const argv = argvOf(sub);
          if (!argv.length || !/^git$/i.test(argv[0])) continue;
          const rst = await MBTPipeControl("git", argv.slice(1), { cwd: repoDir, Rid: "TAKEOVER", ...(signal ? { signal } : {}), gitConfigs }, Node_Relay_Ms);
          outs.push(String(rst?.stdout ?? ""));
        }
        pruneRoutes();
        Node_Routes.set(routeKey, { name: node.name, at: Date.now() });
        return { ok: true, node, tried, stdout: outs.filter(Boolean).join("\n").trim() };
      } catch (err) {
        lastError = err;
        if (Node_Routes.get(routeKey)?.name === node.name) Node_Routes.delete(routeKey);
      }
    }
    return { ok: false, tried, error: lastError };
  };

  const silence = {
    depth: 0,
    saved: null,
    target: null,
    timer: null,
    arm() {
      if (this.depth > 0) {
        this.depth++;
        return;
      }
      const target = globalThis.logger;
      if (!target) return;
      const saved = new Map();
      for (const key of Logger_Keys) {
        const fn = target[key];
        if (typeof fn !== "function") continue;
        saved.set(key, fn);
        try {
          target[key] = () => {};
        } catch {}
      }
      if (saved.size === 0) return;
      this.saved = saved;
      this.target = target;
      this.depth = 1;
      this.timer = setTimeout(() => this.reset(), Silence_Watchdog_Ms);
      this.timer.unref();
    },
    disarm() {
      if (this.depth > 1) {
        this.depth--;
        return;
      }
      this.reset();
    },
    reset() {
      this.depth = 0;
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      const saved = this.saved;
      const target = this.target;
      this.saved = null;
      this.target = null;
      if (!saved || !target) return;
      for (const [key, fn] of saved) {
        try {
          target[key] = fn;
        } catch {}
      }
    }
  };

  const armInstance = (instance, session) => {
    if (session.armed) return;
    session.armed = true;
    const e = instance?.e;
    if (e && typeof e.reply === "function") {
      session.replySaved = e.reply;
      session.replyOwner = e;
      try {
        e.reply = async () => false;
      } catch {}
    }
    if (Object.hasOwn(instance ?? {}, "reply") && typeof instance.reply === "function") {
      session.ownReply = instance.reply;
      session.messages = Array.isArray(instance.messages) ? instance.messages.length : -1;
      try {
        instance.reply = async () => false;
      } catch {}
    }
    silence.arm();
  };

  const disarmInstance = (instance, session) => {
    if (!session.armed) return;
    session.armed = false;
    if (session.replyOwner && session.replySaved) {
      try {
        session.replyOwner.reply = session.replySaved;
      } catch {}
    }
    if (session.ownReply) {
      try {
        instance.reply = session.ownReply;
      } catch {}
      if (Array.isArray(instance?.messages) && session.messages >= 0) instance.messages.length = session.messages;
    }
    silence.disarm();
  };

  const sendNotice = async (instance, session) => {
    const text = noticeOf(session);
    if (!text) return;
    try {
      if (Object.hasOwn(instance ?? {}, "reply") && typeof instance.reply === "function") {
        await instance.reply(text);
        return;
      }
      if (session.ownReply) {
        await session.ownReply.call(instance, text);
        return;
      }
      const e = instance?.e;
      if (typeof e?.reply === "function") await e.reply(text);
      else if (session.replySaved) await session.replySaved.call(session.replyOwner, text);
    } catch (err) {
      Hades.D(`更新接管结果通知没发出去: ${err?.message ?? err}`);
    }
  };

  const observe = async (instance, session, pluginName, repoDir, chain, direct) => {
    let remote = "";
    try {
      remote = originOf(fs.readFileSync(path.join(repoDir, ".git", "config"), "utf8"));
    } catch {
      return direct();
    }
    if (!Repo_Path_Of(remote)) return direct();
    const key = repoDir.toLowerCase();
    if (InFlight.has(key)) {
      session.plugin = String(instance?.typeName ?? "") || pluginName;
      session.lock = true;
      armInstance(instance, session);
      return { error: new Error("更新接管：该插件已经在另一个更新流程里"), stdout: "", stderr: "", raw: { stdout: "", stderr: "" } };
    }
    InFlight.add(key);
    try {
      const executeObserve = async (signal = null) => {
        const stallMs = Number(Config_Value("Takeover_Stall_Ms")) > 0 ? Number(Config_Value("Takeover_Stall_Ms")) : Stall_Default_Ms;
        const byteIdleMs = Number(Config_Value("Takeover_ByteIdle_Ms")) > 0 ? Number(Config_Value("Takeover_ByteIdle_Ms")) : ByteIdle_Default_Ms;
        const ret = await runDirect(repoDir, chain, stallMs, byteIdleMs, signal);
        session.plugin = String(instance?.typeName ?? "") || pluginName;
        if (!ret.error) {
          session.stdout = ret.stdout;
          return ret;
        }
        const reason = String(ret.error?.relayReason ?? "").trim();
        const fault = reason ? { relay: true, reason } : faultOf(`${ret.error?.message ?? ""}\n${ret.stderr ?? ""}\n${ret.stdout ?? ""}`);
        if (!fault.relay) return ret;
        const outcome = await relay(session, repoDir, chain, remote, signal);
        session.tried = outcome.tried;
        if (outcome.ok) {
          session.node = outcome.node.name;
          session.upToDate = isUpToDate(outcome.stdout);
          session.changeSummary = session.upToDate ? "" : changeSummaryOf(outcome.stdout, instance?.oldCommitId);
          session.stdout = outcome.stdout;
          return { error: null, stdout: outcome.stdout, stderr: "", raw: { stdout: outcome.stdout, stderr: "" } };
        }
        session.reason = fault.reason || "打不开目标仓库";
        const relayError = ret.error instanceof Error ? ret.error : new Error(String(ret.error?.message ?? session.reason));
        const advice = Diagnose_Advice("更新接管", relayError, `插件：${session.plugin || pluginName} | 已尝试节点：${Number(session.tried) || 0}`);
        const safeError = new Error(sanitize(relayError.message || String(relayError)));
        safeError.code = relayError.code;
        Hades?.E?.(`更新接管失败${advice ? `，可尝试 ${advice}` : ""}:`, safeError);
        armInstance(instance, session);
        return ret;
      };
      const scheduleTakeover = Cerberus?.getInstance?.()?.schedule;
      if (typeof scheduleTakeover === "function") {
        try {
          return await scheduleTakeover(
            {
              channel: "network_git",
              priority: "P2",
              orderingKey: `takeover:${key}`,
              kind: "takeover_update"
            },
            (taskCtx) => executeObserve(taskCtx?.signal || null)
          );
        } catch (err) {
          return { error: err, stdout: "", stderr: "", raw: { stdout: "", stderr: "" } };
        }
      }
      return await executeObserve(null);
    } finally {
      InFlight.delete(key);
    }
  };

  const Sessions = new WeakMap();

  const runUpdateHook = async (instance, origin, args) => {
    if (!Enabled()) return origin.apply(instance, args);
    const session = {
      at: Date.now(),
      plugin: String(instance?.typeName ?? ""),
      node: "",
      reason: "",
      tried: 0,
      ms: 0,
      lock: false,
      armed: false,
      upToDate: false,
      changeSummary: "",
      depsNote: "",
      restartNote: "",
      stdout: "",
      replySaved: null,
      replyOwner: null,
      ownReply: null,
      messages: -1
    };
    Sessions.set(instance, session);
    try {
      return await origin.apply(instance, args);
    } finally {
      Sessions.delete(instance);
      session.ms = Math.round((Date.now() - session.at) / 1000);
      session.plugin = String(instance?.typeName ?? "") || session.plugin;
      session.depsNote = instance?.isPkgUp === true ? "，接下来会自动安装依赖" : "";
      session.restartNote = instance?.isUp === true ? "，接下来会自动重启" : "";
      disarmInstance(instance, session);
      await sendNotice(instance, session);
    }
  };

  const execHook = async (instance, origin, args) => {
    const direct = () => origin.apply(instance, args);
    const session = Sessions.get(instance);
    if (!Enabled() || !session) return direct();
    const cmd = String(args[0] ?? "");
    const pluginName = String(args[1] ?? "").trim();
    const chain = chainOf(cmd);
    if (!pluginName || !isUpdateChain(chain)) return direct();
    if (!chain.every((sub) => /^git(?:\s|$)/i.test(sub))) return direct();
    const opts = args[2] ?? {};
    const repoDir = opts?.cwd ? path.resolve(YzPath, String(opts.cwd)) : repoDirOf(pluginName);
    return observe(instance, session, pluginName, repoDir, chain, direct);
  };

  const execSyncHook = async (instance, origin, args) => {
    const direct = () => origin.apply(instance, args);
    const session = Sessions.get(instance);
    if (!Enabled() || !session) return direct();
    const cmd = String(args[0] ?? "");
    const pluginName = scopeOf(cmd);
    const chain = chainOf(cmd);
    if (!pluginName || !isUpdateChain(chain)) return direct();
    if (!chain.every((sub) => /^git(?:\s|$)/i.test(sub))) return direct();
    return observe(instance, session, pluginName, repoDirOf(pluginName), chain, direct);
  };

  let Patched = null;
  let EntryRef = null;

  const loaderOf = async () => {
    const mod = await import(pathToFileURL(path.join(YzPath, "lib", "plugins", "loader.js")).href);
    return mod?.default ?? mod;
  };

  const findEntry = (loader) => {
    const list = Array.isArray(loader?.priority) ? loader.priority : [];
    for (const entry of list) {
      const proto = entry?.class?.prototype;
      if (!proto) continue;
      if (typeof proto.runUpdate !== "function") continue;
      if (typeof proto.updateAll !== "function") continue;
      if (typeof proto.exec !== "function" && typeof proto.execSync !== "function") continue;
      return entry;
    }
    return null;
  };

  const patch = (cls) => {
    const proto = cls.prototype;
    if (proto[UpdateHook_Symbol]) return proto[UpdateHook_Symbol];
    const record = { cls, exec: proto.exec, execSync: proto.execSync, runUpdate: proto.runUpdate };
    if (typeof record.runUpdate === "function") proto.runUpdate = function (...args) { return runUpdateHook(this, record.runUpdate, args); };
    if (typeof record.exec === "function") proto.exec = function (...args) { return execHook(this, record.exec, args); };
    if (typeof record.execSync === "function") proto.execSync = function (...args) { return execSyncHook(this, record.execSync, args); };
    proto[UpdateHook_Symbol] = record;
    return record;
  };

  const unpatch = () => {
    const record = Patched;
    Patched = null;
    EntryRef = null;
    if (!record?.cls?.prototype) return;
    const proto = record.cls.prototype;
    if (typeof record.runUpdate === "function") proto.runUpdate = record.runUpdate;
    if (typeof record.exec === "function") proto.exec = record.exec;
    if (typeof record.execSync === "function") proto.execSync = record.execSync;
    try {
      delete proto[UpdateHook_Symbol];
    } catch {}
  };

  const Ensure = async () => {
    try {
      const entry = findEntry(await loaderOf());
      if (!entry) return false;
      EntryRef = entry;
      if (Patched && Patched.cls === entry.class) return true;
      const existing = entry.class.prototype[UpdateHook_Symbol];
      if (existing) {
        Patched = existing;
        return true;
      }
      Patched = patch(entry.class);
      return true;
    } catch (err) {
      return false;
    }
  };

  const Install = () => Ensure();

  const ApplySwitch = async (on) => {
    if (on === true) await Ensure();
    return true;
  };

  const dispose = () => {
    silence.reset();
    InFlight.clear();
    Node_Routes.clear();
    unpatch();
    if (Active === instance) Active = null;
  };

  const instance = { Install, Ensure, ApplySwitch, dispose };
  Active = instance;
  return instance;
}

export function dispose() {
  try {
    Active?.dispose();
  } catch {}
  Active = null;
}

export { originOf, scopeOf, chainOf, argvOf, isUpdateChain, faultOf, Instead_Of_Configs, changeSummaryOf, isUpToDate, noticeOf };
export default { Takeover, dispose };
