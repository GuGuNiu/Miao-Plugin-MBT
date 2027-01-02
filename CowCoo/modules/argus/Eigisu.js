import crypto from "node:crypto";
import zlib from "node:zlib";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Unseal_Text } from "../infra/Calypso.js";
import { Build_Board_Track, Build_Slide_Track } from "./Track.js";
import { Detect_Image_Mime, Find_Alpha_Bounds, Find_Gap_Gradient, Find_Gap_Template, Gap_Confidence_Threshold, Gap_Y_Tolerance_Max } from "./Pic.js";
import { Read_Board_Matrix, Solve_Match_Board, Solve_Winlinze_Board } from "./Board.js";
import { Identity_Headers, Identity_Profile_Map, Resolve_Identity } from "./Identity.js";
import { Evidence_Level } from "./Evidence.js";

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

const Eigisu_Patrol_File = fileURLToPath(new URL("../../data/Argus_Patrol.json", import.meta.url));
let Eigisu_Config_Table = null;

export function Parse_Patrol_Envelope(raw = null) {
  const entries = raw && typeof raw === "object" && raw.version === 1 && raw.entries && typeof raw.entries === "object" ? raw.entries : {};
  const table = {};
  for (const [key, entry] of Object.entries(entries)) {
    const patrol = Normalize_Patrol(entry);
    if (key && patrol) table[String(key)] = patrol;
  }
  return table;
}

const Load_Config_Table = () => {
  if (Eigisu_Config_Table) return Eigisu_Config_Table;
  try {
    Eigisu_Config_Table = Parse_Patrol_Envelope(JSON.parse(readFileSync(Eigisu_Patrol_File, "utf8")));
  } catch {
    Eigisu_Config_Table = {};
  }
  return Eigisu_Config_Table;
};

const Eigisu_Em = Object.freeze({ cp: 0, ek: "11", nt: 0, ph: 0, sc: 0, si: 0, wd: 1 });
const Eigisu_Guarded = Object.freeze({ roe: Object.freeze({ aup: "3", sep: "3", egp: "3", auh: "3", rew: "3", snh: "3", res: "3", cdc: "3" }) });
const Eigisu_Node_Probe = Object.freeze([0, 0, 0, 0, 0, 0, 0]);
const Eigisu_Touch_Probe = Object.freeze({ mtp: 0, te: false, ts: false });
const Eigisu_Devtools_Probe = Object.freeze([0, 0, 0]);
const Eigisu_Timezone = Object.freeze({ name: "Asia/Shanghai", offset: 480 });
const Eigisu_PoW_Threshold = Object.freeze({ 0: "f", 1: "7", 2: "3", 3: "1" });
const Eigisu_Hash_Map = Object.freeze({ md5: "md5", sha1: "sha1", sha256: "sha256" });
const Eigisu_Client_Headers = Object.freeze({ Accept: "*/*", "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Dest": "script" });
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
const Pick_One = (list) => list[Math.floor(Math.random() * list.length)];

const Normalize_Patrol = (entry) => {
  if (!entry || typeof entry !== "object") return null;
  const biht = String(entry.biht ?? "");
  const libKey = String(entry.lib_key ?? entry.libKey ?? "");
  const libVal = String(entry.lib_val ?? entry.libVal ?? "");
  const aboKey = String(entry.abo_key ?? entry.aboKey ?? "");
  const aboVal = String(entry.abo_val ?? entry.aboVal ?? "");
  if (!biht || !libKey || !libVal || !aboKey || !aboVal) return null;
  return { biht, lib_key: libKey, lib_val: libVal, abo_key: aboKey, abo_val: aboVal };
};

