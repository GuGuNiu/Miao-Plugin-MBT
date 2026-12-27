const Mg_Usage_Column_List = ["day", "calls", "errors", "input_tokens", "output_tokens", "cache_read_tokens", "cache_write_tokens", "reasoning_tokens", "cost", "updated_at"];
const Mg_Model_Column_List = ["model_key", "provider", "model", "display_name", "calls", "input_tokens", "output_tokens", "cache_read_tokens", "reasoning_tokens", "cost", "updated_at"];
const Mg_Gateway_Column_List = ["gateway_id", "scheme", "host", "port", "key_cipher", "key_mask", "source", "is_default", "pid", "version", "host_name", "started_at", "last_status", "last_checked_at", "created_at", "updated_at"];

export function Ops_Media_Repo(ctx) {
  const { state, Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run } = ctx;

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
    return File_Write(() => {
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
    return File_Read(() =>
      Object.values(state.file.mg_usage_daily)
        .filter((row) => (!from || row.day >= from) && (!to || row.day <= to))
        .map((row) => ({ ...row }))
        .sort((a, b) => String(a.day).localeCompare(String(b.day)))
    );
  };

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
    return File_Write(() => {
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
    return File_Read(() =>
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
    const now = Number(options.now) || Date.now();
    const dayCutoff = new Date(now - Math.max(1, Number(dailyKeepDays) || 60) * 86400000).toISOString().slice(0, 10);
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM magpie.mg_usage_daily WHERE day < ?", [dayCutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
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
    return File_Read(() =>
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
    return File_Read(() => (state.file.mg_gateway?.[key] ? { ...state.file.mg_gateway[key] } : null));
  };

  const Mg_Gateway_Save = async (row = {}) => {
    if (!Is_Domain_Writable("magpie")) return false;
    const gatewayId = String(row.gateway_id ?? row.gatewayId ?? "").trim();
    if (!gatewayId) return false;
    const existing = await Mg_Gateway_Get(gatewayId);
    const isCipherSet = Object.prototype.hasOwnProperty.call(row, "key_cipher") || Object.prototype.hasOwnProperty.call(row, "keyCipher");
    const isMaskSet = Object.prototype.hasOwnProperty.call(row, "key_mask") || Object.prototype.hasOwnProperty.call(row, "keyMask");
    const record = Mg_Gateway_Row_Of({
      ...existing,
      ...row,
      gateway_id: gatewayId,
      key_cipher: isCipherSet ? row.key_cipher ?? row.keyCipher ?? "" : existing?.key_cipher ?? "",
      key_mask: isMaskSet ? row.key_mask ?? row.keyMask ?? "" : existing?.key_mask ?? "",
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    const provider = String(entry.provider || "").trim().slice(0, 48);
    const reason = String(entry.reason || "").trim().slice(0, 48);
    const ctype = String(entry.type || "").trim().slice(0, 48);
    const isBreakdown = Boolean(provider || reason);
    const provKey = provider || "unknown";
    const reasonKey = reason || "unknown";
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO argus.ag_daily(day,total,solved,failed,ms_sum,ms_count,updated_at) VALUES(?,1,?,?,?,1,?) ON CONFLICT(day) DO UPDATE SET total=ag_daily.total+1,solved=ag_daily.solved+excluded.solved,failed=ag_daily.failed+excluded.failed,ms_sum=ag_daily.ms_sum+excluded.ms_sum,ms_count=ag_daily.ms_count+1,updated_at=excluded.updated_at", [day, solved, failed, ms, at]);
        Sql_Run(conn, "INSERT INTO argus.ag_total(id,total,solved,failed,ms_sum,ms_count,updated_at) VALUES(1,1,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET total=ag_total.total+1,solved=ag_total.solved+excluded.solved,failed=ag_total.failed+excluded.failed,ms_sum=ag_total.ms_sum+excluded.ms_sum,ms_count=ag_total.ms_count+1,updated_at=excluded.updated_at", [solved, failed, ms, at]);
        if (isBreakdown) {
          Sql_Run(
            conn,
            "INSERT INTO argus.ag_breakdown(day,provider,reason,total,solved,failed,updated_at) VALUES(?,?,?,1,?,?,?) ON CONFLICT(day,provider,reason) DO UPDATE SET total=ag_breakdown.total+1,solved=ag_breakdown.solved+excluded.solved,failed=ag_breakdown.failed+excluded.failed,updated_at=excluded.updated_at",
            [day, provKey, reasonKey, solved, failed, at]
          );
        }
        if (ctype) {
          Sql_Run(
            conn,
            "INSERT INTO argus.ag_type(day,ctype,total,solved,failed,updated_at) VALUES(?,?,1,?,?,?) ON CONFLICT(day,ctype) DO UPDATE SET total=ag_type.total+1,solved=ag_type.solved+excluded.solved,failed=ag_type.failed+excluded.failed,updated_at=excluded.updated_at",
            [day, ctype, solved, failed, at]
          );
        }
      });
      return true;
    }
    return File_Write(() => {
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
      if (isBreakdown) {
        const bd = state.file.ag_breakdown || (state.file.ag_breakdown = {});
        const bdKey = `${day}|${provKey}|${reasonKey}`;
        const item = bd[bdKey] || { day, provider: provKey, reason: reasonKey, total: 0, solved: 0, failed: 0, updated_at: 0 };
        item.total += 1;
        item.solved += solved;
        item.failed += failed;
        item.updated_at = at;
        bd[bdKey] = item;
      }
      if (ctype) {
        const types = state.file.ag_type || (state.file.ag_type = {});
        const typeKey = `${day}|${ctype}`;
        const item = types[typeKey] || { day, ctype, total: 0, solved: 0, failed: 0, updated_at: 0 };
        item.total += 1;
        item.solved += solved;
        item.failed += failed;
        item.updated_at = at;
        types[typeKey] = item;
      }
      return true;
    });
  };

  const Ag_Stats_View = async (options = {}) => {
    if (state.backend === "degraded") return null;
    const from = String(options.fromDay || "").slice(0, 10);
    const to = String(options.toDay || "").slice(0, 10);
    const shape = (totalRow, dailyRows, breakdownRows, typeRows) => ({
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
      })),
      providers: (Array.isArray(breakdownRows) ? breakdownRows : []).map((row) => ({
        provider: String(row.provider || "unknown"),
        reason: String(row.reason || "unknown"),
        total: Number(row.total) || 0,
        solved: Number(row.solved) || 0,
        failed: Number(row.failed) || 0
      })),
      types: (Array.isArray(typeRows) ? typeRows : []).map((row) => ({
        type: String(row.ctype || row.type || "unknown"),
        total: Number(row.total) || 0,
        solved: Number(row.solved) || 0,
        failed: Number(row.failed) || 0
      }))
    });
    if (state.backend === "sql") {
      const totalRow = Sql_All(state.db, "SELECT * FROM argus.ag_total WHERE id=1", [])[0] || {};
      const typeRows = (where, params) => Sql_All(state.db, `SELECT ctype,SUM(total) AS total,SUM(solved) AS solved,SUM(failed) AS failed FROM argus.ag_type ${where} GROUP BY ctype ORDER BY total DESC, ctype ASC LIMIT 64`, params);
      let rows = [];
      let breakdowns = [];
      let types = [];
      if (from && to) {
        rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily WHERE day>=? AND day<=? ORDER BY day", [from, to]);
        breakdowns = Sql_All(state.db, "SELECT provider,reason,SUM(total) AS total,SUM(solved) AS solved,SUM(failed) AS failed FROM argus.ag_breakdown WHERE day>=? AND day<=? GROUP BY provider, reason ORDER BY total DESC, provider ASC, reason ASC LIMIT 32", [from, to]);
        types = typeRows("WHERE day>=? AND day<=?", [from, to]);
      } else if (from) {
        rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily WHERE day>=? ORDER BY day", [from]);
        breakdowns = Sql_All(state.db, "SELECT provider,reason,SUM(total) AS total,SUM(solved) AS solved,SUM(failed) AS failed FROM argus.ag_breakdown WHERE day>=? GROUP BY provider, reason ORDER BY total DESC, provider ASC, reason ASC LIMIT 32", [from]);
        types = typeRows("WHERE day>=?", [from]);
      } else if (to) {
        rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily WHERE day<=? ORDER BY day", [to]);
        breakdowns = Sql_All(state.db, "SELECT provider,reason,SUM(total) AS total,SUM(solved) AS solved,SUM(failed) AS failed FROM argus.ag_breakdown WHERE day<=? GROUP BY provider, reason ORDER BY total DESC, provider ASC, reason ASC LIMIT 32", [to]);
        types = typeRows("WHERE day<=?", [to]);
      } else {
        rows = Sql_All(state.db, "SELECT * FROM argus.ag_daily ORDER BY day", []);
        breakdowns = Sql_All(state.db, "SELECT provider,reason,SUM(total) AS total,SUM(solved) AS solved,SUM(failed) AS failed FROM argus.ag_breakdown GROUP BY provider, reason ORDER BY total DESC, provider ASC, reason ASC LIMIT 32", []);
        types = typeRows("", []);
      }
      return shape(totalRow, rows, breakdowns, types);
    }
    return File_Read(() => {
      const totalRow = (state.file.ag_total || {})["1"] || {};
      const rows = Object.values(state.file.ag_daily || {})
        .filter((row) => (!from || row.day >= from) && (!to || row.day <= to))
        .sort((a, b) => String(a.day).localeCompare(String(b.day)));
      const merged = new Map();
      for (const row of Object.values(state.file.ag_breakdown || {})) {
        if ((from && row.day < from) || (to && row.day > to)) continue;
        const key = `${row.provider}|${row.reason}`;
        const acc = merged.get(key) || { provider: row.provider, reason: row.reason, total: 0, solved: 0, failed: 0 };
        acc.total += Number(row.total) || 0;
        acc.solved += Number(row.solved) || 0;
        acc.failed += Number(row.failed) || 0;
        merged.set(key, acc);
      }
      const breakdowns = [...merged.values()]
        .sort((left, right) => right.total - left.total || String(left.provider).localeCompare(String(right.provider)) || String(left.reason).localeCompare(String(right.reason)))
        .slice(0, 32);
      const typeMerged = new Map();
      for (const row of Object.values(state.file.ag_type || {})) {
        if ((from && row.day < from) || (to && row.day > to)) continue;
        const key = String(row.ctype || "unknown");
        const acc = typeMerged.get(key) || { ctype: key, total: 0, solved: 0, failed: 0 };
        acc.total += Number(row.total) || 0;
        acc.solved += Number(row.solved) || 0;
        acc.failed += Number(row.failed) || 0;
        typeMerged.set(key, acc);
      }
      const types = [...typeMerged.values()]
        .sort((left, right) => right.total - left.total || String(left.ctype).localeCompare(String(right.ctype)))
        .slice(0, 64);
      return shape(totalRow, rows, breakdowns, types);
    });
  };

  const Ag_Purge = async (options = {}) => {
    if (!Is_Domain_Writable("argus")) return 0;
    const keepDays = Math.max(1, Number(options.dailyKeepDays) || 60);
    const now = Number(options.now) || Date.now();
    const cutoff = Ag_Day_Of(now - keepDays * 86400000);
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM argus.ag_daily WHERE day < ?", [cutoff]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM argus.ag_breakdown WHERE day < ?", [cutoff]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM argus.ag_type WHERE day < ?", [cutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      const daily = state.file.ag_daily || (state.file.ag_daily = {});
      let removed = 0;
      for (const [day, row] of Object.entries(daily)) {
        if (String(row?.day || day) < cutoff) {
          delete daily[day];
          removed += 1;
        }
      }
      const bd = state.file.ag_breakdown || (state.file.ag_breakdown = {});
      for (const [key, row] of Object.entries(bd)) {
        if (String(row?.day || "") < cutoff) {
          delete bd[key];
          removed += 1;
        }
      }
      const types = state.file.ag_type || (state.file.ag_type = {});
      for (const [key, row] of Object.entries(types)) {
        if (String(row?.day || "") < cutoff) {
          delete types[key];
          removed += 1;
        }
      }
      return removed;
    });
  };

  const Ap_Recent_List = async (limit = 100) => {
    const keep = Math.max(1, Math.min(500, Number(limit) || 100));
    if (state.backend === "sql") {
      const rows = Sql_All(state.db, "SELECT article_id,title,picked_at FROM aphrodite.ap_recent_pick ORDER BY picked_at DESC, article_id ASC LIMIT ?", [keep]);
      return rows.map((row) => ({ articleId: String(row.article_id || ""), title: String(row.title || ""), pickedAt: Number(row.picked_at) || 0 }));
    }
    return File_Read(() =>
      (state.file.ap_recent_pick || [])
        .slice()
        .sort((left, right) => (Number(right.picked_at) || 0) - (Number(left.picked_at) || 0))
        .slice(0, keep)
        .map((row) => ({ articleId: String(row.article_id || row.articleId || ""), title: String(row.title || ""), pickedAt: Number(row.picked_at ?? row.pickedAt) || 0 }))
    );
  };

  const Ap_Recent_Record = async (entry = {}) => {
    if (!Is_Domain_Writable("aphrodite")) return false;
    const articleId = String(entry.articleId || entry.article_id || "").trim();
    if (!articleId) return false;
    const title = String(entry.title || "").slice(0, 200);
    const at = Number(entry.at) || Date.now();
    const keep = Math.max(1, Math.min(500, Number(entry.keep) || 100));
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO aphrodite.ap_recent_pick(article_id,title,picked_at) VALUES(?,?,?) ON CONFLICT(article_id) DO UPDATE SET title=excluded.title,picked_at=excluded.picked_at", [articleId, title, at]);
        Sql_Run(conn, "DELETE FROM aphrodite.ap_recent_pick WHERE rowid IN (SELECT rowid FROM aphrodite.ap_recent_pick ORDER BY picked_at DESC, article_id ASC LIMIT -1 OFFSET ?)", [keep]);
      });
      return true;
    }
    return File_Write(() => {
      const rows = state.file.ap_recent_pick || (state.file.ap_recent_pick = []);
      const existing = rows.find((row) => String(row.article_id || row.articleId || "") === articleId);
      if (existing) {
        existing.title = title;
        existing.picked_at = at;
      } else {
        rows.push({ article_id: articleId, title, picked_at: at });
      }
      rows.sort((left, right) => (Number(right.picked_at) || 0) - (Number(left.picked_at) || 0));
      if (rows.length > keep) rows.splice(keep);
      return true;
    });
  };

  const Ap_Recent_Clear = async () => {
    if (!Is_Domain_Writable("aphrodite")) return 0;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM aphrodite.ap_recent_pick", []).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      const removed = (state.file.ap_recent_pick || []).length;
      state.file.ap_recent_pick = [];
      return removed;
    });
  };

  const Ap_Prune = async (options = {}) => {
    const keep = Math.max(1, Number(options.recentKeep) || 100);
    if (!Is_Domain_Writable("aphrodite")) return 0;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM aphrodite.ap_recent_pick WHERE rowid IN (SELECT rowid FROM aphrodite.ap_recent_pick ORDER BY picked_at DESC, article_id ASC LIMIT -1 OFFSET ?)", [keep]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      const rows = (state.file.ap_recent_pick || []).slice().sort((left, right) => (Number(right.picked_at) || 0) - (Number(left.picked_at) || 0));
      const removed = Math.max(0, rows.length - keep);
      if (removed > 0) state.file.ap_recent_pick = rows.slice(0, keep);
      return removed;
    });
  };

  const Ap_Purge = async (options = {}) => await Ap_Prune(options);

  const NT_Cell_Decode = (row = {}) => {
    let extra = {};
    try {
      const parsed = JSON.parse(String(row.payload_json || "{}"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) extra = parsed;
    } catch {}
    return {
      ...extra,
      id: String(row.id ?? ""),
      hash: String(row.hash ?? ""),
      source: String(row.source ?? ""),
      status: String(row.status ?? "queued"),
      attempts: Number(row.attempts) || 0,
      nextAttemptAt: Number(row.next_attempt_at) || 0,
      lastAttemptAt: Number(row.last_attempt_at) || 0,
      sentAt: Number(row.sent_at) || 0,
      createdAt: Number(row.created_at) || 0,
      publishAt: Number(row.publish_at) || 0,
      expireAt: Number(row.expire_at) || 0,
      updatedAt: Number(row.updated_at) || 0,
      reason: String(row.reason ?? "")
    };
  };

  const NT_Cell_Encode = (cell = {}) => {
    const { id, hash, source, status, attempts, nextAttemptAt, lastAttemptAt, sentAt, createdAt, publishAt, expireAt, updatedAt, reason, ...rest } = cell;
    return {
      id: String(id ?? ""),
      hash: String(hash ?? ""),
      source: String(source ?? ""),
      status: String(status ?? "queued"),
      attempts: Number(attempts) || 0,
      next_attempt_at: Number(nextAttemptAt) || 0,
      last_attempt_at: Number(lastAttemptAt) || 0,
      sent_at: Number(sentAt) || 0,
      created_at: Number(createdAt) || 0,
      publish_at: Number(publishAt) || 0,
      expire_at: Number(expireAt) || 0,
      updated_at: Number(updatedAt) || 0,
      reason: String(reason ?? ""),
      payload_json: JSON.stringify(rest)
    };
  };

  const NT_State_Load = async () => {
    if (state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const cursorRow = Sql_Get(state.db, "SELECT value FROM notice.nt_meta WHERE key='cursor'");
      const cellRows = Sql_All(state.db, "SELECT * FROM notice.nt_state");
      const signedRows = Sql_All(state.db, "SELECT * FROM notice.nt_signed");
      const ignoredRows = Sql_All(state.db, "SELECT * FROM notice.nt_ignored");
      const delivered = {};
      for (const row of cellRows) delivered[row.id] = NT_Cell_Decode(row);
      const signed = {};
      for (const row of signedRows) signed[row.hash] = { at: Number(row.at) || 0, source: String(row.source ?? "") };
      const ignored = {};
      for (const row of ignoredRows) ignored[row.id] = String(row.reason ?? "");
      return {
        version: 2,
        cursor: Number(cursorRow?.value) || 0,
        delivered,
        signed,
        ignored
      };
    }
    return File_Read(() => ({
      version: 2,
      cursor: Number(state.file.nt_meta?.cursor) || 0,
      delivered: Object.fromEntries(Object.entries(state.file.nt_state || {}).map(([entryKey, entryValue]) => [entryKey, { ...entryValue }])),
      signed: Object.fromEntries(Object.entries(state.file.nt_signed || {}).map(([entryKey, entryValue]) => [entryKey, { ...entryValue }])),
      ignored: Object.fromEntries(Object.entries(state.file.nt_ignored || {}).map(([entryKey, entryValue]) => [entryKey, typeof entryValue === "string" ? entryValue : String(entryValue?.reason ?? "")]))
    }));
  };

  const NT_State_Save_Snapshot = async (snapshot = {}) => {
    if (!Is_Domain_Writable("notice")) return false;
    const cursor = Number(snapshot.cursor) || 0;
    const cells = Object.values(snapshot.delivered || {}).filter((cell) => cell && cell.id);
    const signedEntries = Object.entries(snapshot.signed || {});
    const ignoredEntries = Object.entries(snapshot.ignored || {});
    if (state.backend === "sql") {
      await Tx((conn) => {
        if (cursor > 0) {
          Sql_Run(conn, "INSERT INTO notice.nt_meta(key,value) VALUES('cursor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [String(cursor)]);
        }
        const cellStatement = conn.prepare("INSERT INTO notice.nt_state(id,hash,source,status,attempts,next_attempt_at,last_attempt_at,sent_at,created_at,publish_at,expire_at,updated_at,reason,payload_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET hash=excluded.hash,source=excluded.source,status=excluded.status,attempts=excluded.attempts,next_attempt_at=excluded.next_attempt_at,last_attempt_at=excluded.last_attempt_at,sent_at=excluded.sent_at,created_at=excluded.created_at,publish_at=excluded.publish_at,expire_at=excluded.expire_at,updated_at=excluded.updated_at,reason=excluded.reason,payload_json=excluded.payload_json");
        for (const rawCell of cells) {
          const rowRecord = NT_Cell_Encode(rawCell);
          cellStatement.run(rowRecord.id, rowRecord.hash, rowRecord.source, rowRecord.status, rowRecord.attempts, rowRecord.next_attempt_at, rowRecord.last_attempt_at, rowRecord.sent_at, rowRecord.created_at, rowRecord.publish_at, rowRecord.expire_at, rowRecord.updated_at, rowRecord.reason, rowRecord.payload_json);
        }
        const signStatement = conn.prepare("INSERT OR IGNORE INTO notice.nt_signed(hash,at,source) VALUES(?,?,?)");
        for (const [hash, item] of signedEntries) {
          if (hash) signStatement.run(hash, Number(item?.at) || 0, String(item?.source ?? ""));
        }
        const ignoredStatement = conn.prepare("INSERT INTO notice.nt_ignored(id,at,reason) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at,reason=excluded.reason");
        for (const [id, item] of ignoredEntries) {
          if (!id) continue;
          const at = typeof item === "object" && item ? Number(item.at) || 0 : Date.now();
          const reason = typeof item === "string" ? item : String(item?.reason ?? "");
          ignoredStatement.run(id, at, reason);
        }
      });
      return true;
    }
    return File_Write(() => {
      if (cursor > 0) (state.file.nt_meta = state.file.nt_meta || {}).cursor = String(cursor);
      state.file.nt_state = state.file.nt_state || {};
      for (const cell of cells) state.file.nt_state[cell.id] = { ...cell };
      state.file.nt_signed = state.file.nt_signed || {};
      for (const [hash, item] of signedEntries) state.file.nt_signed[hash] = { ...item };
      state.file.nt_ignored = state.file.nt_ignored || {};
      for (const [id, item] of ignoredEntries) state.file.nt_ignored[id] = typeof item === "string" ? item : { ...item };
      return true;
    });
  };

  const NT_Prune = async (options = {}) => {
    if (!Is_Domain_Writable("notice")) return 0;
    const now = Number(options.now) || Date.now();
    const stateKeepDays = Math.max(7, Number(options.stateKeepDays) || 90);
    const cutoff = now - stateKeepDays * 86400000;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM notice.nt_state WHERE updated_at>0 AND updated_at<? AND status IN ('sent','failed','expired')", [cutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      let removed = 0;
      const terminal = new Set(["sent", "failed", "expired"]);
      for (const [id, row] of Object.entries(state.file.nt_state || {})) {
        if (Number(row?.updatedAt) > 0 && Number(row.updatedAt) < cutoff && terminal.has(row.status)) {
          delete state.file.nt_state[id];
          removed += 1;
        }
      }
      return removed;
    });
  };

  return {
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
    Ap_Recent_List,
    Ap_Recent_Record,
    Ap_Recent_Clear,
    Ap_Prune,
    Ap_Purge,
    NT_State_Load,
    NT_State_Save_Snapshot,
    NT_Prune
  };
}
