import { Unseal_List } from "../infra/Calypso.js";
import { Fault_Verdict_Of } from "../infra/Fault_Rules.js";
import { Classify_Risk } from "../argus/Risk.js";
import { Argus, Argus_Current } from "../argus/Argus.js";

const Mirror_State_Symbol = Symbol.for("Yz.CowCoo.MBT.GitNotice.MirrorState.v1");
const Direct_Cooldown_Ms = 5 * 60 * 1000;
const Local_Mirror_Cooldown_Ms = 3 * 60 * 1000;
const Max_Mirror_Probes = 5;

let Shared_Argus = null;
let Shared_Argus_Hermes = null;

const Argus_Of = (Hermes = null) => {
  const current = Argus_Current();
  if (current) return current;
  if (Shared_Argus && Shared_Argus_Hermes === Hermes) return Shared_Argus;
  Shared_Argus = Argus({ Hermes });
  Shared_Argus_Hermes = Hermes;
  return Shared_Argus;
};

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
    directCooldown: new Map(),
    mirrorHealth: new Map(),
    stickyMirror: ""
  };
  globalThis[Mirror_State_Symbol] = created;
  return created;
}

export function Reset_Mirror_State() {
  const state = Read_Mirror_State();
  state.directCooldown.clear();
  state.mirrorHealth.clear();
  state.stickyMirror = "";
  Shared_Argus = null;
  Shared_Argus_Hermes = null;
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
  return Classify_Risk(status, body, headers, { emptyShell: false }).challenge === true;
}

export function Read_Host_Fides(rawUrlOrHost = "", Hermes = null) {
  const host = Resolve_Host_Name(rawUrlOrHost);
  if (!host) return null;
  return Argus_Of(Hermes).Access_Fides(host, { Hermes });
}

export function Build_Request_Headers(baseHeaders = {}, fides = null) {
  const headers = { ...baseHeaders };
  const uaKey = "user-agent";
  const isUaSet = Object.keys(headers).some((key) => key.toLowerCase() === uaKey);
  if (fides?.userAgent && !isUaSet) {
    headers[uaKey] = fides.userAgent;
  }
  return headers;
}

async function Sync_Page_Fides(page, pageUrl, cookieJar, argus = null) {
  const runner = argus || Argus_Of(null);
  const adopted = await runner.Adopt_Page(page, pageUrl, { cookieJar });
  return { userAgent: adopted.userAgent || "", importedCount: adopted.importedCount || 0 };
}

export async function Solve_Waf_Fides(options = {}) {
  const { targetUrl = "", Hermes = null, Morpheus = null, Hades = null, signal = null } = options;
  if (!targetUrl || signal?.aborted || typeof Morpheus?.withPage !== "function" || typeof Hermes?.createCookieJar !== "function") {
    return { ok: false, fides: null };
  }
  const host = Resolve_Host_Name(targetUrl);
  if (!host) return { ok: false, fides: null };
  const argus = Argus_Of(Hermes);
  const solved = await argus.Ensure_Clearance({ url: targetUrl, Hermes, Morpheus, Hades, priority: "P3", kind: "gitnotice_mirror", signal });
  const fides = Read_Host_Fides(host, Hermes);
  if (!solved.ok) return { ok: false, fides };
  return { ok: true, fides, html: solved.html || "", url: solved.url || targetUrl };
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

export function Build_HTTP_Mirror_Url(node, targetUrl = "") {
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
    wafTargetUrl = "",
    allowMirror = true,
    signal = null
  } = options;

  if (!Hermes?.request || signal?.aborted) return { ok: false, status: 0, body: buffer ? null : "", headers: null };

  const host = Resolve_Host_Name(targetUrl);
  const fides = isLoopbackHost(targetUrl) ? null : Read_Host_Fides(host, Hermes);
  const isCookieReady = Boolean(fides?.cookieJar?.size > 0);
  const effectiveHeaders = Build_Request_Headers(headers, fides);

  const callHermes = async (url, reqHeaders, jar) => {
    if (signal?.aborted) return { success: false, status: 0, error: signal.reason || new Error("请求已取消") };
    const reqOpts = {
      headers: reqHeaders,
      timeout: timeoutMs,
      buffer,
      retries: 0
    };
    if (signal) reqOpts.signal = signal;
    if (stealth) reqOpts.stealth = stealth;
    if (profile) reqOpts.profile = profile;
    if (jar) reqOpts.cookieJar = jar;
    if (maxBodyBytes > 0) reqOpts.max_body_bytes = maxBodyBytes;
    return Hermes.request(url, reqOpts);
  };

  const tryDirect = async () => {
    const startedAt = Date.now();
    const res = await callHermes(targetUrl, effectiveHeaders, isCookieReady ? fides.cookieJar : null).catch(() => null);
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
    if (!allowMirror) return null;
    if (!isGithubHost(targetUrl) || isLoopbackHost(targetUrl)) return null;
    const nodes = Select_Mirror_Nodes({ DFC, PoseidonSpear, requireRawCap }).slice(0, maxMirrors);
    let lastStatus = 0;
    let lastHeaders = null;
    for (const node of nodes) {
      if (signal?.aborted) break;
      const mirrorUrl = Build_HTTP_Mirror_Url(node, targetUrl);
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
        lastStatus = 404;
        lastHeaders = res?.headers || null;
        continue;
      }
      Note_Mirror_Outcome(node.name, false, elapsedMs, res, PoseidonSpear);
    }
    if (lastStatus === 404) {
      return { ok: false, status: 404, body: buffer ? null : "", headers: lastHeaders };
    }
    return null;
  };

  const preferMirrors = allowMirror && await shouldPreferMirrors({ targetUrl, DFC, PoseidonSpear, Proteus, Hermes, requireRawCap });
  let mirrorFallback = null;
  if (preferMirrors) {
    const mirrorHit = await tryMirrors();
    if (mirrorHit?.ok) return mirrorHit;
    mirrorFallback = mirrorHit;
  }

  const directHit = await tryDirect();
  if (directHit.ok) {
    return { ok: true, status: directHit.status, body: directHit.body, headers: directHit.headers };
  }

  if (directHit.waf && Morpheus?.withPage && !signal?.aborted) {
    const solved = await Solve_Waf_Fides({ targetUrl: wafTargetUrl || targetUrl, Hermes, Morpheus, Hades, signal });
    if (solved.ok && solved.fides?.cookieJar && !signal?.aborted) {
      const retryHeaders = Build_Request_Headers(headers, solved.fides);
      const retryRes = await callHermes(targetUrl, retryHeaders, solved.fides.cookieJar).catch(() => null);
      if (isUsableTextResponse(retryRes) || (buffer && retryRes?.success && retryRes.status >= 200 && retryRes.status < 300)) {
        return { ok: true, status: retryRes.status, body: retryRes.body, headers: retryRes.headers };
      }
    }
  }

  if (!preferMirrors && allowMirror && directHit.status !== 404) {
    const mirrorHit = await tryMirrors();
    if (mirrorHit?.ok) return mirrorHit;
  }

  if (mirrorFallback?.status === 404) {
    return { ok: false, status: 404, body: mirrorFallback.body, headers: mirrorFallback.headers };
  }

  return { ok: false, status: directHit.status || 0, body: buffer ? null : "", headers: directHit.res?.headers || null };
}
