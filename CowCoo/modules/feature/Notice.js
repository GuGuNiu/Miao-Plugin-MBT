import path from "node:path";
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import { Resolve_Hades } from "../infra/Hades.js";
import { InstanceLock } from "../gitnotice/InstanceLock.js";

const Toast_Merge_Ms = 20000;
const Toast_Attempts = 5;
const Toast_Ready_Max_Retries = 48;
const Toast_State_Version = 2;
const Toast_Ready_Backoff_Ms = [60000, 120000, 300000, 600000, 1800000];
const Toast_Backoff_Ms = [60000, 300000, 900000, 1800000, 3600000];
const Toast_Error_Backoff_Ms = [10000, 30000, 60000, 300000, 600000];
const Toast_Rename_Retry_Delays_Ms = [40, 100];
const Toast_Read_Retry_Delays_Ms = [30, 80];
const Toast_Forward_Title = "咕咕牛公告";
const Toast_Startup_Delay_Ms = 60000;
const Toast_Watch_Debounce_Ms = 2000;
const Toast_Max_Wake_Ms = 86400000;
const Toast_Tick_Ms = 2 * 60 * 60 * 1000;
const Toast_Status = { Queued: "queued", Pending: "pending", Sent: "sent", Failed: "failed", Expired: "expired" };
const Transient_Fs_Codes = new Set(["EPERM", "EBUSY", "EACCES", "EAGAIN"]);
const Scan_Lock = Symbol.for("Yz.CowCoo.MBT.Notice.ScanLock");

let Active = null;

