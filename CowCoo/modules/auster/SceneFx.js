import { Scene_Layout_Map } from "./SceneLayout.js";

const Fx_Byte_Limit = 40000;
const Front_Ratio = 3;
const Luma_Dark_Threshold = 0.35;
const Front_Salt = 0x5bd1e995;
const Rain_Base_Slant = 0.2;
const Rain_Wind_Slant = 0.5;
const Rng_Salt_Map = {
  rain: 0x1f3a5b71,
  snow: 0x2c7d4a13,
  hail: 0x3b91e2c7,
  dust: 0x4d2f8a55,
  petal: 0x5e6b1c39,
  leaf: 0x6a17c4e1,
  catkin: 0x7c93d5b7,
  lightning: 0x8d4e6f2a,
  heat: 0x9f21a8c3,
  tornado: 0xa5b7d9e5,
  wind: 0xb6c3e8f1
};
const Fx_Tint_Map = {
  rain: { light: "#3f5878", dark: "#e2ecff" },
  snow: { light: "#ffffff", dark: "#f6f9ff" },
  snowEdge: { light: "#7f97b8", dark: "#b9cbe6" },
  hail: { light: "#f3f8ff", dark: "#ffffff" },
  hailEdge: { light: "#6f86a6", dark: "#9db4e0" },
  wind: { light: "#5f7ea8", dark: "#e8f0ff" },
  heat: { light: "#fff6dc", dark: "#ffd9a0" },
  boltGlow: { light: "#bcd4ff", dark: "#9db4ff" },
  tornado: { light: "#6b7382", dark: "#9aa5b8" },
  tornadoEdge: { light: "#39404b", dark: "#dbe4f2" },
  catkin: { light: "#ffffff", dark: "#f2f6ff" },
  catkinEdge: { light: "#93a8c6", dark: "#c6d4ec" }
};
const Petal_Tint_List = ["#f9c9dc", "#f4a8c4", "#fde2ec"];
const Leaf_Tint_List = ["#e0a23c", "#c8642e", "#b8742a", "#d98b2b"];
const Petal_Shape = "M0 0Q4-6 9-1Q7 0 9 1Q4 6 0 0Z";
const Leaf_Shape = "M0 0Q6-6 13 0Q6 6 0 0Z";

const Mulberry_Rng = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

const roundTo = (value, digits = 1) => {
  const scale = 10 ** digits;
  const rounded = Math.round(Number(value) * scale) / scale;
  return String(rounded === 0 ? 0 : rounded);
};

const clamp01 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return num < 0 ? 0 : num > 1 ? 1 : num;
};

const pickRange = (rng, min, max) => min + (max - min) * rng();

const Luma_Of_Hex = (hex) => {
  const clean = typeof hex === "string" ? hex.trim().replace("#", "") : "";
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 1;
  const red = parseInt(clean.slice(0, 2), 16);
  const green = parseInt(clean.slice(2, 4), 16);
  const blue = parseInt(clean.slice(4, 6), 16);
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
};

const isDarkScene = (params) => {
  if (params?.luma === "dark") return true;
  if (params?.luma === "light") return false;
  return Luma_Of_Hex(params?.sky?.[0]) < Luma_Dark_Threshold;
};

const isInTextZone = (point, zones, pad) => zones.some((zone) => point[0] > zone.x - pad && point[0] < zone.x + zone.width + pad && point[1] > zone.y - pad && point[1] < zone.y + zone.height + pad);

const isSpanFree = (points, zones, pad) => points.every((point) => !isInTextZone(point, zones, pad));

const Pick_Free_Spot = (rng, bounds, zones, pad) => {
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const point = [pickRange(rng, bounds.x0, bounds.x1), pickRange(rng, bounds.y0, bounds.y1)];
    if (!isInTextZone(point, zones, pad)) return point;
  }
  return null;
};

const Front_Attempt_Ratio = 24;
const Front_Spot_Attempts = 64;
const Span_Sample_Gap = 4;
const Span_Min_Steps = 8;

const Pick_Front_Spot = (rng, bounds, zones, pad) => {
  for (let attempt = 0; attempt < Front_Spot_Attempts; attempt += 1) {
    const point = [pickRange(rng, bounds.x0, bounds.x1), pickRange(rng, bounds.y0, bounds.y1)];
    if (!isInTextZone(point, zones, pad)) return point;
  }
  return null;
};

const Steps_Of_Span = (span) => Math.max(Span_Min_Steps, Math.ceil(span / Span_Sample_Gap));

const Sample_Segment = (from, to) => {
  const steps = Steps_Of_Span(Math.hypot(to[0] - from[0], to[1] - from[1]));
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const ratio = i / steps;
    points.push([from[0] + (to[0] - from[0]) * ratio, from[1] + (to[1] - from[1]) * ratio]);
  }
  return points;
};

const Sample_Curve = (from, first, second, to) => {
  const span = Math.hypot(first[0] - from[0], first[1] - from[1]) + Math.hypot(second[0] - first[0], second[1] - first[1]) + Math.hypot(to[0] - second[0], to[1] - second[1]);
  const steps = Steps_Of_Span(span);
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const ratio = i / steps;
    const rest = 1 - ratio;
    const weightFrom = rest * rest * rest;
    const weightFirst = 3 * rest * rest * ratio;
    const weightSecond = 3 * rest * ratio * ratio;
    const weightTo = ratio * ratio * ratio;
    points.push([
      from[0] * weightFrom + first[0] * weightFirst + second[0] * weightSecond + to[0] * weightTo,
      from[1] * weightFrom + first[1] * weightFirst + second[1] * weightSecond + to[1] * weightTo
    ]);
  }
  return points;
};

const isPathClear = (points, zones, pad) => points.every((point) => !isInTextZone(point, zones, pad));

const Place_Front_Spot = (rng, ctx, bounds, pad) => {
  const first = Pick_Free_Spot(rng, bounds, ctx.textZones, pad);
  if (first === null) return null;
  if (!isInTextZone(first, ctx.cardZones, pad)) return first;
  for (let attempt = 0; attempt < Front_Attempt_Ratio; attempt += 1) {
    const moved = Pick_Front_Spot(rng, bounds, ctx.zones, pad);
    if (moved !== null) return moved;
  }
  return null;
};

const Place_Front_Mark = (rng, ctx, bounds, pad, shape) => {
  const first = Pick_Free_Spot(rng, bounds, ctx.textZones, pad);
  if (first === null) return null;
  const firstShape = shape(first);
  if (!isPathClear(firstShape.points, ctx.textZones, pad)) return null;
  if (isPathClear(firstShape.points, ctx.cardZones, pad)) return firstShape;
  for (let attempt = 0; attempt < Front_Attempt_Ratio; attempt += 1) {
    const moved = Pick_Front_Spot(rng, bounds, ctx.zones, pad);
    if (moved === null) continue;
    const movedShape = shape(moved);
    if (isPathClear(movedShape.points, ctx.zones, pad)) return movedShape;
  }
  return null;
};

const Path_Of_Points = (points) => "M" + points.map((point) => `${roundTo(point[0])} ${roundTo(point[1])}`).join("L");

