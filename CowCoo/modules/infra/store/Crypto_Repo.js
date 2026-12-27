const PL_Quote_Column_List = ["symbol", "rank", "name", "price", "pct", "chg", "open", "high", "low", "volume", "amount", "market_cap", "circulating", "ts", "src", "updated_at"];
const PL_Daily_Column_List = ["symbol", "day"].concat(PL_Quote_Column_List.filter((name) => name !== "updated_at"));
const PL_Fx_Caliber_Map = {
  erapi: "market",
  currencyapi: "market",
  frankfurter: "reference",
  chinamoney: "central_parity"
};
const PL_Kline_Hour_Ms = 3600 * 1000;
const PL_Kline_Default_Ms = 72 * PL_Kline_Hour_Ms;

export function Crypto_Repo(ctx) {
  const { state, Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run, Numeric_Or_Null } = ctx;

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

  const Pl_Quote_Daily_Upsert = async (quoteList = [], day = "") => {
    if (!Is_Domain_Writable("crypto")) return false;
    const dayText = String(day ?? "").slice(0, 10);
    if (!dayText) return false;
    const rows = (Array.isArray(quoteList) ? quoteList : []).map((quote) => ({ ...Pl_Quote_Row_Of(quote), day: dayText })).filter((row) => row.symbol);
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const columns = PL_Daily_Column_List.join(",");
        const marks = PL_Daily_Column_List.map(() => "?").join(",");
        const updates = PL_Daily_Column_List.filter((key) => key !== "symbol" && key !== "day").map((key) => key + "=excluded." + key).join(",");
        const statement = conn.prepare("INSERT INTO crypto.plutus_quote_daily(" + columns + ") VALUES(" + marks + ") ON CONFLICT(symbol, day) DO UPDATE SET " + updates);
        for (const row of rows) statement.run(...PL_Daily_Column_List.map((key) => row[key]));
      });
      return true;
    }
    return File_Write(() => {
      for (const row of rows) state.file.plutus_quote_daily[row.symbol + "|" + dayText] = { ...row };
      return true;
    });
  };

  const Pl_Quote_Daily_List = async (day = "") => {
    if (state.backend === "degraded") return [];
    const dayText = String(day ?? "").slice(0, 10);
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_quote_daily WHERE day=? ORDER BY rank, symbol", [dayText]);
    return File_Read(() => Object.values(state.file.plutus_quote_daily).filter((row) => row.day === dayText).map((row) => ({ ...row })));
  };

  const Pl_Quote_Daily_Recent = async (days = 7) => {
    if (state.backend === "degraded") return [];
    const keep = Math.max(1, Math.min(90, Number(days) || 7));
    const cutoff = new Date(Date.now() - keep * 86400000).toISOString().slice(0, 10);
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_quote_daily WHERE day >= ? ORDER BY symbol, day", [cutoff]);
    return File_Read(() =>
      Object.values(state.file.plutus_quote_daily)
        .filter((row) => String(row.day ?? "") >= cutoff)
        .sort((left, right) => String(left.symbol).localeCompare(String(right.symbol)) || String(left.day).localeCompare(String(right.day)))
        .map((row) => ({ ...row }))
    );
  };

  const Pl_Push_Sub_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM crypto.plutus_push_sub ORDER BY created_at");
    return File_Read(() => state.file.plutus_push_sub.map((row) => ({ ...row })));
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Read(() => state.file.plutus_push_sub.filter((row) => row.enabled === 1 && !state.file.plutus_push_receipt[row.target + "|" + s + "|" + d]?.ok).length);
  };

  const Pl_Push_State_Get = async (slot = "") => {
    if (state.backend === "degraded") return null;
    const s = String(slot ?? "");
    if (state.backend === "sql") return Sql_Get(state.db, "SELECT * FROM crypto.plutus_push_state WHERE slot=?", [s]) || null;
    return File_Read(() => (state.file.plutus_push_state[s] ? { ...state.file.plutus_push_state[s] } : null));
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
    return File_Write(() => {
      state.file.plutus_push_state[s] = record;
      return true;
    });
  };

  const Pl_Fx_Caliber_Of = (row = {}) => String(row.caliber || PL_Fx_Caliber_Map[String(row.source ?? "")] || "");

  const Pl_Fx_Rate_Get = async (base = "USD", quote = "CNY", sourceOrOpt = "") => {
    if (state.backend === "degraded") return null;
    const baseKey = String(base ?? "").toUpperCase();
    const quoteKey = String(quote ?? "").toUpperCase();
    const opt = typeof sourceOrOpt === "string" ? { source: sourceOrOpt } : (sourceOrOpt && typeof sourceOrOpt === "object" ? sourceOrOpt : {});
    const sourceKey = String(opt.source ?? "");
    const caliberKey = String(opt.caliber ?? "");
    const allowStale = opt.allowStale === true;
    const now = Number(opt.now) || Date.now();
    if (state.backend === "sql") {
      const clauses = ["base=?", "quote=?"];
      const params = [baseKey, quoteKey];
      if (sourceKey) {
        clauses.push("source=?");
        params.push(sourceKey);
      }
      if (caliberKey) {
        clauses.push("caliber=?");
        params.push(caliberKey);
      }
      if (!allowStale) {
        clauses.push("expires_at>?");
        params.push(now);
      }
      const row = Sql_Get(state.db, "SELECT * FROM crypto.plutus_fx_rate WHERE " + clauses.join(" AND ") + " ORDER BY fetched_at DESC LIMIT 1", params);
      return row ? { ...row, caliber: Pl_Fx_Caliber_Of(row) } : null;
    }
    return File_Read(() => {
      const row = Object.values(state.file.plutus_fx_rate)
        .filter((item) => {
          if (item.base !== baseKey || item.quote !== quoteKey) return false;
          if (sourceKey && item.source !== sourceKey) return false;
          if (caliberKey && Pl_Fx_Caliber_Of(item) !== caliberKey) return false;
          if (!allowStale && Number(item.expires_at) <= now) return false;
          return true;
        })
        .sort((left, right) => Number(right.fetched_at) - Number(left.fetched_at))[0];
      return row ? { ...row, caliber: Pl_Fx_Caliber_Of(row) } : null;
    });
  };

  const Pl_Fx_Rate_Upsert = async (row = {}) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const source = String(row.source ?? "");
    const record = {
      base: String(row.base ?? "USD").toUpperCase(),
      quote: String(row.quote ?? "CNY").toUpperCase(),
      rate: Number(row.rate) || 0,
      source,
      caliber: Pl_Fx_Caliber_Of({ caliber: row.caliber, source }),
      fetched_at: Number(row.fetched_at ?? row.fetchedAt) || Date.now(),
      expires_at: Number(row.expires_at ?? row.expiresAt) || 0
    };
    if (!record.rate || !record.source) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO crypto.plutus_fx_rate(base,quote,rate,source,caliber,fetched_at,expires_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(base,quote,source) DO UPDATE SET rate=excluded.rate,caliber=excluded.caliber,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at",
          [record.base, record.quote, record.rate, record.source, record.caliber, record.fetched_at, record.expires_at]
        );
      });
      return true;
    }
    return File_Write(() => {
      state.file.plutus_fx_rate[record.base + "|" + record.quote + "|" + record.source] = record;
      return true;
    });
  };

  const PL_Kline_Upsert = async (symbol = "", barList = [], meta = {}) => {
    if (!Is_Domain_Writable("crypto")) return false;
    const symbolCode = String(symbol ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{2,15}$/.test(symbolCode)) return false;
    const now = Number(meta.fetchedAt ?? meta.fetched_at) || Date.now();
    const sourceName = String(meta.source ?? meta.src ?? "");
    const miss = meta.miss === true;
    const keepHours = Math.max(24, Number(meta.keepHours) || Math.round(PL_Kline_Default_Ms / PL_Kline_Hour_Ms));
    const cutoffTs = Math.floor((now - keepHours * PL_Kline_Hour_Ms) / PL_Kline_Hour_Ms) * PL_Kline_Hour_Ms;
    const dedup = new Map();
    for (const item of Array.isArray(barList) ? barList : []) {
      const ts = Number(item?.ts ?? item?.bucket_ts ?? item?.time);
      const price = Numeric_Or_Null(item?.price ?? item?.close);
      if (!Number.isFinite(ts) || ts <= 0 || price === null || price <= 0) continue;
      const bucketTs = Math.floor(ts / PL_Kline_Hour_Ms) * PL_Kline_Hour_Ms;
      if (bucketTs < cutoffTs) continue;
      dedup.set(bucketTs, price);
    }
    const entries = [...dedup.entries()].sort((left, right) => left[0] - right[0]).map(([bucket_ts, close]) => ({ bucket_ts, close }));
    if (entries.length === 0 && !miss) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        if (entries.length > 0) {
          Sql_Run(conn, "DELETE FROM crypto.plutus_kline WHERE symbol=? AND bucket_ts=0", [symbolCode]);
          const statement = conn.prepare("INSERT INTO crypto.plutus_kline(symbol,bucket_ts,close,src,fetched_at) VALUES(?,?,?,?,?) ON CONFLICT(symbol,bucket_ts) DO UPDATE SET close=excluded.close,src=excluded.src,fetched_at=excluded.fetched_at");
          for (const bar of entries) statement.run(symbolCode, bar.bucket_ts, bar.close, sourceName, now);
          Sql_Run(conn, "DELETE FROM crypto.plutus_kline WHERE symbol=? AND bucket_ts>0 AND bucket_ts<?", [symbolCode, cutoffTs]);
        } else {
          Sql_Run(conn, "INSERT INTO crypto.plutus_kline(symbol,bucket_ts,close,src,fetched_at) VALUES(?,0,0,'miss',?) ON CONFLICT(symbol,bucket_ts) DO UPDATE SET close=0,src='miss',fetched_at=excluded.fetched_at", [symbolCode, now]);
        }
      });
      return true;
    }
    return File_Write(() => {
      const bucketMap = (state.file.plutus_kline = state.file.plutus_kline && typeof state.file.plutus_kline === "object" ? state.file.plutus_kline : {});
      const prev = bucketMap[symbolCode] && typeof bucketMap[symbolCode] === "object" ? bucketMap[symbolCode] : { bars: {}, missAt: 0, src: "", fetchedAt: 0 };
      const bars = prev.bars && typeof prev.bars === "object" ? prev.bars : {};
      if (entries.length > 0) {
        for (const bar of entries) bars[String(bar.bucket_ts)] = bar.close;
        for (const tsKey of Object.keys(bars)) {
          if (Number(tsKey) < cutoffTs) delete bars[tsKey];
        }
        bucketMap[symbolCode] = { bars, missAt: 0, src: sourceName, fetchedAt: now };
      } else {
        bucketMap[symbolCode] = { bars, missAt: now, src: prev.src || "", fetchedAt: prev.fetchedAt || 0 };
      }
      const keys = Object.keys(bucketMap);
      while (keys.length > 200) {
        const dropKey = keys.shift();
        delete bucketMap[dropKey];
      }
      return true;
    });
  };

  const PL_Kline_Series = async (symbolList = [], options = {}) => {
    const out = new Map();
    if (state.backend === "degraded") return out;
    const wanted = [...new Set((Array.isArray(symbolList) ? symbolList : []).map((symbol) => String(symbol ?? "").trim().toUpperCase()).filter((symbol) => /^[A-Z0-9]{2,15}$/.test(symbol)))];
    if (wanted.length === 0) return out;
    const now = Number(options.now) || Date.now();
    const hours = Math.max(2, Math.min(72, Number(options.hours) || 24));
    const ttlMs = Math.max(1000, Number(options.ttlMs) || 5 * 60 * 1000);
    const missTTLMs = Math.max(1000, Number(options.missTtlMs) || 30 * 60 * 1000);
    const sinceTs = Math.floor((now - hours * PL_Kline_Hour_Ms) / PL_Kline_Hour_Ms) * PL_Kline_Hour_Ms;
    const finalize = (symbolCode, bars, src, fetchedAt, missAt) => {
      const closeList = bars
        .filter((item) => item.bucket_ts >= sinceTs && Number.isFinite(item.close) && item.close > 0)
        .sort((left, right) => left.bucket_ts - right.bucket_ts)
        .map((item) => item.close);
      const isMissFresh = missAt > fetchedAt && missAt + missTTLMs > now;
      const isDataFresh = closeList.length >= 2 && fetchedAt + ttlMs > now;
      out.set(symbolCode, {
        closeList,
        fresh: Boolean(isDataFresh || isMissFresh),
        miss: isMissFresh,
        src,
        fetchedAt: Math.max(fetchedAt, missAt)
      });
    };
    if (state.backend === "sql") {
      const marks = wanted.map(() => "?").join(",");
      const rows = Sql_All(
        state.db,
        "SELECT symbol,bucket_ts,close,src,fetched_at FROM crypto.plutus_kline WHERE symbol IN (" + marks + ") AND (bucket_ts=0 OR bucket_ts>=?) ORDER BY symbol, bucket_ts",
        [...wanted, sinceTs]
      );
      const grouped = new Map();
      for (const row of rows) {
        const symbolCode = String(row.symbol ?? "").toUpperCase();
        let slot = grouped.get(symbolCode);
        if (!slot) {
          slot = { bars: [], src: "", fetchedAt: 0, missAt: 0 };
          grouped.set(symbolCode, slot);
        }
        const bucketTs = Number(row.bucket_ts) || 0;
        const fetchedAt = Number(row.fetched_at) || 0;
        if (bucketTs === 0) {
          slot.missAt = Math.max(slot.missAt, fetchedAt);
        } else {
          slot.bars.push({ bucket_ts: bucketTs, close: Number(row.close) });
          if (fetchedAt >= slot.fetchedAt) {
            slot.fetchedAt = fetchedAt;
            slot.src = String(row.src ?? "");
          }
        }
      }
      for (const [symbolCode, slot] of grouped) finalize(symbolCode, slot.bars, slot.src, slot.fetchedAt, slot.missAt);
      return out;
    }
    return File_Read(() => {
      const storeMap = state.file.plutus_kline || {};
      for (const symbolCode of wanted) {
        const entry = storeMap[symbolCode];
        if (!entry) continue;
        const bars = Object.entries(entry.bars || {}).map(([tsKey, close]) => ({ bucket_ts: Number(tsKey) || 0, close: Number(close) }));
        finalize(symbolCode, bars, String(entry.src ?? ""), Number(entry.fetchedAt) || 0, Number(entry.missAt) || 0);
      }
      return out;
    });
  };

  const Pl_Purge = async (options = {}) => {
    if (!Is_Domain_Writable("crypto")) return 0;
    const defaultKeepHours = Math.round(PL_Kline_Default_Ms / PL_Kline_Hour_Ms);
    const { dailyKeepDays = 60, receiptKeepDays = 30, fxKeepDays = 7, klineKeepHours = defaultKeepHours, missKeepHours = 2 } = options;
    const now = Number(options.now) || Date.now();
    const dayCutoff = new Date(now - Math.max(1, Number(dailyKeepDays) || 60) * 86400000).toISOString().slice(0, 10);
    const receiptCutoff = new Date(now - Math.max(1, Number(receiptKeepDays) || 30) * 86400000).toISOString().slice(0, 10);
    const fxCutoff = now - Math.max(1, Number(fxKeepDays) || 7) * 86400000;
    const klineCutoff = Math.floor((now - Math.max(24, Number(klineKeepHours) || defaultKeepHours) * PL_Kline_Hour_Ms) / PL_Kline_Hour_Ms) * PL_Kline_Hour_Ms;
    const missCutoff = now - Math.max(1, Number(missKeepHours) || 2) * PL_Kline_Hour_Ms;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM crypto.plutus_quote_daily WHERE day < ?", [dayCutoff]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM crypto.plutus_push_receipt WHERE day < ?", [receiptCutoff]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM crypto.plutus_fx_rate WHERE expires_at < ?", [fxCutoff]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM crypto.plutus_kline WHERE (bucket_ts > 0 AND bucket_ts < ?) OR (bucket_ts = 0 AND fetched_at < ?)", [klineCutoff, missCutoff]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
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
      for (const [key, row] of Object.entries(state.file.plutus_fx_rate)) {
        if (Number(row.expires_at) < fxCutoff) {
          delete state.file.plutus_fx_rate[key];
          removed += 1;
        }
      }
      const klineMap = state.file.plutus_kline || {};
      for (const [sym, entry] of Object.entries(klineMap)) {
        const bars = entry?.bars || {};
        for (const tsKey of Object.keys(bars)) {
          if (Number(tsKey) < klineCutoff) {
            delete bars[tsKey];
            removed += 1;
          }
        }
        if (entry && Number(entry.missAt) > 0 && Number(entry.missAt) < missCutoff) {
          entry.missAt = 0;
          removed += 1;
        }
        if (Object.keys(bars).length === 0 && !(Number(entry?.missAt) > 0)) delete klineMap[sym];
      }
      return removed;
    });
  };

  return {
    Pl_Quote_Daily_Upsert,
    Pl_Quote_Daily_List,
    Pl_Quote_Daily_Recent,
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
    Pl_Fx_Rate_Get,
    Pl_Fx_Rate_Upsert,
    PL_Kline_Upsert,
    PL_Kline_Series,
    Pl_Purge
  };
}
