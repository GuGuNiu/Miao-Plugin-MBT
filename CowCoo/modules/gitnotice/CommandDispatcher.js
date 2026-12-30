import { Normalize_Url, Scan_Local_Repos } from "./UrlNormalizer.js";
import { Is_Group_Manager } from "../infra/Primitives.js";

export const Command_Prefix = "#咕咕牛";
const Group_Id_Reg = /^\d{5,12}$/;

const Scope_Rule_Map = {
  admin: {
    allow: (e) => Is_Group_Manager(e),
    denyTip: "这条指令要群主、管理员或主人才能用"
  },
  master: {
    allow: (e) => Boolean(e.isMaster),
    denyTip: "这条指令只有主人能用"
  }
};

const Event_Kind_Table = [
  { kind: "commit", short: "commit", label: "代码提交", aliases: ["commit", "提交"] },
  { kind: "release", short: "release", label: "新版本", aliases: ["release", "发布", "版本"] },
  { kind: "pull_request", short: "pr", label: "合并请求", aliases: ["pr", "pull", "pull_request", "合并"] },
  { kind: "build", short: "build", label: "构建结果", aliases: ["build", "构建"] },
  { kind: "ci", short: "ci", label: "持续集成", aliases: ["ci", "持续集成", "流水线"] }
];

const Event_Alias_Map = new Map(Event_Kind_Table.flatMap((entry) => entry.aliases.map((alias) => [alias, entry])));

const Event_Verb_Table = { 开: true, 开启: true, on: true, 关: false, 关闭: false, off: false };

const Format_Local_Repo_Label = (item, saved) => {
  const displayName = saved?.alias || item.repoName;
  const tailName = String(item.repoName || "").split("/").pop() || "";
  if (item.dirName && item.dirName.toLowerCase() !== tailName.toLowerCase()) {
    return `${displayName}（${item.dirName}）`;
  }
  return displayName;
};

const Subscribe_Local_Repos = async (e, deps) => {
  const { router, yzPath } = deps;
  const targetGroups = e.group_id ? [String(e.group_id)] : [];

  if (!targetGroups.length && !e.isMaster) {
    await e.reply("私聊订阅要带上群号，比如：#咕咕牛订阅<仓库> <群号>");
    return true;
  }

  const localRepos = Scan_Local_Repos(yzPath);
  if (!localRepos.length) {
    await e.reply("没找到本地仓库。可以直接发：#咕咕牛订阅<仓库名或链接> [群号]");
    return true;
  }

  const addedNames = [];
  const alreadyNames = [];

  for (const item of localRepos) {
    const existing = typeof router?.FindTarget === "function" ? router.FindTarget(item.url) : null;
    const existingGroups = Array.isArray(existing?.groups) ? existing.groups.map(String) : [];
    const isAlreadyBound = targetGroups.length
      ? Boolean(existing) && targetGroups.every((groupId) => existingGroups.includes(groupId))
      : Boolean(existing) && existing.notifyMaster === true;

    if (isAlreadyBound) {
      alreadyNames.push(Format_Local_Repo_Label(item, existing));
      continue;
    }

    const nextNotifyMaster = !targetGroups.length && e.isMaster ? true : existing ? existing.notifyMaster : "default";
    const saved = await router.AddTarget(item, {
      groups: targetGroups,
      alias: existing ? existing.alias : item.repoName,
      notifyMaster: nextNotifyMaster
    });
    addedNames.push(Format_Local_Repo_Label(item, saved));
  }

  if (!addedNames.length) {
    const scopeText = targetGroups.length ? "订阅了本群" : "开了私聊接收";
    await e.reply(`扫描到的 ${localRepos.length} 个仓库都已${scopeText}，不用重复添加。\n发 #咕咕牛推送列表 可查看状态。`);
    return true;
  }

  const targetTitle = targetGroups.length ? "已关联本地仓库" : "已关联本地仓库，私聊接收";
  const lines = [
    `✅ ${targetTitle}（${localRepos.length} 个）`,
    `新增：${addedNames.join("、")}`
  ];
  if (alreadyNames.length) {
    lines.push(`已有：${alreadyNames.join("、")}`);
  }
  lines.push("发 #咕咕牛推送列表 可查看状态。");
  await e.reply(lines.join("\n"));
  return true;
};