const Front_Count = (count) => Math.floor(count / Front_Ratio);
const Count_Rain_Long = (rain) => Math.round(rain * 34);
const Count_Snow_Big = (snow) => Math.round(snow * 30);
const Count_Hail = (hail) => Math.round(hail * 84);
const Count_Hail_Mark = (hail) => Math.round(hail * 26);
const Count_Dust_Streak = (dust, wind) => Math.round(dust * (8 + wind * 16));
const Count_Dust_Grain = (dust) => Math.round(dust * 84);
const Count_Petal = (petal) => Math.round(petal * 44);
const Count_Leaf = (leaf) => Math.round(leaf * 42);
const Count_Catkin = (catkin) => Math.round(catkin * 24);
const Count_Wind_Arc = (wind) => Math.round(wind * 18);
const Count_Tornado_Debris = (power) => Math.round(8 + power * 26);

const Build_Fx_Context = (params, layout, layer) => {
  const safeParams = params ?? {};
  const safeLayout = layout ?? Scene_Layout_Map;
  const canvas = safeLayout.Canvas ?? { x: 0, y: 0, width: 1280, height: 720 };
  const ground = safeLayout.Ground_Band ?? { x: 0, y: 650, width: 1280, height: 70 };
  const wind = clamp01(safeParams.wind);
  const windDir = Number(safeParams.windDir) < 0 ? -1 : 1;
  const seed = (Number(safeParams.seed) || 0) >>> 0;
  const isFront = layer === "front";
  const textZones = safeLayout.Text_Zones ?? [];
  const cardZones = safeLayout.Card_Zones ?? [];
  return {
    isFront,
    canvas,
    ground,
    horizon: Number(safeLayout.Horizon_Y) || 650,
    zones: isFront ? [...textZones, ...cardZones] : textZones,
    textZones,
    cardZones,
    dark: isDarkScene(safeParams),
    wind,
    windDir,
    slant: wind * 0.62 * windDir,
    rainSlant: (Rain_Base_Slant + wind * Rain_Wind_Slant) * windDir,
    rain: clamp01(safeParams.rain),
    snow: clamp01(safeParams.snow),
    hail: clamp01(safeParams.hail),
    dust: clamp01(safeParams.dust),
    petal: clamp01(safeParams.petal),
    leaf: clamp01(safeParams.leaf),
    catkin: clamp01(safeParams.catkin),
    tornado: clamp01(safeParams.tornado),
    lightning: clamp01(safeParams.lightning),
    heat: clamp01(safeParams.heat),
    dustColor: typeof safeParams.dustColor === "string" ? safeParams.dustColor : "#c9a063",
    defs: [],
    rng: (name) => Mulberry_Rng((seed ^ (Rng_Salt_Map[name] ?? 0) ^ (isFront ? Front_Salt : 0)) >>> 0)
  };
};

const Tint_Of = (ctx, key) => Fx_Tint_Map[key][ctx.dark ? "dark" : "light"];

const Build_Streak_Tile = (ctx, id, rng, spec) => {
  const lines = [];
  for (let i = 0; i < spec.count; i += 1) {
    const len = pickRange(rng, spec.lenMin, spec.lenMax);
    const x = roundTo(pickRange(rng, 2, spec.w - 2));
    const y = roundTo(pickRange(rng, 2, spec.h - len - 2));
    const drift = roundTo(len * pickRange(rng, -spec.jitter, spec.jitter));
    lines.push(`<path d="M${x} ${y}l${drift} ${roundTo(len)}" stroke-opacity="${roundTo(pickRange(rng, spec.opMin, spec.opMax), 2)}" stroke-width="${roundTo(pickRange(rng, spec.widthMin, spec.widthMax), 2)}"/>`);
  }
  ctx.defs.push(`<pattern id="${id}" width="${spec.w}" height="${spec.h}" patternUnits="userSpaceOnUse" patternTransform="rotate(${spec.angle})"><g fill="none" stroke="${spec.tint}" stroke-linecap="round">${lines.join("")}</g></pattern>`);
  return `<rect x="${ctx.canvas.x}" y="${ctx.canvas.y}" width="${ctx.canvas.width}" height="${ctx.canvas.height}" fill="url(#${id})"/>`;
};

const Build_Flake_Tile = (ctx, id, rng, spec) => {
  const dots = [];
  for (let i = 0; i < spec.count; i += 1) {
    const radius = pickRange(rng, spec.rMin, spec.rMax);
    const centerX = roundTo(pickRange(rng, radius + 1, spec.w - radius - 1));
    const centerY = roundTo(pickRange(rng, radius + 1, spec.h - radius - 1));
    dots.push(`<circle cx="${centerX}" cy="${centerY}" r="${roundTo(radius, 2)}" fill-opacity="${roundTo(pickRange(rng, spec.opMin, spec.opMax), 2)}"/>`);
  }
  ctx.defs.push(`<pattern id="${id}" width="${spec.w}" height="${spec.h}" patternUnits="userSpaceOnUse" patternTransform="rotate(${spec.angle})"><g fill="${spec.fill}"${spec.edge}>${dots.join("")}</g></pattern>`);
  return `<rect x="${ctx.canvas.x}" y="${ctx.canvas.y}" width="${ctx.canvas.width}" height="${ctx.canvas.height}" fill="url(#${id})"/>`;
};
const Build_Rain_Back = (ctx) => {
  if (ctx.rain <= 0.02) return [];
  const rng = ctx.rng("rain");
  const tint = Tint_Of(ctx, "rain");
  const baseAngle = (-Math.atan(ctx.rainSlant) * 180) / Math.PI;
  const parts = [];
  const Rain_Tile_A = { w: 347, h: 331, count: Math.round(6 + ctx.rain * 29), lenMin: 9, lenMax: 24, widthMin: 0.6, widthMax: 1, opMin: 0.24, opMax: 0.54, jitter: 0.16, angle: roundTo(baseAngle, 2), tint };
  const Rain_Tile_B = { w: 229, h: 263, count: Math.round(7 + ctx.rain * 16), lenMin: 18, lenMax: 40, widthMin: 0.8, widthMax: 1.3, opMin: 0.3, opMax: 0.62, jitter: 0.12, angle: roundTo(baseAngle * 0.78, 2), tint };
  const Rain_Tile_C = { w: 149, h: 211, count: Math.round(4 + ctx.rain * 9), lenMin: 34, lenMax: 62, widthMin: 0.7, widthMax: 1.1, opMin: 0.22, opMax: 0.46, jitter: 0.08, angle: roundTo(baseAngle * 1.22, 2), tint };
  parts.push(Build_Streak_Tile(ctx, "fx-back-rain-a", rng, Rain_Tile_A));
  parts.push(Build_Streak_Tile(ctx, "fx-back-rain-b", rng, Rain_Tile_B));
  parts.push(Build_Streak_Tile(ctx, "fx-back-rain-c", rng, Rain_Tile_C));
  const longLines = [];
  const longCount = Count_Rain_Long(ctx.rain);
  for (let i = 0; i < longCount; i += 1) {
    const x = pickRange(rng, -80, ctx.canvas.width + 40);
    const y = pickRange(rng, -120, ctx.canvas.height - 40);
    const len = pickRange(rng, 54, 132);
    const drift = ctx.rainSlant * len * pickRange(rng, 0.86, 1.14);
    longLines.push(`<path d="M${roundTo(x)} ${roundTo(y)}l${roundTo(drift)} ${roundTo(len)}" stroke-opacity="${roundTo(pickRange(rng, 0.3, 0.62), 2)}" stroke-width="${roundTo(pickRange(rng, 0.9, 1.5), 2)}"/>`);
  }
  parts.push(`<g fill="none" stroke="${tint}" stroke-linecap="round">${longLines.join("")}</g>`);
  return parts;
};

