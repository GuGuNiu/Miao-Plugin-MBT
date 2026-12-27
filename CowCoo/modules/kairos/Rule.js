const Command_Head = "#基金";
const Kairos_Rule_List = [
  { reg: /^#基金(?:(?![a-zA-Z])|(?=(?:help|search|history|profile|rank|watch|push)(?![a-zA-Z])))/i, fnc: "Route" }
];

const Action_Alias_Map = {
  help: ["帮助", "说明", "菜单", "help"],
  search: ["搜索", "搜", "search"],
  history: ["走势", "历史", "曲线", "history"],
  profile: ["档案", "详情", "概况", "profile"],
  rank: ["排行", "榜单", "rank"],
  watch: ["自选", "watch"],
  push: ["推送", "播报", "push"]
};

const Period_Alias_Map = {
  "1m": "1m", "一个月": "1m", "1个月": "1m", "近一月": "1m", "30天": "1m", "30日": "1m",
  "3m": "3m", "三个月": "3m", "近三月": "3m", "90天": "3m", "90日": "3m",
  "6m": "6m", "六个月": "6m", "6个月": "6m", "近半年": "6m", "半年": "6m", "180天": "6m",
  "1y": "1y", "一年": "1y", "近一年": "1y", "365天": "1y",
  "3y": "3y", "三年": "3y", "近三年": "3y",
  "all": "all", "全部": "all", "成立以来": "all"
};

const Period_Alias_Order = Object.keys(Period_Alias_Map)
  .sort((a, b) => b.length - a.length)
  .map((alias) => ({ alias, period: Period_Alias_Map[alias] }));

const Action_Alias_Order = Object.entries(Action_Alias_Map)
  .flatMap(([action, aliasList]) => aliasList.map((alias) => ({ action, alias, lower: alias.toLowerCase() })))
  .sort((a, b) => b.alias.length - a.alias.length);

const Watch_Sub_List = [
  { subAction: "add", alias: "加自选" }, { subAction: "add", alias: "添加" }, { subAction: "add", alias: "新增" }, { subAction: "add", alias: "add" },
  { subAction: "remove", alias: "删自选" }, { subAction: "remove", alias: "删除" }, { subAction: "remove", alias: "移除" }, { subAction: "remove", alias: "remove" },
  { subAction: "group", alias: "分组" }, { subAction: "group", alias: "group" },
  { subAction: "note", alias: "备注" }, { subAction: "note", alias: "note" },
  { subAction: "list", alias: "列表" }, { subAction: "list", alias: "list" }
].sort((a, b) => b.alias.length - a.alias.length);

const Push_Sub_List = [
  { subAction: "open", alias: "开启" }, { subAction: "open", alias: "打开" }, { subAction: "open", alias: "订阅" }, { subAction: "open", alias: "open" }, { subAction: "open", alias: "开" },
  { subAction: "close", alias: "取消订阅" }, { subAction: "close", alias: "关闭" }, { subAction: "close", alias: "取消" }, { subAction: "close", alias: "退订" }, { subAction: "close", alias: "close" }, { subAction: "close", alias: "关" },
  { subAction: "list", alias: "列表" }, { subAction: "list", alias: "状态" }, { subAction: "list", alias: "list" }
].sort((a, b) => b.alias.length - a.alias.length);

const Group_Marker_List = ["分组", "group"];
const Note_Marker_List = ["备注", "note"];
const Fund_Cue_Reg = /(?:推荐|怎么样|如何|哪个|哪只|帮我|我想|想要|值得|[吗呢？?！!])/;
const Fund_Hash_Reg = /^#基金/i;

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

const Match_At = (text, pos, alias) => {
  if (text.slice(pos, pos + alias.length).toLowerCase() !== alias.toLowerCase()) return 0;
  if (/[a-zA-Z]/.test(alias) && /[a-zA-Z]/.test(text[pos + alias.length] ?? "")) return 0;
  return alias.length;
};

const Marker_Len_At = (text, pos, aliasList) => {
  for (const alias of aliasList) {
    const len = Match_At(text, pos, alias);
    if (len > 0) return len;
  }
  return 0;
};

const isSeparatorChar = (ch) => /[\s,，、;；]/.test(ch ?? "");

const Action_Head_Of = (body = "") => {
  const text = String(body ?? "");
  for (const item of Action_Alias_Order) {
    const len = Match_At(text, 0, item.alias);
    if (len > 0) return { action: item.action, alias: item.alias, rest: text.slice(len) };
  }
  return null;
};

const Expand_Code_List = (text = "") => {
  const out = [];
  const parts = String(text ?? "").split(/[\s,，、;；]+/).filter(Boolean);
  for (const token of parts) {
    if (/^\d+$/.test(token) && token.length >= 6 && token.length % 6 === 0) {
      for (let i = 0; i < token.length; i += 6) out.push(token.slice(i, i + 6));
    } else out.push(token);
  }
  return out;
};

const Period_Of_Target = (text = "") => {
  const value = String(text ?? "").trim();
  const codeMatch = /^(\d{6})([\s\S]*)$/.exec(value);
  if (codeMatch) {
    const code = codeMatch[1];
    const tail = codeMatch[2].trim();
    if (!tail) return { keyword: code, code, period: "1y", ok: true };
    const exact = Period_Alias_Map[tail] || Period_Alias_Map[tail.toLowerCase()];
    if (exact) return { keyword: code, code, period: exact, ok: true };
    for (const item of Period_Alias_Order) {
      const len = Match_At(tail, 0, item.alias);
      if (len > 0 && /^[\s,，、;；]*$/.test(tail.slice(len))) return { keyword: code, code, period: item.period, ok: true };
    }
    return { keyword: code, code, period: "1y", ok: false };
  }
  if (!value) return { keyword: "", code: "", period: "1y", ok: true };
  for (const item of Period_Alias_Order) {
    const pos = value.length - item.alias.length;
    if (pos <= 0 || value.slice(pos).toLowerCase() !== item.alias.toLowerCase()) continue;
    if (/^[a-z]+$/i.test(item.alias) && /[a-zA-Z]/.test(value[pos - 1])) continue;
    const keyword = value.slice(0, pos).replace(/[\s,，、;；]+$/, "").trim();
    if (keyword) return { keyword, code: Normalize_Code(keyword), period: item.period, ok: true };
  }
  for (const item of Period_Alias_Order) {
    const len = Match_At(value, 0, item.alias);
    if (len <= 0) continue;
    const keyword = value.slice(len).replace(/^[\s,，、;；]+/, "").trim();
    if (keyword) return { keyword, code: Normalize_Code(keyword), period: item.period, ok: true };
  }
  const tokens = value.split(/\s+/).filter(Boolean);
  const periodToken = tokens.find((item) => Period_Alias_Map[item] || Period_Alias_Map[item.toLowerCase()]);
  if (periodToken) {
    const restTokens = tokens.filter((item) => !(Period_Alias_Map[item] || Period_Alias_Map[item.toLowerCase()]));
    const keyword = restTokens.join(" ").trim();
    const period = Period_Alias_Map[periodToken] || Period_Alias_Map[periodToken.toLowerCase()];
    if (keyword) return { keyword, code: Normalize_Code(keyword), period, ok: true };
    return { keyword: "", code: "", period, ok: tokens.length === 1 };
  }
  if (/\s/.test(value)) return { keyword: value, code: Normalize_Code(value), period: "1y", ok: false };
  return { keyword: value, code: Normalize_Code(value), period: "1y", ok: true };
};

const Parse_Watch_Add = (body = "") => {
  const rawTokens = [];
  let groupBuf = "";
  let noteBuf = "";
  let mode = "codes";
  let cursor = 0;
  while (cursor < body.length) {
    if (mode === "group") {
      const noteLen = Marker_Len_At(body, cursor, Note_Marker_List);
      if (noteLen > 0) {
        noteBuf = body.slice(cursor + noteLen);
        break;
      }
      groupBuf += body[cursor];
      cursor += 1;
      continue;
    }
    if (isSeparatorChar(body[cursor])) {
      cursor += 1;
      continue;
    }
    const noteLen = Marker_Len_At(body, cursor, Note_Marker_List);
    if (noteLen > 0) {
      noteBuf = body.slice(cursor + noteLen);
      break;
    }
    const groupLen = Marker_Len_At(body, cursor, Group_Marker_List);
    if (groupLen > 0) {
      mode = "group";
      cursor += groupLen;
      continue;
    }
    const digitMatch = /^\d+/.exec(body.slice(cursor));
    if (digitMatch) {
      const run = digitMatch[0];
      if (run.length % 6 === 0) {
        for (let i = 0; i < run.length; i += 6) rawTokens.push(run.slice(i, i + 6));
      } else rawTokens.push(run);
      cursor += run.length;
      continue;
    }
    let end = cursor + 1;
    while (end < body.length && !isSeparatorChar(body[end]) && !Marker_Len_At(body, end, Group_Marker_List) && !Marker_Len_At(body, end, Note_Marker_List)) {
      end += 1;
    }
    rawTokens.push(body.slice(cursor, end).trim());
    cursor = end;
  }
  const tokenList = [];
  for (const token of rawTokens.filter(Boolean)) {
    if (/^\d+$/.test(token)) {
      if (!/^\d{6}$/.test(token)) return null;
      tokenList.push(token);
    } else tokenList.push(token);
  }
  const keyword = tokenList.join(" ");
  return { subAction: "add", tokenList, keyword, code: Normalize_Code(keyword), groupName: groupBuf.replace(/[\s,，、;；]+$/, "").trim(), note: noteBuf.trim() };
};

const Parse_Watch_Remove = (body = "") => {
  const tokenList = [];
  let cursor = 0;
  while (cursor < body.length) {
    if (isSeparatorChar(body[cursor])) {
      cursor += 1;
      continue;
    }
    if (body.startsWith("全部", cursor)) {
      tokenList.push("全部");
      cursor += 2;
      continue;
    }
    const allLen = Match_At(body, cursor, "all");
    if (allLen > 0) {
      tokenList.push("all");
      cursor += allLen;
      continue;
    }
    const digitMatch = /^\d+/.exec(body.slice(cursor));
    if (!digitMatch || digitMatch[0].length % 6 !== 0) break;
    const run = digitMatch[0];
    for (let i = 0; i < run.length; i += 6) tokenList.push(run.slice(i, i + 6));
    cursor += run.length;
  }
  const keyword = tokenList.join(" ");
  return { subAction: "remove", tokenList, keyword, code: Normalize_Code(keyword), groupName: "", note: "" };
};

const Parse_Watch_Value = (subAction, body = "") => {
  const trimmed = body.replace(/^[\s,，、;；]+/, "").trim();
  const glued = /^(\d{6})([\s\S]*)$/.exec(trimmed);
  let code = "";
  let value = "";
  if (glued) {
    code = glued[1];
    value = glued[2].replace(/^[\s,，、;；]+/, "").trim();
  } else {
    const argList = trimmed.split(/\s+/).filter(Boolean);
    const codeToken = argList.find((item) => Normalize_Code(item));
    const valueList = argList.filter((item) => item !== codeToken);
    code = Normalize_Code(codeToken ?? "");
    value = valueList.join(" ");
  }
  return {
    subAction,
    tokenList: code ? [code] : [],
    keyword: value,
    code,
    groupName: subAction === "group" ? value : "",
    note: subAction === "note" ? value : ""
  };
};

const Parse_Watch = (rest = "") => {
  const cleanRest = rest.replace(/^[\s,，、;；]+/, "");
  let subAction = "";
  let subLen = 0;
  for (const item of Watch_Sub_List) {
    const len = Match_At(cleanRest, 0, item.alias);
    if (len > 0) {
      subAction = item.subAction;
      subLen = len;
      break;
    }
  }
  if (!subAction) {
    const remaining = cleanRest.trim();
    const rawTokens = remaining ? remaining.split(/[\s,，、;；]+/).filter(Boolean) : [];
    if (remaining && !rawTokens.every((token) => /^\d{5,6}$/.test(token))) return null;
    const tokenList = remaining ? Expand_Code_List(remaining) : [];
    return { action: "watch", subAction: "list", tokenList, keyword: tokenList.join(" "), code: "" };
  }
  const tail = cleanRest.slice(subLen);
  if (subAction === "add") {
    const parsedAdd = Parse_Watch_Add(tail);
    return parsedAdd ? { action: "watch", ...parsedAdd } : null;
  }
  if (subAction === "remove") return { action: "watch", ...Parse_Watch_Remove(tail) };
  if (subAction === "group" || subAction === "note") return { action: "watch", ...Parse_Watch_Value(subAction, tail) };
  const tokenList = Expand_Code_List(tail).filter((token) => /^\d{6}$/.test(token));
  return { action: "watch", subAction: "list", tokenList, keyword: tokenList.join(" "), code: "" };
};

const Parse_Push = (rest = "") => {
  const cleanRest = rest.replace(/^[\s,，、;；]+/, "");
  let subAction = "list";
  let subLen = 0;
  for (const item of Push_Sub_List) {
    const len = Match_At(cleanRest, 0, item.alias);
    if (len > 0) {
      subAction = item.subAction;
      subLen = len;
      break;
    }
  }
  const rem = cleanRest.slice(subLen).trim();
  const idMatch = /(?:^|\D)(\d{5,12})(?:\D|$)/.exec(rem);
  const groupId = idMatch ? idMatch[1] : "";
  const start = groupId ? rem.indexOf(groupId, idMatch.index) : -1;
  const leftover = groupId ? (rem.slice(0, start) + rem.slice(start + groupId.length)).replace(/[\s,，、;；]+/g, "") : rem.replace(/[\s,，、;；]+/g, "");
  if (leftover !== "") return null;
  return { action: "push", subAction, groupId, tokenList: groupId ? [groupId] : [], keyword: "", code: "", groupName: "", note: "" };
};

const Parse_Rank = (rest = "") => {
  const text = String(rest ?? "").trim();
  if (!text) return { action: "rank", keyword: "1y", period: "1y", tokenList: [] };
  let period = Period_Alias_Map[text] || Period_Alias_Map[text.toLowerCase()] || "";
  if (!period) {
    for (const item of Period_Alias_Order) {
      const prefixLen = Match_At(text, 0, item.alias);
      if (prefixLen > 0 && /^[\s,，、;；]*$/.test(text.slice(prefixLen))) {
        period = item.period;
        break;
      }
      const pos = text.length - item.alias.length;
      if (pos > 0 && text.slice(pos).toLowerCase() === item.alias.toLowerCase() && (!/^[a-z]+$/i.test(item.alias) || !/[a-zA-Z]/.test(text[pos - 1])) && /^[\s,，、;；]*$/.test(text.slice(0, pos))) {
        period = item.period;
        break;
      }
    }
  }
  if (!period) return null;
  return { action: "rank", keyword: period, period, tokenList: [text] };
};

const Parse_Args = (text = "") => {
  const raw = String(text ?? "").trim().replace(/^#基金\s*/i, "").trim();
  const parsed = { raw, tokenList: [], action: "quote", subAction: "", keyword: "", code: "", period: "1y", limit: 20, groupId: "", groupName: "", note: "" };
  if (!raw) return parsed;
  const head = Action_Head_Of(raw);
  if (!head) {
    if (/^\d{6}/.test(raw)) {
      const target = Period_Of_Target(raw);
      if (!target.ok) return null;
      return { ...parsed, action: "quote", keyword: target.keyword, code: target.code, period: target.period, tokenList: target.keyword ? [target.keyword] : [] };
    }
    if (raw.length <= 20 && !Fund_Cue_Reg.test(raw)) {
      return { ...parsed, action: "quote", keyword: raw, code: Normalize_Code(raw), tokenList: [raw] };
    }
    return null;
  }
  if (head.action === "watch") {
    const watchParsed = Parse_Watch(head.rest);
    return watchParsed ? { ...parsed, ...watchParsed } : null;
  }
  if (head.action === "push") {
    const pushParsed = Parse_Push(head.rest);
    return pushParsed ? { ...parsed, ...pushParsed } : null;
  }
  if (head.action === "history") {
    const target = Period_Of_Target(head.rest);
    if (!target.ok) return null;
    return { ...parsed, action: "history", keyword: target.keyword, code: target.code, period: target.period, tokenList: target.keyword ? [target.keyword] : [] };
  }
  if (head.action === "rank") {
    const rankParsed = Parse_Rank(head.rest);
    return rankParsed ? { ...parsed, ...rankParsed } : null;
  }
  if (head.action === "help") return { ...parsed, action: "help" };
  if (head.action === "search") {
    const keyword = head.rest.trim().replace(/\s+/g, " ");
    return { ...parsed, action: "search", keyword, code: Normalize_Code(keyword), tokenList: keyword ? [keyword] : [] };
  }
  if (head.action === "profile") {
    const keyword = head.rest.trim();
    return { ...parsed, action: "profile", keyword, code: Normalize_Code(keyword), tokenList: keyword ? [keyword] : [] };
  }
  return null;
};

const isFundHashCommand = (text) => Fund_Hash_Reg.test(String(text ?? "").trim());

export { Command_Head, Kairos_Rule_List, Action_Alias_Map, Period_Alias_Map, Period_Days_Map, Normalize_Code, Normalize_Period, Action_Of, Parse_Args, isFundHashCommand };
export default { Kairos_Rule_List, Parse_Args, Normalize_Code, Normalize_Period, isFundHashCommand };
