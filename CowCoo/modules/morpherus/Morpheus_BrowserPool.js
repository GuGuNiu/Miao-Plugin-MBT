import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Guard_Browser_Page } from "../infra/Hermes_NetGuard.js";

const Scale_Up_Wait_Ms = 400;
const Memory_High_Water_Docker_MB = 1024;
const Memory_High_Water_Host_MB = 2048;
const Interactive_Idle_TTL_Ms = 180000;
const Utility_Idle_TTL_Ms = 300000;
const Puppeteer_Idle_TTL_Ms = 180000;
const Job_Threshold_Docker = 50;
const Job_Threshold_Host = 200;
const Max_Consecutive_Errors = 3;
const Launch_Timeout_Ms = 30000;
const Close_Timeout_Ms = 5000;
const Warm_Reset_Timeout_Ms = 3000;
const Render_Css_Hooked_Symbol = Symbol("CowCoo.Morpheus.RenderCssHooked");

const Lane_Spec_Map = Object.freeze({
  "render-shotium": Object.freeze({
    kind: "shotium",
    minBrowsers: 0,
    maxBrowsers: 0,
    perBrowserConcurrency: 0,
    idleTTLMs: 0,
    warmPageMin: 0,
    warmPageMax: 0,
    defaultIsolation: "shotium",
    netGuard: false,
    stealth: false
  }),
  "render-puppeteer": Object.freeze({
    kind: "browser",
    minBrowsers: 0,
    maxBrowsers: 2,
    perBrowserConcurrency: 3,
    idleTTLMs: Puppeteer_Idle_TTL_Ms,
    warmPageMin: 2,
    warmPageMax: 3,
    defaultIsolation: "warm-page",
    netGuard: false,
    stealth: false
  }),
  "argus-interactive": Object.freeze({
    kind: "browser",
    minBrowsers: 0,
    maxBrowsers: 2,
    perBrowserConcurrency: 1,
    idleTTLMs: Interactive_Idle_TTL_Ms,
    warmPageMin: 0,
    warmPageMax: 0,
    defaultIsolation: "context",
    netGuard: true,
    stealth: true
  }),
  "argus-utility": Object.freeze({
    kind: "browser",
    minBrowsers: 0,
    maxBrowsers: 1,
    perBrowserConcurrency: 4,
    idleTTLMs: Utility_Idle_TTL_Ms,
    warmPageMin: 2,
    warmPageMax: 4,
    defaultIsolation: "warm-page",
    netGuard: true,
    stealth: false
  })
});

const Disable_Anim_Css =
  "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;scroll-behavior:auto!important;}";
const Cpu_Render_Css =
  "body.mbt-cpu-render,body.mbt-cpu-render *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}";

const Normalize_User_Agent_Text = (raw = "") => {
  const text = String(raw ?? "").trim();
  return text ? text.replace(/HeadlessChrome\//g, "Chrome/") : "";
};

const Derive_User_Agent_Metadata = (ua = "") => {
  const text = String(ua || "");
  const match = /(?:HeadlessChrome|Chrome|Chromium)\/(\d+(?:\.\d+){0,3})/.exec(text);
  if (!match) return undefined;
  const fullVersion = match[1];
  const major = fullVersion.split(".")[0];
  const edge = /Edg\/(\d+(?:\.\d+){0,3})/.exec(text);
  const brands = edge
    ? [{ brand: "Microsoft Edge", version: edge[1].split(".")[0] }, { brand: "Chromium", version: major }, { brand: "Not_A Brand", version: "24" }]
    : [{ brand: "Google Chrome", version: major }, { brand: "Chromium", version: major }, { brand: "Not_A Brand", version: "24" }];
  const fullVersionList = edge
    ? [{ brand: "Microsoft Edge", version: edge[1] }, { brand: "Chromium", version: fullVersion }, { brand: "Not_A Brand", version: "24.0.0.0" }]
    : [{ brand: "Google Chrome", version: fullVersion }, { brand: "Chromium", version: fullVersion }, { brand: "Not_A Brand", version: "24.0.0.0" }];
  const platform = /Windows/i.test(text) ? "Windows" : /Macintosh|Mac OS X/i.test(text) ? "macOS" : /Android/i.test(text) ? "Android" : /Linux/i.test(text) ? "Linux" : "";
  return {
    brands,
    fullVersionList,
    fullVersion,
    platform,
    platformVersion: "",
    architecture: "x86",
    model: "",
    mobile: /Mobile|Android/i.test(text)
  };
};

const Read_User_Agent_Profile = async (page) => {
  try {
    const raw = await page?.evaluate?.(async () => {
      const ua = String(navigator.userAgent || "");
      const data = navigator.userAgentData || null;
      let high = null;
      try {
        high = data && typeof data.getHighEntropyValues === "function"
          ? await data.getHighEntropyValues(["brands", "fullVersionList", "uaFullVersion", "platform", "platformVersion", "architecture", "model", "mobile"])
          : null;
      } catch {}
      const brands = Array.isArray(data?.brands) ? data.brands : Array.isArray(high?.brands) ? high.brands : [];
      const fullVersionList = Array.isArray(high?.fullVersionList) ? high.fullVersionList : [];
      return {
        ua,
        brands: brands.map((item) => ({ brand: String(item?.brand || ""), version: String(item?.version || "") })),
        fullVersionList: fullVersionList.map((item) => ({ brand: String(item?.brand || ""), version: String(item?.version || "") })),
        fullVersion: String(high?.uaFullVersion || ""),
        platform: String(high?.platform || data?.platform || ""),
        platformVersion: String(high?.platformVersion || ""),
        architecture: String(high?.architecture || ""),
        model: String(high?.model || ""),
        mobile: Boolean(high?.mobile)
      };
    });
    if (typeof raw === "string") return { ua: raw, brands: [], fullVersionList: [], fullVersion: "", platform: "", platformVersion: "", architecture: "", model: "", mobile: false };
    return raw && typeof raw === "object" ? raw : null;
  } catch {
    return null;
  }
};

const Build_User_Agent_Metadata = (profile = null, ua = "") => {
  const brands = Array.isArray(profile?.brands) ? profile.brands.filter((item) => item?.brand) : [];
  const fullVersionList = Array.isArray(profile?.fullVersionList) ? profile.fullVersionList.filter((item) => item?.brand) : [];
  if (brands.length === 0) return Derive_User_Agent_Metadata(ua);
  const fullVersion = String(profile?.fullVersion || fullVersionList[0]?.version || "");
  const major = fullVersion ? fullVersion.split(".")[0] : String(brands[0]?.version || "");
  return {
    brands: brands.map((item) => ({ brand: String(item.brand), version: String(item.version || major) })),
    fullVersionList: fullVersionList.length > 0
      ? fullVersionList.map((item) => ({ brand: String(item.brand), version: String(item.version || fullVersion) }))
      : brands.map((item) => ({ brand: String(item.brand), version: fullVersion || String(item.version || major) })),
    fullVersion: fullVersion || undefined,
    platform: String(profile?.platform || ""),
    platformVersion: String(profile?.platformVersion || ""),
    architecture: String(profile?.architecture || "x86"),
    model: String(profile?.model || ""),
    mobile: Boolean(profile?.mobile)
  };
};

export async function Apply_Stealth_Profile(page, profile = {}) {
  if (!page || typeof page !== "object") return { userAgent: "", metadata: null, stealthApplied: false };
  const opts = profile && typeof profile === "object" ? profile : {};
  const preferredUa = Normalize_User_Agent_Text(opts.userAgent || opts.preferredUserAgent || "");
  const browserProfile = typeof page.evaluate === "function" ? await Read_User_Agent_Profile(page) : null;
  const finalUa = preferredUa || Normalize_User_Agent_Text(browserProfile?.ua || "");
  const metadata = opts.metadata || Build_User_Agent_Metadata(browserProfile, finalUa);
  if (finalUa && typeof page.setUserAgent === "function") {
    try {
      if (metadata) await page.setUserAgent(finalUa, metadata);
      else await page.setUserAgent(finalUa);
    } catch {
      try {
        await page.setUserAgent(finalUa);
      } catch {}
    }
  }
  if (typeof page.evaluateOnNewDocument === "function") {
    await page
      .evaluateOnNewDocument((uaValue) => {
        try {
          Object.defineProperty(navigator, "webdriver", { configurable: true, get: () => undefined });
          if (uaValue) {
            Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => uaValue });
          }
        } catch {}
      }, finalUa)
      .catch(() => {});
  }
  return { userAgent: finalUa, metadata: metadata || null, stealthApplied: true };
}

