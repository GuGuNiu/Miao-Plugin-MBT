import { createHash } from "node:crypto";

const Canvas_Width = 640;
const Canvas_Height = 1020;
const Horizon_Y = 856;
const Celestial_Horizon_Y = 292;
const Celestial_Rise_Px = 2.5;
const Sun_Radius = 26;
const Moon_Radius = 21;
const Luma_Dark_Max = 0.34;
const Schema_Version = 2;
const Night_Shade_Hex = "#141a26";
const Snow_Ground_Hex = "#f1f5fa";
const Wet_Ground_Hex = "#1e2736";
const Soil_Hex = "#5d5348";
const Dust_Base_Hex = "#c8a26b";
const White_Hex = "#ffffff";
const Kelvin_Min = 2000;
const Kelvin_Max = 10000;
const Visibility_Min = 50;
const Visibility_Max = 60000;
const Gale_Mps = 17.2;
const Extreme_Mps = 32.7;
const Gale_Wind_Floor = 0.85;
const Extreme_Tornado_Floor = 0.85;
const Rain_Mid_MmH = 2.5;
const Rain_Heavy_MmH = 7.6;
const Vapor_Humidity_Min = 85;
const Wet_Humidity_Min = 90;
const Fog_Humidity_Min = 90;
const Haze_Humidity_Min = 80;
const Fallback_Rain_Humidity_Min = 90;
const Melt_Temp_C = 1;
const Heat_Temp_C = 30;
const Heat_Value = 0.6;
const Breath_Fog_Temp_C = 0;
const Melt_Factor = 0.35;
const Sleet_Snow_Floor = 0.35;
const Particle_Suppress = 0.6;
const Wet_Humidity_Add = 0.1;
const Fog_Humidity_Add = 0.1;
const Haze_Humidity_Add = 0.08;
const Ambient_Cloud_Add = 0.08;
const Ambient_Fog_Add = 0.06;
const Ambient_Haze_Add = 0.04;
const Stars_Cloud_Cut = 0.9;
const Moon_Cloud_Cut = 0.7;
const Kelvin_Cloud_Shift = -200;
const Kelvin_Fog_Shift = -150;
const Sun_Opacity_Gain = 1.1;
const Moon_Opacity_Gain = 1.2;
const Foliage_Haze_Mix = 0.35;
const Light_Attenuation_Cloud = 0.82;
const Surface_Light_Weight = 0.62;
const Surface_Ambient_Weight = 0.58;
const Ground_Snow_Mix = 0.86;
const Ground_Wet_Mix = 0.32;
const Auto_Vapor_Patch = Object.freeze({ water: 0.35, wet: 0.15, haze: 0.1, fog: 0.05 });
const Beaufort_Floor_Mps_List = Object.freeze([0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]);
const Hail_Word_List = Object.freeze(["冰雹", "冰粒"]);
const Calm_Base_List = Object.freeze(["sunny", "partly", "cloudy"]);
const Rain_Base_List = Object.freeze(["rain_light", "rain_mid", "rain_heavy"]);
const Night_Time_List = Object.freeze(["blue", "night", "late"]);
const Day_Time_List = Object.freeze(["dawn", "morning", "noon", "afternoon"]);
const Condition_Split_Pat = /[转间伴夹带兼/]+/;
const Compass_Degree_Map = Object.freeze({
  "东北": 45,
  "东南": 135,
  "西南": 225,
  "西北": 315,
  "东": 90,
  "南": 180,
  "西": 270,
  "北": 0,
  NE: 45,
  SE: 135,
  SW: 225,
  NW: 315,
  E: 90,
  S: 180,
  W: 270,
  N: 0
});
const Unit_Range = Object.freeze([0, 1]);
const Range_Map = Object.freeze({
  rain: Unit_Range,
  snow: Unit_Range,
  hail: Unit_Range,
  dust: Unit_Range,
  fog: Unit_Range,
  haze: Unit_Range,
  cloud: Unit_Range,
  wind: Unit_Range,
  tornado: Unit_Range,
  lightning: Unit_Range,
  heat: Unit_Range,
  wet: Unit_Range,
  snowCover: Unit_Range,
  petal: Unit_Range,
  leaf: Unit_Range,
  catkin: Unit_Range,
  light: Unit_Range,
  ambient: Unit_Range,
  shadow: Unit_Range,
  stars: Unit_Range,
  moonLight: Unit_Range,
  lamps: Unit_Range,
  water: Unit_Range,
  sunRay: Unit_Range,
  stormCurtain: Unit_Range,
  frostGlaze: Unit_Range,
  horizonGlow: Unit_Range,
  cloudRimBoost: Unit_Range,
  cloudUnderShift: Unit_Range,
  lampHaloBoost: Unit_Range,
  kelvin: Object.freeze([Kelvin_Min, Kelvin_Max]),
  visibility: Object.freeze([Visibility_Min, Visibility_Max]),
  saturation: Object.freeze([0, 1.5]),
  contrast: Object.freeze([0, 1.5]),
  sunAzimuth: Object.freeze([0, 360]),
  sunElevation: Object.freeze([-90, 90])
});
const Geometry_Range_Map = Object.freeze({
  x: Object.freeze([0, Canvas_Width]),
  y: Object.freeze([0, Canvas_Height]),
  radius: Object.freeze([0, 200]),
  opacity: Unit_Range
});

const Round_3 = (value) => Math.round(value * 1000) / 1000;

const Clamp_Range = (value, min, max) => (value < min ? min : value > max ? max : value);

const Clamp_01 = (value) => Clamp_Range(value, 0, 1);

const Num_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const isGaleSpeed = (speed) => speed !== null && speed >= Gale_Mps;

const isExtremeSpeed = (speed) => speed !== null && speed >= Extreme_Mps;

const Hex_To_Rgb = (hex) => {
  const clean = String(hex ?? "").replace("#", "");
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
};

const Rgb_To_Hex = (rgb) => "#" + rgb.map((value) => Clamp_Range(Math.round(value), 0, 255).toString(16).padStart(2, "0")).join("");

const Mix_Hex = (from, to, ratio) => {
  const fromRgb = Hex_To_Rgb(from);
  const toRgb = Hex_To_Rgb(to);
  return Rgb_To_Hex(fromRgb.map((value, index) => value + (toRgb[index] - value) * Clamp_01(ratio)));
};

const Kelvin_To_Hex = (kelvin) => {
  const temp = Clamp_Range(kelvin, Kelvin_Min, Kelvin_Max) / 100;
  const red = temp <= 66 ? 255 : 329.698727446 * Math.pow(temp - 60, -0.1332047592);
  const green = temp <= 66 ? 99.4708025861 * Math.log(temp) - 161.1195681661 : 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
  const blue = temp >= 66 ? 255 : temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  return Rgb_To_Hex([red, green, blue]);
};

