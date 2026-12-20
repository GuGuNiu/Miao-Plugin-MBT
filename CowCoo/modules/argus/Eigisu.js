import crypto from "node:crypto";
import zlib from "node:zlib";
import { Unseal_Text } from "../infra/Calypso.js";

const Eigisu_Api_Base = Unseal_Text(["W_yuGIvuaMS0IY", "-YQ1zTbddpWmtj", "TgRSuflhmvVVPw"]);
const Eigisu_Static_Base = Unseal_Text(["iS4QALgfwSb24", "3CdGpESD7LpuW", "tghHgRa8bbJg"]);
export const Eigisu_Brand = Unseal_Text(["R-BbU0", "9u4e_a"]);
export const Eigisu_Static_Prefix = Unseal_Text(["SO8P3poW", "58zvHVI"]);
const Eigisu_Brand_Cap = Eigisu_Brand.charAt(0).toUpperCase() + Eigisu_Brand.slice(1);
export const Eigisu_Init_Tria = `init${Eigisu_Brand_Cap}`;
export const Eigisu_Init_Tessera = `${Eigisu_Init_Tria}4`;
const Eigisu_Static_Strip_Pat = new RegExp("^\\/?" + Eigisu_Static_Prefix.replace(/\//g, "\\/") + "\\/");
export const Eigisu_Type = JSON.parse(Unseal_Text(["Se5uh-C7sCCGAzDu9mDe74oYwW49yB8QQNOLFUph_BRxwZGfT6wlHruMFqWlK1FmB9TzVXJxSktRYmAPtxY3-fKYHd3UYcOfIOVrnexA6MVR0r5xFy7cmf3rzhp849kO-F32-Dfu63waEFZgoJtls_k121wFotbKkcwhSe9YpH4zs_rwGGESCzvET8pZb82eK23pASN4RcUdADRrsmpD1xEVg07zidU9yKmdpB3MRSiKKcE7Ua4OliKPOfJDWWHHDWbBWaLHaFvWchiKLy71uk", "Jkk3dIhJVI264daWGCXKl3aKqrT5NWXFEkZHYy-sqPQiedNWKXyfB45ZueZB4F0r3xRawXWNJEjO1yK1bhkeRRHxYhHc8JGdFqqYqGf0Neqh-bGWnxFPzXbpjCqpqaZPRoo_fzn_qkd7F1HqrfFgA-6kZvVpi58Lccg4sjR40NO8xGZPMHE7NXfjCnTpeicKoxlWWB8jeamy2tr4xj8iVviDuF31Sq5QVK5F9UmFcPtIYAOM5hiqr3YbgdYr4EDQyq7d2Cr8t1tdu4kHlsi0W7", "DUjaY165nA-ljrMD2gmdjz4b7aSzhR0FLHh266xSzoaO0s6y19VzxajOyZ2sDx14QRnq4OKoV1GVxnhG_RqZJrfoPOCtld7wb8n_D3tlwsfooAgoyQenh5uKeTBEtQwV_T_7tapW0ET90TXj44NJEQIwHJC2mX3hGVChoXVY-ur-bZ_g49ODrnvR8mxn7N8pqO6vLcjCZmHuLCtG-aDV-V7NUM3YG6Stmn8WNpR08_Poq9Otedli7cN04Cpy8yE7gDzNn85QK_HERBkPK3HM"]));
const Eigisu_RSA_N_Hex =
  "00C1E3934D1614465B33053E7F48EE4EC87B14B95EF88947713D25EECBFF7E74" +
  "C7977D02DC1D9451F79DD5D1C10C29ACB6A9B4D6FB7D0A0279B6719E1772565F" +
  "09AF627715919221AEF91899CAE08C0D686D748B20A3603BE2318CA6BC2B5970" +
  "6592A9219D0BF05C9F65023A21D2330807252AE0066D59CEEFA5F2748EA80BAB81";

const Eigisu_Config_Map = Object.freeze({
  "v1.9.10-be7fe1": { biht: "1426265548", lib_key: "BHGy", lib_val: "z1RX", abo_key: "n[23:26]+n[2:5]", abo_val: "n[2:7]" },
  "v1.9.10-8b6b4f": { biht: "1426265548", lib_key: "X4Rs", lib_val: "2UoU", abo_key: "n[1:1]+n[7:7]+n[0:0]+n[17:17]", abo_val: "n[26:29]" },
  "v1.9.9-0b603f": { biht: "1426265548", lib_key: "QNnn", lib_val: "haDs", abo_key: "(n[19:19]+n[23:23]+n[6:6]+n[12:12])+.+(n[4:7])", abo_val: "n[15:22]" },
  "v1.9.9-11a9a5": { biht: "1426265548", lib_key: "LwjO", lib_val: "dLVB", abo_key: "(n[15:20])+.+(n[20:27])+.+(n[2:3]+n[8:9])", abo_val: "n[10:15]" },
  "v1.9.9-53b07e": { biht: "1426265548", lib_key: "bzj5", lib_val: "MoPY", abo_key: "(n[28:29]+n[17:18])+.+(n[5:10])+.+(n[0:0]+n[15:15]+n[25:25]+n[30:30])", abo_val: "n[22:27]" },
  "v1.9.8-0748f2": { biht: "1426265548", lib_key: "o6YJ", lib_val: "NvAf", abo_key: "n[26:28]+n[24:26]", abo_val: "n[1:8]" },
  "v1.9.8-0c99e9": { biht: "1426265548", lib_key: "seNY", lib_val: "QAUJ", abo_key: "(n[18:23])+.+(n[20:20]+n[29:29]+n[11:11]+n[6:6])+.+(n[24:27]+n[20:23])", abo_val: "n[23:30]" },
  "v1.9.8-0d53fd": { biht: "1426265548", lib_key: "oQ9h", lib_val: "VQzx", abo_key: "(n[16:19]+n[13:16])+.+(n[12:19])", abo_val: "n[22:27]" },
  "v1.9.7-0ad79a": { biht: "1426265548", lib_key: "dQFB", lib_val: "BoHp", abo_key: "(n[5:7]+n[7:9])+.+(n[20:27])+.+(n[10:10]+n[12:12]+n[3:3]+n[7:7])", abo_val: "n[7:14]" },
  "v1.9.7-fc2ddc": { biht: "1426265548", lib_key: "d4tf", lib_val: "9342", abo_key: "(n[16:19])+.+(n[2:5]+n[20:23])+.+(n[28:28]+n[18:18]+n[9:9]+n[13:13])", abo_val: "n[22:25]" }
});

const Eigisu_Em = Object.freeze({ cp: 0, ek: "11", nt: 0, ph: 0, sc: 0, si: 0, wd: 1 });
const Eigisu_Guarded = Object.freeze({ roe: Object.freeze({ aup: "3", sep: "3", egp: "3", auh: "3", rew: "3", snh: "3", res: "3", cdc: "3" }) });
const Eigisu_Node_Probe = Object.freeze([0, 0, 0, 0, 0, 0, 0]);
const Eigisu_Touch_Probe = Object.freeze({ mtp: 0, te: false, ts: false });
const Eigisu_Devtools_Probe = Object.freeze([0, 0, 0]);
const Eigisu_Timezone = Object.freeze({ name: "Asia/Shanghai", offset: 480 });
const Eigisu_PoW_Threshold = Object.freeze({ 0: "f", 1: "7", 2: "3", 3: "1" });
const Eigisu_Hash_Map = Object.freeze({ md5: "md5", sha1: "sha1", sha256: "sha256" });
const Eigisu_Client_Headers = Object.freeze({ Accept: "*/*", "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Dest": "script" });
const Eigisu_Gpu_List = Object.freeze([
  "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 (0x00002882) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (Intel, Intel(R) UHD Graphics 770 (0x00004680) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (AMD, AMD Radeon 780M Graphics (0x00001900) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "ANGLE (AMD, AMD Radeon 680M Graphics (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)"
]);
const Eigisu_Core_List = Object.freeze([12, 16]);
const Eigisu_Memory_List = Object.freeze([8, 16]);
const Eigisu_Screen_List = Object.freeze([[1920, 1080], [1920, 1200], [2560, 1440], [2560, 1600]]);
const Eigisu_Track_Types = Object.freeze({ START: 0, MOVE: 1, END: 2, DOWN: 3 });
const Eigisu_Slide_Box = Object.freeze({ width: 300.015625, height: 261.5234375 });
const Eigisu_Png_Magic = 0x89504e47;
const Eigisu_Body_Max_Bytes = 4 * 1024 * 1024;
const Eigisu_Language_Map = Object.freeze({
  zh: "zho",
  "zh-cn": "zho",
  zho: "zho",
  "zh-tw": "zho-tw",
  "zh-hk": "zho-hk",
  en: "eng",
  eng: "eng",
  ja: "jpn",
  jpn: "jpn",
  ko: "kor",
  kor: "kor",
  ru: "rus",
  rus: "rus",
  es: "spa",
  spa: "spa",
  fr: "fra",
  fra: "fra",
  de: "deu",
  deu: "deu",
  id: "ind",
  ind: "ind",
  pt: "por",
  por: "por",
  ar: "ara",
  ara: "ara"
});

export const Eigisu_Risk_Word = Unseal_Text(["Su1G35", "dTVxYk"]);
export const Eigisu_Risk_Word_Cap = Eigisu_Risk_Word.charAt(0).toUpperCase() + Eigisu_Risk_Word.slice(1);
export const Eigisu_Field = Object.freeze({
  Id: `${Eigisu_Risk_Word}_id`,
  Output: `${Eigisu_Risk_Word}_output`,
  OutputCamel: `${Eigisu_Risk_Word}Output`,
  Type: `${Eigisu_Risk_Word}_type`,
  New: `new_${Eigisu_Risk_Word}`
});
export function Normalize_Language(value = "zh") {
  const raw = String(value ?? "zh").trim().toLowerCase();
  return Eigisu_Language_Map[raw] || "zho";
}

const Eigisu_Callback = () => `${Eigisu_Brand}_${Date.now()}`;
const Between = (low, high) => low + Math.random() * (high - low);
const Pick_One = (list) => list[Math.floor(Math.random() * list.length)];
const Round4 = (value) => Math.round(value * 10000) / 10000;

const Normalize_Patrol = (entry) => {
  if (!entry || typeof entry !== "object") return null;
  const biht = String(entry.biht ?? "");
  const libKey = String(entry.lib_key ?? entry.libKey ?? "");
  const libVal = String(entry.lib_val ?? entry.libVal ?? "");
  const aboKey = String(entry.abo_key ?? entry.aboKey ?? "");
  const aboVal = String(entry.abo_val ?? entry.aboVal ?? "");
  if (!biht || !libKey || !aboKey || !aboVal) return null;
  return { biht, lib_key: libKey, lib_val: libVal, abo_key: aboKey, abo_val: aboVal };
};

export function Eigisu_Patrol_Of(staticPath = "", override = null) {
  const custom = Normalize_Patrol(override);
  if (custom) return custom;
  const key = String(staticPath || "").trim().replace(Eigisu_Static_Strip_Pat, "");
  return Normalize_Patrol(Eigisu_Config_Map[key]);
}

export function Unwrap_Jsonp(text = "") {
  const raw = String(text || "").trim();
  if (!raw) return null;
  if (raw.startsWith("{")) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const start = raw.indexOf("(");
  const end = raw.lastIndexOf(")");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start + 1, end));
  } catch {
    return null;
  }
}

