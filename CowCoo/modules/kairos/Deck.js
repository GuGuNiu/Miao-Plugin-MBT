export function Deck(ctx = {}) {
  const { Store = null, Hades = null } = ctx;
  const memory = { quote: new Map(), nav: new Map(), profile: new Map(), disclosure: new Map(), watch: new Map(), pushSub: new Map(), pushReceipt: new Map(), pushState: new Map(), source: new Map(), audit: [] };

  const Call = async (name, args, fallback) => {
    if (typeof Store?.[name] === "function") {
      try {
        return await Store[name](...args);
      } catch (err) {
        Hades?.W?.("基金存储操作失败: " + name + " " + (err?.message ?? err));
        return fallback;
      }
    }
    return fallback;
  };

  const Quote_Get = (code) => Call("FD_Quote_Get", [code], memory.quote.get(code) ?? null);
  const Quote_Upsert = async (row) => {
    const record = { ...row, acc_nav: row.acc_nav ?? row.accNav, nav_date: row.nav_date ?? row.navDate, daily_pct: row.daily_pct ?? row.dailyPct, estimate_nav: row.estimate_nav ?? row.estimateNav, estimate_pct: row.estimate_pct ?? row.estimatePct, estimate_at: row.estimate_at ?? row.estimateAt, estimate_state: row.estimate_state ?? row.estimateState, fetched_at: row.fetched_at ?? row.fetchedAt, expires_at: row.expires_at ?? row.expiresAt, last_access_at: row.last_access_at ?? row.lastAccessAt };
    memory.quote.set(row.code, record);
    return Call("FD_Quote_Upsert", [row], true);
  };
  const Nav_Get = (code) => Call("FD_Nav_Get", [code], memory.nav.get(code) ?? null);
  const Nav_Save = async (code, payload, meta) => {
    memory.nav.set(code, { code, payload, ...meta, fetched_at: meta?.fetched_at ?? meta?.fetchedAt ?? Date.now() });
    return Call("FD_Nav_Save", [code, payload, meta], true);
  };
  const Profile_Get = (code) => Call("FD_Profile_Get", [code], memory.profile.get(code) ?? null);
  const Profile_Save = async (code, payload, meta) => {
    memory.profile.set(code, { code, payload, ...meta, expires_at: meta?.expires_at ?? meta?.expiresAt ?? 0 });
    return Call("FD_Profile_Save", [code, payload, meta], true);
  };
  const Disclosure_Get = (code, kind) => Call("FD_Disclosure_Get", [code, kind], memory.disclosure.get(code + "|" + kind) ?? null);
  const Disclosure_Save = async (code, kind, reportDate, payload, meta) => {
    memory.disclosure.set(code + "|" + kind, { code, kind, report_date: reportDate, payload, ...meta });
    return Call("FD_Disclosure_Save", [code, kind, reportDate, payload, meta], true);
  };
  const Watch_List = (uid) => Call("FD_Watch_List", [uid], [...(memory.watch.get(uid) ?? [])]);
  const Watch_Add = async (uid, rows) => {
    const list = memory.watch.get(uid) ?? [];
    for (const row of rows) {
      const index = list.findIndex((item) => item.code === row.code);
      if (index >= 0) list[index] = { ...list[index], ...row };
      else list.push({ uid, ...row });
    }
    memory.watch.set(uid, list);
    return Call("FD_Watch_Add", [uid, rows], true);
  };
  const Watch_Remove = async (uid, codes) => {
    const list = memory.watch.get(uid) ?? [];
    memory.watch.set(uid, codes === null ? [] : list.filter((row) => !codes.includes(row.code)));
    return Call("FD_Watch_Remove", [uid, codes], true);
  };
  const Watch_Count = (uid) => Call("FD_Watch_Count", [uid], (memory.watch.get(uid) ?? []).length);
  const Push_Sub_List = () => Call("FD_Push_Sub_List", [], [...memory.pushSub.values()]);
  const Push_Sub_Add = async (sub) => {
    memory.pushSub.set(sub.push_key, { ...sub });
    return Call("FD_Push_Sub_Add", [sub], true);
  };
  const Push_Sub_Remove = async (key) => {
    memory.pushSub.delete(key);
    return Call("FD_Push_Sub_Remove", [key], true);
  };
  const Push_Sub_Bump = (key, disableAt) => Call("FD_Push_Sub_Bump", [key, disableAt], true);
  const Push_Claim = async (target, slot, day) => {
    const key = target + "|" + slot + "|" + day;
    if (memory.pushReceipt.has(key)) return false;
    memory.pushReceipt.set(key, { target, slot, day, ok: 0, at: Date.now() });
    return Call("FD_Push_Claim", [target, slot, day], true);
  };
  const Push_Release = async (target, slot, day) => {
    memory.pushReceipt.delete(target + "|" + slot + "|" + day);
    return Call("FD_Push_Release", [target, slot, day], true);
  };
  const Push_Mark = async (target, slot, day, ok) => {
    const key = target + "|" + slot + "|" + day;
    const row = memory.pushReceipt.get(key);
    if (row) memory.pushReceipt.set(key, { ...row, ok: ok ? 1 : 0, at: Date.now() });
    return Call("FD_Push_Mark", [target, slot, day, ok], true);
  };
  const Push_State_Get = (slot) => Call("FD_Push_State_Get", [slot], { slot, last_push: "", last_fail: "", last_fail_at: 0 });
  const Push_State_Save = async (slot, row) => {
    memory.pushState.set(slot, { ...row });
    return Call("FD_Push_State_Save", [slot, row], true);
  };
  const Source_List = () => Call("FD_Source_List", [], [...memory.source.values()]);
  const Source_Save = async (row) => {
    memory.source.set(row.source_id + "|" + row.capability, { ...row });
    return Call("FD_Source_Save", [row], true);
  };
  const Audit_Append = async (row) => {
    memory.audit.push({ ...row });
    return Call("FD_Audit_Append", [row], true);
  };
  const Audit_List = (limit) => Call("FD_Audit_List", [limit], memory.audit.slice(-limit).reverse());
  const Prune = (options) => Call("FD_Prune", [options], 0);
  const Checkpoint = () => Call("Checkpoint", [], true);
  const Close = () => Call("Close", [], true);
  const Open = () => Call("Open", [], true);

  return {
    Quote_Get,
    Quote_Upsert,
    Nav_Get,
    Nav_Save,
    Profile_Get,
    Profile_Save,
    Disclosure_Get,
    Disclosure_Save,
    Watch_List,
    Watch_Add,
    Watch_Remove,
    Watch_Count,
    Push_Sub_List,
    Push_Sub_Add,
    Push_Sub_Remove,
    Push_Sub_Bump,
    Push_Claim,
    Push_Release,
    Push_Mark,
    Push_State_Get,
    Push_State_Save,
    Source_List,
    Source_Save,
    Audit_Append,
    Audit_List,
    Prune,
    Checkpoint,
    Close,
    Open
  };
}

export default { Deck };
