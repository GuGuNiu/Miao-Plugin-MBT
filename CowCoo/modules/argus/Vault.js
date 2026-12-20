import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes, createHash } from "node:crypto";

const Vault_File_Name = "Argus.json";
const Vault_Version = 1;
const Transient_Fs_Codes = new Set(["EPERM", "EBUSY", "EACCES", "EAGAIN"]);
const Rename_Retry_Delays_Ms = [40, 100];

const Sleep = (ms) => new Promise((resolve) => {
  const timer = setTimeout(resolve, ms);
  timer.unref?.();
});

export function Vault_Paths(options = {}) {
  const { ComResPath = "" } = options;
  const dir = String(ComResPath || "");
  if (!dir) return { dir: "", file: "" };
  return { dir, file: path.join(dir, Vault_File_Name) };
}

export function Host_Of(rawUrlOrHost = "") {
  const raw = String(rawUrlOrHost ?? "").trim();
  if (!raw) return "";
  try {
    const parsed = /^https?:\/\//i.test(raw) ? new URL(raw) : new URL(`https://${raw}`);
    return String(parsed.hostname || "").toLowerCase();
  } catch {
    return raw.replace(/^https?:\/\//i, "").split("/")[0].split("?")[0].split("#")[0].split(":")[0].toLowerCase();
  }
}

export function Proxy_Key(proxy = null) {
  if (!proxy || typeof proxy !== "object" || !proxy.host || !Number(proxy.port)) return "direct";
  const scheme = String(proxy.scheme || "http").toLowerCase();
  const raw = `${scheme}://${String(proxy.host).toLowerCase()}:${Number(proxy.port)}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

export function Normalize_Cookie(item = {}, fallbackHost = "") {
  const rawDomain = String(item.domain || fallbackHost || "").trim();
  const expiresRaw = Number(item.expires);
  const expiresAt = Number.isFinite(expiresRaw) && expiresRaw > 0
    ? Math.round(expiresRaw * 1000)
    : Number(item.expiresAt) > 0
      ? Math.round(Number(item.expiresAt))
      : 0;
  return {
    name: String(item.name || "").trim(),
    value: String(item.value ?? ""),
    domain: rawDomain,
    path: item.path && String(item.path).startsWith("/") ? String(item.path) : "/",
    secure: Boolean(item.secure),
    expiresAt
  };
}

export function Cookie_Line(cookie = {}, fallbackUrl = "") {
  const name = String(cookie.name || "").trim();
  if (!name) return null;
  const rawDomain = String(cookie.domain || "").trim();
  const cleanDomain = rawDomain.replace(/^\.+/, "");
  const targetUrl = cleanDomain && cleanDomain.includes(".") ? `https://${cleanDomain}/` : String(fallbackUrl || "");
  if (!targetUrl) return null;
  const parts = [`${name}=${cookie.value ?? ""}`];
  if (rawDomain.startsWith(".") && cleanDomain.includes(".")) parts.push(`Domain=${cleanDomain}`);
  parts.push(`Path=${cookie.path && String(cookie.path).startsWith("/") ? cookie.path : "/"}`);
  if (cookie.secure) parts.push("Secure");
  const expiresAt = Number(cookie.expiresAt) || 0;
  if (expiresAt > 0) parts.push(`Expires=${new Date(expiresAt).toUTCString()}`);
  return { targetUrl, line: parts.join("; ") };
}

export function Apply_Cookies_To_Jar(jar, cookies = [], fallbackUrl = "") {
  if (!jar || typeof jar.setCookies !== "function") return 0;
  let count = 0;
  for (const cookie of Array.isArray(cookies) ? cookies : []) {
    const built = Cookie_Line(cookie, fallbackUrl);
    if (!built) continue;
    try {
      jar.setCookies(built.targetUrl, built.line);
      count += 1;
    } catch {}
  }
  return count;
}

export function Prune_Cookies(cookies = [], nowMs = Date.now()) {
  return (Array.isArray(cookies) ? cookies : []).filter((item) => item && item.name && !(Number(item.expiresAt) > 0 && Number(item.expiresAt) <= nowMs));
}

export function Prune_Record(record = {}, nowMs = Date.now()) {
  const clearanceExpiresAt = Number(record.clearanceExpiresAt) > nowMs ? Number(record.clearanceExpiresAt) : 0;
  const cookies = Prune_Cookies(record.cookies, nowMs).filter((item) => clearanceExpiresAt > 0);
  const cooldownUntil = Number(record.cooldownUntil) > nowMs ? Number(record.cooldownUntil) : 0;
  return {
    host: String(record.host || "").toLowerCase(),
    cookies,
    userAgent: cookies.length > 0 ? String(record.userAgent || "") : "",
    proxyKey: cookies.length > 0 ? String(record.proxyKey || "") : "",
    solvedAt: Number(record.solvedAt) || 0,
    clearanceExpiresAt,
    cooldownUntil,
    failCount: Math.max(0, Number(record.failCount) || 0),
    lastKind: String(record.lastKind || "")
  };
}

export async function Vault_Read(filePath = "", options = {}) {
  const nowMs = typeof options.now === "function" ? options.now() : Date.now();
  if (!filePath) return new Map();
  let raw = "";
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch (err) {
    if (err?.code === "ENOENT") return new Map();
    return new Map();
  }
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return new Map();
  }
  const hostsRaw = parsed && typeof parsed === "object" && parsed.hosts && typeof parsed.hosts === "object" ? parsed.hosts : {};
  const hosts = new Map();
  for (const [hostKey, value] of Object.entries(hostsRaw)) {
    if (!value || typeof value !== "object") continue;
    const record = Prune_Record({ ...value, host: value.host || hostKey }, nowMs);
    if (!record.host) continue;
    if (record.cookies.length === 0 && record.cooldownUntil <= nowMs) continue;
    hosts.set(record.host, record);
  }
  return hosts;
}

export async function Vault_Write(filePath = "", records = new Map()) {
  if (!filePath) return false;
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const hosts = {};
  for (const [host, record] of records.entries()) hosts[host] = record;
  const content = `${JSON.stringify({ version: Vault_Version, hosts }, null, 2)}\n`;
  const tempPath = `${filePath}.${process.pid}.${Date.now().toString(36)}.${randomBytes(3).toString("hex")}.tmp`;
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

export default { Vault_Paths, Host_Of, Proxy_Key, Normalize_Cookie, Cookie_Line, Apply_Cookies_To_Jar, Prune_Record, Vault_Read, Vault_Write };
