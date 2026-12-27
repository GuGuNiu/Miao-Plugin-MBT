import crypto from "node:crypto";
import { Unseal_Text } from "../infra/Calypso.js";

const Salt_App_DS1 = Unseal_Text(["MZaFURNgUkHIFquB", "GoxDKhkDEKzSruTQ", "ZFxcEv6NpOw3GQ"]);
const Salt_App_DS2 = Unseal_Text(["MpVcZwQq7A4LuVtc", "pj6cO3a-Vhk-huku", "OmULWWXFt6KBUQ"]);
const Salt_Web_DS1 = Unseal_Text(["M5SMLXCIX0d3O6oO", "TNGQOX_SseE9iQen", "2Rvw7cNCTv1xpA"]);
const Salt_Bbs_DS2 = Unseal_Text(["NJNqhq3zJsDJr5Ke", "JHM8RUcm7Bpf4BoM", "aDIm0f1Hlfwiiw"]);
const Salt_Passport_Prod = Unseal_Text(["NZL3UwBsySpuSSI5", "P1cRXSB1fPV_H0Br", "KhI_YWUxuuZHPw"]);
const Salt_Passport_Dev = Unseal_Text(["NpFCI6v_438SWprf", "KvELeXSu6PIVcs9Y", "pmH9pL-FVDSiTA"]);
const Salt_Legacy_DS1 = Unseal_Text(["N5A6yOIOIV5Ycyu1", "8sKUlYN106Zds7Hn", "QWxDHzZDC0Hsnw"]);
const Salt_Legacy_DS2 = Unseal_Text(["OJ8QtmwbytjAZcR3", "K7i32nc_tFBzWgVF", "2SORFQ7RlnJ1UQ"]);
const Salt_Legacy_Web = Unseal_Text(["OZ5QKaX5NW5tVLKB", "nG4p8eEX1y3YHx0X", "SpZAXAax856srw"]);
const Version_Current = Unseal_Text(["Op148v", "nlN9Dk"]);
const Version_Legacy = Unseal_Text(["O5wiIk", "7qCe8"]);

const Salt_App_DS1_Latest = Unseal_Text(["H7gHEd5145sw_Qbe","sGo4Kw_zA6odPEI9","Xe7Pmvzs4GmKnQ"]);
const Salt_Web_DS1_Latest = Unseal_Text(["IIfWKeO341ShzIl8","uiON9nm6v8odKS77","POWN02fOjKlqDw"]);
const Version_Latest = Unseal_Text(["IYb4PE","gLDXZ2"]);
const Passport_App_Id = Unseal_Text(["IoWhUf3Icx","puf_lofyg"]);

const Client_Type_Map = Object.freeze({ "2": "app", "4": "web", "5": "web" });
const DS1_Charset = "0123456789abcdefghijklmnop";
const Passport_Charset = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const DS2_Random_Min = 100001;
const DS2_Random_Max = 200000;

export const Salt_Tier_List = Object.freeze([
  Object.freeze({
    version: Version_Legacy,
    app: Object.freeze({ clientType: "2", version: Version_Legacy, saltVersion: Version_Legacy, ds1Salt: Salt_Legacy_DS1, ds2Salt: Salt_Legacy_DS2 }),
    web: Object.freeze({ clientType: "5", version: Version_Legacy, saltVersion: Version_Legacy, ds1Salt: Salt_Legacy_Web, ds2Salt: Salt_Bbs_DS2 })
  }),
  Object.freeze({
    version: Version_Current,
    app: Object.freeze({ clientType: "2", version: Version_Current, saltVersion: Version_Current, ds1Salt: Salt_App_DS1, ds2Salt: Salt_App_DS2 }),
    web: Object.freeze({ clientType: "5", version: Version_Current, saltVersion: Version_Current, ds1Salt: Salt_Web_DS1, ds2Salt: Salt_Bbs_DS2 })
  }),
  Object.freeze({
    version: Version_Latest,
    app: Object.freeze({ clientType: "2", version: Version_Latest, saltVersion: Version_Latest, ds1Salt: Salt_App_DS1_Latest, ds2Salt: Salt_App_DS2 }),
    web: Object.freeze({ clientType: "5", version: Version_Latest, saltVersion: Version_Latest, ds1Salt: Salt_Web_DS1_Latest, ds2Salt: Salt_Bbs_DS2 })
  })
]);