const Split_Group_Tokens = (tokens = []) => {
  const groupIds = [];
  const otherTokens = [];
  for (const raw of tokens) {
    const token = String(raw ?? "").trim();
    if (!token) continue;
    const parts = token.split(/[,，、]+/).map((item) => item.trim()).filter(Boolean);
    if (parts.length > 0 && parts.every((part) => Group_Id_Reg.test(part))) {
      for (const part of parts) {
        if (!groupIds.includes(part)) groupIds.push(part);
      }
      continue;
    }
    const trailingGroup = /^(.+?)[,，]([\d,，]+)$/.exec(token);
    if (trailingGroup && trailingGroup[2].split(/[,，]+/).every((part) => Group_Id_Reg.test(part))) {
      otherTokens.push(trailingGroup[1].trim());
      for (const part of trailingGroup[2].split(/[,，]+/)) {
        if (!groupIds.includes(part)) groupIds.push(part);
      }
      continue;
    }
    otherTokens.push(token);
  }
  return { groupIds, otherTokens };
};

const Current_Group_Id = (e) => (e?.group_id ? String(e.group_id) : "");

const Subscribe_Target = async (e, args, deps) => {
  const { router, yzPath } = deps;

  const { groupIds: explicitGroups, otherTokens } = Split_Group_Tokens(args);
  const inputTarget = otherTokens[0];
  if (!inputTarget && explicitGroups.length === 0) {
    return Subscribe_Local_Repos(e, { router, yzPath });
  }
  if (!inputTarget) {
    await e.reply("还差仓库地址，这样发：#咕咕牛订阅<仓库地址> [群号]");
    return true;
  }

  const parsed = Normalize_Url(inputTarget, { yzPath });
  const aliasExisting = !parsed.ok && typeof router?.FindTarget === "function" ? router.FindTarget(inputTarget) : null;
  const normalized = parsed.ok
    ? parsed
    : aliasExisting
      ? { ok: true, url: aliasExisting.url, provider: aliasExisting.provider, repoName: aliasExisting.repoName }
      : parsed;
  if (!normalized.ok) {
    await e.reply(`没认出这个地址：${inputTarget}\n可以发 owner/repo 或完整链接`);
    return true;
  }

  const currentGroupId = Current_Group_Id(e);
  if (!e.isMaster && !currentGroupId) return true;

  const existing = typeof router?.FindTarget === "function"
    ? (router.FindTarget(normalized.url) ?? router.FindTarget(normalized.repoName) ?? aliasExisting)
    : null;

  let targetGroups = explicitGroups;

  if (!e.isMaster) {
    targetGroups = [currentGroupId];
  } else if (!targetGroups.length && currentGroupId) {
    targetGroups = [currentGroupId];
  }

  const nextNotifyMaster = e.isMaster
    ? (!targetGroups.length ? true : "default")
    : existing?.notifyMaster ?? "default";

  const saved = await router.AddTarget(normalized, {
    groups: targetGroups,
    alias: existing ? existing.alias : normalized.repoName,
    notifyMaster: nextNotifyMaster
  });

  const savedGroups = Array.isArray(saved.groups) ? saved.groups.map(String) : [];
  const visibleGroups = e.isMaster ? savedGroups : savedGroups.filter((groupId) => groupId === currentGroupId);
  const groupsDesc = visibleGroups.length ? `群 ${visibleGroups.join(", ")}` : "仅私聊";
  await e.reply(`✅ 已订阅【${saved.alias}】\n平台：${saved.provider.toUpperCase()} · 推送：${groupsDesc}`);
  return true;
};

