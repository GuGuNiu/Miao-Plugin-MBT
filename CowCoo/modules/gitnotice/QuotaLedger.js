import { Unseal_Text } from "../infra/Calypso.js";

const Quota_State_Symbol = Symbol.for("Yz.CowCoo.MBT.GitNotice.QuotaLedger.v1");
const Cache_Ttl_Ms = 5 * 60 * 1000;
const Cooldown_Ms = 10 * 60 * 1000;
const Max_Inline_Wait_Ms = 3000;

const Host_Quota_Table = {
  [Unseal_Text(["MJfE6grf", "wt87N40A", "FIcqsA"])]: { limit: 60, windowMs: 60 * 60 * 1000, minIntervalMs: 1200 },
  [Unseal_Text(["zWoJAe-P", "UKCTTpE5"])]: { limit: 500, windowMs: 60 * 1000, minIntervalMs: 200 },
  [Unseal_Text(["as2NLqU0", "95JJrOM"])]: { limit: 60, windowMs: 60 * 1000, minIntervalMs: 1000 },
  [Unseal_Text(["oAe2fqrp", "kb_CucwA", "Nfj1B_I"])]: { limit: 60, windowMs: 60 * 1000, minIntervalMs: 1000 }
};

const Quota_Default = { limit: 60, windowMs: 60 * 1000, minIntervalMs: 800 };

const Sleep_Ms = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let attachedStore = null;

function Persist_Host(hostKey, hostState) {
  if (!attachedStore || !hostKey) return;
  void attachedStore
    .Gn_Runtime_Save({
      repoKey: "host:" + hostKey,
      nextPollAt: Number(hostState.cooldownUntil) || 0,
      lastSuccessAt: Number(hostState.lastAt) || 0,
      etag: JSON.stringify({ hits: hostState.hits || [] })
    })
    .catch(() => {});
}

export async function Attach_Store(store = null) {
  attachedStore = store;
  if (!store) return;
  const rows = await store.Gn_Runtime_All().catch(() => []);
  for (const row of rows || []) {
    const repoKey = String(row.repo_key ?? row.repoKey ?? "");
    if (!repoKey.startsWith("host:")) continue;
    const hostState = Read_Host_State(repoKey.slice(5));
    try {
      const parsed = JSON.parse(row.etag || "{}");
      hostState.hits = Array.isArray(parsed?.hits) ? parsed.hits.map(Number).filter(Number.isFinite) : [];
    } catch {
      hostState.hits = [];
    }
    hostState.lastAt = Number(row.last_success_at) || 0;
    hostState.cooldownUntil = Number(row.next_poll_at) || 0;
  }
}

function Read_State() {
  const existing = globalThis[Quota_State_Symbol];
  if (existing) {
    return existing;
  }
  const created = { hosts: new Map(), cache: new Map() };
  globalThis[Quota_State_Symbol] = created;
  return created;
}

function Resolve_Quota_Profile(targetUrl = "") {
  try {
    const host = new URL(targetUrl).host;
    return Host_Quota_Table[host] ?? Quota_Default;
  } catch {
    return Quota_Default;
  }
}

function Resolve_Host_Key(targetUrl = "") {
  try {
    return new URL(targetUrl).host;
  } catch {
    return "invalid";
  }
}

function Read_Host_State(hostKey) {
  const state = Read_State();
  const existing = state.hosts.get(hostKey);
  if (existing) {
    return existing;
  }
  const created = { hits: [], lastAt: 0, cooldownUntil: 0 };
  state.hosts.set(hostKey, created);
  return created;
}

export function Read_Cached_Payload(cacheKey = "") {
  if (!cacheKey) return null;
  const entry = Read_State().cache.get(cacheKey);
  if (!entry) {
    return null;
  }
  return entry.expireAt > Date.now() ? entry.value : null;
}

export function Write_Cached_Payload(cacheKey = "", value = null) {
  if (!cacheKey) return;
  Read_State().cache.set(cacheKey, { value, expireAt: Date.now() + Cache_Ttl_Ms });
}

export async function Acquire_Request_Slot(targetUrl = "") {
  const profile = Resolve_Quota_Profile(targetUrl);
  const hostState = Read_Host_State(Resolve_Host_Key(targetUrl));
  const now = Date.now();

  if (hostState.cooldownUntil > now) {
    return { allowed: false, reason: "cooldown", waitMs: hostState.cooldownUntil - now };
  }

  hostState.hits = hostState.hits.filter((stamp) => now - stamp < profile.windowMs);
  if (hostState.hits.length >= profile.limit) {
    return { allowed: false, reason: "quota", waitMs: profile.windowMs - (now - hostState.hits[0]) };
  }

  const gap = now - hostState.lastAt;
  if (gap < profile.minIntervalMs) {
    const waitMs = profile.minIntervalMs - gap;
    if (waitMs > Max_Inline_Wait_Ms) {
      return { allowed: false, reason: "interval", waitMs };
    }
    await Sleep_Ms(waitMs);
  }

  hostState.hits.push(Date.now());
  hostState.lastAt = Date.now();
  Persist_Host(Resolve_Host_Key(targetUrl), hostState);
  return { allowed: true, reason: "ok", waitMs: 0 };
}

export function Note_Request_Outcome(targetUrl = "", status = 0, headers = null) {
  const hostState = Read_Host_State(Resolve_Host_Key(targetUrl));
  const remaining = Number(headers?.get?.("x-ratelimit-remaining") ?? NaN);
  const resetAt = Number(headers?.get?.("x-ratelimit-reset") ?? NaN) * 1000;
  const now = Date.now();

  const hostKey = Resolve_Host_Key(targetUrl);

  if (status === 403 || status === 429) {
    hostState.cooldownUntil = Math.max(now + Cooldown_Ms, Number.isFinite(resetAt) ? resetAt : 0);
    Persist_Host(hostKey, hostState);
    return;
  }

  if (Number.isFinite(remaining) && remaining <= 0 && Number.isFinite(resetAt) && resetAt > now) {
    hostState.cooldownUntil = resetAt;
    Persist_Host(hostKey, hostState);
  }
}

export function Reset_Quota_State() {
  const state = Read_State();
  state.hosts.clear();
  state.cache.clear();
}

export default {
  Acquire_Request_Slot,
  Note_Request_Outcome,
  Read_Cached_Payload,
  Write_Cached_Payload,
  Attach_Store,
  Reset_Quota_State
};