export function Notice(ctx = {}) {
  const { MiaoPluginMBT, Nomos, Ananke, common, oshirase, Hestia, Moirai, CowStore: injectedStore = null } = ctx;

  const Store_Of = () => injectedStore;
  const isStoreReady = () => {
    const store = Store_Of();
    if (!store || store.Backend === "degraded") return false;
    if (typeof store.Domain_State === "function") {
      const info = store.Domain_State("notice");
      if (info.degraded || info.writable === false) return false;
    }
    return typeof store.NT_State_Load === "function" && typeof store.NT_State_Save_Snapshot === "function";
  };

  const Boot_At = Date.now();
  const Startup_Delay_Ms = Math.max(0, Number(ctx?.NoticeStartupDelayMs ?? MiaoPluginMBT?.MBTConfig?.NoticeStartupDelayMs ?? Toast_Startup_Delay_Ms) || 0);
  let Start_Gate_Done = Startup_Delay_Ms <= 0;
  const Manual_Start = Boolean(ctx.NoticeManualStart);
  const Sleep_Ms = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const StatePath = () =>
    MiaoPluginMBT?.Paths?.ToastStatePath || path.join(MiaoPluginMBT?.Paths?.YzPath || MiaoPluginMBT?.Paths?.OpsPath || "", "data", "CowCoo", "Toast", "state.json");
  const BackupStatePath = () => `${StatePath()}.bak`;
  const DataDir = () => path.dirname(StatePath());
  const ToastDir = () => path.join(MiaoPluginMBT?.Paths?.OpsPath || "", "data", "Toast");
  const MemeDir = () => path.join(ToastDir(), "Meme");
  const LockPath = () => path.join(DataDir(), "scan.lock");

  const ToastText = (value) => (Array.isArray(value) ? value.map((item) => String(item ?? "")).join("\n") : String(value ?? ""));
  const ToastLine = (value) => ToastText(value).replace(/\r\n?/g, "\n").trim();
  const ToastImages = (json) => (Array.isArray(json?.images) ? json.images : json?.images ? [json.images] : []);

  const ToastHash = (json) =>
    crypto
      .createHash("sha256")
      .update(JSON.stringify({ title: ToastLine(json?.title), content: ToastLine(json?.content), images: ToastImages(json).map((item) => String(item ?? "").trim()).filter(Boolean) }))
      .digest("hex")
      .slice(0, 16);

  const ToastId = (name, json) => {
    const stem = String(name ?? "").replace(/\.json$/i, "");
    const ms = stem.match(/\d{13}/);
    const sec = stem.match(/\d{10}/);
    if (ms) return ms[0];
    if (sec) return String(Number(sec[0]) * 1000);
    return Number(json?.publishAt) > 0 ? String(Number(json.publishAt)) : `legacy_${ToastHash(json)}`;
  };

  const ToastTime = (name, json, stats) => {
    const raw = String(name ?? "");
    const ms = raw.match(/\d{13}/);
    const sec = raw.match(/\d{10}/);
    return Number(json?.publishAt) > 0 ? Number(json.publishAt) : ms ? Number(ms[0]) : sec ? Number(sec[0]) * 1000 : stats?.mtimeMs || Date.now();
  };

  const ToastExpireAt = (time, json) => {
    const hours = Number(json?.expireHours);
    return hours > 0 ? time + hours * 3600000 : 0;
  };

  const ToastNode = (json) => {
    const parts = [];
    const body = ToastLine(json?.content);
    const title = ToastLine(json?.title);
    const textPart = title ? `【${title}】\n${body}` : body;
    if (textPart) parts.push(textPart);

    for (const raw of ToastImages(json)) {
      const src = String(raw ?? "").trim();
      if (!src) continue;
      let seg = null;
      try {
        if (typeof MiaoPluginMBT?.ToImgSeg === "function") {
          seg = /^(https?|file|base64):\/\//i.test(src)
            ? MiaoPluginMBT.ToImgSeg(src)
            : MiaoPluginMBT.ToImgSeg(path.isAbsolute(src) ? src : path.join(ToastDir(), src), { audit: true, fallbackText: `[图片缺失：${path.basename(src)}]` });
        }
      } catch {
        seg = `[图片缺失：${path.basename(src)}]`;
      }
      if (seg) parts.push(seg);
    }

    return parts.filter((part) => (typeof part === "string" ? part.length > 0 : Boolean(part)));
  };

  const Write_Atomic_File = async (targetPath, content) => {
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.${Date.now().toString(36)}.${crypto.randomBytes(3).toString("hex")}.tmp`;
    try {
      const fh = await fs.open(tmpPath, "w");
      try {
        await fh.writeFile(content, "utf-8");
        await fh.sync();
      } finally {
        await fh.close();
      }
      for (let attempt = 0; attempt <= Toast_Rename_Retry_Delays_Ms.length; attempt += 1) {
        try {
          await fs.rename(tmpPath, targetPath);
          return;
        } catch (err) {
          if (!Transient_Fs_Codes.has(err?.code) || attempt >= Toast_Rename_Retry_Delays_Ms.length) throw err;
          await Sleep_Ms(Toast_Rename_Retry_Delays_Ms[attempt]);
        }
      }
    } finally {
      await fs.rm(tmpPath, { force: true }).catch(() => {});
    }
  };

  const SaveState = async (state) => {
    if (isStoreReady()) {
      const ok = await Store_Of().NT_State_Save_Snapshot({
        cursor: state.cursor,
        delivered: state.delivered,
        signed: state.signed,
        ignored: state.ignored
      });
      if (!ok) throw new Error("公告状态写入数据库失败");
      return;
    }
    const statePath = StatePath();
    const serialized = JSON.stringify({ version: state.version, cursor: state.cursor, delivered: state.delivered, signed: state.signed, ignored: state.ignored }, null, 2);
    await Write_Atomic_File(statePath, serialized);
    await Write_Atomic_File(BackupStatePath(), serialized).catch(() => {});
  };

  const FlushState = async (state) => {
    if (!state.dirty) return;
    await SaveState(state);
    state.dirty = false;
  };

  const SetCell = (state, cell) => {
    const prev = state.delivered[cell.id] || {};
    state.delivered[cell.id] = { ...prev, ...cell };
    state.dirty = true;
  };

  const Sign = (state, hash, at, source) => {
    if (!hash || state.signed[hash]) return;
    state.signed[hash] = { at: Number(at) || Date.now(), source: String(source ?? "") };
    state.dirty = true;
  };

  const ToastCell = (item) => ({
    id: item.id,
    hash: item.hash,
    source: item.source,
    createdAt: item.createdAt,
    publishAt: item.publishAt,
    expireAt: item.expireAt
  });

  const ReclaimState = (state) => {
    let reclaimed = 0;
    if (!state.signed || typeof state.signed !== "object") state.signed = {};
    if (!state.ignored || typeof state.ignored !== "object") state.ignored = {};
    for (const id of Object.keys(state.delivered)) {
      const cell = state.delivered[id];
      if (!cell || typeof cell !== "object") {
        delete state.delivered[id];
        state.dirty = true;
        continue;
      }
      if (String(cell.status ?? "") === Toast_Status.Pending) {
        const at = Number(cell.lastAttemptAt) || Number(cell.updatedAt) || Boot_At;
        state.delivered[id] = { ...cell, status: Toast_Status.Sent, attempts: Math.max(0, Number(cell.attempts) || 0) + 1, sentAt: at, reason: "interrupted", nextAttemptAt: 0, updatedAt: at };
        Sign(state, cell.hash, at, cell.source);
        reclaimed++;
      }
      const current = state.delivered[id];
      const kind = String(current?.status ?? "");
      if ((kind === Toast_Status.Sent || kind === Toast_Status.Failed || kind === Toast_Status.Expired) && current?.hash) {
        Sign(state, current.hash, Number(current.sentAt) || Number(current.updatedAt) || Boot_At, current.source);
      }
    }
    return reclaimed;
  };

  const Read_State_Once = async (filePath) => {
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      if (!raw || !raw.trim()) return { status: "invalid", data: null };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.delivered && typeof parsed.delivered === "object") {
        return { status: "ok", data: parsed };
      }
      return { status: "invalid", data: null };
    } catch (err) {
      if (err?.code === "ENOENT") return { status: "missing", data: null };
      if (err instanceof SyntaxError) return { status: "invalid", data: null };
      return { status: "error", error: err };
    }
  };

  const Read_State_Resilient = async (filePath) => {
    let result = await Read_State_Once(filePath);
    for (let attempt = 0; result.status === "error" && Transient_Fs_Codes.has(result.error?.code) && attempt < Toast_Read_Retry_Delays_Ms.length; attempt += 1) {
      await Sleep_Ms(Toast_Read_Retry_Delays_Ms[attempt]);
      result = await Read_State_Once(filePath);
    }
    return result;
  };

  const Merge_Legacy_State = (target, legacy) => {
    const legacyCursor = Number(legacy?.cursor) || 0;
    if (legacyCursor > 0) {
      target.cursor = target.cursor > 0 ? Math.min(target.cursor, legacyCursor) : legacyCursor;
    }
    for (const [id, cell] of Object.entries(legacy?.delivered || {})) {
      if (!cell || typeof cell !== "object") continue;
      const existing = target.delivered[id];
      if (!existing || (Number(cell.updatedAt) || 0) > (Number(existing.updatedAt) || 0)) {
        target.delivered[id] = { ...cell, id };
      }
    }
    for (const [hash, sign] of Object.entries(legacy?.signed || {})) {
      if (hash && !target.signed[hash] && sign && typeof sign === "object") {
        target.signed[hash] = { at: Number(sign.at) || 0, source: String(sign.source ?? "") };
      }
    }
    for (const [id, hash] of Object.entries(legacy?.ignored || {})) {
      if (id && !target.ignored[id] && typeof hash === "string" && hash) {
        target.ignored[id] = hash;
      }
    }
  };

  const InitState = async () => {
    if (isStoreReady()) {
      const store = Store_Of();
      const loaded = await store.NT_State_Load();
      if (!loaded) throw new Error("公告状态读取数据库失败");
      const state = {
        version: Toast_State_Version,
        cursor: Number(loaded.cursor) || 0,
        delivered: loaded.delivered || {},
        signed: loaded.signed || {},
        ignored: loaded.ignored || {},
        dirty: false,
        isFirstInit: false
      };
      const migrated = typeof store.Meta_Get === "function" ? await store.Meta_Get("notice", "state_migrated").catch(() => "") : "1";
      let isLegacyMigrated = false;
      if (migrated !== "1") {
        const statePath = StatePath();
        const backupPath = BackupStatePath();
        const primary = await Read_State_Resilient(statePath);
        let legacyData = primary.status === "ok" ? primary.data : null;
        if (!legacyData && primary.status === "invalid") {
          const backup = await Read_State_Resilient(backupPath);
          if (backup.status === "ok") legacyData = backup.data;
        }
        if (legacyData) {
          Merge_Legacy_State(state, legacyData);
          isLegacyMigrated = true;
          state.dirty = true;
        }
      }
      const isFreshStore = !(state.cursor > 0) && Object.keys(state.delivered).length === 0 && Object.keys(state.signed).length === 0 && Object.keys(state.ignored).length === 0;
      if (!(state.cursor > 0)) {
        state.cursor = Boot_At;
        state.dirty = true;
      }
      if (isFreshStore && !isLegacyMigrated) {
        state.isFirstInit = true;
      }
      ReclaimState(state);
      await FlushState(state);
      if (migrated !== "1") {
        if (typeof store.Meta_Set === "function") await store.Meta_Set("notice", "state_migrated", "1").catch(() => false);
        if (isLegacyMigrated) {
          const stamp = Date.now().toString(36);
          await fs.rename(StatePath(), `${StatePath()}.merged-${stamp}`).catch(() => {});
          await fs.rename(BackupStatePath(), `${BackupStatePath()}.merged-${stamp}`).catch(() => {});
        }
      }
      return state;
    }

    const statePath = StatePath();
    const primary = await Read_State_Resilient(statePath);
    if (primary.status === "error") throw primary.error;

    if (primary.status === "ok") {
      const state = primary.data;
      state.version = Toast_State_Version;
      const cursor = Number(state.cursor);
      state.dirty = false;
      if (!(cursor > 0)) {
        state.cursor = Boot_At;
        state.dirty = true;
      } else {
        state.cursor = cursor;
      }
      ReclaimState(state);
      await FlushState(state);
      return state;
    }

    if (primary.status === "invalid") {
      const backup = await Read_State_Resilient(BackupStatePath());
      if (backup.status === "ok") {
        const state = backup.data;
        state.version = Toast_State_Version;
        const cursor = Number(state.cursor);
        state.cursor = cursor > 0 ? cursor : Boot_At;
        state.dirty = true;
        ReclaimState(state);
        await FlushState(state);
        return state;
      }
      await fs.copyFile(statePath, `${statePath}.corrupt.${Date.now().toString(36)}`).catch(() => {});
    }

    const state = { version: Toast_State_Version, cursor: Boot_At, delivered: {}, signed: {}, ignored: {}, dirty: true, isFirstInit: primary.status === "missing" };
    ReclaimState(state);
    await FlushState(state);
    return state;
  };

  const Toast_Summary = (patch = {}) => ({ delivered: 0, failed: 0, deferred: 0, expired: 0, skipped: 0, ok: true, ...patch });

  let watcher = null;
  let wakeTimer = null;
  let tickTimer = null;
  let watching = false;
  let paused = false;
  let disposed = false;
  let inFlightScan = null;
  let consecutiveErrors = 0;
  let errorCooldownUntil = 0;
  let regId = "";

  const CloseWatch = () => {
    if (watcher) {
      try {
        watcher.close();
      } catch {}
      watcher = null;
    }
    if (wakeTimer) {
      clearTimeout(wakeTimer);
      wakeTimer = null;
    }
  };

  const Schedule = (delayMs) => {
    if (disposed || paused) return;
    let wait = Math.min(Toast_Max_Wake_Ms, Math.max(1000, Number(delayMs) || 0));
    const now = Date.now();
    if (!Start_Gate_Done) {
      wait = Math.max(wait, Boot_At + Startup_Delay_Ms - now);
    }
    if (errorCooldownUntil > now) {
      wait = Math.max(wait, errorCooldownUntil - now);
    }
    wait = Math.min(Toast_Max_Wake_Ms, Math.max(1000, wait));
    if (wakeTimer) clearTimeout(wakeTimer);
    wakeTimer = setTimeout(() => {
      wakeTimer = null;
      if (disposed || paused) return;
      scan().catch(() => {});
    }, wait);
    wakeTimer.unref();
  };

  const StartTick = () => {
    if (disposed) return;
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      if (disposed || paused) return;
      scan().catch(() => {});
    }, Toast_Tick_Ms);
    tickTimer.unref?.();
  };

  const StartWatch = async () => {
    if (disposed || paused || watching) return;
    watching = true;
    try {
      await fs.mkdir(MemeDir(), { recursive: true });
      if (disposed || paused) {
        watching = false;
        return;
      }
      watcher = fsSync.watch(MemeDir(), { persistent: false }, () => {
        if (disposed || paused) return;
        const delay = errorCooldownUntil > Date.now() ? Math.max(Toast_Watch_Debounce_Ms, errorCooldownUntil - Date.now()) : Toast_Watch_Debounce_Ms;
        Schedule(delay);
      });
      watcher.on("error", () => {
        watching = false;
        CloseWatch();
      });
    } catch {
      watching = false;
      CloseWatch();
    }
  };

  const Build_Forward_Payload = async (nodes) => {
    if (nodes.length <= 1) return nodes[0];
    if (typeof common?.makeForwardMsg === "function") {
      try {
        const merged = await common.makeForwardMsg(null, nodes, `${Toast_Forward_Title}（共 ${nodes.length} 个）`);
        if (merged) return merged;
      } catch (err) {
      }
    }
    return nodes.flatMap((node, idx) => (idx === 0 ? node : ["\n\n", ...node]));
  };

  async function ScanOnce(now, simulated = false) {
    if (disposed) return Toast_Summary({ ok: false, reason: "disposed" });
    const dir = MemeDir();
    let entries = [];
    try {
      entries = (await Ananke.readDir(dir)).filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".json") && !entry.name.startsWith("."));
    } catch {
      return Toast_Summary();
    }

    const state = await InitState();
    if (disposed) return Toast_Summary({ ok: false, reason: "disposed" });

    const due = [];
    const seen = new Set();
    const summary = Toast_Summary();
    let nextWake = 0;

    for (const entry of entries) {
      const filePath = path.join(dir, entry.name);
      let json = null;
      let stats = null;
      try {
        json = JSON.parse(await fs.readFile(filePath, "utf-8"));
        stats = await Ananke.stat(filePath);
      } catch {}
      if (!json) continue;

      const hash = ToastHash(json);
      const id = ToastId(entry.name, json);
      const cell = state.delivered[id] || null;
      const attempts = Math.max(0, Number(cell?.attempts) || 0);
      const readyRetries = Math.max(0, Number(cell?.readyRetries) || 0);
      const status = String(cell?.status ?? "");
      const time = ToastTime(entry.name, json, stats);
      const expireAt = ToastExpireAt(time, json);
      const publishAt = Number(json?.publishAt) > 0 ? Number(json.publishAt) : 0;
      const item = { id, hash, source: entry.name, createdAt: Number(cell?.createdAt) || now, publishAt, expireAt };

      if (status === Toast_Status.Sent || status === Toast_Status.Failed || state.signed[hash]) {
        summary.skipped++;
        continue;
      }

      if (state.cursor > 0 && !cell && time < state.cursor) {
        const mtime = Math.floor(Number(stats?.mtimeMs) || 0);
        if (state.isFirstInit || state.ignored?.[id] === hash || !(mtime > state.cursor)) {
          if (state.ignored?.[id] !== hash) {
            state.ignored[id] = hash;
            state.dirty = true;
          }
          summary.skipped++;
          continue;
        }
      }

      const expiredSettled = status === Toast_Status.Expired && String(cell?.hash ?? hash) === hash && Number(cell?.publishAt) === publishAt && Number(cell?.expireAt) === expireAt;
      if (expiredSettled) {
        summary.skipped++;
        continue;
      }

      if (expireAt > 0 && now > expireAt) {
        SetCell(state, { ...ToastCell(item), status: Toast_Status.Expired, attempts, reason: "expired", updatedAt: now });
        Sign(state, hash, now, entry.name);
        summary.expired++;
        continue;
      }

      const retryAt = Number(cell?.nextAttemptAt) || 0;
      let notBefore = Math.max(publishAt, retryAt);
      if (!cell) notBefore = Math.max(notBefore, (stats?.mtimeMs || now) + Toast_Merge_Ms);

      if (now < notBefore) {
        if (!cell || status !== Toast_Status.Queued || Number(cell?.nextAttemptAt) !== notBefore) {
          SetCell(state, { ...ToastCell(item), status: Toast_Status.Queued, attempts, readyRetries, nextAttemptAt: notBefore, updatedAt: now });
        }
        summary.deferred++;
        nextWake = nextWake ? Math.min(nextWake, notBefore) : notBefore;
        continue;
      }

      if (seen.has(id) || seen.has(hash)) {
        summary.skipped++;
        continue;
      }
      seen.add(id);
      seen.add(hash);
      due.push({ ...item, json, attempts, readyRetries, time });
    }

    if (!due.length) {
      await FlushState(state);
      if (!simulated && !disposed && nextWake) Schedule(nextWake - Date.now());
      return summary;
    }

    due.sort((a, b) => a.time - b.time || String(a.source).localeCompare(String(b.source)));

    const sendQueue = [];
    const hollow = [];
    const invalid = [];
    for (const item of due) {
      try {
        const node = ToastNode(item.json);
        if (node.length) sendQueue.push({ item, node });
        else hollow.push(item);
      } catch {
        invalid.push(item);
      }
    }
    for (const item of hollow) {
      SetCell(state, { ...ToastCell(item), status: Toast_Status.Expired, attempts: item.attempts, reason: "empty", updatedAt: now });
      Sign(state, item.hash, now, item.source);
      summary.expired++;
    }
    for (const item of invalid) {
      SetCell(state, { ...ToastCell(item), status: Toast_Status.Failed, attempts: item.attempts, reason: "invalid_node", updatedAt: now });
      Sign(state, item.hash, now, item.source);
      summary.failed++;
    }
    if (!sendQueue.length) {
      await FlushState(state);
      if (!simulated && !disposed && nextWake) Schedule(nextWake - Date.now());
      return summary;
    }

    const nodes = sendQueue.map((row) => row.node);
    const msg = await Build_Forward_Payload(nodes);

    if (disposed) {
      await FlushState(state);
      return Toast_Summary({ ok: false, reason: "disposed" });
    }

    for (const row of sendQueue) {
      SetCell(state, { ...ToastCell(row.item), status: Toast_Status.Pending, attempts: row.item.attempts + 1, lastAttemptAt: now, nextAttemptAt: 0, updatedAt: now });
    }
    await FlushState(state);

    let res = null;
    try {
      res = typeof oshirase === "function" ? await oshirase(msg, { one: true, attempts: 1, waitMs: 0 }) : { ok: false, reason: "no_mastermsg", retryable: false };
    } catch (err) {
      if (!simulated && !disposed && nextWake) Schedule(nextWake - Date.now());
      throw err;
    }

    const finishedAt = simulated ? now : Date.now();
    const ok = !!res?.ok;
    const target = res?.target ? String(res.target) : undefined;
    const retryable = res?.retryable === true;
    const reason = String(res?.reason || (ok ? "" : "send_fail"));

    for (const row of sendQueue) {
      const item = row.item;
      if (ok) {
        SetCell(state, { ...ToastCell(item), status: Toast_Status.Sent, attempts: item.attempts + 1, readyRetries: 0, sentAt: finishedAt, target, reason: undefined, lastAttemptAt: finishedAt, nextAttemptAt: 0, updatedAt: finishedAt });
        Sign(state, item.hash, finishedAt, item.source);
        summary.delivered++;
        continue;
      }
      if (retryable && item.readyRetries + 1 < Toast_Ready_Max_Retries) {
        const nextAttemptAt = finishedAt + Toast_Ready_Backoff_Ms[Math.min(item.readyRetries, Toast_Ready_Backoff_Ms.length - 1)];
        SetCell(state, { ...ToastCell(item), status: Toast_Status.Queued, attempts: item.attempts, readyRetries: item.readyRetries + 1, reason, lastAttemptAt: finishedAt, nextAttemptAt, updatedAt: finishedAt });
        summary.deferred++;
        nextWake = nextWake ? Math.min(nextWake, nextAttemptAt) : nextAttemptAt;
        continue;
      }
      const attempts = item.attempts + 1;
      if (retryable || attempts >= Toast_Attempts) {
        SetCell(state, { ...ToastCell(item), status: Toast_Status.Failed, attempts, readyRetries: retryable ? item.readyRetries + 1 : item.readyRetries, reason, lastAttemptAt: finishedAt, nextAttemptAt: 0, updatedAt: finishedAt });
        Sign(state, item.hash, finishedAt, item.source);
        summary.failed++;
        continue;
      }
      const nextAttemptAt = finishedAt + Toast_Backoff_Ms[Math.min(attempts, Toast_Backoff_Ms.length) - 1];
      SetCell(state, { ...ToastCell(item), status: Toast_Status.Queued, attempts, readyRetries: item.readyRetries, reason, lastAttemptAt: finishedAt, nextAttemptAt, updatedAt: finishedAt });
      summary.deferred++;
      nextWake = nextWake ? Math.min(nextWake, nextAttemptAt) : nextAttemptAt;
    }

    try {
      await FlushState(state);
    } catch (err) {
      Resolve_Hades(ctx).E("公告状态落盘失败:", err);
    }

    if (!ok) {
      const line = `公告发送失败: ${reason} (${sendQueue.length} 条, ${retryable ? "待重试" : "已计次"})`;
      if (!retryable) Resolve_Hades(ctx).W(line);
    }
    if (!simulated && !disposed && nextWake) Schedule(nextWake - Date.now());
    return summary;
  }

  async function scan(options = {}) {
    if (disposed) return Toast_Summary({ ok: false, reason: "disposed" });
    if (options?.resume) paused = false;
    if (paused) return Toast_Summary({ ok: false, reason: "paused" });
    const lock = (globalThis[Scan_Lock] ??= { running: false });
    if (!Nomos?.isDeployed) return Toast_Summary({ ok: false, reason: "not_deployed" });
    if (lock.running) return Toast_Summary({ ok: false, reason: "busy" });
    const simulated = Number(options?.now) > 0;
    const now = simulated ? Number(options.now) : Date.now();
    if (!Start_Gate_Done) {
      const gateAt = Boot_At + Startup_Delay_Ms;
      if (now < gateAt) {
        if (!simulated) Schedule(gateAt - now);
        return Toast_Summary({ ok: false, reason: "startup_grace" });
      }
      Start_Gate_Done = true;
    }
    lock.running = true;
    const guard = InstanceLock({ lockFile: LockPath() });
    let held = null;
    try {
      held = await guard.Acquire();
    } catch {}
    if (!held?.ok) {
      lock.running = false;
      return Toast_Summary({ ok: false, reason: "busy" });
    }
    const runTask = (async () => {
      try {
        await StartWatch();
        if (disposed) return Toast_Summary({ ok: false, reason: "disposed" });
        const result = await ScanOnce(now, simulated);
        consecutiveErrors = 0;
        errorCooldownUntil = 0;
        return result;
      } catch (err) {
        consecutiveErrors += 1;
        const backoff = Toast_Error_Backoff_Ms[Math.min(consecutiveErrors - 1, Toast_Error_Backoff_Ms.length - 1)];
        errorCooldownUntil = Date.now() + backoff;
        Resolve_Hades(ctx).E("公告扫描失败:", err);
        if (!simulated && !disposed) Schedule(backoff);
        return Toast_Summary({ ok: false, reason: "scan_error" });
      } finally {
        await guard.Release().catch(() => false);
        lock.running = false;
      }
    })();
    inFlightScan = runTask;
    try {
      return await runTask;
    } finally {
      if (inFlightScan === runTask) inFlightScan = null;
    }
  }

  const pause = () => {
    paused = true;
    CloseWatch();
    watching = false;
    return inFlightScan ? inFlightScan.catch(() => {}) : Promise.resolve();
  };

  const resume = async (options = {}) => {
    if (disposed) return Toast_Summary({ ok: false, reason: "disposed" });
    paused = false;
    if (options.scanNow !== false) return await scan(options);
    if (Nomos?.isDeployed) {
      if (!Start_Gate_Done) Schedule(Boot_At + Startup_Delay_Ms - Date.now());
      else await StartWatch();
    }
    return Toast_Summary();
  };

  const dispose = () => {
    disposed = true;
    paused = true;
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    CloseWatch();
    watching = false;
    if (regId) {
      Hestia?.unregister?.(regId);
      regId = "";
    }
    if (Active === instance) Active = null;
    return inFlightScan ? inFlightScan.catch(() => {}) : Promise.resolve();
  };

  const instance = { scan, pause, resume, dispose, terminate: dispose };
  if (Active && Active !== instance) {
    try {
      Active.dispose();
    } catch {}
  }
  Active = instance;
  if (Hestia?.registerStrong) {
    const gen = typeof Moirai?.currentGen === "number" ? Moirai.currentGen : 0;
    regId = `Notice:${gen}:${Date.now()}`;
    Hestia.registerStrong("Notice", regId, instance, () => dispose());
  }
  if (!Manual_Start) {
    StartTick();
    scan().catch(() => {});
  }
  return instance;
}

export function dispose() {
  try {
    Active?.dispose();
  } catch {}
  Active = null;
}

export default { Notice, dispose };
