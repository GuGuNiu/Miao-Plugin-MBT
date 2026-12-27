import { Prefix_Code, Prefix_Code_Hk } from "./Feed.js";

const Default_Atlas_TTL_Ms = 86400000;
const Default_Concurrency = 4;
const Default_Us_Limit = 300;
const Other_Sector_Label = "其他";

const Chunk_List = (itemList, size) => {
  const chunkList = [];
  const step = Math.max(1, Number(size) || 1);
  for (let index = 0; index < itemList.length; index += step) chunkList.push(itemList.slice(index, index + step));
  return chunkList;
};

const Bare_Code = (code) => {
  const digits = String(code || "").replace(/[^0-9]/g, "");
  if (digits.length === 6 || digits.length === 5) return digits;
  return "";
};

const Key_Candidates = (marketId, code) => {
  const text = String(code || "").trim();
  if (!text) return [];
  const upper = text.toUpperCase();
  const candidateList = [text, upper];
  if (marketId === "us") {
    const letters = upper.replace(/^US/, "");
    candidateList.push(letters, "US" + letters);
  } else if (marketId === "hk") {
    const bare = Bare_Code(text);
    if (bare) candidateList.push(bare, Prefix_Code_Hk(bare));
  } else {
    const bare = Bare_Code(text);
    if (bare) candidateList.push(bare, Prefix_Code(bare));
  }
  return [...new Set(candidateList.filter(Boolean))];
};

export class Atlas {
  constructor(options = {}) {
    const {
      Deck = null,
      Feed = null,
      ttlMs = Default_Atlas_TTL_Ms,
      concurrency = Default_Concurrency,
      usLimit = Default_Us_Limit
    } = options;
    this._Deck = Deck;
    this._Feed = Feed;
    this._TTL = Math.max(60000, Number(ttlMs) || Default_Atlas_TTL_Ms);
    this._Concurrency = Math.max(1, Number(concurrency) || Default_Concurrency);
    this._Us_Limit = Math.max(20, Number(usLimit) || Default_Us_Limit);
    this._Record_Map = new Map();
  }

  Record_Of(marketId) {
    return this._Record_Map.get(marketId) ?? null;
  }

  Prune_Expired(now = Date.now()) {
    for (const [key, entry] of this._Record_Map.entries()) {
      if (!entry || now - Number(entry.fetchedAt || 0) >= this._TTL) {
        this._Record_Map.delete(key);
      }
    }
  }

  async Ensure(marketId, options = {}) {
    const now = Date.now();
    const record = this._Record_Map.get(marketId);
    if (record && now - record.fetchedAt < this._TTL) return record;
    this.Prune_Expired(now);
    const fromDb = await this.Load_From_Db(marketId);
    if (fromDb && fromDb.codeMap.size > 0) {
      this._Record_Map.set(marketId, fromDb);
      if (now - fromDb.fetchedAt < this._TTL) return fromDb;
    }
    const refreshed = await this.Refresh(marketId, options);
    if (refreshed) return refreshed;
    return this._Record_Map.get(marketId) ?? { market: marketId, codeMap: new Map(), nameMap: new Map(), sectorList: [], fetchedAt: 0, source: "empty" };
  }

  async Load_From_Db(marketId) {
    if (!this._Deck?.isReady) return null;
    const [rowList, sectorRowList] = await Promise.all([this._Deck.Read_Instruments(marketId), this._Deck.Read_Sectors(marketId)]);
    if (!rowList.length) return null;
    const codeMap = new Map();
    const nameMap = new Map();
    for (const row of rowList) {
      const sector = row.sector || Other_Sector_Label;
      const instrument = {
        market: row.market,
        code: row.code,
        name: row.name || "",
        nameEn: row.name_en || "",
        currency: row.currency || "",
        sector,
        industry: row.industry || sector,
        exch: row.exch || "",
        status: row.status || "open"
      };
      codeMap.set(instrument.code, instrument);
      if (instrument.name) nameMap.set(instrument.name, instrument);
    }
    const sectorList = sectorRowList
      .map((row) => ({ market: row.market, name: row.name, orderNo: row.order_no ?? 0, color: row.color ?? "" }))
      .sort((left, right) => left.orderNo - right.orderNo);
    return { market: marketId, codeMap, nameMap, sectorList, fetchedAt: Date.now(), source: "db" };
  }

