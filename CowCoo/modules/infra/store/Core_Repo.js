export function Core_Repo(ctx) {
  const { state, Tx, Sync_Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run, Meta_Table } = ctx;

  const Meta_Get = async (schema, key) => {
    const table = Meta_Table[schema];
    if (!table || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT value FROM " + schema + "." + table + " WHERE key=?", [key]);
      return row ? row.value : null;
    }
    return File_Read(() => state.file[table]?.[key] ?? null);
  };

  const Meta_Set = async (schema, key, value) => {
    const table = Meta_Table[schema];
    if (!table || !Is_Domain_Writable(schema)) return false;
    const text = String(value ?? "");
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO " + schema + "." + table + "(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, text]);
      });
      return true;
    }
    return File_Write(() => {
      const target = (state.file[table] = state.file[table] ?? {});
      target[key] = text;
      return true;
    });
  };

  const KV_Get = async (kvKey = "", now = Date.now()) => {
    const key = String(kvKey ?? "").trim();
    if (!key || state.backend === "degraded") return null;
    const nowMs = Number(now) || Date.now();
    if (state.backend === "sql") {
      const row = Sql_Get(
        state.db,
        "SELECT value_text,expires_at,updated_at FROM main.core_kv WHERE kv_key=? AND (expires_at=0 OR expires_at>?)",
        [key, nowMs]
      );
      return row ? String(row.value_text ?? "") : null;
    }
    return File_Read(() => {
      const entry = state.file.core_kv?.[key];
      if (!entry) return null;
      const expiresAt = Number(entry.expires_at) || 0;
      if (expiresAt > 0 && expiresAt <= nowMs) return null;
      return String(entry.value_text ?? "");
    });
  };

  const KV_Set = async (kvKey = "", value = "", options = {}) => {
    const key = String(kvKey ?? "").trim();
    if (!key || !Is_Domain_Writable("main")) return false;
    const now = Number(options.now) || Date.now();
    const ttlMs = Number(options.ttlMs);
    const expiresAtRaw = Number(options.expiresAt);
    const expiresAt = Number.isFinite(expiresAtRaw) && expiresAtRaw >= 0
      ? Math.round(expiresAtRaw)
      : Number.isFinite(ttlMs) && ttlMs > 0
        ? now + Math.round(ttlMs)
        : 0;
    const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO main.core_kv(kv_key,value_text,expires_at,updated_at) VALUES(?,?,?,?) ON CONFLICT(kv_key) DO UPDATE SET value_text=excluded.value_text,expires_at=excluded.expires_at,updated_at=excluded.updated_at",
          [key, text, expiresAt, now]
        );
      });
      return true;
    }
    return File_Write(() => {
      if (!state.file.core_kv || typeof state.file.core_kv !== "object") state.file.core_kv = {};
      state.file.core_kv[key] = { kv_key: key, value_text: text, expires_at: expiresAt, updated_at: now };
      return true;
    });
  };

  const KV_Delete = async (kvKey = "") => {
    const key = String(kvKey ?? "").trim();
    if (!key || !Is_Domain_Writable("main")) return false;
    if (state.backend === "sql") {
      let removed = false;
      await Tx((conn) => {
        removed = (Number(Sql_Run(conn, "DELETE FROM main.core_kv WHERE kv_key=?", [key]).changes) || 0) > 0;
      });
      return removed;
    }
    return File_Write(() => {
      if (!state.file.core_kv || !Object.prototype.hasOwnProperty.call(state.file.core_kv, key)) return false;
      delete state.file.core_kv[key];
      return true;
    });
  };

  const KV_List_Prefix = async (prefix = "", now = Date.now()) => {
    const prefixText = String(prefix ?? "");
    if (!prefixText || state.backend === "degraded") return [];
    const nowMs = Number(now) || Date.now();
    if (state.backend === "sql") {
      return Sql_All(
        state.db,
        "SELECT kv_key,value_text,expires_at,updated_at FROM main.core_kv WHERE kv_key LIKE ? AND (expires_at=0 OR expires_at>?)",
        [prefixText + "%", nowMs]
      );
    }
    return File_Read(() =>
      Object.values(state.file.core_kv || {})
        .filter((entry) => String(entry?.kv_key ?? "").startsWith(prefixText) && ((Number(entry?.expires_at) || 0) === 0 || Number(entry.expires_at) > nowMs))
        .map((entry) => ({ ...entry }))
    );
  };

  const KV_Prune = async (now = Date.now()) => {
    if (!Is_Domain_Writable("main")) return 0;
    const nowMs = Number(now) || Date.now();
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed = Number(Sql_Run(conn, "DELETE FROM main.core_kv WHERE expires_at>0 AND expires_at<=?", [nowMs]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      let removed = 0;
      for (const [key, entry] of Object.entries(state.file.core_kv || {})) {
        const expiresAt = Number(entry?.expires_at) || 0;
        if (expiresAt > 0 && expiresAt <= nowMs) {
          delete state.file.core_kv[key];
          removed += 1;
        }
      }
      return removed;
    });
  };

  const CB_Prune = async (options = {}) => {
    if (!Is_Domain_Writable("cerberus")) return 0;
    const now = Number(options.now) || Date.now();
    const keepDays = Math.max(1, Number(options.keepDays) || 7);
    const outboxKeepDays = Math.max(1, Number(options.outboxKeepDays) || keepDays);
    const taskCutoff = now - keepDays * 86400000;
    const outboxCutoff = now - outboxKeepDays * 86400000;
    if (state.backend === "sql") {
      return Number(
        Sync_Tx((conn) => {
          const attemptResult = Sql_Run(conn, "DELETE FROM cerberus.cb_attempt WHERE ended_at>0 AND ended_at<?", [taskCutoff]);
          const taskResult = Sql_Run(conn, "DELETE FROM cerberus.cb_task WHERE finished_at>0 AND finished_at<? AND state IN ('succeeded','failed','cancelled')", [taskCutoff]);
          const dedupeResult = Sql_Run(conn, "DELETE FROM cerberus.cb_dedupe WHERE expires_at<?", [now]);
          const outboxResult = Sql_Run(conn, "DELETE FROM cerberus.cb_outbox WHERE updated_at<? AND state IN ('sent','failed','suppressed_restart_abandoned')", [outboxCutoff]);
          return (Number(attemptResult.changes) || 0) + (Number(taskResult.changes) || 0) + (Number(dedupeResult.changes) || 0) + (Number(outboxResult.changes) || 0);
        })
      ) || 0;
    }
    return File_Write(() => {
      let removed = 0;
      const beforeAttempt = state.file.cb_attempt.length;
      state.file.cb_attempt = state.file.cb_attempt.filter((row) => !(Number(row?.ended_at) > 0 && Number(row.ended_at) < taskCutoff));
      removed += beforeAttempt - state.file.cb_attempt.length;
      const terminal = new Set(["succeeded", "failed", "cancelled"]);
      const beforeTask = state.file.cb_task.length;
      state.file.cb_task = state.file.cb_task.filter((row) => !(Number(row?.finished_at) > 0 && Number(row.finished_at) < taskCutoff && terminal.has(row.state)));
      removed += beforeTask - state.file.cb_task.length;
      for (const [entryKey, row] of Object.entries(state.file.cb_dedupe || {})) {
        if ((Number(row?.expires_at) || 0) < now) {
          delete state.file.cb_dedupe[entryKey];
          removed += 1;
        }
      }
      const outboxTerminal = new Set(["sent", "failed", "suppressed_restart_abandoned"]);
      const beforeOutbox = state.file.cb_outbox.length;
      state.file.cb_outbox = state.file.cb_outbox.filter((row) => !(Number(row?.updated_at) < outboxCutoff && outboxTerminal.has(row.state)));
      removed += beforeOutbox - state.file.cb_outbox.length;
      return removed;
    });
  };

  return {
    Meta_Get,
    Meta_Set,
    KV_Get,
    KV_Set,
    KV_Delete,
    KV_List_Prefix,
    KV_Prune,
    CB_Prune
  };
}
