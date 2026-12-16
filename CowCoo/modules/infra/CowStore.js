import fsSync from "node:fs";
import path from "node:path";

const Store_Symbol = Symbol.for("Yz.CowCoo.MBT.CowStore.v2");
const File_Name = "CowCoo.db";
const Schema_List = ["gitnotice", "stock", "cerberus", "weather", "filter"];
const Meta_Table = { main: "core_meta", gitnotice: "gn_meta", stock: "tyche_meta", cerberus: "cb_meta", weather: "auster_meta", filter: "fl_meta" };
const Version_Target = { main: 1, gitnotice: 1, stock: 3, cerberus: 1, weather: 2, filter: 1 };
const Au_Cache_Target_Map = {
  geo: { table: "auster_geo_cache", columns: ["cache_key", "payload", "fetched_at", "expires_at"] },
  weather: { table: "auster_weather_cache", columns: ["cache_key", "payload", "source", "source_kind", "observed_at", "fetched_at", "expires_at"] }
};

const Au_Cache_Target = (cacheKey) => (String(cacheKey).startsWith("auster:geo:") ? Au_Cache_Target_Map.geo : Au_Cache_Target_Map.weather);
const Legacy_File_List = [
  { domain: "gitnotice", file: "CowCoo-GitNotice.db" }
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
    ],
    3: [
      "DROP TABLE IF EXISTS stock.tyche_watch",
      "DROP TABLE IF EXISTS stock.tyche_push_sub",
      "DROP TABLE IF EXISTS stock.tyche_push_receipt",
      "DROP TABLE IF EXISTS stock.tyche_push_state",
      "DROP TABLE IF EXISTS stock.tyche_meta",
      "CREATE TABLE IF NOT EXISTS stock.tyche_watch(uid TEXT NOT NULL,market TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',sort INTEGER NOT NULL DEFAULT 0,added_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid, market, code))",
      "CREATE INDEX IF NOT EXISTS stock.tyche_watch_uid_sort ON tyche_watch(uid, sort)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_push_sub(push_key TEXT PRIMARY KEY,kind TEXT NOT NULL DEFAULT 'close',market TEXT NOT NULL,target TEXT NOT NULL,owner_uid TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS stock.tyche_push_sub_market ON tyche_push_sub(market)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_push_receipt(market TEXT NOT NULL,target TEXT NOT NULL,trading_date TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(market, target, trading_date))",
      "CREATE TABLE IF NOT EXISTS stock.tyche_push_state(market TEXT PRIMARY KEY,last_push TEXT NOT NULL DEFAULT '',last_fail TEXT NOT NULL DEFAULT '',last_fail_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  },
  cerberus: {
    1: [
      "CREATE TABLE IF NOT EXISTS cerberus.cb_task(task_id TEXT PRIMARY KEY,kind TEXT NOT NULL,channel TEXT NOT NULL,priority INTEGER NOT NULL DEFAULT 2,state TEXT NOT NULL DEFAULT 'queued',ordering_key TEXT NOT NULL DEFAULT '',dedupe_key TEXT NOT NULL DEFAULT '',fencing_token INTEGER NOT NULL DEFAULT 0,payload_json TEXT NOT NULL DEFAULT '{}',attempts INTEGER NOT NULL DEFAULT 0,max_attempts INTEGER NOT NULL DEFAULT 3,next_run_at INTEGER NOT NULL DEFAULT 0,lease_until INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,finished_at INTEGER NOT NULL DEFAULT 0,last_error TEXT NOT NULL DEFAULT '',generation INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS cerberus.cb_task_state_next ON cb_task(state, next_run_at)",
      "CREATE INDEX IF NOT EXISTS cerberus.cb_task_channel_state ON cb_task(channel, state)",
      "CREATE INDEX IF NOT EXISTS cerberus.cb_task_ordering ON cb_task(ordering_key, state)",
      "CREATE TABLE IF NOT EXISTS cerberus.cb_attempt(attempt_id TEXT PRIMARY KEY,task_id TEXT NOT NULL,fencing_token INTEGER NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER NOT NULL DEFAULT 0,outcome TEXT NOT NULL DEFAULT '',error TEXT NOT NULL DEFAULT '',metrics_json TEXT NOT NULL DEFAULT '{}')",
      "CREATE INDEX IF NOT EXISTS cerberus.cb_attempt_task ON cb_attempt(task_id, started_at)",
      "CREATE TABLE IF NOT EXISTS cerberus.cb_runtime(runtime_key TEXT PRIMARY KEY,value_json TEXT NOT NULL DEFAULT '{}',fencing_token INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS cerberus.cb_dedupe(dedupe_key TEXT PRIMARY KEY,task_id TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'active',expires_at INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS cerberus.cb_dedupe_expires ON cb_dedupe(expires_at)",
      "CREATE TABLE IF NOT EXISTS cerberus.cb_outbox(outbox_id TEXT PRIMARY KEY,task_id TEXT NOT NULL DEFAULT '',channel TEXT NOT NULL,target TEXT NOT NULL DEFAULT '',payload_json TEXT NOT NULL DEFAULT '{}',state TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_retry_at INTEGER NOT NULL DEFAULT 0,fencing_token INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,sent_at INTEGER NOT NULL DEFAULT 0,last_error TEXT NOT NULL DEFAULT '')",
      "CREATE INDEX IF NOT EXISTS cerberus.cb_outbox_state_next ON cb_outbox(state, next_retry_at)",
      "CREATE INDEX IF NOT EXISTS cerberus.cb_outbox_task ON cb_outbox(task_id)",
      "CREATE TABLE IF NOT EXISTS cerberus.cb_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  },
  weather: {
    1: [
      "CREATE TABLE IF NOT EXISTS weather.auster_cache(cache_key TEXT PRIMARY KEY,payload TEXT NOT NULL,fetched_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,source TEXT NOT NULL DEFAULT '',source_kind TEXT NOT NULL DEFAULT '',observed_at TEXT NOT NULL DEFAULT '')",
      "CREATE INDEX IF NOT EXISTS weather.auster_cache_expires ON auster_cache(expires_at)",
      "CREATE TABLE IF NOT EXISTS weather.auster_provider_state(request_key TEXT PRIMARY KEY,etag TEXT NOT NULL DEFAULT '',last_modified TEXT NOT NULL DEFAULT '',provider_expires_at INTEGER NOT NULL DEFAULT 0,fail_count INTEGER NOT NULL DEFAULT 0,next_retry_at INTEGER NOT NULL DEFAULT 0,disabled INTEGER NOT NULL DEFAULT 0,last_success_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS weather.auster_cache_claim(cache_key TEXT PRIMARY KEY,owner TEXT NOT NULL,expires_at INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS weather.auster_cache_claim_expires ON auster_cache_claim(expires_at)",
      "CREATE TABLE IF NOT EXISTS weather.auster_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ],
    2: [
      "CREATE TABLE IF NOT EXISTS weather.auster_geo_cache(cache_key TEXT PRIMARY KEY,payload TEXT NOT NULL,fetched_at INTEGER NOT NULL,expires_at INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS weather.auster_geo_cache_expires ON auster_geo_cache(expires_at)",
      "CREATE TABLE IF NOT EXISTS weather.auster_weather_cache(cache_key TEXT PRIMARY KEY,payload TEXT NOT NULL,source TEXT NOT NULL DEFAULT '',source_kind TEXT NOT NULL DEFAULT '',observed_at TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL,expires_at INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS weather.auster_weather_cache_expires ON auster_weather_cache(expires_at)",
      "INSERT INTO weather.auster_geo_cache(cache_key,payload,fetched_at,expires_at) SELECT cache_key,payload,fetched_at,expires_at FROM weather.auster_cache WHERE cache_key LIKE 'auster:geo:%'",
      "INSERT INTO weather.auster_weather_cache(cache_key,payload,source,source_kind,observed_at,fetched_at,expires_at) SELECT cache_key,payload,source,source_kind,observed_at,fetched_at,expires_at FROM weather.auster_cache WHERE cache_key NOT LIKE 'auster:geo:%'",
      "DROP TABLE weather.auster_cache"
    ]
  },
  filter: {
    1: [
      "CREATE TABLE IF NOT EXISTS filter.fl_banlist(gid TEXT PRIMARY KEY,created_at TEXT NOT NULL DEFAULT '')",
      "CREATE TABLE IF NOT EXISTS filter.fl_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  }
};

const Bare_Sql = (sql = "") => String(sql).replace(/\b(?:main|gitnotice|stock|cerberus|weather|filter)\./g, "");

const Conn_View = (conn, hooks = null) => ({
  exec: (sql) => conn.exec(Bare_Sql(sql)),
  prepare: (sql) => {
    const normalized = Bare_Sql(sql);
    if (!hooks) return conn.prepare(normalized);
    return hooks.prepare(normalized);
  },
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
  tyche_meta: {},
  cb_task: [],
  cb_attempt: [],
  cb_runtime: {},
  cb_dedupe: {},
  cb_outbox: [],
  cb_meta: {},
  auster_geo_cache: {},
  auster_weather_cache: {},
  auster_provider_state: {},
  auster_cache_claim: {},
  auster_meta: {},
  fl_banlist: [],
  fl_meta: {}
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

  const state = {
    dir: String(dir || ""),
    enabled: enabled !== false,
    backend: "none",
    db: null,
    rawDb: null,
    connGen: 0,
    stmtCache: new Map(),
    stmtIterators: new Set(),
    depth: 0,
    activeTx: 0,
    activeStmt: 0,
    pendingTxCount: 0,
    degraded: false,
    degradedReason: "",
    degradedDomains: new Map(),
    closing: false,
    internalClosing: false,
    closePromise: null,
    lastCheckpoint: null,
    lastClose: null,
    file: Empty_File_Store(),
    fileLoaded: false,
    opened: false,
    regId: ""
  };
  const lock = typeof Metis === "function" ? new Metis("CowStore", Hades, { perId: true }) : null;

  const legacyDir = () => path.join(state.dir, "legacy");
  const legacyFile = () => path.join(legacyDir(), "store.json");

  const Report_Failure = async (err, action, contextInfo = "") => {
    Hades?.W?.(`数据库${action}失败: ${err?.message ?? err}`);
    try {
      if (DocHub?.report) await DocHub.report(null, "数据库", err instanceof Error ? err : new Error(String(err ?? "")), contextInfo || action, Hades).catch?.(() => false);
    } catch {}
  };

  const Prepare_Cached = (sql) => {
    if (!state.rawDb) throw new Error("数据库连接还没打开");
    const normalized = Bare_Sql(sql);
    const cached = state.stmtCache.get(normalized);
    if (cached && cached.gen === state.connGen) return cached.stmt;
    const rawStmt = state.rawDb.prepare(normalized);
    state.stmtCache.set(normalized, { gen: state.connGen, stmt: rawStmt });
    return rawStmt;
  };

  const connHooks = {
    prepare: (normalized) => {
      const wrapCall = (fn) => (...args) => {
        if (!state.rawDb || (state.closing && !state.internalClosing)) throw new Error("数据库正在关闭或不可用");
        const stmt = Prepare_Cached(normalized);
        state.activeStmt += 1;
        try {
          return fn(stmt, args);
        } finally {
          state.activeStmt -= 1;
        }
      };
      return {
        get: wrapCall((stmt, args) => stmt.get(...args)),
        all: wrapCall((stmt, args) => stmt.all(...args)),
        run: wrapCall((stmt, args) => stmt.run(...args)),
        iterate: (...args) => {
          if (!state.rawDb || state.closing) throw new Error("数据库正在关闭或不可用");
          const stmt = Prepare_Cached(normalized);
          const iter = stmt.iterate(...args);
          const token = { iter };
          state.stmtIterators.add(token);
          const finishIter = () => state.stmtIterators.delete(token);
          return {
            next: (...nextArgs) => {
              try {
                const step = iter.next(...nextArgs);
                if (step?.done) finishIter();
                return step;
              } catch (err) {
                finishIter();
                throw err;
              }
            },
            return: (val) => {
              finishIter();
              return typeof iter.return === "function" ? iter.return(val) : { value: val, done: true };
            },
            throw: (err) => {
              finishIter();
              return typeof iter.throw === "function" ? iter.throw(err) : Promise.reject(err);
            },
            [Symbol.iterator]() {
              return this;
            }
          };
        }
      };
    }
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
    return { rawDb: conn, view: Conn_View(conn, connHooks) };
  };

  const Load_File_Store = () => {
    if (state.fileLoaded) return;
    state.file = Empty_File_Store();
    try {
      const raw = fsSync.readFileSync(legacyFile(), "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") state.file = { ...Empty_File_Store(), ...parsed };
    } catch {}
    for (const target of Object.values(Au_Cache_Target_Map)) {
      if (!state.file[target.table] || typeof state.file[target.table] !== "object") state.file[target.table] = {};
    }
    for (const [cacheKey, row] of Object.entries(state.file.auster_cache ?? {})) {
      const target = Au_Cache_Target(cacheKey);
      const cachedRow = state.file[target.table][cacheKey] ?? row;
      state.file[target.table][cacheKey] = Object.fromEntries(target.columns.map((column) => [column, cachedRow[column]]));
    }
    delete state.file.auster_cache;
    state.fileLoaded = true;
  };

  const Save_File_Store = () => {
    fsSync.mkdirSync(legacyDir(), { recursive: true });
    const tempFile = legacyFile() + "." + process.pid + ".tmp";
    fsSync.writeFileSync(tempFile, JSON.stringify(state.file), "utf-8");
    fsSync.renameSync(tempFile, legacyFile());
  };

  const File_Tx = (fn) => {
    if (state.backend === "degraded") {
      return Promise.reject(new Error("数据库处于降级状态，拒绝回退文件写入"));
    }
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

  const Is_Thenable = (value) => value !== null && (typeof value === "object" || typeof value === "function") && typeof value.then === "function";

  const Is_Domain_Writable = (domain = "main") => {
    if (state.closing || state.backend === "degraded") return false;
    if (state.degradedDomains.has("main") || state.degradedDomains.has(domain)) return false;
    return true;
  };

  const Sync_Tx = (fn) => {
    if (state.closing || state.backend === "degraded") {
      throw new Error("数据库现在不可用，这次事务没有写入");
    }
    if (!state.db || !state.rawDb) {
      const value = fn(null);
      if (Is_Thenable(value)) throw new Error("同步事务不能使用 async 函数或返回 Promise");
      return value;
    }
    if (state.depth > 0) {
      const savepoint = "cow_sp_" + state.depth;
      state.rawDb.exec("SAVEPOINT " + savepoint);
      state.depth += 1;
      try {
        const value = fn(state.db);
        if (Is_Thenable(value)) throw new Error("同步事务不能使用 async 函数或返回 Promise");
        state.rawDb.exec("RELEASE SAVEPOINT " + savepoint);
        return value;
      } catch (err) {
        try {
          state.rawDb.exec("ROLLBACK TO SAVEPOINT " + savepoint);
          state.rawDb.exec("RELEASE SAVEPOINT " + savepoint);
        } catch {}
        throw err;
      } finally {
        state.depth -= 1;
      }
    }
    state.rawDb.exec("BEGIN IMMEDIATE");
    state.depth = 1;
    state.activeTx += 1;
    try {
      const value = fn(state.db);
      if (Is_Thenable(value)) throw new Error("同步事务不能使用 async 函数或返回 Promise");
      state.rawDb.exec("COMMIT");
      return value;
    } catch (err) {
      try {
        state.rawDb.exec("ROLLBACK");
      } catch {}
      throw err;
    } finally {
      state.depth = 0;
      state.activeTx -= 1;
    }
  };

  const Tx = (fn) => {
    if (state.closing || state.backend === "degraded") {
      return Promise.reject(new Error("数据库现在不可用，这次没有写入"));
    }
    if (state.backend !== "sql") return File_Tx(fn);
    state.pendingTxCount += 1;
    const runSync = () => Sync_Tx(fn);
    const pending = lock
      ? lock.run(runSync, { id: Write_Lock_Id, ttl: Write_Lock_Ttl_Ms, wait: true })
      : Promise.resolve().then(runSync);
    return pending.finally(() => {
      state.pendingTxCount = Math.max(0, state.pendingTxCount - 1);
    });
  };

  const Sql_All = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).all(...paramList) : []);
  const Sql_Get = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).get(...paramList) : undefined);
  const Sql_Run = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).run(...paramList) : { changes: 0 });

  const Meta_Get = async (schema, key) => {
    if (state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT value FROM " + schema + "." + Meta_Table[schema] + " WHERE key=?", [key]);
      return row ? row.value : null;
    }
    return File_Tx(() => (state.file[Meta_Table[schema]]?.[key] ?? null));
  };

  const Meta_Set = async (schema, key, value) => {
    if (!Is_Domain_Writable(schema)) return false;
    const text = String(value ?? "");
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    await Tx((conn) => {
      for (const schema of ["main", ...Schema_List]) {
        const table = Meta_Table[schema];
        conn.exec("CREATE TABLE IF NOT EXISTS " + schema + "." + table + "(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '')");
        const row = Sql_Get(conn, "SELECT value FROM " + schema + "." + table + " WHERE key='schema_version'");
        const current = Number(row?.value) || 0;
        const target = Version_Target[schema];
        if (current > target) {
          state.degradedDomains.set(schema, { reason: "schema_version_too_high", current, target });
          Hades?.W?.(`数据库域 ${schema} 版本高于当前支持 (${current} > ${target})，已降级并阻断写入`);
          continue;
        }
        if (current === target) continue;
        const savepoint = "cow_migrate_" + schema;
        conn.exec("SAVEPOINT " + savepoint);
        try {
          for (let version = current + 1; version <= target; version += 1) {
            for (const ddl of Ddl_List[schema][version] ?? []) conn.exec(ddl);
          }
          Sql_Run(conn, "INSERT INTO " + schema + "." + table + "(key,value) VALUES('schema_version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [String(target)]);
          conn.exec("RELEASE SAVEPOINT " + savepoint);
        } catch (domainErr) {
          conn.exec("ROLLBACK TO SAVEPOINT " + savepoint);
          conn.exec("RELEASE SAVEPOINT " + savepoint);
          if (schema === "main") throw domainErr;
          state.degradedDomains.set(schema, { reason: String(domainErr?.message ?? domainErr), current, target });
          Hades?.W?.(`数据库域 ${schema} 迁移失败，已禁用该域写入: ${domainErr?.message ?? domainErr}`);
        }
      }
    });
    return true;
  };

  let pruneTimer = null;
  let lastPruneDay = "";
  const Run_Prune = async () => {
    const now = new Date();
    const day = now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate();
    if (now.getHours() !== pruneHourResolved || lastPruneDay === day) return;
    lastPruneDay = day;
    try {
      const gnRemoved = await Gn_Receipt_Prune();
      const stRemoved = await St_Push_Receipt_Prune();
      const auRemoved = await Au_Cache_Prune();
    } catch (err) {
    }
  };
  const Start_Prune_Timer = () => {
    if (pruneTimer) return;
    pruneTimer = setInterval(() => {
      void Run_Prune();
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
    if (state.opened && state.backend !== "degraded") return state.backend;
    const stale = globalThis[Store_Symbol];
    const dbPath = state.dir ? path.join(state.dir, File_Name) : "";
    const dbPreExists = Boolean(dbPath && fsSync.existsSync(dbPath));
    state.opened = true;
    state.closing = false;
    state.closePromise = null;
    if (state.enabled && state.dir) {
      try {
        const opened = await Open_Sql();
        state.rawDb = opened.rawDb;
        state.db = opened.view;
        state.connGen += 1;
        state.stmtCache.clear();
        state.backend = "sql";
        state.degraded = false;
        state.degradedReason = "";
        state.degradedDomains.clear();
        await Migrate();
        await Import_Legacy();
      } catch (err) {
        state.stmtCache.clear();
        try {
          state.rawDb?.close();
        } catch {}
        state.rawDb = null;
        state.db = null;
        if (dbPreExists) {
          state.backend = "degraded";
          state.degraded = true;
          state.degradedReason = String(err?.message ?? err);
          Hades?.E?.(`数据库存在但不可用，保持降级而不切回文件存储: ${state.degradedReason}`);
          await Report_Failure(err, "打开", "SQLite 已存在，拒绝切换文件存储，目录: " + state.dir);
          return state.backend;
        }
        state.backend = "file";
        Load_File_Store();
        await Report_Failure(err, "打开", "改用文件存储，目录: " + state.dir);
      }
    } else {
      state.backend = "file";
      Load_File_Store();
    }
    if (stale && stale !== instance) {
      try {
        await stale.Close({ force: true });
      } catch {}
      if (globalThis[Store_Symbol] === stale) delete globalThis[Store_Symbol];
    }
    globalThis[Store_Symbol] = instance;
    if (Hestia?.registerStrong && !state.regId) {
      state.regId = "CowCoo:Store:" + Date.now().toString(36) + ":" + Math.random().toString(36).slice(2, 6);
      Hestia.registerStrong("CowStore", state.regId, state.db ?? state.file, () => {
        void Close({ force: true });
      });
    }
    Start_Prune_Timer();
    return state.backend;
  };

  const Checkpoint = () => {
    if (state.backend !== "sql" || !state.rawDb) {
      state.lastCheckpoint = { ok: false, busy: -1, log: -1, checkpointed: -1, reason: state.backend };
      return false;
    }
    if (state.activeTx > 0 || state.activeStmt > 0 || state.stmtIterators.size > 0) {
      state.lastCheckpoint = { ok: false, busy: 1, log: -1, checkpointed: -1, reason: "active_ops" };
      return false;
    }
    try {
      const row = state.rawDb.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
      const busy = Number(row?.busy ?? 1);
      const log = Number(row?.log ?? -1);
      const checkpointed = Number(row?.checkpointed ?? -2);
      const ok = busy === 0 && log === checkpointed;
      state.lastCheckpoint = { ok, busy, log, checkpointed, reason: ok ? "ok" : busy !== 0 ? "wal_busy" : "wal_partial" };
      return ok;
    } catch (err) {
      state.lastCheckpoint = { ok: false, busy: 1, log: -1, checkpointed: -1, reason: String(err?.message ?? err) };
      return false;
    }
  };

  const Has_Active_Ops = () => state.activeTx > 0 || state.activeStmt > 0 || state.stmtIterators.size > 0 || state.pendingTxCount > 0;

  const Finalize_Close_Sync = (options = {}) => {
    const force = options.force === true;
    if (Has_Active_Ops() && !force) {
      state.lastClose = {
        ok: false,
        settled: false,
        drained: false,
        activeTx: state.activeTx,
        activeStmt: state.activeStmt,
        activeIterators: state.stmtIterators.size,
        pendingTxCount: state.pendingTxCount,
        checkpoint: null,
        reason: "active_ops"
      };
      state.closing = false;
      return false;
    }
    if (state.backend === "sql" && state.rawDb) {
      state.stmtCache.clear();
      state.internalClosing = true;
      const cpOk = Checkpoint();
      state.internalClosing = false;
      if (!cpOk && !force) {
        state.lastClose = {
          ok: false,
          settled: false,
          drained: true,
          checkpoint: state.lastCheckpoint,
          reason: state.lastCheckpoint?.reason || "checkpoint_incomplete"
        };
        state.closing = false;
        return false;
      }
      try {
        state.rawDb.close();
      } catch (err) {
        state.lastClose = {
          ok: false,
          settled: false,
          drained: true,
          checkpoint: state.lastCheckpoint,
          reason: String(err?.message ?? err)
        };
        state.closing = false;
        return false;
      }
    }
    Stop_Prune_Timer();
    if (state.regId) {
      Hestia?.unregister?.(state.regId);
      state.regId = "";
    }
    if (globalThis[Store_Symbol] === instance) delete globalThis[Store_Symbol];
    state.db = null;
    state.rawDb = null;
    state.stmtCache.clear();
    state.stmtIterators.clear();
    state.backend = "none";
    state.opened = false;
    state.closing = false;
    state.depth = 0;
    state.degraded = false;
    state.degradedReason = "";
    state.degradedDomains.clear();
    state.lastClose = { ok: true, settled: true, drained: true, checkpoint: state.lastCheckpoint };
    return true;
  };

  const Close = (options = {}) => {
    if (state.closePromise) return state.closePromise;
    state.closing = true;
    if (!Has_Active_Ops()) {
      return Finalize_Close_Sync(options);
    }
    const timeoutMs = Number.isFinite(Number(options.timeoutMs)) ? Math.max(0, Number(options.timeoutMs)) : 2000;
    const p = (async () => {
      const deadline = performance.now() + timeoutMs;
      while (Has_Active_Ops() && performance.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return Finalize_Close_Sync(options);
    })().finally(() => {
      if (state.closePromise === p) state.closePromise = null;
    });
    state.closePromise = p;
    return p;
  };

  const Gn_Repo_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM gitnotice.gn_repo ORDER BY created_at");
    return File_Tx(() => state.file.gn_repo.map((row) => ({ ...row })));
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
    if (!Is_Domain_Writable("gitnotice")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return repoKey ? Sql_All(state.db, "SELECT * FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]) : Sql_All(state.db, "SELECT * FROM gitnotice.gn_sub");
    }
    return File_Tx(() => state.file.gn_sub.filter((item) => repoKey === null || item.repo_key === repoKey).map((row) => ({ ...row })));
  };

  const Gn_Sub_Add = async (repoKey = "", target = "") => {
    if (!repoKey || !target || !Is_Domain_Writable("gitnotice")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (!Is_Domain_Writable("gitnotice")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (state.backend === "degraded") return 0;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM gitnotice.gn_sub WHERE repo_key=?", [repoKey]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.gn_sub.filter((item) => item.repo_key === repoKey).length);
  };

  const Gn_Runtime_Get = async (repoKey = "") => {
    if (state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM gitnotice.gn_runtime WHERE repo_key=?", [repoKey]);
      return row ? { ...row } : null;
    }
    return File_Tx(() => (state.file.gn_runtime[repoKey] ? { ...state.file.gn_runtime[repoKey] } : null));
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
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM gitnotice.gn_runtime");
    return File_Tx(() => Object.values(state.file.gn_runtime).map((row) => ({ ...row })));
  };

  const Gn_Claim = async (receiptKey = "", meta = {}) => {
    if (!receiptKey || !Is_Domain_Writable("gitnotice")) return false;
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
      await Tx((conn) => {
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
    return File_Tx(() => {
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
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return uid ? Sql_All(state.db, "SELECT * FROM stock.tyche_watch WHERE uid=? ORDER BY sort", [uid]) : Sql_All(state.db, "SELECT * FROM stock.tyche_watch ORDER BY uid, sort");
    }
    return File_Tx(() => state.file.tyche_watch.filter((row) => uid === null || row.uid === uid).map((row) => ({ ...row })));
  };

  const St_Watch_Add = async (uid = "", rowList = []) => {
    if (!Is_Domain_Writable("stock")) return false;
    const rows = rowList.map((row) => Normalize_Watch_Row({ ...row, uid, added_at: row.added_at ?? row.addedAt ?? Date.now() })).filter((row) => row.market && row.code);
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (!Is_Domain_Writable("stock")) return false;
    const removeAll = keyList === null || keyList.length === 0;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (state.backend === "degraded") return 0;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM stock.tyche_watch WHERE uid=?", [uid]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.tyche_watch.filter((row) => row.uid === uid).length);
  };

  const St_Watch_Has = async (uid = "", market = "", code = "") => {
    if (state.backend === "degraded") return false;
    if (state.backend === "sql") {
      return Boolean(Sql_Get(state.db, "SELECT 1 FROM stock.tyche_watch WHERE uid=? AND market=? AND code=?", [uid, market, code]));
    }
    return File_Tx(() => state.file.tyche_watch.some((row) => row.uid === uid && row.market === market && row.code === code));
  };

  const St_Watch_Reset = async (uid = "") => {
    return St_Watch_Remove(uid, null);
  };

  const St_Push_Sub_List = async (market = null) => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return market ? Sql_All(state.db, "SELECT * FROM stock.tyche_push_sub WHERE market=? ORDER BY created_at", [market]) : Sql_All(state.db, "SELECT * FROM stock.tyche_push_sub ORDER BY created_at");
    }
    return File_Tx(() => state.file.tyche_push_sub.filter((row) => market === null || row.market === market).map((row) => ({ ...row })));
  };

  const St_Push_Sub_Add = async (sub = {}) => {
    if (!Is_Domain_Writable("stock")) return false;
    const row = Normalize_Push_Sub_Row({ ...sub, push_key: sub.push_key ?? sub.pushKey ?? "" });
    if (!row.push_key || !row.market || !row.target) return false;
    row.created_at = row.created_at || Date.now();
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (!Is_Domain_Writable("stock")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (state.backend === "degraded") return 0;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM stock.tyche_push_sub WHERE market=? AND enabled=1", [market]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.tyche_push_sub.filter((item) => item.market === market && item.enabled === 1).length);
  };

  const St_Push_Sub_Bump = async (pushKey = "") => {
    if (!Is_Domain_Writable("stock")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (!market || !target || !tradingDate || !Is_Domain_Writable("stock")) return false;
    if (state.backend === "sql") {
      let claimed = false;
      await Tx((conn) => {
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
    if (!Is_Domain_Writable("stock")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (!Is_Domain_Writable("stock")) return false;
    const nextOk = ok ? 1 : 0;
    if (state.backend === "sql") {
      await Tx((conn) => {
        if (nextOk === 1) {
          Sql_Run(conn, "UPDATE stock.tyche_push_receipt SET ok=1,at=? WHERE market=? AND target=? AND trading_date=? AND ok=0", [Date.now(), market, target, tradingDate]);
        } else {
          Sql_Run(conn, "UPDATE stock.tyche_push_receipt SET at=? WHERE market=? AND target=? AND trading_date=? AND ok=0", [Date.now(), market, target, tradingDate]);
        }
      });
      return true;
    }
    return File_Tx(() => {
      const key = market + "|" + target + "|" + tradingDate;
      const row = state.file.tyche_push_receipt[key];
      if (row && row.ok === 0) state.file.tyche_push_receipt[key] = { ...row, ok: nextOk, at: Date.now() };
      return true;
    });
  };

  const St_Push_Pending = async (market = "", tradingDate = "") => {
    if (state.backend === "degraded") return 0;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM stock.tyche_push_sub AS sub LEFT JOIN stock.tyche_push_receipt AS rec ON rec.market=sub.market AND rec.target=sub.target AND rec.trading_date=? WHERE sub.market=? AND sub.enabled=1 AND rec.target IS NULL", [tradingDate, market]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.tyche_push_sub.filter((sub) => sub.market === market && sub.enabled === 1 && !state.file.tyche_push_receipt[market + "|" + sub.target + "|" + tradingDate]).length);
  };

  const St_Push_State_Get = async (market = "") => {
    if (state.backend === "degraded") return { market, last_push: "", last_fail: "", last_fail_at: 0 };
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM stock.tyche_push_state WHERE market=?", [market]);
      return row ? { ...row } : { market, last_push: "", last_fail: "", last_fail_at: 0 };
    }
    return File_Tx(() => (state.file.tyche_push_state[market] ? { market, ...state.file.tyche_push_state[market] } : { market, last_push: "", last_fail: "", last_fail_at: 0 }));
  };

  const St_Push_State_Save = async (market = "", row = {}) => {
    if (!Is_Domain_Writable("stock")) return false;
    const record = { last_push: String(row.last_push ?? ""), last_fail: String(row.last_fail ?? ""), last_fail_at: Number(row.last_fail_at) || 0 };
    if (state.backend === "sql") {
      await Tx((conn) => {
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
    if (!Is_Domain_Writable("stock")) return 0;
    const edge = Date.now() - keepWindowMs;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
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

  const Au_Cache_Get = async (cacheKey, now = Date.now()) => {
    if (!cacheKey || state.backend === "degraded") return null;
    const target = Au_Cache_Target(cacheKey);
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM weather." + target.table + " WHERE cache_key=?", [cacheKey]);
      if (!row) return null;
      if ((Number(row.expires_at) || 0) <= now) {
        await Tx((conn) => {
          Sql_Run(conn, "DELETE FROM weather." + target.table + " WHERE cache_key=?", [cacheKey]);
        }).catch(() => {});
        return null;
      }
      return row;
    }
    return File_Tx(() => {
      const row = state.file[target.table]?.[cacheKey];
      if (!row) return null;
      if ((Number(row.expires_at) || 0) <= now) {
        delete state.file[target.table][cacheKey];
        return null;
      }
      return { ...row };
    });
  };

  const Au_Cache_Set = async (entry = {}) => {
    if (!Is_Domain_Writable("weather") || !entry.cache_key) return false;
    const target = Au_Cache_Target(entry.cache_key);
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
    return File_Tx(() => {
      if (!state.file[target.table]) state.file[target.table] = {};
      state.file[target.table][record.cache_key] = Object.fromEntries(target.columns.map((key) => [key, record[key]]));
      return true;
    });
  };

  const Au_Cache_Delete = async (cacheKey) => {
    if (!Is_Domain_Writable("weather") || !cacheKey) return false;
    const target = Au_Cache_Target(cacheKey);
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(conn, "DELETE FROM weather." + target.table + " WHERE cache_key=?", [cacheKey]);
        return true;
      });
    }
    return File_Tx(() => {
      if (state.file[target.table]) delete state.file[target.table][cacheKey];
      return true;
    });
  };

  const Au_Cache_Prune = async (now = Date.now()) => {
    if (!Is_Domain_Writable("weather")) return 0;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        for (const target of Object.values(Au_Cache_Target_Map)) {
          const result = Sql_Run(conn, "DELETE FROM weather." + target.table + " WHERE expires_at <= ?", [now]);
          removed += Number(result.changes) || 0;
        }
        const result = Sql_Run(conn, "DELETE FROM weather.auster_cache_claim WHERE expires_at <= ?", [now]);
        removed += Number(result.changes) || 0;
      });
      return removed;
    }
    return File_Tx(() => {
      let removed = 0;
      for (const target of Object.values(Au_Cache_Target_Map)) {
        for (const [cacheKey, row] of Object.entries(state.file[target.table] || {})) {
          if ((Number(row?.expires_at) || 0) <= now) {
            delete state.file[target.table][cacheKey];
            removed += 1;
          }
        }
      }
      for (const [cacheKey, row] of Object.entries(state.file.auster_cache_claim || {})) {
        if ((Number(row?.expires_at) || 0) <= now) {
          delete state.file.auster_cache_claim[cacheKey];
          removed += 1;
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
    return File_Tx(() => (state.file.auster_provider_state?.[requestKey] ? { ...state.file.auster_provider_state[requestKey] } : null));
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
    return File_Tx(() => {
      if (!state.file.auster_provider_state) state.file.auster_provider_state = {};
      state.file.auster_provider_state[record.request_key] = record;
      return true;
    });
  };

  const Au_Provider_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM weather.auster_provider_state ORDER BY request_key");
    return File_Tx(() => Object.values(state.file.auster_provider_state || {}).map((item) => ({ ...item })));
  };

  const Au_Claim_Try = async (cacheKey, owner, ttlMs = 120000, now = Date.now()) => {
    if (!Is_Domain_Writable("weather") || !cacheKey || !owner) return false;
    const expiresAt = now + Math.max(1000, Number(ttlMs) || 120000);
    if (state.backend === "sql") {
      return Tx((conn) => {
        Sql_Run(conn, "DELETE FROM weather.auster_cache_claim WHERE cache_key=? AND expires_at <= ?", [cacheKey, now]);
        const result = Sql_Run(conn, "INSERT OR IGNORE INTO weather.auster_cache_claim(cache_key,owner,expires_at) VALUES(?,?,?)", [cacheKey, owner, expiresAt]);
        if (result.changes > 0) return true;
        const row = Sql_Get(conn, "SELECT owner FROM weather.auster_cache_claim WHERE cache_key=?", [cacheKey]);
        return row?.owner === owner;
      });
    }
    return File_Tx(() => {
      if (!state.file.auster_cache_claim) state.file.auster_cache_claim = {};
      const existing = state.file.auster_cache_claim[cacheKey];
      if (existing && (Number(existing.expires_at) || 0) > now && existing.owner !== owner) return false;
      state.file.auster_cache_claim[cacheKey] = { cache_key: cacheKey, owner, expires_at: expiresAt };
      return true;
    });
  };

  const Au_Claim_Release = async (cacheKey, owner = "") => {
    if (!Is_Domain_Writable("weather") || !cacheKey) return false;
    if (state.backend === "sql") {
      return Tx((conn) => {
        if (owner) Sql_Run(conn, "DELETE FROM weather.auster_cache_claim WHERE cache_key=? AND owner=?", [cacheKey, owner]);
        else Sql_Run(conn, "DELETE FROM weather.auster_cache_claim WHERE cache_key=?", [cacheKey]);
        return true;
      });
    }
    return File_Tx(() => {
      const existing = state.file.auster_cache_claim?.[cacheKey];
      if (existing && (!owner || existing.owner === owner)) delete state.file.auster_cache_claim[cacheKey];
      return true;
    });
  };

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
    if (state.backend === "sql") return Sql_All(state.db, "SELECT gid,created_at FROM filter.fl_banlist ORDER BY gid");
    return File_Tx(() => state.file.fl_banlist.map((row) => ({ ...row })));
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
    return File_Tx(() => {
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
    return File_Tx(() => {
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

  const Import_Legacy_File = async (fileName = "", domain = "main") => {
    if (!Is_Domain_Writable(domain)) return { ok: true, skipped: true, reason: "domain_degraded" };
    const sourcePath = fileName ? path.join(state.dir, fileName) : "";
    if (!sourcePath || !fsSync.existsSync(sourcePath)) return { ok: true, skipped: true, reason: "no_source" };
    const { DatabaseSync } = await import("node:sqlite");
    let source = null;
    let count = 0;
    try {
      source = new DatabaseSync(sourcePath, { readOnly: true });
      const tableList = Table_Name_List(source);
      const snapshot = [];
      for (const table of tableList) {
        const rowList = source.prepare("SELECT * FROM " + table).all();
        snapshot.push({ table, sourceCols: Column_Name_List(source, table), rowList });
      }
      await Tx((conn) => {
        for (const item of snapshot) {
          const targetColumnList = Column_Name_List(conn, item.table);
          if (targetColumnList.length === 0) continue;
          const columnList = item.sourceCols.filter((name) => targetColumnList.includes(name));
          if (columnList.length === 0 || item.rowList.length === 0) continue;
          const statement = "INSERT OR IGNORE INTO " + item.table + "(" + columnList.join(",") + ") VALUES(" + columnList.map(() => "?").join(",") + ")";
          for (const row of item.rowList) {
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
      if (!Is_Domain_Writable(item.domain)) continue;
      const flagKey = "legacy_merged:" + item.domain;
      if ((await Meta_Get("main", flagKey)) === "1") continue;
      const result = await Import_Legacy_File(item.file, item.domain);
      if (result.ok) await Meta_Set("main", flagKey, "1");
      resultList.push({ domain: item.domain, file: item.file, ...result });
      if (!result.ok) Hades?.W?.("旧账本合并失败（" + item.file + "）: " + result.reason);
      else if (!result.skipped) {}
    }
    return resultList;
  };

  const Checkpoint_Detail = () => (state.lastCheckpoint ? { ...state.lastCheckpoint } : null);
  const Close_Detail = () => (state.lastClose ? { ...state.lastClose } : null);
  const Is_Degraded = (domain = null) => (domain ? state.backend === "degraded" || state.degradedDomains.has("main") || state.degradedDomains.has(domain) : state.backend === "degraded" || state.degraded);
  const Domain_State = (domain = "main") => ({
    backend: state.backend,
    degraded: Is_Degraded(domain),
    writable: Is_Domain_Writable(domain),
    reason: state.degradedDomains.get(domain)?.reason || state.degradedReason || ""
  });

  const instance = {
    Open,
    Close,
    Checkpoint,
    Checkpoint_Detail,
    Close_Detail,
    Sync_Tx,
    Tx,
    Migrate,
    Is_Degraded,
    Domain_State,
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
    Gn_Unclaim,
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
    Au_Cache_Get,
    Au_Cache_Set,
    Au_Cache_Delete,
    Au_Cache_Prune,
    Au_Provider_Get,
    Au_Provider_Save,
    Au_Provider_List,
    Au_Claim_Try,
    Au_Claim_Release,
    Fl_Ban_List,
    Fl_Ban_ReplaceAll,
    Fl_Ban_Import,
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
