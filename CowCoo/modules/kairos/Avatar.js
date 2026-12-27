import { Avatar_Url_Of, Avatar_Url_From_Id } from "./Profile.js";

const Avatar_Default_Max_Bytes = 512 * 1024;
const Avatar_Default_Timeout_Ms = 5000;
const Avatar_Default_TTL_S = 1296000;
const Avatar_Mime_List = [
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/gif", bytes: [0x47, 0x49, 0x46] },
  { mime: "image/webp", bytes: [0x52, 0x49, 0x46, 0x46] }
];

const Avatar_Mime_Of = (bytes) => {
  if (!bytes || bytes.length < 4) return "";
  const matched = Avatar_Mime_List.find((item) => item.bytes.every((value, offset) => bytes[offset] === value));
  return matched ? matched.mime : "";
};

const Fetch_Avatar_Image = async (url = "", options = {}) => {
  const { Hermes = null, timeoutMs = Avatar_Default_Timeout_Ms, maxBytes = Avatar_Default_Max_Bytes, signal = null } = options;
  const target = String(url ?? "").trim();
  if (!target || typeof Hermes?.request !== "function") return null;
  const cap = Math.max(1024, Number(maxBytes) || Avatar_Default_Max_Bytes);
  try {
    const result = await Hermes.request(target, {
      method: "GET",
      timeout: Math.max(1000, Number(timeoutMs) || Avatar_Default_Timeout_Ms),
      max_body_bytes: cap + 1024,
      buffer: true,
      retries: 0,
      signal
    });
    if (!result?.success) return null;
    const status = Number(result.status) || 0;
    if (status && (status < 200 || status >= 300)) return null;
    const bytes = Buffer.isBuffer(result.body) ? result.body : Buffer.from(result.body ?? []);
    if (bytes.length === 0 || bytes.length > cap) return null;
    const mime = Avatar_Mime_Of(bytes);
    if (!mime) return null;
    return { mime, bytes };
  } catch {
    return null;
  }
};

const Ensure_Profile_Avatars = async (profile = {}, options = {}) => {
  const { deck = null, Hermes = null, signal = null, force = false, ttlS = Avatar_Default_TTL_S, timeoutMs = Avatar_Default_Timeout_Ms, maxBytes = Avatar_Default_Max_Bytes } = options;
  if (!deck || typeof deck.Avatar_Get !== "function" || typeof deck.Avatar_Save !== "function") return 0;
  const managerList = Array.isArray(profile?.manager) ? profile.manager.slice(0, 5) : [];
  if (managerList.length === 0) return 0;
  const now = Date.now();
  const ttlMs = Math.max(60, Number(ttlS) || Avatar_Default_TTL_S) * 1000;
  let fetched = 0;
  await Promise.allSettled(
    managerList.map(async (manager) => {
      const id = String(manager?.id ?? "").trim();
      if (!id) return;
      const existing = await deck.Avatar_Get(id);
      if (!force && existing?.bytes?.length && Number(existing.expiresAt) > now) return;
      const candidate = Avatar_Url_Of(manager?.avatarUrl);
      const url = /^https?:\/\//i.test(candidate) ? candidate : Avatar_Url_From_Id(id);
      if (!url) return;
      const image = await Fetch_Avatar_Image(url, { Hermes, timeoutMs, maxBytes, signal });
      if (!image) return;
      const saved = await deck.Avatar_Save(id, { url, mime: image.mime, bytes: image.bytes, fetched_at: now, expires_at: now + ttlMs });
      if (saved) fetched += 1;
    })
  );
  return fetched;
};

const Attach_Profile_Avatars = async (profile = {}, options = {}) => {
  const { deck = null } = options;
  const managerList = Array.isArray(profile?.manager) ? profile.manager : [];
  if (!deck || typeof deck.Avatar_Get !== "function" || managerList.length === 0) return profile;
  const nextList = await Promise.all(
    managerList.map(async (manager) => {
      const id = String(manager?.id ?? "").trim();
      if (!id) return { ...manager, avatarDataUrl: "" };
      const row = await deck.Avatar_Get(id);
      const bytes = row?.bytes?.length ? row.bytes : null;
      const avatarDataUrl = bytes && row.mime ? "data:" + row.mime + ";base64," + bytes.toString("base64") : "";
      return { ...manager, avatarDataUrl };
    })
  );
  return { ...profile, manager: nextList };
};

export { Fetch_Avatar_Image, Ensure_Profile_Avatars, Attach_Profile_Avatars };
export default { Fetch_Avatar_Image, Ensure_Profile_Avatars, Attach_Profile_Avatars };
