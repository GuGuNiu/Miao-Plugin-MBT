import crypto from "node:crypto";
import { Unseal_Text, Unseal_List } from "../infra/Calypso.js";
import { Eigisu_Brand, Eigisu_Field } from "./Eigisu.js";
import { Resolve_Profile, Digest_Query, Digest_Body, Digest_Passport, Passport_App_Id, Version_Latest } from "./Digest.js";
import { Sdk_Package_Version } from "./Device.js";

const Endpoint_Card_Create = Unseal_Text(["JIPLAmWUPgBBbGTRPP_woCNT3JnB0T3ani2F_","QLSecwUCbNeUimg3WAx41S_YEhFwgf3slDL3v","EF_xUWfd3267f2LFQjYZAgdvoqh7oGOW9nIHM"]);
const Endpoint_Card_Submit = Unseal_Text(["JYLfaQ3a4Qt9n3omv2RV7iIIei4zkE5RYvcPz","bxGZChOmE4YsrbNAgtHGRGBnMIH1yHbY81aAD","l3ew3Bhko6ALXmHBniXn59QomI0t_C_6jXyz8"]);
const Endpoint_Bbs_App_Create = Unseal_Text(["JoGnipvRNTZnG4Gx3X9mMkV3dJ","d29KFDRD4WoW3boESwKvebN2Gw","crCSXiZCXnsOxLAKhAVIaZa6Bg"]);
const Endpoint_Bbs_App_Submit = Unseal_Text(["J4CB9b0PDpsBr53_AFbN6ovH2i","h3iEsalAZyvAtjOI1Lz0xwTR6n","lKHc6hCPdtRfK8wgz8x24hNpTw"]);
const Endpoint_Bbs_Web_Create = Unseal_Text(["KI_G8Irt7Q96uldUWUPEAFh--Sq","Dlo_BUzoX2XtTrbLqvYASPl6o7a","xCLyB4ZypB5kk0dDRAGkt2uQk"]);
const Endpoint_Bbs_Web_Submit = Unseal_Text(["KY5QdSytxJYXpFsCe2Nff1Kh4F","ZRSfF_x-ONIcKWrygWljnhUiH1","bgiR9PRJ1ioXWeGMqkWj0amPTQ"]);
const Referer_App = Unseal_Text(["Ko3SMSHDY26","LgGdRJ869kA","RlR76OR42y"]);
const Referer_Web = Unseal_Text(["K4x4taX_e1YePQ","8uHOBJhZvYjvvw","VHjePZKN7kYf"]);
const UA_App = Unseal_Text(["LIvvhUbIL5","PATOh1jsc"]);
const UA_Image = Unseal_Text(["LYoxNXXZ1LtK6k5UHTA0yeGHiUJ-WsK","SAjz3r92hjmCZ1gJWLsBybgqZpqp8Ld","D89P-jRehmTwbGRobXk5GkwT8kmfo"]);
const UA_Web_Prefix = Unseal_Text(["Loni1w6nuiaUKia7MrSPBh4QxWx0kiLDiZWxC-BOmGSquXOEdfshvP2Nr-OU","UpwRXlrKlgGqvMwjz7RCyjATCF_ztMI9409FghI46TCY4XkaE70_JKMzF043","U-PgJjhAutPCdnQn0QPzsrG5jeHovy2TvzS9k6qKzqPYua8i7-cejXQw1E8"]);
const Host_Bbs_Api_Miyoushe = Unseal_Text(["L4i_TzVyTx","v0exrxWcLq","Iia6w6JSoQ"]);
const Host_Bbs_Api_Mihoyo = Unseal_Text(["MJcT44jeU","-r8kurgru","IUpvUUnV8"]);
const Host_Api_Takumi_Miyoushe = Unseal_Text(["MZYlP87fAqHH","vzolu5IxS9_B","1YjI_zE8qg"]);
const Host_Api_Takumi_Record_Mihoyo = Unseal_Text(["MpX94ZEe-03nok","Risokmg1wT6EHP","fR5MWtKQPGhP"]);
const Host_Api_Takumi_Mihoyo = Unseal_Text(["M5RjkBu6E09","TCv7-tGWRHd","ueEbNeUBc"]);
const Host_Hk4e_Api_Mihoyo = Unseal_Text(["NJOEkKJHE3","RVn7b4F_G-","fqljH4TM"]);
const Host_Hk4e_Sdk_Mihoyo = Unseal_Text(["NZJO8I8G9i","Kw6sji6Lle","G8En3Ybz"]);
const Host_Public_Data_Mihoyo = Unseal_Text(["NpE7Xzp_13RXU","wqdm0p0leU_qP","E6xZQbJVZ5-A"]);
const Host_Passport_Mihoyo = Unseal_Text(["N5A-EbB0D9oO","obv4yk0WsTVq","X8kcGH_BAQ"]);
const Host_Passport_Static_Mihoyo = Unseal_Text(["OJ8kISmCSbxtgZS","fjBAz2tVHa9XL4-","eQTgvbRQQNwLM"]);
const Host_Webstatic_Mihoyo = Unseal_Text(["OZ5LcdqDE0","g7YlIozk_w","05s2jaOMAg"]);
const Host_App_Mihoyo = Unseal_Text(["Op0dsFnP","DQteiKkR","UJgDTQ"]);
const DS2_Whitelist_Paths = Object.freeze(Unseal_List([["PJssnPr9rDR","EdhM0A340kw","0cxgaz0BwD"],["PZqquYGpvIHa0hCpqn0","3IJj-Ue2two19PZuxaq","ZH1ro_ZghombypM6o"],["Ppnh7GHQW5kfBOc_","I_f4e_Jo-YVful_b","9HEqUe0PWrVXmnHK"]]));
const Submit_Type = Unseal_Text(["XfpgPuW-8", "ysZ5t0fui", "Fn2pHzAk8"]);
const Submit_Path_Misc = Unseal_Text(["XfoivCb4f5CgBq", "J3xedCPnhVNPJ7", "otf17_BvRYy9"]);
const Submit_Path_Card = Unseal_Text(["XfqncteFB88E3w", "LlGfwD3tZfR28e", "Stn9tX8tzi9n8w"]);
export const Challenge_Type = Object.freeze({ Create: "createVerification", Submit: Submit_Type });
const Check_Key = Passport_App_Id;