const Latest_Tier = Salt_Tier_List[Salt_Tier_List.length - 1];
const Legacy_Tier = Salt_Tier_List[0];

export const Profile_Map = Object.freeze({
  app: Latest_Tier.app,
  web: Latest_Tier.web,
  passport: Object.freeze({ clientType: "2", version: Version_Latest, saltVersion: Version_Latest, ds1Salt: null, ds2Salt: Salt_Passport_Prod }),
  passport_dev: Object.freeze({ clientType: "2", version: Version_Latest, saltVersion: Version_Latest, ds1Salt: null, ds2Salt: Salt_Passport_Dev }),
  legacy_app: Legacy_Tier.app,
  legacy_web: Legacy_Tier.web
});

export { Version_Latest, Passport_App_Id };

function Hash_MD5(text) {
  return crypto.createHash("md5").update(text, "utf8").digest("hex");
}

function Parse_Version(version) {
  const text = String(version ?? "").trim();
  if (!/^\d+(\.\d+){1,2}$/.test(text)) throw new Error("应用版本号格式无效");
  return text.split(".").map((part) => Number.parseInt(part, 10));
}

function Compare_Version(left, right) {
  const leftParts = Parse_Version(left);
  const rightParts = Parse_Version(right);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const leftValue = leftParts[index] ?? 0;
    const rightValue = rightParts[index] ?? 0;
    if (leftValue !== rightValue) return leftValue > rightValue ? 1 : -1;
  }
  return 0;
}

function Normalize_Client_Type(clientType) {
  const text = String(clientType ?? "2").trim();
  if (!Object.hasOwn(Client_Type_Map, text)) throw new Error("不支持的客户端类型");
  return Client_Type_Map[text];
}

function Validate_Salt(salt) {
  if (typeof salt !== "string" || salt.length === 0) throw new Error("签名盐值必须是非空字符串");
  return salt;
}

function Validate_Timestamp(timestamp) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) throw new Error("签名时间戳必须是非负整数秒");
  return value;
}

function Normalize_Random(random, fallback) {
  if (random === undefined || random === null) return fallback();
  if (typeof random === "number") {
    if (!Number.isFinite(random) || !Number.isInteger(random)) throw new Error("签名随机数格式无效");
    return String(random);
  }
  if (typeof random === "string" && random.length > 0) return random;
  throw new Error("签名随机数格式无效");
}

function Now_Seconds() {
  return Math.floor(Date.now() / 1000);
}

function Resolve_Tier(versionText) {
  let matched = Salt_Tier_List[0];
  for (const tier of Salt_Tier_List) {
    if (Compare_Version(tier.version, versionText) <= 0) matched = tier;
  }
  return matched;
}

export function Generate_DS1_Random() {
  let result = "";
  for (let index = 0; index < 6; index += 1) {
    result += DS1_Charset[crypto.randomInt(0, DS1_Charset.length)];
  }
  return result;
}

export function Generate_DS2_Random() {
  return String(crypto.randomInt(DS2_Random_Min, DS2_Random_Max + 1));
}

export function Generate_Passport_Random() {
  let result = "";
  for (let index = 0; index < 6; index += 1) {
    result += Passport_Charset[crypto.randomInt(0, Passport_Charset.length)];
  }
  return result;
}

export function Resolve_Profile(options = {}) {
  const { version = Version_Latest, clientType = "2", role = "" } = options;
  const roleText = String(role ?? "").trim();
  if (roleText) {
    if (!Object.hasOwn(Profile_Map, roleText)) throw new Error("未知签名角色");
    return Profile_Map[roleText];
  }
  const versionText = String(version ?? "").trim();
  Parse_Version(versionText);
  const family = Normalize_Client_Type(clientType);
  const tier = Resolve_Tier(versionText);
  if (Compare_Version(versionText, tier.version) === 0) return tier[family];
  return Object.freeze({ ...tier[family], version: versionText, saltVersion: tier.version });
}

