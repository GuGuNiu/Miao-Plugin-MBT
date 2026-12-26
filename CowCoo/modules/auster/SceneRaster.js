import { deflateSync } from "node:zlib";
import { Scene_Layout_Map } from "./SceneLayout.js";
import { Clamp01, Clamp_Range, Compute_Buffer_Zone_Lumas, Hex_To_Rgb, Scene_Tone_Of } from "./SceneLuma.js";

export const Raster_Width = 540;
export const Raster_Height = 1020;

const Layout_Ref_Width = 640;
const White_Rgb = [255, 255, 255];
const Twilight_Indigo_Rgb = [24, 34, 66];
const Midnight_Deep_Rgb = [11, 17, 36];
const Storm_Flash_Rgb = [224, 232, 255];
const Petal_Soft_Rgb = [255, 214, 228];

const Bayer_Matrix_4 = [
  -0.46875, 0.03125, -0.34375, 0.15625,
  0.28125, -0.21875, 0.40625, -0.09375,
  -0.28125, 0.21875, -0.40625, 0.09375,
  0.46875, -0.03125, 0.34375, -0.15625
];

const Crc_Table = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

const Crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = Crc_Table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const Png_Chunk = (type, data) => {
  const len = data.length;
  const out = Buffer.allocUnsafe(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, "ascii");
  if (len > 0) data.copy(out, 8);
  const crc = Crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
};

export function Encode_Png_Rgba(rgba, width = Raster_Width, height = Raster_Height) {
  const stride = width * 4;
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * (stride + 1);
    raw[rowOff] = 1;
    const srcOff = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= 4 ? rgba[srcOff + x - 4] : 0;
      raw[rowOff + 1 + x] = (rgba[srcOff + x] - left) & 0xff;
    }
  }
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const compressed = deflateSync(raw, { level: 6 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, Png_Chunk("IHDR", ihdr), Png_Chunk("IDAT", compressed), Png_Chunk("IEND", Buffer.alloc(0))]);
}

const Lerp = (a, b, t) => a + (b - a) * t;
const Smoothstep = (edge0, edge1, x) => {
  const t = Clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
};
const Smootherstep = (edge0, edge1, x) => {
  const t = Clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const Smooth_Min = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / (k || 1);
  return Math.min(a, b) - h * h * k * 0.25;
};

const Mix_Rgb = (a, b, t) => {
  const k = Clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};

const Float_Buf = (width, height) => new Float32Array(width * height * 3);

const Set_Pixel_F = (buf, idx, r, g, b) => {
  buf[idx] = r;
  buf[idx + 1] = g;
  buf[idx + 2] = b;
};

const Blend_Pixel_F = (buf, idx, r, g, b, alpha) => {
  const a = alpha <= 0 ? 0 : alpha >= 1 ? 1 : alpha;
  if (a <= 0.0005) return;
  const inv = 1 - a;
  buf[idx] = buf[idx] * inv + r * a;
  buf[idx + 1] = buf[idx + 1] * inv + g * a;
  buf[idx + 2] = buf[idx + 2] * inv + b * a;
};

const Add_Pixel_F = (buf, idx, r, g, b, alpha) => {
  const a = alpha <= 0 ? 0 : alpha >= 1 ? 1 : alpha;
  if (a <= 0.0005) return;
  buf[idx] = Math.min(255, buf[idx] + r * a);
  buf[idx + 1] = Math.min(255, buf[idx + 1] + g * a);
  buf[idx + 2] = Math.min(255, buf[idx + 2] + b * a);
};