const Crc32_Loop = (buffer) => {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc ^= buffer[index];
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (~crc) >>> 0;
};

const Crc32_Of = (buffer) => (typeof zlib.crc32 === "function" ? zlib.crc32(buffer) >>> 0 : Crc32_Loop(buffer));

export function Decode_Png(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? []);
  if (bytes.length < 33 || bytes.readUInt32BE(0) !== Eigisu_Png_Magic) throw new Error("PNG 文件头无效");
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const chunks = [];
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      bitDepth = body[8];
      colorType = body[9];
      if (body[12] !== 0) throw new Error("不支持隔行 PNG");
    } else if (type === "IDAT") {
      chunks.push(body);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6) || width < 1 || height < 1) throw new Error("不支持的 PNG 像素格式");
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const pixels = new Uint8ClampedArray(width * height * 4);
  let previous = new Uint8Array(stride);
  let current = new Uint8Array(stride);
  let cursor = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[cursor];
    cursor += 1;
    for (let index = 0; index < stride; index += 1) current[index] = raw[cursor + index];
    cursor += stride;
    for (let index = 0; index < stride; index += 1) {
      const left = index >= channels ? current[index - channels] : 0;
      const up = previous[index];
      const upLeft = index >= channels ? previous[index - channels] : 0;
      let value = current[index];
      if (filter === 1) value = (value + left) & 255;
      else if (filter === 2) value = (value + up) & 255;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 255;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const distLeft = Math.abs(estimate - left);
        const distUp = Math.abs(estimate - up);
        const distUpLeft = Math.abs(estimate - upLeft);
        value = (value + (distLeft <= distUp && distLeft <= distUpLeft ? left : distUp <= distUpLeft ? up : upLeft)) & 255;
      }
      current[index] = value;
    }
    for (let x = 0; x < width; x += 1) {
      const target = (y * width + x) * 4;
      pixels[target] = current[x * channels];
      pixels[target + 1] = current[x * channels + 1];
      pixels[target + 2] = current[x * channels + 2];
      pixels[target + 3] = channels === 4 ? current[x * channels + 3] : 255;
    }
    const swap = previous;
    previous = current;
    current = swap;
  }
  return { width, height, data: pixels };
}