const Relative_Luma = (hex) => {
  const [red, green, blue] = Hex_To_Rgb(hex);
  return (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
};

const Base_Entry = (values) =>
  Object.freeze({
    rain: 0,
    snow: 0,
    hail: 0,
    dust: 0,
    fog: 0,
    haze: 0,
    cloud: 0,
    wind: 0,
    wet: 0,
    snowCover: 0,
    light: 1,
    visibility: 10000,
    lightning: 0,
    tornado: 0,
    ...values
  });

const Time_Entry = (from, to, values) =>
  Object.freeze({
    from,
    to,
    light: 0,
    ambient: 0,
    kelvin: 5500,
    sky: Object.freeze(["#5b98ee", "#a9cdf8", "#e6f1ff"]),
    stars: 0,
    moonLight: 0,
    lamps: 0,
    shadowLen: null,
    sunX: null,
    sunElevation: 0,
    moonX: 0.78,
    moonElevation: 0,
    fogAdd: 0,
    contrastAdd: 0,
    saturation: 1,
    contrast: 1,
    ...values
  });

const Season_Entry = (values) =>
  Object.freeze({
    foliage: Object.freeze(["#3f9a4f"]),
    petal: 0,
    catkin: 0,
    leaf: 0,
    lightMul: 1,
    satMul: 1,
    kelvinAdd: 0,
    sunElevationMul: 1,
    breathFog: 0,
    snowCoverFloor: 0,
    nightAmbientAdd: 0,
    ...values
  });

const Env_Entry = (values) =>
  Object.freeze({
    water: 0,
    hazeAdd: 0,
    fogAdd: 0,
    wetAdd: 0,
    satAdd: 0,
    visibilityMul: 1,
    fogMul: 1,
    starsAdd: 0,
    ...values
  });

const Combo_Entry = (key, match, patch) =>
  Object.freeze({
    key,
    bases: match.bases ? Object.freeze(match.bases) : null,
    secondaryIn: match.secondaryIn ? Object.freeze(match.secondaryIn) : null,
    times: match.times ? Object.freeze(match.times) : null,
    seasons: match.seasons ? Object.freeze(match.seasons) : null,
    envs: match.envs ? Object.freeze(match.envs) : null,
    needsGale: Boolean(match.needsGale),
    needsSleet: Boolean(match.needsSleet),
    maxCloud: match.maxCloud ?? null,
    minTempC: match.minTempC ?? null,
    maxTempC: match.maxTempC ?? null,
    minHumidity: match.minHumidity ?? null,
    patch: Object.freeze(patch)
  });

const Word_Entry = (base, words) => Object.freeze({ base, words: Object.freeze(words) });

export const Scene_Base_Map = Object.freeze({
  sunny: Base_Entry({ cloud: 0.08, light: 1.0, visibility: 30000 }),
  partly: Base_Entry({ cloud: 0.45, light: 0.76, visibility: 25000 }),
  cloudy: Base_Entry({ cloud: 0.92, light: 0.24, visibility: 12000 }),
  rain_light: Base_Entry({ rain: 0.28, cloud: 0.82, fog: 0.14, wet: 0.45, light: 0.2, visibility: 8000 }),
  rain_mid: Base_Entry({ rain: 0.58, cloud: 0.94, fog: 0.28, wet: 0.75, light: 0.14, visibility: 5000 }),
  rain_heavy: Base_Entry({ rain: 0.9, cloud: 1.0, fog: 0.45, wind: 0.3, wet: 1.0, light: 0.08, visibility: 2500 }),
  thunder: Base_Entry({ rain: 0.95, cloud: 1.0, fog: 0.4, wind: 0.55, wet: 1.0, light: 0.06, lightning: 0.85, visibility: 2500 }),
  snow_light: Base_Entry({ snow: 0.28, cloud: 0.78, fog: 0.18, snowCover: 0.28, light: 0.3, visibility: 6000 }),
  snow_mid: Base_Entry({ snow: 0.58, cloud: 0.9, fog: 0.35, snowCover: 0.62, light: 0.2, visibility: 3000 }),
  snow_heavy: Base_Entry({ snow: 0.95, cloud: 1.0, fog: 0.6, wind: 0.45, snowCover: 1.0, light: 0.12, visibility: 1200 }),
  hail: Base_Entry({ rain: 0.35, hail: 1, cloud: 1.0, fog: 0.28, wind: 0.45, wet: 0.6, light: 0.1, lightning: 0.6, visibility: 4000 }),
  fog: Base_Entry({ cloud: 0.58, fog: 0.85, wet: 0.2, light: 0.3, visibility: 600 }),
  haze: Base_Entry({ cloud: 0.38, haze: 0.8, light: 0.48, visibility: 2500 }),
  dust: Base_Entry({ cloud: 0.22, haze: 0.5, dust: 0.75, wind: 0.5, light: 0.55, visibility: 1500 }),
  gale: Base_Entry({ cloud: 0.5, wind: 0.85, light: 0.85, visibility: 15000 }),
  tornado: Base_Entry({ rain: 0.2, cloud: 1.0, haze: 0.35, wind: 1.0, wet: 0.3, tornado: 1, light: 0.3, visibility: 3000 })
});

export const Scene_Time_Map = Object.freeze({
  late: Time_Entry(0, 5, {
    light: 0.05,
    ambient: 0.08,
    kelvin: 7500,
    sky: Object.freeze(["#050a1e", "#0c1738", "#162550"]),
    stars: 1.0,
    moonLight: 0.6,
    lamps: 0.85,
    sunElevation: -50,
    moonX: 0.8,
    moonElevation: 48,
    fogAdd: 0.18,
    saturation: 0.75,
    contrast: 0.8
  }),
  dawn: Time_Entry(5, 7, {
    light: 0.62,
    ambient: 0.45,
    kelvin: 3600,
    sky: Object.freeze(["#7293cf", "#f4c49c", "#ffe3bd"]),
    lamps: 0.16,
    shadowLen: 5.5,
    sunX: 0.84,
    sunElevation: 10,
    moonX: 0.86,
    moonElevation: 2,
    fogAdd: 0.12,
    saturation: 0.98,
    contrast: 0.92
  }),
  morning: Time_Entry(7, 11, {
    light: 0.88,
    ambient: 0.5,
    kelvin: 5200,
    sky: Object.freeze(["#5b98ee", "#a9cdf8", "#e8f2ff"]),
    shadowLen: 2.2,
    sunX: 0.83,
    sunElevation: 36,
    moonX: 0.86,
    moonElevation: -10
  }),
  noon: Time_Entry(11, 13, {
    light: 1.0,
    ambient: 0.55,
    kelvin: 6000,
    sky: Object.freeze(["#468be8", "#84b7f8", "#dcecff"]),
    shadowLen: 0.4,
    sunX: 0.85,
    sunElevation: 68,
    moonX: 0.85,
    moonElevation: -40,
    contrastAdd: 0.12,
    saturation: 1.05
  }),
  afternoon: Time_Entry(13, 17, {
    light: 0.9,
    ambient: 0.5,
    kelvin: 5000,
    sky: Object.freeze(["#5b98ee", "#b5d2f6", "#f4ecd6"]),
    shadowLen: 2.4,
    sunX: 0.86,
    sunElevation: 38,
    moonX: 0.82,
    moonElevation: -20
  }),
  dusk: Time_Entry(17, 19, {
    light: 0.6,
    ambient: 0.42,
    kelvin: 3100,
    sky: Object.freeze(["#586ba4", "#eb9b78", "#ffd49e"]),
    stars: 0.06,
    lamps: 0.38,
    shadowLen: 6.5,
    sunX: 0.86,
    sunElevation: 8,
    moonX: 0.84,
    moonElevation: 6,
    saturation: 1.04,
    contrast: 0.95
  }),
  blue: Time_Entry(19, 20.5, {
    light: 0.08,
    ambient: 0.24,
    kelvin: 9000,
    sky: Object.freeze(["#132659", "#28488a", "#6077b2"]),
    stars: 0.38,
    moonLight: 0.18,
    lamps: 0.78,
    sunX: 0.87,
    sunElevation: -6,
    moonX: 0.84,
    moonElevation: 16,
    saturation: 0.88,
    contrast: 0.86
  }),
  night: Time_Entry(20.5, 24, {
    light: 0.1,
    ambient: 0.12,
    kelvin: 7500,
    sky: Object.freeze(["#08102b", "#12214e", "#203368"]),
    stars: 0.92,
    moonLight: 0.82,
    lamps: 1.0,
    sunElevation: -30,
    moonX: 0.84,
    moonElevation: 38,
    saturation: 0.78,
    contrast: 0.82
  })
});

export const Scene_Season_Map = Object.freeze({
  spring: Season_Entry({
    foliage: Object.freeze(["#92d174", "#c4eaa9"]),
    petal: 0.38,
    catkin: 0.35,
    lightMul: 0.94,
    satMul: 1.05
  }),
  summer: Season_Entry({
    foliage: Object.freeze(["#3f9a4f"]),
    lightMul: 1.08,
    satMul: 1.18,
    kelvinAdd: 300,
    nightAmbientAdd: 0.04
  }),
  autumn: Season_Entry({
    foliage: Object.freeze(["#e0a23c", "#c8642e"]),
    leaf: 0.52,
    lightMul: 0.88,
    kelvinAdd: -550,
    sunElevationMul: 0.82
  }),
  winter: Season_Entry({
    foliage: Object.freeze(["#95a1b2", "#bac4d4"]),
    lightMul: 0.78,
    satMul: 0.82,
    kelvinAdd: 500,
    breathFog: 0.25,
    snowCoverFloor: 0.35
  })
});

export const Scene_Env_Map = Object.freeze({
  plain: Env_Entry({}),
  coastal: Env_Entry({ water: 0.82, hazeAdd: 0.18, fogAdd: 0.08, wetAdd: 0.22 }),
  alpine: Env_Entry({ satAdd: 0.15, visibilityMul: 1.5, fogMul: 0.6, starsAdd: 0.16 })
});

export const Scene_Combo_List = Object.freeze([
  Combo_Entry(
    "sun_break",
    { bases: ["partly", "cloudy", "rain_light"], secondaryIn: ["sunny", "partly"], times: Day_Time_List },
    { sunRay: 0.68, cloudRimBoost: 0.38, cloudScale: 0.82, lightAdd: 0.14 }
  ),
  Combo_Entry(
    "sun_break_partly",
    { bases: ["partly"], times: ["morning", "noon", "afternoon"], maxCloud: 0.55 },
    { sunRay: 0.52, cloudRimBoost: 0.28 }
  ),
  Combo_Entry(
    "golden_hour",
    { times: ["dawn", "dusk"], maxCloud: 0.85 },
    { horizonGlow: 0.58, horizonGlowColor: "#ffb074", cloudUnderTint: "#ffa66b", cloudRimBoost: 0.42, sunRay: 0.35 }
  ),
  Combo_Entry(
    "blue_twilight",
    { times: ["blue"] },
    { horizonGlow: 0.42, horizonGlowColor: "#4f75bd", lamps: 0.82, stars: 0.42 }
  ),
  Combo_Entry(
    "thunder_squall",
    { bases: ["thunder"] },
    { stormCurtain: 0.62, cloudUnderTint: "#283552", cloudUnderShift: 0.36, lumaBias: -0.25, lamps: 0.42 }
  ),
  Combo_Entry(
    "thunder_night",
    { bases: ["thunder"], times: Night_Time_List },
    { lightning: 1.0, lamps: 0.68, stormCurtain: 0.72, cloudUnderShift: 0.42 }
  ),
  Combo_Entry(
    "summer_thunder_afternoon",
    { bases: ["thunder"], times: ["afternoon"], seasons: ["summer"] },
    { heat: 0.28, rain: 0.95, lightning: 1.0, stormCurtain: 0.68 }
  ),
  Combo_Entry(
    "rain_heavy_gale_lightning",
    { bases: ["rain_heavy"], needsGale: true },
    { rain: 1.0, wind: 0.9, lightning: 1.0, stormCurtain: 0.68, cloudUnderTint: "#2c3954", cloudUnderShift: 0.32, lumaBias: -0.15 }
  ),
  Combo_Entry(
    "sleet_frost",
    { bases: ["rain_light", "rain_mid", "snow_light"], needsSleet: true },
    { snow: 0.42, wet: 0.72, frostGlaze: 0.48, kelvinAdd: 600 }
  ),
  Combo_Entry(
    "fog_night",
    { bases: ["fog"], times: Night_Time_List },
    { fog: 0.9, lamps: 1.0, lampHaloBoost: 0.48, visibility: 300 }
  ),
  Combo_Entry(
    "snow_night",
    { bases: ["snow_light", "snow_mid", "snow_heavy"], times: ["night", "late"] },
    { snow: 0.58, snowCover: 0.72, lamps: 1.0, lampHaloBoost: 0.36 }
  ),
  Combo_Entry(
    "snow_heavy_night",
    { bases: ["snow_heavy"], times: ["night", "late"] },
    { snow: 1.0, visibility: 800, lamps: 1.0, lampHaloBoost: 0.42 }
  ),
  Combo_Entry(
    "winter_frost",
    { bases: ["sunny", "partly", "cloudy", "fog"], seasons: ["winter"], maxTempC: 0 },
    { frostGlaze: 0.4, fog: 0.25 }
  ),
  Combo_Entry(
    "haze_autumn_winter",
    { bases: ["haze"], seasons: ["autumn", "winter"] },
    { haze: 0.85, dust: 0.12, visibility: 1800 }
  ),
  Combo_Entry(
    "dust_dusk",
    { bases: ["dust"], times: ["dusk", "afternoon"] },
    { dust: 0.82, visibility: 1200, wind: 0.58, horizonGlow: 0.48, horizonGlowColor: "#dca662" }
  ),
  Combo_Entry(
    "coastal_vapor",
    { envs: ["coastal"] },
    { water: 0.85, horizonGlow: 0.25 }
  ),
  Combo_Entry(
    "alpine_crisp",
    { envs: ["alpine"] },
    { cloudRimBoost: 0.25, stars: 0.18 }
  )
]);

export const Scene_Tone_Map = Object.freeze({
  sunny: "sunny",
  partly: "partly",
  cloudy: "cloudy",
  rain_light: "rain",
  rain_mid: "rain",
  rain_heavy: "rain",
  thunder: "storm",
  snow_light: "snow",
  snow_mid: "snow",
  snow_heavy: "snow",
  hail: "storm",
  fog: "fog",
  haze: "fog",
  dust: "fog",
  gale: "cloudy",
  tornado: "storm"
});

export const Scene_Keyword_List = Object.freeze([
  Word_Entry("thunder", ["雷暴", "雷阵雨", "雷电", "雷雨"]),
  Word_Entry("hail", ["冰雹", "冰粒"]),
  Word_Entry("rain_heavy", ["暴雨", "大雨", "强阵雨", "中到大阵雨"]),
  Word_Entry("rain_mid", ["中雨", "中阵雨"]),
  Word_Entry("rain_light", ["小雨", "毛毛雨", "阵雨", "冻雨"]),
  Word_Entry("snow_heavy", ["大雪", "暴雪", "吹雪"]),
  Word_Entry("snow_mid", ["中雪"]),
  Word_Entry("snow_light", ["小雪", "阵雪", "米雪"]),
  Word_Entry("rain_light", ["雨夹雪"]),
  Word_Entry("fog", ["雾"]),
  Word_Entry("haze", ["霾"]),
  Word_Entry("dust", ["沙尘", "扬沙", "浮尘", "沙"]),
  Word_Entry("gale", ["大风"]),
  Word_Entry("tornado", ["龙卷风", "极端风"]),
  Word_Entry("cloudy", ["阴"]),
  Word_Entry("partly", ["多云", "疏云"]),
  Word_Entry("sunny", ["晴"]),
  Word_Entry("rain_light", ["雨"]),
  Word_Entry("snow_light", ["雪"])
]);

export const Scene_Param_Defaults = Object.freeze({
  schemaVersion: Schema_Version,
  base: "cloudy",
  secondary: null,
  time: "morning",
  season: "summer",
  env: "plain",
  tone: "cloudy",
  luma: "light",
  windDir: 1,
  seed: 0,
  timeFallback: false,
  combo: null,
  combos: Object.freeze([]),
  rain: 0,
  snow: 0,
  hail: 0,
  dust: 0,
  fog: 0,
  haze: 0,
  cloud: 0,
  wind: 0,
  tornado: 0,
  lightning: 0,
  heat: 0,
  wet: 0,
  snowCover: 0,
  petal: 0,
  leaf: 0,
  catkin: 0,
  light: 0,
  ambient: 0,
  shadow: 0,
  stars: 0,
  moonLight: 0,
  lamps: 0,
  water: 0,
  sunRay: 0,
  stormCurtain: 0,
  frostGlaze: 0,
  horizonGlow: 0,
  cloudRimBoost: 0,
  cloudUnderShift: 0,
  lampHaloBoost: 0,
  kelvin: 5500,
  visibility: 10000,
  saturation: 1,
  contrast: 1,
  sunAzimuth: 180,
  sunElevation: 35,
  sun: Object.freeze({ x: 499, y: 206, radius: Sun_Radius, opacity: 0 }),
  moon: Object.freeze({ x: 499, y: 201, radius: Moon_Radius, opacity: 0 }),
  sky: Object.freeze(["#5b98ee", "#a9cdf8", "#e8f2ff"]),
  foliage: Object.freeze(["#3f9a4f", "#6fae74"]),
  ground: "#677c5f",
  lightColor: White_Hex,
  ambientColor: "#a9cdf8",
  fogColor: "#e6f1ff",
  cloudColor: White_Hex,
  cloudShade: "#8fa6c8",
  cloudUnderTint: "#6c7f9e",
  horizonGlowColor: "#ffd8a8",
  dustColor: Dust_Base_Hex
});

const Clock_Pat = /(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?/;

const Lerp_Num = (from, to, ratio) => from + (to - from) * Clamp_01(ratio);

const Cosine_Ease = (ratio) => 0.5 - 0.5 * Math.cos(Math.PI * Clamp_01(ratio));

const Diurnal_Node_List = Object.freeze([
  Object.freeze({ hour: 0, light: 0.04, ambient: 0.08, kelvin: 7600, stars: 1.0, moonLight: 0.62, lamps: 0.88, fogAdd: 0.18, sat: 0.75, con: 0.8, sky: Object.freeze(["#050a1e", "#0c1738", "#162550"]) }),
  Object.freeze({ hour: 4.5, light: 0.08, ambient: 0.14, kelvin: 6400, stars: 0.72, moonLight: 0.46, lamps: 0.76, fogAdd: 0.18, sat: 0.8, con: 0.84, sky: Object.freeze(["#0d183b", "#203363", "#40527d"]) }),
  Object.freeze({ hour: 5.5, light: 0.42, ambient: 0.35, kelvin: 3800, stars: 0.12, moonLight: 0, lamps: 0.28, fogAdd: 0.14, sat: 0.92, con: 0.9, sky: Object.freeze(["#466096", "#af92ac", "#f4bc9c"]) }),
  Object.freeze({ hour: 6.5, light: 0.7, ambient: 0.46, kelvin: 3600, stars: 0, moonLight: 0, lamps: 0.08, fogAdd: 0.1, sat: 1.0, con: 0.94, sky: Object.freeze(["#648bc9", "#efb792", "#ffe2bd"]) }),
  Object.freeze({ hour: 8.5, light: 0.86, ambient: 0.5, kelvin: 5200, stars: 0, moonLight: 0, lamps: 0, fogAdd: 0.02, sat: 1.0, con: 1.0, sky: Object.freeze(["#528ee8", "#9bc5f8", "#e6f1ff"]) }),
  Object.freeze({ hour: 12.0, light: 1.0, ambient: 0.56, kelvin: 6000, stars: 0, moonLight: 0, lamps: 0, fogAdd: 0, sat: 1.05, con: 1.12, sky: Object.freeze(["#3f84e5", "#7db2f7", "#dcecff"]) }),
  Object.freeze({ hour: 15.5, light: 0.9, ambient: 0.5, kelvin: 5000, stars: 0, moonLight: 0, lamps: 0, fogAdd: 0, sat: 1.01, con: 1.02, sky: Object.freeze(["#5490ea", "#aacbf6", "#f3ead4"]) }),
  Object.freeze({ hour: 17.5, light: 0.72, ambient: 0.45, kelvin: 3600, stars: 0, moonLight: 0, lamps: 0.18, fogAdd: 0.02, sat: 1.04, con: 0.96, sky: Object.freeze(["#657cb8", "#d79f8b", "#ffd7a6"]) }),
  Object.freeze({ hour: 18.4, light: 0.56, ambient: 0.4, kelvin: 3000, stars: 0.08, moonLight: 0, lamps: 0.44, fogAdd: 0.04, sat: 1.04, con: 0.94, sky: Object.freeze(["#586ba4", "#e89575", "#ffd19c"]) }),
  Object.freeze({ hour: 19.5, light: 0.08, ambient: 0.24, kelvin: 8800, stars: 0.4, moonLight: 0.2, lamps: 0.78, fogAdd: 0.06, sat: 0.88, con: 0.86, sky: Object.freeze(["#14275b", "#2a4a8d", "#637ab4"]) }),
  Object.freeze({ hour: 21.0, light: 0.08, ambient: 0.12, kelvin: 7500, stars: 0.92, moonLight: 0.82, lamps: 1.0, fogAdd: 0, sat: 0.78, con: 0.82, sky: Object.freeze(["#08102b", "#132250", "#21356c"]) }),
  Object.freeze({ hour: 22.5, light: 0.06, ambient: 0.1, kelvin: 7550, stars: 0.96, moonLight: 0.76, lamps: 1.0, fogAdd: 0, sat: 0.76, con: 0.81, sky: Object.freeze(["#060d24", "#0f1c44", "#1b2c5e"]) }),
  Object.freeze({ hour: 24.0, light: 0.04, ambient: 0.08, kelvin: 7600, stars: 1.0, moonLight: 0.62, lamps: 0.88, fogAdd: 0.18, sat: 0.75, con: 0.8, sky: Object.freeze(["#050a1e", "#0c1738", "#162550"]) })
]);

const Compute_Diurnal_State = (hour, seasonShift) => {
  const rawHour = ((hour % 24) + 24) % 24;
  const shift = rawHour < 12 ? -0.18 * seasonShift : 0.18 * seasonShift;
  const twilightBand = Math.exp(-Math.pow((rawHour - 6) / 2.2, 2)) + Math.exp(-Math.pow((rawHour - 18) / 2.2, 2));
  const targetHour = Clamp_Range(rawHour + shift * Clamp_01(twilightBand), 0, 23.999);
  let left = Diurnal_Node_List[0];
  let right = Diurnal_Node_List[Diurnal_Node_List.length - 1];
  for (let i = 0; i < Diurnal_Node_List.length - 1; i += 1) {
    if (targetHour >= Diurnal_Node_List[i].hour && targetHour <= Diurnal_Node_List[i + 1].hour) {
      left = Diurnal_Node_List[i];
      right = Diurnal_Node_List[i + 1];
      break;
    }
  }
  const span = Math.max(0.01, right.hour - left.hour);
  const weight = Cosine_Ease((targetHour - left.hour) / span);
  return {
    light: Lerp_Num(left.light, right.light, weight),
    ambient: Lerp_Num(left.ambient, right.ambient, weight),
    kelvin: Lerp_Num(left.kelvin, right.kelvin, weight),
    stars: Lerp_Num(left.stars, right.stars, weight),
    moonLight: Lerp_Num(left.moonLight, right.moonLight, weight),
    lamps: Lerp_Num(left.lamps, right.lamps, weight),
    fogAdd: Lerp_Num(left.fogAdd, right.fogAdd, weight),
    saturation: Lerp_Num(left.sat, right.sat, weight),
    contrast: Lerp_Num(left.con, right.con, weight),
    sky: [0, 1, 2].map((index) => Mix_Hex(left.sky[index], right.sky[index], weight))
  };
};

const Compute_Solar_Lunar = (clock, lat) => {
  const hour = ((clock.hour % 24) + 24) % 24;
  const month = clock.month ?? 6;
  const day = clock.day ?? 15;
  const safeLat = Clamp_Range(lat ?? 30, -64, 64);
  const dayOfYear = (month - 1) * 30.5 + day;
  const declination = 23.44 * Math.sin((2 * Math.PI * (dayOfYear - 81)) / 365);
  const seasonShift = (lat !== null && lat < 0 ? -declination : declination) / 23.44;
  const sunriseH = 5.4 - 0.25 * seasonShift;
  const sunsetH = 18.6 + 0.25 * seasonShift;
  const daySpan = sunsetH - sunriseH;
  const noonPeak = Clamp_Range(90 - Math.abs(safeLat - (lat !== null && lat < 0 ? -declination : declination)), 26, 80);
  let sunElevation = 0;
  let sunX = 0.8;
  if (hour >= sunriseH && hour <= sunsetH) {
    const phase = (hour - sunriseH) / daySpan;
    sunElevation = Math.max(2, noonPeak * Math.pow(Math.sin(Math.PI * phase), 0.9));
    sunX = 0.72 + 0.16 * phase;
  } else {
    const nightElapsed = hour > sunsetH ? hour - sunsetH : 24 - sunsetH + hour;
    const nightSpan = 24 - daySpan;
    const nightPhase = Clamp_01(nightElapsed / nightSpan);
    sunElevation = -4 - 46 * Math.sin(Math.PI * nightPhase);
    sunX = hour > sunsetH ? 0.88 : 0.72;
  }
  const nightSpan = 24 - daySpan;
  const nightElapsed = hour >= sunsetH ? hour - sunsetH : hour <= sunriseH ? 24 - sunsetH + hour : -1;
  let moonElevation = -24;
  let moonX = 0.82;
  if (nightElapsed >= 0) {
    const moonPhase = Clamp_01(nightElapsed / nightSpan);
    moonElevation = 6 + 44 * Math.sin(Math.PI * moonPhase);
    moonX = 0.73 + 0.15 * moonPhase;
  }
  return { sunElevation, sunX, moonElevation, moonX, seasonShift };
};

const Compute_Weather_Sky = (clearSky, state, context) => {
  const { sunElevation, tempC, seasonKey, env } = context;
  const dayWeight = Clamp_01((sunElevation + 4) / 28);
  const stormCap = 1 - 0.65 * Math.max(state.rain, state.stormCurtain);
  const twilightWeight = Math.exp(-Math.pow((sunElevation - 5) / 8, 2)) * Clamp_01(stormCap);
  const nightWeight = Clamp_01(1 - dayWeight);
  let sky = [...clearSky];

  const overcastWeight = Clamp_01((state.cloud - 0.32) / 0.68);
  if (overcastWeight > 0.01) {
    const dayOvercast = ["#768aa6", "#9fb2c9", "#ccd8e5"];
    const twilightOvercast = ["#6b6c88", "#a89193", "#d3b5a5"];
    const nightOvercast = ["#182239", "#253452", "#35486b"];
    const overcastTarget = [0, 1, 2].map((index) => {
      const baseDay = Mix_Hex(nightOvercast[index], dayOvercast[index], dayWeight);
      return Mix_Hex(baseDay, twilightOvercast[index], twilightWeight * 0.75);
    });
    const mixRatio = overcastWeight * (0.34 + 0.34 * state.cloud);
    sky = [0, 1, 2].map((index) => Mix_Hex(sky[index], overcastTarget[index], mixRatio));
  }

  const rainWeight = Clamp_01(state.rain * 0.7 + state.stormCurtain * 0.55);
  if (rainWeight > 0.01) {
    const dayRain = ["#3c5270", "#5b7494", "#889fba"];
    const stormBoost = Clamp_01(state.lightning * 0.65);
    const stormDay = ["#26344d", "#3c4e6b", "#607391"];
    const nightRain = ["#10192e", "#1d2b47", "#2d4063"];
    const rainTarget = [0, 1, 2].map((index) => {
      const dayMixed = Mix_Hex(dayRain[index], stormDay[index], stormBoost);
      return Mix_Hex(nightRain[index], dayMixed, dayWeight);
    });
    sky = [0, 1, 2].map((index) => Mix_Hex(sky[index], rainTarget[index], rainWeight * (0.45 + 0.35 * stormBoost)));
  }

  const snowWeight = Clamp_01(state.snow * 0.82 + state.snowCover * 0.14 * state.cloud);
  if (snowWeight > 0.01) {
    const daySnow = ["#8ea3bd", "#bacae0", "#e3ecf7"];
    const nightSnow = ["#263452", "#3b4c70", "#566991"];
    const snowTarget = [0, 1, 2].map((index) => Mix_Hex(nightSnow[index], daySnow[index], dayWeight));
    sky = [0, 1, 2].map((index) => Mix_Hex(sky[index], snowTarget[index], snowWeight * 0.68));
  }

  if (state.fog > 0.03) {
    const mistDay = "#d7e2ee";
    const mistTwilight = "#dfc3ac";
    const mistNight = "#2b3b58";
    const mistTint = Mix_Hex(Mix_Hex(mistNight, mistDay, dayWeight), mistTwilight, twilightWeight * 0.65);
    sky = [
      Mix_Hex(sky[0], mistTint, Clamp_01(state.fog * 0.3)),
      Mix_Hex(sky[1], mistTint, Clamp_01(state.fog * 0.48)),
      Mix_Hex(sky[2], mistTint, Clamp_01(state.fog * 0.72))
    ];
  }

  if (state.haze > 0.03) {
    const hazeDay = ["#989ea8", "#babbb8", "#d8d1ba"];
    const hazeNight = ["#202636", "#313747", "#484c59"];
    sky = [0, 1, 2].map((index) => Mix_Hex(sky[index], Mix_Hex(hazeNight[index], hazeDay[index], dayWeight), Clamp_01(state.haze * 0.55)));
  }

  if (state.dust > 0.03) {
    const dustDay = ["#a08156", "#cda670", "#e6c997"];
    const dustNight = ["#342b22", "#4f4132", "#6b5742"];
    sky = [0, 1, 2].map((index) => Mix_Hex(sky[index], Mix_Hex(dustNight[index], dustDay[index], dayWeight), Clamp_01(state.dust * 0.78)));
  }

  if (env === "alpine") {
    sky[0] = Mix_Hex(sky[0], "#1f58b8", 0.16 * dayWeight * (1 - state.cloud * 0.6));
  }
  if (seasonKey === "winter" && tempC !== null && tempC <= 0 && state.cloud < 0.4) {
    sky[0] = Mix_Hex(sky[0], "#3c74c9", 0.1 * dayWeight);
  }
  if (state.heat > 0.1) {
    sky[2] = Mix_Hex(sky[2], "#fff0d6", 0.12 * state.heat * dayWeight);
  }
  const horizonGlow = Clamp_01(
    Math.max(state.horizonGlow, twilightWeight * 0.55 + (env === "coastal" ? 0.16 * dayWeight : 0) + state.dust * 0.25) * (1 - 0.45 * nightWeight * (1 - twilightWeight))
  );
  return { sky, horizonGlow, twilightWeight, dayWeight };
};

const Parse_Clock_Text = (text) => {
  const matched = Clock_Pat.exec(String(text ?? "").trim());
  if (!matched) return null;
  const hour = Number(matched[4]);
  const minute = Number(matched[5]);
  if (hour > 24 || minute > 59) return null;
  return {
    year: Number(matched[1]),
    month: Number(matched[2]),
    day: Number(matched[3]),
    hour,
    minute,
    zone: matched[7] ?? null
  };
};

const Epoch_Of_Clock = (clock) => {
  const base = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, 0);
  if (!clock.zone || clock.zone === "Z") return base;
  const sign = clock.zone.startsWith("-") ? -1 : 1;
  const digits = clock.zone.slice(1).replace(":", "");
  const offsetMinutes = Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4));
  return base - sign * offsetMinutes * 60000;
};