const Make_Prng = (seed) => {
  let state = ((Number(seed) >>> 0) || 135792468) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const Hash_2D = (ix, iy, seed) => {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const Value_Noise_2D = (x, y, seed) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const n00 = Hash_2D(ix, iy, seed);
  const n10 = Hash_2D(ix + 1, iy, seed);
  const n01 = Hash_2D(ix, iy + 1, seed);
  const n11 = Hash_2D(ix + 1, iy + 1, seed);
  return Lerp(Lerp(n00, n10, ux), Lerp(n01, n11, ux), uy);
};

const Fbm_2D = (x, y, seed, octaves = 3) => {
  let total = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    total += amp * Value_Noise_2D(x * freq, y * freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return norm > 0 ? total / norm : 0;
};

const Hero_Clearance_Weight = (x, y) => {
  const dx = (x - 270) / 148;
  const dy = (y - 224) / 118;
  return 1 - Math.exp(-(dx * dx + dy * dy) * 1.45);
};

const Resolve_Celestial_Anchor = (raw, preferRight, width) => {
  const scaledX = Number.isFinite(raw?.x) ? (raw.x * width) / Layout_Ref_Width : preferRight ? 458 : 74;
  const sideRight = scaledX >= width * 0.45 ? true : preferRight && scaledX >= width * 0.25;
  const cx = sideRight ? Clamp_Range(scaledX, 444, 484) : Clamp_Range(scaledX, 56, 98);
  const cy = Clamp_Range(Number.isFinite(raw?.y) ? raw.y : 132, 108, 174);
  return { x: cx, y: cy };
};

const Build_Palette = (params, tone) => {
  const zenith = Hex_To_Rgb(tone.sky[0]);
  const midSky = Hex_To_Rgb(tone.sky[1]);
  const horizonSky = Hex_To_Rgb(tone.sky[2]);
  const veil = Hex_To_Rgb(tone.veilColor);
  const light = Hex_To_Rgb(tone.lightColor);
  const glow = Hex_To_Rgb(tone.horizonGlowColor);
  const cloudBright = Hex_To_Rgb(tone.cloudColor);
  const cloudShade = Hex_To_Rgb(tone.cloudShade);
  const cloudUnder = Hex_To_Rgb(tone.cloudUnderTint);
  const farHillRaw = Hex_To_Rgb(tone.farColor);
  const midHillRaw = Hex_To_Rgb(tone.midColor);
  const nearHillRaw = Hex_To_Rgb(tone.nearColor);
  const snowCol = Hex_To_Rgb(tone.snowColor);
  const groundTop = Hex_To_Rgb(tone.groundTop);
  const groundMid = Hex_To_Rgb(tone.groundMid);
  const groundLow = Hex_To_Rgb(tone.groundLow);
  const dust = Hex_To_Rgb(tone.dustColor);
  const isDarkLuma = tone.luma === "dark";
  const isNight = tone.stars > 0.14 || params.time === "night" || params.time === "late";
  const isStormDark = tone.lightning > 0.15 || tone.stormCurtain > 0.35;
  const isDarkScene = isDarkLuma || isNight || isStormDark;
  const isDusk = !isDarkScene && (tone.horizonGlow >= 0.22 || params.time === "dusk" || params.time === "dawn");
  const isWetAir = tone.rain > 0.05 || tone.fog > 0.25 || tone.snow > 0.05;
  const fogSky = Clamp01(tone.skyFog * 0.72);

  const topCol = isDarkScene
    ? Mix_Rgb(zenith, Midnight_Deep_Rgb, isNight ? 0.28 : 0.42)
    : Mix_Rgb(zenith, veil, fogSky * 0.55);
  const upperCol = isDarkScene
    ? Mix_Rgb(midSky, Twilight_Indigo_Rgb, isNight ? 0.35 : 0.52)
    : isDusk
      ? Mix_Rgb(Mix_Rgb(zenith, midSky, 0.48), veil, fogSky * 0.45)
      : Mix_Rgb(midSky, veil, fogSky * 0.55);
  const horizonBase = isDarkScene
    ? Mix_Rgb(horizonSky, [40, 56, 94], isNight ? 0.48 : 0.62)
    : isDusk
      ? Mix_Rgb(horizonSky, glow, Clamp01(0.42 + tone.horizonGlow * 0.48))
      : Mix_Rgb(horizonSky, veil, fogSky * 0.58);

  const lowerTopTarget = isDarkScene
    ? Mix_Rgb(Twilight_Indigo_Rgb, horizonBase, 0.35)
    : isDusk
      ? Mix_Rgb(horizonBase, [226, 212, 222], 0.56)
      : Mix_Rgb(horizonBase, groundTop, isWetAir ? 0.18 : 0.28);
  const lowerMidTarget = isDarkScene
    ? Mix_Rgb([18, 26, 52], groundMid, 0.22)
    : isDusk
      ? Mix_Rgb([216, 210, 226], horizonBase, 0.22)
      : Mix_Rgb(Mix_Rgb(horizonBase, groundTop, isWetAir ? 0.24 : 0.38), snowCol, tone.snowCover * 0.45);
  const lowerBotTarget = isDarkScene
    ? Mix_Rgb(Midnight_Deep_Rgb, groundLow, 0.18)
    : isDusk
      ? Mix_Rgb([204, 200, 218], horizonBase, 0.16)
      : Mix_Rgb(Mix_Rgb(horizonBase, groundTop, isWetAir ? 0.3 : 0.46), snowCol, tone.snowCover * 0.5);

  const slateMist = isDarkScene ? [38, 50, 82] : Mix_Rgb(horizonBase, [96, 124, 152], 0.38);
  const farHill = Mix_Rgb(farHillRaw, horizonBase, isDarkScene ? 0.68 : 0.62);
  const midHill = Mix_Rgb(midHillRaw, slateMist, isDarkScene ? 0.72 : isWetAir ? 0.68 : 0.32);
  const nearHill = Mix_Rgb(nearHillRaw, Mix_Rgb(lowerTopTarget, slateMist, 0.45), isDarkScene ? 0.72 : isWetAir ? 0.66 : 0.38);

  const rainCurtainAtten = Clamp01(1 - tone.rain * 2.2);
  const sunGlowStrength = Clamp01((tone.sun?.opacity ?? 0) * (1 - 0.65 * tone.fog) * Clamp01((0.94 - tone.cloud) * 1.8));
  const sunDiscStrength = tone.fog >= 0.52 || tone.cloud >= 0.92 || tone.rain >= 0.24
    ? 0
    : Clamp01((tone.sun?.opacity ?? 0) * rainCurtainAtten * (1 - 1.4 * tone.fog) * Clamp01((1.05 - tone.cloud) * 2.2));
  const moonStrength = Clamp01((tone.moon?.opacity ?? 0) * (1 - 0.68 * tone.fog) * Clamp01((1.04 - tone.cloud) * 1.8));
  const sunAnchor = Resolve_Celestial_Anchor(tone.sun, true, Raster_Width);
  const moonAnchor = Resolve_Celestial_Anchor(tone.moon, true, Raster_Width);
  return {
    topCol,
    upperCol,
    horizonBase,
    lowerTopTarget,
    lowerMidTarget,
    lowerBotTarget,
    veil,
    light,
    glow,
    cloudBright,
    cloudShade,
    cloudUnder,
    farHill,
    midHill,
    nearHill,
    snowCol,
    dust,
    isDarkLuma,
    isNight,
    isDarkScene,
    isDusk,
    sunGlowStrength,
    sunDiscStrength,
    moonStrength,
    sunAnchor,
    moonAnchor
  };
};

const Render_Sky_And_Base = (buf, palette, tone, seed) => {
  const w = Raster_Width;
  const h = Raster_Height;
  const horizonY = Math.round(h * 0.85);
  const cardTopY = horizonY + 22;
  const hasSunScatter = palette.sunGlowStrength > 0.08;
  const scatterX = hasSunScatter ? palette.sunAnchor.x : palette.moonAnchor.x;
  const scatterY = hasSunScatter ? palette.sunAnchor.y : palette.moonAnchor.y;
  const scatterColor = hasSunScatter ? Mix_Rgb(palette.light, White_Rgb, 0.35) : [182, 206, 255];
  const scatterPeak = hasSunScatter ? 0.24 * palette.sunGlowStrength : 0.14 * palette.moonStrength;
  const scatterSpread = hasSunScatter ? 48000 : 28000;
  const duskGlowStrength = Clamp01(tone.horizonGlow * 0.75 + (palette.isDusk ? 0.34 : 0));
  const starBandFactor = Clamp01(tone.stars * (1 - tone.cloud * 0.88) * (1 - tone.fog * 0.8));
  const sheenColor = palette.isDarkScene ? [74, 102, 168] : Mix_Rgb(palette.horizonBase, White_Rgb, 0.42);
  const sheenGain = palette.isDarkScene ? 0.1 : 0.16;

  for (let y = 0; y < h; y += 1) {
    let baseR;
    let baseG;
    let baseB;
    if (y <= horizonY) {
      const u = y / horizonY;
      if (u < 0.44) {
        const k = Smootherstep(0, 0.44, u);
        baseR = Lerp(palette.topCol[0], palette.upperCol[0], k);
        baseG = Lerp(palette.topCol[1], palette.upperCol[1], k);
        baseB = Lerp(palette.topCol[2], palette.upperCol[2], k);
      } else {
        const k = Smootherstep(0.44, 1, u);
        baseR = Lerp(palette.upperCol[0], palette.horizonBase[0], k);
        baseG = Lerp(palette.upperCol[1], palette.horizonBase[1], k);
        baseB = Lerp(palette.upperCol[2], palette.horizonBase[2], k);
      }
      if (duskGlowStrength > 0.02 && y > 260) {
        const glowBelt = Math.exp(-Math.pow((y - (horizonY - 32)) / 78, 2)) * duskGlowStrength * 0.48;
        baseR = Lerp(baseR, palette.glow[0], glowBelt);
        baseG = Lerp(baseG, palette.glow[1], glowBelt);
        baseB = Lerp(baseB, palette.glow[2], glowBelt);
      }
    } else if (y <= cardTopY + 110) {
      const k = Smootherstep(horizonY, cardTopY + 110, y);
      baseR = Lerp(palette.lowerTopTarget[0], palette.lowerMidTarget[0], k);
      baseG = Lerp(palette.lowerTopTarget[1], palette.lowerMidTarget[1], k);
      baseB = Lerp(palette.lowerTopTarget[2], palette.lowerMidTarget[2], k);
    } else {
      const k = Smootherstep(cardTopY + 110, h - 1, y);
      baseR = Lerp(palette.lowerMidTarget[0], palette.lowerBotTarget[0], k);
      baseG = Lerp(palette.lowerMidTarget[1], palette.lowerBotTarget[1], k);
      baseB = Lerp(palette.lowerMidTarget[2], palette.lowerBotTarget[2], k);
    }

    const skyMask = 1 - Smoothstep(horizonY - 106, horizonY + 74, y);
    const cardReflectMask = Smoothstep(horizonY - 6, horizonY + 34, y) * (1 - Smoothstep(horizonY + 49, horizonY + 200, y));
    const nebBandYFade = starBandFactor > 0.08 && y < 425 ? 1 - Smoothstep(260, 425, y) : 0;
    const dustMask = tone.dust > 0.15 ? tone.dust * (0.24 + 0.18 * Smoothstep(200, 560, y)) * 0.52 : 0;

    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 3;
      let r = baseR;
      let g = baseG;
      let b = baseB;

      if (skyMask > 0.005) {
        if (scatterPeak > 0.01) {
          const dx = x - scatterX;
          const dy = y - scatterY;
          const wScatter = Math.exp(-(dx * dx + dy * dy) / scatterSpread) * scatterPeak * skyMask;
          r = Lerp(r, scatterColor[0], wScatter);
          g = Lerp(g, scatterColor[1], wScatter);
          b = Lerp(b, scatterColor[2], wScatter);
        }

        if (nebBandYFade > 0.02) {
          const bandCoord = ((x * 0.72 + y * 0.69) - 415) / 86;
          const bandProfile = Math.exp(-bandCoord * bandCoord) * nebBandYFade;
          if (bandProfile > 0.02) {
            const nebNoise = Fbm_2D(x * 0.014, y * 0.014, seed + 31, 3);
            const nebAlpha = bandProfile * Clamp01((nebNoise - 0.36) * 1.6) * starBandFactor * 0.14;
            r = Math.min(255, r + 96 * nebAlpha);
            g = Math.min(255, g + 128 * nebAlpha);
            b = Math.min(255, b + 195 * nebAlpha);
          }
        }
      }

      if (cardReflectMask > 0.005) {
        const horizSpread = Math.exp(-Math.pow((x - 270) / 185, 2));
        const sheenWeight = horizSpread * cardReflectMask * sheenGain;
        r = Lerp(r, sheenColor[0], sheenWeight);
        g = Lerp(g, sheenColor[1], sheenWeight);
        b = Lerp(b, sheenColor[2], sheenWeight);
      }

      if (dustMask > 0.01) {
        r = Lerp(r, palette.dust[0], dustMask);
        g = Lerp(g, palette.dust[1], dustMask);
        b = Lerp(b, palette.dust[2], dustMask);
      }

      Set_Pixel_F(buf, idx, r, g, b);
    }
  }
};

const Render_Stars = (buf, palette, tone, seed) => {
  const starOpacity = Clamp01(tone.stars * (1 - tone.cloud * 0.85) * (1 - tone.fog * 0.82));
  if (starOpacity <= 0.04) return;
  const rng = Make_Prng(seed + 109);
  const count = Math.round(75 + starOpacity * 135);
  const moonX = palette.moonAnchor.x;
  const moonY = palette.moonAnchor.y;

  for (let i = 0; i < count; i += 1) {
    const x = 14 + rng() * (Raster_Width - 28);
    const y = 12 + Math.pow(rng(), 0.78) * 405;
    if (palette.moonStrength > 0.15 && Math.hypot(x - moonX, y - moonY) < 32) continue;

    const fadeHorizon = 1 - Smoothstep(300, 425, y);
    const heroGuard = 0.28 + 0.72 * Hero_Clearance_Weight(x, y);
    const tier = rng();
    const isBright = tier > 0.965;
    const isMedium = tier > 0.8 && !isBright;
    const radius = isBright ? 1.35 : isMedium ? 0.92 : 0.62;
    const brightness = (isBright ? 0.95 : isMedium ? 0.72 : 0.44) * starOpacity * fadeHorizon * heroGuard;
    if (brightness <= 0.03) continue;

    const tintPick = rng();
    const tr = tintPick < 0.22 ? 255 : tintPick < 0.6 ? 246 : 206;
    const tg = tintPick < 0.22 ? 236 : tintPick < 0.6 ? 249 : 226;
    const tb = tintPick < 0.22 ? 200 : 255;
    const span = Math.ceil(radius * 4.5);
    const x0 = Math.max(0, Math.floor(x - span));
    const x1 = Math.min(Raster_Width - 1, Math.ceil(x + span));
    const y0 = Math.max(0, Math.floor(y - span));
    const y1 = Math.min(Raster_Height - 1, Math.ceil(y + span));
    const coreDenom = 2 * radius * radius * 0.48;
    const haloDenom = 2 * radius * radius * 4.2;

    for (let py = y0; py <= y1; py += 1) {
      const dy = py - y;
      for (let px = x0; px <= x1; px += 1) {
        const dx = px - x;
        const d2 = dx * dx + dy * dy;
        let power = (Math.exp(-d2 / coreDenom) + Math.exp(-d2 / haloDenom) * 0.24) * brightness;
        if (isBright) {
          power += (Math.exp(-(dy * dy) / 0.42) * Math.exp(-Math.abs(dx) / 5.2) + Math.exp(-(dx * dx) / 0.42) * Math.exp(-Math.abs(dy) / 5.2)) * brightness * 0.34;
        }
        if (power > 0.008) Add_Pixel_F(buf, (py * Raster_Width + px) * 3, tr, tg, tb, power);
      }
    }
  }
};

const Render_Sun = (buf, palette, tone) => {
  const glowStr = palette.sunGlowStrength;
  const discStr = palette.sunDiscStrength;
  if (glowStr <= 0.04 && discStr <= 0.04) return;
  const cx = palette.sunAnchor.x;
  const cy = palette.sunAnchor.y;
  const rayStrength = Clamp01((tone.sunRay || (tone.cloud < 0.55 ? 0.32 : 0.12)) * discStr);

  if (rayStrength > 0.04) {
    const beamAngles = [-2.52, -2.26, -2.02, -1.78, -1.52];
    const beamWidths = [0.048, 0.068, 0.056, 0.072, 0.046];
    const rayY0 = 0;
    const rayY1 = 448;
    for (let y = rayY0; y < rayY1; y += 1) {
      const topFade = Smoothstep(0, 68, y);
      const heroClear = 0.36 + 0.64 * Hero_Clearance_Weight(270, y);
      for (let x = 0; x < Raster_Width; x += 1) {
        const edgeFade = Smoothstep(0, 48, x) * (1 - Smoothstep(Raster_Width - 48, Raster_Width, x));
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < 18 || dist > 390) continue;
        const angle = Math.atan2(dy, dx);
        let rayGain = 0;
        for (let b = 0; b < beamAngles.length; b += 1) {
          const da = angle - beamAngles[b];
          rayGain += Math.exp(-(da * da) / (2 * beamWidths[b] * beamWidths[b]));
        }
        if (rayGain > 0.02) {
          const distFade = Smoothstep(18, 66, dist) * (1 - Smoothstep(170, 385, dist));
          const beamAlpha = rayGain * distFade * topFade * edgeFade * rayStrength * heroClear * 0.075;
          Add_Pixel_F(buf, (y * Raster_Width + x) * 3, palette.light[0], palette.light[1], palette.light[2], beamAlpha);
        }
      }
    }
  }

  const discR = 19.5;
  const maxR = 145;
  const x0 = Math.max(0, Math.floor(cx - maxR));
  const x1 = Math.min(Raster_Width - 1, Math.ceil(cx + maxR));
  const y0 = Math.max(0, Math.floor(cy - maxR));
  const y1 = Math.min(480, Math.ceil(cy + maxR));
  const rimColor = tone.isDusk || palette.isDusk ? [255, 198, 118] : [255, 226, 150];
  const midColor = tone.isDusk || palette.isDusk ? [255, 224, 158] : [255, 244, 200];
  const coreColor = [255, 253, 244];

  for (let y = y0; y <= y1; y += 1) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - cx;
      const d = Math.hypot(dx, dy);
      const d2 = d * d;
      const idx = (y * Raster_Width + x) * 3;
      const bloom =
        Math.exp(-d2 / 5200) * 0.2 * glowStr +
        Math.exp(-d2 / 950) * 0.38 * Math.max(discStr, glowStr * 0.6) +
        Math.exp(-d2 / 240) * 0.3 * discStr;
      if (bloom > 0.004) Add_Pixel_F(buf, idx, rimColor[0], rimColor[1], rimColor[2], bloom);
      const discCov = 1 - Smoothstep(discR - 1.1, discR + 1.2, d);
      if (discCov > 0.004) {
        const ratio = Clamp01(d / discR);
        const haloMix = Lerp(0, 1, Smoothstep(0.15, 0.85, ratio));
        const rimMix = Smoothstep(0.7, 1, ratio);
        const r = Lerp(Lerp(coreColor[0], midColor[0], haloMix), rimColor[0], rimMix);
        const g = Lerp(Lerp(coreColor[1], midColor[1], haloMix), rimColor[1], rimMix);
        const b = Lerp(Lerp(coreColor[2], midColor[2], haloMix), rimColor[2], rimMix);
        Blend_Pixel_F(buf, idx, r, g, b, discCov * Clamp01(0.5 + 0.5 * discStr));
      }
    }
  }
};

