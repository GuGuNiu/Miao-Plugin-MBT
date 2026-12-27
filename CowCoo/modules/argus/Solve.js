import { Host_Of, Proxy_Key } from "./Vault.js";
import { Eigisu_Field } from "./Eigisu.js";
import { Normalize_Evidence } from "./Evidence.js";

export const Day_Key = (ms = Date.now()) => {
  const date = new Date(ms);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

export function Day_Key_List(days = 7, now = Date.now()) {
  const count = Math.max(1, Math.floor(Number(days) || 7));
  const base = new Date(now);
  base.setHours(12, 0, 0, 0);
  const list = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(base);
    date.setDate(base.getDate() - offset);
    list.push(Day_Key(date.getTime()));
  }
  return list;
}

const Map_Clearance_Code = (res = {}, now = Date.now()) => {
  const reason = String(res?.reason || "solve_failed");
  if (reason === "aborted") return { ok: false, code: "aborted", reason };
  if (reason === "cooldown" || reason === "route_mismatch") {
    const retryAfterMs = Math.max(0, Number(res?.cooldownUntil || 0) - now);
    return { ok: false, code: "forbidden", reason, retryAfterMs };
  }
  if (reason === "no_browser" || reason === "disabled") return { ok: false, code: "unsupported", reason };
  return { ok: false, code: "failed", reason };
};

