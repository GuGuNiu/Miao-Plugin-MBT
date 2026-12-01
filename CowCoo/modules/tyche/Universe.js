const Universe_Size_Map = { ndx100: 100, sp500: 500, top500: 500, top200: 200, top100: 100 };
const Universe_Label_Map = { ndx100: "纳指100", sp500: "标普500", top500: "市值500", top200: "市值200", top100: "市值100" };
const Default_Universe_Map = { cn: "all", us: "ndx100" };
const Cn_All_Label = "全部A股";

export class Universe {
  constructor(options = {}) {
    const { Market = null } = options;
    this._Market = Market;
  }

  Size_Of(universeId) {
    if (!universeId || universeId === "all") return 0;
    return Universe_Size_Map[universeId] ?? 0;
  }

  Label_Of(universeId, marketId = "cn") {
    if (!universeId || universeId === "all") return this._Market?.boardLabelOf?.("all") ?? Cn_All_Label;
    return Universe_Label_Map[universeId] ?? Universe_Label_Map.top200;
  }

  Resolve(options = {}) {
    const { market = "cn", universe = "", topN = 0, defaultUniverse = "" } = options;
    const chosen = universe || defaultUniverse || Default_Universe_Map[market] || "all";
    const sizeLimit = this.Size_Of(chosen);
    const explicit = Math.max(0, Number(topN) || 0);
    const limit = explicit > 0 ? explicit : sizeLimit;
    return {
      market,
      universe: chosen,
      limit,
      label: this.Label_Of(chosen, market)
    };
  }

  Filter(quoteList = [], limit = 0, sizeOf = null) {
    if (!Array.isArray(quoteList) || quoteList.length === 0) return [];
    if (!limit || limit >= quoteList.length) return quoteList;
    const pick = typeof sizeOf === "function" ? sizeOf : (quote) => Number(quote.totalCap) || 0;
    return [...quoteList].sort((left, right) => pick(right) - pick(left)).slice(0, limit);
  }
}

export { Universe_Size_Map, Universe_Label_Map, Default_Universe_Map };

export default { Universe, Universe_Size_Map };