const Moon_Shape_Of = (tone, seed, option) => {
  if (option === "full" || option === "crescent") return option;
  return (seed & 1) === 0 ? "crescent" : "full";
};

const Render_Moon = (buf, palette, tone, seed, shapeOption) => {
  const m = palette.moonStrength;
  if (m <= 0.04) return;
  const shape = Moon_Shape_Of(tone, seed, shapeOption);
  const cx = palette.moonAnchor.x;
  const cy = palette.moonAnchor.y;
  const discR = 19.5;
  const waxing = (seed & 2) === 0;
  const shadowOffsetX = (waxing ? 1 : -1) * discR * (0.58 + ((seed >>> 3) % 3) * 0.05);
  const shadowOffsetY = -discR * 0.1;
  const hasIceHalo = tone.snow > 0.08 || tone.frostGlaze > 0.15 || tone.cloud > 0.12;
  const maxR = 94;
  const x0 = Math.max(0, Math.floor(cx - maxR));
  const x1 = Math.min(Raster_Width - 1, Math.ceil(cx + maxR));
  const y0 = Math.max(0, Math.floor(cy - maxR));
  const y1 = Math.min(460, Math.ceil(cy + maxR));

  for (let y = y0; y <= y1; y += 1) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - cx;
      const d = Math.hypot(dx, dy);
      const idx = (y * Raster_Width + x) * 3;
      const d2 = d * d;
      let glow = (Math.exp(-d2 / 2600) * 0.16 + Math.exp(-d2 / 560) * 0.24 + Math.exp(-d2 / 190) * 0.18) * m;
      if (hasIceHalo) {
        const ringDelta = d - 56;
        glow += Math.exp(-(ringDelta * ringDelta) / 140) * 0.032 * m;
      }
      if (glow > 0.004) Add_Pixel_F(buf, idx, 186, 212, 255, glow);

      const discCov = 1 - Smoothstep(discR - 0.9, discR + 0.95, d);
      if (discCov <= 0.004) continue;

      let litCov = 1;
      if (shape === "crescent") {
        const sd = Math.hypot(dx - shadowOffsetX, dy - shadowOffsetY);
        litCov = Smoothstep(discR * 0.95, discR * 1.05, sd);
      }

      const shade = Fbm_2D((dx / discR + 2.4) * 1.7, (dy / discR + 1.7) * 1.7, 917, 3);
      const maria = Smoothstep(0.42, 0.72, shade);
      const limb = 1 - 0.16 * Math.pow(Clamp01(d / discR), 2.2);
      const litR = Lerp(250, 220, maria * 0.42) * limb;
      const litG = Lerp(252, 228, maria * 0.42) * limb;
      const litB = Lerp(255, 238, maria * 0.42) * limb;
      const darkAlpha = shape === "crescent" ? 0.5 : 0;
      const earthR = Lerp(38, litR, litCov);
      const earthG = Lerp(54, litG, litCov);
      const earthB = Lerp(88, litB, litCov);
      const totalAlpha = shape === "crescent" ? Math.max(litCov, darkAlpha) : 1;
      Blend_Pixel_F(buf, idx, earthR, earthG, earthB, discCov * totalAlpha * m);
    }
  }
};

const Build_Cloud_Cluster = (rng, cx, cy, scaleX, scaleY, puffCount, tilt = 0) => {
  const puffs = [];
  let minX = cx;
  let maxX = cx;
  let minY = cy;
  let maxY = cy;
  const pushPuff = (px, py, rx, ry) => {
    puffs.push({ x: px, y: py, invRx: 1 / (rx || 1), invRy: 1 / (ry || 1) });
    minX = Math.min(minX, px - rx * 1.95);
    maxX = Math.max(maxX, px + rx * 1.95);
    minY = Math.min(minY, py - ry * 2.05);
    maxY = Math.max(maxY, py + ry * 1.95);
  };
  for (let i = 0; i < puffCount; i += 1) {
    const t = puffCount > 1 ? i / (puffCount - 1) - 0.5 : 0;
    const jitterX = (rng() - 0.5) * scaleX * 0.24;
    const px = cx + t * scaleX * (1.16 + rng() * 0.38) + jitterX;
    const arch = (1 - 3.2 * t * t) * scaleY * (0.42 + rng() * 0.62);
    const py = cy - Math.max(-0.18 * scaleY, arch) + t * tilt + (rng() - 0.5) * scaleY * 0.18;
    const rx = scaleX * (0.17 + (1 - Math.abs(t) * 1.15) * 0.25 + rng() * 0.15);
    const ry = rx * (0.44 + rng() * 0.25);
    pushPuff(px, py, rx, ry);
  }
  const billowCount = Math.max(3, Math.round(puffCount * 0.48));
  for (let b = 0; b < billowCount; b += 1) {
    const u = billowCount > 1 ? b / (billowCount - 1) - 0.5 : 0;
    const bx = cx + u * scaleX * (0.78 + rng() * 0.44) + (rng() - 0.5) * scaleX * 0.2;
    const by = cy - scaleY * (0.28 + rng() * 0.48) + u * tilt * 0.55;
    const brx = scaleX * (0.14 + rng() * 0.18);
    const bry = brx * (0.58 + rng() * 0.32);
    pushPuff(bx, by - bry * 0.38, brx, bry);
  }
  const tailCount = Math.max(2, Math.round(puffCount * 0.24));
  for (let k = 0; k < tailCount; k += 1) {
    const side = k % 2 === 0 ? -1 : 1;
    const tx = cx + side * scaleX * (0.64 + rng() * 0.28);
    const ty = cy + scaleY * (0.04 + (rng() - 0.5) * 0.2) + side * tilt * 0.45;
    const trx = scaleX * (0.18 + rng() * 0.15);
    const tryRad = trx * (0.26 + rng() * 0.12);
    pushPuff(tx, ty, trx, tryRad);
  }
  const spanY = Math.max(scaleY * 1.15, (maxY - minY) * 0.42);
  return {
    puffs,
    x0: Math.max(0, Math.floor(minX)),
    x1: Math.min(Raster_Width - 1, Math.ceil(maxX)),
    y0: Math.max(0, Math.floor(minY)),
    y1: Math.min(520, Math.ceil(maxY)),
    centerX: cx,
    centerY: cy,
    spanY,
    baseY: cy + scaleY * 0.36
  };
};

const Sample_Puff_Sdf = (puffs, x, y, smoothK = 0.52) => {
  let dMin = 10;
  for (let i = 0; i < puffs.length; i += 1) {
    const pf = puffs[i];
    const nx = (x - pf.x) * pf.invRx;
    const ny = (y - pf.y) * pf.invRy;
    const dist = Math.hypot(nx, ny) - 1;
    dMin = Smooth_Min(dMin, dist, smoothK);
  }
  return dMin;
};

