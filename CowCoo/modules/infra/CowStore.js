import fsSync from "node:fs";
import path from "node:path";
import {
  Schema_List,
  Meta_Table,
  Version_Target,
  AU_Cache_Target_Map,
  AU_Cache_Target,
  Legacy_File_List,
  Receipt_TTL_Default_Ms,
  DDL_List,
  Bare_Sql,
  Conn_View,
  Empty_File_Store,
  Numeric_Or_Null
} from "./store/Store_Schema.js";
import { Core_Repo } from "./store/Core_Repo.js";
import { GitNotice_Repo } from "./store/GitNotice_Repo.js";
import { Stock_Repo } from "./store/Stock_Repo.js";
import { Fund_Repo } from "./store/Fund_Repo.js";
import { Weather_Repo } from "./store/Weather_Repo.js";
import { Filter_Guard_Repo } from "./store/Filter_Guard_Repo.js";
import { Crypto_Repo } from "./store/Crypto_Repo.js";
import { Ops_Media_Repo } from "./store/Ops_Media_Repo.js";

const Store_Symbol = Symbol.for("Yz.CowCoo.MBT.CowStore.v2");
const File_Name = "CowCoo.db";
const Write_Lock_Id = "CowCoo:Store:Write";
const Write_Lock_TTL_Ms = 20000;
const Default_Stmt_Cache_Max = 512;
const Default_Cache_Size_KB = 16384;
const Default_Mmap_Size_Bytes = 67108864;
const Prune_Tick_Ms = 10 * 60 * 1000;
const Prune_Boot_Delay_Ms = 2 * 60 * 1000;
const Legacy_Kline_Insert_Sql =
  "INSERT OR REPLACE INTO tyche_kline(market,code,scale,day,open,high,low,close,volume,fetched_at) VALUES(?,?,?,?,?,?,?,?,?,?)";