const Split_Target_Tail = (token = "") => {
  const text = String(token ?? "").trim();
  const allMatch = /^(.+?)(?:[,，\s]*)全部$/.exec(text);
  if (allMatch && allMatch[1].trim()) {
    return { target: allMatch[1].trim(), extraArgs: ["全部"] };
  }
  const groupTail = /^(.+?)[,，]([\d,，]+)$/.exec(text);
  if (groupTail && groupTail[2].split(/[,，]+/).every((item) => Group_Id_Reg.test(item))) {
    return { target: groupTail[1].trim(), extraArgs: [groupTail[2]] };
  }
  return { target: text, extraArgs: [] };
};

const Unsubscribe_Target = async (e, args, deps) => {
  const { router } = deps;

  const { groupIds: explicitGroups, otherTokens } = Split_Group_Tokens(args);
  let removeAll = false;
  const repoTokens = [];

  for (const token of otherTokens) {
    if (token === "全部" || token.toLowerCase() === "all") {
      removeAll = true;
      continue;
    }
    const split = Split_Target_Tail(token);
    repoTokens.push(split.target);
    for (const extra of split.extraArgs) {
      if (extra === "全部") removeAll = true;
      else if (Group_Id_Reg.test(extra)) explicitGroups.push(extra);
    }
  }

  const inputTarget = repoTokens[0];
  if (!inputTarget) {
    await e.reply("格式不对，这样发：#咕咕牛退订<仓库> [群号或全部]");
    return true;
  }

  const currentGroupId = Current_Group_Id(e);
  if (!e.isMaster) {
    if (!currentGroupId) return true;
    explicitGroups.length = 0;
    removeAll = false;
  }

  if (!removeAll && explicitGroups.length === 0 && !currentGroupId && e.isMaster) {
    removeAll = true;
  }
  const targetGroups = e.isMaster
    ? (explicitGroups.length > 0 ? explicitGroups : currentGroupId ? [currentGroupId] : [])
    : [currentGroupId];

  let res = null;
  if (removeAll || targetGroups.length <= 1) {
    res = await router.RemoveTarget(inputTarget, {
      groupId: removeAll ? null : (targetGroups[0] ?? null),
      removeAll
    });
  } else {
    for (const gid of targetGroups) {
      res = await router.RemoveTarget(inputTarget, { groupId: gid, removeAll: false });
      if (!res.ok) break;
    }
  }

  if (!res?.ok) {
    await e.reply(`还没订阅这个仓库：${inputTarget}`);
    return true;
  }

  if (res.removedRepo) {
    await e.reply(`✅ 已取消【${inputTarget}】的全部订阅`);
    return true;
  }

  await e.reply(`✅ 群 [${targetGroups.join(", ")}] 已取消订阅【${inputTarget}】`);
  return true;
};

const Resolve_Verb_Token = (token = "") => {
  const key = String(token ?? "").trim().toLowerCase();
  return Object.hasOwn(Event_Verb_Table, key) ? Event_Verb_Table[key] : null;
};

const Switch_Master_Notify = async (e, args, deps) => {
  const { router } = deps;

  if (args.length === 1) {
    const enable = Resolve_Verb_Token(args[0]);
    if (enable !== null) {
      await router.Apply_Master_Switch("global", enable);
      await e.reply(enable ? "✅ 群里和你的私聊都会收到" : "✅ 之后只发到群里");
      return true;
    }
  }

  if (args.length >= 2) {
    let repoKey = "";
    let enable = null;
    const tailVerb = Resolve_Verb_Token(args[args.length - 1]);
    const headVerb = Resolve_Verb_Token(args[0]);
    if (tailVerb !== null) {
      repoKey = args.slice(0, -1).join(" ").trim();
      enable = tailVerb;
    } else if (headVerb !== null) {
      repoKey = args.slice(1).join(" ").trim();
      enable = headVerb;
    }
    if (repoKey && enable !== null) {
      const res = await router.Apply_Master_Switch(repoKey, enable);
      if (!res.ok) {
        await e.reply(`没找到这个仓库：${repoKey}\n发 #咕咕牛推送列表 看看`);
        return true;
      }
      await e.reply(
        enable
          ? `✅【${repoKey}】群里和你的私聊都会收到`
          : `✅【${repoKey}】之后只发到群里`
      );
      return true;
    }
  }

  await e.reply("格式不对，这样发：#咕咕牛主人推送开/关，或 #咕咕牛主人推送<仓库>开/关");
  return true;
};

