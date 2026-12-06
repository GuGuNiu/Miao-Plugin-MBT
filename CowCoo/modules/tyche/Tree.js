const Size_Key_Map = { mktcap: "totalCap", total: "totalCap", float: "floatCap", amount: "amount" };
const Other_Sector_Label = "其他";

const Size_Value_Of = (quote = {}, sizeBy = "amount") => {
  const value = Number(quote[Size_Key_Map[sizeBy] ?? "amount"]);
  return Number.isFinite(value) && value > 0 ? value : 0;
};

const Percent_Of = (quote = {}) => {
  const value = Number(quote.pct);
  return Number.isFinite(value) ? value : 0;
};

const Lookup_Instrument = (instrumentMap, code) => {
  if (!instrumentMap || !code) return null;
  const read = (key) => (instrumentMap instanceof Map ? instrumentMap.get(key) : instrumentMap?.[key]);
  const direct = read(code);
  if (direct) return direct;
  const text = String(code).trim();
  const bareCn = text.replace(/^(sh|sz|bj)/i, "");
  if (bareCn !== text) {
    const hit = read(bareCn);
    if (hit) return hit;
  }
  const bareUs = text.replace(/^us/i, "").toUpperCase();
  if (bareUs !== text) {
    const hit = read(bareUs) ?? read("us" + bareUs);
    if (hit) return hit;
  }
  const hkLower = text.toLowerCase();
  if (hkLower.startsWith("hk")) return read(hkLower) ?? read(hkLower.slice(2));
  return null;
};

export class Tree {
  constructor(options = {}) {
    const { sizeBy = "amount", topN = 0, showStopped = false, showUnclassified = false } = options;
    this._SizeBy = Size_Key_Map[sizeBy] ? sizeBy : "amount";
    this._TopN = Math.max(0, Number(topN) || 0);
    this._ShowStopped = Boolean(showStopped);
    this._ShowUnclassified = Boolean(showUnclassified);
  }

  Build(payload = {}) {
    const { market = "cn", quoteList = [], instrumentMap = null, indexQuote = null, sizeBy = this._SizeBy, topN = this._TopN, showStopped = this._ShowStopped, showUnclassified = this._ShowUnclassified } = payload;
    const groupMap = new Map();
    let stoppedCount = 0;
    let hiddenCount = 0;
    let up = 0;
    let down = 0;
    let flat = 0;
    let turnover = 0;
    let totalCap = 0;
    const candidateList = [];
    const visibleList = [];

    for (const quote of quoteList) {
      const value = Size_Value_Of(quote, sizeBy);
      const price = Number(quote.price);
      const isStopped = !Number.isFinite(price) || price <= 0 || value <= 0;
      if (isStopped) {
        stoppedCount += 1;
        if (!showStopped) continue;
      }
      const inst = Lookup_Instrument(instrumentMap, quote.code);
      const sectorName = String(inst?.sector ?? "").trim();
      const stock = {
        code: quote.code,
        name: String(quote.name || inst?.name || quote.code || "").trim() || quote.code,
        pct: Percent_Of(quote),
        value: Math.max(value, 1),
        amount: Number(quote.amount) || 0,
        totalCap: Number(quote.totalCap) || 0,
        floatCap: Number(quote.floatCap) || 0,
        sector: sectorName || Other_Sector_Label,
        stopped: isStopped
      };
      candidateList.push(stock);
      if (stock.pct > 0) up += 1;
      else if (stock.pct < 0) down += 1;
      else flat += 1;
      turnover += stock.amount;
      totalCap += stock.totalCap;
      if (!showUnclassified && (!sectorName || sectorName === Other_Sector_Label)) {
        hiddenCount += 1;
        continue;
      }
      visibleList.push(stock);
    }

    visibleList.sort((left, right) => right.value - left.value);
    const limited = topN > 0 ? visibleList.slice(0, topN) : visibleList;

    for (const stock of limited) {
      if (!groupMap.has(stock.sector)) groupMap.set(stock.sector, []);
      groupMap.get(stock.sector).push(stock);
    }

    const sectorList = [];
    let totalValue = 0;

    for (const [name, stockList] of groupMap) {
      stockList.sort((left, right) => right.value - left.value);
      let value = 0;
      let weightSum = 0;
      let sectorAmount = 0;
      let sectorCap = 0;
      for (const stock of stockList) {
        value += stock.value;
        weightSum += stock.pct * stock.value;
        sectorAmount += stock.amount;
        sectorCap += stock.totalCap;
      }
      totalValue += value;
      sectorList.push({
        name,
        chg: value > 0 ? weightSum / value : 0,
        value,
        amount: sectorAmount,
        totalCap: sectorCap,
        stockList
      });
    }

    sectorList.sort((left, right) => right.value - left.value);

    const indexPct = Number(indexQuote?.pct);
    const indexPrice = Number(indexQuote?.price);
    const indexChg = Number(indexQuote?.chg);
    const rootChg = Number.isFinite(indexPct) ? indexPct : totalValue > 0 ? sectorList.reduce((sum, sector) => sum + sector.chg * sector.value, 0) / totalValue : 0;

    return {
      market,
      sizeBy,
      sectorList,
      totalValue,
      stat: {
        up,
        down,
        flat,
        total: candidateList.length,
        shown: limited.length,
        stopped: stoppedCount,
        hidden: hiddenCount,
        turnover,
        totalCap,
        indexPct: Number.isFinite(indexPct) ? indexPct : 0,
        indexPrice: Number.isFinite(indexPrice) && indexPrice > 0 ? indexPrice : 0,
        indexChg: Number.isFinite(indexChg) ? indexChg : 0,
        indexName: String(indexQuote?.name || ""),
        indexCode: String(indexQuote?.code || ""),
        chg: rootChg
      }
    };
  }
}

export { Size_Key_Map, Other_Sector_Label, Size_Value_Of };

export default { Tree, Size_Key_Map, Size_Value_Of };