export function CowStore(options = {}) {
  const {
    dir = "",
    walLimitMB = 32,
    cacheSizeKB = Default_Cache_Size_KB,
    mmapSizeBytes = Default_Mmap_Size_Bytes,
    stmtCacheMax = Default_Stmt_Cache_Max,
    enabled = true,
    pruneHour = 9,
    generation = 0,
    Hestia = null,
    Metis = null,
    Hades = null,
    Cerberus = null,
    DocHub = null,
    getDocHub = null
  } = options;
  const pruneHourResolved = Number.isInteger(Number(pruneHour)) && Number(pruneHour) >= 0 && Number(pruneHour) <= 23 ? Number(pruneHour) : 9;
  const resolvedGen = Number(generation) || 0;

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
    regId: "",
    birthGen: resolvedGen,
    pruners: new Map()
  };

  const lock = typeof Metis === "function" ? new Metis("CowStore", Hades, { perId: true }) : null;
  const legacyDir = () => path.join(state.dir, "legacy");
  const legacyFile = () => path.join(legacyDir(), "store.json");

  const Report_Failure = async (err, action, contextInfo = "") => {
    Hades?.W?.(`数据库${action}失败: ${err?.message ?? err}`);
    try {
      const hub = (typeof getDocHub === "function" ? getDocHub() : null) ?? DocHub;
      if (hub?.report) await hub.report(null, "数据库", err instanceof Error ? err : new Error(String(err ?? "")), contextInfo || action, Hades).catch?.(() => false);
    } catch {}
  };

  const Prepare_Cached = (normalizedSql) => {
    if (!state.rawDb) throw new Error("数据库连接还没打开");
    const key = String(normalizedSql ?? "");
    const cached = state.stmtCache.get(key);
    if (cached && cached.gen === state.connGen) {
      state.stmtCache.delete(key);
      state.stmtCache.set(key, cached);
      return cached.stmt;
    }
    const rawStmt = state.rawDb.prepare(key);
    state.stmtCache.set(key, { gen: state.connGen, stmt: rawStmt });
    const cap = Math.max(64, Number(stmtCacheMax) || Default_Stmt_Cache_Max);
    while (state.stmtCache.size > cap) {
      const oldestKey = state.stmtCache.keys().next().value;
      if (oldestKey === undefined) break;
      state.stmtCache.delete(oldestKey);
    }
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
      conn.exec("PRAGMA journal_size_limit=" + (Number(walLimitMB) || 32) * 1024 * 1024);
      const cacheKB = Math.max(1024, Number(cacheSizeKB) || Default_Cache_Size_KB);
      conn.exec("PRAGMA cache_size=-" + cacheKB);
      conn.exec("PRAGMA temp_store=MEMORY");
      const mmapBytes = Math.max(0, Number(mmapSizeBytes) || 0);
      if (mmapBytes > 0) {
        try {
          conn.exec("PRAGMA mmap_size=" + mmapBytes);
        } catch {}
      }
    } catch (err) {
      try {
        conn.close();
      } catch {}
      throw err;
    }
    return { rawDb: conn, view: Conn_View(conn, connHooks) };
  };

  const Save_File_Store = () => {
    fsSync.mkdirSync(legacyDir(), { recursive: true });
    const tempFile = legacyFile() + "." + process.pid + ".tmp";
    fsSync.writeFileSync(tempFile, JSON.stringify(state.file), "utf-8");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fsSync.renameSync(tempFile, legacyFile());
        return;
      } catch (err) {
        if ((err?.code !== "EPERM" && err?.code !== "EBUSY") || attempt === 2) throw err;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
      }
    }
  };

  const Load_File_Store = () => {
    if (state.fileLoaded) return;
    state.file = Empty_File_Store();
    try {
      const raw = fsSync.readFileSync(legacyFile(), "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") state.file = { ...Empty_File_Store(), ...parsed };
    } catch {}
    let dirtyOnLoad = false;
    for (const target of Object.values(AU_Cache_Target_Map)) {
      if (!state.file[target.table] || typeof state.file[target.table] !== "object") state.file[target.table] = {};
    }
    if (state.file.auster_cache && typeof state.file.auster_cache === "object") {
      for (const [cacheKey, row] of Object.entries(state.file.auster_cache)) {
        const target = AU_Cache_Target(cacheKey);
        const cachedRow = state.file[target.table][cacheKey] ?? row;
        state.file[target.table][cacheKey] = Object.fromEntries(target.columns.map((column) => [column, cachedRow[column]]));
      }
      delete state.file.auster_cache;
      dirtyOnLoad = true;
    }
    if (Object.prototype.hasOwnProperty.call(state.file, "auster_cache_claim")) {
      delete state.file.auster_cache_claim;
      dirtyOnLoad = true;
    }
    state.fileLoaded = true;
    if (dirtyOnLoad) {
      try {
        Save_File_Store();
      } catch {}
    }
  };

  const File_Read = (fn) => {
    if (state.backend === "degraded") {
      return Promise.reject(new Error("数据库处于降级状态，拒绝读取回退文件"));
    }
    Load_File_Store();
    return Promise.resolve(fn());
  };

  const File_Write = (fn) => {
    if (state.backend === "degraded") {
      return Promise.reject(new Error("数据库处于降级状态，拒绝回退文件写入"));
    }
    const execWrite = () => {
      Load_File_Store();
      const value = fn();
      Save_File_Store();
      return value;
    };
    if (lock) return lock.run(execWrite, { id: Write_Lock_Id, ttl: Write_Lock_TTL_Ms, wait: true });
    return Promise.resolve(execWrite());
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
      return Promise.reject(new Error("数据库现在不可用，无法执行事务"));
    }
    if (state.backend === "file" || !state.rawDb) {
      return File_Write(() => {
        const value = fn(null);
        if (Is_Thenable(value)) throw new Error("同步事务不能使用 async 函数或返回 Promise");
        return value;
      });
    }
    try {
      return Promise.resolve(Sync_Tx(fn));
    } catch (err) {
      return Promise.reject(err);
    }
  };

  const Sql_All = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).all(...paramList) : []);
  const Sql_Get = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).get(...paramList) : undefined);
  const Sql_Run = (conn, sql, paramList = []) => (conn ? conn.prepare(sql).run(...paramList) : { changes: 0 });

  const Prepare_Legacy_Stock_Kline = (conn) => {
    const tableRow = Sql_Get(conn, "SELECT name FROM sqlite_master WHERE type='table' AND name='tyche_kline'");
    if (!tableRow) return null;
    const columnNameList = Sql_All(conn, "PRAGMA table_info(tyche_kline)").map((row) => row.name);
    if (columnNameList.includes("day")) return null;
    const legacyRowList = columnNameList.includes("payload")
      ? Sql_All(conn, "SELECT * FROM tyche_kline")
      : [];
    conn.exec("DROP TABLE tyche_kline");
    conn.exec("DROP TABLE IF EXISTS tyche_quote");
    conn.exec("DROP TABLE IF EXISTS tyche_layout");
    return legacyRowList;
  };

  const Finish_Legacy_Stock_Kline = (conn, legacyRowList) => {
    if (!Array.isArray(legacyRowList) || legacyRowList.length === 0) return 0;
    let count = 0;
    for (const legacyRow of legacyRowList) {
      let parsed = null;
      try {
        parsed = JSON.parse(String(legacyRow.payload ?? ""));
      } catch {
        parsed = null;
      }
      const barList = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.bars) ? parsed.bars : [];
      const market = String(legacyRow.market ?? "");
      const code = String(legacyRow.code ?? "");
      const scale = Numeric_Or_Null(legacyRow.scale) ?? 0;
      const fetchedAt = Numeric_Or_Null(legacyRow.fetched_at) ?? Date.now();
      for (const bar of barList) {
        const day = String(bar?.day ?? bar?.date ?? "").slice(0, 10);
        const close = Numeric_Or_Null(bar?.close);
        if (!day || close === null) continue;
        Sql_Run(conn, Legacy_Kline_Insert_Sql, [
          market,
          code,
          scale,
          day,
          Numeric_Or_Null(bar?.open),
          Numeric_Or_Null(bar?.high),
          Numeric_Or_Null(bar?.low),
          close,
          Numeric_Or_Null(bar?.volume),
          fetchedAt
        ]);
        count += 1;
      }
    }
    return count;
  };

  const Legacy_Upgrade_Map = {
    stock: {
      4: { Prepare: Prepare_Legacy_Stock_Kline, Finish: Finish_Legacy_Stock_Kline }
    }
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
            const upgrade = Legacy_Upgrade_Map[schema]?.[version];
            const legacyState = upgrade?.Prepare?.(conn) ?? null;
            for (const ddl of DDL_List[schema][version] ?? []) conn.exec(ddl);
            upgrade?.Finish?.(conn, legacyState);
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

  const repoCtx = {
    state,
    Tx,
    Sync_Tx,
    File_Read,
    File_Write,
    Is_Domain_Writable,
    Sql_All,
    Sql_Get,
    Sql_Run,
    Meta_Table,
    AU_Cache_Target_Map,
    AU_Cache_Target,
    Receipt_TTL_Default_Ms,
    Numeric_Or_Null
  };

  const coreRepo = Core_Repo(repoCtx);
  const gitNoticeRepo = GitNotice_Repo(repoCtx);
  const stockRepo = Stock_Repo(repoCtx);
  const fundRepo = Fund_Repo(repoCtx);
  const weatherRepo = Weather_Repo(repoCtx);
  const filterGuardRepo = Filter_Guard_Repo(repoCtx);
  const cryptoRepo = Crypto_Repo(repoCtx);
  const opsMediaRepo = Ops_Media_Repo(repoCtx);

  let pruneTimer = null;
  let bootPruneTimer = null;
  let pruneInFlight = null;

  const Day_Key_Of = (now = new Date()) =>
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const Execute_Prune = async (options = {}) => {
    const nowDate = options.now instanceof Date ? options.now : new Date(Number(options.now) || Date.now());
    const nowMs = nowDate.getTime();
    const today = Day_Key_Of(nowDate);
    if (options.force !== true) {
      const lastDay = String((await coreRepo.Meta_Get("main", "last_prune_day").catch(() => "")) || "");
      const lastAt = Number(await coreRepo.Meta_Get("main", "last_prune_at").catch(() => 0)) || 0;
      const isElapsedDue = lastAt > 0 && nowMs - lastAt >= 86400000;
      const isHourDue = nowDate.getHours() >= pruneHourResolved && lastDay !== today;
      if (!isElapsedDue && !isHourDue) return { skipped: true };
    }
    const summary = {};
    summary.kv = await coreRepo.KV_Prune(nowMs);
    summary.gnReceipt = await gitNoticeRepo.Gn_Receipt_Prune(nowMs);
    summary.gnRuntime = await gitNoticeRepo.GN_Runtime_Prune();
    summary.stReceipt = await stockRepo.St_Push_Receipt_Prune();
    summary.stDeck = await stockRepo.ST_Deck_Purge({ now: nowMs, includeReceipts: false });
    summary.weather = await weatherRepo.Au_Cache_Prune(nowMs);
    summary.fund = await fundRepo.FD_Prune({
      auditDays: 180,
      receiptDays: 30,
      sourceDays: 30,
      navDays: 1095,
      navCodeMax: 100,
      profileDays: 7,
      disclosureDays: 14,
      now: nowMs
    });
    summary.crypto = await cryptoRepo.Pl_Purge({ dailyKeepDays: 60, receiptKeepDays: 30, fxKeepDays: 7, now: nowMs });
    summary.magpie = await opsMediaRepo.Mg_Purge({ dailyKeepDays: 60, now: nowMs });
    summary.argus = await opsMediaRepo.Ag_Purge({ dailyKeepDays: 60, now: nowMs });
    summary.aphrodite = await opsMediaRepo.Ap_Purge();
    summary.guard = await filterGuardRepo.GD_Prune({ hitKeepDays: 90, now: nowMs });
    summary.notice = await opsMediaRepo.NT_Prune({ stateKeepDays: 90, now: nowMs });
    summary.cerberus = await coreRepo.CB_Prune({ keepDays: 7, outboxKeepDays: 7, now: nowMs });
    for (const [name, fn] of state.pruners.entries()) {
      try {
        summary["hook:" + name] = await fn(nowDate);
      } catch (err) {
        Hades?.W?.(`数据库扩展清理 [${name}] 失败: ${err?.message ?? err}`);
      }
    }
    await coreRepo.Meta_Set("main", "last_prune_day", today).catch(() => false);
    await coreRepo.Meta_Set("main", "last_prune_at", String(nowMs)).catch(() => false);
    if (state.backend === "sql" && state.rawDb) {
      try {
        state.rawDb.exec("PRAGMA optimize");
        state.rawDb.exec("PRAGMA shrink_memory");
      } catch {}
    }
    return { skipped: false, summary };
  };

  const Run_Prune = async (options = {}) => {
    if (pruneInFlight) return pruneInFlight;
    const task = (async () => {
      try {
        const sched = Cerberus?.getInstance?.()?.schedule;
        if (options.direct !== true && typeof sched === "function") {
          return await sched(
            { channel: "periodic_bg", priority: "P3", orderingKey: "cowstore:prune", kind: "cowstore_prune" },
            () => Execute_Prune(options)
          );
        }
        return await Execute_Prune(options);
      } catch (err) {
        if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError") {
          return { skipped: true, reason: "paused" };
        }
        await Report_Failure(err, "清理");
        return { skipped: true, error: String(err?.message ?? err) };
      }
    })().finally(() => {
      if (pruneInFlight === task) pruneInFlight = null;
    });
    pruneInFlight = task;
    return task;
  };

  const Register_Pruner = (name = "", fn = null) => {
    const key = String(name ?? "").trim();
    if (!key) return false;
    if (typeof fn !== "function") {
      state.pruners.delete(key);
      return true;
    }
    state.pruners.set(key, fn);
    return true;
  };

  const Start_Prune_Timer = () => {
    if (!pruneTimer) {
      pruneTimer = setInterval(() => {
        void Run_Prune();
      }, Prune_Tick_Ms);
      pruneTimer.unref?.();
    }
    if (!bootPruneTimer) {
      bootPruneTimer = setTimeout(() => {
        bootPruneTimer = null;
        void Run_Prune();
      }, Prune_Boot_Delay_Ms);
      bootPruneTimer.unref?.();
    }
  };

  const Stop_Prune_Timer = () => {
    if (pruneTimer) {
      clearInterval(pruneTimer);
      pruneTimer = null;
    }
    if (bootPruneTimer) {
      clearTimeout(bootPruneTimer);
      bootPruneTimer = null;
    }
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
      if ((await coreRepo.Meta_Get("main", flagKey)) === "1") continue;
      const result = await Import_Legacy_File(item.file, item.domain);
      if (result.ok) await coreRepo.Meta_Set("main", flagKey, "1");
      resultList.push({ domain: item.domain, file: item.file, ...result });
      if (!result.ok) Hades?.W?.("旧账本合并失败（" + item.file + "）: " + result.reason);
    }
    return resultList;
  };

  const Open = async () => {
    if (state.opened && state.backend !== "degraded") return state.backend;
    const stale = globalThis[Store_Symbol];
    const dbPath = state.dir ? path.join(state.dir, File_Name) : "";
    const dbPreExists = Boolean(dbPath && fsSync.existsSync(dbPath));
    if (stale && stale !== instance) {
      try {
        await stale.Close({ force: true });
      } catch {}
      if (globalThis[Store_Symbol] === stale) delete globalThis[Store_Symbol];
    }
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

  const isActiveOps = () => state.activeTx > 0 || state.activeStmt > 0 || state.stmtIterators.size > 0 || state.pendingTxCount > 0;

  const Finalize_Close_Sync = (closeOptions = {}) => {
    const force = closeOptions.force === true;
    if (isActiveOps() && !force) {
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

  const Close = (closeOptions = {}) => {
    if (state.closePromise) return state.closePromise;
    state.closing = true;
    if (!isActiveOps()) {
      return Finalize_Close_Sync(closeOptions);
    }
    const timeoutMs = Number.isFinite(Number(closeOptions.timeoutMs)) ? Math.max(0, Number(closeOptions.timeoutMs)) : 2000;
    const closeTask = (async () => {
      const deadline = performance.now() + timeoutMs;
      while (isActiveOps() && performance.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return Finalize_Close_Sync(closeOptions);
    })().finally(() => {
      if (state.closePromise === closeTask) state.closePromise = null;
    });
    state.closePromise = closeTask;
    return closeTask;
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
    Run_Prune,
    Register_Pruner,
    Is_Degraded,
    Domain_State,
    ...coreRepo,
    ...gitNoticeRepo,
    ...stockRepo,
    ...fundRepo,
    ...weatherRepo,
    ...filterGuardRepo,
    ...cryptoRepo,
    ...opsMediaRepo,
    Import_Legacy,
    Retire_File
  };

  Object.defineProperty(instance, "Backend", { get: () => state.backend });
  Object.defineProperty(instance, "Dir", { get: () => state.dir });
  Object.defineProperty(instance, "File", { get: () => File_Name });
  Object.defineProperty(instance, "Path", { get: () => (state.dir ? path.join(state.dir, File_Name) : "") });
  Object.defineProperty(instance, "Conn", { get: () => (state.backend === "sql" ? state.db : null) });
  Object.defineProperty(instance, "BirthGen", { get: () => state.birthGen });

  const existing = globalThis[Store_Symbol];
  if (existing && existing !== instance) {
    const isSameGen = !resolvedGen || existing.BirthGen === resolvedGen;
    if (existing.Backend !== "none" && existing.Dir === state.dir && isSameGen) return existing;
    if (existing.Backend === "none") delete globalThis[Store_Symbol];
  }
  return instance;
}

export default { CowStore };
