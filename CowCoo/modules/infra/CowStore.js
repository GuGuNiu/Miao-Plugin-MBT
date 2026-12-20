import fsSync from "node:fs";
import path from "node:path";

const Store_Symbol = Symbol.for("Yz.CowCoo.MBT.CowStore.v2");
const File_Name = "CowCoo.db";
const Schema_List = ["gitnotice", "stock", "cerberus", "weather", "filter", "crypto", "magpie", "guard", "fund", "argus"];
const Meta_Table = { main: "core_meta", gitnotice: "gn_meta", stock: "tyche_meta", cerberus: "cb_meta", weather: "auster_meta", filter: "fl_meta", crypto: "plutus_meta", magpie: "mg_meta", guard: "gd_meta", fund: "kairos_meta", argus: "ag_meta" };
const Version_Target = { main: 1, gitnotice: 1, stock: 3, cerberus: 1, weather: 2, filter: 1, crypto: 1, magpie: 2, guard: 1, fund: 1, argus: 1 };
const Au_Cache_Target_Map = {
  geo: { table: "auster_geo_cache", columns: ["cache_key", "payload", "fetched_at", "expires_at"] },
  weather: { table: "auster_weather_cache", columns: ["cache_key", "payload", "source", "source_kind", "observed_at", "fetched_at", "expires_at"] }
};

