export const Schema_List = [
  "gitnotice",
  "stock",
  "cerberus",
  "weather",
  "filter",
  "crypto",
  "magpie",
  "guard",
  "fund",
  "argus",
  "aphrodite",
  "notice"
];

export const Meta_Table = {
  main: "core_meta",
  gitnotice: "gn_meta",
  stock: "tyche_meta",
  cerberus: "cb_meta",
  weather: "auster_meta",
  filter: "fl_meta",
  crypto: "plutus_meta",
  magpie: "mg_meta",
  guard: "gd_meta",
  fund: "kairos_meta",
  argus: "ag_meta",
  aphrodite: "ap_meta",
  notice: "nt_meta"
};

export const Version_Target = {
  main: 2,
  gitnotice: 1,
  stock: 4,
  cerberus: 1,
  weather: 3,
  filter: 1,
  crypto: 5,
  magpie: 2,
  guard: 1,
  fund: 6,
  argus: 3,
  aphrodite: 1,
  notice: 1
};

export const AU_Cache_Target_Map = {
  geo: { table: "auster_geo_cache", columns: ["cache_key", "payload", "fetched_at", "expires_at"] },
  weather: { table: "auster_weather_cache", columns: ["cache_key", "payload", "source", "source_kind", "observed_at", "fetched_at", "expires_at"] }
};

export const AU_Cache_Target = (cacheKey) => (String(cacheKey).startsWith("auster:geo:") ? AU_Cache_Target_Map.geo : AU_Cache_Target_Map.weather);

export const Legacy_File_List = [{ domain: "gitnotice", file: "CowCoo-GitNotice.db" }];

export const Receipt_TTL_Default_Ms = 30 * 24 * 60 * 60 * 1000;

