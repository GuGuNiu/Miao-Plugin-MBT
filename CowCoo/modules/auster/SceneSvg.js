import { Scene_Layout_Map } from "./SceneLayout.js";
import { Buffer } from "node:buffer";

const Scene_Budget_Bytes = 61440;
const Detail_Ladder = [2, 1, 0];
const Sky_Sample_Ratio = [0, 0.046, 0.108, 0.185, 0.277, 0.4, 0.554, 0.708, 0.846, 0.938, 1];
const Sky_Curve_Power = 0.75;
const Fog_Beta_Numerator = 3.912;
const Depth_Far_M = 2200;
const Depth_Mid_M = 1000;
const Depth_Near_M = 320;
const Depth_Ground_M = 80;
const Star_Max_Count = 110;
const Feather_Px = 96;
const Feather_Px_Vertical = 64;
const Mask_Target_Luminance = 0.84;
const Mask_Max_Alpha = 0.45;
const Mask_Max_Alpha_Ground = 0.52;
const Cloud_Under_Strength = 0.55;
const Cloud_Base_Min_Width = 170;
const Cloud_Lit_Min_Radius = 18;
const Mask_Color = "#fafcff";
const Cloud_Layer_List = [
  { key: "high", count: 5, floor: 0, yMin: 14, yMax: 108, widthMin: 120, widthMax: 200, scaleMin: 0.55, scaleMax: 0.8, alpha: 0.6, haze: 0.4, lit: false },
  { key: "mid", count: 6, floor: 1, yMin: 44, yMax: 200, widthMin: 140, widthMax: 230, scaleMin: 0.85, scaleMax: 1.15, alpha: 0.86, haze: 0.15, lit: true },
  { key: "low", count: 5, floor: 0, yMin: 120, yMax: 380, widthMin: 170, widthMax: 260, scaleMin: 1.2, scaleMax: 1.7, alpha: 0.95, haze: 0, lit: true }
];
const Ridge_Spec_List = [
  { key: "far", drop: 52, amp: 46, waves: [1.15, 2.7, 5.3], step: 18 },
  { key: "mid", drop: 30, amp: 34, waves: [1.6, 3.4, 7.1], step: 14 },
  { key: "near", drop: 8, amp: 18, waves: [2.1, 4.6, 9.4], step: 10 }
];
const Soft_Stops = [
  { offset: "0", alpha: "1" },
  { offset: ".55", alpha: ".9" },
  { offset: ".82", alpha: ".42" },
  { offset: "1", alpha: "0" }
];

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
const clampRange = (value, low, high) => (value < low ? low : value > high ? high : value);
const formatNum = (value) => {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};
const formatAlpha = (value) => String(Math.round(clamp01(value) * 100) / 100);

const Hex_To_Rgb = (hex) => {
  const clean = String(hex).replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((channel) => channel + channel).join("") : clean;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};
