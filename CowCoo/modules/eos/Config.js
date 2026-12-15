import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

export const Default_Config = {
  enabled: true,
  signHour: 8,
  signMinute: 0,
  jitterMinute: 15,
  maxAttemptsPerDay: 3,
  retryGapMinute: 30,
  maxDomainAttempts: 4,
  accountGapMs: 4000,
  timeoutMs: 20000,
  browserFallback: true,
  preferBrowser: false,
  domains: []
};

const Data_Dir_Name = "Eos";
const Config_File_Name = "config.json";
const Accounts_File_Name = "accounts.json";
const Lock_File_Name = "signin.lock";
const Accounts_Template = { accounts: [] };
const Transient_Fs_Codes = new Set(["EPERM", "EBUSY", "EACCES", "EAGAIN"]);
const Rename_Retry_Delays_Ms = [40, 100];
const Disabled_Value_List = ["0", "false", "no", "off"];

const Sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

export function Config_Paths(options = {}) {
  const { OpsPath = "", YzPath = "" } = options;
  const root = String(OpsPath || "") || String(YzPath || "") || process.cwd();
  const dir = path.join(root, "data", Data_Dir_Name);
  return {
    dir,
    configFile: path.join(dir, Config_File_Name),
    accountsFile: path.join(dir, Accounts_File_Name),
    lockFile: path.join(dir, Lock_File_Name)
  };
}

export async function Write_Json_Atomic(filePath = "", value = null) {
  if (!filePath) return false;
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now().toString(36)}.${randomBytes(3).toString("hex")}.tmp`;
  const content = `${JSON.stringify(value, null, 2)}\n`;
  const writer = await fs.open(tempPath, "w");
  try {
    await writer.writeFile(content, "utf-8");
    await writer.sync();
  } finally {
    await writer.close();
  }
  for (let attempt = 0; attempt <= Rename_Retry_Delays_Ms.length; attempt += 1) {
    try {
      await fs.rename(tempPath, filePath);
      return true;
    } catch (error) {
      const transient = Transient_Fs_Codes.has(String(error?.code || ""));
      if (!transient || attempt === Rename_Retry_Delays_Ms.length) {
        await fs.unlink(tempPath).catch(() => false);
        throw error;
      }
      await Sleep(Rename_Retry_Delays_Ms[attempt]);
    }
  }
  return false;
}

const Read_Json = async (filePath = "") => {
  if (!filePath) return { status: "missing", value: null };
  try {
    return { status: "ok", value: JSON.parse(await fs.readFile(filePath, "utf-8")) };
  } catch (error) {
    return { status: error?.code === "ENOENT" ? "missing" : "invalid", value: null };
  }
};

const Is_Disabled = (value) => {
  if (value === false || value === 0) return true;
  if (value === undefined || value === null) return false;
  return Disabled_Value_List.includes(String(value).trim().toLowerCase());
};

export async function Load_Config(paths = {}, Hades = null) {
  const read = await Read_Json(paths?.configFile || "");
  if (read.status === "missing") {
    await Write_Json_Atomic(paths?.configFile || "", Default_Config).catch(() => false);
    return { ...Default_Config };
  }
  if (read.status === "invalid" || !read.value || typeof read.value !== "object" || Array.isArray(read.value)) {
    Hades?.W?.("司机社签到配置读不了，本次使用默认配置");
    return { ...Default_Config };
  }
  return { ...Default_Config, ...read.value };
}

export async function Load_Accounts(paths = {}, Hades = null) {
  const read = await Read_Json(paths?.accountsFile || "");
  if (read.status === "missing") {
    await Write_Json_Atomic(paths?.accountsFile || "", Accounts_Template).catch(() => false);
    return [];
  }
  if (read.status === "invalid") {
    Hades?.W?.("司机社账号文件读不了，本次不签到");
    return [];
  }
  const rawList = Array.isArray(read.value) ? read.value : Array.isArray(read.value?.accounts) ? read.value.accounts : [];
  const seen = new Set();
  const accounts = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const username = String(item.username ?? "").trim();
    if (!username || seen.has(username)) continue;
    if (Is_Disabled(item.enabled)) continue;
    seen.add(username);
    accounts.push({
      username,
      password: String(item.password ?? ""),
      passwordEnv: String(item.passwordEnv ?? ""),
      remark: String(item.remark ?? "")
    });
  }
  return accounts;
}

export function Resolve_Password(account = {}) {
  const direct = String(account?.password ?? "");
  if (direct) return direct;
  const envName = String(account?.passwordEnv ?? "").trim();
  if (!envName) return "";
  return String(process.env?.[envName] ?? "");
}
