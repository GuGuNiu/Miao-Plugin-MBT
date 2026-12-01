import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const Lock_File_Encoding = "utf-8";
const Stale_Retry_Limit = 2;
const Invalid_Read_Retry_Limit = 2;
const Invalid_Read_Backoff_Ms = 25;
const Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function InstanceLock(options = {}) {
  const { lockFile = "", pid = process.pid } = options;
  const nonce = randomUUID();
  let held = false;

  const Probe_Holder = (holderPid) => {
    if (!Number.isInteger(holderPid) || holderPid <= 0) return false;
    try {
      process.kill(holderPid, 0);
      return true;
    } catch (err) {
      return err?.code === "EPERM";
    }
  };

  const Empty_Holder = (status) => ({ status, pid: 0, nonce: "" });

  const Read_Holder = async () => {
    if (!lockFile) return Empty_Holder("missing");
    let rawText;
    try {
      rawText = await fs.readFile(lockFile, Lock_File_Encoding);
    } catch (err) {
      return Empty_Holder(err?.code === "ENOENT" ? "missing" : "invalid");
    }
    const text = rawText.trim();
    if (/^\d+$/.test(text)) {
      const holderPid = Number(text);
      if (Number.isSafeInteger(holderPid) && holderPid > 0) return { status: "ok", pid: holderPid, nonce: "" };
    }
    try {
      const holder = JSON.parse(text);
      if (!Number.isSafeInteger(holder?.pid) || holder.pid <= 0) return Empty_Holder("invalid");
      if (typeof holder.nonce !== "string" || !holder.nonce) return Empty_Holder("invalid");
      return { status: "ok", pid: holder.pid, nonce: holder.nonce };
    } catch {
      return Empty_Holder("invalid");
    }
  };

  const Same_Holder = (left, right) => left.status === "ok" && right.status === "ok" && left.pid === right.pid && left.nonce === right.nonce;

  const Write_Lock = async () => {
    await fs.mkdir(path.dirname(lockFile), { recursive: true });
    const fh = await fs.open(lockFile, "wx");
    try {
      try {
        await fh.writeFile(JSON.stringify({ pid, nonce }), Lock_File_Encoding);
        await fh.sync();
      } finally {
        await fh.close();
      }
    } catch (err) {
      await fs.unlink(lockFile).catch(() => false);
      throw err;
    }
  };

  const Reclaim_Stale = async expected => {
    const reclaimFile = `${lockFile}.reclaim`;
    let fh;
    try {
      fh = await fs.open(reclaimFile, "wx");
    } catch {
      return false;
    }
    try {
      const latest = await Read_Holder();
      if (!Same_Holder(expected, latest) || Probe_Holder(latest.pid)) return false;
      await fs.unlink(lockFile);
      return true;
    } catch {
      return false;
    } finally {
      await fh.close().catch(() => {});
      await fs.unlink(reclaimFile).catch(() => {});
    }
  };

  const Acquire = async () => {
    if (!lockFile) return { ok: false, reason: "no_lock_file" };
    if (held) return { ok: true, pid, adopted: false };
    for (let attempt = 0; attempt <= Stale_Retry_Limit; attempt += 1) {
      try {
        await Write_Lock();
        held = true;
        return { ok: true, pid, adopted: false };
      } catch (err) {
        if (err?.code !== "EEXIST") return { ok: false, reason: "open_failed" };
        let holder = await Read_Holder();
        for (let readAttempt = 0; holder.status === "invalid" && readAttempt < Invalid_Read_Retry_Limit; readAttempt += 1) {
          await Sleep(Invalid_Read_Backoff_Ms);
          holder = await Read_Holder();
        }
        if (holder.status === "missing") continue;
        if (holder.status !== "ok") return { ok: false, reason: "locked", holder: 0 };
        if (holder.pid === pid) return { ok: false, reason: "locked", holder: holder.pid };
        if (Probe_Holder(holder.pid)) return { ok: false, reason: "locked", holder: holder.pid };
        if (!(await Reclaim_Stale(holder))) return { ok: false, reason: "locked", holder: holder.pid };
      }
    }
    const holder = await Read_Holder();
    return { ok: false, reason: "locked", holder: holder.pid };
  };

  const Release = async () => {
    if (!held) return false;
    held = false;
    if (!lockFile) return false;
    const holder = await Read_Holder();
    if (holder.status !== "ok" || holder.pid !== pid || holder.nonce !== nonce) return false;
    return await fs.unlink(lockFile).then(() => true).catch(() => false);
  };

  return { Acquire, Release };
}

export default { InstanceLock };