const Rgb_To_Hex = (rgb) => `#${rgb.map((channel) => clampRange(Math.round(channel), 0, 255).toString(16).padStart(2, "0")).join("")}`;
const Mix_Hex = (from, to, ratio) => {
  const left = Hex_To_Rgb(from);
  const right = Hex_To_Rgb(to);
  const weight = clamp01(ratio);
  return Rgb_To_Hex([left[0] + (right[0] - left[0]) * weight, left[1] + (right[1] - left[1]) * weight, left[2] + (right[2] - left[2]) * weight]);
};
const Luminance_Of = (hex) => {
  const channels = Hex_To_Rgb(hex).map((channel) => {
    const ratio = channel / 255;
    return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};
const Random_Of = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};
const Span_Of = (rng, low, high) => low + (high - low) * rng();
const Seed_Of = (params) => {
  if (Number.isFinite(params.seed)) return Math.floor(params.seed) >>> 0;
  const digest = `${params.base}|${params.time}|${params.season}|${params.env}|${params.cloud}|${params.wind}`;
  let hash = 2166136261;
  for (let i = 0; i < digest.length; i += 1) {
    hash ^= digest.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
};
const Def_Put = (ctx, id, xml) => {
  if (!ctx.defs.has(id)) ctx.defs.set(id, xml);
  return id;
};
const Ellipse_Tag = (x, y, rx, ry) => `<ellipse cx="${formatNum(x)}" cy="${formatNum(y)}" rx="${formatNum(rx)}" ry="${formatNum(ry)}"/>`;
const Soft_Gradient = (ctx, id, color) =>
  Def_Put(
    ctx,
    id,
    `<radialGradient id="${id}">${Soft_Stops.map((stop) => `<stop offset="${stop.offset}" stop-color="${color}" stop-opacity="${stop.alpha}"/>`).join("")}</radialGradient>`
  );
const isHiddenPoint = (ctx, x, y) =>
  ctx.layout.Card_Zones.some((zone) => x >= zone.x - 6 && x <= zone.x + zone.width + 6 && y >= zone.y - 6 && y <= zone.y + zone.height + 6);

const Scene_Tone_Of = (params, layout) => {
  const sky = params.sky ?? ["#3f86e6", "#7eb3f7", "#d8eaff"];
  const foliage = params.foliage ?? ["#3f9a4f", "#6fb46a"];
  const ground = params.ground ?? "#7a8f6a";
  const fogColor = params.fogColor ?? "#d8eaff";
  const dustColor = params.dustColor ?? "#c9a063";
  const cloudColor = params.cloudColor ?? "#ffffff";
  const cloudShade = params.cloudShade ?? "#b9cbe6";
  const lightColor = params.lightColor ?? "#fff4e0";
  const ambientColor = params.ambientColor ?? "#cfe3ff";
  const cloud = clamp01(params.cloud ?? 0);
  const fog = clamp01(params.fog ?? 0);
  const haze = clamp01(params.haze ?? 0);
  const dust = clamp01(params.dust ?? 0);
  const wet = clamp01(params.wet ?? 0);
  const water = clamp01(params.water ?? 0);
  const snowCover = clamp01(params.snowCover ?? 0);
  const lamps = clamp01(params.lamps ?? 0);
  const shadow = clamp01(params.shadow ?? 0);
  const light = clamp01(params.light ?? 1);
  const ambient = clamp01(params.ambient ?? 0.5);
  const stars = clamp01(params.stars ?? 0);
  const moonLight = clamp01(params.moonLight ?? 0);
  const wind = clamp01(params.wind ?? 0);
  const sun = params.sun ?? { x: 640, y: 96, radius: 30, opacity: 0 };
  const moon = params.moon ?? { x: 1150, y: 110, radius: 24, opacity: 0 };
  const visibility = Math.max(60, params.visibility ?? 30000);
  const beta = Fog_Beta_Numerator / visibility;
  const veilRef = 1 - Math.exp(-beta * Depth_Mid_M);
  const veilColor = Mix_Hex(fogColor, dustColor, clamp01(dust * 1.1) * (1 - 0.5 * fog) * 0.85);
  const skyFog = clamp01(0.85 * Math.max(fog, haze * 0.75) + 0.3 * veilRef);
  const veilAlpha = clamp01(0.58 * Math.max(fog, haze * 0.8) + 0.22 * veilRef);
  const bandAlpha = clamp01(0.5 * fog + 0.35 * haze + 0.3 * veilRef);
  const Extinction_Of = (depth) => clamp01(1 - Math.exp(-beta * depth) + (0.22 * fog + 0.12 * haze) * (depth / Depth_Far_M));
  const extFar = Extinction_Of(Depth_Far_M);
  const extMid = Extinction_Of(Depth_Mid_M);
  const extNear = Extinction_Of(Depth_Near_M);
  const extGround = Extinction_Of(Depth_Ground_M);
  const snowColor = Mix_Hex("#ffffff", Mix_Hex(ambientColor, sky[1], 0.5), clamp01(0.1 + 0.5 * (1 - light)));
  const nearBase = Mix_Hex(Mix_Hex(foliage[0], ground, 0.3), "#0b1220", 0.16);
  const midBase = Mix_Hex(foliage[1], foliage[0], 0.5);
  const farBase = Mix_Hex(foliage[1], sky[2], 0.4);
  const farColor = Mix_Hex(Mix_Hex(farBase, snowColor, 0.35 * snowCover), veilColor, extFar);
  const midColor = Mix_Hex(Mix_Hex(midBase, snowColor, 0.28 * snowCover), veilColor, extMid);
  const nearColor = Mix_Hex(Mix_Hex(nearBase, snowColor, 0.18 * snowCover), veilColor, extNear);
  const groundBase = Mix_Hex(ground, veilColor, extGround);
  const sunAlpha = clamp01(sun.opacity * (0.3 + 0.7 * light));
  const moonAlpha = clamp01(moon.opacity * (0.15 + 0.85 * moonLight));
  const source = sunAlpha >= moonAlpha ? { x: sun.x, alpha: sunAlpha, color: Mix_Hex(lightColor, "#ffffff", 0.3) } : { x: moon.x, alpha: moonAlpha, color: "#e6ecff" };
  const elevation = clampRange(params.sunElevation ?? 45, 4, 88);
  return {
    sky,
    ground,
    cloudColor,
    cloudShade,
    lightColor,
    ambientColor,
    cloud,
    fog,
    haze,
    dust,
    wet,
    water,
    snowCover,
    lamps,
    shadow,
    light,
    ambient,
    stars,
    moonLight,
    wind,
    sun,
    moon,
    luma: params.luma === "dark" ? "dark" : "light",
    horizon: layout.Horizon_Y,
    veilColor,
    skyFog,
    veilAlpha,
    bandAlpha,
    extGround,
    snowColor,
    farColor,
    midColor,
    nearColor,
    groundTop: Mix_Hex(Mix_Hex(ground, sky[2], 0.3), veilColor, extGround),
    groundMid: groundBase,
    groundLow: Mix_Hex(Mix_Hex(ground, "#0b1220", 0.22), veilColor, extGround * 0.7),
    source,
    shadowLength: clampRange(1 / Math.tan((elevation * Math.PI) / 180), 0.25, 2.4),
    shadowShear: clampRange((layout.Canvas.width / 2 - source.x) / (layout.Canvas.width / 2), -1, 1) * 0.8
  };
};

const Base_Rect = (ctx, tone) => {
  const { width, height } = ctx;
  return `<rect x="0" y="0" width="${width}" height="${height}" fill="${Mix_Hex(tone.sky[1], tone.ground, 0.5)}"/>`;
};

const Sky_Layer = (ctx, tone) => {
  const { width, horizon } = ctx;
  const samples = Sky_Sample_Ratio.map((ratio) => {
    const y = ratio * horizon;
    const offset = Math.pow(clamp01(y / horizon), Sky_Curve_Power);
    const raw = offset < 0.5 ? Mix_Hex(tone.sky[0], tone.sky[1], offset / 0.5) : Mix_Hex(tone.sky[1], tone.sky[2], (offset - 0.5) / 0.5);
    return { offset, color: Mix_Hex(raw, tone.veilColor, tone.skyFog) };
  });
  const stops = samples.map((sample, index) => {
    const before = samples[Math.max(0, index - 1)].color;
    const after = samples[Math.min(samples.length - 1, index + 1)].color;
    return { offset: sample.offset, color: Mix_Hex(Mix_Hex(before, after, 0.5), sample.color, 0.5) };
  });
  const id = Def_Put(
    ctx,
    "sc-sky",
    `<linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="${horizon}" gradientUnits="userSpaceOnUse">${stops.map((stop) => `<stop offset="${formatNum(stop.offset * 100) / 100}" stop-color="${stop.color}"/>`).join("")}</linearGradient>`
  );
  const light = Soft_Gradient(ctx, "sc-vb", Mix_Hex(tone.sky[2], "#ffffff", 0.2));
  const dark = Soft_Gradient(ctx, "sc-vd", Mix_Hex(tone.sky[0], "#000000", 0.25));
  const blobs = [
    { x: width * 0.24, y: horizon * 0.3, rx: 560, ry: 170, fill: light, alpha: 0.1 },
    { x: width * 0.78, y: horizon * 0.5, rx: 620, ry: 210, fill: light, alpha: 0.08 },
    { x: width * 0.52, y: horizon * 0.12, rx: 520, ry: 130, fill: dark, alpha: 0.07 }
  ];
  return `<rect x="0" y="0" width="${width}" height="${horizon}" fill="url(#${id})"/>${blobs.map((blob) => `<ellipse cx="${formatNum(blob.x)}" cy="${formatNum(blob.y)}" rx="${blob.rx}" ry="${blob.ry}" fill="url(#${blob.fill})" opacity="${blob.alpha}"/>`).join("")}`;
};

const Star_Layer = (ctx, tone) => {
  if (tone.stars < 0.03) return "";
  const { rng, width, horizon } = ctx;
  const count = Math.round(Star_Max_Count * tone.stars * (1 - 0.7 * tone.skyFog));
  const buckets = [
    { size: "1.3", alpha: 0.5, paths: [] },
    { size: "1.9", alpha: 0.75, paths: [] },
    { size: "2.6", alpha: 0.95, paths: [] }
  ];
  for (let i = 0; i < count; i += 1) {
    const x = rng() * width;
    const y = 4 + Math.pow(rng(), 1.5) * (horizon - 110);
    const nearSun = Math.hypot(x - tone.sun.x, y - tone.sun.y) < tone.sun.radius * 2.4;
    const nearMoon = Math.hypot(x - tone.moon.x, y - tone.moon.y) < tone.moon.radius * 2;
    if (nearSun || nearMoon) continue;
    const pick = rng();
    const bucket = pick > 0.9 ? buckets[2] : pick > 0.55 ? buckets[1] : buckets[0];
    bucket.paths.push(`M${formatNum(x)} ${formatNum(y)}h.1`);
  }
  const groups = buckets.filter((bucket) => bucket.paths.length > 0).map((bucket) => `<path d="${bucket.paths.join("")}" stroke="#ffffff" stroke-width="${bucket.size}" stroke-linecap="round" fill="none" opacity="${formatAlpha(bucket.alpha * clamp01(0.4 + tone.stars))}"/>`);
  return `<g opacity="${formatAlpha(clamp01(0.35 + tone.stars * 0.75))}">${groups.join("")}</g>`;
};

const Sun_Layer = (ctx, tone) => {
  const sun = tone.sun;
  if (sun.opacity < 0.02 || sun.radius < 1) return "";
  const dim = 1 - 0.85 * tone.cloud;
  const halo = clamp01(sun.opacity * (0.35 + 0.65 * tone.light) * dim);
  const disc = clamp01(sun.opacity * (0.3 + 0.7 * dim));
  const glow = Mix_Hex(tone.lightColor, "#ffffff", 0.35);
  const discLight = Mix_Hex(tone.lightColor, "#ffffff", 0.5);
  const discEdge = Mix_Hex(tone.lightColor, "#ffd27a", 0.5);
  const wide = Def_Put(
    ctx,
    "sc-sw",
    `<radialGradient id="sc-sw"><stop offset="0" stop-color="${glow}" stop-opacity="${formatAlpha(0.58 * halo)}"/><stop offset=".2" stop-color="${glow}" stop-opacity="${formatAlpha(0.24 * halo)}"/><stop offset=".55" stop-color="${glow}" stop-opacity="${formatAlpha(0.07 * halo)}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`
  );
  const inner = Def_Put(
    ctx,
    "sc-si",
    `<radialGradient id="sc-si"><stop offset="0" stop-color="${glow}" stop-opacity="${formatAlpha(0.9 * halo)}"/><stop offset=".45" stop-color="${glow}" stop-opacity="${formatAlpha(0.42 * halo)}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`
  );
  const core = Def_Put(
    ctx,
    "sc-sd",
    `<radialGradient id="sc-sd"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="${discLight}"/><stop offset=".88" stop-color="${discEdge}" stop-opacity=".96"/><stop offset="1" stop-color="${discEdge}" stop-opacity="0"/></radialGradient>`
  );
  const center = `cx="${formatNum(sun.x)}" cy="${formatNum(sun.y)}"`;
  return `<circle ${center} r="${formatNum(sun.radius * 11)}" fill="url(#${wide})"/><circle ${center} r="${formatNum(sun.radius * 3)}" fill="url(#${inner})"/><circle ${center} r="${formatNum(sun.radius * 1.05)}" fill="url(#${core})" opacity="${formatAlpha(disc)}"/>`;
};

const Moon_Layer = (ctx, tone) => {
  const moon = tone.moon;
  if (moon.opacity < 0.02 || moon.radius < 1) return "";
  const dim = 1 - 0.8 * tone.cloud;
  const halo = clamp01(moon.opacity * (0.12 + 0.88 * tone.moonLight) * dim);
  const body = Mix_Hex(Mix_Hex("#e4ebfb", tone.lightColor, 0.25), tone.sky[0], 0.45 * (1 - tone.moonLight));
  const glow = Mix_Hex(body, "#ffffff", 0.35);
  const haloId = Def_Put(
    ctx,
    "sc-mh",
    `<radialGradient id="sc-mh"><stop offset="0" stop-color="${glow}" stop-opacity="${formatAlpha(0.55 * halo)}"/><stop offset=".3" stop-color="${glow}" stop-opacity="${formatAlpha(0.2 * halo)}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`
  );
  const discId = Def_Put(
    ctx,
    "sc-md",
    `<radialGradient id="sc-md" cx=".42" cy=".4"><stop offset="0" stop-color="${Mix_Hex(body, "#ffffff", 0.5)}"/><stop offset=".7" stop-color="${body}"/><stop offset=".93" stop-color="${body}" stop-opacity=".92"/><stop offset="1" stop-color="${body}" stop-opacity="0"/></radialGradient>`
  );
  const mare = Mix_Hex(body, tone.sky[0], 0.55);
  const spots = [
    { dx: -0.28, dy: -0.18, rx: 0.26, ry: 0.2 },
    { dx: 0.22, dy: 0.1, rx: 0.2, ry: 0.16 },
    { dx: -0.1, dy: 0.34, rx: 0.16, ry: 0.12 }
  ].map((spot) => Ellipse_Tag(moon.x + spot.dx * moon.radius, moon.y + spot.dy * moon.radius, spot.rx * moon.radius, spot.ry * moon.radius));
  return `<circle cx="${formatNum(moon.x)}" cy="${formatNum(moon.y)}" r="${formatNum(moon.radius * 5.5)}" fill="url(#${haloId})"/><g opacity="${formatAlpha(moon.opacity * (0.55 + 0.45 * tone.moonLight))}"><circle cx="${formatNum(moon.x)}" cy="${formatNum(moon.y)}" r="${formatNum(moon.radius)}" fill="url(#${discId})"/><g fill="${mare}" opacity=".28">${spots.join("")}</g></g>`;
};

const Cloud_Shape = (rng, cx, cy, cloudWidth, cloudHeight) => {
  const puffs = [];
  const count = clampRange(Math.round(cloudWidth / 26), 4, 12);
  for (let i = 0; i < count; i += 1) {
    const slot = count === 1 ? 0.5 : i / (count - 1);
    const dome = Math.sin(slot * Math.PI);
    const radius = cloudWidth * (0.1 + 0.13 * dome) * (0.84 + 0.32 * rng());
    puffs.push({
      x: cx + (slot - 0.5) * cloudWidth + (rng() - 0.5) * cloudWidth * 0.05,
      y: cy - dome * cloudHeight * (0.45 + 0.35 * rng()),
      rx: radius * 1.32,
      ry: radius * 0.84,
      lit: dome > 0.4,
      base: false
    });
  }
  if (cloudWidth >= Cloud_Base_Min_Width) puffs.push({ x: cx, y: cy + cloudHeight * 0.05, rx: cloudWidth * 0.38, ry: cloudHeight * 0.2, lit: false, base: true });
  return puffs;
};

const Cloud_Layer = (ctx, tone) => {
  const { rng, width, horizon, detail } = ctx;
  const parts = [];
  const density = detail === 2 ? 1 : detail === 1 ? 0.7 : 0.45;
  const spread = (1 + Math.max(0, tone.cloud - 0.55) * 1.3) * (1 + 0.28 * tone.wind);
  const sheetAlpha = clamp01((tone.cloud - 0.62) * 2.4) * 0.92;
  if (sheetAlpha > 0.02) {
    const sheetTop = Mix_Hex(Mix_Hex(tone.cloudShade, tone.sky[0], 0.35), tone.veilColor, tone.skyFog * 0.6);
    const sheetLow = Mix_Hex(Mix_Hex(tone.cloudShade, tone.sky[2], 0.45), tone.veilColor, tone.skyFog * 0.6);
    const id = Def_Put(
      ctx,
      "sc-ov",
      `<linearGradient id="sc-ov" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sheetTop}"/><stop offset=".6" stop-color="${Mix_Hex(sheetTop, sheetLow, 0.6)}"/><stop offset="1" stop-color="${sheetLow}"/></linearGradient>`
    );
    parts.push(`<rect x="0" y="0" width="${width}" height="${horizon}" fill="url(#${id})" opacity="${formatAlpha(sheetAlpha)}"/>`);
  }
  for (const layer of Cloud_Layer_List) {
    const count = Math.round(layer.count * Math.pow(tone.cloud, 0.85) * density + (tone.cloud > 0.02 ? layer.floor : 0));
    if (count < 1) continue;
    const bodyRaw = Mix_Hex(Mix_Hex(tone.cloudColor, tone.sky[2], layer.haze), tone.veilColor, tone.skyFog * 0.6);
    const shadeColor = Mix_Hex(Mix_Hex(tone.cloudShade, bodyRaw, 0.2 + layer.haze * 0.6), tone.veilColor, tone.skyFog * 0.4);
    const bodyColor = Mix_Hex(bodyRaw, shadeColor, 0.22);
    const litColor = Mix_Hex(bodyRaw, "#ffffff", clamp01(0.2 + 0.5 * tone.light));
    const shadeId = Soft_Gradient(ctx, `sc-cs${layer.key}`, shadeColor);
    const bodyId = Soft_Gradient(ctx, `sc-cb${layer.key}`, bodyColor);
    const underId = Soft_Gradient(ctx, `sc-cu${layer.key}`, shadeColor);
    const litId = Soft_Gradient(ctx, `sc-cl${layer.key}`, litColor);
    const shade = [];
    const body = [];
    const under = [];
    const lit = [];
    for (let i = 0; i < count; i += 1) {
      const slot = (i + 0.5) / count;
      const cx = slot * width + (rng() - 0.5) * (width / count) * 0.8;
      const cy = layer.yMin + rng() * (layer.yMax - layer.yMin);
      const cloudWidth = (layer.widthMin + rng() * (layer.widthMax - layer.widthMin)) * (layer.scaleMin + rng() * (layer.scaleMax - layer.scaleMin)) * spread;
      const cloudHeight = cloudWidth * (0.28 + 0.12 * rng());
      for (const puff of Cloud_Shape(rng, cx, cy, cloudWidth, cloudHeight)) {
        body.push(Ellipse_Tag(puff.x, puff.y, puff.rx, puff.ry));
        if (puff.base) continue;
        shade.push(Ellipse_Tag(puff.x, puff.y + puff.ry * 0.62, puff.rx * 1.06, puff.ry * 0.88));
        under.push(Ellipse_Tag(puff.x + puff.rx * 0.05, puff.y + puff.ry * 0.52, puff.rx * 0.92, puff.ry * 0.6));
        if (layer.lit && puff.lit && puff.rx > Cloud_Lit_Min_Radius) lit.push(Ellipse_Tag(puff.x - puff.rx * 0.16, puff.y - puff.ry * 0.36, puff.rx * 0.6, puff.ry * 0.5));
      }
    }
    parts.push(`<g fill="url(#${shadeId})" opacity="${formatAlpha(layer.alpha * 0.85)}">${shade.join("")}</g>`);
    parts.push(`<g fill="url(#${bodyId})" opacity="${layer.alpha}">${body.join("")}</g>`);
    if (under.length > 0) parts.push(`<g fill="url(#${underId})" opacity="${formatAlpha(layer.alpha * Cloud_Under_Strength)}">${under.join("")}</g>`);
    if (lit.length > 0) parts.push(`<g fill="url(#${litId})" opacity="${formatAlpha(layer.alpha * (0.35 + 0.5 * tone.light))}">${lit.join("")}</g>`);
  }
  return parts.join("");
};

const Ridge_Set = (ctx) => {
  const { rng, width, horizon, detail } = ctx;
  return Ridge_Spec_List.map((spec) => {
    const phases = spec.waves.map(() => rng() * Math.PI * 2);
    const points = [];
    let x = -24;
    while (x <= width + 24) {
      const slot = x / width;
      const wave =
        0.55 * Math.sin(slot * spec.waves[0] * Math.PI * 2 + phases[0]) + 0.3 * Math.sin(slot * spec.waves[1] * Math.PI * 2 + phases[1]) + 0.15 * Math.sin(slot * spec.waves[2] * Math.PI * 2 + phases[2]);
      const y = horizon - spec.drop - spec.amp * (0.5 + 0.5 * wave) - (rng() - 0.5) * (detail === 2 ? 3 : 1);
      points.push({ x, y });
      const hidden = isHiddenPoint(ctx, x, y);
      x += hidden ? spec.step * (detail === 2 ? 2 : 4) : spec.step * (detail === 0 ? 2 : 1);
    }
    return { key: spec.key, points };
  });
};

const Ridge_Y_At = (ridge, x) => {
  const points = ridge.points;
  for (let i = 1; i < points.length; i += 1) {
    if (x <= points[i].x) {
      const left = points[i - 1];
      const right = points[i];
      const span = right.x - left.x || 1;
      return left.y + (right.y - left.y) * clamp01((x - left.x) / span);
    }
  }
  return points[points.length - 1].y;
};

const Ridge_Path = (points, bottom) => {
  const head = points[0];
  const tail = points[points.length - 1];
  return `M${formatNum(head.x)} ${formatNum(bottom)}L${points.map((point) => `${formatNum(point.x)} ${formatNum(point.y)}`).join("L")}L${formatNum(tail.x)} ${formatNum(bottom)}Z`;
};

const Snow_Cap_Path = (points, depth) => {
  const top = points.map((point) => `${formatNum(point.x)} ${formatNum(point.y)}`);
  const under = points
    .map((point, index) => `${formatNum(point.x)} ${formatNum(point.y + depth * (0.55 + 0.45 * Math.sin(index * 1.9)))}`)
    .reverse();
  return `M${top.join("L")}L${under.join("L")}Z`;
};

const Terrain_Layer = (ctx, tone, ridges) => {
  const { rng, width, horizon, detail } = ctx;
  const [far, mid, near] = ridges;
  const parts = [];
  parts.push(`<path d="${Ridge_Path(far.points, horizon + 12)}" fill="${tone.farColor}"/>`);
  parts.push(`<path d="${Ridge_Path(mid.points, horizon + 12)}" fill="${tone.midColor}"/>`);
  if (tone.snowCover > 0.12) {
    parts.push(`<path d="${Snow_Cap_Path(far.points, 7)}" fill="${tone.snowColor}" opacity="${formatAlpha(0.55 * tone.snowCover)}"/>`);
    parts.push(`<path d="${Snow_Cap_Path(mid.points, 6)}" fill="${tone.snowColor}" opacity="${formatAlpha(0.75 * tone.snowCover)}"/>`);
  }
  const trees = [];
  const treeStep = detail === 2 ? 26 : detail === 1 ? 44 : 0;
  if (treeStep > 0) {
    for (let x = 10 + rng() * 20; x < width - 6; x += treeStep * (0.7 + 0.6 * rng())) {
      const baseY = Ridge_Y_At(near, x);
      if (isHiddenPoint(ctx, x, baseY - 6)) continue;
      const treeHeight = 9 + rng() * 13;
      const halfWidth = treeHeight * (0.3 + 0.12 * rng());
      if (rng() > 0.35) {
        trees.push(`M${formatNum(x - halfWidth)} ${formatNum(baseY + 2)}l${formatNum(halfWidth)} ${formatNum(-treeHeight)} ${formatNum(halfWidth)} ${formatNum(treeHeight)}z`);
      } else {
        trees.push(`M${formatNum(x - halfWidth)} ${formatNum(baseY + 2)}a${formatNum(halfWidth)} ${formatNum(halfWidth)} 0 0 1 ${formatNum(halfWidth * 2)} 0z`);
      }
    }
  }
  parts.push(`<path d="${Ridge_Path(near.points, horizon + 12)}" fill="${tone.nearColor}"/>`);
  if (trees.length > 0) parts.push(`<path d="${trees.join("")}" fill="${tone.nearColor}"/>`);
  if (tone.snowCover > 0.12) {
    parts.push(`<path d="${Snow_Cap_Path(near.points, 5)}" fill="${tone.snowColor}" opacity="${formatAlpha(0.9 * tone.snowCover)}"/>`);
  }
  return parts.join("");
};

const Light_Column = (ctx, tone, strength) => {
  const source = tone.source;
  if (source.alpha * strength < 0.05) return "";
  const { horizon, rng } = ctx;
  const parts = [];
  const rows = 7;
  for (let i = 0; i < rows; i += 1) {
    const depth = i / (rows - 1);
    parts.push(
      `<ellipse cx="${formatNum(source.x + (rng() - 0.5) * 12)}" cy="${formatNum(horizon + 8 + depth * 50)}" rx="${formatNum(8 + depth * 28 + rng() * 6)}" ry="${formatNum(1.3 + depth * 1.7)}" opacity="${formatAlpha(source.alpha * strength * (0.62 - depth * 0.36))}"/>`
    );
  }
  return `<g fill="${source.color}">${parts.join("")}</g>`;
};

const Ground_Layer = (ctx, tone) => {
  const { rng, width, height, horizon, detail } = ctx;
  const parts = [];
  const band = height - horizon;
  const id = Def_Put(
    ctx,
    "sc-gr",
    `<linearGradient id="sc-gr" x1="0" y1="${horizon}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${tone.groundTop}"/><stop offset=".38" stop-color="${tone.groundMid}"/><stop offset="1" stop-color="${tone.groundLow}"/></linearGradient>`
  );
  parts.push(`<rect x="0" y="${horizon}" width="${width}" height="${band}" fill="url(#${id})"/>`);
  const darkId = Soft_Gradient(ctx, "sc-gd", Mix_Hex(tone.ground, "#0b1220", 0.45));
  const lightId = Soft_Gradient(ctx, "sc-gl", Mix_Hex(tone.groundTop, "#ffffff", 0.25));
  const bandCount = detail === 0 ? 4 : 7;
  for (let i = 0; i < bandCount; i += 1) {
    const slot = (i + 0.5) / bandCount;
    parts.push(
      Ellipse_Tag(width * (0.5 + (rng() - 0.5) * 0.7), horizon + 5 + slot * slot * (band - 12), 260 + slot * 520, 2 + slot * 7).replace("/>", ` fill="url(#${i % 2 === 0 ? darkId : lightId})" opacity="${formatAlpha(i % 2 === 0 ? 0.22 : 0.18)}"/>`)
    );
  }
  if (tone.wet > 0.02) {
    parts.push(`<rect x="0" y="${horizon}" width="${width}" height="${band}" fill="${Mix_Hex(tone.ground, "#0a1424", 0.6)}" opacity="${formatAlpha(0.42 * tone.wet)}"/>`);
  }
  if (tone.snowCover > 0.02) {
    const snowId = Def_Put(
      ctx,
      "sc-sn",
      `<linearGradient id="sc-sn" x1="0" y1="${horizon}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${Mix_Hex(tone.snowColor, tone.sky[2], 0.25)}" stop-opacity="${formatAlpha(0.4 + 0.55 * tone.snowCover)}"/><stop offset="1" stop-color="${tone.snowColor}" stop-opacity="${formatAlpha(0.55 + 0.42 * tone.snowCover)}"/></linearGradient>`
    );
    parts.push(`<rect x="0" y="${horizon}" width="${width}" height="${band}" fill="url(#${snowId})"/>`);
    const driftId = Soft_Gradient(ctx, "sc-sd2", Mix_Hex(tone.snowColor, tone.ambientColor, 0.45));
    const driftCount = detail === 0 ? 3 : 6;
    for (let i = 0; i < driftCount; i += 1) {
      const slot = (i + 0.5) / driftCount;
      parts.push(
        `<ellipse cx="${formatNum(slot * width + (rng() - 0.5) * 90)}" cy="${formatNum(horizon + 12 + rng() * (band - 24))}" rx="${formatNum(120 + rng() * 180)}" ry="${formatNum(4 + rng() * 6)}" fill="url(#${driftId})" opacity="${formatAlpha(0.5 * tone.snowCover)}"/>`
      );
    }
  }
  if (tone.wet > 0.05) {
    const puddleColor = Mix_Hex(Mix_Hex(tone.sky[2], tone.sky[1], 0.3), tone.veilColor, tone.extGround);
    const puddleId = Def_Put(
      ctx,
      "sc-pd",
      `<radialGradient id="sc-pd"><stop offset="0" stop-color="${puddleColor}" stop-opacity=".88"/><stop offset=".72" stop-color="${puddleColor}" stop-opacity=".7"/><stop offset=".93" stop-color="${puddleColor}" stop-opacity=".3"/><stop offset="1" stop-color="${puddleColor}" stop-opacity="0"/></radialGradient>`
    );
    const rimId = Soft_Gradient(ctx, "sc-pr", Mix_Hex("#ffffff", tone.sky[2], 0.3));
    const puddleCount = Math.round(2 + tone.wet * 6);
    const puddles = [];
    const rims = [];
    for (let i = 0; i < puddleCount; i += 1) {
      const slot = (i + 0.5) / puddleCount;
      const x = slot * width + (rng() - 0.5) * 120;
      const y = horizon + 16 + rng() * (band - 26);
      const rx = 40 + rng() * 90;
      const ry = 3.5 + rng() * 8;
      puddles.push(Ellipse_Tag(x, y, rx, ry));
      rims.push(Ellipse_Tag(x - rx * 0.2, y - ry * 0.35, rx * 0.55, ry * 0.4));
    }
    parts.push(`<g fill="url(#${puddleId})" opacity="${formatAlpha(clamp01(tone.wet * 1.15))}">${puddles.join("")}</g>`);
    parts.push(`<g fill="url(#${rimId})" opacity="${formatAlpha(0.5 * tone.wet)}">${rims.join("")}</g>`);
    const streakId = Soft_Gradient(ctx, "sc-ws", Mix_Hex(tone.sky[2], "#ffffff", 0.35));
    const streakCount = detail === 0 ? 3 : 6;
    const streaks = [];
    for (let i = 0; i < streakCount; i += 1) {
      streaks.push(Ellipse_Tag(width * (0.1 + 0.8 * rng()), horizon + 4 + rng() * 8, 90 + rng() * 190, 1.2 + rng() * 1.4));
    }
    parts.push(`<g fill="url(#${streakId})" opacity="${formatAlpha(0.5 * tone.wet)}">${streaks.join("")}</g>`);
  }
  if (tone.water > 0.04) {
    const waterTop = Mix_Hex(Mix_Hex(tone.sky[2], tone.sky[1], 0.35), tone.veilColor, tone.extGround);
    const waterLow = Mix_Hex(Mix_Hex(tone.sky[0], tone.ground, 0.5), tone.veilColor, tone.extGround);
    const waterId = Def_Put(
      ctx,
      "sc-wt",
      `<linearGradient id="sc-wt" x1="0" y1="${horizon + 8}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${waterTop}"/><stop offset="1" stop-color="${waterLow}"/></linearGradient>`
    );
    const scale = 0.6 + 0.4 * tone.water;
    const shore = Mix_Hex(tone.ground, "#0b1220", 0.4);
    const bodies = [
      { x: width * 0.4, y: horizon + 26, rx: 430, ry: 15 },
      { x: width * 0.68, y: horizon + 42, rx: 380, ry: 20 },
      { x: width * 0.22, y: horizon + 52, rx: 260, ry: 14 }
    ];
    const bodyTags = bodies.map((body) => Ellipse_Tag(body.x, body.y, body.rx * scale, body.ry * scale));
    const shoreTags = bodies.map((body) => Ellipse_Tag(body.x, body.y - 1.5, body.rx * scale + 5, body.ry * scale + 2.5));
    const rippleId = Soft_Gradient(ctx, "sc-wr", Mix_Hex(tone.sky[2], "#ffffff", 0.5));
    const ripples = [];
    const rippleCount = detail === 0 ? 5 : 11;
    for (let i = 0; i < rippleCount; i += 1) {
      ripples.push(Ellipse_Tag(width * (0.14 + 0.72 * rng()), horizon + 14 + rng() * (band - 24), 26 + rng() * 80, 0.9 + rng() * 0.9));
    }
    parts.push(`<g fill="${shore}" opacity="${formatAlpha(0.35 * tone.water)}">${shoreTags.join("")}</g>`);
    parts.push(`<g fill="url(#${waterId})" opacity="${formatAlpha(clamp01(0.35 + 0.65 * tone.water))}">${bodyTags.join("")}</g>`);
    parts.push(`<g fill="url(#${rippleId})" opacity="${formatAlpha(0.45 * tone.water)}">${ripples.join("")}</g>`);
  }
  const reflect = Math.max(tone.wet * 0.8, tone.water);
  const column = Light_Column(ctx, tone, reflect);
  if (column) parts.push(column);
  return parts.join("");
};

const Shadow_Layer = (ctx, tone, ridges) => {
  if (tone.shadow < 0.03) return "";
  const { width, height, horizon, rng, detail } = ctx;
  const near = ridges[2];
  const length = Math.min(tone.shadowLength, 1.7);
  const shadowColor = Mix_Hex(tone.ground, "#050a14", 0.62);
  const reach = 46 * length;
  const id = Def_Put(
    ctx,
    "sc-sh",
    `<linearGradient id="sc-sh" x1="0" y1="${horizon}" x2="0" y2="${horizon + reach}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${shadowColor}" stop-opacity="${formatAlpha(0.62 * tone.shadow)}"/><stop offset="1" stop-color="${shadowColor}" stop-opacity="0"/></linearGradient>`
  );
  const top = near.points.map((point) => `${formatNum(point.x)} ${formatNum(horizon)}`);
  const bottom = near.points
    .map((point) => {
      const depth = horizon - point.y;
      return `${formatNum(point.x + tone.shadowShear * depth * 0.9 * length)} ${formatNum(horizon + 2 + depth * 0.42 * length)}`;
    })
    .reverse();
  const parts = [`<path d="M${top.join("L")}L${bottom.join("L")}Z" fill="url(#${id})"/>`];
  const castId = Soft_Gradient(ctx, "sc-sc", shadowColor);
  const castCount = detail === 0 ? 3 : 6;
  const casts = [];
  for (let i = 0; i < castCount; i += 1) {
    const x = width * (0.08 + 0.84 * rng());
    const y = horizon + 10 + rng() * (height - horizon - 30);
    casts.push(Ellipse_Tag(x, y, 60 + rng() * 110, 3 + rng() * 5));
  }
  parts.push(`<g fill="url(#${castId})" opacity="${formatAlpha(0.3 * tone.shadow)}">${casts.join("")}</g>`);
  if (tone.cloud > 0.25) {
    const cloudShadow = [];
    for (let i = 0; i < 3; i += 1) {
      cloudShadow.push(Ellipse_Tag(width * (0.2 + 0.3 * i) + (rng() - 0.5) * 120, horizon + 18 + rng() * 30, 220 + rng() * 160, 8 + rng() * 10));
    }
    parts.push(`<g fill="url(#${castId})" opacity="${formatAlpha(0.22 * tone.cloud * tone.shadow)}">${cloudShadow.join("")}</g>`);
  }
  return parts.join("");
};

const Lamp_Layer = (ctx, tone) => {
  if (tone.lamps < 0.03) return "";
  const { rng, width, horizon, height } = ctx;
  const count = Math.round(4 + tone.lamps * 8);
  const glowId = Def_Put(
    ctx,
    "sc-lg",
    `<radialGradient id="sc-lg"><stop offset="0" stop-color="#fff3cf" stop-opacity=".95"/><stop offset=".32" stop-color="#ffcf7a" stop-opacity=".6"/><stop offset="1" stop-color="#ff9d3c" stop-opacity="0"/></radialGradient>`
  );
  const groundId = Def_Put(
    ctx,
    "sc-gg",
    `<radialGradient id="sc-gg"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".6"/><stop offset="1" stop-color="#ff9d3c" stop-opacity="0"/></radialGradient>`
  );
  const glows = [];
  const dots = [];
  const grounds = [];
  const streaks = [];
  for (let i = 0; i < count; i += 1) {
    const slot = (i + 0.5) / count;
    const x = 50 + slot * (width - 100) + (rng() - 0.5) * 46;
    const onGround = i % 3 === 1;
    const y = onGround ? horizon + 12 + rng() * (height - horizon - 40) : horizon - 4 - rng() * 12;
    const size = onGround ? 2.2 : 1.6;
    glows.push(`<circle cx="${formatNum(x)}" cy="${formatNum(y)}" r="${formatNum(size * 7)}"/>`);
    dots.push(`<circle cx="${formatNum(x)}" cy="${formatNum(y)}" r="${formatNum(size)}"/>`);
    if (onGround) {
      const baseY = y + size * 2.4;
      grounds.push(Ellipse_Tag(x, baseY + 5, 40 + rng() * 30, 7 + rng() * 5));
      if (tone.wet > 0.15 || tone.snowCover > 0.15) {
        streaks.push(Ellipse_Tag(x, baseY + 12, 9 + rng() * 8, 4 + rng() * 3));
      }
    }
  }
  const alpha = clamp01(0.3 + tone.lamps * 0.8);
  const parts = [`<g fill="url(#${groundId})" opacity="${formatAlpha(0.7 * tone.lamps)}">${grounds.join("")}</g>`];
  if (streaks.length > 0) parts.push(`<g fill="#ffcf7a" opacity="${formatAlpha(0.3 * tone.lamps)}">${streaks.join("")}</g>`);
  parts.push(`<g fill="url(#${glowId})" opacity="${formatAlpha(alpha)}">${glows.join("")}</g>`);
  parts.push(`<g fill="#fff6dc" opacity="${formatAlpha(alpha)}">${dots.join("")}</g>`);
  return parts.join("");
};

const Fog_Layer = (ctx, tone) => {
  const { width, height, horizon, rng, detail } = ctx;
  const parts = [];
  if (tone.veilAlpha > 0.015) {
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${tone.veilColor}" opacity="${formatAlpha(tone.veilAlpha)}"/>`);
  }
  if (tone.bandAlpha > 0.015) {
    const bandTop = horizon - 240;
    const id = Def_Put(
      ctx,
      "sc-fh",
      `<linearGradient id="sc-fh" x1="0" y1="${bandTop}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${tone.veilColor}" stop-opacity="0"/><stop offset=".55" stop-color="${tone.veilColor}" stop-opacity="${formatAlpha(tone.bandAlpha * 0.72)}"/><stop offset=".72" stop-color="${tone.veilColor}" stop-opacity="${formatAlpha(tone.bandAlpha)}"/><stop offset="1" stop-color="${tone.veilColor}" stop-opacity="${formatAlpha(tone.bandAlpha * 0.5)}"/></linearGradient>`
    );
    parts.push(`<rect x="0" y="${bandTop}" width="${width}" height="${height - bandTop}" fill="url(#${id})"/>`);
  }
  const wispAlpha = clamp01(tone.fog * 0.9 + tone.haze * 0.35);
  if (wispAlpha > 0.05) {
    const wispId = Soft_Gradient(ctx, "sc-fw", Mix_Hex(tone.veilColor, "#ffffff", 0.25));
    const wispCount = detail === 0 ? 3 : 6;
    const wisps = [];
    for (let i = 0; i < wispCount; i += 1) {
      const slot = (i + 0.5) / wispCount;
      wisps.push(Ellipse_Tag(slot * width + (rng() - 0.5) * 160, horizon - 90 + rng() * 130, 220 + rng() * 300, 14 + rng() * 22));
    }
    parts.push(`<g fill="url(#${wispId})" opacity="${formatAlpha(0.5 * wispAlpha)}">${wisps.join("")}</g>`);
  }
  const hazeId = Soft_Gradient(ctx, "sc-hz", Mix_Hex(tone.veilColor, tone.sky[2], 0.4));
  parts.push(`<ellipse cx="${formatNum(width / 2)}" cy="${horizon}" rx="${formatNum(width * 0.56)}" ry="9" fill="url(#${hazeId})" opacity="${formatAlpha(0.22 + 0.5 * tone.bandAlpha)}"/>`);
  return parts.join("");
};

const Sky_Backdrop_Color = (tone, ratio) => {
  const raw = ratio < 0.5 ? Mix_Hex(tone.sky[0], tone.sky[1], ratio / 0.5) : Mix_Hex(tone.sky[1], tone.sky[2], (ratio - 0.5) / 0.5);
  return Mix_Hex(Mix_Hex(raw, tone.cloudColor, clamp01(tone.cloud * 0.55)), tone.veilColor, clamp01(tone.skyFog * 0.9));
};

const Zone_Backdrop_Luminance = (zone, tone) => {
  const centerY = zone.y + zone.height / 2;
  if (centerY < tone.horizon - 100) return Luminance_Of(Sky_Backdrop_Color(tone, clamp01(centerY / (tone.horizon * 0.6))));
  if (centerY < tone.horizon) return Luminance_Of(Mix_Hex(Sky_Backdrop_Color(tone, 1), tone.nearColor, 0.5));
  return Luminance_Of(tone.groundMid);
};

const Zone_Peak = (zone, tone) => {
  const backdrop = Zone_Backdrop_Luminance(zone, tone);
  const cap = zone.y + zone.height / 2 >= tone.horizon ? Mask_Max_Alpha_Ground : Mask_Max_Alpha;
  return clampRange((Mask_Target_Luminance - backdrop) / Math.max(0.05, 1 - backdrop), 0, cap);
};

const Mask_Layer = (ctx, tone) => {
  if (tone.luma !== "light") return "";
  const zones = ctx.layout.Text_Zones;
  const peaks = zones.map((zone) => Zone_Peak(zone, tone));
  const top = peaks.length > 0 ? Math.max(...peaks) : 0;
  if (top < 0.05) return "";
  const id = Soft_Gradient(ctx, "sc-mk", Mask_Color);
  const shapes = [];
  zones.forEach((zone, index) => {
    if (peaks[index] < 0.05) return;
    shapes.push(
      `<ellipse cx="${formatNum(zone.x + zone.width / 2)}" cy="${formatNum(zone.y + zone.height / 2)}" rx="${formatNum(zone.width / 2 + Feather_Px)}" ry="${formatNum(zone.height / 2 + Feather_Px_Vertical)}" fill-opacity="${formatAlpha(peaks[index] / top)}"/>`
    );
  });
  return `<g fill="url(#${id})" opacity="${formatAlpha(top)}">${shapes.join("")}</g>`;
};

const Compose_Scene = (params, layout, fxSvg, detail) => {
  const { Canvas, Horizon_Y } = layout;
  const ctx = { layout, detail, defs: new Map(), rng: Random_Of(Seed_Of(params)), width: Canvas.width, height: Canvas.height, horizon: Horizon_Y };
  const tone = Scene_Tone_Of(params, layout);
  const ridges = Ridge_Set(ctx);
  const parts = [
    Base_Rect(ctx, tone),
    Sky_Layer(ctx, tone),
    Star_Layer(ctx, tone),
    Sun_Layer(ctx, tone),
    Moon_Layer(ctx, tone),
    Cloud_Layer(ctx, tone),
    Terrain_Layer(ctx, tone, ridges),
    Ground_Layer(ctx, tone),
    fxSvg,
    Shadow_Layer(ctx, tone, ridges),
    Lamp_Layer(ctx, tone),
    Fog_Layer(ctx, tone),
    Mask_Layer(ctx, tone)
  ];
  return `<svg class="wx-scene" viewBox="0 0 ${Canvas.width} ${Canvas.height}" width="${Canvas.width}" height="${Canvas.height}" preserveAspectRatio="none" aria-hidden="true"><defs>${[...ctx.defs.values()].join("")}</defs>${parts.join("")}</svg>`;
};

export function Build_Scene_Svg(params, options = {}) {
  const { layout = Scene_Layout_Map, fxSvg = "" } = options;
  let scene = "";
  for (const detail of Detail_Ladder) {
    scene = Compose_Scene(params, layout, fxSvg, detail);
    if (Buffer.byteLength(scene, "utf8") <= Scene_Budget_Bytes) break;
  }
  return scene;
}
