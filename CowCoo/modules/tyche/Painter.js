const Neutral_Color = "#2a2f3a";
const Up_Color = "#dc2626";
const Down_Color = "#16a34a";
const Canvas_Ratio = 1.32;
const Sector_Header_Px = 21;
const Gap_Sector_Px = 1;
const Gap_Stock_Px = 1;
const Tail_Min_Area = 56;
const Tail_Max_Items = 140;
const Size_Label_Map = { amount: "成交额", mktcap: "总市值", float: "流通市值" };
const Market_Code_Map = { cn: "CN-A", hk: "HKEX", us: "US-EQ" };
const Currency_Map = { cn: "CNY", hk: "HKD", us: "USD" };

const Hex_To_Rgb = (hex = "#000000") => {
  const value = hex.replace("#", "");
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
};

const Rgb_To_Hex = (rgb = [0, 0, 0]) => "#" + rgb.map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, "0")).join("");

const Lerp_Color = (from = Neutral_Color, to = Neutral_Color, ratio = 0) => {
  const start = Hex_To_Rgb(from);
  const end = Hex_To_Rgb(to);
  const weight = Math.max(0, Math.min(1, ratio));
  return Rgb_To_Hex([start[0] + (end[0] - start[0]) * weight, start[1] + (end[1] - start[1]) * weight, start[2] + (end[2] - start[2]) * weight]);
};

const Format_Amount = (value = 0, scale = 1e8) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "0";
  const scaled = numeric / scale;
  if (scaled >= 1000) return Math.round(scaled).toString();
  if (scaled >= 100) return scaled.toFixed(0);
  if (scaled >= 10) return scaled.toFixed(1);
  return scaled.toFixed(2);
};

const Format_Percent = (value = 0) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0.00%";
  return (numeric > 0 ? "+" : "") + numeric.toFixed(2) + "%";
};

const Format_Index_Price = (value = 0) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "";
  return numeric.toFixed(2);
};

const Format_Index_Chg = (value = 0) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "";
  return (numeric > 0 ? "+" : "") + numeric.toFixed(2);
};

const Ratio_Of = (part = 0, total = 0) => {
  const divisor = Number(total);
  if (!Number.isFinite(divisor) || divisor <= 0) return 0;
  const numeric = Number(part);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.round((numeric / divisor) * 1000) / 10;
};

const Text_Width = (text = "", fontSize = 10) => {
  let total = 0;
  for (const char of String(text || "")) {
    total += char.codePointAt(0) > 0x2e80 ? fontSize : fontSize * 0.58;
  }
  return total;
};

const Clamp_Font = (width = 0, height = 0, label = "") => {
  const base = Math.min(width / 4.6, height / 1.9);
  let size = Math.floor(Math.max(8, Math.min(14, base)));
  while (size > 8 && Text_Width(label, size) > width - 6) size -= 1;
  return size;
};

const Tick_Label = (pct = 0) => {
  const rounded = Math.round(Number(pct) * 10) / 10;
  if (!Number.isFinite(rounded) || rounded === 0) return "0";
  return (rounded > 0 ? "+" : "") + rounded + "%";
};

const Fit_Label = (label = "", width = 0, fontSize = 0) => {
  const text = String(label || "");
  if (!text || !fontSize || width <= 0) return "";
  return Text_Width(text, fontSize) <= width - 6 ? text : "";
};

export class Painter {
  constructor(options = {}) {
    const { width = 1048, ratio = Canvas_Ratio } = options;
    this._Width = Math.max(320, Math.round(Number(width) || 1048));
    this._Height = Math.round(this._Width * ratio);
  }

  get width() {
    return this._Width;
  }

  get height() {
    return this._Height;
  }

  Color_Of(pct = 0, convention = "red-up", clampPct = 10) {
    const limit = Math.max(Number(clampPct) || 10, 0.1);
    const value = Math.max(-limit, Math.min(limit, Number(pct) || 0));
    const ratio = (value + limit) / (2 * limit);
    const upColor = convention === "green-up" ? Down_Color : Up_Color;
    const downColor = convention === "green-up" ? Up_Color : Down_Color;
    if (ratio < 0.5) return Lerp_Color(Neutral_Color, downColor, (0.5 - ratio) / 0.5);
    return Lerp_Color(Neutral_Color, upColor, (ratio - 0.5) / 0.5);
  }

