const Command_Prefix = "#";
const Command_Alias_List = ["加密货币", "币圈", "crypto", "币价"];
const Coin_Quote_Alias_List = ["行情", "价格", "报价"];
const Help_Head_List = ["帮助", "说明", "菜单", "help"];
const Detail_Head_List = ["查看", "详情", "档案", "detail"];
const Watch_Verb_Map = {
  add: ["添加自选", "加自选", "新增自选", "自选添加", "添加"],
  remove: ["删除自选", "删自选", "移除自选", "自选删除", "删除"],
  list: ["我的自选列表", "自选列表", "我的自选", "自选"]
};
const Push_Head_List = ["推送", "订阅", "播报", "币圈推送", "加密货币推送"];
const Push_Action_Map = {
  open: ["开启", "打开", "开", "订阅", "on"],
  close: ["关闭", "取消订阅", "取消", "退订", "关", "off"],
  list: ["列表", "状态", "查看", "list"]
};
const Sort_Alias_Map = {
  "市值": "marketCap",
  "市值排序": "marketCap",
  "成交额": "amount",
  "成交": "amount",
  "额": "amount",
  "涨幅": "gain",
  "涨幅榜": "gain",
  "涨": "gain",
  "跌幅": "loss",
  "跌幅榜": "loss",
  "跌": "loss",
  "默认": "default"
};
const Sort_Alias_Order = Object.keys(Sort_Alias_Map).sort((left, right) => right.length - left.length);
const TopN_Max = 200;
const Coin_Symbol_Reg = /^[A-Za-z][A-Za-z0-9]{1,9}$/;
const Group_Id_Reg = /^\d{5,12}$/;

const Split_Tokens = (text = "") =>
  String(text || "")
    .split(/[\s,，、;；|]+/)
    .map((token) => token.trim())
    .filter(Boolean);

const Alias_Order = [...Command_Alias_List].sort((left, right) => right.length - left.length);

const Strip_Alias = (text = "") => {
  const value = String(text || "").trim();
  const lowered = value.toLowerCase();
  for (const alias of Alias_Order) {
    const target = alias.toLowerCase();
    if (lowered.startsWith(target)) return value.slice(alias.length).trim();
  }
  return value;
};