const Pic_Gray = (pic) => {
  const gray = new Float32Array(pic.width * pic.height);
  for (let index = 0; index < gray.length; index += 1) {
    const offset = index * 4;
    gray[index] = pic.data[offset] * 0.299 + pic.data[offset + 1] * 0.587 + pic.data[offset + 2] * 0.114;
  }
  return gray;
};

const Morph_Gradient = (gray, width, height) => {
  const expanded = new Float32Array(width * height);
  const shrunk = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let highest = -1;
      let lowest = 1e9;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = Math.min(height - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const value = gray[ny * width + nx];
          if (value > highest) highest = value;
          if (value < lowest) lowest = value;
        }
      }
      const index = y * width + x;
      expanded[index] = highest;
      shrunk[index] = lowest;
    }
  }
  for (let index = 0; index < gray.length; index += 1) gray[index] = expanded[index] - shrunk[index];
  return gray;
};

const Normalize_Pic = (pic) => {
  const width = Math.floor(Number(pic?.width) || 0);
  const height = Math.floor(Number(pic?.height) || 0);
  if (width < 8 || height < 8 || !pic?.data) return null;
  const data = pic.data instanceof Uint8ClampedArray ? pic.data : new Uint8ClampedArray(pic.data);
  if (data.length !== width * height * 4) return null;
  return { width, height, data };
};