export const Game_Route_Map = Object.freeze({
  gs: Object.freeze({ challengeGame: "2", gids: "2" }),
  sr: Object.freeze({ challengeGame: "6", gids: "2" }),
  zzz: Object.freeze({ challengeGame: "8", gids: "2" }),
  bh3: Object.freeze({ challengeGame: "1", gids: "1" }),
  hyg: Object.freeze({ challengeGame: "10", gids: "10" }),
  planet: Object.freeze({ challengeGame: "10", gids: "10" })
});

export const Header_Keys = Object.freeze({
  DS: "DS",
  UserAgent: "User-Agent",
  Referer: "Referer",
  ContentType: "Content-Type",
  AcceptEncoding: "accept-encoding",
  Accept: "Accept",
  AppVersion: "x-rpc-app_version",
  ClientType: "x-rpc-client_type",
  SysVersion: "x-rpc-sys_version",
  Channel: "x-rpc-channel",
  DeviceMark: "x-rpc-device_id",
  DeviceFp: "x-rpc-device_fp",
  DeviceName: "x-rpc-device_name",
  DeviceModel: "x-rpc-device_model",
  H265: "x-rpc-h265_supported",
  CheckKey: Unseal_Text(["XfqJy5IW", "Q6h5cpH8", "DHmg6lwl"]),
  CsmSource: "x-rpc-csm_source",
  ChallengeGame: "x-rpc-challenge_game",
  TraceId: "x-trace-id",
  Challenge: "x-rpc-challenge",
  AppId: "x-rpc-app_id",
  GameBiz: "x-rpc-game_biz",
  SdkVersion: "x-rpc-sdk_version",
  AccountVersion: "x-rpc-account_version",
  Lifecycle: "x-rpc-lifecycle_id"
});

const Owned_Header_Names = new Set([...Object.values(Header_Keys), "ds", "content-length", "host"].map((name) => name.toLowerCase()));

