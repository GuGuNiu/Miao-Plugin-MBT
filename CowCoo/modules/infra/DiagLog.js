import fs from "node:fs";
import path from "node:path";

const Diag_Log = {
  file: null,
  dir: null,
  broken: false,
  date: ""
};

const Date_Key = (now) => {
  const stamp = new Date(now);
  const year = stamp.getFullYear();
  const month = String(stamp.getMonth() + 1).padStart(2, "0");
  const day = String(stamp.getDate()).padStart(2, "0");
  return { year, month, day, key: `${year}-${month}-${day}` };
};

const Resolve_Dir = (ctx) => {
  const comRes = ctx?.MiaoPluginMBT?.Paths?.ComResPath ?? null;
  if (!comRes || typeof comRes !== "string") return null;
  return comRes;
};

const Ensure_File = (dir, key) => {
  if (Diag_Log.broken) return null;
  if (Diag_Log.dir === dir && Diag_Log.date === key && Diag_Log.file) return Diag_Log.file;
  const target = path.join(dir, `diag-${key}.jsonl`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    const handle = fs.openSync(target, "a");
    Diag_Log.file = handle;
    Diag_Log.dir = dir;
    Diag_Log.date = key;
    return handle;
  } catch {
    Diag_Log.broken = true;
    Diag_Log.file = null;
    return null;
  }
};

const Scalar_Only = (value, depth = 0) => {
  if (value === null || value === undefined) return null;
  const type = typeof value;
  if (type === "string") return value.length > 200 ? value.slice(0, 200) : value;
  if (type === "number") return Number.isFinite(value) ? value : null;
  if (type === "boolean") return value;
  if (type === "bigint") return String(value);
  if (depth >= 3) return null;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => Scalar_Only(item, depth + 1));
  if (type === "object") {
    const out = {};
    let count = 0;
    for (const [key, item] of Object.entries(value)) {
      if (count >= 30) break;
      out[key] = Scalar_Only(item, depth + 1);
      count += 1;
    }
    return out;
  }
  return null;
};

export const Write_Diag_Event = (ctx, tag, payload = {}) => {
  try {
    const dir = Resolve_Dir(ctx);
    if (!dir) return false;
    const now = Date.now();
    const { key } = Date_Key(now);
    const handle = Ensure_File(dir, key);
    if (handle === null) return false;
    const record = {
      ts: now,
      kind: "event",
      tag: String(tag ?? "unknown"),
      level: String(payload?.level ?? "info"),
      rid: payload?.rid ? String(payload.rid) : undefined,
      businessName: payload?.businessName ? String(payload.businessName) : undefined,
      data: Scalar_Only(payload?.data ?? {})
    };
    fs.writeSync(handle, JSON.stringify(record) + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
};

export const Write_Diag_Record = (ctx, record) => {
  try {
    const dir = Resolve_Dir(ctx);
    if (!dir) return false;
    const now = Date.now();
    const { key } = Date_Key(now);
    const handle = Ensure_File(dir, key);
    if (handle === null) return false;
    fs.writeSync(handle, JSON.stringify({ ts: now, kind: "render-trace", ...record }) + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
};

export default { Write_Diag_Event, Write_Diag_Record };