const Build_Snow_Back = (ctx) => {
  if (ctx.snow <= 0.02) return [];
  const rng = ctx.rng("snow");
  const fill = Tint_Of(ctx, "snow");
  const edge = ctx.dark ? "" : ` stroke="${Tint_Of(ctx, "snowEdge")}" stroke-opacity=".45" stroke-width=".5"`;
  const angle = roundTo((-Math.atan(ctx.slant * 0.55) * 180) / Math.PI, 2);
  const parts = [];
  const Snow_Tile_A = { w: 236, h: 236, count: Math.round(4 + ctx.snow * 14), rMin: 0.9, rMax: 2.2, opMin: 0.5, opMax: 0.95, angle, fill, edge };
  const Snow_Tile_B = { w: 151, h: 173, count: Math.round(2 + ctx.snow * 6), rMin: 2.2, rMax: 3.4, opMin: 0.3, opMax: 0.6, angle, fill, edge };
  parts.push(Build_Flake_Tile(ctx, "fx-back-snow-a", rng, Snow_Tile_A));
  parts.push(Build_Flake_Tile(ctx, "fx-back-snow-b", rng, Snow_Tile_B));
  const soft = [];
  const stars = [];
  const bigCount = Count_Snow_Big(ctx.snow);
  for (let i = 0; i < bigCount; i += 1) {
    const x = roundTo(pickRange(rng, -20, ctx.canvas.width + 20));
    const y = roundTo(pickRange(rng, -10, ctx.canvas.height + 10));
    const radius = roundTo(pickRange(rng, 2.6, 5.4), 2);
    if (i % 2 === 0) {
      soft.push(`<circle cx="${x}" cy="${y}" r="${roundTo(Number(radius) * 1.9, 2)}" fill-opacity=".14"/><circle cx="${x}" cy="${y}" r="${radius}" fill-opacity=".72"/>`);
    } else {
      const arm = roundTo(Number(radius) * 0.7, 2);
      const spin = roundTo(pickRange(rng, 0, 180), 0);
      stars.push(`<path d="M-${radius} 0H${radius}M0 -${radius}V${radius}M-${arm} -${arm}L${arm} ${arm}M-${arm} ${arm}L${arm} -${arm}" transform="translate(${x} ${y}) rotate(${spin})"/>`);
    }
  }
  if (soft.length > 0) parts.push(`<g fill="${fill}"${edge}>${soft.join("")}</g>`);
  if (stars.length > 0) parts.push(`<g fill="none" stroke="${fill}" stroke-opacity=".82" stroke-width="1.1" stroke-linecap="round">${stars.join("")}</g>`);
  return parts;
};

const Build_Hail_Back = (ctx) => {
  if (ctx.hail <= 0.02) return [];
  const rng = ctx.rng("hail");
  const fill = Tint_Of(ctx, "hail");
  const edge = Tint_Of(ctx, "hailEdge");
  const parts = [];
  const stones = [];
  const trails = [];
  const stoneCount = Count_Hail(ctx.hail);
  for (let i = 0; i < stoneCount; i += 1) {
    const x = pickRange(rng, 0, ctx.canvas.width);
    const y = pickRange(rng, 0, ctx.ground.y + ctx.ground.height - 14);
    const radius = pickRange(rng, 2.6, 6.4);
    stones.push(`<circle cx="${roundTo(x)}" cy="${roundTo(y)}" r="${roundTo(radius, 2)}"/>`);
    const len = pickRange(rng, radius * 3, radius * 6.5);
    trails.push(`<path d="M${roundTo(x - ctx.rainSlant * len)} ${roundTo(y - len)}L${roundTo(x)} ${roundTo(y)}"/>`);
  }
  if (stones.length > 0) parts.push(`<g fill="${fill}" stroke="${edge}" stroke-opacity=".7" stroke-width=".9">${stones.join("")}</g>`);
  if (trails.length > 0) parts.push(`<g fill="none" stroke="${edge}" stroke-opacity=".38" stroke-width="1.3" stroke-linecap="round">${trails.join("")}</g>`);
  const marks = [];
  const hops = [];
  const chips = [];
  const markCount = Count_Hail_Mark(ctx.hail);
  for (let i = 0; i < markCount; i += 1) {
    const spot = Pick_Free_Spot(rng, { x0: 10, x1: ctx.canvas.width - 10, y0: ctx.ground.y + 6, y1: ctx.ground.y + ctx.ground.height - 8 }, ctx.zones, 10);
    if (!spot) continue;
    const rx = pickRange(rng, 5, 12);
    const hop = pickRange(rng, 8, 22);
    marks.push(`<ellipse cx="${roundTo(spot[0])}" cy="${roundTo(spot[1])}" rx="${roundTo(rx, 2)}" ry="${roundTo(rx * 0.32, 2)}"/>`);
    hops.push(`<path d="M${roundTo(spot[0] - rx)} ${roundTo(spot[1])}q${roundTo(rx)} ${roundTo(-hop)} ${roundTo(rx * 2)} 0"/>`);
    chips.push(`<circle cx="${roundTo(spot[0] + rx * 1.3)}" cy="${roundTo(spot[1] - hop * 0.7)}" r="${roundTo(pickRange(rng, 0.8, 1.6), 2)}"/>`);
  }
  if (marks.length > 0) parts.push(`<g fill="${fill}" fill-opacity=".3" stroke="#ffffff" stroke-opacity=".72" stroke-width="1.1">${marks.join("")}</g>`);
  if (hops.length > 0) parts.push(`<g fill="none" stroke="#ffffff" stroke-opacity=".46" stroke-width="1.1" stroke-linecap="round">${hops.join("")}</g>`);
  if (chips.length > 0) parts.push(`<g fill="#ffffff" fill-opacity=".74">${chips.join("")}</g>`);
  return parts;
};