const Render_Cloud_Bank = (buf, palette, tone, seed) => {
  const c = Clamp01(tone.cloud);
  if (c <= 0.04) return;
  const rng = Make_Prng(seed + 401);
  const w = Raster_Width;
  const hasSunLight = palette.sunDiscStrength > 0.08 || palette.sunGlowStrength > 0.12;
  const hasMoonLight = !hasSunLight && palette.moonStrength > 0.12;
  const lightAnchor = hasSunLight ? palette.sunAnchor : palette.moonAnchor;
  const lightActive = hasSunLight || hasMoonLight;
  const silverTint = hasSunLight
    ? palette.isDusk
      ? [255, 222, 174]
      : [255, 250, 234]
    : [212, 228, 255];

  if (c > 0.05 && c < 0.92) {
    const wispColor = palette.isDarkScene
      ? [82, 102, 146]
      : palette.isDusk
        ? Mix_Rgb(palette.cloudBright, palette.glow, 0.42)
        : Mix_Rgb(palette.cloudBright, White_Rgb, 0.38);
    const wispStrength = Clamp01(Math.sin(Clamp01(c / 0.88) * Math.PI) * (palette.isDarkScene ? 0.24 : 0.34) + 0.05);
    for (let y = 54; y < 318; y += 1) {
      const topFade = Smoothstep(54, 104, y);
      const botFade = 1 - Smoothstep(262, 318, y);
      for (let x = 0; x < w; x += 1) {
        const slope1 = Math.exp(-Math.pow((y + (x - 270) * 0.12 - 126) / 16, 2));
        const slope2 = Math.exp(-Math.pow((y - (x - 220) * 0.09 - 238) / 22, 2));
        const warp = Fbm_2D(x * 0.006, y * 0.02, seed + 41, 2);
        const streak = Fbm_2D(x * 0.011 + warp * 1.4, y * 0.048, seed + 55, 3);
        const mask = Smoothstep(0.38, 0.78, streak);
        const edgeFade = Smoothstep(0, 86, x) * (1 - Smoothstep(w - 86, w, x));
        const clearCenter = 0.28 + 0.72 * Hero_Clearance_Weight(x, y);
        const alpha = Math.max(slope1, slope2 * 0.8) * mask * edgeFade * topFade * botFade * clearCenter * wispStrength;
        if (alpha > 0.008) Blend_Pixel_F(buf, (y * w + x) * 3, wispColor[0], wispColor[1], wispColor[2], alpha);
      }
    }
  }

  const jitteredSpec = (baseX, baseY, baseScaleX, baseScaleY, puffs, tilt, opacity, protectHero, isOccluder = false) => ({
    cluster: Build_Cloud_Cluster(
      rng,
      baseX + (rng() - 0.5) * (isOccluder ? 8 : 42),
      baseY + (rng() - 0.5) * (isOccluder ? 4 : 26),
      baseScaleX * (isOccluder ? 1 : 0.88 + rng() * 0.3),
      baseScaleY * (isOccluder ? 1 : 0.9 + rng() * 0.22),
      puffs,
      tilt + (rng() - 0.5) * (isOccluder ? 4 : 8)
    ),
    opacity: Clamp01(opacity),
    protectHero,
    isOccluder
  });

  const clusters = [];
  const anchorList = [];
  if (c >= 0.18) {
    clusters.push(jitteredSpec(76, 128, 122, 42, 10, -7, 0.42 + c * 0.36, 0.48));
    clusters.push(jitteredSpec(468, 342, 136, 46, 10, 6, 0.4 + c * 0.38, 0.56));
  }
  const occludeSide = (seed & 4) === 0 ? -1 : 1;
  const hasOccluder = (palette.sunDiscStrength > 0.1 && tone.cloud >= 0.14 && tone.cloud <= 0.9) || (palette.moonStrength > 0.16 && tone.cloud >= 0.16 && tone.cloud <= 0.9);
  if (c >= 0.38) {
    clusters.push(jitteredSpec(64, 326, 144, 52, 11, 5, 0.44 + c * 0.38, 0.54));
    if (!hasOccluder) clusters.push(jitteredSpec(444, 174, 114, 38, 9, 6, 0.36 + c * 0.36, 0.5));
  }
  if (c >= 0.65) {
    clusters.push(jitteredSpec(260, 86, 224, 54, 13, 2, 0.42 + (c - 0.55) * 0.62, 0.3));
    clusters.push(jitteredSpec(272, 396, 250, 48, 14, 0, 0.44 + (c - 0.55) * 0.58, 0.64));
  }
  if (palette.sunDiscStrength > 0.1 && tone.cloud >= 0.14 && tone.cloud <= 0.9) {
    const occludeMix = Smoothstep(0.14, 0.78, tone.cloud);
    const ox = palette.sunAnchor.x + occludeSide * Lerp(32, 16, occludeMix);
    const oy = palette.sunAnchor.y + Lerp(21, 13, occludeMix);
    clusters.push({
      cluster: Build_Cloud_Cluster(Make_Prng(seed + 991), ox, oy, Lerp(80, 116, occludeMix), Lerp(24, 33, occludeMix), 12, -occludeSide * 4),
      opacity: Lerp(0.68, 0.86, occludeMix),
      protectHero: 0,
      isOccluder: true
    });
  } else if (palette.moonStrength > 0.16 && tone.cloud >= 0.16 && tone.cloud <= 0.9) {
    const occludeMix = Smoothstep(0.16, 0.8, tone.cloud);
    const ox = palette.moonAnchor.x + occludeSide * Lerp(30, 15, occludeMix);
    const oy = palette.moonAnchor.y + Lerp(20, 12, occludeMix);
    clusters.push({
      cluster: Build_Cloud_Cluster(Make_Prng(seed + 1027), ox, oy, Lerp(74, 108, occludeMix), Lerp(22, 31, occludeMix), 11, -occludeSide * 3),
      opacity: Lerp(0.7, 0.88, occludeMix),
      protectHero: 0,
      isOccluder: true
    });
  }

  const topLitCol = palette.isDarkScene
    ? Mix_Rgb([96, 116, 158], palette.cloudBright, 0.24)
    : palette.isDusk
      ? Mix_Rgb(palette.cloudBright, palette.glow, 0.48)
      : Mix_Rgb(palette.cloudBright, White_Rgb, 0.56);
  const bodyCol = palette.isDarkScene
    ? [40, 52, 82]
    : Mix_Rgb(palette.cloudBright, palette.cloudShade, 0.34 + c * 0.2);
  const bottomCol = palette.isDarkScene
    ? [18, 26, 48]
    : tone.stormCurtain > 0.2
      ? Mix_Rgb(palette.cloudUnder, [46, 62, 94], 0.44)
      : Mix_Rgb(palette.cloudShade, palette.cloudUnder, 0.58);
  const bounceCol = palette.isDarkScene
    ? [34, 48, 82]
    : Mix_Rgb(palette.horizonBase, palette.cloudShade, 0.32);

  for (const item of clusters) {
    const cl = item.cluster;
    const isOccluder = Boolean(item.isOccluder);
    const shadeBase = cl.centerY - cl.spanY * 1.1;
    const shadeSpan = cl.spanY * 1.9 || 1;
    const dirToLightX = lightActive ? lightAnchor.x - cl.centerX : -0.3;
    const dirToLightY = lightActive ? lightAnchor.y - cl.centerY : -1;
    const dirLen = Math.hypot(dirToLightX, dirToLightY) || 1;
    const stepX = (dirToLightX / dirLen) * (isOccluder ? 9 : 13);
    const stepY = (dirToLightY / dirLen) * (isOccluder ? 9 : 13);
    const baseEdgeSmooth = isOccluder ? 0.58 : 0.48;
    const softSpan = isOccluder ? 0.48 : 0.52;
    const silverRadius = isOccluder ? 56 : 118;
    const silverGain = hasSunLight ? (isOccluder ? 0.28 : 0.16) * Math.max(palette.sunDiscStrength, palette.sunGlowStrength * 0.65) : hasMoonLight ? (isOccluder ? 0.22 : 0.12) * palette.moonStrength : 0;

    for (let y = cl.y0; y <= cl.y1; y += 1) {
      const headerSafe = Smoothstep(26, 86, y);
      const baseCut = 1 - Smoothstep(cl.baseY + cl.spanY * 0.08, cl.baseY + cl.spanY * 0.64, y);
      const heightT = Clamp01((y - shadeBase) / shadeSpan);
      const verticalBase = Lerp(1, 0.42 + 0.58 * baseCut, Smoothstep(0.55, 0.98, heightT));
      const baseWeight = item.opacity * headerSafe * verticalBase;
      if (baseWeight <= 0.008) continue;

      for (let x = cl.x0; x <= cl.x1; x += 1) {
        const dMin = Sample_Puff_Sdf(cl.puffs, x, y, 0.54);
        if (dMin > 0.85) continue;
        const macroWarp = Fbm_2D(x * 0.017, y * 0.022, seed + 613, 3);
        const detailWarp = Value_Noise_2D(x * 0.058, y * 0.068, seed + 557);
        const wispNoise = Value_Noise_2D(x * 0.11, y * 0.13, seed + 709);
        const perturbed = dMin + (macroWarp - 0.5) * 0.58 + (detailWarp - 0.5) * 0.2 + (wispNoise - 0.5) * 0.08;
        const density = 1 - Smoothstep(-0.34, baseEdgeSmooth, perturbed);
        if (density <= 0.008) continue;

        const dLight1 = Sample_Puff_Sdf(cl.puffs, x + stepX, y + stepY, 0.54);
        const dLight2 = Sample_Puff_Sdf(cl.puffs, x + stepX * 2.1, y + stepY * 2.1, 0.54);
        const occ1 = Clamp01((0.36 - dLight1) / softSpan);
        const occ2 = Clamp01((0.36 - dLight2) / softSpan);
        const lightDepth = occ1 * 0.62 + occ2 * 0.38;
        const directLit = Math.exp(-lightDepth * 1.95);
        const billowTop = 1 - Smoothstep(0.08, 0.88, heightT);
        const sunFace = Clamp01(directLit * 0.66 + billowTop * 0.34 + (detailWarp - 0.5) * 0.12);

        const underShadow = Smoothstep(0.45, 0.96, heightT) * (0.45 + 0.55 * density);
        let cr = Lerp(bodyCol[0], topLitCol[0], sunFace);
        let cg = Lerp(bodyCol[1], topLitCol[1], sunFace);
        let cb = Lerp(bodyCol[2], topLitCol[2], sunFace);

        cr = Lerp(cr, bottomCol[0], underShadow * 0.72);
        cg = Lerp(cg, bottomCol[1], underShadow * 0.72);
        cb = Lerp(cb, bottomCol[2], underShadow * 0.72);

        const rimBounce = Smoothstep(0.68, 1, heightT) * (1 - density) * 0.26;
        cr = Lerp(cr, bounceCol[0], rimBounce);
        cg = Lerp(cg, bounceCol[1], rimBounce);
        cb = Lerp(cb, bounceCol[2], rimBounce);

        let silverBoost = 0;
        if (silverGain > 0.01) {
          const distLight = Math.hypot(x - lightAnchor.x, y - lightAnchor.y);
          const prox = Math.exp(-(distLight * distLight) / (silverRadius * silverRadius));
          if (prox > 0.015) {
            const scatterProfile = Smoothstep(0.04, 0.46, density) * (1 - Smoothstep(0.32, 0.96, density));
            const bleed = Math.exp(-density * 2.1) * (isOccluder ? 0.68 : 0.28);
            const litSideBias = isOccluder ? Clamp01(0.35 + directLit * 0.65) : 1;
            silverBoost = prox * (scatterProfile * 0.55 + bleed * 0.52) * litSideBias * silverGain;
          }
        }

        const idx = (y * w + x) * 3;
        const heroKeep = isOccluder ? 1 : Lerp(1, 0.28 + 0.72 * Hero_Clearance_Weight(x, y), item.protectHero);
        const alpha = Math.pow(density, isOccluder ? 1.15 : 1.05) * baseWeight * heroKeep;
        Blend_Pixel_F(buf, idx, cr, cg, cb, alpha);
        if (silverBoost > 0.008) {
          Add_Pixel_F(buf, idx, silverTint[0], silverTint[1], silverTint[2], silverBoost * heroKeep * headerSafe);
        }
      }
    }
    if (!isOccluder) {
      anchorList.push({
        x: (cl.x0 + cl.x1) * 0.5,
        baseY: Math.min(452, cl.centerY + cl.spanY * 0.58),
        rx: Math.max(36, (cl.x1 - cl.x0) * 0.38),
        opacity: item.opacity
      });
    }
  }
  return anchorList;
};

