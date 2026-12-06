import crypto from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";
import { Resolve_Hades } from "./Hades.js";

const Pending_Suffix = ".pending";
const Prefix_Read_Bytes = 1024 * 1024;
const Retry_Backoff_Base_Ms = 2000;
const Retry_Backoff_Cap_Ms = 120000;
const Fast_Fail_Kind_Set = new Set(["size-over", "range-mismatch"]);

const Blob_Digest_Start = (size) => crypto.createHash("sha1").update(`blob ${size}\0`);

const Sleep = (ms, signal) =>
  new Promise((resolve) => {
    if (signal?.aborted) return resolve(true);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener?.("abort", onAbort);
      resolve(false);
    }, ms);
    signal?.addEventListener?.("abort", onAbort, { once: true });
  });

const Retry_After_Ms = (headers) => {
  const raw = headers?.get?.("retry-after") ?? null;
  if (!raw) return 0;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(Retry_Backoff_Cap_Ms, Math.round(seconds * 1000));
  const at = Date.parse(raw);
  if (Number.isFinite(at)) return Math.min(Retry_Backoff_Cap_Ms, Math.max(0, at - Date.now()));
  return 0;
};

export function Sisyphus(ctx = {}) {
  const {
    logger = null,
    fetcher = null,
    backoffBaseMs = Retry_Backoff_Base_Ms,
    backoffCapMs = Retry_Backoff_Cap_Ms,
    fileRetryMax = 3,
    digestStart = Blob_Digest_Start,
    pendingSuffix = Pending_Suffix
  } = ctx;
  const Hades = Resolve_Hades(ctx, logger);
  if (typeof fetcher !== "function") {
    const err = new Error("文件下载请求函数未注入");
    err.code = "E_Hermes_Unavailable";
    throw err;
  }
  const fetchOf = fetcher;

  const Size_Of = async (pendingPath) => {
    try {
      const info = await fsp.stat(pendingPath);
      return info.isFile() ? info.size : 0;
    } catch {
      return 0;
    }
  };

  const Attempt_Of = async (urlItem, pendingPath, destPath, size, sha1, onBytes, signal) => {
    let offset = await Size_Of(pendingPath);
    if (offset > size) {
      await fsp.rm(pendingPath, { force: true }).catch(() => {});
      offset = 0;
    }
    let res;
    try {
      res = await fetchOf(urlItem.url, { headers: offset > 0 ? { Range: `bytes=${offset}-` } : {}, signal });
    } catch (err) {
      return { nodeHits: [{ name: urlItem.name, ok: false, status: 0, kind: "network", error: err?.message ?? String(err) }] };
    }
    if (res.status === 429) {
      const retryMs = Retry_After_Ms(res.headers);
      return { retryMs, nodeHits: [{ name: urlItem.name, ok: false, status: 429, kind: "rate-limit", retryMs }] };
    }
    if (res.status === 206) {
      const contentRange = res.headers?.get?.("content-range") ?? "";
      const start = Number(contentRange.match(/bytes\s+(\d+)-/i)?.[1] ?? offset);
      if (start !== offset) {
        return { nodeHits: [{ name: urlItem.name, ok: false, status: 206, kind: "range-mismatch", error: `Content-Range 起点不符: ${start} != ${offset}` }] };
      }
    }
    if (res.status !== 200 && res.status !== 206) {
      return { nodeHits: [{ name: urlItem.name, ok: false, status: res.status, kind: "http", error: `HTTP ${res.status}` }] };
    }
    if (res.status === 200 && offset > 0) {
      offset = 0;
    }
    await fsp.mkdir(path.dirname(destPath), { recursive: true });
    let fileFd = null;
    try {
      fileFd = await fsp.open(pendingPath, offset > 0 ? "r+" : "w");
      const hasher = digestStart(size);
      if (offset > 0) {
        const buf = Buffer.alloc(Math.min(Prefix_Read_Bytes, offset));
        let pos = 0;
        while (pos < offset) {
          const { bytesRead } = await fileFd.read(buf, 0, Math.min(buf.length, offset - pos), pos);
          if (!bytesRead) break;
          hasher.update(buf.subarray(0, bytesRead));
          pos += bytesRead;
        }
        if (pos !== offset) {
          await fileFd.close();
          fileFd = null;
          await fsp.rm(pendingPath, { force: true }).catch(() => {});
          return { nodeHits: [{ name: urlItem.name, ok: false, status: res.status, kind: "pending-corrupt", error: "断点文件前缀读取不完整" }] };
        }
      }
      for await (const chunk of res.body) {
        const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if (offset + data.length > size) {
          return { nodeHits: [{ name: urlItem.name, ok: false, status: res.status, kind: "size-over", error: `响应超出清单尺寸: ${offset + data.length} > ${size}` }] };
        }
        await fileFd.write(data, 0, data.length, offset);
        offset += data.length;
        hasher.update(data);
        onBytes?.(data.length);
      }
      if (offset !== size) {
        return { nodeHits: [{ name: urlItem.name, ok: false, status: res.status, kind: "short-body", error: `响应不完整: ${offset}/${size}` }] };
      }
      const digest = hasher.digest("hex");
      if (sha1 && digest !== sha1) {
        await fileFd.close();
        fileFd = null;
        await fsp.rm(pendingPath, { force: true }).catch(() => {});
        return { nodeHits: [{ name: urlItem.name, ok: false, status: res.status, kind: "sha-mismatch", error: `SHA-1 校验失败: ${digest}` }] };
      }
      await fileFd.close();
      fileFd = null;
      await fsp.rename(pendingPath, destPath);
      return { success: true, bytes: size, nodeHits: [{ name: urlItem.name, ok: true, status: res.status, kind: "done" }] };
    } catch (err) {
      return { nodeHits: [{ name: urlItem.name, ok: false, status: res.status, kind: signal?.aborted ? "aborted" : "stream", error: err?.message ?? String(err) }] };
    } finally {
      if (fileFd) await fileFd.close().catch(() => {});
    }
  };

  const Download = async ({ urls = [], destPath, size, sha1 = null, onBytes = null, signal = null }) => {
    const nodeHits = [];
    if (!Array.isArray(urls) || urls.length === 0) return { success: false, error: "无可用下载节点", attempts: 0, nodeHits };
    if (!Number.isFinite(size) || size < 0) return { success: false, error: "文件尺寸未知", attempts: 0, nodeHits };
    const pendingPath = destPath + pendingSuffix;
    let lastError = "";
    for (let attempt = 1; attempt <= fileRetryMax; attempt++) {
      if (signal?.aborted) return { success: false, aborted: true, error: "任务已中止", attempts: attempt - 1, nodeHits };
      const urlItem = urls[(attempt - 1) % urls.length];
      const result = await Attempt_Of(urlItem, pendingPath, destPath, size, sha1, onBytes, signal);
      nodeHits.push(...result.nodeHits);
      if (result.success) return { success: true, bytes: result.bytes, attempts: attempt, nodeHits };
      if (signal?.aborted) return { success: false, aborted: true, error: result.nodeHits.at(-1)?.error ?? "任务已中止", attempts: attempt, nodeHits };
      lastError = result.nodeHits.at(-1)?.error ?? "下载失败";
      if (Fast_Fail_Kind_Set.has(result.nodeHits.at(-1)?.kind)) return { success: false, error: lastError, attempts: attempt, nodeHits };
      if (attempt < fileRetryMax) {
        const hit = result.nodeHits.at(-1);
        const waitMs = hit?.retryMs > 0 ? Math.min(backoffCapMs, hit.retryMs) : Math.min(backoffCapMs, backoffBaseMs * 2 ** (attempt - 1));
        const interrupted = await Sleep(waitMs, signal);
        if (interrupted) return { success: false, aborted: true, error: "任务已中止", attempts: attempt, nodeHits };
      }
    }
    return { success: false, error: lastError, attempts: fileRetryMax, nodeHits };
  };

  return { Download };
}

export default Sisyphus;
