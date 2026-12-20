import { Resolve_Hades } from "../infra/Hades.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Eigisu_Brand, Eigisu_Risk_Word, Eigisu_Risk_Word_Cap } from "./Eigisu.js";
import { Detect_Challenge, Has_Challenge_Marker } from "./Detect.js";
import { Classify_Risk } from "./Risk.js";
import { Create_Solver, Day_Key, Day_Key_List } from "./Solve.js";
import { Solve_Proof } from "./Proof.js";
import { Solve_Visual, Solve_Visual_Page, Classify_Page } from "./Visual.js";
import { Create_Router } from "./Router.js";
import { Vault_Paths, Host_Of, Proxy_Key, Normalize_Cookie, Apply_Cookies_To_Jar, Vault_Read, Vault_Write } from "./Vault.js";
import { Solve_Slider as Solve_Slider_Request, Solve_Slider_Page } from "./Slider.js";

const Argus_Runtime_Symbol = Symbol.for("Yz.CowCoo.MBT.Argus.Runtime.v1");
const Clearance_TTL_Ms = 30 * 60 * 1000;
const Cooldown_Base_Ms = 5 * 60 * 1000;
const Cooldown_Max_Ms = 30 * 60 * 1000;
const Route_Mismatch_Cooldown_Ms = 60 * 1000;
const Browser_Nav_Timeout_Ms = 20000;
const Browser_Poll_Max_Ms = 8000;
const Browser_Poll_Step_Ms = 120;
const Default_Clearance_Cookie_Pat = /^(?:cf_clearance|__cf_bm|__cflb|cf_chl_\w+|_cfuvid|__ddg\d*_?|ddos-guard|sucuri_cloudproxy_\w+|incap_ses_\w+|visid_incap_\w+)$/i;
const Strong_Clearance_Cookie_Pat = /^(?:cf_clearance|cf_chl_\w+|__ddg\d*_?|ddos-guard|sucuri_cloudproxy_\w+|incap_ses_\w+|visid_incap_\w+)$/i;
const Clearance_Ua_TTL_Ms = 5 * 60 * 1000;
const Clearance_Ua_Cache = new Map();

const Pick_Clearance_Ua = async (Nomos, Hades, platform = "windows") => {
  const key = String(platform || "").trim().toLowerCase() || "shared";
  const now = Date.now();
  const hit = Clearance_Ua_Cache.get(key);
  if (hit?.value && now - hit.at < Clearance_Ua_TTL_Ms) return hit.value;
  if (hit?.pending) return hit.pending;
  const slot = hit || { value: "", at: 0, pending: null };
  slot.pending = (async () => {
    try {
      const ua = await Nomos?.CleanDataPool?.("UA_Pool", Hades, { randomUA: true, platform });
      if (typeof ua === "string" && ua.trim()) {
        slot.value = ua.trim();
        slot.at = Date.now();
      }
      return slot.value;
    } catch {
      return slot.value;
    } finally {
      slot.pending = null;
    }
  })();
  Clearance_Ua_Cache.set(key, slot);
  return slot.pending;
};
const Turnstile_Host = Unseal_Text(["M5RfG8f5Xt3V", "Jq7xcr5qKaYW", "2w4qPAOOvz4_"]);
const Turnstile_Selector = `.cf-turnstile,[class*='turnstile'],[id*='turnstile'],iframe[src*='${Turnstile_Host}']`;
const Clearance_Activity_Pat = /turnstile|challenges\.cloudflare\.com|cdn-cgi\/challenge-platform/i;
const Slider_Vendor_Pat = new RegExp(`${Eigisu_Brand}|yidun|${Eigisu_Risk_Word}-slider|aliyun${Eigisu_Risk_Word_Cap}`, "i");

