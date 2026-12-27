import { Unseal_Text } from "../infra/Calypso.js";

const Quota_State_Symbol = Symbol.for("Yz.CowCoo.MBT.GitNotice.QuotaLedger.v1");
const Cache_TTL_Ms = 5 * 60 * 1000;
const Cooldown_Ms = 10 * 60 * 1000;
const Max_Inline_Wait_Ms = 3000;
const Host_Entry_Max = 200;
const Cache_Entry_Max = 500;
const Cooldown_KV_Prefix = "gn:cooldown:";

const Host_Quota_Table = {
  [Unseal_Text(["MJfE6grf", "wt87N40A", "FIcqsA"])]: { limit: 60, windowMs: 60 * 60 * 1000, minIntervalMs: 1200 },
  [Unseal_Text(["zWoJAe-P", "UKCTTpE5"])]: { limit: 500, windowMs: 60 * 1000, minIntervalMs: 200 },
  [Unseal_Text(["as2NLqU0", "95JJrOM"])]: { limit: 60, windowMs: 60 * 1000, minIntervalMs: 1000 },
  [Unseal_Text(["oAe2fqrp", "kb_CucwA", "Nfj1B_I"])]: { limit: 60, windowMs: 60 * 1000, minIntervalMs: 1000 }
};

const Quota_Default = { limit: 60, windowMs: 60 * 1000, minIntervalMs: 800 };

const Sleep_Ms = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function Persist_Cooldown(hostKey, cooldownUntil) {
  const store = Read_State().store;
  if (!store || !hostKey) return;
  const until = Number(cooldownUntil) || 0;
  const now = Date.now();
  if (until <= now) return;
  if (typeof store.KV_Set === "function") {
    void store.KV_Set(Cooldown_KV_Prefix + hostKey, String(until), { expiresAt: until }).catch(() => {});
  }
}

export async function Attach_Store(store = null) {
  Read_State().store = store;
  if (!store) return;
  const now = Date.now();
  if (typeof store.KV_List_Prefix === "function") {
    const kvRows = await store.KV_List_Prefix(Cooldown_KV_Prefix, now).catch(() => []);
    for (const row of kvRows || []) {
      const hostKey = String(row.kv_key ?? "").slice(Cooldown_KV_Prefix.length);
      if (!hostKey) continue;
      const until = Number(row.value_text) || Number(row.expires_at) || 0;
      if (until > now) {
        const hostState = Read_Host_State(hostKey);
        hostState.cooldownUntil = Math.max(hostState.cooldownUntil, until);
      }
    }
  }
  if (typeof store.Gn_Runtime_All === "function") {
    const rows = await store.Gn_Runtime_All().catch(() => []);
    for (const row of rows || []) {
      const repoKey = String(row.repo_key ?? row.repoKey ?? "");
      if (!repoKey.startsWith("host:")) continue;
      const until = Number(row.next_poll_at) || 0;
      if (until > now) {
        const hostKey = repoKey.slice(5);
        const hostState = Read_Host_State(hostKey);
        hostState.cooldownUntil = Math.max(hostState.cooldownUntil, until);
        Persist_Cooldown(hostKey, hostState.cooldownUntil);
      }
    }
  }
}

function Read_State() {
  const existing = globalThis[Quota_State_Symbol];
  if (existing) return existing;
  const created = { hosts: new Map(), cache: new Map(), store: null };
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
  if (existing) return existing;
  while (state.hosts.size >= Host_Entry_Max) {
    const oldest = state.hosts.keys().next().value;
    if (oldest === undefined) break;
    state.hosts.delete(oldest);
  }
  const created = { hits: [], lastAt: 0, cooldownUntil: 0 };
  state.hosts.set(hostKey, created);
  return created;
}

export function Read_Cached_Payload(cacheKey = "") {
  if (!cacheKey) return null;
  const cache = Read_State().cache;
  const entry = cache.get(cacheKey);
  if (!entry) return null;
  if (entry.expireAt <= Date.now()) {
    cache.delete(cacheKey);
    return null;
  }
  return entry.value;
}

export function Write_Cached_Payload(cacheKey = "", value = null) {
  if (!cacheKey) return;
  const cache = Read_State().cache;
  const now = Date.now();
  if (cache.has(cacheKey)) cache.delete(cacheKey);
  else if (cache.size >= Cache_Entry_Max) {
    for (const [entryKey, item] of cache.entries()) {
      if (item.expireAt <= now) cache.delete(entryKey);
    }
    while (cache.size >= Cache_Entry_Max) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }
  cache.set(cacheKey, { value, expireAt: now + Cache_TTL_Ms });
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

  const doneAt = Date.now();
  hostState.hits.push(doneAt);
  hostState.lastAt = doneAt;
  return { allowed: true, reason: "ok", waitMs: 0 };
}

export function Note_Request_Outcome(targetUrl = "", status = 0, headers = null) {
  const hostKey = Resolve_Host_Key(targetUrl);
  const hostState = Read_Host_State(hostKey);
  const remaining = Number(headers?.get?.("x-ratelimit-remaining") ?? NaN);
  const resetAt = Number(headers?.get?.("x-ratelimit-reset") ?? NaN) * 1000;
  const now = Date.now();

  if (status === 403 || status === 429) {
    hostState.cooldownUntil = Math.max(now + Cooldown_Ms, Number.isFinite(resetAt) ? resetAt : 0);
    Persist_Cooldown(hostKey, hostState.cooldownUntil);
    return;
  }

  if (Number.isFinite(remaining) && remaining <= 0 && Number.isFinite(resetAt) && resetAt > now) {
    hostState.cooldownUntil = resetAt;
    Persist_Cooldown(hostKey, hostState.cooldownUntil);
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