const Au_Cache_Target = (cacheKey) => (String(cacheKey).startsWith("auster:geo:") ? Au_Cache_Target_Map.geo : Au_Cache_Target_Map.weather);
const Legacy_File_List = [
  { domain: "gitnotice", file: "CowCoo-GitNotice.db" }
];
const Receipt_TTL_Default_Ms = 30 * 24 * 60 * 60 * 1000;
const Numeric_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};
const Write_Lock_Id = "CowCoo:Store:Write";
const Write_Lock_TTL_Ms = 20000;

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
  },
  crypto: {
    1: [
      "CREATE TABLE IF NOT EXISTS crypto.plutus_quote(symbol TEXT PRIMARY KEY,rank INTEGER NOT NULL DEFAULT 0,name TEXT NOT NULL DEFAULT '',price REAL,pct REAL,chg REAL,open REAL,high REAL,low REAL,volume REAL,amount REAL,market_cap REAL,circulating REAL,ts INTEGER NOT NULL DEFAULT 0,src TEXT NOT NULL DEFAULT '',updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS crypto.plutus_quote_rank ON plutus_quote(rank)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_quote_daily(symbol TEXT NOT NULL,day TEXT NOT NULL,rank INTEGER NOT NULL DEFAULT 0,name TEXT NOT NULL DEFAULT '',price REAL,pct REAL,chg REAL,open REAL,high REAL,low REAL,volume REAL,amount REAL,market_cap REAL,circulating REAL,ts INTEGER NOT NULL DEFAULT 0,src TEXT NOT NULL DEFAULT '',PRIMARY KEY(symbol, day))",
      "CREATE INDEX IF NOT EXISTS crypto.plutus_quote_daily_day ON plutus_quote_daily(day)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_asset(symbol TEXT PRIMARY KEY,id TEXT NOT NULL DEFAULT '',name TEXT NOT NULL DEFAULT '',rank INTEGER NOT NULL DEFAULT 0,market_cap REAL,circulating REAL,ts INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_watch(uid TEXT NOT NULL,symbol TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',sort INTEGER NOT NULL DEFAULT 0,added_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid, symbol))",
      "CREATE INDEX IF NOT EXISTS crypto.plutus_watch_uid_sort ON plutus_watch(uid, sort)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_push_sub(push_key TEXT PRIMARY KEY,target TEXT NOT NULL,owner_uid TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_push_receipt(target TEXT NOT NULL,slot TEXT NOT NULL,day TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(target, slot, day))",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_push_state(slot TEXT PRIMARY KEY,last_push TEXT NOT NULL DEFAULT '',last_fail TEXT NOT NULL DEFAULT '',last_fail_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  },
  magpie: {
    1: [
      "CREATE TABLE IF NOT EXISTS magpie.mg_usage_daily(day TEXT PRIMARY KEY,calls INTEGER NOT NULL DEFAULT 0,errors INTEGER NOT NULL DEFAULT 0,input_tokens INTEGER NOT NULL DEFAULT 0,output_tokens INTEGER NOT NULL DEFAULT 0,cache_read_tokens INTEGER NOT NULL DEFAULT 0,cache_write_tokens INTEGER NOT NULL DEFAULT 0,reasoning_tokens INTEGER NOT NULL DEFAULT 0,cost REAL NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS magpie.mg_model_stat(model_key TEXT PRIMARY KEY,provider TEXT NOT NULL DEFAULT '',model TEXT NOT NULL DEFAULT '',display_name TEXT NOT NULL DEFAULT '',calls INTEGER NOT NULL DEFAULT 0,input_tokens INTEGER NOT NULL DEFAULT 0,output_tokens INTEGER NOT NULL DEFAULT 0,cache_read_tokens INTEGER NOT NULL DEFAULT 0,reasoning_tokens INTEGER NOT NULL DEFAULT 0,cost REAL NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS magpie.mg_model_stat_calls ON mg_model_stat(calls DESC)",
      "CREATE TABLE IF NOT EXISTS magpie.mg_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ],
    2: [
      "CREATE TABLE IF NOT EXISTS magpie.mg_gateway(gateway_id TEXT PRIMARY KEY,scheme TEXT NOT NULL DEFAULT 'http',host TEXT NOT NULL,port INTEGER NOT NULL,key_cipher TEXT NOT NULL DEFAULT '',key_mask TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT 'manual',is_default INTEGER NOT NULL DEFAULT 0,pid INTEGER NOT NULL DEFAULT 0,version TEXT NOT NULL DEFAULT '',host_name TEXT NOT NULL DEFAULT '',started_at TEXT NOT NULL DEFAULT '',last_status TEXT NOT NULL DEFAULT '',last_checked_at INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE UNIQUE INDEX IF NOT EXISTS magpie.mg_gateway_default ON mg_gateway(is_default) WHERE is_default = 1"
    ]
  },
  argus: {
    1: [
      "CREATE TABLE IF NOT EXISTS argus.ag_daily(day TEXT PRIMARY KEY,total INTEGER NOT NULL DEFAULT 0,solved INTEGER NOT NULL DEFAULT 0,failed INTEGER NOT NULL DEFAULT 0,ms_sum INTEGER NOT NULL DEFAULT 0,ms_count INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS argus.ag_total(id INTEGER PRIMARY KEY,total INTEGER NOT NULL DEFAULT 0,solved INTEGER NOT NULL DEFAULT 0,failed INTEGER NOT NULL DEFAULT 0,ms_sum INTEGER NOT NULL DEFAULT 0,ms_count INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS argus.ag_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  },
  guard: {
    1: [
      "CREATE TABLE IF NOT EXISTS guard.gd_scope(scope_key TEXT PRIMARY KEY,block_enabled INTEGER,warn_enabled INTEGER,recall_enabled INTEGER,updated_at INTEGER NOT NULL DEFAULT 0,updated_by TEXT NOT NULL DEFAULT '')",      "CREATE TABLE IF NOT EXISTS guard.gd_word(scope_key TEXT NOT NULL,word_key TEXT NOT NULL,word_seal TEXT NOT NULL,category TEXT NOT NULL DEFAULT 'custom',created_at INTEGER NOT NULL DEFAULT 0,created_by TEXT NOT NULL DEFAULT '',PRIMARY KEY(scope_key, word_key))",
      "CREATE TABLE IF NOT EXISTS guard.gd_hit(gid TEXT NOT NULL,uid TEXT NOT NULL,word_key TEXT NOT NULL,category TEXT NOT NULL DEFAULT 'custom',hits INTEGER NOT NULL DEFAULT 0,first_at INTEGER NOT NULL DEFAULT 0,last_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(gid, uid, word_key))",
      "CREATE INDEX IF NOT EXISTS guard.gd_hit_uid ON gd_hit(uid)",
      "CREATE INDEX IF NOT EXISTS guard.gd_hit_last ON gd_hit(last_at)",
      "CREATE TABLE IF NOT EXISTS guard.gd_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  },
  fund: {
    1: [
      "CREATE TABLE IF NOT EXISTS fund.kairos_quote(code TEXT PRIMARY KEY,name TEXT NOT NULL DEFAULT '',nav REAL,acc_nav REAL,nav_date TEXT NOT NULL DEFAULT '',daily_pct REAL,estimate_nav REAL,estimate_pct REAL,estimate_at TEXT NOT NULL DEFAULT '',estimate_state TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,last_access_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_nav(code TEXT PRIMARY KEY,payload TEXT NOT NULL DEFAULT '{}',from_date TEXT NOT NULL DEFAULT '',to_date TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,last_access_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_nav_fetched ON kairos_nav(fetched_at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_profile(code TEXT PRIMARY KEY,payload TEXT NOT NULL DEFAULT '{}',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,manager_name TEXT NOT NULL DEFAULT '',manager_avatar_url TEXT NOT NULL DEFAULT '')",
      "CREATE TABLE IF NOT EXISTS fund.kairos_disclosure(code TEXT NOT NULL,kind TEXT NOT NULL,report_date TEXT NOT NULL DEFAULT '',payload TEXT NOT NULL DEFAULT '{}',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(code, kind, report_date))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_watch(uid TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',sort INTEGER NOT NULL DEFAULT 0,added_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid, code))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_watch_uid_sort ON kairos_watch(uid, sort)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_sub(push_key TEXT PRIMARY KEY,kind TEXT NOT NULL DEFAULT 'nav',target TEXT NOT NULL,owner_uid TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_push_sub_target ON kairos_push_sub(target)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_receipt(target TEXT NOT NULL,slot TEXT NOT NULL,day TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(target, slot, day))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_push_receipt_at ON kairos_push_receipt(at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_state(slot TEXT PRIMARY KEY,last_push TEXT NOT NULL DEFAULT '',last_fail TEXT NOT NULL DEFAULT '',last_fail_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_source_health(source_id TEXT NOT NULL,capability TEXT NOT NULL,state TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,last_ok_at INTEGER NOT NULL DEFAULT 0,last_fail_at INTEGER NOT NULL DEFAULT 0,next_retry_at INTEGER NOT NULL DEFAULT 0,last_error TEXT NOT NULL DEFAULT '',latency_ms INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(source_id, capability))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER NOT NULL,actor_uid TEXT NOT NULL DEFAULT '',group_id TEXT NOT NULL DEFAULT '',role TEXT NOT NULL DEFAULT '',action TEXT NOT NULL DEFAULT '',target TEXT NOT NULL DEFAULT '',result TEXT NOT NULL DEFAULT '',detail TEXT NOT NULL DEFAULT '')",
      "CREATE INDEX IF NOT EXISTS fund.kairos_audit_at ON kairos_audit(at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_calendar(market TEXT NOT NULL,trade_date TEXT NOT NULL,is_open INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(market, trade_date))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  }
};

const Bare_Sql = (sql = "") => String(sql).replace(/\b(?:main|gitnotice|stock|cerberus|weather|filter|crypto|magpie|guard|fund|argus)\./g, "");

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
  fl_meta: {},
  plutus_quote: {},
  plutus_quote_daily: {},
  plutus_asset: {},
  plutus_watch: [],
  plutus_push_sub: [],
  plutus_push_receipt: {},
  plutus_push_state: {},
  plutus_meta: {},
  mg_usage_daily: {},
  mg_model_stat: {},
  mg_gateway: {},
  mg_meta: {},
  ag_daily: {},
  ag_total: {},
  ag_meta: {},
  gd_scope: {},
  gd_word: [],
  gd_hit: [],
  gd_meta: {},
  kairos_quote: {},
  kairos_nav: {},
  kairos_profile: {},
  kairos_disclosure: {},
  kairos_watch: [],
  kairos_push_sub: [],
  kairos_push_receipt: {},
  kairos_push_state: {},
  kairos_source_health: {},
  kairos_audit: [],
  kairos_calendar: {},
  kairos_meta: {}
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
  const { dir = "", walLimitMB = 32, enabled = true, pruneHour = 9, Hestia = null, Metis = null, Hades = null, DocHub = null, getDocHub = null } = options;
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
      const hub = (typeof getDocHub === "function" ? getDocHub() : null) ?? DocHub;
      if (hub?.report) await hub.report(null, "数据库", err instanceof Error ? err : new Error(String(err ?? "")), contextInfo || action, Hades).catch?.(() => false);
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
      return lock.run(run, { id: Write_Lock_Id, ttl: Write_Lock_TTL_Ms, wait: true });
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
      ? lock.run(runSync, { id: Write_Lock_Id, ttl: Write_Lock_TTL_Ms, wait: true })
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
      const fdRemoved = await FD_Prune({ auditDays: 180, receiptDays: 90, sourceDays: 30, navDays: 3650, navCodeMax: 30, profileDays: 30, disclosureDays: 90 });
      await Pl_Purge();
      await Mg_Purge();
      await Ag_Purge();
    } catch (err) {
      await Report_Failure(err, "清理");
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

  const FD_Text = (value, fallback = "") => String(value ?? fallback);
  const FD_Num = (value, fallback = 0) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
  };
  const FD_Num_Or_Null = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  };
  const FD_Json = (value, fallback = "{}") => {
    if (typeof value === "string") return value;
    try {
      return JSON.stringify(value ?? {});
    } catch {
      return fallback;
    }
  };
  const FD_Parse = (text, fallback = {}) => {
    try {
      const parsed = JSON.parse(String(text ?? ""));
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  };
  const FD_Quote_Row = (row = {}) => ({
    code: FD_Text(row.code),
    name: FD_Text(row.name),
    nav: FD_Num_Or_Null(row.nav),
    acc_nav: FD_Num_Or_Null(row.acc_nav ?? row.accNav),
    nav_date: FD_Text(row.nav_date ?? row.navDate),
    daily_pct: FD_Num_Or_Null(row.daily_pct ?? row.dailyPct),
    estimate_nav: FD_Num_Or_Null(row.estimate_nav ?? row.estimateNav),
    estimate_pct: FD_Num_Or_Null(row.estimate_pct ?? row.estimatePct),
    estimate_at: FD_Text(row.estimate_at ?? row.estimateAt),
    estimate_state: FD_Text(row.estimate_state ?? row.estimateState),
    source: FD_Text(row.source),
    fetched_at: FD_Num(row.fetched_at ?? row.fetchedAt),
    expires_at: FD_Num(row.expires_at ?? row.expiresAt),
    last_access_at: FD_Num(row.last_access_at ?? row.lastAccessAt)
  });

  const FD_Quote_Get = async (code = "") => {
    const key = FD_Text(code);
    if (!key || state.backend === "degraded") return null;
    const now = Date.now();
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "UPDATE fund.kairos_quote SET last_access_at=? WHERE code=?", [now, key]));
      const row = Sql_Get(state.db, "SELECT * FROM fund.kairos_quote WHERE code=?", [key]);
      return row ? { ...row } : null;
    }
    return File_Tx(() => {
      const row = state.file.kairos_quote[key];
      if (!row) return null;
      row.last_access_at = now;
      return { ...row };
    });
  };

  const FD_Quote_Upsert = async (row = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const record = FD_Quote_Row(row);
    if (!record.code) return false;
    record.last_access_at = record.last_access_at || Date.now();
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO fund.kairos_quote(code,name,nav,acc_nav,nav_date,daily_pct,estimate_nav,estimate_pct,estimate_at,estimate_state,source,fetched_at,expires_at,last_access_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET name=excluded.name,nav=excluded.nav,acc_nav=excluded.acc_nav,nav_date=excluded.nav_date,daily_pct=excluded.daily_pct,estimate_nav=excluded.estimate_nav,estimate_pct=excluded.estimate_pct,estimate_at=excluded.estimate_at,estimate_state=excluded.estimate_state,source=excluded.source,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at,last_access_at=excluded.last_access_at",
          [record.code, record.name, record.nav, record.acc_nav, record.nav_date, record.daily_pct, record.estimate_nav, record.estimate_pct, record.estimate_at, record.estimate_state, record.source, record.fetched_at, record.expires_at, record.last_access_at]
        );
      });
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_quote[record.code] = { ...(state.file.kairos_quote[record.code] ?? {}), ...record };
      return true;
    });
  };

  const FD_Nav_Get = async (code = "") => {
    const key = FD_Text(code);
    if (!key || state.backend === "degraded") return null;
    const now = Date.now();
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "UPDATE fund.kairos_nav SET last_access_at=? WHERE code=?", [now, key]));
      const row = Sql_Get(state.db, "SELECT * FROM fund.kairos_nav WHERE code=?", [key]);
      if (!row) return null;
      return { ...row, payload: FD_Parse(row.payload, {}) };
    }
    return File_Tx(() => {
      const row = state.file.kairos_nav[key];
      if (!row) return null;
      row.last_access_at = now;
      return { ...row, payload: FD_Parse(row.payload, {}) };
    });
  };

  const FD_Nav_Save = async (code = "", payload = {}, meta = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(code);
    if (!key) return false;
    const record = {
      code: key,
      payload: FD_Json(payload),
      from_date: FD_Text(meta.from_date ?? meta.fromDate),
      to_date: FD_Text(meta.to_date ?? meta.toDate),
      source: FD_Text(meta.source),
      fetched_at: FD_Num(meta.fetched_at ?? meta.fetchedAt, Date.now()),
      last_access_at: FD_Num(meta.last_access_at ?? meta.lastAccessAt, Date.now())
    };
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO fund.kairos_nav(code,payload,from_date,to_date,source,fetched_at,last_access_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET payload=excluded.payload,from_date=excluded.from_date,to_date=excluded.to_date,source=excluded.source,fetched_at=excluded.fetched_at,last_access_at=excluded.last_access_at", [record.code, record.payload, record.from_date, record.to_date, record.source, record.fetched_at, record.last_access_at]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_nav[key] = record;
      return true;
    });
  };

  const FD_Profile_Get = async (code = "") => {
    const key = FD_Text(code);
    if (!key || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM fund.kairos_profile WHERE code=?", [key]);
      return row ? { manager_name: "", manager_avatar_url: "", ...row, payload: FD_Parse(row.payload, {}) } : null;
    }
    return File_Tx(() => {
      const row = state.file.kairos_profile[key];
      return row ? { manager_name: "", manager_avatar_url: "", ...row, payload: FD_Parse(row.payload, {}) } : null;
    });
  };

  const FD_Profile_Save = async (code = "", payload = {}, meta = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(code);
    if (!key) return false;
    const data = typeof payload === "string" ? FD_Parse(payload, {}) : payload ?? {};
    const lead = Array.isArray(data?.manager) ? data.manager[0] : null;
    const record = { code: key, payload: FD_Json(payload), source: FD_Text(meta.source), fetched_at: FD_Num(meta.fetched_at ?? meta.fetchedAt, Date.now()), expires_at: FD_Num(meta.expires_at ?? meta.expiresAt), manager_name: FD_Text(lead?.name ?? data?.managerName), manager_avatar_url: FD_Text(lead?.avatarUrl) };
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO fund.kairos_profile(code,payload,source,fetched_at,expires_at,manager_name,manager_avatar_url) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET payload=excluded.payload,source=excluded.source,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at,manager_name=excluded.manager_name,manager_avatar_url=excluded.manager_avatar_url", [record.code, record.payload, record.source, record.fetched_at, record.expires_at, record.manager_name, record.manager_avatar_url]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_profile[key] = record;
      return true;
    });
  };

  const FD_Disclosure_Get = async (code = "", kind = "") => {
    const key = FD_Text(code);
    const kindKey = FD_Text(kind);
    if (!key || !kindKey || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM fund.kairos_disclosure WHERE code=? AND kind=? ORDER BY report_date DESC LIMIT 1", [key, kindKey]);
      return row ? { ...row, payload: FD_Parse(row.payload, {}) } : null;
    }
    return File_Tx(() => {
      const prefix = key + "|" + kindKey + "|";
      const rows = Object.entries(state.file.kairos_disclosure).filter(([itemKey]) => itemKey.startsWith(prefix)).map(([, row]) => row).sort((left, right) => String(right.report_date).localeCompare(String(left.report_date)));
      return rows[0] ? { ...rows[0], payload: FD_Parse(rows[0].payload, {}) } : null;
    });
  };

  const FD_Disclosure_Save = async (code = "", kind = "", reportDate = "", payload = {}, meta = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(code);
    const kindKey = FD_Text(kind);
    if (!key || !kindKey) return false;
    const report = FD_Text(reportDate);
    const record = { code: key, kind: kindKey, report_date: report, payload: FD_Json(payload), source: FD_Text(meta.source), fetched_at: FD_Num(meta.fetched_at ?? meta.fetchedAt, Date.now()), expires_at: FD_Num(meta.expires_at ?? meta.expiresAt) };
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO fund.kairos_disclosure(code,kind,report_date,payload,source,fetched_at,expires_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code,kind,report_date) DO UPDATE SET payload=excluded.payload,source=excluded.source,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at", [record.code, record.kind, record.report_date, record.payload, record.source, record.fetched_at, record.expires_at]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_disclosure[key + "|" + kindKey + "|" + report] = record;
      return true;
    });
  };

  const FD_Watch_List = async (uid = "") => {
    const key = FD_Text(uid);
    if (!key || state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM fund.kairos_watch WHERE uid=? ORDER BY sort, added_at", [key]);
    return File_Tx(() => state.file.kairos_watch.filter((row) => row.uid === key).sort((left, right) => FD_Num(left.sort) - FD_Num(right.sort) || FD_Num(left.added_at) - FD_Num(right.added_at)).map((row) => ({ ...row })));
  };

  const FD_Watch_Add = async (uid = "", rowList = []) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(uid);
    const rows = (Array.isArray(rowList) ? rowList : []).map((row) => ({ uid: key, code: FD_Text(row.code), name: FD_Text(row.name), sort: FD_Num(row.sort), added_at: FD_Num(row.added_at ?? row.addedAt, Date.now()) })).filter((row) => row.uid && /^\d{6}$/.test(row.code));
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        for (const row of rows) Sql_Run(conn, "INSERT INTO fund.kairos_watch(uid,code,name,sort,added_at) VALUES(?,?,?,?,?) ON CONFLICT(uid,code) DO UPDATE SET name=excluded.name,sort=excluded.sort", [row.uid, row.code, row.name, row.sort, row.added_at]);
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) {
        const index = state.file.kairos_watch.findIndex((item) => item.uid === row.uid && item.code === row.code);
        if (index >= 0) state.file.kairos_watch[index] = { ...state.file.kairos_watch[index], ...row };
        else state.file.kairos_watch.push(row);
      }
      return true;
    });
  };

  const FD_Watch_Remove = async (uid = "", codeList = null) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(uid);
    const removeAll = codeList === null || codeList === undefined || (Array.isArray(codeList) && codeList.length === 0);
    const codes = Array.isArray(codeList) ? codeList.map((code) => FD_Text(code)).filter(Boolean) : [];
    if (state.backend === "sql") {
      await Tx((conn) => {
        if (removeAll) {
          Sql_Run(conn, "DELETE FROM fund.kairos_watch WHERE uid=?", [key]);
          return;
        }
        for (const code of codes) Sql_Run(conn, "DELETE FROM fund.kairos_watch WHERE uid=? AND code=?", [key, code]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_watch = state.file.kairos_watch.filter((row) => row.uid !== key || (!removeAll && !codes.includes(row.code)));
      return true;
    });
  };

  const FD_Watch_Count = async (uid = "") => {
    const key = FD_Text(uid);
    if (!key || state.backend === "degraded") return 0;
    if (state.backend === "sql") return FD_Num(Sql_Get(state.db, "SELECT COUNT(*) AS total FROM fund.kairos_watch WHERE uid=?", [key])?.total);
    return File_Tx(() => state.file.kairos_watch.filter((row) => row.uid === key).length);
  };

  const FD_Push_Sub_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM fund.kairos_push_sub ORDER BY created_at");
    return File_Tx(() => state.file.kairos_push_sub.map((row) => ({ ...row })));
  };

  const FD_Push_Sub_Add = async (sub = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const row = { push_key: FD_Text(sub.push_key ?? sub.pushKey), kind: FD_Text(sub.kind, "nav"), target: FD_Text(sub.target), owner_uid: FD_Text(sub.owner_uid ?? sub.ownerUid), fail_count: FD_Num(sub.fail_count ?? sub.failCount), enabled: sub.enabled === 0 || sub.enabled === "0" || sub.enabled === false ? 0 : 1, created_at: FD_Num(sub.created_at ?? sub.createdAt, Date.now()) };
    if (!row.push_key || !row.target) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO fund.kairos_push_sub(push_key,kind,target,owner_uid,fail_count,enabled,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(push_key) DO UPDATE SET kind=excluded.kind,target=excluded.target,owner_uid=excluded.owner_uid,enabled=excluded.enabled", [row.push_key, row.kind, row.target, row.owner_uid, row.fail_count, row.enabled, row.created_at]);
      });
      return true;
    }
    return File_Tx(() => {
      const index = state.file.kairos_push_sub.findIndex((item) => item.push_key === row.push_key);
      if (index >= 0) state.file.kairos_push_sub[index] = { ...state.file.kairos_push_sub[index], ...row };
      else state.file.kairos_push_sub.push(row);
      return true;
    });
  };

  const FD_Push_Sub_Remove = async (pushKey = "") => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(pushKey);
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "DELETE FROM fund.kairos_push_sub WHERE push_key=?", [key]));
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_push_sub = state.file.kairos_push_sub.filter((item) => item.push_key !== key);
      return true;
    });
  };

  const FD_Push_Sub_Bump = async (pushKey = "", disableAt = 0) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(pushKey);
    if (state.backend === "sql") {
      await Tx((conn) => {
        if (disableAt > 0) Sql_Run(conn, "UPDATE fund.kairos_push_sub SET fail_count=fail_count+1,enabled=CASE WHEN fail_count+1>=? THEN 0 ELSE enabled END WHERE push_key=?", [disableAt, key]);
        else Sql_Run(conn, "UPDATE fund.kairos_push_sub SET fail_count=fail_count+1 WHERE push_key=?", [key]);
      });
      return true;
    }
    return File_Tx(() => {
      const index = state.file.kairos_push_sub.findIndex((item) => item.push_key === key);
      if (index >= 0) {
        const next = state.file.kairos_push_sub[index];
        next.fail_count = FD_Num(next.fail_count) + 1;
        if (disableAt > 0 && next.fail_count >= disableAt) next.enabled = 0;
      }
      return true;
    });
  };

  const FD_Push_Claim = async (target = "", slot = "", day = "") => {
    if (!target || !slot || !day || !Is_Domain_Writable("fund")) return false;
    if (state.backend === "sql") {
      let claimed = false;
      await Tx((conn) => {
        const result = Sql_Run(conn, "INSERT OR IGNORE INTO fund.kairos_push_receipt(target,slot,day,ok,at) VALUES(?,?,?,0,?)", [target, slot, day, Date.now()]);
        claimed = Number(result.changes) === 1;
      });
      return claimed;
    }
    return File_Tx(() => {
      const key = target + "|" + slot + "|" + day;
      if (state.file.kairos_push_receipt[key]) return false;
      state.file.kairos_push_receipt[key] = { target, slot, day, ok: 0, at: Date.now() };
      return true;
    });
  };

  const FD_Push_Release = async (target = "", slot = "", day = "") => {
    if (!Is_Domain_Writable("fund")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "DELETE FROM fund.kairos_push_receipt WHERE target=? AND slot=? AND day=? AND ok=0", [target, slot, day]));
      return true;
    }
    return File_Tx(() => {
      const key = target + "|" + slot + "|" + day;
      if (state.file.kairos_push_receipt[key]?.ok === 0) delete state.file.kairos_push_receipt[key];
      return true;
    });
  };

  const FD_Push_Mark = async (target = "", slot = "", day = "", ok = 1) => {
    if (!Is_Domain_Writable("fund")) return false;
    const nextOk = ok ? 1 : 0;
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "UPDATE fund.kairos_push_receipt SET ok=?,at=? WHERE target=? AND slot=? AND day=? AND ok=0", [nextOk, Date.now(), target, slot, day]));
      return true;
    }
    return File_Tx(() => {
      const key = target + "|" + slot + "|" + day;
      if (state.file.kairos_push_receipt[key]?.ok === 0) state.file.kairos_push_receipt[key] = { ...state.file.kairos_push_receipt[key], ok: nextOk, at: Date.now() };
      return true;
    });
  };

  const FD_Push_State_Get = async (slot = "") => {
    const key = FD_Text(slot);
    if (!key || state.backend === "degraded") return { slot: key, last_push: "", last_fail: "", last_fail_at: 0 };
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM fund.kairos_push_state WHERE slot=?", [key]);
      return row ? { ...row } : { slot: key, last_push: "", last_fail: "", last_fail_at: 0 };
    }
    return File_Tx(() => ({ slot: key, last_push: "", last_fail: "", last_fail_at: 0, ...(state.file.kairos_push_state[key] ?? {}) }));
  };

  const FD_Push_State_Save = async (slot = "", row = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(slot);
    if (!key) return false;
    const record = { last_push: FD_Text(row.last_push), last_fail: FD_Text(row.last_fail), last_fail_at: FD_Num(row.last_fail_at) };
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "INSERT INTO fund.kairos_push_state(slot,last_push,last_fail,last_fail_at) VALUES(?,?,?,?) ON CONFLICT(slot) DO UPDATE SET last_push=excluded.last_push,last_fail=excluded.last_fail,last_fail_at=excluded.last_fail_at", [key, record.last_push, record.last_fail, record.last_fail_at]));
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_push_state[key] = record;
      return true;
    });
  };

  const FD_Source_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM fund.kairos_source_health ORDER BY source_id, capability");
    return File_Tx(() => Object.values(state.file.kairos_source_health).map((row) => ({ ...row })));
  };

  const FD_Source_Save = async (row = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const record = { source_id: FD_Text(row.source_id ?? row.sourceId), capability: FD_Text(row.capability), state: FD_Text(row.state), fail_count: FD_Num(row.fail_count ?? row.failCount), last_ok_at: FD_Num(row.last_ok_at ?? row.lastOkAt), last_fail_at: FD_Num(row.last_fail_at ?? row.lastFailAt), next_retry_at: FD_Num(row.next_retry_at ?? row.nextRetryAt), last_error: FD_Text(row.last_error ?? row.lastError), latency_ms: FD_Num(row.latency_ms ?? row.latencyMs), updated_at: FD_Num(row.updated_at ?? row.updatedAt, Date.now()) };
    if (!record.source_id || !record.capability) return false;
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "INSERT INTO fund.kairos_source_health(source_id,capability,state,fail_count,last_ok_at,last_fail_at,next_retry_at,last_error,latency_ms,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(source_id,capability) DO UPDATE SET state=excluded.state,fail_count=excluded.fail_count,last_ok_at=excluded.last_ok_at,last_fail_at=excluded.last_fail_at,next_retry_at=excluded.next_retry_at,last_error=excluded.last_error,latency_ms=excluded.latency_ms,updated_at=excluded.updated_at", [record.source_id, record.capability, record.state, record.fail_count, record.last_ok_at, record.last_fail_at, record.next_retry_at, record.last_error, record.latency_ms, record.updated_at]));
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_source_health[record.source_id + "|" + record.capability] = record;
      return true;
    });
  };

  const FD_Audit_Append = async (row = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const record = { at: FD_Num(row.at, Date.now()), actor_uid: FD_Text(row.actor_uid ?? row.actorUid), group_id: FD_Text(row.group_id ?? row.groupId), role: FD_Text(row.role), action: FD_Text(row.action), target: FD_Text(row.target), result: FD_Text(row.result), detail: FD_Text(row.detail) };
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "INSERT INTO fund.kairos_audit(at,actor_uid,group_id,role,action,target,result,detail) VALUES(?,?,?,?,?,?,?,?)", [record.at, record.actor_uid, record.group_id, record.role, record.action, record.target, record.result, record.detail]));
      return true;
    }
    return File_Tx(() => {
      state.file.kairos_audit.push(record);
      return true;
    });
  };

  const FD_Audit_List = async (limit = 20) => {
    if (state.backend === "degraded") return [];
    const max = Math.max(1, Math.min(200, FD_Num(limit, 20)));
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM fund.kairos_audit ORDER BY id DESC LIMIT ?", [max]);
    return File_Tx(() => state.file.kairos_audit.slice(-max).reverse().map((row) => ({ ...row })));
  };

  const FD_Calendar_Get = async (market = "cn") => {
    const key = FD_Text(market, "cn");
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM fund.kairos_calendar WHERE market=? ORDER BY trade_date", [key]);
    return File_Tx(() => Object.values(state.file.kairos_calendar).filter((row) => row.market === key).sort((left, right) => String(left.trade_date).localeCompare(String(right.trade_date))).map((row) => ({ ...row })));
  };

  const FD_Calendar_Save = async (market = "cn", dayList = []) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(market, "cn");
    const rows = (Array.isArray(dayList) ? dayList : []).map((row) => ({ market: key, trade_date: FD_Text(row.trade_date ?? row.tradeDate), is_open: row.is_open === false || row.isOpen === false ? 0 : 1 })).filter((row) => row.trade_date);
    if (state.backend === "sql") {
      await Tx((conn) => {
        for (const row of rows) Sql_Run(conn, "INSERT INTO fund.kairos_calendar(market,trade_date,is_open) VALUES(?,?,?) ON CONFLICT(market,trade_date) DO UPDATE SET is_open=excluded.is_open", [row.market, row.trade_date, row.is_open]);
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) state.file.kairos_calendar[row.market + "|" + row.trade_date] = row;
      return true;
    });
  };

  const FD_Prune = async (options = {}) => {
    if (!Is_Domain_Writable("fund")) return 0;
    const now = FD_Num(options.now, Date.now());
    const receiptEdge = now - FD_Num(options.receiptDays, 90) * 86400000;
    const auditEdge = now - FD_Num(options.auditDays, 180) * 86400000;
    const sourceEdge = now - FD_Num(options.sourceDays, 30) * 86400000;
    const navEdge = now - FD_Num(options.navDays, 3650) * 86400000;
    const profileEdge = now - FD_Num(options.profileDays, 30) * 86400000;
    const disclosureEdge = now - FD_Num(options.disclosureDays, 90) * 86400000;
    const navMax = Math.max(1, FD_Num(options.navCodeMax, 30));
    let removed = 0;
    if (state.backend === "sql") {
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_push_receipt WHERE at < ?", [receiptEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_audit WHERE at < ?", [auditEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_source_health WHERE updated_at < ?", [sourceEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_profile WHERE expires_at < ?", [profileEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_disclosure WHERE expires_at < ?", [disclosureEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_nav WHERE fetched_at < ?", [navEdge]).changes) || 0;
        const rows = Sql_All(conn, "SELECT code FROM fund.kairos_nav ORDER BY last_access_at DESC");
        for (const row of rows.slice(navMax)) {
          Sql_Run(conn, "DELETE FROM fund.kairos_nav WHERE code=?", [row.code]);
          removed += 1;
        }
      });
      return removed;
    }
    return File_Tx(() => {
      for (const [key, row] of Object.entries(state.file.kairos_push_receipt)) if (FD_Num(row?.at) < receiptEdge) { delete state.file.kairos_push_receipt[key]; removed += 1; }
      state.file.kairos_audit = state.file.kairos_audit.filter((row) => {
        if (FD_Num(row?.at) >= auditEdge) return true;
        removed += 1;
        return false;
      });
      for (const [key, row] of Object.entries(state.file.kairos_source_health)) if (FD_Num(row?.updated_at) < sourceEdge) { delete state.file.kairos_source_health[key]; removed += 1; }
      for (const [key, row] of Object.entries(state.file.kairos_profile)) if (FD_Num(row?.expires_at) < profileEdge) { delete state.file.kairos_profile[key]; removed += 1; }
      for (const [key, row] of Object.entries(state.file.kairos_disclosure)) if (FD_Num(row?.expires_at) < disclosureEdge) { delete state.file.kairos_disclosure[key]; removed += 1; }
      const navRows = Object.entries(state.file.kairos_nav).filter(([, row]) => FD_Num(row?.fetched_at) >= navEdge).sort((left, right) => FD_Num(right[1]?.last_access_at) - FD_Num(left[1]?.last_access_at));
      for (const [key, row] of Object.entries(state.file.kairos_nav)) if (FD_Num(row?.fetched_at) < navEdge) { delete state.file.kairos_nav[key]; removed += 1; }
      for (const [key] of navRows.slice(navMax)) { delete state.file.kairos_nav[key]; removed += 1; }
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
    return File_Tx(() => (state.file.gd_scope?.[key] ? GD_Scope_Row(state.file.gd_scope[key]) : null));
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
    return File_Tx(() => {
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
    return File_Tx(() => {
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
    return File_Tx(() => (state.file.gd_word ?? []).filter((row) => row.scope_key === key).map(GD_Word_Row));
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
    return File_Tx(() => {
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
    return File_Tx(() => {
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
    return File_Tx(() => {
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
    return File_Tx(() => {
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
    return File_Tx(() => {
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
    return File_Tx(() => {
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
    return File_Tx(() => (state.file.gd_hit ?? []).filter((row) => !groupId || row.gid === groupId).reduce((sum, row) => sum + (Number(row.hits) || 0), 0));
  };

  const Pl_Quote_Column_List = ["symbol", "rank", "name", "price", "pct", "chg", "open", "high", "low", "volume", "amount", "market_cap", "circulating", "ts", "src", "updated_at"];
  const Pl_Daily_Column_List = ["symbol", "day"].concat(Pl_Quote_Column_List.filter((name) => name !== "updated_at"));
  const Pl_Quote_Row_Of = (quote = {}) => ({
    symbol: String(quote.symbol ?? "").toUpperCase(),
    rank: Number(quote.rank) || 0,
    name: String(quote.name ?? ""),
    price: Numeric_Or_Null(quote.price),
    pct: Numeric_Or_Null(quote.pct),
    chg: Numeric_Or_Null(quote.chg),
    open: Numeric_Or_Null(quote.open),
    high: Numeric_Or_Null(quote.high),
    low: Numeric_Or_Null(quote.low),
    volume: Numeric_Or_Null(quote.volume),
    amount: Numeric_Or_Null(quote.amount),
    market_cap: Numeric_Or_Null(quote.marketCap ?? quote.market_cap),
    circulating: Numeric_Or_Null(quote.circulating),
    ts: Number(quote.ts) || Date.now(),
    src: String(quote.src ?? ""),
    updated_at: Date.now()
  });
  const Pl_Quote_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_quote ORDER BY rank, symbol");
    return File_Tx(() => Object.values(state.file.plutus_quote).map((row) => ({ ...row })));
  };
  const Pl_Quote_Upsert = async (quoteList = []) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const rows = (Array.isArray(quoteList) ? quoteList : []).map(Pl_Quote_Row_Of).filter((row) => row.symbol);
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const columns = Pl_Quote_Column_List.join(",");
        const marks = Pl_Quote_Column_List.map(() => "?").join(",");
        const updates = Pl_Quote_Column_List.filter((key) => key !== "symbol").map((key) => key + "=excluded." + key).join(",");
        const statement = conn.prepare("INSERT INTO crypto.plutus_quote(" + columns + ") VALUES(" + marks + ") ON CONFLICT(symbol) DO UPDATE SET " + updates);
        for (const row of rows) statement.run(...Pl_Quote_Column_List.map((key) => row[key]));
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) state.file.plutus_quote[row.symbol] = { ...row };
      return true;
    });
  };
  const Pl_Quote_Daily_Upsert = async (quoteList = [], day = "") => {
    if (!Is_Domain_Writable("crypto")) return false;
    const dayText = String(day ?? "").slice(0, 10);
    if (!dayText) return false;
    const rows = (Array.isArray(quoteList) ? quoteList : []).map((quote) => ({ ...Pl_Quote_Row_Of(quote), day: dayText })).filter((row) => row.symbol);
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const columns = Pl_Daily_Column_List.join(",");
        const marks = Pl_Daily_Column_List.map(() => "?").join(",");
        const updates = Pl_Daily_Column_List.filter((key) => key !== "symbol" && key !== "day").map((key) => key + "=excluded." + key).join(",");
        const statement = conn.prepare("INSERT INTO crypto.plutus_quote_daily(" + columns + ") VALUES(" + marks + ") ON CONFLICT(symbol, day) DO UPDATE SET " + updates);
        for (const row of rows) statement.run(...Pl_Daily_Column_List.map((key) => row[key]));
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) state.file.plutus_quote_daily[row.symbol + "|" + dayText] = { ...row };
      return true;
    });
  };
  const Pl_Quote_Daily_List = async (day = "") => {
    if (state.backend === "degraded") return [];
    const dayText = String(day ?? "").slice(0, 10);
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_quote_daily WHERE day=? ORDER BY rank, symbol", [dayText]);
    return File_Tx(() => Object.values(state.file.plutus_quote_daily).filter((row) => row.day === dayText).map((row) => ({ ...row })));
  };
  const Pl_Asset_Replace = async (assetList = []) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const rows = (Array.isArray(assetList) ? assetList : [])
      .map((item) => ({
        symbol: String(item.symbol ?? "").toUpperCase(),
        id: String(item.id ?? ""),
        name: String(item.name ?? ""),
        rank: Number(item.rank) || 0,
        market_cap: Numeric_Or_Null(item.marketCap ?? item.market_cap),
        circulating: Numeric_Or_Null(item.circulating),
        ts: Number(item.ts) || Date.now()
      }))
      .filter((row) => row.symbol);
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM crypto.plutus_asset");
        const statement = conn.prepare("INSERT INTO crypto.plutus_asset(symbol,id,name,rank,market_cap,circulating,ts) VALUES(?,?,?,?,?,?,?) ON CONFLICT(symbol) DO UPDATE SET id=excluded.id,name=excluded.name,rank=excluded.rank,market_cap=excluded.market_cap,circulating=excluded.circulating,ts=excluded.ts");
        for (const row of rows) statement.run(row.symbol, row.id, row.name, row.rank, row.market_cap, row.circulating, row.ts);
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) state.file.plutus_asset[row.symbol] = { ...row };
      return true;
    });
  };
  const Pl_Asset_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_asset ORDER BY rank, symbol");
    return File_Tx(() => Object.values(state.file.plutus_asset).map((row) => ({ ...row })));
  };
  const Pl_Watch_List = async (uid = "") => {
    if (state.backend === "degraded") return [];
    const userKey = String(uid ?? "");
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_watch WHERE uid=? ORDER BY sort", [userKey]);
    return File_Tx(() => state.file.plutus_watch.filter((row) => row.uid === userKey).map((row) => ({ ...row })));
  };
  const Pl_Watch_Add = async (uid = "", rowList = []) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const userKey = String(uid ?? "");
    const rows = (Array.isArray(rowList) ? rowList : [])
      .map((row) => ({ uid: userKey, symbol: String(row.symbol ?? "").toUpperCase(), name: String(row.name ?? ""), sort: Number(row.sort) || 0, added_at: Number(row.added_at ?? row.addedAt) || Date.now() }))
      .filter((row) => row.symbol);
    if (!userKey || rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const statement = conn.prepare("INSERT INTO crypto.plutus_watch(uid,symbol,name,sort,added_at) VALUES(?,?,?,?,?) ON CONFLICT(uid,symbol) DO UPDATE SET name=excluded.name,sort=excluded.sort");
        for (const row of rows) statement.run(row.uid, row.symbol, row.name, row.sort, row.added_at);
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) {
        const index = state.file.plutus_watch.findIndex((item) => item.uid === row.uid && item.symbol === row.symbol);
        if (index >= 0) state.file.plutus_watch[index] = { ...state.file.plutus_watch[index], ...row };
        else state.file.plutus_watch.push(row);
      }
      return true;
    });
  };
  const Pl_Watch_Remove = async (uid = "", symbolList = null) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const userKey = String(uid ?? "");
    const removeAll = symbolList === null || symbolList === undefined || symbolList.length === 0;
    const keys = removeAll ? [] : symbolList.map((item) => String(item ?? "").toUpperCase()).filter(Boolean);
    if (state.backend === "sql") {
      await Tx((conn) => {
        if (removeAll) {
          Sql_Run(conn, "DELETE FROM crypto.plutus_watch WHERE uid=?", [userKey]);
          return;
        }
        for (const symbol of keys) Sql_Run(conn, "DELETE FROM crypto.plutus_watch WHERE uid=? AND symbol=?", [userKey, symbol]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.plutus_watch = state.file.plutus_watch.filter((row) => {
        if (row.uid !== userKey) return true;
        if (removeAll) return false;
        return !keys.includes(row.symbol);
      });
      return true;
    });
  };
  const Pl_Watch_Count = async (uid = "") => {
    if (state.backend === "degraded") return 0;
    const userKey = String(uid ?? "");
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT COUNT(*) AS total FROM crypto.plutus_watch WHERE uid=?", [userKey]);
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.plutus_watch.filter((row) => row.uid === userKey).length);
  };
  const Pl_Watch_Has = async (uid = "", symbol = "") => {
    if (state.backend === "degraded") return false;
    const userKey = String(uid ?? "");
    const key = String(symbol ?? "").toUpperCase();
    if (state.backend === "sql") return Boolean(Sql_Get(state.db, "SELECT 1 FROM crypto.plutus_watch WHERE uid=? AND symbol=?", [userKey, key]));
    return File_Tx(() => state.file.plutus_watch.some((row) => row.uid === userKey && row.symbol === key));
  };
  const Pl_Push_Sub_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_push_sub ORDER BY created_at");
    return File_Tx(() => state.file.plutus_push_sub.map((row) => ({ ...row })));
  };
  const Pl_Push_Sub_Add = async (sub = {}) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const row = {
      push_key: String(sub.push_key ?? sub.pushKey ?? ""),
      target: String(sub.target ?? ""),
      owner_uid: String(sub.owner_uid ?? sub.ownerUid ?? ""),
      fail_count: Number(sub.fail_count) || 0,
      enabled: sub.enabled === 0 || sub.enabled === "0" ? 0 : 1,
      created_at: Number(sub.created_at) || Date.now()
    };
    if (!row.push_key || !row.target) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const columns = ["push_key", "target", "owner_uid", "fail_count", "enabled", "created_at"];
        Sql_Run(conn, "INSERT INTO crypto.plutus_push_sub(" + columns.join(",") + ") VALUES(?,?,?,?,?,?) ON CONFLICT(push_key) DO UPDATE SET target=excluded.target,owner_uid=excluded.owner_uid,enabled=excluded.enabled", [row.push_key, row.target, row.owner_uid, row.fail_count, row.enabled, row.created_at]);
      });
      return true;
    }
    return File_Tx(() => {
      const index = state.file.plutus_push_sub.findIndex((item) => item.push_key === row.push_key);
      if (index >= 0) state.file.plutus_push_sub[index] = { ...state.file.plutus_push_sub[index], ...row };
      else state.file.plutus_push_sub.push(row);
      return true;
    });
  };
  const Pl_Push_Sub_Remove = async (pushKey = "") => {
    if (!Is_Domain_Writable("crypto")) return false;
    const key = String(pushKey ?? "");
    if (!key) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM crypto.plutus_push_sub WHERE push_key=?", [key]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.plutus_push_sub = state.file.plutus_push_sub.filter((item) => item.push_key !== key);
      return true;
    });
  };
  const Pl_Push_Sub_Bump = async (pushKey = "") => {
    if (!Is_Domain_Writable("crypto")) return false;
    const key = String(pushKey ?? "");
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "UPDATE crypto.plutus_push_sub SET fail_count=fail_count+1 WHERE push_key=?", [key]);
      });
      return true;
    }
    return File_Tx(() => {
      const row = state.file.plutus_push_sub.find((item) => item.push_key === key);
      if (row) row.fail_count = (Number(row.fail_count) || 0) + 1;
      return true;
    });
  };
  const Pl_Push_Claim = async (target = "", slot = "", day = "") => {
    if (!Is_Domain_Writable("crypto")) return false;
    const t = String(target ?? "");
    const s = String(slot ?? "");
    const d = String(day ?? "").slice(0, 10);
    if (!t || !s || !d) return false;
    if (state.backend === "sql") {
      return Tx((conn) => {
        const result = Sql_Run(conn, "INSERT OR IGNORE INTO crypto.plutus_push_receipt(target,slot,day,ok,at) VALUES(?,?,?,0,?)", [t, s, d, Date.now()]);
        return Number(result.changes) > 0;
      });
    }
    return File_Tx(() => {
      const key = t + "|" + s + "|" + d;
      if (state.file.plutus_push_receipt[key]) return false;
      state.file.plutus_push_receipt[key] = { target: t, slot: s, day: d, ok: 0, at: Date.now() };
      return true;
    });
  };
  const Pl_Push_Release = async (target = "", slot = "", day = "") => {
    if (!Is_Domain_Writable("crypto")) return false;
    const t = String(target ?? "");
    const s = String(slot ?? "");
    const d = String(day ?? "").slice(0, 10);
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM crypto.plutus_push_receipt WHERE target=? AND slot=? AND day=? AND ok=0", [t, s, d]);
      });
      return true;
    }
    return File_Tx(() => {
      delete state.file.plutus_push_receipt[t + "|" + s + "|" + d];
      return true;
    });
  };
  const Pl_Push_Mark = async (target = "", slot = "", day = "", ok = 1) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const t = String(target ?? "");
    const s = String(slot ?? "");
    const d = String(day ?? "").slice(0, 10);
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO crypto.plutus_push_receipt(target,slot,day,ok,at) VALUES(?,?,?,?,?) ON CONFLICT(target,slot,day) DO UPDATE SET ok=excluded.ok,at=excluded.at", [t, s, d, ok ? 1 : 0, Date.now()]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.plutus_push_receipt[t + "|" + s + "|" + d] = { target: t, slot: s, day: d, ok: ok ? 1 : 0, at: Date.now() };
      return true;
    });
  };
  const Pl_Push_Pending = async (slot = "", day = "") => {
    if (state.backend === "degraded") return 0;
    const s = String(slot ?? "");
    const d = String(day ?? "").slice(0, 10);
    if (state.backend === "sql") {
      const row = Sql_Get(
        state.db,
        "SELECT COUNT(*) AS total FROM crypto.plutus_push_sub AS sub LEFT JOIN crypto.plutus_push_receipt AS rec ON rec.target=sub.target AND rec.slot=? AND rec.day=? AND rec.ok=1 WHERE sub.enabled=1 AND rec.target IS NULL",
        [s, d]
      );
      return Number(row?.total) || 0;
    }
    return File_Tx(() => state.file.plutus_push_sub.filter((row) => row.enabled === 1 && !state.file.plutus_push_receipt[row.target + "|" + s + "|" + d]?.ok).length);
  };
  const Pl_Push_State_Get = async (slot = "") => {
    if (state.backend === "degraded") return null;
    const s = String(slot ?? "");
    if (state.backend === "sql") return Sql_Get(state.db, "SELECT * FROM crypto.plutus_push_state WHERE slot=?", [s]) || null;
    return File_Tx(() => (state.file.plutus_push_state[s] ? { ...state.file.plutus_push_state[s] } : null));
  };
  const Pl_Push_State_Save = async (slot = "", row = {}) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const s = String(slot ?? "");
    if (!s) return false;
    const record = {
      slot: s,
      last_push: String(row.last_push ?? row.lastPush ?? ""),
      last_fail: String(row.last_fail ?? row.lastFail ?? ""),
      last_fail_at: Number(row.last_fail_at ?? row.lastFailAt) || 0
    };
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO crypto.plutus_push_state(slot,last_push,last_fail,last_fail_at) VALUES(?,?,?,?) ON CONFLICT(slot) DO UPDATE SET last_push=excluded.last_push,last_fail=excluded.last_fail,last_fail_at=excluded.last_fail_at", [record.slot, record.last_push, record.last_fail, record.last_fail_at]);
      });
      return true;
    }
    return File_Tx(() => {
      state.file.plutus_push_state[s] = record;
      return true;
    });
  };
  const Pl_Purge = async (options = {}) => {
    if (!Is_Domain_Writable("crypto")) return 0;
    const { dailyKeepDays = 60, receiptKeepDays = 30 } = options;
    const now = Date.now();
    const dayCutoff = new Date(now - Math.max(1, Number(dailyKeepDays) || 60) * 86400000).toISOString().slice(0, 10);
    const receiptCutoff = new Date(now - Math.max(1, Number(receiptKeepDays) || 30) * 86400000).toISOString().slice(0, 10);
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM crypto.plutus_quote_daily WHERE day < ?", [dayCutoff]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM crypto.plutus_push_receipt WHERE day < ?", [receiptCutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Tx(() => {
      let removed = 0;
      for (const [key, row] of Object.entries(state.file.plutus_quote_daily)) {
        if (String(row.day ?? "") < dayCutoff) {
          delete state.file.plutus_quote_daily[key];
          removed += 1;
        }
      }
      for (const [key, row] of Object.entries(state.file.plutus_push_receipt)) {
        if (String(row.day ?? "") < receiptCutoff) {
          delete state.file.plutus_push_receipt[key];
          removed += 1;
        }
      }
      return removed;
    });
  };

  const Mg_Usage_Column_List = ["day", "calls", "errors", "input_tokens", "output_tokens", "cache_read_tokens", "cache_write_tokens", "reasoning_tokens", "cost", "updated_at"];
  const Mg_Usage_Row_Of = (row = {}) => ({
    day: String(row.day ?? "").slice(0, 10),
    calls: Number(row.calls) || 0,
    errors: Number(row.errors) || 0,
    input_tokens: Number(row.input_tokens ?? row.input) || 0,
    output_tokens: Number(row.output_tokens ?? row.output) || 0,
    cache_read_tokens: Number(row.cache_read_tokens ?? row.cacheRead ?? row.cache_read) || 0,
    cache_write_tokens: Number(row.cache_write_tokens ?? row.cacheWrite ?? row.cache_write) || 0,
    reasoning_tokens: Number(row.reasoning_tokens ?? row.reasoning) || 0,
    cost: Number(row.cost) || 0,
    updated_at: Number(row.updated_at ?? row.updatedAt) || Date.now()
  });
  const Mg_Usage_Upsert = async (rowList = []) => {
    if (!Is_Domain_Writable("magpie")) return false;
    const rows = (Array.isArray(rowList) ? rowList : []).map(Mg_Usage_Row_Of).filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.day));
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const columns = Mg_Usage_Column_List.join(",");
        const marks = Mg_Usage_Column_List.map(() => "?").join(",");
        const updates = Mg_Usage_Column_List.filter((key) => key !== "day").map((key) => key + "=excluded." + key).join(",");
        const statement = conn.prepare("INSERT INTO magpie.mg_usage_daily(" + columns + ") VALUES(" + marks + ") ON CONFLICT(day) DO UPDATE SET " + updates);
        for (const row of rows) statement.run(...Mg_Usage_Column_List.map((key) => row[key]));
      });
      return true;
    }
    return File_Tx(() => {
      for (const row of rows) state.file.mg_usage_daily[row.day] = { ...row };
      return true;
    });
  };
  const Mg_Usage_Daily_List = async (fromDay = "", toDay = "") => {
    if (state.backend === "degraded") return [];
    const from = String(fromDay ?? "").slice(0, 10);
    const to = String(toDay ?? "").slice(0, 10);
    if (state.backend === "sql") {
      if (from && to) return Sql_All(state.db, "SELECT * FROM magpie.mg_usage_daily WHERE day>=? AND day<=? ORDER BY day", [from, to]);
      if (from) return Sql_All(state.db, "SELECT * FROM magpie.mg_usage_daily WHERE day>=? ORDER BY day", [from]);
      if (to) return Sql_All(state.db, "SELECT * FROM magpie.mg_usage_daily WHERE day<=? ORDER BY day", [to]);
      return Sql_All(state.db, "SELECT * FROM magpie.mg_usage_daily ORDER BY day");
    }
    return File_Tx(() =>
      Object.values(state.file.mg_usage_daily)
        .filter((row) => (!from || row.day >= from) && (!to || row.day <= to))
        .map((row) => ({ ...row }))
        .sort((a, b) => String(a.day).localeCompare(String(b.day)))
    );
  };
  const Mg_Model_Column_List = ["model_key", "provider", "model", "display_name", "calls", "input_tokens", "output_tokens", "cache_read_tokens", "reasoning_tokens", "cost", "updated_at"];
  const Mg_Model_Row_Of = (row = {}) => {
    const provider = String(row.provider ?? "").trim();
    const model = String(row.model ?? "").trim();
    const key = provider && model ? provider + "/" + model : provider || model;
    return {
      model_key: String(row.model_key ?? key).trim(),
      provider,
      model,
      display_name: String(row.display_name ?? row.displayName ?? "").trim(),
      calls: Number(row.calls) || 0,
      input_tokens: Number(row.input_tokens ?? row.input) || 0,
      output_tokens: Number(row.output_tokens ?? row.output) || 0,
      cache_read_tokens: Number(row.cache_read_tokens ?? row.cacheRead ?? row.cache_read) || 0,
      reasoning_tokens: Number(row.reasoning_tokens ?? row.reasoning) || 0,
      cost: Number(row.cost) || 0,
      updated_at: Number(row.updated_at ?? row.updatedAt) || Date.now()
    };
  };
  const Mg_Model_Replace = async (rowList = []) => {
    if (!Is_Domain_Writable("magpie")) return false;
    const rows = (Array.isArray(rowList) ? rowList : []).map(Mg_Model_Row_Of).filter((row) => row.model_key);
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM magpie.mg_model_stat");
        if (rows.length === 0) return;
        const columns = Mg_Model_Column_List.join(",");
        const marks = Mg_Model_Column_List.map(() => "?").join(",");
        const statement = conn.prepare("INSERT INTO magpie.mg_model_stat(" + columns + ") VALUES(" + marks + ")");
        for (const row of rows) statement.run(...Mg_Model_Column_List.map((key) => row[key]));
      });
      return true;
    }
    return File_Tx(() => {
      state.file.mg_model_stat = {};
      for (const row of rows) state.file.mg_model_stat[row.model_key] = { ...row };
      return true;
    });
  };
  const Mg_Model_Top = async (limit = 3) => {
    if (state.backend === "degraded") return [];
    const cap = Math.max(1, Math.min(50, Math.floor(Number(limit) || 3)));
    if (state.backend === "sql") {
      return Sql_All(state.db, "SELECT * FROM magpie.mg_model_stat WHERE display_name <> '' ORDER BY calls DESC, (input_tokens + output_tokens) DESC, model_key LIMIT ?", [cap]);
    }
    return File_Tx(() =>
      Object.values(state.file.mg_model_stat)
        .filter((row) => String(row.display_name ?? "").trim() !== "")
        .map((row) => ({ ...row }))
        .sort((a, b) => Number(b.calls) - Number(a.calls) || (Number(b.input_tokens) + Number(b.output_tokens)) - (Number(a.input_tokens) + Number(a.output_tokens)) || String(a.model_key).localeCompare(String(b.model_key)))
        .slice(0, cap)
    );
  };
  const Mg_Purge = async (options = {}) => {
    if (!Is_Domain_Writable("magpie")) return 0;
    const { dailyKeepDays = 60 } = options;
    const dayCutoff = new Date(Date.now() - Math.max(1, Number(dailyKeepDays) || 60) * 86400000).toISOString().slice(0, 10);
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM magpie.mg_usage_daily WHERE day < ?", [dayCutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Tx(() => {
      let removed = 0;
      for (const [key, row] of Object.entries(state.file.mg_usage_daily)) {
        if (String(row.day ?? "") < dayCutoff) {
          delete state.file.mg_usage_daily[key];
          removed += 1;
        }
      }
      return removed;
    });
  };

  const Mg_Gateway_Column_List = ["gateway_id", "scheme", "host", "port", "key_cipher", "key_mask", "source", "is_default", "pid", "version", "host_name", "started_at", "last_status", "last_checked_at", "created_at", "updated_at"];
  const Mg_Gateway_Row_Of = (row = {}) => ({
    gateway_id: String(row.gateway_id ?? row.gatewayId ?? "").trim(),
    scheme: String(row.scheme ?? "http").trim().toLowerCase() === "https" ? "https" : "http",
    host: String(row.host ?? "").trim(),
    port: Math.max(0, Math.min(65535, Math.floor(Number(row.port) || 0))),
    key_cipher: String(row.key_cipher ?? row.keyCipher ?? ""),
    key_mask: String(row.key_mask ?? row.keyMask ?? ""),
    source: ["manual", "windows_discovery", "legacy"].includes(String(row.source ?? "")) ? String(row.source) : "manual",
    is_default: row.is_default === 1 || row.is_default === true || row.is_default === "1" ? 1 : 0,
    pid: Number(row.pid) || 0,
    version: String(row.version ?? ""),
    host_name: String(row.host_name ?? row.hostName ?? ""),
    started_at: String(row.started_at ?? row.startedAt ?? ""),
    last_status: String(row.last_status ?? row.lastStatus ?? ""),
    last_checked_at: Number(row.last_checked_at ?? row.lastCheckedAt) || 0,
    created_at: Number(row.created_at ?? row.createdAt) || Date.now(),
    updated_at: Number(row.updated_at ?? row.updatedAt) || Date.now()
  });
  const Mg_Gateway_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return Sql_All(state.db, "SELECT * FROM magpie.mg_gateway ORDER BY is_default DESC, updated_at DESC, gateway_id");
    }
    return File_Tx(() =>
      Object.values(state.file.mg_gateway || {})
        .map((row) => ({ ...row }))
        .sort((a, b) => (Number(b.is_default) || 0) - (Number(a.is_default) || 0) || (Number(b.updated_at) || 0) - (Number(a.updated_at) || 0) || String(a.gateway_id).localeCompare(String(b.gateway_id)))
    );
  };
  const Mg_Gateway_Get = async (gatewayId = "") => {
    const key = String(gatewayId ?? "").trim();
    if (!key || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM magpie.mg_gateway WHERE gateway_id=?", [key]);
      return row ? { ...row } : null;
    }
    return File_Tx(() => (state.file.mg_gateway?.[key] ? { ...state.file.mg_gateway[key] } : null));
  };
  const Mg_Gateway_Save = async (row = {}) => {
    if (!Is_Domain_Writable("magpie")) return false;
    const gatewayId = String(row.gateway_id ?? row.gatewayId ?? "").trim();
    if (!gatewayId) return false;
    const existing = await Mg_Gateway_Get(gatewayId);
    const hasKeyCipher = Object.prototype.hasOwnProperty.call(row, "key_cipher") || Object.prototype.hasOwnProperty.call(row, "keyCipher");
    const hasKeyMask = Object.prototype.hasOwnProperty.call(row, "key_mask") || Object.prototype.hasOwnProperty.call(row, "keyMask");
    const record = Mg_Gateway_Row_Of({
      ...existing,
      ...row,
      gateway_id: gatewayId,
      key_cipher: hasKeyCipher ? row.key_cipher ?? row.keyCipher ?? "" : existing?.key_cipher ?? "",
      key_mask: hasKeyMask ? row.key_mask ?? row.keyMask ?? "" : existing?.key_mask ?? "",
      is_default: existing ? existing.is_default : 0,
      created_at: existing?.created_at || row.created_at || row.createdAt || Date.now(),
      updated_at: Date.now()
    });
    if (state.backend === "sql") {
      await Tx((conn) => {
        const columns = Mg_Gateway_Column_List.join(",");
        const marks = Mg_Gateway_Column_List.map(() => "?").join(",");
        const updates = Mg_Gateway_Column_List.filter((key) => key !== "gateway_id").map((key) => key + "=excluded." + key).join(",");
        Sql_Run(conn, "INSERT INTO magpie.mg_gateway(" + columns + ") VALUES(" + marks + ") ON CONFLICT(gateway_id) DO UPDATE SET " + updates, Mg_Gateway_Column_List.map((key) => record[key]));
      });
      return true;
    }
    return File_Tx(() => {
      if (!state.file.mg_gateway || typeof state.file.mg_gateway !== "object") state.file.mg_gateway = {};
      state.file.mg_gateway[gatewayId] = record;
      return true;
    });
  };
  const Mg_Gateway_Set_Default = async (gatewayId = "") => {
    const key = String(gatewayId ?? "").trim();
    if (!key || !Is_Domain_Writable("magpie")) return false;
    const now = Date.now();
    if (state.backend === "sql") {
      let changed = false;
      await Tx((conn) => {
        const target = Sql_Get(conn, "SELECT gateway_id FROM magpie.mg_gateway WHERE gateway_id=?", [key]);
        if (!target) return;
        Sql_Run(conn, "UPDATE magpie.mg_gateway SET is_default=0, updated_at=? WHERE is_default=1", [now]);
        const result = Sql_Run(conn, "UPDATE magpie.mg_gateway SET is_default=1, updated_at=? WHERE gateway_id=?", [now, key]);
        changed = Number(result.changes) > 0;
      });
      return changed;
    }
    return File_Tx(() => {
      const rows = state.file.mg_gateway || {};
      const target = rows[key];
      if (!target) return false;
      for (const item of Object.values(rows)) {
        if (item) {
          item.is_default = 0;
          item.updated_at = now;
        }
      }
      target.is_default = 1;
      target.updated_at = now;
      return true;
    });
  };
  const Mg_Gateway_Set_Key = async (gatewayId = "", keyCipher = "", keyMask = "") => {
    const key = String(gatewayId ?? "").trim();
    if (!key || !Is_Domain_Writable("magpie")) return false;
    const cipher = String(keyCipher ?? "");
    const mask = String(keyMask ?? "");
    const now = Date.now();
    if (state.backend === "sql") {
      let changed = false;
      await Tx((conn) => {
        const result = Sql_Run(conn, "UPDATE magpie.mg_gateway SET key_cipher=?, key_mask=?, updated_at=? WHERE gateway_id=?", [cipher, mask, now, key]);
        changed = Number(result.changes) > 0;
      });
      return changed;
    }
    return File_Tx(() => {
      const target = state.file.mg_gateway?.[key];
      if (!target) return false;
      target.key_cipher = cipher;
      target.key_mask = mask;
      target.updated_at = now;
      return true;
    });
  };
  const Mg_Gateway_Update_Status = async (gatewayId = "", patch = {}) => {
    const key = String(gatewayId ?? "").trim();
    if (!key || !Is_Domain_Writable("magpie")) return false;
    const existing = await Mg_Gateway_Get(key);
    if (!existing) return false;
    const record = {
      ...existing,
      ...patch,
      gateway_id: key,
      updated_at: Date.now()
    };
    if (state.backend === "sql") {
      const fields = ["last_status", "last_checked_at", "version", "pid", "host_name", "started_at"];
      const values = fields.map((field) => record[field] ?? existing[field] ?? "");
      const sets = fields.map((field) => field + "=?").join(",");
      await Tx((conn) => {
        Sql_Run(conn, "UPDATE magpie.mg_gateway SET " + sets + ", updated_at=? WHERE gateway_id=?", [...values, record.updated_at, key]);
      });
      return true;
    }
    return File_Tx(() => {
      if (!state.file.mg_gateway?.[key]) return false;
      state.file.mg_gateway[key] = record;
      return true;
    });
  };

  const Ag_Day_Of = (ms = Date.now()) => {
    const date = new Date(Number(ms) || Date.now());
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  const Ag_Stats_Record = async (entry = {}) => {
    if (!Is_Domain_Writable("argus")) return false;
    const at = Number(entry.at) || Date.now();
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(entry.day || "")) ? String(entry.day) : Ag_Day_Of(at);
    const solved = entry.solved ? 1 : 0;
    const failed = entry.failed ? 1 : 0;
    const ms = Math.max(0, Number(entry.ms) || 0);
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO argus.ag_daily(day,total,solved,failed,ms_sum,ms_count,updated_at) VALUES(?,1,?,?,?,1,?) ON CONFLICT(day) DO UPDATE SET total=ag_daily.total+1,solved=ag_daily.solved+excluded.solved,failed=ag_daily.failed+excluded.failed,ms_sum=ag_daily.ms_sum+excluded.ms_sum,ms_count=ag_daily.ms_count+1,updated_at=excluded.updated_at", [day, solved, failed, ms, at]);
        Sql_Run(conn, "INSERT INTO argus.ag_total(id,total,solved,failed,ms_sum,ms_count,updated_at) VALUES(1,1,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET total=ag_total.total+1,solved=ag_total.solved+excluded.solved,failed=ag_total.failed+excluded.failed,ms_sum=ag_total.ms_sum+excluded.ms_sum,ms_count=ag_total.ms_count+1,updated_at=excluded.updated_at", [solved, failed, ms, at]);
      });
      return true;
    }
    return File_Tx(() => {
      const daily = state.file.ag_daily || (state.file.ag_daily = {});
      const totals = state.file.ag_total || (state.file.ag_total = {});
      const row = daily[day] || { day, total: 0, solved: 0, failed: 0, ms_sum: 0, ms_count: 0, updated_at: 0 };
      row.total += 1;
      row.solved += solved;
      row.failed += failed;
      row.ms_sum += ms;
      row.ms_count += 1;
      row.updated_at = at;
      daily[day] = row;
      const total = totals["1"] || { id: 1, total: 0, solved: 0, failed: 0, ms_sum: 0, ms_count: 0, updated_at: 0 };
      total.total += 1;
      total.solved += solved;
      total.failed += failed;
      total.ms_sum += ms;
      total.ms_count += 1;
      total.updated_at = at;
      totals["1"] = total;
      return true;
    });
  };
  const Ag_Stats_View = async (options = {}) => {
    if (state.backend === "degraded") return null;
    const from = String(options.fromDay || "").slice(0, 10);
    const to = String(options.toDay || "").slice(0, 10);
    const shape = (totalRow, dailyRows) => ({
      total: Number(totalRow.total) || 0,
      solved: Number(totalRow.solved) || 0,
      failed: Number(totalRow.failed) || 0,
      ms_sum: Number(totalRow.ms_sum ?? totalRow.msSum) || 0,
      ms_count: Number(totalRow.ms_count ?? totalRow.msCount) || 0,
      daily: (Array.isArray(dailyRows) ? dailyRows : []).map((row) => ({
        day: String(row.day || ""),
        total: Number(row.total) || 0,
        solved: Number(row.solved) || 0,
        failed: Number(row.failed) || 0,
        ms_sum: Number(row.ms_sum ?? row.msSum) || 0,
        ms_count: Number(row.ms_count ?? row.msCount) || 0
      }))
    });
    if (state.backend === "sql") {
      const totalRow = Sql_All(state.db, "SELECT * FROM argus.ag_total WHERE id=1", [])[0] || {};
      let rows = [];
      if (from && to) rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily WHERE day>=? AND day<=? ORDER BY day", [from, to]);
      else if (from) rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily WHERE day>=? ORDER BY day", [from]);
      else if (to) rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily WHERE day<=? ORDER BY day", [to]);
      else rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily ORDER BY day", []);
      return shape(totalRow, rows);
    }
    return File_Tx(() => {
      const totalRow = (state.file.ag_total || {})["1"] || {};
      const rows = Object.values(state.file.ag_daily || {})
        .filter((row) => (!from || row.day >= from) && (!to || row.day <= to))
        .sort((a, b) => String(a.day).localeCompare(String(b.day)));
      return shape(totalRow, rows);
    });
  };
  const Ag_Purge = async (options = {}) => {
    if (!Is_Domain_Writable("argus")) return 0;
    const keepDays = Math.max(1, Number(options.dailyKeepDays) || 60);
    const cutoff = Ag_Day_Of(Date.now() - keepDays * 86400000);
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM argus.ag_daily WHERE day < ?", [cutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Tx(() => {
      const daily = state.file.ag_daily || (state.file.ag_daily = {});
      let removed = 0;
      for (const [day, row] of Object.entries(daily)) {
        if (String(row?.day || day) < cutoff) {
          delete daily[day];
          removed += 1;
        }
      }
      return removed;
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
    Pl_Quote_List,
    Pl_Quote_Upsert,
    Pl_Quote_Daily_Upsert,
    Pl_Quote_Daily_List,
    Pl_Asset_Replace,
    Pl_Asset_List,
    Pl_Watch_List,
    Pl_Watch_Add,
    Pl_Watch_Remove,
    Pl_Watch_Count,
    Pl_Watch_Has,
    Pl_Push_Sub_List,
    Pl_Push_Sub_Add,
    Pl_Push_Sub_Remove,
    Pl_Push_Sub_Bump,
    Pl_Push_Claim,
    Pl_Push_Release,
    Pl_Push_Mark,
    Pl_Push_Pending,
    Pl_Push_State_Get,
    Pl_Push_State_Save,
    Pl_Purge,
    FD_Quote_Get,
    FD_Quote_Upsert,
    FD_Nav_Get,
    FD_Nav_Save,
    FD_Profile_Get,
    FD_Profile_Save,
    FD_Disclosure_Get,
    FD_Disclosure_Save,
    FD_Watch_List,
    FD_Watch_Add,
    FD_Watch_Remove,
    FD_Watch_Count,
    FD_Push_Sub_List,
    FD_Push_Sub_Add,
    FD_Push_Sub_Remove,
    FD_Push_Sub_Bump,
    FD_Push_Claim,
    FD_Push_Release,
    FD_Push_Mark,
    FD_Push_State_Get,
    FD_Push_State_Save,
    FD_Source_List,
    FD_Source_Save,
    FD_Audit_Append,
    FD_Audit_List,
    FD_Calendar_Get,
    FD_Calendar_Save,
    FD_Prune,
    Mg_Usage_Upsert,
    Mg_Usage_Daily_List,
    Mg_Model_Replace,
    Mg_Model_Top,
    Mg_Gateway_List,
    Mg_Gateway_Get,
    Mg_Gateway_Save,
    Mg_Gateway_Set_Default,
    Mg_Gateway_Set_Key,
    Mg_Gateway_Update_Status,
    Mg_Purge,
    Ag_Stats_Record,
    Ag_Stats_View,
    Ag_Purge,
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