export function Find_Gap_Gradient(backgroundInput, sliceInput, ypos = 0) {
  const background = Normalize_Pic(backgroundInput);
  const slice = Normalize_Pic(sliceInput);
  if (!background || !slice || slice.width > background.width || slice.height > background.height) return null;
  const backgroundGray = Morph_Gradient(Pic_Gray(background), background.width, background.height);
  const sliceGray = Pic_Gray(slice);
  for (let index = 0; index < sliceGray.length; index += 1) {
    if (slice.data[index * 4 + 3] < 24) sliceGray[index] = 0;
  }
  Morph_Gradient(sliceGray, slice.width, slice.height);
  const count = slice.width * slice.height;
  const maxX = background.width - slice.width;
  const alignedY = Number(ypos) > 0 && Number(ypos) + slice.height <= background.height;
  const startY = alignedY ? Number(ypos) : 0;
  const endY = alignedY ? Number(ypos) : background.height - slice.height;
  let best = null;
  for (let y = startY; y <= endY; y += 1) {
    for (let x = 0; x <= maxX; x += 1) {
      let sumA = 0;
      let sumA2 = 0;
      let sumB = 0;
      let sumB2 = 0;
      let sumAB = 0;
      for (let row = 0; row < slice.height; row += 1) {
        const sliceRow = row * slice.width;
        const backgroundRow = (y + row) * background.width + x;
        for (let column = 0; column < slice.width; column += 1) {
          const a = sliceGray[sliceRow + column];
          const b = backgroundGray[backgroundRow + column];
          sumA += a;
          sumA2 += a * a;
          sumB += b;
          sumB2 += b * b;
          sumAB += a * b;
        }
      }
      const cross = sumAB - (sumA * sumB) / count;
      const varianceA = sumA2 - (sumA * sumA) / count;
      const varianceB = sumB2 - (sumB * sumB) / count;
      if (cross <= 0 || varianceA <= 1 || varianceB <= 1) continue;
      const score = cross / Math.sqrt(varianceA * varianceB);
      if (!best || score > best.score) best = { x, y, score };
    }
  }
  return best ? { x: best.x, y: best.y, score: best.score, method: "gradient" } : null;
}