const Clock_In_Zone = (epochMs, timeZone) => {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).formatToParts(new Date(epochMs));
    const pick = (type) => parts.find((part) => part.type === type)?.value;
    const hourRaw = Number(pick("hour"));
    const minute = Number(pick("minute"));
    const month = Number(pick("month"));
    const day = Number(pick("day"));
    if (!Number.isFinite(hourRaw) || !Number.isFinite(minute) || !Number.isFinite(month)) return null;
    return { hour: (hourRaw % 24) + minute / 60, month, day: Number.isFinite(day) ? day : 15 };
  } catch {
    return null;
  }
};

const Clock_Of_Solar = (epochMs, lon) => {
  const utc = new Date(epochMs);
  const hour = utc.getUTCHours() + utc.getUTCMinutes() / 60;
  const shifted = (((hour + lon / 15) % 24) + 24) % 24;
  return { hour: shifted, month: utc.getUTCMonth() + 1, day: utc.getUTCDate() };
};

const Resolve_Clock = (source) => {
  const localClock = Parse_Clock_Text(source?.localTime);
  if (localClock) return { hour: localClock.hour + localClock.minute / 60, month: localClock.month, day: localClock.day, level: 1 };
  const sourceClock = Parse_Clock_Text(source?.sourceTime);
  if (sourceClock) {
    const epochMs = Epoch_Of_Clock(sourceClock);
    const timeZone = source?.location?.timezone ? String(source.location.timezone) : null;
    if (timeZone) {
      const zoned = Clock_In_Zone(epochMs, timeZone);
      if (zoned) return { hour: zoned.hour, month: zoned.month, day: zoned.day, level: 2 };
    }
    const lon = Num_Or_Null(source?.location?.lon) ?? Num_Or_Null(source?.location?.longitude);
    if (lon !== null) return { ...Clock_Of_Solar(epochMs, lon), level: 3 };
  }
  return { hour: 9, month: null, day: 15, level: 4 };
};