export async function Apply_Render_Css(page, options = {}) {
  const { disableGpu = true } = options;
  if (!page || typeof page !== "object") return false;
  const cssText = disableGpu ? `${Disable_Anim_Css}${Cpu_Render_Css}` : Disable_Anim_Css;
  if (typeof page.evaluateOnNewDocument === "function" && !page[Render_Css_Hooked_Symbol]) {
    page[Render_Css_Hooked_Symbol] = true;
    await page
      .evaluateOnNewDocument((isCpu, styleContent) => {
        const apply = () => {
          try {
            if (isCpu && document.body) document.body.classList.add("mbt-cpu-render");
            if (document.head && !document.getElementById("__mbt_disable_anim")) {
              const style = document.createElement("style");
              style.id = "__mbt_disable_anim";
              style.textContent = styleContent;
              document.head.appendChild(style);
            }
          } catch {}
        };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply, { once: true });
        else apply();
      }, disableGpu, cssText)
      .catch(() => {});
  }
  if (typeof page.evaluate === "function") {
    await page
      .evaluate((isCpu, styleContent) => {
        try {
          if (isCpu && document.body) document.body.classList.add("mbt-cpu-render");
          if (document.head && !document.getElementById("__mbt_disable_anim")) {
            const style = document.createElement("style");
            style.id = "__mbt_disable_anim";
            style.textContent = styleContent;
            document.head.appendChild(style);
          }
        } catch {}
      }, disableGpu, cssText)
      .catch(() => {});
  }
  return true;
}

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

const Proxy_Key_Of = (pageProxy = null) => (pageProxy?.server ? pageProxy.server : "direct");

const Find_Browser_Path = () => {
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
};

const Make_Abort_Error = (message, code = "ABORT_ERR", name = "AbortError") => {
  const err = new Error(message);
  err.name = name;
  err.code = code;
  return err;
};

const Await_Close = (task, timeoutMs = Close_Timeout_Ms) => {
  const limitMs = Math.max(0, Number(timeoutMs) || 0);
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, timeout: true });
    }, limitMs);
    timer.unref?.();
    Promise.resolve()
      .then(task)
      .then(
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ ok: true, timeout: false });
        },
        (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ ok: false, timeout: false, error });
        }
      );
  });
};