export function Compress_Track(track = {}) {
  const json = Buffer.from(JSON.stringify(track), "utf8");
  const deflated = zlib.deflateRawSync(json, { level: 6 });
  const header = Buffer.alloc(10);
  header[0] = 0x1f;
  header[1] = 0x8b;
  header[2] = 0x08;
  header[3] = 0x00;
  header.writeUInt32LE(Math.floor(Date.now() / 1000), 4);
  header[8] = 0x00;
  header[9] = 0x03;
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32LE(Crc32_Of(json), 0);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(json.length >>> 0, 0);
  return Buffer.concat([header, deflated, checksum, size]).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const Parse_Abo_Pattern = (pattern = "") =>
  String(pattern)
    .split("+.+")
    .map((part) =>
      part
        .split("+")
        .map((single) => {
          const match = /\[(\d+)(?::(\d+))?\]/.exec(single);
          if (!match) return null;
          const start = Number(match[1]);
          const end = match[2] !== undefined ? Number(match[2]) + 1 : start + 1;
          return [start, end];
        })
        .filter(Boolean)
    )
    .filter((group) => group.length > 0);

const Pick_Lot_Slice = (indexes, lotNumber) => indexes.map((group) => group.map(([start, end]) => lotNumber.slice(start, end)).join("")).join(".");

export function Parse_Abo(aboKey = "", aboVal = "", lotNumber = "") {
  const text = String(lotNumber || "");
  const key = Pick_Lot_Slice(Parse_Abo_Pattern(aboKey), text);
  const value = Pick_Lot_Slice(Parse_Abo_Pattern(aboVal), text);
  const parts = key.split(".");
  const root = {};
  let cursor = root;
  for (const part of parts.slice(0, -1)) {
    if (!part) continue;
    if (!cursor[part] || typeof cursor[part] !== "object") cursor[part] = {};
    cursor = cursor[part];
  }
  const last = parts[parts.length - 1];
  if (last) cursor[last] = value;
  return root;
}

export function Generate_Pow(lotNumber = "", challengeId = "", powDetail = {}, options = {}) {
  const detail = powDetail && typeof powDetail === "object" ? powDetail : {};
  const hashName = String(detail.hashfunc || "md5").toLowerCase();
  const algorithm = Eigisu_Hash_Map[hashName];
  if (!algorithm) return null;
  const bits = Math.max(0, Math.min(32, Math.floor(Number(detail.bits) || 0)));
  const version = String(detail.version ?? "1");
  const datetime = String(detail.datetime || "");
  const threshold = Eigisu_PoW_Threshold[bits % 4];
  const zeroCount = Math.floor(bits / 4);
  const prefix = "0".repeat(zeroCount);
  const header = `${version}|${bits}|${hashName}|${datetime}|${challengeId}|${lotNumber}|`;
  const deadlineAt = Number.isFinite(Number(options.deadlineAt)) ? Number(options.deadlineAt) : Date.now() + 8000;
  let attempts = 0;
  while (Date.now() < deadlineAt) {
    if (options.signal?.aborted) return null;
    attempts += 1;
    const message = header + crypto.randomUUID().replace(/-/g, "");
    const digest = crypto.createHash(algorithm).update(message).digest("hex");
    if (!digest.startsWith(prefix)) continue;
    if (digest[zeroCount] <= threshold) return { pow_msg: message, pow_sign: digest };
  }
  return null;
}

export function Generate_Ce() {
  return {
    v: 1,
    g1: Pick_One(Eigisu_Core_List),
    g2: Pick_One(Eigisu_Memory_List),
    g3: Pick_One(Eigisu_Screen_List),
    g8: "Win32",
    g17: { v5: Pick_One(Eigisu_Gpu_List) },
    s: { g1: 0, g2: 0, g3: 0, g8: 0, g17: 0 }
  };
}

const Compress_Track_Points = (events = [], maxPoints = 150) => {
  if (events.length <= maxPoints) return events;
  const first = events[0];
  const rest = events.slice(1);
  const actions = rest.filter((point) => point[3] !== Eigisu_Track_Types.MOVE);
  const moves = rest.filter((point) => point[3] === Eigisu_Track_Types.MOVE);
  if (actions.length >= maxPoints - 1) return [first, ...actions.slice(-(maxPoints - 1))];
  const needed = maxPoints - actions.length - 1;
  const selected = moves.slice(-needed);
  return [first, ...selected, ...actions].sort((left, right) => left[0] - right[0]);
};

export function Build_Slide_Track(setLeft = 0, options = {}) {
  const random = typeof options.random === "function" ? options.random : Math.random;
  const between = (low, high) => low + random() * (high - low);
  const startX = between(0.3, 0.8);
  const startY = between(0.85, 0.99);
  const pressX = between(0.1, 0.15);
  const pressY = between(0.88, 0.9);
  const targetX = pressX + Math.max(0, Number(setLeft) || 0) / Eigisu_Slide_Box.width;
  const pressDuration = Math.round(between(800, 1400));
  const dragDuration = Math.round(between(600, 1400));
  const events = [[0, Round4(startX), Round4(startY), Eigisu_Track_Types.START]];
  let elapsed = 0;
  let cursorX = startX;
  let cursorY = startY;
  const Append_Segment = (toX, toY, durationMs, lastType) => {
    const steps = Math.max(3, Math.round(durationMs / between(12, 22)));
    const stepMs = durationMs / steps;
    for (let index = 1; index <= steps; index += 1) {
      elapsed += stepMs;
      const progress = index / steps;
      const eased = 3 * progress * progress - 2 * progress * progress * progress;
      const x = Math.min(1, Math.max(0, cursorX + (toX - cursorX) * eased + between(-0.002, 0.002)));
      const y = Math.min(1, Math.max(0, cursorY + (toY - cursorY) * eased + between(-0.002, 0.002)));
      events.push([Math.round(elapsed), Round4(x), Round4(y), index === steps ? lastType : Eigisu_Track_Types.MOVE]);
    }
    cursorX = toX;
    cursorY = toY;
  };
  Append_Segment(pressX, pressY, pressDuration, Eigisu_Track_Types.DOWN);
  Append_Segment(targetX, pressY, dragDuration, Eigisu_Track_Types.END);
  const points = Compress_Track_Points(events, Math.max(20, Math.min(150, Math.floor(Number(options.maxPoints) || 150))));
  const startedAt = Date.now();
  const durationMs = Math.max(1, Math.round(elapsed));
  return {
    track: { m: 1, w: Eigisu_Slide_Box.width, h: Eigisu_Slide_Box.height, s: startedAt, e: startedAt + durationMs, p: points },
    passtime: dragDuration
  };
}

const RSA_Encrypt = (buffer) => {
  const modulus = Buffer.from(Eigisu_RSA_N_Hex, "hex").toString("base64url");
  const exponent = Buffer.from([1, 0, 1]).toString("base64url");
  const key = crypto.createPublicKey({ key: { kty: "RSA", n: modulus, e: exponent }, format: "jwk" });
  return crypto.publicEncrypt({ key, padding: crypto.constants.RSA_PKCS1_PADDING }, buffer);
};

export function Build_W(plaintext = "", pt = 1) {
  const text = String(plaintext);
  const protocol = Number(pt);
  if (protocol === 0) return Buffer.from(text, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_");
  if (protocol === 1) {
    const key = crypto.randomBytes(8).toString("hex");
    const cipher = crypto.createCipheriv("aes-128-cbc", Buffer.from(key, "utf8"), Buffer.from("0".repeat(16), "utf8"));
    const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]).toString("hex");
    const encryptedKey = RSA_Encrypt(Buffer.from(key, "utf8")).toString("hex");
    return encrypted + encryptedKey;
  }
  return null;
}