const Time_Key_Of_Hour = (hour) => {
  for (const [key, state] of Object.entries(Scene_Time_Map)) {
    if (hour >= state.from && hour < state.to) return key;
  }
  return "morning";
};

const Season_Of = (month, lat) => {
  if (month === null) return "summer";
  const south = lat !== null && lat < 0;
  const shifted = south ? ((month + 5) % 12) + 1 : month;
  if (shifted >= 3 && shifted <= 5) return "spring";
  if (shifted >= 6 && shifted <= 8) return "summer";
  if (shifted >= 9 && shifted <= 11) return "autumn";
  return "winter";
};

const Env_Of = (envOption, humidity) => {
  const requested = ["plain", "coastal", "alpine"].includes(envOption) ? envOption : "auto";
  if (requested !== "auto") return { env: requested, autoVapor: false };
  return { env: "plain", autoVapor: humidity !== null && humidity >= Vapor_Humidity_Min };
};

const Base_Of_Segment = (segment) => {
  for (const entry of Scene_Keyword_List) {
    if (entry.words.some((word) => segment.includes(word))) return entry.base;
  }
  return null;
};

const Base_Of_Condition = (condition, precipitation, humidity) => {
  const primary = Base_Of_Segment(condition);
  if (primary) return primary;
  const state = precipitation?.state ? String(precipitation.state) : "unknown";
  if (state === "rain") return "rain_light";
  if (state === "possible" && humidity !== null && humidity >= Fallback_Rain_Humidity_Min) return "rain_light";
  return "cloudy";
};

