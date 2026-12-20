const Command_Head = "#基金";
const Kairos_Rule_List = [
  { reg: /^#基金\s*(?:数据源|刷新|巡检|审计)(?:\s|$)/i, fnc: "Route", permission: "master" },
  { reg: /^#基金(?![a-zA-Z])/i, fnc: "Route" }
];

const Action_Alias_Map = {
  help: ["帮助", "说明", "菜单", "help"],
  search: ["搜索", "搜", "search"],
  history: ["走势", "历史", "曲线", "history"],
  profile: ["档案", "详情", "概况", "profile"],
  rank: ["排行", "榜单", "rank"],
  watch: ["自选", "watch"],
  push: ["推送", "播报", "push"],
  admin: ["数据源", "刷新", "巡检", "审计"]
};

const Period_Alias_Map = {
  "1m": "1m", "一个月": "1m", "近一月": "1m", "30天": "1m", "30日": "1m",
  "3m": "3m", "三个月": "3m", "近三月": "3m", "90天": "3m", "90日": "3m",
  "6m": "6m", "六个月": "6m", "近半年": "6m", "半年": "6m", "180天": "6m",
  "1y": "1y", "一年": "1y", "近一年": "1y", "365天": "1y",
  "3y": "3y", "三年": "3y", "近三年": "3y",
  "all": "all", "全部": "all", "成立以来": "all"
};

const Period_Days_Map = { "1m": 31, "3m": 93, "6m": 186, "1y": 366, "3y": 1096, all: 3650 };

const Normalize_Code = (value = "") => {
  const text = String(value ?? "").trim();
  const match = /(?:^|\D)(\d{6})(?:\D|$)/.exec(text);
  return match ? match[1] : "";
};

const Normalize_Period = (value = "", fallback = "1y") => {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return fallback;
  return Period_Alias_Map[text] ?? Period_Alias_Map[String(value ?? "").trim()] ?? fallback;
};

const Action_Of = (token = "") => {
  const text = String(token ?? "").trim().toLowerCase();
  if (!text) return "";
  for (const [action, aliasList] of Object.entries(Action_Alias_Map)) {
    if (aliasList.some((alias) => alias.toLowerCase() === text)) return action;
  }
  return "";
};

const Parse_Args = (text = "") => {
  const raw = String(text ?? "").trim().replace(/^#基金\s*/i, "").trim();
  const tokenList = raw.split(/\s+/).filter(Boolean);
  const parsed = { raw, tokenList, action: "quote", subAction: "", keyword: "", code: "", period: "1y", limit: 20, groupId: "" };
  if (tokenList.length === 0) return parsed;
  const first = tokenList[0];
  const action = Action_Of(first);
  if (action === "admin") {
    parsed.action = "admin";
    parsed.subAction = first;
    parsed.keyword = tokenList.slice(1).join(" ");
    parsed.code = Normalize_Code(parsed.keyword);
    return parsed;
  }
  if (action) {
    parsed.action = action;
    const rest = tokenList.slice(1);
    if (action === "watch" || action === "push") {
      const sub = rest[0] ?? "";
      const subText = sub.toLowerCase();
      if (action === "watch") parsed.subAction = ["添加", "加自选", "add", "新增"].includes(subText) ? "add" : ["删除", "删自选", "remove", "移除"].includes(subText) ? "remove" : "list";
      else parsed.subAction = ["开启", "打开", "开", "订阅", "open"].includes(subText) ? "open" : ["关闭", "取消", "退订", "close"].includes(subText) ? "close" : "list";
      const args = action === "watch" && parsed.subAction !== "list" ? rest.slice(1) : action === "push" && ["open", "close"].includes(parsed.subAction) ? rest.slice(1) : rest;
      parsed.tokenList = args;
      parsed.keyword = args.join(" ");
      parsed.code = Normalize_Code(parsed.keyword);
      parsed.groupId = args.find((item) => /^\d{5,12}$/.test(item)) ?? "";
      return parsed;
    }
    if (action === "history") {
      const period = rest.find((item) => Period_Alias_Map[String(item).toLowerCase()] || Period_Alias_Map[String(item)]);
      parsed.period = Normalize_Period(period, "1y");
      parsed.tokenList = rest.filter((item) => item !== period);
      parsed.keyword = parsed.tokenList.join(" ");
      parsed.code = Normalize_Code(parsed.keyword);
      return parsed;
    }
    if (action === "rank") {
      parsed.tokenList = rest;
      parsed.keyword = rest.join(" ");
      parsed.period = Normalize_Period(rest.find((item) => Period_Alias_Map[String(item).toLowerCase()] || Period_Alias_Map[String(item)]), "1y");
      return parsed;
    }
    parsed.tokenList = rest;
    parsed.keyword = rest.join(" ");
    parsed.code = Normalize_Code(parsed.keyword);
    return parsed;
  }
  const periodToken = tokenList.find((item) => Period_Alias_Map[String(item).toLowerCase()] || Period_Alias_Map[String(item)]);
  if (periodToken) {
    parsed.period = Normalize_Period(periodToken, "1y");
    parsed.tokenList = tokenList.filter((item) => item !== periodToken);
    parsed.keyword = parsed.tokenList.join(" ");
  } else {
    parsed.keyword = raw;
  }
  parsed.code = Normalize_Code(parsed.keyword);
  return parsed;
};

export { Command_Head, Kairos_Rule_List, Action_Alias_Map, Period_Alias_Map, Period_Days_Map, Normalize_Code, Normalize_Period, Action_Of, Parse_Args };
export default { Kairos_Rule_List, Parse_Args, Normalize_Code, Normalize_Period };
