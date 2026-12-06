import { Unseal_List, Unseal_Text } from "../infra/Calypso.js";
import { Fault_Verdict_Of } from "../infra/Fault_Rules.js";

const Mirror_State_Symbol = Symbol.for("Yz.CowCoo.MBT.GitNotice.MirrorState.v1");
const Waf_Cooldown_Ms = 5 * 60 * 1000;
const Direct_Cooldown_Ms = 5 * 60 * 1000;
const Local_Mirror_Cooldown_Ms = 3 * 60 * 1000;
const Browser_Nav_Timeout_Ms = 20000;
const Browser_Poll_Ms = 6000;
const Browser_Poll_Step_Ms = 400;
const Max_Mirror_Probes = 5;

const Cloudflare_Sig_List = [
  "cf-browser-verification",
  "checking your browser",
  "just a moment",
  "attention required",
  "cf_chl_prog",
  "_cf_chl_opt",
  Unseal_Text(["eN-YeszXYJh4", "4bUrj6rk6xcZ", "N5KmXEEc4tJg"]),
  "turnstile",
  "cf-ray"
];

const Challenge_Sig_List = [
  "enable javascript",
  "please turn javascript on",
  "browser check",
  "ddos-guard",
  "captcha",
  "hcaptcha",
  "g-recaptcha",
  "verify you are human"
];

