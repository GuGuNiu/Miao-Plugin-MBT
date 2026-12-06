import crypto from "node:crypto";
import { Resolve_Hades } from "./Hades.js";

const Fence_Meta_Key = "fencing_seq";
const Active_Task_States = ["queued", "running", "retry_wait", "suspended"];
const Dispatchable_States = new Set(["queued", "retry_wait", "suspended"]);
const Terminal_Task_States = new Set(["succeeded", "failed", "cancelled"]);
const Default_Lease_Ms = 60000;
const Default_Dedupe_TTL_Ms = 3600000;
const Default_Page_Limit = 100;

const Serialize_Payload = (payload) => {
  try {
    const json = JSON.stringify(payload ?? {});
    return typeof json === "string" ? { ok: true, json } : { ok: false, json: "" };
  } catch {
    return { ok: false, json: "" };
  }
};

export function CerberusStore(ctx = {}) {
  const { Store = null, nowFn = Date.now } = ctx;
  const Hades = Resolve_Hades(ctx);
  let maxLocalFence = 0;

  const isDegraded = () => {
    if (!Store) return true;
    if (Store.Backend === "degraded") return true;
    if (Store.Is_Degraded?.("cerberus")) return true;
    const domainInfo = Store.Domain_State?.("cerberus");
    if (domainInfo && domainInfo.degraded) return true;
    return false;
  };

  const isWritable = () => {
    if (isDegraded()) return false;
    if (Store.Backend !== "sql") return false;
    const domainInfo = Store.Domain_State?.("cerberus");
    if (domainInfo && domainInfo.writable === false) return false;
    return true;
  };

  const Degraded_Reason = () => Store?.Domain_State?.("cerberus")?.reason || (Store?.Backend !== "sql" ? `backend:${Store?.Backend ?? "none"}` : "degraded");

  const Alloc_Fence_In_Tx = (conn) => {
    const row = conn
      .prepare(
        "INSERT INTO cb_meta(key,value) VALUES(?,CAST(? AS TEXT)) ON CONFLICT(key) DO UPDATE SET value=CAST(MAX(CAST(cb_meta.value AS INTEGER), ?) + 1 AS TEXT) RETURNING CAST(value AS INTEGER) AS seq"
      )
      .get(Fence_Meta_Key, String(maxLocalFence + 1), maxLocalFence);
    const seq = Number(row?.seq) || maxLocalFence + 1;
    if (seq > maxLocalFence) maxLocalFence = seq;
    return maxLocalFence;
  };

  const Next_Fence = () => {
    if (!isWritable()) return 0;
    return Store.Sync_Tx((conn) => Alloc_Fence_In_Tx(conn));
  };

  const Enqueue_Durable = (task = {}) => {
    if (task?.durable !== true) {
      return { ok: false, reason: "non_durable", degraded: false };
    }
    if (!isWritable()) {
      return { ok: false, reason: Degraded_Reason(), degraded: isDegraded() };
    }
    const kind = String(task.kind ?? "").trim();
    const channel = String(task.channel ?? "").trim();
    if (!kind || !channel) {
      return { ok: false, reason: "invalid_task", degraded: false };
    }
    const encoded = Serialize_Payload(task.payload ?? {});
    if (!encoded.ok) {
      return { ok: false, reason: "invalid_payload", degraded: false };
    }
    const now = Number(nowFn()) || Date.now();
    const taskId = String(task.taskId ?? "").trim() || `cbt_${now.toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
    const priority = Math.max(0, Math.min(4, Math.round(Number(task.priority ?? 2))));
    const orderingKey = String(task.orderingKey ?? "").trim();
    const dedupeKey = String(task.dedupeKey ?? "").trim();
    const maxAttempts = Math.max(1, Math.round(Number(task.maxAttempts ?? 3)));
    const nextRunAt = Number.isFinite(Number(task.nextRunAt)) ? Number(task.nextRunAt) : now;
    const dedupeTtlMs = Math.max(1000, Number(task.dedupeTtlMs ?? Default_Dedupe_TTL_Ms) || Default_Dedupe_TTL_Ms);
    const generation = Math.max(0, Math.round(Number(task.generation ?? 0)));

    try {
      return Store.Sync_Tx((conn) => {
        if (dedupeKey) {
          const hit = conn.prepare("SELECT task_id,state,expires_at FROM cb_dedupe WHERE dedupe_key=?").get(dedupeKey);
          if (hit && hit.expires_at > now && hit.state === "active") {
            return { ok: false, duplicated: true, reason: "duplicate_active", existingTaskId: hit.task_id };
          }
        }
        const fencingToken = Alloc_Fence_In_Tx(conn);
        const ins = conn
          .prepare(
            "INSERT INTO cb_task(task_id,kind,channel,priority,state,ordering_key,dedupe_key,fencing_token,payload_json,attempts,max_attempts,next_run_at,lease_until,created_at,updated_at,finished_at,last_error,generation) VALUES(?,?,?,?, 'queued', ?,?,?,?, 0, ?, ?, 0, ?, ?, 0, '', ?) ON CONFLICT(task_id) DO NOTHING"
          )
          .run(taskId, kind, channel, priority, orderingKey, dedupeKey, fencingToken, encoded.json, maxAttempts, nextRunAt, now, now, generation);
        if (Number(ins.changes) === 0) {
          return { ok: false, duplicated: true, reason: "task_exists", existingTaskId: taskId };
        }
        if (dedupeKey) {
          conn
            .prepare("INSERT INTO cb_dedupe(dedupe_key,task_id,state,expires_at) VALUES(?,?, 'active', ?) ON CONFLICT(dedupe_key) DO UPDATE SET task_id=excluded.task_id,state='active',expires_at=excluded.expires_at")
            .run(dedupeKey, taskId, now + dedupeTtlMs);
        }
        return { ok: true, taskId, fencingToken };
      });
    } catch (err) {
      Hades?.D?.(`调度任务入库失败: ${err?.message ?? err}`);
      return { ok: false, reason: String(err?.message ?? err), degraded: isDegraded() };
    }
  };

  const Claim_Dispatch = (taskId, options = {}) => {
    if (!isWritable()) return { ok: false, reason: Degraded_Reason(), degraded: isDegraded() };
    const now = Number(nowFn()) || Date.now();
    const leaseMs = Math.max(1000, Number(options.leaseMs ?? Default_Lease_Ms) || Default_Lease_Ms);
    const attemptId = `cba_${now.toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
    try {
      return Store.Sync_Tx((conn) => {
        const current = conn.prepare("SELECT task_id,state,attempts,max_attempts FROM cb_task WHERE task_id=?").get(taskId);
        if (!current) return { ok: false, reason: "not_found" };
        if (!Dispatchable_States.has(current.state)) {
          return { ok: false, reason: `invalid_state:${current.state}` };
        }
        if (current.attempts >= current.max_attempts) {
          conn
            .prepare("UPDATE cb_task SET state='failed',updated_at=?,finished_at=?,last_error='max_attempts_reached' WHERE task_id=?")
            .run(now, now, taskId);
          return { ok: false, reason: "max_attempts_reached" };
        }
        const fencingToken = Alloc_Fence_In_Tx(conn);
        const nextAttempts = Number(current.attempts) + 1;
        const upd = conn
          .prepare("UPDATE cb_task SET state='running',fencing_token=?,attempts=?,lease_until=?,updated_at=? WHERE task_id=? AND state IN ('queued','retry_wait','suspended')")
          .run(fencingToken, nextAttempts, now + leaseMs, now, taskId);
        if (Number(upd.changes) !== 1) return { ok: false, reason: "claim_conflict" };
        conn
          .prepare("INSERT INTO cb_attempt(attempt_id,task_id,fencing_token,started_at,ended_at,outcome,error,metrics_json) VALUES(?,?,?,?,0,'running','','{}')")
          .run(attemptId, taskId, fencingToken, now);
        return { ok: true, taskId, attemptId, fencingToken, attempts: nextAttempts, leaseUntil: now + leaseMs };
      });
    } catch (err) {
      return { ok: false, reason: String(err?.message ?? err), degraded: isDegraded() };
    }
  };

  const Heartbeat = (taskId, fencingToken, leaseMs = Default_Lease_Ms) => {
    if (!isWritable()) return { ok: false, reason: Degraded_Reason(), degraded: isDegraded() };
    const now = Number(nowFn()) || Date.now();
    const extendMs = Math.max(1000, Number(leaseMs) || Default_Lease_Ms);
    return Store.Sync_Tx((conn) => {
      const upd = conn
        .prepare("UPDATE cb_task SET lease_until=?,updated_at=? WHERE task_id=? AND fencing_token=? AND state='running'")
        .run(now + extendMs, now, taskId, Number(fencingToken));
      return Number(upd.changes) === 1 ? { ok: true, leaseUntil: now + extendMs } : { ok: false, reason: "stale_fence" };
    });
  };

  const Settle_Task = (taskId, fencingToken, outcome, detail = {}) => {
    if (!isWritable()) return { ok: false, reason: Degraded_Reason(), degraded: isDegraded() };
    const nextState = String(outcome ?? "").trim();
    if (!Terminal_Task_States.has(nextState) && nextState !== "retry_wait" && nextState !== "suspended") {
      return { ok: false, reason: "invalid_outcome" };
    }
    const now = Number(nowFn()) || Date.now();
    const errorText = String(detail.error ?? "").slice(0, 1000);
    const retryDelayMs = Math.max(0, Number(detail.retryDelayMs ?? 0) || 0);
    const nextRunAt = nextState === "retry_wait" ? now + retryDelayMs : 0;
    const finishedAt = Terminal_Task_States.has(nextState) ? now : 0;
    const metricsJson = Serialize_Payload(detail.metrics ?? {}).json || "{}";
    return Store.Sync_Tx((conn) => {
      const row = conn.prepare("SELECT dedupe_key,fencing_token FROM cb_task WHERE task_id=?").get(taskId);
      if (!row) return { ok: false, reason: "not_found" };
      if (Number(row.fencing_token) !== Number(fencingToken)) {
        return { ok: false, reason: "stale_fence" };
      }
      const upd = conn
        .prepare("UPDATE cb_task SET state=?,lease_until=0,next_run_at=?,updated_at=?,finished_at=?,last_error=? WHERE task_id=? AND fencing_token=?")
        .run(nextState, nextRunAt, now, finishedAt, errorText, taskId, Number(fencingToken));
      if (Number(upd.changes) !== 1) return { ok: false, reason: "stale_fence" };
      conn
        .prepare("UPDATE cb_attempt SET ended_at=?,outcome=?,error=?,metrics_json=? WHERE task_id=? AND fencing_token=?")
        .run(now, nextState, errorText, metricsJson, taskId, Number(fencingToken));
      if (Terminal_Task_States.has(nextState) && row.dedupe_key) {
        conn.prepare("UPDATE cb_dedupe SET state='done',expires_at=? WHERE dedupe_key=? AND task_id=?").run(now, row.dedupe_key, taskId);
      }
      return { ok: true, state: nextState, taskId };
    });
  };

  const Recover_Page = (options = {}) => {
    if (isDegraded() || Store?.Backend !== "sql" || !Store?.Conn) {
      return { ok: false, degraded: isDegraded(), items: [], nextCursor: "", hasMore: false };
    }
    const now = Number(options.nowMs ?? nowFn()) || Date.now();
    const limit = Math.max(1, Math.min(500, Math.round(Number(options.limit ?? Default_Page_Limit))));
    const cursor = String(options.cursor ?? "");
    return Store.Sync_Tx((conn) => {
      const expiredRows = conn
        .prepare("SELECT task_id,attempts,max_attempts,dedupe_key FROM cb_task WHERE state='running' AND lease_until>0 AND lease_until<? AND task_id>? ORDER BY task_id LIMIT ?")
        .all(now, cursor, limit);
      for (const expired of expiredRows) {
        const nextFence = Alloc_Fence_In_Tx(conn);
        if (expired.attempts >= expired.max_attempts) {
          conn
            .prepare("UPDATE cb_task SET state='failed',fencing_token=?,lease_until=0,updated_at=?,finished_at=?,last_error='lease_expired' WHERE task_id=? AND state='running'")
            .run(nextFence, now, now, expired.task_id);
          if (expired.dedupe_key) {
            conn.prepare("UPDATE cb_dedupe SET state='done',expires_at=? WHERE dedupe_key=? AND task_id=?").run(now, expired.dedupe_key, expired.task_id);
          }
        } else {
          conn
            .prepare("UPDATE cb_task SET state='retry_wait',fencing_token=?,lease_until=0,next_run_at=?,updated_at=? WHERE task_id=? AND state='running'")
            .run(nextFence, now, now, expired.task_id);
        }
      }
      const rows = conn
        .prepare("SELECT * FROM cb_task WHERE state IN ('queued','retry_wait','suspended') AND next_run_at<=? AND task_id>? ORDER BY task_id LIMIT ?")
        .all(now, cursor, limit + 1);
      const hasMore = rows.length > limit;
      const pageItems = (hasMore ? rows.slice(0, limit) : rows).map((row) => ({
        taskId: row.task_id,
        kind: row.kind,
        channel: row.channel,
        priority: row.priority,
        state: row.state,
        orderingKey: row.ordering_key,
        dedupeKey: row.dedupe_key,
        fencingToken: row.fencing_token,
        payload: JSON.parse(row.payload_json || "{}"),
        attempts: row.attempts,
        maxAttempts: row.max_attempts,
        nextRunAt: row.next_run_at,
        createdAt: row.created_at,
        generation: row.generation
      }));
      const nextCursor = pageItems.length > 0 ? pageItems[pageItems.length - 1].taskId : cursor;
      return { ok: true, degraded: false, items: pageItems, nextCursor, hasMore };
    });
  };

  const Get_Task = (taskId) => {
    if (isDegraded() || Store?.Backend !== "sql" || !Store?.Conn) return null;
    const row = Store.Conn.prepare("SELECT * FROM cb_task WHERE task_id=?").get(String(taskId ?? ""));
    if (!row) return null;
    return {
      ...row,
      payload: (() => {
        try {
          return JSON.parse(row.payload_json || "{}");
        } catch {
          return {};
        }
      })()
    };
  };

  const Save_Runtime = (runtimeKey, value, fencingToken = 0) => {
    if (!isWritable()) return { ok: false, reason: Degraded_Reason(), degraded: isDegraded() };
    const encoded = Serialize_Payload(value ?? {});
    if (!encoded.ok) return { ok: false, reason: "invalid_payload" };
    const now = Number(nowFn()) || Date.now();
    return Store.Sync_Tx((conn) => {
      const fence = fencingToken > 0 ? Number(fencingToken) : Alloc_Fence_In_Tx(conn);
      conn
        .prepare("INSERT INTO cb_runtime(runtime_key,value_json,fencing_token,updated_at) VALUES(?,?,?,?) ON CONFLICT(runtime_key) DO UPDATE SET value_json=excluded.value_json,fencing_token=excluded.fencing_token,updated_at=excluded.updated_at")
        .run(String(runtimeKey), encoded.json, fence, now);
      return { ok: true, fencingToken: fence };
    });
  };

  const Read_Runtime = (runtimeKey) => {
    if (isDegraded() || Store?.Backend !== "sql" || !Store?.Conn) return null;
    const row = Store.Conn.prepare("SELECT * FROM cb_runtime WHERE runtime_key=?").get(String(runtimeKey));
    if (!row) return null;
    try {
      return { value: JSON.parse(row.value_json || "{}"), fencingToken: row.fencing_token, updatedAt: row.updated_at };
    } catch {
      return null;
    }
  };

  const Prune_History = (keepDays = 7) => {
    if (!isWritable()) return 0;
    const cutoff = (Number(nowFn()) || Date.now()) - Math.max(1, Number(keepDays) || 7) * 86400000;
    return Store.Sync_Tx((conn) => {
      const r1 = conn.prepare("DELETE FROM cb_attempt WHERE ended_at>0 AND ended_at<?").run(cutoff);
      const r2 = conn.prepare("DELETE FROM cb_task WHERE finished_at>0 AND finished_at<? AND state IN ('succeeded','failed','cancelled')").run(cutoff);
      const r3 = conn.prepare("DELETE FROM cb_dedupe WHERE expires_at<?").run(Number(nowFn()) || Date.now());
      return Number(r1.changes || 0) + Number(r2.changes || 0) + Number(r3.changes || 0);
    });
  };

  return {
    Store,
    isDegraded,
    isWritable,
    Next_Fence,
    Enqueue_Durable,
    Claim_Dispatch,
    Heartbeat,
    Settle_Task,
    Recover_Page,
    Get_Task,
    Save_Runtime,
    Read_Runtime,
    Prune_History
  };
}

export { Active_Task_States, Terminal_Task_States };

export default { CerberusStore };