function Url_Parts(url = "") {
  const text = String(url ?? "").trim();
  try {
    const parsed = new URL(text);
    return { host: parsed.hostname.toLowerCase(), path: parsed.pathname || "", query: parsed.search ? parsed.search.slice(1) : "" };
  } catch {
    const [beforeQuery, ...rest] = text.split("?");
    return { host: "", path: beforeQuery, query: rest.join("?") };
  }
}

function Host_Is(host, expected) {
  return host === expected || host.endsWith(`.${expected}`);
}

function Header_Lookup(headers, name) {
  if (!headers || typeof headers !== "object") return "";
  const target = String(name ?? "").toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (String(key).toLowerCase() === target) return value === undefined || value === null ? "" : String(value);
  }
  return "";
}

function Keep_Non_Owned_Headers(baseHeaders = {}) {
  const kept = {};
  if (!baseHeaders || typeof baseHeaders !== "object") return kept;
  for (const [key, value] of Object.entries(baseHeaders)) {
    if (Owned_Header_Names.has(String(key).toLowerCase())) continue;
    kept[key] = value;
  }
  return kept;
}

function Is_DS2_Path(targetPath = "") {
  const pathText = String(targetPath ?? "");
  return DS2_Whitelist_Paths.some((item) => pathText === item);
}

export function Merge_Headers(...sources) {
  const result = {};
  const keyMap = new Map();
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    for (const [key, value] of Object.entries(source)) {
      const lower = key.toLowerCase();
      const existing = keyMap.get(lower);
      if (existing && existing !== key) delete result[existing];
      keyMap.set(lower, key);
      result[key] = value;
    }
  }
  return result;
}

export function Resolve_Request_Profile(options = {}) {
  const { game = "gs", server = "", endpointFamily = "card", version = "", dev = false } = options;
  const familyText = String(endpointFamily || "card").trim().toLowerCase();
  const gameKey = String(game || "gs").toLowerCase();
  const route = Game_Route_Map[gameKey] || Game_Route_Map.gs;
  const isCn = /cn_|_cn/.test(String(server));
  const versionText = String(version || "").trim() || Version_Latest;
  const base = { game: gameKey, server: String(server), challengeGame: route.challengeGame, gids: route.gids, isCn };
  if (familyText === "sdk" || familyText === "device-fp") {
    return Object.freeze({ ...base, endpointFamily: "sdk", clientType: "0", version: versionText, saltVersion: "", role: "sdk", isHigh: "false", profile: null });
  }
  if (familyText === "passport") {
    const role = dev ? "passport_dev" : "passport";
    const profile = Resolve_Profile({ role });
    return Object.freeze({ ...base, endpointFamily: "passport", clientType: "2", version: versionText, saltVersion: profile.saltVersion, role, isHigh: "false", profile: Object.freeze({ ...profile, version: versionText }) });
  }
  if (familyText === "bbs-app") {
    const profile = Resolve_Profile({ version: versionText, clientType: "5", role: "web" });
    return Object.freeze({ ...base, endpointFamily: "bbs-app", clientType: "2", version: profile.version, saltVersion: profile.saltVersion, role: "web", isHigh: "false", profile });
  }
  if (familyText === "bbs-web") {
    const profile = Resolve_Profile({ version: versionText, clientType: "5", role: "web" });
    return Object.freeze({ ...base, endpointFamily: "bbs-web", clientType: "5", version: profile.version, saltVersion: profile.saltVersion, role: "web", isHigh: "false", profile });
  }
  if (familyText === "app" || familyText === "image") {
    const profile = Resolve_Profile({ version: versionText, clientType: "2", role: "app" });
    return Object.freeze({ ...base, endpointFamily: familyText, clientType: "2", version: profile.version, saltVersion: profile.saltVersion, role: "app", isHigh: "false", profile });
  }
  const clientType = isCn ? "5" : "2";
  const profile = Resolve_Profile({ version: versionText, clientType, role: "web" });
  return Object.freeze({ ...base, endpointFamily: "card", clientType, version: profile.version, saltVersion: profile.saltVersion, role: "web", isHigh: "true", profile });
}