const Request_Eigisu = async (url, options = {}, ticket = {}, ctx = {}) => {
  const hermes = ctx.Hermes || null;
  if (typeof hermes?.request !== "function") return { ok: false, code: "unsupported", reason: "no_transport" };
  const { timeoutMs = 12000, headers = {}, maxBodyBytes = Eigisu_Body_Max_Bytes, stealthAccept = "" } = options;
  const signal = ticket.signal || null;
  try {
    const requestOptions = {
      method: "GET",
      timeout: Math.max(1000, Math.floor(timeoutMs)),
      retries: 0,
      buffer: true,
      maxBodyBytes,
      stealth: "chrome",
      profile: "browser-modern",
      headers: { ...Eigisu_Client_Headers, ...headers }
    };
    if (stealthAccept) requestOptions.stealthAccept = stealthAccept;
    if (ticket.proxy) requestOptions.proxy = ticket.proxy;
    if (signal) requestOptions.signal = signal;
    const response = await hermes.request(url, requestOptions);
    if (!response || response.success !== true) {
      if (signal?.aborted) return { ok: false, code: "aborted", reason: "aborted" };
      return { ok: false, reason: String(response?.error?.code || "request_failed"), status: Number(response?.status) || 0 };
    }
    const status = Number(response.status) || 0;
    if (status === 429) return { ok: false, code: "forbidden", reason: "rate_limited", status };
    if (status >= 400) return { ok: false, reason: `http_${status}`, status };
    const body = Buffer.isBuffer(response.body) ? response.body : Buffer.from(response.body ?? "");
    return { ok: true, status, body, text: body.toString("utf8"), headers: response.headers || {} };
  } catch (err) {
    if (err?.name === "AbortError" || signal?.aborted) return { ok: false, code: "aborted", reason: "aborted" };
    return { ok: false, reason: String(err?.code || err?.message || "request_failed") };
  }
};

const Decode_Image_Browser = async (buffer, ticket = {}, ctx = {}) => {
  const Morpheus = ctx.Morpheus || null;
  if (typeof Morpheus?.withPage !== "function" || !buffer?.length) return null;
  const head = buffer;
  const mime = head[0] === 0xff && head[1] === 0xd8 ? "image/jpeg" : head[0] === 0x89 ? "image/png" : head[0] === 0x52 && head[1] === 0x49 && head[8] === 0x57 && head[9] === 0x45 ? "image/webp" : "";
  if (!mime) return null;
  const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
  try {
    return await Morpheus.withPage(
      async (page) => {
        if (typeof page?.evaluate !== "function") return null;
        const raw = await page
          .evaluate(async (source) => {
            try {
              const image = new Image();
              image.src = source;
              await image.decode();
              const canvas = document.createElement("canvas");
              canvas.width = image.naturalWidth;
              canvas.height = image.naturalHeight;
              const context = canvas.getContext("2d", { willReadFrequently: true });
              if (!context || canvas.width < 8 || canvas.height < 8) return null;
              context.drawImage(image, 0, 0);
              const bytes = context.getImageData(0, 0, canvas.width, canvas.height).data;
              let binary = "";
              for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
              return { width: canvas.width, height: canvas.height, data: btoa(binary) };
            } catch {
              return null;
            }
          }, dataUrl)
          .catch(() => null);
        if (!raw?.data || !raw.width || !raw.height) return null;
        return { width: raw.width, height: raw.height, data: new Uint8ClampedArray(Buffer.from(raw.data, "base64")) };
      },
      ctx.Hades || undefined,
      { priority: ticket.priority || "P3", kind: ticket.kindName || "argus_eigisu_image", deadlineMs: Math.max(5000, Number(ticket.deadlineMs) || 45000), signal: ticket.signal || null, proxy: ticket.proxy }
    );
  } catch {
    return null;
  }
};

