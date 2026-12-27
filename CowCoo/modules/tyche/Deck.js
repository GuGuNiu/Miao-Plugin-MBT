const Schema_Version = 4;
const Table_Prefix = "tyche_";
const Meta_Schema_Key = "schema_version";
const Meta_Build_Key = "last_build";
const Insert_Chunk_Size = 500;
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
const Calendar_Update_Field_List = ["is_open", "session_open", "session_close"];
const Instrument_Column_List = ["market", "code", "exch", "name", "name_en", "currency", "sector", "industry", "lot", "listed_at", "status"];
const Sector_Column_List = ["market", "name", "order_no", "color"];
const Quote_Daily_Column_List = ["market", "code", "trading_date"].concat(Quote_Update_Field_List);
const Calendar_Column_List = ["market", "trading_date"].concat(Calendar_Update_Field_List);
const Kline_Column_List = ["market", "code", "scale", "day", "open", "high", "low", "close", "volume", "fetched_at"];
const Instrument_Table = Table_Prefix + "instrument";
const Sector_Table = Table_Prefix + "sector";
const Quote_Daily_Table = Table_Prefix + "quote_daily";
const Calendar_Table = Table_Prefix + "calendar";
const Kline_Table = Table_Prefix + "kline";
const Cache_Meta_Table = Table_Prefix + "cache_meta";
const Quote_Data_Ddl = "name TEXT NOT NULL DEFAULT '',price REAL,prev_close REAL,open REAL,high REAL,low REAL,chg REAL,pct REAL,volume REAL,amount REAL,turnover REAL,pe REAL,pb REAL,float_cap REAL,total_cap REAL,ts INTEGER,src TEXT,session_date TEXT";
const Drop_Ddl_List = [
  "DROP TABLE IF EXISTS " + Quote_Daily_Table,
  "DROP TABLE IF EXISTS " + Calendar_Table,
  "DROP TABLE IF EXISTS " + Sector_Table,
  "DROP TABLE IF EXISTS " + Instrument_Table,
  "DROP TABLE IF EXISTS " + Cache_Meta_Table,
  "DROP TABLE IF EXISTS " + Kline_Table,
  "DROP TABLE IF EXISTS " + Table_Prefix + "quote",
  "DROP TABLE IF EXISTS " + Table_Prefix + "layout",
  "DROP TABLE IF EXISTS " + Kline_Table + "_v2"
];
const Schema_Ddl_List = [
  "CREATE TABLE IF NOT EXISTS " + Instrument_Table + "(market TEXT NOT NULL,code TEXT NOT NULL,exch TEXT,name TEXT,name_en TEXT,currency TEXT,sector TEXT,industry TEXT,lot INTEGER,listed_at TEXT,status TEXT,PRIMARY KEY(market, code))",
  "CREATE TABLE IF NOT EXISTS " + Sector_Table + "(market TEXT NOT NULL,name TEXT NOT NULL,order_no INTEGER,color TEXT,PRIMARY KEY(market, name))",
  "CREATE TABLE IF NOT EXISTS " + Quote_Daily_Table + "(market TEXT NOT NULL,code TEXT NOT NULL,trading_date TEXT NOT NULL," + Quote_Data_Ddl + ",PRIMARY KEY(market, code, trading_date))",
  "CREATE INDEX IF NOT EXISTS " + Quote_Daily_Table + "_market_date ON " + Quote_Daily_Table + "(market, trading_date)",
  "CREATE INDEX IF NOT EXISTS " + Quote_Daily_Table + "_date ON " + Quote_Daily_Table + "(trading_date)",
  "CREATE TABLE IF NOT EXISTS " + Calendar_Table + "(market TEXT NOT NULL,trading_date TEXT NOT NULL,is_open INTEGER,session_open TEXT,session_close TEXT,PRIMARY KEY(market, trading_date))",
  "CREATE INDEX IF NOT EXISTS " + Calendar_Table + "_date ON " + Calendar_Table + "(trading_date)",
  "CREATE TABLE IF NOT EXISTS " + Kline_Table + "(market TEXT NOT NULL,code TEXT NOT NULL,scale INTEGER NOT NULL,day TEXT NOT NULL,open REAL,high REAL,low REAL,close REAL,volume REAL,fetched_at INTEGER NOT NULL,PRIMARY KEY(market, code, scale, day))",
  "CREATE INDEX IF NOT EXISTS " + Kline_Table + "_day ON " + Kline_Table + "(day)",
  "CREATE TABLE IF NOT EXISTS " + Cache_Meta_Table + "(key TEXT PRIMARY KEY,value TEXT)"
];
const Marks_Of = (count) => new Array(count).fill("?").join(",");
const Insert_Sql_Of = (table, columnList) => "INSERT INTO " + table + "(" + columnList.join(",") + ") VALUES(" + Marks_Of(columnList.length) + ")";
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
const Instrument_Insert_Sql = Insert_Sql_Of(Instrument_Table, Instrument_Column_List);
const Sector_Insert_Sql = Insert_Sql_Of(Sector_Table, Sector_Column_List);
const Quote_Daily_Upsert_Sql = Quote_Upsert_Sql_Of(Quote_Daily_Table, Quote_Daily_Column_List, ["market", "code", "trading_date"], Quote_Update_Field_List);
const Calendar_Upsert_Sql = Upsert_Sql_Of(Calendar_Table, Calendar_Column_List, ["market", "trading_date"], Calendar_Update_Field_List);
const Kline_Upsert_Sql = Upsert_Sql_Of(Kline_Table, Kline_Column_List, ["market", "code", "scale", "day"], ["open", "high", "low", "close", "volume", "fetched_at"]);
const Meta_Upsert_Sql = Upsert_Sql_Of(Cache_Meta_Table, ["key", "value"], ["key"], ["value"]);
const Instrument_Delete_Sql = "DELETE FROM " + Instrument_Table + " WHERE market=?";
const Sector_Delete_Sql = "DELETE FROM " + Sector_Table + " WHERE market=?";
const Instrument_Read_Sql = "SELECT * FROM " + Instrument_Table + " WHERE market=?";
const Sector_Read_Order_Sql = "SELECT * FROM " + Sector_Table + " WHERE market=? ORDER BY order_no";
const Quote_Daily_Read_Sql = "SELECT * FROM " + Quote_Daily_Table + " WHERE market=? AND trading_date=?";
const Calendar_Read_Order_Sql = "SELECT * FROM " + Calendar_Table + " WHERE market=? ORDER BY trading_date";
const Quote_Daily_Purge_Sql = "DELETE FROM " + Quote_Daily_Table + " WHERE trading_date < ?";
const Calendar_Purge_Sql = "DELETE FROM " + Calendar_Table + " WHERE trading_date < ?";
const Kline_Read_Sql = "SELECT * FROM " + Kline_Table + " WHERE market=? AND code=? AND scale=? ORDER BY day DESC LIMIT ?";
const Kline_Purge_Sql = "DELETE FROM " + Kline_Table + " WHERE day < ?";