const Secondary_Of_Condition = (condition, primaryBase) => {
  if (condition.includes("雨夹雪") && primaryBase === "rain_light") return "snow_light";
  const segments = String(condition || "")
    .split(Condition_Split_Pat)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const segment of segments) {
    const matched = Base_Of_Segment(segment);
    if (matched && matched !== primaryBase) return matched;
  }
  return null;
};

const Rain_Intensity_Of = (precipitation) => {
  const direct = Num_Or_Null(precipitation?.intensityMmH);
  if (direct !== null) return direct;
  const amount = Num_Or_Null(precipitation?.amountMm);
  const interval = Num_Or_Null(precipitation?.intervalMin);
  if (amount === null || interval === null || interval <= 0) return null;
  return amount / (interval / 60);
};

const Rain_Level_Of = (baseKey, precipitation) => {
  if (!Rain_Base_List.includes(baseKey)) return baseKey;
  const intensity = Rain_Intensity_Of(precipitation);
  if (intensity === null || intensity <= 0) return baseKey;
  if (intensity < Rain_Mid_MmH) return "rain_light";
  if (intensity <= Rain_Heavy_MmH) return "rain_mid";
  return "rain_heavy";
};

const Beaufort_Level_Of = (speed) => {
  if (speed === null || speed < 0) return 0;
  let level = 0;
  for (const floor of Beaufort_Floor_Mps_List) {
    if (speed >= floor) level += 1;
  }
  return level;
};