export function Create_Solver(options = {}) {
  const {
    Clearance = null,
    Proof = null,
    Visual = null,
    Record = null,
    nowMs = Date.now,
    defaultMorpheus = null,
    defaultHades = null,
    defaultHermes = null,
    defaultGetAgent = null
  } = options;
  const pending = new Map();
  const record = async (entry) => {
    if (typeof Record !== "function") return;
    try {
      await Record(entry);
    } catch {}
  };
  const Solve_Clearance = async (ticket = {}) => {
    if (typeof Clearance !== "function") return { ok: false, code: "unsupported", reason: "no_clearance_engine", engine: "clearance", durationMs: 0 };
    const startedAt = nowMs();
    const res = await Clearance({ ...ticket, Morpheus: ticket.Morpheus || defaultMorpheus, Hades: ticket.Hades || defaultHades, Hermes: ticket.Hermes || defaultHermes });
    const durationMs = Math.max(0, nowMs() - startedAt);
    const at = nowMs();
    if (res?.ok) {
      const reused = Boolean(res.reused);
      if (!reused) await record({ solved: true, failed: false, ms: durationMs, at, provider: "clearance", reason: "solved", type: String(res?.type || "unknown") });
      return {
        ok: true,
        code: "solved",
        reason: reused ? "reused" : "solved",
        engine: "clearance",
        reused,
        durationMs,
        fides: res.fides || null,
        userAgent: res.userAgent || "",
        cookies: Array.isArray(res.cookies) ? res.cookies.slice() : [],
        html: res.html || "",
        url: res.url || ticket.url || "",
        slider: res.slider || null,
        evidence: Normalize_Evidence(res.evidence)
      };
    }
    const mapped = Map_Clearance_Code(res, nowMs());
    if (mapped.code !== "aborted") await record({ solved: false, failed: true, ms: durationMs, at, provider: "clearance", reason: mapped.reason, type: String(res?.type || "unknown") });
    return {
      ...mapped,
      engine: "clearance",
      durationMs,
      fides: res?.fides || null,
      cooldownUntil: Number(res?.cooldownUntil) || 0,
      evidence: Normalize_Evidence(res?.evidence)
    };
  };
  const Solve_Proof_Ticket = async (ticket = {}) => {
    const provider = String(ticket.provider || "eigisu");
    const params = ticket.params && typeof ticket.params === "object" ? ticket.params : {};
    const host = Host_Of(ticket.url || ticket.host || "");
    const proxyKey = ticket.proxyKey || Proxy_Key(ticket.proxy && !ticket.proxy.direct ? ticket.proxy : null);
    const identity = String(ticket.identityKey || ticket.identity || "");
    const challengeKey = String(params.challenge || params.challengeId || ticket.challenge || "");
    const version = ticket.version ?? (params.challengeId || params[Eigisu_Field.Id] ? 4 : 3);
    const key = String(ticket.singleFlightKey || `${host}|${proxyKey}|${identity}|${provider}|${version}|${challengeKey}`);
    if (pending.has(key)) return await pending.get(key);
    const task = (async () => {
      const startedAt = nowMs();
      if (typeof Proof !== "function") return { ok: false, code: "unsupported", reason: "no_proof_engine", engine: "proof", durationMs: 0 };
      let res = null;
      for (let round = 1; round <= 2; round += 1) {
        try {
          res = await Proof(
            { ...ticket, provider, params, version, proxy: ticket.proxy ?? undefined, proxyKey, host },
            {
              Morpheus: ticket.Morpheus || defaultMorpheus,
              Hades: ticket.Hades || defaultHades,
              Hermes: ticket.Hermes || defaultHermes,
              getAgent: ticket.getAgent || defaultGetAgent,
              Agent: ticket.Agent || null,
              signal: ticket.signal || null
            }
          );
        } catch (err) {
          res = { ok: false, code: err?.name === "AbortError" ? "aborted" : "failed", reason: String(err?.code || err?.message || "proof_failed") };
        }
        const roundCode = String(res?.code || (res?.ok ? "solved" : "failed"));
        if (roundCode !== "continue" || ticket.signal?.aborted) break;
      }
      const durationMs = Math.max(0, nowMs() - startedAt);
      const rawCode = String(res?.code || (res?.ok ? "solved" : "failed"));
      const code = rawCode === "continue" ? "failed" : rawCode;
      const reason = rawCode === "continue" ? "continue_exhausted" : String(res?.reason || rawCode);
      const at = nowMs();
      if (code !== "aborted") {
        const baseType = String(res?.challengeType || ticket.riskType || params.riskType || params[Eigisu_Field.Type] || "unknown");
        const versionTag = Number(version) === 4 ? 4 : 3;
        await record({ solved: code === "solved", failed: code !== "solved", ms: durationMs, at, provider, reason: code === "solved" ? "solved" : reason, type: `${versionTag}:${baseType}` });
      }
      if (code === "solved" && res?.ok) {
        return { ok: true, code: "solved", reason: "solved", engine: "proof", durationMs, proof: res.proof || null, provider, evidence: Normalize_Evidence(res.evidence) };
      }
      return {
        ok: false,
        code: ["failed", "forbidden", "unsupported", "aborted"].includes(code) ? code : "failed",
        reason,
        engine: "proof",
        durationMs,
        provider,
        retryAfterMs: Number(res?.retryAfterMs) || 0,
        evidence: Normalize_Evidence(res?.evidence)
      };
    })();
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  };
  const Solve_Visual_Ticket = async (ticket = {}) => {
    const provider = String(ticket.provider || "magpie");
    const host = Host_Of(ticket.url || ticket.host || "");
    const proxyKey = ticket.proxyKey || Proxy_Key(ticket.proxy && !ticket.proxy.direct ? ticket.proxy : null);
    const identity = String(ticket.identityKey || ticket.identity || "");
    const kind = String(ticket.params?.kind || ticket.challengeKind || "turnstile");
    const key = String(ticket.singleFlightKey || `${host}|${proxyKey}|${identity}|visual|${kind}`);
    if (pending.has(key)) return await pending.get(key);
    const task = (async () => {
      const startedAt = nowMs();
      if (typeof Visual !== "function") return { ok: false, code: "unsupported", reason: "no_visual_engine", engine: "visual", durationMs: 0 };
      let res = null;
      try {
        res = await Visual({ ...ticket, provider, kindName: "argus_visual" }, { Morpheus: ticket.Morpheus || defaultMorpheus, Hades: ticket.Hades || defaultHades, signal: ticket.signal || null });
      } catch (err) {
        res = { ok: false, code: err?.name === "AbortError" ? "aborted" : "failed", reason: String(err?.code || err?.message || "visual_failed") };
      }
      const durationMs = Math.max(0, nowMs() - startedAt);
      const code = String(res?.code || (res?.ok ? "solved" : "failed"));
      const at = nowMs();
      const resolvedProvider = String(res?.provider || provider);
      if (code !== "aborted") await record({ solved: code === "solved", failed: code !== "solved", ms: durationMs, at, provider: resolvedProvider, reason: code === "solved" ? "solved" : String(res?.reason || code), type: kind });
      if (code === "solved" && res?.ok) {
        return { ok: true, code: "solved", reason: "solved", engine: "visual", durationMs, provider: resolvedProvider, data: res.data || null, clicked: res.clicked === true, point: res.point || null, evidence: Normalize_Evidence(res.evidence) };
      }
      return {
        ok: false,
        code: ["failed", "forbidden", "unsupported", "aborted"].includes(code) ? code : "failed",
        reason: String(res?.reason || code),
        engine: "visual",
        durationMs,
        provider: resolvedProvider,
        retryAfterMs: Number(res?.retryAfterMs) || 0,
        evidence: Normalize_Evidence(res?.evidence)
      };
    })();
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  };
  const Solve = async (ticket = {}) => {
    const kind = String(ticket.kind || (ticket.params ? "proof" : "clearance"));
    if (kind === "proof") return await Solve_Proof_Ticket(ticket);
    if (kind === "visual") return await Solve_Visual_Ticket(ticket);
    return await Solve_Clearance(ticket);
  };
  return { Solve, pending };
}

export default { Create_Solver, Day_Key, Day_Key_List };
