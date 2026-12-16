const Market_Profiles = {
  cn: {
    id: "cn",
    label: "A股",
    boardLabel: "A股大盘",
    currency: "CNY",
    unitLabel: "元",
    unitScale: 1e8,
    timeZone: "Asia/Shanghai",
    zoneLabel: "北京时间",
    convention: "red-up",
    clampPct: 10,
    sessionList: [
      ["09:25", "11:31"],
      ["13:00", "15:01"]
    ],
    preList: [],
    postList: [],
    indexCode: "sh000002",
    indexLabel: "上证指数",
    prefixList: ["sh", "sz", "bj"],
    batchSize: 200
  },
  us: {
    id: "us",
    label: "美股",
    boardLabel: "美股大盘",
    currency: "USD",
    unitLabel: "美元",
    unitScale: 1e8,
    timeZone: "America/New_York",
    zoneLabel: "美东时间",
    convention: "green-up",
    clampPct: 5,
    sessionList: [["09:30", "16:00"]],
    preList: [["04:00", "09:30"]],
    postList: [["16:00", "20:00"]],
    indexCode: "usIXIC",
    indexLabel: "纳斯达克",
    prefixList: ["us"],
    batchSize: 200
  },
  hk: {
    id: "hk",
    label: "港股",
    boardLabel: "港股大盘",
    currency: "HKD",
    unitLabel: "港元",
    unitScale: 1e8,
    timeZone: "Asia/Hong_Kong",
    zoneLabel: "北京时间",
    convention: "red-up",
    clampPct: 20,
    sessionList: [
      ["09:30", "12:00"],
      ["13:00", "16:00"]
    ],
    preList: [["09:00", "09:30"]],
    postList: [],
    indexCode: "hkHSI",
    indexLabel: "恒生指数",
    prefixList: ["hk"],
    batchSize: 200
  }
};

const Board_List = [
  { id: "all", market: "cn", label: "全部A股", includeList: [], excludeList: [] },
  { id: "sh", market: "cn", label: "上证", includeList: ["sh"], excludeList: ["sh688"] },
  { id: "sz", market: "cn", label: "深证", includeList: ["sz"], excludeList: ["sz30"] },
  { id: "cyb", market: "cn", label: "创业板", includeList: ["sz30"], excludeList: [] },
  { id: "kcb", market: "cn", label: "科创板", includeList: ["sh688"], excludeList: [] },
  { id: "bj", market: "cn", label: "北交所", includeList: ["bj"], excludeList: [] },
  { id: "us", market: "us", label: "美股", includeList: ["us"], excludeList: [] },
  { id: "hk", market: "hk", label: "港股", includeList: ["hk"], excludeList: [] }
];

const Default_Board_Map = { cn: "all", us: "us", hk: "hk" };

export class Market {
  constructor(options = {}) {
    const { enabledList = ["cn", "us", "hk"], defaultMarket = "cn" } = options;
    this._Enabled = enabledList.filter((id) => !!Market_Profiles[id]);
    if (this._Enabled.length === 0) this._Enabled = ["cn"];
    this._Default = this._Enabled.includes(defaultMarket) ? defaultMarket : this._Enabled[0];
  }

  get defaultMarket() {
    return this._Default;
  }

  get enabledList() {
    return [...this._Enabled];
  }

  list() {
    return this._Enabled.map((id) => Market_Profiles[id]);
  }

  profileOf(id) {
    return Market_Profiles[id] ?? Market_Profiles[this._Default];
  }

  isSupported(id) {
    return this._Enabled.includes(id);
  }

  clampOf(id, override) {
    const numeric = Number(override);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
    return this.profileOf(id).clampPct;
  }

  conventionOf(id, override) {
    const value = String(override ?? "auto").trim().toLowerCase();
    if (value === "red-up" || value === "green-up") return value;
    return this.profileOf(id).convention;
  }

  indexOf(id) {
    return this.profileOf(id).indexCode;
  }

  boardOf(id) {
    return Board_List.find((board) => board.id === id) ?? null;
  }

  boardOfMarket(id) {
    return this.boardOf(Default_Board_Map[id] ?? "all");
  }

  matchBoard(code, boardId) {
    const board = this.boardOf(boardId);
    if (!board) return false;
    const text = String(code || "").toLowerCase();
    if (!text) return false;
    if (board.excludeList.some((prefix) => text.startsWith(prefix))) return false;
    if (board.includeList.length > 0) return board.includeList.some((prefix) => text.startsWith(prefix));
    const prefixList = Market_Profiles[board.market]?.prefixList ?? [];
    if (prefixList.some((prefix) => text.startsWith(prefix))) return true;
    return board.market === "cn" && /^\d{6}$/.test(text);
  }

  validateSelection(selection = {}) {
    const reqMarket = String(selection.market ?? "").trim().toLowerCase();
    const reqBoard = String(selection.board ?? "").trim().toLowerCase();
    const reqUniverse = String(selection.universe ?? "").trim().toLowerCase();
    const resolvedMarket = reqMarket || this._Default;
    if (!this.isSupported(resolvedMarket)) {
      return { ok: false, reason: "invalid_market", market: resolvedMarket, message: "该市场当前未开启" };
    }
    const resolvedBoard = reqBoard || Default_Board_Map[resolvedMarket] || "all";
    const boardInfo = this.boardOf(resolvedBoard);
    if (!boardInfo || boardInfo.market !== resolvedMarket) {
      return { ok: false, reason: "invalid_board", market: resolvedMarket, board: resolvedBoard, message: "板块与市场不匹配" };
    }
    if (reqUniverse && reqUniverse !== "all") {
      if ((reqUniverse === "ndx100" || reqUniverse === "sp500") && resolvedMarket !== "us") {
        return { ok: false, reason: "invalid_universe", market: resolvedMarket, universe: reqUniverse, message: "指数成分域与市场不匹配" };
      }
      if (!["ndx100", "sp500", "top500", "top200", "top100"].includes(reqUniverse)) {
        return { ok: false, reason: "invalid_universe", market: resolvedMarket, universe: reqUniverse, message: "股票范围参数不支持" };
      }
    }
    return { ok: true, market: resolvedMarket, board: resolvedBoard, universe: reqUniverse };
  }

  boardLabelOf(id) {
    return this.boardOf(id)?.label ?? this.profileOf("cn").boardLabel;
  }
}

export { Market_Profiles, Board_List };

export default { Market, Market_Profiles, Board_List };