export const DDL_List = {
  main: {
    1: [],
    2: [
      "CREATE TABLE IF NOT EXISTS main.core_kv(kv_key TEXT PRIMARY KEY,value_text TEXT NOT NULL DEFAULT '',expires_at INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS main.core_kv_expires ON core_kv(expires_at)"
    ]
  },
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
    ],
    4: [
      "CREATE TABLE IF NOT EXISTS stock.tyche_instrument(market TEXT NOT NULL,code TEXT NOT NULL,exch TEXT,name TEXT,name_en TEXT,currency TEXT,sector TEXT,industry TEXT,lot INTEGER,listed_at TEXT,status TEXT,PRIMARY KEY(market, code))",
      "CREATE TABLE IF NOT EXISTS stock.tyche_sector(market TEXT NOT NULL,name TEXT NOT NULL,order_no INTEGER,color TEXT,PRIMARY KEY(market, name))",
      "CREATE TABLE IF NOT EXISTS stock.tyche_quote_daily(market TEXT NOT NULL,code TEXT NOT NULL,trading_date TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',price REAL,prev_close REAL,open REAL,high REAL,low REAL,chg REAL,pct REAL,volume REAL,amount REAL,turnover REAL,pe REAL,pb REAL,float_cap REAL,total_cap REAL,ts INTEGER,src TEXT,session_date TEXT,PRIMARY KEY(market, code, trading_date))",
      "CREATE INDEX IF NOT EXISTS stock.tyche_quote_daily_market_date ON tyche_quote_daily(market, trading_date)",
      "CREATE INDEX IF NOT EXISTS stock.tyche_quote_daily_date ON tyche_quote_daily(trading_date)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_calendar(market TEXT NOT NULL,trading_date TEXT NOT NULL,is_open INTEGER,session_open TEXT,session_close TEXT,PRIMARY KEY(market, trading_date))",
      "CREATE INDEX IF NOT EXISTS stock.tyche_calendar_date ON tyche_calendar(trading_date)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_kline(market TEXT NOT NULL,code TEXT NOT NULL,scale INTEGER NOT NULL,day TEXT NOT NULL,open REAL,high REAL,low REAL,close REAL,volume REAL,fetched_at INTEGER NOT NULL,PRIMARY KEY(market, code, scale, day))",
      "CREATE INDEX IF NOT EXISTS stock.tyche_kline_day ON tyche_kline(day)",
      "CREATE TABLE IF NOT EXISTS stock.tyche_cache_meta(key TEXT PRIMARY KEY,value TEXT)",
      "INSERT OR IGNORE INTO stock.tyche_cache_meta(key,value) VALUES('schema_version','4')",
      "INSERT OR IGNORE INTO stock.tyche_cache_meta(key,value) VALUES('last_build','0')"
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
    ],
    3: [
      "DROP TABLE IF EXISTS weather.auster_cache_claim"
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
      "CREATE TABLE IF NOT EXISTS crypto.plutus_push_sub(push_key TEXT PRIMARY KEY,target TEXT NOT NULL,owner_uid TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_push_receipt(target TEXT NOT NULL,slot TEXT NOT NULL,day TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(target, slot, day))",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_push_state(slot TEXT PRIMARY KEY,last_push TEXT NOT NULL DEFAULT '',last_fail TEXT NOT NULL DEFAULT '',last_fail_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS crypto.plutus_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ],
    2: [
      "DROP TABLE IF EXISTS crypto.plutus_quote",
      "DROP TABLE IF EXISTS crypto.plutus_asset"
    ],
    3: [
      "DROP TABLE IF EXISTS crypto.plutus_watch"
    ],
    4: [
      "CREATE TABLE IF NOT EXISTS crypto.plutus_fx_rate(base TEXT NOT NULL,quote TEXT NOT NULL,rate REAL NOT NULL,source TEXT NOT NULL,fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(base, quote, source))",
      "CREATE INDEX IF NOT EXISTS crypto.plutus_fx_rate_expires ON plutus_fx_rate(expires_at)"
    ],
    5: [
      "CREATE TABLE IF NOT EXISTS crypto.plutus_kline(symbol TEXT NOT NULL,bucket_ts INTEGER NOT NULL,close REAL NOT NULL,src TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(symbol, bucket_ts))",
      "CREATE INDEX IF NOT EXISTS crypto.plutus_kline_ts ON plutus_kline(bucket_ts)",
      "CREATE INDEX IF NOT EXISTS crypto.plutus_kline_fetched ON plutus_kline(fetched_at)",
      "ALTER TABLE crypto.plutus_fx_rate ADD COLUMN caliber TEXT NOT NULL DEFAULT ''",
      "CREATE INDEX IF NOT EXISTS crypto.plutus_fx_rate_caliber ON plutus_fx_rate(base, quote, caliber, expires_at)",
      "UPDATE crypto.plutus_fx_rate SET caliber='market' WHERE caliber='' AND source IN ('erapi','currencyapi')",
      "UPDATE crypto.plutus_fx_rate SET caliber='reference' WHERE caliber='' AND source='frankfurter'",
      "UPDATE crypto.plutus_fx_rate SET caliber='central_parity' WHERE caliber='' AND source='chinamoney'"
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
    ],
    2: [
      "CREATE TABLE IF NOT EXISTS argus.ag_breakdown(day TEXT NOT NULL,provider TEXT NOT NULL,reason TEXT NOT NULL,total INTEGER NOT NULL DEFAULT 0,solved INTEGER NOT NULL DEFAULT 0,failed INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day, provider, reason))",
      "CREATE INDEX IF NOT EXISTS argus.ag_breakdown_day ON ag_breakdown(day)"
    ],
    3: [
      "CREATE TABLE IF NOT EXISTS argus.ag_type(day TEXT NOT NULL,ctype TEXT NOT NULL,total INTEGER NOT NULL DEFAULT 0,solved INTEGER NOT NULL DEFAULT 0,failed INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day, ctype))",
      "CREATE INDEX IF NOT EXISTS argus.ag_type_day ON ag_type(day)"
    ]
  },
  aphrodite: {
    1: [
      "CREATE TABLE IF NOT EXISTS aphrodite.ap_recent_pick(article_id TEXT PRIMARY KEY,title TEXT NOT NULL DEFAULT '',picked_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS aphrodite.ap_recent_pick_picked ON ap_recent_pick(picked_at)",
      "CREATE TABLE IF NOT EXISTS aphrodite.ap_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  },
  guard: {
    1: [
      "CREATE TABLE IF NOT EXISTS guard.gd_scope(scope_key TEXT PRIMARY KEY,block_enabled INTEGER,warn_enabled INTEGER,recall_enabled INTEGER,updated_at INTEGER NOT NULL DEFAULT 0,updated_by TEXT NOT NULL DEFAULT '')",
      "CREATE TABLE IF NOT EXISTS guard.gd_word(scope_key TEXT NOT NULL,word_key TEXT NOT NULL,word_seal TEXT NOT NULL,category TEXT NOT NULL DEFAULT 'custom',created_at INTEGER NOT NULL DEFAULT 0,created_by TEXT NOT NULL DEFAULT '',PRIMARY KEY(scope_key, word_key))",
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
      "CREATE TABLE IF NOT EXISTS fund.kairos_watch(uid TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',sort INTEGER NOT NULL DEFAULT 0,added_at INTEGER NOT NULL DEFAULT 0,group_name TEXT NOT NULL DEFAULT '',note TEXT NOT NULL DEFAULT '',PRIMARY KEY(uid, code))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_watch_uid_sort ON kairos_watch(uid, sort)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_sub(push_key TEXT PRIMARY KEY,kind TEXT NOT NULL DEFAULT 'nav',target TEXT NOT NULL,owner_uid TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_push_sub_target ON kairos_push_sub(target)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_receipt(target TEXT NOT NULL,slot TEXT NOT NULL,day TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(target, slot, day))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_push_receipt_at ON kairos_push_receipt(at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_state(slot TEXT PRIMARY KEY,last_push TEXT NOT NULL DEFAULT '',last_fail TEXT NOT NULL DEFAULT '',last_fail_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_source_health(source_id TEXT NOT NULL,capability TEXT NOT NULL,state TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,last_ok_at INTEGER NOT NULL DEFAULT 0,last_fail_at INTEGER NOT NULL DEFAULT 0,next_retry_at INTEGER NOT NULL DEFAULT 0,last_error TEXT NOT NULL DEFAULT '',latency_ms INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(source_id, capability))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER NOT NULL,actor_uid TEXT NOT NULL DEFAULT '',group_id TEXT NOT NULL DEFAULT '',role TEXT NOT NULL DEFAULT '',action TEXT NOT NULL DEFAULT '',target TEXT NOT NULL DEFAULT '',result TEXT NOT NULL DEFAULT '',detail TEXT NOT NULL DEFAULT '')",
      "CREATE INDEX IF NOT EXISTS fund.kairos_audit_at ON kairos_audit(at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ],
    2: [
      "DROP TABLE IF EXISTS fund.kairos_quote",
      "DROP TABLE IF EXISTS fund.kairos_nav",
      "DROP TABLE IF EXISTS fund.kairos_profile",
      "DROP TABLE IF EXISTS fund.kairos_disclosure",
      "DROP TABLE IF EXISTS fund.kairos_watch",
      "DROP TABLE IF EXISTS fund.kairos_push_sub",
      "DROP TABLE IF EXISTS fund.kairos_push_receipt",
      "DROP TABLE IF EXISTS fund.kairos_push_state",
      "DROP TABLE IF EXISTS fund.kairos_source_health",
      "DROP TABLE IF EXISTS fund.kairos_audit",
      "DROP TABLE IF EXISTS fund.kairos_meta",
      "CREATE TABLE IF NOT EXISTS fund.kairos_quote(code TEXT PRIMARY KEY,name TEXT NOT NULL DEFAULT '',nav REAL,acc_nav REAL,nav_date TEXT NOT NULL DEFAULT '',daily_pct REAL,estimate_nav REAL,estimate_pct REAL,estimate_at TEXT NOT NULL DEFAULT '',estimate_state TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,last_access_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_quote_expires ON kairos_quote(expires_at)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_quote_nav_date ON kairos_quote(nav_date)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_quote_access ON kairos_quote(last_access_at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_nav(code TEXT PRIMARY KEY,payload TEXT NOT NULL DEFAULT '{}',from_date TEXT NOT NULL DEFAULT '',to_date TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,last_access_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_nav_fetched ON kairos_nav(fetched_at)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_nav_access ON kairos_nav(last_access_at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_profile(code TEXT PRIMARY KEY,payload TEXT NOT NULL DEFAULT '{}',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,manager_name TEXT NOT NULL DEFAULT '',manager_avatar_url TEXT NOT NULL DEFAULT '')",
      "CREATE INDEX IF NOT EXISTS fund.kairos_profile_expires ON kairos_profile(expires_at)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_profile_manager ON kairos_profile(manager_name)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_disclosure(code TEXT NOT NULL,kind TEXT NOT NULL,report_date TEXT NOT NULL DEFAULT '',payload TEXT NOT NULL DEFAULT '{}',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(code, kind, report_date))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_disclosure_expires ON kairos_disclosure(expires_at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_watch(uid TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',sort INTEGER NOT NULL DEFAULT 0,added_at INTEGER NOT NULL DEFAULT 0,group_name TEXT NOT NULL DEFAULT '',note TEXT NOT NULL DEFAULT '',PRIMARY KEY(uid, code))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_watch_uid_sort ON kairos_watch(uid, sort)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_sub(push_key TEXT PRIMARY KEY,kind TEXT NOT NULL DEFAULT 'nav',target TEXT NOT NULL,owner_uid TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_push_sub_target ON kairos_push_sub(target)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_receipt(target TEXT NOT NULL,slot TEXT NOT NULL,day TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(target, slot, day))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_push_receipt_at ON kairos_push_receipt(at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_push_state(slot TEXT PRIMARY KEY,last_push TEXT NOT NULL DEFAULT '',last_fail TEXT NOT NULL DEFAULT '',last_fail_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_source_health(source_id TEXT NOT NULL,capability TEXT NOT NULL,state TEXT NOT NULL DEFAULT '',fail_count INTEGER NOT NULL DEFAULT 0,last_ok_at INTEGER NOT NULL DEFAULT 0,last_fail_at INTEGER NOT NULL DEFAULT 0,next_retry_at INTEGER NOT NULL DEFAULT 0,last_error TEXT NOT NULL DEFAULT '',latency_ms INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(source_id, capability))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER NOT NULL,actor_uid TEXT NOT NULL DEFAULT '',group_id TEXT NOT NULL DEFAULT '',role TEXT NOT NULL DEFAULT '',action TEXT NOT NULL DEFAULT '',target TEXT NOT NULL DEFAULT '',result TEXT NOT NULL DEFAULT '',detail TEXT NOT NULL DEFAULT '')",
      "CREATE INDEX IF NOT EXISTS fund.kairos_audit_at ON kairos_audit(at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ],
    3: [
      "DROP TABLE IF EXISTS fund.kairos_quote",
      "DROP TABLE IF EXISTS fund.kairos_nav",
      "DROP TABLE IF EXISTS fund.kairos_profile",
      "DROP TABLE IF EXISTS fund.kairos_disclosure",
      "DROP TABLE IF EXISTS fund.kairos_manager",
      "DROP TABLE IF EXISTS fund.kairos_manager_profit",
      "DROP TABLE IF EXISTS fund.kairos_performance",
      "DROP TABLE IF EXISTS fund.kairos_performance_item",
      "DROP TABLE IF EXISTS fund.kairos_allocation",
      "DROP TABLE IF EXISTS fund.kairos_scale_trend",
      "DROP TABLE IF EXISTS fund.kairos_rank",
      "DROP TABLE IF EXISTS fund.kairos_disclosure_state",
      "DROP TABLE IF EXISTS fund.kairos_holding",
      "DROP TABLE IF EXISTS fund.kairos_scale",
      "DROP TABLE IF EXISTS fund.kairos_holder",
      "CREATE TABLE IF NOT EXISTS fund.kairos_nav(code TEXT NOT NULL,nav_date TEXT NOT NULL,nav REAL NOT NULL,acc_nav REAL,daily_pct REAL,source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(code, nav_date))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_nav_date ON kairos_nav(nav_date)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_profile(code TEXT PRIMARY KEY,name TEXT NOT NULL DEFAULT '',type TEXT NOT NULL DEFAULT '',company TEXT NOT NULL DEFAULT '',manager_name TEXT NOT NULL DEFAULT '',source_rate TEXT NOT NULL DEFAULT '',rate TEXT NOT NULL DEFAULT '',return_1m TEXT NOT NULL DEFAULT '',return_3m TEXT NOT NULL DEFAULT '',return_6m TEXT NOT NULL DEFAULT '',return_1y TEXT NOT NULL DEFAULT '',shares_position REAL,source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_profile_expires ON kairos_profile(expires_at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_manager(code TEXT NOT NULL,ord INTEGER NOT NULL,name TEXT NOT NULL DEFAULT '',avatar_url TEXT NOT NULL DEFAULT '',star INTEGER NOT NULL DEFAULT 0,work_time TEXT NOT NULL DEFAULT '',fund_size TEXT NOT NULL DEFAULT '',PRIMARY KEY(code, ord))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_manager_profit(code TEXT NOT NULL,manager_ord INTEGER NOT NULL,ord INTEGER NOT NULL,name TEXT NOT NULL DEFAULT '',value REAL,PRIMARY KEY(code, manager_ord, ord))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_performance(code TEXT PRIMARY KEY,avr REAL)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_performance_item(code TEXT NOT NULL,ord INTEGER NOT NULL,label TEXT NOT NULL DEFAULT '',value REAL,PRIMARY KEY(code, ord))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_allocation(code TEXT PRIMARY KEY,stock_pct REAL,bond_pct REAL,cash_pct REAL,net_asset REAL)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_scale_trend(code TEXT NOT NULL,ord INTEGER NOT NULL,label TEXT NOT NULL DEFAULT '',value REAL,PRIMARY KEY(code, ord))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_rank(code TEXT NOT NULL,ord INTEGER NOT NULL,title TEXT NOT NULL DEFAULT '',pct TEXT NOT NULL DEFAULT '',rank INTEGER,total INTEGER,quartile TEXT NOT NULL DEFAULT '',PRIMARY KEY(code, ord))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_disclosure_state(code TEXT NOT NULL,kind TEXT NOT NULL,report_date TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(code, kind))",
      "CREATE INDEX IF NOT EXISTS fund.kairos_disclosure_state_expires ON kairos_disclosure_state(expires_at)",
      "CREATE TABLE IF NOT EXISTS fund.kairos_holding(code TEXT NOT NULL,report_date TEXT NOT NULL,ord INTEGER NOT NULL,stock_code TEXT NOT NULL DEFAULT '',stock_name TEXT NOT NULL DEFAULT '',nav_pct TEXT NOT NULL DEFAULT '',shares TEXT NOT NULL DEFAULT '',market_value TEXT NOT NULL DEFAULT '',PRIMARY KEY(code, report_date, ord))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_scale(code TEXT NOT NULL,report_date TEXT NOT NULL,ord INTEGER NOT NULL,period_date TEXT NOT NULL DEFAULT '',period_purchase TEXT NOT NULL DEFAULT '',period_redemption TEXT NOT NULL DEFAULT '',total_shares TEXT NOT NULL DEFAULT '',net_assets TEXT NOT NULL DEFAULT '',PRIMARY KEY(code, report_date, ord))",
      "CREATE TABLE IF NOT EXISTS fund.kairos_holder(code TEXT NOT NULL,report_date TEXT NOT NULL,ord INTEGER NOT NULL,announce_date TEXT NOT NULL DEFAULT '',institution_pct TEXT NOT NULL DEFAULT '',individual_pct TEXT NOT NULL DEFAULT '',internal_pct TEXT NOT NULL DEFAULT '',total_shares TEXT NOT NULL DEFAULT '',PRIMARY KEY(code, report_date, ord))"
    ],
    5: [
      "CREATE INDEX IF NOT EXISTS fund.kairos_nav_code_fetched ON kairos_nav(code, fetched_at DESC)"
    ],
    6: [
      "ALTER TABLE fund.kairos_manager ADD COLUMN manager_id TEXT NOT NULL DEFAULT ''",
      "CREATE TABLE IF NOT EXISTS fund.kairos_avatar(manager_id TEXT PRIMARY KEY,url TEXT NOT NULL DEFAULT '',mime TEXT NOT NULL DEFAULT '',bytes BLOB,fetched_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL DEFAULT 0)",
      "CREATE INDEX IF NOT EXISTS fund.kairos_avatar_expires ON kairos_avatar(expires_at)",
      "DELETE FROM fund.kairos_profile",
      "DELETE FROM fund.kairos_manager",
      "DELETE FROM fund.kairos_manager_profit",
      "DELETE FROM fund.kairos_performance",
      "DELETE FROM fund.kairos_performance_item",
      "DELETE FROM fund.kairos_allocation",
      "DELETE FROM fund.kairos_scale_trend",
      "DELETE FROM fund.kairos_rank"
    ]
  },
  notice: {
    1: [
      "CREATE TABLE IF NOT EXISTS notice.nt_state(id TEXT PRIMARY KEY,hash TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'queued',attempts INTEGER NOT NULL DEFAULT 0,next_attempt_at INTEGER NOT NULL DEFAULT 0,last_attempt_at INTEGER NOT NULL DEFAULT 0,sent_at INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL DEFAULT 0,publish_at INTEGER NOT NULL DEFAULT 0,expire_at INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL DEFAULT '',payload_json TEXT NOT NULL DEFAULT '{}')",
      "CREATE INDEX IF NOT EXISTS notice.nt_state_status ON nt_state(status)",
      "CREATE INDEX IF NOT EXISTS notice.nt_state_hash ON nt_state(hash)",
      "CREATE INDEX IF NOT EXISTS notice.nt_state_updated ON nt_state(updated_at)",
      "CREATE TABLE IF NOT EXISTS notice.nt_signed(hash TEXT PRIMARY KEY,at INTEGER NOT NULL DEFAULT 0,source TEXT NOT NULL DEFAULT '')",
      "CREATE TABLE IF NOT EXISTS notice.nt_ignored(id TEXT PRIMARY KEY,at INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL DEFAULT '')",
      "CREATE TABLE IF NOT EXISTS notice.nt_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL DEFAULT '')"
    ]
  }
};

const Schema_Prefix_Pat = /\b(?:main|gitnotice|stock|cerberus|weather|filter|crypto|magpie|guard|fund|argus|aphrodite|notice)\./g;

export const Bare_Sql = (sql = "") => {
  const text = String(sql);
  return text.indexOf(".") === -1 ? text : text.replace(Schema_Prefix_Pat, "");
};

export const Conn_View = (conn, hooks = null) => ({
  exec: (sql) => conn.exec(Bare_Sql(sql)),
  prepare: (sql) => {
    const normalized = Bare_Sql(sql);
    if (!hooks) return conn.prepare(normalized);
    return hooks.prepare(normalized);
  },
  close: () => conn.close()
});

export const Empty_File_Store = () => ({
  core_meta: {},
  core_kv: {},
  gn_repo: [],
  gn_sub: [],
  gn_runtime: {},
  gn_receipt: {},
  gn_meta: {},
  tyche_watch: [],
  tyche_push_sub: [],
  tyche_push_receipt: {},
  tyche_push_state: {},
  tyche_instrument: [],
  tyche_sector: [],
  tyche_quote_daily: {},
  tyche_calendar: [],
  tyche_kline: {},
  tyche_cache_meta: {},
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
  auster_meta: {},
  fl_banlist: [],
  fl_meta: {},
  plutus_quote_daily: {},
  plutus_push_sub: [],
  plutus_push_receipt: {},
  plutus_push_state: {},
  plutus_meta: {},
  plutus_fx_rate: {},
  plutus_kline: {},
  mg_usage_daily: {},
  mg_model_stat: {},
  mg_gateway: {},
  mg_meta: {},
  ag_daily: {},
  ag_total: {},
  ag_breakdown: {},
  ag_type: {},
  ag_meta: {},
  ap_recent_pick: [],
  ap_meta: {},
  gd_scope: {},
  gd_word: [],
  gd_hit: [],
  gd_meta: {},
  kairos_nav: [],
  kairos_profile: {},
  kairos_disclosure: {},
  kairos_watch: [],
  kairos_push_sub: [],
  kairos_push_receipt: {},
  kairos_push_state: {},
  kairos_source_health: {},
  kairos_audit: [],
  kairos_avatar: {},
  kairos_meta: {},
  nt_state: {},
  nt_signed: {},
  nt_ignored: {},
  nt_meta: {}
});

export const Numeric_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};
