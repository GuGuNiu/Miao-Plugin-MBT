import { Numeric_Or_Null } from "./Store_Schema.js";

const Push_Sub_Keys = ["push_key", "kind", "market", "target", "owner_uid", "fail_count", "enabled", "created_at"];
const Day_Ms = 86400000;

const Quote_Update_Field_List = [
  "name",
  "price",
  "prev_close",
  "open",
  "high",
  "low",
  "chg",
  "pct",
  "volume",
  "amount",
  "turnover",
  "pe",
  "pb",
  "float_cap",
  "total_cap",
  "ts",
  "src",
  "session_date"
];
const Instrument_Column_List = ["market", "code", "exch", "name", "name_en", "currency", "sector", "industry", "lot", "listed_at", "status"];
const Sector_Column_List = ["market", "name", "order_no", "color"];
const Quote_Daily_Column_List = ["market", "code", "trading_date"].concat(Quote_Update_Field_List);
const Calendar_Update_Field_List = ["is_open", "session_open", "session_close"];
const Calendar_Column_List = ["market", "trading_date"].concat(Calendar_Update_Field_List);
const Kline_Column_List = ["market", "code", "scale", "day", "open", "high", "low", "close", "volume", "fetched_at"];

const Text_Of = (value) => String(value ?? "");
const Date_Of = (value) => Text_Of(value).slice(0, 10);
const Flag_Of = (value) => (value === false || value === 0 || value === "0" ? 0 : 1);
const Marks_Of = (count) => new Array(count).fill("?").join(",");
const Insert_Sql_Of = (table, columnList) => "INSERT INTO stock." + table + "(" + columnList.join(",") + ") VALUES(" + Marks_Of(columnList.length) + ")";
const Upsert_Sql_Of = (table, columnList, keyList, updateList) =>
  Insert_Sql_Of(table, columnList) + " ON CONFLICT(" + keyList.join(",") + ") DO UPDATE SET " + updateList.map((name) => name + "=excluded." + name).join(",");
const Quote_Upsert_Sql_Of = (table, columnList, keyList, updateList) =>
  Insert_Sql_Of(table, columnList) +
  " ON CONFLICT(" +
  keyList.join(",") +
  ") DO UPDATE SET " +
  updateList
    .map((name) => (name === "name" ? "name=CASE WHEN length(trim(excluded.name))>0 THEN excluded.name ELSE " + table + ".name END" : name + "=excluded." + name))
    .join(",");

const Instrument_Insert_Sql = Insert_Sql_Of("tyche_instrument", Instrument_Column_List);
const Sector_Insert_Sql = Insert_Sql_Of("tyche_sector", Sector_Column_List);
const Quote_Daily_Upsert_Sql = Quote_Upsert_Sql_Of("tyche_quote_daily", Quote_Daily_Column_List, ["market", "code", "trading_date"], Quote_Update_Field_List);
const Calendar_Upsert_Sql = Upsert_Sql_Of("tyche_calendar", Calendar_Column_List, ["market", "trading_date"], Calendar_Update_Field_List);
const Kline_Upsert_Sql = Upsert_Sql_Of("tyche_kline", Kline_Column_List, ["market", "code", "scale", "day"], ["open", "high", "low", "close", "volume", "fetched_at"]);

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

const Instrument_Row_Of = (market, row = {}) => ({
  market,
  code: Text_Of(row.code),
  exch: Text_Of(row.exch),
  name: Text_Of(row.name),
  name_en: Text_Of(row.name_en ?? row.nameEn),
  currency: Text_Of(row.currency),
  sector: Text_Of(row.sector),
  industry: Text_Of(row.industry),
  lot: Numeric_Or_Null(row.lot),
  listed_at: Text_Of(row.listed_at ?? row.listedAt),
  status: Text_Of(row.status)
});