const Decode_Image = async (buffer, ticket = {}, ctx = {}) => {
  if (buffer.length >= 4 && buffer.readUInt32BE(0) === Eigisu_Png_Magic) {
    try {
      return Decode_Png(buffer);
    } catch {
      return null;
    }
  }
  return await Decode_Image_Browser(buffer, ticket, ctx);
};

const Verif_Response = (response, loaded = {}, startedAt = Date.now(), provider = "eigisu") => {
  const durationMs = Date.now() - startedAt;
  const base = { engine: "proof", durationMs, provider };
  if (!response?.ok) {
    const code = ["aborted", "forbidden"].includes(response?.code) ? response.code : "failed";
    return {
      ...base,
      ok: false,
      code,
      reason: String(response?.reason || code),
      ...(code === "forbidden" ? { retryAfterMs: Number(response?.retryAfterMs) || 30000 } : {})
    };
  }
  const parsed = Unwrap_Jsonp(response.text);
  const data = parsed?.data && typeof parsed.data === "object" ? parsed.data : null;
  if (!data) return { ...base, ok: false, code: "failed", reason: "verify_bad_response" };
  const result = String(data.result || "").toLowerCase();
  if (result === "success") {
    const seccode = data.seccode && typeof data.seccode === "object" ? data.seccode : {};
    const proof = {
      lot_number: String(seccode.lot_number ?? loaded.lot_number ?? ""),
      [Eigisu_Field.Output]: String(seccode[Eigisu_Field.Output] ?? ""),
      pass_token: String(seccode.pass_token ?? ""),
      gen_time: String(seccode.gen_time ?? "")
    };
    if (!proof.lot_number || !proof[Eigisu_Field.Output] || !proof.pass_token || !proof.gen_time) return { ...base, ok: false, code: "failed", reason: "verify_proof_empty" };
    return { ...base, ok: true, code: "solved", reason: "solved", proof, challengeId: String(seccode[Eigisu_Field.Id] ?? loaded[Eigisu_Field.Id] ?? "") };
  }
  if (result === "continue") return { ...base, ok: false, code: "continue", reason: "verify_continue" };
  if (result === "forbidden") return { ...base, ok: false, code: "forbidden", reason: "verify_forbidden", retryAfterMs: 30000 };
  return { ...base, ok: false, code: "failed", reason: result === "fail" ? "verify_fail" : "verify_unknown" };
};