const Github_Host_Set = new Set(
  Unseal_List([
    ["NJM6BB6o", "YryLjePn"],
    ["OZ49yQ0w", "bzED_nqd", "B371mw"],
    ["YcZ_gm7-WKQaq37z", "RCyakBixTfmCu3sv", "vSkDm5lZfDTqoMdQ"],
    ["QuWFigOWZDM8p0", "GeyzWRHud_mrjQ", "2XvAD7i3JhiLkw"],
    ["S-xfTjbJgbBs4", "3fGxtcKT8n4PE", "Cfmyadvzm_EA"],
    ["VPP9c1V0Pq", "-hmiZTAkj3", "FS8k43O6"],
    ["XfokUsckB54U0H", "Px3GxD3c4axK8e", "SMUrmB5XeBWH-g"],
    ["ZsGba2Lbwx0IFhHa", "SJ_R9qZpB8JdgFHK", "IOY89rJ9OWpg8dg"],
    ["b8hsQz5JOLAc", "nJdoNOufkoQK", "zGVZAM86Fg"]
  ]).map((host) => host.replace(/\/+$/, "").replace(/^https?:\/\//, ""))
);

function Read_Mirror_State() {
  const existing = globalThis[Mirror_State_Symbol];
  if (existing) return existing;
  const created = {
    sessions: new Map(),
    pendingWaf: new Map(),
    directCooldown: new Map(),
    mirrorHealth: new Map(),
    stickyMirror: ""
  };
  globalThis[Mirror_State_Symbol] = created;
  return created;
}

export function Reset_Mirror_State() {
  const state = Read_Mirror_State();
  state.sessions.clear();
  state.pendingWaf.clear();
  state.directCooldown.clear();
  state.mirrorHealth.clear();
  state.stickyMirror = "";
}

export function Resolve_Host_Name(rawUrl = "") {
  try {
    return new URL(String(rawUrl || "").startsWith("http") ? String(rawUrl) : `https://${rawUrl}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isLoopbackHost(rawUrl = "") {
  const host = Resolve_Host_Name(rawUrl);
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host.endsWith(".localhost");
}

export function isGithubHost(rawUrl = "") {
  const host = Resolve_Host_Name(rawUrl);
  return Github_Host_Set.has(host);
}

export function isWafChallenge(status = 0, body = "", headers = {}) {
  const code = Number(status) || 0;
  const text = typeof body === "string" ? body : "";
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      JSON.parse(trimmed);
      return false;
    } catch {}
  }
  const lower = text.toLowerCase();
  const serverHeader = String(headers?.server || headers?.Server || "").toLowerCase();
  const isCfHeader = Boolean(headers?.["cf-ray"] || headers?.["CF-Ray"]) || serverHeader.includes("cloudflare");
  if ((code === 403 || code === 503) && (isCfHeader || Cloudflare_Sig_List.some((sig) => lower.includes(sig)) || lower.includes("ddos-guard"))) {
    return true;
  }
  if (text.length > 0 && text.length < 15000 && Cloudflare_Sig_List.some((sig) => lower.includes(sig))) {
    return true;
  }
  if (text.length > 0 && text.length < 10000 && Challenge_Sig_List.some((sig) => lower.includes(sig))) {
    return true;
  }
  if (code === 403 && /<html[\s>]/i.test(text) && text.length < 12000) {
    return true;
  }
  return false;
}

export function Read_Host_Session(rawUrlOrHost = "", Hermes = null) {
  const host = Resolve_Host_Name(rawUrlOrHost);
  if (!host) return null;
  const state = Read_Mirror_State();
  let session = state.sessions.get(host);
  if (!session) {
    session = {
      host,
      cookieJar: typeof Hermes?.createCookieJar === "function" ? Hermes.createCookieJar() : null,
      userAgent: "",
      wafCooldownUntil: 0,
      lastSolvedAt: 0
    };
    state.sessions.set(host, session);
  } else if (!session.cookieJar && typeof Hermes?.createCookieJar === "function") {
    session.cookieJar = Hermes.createCookieJar();
  }
  return session;
}

export function Build_Request_Headers(baseHeaders = {}, session = null) {
  const headers = { ...baseHeaders };
  const uaKey = "user-agent";
  const isUaSet = Object.keys(headers).some((key) => key.toLowerCase() === uaKey);
  if (session?.userAgent && !isUaSet) {
    headers[uaKey] = session.userAgent;
  }
  return headers;
}

async function Sync_Page_Session(page, pageUrl, cookieJar) {
  let userAgent = "";
  try {
    userAgent = String((await page?.evaluate?.(() => navigator.userAgent)) || "").trim();
  } catch {}
  if (!cookieJar || typeof cookieJar.setCookies !== "function" || typeof page?.cookies !== "function") {
    return { userAgent, importedCount: 0 };
  }
  let cookies = [];
  try {
    cookies = await page.cookies();
  } catch {
    cookies = [];
  }
  let importedCount = 0;
  for (const item of Array.isArray(cookies) ? cookies : []) {
    if (!item?.name) continue;
    const rawDomain = String(item.domain || "").trim();
    const cleanDomain = rawDomain.replace(/^\.+/, "");
    const targetUrl = cleanDomain ? `https://${cleanDomain}/` : pageUrl;
    if (!targetUrl) continue;
    const parts = [`${item.name}=${item.value ?? ""}`];
    if (rawDomain.startsWith(".") && cleanDomain.includes(".")) {
      parts.push(`Domain=${cleanDomain}`);
    }
    parts.push(`Path=${item.path && String(item.path).startsWith("/") ? item.path : "/"}`);
    if (item.secure) parts.push("Secure");
    if (Number.isFinite(item.expires) && item.expires > 0) {
      parts.push(`Expires=${new Date(item.expires * 1000).toUTCString()}`);
    }
    cookieJar.setCookies(targetUrl, parts.join("; "));
    importedCount += 1;
  }
  return { userAgent, importedCount };
}

export async function Solve_Waf_Session(options = {}) {
  const { targetUrl = "", Hermes = null, Morpheus = null, Hades = null } = options;
  if (!targetUrl || typeof Morpheus?.withPage !== "function" || typeof Hermes?.createCookieJar !== "function") {
    return { ok: false, session: null };
  }
  const host = Resolve_Host_Name(targetUrl);
  if (!host) return { ok: false, session: null };
  const state = Read_Mirror_State();
  const session = Read_Host_Session(host, Hermes);
  if (!session) return { ok: false, session: null };
  if (session.wafCooldownUntil > Date.now()) {
    return { ok: false, session };
  }
  const existingPending = state.pendingWaf.get(host);
  if (existingPending) return existingPending;

  const task = (async () => {
    try {
      const outcome = await Morpheus.withPage(async (page) => {
        page.setDefaultNavigationTimeout?.(Browser_Nav_Timeout_Ms);
        await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: Browser_Nav_Timeout_Ms });
        const deadline = Date.now() + Browser_Poll_Ms;
        let html = await page.content();
        while (Date.now() < deadline && isWafChallenge(200, html, {})) {
          await new Promise((resolve) => setTimeout(resolve, Browser_Poll_Step_Ms));
          html = await page.content();
        }
        if (isWafChallenge(200, html, {})) {
          return { ok: false };
        }
        const synced = await Sync_Page_Session(page, page.url() || targetUrl, session.cookieJar);
        if (synced.userAgent) session.userAgent = synced.userAgent;
        session.lastSolvedAt = Date.now();
        return { ok: synced.importedCount > 0 || Boolean(synced.userAgent), html, url: page.url() || targetUrl };
      }, Hades, { priority: "P3", kind: "gitnotice_mirror" });
      if (!outcome?.ok) {
        session.wafCooldownUntil = Date.now() + Waf_Cooldown_Ms;
        return { ok: false, session };
      }
      session.wafCooldownUntil = 0;
      return { ok: true, session, html: outcome.html || "", url: outcome.url || targetUrl };
    } catch {
      session.wafCooldownUntil = Date.now() + Waf_Cooldown_Ms;
      return { ok: false, session };
    } finally {
      state.pendingWaf.delete(host);
    }
  })();

  state.pendingWaf.set(host, task);
  return task;
}

export function isDirectCooled(rawUrl = "") {
  const host = Resolve_Host_Name(rawUrl);
  if (!host) return false;
  const until = Read_Mirror_State().directCooldown.get(host) || 0;
  return until > Date.now();
}

export function Note_Direct_Outcome(rawUrl = "", ok = true) {
  const host = Resolve_Host_Name(rawUrl);
  if (!host) return;
  const map = Read_Mirror_State().directCooldown;
  if (ok) {
    map.delete(host);
  } else {
    map.set(host, Date.now() + Direct_Cooldown_Ms);
  }
}

function Read_Mirror_Record(nodeName) {
  const healthMap = Read_Mirror_State().mirrorHealth;
  let rec = healthMap.get(nodeName);
  if (!rec) {
    rec = { sc: 0, fc: 0, latencyMs: 0, cooldownUntil: 0 };
    healthMap.set(nodeName, rec);
  }
  return rec;
}

function isLocalMirrorLive(nodeName) {
  const rec = Read_Mirror_State().mirrorHealth.get(nodeName);
  if (!rec) return true;
  if (Date.now() < rec.cooldownUntil) return false;
  rec.cooldownUntil = 0;
  return true;
}

function Local_Mirror_Score(node) {
  const rec = Read_Mirror_State().mirrorHealth.get(node.name);
  if (!rec || rec.sc + rec.fc === 0) {
    return 0.5 + Math.max(0, 1000 - (Number(node.priority) || 999)) / 10000;
  }
  const rate = rec.sc / (rec.sc + rec.fc);
  const speedPart = rec.latencyMs > 0 ? Math.max(0, 1 - rec.latencyMs / 8000) : 0.5;
  return 0.7 * rate + 0.3 * speedPart;
}

export function Note_Mirror_Outcome(nodeName = "", ok = false, elapsedMs = 0, failure = "", PoseidonSpear = null) {
  if (!nodeName) return;
  const state = Read_Mirror_State();
  const rec = Read_Mirror_Record(nodeName);
  const ms = Math.max(1, Number(elapsedMs) || 200);
  if (ok) {
    rec.sc += 1;
    rec.cooldownUntil = 0;
    rec.latencyMs = rec.latencyMs > 0 ? Math.round(0.3 * ms + 0.7 * rec.latencyMs) : Math.round(ms);
    state.stickyMirror = nodeName;
    const speedBps = Math.round(64 * 1024 / (ms / 1000));
    PoseidonSpear?.recordResult?.(nodeName, true, speedBps);
    return;
  }
  rec.fc += 1;
  rec.cooldownUntil = Date.now() + Local_Mirror_Cooldown_Ms;
  if (state.stickyMirror === nodeName) state.stickyMirror = "";
  const verdict = Fault_Verdict_Of(failure) || Fault_Verdict_Of(failure?.error) || (typeof failure === "string" ? failure : failure?.message) || "打不开目标仓库";
  PoseidonSpear?.recordResult?.(nodeName, false, 0, verdict);
  PoseidonSpear?.strike?.(nodeName, verdict);
}

export function Select_Mirror_Nodes(options = {}) {
  const { DFC = null, PoseidonSpear = null, requireRawCap = false } = options;
  const pool = Array.isArray(DFC?.F2Pool) ? DFC.F2Pool : [];
  const candidates = pool.filter(
    (node) =>
      node &&
      node.name !== "GitHub" &&
      (node.ClonePrefix || node.TestUrlPrefix) &&
      (!requireRawCap || node.rawCap !== false)
  );
  if (candidates.length === 0) return [];

  const live = candidates.filter((node) => {
    const spearLive = typeof PoseidonSpear?.isLive === "function" ? PoseidonSpear.isLive(node.name) : true;
    return spearLive && isLocalMirrorLive(node.name);
  });
  const activeList = live.length > 0 ? live : candidates;
  const sticky = Read_Mirror_State().stickyMirror;

  return activeList.slice().sort((left, right) => {
    if (sticky && left.name === sticky && right.name !== sticky) return -1;
    if (sticky && right.name === sticky && left.name !== sticky) return 1;
    const leftScore =
      typeof PoseidonSpear?.getNodeScore === "function"
        ? PoseidonSpear.getNodeScore(left.name) * 0.6 + Local_Mirror_Score(left) * 0.4
        : Local_Mirror_Score(left);
    const rightScore =
      typeof PoseidonSpear?.getNodeScore === "function"
        ? PoseidonSpear.getNodeScore(right.name) * 0.6 + Local_Mirror_Score(right) * 0.4
        : Local_Mirror_Score(right);
    if (Math.abs(rightScore - leftScore) > 0.01) return rightScore - leftScore;
    return (Number(left.priority) || 999) - (Number(right.priority) || 999);
  });
}

export function Build_Git_Mirror_Url(node, repoUrl = "", suffixPath = "") {
  const prefix = String(node?.ClonePrefix || node?.TestUrlPrefix || "").trim().replace(/\/+$/, "");
  if (!prefix) return "";
  const cleanRepo = String(repoUrl || "").replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const cleanSuffix = String(suffixPath || "");
  return `${prefix}/${cleanRepo}${cleanSuffix}`;
}

export function Build_Http_Mirror_Url(node, targetUrl = "") {
  const prefix = String(node?.TestUrlPrefix || node?.ClonePrefix || "").trim().replace(/\/+$/, "");
  const cleanTarget = String(targetUrl || "").trim().replace(/^\/+/, "");
  if (!prefix || !cleanTarget) return "";
  return `${prefix}/${cleanTarget}`;
}

export async function isAirlockActive(Proteus = null, Hermes = null) {
  if (!Proteus?.State) return false;
  try {
    if (typeof Hermes?.getSenseSnapshot === "function") {
      const sense = await Promise.race([
        Hermes.getSenseSnapshot().catch(() => null),
        new Promise((resolve) => setTimeout(() => resolve(null), 150))
      ]);
      if (!sense) return false;
      return sense.mode === Proteus.State.AIRLOCK || sense.executionContext?.isAirlock === true;
    }
  } catch {}
  return false;
}

export async function shouldPreferMirrors(options = {}) {
  const { targetUrl = "", DFC = null, PoseidonSpear = null, Proteus = null, Hermes = null, requireRawCap = false } = options;
  if (!isGithubHost(targetUrl) || isLoopbackHost(targetUrl)) return false;
  if (Select_Mirror_Nodes({ DFC, PoseidonSpear, requireRawCap }).length === 0) return false;
  if (isDirectCooled(targetUrl)) return true;
  if (Read_Mirror_State().stickyMirror) return true;
  return await isAirlockActive(Proteus, Hermes);
}

function isUsableTextResponse(res) {
  return Boolean(res?.success) && res.status >= 200 && res.status < 300 && !isWafChallenge(res.status, res.body, res.headers);
}

export async function Request_With_Mirror(targetUrl, options = {}) {
  const {
    Hermes = null,
    DFC = null,
    PoseidonSpear = null,
    Proteus = null,
    Morpheus = null,
    Hades = null,
    timeoutMs = 8000,
    headers = {},
    buffer = false,
    stealth = "chrome",
    profile = "browser-modern",
    maxBodyBytes = 0,
    maxMirrors = Max_Mirror_Probes,
    requireRawCap = true,
    wafTargetUrl = ""
  } = options;

  if (!Hermes?.request) return { ok: false, status: 0, body: buffer ? null : "", headers: null };

  const host = Resolve_Host_Name(targetUrl);
  const session = isLoopbackHost(targetUrl) ? null : Read_Host_Session(host, Hermes);
  const isCookieReady = Boolean(session?.cookieJar?.size > 0);
  const effectiveHeaders = Build_Request_Headers(headers, session);

  const callHermes = async (url, reqHeaders, jar) => {
    const reqOpts = {
      headers: reqHeaders,
      timeout: timeoutMs,
      buffer,
      retries: 0
    };
    if (stealth) reqOpts.stealth = stealth;
    if (profile) reqOpts.profile = profile;
    if (jar) reqOpts.cookieJar = jar;
    if (maxBodyBytes > 0) reqOpts.max_body_bytes = maxBodyBytes;
    return Hermes.request(url, reqOpts);
  };

  const tryDirect = async () => {
    const startedAt = Date.now();
    const res = await callHermes(targetUrl, effectiveHeaders, isCookieReady ? session.cookieJar : null).catch(() => null);
    if (res?.success && res.status >= 200 && res.status < 300) {
      if (!buffer && isWafChallenge(res.status, res.body, res.headers)) {
        return { ok: false, waf: true, status: res.status, res };
      }
      Note_Direct_Outcome(targetUrl, true);
      return { ok: true, status: res.status, body: res.body, headers: res.headers, elapsedMs: Date.now() - startedAt };
    }
    if (res && isWafChallenge(res.status, res.body, res.headers)) {
      return { ok: false, waf: true, status: Number(res.status) || 403, res };
    }
    const status = Number(res?.status) || 0;
    if (status === 0 || status >= 500) Note_Direct_Outcome(targetUrl, false);
    return { ok: false, waf: false, status, res };
  };

  const tryMirrors = async () => {
    if (!isGithubHost(targetUrl) || isLoopbackHost(targetUrl)) return null;
    const nodes = Select_Mirror_Nodes({ DFC, PoseidonSpear, requireRawCap }).slice(0, maxMirrors);
    for (const node of nodes) {
      const mirrorUrl = Build_Http_Mirror_Url(node, targetUrl);
      if (!mirrorUrl) continue;
      const startedAt = Date.now();
      const res = await callHermes(mirrorUrl, headers, null).catch((err) => ({ success: false, status: 0, error: err }));
      const elapsedMs = Date.now() - startedAt;
      if (res?.success && res.status >= 200 && res.status < 300) {
        if (!buffer && isWafChallenge(res.status, res.body, res.headers)) {
          Note_Mirror_Outcome(node.name, false, elapsedMs, { status: 403 }, PoseidonSpear);
          continue;
        }
        Note_Mirror_Outcome(node.name, true, elapsedMs, "", PoseidonSpear);
        return { ok: true, status: res.status, body: res.body, headers: res.headers, mirror: node.name };
      }
      if (Number(res?.status) === 404) {
        return { ok: false, status: 404, body: buffer ? null : "", headers: res?.headers || null };
      }
      Note_Mirror_Outcome(node.name, false, elapsedMs, res, PoseidonSpear);
    }
    return null;
  };

  const preferMirrors = await shouldPreferMirrors({ targetUrl, DFC, PoseidonSpear, Proteus, Hermes, requireRawCap });
  if (preferMirrors) {
    const mirrorHit = await tryMirrors();
    if (mirrorHit?.ok) return mirrorHit;
    if (mirrorHit?.status === 404) return mirrorHit;
  }

  const directHit = await tryDirect();
  if (directHit.ok) {
    return { ok: true, status: directHit.status, body: directHit.body, headers: directHit.headers };
  }

  if (directHit.waf && Morpheus?.withPage) {
    const solved = await Solve_Waf_Session({ targetUrl: wafTargetUrl || targetUrl, Hermes, Morpheus, Hades });
    if (solved.ok && solved.session?.cookieJar) {
      const retryHeaders = Build_Request_Headers(headers, solved.session);
      const retryRes = await callHermes(targetUrl, retryHeaders, solved.session.cookieJar).catch(() => null);
      if (isUsableTextResponse(retryRes) || (buffer && retryRes?.success && retryRes.status >= 200 && retryRes.status < 300)) {
        return { ok: true, status: retryRes.status, body: retryRes.body, headers: retryRes.headers };
      }
    }
  }

  if (!preferMirrors && directHit.status !== 404) {
    const mirrorHit = await tryMirrors();
    if (mirrorHit?.ok) return mirrorHit;
  }

  return { ok: false, status: directHit.status || 0, body: buffer ? null : "", headers: directHit.res?.headers || null };
}
