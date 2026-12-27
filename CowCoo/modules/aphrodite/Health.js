import { Aphrodite_Limits, Resolve_Aphrodite_Config } from "./Config.js";
import { Extract_Tag_Blocks } from "./Dom.js";
import { Argus } from "../argus/Argus.js";

const Core_CcTld_Reg = /(?:^|\.)([a-z0-9][a-z0-9-]*)\.(?:com?|net|org|gov|edu|ac)\.[a-z]{2}$/i;
const Core_Simple_Reg = /(?:^|\.)([a-z0-9][a-z0-9-]*)\.[a-z]{2,}$/i;
const Plain_Url_Reg = /https?:\/\/[^\s"'<>()]+/gi;

export function Canonical_Host(rawUrlOrHost) {
  if (!rawUrlOrHost) return "";
  const raw = String(rawUrlOrHost).trim();
  if (!raw) return "";
  let host = raw;
  try {
    if (/^https?:\/\//i.test(raw)) host = new URL(raw).hostname;
    else host = new URL(`https://${raw}`).hostname;
  } catch {
    host = raw.replace(/^https?:\/\//i, "").split("/")[0].split(":")[0];
  }
  return host.toLowerCase().replace(/^www\./, "");
}

export function Extract_Core_Domain(hostOrUrl) {
  const host = Canonical_Host(hostOrUrl);
  if (!host) return "";
  const ccMatch = Core_CcTld_Reg.exec(host);
  if (ccMatch) return ccMatch[1];
  const simpleMatch = Core_Simple_Reg.exec(host);
  return simpleMatch ? simpleMatch[1] : host;
}

export function Normalize_Domain_Origin(rawUrl) {
  if (!rawUrl) return "";
  try {
    const parsed = new URL(String(rawUrl).trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ""}`;
  } catch {
    return "";
  }
}

export function Is_Same_Site_Mirror(rawUrl, mirrorDomains = []) {
  const targetCore = Extract_Core_Domain(rawUrl);
  if (!targetCore || !Array.isArray(mirrorDomains) || mirrorDomains.length === 0) return false;
  for (const domain of mirrorDomains) {
    if (Extract_Core_Domain(domain) === targetCore) return true;
  }
  return false;
}

export function Swap_Origin(rawUrl, targetOrigin) {
  const origin = Normalize_Domain_Origin(targetOrigin);
  if (!origin || !rawUrl) return String(rawUrl || "");
  try {
    const parsed = new URL(String(rawUrl));
    return `${origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return String(rawUrl);
  }
}

export async function Sync_Browser_Fides(page, pageUrl, cookieJar, argus = null) {
  const runner = argus && typeof argus.Adopt_Page === "function" ? argus : Argus({});
  const adopted = await runner.Adopt_Page(page, pageUrl, { cookieJar });
  return { userAgent: adopted.userAgent || "", importedCount: adopted.importedCount || 0 };
}

export function Domain_Health_Tracker(options = {}) {
  const alpha = Number(options.alpha) || Aphrodite_Limits.Domain_Ewma_Alpha;
  const latencyRefMs = Number(options.latencyRefMs) || Aphrodite_Limits.Domain_Latency_Ref_Ms;
  const loadRef = Number(options.loadRef) || Aphrodite_Limits.Domain_Load_Ref;
  const loadWeight = Number(options.loadWeight) || Aphrodite_Limits.Domain_Load_Weight;
  const cooldownBaseMs = Number(options.cooldownBaseMs) || Aphrodite_Limits.Domain_Cooldown_Base_Ms;
  const cooldownMaxMs = Number(options.cooldownMaxMs) || Aphrodite_Limits.Domain_Cooldown_Max_Ms;
  const scoreJitter = options.scoreJitter ?? Aphrodite_Limits.Domain_Score_Jitter;
  const nowFn = typeof options.now === "function" ? options.now : () => Date.now();
  const stats = new Map();
  let activeHost = "";

  const ensureRecord = (domain) => {
    const key = Canonical_Host(domain);
    if (!key) return null;
    let rec = stats.get(key);
    if (!rec) {
      rec = {
        key,
        ewmaLatencyMs: 0,
        ewmaErrorRate: 0,
        samples: 0,
        inflight: 0,
        consecFail: 0,
        cooldownUntil: 0,
        halfOpenBusy: false,
        lastError: "",
        lastUpdatedAt: 0
      };
      stats.set(key, rec);
    }
    return rec;
  };

  const computeScore = (rec, currentTime) => {
    if (!rec || rec.samples === 0) return 0.5;
    const speed = 1 / (1 + rec.ewmaLatencyMs / latencyRefMs);
    const reliability = Math.max(0, 1 - rec.ewmaErrorRate);
    const load = 1 / (1 + (loadWeight * rec.inflight) / loadRef);
    let score = Math.max(0, Math.min(1, reliability * speed * load));
    if (rec.consecFail > 0 && rec.cooldownUntil > 0 && currentTime >= rec.cooldownUntil) {
      score *= 0.25;
    }
    return score;
  };

  const isCooling = (rec, currentTime) => Boolean(rec && rec.cooldownUntil > currentTime);

  const Acquire_Slot = (domain) => {
    const rec = ensureRecord(domain);
    if (!rec) return () => {};
    const currentTime = nowFn();
    const isHalfOpen = rec.consecFail > 0 && rec.cooldownUntil > 0 && currentTime >= rec.cooldownUntil;
    if (isHalfOpen) rec.halfOpenBusy = true;
    rec.inflight += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      rec.inflight = Math.max(0, rec.inflight - 1);
      if (isHalfOpen) rec.halfOpenBusy = false;
    };
  };

  const Mark_Success = (domain, latencyMs = 200) => {
    const rec = ensureRecord(domain);
    if (!rec) return;
    const ms = Math.max(1, Number(latencyMs) || 200);
    rec.ewmaLatencyMs = rec.samples === 0 ? ms : alpha * ms + (1 - alpha) * rec.ewmaLatencyMs;
    rec.ewmaErrorRate = rec.samples === 0 ? 0 : (1 - alpha) * rec.ewmaErrorRate;
    rec.samples += 1;
    rec.consecFail = 0;
    rec.cooldownUntil = 0;
    rec.halfOpenBusy = false;
    rec.lastError = "";
    rec.lastUpdatedAt = nowFn();
    activeHost = rec.key;
  };

  const Mark_Failure = (domain, errorMessage = "") => {
    const rec = ensureRecord(domain);
    if (!rec) return;
    const currentTime = nowFn();
    rec.ewmaErrorRate = rec.samples === 0 ? 1 : alpha * 1 + (1 - alpha) * rec.ewmaErrorRate;
    rec.samples += 1;
    rec.consecFail += 1;
    const tier = Math.min(rec.consecFail - 1, 3);
    const baseCool = Math.min(cooldownMaxMs, cooldownBaseMs * 2 ** tier);
    const jitter = baseCool * (Math.random() * 0.2);
    rec.cooldownUntil = currentTime + Math.round(baseCool + jitter);
    rec.lastError = String(errorMessage || "").slice(0, 120);
    rec.lastUpdatedAt = currentTime;
    if (activeHost === rec.key) activeHost = "";
  };

  const Mark_Rate_Limited = (domain, reason = "403/429") => {
    const rec = ensureRecord(domain);
    if (!rec) return;
    Mark_Failure(domain, reason);
    const currentTime = nowFn();
    const minCooldown = currentTime + cooldownBaseMs;
    if (rec.cooldownUntil < minCooldown) rec.cooldownUntil = minCooldown;
  };

  const Score_Of = (domain) => {
    const rec = stats.get(Canonical_Host(domain));
    return computeScore(rec, nowFn());
  };

  const Select_Domains = (domains, preferredUrl = "") => {
    const list = Array.from(new Set((domains || []).filter(Boolean)));
    const preferredHost = Canonical_Host(preferredUrl);
    const currentTime = nowFn();
    const available = [];
    const cooling = [];
    for (const domain of list) {
      const host = Canonical_Host(domain);
      const rec = stats.get(host);
      const prefRank = preferredHost && host === preferredHost ? 0 : 1;
      if (isCooling(rec, currentTime)) {
        cooling.push({ domain, cooldownUntil: rec.cooldownUntil, prefRank });
        continue;
      }
      if (rec?.halfOpenBusy) {
        cooling.push({ domain, cooldownUntil: currentTime + 60000, prefRank });
        continue;
      }
      const jitterOffset = scoreJitter > 0 ? (Math.random() - 0.5) * scoreJitter : 0;
      const base = computeScore(rec, currentTime);
      const prefBonus = preferredHost && host === preferredHost ? 0.05 : 0;
      const stickyBonus = activeHost && host === activeHost ? 0.03 : 0;
      available.push({ domain, sortScore: base + prefBonus + stickyBonus + jitterOffset });
    }
    available.sort((left, right) => right.sortScore - left.sortScore);
    cooling.sort((left, right) => left.prefRank - right.prefRank || left.cooldownUntil - right.cooldownUntil);
    return [...available.map((item) => item.domain), ...cooling.map((item) => item.domain)];
  };

  const Promote_Domain = (domains, chosenDomain) => {
    const list = Array.from(new Set((domains || []).filter(Boolean)));
    if (!chosenDomain) return Select_Domains(list);
    const chosenHost = Canonical_Host(chosenDomain);
    const matched = list.find((item) => Canonical_Host(item) === chosenHost) || chosenDomain;
    const rest = Select_Domains(list.filter((item) => Canonical_Host(item) !== chosenHost));
    return [matched, ...rest];
  };

  return {
    Acquire_Slot,
    Mark_Success,
    Mark_Failure,
    Mark_Rate_Limited,
    Score_Of,
    Select_Domains,
    Promote_Domain,
    Active_Host: () => activeHost
  };
}

export function Parse_Discovered_Domains(html, staticDomains = []) {
  if (!html) return [];
  const coreSet = new Set(staticDomains.map(Extract_Core_Domain).filter(Boolean));
  if (coreSet.size === 0) return [];
  const found = [];
  const seen = new Set();

  const collectCandidate = (raw) => {
    const origin = Normalize_Domain_Origin(raw);
    if (!origin || seen.has(origin)) return;
    const core = Extract_Core_Domain(origin);
    if (!core || !coreSet.has(core)) return;
    seen.add(origin);
    found.push(origin);
  };

  for (const anchor of Extract_Tag_Blocks(html, "a")) {
    if (anchor.attrs.href) collectCandidate(anchor.attrs.href);
  }
  const matches = String(html).match(Plain_Url_Reg) || [];
  for (const url of matches) collectCandidate(url);
  return found;
}

export function Domain_Pool(options = {}) {
  const cfg = Resolve_Aphrodite_Config(options.config ? { Aphrodite: options.config } : {});
  const nowFn = typeof options.now === "function" ? options.now : () => Date.now();
  const ttlMs = Number(options.ttlMs) || cfg.Domain_Pool_TTL_Ms;
  const retryCooldownMs = Number(options.retryCooldownMs) || cfg.Domain_Refresh_Cooldown_Ms;
  const forcedMinGapMs = Number(options.forcedMinGapMs) || cfg.Forced_Refresh_Min_Gap_Ms || 30000;

  let cachedDomains = [...cfg.domains];
  let lastRefreshAt = 0;
  let lastAttemptAt = 0;
  let pendingRefresh = null;

  const Refresh = async (Hermes, force = false) => {
    const currentTime = nowFn();
    if (!force && lastRefreshAt > 0 && currentTime - lastRefreshAt < ttlMs) return cachedDomains;
    if (!force && lastAttemptAt > 0 && currentTime - lastAttemptAt < retryCooldownMs) return cachedDomains;
    if (force && lastAttemptAt > 0 && currentTime - lastAttemptAt < forcedMinGapMs) return cachedDomains;
    if (!Hermes || typeof Hermes.request !== "function" || !cfg.publisherUrl) return cachedDomains;
    if (pendingRefresh) return pendingRefresh;

    lastAttemptAt = currentTime;
    pendingRefresh = (async () => {
      try {
        const res = await Hermes.request(cfg.publisherUrl, {
          timeout: cfg.Request_Timeout_Ms,
          stealth: "chrome",
          stealthAccept: "document",
          profile: "browser-modern",
          retries: 1,
          skipGate: true,
          maxBodyBytes: cfg.Max_Html_Bytes
        });
        if (res?.success && res.status >= 200 && res.status < 300 && res.body) {
          const discovered = Parse_Discovered_Domains(res.body, cfg.domains);
          if (discovered.length > 0) {
            cachedDomains = Array.from(new Set([...cfg.domains, ...discovered]));
            lastRefreshAt = nowFn();
          }
        }
      } catch {} finally {
        pendingRefresh = null;
      }
      return cachedDomains;
    })();
    return pendingRefresh;
  };

  const Discover_Fresh = async (Hermes, triedDomains = []) => {
    const triedHosts = new Set((triedDomains || []).map(Canonical_Host).filter(Boolean));
    const latest = await Refresh(Hermes, true);
    return latest.filter((domain) => !triedHosts.has(Canonical_Host(domain)));
  };

  const Get_Domains = async (Hermes = null) => {
    const currentTime = nowFn();
    if (Hermes && (lastRefreshAt === 0 || currentTime - lastRefreshAt >= ttlMs)) {
      return await Refresh(Hermes, false);
    }
    return cachedDomains;
  };

  return {
    Refresh,
    Discover_Fresh,
    Get_Domains,
    getSnapshot: () => ({
      domains: [...cachedDomains],
      lastRefreshAt,
      lastAttemptAt,
      publisherUrl: cfg.publisherUrl
    })
  };
}

export async function Probe_Domains({ domains = [], Hermes = null, health = null, timeoutMs = 0, connectTimeoutMs = 0 }) {
  if (!Hermes || typeof Hermes.request !== "function") return [];
  const unique = Array.from(new Set((domains || []).filter(Boolean)));
  const limitMs = Number(timeoutMs) || Aphrodite_Limits.Domain_Probe_Timeout_Ms;
  const connectMs = Number(connectTimeoutMs) || Aphrodite_Limits.Domain_Probe_Connect_Timeout_Ms;
  await Promise.all(
    unique.map(async (domain) => {
      const startedAt = Date.now();
      try {
        const res = await Hermes.request(`${String(domain).replace(/\/+$/, "")}/`, {
          timeout: limitMs,
          connectTimeout: connectMs,
          stealth: "chrome",
          stealthAccept: "document",
          profile: "browser-modern",
          retries: 0,
          skipGate: true,
          maxBodyBytes: Aphrodite_Limits.Domain_Probe_Max_Bytes
        });
        if (res?.status === 403 || res?.status === 429) {
          health?.Mark_Rate_Limited(domain, `HTTP ${res.status}`);
        } else if (res?.success && res.status > 0 && res.status < 500) {
          health?.Mark_Success(domain, Date.now() - startedAt);
        } else {
          health?.Mark_Failure(domain, res?.error?.message || `HTTP ${res?.status || 0}`);
        }
      } catch (err) {
        health?.Mark_Failure(domain, err?.message || "probe error");
      }
    })
  );
  return unique;
}

export async function Rotate_Domain_Execution({
  domains = [],
  preferredUrl = "",
  attempt,
  health = null,
  pool = null,
  Hermes = null,
  defaultReason = "全部镜像线路都未能取得有效响应"
}) {
  if (typeof attempt !== "function") {
    return { ok: false, domain: "", reason: defaultReason };
  }
  const ordered = health ? health.Select_Domains(domains, preferredUrl) : Array.from(new Set((domains || []).filter(Boolean)));
  const triedHosts = new Set();
  let lastReason = defaultReason;

  const tryDomain = async (domain) => {
    const host = Canonical_Host(domain);
    if (!domain || triedHosts.has(host)) return null;
    triedHosts.add(host);
    const release = health ? health.Acquire_Slot(domain) : () => {};
    const startedAt = Date.now();
    try {
      const outcome = await attempt(domain);
      const elapsed = Math.max(1, Date.now() - startedAt);
      if (outcome?.ok) {
        health?.Mark_Success(domain, elapsed);
        return { ...outcome, ok: true, domain };
      }
      if (outcome?.rateLimited) {
        health?.Mark_Rate_Limited(domain, outcome?.reason || "403/429");
      } else if (!outcome?.clientError) {
        health?.Mark_Failure(domain, outcome?.reason || "unreachable");
      }
      if (outcome?.reason) lastReason = outcome.reason;
      return null;
    } catch (err) {
      health?.Mark_Failure(domain, err?.message || "error");
      if (err?.message) lastReason = err.message;
      return null;
    } finally {
      release();
    }
  };

  for (const domain of ordered) {
    const hit = await tryDomain(domain);
    if (hit) return hit;
  }

  if (pool && Hermes && typeof pool.Discover_Fresh === "function") {
    const freshDomains = await pool.Discover_Fresh(Hermes, ordered);
    for (const domain of freshDomains) {
      const hit = await tryDomain(domain);
      if (hit) return hit;
    }
  }

  return { ok: false, domain: "", reason: lastReason };
}