const Describe_Event_State = (entry, switches) => `${entry.short} ${entry.label}：${switches?.[entry.kind] === false ? "❌ 关闭" : "✅ 开启"}`;

const Is_Master_Notice_On = (repo, globalOn) => (repo.notifyMaster === "default" ? globalOn !== false : repo.notifyMaster === true);

const Switch_Event_Kind = async (e, args, deps) => {
  const { router } = deps;
  const switches = router.ListTargets().eventSwitches ?? {};

  let rawKindToken = "";
  let verbToken = "";
  if (args.length >= 2 && Resolve_Verb_Token(args[0]) !== null && Resolve_Verb_Token(args[1]) === null) {
    verbToken = String(args[0] ?? "").trim().toLowerCase();
    rawKindToken = String(args[1] ?? "").trim();
  } else {
    rawKindToken = String(args[0] ?? "").trim();
    verbToken = String(args[1] ?? "").trim().toLowerCase();
  }
  const kindToken = rawKindToken.toLowerCase();
  const isAllScope = kindToken === "全部" || kindToken === "all";
  const entry = Event_Alias_Map.get(kindToken) ?? null;

  if (kindToken && !isAllScope && !entry) {
    await e.reply(`不认识 ${rawKindToken}。可用 commit、release、pr、build、ci 或 全部`);
    return true;
  }

  const split = Resolve_Verb_Token(verbToken);
  const scopeName = isAllScope ? "全部推送事件" : entry ? `${entry.short} ${entry.label}` : "";

  if (split === null) {
    if (!kindToken) {
      return Render_Event_Board(e, deps);
    }
    const stateLines = isAllScope ? Event_Kind_Table.map((item) => Describe_Event_State(item, switches)) : [Describe_Event_State(entry, switches)];
    const currentOn = isAllScope ? Event_Kind_Table.every((item) => switches?.[item.kind] !== false) : switches?.[entry.kind] !== false;
    const hint = `要改就这样发：#咕咕牛订阅事件${isAllScope ? "全部" : entry.short}${currentOn ? "关" : "开"}`;
    await e.reply([...stateLines, hint].join("\n"));
    return true;
  }

  const enable = split;
  const res = await router.Apply_Event_Switch(isAllScope ? "all" : entry.kind, enable);
  if (!res.ok) {
    await e.reply("没改成功，稍后再试");
    return true;
  }

  const tail = enable ? "之后会推送" : isAllScope ? "之后五类都不再推送" : "之后这类不再推送";
  await e.reply(`✅ ${scopeName}已${enable ? "开启" : "关闭"}，${tail}`);
  return true;
};

const Push_Help_Command = "仓库推送帮助";

const Render_Push_Help = async (e, args, deps) => {
  const { presenter, Pheme, Hades } = deps;
  const panel = typeof presenter?.Render_Help_Panel === "function" ? await presenter.Render_Help_Panel() : null;

  if (panel && Pheme?.img) {
    try {
      await Pheme.img(e, panel, "推送手册没发出去，再发一次 #仓库推送帮助", Hades);
      return true;
    } catch (err) {
      Hades?.W?.(`推送手册图片发送失败: ${err?.message ?? err}`);
    }
  }

  await e.reply("推送手册没发出来，稍后再试");
  return true;
};

const Render_Event_Board = async (e, deps) => {
  const { presenter, Pheme, Hades } = deps;
  const panel = typeof presenter?.Render_Event_Switch_Panel === "function" ? await presenter.Render_Event_Switch_Panel() : null;

  if (panel && Pheme?.img) {
    try {
      await Pheme.img(e, panel, "事件图没发出去，再发一次 #咕咕牛订阅事件", Hades);
      return true;
    } catch (err) {
      Hades?.W?.(`订阅事件图发送失败: ${err?.message ?? err}`);
    }
  }

  await e.reply("事件图没发出来，稍后再试");
  return true;
};

const Target_Board_Page_Size = 50;
const Board_Page_Reg = /^(?:第)?(\d+)(?:页)?$/i;
const Board_Page_Short_Reg = /^p(?:age)?(\d+)$/i;

