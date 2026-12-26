import { Scene_Layout_Map } from "./SceneLayout.js";

const Fog_Beta_Numerator = 3.912;
const Depth_Far_M = 4800;
const Depth_Mid_M = 2200;
const Depth_Near_M = 950;
const Depth_Ground_M = 350;

export const Clamp01 = (value) => (value <= 0 ? 0 : value >= 1 ? 1 : value);
export const Clamp_Range = (value, min, max) => (value <= min ? min : value >= max ? max : value);

export const Hex_To_Rgb = (hex) => {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return [128, 128, 128];
  const value = Number.parseInt(clean, 16);
  if (!Number.isFinite(value)) return [128, 128, 128];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

export const Rgb_To_Hex = (r, g, b) => {
  const toPart = (channel) => Math.round(Clamp_Range(channel, 0, 255)).toString(16).padStart(2, "0");
  return `#${toPart(r)}${toPart(g)}${toPart(b)}`;
};

export const Mix_Hex = (leftHex, rightHex, ratio) => {
  const left = Hex_To_Rgb(leftHex);
  const right = Hex_To_Rgb(rightHex);
  const t = Clamp01(ratio);
  return Rgb_To_Hex(
    left[0] + (right[0] - left[0]) * t,
    left[1] + (right[1] - left[1]) * t,
    left[2] + (right[2] - left[2]) * t
  );
};

export const Linear_Luminance = (r, g, b) => {
  const linear = (channel) => {
    const unit = Clamp01(channel / 255);
    return unit <= 0.03928 ? unit / 12.92 : Math.pow((unit + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

export const Luminance_Of = (hex) => {
  const [r, g, b] = Hex_To_Rgb(hex);
  return Linear_Luminance(r, g, b);
};

export function Scene_Tone_Of(params = {}, layout = Scene_Layout_Map) {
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
  const rain = Clamp01(params.rain ?? 0);
  const snow = Clamp01(params.snow ?? 0);
  const hail = Clamp01(params.hail ?? 0);
  const cloud = Clamp01(params.cloud ?? 0);
  const fog = Clamp01(params.fog ?? 0);
  const haze = Clamp01(params.haze ?? 0);
  const dust = Clamp01(params.dust ?? 0);
  const wet = Clamp01(params.wet ?? 0);
  const water = Clamp01(params.water ?? 0);
  const snowCover = Clamp01(params.snowCover ?? 0);
  const lamps = Clamp01(params.lamps ?? 0);
  const shadow = Clamp01(params.shadow ?? 0);
  const light = Clamp01(params.light ?? 1);
  const ambient = Clamp01(params.ambient ?? 0.5);
  const stars = Clamp01(params.stars ?? 0);
  const moonLight = Clamp01(params.moonLight ?? 0);
  const wind = Clamp01(params.wind ?? 0);
  const tornado = Clamp01(params.tornado ?? 0);
  const lightning = Clamp01(params.lightning ?? 0);
  const heat = Clamp01(params.heat ?? 0);
  const petal = Clamp01(params.petal ?? 0);
  const leaf = Clamp01(params.leaf ?? 0);
  const catkin = Clamp01(params.catkin ?? 0);
  const sunRay = Clamp01(params.sunRay ?? 0);
  const stormCurtain = Clamp01(params.stormCurtain ?? 0);
  const frostGlaze = Clamp01(params.frostGlaze ?? 0);
  const horizonGlow = Clamp01(params.horizonGlow ?? 0);
  const cloudRimBoost = Clamp01(params.cloudRimBoost ?? 0);
  const cloudUnderShift = Clamp01(params.cloudUnderShift ?? 0);
  const lampHaloBoost = Clamp01(params.lampHaloBoost ?? 0);
  const windDir = params.windDir === -1 ? -1 : 1;
  const sun = params.sun ?? { x: 420, y: 150, radius: 26, opacity: 0 };
  const moon = params.moon ?? { x: 420, y: 170, radius: 21, opacity: 0 };
  const visibility = Math.max(60, params.visibility ?? 30000);
  const beta = Fog_Beta_Numerator / visibility;
  const veilRef = 1 - Math.exp(-beta * Depth_Mid_M);
  const veilColor = Mix_Hex(fogColor, dustColor, Clamp01(dust * 1.1) * (1 - 0.5 * fog) * 0.85);
  const skyFog = Clamp01(0.85 * Math.max(fog, haze * 0.75) + 0.3 * veilRef);
  const veilAlpha = Clamp01(0.55 * Math.max(fog, haze * 0.8) + 0.2 * veilRef);
  const bandAlpha = Clamp01(0.48 * fog + 0.34 * haze + 0.28 * veilRef);
  const Extinction_Of = (depth) => Clamp01(1 - Math.exp(-beta * depth) + (0.22 * fog + 0.12 * haze) * (depth / Depth_Far_M));
  const extFar = Extinction_Of(Depth_Far_M);
  const extMid = Extinction_Of(Depth_Mid_M);
  const extNear = Extinction_Of(Depth_Near_M);
  const extGround = Extinction_Of(Depth_Ground_M);
  const snowColor = Mix_Hex("#ffffff", Mix_Hex(ambientColor, sky[1], 0.5), Clamp01(0.1 + 0.45 * (1 - light)));
  const nearBase = Mix_Hex(Mix_Hex(foliage[0], ground, 0.32), "#0b1220", 0.12);
  const midBase = Mix_Hex(foliage[1], foliage[0], 0.5);
  const farBase = Mix_Hex(foliage[1], sky[2], 0.42);
  const farColor = Mix_Hex(Mix_Hex(farBase, snowColor, 0.35 * snowCover), veilColor, extFar);
  const midColor = Mix_Hex(Mix_Hex(midBase, snowColor, 0.28 * snowCover), veilColor, extMid);
  const nearColor = Mix_Hex(Mix_Hex(nearBase, snowColor, 0.18 * snowCover), veilColor, extNear);
  const groundBase = Mix_Hex(ground, veilColor, extGround);
  const sunAlpha = Clamp01(sun.opacity * (0.3 + 0.7 * light));
  const moonAlpha = Clamp01(moon.opacity * (0.15 + 0.85 * moonLight));
  const source = sunAlpha >= moonAlpha ? { x: sun.x, y: sun.y, alpha: sunAlpha, color: Mix_Hex(lightColor, "#ffffff", 0.3) } : { x: moon.x, y: moon.y, alpha: moonAlpha, color: "#e6ecff" };
  return {
    sky,
    foliage,
    ground,
    rain,
    snow,
    hail,
    cloudColor,
    cloudShade,
    cloudUnderTint,
    horizonGlowColor,
    lightColor,
    ambientColor,
    fogColor,
    dustColor,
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
    tornado,
    lightning,
    heat,
    petal,
    leaf,
    catkin,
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
    horizon: layout.Horizon_Y ?? 856,
    veilColor,
    skyFog,
    veilAlpha,
    bandAlpha,
    extFar,
    extMid,
    extNear,
    extGround,
    snowColor,
    farColor,
    midColor,
    nearColor,
    groundTop: Mix_Hex(Mix_Hex(ground, sky[2], 0.34), veilColor, extGround),
    groundMid: groundBase,
    groundLow: Mix_Hex(Mix_Hex(ground, "#0b1220", 0.18), veilColor, extGround * 0.7),
    source
  };
}

const Zone_Backdrop_Luminance = (zone, tone) => {
  const skyHeight = tone.horizon || 1;
  const center = zone.y + zone.height * 0.5;
  const t = Clamp01(center / skyHeight);
  const raw = t < 0.5 ? Mix_Hex(tone.sky[0], tone.sky[1], t * 2) : Mix_Hex(tone.sky[1], tone.sky[2], (t - 0.5) * 2);
  const veiled = Mix_Hex(raw, tone.veilColor, tone.skyFog * 0.7);
  return Luminance_Of(veiled);
};

export function Scene_Zone_Lumas(params = {}, options = {}) {
  const { layout = Scene_Layout_Map } = options;
  const tone = Scene_Tone_Of(params, layout);
  const headBg = Mix_Hex(Mix_Hex(tone.sky[0], tone.sky[1], 0.08), tone.veilColor, tone.skyFog * 0.85);
  const rawGround = Mix_Hex(Mix_Hex(tone.groundMid, tone.snowColor, Clamp01(0.65 * tone.snowCover + 0.35 * tone.frostGlaze)), tone.groundLow, 0.35);
  const footBg = Mix_Hex(rawGround, tone.veilColor, Clamp01(tone.veilAlpha + tone.bandAlpha * 0.55));
  const metricZone = layout.Card_Zones?.find((zone) => zone.name === "metric-strip");
  const metricBackdrop = metricZone ? Zone_Backdrop_Luminance(metricZone, tone) : Luminance_Of(headBg);
  return {
    headLuma: tone.luma === "dark" || Luminance_Of(headBg) < 0.24 ? "dark" : "light",
    heroLuma: tone.luma,
    metricLuma: metricBackdrop < 0.42 ? "dark" : "light",
    axisLuma: tone.luma,
    footLuma: Luminance_Of(footBg) < 0.32 ? "dark" : "light"
  };
}

const Sample_Rect_Luma = (rgba, width, height, x0, y0, x1, y1, step = 4) => {
  let sum = 0;
  let count = 0;
  const sx0 = Math.max(0, Math.floor(x0));
  const sy0 = Math.max(0, Math.floor(y0));
  const sx1 = Math.min(width - 1, Math.floor(x1));
  const sy1 = Math.min(height - 1, Math.floor(y1));
  for (let y = sy0; y <= sy1; y += step) {
    const row = y * width;
    for (let x = sx0; x <= sx1; x += step) {
      const idx = (row + x) * 4;
      sum += Linear_Luminance(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
      count += 1;
    }
  }
  return count > 0 ? sum / count : 0.5;
};

export function Compute_Buffer_Zone_Lumas(rgba, width, height, params = {}, layout = Scene_Layout_Map) {
  const base = Scene_Zone_Lumas(params, { layout });
  if (!rgba || rgba.length < width * height * 4) return base;
  const isDarkBase = params.luma === "dark";
  const headMean = Sample_Rect_Luma(rgba, width, height, 20, 14, width - 20, 74, 4);
  const heroMean = Sample_Rect_Luma(rgba, width, height, 140, 225, width - 140, 335, 4);
  const metricMean = Sample_Rect_Luma(rgba, width, height, 24, 412, width - 24, 496, 4);
  const footMean = Sample_Rect_Luma(rgba, width, height, 90, height - 48, width - 90, height - 10, 4);
  return {
    headLuma: isDarkBase || headMean < 0.32 ? "dark" : "light",
    heroLuma: isDarkBase || heroMean < 0.38 ? "dark" : "light",
    metricLuma: isDarkBase || metricMean < 0.34 ? "dark" : "light",
    axisLuma: base.axisLuma,
    footLuma: footMean < 0.34 ? "dark" : "light"
  };
}