export function Resolve_Request_Family(url = "", options = {}) {
  const { type = "" } = options;
  const typeText = String(type ?? "").trim();
  if (typeText === "getFp" || typeText === "getExtList") return "sdk";
  const { host, path } = Url_Parts(url);
  if (!host) return "";
  if (Host_Is(host, Host_Public_Data_Mihoyo) || path.includes("/device-fp/")) return "sdk";
  if (Host_Is(host, Host_Hk4e_Sdk_Mihoyo) && path.includes("/combo/panda/qrcode/")) return "passport";
  if (Host_Is(host, Host_Passport_Mihoyo) || Host_Is(host, Host_Passport_Static_Mihoyo)) return "passport";
  if (path.includes("getTokenByGameToken") || path.includes("getCookieAccountInfoByGameToken")) return "passport";
  if (Host_Is(host, Host_Bbs_Api_Miyoushe) || Host_Is(host, Host_Bbs_Api_Mihoyo)) {
    if (path.startsWith("/misc/wapi/")) return "bbs-web";
    if (path.includes("/misc/api/createVerification") || path.includes(Submit_Path_Misc)) return "bbs-app";
    return "app";
  }
  if (Host_Is(host, Host_Api_Takumi_Miyoushe)) return "app";
  if (Host_Is(host, Host_Api_Takumi_Record_Mihoyo)) {
    if (path.includes("/card/wapi/createVerification") || path.includes(Submit_Path_Card)) return "card";
    return "card";
  }
  if (Host_Is(host, Host_Api_Takumi_Mihoyo) || Host_Is(host, Host_Hk4e_Api_Mihoyo)) return "card";
  if (Host_Is(host, Host_Webstatic_Mihoyo) || Host_Is(host, Host_App_Mihoyo)) return "";
  return "";
}

export function Resolve_Challenge_Family(family = "") {
  const text = String(family ?? "").trim().toLowerCase();
  if (text === "card") return "card";
  if (text === "bbs-web") return "bbs-web";
  if (text === "bbs-app" || text === "app") return "bbs-app";
  return "";
}

export function Resolve_DS_Plan(profile = {}, options = {}) {
  const { url = "", path = "", headers = {}, dsType = "" } = options;
  const family = profile?.endpointFamily || "card";
  const targetPath = path || Url_Parts(url).path;
  const declared = String(dsType || Header_Lookup(headers, "dsType") || "").trim().toUpperCase();
  if (family === "sdk" || family === "device-fp") {
    return Object.freeze({ family: "sdk", mode: "none", saltKind: "none", salt: "", includeBody: false, includeQuery: false, switchStatus: false });
  }
  if (family === "passport") {
    const role = profile.role === "passport_dev" ? "passport_dev" : "passport";
    const profileEntry = Resolve_Profile({ role });
    return Object.freeze({ family: "passport", mode: "passport", saltKind: "passport", salt: profileEntry.ds2Salt, includeBody: true, includeQuery: false, switchStatus: targetPath.includes("getSwitchStatus") });
  }
  if (family === "app" || family === "image") {
    const profileEntry = Resolve_Profile({ version: profile.version, clientType: "2", role: "app" });
    if (declared === "DS_V2" || Is_DS2_Path(targetPath)) {
      return Object.freeze({ family, mode: "DS2", saltKind: "ds2", salt: profileEntry.ds2Salt, includeBody: true, includeQuery: true, switchStatus: false });
    }
    return Object.freeze({ family, mode: "DS1", saltKind: "ds1", salt: profileEntry.ds1Salt, includeBody: false, includeQuery: false, switchStatus: false });
  }
  const bbsProfile = Resolve_Profile({ version: profile.version, clientType: "5", role: "web" });
  if (family === "bbs-app" || family === "bbs-web") {
    return Object.freeze({ family, mode: "DS2", saltKind: "bbs_ds2", salt: bbsProfile.ds2Salt, includeBody: true, includeQuery: true, switchStatus: false });
  }
  return Object.freeze({ family: "card", mode: "DS2", saltKind: "bbs_ds2", salt: bbsProfile.ds2Salt, includeBody: true, includeQuery: true, switchStatus: false });
}