  Paint(payload = {}) {
    const {
      tree = {},
      layout = null,
      market = "cn",
      marketLabel = "A股",
      boardLabel = "",
      phase = "closed",
      phaseText = "",
      asOf = "",
      asOfText = "",
      tradingDate = "",
      zoneLabel = "",
      convention = "red-up",
      clampPct = 10,
      unitLabel = "元",
      source = "",
      sourceText = "",
      sectorText = "",
      disclaimer = "",
      version = "",
      indexName = "",
      indexPct = 0,
      indexPrice = 0,
      indexChg = 0,
      currency = "",
      marketCode = ""
    } = payload;

    const width = this._Width;
    const height = this._Height;
    const sectorSource = (tree.sectorList ?? []).map((sector) => ({ key: sector.name, label: sector.name, value: sector.value, sector }));
    const sectorRects = layout?.Squarify
      ? layout.Squarify(sectorSource, { x: 0, y: 0, w: width, h: height })
      : [];
    const sectors = [];

    for (const rect of sectorRects) {
      const sector = rect.sector;
      const sx1 = Math.round(rect.x);
      const sy1 = Math.round(rect.y);
      const sx2 = Math.round(rect.x + rect.w);
      const sy2 = Math.round(rect.y + rect.h);
      const rawSectorW = Math.max(sx2 - sx1, 1);
      const rawSectorH = Math.max(sy2 - sy1, 1);
      const sectorSeamX = rawSectorW >= 12 ? Gap_Sector_Px : 0;
      const sectorSeamY = rawSectorH >= 12 ? Gap_Sector_Px : 0;
      const box = {
        x: sx1,
        y: sy1,
        w: Math.max(rawSectorW - sectorSeamX, 1),
        h: Math.max(rawSectorH - sectorSeamY, 1)
      };
      const showHead = box.h >= 26 && box.w >= 84;
      const showHeadChg = box.w >= 142;
      const headOffset = showHead ? Sector_Header_Px : 1;
      const inner = {
        x: box.x + 2,
        y: box.y + headOffset + 1,
        w: Math.max(box.w - 3, 1),
        h: Math.max(box.h - headOffset - 2, 1)
      };
      const fullList = (sector.stockList ?? []).filter((stock) => Number(stock.value) > 0).sort((left, right) => right.value - left.value);
      const innerArea = Math.max(inner.w * inner.h, 1);
      const totalValue = fullList.reduce((sum, stock) => sum + Number(stock.value || 0), 0) || 1;
      const keptList = [];
      const restList = [];
      for (let index = 0; index < fullList.length; index += 1) {
        const stock = fullList[index];
        const area = (Number(stock.value || 0) / totalValue) * innerArea;
        if (index < Tail_Max_Items && area >= Tail_Min_Area) keptList.push(stock);
        else restList.push(stock);
      }
      let renderList = fullList;
      if (restList.length >= 2) {
        const restValue = restList.reduce((sum, stock) => sum + Number(stock.value || 0), 0);
        const restPct = restValue > 0 ? restList.reduce((sum, stock) => sum + Number(stock.pct || 0) * Number(stock.value || 0), 0) / restValue : 0;
        renderList = keptList.concat([{ code: "", name: "其余" + restList.length + "只", value: restValue, pct: restPct, tail: true }]);
      }
      const stockSource = renderList.map((stock) => ({ key: stock.code || stock.name, label: stock.name, value: stock.value, stock }));
      const stockRects = layout?.Squarify ? layout.Squarify(stockSource, inner) : [];
      const stocks = [];

      for (const stockRect of stockRects) {
        const stock = stockRect.stock;
        const tx1 = Math.round(stockRect.x);
        const ty1 = Math.round(stockRect.y);
        const tx2 = Math.round(stockRect.x + stockRect.w);
        const ty2 = Math.round(stockRect.y + stockRect.h);
        const rawWidth = Math.max(tx2 - tx1, 1);
        const rawHeight = Math.max(ty2 - ty1, 1);
        const seamX = rawWidth >= 6 ? Gap_Stock_Px : 0;
        const seamY = rawHeight >= 6 ? Gap_Stock_Px : 0;
        const blockWidth = Math.max(rawWidth - seamX, 1);
        const blockHeight = Math.max(rawHeight - seamY, 1);
        const legible = blockHeight >= 15 && blockWidth * blockHeight >= 360;
        const fontSize = legible ? Clamp_Font(blockWidth, blockHeight, stock.name) : 0;
        const pctText = fontSize > 0 && blockHeight >= 25 ? Format_Percent(stock.pct) : "";
        const showPct = Boolean(pctText) && Text_Width(pctText, Math.round(fontSize * 0.82)) <= blockWidth - 4;
        stocks.push({
          x: tx1,
          y: ty1,
          w: blockWidth,
          h: blockHeight,
          color: this.Color_Of(stock.pct, convention, clampPct),
          label: Fit_Label(stock.name, blockWidth, fontSize),
          pctText: showPct ? pctText : "",
          fontSize,
          radius: Math.min(blockWidth, blockHeight) >= 18 ? 2 : Math.min(blockWidth, blockHeight) >= 10 ? 1 : 0,
          title: stock.name + " " + Format_Percent(stock.pct),
          valueText: Format_Amount(stock.value, 1e8) + "亿"
        });
      }

      sectors.push({
        name: sector.name,
        chg: sector.chg,
        chgText: Format_Percent(sector.chg),
        color: this.Color_Of(sector.chg, convention, clampPct),
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        showHead,
        showHeadChg,
        stocks
      });
    }

    const stat = tree.stat ?? {};
    const gauge = {
      up: Ratio_Of(stat.up, stat.total),
      down: Ratio_Of(stat.down, stat.total),
      flat: Ratio_Of(stat.flat, stat.total),
      cover: Ratio_Of(stat.shown, stat.total)
    };
    const legendStops = [-1, -0.5, 0, 0.5, 1].map((point) => ({ t: point, pct: point * clampPct, color: this.Color_Of(point * clampPct, convention, clampPct) }));
    const resolvedIndexPct = Number(indexPct || stat.indexPct || 0);
    const resolvedIndexPrice = Number(indexPrice || stat.indexPrice || 0);
    const resolvedIndexChg = Number(indexChg || stat.indexChg || 0);
    const indexPriceText = Format_Index_Price(resolvedIndexPrice);
    const indexChgText = indexPriceText ? Format_Index_Chg(resolvedIndexChg) : "";
    const indexDir = resolvedIndexPct > 0 ? "up" : resolvedIndexPct < 0 ? "down" : "flat";

    return {
      currentRenderWidth: width,
      width,
      height,
      market,
      marketCode: marketCode || Market_Code_Map[market] || "MARKET",
      currency: currency || Currency_Map[market] || "CNY",
      sizeBy: tree.sizeBy || "amount",
      sizeByLabel: Size_Label_Map[tree.sizeBy] ?? "成交额",
      marketLabel,
      boardLabel,
      phase,
      phaseText,
      asOf,
      asOfText,
      tradingDate,
      zoneLabel: zoneLabel || (market === "us" ? "美东时间" : "北京时间"),
      convention,
      stat: {
        up: stat.up ?? 0,
        down: stat.down ?? 0,
        flat: stat.flat ?? 0,
        total: stat.total ?? 0,
        shown: stat.shown ?? 0,
        stopped: stat.stopped ?? 0,
        hidden: stat.hidden ?? 0,
        turnoverText: Format_Amount(stat.turnover ?? 0, 1e8) + "亿" + unitLabel,
        indexName: indexName || stat.indexName || "",
        indexCode: stat.indexCode || "",
        indexText: Format_Percent(resolvedIndexPct),
        indexPriceText,
        indexChgText,
        indexDir
      },
      gauge,
      sectors,
      legend: {
        stops: legendStops,
        ticks: legendStops.map((stop) => Tick_Label(stop.pct)),
        min: -clampPct,
        max: clampPct,
        clampPct
      },
      source,
      sourceText: sourceText || source || "",
      sectorText,
      sectorNewsList: [],
      disclaimer,
      version
    };
  }
}

export { Format_Amount, Format_Percent, Lerp_Color, Neutral_Color, Up_Color, Down_Color, Ratio_Of, Tick_Label };

export default { Painter, Format_Amount, Format_Percent };