const Parse_Board_Page = (args = []) => {
  const joined = args.join("").trim();
  if (!joined) return 1;
  const matched = Board_Page_Reg.exec(joined) || Board_Page_Short_Reg.exec(joined);
  const parsed = matched ? Number.parseInt(matched[1], 10) : 1;
  return parsed > 0 ? parsed : 1;
};

const Describe_Target_Board = (list = {}, checkInterval = 15, page = 1) => {
  const allRepos = list.repos || [];
  const totalPages = Math.max(1, Math.ceil(allRepos.length / Target_Board_Page_Size));
  const currentPage = Math.min(totalPages, Math.max(1, Number(page) || 1));
  const start = (currentPage - 1) * Target_Board_Page_Size;
  const repos = allRepos.slice(start, start + Target_Board_Page_Size);
  const pageTag = totalPages > 1 ? ` · 第 ${currentPage}/${totalPages} 页` : "";

  const lines = [
    `【仓库推送】共 ${allRepos.length} 个仓库${pageTag}`,
    `私聊：${list.masterNotify ? "✅" : "❌"}`,
    `事件：${Event_Kind_Table.map((entry) => `${entry.short} ${list.eventSwitches?.[entry.kind] === false ? "❌" : "✅"}`).join(" · ")}`,
    `巡检：${list.autoCheck ? `✅ 每 ${checkInterval} 分钟` : "⏸ 已暂停"}`
  ];

  for (const repo of repos) {
    const groupsStr = repo.groups?.length ? repo.groups.join(",") : "无";
    const masterStr = repo.notifyMaster === "default" ? "跟随全局" : repo.notifyMaster ? "开" : "关";
    const nobodyReceives = !repo.groups?.length && !Is_Master_Notice_On(repo, list.masterNotify);
    lines.push(`📦 ${repo.alias || repo.repoName}（${repo.provider.toUpperCase()}）`);
    lines.push(`   群：[${groupsStr}] · 私聊：${masterStr}${nobodyReceives ? " · ⚠ 没人收" : ""}`);
  }

  if (totalPages > 1 && currentPage < totalPages) {
    lines.push(`发 #咕咕牛推送列表 ${currentPage + 1} 看下一页`);
  }

  return lines.join("\n");
};

const Render_Target_Board = async (e, args, deps) => {
  const { router, presenter, Pheme, Hades } = deps;

  const list = router.ListTargets();
  const repos = list.repos || [];

  if (!repos.length) {
    await e.reply("还没有订阅仓库\n发 #咕咕牛订阅<仓库> [群号] 添加");
    return true;
  }

  const page = Parse_Board_Page(args);
  const panel =
    typeof presenter?.Render_Target_Board_Panel === "function" ? await presenter.Render_Target_Board_Panel({ page }) : null;

  if (panel && Pheme?.img) {
    try {
      await Pheme.img(e, panel, "推送列表图没发出去，再发一次 #咕咕牛推送列表", Hades);
      return true;
    } catch (err) {
      Hades?.W?.(`推送列表图发送失败: ${err?.message ?? err}`);
    }
  }

  const interval = typeof router.Interval_Minutes === "function" ? router.Interval_Minutes() : 15;
  await e.reply(Describe_Target_Board(list, interval, page));
  return true;
};

export const Command_Rule_Table = [
  { name: "subscribe-rule", aliases: ["订阅", "监听"], scope: "admin", attached: "target", run: Subscribe_Target },
  { name: "unsubscribe-rule", aliases: ["退订", "取消订阅", "取消推送"], scope: "admin", attached: "target", run: Unsubscribe_Target },
  { name: "master-notify-rule", aliases: ["主人推送"], scope: "master", attached: true, run: Switch_Master_Notify },
  { name: "event-switch-rule", aliases: ["订阅事件", "事件开关"], scope: "master", attached: true, run: Switch_Event_Kind },
  { name: "target-board-rule", aliases: ["推送", "推送列表", "仓库推送"], attached: "page", run: Render_Target_Board },
  { name: "push-help-rule", aliases: ["仓库推送帮助", "推送帮助", "推送手册"], run: Render_Push_Help }
];