export function Build_Request_DS(options = {}) {
  const { profile = {}, url = "", path = "", query: rawQuery = "", body = "", headers = {}, dsType = "", timestamp, random, dev = false, appId, platform } = options;
  const parts = Url_Parts(url);
  const targetPath = path || parts.path;
  const query = rawQuery || parts.query;
  const plan = Resolve_DS_Plan(profile, { url, path: targetPath, headers, dsType });
  if (plan.mode === "none") return "";
  if (plan.mode === "passport") {
    const devSalt = dev || profile.role === "passport_dev";
    if (plan.switchStatus) return Digest_Passport({ appId, platform: platform ?? 2, timestamp, random, dev: devSalt, salt: plan.salt });
    return Digest_Passport({ body, timestamp, random, dev: devSalt, salt: plan.salt });
  }
  if (plan.mode === "DS1") return Digest_Query({ salt: plan.salt, query, timestamp, random });
  return Digest_Body({ salt: plan.salt, query, body, timestamp, random });
}

export function Build_Final_DS(options = {}) {
  const { profile = {}, url = "", query, body = "", headers = {}, dsType = "", timestamp, random, dev = false } = options;
  const parts = Url_Parts(url);
  const finalQuery = query === undefined ? parts.query : String(query);
  const bodyText = typeof body === "string" ? body : body ? JSON.stringify(body) : "";
  return Build_Request_DS({ profile, url, path: parts.path, query: finalQuery, body: bodyText, headers, dsType, timestamp, random, dev });
}

export function Build_Trace_Id(options = {}) {
  const { trace } = options;
  const value = trace ? String(trace) : crypto.randomBytes(8).toString("hex");
  return `${value}:${value}:0:1`;
}

export function Build_Request_Headers(options = {}) {
  const { baseHeaders = {}, body = "", query = "", url = "", path = "", identity = {}, profile = {}, dsType = "", csmSource = "", trace, traceId, timestamp, random, challenge = true, challengeGame, lifecycle } = options;
  const family = profile?.endpointFamily || "card";
  const parts = Url_Parts(url);
  const finalPath = path || parts.path;
  const finalQuery = query || parts.query;
  const bodyText = typeof body === "string" ? body : body ? JSON.stringify(body) : "";
  const headers = Keep_Non_Owned_Headers(baseHeaders);
  const put = (key, value) => {
    if (value !== undefined && value !== null) headers[key] = String(value);
  };
  if (family === "sdk" || family === "device-fp") {
    put(Header_Keys.UserAgent, UA_App);
    put(Header_Keys.AcceptEncoding, "gzip");
    if (bodyText) put(Header_Keys.ContentType, "application/json");
    return Merge_Headers(headers);
  }
  if (bodyText) put(Header_Keys.ContentType, "application/json; charset=UTF-8");
  if (family === "passport") {
    put(Header_Keys.UserAgent, UA_App);
    put(Header_Keys.Accept, "application/json");
    put(Header_Keys.AcceptEncoding, "gzip");
    put(Header_Keys.AppId, Passport_App_Id);
    put(Header_Keys.ClientType, "2");
    put(Header_Keys.DeviceMark, identity.terminalCode || "");
    put(Header_Keys.DeviceFp, identity.bootstrapFingerprint || "");
    put(Header_Keys.DeviceName, "b0qxxx");
    put(Header_Keys.DeviceModel, "SM-S908E");
    put(Header_Keys.SysVersion, "9");
    put(Header_Keys.GameBiz, "bbs_cn");
    put(Header_Keys.AppVersion, profile.version || Version_Latest);
    put(Header_Keys.SdkVersion, Sdk_Package_Version);
    put(Header_Keys.AccountVersion, Sdk_Package_Version);
    put(Header_Keys.Lifecycle, lifecycle || crypto.randomUUID());
    const ds = Build_Request_DS({ profile, url, path: finalPath, query: finalQuery, body: bodyText, dsType, timestamp, random, dev: profile.role === "passport_dev" });
    put(Header_Keys.DS, ds);
    return Merge_Headers(headers);
  }
  const isWebFamily = family === "card" || family === "bbs-web";
  const isImage = family === "image";
  const resolvedUa = isImage ? UA_Image : isWebFamily ? `${UA_Web_Prefix}${profile.version || Version_Latest}` : UA_App;
  put(Header_Keys.UserAgent, resolvedUa);
  put(Header_Keys.Referer, isWebFamily ? Referer_Web : Referer_App);
  put(Header_Keys.AppVersion, profile.version || Version_Latest);
  put(Header_Keys.ClientType, profile.clientType || (isWebFamily ? "5" : "2"));
  put(Header_Keys.SysVersion, "9");
  put(Header_Keys.Channel, "nochannel");
  put(Header_Keys.DeviceMark, identity.deviceToken ?? "");
  put(Header_Keys.DeviceFp, identity.fingerprint ?? "");
  put(Header_Keys.DeviceName, "Samsung SM-S908E");
  put(Header_Keys.DeviceModel, "SM-S908E");
  put(Header_Keys.H265, "1");
  put(Header_Keys.CheckKey, Check_Key);
  put(Header_Keys.CsmSource, csmSource ?? "");
  if (challenge) put(Header_Keys.ChallengeGame, challengeGame ?? profile.challengeGame ?? "2");
  put(Header_Keys.TraceId, traceId || Build_Trace_Id({ trace }));
  put(Header_Keys.AcceptEncoding, "gzip");
  const ds = Build_Request_DS({ profile, url, path: finalPath, query: finalQuery, body: bodyText, headers: baseHeaders, dsType, timestamp, random });
  put(Header_Keys.DS, ds);
  return Merge_Headers(headers);
}