const Build_Dust_Back = (ctx) => {
  if (ctx.dust <= 0.02) return [];
  const rng = ctx.rng("dust");
  const tint = ctx.dustColor;
  const parts = [];
  ctx.defs.push(`<radialGradient id="fx-back-dust"><stop offset="0" stop-color="${tint}" stop-opacity=".62"/><stop offset=".55" stop-color="${tint}" stop-opacity=".26"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient>`);
  const blobCount = Math.round(3 + ctx.dust * 6);
  for (let i = 0; i < blobCount; i += 1) {
    const centerX = roundTo(pickRange(rng, -60, ctx.canvas.width + 60));
    const centerY = roundTo(pickRange(rng, ctx.horizon - 320, ctx.horizon + 40));
    const rx = roundTo(pickRange(rng, 150, 360));
    const ry = roundTo(pickRange(rng, 28, 78));
    const tilt = roundTo(pickRange(rng, -6, 6));
    parts.push(`<ellipse cx="${centerX}" cy="${centerY}" rx="${rx}" ry="${ry}" fill="url(#fx-back-dust)" opacity="${roundTo(0.34 + ctx.dust * 0.5, 2)}" transform="rotate(${tilt} ${centerX} ${centerY})"/>`);
  }
  const streaks = [];
  const streakCount = Count_Dust_Streak(ctx.dust, ctx.wind);
  for (let i = 0; i < streakCount; i += 1) {
    const len = pickRange(rng, 140, 460);
    const startX = pickRange(rng, -60, ctx.canvas.width - 60);
    const startY = pickRange(rng, ctx.horizon - 430, ctx.horizon + 50);
    const bend = pickRange(rng, -26, 26);
    streaks.push(
      `<path d="M${roundTo(startX)} ${roundTo(startY)}C${roundTo(startX + ctx.windDir * len * 0.35)} ${roundTo(startY + bend)} ${roundTo(startX + ctx.windDir * len * 0.7)} ${roundTo(startY - bend)} ${roundTo(startX + ctx.windDir * len)} ${roundTo(startY)}" stroke-opacity="${roundTo(pickRange(rng, 0.18, 0.44), 2)}" stroke-width="${roundTo(pickRange(rng, 1, 2.4), 2)}"/>`
    );
  }
  if (streaks.length > 0) parts.push(`<g fill="none" stroke="${tint}" stroke-linecap="round">${streaks.join("")}</g>`);
  const grains = [];
  const grainCount = Count_Dust_Grain(ctx.dust);
  let placed = 0;
  let cluster = 0;
  while (placed < grainCount && cluster < 48) {
    const centerX = pickRange(rng, 0, ctx.canvas.width);
    const centerY = pickRange(rng, ctx.horizon - 390, ctx.horizon + 60);
    const size = Math.min(grainCount - placed, Math.round(pickRange(rng, 5, 11)));
    const spread = pickRange(rng, 40, 130);
    for (let j = 0; j < size; j += 1) {
      const x = centerX + pickRange(rng, -spread, spread) + ctx.windDir * pickRange(rng, 0, 40);
      const y = centerY + pickRange(rng, -16, 16);
      grains.push(`<circle cx="${roundTo(x)}" cy="${roundTo(y)}" r="${roundTo(pickRange(rng, 0.9, 2.1), 2)}" fill-opacity="${roundTo(pickRange(rng, 0.45, 0.85), 2)}"/>`);
    }
    placed += size;
    cluster += 1;
  }
  if (grains.length > 0) parts.push(`<g fill="${tint}">${grains.join("")}</g>`);
  return parts;
};
const Build_Heat_Back = (ctx) => {
  if (ctx.heat <= 0.05) return [];
  const rng = ctx.rng("heat");
  const tint = Tint_Of(ctx, "heat");
  const ripples = [];
  const plumes = [];
  const rippleCount = Math.round(4 + ctx.heat * 6);
  for (let i = 0; i < rippleCount; i += 1) {
    const y = pickRange(rng, ctx.horizon - 96, ctx.horizon + 42);
    const x = pickRange(rng, -60, ctx.canvas.width - 160);
    const len = pickRange(rng, 180, 460);
    const step = pickRange(rng, 26, 46);
    const amp = pickRange(rng, 2, 5.5);
    const bumps = Math.max(2, Math.round(len / step));
    const stepValue = roundTo(len / bumps);
    const span = [[x, y], [x + len / 2, y], [x + len, y]];
    if (!isSpanFree(span, ctx.zones, 6)) continue;
    let pathData = `M${roundTo(x)} ${roundTo(y)}q${roundTo(stepValue / 2)} ${roundTo(-amp)} ${stepValue} 0`;
    for (let j = 1; j < bumps; j += 1) pathData += `t${stepValue} 0`;
    ripples.push(`<path d="${pathData}" stroke-opacity="${roundTo(pickRange(rng, 0.2, 0.42), 2)}" stroke-width="${roundTo(pickRange(rng, 1.1, 2.2), 2)}"/>`);
  }
  const plumeCount = Math.round(1 + ctx.heat * 3);
  for (let i = 0; i < plumeCount; i += 1) {
    const x = pickRange(rng, 40, ctx.canvas.width - 40);
    const y = pickRange(rng, ctx.horizon - 6, ctx.horizon + 44);
    const height = pickRange(rng, 50, 120);
    const amp = pickRange(rng, 3, 7);
    const steps = Math.max(2, Math.round(height / 24));
    const stepValue = roundTo(height / steps);
    const span = [[x, y], [x, y - height / 2], [x, y - height]];
    if (!isSpanFree(span, ctx.zones, 6)) continue;
    let pathData = `M${roundTo(x)} ${roundTo(y)}q${roundTo(amp)} ${roundTo(-stepValue / 2)} 0 ${roundTo(-stepValue)}`;
    for (let j = 1; j < steps; j += 1) pathData += `t0 ${roundTo(-stepValue)}`;
    plumes.push(`<path d="${pathData}" stroke-opacity="${roundTo(pickRange(rng, 0.16, 0.3), 2)}" stroke-width="${roundTo(pickRange(rng, 1, 1.8), 2)}"/>`);
  }
  const parts = [];
  if (ripples.length > 0) parts.push(`<g fill="none" stroke="${tint}" stroke-linecap="round">${ripples.join("")}</g>`);
  if (plumes.length > 0) parts.push(`<g fill="none" stroke="${tint}" stroke-linecap="round">${plumes.join("")}</g>`);
  return parts;
};