const Coin_Quote_Match = (text = "") => {
  const value = String(text || "").trim();
  const match = value.match(/^#?([A-Za-z][A-Za-z0-9]{1,9})(行情|价格|报价)\s*$/);
  if (!match) return null;
  return { symbol: match[1].toUpperCase() };
};

const Match_Watch_Verb = (body = "") => {
  const ordered = ["list", "remove", "add"];
  for (const action of ordered) {
    const aliasList = [...Watch_Verb_Map[action]].sort((left, right) => right.length - left.length);
    for (const alias of aliasList) {
      if (body.startsWith(alias)) return { action, rest: body.slice(alias.length).trim() };
    }
  }
  return null;
};

const Normalize_Symbol = (token = "") => {
  const raw = String(token || "").trim().toUpperCase();
  if (!raw) return "";
  const stripped = raw.replace(/^[$#]/, "").replace(/[-_/](USDT|USDC|USD)$/i, "").replace(/(USDT|USDC)$/i, "");
  if (stripped === "BTC" || stripped === "BITCOIN") return "BTC";
  if (stripped === "ETH" || stripped === "ETHEREUM") return "ETH";
  if (stripped === "币王" || stripped === "大饼") return "BTC";
  if (stripped === "二饼" || stripped === "姨太") return "ETH";
  return Coin_Symbol_Reg.test(stripped) ? stripped : "";
};

const Parse_Push = (body = "") => {
  const tokenList = Split_Tokens(body);
  if (tokenList.length === 0) return null;
  const headIndex = tokenList.findIndex((token) => Push_Head_List.includes(token));
  const directPush = tokenList.length === 1 && /^(?:订阅|退订)$/.test(tokenList[0]);
  if (headIndex < 0 && !directPush) return null;
  const result = { kind: "push", action: "list", groupId: "" };
  let action = "";
  for (let index = 0; index < tokenList.length; index += 1) {
    if (index === headIndex) continue;
    const token = tokenList[index];
    const lowered = token.toLowerCase();
    if (!action) {
      for (const key of ["list", "close", "open"]) {
        if (Push_Action_Map[key].some((alias) => alias === token || alias === lowered)) {
          action = key;
          break;
        }
      }
      if (action) continue;
    }
    if (Group_Id_Reg.test(token)) {
      result.groupId = token;
      continue;
    }
    return null;
  }
  if (action) result.action = action;
  else if (directPush) result.action = tokenList[0] === "退订" ? "close" : "open";
  return result;
};

const Parse_Help = (body = "") => {
  const tokenList = Split_Tokens(body);
  if (tokenList.length !== 1) return null;
  const lowered = tokenList[0].toLowerCase();
  if (!Help_Head_List.some((alias) => alias === tokenList[0] || alias === lowered)) return null;
  return { kind: "help" };
};

const Parse_Detail = (body = "") => {
  const tokenList = Split_Tokens(body);
  if (tokenList.length === 0) return null;
  const headIndex = tokenList.findIndex((token) => Detail_Head_List.includes(token) || Detail_Head_List.includes(token.toLowerCase()));
  if (headIndex < 0) return null;
  const symbolList = [];
  for (let index = 0; index < tokenList.length; index += 1) {
    if (index === headIndex) continue;
    const symbol = Normalize_Symbol(tokenList[index]);
    if (!symbol) return null;
    symbolList.push(symbol);
  }
  if (symbolList.length !== 1) return null;
  return { kind: "detail", symbol: symbolList[0] };
};

const Parse_Chart = (body = "") => {
  const tokenList = Split_Tokens(body);
  const result = { kind: "chart", sortBy: "default", topN: 0, symbols: [] };
  for (const token of tokenList) {
    if (/^\d{1,3}$/.test(token)) {
      const value = Number(token);
      if (value >= 1 && value <= TopN_Max) {
        result.topN = value;
        continue;
      }
      return null;
    }
    const sortHit = Sort_Alias_Order.find((alias) => token === alias || token.startsWith(alias));
    if (sortHit) {
      result.sortBy = Sort_Alias_Map[sortHit];
      const rest = token.slice(sortHit.length).trim();
      if (rest) {
        if (/^\d{1,3}$/.test(rest) && Number(rest) >= 1 && Number(rest) <= TopN_Max) {
          result.topN = Number(rest);
          continue;
        }
        return null;
      }
      continue;
    }
    const symbol = Normalize_Symbol(token);
    if (!symbol) return null;
    result.symbols.push(symbol);
  }
  return result;
};

export function Parse_Args(rawText = "") {
  const body = Strip_Alias(String(rawText || "").replace(/^\s*#/, ""));
  if (!body) return { kind: "chart", sortBy: "default", topN: 0, symbols: [] };
  const helpParsed = Parse_Help(body);
  if (helpParsed) return helpParsed;
  const pushParsed = Parse_Push(body);
  if (pushParsed) return pushParsed;
  const detailParsed = Parse_Detail(body);
  if (detailParsed) return detailParsed;
  const verb = Match_Watch_Verb(body);
  if (verb) {
    const tokenList = Split_Tokens(verb.rest);
    return { kind: "watch", action: verb.action, tokenList };
  }
  return Parse_Chart(body);
}

const Plutus_Rule_List = [
  { reg: /^#(?:加密货币|币圈|crypto|币价)(?![a-zA-Z])/i, fnc: "Route" },
  { reg: /^#[A-Za-z][A-Za-z0-9]{1,9}(?:行情|价格|报价)\s*$/i, fnc: "Route" }
];

export {
  Command_Prefix,
  Command_Alias_List,
  Coin_Quote_Alias_List,
  Help_Head_List,
  Detail_Head_List,
  Watch_Verb_Map,
  Push_Head_List,
  Push_Action_Map,
  Sort_Alias_Map,
  Plutus_Rule_List,
  Coin_Quote_Match,
  Normalize_Symbol
};

export default { Parse_Args, Plutus_Rule_List, Command_Prefix };
