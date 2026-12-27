import crypto from "node:crypto";
import { Unseal_Text } from "../infra/Calypso.js";
import { Version_Latest } from "./Digest.js";

export const Sdk_Package_Version = Unseal_Text(["I4Tsk3","QK6cI"]);
const Terminal_Code_Pat = /^[0-9a-f]{16}$/i;
const Bbs_Mark_Pat = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Synth_Prefix = "Yz-";
const App_Name_Default = "bbs_cn";
const Logout_Device_Name = "samsungSM-S908E";

export const Get_Fp_Field_Keys = Object.freeze({
  Terminal: "device_id",
  SeedCode: "seed_id",
  SeedTime: "seed_time",
  Platform: "platform",
  BootstrapFp: "device_fp",
  AppName: "app_name",
  ExtFields: "ext_fields",
  BbsMark: "bbs_device_id"
});

const Fp_Field_Key = Object.freeze({ Fp: "device_fp" });

export const Logout_Field_Keys = Object.freeze({
  AppVersion: "app_version",
  BbsMark: "device_id",
  DeviceName: "device_name",
  OsVersion: "os_version",
  Platform: "platform",
  Registration: "registration_id"
});

export const Ext_Field_Keys = Object.freeze({
  ProxyStatus: "proxyStatus",
  IsRoot: "isRoot",
  RomCapacity: "romCapacity",
  DeviceName: "deviceName",
  ProductName: "productName",
  RomRemain: "romRemain",
  Hostname: "hostname",
  ScreenSize: "screenSize",
  IsTablet: "isTablet",
  Oaid: "oaid",
  Model: "model",
  Brand: "brand",
  Hardware: "hardware",
  DeviceType: "deviceType",
  DevId: "devId",
  SdCapacity: "sdCapacity",
  BuildTime: "buildTime",
  BuildUser: "buildUser",
  SimState: "simState",
  RamRemain: "ramRemain",
  AppUpdateTimeDiff: "appUpdateTimeDiff",
  DeviceInfo: "deviceInfo",
  Vaid: "vaid",
  BuildType: "buildType",
  SdkVersion: "sdkVersion",
  UiMode: "ui_mode",
  IsMockLocation: "isMockLocation",
  CpuType: "cpuType",
  IsAirMode: "isAirMode",
  RingMode: "ringMode",
  ChargeStatus: "chargeStatus",
  Manufacturer: "manufacturer",
  EmulatorStatus: "emulatorStatus",
  AppMemory: "appMemory",
  OsVersion: "osVersion",
  Vendor: "vendor",
  Accelerometer: "accelerometer",
  SdRemain: "sdRemain",
  BuildTags: "buildTags",
  PackageName: "packageName",
  NetworkType: "networkType",
  Aaid: "aaid",
  DebugStatus: "debugStatus",
  RamCapacity: "ramCapacity",
  Magnetometer: "magnetometer",
  Display: "display",
  AppInstallTimeDiff: "appInstallTimeDiff",
  PackageVersion: "packageVersion",
  Gyroscope: "gyroscope",
  BatteryStatus: "batteryStatus",
  HasKeyboard: "hasKeyboard",
  Board: "board"
});

const Zero_Forced_Keys = Object.freeze([
  Ext_Field_Keys.ProxyStatus,
  Ext_Field_Keys.IsRoot,
  Ext_Field_Keys.IsMockLocation,
  Ext_Field_Keys.HasKeyboard,
  Ext_Field_Keys.EmulatorStatus,
  Ext_Field_Keys.DebugStatus
]);