const Build_Tornado_Back = (ctx) => {
  const power = ctx.tornado;
  if (power <= 0.02) return [];
  const rng = ctx.rng("tornado");
  const fill = Tint_Of(ctx, "tornado");
  const edge = Tint_Of(ctx, "tornadoEdge");
  const topY = pickRange(rng, 96, 150);
  const baseY = ctx.horizon - 6;
  const centerX = pickRange(rng, 380, 900);
  const topRx = 120 + power * 110;
  const phase = pickRange(rng, 0, 6.28);
  const lean = ctx.slant * 70;
  const Spine_At = (ratio) => {
    const radius = 9 + topRx * (1 - ratio) ** 1.8 + topRx * 0.07 * Math.sin(Math.PI * ratio);
    const x = centerX + lean * (1 - ratio) + Math.sin(ratio * 6.5 + phase) * 28 * (1 - ratio * 0.45);
    return { x, y: topY + (baseY - topY) * ratio, radius, squash: Math.max(3, radius * 0.22) };
  };
  const rings = [];
  const bands = [];
  const ringCount = Math.round(14 + power * 8);
  for (let i = 0; i < ringCount; i += 1) {
    const spine = Spine_At(i / (ringCount - 1));
    rings.push(
      `<ellipse cx="${roundTo(spine.x)}" cy="${roundTo(spine.y)}" rx="${roundTo(spine.radius)}" ry="${roundTo(spine.squash)}" fill-opacity="${roundTo(0.14 + 0.1 * rng(), 2)}" stroke-opacity="${roundTo(0.22 + 0.16 * rng(), 2)}"/>`
    );
    if (i % 2 === 1) bands.push(`<path d="M${roundTo(spine.x - spine.radius)} ${roundTo(spine.y)}A${roundTo(spine.radius)} ${roundTo(spine.squash)} 0 0 0 ${roundTo(spine.x + spine.radius)} ${roundTo(spine.y)}"/>`);
  }
  const debris = [];
  const chips = [];
  const debrisCount = Count_Tornado_Debris(power);
  for (let i = 0; i < debrisCount; i += 1) {
    const spine = Spine_At(Math.min(1, pickRange(rng, 0.1, 1.05)));
    const angle = pickRange(rng, 0, 6.28);
    const reach = pickRange(rng, 1.1, 2.4);
    const pointX = roundTo(spine.x + Math.cos(angle) * spine.radius * reach);
    const pointY = roundTo(spine.y + Math.sin(angle) * spine.radius * reach * 0.35);
    if (i % 3 === 0) {
      const len = pickRange(rng, 5, 14);
      chips.push(`<path d="M${pointX} ${pointY}l${roundTo(len * Math.cos(angle))} ${roundTo(len * Math.sin(angle) * 0.4)}"/>`);
    } else {
      debris.push(`<circle cx="${pointX}" cy="${pointY}" r="${roundTo(pickRange(rng, 1, 2.8), 2)}" fill-opacity="${roundTo(pickRange(rng, 0.45, 0.85), 2)}"/>`);
    }
  }
  const skirt = [];
  for (let i = 0; i < 4; i += 1) {
    const x = centerX + pickRange(rng, -80, 80);
    const y = baseY + pickRange(rng, 0, 14);
    const rx = pickRange(rng, 46, 110);
    if (isInTextZone([x, y], ctx.zones, rx * 0.3)) continue;
    skirt.push(`<ellipse cx="${roundTo(x)}" cy="${roundTo(y)}" rx="${roundTo(rx)}" ry="${roundTo(rx * 0.24)}" fill-opacity="${roundTo(0.24 + 0.14 * rng(), 2)}"/>`);
  }
  const parts = [];
  parts.push(`<g fill="${fill}" stroke="${edge}" stroke-width="1">${rings.join("")}</g>`);
  if (bands.length > 0) parts.push(`<g fill="none" stroke="${edge}" stroke-opacity=".42" stroke-width="1.4" stroke-linecap="round">${bands.join("")}</g>`);
  if (skirt.length > 0) parts.push(`<g fill="${fill}">${skirt.join("")}</g>`);
  if (debris.length > 0) parts.push(`<g fill="${edge}">${debris.join("")}</g>`);
  if (chips.length > 0) parts.push(`<g fill="none" stroke="${edge}" stroke-opacity=".7" stroke-width="1.3" stroke-linecap="round">${chips.join("")}</g>`);
  return parts;
};

const Build_Lightning_Back = (ctx) => {
  const power = ctx.lightning;
  if (power <= 0.02) return [];
  const rng = ctx.rng("lightning");
  const glowTint = Tint_Of(ctx, "boltGlow");
  const parts = [];
  const glowGroup = [];
  ctx.defs.push(
    `<filter id="fx-back-glow" filterUnits="userSpaceOnUse" x="${ctx.canvas.x}" y="${ctx.canvas.y}" width="${ctx.canvas.width}" height="${ctx.canvas.height}"><feGaussianBlur stdDeviation="7"/></filter>`
  );
  ctx.defs.push(
    `<radialGradient id="fx-back-flash"><stop offset="0" stop-color="#ffffff" stop-opacity=".72"/><stop offset=".5" stop-color="${glowTint}" stop-opacity=".28"/><stop offset="1" stop-color="${glowTint}" stop-opacity="0"/></radialGradient>`
  );
  const boltCount = power >= 0.75 ? 2 : 1;
  let firstX = 0;
  for (let boltIndex = 0; boltIndex < boltCount; boltIndex += 1) {
    const mainX = boltIndex === 0 ? pickRange(rng, 150, 1130) : firstX > 640 ? pickRange(rng, 120, 520) : pickRange(rng, 760, 1160);
    if (boltIndex === 0) firstX = mainX;
    const topY = pickRange(rng, 4, 40);
    const endY = boltIndex === 0 ? pickRange(rng, 330, 560) : pickRange(rng, 200, 380);
    const points = [[mainX, topY]];
    let x = mainX;
    let y = topY;
    while (y < endY) {
      const stepY = pickRange(rng, 18, 44);
      const stepX = pickRange(rng, -26, 26) + ctx.slant * stepY * 0.35;
      x += stepX;
      y += stepY;
      points.push([x, y]);
    }
    const mainPath = Path_Of_Points(points);
    const Glow_Widths = boltIndex === 0 ? [26, 13, 6] : [16, 8];
    const Glow_Opacity = boltIndex === 0 ? [0.06, 0.1, 0.22] : [0.05, 0.12];
    for (let glowIndex = 0; glowIndex < Glow_Widths.length; glowIndex += 1) {
      glowGroup.push(
        `<path d="${mainPath}" fill="none" stroke="${glowTint}" stroke-opacity="${Glow_Opacity[glowIndex]}" stroke-width="${Glow_Widths[glowIndex]}" stroke-linejoin="round" stroke-linecap="round"/>`
      );
    }
    parts.push(
      `<path d="${mainPath}" fill="none" stroke="#ffffff" stroke-opacity="${boltIndex === 0 ? 0.95 : 0.62}" stroke-width="${boltIndex === 0 ? 2.4 : 1.4}" stroke-linejoin="round" stroke-linecap="round"/>`
    );
    const branchCount = boltIndex === 0 ? Math.round(2 + power * 2) : 1;
    for (let i = 0; i < branchCount; i += 1) {
      const anchorIndex = Math.max(1, Math.min(points.length - 2, Math.round(pickRange(rng, 1, Math.max(1, points.length - 2)))));
      const anchor = points[anchorIndex] ?? points[points.length - 1];
      const side = rng() < 0.5 ? -1 : 1;
      const segments = Math.round(pickRange(rng, 2, 5));
      const branchPoints = [anchor];
      let branchX = anchor[0];
      let branchY = anchor[1];
      for (let j = 0; j < segments; j += 1) {
        branchX += side * pickRange(rng, 8, 30);
        branchY = Math.min(ctx.horizon - 12, branchY + pickRange(rng, 10, 28));
        branchPoints.push([branchX, branchY]);
      }
      const branchPath = Path_Of_Points(branchPoints);
      glowGroup.push(`<path d="${branchPath}" fill="none" stroke="${glowTint}" stroke-opacity=".13" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`);
      parts.push(
        `<path d="${branchPath}" fill="none" stroke="#ffffff" stroke-opacity="${boltIndex === 0 ? 0.78 : 0.48}" stroke-width="${boltIndex === 0 ? 1.2 : 0.9}" stroke-linejoin="round" stroke-linecap="round"/>`
      );
    }
    parts.push(
      `<ellipse cx="${roundTo(mainX)}" cy="${roundTo(topY + 18)}" rx="${roundTo(230 + power * 130)}" ry="${roundTo(110 + power * 60)}" fill="url(#fx-back-flash)" opacity="${roundTo(boltIndex === 0 ? 0.28 + power * 0.32 : 0.24, 2)}"/>`
    );
  }
  return [`<g filter="url(#fx-back-glow)">${glowGroup.join("")}</g>`, ...parts];
};