  async Refresh(marketId, options = {}) {
    const refreshed = marketId === "us" ? await this.Refresh_Us(options) : marketId === "hk" ? await this.Refresh_Hk(options) : await this.Refresh_Cn(options);
    if (!refreshed) return null;
    this._Record_Map.set(marketId, refreshed);
    return refreshed;
  }

  async Refresh_Cn(options = {}) {
    const swRecord = await this.Refresh_Cn_Sw();
    if (swRecord) return swRecord;
    const sinaRecord = await this.Refresh_Cn_Sina();
    if (sinaRecord) return sinaRecord;
    return null;
  }

  Build_Instrument(marketId, code, name, sectorName) {
    return {
      market: marketId,
      code,
      name,
      nameEn: "",
      currency: marketId === "us" ? "USD" : marketId === "hk" ? "HKD" : "CNY",
      sector: sectorName || Other_Sector_Label,
      industry: sectorName || Other_Sector_Label,
      exch: marketId === "us" ? "us" : marketId === "hk" ? "hk" : Prefix_Code(code).slice(0, 2),
      status: "open"
    };
  }

  async Refresh_Cn_Sw() {
    const industryResult = await this._Feed?.Fetch_Sw_Industry?.();
    if (!industryResult?.ok) return null;
    const sectorList = [];
    const codeMap = new Map();
    const nameMap = new Map();
    const chunkList = Chunk_List(industryResult.sectorList, this._Concurrency);
    for (const chunk of chunkList) {
      const resultList = await Promise.all(chunk.map((sector) => this._Feed.Fetch_Sw_Components(sector.code)));
      for (let index = 0; index < chunk.length; index += 1) {
        const sector = chunk[index];
        const result = resultList[index];
        sectorList.push({ market: "cn", name: sector.name, orderNo: sector.order_no, color: "" });
        if (!result?.ok) continue;
        for (const item of result.codeList) {
          const code = Bare_Code(item.code);
          if (!code || codeMap.has(code)) continue;
          const instrument = this.Build_Instrument("cn", code, item.name, sector.name);
          codeMap.set(code, instrument);
          if (instrument.name) nameMap.set(instrument.name, instrument);
        }
      }
    }
    if (codeMap.size === 0) return null;
    const record = { market: "cn", codeMap, nameMap, sectorList, fetchedAt: Date.now(), source: "sw" };
    await this.Persist("cn", record);
    return record;
  }

  async Refresh_Cn_Sina() {
    const industryResult = await this._Feed?.Fetch_Sina_Industry?.();
    if (!industryResult?.ok) return null;
    const sectorList = [];
    const codeMap = new Map();
    const nameMap = new Map();
    const chunkList = Chunk_List(industryResult.sectorList, this._Concurrency + 2);
    for (const chunk of chunkList) {
      const resultList = await Promise.all(chunk.map((sector) => this._Feed.Fetch_Sina_Board_Members(sector.code)));
      for (let index = 0; index < chunk.length; index += 1) {
        const sector = chunk[index];
        const result = resultList[index];
        sectorList.push({ market: "cn", name: sector.name, orderNo: sector.order_no, color: "" });
        if (!result?.ok) continue;
        for (const item of result.codeList) {
          const code = Bare_Code(item.code);
          if (!code || codeMap.has(code)) continue;
          const instrument = this.Build_Instrument("cn", code, item.name, sector.name);
          codeMap.set(code, instrument);
          if (instrument.name) nameMap.set(instrument.name, instrument);
        }
      }
    }
    const universe = await this._Feed?.Fetch_Sina_Universe?.();
    if (universe?.ok) {
      const missingList = universe.codeList.filter((item) => !codeMap.has(Bare_Code(item.code)));
      const missingChunkList = Chunk_List(missingList, 500);
      for (const chunk of missingChunkList) {
        for (const item of chunk) {
          const code = Bare_Code(item.code);
          if (!code) continue;
          const instrument = this.Build_Instrument("cn", code, item.name, Other_Sector_Label);
          codeMap.set(code, instrument);
          if (instrument.name) nameMap.set(instrument.name, instrument);
        }
      }
    }
    if (codeMap.size === 0) return null;
    const record = { market: "cn", codeMap, nameMap, sectorList, fetchedAt: Date.now(), source: "sina" };
    await this.Persist("cn", record);
    return record;
  }