const Await_Step = (promise, deadlineAt = 0, signal = null, nowFn = Date.now) => {
  if (signal?.aborted) {
    return Promise.reject(Make_Abort_Error(`浏览器任务收到取消：${String(signal.reason || "Abort")}`));
  }
  const remaining = deadlineAt > 0 ? deadlineAt - nowFn() : Infinity;
  if (deadlineAt > 0 && remaining <= 0) {
    return Promise.reject(Make_Abort_Error("浏览器任务超过总时限", "E_Deadline_Exceeded"));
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
      timer = setTimeout(() => finish(reject, Make_Abort_Error("浏览器任务超过总时限", "E_Deadline_Exceeded")), remaining);
      timer.unref?.();
    }
    if (signal) {
      onAbort = () => {
        const reason = signal.reason;
        finish(reject, reason instanceof Error ? reason : Make_Abort_Error(`浏览器任务收到取消：${String(reason || "Abort")}`));
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
};

const Reset_Warm_Page = async (page) => {
  if (!page || page.isClosed?.()) return false;
  try {
    if (typeof page.evaluate === "function") {
      await page
        .evaluate(() => {
          try {
            if (document.head) document.head.innerHTML = "";
            if (document.body) {
              document.body.innerHTML = "";
              document.body.className = "";
            }
            delete window.__argusProofState;
          } catch {}
        })
        .catch(() => {});
    }
    const currentUrl = typeof page.url === "function" ? String(page.url() || "") : "";
    if (currentUrl && currentUrl !== "about:blank" && typeof page.goto === "function") {
      await Await_Close(() => page.goto("about:blank", { waitUntil: "domcontentloaded", timeout: Warm_Reset_Timeout_Ms }), Warm_Reset_Timeout_Ms);
    }
    return !page.isClosed?.();
  } catch {
    return false;
  }
};

export function MorpheusBrowserPool(ctx = {}) {
  const {
    PuppCow = null,
    MBTProcPool = null,
    Hestia = null,
    Moirai = null,
    getMBT = () => null,
    getDocker = () => null,
    getPool = () => null,
    guardBrowserPage = Guard_Browser_Page,
    findBrowserPath = Find_Browser_Path,
    getMemoryUsage = () => process.memoryUsage(),
    Build_Settlement_Receipt = null,
    scaleUpWaitMs: defaultScaleUpWaitMs = Scale_Up_Wait_Ms,
    now: nowFn = Date.now
  } = ctx;

  const Create_Receipt = (payload = {}) => {
    if (typeof Build_Settlement_Receipt === "function") return Build_Settlement_Receipt(payload);
    return { ok: (payload.failed?.length ?? 0) === 0, ...payload };
  };

  const Config_Of = () => getMBT()?.MBTConfig || {};
  const isDockerEnv = () => Boolean(getDocker()?.isDockerEnv?.());
  const Memory_High_Water_MB = () => {
    const configured = Number(Config_Of().MorpheusMemoryHighWaterMB);
    if (Number.isFinite(configured) && configured > 0) return configured;
    return isDockerEnv() ? Memory_High_Water_Docker_MB : Memory_High_Water_Host_MB;
  };
  const Get_Rss_MB = () => {
    try {
      const rss = Number(getMemoryUsage()?.rss);
      return Number.isFinite(rss) && rss >= 0 ? rss / (1024 * 1024) : 0;
    } catch {
      return 0;
    }
  };
  const Job_Threshold_Of = () => {
    const configured = Number(Config_Of().RRThreshold ?? 0);
    if (configured > 0) return Math.floor(configured);
    return isDockerEnv() ? Job_Threshold_Docker : Job_Threshold_Host;
  };
  const Max_Browsers_Of = (laneName) => {
    const spec = Lane_Spec_Map[laneName];
    if (!spec || spec.kind !== "browser") return 0;
    if (laneName === "argus-interactive") {
      const cap = Number(Config_Of().Cerberus_BrowserFetch_Cap);
      return Math.max(1, Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : spec.maxBrowsers);
    }
    return spec.maxBrowsers;
  };

  const state = {
    disposed: false,
    degraded: false,
    browserSeq: 0,
    contextSeq: 0,
    pageSeq: 0,
    regToken: null,
    exitCleanup: null,
    lanes: {
      "render-puppeteer": { name: "render-puppeteer", spec: Lane_Spec_Map["render-puppeteer"], instances: new Set(), launching: 0, waiters: [], totalJobs: 0, totalErrors: 0 },
      "argus-interactive": { name: "argus-interactive", spec: Lane_Spec_Map["argus-interactive"], instances: new Set(), launching: 0, waiters: [], totalJobs: 0, totalErrors: 0 },
      "argus-utility": { name: "argus-utility", spec: Lane_Spec_Map["argus-utility"], instances: new Set(), launching: 0, waiters: [], totalJobs: 0, totalErrors: 0 }
    }
  };

  const Clear_Idle_Timer = (inst) => {
    if (inst.idleTimer) clearTimeout(inst.idleTimer);
    inst.idleTimer = null;
  };

  const Arm_Idle_Timer = (laneState, inst) => {
    Clear_Idle_Timer(inst);
    if (state.disposed || inst.draining || inst.activeLeases > 0) return;
    const ttl = laneState.spec.idleTTLMs;
    if (!(ttl > 0)) return;
    inst.idleTimer = setTimeout(() => {
      inst.idleTimer = null;
      if (state.disposed || inst.draining || inst.activeLeases > 0) return;
      if (nowFn() - inst.lastUsedAt < ttl) {
        Arm_Idle_Timer(laneState, inst);
        return;
      }
      void Drain_And_Close_Instance(laneState, inst, "idle").catch(() => {});
    }, ttl);
    inst.idleTimer.unref?.();
  };

  const Active_Instance_Count = (laneState) => {
    let count = laneState.launching;
    for (const inst of laneState.instances) {
      if (!inst.draining && inst.browser?.connected !== false) count += 1;
    }
    return count;
  };

  const Can_Scale_Up = (laneState) => {
    if (state.disposed) return false;
    if (Active_Instance_Count(laneState) >= Max_Browsers_Of(laneState.name)) return false;
    if (Get_Rss_MB() >= Memory_High_Water_MB()) return false;
    return true;
  };

  const Launch_Args_For = (laneName, options = {}) => {
    const docker = getDocker();
    const disableDevShm = docker?.needsDisableDevShm ? docker.needsDisableDevShm() : true;
    const disableGpu = options.disableGpu !== false;
    const args = [
      ...(disableGpu ? ["--disable-gpu"] : []),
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
    ];
    docker?.applyBrowserArgs?.(args, { DSProcess: Config_Of().DSProcess === true });
    return args;
  };

  const Close_Browser_Safe = async (browser, timeoutMs = Close_Timeout_Ms) => {
    if (!browser) return [];
    const failed = [];
    const res = await Await_Close(() => browser.close?.(), timeoutMs);
    if (!res.ok) {
      failed.push(res.timeout ? `browser.close_timeout:${timeoutMs}` : `browser.close:${res.error?.message ?? res.error}`);
      let proc = null;
      try {
        proc = browser.process?.();
      } catch {}
      if (proc && proc.pid) {
        const fallbackPool = MBTProcPool?.STATE ? new Map([[proc, { state: MBTProcPool.STATE.ACTIVE, detached: process.platform !== "win32", hasStdio: Boolean(proc.stdout || proc.stderr), pid: proc.pid }]]) : null;
        const killed = MBTProcPool?.kill ? await MBTProcPool.kill(proc, "SIGTERM", fallbackPool).catch(() => false) : false;
        if (killed) failed.length = 0;
      }
    }
    return failed;
  };

  const Close_Instance_Resources = async (inst, timeoutMs = Close_Timeout_Ms) => {
    const failed = [];
    const warmList = inst.warmPages.splice(0, inst.warmPages.length);
    for (const item of warmList) {
      const res = await Await_Close(() => item.page?.close?.(), timeoutMs);
      if (!res.ok) failed.push(res.timeout ? `warm_page.close_timeout:${timeoutMs}` : `warm_page.close:${res.error?.message ?? res.error}`);
    }
    const contexts = Array.from(inst.contexts.values());
    inst.contexts.clear();
    if (inst.sandboxContext) {
      contexts.push(inst.sandboxContext);
      inst.sandboxContext = null;
    }
    for (const entry of contexts) {
      const ctxObj = entry?.context || entry;
      const res = await Await_Close(() => ctxObj?.close?.(), timeoutMs);
      if (!res.ok) failed.push(res.timeout ? `context.close_timeout:${timeoutMs}` : `context.close:${res.error?.message ?? res.error}`);
    }
    const browserFailed = await Close_Browser_Safe(inst.browser, timeoutMs);
    failed.push(...browserFailed);
    if (failed.length > 0) state.degraded = true;
    return failed;
  };

  const Drain_And_Close_Instance = async (laneState, inst, reason = "drain", timeoutMs = Close_Timeout_Ms) => {
    if (inst.closePromise) return inst.closePromise;
    inst.draining = true;
    Clear_Idle_Timer(inst);
    const op = (async () => {
      if (inst.activeLeases > 0) {
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, timeoutMs);
          timer.unref?.();
          inst.drainWaiters.add(() => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
      laneState.instances.delete(inst);
      const failed = await Close_Instance_Resources(inst, timeoutMs);
      if (!state.disposed && laneState.waiters.length > 0 && Can_Scale_Up(laneState)) {
        void Launch_Lane_Instance(laneState).catch(() => {});
      }
      return Create_Receipt({ resource: `morpheus:${laneState.name}`, instanceId: inst.id, stopped: failed.length === 0, closed: failed.length === 0, reason, failed });
    })();
    inst.closePromise = op;
    return op;
  };

  const Notify_Drain_Waiters = (inst) => {
    if (inst.activeLeases > 0) return;
    for (const wake of Array.from(inst.drainWaiters)) {
      inst.drainWaiters.delete(wake);
      wake();
    }
  };

  const Bind_Exit_Cleanup = () => {
    if (!state.exitCleanup) {
      state.exitCleanup = () => {
        for (const laneState of Object.values(state.lanes)) {
          for (const inst of laneState.instances) {
            try {
              const proc = inst.browser?.process?.();
              if (proc && proc.pid) process.kill(proc.pid, "SIGKILL");
            } catch {}
          }
        }
      };
      process.on("exit", state.exitCleanup);
    }
    if (!state.regToken && Hestia) {
      state.regToken = `Morpheus:BrowserPool:${Moirai?.currentGen ?? 0}:${Date.now()}`;
      if (typeof Hestia.registerStrong === "function") {
        Hestia.registerStrong("Morpheus", state.regToken, MorpheusBrowserPoolSource, () => void dispose());
      } else if (typeof Hestia.register === "function") {
        Hestia.register("Morpheus", state.regToken, MorpheusBrowserPoolSource, () => void dispose());
      }
    }
  };

  const Pick_Available_Instance = (laneState, options = {}) => {
    let best = null;
    const preferWarm = (options.isolation || laneState.spec.defaultIsolation) === "warm-page";
    for (const inst of laneState.instances) {
      if (inst.draining || inst.browser?.connected === false) continue;
      if (inst.activeLeases >= laneState.spec.perBrowserConcurrency) continue;
      if (!best) {
        best = inst;
        continue;
      }
      if (preferWarm && inst.warmPages.length > 0 && best.warmPages.length === 0) {
        best = inst;
        continue;
      }
      if (inst.activeLeases < best.activeLeases) best = inst;
    }
    return best;
  };

  const Clear_Waiter = (waiter) => {
    if (waiter.scaleTimer) clearTimeout(waiter.scaleTimer);
    waiter.scaleTimer = null;
    if (waiter.deadlineTimer) clearTimeout(waiter.deadlineTimer);
    waiter.deadlineTimer = null;
    if (waiter.signal && waiter.onAbort) waiter.signal.removeEventListener("abort", waiter.onAbort);
    waiter.onAbort = null;
  };

  const Reject_Waiters = (laneState, err, onlyHead = false) => {
    while (laneState.waiters.length > 0) {
      const waiter = laneState.waiters.shift();
      if (waiter.settled) continue;
      waiter.settled = true;
      Clear_Waiter(waiter);
      waiter.reject(err);
      if (onlyHead) return true;
    }
    return false;
  };

  const Wake_Lane_Waiters = (laneState) => {
    if (state.disposed) return;
    while (laneState.waiters.length > 0) {
      const peek = laneState.waiters[0];
      if (peek.settled) {
        laneState.waiters.shift();
        continue;
      }
      const inst = Pick_Available_Instance(laneState, peek.options);
      if (!inst) break;
      laneState.waiters.shift();
      peek.settled = true;
      Clear_Waiter(peek);
      inst.activeLeases += 1;
      inst.lastUsedAt = nowFn();
      Clear_Idle_Timer(inst);
      peek.resolve(inst);
    }
  };

  const Launch_Lane_Instance = async (laneState, options = {}) => {
    if (state.disposed) return null;
    if (typeof PuppCow?.launch !== "function") {
      throw Object.assign(new Error("浏览器驱动不可用"), { code: "E_Browser_Driver_Missing" });
    }
    laneState.launching += 1;
    let launched = null;
    try {
      const launchOptions = {
        headless: "new",
        detached: process.platform !== "win32",
        args: Launch_Args_For(laneState.name, options)
      };
      const sysBrowser = findBrowserPath?.();
      if (sysBrowser) launchOptions.executablePath = sysBrowser;
      const initTimeoutMs = Number.isFinite(Number(options.initTimeoutMs)) && Number(options.initTimeoutMs) > 0 ? Math.floor(Number(options.initTimeoutMs)) : Launch_Timeout_Ms;
      launched = await Await_Step(PuppCow.launch(launchOptions), nowFn() + initTimeoutMs, null, nowFn);
      if (state.disposed || !launched) {
        await Close_Browser_Safe(launched).catch(() => {});
        return null;
      }
      const id = `${laneState.name}:${++state.browserSeq}`;
      const inst = {
        id,
        lane: laneState.name,
        browser: launched,
        createdAt: nowFn(),
        lastUsedAt: nowFn(),
        completedJobs: 0,
        consecutiveErrors: 0,
        draining: false,
        activeLeases: 0,
        contexts: new Map(),
        sandboxContext: null,
        sandboxContextId: "",
        warmPages: [],
        drainWaiters: new Set(),
        idleTimer: null,
        closePromise: null
      };
      laneState.instances.add(inst);
      Bind_Exit_Cleanup();
      launched.on?.("disconnected", () => {
        inst.draining = true;
        Clear_Idle_Timer(inst);
        if (inst.activeLeases === 0) void Drain_And_Close_Instance(laneState, inst, "disconnected").catch(() => {});
      });
      Wake_Lane_Waiters(laneState);
      if (inst.activeLeases === 0 && !inst.draining) Arm_Idle_Timer(laneState, inst);
      return inst;
    } catch (err) {
      if (launched) await Close_Browser_Safe(launched).catch(() => {});
      if (laneState.instances.size === 0 && laneState.launching <= 1) {
        Reject_Waiters(laneState, err, false);
      } else {
        Reject_Waiters(laneState, err, true);
      }
      throw err;
    } finally {
      laneState.launching = Math.max(0, laneState.launching - 1);
    }
  };

  const Acquire_Lane_Instance = async (laneState, options = {}) => {
    const picked = Pick_Available_Instance(laneState, options);
    if (picked) {
      picked.activeLeases += 1;
      picked.lastUsedAt = nowFn();
      Clear_Idle_Timer(picked);
      return picked;
    }
    if (Active_Instance_Count(laneState) === 0 && Can_Scale_Up(laneState)) {
      void Launch_Lane_Instance(laneState, options).catch(() => {});
    }
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw Make_Abort_Error(`浏览器租约获取前已中止：${String(signal.reason || "Abort")}`);
    }
    const deadlineAt = Number(options?.deadlineAt) > 0 ? Number(options.deadlineAt) : Number(options?.deadlineMs) > 0 ? nowFn() + Number(options.deadlineMs) : 0;
    const scaleUpWaitMs = Number.isFinite(Number(options?.scaleUpWaitMs)) && Number(options.scaleUpWaitMs) >= 0 ? Number(options.scaleUpWaitMs) : defaultScaleUpWaitMs;
    return await new Promise((resolve, reject) => {
      const waiter = { resolve, reject, options, scaleTimer: null, deadlineTimer: null, signal, onAbort: null, settled: false };
      if (scaleUpWaitMs >= 0) {
        waiter.scaleTimer = setTimeout(() => {
          waiter.scaleTimer = null;
          if (waiter.settled || state.disposed) return;
          if (Can_Scale_Up(laneState)) {
            void Launch_Lane_Instance(laneState, options).catch(() => {});
          }
        }, scaleUpWaitMs);
        waiter.scaleTimer.unref?.();
      }
      if (deadlineAt > 0) {
        const remaining = Math.max(1, deadlineAt - nowFn());
        waiter.deadlineTimer = setTimeout(() => {
          if (waiter.settled) return;
          waiter.settled = true;
          const idx = laneState.waiters.indexOf(waiter);
          if (idx >= 0) laneState.waiters.splice(idx, 1);
          Clear_Waiter(waiter);
          reject(Make_Abort_Error("浏览器任务超过总时限", "E_Deadline_Exceeded"));
        }, remaining);
        waiter.deadlineTimer.unref?.();
      }
      if (signal) {
        waiter.onAbort = () => {
          if (waiter.settled) return;
          waiter.settled = true;
          const idx = laneState.waiters.indexOf(waiter);
          if (idx >= 0) laneState.waiters.splice(idx, 1);
          Clear_Waiter(waiter);
          reject(Make_Abort_Error(`等待浏览器租约期间收到取消：${String(signal.reason || "Abort")}`));
        };
        signal.addEventListener("abort", waiter.onAbort, { once: true });
      }
      laneState.waiters.push(waiter);
    });
  };

  const Ensure_Sandbox_Context = async (inst, pageProxy = null) => {
    if (!pageProxy && inst.sandboxContext) {
      return { context: inst.sandboxContext, contextId: inst.sandboxContextId, ownContext: false };
    }
    const browser = inst.browser;
    if (typeof browser.createBrowserContext !== "function") {
      if (pageProxy && pageProxy.server !== "direct://") {
        throw Object.assign(new Error("当前浏览器上下文不支持按任务指定代理"), { code: "E_Morpheus_Proxy_Unsupported" });
      }
      return { context: null, contextId: `${inst.id}:default`, ownContext: false };
    }
    const context = await browser.createBrowserContext(pageProxy ? { proxyServer: pageProxy.server } : undefined);
    const contextId = `${inst.id}:ctx:${++state.contextSeq}`;
    if (!pageProxy) {
      inst.sandboxContext = context;
      inst.sandboxContextId = contextId;
      return { context, contextId, ownContext: false };
    }
    return { context, contextId, ownContext: true };
  };

  const Ensure_Proxy_Context = async (inst, pageProxy, proxyKey) => {
    const browser = inst.browser;
    if (typeof browser.createBrowserContext !== "function") {
      if (pageProxy && pageProxy.server !== "direct://") {
        throw Object.assign(new Error("当前浏览器上下文不支持按任务指定代理"), { code: "E_Morpheus_Proxy_Unsupported" });
      }
      return { context: null, contextId: `${inst.id}:default` };
    }
    let entry = inst.contexts.get(proxyKey);
    if (!entry) {
      const context = await browser.createBrowserContext(pageProxy ? { proxyServer: pageProxy.server } : undefined);
      entry = { context, contextId: `${inst.id}:ctx:${++state.contextSeq}` };
      inst.contexts.set(proxyKey, entry);
    }
    return entry;
  };

  const Pop_Warm_Page = (inst) => {
    while (inst.warmPages.length > 0) {
      const candidate = inst.warmPages.pop();
      if (candidate?.page && !candidate.page.isClosed?.()) return candidate;
    }
    return null;
  };

  const Top_Up_Warm_Pages = async (laneState, inst) => {
    if (state.disposed || inst.draining || inst.browser?.connected === false) return;
    const targetMin = laneState.spec.warmPageMin;
    while (!state.disposed && !inst.draining && inst.warmPages.length < targetMin && inst.warmPages.length + inst.activeLeases < laneState.spec.warmPageMax) {
      try {
        const { context, contextId } = await Ensure_Sandbox_Context(inst, null);
        const page = context ? await context.newPage() : await inst.browser.newPage();
        if (!page || page.isClosed?.()) break;
        inst.warmPages.push({ page, context, contextId, id: `P${++state.pageSeq}`, usedCount: 0 });
      } catch {
        break;
      }
    }
  };

  const acquireSession = async (options = {}) => {
    if (state.disposed) throw Object.assign(new Error("动态浏览器池已关闭"), { code: "E_Pool_Closed" });
    const laneName = String(options.lane || "argus-interactive").trim() || "argus-interactive";
    const laneSpec = Lane_Spec_Map[laneName];
    if (!laneSpec) {
      throw Object.assign(new Error(`未知浏览器泳道: ${laneName}`), { code: "E_Unknown_Lane" });
    }
    if (laneSpec.kind !== "browser") {
      throw Object.assign(new Error(`泳道 ${laneName} 不支持创建 Puppeteer 页面会话`), { code: "E_Lane_Unsupported" });
    }
    const laneState = state.lanes[laneName];
    const pageProxy = Normalize_Page_Proxy(options.proxy);
    const proxyKey = String(options.proxyKey || Proxy_Key_Of(pageProxy));
    const isolation = String(options.isolation || laneSpec.defaultIsolation);
    const inst = await Acquire_Lane_Instance(laneState, options);
    let context = null;
    let contextId = `${inst.id}:default`;
    let ownContext = false;
    let page = null;
    let recycled = false;
    let warmEntry = null;
    let stealthInfo = { userAgent: "", metadata: null, stealthApplied: false };
    try {
      if (inst.browser?.connected === false) {
        throw Object.assign(new Error("浏览器连接已断开"), { code: "E_Browser_Disconnected" });
      }
      if (isolation === "warm-page" && (!pageProxy || pageProxy.server === "direct://")) {
        warmEntry = Pop_Warm_Page(inst);
        if (warmEntry) {
          page = warmEntry.page;
          context = warmEntry.context;
          contextId = warmEntry.contextId;
          recycled = true;
        } else {
          const sandbox = await Ensure_Sandbox_Context(inst, null);
          context = sandbox.context;
          contextId = sandbox.contextId;
          ownContext = sandbox.ownContext;
          page = context ? await context.newPage() : await inst.browser.newPage();
          warmEntry = { page, context, contextId, id: `P${++state.pageSeq}`, usedCount: 0 };
        }
      } else if (isolation === "page-clean") {
        const pooled = await Ensure_Proxy_Context(inst, pageProxy, proxyKey);
        context = pooled.context;
        contextId = pooled.contextId;
        page = context ? await context.newPage() : await inst.browser.newPage();
      } else {
        if (typeof inst.browser.createBrowserContext === "function") {
          context = await inst.browser.createBrowserContext(pageProxy ? { proxyServer: pageProxy.server } : undefined);
          contextId = `${inst.id}:ctx:${++state.contextSeq}`;
          ownContext = true;
          page = await context.newPage();
        } else {
          if (pageProxy && pageProxy.server !== "direct://") {
            throw Object.assign(new Error("当前浏览器上下文不支持按任务指定代理"), { code: "E_Morpheus_Proxy_Unsupported" });
          }
          page = await inst.browser.newPage();
        }
      }
      if (pageProxy?.credentials && typeof page?.authenticate === "function") {
        await page.authenticate(pageProxy.credentials).catch(() => {});
      }
      const shouldGuard = options.netGuard !== undefined ? options.netGuard !== false : laneSpec.netGuard;
      if (shouldGuard && typeof guardBrowserPage === "function") {
        await guardBrowserPage(page, { allowDataUrls: true, blockAssetTypes: options.blockAssets ?? null }).catch(() => false);
      }
      const shouldStealth = options.stealth !== undefined ? options.stealth !== false : laneSpec.stealth;
      if (shouldStealth) {
        stealthInfo = await Apply_Stealth_Profile(page, options.profile);
      }
      if (laneName === "render-puppeteer" && options.injectDisableAnimation !== false) {
        await Apply_Render_Css(page, { disableGpu: options.disableGpu !== false });
      }
      if (isolation === "warm-page" && laneSpec.warmPageMin > 0) {
        void Top_Up_Warm_Pages(laneState, inst).catch(() => {});
      }
    } catch (err) {
      if (page && !warmEntry) await Await_Close(() => page.close?.(), Close_Timeout_Ms).catch(() => {});
      if (ownContext && context) await Await_Close(() => context.close?.(), Close_Timeout_Ms).catch(() => {});
      inst.activeLeases = Math.max(0, inst.activeLeases - 1);
      inst.consecutiveErrors += 1;
      laneState.totalErrors += 1;
      Notify_Drain_Waiters(inst);
      if (inst.consecutiveErrors >= Max_Consecutive_Errors || inst.browser?.connected === false) {
        inst.draining = true;
        if (inst.activeLeases === 0) void Drain_And_Close_Instance(laneState, inst, "unhealthy").catch(() => {});
      } else {
        Arm_Idle_Timer(laneState, inst);
        Wake_Lane_Waiters(laneState);
      }
      throw err;
    }

    let released = false;
    const meta = {
      lane: laneName,
      browserId: inst.id,
      contextId,
      proxyKey,
      recycled,
      stealthApplied: stealthInfo.stealthApplied,
      userAgent: stealthInfo.userAgent
    };

    const release = async (outcome = {}) => {
      if (released) return;
      released = true;
      const { ok = true, error = null, closeTimeoutMs = Close_Timeout_Ms } = outcome || {};
      const failed = Boolean(error) || ok === false;
      inst.lastUsedAt = nowFn();
      inst.completedJobs += 1;
      laneState.totalJobs += 1;
      if (failed) {
        inst.consecutiveErrors += 1;
        laneState.totalErrors += 1;
      } else {
        inst.consecutiveErrors = 0;
      }
      let recycleFailed = false;
      try {
        if (isolation === "warm-page" && warmEntry && !ownContext && !failed && !inst.draining && !state.disposed && inst.browser?.connected !== false && inst.warmPages.length < laneSpec.warmPageMax) {
          const alive = await Reset_Warm_Page(page);
          if (alive) {
            warmEntry.usedCount += 1;
            inst.warmPages.push(warmEntry);
          } else {
            recycleFailed = true;
            await Await_Close(() => page?.close?.(), closeTimeoutMs);
          }
        } else {
          if (page) {
            const pageClose = await Await_Close(() => page.close?.(), closeTimeoutMs);
            if (!pageClose.ok) {
              recycleFailed = true;
              state.degraded = true;
            }
          }
          if (ownContext && context) {
            const ctxClose = await Await_Close(() => context.close?.(), closeTimeoutMs);
            if (!ctxClose.ok) {
              recycleFailed = true;
              state.degraded = true;
            }
          }
        }
      } finally {
        inst.activeLeases = Math.max(0, inst.activeLeases - 1);
        Notify_Drain_Waiters(inst);
        const jobThreshold = Job_Threshold_Of();
        const mustDrain =
          inst.draining ||
          recycleFailed ||
          inst.browser?.connected === false ||
          inst.completedJobs >= jobThreshold ||
          inst.consecutiveErrors >= Max_Consecutive_Errors;
        if (mustDrain) {
          const drainReason = inst.consecutiveErrors >= Max_Consecutive_Errors ? "errors" : inst.completedJobs >= jobThreshold ? "threshold" : "unhealthy";
          inst.draining = true;
          if (inst.activeLeases === 0) void Drain_And_Close_Instance(laneState, inst, drainReason, closeTimeoutMs).catch(() => {});
        } else {
          Arm_Idle_Timer(laneState, inst);
          Wake_Lane_Waiters(laneState);
        }
      }
    };

    return {
      page,
      context,
      ...meta,
      meta,
      release
    };
  };

  const withPage = async (task, logger = console, options = {}) => {
    const deadlineAt = Number(options?.deadlineAt) > 0 ? Number(options.deadlineAt) : Number(options?.deadlineMs) > 0 ? nowFn() + Number(options.deadlineMs) : 0;
    const deadlineController = deadlineAt > 0 ? new AbortController() : null;
    let deadlineTimer = null;
    if (deadlineController) {
      const remaining = Math.max(0, deadlineAt - nowFn());
      if (remaining <= 0) {
        deadlineController.abort(Make_Abort_Error("浏览器任务超过总时限", "E_Deadline_Exceeded"));
      } else {
        deadlineTimer = setTimeout(() => {
          deadlineController.abort(Make_Abort_Error("浏览器任务超过总时限", "E_Deadline_Exceeded"));
        }, remaining);
        deadlineTimer.unref?.();
      }
    }
    const externalSignal = options?.signal || null;
    const effSignal = deadlineController
      ? externalSignal && typeof AbortSignal.any === "function"
        ? AbortSignal.any([externalSignal, deadlineController.signal])
        : deadlineController.signal
      : externalSignal;
    let session = null;
    let taskError = null;
    try {
      session = await acquireSession({ ...options, signal: effSignal, deadlineAt });
      return await Await_Step(Promise.resolve().then(() => task(session.page, effSignal, session.meta)), deadlineAt, effSignal, nowFn);
    } catch (err) {
      taskError = err;
      throw err;
    } finally {
      if (deadlineTimer) clearTimeout(deadlineTimer);
      if (session) {
        const closeTimeoutMs = deadlineAt > 0 ? Math.max(50, Math.min(Close_Timeout_Ms, deadlineAt - nowFn())) : Close_Timeout_Ms;
        await session.release({ ok: !taskError, error: taskError, closeTimeoutMs });
      }
    }
  };

  const sweepIdle = async () => {
    const closed = [];
    const current = nowFn();
    for (const laneState of Object.values(state.lanes)) {
      const ttl = laneState.spec.idleTTLMs;
      if (!(ttl > 0)) continue;
      for (const inst of Array.from(laneState.instances)) {
        if (inst.draining || inst.activeLeases > 0) continue;
        if (current - inst.lastUsedAt >= ttl) {
          closed.push(Drain_And_Close_Instance(laneState, inst, "idle"));
        }
      }
    }
    if (closed.length > 0) await Promise.allSettled(closed);
    return closed.length;
  };

  const closeLane = async (laneName, reason = "manual", options = {}) => {
    const laneState = state.lanes[laneName];
    if (!laneState) return Create_Receipt({ resource: `morpheus:${laneName}`, stopped: true, closed: true, failed: [] });
    const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) ? Math.max(0, Number(options.timeoutMs)) : Close_Timeout_Ms;
    Reject_Waiters(laneState, Object.assign(new Error("浏览器泳道正在关闭"), { code: "E_Pool_Closed" }), false);
    const receipts = await Promise.all(Array.from(laneState.instances).map((inst) => Drain_And_Close_Instance(laneState, inst, reason, timeoutMs)));
    const failed = receipts.flatMap((r) => r?.failed || []);
    return Create_Receipt({ resource: `morpheus:${laneName}`, stopped: failed.length === 0, closed: failed.length === 0, failed });
  };

  const dispose = async (options = {}) => {
    if (state.disposed) return Create_Receipt({ resource: "morpheus_browser_pool", stopped: true, closed: true, failed: [] });
    state.disposed = true;
    const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) ? Math.max(0, Number(options.timeoutMs)) : Close_Timeout_Ms;
    if (state.exitCleanup) {
      process.removeListener("exit", state.exitCleanup);
      state.exitCleanup = null;
    }
    if (state.regToken) {
      Hestia?.unregister?.(state.regToken);
      state.regToken = null;
    }
    const receipts = await Promise.all(Object.keys(state.lanes).map((laneName) => closeLane(laneName, "dispose", { timeoutMs })));
    const failed = receipts.flatMap((r) => r?.failed || []);
    return Create_Receipt({ resource: "morpheus_browser_pool", stopped: failed.length === 0, closed: failed.length === 0, failed });
  };

  const status = () => {
    const lanes = {};
    lanes["render-shotium"] = {
      kind: "shotium",
      pool: typeof getPool()?.status === "function" ? getPool().status() : null
    };
    for (const [laneName, laneState] of Object.entries(state.lanes)) {
      let activeBrowsers = 0;
      let drainingBrowsers = 0;
      let activeLeases = 0;
      let warmPages = 0;
      for (const inst of laneState.instances) {
        if (inst.draining) drainingBrowsers += 1;
        else if (inst.browser?.connected !== false) activeBrowsers += 1;
        activeLeases += inst.activeLeases;
        warmPages += inst.warmPages.length;
      }
      lanes[laneName] = {
        kind: "browser",
        maxBrowsers: Max_Browsers_Of(laneName),
        activeBrowsers,
        drainingBrowsers,
        launching: laneState.launching,
        activeLeases,
        warmPages,
        waiters: laneState.waiters.length,
        totalJobs: laneState.totalJobs,
        totalErrors: laneState.totalErrors
      };
    }
    return {
      disposed: state.disposed,
      degraded: state.degraded,
      memoryRssMB: Math.round(Get_Rss_MB() * 10) / 10,
      memoryHighWaterMB: Memory_High_Water_MB(),
      lanes
    };
  };

  const MorpheusBrowserPoolSource = {
    acquireSession,
    withPage,
    shot: async (options = {}) => {
      const pool = getPool?.();
      if (typeof pool?.shot !== "function") {
        throw Object.assign(new Error("Shotium 子进程池未就绪"), { code: "E_Pool_Unavailable" });
      }
      return await pool.shot(options);
    },
    sweepIdle,
    closeLane,
    status,
    dispose,
    reset: (options = {}) => dispose(options)
  };

  return MorpheusBrowserPoolSource;
}

export default { MorpheusBrowserPool, Apply_Stealth_Profile, Apply_Render_Css };
