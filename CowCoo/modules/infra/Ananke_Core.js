import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { Resolve_Hades } from "./Hades.js";

export function AnankeCore(ctx = {}) {
  const { getQuantumFlux = null } = ctx;
  const Hades = Resolve_Hades(ctx);

  const File_MD5 = (filePath) =>
    new Promise((resolve, reject) => {
      const hash = crypto.createHash("md5");
      const stream = fs.createReadStream(filePath);
      stream.on("error", (err) => reject(err));
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("end", () => resolve(hash.digest("hex")));
    });

  const Atomic_Copy = async (src, dest) => {
    await fsPromises.mkdir(path.dirname(dest), { recursive: true });
    const tempFile = `${dest}.${process.pid}.${Date.now()}.tmp`;
    try {
      await fsPromises.copyFile(src, tempFile);
      try {
        await fsPromises.rename(tempFile, dest);
      } catch {
        await fsPromises.copyFile(tempFile, dest);
      }
    } finally {
      await fsPromises.rm(tempFile, { force: true }).catch(() => {});
    }
  };

  const Schedule_Defer = (copyTask, defer) => {
    const minMs = Math.max(0, Number(defer?.min) || 0);
    const maxMs = Math.max(minMs, Number(defer?.max) || 0);
    const flux = typeof getQuantumFlux === "function" ? getQuantumFlux() : null;
    if (typeof flux?.Schedule === "function") {
      void flux.Schedule(copyTask, { key: defer?.key || null, minMs, maxMs }).catch((err) => {
        Hades.D(`延迟拷贝任务失败: ${err?.message ?? err}`);
      });
      return;
    }
    const delay = minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
    const timer = setTimeout(() => {
      void copyTask();
    }, delay);
    timer.unref?.();
  };

  const syncCoreFile = async (src, dest, options = {}) => {
    const { checkMd5 = false, defer = null, force = false } = options;
    try {
      let srcStats = null;
      try {
        srcStats = await fsPromises.stat(src);
      } catch (statErr) {
        if (statErr.code === "ENOENT") return { ok: false, changed: false, copied: false, deferred: false, scheduled: false, reason: "source_missing", src, dest };
        throw statErr;
      }
      if (!srcStats.isFile()) return { ok: false, changed: false, copied: false, deferred: false, scheduled: false, reason: "source_missing", src, dest };

      let destStats = null;
      try {
        destStats = await fsPromises.stat(dest);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }

      const shouldCopy = force || !destStats || srcStats.size !== destStats.size || (checkMd5 && (await File_MD5(src)) !== (await File_MD5(dest)));
      if (!shouldCopy) return { ok: true, changed: false, copied: false, deferred: false, scheduled: false, src, dest };

      if (defer?.max > (defer?.min ?? 0)) {
        const copyTask = async () => {
          try {
            await Atomic_Copy(src, dest);
          } catch (err) {
            Hades.D(`延迟拷贝失败: ${err?.message ?? err}`);
          }
        };
        Schedule_Defer(copyTask, defer);
        return { ok: true, changed: true, copied: false, deferred: true, scheduled: true, src, dest };
      }

      await Atomic_Copy(src, dest);
      return { ok: true, changed: true, copied: true, deferred: false, scheduled: false, src, dest };
    } catch (err) {
      Hades.E("同步核心文件失败:", err);
      return { ok: false, changed: false, copied: false, deferred: false, scheduled: false, error: String(err?.message ?? err), src, dest };
    }
  };

  const AnankeCoreSource = { syncCoreFile };
  return AnankeCoreSource;
}
