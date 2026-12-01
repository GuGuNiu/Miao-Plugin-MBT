import fsSync from "node:fs";
import path from "node:path";

const Store_Symbol = Symbol.for("Yz.CowCoo.MBT.CowStore.v2");
const File_Name = "CowCoo.db";
const Schema_List = ["gitnotice", "stock"];
const Meta_Table = { main: "core_meta", gitnotice: "gn_meta", stock: "tyche_meta" };
const Version_Target = { main: 1, gitnotice: 1, stock: 2 };
const Legacy_File_List = [
  { domain: "gitnotice", file: "CowCoo-GitNotice.db" },
  { domain: "stock", file: "CowCoo-Stock.db" }
];
const Receipt_Ttl_Default_Ms = 30 * 24 * 60 * 60 * 1000;
const Write_Lock_Id = "CowCoo:Store:Write";
const Write_Lock_Ttl_Ms = 20000;

const Ddl_List = {
  main: { 1: [] },
  gitnotice: {
    1: [
      "CREATE TABLE IF NOT EXISTS gitnotice.gn_repo(repo_key TEXT PRIMARY KEY,url TEXT NOT NULL DEFAULT '',repo_name TEXT NOT NULL DEFAULT '',provider TEXT NOT NULL DEFAULT '',alias TEXT NOT NULL DEFAULT '',pull_watch INTEGER NOT NULL DEFAULT 1,notify_master TEXT NOT NULL DEFAULT '0',master_events TEXT NOT NULL DEFAULT '[]',created_at INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS gitnotice.gn_sub(repo_key TEXT NOT NULL,target TEXT NOT NULL,created_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(repo_key, target))",
      "CREATE INDEX IF NOT EXISTS gitnotice.gn_sub_target ON gn_sub(target)",
      "CREATE TABLE IF NOT EXISTS gitnotice.gn_runtime(repo_key TEXT PRIMARY KEY,fail_count INTEGER NOT NULL DEFAULT 0,next_poll_at INTEGER NOT NULL DEFAULT 0,last_success_at INTEGER NOT NULL DEFAULT 0,last_change_at INTEGER NOT NULL DEFAULT 0,etag TEXT NOT NULL DEFAULT '',last_modified TEXT NOT NULL DEFAULT '')",
      "CREATE TABLE IF NOT EXISTS gitnotice.gn_receipt(receipt_key TEXT PRIMARY KEY,repo_key TEXT NOT NULL DEFAULT '',event_kind TEXT NOT NULL DEFAULT '',event_id TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS gitnotice.gn_receipt_expires ON gn_receipt(expires_at)",
      "CREATE TABLE IF NOT EXISTS gitnotice.gn_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  },
  stock: {
    1: [
      "CREATE TABLE IF NOT EXISTS stock.tyche_watch(uid TEXT NOT NULL,market TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',sort INTEGER NOT NULL DEFAULT 0,added_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid, market, code))",
      "CREATE INDEX IF NOT EXISTS stock.tyche_watch_uid_sort ON tyche_watch(uid, sort)"
    ],
    2: [
      "CREATE TABLE IF NOT EXISTS stock.tyche_push_sub(push_key TEXT PRIMARY KEY,kind TEXT NOT NULL DEFAULT 'close',market TEXT NOT NULL,target TEXT NOT NULL,owner_uid TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS stock.tyche_push_sub_market ON tyche_push_sub(market)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_push_receipt(market TEXT NOT NULL,target TEXT NOT NULL,trading_date TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(market, target, trading_date))",
      "CREATE TABLE IF NOT EXISTS stock.tyche_push_state(market TEXT PRIMARY KEY,last_push TEXT NOT NULL DEFAULT '',last_fail TEXT NOT NULL DEFAULT '',last_fail_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  }
};

const Bare_Sql = (sql = "") => String(sql).replace(/\b(?:main|gitnotice|stock)\./g, "");

const Conn_View = (conn) => ({
  exec: (sql) => conn.exec(Bare_Sql(sql)),
  prepare: (sql) => conn.prepare(Bare_Sql(sql)),
  close: () => conn.close()
});

const Empty_File_Store = () => ({
  gn_repo: [],
  gn_sub: [],
  gn_runtime: {},
  gn_receipt: {},
  gn_meta: {},
  tyche_watch: [],
  tyche_push_sub: [],
  tyche_push_receipt: {},
  tyche_push_state: {},
  tyche_meta: {}
});

const Repo_Row_Keys = ["repo_key", "url", "repo_name", "provider", "alias", "pull_watch", "notify_master", "master_events", "created_at", "updated_at"];
const Push_Sub_Keys = ["push_key", "kind", "market", "target", "owner_uid", "fail_count", "enabled", "created_at"];

const Normalize_Repo_Row = (row = {}) => {
  const out = {};
  for (const key of Repo_Row_Keys) out[key] = row[key] ?? (key === "pull_watch" ? 1 : key === "created_at" || key === "updated_at" ? 0 : "");
  out.pull_watch = Number(out.pull_watch) || (out.pull_watch === 0 ? 0 : 1);
  out.created_at = Number(out.created_at) || 0;
  out.updated_at = Number(out.updated_at) || 0;
  out.master_events = typeof out.master_events === "string" ? out.master_events : JSON.stringify(out.master_events ?? []);
  return out;
};

const Normalize_Watch_Row = (row = {}) => ({
  uid: String(row.uid ?? ""),
  market: String(row.market ?? ""),
  code: String(row.code ?? ""),
  name: String(row.name ?? ""),
  sort: Number(row.sort) || 0,
  added_at: Number(row.added_at) || 0
});

const Normalize_Push_Sub_Row = (row = {}) => ({
  push_key: String(row.push_key ?? ""),
  kind: String(row.kind ?? "close"),
  market: String(row.market ?? ""),
  target: String(row.target ?? ""),
  owner_uid: String(row.owner_uid ?? ""),
  fail_count: Number(row.fail_count) || 0,
  enabled: row.enabled === 0 || row.enabled === "0" ? 0 : 1,
  created_at: Number(row.created_at) || 0
});

export function CowStore(options = {}) {
  const { dir = "", walLimitMB = 32, enabled = true, pruneHour = 9, Hestia = null, Metis = null, Hades = null, DocHub = null } = options;
  const pruneHourResolved = Number.isInteger(Number(pruneHour)) && Number(pruneHour) >= 0 && Number(pruneHour) <= 23 ? Number(pruneHour) : 9;

  const state = { dir: String(dir || ""), enabled: enabled !== false, backend: "none", db: null, depth: 0, file: Empty_File_Store(), fileLoaded: false, opened: false, regId: "" };
  const lock = typeof Metis === "function" ? new Metis("CowStore", Hades, { perId: true }) : null;

  const legacyDir = () => path.join(state.dir, "legacy");
  const legacyFile = () => path.join(legacyDir(), "store.json");

  const Report_Failure = async (err, action, contextInfo = "") => {
    Hades?.W?.(`共用库${action}失败: ${err?.message ?? err}`);
    try {
      if (DocHub?.report) await DocHub.report(null, "共用库", err instanceof Error ? err : new Error(String(err ?? "")), contextInfo || action, Hades).catch?.(() => false);
    } catch {}
  };

  const Open_Sql = async () => {
    const { DatabaseSync } = await import("node:sqlite");
    fsSync.mkdirSync(state.dir, { recursive: true });
    const conn = new DatabaseSync(path.join(state.dir, File_Name));
    try {
      conn.exec("PRAGMA journal_mode=WAL");
      conn.exec("PRAGMA busy_timeout=5000");
      conn.exec("PRAGMA synchronous=NORMAL");
      conn.exec("PRAGMA wal_autocheckpoint=1000");
      conn.exec("PRAGMA journal_size_limit=" + walLimitMB * 1024 * 1024);
    } catch (err) {
      try {
        conn.close();
      } catch {}
      throw err;
    }
    return Conn_View(conn);
  };

  const Load_File_Store = () => {
    if (state.fileLoaded) return;
    state.file = Empty_File_Store();
    try {
      const raw = fsSync.readFileSync(legacyFile(), "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") state.file = { ...Empty_File_Store(), ...parsed };
    } catch {}
    state.fileLoaded = true;
  };

  const Save_File_Store = () => {
    fsSync.mkdirSync(legacyDir(), { recursive: true });
    const tempFile = legacyFile() + "." + process.pid + ".tmp";
    fsSync.writeFileSync(tempFile, JSON.stringify(state.file), "utf-8");
    fsSync.renameSync(tempFile, legacyFile());
  };

  const File_Tx = (fn) => {
    if (lock) {
      const run = () => {
        Load_File_Store();
        const value = fn();
        Save_File_Store();
        return value;
      };
      return lock.run(run, { id: Write_Lock_Id, ttl: Write_Lock_Ttl_Ms, wait: true });
    }
    Load_File_Store();
    const value = fn();
    Save_File_Store();
    return Promise.resolve(value);
  };

  const Sql_Tx = async (fn) => {
    if (!state.db) return await fn(null);
    if (state.depth > 0) return await fn(state.db);
    state.db.exec("BEGIN IMMEDIATE");
    state.depth += 1;
    try {
      const value = await fn(state.db);
      state.db.exec("COMMIT");
      return value;
    } catch (err) {
      try {
        state.db.exec("ROLLBACK");
      } catch {}
      throw err;
    } finally {
      state.depth -= 1;
    }
  };

  const Tx = (fn) => {
    if (state.backend !== "sql") return File_Tx(fn);
    if (!lock) return Sql_Tx(fn);
    return lock.run(() => Sql_Tx(fn), { id: Write_Lock_Id, ttl: Write_Lock_Ttl_Ms, wait: true });
  };

  const Sql_All = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).all(...paramList) : []);
  const Sql_Get = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).get(...paramList) : undefined);
  const Sql_Run = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).run(...paramList) : { changes: 0 });

  const Meta_Get = async (schema, key) => {
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT value FROM " + schema + "." + Meta_Table[schema] + " WHERE key=?", [key]);
      return row ? row.value : null;
    }
    return File_Tx(() => (state.file[Meta_Table[schema]]?.[key] ?? null));
  };

  const Meta_Set = async (schema, key, value) => {
    const text = String(value ?? "");
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "INSERT INTO " + schema + "." + Meta_Table[schema] + "(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, text]);
      });
      return true;
    }
    return File_Tx(() => {
      const table = (state.file[Meta_Table[schema]] = state.file[Meta_Table[schema]] ?? {});
      table[key] = text;
      return true;
    });
  };

  const Migrate = async () => {
    if (state.backend !== "sql") return false;
    await Tx(async (conn) => {
      for (const schema of ["main", ...Schema_List]) {
        const table = Meta_Table[schema];
        conn.exec("CREATE TABLE IF NOT EXISTS " + schema + "." + table + "(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '')");
        const row = Sql_Get(conn, "SELECT value FROM " + schema + "." + table + " WHERE key='schema_version'");
        const current = Number(row?.value) || 0;
        const target = Version_Target[schema];
        if (current >= target) continue;
        for (let version = current + 1; version <= target; version += 1) {
          for (const ddl of Ddl_List[schema][version] ?? []) conn.exec(ddl);
        }
        Sql_Run(conn, "INSERT INTO " + schema + "." + table + "(key,value) VALUES('schema_version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [String(target)]);
      }
    });
    return true;
  };

  let pruneTimer = null;
  let lastPruneDay = "";
  const Prune_Handler = async () => {
    const now = new Date();
    const day = now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate();
    if (now.getHours() !== pruneHourResolved || lastPruneDay === day) return;
    lastPruneDay = day;
    try {
      const gnRemoved = await Gn_Receipt_Prune();
      const stRemoved = await St_Push_Receipt_Prune();
      Hades?.D?.("账本清理：回执 " + (gnRemoved + stRemoved) + " 条");
    } catch (err) {
      Hades?.W?.("账本清理失败: " + (err?.message ?? err));
    }
  };
  const Start_Prune_Timer = () => {
    if (pruneTimer) return;
    pruneTimer = setInterval(() => {
      void Prune_Handler();
    }, 60 * 1000);
    pruneTimer.unref?.();
  };
  const Stop_Prune_Timer = () => {
    if (pruneTimer) {
      clearInterval(pruneTimer);
      pruneTimer = null;
    }
    lastPruneDay = "";
  };

  const Open = async () => {
    if (state.opened) return state.backend;
    const stale = globalThis[Store_Symbol];
    if (stale && stale !== instance) {
      try {
        await stale.Close();
      } catch {}
      if (globalThis[Store_Symbol] === stale) delete globalThis[Store_Symbol];
    }
    state.opened = true;
    if (state.enabled && state.dir) {
      try {
        state.db = await Open_Sql();
        state.backend = "sql";
        await Migrate();
        await Import_Legacy();
        Hades?.O?.("共用库已就绪（单文件，三个命名空间）");
      } catch (err) {
        state.db = null;
        state.backend = "file";
        Load_File_Store();
        Hades?.W?.("共用库不可用，改用文件存储");
        await Report_Failure(err, "打开", "改用文件存储，目录: " + state.dir);
      }
    } else {
      state.backend = "file";
      Load_File_Store();
    }
    globalThis[Store_Symbol] = instance;
    if (Hestia?.registerStrong && !state.regId) {
      state.regId = "CowCoo:Store:" + Date.now().toString(36) + ":" + Math.random().toString(36).slice(2, 6);
      Hestia.registerStrong("CowStore", state.regId, state.db ?? state.file, () => {
        Close();
      });
    }
    Start_Prune_Timer();
    return state.backend;
  };

  const Checkpoint = () => {
    if (state.backend !== "sql" || !state.db) return false;
    try {
      state.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      return true;
    } catch {
      return false;
    }
  };

  const Close = () => {
    Stop_Prune_Timer();
    if (state.regId) {
      Hestia?.unregister?.(state.regId);
      state.regId = "";
    }
    if (state.backend === "sql" && state.db) {
      try {
        state.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      } catch {}
      try {
        state.db.close();
      } catch {}
    }
    if (globalThis[Store_Symbol] === instance) delete globalThis[Store_Symbol];
    state.db = null;
    state.backend = "none";
    state.opened = false;
    state.depth = 0;
    return true;
  };

  const Gn_Repo_List = async () => {
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM gitnotice.gn_repo ORDER BY created_at");
    return File_Tx(() => state.file.gn_repo.map((row) => ({ ...row })));
  };

  const Gn_Repo_Save = async (repo = {}) => {
    const row = Normalize_Repo_Row({ ...repo, repo_key: repo.repo_key ?? repo.repoKey ?? "" });
    if (!row.repo_key) return false;
    row.updated_at = Date.now();
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        const columns = Repo_Row_Keys.join(",");
        const marks = Repo_Row_Keys.map(() => "?").join(",");
        const updates = Repo_Row_Keys.filter((key) => key !== "repo_key").map((key) => key + "=excluded." + key).join(",");
        Sql_Run(conn, "INSERT INTO gitnotice.gn_repo(" + columns + ") VALUES(" + marks + ") ON CONFLICT(repo_key) DO UPDATE SET " + updates, Repo_Row_Keys.map((key) => row[key]));
      });
      return true;
    }
    return File_Tx(() => {
      const index = state.file.gn_repo.findIndex((item) => item.repo_key === row.repo_key);
      if (index >= 0) state.file.gn_repo[index] = { ...state.file.gn_repo[index], ...row };
      else state.file.gn_repo.push({ created_at: Date.now(), ...row });
      return true;
    });
  };

  const Gn_Repo_Remove = async (repoKey = "") => {
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "DELETE FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]);
        Sql_Run(conn, "DELETE FROM gitnotice.gn_runtime WHERE repo_key=?", [repoKey]);
        Sql_Run(conn, "DELETE FROM gitnotice.gn_repo WHERE repo_key=?", [repoKey]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.gn_repo = state.file.gn_repo.filter((item) => item.repo_key !== repoKey);
      state.file.gn_sub = state.file.gn_sub.filter((item) => item.repo_key !== repoKey);
      delete state.file.gn_runtime[repoKey];
      return true;
    });
  };

  const Gn_Sub_List = async (repoKey = null) => {
    if (state.backend === "sql") {
      return repoKey ? Sql_All(state.db, "SELECT * FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]) : Sql_All(state.db, "SELECT * FROM gitnotice.gn_sub");
    }
    return File_Tx(() => state.file.gn_sub.filter((item) => repoKey === null || item.repo_key === repoKey).map((row) => ({ ...row })));
  };

  const Gn_Sub_Add = async (repoKey = "", target = "") => {
    if (!repoKey || !target) return false;
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "INSERT OR IGNORE INTO gitnotice.gn_sub(repo_key,target,created_at) VALUES(?,?,?)", [repoKey, target, Date.now()]);
      });
      return true;
    }
    return File_Tx(() => {
      if (!state.file.gn_sub.some((item) => item.repo_key === repoKey && item.target === target)) state.file.gn_sub.push({ repo_key: repoKey, target, created_at: Date.now() });
      return true;
    });
  };

  const Gn_Sub_Remove = async (repoKey = "", target = "") => {
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "DELETE FROM gitnotice.gn_sub WHERE repo_key=? AND target=?", [repoKey, target]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.gn_sub = state.file.gn_sub.filter((item) => !(item.repo_key === repoKey && item.target === target));
      return true;
    });
  };

  const Gn_Sub_Count = async (repoKey = "") => {
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.gn_sub.filter((item) => item.repo_key === repoKey).length);
  };

  const Gn_Runtime_Get = async (repoKey = "") => {
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM gitnotice.gn_runtime WHERE repo_key=?", [repoKey]);
      return row ? { ...row } : null;
    }
    return File_Tx(() => (state.file.gn_runtime[repoKey] ? { ...state.file.gn_runtime[repoKey] } : null));
  };

  const Gn_Runtime_Save = async (row = {}) => {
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
      await Tx(async (conn) => {
        Sql_Run(conn, "INSERT INTO gitnotice.gn_runtime(repo_key,fail_count,next_poll_at,last_success_at,last_change_at,etag,last_modified) VALUES(?,?,?,?,?,?,?) ON CONFLICT(repo_key) DO UPDATE SET fail_count=excluded.fail_count,next_poll_at=excluded.next_poll_at,last_success_at=excluded.last_success_at,last_change_at=excluded.last_change_at,etag=excluded.etag,last_modified=excluded.last_modified", [record.repo_key, record.fail_count, record.next_poll_at, record.last_success_at, record.last_change_at, record.etag, record.last_modified]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.gn_runtime[repoKey] = record;
      return true;
    });
  };

  const Gn_Runtime_All = async () => {
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM gitnotice.gn_runtime");
    return File_Tx(() => Object.values(state.file.gn_runtime).map((row) => ({ ...row })));
  };

  const Gn_Claim = async (receiptKey = "", meta = {}) => {
    if (!receiptKey) return false;
    const now = Date.now();
    const expiresAt = now + (Number(meta.ttlMs) || Receipt_Ttl_Default_Ms);
    const record = {
      repo_key: meta.repoKey ?? meta.repo_key ?? "",
      event_kind: meta.eventKind ?? meta.event_kind ?? "",
      event_id: meta.eventId ?? meta.event_id ?? "",
      created_at: now,
      expires_at: expiresAt
    };
    if (state.backend === "sql") {
      let claimed = false;
      await Tx(async (conn) => {
        const result = Sql_Run(conn, "INSERT INTO gitnotice.gn_receipt(receipt_key,repo_key,event_kind,event_id,created_at,expires_at) VALUES(?,?,?,?,?,?) ON CONFLICT(receipt_key) DO UPDATE SET repo_key=excluded.repo_key,event_kind=excluded.event_kind,event_id=excluded.event_id,created_at=excluded.created_at,expires_at=excluded.expires_at WHERE gn_receipt.expires_at < excluded.created_at", [receiptKey, record.repo_key, record.event_kind, record.event_id, record.created_at, record.expires_at]);
        claimed = Number(result.changes) === 1;
      });
      return claimed;
    }
    return File_Tx(() => {
      const existing = state.file.gn_receipt[receiptKey];
      if (existing && Number(existing.expires_at ?? 0) >= now) return false;
      state.file.gn_receipt[receiptKey] = record;
      return true;
    });
  };

  const Gn_Receipt_Prune = async (now = Date.now()) => {
    if (state.backend === "sql") {
      let removed = 0;
      await Tx(async (conn) => {
        const result = Sql_Run(conn, "DELETE FROM gitnotice.gn_receipt WHERE expires_at < ?", [now]);
        removed = Number(result.changes) || 0;
      });
      return removed;
    }
    return File_Tx(() => {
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

  const St_Watch_List = async (uid = null) => {
    if (state.backend === "sql") {
      return uid ? Sql_All(state.db, "SELECT * FROM stock.tyche_watch WHERE uid=? ORDER BY sort", [uid]) : Sql_All(state.db, "SELECT * FROM stock.tyche_watch ORDER BY uid, sort");
    }
    return File_Tx(() => state.file.tyche_watch.filter((row) => uid === null || row.uid === uid).map((row) => ({ ...row })));
  };

  const St_Watch_Add = async (uid = "", rowList = []) => {
    const rows = rowList.map((row) => Normalize_Watch_Row({ ...row, uid, added_at: row.added_at ?? row.addedAt ?? Date.now() })).filter((row) => row.market && row.code);
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        for (const row of rows) {
          Sql_Run(conn, "INSERT INTO stock.tyche_watch(uid,market,code,name,sort,added_at) VALUES(?,?,?,?,?,?) ON CONFLICT(uid,market,code) DO UPDATE SET name=excluded.name,sort=excluded.sort", [row.uid, row.market, row.code, row.name, row.sort, row.added_at]);
        }
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) {
        const index = state.file.tyche_watch.findIndex((item) => item.uid === row.uid && item.market === row.market && item.code === row.code);
        if (index >= 0) state.file.tyche_watch[index] = { ...state.file.tyche_watch[index], ...row };
        else state.file.tyche_watch.push(row);
      }
      return true;
    });
  };

  const St_Watch_Remove = async (uid = "", keyList = null) => {
    const removeAll = keyList === null || keyList.length === 0;
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        if (removeAll) {
          Sql_Run(conn, "DELETE FROM stock.tyche_watch WHERE uid=?", [uid]);
          return;
        }
        for (const key of keyList) Sql_Run(conn, "DELETE FROM stock.tyche_watch WHERE uid=? AND market=? AND code=?", [uid, key.market, key.code]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.tyche_watch = state.file.tyche_watch.filter((row) => {
        if (row.uid !== uid) return true;
        if (removeAll) return false;
        return !keyList.some((key) => key.market === row.market && key.code === row.code);
      });
      return true;
    });
  };

  const St_Watch_Count = async (uid = "") => {
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM stock.tyche_watch WHERE uid=?", [uid]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.tyche_watch.filter((row) => row.uid === uid).length);
  };

  const St_Watch_Has = async (uid = "", market = "", code = "") => {
    if (state.backend === "sql") {
      return Boolean(Sql_Get(state.db, "SELECT 1 FROM stock.tyche_watch WHERE uid=? AND market=? AND code=?", [uid, market, code]));
    }
    return File_Tx(() => state.file.tyche_watch.some((row) => row.uid === uid && row.market === market && row.code === code));
  };

  const St_Watch_Reset = async (uid = "") => {
    return St_Watch_Remove(uid, null);
  };

  const St_Push_Sub_List = async (market = null) => {
    if (state.backend === "sql") {
      return market ? Sql_All(state.db, "SELECT * FROM stock.tyche_push_sub WHERE market=? ORDER BY created_at", [market]) : Sql_All(state.db, "SELECT * FROM stock.tyche_push_sub ORDER BY created_at");
    }
    return File_Tx(() => state.file.tyche_push_sub.filter((row) => market === null || row.market === market).map((row) => ({ ...row })));
  };

  const St_Push_Sub_Add = async (sub = {}) => {
    const row = Normalize_Push_Sub_Row({ ...sub, push_key: sub.push_key ?? sub.pushKey ?? "" });
    if (!row.push_key || !row.market || !row.target) return false;
    row.created_at = row.created_at || Date.now();
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        const columns = Push_Sub_Keys.join(",");
        const marks = Push_Sub_Keys.map(() => "?").join(",");
        const updates = Push_Sub_Keys.filter((key) => key !== "push_key").map((key) => key + "=excluded." + key).join(",");
        Sql_Run(conn, "INSERT INTO stock.tyche_push_sub(" + columns + ") VALUES(" + marks + ") ON CONFLICT(push_key) DO UPDATE SET " + updates, Push_Sub_Keys.map((key) => row[key]));
      });
      return true;
    }
    return File_Tx(() => {
      const index = state.file.tyche_push_sub.findIndex((item) => item.push_key === row.push_key);
      if (index >= 0) state.file.tyche_push_sub[index] = { ...state.file.tyche_push_sub[index], ...row };
      else state.file.tyche_push_sub.push(row);
      return true;
    });
  };

  const St_Push_Sub_Remove = async (pushKey = "") => {
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "DELETE FROM stock.tyche_push_sub WHERE push_key=?", [pushKey]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.tyche_push_sub = state.file.tyche_push_sub.filter((item) => item.push_key !== pushKey);
      return true;
    });
  };

  const St_Push_Sub_Count = async (market = "") => {
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM stock.tyche_push_sub WHERE market=? AND enabled=1", [market]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.tyche_push_sub.filter((item) => item.market === market && item.enabled === 1).length);
  };

  const St_Push_Sub_Bump = async (pushKey = "") => {
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "UPDATE stock.tyche_push_sub SET fail_count=fail_count+1 WHERE push_key=?", [pushKey]);
      });
      return true;
    }
    return File_Tx(() => {
      const index = state.file.tyche_push_sub.findIndex((item) => item.push_key === pushKey);
      if (index >= 0) state.file.tyche_push_sub[index].fail_count = (state.file.tyche_push_sub[index].fail_count ?? 0) + 1;
      return true;
    });
  };

  const St_Push_Claim = async (market = "", target = "", tradingDate = "") => {
    if (!market || !target || !tradingDate) return false;
    if (state.backend === "sql") {
      let claimed = false;
      await Tx(async (conn) => {
        const result = Sql_Run(conn, "INSERT OR IGNORE INTO stock.tyche_push_receipt(market,target,trading_date,ok,at) VALUES(?,?,?,0,?)", [market, target, tradingDate, Date.now()]);
        claimed = Number(result.changes) === 1;
      });
      return claimed;
    }
    return File_Tx(() => {
      const key = market + "|" + target + "|" + tradingDate;
      if (state.file.tyche_push_receipt[key]) return false;
      state.file.tyche_push_receipt[key] = { market, target, trading_date: tradingDate, ok: 0, at: Date.now() };
      return true;
    });
  };

  const St_Push_Release = async (market = "", target = "", tradingDate = "") => {
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "DELETE FROM stock.tyche_push_receipt WHERE market=? AND target=? AND trading_date=? AND ok=0", [market, target, tradingDate]);
      });
      return true;
    }
    return File_Tx(() => {
      const key = market + "|" + target + "|" + tradingDate;
      const row = state.file.tyche_push_receipt[key];
      if (row && row.ok === 0) delete state.file.tyche_push_receipt[key];
      return true;
    });
  };

  const St_Push_Mark = async (market = "", target = "", tradingDate = "", ok = 1) => {
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "UPDATE stock.tyche_push_receipt SET ok=?,at=? WHERE market=? AND target=? AND trading_date=?", [ok ? 1 : 0, Date.now(), market, target, tradingDate]);
      });
      return true;
    }
    return File_Tx(() => {
      const key = market + "|" + target + "|" + tradingDate;
      if (state.file.tyche_push_receipt[key]) state.file.tyche_push_receipt[key] = { ...state.file.tyche_push_receipt[key], ok: ok ? 1 : 0, at: Date.now() };
      return true;
    });
  };

  const St_Push_Pending = async (market = "", tradingDate = "") => {
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM stock.tyche_push_sub AS sub LEFT JOIN stock.tyche_push_receipt AS rec ON rec.market=sub.market AND rec.target=sub.target AND rec.trading_date=? WHERE sub.market=? AND sub.enabled=1 AND rec.target IS NULL", [tradingDate, market]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.tyche_push_sub.filter((sub) => sub.market === market && sub.enabled === 1 && !state.file.tyche_push_receipt[market + "|" + sub.target + "|" + tradingDate]).length);
  };

  const St_Push_State_Get = async (market = "") => {
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM stock.tyche_push_state WHERE market=?", [market]);
      return row ? { ...row } : { market, last_push: "", last_fail: "", last_fail_at: 0 };
    }
    return File_Tx(() => (state.file.tyche_push_state[market] ? { market, ...state.file.tyche_push_state[market] } : { market, last_push: "", last_fail: "", last_fail_at: 0 }));
  };

  const St_Push_State_Save = async (market = "", row = {}) => {
    const record = { last_push: String(row.last_push ?? ""), last_fail: String(row.last_fail ?? ""), last_fail_at: Number(row.last_fail_at) || 0 };
    if (state.backend === "sql") {
      await Tx(async (conn) => {
        Sql_Run(conn, "INSERT INTO stock.tyche_push_state(market,last_push,last_fail,last_fail_at) VALUES(?,?,?,?) ON CONFLICT(market) DO UPDATE SET last_push=excluded.last_push,last_fail=excluded.last_fail,last_fail_at=excluded.last_fail_at", [market, record.last_push, record.last_fail, record.last_fail_at]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.tyche_push_state[market] = record;
      return true;
    });
  };

  const St_Push_Receipt_Prune = async (keepWindowMs = 30 * 24 * 60 * 60 * 1000) => {
    const edge = Date.now() - keepWindowMs;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx(async (conn) => {
        const result = Sql_Run(conn, "DELETE FROM stock.tyche_push_receipt WHERE at < ?", [edge]);
        removed = Number(result.changes) || 0;
      });
      return removed;
    }
    return File_Tx(() => {
      let removed = 0;
      for (const [key, row] of Object.entries(state.file.tyche_push_receipt)) {
        if ((row?.at ?? 0) < edge) {
          delete state.file.tyche_push_receipt[key];
          removed += 1;
        }
      }
      return removed;
    });
  };

  const Table_Name_List = (conn) => {
    try {
      return conn
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .all()
        .map((row) => row.name);
    } catch {
      return [];
    }
  };

  const Column_Name_List = (conn, table = "") => {
    try {
      return conn.prepare("PRAGMA table_info(" + table + ")").all().map((row) => row.name);
    } catch {
      return [];
    }
  };

  const Retire_File = (sourcePath = "") => {
    if (!sourcePath) return false;
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    let moved = false;
    for (const suffix of ["", "-wal", "-shm"]) {
      const from = sourcePath + suffix;
      if (!fsSync.existsSync(from)) continue;
      try {
        fsSync.renameSync(from, from + ".merged-" + stamp);
        moved = true;
      } catch {}
    }
    return moved;
  };

  const Import_Legacy_File = async (fileName = "") => {
    const sourcePath = fileName ? path.join(state.dir, fileName) : "";
    if (!sourcePath || !fsSync.existsSync(sourcePath)) return { ok: true, skipped: true, reason: "no_source" };
    const { DatabaseSync } = await import("node:sqlite");
    let source = null;
    let count = 0;
    try {
      source = new DatabaseSync(sourcePath, { readOnly: true });
      const tableList = Table_Name_List(source);
      await Tx(async (conn) => {
        for (const table of tableList) {
          const targetColumnList = Column_Name_List(conn, table);
          if (targetColumnList.length === 0) continue;
          const columnList = Column_Name_List(source, table).filter((name) => targetColumnList.includes(name));
          if (columnList.length === 0) continue;
          const rowList = source.prepare("SELECT " + columnList.join(",") + " FROM " + table).all();
          if (rowList.length === 0) continue;
          const statement = "INSERT OR IGNORE INTO " + table + "(" + columnList.join(",") + ") VALUES(" + columnList.map(() => "?").join(",") + ")";
          for (const row of rowList) {
            Sql_Run(conn, statement, columnList.map((name) => row[name] ?? null));
            count += 1;
          }
        }
      });
    } catch (err) {
      return { ok: false, reason: String(err?.message ?? err) };
    } finally {
      try {
        source?.close();
      } catch {}
    }
    Retire_File(sourcePath);
    return { ok: true, skipped: false, count };
  };

  const Import_Legacy = async () => {
    if (state.backend !== "sql") return [];
    const resultList = [];
    for (const item of Legacy_File_List) {
      const flagKey = "legacy_merged:" + item.domain;
      if ((await Meta_Get("main", flagKey)) === "1") continue;
      const result = await Import_Legacy_File(item.file);
      if (result.ok) await Meta_Set("main", flagKey, "1");
      resultList.push({ domain: item.domain, file: item.file, ...result });
      if (!result.ok) Hades?.W?.("旧账本合并失败（" + item.file + "）: " + result.reason);
      else if (!result.skipped) Hades?.O?.("旧账本已并入单库: " + item.file + " 共 " + result.count + " 行");
    }
    return resultList;
  };

  const instance = {
    Open,
    Close,
    Checkpoint,
    Tx,
    Migrate,
    Meta_Get,
    Meta_Set,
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
    Gn_Claim,
    Gn_Receipt_Prune,
    St_Watch_List,
    St_Watch_Add,
    St_Watch_Remove,
    St_Watch_Count,
    St_Watch_Has,
    St_Watch_Reset,
    St_Push_Sub_List,
    St_Push_Sub_Add,
    St_Push_Sub_Remove,
    St_Push_Sub_Count,
    St_Push_Sub_Bump,
    St_Push_Claim,
    St_Push_Release,
    St_Push_Mark,
    St_Push_Pending,
    St_Push_State_Get,
    St_Push_State_Save,
    St_Push_Receipt_Prune,
    Import_Legacy,
    Retire_File
  };

  Object.defineProperty(instance, "Backend", { get: () => state.backend });
  Object.defineProperty(instance, "Dir", { get: () => state.dir });
  Object.defineProperty(instance, "File", { get: () => File_Name });
  Object.defineProperty(instance, "Path", { get: () => (state.dir ? path.join(state.dir, File_Name) : "") });
  Object.defineProperty(instance, "Conn", { get: () => (state.backend === "sql" ? state.db : null) });

  const existing = globalThis[Store_Symbol];
  if (existing && existing !== instance) {
    if (existing.Backend !== "none" && existing.Dir === state.dir) return existing;
    if (existing.Backend === "none") delete globalThis[Store_Symbol];
  }
  return instance;
}

export default { CowStore };
