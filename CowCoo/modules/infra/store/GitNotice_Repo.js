const Repo_Row_Keys = ["repo_key", "url", "repo_name", "provider", "alias", "pull_watch", "notify_master", "master_events", "created_at", "updated_at"];

const Normalize_Repo_Row = (row = {}) => {
  const out = {};
  for (const key of Repo_Row_Keys) out[key] = row[key] ?? (key === "pull_watch" ? 1 : key === "created_at" || key === "updated_at" ? 0 : "");
  out.pull_watch = Number(out.pull_watch) || (out.pull_watch === 0 ? 0 : 1);
  out.created_at = Number(out.created_at) || 0;
  out.updated_at = Number(out.updated_at) || 0;
  out.master_events = typeof out.master_events === "string" ? out.master_events : JSON.stringify(out.master_events ?? []);
  return out;
};

export function GitNotice_Repo(ctx) {
  const { state, Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run, Receipt_TTL_Default_Ms } = ctx;

  const Gn_Repo_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM gitnotice.gn_repo ORDER BY created_at");
    return File_Read(() => state.file.gn_repo.map((row) => ({ ...row })));
  };

  const Gn_Repo_Save = async (repo = {}) => {
    if (!Is_Domain_Writable("gitnotice")) return false;
    const row = Normalize_Repo_Row({ ...repo, repo_key: repo.repo_key ?? repo.repoKey ?? "" });
    if (!row.repo_key) return false;
    row.updated_at = Date.now();
    if (state.backend === "sql") {
      await Tx((conn) => {
        const columns = Repo_Row_Keys.join(",");
        const marks = Repo_Row_Keys.map(() => "?").join(",");
        const updates = Repo_Row_Keys.filter((key) => key !== "repo_key").map((key) => key + "=excluded." + key).join(",");
        Sql_Run(
          conn,
          "INSERT INTO gitnotice.gn_repo(" + columns + ") VALUES(" + marks + ") ON CONFLICT(repo_key) DO UPDATE SET " + updates,
          Repo_Row_Keys.map((key) => row[key])
        );
      });
      return true;
    }
    return File_Write(() => {
      const index = state.file.gn_repo.findIndex((item) => item.repo_key === row.repo_key);
      if (index >= 0) state.file.gn_repo[index] = { ...state.file.gn_repo[index], ...row };
      else state.file.gn_repo.push({ created_at: Date.now(), ...row });
      return true;
    });
  };

  const Gn_Repo_Remove = async (repoKey = "") => {
    if (!Is_Domain_Writable("gitnotice")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]);
        Sql_Run(conn, "DELETE FROM gitnotice.gn_runtime WHERE repo_key=?", [repoKey]);
        Sql_Run(conn, "DELETE FROM gitnotice.gn_repo WHERE repo_key=?", [repoKey]);
      });
      return true;
    }
    return File_Write(() => {
      state.file.gn_repo = state.file.gn_repo.filter((item) => item.repo_key !== repoKey);
      state.file.gn_sub = state.file.gn_sub.filter((item) => item.repo_key !== repoKey);
      delete state.file.gn_runtime[repoKey];
      return true;
    });
  };

  const Gn_Sub_List = async (repoKey = null) => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return repoKey ? Sql_All(state.db, "SELECT * FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]) : Sql_All(state.db, "SELECT * FROM gitnotice.gn_sub");
    }
    return File_Read(() => state.file.gn_sub.filter((item) => repoKey === null || item.repo_key === repoKey).map((row) => ({ ...row })));
  };

  const Gn_Sub_Add = async (repoKey = "", target = "") => {
    if (!repoKey || !target || !Is_Domain_Writable("gitnotice")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT OR IGNORE INTO gitnotice.gn_sub(repo_key,target,created_at) VALUES(?,?,?)", [repoKey, target, Date.now()]);
      });
      return true;
    }
    return File_Write(() => {
      if (!state.file.gn_sub.some((item) => item.repo_key === repoKey && item.target === target)) {
        state.file.gn_sub.push({ repo_key: repoKey, target, created_at: Date.now() });
      }
      return true;
    });
  };

  const Gn_Sub_Remove = async (repoKey = "", target = "") => {
    if (!Is_Domain_Writable("gitnotice")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM gitnotice.gn_sub WHERE repo_key=? AND target=?", [repoKey, target]);
      });
      return true;
    }
    return File_Write(() => {
      state.file.gn_sub = state.file.gn_sub.filter((item) => !(item.repo_key === repoKey && item.target === target));
      return true;
    });
  };

  const Gn_Sub_Count = async (repoKey = "") => {
    if (state.backend === "degraded") return 0;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]);
      return Number(row?.total) || 0;
    }
    return File_Read(() => state.file.gn_sub.filter((item) => item.repo_key === repoKey).length);
  };

  const Gn_Runtime_Get = async (repoKey = "") => {
    if (state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM gitnotice.gn_runtime WHERE repo_key=?", [repoKey]);
      return row ? { ...row } : null;
    }
    return File_Read(() => (state.file.gn_runtime[repoKey] ? { ...state.file.gn_runtime[repoKey] } : null));
  };

  const Gn_Runtime_Save = async (row = {}) => {
    if (!Is_Domain_Writable("gitnotice")) return false;
    const repoKey = String(row.repo_key ?? row.repoKey ?? "");
    if (!repoKey) return false;
    const record = {
      repo_key: repoKey,
      fail_count: Number(row.fail_count ?? row.failCount) || 0,
      next_poll_at: Number(row.next_poll_at ?? row.nextPollAt) || 0,
      last_success_at: Number(row.last_success_at ?? row.lastSuccessAt) || 0,
      last_change_at: Number(row.last_change_at ?? row.lastChangeAt) || 0,
      etag: String(row.etag ?? ""),
      last_modified: String(row.last_modified ?? row.lastModified ?? "")
    };
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO gitnotice.gn_runtime(repo_key,fail_count,next_poll_at,last_success_at,last_change_at,etag,last_modified) VALUES(?,?,?,?,?,?,?) ON CONFLICT(repo_key) DO UPDATE SET fail_count=excluded.fail_count,next_poll_at=excluded.next_poll_at,last_success_at=excluded.last_success_at,last_change_at=excluded.last_change_at,etag=excluded.etag,last_modified=excluded.last_modified",
          [record.repo_key, record.fail_count, record.next_poll_at, record.last_success_at, record.last_change_at, record.etag, record.last_modified]
        );
      });
      return true;
    }
    return File_Write(() => {
      state.file.gn_runtime[repoKey] = record;
      return true;
    });
  };

  const Gn_Runtime_All = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM gitnotice.gn_runtime");
    return File_Read(() => Object.values(state.file.gn_runtime).map((row) => ({ ...row })));
  };

  const GN_Runtime_Prune = async () => {
    if (!Is_Domain_Writable("gitnotice")) return 0;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        const hostResult = Sql_Run(conn, "DELETE FROM gitnotice.gn_runtime WHERE repo_key LIKE 'host:%'");
        const orphanResult = Sql_Run(conn, "DELETE FROM gitnotice.gn_runtime WHERE repo_key NOT IN (SELECT repo_key FROM gitnotice.gn_repo)");
        removed = (Number(hostResult.changes) || 0) + (Number(orphanResult.changes) || 0);
      });
      return removed;
    }
    return File_Write(() => {
      const tracked = new Set(state.file.gn_repo.map((item) => item.repo_key));
      let removed = 0;
      for (const key of Object.keys(state.file.gn_runtime || {})) {
        if (key.startsWith("host:") || !tracked.has(key)) {
          delete state.file.gn_runtime[key];
          removed += 1;
        }
      }
      return removed;
    });
  };

  const Gn_Claim = async (receiptKey = "", meta = {}) => {
    if (!receiptKey || !Is_Domain_Writable("gitnotice")) return false;
    const now = Date.now();
    const expiresAt = now + (Number(meta.ttlMs) || Receipt_TTL_Default_Ms);
    const record = {
      repo_key: meta.repoKey ?? meta.repo_key ?? "",
      event_kind: meta.eventKind ?? meta.event_kind ?? "",
      event_id: meta.eventId ?? meta.event_id ?? "",
      created_at: now,
      expires_at: expiresAt
    };
    if (state.backend === "sql") {
      let claimed = false;
      await Tx((conn) => {
        const result = Sql_Run(
          conn,
          "INSERT INTO gitnotice.gn_receipt(receipt_key,repo_key,event_kind,event_id,created_at,expires_at) VALUES(?,?,?,?,?,?) ON CONFLICT(receipt_key) DO UPDATE SET repo_key=excluded.repo_key,event_kind=excluded.event_kind,event_id=excluded.event_id,created_at=excluded.created_at,expires_at=excluded.expires_at WHERE gn_receipt.expires_at < excluded.created_at",
          [receiptKey, record.repo_key, record.event_kind, record.event_id, record.created_at, record.expires_at]
        );
        claimed = Number(result.changes) === 1;
      });
      return claimed;
    }
    return File_Write(() => {
      const existing = state.file.gn_receipt[receiptKey];
      if (existing && Number(existing.expires_at ?? 0) >= now) return false;
      state.file.gn_receipt[receiptKey] = record;
      return true;
    });
  };

  const Gn_Unclaim = async (receiptKey = "") => {
    if (!receiptKey || !Is_Domain_Writable("gitnotice")) return false;
    if (state.backend === "sql") {
      let removed = false;
      await Tx((conn) => {
        const result = Sql_Run(conn, "DELETE FROM gitnotice.gn_receipt WHERE receipt_key = ?", [receiptKey]);
        removed = Number(result.changes) > 0;
      });
      return removed;
    }
    return File_Write(() => {
      if (!Object.prototype.hasOwnProperty.call(state.file.gn_receipt, receiptKey)) return false;
      delete state.file.gn_receipt[receiptKey];
      return true;
    });
  };

  const Gn_Receipt_Prune = async (now = Date.now()) => {
    if (!Is_Domain_Writable("gitnotice")) return 0;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        const result = Sql_Run(conn, "DELETE FROM gitnotice.gn_receipt WHERE expires_at < ?", [now]);
        removed = Number(result.changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      let removed = 0;
      for (const [key, row] of Object.entries(state.file.gn_receipt)) {
        if ((row?.expires_at ?? 0) < now) {
          delete state.file.gn_receipt[key];
          removed += 1;
        }
      }
      return removed;
    });
  };

  return {
    Gn_Repo_List,
    Gn_Repo_Save,
    Gn_Repo_Remove,
    Gn_Sub_List,
    Gn_Sub_Add,
    Gn_Sub_Remove,
    Gn_Sub_Count,
    Gn_Runtime_Get,
    Gn_Runtime_Save,
    Gn_Runtime_All,
    GN_Runtime_Prune,
    Gn_Claim,
    Gn_Unclaim,
    Gn_Receipt_Prune
  };
}
