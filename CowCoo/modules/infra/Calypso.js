const Calypso_Key_Bytes = Buffer.from("CwClp#7vN4qR9!xM2zL8pT", "utf8");
const Calypso_Magic_Mask = 0xa7;
const Calypso_Default_Seed = 0x5d;
const Calypso_Mix_Seed = 0x6d2b79f5;
const Calypso_Cache_Max = 1024;
const Calypso_Cache_Map = new Map();

function Next_Word(stateRef) {
  let word = stateRef.value >>> 0;
  word ^= word << 13;
  word ^= word >>> 17;
  word ^= word << 5;
  stateRef.value = (word >>> 0) || 1;
  return stateRef.value;
}

function Init_State(seedByte, length) {
  const mixed = (((seedByte + 1) * 0x9e3779b1) ^ (length * 0x85ebca6b) ^ Calypso_Mix_Seed) >>> 0;
  return { value: mixed || 1 };
}

function Build_Mask_And_Perm(length, seedByte) {
  const stateRef = Init_State(seedByte, length);
  const keyLen = Calypso_Key_Bytes.length;
  const masks = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    const step = Next_Word(stateRef) & 0xff;
    masks[i] = (step ^ Calypso_Key_Bytes[(i + seedByte) % keyLen]) & 0xff;
  }
  const perm = new Int32Array(length);
  for (let i = 0; i < length; i++) perm[i] = i;
  for (let i = length - 1; i > 0; i--) {
    const j = Next_Word(stateRef) % (i + 1);
    const swap = perm[i];
    perm[i] = perm[j];
    perm[j] = swap;
  }
  return { masks, perm };
}

function Split_Shards(token, parts) {
  const count = Math.max(1, Math.min(parts, Math.floor(token.length / 2)));
  if (count <= 1) return [token];
  const shards = [];
  const step = Math.ceil(token.length / count);
  for (let i = 0; i < token.length; i += step) {
    shards.push(token.slice(i, i + step));
  }
  return shards;
}

export function Seal_Text(plainText, seed = Calypso_Default_Seed) {
  const text = String(plainText ?? "");
  if (!text) return "";
  const src = Buffer.from(text, "utf8");
  const len = src.length;
  const seedByte = Number(seed) & 0xff;
  const { masks, perm } = Build_Mask_And_Perm(len, seedByte);
  const out = Buffer.allocUnsafe(len + 2);
  out[0] = seedByte;
  out[1] = (seedByte ^ Calypso_Magic_Mask) & 0xff;
  for (let i = 0; i < len; i++) {
    const xored = src[i] ^ masks[i];
    const rot = (i + seedByte) % 7 + 1;
    out[2 + perm[i]] = ((xored << rot) | (xored >>> (8 - rot))) & 0xff;
  }
  const token = out.toString("base64url");
  return Split_Shards(token, len >= 14 ? 3 : 2);
}

export function Unseal_Text(sealed) {
  const token = Array.isArray(sealed) ? sealed.join("") : String(sealed ?? "");
  if (!token) return "";
  const hit = Calypso_Cache_Map.get(token);
  if (hit !== undefined) return hit;
  let raw;
  try {
    raw = Buffer.from(token, "base64url");
  } catch {
    return "";
  }
  if (raw.length < 2) return "";
  const seedByte = raw[0];
  if (raw[1] !== ((seedByte ^ Calypso_Magic_Mask) & 0xff)) return "";
  const len = raw.length - 2;
  if (len === 0) return "";
  const { masks, perm } = Build_Mask_And_Perm(len, seedByte);
  const plain = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i++) {
    const byteVal = raw[2 + perm[i]];
    const rot = (i + seedByte) % 7 + 1;
    const unrot = ((byteVal >>> rot) | (byteVal << (8 - rot))) & 0xff;
    plain[i] = unrot ^ masks[i];
  }
  const result = plain.toString("utf8");
  if (Calypso_Cache_Map.size >= Calypso_Cache_Max) {
    const firstKey = Calypso_Cache_Map.keys().next().value;
    if (firstKey !== undefined) Calypso_Cache_Map.delete(firstKey);
  }
  Calypso_Cache_Map.set(token, result);
  return result;
}

export function Unseal_List(sealedList = []) {
  return (Array.isArray(sealedList) ? sealedList : []).map((item) => Unseal_Text(item));
}

export function Unseal_Map(sealedMap = {}) {
  const result = {};
  for (const [key, value] of Object.entries(sealedMap || {})) {
    result[key] = Unseal_Text(value);
  }
  return result;
}

export default { Seal_Text, Unseal_Text, Unseal_List, Unseal_Map };