const Numeric_Or_Null = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

const Text_Or_Empty = (value) => String(value ?? "");
const Date_Text_Of = (value) => Text_Or_Empty(value).slice(0, 10);
const Flag_Of = (value) => (value === false || value === 0 || value === "0" ? 0 : 1);
const Chunk_List = (list, size) => {
  const out = [];
  for (let index = 0; index < list.length; index += size) out.push(list.slice(index, index + size));
  return out;
};

const Instrument_Row_Of = (market, row = {}) => ({
  market,
  code: Text_Or_Empty(row.code),
  exch: Text_Or_Empty(row.exch),
  name: Text_Or_Empty(row.name),
  name_en: Text_Or_Empty(row.name_en ?? row.nameEn),
  currency: Text_Or_Empty(row.currency),
  sector: Text_Or_Empty(row.sector),
  industry: Text_Or_Empty(row.industry),
  lot: Numeric_Or_Null(row.lot),
  listed_at: Text_Or_Empty(row.listed_at ?? row.listedAt),
  status: Text_Or_Empty(row.status)
});

const Sector_Row_Of = (market, row = {}) => ({
  market,
  name: Text_Or_Empty(row.name),
  order_no: Numeric_Or_Null(row.order_no ?? row.orderNo),
  color: Text_Or_Empty(row.color)
});