const Wind_Degree_Of_Note = (note) => {
  const text = String(note ?? "").trim().toUpperCase();
  if (!text) return null;
  for (const [word, degree] of Object.entries(Compass_Degree_Map)) {
    if (text.includes(word)) return degree;
  }
  return null;
};

const Wind_Sign_Of = (source) => {
  const degree = Num_Or_Null(source?.windDir) ?? Wind_Degree_Of_Note(source?.windDirNote);
  if (degree === null) return 1;
  return Math.sin((degree * Math.PI) / 180) >= 0 ? 1 : -1;
};

const Visibility_Factor_Of_Humidity = (humidity) => {
  if (humidity === null) return 1;
  if (humidity >= 95) return 0.6;
  if (humidity >= 85) return 0.75;
  if (humidity >= 70) return 0.9;
  return 1;
};

const Combo_Matches = (combo, context) => {
  if (combo.bases && !combo.bases.includes(context.base)) return false;
  if (combo.secondaryIn && !combo.secondaryIn.includes(context.secondary)) return false;
  if (combo.times && !combo.times.includes(context.time)) return false;
  if (combo.seasons && !combo.seasons.includes(context.season)) return false;
  if (combo.envs && !combo.envs.includes(context.env)) return false;
  if (combo.needsGale && !context.isGale) return false;
  if (combo.needsSleet && !context.isSleet) return false;
  if (combo.maxCloud !== null && context.cloud > combo.maxCloud) return false;
  if (combo.minTempC !== null && (context.tempC === null || context.tempC < combo.minTempC)) return false;
  if (combo.maxTempC !== null && (context.tempC === null || context.tempC > combo.maxTempC)) return false;
  if (combo.minHumidity !== null && (context.humidity === null || context.humidity < combo.minHumidity)) return false;
  return true;
};

const Apply_Combo_Patch = (state, modifiers, patch) => {
  for (const [field, value] of Object.entries(patch)) {
    if (field === "lamps") {
      state.lamps = Math.max(state.lamps, value);
    } else if (field === "visibility") {
      state.visibility = Math.min(state.visibility, value);
    } else if (field === "cloudScale") {
      state.cloud = Clamp_01(state.cloud * value);
    } else if (field === "lightAdd") {
      modifiers.lightAdd += value;
    } else if (field === "kelvinAdd") {
      modifiers.kelvinAdd += value;
    } else if (field === "lumaBias") {
      modifiers.lumaBias += value;
    } else if (field === "cloudUnderTint") {
      modifiers.cloudUnderTint = value;
    } else if (field === "horizonGlowColor") {
      modifiers.horizonGlowColor = value;
    } else if (Object.hasOwn(state, field)) {
      state[field] = Math.max(state[field], value);
    }
  }
};

const Quantize_Value = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? Round_3(value) : 0;
  if (Array.isArray(value)) return value.map((item) => Quantize_Value(item));
  if (value && typeof value === "object") {
    const sorted = {};
    for (const key of Object.keys(value).sort()) sorted[key] = Quantize_Value(value[key]);
    return sorted;
  }
  return value;
};

const Canonical_Text = (value) => JSON.stringify(Quantize_Value(value));