const Build_Wind_Back = (ctx) => {
  if (ctx.wind <= 0.05) return [];
  const rng = ctx.rng("wind");
  const tint = Tint_Of(ctx, "wind");
  const arcs = [];
  const count = Count_Wind_Arc(ctx.wind);
  for (let i = 0; i < count; i += 1) {
    const len = pickRange(rng, 180, 520);
    const startX = ctx.windDir > 0 ? pickRange(rng, -80, ctx.canvas.width - 100) : pickRange(rng, 100, ctx.canvas.width + 80);
    const startY = pickRange(rng, 30, ctx.horizon + 40);
    const bend = pickRange(rng, -34, 34);
    let pathData = `M${roundTo(startX)} ${roundTo(startY)}C${roundTo(startX + ctx.windDir * len * 0.34)} ${roundTo(startY + bend)} ${roundTo(startX + ctx.windDir * len * 0.68)} ${roundTo(startY - bend)} ${roundTo(startX + ctx.windDir * len)} ${roundTo(startY)}`;
    if (i % 3 === 0) pathData += `c${roundTo(ctx.windDir * 16)} -8 ${roundTo(ctx.windDir * 22)} -22 ${roundTo(ctx.windDir * 6)} -26`;
    arcs.push(`<path d="${pathData}" stroke-opacity="${roundTo(pickRange(rng, 0.16, 0.4), 2)}" stroke-width="${roundTo(pickRange(rng, 0.9, 2.1), 2)}"/>`);
  }
  return [`<g fill="none" stroke="${tint}" stroke-linecap="round">${arcs.join("")}</g>`];
};

const Build_Petal_Back = (ctx) => {
  if (ctx.petal <= 0.02) return [];
  const rng = ctx.rng("petal");
  const parts = [];
  const count = Count_Petal(ctx.petal);
  for (let i = 0; i < count; i += 1) {
    const x = roundTo(pickRange(rng, -30, ctx.canvas.width + 30));
    const y = roundTo(pickRange(rng, -20, ctx.canvas.height - 10));
    const spin = roundTo(pickRange(rng, 0, 360), 0);
    const scale = roundTo(pickRange(rng, 1.3, 2.6), 2);
    parts.push(
      `<path d="${Petal_Shape}" transform="translate(${x} ${y}) rotate(${spin}) scale(${scale})" fill="${Petal_Tint_List[i % Petal_Tint_List.length]}" fill-opacity="${roundTo(pickRange(rng, 0.66, 0.92), 2)}" stroke="#e58fb0" stroke-opacity=".5" stroke-width=".4"/>`
    );
  }
  return parts;
};

const Build_Leaf_Back = (ctx) => {
  if (ctx.leaf <= 0.02) return [];
  const rng = ctx.rng("leaf");
  const parts = [];
  const count = Count_Leaf(ctx.leaf);
  for (let i = 0; i < count; i += 1) {
    const x = roundTo(pickRange(rng, -30, ctx.canvas.width + 30));
    const y = roundTo(pickRange(rng, -20, ctx.canvas.height - 10));
    const spin = roundTo(pickRange(rng, 0, 360), 0);
    const scale = roundTo(pickRange(rng, 1.1, 2.3), 2);
    parts.push(
      `<path d="${Leaf_Shape}" transform="translate(${x} ${y}) rotate(${spin}) scale(${scale})" fill="${Leaf_Tint_List[i % Leaf_Tint_List.length]}" fill-opacity="${roundTo(pickRange(rng, 0.74, 0.94), 2)}" stroke="#6b3410" stroke-opacity=".5" stroke-width=".5"/>`
    );
  }
  return parts;
};

const Build_Catkin_Back = (ctx) => {
  if (ctx.catkin <= 0.02) return [];
  const rng = ctx.rng("catkin");
  const tint = Tint_Of(ctx, "catkin");
  const edge = ctx.dark ? "" : ` stroke="${Tint_Of(ctx, "catkinEdge")}" stroke-opacity=".5" stroke-width=".4"`;
  const halos = [];
  const dots = [];
  const count = Count_Catkin(ctx.catkin);
  for (let i = 0; i < count; i += 1) {
    const x = pickRange(rng, 0, ctx.canvas.width);
    const y = pickRange(rng, 0, ctx.canvas.height);
    halos.push(`<circle cx="${roundTo(x)}" cy="${roundTo(y)}" r="${roundTo(pickRange(rng, 3.5, 7), 2)}"/>`);
    for (let j = 0; j < 3; j += 1) {
      dots.push(`<circle cx="${roundTo(x + pickRange(rng, -4.5, 4.5))}" cy="${roundTo(y + pickRange(rng, -4.5, 4.5))}" r="${roundTo(pickRange(rng, 0.7, 1.4), 2)}"/>`);
    }
  }
  const parts = [];
  if (halos.length > 0) parts.push(`<g fill="${tint}" fill-opacity=".26"${edge}>${halos.join("")}</g>`);
  if (dots.length > 0) parts.push(`<g fill="${tint}" fill-opacity=".92"${edge}>${dots.join("")}</g>`);
  return parts;
};
const Build_Rain_Front = (ctx) => {
  const count = Front_Count(Count_Rain_Long(ctx.rain));
  if (count <= 0) return [];
  const rng = ctx.rng("rain");
  const tint = Tint_Of(ctx, "rain");
  const streaks = [];
  for (let i = 0; i < count; i += 1) {
    const len = pickRange(rng, 70, 140);
    const placed = Place_Front_Mark(rng, ctx, { x0: -40, x1: ctx.canvas.width + 40, y0: -60, y1: ctx.canvas.height - 80 }, 14, (start) => {
      const drift = ctx.rainSlant * len * pickRange(rng, 0.88, 1.12);
      const end = [start[0] + drift, start[1] + len];
      return { points: Sample_Segment(start, end), mark: `M${roundTo(start[0])} ${roundTo(start[1])}l${roundTo(drift)} ${roundTo(len)}`, origin: start };
    });
    if (!placed) continue;
    streaks.push(`<path d="${placed.mark}" stroke-opacity="${roundTo(pickRange(rng, 0.42, 0.7), 2)}" stroke-width="${roundTo(pickRange(rng, 1.2, 2), 2)}"/>`);
  }
  if (streaks.length === 0) return [];
  return [`<g fill="none" stroke="${tint}" stroke-linecap="round">${streaks.join("")}</g>`];
};

const Build_Snow_Front = (ctx) => {
  const count = Front_Count(Count_Snow_Big(ctx.snow));
  if (count <= 0) return [];
  const rng = ctx.rng("snow");
  const fill = Tint_Of(ctx, "snow");
  const edge = ctx.dark ? "" : ` stroke="${Tint_Of(ctx, "snowEdge")}" stroke-opacity=".5" stroke-width=".6"`;
  const flakes = [];
  for (let i = 0; i < count; i += 1) {
    const radius = pickRange(rng, 2.4, 5.6);
    const spot = Place_Front_Spot(rng, ctx, { x0: 0, x1: ctx.canvas.width, y0: 0, y1: ctx.canvas.height }, radius + 10);
    if (!spot) continue;
    flakes.push(`<circle cx="${roundTo(spot[0])}" cy="${roundTo(spot[1])}" r="${roundTo(radius, 2)}" fill-opacity="${roundTo(pickRange(rng, 0.46, 0.9), 2)}"/>`);
  }
  if (flakes.length === 0) return [];
  return [`<g fill="${fill}"${edge}>${flakes.join("")}</g>`];
};

