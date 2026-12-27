import { Resolve_Hades } from "../infra/Hades.js";
import { Request_With_Mirror, isGithubHost } from "./MirrorRouter.js";

const Max_Images_Count = 4;
const Max_Image_Bytes = 3 * 1024 * 1024;
const Max_Avatar_Bytes = 512 * 1024;
const Fetch_Timeout_Ms = 5000;
const Avatar_Cache_Ttl_Ms = 30 * 60 * 1000;
const Avatar_Cache_Limit = 200;
const Avatar_Cache_Map = new Map();

const Image_Magic_List = [
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/gif", bytes: [0x47, 0x49, 0x46] },
  { mime: "image/webp", bytes: [0x52, 0x49, 0x46, 0x46] }
];

function Detect_Image_Mime(buffer = null) {
  if (!buffer || buffer.length < 4) {
    return "";
  }
  const matched = Image_Magic_List.find((entry) => entry.bytes.every((value, offset) => buffer[offset] === value));
  if (matched) {
    return matched.mime;
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand === "avif" || brand === "avis" || brand === "mif1" || brand === "heic") {
      return "image/avif";
    }
  }
  const head = buffer.subarray(0, 128).toString("utf8").trimStart().toLowerCase();
  return head.startsWith("<svg") || head.startsWith("<?xml") ? "image/svg+xml" : "";
}

function Resolve_Mime_Type(url = "", buffer = null) {
  const detected = Detect_Image_Mime(buffer);
  if (detected) {
    return detected;
  }

  const clean = url.split("?")[0].toLowerCase();
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".jpg") || clean.endsWith(".jpeg")) return "image/jpeg";
  if (clean.endsWith(".gif")) return "image/gif";
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".avif")) return "image/avif";
  if (clean.endsWith(".svg")) return "image/svg+xml";
  return "image/png";
}

async function Fetch_Single_Image(imageUrl, options = {}) {
  const {
    Hermes = null,
    DFC = null,
    PoseidonSpear = null,
    Proteus = null,
    Morpheus = null,
    Hades: HadesInjected = null,
    timeoutMs = Fetch_Timeout_Ms,
    maxBytes = Max_Image_Bytes,
    requireImage = false,
    signal = null
  } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  if (!Hermes?.request || signal?.aborted) return null;
  try {
    const useRouter = Boolean((DFC?.F2Pool?.length > 0 && isGithubHost(imageUrl)) || Morpheus?.withPage);
    const res = useRouter
      ? await Request_With_Mirror(imageUrl, {
          Hermes,
          DFC,
          PoseidonSpear,
          Proteus,
          Morpheus,
          Hades,
          timeoutMs,
          buffer: true,
          maxBodyBytes: maxBytes + 1024,
          stealth: "",
          profile: "",
          requireRawCap: true,
          signal
        })
      : await Hermes.request(imageUrl, {
          timeout: timeoutMs,
          buffer: true,
          max_body_bytes: maxBytes + 1024,
          retries: requireImage ? 1 : 0,
          signal
        });
    const isOk = useRouter ? Boolean(res?.ok && res.body) : Boolean(res?.success && res.status >= 200 && res.status < 300 && res.body);
    if (!isOk) return null;
    const buf = Buffer.isBuffer(res.body) ? res.body : Buffer.from(res.body);
    if (buf.length > maxBytes || (requireImage && !Detect_Image_Mime(buf))) return null;
    const mime = Resolve_Mime_Type(imageUrl, buf);
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch (err) {
    Hades?.D?.(`配图拉取失败: ${err?.message ?? err}`);
    return null;
  }
}

export async function Hydrate_Release_Images(rawUrls = [], options = {}) {
  const list = Array.isArray(rawUrls) ? rawUrls.filter(Boolean) : [];
  if (!list.length) {
    return { hasMedia: false, heroImage: null, gallery: [], overflowCount: 0 };
  }

  const targets = list.slice(0, Max_Images_Count);
  const overflowCount = Math.max(0, list.length - Max_Images_Count);

  const downloaded = await Promise.allSettled(
    targets.map((url) => Fetch_Single_Image(url, options))
  );

  const base64List = downloaded
    .map((result, index) => (result.status === "fulfilled" && result.value ? { base64: result.value, originalUrl: targets[index] } : null))
    .filter(Boolean);

  if (!base64List.length) {
    return { hasMedia: false, heroImage: null, gallery: [], overflowCount: 0 };
  }

  const heroImage = base64List[0];
  const gallery = base64List.slice(1);

  return {
    hasMedia: true,
    heroImage,
    gallery,
    overflowCount
  };
}

export async function Hydrate_Avatar_Image(imageUrl = "", options = {}) {
  if (!imageUrl) {
    return null;
  }
  const now = Date.now();
  const cached = Avatar_Cache_Map.get(imageUrl);
  if (cached && cached.expiresAt > now) {
    return { base64: cached.base64, originalUrl: imageUrl };
  }
  const base64 = await Fetch_Single_Image(imageUrl, { ...options, maxBytes: Max_Avatar_Bytes, requireImage: true });
  if (!base64) {
    return null;
  }
  if (Avatar_Cache_Map.size >= Avatar_Cache_Limit) {
    const oldestKey = Avatar_Cache_Map.keys().next().value;
    if (oldestKey) Avatar_Cache_Map.delete(oldestKey);
  }
  Avatar_Cache_Map.set(imageUrl, { base64, expiresAt: now + Avatar_Cache_Ttl_Ms });
  return { base64, originalUrl: imageUrl };
}

export default {
  Resolve_Mime_Type,
  Hydrate_Release_Images,
  Hydrate_Avatar_Image
};
