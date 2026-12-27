export function Fund_Repo(ctx) {
  const { state, Tx, File_Read, File_Write, Is_Domain_Writable, Sql_All, Sql_Get, Sql_Run, Numeric_Or_Null } = ctx;

  const FD_Text = (value, fallback = "") => String(value ?? fallback);
  const FD_Num = (value, fallback = 0) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
  };
  const FD_Num_Or_Null = Numeric_Or_Null;

  const FD_Nav_Row = (code, row = {}, source = "", fetchedAt = 0) => ({
    code: FD_Text(code),
    nav_date: FD_Text(row.date ?? row.nav_date ?? row.navDate).slice(0, 10),
    nav: FD_Num_Or_Null(row.nav),
    acc_nav: FD_Num_Or_Null(row.accNav ?? row.acc_nav),
    daily_pct: FD_Num_Or_Null(row.dailyPct ?? row.daily_pct),
    source: FD_Text(source || row.source),
    fetched_at: FD_Num(fetchedAt || row.fetched_at || row.fetchedAt, Date.now())
  });

  const FD_Nav_Upsert = async (code = "", rows = [], meta = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(code);
    if (!key || !Array.isArray(rows)) return false;
    const recordList = rows.map((row) => FD_Nav_Row(key, row, meta.source, meta.fetched_at ?? meta.fetchedAt)).filter((row) => row.nav_date && row.nav !== null);
    if (recordList.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const statement = conn.prepare("INSERT INTO fund.kairos_nav(code,nav_date,nav,acc_nav,daily_pct,source,fetched_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code,nav_date) DO UPDATE SET nav=excluded.nav,acc_nav=excluded.acc_nav,daily_pct=excluded.daily_pct,source=excluded.source,fetched_at=excluded.fetched_at");
        for (const row of recordList) statement.run(row.code, row.nav_date, row.nav, row.acc_nav, row.daily_pct, row.source, row.fetched_at);
      });
      return true;
    }
    return File_Write(() => {
      const list = Array.isArray(state.file.kairos_nav) ? state.file.kairos_nav : [];
      for (const row of recordList) {
        const index = list.findIndex((item) => item.code === row.code && item.nav_date === row.nav_date);
        if (index >= 0) list[index] = row;
        else list.push(row);
      }
      state.file.kairos_nav = list;
      return true;
    });
  };

  const FD_Nav_Range = async (code = "", fromDate = "", toDate = "") => {
    const key = FD_Text(code);
    if (!key || state.backend === "degraded") return [];
    const start = FD_Text(fromDate);
    const end = FD_Text(toDate);
    if (state.backend === "sql") {
      const rows = end
        ? Sql_All(state.db, "SELECT * FROM fund.kairos_nav WHERE code=? AND nav_date>=? AND nav_date<=? ORDER BY nav_date", [key, start, end])
        : Sql_All(state.db, "SELECT * FROM fund.kairos_nav WHERE code=? AND nav_date>=? ORDER BY nav_date", [key, start]);
      return rows.map((row) => ({ date: row.nav_date, nav: row.nav, accNav: row.acc_nav, dailyPct: row.daily_pct }));
    }
    return File_Read(() =>
      (Array.isArray(state.file.kairos_nav) ? state.file.kairos_nav : [])
        .filter((row) => row.code === key && row.nav_date >= start && (!end || row.nav_date <= end))
        .sort((left, right) => left.nav_date.localeCompare(right.nav_date))
        .map((row) => ({ date: row.nav_date, nav: row.nav, accNav: row.acc_nav, dailyPct: row.daily_pct }))
    );
  };

  const FD_Profile_Get = async (code = "", options = {}) => {
    const key = FD_Text(code);
    if (!key || state.backend === "degraded") return null;
    const minExpiresAt = options?.onlyFresh ? Number(options.now) || Date.now() : 0;
    if (state.backend === "sql") {
      const row = minExpiresAt > 0
        ? Sql_Get(state.db, "SELECT * FROM fund.kairos_profile WHERE code=? AND expires_at>?", [key, minExpiresAt])
        : Sql_Get(state.db, "SELECT * FROM fund.kairos_profile WHERE code=?", [key]);
      if (!row) return null;
      const managerRows = Sql_All(state.db, "SELECT * FROM fund.kairos_manager WHERE code=? ORDER BY ord", [key]);
      const profitRows = managerRows.length > 0 ? Sql_All(state.db, "SELECT * FROM fund.kairos_manager_profit WHERE code=? ORDER BY manager_ord, ord", [key]) : [];
      const performanceRow = Sql_Get(state.db, "SELECT * FROM fund.kairos_performance WHERE code=?", [key]);
      const performanceRows = performanceRow ? Sql_All(state.db, "SELECT * FROM fund.kairos_performance_item WHERE code=? ORDER BY ord", [key]) : [];
      const allocationRow = Sql_Get(state.db, "SELECT * FROM fund.kairos_allocation WHERE code=?", [key]);
      const trendRows = Sql_All(state.db, "SELECT * FROM fund.kairos_scale_trend WHERE code=? ORDER BY ord", [key]);
      const rankRows = Sql_All(state.db, "SELECT * FROM fund.kairos_rank WHERE code=? ORDER BY ord", [key]);
      return {
        code: row.code,
        name: row.name,
        type: row.type,
        company: row.company,
        managerName: row.manager_name,
        sourceRate: row.source_rate,
        rate: row.rate,
        return1m: row.return_1m,
        return3m: row.return_3m,
        return6m: row.return_6m,
        return1y: row.return_1y,
        sharesPosition: row.shares_position,
        manager: managerRows.map((item) => ({
          id: item.manager_id,
          name: item.name,
          avatarUrl: item.avatar_url,
          star: item.star,
          workTime: item.work_time,
          fundSize: item.fund_size,
          profit: profitRows.filter((profit) => profit.manager_ord === item.ord).map((profit) => ({ name: profit.name, y: profit.value }))
        })),
        performance: performanceRow ? { avr: performanceRow.avr, categories: performanceRows.map((item) => item.label), data: performanceRows.map((item) => item.value) } : null,
        allocation: allocationRow ? { stockPct: allocationRow.stock_pct, bondPct: allocationRow.bond_pct, cashPct: allocationRow.cash_pct, netAsset: allocationRow.net_asset } : null,
        scaleTrend: trendRows.length > 0 ? { categories: trendRows.map((item) => item.label), series: trendRows.map((item) => ({ y: item.value })) } : null,
        ranks: rankRows.map((item) => ({ title: item.title, pct: item.pct, rank: item.rank, total: item.total, quartile: item.quartile })),
        source: row.source,
        fetched_at: row.fetched_at,
        expires_at: row.expires_at
      };
    }
    return File_Read(() => {
      const record = state.file.kairos_profile[key];
      if (!record) return null;
      if (minExpiresAt > 0 && FD_Num(record.expires_at) <= minExpiresAt) return null;
      return { ...record };
    });
  };

  const Profile_Child_Delete_Sql = [
    "DELETE FROM fund.kairos_manager WHERE code=?",
    "DELETE FROM fund.kairos_manager_profit WHERE code=?",
    "DELETE FROM fund.kairos_performance WHERE code=?",
    "DELETE FROM fund.kairos_performance_item WHERE code=?",
    "DELETE FROM fund.kairos_allocation WHERE code=?",
    "DELETE FROM fund.kairos_scale_trend WHERE code=?",
    "DELETE FROM fund.kairos_rank WHERE code=?"
  ];

  const FD_Profile_Save = async (code = "", profile = {}, meta = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(code);
    if (!key || !profile || typeof profile !== "object") return false;
    const data = profile;
    const managerList = Array.isArray(data.manager) ? data.manager : [];
    const lead = managerList[0] ?? null;
    const fetchedAt = FD_Num(meta.fetched_at ?? meta.fetchedAt, Date.now());
    const expiresAt = FD_Num(meta.expires_at ?? meta.expiresAt);
    const source = FD_Text(meta.source);
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(
          conn,
          "INSERT INTO fund.kairos_profile(code,name,type,company,manager_name,source_rate,rate,return_1m,return_3m,return_6m,return_1y,shares_position,source,fetched_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET name=excluded.name,type=excluded.type,company=excluded.company,manager_name=excluded.manager_name,source_rate=excluded.source_rate,rate=excluded.rate,return_1m=excluded.return_1m,return_3m=excluded.return_3m,return_6m=excluded.return_6m,return_1y=excluded.return_1y,shares_position=excluded.shares_position,source=excluded.source,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at",
          [key, FD_Text(data.name), FD_Text(data.type), FD_Text(data.company), FD_Text(data.managerName || lead?.name), FD_Text(data.sourceRate), FD_Text(data.rate), FD_Text(data.return1m), FD_Text(data.return3m), FD_Text(data.return6m), FD_Text(data.return1y), FD_Num_Or_Null(data.sharesPosition), source, fetchedAt, expiresAt]
        );
        for (const sql of Profile_Child_Delete_Sql) Sql_Run(conn, sql, [key]);
        if (managerList.length > 0) {
          const managerStatement = conn.prepare("INSERT INTO fund.kairos_manager(code,ord,name,avatar_url,star,work_time,fund_size,manager_id) VALUES(?,?,?,?,?,?,?,?)");
          const profitStatement = conn.prepare("INSERT INTO fund.kairos_manager_profit(code,manager_ord,ord,name,value) VALUES(?,?,?,?,?)");
          managerList.forEach((item, managerOrd) => {
            const avatarUrl = FD_Text(item.avatarUrl);
            const storedAvatar = /^(https?:)?\/\//i.test(avatarUrl) ? avatarUrl : "";
            managerStatement.run(key, managerOrd, FD_Text(item.name), storedAvatar, Math.max(0, Math.min(5, Math.round(Number(item.star) || 0))), FD_Text(item.workTime), FD_Text(item.fundSize), FD_Text(item.id));
            const profitList = Array.isArray(item.profit) ? item.profit : [];
            profitList.forEach((profit, profitOrd) => profitStatement.run(key, managerOrd, profitOrd, FD_Text(profit.name), FD_Num_Or_Null(profit.y)));
          });
        }
        if (data.performance && typeof data.performance === "object") {
          const categories = Array.isArray(data.performance.categories) ? data.performance.categories : [];
          const values = Array.isArray(data.performance.data) ? data.performance.data : [];
          Sql_Run(conn, "INSERT INTO fund.kairos_performance(code,avr) VALUES(?,?)", [key, FD_Num_Or_Null(data.performance.avr)]);
          if (categories.length > 0) {
            const itemStatement = conn.prepare("INSERT INTO fund.kairos_performance_item(code,ord,label,value) VALUES(?,?,?,?)");
            categories.forEach((label, ord) => itemStatement.run(key, ord, FD_Text(label), FD_Num_Or_Null(values[ord])));
          }
        }
        if (data.allocation && typeof data.allocation === "object") {
          Sql_Run(conn, "INSERT INTO fund.kairos_allocation(code,stock_pct,bond_pct,cash_pct,net_asset) VALUES(?,?,?,?,?)", [key, FD_Num_Or_Null(data.allocation.stockPct), FD_Num_Or_Null(data.allocation.bondPct), FD_Num_Or_Null(data.allocation.cashPct), FD_Num_Or_Null(data.allocation.netAsset)]);
        }
        if (data.scaleTrend && typeof data.scaleTrend === "object") {
          const categories = Array.isArray(data.scaleTrend.categories) ? data.scaleTrend.categories : [];
          const series = Array.isArray(data.scaleTrend.series) ? data.scaleTrend.series : [];
          if (series.length > 0) {
            const trendStatement = conn.prepare("INSERT INTO fund.kairos_scale_trend(code,ord,label,value) VALUES(?,?,?,?)");
            series.forEach((item, ord) => trendStatement.run(key, ord, FD_Text(categories[ord]), FD_Num_Or_Null(item?.y)));
          }
        }
        const ranks = Array.isArray(data.ranks) ? data.ranks : [];
        if (ranks.length > 0) {
          const rankStatement = conn.prepare("INSERT INTO fund.kairos_rank(code,ord,title,pct,rank,total,quartile) VALUES(?,?,?,?,?,?,?)");
          ranks.forEach((item, ord) => rankStatement.run(key, ord, FD_Text(item.title), FD_Text(item.pct), FD_Num_Or_Null(item.rank), FD_Num_Or_Null(item.total), FD_Text(item.quartile)));
        }
      });
      return true;
    }
    return File_Write(() => {
      state.file.kairos_profile[key] = { ...data, code: key, source, fetched_at: fetchedAt, expires_at: expiresAt };
      return true;
    });
  };

  const FD_Avatar_Get = async (managerId = "") => {
    const key = FD_Text(managerId);
    if (!key || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM fund.kairos_avatar WHERE manager_id=?", [key]);
      if (!row) return null;
      return {
        managerId: row.manager_id,
        url: FD_Text(row.url),
        mime: FD_Text(row.mime),
        bytes: row.bytes ? Buffer.from(row.bytes) : Buffer.alloc(0),
        fetchedAt: FD_Num(row.fetched_at),
        expiresAt: FD_Num(row.expires_at)
      };
    }
    return File_Read(() => {
      const record = state.file.kairos_avatar?.[key];
      if (!record) return null;
      return {
        managerId: key,
        url: FD_Text(record.url),
        mime: FD_Text(record.mime),
        bytes: Buffer.from(FD_Text(record.data), "base64"),
        fetchedAt: FD_Num(record.fetched_at),
        expiresAt: FD_Num(record.expires_at)
      };
    });
  };

  const FD_Avatar_Save = async (managerId = "", row = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(managerId);
    if (!key) return false;
    const bytes = Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes ?? []);
    if (bytes.length === 0) return false;
    const record = {
      manager_id: key,
      url: FD_Text(row.url),
      mime: FD_Text(row.mime),
      bytes,
      fetched_at: FD_Num(row.fetched_at ?? row.fetchedAt, Date.now()),
      expires_at: FD_Num(row.expires_at ?? row.expiresAt)
    };
    if (state.backend === "sql") {
      await Tx((conn) => Sql_Run(conn, "INSERT INTO fund.kairos_avatar(manager_id,url,mime,bytes,fetched_at,expires_at) VALUES(?,?,?,?,?,?) ON CONFLICT(manager_id) DO UPDATE SET url=excluded.url,mime=excluded.mime,bytes=excluded.bytes,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at", [record.manager_id, record.url, record.mime, record.bytes, record.fetched_at, record.expires_at]));
      return true;
    }
    return File_Write(() => {
      if (!state.file.kairos_avatar || typeof state.file.kairos_avatar !== "object") state.file.kairos_avatar = {};
      state.file.kairos_avatar[key] = { url: record.url, mime: record.mime, data: record.bytes.toString("base64"), fetched_at: record.fetched_at, expires_at: record.expires_at };
      return true;
    });
  };

  const FD_Avatar_Due_List = async (now = Date.now(), limit = 20) => {
    if (state.backend === "degraded") return [];
    const at = FD_Num(now, Date.now());
    const max = Math.max(1, Math.min(200, FD_Num(limit, 20)));
    if (state.backend === "sql") {
      return Sql_All(state.db, "SELECT a.manager_id, a.url FROM fund.kairos_avatar a JOIN fund.kairos_manager m ON m.manager_id = a.manager_id WHERE a.expires_at <= ? AND a.manager_id <> '' GROUP BY a.manager_id ORDER BY MIN(a.expires_at) ASC LIMIT ?", [at, max]).map((row) => ({ managerId: row.manager_id, url: row.url }));
    }
    return File_Read(() => {
      const referenced = new Set();
      for (const record of Object.values(state.file.kairos_profile)) {
        for (const item of Array.isArray(record?.manager) ? record.manager : []) if (item?.id) referenced.add(String(item.id));
      }
      return Object.entries(state.file.kairos_avatar ?? {})
        .filter(([key, row]) => referenced.has(key) && FD_Num(row?.expires_at) <= at)
        .sort((left, right) => FD_Num(left[1]?.expires_at) - FD_Num(right[1]?.expires_at))
        .slice(0, max)
        .map(([key, row]) => ({ managerId: key, url: FD_Text(row?.url) }));
    });
  };

  const FD_Avatar_Prune = async (now = Date.now(), retainDays = 30) => {
    if (!Is_Domain_Writable("fund")) return 0;
    const at = FD_Num(now, Date.now());
    const edge = at - FD_Num(retainDays, 30) * 86400000;
    if (state.backend === "sql") {
      const referenced = new Set(Sql_All(state.db, "SELECT DISTINCT manager_id FROM fund.kairos_manager WHERE manager_id <> ''").map((row) => row.manager_id));
      const rowList = Sql_All(state.db, "SELECT manager_id FROM fund.kairos_avatar WHERE fetched_at < ?", [edge]);
      let removed = 0;
      await Tx((conn) => {
        for (const row of rowList) {
          if (referenced.has(row.manager_id)) continue;
          removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_avatar WHERE manager_id=?", [row.manager_id]).changes) || 0;
        }
      });
      return removed;
    }
    return File_Write(() => {
      const referenced = new Set();
      for (const record of Object.values(state.file.kairos_profile)) {
        for (const item of Array.isArray(record?.manager) ? record.manager : []) if (item?.id) referenced.add(String(item.id));
      }
      let removed = 0;
      for (const [key, row] of Object.entries(state.file.kairos_avatar ?? {})) {
        if (referenced.has(key)) continue;
        if (FD_Num(row?.fetched_at) >= edge) continue;
        delete state.file.kairos_avatar[key];
        removed += 1;
      }
      return removed;
    });
  };

  const FD_Disclosure_Get = async (code = "", kind = "") => {
    const key = FD_Text(code);
    const kindKey = FD_Text(kind);
    if (!key || !kindKey || state.backend === "degraded") return null;
    if (state.backend === "sql") {
      const row = Sql_Get(state.db, "SELECT * FROM fund.kairos_disclosure_state WHERE code=? AND kind=?", [key, kindKey]);
      if (!row) return null;
      const report = row.report_date;
      const rows = kindKey === "holdings"
        ? Sql_All(state.db, "SELECT * FROM fund.kairos_holding WHERE code=? AND report_date=? ORDER BY ord", [key, report]).map((item) => ({ "股票代码": item.stock_code, "股票名称": item.stock_name, "占净值比例": item.nav_pct, "持股数": item.shares, "持仓市值": item.market_value }))
        : kindKey === "scale"
          ? Sql_All(state.db, "SELECT * FROM fund.kairos_scale WHERE code=? AND report_date=? ORDER BY ord", [key, report]).map((item) => ({ "日期": item.period_date || item.report_date, "期间申购": item.period_purchase, "期间赎回": item.period_redemption, "期末总份额": item.total_shares, "期末净资产": item.net_assets }))
          : Sql_All(state.db, "SELECT * FROM fund.kairos_holder WHERE code=? AND report_date=? ORDER BY ord", [key, report]).map((item) => ({ "公告日期": item.announce_date, "机构持有比例": item.institution_pct, "个人持有比例": item.individual_pct, "内部持有比例": item.internal_pct, "总份额": item.total_shares }));
      return { rows, report_date: row.report_date, source: row.source, fetched_at: row.fetched_at, expires_at: row.expires_at };
    }
    return File_Read(() => {
      const record = state.file.kairos_disclosure[key + "|" + kindKey];
      return record ? { ...record, rows: Array.isArray(record.rows) ? record.rows.map((item) => ({ ...item })) : [] } : null;
    });
  };

  const FD_Disclosure_Save = async (code = "", kind = "", reportDate = "", rows = [], meta = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(code);
    const kindKey = FD_Text(kind);
    if (!key || !kindKey) return false;
    const list = Array.isArray(rows) ? rows : Array.isArray(rows?.rows) ? rows.rows : [];
    const report = FD_Text(reportDate);
    const source = FD_Text(meta.source);
    const fetchedAt = FD_Num(meta.fetched_at ?? meta.fetchedAt, Date.now());
    const expiresAt = FD_Num(meta.expires_at ?? meta.expiresAt);
    if (state.backend === "sql") {
      await Tx((conn) => {
        Sql_Run(conn, "INSERT INTO fund.kairos_disclosure_state(code,kind,report_date,source,fetched_at,expires_at) VALUES(?,?,?,?,?,?) ON CONFLICT(code,kind) DO UPDATE SET report_date=excluded.report_date,source=excluded.source,fetched_at=excluded.fetched_at,expires_at=excluded.expires_at", [key, kindKey, report, source, fetchedAt, expiresAt]);
        if (kindKey === "holdings") {
          Sql_Run(conn, "DELETE FROM fund.kairos_holding WHERE code=?", [key]);
          if (list.length > 0) {
            const statement = conn.prepare("INSERT INTO fund.kairos_holding(code,report_date,ord,stock_code,stock_name,nav_pct,shares,market_value) VALUES(?,?,?,?,?,?,?,?)");
            list.forEach((item, ord) => statement.run(key, report, ord, FD_Text(item["股票代码"] ?? item.stockCode), FD_Text(item["股票名称"] ?? item.stockName), FD_Text(item["占净值比例"] ?? item.navPct), FD_Text(item["持股数"] ?? item.shares), FD_Text(item["持仓市值"] ?? item.marketValue)));
          }
        } else if (kindKey === "scale") {
          Sql_Run(conn, "DELETE FROM fund.kairos_scale WHERE code=?", [key]);
          if (list.length > 0) {
            const statement = conn.prepare("INSERT INTO fund.kairos_scale(code,report_date,ord,period_date,period_purchase,period_redemption,total_shares,net_assets) VALUES(?,?,?,?,?,?,?,?)");
            list.forEach((item, ord) => statement.run(key, report, ord, FD_Text(item["日期"] ?? item.periodDate ?? report), FD_Text(item["期间申购"] ?? item.periodPurchase), FD_Text(item["期间赎回"] ?? item.periodRedemption), FD_Text(item["期末总份额"] ?? item.totalShares), FD_Text(item["期末净资产"] ?? item.netAssets)));
          }
        } else {
          Sql_Run(conn, "DELETE FROM fund.kairos_holder WHERE code=?", [key]);
          if (list.length > 0) {
            const statement = conn.prepare("INSERT INTO fund.kairos_holder(code,report_date,ord,announce_date,institution_pct,individual_pct,internal_pct,total_shares) VALUES(?,?,?,?,?,?,?,?)");
            list.forEach((item, ord) => statement.run(key, report, ord, FD_Text(item["公告日期"] ?? item.announceDate), FD_Text(item["机构持有比例"] ?? item.institutionPct), FD_Text(item["个人持有比例"] ?? item.individualPct), FD_Text(item["内部持有比例"] ?? item.internalPct), FD_Text(item["总份额"] ?? item.totalShares)));
          }
        }
      });
      return true;
    }
    return File_Write(() => {
      state.file.kairos_disclosure[key + "|" + kindKey] = { report_date: report, source, fetched_at: fetchedAt, expires_at: expiresAt, rows: list.map((item) => ({ ...item })) };
      return true;
    });
  };

  const FD_Watch_List = async (uid = "") => {
    const key = FD_Text(uid);
    if (!key || state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM fund.kairos_watch WHERE uid=? ORDER BY sort, added_at", [key]);
    return File_Read(() => state.file.kairos_watch.filter((row) => row.uid === key).sort((left, right) => FD_Num(left.sort) - FD_Num(right.sort) || FD_Num(left.added_at) - FD_Num(right.added_at)).map((row) => ({ ...row, group_name: FD_Text(row.group_name), note: FD_Text(row.note) })));
  };

  const FD_Watch_Add = async (uid = "", rowList = []) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(uid);
    const rows = (Array.isArray(rowList) ? rowList : [])
      .map((row) => ({
        uid: key,
        code: FD_Text(row.code),
        name: FD_Text(row.name),
        sort: FD_Num(row.sort),
        added_at: FD_Num(row.added_at ?? row.addedAt, Date.now()),
        group_name: row.group_name === undefined || row.group_name === null ? null : FD_Text(row.group_name),
        note: row.note === undefined || row.note === null ? null : FD_Text(row.note)
      }))
      .filter((row) => row.uid && /^\d{6}$/.test(row.code));
    if (rows.length === 0) return false;
    if (state.backend === "sql") {
      await Tx((conn) => {
        const statement = conn.prepare(
          "INSERT INTO fund.kairos_watch(uid,code,name,sort,added_at,group_name,note) VALUES(?,?,?,?,?,COALESCE(?, ''),COALESCE(?, '')) ON CONFLICT(uid,code) DO UPDATE SET name=excluded.name,sort=excluded.sort,group_name=COALESCE(?, kairos_watch.group_name),note=COALESCE(?, kairos_watch.note)"
        );
        for (const row of rows) statement.run(row.uid, row.code, row.name, row.sort, row.added_at, row.group_name, row.note, row.group_name, row.note);
      });
      return true;
    }
    return File_Write(() => {
      for (const row of rows) {
        const index = state.file.kairos_watch.findIndex((item) => item.uid === row.uid && item.code === row.code);
        if (index >= 0) {
          const previous = state.file.kairos_watch[index];
          state.file.kairos_watch[index] = {
            ...previous,
            ...row,
            group_name: row.group_name === null ? FD_Text(previous.group_name) : row.group_name,
            note: row.note === null ? FD_Text(previous.note) : row.note
          };
        } else {
          state.file.kairos_watch.push({ ...row, group_name: row.group_name ?? "", note: row.note ?? "" });
        }
      }
      return true;
    });
  };

  const FD_Watch_Update = async (uid = "", code = "", patch = {}) => {
    if (!Is_Domain_Writable("fund")) return false;
    const key = FD_Text(uid);
    const codeText = FD_Text(code);
    if (!key || !codeText) return false;
    const hasGroup = Object.prototype.hasOwnProperty.call(patch ?? {}, "group_name") && patch.group_name !== undefined;
    const hasNote = Object.prototype.hasOwnProperty.call(patch ?? {}, "note") && patch.note !== undefined;
    if (!hasGroup && !hasNote) return false;
    const groupValue = hasGroup ? FD_Text(patch.group_name) : "";
    const noteValue = hasNote ? FD_Text(patch.note) : "";
    if (state.backend === "sql") {
      let changed = false;
      await Tx((conn) => {
        const setList = [];
        const paramList = [];
        if (hasGroup) {
          setList.push("group_name=?");
          paramList.push(groupValue);
        }
        if (hasNote) {
          setList.push("note=?");
          paramList.push(noteValue);
        }
        paramList.push(key, codeText);
        const result = Sql_Run(conn, "UPDATE fund.kairos_watch SET " + setList.join(",") + " WHERE uid=? AND code=?", paramList);
        changed = Number(result?.changes) > 0;
      });
      return changed;
    }
    return File_Write(() => {
      const row = state.file.kairos_watch.find((item) => item.uid === key && item.code === codeText);
      if (!row) return false;
      if (hasGroup) row.group_name = groupValue;
      if (hasNote) row.note = noteValue;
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
        const statement = conn.prepare("DELETE FROM fund.kairos_watch WHERE uid=? AND code=?");
        for (const code of codes) statement.run(key, code);
      });
      return true;
    }
    return File_Write(() => {
      state.file.kairos_watch = state.file.kairos_watch.filter((row) => row.uid !== key || (!removeAll && !codes.includes(row.code)));
      return true;
    });
  };

  const FD_Watch_Count = async (uid = "") => {
    const key = FD_Text(uid);
    if (!key || state.backend === "degraded") return 0;
    if (state.backend === "sql") return FD_Num(Sql_Get(state.db, "SELECT COUNT(*) AS total FROM fund.kairos_watch WHERE uid=?", [key])?.total);
    return File_Read(() => state.file.kairos_watch.filter((row) => row.uid === key).length);
  };

  const FD_Push_Sub_List = async () => {
    if (state.backend === "degraded") return [];
    if (state.backend === "sql") return Sql_All(state.db, "SELECT * FROM fund.kairos_push_sub ORDER BY created_at");
    return File_Read(() => state.file.kairos_push_sub.map((row) => ({ ...row })));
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Write(() => {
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
    return File_Read(() => ({ slot: key, last_push: "", last_fail: "", last_fail_at: 0, ...(state.file.kairos_push_state[key] ?? {}) }));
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
    return File_Write(() => {
      state.file.kairos_push_state[key] = record;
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
    return File_Write(() => {
      state.file.kairos_audit.push(record);
      return true;
    });
  };

  const FD_Prune = async (options = {}) => {
    if (!Is_Domain_Writable("fund")) return 0;
    const now = FD_Num(options.now, Date.now());
    const receiptEdge = now - FD_Num(options.receiptDays, 30) * 86400000;
    const auditEdge = now - FD_Num(options.auditDays, 180) * 86400000;
    const sourceEdge = now - FD_Num(options.sourceDays, 30) * 86400000;
    const navEdge = now - FD_Num(options.navDays, 1095) * 86400000;
    const profileEdge = now - FD_Num(options.profileDays, 7) * 86400000;
    const avatarEdge = now - FD_Num(options.avatarDays, 30) * 86400000;
    const disclosureEdge = now - FD_Num(options.disclosureDays, 14) * 86400000;
    const navDate = new Date(navEdge).toISOString().slice(0, 10);
    const navMax = Math.max(1, FD_Num(options.navCodeMax, 100));
    let removed = 0;
    if (state.backend === "sql") {
      await Tx((conn) => {
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_push_receipt WHERE at < ?", [receiptEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_audit WHERE at < ?", [auditEdge]).changes) || 0;
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_source_health WHERE updated_at < ?", [sourceEdge]).changes) || 0;
        const profileCodes = Sql_All(conn, "SELECT code FROM fund.kairos_profile WHERE expires_at < ?", [profileEdge]).map((row) => row.code);
        for (const code of profileCodes) {
          for (const sql of Profile_Child_Delete_Sql) Sql_Run(conn, sql, [code]);
          removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_profile WHERE code=?", [code]).changes) || 0;
        }
        const disclosureRows = Sql_All(conn, "SELECT code,kind FROM fund.kairos_disclosure_state WHERE expires_at < ?", [disclosureEdge]);
        for (const row of disclosureRows) {
          if (row.kind === "holdings") Sql_Run(conn, "DELETE FROM fund.kairos_holding WHERE code=?", [row.code]);
          else if (row.kind === "scale") Sql_Run(conn, "DELETE FROM fund.kairos_scale WHERE code=?", [row.code]);
          else Sql_Run(conn, "DELETE FROM fund.kairos_holder WHERE code=?", [row.code]);
          removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_disclosure_state WHERE code=? AND kind=?", [row.code, row.kind]).changes) || 0;
        }
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_nav WHERE nav_date < ?", [navDate]).changes) || 0;
        const navCodes = Sql_All(conn, "SELECT code FROM fund.kairos_nav GROUP BY code ORDER BY MAX(fetched_at) DESC");
        for (const row of navCodes.slice(navMax)) {
          removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_nav WHERE code=?", [row.code]).changes) || 0;
        }
        removed += Number(Sql_Run(conn, "DELETE FROM fund.kairos_avatar WHERE fetched_at < ? AND manager_id NOT IN (SELECT manager_id FROM fund.kairos_manager WHERE manager_id <> '')", [avatarEdge]).changes) || 0;
      });
      return removed;
    }
    return File_Write(() => {
      for (const [key, row] of Object.entries(state.file.kairos_push_receipt)) if (FD_Num(row?.at) < receiptEdge) { delete state.file.kairos_push_receipt[key]; removed += 1; }
      state.file.kairos_audit = state.file.kairos_audit.filter((row) => {
        if (FD_Num(row?.at) >= auditEdge) return true;
        removed += 1;
        return false;
      });
      for (const [key, row] of Object.entries(state.file.kairos_source_health)) if (FD_Num(row?.updated_at) < sourceEdge) { delete state.file.kairos_source_health[key]; removed += 1; }
      for (const [key, row] of Object.entries(state.file.kairos_profile)) if (FD_Num(row?.expires_at) < profileEdge) { delete state.file.kairos_profile[key]; removed += 1; }
      for (const [key, row] of Object.entries(state.file.kairos_disclosure)) if (FD_Num(row?.expires_at) < disclosureEdge) { delete state.file.kairos_disclosure[key]; removed += 1; }
      const navList = (Array.isArray(state.file.kairos_nav) ? state.file.kairos_nav : []).filter((row) => {
        if (row.nav_date >= navDate) return true;
        removed += 1;
        return false;
      });
      const navCodes = [...new Set(navList.map((row) => row.code))].map((code) => ({ code, at: Math.max(...navList.filter((row) => row.code === code).map((row) => FD_Num(row.fetched_at))) })).sort((left, right) => right.at - left.at);
      const keepCodes = new Set(navCodes.slice(0, navMax).map((row) => row.code));
      state.file.kairos_nav = navList.filter((row) => {
        if (keepCodes.has(row.code)) return true;
        removed += 1;
        return false;
      });
      const referencedManagers = new Set();
      for (const record of Object.values(state.file.kairos_profile)) {
        for (const item of Array.isArray(record?.manager) ? record.manager : []) if (item?.id) referencedManagers.add(String(item.id));
      }
      for (const [key, row] of Object.entries(state.file.kairos_avatar ?? {})) {
        if (referencedManagers.has(key)) continue;
        if (FD_Num(row?.fetched_at) >= avatarEdge) continue;
        delete state.file.kairos_avatar[key];
        removed += 1;
      }
      return removed;
    });
  };

  return {
    FD_Nav_Upsert,
    FD_Nav_Range,
    FD_Profile_Get,
    FD_Profile_Save,
    FD_Avatar_Get,
    FD_Avatar_Save,
    FD_Avatar_Due_List,
    FD_Avatar_Prune,
    FD_Disclosure_Get,
    FD_Disclosure_Save,
    FD_Watch_List,
    FD_Watch_Add,
    FD_Watch_Update,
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
    FD_Audit_Append,
    FD_Prune
  };
}