const Normalize_User_Agent_Text = (raw = "") => {
  const text = String(raw || "").trim();
  if (!text) return "";
  return text.replace(/HeadlessChrome\//, "Chrome/");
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

const Create_Telemetry = () => ({ total: 0, solved: 0, failed: 0, msSum: 0, msCount: 0, daily: new Map() });

const Sleep = (ms) => new Promise((resolve) => {
  const timer = setTimeout(resolve, Math.max(0, Number(ms) || 0));
  timer.unref?.();
});

const Read_Registry = () => {
  let registry = globalThis[Argus_Runtime_Symbol];
  if (!registry || typeof registry !== "object" || !(registry.runtimes instanceof Map)) {
    registry = { runtimes: new Map() };
    globalThis[Argus_Runtime_Symbol] = registry;
  }
  return registry;
};

export function Argus_Current() {
  const registry = globalThis[Argus_Runtime_Symbol];
  if (!registry || typeof registry !== "object" || !(registry.runtimes instanceof Map)) return null;
  for (const runtime of registry.runtimes.values()) {
    if (runtime?.source) return runtime.source;
  }
  return null;
}

const Create_Runtime = (filePath = "") => ({
  filePath,
  hosts: new Map(),
  pending: new Map(),
  loaded: false,
  loading: null,
  jar: null,
  jarHydrated: false,
  sharedUserAgent: "",
  writeChain: Promise.resolve(),
  stats: { solves: 0, failures: 0, adopted: 0, mismatches: 0 },
  telemetry: Create_Telemetry()
});

export function Argus(ctx = {}) {
  const Hades = Resolve_Hades(ctx, ctx.Hades || null);
  const Hermes = ctx.Hermes || null;
  const Morpheus = ctx.Morpheus || null;
  const Nomos = ctx.Nomos || null;
  const nowMs = typeof ctx.now === "function" ? ctx.now : Date.now;
  const paths = Vault_Paths({
    ComResPath: ctx.comResPath || ctx.MiaoPluginMBT?.Paths?.ComResPath || ""
  });
  const runtime = paths.file
    ? (() => {
        const registry = Read_Registry();
        let existing = registry.runtimes.get(paths.file);
        if (!existing) {
          existing = Create_Runtime(paths.file);
          registry.runtimes.set(paths.file, existing);
        }
        return existing;
      })()
    : Create_Runtime("");
  if (!runtime.telemetry || !(runtime.telemetry.daily instanceof Map)) runtime.telemetry = Create_Telemetry();

  const Ensure_Loaded = async () => {
    if (runtime.loaded) return true;
    if (runtime.loading) return await runtime.loading;
    if (!runtime.filePath) {
      runtime.loaded = true;
      return true;
    }
    const loading = (async () => {
      const hosts = await Vault_Read(runtime.filePath, { now: nowMs });
      for (const [host, record] of hosts.entries()) {
        if (!runtime.hosts.has(host)) runtime.hosts.set(host, record);
      }
      runtime.loaded = true;
      if (runtime.jar) {
        for (const record of runtime.hosts.values()) Apply_Cookies_To_Jar(runtime.jar, record.cookies, `https://${record.host}/`);
        runtime.jarHydrated = true;
      }
      return true;
    })();
    runtime.loading = loading;
    try {
      return await loading;
    } catch {
      runtime.loaded = true;
      return false;
    } finally {
      runtime.loading = null;
    }
  };

  const Runtime_Jar = (hermes = null) => {
    if (!runtime.jar && typeof hermes?.createCookieJar === "function") {
      try {
        runtime.jar = hermes.createCookieJar();
      } catch {
        runtime.jar = null;
      }
    }
    if (runtime.jar && !runtime.jarHydrated) {
      runtime.jarHydrated = true;
      for (const record of runtime.hosts.values()) Apply_Cookies_To_Jar(runtime.jar, record.cookies, `https://${record.host}/`);
    }
    return runtime.jar;
  };

  const Persist = async () => {
    if (!runtime.filePath) return true;
    const task = runtime.writeChain.catch(() => false).then(async () => {
      const snapshot = new Map();
      for (const [host, record] of runtime.hosts.entries()) {
        snapshot.set(host, { ...record, cookies: record.cookies.map((item) => ({ ...item })) });
      }
      return await Vault_Write(runtime.filePath, snapshot).catch(() => false);
    });
    runtime.writeChain = task;
    return await task.catch(() => false);
  };

  const Ensure_Host = (host = "") => {
    let record = runtime.hosts.get(host);
    if (!record) {
      record = { host, cookies: [], userAgent: "", proxyKey: "", solvedAt: 0, clearanceExpiresAt: 0, cooldownUntil: 0, failCount: 0, lastKind: "" };
      runtime.hosts.set(host, record);
    }
    return record;
  };

  const Merge_Cookies = (record, incoming = []) => {
    const map = new Map();
    for (const cookie of record.cookies || []) map.set(`${cookie.name}|${cookie.domain}|${cookie.path}`, cookie);
    for (const cookie of incoming) map.set(`${cookie.name}|${cookie.domain}|${cookie.path}`, cookie);
    const now = nowMs();
    record.cookies = Array.from(map.values()).filter((cookie) => cookie.name && !(Number(cookie.expiresAt) > 0 && Number(cookie.expiresAt) <= now));
  };

  const Compute_Clearance_Expiry = (record, now) => {
    const cookies = Array.isArray(record.cookies) ? record.cookies : [];
    if (cookies.length === 0) return 0;
    const cap = now + Clearance_TTL_Ms;
    const clearance = cookies.find((cookie) => /cf_clearance/i.test(String(cookie.name || "")));
    if (clearance) {
      const expiresAt = Number(clearance.expiresAt) || 0;
      return expiresAt > now ? Math.min(expiresAt, cap) : cap;
    }
    const maxExpiry = cookies.reduce((max, cookie) => Math.max(max, Number(cookie.expiresAt) || 0), 0);
    return maxExpiry > now ? Math.min(maxExpiry, cap) : cap;
  };

  const Access_Fides = (hostOrUrl = "", options = {}) => {
    const host = Host_Of(hostOrUrl);
    const jar = Runtime_Jar(options.Hermes || Hermes);
    if (!host) {
      return { host: "", cookieJar: jar, userAgent: runtime.sharedUserAgent || "", proxyKey: "", solvedAt: 0, clearanceExpiresAt: 0, cooldownUntil: 0, failCount: 0, lastKind: "" };
    }
    const record = Ensure_Host(host);
    return {
      host,
      cookieJar: jar,
      get userAgent() { return record.userAgent || runtime.sharedUserAgent; },
      get proxyKey() { return record.proxyKey; },
      get solvedAt() { return record.solvedAt; },
      get clearanceExpiresAt() { return record.clearanceExpiresAt; },
      get cooldownUntil() { return record.cooldownUntil; },
      get failCount() { return record.failCount; },
      get lastKind() { return record.lastKind; }
    };
  };

  const Bind_Request = (hostOrUrl = "", headers = {}) => {
    const host = Host_Of(hostOrUrl);
    const record = host ? runtime.hosts.get(host) : null;
    const result = { ...(headers || {}) };
    const userAgent = record?.userAgent || runtime.sharedUserAgent;
    if (!userAgent) return result;
    for (const key of Object.keys(result)) {
      if (String(key).toLowerCase() === "user-agent") delete result[key];
    }
    result["User-Agent"] = userAgent;
    return result;
  };

  const Cookie_Belongs_To_Host = (cookie = {}, host = "") => {
    const cleanDomain = String(cookie.domain || "").trim().replace(/^\.+/, "").toLowerCase();
    if (!cleanDomain || !host) return false;
    return host === cleanDomain || host.endsWith(`.${cleanDomain}`);
  };

  const Is_Clearance_Cookie = (cookie = {}, options = {}) => {
    const name = String(cookie.name || "").trim();
    if (!name) return false;
    if (Array.isArray(options.cookieWhitelist)) {
      const allowed = new Set(options.cookieWhitelist.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean));
      return allowed.has(name.toLowerCase());
    }
    if (options.allowAllCookies === true) return true;
    return Default_Clearance_Cookie_Pat.test(name);
  };

  const Is_Strong_Clearance_Cookie = (cookie = {}, options = {}) => {
    const name = String(cookie?.name || "").trim();
    if (!name) return false;
    if (Array.isArray(options.cookieWhitelist)) {
      const allowed = new Set(options.cookieWhitelist.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean));
      return allowed.has(name.toLowerCase());
    }
    if (options.allowAllCookies === true) return true;
    return Strong_Clearance_Cookie_Pat.test(name);
  };

  const Read_Page_Cookies = async (page) => {
    try {
      const list = await page?.cookies?.();
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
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

  const Adopt_Page = async (page = null, pageUrl = "", options = {}) => {
    const { cookieJar = null, proxyKey = "", Hermes: Hermes_Opt = null } = options;
    await Ensure_Loaded();
    let userAgent = "";
    try {
      userAgent = String((await page?.evaluate?.(() => navigator.userAgent)) || "").trim();
    } catch {
      userAgent = "";
    }
    if (userAgent.length > 512 || /[<>]/.test(userAgent)) userAgent = "";
    let rawCookies = [];
    try {
      rawCookies = await page?.cookies?.();
    } catch {
      rawCookies = [];
    }
    const list = [];
    for (const item of Array.isArray(rawCookies) ? rawCookies : []) {
      if (!item?.name) continue;
      const normalized = Normalize_Cookie(item, Host_Of(pageUrl));
      if (normalized.name) list.push(normalized);
    }
    const host = Host_Of(pageUrl) || Host_Of(list[0]?.domain || "");
    if (!host) return { host: "", userAgent, importedCount: 0 };
    const record = Ensure_Host(host);
    const matched = list.filter((cookie) => Cookie_Belongs_To_Host(cookie, host) && Is_Clearance_Cookie(cookie, options));
    if (matched.length > 0) Merge_Cookies(record, matched);
    if (userAgent) {
      record.userAgent = userAgent;
      runtime.sharedUserAgent = userAgent;
    }
    if (proxyKey) record.proxyKey = proxyKey;
    if (matched.length > 0) {
      record.solvedAt = nowMs();
      record.clearanceExpiresAt = Compute_Clearance_Expiry(record, nowMs());
      record.failCount = 0;
      record.cooldownUntil = 0;
      record.lastKind = "";
    }
    const targetJar = cookieJar || Runtime_Jar(Hermes_Opt || Hermes);
    const importedCount = Apply_Cookies_To_Jar(targetJar, matched, pageUrl || `https://${host}/`);
    await Persist();
    if (importedCount > 0) runtime.stats.adopted += 1;
    return { host, userAgent: userAgent || record.userAgent, importedCount };
  };

  const Adopt_Cookies = async (hostOrUrl = "", cookies = null, userAgent = "", options = {}) => {
    const { cookieJar = null, proxyKey = "", Hermes: Hermes_Opt = null } = options;
    await Ensure_Loaded();
    const host = Host_Of(hostOrUrl);
    if (!host) return { importedCount: 0, userAgent: "" };
    const list = [];
    if (Array.isArray(cookies)) {
      for (const item of cookies) {
        if (!item?.name) continue;
        const normalized = Normalize_Cookie(item, host);
        if (normalized.name) list.push(normalized);
      }
    } else if (cookies && typeof cookies === "object") {
      for (const [name, value] of Object.entries(cookies)) {
        if (!name) continue;
        list.push({ name, value: String(value ?? ""), domain: host, path: "/", secure: true, expiresAt: 0 });
      }
    }
    const record = Ensure_Host(host);
    const accepted = Array.isArray(options.cookieWhitelist) ? list.filter((cookie) => Is_Clearance_Cookie(cookie, options)) : list;
    if (accepted.length > 0) Merge_Cookies(record, accepted);
    if (userAgent) {
      record.userAgent = String(userAgent).trim();
      runtime.sharedUserAgent = String(userAgent).trim();
    }
    if (proxyKey) record.proxyKey = proxyKey;
    if (accepted.length > 0) {
      record.solvedAt = nowMs();
      record.clearanceExpiresAt = Compute_Clearance_Expiry(record, nowMs());
      record.failCount = 0;
      record.cooldownUntil = 0;
      record.lastKind = "";
    }
    const targetJar = cookieJar || Runtime_Jar(Hermes_Opt || Hermes);
    const importedCount = Apply_Cookies_To_Jar(targetJar, accepted, `https://${host}/`);
    await Persist();
    if (importedCount > 0) runtime.stats.adopted += 1;
    return { importedCount, userAgent: record.userAgent };
  };

  const Resolve_Clearance_Route = async (url = "", hermes = null, signal = null) => {
    if (typeof hermes?.resolveRoute !== "function") return { useProxy: false, proxy: null };
    try {
      const route = await hermes.resolveRoute(url, signal ? { signal } : {});
      const useProxy = Boolean(route?.useProxy && route?.proxy && route.proxy.host && Number(route.proxy.port) > 0);
      return { useProxy, proxy: useProxy ? route.proxy : null };
    } catch {
      return { useProxy: false, proxy: null };
    }
  };

  const Mark_Failure = async (record, reason = "solve_failed") => {
    record.failCount = Math.max(0, Number(record.failCount) || 0) + 1;
    const cooldown = Math.min(Cooldown_Max_Ms, Cooldown_Base_Ms * 2 ** Math.min(4, record.failCount - 1));
    record.cooldownUntil = nowMs() + cooldown;
    record.lastKind = String(reason || "solve_failed");
    runtime.stats.failures += 1;
    await Persist();
  };

  const Ensure_Clearance = async (options = {}) => {
    const {
      url = "",
      Hermes: Hermes_Opt = null,
      Morpheus: Morpheus_Opt = null,
      Hades: Hades_Opt = null,
      signal = null,
      priority = "P3",
      kind = "argus_clearance",
      deadlineMs = 45000,
      reuse = false,
      force = false,
      userAgent = "",
      cookieJar = null,
      cookieWhitelist = null,
      allowAllCookies = false,
      solveSlider = true,
      slider = {},
      visual = null,
      visualPrompt = "",
      policy = null
    } = options;
    const host = Host_Of(url);
    if (!host) return { ok: false, reason: "invalid_url" };
    await Ensure_Loaded();
    const hermes = Hermes_Opt || Hermes;
    const morpheus = Morpheus_Opt || Morpheus;
    const hades = Hades_Opt || Hades;
    const record = Ensure_Host(host);
    const now = nowMs();
    const route = await Resolve_Clearance_Route(url, hermes, signal);
    const useProxy = Boolean(route.useProxy && route.proxy);
    const proxyKey = Proxy_Key(useProxy ? route.proxy : null);
    const pendingKey = `${host}|${proxyKey}`;
    const uaMatches = !userAgent || !record.userAgent || String(userAgent) === String(record.userAgent);
    if (reuse && !force && uaMatches && record.clearanceExpiresAt > now && record.cookies.length > 0 && record.proxyKey === proxyKey) {
      return { ok: true, reused: true, fides: Access_Fides(url, { Hermes: hermes }), userAgent: record.userAgent, cookies: record.cookies.slice(), proxyKey };
    }
    if (runtime.pending.has(pendingKey)) return await runtime.pending.get(pendingKey);
    if (!force && record.cooldownUntil > now) {
      return { ok: false, reason: "cooldown", cooldownUntil: record.cooldownUntil, fides: Access_Fides(url, { Hermes: hermes }) };
    }
    if (typeof morpheus?.withPage !== "function") {
      return { ok: false, reason: "no_browser", fides: Access_Fides(url, { Hermes: hermes }) };
    }

    const pageProxy = useProxy
      ? {
          scheme: String(route.proxy.scheme || "http").toLowerCase(),
          host: String(route.proxy.host || ""),
          port: Number(route.proxy.port) || 0,
          auth: route.proxy.auth ?? null
        }
      : { direct: true };

    const task = (async () => {
      try {
        const outcome = await morpheus.withPage(
          async (page) => {
            if (typeof page?.setDefaultNavigationTimeout === "function") page.setDefaultNavigationTimeout(Browser_Nav_Timeout_Ms);
            const profile = await Read_User_Agent_Profile(page);
            const preferredUserAgent = String(userAgent || record.userAgent || "").trim();
            const poolUserAgent = String(await Pick_Clearance_Ua(Nomos, hades, "windows") || "").trim();
            const browserUserAgent = Normalize_User_Agent_Text(profile?.ua || "");
            const pageUserAgent = String(preferredUserAgent || poolUserAgent || browserUserAgent).trim();
            if (pageUserAgent && typeof page?.setUserAgent === "function") {
              const metadata = Build_User_Agent_Metadata(profile, pageUserAgent);
              try {
                if (metadata) await page.setUserAgent(pageUserAgent, metadata);
                else await page.setUserAgent(pageUserAgent);
              } catch {
                try {
                  await page.setUserAgent(pageUserAgent);
                } catch {}
              }
            }
            if (typeof page?.evaluateOnNewDocument === "function") {
              await page.evaluateOnNewDocument(() => {
                try {
                  Object.defineProperty(navigator, "webdriver", { get: () => undefined });
                } catch {}
              });
            }
            await page.goto(url, { waitUntil: "domcontentloaded", timeout: Browser_Nav_Timeout_Ms });
            let policyOutcome = null;
            if (typeof policy === "function") {
              policyOutcome = await Promise.resolve()
                .then(() => policy(page, { url, signal, solveSlider, slider, visualPrompt, logger: hades }))
                .catch(() => ({ ok: false, action: "failed", reason: "router_failed" }));
              if (!policyOutcome?.ok) {
                const cookiesNow = await Read_Page_Cookies(page);
                const cookieCleared = cookiesNow.some((item) => Is_Strong_Clearance_Cookie(Normalize_Cookie(item, host), options));
                if (!cookieCleared) return { ok: false, reason: String(policyOutcome?.reason || policyOutcome?.action || "router_failed"), policy: policyOutcome };
                policyOutcome = { ...policyOutcome, ok: true, recoveredBy: "clearance_cookie" };
              }
            }
            let html = "";
            try {
              html = String(await page.content());
            } catch {
              html = "";
            }
            let sliderOutcome = null;
            if (!policyOutcome && solveSlider) {
              const skipSlider = Boolean(html) && Has_Challenge_Marker(html) && !Slider_Vendor_Pat.test(html);
              if (!skipSlider) {
                sliderOutcome = await Solve_Slider_Page(page, { ...slider, signal, timeoutMs: Number(slider.timeoutMs) || Browser_Poll_Max_Ms + 4000 }).catch(() => ({ ok: false, reason: "slider_failed" }));
                if (sliderOutcome && !sliderOutcome.ok && sliderOutcome.reason !== "no_slider") return { ok: false, reason: sliderOutcome.reason || "slider_failed", slider: sliderOutcome };
                if (sliderOutcome?.ok) {
                  try {
                    html = String(await page.content());
                  } catch {
                    html = "";
                  }
                }
              }
            }
            if (!policyOutcome && typeof visual === "function" && Has_Challenge_Marker(html) && /turnstile|challenges\.cloudflare\.com|cf-chl/i.test(html)) {
              const turnstileDeadline = nowMs() + 4000;
              while (nowMs() < turnstileDeadline) {
                try {
                  const ready = await page.evaluate((selector) => {
                    let best = null;
                    for (const el of document.querySelectorAll(selector)) {
                      const rect = el.getBoundingClientRect();
                      if (rect.width < 150 || rect.height < 40 || rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
                      if (!best || rect.width * rect.height > best.width * best.height) best = rect;
                    }
                    return Boolean(best);
                  }, Turnstile_Selector);
                  if (ready) break;
                } catch {}
                await Sleep(200);
              }
              await Sleep(600);
              const visualOutcome = await Promise.resolve()
                .then(() => visual(page, { url, html, signal, prompt: visualPrompt, challengeKind: "turnstile" }))
                .catch(() => ({ ok: false, reason: "visual_failed" }));
              if (visualOutcome?.ok) {
                await Sleep(600);
                try {
                  html = String(await page.content());
                } catch {}
              }
            }
            const deadline = nowMs() + Browser_Poll_Max_Ms;
            let cleared = false;
            let active = html ? Has_Challenge_Marker(html) || Clearance_Activity_Pat.test(html) : false;
            let polls = 0;
            while (nowMs() < deadline) {
              const cookiesNow = await Read_Page_Cookies(page);
              if (cookiesNow.some((item) => Is_Strong_Clearance_Cookie(Normalize_Cookie(item, host), options))) {
                cleared = true;
                break;
              }
              if (!active) break;
              if (polls > 0 && polls % 8 === 0) {
                try {
                  html = String(await page.content());
                } catch {
                  html = "";
                }
                active = html ? Has_Challenge_Marker(html) || Clearance_Activity_Pat.test(html) : false;
                if (!active) break;
              }
              polls += 1;
              await Sleep(Browser_Poll_Step_Ms);
            }
            if (!cleared) {
              const cookiesNow = await Read_Page_Cookies(page);
              cleared = cookiesNow.some((item) => Is_Strong_Clearance_Cookie(Normalize_Cookie(item, host), options));
            }
            if (!cleared && html && Has_Challenge_Marker(html)) return { ok: false, reason: "still_challenged" };
            const adopted = await Adopt_Page(page, page.url?.() || url, { cookieJar, proxyKey, cookieWhitelist, allowAllCookies });
            return { ok: adopted.importedCount > 0, adopted, html, url: page.url?.() || url, slider: sliderOutcome };
          },
          hades,
          { priority, kind, deadlineMs, signal, proxy: pageProxy }
        );
        if (!outcome?.ok) {
          await Mark_Failure(record, String(outcome?.reason || "solve_failed"));
          return { ok: false, reason: record.lastKind, cooldownUntil: record.cooldownUntil, fides: Access_Fides(url, { Hermes: hermes }) };
        }
        record.failCount = 0;
        record.cooldownUntil = 0;
        record.lastKind = "";
        runtime.stats.solves += 1;
        return {
          ok: true,
          fides: Access_Fides(url, { Hermes: hermes }),
          userAgent: record.userAgent,
          cookies: record.cookies.slice(),
          proxyKey,
          html: outcome.html || "",
          url: outcome.url || url,
          slider: outcome.slider || null
        };
      } catch (err) {
        const code = String(err?.code || "");
        if (code === "E_Morpheus_Proxy_Unsupported") {
          record.cooldownUntil = nowMs() + Route_Mismatch_Cooldown_Ms;
          record.lastKind = "route_mismatch";
          runtime.stats.mismatches += 1;
          await Persist();
          return { ok: false, reason: "route_mismatch", cooldownUntil: record.cooldownUntil, fides: Access_Fides(url, { Hermes: hermes }) };
        }
        if (err?.name === "AbortError" || signal?.aborted) {
          return { ok: false, reason: "aborted", fides: Access_Fides(url, { Hermes: hermes }) };
        }
        await Mark_Failure(record, code || "solve_failed");
        return { ok: false, reason: record.lastKind, cooldownUntil: record.cooldownUntil, fides: Access_Fides(url, { Hermes: hermes }) };
      } finally {
        runtime.pending.delete(pendingKey);
      }
    })();
    runtime.pending.set(pendingKey, task);
    return await task;
  };

  const Note_Challenge = (hostOrUrl = "", kind = "challenge") => {
    const host = Host_Of(hostOrUrl);
    if (!host) return null;
    const record = runtime.hosts.get(host);
    if (!record) return null;
    record.lastKind = String(kind || "challenge");
    record.clearanceExpiresAt = 0;
    void Persist().catch(() => false);
    return { host: record.host, lastKind: record.lastKind };
  };

  const Stats_Record = async (entry = {}) => {
    const at = Number(entry.at) || nowMs();
    const solved = entry.solved ? 1 : 0;
    const failed = entry.failed ? 1 : 0;
    const ms = Math.max(0, Number(entry.ms) || 0);
    const day = String(entry.day || Day_Key(at));
    const telemetry = runtime.telemetry || (runtime.telemetry = Create_Telemetry());
    telemetry.total += 1;
    telemetry.solved += solved;
    telemetry.failed += failed;
    telemetry.msSum += ms;
    telemetry.msCount += 1;
    const dayRow = telemetry.daily.get(day) || { total: 0, solved: 0, failed: 0, msSum: 0, msCount: 0 };
    dayRow.total += 1;
    dayRow.solved += solved;
    dayRow.failed += failed;
    dayRow.msSum += ms;
    dayRow.msCount += 1;
    telemetry.daily.set(day, dayRow);
    const store = ctx.CowStore || null;
    if (typeof store?.Ag_Stats_Record === "function") {
      await Promise.resolve()
        .then(() => store.Ag_Stats_Record({ day, solved, failed, ms, at }))
        .catch(() => false);
    }
  };

  const Stats_View = async (options = {}) => {
    const days = Math.max(1, Math.min(60, Math.floor(Number(options.days) || 7)));
    const at = nowMs();
    const keys = Day_Key_List(days, at);
    const todayKey = Day_Key(at);
    const telemetry = runtime.telemetry || (runtime.telemetry = Create_Telemetry());
    const memoryView = () => {
      const daily = keys.map((day) => {
        const row = telemetry.daily.get(day) || {};
        return { day, total: Number(row.total) || 0, solved: Number(row.solved) || 0, failed: Number(row.failed) || 0 };
      });
      const todayRow = telemetry.daily.get(todayKey) || {};
      return {
        total: Number(telemetry.total) || 0,
        solved: Number(telemetry.solved) || 0,
        failed: Number(telemetry.failed) || 0,
        today: Number(todayRow.total) || 0,
        todaySolved: Number(todayRow.solved) || 0,
        todayFailed: Number(todayRow.failed) || 0,
        msSum: Number(telemetry.msSum) || 0,
        msCount: Number(telemetry.msCount) || 0,
        daily,
        memoryOnly: true
      };
    };
    const store = ctx.CowStore || null;
    if (typeof store?.Ag_Stats_View === "function") {
      const stored = await Promise.resolve()
        .then(() => store.Ag_Stats_View({ fromDay: keys[0], toDay: keys[days - 1] }))
        .catch(() => null);
      if (stored && typeof stored === "object") {
        const map = new Map((Array.isArray(stored.daily) ? stored.daily : []).map((row) => [String(row.day || ""), row]));
        const daily = keys.map((day) => {
          const row = map.get(day) || {};
          return { day, total: Number(row.total) || 0, solved: Number(row.solved) || 0, failed: Number(row.failed) || 0 };
        });
        const todayRow = map.get(todayKey) || {};
        return {
          total: Number(stored.total) || 0,
          solved: Number(stored.solved) || 0,
          failed: Number(stored.failed) || 0,
          today: Number(todayRow.total) || 0,
          todaySolved: Number(todayRow.solved) || 0,
          todayFailed: Number(todayRow.failed) || 0,
          msSum: Number(stored.ms_sum ?? stored.msSum) || 0,
          msCount: Number(stored.ms_count ?? stored.msCount) || 0,
          daily,
          memoryOnly: false
        };
      }
    }
    return memoryView();
  };

  const Visual_Page = (page, options = {}) => Solve_Visual_Page(page, options, { getAgent: ctx.getAgent || null, Agent: ctx.Agent || null, Hades: options.Hades || Hades });
  const Visual_Classify_Page = (page, options = {}) => Classify_Page(page, options, { getAgent: ctx.getAgent || null, Agent: ctx.Agent || null, Hades: options.Hades || Hades });
  const router = Create_Router({
    VisualClick: Visual_Page,
    VisualClassify: Visual_Classify_Page,
    Slider: (page, options = {}) => Solve_Slider_Page(page, { ...options, signal: options.signal || null }),
    Wait: (ms) => Sleep(ms),
    MaxRounds: 4,
    ClassifyConfidence: 0.5
  });
  const Router_Page = (page, options = {}) => router.Handle_Page(page, options);
  const solver = Create_Solver({
    Clearance: (ticket) => Ensure_Clearance({
      ...ticket,
      policy: ticket.policy === null ? null : ticket.policy || Router_Page,
      solveSlider: ticket.solveSlider ?? (ticket.policy === null ? true : false),
      visual: ticket.visual === false ? null : ticket.visual || null,
      visualPrompt: ticket.visualPrompt || ""
    }),
    Proof: (ticket, extra) => Solve_Proof(ticket, { ...extra, Morpheus: extra?.Morpheus || Morpheus, Hades: extra?.Hades || Hades, Hermes: extra?.Hermes || ticket.Hermes || Hermes, getAgent: ctx.getAgent || null }),
    Visual: (ticket, extra) => Solve_Visual(ticket, { ...extra, getAgent: ctx.getAgent || null, Agent: ctx.Agent || null, Hades: extra?.Hades || Hades }),
    Record: Stats_Record,
    nowMs,
    defaultMorpheus: Morpheus,
    defaultHades: Hades,
    defaultHermes: Hermes,
    defaultGetAgent: ctx.getAgent || null
  });

  const Status = () => {
    const entries = [];
    for (const record of runtime.hosts.values()) {
      entries.push({
        host: record.host,
        cookieCount: Array.isArray(record.cookies) ? record.cookies.length : 0,
        isUserAgentBound: Boolean(record.userAgent),
        proxyKey: record.proxyKey || "",
        solvedAt: Number(record.solvedAt) || 0,
        clearanceExpiresAt: Number(record.clearanceExpiresAt) || 0,
        cooldownUntil: Number(record.cooldownUntil) || 0,
        failCount: Number(record.failCount) || 0,
        lastKind: String(record.lastKind || "")
      });
    }
    return { hostCount: entries.length, filePath: runtime.filePath, loaded: runtime.loaded, stats: { ...runtime.stats }, entries };
  };

  const Reset = () => {
    runtime.hosts.clear();
    runtime.pending.clear();
    runtime.loaded = false;
    runtime.loading = null;
    runtime.jar = null;
    runtime.jarHydrated = false;
    runtime.sharedUserAgent = "";
    Clearance_Ua_Cache.clear();
    runtime.stats = { solves: 0, failures: 0, adopted: 0, mismatches: 0 };
    runtime.telemetry = Create_Telemetry();
    return true;
  };

  const Start = async () => {
    await Ensure_Loaded();
    return ArgusSource;
  };

  const Stop = async () => {
    await Persist().catch(() => false);
    return true;
  };

  const dispose = async () => {
    await Persist().catch(() => false);
    runtime.pending.clear();
    if (runtime.source === ArgusSource) delete runtime.source;
    if (runtime.filePath) {
      const registry = globalThis[Argus_Runtime_Symbol];
      if (registry && typeof registry === "object" && registry.runtimes instanceof Map && registry.runtimes.get(runtime.filePath) === runtime) {
        registry.runtimes.delete(runtime.filePath);
      }
    }
    return true;
  };

  const terminate = dispose;

  const Solve_Slider = (options = {}) => Solve_Slider_Request({ ...options, Morpheus: options.Morpheus || Morpheus, Hades: options.Hades || Hades });

  const ArgusSource = {
    Detect: Detect_Challenge,
    Classify: Classify_Risk,
    Solve: solver.Solve,
    Stats_View,
    Has_Challenge_Marker,
    Access_Fides,
    Bind_Request,
    Ensure_Clearance,
    Solve_Slider,
    Solve_Slider_Page,
    Adopt_Page,
    Adopt_Cookies,
    Note_Challenge,
    Status,
    Reset,
    Flush: Persist,
    Start,
    Stop,
    dispose,
    terminate
  };
  if (runtime.filePath) runtime.source = ArgusSource;
  return ArgusSource;
}

export default { Argus };