function Derive_Uuid_From_Seed(seed, label) {
  const hex = crypto.createHash("md5").update(`${seed}|${label}`, "utf8").digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function Seed_Key_Of(session) {
  const candidates = [session?.seedCode, session?.terminalCode, session?.bbsMark].map((value) => String(value ?? "").trim());
  return candidates.find((value) => value.length > 0) || App_Name_Default;
}

function Fill_Derived_Identifiers(fields, session) {
  const seedKey = Seed_Key_Of(session);
  fields[Ext_Field_Keys.Oaid] = Derive_Uuid_From_Seed(seedKey, "oaid");
  fields[Ext_Field_Keys.Vaid] = Derive_Uuid_From_Seed(seedKey, "vaid");
  fields[Ext_Field_Keys.Aaid] = Derive_Uuid_From_Seed(seedKey, "aaid");
  return fields;
}

function Default_Ext_Values(nowMs) {
  const base = Number.isFinite(nowMs) ? nowMs : Date.now();
  return {
    [Ext_Field_Keys.ProxyStatus]: 0,
    [Ext_Field_Keys.IsRoot]: 0,
    [Ext_Field_Keys.IsMockLocation]: 0,
    [Ext_Field_Keys.HasKeyboard]: 0,
    [Ext_Field_Keys.EmulatorStatus]: 0,
    [Ext_Field_Keys.DebugStatus]: 0,
    [Ext_Field_Keys.RomCapacity]: "384",
    [Ext_Field_Keys.DeviceName]: "SM-S908E",
    [Ext_Field_Keys.ProductName]: "b0qxxx",
    [Ext_Field_Keys.RomRemain]: "260",
    [Ext_Field_Keys.Hostname]: "b0q",
    [Ext_Field_Keys.ScreenSize]: "1440x3200",
    [Ext_Field_Keys.IsTablet]: 0,
    [Ext_Field_Keys.Model]: "SM-S908E",
    [Ext_Field_Keys.Brand]: "samsung",
    [Ext_Field_Keys.Hardware]: "qcom",
    [Ext_Field_Keys.DeviceType]: "b0q",
    [Ext_Field_Keys.DevId]: "REL",
    [Ext_Field_Keys.SdCapacity]: 0,
    [Ext_Field_Keys.BuildTime]: "1641430830000",
    [Ext_Field_Keys.BuildUser]: "builduser",
    [Ext_Field_Keys.SimState]: 1,
    [Ext_Field_Keys.RamRemain]: "46210",
    [Ext_Field_Keys.AppUpdateTimeDiff]: String(base - 3 * 86400000),
    [Ext_Field_Keys.DeviceInfo]: "samsung/b0qxxx/b0q:9/TP1A.220624.014/S908EXXS2BWA2:user/release-keys",
    [Ext_Field_Keys.BuildType]: "user",
    [Ext_Field_Keys.SdkVersion]: "28",
    [Ext_Field_Keys.UiMode]: "UI_MODE_TYPE_NORMAL",
    [Ext_Field_Keys.CpuType]: "arm64-v8a",
    [Ext_Field_Keys.IsAirMode]: 0,
    [Ext_Field_Keys.RingMode]: 2,
    [Ext_Field_Keys.ChargeStatus]: 1,
    [Ext_Field_Keys.Manufacturer]: "samsung",
    [Ext_Field_Keys.AppMemory]: "512",
    [Ext_Field_Keys.OsVersion]: "9",
    [Ext_Field_Keys.Vendor]: "samsung",
    [Ext_Field_Keys.Accelerometer]: "0.03125x0.0625x9.75",
    [Ext_Field_Keys.SdRemain]: 0,
    [Ext_Field_Keys.BuildTags]: "release-keys",
    [Ext_Field_Keys.PackageName]: "com.mihoyo.hyperion",
    [Ext_Field_Keys.NetworkType]: "WIFI",
    [Ext_Field_Keys.RamCapacity]: "128886",
    [Ext_Field_Keys.Magnetometer]: "-30.5x12.25x-44.75",
    [Ext_Field_Keys.Display]: "TP1A.220624.014.S908EXXS2BWA2",
    [Ext_Field_Keys.AppInstallTimeDiff]: String(base - 8 * 86400000),
    [Ext_Field_Keys.PackageVersion]: Sdk_Package_Version,
    [Ext_Field_Keys.Gyroscope]: "0.001x-0.002x0.003",
    [Ext_Field_Keys.BatteryStatus]: 85,
    [Ext_Field_Keys.Board]: "taro"
  };
}

function Safe_Parse(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function Resolve_Session(api, options = {}) {
  const candidate = options.session ?? options.deviceSession ?? api?.deviceSession ?? null;
  return candidate && typeof candidate === "object" ? candidate : null;
}

export function Create_Device_Session(options = {}) {
  const { terminalCode, bbsMark, seedCode = "", seedTime = "", bootstrapFingerprint = "", fingerprint = "" } = options;
  const terminalText = String(terminalCode ?? "").trim();
  const markText = String(bbsMark ?? "").trim();
  if (!Terminal_Code_Pat.test(terminalText)) throw new Error("终端短码必须是 16 位十六进制");
  if (!Bbs_Mark_Pat.test(markText)) throw new Error("BBS 标识必须是 UUID 格式");
  const fpText = String(fingerprint ?? "").trim();
  return Object.freeze({
    terminalCode: terminalText,
    bbsMark: markText,
    seedCode: String(seedCode ?? ""),
    seedTime: String(seedTime ?? ""),
    bootstrapFingerprint: String(bootstrapFingerprint ?? ""),
    fingerprint: fpText,
    fpApplied: Boolean(fpText),
    stage: fpText ? "ready" : "bootstrap"
  });
}

export function Begin_Seed(session, options = {}) {
  if (!session || typeof session !== "object") throw new Error("缺少设备会话");
  const { seedCode = crypto.randomUUID(), seedTime = String(Date.now()), bootstrapFingerprint = session.bootstrapFingerprint ?? "" } = options;
  return Create_Device_Session({
    terminalCode: session.terminalCode,
    bbsMark: session.bbsMark,
    seedCode: String(seedCode),
    seedTime: String(seedTime),
    bootstrapFingerprint: String(bootstrapFingerprint ?? ""),
    fingerprint: ""
  });
}

export function Apply_Fp_Result(session, result) {
  if (!session || typeof session !== "object") return session;
  const seedCode = result && typeof result === "object" ? String(result.seedCode ?? "") : "";
  if (seedCode && session.seedCode && seedCode !== session.seedCode) return session;
  const fingerprint = String(result?.data?.[Fp_Field_Key.Fp] ?? result?.[Fp_Field_Key.Fp] ?? (typeof result === "string" ? result : "") ?? "").trim();
  if (!fingerprint) return session;
  return Object.freeze({ ...session, fingerprint, fpApplied: true, stage: "ready" });
}

export function Invalidate_Fp(session) {
  if (!session || typeof session !== "object") return session;
  return Object.freeze({ ...session, fingerprint: "", fpApplied: false, stage: "bootstrap" });
}

export function Build_Ext_Fields(session = {}, options = {}) {
  const fields = Default_Ext_Values(Number(options.now ?? Date.now()));
  return Fill_Derived_Identifiers(fields, session);
}

export function Sanitize_Ext_Fields(fields = {}, session = {}, options = {}) {
  const source = typeof fields === "string" ? Safe_Parse(fields) : fields && typeof fields === "object" ? { ...fields } : {};
  const defaults = Default_Ext_Values(Number(options.now ?? Date.now()));
  const result = { ...defaults, ...source };
  for (const key of Zero_Forced_Keys) result[key] = 0;
  result[Ext_Field_Keys.PackageVersion] = Sdk_Package_Version;
  for (const [key, value] of Object.entries(result)) {
    if (typeof value === "string" && value.startsWith("error_")) result[key] = defaults[key] ?? "";
  }
  result[Ext_Field_Keys.Hostname] = defaults[Ext_Field_Keys.Hostname];
  result[Ext_Field_Keys.Vendor] = defaults[Ext_Field_Keys.Vendor];
  result[Ext_Field_Keys.ScreenSize] = defaults[Ext_Field_Keys.ScreenSize];
  result[Ext_Field_Keys.IsTablet] = 0;
  const battery = Number(result[Ext_Field_Keys.BatteryStatus]);
  if (!Number.isFinite(battery) || battery < 0 || battery > 100) result[Ext_Field_Keys.BatteryStatus] = defaults[Ext_Field_Keys.BatteryStatus];
  return Fill_Derived_Identifiers(result, session);
}

export function Build_Get_Fp_Body(session = {}, options = {}) {
  const { platform = "2", appName = App_Name_Default, seedCode = session?.seedCode ?? "", seedTime = String(session?.seedTime ?? ""), bootstrapFingerprint = session?.bootstrapFingerprint ?? "", extFields = null, extOptions = {} } = options;
  const ext = extFields ?? Build_Ext_Fields(session, extOptions);
  const extText = typeof ext === "string" ? ext : JSON.stringify(ext);
  const body = {};
  body[Get_Fp_Field_Keys.Terminal] = String(session?.terminalCode ?? "");
  body[Get_Fp_Field_Keys.SeedCode] = String(seedCode);
  body[Get_Fp_Field_Keys.SeedTime] = String(seedTime);
  body[Get_Fp_Field_Keys.Platform] = String(platform);
  body[Get_Fp_Field_Keys.BootstrapFp] = String(bootstrapFingerprint);
  body[Get_Fp_Field_Keys.AppName] = String(appName);
  body[Get_Fp_Field_Keys.ExtFields] = extText;
  body[Get_Fp_Field_Keys.BbsMark] = String(session?.bbsMark ?? "");
  return body;
}

export function Build_Device_Logout_Body(source = {}, options = {}) {
  const { appVersion = Version_Latest, deviceName = Logout_Device_Name, osVersion = "28", platform = "Android", registration = "" } = options;
  const body = {};
  body[Logout_Field_Keys.AppVersion] = String(appVersion);
  body[Logout_Field_Keys.BbsMark] = String(source?.bbsMark ?? source?.deviceToken ?? "");
  body[Logout_Field_Keys.DeviceName] = String(deviceName);
  body[Logout_Field_Keys.OsVersion] = String(osVersion);
  body[Logout_Field_Keys.Platform] = String(platform);
  body[Logout_Field_Keys.Registration] = String(registration);
  return body;
}

export function Resolve_Device_Identity(api = {}, e = {}, options = {}) {
  const { profile = {} } = options;
  const session = Resolve_Session(api, options);
  const uid = String(api?.uid ?? e?.uid ?? "");
  const game = String(api?.game ?? e?.game ?? (e?.isSr || api?.isSr ? "sr" : "gs"));
  const server = String(api?.server ?? profile?.server ?? "");
  const role = profile.role ?? "web";
  const clientType = String(profile.clientType ?? "5");
  const saltProfile = { role, version: profile.version, clientType };
  if (session) {
    const fingerprint = String(session.fingerprint ?? "").trim();
    const isReady = fingerprint.length > 0;
    return Object.freeze({
      uid,
      game,
      server,
      terminalCode: String(session.terminalCode ?? ""),
      bbsMark: String(session.bbsMark ?? ""),
      fingerprint: isReady ? fingerprint : "",
      bootstrapFingerprint: String(session.bootstrapFingerprint ?? ""),
      seedCode: String(session.seedCode ?? ""),
      seedTime: String(session.seedTime ?? ""),
      stage: isReady ? "ready" : "bootstrap",
      shape: "session",
      synthesized: false,
      hostCompat: false,
      deviceToken: isReady ? String(session.bbsMark ?? "") : "",
      userAgent: "",
      clientType,
      saltProfile
    });
  }
  const hostDevice = String(api?.device ?? profile.device ?? "").trim();
  const hostFingerprint = String(api?._device_fp?.data?.[Fp_Field_Key.Fp] ?? api?._device_fp?.[Fp_Field_Key.Fp] ?? api?.[Fp_Field_Key.Fp] ?? "").trim();
  let terminalCode = "";
  let bbsMark = "";
  let shape = "unknown";
  let synthesized = false;
  if (Terminal_Code_Pat.test(hostDevice)) {
    terminalCode = hostDevice;
    shape = "terminal";
  } else if (Bbs_Mark_Pat.test(hostDevice)) {
    bbsMark = hostDevice;
    shape = "bbs";
  } else if (hostDevice.startsWith(Synth_Prefix)) {
    shape = "synthesized";
    synthesized = true;
  }
  let deviceToken = hostDevice;
  if (!deviceToken) {
    deviceToken = `${Synth_Prefix}${crypto.createHash("md5").update(uid, "utf8").digest("hex").slice(0, 5)}`;
    synthesized = true;
    shape = "synthesized";
  }
  return Object.freeze({
    uid,
    game,
    server,
    terminalCode,
    bbsMark,
    fingerprint: hostFingerprint,
    bootstrapFingerprint: "",
    seedCode: "",
    seedTime: "",
    stage: "host_compat",
    shape,
    synthesized,
    hostCompat: true,
    deviceToken,
    userAgent: "",
    clientType,
    saltProfile
  });
}

export default {
  Fp_Field_Key,
  Get_Fp_Field_Keys,
  Logout_Field_Keys,
  Ext_Field_Keys,
  Sdk_Package_Version,
  Resolve_Device_Identity,
  Create_Device_Session,
  Begin_Seed,
  Apply_Fp_Result,
  Invalidate_Fp,
  Build_Ext_Fields,
  Sanitize_Ext_Fields,
  Build_Get_Fp_Body,
  Build_Device_Logout_Body
};
