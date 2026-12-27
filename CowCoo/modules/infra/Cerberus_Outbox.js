import crypto from "node:crypto";
import { Resolve_Hades } from "./Hades.js";

const Outbox_States = new Set([
  "pending",
  "sending",
  "retry_wait",
  "sent",
  "failed",
  "delivery_unknown",
  "suppressed_restart_abandoned"
]);
const Default_Retry_Ms = 5000;
const Default_Max_Age_Ms = 3600000;
const Default_Max_Attempts = 3;

export function CerberusOutbox(ctx = {}) {
  const { CerberusStore = null, Store = CerberusStore?.Store ?? null, nowFn = Date.now, maxAttempts = Default_Max_Attempts } = ctx;
  const Hades = Resolve_Hades(ctx);

  const isWritable = () => Boolean(CerberusStore?.isWritable?.() ?? (Store?.Backend === "sql" && !Store?.Is_Degraded?.("cerberus")));
  const isDegraded = () => Boolean(CerberusStore?.isDegraded?.() ?? (!Store || Store.Backend === "degraded" || Store.Is_Degraded?.("cerberus")));

  const Alloc_Fence = (conn) => {
    const row = conn
      .prepare("INSERT INTO cb_meta(key,value) VALUES('fencing_seq','1') ON CONFLICT(key) DO UPDATE SET value=CAST(CAST(cb_meta.value AS INTEGER) + 1 AS TEXT) RETURNING CAST(value AS INTEGER) AS seq")
      .get();
    return Number(row?.seq) || 1;
  };

  const Enqueue = (entry = {}) => {
    if (!isWritable()) {
      return { ok: false, degraded: isDegraded(), reason: "store_unavailable" };
    }
    const channel = String(entry.channel ?? "").trim();
    const target = String(entry.target ?? "").trim();
    const taskId = String(entry.taskId ?? "").trim();
    if (!channel) return { ok: false, reason: "missing_channel" };
    let payloadJson = "{}";
    try {
      payloadJson = JSON.stringify(entry.payload ?? {});
      if (typeof payloadJson !== "string") throw new Error("invalid");
    } catch {
      return { ok: false, reason: "invalid_payload" };
    }
    const now = Number(nowFn()) || Date.now();
    const outboxId = String(entry.outboxId ?? "").trim() || `cbx_${now.toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
    const nextRetryAt = Number.isFinite(Number(entry.nextRetryAt)) ? Number(entry.nextRetryAt) : now;

    return Store.Sync_Tx((conn) => {
      const existing = conn.prepare("SELECT outbox_id,state FROM cb_outbox WHERE outbox_id=?").get(outboxId);
      if (existing) {
        return { ok: true, outboxId: existing.outbox_id, state: existing.state, duplicated: true };
      }
      conn
        .prepare(
          "INSERT INTO cb_outbox(outbox_id,task_id,channel,target,payload_json,state,attempts,next_retry_at,fencing_token,created_at,updated_at,sent_at,last_error) VALUES(?,?,?,?,?,'pending',0,?,0,?,?,0,'')"
        )
        .run(outboxId, taskId, channel, target, payloadJson, nextRetryAt, now, now);
      return { ok: true, outboxId, state: "pending", duplicated: false };
    });
  };

  const Claim_Send = (outboxId) => {
    if (!isWritable()) return { ok: false, degraded: isDegraded(), reason: "store_unavailable" };
    const now = Number(nowFn()) || Date.now();
    return Store.Sync_Tx((conn) => {
      const current = conn.prepare("SELECT * FROM cb_outbox WHERE outbox_id=?").get(String(outboxId ?? ""));
      if (!current) return { ok: false, reason: "not_found" };
      if (current.state !== "pending" && current.state !== "retry_wait") {
        return { ok: false, reason: `invalid_state:${current.state}` };
      }
      const fencingToken = Alloc_Fence(conn);
      const nextAttempts = Number(current.attempts) + 1;
      const upd = conn
        .prepare("UPDATE cb_outbox SET state='sending',fencing_token=?,attempts=?,updated_at=? WHERE outbox_id=? AND state IN ('pending','retry_wait')")
        .run(fencingToken, nextAttempts, now, current.outbox_id);
      if (Number(upd.changes) !== 1) return { ok: false, reason: "claim_conflict" };
      return {
        ok: true,
        outboxId: current.outbox_id,
        taskId: current.task_id,
        channel: current.channel,
        target: current.target,
        payload: JSON.parse(current.payload_json || "{}"),
        attempts: nextAttempts,
        fencingToken
      };
    });
  };

  const Mark_Sent = (outboxId, fencingToken) => {
    if (!isWritable()) return { ok: false, degraded: isDegraded() };
    const now = Number(nowFn()) || Date.now();
    return Store.Sync_Tx((conn) => {
      const upd = conn
        .prepare("UPDATE cb_outbox SET state='sent',sent_at=?,updated_at=?,last_error='' WHERE outbox_id=? AND fencing_token=? AND state='sending'")
        .run(now, now, String(outboxId ?? ""), Number(fencingToken));
      return Number(upd.changes) === 1 ? { ok: true, state: "sent" } : { ok: false, reason: "stale_fence" };
    });
  };

  const Mark_Retry = (outboxId, fencingToken, delayMs = Default_Retry_Ms, errorText = "") => {
    if (!isWritable()) return { ok: false, degraded: isDegraded() };
    const now = Number(nowFn()) || Date.now();
    const waitMs = Math.max(0, Number(delayMs) || Default_Retry_Ms);
    const errStr = String(errorText ?? "").slice(0, 500);
    return Store.Sync_Tx((conn) => {
      const row = conn.prepare("SELECT attempts,fencing_token,state FROM cb_outbox WHERE outbox_id=?").get(String(outboxId ?? ""));
      if (!row || Number(row.fencing_token) !== Number(fencingToken) || row.state !== "sending") {
        return { ok: false, reason: "stale_fence" };
      }
      const nextState = row.attempts >= maxAttempts ? "failed" : "retry_wait";
      const nextRetryAt = nextState === "retry_wait" ? now + waitMs : 0;
      const upd = conn
        .prepare("UPDATE cb_outbox SET state=?,next_retry_at=?,updated_at=?,last_error=? WHERE outbox_id=? AND fencing_token=? AND state='sending'")
        .run(nextState, nextRetryAt, now, errStr, String(outboxId ?? ""), Number(fencingToken));
      return Number(upd.changes) === 1 ? { ok: true, state: nextState, nextRetryAt } : { ok: false, reason: "stale_fence" };
    });
  };

  const Mark_Failed = (outboxId, fencingToken, errorText = "") => {
    if (!isWritable()) return { ok: false, degraded: isDegraded() };
    const now = Number(nowFn()) || Date.now();
    const errStr = String(errorText ?? "").slice(0, 500);
    return Store.Sync_Tx((conn) => {
      const upd = conn
        .prepare("UPDATE cb_outbox SET state='failed',updated_at=?,last_error=? WHERE outbox_id=? AND fencing_token=? AND state='sending'")
        .run(now, errStr, String(outboxId ?? ""), Number(fencingToken));
      return Number(upd.changes) === 1 ? { ok: true, state: "failed" } : { ok: false, reason: "stale_fence" };
    });
  };

  const Mark_Delivery_Unknown = (outboxId, fencingToken, errorText = "ambiguous_send") => {
    if (!isWritable()) return { ok: false, degraded: isDegraded() };
    const now = Number(nowFn()) || Date.now();
    const errStr = String(errorText ?? "").slice(0, 500);
    return Store.Sync_Tx((conn) => {
      const upd = conn
        .prepare("UPDATE cb_outbox SET state='delivery_unknown',updated_at=?,last_error=? WHERE outbox_id=? AND fencing_token=? AND state='sending'")
        .run(now, errStr, String(outboxId ?? ""), Number(fencingToken));
      return Number(upd.changes) === 1 ? { ok: true, state: "delivery_unknown" } : { ok: false, reason: "stale_fence" };
    });
  };

  const Deliver_One = async (outboxId, senderFn) => {
    if (typeof senderFn !== "function") return { ok: false, reason: "missing_sender" };
    const claim = Claim_Send(outboxId);
    if (!claim.ok) return { ok: true, skipped: true, via: "outbox", state: "skipped", reason: claim.reason, outboxId: String(outboxId ?? "") };
    try {
      const result = await senderFn(claim);
      const failed = result === false || result?.ok === false;
      const ambiguous = Boolean(result?.ambiguous);
      if (ambiguous) {
        Mark_Delivery_Unknown(claim.outboxId, claim.fencingToken, result?.error || "ambiguous_delivery");
        return { ok: false, via: "outbox", outboxId: claim.outboxId, state: "delivery_unknown", ambiguous: true, result };
      }
      if (failed) {
        if (result?.retriable !== false) {
          const settled = Mark_Retry(claim.outboxId, claim.fencingToken, result?.retryDelayMs ?? Default_Retry_Ms, result?.error || "send_failed");
          return { ok: false, via: "outbox", outboxId: claim.outboxId, state: settled.state, result };
        }
        Mark_Failed(claim.outboxId, claim.fencingToken, result?.error || "send_failed");
        return { ok: false, via: "outbox", outboxId: claim.outboxId, state: "failed", result };
      }
      Mark_Sent(claim.outboxId, claim.fencingToken);
      return { ok: true, via: "outbox", outboxId: claim.outboxId, state: "sent", result };
    } catch (error) {
      const ambiguous = Boolean(error?.ambiguous) || /ECONNRESET|ETIMEDOUT|socket hang up/i.test(String(error?.message ?? ""));
      if (ambiguous) {
        Mark_Delivery_Unknown(claim.outboxId, claim.fencingToken, error?.message || error || "ambiguous_send");
        return { ok: false, via: "outbox", outboxId: claim.outboxId, state: "delivery_unknown", ambiguous: true, error };
      }
      const settled = Mark_Retry(claim.outboxId, claim.fencingToken, Default_Retry_Ms, error?.message || error || "send_exception");
      return { ok: false, via: "outbox", outboxId: claim.outboxId, state: settled.state, error };
    }
  };

  const Deliver_Direct = async (entry = {}, senderFn) => {
    const claim = {
      outboxId: String(entry?.outboxId || ""),
      taskId: String(entry?.taskId || ""),
      channel: String(entry?.channel || ""),
      target: String(entry?.target || ""),
      payload: entry?.payload ?? {},
      attempts: 1,
      fencingToken: 0
    };
    const result = await senderFn(claim);
    return {
      ok: result !== false && result?.ok !== false,
      via: "direct",
      outboxId: claim.outboxId,
      duplicated: false,
      result
    };
  };

  const Deliver = async (entry = {}, senderFn = null) => {
    if (typeof senderFn !== "function") return { ok: false, via: "outbox", reason: "missing_sender" };
    let queued = null;
    if (isWritable()) {
      try {
        queued = Enqueue(entry);
      } catch (error) {
        if (entry.allowVolatile !== true) return { ok: false, via: "outbox", reason: "enqueue_failed", error };
      }
      if (queued?.ok) {
        if (queued.duplicated && queued.state === "sent") {
          return { ok: true, via: "outbox", outboxId: queued.outboxId, state: "sent", duplicated: true, skipped: true };
        }
        const delivered = await Deliver_One(queued.outboxId, senderFn);
        if (delivered.error) throw delivered.error;
        return { ...delivered, duplicated: Boolean(queued.duplicated) };
      }
      if (entry.allowVolatile !== true) {
        return { ok: false, via: "outbox", outboxId: queued?.outboxId ?? entry.outboxId ?? null, reason: queued?.reason || "enqueue_failed" };
      }
    } else if (entry.allowVolatile !== true) {
      return { ok: false, via: "outbox", reason: "store_unavailable", degraded: isDegraded() };
    }
    return Deliver_Direct(entry, senderFn);
  };

  const Recover_On_Boot = (options = {}) => {
    if (!isWritable()) {
      return { ok: false, degraded: isDegraded(), unknownCount: 0, abandonedCount: 0, readyItems: [] };
    }
    const now = Number(options.nowMs ?? nowFn()) || Date.now();
    const maxAgeMs = Math.max(1000, Number(options.maxAgeMs ?? Default_Max_Age_Ms) || Default_Max_Age_Ms);
    const limit = Math.max(1, Math.min(500, Math.round(Number(options.limit ?? 100))));
    const inPlaceReload = options.reload === true;
    return Store.Sync_Tx((conn) => {
      const unknownRes = conn
        .prepare("UPDATE cb_outbox SET state='delivery_unknown',updated_at=?,last_error='interrupted_while_sending' WHERE state='sending'")
        .run(now);
      const staleCandidates = conn
        .prepare("SELECT outbox_id,payload_json,created_at FROM cb_outbox WHERE state IN ('pending','retry_wait')")
        .all();
      let abandonedCount = 0;
      for (const row of staleCandidates) {
        let suppress = false;
        try {
          const parsed = JSON.parse(row.payload_json || "{}");
          suppress = parsed?.suppressOnRestart === true;
        } catch {}
        if (now - Number(row.created_at) > maxAgeMs || (suppress && !inPlaceReload)) {
          conn
            .prepare("UPDATE cb_outbox SET state='suppressed_restart_abandoned',updated_at=?,last_error='restart_suppressed' WHERE outbox_id=? AND state IN ('pending','retry_wait')")
            .run(now, row.outbox_id);
          abandonedCount += 1;
        }
      }
      const readyRows = conn
        .prepare("SELECT * FROM cb_outbox WHERE state IN ('pending','retry_wait') AND next_retry_at<=? ORDER BY created_at, outbox_id LIMIT ?")
        .all(now, limit);
      return {
        ok: true,
        degraded: false,
        unknownCount: Number(unknownRes.changes || 0),
        abandonedCount,
        readyItems: readyRows.map((row) => ({
          outboxId: row.outbox_id,
          taskId: row.task_id,
          channel: row.channel,
          target: row.target,
          state: row.state,
          attempts: row.attempts,
          payload: JSON.parse(row.payload_json || "{}")
        }))
      };
    });
  };

  const Process_Ready = async (senderFn, options = {}) => {
    if (typeof senderFn !== "function" || !isWritable()) {
      return { ok: false, processed: 0, sent: 0, unknown: 0, retried: 0, failed: 0 };
    }
    const now = Number(options.nowMs ?? nowFn()) || Date.now();
    const limit = Math.max(1, Math.min(100, Math.round(Number(options.limit ?? 20))));
    const readyList = Store.Conn
      .prepare("SELECT outbox_id FROM cb_outbox WHERE state IN ('pending','retry_wait') AND next_retry_at<=? ORDER BY created_at, outbox_id LIMIT ?")
      .all(now, limit);
    let sent = 0;
    let unknown = 0;
    let retried = 0;
    let failed = 0;
    for (const item of readyList) {
      const delivered = await Deliver_One(item.outbox_id, senderFn);
      if (delivered.state === "sent") sent += 1;
      else if (delivered.state === "delivery_unknown") unknown += 1;
      else if (delivered.state === "retry_wait") retried += 1;
      else if (delivered.state === "failed") failed += 1;
    }
    return { ok: true, processed: readyList.length, sent, unknown, retried, failed };
  };

  const Get = (outboxId) => {
    if (isDegraded() || Store?.Backend !== "sql" || !Store?.Conn) return null;
    const row = Store.Conn.prepare("SELECT * FROM cb_outbox WHERE outbox_id=?").get(String(outboxId ?? ""));
    if (!row) return null;
    return { ...row, payload: JSON.parse(row.payload_json || "{}") };
  };

  const Count_By_State = () => {
    if (isDegraded() || Store?.Backend !== "sql" || !Store?.Conn) return {};
    const rows = Store.Conn.prepare("SELECT state, COUNT(*) AS total FROM cb_outbox GROUP BY state").all();
    return Object.fromEntries(rows.map((r) => [r.state, Number(r.total)]));
  };

  const Prune_Stale = (keepDays = 7) => {
    if (!isWritable()) return 0;
    const cutoff = (Number(nowFn()) || Date.now()) - Math.max(1, Number(keepDays) || 7) * 86400000;
    return Store.Sync_Tx((conn) => {
      const deleteResult = conn
        .prepare("DELETE FROM cb_outbox WHERE updated_at<? AND state IN ('sent','failed','suppressed_restart_abandoned')")
        .run(cutoff);
      return Number(deleteResult.changes || 0);
    });
  };

  return {
    isWritable,
    isDegraded,
    Enqueue,
    Claim_Send,
    Mark_Sent,
    Mark_Retry,
    Mark_Failed,
    Mark_Delivery_Unknown,
    Deliver_One,
    Deliver,
    Recover_On_Boot,
    Process_Ready,
    Get,
    Count_By_State,
    Prune_Stale
  };
}

export { Outbox_States };

export default { CerberusOutbox, Outbox_States };