const Command_Alias_Map = new Map(Command_Rule_Table.flatMap((rule) => rule.aliases.map((alias) => [alias, rule])));

export const Resolve_Command_Rule = (action = "") => Command_Alias_Map.get(action) ?? null;

const Standalone_Command_Table = [{ word: Push_Help_Command, run: Render_Push_Help }];

export const Standalone_Command_Word_List = Standalone_Command_Table.map((entry) => entry.word);

const Resolve_Standalone_Command = (rawMsg = "") => Standalone_Command_Table.find((entry) => rawMsg === "#" + entry.word) ?? null;

const Event_Head_Alias_List = [...Event_Alias_Map.keys(), "全部", "all"].sort((left, right) => right.length - left.length);

const Split_Attached_Args = (rest = "") => {
  const text = rest.trim();
  if (!text) return [];
  if (Resolve_Verb_Token(text) !== null) return [text];

  const verbHead = /^(开启|关闭|开(?!启)|关(?!闭))([\s\S]+)$/.exec(text);
  if (verbHead && verbHead[2].trim()) return [verbHead[2].trim(), verbHead[1]];

  const verbTail = /^([\s\S]*?)(开启|关闭|(?<!开)开|(?<!关)关)$/.exec(text);
  if (verbTail && verbTail[1].trim()) return [verbTail[1].trim(), verbTail[2]];

  const asciiVerbTail = /^([\s\S]+?)(off|on)$/i.exec(text);
  if (asciiVerbTail && Event_Head_Alias_List.includes(asciiVerbTail[1].trim().toLowerCase())) {
    return [asciiVerbTail[1].trim(), asciiVerbTail[2].toLowerCase()];
  }

  const asciiVerbHead = /^(off|on)([\s\S]+)$/i.exec(text);
  if (asciiVerbHead && Event_Head_Alias_List.includes(asciiVerbHead[2].trim().toLowerCase())) {
    return [asciiVerbHead[2].trim(), asciiVerbHead[1].toLowerCase()];
  }

  const asciiHead = /^([A-Za-z_]+)([\s\S]*)$/.exec(text);
  if (asciiHead && asciiHead[2].trim()) return [asciiHead[1], asciiHead[2].trim()];

  return [text];
};

const Resolve_Attached_Command = (token = "") => {
  const matched = Command_Rule_Table.filter((rule) => Boolean(rule.attached))
    .flatMap((rule) => rule.aliases.map((alias) => ({ rule, alias })))
    .filter((entry) => token.length > entry.alias.length && token.startsWith(entry.alias))
    .sort((left, right) => right.alias.length - left.alias.length)[0];
  if (!matched) return null;
  const rest = token.slice(matched.alias.length);
  if (matched.rule.attached === "page") {
    const pageText = rest.trim();
    if (!Board_Page_Reg.test(pageText) && !Board_Page_Short_Reg.test(pageText)) return null;
    return { rule: matched.rule, args: [pageText] };
  }
  if (matched.rule.attached === "target") {
    const split = Split_Target_Tail(rest);
    return { rule: matched.rule, args: [split.target, ...split.extraArgs] };
  }
  return { rule: matched.rule, args: Split_Attached_Args(rest) };
};

const GitNotice_Filler_Reg = /(?:请帮我|帮我|帮忙|麻烦|能不能|可不可以|把|将|一下|一下子|下|掉|的|给|机器人|群里|通知|提醒|消息)/g;