const Quote_Row_Of = (market, quote = {}, sessionDate = "") => ({
  market,
  code: Text_Or_Empty(quote.code),
  name: Text_Or_Empty(quote.name),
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
  src: Text_Or_Empty(quote.src),
  session_date: Text_Or_Empty(sessionDate) || Text_Or_Empty(quote.sessionDate)
});

const Calendar_Row_Of = (market, day = {}) => ({
  market,
  trading_date: Date_Text_Of(day.tradingDate ?? day.trading_date ?? day),
  is_open: Flag_Of(day.isOpen),
  session_open: Text_Or_Empty(day.sessionOpen ?? day.session_open),
  session_close: Text_Or_Empty(day.sessionClose ?? day.session_close)
});

const Kline_Row_Of = (market, code, scale, bar = {}, fetchedAt = Date.now()) => ({
  market,
  code,
  scale,
  day: Date_Text_Of(bar.day ?? bar.date),
  open: Numeric_Or_Null(bar.open),
  high: Numeric_Or_Null(bar.high),
  low: Numeric_Or_Null(bar.low),
  close: Numeric_Or_Null(bar.close),
  volume: Numeric_Or_Null(bar.volume),
  fetched_at: Numeric_Or_Null(fetchedAt) ?? Date.now()
});

const Values_Of = (columnList, row) => columnList.map((name) => row[name]);

const Meta_Set = (conn, key, value) => {
  conn.prepare(Meta_Upsert_Sql).run(Text_Or_Empty(key), Text_Or_Empty(value));
};

const Touch_Build = (conn) => {
  Meta_Set(conn, Meta_Build_Key, String(Date.now()));
};

export class Deck {
  constructor(options = {}) {
    const { Store = null, mode = "auto", Hades = null } = options;
    this._Store = Store;
    this._Mode_Requested = String(mode ?? "auto").toLowerCase();
    this._Hades = Hades;
    this._Opening = null;
    this.Mode = "mem";
  }

  get isReady() {
    return this.Mode === "db";
  }

  get filePath() {
    return this._Store?.Path ?? "";
  }

  async Ensure() {
    if (this.isReady) return this;
    if (this._Mode_Requested === "off") return this;
    if (!this._Opening) {
      this._Opening = this.Open().finally(() => {
        this._Opening = null;
      });
    }
    await this._Opening;
    return this;
  }

  async Open() {
    if (this._Mode_Requested === "off" || !this._Store) {
      this.Mode = "mem";
      return this;
    }
    try {
      await this._Store.Open();
      if (this._Store.Backend !== "sql") {
        this.Mode = "mem";
        return this;
      }
      await this.Ensure_Tables();
      this.Mode = "db";
      return this;
    } catch (err) {
      this.Mode = "mem";
      const reason = err?.message ?? err;
      if (this._Mode_Requested === "db") this._Hades?.E?.("行情数据库不可用: " + reason);
      return this;
    }
  }

  async Ensure_Tables() {
    const store = this._Store;
    if (typeof store?.Tx !== "function") return false;
    await store.Tx((conn) => {
      if (!conn) return false;
      let current = 0;
      try {
        const row = conn.prepare("SELECT value FROM " + Cache_Meta_Table + " WHERE key=?").get(Meta_Schema_Key);
        current = Number(row?.value) || 0;
      } catch {
        current = 0;
      }
      if (current > Schema_Version) {
        throw new Error(`行情库版本过高 (${current} > ${Schema_Version})`);
      }
      if (current < 2) {
        for (const ddl of Drop_Ddl_List) conn.exec(ddl);
        for (const ddl of Schema_Ddl_List) conn.exec(ddl);
        Meta_Set(conn, Meta_Schema_Key, String(Schema_Version));
        Touch_Build(conn);
      } else if (current === 2) {
        this.Migrate_V2_To_V3(conn);
        for (const ddl of Schema_Ddl_List) conn.exec(ddl);
        Meta_Set(conn, Meta_Schema_Key, String(Schema_Version));
        Touch_Build(conn);
      } else if (current < Schema_Version) {
        for (const ddl of Schema_Ddl_List) conn.exec(ddl);
        Meta_Set(conn, Meta_Schema_Key, String(Schema_Version));
        Touch_Build(conn);
      }
      return true;
    });
    return true;
  }

