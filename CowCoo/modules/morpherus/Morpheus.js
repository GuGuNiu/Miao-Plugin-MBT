import fs from "node:fs";
import fsPromises from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Resolve_Hades } from "../infra/Hades.js";
import { Resolve_Template_Path, Get_Template } from "./TemplateRoutes.js";

const Morpheus_Engine_Specifiers = ["shotium", "@pixel.js/shotium"];
const Browser_Endpoint_TTL_Ms = 30 * 24 * 60 * 60 * 1000;

let Morpheus_Context = {};
const Morpheus_Asset_Server_Symbol = Symbol.for("Yz.CowCoo.MBT.Morpheus.AssetServer.v1");
const Asset_Doc_TTL_Ms = 120000;
const Asset_Mime_Map = {
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".css": "text/css; charset=utf-8",
  ".ico": "image/x-icon"
};
let Hestia;
let Themis;
let Ananke;
let Nomos;
let DFC;
let Version;
let MBTMath;
let MBTAdapterEnv;
let Hermes;
let MBTProcPool;
let Allowed_Render_Option_Keys;
let Build_Settlement_Receipt;
let isDisklessHtml;
let Parse_Body_Width;
let toFileUrl;
let PuppCow;
let template;
let MorpheusPoolModule;
let loadShotium;
let loadPixelShotium;
let writeTrace;

const Get_MBT = () => Morpheus_Context.getMBT?.();
const Get_Scheduler = () => Morpheus_Context.getScheduler?.();
const Get_Docker = () => Morpheus_Context.getDocker?.();
const Get_Pool = () => Morpheus_Context.getPool?.();
const Set_Pool = (value) => Morpheus_Context.setPool?.(value);
const Get_Redis = () => Morpheus_Context.getRedis?.();
const Get_Store = () => Morpheus_Context.getStore?.() ?? null;
const Template_Ctx = () => ({
  Ananke,
  Nomos,
  mainDirname: Morpheus_Context.mainDirname || "",
  opsPath: Get_MBT()?.Paths?.OpsPath || ""
});

const Normalize_Page_Proxy = (proxy = null) => {
  if (!proxy || typeof proxy !== "object") return null;
  if (proxy.direct === true) return { server: "direct://", credentials: null };
  const host = String(proxy.host || "").trim();
  const port = Number(proxy.port);
  if (!host || !Number.isFinite(port) || port <= 0) return null;
  const scheme = String(proxy.scheme || "http").toLowerCase();
  const server = `${scheme}://${host}:${port}`;
  let credentials = null;
  if (proxy.auth && typeof proxy.auth === "object") {
    const username = String(proxy.auth.username || "");
    const secret = String(proxy.auth["password"] || proxy.auth.pass || "");
    if (username || secret) credentials = { username, password: secret };
  } else if (proxy.auth !== null && proxy.auth !== undefined && String(proxy.auth) !== "") {
    const raw = String(proxy.auth);
    const splitAt = raw.indexOf(":");
    credentials = splitAt >= 0 ? { username: raw.slice(0, splitAt), password: raw.slice(splitAt + 1) } : { username: raw, password: "" };
  }
  return { server, credentials };
};

class Morpheus {
  static configure(ctx = {}) {
    Morpheus_Context = ctx;
    ({
      Hestia,
      Themis,
      Ananke,
      Nomos,
      DFC,
      Version,
      MBTMath,
      MBTAdapterEnv,
      Hermes,
      MBTProcPool,
      Allowed_Render_Option_Keys,
      Build_Settlement_Receipt,
      isDisklessHtml,
      Parse_Body_Width,
      toFileUrl,
      PuppCow,
      template,
      MorpheusPoolModule,
      writeTrace
    } = ctx);
    loadShotium = ctx.loadShotium ?? (async () => import(Morpheus_Engine_Specifiers[0]));
    loadPixelShotium = ctx.loadPixelShotium ?? (async () => import(Morpheus_Engine_Specifiers[1]));
    return this;
  }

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
  static #shotiumTraces = [];
  static #shotiumTraceImages = new WeakMap();
  static #Trace_Limit = 50;
  static #shotiumWedged = false;
  static #shotiumWedgedAt = 0;
  static #shotiumWedgedReason = "";
  static #renderFlights = new Map();
  static #renderCache = new Map();
  static #renderCacheBytes = 0;
  static #Template_Compile_Cache_Max = 64;
  static #templateCompileCache = new Map();
  static #nonceSentinel = `__MBT_CSP_NONCE_${crypto.randomBytes(8).toString("hex")}__`;
  static #browserPool = null;
  static #browserPoolPromise = null;
  static #assetServer = null;
  static #assetServerPromise = null;
  static #assetPort = 0;
  static #assetSecret = crypto.randomBytes(24).toString("hex");
  static #assetSockets = new Set();
  static #assetDocs = new Map();
  static #S_Businesses = new Set(["Settings", "AdvSettings", "Status", "Git-Event-Switch", "Comm-List"]);
  static #H_Businesses = new Set(["Help", "Stock-Help", "Git-Push-Help", "AphroditeHelp"]);
  static #P2_Businesses = new Set(["Git-Notice", "Update", "Comm-Ops", "Stock-Watch", "Stock-Detail", "auster-weather", "AphroditeGallery"]);
  static #P3_Businesses = new Set(["Stock-CN", "Stock-US", "Stock-ALL"]);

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
      shotiumGateCapacity: this.#shotiumGateLimit(),
      shotiumWedged: this.#shotiumWedged,
      shotiumWedgedReason: this.#shotiumWedgedReason,
      shotiumLoading: Boolean(this.#shotiumLoading),
      shotiumAlive: Boolean(this.#shotiumEngine),
      shotiumSinceRelease: this.#shotiumSinceRelease,
      shotiumReleasePending: this.#shotiumReleasePending,
      shotiumReleaseCount: this.#shotiumReleaseCount,
      shotiumReleaseFailed: this.#shotiumReleaseFailed,
      shotiumLastReleaseAt: this.#shotiumLastReleaseAt,
      shotiumTraceCount: this.#shotiumTraces.length,
      closeReason: this.#closeReason,
      degraded: this.degraded,
      shotCount: this.#shotCount,
      shotThreshold: this.#threshold(),
      backend: String(Get_MBT().MBTConfig?.MorpheusBackend || "shotium").toLowerCase(),
      shotiumUnavailable: this.#shotiumUnavailable,
      shotiumReleaseEvery: Number(Get_MBT().MBTConfig?.MorpheusShotiumReleaseEvery || 100),
      renderFlightCount: this.#renderFlights.size,
      renderCacheBytes: this.#renderCacheBytes,
      templateCompileCacheSize: this.#templateCompileCache.size,
      dynamicPoolEnabled: this.#isDynamicPoolEnabled(),
      browserPool: (() => {
        try {
          return typeof this.#browserPool?.status === "function" ? this.#browserPool.status() : null;
        } catch {
          return null;
        }
      })(),
      renderPool: (() => {
        try {
          return typeof this.#poolRef()?.status === "function" ? this.#poolRef().status() : null;
        } catch {
          return null;
        }
      })()
    };
  }

  static engineCapacity() {
    return this.#shotiumGateLimit();
  }