export function Strip_GitNotice_Filler(commandText = "") {
  return String(commandText || "")
    .replace(/[？?！!。，,、~～]+/g, " ")
    .replace(GitNotice_Filler_Reg, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function CommandDispatcher(ctx = {}) {
  const { router = null, presenter = null, yzPath = "", Hades = null, Pheme = null } = ctx;
  const deps = { router, presenter, yzPath, Hades, Pheme };

  const Parse_Matched_Entry = (commandText = "") => {
    const parts = commandText.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return null;
    const exactRule = Resolve_Command_Rule(parts[0]);
    const entry = exactRule ? { rule: exactRule, args: parts.slice(1) } : Resolve_Attached_Command(parts[0]);
    if (entry && !exactRule) entry.args.push(...parts.slice(1));
    return entry;
  };

  const Execute_Rule_Entry = async (e, entry) => {
    const rule = entry.rule;
    const scope = Scope_Rule_Map[rule.scope];
    if (scope && !scope.allow(e)) {
      await e.reply(scope.denyTip);
      return true;
    }
    return rule.run(e, entry.args, deps);
  };

  const RouteCommand = async (e) => {
    if (!e || typeof e.msg !== "string") return false;

    const rawMsg = e.msg.trim();
    const standalone = Resolve_Standalone_Command(rawMsg);
    if (standalone) return standalone.run(e, [], deps);

    if (!rawMsg.startsWith(Command_Prefix)) return false;

    const commandText = rawMsg.slice(Command_Prefix.length).trim();
    if (!commandText) return false;

    const entry = Parse_Matched_Entry(commandText);
    if (entry) return Execute_Rule_Entry(e, entry);

    const cleanedText = Strip_GitNotice_Filler(commandText);
    if (cleanedText && cleanedText !== commandText) {
      const cleanedEntry = Parse_Matched_Entry(cleanedText);
      if (cleanedEntry) return Execute_Rule_Entry(e, cleanedEntry);
    }

    return false;
  };

  const DispatchIntent = async (e, intentData = {}) => {
    const intent = String(intentData?.intent ?? "").trim();
    if (!intent || intent === "none") return false;

    const handlerMap = {
      subscribe: () => {
        const rule = Resolve_Command_Rule("订阅");
        const args = [intentData.target, ...(intentData.groupIds ?? [])].filter(Boolean);
        return Execute_Rule_Entry(e, { rule, args });
      },
      unsubscribe: () => {
        const rule = Resolve_Command_Rule("退订");
        const args = [intentData.target, ...(intentData.allTargets ? ["全部"] : []), ...(intentData.groupIds ?? [])].filter(Boolean);
        return Execute_Rule_Entry(e, { rule, args });
      },
      master_notify: () => {
        const rule = Resolve_Command_Rule("主人推送");
        const verb = intentData.enabled ? "开启" : "关闭";
        const args = intentData.target ? [intentData.target, verb] : [verb];
        return Execute_Rule_Entry(e, { rule, args });
      },
      event_switch: () => {
        const rule = Resolve_Command_Rule("订阅事件");
        const scope = intentData.allEvents ? "全部" : intentData.eventKind || "";
        const verb = typeof intentData.enabled === "boolean" ? (intentData.enabled ? "开启" : "关闭") : "";
        const args = [scope, verb].filter(Boolean);
        return Execute_Rule_Entry(e, { rule, args });
      },
      push_list: () => {
        const rule = Resolve_Command_Rule("推送列表");
        const args = intentData.page > 1 ? [String(intentData.page)] : [];
        return Execute_Rule_Entry(e, { rule, args });
      },
      help: () => {
        const rule = Resolve_Command_Rule("推送帮助");
        return Execute_Rule_Entry(e, { rule, args: [] });
      }
    };

    const runner = handlerMap[intent];
    return runner ? runner() : false;
  };

  const CheckIntentPermission = (e, intentName) => {
    const ruleMap = {
      subscribe: "订阅",
      unsubscribe: "退订",
      master_notify: "主人推送",
      event_switch: "订阅事件"
    };
    const rule = Resolve_Command_Rule(ruleMap[intentName] ?? "");
    const scope = rule ? Scope_Rule_Map[rule.scope] : null;
    if (!scope) return { allowed: true };
    return scope.allow(e) ? { allowed: true } : { allowed: false, denyTip: scope.denyTip };
  };

  const CommandSource = {
    RouteCommand,
    DispatchIntent,
    CheckIntentPermission
  };

  return CommandSource;
}

export default {
  Command_Prefix,
  CommandDispatcher,
  Command_Rule_Table,
  Resolve_Command_Rule,
  Standalone_Command_Word_List
};