import { CowStore } from "../infra/CowStore.js";
import { Clock_Stamp } from "./Clock.js";

export const Schema_Version = 1;

const Meta_Table_Name = "core_meta";
const Meta_Schema_Key = "sjs_schema_version";
const Terminal_Status_Set = new Set(["success", "already"]);
const Record_Column_List = [
  "username AS username",
  "sign_date AS signDate",
  "status AS status",
  "domain AS domain",
  "message AS message",
  "rank AS rank",
  "level AS level",
  "continuous_days AS continuousDays",
  "total_days AS totalDays",
  "reward AS reward",
  "total_points AS totalPoints",
  "today_count AS todayCount",
  "attempts AS attempts",
  "anti_crawler AS antiCrawler",
  "duration_ms AS durationMs",
  "signed_at AS signedAt",
  "created_at AS createdAt"
].join(", ");

const Account_Column_List = [
  "username AS username",
  "cookie_json AS cookieJson",
  "last_login_at AS lastLoginAt",
  "last_signin_at AS lastSigninAt",
  "sign_count AS signCount",
  "fail_count AS failCount",
  "health_status AS healthStatus",
  "last_error AS lastError",
  "updated_at AS updatedAt"
].join(", ");

const Account_Insert_Sql = [
  "INSERT OR REPLACE INTO sjs_account_state",
  "(username, cookie_json, last_login_at, last_signin_at, sign_count, fail_count, health_status, last_error, updated_at)",
  "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
].join(" ");

const Domain_Column_List = [
  "domain AS domain",
  "success_count AS successCount",
  "failure_count AS failureCount",
  "avg_latency_ms AS avgLatencyMs",
  "consecutive_failures AS consecutiveFailures",
  "last_success_at AS lastSuccessAt",
  "last_checked_at AS lastCheckedAt",
  "last_error AS lastError"
].join(", ");

const Domain_Insert_Sql = [
  "INSERT OR REPLACE INTO sjs_domain_health",
  "(domain, success_count, failure_count, avg_latency_ms, consecutive_failures, last_success_at, last_checked_at, last_error, created_at)",
  "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
].join(" ");

const Record_Insert_Sql = [
  "INSERT OR REPLACE INTO sjs_sign_records",
  "(username, sign_date, status, domain, message, rank, level, continuous_days, total_days, reward, total_points, today_count,",
  "attempts, anti_crawler, duration_ms, signed_at, created_at)",
  "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
].join(" ");

const Run_Insert_Sql = [
  "INSERT OR REPLACE INTO sjs_runs",
  "(run_id, trigger_type, status, total_accounts, success_count, already_count, failed_count, duration_ms, results_json, error, started_at, finished_at)",
  "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
].join(" ");

const Run_Finish_Sql = [
  "UPDATE sjs_runs SET status = ?, success_count = ?, already_count = ?, failed_count = ?, duration_ms = ?,",
  "results_json = ?, error = ?, finished_at = ? WHERE run_id = ?"
].join(" ");

const Table_Ddl_List = [
  `CREATE TABLE IF NOT EXISTS sjs_account_state (
    username TEXT PRIMARY KEY,
    cookie_json TEXT NOT NULL DEFAULT '',
    last_login_at TEXT NOT NULL DEFAULT '',
    last_signin_at TEXT NOT NULL DEFAULT '',
    sign_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    health_status TEXT NOT NULL DEFAULT 'unknown',
    last_error TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS sjs_sign_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    sign_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'failed',
    domain TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    rank INTEGER,
    level INTEGER,
    continuous_days INTEGER,
    total_days INTEGER,
    reward INTEGER,
    total_points INTEGER,
    today_count INTEGER,
    attempts INTEGER NOT NULL DEFAULT 0,
    anti_crawler TEXT NOT NULL DEFAULT '[]',
    duration_ms INTEGER NOT NULL DEFAULT 0,
    signed_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT '',
    UNIQUE (username, sign_date)
  )`,
  `CREATE TABLE IF NOT EXISTS sjs_domain_health (
    domain TEXT PRIMARY KEY,
    success_count INTEGER NOT NULL DEFAULT 0,
    failure_count INTEGER NOT NULL DEFAULT 0,
    avg_latency_ms INTEGER NOT NULL DEFAULT 0,
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    last_success_at TEXT NOT NULL DEFAULT '',
    last_checked_at TEXT NOT NULL DEFAULT '',
    last_error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS sjs_runs (
    run_id TEXT PRIMARY KEY,
    trigger_type TEXT NOT NULL DEFAULT 'manual',
    status TEXT NOT NULL DEFAULT 'running',
    total_accounts INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    already_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    results_json TEXT NOT NULL DEFAULT '[]',
    error TEXT NOT NULL DEFAULT '',
    started_at TEXT NOT NULL DEFAULT '',
    finished_at TEXT NOT NULL DEFAULT ''
  )`
];

