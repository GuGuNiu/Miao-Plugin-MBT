export function Filter_Guard_Repo(ctx) {
  const { state, Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run } = ctx;

  const Fl_Ban_Normalize = (rowList = []) => {
    const out = [];
    for (const row of Array.isArray(rowList) ? rowList : []) {
      const gid = String(row?.gid ?? "").trim();
      if (!gid) continue;
      out.push({ gid, created_at: String(row?.created_at ?? row?.timestamp ?? "") });
    }
    return out;
  };

  const Fl_Ban_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT gid,created_at FROM filter.fl_banlist ORDER BY gid").map((row) => ({ gid: row.gid, created_at: row.created_at }));
    return File_Read(() => state.file.fl_banlist.map((row) => ({ ...row })));
  };

  const FL_Ban_Add = async (gid = "", createdAt = new Date().toISOString()) => {
    const key = String(gid ?? "").trim();
    if (!key || !Is_Domain_Writable("filter")) return false;
    const stamp = String(createdAt || new Date().toISOString());
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(conn, "INSERT INTO filter.fl_banlist(gid,created_at) VALUES(?,?) ON CONFLICT(gid) DO UPDATE SET created_at=excluded.created_at", [key, stamp]);
        return true;
      });
    }
    return File_Write(() => {
      const index = state.file.fl_banlist.findIndex((item) => item.gid === key);
      if (index >= 0) state.file.fl_banlist[index] = { gid: key, created_at: stamp };
      else state.file.fl_banlist.push({ gid: key, created_at: stamp });
      return true;
    });
  };

  const FL_Ban_Remove = async (gid = "") => {
    const key = String(gid ?? "").trim();
    if (!key || !Is_Domain_Writable("filter")) return false;
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(conn, "DELETE FROM filter.fl_banlist WHERE gid=?", [key]);
        return true;
      });
    }
    return File_Write(() => {
      state.file.fl_banlist = state.file.fl_banlist.filter((item) => item.gid !== key);
      return true;
    });
  };

  const Fl_Ban_ReplaceAll = async (rowList = []) => {
    if (!Is_Domain_Writable("filter")) return false;
    const rows = Fl_Ban_Normalize(rowList);
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(conn, "DELETE FROM filter.fl_banlist");
        const statement = conn.prepare("INSERT INTO filter.fl_banlist(gid,created_at) VALUES(?,?) ON CONFLICT(gid) DO UPDATE SET created_at=excluded.created_at");
        for (const row of rows) statement.run(row.gid, row.created_at);
        return true;
      });
    }
    return File_Write(() => {
      state.file.fl_banlist = rows;
      return true;
    });
  };

  const Fl_Ban_Import = async (rowList = []) => {
    if (!Is_Domain_Writable("filter")) return { ok: false, count: 0 };
    const rows = Fl_Ban_Normalize(rowList);
    if (state.backend === "sql") {
      let count = 0;
      const ok = await Tx((conn) => {
        const statement = conn.prepare("INSERT OR IGNORE INTO filter.fl_banlist(gid,created_at) VALUES(?,?)");
        for (const row of rows) count += Number(statement.run(row.gid, row.created_at).changes) || 0;
        Sql_Run(conn, "INSERT INTO filter.fl_meta(key,value) VALUES('banlist_migrated','1') ON CONFLICT(key) DO UPDATE SET value=excluded.value");
        return true;
      });
      return { ok: Boolean(ok), count };
    }
    return File_Write(() => {
      const known = new Set(state.file.fl_banlist.map((row) => row.gid));
      let count = 0;
      for (const row of rows) {
        if (known.has(row.gid)) continue;
        known.add(row.gid);
        state.file.fl_banlist.push(row);
        count += 1;
      }
      state.file.fl_meta.banlist_migrated = "1";
      return { ok: true, count };
    });
  };

  const GD_Flag_Value = (value) => (value === null || value === undefined || value === "" ? null : Number(value) ? 1 : 0);

  const GD_Scope_Row = (row = {}) => ({
    scope_key: String(row.scope_key ?? ""),
    block_enabled: GD_Flag_Value(row.block_enabled),
    warn_enabled: GD_Flag_Value(row.warn_enabled),
    recall_enabled: GD_Flag_Value(row.recall_enabled),
    updated_at: Number(row.updated_at) || 0,
    updated_by: String(row.updated_by ?? "")
  });

  const GD_Word_Row = (row = {}) => ({
    scope_key: String(row.scope_key ?? ""),
    word_key: String(row.word_key ?? ""),
    word_seal: String(row.word_seal ?? ""),
    category: String(row.category ?? "custom"),
    created_at: Number(row.created_at) || 0,
    created_by: String(row.created_by ?? "")
  });

  const GD_Hit_Limit = (limit) => Math.max(1, Math.min(100, Math.round(Number(limit) || 10)));

  const GD_Scope_Get = async (scopeKey) => {
    const key = String(scopeKey ?? "").trim();
    if (!key || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT scope_key,block_enabled,warn_enabled,recall_enabled,updated_at,updated_by FROM guard.gd_scope WHERE scope_key=?", [key]);
      return row ? GD_Scope_Row(row) : null;
    }
    return File_Read(() => (state.file.gd_scope?.[key] ? GD_Scope_Row(state.file.gd_scope[key]) : null));
  };

  const GD_Scope_Set = async (scopeKey, patch = {}, updatedBy = "") => {
    const key = String(scopeKey ?? "").trim();
    if (!key || !Is_Domain_Writable("guard")) return false;
    const now = Date.now();
    const merge = (current = {}) => ({
      scope_key: key,
      block_enabled: Object.prototype.hasOwnProperty.call(patch, "block_enabled") ? GD_Flag_Value(patch.block_enabled) : GD_Flag_Value(current.block_enabled),
      warn_enabled: Object.prototype.hasOwnProperty.call(patch, "warn_enabled") ? GD_Flag_Value(patch.warn_enabled) : GD_Flag_Value(current.warn_enabled),
      recall_enabled: Object.prototype.hasOwnProperty.call(patch, "recall_enabled") ? GD_Flag_Value(patch.recall_enabled) : GD_Flag_Value(current.recall_enabled),
      updated_at: now,
      updated_by: String(updatedBy ?? "")
    });
    if (state.backend === "sql") {
      return Tx((conn) => {
        const current = Sql_Get(conn, "SELECT scope_key,block_enabled,warn_enabled,recall_enabled,updated_at,updated_by FROM guard.gd_scope WHERE scope_key=?", [key]);
        const next = merge(current || {});
        Sql_Run(
          conn,
          "INSERT INTO guard.gd_scope(scope_key,block_enabled,warn_enabled,recall_enabled,updated_at,updated_by) VALUES(?,?,?,?,?,?) ON CONFLICT(scope_key) DO UPDATE SET block_enabled=excluded.block_enabled,warn_enabled=excluded.warn_enabled,recall_enabled=excluded.recall_enabled,updated_at=excluded.updated_at,updated_by=excluded.updated_by",
          [next.scope_key, next.block_enabled, next.warn_enabled, next.recall_enabled, next.updated_at, next.updated_by]
        );
        return true;
      });
    }
    return File_Write(() => {
      const table = (state.file.gd_scope = state.file.gd_scope ?? {});
      table[key] = merge(table[key] || {});
      return true;
    });
  };

  const GD_Scope_Delete = async (scopeKey) => {
    const key = String(scopeKey ?? "").trim();
    if (!key || !Is_Domain_Writable("guard")) return false;
    if (state.backend === "sql") {
      return Tx((conn) => Number(Sql_Run(conn, "DELETE FROM guard.gd_scope WHERE scope_key=?", [key]).changes) > 0);
    }
    return File_Write(() => {
      const table = (state.file.gd_scope = state.file.gd_scope ?? {});
      if (!Object.prototype.hasOwnProperty.call(table, key)) return false;
      delete table[key];
      return true;
    });
  };

  const GD_Word_List = async (scopeKey) => {
    const key = String(scopeKey ?? "").trim();
    if (!key || state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return Sql_All(state.db, "SELECT scope_key,word_key,word_seal,category,created_at,created_by FROM guard.gd_word WHERE scope_key=? ORDER BY created_at,word_key", [key]).map(GD_Word_Row);
    }
    return File_Read(() => (state.file.gd_word ?? []).filter((row) => row.scope_key === key).map(GD_Word_Row));
  };

  const GD_Word_Add = async (scopeKey, row = {}) => {
    const key = String(scopeKey ?? "").trim();
    const wordKey = String(row.word_key ?? "").trim();
    const wordSeal = String(row.word_seal ?? "");
    if (!key || !wordKey || !wordSeal || !Is_Domain_Writable("guard")) return false;
    const next = {
      scope_key: key,
      word_key: wordKey,
      word_seal: wordSeal,
      category: String(row.category ?? "custom") || "custom",
      created_at: Number(row.created_at) || Date.now(),
      created_by: String(row.created_by ?? "")
    };
    if (state.backend === "sql") {
      return Tx((conn) => Number(Sql_Run(conn, "INSERT OR IGNORE INTO guard.gd_word(scope_key,word_key,word_seal,category,created_at,created_by) VALUES(?,?,?,?,?,?)", [next.scope_key, next.word_key, next.word_seal, next.category, next.created_at, next.created_by]).changes) > 0);
    }
    return File_Write(() => {
      const list = (state.file.gd_word = state.file.gd_word ?? []);
      if (list.some((item) => item.scope_key === key && item.word_key === wordKey)) return false;
      list.push(next);
      return true;
    });
  };

  const GD_Word_Delete = async (scopeKey, wordKey) => {
    const key = String(scopeKey ?? "").trim();
    const target = String(wordKey ?? "").trim();
    if (!key || !target || !Is_Domain_Writable("guard")) return false;
    if (state.backend === "sql") {
      return Tx((conn) => Number(Sql_Run(conn, "DELETE FROM guard.gd_word WHERE scope_key=? AND word_key=?", [key, target]).changes) > 0);
    }
    return File_Write(() => {
      const list = (state.file.gd_word = state.file.gd_word ?? []);
      const index = list.findIndex((item) => item.scope_key === key && item.word_key === target);
      if (index < 0) return false;
      list.splice(index, 1);
      return true;
    });
  };

  const GD_Word_Clear = async (scopeKey) => {
    const key = String(scopeKey ?? "").trim();
    if (!key || !Is_Domain_Writable("guard")) return 0;
    if (state.backend === "sql") {
      return Tx((conn) => Number(Sql_Run(conn, "DELETE FROM guard.gd_word WHERE scope_key=?", [key]).changes) || 0);
    }
    return File_Write(() => {
      const list = (state.file.gd_word = state.file.gd_word ?? []);
      const before = list.length;
      state.file.gd_word = list.filter((item) => item.scope_key !== key);
      return before - state.file.gd_word.length;
    });
  };

  const GD_Hit_Bump = async (gid, uid, wordKey, category = "custom") => {
    const groupId = String(gid ?? "").trim();
    const userId = String(uid ?? "").trim();
    const target = String(wordKey ?? "").trim();
    if (!groupId || !userId || !target || !Is_Domain_Writable("guard")) return false;
    const now = Date.now();
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO guard.gd_hit(gid,uid,word_key,category,hits,first_at,last_at) VALUES(?,?,?,?,1,?,?) ON CONFLICT(gid,uid,word_key) DO UPDATE SET hits=gd_hit.hits+1,category=excluded.category,last_at=excluded.last_at",
          [groupId, userId, target, String(category ?? "custom") || "custom", now, now]
        );
        return true;
      });
    }
    return File_Write(() => {
      const list = (state.file.gd_hit = state.file.gd_hit ?? []);
      const found = list.find((item) => item.gid === groupId && item.uid === userId && item.word_key === target);
      if (found) {
        found.hits = Number(found.hits || 0) + 1;
        found.category = String(category ?? "custom") || "custom";
        found.last_at = now;
      } else {
        list.push({ gid: groupId, uid: userId, word_key: target, category: String(category ?? "custom") || "custom", hits: 1, first_at: now, last_at: now });
      }
      return true;
    });
  };

  const GD_Hit_TopByGroup = async (gid, limit = 10) => {
    const groupId = String(gid ?? "").trim();
    if (!groupId || state.backend === "degraded") return [];
    const max = GD_Hit_Limit(limit);
    if (state.backend === "sql") {
      return Sql_All(state.db, "SELECT uid,SUM(hits) AS hits,MAX(last_at) AS last_at FROM guard.gd_hit WHERE gid=? GROUP BY uid ORDER BY hits DESC, uid ASC LIMIT ?", [groupId, max]).map((row) => ({ uid: String(row.uid ?? ""), hits: Number(row.hits) || 0, last_at: Number(row.last_at) || 0 }));
    }
    return File_Read(() => {
      const merged = new Map();
      for (const row of state.file.gd_hit ?? []) {
        if (row.gid !== groupId) continue;
        const item = merged.get(row.uid) || { uid: row.uid, hits: 0, last_at: 0 };
        item.hits += Number(row.hits) || 0;
        item.last_at = Math.max(item.last_at, Number(row.last_at) || 0);
        merged.set(row.uid, item);
      }
      return [...merged.values()].sort((a, b) => b.hits - a.hits || a.uid.localeCompare(b.uid)).slice(0, max);
    });
  };

  const GD_Hit_TopGlobal = async (limit = 10) => {
    if (state.backend === "degraded") return [];
    const max = GD_Hit_Limit(limit);
    if (state.backend === "sql") {
      return Sql_All(state.db, "SELECT uid,SUM(hits) AS hits,MAX(last_at) AS last_at FROM guard.gd_hit GROUP BY uid ORDER BY hits DESC, uid ASC LIMIT ?", [max]).map((row) => ({ uid: String(row.uid ?? ""), hits: Number(row.hits) || 0, last_at: Number(row.last_at) || 0 }));
    }
    return File_Read(() => {
      const merged = new Map();
      for (const row of state.file.gd_hit ?? []) {
        const item = merged.get(row.uid) || { uid: row.uid, hits: 0, last_at: 0 };
        item.hits += Number(row.hits) || 0;
        item.last_at = Math.max(item.last_at, Number(row.last_at) || 0);
        merged.set(row.uid, item);
      }
      return [...merged.values()].sort((a, b) => b.hits - a.hits || a.uid.localeCompare(b.uid)).slice(0, max);
    });
  };

  const GD_Hit_Total = async (gid = null) => {
    if (state.backend === "degraded") return 0;
    const groupId = gid === null || gid === undefined || gid === "" ? null : String(gid);
    if (state.backend === "sql") {
      const row = groupId ? Sql_Get(state.db, "SELECT COALESCE(SUM(hits),0) AS hits FROM guard.gd_hit WHERE gid=?", [groupId]) : Sql_Get(state.db, "SELECT COALESCE(SUM(hits),0) AS hits FROM guard.gd_hit");
      return Number(row?.hits) || 0;
    }
    return File_Read(() => (state.file.gd_hit ?? []).filter((row) => !groupId || row.gid === groupId).reduce((sum, row) => sum + (Number(row.hits) || 0), 0));
  };

  const GD_Prune = async (options = {}) => {
    if (!Is_Domain_Writable("guard")) return 0;
    const keepDays = Math.max(1, Number(options.hitKeepDays) || 90);
    const now = Number(options.now) || Date.now();
    const cutoff = now - keepDays * 86400000;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed = Number(Sql_Run(conn, "DELETE FROM guard.gd_hit WHERE last_at < ?", [cutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      const list = state.file.gd_hit ?? [];
      const before = list.length;
      state.file.gd_hit = list.filter((row) => (Number(row?.last_at) || 0) >= cutoff);
      return before - state.file.gd_hit.length;
    });
  };

  return {
    Fl_Ban_List,
    FL_Ban_Add,
    FL_Ban_Remove,
    Fl_Ban_ReplaceAll,
    Fl_Ban_Import,
    GD_Scope_Get,
    GD_Scope_Set,
    GD_Scope_Delete,
    GD_Word_List,
    GD_Word_Add,
    GD_Word_Delete,
    GD_Word_Clear,
    GD_Hit_Bump,
    GD_Hit_TopByGroup,
    GD_Hit_TopGlobal,
    GD_Hit_Total,
    GD_Prune
  };
}