const Sector_Row_Of = (market, row = {}) => ({
  market,
  name: Text_Of(row.name),
  order_no: Numeric_Or_Null(row.order_no ?? row.orderNo),
  color: Text_Of(row.color)
});

const Quote_Row_Of = (market, quote = {}, sessionDate = "") => ({
  market,
  code: Text_Of(quote.code),
  name: Text_Of(quote.name),
  price: Numeric_Or_Null(quote.price),
  prev_close: Numeric_Or_Null(quote.prevClose),
  open: Numeric_Or_Null(quote.open),
  high: Numeric_Or_Null(quote.high),
  low: Numeric_Or_Null(quote.low),
  chg: Numeric_Or_Null(quote.chg),
  pct: Numeric_Or_Null(quote.pct),
  volume: Numeric_Or_Null(quote.volume),
  amount: Numeric_Or_Null(quote.amount),
  turnover: Numeric_Or_Null(quote.turnover),
  pe: Numeric_Or_Null(quote.pe),
  pb: Numeric_Or_Null(quote.pb),
  float_cap: Numeric_Or_Null(quote.floatCap),
  total_cap: Numeric_Or_Null(quote.totalCap),
  ts: Numeric_Or_Null(quote.ts) ?? Date.now(),
  src: Text_Of(quote.src),
  session_date: Text_Of(sessionDate) || Text_Of(quote.sessionDate)
});

const Calendar_Row_Of = (market, day = {}) => ({
  market,
  trading_date: Date_Of(day.tradingDate ?? day.trading_date ?? day),
  is_open: Flag_Of(day.isOpen),
  session_open: Text_Of(day.sessionOpen ?? day.session_open),
  session_close: Text_Of(day.sessionClose ?? day.session_close)
});

const Kline_Row_Of = (market, code, scale, bar = {}, fetchedAt = Date.now()) => ({
  market,
  code,
  scale,
  day: Date_Of(bar.day ?? bar.date),
  open: Numeric_Or_Null(bar.open),
  high: Numeric_Or_Null(bar.high),
  low: Numeric_Or_Null(bar.low),
  close: Numeric_Or_Null(bar.close),
  volume: Numeric_Or_Null(bar.volume),
  fetched_at: Numeric_Or_Null(fetchedAt) ?? Date.now()
});