const Index_Ddl_List = [
  "CREATE INDEX IF NOT EXISTS idx_sjs_sign_records_date ON sjs_sign_records (sign_date)",
  "CREATE INDEX IF NOT EXISTS idx_sjs_runs_started ON sjs_runs (started_at)"
];

const Drop_Ddl_List = [
  "DROP TABLE IF EXISTS sjs_sign_records",
  "DROP TABLE IF EXISTS sjs_domain_health",
  "DROP TABLE IF EXISTS sjs_runs",
  "DROP TABLE IF EXISTS sjs_account_state"
];

const Parse_Json = (text = "", fallback = null) => {
  const raw = String(text ?? "").trim();
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const Number_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const Merge_Record = (previous = null, input = {}, signDate = "", username = "") => {
  const now = Clock_Stamp();
  const base = previous || {
    username,
    signDate,
    status: "failed",
    domain: "",
    message: "",
    rank: null,
    level: null,
    continuousDays: null,
    totalDays: null,
    reward: null,
    totalPoints: null,
    todayCount: null,
    attempts: 0,
    antiCrawler: [],
    durationMs: 0,
    signedAt: "",
    createdAt: now
  };
  const incoming = String(input.status || "failed");
  const terminalBefore = Terminal_Status_Set.has(String(base.status || ""));
  const terminalNext = Terminal_Status_Set.has(incoming);
  if (terminalBefore && !terminalNext) return { ...base, username, signDate };
  const status = incoming;
  const pickNumber = (next, old) => (Number.isFinite(next) ? next : Number_Or_Null(old));
  return {
    username,
    signDate,
    status,
    domain: String(input.domain || "") || base.domain || "",
    message: String(input.message || ""),
    rank: pickNumber(Number_Or_Null(input.rank), base.rank),
    level: pickNumber(Number_Or_Null(input.level), base.level),
    continuousDays: pickNumber(Number_Or_Null(input.continuousDays), base.continuousDays),
    totalDays: pickNumber(Number_Or_Null(input.totalDays), base.totalDays),
    reward: pickNumber(Number_Or_Null(input.reward), base.reward),
    totalPoints: pickNumber(Number_Or_Null(input.totalPoints), base.totalPoints),
    todayCount: pickNumber(Number_Or_Null(input.todayCount), base.todayCount),
    attempts: Math.max(Number(base.attempts) || 0, Number(input.attempts) || 0),
    antiCrawler: Array.isArray(input.antiCrawler) ? input.antiCrawler : base.antiCrawler || [],
    durationMs: Number(input.durationMs) || Number(base.durationMs) || 0,
    signedAt: terminalNext ? base.signedAt || now : base.signedAt || "",
    createdAt: base.createdAt || now
  };
};

export function EosStore(options = {}) {
  const { dir = "", injectedStore = null, Metis = null, Hades = null, DocHub = null } = options;
  const state = { mode: "mem", store: null, opened: null, mem: null };

  const Reset_Memory = () => ({ accounts: new Map(), records: new Map(), domains: new Map(), runs: new Map() });

  const open = async () => {
    if (state.opened) return state.opened;
    state.opened = (async () => {
      state.mem = Reset_Memory();
      const shared = injectedStore && typeof injectedStore.Tx === "function" ? injectedStore : null;
      const store = shared || (dir ? CowStore({ dir, enabled: true, Hades, Metis, DocHub }) : null);
      if (!store) {
        state.mode = "mem";
        return;
      }
      state.store = store;
      try {
        await store.Open();
      } catch {
        state.mode = "mem";
        return;
      }
      if (store.Backend !== "sql") {
        state.mode = "mem";
        Hades?.W?.("司机社签到没有可用数据库，本次运行不落盘");
        return;
      }
      state.mode = "sql";
    })();
    return state.opened;
  };

  const ensureTables = async () => {
    if (state.mode !== "sql" || !state.store) return false;
    let ready = false;
    await state.store.Tx((conn) => {
      if (!conn) return;
      const row = conn.prepare("SELECT value FROM " + Meta_Table_Name + " WHERE key=?").get(Meta_Schema_Key);
      const current = row ? Number(row.value) || 0 : 0;
      if (current > Schema_Version) throw new Error(`司机社签到库版本过高 (${current} > ${Schema_Version})`);
      if (current !== Schema_Version) {
        for (const sql of Drop_Ddl_List) conn.exec(sql);
      }
      for (const sql of Table_Ddl_List) conn.exec(sql);
      for (const sql of Index_Ddl_List) conn.exec(sql);
      conn.prepare("INSERT INTO " + Meta_Table_Name + " (key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(Meta_Schema_Key, String(Schema_Version));
      ready = true;
    });
    return ready;
  };

  const close = async () => {
    state.opened = null;
    state.mode = "mem";
    state.mem = Reset_Memory();
  };

  const Write_Run = async (sql = "", params = []) => {
    if (state.mode !== "sql" || !state.store) return false;
    let changed = 0;
    await state.store.Tx((conn) => {
      if (!conn) return;
      changed = conn.prepare(sql).run(...params).changes;
    });
    return changed > 0;
  };

  const Read_Rows = async (sql = "", params = []) => {
    if (state.mode !== "sql" || !state.store) return null;
    let rows = [];
    await state.store.Tx((conn) => {
      if (!conn) return;
      rows = conn.prepare(sql).all(...params);
    });
    return rows;
  };

  const accountState = async (usernames = []) => {
    const wanted = new Set((usernames || []).map((name) => String(name || "")).filter(Boolean));
    const map = new Map();
    if (state.mode === "sql") {
      const rows = await Read_Rows("SELECT " + Account_Column_List + " FROM sjs_account_state");
      for (const row of rows || []) {
        if (wanted.size && !wanted.has(row.username)) continue;
        map.set(row.username, { ...row });
      }
      return map;
    }
    for (const [username, row] of state.mem.accounts) {
      if (wanted.size && !wanted.has(username)) continue;
      map.set(username, { ...row });
    }
    return map;
  };

  const saveAccountState = async (username = "", patch = {}) => {
    const name = String(username || "");
    if (!name) return false;
    const existing = (await accountState([name])).get(name) || {
      username: name,
      cookieJson: "",
      lastLoginAt: "",
      lastSigninAt: "",
      signCount: 0,
      failCount: 0,
      healthStatus: "unknown",
      lastError: ""
    };
    const next = { ...existing, ...patch, username: name, updatedAt: Clock_Stamp() };
    if (state.mode === "sql") {
      const params = [
        next.username,
        String(next.cookieJson || ""),
        String(next.lastLoginAt || ""),
        String(next.lastSigninAt || ""),
        Number(next.signCount) || 0,
        Number(next.failCount) || 0,
        String(next.healthStatus || "unknown"),
        String(next.lastError || ""),
        String(next.updatedAt || "")
      ];
      return await Write_Run(Account_Insert_Sql, params);
    }
    state.mem.accounts.set(name, next);
    return true;
  };

  const recordsForDate = async (signDate = "") => {
    const date = String(signDate || "");
    const map = new Map();
    if (state.mode === "sql") {
      const rows = await Read_Rows("SELECT " + Record_Column_List + " FROM sjs_sign_records WHERE sign_date = ?", [date]);
      for (const row of rows || []) map.set(row.username, { ...row, antiCrawler: Parse_Json(row.antiCrawler, []) });
      return map;
    }
    for (const row of state.mem.records.values()) {
      if (row.signDate !== date) continue;
      map.set(row.username, { ...row });
    }
    return map;
  };

  const recordSignin = async (input = {}) => {
    const username = String(input.username || "");
    const signDate = String(input.signDate || "");
    if (!username || !signDate) return false;
    const existing = (await recordsForDate(signDate)).get(username) || null;
    const merged = Merge_Record(existing, input, signDate, username);
    if (state.mode === "sql") {
      const params = [
        merged.username,
        merged.signDate,
        merged.status,
        merged.domain,
        merged.message,
        merged.rank,
        merged.level,
        merged.continuousDays,
        merged.totalDays,
        merged.reward,
        merged.totalPoints,
        merged.todayCount,
        merged.attempts,
        JSON.stringify(merged.antiCrawler || []),
        merged.durationMs,
        merged.signedAt,
        merged.createdAt
      ];
      return await Write_Run(Record_Insert_Sql, params);
    }
    state.mem.records.set(`${username}|${signDate}`, merged);
    return true;
  };

  const domainRows = async () => {
    const map = new Map();
    if (state.mode === "sql") {
      const rows = await Read_Rows("SELECT " + Domain_Column_List + " FROM sjs_domain_health");
      for (const row of rows || []) map.set(row.domain, { ...row });
      return map;
    }
    for (const [domain, row] of state.mem.domains) map.set(domain, { ...row });
    return map;
  };

  const recordDomain = async (input = {}) => {
    const domain = String(input.domain || "");
    if (!domain) return false;
    const existing = (await domainRows()).get(domain) || {
      domain,
      successCount: 0,
      failureCount: 0,
      avgLatencyMs: 0,
      consecutiveFailures: 0,
      lastSuccessAt: "",
      lastCheckedAt: "",
      lastError: ""
    };
    const ok = input.ok === true;
    const latency = Math.max(0, Number(input.latencyMs) || 0);
    const attempts = (Number(existing.successCount) || 0) + (Number(existing.failureCount) || 0);
    const next = {
      domain,
      successCount: (Number(existing.successCount) || 0) + (ok ? 1 : 0),
      failureCount: (Number(existing.failureCount) || 0) + (ok ? 0 : 1),
      avgLatencyMs: ok ? Math.round(((Number(existing.avgLatencyMs) || 0) * attempts + latency) / (attempts + 1)) : Number(existing.avgLatencyMs) || 0,
      consecutiveFailures: ok ? 0 : (Number(existing.consecutiveFailures) || 0) + 1,
      lastSuccessAt: ok ? Clock_Stamp() : String(existing.lastSuccessAt || ""),
      lastCheckedAt: Clock_Stamp(),
      lastError: ok ? "" : String(input.error || "")
    };
    if (state.mode === "sql") {
      const params = [
        next.domain,
        next.successCount,
        next.failureCount,
        next.avgLatencyMs,
        next.consecutiveFailures,
        next.lastSuccessAt,
        next.lastCheckedAt,
        next.lastError,
        String(input.createdAt || existing.createdAt || Clock_Stamp())
      ];
      return await Write_Run(Domain_Insert_Sql, params);
    }
    state.mem.domains.set(domain, next);
    return true;
  };

  const createRun = async (run = {}) => {
    const runId = String(run.runId || "");
    if (!runId) return false;
    const row = {
      runId,
      triggerType: String(run.triggerType || "manual"),
      status: String(run.status || "running"),
      totalAccounts: Number(run.totalAccounts) || 0,
      successCount: 0,
      alreadyCount: 0,
      failedCount: 0,
      durationMs: 0,
      resultsJson: "[]",
      error: "",
      startedAt: String(run.startedAt || Clock_Stamp()),
      finishedAt: ""
    };
    if (state.mode === "sql") {
      const params = [
        row.runId,
        row.triggerType,
        row.status,
        row.totalAccounts,
        row.successCount,
        row.alreadyCount,
        row.failedCount,
        row.durationMs,
        row.resultsJson,
        row.error,
        row.startedAt,
        row.finishedAt
      ];
      return await Write_Run(Run_Insert_Sql, params);
    }
    state.mem.runs.set(runId, row);
    return true;
  };

  const finishRun = async (runId = "", patch = {}) => {
    const id = String(runId || "");
    if (!id) return false;
    if (state.mode === "sql") {
      const params = [
        String(patch.status || "failed"),
        Number(patch.successCount) || 0,
        Number(patch.alreadyCount) || 0,
        Number(patch.failedCount) || 0,
        Number(patch.durationMs) || 0,
        JSON.stringify(patch.results || []),
        String(patch.error || ""),
        String(patch.finishedAt || Clock_Stamp()),
        id
      ];
      return await Write_Run(Run_Finish_Sql, params);
    }
    const row = state.mem.runs.get(id);
    if (!row) return false;
    state.mem.runs.set(id, {
      ...row,
      status: String(patch.status || "failed"),
      successCount: Number(patch.successCount) || 0,
      alreadyCount: Number(patch.alreadyCount) || 0,
      failedCount: Number(patch.failedCount) || 0,
      durationMs: Number(patch.durationMs) || 0,
      resultsJson: JSON.stringify(patch.results || []),
      error: String(patch.error || ""),
      finishedAt: String(patch.finishedAt || Clock_Stamp())
    });
    return true;
  };

  const runsToday = async (dateKey = "") => {
    const key = String(dateKey || "");
    if (state.mode === "sql") {
      const rows = await Read_Rows("SELECT started_at AS startedAt FROM sjs_runs WHERE started_at LIKE ?", [`${key}%`]);
      let lastStartedAt = 0;
      for (const row of rows || []) {
        const stamp = Date.parse(String(row.startedAt || "").replace(" ", "T"));
        if (Number.isFinite(stamp) && stamp > lastStartedAt) lastStartedAt = stamp;
      }
      return { count: (rows || []).length, lastStartedAt };
    }
    let count = 0;
    let lastStartedAt = 0;
    for (const row of state.mem.runs.values()) {
      if (!String(row.startedAt || "").startsWith(key)) continue;
      count += 1;
      const stamp = Date.parse(String(row.startedAt || "").replace(" ", "T"));
      if (Number.isFinite(stamp) && stamp > lastStartedAt) lastStartedAt = stamp;
    }
    return { count, lastStartedAt };
  };

  const overview = async (signDate = "") => {
    const today = await recordsForDate(signDate);
    const accounts = await accountState([]);
    let success = 0;
    let already = 0;
    let failed = 0;
    let totalPoints = 0;
    let bestContinuousDays = 0;
    for (const row of today.values()) {
      if (row.status === "success") success += 1;
      else if (row.status === "already") already += 1;
      else failed += 1;
      totalPoints += Number(row.totalPoints) || 0;
      bestContinuousDays = Math.max(bestContinuousDays, Number(row.continuousDays) || 0);
    }
    return { accounts: accounts.size, success, already, failed, totalPoints, bestContinuousDays };
  };

  return {
    open,
    ensureTables,
    close,
    accountState,
    saveAccountState,
    recordSignin,
    recordsForDate,
    domainRows,
    recordDomain,
    createRun,
    finishRun,
    runsToday,
    overview,
    get mode() {
      return state.mode;
    }
  };
}
