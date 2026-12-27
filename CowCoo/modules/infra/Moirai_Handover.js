export function MoiraiHandover(ctx = {}) {
  const { Moirai = null, nowFn = Date.now } = ctx;
  const Handover_Slot = "handover";
  const Allowed_Kinds = new Set(["gitnotice", "tyche_push", "tyche_prewarm", "plutus_push", "plutus_refresh", "kairos_push", "kairos_poll"]);
  const Default_TTL_Ms = 10 * 60 * 1000;
  const Max_Item_Bytes = 256 * 1024;
  const Max_Total_Bytes = 1024 * 1024;
  const Forbidden_Keys = new Set(["__proto__", "constructor", "prototype"]);

  const Now_Ms = () => {
    try {
      const value = Number(nowFn());
      return Number.isFinite(value) ? value : Date.now();
    } catch {
      return Date.now();
    }
  };

  const Current_Gen = () => {
    try {
      const gen = Number(Moirai?.currentGen);
      return Number.isFinite(gen) ? gen : 0;
    } catch {
      return 0;
    }
  };

  const Empty_State = () => ({
    phase: "idle",
    gen: 0,
    epoch: 0,
    beganAt: 0,
    endedAt: 0,
    items: [],
    stats: { parked: 0, taken: 0, rejected: 0, expired: 0, dropped: 0 }
  });

  const Read_State = () => {
    const slot = Moirai?.slot?.(Handover_Slot) ?? null;
    if (slot && typeof slot === "object" && Array.isArray(slot.items) && slot.stats && typeof slot.stats === "object") {
      for (const key of Object.keys(Empty_State().stats)) {
        if (!Number.isFinite(Number(slot.stats[key]))) slot.stats[key] = 0;
      }
      return slot;
    }
    const next = Empty_State();
    try {
      Moirai?.setSlot?.(Handover_Slot, next);
    } catch {}
    return next;
  };

  const Normalize_Plain = (value, seen) => {
    if (value === null) return null;
    const typeName = typeof value;
    if (typeName === "string" || typeName === "boolean") return value;
    if (typeName === "number") {
      if (!Number.isFinite(value)) throw new Error("non_finite_number");
      return value;
    }
    if (typeName !== "object") throw new Error("non_plain_value");
    if (seen.has(value)) throw new Error("cycle");
    seen.add(value);
    try {
      if (Array.isArray(value)) {
        const out = [];
        for (const item of value) out.push(Normalize_Plain(item, seen));
        return out;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) throw new Error("non_plain_object");
      const out = {};
      for (const key of Object.keys(value)) {
        if (Forbidden_Keys.has(key)) throw new Error("forbidden_key");
        const item = value[key];
        if (item === undefined) continue;
        out[key] = Normalize_Plain(item, seen);
      }
      return out;
    } finally {
      seen.delete(value);
    }
  };

  const Prune_Expired = (state, now) => {
    const kept = [];
    for (const item of state.items) {
      if (Number(item?.expiresAt) > now) kept.push(item);
      else state.stats.expired += 1;
    }
    state.items = kept;
  };

  const begin = (isReload = false) => {
    const state = Read_State();
    const now = Now_Ms();
    const gen = Current_Gen();
    if (isReload) {
      if (state.phase === "parking" && state.gen === gen) return { ok: true, phase: state.phase, epoch: state.epoch };
      if (state.phase !== "parking") state.items = [];
      state.epoch = (Number(state.epoch) || 0) + 1;
      state.phase = "parking";
      state.gen = gen;
      state.beganAt = now;
      state.endedAt = 0;
      Prune_Expired(state, now);
      return { ok: true, phase: state.phase, epoch: state.epoch };
    }
    state.epoch = (Number(state.epoch) || 0) + 1;
    state.phase = "shutdown";
    state.gen = gen;
    state.beganAt = now;
    state.endedAt = 0;
    state.items = [];
    return { ok: true, phase: state.phase, epoch: state.epoch };
  };

  const finish = () => {
    const state = Read_State();
    if (state.phase !== "parking") return { ok: true, phase: state.phase };
    state.phase = "settled";
    state.endedAt = Now_Ms();
    Prune_Expired(state, state.endedAt);
    return { ok: true, phase: state.phase };
  };

  const isParking = () => {
    const state = Read_State();
    return state.phase === "parking" && state.gen === Current_Gen();
  };

  const isResumed = () => Read_State().phase === "parking";

  const park = (kind, key, payload, options = {}) => {
    const state = Read_State();
    const now = Now_Ms();
    if (!(state.phase === "parking" && state.gen === Current_Gen())) {
      state.stats.rejected += 1;
      return { ok: false, reason: "not_parking" };
    }
    if (!Allowed_Kinds.has(kind)) {
      state.stats.rejected += 1;
      return { ok: false, reason: "unknown_kind" };
    }
    if (typeof key !== "string" || !key.trim()) {
      state.stats.rejected += 1;
      return { ok: false, reason: "missing_key" };
    }
    let normalized = null;
    try {
      normalized = Normalize_Plain(payload ?? {}, new Set());
    } catch (err) {
      state.stats.rejected += 1;
      return { ok: false, reason: "invalid_payload", detail: String(err?.message ?? err) };
    }
    let cloned = null;
    try {
      cloned = typeof structuredClone === "function" ? structuredClone(normalized) : JSON.parse(JSON.stringify(normalized));
    } catch {
      state.stats.rejected += 1;
      return { ok: false, reason: "invalid_payload" };
    }
    let bytes = 0;
    try {
      bytes = Buffer.byteLength(JSON.stringify(cloned), "utf8");
    } catch {
      state.stats.rejected += 1;
      return { ok: false, reason: "invalid_payload" };
    }
    if (bytes > Max_Item_Bytes) {
      state.stats.rejected += 1;
      return { ok: false, reason: "item_too_large", bytes };
    }
    const ttlMs = Math.max(1000, Number(options?.ttlMs ?? Default_TTL_Ms) || Default_TTL_Ms);
    const replace = options?.replace !== false;
    Prune_Expired(state, now);
    const existingIndex = state.items.findIndex((item) => item?.kind === kind && item?.key === key && item?.epoch === state.epoch);
    if (existingIndex >= 0 && !replace) {
      state.stats.rejected += 1;
      return { ok: false, reason: "duplicate" };
    }
    let otherBytes = 0;
    for (let index = 0; index < state.items.length; index += 1) {
      if (index === existingIndex) continue;
      otherBytes += Number(state.items[index]?.bytes) || 0;
    }
    if (otherBytes + bytes > Max_Total_Bytes) {
      state.stats.rejected += 1;
      return { ok: false, reason: "capacity" };
    }
    const entry = { kind, key, epoch: state.epoch, gen: Current_Gen(), parkedAt: now, expiresAt: now + ttlMs, bytes, payload: cloned };
    if (existingIndex >= 0) state.items[existingIndex] = entry;
    else state.items.push(entry);
    state.stats.parked += 1;
    return { ok: true, bytes };
  };

  const take = (kind, options = {}) => {
    const state = Read_State();
    if (state.phase === "shutdown" || state.phase === "idle") return [];
    const now = Now_Ms();
    Prune_Expired(state, now);
    if (!Allowed_Kinds.has(kind)) return [];
    const key = options?.key ?? null;
    const limit = Math.max(1, Math.min(500, Math.round(Number(options?.limit ?? 50) || 50)));
    const matched = [];
    const rest = [];
    for (const item of state.items) {
      if (item?.kind === kind && (key === null || item?.key === key)) matched.push(item);
      else rest.push(item);
    }
    if (matched.length === 0) return [];
    matched.sort((a, b) => (Number(b?.parkedAt) || 0) - (Number(a?.parkedAt) || 0));
    const seenKeys = new Set();
    const picked = [];
    const putBack = [];
    for (const item of matched) {
      if (seenKeys.has(item.key)) {
        state.stats.dropped += 1;
        continue;
      }
      seenKeys.add(item.key);
      if (picked.length < limit) picked.push(item);
      else putBack.push(item);
    }
    state.items = rest.concat(putBack);
    state.stats.taken += picked.length;
    return picked.map((item) => ({ kind: item.kind, key: item.key, parkedAt: item.parkedAt, payload: structuredClone(item.payload) }));
  };

  const snapshot = () => {
    const state = Read_State();
    return {
      phase: state.phase,
      gen: state.gen,
      epoch: state.epoch,
      beganAt: state.beganAt,
      endedAt: state.endedAt,
      items: state.items.map((item) => ({
        kind: item.kind,
        key: item.key,
        epoch: item.epoch,
        gen: item.gen,
        parkedAt: item.parkedAt,
        expiresAt: item.expiresAt,
        bytes: item.bytes
      })),
      stats: { ...state.stats }
    };
  };

  const MoiraiHandoverSource = { begin, finish, isParking, isResumed, park, take, snapshot };
  return MoiraiHandoverSource;
}
