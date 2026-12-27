export function Weather_Repo(ctx) {
  const { state, Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run, AU_Cache_Target_Map, AU_Cache_Target } = ctx;

  const Au_Cache_Get = async (cacheKey, now = Date.now()) => {
    if (!cacheKey || state.backend === "degraded") return null;
    const target = AU_Cache_Target(cacheKey);
    const nowMs = Number(now) || Date.now();
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM weather." + target.table + " WHERE cache_key=? AND expires_at>?", [cacheKey, nowMs]);
      return row || null;
    }
    return File_Read(() => {
      const row = state.file[target.table]?.[cacheKey];
      if (!row || (Number(row.expires_at) || 0) <= nowMs) return null;
      return { ...row };
    });
  };

  const Au_Cache_Set = async (entry = {}) => {
    if (!Is_Domain_Writable("weather") || !entry.cache_key) return false;
    const target = AU_Cache_Target(entry.cache_key);
    const record = {
      cache_key: String(entry.cache_key),
      payload: typeof entry.payload === "string" ? entry.payload : JSON.stringify(entry.payload ?? {}),
      fetched_at: Number(entry.fetched_at) || Date.now(),
      expires_at: Number(entry.expires_at) || Date.now(),
      source: String(entry.source ?? ""),
      source_kind: String(entry.source_kind ?? ""),
      observed_at: String(entry.observed_at ?? "")
    };
    if (state.backend === "sql") {
      return Tx((conn) => {
        const columns = target.columns.join(",");
        const marks = target.columns.map(() => "?").join(",");
        const updates = target.columns.filter((key) => key !== "cache_key").map((key) => key + "=excluded." + key).join(",");
        Sql_Run(
          conn,
          "INSERT INTO weather." + target.table + "(" + columns + ") VALUES(" + marks + ") ON CONFLICT(cache_key) DO UPDATE SET " + updates,
          target.columns.map((key) => record[key])
        );
        return true;
      });
    }
    return File_Write(() => {
      if (!state.file[target.table]) state.file[target.table] = {};
      state.file[target.table][record.cache_key] = Object.fromEntries(target.columns.map((key) => [key, record[key]]));
      return true;
    });
  };

  const Au_Cache_Delete = async (cacheKey) => {
    if (!Is_Domain_Writable("weather") || !cacheKey) return false;
    const target = AU_Cache_Target(cacheKey);
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(conn, "DELETE FROM weather." + target.table + " WHERE cache_key=?", [cacheKey]);
        return true;
      });
    }
    return File_Write(() => {
      if (state.file[target.table]) delete state.file[target.table][cacheKey];
      return true;
    });
  };

  const Au_Cache_Prune = async (now = Date.now(), options = {}) => {
    if (!Is_Domain_Writable("weather")) return 0;
    const nowMs = Number(now) || Date.now();
    const providerKeepDays = Math.max(1, Number(options.providerKeepDays) || 30);
    const providerCutoff = nowMs - providerKeepDays * 86400000;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        for (const target of Object.values(AU_Cache_Target_Map)) {
          const result = Sql_Run(conn, "DELETE FROM weather." + target.table + " WHERE expires_at <= ?", [nowMs]);
          removed += Number(result.changes) || 0;
        }
        if (options.pruneProviders !== false) {
          const providerResult = Sql_Run(conn, "DELETE FROM weather.auster_provider_state WHERE last_success_at < ? AND next_retry_at < ?", [providerCutoff, providerCutoff]);
          removed += Number(providerResult.changes) || 0;
        }
      });
      return removed;
    }
    return File_Write(() => {
      let removed = 0;
      for (const target of Object.values(AU_Cache_Target_Map)) {
        for (const [cacheKey, row] of Object.entries(state.file[target.table] || {})) {
          if ((Number(row?.expires_at) || 0) <= nowMs) {
            delete state.file[target.table][cacheKey];
            removed += 1;
          }
        }
      }
      if (options.pruneProviders !== false) {
        for (const [reqKey, row] of Object.entries(state.file.auster_provider_state || {})) {
          if ((Number(row?.last_success_at) || 0) < providerCutoff && (Number(row?.next_retry_at) || 0) < providerCutoff) {
            delete state.file.auster_provider_state[reqKey];
            removed += 1;
          }
        }
      }
      return removed;
    });
  };

  const Au_Provider_Get = async (requestKey) => {
    if (!requestKey || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      return Sql_Get(state.db, "SELECT * FROM weather.auster_provider_state WHERE request_key=?", [requestKey]) || null;
    }
    return File_Read(() => (state.file.auster_provider_state?.[requestKey] ? { ...state.file.auster_provider_state[requestKey] } : null));
  };

  const Au_Provider_Save = async (entry = {}) => {
    if (!Is_Domain_Writable("weather") || !entry.request_key) return false;
    const record = {
      request_key: String(entry.request_key),
      etag: String(entry.etag ?? ""),
      last_modified: String(entry.last_modified ?? ""),
      provider_expires_at: Number(entry.provider_expires_at) || 0,
      fail_count: Number(entry.fail_count) || 0,
      next_retry_at: Number(entry.next_retry_at) || 0,
      disabled: entry.disabled ? 1 : 0,
      last_success_at: Number(entry.last_success_at) || 0
    };
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO weather.auster_provider_state(request_key,etag,last_modified,provider_expires_at,fail_count,next_retry_at,disabled,last_success_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(request_key) DO UPDATE SET etag=excluded.etag,last_modified=excluded.last_modified,provider_expires_at=excluded.provider_expires_at,fail_count=excluded.fail_count,next_retry_at=excluded.next_retry_at,disabled=excluded.disabled,last_success_at=excluded.last_success_at",
          [record.request_key, record.etag, record.last_modified, record.provider_expires_at, record.fail_count, record.next_retry_at, record.disabled, record.last_success_at]
        );
        return true;
      });
    }
    return File_Write(() => {
      if (!state.file.auster_provider_state) state.file.auster_provider_state = {};
      state.file.auster_provider_state[record.request_key] = record;
      return true;
    });
  };

  const Au_Provider_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM weather.auster_provider_state ORDER BY request_key");
    return File_Read(() => Object.values(state.file.auster_provider_state || {}).map((item) => ({ ...item })));
  };

  return {
    Au_Cache_Get,
    Au_Cache_Set,
    Au_Cache_Delete,
    Au_Cache_Prune,
    Au_Provider_Get,
    Au_Provider_Save,
    Au_Provider_List
  };
}