export function Build_Challenge_Request(options = {}) {
  const { game = "gs", server = "", endpointFamily = "card", type = "createVerification", proof = {}, identity = {}, version = "", proofVersion = 3, timestamp, random, trace } = options;
  const descriptor = Resolve_Request_Profile({ game, server, endpointFamily, version });
  const family = descriptor.endpointFamily;
  const isCreate = type === "createVerification";
  let baseUrl = "";
  let query = "";
  if (family === "card") {
    baseUrl = isCreate ? Endpoint_Card_Create : Endpoint_Card_Submit;
    query = isCreate ? "is_high=true" : "";
  } else if (family === "bbs-app") {
    baseUrl = isCreate ? Endpoint_Bbs_App_Create : Endpoint_Bbs_App_Submit;
    query = isCreate ? "is_high=false" : "";
  } else if (family === "bbs-web") {
    baseUrl = isCreate ? Endpoint_Bbs_Web_Create : Endpoint_Bbs_Web_Submit;
    query = isCreate ? `gids=${descriptor.gids}&is_high=false` : "";
  } else {
    throw new Error(`不支持这种云端盾请求：${family}`);
  }
  const url = query ? `${baseUrl}?${query}` : baseUrl;
  let body = "";
  if (!isCreate) {
    if (Number(proofVersion) === 4) {
      body = JSON.stringify({
        lot_number: proof.lot_number || "",
        [Eigisu_Field.Output]: proof[Eigisu_Field.Output] || "",
        pass_token: proof.pass_token || "",
        gen_time: proof.gen_time || ""
      });
    } else {
      const validate = proof[`${Eigisu_Brand}_validate`] || proof.validate || "";
      body = JSON.stringify({
        [`${Eigisu_Brand}_challenge`]: proof[`${Eigisu_Brand}_challenge`] || proof.challenge || "",
        [`${Eigisu_Brand}_validate`]: validate,
        [`${Eigisu_Brand}_seccode`]: proof[`${Eigisu_Brand}_seccode`] || proof.seccode || `${validate}|jordan`
      });
    }
  }
  const headers = Build_Request_Headers({ profile: descriptor, identity, body, query, url, timestamp, random, trace });
  return { url, headers, body, profile: descriptor };
}

export default {
  Game_Route_Map,
  Header_Keys,
  Resolve_Request_Profile,
  Resolve_Request_Family,
  Resolve_Challenge_Family,
  Resolve_DS_Plan,
  Build_Request_DS,
  Build_Final_DS,
  Build_Trace_Id,
  Merge_Headers,
  Build_Request_Headers,
  Build_Challenge_Request
};