const Build_Channel = (x0, y0, x1, y1, roughness, depth, rng) => {
  let points = [{ x: x0, y: y0 }, { x: x1, y: y1 }];
  for (let d = 0; d < depth; d += 1) {
    const next = [points[0]];
    const disp = roughness * Math.pow(0.58, d);
    const totalSegs = Math.max(1, points.length - 1);
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const tMid = (i - 0.5) / totalSegs;
      const endTaper = 0.45 + 0.55 * Math.sin(tMid * Math.PI);
      const scale = Math.min(1.35, len / 24 + 0.28) * endTaper;
      const kink = rng() < 0.18 ? 1.55 : 1;
      const offset = (rng() - 0.5) * disp * scale * kink;
      next.push({ x: (a.x + b.x) * 0.5 + (-dy / len) * offset, y: (a.y + b.y) * 0.5 + (dx / len) * offset }, b);
    }
    points = next;
  }
  return points;
};

const Draw_Seg = (buf, x0, y0, x1, y1, halfWidth, alpha, coreCol) => {
  const w = Raster_Width;
  const pad = Math.ceil(Math.max(16, halfWidth * 8 + 12));
  const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
  const bx1 = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + pad));
  const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
  const by1 = Math.min(Raster_Height - 1, Math.ceil(Math.max(y0, y1) + pad));
  const abx = x1 - x0;
  const aby = y1 - y0;
  const len2 = abx * abx + aby * aby || 1;
  for (let py = by0; py <= by1; py += 1) {
    for (let px = bx0; px <= bx1; px += 1) {
      const apx = px - x0;
      const apy = py - y0;
      const proj = Clamp01((apx * abx + apy * aby) / len2);
      const dist = Math.hypot(apx - abx * proj, apy - aby * proj);
      const d2 = dist * dist;
      const idx = (py * w + px) * 3;
      const wideAura = Math.exp(-d2 / 58) * 0.12 * alpha;
      const sheath = Math.exp(-d2 / 5.4) * 0.44 * alpha;
      const core = 1 - Smoothstep(halfWidth * 0.25, halfWidth + 0.65, dist);
      if (wideAura > 0.004) Add_Pixel_F(buf, idx, 128, 158, 246, wideAura);
      if (sheath > 0.004) Add_Pixel_F(buf, idx, 204, 228, 255, sheath);
      if (core > 0.01) Blend_Pixel_F(buf, idx, coreCol[0], coreCol[1], coreCol[2], core * alpha);
    }
  }
};

const Render_Lightning = (buf, palette, tone, seed, cloudAnchors = []) => {
  const l = Clamp01(tone.lightning);
  if (l <= 0.12) return;
  const mixedSeed = ((seed ^ 0x9e3779b9) + Math.imul(seed, 31) + 719) >>> 0;
  const rng = Make_Prng(mixedSeed);
  const w = Raster_Width;
  const boltCount = l > 0.52 && rng() < 0.62 ? 2 : 1;
  const strength = Clamp01(0.68 + l * 0.32);
  const flashCol = [255, 255, 255];
  const segs = [];
  const glows = [];
  const firstSideLeft = rng() < 0.5;

  const pushSide = (sideLeft) => {
    const flankAnchors = cloudAnchors.filter((anchor) => (sideLeft ? anchor.x < 195 : anchor.x > w - 195));
    const chosen = flankAnchors.length ? flankAnchors[Math.floor(rng() * flankAnchors.length)] : null;
    const rawOriginX = chosen
      ? chosen.x + (rng() - 0.5) * Math.min(64, chosen.rx * 0.72)
      : sideLeft ? 48 + rng() * 94 : w - 142 + rng() * 94;
    const originX = sideLeft ? Clamp_Range(rawOriginX, 38, 136) : Clamp_Range(rawOriginX, w - 136, w - 38);
    const originY = chosen ? Clamp_Range(chosen.baseY - 18 - rng() * 14, 72, 148) : 80 + rng() * 54;
    const drift = (rng() - 0.5) * 86 + (sideLeft ? -22 : 22);
    const targetX = sideLeft
      ? Clamp_Range(originX + drift, 22, 132)
      : Clamp_Range(originX + drift, w - 132, w - 22);
    return { originX, originY, targetX };
  };

  const clampHeroFlank = (px, py, sideLeft) => {
    const heroBand = Smoothstep(115, 165, py) * (1 - Smoothstep(330, 395, py));
    if (heroBand <= 0.05) return px;
    if (sideLeft) return Math.min(px, Lerp(178, 134, heroBand));
    return Math.max(px, Lerp(w - 178, w - 134, heroBand));
  };

  if (rng() < 0.82) {
    const sheetLeft = rng() < 0.5;
    glows.push({
      x: sheetLeft ? 80 + rng() * 130 : w - 210 + rng() * 130,
      y: 78 + rng() * 68,
      r: 135 + rng() * 55,
      a: (0.18 + rng() * 0.1) * strength,
      tint: [176, 202, 255]
    });
  }

  for (let b = 0; b < boltCount; b += 1) {
    const isMain = b === 0;
    const sideLeft = isMain ? firstSideLeft : !firstSideLeft;
    const scaleStrength = strength * (isMain ? 1 : 0.46 + rng() * 0.14);
    const { originX, originY, targetX } = pushSide(sideLeft);
    const isCloudStrike = !isMain && rng() < 0.45;
    const endY = isMain ? 416 + rng() * 56 : isCloudStrike ? 286 + rng() * 64 : 368 + rng() * 72;
    const rawPts = Build_Channel(originX, originY, targetX, endY, isMain ? 28 + rng() * 10 : 18 + rng() * 8, 5, rng);
    const pts = rawPts.map((pt) => ({ x: clampHeroFlank(pt.x, pt.y, sideLeft), y: pt.y }));

    glows.push({ x: originX, y: originY - 8, r: isMain ? 132 + rng() * 30 : 88 + rng() * 24, a: 0.3 * scaleStrength, tint: [192, 216, 255] });
    glows.push({ x: originX, y: originY + 4, r: isMain ? 68 : 44, a: 0.22 * scaleStrength, tint: [222, 236, 255] });
    if (isMain && endY > 425) {
      const impact = pts[pts.length - 1];
      glows.push({ x: impact.x, y: impact.y - 4, r: 58, a: 0.2 * scaleStrength, tint: [200, 222, 255] });
    }

    for (let i = 1; i < pts.length; i += 1) {
      const t = i / (pts.length - 1);
      const entryFade = Smoothstep(0, 0.14, t);
      const tailTaper = 1 - t * 0.42;
      const halfW = (1.38 - t * 0.62) * (isMain ? 1 : 0.68) * scaleStrength;
      const segAlpha = (0.55 + 0.45 * entryFade) * tailTaper * scaleStrength;
      segs.push({ x0: pts[i - 1].x, y0: pts[i - 1].y, x1: pts[i].x, y1: pts[i].y, hw: Math.max(0.32, halfW), alpha: segAlpha });
    }

    const branchCount = isMain ? 3 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 2);
    for (let br = 0; br < branchCount; br += 1) {
      const idx = Math.min(pts.length - 5, Math.max(4, Math.floor((0.18 + (br + rng() * 0.65) / branchCount * 0.56) * (pts.length - 1))));
      const start = pts[idx];
      const outwardBias = sideLeft ? -1 : 1;
      const dir = rng() < 0.7 ? outwardBias : -outwardBias;
      let angle = dir * (0.45 + rng() * 0.65);
      let bx = start.x;
      let by = start.y;
      let step = (isMain ? 16 : 11) + rng() * 8;
      const branchLen = (isMain ? 5 : 4) + Math.floor(rng() * 6);
      const branchAlpha = scaleStrength * (0.7 - idx / pts.length * 0.28);
      for (let k = 0; k < branchLen; k += 1) {
        angle = angle * 0.88 + (rng() - 0.5) * 0.82;
        const nx = clampHeroFlank(bx + Math.sin(angle) * step, by + Math.cos(angle) * step, sideLeft);
        const ny = Math.min(endY + 24, by + Math.cos(angle) * step);
        const kt = k / branchLen;
        segs.push({ x0: bx, y0: by, x1: nx, y1: ny, hw: Math.max(0.24, (0.68 - kt * 0.44) * scaleStrength), alpha: Math.max(0.07, branchAlpha * (1 - kt * 0.74)) });
        if (k >= 1 && k <= branchLen - 2 && rng() < 0.28) {
          let ta = angle + (rng() < 0.5 ? -1 : 1) * (0.52 + rng() * 0.42);
          let tx = nx;
          let ty = ny;
          for (let q = 0; q < 3; q += 1) {
            ta += (rng() - 0.5) * 0.56;
            const ux = clampHeroFlank(tx + Math.sin(ta) * step * 0.54, ty + Math.cos(ta) * step * 0.54, sideLeft);
            const uy = Math.min(endY + 26, ty + Math.cos(ta) * step * 0.54);
            segs.push({ x0: tx, y0: ty, x1: ux, y1: uy, hw: 0.24 * scaleStrength, alpha: branchAlpha * (0.34 - q * 0.08) });
            tx = ux;
            ty = uy;
          }
        }
        bx = nx;
        by = ny;
        step *= 0.86;
      }
    }
  }

  for (const g of glows) {
    const r = Math.ceil(g.r);
    const x0 = Math.max(0, Math.floor(g.x - r));
    const x1 = Math.min(w - 1, Math.ceil(g.x + r));
    const y0 = Math.max(0, Math.floor(g.y - r * 0.85));
    const y1 = Math.min(Raster_Height - 1, Math.ceil(g.y + r));
    const tint = g.tint || [204, 224, 255];
    for (let py = y0; py <= y1; py += 1) {
      const dy = py - g.y;
      for (let px = x0; px <= x1; px += 1) {
        const dx = px - g.x;
        const falloff = Math.exp(-(dx * dx + dy * dy) / (r * r * 0.24));
        const a = falloff * g.a;
        if (a > 0.003) Add_Pixel_F(buf, (py * w + px) * 3, tint[0], tint[1], tint[2], a);
      }
    }
  }

  for (const s of segs) Draw_Seg(buf, s.x0, s.y0, s.x1, s.y1, s.hw, s.alpha, flashCol);
};