  Migrate_V2_To_V3(conn) {
    const oldName = Kline_Table + "_v2";
    let isOldPresent = false;
    try {
      const row = conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(Kline_Table);
      isOldPresent = Boolean(row?.name);
    } catch {
      isOldPresent = false;
    }
    const columnNameList = isOldPresent ? conn.prepare("PRAGMA table_info(" + Kline_Table + ")").all().map((row) => row.name) : [];
    const isLegacyShape = isOldPresent && !columnNameList.includes("day");
    if (isLegacyShape) {
      conn.exec("DROP TABLE IF EXISTS " + oldName);
      conn.exec("ALTER TABLE " + Kline_Table + " RENAME TO " + oldName);
    }
    conn.exec("DROP TABLE IF EXISTS " + Table_Prefix + "quote");
    conn.exec("DROP TABLE IF EXISTS " + Table_Prefix + "layout");
    conn.exec("CREATE TABLE IF NOT EXISTS " + Kline_Table + "(market TEXT NOT NULL,code TEXT NOT NULL,scale INTEGER NOT NULL,day TEXT NOT NULL,open REAL,high REAL,low REAL,close REAL,volume REAL,fetched_at INTEGER NOT NULL,PRIMARY KEY(market, code, scale, day))");
    conn.exec("CREATE INDEX IF NOT EXISTS " + Kline_Table + "_day ON " + Kline_Table + "(day)");
    if (!isLegacyShape) return;
    const statement = conn.prepare("INSERT INTO " + Kline_Table + "(" + Kline_Column_List.join(",") + ") VALUES(" + Marks_Of(Kline_Column_List.length) + ") ON CONFLICT(market,code,scale,day) DO UPDATE SET open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume,fetched_at=excluded.fetched_at");
    const rows = conn.prepare("SELECT * FROM " + oldName).all();
    for (const row of rows) {
      let barList = [];
      try {
        barList = JSON.parse(String(row.payload ?? "[]"));
      } catch {
        barList = [];
      }
      if (!Array.isArray(barList)) continue;
      const market = Text_Or_Empty(row.market);
      const code = Text_Or_Empty(row.code);
      const scale = Numeric_Or_Null(row.scale) ?? 0;
      const fetchedAt = Numeric_Or_Null(row.fetched_at) ?? Date.now();
      for (const bar of barList) {
        const record = Kline_Row_Of(market, code, scale, bar, fetchedAt);
        if (!record.day || record.close === null) continue;
        statement.run(...Values_Of(Kline_Column_List, record));
      }
    }
    conn.exec("DROP TABLE " + oldName);
  }

  Conn_Or_Null() {
    if (!this.isReady) return null;
    return this._Store?.Conn ?? null;
  }

  async Run_Tx(taskFn) {
    if (!this.isReady) return false;
    const store = this._Store;
    if (typeof store?.Tx !== "function") return false;
    try {
      const value = await store.Tx((conn) => {
        if (!conn) return false;
        return taskFn(conn);
      });
      return value === true;
    } catch (err) {
      this._Hades?.D?.("行情数据写入失败: " + (err?.message ?? err));
      return false;
    }
  }

  async Read_Rows(sql, paramList = []) {
    const conn = this.Conn_Or_Null();
    if (!conn) return [];
    try {
      return conn.prepare(sql).all(...paramList);
    } catch (err) {
      this._Hades?.D?.("行情数据读取失败: " + (err?.message ?? err));
      return [];
    }
  }

  async Read_Row(sql, paramList = []) {
    const conn = this.Conn_Or_Null();
    if (!conn) return null;
    try {
      return conn.prepare(sql).get(...paramList) ?? null;
    } catch (err) {
      this._Hades?.D?.("行情数据读取失败: " + (err?.message ?? err));
      return null;
    }
  }

