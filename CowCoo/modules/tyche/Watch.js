const Default_Cap = 60;
const Default_Add_Per_Call = 10;
const Default_Text_Limit = 15;

export class Watch {
  constructor(options = {}) {
    const {
      Store = null,
      Atlas = null,
      Metis = null,
      cap = Default_Cap,
      addPerCall = Default_Add_Per_Call,
      textLimit = Default_Text_Limit
    } = options;
    this._Store = Store;
    this._Atlas = Atlas;
    this._Metis = Metis;
    this._Cap = Math.max(1, Number(cap) || Default_Cap);
    this._Add_Per_Call = Math.max(1, Number(addPerCall) || Default_Add_Per_Call);
    this._Text_Limit = Math.max(1, Number(textLimit) || Default_Text_Limit);
  }

  get cap() {
    return this._Cap;
  }

  get textLimit() {
    return this._Text_Limit;
  }

  get addPerCall() {
    return this._Add_Per_Call;
  }

  get isLoaded() {
    return true;
  }

  async Ensure() {
    return true;
  }

  async List(uid) {
    const rowList = (await this._Store?.St_Watch_List?.(String(uid))) ?? [];
    return rowList.map((row) => ({ market: row.market, code: row.code, name: row.name ?? "", sort: row.sort ?? 0, addedAt: row.added_at ?? null }));
  }

  async Count(uid) {
    return Number(await this._Store?.St_Watch_Count?.(String(uid))) || 0;
  }

  async Has(uid, market, code) {
    return Boolean(await this._Store?.St_Watch_Has?.(String(uid), market, code));
  }

  async Run_Exclusive(taskFn) {
    if (typeof this._Metis?.run !== "function") return taskFn();
    return this._Metis.run(taskFn, { id: "Tyche:Watch:Write", ttl: 15000, wait: true });
  }

  async Add(uid, itemList = []) {
    const userKey = String(uid);
    const addedList = [];
    const skippedList = [];
    const seen = new Set();
    let current = await this.Count(userKey);
    for (const item of itemList) {
      const key = item.market + ":" + item.code;
      if (seen.has(key)) continue;
      if (await this.Has(userKey, item.market, item.code)) {
        skippedList.push({ ...item, reason: "dup" });
        continue;
      }
      if (current + addedList.length >= this._Cap) {
        skippedList.push({ ...item, reason: "cap" });
        continue;
      }
      const name = item.name || this._Atlas?.Resolve_Name?.(item.market, item.code) || "";
      seen.add(key);
      addedList.push({ market: item.market, code: item.code, name, sort: current + addedList.length, added_at: Date.now() });
    }
    if (addedList.length === 0) return { ok: true, addedList, skippedList };
    const persisted = await this.Run_Exclusive(async () => (this._Store ? this._Store.St_Watch_Add(userKey, addedList) : false));
    if (!persisted) return { ok: false, addedList: [], skippedList, reason: "write" };
    return { ok: true, addedList, skippedList };
  }

  async Remove(uid, keyList = []) {
    const userKey = String(uid);
    const removeAll = keyList.length === 0;
    const removeSet = new Set(keyList.map((key) => key.market + ":" + key.code));
    const current = await this.List(userKey);
    const removedList = removeAll ? current : current.filter((row) => removeSet.has(row.market + ":" + row.code));
    if (removedList.length === 0) return { ok: true, removedList: [] };
    const persisted = await this.Run_Exclusive(async () => (this._Store ? this._Store.St_Watch_Remove(userKey, removeAll ? null : keyList) : false));
    if (!persisted) return { ok: false, removedList: [], reason: "write" };
    return { ok: true, removedList };
  }

  async Reset(uid = "") {
    if (!uid) return true;
    await this._Store?.St_Watch_Reset?.(String(uid));
    return true;
  }
}

export { Default_Cap, Default_Add_Per_Call };

export default { Watch };