export function Resolve_Salt(options = {}) {
  const { kind = "ds2" } = options;
  const kindText = String(kind ?? "").trim().toLowerCase();
  const profile = Resolve_Profile(options);
  if (kindText === "ds1") {
    if (!profile.ds1Salt) throw new Error("当前签名配置没有 DS1 盐值");
    return profile.ds1Salt;
  }
  if (kindText === "ds2") {
    if (!profile.ds2Salt) throw new Error("当前签名配置没有 DS2 盐值");
    return profile.ds2Salt;
  }
  throw new Error("未知签名类型");
}

export function Build_Query(params = {}) {
  if (params === null || typeof params !== "object" || Array.isArray(params)) throw new Error("查询参数必须是对象");
  return Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key] ?? ""}`)
    .join("&");
}

export function Build_DS1(options = {}) {
  const { salt, timestamp = Now_Seconds(), random } = options;
  const saltText = Validate_Salt(salt);
  const timeValue = Validate_Timestamp(timestamp);
  const randomText = Normalize_Random(random, Generate_DS1_Random);
  const digest = Hash_MD5(`salt=${saltText}&t=${timeValue}&r=${randomText}`);
  return `${timeValue},${randomText},${digest}`;
}

export function Build_DS2(options = {}) {
  const { salt, body = "", query = "", timestamp = Now_Seconds(), random } = options;
  const saltText = Validate_Salt(salt);
  const timeValue = Validate_Timestamp(timestamp);
  if (typeof body !== "string") throw new Error("签名 body 必须是字符串");
  if (typeof query !== "string") throw new Error("签名 query 必须是字符串");
  const randomText = Normalize_Random(random, Generate_DS2_Random);
  const digest = Hash_MD5(`salt=${saltText}&t=${timeValue}&r=${randomText}&b=${body}&q=${query}`);
  return `${timeValue},${randomText},${digest}`;
}

export function Build_Passport_Body(options = {}) {
  const { appId = Passport_App_Id, platform = 2 } = options;
  const appText = String(appId ?? "").trim();
  if (!appText) throw new Error("Passport 应用标识必须是非空字符串");
  const platformValue = Number(platform);
  if (!Number.isInteger(platformValue)) throw new Error("Passport 平台参数必须是整数");
  return JSON.stringify({ app_id: appText, platform: platformValue });
}

export function Digest_Passport(options = {}) {
  const { appId = Passport_App_Id, platform = 2, body, dev = false, salt, role = "", timestamp = Now_Seconds(), random } = options;
  const bodyText = body === undefined || body === null ? Build_Passport_Body({ appId, platform }) : String(body);
  const saltText = salt ?? Resolve_Salt({ role: role || (dev ? "passport_dev" : "passport"), kind: "ds2" });
  const randomText = Normalize_Random(random, Generate_Passport_Random);
  return Build_DS2({ salt: saltText, body: bodyText, query: "", timestamp, random: randomText });
}

const Mode_Map = Object.freeze({ DS1: Build_DS1, DS2: Build_DS2 });

export function Build_DS(options = {}) {
  const { mode = "DS1" } = options;
  const modeText = String(mode ?? "").trim().toUpperCase();
  if (!Object.hasOwn(Mode_Map, modeText)) throw new Error("未知签名模式");
  return Mode_Map[modeText](options);
}

export function Digest_Query(options = {}) {
  const { query = "", salt, version = Version_Latest, clientType = "2", role = "" } = options;
  if (typeof query !== "string") throw new Error("签名 query 必须是字符串");
  const saltText = salt ?? Resolve_Salt({ version, clientType, role, kind: "ds1" });
  return Build_DS1({ ...options, salt: saltText });
}

export function Digest_Body(options = {}) {
  const { salt, version = Version_Latest, clientType = "2", role = "" } = options;
  const saltText = salt ?? Resolve_Salt({ version, clientType, role, kind: "ds2" });
  return Build_DS2({ ...options, salt: saltText });
}

export default {
  Profile_Map,
  Salt_Tier_List,
  Version_Latest,
  Passport_App_Id,
  Resolve_Profile,
  Resolve_Salt,
  Build_Query,
  Build_DS1,
  Build_DS2,
  Build_DS,
  Build_Passport_Body,
  Digest_Query,
  Digest_Body,
  Digest_Passport,
  Generate_DS1_Random,
  Generate_DS2_Random,
  Generate_Passport_Random
};