export async function Solve_Eigisu_Protocol(ticket = {}, ctx = {}) {
  const startedAt = Date.now();
  const { params = {}, deadlineMs = 45000, signal = null } = ticket;
  const challengeId = String(params.challengeId ?? params[Eigisu_Field.Id] ?? ticket.challengeId ?? "").trim();
  if (!challengeId) return { ok: false, code: "unsupported", reason: "challenge_id_missing", engine: "proof", durationMs: 0 };
  if (typeof ctx?.Hermes?.request !== "function") return { ok: false, code: "unsupported", reason: "no_transport", engine: "proof", durationMs: 0 };
  const deadlineAt = startedAt + Math.max(5000, Number(deadlineMs) || 45000);
  const remainingMs = () => Math.max(0, deadlineAt - Date.now());
  const riskType = String(params.riskType ?? params.risk_type ?? ticket.riskType ?? "").trim().toLowerCase();
  const lang = Normalize_Language(params.lang ?? params.language ?? ticket.lang ?? "zh");
  const clientType = String(params.clientType || "web");
  const loadQuery = new URLSearchParams({
    callback: Eigisu_Callback(),
    [Eigisu_Field.Id]: challengeId,
    challenge: String(params.challenge || crypto.randomUUID()),
    client_type: clientType,
    lang
  });
  if (riskType) loadQuery.set("risk_type", riskType);
  const loadedResponse = await Request_Eigisu(`${Eigisu_Api_Base}/load?${loadQuery.toString()}`, { timeoutMs: Math.min(12000, remainingMs()) }, ticket, ctx);
  if (!loadedResponse.ok) {
    const code = ["aborted", "forbidden"].includes(loadedResponse.code) ? loadedResponse.code : "failed";
    const base = { engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu", ok: false, code, reason: String(loadedResponse.reason || "load_failed") };
    if (code === "forbidden") base.retryAfterMs = 30000;
    return base;
  }
  const loadedEnvelope = Unwrap_Jsonp(loadedResponse.text);
  if (!loadedEnvelope || String(loadedEnvelope.status || "").toLowerCase() !== "success" || !loadedEnvelope.data || typeof loadedEnvelope.data !== "object") {
    return { ok: false, code: "failed", reason: "load_bad_response", engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  }
  const data = { ...loadedEnvelope.data, [Eigisu_Field.Id]: challengeId };
  const challengeType = String(data[Eigisu_Field.Type] || "").toLowerCase();
  if (challengeType !== Eigisu_Type.Ai && challengeType !== Eigisu_Type.Slide) {
    return {
      ok: false,
      code: "unsupported",
      reason: `challenge_type_${challengeType || "unknown"}`,
      challengeType: challengeType || "unknown",
      riskType,
      engine: "proof",
      durationMs: Date.now() - startedAt,
      provider: "eigisu"
    };
  }
  const patrol = Eigisu_Patrol_Of(data.static_path, ticket.patrol || params.patrol || null);
  if (!patrol) {
    return { ok: false, code: "unsupported", reason: "patrol_unknown", engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  }
  const lotNumber = String(data.lot_number || "");
  if (!lotNumber) return { ok: false, code: "failed", reason: "load_incomplete", engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  let answer = {};
  let td = "";
  if (challengeType === Eigisu_Type.Slide) {
    const bgPath = String(data.bg || "").replace(/^\/+/, "");
    const slicePath = String(data.slice || "").replace(/^\/+/, "");
    if (!bgPath || !slicePath) return { ok: false, code: "failed", reason: "load_incomplete", engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    const [bgResponse, sliceResponse] = await Promise.all([
      Request_Eigisu(`${Eigisu_Static_Base}/${bgPath}`, { timeoutMs: Math.min(12000, remainingMs()), stealthAccept: "image" }, ticket, ctx),
      Request_Eigisu(`${Eigisu_Static_Base}/${slicePath}`, { timeoutMs: Math.min(12000, remainingMs()), stealthAccept: "image" }, ticket, ctx)
    ]);
    if (!bgResponse.ok || !sliceResponse.ok) {
      const failure = !bgResponse.ok ? bgResponse : sliceResponse;
      const code = ["aborted", "forbidden"].includes(failure.code) ? failure.code : "failed";
      return { ok: false, code, reason: String(failure.reason || "image_failed"), engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    }
    const [background, slice] = await Promise.all([Decode_Image(bgResponse.body, ticket, ctx), Decode_Image(sliceResponse.body, ticket, ctx)]);
    if (!background || !slice) {
      return { ok: false, code: "unsupported", reason: "image_decode_failed", engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    }
    const gap = Find_Gap_Gradient(background, slice, Number(data.ypos) || 0);
    if (!gap) return { ok: false, code: "failed", reason: "gap_not_found", engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    const setLeft = gap.x;
    const built = Build_Slide_Track(setLeft);
    td = Compress_Track(built.track);
    answer = { setLeft, userresponse: setLeft / 1.0059466666666665 + 2, passtime: built.passtime };
    answer.td_sign = crypto.createHmac("sha256", lotNumber).update(td).digest("hex");
  }
  const pow = Generate_Pow(lotNumber, challengeId, data.pow_detail, { deadlineAt, signal });
  if (!pow) return { ok: false, code: "failed", reason: signal?.aborted ? "aborted" : "pow_failed", engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  const payload = {
    ...pow,
    ...Parse_Abo(patrol.abo_key, patrol.abo_val, lotNumber),
    [patrol.lib_key]: patrol.lib_val,
    biht: patrol.biht,
    device_id: "",
    em: Eigisu_Em,
    ep: "123",
    [Eigisu_Brand]: Eigisu_Risk_Word,
    lang,
    lot_number: lotNumber,
    nd: Eigisu_Node_Probe,
    tc: Eigisu_Touch_Probe,
    tz: Eigisu_Timezone,
    cd: Eigisu_Devtools_Probe,
    ce: Generate_Ce(),
    ...answer
  };
  if (data.guard) Object.assign(payload, Eigisu_Guarded);
  const pt = String(data.pt ?? "1");
  const w = Build_W(JSON.stringify(payload), Number(pt));
  if (!w) return { ok: false, code: "unsupported", reason: `pt_${pt}_unsupported`, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  const verifyQuery = new URLSearchParams({
    callback: Eigisu_Callback(),
    [Eigisu_Field.Id]: challengeId,
    client_type: clientType,
    lot_number: lotNumber,
    payload: String(data.payload ?? ""),
    process_token: String(data.process_token ?? ""),
    payload_protocol: String(data.payload_protocol ?? 1),
    pt,
    w
  });
  if (riskType) verifyQuery.set("risk_type", riskType);
  if (td) verifyQuery.set("td", td);
  const verifyResponse = await Request_Eigisu(`${Eigisu_Api_Base}/verify?${verifyQuery.toString()}`, { timeoutMs: Math.min(15000, Math.max(1000, remainingMs())) }, ticket, ctx);
  return Verif_Response(verifyResponse, data, startedAt, "eigisu");
}

export default { Solve_Eigisu_Protocol, Normalize_Language, Eigisu_Patrol_Of, Unwrap_Jsonp, Decode_Png, Find_Gap_Gradient, Compress_Track, Parse_Abo, Generate_Pow, Generate_Ce, Build_Slide_Track, Build_W };