  static #poolRef() {
    return Get_Pool() ?? null;
  }

  static #fallbackScale() {
    const fallback = typeof DFC !== "undefined" ? DFC.RenderScale : 300;
    return Number(Get_MBT()?.MBTConfig?.RenderScale ?? fallback) || 300;
  }

  static #shotiumGateLimit() {
    const configured = this.#rendererConfig().engineCapacity;
    const poolMod = this.#poolRef();
    const poolCapacity = typeof poolMod?.capacity === "function" ? Number(poolMod.capacity()) : 0;
    if (configured > 0) return poolCapacity > 0 ? Math.max(1, Math.min(Math.floor(configured), Math.floor(poolCapacity))) : Math.max(1, Math.floor(configured));
    return poolCapacity > 0 ? Math.max(1, Math.floor(poolCapacity)) : 1;
  }

  static #tryEnterShotium() {
    if (this.#shotiumWedged || this.#shotiumClosing || this.#closing || this.#shotiumUnavailable) return false;
    if (this.#shotiumActiveShots >= this.#shotiumGateLimit()) return false;
    this.#shotiumActiveShots += 1;
    return true;
  }

  static #leaveShotium() {
    this.#shotiumActiveShots = Math.max(0, this.#shotiumActiveShots - 1);
    this.#notifyShotiumDrain();
  }

  static #renderProfile(businessName) {
    const cfg = this.#rendererConfig();
    if (businessName === "Error-Report") return { group: "E", priority: "P0", deadlineMs: cfg.deadlineInteractiveMs };
    if (this.#S_Businesses.has(businessName)) return { group: "S", priority: "P1", deadlineMs: cfg.deadlineInteractiveMs };
    if (this.#H_Businesses.has(businessName)) return { group: "H", priority: "P1", deadlineMs: cfg.deadlineInteractiveMs };
    if (this.#P2_Businesses.has(businessName) || businessName.startsWith("Stock-")) return { group: "C", priority: "P2", deadlineMs: cfg.deadlineEventMs };
    if (this.#P3_Businesses.has(businessName)) return { group: "C", priority: "P3", deadlineMs: cfg.deadlineBackgroundMs };
    return { group: "C", priority: "P1", deadlineMs: cfg.deadlineInteractiveMs };
  }

  static #engineDeadlineAt(profile) {
    const cfg = this.#rendererConfig();
    const scale = this.#fallbackScale();
    const ratio = Math.max(0.5, Math.min(5, scale / 500));
    const budget = Math.max(8000, Math.min(cfg.captureMaxMs, Math.round(15000 * Math.pow(ratio, 1.6))));
    return Date.now() + budget;
  }

  static #composeDeadlineSignal(deadlineAt, externalSignal = null) {
    const controller = new AbortController();
    const remaining = Math.max(0, deadlineAt - Date.now());
    let timer = setTimeout(() => {
      timer = null;
      const err = new Error("渲染超过总时限");
      err.name = "AbortError";
      err.code = "E_Deadline_Exceeded";
      controller.abort(err);
    }, remaining);
    let externalListener = null;
    if (externalSignal) {
      if (typeof AbortSignal.any === "function") {
        const signal = AbortSignal.any([externalSignal, controller.signal]);
        return {
          signal,
          clear: () => {
            if (timer) clearTimeout(timer);
            timer = null;
          }
        };
      }
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        externalListener = () => controller.abort(externalSignal.reason);
        externalSignal.addEventListener("abort", externalListener, { once: true });
      }
    }
    return {
      signal: controller.signal,
      clear: () => {
        if (timer) clearTimeout(timer);
        timer = null;
        if (externalSignal && externalListener) externalSignal.removeEventListener("abort", externalListener);
        externalListener = null;
      }
    };
  }

  static #hashText(text) {
    return crypto.createHash("sha1").update(Buffer.isBuffer(text) ? text : String(text)).digest("hex");
  }

  static #stableValue(value, stack = new WeakSet()) {
    if (value === null || typeof value !== "object") {
      if (typeof value === "bigint") return { bigint: String(value) };
      if (typeof value === "number" && !Number.isFinite(value)) return { number: String(value) };
      if (typeof value === "undefined") return { undefined: true };
      if (typeof value === "function" || typeof value === "symbol") return { [typeof value]: String(value) };
      return value;
    }
    if (Buffer.isBuffer(value)) return { buffer: this.#hashText(value) };
    if (value instanceof Date) return { date: Number.isFinite(value.getTime()) ? value.toISOString() : "invalid" };
    if (stack.has(value)) return "[Circular]";
    stack.add(value);
    try {
      if (Array.isArray(value)) return value.map((item) => this.#stableValue(item, stack));
      if (value instanceof Map) {
        const entries = Array.from(value.entries()).map(([entryKey, entryValue]) => [this.#stableValue(entryKey, stack), this.#stableValue(entryValue, stack)]);
        entries.sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
        return { map: entries };
      }
      if (value instanceof Set) {
        const entries = Array.from(value.values()).map((item) => this.#stableValue(item, stack));
        entries.sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
        return { set: entries };
      }
      const out = {};
      for (const key of Object.keys(value).sort()) {
        if (key === "sysTimestamp" || key === "headerImg") continue;
        out[key] = this.#stableValue(value[key], stack);
      }
      return out;
    } finally {
      stack.delete(value);
    }
  }

  static #dataHash(data) {
    try {
      return this.#hashText(JSON.stringify(this.#stableValue(data ?? {})));
    } catch {
      return this.#hashText(String(data));
    }
  }

  static #navConfig(navOpts = null) {
    const cfg = this.#rendererConfig();
    const raw = navOpts && typeof navOpts === "object" ? navOpts : {};
    const requestedWaitUntil = String(raw.waitUntil ?? cfg.waitUntil).trim() || "load";
    const timeoutValue = Number(raw.timeout);
    const timeout = Number.isFinite(timeoutValue) && timeoutValue > 0 ? Math.floor(timeoutValue) : cfg.timeout;
    const supported = { load: "load", networkidle: "networkidle", networkidle0: "networkidle", networkidle1: "networkidle", networkidle2: "networkidle" };
    const waitUntil = supported[requestedWaitUntil] ?? "load";
    return {
      requestedWaitUntil,
      waitUntil,
      timeout,
      normalizedFrom: supported[requestedWaitUntil] && requestedWaitUntil !== waitUntil ? requestedWaitUntil : null
    };
  }

  static async #templateIdentity(options) {
    if (options.htmlContent) return `html:${this.#hashText(options.htmlContent)}`;
    if (options.tplFile) {
      let revision = "";
      try {
        const stats = await fsPromises.stat(options.tplFile);
        revision = `:${stats.mtimeMs}:${stats.size}`;
      } catch {}
      return `file:${options.tplFile}${revision}`;
    }
    if (options.tplName) {
      let revision = "";
      try {
        const resolved = await Resolve_Template_Path(options.tplName, Template_Ctx());
        if (resolved?.success) revision = `:${this.#hashText(resolved.data)}`;
      } catch {}
      return `tpl:${options.tplName}${revision}`;
    }
    return "none";
  }

  static async #flightKey(businessName, options, profile) {
    if (profile.group === "S") return `S:${businessName}`;
    const nav = this.#navConfig(options.navOpts);
    const descriptor = {
      businessName,
      version: Version,
      template: await this.#templateIdentity(options),
      width: options.width ?? "",
      scale: this.#fallbackScale(),
      imgType: options.imgType ?? "png",
      transparent: options.Transparent_Background === true,
      padding: Number(options.padding) || 0,
      pageBoundingRect: options.pageBoundingRect ?? { selector: "body" },
      backend: this.#resolveBackend(options),
      navOpts: { waitUntil: nav.requestedWaitUntil, timeout: nav.timeout },
      MorpheusSignal: options.MorpheusSignal === false ? false : options.MorpheusSignal ?? false,
      renderMatrix: Get_MBT()?.RenderMatrix?.() ?? null
    };
    return `${profile.group}:${this.#hashText(JSON.stringify(this.#stableValue(descriptor)))}|${this.#dataHash(options.data ?? {})}`;
  }

  static #cacheGet(key) {
    const cfg = this.#rendererConfig();
    if (cfg.helpCacheMaxBytes <= 0) return null;
    const entry = this.#renderCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.at > cfg.helpCacheTTLMs) {
      this.#renderCache.delete(key);
      this.#renderCacheBytes = Math.max(0, this.#renderCacheBytes - entry.buffer.length);
      return null;
    }
    this.#renderCache.delete(key);
    this.#renderCache.set(key, entry);
    return entry.buffer;
  }

  static #cacheSet(key, buffer) {
    const cfg = this.#rendererConfig();
    if (cfg.helpCacheMaxBytes <= 0 || !buffer?.length || buffer.length > cfg.helpCacheMaxBytes) return;
    const previous = this.#renderCache.get(key);
    if (previous) this.#renderCacheBytes = Math.max(0, this.#renderCacheBytes - previous.buffer.length);
    this.#renderCache.set(key, { buffer, at: Date.now() });
    this.#renderCacheBytes += buffer.length;
    while (this.#renderCacheBytes > cfg.helpCacheMaxBytes && this.#renderCache.size > 0) {
      const oldestKey = this.#renderCache.keys().next().value;
      const oldest = this.#renderCache.get(oldestKey);
      this.#renderCache.delete(oldestKey);
      this.#renderCacheBytes = Math.max(0, this.#renderCacheBytes - (oldest?.buffer?.length ?? 0));
    }
  }

  static #compileCacheGet(key) {
    const entry = this.#templateCompileCache.get(key);
    if (!entry) return null;
    this.#templateCompileCache.delete(key);
    this.#templateCompileCache.set(key, entry);
    return entry;
  }

  static #compileCacheSet(key, compiled) {
    if (this.#templateCompileCache.has(key)) this.#templateCompileCache.delete(key);
    this.#templateCompileCache.set(key, compiled);
    while (this.#templateCompileCache.size > this.#Template_Compile_Cache_Max) {
      const oldestKey = this.#templateCompileCache.keys().next().value;
      if (oldestKey === undefined) break;
      this.#templateCompileCache.delete(oldestKey);
    }
  }

  static #abortError(message, code = "ABORT_ERR", name = "AbortError") {
    const err = new Error(message);
    err.name = name;
    err.code = code;
    return err;
  }

  static #awaitDeadline(promise, deadlineAt, trace, signal = null) {
    if (signal?.aborted) {
      return Promise.reject(this.#abortError(`渲染等待期间收到取消：${String(signal.reason || "Abort")}`));
    }
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0) {
      trace.deadlineStage = trace.deadlineStage || "entry";
      return Promise.resolve(null);
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      let onAbort = null;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (signal && onAbort) signal.removeEventListener("abort", onAbort);
        fn(value);
      };
      Promise.resolve(promise).then(
        (result) => finish(resolve, result),
        (err) => finish(reject, err)
      );
      timer = setTimeout(() => {
        trace.deadlineStage = trace.deadlineStage || "entry";
        finish(resolve, null);
      }, remaining);
      if (signal) {
        onAbort = () => finish(reject, this.#abortError(`渲染等待期间收到取消：${String(signal.reason || "Abort")}`));
        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }

  static #awaitStep(promise, deadlineAt = 0, signal = null) {
    if (signal?.aborted) {
      return Promise.reject(this.#abortError(`浏览器任务收到取消：${String(signal.reason || "Abort")}`));
    }
    const remaining = deadlineAt > 0 ? deadlineAt - Date.now() : Infinity;
    if (deadlineAt > 0 && remaining <= 0) {
      return Promise.reject(this.#abortError("浏览器任务超过总时限", "E_Deadline_Exceeded"));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      let onAbort = null;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (signal && onAbort) signal.removeEventListener("abort", onAbort);
        fn(value);
      };
      Promise.resolve(promise).then(
        (result) => finish(resolve, result),
        (err) => finish(reject, err)
      );
      if (deadlineAt > 0) {
        timer = setTimeout(() => finish(reject, this.#abortError("浏览器任务超过总时限", "E_Deadline_Exceeded")), remaining);
      }
      if (signal) {
        onAbort = () => {
          const reason = signal.reason;
          finish(reject, reason instanceof Error ? reason : this.#abortError(`浏览器任务收到取消：${String(reason || "Abort")}`));
        };
        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }

  static #awaitClose(task, timeoutMs) {
    const limitMs = Math.max(0, Number(timeoutMs) || 0);
    return new Promise((resolve) => {
      let settled = false;
      let timer = setTimeout(() => {
        timer = null;
        if (settled) return;
        settled = true;
        resolve({ ok: false, timeout: true });
      }, limitMs);
      Promise.resolve()
        .then(task)
        .then(
          () => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve({ ok: true, timeout: false });
          },
          (err) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve({ ok: false, timeout: false, error: err });
          }
        );
    });
  }

  static #makePending(options) {
    let resolveRef;
    let rejectRef;
    const promise = new Promise((resolve, reject) => {
      resolveRef = resolve;
      rejectRef = reject;
    });
    promise.catch(() => {});
    return { options, promise, resolve: resolveRef, reject: rejectRef, waiters: 0, clearDeadline: null };
  }

  static #launchFlight(businessName, options, record, clearDeadline = null) {
    record.activeClearDeadline = clearDeadline;
    const promise = this.shot(businessName, options);
    const wrapped = promise.finally(() => {
      if (record.active !== wrapped) return;
      record.activeClearDeadline?.();
      record.activeClearDeadline = null;
      if (record.pending) {
        const pending = record.pending;
        record.pending = null;
        const next = this.#launchFlight(businessName, pending.options, record, pending.clearDeadline);
        pending.clearDeadline = null;
        record.active = next;
        next.then(pending.resolve, pending.reject);
        return;
      }
      record.active = null;
      if (this.#renderFlights.get(`S:${businessName}`) === record) this.#renderFlights.delete(`S:${businessName}`);
    });
    record.active = wrapped;
    return wrapped;
  }

  static async #runLatestWins(businessName, options, deadlineAt, trace, requestSignal = null) {
    if (requestSignal?.aborted) {
      return Promise.reject(this.#abortError(`渲染开始前收到取消：${String(requestSignal.reason || "Abort")}`));
    }
    trace.latestWins = true;
    const key = `S:${businessName}`;
    let record = this.#renderFlights.get(key);
    if (!record) {
      record = { active: null, pending: null, activeClearDeadline: null };
      this.#renderFlights.set(key, record);
    }
    const flightDeadline = this.#composeDeadlineSignal(deadlineAt, null);
    const flightOptions = { ...options, signal: flightDeadline.signal };
    let target;
    if (!record.active) {
      target = this.#launchFlight(businessName, flightOptions, record, flightDeadline.clear);
    } else {
      if (!record.pending) {
        record.pending = this.#makePending(flightOptions);
        record.pending.clearDeadline = flightDeadline.clear;
      } else {
        record.pending.clearDeadline?.();
        record.pending.options = flightOptions;
        record.pending.clearDeadline = flightDeadline.clear;
      }
      record.pending.waiters += 1;
      target = record.pending.promise;
      trace.flightJoiners = record.pending.waiters;
    }
    return this.#awaitDeadline(target, deadlineAt, trace, requestSignal);
  }

  static async #runFlightV2(businessName, options, trace) {
    const cfg = this.#rendererConfig();
    const profile = this.#renderProfile(businessName);
    const deadlineAt = Date.now() + profile.deadlineMs;
    const engineDeadlineAt = Math.min(deadlineAt, this.#engineDeadlineAt(profile));
    const requestSignal = options.signal || null;
    const makeLeader = (signal) => ({
      ...options,
      signal,
      __v2Core: true,
      __trace: trace,
      __deadlineAt: deadlineAt,
      __engineDeadlineAt: engineDeadlineAt,
      __profile: profile,
      __priority: profile.priority
    });
    trace.deadlineAt = deadlineAt;
    trace.engineDeadlineAt = engineDeadlineAt;
    if (profile.group === "E" || !cfg.flightEnabled) {
      const deadline = this.#composeDeadlineSignal(deadlineAt, requestSignal);
      try {
        return await this.shot(businessName, makeLeader(deadline.signal));
      } finally {
        deadline.clear();
      }
    }
    const key = await this.#flightKey(businessName, options, profile);
    trace.flightKey = key;
    if (profile.group === "S" && cfg.latestWinsEnabled) {
      return await this.#runLatestWins(businessName, makeLeader(null), deadlineAt, trace, requestSignal);
    }
    if (profile.group === "H") {
      const cached = this.#cacheGet(key);
      if (cached) {
        trace.cacheHit = true;
        return cached;
      }
    }
    const existing = this.#renderFlights.get(key);
    if (existing) {
      existing.joiners += 1;
      trace.flightJoiners = existing.joiners;
      return await this.#awaitDeadline(existing.promise, deadlineAt, trace, requestSignal);
    }
    const flightDeadline = this.#composeDeadlineSignal(deadlineAt, null);
    const record = { joiners: 0, promise: null, key };
    record.promise = this.shot(businessName, makeLeader(flightDeadline.signal)).finally(() => {
      flightDeadline.clear();
      if (this.#renderFlights.get(key) === record) this.#renderFlights.delete(key);
    });
    record.promise.then((result) => {
      if (profile.group === "H" && result) this.#cacheSet(key, result);
    }, () => {});
    this.#renderFlights.set(key, record);
    return await this.#awaitDeadline(record.promise, deadlineAt, trace, requestSignal);
  }

  static #createTrace(businessName) {
    return {
      id: crypto.randomBytes(3).toString("hex").toUpperCase(),
      businessName,
      pid: process?.pid ?? null,
      startedAt: Date.now(),
      startedPerf: performance.now(),
      engineStartedAt: null,
      completedAt: null,
      captureMs: null,
      schedulerWaitMs: null,
      lockWaitMs: null,
      prepareMs: null,
      engineMs: null,
      engineOutsideCaptureMs: null,
      resourceFailed: 0,
      navNormalized: null,
      deadlineAt: null,
      engineDeadlineAt: null,
      deadlineStage: null,
      engineGateActive: null,
      engineGateCapacity: null,
      overflow: false,
      overflowReason: null,
      overflowMs: null,
      flightKey: null,
      flightJoiners: 0,
      latestWins: false,
      cacheHit: false,
      wedged: false,
      workerId: null,
      workerPid: null,
      deliveryMs: null,
      totalMs: null,
      status: "pending",
      enabled: true,
      finished: false,
      fallback: false,
      fallbackMs: null,
      deliverySuccess: null,
      deliveryAttempts: 0,
      bufferBytes: 0,
      stats: null,
      errorStats: null,
      error: null,
      deliveryError: null,
      before: null,
      after: null,
      registered: false
    };
  }

  static #schedulerSnapshot() {
    try {
      return typeof Get_Scheduler() !== "undefined" && typeof Get_Scheduler()?.Snapshot === "function" ? Get_Scheduler().Snapshot() : null;
    } catch {
      return null;
    }
  }

  static #memorySnapshot() {
    try {
      return typeof process?.memoryUsage === "function" ? { ...process.memoryUsage() } : null;
    } catch {
      return null;
    }
  }

  static #sampleTrace(engine) {
    let shotium = null;
    try {
      shotium = engine?.status?.() ?? null;
    } catch {}
    return {
      capturedAt: Date.now(),
      scheduler: this.#schedulerSnapshot(),
      shotium,
      morpheus: this.status(),
      memory: this.#memorySnapshot()
    };
  }

  static #roundMs(value) {
    if (value === null || value === undefined || value === "") return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.round(numeric * 100) / 100 : null;
  }

  static #formatMs(value) {
    const rounded = this.#roundMs(value);
    return rounded === null ? "未知" : `${rounded}ms`;
  }

  static #formatMb(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric >= 0 ? `${(numeric / 1048576).toFixed(1)}MB` : "未知";
  }

  static #traceLabel(trace, Hades) {
    const label = `[${trace.id}]`;
    return typeof Hades?.colorize === "function" && typeof Hades?.nextColor === "function" ? Hades.colorize(label, Hades.nextColor()) : label;
  }

  static #startTrace(trace) {
    if (!trace.enabled || trace.registered) return;
    trace.registered = true;
    this.#shotiumTraces.push(trace);
    if (this.#shotiumTraces.length > this.#Trace_Limit) this.#shotiumTraces.splice(0, this.#shotiumTraces.length - this.#Trace_Limit);
  }

  static #failTrace(trace, failure, Hades, status = "") {
    if (!trace.enabled || trace.completedAt) return;
    trace.status = status || (failure?.name === "AbortError" ? "aborted" : "failure");
    trace.error = {
      name: String(failure?.name ?? "Error"),
      code: failure?.code ?? null,
      message: String(failure?.message ?? failure).replace(/\s+/g, " ").slice(0, 240)
    };
    trace.before ??= this.#sampleTrace(this.#shotiumEngine);
    trace.after = this.#sampleTrace(this.#shotiumEngine);
    trace.completedAt = Date.now();
    trace.captureMs = this.#roundMs(performance.now() - trace.startedPerf);
    this.#finishTrace(trace, false, Hades);
  }

  static #finishTrace(trace, force = false, Hades = null) {
    this.#startTrace(trace);
    if (!trace.enabled || (trace.finished && !force)) return;
    trace.finished = true;
    const queued = trace.before?.scheduler?.channels?.browser_render?.queued;
    Hades?.D?.(`${this.#traceLabel(trace, Hades)} 渲染调度: [${trace.businessName}] (排队 ${this.#formatMs(trace.schedulerWaitMs)}, 锁等待 ${this.#formatMs(trace.lockWaitMs)}, 准备 ${this.#formatMs(trace.prepareMs)}, 队列 ${queued ?? "未知"}, RSS ${this.#formatMb(trace.before?.memory?.rss)})`);
    const stats = trace.stats ?? trace.errorStats;
    const outcome = trace.status === "success" ? "成功" : trace.status === "failure" ? "失败" : trace.status === "unavailable" ? "不可用" : trace.status === "aborted" ? "已取消" : trace.status === "closing" ? "已关闭" : trace.status === "fallback" ? "回退成功" : "空结果";
    const reason = trace.error ? `, 原因 ${trace.error.message}` : "";
    Hades?.D?.(`${this.#traceLabel(trace, Hades)} 渲染阶段: [${trace.businessName}] (结果 ${outcome}, 引擎 ${this.#formatMs(trace.engineMs)}, 引擎外 ${this.#formatMs(trace.engineOutsideCaptureMs)}, setup ${this.#formatMs(stats?.setup)}, fetch ${this.#formatMs(stats?.fetch)}, wait ${this.#formatMs(stats?.wait)}, lifecycle ${this.#formatMs(stats?.lifecycle)}, paint ${this.#formatMs(stats?.paint)}, raster ${this.#formatMs(stats?.raster)}, encode ${this.#formatMs(stats?.encode)}, total ${this.#formatMs(stats?.total)}, RSS ${this.#formatMb(trace.before?.memory?.rss)} → ${this.#formatMb(trace.after?.memory?.rss)}${reason})`);
    this.#writeTrace(trace);
  }

  static async #writeTrace(trace) {
    try {
      await writeTrace(trace);
    } catch {}
  }

  static diagnostics() {
    return structuredClone(this.#shotiumTraces);
  }

  static async resolveTemplatePath(tplName) {
    return await Resolve_Template_Path(tplName, Template_Ctx());
  }

  static async getTemplate(filename) {
    return await Get_Template(filename, Template_Ctx());
  }

  static async measureDelivery(input, task, logger = null) {
    const trace = typeof input === "object" && input !== null ? this.#shotiumTraceImages.get(input) : null;
    if (!trace) return task();
    const Hades = Resolve_Hades(Morpheus_Context, logger);
    const startedPerf = performance.now();
    trace.deliverySuccess = null;
    trace.deliveryError = null;
    trace.deliveryAttempts += 1;
    try {
      const result = await task();
      trace.deliverySuccess = result !== false;
      return result;
    } catch (err) {
      trace.deliverySuccess = false;
      trace.deliveryError = String(err?.message ?? err).replace(/\s+/g, " ").slice(0, 240);
      throw err;
    } finally {
      trace.deliveryMs = this.#roundMs(performance.now() - startedPerf);
      trace.totalMs = this.#roundMs(performance.now() - trace.startedPerf);
      trace.deliveryCompletedAt = Date.now();
      await this.#writeTrace(trace);
      Hades.D(`${this.#traceLabel(trace, Hades)} 消息投递: [${trace.businessName}] (结果 ${trace.deliverySuccess ? "成功" : "失败"}, 投递 ${this.#formatMs(trace.deliveryMs)}, 全流程 ${this.#formatMs(trace.totalMs)})`);
    }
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
    return path.join(Get_MBT().Paths.TempNiuPath, "Render");
  }

  static async #ensureDir(logger = console) {
    const Hades = Resolve_Hades(Morpheus_Context, logger);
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
    const v = Number(Get_MBT().MBTConfig?.RRThreshold ?? 0);
    return v > 0 ? v : (this.#envThreshold ??= (Get_Docker()?.isDockerEnv?.() ? 50 : 200));
  }

  static #rendererConfig() {
    const cfg = Get_MBT().MBTConfig || {};
    const backend = String(cfg.MorpheusBackend ?? "shotium").trim().toLowerCase();
    const waitUntil = ["load", "networkidle"].includes(String(cfg.MorpheusWaitUntil ?? "").trim()) ? String(cfg.MorpheusWaitUntil).trim() : "load";
    const releaseEveryValue = Number(cfg.MorpheusShotiumReleaseEvery ?? 100);
    const releaseMinIntervalValue = Number(cfg.MorpheusShotiumReleaseMinIntervalMs ?? 300000);
    const positive = (value, fallback) => {
      const numeric = Number(value);
      return Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;
    };
    return {
      backend: backend === "shotium" ? "shotium" : "puppeteer",
      fallback: cfg.MorpheusFallback !== false,
      waitUntil,
      timeout: positive(cfg.MorpheusTimeout, 30000),
      cacheDir: String(cfg.MorpheusCacheDir ?? "").trim(),
      releaseEvery: Number.isFinite(releaseEveryValue) && releaseEveryValue >= 0 ? Math.floor(releaseEveryValue) : 100,
      releaseMinIntervalMs: Number.isFinite(releaseMinIntervalValue) && releaseMinIntervalValue >= 0 ? Math.floor(releaseMinIntervalValue) : 300000,
      pipeline: String(cfg.Morpheus_Render_Pipeline ?? "v2").trim().toLowerCase() === "v1" ? "v1" : "v2",
      engineCapacity: Number(cfg.MorpheusEngine_Capacity) > 0 ? Math.floor(Number(cfg.MorpheusEngine_Capacity)) : 0,
      captureMaxMs: positive(cfg.MorpheusEngine_Capture_Max_Ms, 30000),
      wedgeMs: positive(cfg.MorpheusEngine_Wedge_Ms, 90000),
      minBudgetMs: positive(cfg.MorpheusEngine_Min_Budget_Ms, 2000),
      deadlineInteractiveMs: positive(cfg.MorpheusDeadline_Interactive_Ms, 45000),
      deadlineEventMs: positive(cfg.MorpheusDeadline_Event_Ms, 60000),
      deadlineBackgroundMs: positive(cfg.MorpheusDeadline_Background_Ms, 90000),
      overflowMinBudgetMs: positive(cfg.MorpheusOverflow_Min_Budget_Ms, 8000),
      browserRenderCap: Number(cfg.Cerberus_BrowserRender_Cap) > 0 ? Math.floor(Number(cfg.Cerberus_BrowserRender_Cap)) : 0,
      browserFetchCap: positive(cfg.Cerberus_BrowserFetch_Cap, 2),
      flightEnabled: cfg.MorpheusFlight_Enabled !== false,
      latestWinsEnabled: cfg.MorpheusLatestWins_Enabled !== false,
      helpCacheMaxBytes: Number.isFinite(Number(cfg.MorpheusHelpCache_Max_Bytes)) && Number(cfg.MorpheusHelpCache_Max_Bytes) >= 0 ? Math.floor(Number(cfg.MorpheusHelpCache_Max_Bytes)) : 16777216,
      helpCacheTTLMs: positive(cfg.MorpheusHelpCache_TTL_Ms, 600000),
      poolEnabled: cfg.Morpheus_Render_Pool_Enabled === true,
      poolMax: positive(cfg.RenderWorker_Pool_Max, 4)
    };
  }

  static #resolveBackend(options = {}) {
    const requested = String(options.backend ?? "").trim().toLowerCase();
    if (requested === "shotium" || requested === "puppeteer") return requested;
    return this.#rendererConfig().backend;
  }

  static #isDynamicPoolEnabled() {
    return Get_MBT()?.MBTConfig?.MorpheusDynamicPool !== false;
  }

  static async #getBrowserPool(Hades, options = {}) {
    if (!this.#isDynamicPoolEnabled() || this.#closing) return null;
    if (this.#browserPool) return this.#browserPool;
    if (Nomos?.isDeployed === false && !options?.lane && typeof Morpheus_Context.loadBrowserPool !== "function") {
      return null;
    }
    if (!this.#browserPoolPromise) {
      this.#browserPoolPromise = (async () => {
        let mod = null;
        try {
          mod = typeof Morpheus_Context.loadBrowserPool === "function" ? await Morpheus_Context.loadBrowserPool() : await import("./Morpheus_BrowserPool.js");
        } catch {
          return null;
        }
        const factory = mod?.MorpheusBrowserPool ?? mod?.default?.MorpheusBrowserPool ?? null;
        if (typeof factory !== "function") return null;
        const pool = factory({
          PuppCow,
          MBTProcPool,
          Hestia,
          Moirai: typeof Morpheus_Context.Moirai !== "undefined" ? Morpheus_Context.Moirai : null,
          getMBT: Get_MBT,
          getDocker: Get_Docker,
          getPool: Get_Pool,
          Build_Settlement_Receipt,
          findBrowserPath: () => this.#FindBrowserPath()
        });
        this.#browserPool = pool;
        return pool;
      })().finally(() => {
        this.#browserPoolPromise = null;
      });
    }
    return await this.#browserPoolPromise;
  }

  static async #getMorpheusPool(Hades) {
    const current = Get_Pool();
    if (current) return current;
    if (typeof MorpheusPoolModule !== "function") return null;
    Set_Pool(await MorpheusPoolModule(Hades).catch(() => null));
    return Get_Pool();
  }

  static async #getShotium(Hades) {
    if (this.#shotiumClosing || this.#closing || this.#shotiumWedged) return null;
    if (this.#shotiumEngine) return this.#shotiumEngine;
    if (this.#shotiumUnavailable) return null;
    if (this.#rendererConfig().poolEnabled) {
      const pool = await this.#getMorpheusPool(Hades).catch(() => null);
      if (pool?.engine) {
        this.#shotiumEngine = pool.engine;
        return this.#shotiumEngine;
      }
    }
    if (!this.#shotiumLoading) {
      const loadingPromise = (async () => {
        let mod = null;
        try {
          mod = await loadShotium();
        } catch {}
        if (!mod) {
          try {
            mod = await loadPixelShotium();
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
        const cacheDir = cfg.cacheDir || "temp/shotium";
        try {
          await Ananke.mkdirs(cacheDir);
          await Promise.resolve(engine.start({ cacheDir, cacheMaxBytes: 256 * 1024 * 1024 }));
        } catch {
          try {
            await Promise.resolve(engine.start());
          } catch {
            this.#shotiumUnavailable = true;
            return null;
          }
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
    const { imgType, Transparent_Background, pageBoundingRect, width, Hades, signal, navOpts } = options;
    const trace = options.trace ?? this.#createTrace(businessName);
    this.#startTrace(trace);
    trace.engineGateActive = this.#shotiumActiveShots;
    trace.engineGateCapacity = this.#shotiumGateLimit();
    if (signal?.aborted || this.#shotiumClosing || this.#closing) {
      const stopping = Boolean(this.#shotiumClosing || this.#closing);
      const failure = new Error(stopping ? "Shotium 渲染器正在关闭" : `渲染开始前收到取消：${String(signal?.reason || "Abort")}`);
      failure.name = stopping ? "ShotiumClosing" : "AbortError";
      failure.code = stopping ? "RENDER_CLOSING" : "ABORT_ERR";
      this.#leaveShotium();
      this.#failTrace(trace, failure, Hades, stopping ? "closing" : "aborted");
      return null;
    }
    if (!htmlPath || !fs.existsSync(htmlPath)) {
      const failure = new Error(`渲染 HTML 文件不存在: ${htmlPath}`);
      failure.name = "RenderHtmlMissing";
      failure.code = "RENDER_HTML_MISSING";
      this.#leaveShotium();
      this.#failTrace(trace, failure, Hades);
      return null;
    }
    let engine = null;
    try {
      engine = await this.#getShotium(Hades);
    } catch (err) {
      this.#leaveShotium();
      this.#failTrace(trace, err, Hades);
      return null;
    }
    if (!engine) {
      this.#leaveShotium();
      this.#failTrace(trace, { name: "ShotiumUnavailable", code: null, message: "Shotium 引擎不可用" }, Hades, "unavailable");
      return null;
    }
    if (this.#shotiumClosing || this.#closing || signal?.aborted) {
      const stopping = Boolean(this.#shotiumClosing || this.#closing);
      const failure = new Error(stopping ? "Shotium 渲染器正在关闭" : `渲染开始前收到取消：${String(signal?.reason || "Abort")}`);
      failure.name = stopping ? "ShotiumClosing" : "AbortError";
      failure.code = stopping ? "RENDER_CLOSING" : "ABORT_ERR";
      this.#leaveShotium();
      this.#failTrace(trace, failure, Hades, stopping ? "closing" : "aborted");
      return null;
    }
    const cfg = this.#rendererConfig();
    const type = imgType === "jpeg" ? "jpeg" : imgType === "webp" ? "webp" : "png";
    const deadlineAt = Number(options.deadlineAt) > 0 ? Number(options.deadlineAt) : 0;
    const nav = this.#navConfig(navOpts);
    const remainingNavBudget = deadlineAt > 0 ? Math.max(1, deadlineAt - Date.now()) : nav.timeout;
    trace.navNormalized = nav.normalizedFrom;
    const shotOptions = {
      file: toFileUrl(htmlPath),
      type,
      viewport: Number(width) > 0 ? { width: Number(width), height: 1000 } : { width: 800, height: 600 },
      scale: 1,
      pageGotoParams: { waitUntil: nav.waitUntil, timeout: Math.max(1, Math.min(nav.timeout, remainingNavBudget)) },
      allowFileAccess: true
    };
    if (type !== "png") shotOptions.quality = type === "webp" ? 90 : 80;
    if (Transparent_Background && type !== "jpeg") shotOptions.omitBackground = true;
    trace.before = this.#sampleTrace(engine);
    trace.engineStartedAt = Date.now();
    this.#startTrace(trace);
    const engineStartedPerf = performance.now();
    let settled = false;
    let abandoned = false;
    let released = false;
    let wedgeTimer = null;
    const releaseShotium = () => {
      if (released) return;
      released = true;
      this.#leaveShotium();
      if (this.#shotiumWedged) {
        this.#shotiumWedged = false;
        this.#shotiumWedgedAt = 0;
        this.#shotiumWedgedReason = "";
      }
    };
    const settleAbandoned = () => {
      abandoned = true;
      trace.deadlineStage = "engine";
      if (trace.completedAt) return;
      const failure = this.#abortError("Shotium 捕获超过总时限", "E_Deadline_Exceeded");
      trace.status = "aborted";
      trace.error = {
        name: failure.name,
        code: failure.code,
        message: failure.message
      };
      trace.engineMs = this.#roundMs(performance.now() - engineStartedPerf);
      trace.after = this.#sampleTrace(engine);
      trace.completedAt = Date.now();
      trace.captureMs = this.#roundMs(performance.now() - trace.startedPerf);
      this.#finishTrace(trace, false, Hades);
    };
    const finish = (buffer, failure) => {
      settled = true;
      if (wedgeTimer) clearTimeout(wedgeTimer);
      if (abandoned) {
        releaseShotium();
        return;
      }
      if (failure) trace.errorStats = failure?.stats ? { ...failure.stats } : null;
      trace.engineMs = this.#roundMs(performance.now() - engineStartedPerf);
      const captureStats = trace.stats ?? trace.errorStats;
      const nativeTotal = Number(captureStats?.timing?.total ?? captureStats?.total);
      trace.resourceFailed = Math.max(0, Number(captureStats?.failed) || 0);
      trace.engineOutsideCaptureMs = trace.engineMs !== null && Number.isFinite(nativeTotal) ? this.#roundMs(Math.max(0, trace.engineMs - nativeTotal)) : null;
      trace.after = this.#sampleTrace(engine);
      trace.completedAt = Date.now();
      trace.captureMs = this.#roundMs(performance.now() - trace.startedPerf);
      trace.status = failure ? "failure" : buffer ? "success" : "empty";
      trace.bufferBytes = buffer?.length ?? 0;
      if (failure) {
        trace.error = {
          name: String(failure?.name ?? "Error"),
          code: failure?.code ?? null,
          message: String(failure?.message ?? failure).replace(/\s+/g, " ").slice(0, 240)
        };
      }
      this.#finishTrace(trace, false, Hades);
      if (buffer) this.#shotiumTraceImages.set(buffer, trace);
      releaseShotium();
    };
    if (deadlineAt && deadlineAt - Date.now() <= 0) {
      settleAbandoned();
      releaseShotium();
      return null;
    }
    const native = (async () => {
      if (pageBoundingRect?.selector) return await engine.screenshot({ ...shotOptions, selector: pageBoundingRect.selector });
      if (pageBoundingRect) return await engine.screenshot({ ...shotOptions, clip: pageBoundingRect });
      return await engine.screenshot({ ...shotOptions, fullPage: true });
    })();
    const tracked = native.then(
      (result) => {
        if (!abandoned) trace.stats = result?.stats ? { ...result.stats } : null;
        const image = result?.image;
        const buffer = image ? (Buffer.isBuffer(image) ? image : Buffer.from(image)) : null;
        if (buffer && !abandoned) {
          this.#shotiumSinceRelease += 1;
          if (cfg.releaseEvery > 0 && this.#shotiumSinceRelease >= cfg.releaseEvery && Date.now() - this.#shotiumLastReleaseAt >= cfg.releaseMinIntervalMs) {
            this.#shotiumReleasePending = true;
          }
        }
        finish(buffer, null);
        return buffer;
      },
      (err) => {
        finish(null, err);
        return null;
      }
    );
    tracked.catch(() => {});
    wedgeTimer = setTimeout(() => {
      if (settled) return;
      this.#shotiumWedged = true;
      this.#shotiumWedgedAt = Date.now();
      this.#shotiumWedgedReason = "capture";
      if (!abandoned) trace.wedged = true;
      Hades.W(`Shotium 捕获超过 ${cfg.wedgeMs}ms，已切换备用渲染`);
      void this.#poolRef()?.replaceWedged?.(cfg.wedgeMs).catch?.(() => {});
    }, cfg.wedgeMs);
    wedgeTimer.unref?.();
    if (deadlineAt) {
      const remaining = deadlineAt - Date.now();
      let timer = null;
      try {
        const winner = await Promise.race([
          tracked,
          new Promise((resolve) => {
            timer = setTimeout(() => resolve(null), remaining);
          })
        ]);
        if (winner === null) {
          settleAbandoned();
          return null;
        }
        return winner;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    return await tracked;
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
        if (this.#poolRef()?.engine === engine) Set_Pool(null);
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
      const stopResult = await this.#awaitClose(() => engine.stop(), timeoutMs);
      if (stopResult.ok) {
        this.#shotiumEngine = null;
        if (this.#poolRef()?.engine === engine) Set_Pool(null);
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
      this.#shotiumCloseFailed = true;
      return Build_Settlement_Receipt({
        resource: "shotium",
        stopped: false,
        closed: false,
        registryCleared: false,
        failed: [stopResult.timeout ? `shotium.stop_timeout:${timeoutMs}` : String(stopResult.error?.message ?? stopResult.error)]
      });
    })().finally(() => {
      if (this.#shotiumClosing === op) this.#shotiumClosing = null;
    });
    this.#shotiumClosing = op;
    return op;
  }

  static async #sweepProfiles() {
    const root = path.join(Get_MBT().Paths.TempNiuPath, "Chromium-Profile");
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

  static #kvKey() {
    return "morpheus:ws_endpoint";
  }

  static #clearStoredEndpoint() {
    const store = Get_Store();
    if (typeof store?.KV_Delete === "function") {
      store.KV_Delete(this.#kvKey()).catch(() => {});
    }
    const redisClient = Get_Redis();
    if (redisClient && typeof redisClient.del === "function") {
      redisClient.del(this.#redisKey()).catch(() => {});
    }
  }

  static async #reuseBrowser(initSeq) {
    const store = Get_Store();
    const redisClient = Get_Redis();
    const kvKey = this.#kvKey();
    const redisKey = this.#redisKey();
    let ws = null;
    let source = "";
    if (typeof store?.KV_Get === "function") {
      ws = await store.KV_Get(kvKey).catch(() => null);
      if (ws) source = "kv";
    }
    if (!ws && redisClient) {
      ws = await redisClient.get(redisKey).catch(() => null);
      if (ws) source = "redis";
    }
    if (!ws) return null;
    const browser = await PuppCow.connect({ browserWSEndpoint: ws }).catch(() => null);
    if (!browser) {
      if (source === "kv" && typeof store?.KV_Delete === "function") {
        await store.KV_Delete(kvKey).catch(() => {});
      }
      if (source === "redis" && redisClient) {
        await redisClient.del(redisKey).catch(() => {});
      }
      return null;
    }
    if (source === "redis" && typeof store?.KV_Set === "function") {
      store.KV_Set(kvKey, ws, { ttlMs: Browser_Endpoint_TTL_Ms }).catch(() => {});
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
    this.#regToken = `Morpheus:Browser:${Date.now()}`;
    Hestia.register("Puppeteer", this.#regToken, this.#browserInstance, () => this.reset());
    this.#hasBoundExit = true;
  }

  static async #getBrowser(logger = console, options = {}) {
    const Hades = Resolve_Hades(Morpheus_Context, logger);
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

      const disableDevShm = Get_Docker()?.needsDisableDevShm ? Get_Docker().needsDisableDevShm() : true;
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
          "--disable-crash-reporter",
          "--disable-crashpad",
          "--disable-background-networking",
          "--disable-background-timer-throttling",
          "--disable-renderer-backgrounding",
          "--disable-backgrounding-occluded-windows",
          "--disable-ipc-flooding-protection"
        ]
      };

      Get_Docker()?.applyBrowserArgs?.(launchOptions.args, { DSProcess: Get_MBT().MBTConfig?.DSProcess === true });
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
      if (typeof launched.wsEndpoint === "function") {
        const endpoint = launched.wsEndpoint();
        const store = Get_Store();
        if (typeof store?.KV_Set === "function") {
          store.KV_Set(this.#kvKey(), endpoint, { ttlMs: Browser_Endpoint_TTL_Ms }).catch(() => {});
        } else if (Get_Redis()) {
          Get_Redis().set(this.#redisKey(), endpoint, { EX: 60 * 60 * 24 * 30 }).catch(() => {});
        }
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

  static async dispose() {
    return Morpheus.reset();
  }

  static async terminate() {
    return Morpheus.dispose();
  }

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
    this.#templateCompileCache.clear();
    const browserReceipt = await this.closeBrowser("reset", options);
    const shotiumReceipt = await this.stopShotium(options);
    await this.#closeAssetServer().catch(() => {});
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

  static async #closePageSafe(page, context, options = {}) {
    const { counted = true, closeTimeoutMs = 5000 } = options;
    const failed = [];
    try {
      if (page) {
        const result = await this.#awaitClose(() => page.close(), closeTimeoutMs);
        if (!result.ok) failed.push(result.timeout ? `page.close_timeout:${closeTimeoutMs}` : `page.close:${result.error?.message ?? result.error}`);
      }
      if (context) {
        const result = await this.#awaitClose(() => context.close(), closeTimeoutMs);
        if (!result.ok) failed.push(result.timeout ? `context.close_timeout:${closeTimeoutMs}` : `context.close:${result.error?.message ?? result.error}`);
      }
    } finally {
      if (counted) this.#activePages = Math.max(0, this.#activePages - 1);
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

  static async acquireSession(options = {}, logger = console) {
    const Hades = Resolve_Hades(Morpheus_Context, logger);
    const pool = !options?.legacy ? await this.#getBrowserPool(Hades, options) : null;
    if (pool && typeof pool.acquireSession === "function") {
      return await pool.acquireSession(options);
    }
    const signal = options?.signal || null;
    const releaseLease = await this.#acquireBrowserLease(Hades, signal);
    let context = null;
    let page = null;
    let pageCounted = false;
    try {
      const browser = await this.#getBrowser(Hades, { signal, initTimeoutMs: options?.initTimeoutMs });
      if (!browser) throw new Error("浏览器实例尚未就绪");
      const pageProxy = Normalize_Page_Proxy(options?.proxy);
      if (typeof browser.createBrowserContext === "function") {
        context = await browser.createBrowserContext(pageProxy ? { proxyServer: pageProxy.server } : undefined);
        page = await context.newPage();
        if (pageProxy?.credentials && typeof page.authenticate === "function") {
          await page.authenticate(pageProxy.credentials).catch(() => {});
        }
      } else {
        if (pageProxy) {
          const proxyErr = new Error("当前浏览器上下文不支持按任务指定代理");
          proxyErr.code = "E_Morpheus_Proxy_Unsupported";
          throw proxyErr;
        }
        page = await browser.newPage();
      }
      this.#activePages += 1;
      pageCounted = true;
    } catch (err) {
      if (page || context) {
        await this.#closePageSafe(page, context, { counted: pageCounted, closeTimeoutMs: 5000 });
      }
      releaseLease();
      throw err;
    }
    let released = false;
    const lane = String(options?.lane || "legacy");
    const meta = {
      lane,
      browserId: this.#instanceId || "legacy",
      contextId: "legacy",
      proxyKey: String(options?.proxyKey || "direct"),
      recycled: false,
      stealthApplied: false,
      userAgent: ""
    };
    return {
      page,
      context,
      ...meta,
      meta,
      release: async (outcome = {}) => {
        if (released) return;
        released = true;
        try {
          await this.#closePageSafe(page, context, { counted: pageCounted, closeTimeoutMs: outcome?.closeTimeoutMs ?? 5000 });
        } finally {
          releaseLease();
        }
      }
    };
  }

  static async withPage(task, logger = console, options = {}) {
    const Hades = Resolve_Hades(Morpheus_Context, logger);
    const deadlineAt = Number(options?.deadlineAt) > 0 ? Number(options.deadlineAt) : Number(options?.deadlineMs) > 0 ? Date.now() + Number(options.deadlineMs) : 0;
    const deadlineController = deadlineAt > 0 ? new AbortController() : null;
    let deadlineTimer = null;
    if (deadlineController) {
      const remaining = Math.max(0, deadlineAt - Date.now());
      if (remaining <= 0) {
        const err = new Error("浏览器任务超过总时限");
        err.name = "AbortError";
        err.code = "E_Deadline_Exceeded";
        deadlineController.abort(err);
      } else {
        deadlineTimer = setTimeout(() => {
          const err = new Error("浏览器任务超过总时限");
          err.name = "AbortError";
          err.code = "E_Deadline_Exceeded";
          deadlineController.abort(err);
        }, remaining);
        deadlineTimer.unref?.();
      }
    }
    const externalSignal = options?.signal || null;
    const signal = deadlineController ? (externalSignal && typeof AbortSignal.any === "function" ? AbortSignal.any([externalSignal, deadlineController.signal]) : deadlineController.signal) : externalSignal;
    const clearDeadline = () => {
      if (deadlineTimer) clearTimeout(deadlineTimer);
    };
    const executePage = async (effSignal = signal) => {
      const pool = !options?.legacy ? await this.#getBrowserPool(Hades, options) : null;
      if (pool && typeof pool.withPage === "function") {
        return await pool.withPage(task, Hades, { ...options, signal: effSignal, deadlineAt });
      }
      const releaseLease = await this.#acquireBrowserLease(Hades, effSignal);
      let context = null;
      let page = null;
      let pageCounted = false;
      try {
        const browser = await this.#getBrowser(Hades, { signal: effSignal, initTimeoutMs: options?.initTimeoutMs });
        if (!browser) throw new Error("浏览器实例尚未就绪");
        const pageProxy = Normalize_Page_Proxy(options?.proxy);
        if (typeof browser.createBrowserContext === "function") {
          context = await browser.createBrowserContext(pageProxy ? { proxyServer: pageProxy.server } : undefined);
          page = await context.newPage();
          if (pageProxy?.credentials && typeof page.authenticate === "function") {
            await page.authenticate(pageProxy.credentials).catch(() => {});
          }
        } else {
          if (pageProxy) {
            const proxyErr = new Error("当前浏览器上下文不支持按任务指定代理");
            proxyErr.code = "E_Morpheus_Proxy_Unsupported";
            throw proxyErr;
          }
          page = await browser.newPage();
        }
        this.#activePages += 1;
        pageCounted = true;
        return await this.#awaitStep(Promise.resolve().then(() => task(page, effSignal)), deadlineAt, effSignal);
      } finally {
        if (page || context) {
          const closeTimeoutMs = deadlineAt > 0 ? Math.max(50, Math.min(5000, deadlineAt - Date.now())) : 5000;
          await this.#closePageSafe(page, context, { counted: pageCounted, closeTimeoutMs });
        }
        releaseLease();
      }
    };
    if (!options?.isProbe && typeof Get_Scheduler() !== "undefined" && Get_Scheduler()?.Run) {
      return Get_Scheduler().Run(
        {
          channel: options?.channel || "browser_fetch",
          priority: options?.priority ?? "P2",
          kind: options?.kind || "morpheus_page",
          signal
        },
        (taskCtx) => executePage(taskCtx?.signal || signal)
      ).finally(clearDeadline);
    }
    return executePage(signal).finally(clearDeadline);
  }

  static async shot(businessName, options = {}) {
    const Hades = Resolve_Hades(Morpheus_Context, options.logger);
    if (typeof businessName !== "string" || !businessName.trim()) {
      throw new Error("渲染图片得给个业务名，前端按它分目录，例如 Status");
    }
    const Unknown_Option_Keys = Object.keys(options).filter((key) => !Allowed_Render_Option_Keys.has(key) && !key.startsWith("__"));
    if (Unknown_Option_Keys.length > 0) {
      throw new Error(`渲染参数里有不认识的：${Unknown_Option_Keys.join("、")}；能用的有 ${Array.from(Allowed_Render_Option_Keys).join("、")}`);
    }
    const signal = options?.signal || null;
    const trace = options.__trace ?? this.#createTrace(businessName);
    trace.enabled = Boolean(options.__trace) || this.#resolveBackend(options) === "shotium";
    if (signal?.aborted) {
      const err = new Error(`渲染开始前收到取消：${String(signal.reason || "Abort")}`);
      err.code = "ABORT_ERR";
      err.name = "AbortError";
      this.#failTrace(trace, err, Hades, "aborted");
      throw err;
    }
    if (this.#rendererConfig().pipeline !== "v1" && !options.__v2Core && !options.__schedLocked && !options.__renderLocked) {
      return await this.#runFlightV2(businessName, options, trace);
    }
    this.#lastShotAt = Date.now();
    try {
      await this.#ensureDir(Hades);
    } catch (err) {
      this.#failTrace(trace, err, Hades);
      throw err;
    }

    const renderLock = Get_MBT()?.RenderMutex;
    if (!options.__renderLocked) {
      if (!options.__schedLocked && typeof Get_Scheduler() !== "undefined" && Get_Scheduler()?.Run) {
        const schedulerStartedPerf = performance.now();
        try {
          return await Get_Scheduler().Run(
            {
              channel: "browser_render",
              priority: options?.__priority ?? "P2",
              kind: options?.__kind || `render:${businessName}`,
              signal
            },
            (taskCtx) => {
              trace.schedulerWaitMs = this.#roundMs(performance.now() - schedulerStartedPerf);
              trace.schedulerAcquiredAt = Date.now();
              return this.shot(businessName, { ...options, __schedLocked: true, __trace: trace, signal: taskCtx?.signal || signal });
            }
          );
        } catch (err) {
          this.#failTrace(trace, err, Hades);
          throw err;
        }
      }
      if (!options.__v2Core && renderLock?.run) {
        const lockStartedPerf = performance.now();
        let img;
        try {
          img = await renderLock.run(() => {
            trace.lockWaitMs = this.#roundMs(performance.now() - lockStartedPerf);
            trace.lockAcquiredAt = Date.now();
            return this.shot(businessName, { ...options, __renderLocked: true, __trace: trace });
          }, {
            id: `Morpheus_lock:${businessName}`,
            ttl: 120000,
            wait: 120000,
            signal
          });
        } catch (err) {
          this.#failTrace(trace, err, Hades);
          throw err;
        }
        if (this.#recyclePending && !this.#closing && this.#activeBrowserLeases === 0 && this.#activePages === 0) {
          const reason = this.#pendingCloseReason || "threshold";
          this.#recyclePending = false;
          this.#pendingCloseReason = null;
          await this.closeBrowser(reason, { logger: Hades }).catch(() => {});
        }
        return img;
      }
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

    const prepareStartedPerf = performance.now();
    let ResPool_Res_Path;
    let headerImg;
    try {
      ResPool_Res_Path = await Nomos.getCRPRootPath(Hades);
      headerImg = await this.pickHeader();
    } catch (err) {
      this.#failTrace(trace, err, Hades);
      throw err;
    }
    const DataMaps = {
      Version,
      RenderMatrix: Get_MBT().RenderMatrix(),
      Cow_Res_Path: toFileUrl(`${Get_MBT().Paths.OpsPath}/resources/`),
      ResPool_Res_Path,
      sysTimestamp: this.#nowStr(),
      headerImg,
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
      this.#failTrace(trace, err, Hades);
      return null;
    }

    const RenderFileName = this.#generateFileId(businessName);
    const htmlPath = path.join(targetDir, `${RenderFileName}.html`);
    let renderHtml = "";
    let cspNonce = "";
    let Need_Disk = true;
    try {
      let tplSource = "";
      let tplMtimeMs = 0;
      if (htmlContent) {
        tplSource = htmlContent;
      } else if (tplFile) {
        tplSource = (await Ananke.readFile(tplFile, "utf-8")) || "";
        if (!tplSource) {
          const readErr = new Error("没读到模板文件");
          readErr.code = "E_Template_Read_Failed";
          readErr.templateFile = tplFile;
          throw readErr;
        }
        try {
          tplMtimeMs = Number((await fsPromises.stat(tplFile))?.mtimeMs) || 0;
        } catch {}
      } else if (tplName) {
        const tplResolved = await Resolve_Template_Path(tplName, Template_Ctx());
        if (!tplResolved.success) throw tplResolved.error;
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
      cspNonce = crypto.randomBytes(16).toString("hex");
      if (typeof template?.compile === "function") {
        const tplKey = tplFile ? `file:${tplFile}:${tplMtimeMs}` : tplName ? `tpl:${tplName}` : "html";
        const tplSha1 = this.#hashText(tplSource);
        const compileKey = `${tplKey}|${tplSha1}|${this.#nonceSentinel}`;
        let compiled = this.#compileCacheGet(compileKey);
        if (!compiled) {
          const preparedTplSource = this.#tagStaticScriptsNonce(tplSource, this.#nonceSentinel);
          compiled = template.compile(preparedTplSource);
          this.#compileCacheSet(compileKey, compiled);
        }
        renderHtml = String(compiled(DataMaps)).replaceAll(this.#nonceSentinel, cspNonce);
      } else {
        const preparedTplSource = this.#tagStaticScriptsNonce(tplSource, cspNonce);
        renderHtml = template.render(preparedTplSource, DataMaps);
      }
      Need_Disk = this.#resolveBackend(options) === "shotium" || !isDisklessHtml(renderHtml);
      if (Need_Disk) {
        const wrote = await Ananke.writeText(htmlPath, renderHtml);
        if (wrote === false) {
          const writeErr = new Error("渲染文件写入失败");
          writeErr.code = "E_Render_Write_Failed";
          writeErr.renderPath = htmlPath;
          throw writeErr;
        }
      }
    } catch (err) {
      const brief = err?.code === "E_Template_Not_Found" ? "模板未找到" : String(err?.message ?? err).split(/[：:\n]/)[0].slice(0, 80) || "未知错误";
      Hades.W(`渲染器 HTML 生成失败: ${brief}`);
      this.#failTrace(trace, err, Hades);
      return null;
    }

    trace.prepareMs = this.#roundMs(performance.now() - prepareStartedPerf);
    const renderCfg = this.#rendererConfig();
    let fallbackStartedPerf = null;
    try {
      if (this.#resolveBackend(options) === "shotium") {
        const remainingBeforeEngine = options.__deadlineAt ? options.__deadlineAt - Date.now() : Infinity;
        if (remainingBeforeEngine >= renderCfg.minBudgetMs && this.#tryEnterShotium()) {
          const shotiumBuffer = await this.#shotiumShot(businessName, htmlPath, {
            trace,
            imgType,
            Transparent_Background,
            pageBoundingRect,
            width,
            Hades,
            signal,
            navOpts: options.navOpts,
            deadlineAt: options.__engineDeadlineAt ?? options.__deadlineAt ?? null
          });
          if (shotiumBuffer) return shotiumBuffer;
        } else {
          trace.overflow = true;
          trace.overflowReason = remainingBeforeEngine < renderCfg.minBudgetMs ? "budget" : "gate";
        }
        if (!renderCfg.fallback || signal?.aborted) {
          return null;
        }
        const remainingBeforeFallback = options.__deadlineAt ? options.__deadlineAt - Date.now() : Infinity;
        if (remainingBeforeFallback < renderCfg.overflowMinBudgetMs) {
          trace.deadlineStage = trace.deadlineStage || "overflow_budget";
          return null;
        }
        trace.overflow = true;
      }

      fallbackStartedPerf = trace.enabled && trace.completedAt ? performance.now() : null;
      const deadlineAt = Number(options.__deadlineAt) > 0 ? Number(options.__deadlineAt) : 0;
      const capturePage = async (page, effSignal) => {
        let signalCleanup = null;
        let docId = null;
        try {
          const attempt = (async () => {
            let signalPromise = null;
            if (MorpheusSignal) {
              const signalName = typeof MorpheusSignal === "string" ? MorpheusSignal : "CowCoo:Morpheus-Ready";
              let signalResolve;
              signalPromise = new Promise((resolve) => {
                signalResolve = resolve;
              });
              const Console_SignalListener = (msg) => {
                const text = msg.text();
                if (text && text.includes(signalName)) {
                  signalCleanup?.();
                  signalCleanup = null;
                  signalResolve(true);
                }
              };
              page.on("console", Console_SignalListener);
              signalCleanup = () => page.off("console", Console_SignalListener);
            }

            if (width) {
              await page.setViewport({ width: width, height: 1000, deviceScaleFactor: 1 });
            }

            const requestedNavOpts = navOpts && typeof navOpts === "object" ? navOpts : { waitUntil: "load", timeout: 30000 };
            const requestedTimeout = Number(requestedNavOpts.timeout) > 0 ? Number(requestedNavOpts.timeout) : 30000;
            const remainingBudget = deadlineAt > 0 ? Math.max(1, deadlineAt - Date.now()) : requestedTimeout;
            const navigationOptions = {
              waitUntil: "load",
              ...requestedNavOpts,
              timeout: Math.max(1, Math.min(requestedTimeout, remainingBudget))
            };
            const assetBaseUrl = await this.#ensureAssetServer();
            const puppetHtml = this.#injectCspAndRewriteAssets(renderHtml, cspNonce, assetBaseUrl, this.#assetSecret);
            if (assetBaseUrl) {
              docId = crypto.randomBytes(12).toString("hex");
              this.#pruneAssetDocs();
              this.#assetDocs.set(docId, { html: puppetHtml, expiresAt: Date.now() + Asset_Doc_TTL_Ms });
              const docUrl = `${assetBaseUrl}/mbt/${this.#assetSecret}/doc/${docId}.html`;
              await page.goto(docUrl, navigationOptions);
            } else if (Need_Disk) {
              await page.goto(toFileUrl(htmlPath), navigationOptions);
            } else {
              await page.setContent(puppetHtml, navigationOptions);
            }

            if (typeof page.evaluate === "function") {
              await page
                .evaluate(() => {
                  try {
                    if (document.body) document.body.classList.add("mbt-cpu-render");
                    if (document.head && !document.getElementById("__mbt_disable_anim")) {
                      const style = document.createElement("style");
                      style.id = "__mbt_disable_anim";
                      style.textContent =
                        "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;scroll-behavior:auto!important;}body.mbt-cpu-render,body.mbt-cpu-render *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}";
                      document.head.appendChild(style);
                    }
                  } catch {}
                })
                .catch(() => {});
            }

            if (MorpheusSignal && signalPromise) {
              const waitMs = Math.max(1, Math.min(60000, deadlineAt > 0 ? deadlineAt - Date.now() : 60000));
              await new Promise((resolve) => {
                let waitTimer = null;
                const done = () => {
                  if (waitTimer) clearTimeout(waitTimer);
                  signalCleanup?.();
                  signalCleanup = null;
                  resolve(true);
                };
                signalPromise.then(done);
                waitTimer = setTimeout(done, waitMs);
              });
            } else {
              const waitBudget = deadlineAt > 0 ? Math.max(1, Math.min(3000, deadlineAt - Date.now())) : 3000;
              await Promise.allSettled([
                page
                  .waitForFunction(
                    () => {
                      const images = Array.from(document.images);
                      if (images.length === 0) return true;
                      return images.every((img) => img.complete && img.naturalHeight > 0);
                    },
                    { timeout: waitBudget }
                  )
                  .catch(() => false),
                (() => {
                  let fontTimer = null;
                  return Promise.race([
                    page.evaluate(() => document.fonts.ready),
                    new Promise((_, reject) => {
                      fontTimer = setTimeout(() => reject(new Error("font wait timeout")), waitBudget);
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

            const qualityOptions = {
              ...(imgType === "webp" ? { quality: 90 } : {}),
              ...(imgType === "jpeg" ? { quality: 80 } : {})
            };
            const screenshotConfig = {
              type: imgType,
              encoding: "binary",
              fullPage: !pageBoundingRect,
              omitBackground: Transparent_Background,
              optimizeForSpeed: true,
              ...qualityOptions
            };
            if (pageBoundingRect && !pageBoundingRect.selector) screenshotConfig.clip = pageBoundingRect;

            let imgBuffer;
            let selectorMissing = false;
            if (pageBoundingRect && pageBoundingRect.selector) {
              const element = await page.$(pageBoundingRect.selector);
              const box = element ? await element.boundingBox() : null;
              if (box && Number.isFinite(box.x) && Number.isFinite(box.y) && Number.isFinite(box.width) && Number.isFinite(box.height) && box.width > 0 && box.height > 0) {
                imgBuffer = await page.screenshot({
                  type: imgType,
                  encoding: "binary",
                  omitBackground: Transparent_Background,
                  optimizeForSpeed: true,
                  ...qualityOptions,
                  clip: {
                    x: Math.max(0, box.x - padding),
                    y: Math.max(0, box.y - padding),
                    width: box.width + padding * 2,
                    height: box.height + padding * 2
                  }
                });
              } else {
                selectorMissing = true;
              }
            }

            if (!imgBuffer) {
              if (selectorMissing) throw new Error(`渲染区域不存在: ${pageBoundingRect.selector}`);
              imgBuffer = await page.screenshot(screenshotConfig);
            }
            return imgBuffer;
          })();
          return await this.#awaitStep(attempt, deadlineAt, effSignal);
        } finally {
          if (docId) this.#assetDocs.delete(docId);
          signalCleanup?.();
        }
      };

      const finishPuppeteerShot = (imgBuffer) => {
        if (trace.enabled) {
          const isFallback = fallbackStartedPerf !== null;
          trace.fallback = isFallback || trace.fallback;
          if (isFallback) trace.fallbackMs = this.#roundMs(performance.now() - fallbackStartedPerf);
          trace.status = isFallback ? "fallback" : "success";
          trace.bufferBytes = imgBuffer?.length ?? 0;
          trace.error = null;
          trace.after = this.#sampleTrace(null);
          trace.completedAt = Date.now();
          trace.captureMs = this.#roundMs(performance.now() - trace.startedPerf);
          this.#finishTrace(trace, true, Hades);
          if (imgBuffer) this.#shotiumTraceImages.set(imgBuffer, trace);
          if (isFallback) Hades.D(`${this.#traceLabel(trace, Hades)} 渲染回退: [${trace.businessName}] (结果 成功, 回退 ${this.#formatMs(trace.fallbackMs)}, 全流程 ${this.#formatMs(trace.captureMs)})`);
        }
        return imgBuffer;
      };

      const pool = !options?.legacy ? await this.#getBrowserPool(Hades, { lane: "render-puppeteer" }) : null;
      if (pool && typeof pool.withPage === "function") {
        const imgBuffer = await pool.withPage(
          (page, effSignal) => capturePage(page, effSignal),
          Hades,
          { lane: "render-puppeteer", disableGpu: true, injectDisableAnimation: true, deadlineAt, signal }
        );
        return finishPuppeteerShot(imgBuffer);
      }

      const releaseLease = await this.#acquireBrowserLease(Hades, signal);
      let context = null;
      let page = null;
      let pageCounted = false;
      try {
        const browser = await this.#awaitStep(this.#getBrowser(Hades, { signal }), deadlineAt, signal);
        if (!browser) throw new Error("浏览器实例尚未就绪");
        if (typeof browser.createBrowserContext === "function") {
          context = await this.#awaitStep(browser.createBrowserContext(), deadlineAt, signal);
          page = await this.#awaitStep(context.newPage(), deadlineAt, signal);
        } else {
          page = await this.#awaitStep(browser.newPage(), deadlineAt, signal);
        }
        this.#activePages += 1;
        pageCounted = true;
        const imgBuffer = await capturePage(page, signal);
        this.#shotCount += 1;
        if (this.#shotCount >= this.#threshold()) {
          this.#shotCount = 0;
          this.#recyclePending = true;
          this.#pendingCloseReason = "threshold";
        }
        return finishPuppeteerShot(imgBuffer);
      } finally {
        if (page || context) {
          const closeTimeoutMs = deadlineAt > 0 ? Math.max(50, Math.min(5000, deadlineAt - Date.now())) : 5000;
          await this.#closePageSafe(page, context, { counted: pageCounted, closeTimeoutMs });
        }
        releaseLease();
      }
    } catch (err) {
      Hades.E(`渲染器截图失败 [${businessName}]:`, err);
      if (trace.enabled) {
        const isFallback = fallbackStartedPerf !== null;
        trace.status = "failure";
        trace.fallback = isFallback || trace.fallback;
        if (isFallback) trace.fallbackMs = this.#roundMs(performance.now() - fallbackStartedPerf);
        trace.bufferBytes = 0;
        trace.error = {
          name: String(err?.name ?? "Error"),
          code: err?.code ?? null,
          message: String(err?.message ?? err).replace(/\s+/g, " ").slice(0, 240)
        };
        trace.after = this.#sampleTrace(null);
        trace.completedAt = Date.now();
        trace.captureMs = this.#roundMs(performance.now() - trace.startedPerf);
        this.#finishTrace(trace, true, Hades);
      }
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
    const Hades = Resolve_Hades(Morpheus_Context, logger);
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
      return path.join(Get_MBT().Paths.OpsPath, "resources", "picture");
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
    const targetPath = subDir ? path.join(Get_MBT().Paths.OpsPath, "resources", "picture", subDir, filename) : path.join(Get_MBT().Paths.OpsPath, "resources", "picture", filename);
    return toFileUrl(targetPath);
  }

  static async #scanDir(cacheObj, subDirName, imgBase = null) {
    const now = Date.now();
    if (now - cacheObj.lastScan < cacheObj.ttl && cacheObj.files.length > 0) return cacheObj.files;
    const base = imgBase || path.join(Get_MBT().Paths.OpsPath, "resources", "picture");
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
      await this.#browserPool?.sweepIdle?.().catch(() => {});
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
      let poolReceipt = null;
      if (this.#browserPool) {
        if (options?.lane && typeof this.#browserPool.closeLane === "function") {
          poolReceipt = await this.#browserPool.closeLane(options.lane, reason, { timeoutMs }).catch(() => null);
        } else {
          const pool = this.#browserPool;
          this.#browserPool = null;
          poolReceipt = await pool.dispose?.({ timeoutMs }).catch(() => null);
        }
      }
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
        await this.#closeAssetServer().catch(() => {});
        this.#closeFailed = Boolean(poolReceipt && poolReceipt.stopped === false);
        this.#recyclePending = false;
        this.#pendingCloseReason = null;
        this.#clearStoredEndpoint();
        return Build_Settlement_Receipt({
          resource: "morpheus",
          instanceId,
          generation: gen,
          stopped: !this.#closeFailed,
          exited: "notApplicable",
          closed: !this.#closeFailed,
          descendantsDone: "notApplicable",
          registryCleared: true,
          failed: poolReceipt?.failed || []
        });
      }
      if (!isOwned) {
        const failed = [];
        const disconnectResult = await this.#awaitClose(() => target.disconnect?.(), timeoutMs);
        if (disconnectResult.ok) {
          if (this.#browserInstance === target) {
            this.#browserInstance = null;
            this.#browserOwned = false;
            this.#instanceId = null;
          }
          this.#clearStoredEndpoint();
          this.#closeFailed = false;
          this.#recyclePending = false;
          this.#pendingCloseReason = null;
        } else {
          this.#closeFailed = true;
          failed.push(disconnectResult.timeout ? `disconnect_timeout:${timeoutMs}` : `disconnect:${disconnectResult.error?.message ?? disconnectResult.error}`);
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
      const closeResult = await this.#awaitClose(() => target.close(), timeoutMs);
      if (closeResult.ok) {
        closed = true;
        exited = true;
        if (this.#browserInstance === target) {
          this.#browserInstance = null;
          this.#browserOwned = false;
          this.#instanceId = null;
        }
        this.#clearStoredEndpoint();
      } else {
        failed.push(closeResult.timeout ? `browser.close_timeout:${timeoutMs}` : `browser.close:${closeResult.error?.message ?? closeResult.error}`);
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
            this.#clearStoredEndpoint();
            failed.length = 0;
          }
        }
      }
      this.#closeFailed = failed.length > 0;
      if (!this.#closeFailed) {
        this.#recyclePending = false;
        this.#pendingCloseReason = null;
      }
      await this.#closeAssetServer().catch(() => {});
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

  static #isPathInsideRoot(candidatePath, rootPath) {
    const rel = path.relative(rootPath, candidatePath);
    return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
  }

  static #allowedAssetRoots() {
    const p = Get_MBT()?.Paths ?? {};
    const yzRoot = p.YzPath ? path.resolve(String(p.YzPath)) : "";
    const candidates = [
      p.OpsPath ? path.join(String(p.OpsPath), "resources") : "",
      this.RenderDir,
      p.TempNiuPath,
      yzRoot ? path.join(yzRoot, "resources") : "",
      yzRoot ? path.join(yzRoot, "plugins", "miao-plugin", "resources") : "",
      yzRoot ? path.join(yzRoot, "temp", "CowCoo") : "",
      p.MountRepoPath,
      p.MountRepoPath2,
      p.MountRepoPath3,
      p.MountRepoPath4,
      p.MountRepoPath5,
      p.MountRepoPath6
    ];
    const roots = [];
    for (const dir of candidates) {
      if (!dir) continue;
      const resolved = path.resolve(String(dir));
      let real = resolved;
      try {
        real = fs.realpathSync(resolved);
      } catch {}
      if (!roots.includes(real)) roots.push(real);
    }
    return roots;
  }

  static #resolveAllowedAssetPath(rawFileUrl) {
    let parsedPath = "";
    try {
      const parsed = new URL(rawFileUrl);
      parsedPath = typeof fileURLToPath === "function" ? fileURLToPath(parsed) : decodeURIComponent(parsed.pathname || "").replace(/^\/([A-Za-z]:)/, "$1");
    } catch {
      return null;
    }
    if (!parsedPath) return null;
    const ext = path.extname(parsedPath).toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(Asset_Mime_Map, ext)) return null;
    let realPath = "";
    let stat = null;
    try {
      realPath = fs.realpathSync(parsedPath);
      stat = fs.statSync(realPath);
    } catch {
      return null;
    }
    if (!stat?.isFile()) return null;
    const roots = this.#allowedAssetRoots();
    for (const root of roots) {
      if (this.#isPathInsideRoot(realPath, root)) return realPath;
    }
    return null;
  }

  static #checkAssetSecret(candidate) {
    const raw = String(candidate ?? "");
    if (!raw || raw.length !== this.#assetSecret.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(raw, "utf8"), Buffer.from(this.#assetSecret, "utf8"));
    } catch {
      return false;
    }
  }

  static #pruneAssetDocs() {
    const now = Date.now();
    for (const [key, entry] of this.#assetDocs) {
      if (!entry || entry.expiresAt <= now) this.#assetDocs.delete(key);
    }
  }

  static #tagStaticScriptsNonce(tplSource, nonce) {
    return String(tplSource ?? "").replace(/<script\b(?![^>]*\bnonce\s*=)([^>]*)>/gi, `<script nonce="${nonce}"$1>`);
  }

  static #injectCspAndRewriteAssets(html, cspNonce, baseUrl, secret) {
    const originPolicy = baseUrl ? `${baseUrl} data:` : "file: data:";
    const cspMeta = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' ${originPolicy}; script-src 'nonce-${cspNonce}'; style-src 'self' 'unsafe-inline' ${originPolicy}; img-src 'self' ${originPolicy} file:; font-src 'self' ${originPolicy} file:; object-src 'none'; base-uri 'none'; connect-src 'none';">`;
    let out = String(html ?? "");
    if (/<head\b[^>]*>/i.test(out)) {
      out = out.replace(/<head\b[^>]*>/i, (match) => `${match}\n${cspMeta}`);
    } else {
      out = `${cspMeta}\n${out}`;
    }
    if (!baseUrl) return out;
    return out.replace(/file:\/\/\/[^\s"'<>()]+/gi, (matched) => {
      const realPath = this.#resolveAllowedAssetPath(matched);
      if (!realPath) return matched;
      const encoded = Buffer.from(realPath, "utf8").toString("base64url");
      return `${baseUrl}/mbt/${secret}/asset?p=${encoded}`;
    });
  }

  static async #ensureAssetServer() {
    const httpApi = typeof http !== "undefined" ? http : null;
    if (typeof httpApi?.createServer !== "function") return "";
    if (this.#assetServer && this.#assetPort > 0) return `http://127.0.0.1:${this.#assetPort}`;
    if (this.#assetServerPromise) return await this.#assetServerPromise;
    const globalHolder = typeof global !== "undefined" ? global : globalThis;
    const op = (async () => {
      const stale = globalHolder[Morpheus_Asset_Server_Symbol];
      if (stale && stale !== this.#assetServer) {
        try {
          stale.closeAllConnections?.();
          await new Promise((resolve) => {
            const timer = setTimeout(() => resolve(), 500);
            stale.close(() => {
              clearTimeout(timer);
              resolve();
            });
          });
        } catch {}
        if (globalHolder[Morpheus_Asset_Server_Symbol] === stale) delete globalHolder[Morpheus_Asset_Server_Symbol];
      }
      const server = httpApi.createServer((req, res) => {
        if (req.method !== "GET") {
          res.writeHead(405);
          res.end();
          return;
        }
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        const parts = url.pathname.split("/").filter(Boolean);
        if (parts.length < 3 || parts[0] !== "mbt" || !this.#checkAssetSecret(parts[1])) {
          res.writeHead(403);
          res.end();
          return;
        }
        if (parts[2] === "doc" && parts.length === 4 && parts[3].endsWith(".html")) {
          const id = parts[3].slice(0, -5);
          this.#pruneAssetDocs();
          const entry = this.#assetDocs.get(id);
          if (!entry) {
            res.writeHead(404);
            res.end();
            return;
          }
          const body = Buffer.from(entry.html, "utf8");
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Length": body.length,
            "Cache-Control": "no-store"
          });
          res.end(body);
          return;
        }
        if (parts[2] === "asset" && parts.length === 3) {
          const rawParam = url.searchParams.get("p") ?? "";
          let decoded = "";
          try {
            decoded = Buffer.from(rawParam, "base64url").toString("utf8");
          } catch {
            res.writeHead(400);
            res.end();
            return;
          }
          const ext = path.extname(decoded).toLowerCase();
          if (!decoded || !Object.prototype.hasOwnProperty.call(Asset_Mime_Map, ext)) {
            res.writeHead(403);
            res.end();
            return;
          }
          let realPath = "";
          let stat = null;
          try {
            realPath = fs.realpathSync(decoded);
            stat = fs.statSync(realPath);
          } catch {
            res.writeHead(404);
            res.end();
            return;
          }
          if (!stat?.isFile()) {
            res.writeHead(404);
            res.end();
            return;
          }
          const allowed = this.#allowedAssetRoots().some((root) => this.#isPathInsideRoot(realPath, root));
          if (!allowed) {
            res.writeHead(403);
            res.end();
            return;
          }
          res.writeHead(200, {
            "Content-Type": Asset_Mime_Map[ext],
            "Content-Length": stat.size,
            "Cache-Control": "no-store"
          });
          const stream = fs.createReadStream(realPath);
          stream.on("error", () => {
            try {
              res.destroy();
            } catch {}
          });
          stream.pipe(res);
          return;
        }
        res.writeHead(404);
        res.end();
      });
      server.on("connection", (socket) => {
        this.#assetSockets.add(socket);
        socket.once("close", () => this.#assetSockets.delete(socket));
      });
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
          server.removeListener("error", reject);
          resolve();
        });
      });
      const addr = server.address();
      this.#assetServer = server;
      this.#assetPort = typeof addr === "object" && addr ? addr.port : 0;
      globalHolder[Morpheus_Asset_Server_Symbol] = server;
      return `http://127.0.0.1:${this.#assetPort}`;
    })().finally(() => {
      if (this.#assetServerPromise === op) this.#assetServerPromise = null;
    });
    this.#assetServerPromise = op;
    return await op;
  }

  static async #closeAssetServer(timeoutMs = 1000) {
    const server = this.#assetServer;
    this.#assetServer = null;
    this.#assetPort = 0;
    this.#assetDocs.clear();
    if (!server) return;
    const globalHolder = typeof global !== "undefined" ? global : globalThis;
    if (globalHolder[Morpheus_Asset_Server_Symbol] === server) delete globalHolder[Morpheus_Asset_Server_Symbol];
    try {
      server.closeAllConnections?.();
    } catch {}
    for (const socket of this.#assetSockets) {
      try {
        socket.destroy();
      } catch {}
    }
    this.#assetSockets.clear();
    await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(), timeoutMs);
      timer.unref?.();
      try {
        server.close(() => {
          clearTimeout(timer);
          resolve();
        });
      } catch {
        clearTimeout(timer);
        resolve();
      }
    });
  }
}


export { Morpheus };
export default Morpheus;
