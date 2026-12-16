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
const Star_Max_Count = 96;
const Feather_Px = 64;
const Feather_Px_Vertical = 40;
const Mask_Target_Luminance = 0.84;
const Mask_Max_Alpha = 0.26;
const Mask_Max_Alpha_Ground = 0.18;
const Cloud_Under_Strength = 0.6;
const Cloud_Base_Min_Width = 125;
const Cloud_Lit_Min_Radius = 14;
const Mask_Color = "#fafcff";
const Cloud_Layer_List = [
  { key: "high", count: 4, floor: 0, yMin: 22, yMax: 118, widthMin: 95, widthMax: 165, scaleMin: 0.55, scaleMax: 0.8, alpha: 0.56, haze: 0.42, lit: false },
  { key: "mid", count: 5, floor: 1, yMin: 56, yMax: 215, widthMin: 115, widthMax: 185, scaleMin: 0.82, scaleMax: 1.12, alpha: 0.86, haze: 0.16, lit: true },
  { key: "low", count: 4, floor: 0, yMin: 132, yMax: 350, widthMin: 135, widthMax: 210, scaleMin: 1.05, scaleMax: 1.4, alpha: 0.94, haze: 0, lit: true }
];
const Ridge_Spec_List = [
  { key: "far", drop: 54, amp: 44, waves: [0.9, 2.1, 4.2], step: 14 },
  { key: "mid", drop: 28, amp: 28, waves: [1.3, 2.8, 5.6], step: 11 },
  { key: "near", drop: 8, amp: 15, waves: [1.8, 3.9, 7.8], step: 8 }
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
const Seed_Of = (params) => {
  if (Number.isFinite(params.seed)) return Math.floor(params.seed) >>> 0;
  const digest = `${params.base}|${params.secondary ?? ""}|${params.time}|${params.season}|${params.env}|${params.cloud}|${params.wind}`;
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
  const sky = params.sky ?? ["#468be8", "#84b7f8", "#dcecff"];
  const foliage = params.foliage ?? ["#3f9a4f", "#6fb46a"];
  const ground = params.ground ?? "#677c5f";
  const fogColor = params.fogColor ?? "#d8eaff";
  const dustColor = params.dustColor ?? "#c9a063";
  const cloudColor = params.cloudColor ?? "#ffffff";
  const cloudShade = params.cloudShade ?? "#8fa6c8";
  const cloudUnderTint = params.cloudUnderTint ?? cloudShade;
  const horizonGlowColor = params.horizonGlowColor ?? "#ffd8a8";
  const lightColor = params.lightColor ?? "#fff4e0";
  const ambientColor = params.ambientColor ?? "#cfe3ff";
  const rain = clamp01(params.rain ?? 0);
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
  const sunRay = clamp01(params.sunRay ?? 0);
  const stormCurtain = clamp01(params.stormCurtain ?? 0);
  const frostGlaze = clamp01(params.frostGlaze ?? 0);
  const horizonGlow = clamp01(params.horizonGlow ?? 0);
  const cloudRimBoost = clamp01(params.cloudRimBoost ?? 0);
  const cloudUnderShift = clamp01(params.cloudUnderShift ?? 0);
  const lampHaloBoost = clamp01(params.lampHaloBoost ?? 0);
  const windDir = params.windDir === -1 ? -1 : 1;
  const sun = params.sun ?? { x: 544, y: 168, radius: 26, opacity: 0 };
  const moon = params.moon ?? { x: 538, y: 196, radius: 21, opacity: 0 };
  const visibility = Math.max(60, params.visibility ?? 30000);
  const beta = Fog_Beta_Numerator / visibility;
  const veilRef = 1 - Math.exp(-beta * Depth_Mid_M);
  const veilColor = Mix_Hex(fogColor, dustColor, clamp01(dust * 1.1) * (1 - 0.5 * fog) * 0.85);
  const skyFog = clamp01(0.85 * Math.max(fog, haze * 0.75) + 0.3 * veilRef);
  const veilAlpha = clamp01(0.55 * Math.max(fog, haze * 0.8) + 0.2 * veilRef);
  const bandAlpha = clamp01(0.48 * fog + 0.34 * haze + 0.28 * veilRef);
  const Extinction_Of = (depth) => clamp01(1 - Math.exp(-beta * depth) + (0.22 * fog + 0.12 * haze) * (depth / Depth_Far_M));
  const extFar = Extinction_Of(Depth_Far_M);
  const extMid = Extinction_Of(Depth_Mid_M);
  const extNear = Extinction_Of(Depth_Near_M);
  const extGround = Extinction_Of(Depth_Ground_M);
  const snowColor = Mix_Hex("#ffffff", Mix_Hex(ambientColor, sky[1], 0.5), clamp01(0.1 + 0.45 * (1 - light)));
  const nearBase = Mix_Hex(Mix_Hex(foliage[0], ground, 0.32), "#0b1220", 0.12);
  const midBase = Mix_Hex(foliage[1], foliage[0], 0.5);
  const farBase = Mix_Hex(foliage[1], sky[2], 0.42);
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
    rain,
    cloudColor,
    cloudShade,
    cloudUnderTint,
    horizonGlowColor,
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
    sunRay,
    stormCurtain,
    frostGlaze,
    horizonGlow,
    cloudRimBoost,
    cloudUnderShift,
    lampHaloBoost,
    windDir,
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
    groundTop: Mix_Hex(Mix_Hex(ground, sky[2], 0.34), veilColor, extGround),
    groundMid: groundBase,
    groundLow: Mix_Hex(Mix_Hex(ground, "#0b1220", 0.18), veilColor, extGround * 0.7),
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
  const isDay = tone.luma === "light";
  const skyTop = isDay ? Mix_Hex(tone.sky[0], "#1743a8", 0.62) : tone.sky[0];
  const skyLow = isDay ? Mix_Hex(tone.sky[2], "#ffffff", 0.42) : tone.sky[2];
  const fogMix = isDay ? tone.skyFog * 0.55 : tone.skyFog;
  const samples = Sky_Sample_Ratio.map((ratio) => {
    const y = ratio * horizon;
    const offset = Math.pow(clamp01(y / horizon), Sky_Curve_Power);
    const raw = offset < 0.5 ? Mix_Hex(skyTop, tone.sky[1], offset / 0.5) : Mix_Hex(tone.sky[1], skyLow, (offset - 0.5) / 0.5);
    return { offset, color: Mix_Hex(raw, tone.veilColor, fogMix) };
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
  const light = Soft_Gradient(ctx, "sc-vb", Mix_Hex(tone.sky[2], tone.lightColor, 0.32));
  const dark = Soft_Gradient(ctx, "sc-vd", Mix_Hex(tone.sky[0], "#000000", 0.22));
  const domeX = tone.sun.opacity > 0.04 ? tone.sun.x : tone.moon.opacity > 0.04 ? tone.moon.x : width * 0.72;
  const domeY = tone.sun.opacity > 0.04 ? clampRange(tone.sun.y + 36, 96, horizon * 0.72) : horizon * 0.36;
  const blobs = [
    { x: domeX, y: domeY, rx: 320, ry: 210, fill: light, alpha: isDay ? 0.22 : 0.14 },
    { x: width * 0.24, y: horizon * 0.56, rx: 320, ry: 165, fill: light, alpha: isDay ? 0.1 : 0.07 },
    { x: width * 0.5, y: horizon * 0.08, rx: 330, ry: 120, fill: dark, alpha: isDay ? 0.12 : 0.06 }
  ];
  return `<rect x="0" y="0" width="${width}" height="${horizon}" fill="url(#${id})"/>${blobs.map((blob) => `<ellipse cx="${formatNum(blob.x)}" cy="${formatNum(blob.y)}" rx="${blob.rx}" ry="${blob.ry}" fill="url(#${blob.fill})" opacity="${blob.alpha}"/>`).join("")}`;
};

const Horizon_Glow_Layer = (ctx, tone) => {
  if (tone.horizonGlow < 0.04) return "";
  const { width, horizon } = ctx;
  const center = clampRange(tone.source.x, width * 0.2, width * 0.86);
  const glowId = Def_Put(
    ctx,
    "sc-hg",
    `<radialGradient id="sc-hg"><stop offset="0" stop-color="${tone.horizonGlowColor}" stop-opacity="${formatAlpha(0.76 * tone.horizonGlow)}"/><stop offset=".5" stop-color="${tone.horizonGlowColor}" stop-opacity="${formatAlpha(0.32 * tone.horizonGlow)}"/><stop offset="1" stop-color="${tone.horizonGlowColor}" stop-opacity="0"/></radialGradient>`
  );
  return `<ellipse cx="${formatNum(center)}" cy="${formatNum(horizon - 22)}" rx="${formatNum(width * 0.84)}" ry="185" fill="url(#${glowId})"/>`;
};

const Star_Layer = (ctx, tone) => {
  if (tone.stars < 0.03) return "";
  const { rng, width, horizon } = ctx;
  const count = Math.round(Star_Max_Count * tone.stars * (1 - 0.7 * tone.skyFog));
  const buckets = [
    { size: "1.3", alpha: 0.5, paths: [] },
    { size: "1.9", alpha: 0.75, paths: [] },
    { size: "2.5", alpha: 0.95, paths: [] }
  ];
  const glints = [];
  for (let i = 0; i < count; i += 1) {
    const x = rng() * width;
    const y = 6 + Math.pow(rng(), 1.35) * (horizon - 180);
    const nearSun = Math.hypot(x - tone.sun.x, y - tone.sun.y) < tone.sun.radius * 2.4;
    const nearMoon = Math.hypot(x - tone.moon.x, y - tone.moon.y) < tone.moon.radius * 2;
    if (nearSun || nearMoon) continue;
    const pick = rng();
    if (pick > 0.93 && glints.length < 10) {
      const arm = 3.2 + rng() * 2.4;
      glints.push(`<path d="M${formatNum(x - arm)} ${formatNum(y)}H${formatNum(x + arm)}M${formatNum(x)} ${formatNum(y - arm)}V${formatNum(y + arm)}"/>`);
    } else {
      const bucket = pick > 0.85 ? buckets[2] : pick > 0.52 ? buckets[1] : buckets[0];
      bucket.paths.push(`M${formatNum(x)} ${formatNum(y)}h.1`);
    }
  }
  const groups = buckets.filter((bucket) => bucket.paths.length > 0).map((bucket) => `<path d="${bucket.paths.join("")}" stroke="#ffffff" stroke-width="${bucket.size}" stroke-linecap="round" fill="none" opacity="${formatAlpha(bucket.alpha * clamp01(0.4 + tone.stars))}"/>`);
  if (glints.length > 0) groups.push(`<path d="${glints.join("")}" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" fill="none" opacity="${formatAlpha(clamp01(0.4 + tone.stars * 0.5))}"/>`);
  return `<g opacity="${formatAlpha(clamp01(0.35 + tone.stars * 0.75))}">${groups.join("")}</g>`;
};

const Sun_Layer = (ctx, tone) => {
  const sun = tone.sun;
  if (sun.opacity < 0.02 || sun.radius < 1) return "";
  const dim = clamp01(1 - 0.82 * tone.cloud + 0.25 * tone.cloudRimBoost);
  const halo = clamp01(sun.opacity * (0.35 + 0.65 * tone.light) * dim);
  const disc = clamp01(sun.opacity * (0.3 + 0.7 * dim));
  const glow = Mix_Hex(tone.lightColor, "#ffffff", 0.35);
  const discLight = Mix_Hex(tone.lightColor, "#ffffff", 0.55);
  const discEdge = Mix_Hex(tone.lightColor, "#ffd27a", 0.52);
  const wide = Def_Put(
    ctx,
    "sc-sw",
    `<radialGradient id="sc-sw"><stop offset="0" stop-color="${glow}" stop-opacity="${formatAlpha(0.62 * halo)}"/><stop offset=".2" stop-color="${glow}" stop-opacity="${formatAlpha(0.26 * halo)}"/><stop offset=".55" stop-color="${glow}" stop-opacity="${formatAlpha(0.08 * halo)}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`
  );
  const inner = Def_Put(
    ctx,
    "sc-si",
    `<radialGradient id="sc-si"><stop offset="0" stop-color="${glow}" stop-opacity="${formatAlpha(0.92 * halo)}"/><stop offset=".45" stop-color="${glow}" stop-opacity="${formatAlpha(0.44 * halo)}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`
  );
  const core = Def_Put(
    ctx,
    "sc-sd",
    `<radialGradient id="sc-sd"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="${discLight}"/><stop offset=".88" stop-color="${discEdge}" stop-opacity=".96"/><stop offset="1" stop-color="${discEdge}" stop-opacity="0"/></radialGradient>`
  );
  const center = `cx="${formatNum(sun.x)}" cy="${formatNum(sun.y)}"`;
  return `<circle ${center} r="${formatNum(sun.radius * 9.5)}" fill="url(#${wide})"/><circle ${center} r="${formatNum(sun.radius * 3)}" fill="url(#${inner})"/><circle ${center} r="${formatNum(sun.radius * 1.05)}" fill="url(#${core})" opacity="${formatAlpha(disc)}"/>`;
};

const Sun_Ray_Layer = (ctx, tone) => {
  const effectiveRay = Math.max(tone.sunRay, tone.sun.opacity > 0.6 && tone.cloud < 0.25 ? 0.26 : 0);
  if (effectiveRay < 0.04 || tone.sun.opacity < 0.08) return "";
  const { sun } = tone;
  const rayColor = Mix_Hex(tone.lightColor, "#ffffff", 0.45);
  const rayId = Def_Put(
    ctx,
    "sc-sr",
    `<linearGradient id="sc-sr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rayColor}" stop-opacity=".44"/><stop offset=".55" stop-color="${rayColor}" stop-opacity=".16"/><stop offset="1" stop-color="${rayColor}" stop-opacity="0"/></linearGradient>`
  );
  const rays = [
    { dx1: -24, dx2: -156, w: 38, len: 270, op: 0.24 },
    { dx1: -8, dx2: -82, w: 48, len: 315, op: 0.3 },
    { dx1: 8, dx2: 6, w: 34, len: 275, op: 0.22 },
    { dx1: 22, dx2: 78, w: 26, len: 225, op: 0.16 }
  ];
  const dir = sun.x > ctx.width * 0.5 ? 1 : -1;
  const shapes = rays.map((ray) => {
    const x0 = sun.x + ray.dx1 * dir;
    const y0 = sun.y + 8;
    const x1 = clampRange(sun.x + ray.dx2 * dir, 12, ctx.width - 12);
    const y1 = Math.min(ctx.horizon - 20, y0 + ray.len);
    return `<polygon points="${formatNum(x0 - 6)},${formatNum(y0)} ${formatNum(x0 + 6)},${formatNum(y0)} ${formatNum(x1 + ray.w)},${formatNum(y1)} ${formatNum(x1 - ray.w)},${formatNum(y1)}" opacity="${formatAlpha(ray.op * effectiveRay)}"/>`;
  });
  return `<g fill="url(#${rayId})">${shapes.join("")}</g>`;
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
    `<radialGradient id="sc-mh"><stop offset="0" stop-color="${glow}" stop-opacity="${formatAlpha(0.58 * halo)}"/><stop offset=".32" stop-color="${glow}" stop-opacity="${formatAlpha(0.22 * halo)}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`
  );
  const discId = Def_Put(
    ctx,
    "sc-md",
    `<radialGradient id="sc-md" cx=".38" cy=".38"><stop offset="0" stop-color="${Mix_Hex(body, "#ffffff", 0.55)}"/><stop offset=".7" stop-color="${body}"/><stop offset=".93" stop-color="${body}" stop-opacity=".92"/><stop offset="1" stop-color="${body}" stop-opacity="0"/></radialGradient>`
  );
  const mare = Mix_Hex(body, tone.sky[0], 0.55);
  const spots = [
    { dx: -0.28, dy: -0.18, rx: 0.26, ry: 0.2 },
    { dx: 0.22, dy: 0.1, rx: 0.2, ry: 0.16 },
    { dx: -0.1, dy: 0.34, rx: 0.16, ry: 0.12 }
  ].map((spot) => Ellipse_Tag(moon.x + spot.dx * moon.radius, moon.y + spot.dy * moon.radius, spot.rx * moon.radius, spot.ry * moon.radius));
  const limb = `<circle cx="${formatNum(moon.x + moon.radius * 0.22)}" cy="${formatNum(moon.y + moon.radius * 0.12)}" r="${formatNum(moon.radius * 0.86)}" fill="${tone.sky[0]}" opacity=".22"/>`;
  return `<circle cx="${formatNum(moon.x)}" cy="${formatNum(moon.y)}" r="${formatNum(moon.radius * 5.4)}" fill="url(#${haloId})"/><g opacity="${formatAlpha(moon.opacity * (0.55 + 0.45 * tone.moonLight))}"><circle cx="${formatNum(moon.x)}" cy="${formatNum(moon.y)}" r="${formatNum(moon.radius)}" fill="url(#${discId})"/><g fill="${mare}" opacity=".28">${spots.join("")}</g>${limb}</g>`;
};

const Storm_Curtain_Layer = (ctx, tone) => {
  if (tone.stormCurtain < 0.04) return "";
  const { width, horizon, rng } = ctx;
  const curtainColor = Mix_Hex(tone.cloudUnderTint, tone.sky[0], 0.35);
  const id = Def_Put(
    ctx,
    "sc-rc",
    `<linearGradient id="sc-rc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${curtainColor}" stop-opacity=".38"/><stop offset=".6" stop-color="${curtainColor}" stop-opacity=".18"/><stop offset="1" stop-color="${curtainColor}" stop-opacity="0"/></linearGradient>`
  );
  const shelfId = Def_Put(
    ctx,
    "sc-st",
    `<radialGradient id="sc-st"><stop offset="0" stop-color="${tone.cloudUnderTint}" stop-opacity=".55"/><stop offset=".6" stop-color="${tone.cloudUnderTint}" stop-opacity=".24"/><stop offset="1" stop-color="${tone.cloudUnderTint}" stop-opacity="0"/></radialGradient>`
  );
  const slant = tone.windDir * (18 + 56 * tone.wind);
  const bands = [];
  for (let i = 0; i < 3; i += 1) {
    const topX = width * (0.15 + i * 0.32) + (rng() - 0.5) * 40;
    const topY = 155 + rng() * 55;
    const botX = topX + slant;
    const halfW = 78 + rng() * 46;
    bands.push(`<polygon points="${formatNum(topX - halfW)},${formatNum(topY)} ${formatNum(topX + halfW)},${formatNum(topY)} ${formatNum(botX + halfW * 1.25)},${formatNum(horizon)} ${formatNum(botX - halfW * 1.25)},${formatNum(horizon)}" opacity="${formatAlpha(0.35 * tone.stormCurtain)}"/>`);
  }
  const shelves = [
    Ellipse_Tag(width * 0.25, 118, 220, 46),
    Ellipse_Tag(width * 0.72, 146, 240, 52),
    Ellipse_Tag(width * 0.48, 196, 260, 44)
  ];
  return `<g fill="url(#${shelfId})" opacity="${formatAlpha(0.8 * tone.stormCurtain)}">${shelves.join("")}</g><g fill="url(#${id})">${bands.join("")}</g>`;
};

const Cloud_Shape = (rng, cx, cy, cloudWidth, cloudHeight, flatness) => {
  const puffs = [];
  const count = clampRange(Math.round(cloudWidth / 24), 4, 10);
  const ryRatio = 0.78 - 0.16 * clamp01(flatness);
  for (let i = 0; i < count; i += 1) {
    const slot = count === 1 ? 0.5 : i / (count - 1);
    const dome = Math.sin(slot * Math.PI);
    const radius = cloudWidth * (0.1 + 0.125 * dome) * (0.85 + 0.3 * rng());
    puffs.push({
      x: cx + (slot - 0.5) * cloudWidth + (rng() - 0.5) * cloudWidth * 0.05,
      y: cy - dome * cloudHeight * (0.42 + 0.32 * rng()),
      rx: radius * 1.38,
      ry: radius * ryRatio,
      lit: dome > 0.35,
      base: false
    });
  }
  if (cloudWidth >= Cloud_Base_Min_Width) puffs.push({ x: cx, y: cy + cloudHeight * 0.06, rx: cloudWidth * 0.44, ry: cloudHeight * 0.16, lit: false, base: true });
  return puffs;
};

const Cirrus_Layer = (ctx, tone) => {
  if (tone.cloud > 0.72) return "";
  const { rng, width, detail } = ctx;
  if (detail === 0) return "";
  const wispColor = Mix_Hex(tone.cloudColor, "#ffffff", 0.35);
  const id = Def_Put(
    ctx,
    "sc-cw",
    `<linearGradient id="sc-cw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${wispColor}" stop-opacity="0"/><stop offset=".45" stop-color="${wispColor}" stop-opacity=".42"/><stop offset="1" stop-color="${wispColor}" stop-opacity="0"/></linearGradient>`
  );
  const streaks = [];
  const count = detail === 2 ? 4 : 2;
  for (let i = 0; i < count; i += 1) {
    const x0 = width * (0.04 + 0.22 * i) + rng() * 40;
    const y0 = 42 + rng() * 115;
    const len = 140 + rng() * 150;
    const lift = -12 - rng() * 18;
    streaks.push(
      `<path d="M${formatNum(x0)} ${formatNum(y0)}Q${formatNum(x0 + len * 0.5)} ${formatNum(y0 + lift)} ${formatNum(x0 + len)} ${formatNum(y0 + lift * 0.35)}" stroke-width="${formatNum(2.2 + rng() * 2.8)}" opacity="${formatAlpha(0.32 + (1 - tone.cloud) * 0.24)}"/>`
    );
  }
  return `<g fill="none" stroke="url(#${id})" stroke-linecap="round">${streaks.join("")}</g>`;
};

const Cloud_Layer = (ctx, tone) => {
  const { rng, width, horizon, detail } = ctx;
  const parts = [];
  const cirrus = Cirrus_Layer(ctx, tone);
  if (cirrus) parts.push(cirrus);
  const density = detail === 2 ? 1 : detail === 1 ? 0.7 : 0.45;
  const spread = (1 + Math.max(0, tone.cloud - 0.55) * 1.15) * (1 + 0.24 * tone.wind);
  const sheetAlpha = clamp01((tone.cloud - 0.65) * 2.3) * 0.88;
  if (sheetAlpha > 0.02) {
    const sheetTop = Mix_Hex(Mix_Hex(tone.cloudShade, tone.sky[0], 0.35 + tone.cloudUnderShift * 0.25), tone.veilColor, tone.skyFog * 0.6);
    const sheetLow = Mix_Hex(Mix_Hex(tone.cloudUnderTint, tone.sky[2], 0.35), tone.veilColor, tone.skyFog * 0.6);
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
    const underColor = Mix_Hex(shadeColor, tone.cloudUnderTint, 0.55 + tone.cloudUnderShift * 0.35);
    const bodyColor = Mix_Hex(bodyRaw, shadeColor, 0.2);
    const litColor = Mix_Hex(bodyRaw, "#ffffff", clamp01(0.24 + 0.5 * tone.light + 0.28 * tone.cloudRimBoost));
    const shadeId = Soft_Gradient(ctx, `sc-cs${layer.key}`, shadeColor);
    const bodyId = Soft_Gradient(ctx, `sc-cb${layer.key}`, bodyColor);
    const underId = Soft_Gradient(ctx, `sc-cu${layer.key}`, underColor);
    const litId = Soft_Gradient(ctx, `sc-cl${layer.key}`, litColor);
    const shade = [];
    const body = [];
    const under = [];
    const lit = [];
    for (let i = 0; i < count; i += 1) {
      const slot = (i + 0.5) / count;
      let cx = slot * width + (rng() - 0.5) * (width / count) * 0.8;
      let cy = layer.yMin + rng() * (layer.yMax - layer.yMin);
      if (cy < 86 && cx < 236 && (tone.luma === "dark" || tone.horizonGlow > 0.2)) {
        cy = 96 + rng() * Math.max(20, layer.yMax - 96);
      }
      const cloudWidth = (layer.widthMin + rng() * (layer.widthMax - layer.widthMin)) * (layer.scaleMin + rng() * (layer.scaleMax - layer.scaleMin)) * spread;
      const cloudHeight = cloudWidth * (0.26 + 0.1 * rng());
      for (const puff of Cloud_Shape(rng, cx, cy, cloudWidth, cloudHeight, tone.cloud)) {
        body.push(Ellipse_Tag(puff.x, puff.y, puff.rx, puff.ry));
        if (puff.base) {
          under.push(Ellipse_Tag(puff.x, puff.y + puff.ry * 0.35, puff.rx * 0.96, puff.ry * 0.72));
          continue;
        }
        shade.push(Ellipse_Tag(puff.x, puff.y + puff.ry * 0.58, puff.rx * 1.04, puff.ry * 0.86));
        under.push(Ellipse_Tag(puff.x + puff.rx * 0.04, puff.y + puff.ry * 0.52, puff.rx * 0.92, puff.ry * 0.6));
        if (layer.lit && puff.lit && puff.rx > Cloud_Lit_Min_Radius) {
          const sunSign = puff.x < tone.source.x ? 1 : -1;
          lit.push(Ellipse_Tag(puff.x + sunSign * puff.rx * 0.18, puff.y - puff.ry * 0.36, puff.rx * 0.62, puff.ry * 0.48));
        }
      }
    }
    parts.push(`<g fill="url(#${shadeId})" opacity="${formatAlpha(layer.alpha * 0.85)}">${shade.join("")}</g>`);
    parts.push(`<g fill="url(#${bodyId})" opacity="${layer.alpha}">${body.join("")}</g>`);
    if (under.length > 0) parts.push(`<g fill="url(#${underId})" opacity="${formatAlpha(layer.alpha * (Cloud_Under_Strength + tone.cloudUnderShift * 0.25))}">${under.join("")}</g>`);
    if (lit.length > 0) parts.push(`<g fill="url(#${litId})" opacity="${formatAlpha(layer.alpha * clamp01(0.35 + 0.5 * tone.light + 0.35 * tone.cloudRimBoost))}">${lit.join("")}</g>`);
  }
  return parts.join("");
};

const Day_Light_Layer = (ctx, tone) => {
  if (tone.luma !== "light") return "";
  const { width, horizon } = ctx;
  const sun = tone.sun;
  const glowColor = Mix_Hex(tone.lightColor, "#ffffff", 0.4);
  const parts = [];
  if (sun.opacity > 0.04) {
    const strength = clamp01(0.5 + sun.opacity);
    const bloomId = Def_Put(
      ctx,
      "sc-db",
      `<radialGradient id="sc-db"><stop offset="0" stop-color="${glowColor}" stop-opacity="${formatAlpha(0.82 * strength)}"/><stop offset=".32" stop-color="${glowColor}" stop-opacity="${formatAlpha(0.36 * strength)}"/><stop offset="1" stop-color="${glowColor}" stop-opacity="0"/></radialGradient>`
    );
    parts.push(`<circle cx="${formatNum(sun.x)}" cy="${formatNum(sun.y)}" r="${formatNum(sun.radius * 9)}" fill="url(#${bloomId})"/>`);
    const shaftId = Def_Put(
      ctx,
      "sc-ds",
      `<linearGradient id="sc-ds" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${glowColor}" stop-opacity=".46"/><stop offset=".6" stop-color="${glowColor}" stop-opacity=".16"/><stop offset="1" stop-color="${glowColor}" stop-opacity="0"/></linearGradient>`
    );
    const dir = sun.x > width * 0.5 ? 1 : -1;
    const shafts = [
      { dx: -20, dx2: -170, w: 46, len: 380, op: 0.6 },
      { dx: 4, dx2: -70, w: 58, len: 430, op: 0.72 },
      { dx: 26, dx2: 40, w: 40, len: 340, op: 0.5 }
    ];
    const shapes = shafts.map((shaft) => {
      const x0 = sun.x + shaft.dx * dir;
      const y0 = sun.y + 10;
      const x1 = clampRange(sun.x + shaft.dx2 * dir, 8, width - 8);
      const y1 = Math.min(horizon - 10, y0 + shaft.len);
      return `<polygon points="${formatNum(x0 - 8)},${formatNum(y0)} ${formatNum(x0 + 8)},${formatNum(y0)} ${formatNum(x1 + shaft.w)},${formatNum(y1)} ${formatNum(x1 - shaft.w)},${formatNum(y1)}" opacity="${formatAlpha(shaft.op * clamp01(0.55 + tone.sunRay * 0.6))}"/>`;
    });
    parts.push(`<g fill="url(#${shaftId})">${shapes.join("")}</g>`);
  }
  const hazeColor = Mix_Hex(tone.sky[2], "#ffffff", 0.6);
  const hazeId = Def_Put(
    ctx,
    "sc-dh",
    `<linearGradient id="sc-dh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hazeColor}" stop-opacity="0"/><stop offset="1" stop-color="${hazeColor}" stop-opacity=".62"/></linearGradient>`
  );
  parts.push(`<rect x="0" y="${formatNum(horizon - 240)}" width="${width}" height="240" fill="url(#${hazeId})"/>`);
  return parts.join("");
};

const Vignette_Layer = (ctx, tone) => {
  if (tone.luma !== "light") return "";
  const { width, height } = ctx;
  const id = Def_Put(
    ctx,
    "sc-vg",
    `<radialGradient id="sc-vg" cx="${formatNum(width / 2)}" cy="${formatNum(height * 0.42)}" r="${formatNum(Math.max(width, height) * 0.74)}" gradientUnits="userSpaceOnUse"><stop offset=".45" stop-color="#0b1220" stop-opacity="0"/><stop offset="1" stop-color="#0b1220" stop-opacity=".36"/></radialGradient>`
  );
  return `<rect x="0" y="0" width="${width}" height="${height}" fill="url(#${id})"/>`;
};

const Ridge_Set = (ctx) => {
  const { rng, width, horizon, detail } = ctx;
  return Ridge_Spec_List.map((spec) => {
    const phases = spec.waves.map(() => rng() * Math.PI * 2);
    const points = [];
    let x = -20;
    while (x <= width + 20) {
      const slot = x / width;
      const wave =
        0.55 * Math.sin(slot * spec.waves[0] * Math.PI * 2 + phases[0]) + 0.3 * Math.sin(slot * spec.waves[1] * Math.PI * 2 + phases[1]) + 0.15 * Math.sin(slot * spec.waves[2] * Math.PI * 2 + phases[2]);
      const y = horizon - spec.drop - spec.amp * (0.5 + 0.5 * wave) - (rng() - 0.5) * (detail === 2 ? 2.5 : 1);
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

const Ridge_Crest_Line = (points) => `M${points.map((point) => `${formatNum(point.x)} ${formatNum(point.y)}`).join("L")}`;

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
  const mistTop = horizon - 88;
  const mistId = Def_Put(
    ctx,
    "sc-vm",
    `<linearGradient id="sc-vm" x1="0" y1="${mistTop}" x2="0" y2="${horizon}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${tone.veilColor}" stop-opacity="0"/><stop offset=".65" stop-color="${tone.veilColor}" stop-opacity="${formatAlpha(0.32 + 0.25 * tone.fog)}"/><stop offset="1" stop-color="${tone.veilColor}" stop-opacity="0"/></linearGradient>`
  );
  parts.push(`<rect x="0" y="${mistTop}" width="${width}" height="88" fill="url(#${mistId})"/>`);
  parts.push(`<path d="${Ridge_Path(mid.points, horizon + 12)}" fill="${tone.midColor}"/>`);
  if (tone.snowCover > 0.12) {
    parts.push(`<path d="${Snow_Cap_Path(far.points, 7)}" fill="${tone.snowColor}" opacity="${formatAlpha(0.55 * tone.snowCover)}"/>`);
    parts.push(`<path d="${Snow_Cap_Path(mid.points, 6)}" fill="${tone.snowColor}" opacity="${formatAlpha(0.75 * tone.snowCover)}"/>`);
  } else if (tone.light > 0.4) {
    parts.push(`<path d="${Ridge_Crest_Line(mid.points)}" fill="none" stroke="${Mix_Hex(tone.lightColor, "#ffffff", 0.5)}" stroke-width="1.2" opacity="${formatAlpha(0.24 * tone.light)}"/>`);
  }
  const trees = [];
  const treeStep = detail === 2 ? 22 : detail === 1 ? 38 : 0;
  if (treeStep > 0) {
    for (let x = 8 + rng() * 14; x < width - 6; x += treeStep * (0.7 + 0.6 * rng())) {
      const baseY = Ridge_Y_At(near, x);
      if (isHiddenPoint(ctx, x, baseY - 6)) continue;
      const treeHeight = 8 + rng() * 11;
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

const Tree_Shape = (x, baseY, height, halfWidth, kind) => {
  if (kind === "round") {
    const r = halfWidth;
    return `M${formatNum(x - r)} ${formatNum(baseY)}a${formatNum(r)} ${formatNum(r * 1.2)} 0 0 1 ${formatNum(r * 2)} 0Z`;
  }
  const w = halfWidth;
  const h = height;
  const midY = baseY - h * 0.42;
  return `M${formatNum(x - w)} ${formatNum(baseY)}L${formatNum(x)} ${formatNum(baseY - h * 0.72)}L${formatNum(x + w)} ${formatNum(baseY)}ZM${formatNum(x - w * 0.72)} ${formatNum(midY)}L${formatNum(x)} ${formatNum(baseY - h)}L${formatNum(x + w * 0.72)} ${formatNum(midY)}Z`;
};

const Meadow_Points = (ctx, baseY, amplitude, waves, phase) => {
  const { width } = ctx;
  const points = [];
  for (let x = -12; x <= width + 12; x += 24) {
    points.push({ x, y: baseY + amplitude * Math.sin((x / width) * Math.PI * waves + phase) });
  }
  return points;
};

const Terrain_Detail_Layer = (ctx, tone) => {
  const { rng, width, height, horizon, detail } = ctx;
  if (detail === 0) return "";
  const parts = [];
  const band = height - horizon;
  const snowMix = clamp01(0.4 * tone.snowCover);
  const isDay = tone.luma === "light";
  const farTreeColor = Mix_Hex(Mix_Hex(tone.farColor, isDay ? "#1b2b4b" : tone.veilColor, isDay ? 0.3 : 0.22), tone.snowColor, snowMix);
  const nearTreeColor = Mix_Hex(Mix_Hex(tone.nearColor, "#0b1220", isDay ? 0.4 : 0.2), tone.snowColor, snowMix);
  const treeStep = detail === 2 ? 17 : 29;
  const farTrees = [];
  const nearTrees = [];
  for (let x = -6 + rng() * 10; x < width + 6; x += treeStep * (0.62 + 0.7 * rng())) {
    const kind = rng() > 0.42 ? "conifer" : "round";
    const farHeight = 11 + rng() * 8;
    farTrees.push(Tree_Shape(x + 4, horizon + 6 + rng() * 3, farHeight, farHeight * (kind === "round" ? 0.42 : 0.3), kind));
  }
  for (let x = 2 + rng() * 12; x < width + 6; x += treeStep * (0.72 + 0.66 * rng())) {
    const kind = rng() > 0.5 ? "conifer" : "round";
    const treeHeight = 16 + rng() * 12;
    nearTrees.push(Tree_Shape(x, horizon + 12 + rng() * 5, treeHeight, treeHeight * (kind === "round" ? 0.44 : 0.32), kind));
  }
  parts.push(`<path d="${farTrees.join("")}" fill="${farTreeColor}" opacity=".88"/>`);
  parts.push(`<path d="${nearTrees.join("")}" fill="${nearTreeColor}"/>`);
  const meadows = [
    { y: horizon + 34, amp: 4, waves: 2.4, fill: Mix_Hex(tone.groundTop, tone.midColor, 0.55), alpha: 0.94 },
    { y: horizon + 58, amp: 5, waves: 3.1, fill: Mix_Hex(tone.groundMid, tone.midColor, 0.7), alpha: 0.95 },
    { y: horizon + 82, amp: 6, waves: 2.2, fill: Mix_Hex(tone.groundLow, tone.nearColor, 0.65), alpha: 0.96 }
  ];
  meadows.forEach((meadow) => {
    const points = Meadow_Points(ctx, meadow.y, meadow.amp, meadow.waves, rng() * Math.PI * 2);
    parts.push(`<path d="${Ridge_Path(points, height)}" fill="${meadow.fill}" opacity="${formatAlpha(meadow.alpha)}"/>`);
    if (tone.light > 0.3 && tone.snowCover < 0.12) {
      parts.push(`<path d="${Ridge_Crest_Line(points)}" fill="none" stroke="${Mix_Hex(tone.lightColor, "#ffffff", 0.45)}" stroke-width="1" opacity="${formatAlpha(0.16 * tone.light)}"/>`);
    }
  });
  const tuftStep = detail === 2 ? 12 : 22;
  const tufts = [];
  for (let x = 4 + rng() * 10; x < width - 2; x += tuftStep * (0.6 + 0.8 * rng())) {
    const y = horizon + 30 + rng() * (band - 44);
    const blade = 5 + rng() * 4;
    tufts.push(`M${formatNum(x - 2)} ${formatNum(y)}l-1.4 ${formatNum(-blade * 0.8)}M${formatNum(x)} ${formatNum(y)}v${formatNum(-blade)}M${formatNum(x + 2)} ${formatNum(y)}l1.4 ${formatNum(-blade * 0.8)}`);
  }
  if (tufts.length > 0) {
    parts.push(`<path d="${tufts.join("")}" fill="none" stroke="${Mix_Hex(tone.midColor, "#0b1220", isDay ? 0.5 : 0.3)}" stroke-width="1.2" stroke-linecap="round" opacity="${formatAlpha(isDay ? 0.85 : 0.62)}"/>`);
  }
  return parts.join("");
};

const Light_Column = (ctx, tone, strength) => {
  const source = tone.source;
  if (source.alpha * strength < 0.05) return "";
  const { horizon, rng } = ctx;
  const parts = [];
  const rows = 8;
  for (let i = 0; i < rows; i += 1) {
    const depth = i / (rows - 1);
    parts.push(
      `<ellipse cx="${formatNum(source.x + (rng() - 0.5) * 12)}" cy="${formatNum(horizon + 8 + depth * 46)}" rx="${formatNum(8 + depth * 26 + rng() * 6)}" ry="${formatNum(1.2 + depth * 1.5)}" opacity="${formatAlpha(source.alpha * strength * (0.64 - depth * 0.34))}"/>`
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
  const darkId = Soft_Gradient(ctx, "sc-gd", Mix_Hex(tone.ground, "#0b1220", 0.38));
  const lightId = Soft_Gradient(ctx, "sc-gl", Mix_Hex(tone.groundTop, "#ffffff", 0.25));
  const bandCount = detail === 0 ? 4 : 7;
  for (let i = 0; i < bandCount; i += 1) {
    const slot = (i + 0.5) / bandCount;
    parts.push(
      Ellipse_Tag(width * (0.5 + (rng() - 0.5) * 0.7), horizon + 5 + slot * slot * (band - 12), 140 + slot * 260, 2 + slot * 7).replace("/>", ` fill="url(#${i % 2 === 0 ? darkId : lightId})" opacity="${formatAlpha(i % 2 === 0 ? 0.18 : 0.16)}"/>`)
    );
  }
  if (tone.wet > 0.02) {
    parts.push(`<rect x="0" y="${horizon}" width="${width}" height="${band}" fill="${Mix_Hex(tone.ground, "#0a1424", 0.55)}" opacity="${formatAlpha(0.38 * tone.wet)}"/>`);
  }
  if (tone.frostGlaze > 0.04) {
    const frostId = Def_Put(
      ctx,
      "sc-fg",
      `<linearGradient id="sc-fg" x1="0" y1="${horizon}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e0f2fe" stop-opacity="${formatAlpha(0.45 * tone.frostGlaze)}"/><stop offset=".45" stop-color="#bae6fd" stop-opacity="${formatAlpha(0.24 * tone.frostGlaze)}"/><stop offset="1" stop-color="#93c5fd" stop-opacity="0"/></linearGradient>`
    );
    parts.push(`<rect x="0" y="${horizon}" width="${width}" height="${band}" fill="url(#${frostId})"/>`);
  }
  if (tone.snowCover > 0.02) {
    const snowId = Def_Put(
      ctx,
      "sc-sn",
      `<linearGradient id="sc-sn" x1="0" y1="${horizon}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${Mix_Hex(tone.snowColor, tone.sky[2], 0.25)}" stop-opacity="${formatAlpha(0.4 + 0.55 * tone.snowCover)}"/><stop offset="1" stop-color="${tone.snowColor}" stop-opacity="${formatAlpha(0.55 + 0.42 * tone.snowCover)}"/></linearGradient>`
    );
    parts.push(`<rect x="0" y="${horizon}" width="${width}" height="${band}" fill="url(#${snowId})"/>`);
    const driftId = Soft_Gradient(ctx, "sc-sd2", Mix_Hex(tone.snowColor, tone.ambientColor, 0.45));
    const driftCount = detail === 0 ? 3 : 5;
    for (let i = 0; i < driftCount; i += 1) {
      const slot = (i + 0.5) / driftCount;
      parts.push(
        `<ellipse cx="${formatNum(slot * width + (rng() - 0.5) * 60)}" cy="${formatNum(horizon + 12 + rng() * (band - 24))}" rx="${formatNum(80 + rng() * 110)}" ry="${formatNum(4 + rng() * 6)}" fill="url(#${driftId})" opacity="${formatAlpha(0.5 * tone.snowCover)}"/>`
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
    const puddleCount = Math.round(2 + tone.wet * 5);
    const puddles = [];
    const rims = [];
    for (let i = 0; i < puddleCount; i += 1) {
      const slot = (i + 0.5) / puddleCount;
      const x = slot * width + (rng() - 0.5) * 60;
      const y = horizon + 16 + rng() * (band - 28);
      const rx = 28 + rng() * 52;
      const ry = 3 + rng() * 7;
      puddles.push(Ellipse_Tag(x, y, rx, ry));
      rims.push(Ellipse_Tag(x - rx * 0.2, y - ry * 0.35, rx * 0.55, ry * 0.4));
    }
    parts.push(`<g fill="url(#${puddleId})" opacity="${formatAlpha(clamp01(tone.wet * 1.15))}">${puddles.join("")}</g>`);
    parts.push(`<g fill="url(#${rimId})" opacity="${formatAlpha(0.5 * tone.wet)}">${rims.join("")}</g>`);
    if (tone.rain > 0.2 && detail > 0) {
      const splashCount = Math.round(4 + tone.rain * 7);
      const splashes = [];
      for (let i = 0; i < splashCount; i += 1) {
        const x = width * (0.08 + 0.84 * rng());
        const y = horizon + 12 + rng() * (band - 34);
        const rx = 5 + rng() * 8;
        splashes.push(Ellipse_Tag(x, y, rx, rx * 0.32));
      }
      parts.push(`<g fill="none" stroke="${Mix_Hex(tone.sky[2], "#ffffff", 0.65)}" stroke-width="0.9" opacity="${formatAlpha(0.34 * tone.rain)}">${splashes.join("")}</g>`);
    }
  }
  if (tone.water > 0.04) {
    const waterTop = Mix_Hex(Mix_Hex(tone.sky[2], tone.sky[1], 0.35), tone.veilColor, tone.extGround);
    const waterLow = Mix_Hex(Mix_Hex(tone.sky[0], tone.ground, 0.5), tone.veilColor, tone.extGround);
    const waterId = Def_Put(
      ctx,
      "sc-wt",
      `<linearGradient id="sc-wt" x1="0" y1="${horizon + 4}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${waterTop}"/><stop offset="1" stop-color="${waterLow}"/></linearGradient>`
    );
    if (tone.water > 0.45) {
      parts.push(`<rect x="0" y="${horizon + 6}" width="${width}" height="${band - 6}" fill="url(#${waterId})" opacity="${formatAlpha(clamp01(0.45 + 0.5 * tone.water))}"/>`);
    } else {
      const scale = 0.6 + 0.4 * tone.water;
      const shore = Mix_Hex(tone.ground, "#0b1220", 0.38);
      const bodies = [
        { x: width * 0.38, y: horizon + 26, rx: 220, ry: 14 },
        { x: width * 0.68, y: horizon + 44, rx: 195, ry: 18 },
        { x: width * 0.22, y: horizon + 54, rx: 140, ry: 12 }
      ];
      const bodyTags = bodies.map((body) => Ellipse_Tag(body.x, body.y, body.rx * scale, body.ry * scale));
      const shoreTags = bodies.map((body) => Ellipse_Tag(body.x, body.y - 1.5, body.rx * scale + 5, body.ry * scale + 2.5));
      parts.push(`<g fill="${shore}" opacity="${formatAlpha(0.32 * tone.water)}">${shoreTags.join("")}</g>`);
      parts.push(`<g fill="url(#${waterId})" opacity="${formatAlpha(clamp01(0.35 + 0.65 * tone.water))}">${bodyTags.join("")}</g>`);
    }
    const rippleId = Soft_Gradient(ctx, "sc-wr", Mix_Hex(tone.sky[2], "#ffffff", 0.55));
    const ripples = [];
    const rippleCount = detail === 0 ? 5 : 10;
    for (let i = 0; i < rippleCount; i += 1) {
      ripples.push(Ellipse_Tag(width * (0.1 + 0.8 * rng()), horizon + 12 + rng() * (band - 22), 20 + rng() * 54, 0.9 + rng() * 0.9));
    }
    parts.push(`<g fill="url(#${rippleId})" opacity="${formatAlpha(0.48 * tone.water)}">${ripples.join("")}</g>`);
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
  const shadowColor = Mix_Hex(tone.ground, "#050a14", 0.55);
  const reach = 42 * length;
  const id = Def_Put(
    ctx,
    "sc-sh",
    `<linearGradient id="sc-sh" x1="0" y1="${horizon}" x2="0" y2="${horizon + reach}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${shadowColor}" stop-opacity="${formatAlpha(0.54 * tone.shadow)}"/><stop offset="1" stop-color="${shadowColor}" stop-opacity="0"/></linearGradient>`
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
  const castCount = detail === 0 ? 3 : 5;
  const casts = [];
  for (let i = 0; i < castCount; i += 1) {
    const x = width * (0.08 + 0.84 * rng());
    const y = horizon + 10 + rng() * (height - horizon - 30);
    casts.push(Ellipse_Tag(x, y, 42 + rng() * 64, 3 + rng() * 4.5));
  }
  parts.push(`<g fill="url(#${castId})" opacity="${formatAlpha(0.28 * tone.shadow)}">${casts.join("")}</g>`);
  if (tone.cloud > 0.25) {
    const cloudShadow = [];
    for (let i = 0; i < 3; i += 1) {
      cloudShadow.push(Ellipse_Tag(width * (0.2 + 0.3 * i) + (rng() - 0.5) * 80, horizon + 18 + rng() * 28, 120 + rng() * 90, 7 + rng() * 9));
    }
    parts.push(`<g fill="url(#${castId})" opacity="${formatAlpha(0.2 * tone.cloud * tone.shadow)}">${cloudShadow.join("")}</g>`);
  }
  return parts.join("");
};

const Lamp_Layer = (ctx, tone) => {
  if (tone.lamps < 0.03) return "";
  const { rng, width, horizon, height } = ctx;
  const count = Math.round(4 + tone.lamps * 6);
  const haloBoost = 1 + tone.lampHaloBoost * 0.65;
  const glowId = Def_Put(
    ctx,
    "sc-lg",
    `<radialGradient id="sc-lg"><stop offset="0" stop-color="#fff3cf" stop-opacity=".95"/><stop offset=".35" stop-color="#ffcf7a" stop-opacity=".62"/><stop offset="1" stop-color="#ff9d3c" stop-opacity="0"/></radialGradient>`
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
    const x = 32 + slot * (width - 64) + (rng() - 0.5) * 32;
    const onGround = i % 3 === 1;
    const y = onGround ? horizon + 12 + rng() * (height - horizon - 50) : horizon - 4 - rng() * 12;
    const size = onGround ? 2.2 : 1.6;
    glows.push(`<circle cx="${formatNum(x)}" cy="${formatNum(y)}" r="${formatNum(size * 7 * haloBoost)}"/>`);
    dots.push(`<circle cx="${formatNum(x)}" cy="${formatNum(y)}" r="${formatNum(size)}"/>`);
    if (onGround) {
      const baseY = y + size * 2.4;
      grounds.push(Ellipse_Tag(x, baseY + 5, (30 + rng() * 24) * haloBoost, 6 + rng() * 4));
      if (tone.wet > 0.15 || tone.snowCover > 0.15) {
        streaks.push(Ellipse_Tag(x, baseY + 12, 8 + rng() * 6, 3.5 + rng() * 2.5));
      }
    }
  }
  const alpha = clamp01(0.32 + tone.lamps * 0.78);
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
    const bandTop = horizon - 200;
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
      wisps.push(Ellipse_Tag(slot * width + (rng() - 0.5) * 90, horizon - 75 + rng() * 110, 140 + rng() * 160, 12 + rng() * 18));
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
    Horizon_Glow_Layer(ctx, tone),
    Star_Layer(ctx, tone),
    Sun_Layer(ctx, tone),
    Sun_Ray_Layer(ctx, tone),
    Moon_Layer(ctx, tone),
    Storm_Curtain_Layer(ctx, tone),
    Cloud_Layer(ctx, tone),
    Day_Light_Layer(ctx, tone),
    Terrain_Layer(ctx, tone, ridges),
    Ground_Layer(ctx, tone),
    Terrain_Detail_Layer(ctx, tone),
    fxSvg,
    Shadow_Layer(ctx, tone, ridges),
    Lamp_Layer(ctx, tone),
    Fog_Layer(ctx, tone),
    Vignette_Layer(ctx, tone),
    Mask_Layer(ctx, tone)
  ];
  return `<svg class="wx-scene" viewBox="0 0 ${Canvas.width} ${Canvas.height}" width="${Canvas.width}" height="${Canvas.height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>${[...ctx.defs.values()].join("")}</defs>${parts.join("")}</svg>`;
};

export function Scene_Zone_Lumas(params, options = {}) {
  const { layout = Scene_Layout_Map } = options;
  const tone = Scene_Tone_Of(params, layout);
  const headBg = Mix_Hex(Mix_Hex(tone.sky[0], tone.sky[1], 0.08), tone.veilColor, tone.skyFog * 0.85);
  const rawGround = Mix_Hex(Mix_Hex(tone.groundMid, tone.snowColor, clamp01(0.65 * tone.snowCover + 0.35 * tone.frostGlaze)), tone.groundLow, 0.35);
  const footBg = Mix_Hex(rawGround, tone.veilColor, clamp01(tone.veilAlpha + tone.bandAlpha * 0.55));
  const metricZone = layout.Card_Zones.find((zone) => zone.name === "metric-strip");
  const metricBackdrop = metricZone ? Zone_Backdrop_Luminance(metricZone, tone) : Luminance_Of(headBg);
  return {
    headLuma: tone.luma === "dark" || Luminance_Of(headBg) < 0.24 ? "dark" : "light",
    heroLuma: tone.luma,
    metricLuma: metricBackdrop < 0.42 ? "dark" : "light",
    axisLuma: tone.luma,
    footLuma: Luminance_Of(footBg) < 0.32 ? "dark" : "light"
  };
}

export function Build_Scene_Svg(params, options = {}) {
  const { layout = Scene_Layout_Map, fxSvg = "" } = options;
  let scene = "";
  for (const detail of Detail_Ladder) {
    scene = Compose_Scene(params, layout, fxSvg, detail);
    if (Buffer.byteLength(scene, "utf8") <= Scene_Budget_Bytes) break;
  }
  return scene;
}