export function Eigisu_Patrol_Of(staticPath = "", override = null) {
  const custom = Normalize_Patrol(override);
  if (custom) return custom;
  const key = String(staticPath || "").trim().replace(Eigisu_Static_Strip_Pat, "");
  return Normalize_Patrol(Load_Config_Table()[key]);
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

export function Generate_Ce(identity = null) {
  const profile = identity?.profile || Identity_Profile_Map.windows;
  return {
    v: 1,
    g1: Pick_One(profile.cores),
    g2: Pick_One(profile.memories),
    g3: Pick_One(profile.screens),
    g8: profile.g8,
    g17: { v5: Pick_One(profile.gpus) },
    s: { g1: 0, g2: 0, g3: 0, g8: 0, g17: 0 }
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
  const mime = Detect_Image_Mime(buffer);
  if (!mime) return null;
  const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
  try {
    return await Morpheus.withPage(
      async (page) => {
        if (typeof page?.evaluate !== "function") return null;
        const raw = await page
          .evaluate(async (source) => {
            try {
              const decodeFastOrDom = async () => {
                if (typeof createImageBitmap === "function" && typeof OffscreenCanvas === "function" && typeof fetch === "function") {
                  try {
                    const res = await fetch(source);
                    const blob = await res.blob();
                    const bitmap = await createImageBitmap(blob);
                    try {
                      if (bitmap.width < 8 || bitmap.height < 8) return null;
                      const offscreen = new OffscreenCanvas(bitmap.width, bitmap.height);
                      const offCtx = offscreen.getContext("2d", { willReadFrequently: true });
                      if (offCtx) {
                        offCtx.drawImage(bitmap, 0, 0);
                        return { width: offscreen.width, height: offscreen.height, bytes: offCtx.getImageData(0, 0, offscreen.width, offscreen.height).data };
                      }
                    } finally {
                      bitmap.close?.();
                    }
                  } catch {}
                }
                const image = new Image();
                image.src = source;
                await image.decode();
                const canvas = document.createElement("canvas");
                canvas.width = image.naturalWidth;
                canvas.height = image.naturalHeight;
                const context = canvas.getContext("2d", { willReadFrequently: true });
                if (!context || canvas.width < 8 || canvas.height < 8) return null;
                context.drawImage(image, 0, 0);
                return { width: canvas.width, height: canvas.height, bytes: context.getImageData(0, 0, canvas.width, canvas.height).data };
              };
              const decoded = await decodeFastOrDom();
              if (!decoded?.bytes || decoded.width < 8 || decoded.height < 8) return null;
              const bytes = decoded.bytes;
              let binary = "";
              for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
              return { width: decoded.width, height: decoded.height, data: btoa(binary) };
            } catch {
              return null;
            }
          }, dataUrl)
          .catch(() => null);
        if (!raw?.data || !raw.width || !raw.height) return null;
        return { width: raw.width, height: raw.height, data: new Uint8ClampedArray(Buffer.from(raw.data, "base64")) };
      },
      ctx.Hades || undefined,
      {
        lane: "argus-utility",
        isolation: "warm-page",
        netGuard: false,
        priority: ticket.priority || "P3",
        kind: ticket.kindName || "argus_eigisu_image",
        deadlineMs: Math.max(5000, Number(ticket.deadlineMs) || 45000),
        signal: ticket.signal || null,
        proxy: ticket.proxy
      }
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

const Eigisu_Api_Error_Map = Object.freeze({
  "-50001": "api_risk_type_invalid",
  "-50002": "api_param_decrypt_failed",
  "-50004": "api_jsonp_callback_invalid",
  "-50302": "api_lot_missing",
  "-50303": "api_lot_invalid"
});

const Eigisu_Api_Error = (parsed = null, fallback = "bad_response") => {
  const raw = parsed?.code ?? parsed?.data?.code ?? "";
  const code = String(raw ?? "").trim();
  const reason = Eigisu_Api_Error_Map[code] || "";
  const apiCode = code && Number.isFinite(Number(code)) ? Number(code) : 0;
  return { reason: reason || fallback, apiCode };
};

export const Eigisu_Protocol_Type_Map = Object.freeze({
  [Eigisu_Type.Ai]: "ai",
  [Eigisu_Type.Slide]: "slide",
  [Eigisu_Type.Match]: "match",
  [Eigisu_Type.Winlinze]: "winlinze"
});

export const Eigisu_Board_Type_Map = Object.freeze({
  match: Object.freeze({ size: 3, solve: Solve_Match_Board }),
  winlinze: Object.freeze({ size: 5, solve: Solve_Winlinze_Board })
});

const Eigisu_Arbitrate_Gap = async (ctx = {}, ticket = {}, backgroundBuffer = null, background = null, slice = null, gap = null) => {
  if (typeof ctx?.Confirm_Gap !== "function" || !gap || !background || !slice || !backgroundBuffer?.length) return null;
  if (Number(gap.confidence) >= Gap_Confidence_Threshold) return null;
  const bounds = Find_Alpha_Bounds(slice);
  const gapWidth = Math.max(1, Number(bounds?.width) || slice.width);
  const gapHeight = Math.max(1, Number(bounds?.height) || slice.height);
  const mime = Detect_Image_Mime(backgroundBuffer) || "image/png";
  const image = `data:${mime};base64,${backgroundBuffer.toString("base64")}`;
  const candidate = {
    x: Math.min(1, Math.max(0, (Number(gap.x) + gapWidth / 2) / background.width)),
    y: Math.min(1, Math.max(0, (Number(gap.y) + gapHeight / 2) / background.height))
  };
  let confirmed = null;
  try {
    confirmed = await ctx.Confirm_Gap({
      image,
      candidate,
      gapRatio: gapWidth / background.width,
      signal: ticket.signal || null,
      timeoutMs: Math.max(1000, Math.min(15000, Number(ticket.deadlineMs) || 15000)),
      Hades: ctx.Hades || null
    });
  } catch {
    confirmed = null;
  }
  if (!confirmed?.ok || !confirmed.point) return null;
  if (Number(confirmed.confidence) < Gap_Confidence_Threshold) return null;
  const centerX = Number(confirmed.point.x) * background.width;
  const left = Math.round(centerX - gapWidth / 2);
  return {
    ...gap,
    x: Math.max(0, Math.min(background.width - slice.width, left)),
    confidence: Math.max(0, Math.min(1, Number(confirmed.confidence))),
    method: "visual_gap",
    arbitrated: true
  };
};

const Verif_Response = (response, loaded = {}, startedAt = Date.now(), provider = "eigisu") => {
  const durationMs = Date.now() - startedAt;
  const challengeType = String(loaded?.[Eigisu_Field.Type] || "").toLowerCase();
  const base = { engine: "proof", durationMs, provider, ...(challengeType ? { challengeType } : {}) };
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
  if (!data) {
    const errorInfo = Eigisu_Api_Error(parsed, "verify_bad_response");
    return { ...base, ok: false, code: "failed", reason: errorInfo.reason, ...(errorInfo.apiCode ? { apiCode: errorInfo.apiCode } : {}) };
  }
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
    return { ...base, ok: true, code: "solved", reason: "solved", proof, challengeId: String(seccode[Eigisu_Field.Id] ?? loaded[Eigisu_Field.Id] ?? ""), evidence: Evidence_Level.Live_Pass };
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
  const identity = Resolve_Identity({ userAgent: ticket.userAgent || params.userAgent || ctx.userAgent || "", platform: ticket.platform || params.platform || "" });
  const identityHeaders = Identity_Headers(identity, {});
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
  const loadedResponse = await Request_Eigisu(`${Eigisu_Api_Base}/load?${loadQuery.toString()}`, { timeoutMs: Math.min(12000, remainingMs()), headers: identityHeaders }, ticket, ctx);
  if (!loadedResponse.ok) {
    const code = ["aborted", "forbidden"].includes(loadedResponse.code) ? loadedResponse.code : "failed";
    const base = { engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu", ok: false, code, reason: String(loadedResponse.reason || "load_failed") };
    if (code === "forbidden") base.retryAfterMs = 30000;
    return base;
  }
  const loadedEnvelope = Unwrap_Jsonp(loadedResponse.text);
  if (!loadedEnvelope || String(loadedEnvelope.status || "").toLowerCase() !== "success" || !loadedEnvelope.data || typeof loadedEnvelope.data !== "object") {
    const errorInfo = Eigisu_Api_Error(loadedEnvelope, "load_bad_response");
    return { ok: false, code: "failed", reason: errorInfo.reason, ...(errorInfo.apiCode ? { apiCode: errorInfo.apiCode } : {}), engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  }
  const data = { ...loadedEnvelope.data, [Eigisu_Field.Id]: challengeId };
  const challengeType = String(data[Eigisu_Field.Type] || "").toLowerCase();
  const protocolKind = Eigisu_Protocol_Type_Map[challengeType] || "";
  if (!protocolKind) {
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
    return { ok: false, code: "unsupported", reason: "patrol_unknown", challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  }
  const lotNumber = String(data.lot_number || "");
  if (!lotNumber) return { ok: false, code: "failed", reason: "load_incomplete", challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
  let answer = {};
  let td = "";
  if (protocolKind === "slide") {
    const bgPath = String(data.bg || "").replace(/^\/+/, "");
    const slicePath = String(data.slice || "").replace(/^\/+/, "");
    if (!bgPath || !slicePath) return { ok: false, code: "failed", reason: "load_incomplete", challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    const [bgResponse, sliceResponse] = await Promise.all([
      Request_Eigisu(`${Eigisu_Static_Base}/${bgPath}`, { timeoutMs: Math.min(12000, remainingMs()), stealthAccept: "image", headers: identityHeaders }, ticket, ctx),
      Request_Eigisu(`${Eigisu_Static_Base}/${slicePath}`, { timeoutMs: Math.min(12000, remainingMs()), stealthAccept: "image", headers: identityHeaders }, ticket, ctx)
    ]);
    if (!bgResponse.ok || !sliceResponse.ok) {
      const failure = !bgResponse.ok ? bgResponse : sliceResponse;
      const code = ["aborted", "forbidden"].includes(failure.code) ? failure.code : "failed";
      return { ok: false, code, reason: String(failure.reason || "image_failed"), challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    }
    const [background, slice] = await Promise.all([Decode_Image(bgResponse.body, ticket, ctx), Decode_Image(sliceResponse.body, ticket, ctx)]);
    if (!background || !slice) {
      return { ok: false, code: "unsupported", reason: "image_decode_failed", challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    }
    const algo = ticket.algo ?? ctx.algo;
    const ypos = Number(data.ypos) || 0;
    let gap = Find_Gap_Gradient(background, slice, ypos, algo ? { algo } : {});
    if (!gap || gap.confidence < Gap_Confidence_Threshold) {
      const templateGap = Find_Gap_Template(background, slice, {
        minY: Math.max(0, ypos - Gap_Y_Tolerance_Max),
        maxY: ypos > 0 ? ypos + Gap_Y_Tolerance_Max : background.height - slice.height,
        ...(algo ? { algo } : {})
      });
      if (templateGap && (!gap || templateGap.confidence > gap.confidence)) gap = templateGap;
    }
    if (!gap) return { ok: false, code: "failed", reason: "gap_not_found", challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    const arbitrated = await Eigisu_Arbitrate_Gap(ctx, ticket, bgResponse.body, background, slice, gap);
    if (arbitrated) gap = arbitrated;
    const setLeft = gap.x;
    const built = Build_Slide_Track(setLeft);
    td = Compress_Track(built.track);
    answer = { setLeft, userresponse: setLeft / 1.0059466666666665 + 2, passtime: built.passtime };
    answer.td_sign = crypto.createHmac("sha256", lotNumber).update(td).digest("hex");
  } else if (protocolKind === "match" || protocolKind === "winlinze") {
    const boardSpec = Eigisu_Board_Type_Map[protocolKind];
    const read = Read_Board_Matrix(data, boardSpec.size);
    if (!read.ok) {
      return { ok: false, code: "failed", reason: read.reason, challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    }
    const solvedBoard = boardSpec.solve(read.matrix);
    if (!solvedBoard) {
      return { ok: false, code: "failed", reason: "board_unsolved", challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
    }
    const built = Build_Board_Track(protocolKind, solvedBoard.cells);
    td = Compress_Track(built.track);
    answer = { userresponse: solvedBoard.cells, passtime: built.passtime };
    answer.td_sign = crypto.createHmac("sha256", lotNumber).update(td).digest("hex");
  }
  const pow = Generate_Pow(lotNumber, challengeId, data.pow_detail, { deadlineAt, signal });
  if (!pow) return { ok: false, code: "failed", reason: signal?.aborted ? "aborted" : "pow_failed", challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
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
    ce: Generate_Ce(identity),
    ...answer
  };
  if (data.guard) Object.assign(payload, Eigisu_Guarded);
  const pt = String(data.pt ?? "1");
  const w = Build_W(JSON.stringify(payload), Number(pt));
  if (!w) return { ok: false, code: "unsupported", reason: `pt_${pt}_unsupported`, challengeType, engine: "proof", durationMs: Date.now() - startedAt, provider: "eigisu" };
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
  const verifyResponse = await Request_Eigisu(`${Eigisu_Api_Base}/verify?${verifyQuery.toString()}`, { timeoutMs: Math.min(15000, Math.max(1000, remainingMs())), headers: identityHeaders }, ticket, ctx);
  return Verif_Response(verifyResponse, data, startedAt, "eigisu");
}

export default { Solve_Eigisu_Protocol, Normalize_Language, Eigisu_Patrol_Of, Unwrap_Jsonp, Decode_Png, Compress_Track, Parse_Abo, Generate_Pow, Generate_Ce, Build_W };