  async Refresh_Us(options = {}) {
    const limit = Math.max(20, Number(options.limit) || this._Us_Limit);
    let result = await this._Feed?.Fetch_Us_Universe?.({ limit, signal: options.signal });
    if (!result?.ok) result = await this._Feed?.Fetch_Us_Universe_Nasdaq?.({ limit, signal: options.signal });
    if (!result?.ok) return null;
    const previousMap = this._Record_Map.get("us")?.codeMap ?? new Map();
    const codeMap = new Map();
    const nameMap = new Map();
    const sectorCounter = new Map();
    let classified = 0;
    for (const item of result.instrumentList) {
      const code = String(item.code || "").toUpperCase();
      if (!code || codeMap.has(code)) continue;
      const prev = previousMap.get(code);
      const name = String(item.name ?? "").trim() || String(prev?.name ?? "").trim();
      const sector = String(item.sector ?? "").trim() || String(prev?.sector ?? "").trim() || Other_Sector_Label;
      const instrument = { ...item, code, name, nameEn: item.nameEn || prev?.nameEn || name, sector };
      codeMap.set(code, instrument);
      if (instrument.name) nameMap.set(instrument.name, instrument);
      sectorCounter.set(sector, (sectorCounter.get(sector) ?? 0) + 1);
      if (sector !== Other_Sector_Label) classified += 1;
    }
    if (codeMap.size === 0) return null;
    const sectorList = [...sectorCounter.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([name], index) => ({ market: "us", name, orderNo: index, color: "" }));
    const record = { market: "us", codeMap, nameMap, sectorList, fetchedAt: Date.now(), source: result.source ?? "eastmoney" };
    if (classified > 0) await this.Persist("us", record);
    return record;
  }

  async Refresh_Hk(options = {}) {
    const limit = Math.max(20, Number(options.limit) || this._Us_Limit);
    const result = await this._Feed?.Fetch_Hk_Universe?.({ limit, signal: options.signal });
    if (!result?.ok) return null;
    const previousMap = this._Record_Map.get("hk")?.codeMap ?? new Map();
    const codeMap = new Map();
    const nameMap = new Map();
    const sectorCounter = new Map();
    let classified = 0;
    for (const item of result.instrumentList) {
      const code = String(item.code || "");
      if (!code || codeMap.has(code)) continue;
      const prev = previousMap.get(code);
      const name = String(item.name ?? "").trim() || String(prev?.name ?? "").trim();
      const sector = String(item.sector ?? "").trim() || String(prev?.sector ?? "").trim() || Other_Sector_Label;
      const instrument = { ...item, code, name, sector };
      codeMap.set(code, instrument);
      if (instrument.name) nameMap.set(instrument.name, instrument);
      sectorCounter.set(sector, (sectorCounter.get(sector) ?? 0) + 1);
      if (sector !== Other_Sector_Label) classified += 1;
    }
    if (codeMap.size === 0) return null;
    const sectorList = [...sectorCounter.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([name], index) => ({ market: "hk", name, orderNo: index, color: "" }));
    const record = { market: "hk", codeMap, nameMap, sectorList, fetchedAt: Date.now(), source: result.source ?? "eastmoney" };
    if (classified > 0) await this.Persist("hk", record);
    return record;
  }

