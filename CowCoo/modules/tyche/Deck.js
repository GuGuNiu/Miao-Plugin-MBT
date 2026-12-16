const Schema_Version = 2;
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
const Quote_Column_List = ["market", "code"].concat(Quote_Update_Field_List);
const Quote_Daily_Column_List = ["market", "code", "trading_date"].concat(Quote_Update_Field_List);
const Calendar_Column_List = ["market", "trading_date"].concat(Calendar_Update_Field_List);
const Layout_Column_List = ["cache_key", "market", "universe", "size_by", "top_n", "trading_date", "layout", "built_at"];
const Instrument_Table = Table_Prefix + "instrument";
const Sector_Table = Table_Prefix + "sector";
const Quote_Table = Table_Prefix + "quote";
const Quote_Daily_Table = Table_Prefix + "quote_daily";
const Layout_Table = Table_Prefix + "layout";
const Calendar_Table = Table_Prefix + "calendar";
const Kline_Table = Table_Prefix + "kline";
const Meta_Table = Table_Prefix + "cache_meta";
const Quote_Data_Ddl = "name TEXT NOT NULL DEFAULT '',price REAL,prev_close REAL,open REAL,high REAL,low REAL,chg REAL,pct REAL,volume REAL,amount REAL,turnover REAL,pe REAL,pb REAL,float_cap REAL,total_cap REAL,ts INTEGER,src TEXT,session_date TEXT";
const Drop_Ddl_List = [
  "DROP TABLE IF EXISTS " + Layout_Table,
  "DROP TABLE IF EXISTS " + Quote_Daily_Table,
  "DROP TABLE IF EXISTS " + Quote_Table,
  "DROP TABLE IF EXISTS " + Calendar_Table,
  "DROP TABLE IF EXISTS " + Sector_Table,
  "DROP TABLE IF EXISTS " + Instrument_Table,
  "DROP TABLE IF EXISTS " + Meta_Table
];
const Schema_Ddl_List = [
  "CREATE TABLE IF NOT EXISTS " + Instrument_Table + "(market TEXT NOT NULL,code TEXT NOT NULL,exch TEXT,name TEXT,name_en TEXT,currency TEXT,sector TEXT,industry TEXT,lot INTEGER,listed_at TEXT,status TEXT,PRIMARY KEY(market, code))",
  "CREATE TABLE IF NOT EXISTS " + Sector_Table + "(market TEXT NOT NULL,name TEXT NOT NULL,order_no INTEGER,color TEXT,PRIMARY KEY(market, name))",
  "CREATE TABLE IF NOT EXISTS " + Quote_Table + "(market TEXT NOT NULL,code TEXT NOT NULL," + Quote_Data_Ddl + ",PRIMARY KEY(market, code))",
  "CREATE TABLE IF NOT EXISTS " + Quote_Daily_Table + "(market TEXT NOT NULL,code TEXT NOT NULL,trading_date TEXT NOT NULL," + Quote_Data_Ddl + ",PRIMARY KEY(market, code, trading_date))",
  "CREATE TABLE IF NOT EXISTS " + Layout_Table + "(cache_key TEXT PRIMARY KEY,market TEXT,universe TEXT,size_by TEXT,top_n INTEGER,trading_date TEXT,layout TEXT,built_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS " + Layout_Table + "_built_at ON " + Layout_Table + "(built_at)",
  "CREATE TABLE IF NOT EXISTS " + Calendar_Table + "(market TEXT NOT NULL,trading_date TEXT NOT NULL,is_open INTEGER,session_open TEXT,session_close TEXT,PRIMARY KEY(market, trading_date))",
  "CREATE TABLE IF NOT EXISTS " + Kline_Table + "(market TEXT NOT NULL,code TEXT NOT NULL,scale INTEGER NOT NULL,payload TEXT NOT NULL,fetched_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,PRIMARY KEY(market, code, scale))",
  "CREATE INDEX IF NOT EXISTS " + Kline_Table + "_expires_at ON " + Kline_Table + "(expires_at)",
  "CREATE TABLE IF NOT EXISTS " + Meta_Table + "(key TEXT PRIMARY KEY,value TEXT)"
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
const Quote_Upsert_Sql = Quote_Upsert_Sql_Of(Quote_Table, Quote_Column_List, ["market", "code"], Quote_Update_Field_List);
const Quote_Daily_Upsert_Sql = Quote_Upsert_Sql_Of(Quote_Daily_Table, Quote_Daily_Column_List, ["market", "code", "trading_date"], Quote_Update_Field_List);
const Calendar_Upsert_Sql = Upsert_Sql_Of(Calendar_Table, Calendar_Column_List, ["market", "trading_date"], Calendar_Update_Field_List);
const Layout_Upsert_Sql = Upsert_Sql_Of(Layout_Table, Layout_Column_List, ["cache_key"], ["market", "universe", "size_by", "top_n", "trading_date", "layout", "built_at"]);
const Meta_Upsert_Sql = Upsert_Sql_Of(Meta_Table, ["key", "value"], ["key"], ["value"]);
const Instrument_Delete_Sql = "DELETE FROM " + Instrument_Table + " WHERE market=?";
const Sector_Delete_Sql = "DELETE FROM " + Sector_Table + " WHERE market=?";
const Instrument_Read_Sql = "SELECT * FROM " + Instrument_Table + " WHERE market=?";
const Sector_Read_Order_Sql = "SELECT * FROM " + Sector_Table + " WHERE market=? ORDER BY order_no";
const Quote_Read_Sql = "SELECT * FROM " + Quote_Table + " WHERE market=?";
const Quote_Read_Code_Sql = "SELECT * FROM " + Quote_Table + " WHERE market=? AND code IN(";
const Quote_Daily_Read_Sql = "SELECT * FROM " + Quote_Daily_Table + " WHERE market=? AND trading_date=?";
const Calendar_Read_Order_Sql = "SELECT * FROM " + Calendar_Table + " WHERE market=? ORDER BY trading_date";
const Layout_Read_Sql = "SELECT layout FROM " + Layout_Table + " WHERE cache_key=?";
const Layout_Purge_Sql = "DELETE FROM " + Layout_Table + " WHERE built_at < ?";
const Quote_Daily_Purge_Sql = "DELETE FROM " + Quote_Daily_Table + " WHERE trading_date < ?";
const Calendar_Purge_Sql = "DELETE FROM " + Calendar_Table + " WHERE trading_date < ?";
const Kline_Column_List = ["market", "code", "scale", "payload", "fetched_at", "expires_at"];
const Kline_Upsert_Sql = Upsert_Sql_Of(Kline_Table, Kline_Column_List, ["market", "code", "scale"], ["payload", "fetched_at", "expires_at"]);
const Kline_Read_Sql = "SELECT * FROM " + Kline_Table + " WHERE market=? AND code=? AND scale=?";
const Kline_Purge_Sql = "DELETE FROM " + Kline_Table + " WHERE expires_at <= ?";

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
        const row = conn.prepare("SELECT value FROM " + Meta_Table + " WHERE key=?").get(Meta_Schema_Key);
        current = Number(row?.value) || 0;
      } catch {
        current = 0;
      }
      if (current > Schema_Version) {
        throw new Error(`行情库版本过高 (${current} > ${Schema_Version})`);
      }
      if (current !== Schema_Version) {
        for (const ddl of Drop_Ddl_List) conn.exec(ddl);
        for (const ddl of Schema_Ddl_List) conn.exec(ddl);
        Meta_Set(conn, Meta_Schema_Key, String(Schema_Version));
      } else {
        for (const ddl of Schema_Ddl_List) conn.exec(ddl);
      }
      Touch_Build(conn);
      return true;
    });
    return true;
  }

  Conn_Or_Null() {
    if (!this.isReady) return null;
    const conn = this._Store?.Conn ?? null;
    return conn ?? null;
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
    const marketId = Text_Or_Empty(market);
    const recordList = rowList.map((row) => Instrument_Row_Of(marketId, row));
    return this.Run_Tx((conn) => {
      conn.prepare(Instrument_Delete_Sql).run(marketId);
      const statement = conn.prepare(Instrument_Insert_Sql);
      for (const chunk of Chunk_List(recordList, Insert_Chunk_Size)) {
        for (const row of chunk) statement.run(...Values_Of(Instrument_Column_List, row));
      }
      Touch_Build(conn);
      return true;
    });
  }

  async Read_Instruments(market) {
    return this.Read_Rows(Instrument_Read_Sql, [Text_Or_Empty(market)]);
  }

  async Replace_Sectors(market, rowList = []) {
    if (!this.isReady || !Array.isArray(rowList) || rowList.length === 0) return false;
    const marketId = Text_Or_Empty(market);
    const recordList = rowList.map((row) => Sector_Row_Of(marketId, row));
    return this.Run_Tx((conn) => {
      conn.prepare(Sector_Delete_Sql).run(marketId);
      const statement = conn.prepare(Sector_Insert_Sql);
      for (const chunk of Chunk_List(recordList, Insert_Chunk_Size)) {
        for (const row of chunk) statement.run(...Values_Of(Sector_Column_List, row));
      }
      Touch_Build(conn);
      return true;
    });
  }

  async Read_Sectors(market) {
    return this.Read_Rows(Sector_Read_Order_Sql, [Text_Or_Empty(market)]);
  }

  async Upsert_Quotes(market, quoteList = [], sessionDate = "") {
    if (!this.isReady || !Array.isArray(quoteList) || quoteList.length === 0) return false;
    const marketId = Text_Or_Empty(market);
    const recordList = quoteList.map((quote) => Quote_Row_Of(marketId, quote, sessionDate));
    return this.Run_Tx((conn) => {
      const statement = conn.prepare(Quote_Upsert_Sql);
      for (const row of recordList) statement.run(...Values_Of(Quote_Column_List, row));
      Touch_Build(conn);
      return true;
    });
  }

  async Upsert_Quotes_Daily(market, quoteList = [], tradingDate = "") {
    if (!this.isReady || !Array.isArray(quoteList) || quoteList.length === 0) return false;
    const dayText = Date_Text_Of(tradingDate);
    if (!dayText) return false;
    const marketId = Text_Or_Empty(market);
    const recordList = quoteList.map((quote) => ({ ...Quote_Row_Of(marketId, quote, dayText), trading_date: dayText }));
    return this.Run_Tx((conn) => {
      const statement = conn.prepare(Quote_Daily_Upsert_Sql);
      for (const row of recordList) statement.run(...Values_Of(Quote_Daily_Column_List, row));
      Touch_Build(conn);
      return true;
    });
  }

  async Read_Quotes(market, codeList = null) {
    const marketId = Text_Or_Empty(market);
    if (codeList === null || codeList === undefined) return this.Read_Rows(Quote_Read_Sql, [marketId]);
    const keys = Array.isArray(codeList) ? codeList.map((code) => Text_Or_Empty(code)).filter((code) => code !== "") : [];
    if (keys.length === 0) return [];
    const rowList = [];
    for (const chunk of Chunk_List(keys, 400)) {
      const partList = await this.Read_Rows(Quote_Read_Code_Sql + Marks_Of(chunk.length) + ")", [marketId, ...chunk]);
      for (const row of partList) rowList.push(row);
    }
    return rowList;
  }

  async Read_Quotes_Daily(market, tradingDate) {
    return this.Read_Rows(Quote_Daily_Read_Sql, [Text_Or_Empty(market), Date_Text_Of(tradingDate)]);
  }

  async Upsert_Calendar(market, dayList = []) {
    if (!this.isReady || !Array.isArray(dayList) || dayList.length === 0) return false;
    const marketId = Text_Or_Empty(market);
    const recordList = dayList.map((day) => Calendar_Row_Of(marketId, day)).filter((row) => row.trading_date !== "");
    if (recordList.length === 0) return false;
    return this.Run_Tx((conn) => {
      const statement = conn.prepare(Calendar_Upsert_Sql);
      for (const chunk of Chunk_List(recordList, Insert_Chunk_Size)) {
        for (const row of chunk) statement.run(...Values_Of(Calendar_Column_List, row));
      }
      Touch_Build(conn);
      return true;
    });
  }

  async Read_Calendar(market) {
    return this.Read_Rows(Calendar_Read_Order_Sql, [Text_Or_Empty(market)]);
  }

  async Kline_Put(market, code, scale, barList = [], fetchedAt = Date.now(), expiresAt = 0) {
    if (!this.isReady || !Array.isArray(barList) || barList.length === 0) return false;
    const row = {
      market: Text_Or_Empty(market),
      code: Text_Or_Empty(code),
      scale: Numeric_Or_Null(scale) ?? 0,
      payload: JSON.stringify(barList),
      fetched_at: Numeric_Or_Null(fetchedAt) ?? Date.now(),
      expires_at: Numeric_Or_Null(expiresAt) ?? 0
    };
    if (!row.market || !row.code || row.expires_at <= 0) return false;
    return this.Run_Tx((conn) => {
      conn.prepare(Kline_Upsert_Sql).run(...Values_Of(Kline_Column_List, row));
      return true;
    });
  }

  async Kline_Get(market, code, scale, now = Date.now()) {
    const row = await this.Read_Row(Kline_Read_Sql, [Text_Or_Empty(market), Text_Or_Empty(code), Numeric_Or_Null(scale) ?? 0]);
    if (!row || (Number(row.expires_at) || 0) <= now) return null;
    try {
      const barList = JSON.parse(row.payload);
      return Array.isArray(barList) ? { barList, fetchedAt: Number(row.fetched_at) || 0, expiresAt: Number(row.expires_at) || 0 } : null;
    } catch {
      return null;
    }
  }

  async Kline_Purge(now = Date.now()) {
    if (!this.isReady) return false;
    return this.Run_Tx((conn) => {
      conn.prepare(Kline_Purge_Sql).run(Numeric_Or_Null(now) ?? Date.now());
      return true;
    });
  }

  async Layout_Get(cacheKey) {
    const row = await this.Read_Row(Layout_Read_Sql, [Text_Or_Empty(cacheKey)]);
    return row?.layout ?? null;
  }

  async Layout_Put(cacheKey, payload = {}) {
    if (!this.isReady) return false;
    const row = {
      cache_key: Text_Or_Empty(cacheKey),
      market: Text_Or_Empty(payload.market),
      universe: Text_Or_Empty(payload.universe),
      size_by: Text_Or_Empty(payload.sizeBy),
      top_n: Numeric_Or_Null(payload.topN) ?? 0,
      trading_date: Text_Or_Empty(payload.tradingDate),
      layout: Text_Or_Empty(payload.layout),
      built_at: Date.now()
    };
    return this.Run_Tx((conn) => {
      conn.prepare(Layout_Upsert_Sql).run(...Values_Of(Layout_Column_List, row));
      Touch_Build(conn);
      return true;
    });
  }

  async Purge(options = {}) {
    if (!this.isReady) return false;
    const { layoutKeepDays = 7, quoteDailyKeepDays = 60, calendarKeepYears = 2 } = options;
    const now = Date.now();
    const cutoffText = (spanMs) => new Date(now - spanMs).toISOString().slice(0, 10);
    const layoutEdge = now - (Numeric_Or_Null(layoutKeepDays) ?? 7) * Day_Ms;
    const quoteDailyEdge = cutoffText((Numeric_Or_Null(quoteDailyKeepDays) ?? 60) * Day_Ms);
    const calendarEdge = cutoffText((Numeric_Or_Null(calendarKeepYears) ?? 2) * 365 * Day_Ms);
    return this.Run_Tx((conn) => {
      conn.prepare(Layout_Purge_Sql).run(layoutEdge);
      conn.prepare(Quote_Daily_Purge_Sql).run(quoteDailyEdge);
      conn.prepare(Calendar_Purge_Sql).run(calendarEdge);
      conn.prepare(Kline_Purge_Sql).run(now);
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
