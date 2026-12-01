import { Resolve_Hades } from "../infra/Hades.js";

const Key_Prefix = "Tyche:";
const Memory_Limit = 48;
const Default_TTL_S = 120;

export class Cache {
  constructor(options = {}) {
    const { Redis = null, Deck = null, Hades = null, keyPrefix = Key_Prefix, ttlS = Default_TTL_S } = options;
    this._Redis = Redis;
    this._Deck = Deck;
    this._Hades = Resolve_Hades({ Hades }, Hades);
    this._Prefix = keyPrefix;
    this._TTL = Math.max(10, Number(ttlS) || Default_TTL_S);
    this._Memory = new Map();
  }

  get redisReady() {
    return typeof this._Redis?.get === "function";
  }

  Memory_Get(key) {
    const record = this._Memory.get(key);
    if (!record) return null;
    if (record.expireAt <= Date.now()) {
      this._Memory.delete(key);
      return null;
    }
    this._Memory.delete(key);
    this._Memory.set(key, record);
    return record.value;
  }

  Memory_Set(key, value, ttlS = this._TTL) {
    if (this._Memory.has(key)) this._Memory.delete(key);
    this._Memory.set(key, { value, expireAt: Date.now() + Math.max(1, ttlS) * 1000 });
    while (this._Memory.size > Memory_Limit) {
      const oldest = this._Memory.keys().next().value;
      this._Memory.delete(oldest);
    }
    return true;
  }

  Memory_Delete(key) {
    return this._Memory.delete(key);
  }

  Full_Key(key) {
    return key.startsWith(this._Prefix) ? key : this._Prefix + key;
  }

  async Read(key, options = {}) {
    const { allowDb = false, dbReader = null } = options;
    const memoryValue = this.Memory_Get(key);
    if (memoryValue !== null && memoryValue !== undefined) return { hit: true, value: memoryValue, layer: "mem" };
    if (this.redisReady) {
      try {
        const raw = await this._Redis.get(this.Full_Key(key));
        if (raw !== null && raw !== undefined) {
          let parsed = null;
          try {
            parsed = JSON.parse(raw);
          } catch {
            parsed = raw;
          }
          this.Memory_Set(key, parsed);
          return { hit: true, value: parsed, layer: "redis" };
        }
      } catch (err) {
        this._Hades?.D?.(`缓存读取失败: ${err?.message ?? err}`);
      }
    }
    if (allowDb && typeof dbReader === "function") {
      const dbValue = await dbReader();
      if (dbValue !== null && dbValue !== undefined) {
        this.Memory_Set(key, dbValue);
        return { hit: true, value: dbValue, layer: "db" };
      }
    }
    return { hit: false, value: null, layer: "none" };
  }

  async Write(key, value, ttlS = this._TTL) {
    this.Memory_Set(key, value, ttlS);
    if (!this.redisReady) return true;
    try {
      const raw = typeof value === "string" ? value : JSON.stringify(value);
      if (typeof this._Redis.setex === "function") await this._Redis.setex(this.Full_Key(key), Math.max(1, ttlS), raw);
      else await this._Redis.set(this.Full_Key(key), raw, "EX", Math.max(1, ttlS));
      return true;
    } catch (err) {
      this._Hades?.D?.(`缓存写入失败: ${err?.message ?? err}`);
      return false;
    }
  }

  async Delete(key) {
    this.Memory_Delete(key);
    if (!this.redisReady) return true;
    try {
      await this._Redis.del(this.Full_Key(key));
      return true;
    } catch {
      return false;
    }
  }

  Quote_Key(marketId, boardId, sizeById, topN, tradingDate) {
    return "Quote:" + [marketId, boardId, sizeById, topN, tradingDate].join(":");
  }

  Layout_Key(marketId, universeId, sizeById, topN, tradingDate) {
    return "Layout:" + [marketId, universeId, sizeById, topN, tradingDate].join(":");
  }

  Watch_Key(uid) {
    return "Watch:" + String(uid);
  }

  Reset() {
    this._Memory.clear();
  }
}

export { Key_Prefix, Memory_Limit };

export default { Cache };