const Build_Hail_Front = (ctx) => {
  const count = Front_Count(Count_Hail(ctx.hail));
  if (count <= 0) return [];
  const rng = ctx.rng("hail");
  const fill = Tint_Of(ctx, "hail");
  const edge = Tint_Of(ctx, "hailEdge");
  const stones = [];
  const trails = [];
  for (let i = 0; i < count; i += 1) {
    const radius = pickRange(rng, 3, 6.2);
    const placed = Place_Front_Mark(rng, ctx, { x0: 0, x1: ctx.canvas.width, y0: 30, y1: ctx.canvas.height - 20 }, radius + 12, (spot) => {
      const len = pickRange(rng, radius * 3, radius * 6);
      const head = [spot[0] - ctx.rainSlant * len, spot[1] - len];
      return { points: Sample_Segment(head, spot), mark: `M${roundTo(head[0])} ${roundTo(head[1])}L${roundTo(spot[0])} ${roundTo(spot[1])}`, origin: spot };
    });
    if (!placed) continue;
    stones.push(`<circle cx="${roundTo(placed.origin[0])}" cy="${roundTo(placed.origin[1])}" r="${roundTo(radius, 2)}"/>`);
    trails.push(`<path d="${placed.mark}"/>`);
  }
  if (stones.length === 0) return [];
  return [
    `<g fill="none" stroke="${fill}" stroke-opacity=".4" stroke-width="1.8" stroke-linecap="round">${trails.join("")}</g>`,
    `<g fill="${fill}" stroke="${edge}" stroke-opacity=".6" stroke-width=".9">${stones.join("")}</g>`
  ];
};

const Build_Dust_Front = (ctx) => {
  const grainCount = Front_Count(Count_Dust_Grain(ctx.dust));
  const streakCount = Front_Count(Count_Dust_Streak(ctx.dust, ctx.wind));
  if (grainCount <= 0 && streakCount <= 0) return [];
  const rng = ctx.rng("dust");
  const tint = ctx.dustColor;
  const grains = [];
  const streaks = [];
  for (let i = 0; i < grainCount; i += 1) {
    const spot = Place_Front_Spot(rng, ctx, { x0: 0, x1: ctx.canvas.width, y0: ctx.horizon - 400, y1: ctx.horizon + 60 }, 12);
    if (!spot) continue;
    grains.push(`<circle cx="${roundTo(spot[0])}" cy="${roundTo(spot[1])}" r="${roundTo(pickRange(rng, 1, 2.2), 2)}" fill-opacity="${roundTo(pickRange(rng, 0.4, 0.7), 2)}"/>`);
  }
  for (let i = 0; i < streakCount; i += 1) {
    const len = pickRange(rng, 120, 300);
    const placed = Place_Front_Mark(rng, ctx, { x0: -40, x1: ctx.canvas.width - 60, y0: ctx.horizon - 400, y1: ctx.horizon + 50 }, 16, (start) => {
      const end = [start[0] + ctx.windDir * len, start[1]];
      const bend = pickRange(rng, -12, 12);
      const first = [start[0] + ctx.windDir * len * 0.35, start[1] + bend];
      const second = [start[0] + ctx.windDir * len * 0.7, start[1] - bend];
      return { points: Sample_Curve(start, first, second, end), mark: `M${roundTo(start[0])} ${roundTo(start[1])}C${roundTo(first[0])} ${roundTo(first[1])} ${roundTo(second[0])} ${roundTo(second[1])} ${roundTo(end[0])} ${roundTo(end[1])}`, origin: start };
    });
    if (!placed) continue;
    streaks.push(`<path d="${placed.mark}" stroke-opacity="${roundTo(pickRange(rng, 0.22, 0.4), 2)}" stroke-width="${roundTo(pickRange(rng, 1.2, 2.2), 2)}"/>`);
  }
  const parts = [];
  if (streaks.length > 0) parts.push(`<g fill="none" stroke="${tint}" stroke-linecap="round">${streaks.join("")}</g>`);
  if (grains.length > 0) parts.push(`<g fill="${tint}">${grains.join("")}</g>`);
  return parts;
};

const Build_Petal_Front = (ctx) => {
  const count = Front_Count(Count_Petal(ctx.petal));
  if (count <= 0) return [];
  const rng = ctx.rng("petal");
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const scale = pickRange(rng, 1.9, 3.1);
    const spot = Place_Front_Spot(rng, ctx, { x0: 0, x1: ctx.canvas.width, y0: 0, y1: ctx.canvas.height }, 9 * scale + 6);
    if (!spot) continue;
    const spin = roundTo(pickRange(rng, 0, 360), 0);
    parts.push(
      `<path d="${Petal_Shape}" transform="translate(${roundTo(spot[0])} ${roundTo(spot[1])}) rotate(${spin}) scale(${roundTo(scale, 2)})" fill="${Petal_Tint_List[i % Petal_Tint_List.length]}" fill-opacity="${roundTo(pickRange(rng, 0.76, 0.94), 2)}" stroke="#e58fb0" stroke-opacity=".55" stroke-width=".4"/>`
    );
  }
  return parts;
};

const Build_Leaf_Front = (ctx) => {
  const count = Front_Count(Count_Leaf(ctx.leaf));
  if (count <= 0) return [];
  const rng = ctx.rng("leaf");
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const scale = pickRange(rng, 1.7, 2.9);
    const spot = Place_Front_Spot(rng, ctx, { x0: 0, x1: ctx.canvas.width, y0: 0, y1: ctx.canvas.height }, 13 * scale + 6);
    if (!spot) continue;
    const spin = roundTo(pickRange(rng, 0, 360), 0);
    parts.push(
      `<path d="${Leaf_Shape}" transform="translate(${roundTo(spot[0])} ${roundTo(spot[1])}) rotate(${spin}) scale(${roundTo(scale, 2)})" fill="${Leaf_Tint_List[i % Leaf_Tint_List.length]}" fill-opacity="${roundTo(pickRange(rng, 0.8, 0.95), 2)}" stroke="#6b3410" stroke-opacity=".55" stroke-width=".6"/>`
    );
  }
  return parts;
};