const Render_Misty_Ridges = (buf, palette, tone, seed) => {
  const w = Raster_Width;
  const h = Raster_Height;
  const phaseA = ((seed % 360) / 360) * Math.PI * 2;
  const phaseB = (((seed >>> 4) % 360) / 360) * Math.PI * 2;
  const horizonY = Math.round(h * 0.85);
  const layers = [
    { baseY: horizonY - 42, amp1: 14, amp2: 6, f1: 0.0105, f2: 0.024, ph: phaseA, color: palette.farHill, fadeStart: horizonY - 12, fadeEnd: horizonY + 42, mistWeight: 0.42, rimLight: 0.14 },
    { baseY: horizonY - 26, amp1: 12, amp2: 5, f1: 0.0135, f2: 0.031, ph: phaseB, color: palette.midHill, fadeStart: horizonY + 4, fadeEnd: horizonY + 62, mistWeight: 0.3, rimLight: 0.16 },
    { baseY: horizonY - 10, amp1: 8, amp2: 3.5, f1: 0.016, f2: 0.038, ph: phaseA + 1.4, color: palette.nearHill, fadeStart: horizonY + 18, fadeEnd: horizonY + 80, mistWeight: 0.18, rimLight: 0.08 }
  ];

  const mistCol = palette.isDarkScene ? Mix_Rgb(palette.horizonBase, [24, 34, 62], 0.45) : Mix_Rgb(palette.veil, palette.horizonBase, 0.45);
  const rimTint = palette.isDusk ? palette.glow : palette.isDarkScene ? [134, 162, 224] : palette.light;
  const lightBoost = 0.4 + 0.6 * tone.light + 0.4 * tone.moonLight;

  for (const ridge of layers) {
    const rCol = ridge.color;
    for (let x = 0; x < w; x += 1) {
      const topY = ridge.baseY + Math.sin(x * ridge.f1 + ridge.ph) * ridge.amp1 + Math.cos(x * ridge.f2 + ridge.ph * 1.3) * ridge.amp2;
      const yMin = Math.max(410, Math.floor(topY - 2));
      const yMax = Math.min(h - 1, ridge.fadeEnd + 4);
      for (let y = yMin; y <= yMax; y += 1) {
        const cov = Smoothstep(topY - 1.2, topY + 1.1, y);
        if (cov <= 0.005) continue;
        const bottomDissolve = 1 - Smoothstep(ridge.fadeStart, ridge.fadeEnd, y);
        if (bottomDissolve <= 0.005) continue;
        const depthIntoRidge = Clamp01((y - topY) / 34);
        const rimFactor = Math.exp(-depthIntoRidge * 5.2) * ridge.rimLight * lightBoost;
        let rr = Lerp(rCol[0], rimTint[0], rimFactor);
        let rg = Lerp(rCol[1], rimTint[1], rimFactor);
        let rb = Lerp(rCol[2], rimTint[2], rimFactor);
        if (tone.snowCover > 0.2) {
          const cap = Math.exp(-depthIntoRidge * 3.8) * tone.snowCover * 0.68;
          rr = Lerp(rr, palette.snowCol[0], cap);
          rg = Lerp(rg, palette.snowCol[1], cap);
          rb = Lerp(rb, palette.snowCol[2], cap);
        }
        const mistRise = Smoothstep(topY + 10, ridge.fadeEnd, y) * (ridge.mistWeight + tone.fog * 0.26);
        rr = Lerp(rr, mistCol[0], mistRise);
        rg = Lerp(rg, mistCol[1], mistRise);
        rb = Lerp(rb, mistCol[2], mistRise);
        Blend_Pixel_F(buf, (y * w + x) * 3, rr, rg, rb, cov * bottomDissolve * 0.88);
      }
    }
  }
};


const Render_Ground_Terrain = (buf, palette, tone, seed) => {
  const w = Raster_Width;
  const h = Raster_Height;
  const horizonY = Math.round(h * 0.85);
  const phaseC = (((seed >>> 8) % 360) / 360) * Math.PI * 2;
  const phaseD = (((seed >>> 12) % 360) / 360) * Math.PI * 2;
  const phaseE = (((seed >>> 18) % 360) / 360) * Math.PI * 2;
  const isDark = palette.isDarkScene;
  const layers = [
    {
      baseY: horizonY + 16, amp1: 7, amp2: 3, f1: 0.009, f2: 0.021, ph: phaseC,
      color: Mix_Rgb(palette.nearHill, palette.lowerMidTarget, isDark ? 0.46 : 0.36),
      opacity: 0.58, fadeFrom: horizonY - 16, fadeTo: horizonY + 16, edge: 14
    },
    {
      baseY: horizonY + 62, amp1: 9, amp2: 4, f1: 0.0075, f2: 0.017, ph: phaseD,
      color: Mix_Rgb(palette.nearHill, palette.lowerBotTarget, isDark ? 0.36 : 0.24),
      opacity: 0.64, fadeFrom: horizonY + 36, fadeTo: horizonY + 78, edge: 20
    },
    {
      baseY: horizonY + 116, amp1: 8, amp2: 3, f1: 0.0068, f2: 0.015, ph: phaseE,
      color: Mix_Rgb(palette.nearHill, palette.lowerBotTarget, isDark ? 0.24 : 0.12),
      opacity: 0.64, fadeFrom: horizonY + 92, fadeTo: horizonY + 126, edge: 20
    }
  ];

  for (const layer of layers) {
    for (let x = 0; x < w; x += 1) {
      const topY = layer.baseY + Math.sin(x * layer.f1 + layer.ph) * layer.amp1 + Math.cos(x * layer.f2 + layer.ph * 1.3) * layer.amp2;
      const yMin = Math.max(0, Math.floor(topY - layer.edge * 0.5));
      for (let y = yMin; y < h; y += 1) {
        const cov = Smoothstep(topY - layer.edge * 0.5, topY + layer.edge, y);
        if (cov <= 0.005) continue;
        const alpha = cov * layer.opacity * Smoothstep(layer.fadeFrom, layer.fadeTo, y);
        if (alpha <= 0.004) continue;
        Blend_Pixel_F(buf, (y * w + x) * 3, layer.color[0], layer.color[1], layer.color[2], alpha);
      }
    }
  }

  const drawBlade = (bx, by, len, angle, halfW, r, g, b, alpha) => {
    const tx = bx + Math.cos(angle) * len;
    const ty = by + Math.sin(angle) * len;
    const abx = tx - bx;
    const aby = ty - by;
    const len2 = abx * abx + aby * aby || 1;
    const x0 = Math.max(0, Math.floor(Math.min(bx, tx) - 2));
    const x1 = Math.min(w - 1, Math.ceil(Math.max(bx, tx) + 2));
    const y0 = Math.max(horizonY, Math.floor(Math.min(by, ty) - 2));
    const y1 = Math.min(h - 1, Math.ceil(Math.max(by, ty) + 2));
    for (let py = y0; py <= y1; py += 1) {
      for (let px = x0; px <= x1; px += 1) {
        const proj = Clamp01(((px - bx) * abx + (py - by) * aby) / len2);
        const dist = Math.hypot(px - bx - abx * proj, py - by - aby * proj);
        const cov = 1 - Smoothstep(halfW * 0.2, halfW + 0.55, dist);
        if (cov <= 0.01) continue;
        Blend_Pixel_F(buf, (py * w + px) * 3, r, g, b, cov * alpha);
      }
    }
  };

  const rng = Make_Prng(((seed ^ 0x7f4a7c15) >>> 0) || 97531);
  const tuftCount = isDark ? 820 : 1150;
  const span = h - horizonY - 14;
  for (let i = 0; i < tuftCount; i += 1) {
    const cx = 2 + rng() * (w - 4);
    const by = horizonY + 12 + rng() * span;
    const cover = Smoothstep(horizonY + 4, horizonY + 56, by);
    if (cover <= 0.03 || rng() > cover) continue;
    const blades = 4 + Math.floor(rng() * 3);
    const scale = 0.65 + 0.35 * cover;
    for (let j = 0; j < blades; j += 1) {
      const spreadAngle = (j / Math.max(1, blades - 1) - 0.5) * 0.95 + (rng() - 0.5) * 0.25;
      const angle = -Math.PI / 2 + spreadAngle;
      const len = (6 + rng() * 6) * scale;
      const rootX = cx + (rng() - 0.5) * 1.6;
      const toneShift = (rng() - 0.5) * 14 * cover - 5 * cover;
      const r = Clamp_Range(layers[1].color[0] + toneShift * 0.6, 0, 255);
      const g = Clamp_Range(layers[1].color[1] + toneShift, 0, 255);
      const b = Clamp_Range(layers[1].color[2] + toneShift * 0.4, 0, 255);
      drawBlade(rootX, by, len, angle, 0.5, r, g, b, (0.3 + rng() * 0.2) * cover);
    }
  }
};