  async Replace_Instruments(market, rowList = []) {
    if (!this.isReady || !Array.isArray(rowList) || rowList.length === 0) return false;
    if (typeof this._Store?.ST_Deck_Replace_Instruments === "function") {
      return await this._Store.ST_Deck_Replace_Instruments(market, rowList);
    }
    const marketId = Text_Or_Empty(market);
    const recordList = rowList.map((row) => Instrument_Row_Of(marketId, row));
    return this.Run_Tx((conn) => {
      conn.prepare(Instrument_Delete_Sql).run(marketId);
      const statement = conn.prepare(Instrument_Insert_Sql);
      for (const chunk of Chunk_List(recordList, Insert_Chunk_Size)) {
        for (const row of chunk) statement.run(...Values_Of(Instrument_Column_List, row));
      }
      return true;
    });
  }

  async Read_Instruments(market) {
    if (this.isReady && typeof this._Store?.ST_Deck_Read_Instruments === "function") {
      return await this._Store.ST_Deck_Read_Instruments(market);
    }
    return this.Read_Rows(Instrument_Read_Sql, [Text_Or_Empty(market)]);
  }

  async Replace_Sectors(market, rowList = []) {
    if (!this.isReady || !Array.isArray(rowList) || rowList.length === 0) return false;
    if (typeof this._Store?.ST_Deck_Replace_Sectors === "function") {
      return await this._Store.ST_Deck_Replace_Sectors(market, rowList);
    }
    const marketId = Text_Or_Empty(market);
    const recordList = rowList.map((row) => Sector_Row_Of(marketId, row));
    return this.Run_Tx((conn) => {
      conn.prepare(Sector_Delete_Sql).run(marketId);
      const statement = conn.prepare(Sector_Insert_Sql);
      for (const chunk of Chunk_List(recordList, Insert_Chunk_Size)) {
        for (const row of chunk) statement.run(...Values_Of(Sector_Column_List, row));
      }
      return true;
    });
  }

  async Read_Sectors(market) {
    if (this.isReady && typeof this._Store?.ST_Deck_Read_Sectors === "function") {
      return await this._Store.ST_Deck_Read_Sectors(market);
    }
    return this.Read_Rows(Sector_Read_Order_Sql, [Text_Or_Empty(market)]);
  }

  async Upsert_Quotes_Daily(market, quoteList = [], tradingDate = "") {
    if (!this.isReady || !Array.isArray(quoteList) || quoteList.length === 0) return false;
    if (typeof this._Store?.ST_Deck_Upsert_Quotes_Daily === "function") {
      return await this._Store.ST_Deck_Upsert_Quotes_Daily(market, quoteList, tradingDate);
    }
    const dayText = Date_Text_Of(tradingDate);
    if (!dayText) return false;
    const marketId = Text_Or_Empty(market);
    const recordList = quoteList.map((quote) => ({ ...Quote_Row_Of(marketId, quote, dayText), trading_date: dayText }));
    return this.Run_Tx((conn) => {
      const statement = conn.prepare(Quote_Daily_Upsert_Sql);
      for (const row of recordList) statement.run(...Values_Of(Quote_Daily_Column_List, row));
      return true;
    });
  }

  async Read_Quotes_Daily(market, tradingDate) {
    if (this.isReady && typeof this._Store?.ST_Deck_Read_Quotes_Daily === "function") {
      return await this._Store.ST_Deck_Read_Quotes_Daily(market, tradingDate);
    }
    return this.Read_Rows(Quote_Daily_Read_Sql, [Text_Or_Empty(market), Date_Text_Of(tradingDate)]);
  }