export function Stock_Repo(ctx) {
  const { state, Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run } = ctx;

  const St_Watch_List = async (uid = null) => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return uid ? Sql_All(state.db, "SELECT * FROM stock.tyche_watch WHERE uid=? ORDER BY sort", [uid]) : Sql_All(state.db, "SELECT * FROM stock.tyche_watch ORDER BY uid, sort");
    }
    return File_Read(() => state.file.tyche_watch.filter((row) => uid === null || row.uid === uid).map((row) => ({ ...row })));
  };

  const St_Watch_Add = async (uid = "", rowList = []) => {
    if (!Is_Domain_Writable("stock")) return false;
    const rows = rowList.map((row) => Normalize_Watch_Row({ ...row, uid, added_at: row.added_at ?? row.addedAt ?? Date.now() })).filter((row) => row.market && row.code);
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const statement = conn.prepare("INSERT INTO stock.tyche_watch(uid,market,code,name,sort,added_at) VALUES(?,?,?,?,?,?) ON CONFLICT(uid,market,code) DO UPDATE SET name=excluded.name,sort=excluded.sort");
        for (const row of rows) statement.run(row.uid, row.market, row.code, row.name, row.sort, row.added_at);
      });
      return true;
    }
    return File_Write(() => {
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
        const statement = conn.prepare("DELETE FROM stock.tyche_watch WHERE uid=? AND market=? AND code=?");
        for (const key of keyList) statement.run(uid, key.market, key.code);
      });
      return true;
    }
    return File_Write(() => {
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
    return File_Read(() => state.file.tyche_watch.filter((row) => row.uid === uid).length);
  };

  const St_Watch_Has = async (uid = "", market = "", code = "") => {
    if (state.backend === "degraded") return false;
    if (state.backend === "sql") {
      return Boolean(Sql_Get(state.db, "SELECT 1 FROM stock.tyche_watch WHERE uid=? AND market=? AND code=?", [uid, market, code]));
    }
    return File_Read(() => state.file.tyche_watch.some((row) => row.uid === uid && row.market === market && row.code === code));
  };

  const St_Watch_Reset = async (uid = "") => St_Watch_Remove(uid, null);

  const St_Push_Sub_List = async (market = null) => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") {
      return market ? Sql_All(state.db, "SELECT * FROM stock.tyche_push_sub WHERE market=? ORDER BY created_at", [market]) : Sql_All(state.db, "SELECT * FROM stock.tyche_push_sub ORDER BY created_at");
    }
    return File_Read(() => state.file.tyche_push_sub.filter((row) => market === null || row.market === market).map((row) => ({ ...row })));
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
        Sql_Run(
          conn,
          "INSERT INTO stock.tyche_push_sub(" + columns + ") VALUES(" + marks + ") ON CONFLICT(push_key) DO UPDATE SET " + updates,
          Push_Sub_Keys.map((key) => row[key])
        );
      });
      return true;
    }
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Read(() => state.file.tyche_push_sub.filter((item) => item.market === market && item.enabled === 1).length);
  };

  const St_Push_Sub_Bump = async (pushKey = "") => {
    if (!Is_Domain_Writable("stock")) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "UPDATE stock.tyche_push_sub SET fail_count=fail_count+1 WHERE push_key=?", [pushKey]);
      });
      return true;
    }
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
      const key = market + "|" + target + "|" + tradingDate;
      const row = state.file.tyche_push_receipt[key];
      if (row && row.ok === 0) state.file.tyche_push_receipt[key] = { ...row, ok: nextOk, at: Date.now() };
      return true;
    });
  };

  const St_Push_Pending = async (market = "", tradingDate = "") => {
    if (state.backend === "degraded") return 0;
    if (state.backend === "sql") {
      const row = Sql_Get(
        state.db,
        "SELECT COUNT(*) AS total FROM stock.tyche_push_sub AS sub LEFT JOIN stock.tyche_push_receipt AS rec ON rec.market=sub.market AND rec.target=sub.target AND rec.trading_date=? WHERE sub.market=? AND sub.enabled=1 AND rec.target IS NULL",
        [tradingDate, market]
      );
      return Number(row?.total) || 0;
    }
    return File_Read(() => state.file.tyche_push_sub.filter((sub) => sub.market === market && sub.enabled === 1 && !state.file.tyche_push_receipt[market + "|" + sub.target + "|" + tradingDate]).length);
  };

  const St_Push_State_Get = async (market = "") => {
    if (state.backend === "degraded") return { market, last_push: "", last_fail: "", last_fail_at: 0 };
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM stock.tyche_push_state WHERE market=?", [market]);
      return row ? { ...row } : { market, last_push: "", last_fail: "", last_fail_at: 0 };
    }
    return File_Read(() => (state.file.tyche_push_state[market] ? { market, ...state.file.tyche_push_state[market] } : { market, last_push: "", last_fail: "", last_fail_at: 0 }));
  };

  const St_Push_State_Save = async (market = "", row = {}) => {
    if (!Is_Domain_Writable("stock")) return false;
    const record = { last_push: String(row.last_push ?? ""), last_fail: String(row.last_fail ?? ""), last_fail_at: Number(row.last_fail_at) || 0 };
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO stock.tyche_push_state(market,last_push,last_fail,last_fail_at) VALUES(?,?,?,?) ON CONFLICT(market) DO UPDATE SET last_push=excluded.last_push,last_fail=excluded.last_fail,last_fail_at=excluded.last_fail_at",
          [market, record.last_push, record.last_fail, record.last_fail_at]
        );
      });
      return true;
    }
    return File_Write(() => {
      state.file.tyche_push_state[market] = record;
      return true;
    });
  };

  const St_Push_Receipt_Prune = async (keepWindowMs = 30 * Day_Ms) => {
    if (!Is_Domain_Writable("stock")) return 0;
    const edge = Date.now() - keepWindowMs;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed = Number(Sql_Run(conn, "DELETE FROM stock.tyche_push_receipt WHERE at < ?", [edge]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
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

  const ST_Deck_Replace_Instruments = async (market = "", rowList = []) => {
    if (!Is_Domain_Writable("stock") || !Array.isArray(rowList) || rowList.length === 0) return false;
    const marketId = Text_Of(market);
    const records = rowList.map((row) => Instrument_Row_Of(marketId, row));
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM stock.tyche_instrument WHERE market=?", [marketId]);
        const statement = conn.prepare(Instrument_Insert_Sql);
        for (const row of records) statement.run(...Instrument_Column_List.map((col) => row[col]));
      });
      return true;
    }
    return File_Write(() => {
      const rest = (state.file.tyche_instrument || []).filter((row) => row.market !== marketId);
      state.file.tyche_instrument = rest.concat(records);
      return true;
    });
  };

  const ST_Deck_Read_Instruments = async (market = "") => {
    if (state.backend === "degraded") return [];
    const marketId = Text_Of(market);
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM stock.tyche_instrument WHERE market=?", [marketId]);
    return File_Read(() => (state.file.tyche_instrument || []).filter((row) => row.market === marketId).map((row) => ({ ...row })));
  };

  const ST_Deck_Replace_Sectors = async (market = "", rowList = []) => {
    if (!Is_Domain_Writable("stock") || !Array.isArray(rowList) || rowList.length === 0) return false;
    const marketId = Text_Of(market);
    const records = rowList.map((row) => Sector_Row_Of(marketId, row));
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "DELETE FROM stock.tyche_sector WHERE market=?", [marketId]);
        const statement = conn.prepare(Sector_Insert_Sql);
        for (const row of records) statement.run(...Sector_Column_List.map((col) => row[col]));
      });
      return true;
    }
    return File_Write(() => {
      const rest = (state.file.tyche_sector || []).filter((row) => row.market !== marketId);
      state.file.tyche_sector = rest.concat(records);
      return true;
    });
  };

  const ST_Deck_Read_Sectors = async (market = "") => {
    if (state.backend === "degraded") return [];
    const marketId = Text_Of(market);
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM stock.tyche_sector WHERE market=? ORDER BY order_no", [marketId]);
    return File_Read(() =>
      (state.file.tyche_sector || [])
        .filter((row) => row.market === marketId)
        .map((row) => ({ ...row }))
        .sort((left, right) => (Number(left.order_no) || 0) - (Number(right.order_no) || 0))
    );
  };

  const ST_Deck_Upsert_Quotes_Daily = async (market = "", quoteList = [], tradingDate = "") => {
    if (!Is_Domain_Writable("stock") || !Array.isArray(quoteList) || quoteList.length === 0) return false;
    const dayText = Date_Of(tradingDate);
    if (!dayText) return false;
    const marketId = Text_Of(market);
    const records = quoteList.map((quote) => ({ ...Quote_Row_Of(marketId, quote, dayText), trading_date: dayText }));
    if (state.backend === "sql") {
      await Tx((conn) => {
        const statement = conn.prepare(Quote_Daily_Upsert_Sql);
        for (const row of records) statement.run(...Quote_Daily_Column_List.map((col) => row[col]));
      });
      return true;
    }
    return File_Write(() => {
      if (!state.file.tyche_quote_daily || typeof state.file.tyche_quote_daily !== "object") state.file.tyche_quote_daily = {};
      for (const row of records) {
        const key = row.market + "|" + row.code + "|" + row.trading_date;
        const prev = state.file.tyche_quote_daily[key];
        const nextName = String(row.name ?? "").trim() ? row.name : prev?.name ?? "";
        state.file.tyche_quote_daily[key] = { ...row, name: nextName };
      }
      return true;
    });
  };

  const ST_Deck_Read_Quotes_Daily = async (market = "", tradingDate = "") => {
    if (state.backend === "degraded") return [];
    const marketId = Text_Of(market);
    const dayText = Date_Of(tradingDate);
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM stock.tyche_quote_daily WHERE market=? AND trading_date=?", [marketId, dayText]);
    return File_Read(() =>
      Object.values(state.file.tyche_quote_daily || {})
        .filter((row) => row.market === marketId && row.trading_date === dayText)
        .map((row) => ({ ...row }))
    );
  };

  const ST_Deck_Upsert_Calendar = async (market = "", dayList = []) => {
    if (!Is_Domain_Writable("stock") || !Array.isArray(dayList) || dayList.length === 0) return false;
    const marketId = Text_Of(market);
    const records = dayList.map((day) => Calendar_Row_Of(marketId, day)).filter((row) => row.trading_date !== "");
    if (records.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const statement = conn.prepare(Calendar_Upsert_Sql);
        for (const row of records) statement.run(...Calendar_Column_List.map((col) => row[col]));
      });
      return true;
    }
    return File_Write(() => {
      const list = Array.isArray(state.file.tyche_calendar) ? state.file.tyche_calendar : (state.file.tyche_calendar = []);
      for (const row of records) {
        const index = list.findIndex((item) => item.market === row.market && item.trading_date === row.trading_date);
        if (index >= 0) list[index] = row;
        else list.push(row);
      }
      return true;
    });
  };

  const ST_Deck_Read_Calendar = async (market = "") => {
    if (state.backend === "degraded") return [];
    const marketId = Text_Of(market);
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM stock.tyche_calendar WHERE market=? ORDER BY trading_date", [marketId]);
    return File_Read(() =>
      (state.file.tyche_calendar || [])
        .filter((row) => row.market === marketId)
        .map((row) => ({ ...row }))
        .sort((a, b) => String(a.trading_date).localeCompare(String(b.trading_date)))
    );
  };

  const ST_Deck_Kline_Upsert = async (market = "", code = "", scale = 0, barList = [], fetchedAt = Date.now()) => {
    if (!Is_Domain_Writable("stock") || !Array.isArray(barList) || barList.length === 0) return false;
    const marketId = Text_Of(market);
    const codeText = Text_Of(code);
    const scaleNumber = Numeric_Or_Null(scale) ?? 0;
    if (!marketId || !codeText || scaleNumber <= 0) return false;
    const records = barList.map((bar) => Kline_Row_Of(marketId, codeText, scaleNumber, bar, fetchedAt)).filter((row) => row.day && row.close !== null);
    if (records.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const statement = conn.prepare(Kline_Upsert_Sql);
        for (const row of records) statement.run(...Kline_Column_List.map((col) => row[col]));
      });
      return true;
    }
    return File_Write(() => {
      const storeMap = (state.file.tyche_kline = state.file.tyche_kline && typeof state.file.tyche_kline === "object" ? state.file.tyche_kline : {});
      for (const row of records) storeMap[row.market + "|" + row.code + "|" + row.scale + "|" + row.day] = row;
      return true;
    });
  };

  const ST_Deck_Kline_List = async (market = "", code = "", scale = 0, limit = 30) => {
    if (state.backend === "degraded") return [];
    const count = Math.max(1, Math.min(2000, Math.round(Number(limit) || 30)));
    const marketId = Text_Of(market);
    const codeText = Text_Of(code);
    const scaleNumber = Numeric_Or_Null(scale) ?? 0;
    if (state.backend === "sql") {
      const rows = Sql_All(state.db, "SELECT * FROM stock.tyche_kline WHERE market=? AND code=? AND scale=? ORDER BY day DESC LIMIT ?", [marketId, codeText, scaleNumber, count]);
      return rows
        .map((row) => ({ day: row.day, open: row.open, high: row.high, low: row.low, close: row.close, volume: row.volume }))
        .sort((left, right) => left.day.localeCompare(right.day));
    }
    return File_Read(() =>
      Object.values(state.file.tyche_kline || {})
        .filter((row) => row.market === marketId && row.code === codeText && Number(row.scale) === scaleNumber)
        .sort((left, right) => String(right.day).localeCompare(String(left.day)))
        .slice(0, count)
        .map((row) => ({ day: row.day, open: row.open, high: row.high, low: row.low, close: row.close, volume: row.volume }))
        .sort((left, right) => left.day.localeCompare(right.day))
    );
  };

  const ST_Deck_Purge = async (options = {}) => {
    if (!Is_Domain_Writable("stock")) return 0;
    const now = Number(options.now) || Date.now();
    const { klineKeepDays = 1095, quoteDailyKeepDays = 60, calendarKeepYears = 2, receiptKeepDays = 30 } = options;
    const cutoffText = (spanMs) => new Date(now - spanMs).toISOString().slice(0, 10);
    const klineEdge = cutoffText((Numeric_Or_Null(klineKeepDays) ?? 1095) * Day_Ms);
    const quoteDailyEdge = cutoffText((Numeric_Or_Null(quoteDailyKeepDays) ?? 60) * Day_Ms);
    const calendarEdge = cutoffText((Numeric_Or_Null(calendarKeepYears) ?? 2) * 365 * Day_Ms);
    const receiptEdge = now - (Numeric_Or_Null(receiptKeepDays) ?? 30) * Day_Ms;
    if (state.backend === "sql") {
      let removed = 0;
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM stock.tyche_kline WHERE day < ?", [klineEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM stock.tyche_quote_daily WHERE trading_date < ?", [quoteDailyEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM stock.tyche_calendar WHERE trading_date < ?", [calendarEdge]).changes) || 0;
        if (options.includeReceipts !== false) {
          removed += Number(Sql_Run(conn, "DELETE FROM stock.tyche_push_receipt WHERE at < ?", [receiptEdge]).changes) || 0;
        }
      });
      return removed;
    }
    return File_Write(() => {
      let removed = 0;
      for (const [entryKey, row] of Object.entries(state.file.tyche_kline || {})) {
        if (String(row?.day ?? "") < klineEdge) {
          delete state.file.tyche_kline[entryKey];
          removed += 1;
        }
      }
      for (const [entryKey, row] of Object.entries(state.file.tyche_quote_daily || {})) {
        if (String(row?.trading_date ?? "") < quoteDailyEdge) {
          delete state.file.tyche_quote_daily[entryKey];
          removed += 1;
        }
      }
      const beforeCalendarCount = (state.file.tyche_calendar || []).length;
      state.file.tyche_calendar = (state.file.tyche_calendar || []).filter((row) => String(row?.trading_date ?? "") >= calendarEdge);
      removed += beforeCalendarCount - state.file.tyche_calendar.length;
      if (options.includeReceipts !== false) {
        for (const [entryKey, row] of Object.entries(state.file.tyche_push_receipt || {})) {
          if ((row?.at ?? 0) < receiptEdge) {
            delete state.file.tyche_push_receipt[entryKey];
            removed += 1;
          }
        }
      }
      return removed;
    });
  };

  return {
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
    ST_Deck_Replace_Instruments,
    ST_Deck_Read_Instruments,
    ST_Deck_Replace_Sectors,
    ST_Deck_Read_Sectors,
    ST_Deck_Upsert_Quotes_Daily,
    ST_Deck_Read_Quotes_Daily,
    ST_Deck_Upsert_Calendar,
    ST_Deck_Read_Calendar,
    ST_Deck_Kline_Upsert,
    ST_Deck_Kline_List,
    ST_Deck_Purge
  };
}