const Render_Fog_Strata = (buf, palette, tone, seed) => {
  const f = Clamp01(tone.fog * 0.92 + tone.haze * 0.56);
  if (f <= 0.12) return;
  const w = Raster_Width;
  const h = Raster_Height;
  const horizonY = Math.round(h * 0.85);
  const strata = [
    { yc: horizonY - 560, spread: 70, amp: 0.14 },
    { yc: horizonY - 260, spread: 90, amp: 0.16 },
    { yc: horizonY - 40, spread: 56, amp: 0.36 }
  ];
  const mistCol = Mix_Rgb(palette.veil, White_Rgb, palette.isDarkScene ? 0.08 : 0.34);

  for (const band of strata) {
    const y0 = Math.max(120, Math.floor(band.yc - band.spread * 2.6));
    const y1 = Math.min(h - 1, Math.ceil(band.yc + band.spread * 2.6));
    for (let y = y0; y <= y1; y += 1) {
      const dy = (y - band.yc) / band.spread;
      const vWeight = Math.exp(-dy * dy);
      if (vWeight < 0.01) continue;
      for (let x = 0; x < w; x += 1) {
        const mod = 0.62 + 0.38 * Fbm_2D(x * 0.009, y * 0.032, seed + 607, 2);
        const heroGuard = y < 350 ? 0.32 + 0.68 * Hero_Clearance_Weight(x, y) : 1;
        const alpha = vWeight * mod * band.amp * f * heroGuard;
        if (alpha > 0.008) Blend_Pixel_F(buf, (y * w + x) * 3, mistCol[0], mistCol[1], mistCol[2], alpha);
      }
    }
  }
};

const Render_Precipitation = (buf, palette, tone, seed) => {
  const w = Raster_Width;
  const rng = Make_Prng(seed + 883);
  const rain = Clamp01(tone.rain);
  const snow = Clamp01(tone.snow);
  const hail = Clamp01(tone.hail);
  const isSleet = rain > 0.05 && snow > 0.05;
  const windDir = tone.windDir === 0 ? 1 : tone.windDir;
  const slant = (0.16 + tone.wind * 0.34) * windDir;
  const bottomFade = (y) => 1 - Smoothstep(870, 985, y);
  const topFade = (y) => Smoothstep(10, 48, y);

  const drawLine = (sx, sy, ex, ey, strokeW, alpha, col) => {
    const x0 = Math.max(0, Math.floor(Math.min(sx, ex) - strokeW - 2));
    const x1 = Math.min(w - 1, Math.ceil(Math.max(sx, ex) + strokeW + 2));
    const y0 = Math.max(0, Math.floor(sy - 2));
    const y1 = Math.min(Raster_Height - 1, Math.ceil(ey + 2));
    const abx = ex - sx;
    const aby = ey - sy;
    const len2 = abx * abx + aby * aby || 1;
    for (let py = y0; py <= y1; py += 1) {
      for (let px = x0; px <= x1; px += 1) {
        const apx = px - sx;
        const apy = py - sy;
        const proj = (apx * abx + apy * aby) / len2;
        if (proj < 0 || proj > 1) continue;
        const dist = Math.hypot(apx - abx * proj, apy - aby * proj);
        const cov = 1 - Smoothstep(strokeW * 0.3, strokeW + 0.62, dist);
        if (cov <= 0.01) continue;
        const taper = Smoothstep(0, 0.45, proj) * (1 - Smoothstep(0.86, 1, proj) * 0.55);
        Add_Pixel_F(buf, (py * w + px) * 3, col[0], col[1], col[2], cov * taper * alpha);
      }
    }
  };

  const drawDot = (cx, cy, r, alpha, col, soft = 0.45) => {
    const span = Math.ceil(r + 2);
    const x0 = Math.max(0, Math.floor(cx - span));
    const x1 = Math.min(w - 1, Math.ceil(cx + span));
    const y0 = Math.max(0, Math.floor(cy - span));
    const y1 = Math.min(Raster_Height - 1, Math.ceil(cy + span));
    for (let py = y0; py <= y1; py += 1) {
      const dy = py - cy;
      for (let px = x0; px <= x1; px += 1) {
        const d = Math.hypot(px - cx, dy);
        const cov = soft > 0.5 ? Math.max(0, 1 - Smoothstep(r * 0.15, r + 1.1, d)) : 1 - Smoothstep(r * 0.35, r + 0.7, d);
        if (cov > 0.01) Add_Pixel_F(buf, (py * w + px) * 3, col[0], col[1], col[2], cov * alpha);
      }
    }
  };

  if (rain > 0.05 || tone.stormCurtain > 0.15) {
    const curtainAlpha = Clamp01(tone.stormCurtain * 0.4 + rain * 0.18);
    if (curtainAlpha > 0.04) {
      const curtainCol = palette.isDarkScene ? [24, 34, 64] : Mix_Rgb(palette.cloudUnder, palette.veil, 0.45);
      for (let y = 160; y < 520; y += 1) {
        const vFade = Smoothstep(160, 252, y) * (1 - Smoothstep(452, 520, y));
        for (let x = 0; x < w; x += 1) {
          const heroSafe = 0.42 + 0.58 * Hero_Clearance_Weight(x, y);
          const streak = Fbm_2D((x - (y - 250) * slant * 0.85) * 0.032, y * 0.007, seed + 907, 2);
          const alpha = vFade * heroSafe * Clamp01((streak - 0.28) * 1.45) * curtainAlpha * 0.36;
          if (alpha > 0.008) Blend_Pixel_F(buf, (y * w + x) * 3, curtainCol[0], curtainCol[1], curtainCol[2], alpha);
        }
      }
    }

    const rainTint = palette.isDarkScene ? [196, 220, 255] : [228, 240, 255];
    const dropCount = Math.round(120 + rain * 230);
    const rainScale = isSleet ? 0.78 : 1;
    for (let i = 0; i < dropCount; i += 1) {
      const plane = rng();
      const sy = -20 + rng() * 980;
      const len = plane < 0.52 ? 14 + rng() * 11 : plane < 0.88 ? 22 + rng() * 15 : 36 + rng() * 22;
      const exLen = len * slant;
      const sx = -40 + rng() * (w + 80) - exLen * 0.5;
      const ex = sx + exLen;
      const ey = sy + len;
      const midX = (sx + ex) * 0.5;
      const midY = (sy + ey) * 0.5;
      if (midY < 0 || midY > 1000) continue;
      const heroCalm = 0.42 + 0.58 * Hero_Clearance_Weight(midX, midY);
      const cardSoft = 1 - 0.38 * Smoothstep(462, 492, midY);
      const baseA = plane < 0.52 ? 0.17 + plane * 0.14 : plane < 0.88 ? 0.24 + plane * 0.12 : 0.32;
      const alpha = baseA * (0.42 + 0.58 * rain) * heroCalm * cardSoft * bottomFade(midY) * topFade(midY) * rainScale;
      const strokeW = plane < 0.52 ? 0.52 : plane < 0.88 ? 0.7 : 0.95;
      if (alpha > 0.012) drawLine(sx, sy, ex, ey, strokeW, alpha, rainTint);
    }
  }

  if (isSleet) {
    const pelletTint = [234, 246, 255];
    const pelletCount = Math.round(44 + Math.min(1, rain * 0.6 + snow) * 92);
    for (let i = 0; i < pelletCount; i += 1) {
      const sy = 20 + rng() * 880;
      const tailLen = 6 + rng() * 10;
      const sx = -20 + rng() * (w + 40);
      const ex = sx + tailLen * slant * 1.25;
      const ey = sy + tailLen;
      const pr = 1.05 + rng() * 0.62;
      const heroCalm = 0.48 + 0.52 * Hero_Clearance_Weight((sx + ex) * 0.5, (sy + ey) * 0.5);
      const a = (0.36 + rng() * 0.24) * (0.55 + 0.45 * Math.min(rain, 0.8)) * heroCalm * bottomFade(ey) * topFade(sy);
      const cardSoft = 1 - 0.3 * Smoothstep(462, 492, ey);
      if (a < 0.012) continue;
      drawLine(sx, sy, ex, ey, 0.65, a * cardSoft * 0.62, pelletTint);
      drawDot(ex, ey, pr, a * cardSoft * 0.88, pelletTint, 0.3);
    }
  }

  if (hail > 0.1) {
    const hCount = Math.round(18 + hail * 36);
    for (let i = 0; i < hCount; i += 1) {
      const sy = 30 + rng() * 860;
      const tailLen = 14 + rng() * 14;
      const hx = rng() * w;
      const ex = hx + tailLen * slant * 1.1;
      const ey = sy + tailLen;
      const r = 1.35 + rng() * 0.8;
      const a = (0.32 + hail * 0.26) * bottomFade(ey) * (0.5 + 0.5 * Hero_Clearance_Weight(ex, ey));
      drawLine(hx, sy, ex, ey, 0.7, a * 0.5, [226, 242, 255]);
      drawDot(ex, ey, r, a, [232, 246, 255], 0.2);
    }
  }

  if (snow > 0.05) {
    const drawSnowFlake = (cx, cy, r, alpha, col, isBokeh, angle, aspect, isCrystal, isBlendMode) => {
      const span = Math.ceil(r * 2.2 + 2);
      const x0 = Math.max(0, Math.floor(cx - span));
      const x1 = Math.min(w - 1, Math.ceil(cx + span));
      const y0 = Math.max(0, Math.floor(cy - span));
      const y1 = Math.min(Raster_Height - 1, Math.ceil(cy + span));
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const invR = 1 / (r || 1);
      for (let py = y0; py <= y1; py += 1) {
        const dy = py - cy;
        for (let px = x0; px <= x1; px += 1) {
          const dx = px - cx;
          const u = (dx * cosA + dy * sinA) * invR;
          const v = (-dx * sinA + dy * cosA) * invR * aspect;
          const d = Math.hypot(u, v);
          if (d >= (isBokeh ? 1.85 : 1.7)) continue;
          let cov;
          if (isBokeh) {
            const norm = Clamp01(d / 1.85);
            const disc = Math.pow(1 - norm * norm, 2.2);
            const rim = Math.exp(-Math.pow((d - 0.68) / 0.36, 2)) * 0.16;
            cov = Clamp01(disc * 0.72 + rim);
          } else {
            const core = Math.exp(-(d * d) / 0.38);
            const halo = Math.exp(-(d * d) / 1.35) * 0.32;
            let star = 0;
            if (isCrystal && d < 1.5) {
              const theta = Math.atan2(v, u);
              const arm = Math.pow(Math.abs(Math.cos(theta * 3)), 6);
              star = arm * Math.exp(-d * 1.45) * 0.42;
            }
            cov = Clamp01(core * 0.78 + halo + star);
          }
          const finalAlpha = cov * alpha;
          if (finalAlpha <= 0.008) continue;
          const idx = (py * w + px) * 3;
          if (isBlendMode) Blend_Pixel_F(buf, idx, col[0], col[1], col[2], finalAlpha);
          else Add_Pixel_F(buf, idx, col[0], col[1], col[2], finalAlpha);
        }
      }
    };

    const isBlizzard = snow > 0.78 && tone.wind > 0.52;
    const flakeCount = Math.round((isSleet ? 36 : 86) + snow * (isSleet ? 78 : 210));
    const brightSnowCol = palette.isDarkScene ? [238, 246, 255] : [255, 255, 255];
    const farSnowCol = Mix_Rgb(palette.snowCol, brightSnowCol, 0.72);
    const isDaySnow = !palette.isDarkScene;

    for (let i = 0; i < flakeCount; i += 1) {
      const tier = rng();
      const isBokeh = tier > 0.87;
      const isMid = !isBokeh && tier > 0.44;
      const x = -6 + rng() * (w + 12);
      const y = 12 + rng() * 948;
      const r = isBokeh
        ? 3.2 + rng() * 2.8
        : isMid
          ? 1.35 + rng() * 1.1
          : 0.72 + rng() * 0.52;
      const heroSafe = isBokeh ? 0.65 : isMid ? 0.52 + 0.48 * Hero_Clearance_Weight(x, y) : 0.48 + 0.52 * Hero_Clearance_Weight(x, y);
      const cardSoft = 1 - (isBokeh ? 0.34 : 0.24) * Smoothstep(468, 512, y);
      const baseAlpha = isBokeh
        ? isDaySnow ? 0.28 + rng() * 0.16 : 0.2 + rng() * 0.14
        : isMid
          ? isDaySnow ? 0.64 + rng() * 0.26 : 0.48 + rng() * 0.28
          : isDaySnow ? 0.42 + rng() * 0.24 : 0.26 + rng() * 0.24;
      const alpha = baseAlpha * (0.48 + 0.52 * snow) * heroSafe * bottomFade(y) * topFade(y) * cardSoft;
      if (alpha < 0.012) continue;

      const angle = rng() * Math.PI;
      const aspect = isBokeh ? 0.94 + rng() * 0.12 : 0.84 + rng() * 0.32;
      const isCrystal = isMid && r > 1.75 && rng() > 0.68;
      if (isBlizzard && isMid && rng() > 0.72) {
        const smearLen = 5 + rng() * 7;
        drawLine(x - smearLen * slant * 0.9, y - smearLen * 0.55, x, y, r * 0.38, alpha * 0.16, farSnowCol);
      }
      drawSnowFlake(x, y, r, alpha, isBokeh ? farSnowCol : brightSnowCol, isBokeh, angle, aspect, isCrystal, isDaySnow);
    }
  }

  if (tone.petal > 0.52 && tone.fog < 0.28 && rain < 0.08 && snow < 0.08) {
    for (let i = 0; i < 7; i += 1) {
      const px = rng() > 0.5 ? 16 + rng() * 68 : w - 16 - rng() * 68;
      const py = 120 + rng() * 320;
      const angle = rng() * Math.PI;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      for (let dy = -4; dy <= 4; dy += 1) {
        for (let dx = -4; dx <= 4; dx += 1) {
          const rx = Math.round(px + dx);
          const ry = Math.round(py + dy);
          if (rx < 0 || rx >= w || ry < 0 || ry >= 480) continue;
          const u = (dx * cosA + dy * sinA) / 2.6;
          const v = (-dx * sinA + dy * cosA) / 1.4;
          const cov = 1 - Smoothstep(0.65, 1.15, Math.hypot(u, v));
          if (cov > 0.02) Blend_Pixel_F(buf, (ry * w + rx) * 3, Petal_Soft_Rgb[0], Petal_Soft_Rgb[1], Petal_Soft_Rgb[2], cov * 0.42);
        }
      }
    }
  }
};

