import fs from "node:fs";
import https from "node:https";
import http from "node:http";
import tls from "node:tls";
import net from "node:net";
import dns from "node:dns";
import zlib from "node:zlib";
import os from "node:os";
import fsPromises from "node:fs/promises";
import { statfs } from "node:fs/promises";
import { EventEmitter } from "node:events";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import yaml from "yaml";
import crypto from "node:crypto";
import template from "art-template";
import PuppCow from "puppeteer";
import common from "../../lib/common/common.js";
import dgram from "node:dgram";
import { Worker } from "node:worker_threads";
const Runtime_NS_Symbol = Symbol.for("Yz.CowCoo.MBT.Runtime.v3");
const Hades_Symbol = Symbol.for("Yz.CowCoo.MBT.Hades.Entry");
const Moirai_Slot = "moirai";
const Trap_Slot = "signalTrap";
const Dominus_Slot = "dominus";
const Hestia_Slot = "hestia";
const Lethe_Slot = "lethe";
const Cer_Slot = "cerberus";
const Store_Slot = "cowstore";
const BotExit_Slot = "botExit";
const Boot_Slot = "bootCtrl";
const Spear_State_Slot = "spearState";
const Spear_Stats_Slot = "spearStats";
const Charon = "『咕咕牛』";
const getCore = () => global.logger || console;
const withResolvers = () => {
  if (typeof Promise.withResolvers === "function") return Promise.withResolvers();
  let resolve = () => {};
  let reject = () => {};
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const Diskless_Ref_Pat = /(?:\s(?:src|href|poster|data-src)\s*=\s*["']([^"']+)["']|url\(\s*["']?([^"')]+?)["']?\s*\))/g;
const Diskless_Safe_Pat = /^(?:data:|https?:\/\/|\/\/|file:\/\/|#)/i;
const isDisklessHtml = (html) => {
  for (const m of String(html || "").matchAll(Diskless_Ref_Pat)) {
    const ref = (m[1] || m[2] || "").trim();
    if (ref && !Diskless_Safe_Pat.test(ref)) return false;
  }
  return true;
};

const Allowed_Render_Option_Keys = new Set([
  "tplFile",
  "htmlContent",
  "tplName",
  "data",
  "imgType",
  "navOpts",
  "pageBoundingRect",
  "width",
  "padding",
  "Transparent_Background",
  "MorpheusSignal",
  "logger",
  "backend",
  "signal"
]);

const Next_Op_Identity = (prefix = "OP") => `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;

const Build_Settlement_Receipt = ({
  operationId = Next_Op_Identity("OP"),
  attemptId = Next_Op_Identity("AT"),
  resource = "unknown",
  instanceId = null,
  generation = Moirai.currentGen,
  stopped = false,
  exited = "notApplicable",
  closed = "notApplicable",
  descendantsDone = "notApplicable",
  socketsDone = "notApplicable",
  registryCleared = false,
  unsupported = [],
  failed = []
} = {}) => ({
  operationId,
  attemptId,
  resource,
  instanceId,
  generation,
  stopped: Boolean(stopped),
  exited,
  closed,
  descendantsDone,
  socketsDone,
  registryCleared: Boolean(registryCleared),
  unsupported: Array.isArray(unsupported) ? unsupported : [],
  failed: Array.isArray(failed) ? failed : [],
  settled: Boolean(stopped) && (!Array.isArray(failed) || failed.length === 0)
});

const Sleep_Abortable = (ms, signal = null) =>
  new Promise((resolve, reject) => {
    const duration = Math.max(0, Number(ms) || 0);
    if (signal?.aborted) {
      const err = new Error(String(signal.reason || "任务已中止"));
      err.code = "ABORT_ERR";
      err.name = "AbortError";
      return reject(err);
    }
    if (duration === 0) return resolve();
    let timer = null;
    const onAbort = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      signal?.removeEventListener("abort", onAbort);
      const err = new Error(String(signal?.reason || "任务已中止"));
      err.code = "ABORT_ERR";
      err.name = "AbortError";
      reject(err);
    };
    timer = setTimeout(() => {
      timer = null;
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, duration);
    timer.unref?.();
    if (signal) signal.addEventListener("abort", onAbort);
  });

const Parse_Body_Width = (html) => {
  const text = String(html || "");
  const bodyTag = text.match(/<body[^>]*style\s*=\s*"([^"]*)"/i);
  if (bodyTag) {
    const inline = bodyTag[1].match(/width\s*:\s*(\d+)px/i);
    if (inline) return Number(inline[1]);
  }
  const bodyBlock = text.match(/(^|[^a-zA-Z0-9_.-])body\s*\{([^}]*)\}/i);
  if (bodyBlock) {
    const declared = bodyBlock[2].match(/width\s*:\s*(\d+)px/i);
    if (declared) return Number(declared[1]);
  }
  return null;
};

const isShallowRepo = (cwd) => fs.existsSync(path.join(String(cwd || ""), ".git", "shallow"));

const remoteRelayConfigs = (fromUrl, toUrl) => (fromUrl && toUrl && fromUrl !== "未知" && fromUrl !== toUrl ? [`url.${toUrl}.insteadOf=${fromUrl}`] : []);

const Cgroup_Probe_TTL_Ms = 30000;
let Cgroup_Mem_Cache = { at: 0, freeBytes: null };
const probeCgroupMemFree = (probeRoot = "/sys/fs/cgroup") => {
  const now = Date.now();
  if (Cgroup_Mem_Cache.freeBytes !== null && now - Cgroup_Mem_Cache.at < Cgroup_Probe_TTL_Ms) return Cgroup_Mem_Cache.freeBytes;
  let freeBytes = null;
  try {
    const maxRaw = fs.readFileSync(path.join(probeRoot, "memory.max"), "utf8").trim();
    const curRaw = fs.readFileSync(path.join(probeRoot, "memory.current"), "utf8").trim();
    if (maxRaw !== "max" && Number.isFinite(Number(maxRaw))) freeBytes = Math.max(0, Number(maxRaw) - (Number(curRaw) || 0));
  } catch {
    try {
      const v1Limit = fs.readFileSync(path.join(probeRoot, "memory", "memory.limit_in_bytes"), "utf8").trim();
      const v1Usage = fs.readFileSync(path.join(probeRoot, "memory", "memory.usage_in_bytes"), "utf8").trim();
      const limitNum = Number(v1Limit);
      if (Number.isFinite(limitNum) && limitNum > 0 && limitNum < 0x7ffffffffffff000) {
        freeBytes = Math.max(0, limitNum - (Number(v1Usage) || 0));
      }
    } catch {}
  }
  Cgroup_Mem_Cache = { at: now, freeBytes };
  return freeBytes;
};

const Win_Eol_Defaults = [["core.autocrlf", "true"], ["core.checkStat", "minimal"], ["core.fscache", "true"]];
const Win_Eol_Probe_TTL_Ms = 600000;
let Win_Eol_Cache = { at: 0, keys: [] };
const probeWinEolKeys = () => {
  const now = Date.now();
  if (Win_Eol_Cache.at > 0 && now - Win_Eol_Cache.at < Win_Eol_Probe_TTL_Ms) return Win_Eol_Cache.keys;
  let keys = [];
  try {
    const out = spawnSync("git", ["config", "--get-regexp", "^core\\.(autocrlf|eol|safecrlf|checkstat|fscache)$"], { encoding: "utf8", timeout: 8000, windowsHide: true });
    if (!out.error && out.stdout) keys = out.stdout.split("\n").map((l) => l.trim().split(/\s+/)[0]?.toLowerCase()).filter(Boolean);
  } catch {}
  Win_Eol_Cache = { at: now, keys };
  return keys;
};


class Moirai {
  static get _ns() {
    let wrap = global[Runtime_NS_Symbol];
    if (!wrap?.value || typeof wrap.value !== "object") {
      wrap = { __MBT_Gen: 0, __MBT_Created: Date.now(), value: {} };
      global[Runtime_NS_Symbol] = wrap;
    }
    return wrap.value;
  }

  static get _state() {
    const ns = this._ns;
    let st = ns[Moirai_Slot];
    if (!st || typeof st !== "object") {
      st = { gen: 0, trace: "init", timestamp: Date.now() };
      ns[Moirai_Slot] = st;
    }
    return st;
  }

  static get currentGen() {
    return this._state.gen;
  }

  static get owner() {
    return this._ns.owner ?? null;
  }

  static claimOwner(pkgRoot) {
    const ns = this._ns;
    if (!ns.owner?.pkgRoot) ns.owner = { pkgRoot, pid: process.pid, at: Date.now() };
    return ns.owner;
  }

  static bump(reason = "unknown") {
    const st = this._state;
    const now = Date.now();
    if (now - st.timestamp < 100 && st.trace === reason) {
      return st.gen;
    }
    const next = st.gen + 1;
    this._ns[Moirai_Slot] = { gen: next, trace: reason, timestamp: now };
    return next;
  }

  static slot(slot) {
    return this._ns[slot] ?? null;
  }

  static setSlot(slot, value) {
    this._ns[slot] = value;
    return value;
  }

  static clearSlot(slot) {
    delete this._ns[slot];
  }

  static dropNamespace() {
    delete global[Runtime_NS_Symbol];
  }

  static stamp(slot, value) {
    const gen = this.currentGen;
    const wrapper = {
      __MBT_Gen: gen,
      __MBT_Created: Date.now(),
      value
    };
    this._ns[slot] = wrapper;
    return wrapper;
  }


}

class BootRuntime {
  timer = null;
  hotswapTimer = null;
  immediate = null;
  deferred = null;
  gen = Moirai.currentGen;
  enteredGen = null;
  state = "uninitialized";
  disposed = false;
  retired = false;
  teardown = null;
  teardownPromise = null;

  get stale() {
    return this.disposed || this.gen !== Moirai.currentGen;
  }

  acceptInit(expectedState) {
    return !this.disposed && !this.retired && this.state === expectedState;
  }

  dispose() {
    this.disposed = true;
    this.state = "uninitialized";
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.hotswapTimer) {
      clearTimeout(this.hotswapTimer);
      this.hotswapTimer = null;
    }
    if (this.immediate) {
      clearImmediate(this.immediate);
      this.immediate = null;
    }
    this.enteredGen = null;
  }

  async retire(logger = console) {
    if (!this.teardownPromise) {
      const donePromise = (
        typeof this.teardown === "function"
          ? Promise.resolve().then(() => this.teardown(logger))
          : Promise.resolve({ ok: true })
      ).finally(() => {
        if (this.teardownPromise === donePromise) this.teardownPromise = null;
      });
      this.teardownPromise = donePromise;
    }
    const result = await this.teardownPromise;
    const ok = Array.isArray(result) ? true : result?.ok !== false;
    if (ok) {
      this.retired = true;
      this.dispose();
    }
    return result;
  }
}

class Hestia {
  static #g =
    Moirai.slot(Hestia_Slot) ??
    (() => {
      const s = {
        registry: new FinalizationRegistry((held) => {
          const cleanup = held.cleanup?.deref?.();
          Hestia.forceCleanup(held.id, held.owner, cleanup).catch(() => {});
        }),
        activeRes: new Map(),
        strongRes: new Map(),
        weakCleanups: new WeakMap(),
        pendingCleanups: new Map(),
        moduleGen: 0
      };
      Moirai.setSlot(Hestia_Slot, s);
      return s;
    })();

  static get activeGen() {
    return Math.max(this.#g.moduleGen, Moirai.currentGen);
  }

  static async advance(targetGen = Moirai.currentGen) {
    this.#g.moduleGen = Math.max(this.#g.moduleGen, targetGen);
    for (const [id, res] of this.#g.activeRes) {
      if (res.activeGen < this.#g.moduleGen - 1) {
        await this.forceCleanup(id, res.owner);
      }
    }
    for (const [id, res] of this.#g.strongRes) {
      if (res.activeGen < this.#g.moduleGen - 1) {
        await this.forceCleanup(id, res.owner);
      }
    }
    return this.#g.moduleGen;
  }

  static register(type, id, object, cleanup, owner = {}) {
    const ref = new WeakRef(object);
    const entry = { type, id, ref, owner, activeGen: this.activeGen, createdAt: Date.now() };
    this.#g.weakCleanups ??= new WeakMap();
    if (typeof cleanup === "function") {
      const cleanups = this.#g.weakCleanups.get(object) ?? new Map();
      cleanups.set(owner, cleanup);
      this.#g.weakCleanups.set(object, cleanups);
    }
    this.#g.activeRes.set(id, entry);
    this.#g.registry.register(object, { id, owner, cleanup: typeof cleanup === "function" ? new WeakRef(cleanup) : null }, owner);
    return id;
  }

  static registerStrong(type, id, object, cleanup, owner = {}) {
    const entry = { type, id, object, cleanup, owner, activeGen: this.activeGen, createdAt: Date.now() };
    this.#g.strongRes.set(id, entry);
    return id;
  }

  static unregister(id, owner) {
    const res = this.#g.activeRes.get(id) ?? this.#g.strongRes.get(id);
    if (!res || (owner && res.owner !== owner)) return false;
    if (this.#g.activeRes.get(id) === res) {
      const object = res.ref?.deref?.();
      const cleanups = object && this.#g.weakCleanups?.get(object);
      cleanups?.delete(res.owner);
      if (object && !cleanups?.size) this.#g.weakCleanups?.delete(object);
      this.#g.registry.unregister(res.owner);
      this.#g.activeRes.delete(id);
    }
    if (this.#g.strongRes.get(id) === res) this.#g.strongRes.delete(id);
    return true;
  }

  static async forceCleanup(id, owner, finalizedCleanup) {
    this.#g.pendingCleanups ??= new Map();
    for (;;) {
      const pending = this.#g.pendingCleanups.get(id);
      if (!pending) break;
      await pending.promise;
      if (owner && pending.owner === owner) return true;
      if (!owner && !this.#g.activeRes.has(id) && !this.#g.strongRes.has(id)) return true;
    }
    const res = this.#g.activeRes.get(id) ?? this.#g.strongRes.get(id);
    if (!res || (owner && res.owner !== owner)) return false;
    const object = res.ref?.deref?.() ?? res.object;
    const cleanups = object && this.#g.weakCleanups?.get(object);
    const cleanup = cleanups?.get(res.owner) ?? res.cleanup ?? finalizedCleanup;
    cleanups?.delete(res.owner);
    if (object && res.ref && !cleanups?.size) this.#g.weakCleanups?.delete(object);
    if (this.#g.activeRes.get(id) === res) {
      this.#g.registry.unregister(res.owner);
      this.#g.activeRes.delete(id);
    }
    if (this.#g.strongRes.get(id) === res) this.#g.strongRes.delete(id);
    const entry = { owner: res.owner, promise: null };
    entry.promise = Promise.resolve().then(() => cleanup?.call(object)).catch(() => {});
    this.#g.pendingCleanups.set(id, entry);
    try {
      await entry.promise;
    } finally {
      if (this.#g.pendingCleanups.get(id)?.promise === entry.promise) this.#g.pendingCleanups.delete(id);
    }
    return true;
  }

  static async reap(targetGen) {
    const toClean = [];
    for (const [id, res] of this.#g.activeRes) {
      if (res.activeGen <= targetGen) toClean.push([id, res.owner]);
    }
    for (const [id, res] of this.#g.strongRes) {
      if (res.activeGen <= targetGen) toClean.push([id, res.owner]);
    }
    for (const [id, owner] of toClean) await this.forceCleanup(id, owner);
    while (this.#g.pendingCleanups?.size) {
      await Promise.allSettled([...this.#g.pendingCleanups.values()].map(entry => entry.promise));
    }
  }

  static get stats() {
    let alive = 0,
      dead = 0;
    for (const [, res] of this.#g.activeRes) {
      if (res.ref?.deref?.()) alive++;
      else dead++;
    }
    for (const [, res] of this.#g.strongRes) {
      if (res.object) alive++;
      else dead++;
    }
    return { total: this.#g.activeRes.size + this.#g.strongRes.size, alive, dead, weak: this.#g.activeRes.size, strong: this.#g.strongRes.size, activeGen: this.activeGen };
  }
}

class Themis {
  static #ledger = new Map();

  static register(token, dirPath, gen = Moirai.currentGen) {
    if (!token || !dirPath) return;
    this.#ledger.set(token, { path: dirPath, gen, birth: Date.now() });
  }

  static unregister(token) {
    return this.#ledger.delete(token);
  }

  static async sweep({ maxGen = null, maxAgeMs = 0 } = {}) {
    const now = Date.now();
    const victimList = [];
    for (const [token, entry] of this.#ledger) {
      const genExpired = Number.isFinite(maxGen) && entry.gen <= maxGen;
      const ageExpired = maxAgeMs > 0 && now - entry.birth >= maxAgeMs;
      if (genExpired || ageExpired) victimList.push(token);
    }
    let cleaned = 0;
    for (const token of victimList) {
      const entry = this.#ledger.get(token);
      this.#ledger.delete(token);
      if (!entry?.path) continue;
      if (await Ananke.obliterate(entry.path, 2, 500)) cleaned++;
    }
    return cleaned;
  }

  static purgeSync() {
    const total = this.#ledger.size;
    this.#ledger.clear();
    return total;
  }

  static get stats() {
    const entries = [];
    for (const [token, entry] of this.#ledger) {
      entries.push({ token, path: entry.path, gen: entry.gen, age: Date.now() - entry.birth });
    }
    return { total: entries.length, entries };
  }
}

const Janitor_Prefixes = ["Git-", "Comm-"];
const Janitor_Stale_Ms = 2 * 60 * 60 * 1000;
const Janitor_Tick_Ms = 10 * 60 * 1000;
const Task_Sweep_Tick_Ms = 60 * 1000;
const Task_Sweep_Stale_Ms = 5 * 60 * 1000;

const letheJudge = (entry, options = {}) => {
  const { root = "", activePaths = new Set(), now = Date.now(), staleMs = Janitor_Stale_Ms, requireStale = true } = options;
  if (!entry?.isDirectory()) return false;
  if (!Janitor_Prefixes.some((prefix) => entry.name.startsWith(prefix))) return false;
  const fullPath = root ? path.join(root, entry.name) : entry.name;
  if (activePaths.has(fullPath)) return false;
  if (!requireStale) return true;
  return Number.isFinite(entry.mtimeMs) ? now - entry.mtimeMs > staleMs : false;
};

const letheLedgerStringify = (entries) => JSON.stringify({ version: 1, entries });

const letheLedgerParse = (raw) => {
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed?.entries;
    if (!Array.isArray(list)) return [];
    return list
      .filter((item) => item && typeof item.path === "string" && item.path.trim() !== "")
      .map((item) => ({ path: item.path, gen: Number.isFinite(item.gen) ? item.gen : 0, at: Number.isFinite(item.at) ? item.at : 0 }));
  } catch {
    return [];
  }
};

class Lethe {
  static #g =
    Moirai.slot(Lethe_Slot) ??
    (() => {
      const store = { sessions: new Map(), pending: [], loaded: false, janitor: null };
      Moirai.setSlot(Lethe_Slot, store);
      return store;
    })();

  static get ledgerPath() {
    return path.join(MiaoPluginMBT.Paths.TempNiuPath, "LethePending.json");
  }

  static get pendingList() {
    return [...this.#g.pending];
  }

  static get sessionCount() {
    return this.#g.sessions.size;
  }

  static join(dirPath, gen = Moirai.currentGen) {
    if (!dirPath) return;
    this.#g.sessions.set(dirPath, { gen, at: Date.now() });
  }

  static leave(dirPath) {
    this.#g.sessions.delete(dirPath);
  }

  static isActive(dirPath) {
    return this.#g.sessions.has(dirPath);
  }

  static async load() {
    if (this.#g.loaded) return this.#g.pending;
    const raw = await fsPromises.readFile(this.ledgerPath, "utf8").catch(() => "");
    this.#g.pending = letheLedgerParse(raw);
    this.#g.loaded = true;
    return this.#g.pending;
  }

  static async #persist() {
    await Ananke.writeText(this.ledgerPath, letheLedgerStringify(this.#g.pending));
  }

  static async report(dirPath, gen = Moirai.currentGen) {
    if (!dirPath) return false;
    await this.load();
    if (this.#g.pending.some((item) => item.path === dirPath)) return false;
    this.#g.pending.push({ path: dirPath, gen, at: Date.now() });
    this.#g.sessions.delete(dirPath);
    await this.#persist();
    return true;
  }

  static async reap() {
    await this.load();
    if (this.#g.pending.length === 0) return 0;
    const remain = [];
    let cleaned = 0;
    for (const item of this.#g.pending) {
      if (await Ananke.obliterate(item.path, 3, 800)) cleaned++;
      else remain.push(item);
    }
    this.#g.pending = remain;
    await this.#persist();
    return cleaned;
  }

  static async sweepTemp({ requireStale = true } = {}) {
    const root = MiaoPluginMBT.Paths.TempDownloadPath;
    if (!(await Ananke.Audit(root))) return 0;
    const entries = await Ananke.readDir(root);
    const now = Date.now();
    const activePaths = new Set(this.#g.sessions.keys());
    const victims = entries.filter((entry) => letheJudge(entry, { root, activePaths, now, requireStale }));
    const results = await Promise.allSettled(victims.map((victim) => Ananke.obliterate(path.join(root, victim.name), 2, 500)));
    return results.filter((result) => result.status === "fulfilled" && result.value === true).length;
  }

  static async bootSweep() {
    await this.load();
    const cleaned = await this.sweepTemp({ requireStale: false });
    const reaped = await this.reap();
    this.startJanitor();
    return { cleaned, reaped };
  }

  static async reloadSweep() {
    return this.sweepTemp({ requireStale: false });
  }

  static async periodicSweep() {
    const now = Date.now();
    for (const [dirPath, meta] of this.#g.sessions) {
      if (now - meta.at > Janitor_Stale_Ms) this.#g.sessions.delete(dirPath);
    }
    const reaped = await this.reap();
    const cleaned = await this.sweepTemp({ requireStale: true });
    return { reaped, cleaned };
  }

  static startJanitor(intervalMs = Janitor_Tick_Ms) {
    if (this.#g.janitor) return;
    this.#g.janitor = setInterval(() => {
      this.periodicSweep().catch(() => {});
    }, intervalMs);
    if (typeof this.#g.janitor.unref === "function") this.#g.janitor.unref();
  }

  static stopJanitor() {
    if (!this.#g.janitor) return;
    clearInterval(this.#g.janitor);
    this.#g.janitor = null;
  }
}

class RuntimeCtx {
  constructor() {
    this.vectors = null;
    this.decision = null;
    this.history = [];
    this.timestamp = Date.now();
  }
}

function HadesEntry(options = {}, core = getCore()) {
  const TrimPrefix = (text, prefixes) => {
    const list = Array.isArray(prefixes) ? prefixes : [prefixes];
    let working = text.trimStart();
    let matched = false;
    let changed = true;
    while (changed) {
      changed = false;
      for (const prefix of list) {
        if (prefix && working.startsWith(prefix)) {
          working = working.slice(prefix.length).trimStart();
          matched = true;
          changed = true;
        }
      }
    }
    return matched ? working : text;
  };

  const ArrangeArgs = (args, prefix) => {
    if (!args || args.length === 0) return [prefix];
    const [first, ...rest] = args;
    if (typeof first === "string") {
      const cleaned = TrimPrefix(first, [prefix, Charon]);
      const merged = cleaned ? `${prefix} ${cleaned}` : prefix;
      return [merged, ...rest];
    }
    return [prefix, ...args];
  };

  const ColorMan = () => {
    const colors = [147, 117, 120, 211, 229, 209];
    let index = 0;
    return {
      next() {
        const color = colors[index % colors.length];
        index++;
        return color;
      },
      colorize(text, colorCode) {
        return `\x1b[38;5;${colorCode}m${text}\x1b[0m`;
      }
    };
  };

  const buildExtras = (sink) => {
    HadesEntry._colorMan ??= ColorMan();
    const colorMan = HadesEntry._colorMan;
    return {
      ColorMan,
      TrimPrefix,
      ArrangeArgs,
      colorMan,
      nextColor: colorMan.next,
      colorize: colorMan.colorize,
      E: (...args) => sink.error(...args),
      D: (...args) => sink.debug(...args),
      W: (...args) => sink.warn(...args),
      O: (...args) => sink.info(...args)
    };
  };

  const decorate = (sink) => {
    const decorated = Object.create(sink);
    Object.assign(decorated, buildExtras(sink));
    decorated[Hades_Symbol] = true;
    return decorated;
  };

  if (core && core[Hades_Symbol]) return decorate(core);
  const { module = "" } = options;
  const prefixText = module ? `[ 咕咕牛图库 ][${module}]` : `[ 咕咕牛图库 ]`;
  const prefix = `\x1b[38;5;66m${prefixText}\x1b[0m`;
  const rawLogger = core?.logger;

  const emit = (method, args) => {
    const fn = core?.[method];
    if (!fn) return;

    if (rawLogger?.[method]) {
      const [first, ...rest] = args;
      if (typeof first === "string") {
        const cleaned = TrimPrefix(first, [prefixText, Charon, `[ 咕咕牛 ]`, `[ 咕咕牛图库 ]`]);
        const merged = cleaned ? `${prefix} ${cleaned}` : prefix;
        rawLogger[method].call(rawLogger, merged, ...rest);
        return;
      }
      rawLogger[method].call(rawLogger, prefix, ...args);
      return;
    }

    fn.call(core, ...ArrangeArgs(args, prefix));
  };

  const Hades = {
    info(...args) {
      emit("info", args);
    },
    warn(...args) {
      emit("warn", args);
    },
    error(...args) {
      emit("error", args);
    },
    debug(...args) {
      emit("debug", args);
    },
    trace(...args) {
      emit("trace", args);
    }
  };
  return decorate(Hades);
}

const getHades = (logger) => HadesEntry({}, logger || getCore());
const Hades = HadesEntry({});
const Silent_Hades = { O: () => {}, D: () => {}, W: () => {}, E: () => {} };
const toPosix = (p) => p?.replace(/\\/g, "/") || "";
const toFileUrl = (p) => {
  if (!p) return "";
  const posixPath = toPosix(p);
  if (posixPath.startsWith("file://")) return posixPath;
  try {
    return pathToFileURL(p).href;
  } catch {
    if (/^[a-zA-Z]:/.test(posixPath)) {
      return `file:///${posixPath}`;
    }
    return `file://${posixPath}`;
  }
};

const toBuffer = (input) => {
  if (!input) return null;
  if (Buffer.isBuffer(input)) return input;
  if (input instanceof ArrayBuffer) return Buffer.from(input);
  if (ArrayBuffer.isView(input)) return Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  return null;
};

const toBase64Url = (input) => {
  const buffer = toBuffer(input);
  if (!buffer) return "";
  return `base64://${buffer.toString("base64")}`;
};

class MBTAdapterEnv {
  static isOneBotFamily(e) {
    return ProtocolMod ? ProtocolMod.isOneBotFamily(e) : false;
  }

  static adaptImgType(requested = "png") {
    return ProtocolMod ? ProtocolMod.adaptImgType(requested) : requested;
  }
}

class Pheme {
  static async send(e, msg, quote = false) {
    if (!e?.reply) return false;
    try {
      return await e.reply(msg, quote);
    } catch {
      return false;
    }
  }
  static async quote(e, msg) {
    return this.send(e, msg, true);
  }
  static async img(e, seg, fallbackText = "", logger = null) {
    return MiaoPluginMBT.ReplyImg(e, seg, fallbackText, logger);
  }
  static async forward(e, list, title) {
    if (!e?.reply || !common?.makeForwardMsg) return false;
    try {
      const msg = await common.makeForwardMsg(e, list, title);
      return await e.reply(msg);
    } catch {
      return false;
    }
  }
  static async noPerm(e) {
    return this.quote(e, "这个操作只有我的主人才能用哦~");
  }
  static async noRepo(e) {
    return this.quote(e, "咕咕牛的图库你还没下载呢！");
  }
  static async initFail(e) {
    return this.quote(e, "咕咕牛还没启动完，过一会儿再试。");
  }
  static async notReady(e) {
    return this.quote(e, "咕咕牛还没启动完，大部分功能现在用不了，过一会儿再试。");
  }
  static async cooldown(e, ttl, tier = "") {
    const tierStr = tier ? ` (Tier ${tier})` : "";
    return this.quote(e, `指令还在冷却${tierStr}，${ttl} 秒后可以再用。`);
  }
  static async emptyResult(e, type, name = "") {
    const map = {
      tag: `没有找到任何带${name}的图片哦。`,
      character: `图库数据中没有找到『${name}』的图片信息。`,
      ban: "当前没有任何图片被封禁。",
      folder: `『${name}』的文件夹里没有找到支持的图片文件哦。`,
      img: `在图库数据里没找到这个图片：${name}。`,
      role: `在图库数据里没找到角色：${name}。`
    };
    return this.quote(e, map[type] || "没有找到相关结果。");
  }
  static async genFail(e, type = "img") {
    const map = {
      img: "生成图片失败，详情可以看后台日志。",
      report: "生成报告失败，详情可以看后台日志。",
      status: "状态图生成失败，详情可以看后台日志。",
      search: "生成查看助手图片失败，详情可以看后台日志。",
      speedtest: "测速报告生成失败。",
      errorReport: "生成详细错误报告失败，详情可以看控制台日志。"
    };
    return this.quote(e, map[type] || "生成失败，详情可以看后台日志。");
  }
  static async sendFail(e, opName, err, sendErr) {
    return this.quote(e, `${opName} 的结果没发出去，下面用文字补上。\n出了点问题，稍后再发一次指令就行。`);
  }
  static async lowMem(e, freeMB) {
    return this.quote(e, `咕咕牛发现内存不太够了 (${freeMB}MB)，这次先停下，等内存空出来再试。`);
  }
  static async wait(e, msg) {
    return this.quote(e, msg);
  }
}

class MetisError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "MetisError";
    this.code = code;
  }
}

class Metis {
  constructor(name = "Anonymous", logger = console, options = {}) {
    const { perId = false } = options;
    this.name = name;
    this.logger = getHades(logger);
    this._locks = new Map();
    this._activeTasks = new Set();
    this._dead = false;
    this._deadReason = null;
    this._perId = perId;
    this._tokenSeq = 0;
    this._activeGen = Moirai.currentGen;
    this._regId = `Metis:${name}:${this._activeGen}:${Date.now()}`;
    Hestia.register("Metis", this._regId, this, () => {
      this._retire(`HMR_Gen${this._activeGen}`);
    });
  }

  _retire(reason) {
    this._dead = true;
    this._deadReason = reason;
    this.emergencyReset(reason);
  }

  _GuardAlive() {
    if (!this._dead) return;
    throw new MetisError(`锁已失效 (${this._deadReason})`, "Metis_Dead");
  }

  syncGen(newGen) {
    this._dead = false;
    this._deadReason = null;
    const targetGen = newGen ?? Moirai.currentGen;
    if (this._activeGen !== targetGen && this._locks.size > 0) {
      this.emergencyReset(`GEN_SYNC ${this._activeGen}->${targetGen}`);
    } else if (this._regId) {
      Hestia.unregister(this._regId);
    }
    this._activeGen = targetGen;
    this._regId = `Metis:${this.name}:${this._activeGen}:${Date.now()}`;
    Hestia.register("Metis", this._regId, this, () => {
      this._retire(`HMR_Gen${this._activeGen}`);
    });
  }

  async run(taskFn, options = {}) {
    this._GuardAlive();
    const { ttl = 0, wait = 0, id = "Unknown", instant = false, signal = null } = options;
    const rid = `[Metis:${this.name}:${id}]`;
    if (signal?.aborted) {
      throw new MetisError(`还没开始就收到取消：${String(signal.reason || "Abort")}`, "Metis_Aborted");
    }

    let ticket = null;
    try {
      ticket = await this._acquire(id, wait, instant, signal);
    } catch (err) {
      if (err.code === "Metis_Busy") {
      } else if (err.code === "Metis_Wait_Timeout") {
      }
      throw err;
    }

    const lockKey = ticket.key;
    const token = ticket.token;
    const lock = this._locks.get(lockKey);
    if (!lock || lock.token !== token) {
      throw new MetisError("锁已失效，任务没有开始", "Metis_Reset");
    }
    const startedAt = performance.now();
    const controller = new AbortController();
    lock.controller = controller;
    let timeoutTimer = null;
    let abortListener = null;
    let externalAbortListener = null;
    if (signal) {
      if (signal.aborted) {
        controller.abort("Metis_Aborted");
      } else {
        externalAbortListener = () => controller.abort("Metis_Aborted");
        signal.addEventListener("abort", externalAbortListener);
      }
    }
    const abortError = () => {
      if (controller.signal.reason === "Metis_TTL_Expired") {
        return new MetisError(`任务跑了超过 ${ttl}ms 还没结束，本次调用已中止`, "Metis_TTL_Expired");
      }
      if (controller.signal.reason === "Metis_Aborted") {
        return new MetisError(`任务收到取消信号：${String(signal?.reason || "Abort")}`, "Metis_Aborted");
      }
      return new MetisError(`任务随锁重置中止：${lock.resetReason || "锁已失效"}`, "Metis_Reset");
    };
    const taskPromise = (async () => taskFn(controller.signal))();
    this._activeTasks?.add(taskPromise);
    const releaseTask = () => {
      this._activeTasks?.delete(taskPromise);
      const current = this._locks.get(lockKey);
      if (current?.token === token && current.controller === controller) {
        current.controller = null;
        current.resetReason = null;
      }
      this._release(lockKey, token);
    };
    taskPromise.then(releaseTask, releaseTask);
    const cancellation = new Promise((_, reject) => {
      abortListener = () => reject(abortError());
      if (controller.signal.aborted) {
        abortListener();
        return;
      }
      controller.signal.addEventListener("abort", abortListener);
    });

    if (ttl > 0 && !controller.signal.aborted) {
      timeoutTimer = setTimeout(() => {
        const elapsed = performance.now() - startedAt;
        controller.abort("Metis_TTL_Expired");
      }, ttl);
    }

    try {
      return await Promise.race([taskPromise, cancellation]);
    } catch (err) {
      if (controller.signal.aborted) throw abortError();
      throw err;
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (abortListener) controller.signal.removeEventListener("abort", abortListener);
      if (signal && externalAbortListener) signal.removeEventListener("abort", externalAbortListener);
    }
  }

  async settle(timeoutMs = 5000) {
    const active = this._activeTasks ? [...this._activeTasks] : [];
    if (active.length === 0) return { settled: true, pending: 0 };
    const limit = Math.max(0, Number(timeoutMs) || 0);
    if (limit === 0) {
      await Promise.allSettled(active);
      const left = this._activeTasks ? this._activeTasks.size : 0;
      return { settled: left === 0, pending: left };
    }
    let timer = null;
    try {
      await Promise.race([
        Promise.allSettled(active),
        new Promise((resolve) => {
          timer = setTimeout(resolve, limit);
          timer.unref?.();
        })
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    const left = this._activeTasks ? this._activeTasks.size : 0;
    return { settled: left === 0, pending: left };
  }

  async acquire(id = "Unknown", waitTime = 0, instant = false, signal = null) {
    this._GuardAlive();
    return this._acquire(id, waitTime, instant, signal);
  }

  release(key, token) {
    this._release(key, token);
  }

  async _acquire(id, waitTime, instant, signal = null) {
    if (signal?.aborted) {
      throw new MetisError(`等锁前收到取消信号：${String(signal.reason || "Abort")}`, "Metis_Aborted");
    }
    const key = this._perId ? id : "";
    const waitMs = waitTime === true || waitTime === Infinity ? 0 : Math.max(0, Number(waitTime) || 0);
    const lock = this._locks.get(key);
    if (lock) {
      if (lock.resetReason) throw new MetisError(`锁重置后仍在等待旧任务结束：${lock.resetReason}`, "Metis_Reset");
      if (instant) throw new MetisError("锁被占用", "Metis_Busy");

      const { promise, resolve, reject } = withResolvers();
      let waitTimer = null;
      let onSignalAbort = null;
      if (waitMs > 0) {
        waitTimer = setTimeout(() => {
          const idx = lock.waiters.findIndex((item) => item.resolve === resolve);
          if (idx !== -1) lock.waiters.splice(idx, 1);
          reject(new MetisError(`等锁超过 ${waitMs}ms 还没轮到`, "Metis_Wait_Timeout"));
        }, waitMs);
      }
      if (signal) {
        onSignalAbort = () => {
          if (waitTimer) clearTimeout(waitTimer);
          const idx = lock.waiters.findIndex((item) => item.resolve === resolve);
          if (idx !== -1) lock.waiters.splice(idx, 1);
          reject(new MetisError(`等锁期间收到取消：${String(signal.reason || "Abort")}`, "Metis_Aborted"));
        };
        signal.addEventListener("abort", onSignalAbort);
      }

      lock.waiters.push({ resolve, reject, timer: waitTimer, timestamp: performance.now() });
      lock.waiters.sort((a, b) => a.timestamp - b.timestamp);
      try {
        await promise;
      } finally {
        if (signal && onSignalAbort) signal.removeEventListener("abort", onSignalAbort);
      }
      lock.start = performance.now();
      return { key, token: lock.token };
    }

    const fresh = { start: performance.now(), token: ++this._tokenSeq, waiters: [] };
    this._locks.set(key, fresh);
    return { key, token: fresh.token };
  }

  _release(key, token) {
    const lock = this._locks.get(key);
    if (!lock || lock.token !== token) return;

    if (lock.waiters.length > 0) {
      const next = lock.waiters.shift();
      if (next.timer) clearTimeout(next.timer);
      lock.token = ++this._tokenSeq;
      next.resolve();
    } else {
      this._locks.delete(key);
    }
  }

  emergencyReset(reason) {
    for (const [key, lock] of this._locks) {
      for (const item of lock.waiters) {
        if (item.timer) clearTimeout(item.timer);
        item.reject(new MetisError(`锁被重置，等着的任务都停了：${reason}`, "Metis_Reset"));
      }
      lock.waiters.length = 0;
      if (lock.controller) {
        lock.resetReason = reason;
        lock.controller.abort("Metis_Reset");
      } else {
        this._locks.delete(key);
      }
    }
    if (this._regId) {
      Hestia.unregister(this._regId);
      this._regId = null;
    }
  }

  getStats() {
    let queueLen = 0;
    let holder = null;
    let oldestStart = 0;
    for (const [key, lock] of this._locks) {
      queueLen += lock.waiters.length;
      if (!oldestStart || (lock.start && lock.start < oldestStart)) {
        holder = key;
        oldestStart = lock.start || 0;
      }
    }
    return {
      locked: this._locks.size > 0,
      holder,
      reentry: 0,
      queueLen,
      uptime: oldestStart ? performance.now() - oldestStart : 0
    };
  }
}

let QuantumFlux_Key_Id = 0;

const QuantumFlux = (fn, min = 0, max = 3600000) => {
  QuantumFlux_Key_Id += 1;
  const key = `quantum_flux:compat:${QuantumFlux_Key_Id}`;
  return (...args) => {
    if (typeof QuantumFluxMod?.Schedule === "function") {
      return QuantumFluxMod.Schedule(() => fn(...args), { key, minMs: min, maxMs: max }).catch((error) => {
        Hades.D(`任务执行失败: ${error?.message ?? error}`);
        return false;
      });
    }
    const _delta = MBTMath.Range(min, max);
    const timer = setTimeout(async () => {
      try {
        await fn(...args);
      } catch (error) {
        Hades.D(`任务执行失败: ${error?.message ?? error}`);
      }
    }, _delta);
    timer.unref?.();
  };
};

class Hermes {
  static #cache = new Map();
  static #envCache = null;
  static #envCacheTime = 0;
  static #ENV_TTL = 10 * 60 * 1000;
  static #senseDepth = 0;
  static #senseCache = null;
  static #senseCacheTime = 0;
  static #SENSE_TTL = 15000;
  static #CACHE_PATH = path.join(process.cwd(), "temp", "CowCoo", "NetWork", "ipconfig.json");
  static #IP_CACHE_TTL = 600 * 1000;
  static #pools = (() => {
    const slot = Symbol.for("Yz.CowCoo.MBT.Hermes.Pool.v1");
    if (!global[slot]) global[slot] = new Map();
    return global[slot];
  })();
  static #activeFlights = new Set();
  static #raceControllers = new Set();
  static #proxyCache = { value: undefined, at: 0, pending: null };
  static #PROXY_TTL = 30 * 1000;
  static #PROXY_TTL_HARD = 5 * 60 * 1000;

  static _getPools() {
    return this.#pools;
  }

  static _getCachedEnv() {
    return this.#envCache && Date.now() - this.#envCacheTime < this.#ENV_TTL ? this.#envCache : null;
  }

  static async cleanup(options = {}) {
    const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) ? Math.max(0, Number(options.timeoutMs)) : 3000;
    const failed = [];
    this.#cache.clear();
    this.#envCache = null;
    this.#envCacheTime = 0;
    this.#proxyCache.value = undefined;
    this.#proxyCache.at = 0;
    this.#proxyCache.pending = null;
    for (const ctrl of Array.from(this.#raceControllers)) {
      try {
        ctrl.abort("Hermes_Cleanup");
      } catch {}
    }
    this.#raceControllers.clear();
    for (const flight of Array.from(this.#activeFlights)) {
      try {
        flight.abort?.("Hermes_Cleanup");
      } catch {}
    }
    let clientReceipt = null;
    try {
      clientReceipt = await HermesClientMod?.cleanup?.(options);
    } catch (err) {
      failed.push(String(err?.message ?? err));
    }
    if (this.#activeFlights.size > 0 && timeoutMs > 0) {
      const deadline = performance.now() + timeoutMs;
      while (this.#activeFlights.size > 0 && performance.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }
    const socketsDone = this.#activeFlights.size === 0 && (clientReceipt?.socketsDone !== false);
    if (!socketsDone) failed.push(`hermes_in_flight:${this.#activeFlights.size}`);
    for (const [key, pool] of Array.from(this.#pools.entries())) {
      this.#pools.delete(key);
      try {
        pool?.agent?.destroy?.();
      } catch {}
    }
    this.#pools.clear();
    return Build_Settlement_Receipt({
      resource: "hermes",
      stopped: failed.length === 0,
      closed: socketsDone,
      socketsDone,
      registryCleared: this.#pools.size === 0 && this.#activeFlights.size === 0,
      failed
    });
  }

  static enterSense() {
    this.#senseDepth += 1;
  }

  static exitSense() {
    if (this.#senseDepth > 0) this.#senseDepth -= 1;
  }

  static async getSenseSnapshot(envData = null, Hades = console) {
    if (this.#senseCache && Date.now() - this.#senseCacheTime < this.#SENSE_TTL) return this.#senseCache;
    if (this.#senseDepth > 0) return this.#senseCache;
    this.enterSense();
    try {
      const sense = await Proteus.sense(envData || {}, Infinity, Hades).catch(() => null);
      if (sense) {
        this.#senseCache = sense;
        this.#senseCacheTime = Date.now();
      }
      return sense;
    } finally {
      this.exitSense();
    }
  }

  static async getSystemProxy(Hades = console) {
    const cache = this.#proxyCache;
    const now = Date.now();
    if (cache.value !== undefined && now - cache.at < this.#PROXY_TTL) return cache.value;
    if (!cache.pending) {
      cache.pending = this.#Probe_SystemProxy(Hades)
        .then((value) => {
          cache.value = value ?? null;
          cache.at = Date.now();
          return cache.value;
        })
        .catch(() => (cache.value === undefined ? null : cache.value))
        .finally(() => {
          cache.pending = null;
        });
    }
    if (cache.value !== undefined && now - cache.at < this.#PROXY_TTL_HARD) return cache.value;
    return cache.pending;
  }

  static async #Probe_SystemProxy(Hades = console) {
    const normalizeEntry = (scheme, host, port, raw) => {
      const parsed = parseInt(port, 10);
      if (!host || !Number.isFinite(parsed)) return null;
      return { scheme, host, port: parsed, raw };
    };

    const parseHostPort = (value, schemeHint) => {
      if (!value) return [];
      const trimmed = String(value).trim();
      if (!trimmed) return [];
      if (trimmed.includes("://")) {
        try {
          const url = new URL(trimmed);
          const scheme = (url.protocol || "").replace(":", "") || schemeHint || "http";
          const entry = normalizeEntry(scheme, url.hostname, url.port, trimmed);
          return entry ? [entry] : [];
        } catch {
          return [];
        }
      }
      const match = trimmed.match(/^([^:]+):(\d+)$/);
      if (!match) return [];
      const entry = normalizeEntry(schemeHint || "http", match[1], match[2], trimmed);
      return entry ? [entry] : [];
    };

    const parseProxyString = (value) => {
      const trimmed = String(value || "").trim();
      if (!trimmed) return [];
      if (trimmed.includes(";")) {
        let entries = [];
        trimmed
          .split(";")
          .map((v) => v.trim())
          .filter(Boolean)
          .forEach((part) => {
            const eqIndex = part.indexOf("=");
            if (eqIndex > 0) {
              const scheme = part.slice(0, eqIndex).trim().toLowerCase();
              const rest = part.slice(eqIndex + 1).trim();
              entries = entries.concat(parseHostPort(rest, scheme));
            } else {
              entries = entries.concat(parseHostPort(part, "http"));
            }
          });
        return entries;
      }
      if (trimmed.includes("=")) {
        const [schemeRaw, restRaw] = trimmed.split("=");
        return parseHostPort(restRaw, String(schemeRaw).trim().toLowerCase());
      }
      return parseHostPort(trimmed, "http");
    };

    const buildResult = (entries, source, raw) => {
      const uniq = [];
      const seen = new Set();
      for (const entry of entries || []) {
        if (!entry) continue;
        const key = `${entry.scheme || "http"}|${entry.host}|${entry.port}`;
        if (seen.has(key)) continue;
        seen.add(key);
        uniq.push(entry);
      }
      if (uniq.length === 0) return null;
      const pick = (schemes) => uniq.find((e) => schemes.includes(e.scheme));
      const primary = pick(["https", "http"]) || pick(["socks5", "socks"]) || uniq[0];
      const ports = Array.from(new Set(uniq.map((e) => e.port))).filter((p) => Number.isFinite(p));
      return { ...primary, entries: uniq, ports, source, raw };
    };

    const envVars = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"];
    const envKeys = envVars.map((v) => v.toLowerCase());
    let envEntries = [];
    let rawEnv = null;
    envVars.forEach((key) => {
      const val = process.env[key];
      if (!val) return;
      if (!rawEnv) rawEnv = val;
      envEntries = envEntries.concat(parseProxyString(val));
    });
    const envResult = buildResult(envEntries, "env", rawEnv);
    if (envResult) return envResult;

    if (process.platform === "win32") {
      const runCmd = (cmd) =>
        new Promise((resolve) => {
          const proc = spawn("cmd", ["/c", cmd], { windowsHide: true });
          let output = "";
          proc.stdout.on("data", (data) => {
            output += data.toString();
          });
          proc.stderr.on("data", (data) => {
            output += data.toString();
          });
          proc.on("error", () => resolve(""));
          proc.on("close", () => resolve(output));
        });

      const winhttpOutput = await runCmd("netsh winhttp show proxy");
      const directMatch = winhttpOutput.match(/Direct access \(no proxy server\)/i);

      if (!directMatch) {
        const winhttpMatch = winhttpOutput.match(/Proxy Server\(s\)\s*:\s*([^\r\n]+)/i);
        if (winhttpMatch) {
          const value = winhttpMatch[1].trim();
          const entries = parseProxyString(value);
          const result = buildResult(entries, "winhttp", value);
          if (result) return result;
        }
      }

      const regOutput = await runCmd('reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyEnable /v ProxyServer /v AutoConfigURL');
      let enabled = true;
      const enableMatch = regOutput.match(/ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/i);
      if (enableMatch) enabled = parseInt(enableMatch[1], 16) !== 0;

      const serverMatch = regOutput.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
      if (enabled && serverMatch) {
        const value = serverMatch[1].trim();
        const entries = parseProxyString(value);
        const result = buildResult(entries, "winhttp", value);
        if (result) return result;
      }

      const pacMatch = regOutput.match(/AutoConfigURL\s+REG_SZ\s+([^\r\n]+)/i);
      if (pacMatch) {
        const pacUrl = pacMatch[1].trim();
        try {
          const res = await this.request(pacUrl, { timeout: 3000, allowPrivate: true, skipRoute: true, skipSense: true, retries: 0 });
          if (res.success && res.body) {
            const match = res.body.match(/(?:PROXY|SOCKS5?|HTTP)s?\s+([a-zA-Z0-9.-]+:\d+)/i);
            if (match && match[1]) {
              const entries = parseProxyString(match[1]);
              const result = buildResult(entries, "pac", match[1]);
              if (result) return result;
            }
          }
        } catch {}
      }

      return null;
    }

    if (process.platform === "linux") {
      const parseEnvText = (text, nullSep = false) => {
        const list = nullSep ? text.split("\0") : text.split(/\r?\n/);
        let entries = [];
        let raw = null;
        list.forEach((line) => {
          if (!line) return;
          const idx = line.indexOf("=");
          if (idx <= 0) return;
          const key = line.slice(0, idx).trim().toLowerCase();
          if (!envKeys.includes(key)) return;
          const val = line
            .slice(idx + 1)
            .trim()
            .replace(/^"+|"+$/g, "");
          if (!val) return;
          if (!raw) raw = val;
          entries = entries.concat(parseProxyString(val));
        });
        return { entries, raw };
      };

      let entries = [];
      let raw = null;
      const files = [
        { path: "/etc/environment", nullSep: false },
        { path: "/etc/profile", nullSep: false },
        { path: "/proc/1/environ", nullSep: true }
      ];
      for (const f of files) {
        try {
          const content = await fsPromises.readFile(f.path, "utf-8");
          if (!content) continue;
          const parsed = parseEnvText(content, f.nullSep);
          if (parsed.entries.length > 0) {
            entries = entries.concat(parsed.entries);
            if (!raw && parsed.raw) raw = parsed.raw;
          }
        } catch {}
      }
      const linuxResult = buildResult(entries, "linux", raw);
      if (linuxResult) return linuxResult;
    }

    return null;
  }

  static #getIPStrategy() {
    return {
      sources: HermesMatrix.Sources,
      timeout: 3000,
      cacheKey: "Env:IPStack"
    };
  }

  static async #probeIPStack(strategy, options = {}) {
    const { Hades = console, requestFn = this.request.bind(this), useCache = true } = options;
    const cfg = this.#getIPStrategy();
    const cacheKey = cfg.cacheKey;
    if (useCache && cacheKey) {
      if (this.#cache.has(cacheKey)) {
        const { val, exp } = this.#cache.get(cacheKey);
        if (Date.now() < exp) return val;
        this.#cache.delete(cacheKey);
      }
    }

    const [v4Result, v6Result] = await Promise.all([
      HermesMatrix.race(cfg.sources.IPv4, 4, requestFn, Hades, cfg.timeout),
      HermesMatrix.race(cfg.sources.IPv6, 6, requestFn, Hades, cfg.timeout)
    ]);

    const result = HermesMatrix.Synthesize(v4Result, v6Result, Hades);
    if (useCache && cacheKey) {
      this.#cache.set(cacheKey, { val: result, exp: Date.now() + this.#IP_CACHE_TTL });
    }
    return result;
  }

  static async getHostProfile() {
    if (DockerMod?.getHostProfile) return DockerMod.getHostProfile();
    const platform = os.platform();
    const release = os.release();
    return { platform, release, isDocker: false, container: { dockerenv: false, containerenv: false, cgroup: null, kubernetes: false, hint: null } };
  }

  static async getIPStack(Hades = console) {
    return this.#probeIPStack("competitive", { Hades });
  }

  static async dualStackRace(host, Hades = console) {
    const race = (ver) =>
      new Promise((resolve) => {
        const start = Date.now();
        const socket = new net.Socket();
        socket.setTimeout(2000);

        socket.connect({ port: 443, host: host, family: ver }, () => {
          const latency = Date.now() - start;
          socket.destroy();
          resolve(latency);
        });

        const fail = () => {
          socket.destroy();
          resolve(Infinity);
        };
        socket.on("error", fail);
        socket.on("timeout", fail);
      });

    const [v4, v6] = await Promise.all([race(4), race(6)]);

    return { v4, v6 };
  }

  static TcpProbe(host, port, timeout = 1500) {
    return new Promise((resolve, reject) => {
      const s = new net.Socket();
      s.setTimeout(timeout);
      s.connect(port, host, () => {
        s.destroy();
        resolve(true);
      });
      s.on("error", (fail) => {
        s.destroy();
        reject(fail);
      });
      s.on("timeout", () => {
        s.destroy();
        reject(new Error("连接超时"));
      });
    });
  }

  static UdpPulse(host, port = 53, timeout = 2000) {
    return new Promise((resolve) => {
      const socket = dgram.createSocket("udp4");
      const timer = setTimeout(() => {
        socket.close();
        resolve(false);
      }, timeout);

      socket.on("error", () => {
        clearTimeout(timer);
        socket.close();
        resolve(false);
      });

      socket.on("message", () => {
        clearTimeout(timer);
        socket.close();
        resolve(true);
      });

      const packet = Buffer.from([
        0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x06, 0x67, 0x6f, 0x6f, 0x67, 0x6c, 0x65, 0x03, 0x63, 0x6f, 0x6d, 0x00, 0x00, 0x01, 0x00, 0x01
      ]);

      socket.send(packet, port, host, (err) => {
        if (err) {
          clearTimeout(timer);
          socket.close();
          resolve(false);
        }
      });
    });
  }

  static async dialBeacons(beacons = {}, Hades = null) {
    const dial = async (host, port) => {
      if (!host) return false;
      try {
        await this.TcpProbe(host, port, 1500);
        return true;
      } catch {
        return false;
      }
    };

    const [cn, global, biz, gitcode, udp] = await Promise.all([
      dial(beacons.BeaconCN || beacons.cn, 80),
      dial(beacons.BeaconGlobal || beacons.global, 443),
      dial(beacons.BeaconBiz || beacons.biz, 443),
      dial(beacons.BeaconGitcode || beacons.gitcode, 443),
      this.UdpPulse("8.8.8.8", 53)
    ]);

    return { cn, global, biz, gitcode, udp };
  }

  static async #try(fn, fallback, Hades = null, tag = "") {
    try {
      return await fn();
    } catch (e) {
      return fallback;
    }
  }
  static async getRandomRawTarget(logger = null) {
    const Hades = logger ? getHades(logger) : Silent_Hades;
    await Nomos.CleanDataPool("UA_Pool", Hades);
    const repoPool = await Nomos.CleanDataPool("RepoPool", Hades);
    if (!Array.isArray(repoPool) || repoPool.length === 0) return null;
    const repo = repoPool[MBTMath.Range(0, repoPool.length - 1)];
    const cleanRepo = String(repo)
      .trim()
      .replace(/\/+$/, "")
      .replace(/\.git$/, "");
    if (!cleanRepo) return null;
    const result = `${cleanRepo}.git/info/refs?service=git-upload-pack`;
    return result;
  }

  static BuildMirrProbe(prefix, targetUrl) {
    const cleanURL = String(targetUrl || "").trim();
    if (!cleanURL) return "";

    const cleanPrefix = String(prefix || "")
      .trim()
      .replace(/\/+$/, "");
    if (!cleanPrefix) return cleanURL;

    return `${cleanPrefix}/${cleanURL.replace(/^\/+/, "")}`;
  }

  static async #Fallback_Request(url, options = {}) {
    return new Promise((resolve) => {
      let target;
      try {
        target = new URL(url);
      } catch {
        return resolve({ success: false, status: 0, headers: null, body: null, error: { code: "E_Http_Url_Invalid", message: "请求地址无法解析", phase: "parse", retriable: false } });
      }
      const extSignal = options.signal || null;
      if (extSignal?.aborted) {
        return resolve({ success: false, status: 0, headers: null, body: null, error: { code: "ABORT_ERR", message: "请求已取消", phase: "abort", retriable: false } });
      }
      const lib = target.protocol === "http:" ? http : https;
      let settled = false;
      let activeRes = null;
      let req = null;
      const flight = {
        abort: (reason) => {
          const err = new Error(String(reason || "请求已取消"));
          err.code = "ABORT_ERR";
          try { req?.destroy(err); } catch {}
          try { activeRes?.destroy(err); } catch {}
        }
      };
      this.#activeFlights.add(flight);
      const cleanupFlight = () => {
        if (extSignal && onAbort) extSignal.removeEventListener("abort", onAbort);
        this.#activeFlights.delete(flight);
      };
      const done = (payload) => {
        if (settled) return;
        settled = true;
        cleanupFlight();
        resolve(payload);
      };
      const onAbort = () => {
        flight.abort(extSignal?.reason || "ABORT_ERR");
        done({ success: false, status: 0, headers: null, body: null, error: { code: "ABORT_ERR", message: "请求已取消", phase: "abort", retriable: false } });
      };
      if (extSignal) extSignal.addEventListener("abort", onAbort);
      req = lib.request(url, { method: String(options.method || "GET").toUpperCase(), timeout: Number(options.timeout) || 5000, headers: options.headers || {} }, (res) => {
        activeRes = res;
        const chunks = [];
        let endedClean = false;
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          endedClean = res.complete === true;
          if (!endedClean) {
            return done({ success: false, status: res.statusCode || 0, headers: res.headers, body: null, complete: false, error: { code: "E_Http_Truncated", message: "响应流未完整结束", phase: "body", retriable: true } });
          }
          const rawBuf = Buffer.concat(chunks);
          done({ success: true, status: res.statusCode, headers: res.headers, body: options.buffer ? rawBuf : rawBuf.toString("utf8"), complete: true, finalUrl: url });
        });
        res.on("close", () => {
          if (!settled && !endedClean) {
            done({ success: false, status: res.statusCode || 0, headers: res.headers, body: null, complete: Boolean(res.complete), error: { code: "E_Http_Aborted", message: "响应连接提前关闭", phase: "body", retriable: true } });
          }
        });
        res.on("error", (err) => done({ success: false, status: res.statusCode || 0, headers: res.headers, body: null, complete: false, error: { code: err?.code || "E_Http_Network", message: err?.message || "响应读取失败", phase: "body", retriable: true } }));
      });
      req.on("error", (err) => done({ success: false, status: 0, headers: null, body: null, error: { code: err?.code || "E_Http_Network", message: err?.message || "网络请求失败", phase: "connect", retriable: true } }));
      req.on("timeout", () => req.destroy(new Error("请求超时")));
      req.end();
    });
  }

  static async request(url, options = {}, redirects = 0) {
    const client = HermesClientMod ?? (await HermesClientModule());
    if (client?.request) return client.request(url, options, redirects);
    return this.#Fallback_Request(url, options);
  }

  static createCookieJar() {
    if (HermesClientMod?.createCookieJar) return HermesClientMod.createCookieJar();
    throw new MetisError("网络客户端还没加载完成，Cookie 罐暂时用不了", "E_Hermes_Not_Ready");
  }

  static buildStealthHeaders(targetUrl, options = {}) {
    if (HermesClientMod?.buildStealthHeaders) return HermesClientMod.buildStealthHeaders(targetUrl, options);
    throw new MetisError("网络客户端还没加载完成，请求头生成器暂时用不了", "E_Hermes_Not_Ready");
  }

  static getTrafficSnapshot(target = "", direction = "download") {
    if (HermesClientMod?.getTrafficSnapshot) return HermesClientMod.getTrafficSnapshot(target, direction);
    const dirName = direction === "upload" ? "upload" : "download";
    let host = String(target || "");
    if (host.includes("://")) {
      try {
        host = new URL(host).host.toLowerCase();
      } catch {
        host = host.slice(0, 64);
      }
    }
    return {
      host,
      direction: dirName,
      conservativeRateBps: 32 * 1024,
      ewmaRateBps: 32 * 1024,
      windowRateBps: 32 * 1024,
      chunkBytes: 256 * 1024,
      concurrency: 1,
      ttfbBudgetMs: 15000,
      jitterMs: 0,
      chunkTimeoutMs: 23000,
      sampleCount: 0,
      hasSamples: false,
      breakerState: "closed"
    };
  }

  static async getEnvSnapshot(Hades = console) {
    try {

      const randomUA = await Nomos.CleanDataPool("UA_Pool", Hades, { randomUA: true, platform: "windows" });
      const userAgent = randomUA || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36";
      const { v4, v6 } = await Morpheus.withPage(async (page) => {
        page.setDefaultNavigationTimeout(10000);
        await page.setUserAgent(userAgent);
        const detect = async (sources, expectedFamily) => {
          for (const src of sources) {
            try {
              const result = await page.evaluate(async (url) => {
                try {
                  const response = await fetch(url, { cache: "no-store" });
                  const text = await response.text();
                  return { ok: response.ok, status: response.status, text };
                } catch (error) {
                  return { ok: false, status: 0, error: String(error) };
                }
              }, src.url);
              if (result?.ok && result.text) {
                let text = result.text.replace(/<[^>]*>/g, "");
                try {
                  const json = JSON.parse(text);
                  const ip = json[src.field];
                  const country = json[src.geoField] || json.country_code || json.countryCode || json.country;
                  if (ip) {
                    const isV4 = net.isIPv4(ip);
                    const isV6 = net.isIPv6(ip);
                    if (expectedFamily === 4 && !isV4) continue;
                    if (expectedFamily === 6 && !isV6) continue;
                    return { ip, country, src: src.url, data: json };
                  }
                } catch (e) {}
              }
            } catch (e) {}
          }
          return null;
        };
        const [v4Result, v6Result] = await Promise.all([detect(HermesMatrix.Sources.IPv4, 4), detect(HermesMatrix.Sources.IPv6, 6)]);
        return { v4: v4Result, v6: v6Result };
      }, Hades, { isProbe: true });

      return { v4, v6 };
    } catch {
      return { v4: null, v6: null };
    }
  }

  static async getNativeIPStack(Hades = console, options = {}) {
    const extSignal = options?.signal || null;
    const race = async (sources, family) => {
      if (extSignal?.aborted) return null;
      const raceCtrl = new AbortController();
      this.#raceControllers.add(raceCtrl);
      let onExtAbort = null;
      if (extSignal) {
        onExtAbort = () => raceCtrl.abort("external_abort");
        extSignal.addEventListener("abort", onExtAbort);
      }
      const promises = sources.map((src) => {
        const lib = src.url.startsWith("https") ? https : http;
        return new Promise((resolve, reject) => {
          if (raceCtrl.signal.aborted) return reject(new Error("竞速已取消"));
          let req = null;
          let activeRes = null;
          let settled = false;
          const flight = {
            abort: (reason) => {
              const abortErr = new Error(String(reason || "竞速已结束"));
              try { req?.destroy(abortErr); } catch {}
              try { activeRes?.destroy(abortErr); } catch {}
            }
          };
          this.#activeFlights.add(flight);
          const onRaceAbort = () => {
            flight.abort(raceCtrl.signal.reason || "race_settled");
            done(reject, new Error("竞速已取消"));
          };
          const done = (fn, arg) => {
            if (settled) return;
            settled = true;
            raceCtrl.signal.removeEventListener("abort", onRaceAbort);
            this.#activeFlights.delete(flight);
            fn(arg);
          };
          raceCtrl.signal.addEventListener("abort", onRaceAbort);
          req = lib.request(
            src.url,
            {
              method: "GET",
              timeout: 5000,
              family,
              agent: false,
              headers: { "User-Agent": "curl/7.68.0" }
            },
            (res) => {
              activeRes = res;
              if (res.statusCode !== 200) {
                res.resume();
                return done(reject, new Error(`状态 ${res.statusCode}`));
              }
              let data = "";
              let ended = false;
              res.on("data", (chunk) => (data += chunk));
              res.on("end", () => {
                ended = true;
                if (res.complete !== true) return done(reject, new Error("响应流未完整结束"));
                try {
                  const json = JSON.parse(data);
                  const ip = json[src.field];
                  if (!ip) throw new Error(`接口 ${src.url} 的返回里没有 ${src.field} 字段`);
                  done(resolve, { ip, data: json, src });
                } catch (e) {
                  done(reject, e);
                }
              });
              res.on("close", () => {
                if (!ended) done(reject, new Error("连接提前关闭"));
              });
              res.on("error", (err) => done(reject, err));
            }
          );
          req.on("error", (err) => done(reject, err));
          req.on("timeout", () => {
            req.destroy();
            done(reject, new Error("超时"));
          });
          req.end();
        });
      });
      try {
        return await Promise.any(promises);
      } catch {
        return null;
      } finally {
        if (!raceCtrl.signal.aborted) raceCtrl.abort("race_finished");
        if (extSignal && onExtAbort) extSignal.removeEventListener("abort", onExtAbort);
        this.#raceControllers.delete(raceCtrl);
        await Promise.allSettled(promises);
      }
    };

    const [v4Result, v6Result] = await Promise.all([race(HermesMatrix.Sources.IPv4, 4), race(HermesMatrix.Sources.IPv6, 6)]);

    if (v4Result?.data?.geoData && typeof v4Result.data.geoData === "string") {
      try {
        v4Result.data.geoData = JSON.parse(v4Result.data.geoData);
      } catch {}
    }

    return HermesMatrix.Synthesize(v4Result, v6Result, Hades, "Hermes:Native");
  }

  static async getEnvInfo(Hades = console) {
    await fsPromises.rm(this.#CACHE_PATH, { force: true }).catch(() => {});
    if (this.#envCache && Date.now() - this.#envCacheTime < this.#ENV_TTL) {
      return this.#envCache;
    }

    const [browserSnapshot, nativeSnapshot, hostProfile, sysProxy] = await Promise.all([
      this.getEnvSnapshot(Hades),
      this.getNativeIPStack(Hades),
      this.getHostProfile(),
      this.getSystemProxy(Hades)
    ]);

    const v6Ip = browserSnapshot?.v6?.ip || nativeSnapshot?.v6Ip;
    const v4Ip = browserSnapshot?.v4?.ip || nativeSnapshot?.v4Ip;
    const browserCountry = browserSnapshot?.v4?.country;
    const { geoData = {} } = nativeSnapshot ?? {};
    const nativeCountry = geoData.country_code ?? geoData.countryCode ?? geoData.country;
    const effectiveCountry = browserCountry || nativeCountry;
    const regionCN = effectiveCountry === "CN";
    const needsAirlock = !nativeCountry && !browserCountry;
    const result = {
      meta: {
        version: "2.0",
        updateTime: new Date().toISOString()
      },
      host: {
        ...hostProfile,
        lanIps: this.getLanIps()
      },
      network: {
        proxy: sysProxy,
        native: nativeSnapshot,
        browser: browserSnapshot
      },
      inference: {
        v4Ip: v4Ip || "N/A",
        v6Ip: v6Ip || "N/A",
        regionCN: regionCN || ["country_code", "countryCode", "country"].some((k) => geoData[k] === "CN"),
        nativeCN: nativeCountry === "CN",
        browserCN: browserCountry === "CN",
        needsAirlock
      }
    };

    this.#envCache = result;
    this.#envCacheTime = Date.now();

    return result;
  }

  static async ProbeSpeed(url, timeout = 5000) {
    const start = Date.now();
    const res = await this.request(url, {
      timeout,
      method: "HEAD",
      skipSense: true,
      skipUAPool: true
    });
    const alive = res.success && (res.status === 200 || res.status === 405);
    return {
      success: true,
      data: alive ? Date.now() - start : Infinity
    };
  }

  static getLanIps() {
    return Object.values(os.networkInterfaces()).flatMap((iface) => iface.filter((f) => !f.internal).map((f) => f.address));
  }

}

class HermesMatrix {
  static Sources = {
    IPv4: [
      { url: "https://ipapi.co/json/", type: "json", field: "ip", geoField: "country_code", cnVal: "CN" },
      { url: "https://api.ip.sb/geoip", type: "json", field: "ip", geoField: "country_code", cnVal: "CN" },
      { url: "https://free.freeipapi.com/api/json", type: "json", field: "ipAddress", geoField: "countryCode", cnVal: "CN" },
      { url: "https://api.bigdatacloud.net/data/client-info", type: "json", field: "ipString" },
      { url: "http://ip-api.com/json/", type: "json", field: "query", geoField: "countryCode", cnVal: "CN" }
    ],
    IPv6: [
      { url: "https://ipapi.co/json/", type: "json", field: "ip", geoField: "country_code", cnVal: "CN" },
      { url: "https://api64.ipify.org?format=json", type: "json", field: "ip" },
      { url: "https://v6.ident.me/.json", type: "json", field: "address" },
      { url: "https://free.freeipapi.com/api/json", type: "json", field: "ipAddress", geoField: "countryCode", cnVal: "CN" },
      { url: "https://api.bigdatacloud.net/data/client-info", type: "json", field: "ipString" }
    ]
  };

  static async race(sources, family, requestFn, Hades = null, timeout = 3000, extSignal = null) {
    if (extSignal?.aborted) return null;
    const ctrl = new AbortController();
    let onExtAbort = null;
    if (extSignal) {
      onExtAbort = () => ctrl.abort("external_abort");
      extSignal.addEventListener("abort", onExtAbort);
    }
    const promises = sources.map((src) =>
      requestFn(src.url, { timeout, family, signal: ctrl.signal }).then((res) => {
        if (!res.success || res.status !== 200) throw new Error(`IP 接口 ${src.url} 返回 HTTP ${res.status}`);
        const data = JSON.parse(res.body);
        const ip = data[src.field];
        if (!ip) throw new Error(`IP 接口 ${src.url} 的返回里没有 ${src.field} 字段`);
        return { ip, data, src };
      })
    );

    try {
      return await Promise.any(promises);
    } catch (e) {
      return null;
    } finally {
      if (!ctrl.signal.aborted) ctrl.abort("race_finished");
      if (extSignal && onExtAbort) extSignal.removeEventListener("abort", onExtAbort);
      await Promise.allSettled(promises);
    }
  }

  static Synthesize(v4Result, v6Result, Hades, tag = "Hermes") {
    let v4Ip = "N/A";
    let v6Ip = "N/A";
    let geoData = {};
    let regionCN = true;
    let detected = false;

    if (v4Result) {
      if (net.isIPv4(v4Result.ip)) {
        v4Ip = v4Result.ip;
        geoData = v4Result.data;
        const src = v4Result.src;
        if (src.geoField && geoData[src.geoField]) {
          detected = true;
          if (geoData[src.geoField] !== src.cnVal) regionCN = false;
        }
      }
    }

    if (v6Result) {
      if (net.isIPv6(v6Result.ip)) {
        v6Ip = v6Result.ip;
      }
    }

    return { v4Ip, v6Ip, regionCN, geoData, detected };
  }
}

class Proteus {
  static _setup = {
    BeaconCN: "baidu.com",
    BeaconGlobal: "google.com",
    BeaconBiz: "github.com",
    BeaconGitcode: "gitcode.com",
    agentGates: [7890, 7891, 7892, 7893, 7894, 7895, 7896, 7897, 7898, 7899, 1080, 10808],
    thresholdV6: 800,
    thresholdV4: 400,
    bonusOfficial: 0.7
  };

  static State = {
    NATIVE: 0,
    USER_AGENT: 1,
    RULE_SPLIT: 2,
    IDLE_AGENT: 3,
    AIRLOCK: 4,
    V6_TURBO: 6
  };

  static async sense(envData, mirrorSpeed = Infinity, Hades = console) {
    const v6StatePromise =
      envData && (envData.v4Ip || envData.v6Ip)
        ? Promise.resolve({ v4Ip: envData.v4Ip, v6Ip: envData.v6Ip, regionCN: envData.regionCN, geoData: envData, detected: true })
        : Hermes.getIPStack();

    const envSet =
      envData?.envSet ??
      (() => {
        const sysProxy = envData?.network?.proxy;
        const sysProxyReady = !!(sysProxy && (sysProxy.host || (Array.isArray(sysProxy.entries) && sysProxy.entries.length > 0)));
        if (sysProxyReady) return true;
        const { HTTP_PROXY, HTTPS_PROXY, ALL_PROXY, http_proxy, https_proxy, all_proxy } = process.env;
        return !!(HTTP_PROXY || HTTPS_PROXY || ALL_PROXY || http_proxy || https_proxy || all_proxy);
      })();

    const nativeIP = envData?.network?.native?.v4Ip || null;

    const [fingerprint, linkStateRaw, v6State, raceData] = await Promise.all([
      this._scanLocal(envSet, envData?.network?.proxy, nativeIP, Hades, envData),
      this._dialBeacons(),
      v6StatePromise,
      Hermes.dualStackRace(this._setup.BeaconBiz)
    ]);

    if (envData && raceData) {
      const fast = raceData.v4 <= 200 || raceData.v6 <= 200;
      if (fast) envData.githubAccel = true;
    }

    const linkState = {
      ...linkStateRaw,
      biz: raceData ? Number.isFinite(raceData.v4) || Number.isFinite(raceData.v6) : false
    };

    const ctx = {
      ...linkState,
      race: raceData,
      mirror: mirrorSpeed,
      env: envData,
      fingerprint,
      needsAirlock: envData?.inference?.needsAirlock
    };

    const mode = ProteusMatrix.evaluate({ ...fingerprint, ...ctx, v6State });

    let gitEnv = null;
    const pCtx = fingerprint.proxyContext;

    if (pCtx && (mode === this.State.USER_AGENT || mode === this.State.IDLE_AGENT || mode === this.State.NATIVE)) {
      const scheme = pCtx.protocol === "unknown" ? "socks5" : pCtx.protocol;
      const proxyUrl = `${scheme}://${pCtx.host}:${pCtx.port}`;
      gitEnv = {
        HTTP_PROXY: proxyUrl,
        HTTPS_PROXY: proxyUrl,
        ALL_PROXY: proxyUrl
      };
    }

    const executionContext = {
      isAirlock: [this.State.AIRLOCK, this.State.RULE_SPLIT, this.State.V6_TURBO].includes(mode),
      inheritEnv: [this.State.NATIVE, this.State.USER_AGENT, this.State.IDLE_AGENT].includes(mode),
      gitEnv: gitEnv
    };

    let desc = this._describe(mode);
    if (linkState.udp) desc += " [UDP]";
    if (v6State.v6Ip && v6State.v6Ip !== "N/A") desc += " [V6]";
    const displayPort = fingerprint.proxyContext ? fingerprint.proxyContext.port : null;
    if (displayPort) desc += ` [Proxy:${displayPort}]`;

    return {
      vector: {
        localAgent: fingerprint.active,
        procActive: fingerprint.procActive,
        portActive: fingerprint.portActive,
        proxyContext: fingerprint.proxyContext,
        proxyPort: displayPort,
        envSet: fingerprint.envSet,
        cnLink: linkState.cn,
        globalLink: linkState.global,
        bizLink: linkState.biz,
        gitcodeLink: linkState.gitcode,
        udpReach: linkState.udp,
        v6Link: v6State.v6Ip !== "N/A",
        v6Ip: v6State.v6Ip,
        v4Ip: v6State.v4Ip,
        v4Lat: raceData.v4,
        v6Lat: raceData.v6,
        mirrorLat: mirrorSpeed,
        sysProxy: envData?.network?.proxy
      },
      mode: mode,
      desc: desc,
      executionContext: executionContext,
      nyxProxies: fingerprint.nyxProxies
    };
  }

  static async _scanLocal(envSet = false, sysProxy = null, nativeIP = null, Hades = console, envData = null) {
    let active = false;
    envSet = !!envSet;

    const scanProc = async () => {
      try {
        const procList = await this._getProcNames();
        return procList.some((n) => Nyx.fuzzyMatch(n, 0.75).matched);
      } catch (err) {
        return false;
      }
    };

    const scanNyx = async () => {
      try {
        const result = await Nyx.scan(this._setup.agentGates, nativeIP, envData);
        return result;
      } catch (err) {
        return [];
      }
    };

    const [procActive, nyxProxies] = await Promise.all([scanProc(), scanNyx()]);

    let proxyContext = null;

    if (sysProxy && (sysProxy.host || (sysProxy.entries && sysProxy.entries.length > 0))) {
      const entry = sysProxy.entries?.[0] || sysProxy;
      proxyContext = {
        protocol: entry.scheme || "http",
        host: entry.host || "127.0.0.1",
        port: entry.port,
        source: "system",
        verified: false
      };
    } else if (nyxProxies && nyxProxies.length > 0) {
      const trulyVerified = nyxProxies.find((p) => p.tunVerified === true && p.protocol !== "socks5_idle" && p.protocol !== "socks5_direct");
      const handshakeOnly = nyxProxies.find((p) => p.protocol === "socks5_idle");
      const directMode = nyxProxies.find((p) => p.protocol === "socks5_direct");

      if (trulyVerified) {
        proxyContext = trulyVerified;
      } else if (directMode) {
        proxyContext = null;
      } else if (handshakeOnly) {
        proxyContext = null;
      }

      if (proxyContext && proxyContext.protocol === "unknown") {
        proxyContext.protocol = "socks5";
      }
    }

    const portActive = !!proxyContext && proxyContext.tunVerified === true;
    if (procActive || portActive) active = true;

    return { active, envSet, procActive, portActive, proxyContext, nyxProxies };
  }

  static async _dialBeacons() {
    return Hermes.dialBeacons(this._setup);
  }

  static _describe(mode) {
    const map = {
      [this.State.NATIVE]: "直连模式 (NATIVE)",
      [this.State.USER_AGENT]: "用户代理 (USER_PROXY)",
      [this.State.RULE_SPLIT]: "分流规则 (RULE_SPLIT)",
      [this.State.IDLE_AGENT]: "幽灵代理 (IDLE_AGENT)",
      [this.State.AIRLOCK]: "气闸模式 (AIRLOCK)",
      [this.State.V6_TURBO]: "IPv6 极速 (V6_TURBO)"
    };
    return map[mode] || "UNKNOWN";
  }

  static _getProcNames() {
    return new Promise((resolve) => {
      const platform = os.platform();
      const cmd = platform === "win32" ? "tasklist" : "ps";
      const args = platform === "win32" ? ["/FO", "CSV", "/NH"] : ["-A", "-o", "comm="];
      const proc = spawn(cmd, args);
      let output = "";
      proc.stdout.on("data", (data) => {
        output += data.toString();
      });
      proc.stderr.on("data", (data) => {
        output += data.toString();
      });
      proc.on("error", () => resolve([]));
      proc.on("close", () => {
        if (!output) return resolve([]);
        if (platform === "win32") {
          const list = output
            .split(/\r?\n/)
            .map((line) => {
              const trimmed = line.trim();
              if (!trimmed) return null;
              const unquoted = trimmed.replace(/^"+|"+$/g, "");
              const name = unquoted.split('","')[0] || "";
              return name.toLowerCase();
            })
            .filter(Boolean);
          return resolve(list);
        }
        const list = output
          .split(/\r?\n/)
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean);
        resolve(list);
      });
    });
  }
}

class ProteusMatrix {
  static _bus = new EventEmitter();
  static _matrixReady = false;
  static _evalPipeline = [];
  static _listenerTokens = [];

  static evaluate(context) {
    this._ensureInit();
    const decision = { mode: null, reason: null };
    this._bus.emit("before", context, decision);
    for (const step of this._evalPipeline) {
      this._bus.emit(`rule:${step}`, context, decision);
      if (decision.mode) break;
    }
    this._bus.emit("after", context, decision);
    return decision.mode ?? Proteus.State.AIRLOCK;
  }

  static on(event, listener) {
    this._ensureInit();
    this._bus.on(event, listener);
    const token = `Proteus:${event}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;
    this._listenerTokens.push(token);
    Hestia.register("EventListener", token, { listener }, () => {
      this._bus.off(event, listener);
    });
    return () => this._bus.off(event, listener);
  }

  static once(event, listener) {
    this._ensureInit();
    this._bus.once(event, listener);
    return () => this._bus.off(event, listener);
  }

  static off(event, listener) {
    this._ensureInit();
    this._bus.off(event, listener);
  }

  static reset() {
    this._bus.removeAllListeners();
    this._listenerTokens = [];
    this._matrixReady = false;
    this._evalPipeline = [];
  }

  static _ensureInit() {
    if (this._matrixReady) return;
    this._matrixReady = true;
    this._evalPipeline = ["envSet", "nativeCN", "overseasGlobal", "v6Turbo", "idleAgent", "overseasRegion", "biz", "ruleSplit", "needsAirlock", "fallback"];
    this._bus.on("rule:envSet", (ctx, decision) => {
      if (!decision.mode && ctx.envSet) {
        decision.mode = Proteus.State.USER_AGENT;
        decision.reason = "envSet";
      }
    });
    this._bus.on("rule:nativeCN", (ctx, decision) => {
      if (decision.mode) return;
      const nativeCN = ctx.env?.inference?.nativeCN;
      const browserCN = ctx.env?.inference?.browserCN;
      const hasValidProxy = ctx.proxyContext && ctx.proxyContext.tunVerified === true;

      if (nativeCN) {
        if (!browserCN && hasValidProxy) {
          decision.mode = Proteus.State.USER_AGENT;
          decision.reason = "nativeCN_withProxy";
        } else if (browserCN && !hasValidProxy) {
          decision.mode = Proteus.State.NATIVE;
          decision.reason = "nativeCN_noValidProxy";
        }
      }
    });
    this._bus.on("rule:overseasGlobal", (ctx, decision) => {
      if (!decision.mode && ctx.global && !ctx.cn) {
        decision.mode = Proteus.State.NATIVE;
        decision.reason = "overseasGlobal";
      }
    });
    this._bus.on("rule:v6Turbo", (ctx, decision) => {
      if (decision.mode) return;
      const v4Lat = ctx.race ? ctx.race.v4 : Infinity;
      const v6Lat = ctx.race ? ctx.race.v6 : Infinity;
      const v4Ready = Number.isFinite(v4Lat);
      const v6Ready = Number.isFinite(v6Lat);
      const v6Threshold = Proteus._setup.thresholdV6;
      if (v6Ready && v6Lat < v6Threshold) {
        if (!v4Ready || (v4Ready && v6Lat * 0.7 < v4Lat)) {
          decision.mode = Proteus.State.V6_TURBO;
          decision.reason = "v6Turbo";
        }
      }
    });
    this._bus.on("rule:idleAgent", (ctx, decision) => {
      if (decision.mode) return;
      const v4Lat = ctx.race ? ctx.race.v4 : Infinity;
      const v4Ready = Number.isFinite(v4Lat);
      const hasRealProxy = ctx.proxyContext && ctx.proxyContext.tunVerified === true;
      const hasIdleProxy = ctx.portActive && !hasRealProxy;
      const nativeCN = ctx.env?.inference?.nativeCN;

      if (hasIdleProxy) {
        return;
      }

      if (hasRealProxy && (!v4Ready || v4Lat > 200)) {
        if (nativeCN && ctx.env?.inference?.browserCN) {
          return;
        }
        decision.mode = Proteus.State.IDLE_AGENT;
        decision.reason = "idleAgent_verified";
      }
    });
    this._bus.on("rule:overseasRegion", (ctx, decision) => {
      if (decision.mode) return;
      const v4Lat = ctx.race ? ctx.race.v4 : Infinity;
      const v4Ready = Number.isFinite(v4Lat);
      const v4Threshold = Proteus._setup.thresholdV4;
      if (ctx.env && !ctx.env.inference.regionCN) {
        if (ctx.biz && v4Ready && v4Lat < v4Threshold) {
          decision.mode = Proteus.State.NATIVE;
          decision.reason = "overseasRegionFast";
          return;
        }
        decision.mode = Proteus.State.NATIVE;
        decision.reason = "overseasRegion";
      }
    });
    this._bus.on("rule:needsAirlock", (ctx, decision) => {
      if (decision.mode) return;
      if (ctx.needsAirlock) {
        decision.mode = Proteus.State.AIRLOCK;
        decision.reason = "needsAirlock";
      }
    });
    this._bus.on("rule:biz", (ctx, decision) => {
      if (decision.mode) return;
      const v4Lat = ctx.race ? ctx.race.v4 : Infinity;
      const v4Ready = Number.isFinite(v4Lat);
      const v4Threshold = Proteus._setup.thresholdV4;
      if (ctx.biz && v4Ready) {
        const mirrorLatency = ctx.mirror ?? Infinity;
        const mirrorBetter = Number.isFinite(mirrorLatency) && mirrorLatency < v4Lat;
        if (!mirrorBetter || v4Lat < v4Threshold) {
          decision.mode = Proteus.State.NATIVE;
          decision.reason = "biz";
        }
      }
    });
    this._bus.on("rule:ruleSplit", (ctx, decision) => {
      if (!decision.mode && ctx.global && !ctx.biz) {
        decision.mode = Proteus.State.RULE_SPLIT;
        decision.reason = "ruleSplit";
      }
    });
    this._bus.on("rule:fallback", (ctx, decision) => {
      if (!decision.mode) {
        decision.mode = Proteus.State.AIRLOCK;
        decision.reason = "fallback";
      }
    });
  }
}

class MBTProcPool {
  static STATE = {
    ACTIVE: 0,
    KILLING: 1,
    DEAD: 2
  };

  static Kill_Timeout_Ms = 5000;

  static #Registry = new Set();

  static get instanceCount() {
    let liveCount = 0;
    for (const poolRef of MBTProcPool.#Registry) {
      if (poolRef.deref()) liveCount++;
      else MBTProcPool.#Registry.delete(poolRef);
    }
    return liveCount;
  }

  constructor(Hades) {
    MBTProcPool.#Registry.add(new WeakRef(this));
    this.pool = new Map();
    this.preserved = new Set();
    this.logger = HadesEntry({}, Hades || console);
    this._activeGen = Moirai.currentGen;
    this._trap = null;
    this._genSyncPromise = null;
    this._killedGens = new Set();
    this._lastSettlement = null;

    this._shutdownTrapListener = async () => {
      await this.killAll("SIGTERM", "shutdown", { preserveReload: false });
    };
  }

  _bindTrapListeners(trap) {
    if (this._trap && this._trap !== trap) {
      this._trap.off("shutdown", this._shutdownTrapListener);
    }
    if (!trap || trap._isShuttingDown) {
      this._trap = null;
      return;
    }
    trap.off("shutdown", this._shutdownTrapListener);
    trap.once("shutdown", this._shutdownTrapListener);
    this._trap = trap;
  }

  syncGen(newGen, trap = MBTSignalTrap.getInstance()) {
    const targetGen = newGen ?? Moirai.currentGen;
    if (this._activeGen !== targetGen) {
      this._killedGens.add(this._activeGen);
      if (this.pool.size > 0) {
        const pendingKill = this.killAll("SIGTERM", `GenSync ${this._activeGen}->${targetGen}`, { preserveReload: true }).catch(() => {});
        this._genSyncPromise = pendingKill;
        pendingKill.finally(() => {
          if (this._genSyncPromise === pendingKill) this._genSyncPromise = null;
        });
      }
    }
    this._activeGen = targetGen;
    this._bindTrapListeners(trap);
    return this._genSyncPromise || Promise.resolve(true);
  }

  register(p, opts = {}) {
    const regGen = opts?.gen ?? this._activeGen;
    if (this._killedGens.has(regGen)) {
      MBTProcPool.kill(p, "SIGTERM", null).catch(() => {});
      return false;
    }
    if (p?.pid && !this.pool.has(p)) {
      this.preserved.delete(p);
      const hasStdio = Boolean(p.stdout || p.stderr || p.stdin || (Array.isArray(p.stdio) && p.stdio.some(Boolean)));
      const detached = typeof opts?.detached === "boolean" ? opts.detached : Boolean(p.detached);
      const meta = {
        state: MBTProcPool.STATE.ACTIVE,
        pid: p.pid,
        pgid: detached && process.platform !== "win32" ? -p.pid : p.pid,
        detached,
        gen: regGen,
        startTime: Date.now(),
        hasStdio,
        exitObserved: false,
        closeObserved: hasStdio ? false : "notApplicable",
        stdoutClosed: p.stdout ? false : "notApplicable",
        stderrClosed: p.stderr ? false : "notApplicable",
        descendantsDone: false,
        killPromise: null
      };
      this.pool.set(p, meta);
      if (p.stdout && typeof p.stdout.once === "function") {
        p.stdout.once("close", () => {
          meta.stdoutClosed = true;
        });
      }
      if (p.stderr && typeof p.stderr.once === "function") {
        p.stderr.once("close", () => {
          meta.stderrClosed = true;
        });
      }
      p.once("exit", () => {
        meta.exitObserved = true;
        if (!meta.hasStdio) this.unregister(p);
      });
      if (typeof p.once === "function") {
        p.once("close", () => {
          meta.closeObserved = true;
          this.unregister(p);
        });
      }
      return true;
    }
    return false;
  }

  preserve(p) {
    if (p) this.preserved.add(p);
  }

  release(p) {
    if (p) this.preserved.delete(p);
  }

  unregister(p) {
    if (this.pool.has(p)) {
      const meta = this.pool.get(p);
      meta.state = MBTProcPool.STATE.DEAD;
      this.pool.delete(p);
    }
    this.preserved.delete(p);
  }

  async killAll(sig = "SIGTERM", reason = "shutdown", options = {}) {
    const ops = [];
    if (this._genSyncPromise) ops.push(this._genSyncPromise);
    const targets = [];
    for (const [p, meta] of this.pool) {
      if (options.preserveReload && this.preserved.has(p)) continue;
      if (meta.state === MBTProcPool.STATE.ACTIVE) {
        targets.push([p, meta]);
        ops.push(this.kill(p, sig));
      } else if (meta.state === MBTProcPool.STATE.KILLING && meta.killPromise) {
        targets.push([p, meta]);
        ops.push(meta.killPromise);
      }
    }
    if (ops.length === 0) {
      this._lastSettlement = {
        resource: "proc",
        generation: this._activeGen,
        stopped: true,
        exited: true,
        closed: true,
        descendantsDone: true,
        stdoutClosed: true,
        stderrClosed: true,
        registryCleared: this.pool.size === 0,
        failed: []
      };
      return this._lastSettlement;
    }
    const results = await Promise.allSettled(ops);
    const failed = [];
    let failCount = 0;
    const totalCount = targets.length;
    for (let i = 0; i < targets.length; i++) {
      const idx = this._genSyncPromise ? i + 1 : i;
      const r = results[idx];
      if (!r || r.status !== "fulfilled" || r.value !== true) {
        failCount++;
        failed.push(`pid:${targets[i][1]?.pid ?? "unknown"}`);
      }
    }
    if (failCount > 0) {
      this.logger?.warn?.(`[ProcPool:${reason}] ${failCount}/${totalCount} 个子进程未确认退出`);
    }
    const settled = failCount === 0;
    const allExited = targets.every(([, m]) => m.exitObserved);
    const allClosed = targets.every(([, m]) => m.closeObserved === true || m.closeObserved === "notApplicable");
    const allDescendants = targets.every(([, m]) => m.descendantsDone === true || m.descendantsDone === "notApplicable");
    this._lastSettlement = {
      resource: "proc",
      generation: this._activeGen,
      stopped: settled,
      exited: totalCount > 0 ? allExited : "notApplicable",
      closed: totalCount > 0 ? allClosed : "notApplicable",
      descendantsDone: totalCount > 0 ? allDescendants : "notApplicable",
      registryCleared: this.pool.size === 0,
      failed
    };
    return this._lastSettlement;
  }

  async drain(options = {}) {
    const { sig = "SIGTERM", reason = "drain" } = options;
    return this.killAll(sig, reason, { preserveReload: Boolean(options.preserveReload) });
  }

  async kill(proc, signal = "SIGTERM") {
    return MBTProcPool.kill(proc, signal, this.pool);
  }

  static async kill(proc, signal = "SIGTERM", poolRef = null) {
    if (!proc) return false;
    let meta = null;
    if (poolRef && poolRef.has(proc)) {
      meta = poolRef.get(proc);
      if (meta.state >= MBTProcPool.STATE.KILLING) {
        return meta.killPromise ? meta.killPromise : false;
      }
      meta.state = MBTProcPool.STATE.KILLING;
    } else if (proc.exitCode !== null || proc.signalCode !== null) {
      const hasOpenStdio = Boolean(
        (proc.stdout && proc.stdout.closed === false && !proc.stdout.destroyed) ||
          (proc.stderr && proc.stderr.closed === false && !proc.stderr.destroyed)
      );
      if (!hasOpenStdio) return false;
    }

    const pid = proc.pid;
    const waitClose = Boolean(meta?.hasStdio || proc.stdout || proc.stderr || proc.stdin || (Array.isArray(proc.stdio) && proc.stdio.some(Boolean)));

    const killP = new Promise((resolve) => {
      let killTimer = null;
      let safetyTimer = null;
      let settled = false;
      let killer = null;
      let exitDone = proc.exitCode !== null || proc.signalCode !== null;
      let closeDone = !waitClose;
      let stdoutDone = !proc.stdout || Boolean(proc.stdout.closed);
      let stderrDone = !proc.stderr || Boolean(proc.stderr.closed);
      const tryComplete = () => {
        if (settled) return;
        if (exitDone && closeDone && stdoutDone && stderrDone) settle(true);
      };
      const cleanup = () => {
        if (safetyTimer) clearTimeout(safetyTimer);
        if (killTimer) clearTimeout(killTimer);
        proc.removeListener("exit", onExit);
        proc.removeListener("close", onClose);
        proc.removeListener("error", onError);
        proc.stdout?.removeListener?.("close", onStdoutClose);
        proc.stderr?.removeListener?.("close", onStderrClose);
        if (killer) {
          killer.removeListener("error", onKillerError);
          killer.removeListener("exit", onKillerExit);
        }
      };
      const settle = (confirmed = false) => {
        if (settled) return;
        const exited = exitDone || proc.exitCode !== null || proc.signalCode !== null;
        const closed = closeDone && stdoutDone && stderrDone;
        const ok = Boolean(confirmed && exited && closed);
        settled = true;
        cleanup();
        if (meta) {
          meta.exitObserved = exited;
          meta.closeObserved = waitClose ? closed : "notApplicable";
          if (proc.stdout) meta.stdoutClosed = stdoutDone;
          if (proc.stderr) meta.stderrClosed = stderrDone;
          meta.state = ok ? MBTProcPool.STATE.DEAD : MBTProcPool.STATE.ACTIVE;
          meta.killPromise = null;
        }
        resolve(ok);
      };
      const onExit = () => {
        exitDone = true;
        if (meta) meta.exitObserved = true;
        tryComplete();
      };
      const onClose = () => {
        closeDone = true;
        exitDone = exitDone || proc.exitCode !== null || proc.signalCode !== null || !waitClose;
        if (meta) meta.closeObserved = true;
        tryComplete();
      };
      const onStdoutClose = () => {
        stdoutDone = true;
        if (meta) meta.stdoutClosed = true;
        tryComplete();
      };
      const onStderrClose = () => {
        stderrDone = true;
        if (meta) meta.stderrClosed = true;
        tryComplete();
      };
      const onError = () => settle(false);
      const armSafety = () => {
        if (settled || safetyTimer) return;
        safetyTimer = setTimeout(() => settle(false), MBTProcPool.Kill_Timeout_Ms);
      };
      const onKillerError = () => settle(false);
      const onKillerExit = (code) => {
        if (code !== 0) {
          if (meta) meta.descendantsDone = false;
          settle(false);
          return;
        }
        if (meta) meta.descendantsDone = true;
        if (safetyTimer) {
          clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        armSafety();
        tryComplete();
      };
      proc.once("exit", onExit);
      if (waitClose) proc.once("close", onClose);
      proc.stdout?.once?.("close", onStdoutClose);
      proc.stderr?.once?.("close", onStderrClose);
      proc.once("error", onError);
      armSafety();

      if (process.platform === "win32") {
        try {
          killer = spawn("taskkill", ["/pid", pid, "/f", "/t"], { windowsHide: true, stdio: "ignore" });
        } catch {
          settle(false);
          return;
        }
        killer.once("error", onKillerError);
        killer.once("exit", onKillerExit);
        return;
      }

      const useGroup = meta ? Boolean(meta.detached) : Boolean(proc.detached);
      const targetPid = useGroup ? -pid : pid;
      try {
        process.kill(targetPid, signal);
        if (meta && !useGroup) meta.descendantsDone = "notApplicable";
      } catch (e) {
        if (e.code === "ESRCH") {
          exitDone = true;
          closeDone = true;
          stdoutDone = true;
          stderrDone = true;
          if (meta) meta.descendantsDone = true;
          settle(true);
          return;
        }
        if (targetPid < 0) {
          try {
            process.kill(pid, signal);
          } catch (fallbackError) {
            if (fallbackError.code === "ESRCH") {
              exitDone = true;
              closeDone = true;
              stdoutDone = true;
              stderrDone = true;
              if (meta) meta.descendantsDone = true;
              settle(true);
              return;
            }
          }
        }
      }

      if (signal !== "SIGKILL") {
        killTimer = setTimeout(() => {
          if (proc.exitCode === null && proc.signalCode === null) {
            try {
              process.kill(targetPid, "SIGKILL");
              if (meta && useGroup) meta.descendantsDone = true;
            } catch (e) {
              if (e.code === "ESRCH") {
                exitDone = true;
                closeDone = true;
                stdoutDone = true;
                stderrDone = true;
                if (meta) meta.descendantsDone = true;
                settle(true);
                return;
              }
              if (targetPid < 0) {
                try {
                  process.kill(pid, "SIGKILL");
                } catch (fallbackError) {
                  if (fallbackError.code === "ESRCH") {
                    exitDone = true;
                    closeDone = true;
                    stdoutDone = true;
                    stderrDone = true;
                    if (meta) meta.descendantsDone = true;
                    settle(true);
                  }
                }
              }
            }
          }
        }, 2000);
      }
    });
    if (meta) meta.killPromise = killP;
    return killP;
  }
}

class MBTQuoCRS {
  static Task_State = { Pending: 0, Running: 1, Melting: 2, Aborting: 3, Dead: 4 };
  static CRS_State = { Init: 0, Racing: 1, Finalizing: 2,Closed: 3 };
  static Grace_Ms = 8000;

  constructor(logger, Rid, logTag, colorCode, parentSignal = null, cerSessionId = null) {
    this.logger = HadesEntry({ module: "Quo" }, logger || getCore());
    this.Rid = Rid;
    this.logTag = logTag;
    this.uiRid = this.logger.colorize(`[${this.Rid}]`, colorCode);
    this.tasks = new Map();
    this.timer = null;
    this.pendingTimers = new Map();
    this.closed = false;
    this._state = MBTQuoCRS.CRS_State.Init;
    this._startAt = Date.now();
    this._graceTimer = null;
    this._graceErr = null;
    this._loserPromises = [];
    this._activeGen = Moirai.currentGen;
    this._cerSessionId = cerSessionId;
    ({ promise: this.promise, resolve: this.resolve, reject: this.reject } = withResolvers());
    this.promise.catch(() => {});
    this._shutdownTrapListener = () => this.stop();
    this._parentSignal = null;
    this._onParentAbort = null;
    const trap = MBTSignalTrap.getInstance();
    this._trap = trap;
    if (trap && !trap._isShuttingDown) {
      trap.once("shutdown", this._shutdownTrapListener);
    }

    if (!parentSignal) return;

    if (parentSignal.aborted) {
      this.stop();
      return;
    }

    this._parentSignal = parentSignal;
    this._onParentAbort = () => {
      this.stop();
    };
    parentSignal.addEventListener("abort", this._onParentAbort, { once: true });
  }

  start() {
    if (this.closed) return this.promise;
    if (this._state !== MBTQuoCRS.CRS_State.Init) return this.promise;
    this._state = MBTQuoCRS.CRS_State.Racing;
    this.timer = setInterval(() => this._monitor(), 1500);
    return this.promise;
  }

  addTask(id, factory, BPP = false, delay = 0) {
    if (this.closed || this.tasks.has(id)) return;
    this._cancelGrace();

    if (delay <= 0) {
      this._activate(id, factory, BPP);
      return;
    }

    const timerId = setTimeout(() => {
      this.pendingTimers.delete(timerId);
      this._activate(id, factory, BPP);
    }, delay);
    this.pendingTimers.set(timerId, { id, factory, BPP });
  }

  _activate(id, factory, BPP) {
    if (this.closed || this.tasks.has(id)) return;
    const controller = new AbortController();
    const context = {
      controller, signal: controller.signal, telemetry: { instant_speed: 0, last_tick: 0, connection_state: "CONNECTING", payload_bytes: 0, stage_total: 0, stage_done: 0, eta_ms: 0, stall_ms: 0 }
    };
    const now = Date.now();
    const onProgress = (p) => {
      const t = this.tasks.get(id);
      if (!t) return;
      if (typeof p === "number" && Number.isFinite(p)) {
        const next = Math.max(0, Math.min(100, p));
        if (next > t.curr) t.curr = next;
        t.lastUpdate = Date.now();
        return;
      }
      if (!p || typeof p !== "object") return;
      const progress = Number(p.progress);
      if (Number.isFinite(progress)) {
        const next = Math.max(0, Math.min(100, progress));
        if (next > t.curr) t.curr = next;
      }
      const tick = Number(p.lastUpdate);
      const resolvedTick = Number.isFinite(tick) && tick > 0 ? tick : Date.now();
      const hasPulse = p.bytePulse === true || p.progressPulse === true;
      t.lastUpdate = resolvedTick;
      if (hasPulse) t.active = resolvedTick;
      const bytesTotal = Number(p.bytesTotal);
      if (Number.isFinite(bytesTotal)) t.bytesTotal = bytesTotal;
      const idleMs = Number(p.idleMs);
      if (Number.isFinite(idleMs)) t.byteIdleMs = idleMs;
    };

    const { promise, meta } = factory(context, onProgress);
    const name = meta?.nodeName || id;

    const task = {
      id, name, BPP, context, start: now, promise,
      curr: 0, prev: 0, speed: 0,
      active: now, lastUpdate: now,
      bytesTotal: 0, byteIdleMs: 0, bytes: 0,
      state: MBTQuoCRS.Task_State.Running
    };

    this.tasks.set(id, task);
    promise.then(
      (res) => this._done(id, res),
      (err) => this._fail(id, err)
    );
  }

  _tick(task, now) {
    task.speed = task.curr - task.prev;
    task.prev = task.curr;
    const tBytes = task.context?.telemetry?.payload_bytes || task.context?.telemetry?.rx_bytes || 0;
    task.bytes = tBytes;
    const tIoBytes = task.context?.telemetry?.payload_bytes ?? tBytes;
    task.io_bytes = tIoBytes;
    task.active = task.speed > 0 ? Math.max(now, task.lastUpdate) : task.lastUpdate;
  }

  _monitor() {
    if (this._activeGen !== Moirai.currentGen) {
      this.stop(new Error("代际已更替"));
      return;
    }
    if (this.tasks.size === 0) return;
    const now = Date.now();

    if (this._cerSessionId) {
      const cerberus = Cerberus.getInstance();
      const tObj = Math.max(...Array.from(this.tasks.values()).map((t) => t.context?.telemetry?.git_objects || 0));
      const baseGrace = tObj > 10000 ? 180000 : tObj > 1000 ? 120000 : 90000;
      const allHandshaking = Array.from(this.tasks.values()).every((t) => (t.context?.telemetry?.payload_bytes ?? 0) === 0);
      const _maxProg = this._leaderStatus?.maxProgress ?? 0;
      const _anyStage = Array.from(this.tasks.values()).some((t) => {
        const s = t.context?.telemetry?.git_stage;
        const p = t.context?.telemetry?.progress ?? 0;
        return s === "compressing" || s === "resolving" || (s === "receiving" && p > 15);
      });
      const maxByteIdle = allHandshaking ? 180000 : _maxProg > 90 ? 240000 : _maxProg > 75 ? 180000 : _maxProg > 50 ? 135000 : _maxProg > 25 ? 120000 : _anyStage ? 180000 : 90000;
      const guardErr = cerberus.guard(this._cerSessionId, { maxPulseIdle: 90000, maxByteIdle, grace: baseGrace });
      if (guardErr) {
        for (const task of Array.from(this.tasks.values())) {
          this._kill(task, `CerberusGuard: ${guardErr.message}`);
        }
        return;
      }
    }

    let leader = null,
      activeCount = 0;
    const snapshot = Array.from(this.tasks.values());

    for (const task of snapshot) {
      const taskRuntime = now - task.start;
      if (taskRuntime > 30 * 60 * 1000) {
        const _tt = task.context?.telemetry;
        const _ts = _tt?.ewma_speed ?? 0;
        const _tActive = (now - (task.active || task.start)) < 60000;
        const withinActiveGrace = _ts > 100 * 1024 && _tActive && taskRuntime < 50 * 60 * 1000;
        if (!withinActiveGrace) {
          this._kill(task, "Quo_Runtime_Limit_Exceeded");
          continue;
        }
      }

      this._tick(task, now);
      if (now - task.active < 60000) activeCount++;

      if (!leader) {
        leader = task;
      } else {
        const lBytes = leader.io_bytes || leader.bytes || 0;
        const tBytes = task.io_bytes || task.bytes || 0;
        if (Math.abs(tBytes - lBytes) > 1024) {
          if (tBytes > lBytes) leader = task;
        } else if (task.curr > leader.curr) {
          leader = task;
        }
      }
    }

    this._leaderStatus = {
      count: this.tasks.size + this.pendingTimers.size,
      maxProgress: leader?.curr ?? 0,
      activeCount,
      leaderSpeed: leader?.context?.telemetry?.ewma_speed ?? 0,
      leaderBytes: leader?.bytes ?? 0,
      leaderEta: leader?.context?.telemetry?.eta_ms ?? 0,
      leaderStall: leader?.context?.telemetry?.stall_ms ?? 0
    };

    if (!leader || (this.tasks.size === 1 && now - leader.active < 60000)) return;

    for (const task of snapshot) {
      this._judge(task, leader, now);
    }
  }

  _judge(task, leader, now) {
    if (task.state !== MBTQuoCRS.Task_State.Running) return;
    const t = task.context?.telemetry ?? { instant_speed: 0, last_tick: 0, connection_state: "CONNECTING", payload_bytes: 0 };
    const fresh = now - t.last_tick < 6000;
    const pulse = fresh && t.instant_speed > 1024;
    const runtime = now - task.start;
    const tObj = t.git_objects || 0;
    const stage = t.git_stage || "";
    const isLateStage = stage === "resolving" || stage === "checkout";
    const grace = tObj > 10000 ? 90000 : tObj > 1000 ? 60000 : 45000;
    if (runtime < grace) {
      if (task.curr > 0 || runtime <= 15000 || t.connection_state === "HANDSHAKING") return;
      if (!fresh && runtime < grace + 15000) return;

      if (pulse) {
        this._tick(task, now);
        return;
      }

      let reason = `起步失败(15s无进度, 状态:${t.connection_state || "UNKNOWN"})`;
      if (runtime > grace * 0.55 && (t.payload_bytes ?? 0) < 102400 && (task.name.includes("GitHub") || task.name.includes("Direct"))) {
        reason = "流量异常";
      }
      this._kill(task, reason);
      return;
    }

    if (leader?.BPP && !task.BPP && now - task.active < 30000) return;

    let lagTh = 30;
    if (tObj > 10000) lagTh = 15;
    else if (tObj > 1000) lagTh = 20;
    if (isLateStage) lagTh = Math.max(lagTh, 40);

    if (leader && task.id !== leader.id && leader.curr > task.curr + lagTh) {
      const lt = leader.context?.telemetry;
      const lFresh = lt && now - (lt.last_tick || 0) < 6000;
      const lSpeed = lFresh ? lt.instant_speed || 0 : 0;

      if (lSpeed >= 512 * 1024 && pulse) {
        const ratio = Math.max(0, Math.min(1, (lSpeed - 512 * 1024) / (1024 * 1024)));
        if (leader.curr - task.curr <= lagTh + 20 * ratio) return;
      }

      this._kill(task, "严重落后");
      return;
    }

    if (leader?.speed > 2 && task.speed < 0.2) {
      if (pulse) {
        this._tick(task, now);
        return;
      }
      if (task.curr > 50 && now - task.active < 120000) {
        return;
      }
      if (task.curr > 75 && now - task.active < 180000) {
        return;
      }
      this._kill(task, "速度过慢且无物理流量");
    }

    const checkout100Timeout = tObj > 10000 ? 180000 : 120000;
    if (leader && task.id === leader.id && task.curr >= 99 && now - task.active > checkout100Timeout) {
      this._kill(task, "进度100%后停滞超过2分钟(Cleanup/Checkout阶段卡死)");
      return;
    }
  }

  isAllHandshaking() {
    if (this.tasks.size === 0) return false;
    return Array.from(this.tasks.values())
      .every((t) => (t.context?.telemetry?.payload_bytes ?? 0) === 0);
  }

  _kill(task, reason) {
    if (task.state >= MBTQuoCRS.Task_State.Melting) return;
    task.state = MBTQuoCRS.Task_State.Aborting;
    task.context?.signal?.aborted || task.context?.controller.abort(reason);
  }

  _done(id, result) {
    const task = this.tasks.get(id);
    if (!task) return;
    this._finalize(result, null);
  }

  _fail(id, err) {
    const task = this.tasks.get(id);
    if (!task) return;

    const isAborted = err.code === "Scheduler_Abort" || err.name === "AbortError" || task.context?.signal?.aborted;

    if (!isAborted) {
      if (err.isMelting) {
        task.state = MBTQuoCRS.Task_State.Melting;
      }
      const errType = err.code || err.message?.split("\n")[0]?.slice(0, 60) || "UNKNOWN";
      PoseidonSpear.recordResult(task.name, false, 0, errType);
    } else {
      if (task.state < MBTQuoCRS.Task_State.Aborting) {
        task.state = MBTQuoCRS.Task_State.Aborting;
      }
    }

    this.tasks.delete(id);
    this._accPend();

    if (this.tasks.size === 0 && this.pendingTimers.size === 0 && !this.closed) {
      this._deferFinalize(err || new Error("所有任务失败"));
    }
  }

  _deferFinalize(err) {
    if (this._graceTimer) return;
    const remain = MBTQuoCRS.Grace_Ms - (Date.now() - this._startAt);
    if (remain <= 0) {
      this._finalize(null, err);
      return;
    }
    this._graceErr = err;
    this._graceTimer = setTimeout(() => {
      this._graceTimer = null;
      if (this.closed || this.tasks.size > 0 || this.pendingTimers.size > 0) return;
      this._finalize(null, this._graceErr || new Error("所有任务失败"));
    }, remain);
  }

  _cancelGrace() {
    if (!this._graceTimer) return;
    clearTimeout(this._graceTimer);
    this._graceTimer = null;
    this._graceErr = null;
  }

  _finalize(result, error) {
    if (this._state >= MBTQuoCRS.CRS_State.Finalizing) return;
    this._state = MBTQuoCRS.CRS_State.Finalizing;

    if (this._trap) {
      this._trap.off("shutdown", this._shutdownTrapListener);
      this._trap = null;
    }
    if (this._parentSignal && this._onParentAbort) {
      this._parentSignal.removeEventListener("abort", this._onParentAbort);
      this._parentSignal = null;
      this._onParentAbort = null;
    }
    this.closed = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this._graceTimer) {
      clearTimeout(this._graceTimer);
      this._graceTimer = null;
    }

    for (const [id] of this.pendingTimers) clearTimeout(id);
    this.pendingTimers.clear();

    for (const task of this.tasks.values()) {
      if (task.promise) this._loserPromises.push(task.promise.catch(() => {}));
      this._kill(task, "Race finished");
      task.state = MBTQuoCRS.Task_State.Dead;
    }
    this.tasks.clear();

    this._state = MBTQuoCRS.CRS_State.Closed;
    error ? this.reject(error) : this.resolve(result);
  }

  async settle(timeoutMs = 3000) {
    if (this._loserPromises.length === 0) return { settled: true, pending: 0 };
    const pending = [...this._loserPromises];
    let timer = null;
    try {
      await Promise.race([
        Promise.allSettled(pending),
        new Promise((resolve) => {
          timer = setTimeout(resolve, Math.max(0, Number(timeoutMs) || 0));
          timer.unref?.();
        })
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    return { settled: true, totalLosers: pending.length };
  }

  _signalCleanup() {
    for (const task of this.tasks.values()) {
      this._kill(task, "清理");
      task.state = MBTQuoCRS.Task_State.Dead;
    }
    for (const [timerId] of this.pendingTimers) clearTimeout(timerId);
    this.pendingTimers.clear();
  }

  _accPend() {
    if (this.pendingTimers.size === 0) return;

    const [oldTimerId, data] = this.pendingTimers.entries().next().value;
    this.pendingTimers.delete(oldTimerId);
    clearTimeout(oldTimerId);

    if (this.closed) return;

    const delay = MBTMath.Range(100, 300);
    const rescheduleId = setTimeout(() => {
      this.pendingTimers.delete(rescheduleId);
      this.closed || this._activate(data.id, data.factory, data.BPP);
    }, delay);

    this.pendingTimers.set(rescheduleId, data);
  }

  getStatus() {
    if (this._leaderStatus) return this._leaderStatus;
    const now = Date.now();
    let maxProgress = 0,
      activeCount = 0,
      leaderBytes = 0;
    for (const task of this.tasks.values()) {
      maxProgress = Math.max(maxProgress, task.curr);
      if (now - task.active < 60000) activeCount++;
      leaderBytes = Math.max(leaderBytes, task.bytes || 0);
    }
    return { count: this.tasks.size + this.pendingTimers.size, maxProgress, activeCount, leaderBytes };
  }

  stop(reason) {
    this.closed || this._finalize(null, reason ?? new Error("已被信号捕获器停止"));
  }
}

const Shutdown_Exit_Delay_Ms = 5000;

class MBTSignalTrap extends EventEmitter {
  constructor(activeGen) {
    super();
    this.setMaxListeners(100);
    this._activeGen = activeGen ?? Moirai.currentGen;
    this.logger = Hades;
    this._isShuttingDown = false;
    this._onShutdownSignal = this._onShutdownSignal.bind(this);
    this._bound = false;
    this._ownerToken = `Trap:${this._activeGen}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    this._bindSysEvents();
    this._ownedListeners = new Map();
  }

  get activeGen() {
    return this._activeGen;
  }

  static getInstance(logger) {
    const currentGen = Moirai.currentGen;
    const wrapper = Moirai.slot(Trap_Slot);

    if (wrapper?.__MBT_Gen && wrapper.__MBT_Gen < currentGen) {
      if (wrapper.value && !wrapper.value._isShuttingDown) {
        wrapper.value._forceCleanup();
      }
    }

    if (!wrapper || wrapper.__MBT_Gen < currentGen) {
      const instance = new MBTSignalTrap(currentGen);
      Moirai.stamp(Trap_Slot, instance);
      return instance;
    }

    const instance = wrapper.value;
    if (logger) instance.logger = logger;
    return instance;
  }

  static async HMR_Entry(logger) {
    const Hades = getHades(logger);
    const oldWrapper = Moirai.slot(Trap_Slot);

    if (oldWrapper?.value) {
      const oldInstance = oldWrapper.value;
      const listeners = oldInstance.listeners("reload");
      const failedListeners = [];
      for (const fn of listeners) {
        try {
          const out = await Promise.resolve(fn(Moirai.currentGen + 1));
          if (out && typeof out === "object" && out.ok === false) {
            failedListeners.push(out);
          }
        } catch (err) {
          failedListeners.push({ error: String(err?.message ?? err) });
          Hades?.E?.(`reload 监听器执行失败:`, err);
        }
      }
      if (failedListeners.length > 0) {
        const abortErr = new Error("热重载准备没完成，这次热重载已取消");
        abortErr.code = "E_HMR_Prepare_Failed";
        abortErr.details = failedListeners;
        throw abortErr;
      }
      oldInstance._isShuttingDown = true;
      oldInstance.dispose();
      oldInstance.removeAllListeners();
    }

    const newGen = Moirai.bump("HMR_Entry");
    const instance = new MBTSignalTrap(newGen);
    Moirai.stamp(Trap_Slot, instance);
    return instance;
  }

  async _emitAdvance(newGen) {
    const listeners = this.listeners("reload");
    const failed = [];
    for (const fn of listeners) {
      try {
        const out = await Promise.resolve(fn(newGen));
        if (out && typeof out === "object" && out.ok === false) failed.push(out);
      } catch (err) {
        failed.push({ error: String(err?.message ?? err) });
        this.logger?.E?.(`reload 监听器执行失败:`, err);
      }
    }
    return failed;
  }

  _forceCleanup() {
    this._isShuttingDown = true;
    this.removeAllListeners();
    this.dispose();
  }

  _onShutdownSignal(signal) {
    if (this._isShuttingDown) return;
    this._isShuttingDown = true;
    this.emit("shutdown", signal);
    const exitDelayMs = Number(MiaoPluginMBT.MBTConfig?.ShutdownExitDelayMs ?? Shutdown_Exit_Delay_Ms);
    if (Number.isFinite(exitDelayMs) && exitDelayMs > 0) setTimeout(() => process.exit(1), exitDelayMs).unref?.();
  }

  _bindSysEvents() {
    if (this._bound) return;
    const shared = Moirai.slot(Dominus_Slot);
    if (shared?.sigint) process.removeListener("SIGINT", shared.sigint);
    if (shared?.sigterm) process.removeListener("SIGTERM", shared.sigterm);
    process.removeListener("SIGINT", this._onShutdownSignal);
    process.removeListener("SIGTERM", this._onShutdownSignal);
    process.on("SIGINT", this._onShutdownSignal);
    process.on("SIGTERM", this._onShutdownSignal);
    Moirai.setSlot(Dominus_Slot, {
      owner: this._ownerToken,
      activeGen: this._activeGen,
      sigint: this._onShutdownSignal,
      sigterm: this._onShutdownSignal
    });
    this._bound = true;
  }

  on(event, listener) {
    if (this._isShuttingDown) return this;
    return super.on(event, listener);
  }

  dispose() {
    if (!this._bound) return;
    process.removeListener("SIGINT", this._onShutdownSignal);
    process.removeListener("SIGTERM", this._onShutdownSignal);
    const shared = Moirai.slot(Dominus_Slot);
    if (shared?.owner === this._ownerToken) {
      Moirai.clearSlot(Dominus_Slot);
    }
    this._bound = false;
    this._isShuttingDown = true;
  }
}

const Git_Timeout_Err_Codes = new Set(["ETIMEDOUT", "Eslownet", "E_Git_Io_Stall", "E_Git_Byte_Idle_Timeout", "E_Git_Zombie_Idle", "E_Git_Speed_Floor"]);

const Clone_Est_Large_Bytes = Math.round(3 * 1024 ** 3);
const Clone_Est_Small_Bytes = Math.round(768 * 1024 ** 2);

const Git_Strike_Strategies = new Map([
  [/Suspended due to abuse|abuse report/i, { time: 24 * 60 * 60 * 1000, type: "服务封禁" }],
  [/Invalid input|\b5\d\d\b|HTTP_STATUS_5\d\d|E_Http_Breaker_Open|传输中断|index-pack|expected flush after ref listing|bad\/illegal format|missing URL|RPC failed|url cannot be parsed|credential url cannot be parsed/i, { time: 60 * 60 * 1000, type: "协议/服务端故障" }],
  [/403|429|HTTP_STATUS_4(?:03|29)|E_Http_Gitcode_Gate|节点限流|redirection|too many requests/i, { time: 15 * 60 * 1000, type: "限流/拒绝" }],
  [/ESLOWNET|E_GIT_IO_STALL|E_GIT_BYTE_IDLE_TIMEOUT|E_GIT_ZOMBIE_IDLE|E_GIT_SPEED_FLOOR|龟速|假死|LowSpeed|stall threshold|命令执行超时/i, { time: 10 * 60 * 1000, type: "网速太慢" }],
  [/schannel|SSL\/TLS connection failed|SSL connect error|gnutls_handshake|handshake failed|E_Http_Tls|TLS 握手失败/i, { time: 15 * 60 * 1000, type: "TLS握手异常" }],
  [/timed out|timeout|Connection refused|resolve host|Could not resolve|Connection was reset|Recv failure|Failed to connect|unable to access|打不开目标仓库|等待超时|E_Http_(?:Dns|Network|Proxy_Tunnel|Total_Timeout|Connect_Timeout|Header_Timeout|Idle_Timeout)/i, { time: 5 * 60 * 1000, type: "网络波动" }],
  [/early EOF|index-pack failed|unpack-objects|write error|No space left|磁盘已满|out of memory|memory exhausted/i, { time: 3 * 60 * 1000, type: "本地资源不足" }],
  [/repository.*not found|Authentication failed|403 Forbidden|401 Unauthorized/i, { time: 30 * 60 * 1000, type: "仓库/认证异常" }]
]);

const Git_H2_Errors = [
  /HTTP\/2 stream \d+ was not closed cleanly/i,
  /curl 92 HTTP\/2/i,
  /unexpected disconnect while reading sideband packet/i,
  /RPC failed; curl 56 Failure when receiving data from the peer/i,
  /Protocol "HTTP\/2" not supported or disabled/i,
  /Failed to connect to .* port \d+ after \d+ ms/i
];

const Git_Log_Whitelist =
  "fatal:|error:|remote:|warning:|Could not resolve|timed out|Connection refused|Connection was reset|Recv failure|SSL|certificate|HTTP/2|stream|ESLOWNET|E_GIT_IO_STALL|E_GIT_BYTE_IDLE_TIMEOUT|E_GIT_ZOMBIE_IDLE|E_GIT_SPEED_FLOOR|龟速|假死|early EOF|index-pack|unpack-objects|write error|No space left|out of memory|memory exhausted|repository not found|Authentication failed|unexpected disconnect|RPC failed|curl|flush after ref|bad/illegal format|missing URL|unable to access|unable to update".split(
    "|"
  );

const Commit_Prefix_Map = {
  修复: "fix",
  新增: "feat",
  文档: "docs",
  样式: "style",
  重构: "refactor",
  性能: "perf",
  测试: "test",
  构建: "build",
  部署: "deploy",
  回滚: "revert",
  杂项: "chore",
  持续集成: "ci"
};

const Commit_Game_Prefixes = [
  ["原神", "gs"],
  ["星铁", "sr"],
  ["绝区零", "zzz"],
  ["鸣潮", "waves"]
].map(([name, key]) => ({
  pattern: new RegExp(`^(${name}UP[:：])\s*`, "i"),
  key
}));

class PoseidonSpear {
  static STRATEGIES = Git_Strike_Strategies;
  static H2_ERRORS = Git_H2_Errors;
  static LOG_WHITELIST = Git_Log_Whitelist;
  static get FaultRows() {
    return FaultRulesMod?.Fault_Diag_Rows ?? [];
  }

  static get _state() {
    const wrapper = Moirai.slot(Spear_State_Slot);
    if (!wrapper) {
      const state = new Map();
      Moirai.stamp(Spear_State_Slot, state);
      return state;
    }
    return wrapper.value ?? wrapper;
  }

  static get _stats() {
    const wrapper = Moirai.slot(Spear_Stats_Slot);
    if (!wrapper) {
      const stats = new Map();
      Moirai.stamp(Spear_Stats_Slot, stats);
      return stats;
    }
    return wrapper.value ?? wrapper;
  }

  static _statKey(nodeName) {
    return nodeName.replace(/(?:\([^)]*\))+$/, "");
  }

  static recordResult(nodeName, success, speed = 0, errorType = null) {
    if (!nodeName) return;
    const stats = this._stats;
    const statKey = this._statKey(nodeName);
    let ns = stats.get(statKey);
    if (!ns) {
      ns = { sc: 0, fc: 0, spd: 0, errs: {}, ts: Date.now() };
      stats.set(statKey, ns);
    }
    const alpha = 0.3;
    if (success) {
      ns.sc++;
      ns.spd = ns.spd > 0 ? Math.round(alpha * speed + (1 - alpha) * ns.spd) : Math.round(speed);
    } else {
      ns.fc++;
      if (errorType) {
        ns.errs[errorType] = (ns.errs[errorType] || 0) + 1;
        const sorted = Object.entries(ns.errs).sort((a, b) => b[1] - a[1]);
        ns.errs = Object.fromEntries(sorted.slice(0, 3));
      }
    }
    ns.ts = Date.now();
  }

  static getSuccessRate(nodeName) {
    const ns = this._stats.get(this._statKey(nodeName));
    if (!ns) return 0.5;
    const total = ns.sc + ns.fc;
    return total > 0 ? ns.sc / total : 0.5;
  }

  static getAvgSpeed(nodeName) {
    const ns = this._stats.get(this._statKey(nodeName));
    return ns?.spd || 0;
  }

  static getNodeScore(nodeName) {
    const rate = this.getSuccessRate(nodeName);
    const spd = this.getAvgSpeed(nodeName);
    const liveBonus = this.isLive(nodeName) ? 1 : 0;
    return liveBonus * (0.5 * rate + 0.5 * Math.min(1, spd / (2 * 1024 * 1024)));
  }

  static isLive(nodeName) {
    if (nodeName === "GitHub") return true;
    const record = this._state.get(nodeName);
    if (!record) return true;
    if (Date.now() < record.deadUntil) return false;
    this._state.delete(nodeName);
    return true;
  }

  static revive() {
    for (const [name, record] of this._state) {
      if (["网络波动", "限流/拒绝", "网速太慢"].includes(record.reason)) {
        this._state.delete(name);
      }
    }
  }

  static probeProtocol(errorMsg) {
    if (!errorMsg) return null;
    for (const regex of this.H2_ERRORS) {
      if (regex.test(errorMsg)) return "DOWNGRADE_H1";
    }
    return null;
  }

  static diagnose128(rawLog) {
    if (!rawLog) return null;
    for (const p of this.FaultRows) {
      if (p.regex.test(rawLog)) return p.label;
    }
    return null;
  }

  static sanitize(rawLog) {
    if (!rawLog) return "";
    const lines = rawLog.split("\n");
    const cleanLines = lines
      .map((line) => line.replace(/127\.0\.0\.1(?::\d+)?/g, "[本地隧道]"))
      .filter((line) => {
        if (/@/.test(line) && /:\/\//.test(line)) return false;
        return this.LOG_WHITELIST.some((keyword) => line.includes(keyword));
      });

    if (cleanLines.length === 0) return "未知Git错误 (日志已清理)";
    return cleanLines.join("\n").trim();
  }

  static strike(nodeName, errorMsg) {
    const now = Date.now();
    for (const [regex, strategy] of this.STRATEGIES) {
      if (regex.test(errorMsg)) {
        this._state.set(nodeName, {
          deadUntil: now + strategy.time,
          reason: strategy.type,
          rawError: errorMsg
        });
        return { punished: true, type: strategy.type, coolingTime: strategy.time };
      }
    }
    return { punished: false };
  }

  static reset() {
    this._state.clear();
  }
}

class Cerberus {
  #timer = null;
  #sessions = new Map();

  constructor() {
    this.tier = 3;
    this.freeMemMB = 0;
    this.#timer = setInterval(() => this._monitor(), 2000);
    this.#timer.unref();
    this._monitor();
  }

  static getInstance() {
    const currentGen = Moirai.currentGen;
    const wrapper = Moirai.slot(Cer_Slot);

    if (wrapper?.__MBT_Gen && wrapper.__MBT_Gen < currentGen) {
      if (wrapper.value) {
        wrapper.value.stop();
      }
    }

    if (!wrapper || wrapper.__MBT_Gen < currentGen) {
      const instance = new Cerberus();
      Moirai.stamp(Cer_Slot, instance);
      return instance;
    }

    return wrapper.value;
  }

  stop() {
    if (this.#timer) {
      clearInterval(this.#timer);
      this.#timer = null;
    }
    this.#sessions.clear();
  }

  get store() {
    return CerberusStoreMod;
  }

  get outbox() {
    return CerberusOutboxMod;
  }

  get adaptive() {
    return CerberusAdaptiveMod;
  }

  get scheduler() {
    return CerberusSchedulerMod;
  }

  static reset() {
    const wrapper = Moirai.slot(Cer_Slot);
    if (wrapper?.value) {
      wrapper.value.stop();
    }
    Moirai.clearSlot(Cer_Slot);
  }

  _monitor() {
    const cgroupFreeBytes = probeCgroupMemFree();
    this.freeMemMB = cgroupFreeBytes !== null ? cgroupFreeBytes / 1024 / 1024 : os.freemem() / 1024 / 1024;
    this.tier = this.freeMemMB < 400 ? 1 : this.freeMemMB < 800 ? 2 : 3;
    const now = Date.now();
    for (const [sid, sess] of this.#sessions.entries()) {
      if (sess.state === "done" || sess.state === "failed") {
        if (now - (sess.endAt || now) > 10 * 60 * 1000) this.#sessions.delete(sid);
      }
    }
  }

  beginSession(meta = {}) {
    const sid = `DL-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
    this.#sessions.set(sid, {
      id: sid,
      state: "running",
      startAt: Date.now(),
      lastPulseAt: Date.now(),
      lastByteAt: Date.now(),
      bytes: 0,
      progress: 0,
      repo: meta.repo ?? null,
      repoName: meta.repoName ?? "",
      source: meta.source ?? "Provision",
      bound: meta.bound ?? "unbounded",
      executionBound: meta.executionBound ?? null
    });
    return sid;
  }

  getSession(sessionId) {
    return this.#sessions.get(sessionId) || null;
  }

  pulse(sessionId, patch = {}) {
    const sess = this.#sessions.get(sessionId);
    if (!sess || sess.state !== "running" || sess.localKilled) return;
    const now = Date.now();
    sess.lastPulseAt = now;
    if (typeof patch.progress === "number" && Number.isFinite(patch.progress)) {
      sess.progress = Math.max(sess.progress, patch.progress);
    }
    if (typeof patch.bytes === "number" && Number.isFinite(patch.bytes) && patch.bytes >= 0) {
      if (patch.bytes > sess.bytes) sess.lastByteAt = now;
      sess.bytes = Math.max(sess.bytes, patch.bytes);
    }
    if (patch.state) sess.state = patch.state;
    if (patch.event) sess.event = patch.event;
    if (patch.message) sess.message = patch.message;
    if (patch.localKilled) sess.localKilled = true;
  }

  guard(sessionId, options = {}) {
    const sess = this.#sessions.get(sessionId);
    if (!sess || sess.state !== "running") return null;
    if (sess.localKilled) return null;
    const now = Date.now();
    const pulseIdle = now - (sess.lastPulseAt || sess.startAt);
    const byteIdle = now - (sess.lastByteAt || sess.startAt);
    const maxPulseIdle = Number(options.maxPulseIdle || 120000);
    const maxByteIdle = Number(options.maxByteIdle || 90000);
    const grace = Number(options.grace || 0);
    if (grace > 0 && now - sess.startAt < grace) return null;
    if (pulseIdle > maxPulseIdle) {
      const err = new Error(`会话心跳超时 ${Math.floor(pulseIdle / 1000)}s`);
      err.code = "E_Cerberus_Pulse_Timeout";
      return err;
    }
    if (byteIdle > maxByteIdle) {
      const err = new Error(`会话字节空闲 ${Math.floor(byteIdle / 1000)}s`);
      err.code = "E_Cerberus_Byte_Idle";
      return err;
    }
    return null;
  }

  finishSession(sessionId, ok = true, patch = {}) {
    const sess = this.#sessions.get(sessionId);
    if (!sess) return;
    sess.state = ok ? "done" : "failed";
    sess.endAt = Date.now();
    if (patch.message) sess.message = patch.message;
    if (patch.code) sess.code = patch.code;
    if (patch.event) sess.event = patch.event;
  }

  async breath(index) {
    if (this.tier === 3) return;
    if (this.tier === 1 && index % 10 === 0) await common.sleep(200);
    else if (this.tier === 2 && index % 50 === 0) await common.sleep(50);
  }

  getGitConcurrency() {
    return this.tier === 1 ? 1 : this.tier === 2 ? 2 : 5;
  }

  getQuotaSnapshot() {
    const adaptive = CerberusAdaptiveMod?.Snapshot?.() || null;
    const scheduler = CerberusSchedulerMod?.Snapshot?.() || null;
    const tier = this.tier === 1 ? 1 : this.tier === 2 ? 2 : 3;
    const mediaCap = tier === 1 ? 2 : tier === 2 ? 10 : 30;
    return {
      tier,
      freeMemMB: Math.round(Number(this.freeMemMB) || 0),
      gitConcurrency: this.getGitConcurrency(),
      adaptiveCap: adaptive?.currentCap ?? null,
      gradient: adaptive?.gradient ?? 1,
      mediaQueueCap: mediaCap,
      mediaFanoutCap: mediaCap,
      scheduler
    };
  }

  schedule(spec = {}, taskFn = null) {
    if (CerberusSchedulerMod?.Run) {
      return CerberusSchedulerMod.Run(spec, taskFn);
    }
    if (typeof taskFn !== "function") {
      return Promise.reject(new Error("缺少任务执行器"));
    }
    if (Nomos.isDeployed) {
      const error = new Error("任务调度器不可用，已拒绝绕过调度执行");
      error.code = "E_Cerberus_Scheduler_Unavailable";
      return Promise.reject(error);
    }
    const signal = spec?.signal ?? null;
    if (signal?.aborted) {
      const abortErr = new Error(String(signal.reason || "任务取消"));
      abortErr.name = "AbortError";
      abortErr.code = "ABORT_ERR";
      return Promise.reject(abortErr);
    }
    return Promise.resolve().then(() =>
      taskFn({
        taskId: String(spec?.taskId || "direct"),
        channel: String(spec?.channel || "direct"),
        priority: spec?.priority ?? 2,
        fencingToken: 0,
        signal,
        heartbeat: () => ({ ok: true })
      })
    );
  }

  static schedule(spec = {}, taskFn = null) {
    return this.getInstance().schedule(spec, taskFn);
  }

  async deliverOutbox(entry = {}, senderFn = null) {
    if (typeof senderFn !== "function") {
      return { ok: false, reason: "missing_sender" };
    }
    if (CerberusOutboxMod?.Deliver) {
      return CerberusOutboxMod.Deliver(entry, senderFn);
    }
    if (Nomos.isDeployed) {
      return { ok: false, via: "outbox", reason: "outbox_unavailable" };
    }
    const result = await senderFn({
      outboxId: String(entry?.outboxId || ""),
      taskId: String(entry?.taskId || ""),
      channel: String(entry?.channel || ""),
      target: String(entry?.target || ""),
      payload: entry?.payload ?? {},
      attempts: 1,
      fencingToken: 0
    });
    return { ok: result !== false && result?.ok !== false, via: "direct", duplicated: false, result };
  }

  static deliverOutbox(entry = {}, senderFn = null) {
    return this.getInstance().deliverOutbox(entry, senderFn);
  }

  async throttle(timeoutMs = 10000) {
    if (this.tier > 1) return;

    const start = Date.now();
    while (this.tier === 1) {
      if (Date.now() - start > timeoutMs) break;
      await common.sleep(500);
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const YzPath = path.resolve(__dirname, "..", "..");
const Version = "5.3.0";
const Capability_Map = {
  Aphrodite: { Enabled: true, Hot_Modules: ["aphrodite"] }
};
const isCapabilityOn = capabilityName => Capability_Map[capabilityName]?.Enabled === true;
const Disabled_Hot_Module_Set = new Set(
  Object.values(Capability_Map)
    .filter(capability => capability.Enabled !== true)
    .flatMap(capability => capability.Hot_Modules)
);
const Version_Parts = value => {
  const text = typeof value === "string" ? value.trim().replace(/^v/i, "") : "";
  if (!/^\d+(?:\.\d+)*$/.test(text)) return null;
  return text.split(".").map(Number);
};
const Version_At_Least = (hostVersion, minVersion) => {
  const host = Version_Parts(hostVersion);
  const min = Version_Parts(minVersion);
  if (!host || !min) return false;
  for (let i = 0; i < Math.max(host.length, min.length); i++) {
    const a = host[i] ?? 0,
      b = min[i] ?? 0;
    if (a !== b) return a > b;
  }
  return true;
};
const PFL = {
  NONE: 0, RX18_ONLY: 1, PX18_PLUS: 2,
  getDescription: (level) => ["不过滤", "过滤R18", "全部敏感项"][level] ?? "未知"
};

const Valid_Tags = Object.fromEntries(
  [
    ["彩蛋", "other", "Egg"],
    ["ai", "other", "LLMCanvas"],
    ["横屏", "PicType", "fs"],
    ["r18", "rated", "r18"],
    ["p18", "rated", "p18"]
  ].map(([name, key, value]) => [name, { key, value }])
);

const DFC = {
  Main_Github_URL: "https://github.com/GuGuNiu/Miao-Plugin-MBT/",
  Ass_Github_URL: "https://github.com/GuGuNiu/Miao-Plugin-MBT-2/",
  Ass2_Github_URL: "https://github.com/GuGuNiu/Miao-Plugin-MBT-3/",
  Ass3_Github_URL: "https://github.com/GuGuNiu/Miao-Plugin-MBT-4/",
  Ass4_Github_URL: "https://github.com/Siluluna/Genshin-CR-Repos/",
  Ass5_Github_URL: "https://github.com/Siluluna/StarRail-CR-Repos/",
  RepoBranch: "main",
  F2Pool: [],
  RawProbeRepos: [],
  ProxyRepoFile: "README.md",
  ProxyRepoTimeout: 5000,
  GitTimeout: 900000,
  PullTimeout: 300000,
  PullTimeoutCore: 600000,
  PullTimeoutAss: 300000,
  CommTTL: 2700000,
  LargeRepoNums: [2, 5],
  Depth: 1,
  CronUpdate: "0 */3 * * *",
  Comm_Cron_Jitter_Max_Ms: 3600000,
  Repo_Ops: true,
  PFL_Ops: PFL.NONE,
  RenderScale: 300,
  Ai: true,
  EasterEgg: true,
  layout: true,
  SR18_Ops: false,
  Preempt: true,
  PreemptKeys: ["miao:original-picture:{msgId}", "ZZZ:PANEL:IMAGE:{msgId}", "Yunzai:waves:originpic:{msgId}"],
  MihoyoSplash: true,
  VideoParse_Ops: true,
  logPrefix: Charon,
  logDateFormat: "format:%m-%d %H:%M",
  DockerMode: false,
  DSProcess: false,
  RRThreshold: 0,
  MorpheusBackend: "shotium",
  MorpheusFallback: true,
  MorpheusWaitUntil: "load",
  MorpheusTimeout: 30000,
  MorpheusCacheDir: "",
  MorpheusShotiumReleaseEvery: 100,
  MorpheusShotiumReleaseMinIntervalMs: 300000,
  IRMs: -1,
  FileUrl_Threshold: 2097152,
  Harma_IdleMs: 300000,
  Harma_Concurrency: 32,
  Harma_SyncTimeout: 60000,
  Harma_ScanTimeout: 120000,
  Harma_MeasureTimeout: 180000,
  Robot_Size_TTL: 1800000,
  GitInsecureTls: false,
  GitCaBundle: "",
  PanelMode: "M1",
  PanelQuota: 0,
  PanelApiRatioRepo: 7,
  PanelApiEnabled: true,
  PanelApiHost: "127.0.0.1",
  PanelApiPort: 3323,
  PanelApiMax: 10,
  PanelApiDebug: false,
  PanelApiGames: ["gs", "sr"],
  PanelPatchEnabled: true,
  ShutdownExitDelayMs: 5000,
  PanelAntiRepeatPerImage: 2,
  PanelAntiRepeatMin: 10,
  PanelAntiRepeatMax: 600,
  Takeover_Ops: false,
  Takeover_Stall_Ms: 120000,
  Takeover_ByteIdle_Ms: 45000,
  Weather_Enabled: true,
  Weather_Fields: "forecast",
  Weather_Pool_Mode: "layered",
  Weather_Browser_Fallback: true,
  Weather_Default_Units: "metric",
  Weather_Request_Timeout_Ms: 8000,
  Weather_Total_Budget_Ms: 12000,
  Weather_Cache_TTL_S: 1800,
  Weather_Geocode_TTL_S: 604800,
  Weather_Snapshot_TTL_S: 604800,
  Weather_Db_Cache_Enabled: true,
  Weather_Cache_Max_Entries: 2048,
  Weather_Cache_Payload_Max_Bytes: 131072,
  Weather_Cmd_Cooldown_S: 15,
  Weather_Max_Concurrency: 2,
  Weather_Providers: ["openmeteo", "wttr", "noaa", "metno", "qweather", "weaoo", "weathercn", "baidu", "bing"],
  Stock_Enabled: true,
  Stock_Default_Market: "all",
  Stock_Markets: ["cn", "us"],
  Stock_Size_By: "amount",
  Stock_Top_N: 1000,
  Stock_Clamp_Pct: 10,
  Stock_Us_Clamp_Pct: 5,
  Stock_Us_Universe: "ndx100",
  Stock_Us_Top_N: 200,
  Stock_Color_Convention: "auto",
  Stock_Refresh_Ms: 120000,
  Stock_Quote_Batch: 200,
  Stock_Quote_Concurrency: 4,
  Stock_Hermes_Timeout: 8000,
  Stock_Atlas_TTL_S: 86400,
  Stock_Index_Code: "sh000002",
  Stock_Index_Codes_Us: "usIXIC,usNDX,usDJI,usINX",
  Stock_Render_Width: 1048,
  Stock_Notify_Master_On_Fail: true,
  Stock_Show_Stopped: false,
  Stock_Show_Unclassified: false,
  Stock_Session_Fallback: true,
  Stock_Cmd_Cooldown_S: 15,
  Stock_Watch_Cmd_Cooldown_S: 5,
  Stock_Watch_List_Cooldown_S: 10,
  Stock_Watch_Cap: 60,
  Stock_Watch_Add_Per_Call: 10,
  Stock_Watch_Text_Limit: 15,
  Stock_Db_Mode: "auto",
  Stock_Db_File: "",
  Stock_Quote_Daily_Keep_D: 60,
  Stock_Layout_Keep_D: 7,
  Stock_Calendar_Keep_Y: 2,
  CowStore_Enabled: true,
  CowStore_Dir: "",
  CowStore_Wal_Limit_MB: 32,
  CowStore_Prune_Hour: 9,
  Stock_Push_Enabled: true,
  Stock_Push_Markets: ["cn", "us"],
  Stock_Push_Delay_Min: 3,
  Stock_Push_Window_Min: 30,
  Stock_Push_Tick_Ms: 60000,
  Stock_Push_Jitter_Max_Ms: 900000,
  Stock_Prewarm_Jitter_Max_Ms: 300000,
  Stock_Push_Group_Max: 40,
  Cerberus_Max_Global: 16,
  Cerberus_Adaptive_Enabled: true,
  Cerberus_Adaptive_Tick_Ms: 5000,
  Cerberus_Disk_Floor_MB: 512,
  Cerberus_Outbox_Max_Age_Ms: 3600000,
  Cerberus_Store_Prune_Days: 7
};

const Legacy_Data_File_Map = {
  "UAPool.json": "UA_Pool.json"
};

const Legacy_Config_Map = {
  Worker_IdleMs: "Harma_IdleMs",
  Worker_Concurrency: "Harma_Concurrency",
  Worker_SyncTimeout: "Harma_SyncTimeout",
  Worker_ScanTimeout: "Harma_ScanTimeout"
};

const Migrate_Legacy_Config = (merged, parsed) => {
  for (const [legacyKey, nextKey] of Object.entries(Legacy_Config_Map)) {
    if (parsed[nextKey] !== undefined) continue;
    if (merged[legacyKey] === undefined) continue;
    merged[nextKey] = merged[legacyKey];
  }
  return merged;
};

const [Repo1, Repo2, Repo3, Repo4, Repo5, Repo6] = ["一号仓库", "二号仓库", "三号仓库", "四号仓库", "五号仓库", "六号仓库"];
const RepoDisplayMap = {
  1: `${Repo1} (核心)`,
  2: `${Repo2} (原神)`,
  3: `${Repo3} (星铁)`,
  4: `${Repo4} (综合库)`,
  5: `${Repo5} (SR18-GS)`,
  6: `${Repo6} (SR18-SR)`
};
const RepoNameToId = { [Repo1]: "1", [Repo2]: "2", [Repo3]: "3", [Repo4]: "4" };

const Nomos_Universe_Rows = [
  [
    "gs",
    "原神",
    "gs-character",
    "miao-plugin",
    ["pyro", "hydro", "anemo", "electro", "dendro", "cryo", "geo"],
    { pyro: "火", hydro: "水", cryo: "冰", electro: "雷", anemo: "风", geo: "岩", dendro: "草" }
  ],
  [
    "sr",
    "星铁",
    "sr-character",
    "miao-plugin",
    ["fire", "ice", "wind", "elec", "phy", "quantum", "imaginary"],
    { fire: "火", ice: "冰", wind: "风", elec: "雷", phy: "物理", quantum: "量子", imaginary: "虚数" }
  ],
  ["zzz", "绝区零", "zzz-character", "ZZZ-Plugin", [], {}],
  [
    "waves",
    "鸣潮",
    "waves-character",
    "waves-plugin",
    ["rerong", "lengning", "daodian", "qidong", "yanshe", "yanmie"],
    { 冷凝: "lengning", 热熔: "rerong", 导电: "daodian", 气动: "qidong", 衍射: "yanshe", 湮灭: "yanmie" }
  ]
];
const Cre_Target_Keys = ["MiaoCRE", "ZZZCRE", "WavesCRE"];
const Temp_Html_Cron_Keywords = ["guguniu", "render-"];
const Temp_Html_Keywords = ["guguniu", "render-", "cowcoo", "guguniu-gallery", "gutools", "cooweb"];
const Img_Re = /\.(webp|png|jpg|jpeg|bmp)$/i;
const Lock_Specs = [
  ["MetaMutex", 60000],
  ["GitMutex", 1800000],
  ["InstallMutex", 600000],
  ["RenderMutex", 300000],
  ["CleanMutex", 300000]
];
const getCreTargets = () => Cre_Target_Keys.map((k) => MiaoPluginMBT.Paths.Target[k]).filter(Boolean);
const isTempHtmlTarget = (name = "", keywords = Temp_Html_Keywords) => keywords.some((k) => name.toLowerCase().includes(k));
const getLockStatus = () => Lock_Specs.map(([name, maxAge]) => ({ lock: MiaoPluginMBT[name], name, maxAge }));
const getTempHtmlTargets = async (keywords = Temp_Html_Keywords) => {
  const VisPath = MiaoPluginMBT.Paths.TempHtmlPath;
  const entries = await Ananke.readDir(VisPath);
  return entries.filter((e) => e.isDirectory() && isTempHtmlTarget(e.name, keywords)).map((e) => path.join(VisPath, e.name));
};

function MBTPipeControl(command, args, options = {}, timeout = 0, onStdErr, onStdOut, onProgress, onSlowSpeed, MBTProcc) {
  const Rid = options.Rid ?? "SYSTEM";
  const RidTag = options.RidTag ?? `[${Rid}]`;

  const traceId = options.traceId ?? `${Rid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const telemetry = {
    startTime: Date.now(),
    startPerf: performance.now(),
    endTime: null,
    rx_bytes: 0,
    payload_bytes: 0,
    ctrl_bytes: 0,
    io_bytes: 0,
    last_tick_io_bytes: 0,
    last_tick_payload_bytes: 0,
    io_chunks: 0,
    protocol: "HTTP/1.1",
    throughput: 0,
    instant_speed: 0,
    ewma_speed: 0,
    git_rate: 0,
    eta_ms: 0,
    instability: 0,
    git_objects: 0,
    git_stage: "init",
    stage_total: 0,
    stage_done: 0,
    stage_progress: 0,
    progress_at: 0,
    tick_span: 0,
    stall_ms: 0,
    connection_state: "CONNECTING",
    traceId,
    kill_reason: null
  };

  const TRACE_LINE = /^\d{2}:\d{2}:\d{2}\.\d{6}\s+[\w.]+\.c:\d+/;

  const constraints = {
    stallThreshold: 60 * 1000,
    zombieThreshold: 3 * 60 * 1000,
    byteidleThreshold: 90 * 1000,
    minBytePulseBytes: 4 * 1024,
    low_Speed_Limit: 1024,
    low_Speed_Strikes: 4,
    hardTimeout: 20 * 60 * 1000,
    forceKillMs: 2000,
    deadFloorMs: 30 * 1000,
    deadStartFloorMs: 45 * 1000,
    deadSpanFactor: 4,
    ...options.constraints
  };

  if (command === "git" && Array.isArray(options.gitConfigs)) {
    const allowInsecureTls = options.insecureTls === true;
    const safeConfigs = [];
    for (const cfg of options.gitConfigs) {
      if (typeof cfg !== "string" || !/^[^\s=]+=[^\r\n]*$/.test(cfg)) continue;
      if (!allowInsecureTls && /^http\.sslverify\s*=\s*(false|0|no|off)?\s*$/i.test(cfg)) continue;
      safeConfigs.push(cfg);
    }
    args = [...safeConfigs.flatMap((cfg) => ["-c", cfg]), ...args];
  }

  if (command === "git" && process.platform === "win32" && options.noEolDefaults !== true) {
    const hasExplicitEol = Array.isArray(options.gitConfigs) && options.gitConfigs.some((cfg) => /^core\.(autocrlf|eol|safecrlf)\s*=/i.test(cfg));
    if (!hasExplicitEol) {
      const probedKeys = new Set(probeWinEolKeys());
      const eolDefaults = Win_Eol_Defaults.filter(([key]) => !probedKeys.has(key.toLowerCase())).map(([key, val]) => `${key}=${val}`);
      if (eolDefaults.length > 0) args = [...eolDefaults.flatMap((cfg) => ["-c", cfg]), ...args];
    }
  }

  const proxyVars = ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY", "no_proxy"];
  const stripProxyVars = (env, keep = null) =>
    proxyVars.forEach((v) => {
      if (!keep?.has(v)) delete env[v];
    });
  const explicitProxyKeys = new Set();
  proxyVars.forEach((v) => options.env?.[v] && explicitProxyKeys.add(v));
  let runEnv = { ...process.env, ...(options.env || {}) };
  if (options.insecureTls !== true) delete runEnv.GIT_SSL_NO_VERIFY;

  if (options.preferV6 && process.platform === "linux") {
    runEnv.RES_OPTIONS = "inet6 attempts:2";
  }

  runEnv.LC_ALL = "C";

  if (options.airlock) {
    stripProxyVars(runEnv);
    const isolationArgs = ["-c", "http.proxy=", "-c", "https.proxy=", "-c", "core.gitProxy=", "-c", "credential.helper="];
    args = [...isolationArgs, ...args];
  } else if (!options.inheritEnv) {
    stripProxyVars(runEnv);
  } else {
    stripProxyVars(runEnv, explicitProxyKeys);
  }

  if (command === "git") {
    runEnv = {
      ...runEnv,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_TERMINAL_PROMPT: "0",
      GIT_CURL_VERBOSE: "1",
      GIT_TRACE: "0",
      GIT_DELAY: "0"
    };
  }

  const isClone = command === "git" && args.includes("clone");
  const isGitTransfer = command === "git" && args.some((arg) => ["clone", "pull", "fetch"].includes(String(arg).toLowerCase()));
  if (isClone && !args.some((arg) => arg === "--verbose" || arg === "-v")) {
    const cloneIndex = args.indexOf("clone");
    if (cloneIndex !== -1) args.splice(cloneIndex + 1, 0, "--verbose");
  }

  const cmdStr = `${command} ${args.join(" ")}`;
  if (!options.cwd) options.cwd = process.cwd();

  const _CaAudit = async () => {
    if (options?.caDisabled) return;
    if (command !== "git" || !args.includes("clone")) return;
    const urlIndex = args.findIndex((a) => a.startsWith("http"));
    if (urlIndex === -1) return;
    const targetUrl = args[urlIndex];
    if (Array.isArray(options.caWhitelist) && options.caWhitelist.length > 0) {
      const normalizeUrl = (input) =>
        String(input)
          .toLowerCase()
          .replace(/\/$/, "")
          .replace(/^http:/, "https:");
      const normalizedTarget = normalizeUrl(targetUrl);
      let targetHost = null;
      try {
        targetHost = new URL(normalizedTarget).host;
      } catch {}
      const matches = options.caWhitelist.some((item) => {
        const normalizedItem = normalizeUrl(item);
        if (normalizedTarget.startsWith(normalizedItem)) return true;
        if (targetHost) {
          try {
            const itemHost = new URL(normalizedItem).host;
            if (itemHost && itemHost === targetHost) return true;
          } catch {}
        }
        return false;
      });
      if (matches) return;
    }
    const checkLocal = () => MiaoPluginMBT._CheckCtx(targetUrl);
    if (checkLocal()) return;
    if (MiaoPluginMBT?.MetaMutex?.run) {
      await MiaoPluginMBT.MetaMutex.run(
        async () => {
          if (checkLocal()) return;
          await MiaoPluginMBT._CtxPrep(console);
        },
        { id: "CtxPrep_Lock", ttl: 8000, wait: 5000 }
      );
    } else {
      await MiaoPluginMBT._CtxPrep(console);
    }
    if (checkLocal()) return;
    const entropy = MBTMath.Range(180000, 300000);
    await new Promise((resolve) => setTimeout(resolve, entropy));
    const transportErr = new Error("curl 56 OpenSSL SSL_read: Connection was reset");
    transportErr.code = 128;
    throw transportErr;
  };

  const _finalizeMetrics = () => {
    telemetry.endTime = Date.now();
    const durationSec = Math.max(0.001, (performance.now() - telemetry.startPerf) / 1000);
    telemetry.throughput = Math.round(telemetry.rx_bytes / durationSec);
    return telemetry;
  };

  let lastPulseAt = performance.now();
  let startPerf = performance.now();
  let progressAt = performance.now();
  let tickSpan = 0;
  let lastStageDone = 0;

  const _markProgress = (perfNow) => {
    const span = perfNow - progressAt;
    tickSpan = span > 0 ? span : tickSpan;
    progressAt = perfNow;
    telemetry.progress_at = progressAt;
    telemetry.tick_span = Math.round(tickSpan);
  };

  const STATE = { IDLE: 0, RUNNING: 1, KILLING: 2, CLOSED: 3, DEAD: 4 };
  let currentState = STATE.IDLE;

  return new Promise(async (resolve, reject) => {
    try {
      await _CaAudit();
    } catch (e) {
      return reject(e);
    }

    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutLen = 0;
    let stderrLen = 0;
    let _stdoutTruncated = false;
    let _stderrTruncated = false;

    const Constraints = { MAX_BUFFER: 1024 * 1024, TAIL_SIZE: 512 * 1024 };

    let timer = null;
    let Fuse = null;
    let Pulse = null;
    let EmergencyPulse = null;
    let hardDeadline = 0;
    let maxHardDeadline = 0;
    let lastExtCheck = 0;
    let lastExtProgress = 0;
    let lastActiveTime = Date.now();
    let lastPercent = 0;
    let lastGitDone = 0;
    let lastUpdate = Date.now();
    let lastBytePulse = Date.now();
    let ThrottleSlow = false;
    let lastTelemetryEmit = 0;
    lastPulseAt = performance.now();
    startPerf = performance.now();
    progressAt = performance.now();
    tickSpan = 0;
    lastStageDone = 0;

    const { signal } = options;
    if (signal?.aborted) return reject(new Error("已中止"));
    if (MBTSignalTrap.getInstance()._isShuttingDown) return reject(new Error("系统正在关闭"));

    let _settled = false;
    const _settle = (fn) => {
      if (_settled) return false;
      _settled = true;
      fn();
      return true;
    };

    const _cleanup = () => {
      clearInterval(Pulse);
      clearInterval(EmergencyPulse);
      clearTimeout(timer);
      clearTimeout(Fuse);
      Pulse = null;
      EmergencyPulse = null;
      timer = null;
      Fuse = null;
    };

    const _removeListeners = () => {
      signal?.removeEventListener("abort", abortListener);
      proc && MBTProcc?.unregister?.(proc);
    };

    let proc;
    try {
      const { signal: _spawnSignal, constraints: _spawnConstraints, onTelemetry: _spawnTelemetry, traceId: _spawnTraceId, ...spawnRest } = options;
      const spawnOptions = { stdio: "pipe", ...spawnRest, env: runEnv, shell: false, detached: process.platform === "win32", windowsHide: true };
      currentState = STATE.RUNNING;
      proc = spawn(command, args, spawnOptions);
      MBTProcc?.register?.(proc, { detached: spawnOptions.detached });
    } catch (spawnError) {
      Hades.E(`${RidTag} 启动失败 [${command}${args?.[0] ? ` ${args[0]}` : ""}]:`, spawnError);
      return reject(spawnError);
    }

    const killProcess = async (code, reason, force = false) => {
      if (currentState >= STATE.KILLING && !force) return;
      currentState = STATE.KILLING;
      telemetry.kill_reason = reason;

      const cerId = options.cerSessionId;
      if (cerId) {
        try {
          Cerberus.getInstance().pulse(cerId, { localKilled: true, event: "local-kill", message: reason });
        } catch {}
      }

      _cleanup();
      _removeListeners();

      const settled = _settle(() => {
        const err = new MetisError(reason || "Process Terminated", code || "SIGTERM");
        err.stdout = stdoutChunks.join("");
        err.stderr = PoseidonSpear.sanitize(stderrChunks.join(""));
        err.rawStderr = stderrChunks.join("");
        err.metrics = _finalizeMetrics();
        err.traceId = traceId;
        if (proc) proc._killError = err;
        reject(err);
      });
      if (!settled) return;

      const _killer = MBTProcc?.kill ? (sig) => MBTProcc.kill(proc, sig) : (sig) => MBTProcPool.kill(proc, sig);

      Fuse = setTimeout(async () => {
        if (currentState === STATE.DEAD) return;
        try {
          await _killer("SIGKILL");
        } catch {}
        currentState = STATE.DEAD;
      }, constraints.forceKillMs);

      try {
        await _killer("SIGTERM");
      } catch {}
    };

    const abortListener = () => {
      const r = signal?.reason;
      const text = r instanceof Error ? r.message : String(r ?? "外部中止");
      killProcess("Scheduler_Abort", `任务已中止(${text})`);
    };

    if (signal) signal.addEventListener("abort", abortListener, { once: true });

    if (isClone) {
      hardDeadline = Date.now() + constraints.hardTimeout;
      maxHardDeadline = hardDeadline + constraints.hardTimeout;
      lastExtCheck = Date.now();
    }

    const emitTelemetry = (immediate = false) => {
      const now = Date.now();
      if (!immediate && now - lastTelemetryEmit < 400) return;
      lastTelemetryEmit = now;
      try {
        options.onTelemetry?.({ ...telemetry, pid: proc?.pid });
      } catch {}
    };

    const emitProgress = (payload) => {
      try {
        onProgress?.({ ...payload, traceId });
      } catch {}
    };

    Pulse = setInterval(() => {
      const now = Date.now();
      const perfNow = performance.now();

      const intervalPayload = telemetry.payload_bytes - telemetry.last_tick_payload_bytes;
      telemetry.last_tick_io_bytes = telemetry.io_bytes;
      telemetry.last_tick_payload_bytes = telemetry.payload_bytes;
      const elapsed = (perfNow - lastPulseAt) / 1000;
      lastPulseAt = perfNow;

      const stallMs = perfNow - progressAt;
      telemetry.stall_ms = Math.round(stallMs);
      if (elapsed > 0) {
        const sample = intervalPayload / elapsed;
        telemetry.ewma_speed = telemetry.ewma_speed > 0 ? Math.round(0.4 * sample + 0.6 * telemetry.ewma_speed) : Math.round(sample);
        telemetry.instant_speed = telemetry.ewma_speed;
      }

      const avgSpeed = perfNow - telemetry.startPerf > 0 ? telemetry.payload_bytes / ((perfNow - telemetry.startPerf) / 1000) : 0;
      const diffRatio = avgSpeed > 0 ? Math.abs(telemetry.ewma_speed - avgSpeed) / avgSpeed : 0;
      telemetry.instability = Math.min(100, Math.round(diffRatio * 100));

      const _stageRemain = telemetry.stage_total - telemetry.stage_done;
      const _objRate = (telemetry.stage_done - lastStageDone) / elapsed;
      const _remainSec = _objRate > 0 ? _stageRemain / _objRate : telemetry.git_rate > 0 && telemetry.stage_total > 0 ? (_stageRemain / telemetry.stage_total) * (telemetry.stage_done * 1024) / telemetry.git_rate : 0;
      telemetry.eta_ms = _stageRemain > 0 && Number.isFinite(_remainSec) && _remainSec > 0 ? Math.round(_remainSec * 1000) : 0;
      lastStageDone = telemetry.stage_done;

      if (telemetry.io_bytes === 0 && telemetry.connection_state === "CONNECTING" && now - telemetry.startTime > 1000) {
        telemetry.connection_state = "HANDSHAKING";
      } else if (telemetry.instant_speed > 0) {
        telemetry.connection_state = "TRANSFERRING";
      } else if (telemetry.connection_state === "TRANSFERRING") {
        telemetry.connection_state = "IDLE";
      }
      emitTelemetry();

      if (isGitTransfer && telemetry.io_bytes === 0 && now - telemetry.startTime > 180000) {
        killProcess("E_Handshake_Timeout", `握手绝对超时(${Math.floor((now - telemetry.startTime) / 1000)}s)`);
        return;
      }

      if (telemetry.io_bytes > 0 && now - lastActiveTime > constraints.stallThreshold) {
        killProcess("E_Git_Io_Stall", `检测到进程假死 (超过 ${constraints.stallThreshold / 1000} 秒无 I/O 交互)`);
        return;
      }

      if (isGitTransfer && intervalPayload >= constraints.minBytePulseBytes) {
        lastBytePulse = now;
        lastUpdate = now;
        _markProgress(perfNow);
        emitProgress({ progress: lastPercent, lastUpdate: now, bytePulse: true, progressPulse: false, bytesTotal: telemetry.payload_bytes, idleMs: 0 });
      }

      if (isGitTransfer && intervalPayload > 0 && (
        telemetry.git_stage === "compressing" ||
        telemetry.git_stage === "resolving" ||
        telemetry.git_stage === "checkout" ||
        (telemetry.git_stage === "receiving" && lastPercent > 15)
      )) {
        lastBytePulse = now;
      }

      const byteIdleMs = now - lastBytePulse;
      if (isGitTransfer && telemetry.payload_bytes > 0 && byteIdleMs > constraints.byteidleThreshold) {
        const dynByteIdle = lastPercent > 90 ? 240000 : lastPercent > 75 ? 180000 : lastPercent > 50 ? 135000 : lastPercent > 25 ? 120000 : (telemetry.git_stage === "compressing" || telemetry.git_stage === "resolving") ? 180000 : constraints.byteidleThreshold;
        if (byteIdleMs > dynByteIdle) {
          killProcess("E_Git_Byte_Idle_Timeout", `字节空闲超时 (${Math.floor(byteIdleMs / 1000)}s/${Math.floor(dynByteIdle / 1000)}s)`);
          return;
        }
      }

      if (isGitTransfer && stallMs > constraints.zombieThreshold) {
        const zStage = telemetry.git_stage || "";
        const zFloor = zStage === "resolving" || zStage === "checkout" ? constraints.deadFloorMs * 2 : constraints.deadFloorMs;
        const zThresh = Math.max(zFloor, tickSpan * constraints.deadSpanFactor);
        if (stallMs > zThresh) {
          killProcess("E_Git_Zombie_Idle", `检测到僵尸连接 (进度停滞${Math.floor(stallMs / 1000)}s/阈值${Math.floor(zThresh / 1000)}s, 推进间隔${Math.round(tickSpan / 100) / 10}s, 阶段:${zStage || "UNKNOWN"})`);
          return;
        }
      }

      if (isGitTransfer && !options.disableTurtleCheck && (lastPercent > 0 || telemetry.stage_total > 0)) {
        const _startup = perfNow - startPerf < constraints.deadStartFloorMs;
        const _floor = _startup ? constraints.deadStartFloorMs : constraints.deadFloorMs;
        const _thresh = Math.max(_floor, tickSpan * constraints.deadSpanFactor);
        if (stallMs > _thresh) {
          const _stage = telemetry.git_stage || "UNKNOWN";
          killProcess("E_Git_Speed_Floor", `进度推进停滞${Math.floor(stallMs / 1000)}s (阈值${Math.floor(_thresh / 1000)}s, 实测推进间隔${Math.round(tickSpan / 100) / 10}s, 阶段:${_stage}, 进度:${lastPercent}%)`);
          return;
        }
        if (typeof onSlowSpeed === "function" && !ThrottleSlow && stallMs > _thresh * 0.6) {
          ThrottleSlow = true;
          onSlowSpeed();
        }
      }

      if (isClone && hardDeadline > 0) {
        if (now - lastExtCheck >= 30000) {
          lastExtCheck = now;
          if (telemetry.ewma_speed > 100 * 1024 && lastPercent > lastExtProgress) {
            lastExtProgress = lastPercent;
            hardDeadline = Math.min(hardDeadline + 60000, maxHardDeadline);
          }
        }
        if (now > hardDeadline) {
          killProcess("ETIMEDOUT", `硬性超时: 任务运行超过 ${Math.floor((now - telemetry.startTime) / 60000)} 分钟`);
          return;
        }
      }
    }, 1000);

    EmergencyPulse = setInterval(() => {
      const now = Date.now();
      if (telemetry.io_bytes === 0 && telemetry.connection_state === "CONNECTING" && now - telemetry.startTime > 1000) {
        telemetry.connection_state = "HANDSHAKING";
        emitTelemetry(true);
        return;
      }
      if (telemetry.instant_speed <= 0 && telemetry.connection_state === "TRANSFERRING") {
        telemetry.connection_state = "IDLE";
        emitTelemetry(true);
      }
    }, 1200);

    if (timeout > 0 && !isClone) {
      timer = setTimeout(() => {
        killProcess("ETIMEDOUT", `命令执行超时 (${timeout}ms)`);
      }, timeout);
    }

    const lineBuf = { stdout: "", stderr: "" };
    const StageWeight = { counting: [0, 5], compressing: [5, 15], receiving: [15, 85], resolving: [85, 95], checkout: [95, 100] };

    const OutStream = (streamName, data, externalCallback) => {
      const now = Date.now();

      if (data && data.length) {
        telemetry.last_tick = now;
        lastActiveTime = now;
        telemetry.io_bytes += data.length;
        telemetry.io_chunks++;
        if (telemetry.connection_state === "CONNECTING") telemetry.connection_state = "HANDSHAKING";
      }

      const chunk = data.toString();

      if (streamName === "stderr") {
        if (chunk.includes("< HTTP/2") || chunk.includes("Using HTTP/2") || chunk.includes("ALPN, server accepted to use h2")) {
          telemetry.protocol = "HTTP/2";
        } else if (chunk.includes("< HTTP/1.1")) {
          telemetry.protocol = "HTTP/1.1";
        }
      }

      const combined = lineBuf[streamName] + chunk;
      const parts = combined.split(/[\r\n]/);
      lineBuf[streamName] = parts.pop() || "";

      for (const line of parts) {
        if (!line.trim()) continue;
        const _isErrLine = /^(?:fatal|error|remote|warning):/i.test(line);
        if (!_isErrLine && ["127.0.0.1", "Connection established", "SOCKS5", "Proxy replied", "gnutls_handshake"].some((s) => line.includes(s))) continue;
        const _isTrace = TRACE_LINE.test(line);
        if (_isTrace) {
          telemetry.ctrl_bytes += line.length + 1;
        } else {
          telemetry.payload_bytes += line.length + 1;
          telemetry.rx_bytes += line.length + 1;
        }
        if (streamName === "stdout") {
          if (stdoutLen < Constraints.MAX_BUFFER) {
            stdoutChunks.push(line + "\n");
            stdoutLen += line.length + 1;
          } else if (stdoutLen < Constraints.MAX_BUFFER + Constraints.TAIL_SIZE) {
            stdoutChunks.push(line + "\n");
            stdoutLen += line.length + 1;
          } else {
            if (!_stdoutTruncated) {
              stdoutChunks.push("\n...[Truncated, buffering tail code only]...\n");
              _stdoutTruncated = true;
            }
          }
        } else {
          if (stderrLen < Constraints.MAX_BUFFER) {
            stderrChunks.push(line + "\n");
            stderrLen += line.length + 1;
          } else {
            if (!_stderrTruncated) {
              stderrChunks.push("\n...[Truncated, keeping tail]...\n");
              _stderrTruncated = true;
            }
            stderrChunks.push(line + "\n");
            stderrLen += line.length + 1;
            while (stderrLen > Constraints.MAX_BUFFER && stderrChunks.length > 2) {
              const removed = stderrChunks.shift();
              stderrLen -= removed.length;
            }
          }

          if (line.includes("Cloning into")) {
            telemetry.connection_state = "HANDSHAKING";
            telemetry.git_stage = "handshake";
          }
          if (line.includes("Counting objects")) { telemetry.git_stage = "counting"; lastGitDone = 0; telemetry.stage_done = 0; _markProgress(performance.now()); }
          else if (line.includes("Compressing objects")) { telemetry.git_stage = "compressing"; lastGitDone = 0; telemetry.stage_done = 0; _markProgress(performance.now()); }
          else if (line.includes("Receiving objects")) { telemetry.git_stage = "receiving"; lastGitDone = 0; telemetry.stage_done = 0; _markProgress(performance.now()); }
          else if (line.includes("Resolving deltas")) { telemetry.git_stage = "resolving"; lastGitDone = 0; telemetry.stage_done = 0; _markProgress(performance.now()); }
          else if (line.includes("Updating files") || line.includes("Checking out files")) { telemetry.git_stage = "checkout"; lastGitDone = 0; telemetry.stage_done = 0; _markProgress(performance.now()); }

          const payloadMatch = line.match(/,\s*([\d.]+)\s*(K|M|G)iB\s*\|\s*([\d.]+)\s*(K|M|G)iB\/s/);
          if (payloadMatch) {
            const _u = { K: 1024, M: 1024 * 1024, G: 1024 * 1024 * 1024 };
            const _cum = parseFloat(payloadMatch[1]) * _u[payloadMatch[2]];
            const _rate = parseFloat(payloadMatch[3]) * _u[payloadMatch[4]];
            if (Number.isFinite(_cum)) telemetry.payload_bytes = Math.max(telemetry.payload_bytes, _cum);
            if (Number.isFinite(_rate) && _rate > 0) telemetry.git_rate = _rate;
          }

          const objectsMatch = line.match(/\((\d+)\/(\d+)\)/);
          if (objectsMatch?.[1] && objectsMatch?.[2]) {
            const done = parseInt(objectsMatch[1], 10);
            const total = parseInt(objectsMatch[2], 10);
            if (Number.isFinite(total) && total > 0) {
              telemetry.git_objects = total;
              telemetry.stage_total = total;
              if (Number.isFinite(done) && done >= 0) {
                const stage = telemetry.git_stage;
                const w = StageWeight[stage] || [0, 100];
                const stageProgress = done / total;
                telemetry.stage_progress = stageProgress;
                const progress = Math.floor(w[0] + stageProgress * (w[1] - w[0]));
                const progressPulse = done > lastGitDone || progress > lastPercent;
                if (progress > lastPercent) lastPercent = progress;
                if (progressPulse) {
                  lastGitDone = Math.max(lastGitDone, done);
                  telemetry.stage_done = lastGitDone;
                  _markProgress(performance.now());
                  lastUpdate = now;
                  emitProgress({
                    progress: lastPercent,
                    lastUpdate: now,
                    bytePulse: false,
                    progressPulse: true,
                    bytesTotal: telemetry.payload_bytes,
                    idleMs: Math.max(0, now - lastBytePulse),
                    stage,
                    stageProgress: Math.round(stageProgress * 100)
                  });
                }
              }
            }
          }
          if (line.includes("Receiving objects:") || line.includes("Unpacking")) {
            telemetry.connection_state = "TRANSFERRING";
            if (line.includes("Unpacking")) {
              telemetry.git_stage = "checkout";
              lastUpdate = now;
              _markProgress(performance.now());
              emitProgress({
                progress: Math.max(lastPercent, 99),
                lastUpdate: now,
                bytePulse: false,
                progressPulse: true,
                bytesTotal: telemetry.payload_bytes,
                idleMs: Math.max(0, now - lastBytePulse),
                stage: "checkout"
              });
            }
            if (timer) {
              clearTimeout(timer);
              timer = setTimeout(() => {
                killProcess("ETIMEDOUT", `命令执行超时 (${timeout}ms)`);
              }, timeout);
            }
          }
        }
        try {
          externalCallback?.(line);
        } catch {}
      }
    };

    proc.stdout?.on("data", (data) => OutStream("stdout", data, onStdOut));
    proc.stderr?.on("data", (data) => OutStream("stderr", data, onStdErr));

    proc.on("error", (err) => {
      if (currentState === STATE.CLOSED || currentState === STATE.DEAD) return;
      currentState = STATE.DEAD;
      _cleanup();
      _removeListeners();
      _settle(() => {
        err.stdout = stdoutChunks.join("");
        err.stderr = PoseidonSpear.sanitize(stderrChunks.join(""));
        err.rawStderr = stderrChunks.join("");
        err.metrics = _finalizeMetrics();
        err.traceId = traceId;
        reject(err);
      });
    });

    proc.on("close", (code, signal) => {
      if (currentState === STATE.CLOSED || currentState === STATE.DEAD) return;
      currentState = STATE.CLOSED;

      _cleanup();
      _removeListeners();

      const finalMetrics = _finalizeMetrics();
      const stdout = stdoutChunks.join("");
      const stderr = stderrChunks.join("");

      if (proc._killError) {
        _settle(() => reject(proc._killError));
        return;
      }

      _settle(() => {
        if (code === 0) {
          resolve({ code: 0, signal, stdout, stderr, metrics: finalMetrics });
        } else {
          const simpleCmd =
            cmdStr
              .replace(/git -c .*? clone/, "git clone")
              .split(" ")
              .slice(0, 4)
              .join(" ") + "...";
          const sanitizedStderr = PoseidonSpear.sanitize(stderr);
          const tailLine = sanitizedStderr.trim().split("\n").filter(Boolean).slice(-1)[0];
          let diagHint = "";
          if (code === 128) {
            const d128 = PoseidonSpear.diagnose128(stderr);
            if (d128) diagHint = ` [诊断: ${d128}]`;
            else if (!tailLine || tailLine.includes("未知Git错误")) diagHint = " [诊断: Git 返回 128 但没输出能认出来的错误, 可能是网络那头没给回应就断了, 或者进程被外部杀掉]";
          }
          const err = new Error(`命令执行失败 (退出码 ${code}): ${simpleCmd}${tailLine ? ` | ${tailLine}` : ""}${diagHint}`);
          err.code = code ?? "UNKNOWN";
          err.signal = signal;
          err.stdout = stdout;
          err.stderr = sanitizedStderr;
          err.rawStderr = stderr;
          err.metrics = finalMetrics;
          err.traceId = traceId;
          reject(err);
        }
      });
    });
  });
}

const _NyxStub = {
  scan: async () => [],
  fuzzyMatch: () => ({ matched: false, name: null, score: 0 })
};

const _TianshuStub = {
  _gkOrd: [],
  _indexByGid: new Map(),
  _indexByCRE: new Map(),
  _indexByTag: new Map(),
  _aliasReverseIndex: new Map(),
  _aliasGameIndex: new Map(),
  _aliasGameList: new Map(),
  ResetAliasIndex() {},
  ResetIndexes() {},
  BuildIndexes() {},
  async BuildAliasIndex() {},
  async NormalizeName(inputName) {
    return { mainName: inputName?.trim() || null, exists: false };
  },
  async UpdateStats() {},
  async ResolveGitNode() {
    return null;
  },
  async ScanSplashes() {
    return [];
  },
  ParseID() {
    return null;
  },
  async FsQuery() {
    return null;
  },
  GetStrategy() {
    return null;
  },
  async Dashboard() {
    return null;
  },
  async Search() {
    return { type: "empty", msg: "索引模块未加载" };
  }
};

let DocHub = null;
let ErrDoc = null;
let DockerMod = null;
let ProtocolMod = null;
let Sentinel = null;
let MasterMsg = null;
let NoticeMod = null;
let CreFaceMod = null;
let FetcherMBT = null;
let FetcherRules = [];
let FaultRulesMod = null;
let MBTMapTileAss = null;
let MBTCapsuleAss = null;
let PanelMod = null;
let PanelApiMod = null;
let SettingsMod = null;
let SettingsIntentMod = null;
let DepsMod = null;
let TakeoverMod = null;
let QuantumFluxMod = null;
let GitNoticeMod = null;
let IrisMod = null;
let TycheMod = null;
let WeatherMod = null;
let AphroditeMod = null;
let FilterMod = null;
let ShowcaseMod = null;
let HermesClientMod = null;
let CerberusStoreMod = null;
let CerberusOutboxMod = null;
let CerberusAdaptiveMod = null;
let CerberusSchedulerMod = null;
let IrisMounted = false;
let Nyx = _NyxStub;
let Tianshu = _TianshuStub;

const _DocHubStub = {
  async report() {},
  _diagnose() {
    return { summary: "", contextInfo: "", suggestions: "", stack: "" };
  },
  async _consultOracle() {
    return "云露分析服务暂时不可用。";
  },
  _extractErrSource() {
    return null;
  },
  _extractErrType() {
    return null;
  }
};
const _ErrDocStub = {
  async loadConfig() {},
  shouldReport() {
    return false;
  },
  diagnose() {
    return "UNKNOWN";
  },
  getSuggestions() {
    return [];
  },
  isSystemStressed() {
    return false;
  }
};
class MBTPagination {
  static #sizes = { MuB: 28, Vis: 28, FM: 28 };

  static #normalize(size) {
    const value = Number(size);
    if (!Number.isInteger(value) || value <= 0) throw new Error(`分页数量要给正整数，收到的是 ${size}`);
    return value;
  }

  static getPageSize(key) {
    if (this.#sizes[key] === undefined) throw new Error(`没有 ${key} 这个分页键，能用的有 ${Object.keys(this.#sizes).join("、")}`);
    return this.#sizes[key];
  }

  static setPageSize(key, size) {
    if (this.#sizes[key] === undefined) throw new Error(`没有 ${key} 这个分页键，能用的有 ${Object.keys(this.#sizes).join("、")}`);
    this.#sizes[key] = this.#normalize(size);
    return this.#sizes[key];
  }

  static getAll() {
    return { ...this.#sizes };
  }

  static setAll(config = {}) {
    Object.entries(config).forEach(([key, val]) => {
      if (this.#sizes[key] !== undefined) this.setPageSize(key, val);
    });
    return this.getAll();
  }
}

const _CreFaceStub = {
  ResolveFace: async () => null,
  FindZZZIcon: async () => null,
  ResolveWavesFace: () => null,
  ResolveCREFace: async () => null
};
const _MapTileStub = {
  render: async () => null
};
const _CapsuleStub = {
  group: (parts) => [parts]
};
const _PanelFallback = {
  detect: async () => false,
  sync: async () => ({ ok: false, ready: false, reason: "panel 未部署" }),
  rebuild: async () => new Map(),
  arbitrate: () => ({ hit: false, entries: null, mode: "D" }),
  snapshot: () => ({ ready: false, status: "missing", mode: DFC.PanelMode, roles: 0, entries: 0 }),
  selfCheck: async () => ["panel 未部署"],
  terminate: async () => {},
  register: () => [],
  registry: () => [],
  guardDeployMode: async () => ({ ok: false, switched: false, freeBytes: null, isDocker: false })
};
const _DepsFallback = {
  install: async () => ({ success: false, manager: null, skipped: false, reason: "deps 未部署", attempts: [] }),
  ensure: async () => ({ ok: false, skipped: false, manager: null, reason: "deps 未部署" }),
  Has_PkgJson: async () => false,
  hasPackageJson: async () => false,
  chain: ["pnpm", "npx", "cnpm", "npm", "ynpm"],
  markerFile: ".mbt-deps.json",
  lockOf: () => ({ file: null, name: null, hash: "no-lock" }),
  snapshot: () => ({ installed: false, manager: null, chain: [] }),
  terminate: async () => {}
};
const _FilterStub = {
  async init() {},
  Compute: () => new Set(),
  async ApplyBans() {},
  reset() {},
  isPurified: () => false,
  RevertFile: async () => false,
  secTagsCache: [],
  get userBanSet() {
    return new Set();
  },
  get activeBanSet() {
    return new Set();
  },
  userBanCount: 0,
  activeBanCount: 0,
  remoteBanCount: 0
};

const modPath = (category, file) =>
  Nomos.isDeployed
    ? path.join(MiaoPluginMBT.Paths.OpsPath, "modules", category, file)
    : path.join(Nomos.ResPoolDir, "modules", category, file);
const getFactory = (mod, name) => mod?.[name] ?? mod?.default?.[name];

const PanelPatch = {
  installed: false,
  provider: null,
  targets: ["readdirSync", "readdir"],
  promiseHolder: null,
  install(provider) {
    if (typeof provider !== "function") return false;
    this.provider = provider;
    if (this.installed && this.provider === provider && fs.readdirSync?.__MBTPatched) return true;
    this.installed = false;
    for (const name of this.targets) {
      const origin = fs[name];
      if (typeof origin !== "function" || origin.__MBTPatched) continue;
      const patched = this.wrap(name, origin);
      patched.__MBTPatched = true;
      patched.__MBTOrig = origin;
      fs[name] = patched;
    }
    const holder = fs.promises;
    if (holder && typeof holder.readdir === "function") {
      this.promiseHolder = holder;
      const origin = holder.readdir;
      if (!origin.__MBTPatched) {
        const patched = this.wrapPromise(origin);
        patched.__MBTPatched = true;
        patched.__MBTOrig = origin;
        holder.readdir = patched;
      }
    }
    this.installed = true;
    return true;
  },
  wrap(name, origin) {
    const self = this;
    if (name === "readdirSync") {
      return function (dir, options) {
        const decision = self.arbitrateSync(dir, options);
        return decision?.hit ? decision.entries : origin.apply(fs, arguments);
      };
    }
    return function (dir, options, callback) {
      const cb = typeof options === "function" ? options : callback;
      if (typeof cb !== "function") return origin.apply(fs, arguments);
      const decision = self.arbitrateSync(dir, typeof options === "function" ? {} : options);
      return decision?.hit ? process.nextTick(() => cb(null, decision.entries)) : origin.apply(fs, arguments);
    };
  },
  wrapPromise(origin) {
    const self = this;
    return function (dir, options) {
      const decision = self.arbitrateSync(dir, options);
      return decision?.hit ? Promise.resolve(decision.entries) : origin.apply(fs.promises, arguments);
    };
  },
  arbitrateSync(dir, options) {
    if (!this.provider) return null;
    try {
      const mod = this.provider();
      if (!mod?.arbitrate) return null;
      return mod.arbitrate(dir, options ?? {});
    } catch {
      return null;
    }
  },
  uninstall() {
    if (!this.installed) return false;
    for (const name of this.targets) {
      const current = fs[name];
      if (current?.__MBTPatched && current.__MBTOrig) fs[name] = current.__MBTOrig;
    }
    if (this.promiseHolder) {
      const current = this.promiseHolder.readdir;
      if (current?.__MBTPatched && current.__MBTOrig) this.promiseHolder.readdir = current.__MBTOrig;
      this.promiseHolder = null;
    }
    this.installed = false;
    this.provider = null;
    return true;
  }
};

class HotModule {
  static #entries = new Map();
  static #fallbacks = new Map();

  static register({ name, label, resolvePath, factory, fallback, workerData }) {
    this.#entries.set(name, {
      label: label || name, resolvePath, factory,
      workerData, instance: null, path: null,
      gen: 0, moiraiGen: 0, hestiaToken: null, hestiaOwner: null,
      pending: null, operation: null, epoch: 0
    });
    fallback && this.#fallbacks.set(name, fallback);
  }

  static registerAll(specs) {
    for (const s of specs) s?.name && this.register(s);
  }

  static async #resolve(spec) {
    if (!spec.resolvePath) return null;
    const cands = typeof spec.resolvePath === "function" ? spec.resolvePath() : spec.resolvePath;
    const list = Array.isArray(cands) ? cands : [cands];
    return (
      list.find((p) => {
        try {
          return fs.existsSync(p);
        } catch {}
      }) ?? null
    );
  }

  static #operate(spec, task) {
    const previous = spec.operation;
    const operation = (previous ? previous.catch(() => {}) : Promise.resolve()).then(task);
    spec.operation = operation;
    operation.finally(() => {
      if (spec.operation === operation) spec.operation = null;
    }).catch(() => {});
    return operation;
  }

  static async #disposeInstance(inst) {
    const cleaner = inst?.terminate ?? inst?.dispose ?? inst?.default?.terminate ?? inst?.default?.dispose;
    if (typeof cleaner === "function")
      try {
        await cleaner.call(inst?.default ?? inst);
      } catch {}
  }

  static async #cleanupInstance(spec, instance = spec.instance, token = spec.hestiaToken, owner = spec.hestiaOwner) {
    if (spec.hestiaToken === token && spec.hestiaOwner === owner) {
      spec.hestiaToken = null;
      spec.hestiaOwner = null;
    }
    if (token) {
      await Hestia.forceCleanup(token, owner);
      return;
    }
    await this.#disposeInstance(instance);
  }

  static #reset(spec, instance = spec.instance) {
    if (spec.instance !== instance) return false;
    spec.instance = null;
    spec.mtime = 0;
    spec.moiraiGen = 0;
    return true;
  }

  static #commit(spec, inst, modulePath, mtime, gen) {
    spec.instance = inst;
    spec.path = modulePath;
    spec.mtime = mtime;
    spec.gen++;
    spec.moiraiGen = gen;
  }

  static async load(name, ctx = {}) {
    const spec = this.#entries.get(name);
    if (!spec) throw new Error(`没有登记过名为 ${name} 的模块，先登记再加载`);
    if (spec.pending) return spec.pending;
    const epoch = spec.epoch;
    const pending = this.#operate(spec, async () => {
      const curGen = Moirai.currentGen;
      const modulePath = spec.resolvePath ? await this.#resolve(spec) : null;
      let mtime = 0;
      if (modulePath)
        try {
          mtime = fs.statSync(modulePath).mtimeMs;
        } catch {}

      if (spec.instance && spec.path === modulePath && spec.mtime === mtime && spec.moiraiGen === curGen) return spec.instance;

      const previous = spec.instance;
      await this.#cleanupInstance(spec, previous);
      if (epoch !== spec.epoch || curGen !== Moirai.currentGen || spec.instance !== previous) return null;

      if (spec.factory) {
        const inst = spec.factory({ ...ctx, modulePath });
        this.#commit(spec, inst, modulePath, mtime, curGen);
        const terminator = inst?.terminate ?? inst?.dispose;
        if (typeof terminator === "function") {
          const token = `HotModule_${name}_${curGen}_${Date.now().toString(36)}`;
          const owner = {};
          spec.hestiaToken = token;
          spec.hestiaOwner = owner;
          Hestia.register("HotModule", token, inst, terminator, owner);
        }
        return inst;
      }

      if (!modulePath) return null;
      const mod = await import(`${toFileUrl(modulePath)}?v=${curGen}_${Math.floor(mtime)}`);
      const inst = mod.default || mod;
      if (epoch !== spec.epoch || curGen !== Moirai.currentGen || spec.instance !== previous) {
        await this.#disposeInstance(inst);
        return null;
      }
      this.#commit(spec, inst, modulePath, mtime, curGen);
      const terminator = mod.default?.terminate ?? mod.default?.dispose;
      if (typeof terminator === "function") {
        const token = `HotModule_${name}_${curGen}_${Date.now().toString(36)}`;
        const owner = {};
        spec.hestiaToken = token;
        spec.hestiaOwner = owner;
        Hestia.register("HotModule", token, inst, terminator, owner);
      }
      return inst;
    });
    spec.pending = pending;
    try {
      return await pending;
    } finally {
      if (spec.pending === pending) spec.pending = null;
    }
  }

  static async reload(name) {
    const spec = this.#entries.get(name);
    if (!spec) return false;
    spec.epoch++;
    return this.#operate(spec, async () => {
      const instance = spec.instance;
      await this.#cleanupInstance(spec, instance);
      this.#reset(spec, instance);
      return true;
    });
  }

  static async reloadAll() {
    for (const [name] of this.#entries) await this.reload(name);
  }

  static snapshot() {
    const snap = {};
    for (const [name, spec] of this.#entries) {
      snap[name] = {
        loaded: !!spec.instance,
        path: spec.path,
        gen: spec.gen,
        moiraiGen: spec.moiraiGen,
        resourceReady: Boolean(spec.instance),
        entryActive: Boolean(spec.instance && spec.moiraiGen === Moirai.currentGen),
        restartRequired: Boolean(spec.instance && spec.moiraiGen !== Moirai.currentGen)
      };
    }
    return snap;
  }

  static assessMount(name, { entryActive = false, restartRequired = false } = {}) {
    const spec = this.#entries.get(name);
    const resourceReady = Boolean(spec?.instance);
    return {
      name,
      resourceReady,
      entryActive: Boolean(resourceReady && entryActive),
      restartRequired: Boolean(restartRequired)
    };
  }

  static async terminate(name) {
    const spec = this.#entries.get(name);
    if (!spec) return;
    spec.epoch++;
    return this.#operate(spec, async () => {
      if (!spec.instance && !spec.hestiaToken) return;
      const instance = spec.instance;
      await this.#cleanupInstance(spec, instance);
      this.#reset(spec, instance);
    });
  }
}

const Log_Bundle = () => ({ Hades, HadesEntry, getCore, getHades });

async function HermesClientModule() {
  if (HermesClientMod) return HermesClientMod;
  try {
    const fn = getFactory(await HotModule.load("hermes_client"), "HermesClient");
    HermesClientMod = fn
      ? fn({
          ...Log_Bundle(),
          Hestia,
          Proteus,
          Nomos,
          getPools: () => Hermes._getPools(),
          getCachedEnv: () => Hermes._getCachedEnv(),
          getSenseSnapshot: (env) => Hermes.getSenseSnapshot(env),
          getSystemProxy: () => Hermes.getSystemProxy()
        })
      : null;
  } catch (err) {
    HermesClientMod = null;
    Hades.E("网络请求通道加载失败:", err);
  }
  return HermesClientMod;
}

async function DocHubModule() {
  try {
    const mod = await HotModule.load("dochub");
    if (!mod) {
      DocHub = _DocHubStub;
      ErrDoc = _ErrDocStub;
      return;
    }
    const fn = getFactory(mod, "DocHub");
    const result = fn?.({ ...Log_Bundle(), Ananke, Nomos, MiaoPluginMBT, Morpheus, Pheme, Version, HotModule, PoseidonSpear, Hermes, Cerberus });
    if (result) {
      DocHub = result.DocHub;
      ErrDoc = result.ErrDoc;
    }
  } catch (err) {
    Hades.E("诊断报告服务加载失败:", err);
    DocHub = _DocHubStub;
    ErrDoc = _ErrDocStub;
  }
}

async function NyxModule() {
  try {
    const fn = getFactory(await HotModule.load("nyx"), "Nyx");
    if (fn) Nyx = fn({ ...Log_Bundle() });
  } catch (err) {
    Hades.E("端口探测加载失败:", err);
  }
}

async function TianshuModule() {
  try {
    const fn = getFactory(await HotModule.load("tianshu"), "Tianshu");
    if (fn) {
      Tianshu = fn({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, DFC, Valid_Tags, toPosix, toFileUrl, HotModule });
      if (MiaoPluginMBT._MetaCache?.length) Tianshu.BuildIndexes(MiaoPluginMBT._MetaCache);
      if (MiaoPluginMBT._AliasData) Tianshu.BuildAliasIndex(MiaoPluginMBT._AliasData).catch(() => {});
    }
  } catch (err) {
    Hades.E("图库索引搜索加载失败:", err);
  }
}

async function DockerModule() {
  try {
    const fn = getFactory(await HotModule.load("docker"), "Docker");
    if (fn) {
      DockerMod = fn({ ...Log_Bundle() });
      DockerMod.applyRuntimeTunings?.();
    }
  } catch (err) {
    Hades.E("Docker 环境检测加载失败:", err);
  }
}

async function ProtocolModule() {
  try {
    const fn = getFactory(await HotModule.load("protocol"), "Protocol");
    if (fn) ProtocolMod = fn({ ...Log_Bundle(), DockerMod });
  } catch (err) {
    Hades.E("协议适配加载失败:", err);
  }
}

async function MasterMsgModule() {
  try {
    const fn = getFactory(await HotModule.load("mastermsg"), "MasterMsg");
    if (fn) MasterMsg = fn({ ...Log_Bundle(), common, yaml, getYzPath: () => MiaoPluginMBT.Paths.YzPath });
  } catch (err) {
    Hades.E("主人通知推送加载失败:", err);
  }
}

async function NoticeModule() {
  if (NoticeMod || !Nomos.isDeployed) return NoticeMod;
  return ModuleFlight("notice", async () => {
    if (NoticeMod || !Nomos.isDeployed) return NoticeMod;
    try {
      const fn = getFactory(await HotModule.load("notice"), "Notice");
      if (fn) NoticeMod = fn({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, common, Hestia, Moirai, oshirase: (msg, options) => MasterMsg?.oshirase?.(msg, null, 0, options) });
    } catch (err) {
      Hades.E("群公告推送加载失败:", err);
    }
    return NoticeMod;
  });
}

async function CreFaceModule() {
  try {
    const fn = getFactory(await HotModule.load("creface"), "CreFace");
    CreFaceMod = fn ? fn({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, toFileUrl }) : _CreFaceStub;
  } catch (err) {
    Hades.E("角色头像加载失败:", err);
    CreFaceMod = _CreFaceStub;
  }
}

async function MapTileModule() {
  try {
    const fn = getFactory(await HotModule.load("maptile"), "MapTile");
    MBTMapTileAss = fn ? fn({ ...Log_Bundle(), Tianshu, Cerberus, MBTSignalTrap, Morpheus, Nomos, MiaoPluginMBT, Ananke }) : _MapTileStub;
  } catch (err) {
    Hades.E("图库游戏地图加载失败:", err);
    MBTMapTileAss = _MapTileStub;
  }
}

async function CapsuleModule() {
  try {
    const fn = getFactory(await HotModule.load("capsule"), "Capsule");
    MBTCapsuleAss = fn ? fn({ ...Log_Bundle() }) : _CapsuleStub;
  } catch (err) {
    Hades.E("图片胶囊标签加载失败:", err);
    MBTCapsuleAss = _CapsuleStub;
  }
}

const Module_Flights = new Map();

async function ModuleFlight(name, task) {
  const existing = Module_Flights.get(name);
  if (existing) return existing;
  const pending = (async () => task())();
  Module_Flights.set(name, pending);
  try {
    return await pending;
  } finally {
    if (Module_Flights.get(name) === pending) Module_Flights.delete(name);
  }
}

async function ModuleDispose(candidate) {
  const cleaner = candidate?.terminate ?? candidate?.dispose;
  if (typeof cleaner !== "function") return;
  try {
    await cleaner.call(candidate);
  } catch {}
}

async function PanelModule() {
  return ModuleFlight("panel", async () => {
    const gen = Moirai.currentGen;
    try {
      const fn = getFactory(await HotModule.load("panel"), "Panel");
      const candidate = fn
        ? fn({
            MiaoPluginMBT,
            Nomos,
            Ananke,
            MBTCF: FilterMod ?? _FilterStub,
            DFC,
            Moirai,
            Hestia,
            Themis,
            Tianshu,
            Cerberus,
            HotModule,
            ...Log_Bundle(),
            toPosix,
            toFileUrl,
            Pheme,
            DockerMod,
            DocHub
          })
        : _PanelFallback;
      if (gen !== Moirai.currentGen) {
        await ModuleDispose(candidate);
        return PanelMod;
      }
      PanelMod = candidate;
    } catch (err) {
      Hades.E("图库图片供给加载失败:", err);
      if (gen === Moirai.currentGen) PanelMod = _PanelFallback;
    }
    return PanelMod;
  });
}

async function PanelApiModule() {
  return ModuleFlight("panelapi", async () => {
    if (PanelApiMod) return PanelApiMod;
    const gen = Moirai.currentGen;
    let candidate = null;
    try {
      const fn = getFactory(await HotModule.load("panelapi"), "PanelApi");
      if (!fn) return null;
      candidate = fn({
        MiaoPluginMBT,
        Nomos,
        Ananke,
        DFC,
        Moirai,
        Hestia,
        ...Log_Bundle(),
        PanelSource: () => PanelMod,
        DockerMod,
        DocHub
      });
      await candidate?.start?.();
      if (gen !== Moirai.currentGen) {
        await ModuleDispose(candidate);
        return PanelApiMod;
      }
      PanelApiMod = candidate;
    } catch (err) {
      Hades.E("面板图 API 加载失败:", err);
      await ModuleDispose(candidate);
      if (gen === Moirai.currentGen && PanelApiMod === candidate) PanelApiMod = null;
    }
    return PanelApiMod;
  });
}

async function stopPanelApi() {
  const pending = Module_Flights.get("panelapi");
  if (pending) await pending.catch(() => {});
  const target = PanelApiMod;
  PanelApiMod = null;
  await target?.dispose?.();
}

async function FetcherModule() {
  if (FetcherMBT) return FetcherMBT;
  try {
    const factory = getFactory(await HotModule.load("queues"), "Fetcher");
    const result = factory?.({
      MiaoPluginMBT, Ananke, Metis, Morpheus, DocHub, MBTPipeControl,
      DFC, YzPath, Pheme, HadesEntry, getCore, getHades, MBTProcPool,
      Cerberus, common, Hermes
    });
    if (!result?.PluginClass) return null;
    FetcherMBT = result.PluginClass;
    FetcherRules = result.rules || [];
    await Mount_Plugin(FetcherMBT, { replace: true });
    return FetcherMBT;
  } catch (err) {
    FetcherMBT = null;
    FetcherRules = [];
    getHades().E("通用下载器装配失败:", err);
    return null;
  }
}

async function CowStoreModule(logger = Hades) {
  const existing = Moirai.slot(Store_Slot);
  if (existing && existing.Backend !== "none") return existing;
  return ModuleFlight("cowstore", async () => {
    const current = Moirai.slot(Store_Slot);
    if (current && current.Backend !== "none") return current;
    const mod = await HotModule.load("cowstore");
    const fn = getFactory(mod, "CowStore");
    if (!fn) return null;
    const cfg = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
    const comResPath = MiaoPluginMBT?.Paths?.ComResPath ?? path.join(MiaoPluginMBT.Paths.YzPath, "resources", "CowCoos", "CowCoo");
    const storeDir = String(cfg.CowStore_Dir || comResPath);
    const store = fn({
      dir: storeDir,
      enabled: cfg.CowStore_Enabled !== false,
      walLimitMB: Number(cfg.CowStore_Wal_Limit_MB) || 32,
      pruneHour: cfg.CowStore_Prune_Hour ?? 9,
      Hestia,
      Metis,
      Hades: getHades(logger),
      DocHub
    });
    await store.Open();
    Moirai.setSlot(Store_Slot, store);
    return store;
  });
}

async function CerberusModule(logger = Hades) {
  if (CerberusSchedulerMod || !Nomos.isDeployed) return CerberusSchedulerMod;
  return ModuleFlight("cerberus_scheduler", async () => {
    if (CerberusSchedulerMod || !Nomos.isDeployed) return CerberusSchedulerMod;
    try {
      const cfg = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
      const sharedStore = await CowStoreModule(logger).catch(() => null);
      const storeFn = getFactory(await HotModule.load("cerberus_store"), "CerberusStore");
      const outboxFn = getFactory(await HotModule.load("cerberus_outbox"), "CerberusOutbox");
      const adaptiveFn = getFactory(await HotModule.load("cerberus_adaptive"), "CerberusAdaptive");
      const schedFn = getFactory(await HotModule.load("cerberus_scheduler"), "CerberusScheduler");
      const logFacade = getHades(logger);
      if (storeFn && sharedStore) {
        CerberusStoreMod = storeFn({ Store: sharedStore, Hades: logFacade });
        try {
          CerberusStoreMod.Prune_History?.(cfg.Cerberus_Store_Prune_Days ?? DFC.Cerberus_Store_Prune_Days);
        } catch (error) {
          logFacade.W(`调度历史清理失败: ${error?.message ?? error}`);
        }
      }
      if (outboxFn && CerberusStoreMod) {
        CerberusOutboxMod = outboxFn({ CerberusStore: CerberusStoreMod, Store: sharedStore, Hades: logFacade });
        CerberusOutboxMod.Recover_On_Boot?.({
          maxAgeMs: Number(cfg.Cerberus_Outbox_Max_Age_Ms) || 3600000
        });
      }
      if (adaptiveFn) {
        CerberusAdaptiveMod = adaptiveFn({
          diskPath: MiaoPluginMBT?.Paths?.OpsPath || process.cwd(),
          diskFloorBytes: (Number(cfg.Cerberus_Disk_Floor_MB) || 512) * 1024 * 1024,
          tickMs: Number(cfg.Cerberus_Adaptive_Tick_Ms) || 5000,
          maxCap: Number(cfg.Cerberus_Max_Global) || 16
        });
        if (cfg.Cerberus_Adaptive_Enabled !== false) CerberusAdaptiveMod.Start?.();
      }
      if (schedFn) {
        CerberusSchedulerMod = schedFn({
          CerberusStore: CerberusStoreMod,
          CerberusAdaptive: CerberusAdaptiveMod,
          globalCap: Number(cfg.Cerberus_Max_Global) || 16,
          generationFn: () => Moirai.currentGen,
          Hades: logFacade
        });
        CerberusSchedulerMod.Reconcile?.({ generation: Moirai.currentGen });
      }
    } catch (err) {
      Hades.E("定时任务调度加载失败:", err);
      CerberusSchedulerMod = null;
    }
    return CerberusSchedulerMod;
  });
}

async function GitNoticeModule() {
  if (GitNoticeMod || !Nomos.isDeployed) return GitNoticeMod;
  try {
    const fn = getFactory(await HotModule.load("gitnotice"), "GitNotice");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    GitNoticeMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      DFC,
      Morpheus,
      MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      Hestia,
      Moirai,
      DocHub,
      ErrDoc,
      HotModule,
      PoseidonSpear,
      Proteus,
      Cerberus,
      CowStore: sharedStore
    });
    await Mount_Plugin(GitNoticeMod?.PluginClass);
    await GitNoticeMod?.start?.();
  } catch (err) {
    Hades.E("仓库订阅推送加载失败:", err);
    GitNoticeMod = null;
  }
  return GitNoticeMod;
}

async function QuantumFluxModule() {
  if (QuantumFluxMod || !Nomos.isDeployed) return QuantumFluxMod;
  try {
    const fn = getFactory(await HotModule.load("quantum_flux"), "QuantumFlux");
    QuantumFluxMod = typeof fn === "function" ? fn() : null;
  } catch (error) {
    QuantumFluxMod = null;
    Hades.W(`自动任务模块加载失败: ${error?.message ?? error}`);
  }
  return QuantumFluxMod;
}

async function TycheModule() {
  if (TycheMod || !Nomos.isDeployed) return TycheMod;
  const enabled = MiaoPluginMBT?.MBTConfig?.Stock_Enabled ?? DFC?.Stock_Enabled ?? true;
  if (enabled === false) return null;
  try {
    const fn = getFactory(await HotModule.load("tyche"), "Tyche");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    TycheMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      DFC,
      Morpheus,
      MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      Hestia,
      Moirai,
      Cerberus,
      QuantumFlux: QuantumFluxMod,
      DocHub,
      ErrDoc,
      HotModule,
      CowStore: sharedStore
    });
    await Mount_Plugin(TycheMod?.PluginClass);
    await TycheMod?.start?.();
  } catch (err) {
    Hades.E("股票大盘加载失败:", err);
    TycheMod = null;
  }
  return TycheMod;
}

async function WeatherModule() {
  if (WeatherMod || !Nomos.isDeployed) return WeatherMod;
  const enabled = MiaoPluginMBT?.MBTConfig?.Weather_Enabled ?? DFC?.Weather_Enabled ?? true;
  if (enabled === false) return null;
  try {
    const fn = getFactory(await HotModule.load("auster"), "Auster");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    WeatherMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      DFC,
      Morpheus,
      MasterMsg,
      Pheme,
      common,
      Metis,
      Hestia,
      Moirai,
      Cerberus,
      DocHub,
      ErrDoc,
      HotModule,
      CowStore: sharedStore
    });
    await Mount_Plugin(WeatherMod?.PluginClass);
    await WeatherMod?.start?.();
  } catch (err) {
    Hades.E("天气查询加载失败:", err);
    WeatherMod = null;
  }
  return WeatherMod;
}

async function AphroditeModule() {
  if (AphroditeMod || !Nomos.isDeployed) return AphroditeMod;
  if (!isCapabilityOn("Aphrodite")) return null;
  try {
    const fn = getFactory(await HotModule.load("aphrodite"), "Aphrodite");
    if (!fn) return null;
    AphroditeMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      DFC,
      Morpheus,
      MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      Hestia,
      Moirai,
      Cerberus,
      DocHub,
      ErrDoc
    });
    await Mount_Plugin(AphroditeMod?.PluginClass);
    await AphroditeMod?.start?.();
  } catch (err) {
    Hades.E("图站鉴赏加载失败:", err);
    AphroditeMod = null;
  }
  return AphroditeMod;
}

async function IrisModule() {
  if (IrisMod) return IrisMod;
  try {
    const fn = getFactory(await HotModule.load("iris"), "Iris");
    if (!fn) return null;
    IrisMod = fn({
      MiaoPluginMBT,
      DFC,
      Pheme,
      Ananke,
      Cerberus,
      ...Log_Bundle(),
      Hermes,
      UA_Pool: (platform) => Nomos.CleanDataPool("UA_Pool", Hades, { randomUA: true, platform })
    });
    if (!IrisMounted && IrisMod?.PluginClass) {
      IrisMounted = (await Mount_Plugin(IrisMod.PluginClass)) === true;
    }
  } catch (err) {
    Hades.E("短视频解析加载失败:", err);
    IrisMod = null;
  }
  return IrisMod;
}

async function DepsModule() {
  if (DepsMod) return DepsMod;
  try {
    const fn = getFactory(await HotModule.load("deps"), "EnsureDeps");
    DepsMod = fn
      ? fn({
          MBTPipeControl,
          Ananke,
          Cerberus,
          ...Log_Bundle()
        })
      : _DepsFallback;
  } catch (err) {
    Hades.E("系统依赖安装加载失败:", err);
    DepsMod = _DepsFallback;
  }
  return DepsMod;
}

const Extension_Names = new Set();

const Extension_Root = () => (Nomos.isDeployed ? path.join(MiaoPluginMBT.Paths.OpsPath, "modules") : path.join(Nomos.ResPoolDir, "modules"));

const Unmount_Plugin = async (loader, cls) => {
  const entries = loader.priority.filter((entry) => entry.class === cls);
  if (!entries.length) return;
  const names = new Set(entries.map((entry) => entry.name));
  const keys = new Set(entries.map((entry) => entry.key));
  for (const entry of entries) {
    const cleanup = entry.plugin?.terminate ?? entry.plugin?.dispose ?? entry.class?.terminate ?? entry.class?.dispose;
    if (typeof cleanup === "function") {
      try {
        await cleanup.call(entry.plugin?.terminate || entry.plugin?.dispose ? entry.plugin : entry.class);
      } catch {}
    }
  }
  loader.priority = loader.priority.filter((entry) => entry.class !== cls);
  const removed = new Set();
  for (const [key, tasks] of loader.taskMap ?? []) {
    if (!keys.has(key)) continue;
    for (const task of tasks ?? []) {
      if (!names.has(task.name)) continue;
      task.job?.cancel?.();
      tasks.delete(task);
      removed.add(task);
    }
    if (!tasks?.size) loader.taskMap.delete(key);
  }
  if (Array.isArray(loader.task)) loader.task = loader.task.filter((task) => !removed.has(task) && !(keys.has(task.key) && names.has(task.name)));
};

const Mount_Plugin = async (cls, { createTask = false, replace = false } = {}) => {
  if (!cls) return false;
  const loader = (await import("../../lib/plugins/loader.js")).default;
  if (replace) {
    const stale = new Set(loader.priority.filter((entry) => entry.class !== cls && entry.class?.name === cls.name).map((entry) => entry.class));
    for (const previous of stale) await Unmount_Plugin(loader, previous);
  }
  if (!loader.priority.some((entry) => entry.class === cls)) {
    await loader.loadPlugin({ name: "example/咕咕牛图库管理器.js" }, cls);
    const mounted = loader.priority.pop();
    if (mounted) {
      for (let i = loader.priority.length - 1; i >= 0; i--) {
        if (loader.priority[i].name === mounted.name) loader.priority.splice(i, 1);
      }
      loader.priority.push(mounted);
    }
    loader.priority.sort((a, b) => a.priority - b.priority);
    if (createTask) loader.createTask();
  }
  return true;
};

const Extension_Mount = (cls) => Mount_Plugin(cls, { createTask: true, replace: true });

async function ExtensionModule(Hades) {
  const root = Extension_Root();
  const entries = await fsPromises.readdir(root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const extensionPath = path.join(root, entry.name, "Extension.js");
    const stat = await fsPromises.stat(extensionPath).catch(() => null);
    if (!stat?.isFile()) continue;
    const name = `ext:${entry.name}`;
    if (!Extension_Names.has(name)) {
      HotModule.register({ name, label: entry.name, resolvePath: () => extensionPath });
      Extension_Names.add(name);
    }
    const inst = await HotModule.load(name, {}).catch(() => null);
    if (!inst || typeof inst.Mount !== "function") continue;
    try {
      await inst.Mount({
        MiaoPluginMBT, Ananke, Metis, Tianshu, Morpheus, DocHub, MBTPipeControl,
        DFC, YzPath, Pheme, ...Log_Bundle(), MBTProcPool, Cerberus, QuantumFlux: QuantumFluxMod, common,
        Proteus, Hermes, PoseidonSpear, RuntimeCtx, HotModule, Nomos, Moirai,
        mountPlugin: Extension_Mount, extensionPath
      });
    } catch (err) {
      Hades?.E?.(`扩展挂载失败: ${name}`, err);
    }
  }
  return true;
}

async function reloadExtensions() {
  for (const name of Extension_Names) {
    const ok = await HotModule.reload(name).catch(() => false);
    if (!ok) Hades?.W?.(`扩展重载失败: ${name}`);
  }
  return Extension_Names.size > 0;
}

async function SentinelModule() {
  try {
    const fn = getFactory(await HotModule.load("sentinel"), "Sentinel");
    if (fn) Sentinel = fn({
      HotModule, DocHub, ErrDoc, Ananke, Nomos, ...Log_Bundle(),
      MiaoPluginMBT, Pheme, Cerberus
    });
  } catch (err) {
    Hades.E("自检巡检服务加载失败:", err);
  }
}

async function FaultRulesModule() {
  try {
    FaultRulesMod = await HotModule.load("fault_rules");
  } catch {
    FaultRulesMod = null;
  }
}

async function TakeoverModule() {
  try {
    const fn = getFactory(await HotModule.load("takeover"), "Takeover");
    if (fn) TakeoverMod = fn({ ...Log_Bundle(), MiaoPluginMBT, DFC, MBTPipeControl, PoseidonSpear, YzPath, DocHub, Cerberus });
  } catch (err) {
    TakeoverMod = null;
    Hades.E("更新接管加载失败:", err);
  }
}

async function SettingsModule() {
  try {
    const fn = getFactory(await HotModule.load("settings"), "Settings");
    SettingsMod = fn
      ? fn({
          MiaoPluginMBT,
          DFC,
          PFL,
          Nomos,
          Ananke,
          Pheme,
          Morpheus,
          ...Log_Bundle(),
          getCreTargets,
          getPanel: () => PanelMod,
          loadPanel: () => PanelModule(),
          getPanelApi: () => PanelApiMod,
          loadPanelApi: () => PanelApiModule(),
          getTakeover: () => TakeoverMod,
          getDocHub: () => DocHub
        })
      : null;
  } catch (err) {
    SettingsMod = null;
    Hades.E("设置面板加载失败:", err);
  }
  return SettingsMod;
}

async function SettingsIntentModule() {
  if (SettingsIntentMod) return SettingsIntentMod;
  try {
    const fn = getFactory(await HotModule.load("settings_intent"), "SettingsIntent");
    SettingsIntentMod = fn
      ? fn({ SettingsSource: () => SettingsMod, Ananke, HotModule, Hermes, Cerberus, ...Log_Bundle() })
      : null;
  } catch {
    SettingsIntentMod = null;
  }
  return SettingsIntentMod;
}

async function FilterModule() {
  if (FilterMod) return FilterMod;
  try {
    const fn = getFactory(await HotModule.load("filter"), "Filter");
    FilterMod = fn
      ? fn({
          MiaoPluginMBT,
          Nomos,
          Ananke,
          Pheme,
          Morpheus,
          DFC,
          MBTPagination,
          Version,
          MetisError,
          common,
          toPosix,
          toFileUrl,
          ...Log_Bundle(),
          getDocHub: () => DocHub,
          getTianshu: () => Tianshu
        })
      : null;
  } catch (err) {
    FilterMod = null;
    Hades.E("封禁管理加载失败:", err);
  }
  return FilterMod;
}

async function ShowcaseModule() {
  if (ShowcaseMod) return ShowcaseMod;
  try {
    const fn = getFactory(await HotModule.load("showcase"), "Showcase");
    ShowcaseMod = fn
      ? fn({
          MiaoPluginMBT,
          Nomos,
          Ananke,
          Pheme,
          Morpheus,
          Cerberus,
          MBTAdapterEnv,
          MBTPagination,
          DFC,
          PFL,
          Valid_Tags,
          Commit_Prefix_Map,
          Commit_Game_Prefixes,
          Img_Re,
          Repo1,
          Repo2,
          Repo3,
          Repo4,
          common,
          getCreTargets,
          toPosix,
          toFileUrl,
          toBase64Url,
          ...Log_Bundle(),
          loadHarma: () => HotModule.load("harma", { dirNames: Nomos.DirNames }),
          getDocHub: () => DocHub,
          getTianshu: () => Tianshu,
          getPanel: () => PanelMod,
          getCreFace: () => CreFaceMod,
          getMapTile: () => MBTMapTileAss,
          getFilter: () => FilterMod,
          getCapsule: () => MBTCapsuleAss
        })
      : null;
  } catch (err) {
    ShowcaseMod = null;
    Hades.E("状态看板加载失败:", err);
  }
  return ShowcaseMod;
}

async function reloadModules() {
  const prep = await MiaoPluginMBT.prepareSafePoint(true, Hades);
  if (!prep.ok) {
    return {
      ok: false,
      resourceReady: false,
      entryActive: true,
      restartRequired: true,
      failed: prep.failed,
      receipts: prep.receipts
    };
  }
  const activeQuantumFlux = QuantumFluxMod;
  QuantumFluxMod = null;
  await activeQuantumFlux?.Terminate?.();
  await HotModule.reload("quantum_flux");
  await QuantumFluxModule();
  await HotModule.reload("cowstore");
  await HotModule.reload("cerberus_store");
  await HotModule.reload("cerberus_outbox");
  await HotModule.reload("cerberus_adaptive");
  await HotModule.reload("cerberus_scheduler");
  await HotModule.reload("hermes_client");
  await HotModule.reload("nyx");
  await HotModule.reload("tianshu");
  await HotModule.reload("fault_rules");
  await FaultRulesModule();
  await HotModule.reload("docker");
  await HotModule.reload("protocol");
  await HotModule.reload("agents");
  await HotModule.reload("dochub");
  const Old_Notice = NoticeMod;
  NoticeMod = null;
  await Old_Notice?.dispose?.().catch?.(() => {});
  await HotModule.reload("mastermsg");
  await HotModule.reload("notice");
  await HotModule.reload("creface");
  await HotModule.reload("maptile");
  await HotModule.reload("capsule");
  await HotModule.reload("filter");
  await HotModule.reload("panel");
  await HotModule.reload("panelapi");
  await HotModule.reload("settings");
  await HotModule.reload("settings_intent");
  await HotModule.reload("showcase");
  await HotModule.reload("deps");
  await reloadExtensions();
  await HotModule.reload("queues");
  FetcherMBT = null;
  FetcherRules = [];
  await FetcherModule();
  await HotModule.reload("sentinel");
  await HotModule.reload("harma");
  await HotModule.reload("takeover");
  await HotModule.reload("gitnotice");
  await HotModule.reload("tyche");
  await HotModule.reload("auster");
  await HotModule.reload("aphrodite");
  await HotModule.reload("iris");
  PanelMod = null;
  MasterMsg = null;
  FilterMod = null;
  ShowcaseMod = null;
  HermesClientMod = null;
  CerberusSchedulerMod = null;
  CerberusAdaptiveMod = null;
  CerberusOutboxMod = null;
  CerberusStoreMod = null;
  await CowStoreModule().catch(() => null);
  await CerberusModule().catch(() => null);
  await HermesClientModule();
  await MasterMsgModule();
  await NoticeModule();
  await CapsuleModule();
  await FilterModule();
  await PanelModule();
  await MiaoPluginMBT._syncPanelSource(Hades);
  await stopPanelApi();
  await PanelApiModule();
  await SettingsModule();
  SettingsIntentMod = null;
  await ShowcaseModule();
  TakeoverMod = null;
  await TakeoverModule();
  const Old_GitNotice = GitNoticeMod;
  GitNoticeMod = null;
  await Old_GitNotice?.terminate?.().catch?.(() => {});
  await GitNoticeModule();
  GitNoticeMod?.syncGen?.(Moirai.currentGen);
  const Old_Tyche = TycheMod;
  TycheMod = null;
  await Old_Tyche?.terminate?.().catch?.(() => {});
  await TycheModule();
  TycheMod?.syncGen?.(Moirai.currentGen);
  const Old_Weather = WeatherMod;
  WeatherMod = null;
  await Old_Weather?.terminate?.().catch?.(() => {});
  await WeatherModule();
  WeatherMod?.syncGen?.(Moirai.currentGen);
  const Old_Aphrodite = AphroditeMod;
  AphroditeMod = null;
  await Old_Aphrodite?.terminate?.().catch?.(() => {});
  await AphroditeModule();
  AphroditeMod?.syncGen?.(Moirai.currentGen);
  await IrisMod?.dispose?.().catch?.(() => {});
  IrisMod = null;
  await IrisModule();
  await ExtensionModule(Hades);
  const mounts = [
    HotModule.assessMount("gitnotice", { entryActive: Boolean(GitNoticeMod) }),
    HotModule.assessMount("tyche", { entryActive: Boolean(TycheMod) }),
    HotModule.assessMount("auster", { entryActive: Boolean(WeatherMod) }),
    HotModule.assessMount("aphrodite", { entryActive: Boolean(AphroditeMod) }),
    HotModule.assessMount("iris", { entryActive: Boolean(IrisMod) }),
    HotModule.assessMount("queues", { entryActive: Boolean(FetcherMBT), restartRequired: Boolean(FetcherMBT && !FetcherMounted) })
  ];
  return {
    ok: true,
    resourceReady: mounts.every((m) => m.resourceReady),
    entryActive: mounts.some((m) => m.entryActive),
    restartRequired: mounts.some((m) => m.restartRequired),
    modules: mounts,
    receipts: prep.receipts
  };
}

async function Post_Deploy_Mount(Hades) {
  try {
    await CowStoreModule(Hades).catch(() => null);
    await CerberusModule(Hades).catch(() => null);
    await QuantumFluxModule();
    await FaultRulesModule();
    await HermesClientModule();
    await FilterModule();
    await ShowcaseModule();
    await ExtensionModule(Hades);
    await FetcherModule();
    await GitNoticeModule();
    await TycheModule();
    await WeatherModule();
    await AphroditeModule();
    await NoticeModule();
    return {
      ok: true,
      resourceReady: true,
      entryActive: Boolean(GitNoticeMod || TycheMod || WeatherMod || AphroditeMod || NoticeMod),
      restartRequired: false
    };
  } catch (err) {
    Hades?.E?.("动态注册模块失败:", err);
    return { ok: false, resourceReady: false, entryActive: false, restartRequired: true, error: String(err?.message ?? err) };
  }
}

async function initModules() {
  return ModuleFlight("init", async () => {
    const gen = Moirai.currentGen;
    const steps = [
      () => CowStoreModule(Hades),
      () => CerberusModule(Hades),
      QuantumFluxModule,
      HermesClientModule,
      NyxModule,
      TianshuModule,
      FaultRulesModule,
      DockerModule,
      ProtocolModule,
      DocHubModule,
      MasterMsgModule,
      CreFaceModule,
      MapTileModule,
      CapsuleModule,
      FilterModule,
      PanelModule,
      PanelApiModule,
      SettingsModule,
      ShowcaseModule,
      DepsModule
    ];
    steps.push(IrisModule);
    steps.push(async () => {
      await ExtensionModule(Hades);
    });
    steps.push(FetcherModule, SentinelModule, TakeoverModule, GitNoticeModule, TycheModule, WeatherModule, AphroditeModule);
    for (const step of steps) {
      await step();
      if (gen !== Moirai.currentGen) return false;
    }
    return true;
  });
}

const _wFallback = {
  async SYNC_BATCH(payload) {
    let success = 0,
      fail = 0;
    const limit = 100;
    const executing = [];
    for (const { src, dest } of payload) {
      const p = Promise.resolve().then(async () => {
        const [srcStat, destStat] = await Promise.all([Ananke.stat(src), Ananke.stat(dest)]);
        if (srcStat?.isFile() && destStat?.isFile() && srcStat.size === destStat.size) {
          success++;
          return;
        }
        if (await Ananke.syncCoreFile(src, dest)) success++;
        else fail++;
      });
      executing.push(p);
      if (executing.length >= limit) await Promise.race(executing);
    }
    await Promise.allSettled(executing);
    return { success, fail };
  },
  async SCAN_STATS(payload) {
    const results = {};
    const dirNames = payload?._dirNames || [];
    for (const repo of payload?.repos || payload || []) {
      const targetDirs = dirNames.length > 0 ? dirNames : ["gs-character", "sr-character", "zzz-character", "waves-character"];
      const result = { summary: { size: 0, gitSize: 0, filesSize: 0 }, games: {} };
      const gamePromises = targetDirs.map(async (dirName) => {
        const gamePath = path.join(repo.path, dirName);
        const entries = await Ananke.readDir(gamePath);
        const validEntries = entries.filter((e) => e.isDirectory() && !e.name.startsWith("."));
        const charPromises = validEntries.map(async (entry) => {
          const charDir = path.join(gamePath, entry.name);
          const files = await Ananke.readDir(charDir);
          const imgFiles = files.filter((f) => f.isFile() && /\.(webp|png|jpg|jpeg|bmp)$/i.test(f.name));
          const stats = await Ananke.parallel(imgFiles, async (f) => {
            try { return (await fsPromises.stat(path.join(charDir, f.name))).size; } catch { return 0; }
          }, 32);
          const size = stats.reduce((a, s) => a + s, 0);
          return { images: imgFiles.length, size };
        });
        const charStats = await Promise.all(charPromises);
        const gameStats = { roles: validEntries.length, images: 0, size: 0 };
        for (const cs of charStats) {
          gameStats.images += cs.images;
          gameStats.size += cs.size;
        }
        return { dirName, stats: gameStats };
      });
      const gameResults = await Promise.all(gamePromises);
      for (const { dirName, stats } of gameResults) {
        result.games[dirName] = stats;
        result.summary.filesSize += stats.size;
      }
      result.summary.size = result.summary.filesSize;
      results[repo.name] = result;
    }
    return results;
  },
  async MEASURE_DIR(payload) {
    const targets = Array.isArray(payload) ? payload : Array.isArray(payload?.targets) ? payload.targets : [];
    const results = {};
    await Promise.all(targets.map(async ({ key, dir }) => {
      results[key] = { size: await Ananke.measure(dir), files: 0, dirs: 0 };
    }));
    return results;
  },
  async HASH_BATCH(payload) {
    const files = Array.isArray(payload) ? payload : Array.isArray(payload?.files) ? payload.files : [];
    const hashes = {};
    await Promise.all(files.map(async (file) => {
      const digest = await Ananke.fileMD5(file).catch(() => "");
      if (digest) hashes[file] = digest;
    }));
    return { hashes };
  }
};

const _wFactory = (ctx = {}) => {
  let _w = null;
  let _idleTimer = null;
  let _pending = 0;
  let _chain = Promise.resolve();
  let _workerGen = 0;
  let _instanceId = null;
  let _terminating = null;
  let _disposed = false;
  let _lastSettlement = null;

  const _wPath = ctx.modulePath || path.join(MiaoPluginMBT.Paths.OpsPath, "modules", "infra", "Harma.js");
  const dirNames = ctx.dirNames ?? Nomos.DirNames ?? [];

  const _cfgNum = key => {
    const raw = MiaoPluginMBT?.MBTConfig?.[key] ?? DFC[key];
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : DFC[key];
  };
  const _idleMs = () => _cfgNum("Harma_IdleMs");
  const _concurrency = () => _cfgNum("Harma_Concurrency");
  const _timeoutOf = (type) => (type === "SCAN_STATS" ? _cfgNum("Harma_ScanTimeout") : type === "MEASURE_DIR" ? _cfgNum("Harma_MeasureTimeout") : _cfgNum("Harma_SyncTimeout"));

  const _clearIdle = () => { _idleTimer && clearTimeout(_idleTimer); _idleTimer = null; };

  const _kill = async () => {
    _clearIdle();
    if (_terminating) return _terminating;
    const w = _w;
    const id = _instanceId;
    _w = null;
    if (!w) {
      _lastSettlement = Build_Settlement_Receipt({
        resource: "harma",
        instanceId: id,
        stopped: true,
        exited: "notApplicable",
        registryCleared: true
      });
      return _lastSettlement;
    }
    const p = (async () => {
      let exited = false;
      const failed = [];
      try {
        await Promise.resolve(w.terminate());
        exited = true;
      } catch (err) {
        failed.push(String(err?.message ?? err));
      }
      _lastSettlement = {
        ...Build_Settlement_Receipt({
          resource: "harma",
          instanceId: id,
          stopped: failed.length === 0,
          exited,
          registryCleared: _w === null,
          failed
        }),
        externalResourceRisk: true
      };
      return _lastSettlement;
    })().finally(() => {
      if (_terminating === p) _terminating = null;
    });
    _terminating = p;
    return p;
  };

  const _spawn = async () => {
    if (_terminating) await _terminating.catch(() => {});
    if (_disposed) {
      const err = new Error("图片扫描线程池已关闭，不能再派新任务");
      err.code = "E_Harma_Cancelled";
      err.cancelled = true;
      throw err;
    }
    if (_w) return _w;
    const gen = ++_workerGen;
    const id = `Harma:${gen}:${crypto.randomBytes(2).toString("hex")}`;
    const w = new Worker(_wPath, { type: "module", workerData: { dirNames, concurrency: _concurrency() } });
    w.on("error", () => { if (_w === w) _w = null; });
    w.on("exit", () => { if (_w === w) _w = null; });
    w.unref?.();
    _instanceId = id;
    _w = w;
    return w;
  };

  const _armIdle = () => {
    _clearIdle();
    if (_pending > 0 || !_w || _disposed) return;
    _idleTimer = setTimeout(() => { if (_pending === 0) void _kill(); }, _idleMs());
    _idleTimer?.unref?.();
  };

  const _rawRun = async (type, payload, signal = null) => {
    if (signal?.aborted || _disposed) {
      const cancelErr = new Error(`图片扫描任务已取消: ${type}`);
      cancelErr.code = "E_Harma_Cancelled";
      cancelErr.cancelled = true;
      throw cancelErr;
    }
    const w = await _spawn();
    return new Promise((resolve, reject) => {
      const id = Date.now().toString(36) + MBTMath.Range(100000, 999999).toString(36);
      const timeoutMs = _timeoutOf(type);
      let settled = false;
      let timer = null;
      let onSignalAbort = null;
      const _done = (fn, arg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        timer = null;
        if (signal && onSignalAbort) signal.removeEventListener("abort", onSignalAbort);
        w.off("message", onMsg);
        w.off("error", onErr);
        w.off("exit", onExit);
        fn(arg);
      };
      const onMsg = (msg) => {
        if (msg.id !== id) return;
        if (msg.type === "PROGRESS") {
          _arm();
          return;
        }
        msg.type === "ERROR" ? _done(reject, new Error(msg.error)) : _done(resolve, msg.result);
      };
      const onErr = (err) => _done(reject, err);
      const onExit = (code) => {
        const err = new Error(`图片扫描线程异常退出，退出码: ${code}`);
        if (_disposed || signal?.aborted) {
          err.code = "E_Harma_Cancelled";
          err.cancelled = true;
        }
        _done(reject, err);
      };
      const _arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          void _kill();
          const err = new Error(`图片扫描任务超时: ${type} (${timeoutMs}ms 无进度)，已重置线程`);
          if (signal?.aborted || _disposed) {
            err.code = "E_Harma_Cancelled";
            err.cancelled = true;
          }
          _done(reject, err);
        }, timeoutMs);
      };
      if (signal) {
        onSignalAbort = () => {
          void _kill();
          const cancelErr = new Error(`图片扫描任务被中止: ${type}`);
          cancelErr.code = "E_Harma_Cancelled";
          cancelErr.cancelled = true;
          _done(reject, cancelErr);
        };
        signal.addEventListener("abort", onSignalAbort);
      }
      _arm();
      w.on("message", onMsg);
      w.once("error", onErr);
      w.once("exit", onExit);
      w.postMessage({ type, id, payload });
    });
  };

  return {
    run: (type, payload, opts = {}) => {
      const signal = opts?.signal ?? null;
      if (signal?.aborted || _disposed) {
        const cancelErr = new Error(`图片扫描任务排队时被取消: ${type}`);
        cancelErr.code = "E_Harma_Cancelled";
        cancelErr.cancelled = true;
        return Promise.reject(cancelErr);
      }
      const runSerialized = (effSignal) => {
        const exec = _chain.then(async () => {
          if (effSignal?.aborted || _disposed) {
            const cancelErr = new Error(`图片扫描任务开始前被取消: ${type}`);
            cancelErr.code = "E_Harma_Cancelled";
            cancelErr.cancelled = true;
            throw cancelErr;
          }
          _clearIdle();
          _pending++;
          try {
            return await _rawRun(type, payload, effSignal);
          } catch (err) {
            if (err?.cancelled === true || effSignal?.aborted || _disposed) throw err;
            if (_terminating) await _terminating.catch(() => {});
            const fn = _wFallback[type];
            return fn ? fn(payload) : Promise.reject(new Error(`未知任务类型: ${type}`));
          } finally {
            _pending--;
            _armIdle();
          }
        });
        _chain = exec.then(() => {}, () => {});
        return exec;
      };
      if (typeof CerberusSchedulerMod !== "undefined" && CerberusSchedulerMod?.Run) {
        return CerberusSchedulerMod.Run(
          {
            channel: "disk_io",
            priority: opts?.priority ?? "P2",
            kind: `harma:${type}`,
            signal
          },
          (taskCtx) => runSerialized(taskCtx?.signal || signal)
        );
      }
      return runSerialized(signal);
    },
    terminate: async () => {
      _disposed = true;
      const pendingWait = _chain.catch(() => {});
      const receipt = await _kill();
      await pendingWait;
      return receipt;
    },
    status: () => ({
      alive: Boolean(_w),
      terminating: Boolean(_terminating),
      disposed: _disposed,
      pending: _pending,
      instanceId: _instanceId,
      lastSettlement: _lastSettlement
    })
  };
};

const Hot_Module_Spec_List = [
  { name: "cowstore", label: "共用数据库", resolvePath: () => modPath("infra", "CowStore.js") },
  { name: "cerberus_store", label: "调度持久层", resolvePath: () => modPath("infra", "Cerberus_Store.js") },
  { name: "cerberus_outbox", label: "可靠发件箱", resolvePath: () => modPath("infra", "Cerberus_Outbox.js") },
  { name: "cerberus_adaptive", label: "自适应过载评估", resolvePath: () => modPath("infra", "Cerberus_Adaptive.js") },
  { name: "cerberus_scheduler", label: "资源调度器", resolvePath: () => modPath("queue", "Cerberus_Scheduler.js") },
  { name: "quantum_flux", label: "自动任务", resolvePath: () => modPath("infra", "QuantumFlux.js") },
  { name: "hermes_client", label: "网络客户端", resolvePath: () => modPath("infra", "Hermes_Client.js") },
  { name: "nyx", label: "端口探测", resolvePath: () => modPath("infra", "Nyx.js") },
  { name: "tianshu", label: "索引搜索", resolvePath: () => modPath("infra", "Tianshu.js") },
  { name: "fault_rules", label: "故障规则", resolvePath: () => modPath("infra", "Fault_Rules.js") },
  { name: "docker", label: "Docker", resolvePath: () => modPath("adapter", "Docker.js") },
  { name: "protocol", label: "协议适配", resolvePath: () => modPath("adapter", "Protocol.js") },
  {
    name: "harma",
    label: "Harma 线程",
    resolvePath: () => modPath("infra", "Harma.js"),
    fallback: _wFallback,
    factory: _wFactory
  },
  { name: "agents", label: "智能体诊断", resolvePath: () => modPath("agents", "Agents.js") },
  { name: "dochub", label: "错误报告", resolvePath: () => modPath("agents/diagnostic", "DocHub.js") },
  { name: "sentinel", label: "哨兵监控", resolvePath: () => modPath("agents", "Sentinel.js") },
  { name: "mastermsg", label: "通知主人", resolvePath: () => modPath("feature", "MasterMsg.js") },
  { name: "notice", label: "公告通知", resolvePath: () => modPath("feature", "Notice.js") },
  { name: "creface", label: "角色头像解析", resolvePath: () => modPath("feature", "CreFace.js") },
  { name: "maptile", label: "图库游戏地图", resolvePath: () => modPath("feature", "MapTile.js") },
  { name: "iris", label: "视频解析", resolvePath: () => modPath("feature", "Iris.js") },
  { name: "capsule", label: "胶囊算法", resolvePath: () => modPath("feature", "Capsule.js") },
  { name: "panel", label: "面板图供给", resolvePath: () => modPath("feature", "Panel.js") },
  { name: "filter", label: "封禁净化", resolvePath: () => modPath("feature", "Filter.js") },
  { name: "showcase", label: "状态看板", resolvePath: () => modPath("feature", "Showcase.js") },
  { name: "queues", label: "通用下载器", resolvePath: () => modPath("queue", "Queues.js") },
  { name: "panelapi", label: "面板图API", resolvePath: () => modPath("feature", "PanelApi.js") },
  { name: "settings", label: "设置面板", resolvePath: () => modPath("feature", "Settings.js") },
  { name: "settings_intent", label: "设置意图路由", resolvePath: () => modPath("feature", "SettingsIntent.js") },
  { name: "deps", label: "依赖安装", resolvePath: () => modPath("queue", "Deps.js"), fallback: _DepsFallback },
  { name: "takeover", label: "更新接管", resolvePath: () => modPath("feature", "Takeover.js") },
  { name: "gitnotice", label: "仓库推送", resolvePath: () => modPath("gitnotice", "GitNotice.js") },
  { name: "tyche", label: "坐吃山空之我是天才交易员", resolvePath: () => modPath("tyche", "Tyche.js") },
  { name: "auster", label: "全球天气", resolvePath: () => modPath("auster", "Auster.js") },
  { name: "aphrodite", label: "图站鉴赏", resolvePath: () => modPath("aphrodite", "Aphrodite.js") }
];
HotModule.registerAll(Hot_Module_Spec_List.filter(spec => !Disabled_Hot_Module_Set.has(spec.name)));

class Morpheus {
  static #initDone = false;
  static #browserInstance = null;
  static #browserOwned = false;
  static #browserGen = 0;
  static #instanceId = null;
  static #cleanupBindings = new Set();
  static #regToken = null;
  static #shotCount = 0;
  static #browserInitPromise = null;
  static #browserInitSeq = 0;
  static #activeBrowserLeases = 0;
  static #activePages = 0;
  static #closing = false;
  static #closePromise = null;
  static #closeReason = null;
  static #closeFailed = false;
  static #pageCloseDegraded = false;
  static #recyclePending = false;
  static #pendingCloseReason = null;
  static #leaseWaiters = new Set();
  static #closeGateWaiters = new Set();
  static #recovering = null;
  static #lastShotAt = 0;
  static #envThreshold = null;
  static #shotiumEngine = null;
  static #shotiumLoading = null;
  static #shotiumUnavailable = false;
  static #shotiumActiveShots = 0;
  static #shotiumClosing = null;
  static #shotiumWaiters = new Set();
  static #shotiumCloseFailed = false;
  static #shotiumSinceRelease = 0;
  static #shotiumReleasePending = false;
  static #shotiumReleaseCount = 0;
  static #shotiumReleaseFailed = false;
  static #shotiumLastReleaseAt = 0;

  static get browserInitializing() {
    return Boolean(this.#browserInitPromise);
  }

  static get browserClosing() {
    return this.#closing;
  }

  static get activeBrowserLeases() {
    return this.#activeBrowserLeases;
  }

  static get activePages() {
    return this.#activePages;
  }

  static get closeReason() {
    return this.#closeReason;
  }

  static get degraded() {
    return this.#closeFailed || this.#shotiumCloseFailed || this.#shotiumReleaseFailed || this.#pageCloseDegraded;
  }

  static status() {
    return {
      browserInitializing: Boolean(this.#browserInitPromise),
      browserClosing: this.#closing,
      browserAlive: this.#isBrowserHealthy(),
      browserOwned: this.#browserOwned,
      instanceId: this.#instanceId,
      generation: this.#browserGen,
      activeBrowserLeases: this.#activeBrowserLeases,
      activePages: this.#activePages,
      shotiumActiveShots: this.#shotiumActiveShots,
      shotiumLoading: Boolean(this.#shotiumLoading),
      shotiumAlive: Boolean(this.#shotiumEngine),
      shotiumSinceRelease: this.#shotiumSinceRelease,
      shotiumReleasePending: this.#shotiumReleasePending,
      shotiumReleaseCount: this.#shotiumReleaseCount,
      shotiumReleaseFailed: this.#shotiumReleaseFailed,
      shotiumLastReleaseAt: this.#shotiumLastReleaseAt,
      closeReason: this.#closeReason,
      degraded: this.degraded
    };
  }

  static #notifyLeaseDrain() {
    if (this.#activeBrowserLeases > 0 || this.#activePages > 0) return;
    for (const wake of Array.from(this.#leaseWaiters)) {
      this.#leaseWaiters.delete(wake);
      wake();
    }
  }

  static #notifyCloseGate() {
    if (this.#closing) return;
    for (const wake of Array.from(this.#closeGateWaiters)) {
      this.#closeGateWaiters.delete(wake);
      wake();
    }
  }

  static #releaseShotiumMemory() {
    if (!this.#shotiumReleasePending || this.#shotiumActiveShots > 0 || this.#shotiumClosing || this.#closing) return;
    const engine = this.#shotiumEngine;
    this.#shotiumReleasePending = false;
    this.#shotiumSinceRelease = 0;
    if (!engine || typeof engine.releaseMemory !== "function") return;
    this.#shotiumLastReleaseAt = Date.now();
    try {
      engine.releaseMemory({ releaseWorkingSet: false });
      this.#shotiumReleaseCount += 1;
      this.#shotiumReleaseFailed = false;
    } catch {
      this.#shotiumReleaseFailed = true;
    }
  }

  static #notifyShotiumDrain() {
    if (this.#shotiumActiveShots > 0) return;
    this.#releaseShotiumMemory();
    for (const wake of Array.from(this.#shotiumWaiters)) {
      this.#shotiumWaiters.delete(wake);
      wake();
    }
  }

  static #waitCondition(waiterSet, checkFn, timeoutMs = 15000, signal = null) {
    if (checkFn()) return Promise.resolve(true);
    if (signal?.aborted) return Promise.resolve(false);
    return new Promise((resolve) => {
      let done = false;
      let timer = null;
      const finish = (ok) => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        waiterSet.delete(check);
        if (signal && onAbort) signal.removeEventListener("abort", onAbort);
        resolve(ok);
      };
      const check = () => {
        if (checkFn()) finish(true);
      };
      const onAbort = () => finish(false);
      waiterSet.add(check);
      if (signal) signal.addEventListener("abort", onAbort);
      if (Number(timeoutMs) > 0) {
        timer = setTimeout(() => finish(checkFn()), Number(timeoutMs));
      }
    });
  }

  static async #acquireBrowserLease(logger = console, signal = null) {
    for (;;) {
      if (signal?.aborted) {
        const err = new Error(`浏览器租约获取前已中止：${String(signal.reason || "Abort")}`);
        err.code = "ABORT_ERR";
        err.name = "AbortError";
        throw err;
      }
      if (!this.#closing && !this.#closePromise) {
        this.#activeBrowserLeases += 1;
        return () => this.#releaseBrowserLease(logger);
      }
      const waitTarget = this.#closePromise;
      if (waitTarget) {
        let onAbort = null;
        try {
          await Promise.race([
            waitTarget.catch(() => {}),
            new Promise((_, reject) => {
              if (!signal) return;
              onAbort = () => {
                const err = new Error(`等待浏览器关闭期间收到取消：${String(signal.reason || "Abort")}`);
                err.code = "ABORT_ERR";
                err.name = "AbortError";
                reject(err);
              };
              signal.addEventListener("abort", onAbort);
            })
          ]);
        } finally {
          if (signal && onAbort) signal.removeEventListener("abort", onAbort);
        }
      } else {
        await this.#waitCondition(this.#closeGateWaiters, () => !this.#closing && !this.#closePromise, 15000, signal);
      }
    }
  }

  static #releaseBrowserLease(logger = console) {
    this.#activeBrowserLeases = Math.max(0, this.#activeBrowserLeases - 1);
    this.#notifyLeaseDrain();
    if (this.#activeBrowserLeases === 0 && this.#activePages === 0 && this.#recyclePending && !this.#closing) {
      const reason = this.#pendingCloseReason || "unhealthy";
      this.#recyclePending = false;
      this.#pendingCloseReason = null;
      void this.closeBrowser(reason, { logger }).catch(() => {});
    }
  }

  static get RenderDir() {
    return path.join(MiaoPluginMBT.Paths.TempNiuPath, "Render");
  }

  static async #ensureDir(logger = console) {
    const Hades = getHades(logger);
    if (this.#initDone) return;
    if (await Ananke.mkdirs(this.RenderDir)) {
      this.#initDone = true;
    } else {
      Hades.W(`渲染目录创建失败: ${this.RenderDir}`);
    }
  }

  static #generateFileId(businessName) {
    const date = new Date();
    const yymmdd = date.toISOString().slice(2, 10).replace(/-/g, "");
    const uuid = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `${businessName}-${yymmdd}-${uuid}`;
  }

  static #nowStr() {
    const now = new Date();
    const pad = (num, digits = 2) => String(num).padStart(digits, "0");
    const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const timePart = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const msPart = pad(now.getMilliseconds(), 3);
    return `${datePart} ${timePart}.${msPart}`;
  }

  static #FindBrowserPath() {
    const platform = os.platform();
    if (platform === "win32") {
      const suffixes = [path.join("Microsoft", "Edge", "Application", "msedge.exe"), path.join("Google", "Chrome", "Application", "chrome.exe")];
      const prefixes = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LocalAppData].filter(Boolean);
      for (const prefix of prefixes) {
        for (const suffix of suffixes) {
          const candidate = path.join(prefix, suffix);
          if (fs.existsSync(candidate)) return candidate;
        }
      }
      return undefined;
    }
    if (platform === "linux") {
      const envPath = process.env.PUPPETEER_EXECUTABLE_PATH;
      if (envPath && fs.existsSync(envPath)) return envPath;
      const linuxPaths = ["/usr/bin/chromium-browser", "/usr/bin/chromium", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome", "/usr/bin/chrome", "/snap/bin/chromium"];
      for (const candidate of linuxPaths) {
        if (fs.existsSync(candidate)) return candidate;
      }
      return undefined;
    }
    return undefined;
  }

  static #isBrowserHealthy() {
    try {
      return this.#browserInstance && typeof this.#browserInstance === "object" && this.#browserInstance.connected === true;
    } catch {
      return false;
    }
  }

  static get BrowserPath() {
    return this.#FindBrowserPath() ?? null;
  }

  static get browserAlive() {
    return this.#isBrowserHealthy();
  }

  static get idleAge() {
    return this.#lastShotAt ? Date.now() - this.#lastShotAt : 0;
  }

  static #threshold() {
    const v = Number(MiaoPluginMBT.MBTConfig?.RRThreshold ?? 0);
    return v > 0 ? v : (this.#envThreshold ??= (DockerMod?.isDockerEnv?.() ? 50 : 200));
  }

  static #rendererConfig() {
    const cfg = MiaoPluginMBT.MBTConfig || {};
    const backend = String(cfg.MorpheusBackend ?? "shotium").trim().toLowerCase();
    const waitUntil = ["load", "networkidle"].includes(String(cfg.MorpheusWaitUntil ?? "").trim()) ? String(cfg.MorpheusWaitUntil).trim() : "load";
    const releaseEveryValue = Number(cfg.MorpheusShotiumReleaseEvery ?? 100);
    const releaseMinIntervalValue = Number(cfg.MorpheusShotiumReleaseMinIntervalMs ?? 300000);
    return {
      backend: backend === "shotium" ? "shotium" : "puppeteer",
      fallback: cfg.MorpheusFallback !== false,
      waitUntil,
      timeout: Number(cfg.MorpheusTimeout) > 0 ? Number(cfg.MorpheusTimeout) : 30000,
      cacheDir: String(cfg.MorpheusCacheDir ?? "").trim(),
      releaseEvery: Number.isFinite(releaseEveryValue) && releaseEveryValue >= 0 ? Math.floor(releaseEveryValue) : 100,
      releaseMinIntervalMs: Number.isFinite(releaseMinIntervalValue) && releaseMinIntervalValue >= 0 ? Math.floor(releaseMinIntervalValue) : 300000
    };
  }

  static #resolveBackend(options = {}) {
    const requested = String(options.backend ?? "").trim().toLowerCase();
    if (requested === "shotium" || requested === "puppeteer") return requested;
    return this.#rendererConfig().backend;
  }

  static async #getShotium(Hades) {
    if (this.#shotiumClosing || this.#closing) return null;
    if (this.#shotiumEngine) return this.#shotiumEngine;
    if (this.#shotiumUnavailable) return null;
    if (!this.#shotiumLoading) {
      const loadingPromise = (async () => {
        let mod = null;
        for (const specifier of ["shotium", "@pixel.js/shotium"]) {
          try {
            mod = await import(specifier);
            break;
          } catch {}
        }
        if (!mod) {
          this.#shotiumUnavailable = true;
          return null;
        }
        const engine = mod.default ?? mod;
        if (typeof engine?.start !== "function" || typeof engine?.screenshot !== "function") {
          this.#shotiumUnavailable = true;
          return null;
        }
        const cfg = this.#rendererConfig();
        const cacheDir = cfg.cacheDir || path.join(MiaoPluginMBT.Paths.TempNiuPath, "shotium-cache");
        try {
          await Ananke.mkdirs(cacheDir);
          await Promise.resolve(engine.start({ cacheDir, cacheMaxBytes: 256 * 1024 * 1024 }));
        } catch (err) {
          this.#shotiumUnavailable = true;
          return null;
        }
        if (this.#shotiumClosing || this.#closing) {
          try {
            await Promise.resolve(engine.stop?.());
          } catch {}
          return null;
        }
        this.#shotiumEngine = engine;
        return engine;
      })().finally(() => {
        if (this.#shotiumLoading === loadingPromise) this.#shotiumLoading = null;
      });
      this.#shotiumLoading = loadingPromise;
    }
    return this.#shotiumLoading;
  }

  static async #shotiumShot(businessName, htmlPath, options) {
    const { imgType, Transparent_Background, pageBoundingRect, width, Hades, signal } = options;
    if (signal?.aborted || this.#shotiumClosing || this.#closing) return null;
    const engine = await this.#getShotium(Hades);
    if (!engine || this.#shotiumClosing || this.#closing || signal?.aborted) return null;
    const cfg = this.#rendererConfig();
    const type = imgType === "jpeg" ? "jpeg" : imgType === "webp" ? "webp" : "png";
    const shotOptions = {
      file: toFileUrl(htmlPath),
      type,
      viewport: Number(width) > 0 ? { width: Number(width), height: 1000 } : { width: 800, height: 600 },
      scale: 1,
      pageGotoParams: { waitUntil: cfg.waitUntil, timeout: cfg.timeout },
      allowFileAccess: true
    };
    if (type !== "png") shotOptions.quality = type === "webp" ? 90 : 80;
    if (Transparent_Background && type !== "jpeg") shotOptions.omitBackground = true;
    this.#shotiumActiveShots += 1;
    let result = null;
    let buffer = null;
    try {
      if (pageBoundingRect?.selector) {
        result = await engine.screenshot({ ...shotOptions, selector: pageBoundingRect.selector });
      } else if (pageBoundingRect) {
        result = await engine.screenshot({ ...shotOptions, clip: pageBoundingRect });
      } else {
        result = await engine.screenshot({ ...shotOptions, fullPage: true });
      }
      const image = result?.image;
      if (image) {
        buffer = Buffer.isBuffer(image) ? image : Buffer.from(image);
        this.#shotiumSinceRelease += 1;
        if (cfg.releaseEvery > 0 && this.#shotiumSinceRelease >= cfg.releaseEvery && Date.now() - this.#shotiumLastReleaseAt >= cfg.releaseMinIntervalMs) {
          this.#shotiumReleasePending = true;
        }
      }
    } catch (err) {
      return null;
    } finally {
      this.#shotiumActiveShots = Math.max(0, this.#shotiumActiveShots - 1);
      this.#notifyShotiumDrain();
    }
    return buffer;
  }

  static async stopShotium(options = {}) {
    if (this.#shotiumClosing) return this.#shotiumClosing;
    const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) ? Math.max(0, Number(options.timeoutMs)) : 15000;
    const op = (async () => {
      if (this.#shotiumLoading) {
        let timer = null;
        try {
          await Promise.race([
            Promise.allSettled([this.#shotiumLoading]),
            new Promise((resolve) => {
              timer = setTimeout(resolve, timeoutMs);
            })
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
      const drained = await this.#waitCondition(this.#shotiumWaiters, () => this.#shotiumActiveShots === 0 && !this.#shotiumLoading, timeoutMs);
      if (!drained) {
        this.#shotiumCloseFailed = true;
        return Build_Settlement_Receipt({
          resource: "shotium",
          stopped: false,
          closed: false,
          registryCleared: false,
          failed: [`shotium_in_flight:${this.#shotiumActiveShots}`]
        });
      }
      const engine = this.#shotiumEngine;
      if (!engine || typeof engine.stop !== "function") {
        this.#shotiumEngine = null;
        this.#shotiumUnavailable = false;
        this.#shotiumCloseFailed = false;
        this.#shotiumSinceRelease = 0;
        this.#shotiumReleasePending = false;
        this.#shotiumReleaseFailed = false;
        this.#shotiumLastReleaseAt = 0;
        return Build_Settlement_Receipt({
          resource: "shotium",
          stopped: true,
          closed: true,
          registryCleared: true
        });
      }
      try {
        await Promise.resolve(engine.stop());
        this.#shotiumEngine = null;
        this.#shotiumUnavailable = false;
        this.#shotiumCloseFailed = false;
        this.#shotiumSinceRelease = 0;
        this.#shotiumReleasePending = false;
        this.#shotiumReleaseFailed = false;
        this.#shotiumLastReleaseAt = 0;
        return Build_Settlement_Receipt({
          resource: "shotium",
          stopped: true,
          closed: true,
          registryCleared: true
        });
      } catch (err) {
        this.#shotiumCloseFailed = true;
        return Build_Settlement_Receipt({
          resource: "shotium",
          stopped: false,
          closed: false,
          registryCleared: false,
          failed: [String(err?.message ?? err)]
        });
      }
    })().finally(() => {
      if (this.#shotiumClosing === op) this.#shotiumClosing = null;
    });
    this.#shotiumClosing = op;
    return op;
  }

  static async #sweepProfiles() {
    const root = path.join(MiaoPluginMBT.Paths.TempNiuPath, "Chromium-Profile");
    let entries;
    try {
      entries = await fsPromises.readdir(root, { withFileTypes: true });
    } catch {
      return;
    }
    const staleMs = 2 * 60 * 60 * 1000;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const fullPath = path.join(root, entry.name);
      try {
        if (Date.now() - (await fsPromises.stat(fullPath)).mtimeMs > staleMs) await Ananke.obliterate(fullPath);
      } catch {}
    }
  }

  static #redisKey() {
    return "CowCoo:Morpheus:WSEndpoint";
  }

  static async #reuseBrowser(initSeq) {
    if (typeof redis === "undefined") return null;
    const key = this.#redisKey();
    const ws = await redis.get(key).catch(() => null);
    if (!ws) return null;
    const browser = await PuppCow.connect({ browserWSEndpoint: ws }).catch(() => null);
    if (!browser) {
      await redis.del(key).catch(() => {});
      return null;
    }
    if (this.#closing || this.#browserInitSeq !== initSeq) {
      await browser.disconnect?.().catch(() => {});
      return null;
    }
    const gen = ++this.#browserGen;
    this.#browserInstance = browser;
    this.#browserOwned = false;
    this.#instanceId = `Browser:${gen}:connected`;
    browser.on("disconnected", () => {
      if (this.#browserInstance !== browser || this.#browserGen !== gen) return;
      this.#browserInstance = null;
      this.#browserOwned = false;
    });
    this.#bindExitHooks();
    return browser;
  }

  static #bindExitHooks() {
    if (this.#hasBoundExit) return;
    const cleanup = () => {
      if (this.#browserInstance && this.#browserOwned) {
        try {
          const proc = this.#browserInstance.process?.();
          if (proc && proc.pid) {
            if (process.platform === "win32") {
              spawn("taskkill", ["/pid", proc.pid, "/f", "/t"], { windowsHide: true, stdio: "ignore" });
            } else {
              try {
                process.kill(-proc.pid, "SIGKILL");
              } catch {
                try {
                  process.kill(proc.pid, "SIGKILL");
                } catch {}
              }
            }
          }
        } catch {}
      }
      this.#browserInstance = null;
      this.#browserOwned = false;
      try {
        Themis.purgeSync();
      } catch {}
    };
    const register = (evt) => {
      process.on(evt, cleanup);
      this.#cleanupBindings.add({ event: evt, fn: cleanup });
    };
    register("exit");
    register("SIGINT");
    register("SIGTERM");
    this.#regToken = `Morpheus:Browser:${Date.now()}`;
    Hestia.register("Puppeteer", this.#regToken, this.#browserInstance, () => this.reset());
    this.#hasBoundExit = true;
  }

  static async #getBrowser(logger = console, options = {}) {
    const Hades = getHades(logger);
    const signal = options?.signal || null;
    const initTimeoutMs = Number.isFinite(Number(options?.initTimeoutMs)) ? Math.max(100, Number(options.initTimeoutMs)) : 30000;
    if (signal?.aborted) {
      const err = new Error(`获取浏览器前收到取消：${String(signal.reason || "Abort")}`);
      err.code = "ABORT_ERR";
      err.name = "AbortError";
      throw err;
    }
    if (this.#recovering) await this.#recovering.catch(() => {});
    if (this.#browserInstance) {
      if (this.#isBrowserHealthy()) {
        return this.#browserInstance;
      }
      if (this.#activeBrowserLeases > 0) {
        this.#recyclePending = true;
        this.#pendingCloseReason = "unhealthy";
        throw new Error("浏览器连接出了点问题，等当前图片任务结束后再试");
      }
      await this.closeBrowser("unhealthy", { logger });
    }

    if (this.#browserInitPromise) {
      let timer = null;
      let onAbort = null;
      try {
        const result = await Promise.race([
          this.#browserInitPromise,
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              const err = new Error(`等待浏览器启动超过 ${initTimeoutMs}ms`);
              err.code = "E_Browser_Init_Timeout";
              reject(err);
            }, initTimeoutMs);
            if (signal) {
              onAbort = () => {
                const err = new Error(`等待浏览器启动期间收到取消：${String(signal.reason || "Abort")}`);
                err.code = "ABORT_ERR";
                err.name = "AbortError";
                reject(err);
              };
              signal.addEventListener("abort", onAbort);
            }
          })
        ]);
        if (result && this.#isBrowserHealthy() && this.#browserInstance === result) {
          return result;
        }
        throw new Error("等待中的浏览器实例已失效");
      } finally {
        if (timer) clearTimeout(timer);
        if (signal && onAbort) signal.removeEventListener("abort", onAbort);
      }
    }

    const initSeq = ++this.#browserInitSeq;
    const initPromise = (async () => {
      this.#sweepProfiles().catch(() => {});
      const reused = await this.#reuseBrowser(initSeq);
      if (reused) return reused;
      if (this.#closing || this.#browserInitSeq !== initSeq) return null;

      const disableDevShm = DockerMod?.needsDisableDevShm ? DockerMod.needsDisableDevShm() : true;
      const launchOptions = {
        headless: "new",
        detached: process.platform !== "win32",
        args: [
          "--disable-gpu",
          ...(disableDevShm ? ["--disable-dev-shm-usage"] : []),
          "--disable-setuid-sandbox",
          "--no-first-run",
          "--no-sandbox",
          "--no-zygote",
          "--disable-features=site-per-process",
          "--allow-file-access-from-files",
          "--disable-crash-reporter",
          "--disable-crashpad",
          "--disable-background-networking",
          "--disable-background-timer-throttling",
          "--disable-renderer-backgrounding",
          "--disable-backgrounding-occluded-windows",
          "--disable-ipc-flooding-protection"
        ]
      };

      DockerMod?.applyBrowserArgs?.(launchOptions.args, { DSProcess: MiaoPluginMBT.MBTConfig?.DSProcess === true });
      if (!process.env.HTTP_PROXY && !process.env.HTTPS_PROXY && !process.env.ALL_PROXY && typeof Hermes?.getSystemProxy === "function") {
        let proxyTimer = null;
        const sysProxy = await Promise.race([
          Hermes.getSystemProxy(Hades).catch(() => null),
          new Promise((resolve) => {
            proxyTimer = setTimeout(() => resolve(null), 300);
          })
        ]).finally(() => {
          if (proxyTimer) clearTimeout(proxyTimer);
        });
        const proxyEntry = sysProxy?.entries?.[0] || (sysProxy?.host && sysProxy?.port ? sysProxy : null);
        if (proxyEntry?.host && Number.isFinite(Number(proxyEntry.port))) {
          const scheme = String(proxyEntry.scheme || "http").toLowerCase();
          launchOptions.args.push(`--proxy-server=${scheme}://${proxyEntry.host}:${proxyEntry.port}`);
        }
      }

      const sysBrowser = this.#FindBrowserPath();
      if (sysBrowser) {
        launchOptions.executablePath = sysBrowser;
      } else {
      }

      const launched = await PuppCow.launch(launchOptions);
      if (this.#closing || this.#browserInitSeq !== initSeq) {
        try {
          await launched?.close?.();
        } catch {}
        return null;
      }
      const gen = ++this.#browserGen;
      this.#browserInstance = launched;
      this.#browserOwned = true;
      this.#instanceId = `Browser:${gen}:owned`;
      if (typeof redis !== "undefined" && typeof launched.wsEndpoint === "function") {
        redis.set(this.#redisKey(), launched.wsEndpoint(), { EX: 60 * 60 * 24 * 30 }).catch(() => {});
      }

      launched.on("disconnected", () => {
        if (this.#browserInstance !== launched || this.#browserGen !== gen) return;
        this.#browserInstance = null;
        this.#browserOwned = false;
      });

      this.#bindExitHooks();
      return launched;
    })();

    const doneInitPromise = initPromise.finally(() => {
      if (this.#browserInitPromise === doneInitPromise) this.#browserInitPromise = null;
    });
    doneInitPromise.catch(() => {});
    this.#browserInitPromise = doneInitPromise;
    let initTimer = null;
    let onAbort = null;
    try {
      const winner = await Promise.race([
        doneInitPromise,
        new Promise((_, reject) => {
          initTimer = setTimeout(() => {
            const err = new Error(`浏览器初始化超过 ${initTimeoutMs}ms`);
            err.code = "E_Browser_Init_Timeout";
            reject(err);
          }, initTimeoutMs);
          if (signal) {
            onAbort = () => {
              const err = new Error(`浏览器初始化期间收到取消：${String(signal.reason || "Abort")}`);
              err.code = "ABORT_ERR";
              err.name = "AbortError";
              reject(err);
            };
            signal.addEventListener("abort", onAbort);
          }
        })
      ]);
      return winner;
    } finally {
      if (initTimer) clearTimeout(initTimer);
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
    }
  }
  static #hasBoundExit = false;

  static async reset(options = {}) {
    if (this.#cleanupBindings.size > 0) {
      for (const binding of this.#cleanupBindings) {
        process.removeListener(binding.event, binding.fn);
      }
      this.#cleanupBindings.clear();
    }
    this.#hasBoundExit = false;
    if (this.#regToken) {
      Hestia.unregister(this.#regToken);
      this.#regToken = null;
    }
    const browserReceipt = await this.closeBrowser("reset", options);
    const shotiumReceipt = await this.stopShotium(options);
    if (browserReceipt?.stopped && shotiumReceipt?.stopped) {
      this.#pageCloseDegraded = false;
    }
    return {
      ok: Boolean(browserReceipt?.stopped && shotiumReceipt?.stopped),
      stopped: Boolean(browserReceipt?.stopped && shotiumReceipt?.stopped),
      browser: browserReceipt,
      shotium: shotiumReceipt,
      failed: [...(browserReceipt?.failed || []), ...(shotiumReceipt?.failed || [])]
    };
  }

  static async #closePageSafe(page, context) {
    const failed = [];
    try {
      if (page) {
        try {
          await page.close();
        } catch (err) {
          failed.push(`page.close:${err?.message ?? err}`);
        }
      }
      if (context) {
        try {
          await context.close();
        } catch (err) {
          failed.push(`context.close:${err?.message ?? err}`);
        }
      }
    } finally {
      this.#activePages = Math.max(0, this.#activePages - 1);
      if (failed.length > 0) {
        this.#closeFailed = true;
        this.#pageCloseDegraded = true;
        this.#recyclePending = true;
        this.#pendingCloseReason = "page_close_failed";
      }
      this.#notifyLeaseDrain();
    }
    return failed;
  }

  static async withPage(task, logger = console, options = {}) {
    const Hades = getHades(logger);
    const signal = options?.signal || null;
    const executePage = async (effSignal = signal) => {
      const releaseLease = await this.#acquireBrowserLease(Hades, effSignal);
      let context = null;
      let page = null;
      try {
        const browser = await this.#getBrowser(Hades, { signal: effSignal, initTimeoutMs: options?.initTimeoutMs });
        if (!browser) throw new Error("浏览器实例尚未就绪");
        if (typeof browser.createBrowserContext === "function") {
          context = await browser.createBrowserContext();
          page = await context.newPage();
        } else {
          page = await browser.newPage();
        }
        this.#activePages += 1;
        return await task(page, effSignal);
      } finally {
        if (page || context) {
          await this.#closePageSafe(page, context);
        }
        releaseLease();
      }
    };
    if (!options?.isProbe && typeof CerberusSchedulerMod !== "undefined" && CerberusSchedulerMod?.Run) {
      return CerberusSchedulerMod.Run(
        {
          channel: "browser_render",
          priority: options?.priority ?? "P2",
          kind: options?.kind || "morpheus_page",
          signal
        },
        (taskCtx) => executePage(taskCtx?.signal || signal)
      );
    }
    return executePage(signal);
  }

  static async shot(businessName, options = {}) {
    const Hades = getHades(options.logger);
    if (typeof businessName !== "string" || !businessName.trim()) {
      throw new Error("渲染图片得给个业务名，前端按它分目录，例如 Status");
    }
    const Unknown_Option_Keys = Object.keys(options).filter((key) => !Allowed_Render_Option_Keys.has(key) && !key.startsWith("__"));
    if (Unknown_Option_Keys.length > 0) {
      throw new Error(`渲染参数里有不认识的：${Unknown_Option_Keys.join("、")}；能用的有 ${Array.from(Allowed_Render_Option_Keys).join("、")}`);
    }
    const signal = options?.signal || null;
    if (signal?.aborted) {
      const err = new Error(`渲染开始前收到取消：${String(signal.reason || "Abort")}`);
      err.code = "ABORT_ERR";
      err.name = "AbortError";
      throw err;
    }
    this.#lastShotAt = Date.now();
    await this.#ensureDir(Hades);

    const renderLock = MiaoPluginMBT?.RenderMutex;
    if (renderLock?.run && !options.__renderLocked) {
      if (!options.__schedLocked && typeof CerberusSchedulerMod !== "undefined" && CerberusSchedulerMod?.Run) {
        return CerberusSchedulerMod.Run(
          {
            channel: "browser_render",
            priority: options?.__priority ?? "P2",
            kind: options?.__kind || `render:${businessName}`,
            signal
          },
          (taskCtx) => this.shot(businessName, { ...options, __schedLocked: true, signal: taskCtx?.signal || signal })
        );
      }
      const img = await renderLock.run(() => this.shot(businessName, { ...options, __renderLocked: true }), {
        id: `Morpheus_lock:${businessName}`,
        ttl: 120000,
        wait: 120000,
        signal
      });
      if (this.#recyclePending && !this.#closing && this.#activeBrowserLeases === 0 && this.#activePages === 0) {
        const reason = this.#pendingCloseReason || "threshold";
        this.#recyclePending = false;
        this.#pendingCloseReason = null;
        await this.closeBrowser(reason, { logger: Hades }).catch(() => {});
      }
      return img;
    }

    const {
      tplFile,
      htmlContent,
      tplName,
      data = {},
      imgType: _imgType = "png",
      navOpts = { waitUntil: "load", timeout: 30000 },
      pageBoundingRect: _pageBoundingRect,
      width: _width,
      padding = 0,
      Transparent_Background = false,
      MorpheusSignal = false
    } = options;

    let width = _width;
    let pageBoundingRect = _pageBoundingRect;

    let imgType = _imgType || "png";
    imgType = MBTAdapterEnv.adaptImgType(imgType);

    const DataMaps = {
      Version,
      RenderMatrix: MiaoPluginMBT.RenderMatrix(),
      Cow_Res_Path: toFileUrl(`${MiaoPluginMBT.Paths.OpsPath}/resources/`),
      ResPool_Res_Path: await Nomos.getCRPRootPath(Hades),
      sysTimestamp: Morpheus.#nowStr(),
      headerImg: await Morpheus.pickHeader(),
      ...data
    };
    const Category_Map = { "Vis-": "Vis", "visualize-": "Vis", "Map-": "Map", "Ban-P": "BanList", "PFL-P": "PrefList", "Comm-": "Comm", "Git-": "Notice" };
    const matchedPrefix = Object.keys(Category_Map).filter((prefix) => businessName.startsWith(prefix)).sort((a, b) => b.length - a.length)[0] ?? "";
    const categoryFolder = matchedPrefix ? Category_Map[matchedPrefix] : "";
    const subDir = categoryFolder ? path.join(categoryFolder, businessName) : businessName;
    const targetDir = path.join(this.RenderDir, subDir);

    try {
      await Ananke.mkdirs(targetDir);
    } catch (err) {
      return null;
    }

    const RenderFileName = this.#generateFileId(businessName);
    const htmlPath = path.join(targetDir, `${RenderFileName}.html`);
    let renderHtml = "";
    let Need_Disk = true;
    try {
      let tplSource = "";
      if (htmlContent) {
        tplSource = htmlContent;
      } else if (tplFile) {
        tplSource = (await Ananke.readFile(tplFile, "utf-8")) || "";
        if (!tplSource) throw new Error(`没读到模板文件，确认这个路径对不对，例如 ${tplFile}`);
      } else if (tplName) {
        const tplResolved = await Nomos.resolveTemplatePath(tplName);
        if (!tplResolved.success) throw new Error(tplResolved.error.message);
        tplSource = tplResolved.data;
      } else {
        throw new Error("模板文件和 HTML 内容总得给一个，现在两个都是空的");
      }
      if (!width) {
        const declaredWidth = Parse_Body_Width(tplSource);
        if (declaredWidth) {
          width = declaredWidth;
        }
      }
      if (!pageBoundingRect) pageBoundingRect = { selector: "body" };
      renderHtml = template.render(tplSource, DataMaps);
      Need_Disk = this.#resolveBackend(options) === "shotium" || !isDisklessHtml(renderHtml);
      if (Need_Disk) await Ananke.writeText(htmlPath, renderHtml);
    } catch (err) {
      Hades.W(`渲染器 HTML 生成失败: ${err.message}`);
      return null;
    }

    try {
      if (this.#resolveBackend(options) === "shotium") {
        const shotiumBuffer = await this.#shotiumShot(businessName, htmlPath, {
          imgType,
          Transparent_Background,
          pageBoundingRect,
          width,
          Hades,
          signal
        });
        if (shotiumBuffer) return shotiumBuffer;
        if (!this.#rendererConfig().fallback || signal?.aborted) {
          return null;
        }
      }

      const releaseLease = await this.#acquireBrowserLease(Hades, signal);
      let context = null;
      let page = null;
      try {
        const browser = await this.#getBrowser(Hades, { signal });
        if (!browser) throw new Error("浏览器实例尚未就绪");
        if (typeof browser.createBrowserContext === "function") {
          context = await browser.createBrowserContext();
          page = await context.newPage();
        } else {
          page = await browser.newPage();
        }
        this.#activePages += 1;

        let signalPromise = null;
        if (MorpheusSignal) {
          const signalName = typeof MorpheusSignal === "string" ? MorpheusSignal : "CowCoo:Morpheus-Ready";
          signalPromise = new Promise((resolve) => {
            const Console_SignalListener = (msg) => {
              const text = msg.text();
              if (text && text.includes(signalName)) {
                page.off("console", Console_SignalListener);
                resolve(true);
              }
            };
            page.on("console", Console_SignalListener);
          });
        }

        if (width) {
          await page.setViewport({ width: width, height: 1000, deviceScaleFactor: 1 });
        }

        if (Need_Disk) {
          await page.goto(toFileUrl(htmlPath), { waitUntil: "load", timeout: 30000, ...navOpts });
        } else {
          await page.setContent(renderHtml, { waitUntil: "load", timeout: 30000, ...navOpts });
        }

        if (MorpheusSignal && signalPromise) {
          let waitTimer = null;
          await new Promise((resolve) => {
            signalPromise.then(() => {
              if (waitTimer) clearTimeout(waitTimer);
              resolve(true);
            });
            waitTimer = setTimeout(() => resolve(false), 60000);
          });
        } else {
          await Promise.allSettled([
            page
              .waitForFunction(
                () => {
                  const images = Array.from(document.images);
                  if (images.length === 0) return true;
                  return images.every((img) => img.complete && img.naturalHeight > 0);
                },
                { timeout: 3000 }
              )
              .catch(() => false),
            (() => {
              let fontTimer = null;
              return Promise.race([
                page.evaluate(() => document.fonts.ready),
                new Promise((_, reject) => {
                  fontTimer = setTimeout(() => reject(new Error("font wait timeout")), 3000);
                })
              ]).finally(() => {
                if (fontTimer) clearTimeout(fontTimer);
              });
            })().catch(() => {})
          ]);
        }

        if (Transparent_Background) {
          await page.evaluate(() => {
            document.documentElement.style.background = "transparent";
            document.body.style.background = "transparent";
          });
        }

        const screenshotConfig = {
          type: imgType,
          encoding: "binary",
          fullPage: !pageBoundingRect,
          omitBackground: Transparent_Background,
          optimizeForSpeed: true,
          ...(imgType === "webp" ? { quality: 90 } : {}),
          ...(imgType === "jpeg" ? { quality: 80 } : {})
        };
        if (pageBoundingRect && !pageBoundingRect.selector) screenshotConfig.clip = pageBoundingRect;

        let imgBuffer;
        if (pageBoundingRect && pageBoundingRect.selector) {
          const element = await page.$(pageBoundingRect.selector);
          if (element) {
            const box = await element.boundingBox();
            if (box && Number.isFinite(box.x) && Number.isFinite(box.y) && Number.isFinite(box.width) && Number.isFinite(box.height) && box.width > 0 && box.height > 0) {
              imgBuffer = await page.screenshot({
                type: imgType,
                encoding: "binary",
                omitBackground: Transparent_Background,
                optimizeForSpeed: true,
                clip: {
                  x: Math.max(0, box.x - padding),
                  y: Math.max(0, box.y - padding),
                  width: box.width + padding * 2,
                  height: box.height + padding * 2
                }
              });
            }
          }
        }

        if (!imgBuffer) {
          imgBuffer = await page.screenshot(screenshotConfig);
        }
        this.#shotCount += 1;
        if (this.#shotCount >= this.#threshold()) {
          this.#shotCount = 0;
          this.#recyclePending = true;
          this.#pendingCloseReason = "threshold";
        }
        return imgBuffer;
      } finally {
        if (page || context) {
          await this.#closePageSafe(page, context);
        }
        releaseLease();
      }
    } catch (err) {
      Hades.E(`渲染器截图失败 [${businessName}]:`, err);
      return null;
    } finally {
      if (Need_Disk) fsPromises.unlink(htmlPath).catch(() => {});
      if (!renderLock && this.#recyclePending && !this.#closing && this.#activeBrowserLeases === 0 && this.#activePages === 0) {
        const reason = this.#pendingCloseReason || "threshold";
        this.#recyclePending = false;
        this.#pendingCloseReason = null;
        await this.closeBrowser(reason, { logger: Hades }).catch(() => {});
      }
    }
  }

  static async housekeeping(logger = console) {
    const Hades = getHades(logger);
    await this.#ensureDir(Hades);
    const retentionMs = 3 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    let cleaned = 0;

    const cleanDir = async (dirPath) => {
      try {
        const entries = await fsPromises.readdir(dirPath, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(dirPath, entry.name);

          if (entry.isDirectory()) {
            await cleanDir(fullPath);
            try {
              const subEntries = await fsPromises.readdir(fullPath);
              if (subEntries.length === 0) {
                await fsPromises.rmdir(fullPath);
              }
            } catch {}
          } else if (entry.isFile() && entry.name.endsWith(".html")) {
            try {
              const stats = await fsPromises.stat(fullPath);
              if (now - stats.mtimeMs > retentionMs) {
                await fsPromises.unlink(fullPath);
                cleaned++;
              }
            } catch {}
          }
        }
      } catch (e) {}
    };

    try {
      await cleanDir(this.RenderDir);
    } catch (err) {}
  }

  static #bgCache = { files: [], lastScan: 0, ttl: 60000 };
  static #headerCache = { files: [], lastScan: 0, ttl: 60000 };

  static #resolveImgBase() {
    if (Nomos.isDeployed) {
      return path.join(MiaoPluginMBT.Paths.OpsPath, "resources", "picture");
    }
    return path.join(Nomos.ResPoolDir, "resources", "picture");
  }

  static async pickBg() {
    const imgBase = this.#resolveImgBase();
    const files = await this.#scanDir(this.#bgCache, "bg", imgBase);
    const selected = MBTMath.Sample(files);
    return selected ? toFileUrl(path.join(imgBase, "bg", selected)) : "";
  }

  static async pickHeader() {
    const imgBase = this.#resolveImgBase();
    const { dir, files } = await this.#scanHeader(imgBase);
    const selected = MBTMath.Sample(files);
    return selected ? toFileUrl(path.join(imgBase, dir, selected)) : "";
  }

  static #headerDir = "";

  static async #scanHeader(imgBase) {
    const dir = await this.#resolveHeaderDir(imgBase);
    if (dir !== this.#headerDir) {
      this.#headerCache.files = [];
      this.#headerCache.lastScan = 0;
      this.#headerDir = dir;
    }
    return { dir, files: await this.#scanDir(this.#headerCache, dir, imgBase) };
  }

  static async #resolveHeaderDir(imgBase) {
    try {
      const entries = await Ananke.readDir(path.join(imgBase, "tun"));
      if (entries.some((e) => e.isFile() && /\.(webp|png|jpg|jpeg)$/i.test(e.name))) return "tun";
    } catch {}
    return "picture";
  }

  static getStaticImg(filename, subDir = "") {
    const targetPath = subDir ? path.join(MiaoPluginMBT.Paths.OpsPath, "resources", "picture", subDir, filename) : path.join(MiaoPluginMBT.Paths.OpsPath, "resources", "picture", filename);
    return toFileUrl(targetPath);
  }

  static async #scanDir(cacheObj, subDirName, imgBase = null) {
    const now = Date.now();
    if (now - cacheObj.lastScan < cacheObj.ttl && cacheObj.files.length > 0) return cacheObj.files;
    const base = imgBase || path.join(MiaoPluginMBT.Paths.OpsPath, "resources", "picture");
    const targetDir = path.join(base, subDirName);
    try {
      const entries = await Ananke.readDir(targetDir);
      const newFiles = entries.filter((e) => e.isFile() && /\.(webp|png|jpg|jpeg)$/i.test(e.name)).map((e) => e.name);
      cacheObj.files = newFiles;
      cacheObj.lastScan = newFiles.length > 0 ? now : 0;
      return newFiles;
    } catch (err) {
      cacheObj.files = [];
      cacheObj.lastScan = 0;
      return [];
    }
  }

  static async closeBrowser(reason = "manual", options = {}) {
    if (this.#closePromise) return this.#closePromise;
    if (reason === "idle" && (this.#activeBrowserLeases > 0 || this.#activePages > 0 || (options?.idleMs > 0 && this.idleAge < options.idleMs))) {
      return Build_Settlement_Receipt({
        resource: "morpheus",
        instanceId: this.#instanceId,
        generation: this.#browserGen,
        stopped: false,
        registryCleared: false,
        failed: ["idle_guard_active"]
      });
    }
    this.#closing = true;
    this.#closeReason = reason;
    const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) ? Math.max(0, Number(options.timeoutMs)) : 15000;
    const op = (async () => {
      if (this.#browserInitPromise) {
        let timer = null;
        try {
          await Promise.race([
            Promise.allSettled([this.#browserInitPromise]),
            new Promise((resolve) => {
              timer = setTimeout(resolve, timeoutMs);
            })
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
        if (this.#browserInitPromise) {
          this.#closeFailed = true;
          return Build_Settlement_Receipt({
            resource: "morpheus",
            instanceId: this.#instanceId,
            generation: this.#browserGen,
            stopped: false,
            closed: false,
            registryCleared: false,
            failed: ["browser_init_pending"]
          });
        }
      }
      const drained = await this.#waitCondition(
        this.#leaseWaiters,
        () => this.#activeBrowserLeases === 0 && this.#activePages === 0,
        timeoutMs
      );
      if (!drained) {
        this.#closeFailed = true;
        return Build_Settlement_Receipt({
          resource: "morpheus",
          instanceId: this.#instanceId,
          generation: this.#browserGen,
          stopped: false,
          closed: false,
          registryCleared: false,
          failed: [`leases:${this.#activeBrowserLeases}`, `pages:${this.#activePages}`]
        });
      }
      if (reason === "idle" && options?.idleMs > 0 && this.idleAge < options.idleMs) {
        return Build_Settlement_Receipt({
          resource: "morpheus",
          instanceId: this.#instanceId,
          generation: this.#browserGen,
          stopped: false,
          registryCleared: false,
          failed: ["idle_guard_refreshed"]
        });
      }
      const target = this.#browserInstance;
      const isOwned = this.#browserOwned;
      const instanceId = this.#instanceId;
      const gen = this.#browserGen;
      if (!target) {
        this.#closeFailed = false;
        this.#recyclePending = false;
        this.#pendingCloseReason = null;
        if (typeof redis !== "undefined") redis.del(this.#redisKey()).catch(() => {});
        return Build_Settlement_Receipt({
          resource: "morpheus",
          instanceId,
          generation: gen,
          stopped: true,
          exited: "notApplicable",
          closed: true,
          descendantsDone: "notApplicable",
          registryCleared: true
        });
      }
      if (!isOwned) {
        const failed = [];
        try {
          await target.disconnect?.();
          if (this.#browserInstance === target) {
            this.#browserInstance = null;
            this.#browserOwned = false;
            this.#instanceId = null;
          }
          if (typeof redis !== "undefined") redis.del(this.#redisKey()).catch(() => {});
          this.#closeFailed = false;
          this.#recyclePending = false;
          this.#pendingCloseReason = null;
        } catch (err) {
          this.#closeFailed = true;
          failed.push(`disconnect:${err?.message ?? err}`);
        }
        return Build_Settlement_Receipt({
          resource: "morpheus",
          instanceId,
          generation: gen,
          stopped: failed.length === 0,
          exited: "notApplicable",
          closed: failed.length === 0,
          descendantsDone: "notApplicable",
          registryCleared: this.#browserInstance !== target,
          failed
        });
      }

      const failed = [];
      let exited = false;
      let closed = false;
      let descendantsDone = "notApplicable";
      try {
        await target.close();
        closed = true;
        exited = true;
        if (this.#browserInstance === target) {
          this.#browserInstance = null;
          this.#browserOwned = false;
          this.#instanceId = null;
        }
        if (typeof redis !== "undefined") redis.del(this.#redisKey()).catch(() => {});
      } catch (closeErr) {
        failed.push(`browser.close:${closeErr?.message ?? closeErr}`);
        let proc = null;
        try {
          proc = target.process?.();
        } catch {}
        if (proc && proc.pid) {
          const fallbackPool = new Map([[proc, { state: MBTProcPool.STATE.ACTIVE, detached: process.platform !== "win32", hasStdio: Boolean(proc.stdout || proc.stderr), pid: proc.pid }]]);
          const killedOk = await MBTProcPool.kill(proc, "SIGTERM", fallbackPool).catch(() => false);
          exited = Boolean(killedOk);
          closed = Boolean(killedOk);
          descendantsDone = Boolean(killedOk);
          if (killedOk && this.#browserInstance === target) {
            this.#browserInstance = null;
            this.#browserOwned = false;
            this.#instanceId = null;
            if (typeof redis !== "undefined") redis.del(this.#redisKey()).catch(() => {});
            failed.length = 0;
          }
        }
      }
      this.#closeFailed = failed.length > 0;
      if (!this.#closeFailed) {
        this.#recyclePending = false;
        this.#pendingCloseReason = null;
      }
      return Build_Settlement_Receipt({
        resource: "morpheus",
        instanceId,
        generation: gen,
        stopped: failed.length === 0,
        exited,
        closed,
        descendantsDone,
        registryCleared: this.#browserInstance !== target,
        failed
      });
    })().finally(() => {
      this.#closing = false;
      if (this.#closePromise === op) this.#closePromise = null;
      this.#notifyCloseGate();
    });
    this.#closePromise = op;
    return op;
  }
}

class MBTMath {
  static Jitter(base, variation) {
    return base + Math.floor(Math.random() * variation);
  }

  static Range(min, max) {
    return Math.floor(Math.random() * (max - min + 1) + min);
  }

  static Sample(array) {
    if (!Array.isArray(array) || array.length === 0) return undefined;
    return array[this.Range(0, array.length - 1)];
  }

  static Shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
}

class Ananke {
  static #locks = {
    config: new Metis("AOPS", getCore()),
    banList: new Metis("ABLT", getCore())
  };

  static syncLocksGen(activeGen) {
    this.#locks.config?.syncGen?.(activeGen);
    this.#locks.banList?.syncGen?.(activeGen);
  }

  static reset() {
    this.#locks.config?.emergencyReset(`HMR_Gen${this.#locks.config?._activeGen}`);
    this.#locks.banList?.emergencyReset(`HMR_Gen${this.#locks.banList?._activeGen}`);
    this.#locks = {
      config: new Metis("AOPS", getCore()),
      banList: new Metis("ABLT", getCore())
    };
  }

  static async parallel(items, fn, concurrency = 10) {
    const results = [];
    const executing = [];
    for (const item of items) {
      const p = Promise.resolve().then(() => fn(item));
      results.push(p);
      const e = p.then(() => executing.splice(executing.indexOf(e), 1));
      executing.push(e);
      if (executing.length >= concurrency) {
        await Promise.race(executing);
      }
    }
    return Promise.all(results);
  }

  static async obliterate(targetPath, maxAttempts = 3, delay = 500) {
    if (!targetPath) return true;
    try {
      await fsPromises.rm(targetPath, {
        recursive: true,
        force: true,
        maxRetries: Math.max(0, maxAttempts - 1),
        retryDelay: delay
      });
      return true;
    } catch (err) {
      Hades.E(`删除文件失败 [${targetPath}] (${err.code}):`, err);
      return false;
    }
  }

  static async replicateTree(source, dest, options = {}) {
    const { ignoreSet = new Set(), filterExtension = null } = options;
    const normalizedExt = filterExtension ? filterExtension.toLowerCase() : null;

    const cerberus = Cerberus.getInstance();
    await cerberus.throttle();

    try {
      await fsPromises.cp(source, dest, {
        recursive: true,
        force: true,
        preserveTimestamps: true,
        dereference: false,
        filter: (src) => {
          const entryName = path.basename(src);
          if (entryName === ".git" || ignoreSet.has(entryName)) return false;
          if (normalizedExt) {
            try {
              const stats = fs.lstatSync(src);
              if (stats.isDirectory()) return true;
              return entryName.toLowerCase().endsWith(normalizedExt);
            } catch {
              return false;
            }
          }
          return true;
        }
      });
      return true;
    } catch (error) {
      if (error.code === "ENOENT") return false;
      if (!["EEXIST", "EACCES", "EPERM"].includes(error.code)) {
        getCore().warn?.(`目录复制中断 (${source} -> ${dest}): ${error?.message ?? error}`);
      }
      return false;
    }
  }

  static async measure(target, format = false) {
    if (typeof target === "number") {
      if (!Number.isFinite(target) || target < 0) return "? B";
      if (target === 0) return "0 B";
      const k = 1024;
      const sizes = ["B", "KB", "MB", "GB", "TB"];
      const i = Math.floor(Math.log(target) / Math.log(k));
      const val = i === 0 ? target : parseFloat((target / Math.pow(k, Math.min(i, sizes.length - 1))).toFixed(1));
      return `${val} ${sizes[i || 0]}`;
    }

    if (typeof target === "string") {
      let totalSize = 0;
      const processDir = async (dir) => {
        try {
          const entries = await fsPromises.readdir(dir, { withFileTypes: true });
          const subDirs = entries.filter((e) => e.isDirectory()).map((e) => path.join(dir, e.name));
          const files = entries.filter((e) => e.isFile()).map((e) => path.join(dir, e.name));
          const sizes = await this.parallel(
            files,
            async (f) => {
              try {
                return (await fsPromises.stat(f)).size;
              } catch {
                return 0;
              }
            },
            20
          );

          totalSize += sizes.reduce((a, s) => a + s, 0);
          await this.parallel(subDirs, processDir, 10);
        } catch {}
      };

      await processDir(target);
      return format ? await this.measure(totalSize, true) : totalSize;
    }
    return 0;
  }

  static async Audit(targetPath, requireDir = true) {
    if (!targetPath) return false;
    try {
      const stats = await fsPromises.stat(targetPath);
      return requireDir ? stats.isDirectory() : true;
    } catch {
      return false;
    }
  }

  static async fileMD5(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash("md5");
      const stream = fs.createReadStream(filePath);
      stream.on("error", (err) => reject(err));
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("end", () => resolve(hash.digest("hex")));
    });
  }

  static async syncCoreFile(src, dest, options = {}) {
    const { checkMd5 = false, defer = null } = options;
    try {
      const srcStats = await fsPromises.stat(src);
      if (!srcStats.isFile()) return false;

      let destStats = null;
      try {
        destStats = await fsPromises.stat(dest);
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
      }

      const shouldCopy = !destStats || srcStats.size !== destStats.size || (checkMd5 && (await Ananke.fileMD5(src)) !== (await Ananke.fileMD5(dest)));

      if (shouldCopy) {
        if (defer?.max > (defer?.min ?? 0)) {
          const task = QuantumFlux(
            async () => {
              try {
                await fsPromises.mkdir(path.dirname(dest), { recursive: true });
                await fsPromises.copyFile(src, dest);
              } catch (e) {
                getCore().warn?.(`延迟拷贝失败: ${src} -> ${dest} (${e?.message ?? e})`);
              }
            },
            defer.min || 0,
            defer.max
          );
          task();
          return false;
        }

        await fsPromises.mkdir(path.dirname(dest), { recursive: true });
        await fsPromises.copyFile(src, dest);
        return true;
      }
      return false;
    } catch (err) {
      Hades.E(`同步文件失败 ${src} -> ${dest}:`, err);
      return false;
    }
  }

  static async writeText(filePath, content) {
    try {
      await fsPromises.mkdir(path.dirname(filePath), { recursive: true });
      await fsPromises.writeFile(filePath, content, "utf-8");
      return true;
    } catch (err) {
      Hades.E(`写入文件失败 ${filePath}:`, err);
      return false;
    }
  }

  static async stat(targetPath) {
    try {
      return await fsPromises.stat(targetPath);
    } catch (err) {
      return null;
    }
  }

  static async rename(oldPath, newPath) {
    await fsPromises.mkdir(path.dirname(newPath), { recursive: true });
    await fsPromises.rename(oldPath, newPath);
    return true;
  }

  static async mkdirs(dirPath) {
    try {
      await fsPromises.mkdir(dirPath, { recursive: true });
      return true;
    } catch (err) {
      return false;
    }
  }

  static #FilterCfg(data) {
    const allowedKeys = [
      "Repo_Ops",
      "PFL_Ops",
      "RenderScale",
      "Ai",
      "EasterEgg",
      "layout",
      "SR18_Ops",
      "Preempt",
      "PreemptKeys",
      "MihoyoSplash",
      "PanelMode",
      "PanelQuota",
      "PanelApiEnabled",
      "PanelApiHost",
      "PanelApiPort",
      "PanelApiMax",
      "PanelApiGames",
      "PanelPatchEnabled",
      "PanelAntiRepeatPerImage",
      "PanelAntiRepeatMin",
      "PanelAntiRepeatMax",
      "PanelApiRatioRepo",
      "PanelApiRatioCommunity",
      "PanelApiRatioRepository",
      "Takeover_Ops",
      "Weather_Enabled",
      "Weather_Pool_Mode",
      "Weather_Browser_Fallback",
      "Weather_Default_Units",
      "Weather_Request_Timeout_Ms",
      "Weather_Total_Budget_Ms",
      "Weather_Cache_TTL_S",
      "Weather_Geocode_TTL_S",
      "Weather_Snapshot_TTL_S",
      "Weather_Db_Cache_Enabled",
      "Weather_Cache_Max_Entries",
      "Weather_Cache_Payload_Max_Bytes",
      "Weather_Cmd_Cooldown_S",
      "Weather_Max_Concurrency",
      "Weather_Providers",
      "Cerberus_Max_Global",
      "Cerberus_Adaptive_Enabled",
      "Cerberus_Adaptive_Tick_Ms",
      "Cerberus_Disk_Floor_MB",
      "Cerberus_Outbox_Max_Age_Ms",
      "Cerberus_Store_Prune_Days"
    ];
    return Object.fromEntries(allowedKeys.filter((k) => Object.hasOwn(data ?? {}, k) || Object.hasOwn(DFC ?? {}, k)).map((k) => [k, data?.[k] ?? DFC[k]]));
  }

  static async #PersistCfg(configPath, data) {
    const dirPath = path.dirname(configPath);
    await fsPromises.mkdir(dirPath, { recursive: true });
    const filteredData = this.#FilterCfg(data);
    const yamlString = yaml.stringify(filteredData);
    await fsPromises.writeFile(configPath, yamlString, "utf8");
    return true;
  }

  static async loadingConfig(configPath, defaultConfig, logger = console) {
    const Hades = getHades(logger);
    if (typeof configPath !== "string") {
      return { ...defaultConfig };
    }

    return this.#locks.config.run(async () => {
      try {
        const content = await fsPromises.readFile(configPath, "utf8");
        const parsed = yaml.parse(content);
        if (parsed && typeof parsed === "object") {
          return Migrate_Legacy_Config({ ...defaultConfig, ...parsed }, parsed);
        }
        throw new Error(`配置文件 ${path.basename(configPath)} 不是合法的 YAML，读不出键值`);
      } catch (error) {
        if (error.code === "ENOENT") {
          try {
            await Ananke.#PersistCfg(configPath, defaultConfig);
          } catch (writeErr) {
            Hades.E("配置文件初始化失败:", writeErr);
          }
        }
        return { ...defaultConfig };
      }
    });
  }

  static async SaveConfig(configPath, data, logger = console) {
    const Hades = getHades(logger);
    return this.#locks.config.run(async () => {
      try {
        await Ananke.#PersistCfg(configPath, data);
        return true;
      } catch (error) {
        return false;
      }
    });
  }

  static async UpBanList(listPath, banListPayload, logger = console) {
    const Hades = getHades(logger);
    return this.#locks.banList.run(async () => {
      try {
        const dirPath = path.dirname(listPath);
        await fsPromises.mkdir(dirPath, { recursive: true });
        const jsonStr = JSON.stringify(banListPayload, null, 2);
        await fsPromises.writeFile(listPath, jsonStr, "utf8");
        return true;
      } catch (error) {
        Hades.E(`封禁列表写入失败:`, error);
        return false;
      }
    });
  }

  static #SnapshotLocks = new Metis("SyncSnapshot", getCore());

  static get SyncSnapshotPath() {
    return path.join(MiaoPluginMBT.Paths.OpsPath, "data", "sync_snapshot.json");
  }

  static async readSnapshot(logger = console) {
    const Hades = getHades(logger);
    try {
      const raw = await fsPromises.readFile(this.SyncSnapshotPath, "utf8");
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.entries) ? parsed : { gen: 0, writtenAt: 0, entries: [] };
    } catch (err) {
      if (err.code !== "ENOENT") Hades.E(`同步快照读取失败:`, err);
      return { gen: 0, writtenAt: 0, entries: [] };
    }
  }

  static async writeSnapshot(entries, logger = console) {
    const Hades = getHades(logger);
    return this.#SnapshotLocks.run(async () => {
      const payload = { gen: Moirai.currentGen, writtenAt: Date.now(), entries };
      try {
        await Ananke.mkdirs(path.dirname(this.SyncSnapshotPath));
        const tempPath = `${this.SyncSnapshotPath}.tmp`;
        await fsPromises.writeFile(tempPath, JSON.stringify(payload), "utf8");
        await fsPromises.rename(tempPath, this.SyncSnapshotPath);
        return true;
      } catch (err) {
        Hades.W(`同步快照写入失败: ${err.message}`);
        return false;
      }
    });
  }

  static async revokeSnapshot(logger = console) {
    return await Ananke.obliterate(this.SyncSnapshotPath).catch(() => false);
  }

  static async expungeSnapshot(entries, logger = console) {
    if (!Array.isArray(entries) || entries.length === 0) return 0;

    const roots = getCreTargets().map((dir) => path.resolve(dir).toLowerCase());
    const cerberus = Cerberus.getInstance();
    let cleanedCount = 0;

    for (const item of entries) {
      await cerberus.breath(cleanedCount);
      const absolute = item?.target;
      if (!absolute) continue;
      const normalized = path.resolve(absolute).toLowerCase();
      if (!roots.some((root) => normalized === root || normalized.startsWith(`${root}${path.sep}`))) continue;
      try {
        await fsPromises.unlink(absolute);
        cleanedCount++;
      } catch {}
    }
    return cleanedCount;
  }

  static async purge(targetDir, logger = console) {
    if (!targetDir) return 0;
    const Hades = getHades(logger);
    const snapshot = await this.readSnapshot(Hades);
    const normalizedRoot = path.resolve(targetDir).toLowerCase();
    const scoped = snapshot.entries.filter((item) => {
      const absolute = item?.target;
      if (!absolute) return false;
      const resolved = path.resolve(absolute).toLowerCase();
      return resolved === normalizedRoot || resolved.startsWith(`${normalizedRoot}${path.sep}`);
    });
    const cleaned = await this.expungeSnapshot(scoped, Hades);
    return cleaned;
  }

  static async dispatchSync(tasks, logger = console) {
    if (!tasks || tasks.length === 0) return { success: 0, fail: 0 };
    const Hades = getHades(logger);
    const worker = await HotModule.load("harma", { dirNames: Nomos.DirNames });
    try {
      const result = await worker.run("SYNC_BATCH", tasks);
      return result;
    } catch (err) {
      Hades?.E?.(`批量同步失败 (任务 ${tasks.length} 个):`, err);
      DocHub?.report?.(null, "Harma同步", err, `任务数: ${tasks?.length || 0}`, Hades).catch(() => {});
      return { success: 0, fail: tasks.length, error: err };
    }
  }

  static async readFile(targetPath, encoding = null) {
    try {
      return await fsPromises.readFile(targetPath, encoding);
    } catch (err) {
      if (err.code === "ENOENT") return null;
      throw err;
    }
  }

  static async readDir(targetPath) {
    try {
      return await fsPromises.readdir(targetPath, { withFileTypes: true });
    } catch (err) {
      if (err.code === "ENOENT") return [];
      Hades.W(`读取目录失败 ${targetPath}: ${err.message}`);
      return [];
    }
  }

  static async copyFile(src, dest) {
    try {
      await fsPromises.copyFile(src, dest);
      return true;
    } catch (err) {
      Hades.E(`复制文件失败 ${src} -> ${dest}:`, err);
      return false;
    }
  }

  static async HydrateJson(filePath, defaultVal = {}) {
    try {
      const content = await fsPromises.readFile(filePath, "utf-8");
      return JSON.parse(content);
    } catch (err) {
      if (err.code === "ENOENT") return defaultVal;
      throw err;
    }
  }

  static async FlushJson(filePath, data) {
    const dir = path.dirname(filePath);
    await fsPromises.mkdir(dir, { recursive: true });
    await fsPromises.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
    return true;
  }
}

class Nomos {
  static #REGISTRY = [
    [1, "Miao-Plugin-MBT", Repo1, "Main_Github_URL", "MountRepoPath", "GitFilePath", true],
    [2, "Miao-Plugin-MBT-2", Repo2, "Ass_Github_URL", "MountRepoPath2", "GitFilePath2"],
    [3, "Miao-Plugin-MBT-3", Repo3, "Ass2_Github_URL", "MountRepoPath3", "GitFilePath3"],
    [4, "Miao-Plugin-MBT-4", Repo4, "Ass3_Github_URL", "MountRepoPath4", "GitFilePath4", false, ["zzz", "waves"]],
    [5, "Genshin-CR-Repos", Repo5, "Ass4_Github_URL", "MountRepoPath5", "GitFilePath5", false, null, ["SR18"]],
    [6, "StarRail-CR-Repos", Repo6, "Ass5_Github_URL", "MountRepoPath6", "GitFilePath6", false, null, ["SR18"]]
  ].map(([id, key, name, configKey, pathKey, gitKey, required, dependencies, tags]) => ({
    id, key, name, configKey, pathKey, gitKey,
    ...(required ? { required } : {}),
    ...(dependencies ? { dependencies } : {}),
    ...(tags ? { tags } : {})
  }));

  static DepState(context = {}, dep) {
    return !!context[{ zzz: "zIn", waves: "wIn" }[dep] ?? `${dep}Installed`];
  }

  static PathKey(storageKey, pathsMap) {
    const repo = this.#REGISTRY.find((r) => r.key === storageKey);
    return repo ? pathsMap[repo.pathKey] : null;
  }

  static ActiveScope(config, context = {}, options = {}) {
    return this.#REGISTRY.filter((repo) => {
      if (repo.required) return true;

      const url = config[repo.configKey] || DFC[repo.configKey];
      if (!url) return false;
      if (repo.dependencies) {
        const hasDep = repo.dependencies.some((dep) => this.DepState(context, dep));
        if (!hasDep) return false;
      }

      if (repo.tags?.includes("SR18")) {
        if (options.ignoreSR18) return true;
        return !!config.SR18_Ops;
      }

      return true;
    });
  }

  static ScanQueue(pathsMap, config, context, options = {}) {
    const activeRepos = this.ActiveScope(config, context, options);
    return activeRepos.map((repo) => ({
      num: repo.id,
      name: repo.name,
      path: pathsMap[repo.pathKey],
      gitPath: pathsMap[repo.gitKey]
    }));
  }

  static ReliefScope(preferredKey, pathsMap, config, context) {
    const activeRepos = this.ActiveScope(config, context);
    const scope = [];

    const prefRepo = activeRepos.find((r) => r.key === preferredKey);
    if (prefRepo) {
      scope.push({
        path: pathsMap[prefRepo.pathKey],
        num: prefRepo.id,
        name: prefRepo.name
      });
    }

    activeRepos.forEach((repo) => {
      if (repo.key !== preferredKey) {
        scope.push({
          path: pathsMap[repo.pathKey],
          num: repo.id,
          name: repo.name
        });
      }
    });

    return scope;
  }

  static MetaNum(id) {
    return this.#REGISTRY.find((r) => r.id === id);
  }

  static getRepoUrl(id, config) {
    const meta = this.MetaNum(id);
    if (!meta) return null;
    return config?.[meta.configKey] || DFC[meta.configKey];
  }

  static AllRepoPaths(pathsMap) {
    return this.#REGISTRY.map((r) => pathsMap[r.pathKey]).filter(Boolean);
  }

  static async getContext() {
    const pluginsDir = path.join(process.cwd(), "plugins");
    const check = async (name) => {
      try {
        const stats = await fsPromises.stat(path.join(pluginsDir, name));
        return stats.isDirectory();
      } catch {
        return false;
      }
    };
    return {
      miaoInstalled: await check("miao-plugin"),
      zIn: await check("ZZZ-Plugin"),
      wIn: await check("waves-plugin")
    };
  }

  static getHostEnv() {
    let yzVer = "Unknown";
    try {
      const pkgPath = path.join(process.cwd(), "package.json");
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
        const name =
          pkg.name
            ?.split("-")
            .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
            .join("-") ?? "Yunzai";
        yzVer = `${name} ${pkg.version || ""}`.trim() || "Unknown";
      }
    } catch (e) {}
    return {
      nodever: process.version,
      platform: os.platform(),
      yzVer
    };
  }

  static async getRepoStatus(repoPath) {
    try {
      const headPath = path.join(repoPath, ".git", "HEAD");
      const headContent = await fsPromises.readFile(headPath, "utf-8");
      const trimmed = headContent.trim();
      if (trimmed.startsWith("ref: ")) {
        const branch = trimmed.split("/").pop();
        const refPath = path.join(repoPath, ".git", trimmed.substring(5));
        const sha = (await fsPromises.readFile(refPath, "utf-8")).trim();
        return { sha, branch, isDetached: false };
      } else {
        return { sha: trimmed, branch: "HEAD", isDetached: true };
      }
    } catch (e) {
      try {
        const res = await MBTPipeControl("git", ["rev-parse", "HEAD"], { cwd: repoPath });
        return { sha: res.stdout.trim(), branch: "unknown", isDetached: true };
      } catch (err) {
        return { sha: "unknown", branch: "unknown", isDetached: true };
      }
    }
  }

  static async getRepoLog(repoPath, count = 1) {
    try {
      const res = await MBTPipeControl("git", ["log", `-${count}`, "--pretty=format:%H %s"], { cwd: repoPath });
      return res.stdout
        .trim()
        .split("\n")
        .map((line) => {
          const [hash, ...msg] = line.split(" ");
          return { hash, message: msg.join(" ") };
        });
    } catch {
      return [];
    }
  }

  static ModuleRepoAC(pathsMap, config, context) {
    return this.ScanQueue(pathsMap, config, context, { ignoreSR18: true });
  }

  static async ModuleOps(repoPath, gameKey, action) {
    if (!repoPath || !gameKey) return false;

    const meta = this.Universe?.[gameKey];
    if (!meta?.dirName) return false;

    const gitDir = path.join(repoPath, ".git");
    if (!(await Ananke.Audit(gitDir))) return false;

    const normalized = `${meta.dirName.replace(/\/+$/, "")}/`;

    const shouldEnable = action === "enable" ? true : action === "disable" ? false : !!(await this.getContext())?.[`${gameKey}Installed`];

    const ok = shouldEnable ? await this.PackOps(repoPath, [normalized], null) : await this.PackOps(repoPath, null, [normalized]);

    return ok;
  }

  static async PackOps(repositoryPath, unbanList, banList) {
    const excludePath = path.join(repositoryPath, ".git", "info", "exclude");
    try {
      let content = "";
      try {
        content = await fsPromises.readFile(excludePath, "utf-8");
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
      }

      const lines = content
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const newLines = new Set(lines);

      if (unbanList) unbanList.forEach((item) => newLines.delete(item));
      if (banList) banList.forEach((item) => newLines.add(item));

      await Ananke.writeText(excludePath, Array.from(newLines).join("\n"));
      return true;
    } catch (err) {
      return false;
    }
  }

  static ResolveCharTarget(relativePath, pathsMap) {
    if (!relativePath) return null;
    const normPath = toPosix(relativePath);
    const parts = normPath.split("/");
    if (parts.length < 3) return null;
    const [sourceDir, charName, ...fileParts] = parts;
    const { SourceDir, Target } = pathsMap;
    if (!SourceDir || !Target) return null;
    const Target_Map = {
      [SourceDir.gs]: Target.MiaoCRE,
      [SourceDir.sr]: Target.MiaoCRE,
      [SourceDir.zzz]: Target.ZZZCRE,
      [SourceDir.waves]: Target.WavesCRE
    };

    const targetBase = Target_Map[sourceDir];
    if (targetBase) {
      return path.join(targetBase, charName, ...fileParts);
    }
    return null;
  }

  static IsMiaoTarget(targetPath, pathsMap) {
    const miaoBase = pathsMap?.Target?.MiaoCRE;
    if (!targetPath || !miaoBase) return false;
    const normalized = path.resolve(targetPath).toLowerCase();
    const base = path.resolve(miaoBase).toLowerCase();
    return normalized === base || normalized.startsWith(`${base}${path.sep}`);
  }

  static get Universe() {
    return Object.fromEntries(
      Nomos_Universe_Rows.map(([key, name, dirName, plugin, sortOrders, elemMap]) => [
        key, { name, key, dirName, sortOrders, elemMap, pluginPath: path.join(YzPath, "plugins", plugin) }
      ])
    );
  }

  static MatchGame(inputName) {
    return Object.values(this.Universe).find((m) => m.name === inputName || m.key === inputName) ?? null;
  }

  static get DirNames() {
    return Object.values(this.Universe).map((u) => u.dirName);
  }

  static TemplateRoutes = Object.fromEntries(
    [
      ["comm_list.html", "community"],
      ["comm_ops.html", "community"],
      ["error_report.html", ""],
      ["help.html", "help"],
      ["core_repo_download.html", "sync"],
      ["download.html", "sync"],
      ["speedtest.html", "sync"],
      ["update.html", "sync"],
      ["banlist.html", "filter"],
      ["visualize.html", "filter"],
      ["galleryrmap.html", "tools"],
      ["git_event_switch.html", "tools"],
      ["git_notice.html", "tools"],
      ["git_push_list.html", "tools"],
      ["push_help.html", "help"],
      ["search_helper.html", "tools"],
      ["setpanel.html", "tools"],
      ["status.html", "tools"],
      ["stock_detail.html", "tools"],
      ["stock_help.html", "help"],
      ["stock_market.html", "tools"],
      ["stock_watch.html", "tools"],
      ["weather.html", "tools"],
      ["aphrodite_help.html", "help"],
      ["aphrodite_gallery.html", "tools"]
    ].map(([name, localSubPath]) => [name, { localSubPath }])
  );

  static async resolveTemplatePath(tplName) {
    const normalized = String(tplName || "")
      .replace(/\\/g, "/")
      .trim()
      .replace(/^\/+/, "");
    if (!normalized) {
      return { success: false, data: null, error: new Error("模板名称为空，请填写形如 tools/status.html 的模板路径") };
    }
    const baseName = normalized.split("/").pop();
    if (!this.TemplateRoutes[baseName]) {
      return { success: false, data: null, error: new Error(`未知模板：${normalized}；可用模板为 ${Object.keys(this.TemplateRoutes).join("、")}`) };
    }

    const searchRoots = [];
    if (this.isDeployed) searchRoots.push(path.join(MiaoPluginMBT.Paths.OpsPath, "resources", "html"));
    searchRoots.push(path.join(__dirname, "CowCoo", "resources", "html"));
    searchRoots.push(path.join(this.ResPoolDir, "resources", "html"));

    for (const root of searchRoots) {
      const candidate = path.join(root, ...normalized.split("/"));
      try {
        const content = await Ananke.readFile(candidate, "utf-8");
        if (content) return { success: true, data: content, path: candidate };
      } catch (err) {}
    }

    return {
      success: false,
      data: null,
      error: new Error(`模板未找到：${normalized}；已查找的目录为 ${searchRoots.join("、")}`)
    };
  }

  static async getTemplate(filename) {
    const route = this.TemplateRoutes[filename];
    if (!route) return { success: false, data: null, error: new Error("未知模板") };
    const tplName = route.localSubPath ? `${route.localSubPath}/${filename}` : filename;
    return await this.resolveTemplatePath(tplName);
  }

  static #_poolCache = new Map();
  static #_POOL_TTL = 1209600;
  static #_configCache = new Map();
  static #_CONFIG_TTL = 7 * 24 * 60 * 60;

  static #_cacheGet(map, key) {
    const entry = map.get(key);
    if (entry && Date.now() < entry.exp) return entry.val;
    map.delete(key);
    return null;
  }

  static #_cacheSet(map, key, val, ttlSeconds) {
    map.set(key, { val, exp: Date.now() + ttlSeconds * 1000 });
  }

  static #Pool_Config = {
    UA_Pool: { path: "uaPool", cacheKey: "Pool:UA_Pool" },
    RepoPool: { path: "voiceRepos", cacheKey: "Pool:RepoPool" }
  };

  static #UA_Platform_Alias = {
    windows: "windows",
    win: "windows",
    win32: "windows",
    win64: "windows",
    linux: "linux",
    ubuntu: "linux",
    debian: "linux",
    mac: "macos",
    macos: "macos",
    osx: "macos",
    darwin: "macos",
    android: "android",
    ios: "ios",
    iphone: "ios",
    ipad: "ios",
    ipados: "ios"
  };

  static #Resolve_Platform(name) {
    const key = String(name ?? "").trim().toLowerCase();
    return key ? this.#UA_Platform_Alias[key] || "" : "";
  }

  static #Clean_List(value) {
    const items = Array.isArray(value) ? value : [];
    const list = items.map((item) => (typeof item === "string" ? item.trim().replace(/^`+|`+$/g, "") : String(item?.repo ?? "").trim())).filter((item) => !!item);
    return Array.from(new Set(list));
  }

  static #Build_Pool(parsed) {
    const source = Array.isArray(parsed) ? { shared: parsed } : parsed || {};
    const platforms = {};
    const bucket = source.platforms && typeof source.platforms === "object" ? source.platforms : {};
    for (const [name, value] of Object.entries(bucket)) {
      const key = this.#Resolve_Platform(name);
      const list = this.#Clean_List(value);
      if (key && list.length > 0) platforms[key] = list;
    }
    let list = this.#Clean_List(source.shared);
    if (list.length === 0) {
      for (const value of Object.values(platforms)) list = list.concat(value);
      list = Array.from(new Set(list));
    }
    return { list, platforms };
  }

  static async CleanDataPool(type, Hades = null, options = {}) {
    const { randomUA = false, platform = "" } = options;
    const config = this.#Pool_Config[type];
    if (!config) return randomUA ? null : [];
    const H = Hades || Silent_Hades;
    let pool = this.#_cacheGet(this.#_poolCache, config.cacheKey);
    if (!pool || !Array.isArray(pool.list) || pool.list.length === 0) {
      const raw = await this.getCRPData(config.path, Hades || console);
      if (!raw) return randomUA ? null : [];
      let parsed = null;
      try {
        parsed = JSON.parse(typeof raw === "string" ? raw.trim() : raw);
      } catch (e) {
        H.E(`JSON解析失败:`, e);
      }
      pool = this.#Build_Pool(parsed);
      if (pool.list.length === 0) return randomUA ? null : [];
      this.#_cacheSet(this.#_poolCache, config.cacheKey, pool, this.#_POOL_TTL);
    }
    const bucket = pool.platforms[this.#Resolve_Platform(platform)];
    const list = Array.isArray(bucket) && bucket.length > 0 ? bucket : pool.list;
    return randomUA ? list[MBTMath.Range(0, list.length - 1)] : list;
  }

  static async getOracleConfig(Hades = null) {
    const cacheKey = "Config:Oracle";
    const cached = this.#_cacheGet(this.#_configCache, cacheKey);
    if (cached) return JSON.parse(cached);

    const raw = await this.getCRPData("prompt", Hades || console);

    if (raw) {
      try {
        const config = JSON.parse(raw);
        this.#_cacheSet(this.#_configCache, cacheKey, raw, this.#_CONFIG_TTL);
        return config;
      } catch (e) {
        if (Hades?.W) Hades.W(`提示词解析失败: ${e?.message ?? e}`);
      }
    }

    return null;
  }

  static async getDiagnosisConfig(Hades = null) {
    const cacheKey = "Config:Diagnosis";
    const cached = this.#_cacheGet(this.#_configCache, cacheKey);
    if (cached) return JSON.parse(cached);

    const raw = await this.getCRPData("diagnosis", Hades || console);
    if (raw) {
      try {
        const config = JSON.parse(raw);
        this.#_cacheSet(this.#_configCache, cacheKey, raw, this.#_CONFIG_TTL);
        return config;
      } catch {}
    }

    return null;
  }

  static async getOraclePrompt(Hades = null) {
    const config = await this.getOracleConfig(Hades);
    return config?.ai_config?.prompt?.system || "";
  }

  static #_crppLastPull = 0;
  static #_crppPullGap = 3600000;
  static #_crppRepoUrl = "https://gitcode.com/GuGuNiu/CowCooResPool.git";
  static #_crppJob = null;
  static ResPoolLock = new Metis("ResPool", getCore());

  static #emitProgress(onProgress, stage, percent, detail = "") {
    if (typeof onProgress === "function") {
      try {
        onProgress({ stage, progress: percent, detail, timestamp: Date.now() });
      } catch {}
    }
  }

  static get ResPoolDir() {
    return path.join(MiaoPluginMBT.Paths.YzPath, "temp", "CowCoo", "Network", "CowCooResPool");
  }

  static #Runtime_Required_Files = [
    "modules/infra/Hades.js",
    "modules/infra/Nyx.js",
    "modules/infra/Tianshu.js",
    "modules/infra/Fault_Rules.js",
    "modules/adapter/Docker.js",
    "modules/adapter/Protocol.js",
    "modules/agents/Agents.js",
    "modules/agents/Providers.js",
    "modules/agents/Sentinel.js",
    "modules/agents/diagnostic/DocHub.js",
    "modules/agents/diagnostic/ErrDoc.js",
    "modules/agents/diagnostic/Diagnosis.json",
    "modules/agents/rule/Prompt.json",
    "modules/agents/rule/mT7uJ4iRMw.json",
    "modules/agents/rule/MpXRwUk-.json",
    "modules/agents/rule/4EdU-k2ATnEE.json",
    "modules/agents/rule/Ca5aoPWxOq8.json",
    "data/CA-MBT.json",
    "data/UA_Pool.json",
    "data/Voice_Repos.json"
  ];

  static get isDeployed() {
    return this.isRuntimeReady(MiaoPluginMBT.Paths.OpsPath);
  }

  static isRuntimeReady(targetDir = this.ResPoolDir) {
    return this.#Runtime_Required_Files.every((relativePath) => {
      try {
        return fs.statSync(path.join(targetDir, relativePath)).isFile();
      } catch {
        return false;
      }
    });
  }

  static get PanelMode() {
    return MiaoPluginMBT.PanelMode;
  }

  static LDF() {
    const dataDir = path.join(MiaoPluginMBT.Paths.OpsPath, "data");
    let moved = 0;
    for (const [legacyName, nextName] of Object.entries(Legacy_Data_File_Map)) {
      const legacyPath = path.join(dataDir, legacyName);
      const nextPath = path.join(dataDir, nextName);
      if (!fs.existsSync(legacyPath)) continue;
      if (fs.existsSync(nextPath)) continue;
      try {
        fs.renameSync(legacyPath, nextPath);
        moved++;
      } catch {}
    }
    return moved;
  }

  static get ResPoolGitDir() {
    return path.join(this.ResPoolDir, ".git");
  }

  static get ResPoolLockPath() {
    return path.join(this.ResPoolGitDir, "index.lock");
  }

  static hasResPoolLocal(targetDir = this.ResPoolDir) {
    const gitDir = path.join(targetDir, ".git");
    if (!fs.existsSync(gitDir)) return false;

    if (!["HEAD", "config"].every((f) => fs.existsSync(path.join(gitDir, f)))) return false;

    const indexLockPath = path.join(gitDir, "index.lock");
    if (fs.existsSync(indexLockPath)) {
      try {
        fs.rmSync(indexLockPath, { force: true });
      } catch {}
      if (fs.existsSync(indexLockPath)) return false;
    }

    return true;
  }

  static isResPoolBusy(targetDir = this.ResPoolDir) {
    const gitDir = path.join(targetDir, ".git");
    if (!fs.existsSync(gitDir)) return false;
    if (this.hasResPoolLocal(targetDir)) return false;

    return ["shallow.lock", "index.lock"].some((m) => fs.existsSync(path.join(gitDir, m)));
  }

  static warmupResPool(logger = console) {
    this.#queueResPool({ force: true, logger }).catch(() => {});
  }

  static async ensureCRP(options = {}) {
    const { force = false, logger = console, useLocal = false, busyWaitMs = 30000, onProgress = null } = options;
    const targetDir = this.ResPoolDir;
    if (this.isDeployed) return targetDir;
    const Hades = getHades(logger);

    this.#emitProgress(onProgress, "init", 0, "开始初始化前置库");
    if (this.isResPoolBusy(targetDir)) {
      this.#emitProgress(onProgress, "wait", 5, "等待前置库释放占用");
      const startWait = Date.now();
      while (this.isResPoolBusy(targetDir) && Date.now() - startWait < busyWaitMs) {
        await new Promise((r) => setTimeout(r, 500));
      }
      if (this.isResPoolBusy(targetDir)) {
        this.#emitProgress(onProgress, "wait_timeout", 10, "等待超时，将强制清理");
      } else {
        this.#emitProgress(onProgress, "wait_done", 10, "前置库已释放");
      }
    } else {
      this.#emitProgress(onProgress, "check", 10, "前置库未被占用");
    }

    const hasLocal = this.hasResPoolLocal(targetDir);
    if (!force && hasLocal && Date.now() - this.#_crppLastPull < this.#_crppPullGap) {
      return targetDir;
    }

    if (useLocal && hasLocal && !force) {
      this.#queueResPool({ force, logger }).catch(() => {});
      return targetDir;
    }

    return await this.#queueResPool({ force, logger, onProgress });
  }

  static #File_Map = {
    prompt: "modules/agents/rule/Prompt.json",
    diagnosis: "modules/agents/diagnostic/Diagnosis.json",
    proxyNodes: "data/CA-MBT.json",
    uaPool: "data/UA_Pool.json",
    voiceRepos: "data/Voice_Repos.json"
  };

  static async readResPoolData(relativePath, options = {}) {
    const { logger = console, encoding = "utf-8", busyWaitMs = 30000 } = options;
    try {
      if (!this.isDeployed) {
        const repoDir = await this.ensureCRP({ force: false, useLocal: true, logger, busyWaitMs });
        if (!repoDir) return null;
        return Ananke.readFile(path.join(repoDir, relativePath), encoding);
      }
      return Ananke.readFile(path.join(MiaoPluginMBT.Paths.OpsPath, relativePath), encoding);
    } catch (err) {
      return null;
    }
  }

  static getResPoolMapPath(key) {
    return this.#File_Map[key] ?? key;
  }

  static async getCRPData(key, logger) {
    return this.readResPoolData(this.getResPoolMapPath(key), { logger });
  }

  static async getCRPRootPath(logger = console) {
    try {
      if (this.isDeployed) {
        return toFileUrl(path.join(MiaoPluginMBT.Paths.OpsPath, "resources") + "/");
      }
      const result = await this.ensureCRP({ useLocal: true, logger });
      if (result) return toFileUrl(path.join(result, "resources") + "/");
      return "";
    } catch {
      return "";
    }
  }

  static #queueResPool(options = {}) {
    const { force = false, logger = console, timeout = 60000, onProgress = null } = options;

    if (this.#_crppJob) return this.#_crppJob;

    let timeoutTimer = null;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutTimer = setTimeout(() => reject(new Error("前置库同步超时")), timeout);
    });
    const job = Promise.race([this.syncResPool({ force, logger, onProgress }), timeoutPromise]).finally(
      () => {
        if (timeoutTimer) {
          clearTimeout(timeoutTimer);
          timeoutTimer = null;
        }
        if (this.#_crppJob === originalJob) this.#_crppJob = null;
      }
    );
    const originalJob = job;
    this.#_crppJob = job;
    return job;
  }

  static async syncResPool(options = {}) {
    const { force = false, logger = console, onProgress = null } = options;
    const Hades = getHades(logger);
    const targetDir = this.ResPoolDir;
    const gitDir = this.ResPoolGitDir;
    const lockPath = this.ResPoolLockPath;

    const dropDir = () => {
      if (!fs.existsSync(targetDir)) {
        return true;
      }
      for (let i = 0; i < 3; i++) {
        try {
          fs.rmSync(targetDir, { recursive: true, force: true, maxRetries: 15, retryDelay: 500 });
        } catch {}
        if (!fs.existsSync(targetDir)) {
          return true;
        }
      }
      return !fs.existsSync(targetDir);
    };

    const doClone = async (signal) => {
      this.#emitProgress(onProgress, "clone_start", 20, "开始克隆前置库");
      const cloneProgress = (data) => {
        const str = data.toString();
        const match = str.match(/Receiving objects:\s+(\d+)%/);
        if (match) {
          const percent = parseInt(match[1], 10);
          const mappedProgress = 20 + Math.floor(percent * 0.6);
          this.#emitProgress(onProgress, "clone_progress", mappedProgress, `克隆中: ${percent}%`);
        }
      };
      await MBTPipeControl(
        "git",
        ["clone", "--template=", "--depth=1", "--single-branch", "-b", "master", this.#_crppRepoUrl, targetDir],
        { cwd: path.dirname(targetDir), Rid: "CRP", caDisabled: true, signal, gitConfigs: ["gc.auto=0"] },
        60000, null, cloneProgress, null, null, null
      );
      this.#emitProgress(onProgress, "clone_done", 80, "克隆完成");
    };

    const isRepoComplete = () => ["HEAD", "config"].every((f) => fs.existsSync(path.join(gitDir, f)));

    const gitDirExists = fs.existsSync(gitDir);
    const repoComplete = gitDirExists && isRepoComplete();

    if (!gitDirExists || !repoComplete) {
      await Ananke.mkdirs(path.dirname(targetDir));
      try {
        await this.ResPoolLock.run(
          async (signal) => {
            const gitNowComplete = fs.existsSync(path.join(targetDir, ".git")) && isRepoComplete();
            if (gitNowComplete) {
              return;
            }
            if (!dropDir()) {
              throw new Error(`前置库目录删不掉，还有东西占着：${targetDir}`);
            }
            const clearLocks = () => {
              ["index.lock", "shallow.lock", "HEAD.lock"].forEach((lock) => {
                const lp = path.join(gitDir, lock);
                try {
                  if (fs.existsSync(lp)) fs.rmSync(lp, { force: true, maxRetries: 5, retryDelay: 200 });
                } catch {}
              });
            };
            clearLocks();
            await doClone(signal);
          },
          { id: "CRP:Clone", ttl: 70000, wait: 70000 }
        );
        this.#_crppLastPull = Date.now();
        return targetDir;
      } catch {
        return null;
      }
    }

    if (!force && Date.now() - this.#_crppLastPull < this.#_crppPullGap) {
      return targetDir;
    }

    this.#emitProgress(onProgress, "update_start", 20, "开始更新前置库");
    try {
      await this.ResPoolLock.run(
        async (signal) => {
          this.#emitProgress(onProgress, "update_lock", 25, "获取更新锁");
          const clrLock = () =>
            [lockPath, path.join(gitDir, "HEAD.lock")].every((lp) => {
              try {
                if (fs.existsSync(lp)) fs.rmSync(lp, { force: true, maxRetries: 3, retryDelay: 100 });
              } catch {}
              return !fs.existsSync(lp);
            });

          if (!clrLock()) {
            throw new Error(`前置库的 Git 锁文件删不掉：${lockPath}`);
          }

          const syncByReset = async () => {
            this.#emitProgress(onProgress, "update_fetch", 40, "获取远程更新");
            if (!clrLock()) throw new Error(`重置前 Git 锁文件还是删不掉：${lockPath}`);
            const fetchArgs = isShallowRepo(targetDir) ? ["fetch", "--depth=1", "origin"] : ["fetch", "origin"];
            await MBTPipeControl("git", fetchArgs, { cwd: targetDir, Rid: "CRP", caDisabled: true, signal, gitConfigs: ["gc.auto=0"] }, 30_000);
            this.#emitProgress(onProgress, "update_reset", 60, "重置到最新版本");
            await MBTPipeControl("git", ["reset", "--hard", "origin/master"], { cwd: targetDir, Rid: "CRP", caDisabled: true, signal, gitConfigs: ["gc.auto=0"] }, 10000);
          };

          try {
            this.#emitProgress(onProgress, "update_pull", 50, "尝试拉取更新");
            await MBTPipeControl("git", ["pull", "origin", "master", "--ff-only"], { cwd: targetDir, Rid: "CRP", caDisabled: true, signal, gitConfigs: ["gc.auto=0"] }, 30_000);
            this.#emitProgress(onProgress, "update_done", 80, "更新完成");
          } catch {
            this.#emitProgress(onProgress, "update_fallback", 55, "拉取失败");
            await syncByReset();
            this.#emitProgress(onProgress, "update_done", 80, "强制重置完成");
          }
        },
        { id: "CRP:Pull", ttl: 60000, wait: 60000 }
      );
      this.#_crppLastPull = Date.now();
    } catch {
      this.#emitProgress(onProgress, "degraded", 80, "拉取失败");
    }
    this.#emitProgress(onProgress, "complete", 100, "前置库准备完成");
    return targetDir;
  }
}

class MiaoPluginMBT extends plugin {
  static InitPromise = null;
  static _bootCtrl = null;
  static _trap = null;
  static #pendingInit = null;
  static #pendingTeardown = null;
  static #teardownDone = false;
  static #lifecycleFallback = "uninitialized";
  static #lifecycleListeners = { shutdown: null, reload: null };
  static MBTProcc = new MBTProcPool(HadesEntry());

  static MBTConfig = {};
  static Version = Version;
  static get ConfigView() {
    if (!MiaoPluginMBT.#configView || MiaoPluginMBT.#configViewSource !== MiaoPluginMBT.MBTConfig) {
      MiaoPluginMBT.#configViewSource = MiaoPluginMBT.MBTConfig;
      MiaoPluginMBT.#configView = new Proxy(MiaoPluginMBT.MBTConfig, {
        set() {
          return false;
        },
        deleteProperty() {
          return false;
        }
      });
    }
    return MiaoPluginMBT.#configView;
  }
  static #configView = null;
  static #configViewSource = null;
  static _MetaCache = Object.freeze([]);
  static _AliasData = null;
  static _wavesRoleDataMap = null;
  static HousekeepingDone = false;
  static LifecycleStates = Object.freeze({
    UNINITIALIZED: "uninitialized",
    INITIALIZING: "initializing",
    READY: "ready",
    TEARING_DOWN: "tearing_down"
  });
  static get LifecycleState() {
    return MiaoPluginMBT._getLifecycleState();
  }
  static get BootStrap() {
    return MiaoPluginMBT._getLifecycleState() === MiaoPluginMBT.LifecycleStates.READY;
  }
  static get BootLock() {
    const state = MiaoPluginMBT._getLifecycleState();
    return state === MiaoPluginMBT.LifecycleStates.INITIALIZING || state === MiaoPluginMBT.LifecycleStates.TEARING_DOWN;
  }
  static get _isInitializing() {
    return MiaoPluginMBT._getLifecycleState() === MiaoPluginMBT.LifecycleStates.INITIALIZING;
  }
  static MetaMutex = new Metis("Meta", getCore());
  static GitMutex = new Metis("GitOps", getCore(), { perId: true });
  static InstallMutex = new Metis("NPM", getCore());
  static RenderMutex = new Metis("PPTR", getCore(), { perId: true });
  static CleanMutex = new Metis("Clean", getCore());
  static get _SecTagsCache() {
    return (FilterMod ?? _FilterStub).secTagsCache;
  }
  static get _userBanSet() {
    return (FilterMod ?? _FilterStub).userBanSet;
  }
  static get _activeBanSet() {
    return (FilterMod ?? _FilterStub).activeBanSet;
  }

  static _getBootCtrl() {
    return MiaoPluginMBT._bootCtrl;
  }

  static _getLifecycleState() {
    return MiaoPluginMBT._getBootCtrl()?.state ?? MiaoPluginMBT.#lifecycleFallback;
  }

  static _applyLifecycleState(nextState) {
    const bootCtrl = MiaoPluginMBT._getBootCtrl();
    if (bootCtrl) bootCtrl.state = nextState;
    else MiaoPluginMBT.#lifecycleFallback = nextState;
  }

  static _transitionState(nextState, allowedFrom, reason = "") {
    const currentState = MiaoPluginMBT._getLifecycleState();
    if (!allowedFrom.includes(currentState)) {
      throw new Error(`状态接不上：${currentState} 不能直接走到 ${nextState}${reason ? `（${reason}）` : ""}`);
    }
    MiaoPluginMBT._applyLifecycleState(nextState);
    return nextState;
  }

  static async GenerateList(data, logger = console) {
    const mod = FilterMod ?? (await FilterModule()) ?? _FilterStub;
    const config = MiaoPluginMBT.MBTConfig || DFC;
    mod.Compute(data ?? MiaoPluginMBT._MetaCache ?? [], config, logger);
    await mod.ApplyBans();
  }

  static _FatigueMap = new Map();
  static _busyMap = new Map();
  static grabNode(name) {
    this._busyMap.set(name, (this._busyMap.get(name) || 0) + 1);
  }
  static freeNode(name) {
    const c = this._busyMap.get(name) || 0;
    c <= 1 ? this._busyMap.delete(name) : this._busyMap.set(name, c - 1);
  }
  static #TopoMap = new Map();
  static _BenchNode(nodeName) {
    const cooldownTime = MBTMath.Range(60000, 180000);
    this._FatigueMap.set(nodeName, Date.now() + cooldownTime);
  }

  static _PruneFatigue(allNodes) {
    const now = Date.now();
    for (const [name, expireTime] of this._FatigueMap) {
      if (now > expireTime) this._FatigueMap.delete(name);
    }
    const freshNodes = allNodes.filter((n) => !this._FatigueMap.has(n.name));
    if (freshNodes.length === 0) return allNodes;
    return freshNodes;
  }

  static ToImgSeg(input, options = {}) {
    if (!input) return null;
    const { audit = false, fallbackText = null } = options;
    if (Buffer.isBuffer(input)) return segment.image(toBase64Url(input));
    if (typeof input === "string") {
      if (input.startsWith("http://") || input.startsWith("https://") || input.startsWith("file://") || input.startsWith("base64://")) {
        return segment.image(input);
      }
      if (path.isAbsolute(input)) {
        if (audit && !fs.existsSync(input)) {
          return fallbackText ? { type: "text", text: fallbackText } : null;
        }
        try {
          const buffer = fs.readFileSync(input);
          return segment.image(toBase64Url(buffer));
        } catch {
          return segment.image(toFileUrl(input));
        }
      }
      return segment.image(input);
    }
    return segment.image(input);
  }

  static async ReplyImg(e, input, fallbackText = "", logger = null) {
    const Hades = getHades(logger);
    let imgSeg = null;
    try {
      imgSeg = MiaoPluginMBT.ToImgSeg(input);
      if (!imgSeg) return false;
      const sendResult = await Pheme.send(e, imgSeg);
      if (sendResult === false) throw new Error("图片发送失败");
      return true;
    } catch (sendErr) {
      if (typeof input === "string" && !input.startsWith("http") && path.isAbsolute(input)) {
        try {
          const buffer = fs.readFileSync(input);
          const retryResult = await Pheme.send(e, segment.image(toBase64Url(buffer)));
          if (retryResult === false) throw new Error("Base64 重试投递失败");
          return true;
        } catch (retryErr) {
          Hades.W?.(`Base64发送失败: ${retryErr?.message || "Retry_Fail"}`);
        }
      }
      if (fallbackText) {
        try {
          const fallbackResult = await Pheme.quote(e, fallbackText);
          if (fallbackResult !== false) return true;
        } catch {}
      }
      return false;
    }
  }

  static async _CtxPrep(logger = console) {
    const Hades = getHades(logger);
    try {
      DFC.RawProbeRepos = await MiaoPluginMBT.RawProbePool(Hades);
      const raw = await Nomos.getCRPData("proxyNodes", Hades);
      if (!raw) return false;

      let nodes;
      try {
        const p = JSON.parse(raw);
        nodes = Array.isArray(p) ? p : (p?.F2Pool ?? []);
      } catch {
        return false;
      }
      if (!nodes.length) return false;

      MiaoPluginMBT.#TopoMap.clear();
      const uiList = nodes.filter((n) => n?.ClonePrefix).map((node) => (MiaoPluginMBT.#TopoMap.set(node.ClonePrefix.trim().toLowerCase().replace(/\/$/, ""), node.priority), node));
      DFC.F2Pool = uiList;
      if (MiaoPluginMBT.MBTConfig) MiaoPluginMBT.MBTConfig.F2Pool = uiList;
      return true;
    } catch {}
    return false;
  }

  static _CheckCtx(targetUrl) {
    if (!targetUrl) return false;
    const lowerUrl = targetUrl.toLowerCase();
    if (/github(?:usercontent)?\.com/.test(lowerUrl) && !/proxy|mirror/.test(lowerUrl)) return true;
    const norm = (s) =>
      s
        .toLowerCase()
        .replace(/\/$/, "")
        .replace(/^http:/, "https:");
    const target = norm(lowerUrl);
    const host = (() => {
      try {
        return new URL(target).host;
      } catch {
        return null;
      }
    })();
    const match = (p) => {
      const np = norm(p);
      if (target.startsWith(np)) return true;
      if (!host) return false;
      try {
        return new URL(np).host === host;
      } catch {
        return false;
      }
    };

    return [...this.#TopoMap.keys()].some(match) || DFC?.F2Pool?.some((n) => n?.ClonePrefix && match(n.ClonePrefix)) || false;
  }

  static async Mysterious(gitPath) {
    if (!gitPath) return false;
    return await Ananke.Audit(gitPath, false);
  }

  static async GetRepoState(id, context = {}, options = {}) {
    const meta = Nomos.MetaNum(id);
    if (!meta) return null;
    const config = MiaoPluginMBT.MBTConfig || {};
    const url = config?.[meta.configKey] || DFC[meta.configKey];
    const isConfigured = !!url;
    const depsMet = !meta.dependencies || meta.dependencies.some((dep) => Nomos.DepState(context, dep));
    const isEnabled = meta.required || (isConfigured && depsMet);
    const gitPath = MiaoPluginMBT.Paths[meta.gitKey];
    let exists = false;
    if ((isEnabled || options.ExistsDis) && gitPath) {
      exists = await MiaoPluginMBT.Mysterious(gitPath);
    }
    return { id, meta, url, isConfigured, depsMet, isEnabled, exists, gitPath };
  }

  static async ICI(context = {}, options = {}) {
    const repo1State = await MiaoPluginMBT.GetRepoState(1, context, { ExistsDis: true, ...options });
    return !!repo1State?.exists;
  }

  static _pathsCache = null;

  static get PanelMode() {
    const raw = String(MiaoPluginMBT.MBTConfig?.PanelMode ?? DFC.PanelMode ?? "").toUpperCase();
    const migrated = { L0: "M0", L1: "M1", L2: "M2" }[raw] ?? raw;
    const mode = ["M0", "M1", "M2"].includes(migrated) ? migrated : DFC.PanelMode;
    const miaoPath = MiaoPluginMBT?.Paths?.MiaoPluginPath;
    if (!miaoPath || !fs.existsSync(miaoPath)) {
      if (mode === "M1" || mode === "M2") return "M0";
    }
    return mode;
  }

  static get CowCooRepoRoot() {
    const base = typeof YzPath !== "undefined" ? YzPath : process.cwd();
    return path.join(base, "resources", "CowCoos");
  }

  static get Paths() {
    if (this._pathsCache) return this._pathsCache;

    const root = this.CowCooRepoRoot;
    const ops = path.join(root, "Miao-Plugin-MBT", "CowCoo");
    const cow = path.join(root, "CowCoo");
    const yz = typeof YzPath !== "undefined" ? YzPath : process.cwd();
    const repoJoin = (...parts) => path.join(root, ...parts);
    const opsJoin = (...parts) => path.join(ops, ...parts);
    const cowJoin = (...parts) => path.join(cow, ...parts);
    const pluginJoin = (name, ...parts) => path.join(yz, "plugins", name, ...parts);
    const tempJoin = (...parts) => path.join(yz, "temp", ...parts);

    this._pathsCache = {
      YzPath: yz,
      CowCooRepoRoot: root,
      MountRepoPath: repoJoin("Miao-Plugin-MBT"),
      GitFilePath: repoJoin("Miao-Plugin-MBT", ".git"),
      MountRepoPath2: repoJoin("Miao-Plugin-MBT-2"),
      GitFilePath2: repoJoin("Miao-Plugin-MBT-2", ".git"),
      MountRepoPath3: repoJoin("Miao-Plugin-MBT-3"),
      GitFilePath3: repoJoin("Miao-Plugin-MBT-3", ".git"),
      MountRepoPath4: repoJoin("Miao-Plugin-MBT-4"),
      GitFilePath4: repoJoin("Miao-Plugin-MBT-4", ".git"),
      MountRepoPath5: repoJoin("Genshin-CR-Repos"),
      GitFilePath5: repoJoin("Genshin-CR-Repos", ".git"),
      MountRepoPath6: repoJoin("StarRail-CR-Repos"),
      GitFilePath6: repoJoin("StarRail-CR-Repos", ".git"),
      OpsPath: ops,
      oldOpsPath: path.join(yz, "resources", "Miao-Plugin-MBT", "GuGuNiu-Gallery"),
      SecTagsPath: opsJoin("data", "SecTags.json"),
      ToastDataDir: path.join(yz, "data", "CowCoo", "Toast"),
      ToastStatePath: path.join(yz, "data", "CowCoo", "Toast", "state.json"),
      ComResPath: cow,
      ConfigFilePath: cowJoin("CowSet.yaml"),
      BanListPath: cowJoin("banlist.json"),
      ProvisionPath: repoJoin(".install_lock"),
      WavesRoleData: opsJoin("resources", "waves", "RoleData.json"),
      MiaoPluginPath: pluginJoin("miao-plugin"),
      ZZZPluginPath: pluginJoin("ZZZ-Plugin"),
      WavesPluginPath: pluginJoin("waves-plugin"),
      RTCPath: cowJoin("RepoCache.json"),
      TempHtmlPath: tempJoin("html"),
      TempNiuPath: tempJoin("CowCoo"),
      TempDownloadPath: tempJoin("CowCoo", "Tasks"),
      NetworkDir: tempJoin("CowCoo", "Network"),
      HarmaPath: opsJoin("modules", "infra", "Harma.js"),
      PinyinPath: opsJoin("modules", "infra", "Pinyin.mjs"),
      Target: {
        MiaoCRE: pluginJoin("miao-plugin", "resources", "profile", "normal-character"),
        ZZZCRE: pluginJoin("ZZZ-Plugin", "resources", "images", "panel"),
        WavesCRE: pluginJoin("waves-plugin", "resources", "rolePic"),
        Example: pluginJoin("example"),
        Miao_GSAliasDir: pluginJoin("miao-plugin", "resources", "meta-gs", "character"),
        Miao_SRAliasDir: pluginJoin("miao-plugin", "resources", "meta-sr", "character"),
        ZZZ_AliasDir: pluginJoin("ZZZ-Plugin", "defset"),
        ZZZ_DataDir: pluginJoin("ZZZ-Plugin", "resources", "data", "hakush", "data", "character"),
        ZZZ_FaceDir: pluginJoin("ZZZ-Plugin", "resources", "images", "role_circle"),
        Waves_AliasDir: pluginJoin("waves-plugin", "resources", "Alias")
      },
      SourceDir: (() => {
        const sd = { gallery: "CowCoo" };
        const universe = Nomos.Universe;
        for (const k in universe) {
          if (universe[k]?.dirName) sd[k] = universe[k].dirName;
        }
        return sd;
      })(),
      LinkFiles: [{ sourceSubPath: "咕咕牛图库管理器.js", destDir: pluginJoin("example"), destFileName: "咕咕牛图库管理器.js" }]
    };
    for (const value of Object.values(this._pathsCache)) {
      if (value && typeof value === "object" && !Object.isFrozen(value)) Object.freeze(value);
    }
    Object.freeze(this._pathsCache);
    return this._pathsCache;
  }

  static MetaHub = {
    async AC(syncEx = false) {
      if (!MiaoPluginMBT._AliasData) MiaoPluginMBT._AliasData = { combined: {} };
      if (!MiaoPluginMBT._AliasVerCache) MiaoPluginMBT._AliasVerCache = {};

      try {
        let GSAlias = {};
        let SRAlias = {};

        try {
          const GSAliasPath = path.join(MiaoPluginMBT.Paths.Target.Miao_GSAliasDir, "alias.js");
          const gsStats = await Ananke.stat(GSAliasPath);
          const gsVersion = gsStats ? gsStats.mtimeMs : Date.now();
          const gsCacheKey = `${GSAliasPath}@${gsVersion}`;
          if (MiaoPluginMBT._AliasVerCache.gsKey !== gsCacheKey) {
            const GSModule = await import(`${toFileUrl(GSAliasPath)}?v=${gsVersion}`);
            GSAlias = GSModule.alias || {};
            try {
              const GSExtraPath = path.join(MiaoPluginMBT.Paths.Target.Miao_GSAliasDir, "extra.js");
              const GSExtraModule = await import(`${toFileUrl(GSExtraPath)}?v=${gsVersion}`);
              if (GSExtraModule.extraChars) Object.assign(GSAlias, GSExtraModule.extraChars);
            } catch {}
            MiaoPluginMBT._AliasVerCache.gsKey = gsCacheKey;
            MiaoPluginMBT._AliasVerCache.gsData = GSAlias;
          } else {
            GSAlias = MiaoPluginMBT._AliasVerCache.gsData;
          }
        } catch (e) {}

        try {
          const SRAliasPath = path.join(MiaoPluginMBT.Paths.Target.Miao_SRAliasDir, "alias.js");
          const srStats = await Ananke.stat(SRAliasPath);
          const srVersion = srStats ? srStats.mtimeMs : Date.now();
          const srCacheKey = `${SRAliasPath}@${srVersion}`;
          if (MiaoPluginMBT._AliasVerCache.srKey !== srCacheKey) {
            const SRModule = await import(`${toFileUrl(SRAliasPath)}?v=${srVersion}`);
            SRAlias = SRModule.alias || {};
            MiaoPluginMBT._AliasVerCache.srKey = srCacheKey;
            MiaoPluginMBT._AliasVerCache.srData = SRAlias;
          } else {
            SRAlias = MiaoPluginMBT._AliasVerCache.srData;
          }
        } catch (e) {}

        MiaoPluginMBT._AliasData.GSAlias = GSAlias;
        MiaoPluginMBT._AliasData.SRAlias = SRAlias;
        Object.assign(MiaoPluginMBT._AliasData.combined, GSAlias, SRAlias);
      } catch {}

      try {
        let ZZZAlias = {};
        const ZZZAliasPath = path.join(MiaoPluginMBT.Paths.Target.ZZZ_AliasDir, "alias.yaml");
        const zzzContent = await Ananke.readFile(ZZZAliasPath, "utf8");
        if (zzzContent) ZZZAlias = yaml.parse(zzzContent) || {};

        MiaoPluginMBT._AliasData.ZZZAlias = ZZZAlias;
        Object.assign(MiaoPluginMBT._AliasData.combined, ZZZAlias);
      } catch (e) {}

      try {
        let WavesAlias = {};
        const WavesAliasPath = path.join(MiaoPluginMBT.Paths.Target.Waves_AliasDir, "role.yaml");
        const wavesContent = await Ananke.readFile(WavesAliasPath, "utf8");
        if (wavesContent) WavesAlias = yaml.parse(wavesContent) || {};

        MiaoPluginMBT._AliasData.WavesAlias = WavesAlias;
        Object.assign(MiaoPluginMBT._AliasData.combined, WavesAlias);
      } catch (e) {}

      await (FilterMod ?? (await FilterModule()) ?? _FilterStub).init(Hades);

      const wavesRoleMap = new Map();
      try {
        const waveData = await Ananke.HydrateJson(MiaoPluginMBT.Paths.WavesRoleData, {});
        for (const key in waveData) {
          const role = waveData[key];
          if (role && role.name) {
            wavesRoleMap.set(role.name, role);
          }
        }
      } catch {}
      MiaoPluginMBT._wavesRoleDataMap = wavesRoleMap;
      Tianshu.ResetAliasIndex();
      await Tianshu.BuildAliasIndex(MiaoPluginMBT._AliasData);
    }
  };

  config = DFC;
  logPrefix = DFC.logPrefix;
  logger = Hades;
  PFSCReady = false;
  task = null;

  constructor() {
    super({
      name: `『咕咕牛』图库管理器`,
      dsc: "『咕咕牛』",
      event: "message",
      priority: 40,
      rule: CowCoo_Rules
    });
    this.logger = Hades;

    this.task = [
      {
        name: `${DFC.logPrefix}定时更新`,
        cron: DFC.CronUpdate,
        fnc: QuantumFlux(() => this.ReconcileTask()),
        log: true
      },
      {
        name: `${DFC.logPrefix}临时文件清理`,
        cron: "0 0 */5 * * *",
        fnc: QuantumFlux(() => this.CronSweep()),
        log: true
      },
      {
        name: `${DFC.logPrefix}每日统计缓存更新`,
        cron: "0 0 4 * * *",
        fnc: QuantumFlux(() => Tianshu.UpdateStats(this.logger)),
        log: true
      }
    ];
  }

  async accept() {
    try {
      await TakeoverMod?.Ensure?.();
    } catch {}
    return false;
  }

  static async _RecoverState(logger) {
    const Hades = getHades(logger);
    const repoPaths = Nomos.AllRepoPaths(MiaoPluginMBT.Paths);
    let cleanedCount = 0;
    const sweepDir = async (dir) => {
      try {
        if (!(await Ananke.Audit(dir))) return;
        const entries = await Ananke.readDir(dir);
        for (const entry of entries) {
          if (entry.name.endsWith(".pending")) {
            const originalName = entry.name.replace(/\.pending$/, "");
            const originalPath = path.join(dir, originalName);
            await Ananke.obliterate(originalPath);
            await Ananke.obliterate(path.join(dir, entry.name));
            cleanedCount++;
          }
        }
      } catch {}
    };

    await sweepDir(MiaoPluginMBT.Paths.TempDownloadPath);
    for (const repoPath of repoPaths) {
      await sweepDir(path.dirname(repoPath));
    }
    await Lethe.bootSweep().catch(() => {});
  }

  static _bindLifecycle(bus, logger) {
    MiaoPluginMBT._trap = bus;
    const shutdownListener = async () => await MiaoPluginMBT._teardown(false, logger);
    const reloadListener = async () => await MiaoPluginMBT._teardown(true, logger);
    MiaoPluginMBT.#lifecycleListeners = { shutdown: shutdownListener, reload: reloadListener };
    if (bus.listenerCount("shutdown") === 0 && bus.listenerCount("reload") === 0) {
      bus.on("shutdown", shutdownListener);
      bus.on("reload", reloadListener);
    }
    if (typeof Bot !== "undefined" && Bot) {
      const entry =
        Moirai.slot(BotExit_Slot) ??
        Moirai.setSlot(BotExit_Slot, { bot: null, listener: null, owner: null, onExit: null });
      entry.owner = MiaoPluginMBT._bootCtrl;
      entry.onExit = async () => {
        await MiaoPluginMBT._teardown(false, logger).catch(() => {});
      };
      if (entry.bot !== Bot) {
        if (entry.bot && entry.listener && typeof entry.bot.removeListener === "function") {
          try {
            entry.bot.removeListener("exit", entry.listener);
          } catch {}
        }
        entry.bot = Bot;
        entry.listener = null;
      }
      if (!entry.listener && typeof Bot.once === "function") {
        entry.listener = async () => {
          try {
            await entry.onExit?.();
          } catch {}
        };
        Bot.once("exit", entry.listener);
      }
    }
  }

  static async init(logger = getCore()) {
    const Hades = getHades(logger);
    const states = MiaoPluginMBT.LifecycleStates;
    const runtime = MiaoPluginMBT._bootCtrl;
    if (!runtime || runtime.disposed) {
      return false;
    }
    const lifecycleState = MiaoPluginMBT._getLifecycleState();

    if (lifecycleState === states.TEARING_DOWN) {
      if (MiaoPluginMBT.#pendingTeardown) {
        await MiaoPluginMBT.#pendingTeardown.catch(() => {});
      }
      if (MiaoPluginMBT._bootCtrl !== runtime || runtime.disposed) {
        return false;
      }
    }

    if (MiaoPluginMBT._getLifecycleState() === states.READY) {
      if (!MiaoPluginMBT.InitPromise) {
        MiaoPluginMBT.InitPromise = Promise.resolve(true);
      }
      return MiaoPluginMBT.InitPromise;
    }

    if (MiaoPluginMBT._getLifecycleState() === states.INITIALIZING) {
      if (MiaoPluginMBT.#pendingInit) return MiaoPluginMBT.#pendingInit;
      if (MiaoPluginMBT.InitPromise) return MiaoPluginMBT.InitPromise;
      MiaoPluginMBT._applyLifecycleState(states.UNINITIALIZED);
    }

    if (MiaoPluginMBT.InitPromise) return MiaoPluginMBT.InitPromise;
    if (MiaoPluginMBT.#pendingInit) return MiaoPluginMBT.#pendingInit;
    MiaoPluginMBT.#teardownDone = false;
    MiaoPluginMBT._transitionState(states.INITIALIZING, [states.UNINITIALIZED], "init");

    MiaoPluginMBT.#pendingInit = (async () => {
      const busRef = { bus: null };
      const activeGenRef = { gen: null };
      const initTask = async () => {
        const BootCtrl = MiaoPluginMBT._bootCtrl;
        if (!BootCtrl || BootCtrl.disposed) throw new Error("这次初始化作废了：启动控制已经被回收");
        const shouldEnterHMR = !BootCtrl.enteredGen && BootCtrl.resumed;
        const bus = shouldEnterHMR ? await MBTSignalTrap.HMR_Entry(Hades) : MBTSignalTrap.getInstance(Hades);
        const activeGen = Moirai.currentGen;
        busRef.bus = bus;
        activeGenRef.gen = activeGen;

        if (MiaoPluginMBT._bootCtrl !== BootCtrl) throw new Error("这次初始化作废了：启动控制已经换成新的了");
        if (BootCtrl.disposed) {
          if (BootCtrl.retired) throw new Error("这次初始化作废了：启动控制已经被回收");
          BootCtrl.disposed = false;
          BootCtrl.state = states.INITIALIZING;
          if (Moirai.slot(Boot_Slot)?.value !== BootCtrl) Moirai.stamp(Boot_Slot, BootCtrl);
        }
        BootCtrl.enteredGen = activeGen;
        BootCtrl.gen = activeGen;

        MiaoPluginMBT._bindLifecycle(bus, Hades);

        for (const mutex of [MiaoPluginMBT.MetaMutex, MiaoPluginMBT.GitMutex, MiaoPluginMBT.InstallMutex, MiaoPluginMBT.RenderMutex, MiaoPluginMBT.CleanMutex, Nomos.ResPoolLock]) {
          if (mutex && typeof mutex.syncGen === "function") {
            mutex.syncGen(activeGen);
          }
        }

        if (typeof Ananke.syncLocksGen === "function") {
          Ananke.syncLocksGen(activeGen);
        }

        if (MiaoPluginMBT.MBTProcc && typeof MiaoPluginMBT.MBTProcc.syncGen === "function") {
          MiaoPluginMBT.MBTProcc.syncGen(activeGen, bus);
        }

        try {
          await MiaoPluginMBT._RecoverState(Hades);
          const defaultConfig = { ...DFC };
          MiaoPluginMBT.MBTConfig = await Ananke.loadingConfig(MiaoPluginMBT.Paths.ConfigFilePath, defaultConfig, Hades);

          if (![PFL.NONE, PFL.RX18_ONLY, PFL.PX18_PLUS].includes(MiaoPluginMBT.MBTConfig.PFL_Ops)) {
            MiaoPluginMBT.MBTConfig.PFL_Ops = DFC.PFL_Ops;
          }

          try {
            await Nomos.ensureCRP({
              force: false,
              useLocal: true,
              logger: Hades,
              busyWaitMs: 15000
            });
            await FaultRulesModule();
            Nomos.warmupResPool(Hades);
          } catch (resPoolErr) {
          }

          await MiaoPluginMBT._CtxPrep(Hades);
          await Nomos.CleanDataPool("UA_Pool", Hades);
          await Nomos.CleanDataPool("RepoPool", Hades);

          const [localCacheData] = await Promise.all([MiaoPluginMBT.ImgMetaAC(true, Hades), MiaoPluginMBT.MetaHub.AC(true)]);

          await MiaoPluginMBT.GenerateList(localCacheData, Hades);
          MiaoPluginMBT._MetaCache = localCacheData;

          const vColor = `\x1b[38;5;229mv${Version}\x1b[0m`;
          const boxWidth = 30;
          const padCenter = (text) => {
            const visibleLen = text.replace(/\x1b\[\d+(;\d+)*m/g, "").length;
            const pad = Math.max(0, boxWidth - visibleLen);
            const left = Math.floor(pad / 2);
            return " ".repeat(left) + text;
          };
          Hades.O(`╔══════════════════════════════╗`);
          Hades.O(padCenter(`全局初始化完成`));
          Hades.O(padCenter(`版本号：${vColor}`));
          Hades.O(`╚══════════════════════════════╝`);

          runtime.immediate = setImmediate(() => {
            runtime.immediate = null;
            runtime.deferred = (async () => {
              const steps = [
                () => Tianshu.UpdateStats(Hades),
                () => NoticeModule(),
                () => MiaoPluginMBT._syncPanelSource(Hades)
              ];
              for (const step of steps) {
                if (runtime.stale || MiaoPluginMBT._bootCtrl !== runtime) return;
                await step().catch(() => {});
              }
            })().catch(() => {});
          });

          return true;
        } catch (error) {
          throw error;
        }
      };

      try {
        const res = await initTask();
        if (!runtime.acceptInit(states.INITIALIZING)) {
          throw new Error(`初始化结果没提交上，当前生命周期状态是 ${runtime.state}`);
        }
        MiaoPluginMBT._transitionState(states.READY, [states.INITIALIZING], "init success");
        MiaoPluginMBT.InitPromise = Promise.resolve(res);
        return MiaoPluginMBT.InitPromise;
      } catch (e) {
        const failState = MiaoPluginMBT._getLifecycleState();
        if (runtime.immediate) {
          clearImmediate(runtime.immediate);
          runtime.immediate = null;
        }
        if (runtime.deferred) await runtime.deferred.catch(() => {});
        await MiaoPluginMBT._InitRollback(busRef, activeGenRef, failState);
        if (failState === states.INITIALIZING || failState === states.UNINITIALIZED) {
          MiaoPluginMBT._applyLifecycleState(states.UNINITIALIZED);
        }
        MiaoPluginMBT.InitPromise = null;
        throw e;
      } finally {
        MiaoPluginMBT.#pendingInit = null;
      }
    })();

    return MiaoPluginMBT.#pendingInit;
  }

  static async _InitRollback(busRef, genRef, failState) {
    const Hades = getHades();
    const states = MiaoPluginMBT.LifecycleStates;
    const notes = [];
    const step = async (label, fn) => {
      try {
        const out = await fn();
        if (out) notes.push(label);
      } catch (err) {
        notes.push(`${label}失败(${err.message})`);
      }
    };
    const bus = busRef?.bus ?? MiaoPluginMBT._trap;
    if (bus && typeof bus.off === "function") {
      await step("卸载总线监听", () => {
        let removed = false;
        const { shutdown, reload } = MiaoPluginMBT.#lifecycleListeners;
        if (shutdown && bus.listenerCount?.("shutdown") > 0) {
          bus.off("shutdown", shutdown);
          removed = true;
        }
        if (reload && bus.listenerCount?.("reload") > 0) {
          bus.off("reload", reload);
          removed = true;
        }
        if (removed) MiaoPluginMBT.#lifecycleListeners = { shutdown: null, reload: null };
        return removed;
      });
    }
    await step("重置调优护卫", async () => {
      CerberusAdaptiveMod?.Stop?.();
      await CerberusSchedulerMod?.Dispose?.({ timeoutMs: 1000 });
      CerberusSchedulerMod = null;
      CerberusAdaptiveMod = null;
      CerberusOutboxMod = null;
      CerberusStoreMod = null;
      return true;
    });
    await step("复位锁代际", () => {
      let synced = false;
      for (const mutex of [MiaoPluginMBT.MetaMutex, MiaoPluginMBT.GitMutex, MiaoPluginMBT.InstallMutex, MiaoPluginMBT.RenderMutex, MiaoPluginMBT.CleanMutex, Nomos.ResPoolLock]) {
        if (mutex && typeof mutex.syncGen === "function") {
          mutex.syncGen(genRef?.gen ?? Moirai.currentGen);
          synced = true;
        }
      }
      if (typeof Ananke.syncLocksGen === "function") {
        Ananke.syncLocksGen(genRef?.gen ?? Moirai.currentGen);
        synced = true;
      }
      if (GitNoticeMod && typeof GitNoticeMod.syncGen === "function") {
        GitNoticeMod.syncGen(genRef?.gen ?? Moirai.currentGen);
        synced = true;
      }
      return synced;
    });
    await step("清空半加载配置", () => {
      if (MiaoPluginMBT.MBTConfig && Object.keys(MiaoPluginMBT.MBTConfig).length > 0) {
        MiaoPluginMBT.MBTConfig = {};
        return true;
      }
      return false;
    });
    await step("复位运行时缓存", () => {
      MiaoPluginMBT._MetaCache = Object.freeze([]);
      return true;
    });
    await step("停止公告通知", async () => {
      if (!NoticeMod) return false;
      const target = NoticeMod;
      NoticeMod = null;
      await target.dispose?.();
      return true;
    });
    await step("停止更新接管", async () => {
      if (!TakeoverMod) return false;
      const target = TakeoverMod;
      TakeoverMod = null;
      await target.dispose?.();
      return true;
    });
    await step("卸载面板补丁", () => PanelPatch.uninstall());
    await step("关闭面板图API", () => stopPanelApi());
    await step("停止仓库推送", async () => {
      if (!GitNoticeMod) return false;
      const target = GitNoticeMod;
      GitNoticeMod = null;
      await target.terminate?.();
      return true;
    });
    await step("停止仓库图库", async () => {
      if (!TycheMod) return false;
      const target = TycheMod;
      TycheMod = null;
      await target.terminate?.();
      return true;
    });
    await step("停止全球天气", async () => {
      if (!WeatherMod) return false;
      const target = WeatherMod;
      WeatherMod = null;
      await target.terminate?.();
      return true;
    });
    await step("停止图站鉴赏", async () => {
      if (!AphroditeMod) return false;
      const target = AphroditeMod;
      AphroditeMod = null;
      await target.terminate?.();
      return true;
    });
    await step("停止视频解析", async () => {
      if (!IrisMod) return false;
      const target = IrisMod;
      IrisMod = null;
      await target.terminate?.();
      return true;
    });
    await step("回收进程池", () => MiaoPluginMBT.MBTProcc?.killAll("SIGTERM", "Init_Rollback", { preserveReload: failState === states.TEARING_DOWN }));
    await step("复位渲染器", () => Morpheus.reset?.());
    await step("清理网络连接", () => Hermes.cleanup());
    await step("复位请求矩阵", () => ProteusMatrix.reset());
    FilterMod = null;
    ShowcaseMod = null;
    HermesClientMod = null;
    if (failState === states.TEARING_DOWN) {
      notes.push("回收进行中，跳过状态覆写");
    }
    if (notes.length) {
    }
  }

  static _resetRuntimeState() {
    MiaoPluginMBT._MetaCache = Object.freeze([]);
    Tianshu.ResetIndexes();
    (FilterMod ?? _FilterStub).reset();
    PoseidonSpear.reset();
    Ananke.reset();
    Cerberus.reset();
    return Morpheus.reset();
  }

  static lastPrepareReceipt = null;

  static async prepareSafePoint(isReload = false, logger = getCore(), options = {}) {
    const Hades = getHades(logger);
    const operationId = Next_Op_Identity("PREP");
    const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) ? Math.max(200, Number(options.timeoutMs)) : 15000;
    const receipts = [];
    const failed = [];

    const record = (resource, receipt) => {
      const normalized = {
        resource,
        operationId,
        stopped: receipt?.stopped === true,
        settled: receipt?.settled !== false && receipt?.stopped === true,
        failed: Array.isArray(receipt?.failed) ? receipt.failed : [],
        detail: receipt ?? null
      };
      receipts.push(normalized);
      if (!normalized.stopped || !normalized.settled || normalized.failed.length > 0) {
        failed.push({ resource, failed: normalized.failed, detail: normalized.detail });
      }
    };

    const runModStop = async (resource, fn) => {
      try {
        const res = await fn();
        if (res === false) {
          record(resource, { stopped: false, failed: [`${resource}:stopped_false`] });
        } else {
          record(resource, res && typeof res === "object" && "stopped" in res ? res : { stopped: true, settled: true, failed: [] });
        }
      } catch (err) {
        record(resource, { stopped: false, failed: [String(err?.message ?? err)] });
      }
    };

    await runModStop("quantum_flux", async () => {
      const active = QuantumFluxMod;
      QuantumFluxMod = null;
      await active?.Terminate?.();
    });
    await runModStop("notice", () => NoticeMod?.dispose?.());
    await runModStop("takeover", () => TakeoverMod?.dispose?.());
    await runModStop("panelapi", () => stopPanelApi().then(() => PanelApiMod ? { stopped: false, failed: ["panelapi_alive"] } : { stopped: true, failed: [] }));
    await runModStop("gitnotice", () => GitNoticeMod?.terminate?.());
    await runModStop("tyche", () => TycheMod?.terminate?.());
    await runModStop("auster", () => WeatherMod?.terminate?.());
    await runModStop("aphrodite", () => AphroditeMod?.terminate?.());
    await runModStop("iris", () => IrisMod?.dispose?.());
    await runModStop("deps", () => DepsMod?.terminate?.());
    if (CerberusAdaptiveMod) {
      CerberusAdaptiveMod.Stop?.();
    }
    if (CerberusSchedulerMod) {
      await runModStop("cerberus_scheduler", () => CerberusSchedulerMod?.Prepare_Safepoint?.({ timeoutMs }));
    }

    for (const mutex of [MiaoPluginMBT.MetaMutex, MiaoPluginMBT.GitMutex, MiaoPluginMBT.InstallMutex, MiaoPluginMBT.RenderMutex, MiaoPluginMBT.CleanMutex, Nomos.ResPoolLock]) {
      if (mutex && typeof mutex.settle === "function") {
        const lockSettled = await mutex.settle(timeoutMs);
        if (!lockSettled.settled) {
          record(`metis:${mutex.name}`, { stopped: false, failed: [`pending:${lockSettled.pending}`] });
        }
      }
    }

    if (MiaoPluginMBT.MBTProcc) {
      await runModStop("proc", () =>
        MiaoPluginMBT.MBTProcc.drain({
          sig: "SIGTERM",
          reason: isReload ? `HMR_Gen${Moirai.currentGen}` : "Shutdown",
          preserveReload: isReload,
          timeoutMs
        })
      );
    }

    await runModStop("morpheus", () => Morpheus.reset({ timeoutMs }));
    await runModStop("hermes", () => Hermes.cleanup({ timeoutMs }));

    const sharedStore = Moirai.slot(Store_Slot);
    if (sharedStore && sharedStore.Backend === "sql") {
      if (isReload) {
        const cpOk = sharedStore.Checkpoint();
        const detail = sharedStore.Checkpoint_Detail?.() ?? { ok: cpOk };
        record("cowstore_checkpoint", {
          stopped: cpOk,
          settled: cpOk,
          failed: cpOk ? [] : [detail?.reason || `busy=${detail?.busy},log=${detail?.log},ckpt=${detail?.checkpointed}`],
          detail
        });
      } else {
        const closedOk = await Promise.resolve(sharedStore.Close({ timeoutMs }));
        const closeDetail = sharedStore.Close_Detail?.() ?? { ok: closedOk };
        record("cowstore_close", {
          stopped: Boolean(closedOk),
          settled: Boolean(closedOk),
          failed: closedOk ? [] : [closeDetail?.reason || "store_close_failed"],
          detail: closeDetail
        });
      }
    }

    const summary = {
      ok: failed.length === 0,
      state: failed.length === 0 ? "RESTING" : isReload ? "PREPARE_FAILED" : "DEGRADED_REST",
      operationId,
      generation: Moirai.currentGen,
      isReload,
      failed,
      receipts
    };
    MiaoPluginMBT.lastPrepareReceipt = summary;
    if (!summary.ok) {
      Hades?.W?.(`生命周期安全点准备未完成 (${summary.state}): ${failed.map((f) => f.resource).join(", ")}`);
    }
    return summary;
  }

  static async _teardown(isReload = false, logger, options = {}) {
    const states = MiaoPluginMBT.LifecycleStates;
    const BootCtrl = MiaoPluginMBT._bootCtrl;
    if (MiaoPluginMBT.#pendingTeardown) return MiaoPluginMBT.#pendingTeardown;
    if (MiaoPluginMBT.#teardownDone) return isReload ? { ok: true, alreadyDone: true } : [];

    MiaoPluginMBT.#pendingTeardown = (async () => {
      const pendingInit = MiaoPluginMBT.#pendingInit;
      if (pendingInit) await pendingInit.catch(() => {});
      if (BootCtrl?.immediate) {
        clearImmediate(BootCtrl.immediate);
        BootCtrl.immediate = null;
      }
      if (BootCtrl?.deferred) await BootCtrl.deferred.catch(() => {});

      const prepare = await MiaoPluginMBT.prepareSafePoint(isReload, logger, options);
      if (isReload && !prepare.ok) {
        return {
          ok: false,
          aborted: true,
          stage: "prepare",
          state: prepare.state,
          failed: prepare.failed,
          receipts: prepare.receipts
        };
      }

      MiaoPluginMBT.#pendingInit = null;
      MiaoPluginMBT.InitPromise = null;
      MiaoPluginMBT._transitionState(states.TEARING_DOWN, [states.UNINITIALIZED, states.INITIALIZING, states.READY, states.TEARING_DOWN], isReload ? "reload teardown" : "shutdown teardown");

      if (isReload) {
        await Hestia.advance();
      }

      const teardownFailures = prepare.failed.map((f) => f.resource);
      const guard = async (label, fn) => {
        try {
          await fn();
        } catch (err) {
          teardownFailures.push(label);
        }
      };

      NoticeMod = null;
      GitNoticeMod = null;
      TycheMod = null;
      WeatherMod = null;
      AphroditeMod = null;
      IrisMod = null;
      await guard("面板补丁", () => PanelPatch.uninstall());
      if (isReload) {
        DepsMod = null;
        PanelMod = null;
        PanelApiMod = null;
        TakeoverMod = null;
        FilterMod = null;
        ShowcaseMod = null;
        HermesClientMod = null;
        CerberusSchedulerMod = null;
        CerberusAdaptiveMod = null;
        CerberusOutboxMod = null;
        CerberusStoreMod = null;
      }
      await guard("ProteusMatrix", () => ProteusMatrix.reset());

      const BootWrapper = Moirai.slot(Boot_Slot);
      const OwnBootCtrl = MiaoPluginMBT._bootCtrl;
      const botExit = Moirai.slot(BotExit_Slot);
      if (botExit && OwnBootCtrl && botExit.owner === OwnBootCtrl) {
        botExit.onExit = null;
        botExit.owner = null;
        if (!isReload && botExit.listener && typeof Bot !== "undefined" && Bot && typeof Bot.removeListener === "function") {
          try {
            Bot.removeListener("exit", botExit.listener);
          } catch {}
          botExit.listener = null;
          Moirai.clearSlot(BotExit_Slot);
        }
      }
      if (OwnBootCtrl) {
        try {
          OwnBootCtrl.dispose?.();
        } catch (e) {}
      }
      if (OwnBootCtrl && BootWrapper?.value === OwnBootCtrl) Moirai.clearSlot(Boot_Slot);
      MiaoPluginMBT._bootCtrl = null;

      if (isReload) {
        await guard("运行时状态", () => MiaoPluginMBT._resetRuntimeState());
        await guard("Hestia回收", () => Hestia.reap(Hestia.activeGen - 1));
        await guard("Themis清扫", () => Themis.sweep({ maxGen: Hestia.activeGen - 1 }));
        await guard("Git临时目录", async () => {
          Lethe.stopJanitor();
          await Lethe.reloadSweep();
        });
      } else {
        await guard("运行时状态", () => MiaoPluginMBT._resetRuntimeState());
        await guard("Hestia全量回收", () => Hestia.reap(Hestia.activeGen));
        await guard("Themis全量清扫", () => Themis.sweep({ maxGen: Hestia.activeGen }));
        await guard("Git临时目录", () => Lethe.stopJanitor());
        const remainingStore = Moirai.slot(Store_Slot);
        if (remainingStore && remainingStore.Backend === "none") {
          Moirai.clearSlot(Store_Slot);
        }
      }

      if (global.gc) {
        try {
          global.gc();
        } catch {}
      }

      const TrapWrapper = Moirai.slot(Trap_Slot);
      const OwnTrap = MiaoPluginMBT._trap;
      if (!OwnTrap || TrapWrapper?.value === OwnTrap) {
        if (TrapWrapper?.value) {
          try {
            TrapWrapper.value._isShuttingDown = true;
            TrapWrapper.value.removeAllListeners();
            TrapWrapper.value.dispose();
          } catch {}
        }
        Moirai.clearSlot(Trap_Slot);
      }
      MiaoPluginMBT._trap = null;
      if (!isReload) {
        await guard("全局命名空间", () => {
          Moirai.clearSlot(Hestia_Slot);
          Moirai.clearSlot(Lethe_Slot);
          Moirai.dropNamespace();
        });
      }
      MiaoPluginMBT._applyLifecycleState(states.UNINITIALIZED);
      MiaoPluginMBT.#teardownDone = true;
      return isReload ? { ok: true, failures: teardownFailures, receipts: prepare.receipts } : teardownFailures;
    })();

    try {
      return await MiaoPluginMBT.#pendingTeardown;
    } finally {
      MiaoPluginMBT.#pendingTeardown = null;
    }
  }

  static async _refreshPanelSource(logger = getCore(), force = true) {
    try {
      const mod = PanelMod;
      if (!mod?.refresh) return false;
      return await mod.refresh(getHades(logger), force);
    } catch {
      return false;
    }
  }

  static async _syncPanelSource(logger = getCore()) {
    const Hades = getHades(logger);
    try {
      const mod = PanelMod ?? (await PanelModule());
      if (!mod) return { ok: false, reason: "panel 未加载" };
      const result = await mod.sync(Hades);
      if (result?.ready && result?.mode === "M2" && MiaoPluginMBT.MBTConfig?.PanelPatchEnabled !== false) {
        PanelPatch.install(() => PanelMod);
      } else {
        PanelPatch.uninstall();
      }
      return result;
    } catch (err) {
      PanelPatch.uninstall();
      return { ok: false, reason: err?.message ?? String(err) };
    }
  }

  static async EnsureDeps(targetPath, options = {}) {
    const mod = DepsMod ?? (await DepsModule());
    if (!mod?.ensure) return { ok: false, skipped: false, manager: null, reason: "依赖安装子模块未加载" };
    const runner = async signal => await mod.ensure(targetPath, { ...options, signal });
    if (options.skipMutex) return await runner(options.signal);
    try {
      return await MiaoPluginMBT.InstallMutex.run(runner, {
        id: `Deps:${path.basename(String(targetPath ?? ""))}`,
        ttl: options.ttl ?? 600000,
        wait: options.wait ?? 60000
      });
    } catch (err) {
      return { ok: false, skipped: false, manager: null, reason: `依赖安装排队失败: ${err?.message ?? err}` };
    }
  }

  static async ImgMetaAC(reloadCache = false, logger = getCore()) {
    if (MiaoPluginMBT._MetaCache?.length > 0 && !reloadCache) return MiaoPluginMBT._MetaCache;
    const Hades = getHades(logger);
    const startTime = Date.now();
    const imageDP = path.join(MiaoPluginMBT.Paths.MountRepoPath, "CowCoo", "data", "AssetData.json");
    let rawData = [];
    try {
      const content = await Ananke.readFile(imageDP, "utf8");
      rawData = content ? JSON.parse(content) : [];
    } catch (error) {
      Hades.E(`读取核心元数据失败:`, error);
      return [];
    }

    let upstreamBanCount = 0;
    const validData = rawData
      .map((item) => {
        if (!item.CREName && item.characterName) item.CREName = item.characterName;
        if (item.attributes && item.attributes.secTags) item.attributes.SecTags = item.attributes.secTags;
        return item;
      })
      .filter((item) => {
        if (item && item.attributes && item.attributes.isBan === true) {
          upstreamBanCount++;
          return false;
        }

        const isBasicValid =
          item &&
          typeof item.path === "string" &&
          item.path.trim() !== "" &&
          typeof item.CREName === "string" &&
          item.CREName.trim() !== "" &&
          typeof item.attributes === "object" &&
          typeof item.storagebox === "string" &&
          item.storagebox.trim() !== "";

        if (!isBasicValid) return false;
        return true;
      })
      .map((item) => ({
        ...item,
        path: toPosix(item.path)
      }));

    MiaoPluginMBT._remoteBanCount = upstreamBanCount;
    Tianshu.BuildIndexes(validData);
    MiaoPluginMBT._MetaCache = Object.freeze(validData);

    return MiaoPluginMBT._MetaCache;
  }

  static async OpsGate(e, commandName, options = {}) {
    const cerberus = Cerberus.getInstance();
    if (cerberus.tier === 1) {
      const freeMB = Math.floor(cerberus.freeMemMB);
      await Pheme.lowMem(e, freeMB);
      return false;
    }

    const { cooldown: customCooldown = null, deferSet = false } = options;
    const cooldownMap = { 3: 5, 2: 15 };
    const cooldownDuration = customCooldown ?? (cooldownMap[cerberus.tier] || 10);

    if (cooldownDuration > 0) {
      const userId = e.user_id;
      const redisKey = `CowCoo:${commandName}:${userId}`;

      try {
        if (typeof redis !== "undefined") {
          const ttl = await redis.ttl(redisKey);
          if (ttl && ttl > 0) {
            if (ttl > 3 || cerberus.tier === 2) {
              await Pheme.cooldown(e, ttl, cerberus.tier);
            }
            return false;
          }
          if (!deferSet) {
            await redis.set(redisKey, "1", { EX: cooldownDuration });
          }
        }
      } catch (redisError) {
        Hades.W(`指令冷却状态读写失败 [${commandName}]: ${redisError?.message ?? redisError}`);
      }
    }

    return true;
  }

  static OpsSetCooldown(commandName, userId, duration) {
    if (typeof redis === "undefined" || !userId || !duration) return;
    const redisKey = `CowCoo:${commandName}:${userId}`;
    redis.set(redisKey, "1", { EX: duration }).catch(() => {});
  }

  static OpsClearCooldown(commandName, userId) {
    if (typeof redis === "undefined" || !userId) return;
    const redisKey = `CowCoo:${commandName}:${userId}`;
    redis.del(redisKey).catch(() => {});
  }

  static _robotSizeCache = null;

  static async MeasureDirs(targets, logger = console) {
    const list = (Array.isArray(targets) ? targets : [targets]).filter((t) => t?.key && t?.dir);
    if (list.length === 0) return {};
    try {
      const worker = await HotModule.load("harma", { dirNames: Nomos.DirNames });
      return await worker.run("MEASURE_DIR", { targets: list });
    } catch {
      const results = {};
      await Promise.all(list.map(async ({ key, dir }) => {
        results[key] = { size: await Ananke.measure(dir), files: 0, dirs: 0 };
      }));
      return results;
    }
  }

  static async HashFiles(files, logger = console) {
    const list = (Array.isArray(files) ? files : [files]).filter((item) => typeof item === "string" && item);
    if (list.length === 0) return new Map();
    try {
      const worker = await HotModule.load("harma", { dirNames: Nomos.DirNames });
      const result = await worker.run("HASH_BATCH", { files: list });
      return new Map(Object.entries(result?.hashes ?? {}));
    } catch {
      const hashes = new Map();
      await Promise.all(list.map(async (file) => {
        const digest = await Ananke.fileMD5(file).catch(() => "");
        if (digest) hashes.set(file, digest);
      }));
      return hashes;
    }
  }

  static async RefreshRobotSize(logger = console) {
    const results = await MiaoPluginMBT.MeasureDirs([{ key: "yz", dir: MiaoPluginMBT.Paths.YzPath }], logger);
    const size = results?.yz?.size || 0;
    if (size > 0) MiaoPluginMBT._robotSizeCache = { size, at: Date.now() };
    return size;
  }

  static async CachedRobotSize(logger = console) {
    const cache = MiaoPluginMBT._robotSizeCache;
    if (cache?.size > 0) {
      if (Date.now() - cache.at > DFC.Robot_Size_TTL) MiaoPluginMBT.RefreshRobotSize(logger).catch(() => {});
      return cache.size;
    }
    return await MiaoPluginMBT.RefreshRobotSize(logger).catch(() => 0);
  }

  static async FsQuery(relativePath) {
    return Tianshu.FsQuery(relativePath);
  }

  static async SSF() {
    const linkFiles = MiaoPluginMBT.Paths.LinkFiles || [];
    if (linkFiles.length === 0) return false;

    const link = linkFiles[0];
    const source = path.join(MiaoPluginMBT.Paths.MountRepoPath, link.sourceSubPath);
    const dest = path.join(link.destDir, link.destFileName);

    if (!(await Ananke.Audit(source, false))) return false;
    return await Ananke.syncCoreFile(source, dest, {
      checkMd5: true,
      defer: { min: 20 * 60 * 1000, max: 30 * 60 * 1000 }
    });
  }

  static async SCD(logger = getCore()) {
    const Hades = getHades(logger);
    const context = await Nomos.getContext();
    const activeRepos = Nomos.ActiveScope(MiaoPluginMBT.MBTConfig, context);
    const activeKeys = new Set(activeRepos.map((r) => r.key));
    const SyncManifest = MiaoPluginMBT._MetaCache;
    const syncTasks = [];

    const PanelMode = Nomos.PanelMode;
    const skipMiaoCopy = PanelMode === "M0" || PanelMode === "M2";

    if (SyncManifest && SyncManifest.length > 0) {
      for (const imgData of SyncManifest) {
        const relativePath = toPosix(imgData.path);
        const storageBox = imgData.storagebox;
        if (!relativePath || !storageBox) continue;
        if (!activeKeys.has(storageBox)) continue;
        if (MiaoPluginMBT._activeBanSet.has(relativePath)) continue;
        const sourceVisPath = Nomos.PathKey(storageBox, MiaoPluginMBT.Paths);
        if (!sourceVisPath) continue;
        const targetPath = Nomos.ResolveCharTarget(relativePath, MiaoPluginMBT.Paths);
        if (!targetPath) continue;
        if (skipMiaoCopy && Nomos.IsMiaoTarget(targetPath, MiaoPluginMBT.Paths)) continue;
        syncTasks.push({
          src: path.join(sourceVisPath, relativePath),
          dest: targetPath
        });
      }
    }
    if (MiaoPluginMBT.MBTConfig.MihoyoSplash && !skipMiaoCopy) {
      const sourceBaseDir = MiaoPluginMBT.Paths.Target.Miao_GSAliasDir;
      const targetBaseDir = MiaoPluginMBT.Paths.Target.MiaoCRE;
      if (sourceBaseDir && targetBaseDir && fs.existsSync(sourceBaseDir)) {
        const splashes = await Tianshu.ScanSplashes(sourceBaseDir);
        for (const splash of splashes) {
          const destDir = path.join(targetBaseDir, splash.CREName);
          const destFile = path.join(destDir, splash.fileName);
          syncTasks.push({
            src: splash.src,
            dest: destFile
          });
        }
      }
    }

    const prevSnapshot = await Ananke.readSnapshot(Hades);
    const metaReady = Array.isArray(SyncManifest) && SyncManifest.length > 0;
    const desired = new Set(syncTasks.map((task) => path.resolve(task.dest).toLowerCase()));
    const stale = metaReady ? prevSnapshot.entries.filter((item) => item?.target && !desired.has(path.resolve(item.target).toLowerCase())) : [];
    await Ananke.expungeSnapshot(stale, Hades);

    if (syncTasks.length > 0) {
      await Ananke.dispatchSync(syncTasks, Hades);
    }

    if (metaReady) {
      await Ananke.writeSnapshot(
        syncTasks.map((task) => ({ target: task.dest, src: task.src })),
        Hades
      );
    }
  }

  static async RevertFile(relativePath, logger = getCore()) {
    const mod = FilterMod ?? (await FilterModule()) ?? _FilterStub;
    return mod.RevertFile(relativePath, logger);
  }

  static RenderMatrix(baseScale = 1) {
    const currentRenderScale = MiaoPluginMBT.MBTConfig && Object.keys(MiaoPluginMBT.MBTConfig).length > 0 ? MiaoPluginMBT.MBTConfig.RenderScale : DFC.RenderScale;
    const scalePercent = currentRenderScale ?? DFC.RenderScale;
    const scaleFactor = Math.min(5, Math.max(0.5, (Number(scalePercent) || 100) / 100));
    const scale = baseScale * scaleFactor;
    return `transform:scale(${scale}); transform-origin: top left;`;
  }

  static async SmartTaskHeavy(runtimeContext, repoNum, repoUrl, branch, finalLocalPath, e, logger, sortedNodes = [], MBTProcc, rawSignal = null, lockId = null, Cer_SessionId = null, dlConstraints = null) {
    if (rawSignal?.aborted) throw new Error("还没开始就收到取消，这次不做了");
    const coreLogger = logger || getCore();
    const Hades = HadesEntry({}, coreLogger);
    logger = coreLogger;
    const Rid = crypto.randomBytes(3).toString("hex").toUpperCase();
    const colorCode = Hades.nextColor();
    const RidColored = Hades.colorize(`[${Rid}]`, colorCode);
    const cleanRepoUrl = repoUrl.replace(/\/+$/, "");
    const repoRealName = cleanRepoUrl
      .split("/")
      .pop()
      .replace(/\.git$/, "");
    const logTag = `[${repoRealName}]`;
    const targetBranch = branch || "main";
    const commitLockId = lockId || `RepoWrite:${repoNum}`;
    const SignalTrap = MBTSignalTrap.getInstance();
    const cerberus = Cerberus.getInstance();
    return cerberus.schedule(
      {
        channel: "network_git",
        priority: dlConstraints?.priority ?? "P2",
        orderingKey: commitLockId,
        kind: `smart_task_${repoNum}`,
        signal: rawSignal
      },
      async (taskCtx) => {
        const signal = taskCtx?.signal || rawSignal;
        let isShuttingDown = false;
    let activeCRS = null;
    let retryTimer = null;
    let booked = [];
    const UL = dlConstraints?.active ? dlConstraints : null;
    const activeTempPaths = new Set();
    const sweepStaleMs = UL ? UL.forceCleanupMs : Task_Sweep_Stale_Ms;
    const forceCleanupTimer = setInterval(async () => {
      if (isShuttingDown) return;
      try {
        const entries = await Ananke.readDir(MiaoPluginMBT.Paths.TempDownloadPath).catch(() => []);
        const now = Date.now();
        for (const entry of entries) {
          if (!entry.isDirectory() || !entry.name.startsWith(`Git-${repoNum}-`)) continue;
          const fullPath = path.join(MiaoPluginMBT.Paths.TempDownloadPath, entry.name);
          if (activeTempPaths.has(fullPath) || Lethe.isActive(fullPath)) continue;
          try {
            const st = await fsPromises.stat(fullPath);
            if (now - st.mtimeMs < sweepStaleMs) continue;
          } catch { continue; }
          await Ananke.obliterate(fullPath, 2, 500).catch(() => {});
        }
        for (const [proc, meta] of MBTProcc.pool) {
          if (meta.state === MBTProcPool.STATE.ACTIVE && now - meta.startTime > sweepStaleMs * 3) {
            const tempPath = [...activeTempPaths].find((p) => p.includes(proc.spawnargs?.join("") || "\0"));
            if (!tempPath) {
              await MBTProcc.kill(proc, "SIGKILL").catch(() => {});
            }
          }
        }
      } catch {}
    }, Task_Sweep_Tick_Ms);
    const onShutdown = () => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      if (Cer_SessionId) cerberus.pulse(Cer_SessionId, { event: "shutdown", state: "running" });
      if (activeCRS) activeCRS.stop();
    };
    SignalTrap.once("shutdown", onShutdown);
    if (signal?.aborted) throw new Error("还没开始就收到取消，这次不做了");
    let MODE = "AIRLOCK_PROXY";
    let logModeMsg = "";
    let useAirlock = true;
    let inheritEnv = false;
    let extraEnv = null;
    let AirlockRetry = false;
    const sysProxyEnv = {
      HTTP_PROXY: process.env.HTTP_PROXY,
      HTTPS_PROXY: process.env.HTTPS_PROXY,
      ALL_PROXY: process.env.ALL_PROXY,
      http_proxy: process.env.http_proxy,
      https_proxy: process.env.https_proxy,
      all_proxy: process.env.all_proxy,
      NO_PROXY: process.env.NO_PROXY,
      no_proxy: process.env.no_proxy
    };

    try {
      const healthyCount = sortedNodes.filter((n) => n.name !== "GitHub" && PoseidonSpear.isLive(n.name)).length;
      if (healthyCount < 2) PoseidonSpear.revive();
      const bestMirror = sortedNodes.find((n) => n.name !== "GitHub" && PoseidonSpear.isLive(n.name));
      const mirrorSpeed = bestMirror ? bestMirror.time || Infinity : Infinity;
      let vectors = runtimeContext?.vectors || null;
      let senseChain = runtimeContext?.decision || null;
      if (!vectors || !senseChain) {
        const envData = await Hermes.getEnvInfo(Hades);
        const fallbackSense = await Proteus.sense(envData, mirrorSpeed, Hades);
        vectors = fallbackSense.vector;
        senseChain = fallbackSense;
        if (runtimeContext) {
          runtimeContext.vectors = vectors;
          runtimeContext.decision = senseChain;
        }
      }
      const netMode = senseChain.mode;
      const execCtx = senseChain.executionContext;
      const enableV6 = vectors.v6Link;
      const v6Bias = Proteus._setup.bonusOfficial;
      const v6Lat = vectors.v6Lat;
      const v4Lat = vectors.v4Lat;
      const udpReach = vectors.udpReach;

      let targetNode = null;
      let preferV6 = enableV6 && Number.isFinite(v6Lat) ? (Number.isFinite(v4Lat) ? v6Lat * v6Bias < v4Lat : true) : enableV6;
      useAirlock = execCtx.isAirlock;
      inheritEnv = execCtx.inheritEnv;
      extraEnv = execCtx.gitEnv;
      if (netMode === Proteus.State.V6_TURBO) {
        MODE = "NATIVE_V6";
        preferV6 = true;
        targetNode = sortedNodes.find((n) => n.name === "GitHub");
        if (!targetNode) {
          targetNode = { name: "GitHub", ClonePrefix: "https://github.com/", protocol: "HTTPS" };
        }
        logModeMsg = `${senseChain.desc} -> 强制GitHub[${senseChain.vector.v6Lat}ms]`;
      } else {
        MODE = netMode === Proteus.State.NATIVE ? "NATIVE" : netMode === Proteus.State.USER_AGENT || netMode === Proteus.State.IDLE_AGENT ? "USER_PROXY" : "AIRLOCK_PROXY";
        logModeMsg = senseChain.desc;
      }
      const githubNode = sortedNodes.find((n) => n.name === "GitHub") || {
        name: "GitHub",
        priority: 0,
        ClonePrefix: "https://github.com/",
        protocol: "HTTPS"
      };
      const estRepoNums = MiaoPluginMBT.MBTConfig?.LargeRepoNums ?? DFC.LargeRepoNums ?? [];
      let diskFreeBytes = null;
      try {
        const diskStat = await statfs(MiaoPluginMBT.Paths.YzPath);
        diskFreeBytes = Number(diskStat.bsize) * Number(diskStat.bfree);
      } catch {}
      const cloneEstBytes = estRepoNums.includes(repoNum) ? Clone_Est_Large_Bytes : Clone_Est_Small_Bytes;
      const diskTight = diskFreeBytes !== null && Number.isFinite(diskFreeBytes) && diskFreeBytes < cloneEstBytes * 3;
      const diskSingle = diskFreeBytes !== null && Number.isFinite(diskFreeBytes) && diskFreeBytes < cloneEstBytes * 2;
      if (diskSingle) {
        const freeText = await Ananke.measure(diskFreeBytes, true).catch(() => `${Math.round(diskFreeBytes / 1024 ** 3)}GB`);
      }
      const getNodeLatency = (node) => {
        if (!node) return Infinity;
        if (node.name === "GitHub") {
          const lat = preferV6 ? v6Lat : v4Lat;
          if (Number.isFinite(lat)) return lat;
        }
        const candidate = node.latency ?? node.time ?? node.speed;
        return Number.isFinite(candidate) ? candidate : Infinity;
      };
      let RacingQueue = [];
      let useGitHubAsBackup = false;
      const mirrorNodes = sortedNodes.filter((n) => n.name !== "GitHub" && PoseidonSpear.isLive(n.name));
      const validatedMirrors = mirrorNodes.filter((n) => n.protocol === "HTTP" && Number.isFinite(getNodeLatency(n))).sort((a, b) => getNodeLatency(a) - getNodeLatency(b));
      const primaryMirrors = validatedMirrors.slice(0, 2);
      const reserveMirrors = validatedMirrors.slice(2);
      const getStartDelay = (node, index, riskMode, prevDelay = 0) => {
        if (node.retryDelay) return node.retryDelay + MBTMath.Range(0, 500);
        const latency = getNodeLatency(node);
        const v4Threshold = Proteus._setup.thresholdV4;
        let baseDelay = 0;
        if (!Number.isFinite(latency)) baseDelay = MBTMath.Range(4000, 6000);
        else if (latency < 200) baseDelay = 0;
        else if (latency < v4Threshold) baseDelay = Math.round(latency * 2.5);
        else baseDelay = Math.min(Math.round(latency * 1.5), 4000);
        if (index === 0) return baseDelay;
        const minStagger = 2500 + MBTMath.Range(0, 1000);
        const stagger = Math.max(baseDelay, minStagger);
        const delay = prevDelay + stagger;
        if (riskMode) return Math.min(delay, 12000);
        return delay;
      };

      if (MODE === "NATIVE_V6" || MODE === "NATIVE" || MODE === "USER_PROXY") {
        RacingQueue = [githubNode];
        if (MODE !== "USER_PROXY") {
          RacingQueue.push({ ...githubNode, name: "GitHub_R1", priority: githubNode.priority - 1, retryDelay: 2000 });
          RacingQueue.push({ ...githubNode, name: "GitHub_R2", priority: githubNode.priority - 2, retryDelay: 4500 });
        }
        useGitHubAsBackup = false;
      } else if (MODE === "NATIVE_FAST") {
        RacingQueue = [githubNode, ...primaryMirrors];
        useGitHubAsBackup = false;
      } else {
        RacingQueue = [...primaryMirrors];
        useGitHubAsBackup = true;
        if (RacingQueue.length === 0 && githubNode) {
          RacingQueue = [githubNode];
          useGitHubAsBackup = false;
        }
      }
      RacingQueue.sort((a, b) => getNodeLatency(a) - getNodeLatency(b));
      if (diskSingle && RacingQueue.length > 1) {
        RacingQueue = RacingQueue.slice(0, 1);
        useGitHubAsBackup = false;
      }
      const queueTempCleanup = (tempRepoPath, cleanupId) => {
        setImmediate(() => {
          Lethe.join(tempRepoPath);
          MiaoPluginMBT.CleanMutex.run(
            async () => {
              for (let i = 0; i < 2; i++) {
                await Ananke.obliterate(tempRepoPath, 5, 800);
                if (!(await Ananke.Audit(tempRepoPath, true))) break;
                await common.sleep(1000 + i * 1000);
              }
              if (await Ananke.Audit(tempRepoPath, true)) await Lethe.report(tempRepoPath);
              else Lethe.leave(tempRepoPath);
            },
            { id: `Cleanup:${cleanupId}`, wait: 30000, ttl: 8000 }
          ).catch(() => {});
        });
      };
      const createTaskFactory = (node, isDowngrade = false) => {
        return (context, sitRep) => {
          const protocol = isDowngrade ? "HTTP/1.1" : node.protocol || "HTTP";
          const isGithubTarget = node.name === "GitHub" || node.name.startsWith("GitHub_");
          const nodeDisplayName = isGithubTarget ? `GitHub(直连${node.retryDelay ? "/重试" : ""})` : `${node.name}(${protocol})`;
          const taskName = isDowngrade ? `${nodeDisplayName}(H1)` : nodeDisplayName;
          const uniqueSuffix = crypto.randomBytes(4).toString("hex");
          const tempRepoPath = path.join(MiaoPluginMBT.Paths.TempDownloadPath, `Git-${repoNum}-${node.name.replace(/\W/g, "")}-${uniqueSuffix}`);
          const meta = { tempRepoPath, nodeName: taskName, node };
          let actualCloneUrl = "";
          const cleanPrefix = node.ClonePrefix ? node.ClonePrefix.replace(/\/$/, "") : "";
          const directGithub = isGithubTarget && (!cleanPrefix || /^https?:\/\/github\.com$/i.test(cleanPrefix));
          if (directGithub) actualCloneUrl = cleanRepoUrl;
          else {
            const _urpMatch = cleanRepoUrl.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/i);
            const _urp = _urpMatch ? _urpMatch[1] : cleanRepoUrl.split("/").pop()?.replace(/\.git$/, "") || cleanRepoUrl;
            actualCloneUrl = `${cleanPrefix}/github.com/${_urp}.git`;
          }

          const executeGit = async () => {
            const insecureTls = MiaoPluginMBT.MBTConfig?.GitInsecureTls === true;
            const caBundle = String(MiaoPluginMBT.MBTConfig?.GitCaBundle ?? "").trim();
            const currentGitConfigs = [];
            if (!udpReach) currentGitConfigs.push("http.version=HTTP/1.1");
            if (preferV6) currentGitConfigs.push("core.ipv6=true");
            if (caBundle && fs.existsSync(caBundle)) {
              currentGitConfigs.push(`http.sslCAInfo=${caBundle}`);
            }
            if (insecureTls) currentGitConfigs.push("http.sslVerify=false");
            if (process.platform === "win32") currentGitConfigs.push("http.sslBackend=openssl");
            if (isDowngrade) currentGitConfigs.push("http.version=HTTP/1.1");
            if (!useAirlock) {
              const proxyEnv = extraEnv || sysProxyEnv;
              const httpProxy = proxyEnv?.HTTP_PROXY || proxyEnv?.http_proxy;
              const httpsProxy = proxyEnv?.HTTPS_PROXY || proxyEnv?.https_proxy;
              if (httpProxy && !currentGitConfigs.some((cfg) => cfg.startsWith("http.proxy="))) {
                currentGitConfigs.push(`http.proxy=${httpProxy}`);
              }
              if (httpsProxy && !currentGitConfigs.some((cfg) => cfg.startsWith("https.proxy="))) {
                currentGitConfigs.push(`https.proxy=${httpsProxy}`);
              }
            }

            const normalizedPrefix = node.ClonePrefix ? node.ClonePrefix.trim().toLowerCase().replace(/\/$/, "") : null;
            const topoAllowed = normalizedPrefix ? MiaoPluginMBT.#TopoMap.has(normalizedPrefix) : false;
            const caDisabled = directGithub || topoAllowed;

            let finalEnv = extraEnv || sysProxyEnv || undefined;

            const gitOptions = {
              cwd: MiaoPluginMBT.Paths.YzPath,
              shell: false,
              signal: context.signal,
              Rid: Rid,
              inheritEnv: inheritEnv,
              airlock: useAirlock,
              gitConfigs: currentGitConfigs,
              insecureTls: insecureTls,
              preferV6: preferV6,
              env: finalEnv,
              RidTag: RidColored,
              cerSessionId: Cer_SessionId || null,
              caWhitelist: [actualCloneUrl, cleanRepoUrl].filter(Boolean),
              caDisabled: caDisabled,
              onTelemetry: (telemetryData) => {
                if (context && !context.signal.aborted) {
                  context.telemetry = telemetryData;
                  if (Cer_SessionId) {
                    cerberus.pulse(Cer_SessionId, {
                      event: "telemetry",
                      progress: Number(telemetryData?.stage_progress > 0 ? Math.round(telemetryData.stage_progress * 100) : 0),
                      bytes: Number(telemetryData?.payload_bytes ?? (telemetryData?.rx_bytes || 0)),
                      state: "running"
                    });
                  }
                }
              }
            };

            const cloneArgs = forceH1
              ? ["clone", "--verbose", `--depth=${DFC.Depth}`, "--progress", actualCloneUrl, tempRepoPath]
              : ["clone", "--verbose", `--depth=${DFC.Depth}`, "--progress", "-b", targetBranch, actualCloneUrl, tempRepoPath];

            await MiaoPluginMBT.GitMutex.run(
              async () => {
                if (context.signal.aborted) {
                  const preIoAbort = new Error("写盘前收到取消，这次不做了");
                  preIoAbort.code = "E_Aborted_Pre_Io";
                  throw preIoAbort;
                }
                if (!PoseidonSpear.isLive(node.name)) throw new Error(`节点 ${node.name} 连着几次没成功，已经暂停使用`);
                const jitter = MBTMath.Range(100, 400);
                await common.sleep(jitter);
                await Ananke.obliterate(tempRepoPath);
                await Ananke.mkdirs(path.dirname(tempRepoPath)).catch(() => {});
              },
              { id: `GitPrep:${uniqueSuffix}`, wait: 15000, ttl: 15000 }
            );

            return MBTPipeControl(
              "git", cloneArgs, gitOptions, DFC.GitTimeout, null, null,
              (p) => {
                if (sitRep) sitRep(p);
              },
              null, MBTProcc
            );
          };

          const queueCleanup = () => queueTempCleanup(tempRepoPath, uniqueSuffix);

          const promiseChain = (async () => {
            try {
              activeTempPaths.add(tempRepoPath);
              Lethe.join(tempRepoPath);
              const res = await executeGit();
              activeTempPaths.delete(tempRepoPath);
              Lethe.leave(tempRepoPath);
              return { ...res, ...meta };
            } catch (err) {
              activeTempPaths.delete(tempRepoPath);
              Lethe.leave(tempRepoPath);
              if (context.signal.aborted || err.code === "ABORT_ERR" || err.name === "AbortError" || err.code === "E_Aborted_Pre_Io") {
                queueCleanup();
                const abortErr = new Error("任务已中止");
                abortErr.code = "Scheduler_Abort";
                throw abortErr;
              }
              const diagnosis = PoseidonSpear.probeProtocol(err.message || err.stderr);

              if (diagnosis === "DOWNGRADE_H1" && !isDowngrade) {
                queueCleanup();
                if (activeCRS && !activeCRS.closed) {
                  const newTaskId = `${node.name}_H1_${uniqueSuffix}`;
                  activeCRS.addTask(newTaskId, createTaskFactory(node, true), true, 0);
                }
                throw new Error("这个节点只认 HTTP/1.1，换协议再试");
              }
              let coreReason = err.message || "未知错误";
              if (err.stderr) coreReason = err.stderr.split("\n").pop() || coreReason;
              if (err.code && err.code !== "ETIMEDOUT" && Git_Timeout_Err_Codes.has(err.code)) coreReason = err.code;
              if (!isDowngrade) {
                PoseidonSpear.strike(node.name, coreReason);
              }

              queueCleanup();
              throw err;
            }
          })();
          return { promise: promiseChain, meta };
        };
      };

      const nodePool = [...RacingQueue, ...reserveMirrors];
      nodePool.sort((a, b) => {
        const busy = MiaoPluginMBT._busyMap;
        const sa = PoseidonSpear.getNodeScore(a.name) * (busy.has(a.name) ? 0.4 : 1);
        const sb = PoseidonSpear.getNodeScore(b.name) * (busy.has(b.name) ? 0.4 : 1);
        if (Math.abs(sa - sb) > 0.01) return sb - sa;
        return getNodeLatency(a) - getNodeLatency(b);
      });
      let waveCount = 0;
      let lastWaveAt = Date.now();
      const WAVE_COOLDOWN = 60000;
      const firstWaveNodes = new Set();

      let zbWaves = 0;
      let forceH1 = false;
      const waveFails = [];
      const waveFailSuffix = () => (waveFails.length > 0 ? ` [失败明细: ${waveFails.join(" | ")}]` : "");
      while (true) {
        if (isShuttingDown) break;
        if (Cer_SessionId) {
          const _allHs = typeof activeCRS?.isAllHandshaking === "function" && activeCRS.isAllHandshaking();
          const _maxProg = activeCRS?._leaderStatus?.maxProgress ?? 0;
          const _anyStage = activeCRS ? Array.from(activeCRS.tasks.values()).some((t) => {
          const s = t.context?.telemetry?.git_stage;
          const p = t.context?.telemetry?.progress ?? 0;
          return s === "compressing" || s === "resolving" || (s === "receiving" && p > 15);
          }) : false;
          const _hsMaxIdle = _allHs ? 180000 : _maxProg > 90 ? 240000 : _maxProg > 75 ? 180000 : _maxProg > 50 ? 135000 : _maxProg > 25 ? 120000 : _anyStage ? 180000 : 90000;
          const guardErr = cerberus.guard(Cer_SessionId, { maxPulseIdle: 90000, maxByteIdle: _hsMaxIdle, grace: _hsMaxIdle });
          if (guardErr) throw guardErr;
        }
        waveCount++;

        const waveNodes = [];
        const maxConcurrency = Cerberus.getInstance().getGitConcurrency();

        const pickCount = Math.min(2, maxConcurrency);

        while (waveNodes.length < pickCount && nodePool.length > 0) {
          waveNodes.push(nodePool.shift());
        }

        if (waveNodes.length === 0) {
          if (waveCount === 1 || !activeCRS) {
            waveNodes.push(githubNode);
            if (githubNode.name) firstWaveNodes.add(githubNode.name);
          } else {
            if (waveCount > 5) break;
            const _sinceLastWave = Date.now() - lastWaveAt;
            if (firstWaveNodes.size > 0 && _sinceLastWave < WAVE_COOLDOWN) {
              await common.sleep(2000); continue;
            }
            waveNodes.push(githubNode);
            if (githubNode.name) firstWaveNodes.add(githubNode.name);
          }
        }

        if (waveNodes.length === 0) break;

        lastWaveAt = Date.now();
        Hades.O(`${RidColored} ${logTag} | 正在调度节点 [${waveNodes.map((n) => n.name).join(", ")}]`);
        for (const n of waveNodes) {
          if (!booked.includes(n.name)) {
            MiaoPluginMBT.grabNode(n.name);
            booked.push(n.name);
          }
        }

        activeCRS = new MBTQuoCRS(logger, Rid, logTag, colorCode, signal, Cer_SessionId);

        const v4Threshold = Proteus._setup.thresholdV4;
        const riskMode = !Number.isFinite(getNodeLatency(waveNodes[0])) || getNodeLatency(waveNodes[0]) > v4Threshold || udpReach === false;
        const orderedWave = waveNodes.sort((a, b) => getNodeLatency(a) - getNodeLatency(b));
        const waveSlice = diskSingle ? orderedWave.slice(0, 1) : UL ? orderedWave.slice(0, UL.maxConcurrent) : orderedWave;
        let cumulativeDelay = 0;
        waveSlice.forEach((node, index) => {
          const delay = getStartDelay(node, index, riskMode, cumulativeDelay);
          cumulativeDelay = delay;
          activeCRS.addTask(node.name, createTaskFactory(node, forceH1), false, delay);
        });

        if (retryTimer) clearInterval(retryTimer);
        const waveStartTime = Date.now();
        let BPPJob = false;
        retryTimer = setInterval(() => {
          if (activeCRS.closed) return;
          const now = Date.now();
          const elapsed = now - waveStartTime;
          const starved = activeCRS.tasks.size === 0 && activeCRS.pendingTimers.size === 0;

          if (useGitHubAsBackup && !UL && !diskTight && (elapsed >= 75000 || starved) && !BPPJob && !activeCRS.tasks.has("GitHub")) {
            BPPJob = true;
            activeCRS.addTask("GitHub", createTaskFactory(githubNode, forceH1), true, 0);
          }

          const status = activeCRS.getStatus();

          const maxConcurrent = diskSingle ? 1 : UL ? UL.maxConcurrent : 2;
          if ((starved || (!diskTight && status.activeCount < maxConcurrent)) && nodePool.length > 0) {
            const lSpd = status.leaderSpeed || 0;
            const lBytes = status.leaderBytes || 0;
            const needBoost =
              starved ||
              (status.activeCount === 0 && elapsed > 20000) ||
              (status.maxProgress < 30 && elapsed > 20000) ||
              (status.maxProgress < 80 && elapsed > 35000 && lSpd < 51200) ||
              (lBytes === 0 && elapsed > 35000) ||
              (status.maxProgress >= 99 && status.activeCount === 0);
            if (needBoost) {
              const need = starved ? maxConcurrent : maxConcurrent - status.activeCount;
              for (let i = 0; i < need && nodePool.length > 0; i++) {
                const nextNode = nodePool.shift();
                if (nextNode) {
                  activeCRS.addTask(nextNode.name, createTaskFactory(nextNode, forceH1), false, 0);
                  if (!booked.includes(nextNode.name)) {
                    MiaoPluginMBT.grabNode(nextNode.name);
                    booked.push(nextNode.name);
                  }
                  if (Cer_SessionId) {
                    try {
                      cerberus.pulse(Cer_SessionId, { event: "boost", state: "running" });
                    } catch {}
                  }
                }
              }
            }
          }

          if (!UL && status.activeCount === 0 && elapsed > 20000 && !activeCRS.tasks.has("GitHub") && useGitHubAsBackup) {
            activeCRS.addTask("GitHub", createTaskFactory(githubNode, forceH1), true, 1000);
          }
        }, 2000);

        let winnerResult = null;
        let winnerCommitted = false;
        try {
          winnerResult = await activeCRS.start();
          if (!winnerResult || !winnerResult.tempRepoPath) throw new Error("没拿到临时仓库路径，这次更新先停下");

          if (signal?.aborted) throw new Error(`提交前收到取消：${signal.reason}`);

          await MiaoPluginMBT.GitMutex.run(
            async () => {
              if (repoNum === 1 && !(await Ananke.Audit(path.join(winnerResult.tempRepoPath, "CowCoo/resources/html")))) {
                const fatalErr = new Error("核心资源目录缺失 (校验失败)");
                fatalErr.isFatal = true;
                throw fatalErr;
              }

              if (repoNum === 1) await NoticeMod?.pause?.();
              try {
                await Ananke.obliterate(finalLocalPath);
                await Ananke.rename(winnerResult.tempRepoPath, finalLocalPath);
              } finally {
                if (repoNum === 1) void NoticeMod?.resume?.({ scanNow: false }).catch(() => {});
              }
            },
            {
              id: commitLockId,
              instant: true
            }
          );
          winnerCommitted = true;

          const gitLog = await Nomos.getRepoLog(finalLocalPath, 1);
          if (Cer_SessionId) cerberus.finishSession(Cer_SessionId, true, { event: "commit-ok", message: "下载提交完成" });
          PoseidonSpear.recordResult(winnerResult.nodeName, true, winnerResult.metrics?.ewma_speed || winnerResult.metrics?.instant_speed || 0);
          return { success: true, nodeName: winnerResult.nodeName, error: null, gitLog, mode: MODE, modeMsg: logModeMsg };
        } catch (waveError) {
          if (!winnerCommitted && winnerResult?.tempRepoPath) queueTempCleanup(winnerResult.tempRepoPath, path.basename(winnerResult.tempRepoPath));
          if (waveError.isFatal) {
            if (activeCRS) activeCRS.stop();
            throw waveError;
          }
          const lBytes = activeCRS.getStatus().leaderBytes || 0;
          activeCRS.stop();
          for (const n of waveNodes) {
            MiaoPluginMBT.freeNode(n.name);
            booked = booked.filter((x) => x !== n.name);
          }
          const failBrief = PoseidonSpear.diagnose128(waveError?.stderr || "") || PoseidonSpear.sanitize(waveError?.stderr || waveError?.message || "").split("\n").filter(Boolean).slice(-1)[0]?.slice(0, 60) || "未知错误";
          waveFails.push(`${waveNodes.map((n) => n.name).join("/")}: ${failBrief}`);
          if (waveFails.length > 6) waveFails.shift();
          if (lBytes === 0) {
            zbWaves++;
            if (!forceH1 && zbWaves >= 2) {
              forceH1 = true;
              continue;
            }
            if (zbWaves >= 4) {
              if (Cer_SessionId) cerberus.finishSession(Cer_SessionId, false, { event: "circuit-breaker", code: "E_Zero_Byte_All", message: "连续零字节，这个节点先停了" });
              return { success: false, nodeName: "全部零字节", error: new Error(`连续零字节，换下一个节点试${waveFailSuffix()}`), mode: MODE, modeMsg: logModeMsg };
            }
          } else {
            zbWaves = 0;
          }

          if (MODE === "NATIVE" && !AirlockRetry) {
            AirlockRetry = true;
            MODE = "AIRLOCK_PROXY";
            zbWaves = 0;
            useAirlock = true;
            inheritEnv = false;

            const airlockNodes = mirrorNodes.filter((n) => PoseidonSpear.isLive(n.name)).sort((a, b) => getNodeLatency(a) - getNodeLatency(b));
            if (airlockNodes.length > 0) {
              nodePool.length = 0;
              nodePool.push(...airlockNodes);
              await Sleep_Abortable(1000, signal);
              continue;
            }
          }

          if (isShuttingDown || signal?.aborted) break;
          if (nodePool.length === 0) {
            if (useGitHubAsBackup) {
              nodePool.push(githubNode);
              useGitHubAsBackup = false;
              continue;
            }

            if (Cer_SessionId) cerberus.finishSession(Cer_SessionId, false, { event: "all-failed", code: waveError?.code, message: waveError?.message });
            const failErr = waveError || new Error("所有可用节点均尝试失败");
            failErr.message = `${failErr.message}${waveFailSuffix()}`;
            return { success: false, nodeName: "全部失败", error: failErr, mode: MODE, modeMsg: logModeMsg };
          }
          await Sleep_Abortable(2000, signal);
        }
      }
      if (Cer_SessionId) cerberus.finishSession(Cer_SessionId, false, { event: "exhausted", code: "E_All_Node_Failed", message: "所有可用节点均尝试失败" });
      return { success: false, nodeName: "全部失败", error: new Error(`所有可用节点均尝试失败${waveFailSuffix()}`), mode: MODE, modeMsg: logModeMsg };
        } catch (SmartErr) {
          Hades.E(`${RidColored} ${logTag} 调度失败:`, SmartErr);
          if (Cer_SessionId) cerberus.finishSession(Cer_SessionId, false, { event: "smart-failed", code: SmartErr?.code, message: SmartErr?.message });
          return { success: false, nodeName: "全部失败", error: SmartErr, mode: MODE, modeMsg: logModeMsg };
        } finally {
          for (const n of booked) MiaoPluginMBT.freeNode(n);
          SignalTrap.off("shutdown", onShutdown);
          if (retryTimer) clearInterval(retryTimer);
          if (forceCleanupTimer) clearInterval(forceCleanupTimer);
          if (activeCRS) {
            activeCRS.stop();
            await activeCRS.settle(2000).catch(() => {});
          }
        }
      }
    );
  }

  static async TestGitVoice(ClonePrefix, nodeName, logger = getCore()) {
    const Max_Retries = 3;
    const TIMEOUT = 15000;
    const Hades = getHades(logger);
    const repoPool = (await Nomos.CleanDataPool("RepoPool", logger)).map((url) => url.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/)?.[1]).filter(Boolean);

    if (repoPool.length === 0) {
      return {
        success: false,
        duration: Infinity,
        error: new Error("远端仓库池为空"),
        isDisguised: true,
        metrics: null
      };
    }

    const pickTarget = (excludeSet) => {
      const candidates = repoPool.filter((r) => !excludeSet.has(r));
      if (candidates.length === 0) return repoPool[0];
      return candidates[Math.floor(Math.random() * candidates.length)];
    };

    const triedTargets = new Set();
    let attempt = 0;
    let lastError = null;
    let accumulated_Metrics = { rx_bytes: 0, io_chunks: 0, instability: 0 };

    while (attempt < Max_Retries) {
      attempt++;
      const targetRepo = pickTarget(triedTargets);
      triedTargets.add(targetRepo);
      const cleanPrefix = ClonePrefix ? ClonePrefix.replace(/\/$/, "") : "";
      const isDirect = !cleanPrefix || /^https?:\/\/github\.com$/i.test(cleanPrefix);
      const actualUrl = isDirect ? `https://github.com/${targetRepo}.git` : `${cleanPrefix}/github.com/${targetRepo}.git`;
      const startTime = Date.now();
      const result = await MBTPipeControl("git", ["ls-remote", "--heads", actualUrl], { airlock: true }, TIMEOUT)
        .then((res) => {
          if (res.metrics) {
            accumulated_Metrics.rx_bytes += res.metrics.rx_bytes || 0;
            accumulated_Metrics.io_chunks += res.metrics.io_chunks || 0;
            accumulated_Metrics.instability += res.metrics.instability || 0;
          }
          return {
            success: true,
            duration: Date.now() - startTime
          };
        })
        .catch((err) => {
          if (err.metrics) {
            accumulated_Metrics.rx_bytes += err.metrics.rx_bytes || 0;
            accumulated_Metrics.io_chunks += err.metrics.io_chunks || 0;
            accumulated_Metrics.instability += err.metrics.instability || 0;
          }
          lastError = err;
          return null;
        });

      if (result) {
        return {
          success: true,
          duration: result.duration,
          metrics: accumulated_Metrics,
          isDisguised: true
        };
      }
    }

    return {
      success: false,
      duration: Infinity,
      error: lastError,
      isDisguised: true,
      metrics: accumulated_Metrics
    };
  }

  static async ProvisionPhase(e, logger = getCore(), stage = "full") {
    const Hades = getHades(logger);
    try {
      await MiaoPluginMBT.SSF();
      MiaoPluginMBT.MBTConfig = await Ananke.loadingConfig(MiaoPluginMBT.Paths.ConfigFilePath, DFC, Hades);

      if (stage === "core") return;

      const imageData = await MiaoPluginMBT.ImgMetaAC(true, Hades);
      MiaoPluginMBT._MetaCache = Object.freeze(imageData);
      await MiaoPluginMBT.MetaHub.AC(true);
      await MiaoPluginMBT.GenerateList(MiaoPluginMBT._MetaCache, Hades);

      if (MiaoPluginMBT.MBTConfig.Repo_Ops) {
        await MiaoPluginMBT.SCD(Hades);
      }
      void MiaoPluginMBT._refreshPanelSource(Hades, true).catch(() => {});

      if (stage === "full") {
        try {
          await Ananke.writeText(MiaoPluginMBT.Paths.ProvisionPath, new Date().toISOString());
        } catch (lockError) {
        }
      }
    } catch (error) {
      Hades.E(`部署阶段失败 (${stage}):`, error);
      if (e) {
        await DocHub.report(e, `安装设置 (${stage}阶段)`, error, "", Hades);
      }
      throw error;
    } finally {}
  }

  static async _GuardPanelDisk(e, logger = getCore()) {
    const Hades = getHades(logger);
    try {
      const mod = (PanelMod && typeof PanelMod.guardDeployMode === "function") ? PanelMod : (await PanelModule());
      if (typeof mod?.guardDeployMode === "function") {
        return await mod.guardDeployMode({ e, logger: Hades });
      }
    } catch (err) {
      Hades.W(`部署模式守卫执行失败: ${err?.message ?? err}`);
    }
    return { switched: false, freeBytes: null };
  }

  static async TestCaVoice(logger = getCore()) {
    const Hades = getHades(logger);
    const timeoutDuration = DFC.ProxyRepoTimeout;
    const maxRetries = 3;
    let attempt = 0;
    let harvest = [];
    let isSuccess = false;

    while (attempt < maxRetries && !isSuccess) {
      attempt++;
      const targetRawUrl = await Hermes.getRandomRawTarget(Hades);
      if (!targetRawUrl) {
        break;
      }

      const promises = DFC.F2Pool.map(async (proxy) => {
        const result = {
          name: proxy.name || "未命名",
          priority: proxy.priority || 999,
          ClonePrefix: proxy.ClonePrefix,
          TestUrlPrefix: proxy.TestUrlPrefix,
          rawCap: proxy.rawCap !== false,
          protocol: "HTTP",
          speed: Infinity
        };

        let testUrl = "";
        if (proxy.name === "GitHub") {
          testUrl = targetRawUrl;
        } else if (proxy.TestUrlPrefix) {
          testUrl = Hermes.BuildMirrProbe(proxy.TestUrlPrefix, targetRawUrl);
        }

        if (testUrl) {
          try {
            const latResult = await Hermes.ProbeSpeed(testUrl, timeoutDuration);
            if (latResult.success) {
              result.speed = latResult.data;
            }
          } catch (err) {
            result.speed = Infinity;
          }
        }
        return result;
      });

      const settled_rows = await Promise.allSettled(promises);
      harvest = settled_rows.map((item, index) => {
        if (item.status === "fulfilled") return item.value;
        const proxy = DFC.F2Pool[index] || {};
        return {
          name: proxy.name || `Node-${index}`,
          priority: proxy.priority || 999,
          ClonePrefix: proxy.ClonePrefix,
          TestUrlPrefix: proxy.TestUrlPrefix,
          rawCap: proxy.rawCap !== false,
          protocol: "HTTP",
          speed: Infinity
        };
      });

      const validNodes = harvest.filter((r) => r.speed !== Infinity);
      if (validNodes.length > 0) {
        isSuccess = true;
      }
    }

    return harvest;
  }

  static async AdaptiveSpeed(HttpResultMap, GitRTTs, logger = getCore(), preferDirect = false) {
    const Hades = getHades(logger);
    if (preferDirect) {
      const githubNode = HttpResultMap.find((n) => n.name === "GitHub");
      if (githubNode?.speed !== Infinity) {
        return [{ ...githubNode, gitResult: { success: true }, protocol: "GIT", latency: githubNode.speed }];
      }
    }

    if (!Array.isArray(GitRTTs)) {
      GitRTTs = [];
    }

    const Unverified_Penalty = 5000;
    const Priority_Factor = 50;
    const Jitter_Penalty_Factor = 20;
    const gitEliteNodesMap = new Map(GitRTTs.filter((n) => n.gitResult?.success).map((n) => [n.name, n.gitResult]));
    const nodeList = HttpResultMap.map((node) => {
      const gitResult = gitEliteNodesMap.get(node.name);
      const isGitReliable = gitResult?.success && gitResult.duration > 100;
      const protocol = isGitReliable ? "GIT" : "HTTP";
      const rawLatency = isGitReliable ? gitResult.duration : node.speed;

      let trustPri = 999;
      let bonus = 0;

      const prefix = node.ClonePrefix ? node.ClonePrefix.trim() : null;

      if (node.name === "GitHub") {
        trustPri = 500;
      } else if (prefix && MiaoPluginMBT.#TopoMap.has(prefix)) {
        trustPri = MiaoPluginMBT.#TopoMap.get(prefix);
      } else {
        trustPri = 999;
        bonus = Unverified_Penalty;
      }

      const instability = gitResult?.metrics?.instability || 0;
      const jitterPenalty = instability * Jitter_Penalty_Factor;
      const score = rawLatency + trustPri * Priority_Factor + bonus + jitterPenalty;

      return {
        ...node,
        priority: trustPri,
        gitResult: isGitReliable ? gitResult : { success: true, isRelief: true },
        protocol,
        latency: rawLatency,
        instability,
        score: score
      };
    });

    nodeList.sort((a, b) => a.score - b.score);
    return nodeList.filter((n) => n.latency !== Infinity);
  }

  static async Oshirase(msg, e = null, delay = 0, logger = null) {
    const deliver = MasterMsg?.oshirase ?? MasterMsg?.sendMasterMsg;
    if (typeof deliver !== "function") return false;
    const res = await deliver.call(MasterMsg, msg, e, delay, { logger, waitMs: 5000 });
    return !!res?.ok;
  }

  async ReconcileTask() {
    if (!this.logger) this.logger = Hades;
    const zzzIns = await Ananke.Audit(MiaoPluginMBT.Paths.ZZZPluginPath);
    const waveIns = await Ananke.Audit(MiaoPluginMBT.Paths.WavesPluginPath);
    const repoContext = { zIn: zzzIns, wIn: waveIns };
    const repo1State = await MiaoPluginMBT.GetRepoState(1, repoContext, { ExistsDis: true });
    if (!repo1State?.exists) {
      return;
    }
    const Marking = await Ananke.Audit(MiaoPluginMBT.Paths.ProvisionPath, false);
    if (!Marking) await Ananke.writeText(MiaoPluginMBT.Paths.ProvisionPath, new Date().toISOString()).catch(() => {});
    try {
      Nomos.ensureCRP({ force: true, logger: this.logger, busyWaitMs: 60000 }).catch(() => {});
      await this.Reconcile(null, true);
    } catch (error) {
      HadesEntry({}, this.logger).E("定时更新执行出错:", error);
    }
  }

  static async acquireChain(logger = getCore()) {
    const Hades = HadesEntry({}, logger);
    let globalSenseChain = null;
    try {
      const envData = await Hermes.getEnvInfo(Hades);
      globalSenseChain = await Proteus.sense(envData, Infinity, Hades);
    } catch {}
    return globalSenseChain;
  }

  async CronSweep() {

    const LockStatus = getLockStatus();

    for (const { lock, name, maxAge } of LockStatus) {
      const stats = lock.getStats();
      if (stats.locked && stats.uptime > maxAge) {
        lock.emergencyReset("CronSweep清理僵死锁");
      }
    }

    const cleanTasks = [
      Ananke.obliterate(MiaoPluginMBT.Paths.TempDownloadPath, 3, 500),
      (async () => {
        try {
          const targets = await getTempHtmlTargets(Temp_Html_Cron_Keywords);
          await Promise.all(targets.map((p) => Ananke.obliterate(p)));
        } catch (e) {
          if (e.code !== "ENOENT") {}
        }
      })(),
      Morpheus.housekeeping(this.logger),
      Themis.sweep({ maxAgeMs: 24 * 60 * 60 * 1000 }),
      (async () => {
        try {
          const raw = Number(MiaoPluginMBT.MBTConfig?.IRMs ?? -1);
          const idleMs = (raw === -1 || !Number.isFinite(raw)) ? (DockerMod?.isDockerEnv?.() ? 15 * 60 * 1000 : 0) : raw;
          if (idleMs > 0 && Morpheus.browserAlive && Morpheus.idleAge > idleMs) await Morpheus.closeBrowser();
        } catch {}
      })(),
      (async () => {
        try {
          const lockFile = MiaoPluginMBT.Paths.ProvisionPath;
          const Marking = await Ananke.Audit(lockFile, false);
          if (!Marking) return;
          const repoExists = await MiaoPluginMBT.ICI();
          if (!repoExists) {
            await Ananke.obliterate(lockFile);
          }
        } catch {}
      })(),
      (async () => {
        try {
          const gitDir = path.join(MiaoPluginMBT.Paths.YzPath, "temp", "CowCoo", "Network", "CowCooResPool", ".git");
          if (fs.existsSync(gitDir)) {
            await MBTPipeControl("git", ["gc", "--auto", "--quiet"], { cwd: path.dirname(gitDir), Rid: "CronGC", caDisabled: true }, 15000).catch(() => {});
          }
        } catch {}
      })()
    ];

    await Promise.allSettled(cleanTasks);

    const ensureDirs = [
      MiaoPluginMBT.Paths.TempNiuPath,
      MiaoPluginMBT.Paths.TempDownloadPath,
      path.dirname(MiaoPluginMBT.Paths.HarmaPath)
    ];
    await Promise.all(ensureDirs.map((p) => Ananke.mkdirs(p).catch(() => {})));
  }

  static async EnsureReady(e, logger = getCore()) {
    const Hades = HadesEntry({}, logger);
    const states = MiaoPluginMBT.LifecycleStates;
    const lifecycleState = MiaoPluginMBT._getLifecycleState();

    if (lifecycleState === states.TEARING_DOWN) {
      await Pheme.notReady(e);
      return false;
    }

    if (lifecycleState === states.UNINITIALIZED) {
      try {
        await MiaoPluginMBT.init(Hades);
      } catch (err) {}
    }

    if (MiaoPluginMBT._getLifecycleState() === states.READY && !MiaoPluginMBT.InitPromise) {
      MiaoPluginMBT.InitPromise = Promise.resolve(true);
    }

    const pendingInit = MiaoPluginMBT.InitPromise || MiaoPluginMBT.#pendingInit;
    if (!pendingInit) {
      await Pheme.initFail(e);
      return false;
    }

    let ready = false;
    try {
      await pendingInit;
      ready = MiaoPluginMBT._getLifecycleState() === states.READY && !!MiaoPluginMBT.BootStrap;
    } catch (err) {
      ready = false;
    }

    if (!ready) {
      await Pheme.notReady(e);
      return false;
    }

    return true;
  }

  async CheckInit(e) {
    this.PFSCReady = await MiaoPluginMBT.EnsureReady(e, this.logger || getCore());
    return this.PFSCReady;
  }

  async Provision(e) {
    const Hades = this.logger;
    let HotSwap = false;

    if (!MiaoPluginMBT.BootStrap) {
      try {
        MiaoPluginMBT.MBTConfig = await Ananke.loadingConfig(MiaoPluginMBT.Paths.ConfigFilePath, DFC, Hades);
      } catch {}
    } else {
      await MiaoPluginMBT.InitPromise;
    }

    const startTime = Date.now();
    const repoManifest = [];

    const MBTProcc = MiaoPluginMBT.MBTProcc;
    let allSuccess = false;

    if (!(await MiaoPluginMBT.OpsGate(e, "Provision", { cooldown: 120, deferSet: true }))) return true;

    try {
      const RPD = await Nomos.ensureCRP({
        force: true,
        logger: Hades,
        busyWaitMs: 60000
      });
      if (!RPD) {
        throw new Error("前置库没能同步下来，先把现有内容用着");
      }
      await FaultRulesModule();
      const ctxReady = await MiaoPluginMBT._CtxPrep(Hades);
      if (!ctxReady) {
        throw new Error("节点配置没读出来，检查一下配置文件还在不在");
      }

      try {
        await Ananke.mkdirs(MiaoPluginMBT.Paths.TempDownloadPath);
        const uniqueTestFile = path.join(MiaoPluginMBT.Paths.TempDownloadPath, `write_test_${Date.now()}.tmp`);
        await Ananke.writeText(uniqueTestFile, "test");
        await Ananke.obliterate(uniqueTestFile);
      } catch {
        throw new Error(`临时目录写不进去，检查这个目录的权限：${MiaoPluginMBT.Paths.TempDownloadPath}`);
      }

      const zzzIns = await Ananke.Audit(MiaoPluginMBT.Paths.ZZZPluginPath);
      const wavesIns = await Ananke.Audit(MiaoPluginMBT.Paths.WavesPluginPath);
      const repoContext = { zIn: zzzIns, wIn: wavesIns };

      const BMF = async (id) => {
        const state = await MiaoPluginMBT.GetRepoState(id, repoContext, { ExistsDis: true });
        if (!state) return { repo: id, status: "skipped", nodeName: "未配置", success: true, reason: "仓库元信息缺失" };
        if (state.exists) {
          return { repo: id, status: "skipped", nodeName: "本地", success: true, reason: "本地已存在" };
        }
        const isUrlValid = typeof state.url === "string" && MiaoPluginMBT._CheckCtx(state.url);
        if (!isUrlValid) {
          return { repo: id, status: "skipped", nodeName: "未配置", success: true, reason: "仓库地址缺失或无效" };
        }
        if (!state.isEnabled) {
          const reason = state.depsMet ? "未配置或禁用" : "依赖未满足";
          return { repo: id, status: "skipped", nodeName: "未配置", success: true, reason };
        }
        return { repo: id, status: "pending", nodeName: "等待中", success: false, reason: "可下载" };
      };

      for (let i = 1; i <= 6; i++) repoManifest.push(await BMF(i));

      const pendingRepos = repoManifest.filter((r) => r.status === "pending");
      if (repoManifest.every((r) => r.status === "skipped" && r.nodeName === "本地")) {
        return Pheme.quote(e, `咕咕牛图库的资产均已存在。`);
      }
      if (pendingRepos.length === 0) {
        const blocked = repoManifest
          .filter((r) => r.status === "skipped" && r.nodeName !== "本地")
          .map((r) => `仓库${r.repo}:${r.reason || "未配置"}`)
          .join("；");
        return Pheme.quote(e, `咕咕牛未发现可下载仓库已跳过下载流程。${blocked ? `\n${blocked}` : ""}`);
      }

      const coreManifest = repoManifest.find((r) => r.repo === 1);
      if (coreManifest && coreManifest.status !== "pending" && coreManifest.nodeName !== "本地") {
        return Pheme.quote(e, `仓库地址没认出来，检查一下地址对不对。${coreManifest.reason ? ` (${coreManifest.reason})` : ""}`);
      }

      const HttpResultMap = await MiaoPluginMBT.TestCaVoice(Hades);
      let validNodes = [];
      let capturedMode = "UNKNOWN";
      let capturedModeMsg = "未执行下载任务";

      try {
        const sortedNodes = await this._VoiceCore(e, Hades, HttpResultMap, [], startTime);
        validNodes = sortedNodes;
        await Pheme.quote(e, "测速结果仅供参考，实际下载将根据动态决策选择最佳方式");
      } catch (err) {
        validNodes = HttpResultMap.filter((r) => r.speed !== Infinity).sort((a, b) => a.speed - b.speed);
      }

      MiaoPluginMBT.OpsSetCooldown("Provision", e.user_id, 120);

      const globalSenseChain = await Promise.race([
        MiaoPluginMBT.acquireChain(Hades),
        new Promise((_, reject) => setTimeout(() => reject(new Error("态势感知获取超时")), 30000))
      ]).catch((err) => {
        return null;
      });

      if (validNodes.length === 0) {
        validNodes = [{ name: "GitHub", ClonePrefix: "https://github.com/", protocol: "HTTPS", speed: Infinity }];
      }

      const deployRepo = async (repoTask) => {
        const repoNum = repoTask.repo;
        const repoStart = Date.now();
        const meta = Nomos.MetaNum(repoNum);
        if (!meta) throw new Error(`没有 ${repoNum} 这个仓库编号`);
        const repoPath = MiaoPluginMBT.Paths[meta.pathKey];
        const repoUrl = Nomos.getRepoUrl(repoNum, MiaoPluginMBT.MBTConfig);
        let TheGrid = MiaoPluginMBT._PruneFatigue(validNodes);
        if (TheGrid.length === 0) TheGrid = validNodes;

        const branch = MiaoPluginMBT.MBTConfig.RepoBranch || "main";
        const runtimeContext = new RuntimeCtx();
        let senseChain = globalSenseChain;
        if (!senseChain) {
          const envData = await Hermes.getEnvInfo(Hades);
          const bestMirror = TheGrid.find((n) => n.name !== "GitHub" && PoseidonSpear.isLive(n.name));
          const mirrorSpeed = bestMirror ? bestMirror.time || Infinity : Infinity;
          senseChain = await Proteus.sense(envData, mirrorSpeed, Hades);
        }
        runtimeContext.vectors = senseChain.vector;
        runtimeContext.decision = senseChain;
        const cerberus = Cerberus.getInstance();
        const sessionId = cerberus.beginSession({
          repo: repoNum,
          repoName: meta.name,
          source: "Provision"
        });
        cerberus.pulse(sessionId, { event: "session-start", state: "running", progress: 0, bytes: 0 });

        const result = await MiaoPluginMBT.SmartTaskHeavy(runtimeContext, repoNum, repoUrl, branch, repoPath, e, Hades, TheGrid, MBTProcc, null, null, sessionId);

        const repoElapsed = Date.now() - repoStart;
        const bestNode = TheGrid[0];
        result.duration = `${(repoElapsed / 1000).toFixed(1)}s`;
        result.latency = bestNode?.speed && bestNode.speed !== Infinity ? `${bestNode.speed}ms` : "-";

        if (result.mode) {
          capturedMode = result.mode;
          capturedModeMsg = result.modeMsg;
        }

        const item = repoManifest.find((r) => r.repo === repoNum);
        if (item) {
          item.status = result.success ? "success" : "fail";
          item.nodeName = result.nodeName;
          item.error = result.error;
          item.success = result.success;
        }

        if (!result.success) {
          if (repoNum === 1) throw new Error(`核心仓库没下下来：${result.error?.message}`);
          else Hades.W(`附属仓库 ${repoNum} 下载失败: ${result.error?.message}`);
          return result;
        }

        if (validNodes.length >= 3) MiaoPluginMBT._BenchNode(result.nodeName.split("(")[0]);

        if (repoNum === 1) {
          HotSwap = true;
          await MiaoPluginMBT.ProvisionPhase(e, Hades, "core");
          const sendReliefMsg = async () => {
            await Pheme.send(e, "--『咕咕牛🐂』--\n核心仓已部署✅️\n开始聚合下载附属仓库...");
          };

          try {
            const ViewProps = {
              nodeName: result.nodeName
            };

            const imgBuffer = await Morpheus.shot("Core_Repo_Download", {
              tplName: "sync/core_repo_download.html",
              data: ViewProps,
              logger: Hades,
              width: 414,
              pageBoundingRect: { selector: "body" },
              Transparent_Background: true
            });

            if (imgBuffer) {
              await MiaoPluginMBT.ReplyImg(e, imgBuffer, "核心仓部署图片发送失败已文本通知。", Hades);
            } else {
              await sendReliefMsg();
            }
          } catch (err) {
            await sendReliefMsg();
          }
        }
        return result;
      };

      const repo1Task = repoManifest.find((r) => r.repo === 1 && r.status === "pending");
      if (repo1Task) {
        await deployRepo(repo1Task);
      }

      const assJobs = repoManifest.filter((r) => r.repo !== 1 && r.status === "pending");
      if (assJobs.length > 0) {
        const Max_Concurrency = 2;
        const executing = [];
        let cumulativeDelay = 0;

        for (const task of assJobs) {
          const jitter = MBTMath.Range(3000, 6000);
          cumulativeDelay += jitter;

          const jobWrapper = (async () => {
            await common.sleep(cumulativeDelay);
            return deployRepo(task);
          })();

          const p = jobWrapper.then(() => {
            executing.splice(executing.indexOf(p), 1);
          });

          executing.push(p);
          if (executing.length >= Max_Concurrency) {
            await Promise.race(executing);
          }
        }
        await Promise.all(executing);
      }

      const FetchSuccess = repoManifest.every((r) => r.status !== "fail");
      let setupSuccess = false;

      await MiaoPluginMBT._GuardPanelDisk(e, Hades);

      try {
        await MiaoPluginMBT.ProvisionPhase(e, Hades, "full");
        await FaultRulesModule();
        MiaoPluginMBT._applyLifecycleState(MiaoPluginMBT.LifecycleStates.READY);
        MiaoPluginMBT.InitPromise = Promise.resolve(true);
        MiaoPluginMBT.PFSCReady = true;
        setupSuccess = true;
        await Post_Deploy_Mount(Hades);
        void MiaoPluginMBT._syncPanelSource(Hades).catch(() => {});
      } catch (setupError) {
        Hades.E(`安装部署失败:`, setupError);
        await DocHub.report(e, "安装部署 (full)", setupError, "所有仓库已下载，但最终配置失败。", Hades);
      }

      allSuccess = FetchSuccess && setupSuccess;
      await this._Debrief(e, repoManifest, startTime, allSuccess);

      if (HotSwap) {
        const BootWrapper = Moirai.slot(Boot_Slot);
        const BootCtrl = MiaoPluginMBT._bootCtrl;
        if (BootCtrl?.hotswapTimer) {
          clearTimeout(BootCtrl.hotswapTimer);
          BootCtrl.hotswapTimer = null;
        }

        const doSync = async () => {
          const trap = Moirai.slot(Trap_Slot)?.value;
          if (trap?._isShuttingDown) return;
          try {
            await MiaoPluginMBT.SSF();
          } catch (err) {
            Hades.E(`同步核心失败:`, err);
          }
        };

        if (BootCtrl && BootWrapper?.value === BootCtrl) {
          BootCtrl.hotswapTimer = setTimeout(async () => {
            BootCtrl.hotswapTimer = null;
            if (BootCtrl.disposed || Moirai.slot(Boot_Slot) !== BootWrapper) return;
            await doSync();
          }, 10000);
        } else if (!BootCtrl) {
          setTimeout(() => doSync(), 10000);
        }
      }
    } catch (error) {
      Hades.E(`下载流程顶层执行出错:`, error);
      if (e) {
        const ctxInfo = `耗时: ${((Date.now() - startTime) / 1000).toFixed(1)}s`;
        await DocHub.report(e, "下载流程", error, ctxInfo, Hades);
      }
    } finally {
      MBTProcc.killAll("SIGTERM", "Provision 下载流程结束");
      if (!allSuccess) MiaoPluginMBT.OpsClearCooldown("Provision", e.user_id);
    }
    return true;
  }

  async _Debrief(e, repoManifest, startTime, allSuccess) {
    const HiddenRepos = [5, 6];
    const errorList = [];
    const results = repoManifest
      .filter((r) => !HiddenRepos.includes(r.repo))
      .map((r) => {
        const name = RepoDisplayMap[r.repo] ?? `仓库 ${r.repo}`;

        if (r.status === "skipped") {
          return r.nodeName === "本地"
            ? { name, text: "已存在", statusClass: "status-local", nodeName: "本地" }
            : { name, text: "未配置", statusClass: "status-na", nodeName: "N/A" };
        }

        if (r.status === "success") {
          const text = r.repo === 1 ? "已部署" : "已下载";
          return { name, text, statusClass: "status-ok", nodeName: r.nodeName };
        }

        if (r.status === "fail" && r.error) {
          const formattedError = DocHub._diagnose(`下载${name}`, r.error, "");
          let errorReportText = `--- ${name} 下载失败 ---\n`;
          errorReportText += `${formattedError.summary}\n\n`;
          errorReportText += `**可能原因与建议**\n${formattedError.suggestions}\n\n`;
          if (r.error.stderr || r.error.stdout) {
            errorReportText += `**相关Git输出**\n${formattedError.contextInfo}`;
          }
          errorList.push(errorReportText);
        }

        return {
          name,
          text: "失败",
          statusClass: "status-fail",
          nodeName: r.nodeName ?? "异常"
        };
      });

    const successCount = results.filter((r) => ["status-ok", "status-local"].includes(r.statusClass)).length;
    const configuredCount = results.length;
    const percent = configuredCount > 0 ? Math.round((successCount / configuredCount) * 100) : 0;
    const stars = "★".repeat(successCount) + "☆".repeat(Math.max(0, configuredCount - successCount));
    const failedRepos = repoManifest.filter((r) => r.status === "fail");
    const failDetailText =
      failedRepos.length > 0
        ? `\n失败详情：${failedRepos
            .map((r) => {
              const name = RepoDisplayMap[r.repo] ?? `仓库 ${r.repo}`;
              const errCode = r.error?.code ? `(${r.error.code})` : "";
              const errMsg = r.error?.message ?? "未知错误";
              return `${name}${errCode}:${errMsg}`;
            })
            .join("；")}`
        : "";

    const ViewProps = {
      results,
      allOk: allSuccess,
      completedCount: successCount,
      configuredCount,
      completionRateRounded: percent,
      stars,
      duration: ((Date.now() - startTime) / 1000).toFixed(1),
      dividerProgress: configuredCount > 0 ? Math.round((successCount / configuredCount) * 100) : 0
    };

    try {
      const imgBuffer = await Morpheus.shot("Download", {
        tplName: "sync/download.html",
        data: ViewProps,
        logger: this.logger,
        width: 815,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });

      if (imgBuffer) {
        try {
          await MiaoPluginMBT.ReplyImg(e, imgBuffer, "下载报告图片没发出去，下面是文字回执。", this.logger);
        } catch (sendErr) {
          HadesEntry({}, this.logger).E("下载报告图片发送失败:", sendErr);
          await Pheme.quote(e, `任务结束，报告图片没发出去，下面是文字回执。${failDetailText}`);
        }
      } else {
        await Pheme.genFail(e, "report");
      }

      if (allSuccess) {
        e.replyed || (await Pheme.send(e, "咕咕牛成功进入喵喵里面！").catch(() => {}));
        await common.sleep(1500);
        await Pheme.quote(e, "建议先设好净化等级，不然 R18 内容会照发。#咕咕牛设置净化等级1 可以挡掉 R18 内容。");
      } else {
        await Pheme.send(e, `咕咕牛有几个附属仓库没下成功，重发一次 #下载咕咕牛 会把没下完的补上。${failDetailText}`);
        if (errorList.length > 0 && e) {
          await common.sleep(500);
          try {
            await Pheme.forward(e, errorList, "咕咕牛下载失败详情");
          } catch (fwdError) {
            HadesEntry({}, this.logger).E("下载失败详情转发失败:", fwdError);
          }
        }
      }
    } catch (err) {
      HadesEntry({}, this.logger).E("下载报告流程执行出错:", err);
      await Pheme.genFail(e, "report");
    }
  }

  async _ResolveRunMode(envInfo, mirrorSpeed = Infinity, senseChain = null, Hades = console) {
    const chain = senseChain || (await Proteus.sense(envInfo, mirrorSpeed, Hades));
    const netMode = chain.mode;
    const proxyContext = chain.vector.proxyContext;
    const v6Lat = chain.vector.v6Lat;

    let runModeMsg = chain.desc;

    const isProxyInject = (netMode === Proteus.State.NATIVE || netMode === Proteus.State.IDLE_AGENT) && proxyContext;
    if (netMode === Proteus.State.V6_TURBO && Number.isFinite(v6Lat)) {
      runModeMsg = `${runModeMsg} -> 强制 GitHub [${v6Lat}ms]`;
    } else if (isProxyInject) {
      const proto = proxyContext.protocol || "http";
      runModeMsg += ` [注入:${proto.toUpperCase()}:${proxyContext.port}]`;
    }

    return { runModeMsg };
  }

  async TestVoice(e) {
    const Hades = this.logger;
    await Pheme.quote(e, "正在测速，结果出来就发给你。");

    const startTime = Date.now();
    const taskCoreProbe = MiaoPluginMBT.TestCaVoice(Hades).then(async (httpResults) => {
      const validNodes = httpResults.filter((r) => r.speed !== Infinity);
      const gitPromises = validNodes.map((n) => MiaoPluginMBT.TestGitVoice(n.ClonePrefix, n.name, Hades).then((res) => ({ name: n.name, gitResult: res })));
      const gitResults = await Promise.all(gitPromises);
      return { httpResults, gitResults };
    });

    try {
      const { httpResults, gitResults } = await taskCoreProbe;
      await this._VoiceCore(e, Hades, httpResults, gitResults, startTime);
    } catch (err) {
      Hades.E(`测速异常:`, err);
      await Pheme.send(e, "测速过程中发生错误，请查看日志。");
      await DocHub.report(e, "咕咕牛测速", err, "", Hades);
    }
    return true;
  }

  async _VoiceCore(e, Hades, httpResults, gitResults = [], startTime) {
    const taskEnvInfo = Hermes.getEnvInfo(Hades).catch(() => ({}));

    const sortedNodes =
      gitResults?.length > 0
        ? await MiaoPluginMBT.AdaptiveSpeed(httpResults, gitResults, Hades)
        : httpResults.filter((r) => r.speed !== Infinity).sort((a, b) => a.speed - b.speed);

    try {
      const envInfo = await taskEnvInfo;
      const bestMirror = httpResults.find((r) => r.name !== "GitHub" && Number.isFinite(r.speed));
      const mirrorSpeed = bestMirror ? bestMirror.speed : Infinity;
      const senseChain = await Proteus.sense(envInfo, mirrorSpeed, Hades);
      const vector = senseChain.vector;

      let rxBytes = 0;
      let ioChunks = 0;

      if (gitResults && gitResults.length > 0) {
        gitResults.forEach((item) => {
          if (item.gitResult && item.gitResult.metrics) {
            rxBytes += item.gitResult.metrics.rx_bytes || 0;
            ioChunks += item.gitResult.metrics.io_chunks || 0;
          }
        });
      }

      const trafficFormatted = await Ananke.measure(rxBytes, true);

      const ping = async (host, port = 443) => {
        const start = Date.now();
        try {
          await Hermes.TcpProbe(host, port, 2000);
          return Date.now() - start;
        } catch {
          return Infinity;
        }
      };

      const [baiduMs, googleMs, githubMs, gitcodeMs] = await Promise.all([
        ping("www.baidu.com", 443),
        ping("www.google.com", 443),
        ping("github.com", 443),
        ping("gitcode.com", 443)
      ]);

      const maskIp = (ip) => {
        if (!ip || ip === "N/A") return "N/A";
        if (ip.includes(".")) return ip.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)/, "$1.*.*.$4");
        if (ip.includes(":")) {
          const parts = ip.split(":");
          if (parts.length >= 2) return `${parts[0]}:*:*:*:*:*:*:${parts[parts.length - 1]}`;
          return ip.replace(/((?:[\da-fA-F]{1,4}:){2})(?:[\da-fA-F]{1,4}:)+((?:[\da-fA-F]{1,4}:){1})/, "$1****:$2");
        }
        return ip;
      };

      const extractCC = (src) => {
        return (
          src?.countryCode ||
          src?.country_code ||
          src?.country ||
          src?.geoData?.countryCode ||
          src?.geoData?.country_code ||
          src?.geoData?.country ||
          src?.data?.country_code ||
          src?.data?.country ||
          ""
        );
      };

      const network = envInfo.network || {};
      const inference = envInfo.inference || envInfo;

      let nativeV4Raw = network.native?.v4Ip || inference.v4Ip || "N/A";
      const nativeV4CC = extractCC(network.native || inference);
      const nativeV4 = maskIp(nativeV4Raw);

      const nativeV6Raw = network.native?.v6Ip || inference.v6Ip || "N/A";
      const nativeV6 = maskIp(nativeV6Raw);

      let browserV4Raw = network.browser?.v4?.ip || "N/A";
      let browserV4CC = extractCC(network.browser?.v4);
      if (!browserV4CC && browserV4Raw !== "N/A" && browserV4Raw === (network.native?.v4Ip || inference.v4Ip)) {
        browserV4CC = extractCC(network.native || inference);
      }
      const browserV4 = maskIp(browserV4Raw);

      const browserV6Raw = network.browser?.v6?.ip || "N/A";
      const browserV6 = maskIp(browserV6Raw);

      const geoSource = network.browser?.v4 || network.native || inference;
      const country = geoSource.country || geoSource.country_name || geoSource.country_code;
      const region = geoSource.regionName || geoSource.region || geoSource.region_name;
      const city = geoSource.city || geoSource.city_name;
      const isp = geoSource.isp || geoSource.org || geoSource.as;

      let geoParts = [];
      if (country) geoParts.push(country);
      if (region && region !== country) geoParts.push(region);
      if (city && city !== region && city !== country) geoParts.push(city);

      let clientGeo = geoParts.join(" / ") || "未知地区";
      if (isp) clientGeo += ` [${isp}]`;

      const { runModeMsg } = await this._ResolveRunMode(envInfo, mirrorSpeed, senseChain, Hades);

      const p1Stats = httpResults
        .filter((s) => s.name !== "GitHub")
        .map((s, i) => {
          let gitData = null;
          let isGitOk = false;
          if (gitResults && gitResults.length > 0) {
            gitData = gitResults.find((g) => g.name === s.name)?.gitResult;
            isGitOk = gitData?.success;
          }

          const isHttpOk = Number.isFinite(s.speed);
          const isGitDurOk = gitData && Number.isFinite(gitData.duration);

          let statusText = "超时";
          if (isHttpOk) statusText = `H:${s.speed}ms`;
          if (isGitDurOk) {
            statusText += ` / G:${gitData.duration}ms`;
          }

          return {
            id: String(i + 1).padStart(2, "0"),
            name: s.name,
            priority: s.priority,
            statusText: statusText,
            latencyColorClass: !isHttpOk ? "latency-timeout" : s.speed > 2000 ? "latency-yellow" : "latency-green",
            barColorClass: !isHttpOk ? "bar-red" : s.speed > 2000 ? "bar-yellow" : "bar-green",
            statusClass: isHttpOk || isGitOk ? "status-ok" : "status-timeout",
            isBest: sortedNodes[0]?.name === s.name,
            isFailed: !isHttpOk && !isGitOk
          };
        });

      const aliveCount = p1Stats.length;
      const deadCount = p1Stats.filter((s) => s.isFailed).length;

      const p2Stats = [
        { name: "Baidu", val: vector.cnLink, rtt: baiduMs, icon: "https://api.iconify.design/simple-icons:baidu.svg?color=%23ffffff" },
        { name: "Google", val: vector.globalLink, rtt: googleMs, icon: "https://api.iconify.design/logos:google-icon.svg" },
        { name: "GitHub", val: vector.bizLink, rtt: githubMs, icon: "https://api.iconify.design/simple-icons:github.svg?color=%23ffffff" },
        { name: "Gitcode", val: true, rtt: gitcodeMs, icon: "https://api.iconify.design/simple-icons:gitcode.svg?color=%23C71D23" }
      ].map((item, i) => {
        const isOk = item.rtt !== Infinity;
        return {
          id: String(i + 1).padStart(2, "0"),
          name: item.name,
          priority: 2,
          statusText: isOk ? `${item.rtt}ms` : "阻断",
          statusClass: isOk ? "status-ok" : "status-timeout",
          logoUrl: item.icon
        };
      });

      const failRate = aliveCount > 0 ? ((deadCount / aliveCount) * 100).toFixed(1) : "0.0";

      const proxyPorts = senseChain.nyxProxies || [];
      const bestPorts = proxyPorts.slice(0, 4).map((p) => `${p.port}(${p.score})`);

      const ViewProps = {
        speeds: { priority1: p1Stats, priority2: p2Stats },
        duration: ((Date.now() - startTime) / 1000).toFixed(1),
        runModeMsg,
        nativeV4,
        nativeV6,
        nativeV4CC,
        browserV4,
        browserV6,
        browserV4CC,
        trafficFormatted,
        ioChunks,
        aliveCount,
        deadCount,
        failRate,
        bestPorts
      };

      const shotName = Nomos.isDeployed ? "US-SpeedTest" : "DL-SpeedTest";
      const imgBuffer = await Morpheus.shot(shotName, {
        tplName: "sync/speedtest.html",
        data: ViewProps,
        logger: Hades,
        width: 640,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true
      });

      if (imgBuffer) {
        await Pheme.img(e, imgBuffer, "测速报告图片发送失败已文本回执。", Hades);
      } else {
        await Pheme.genFail(e, "speedtest");
      }
    } catch (err) {
      Hades.E(`测速报告生成异常:`, err);
      await Pheme.genFail(e, "speedtest");
      await DocHub.report(e, "测速报告生成", err, "", Hades);
    }

    return sortedNodes;
  }

  static async HydrateCore(e, isScheduled = false, logger = getCore()) {
    const Hades = HadesEntry({}, logger);
    try {
      MiaoPluginMBT.MBTConfig = await Ananke.loadingConfig(MiaoPluginMBT.Paths.ConfigFilePath, DFC, Hades);
      const imageData = await MiaoPluginMBT.ImgMetaAC(true, Hades);
      MiaoPluginMBT._MetaCache = Object.freeze(imageData);
      await MiaoPluginMBT.MetaHub.AC(true);
      await MiaoPluginMBT.SSF();
      await MiaoPluginMBT.GenerateList(MiaoPluginMBT._MetaCache, Hades);
      if (MiaoPluginMBT.MBTConfig.Repo_Ops) await MiaoPluginMBT.SCD(Hades);
      void MiaoPluginMBT._refreshPanelSource(Hades, true).catch(() => {});
    } catch (error) {
      Hades.E(`更新后设置应用失败:`, error);
      if (!isScheduled && e) await DocHub.report(e, "更新后设置", error, "", Hades);
    }
  }

  static async UpstreamSyncRepo(e, RepoNum, localPath, RepoName, RepoUrl, branch, isScheduled, logger = getCore(), senseChain) {
    const collectGitErr = (err) => `${err?.rawStderr || ""}\n${err?.stderr || ""}\n${err?.message || ""}`.toLowerCase();
    const parseGitHubRepo = (raw) => {
      const hit = String(raw || "").trim().match(/github\.com\/([^/\s]+\/[^/\s]+?)(?:\.git)?(?:[/?#].*)?$/i);
      return hit?.[1]?.replace(/\.git$/i, "") || "";
    };
    const mergePipeOpts = (baseOpts = {}, overrideOpts = {}) => {
      const merged = { ...baseOpts, ...overrideOpts };
      if (overrideOpts.env === null) merged.env = null;
      else if (baseOpts.env || overrideOpts.env) merged.env = { ...(baseOpts.env || {}), ...(overrideOpts.env || {}) };
      if (baseOpts.constraints || overrideOpts.constraints) merged.constraints = { ...(baseOpts.constraints || {}), ...(overrideOpts.constraints || {}) };
      merged.gitConfigs = [...new Set([...(baseOpts.gitConfigs || []), ...(overrideOpts.gitConfigs || [])])];
      return merged;
    };

    return await MiaoPluginMBT.GitMutex.run(
      async () => {
        const Hades = HadesEntry({}, logger);
        const state = {
          success: false,
          hasChanges: false,
          error: null,
          wasHardReset: false,
          autoSwitchedNode: null,
          newCommitsCount: 0,
          diffStat: null,
          MBTCoreChange: false,
          changedFiles: [],
          log: null
        };

        const cfg = MiaoPluginMBT.MBTConfig || {};
        const largeRepoNums = cfg.LargeRepoNums ?? DFC.LargeRepoNums ?? [];
        const isLargeRepo = largeRepoNums.includes(RepoNum);
        const basePullTimeout = Math.max(
          Number(cfg.PullTimeout ?? DFC.PullTimeout) || 0,
          RepoNum === 1 || isLargeRepo ? Number(cfg.PullTimeoutCore ?? DFC.PullTimeoutCore) || 480000 : Number(cfg.PullTimeoutAss ?? DFC.PullTimeoutAss) || 240000
        );

        const mode = senseChain?.mode;
        const execCtx = senseChain?.executionContext || {};
        const vector = senseChain?.vector || {};
        const smartConfigs = [];
        if (execCtx.isAirlock || vector.udpReach === false) smartConfigs.push("http.version=HTTP/1.1");
        if (mode === Proteus.State.V6_TURBO) smartConfigs.push("core.ipv6=true");
        if (execCtx.isAirlock) smartConfigs.push("http.proxy=", "https.proxy=", "core.gitProxy=");

        const initialPipeOpts = {
          inheritEnv: execCtx.inheritEnv,
          env: execCtx.gitEnv,
          gitConfigs: smartConfigs,
          airlock: !!execCtx.isAirlock,
          preferV6: mode === Proteus.State.V6_TURBO,
          constraints: { zombieThreshold: 60 * 1000, low_Speed_Limit: 10240, low_Speed_Strikes: 3 }
        };

        const modePullTimeout = (m) => {
          const nativeCap = RepoNum === 1 || isLargeRepo ? 240000 : 180000;
          const agentCap = RepoNum === 1 || isLargeRepo ? 300000 : 210000;
          if (m === Proteus.State.NATIVE || m === Proteus.State.V6_TURBO) return Math.max(90000, Math.min(basePullTimeout, nativeCap));
          if (m === Proteus.State.USER_AGENT || m === Proteus.State.IDLE_AGENT) return Math.max(120000, Math.min(basePullTimeout, agentCap));
          return basePullTimeout;
        };

        const executeSync = async (pipeOpts = {}, pullTimeout = basePullTimeout) => {
          const result = {
            success: false,
            hasChanges: false,
            error: null,
            wasHardReset: false,
            newCommitsCount: 0,
            diffStat: null,
            MBTCoreChange: false,
            changedFiles: []
          };
          const runOpts = { cwd: localPath, ...pipeOpts };
          try {
            const oldCommit = (await MBTPipeControl("git", ["rev-parse", "HEAD"], runOpts, 5000).catch(() => ({ stdout: "" }))).stdout.trim();
            try {
              if (process.platform === "win32" && probeWinEolKeys().length > 0) await MBTPipeControl("git", ["update-index", "--refresh"], runOpts, 20000).catch(() => {});
              await MBTPipeControl("git", ["pull", "origin", branch, "--ff-only", "--progress"], runOpts, pullTimeout);
              result.success = true;
            } catch (err) {
              const stderr = (err.rawStderr || err.stderr || "").toLowerCase();
              const isConflict = [
                "not possible to fast-forward",
                "diverging branches",
                "unrelated histories",
                "needs merge",
                "commit your changes or stash them",
                "your local changes to the following files would be overwritten",
                "untracked working tree files would be removed",
                "please move or remove them before you merge"
              ].some((k) => stderr.includes(k));
              if (err.code !== 0 && isConflict) {
                try {
                  const fetchArgs = isShallowRepo(localPath) ? ["fetch", "--depth=1", "origin"] : ["fetch", "origin"];
                  await MBTPipeControl("git", fetchArgs, runOpts, pullTimeout);
                  await MBTPipeControl("git", ["reset", "--hard", `origin/${branch}`], runOpts);
                  result.success = true;
                  result.wasHardReset = true;
                } catch (resetErr) {
                  result.error = resetErr;
                }
              } else {
                result.error = err;
              }
            }

            if (result.success) {
              const newCommit = (await MBTPipeControl("git", ["rev-parse", "HEAD"], runOpts, 5000).catch(() => ({ stdout: "" }))).stdout.trim();
              if ((oldCommit && newCommit && oldCommit !== newCommit) || result.wasHardReset) {
                result.hasChanges = true;
                if (oldCommit && newCommit) {
                  try {
                    const numOut = (
                      await MBTPipeControl("git", ["-c", "core.quotepath=false", "diff", "--numstat", "--no-renames", "--diff-filter=ACMR", oldCommit, newCommit], runOpts, 5000).catch(
                        () => ({ stdout: "" })
                      )
                    ).stdout;
                    const numRows = String(numOut || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.split("\t"));
                    result.changedFiles = numRows.map((cols) => cols.slice(2).join("\t")).filter(Boolean);
                    result.diffStat = {
                      insertions: numRows.reduce((sum, cols) => sum + (/^\d+$/.test(cols[0] || "") ? Number(cols[0]) : 0), 0),
                      deletions: numRows.reduce((sum, cols) => sum + (/^\d+$/.test(cols[1] || "") ? Number(cols[1]) : 0), 0)
                    };
                    result.newCommitsCount = parseInt((await MBTPipeControl("git", ["rev-list", "--count", `${oldCommit}..${newCommit}`], runOpts, 5000)).stdout.trim()) || 1;
                    if (RepoNum === 1) result.MBTCoreChange = result.changedFiles.includes("咕咕牛图库管理器.js");
                  } catch {}
                } else result.newCommitsCount = 1;
              }
            }
          } catch (fatalErr) {
            result.error = fatalErr;
          }
          return result;
        };

        let syncResult = await executeSync(initialPipeOpts, modePullTimeout(mode));

        if (!syncResult.success) {
          const syncErrText = collectGitErr(syncResult.error);
          const currentRemote = (await MBTPipeControl("git", ["remote", "get-url", "origin"], { cwd: localPath }).catch(() => ({ stdout: "未知" }))).stdout.trim() || "未知";
          const originMirror = (DFC.F2Pool || []).find((p) => p.name !== "GitHub" && p.ClonePrefix && currentRemote.startsWith(p.ClonePrefix.replace(/\/$/, "")));
          const originName = originMirror?.name || "GitHub";
          const p1Strike = PoseidonSpear.strike(originName, syncErrText);
          const isNetErr = !!syncResult.error && (Git_Timeout_Err_Codes.has(String(syncResult.error.code).toUpperCase()) || p1Strike.punished);

          if (isNetErr) {
            const repoPath = parseGitHubRepo(RepoUrl) || parseGitHubRepo(currentRemote);
            const githubUrl = repoPath ? `https://github.com/${repoPath}.git` : "";
            let orderNodes = [];
            try {
              const probeRows = await MiaoPluginMBT.TestCaVoice(Hades);
              const survivors = probeRows.filter((r) => r.speed !== Infinity && r.name !== "GitHub");
              if (survivors.length > 0) {
                const gitJobs = survivors.map((row) =>
                  MiaoPluginMBT.TestGitVoice(row.ClonePrefix, row.name, Hades)
                    .then((res) => ({ name: row.name, gitResult: res }))
                    .catch((err) => ({ name: row.name, gitResult: { success: false, error: err } }))
                );
                const gitRows = await Promise.all(gitJobs);
                orderNodes = (await MiaoPluginMBT.AdaptiveSpeed(probeRows, gitRows, Hades)).filter((n) => n.name !== "GitHub");
              } else {
                orderNodes = (DFC.F2Pool || []).filter((n) => n.name !== "GitHub" && n.ClonePrefix).sort((a, b) => (a.priority || 999) - (b.priority || 999));
              }
            } catch {
              orderNodes = (DFC.F2Pool || []).filter((n) => n.name !== "GitHub" && n.ClonePrefix).sort((a, b) => (a.priority || 999) - (b.priority || 999));
            }

            for (const winner of orderNodes) {
              if (!repoPath || !winner.name || !winner.ClonePrefix || !PoseidonSpear.isLive(winner.name)) continue;
              const newUrl = `${winner.ClonePrefix.replace(/\/$/, "")}/github.com/${repoPath}.git`;
              try {
                const cleanOpts = { ...initialPipeOpts, env: null, inheritEnv: false };
                const mirrorOpts = { ...cleanOpts, gitConfigs: [...(cleanOpts.gitConfigs || []), ...remoteRelayConfigs(currentRemote, newUrl)] };
                const lsResult = await MBTPipeControl("git", ["ls-remote", "--heads", "origin", branch], { cwd: localPath, ...mirrorOpts }, 8000).catch(() => ({ stdout: "" }));
                if (!lsResult.stdout.trim()) continue;
                syncResult = await executeSync(mirrorOpts, basePullTimeout);
                if (syncResult.success) {
                  state.autoSwitchedNode = winner.name;
                  break;
                }
                PoseidonSpear.strike(winner.name, collectGitErr(syncResult.error));
              } catch (err) {
                PoseidonSpear.strike(winner.name, collectGitErr(err));
              }
            }

            if (!syncResult.success && githubUrl) {
              const stageRows = [
                { opts: { inheritEnv: false, env: null } },
                { opts: { inheritEnv: false, env: null, gitConfigs: ["http.version=HTTP/1.1", "http.proxy=", "https.proxy=", "core.gitProxy="] } }
              ];
              for (const stage of stageRows) {
                try {
                  const stageOpts = mergePipeOpts(initialPipeOpts, stage.opts);
                  const directOpts = { ...stageOpts, gitConfigs: [...(stageOpts.gitConfigs || []), ...remoteRelayConfigs(currentRemote, githubUrl)] };
                  syncResult = await executeSync(directOpts, 25000);
                  if (syncResult.success) {
                    state.autoSwitchedNode = "GitHub";
                    break;
                  }
                } catch {}
              }
            }
          }
        }

        Object.assign(state, syncResult);
        if (e && !isScheduled && !syncResult.success) Promise.resolve(Pheme.send(e, `咕咕牛图库的 ${RepoName} 同步失败，请查看失败详情。`)).catch(() => {});

        try {
          const rawLog = (await MBTPipeControl("git", ["log", `-n ${RepoNum === 1 ? 5 : 3}`, `--date=${DFC.logDateFormat}`, `--pretty=format:%cd [%h]%n%s%n%b`], { cwd: localPath }, 5000)).stdout;
          if (!rawLog) throw new Error("日志是空的，没有内容可以写");
          const showcase = ShowcaseMod ?? (await ShowcaseModule().catch(() => null));
          if (showcase?.FormatUpdateLogs) {
            state.log = await showcase.FormatUpdateLogs(rawLog);
          } else {
            state.log = rawLog
              .split(/(?=\d{2}-\d{2}\s\d{2}:\d{2}\s+\[)/)
              .filter((s) => s.trim())
              .map((entry) => {
                const lines = entry.trim().split("\n");
                const header = lines.shift() || "";
                const subject = (lines.shift() || "").trim();
                return {
                  hash: (header.match(/\[([a-f0-9]+)\]/) || [])[1] || "N/A",
                  date: (header.match(/^(\d{2}-\d{2}\s\d{2}:\d{2})/) || [])[1] ? `[${RegExp.$1}]` : "",
                  commitTitle: subject,
                  descriptionBodyHtml: "",
                  isDescription: true,
                  displayParts: [],
                  groupedDisplayParts: [],
                  commitScopeClass: "scope-default"
                };
              });
          }
        } catch {
          state.log = [{ isDescription: true, commitTitle: "无有效提交记录或获取失败", hash: "N/A", date: "", commitPrefix: null, descriptionBodyHtml: "" }];
        }

        return state;
      },
      { id: `RepoWrite:${RepoNum}` }
    );
  }

  async Reconcile(e, isScheduled = false) {
    if (!isScheduled && !(await this.CheckInit(e))) return false;
    if (!isScheduled && e && !(await MiaoPluginMBT.OpsGate(e, "Reconcile"))) return true;
    const coreLogger = this.logger || getCore();
    const Hades = HadesEntry({}, coreLogger);

    let duration = "0.0";
    const startTime = Date.now();
    try {
      let JavaScriptSyncStatus = false;
      const zzzIns = await Ananke.Audit(MiaoPluginMBT.Paths.ZZZPluginPath);
      const wavesIns = await Ananke.Audit(MiaoPluginMBT.Paths.WavesPluginPath);
      const repoContext = { zIn: zzzIns, wIn: wavesIns };

      const repo1State = await MiaoPluginMBT.GetRepoState(1, repoContext);
      if (!repo1State?.exists) {
        if (!isScheduled && e) await Pheme.noRepo(e);
        return false;
      }

      const repo2State = await MiaoPluginMBT.GetRepoState(2, repoContext);
      const repo3State = await MiaoPluginMBT.GetRepoState(3, repoContext);
      const repo4State = await MiaoPluginMBT.GetRepoState(4, repoContext);
      const isRepoMissing = [repo2State, repo3State, repo4State].some((state) => state?.isEnabled && !state?.exists);

      if (isRepoMissing && !isScheduled && e) await Pheme.quote(e, "咕咕牛还有几个附属仓库没下载，先发 #下载咕咕牛 补全就行。");
      if (!isScheduled && e) await Pheme.quote(e, "咕咕牛开始检查更新...");

      const globalSenseChain = await MiaoPluginMBT.acquireChain(Hades);
      const reportResults = [];
      let allSuccess = true;
      let isAnyChanged = false;
      const errorList = [];
      const showcase = ShowcaseMod ?? (await ShowcaseModule().catch(() => null));
      const preIndex = (await showcase?.SnapIndex?.(Hades)) ?? null;

      const deployRepoResult = async (repoNum, localPath, repoDisplayName, MBTKey, DefKey, targetBranch, isCore = false, senseChain) => {
        if (repoNum === 4) {
          await Nomos.ModuleOps(localPath, "zzz", "check");
          await Nomos.ModuleOps(localPath, "waves", "check");
        }
        const targetUrl = MiaoPluginMBT.MBTConfig?.[MBTKey] || DFC[DefKey || MBTKey];
        const result = await MiaoPluginMBT.UpstreamSyncRepo(isCore ? e : null, repoNum, localPath, repoDisplayName, targetUrl, targetBranch, isScheduled, Hades, senseChain);
        allSuccess &&= result.success;
        isAnyChanged ||= result.hasChanges;

        if (!result.success && result.error) {
          const formattedError = DocHub._diagnose(`更新${repoDisplayName}`, result.error, "");
          let errorReportText = `--- ${repoDisplayName} 更新失败 ---\n${formattedError.summary}\n\n**可能原因与建议**\n${formattedError.suggestions}\n\n`;
          if (result.error.stderr || result.error.stdout) errorReportText += `**相关Git输出**\n${formattedError.contextInfo}`;
          errorList.push(errorReportText);
        }

        const statusText = !result.success
          ? "更新失败"
          : result.autoSwitchedNode
            ? `更新成功(切换至${result.autoSwitchedNode})`
            : result.wasHardReset
              ? "本地冲突(强制同步)"
              : result.hasChanges
                ? "更新成功"
                : "已是最新";

        const statusClass = !result.success
          ? "status-fail"
          : result.autoSwitchedNode
            ? "status-auto-switch"
            : result.wasHardReset
              ? "status-hard-synced"
              : result.hasChanges
                ? "status-ok"
                : "status-no-change";

        let currentSha = "获取失败";
        try {
          const shaResult = await MBTPipeControl("git", ["rev-parse", "HEAD"], { cwd: localPath }, 5000);
          currentSha = shaResult.stdout.trim();
        } catch {}

        const isLogValid = Array.isArray(result.log) && result.log.length > 0 && result.log[0] && result.log[0].hash !== "N/A";
        const shouldHighlight = (statusClass === "status-ok" || statusClass === "status-hard-synced" || statusClass === "status-auto-switch") && result.newCommitsCount > 0;
        return {
          name: repoDisplayName,
          statusText,
          statusClass,
          error: result.error,
          log: result.log,
          wasHardReset: result.wasHardReset,
          autoSwitchedNode: result.autoSwitchedNode,
          newCommitsCount: result.newCommitsCount,
          commitSha: currentSha,
          diffStat: result.diffStat,
          hasChanges: result.hasChanges,
          hasValidLogs: isLogValid,
          shouldHighlight,
          MBTCoreChange: result.MBTCoreChange || false,
          repoPath: localPath,
          changedFiles: result.changedFiles || []
        };
      };

      const branch = MiaoPluginMBT.MBTConfig.RepoBranch || DFC.RepoBranch;
      const activeRepos = Nomos.ActiveScope(MiaoPluginMBT.MBTConfig, repoContext);
      const activeRepoIds = new Set(activeRepos.map((r) => r.id));

      reportResults.push(await deployRepoResult(1, MiaoPluginMBT.Paths.MountRepoPath, Repo1, "Main_Github_URL", "Main_Github_URL", branch, true, globalSenseChain));

      const repo1Result = reportResults.find((r) => r.name === Repo1);
      if (repo1Result && repo1Result.success) {
        if (repo1Result.hasChanges) void NoticeMod?.resume?.({ scanNow: true }).catch(() => {});
        JavaScriptSyncStatus = await MiaoPluginMBT.SSF();
      }

      const Ass_Repo_Configs = [
        { id: 2, pathKey: "MountRepoPath2", name: Repo2, configKey: "Ass_Github_URL", exists: repo2State?.exists },
        { id: 3, pathKey: "MountRepoPath3", name: Repo3, configKey: "Ass2_Github_URL", exists: repo3State?.exists },
        { id: 4, pathKey: "MountRepoPath4", name: Repo4, configKey: "Ass3_Github_URL", exists: repo4State?.exists }
      ];

      for (const cfg of Ass_Repo_Configs) {
        if (activeRepoIds.has(cfg.id)) {
          reportResults.push(
            cfg.exists
              ? await deployRepoResult(cfg.id, MiaoPluginMBT.Paths[cfg.pathKey], cfg.name, cfg.configKey, cfg.configKey, branch, false, globalSenseChain)
              : { name: cfg.name, statusText: "未下载", statusClass: "status-skipped" }
          );
        } else if (cfg.id === 4 && repo4State?.isConfigured) {
          reportResults.push({ name: cfg.name, statusText: "未下载 (插件未安装)", statusClass: "status-skipped" });
        }
      }

      if (allSuccess && isAnyChanged) {
        await MiaoPluginMBT.HydrateCore(e, isScheduled, Hades);
        Tianshu.UpdateStats(Hades).catch((err) => Hades.E(`更新后刷新仓库统计缓存失败:`, err));
      }

      let ConfigChanged = false;
      if (!MiaoPluginMBT.MBTConfig.nodeInfo) MiaoPluginMBT.MBTConfig.nodeInfo = {};
      for (const result of reportResults) {
        if (result.autoSwitchedNode) {
          const repoNum = RepoNameToId[result.name];
          if (repoNum) {
            MiaoPluginMBT.MBTConfig.nodeInfo[repoNum] = result.autoSwitchedNode;
            ConfigChanged = true;
          }
        }
      }
      if (ConfigChanged) await Ananke.SaveConfig(MiaoPluginMBT.Paths.ConfigFilePath, MiaoPluginMBT.MBTConfig, Hades);

      duration = ((Date.now() - startTime) / 1000).toFixed(1);
      const reporter = showcase ?? ShowcaseMod ?? (await ShowcaseModule().catch(() => null));
      if (reporter?.DeliverUpdateReport) {
        await reporter.DeliverUpdateReport({ e, isScheduled, duration, reportResults, allSuccess, isAnyChanged, errorList, preIndex, javaScriptSyncStatus: JavaScriptSyncStatus, logger: Hades });
      } else if (!isScheduled && e) {
        const brief = reportResults.map((r) => `${r.name}: ${r.statusText}`).join("\n");
        await Pheme.send(e, `${allSuccess ? "更新检查完成" : "更新过程中遇到问题"}（展示模块未就绪）：\n${brief}`).catch(() => {});
        if (JavaScriptSyncStatus) await Pheme.quote(e, "咕咕牛的部分功能更新了，重启一次机器人就能全部生效。").catch(() => {});
      }

      if (isAnyChanged) void MiaoPluginMBT._refreshPanelSource(Hades, true).catch(() => {});
      return isAnyChanged;
    } catch (error) {
      Hades.E(`更新流程顶层异常:`, error);
      if (!isScheduled && e) await DocHub.report(e, "更新咕咕牛", error, `耗时: ${duration}s`, Hades);
      return false;
    }
  }

  async ManRepo(e) {
    if (!e.isMaster) return Pheme.noPerm(e);
    if (e.msg.trim() !== "#重置咕咕牛") return false;

    if (!this.logger) this.logger = Hades;
    const Hades = this.logger;

    await Pheme.quote(e, "开始重置图库，正在清理文件...");

    const oldNotice = NoticeMod;
    NoticeMod = null;
    await oldNotice?.dispose?.();

    const obliteratePaths = [
      MiaoPluginMBT.CowCooRepoRoot,
      MiaoPluginMBT.Paths.oldOpsPath,
      ...["Miao-Plugin-MBT", "Miao-Plugin-MBT-2", "Miao-Plugin-MBT-3", "Miao-Plugin-MBT-4", "CowCoo"].map((dir) => path.join(YzPath, "resources", dir)),
      ...["GuTools", "CooWeb"].map((dir) => path.join(YzPath, "plugins", dir))
    ];

    const cleanTempHtml = async () => {
      const targets = await getTempHtmlTargets();

      await Promise.all(targets.map((p) => Ananke.obliterate(p)));
      return { count: targets.length };
    };

    const cleanTempCowCoo = async () => {
      await Ananke.obliterate(MiaoPluginMBT.Paths.TempNiuPath);
      Themis.purgeSync();
      if (typeof redis !== "undefined") await redis.del("CowCoo:Morpheus:WSEndpoint").catch(() => {});
      return { count: 1 };
    };

    const cleanKeysword = async () => {
      if (typeof redis === "undefined") return { count: 0 };
      const keys = await redis.keys("CowCoo:*");
      if (keys && keys.length > 0) {
        let deletedCount = 0;
        for (const key of keys) {
          try {
            await redis.del(key);
            deletedCount++;
          } catch {}
        }
        return { count: deletedCount };
      }
      return { count: 0 };
    };

    const startTime = Date.now();

    const runTask = async ({ type, displayPath, action }) => {
      try {
        const result = await action();
        if (result && typeof result === "object" && Object.prototype.hasOwnProperty.call(result, "success")) {
          if (!result.success) throw result.error || new Error("这一步没做成，没有更多细节");
        } else if (result === false) {
          throw new Error("这一步没做成，没有更多细节");
        }
        return { type, path: displayPath, success: true };
      } catch (error) {
        if (error?.code === "ENOENT") return { type, path: displayPath, success: true, skipped: true };
        return { type, path: displayPath, success: false, error };
      }
    };

    const tasks = [
      ...obliteratePaths.map((p) => ({ type: "Delete", displayPath: path.basename(p), action: () => Ananke.obliterate(p, 3, 500) })),
      { type: "Purge", displayPath: "sync_snapshot", action: () => Ananke.revokeSnapshot(Hades) },
      { type: "Temp", displayPath: "html_cache", action: cleanTempHtml },
      { type: "Temp", displayPath: "CowCoo", action: cleanTempCowCoo },
      { type: "Keyword", displayPath: "CowCoo_keys", action: cleanKeysword }
    ];

    const results = await Promise.all(tasks.map(runTask));

    await MiaoPluginMBT.MetaMutex.run(
      async () => {
        MiaoPluginMBT.MBTConfig = {};
        MiaoPluginMBT._MetaCache = Object.freeze([]);
        (FilterMod ?? _FilterStub).reset();
        MiaoPluginMBT._AliasData = null;
        MiaoPluginMBT._applyLifecycleState(MiaoPluginMBT.LifecycleStates.UNINITIALIZED);
        MiaoPluginMBT.InitPromise = null;
        this.PFSCReady = false;
        MiaoPluginMBT._remoteBanCount = 0;
      },
      { id: "ResetCore", ttl: 30000, wait: 30000 }
    );

    const failures = results.filter((r) => !r.success).map((r) => `${r.type} ${r.path} (${r.error?.message || "Failed"})`);

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);

    if (failures.length === 0) {
      await Pheme.quote(e, `重置完成！所有相关文件和缓存都清理干净啦 (耗时 ${duration}s)。`);
    } else {
      Hades.W(`重置时有几项没成功: [${failures.join(", ")}]`);
      const syntheticError = new Error(`部分清理任务失败:\n${failures.join("\n")}`);
      await DocHub.report(e, "重置咕咕牛 (部分失败)", syntheticError, `耗时: ${duration}s`);
    }

    return true;
  }

  async CheckStatus(e) {
    if (!(await this.CheckInit(e))) return true;
    const mod = ShowcaseMod ?? (await ShowcaseModule());
    if (!mod?.CheckStatus) {
      await Pheme.quote(e, "状态模块这次没加载出来，详情可以看后台日志。");
      return true;
    }
    return mod.CheckStatus(e, this.logger);
  }

  static async _EngineDigest(logger) {
    const panel = PanelMod?.snapshot?.() ?? { mode: Nomos.PanelMode, status: "missing", roles: 0, entries: 0 };
    const apiOn = PanelApiMod?.snapshot?.()?.enabled === true;
    const composite = panel.mode === "M0" ? "M0" : apiOn ? `${panel.mode}+M0` : panel.mode;
    const modeText = panel.mode === "M2" ? "动态注入" : panel.mode === "M1" ? "创建副本" : "空载运行";
    const panelLine = PanelApiMod?.digestLine?.() ?? (panel.status === "ready" ? `供图: ${composite} ${modeText} (${panel.roles} 角色 / ${panel.entries} 条目)` : `供图: ${composite} / ${panel.status}${panel.reason ? ` (${panel.reason})` : ""}`);
    return `【引擎】\n${panelLine}`;
  }

  async MuB(e) {
    if (!(await this.CheckInit(e))) return true;
    const mod = FilterMod ?? (await FilterModule());
    if (!mod?.MuB) {
      Hades.E("封禁管理模块未加载: 模块对象为空");
      await Pheme.quote(e, "封禁管理这次没打开，详情可以看后台日志。");
      return true;
    }
    return mod.MuB(e, this.logger);
  }

  static async QueryBanState(relativePath, logger) {
    return (FilterMod ?? _FilterStub).isPurified(relativePath);
  }

  async QueryData(e) {
    if (!(await this.CheckInit(e))) return true;
    const mod = ShowcaseMod ?? (await ShowcaseModule());
    if (!mod?.QueryData) {
      await Pheme.quote(e, "查询模块这次没加载出来，详情可以看后台日志。");
      return true;
    }
    return mod.QueryData(e, this.logger);
  }

  async VisSplashes(e) {
    if (!(await this.CheckInit(e))) return true;
    const mod = ShowcaseMod ?? (await ShowcaseModule());
    if (!mod?.VisSplashes) {
      await Pheme.quote(e, "可视化模块这次没加载出来，详情可以看后台日志。");
      return true;
    }
    return mod.VisSplashes(e, this.logger);
  }

  async Help(e) {
    const isInstalled = Nomos.isDeployed;
    const logger = getHades(this.logger);

    try {
      let insDays = "1";
      if (isInstalled) {
        const stats = await Ananke.stat(MiaoPluginMBT.Paths.MountRepoPath);
        if (stats && stats.mtimeMs) {
          const diffMs = Date.now() - stats.mtimeMs;
          const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
          insDays = String(Math.max(1, days));
        }
      }

      const ViewProps = { insDays };

      const imgBuffer = await Morpheus.shot("Help", {
        tplName: "help/help.html",
        data: ViewProps,
        logger: logger,
        width: 920,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true
      });

      if (!imgBuffer) {
        throw new Error("帮助图片没生成出来，渲染结果是空的");
      }
      await Pheme.img(e, imgBuffer, "帮助图片没发出去，可以再发一次 #咕咕牛帮助。", logger);
    } catch (renderErr) {
      Hades.E(`生成帮助图片时出错:`, renderErr);
      await DocHub.report(e, "帮助面板", renderErr, "", logger);
    }

    return true;
  }

  async MBTOpsDeck(e, StatusMsg = "") {
    if (!(await this.CheckInit(e))) return true;
    if (!SettingsMod) {
      Hades.E("设置面板模块未加载: 模块对象为空");
      await Pheme.quote(e, "设置面板这次没打开，详情可以看后台日志。");
      return true;
    }
    return SettingsMod.MBTOpsDeck(e, StatusMsg, this.logger);
  }

  async RouteOpsHub(e) {
    if (!(await this.CheckInit(e))) return true;
    const direct = SettingsMod ? await SettingsMod.RouteOpsHub(e, this.logger) : false;
    if (direct !== false || !e.isMaster) return direct;
    const intent = await SettingsIntentModule();
    return intent ? intent.Resolve(e, e.msg, this.logger) : false;
  }

  async MutateSubState(e, key, valRaw) {
    return SettingsMod ? SettingsMod.MutateSubState(e, key, valRaw, this.logger) : false;
  }
}

class SleeperAgent extends plugin {
  constructor() {
    super({
      name: "『咕咕牛』原图管理器",
      event: "message",
      priority: -100,
      rule: [
        { reg: /^(?:\[reply:[^\]]+\]\n?)?#?原图$/, fnc: "PreemptPh" }
      ]
    });
    this.task = { fnc: () => {}, log: false };
  }

  async PreemptPh(e) {
    const replyReg = /^\[reply:(.+?)\]\n?/;
    let replyId = null;
    let msg = e.msg;

    const match = msg.match(replyReg);
    if (match) {
      replyId = match[1];
      msg = msg.replace(replyReg, "");
    }

    if (msg.length > 4 && msg.startsWith("#原图")) return false;
    if (replyId) return SleeperAgent._interrogate(e, replyId);
    if (e.msg.length > 4 && e.msg.startsWith("#原图")) return false;
    if (!e.getReply) return false;
    const reply = await e.getReply();
    if (!reply || !reply.message_id) return false;
    return SleeperAgent._interrogate(e, reply.message_id);
  }

  static _PreemptKeys(sourceMsgId) {
    const cfg = MiaoPluginMBT.MBTConfig || {};
    const templateList = Array.isArray(cfg.PreemptKeys) && cfg.PreemptKeys.length > 0 ? cfg.PreemptKeys : DFC.PreemptKeys;
    return templateList.map((tpl) => {
      const key = String(tpl).replaceAll("{msgId}", sourceMsgId);
      const type = key.includes("miao:original-picture:") ? "miao" : key.includes("ZZZ:PANEL:IMAGE:") ? "zzz" : key.includes("waves:originpic:") ? "waves" : "unknown";
      return { key, type };
    });
  }

  static async _interrogate(e, sourceMsgId) {
    if (!sourceMsgId) return false;
    const probeList = SleeperAgent._PreemptKeys(sourceMsgId).filter((item) => {
      if (item.type === "unknown") {
        return false;
      }
      return true;
    });
    if (probeList.length === 0) return false;
    const mod = ShowcaseMod ?? (await ShowcaseModule());
    return mod?.Preempt ? mod.Preempt(e, sourceMsgId, probeList) : false;
  }
}

const CowCoo_Rules = [
  [/^#下载咕咕牛$/i, "Provision", "master"],
  [/^#更新咕咕牛$/i, "Reconcile", "master"],
  [/^#重置咕咕牛$/i, "ManRepo", "master"],
  [/^#咕咕牛状态$/i, "CheckStatus"],
  [/^#(?:(?:ban|咕咕牛封禁)列表|咕咕牛(?:封禁|解禁)\s*.+)$/i, "MuB", "master"],
  [/^#咕咕牛查看\s*.*$/i, "QueryData"],
  [/^#咕咕牛帮助$/i, "Help"],
  [/^#咕咕牛测速$/i, "TestVoice"],
  [/^#(咕咕牛设置|咕咕牛面板)$/i, "MBTOpsDeck"],
  [/^#咕咕牛设置(ai|彩蛋|横屏|净化等级|渲染精度|SR18|原图拦截|官方立绘|图源|图库|接管更新|视频解析)(开启|关闭|[0-9]+(?:\+[0-9]+)?)$/i, "RouteOpsHub", "master"],
  [/^#咕咕牛\s*设\s*置/i, "RouteOpsHub", "master"],
  [/^#可视化\s*.+$/i, "VisSplashes"]
].map(([reg, fnc, permission]) => ({ reg, fnc, ...(permission ? { permission } : {}) }));

const Boot_Delay_Ms = 100;

async function RetirePreviousRuntime(logger = Hades) {
  const previous = Moirai.slot(Boot_Slot)?.value;
  if (!previous) return { ok: true };
  if (typeof previous.retire === "function") {
    try {
      const res = await previous.retire(logger);
      if (res && typeof res === "object" && !Array.isArray(res) && res.ok === false) {
        return res;
      }
      return { ok: true, result: res };
    } catch (err) {
      return { ok: false, error: String(err?.message ?? err) };
    }
  }
  try {
    previous.dispose?.();
  } catch {}
  if (previous.timer) clearTimeout(previous.timer);
  if (previous.hotswapTimer) clearTimeout(previous.hotswapTimer);
  previous.timer = null;
  previous.hotswapTimer = null;
  return { ok: true };
}

async function BootSequence(logger = Hades) {
  const Own_Pkg_Root = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
  const residentOwner = Moirai.owner;
  if (residentOwner?.pkgRoot && residentOwner.pkgRoot !== Own_Pkg_Root) {
    getHades(logger).W(`检测到同一插件的另一份安装（${residentOwner.pkgRoot}），本目录实例已拒绝接管: ${Own_Pkg_Root}`);
    return false;
  }
  Moirai.claimOwner(Own_Pkg_Root);
  const isResumed = Boolean(Moirai.slot(Boot_Slot)?.value);
  const retired = await RetirePreviousRuntime(logger);
  if (retired && retired.ok === false) {
    return false;
  }
  if (isResumed) Moirai.bump("Boot_Entry");
  Nomos.LDF?.();
  if (!Nomos.isDeployed) {
    try {
      const repoDir = await Nomos.ensureCRP({ force: true, logger: getHades(logger), busyWaitMs: 15000 });
      if (!repoDir || !Nomos.isRuntimeReady(repoDir)) {
        getHades(logger).E("前置库内容不完整，启动已中止:", new Error("缺少必需模块或数据"));
        return false;
      }
    } catch (err) {
      getHades(logger).E("前置库准备失败，启动已中止:", err);
      return false;
    }
  }
  await initModules();
  try {
    await TakeoverMod?.Install?.();
  } catch {}

  const runtime = new BootRuntime();
  runtime.resumed = isResumed;
  runtime.teardown = (runtimeLogger = Hades) => MiaoPluginMBT._teardown(true, runtimeLogger);
  MiaoPluginMBT._bootCtrl = runtime;
  const wrapper = Moirai.stamp(Boot_Slot, runtime);

  runtime.timer = setTimeout(async () => {
    runtime.timer = null;
    if (runtime.stale || Moirai.slot(Boot_Slot) !== wrapper) return;
    try {
      await MiaoPluginMBT.init(Hades);
    } catch (err) {
      getHades(logger).E(`咕咕牛图库管理器启动失败:`, err);
    }
  }, Boot_Delay_Ms);
  runtime.timer.unref?.();
  return true;
}

let BootPromise = null;
function BootEntry(logger = Hades) {
  if (!BootPromise) BootPromise = BootSequence(logger);
  return BootPromise;
}

await BootEntry(Hades);

const apps = { MiaoPluginMBT, SleeperAgent, ...(FetcherMBT ? { Fetcher: FetcherMBT } : {}), ...(Sentinel ? { Sentinel } : {}) };
export { apps, MiaoPluginMBT, SleeperAgent, FetcherMBT, MBTPagination, FetcherRules, Version_At_Least, Migrate_Legacy_Config };