const Digest_Of = (text) => createHash("sha1").update(text).digest("hex");

const Seed_From_Params = (params) => {
  const rest = { ...params };
  delete rest.seed;
  return parseInt(Digest_Of(Canonical_Text(rest)).slice(0, 8), 16) >>> 0;
};

const Apply_Overrides = (params, overrides, overridden) => {
  if (!overrides || typeof overrides !== "object") return;
  for (const field of Object.keys(Scene_Param_Defaults)) {
    if (!Object.hasOwn(overrides, field)) continue;
    const value = overrides[field];
    if (field === "sun" || field === "moon") {
      if (!value || typeof value !== "object") continue;
      for (const key of Object.keys(params[field])) {
        if (!Object.hasOwn(value, key)) continue;
        const num = Number(value[key]);
        if (!Number.isFinite(num)) continue;
        params[field][key] = num;
        overridden.add(field);
      }
      continue;
    }
    if (field === "sky" || field === "foliage") {
      if (!Array.isArray(value) || value.length !== params[field].length) continue;
      params[field] = value.map((item) => String(item));
      overridden.add(field);
      continue;
    }
    if (field === "combos") {
      if (!Array.isArray(value)) continue;
      params.combos = value.map((item) => String(item));
      overridden.add(field);
      continue;
    }
    if (field === "windDir") {
      params.windDir = Number(value) < 0 ? -1 : 1;
      overridden.add(field);
      continue;
    }
    if (field === "timeFallback") {
      params.timeFallback = Boolean(value);
      overridden.add(field);
      continue;
    }
    if (field === "combo" || field === "secondary") {
      params[field] = value === null ? null : String(value);
      overridden.add(field);
      continue;
    }
    if (typeof Scene_Param_Defaults[field] === "number") {
      const num = Number(value);
      if (!Number.isFinite(num)) continue;
      params[field] = num;
      overridden.add(field);
      continue;
    }
    if (typeof Scene_Param_Defaults[field] === "string") {
      params[field] = String(value);
      overridden.add(field);
    }
  }
};

const Finalize_Params = (params) => {
  for (const field of Object.keys(params)) {
    const value = params[field];
    if (typeof value !== "number") continue;
    const range = Range_Map[field];
    params[field] = Round_3(range ? Clamp_Range(value, range[0], range[1]) : value);
  }
  for (const field of ["sun", "moon"]) {
    const geometry = params[field];
    for (const key of Object.keys(geometry)) {
      const num = Number(geometry[key]);
      if (!Number.isFinite(num)) {
        geometry[key] = 0;
        continue;
      }
      const range = Geometry_Range_Map[key];
      geometry[key] = Round_3(range ? Clamp_Range(num, range[0], range[1]) : num);
    }
  }
  return params;
};

const Scene_Source_Of = (payload) => {
  if (!payload || typeof payload !== "object") return {};
  const data = payload.data;
  if (!data || typeof data !== "object") return payload;
  return data.now && typeof data.now === "object" ? data.now : data;
};