  async Persist(marketId, record) {
    if (!this._Deck?.isReady) return false;
    const instrumentList = [...record.codeMap.values()].map((instrument) => ({
      market: marketId,
      code: instrument.code,
      exch: instrument.exch ?? "",
      name: instrument.name ?? "",
      name_en: instrument.nameEn ?? "",
      currency: instrument.currency ?? "",
      sector: instrument.sector ?? Other_Sector_Label,
      industry: instrument.industry ?? instrument.sector ?? Other_Sector_Label,
      lot: 100,
      listed_at: "",
      status: instrument.status ?? "open"
    }));
    await this._Deck.Replace_Instruments(marketId, instrumentList);
    await this._Deck.Replace_Sectors(
      marketId,
      record.sectorList.map((sector) => ({ market: marketId, name: sector.name, order_no: sector.orderNo, color: sector.color ?? "" }))
    );
    return true;
  }

  Map_Of(marketId) {
    return this._Record_Map.get(marketId)?.codeMap ?? new Map();
  }

  Sector_List(marketId) {
    return this._Record_Map.get(marketId)?.sectorList ?? [];
  }

  By_Code(marketId, code) {
    const codeMap = this.Map_Of(marketId);
    for (const key of Key_Candidates(marketId, code)) {
      const instrument = codeMap.get(key);
      if (instrument) return instrument;
    }
    return null;
  }

  By_Name(marketId, name) {
    return this._Record_Map.get(marketId)?.nameMap?.get(String(name || "")) ?? null;
  }

  Search_By_Name(token, options = {}) {
    const text = String(token || "").trim();
    if (!text) return null;
    const { market = "all", preferredMarkets = ["cn", "hk", "us"] } = options;
    const marketList =
      market && market !== "all" && market !== "global"
        ? [market, ...preferredMarkets.filter((item) => item !== market)]
        : preferredMarkets;
    const needle = text.replace(/\s+/g, "").toLowerCase();
    if (!needle) return null;

    let bestPrefix = null;
    let bestSubstring = null;

    for (const marketId of marketList) {
      const record = this._Record_Map.get(marketId);
      if (!record) continue;
      const exactName = record.nameMap?.get(text);
      if (exactName) return { market: marketId, instrument: exactName, matchType: "exact" };

      for (const instrument of record.codeMap?.values?.() ?? []) {
        const cnNorm = String(instrument.name ?? "").replace(/\s+/g, "").toLowerCase();
        const enNorm = String(instrument.nameEn ?? "").replace(/\s+/g, "").toLowerCase();
        if (cnNorm === needle || enNorm === needle) {
          return { market: marketId, instrument, matchType: "exact_norm" };
        }
        if (needle.length >= 2 && (cnNorm.startsWith(needle) || enNorm.startsWith(needle))) {
          const score = cnNorm.startsWith(needle) ? cnNorm.length : enNorm.length;
          if (!bestPrefix || score < bestPrefix.score) {
            bestPrefix = { market: marketId, instrument, matchType: "prefix", score };
          }
        } else if (needle.length >= 2 && (cnNorm.includes(needle) || enNorm.includes(needle))) {
          const score = cnNorm.includes(needle) ? cnNorm.length : enNorm.length;
          if (!bestSubstring || score < bestSubstring.score) {
            bestSubstring = { market: marketId, instrument, matchType: "substring", score };
          }
        }
      }
    }

    if (bestPrefix) return { market: bestPrefix.market, instrument: bestPrefix.instrument, matchType: bestPrefix.matchType };
    if (bestSubstring) return { market: bestSubstring.market, instrument: bestSubstring.instrument, matchType: bestSubstring.matchType };
    return null;
  }

  Resolve_Name(marketId, code) {
    const instrument = this.By_Code(marketId, code);
    return instrument?.name ?? "";
  }

  async Resolve_Code(marketId, token) {
    const text = String(token || "").trim();
    if (!text) return null;
    const byCode = this.By_Code(marketId, text);
    if (byCode) return byCode;
    const byName = this.By_Name(marketId, text);
    if (byName) return byName;
    const fuzzy = this.Search_By_Name(text, { market: marketId });
    return fuzzy?.instrument ?? null;
  }

  Reset() {
    this._Record_Map.clear();
  }
}

export { Default_Atlas_TTL_Ms, Other_Sector_Label, Key_Candidates };

export default { Atlas };
