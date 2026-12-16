const Memory_Limit = 48;
const Default_TTL_S = 120;

const Bucket_Of = (key) => {
  const text = String(key ?? "");
  const index = text.indexOf(":");
  return index > 0 ? text.slice(0, index) : "_";
};

export class Cache {
  constructor(options = {}) {
    const { ttlS = Default_TTL_S } = options;
    this._TTL = Math.max(10, Number(ttlS) || Default_TTL_S);
    this._Memory = new Map();
    this._Stats = { mem: 0, db: 0, miss: 0 };
  }

  get stats() {
    return { ...this._Stats };
  }
  Memory_Get(key) {
    const bucket = this._Memory.get(Bucket_Of(key));
    if (!bucket) return null;
    const record = bucket.get(key);
    if (!record) return null;
    if (record.expireAt <= Date.now()) {
      bucket.delete(key);
      return null;
    }
    bucket.delete(key);
    bucket.set(key, record);
    return record.value;
  }

  Memory_Set(key, value, ttlS = this._TTL) {
    const bucketKey = Bucket_Of(key);
    let bucket = this._Memory.get(bucketKey);
    if (!bucket) {
      bucket = new Map();
      this._Memory.set(bucketKey, bucket);
    }
    if (bucket.has(key)) bucket.delete(key);
    bucket.set(key, { value, expireAt: Date.now() + Math.max(1, ttlS) * 1000 });
    while (bucket.size > Memory_Limit) {
      const oldest = bucket.keys().next().value;
      bucket.delete(oldest);
    }
    return true;
  }

  Memory_Delete(key) {
    return this._Memory.get(Bucket_Of(key))?.delete(key) ?? false;
  }

  async Read(key, options = {}) {
    const { allowDb = false, dbReader = null } = options;
    const memoryValue = this.Memory_Get(key);
    if (memoryValue !== null && memoryValue !== undefined) {
      this._Stats.mem += 1;
      return { hit: true, value: memoryValue, layer: "mem" };
    }
    if (allowDb && typeof dbReader === "function") {
      const dbValue = await dbReader();
      if (dbValue !== null && dbValue !== undefined) {
        this._Stats.db += 1;
        return { hit: true, value: dbValue, layer: "db" };
      }
    }
    this._Stats.miss += 1;
    return { hit: false, value: null, layer: "none" };
  }

  async Write(key, value, ttlS = this._TTL) {
    return this.Memory_Set(key, value, ttlS);
  }

  async Delete(key) {
    return this.Memory_Delete(key);
  }

  Quote_Key(marketId, boardId, sizeById, topN, tradingDate) {
    return "Quote:" + [marketId, boardId, sizeById, topN, tradingDate].join(":");
  }

  Layout_Key(marketId, boardId, universeId, sizeById, topN, tradingDate, fingerprint = "") {
    const partList = [marketId, boardId, universeId, sizeById, topN, tradingDate];
    if (fingerprint) partList.push(fingerprint);
    return "Layout:v2:" + partList.join(":");
  }

  Watch_Key(uid) {
    return "Watch:" + String(uid);
  }

  Reset() {
    this._Memory.clear();
    this._Stats = { mem: 0, db: 0, miss: 0 };
  }
}

export { Memory_Limit };

export default { Cache };