const Build_Catkin_Front = (ctx) => {
  const count = Front_Count(Count_Catkin(ctx.catkin));
  if (count <= 0) return [];
  const rng = ctx.rng("catkin");
  const tint = Tint_Of(ctx, "catkin");
  const edge = ctx.dark ? "" : ` stroke="${Tint_Of(ctx, "catkinEdge")}" stroke-opacity=".55" stroke-width=".4"`;
  const halos = [];
  const dots = [];
  for (let i = 0; i < count; i += 1) {
    const spot = Place_Front_Spot(rng, ctx, { x0: 0, x1: ctx.canvas.width, y0: 0, y1: ctx.canvas.height }, 16);
    if (!spot) continue;
    halos.push(`<circle cx="${roundTo(spot[0])}" cy="${roundTo(spot[1])}" r="${roundTo(pickRange(rng, 5, 9), 2)}"/>`);
    for (let j = 0; j < 4; j += 1) {
      dots.push(`<circle cx="${roundTo(spot[0] + pickRange(rng, -6, 6))}" cy="${roundTo(spot[1] + pickRange(rng, -6, 6))}" r="${roundTo(pickRange(rng, 0.9, 1.7), 2)}"/>`);
    }
  }
  const parts = [];
  if (halos.length > 0) parts.push(`<g fill="${tint}" fill-opacity=".3"${edge}>${halos.join("")}</g>`);
  if (dots.length > 0) parts.push(`<g fill="${tint}" fill-opacity=".96"${edge}>${dots.join("")}</g>`);
  return parts;
};

const Build_Wind_Front = (ctx) => {
  const count = Front_Count(Count_Wind_Arc(ctx.wind));
  if (count <= 0) return [];
  const rng = ctx.rng("wind");
  const tint = Tint_Of(ctx, "wind");
  const arcs = [];
  for (let i = 0; i < count; i += 1) {
    const len = pickRange(rng, 150, 340);
    const placed = Place_Front_Mark(rng, ctx, { x0: -40, x1: ctx.canvas.width - 80, y0: 20, y1: ctx.horizon + 30 }, 20, (start) => {
      const end = [start[0] + ctx.windDir * len, start[1]];
      const bend = pickRange(rng, -24, 24);
      const first = [start[0] + ctx.windDir * len * 0.34, start[1] + bend];
      const second = [start[0] + ctx.windDir * len * 0.68, start[1] - bend];
      return { points: Sample_Curve(start, first, second, end), mark: `M${roundTo(start[0])} ${roundTo(start[1])}C${roundTo(first[0])} ${roundTo(first[1])} ${roundTo(second[0])} ${roundTo(second[1])} ${roundTo(end[0])} ${roundTo(end[1])}`, origin: start };
    });
    if (!placed) continue;
    arcs.push(`<path d="${placed.mark}" stroke-opacity="${roundTo(pickRange(rng, 0.2, 0.36), 2)}" stroke-width="${roundTo(pickRange(rng, 1.2, 2.2), 2)}"/>`);
  }
  if (arcs.length === 0) return [];
  return [`<g fill="none" stroke="${tint}" stroke-linecap="round">${arcs.join("")}</g>`];
};

const Build_Tornado_Front = (ctx) => {
  const count = Front_Count(Count_Tornado_Debris(ctx.tornado));
  if (ctx.tornado <= 0.02 || count <= 0) return [];
  const rng = ctx.rng("tornado");
  const tint = Tint_Of(ctx, "tornadoEdge");
  const chips = [];
  for (let i = 0; i < count; i += 1) {
    const placed = Place_Front_Mark(rng, ctx, { x0: 0, x1: ctx.canvas.width, y0: 40, y1: ctx.horizon + 40 }, 18, (spot) => {
      const len = pickRange(rng, 6, 16);
      const angle = pickRange(rng, 0, 6.28);
      const tail = [spot[0] + len * Math.cos(angle), spot[1] + len * Math.sin(angle) * 0.4];
      return { points: Sample_Segment(spot, tail), mark: `M${roundTo(spot[0])} ${roundTo(spot[1])}l${roundTo(len * Math.cos(angle))} ${roundTo(len * Math.sin(angle) * 0.4)}`, origin: spot };
    });
    if (!placed) continue;
    chips.push(`<path d="${placed.mark}"/>`);
  }
  if (chips.length === 0) return [];
  return [`<g fill="none" stroke="${tint}" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round">${chips.join("")}</g>`];
};

const Flash_Margin = 2;

const Free_Rects_Of = (rects, zones, pad) =>
  zones.reduce(
    (kept, zone) =>
      kept.flatMap((rect) => {
        const left = Math.max(rect.x, zone.x - pad);
        const right = Math.min(rect.x + rect.width, zone.x + zone.width + pad);
        const top = Math.max(rect.y, zone.y - pad);
        const bottom = Math.min(rect.y + rect.height, zone.y + zone.height + pad);
        if (left >= right || top >= bottom) return [rect];
        const pieces = [];
        if (top > rect.y) pieces.push({ x: rect.x, y: rect.y, width: rect.width, height: top - rect.y });
        if (bottom < rect.y + rect.height) pieces.push({ x: rect.x, y: bottom, width: rect.width, height: rect.y + rect.height - bottom });
        if (left > rect.x) pieces.push({ x: rect.x, y: top, width: left - rect.x, height: bottom - top });
        if (right < rect.x + rect.width) pieces.push({ x: right, y: top, width: rect.x + rect.width - right, height: bottom - top });
        return pieces;
      }),
    rects
  );

const Build_Lightning_Front = (ctx) => {
  if (ctx.lightning <= 0.02) return [];
  const opacity = roundTo(Math.min(0.12, 0.04 + ctx.lightning * 0.08), 3);
  const rects = Free_Rects_Of([ctx.canvas], ctx.zones, Flash_Margin);
  if (rects.length === 0) return [];
  return [`<g fill="#ffffff" opacity="${opacity}">${rects.map((rect) => `<rect x="${roundTo(rect.x)}" y="${roundTo(rect.y)}" width="${roundTo(rect.width)}" height="${roundTo(rect.height)}"/>`).join("")}</g>`];
};

const Layer_Builder_Map = {
  back: [Build_Dust_Back, Build_Heat_Back, Build_Tornado_Back, Build_Lightning_Back, Build_Wind_Back, Build_Hail_Back, Build_Rain_Back, Build_Snow_Back, Build_Petal_Back, Build_Leaf_Back, Build_Catkin_Back],
  front: [Build_Lightning_Front, Build_Rain_Front, Build_Snow_Front, Build_Hail_Front, Build_Dust_Front, Build_Petal_Front, Build_Leaf_Front, Build_Catkin_Front, Build_Wind_Front, Build_Tornado_Front]
};

const Trim_To_Budget = (groups, limit) => {
  const kept = groups.map((parts) => parts.slice());
  let total = kept.reduce((sum, parts) => sum + parts.reduce((inner, part) => inner + part.length, 0), 0);
  let cursor = kept.length - 1;
  while (total > limit && cursor >= 0) {
    const dropped = kept[cursor].pop();
    if (dropped === undefined) cursor -= 1;
    else total -= dropped.length;
  }
  return kept;
};

export function Build_Fx_Svg(params, layout = Scene_Layout_Map, layer = "back") {
  const ctx = Build_Fx_Context(params, layout, layer);
  const builders = Layer_Builder_Map[layer === "front" ? "front" : "back"];
  const groups = builders.map((build) => build(ctx)).filter((parts) => parts.length > 0);
  const defs = ctx.defs.length > 0 ? `<defs>${ctx.defs.join("")}</defs>` : "";
  const body = Trim_To_Budget(groups, Fx_Byte_Limit - defs.length)
    .flatMap((parts) => parts)
    .join("");
  return `${defs}${body}`;
}