export function Resolve_Scene_Params(payload, options = {}) {
  const { env = "auto", seed = null, overrides = {} } = options ?? {};
  const source = Scene_Source_Of(payload);
  const condition = source.condition ? String(source.condition) : "";
  const humidity = Num_Or_Null(source.humidity);
  const tempC = Num_Or_Null(source.tempC);
  const windSpeed = Num_Or_Null(source.windSpeedMps);
  const lat = Num_Or_Null(source.location?.lat) ?? Num_Or_Null(source.location?.latitude);
  const precipitation = source.precipitation && typeof source.precipitation === "object" ? source.precipitation : {};
  const clock = Resolve_Clock(source);
  const timeKey = Time_Key_Of_Hour(clock.hour);
  const timeState = Scene_Time_Map[timeKey];
  const seasonKey = Season_Of(clock.month, lat);
  const seasonState = Scene_Season_Map[seasonKey];
  const solar = Compute_Solar_Lunar(clock, lat);
  const diurnal = Compute_Diurnal_State(clock.hour, solar.seasonShift);
  const envInfo = Env_Of(env, humidity);
  const envState = Scene_Env_Map[envInfo.env];
  const isGale = isGaleSpeed(windSpeed);
  const isExtreme = isExtremeSpeed(windSpeed);
  let baseKey = Rain_Level_Of(Base_Of_Condition(condition, precipitation, humidity), precipitation);
  if (isGale && Calm_Base_List.includes(baseKey)) baseKey = "gale";
  const secondaryKey = Secondary_Of_Condition(condition, baseKey);
  const baseState = Scene_Base_Map[baseKey];
  const hailFromText = Hail_Word_List.some((word) => condition.includes(word));
  const sleetFromText = (Rain_Base_List.includes(baseKey) && condition.includes("雪")) || condition.includes("冻雨");
  const isSleet = sleetFromText || (Rain_Base_List.includes(baseKey) && tempC !== null && tempC <= 2);
  const windLevel = Beaufort_Level_Of(windSpeed);
  const state = {
    rain: baseState.rain,
    snow: Math.max(baseState.snow, sleetFromText ? Sleet_Snow_Floor : 0),
    hail: Math.max(baseState.hail, hailFromText ? 1 : 0),
    dust: baseState.dust,
    cloud: baseState.cloud,
    wind: Math.max(baseState.wind, windLevel / 12, isGale ? Gale_Wind_Floor : 0),
    tornado: Math.max(baseState.tornado, isExtreme ? Extreme_Tornado_Floor : 0),
    lightning: baseState.lightning,
    heat: tempC !== null && tempC >= Heat_Temp_C && (baseKey === "sunny" || seasonKey === "summer") ? Heat_Value : 0,
    fog:
      baseState.fog +
      diurnal.fogAdd +
      (seasonKey === "winter" && tempC !== null && tempC <= Breath_Fog_Temp_C ? seasonState.breathFog : 0) +
      (humidity !== null && humidity >= Fog_Humidity_Min ? Fog_Humidity_Add : 0) +
      envState.fogAdd +
      (envInfo.autoVapor ? Auto_Vapor_Patch.fog : 0),
    haze: baseState.haze + (humidity !== null && humidity >= Haze_Humidity_Min ? Haze_Humidity_Add : 0) + envState.hazeAdd + (envInfo.autoVapor ? Auto_Vapor_Patch.haze : 0),
    visibility: baseState.visibility * Visibility_Factor_Of_Humidity(humidity) * envState.visibilityMul,
    snowCover: baseState.snowCover,
    lamps: diurnal.lamps,
    wet: Math.max(baseState.wet, baseState.rain),
    stars: diurnal.stars,
    water: envState.water + (envInfo.autoVapor ? Auto_Vapor_Patch.water : 0),
    sunRay: 0,
    stormCurtain: baseState.rain >= 0.5 ? baseState.rain * 0.45 : 0,
    frostGlaze: 0,
    horizonGlow: 0,
    cloudRimBoost: 0,
    cloudUnderShift: 0,
    lampHaloBoost: 0
  };
  state.fog *= envState.fogMul;
  const modifiers = { lightAdd: 0, kelvinAdd: 0, lumaBias: 0, cloudUnderTint: null, horizonGlowColor: null };
  const combos = [];
  for (const combo of Scene_Combo_List) {
    const context = {
      base: baseKey,
      secondary: secondaryKey,
      time: timeKey,
      season: seasonKey,
      env: envInfo.env,
      isGale,
      isSleet,
      cloud: state.cloud,
      tempC,
      humidity
    };
    if (!Combo_Matches(combo, context)) continue;
    combos.push(combo.key);
    Apply_Combo_Patch(state, modifiers, combo.patch);
  }
  const comboKey = combos.length > 0 ? combos[combos.length - 1] : null;
  const wet =
    Math.max(state.wet, state.rain) +
    (humidity !== null && humidity >= Wet_Humidity_Min ? Wet_Humidity_Add : 0) +
    envState.wetAdd +
    (envInfo.autoVapor ? Auto_Vapor_Patch.wet : 0);
  let snowCover = state.snowCover;
  if (tempC !== null && tempC > Melt_Temp_C) {
    snowCover *= Melt_Factor;
  } else if (tempC !== null) {
    snowCover = Math.max(snowCover, state.snow, seasonKey === "winter" ? seasonState.snowCoverFloor : 0);
  }
  const particleScale = Clamp_01(1 - Particle_Suppress * Math.max(state.rain, state.snow, state.dust, state.wind, state.tornado));
  const petal = seasonState.petal * particleScale;
  const leaf = seasonState.leaf * particleScale;
  const catkin = seasonState.catkin * particleScale;
  const lightAttenuation = Math.min(baseState.light, 1 - Light_Attenuation_Cloud * state.cloud);
  const light = Clamp_01(diurnal.light * lightAttenuation * seasonState.lightMul + modifiers.lightAdd);
  let ambient = diurnal.ambient + Ambient_Cloud_Add * state.cloud + Ambient_Fog_Add * state.fog + Ambient_Haze_Add * state.haze;
  if (seasonKey === "summer" && Night_Time_List.includes(timeKey)) ambient += seasonState.nightAmbientAdd;
  const shadow = light * (1 - state.cloud);
  const stars = Clamp_01(state.stars * (1 - Stars_Cloud_Cut * state.cloud) + envState.starsAdd);
  const moonLight = diurnal.moonLight * (1 - Moon_Cloud_Cut * state.cloud);
  const kelvin = diurnal.kelvin + seasonState.kelvinAdd + modifiers.kelvinAdd + Kelvin_Cloud_Shift * state.cloud + Kelvin_Fog_Shift * state.fog;
  const baseSaturation = Math.max(0.3, 1 - 0.2 * state.haze - 0.15 * state.dust - 0.1 * state.fog);
  const saturation = baseSaturation * diurnal.saturation * seasonState.satMul + envState.satAdd;
  const baseContrast = Math.max(0.3, 1 + 0.05 * state.dust - 0.1 * state.fog);
  const contrast = baseContrast * diurnal.contrast + timeState.contrastAdd;
  const sunElevation = solar.sunElevation;
  const sunX = solar.sunX;
  const sunAzimuth = 180 + (sunX - 0.5) * 180;
  const sunY = Clamp_Range(Celestial_Horizon_Y - sunElevation * Celestial_Rise_Px, 102, Celestial_Horizon_Y + 40);
  const moonY = Clamp_Range(Celestial_Horizon_Y - solar.moonElevation * Celestial_Rise_Px, 102, Celestial_Horizon_Y + 40);
  const atmosphere = Compute_Weather_Sky(diurnal.sky, state, { sunElevation, tempC, seasonKey, env: envInfo.env });
  const sky = atmosphere.sky;
  state.horizonGlow = atmosphere.horizonGlow;
  const lawnDay = (baseKey === "sunny" || baseKey === "partly") && Day_Time_List.includes(timeKey);
  const foliageNear = lawnDay ? "#52ad3f" : seasonState.foliage[0];
  const foliageFar = lawnDay ? "#a2d697" : seasonState.foliage[1] ?? Mix_Hex(seasonState.foliage[0], sky[1], Foliage_Haze_Mix);
  const surfaceBrightness = Clamp_01(light * Surface_Light_Weight + ambient * Surface_Ambient_Weight);
  const dayFactor = Clamp_01(surfaceBrightness / 0.42);
  const groundBase = lawnDay
    ? "#6fb853"
    : seasonKey === "winter" ? Mix_Hex(foliageNear, "#798699", 0.35) : Mix_Hex(foliageNear, Soil_Hex, 0.38);
  const groundSnow = Mix_Hex(groundBase, Snow_Ground_Hex, Clamp_01(snowCover) * Ground_Snow_Mix);
  const groundWet = Mix_Hex(groundSnow, Wet_Ground_Hex, Clamp_01(wet) * Ground_Wet_Mix);
  const ground = Mix_Hex(Night_Shade_Hex, groundWet, dayFactor);
  const foliage = [Mix_Hex(Night_Shade_Hex, foliageNear, dayFactor), Mix_Hex(Night_Shade_Hex, foliageFar, dayFactor)];
  const lightColor = Kelvin_To_Hex(kelvin);
  const ambientColor = Mix_Hex(sky[1], lightColor, 0.35);
  const fogColor = Mix_Hex(sky[2], White_Hex, 0.35);
  const cloudColor = Mix_Hex(sky[2], White_Hex, 0.58);
  const cloudShade = Mix_Hex(cloudColor, sky[0], 0.55);
  const cloudUnderTint = modifiers.cloudUnderTint ?? Mix_Hex(cloudShade, sky[0], 0.32 + state.cloudUnderShift * 0.45);
  const horizonGlowColor = modifiers.horizonGlowColor ?? Mix_Hex(sky[2], lightColor, 0.5);
  const dustColor = Mix_Hex(Dust_Base_Hex, sky[2], 0.2);
  const skyLuma = Relative_Luma(sky[0]) + modifiers.lumaBias;
  const params = {
    schemaVersion: Schema_Version,
    base: baseKey,
    secondary: secondaryKey,
    time: timeKey,
    season: seasonKey,
    env: envInfo.env,
    tone: Scene_Tone_Map[baseKey] ?? "cloudy",
    luma: skyLuma < Luma_Dark_Max ? "dark" : "light",
    windDir: Wind_Sign_Of(source),
    seed: 0,
    timeFallback: clock.level === 4,
    combo: comboKey,
    combos,
    rain: state.rain,
    snow: state.snow,
    hail: state.hail,
    dust: state.dust,
    fog: state.fog,
    haze: state.haze,
    cloud: state.cloud,
    wind: state.wind,
    tornado: state.tornado,
    lightning: state.lightning,
    heat: state.heat,
    wet,
    snowCover,
    petal,
    leaf,
    catkin,
    light,
    ambient,
    shadow,
    stars,
    moonLight,
    lamps: state.lamps,
    water: state.water,
    sunRay: state.sunRay,
    stormCurtain: state.stormCurtain,
    frostGlaze: state.frostGlaze,
    horizonGlow: state.horizonGlow,
    cloudRimBoost: state.cloudRimBoost,
    cloudUnderShift: state.cloudUnderShift,
    lampHaloBoost: state.lampHaloBoost,
    kelvin,
    visibility: state.visibility,
    saturation,
    contrast,
    sunAzimuth,
    sunElevation,
    sun: { x: Math.round(sunX * Canvas_Width), y: Math.round(sunY), radius: Sun_Radius, opacity: sunElevation > 0 ? Clamp_01(light * Sun_Opacity_Gain) : 0 },
    moon: { x: Math.round(solar.moonX * Canvas_Width), y: Math.round(moonY), radius: Moon_Radius, opacity: Clamp_01(moonLight * Moon_Opacity_Gain) },
    sky,
    foliage,
    ground,
    lightColor,
    ambientColor,
    fogColor,
    cloudColor,
    cloudShade,
    cloudUnderTint,
    horizonGlowColor,
    dustColor
  };
  const overridden = new Set();
  Apply_Overrides(params, overrides, overridden);
  Finalize_Params(params);
  if (!overridden.has("tone")) params.tone = Scene_Tone_Map[params.base] ?? params.tone;
  if (!overridden.has("luma")) params.luma = Relative_Luma(params.sky[0]) + modifiers.lumaBias < Luma_Dark_Max ? "dark" : "light";
  if (Number.isInteger(seed)) params.seed = seed >>> 0;
  else if (!overridden.has("seed")) params.seed = Seed_From_Params(params);
  return params;
}

export function Scene_Key_Of(params) {
  const source = params && typeof params === "object" ? params : {};
  return Digest_Of(Canonical_Text(source)).slice(0, 16);
}