const Quantize_Rgba = (floatBuf, width, height) => {
  const out = Buffer.allocUnsafe(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const rowB = (y & 3) * 4;
    for (let x = 0; x < width; x += 1) {
      const src = (y * width + x) * 3;
      const dst = (y * width + x) * 4;
      const dither = Bayer_Matrix_4[rowB + (x & 3)] * 0.85;
      out[dst] = Clamp_Range(Math.round(floatBuf[src] + dither), 0, 255);
      out[dst + 1] = Clamp_Range(Math.round(floatBuf[src + 1] + dither), 0, 255);
      out[dst + 2] = Clamp_Range(Math.round(floatBuf[src + 2] + dither), 0, 255);
      out[dst + 3] = 255;
    }
  }
  return out;
};

const Render_Snow_Crystals = (buf, palette, tone, seed) => {
  const w = Raster_Width;
  const h = Raster_Height;
  const rng = Make_Prng(((seed ^ 0x5bd1e995) >>> 0) || 246813);
  const coreCol = palette.isDarkScene ? [226, 240, 255] : [255, 255, 255];
  const edgeCol = palette.isDarkScene ? [30, 52, 86] : [118, 150, 188];

  const seg = (x0, y0, x1, y1, strokeW, alpha, col) => {
    const pad = Math.ceil(strokeW + 2);
    const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
    const bx1 = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + pad));
    const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
    const by1 = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + pad));
    const abx = x1 - x0;
    const aby = y1 - y0;
    const len2 = abx * abx + aby * aby || 1;
    for (let py = by0; py <= by1; py += 1) {
      for (let px = bx0; px <= bx1; px += 1) {
        const apx = px - x0;
        const apy = py - y0;
        const proj = Clamp01((apx * abx + apy * aby) / len2);
        const dist = Math.hypot(apx - abx * proj, apy - aby * proj);
        const cov = 1 - Smoothstep(strokeW * 0.3, strokeW + 0.65, dist);
        if (cov > 0.01) Blend_Pixel_F(buf, (py * w + px) * 3, col[0], col[1], col[2], cov * alpha);
      }
    }
  };

  const avoidRects = [
    [132, 230, 420, 348],
    [104, 352, 436, 398],
    [46, 450, 130, 508],
    [226, 450, 320, 508],
    [392, 450, 484, 508],
    [380, 612, 512, 954],
    [288, 612, 352, 954],
    [124, 966, 416, 1016]
  ];
  const overlapsValue = (cx, cy, rad) => avoidRects.some(([x0, y0, x1, y1]) => {
    const nx = Clamp_Range(cx, x0, x1);
    const ny = Clamp_Range(cy, y0, y1);
    return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) < rad * rad;
  });

  const count = 6 + Math.floor(rng() * 4);
  const placed = [];
  for (let i = 0; i < count; i += 1) {
    const r = 4.5 + rng() * 2.5;
    let cx = -1;
    let cy = -1;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const tx = r + 8 + rng() * (w - (r + 8) * 2);
      const ty = r + 28 + rng() * (h - 40 - (r + 28) * 2);
      if (!overlapsValue(tx, ty, r + 3) && placed.every((p) => Math.hypot(p.x - tx, p.y - ty) > 40)) {
        cx = tx;
        cy = ty;
        break;
      }
    }
    if (cx < 0) continue;
    placed.push({ x: cx, y: cy });
    const rot = rng() * (Math.PI / 3);
    const alpha = 0.42 + rng() * 0.18;
    const wScale = r / 11;

    const branches = [];
    for (let k = 0; k < 6; k += 1) {
      const a = rot + (k * Math.PI) / 3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      branches.push([cx, cy, cx + ca * r, cy + sa * r, Math.max(0.9, 1.45 * wScale)]);
      for (const [tPos, sideLen] of [[0.46, 0.27], [0.74, 0.2]]) {
        const ox = cx + ca * r * tPos;
        const oy = cy + sa * r * tPos;
        for (const dir of [-1, 1]) {
          const sa2 = a + (dir * Math.PI) / 3;
          branches.push([ox, oy, ox + Math.cos(sa2) * r * sideLen, oy + Math.sin(sa2) * r * sideLen, Math.max(0.75, 1.15 * wScale)]);
        }
      }
    }
    for (let k = 0; k < 6; k += 1) {
      const a1 = rot + (k * Math.PI) / 3;
      const a2 = rot + ((k + 1) * Math.PI) / 3;
      const hr = r * 0.17;
      branches.push([cx + Math.cos(a1) * hr, cy + Math.sin(a1) * hr, cx + Math.cos(a2) * hr, cy + Math.sin(a2) * hr, Math.max(0.7, 1 * wScale)]);
    }

    for (const [x0, y0, x1, y1, sw] of branches) seg(x0, y0, x1, y1, sw * 1.8, alpha * 0.13, edgeCol);
    for (const [x0, y0, x1, y1, sw] of branches) seg(x0, y0, x1, y1, sw, alpha, coreCol);
  }
};

export function Paint_Weather_Scene(params = {}, options = {}) {
  const layout = options.layout ?? Scene_Layout_Map;
  const tone = Scene_Tone_Of(params, layout);
  const seed = (Number(params.seed) >>> 0) || 20260715;
  const palette = Build_Palette(params, tone);
  const floatBuf = Float_Buf(Raster_Width, Raster_Height);

  Render_Sky_And_Base(floatBuf, palette, tone, seed);
  Render_Stars(floatBuf, palette, tone, seed);
  Render_Sun(floatBuf, palette, tone);
  Render_Moon(floatBuf, palette, tone, seed, options.moonShape);
  const cloudAnchors = Render_Cloud_Bank(floatBuf, palette, tone, seed) || [];
  Render_Lightning(floatBuf, palette, tone, seed, cloudAnchors);
  Render_Misty_Ridges(floatBuf, palette, tone, seed);
  Render_Ground_Terrain(floatBuf, palette, tone, seed);
  Render_Fog_Strata(floatBuf, palette, tone, seed);
  Render_Precipitation(floatBuf, palette, tone, seed);
  if (params.base === "snow_light" || params.base === "snow_mid" || params.base === "snow_heavy") {
    Render_Snow_Crystals(floatBuf, palette, tone, seed);
  }

  const rgba = Quantize_Rgba(floatBuf, Raster_Width, Raster_Height);
  const buffer = Encode_Png_Rgba(rgba, Raster_Width, Raster_Height);
  const lumas = Compute_Buffer_Zone_Lumas(rgba, Raster_Width, Raster_Height, params, layout);
  return {
    dataUri: `data:image/png;base64,${buffer.toString("base64")}`,
    buffer,
    width: Raster_Width,
    height: Raster_Height,
    bytes: buffer.length,
    headLuma: lumas.headLuma,
    heroLuma: lumas.heroLuma,
    metricLuma: lumas.metricLuma,
    axisLuma: lumas.axisLuma,
    footLuma: lumas.footLuma
  };
}
