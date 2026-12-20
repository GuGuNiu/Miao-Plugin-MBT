const Neutral_Color = "#cbd5e1";
const Up_Color = "#e11d48";
const Down_Color = "#047857";
const Light_Text_Color = "#ffffff";
const Dark_Text_Color = "#1e293b";
const Heat_Canvas_Ratio = 0.78;
const Heat_Gap_Px = 2;
const Heat_Tail_Min_Area = 520;
const Heat_Tail_Max_Items = 90;
const Heat_Min_Value = 1e-6;
const Heat_Clamp_Min = 5;
const Heat_Clamp_Max = 30;
const Heat_Stage_Inset_Total = 86;
const Heat_Legend_Points = [-1, -0.5, 0, 0.5, 1];
const Heat_Font_Max = 18;
const Heat_Sub_Min_Width = 104;
const Heat_Sub_Min_Height = 54;

const Hex_To_Rgb = (hex = "#000000") => {
  const value = String(hex).replace("#", "");
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
};

const Rgb_To_Hex = (rgb = [0, 0, 0]) => "#" + rgb.map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, "0")).join("");

const Luminance_Of = (hex = "#000000") => {
  const [red, green, blue] = Hex_To_Rgb(hex).map((part) => {
    const channel = part / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const Contrast_Of = (left = 0, right = 0) => (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);

const Text_Color_Of = (hex = "#ffffff") => {
  const luminance = Luminance_Of(hex);
  return Contrast_Of(luminance, Luminance_Of(Light_Text_Color)) >= Contrast_Of(luminance, Luminance_Of(Dark_Text_Color)) ? Light_Text_Color : Dark_Text_Color;
};

const Lerp_Color = (from = Neutral_Color, to = Neutral_Color, ratio = 0) => {
  const start = Hex_To_Rgb(from);
  const end = Hex_To_Rgb(to);
  const weight = Math.max(0, Math.min(1, Number(ratio) || 0));
  return Rgb_To_Hex([start[0] + (end[0] - start[0]) * weight, start[1] + (end[1] - start[1]) * weight, start[2] + (end[2] - start[2]) * weight]);
};

const Color_Of = (pct = 0, clampPct = Heat_Clamp_Min) => {
  const limit = Math.max(Number(clampPct) || Heat_Clamp_Min, 0.1);
  const value = Math.max(-limit, Math.min(limit, Number(pct) || 0));
  const ratio = (value + limit) / (2 * limit);
  if (ratio < 0.5) return Lerp_Color(Neutral_Color, Down_Color, (0.5 - ratio) / 0.5);
  return Lerp_Color(Neutral_Color, Up_Color, (ratio - 0.5) / 0.5);
};

const Sum_Value = (itemList = []) => itemList.reduce((total, item) => total + Math.max(Number(item.value) || 0, 0), 0);

const Worst_Ratio = (rowList = [], side = 1) => {
  const sum = Sum_Value(rowList);
  if (sum <= 0 || side <= 0) return Infinity;
  let max = 0;
  let min = Infinity;
  for (const item of rowList) {
    const area = Math.max(Number(item.value) || 0, Heat_Min_Value);
    if (area > max) max = area;
    if (area < min) min = area;
  }
  const sideSquared = side * side;
  const sumSquared = sum * sum;
  return Math.max((sideSquared * max) / sumSquared, sumSquared / (sideSquared * min));
};

const Layout_Row = (rowList = [], rect, out) => {
  const rowSum = Sum_Value(rowList);
  if (rowSum <= 0) return;
  const horizontal = rect.w >= rect.h;
  const side = horizontal ? rect.h : rect.w;
  const stripDepth = rowSum / side;
  let cursor = horizontal ? rect.y : rect.x;
  for (const item of rowList) {
    const extent = Math.max(Number(item.value) || 0, Heat_Min_Value) / stripDepth;
    if (horizontal) {
      out.push({ ...item, x: rect.x, y: cursor, w: stripDepth, h: extent });
      cursor += extent;
    } else {
      out.push({ ...item, x: cursor, y: rect.y, w: extent, h: stripDepth });
      cursor += extent;
    }
  }
  if (horizontal) {
    rect.x += stripDepth;
    rect.w -= stripDepth;
  } else {
    rect.y += stripDepth;
    rect.h -= stripDepth;
  }
};

const Squarify = (itemList = [], rect = { x: 0, y: 0, w: 1, h: 1 }) => {
  const clean = itemList.map((item, index) => ({ ...item, order: index, value: Math.max(Number(item.value) || 0, Heat_Min_Value) })).sort((left, right) => right.value - left.value);
  const out = [];
  if (clean.length === 0) return out;
  const box = { x: rect.x, y: rect.y, w: Math.max(rect.w, Heat_Min_Value), h: Math.max(rect.h, Heat_Min_Value) };
  const totalValue = Sum_Value(clean);
  const areaScale = totalValue > 0 ? (box.w * box.h) / totalValue : 1;
  const pending = clean.map((item) => ({ ...item, value: item.value * areaScale }));
  while (pending.length > 0) {
    if (pending.length === 1) {
      out.push({ ...pending[0], x: box.x, y: box.y, w: box.w, h: box.h });
      break;
    }
    const side = Math.min(box.w, box.h);
    let row = [pending[0]];
    let best = Worst_Ratio(row, side);
    let index = 1;
    while (index < pending.length) {
      const candidate = [...row, pending[index]];
      const ratio = Worst_Ratio(candidate, side);
      if (ratio > best) break;
      row = candidate;
      best = ratio;
      index += 1;
    }
    Layout_Row(row, box, out);
    pending.splice(0, row.length);
    if (box.w <= Heat_Min_Value || box.h <= Heat_Min_Value) {
      for (const rest of pending) out.push({ ...rest, x: box.x, y: box.y, w: Math.max(box.w, 0), h: Math.max(box.h, 0) });
      break;
    }
  }
  return out;
};

const Text_Width = (text = "", fontSize = 10) => {
  let total = 0;
  for (const char of String(text || "")) total += char.codePointAt(0) > 0x2e80 ? fontSize : fontSize * 0.58;
  return total;
};

const Clamp_Font = (width = 0, height = 0, label = "") => {
  const base = Math.min(width / 4.6, height / 1.9);
  let size = Math.floor(Math.max(8, Math.min(Heat_Font_Max, base)));
  while (size > 8 && Text_Width(label, size) > width - 6) size -= 1;
  return size;
};

const Fit_Label = (label = "", width = 0, fontSize = 0) => {
  const text = String(label || "");
  if (!text || !fontSize || width <= 0) return "";
  return Text_Width(text, fontSize) <= width - 6 ? text : "";
};

const Format_Percent = (value = 0) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0.00%";
  return (numeric > 0 ? "+" : "") + numeric.toFixed(2) + "%";
};

const Tick_Label = (pct = 0) => {
  const rounded = Math.round(Number(pct) * 10) / 10;
  if (!Number.isFinite(rounded) || rounded === 0) return "0";
  return (rounded > 0 ? "+" : "") + rounded + "%";
};

const Clamp_Pct_Of = (itemList = []) => {
  const absList = itemList.map((item) => Math.abs(Number(item.pct) || 0)).sort((left, right) => left - right);
  if (absList.length === 0) return Heat_Clamp_Min;
  const picked = absList[Math.min(absList.length - 1, Math.floor(absList.length * 0.85))];
  return Math.min(Heat_Clamp_Max, Math.max(Heat_Clamp_Min, Math.ceil(picked)));
};

export function Paint_Heat(itemList = [], options = {}) {
  const { width = 673 } = options;
  const stageWidth = Math.max(320, Math.round(Number(width) || 673));
  const stageHeight = Math.round(stageWidth * Heat_Canvas_Ratio);
  const clampPct = Clamp_Pct_Of(itemList);
  const clean = itemList.map((item) => ({ ...item, value: Math.max(Number(item.value) || 0, Heat_Min_Value), pct: Number(item.pct) || 0 })).sort((left, right) => right.value - left.value);
  const totalValue = Sum_Value(clean) || 1;
  const stageArea = stageWidth * stageHeight;
  const keptList = [];
  const restList = [];
  for (const item of clean) {
    const area = (item.value / totalValue) * stageArea;
    if (keptList.length < Heat_Tail_Max_Items && area >= Heat_Tail_Min_Area) keptList.push(item);
    else restList.push(item);
  }
  const isTail = restList.length >= 2;
  const restValue = Sum_Value(restList);
  const restPct = restValue > 0 ? restList.reduce((sum, item) => sum + item.pct * item.value, 0) / restValue : 0;
  const renderList = isTail ? keptList.concat([{ label: "其余" + restList.length + "个", name: "", value: restValue, pct: restPct, isTail: true }]) : keptList.concat(restList);
  const rectList = Squarify(renderList, { x: 0, y: 0, w: stageWidth, h: stageHeight });
  const tiles = [];

  for (const rect of rectList) {
    const x1 = Math.round(rect.x);
    const y1 = Math.round(rect.y);
    const x2 = Math.round(rect.x + rect.w);
    const y2 = Math.round(rect.y + rect.h);
    const rawWidth = Math.max(x2 - x1, 1);
    const rawHeight = Math.max(y2 - y1, 1);
    const seamX = rawWidth >= 8 ? Heat_Gap_Px : 0;
    const seamY = rawHeight >= 8 ? Heat_Gap_Px : 0;
    const blockWidth = Math.max(rawWidth - seamX, 1);
    const blockHeight = Math.max(rawHeight - seamY, 1);
    const legible = blockHeight >= 15 && blockWidth * blockHeight >= 360;
    const fontSize = legible ? Clamp_Font(blockWidth, blockHeight, rect.label) : 0;
    const pctText = fontSize > 0 && blockHeight >= 25 ? Format_Percent(rect.pct) : "";
    const showPct = Boolean(pctText) && Text_Width(pctText, Math.round(fontSize * 0.82)) <= blockWidth - 4;
    const color = Color_Of(rect.pct, clampPct);
    const subFont = Math.round(fontSize * 0.78);
    const subText = blockWidth >= Heat_Sub_Min_Width && blockHeight >= Heat_Sub_Min_Height ? Fit_Label(rect.name, blockWidth, subFont) : "";
    tiles.push({
      x: x1,
      y: y1,
      w: blockWidth,
      h: blockHeight,
      color,
      textColor: Text_Color_Of(color),
      label: Fit_Label(rect.label, blockWidth, fontSize),
      subText,
      subFont,
      pctText: showPct ? pctText : "",
      fontSize,
      radius: Math.min(blockWidth, blockHeight) >= 18 ? 4 : Math.min(blockWidth, blockHeight) >= 10 ? 3 : 2,
      title: String(rect.name || rect.label || "") + " " + Format_Percent(rect.pct)
    });
  }

  const legendStops = Heat_Legend_Points.map((point) => ({ pct: point * clampPct, color: Color_Of(point * clampPct, clampPct) }));

  return {
    width: stageWidth,
    height: stageHeight,
    tiles,
    tailCount: isTail ? restList.length : 0,
    clampPct,
    legend: {
      stops: legendStops,
      ticks: legendStops.map((stop) => Tick_Label(stop.pct))
    }
  };
}

export { Heat_Stage_Inset_Total, Heat_Clamp_Min, Heat_Clamp_Max };

export default { Paint_Heat, Heat_Stage_Inset_Total };