  async Upsert_Calendar(market, dayList = []) {
    if (!this.isReady || !Array.isArray(dayList) || dayList.length === 0) return false;
    if (typeof this._Store?.ST_Deck_Upsert_Calendar === "function") {
      return await this._Store.ST_Deck_Upsert_Calendar(market, dayList);
    }
    const marketId = Text_Or_Empty(market);
    const recordList = dayList.map((day) => Calendar_Row_Of(marketId, day)).filter((row) => row.trading_date !== "");
    if (recordList.length === 0) return false;
    return this.Run_Tx((conn) => {
      const statement = conn.prepare(Calendar_Upsert_Sql);
      for (const chunk of Chunk_List(recordList, Insert_Chunk_Size)) {
        for (const row of chunk) statement.run(...Values_Of(Calendar_Column_List, row));
      }
      return true;
    });
  }

  async Read_Calendar(market) {
    if (this.isReady && typeof this._Store?.ST_Deck_Read_Calendar === "function") {
      return await this._Store.ST_Deck_Read_Calendar(market);
    }
    return this.Read_Rows(Calendar_Read_Order_Sql, [Text_Or_Empty(market)]);
  }

  async Kline_Upsert(market, code, scale, barList = [], fetchedAt = Date.now()) {
    if (!this.isReady || !Array.isArray(barList) || barList.length === 0) return false;
    if (typeof this._Store?.ST_Deck_Kline_Upsert === "function") {
      return await this._Store.ST_Deck_Kline_Upsert(market, code, scale, barList, fetchedAt);
    }
    const marketId = Text_Or_Empty(market);
    const codeText = Text_Or_Empty(code);
    const scaleNumber = Numeric_Or_Null(scale) ?? 0;
    if (!marketId || !codeText || scaleNumber <= 0) return false;
    const recordList = barList.map((bar) => Kline_Row_Of(marketId, codeText, scaleNumber, bar, fetchedAt)).filter((row) => row.day && row.close !== null);
    if (recordList.length === 0) return false;
    return this.Run_Tx((conn) => {
      const statement = conn.prepare(Kline_Upsert_Sql);
      for (const row of recordList) statement.run(...Values_Of(Kline_Column_List, row));
      return true;
    });
  }

  async Kline_List(market, code, scale, limit = 30) {
    if (this.isReady && typeof this._Store?.ST_Deck_Kline_List === "function") {
      return await this._Store.ST_Deck_Kline_List(market, code, scale, limit);
    }
    const count = Math.max(1, Math.min(2000, Math.round(Number(limit) || 30)));
    const rows = await this.Read_Rows(Kline_Read_Sql, [Text_Or_Empty(market), Text_Or_Empty(code), Numeric_Or_Null(scale) ?? 0, count]);
    return rows
      .map((row) => ({ day: row.day, open: row.open, high: row.high, low: row.low, close: row.close, volume: row.volume }))
      .sort((left, right) => left.day.localeCompare(right.day));
  }

  async Purge(options = {}) {
    if (!this.isReady) return false;
    if (typeof this._Store?.ST_Deck_Purge === "function") {
      await this._Store.ST_Deck_Purge({ ...options, includeReceipts: false });
      return true;
    }
    const { klineKeepDays = 1095, quoteDailyKeepDays = 60, calendarKeepYears = 2 } = options;
    const now = Date.now();
    const cutoffText = (spanMs) => new Date(now - spanMs).toISOString().slice(0, 10);
    const klineEdge = cutoffText((Numeric_Or_Null(klineKeepDays) ?? 1095) * Day_Ms);
    const quoteDailyEdge = cutoffText((Numeric_Or_Null(quoteDailyKeepDays) ?? 60) * Day_Ms);
    const calendarEdge = cutoffText((Numeric_Or_Null(calendarKeepYears) ?? 2) * 365 * Day_Ms);
    return this.Run_Tx((conn) => {
      conn.prepare(Kline_Purge_Sql).run(klineEdge);
      conn.prepare(Quote_Daily_Purge_Sql).run(quoteDailyEdge);
      conn.prepare(Calendar_Purge_Sql).run(calendarEdge);
      return true;
    });
  }

  async Checkpoint() {
    return Boolean(this._Store?.Checkpoint?.());
  }

  async Close() {
    this.Mode = "mem";
    return true;
  }
}

export { Schema_Version, Table_Prefix, Quote_Update_Field_List };

export default { Deck, Schema_Version };
