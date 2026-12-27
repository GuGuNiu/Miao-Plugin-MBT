import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { Seal_Text, Unseal_Text } from "../infra/Calypso.js";

const Nemesis_Command_Head = "#咕咕牛违禁词";
const Nemesis_Help_Command = "#安全审计帮助";
const Nemesis_Help_Alias = "#违禁词帮助";
const Nemesis_Help_Tpl = "help/nemesis_help.html";
const Nemesis_Help_Width = 920;
const Nemesis_Help_Fallback_Text = "安全审计手册没画出来，稍后再发一次 #安全审计帮助。";
const Nemesis_Global_Key = "global";
const Nemesis_Default_Config = { block: true, warn: false, recall: false };
const Nemesis_Seal_Seed = 0x6a;
const Nemesis_Warn_Text = "这条消息包含违规内容，已经处理了。";
const Nemesis_Deny_Text = "这个设置只有群主、管理员或主人能改。";
const Nemesis_Help_Text = [
  "#咕咕牛违禁词 状态",
  "#咕咕牛违禁词 拦截|警告|撤回 开|关",
  "#咕咕牛违禁词 添加|删除 词",
  "#咕咕牛违禁词 清空",
  "#咕咕牛违禁词 统计",
  "#咕咕牛违禁词 重置"
].join("\n");
const Nemesis_Ignore_Pat = /[\s\u200b-\u200f\u2060\ufeff]/g;
const Nemesis_Fullwidth_Pat = /[\uff01-\uff5e]/g;
const Nemesis_Deal_Symbol = Symbol.for("Yz.CowCoo.MBT.Nemesis.Deal.v1");
const Nemesis_Legacy_Deal_Symbol = Symbol.for("Yz.CowCoo.MBT." + "Cerberus" + "Guard.Deal.v1");
const Nemesis_Warn_Cooldown_Ms = 5000;
const Nemesis_Group_Cache_Max = 200;
const Nemesis_Scope_Cache_Max = 500;
const Nemesis_Scope_TTL_Ms = 5 * 60 * 1000;

const Word_Key = (word) => crypto.createHash("sha256").update(String(word ?? "")).digest("hex");

const Shards_To_Text = (shards) => (Array.isArray(shards) ? shards.join("") : String(shards ?? ""));

const Build_Automaton = (entries = []) => {
  const root = { next: new Map(), fail: null, out: [] };
  root.fail = root;
  for (const entry of entries) {
    const word = String(entry?.word ?? "");
    if (!word) continue;
    let node = root;
    for (const ch of word) {
      let child = node.next.get(ch);
      if (!child) {
        child = { next: new Map(), fail: root, out: [] };
        node.next.set(ch, child);
      }
      node = child;
    }
    node.out.push({ category: entry.category, wordKey: entry.wordKey });
  }
  const queue = [...root.next.values()];
  for (let i = 0; i < queue.length; i++) {
    const head = queue[i];
    for (const [ch, child] of head.next) {
      let fall = head.fail;
      while (fall !== root && !fall.next.has(ch)) fall = fall.fail;
      const target = fall.next.get(ch);
      if (target && target !== child) child.fail = target;
      child.out.push(...child.fail.out);
      queue.push(child);
    }
  }
  return root;
};

const Match_Automaton = (root, text) => {
  if (!root || !text) return null;
  let node = root;
  for (const ch of text) {
    while (node !== root && !node.next.has(ch)) node = node.fail;
    node = node.next.get(ch) ?? root;
    if (node.out.length > 0) return node.out[0];
  }
  return null;
};

const Text_Of_Event = (e) => {
  const parts = [];
  if (Array.isArray(e?.message)) {
    for (const seg of e.message) {
      if (seg?.type === "text" && typeof seg.text === "string") parts.push(seg.text);
    }
  }
  if (parts.length > 0) return parts.join("");
  return typeof e?.raw_message === "string" ? e.raw_message : "";
};

const isAtBot = (e) =>
  Array.isArray(e?.message) &&
  e.message.some((seg) => seg?.type === "at" && String(seg.qq) === String(e.self_id));

const isGroupMessage = (e) => e?.message_type === "group" || Boolean(e?.group_id);

const isGroupRole = (value) => {
  const role = String(value ?? "").trim().toLowerCase();
  return role === "owner" || role === "admin";
};

const Command_Text = (text) => String(text ?? "").trim().replace(/^[＃井]/, "#");

export function Nemesis(ctx = {}) {
  const {
    getStore = () => null,
    YzPath = "",
    toFileUrl = (file) => pathToFileURL(file).href,
    Morpheus = null,
    Pheme = null,
    MiaoPluginMBT = null,
    Hades = null,
    DocHub = null
  } = ctx;

  let cfg = null;
  let loaderRef = null;
  let originalDeal = null;
  let dealToken = null;
  let installed = false;
  let t2sMap = new Map();
  let builtinEntries = [];
  let baseRoot = null;
  let globalEntries = [];
  const groupRootCache = new Map();
  const warnStampMap = new Map();
  const scopeRowCache = new Map();

  const Store = () => {
    try {
      return getStore?.() ?? null;
    } catch {
      return null;
    }
  };

  const Normalize_Text = (raw) => {
    const collapsed = String(raw ?? "")
      .replace(Nemesis_Ignore_Pat, "")
      .replace(Nemesis_Fullwidth_Pat, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
    if (!t2sMap.size) return collapsed;
    let out = "";
    for (const ch of collapsed) out += t2sMap.get(ch) ?? ch;
    return out;
  };

  const Load_T2S = (sealed) => {
    const pairs = Unseal_Text(sealed);
    const map = new Map();
    for (let i = 0; i + 1 < pairs.length; i += 2) {
      const from = pairs[i];
      const to = pairs[i + 1];
      if (from && to && from !== to) map.set(from, to);
    }
    return map;
  };

  const Load_Lexicon = () => {
    const lexiconPath = new URL("./nemesis_lexicon.json", import.meta.url);
    const data = JSON.parse(fs.readFileSync(lexiconPath, "utf8"));
    t2sMap = Load_T2S(data?.t2s);
    const entries = [];
    const seen = new Set();
    for (const group of Array.isArray(data?.groups) ? data.groups : []) {
      const category = String(group?.key ?? "custom") || "custom";
      for (const shards of Array.isArray(group?.words) ? group.words : []) {
        const word = Normalize_Text(Unseal_Text(shards));
        if (!word) continue;
        const wordKey = Word_Key(word);
        if (seen.has(wordKey)) continue;
        seen.add(wordKey);
        entries.push({ category, wordKey, word });
      }
    }
    builtinEntries = entries;
  };

  const Custom_Entries = (rows = []) => {
    const entries = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      const word = Normalize_Text(Unseal_Text(row?.word_seal));
      if (!word) continue;
      entries.push({ category: String(row?.category ?? "custom") || "custom", wordKey: String(row?.word_key ?? "") || Word_Key(word), word });
    }
    return entries;
  };

  const Rebuild_Base = async () => {
    const store = Store();
    let rows = [];
    try {
      if (typeof store?.GD_Word_List === "function") rows = await store.GD_Word_List(Nemesis_Global_Key);
    } catch {}
    globalEntries = Custom_Entries(rows);
    const merged = new Map();
    for (const entry of [...builtinEntries, ...globalEntries]) merged.set(entry.wordKey, entry);
    baseRoot = Build_Automaton([...merged.values()]);
    return baseRoot;
  };

  const Group_Root = async (gid) => {
    const key = String(gid ?? "");
    if (!key) return null;
    if (groupRootCache.has(key)) return groupRootCache.get(key);
    const store = Store();
    let rows = [];
    try {
      if (typeof store?.GD_Word_List === "function") rows = await store.GD_Word_List(key);
    } catch {}
    const entries = Custom_Entries(rows);
    const root = entries.length > 0 ? Build_Automaton(entries) : null;
    if (groupRootCache.size >= Nemesis_Group_Cache_Max) {
      const first = groupRootCache.keys().next().value;
      if (first !== undefined) groupRootCache.delete(first);
    }
    groupRootCache.set(key, root);
    return root;
  };

  const Load_Cfg = async () => {
    if (!YzPath) return null;
    try {
      const url = toFileUrl(path.join(YzPath, "lib", "config", "config.js"));
      const mod = await import(url);
      return mod?.default ?? mod ?? null;
    } catch {
      return null;
    }
  };

  const Load_Loader = async () => {
    if (!YzPath) return null;
    try {
      const url = toFileUrl(path.join(YzPath, "lib", "plugins", "loader.js"));
      const mod = await import(url);
      return mod?.default ?? null;
    } catch {
      return null;
    }
  };

  const isMaster = (e) => {
    if (e?.isMaster === true) return true;
    try {
      const ids = cfg?.master?.[String(e?.self_id)];
      return Array.isArray(ids) && ids.map(String).includes(String(e?.user_id));
    } catch {
      return false;
    }
  };

  const isGroupManager = (e) => {
    if (!isGroupMessage(e)) return false;
    return Boolean(
      e.member?.is_owner === true ||
        e.member?.is_admin === true ||
        e.sender?.is_owner === true ||
        e.sender?.is_admin === true ||
        isGroupRole(e.member?.role) ||
        isGroupRole(e.sender?.role)
    );
  };

  const isCommandAllowed = (e, text) => {
    if (!isGroupMessage(e)) return true;
    let groupCfg = null;
    try {
      groupCfg = cfg?.getGroup?.(e.self_id, e.group_id) ?? null;
    } catch {
      groupCfg = null;
    }
    if (!groupCfg || groupCfg.onlyReplyAt === 0 || !groupCfg.botAlias) return true;
    if (groupCfg.onlyReplyAt === 2 && isMaster(e)) return true;
    if (isAtBot(e)) return true;
    const aliases = Array.isArray(groupCfg.botAlias) ? groupCfg.botAlias : [groupCfg.botAlias];
    const raw = String(text ?? "").trim();
    return aliases.some((alias) => alias && raw.startsWith(alias));
  };

  const Reply_Text = async (e, text) => {
    try {
      if (typeof e?.reply === "function") return await e.reply(text);
      if (typeof e?.group?.sendMsg === "function") return await e.group.sendMsg(text);
      if (typeof e?.friend?.sendMsg === "function") return await e.friend.sendMsg(text);
    } catch {}
    return false;
  };

  const Read_Scope_Cached = async (store, key) => {
    if (typeof store?.GD_Scope_Get !== "function") return null;
    const cacheKey = String(key ?? "");
    const now = Date.now();
    const hit = scopeRowCache.get(cacheKey);
    if (hit && hit.storeRef === store && hit.expireAt > now) {
      scopeRowCache.delete(cacheKey);
      scopeRowCache.set(cacheKey, hit);
      return hit.row;
    }
    const row = await store.GD_Scope_Get(cacheKey);
    if (scopeRowCache.size >= Nemesis_Scope_Cache_Max) {
      for (const [entryKey, item] of scopeRowCache.entries()) {
        if (item.expireAt <= now) scopeRowCache.delete(entryKey);
      }
      while (scopeRowCache.size >= Nemesis_Scope_Cache_Max) {
        const oldest = scopeRowCache.keys().next().value;
        if (oldest === undefined) break;
        scopeRowCache.delete(oldest);
      }
    }
    scopeRowCache.delete(cacheKey);
    scopeRowCache.set(cacheKey, { storeRef: store, row: row ?? null, expireAt: now + Nemesis_Scope_TTL_Ms });
    return row ?? null;
  };

  const Effective_Config = async (gid) => {
    const store = Store();
    let globalRow = null;
    let groupRow = null;
    try {
      if (typeof store?.GD_Scope_Get === "function") {
        globalRow = await Read_Scope_Cached(store, Nemesis_Global_Key);
        groupRow = gid ? await Read_Scope_Cached(store, String(gid)) : null;
      }
    } catch {}
    const pick = (groupValue, globalValue, fallback) => {
      if (groupValue !== null && groupValue !== undefined) return Boolean(groupValue);
      if (globalValue !== null && globalValue !== undefined) return Boolean(globalValue);
      return fallback;
    };
    return {
      block: pick(groupRow?.block_enabled, globalRow?.block_enabled, Nemesis_Default_Config.block),
      warn: pick(groupRow?.warn_enabled, globalRow?.warn_enabled, Nemesis_Default_Config.warn),
      recall: pick(groupRow?.recall_enabled, globalRow?.recall_enabled, Nemesis_Default_Config.recall)
    };
  };

  const Match_Text = async (gid, text) => {
    const normalized = Normalize_Text(text);
    if (!normalized) return null;
    const base = Match_Automaton(baseRoot, normalized);
    if (base) return base;
    if (!gid) return null;
    const root = await Group_Root(gid);
    return root ? Match_Automaton(root, normalized) : null;
  };

  const Record_Hit = async (e, match) => {
    const store = Store();
    try {
      if (typeof store?.GD_Hit_Bump === "function") {
        await store.GD_Hit_Bump(String(e.group_id ?? ""), String(e.user_id ?? ""), match.wordKey, match.category);
      }
    } catch {}
  };

  const Apply_Actions = async (e, config) => {
    if (config.recall) {
      try {
        if (typeof e?.group?.recallMsg === "function" && e?.message_id) await e.group.recallMsg(e.message_id);
      } catch {}
    }
    if (config.warn) {
      const key = `${e?.group_id ?? ""}:${e?.user_id ?? ""}`;
      const now = Date.now();
      const last = warnStampMap.get(key) ?? 0;
      if (now - last >= Nemesis_Warn_Cooldown_Ms) {
        warnStampMap.set(key, now);
        if (warnStampMap.size > 500) {
          const first = warnStampMap.keys().next().value;
          if (first !== undefined) warnStampMap.delete(first);
        }
        await Reply_Text(e, Nemesis_Warn_Text);
      }
    }
  };

  const Scope_Of = (e, master) => {
    if (master) return Nemesis_Global_Key;
    return String(e?.group_id ?? "");
  };

  const Add_Words = async (scopeKey, rawWords, operator) => {
    const store = Store();
    const words = rawWords.map((word) => Normalize_Text(word)).filter(Boolean);
    let added = 0;
    for (const word of words) {
      const wordKey = Word_Key(word);
      const wordSeal = Shards_To_Text(Seal_Text(word, Nemesis_Seal_Seed));
      let ok = false;
      try {
        if (typeof store?.GD_Word_Add === "function") {
          ok = await store.GD_Word_Add(scopeKey, { word_key: wordKey, word_seal: wordSeal, category: "custom", created_at: Date.now(), created_by: operator });
        }
      } catch {
        ok = false;
      }
      if (ok) added += 1;
    }
    if (added > 0) {
      if (scopeKey === Nemesis_Global_Key) await Rebuild_Base();
      else groupRootCache.delete(scopeKey);
    }
    return added;
  };

  const Delete_Words = async (scopeKey, rawWords) => {
    const store = Store();
    const words = rawWords.map((word) => Normalize_Text(word)).filter(Boolean);
    let removed = 0;
    for (const word of words) {
      let ok = false;
      try {
        if (typeof store?.GD_Word_Delete === "function") ok = await store.GD_Word_Delete(scopeKey, Word_Key(word));
      } catch {
        ok = false;
      }
      if (ok) removed += 1;
    }
    if (removed > 0) {
      if (scopeKey === Nemesis_Global_Key) await Rebuild_Base();
      else groupRootCache.delete(scopeKey);
    }
    return removed;
  };

  const Clear_Words = async (scopeKey) => {
    const store = Store();
    let count = 0;
    try {
      if (typeof store?.GD_Word_Clear === "function") count = Number(await store.GD_Word_Clear(scopeKey)) || 0;
    } catch {
      count = 0;
    }
    if (count > 0) {
      if (scopeKey === Nemesis_Global_Key) await Rebuild_Base();
      else groupRootCache.delete(scopeKey);
    }
    return count;
  };

  const Word_Count = async (scopeKey) => {
    const store = Store();
    try {
      if (typeof store?.GD_Word_List === "function") {
        const rows = await store.GD_Word_List(scopeKey);
        return Array.isArray(rows) ? rows.length : 0;
      }
    } catch {}
    return 0;
  };

  const Route_Command = async (e, text, master, manager) => {
    if (!master && !manager) {
      await Reply_Text(e, Nemesis_Deny_Text);
      return true;
    }
    const scopeKey = Scope_Of(e, master);
    if (!scopeKey) {
      await Reply_Text(e, Nemesis_Deny_Text);
      return true;
    }
    const rest = Command_Text(text).slice(Nemesis_Command_Head.length).trim();
    const parts = rest ? rest.split(/\s+/) : [];
    const action = parts[0] || "状态";
    const args = parts.slice(1);
    const operator = String(e?.user_id ?? "");
    const store = Store();
    if (action === "状态" || action === "status") {
      const config = await Effective_Config(master ? "" : String(e.group_id ?? ""));
      const words = await Word_Count(scopeKey);
      let hits = 0;
      try {
        if (typeof store?.GD_Hit_Total === "function") hits = Number(await store.GD_Hit_Total(master ? null : String(e.group_id ?? ""))) || 0;
      } catch {}
      const scopeText = master ? "全局" : `本群（${scopeKey}）`;
      await Reply_Text(
        e,
        [
          `${scopeText}违禁词设置`,
          `拦截：${config.block ? "开" : "关"} · 警告：${config.warn ? "开" : "关"} · 撤回：${config.recall ? "开" : "关"}`,
          `自定义词条：${words} 条 · 累计触发：${hits} 次`
        ].join("\n")
      );
      return true;
    }
    if (action === "拦截" || action === "警告" || action === "撤回") {
      const valueText = String(args[0] ?? "").trim();
      if (valueText !== "开" && valueText !== "关") {
        await Reply_Text(e, `要写成「${action} 开」或「${action} 关」。`);
        return true;
      }
      const field = action === "拦截" ? "block_enabled" : action === "警告" ? "warn_enabled" : "recall_enabled";
      let ok = false;
      try {
        if (typeof store?.GD_Scope_Set === "function") ok = await store.GD_Scope_Set(scopeKey, { [field]: valueText === "开" ? 1 : 0 }, operator);
        if (ok) scopeRowCache.delete(String(scopeKey));
      } catch {
        ok = false;
      }
      const scopeText = master ? "全局" : "本群";
      await Reply_Text(e, ok ? `${scopeText}${action}已${valueText === "开" ? "打开" : "关闭"}。` : "设置没写进去，稍后再发一次试试。");
      return true;
    }
    if (action === "添加") {
      if (args.length === 0) {
        await Reply_Text(e, "要写成「添加 词」，可以一次写多个词，用空格隔开。");
        return true;
      }
      const added = await Add_Words(scopeKey, args, operator);
      const total = await Word_Count(scopeKey);
      await Reply_Text(e, added > 0 ? `已加入 ${added} 条，自定义词库现在有 ${total} 条。` : `这些词已经在词库里了，现在共 ${total} 条。`);
      return true;
    }
    if (action === "删除") {
      if (args.length === 0) {
        await Reply_Text(e, "要写成「删除 词」。");
        return true;
      }
      const removed = await Delete_Words(scopeKey, args);
      const total = await Word_Count(scopeKey);
      await Reply_Text(e, removed > 0 ? `已删除 ${removed} 条，自定义词库现在有 ${total} 条。` : `词库里没有这些词，现在共 ${total} 条。`);
      return true;
    }
    if (action === "清空") {
      const count = await Clear_Words(scopeKey);
      await Reply_Text(e, count > 0 ? `已清空 ${count} 条自定义词。` : "自定义词库本来就是空的。");
      return true;
    }
    if (action === "统计") {
      let rows = [];
      try {
        if (typeof store?.GD_Hit_TopGlobal === "function" && master) rows = await store.GD_Hit_TopGlobal(10);
        else if (typeof store?.GD_Hit_TopByGroup === "function") rows = await store.GD_Hit_TopByGroup(String(e.group_id ?? ""), 10);
      } catch {
        rows = [];
      }
      if (!Array.isArray(rows) || rows.length === 0) {
        await Reply_Text(e, master ? "还没有触发记录。" : "本群还没有触发记录。");
        return true;
      }
      const lines = rows.map((row, index) => `${index + 1}. ${row.uid}：${row.hits} 次`);
      await Reply_Text(e, `${master ? "全局触发排行" : "本群触发排行"}\n${lines.join("\n")}`);
      return true;
    }
    if (action === "重置") {
      let ok = false;
      try {
        if (master) {
          ok = typeof store?.GD_Scope_Delete === "function" ? await store.GD_Scope_Delete(Nemesis_Global_Key) : false;
          if (typeof store?.GD_Scope_Set === "function") await store.GD_Scope_Set(Nemesis_Global_Key, { block_enabled: 1, warn_enabled: 0, recall_enabled: 0 }, operator);
          scopeRowCache.delete(Nemesis_Global_Key);
        } else {
          ok = typeof store?.GD_Scope_Delete === "function" ? await store.GD_Scope_Delete(scopeKey) : false;
          scopeRowCache.delete(String(scopeKey));
        }
      } catch {
        ok = false;
      }
      await Reply_Text(e, master ? "全局设置已恢复默认。" : ok ? "本群设置已恢复为跟随全局。" : "本群本来就没有单独设置。");
      return true;
    }
    await Reply_Text(e, Nemesis_Help_Text);
    return true;
  };

  const Render_Help = async (e) => {
    try {
      if (typeof Morpheus?.shot !== "function") throw new Error("渲染器还没就绪");
      const buffer = await Morpheus.shot("Nemesis-Help", {
        tplName: Nemesis_Help_Tpl,
        data: { width: Nemesis_Help_Width },
        width: Nemesis_Help_Width,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });
      if (!buffer) throw new Error("渲染结果是空的");
      const seg = typeof MiaoPluginMBT?.ToImgSeg === "function" ? MiaoPluginMBT.ToImgSeg(buffer) : buffer;
      if (!seg || typeof Pheme?.send !== "function") throw new Error("图片没准备好");
      const sent = await Pheme.send(e, seg);
      if (sent === false) throw new Error("图片没发出去");
      return true;
    } catch (err) {
      if (DocHub?.report) {
        await DocHub.report(e, "安全审计帮助", err, "", Hades).catch(() => {
          Hades?.E?.("安全审计帮助渲染失败:", err);
        });
      } else {
        Hades?.E?.("安全审计帮助渲染失败:", err);
      }
      await Reply_Text(e, Nemesis_Help_Fallback_Text);
      return true;
    }
  };

  const Screen_Event = async (e) => {
    if (!e || e.post_type !== "message") return false;
    if (String(e.user_id ?? "") === String(e.self_id ?? "")) return false;
    const text = Text_Of_Event(e);
    if (!text) return false;
    const master = isMaster(e);
    const manager = master || isGroupManager(e);
    const commandText = Command_Text(text);
    if (commandText === Nemesis_Help_Command || commandText === Nemesis_Help_Alias) {
      if (!isCommandAllowed(e, text)) return false;
      return await Render_Help(e);
    }
    if (commandText.startsWith(Nemesis_Command_Head)) {
      if (!isCommandAllowed(e, text)) return false;
      try {
        await Route_Command(e, text, master, manager);
      } catch (err) {
        if (DocHub?.report) {
          await DocHub.report(e, "安全审计指令", err, "", Hades).catch(() => {
            Hades?.E?.("安全审计指令执行失败:", err);
          });
        } else {
          Hades?.E?.("安全审计指令执行失败:", err);
        }
        await Reply_Text(e, "这条指令没处理成功，稍后再发一次试试。");
      }
      return true;
    }
    if (!isGroupMessage(e)) return false;
    if (manager) return false;
    const match = await Match_Text(String(e.group_id ?? ""), text);
    if (!match) return false;
    const config = await Effective_Config(String(e.group_id ?? ""));
    await Record_Hit(e, match);
    await Apply_Actions(e, config);
    return config.block === true;
  };

  const Install_Deal = async () => {
    const loader = await Load_Loader();
    if (!loader || typeof loader.deal !== "function") return false;
    for (const symbol of [Nemesis_Legacy_Deal_Symbol, Nemesis_Deal_Symbol]) {
      const previous = loader[symbol];
      if (previous && typeof previous.original === "function") {
        loader.deal = previous.original;
        delete loader[symbol];
      }
    }
    const original = loader.deal;
    const token = crypto.randomUUID();
    const wrapped = async function (e) {
      try {
        if (await Screen_Event(e)) return;
      } catch {}
      return original.call(this, e);
    };
    loader[Nemesis_Deal_Symbol] = { original, token };
    loader.deal = wrapped;
    loaderRef = loader;
    originalDeal = original;
    dealToken = token;
    installed = true;
    return true;
  };

  const Uninstall_Deal = () => {
    try {
      if (loaderRef && loaderRef[Nemesis_Deal_Symbol]?.token === dealToken) {
        loaderRef.deal = originalDeal;
        delete loaderRef[Nemesis_Deal_Symbol];
      }
    } catch {}
    installed = false;
    loaderRef = null;
    originalDeal = null;
    dealToken = null;
  };

  const init = async () => {
    cfg = await Load_Cfg();
    Load_Lexicon();
    scopeRowCache.clear();
    await Rebuild_Base();
    await Install_Deal();
    return true;
  };

  const dispose = () => {
    Uninstall_Deal();
    groupRootCache.clear();
    warnStampMap.clear();
    scopeRowCache.clear();
    baseRoot = null;
    builtinEntries = [];
    globalEntries = [];
    t2sMap = new Map();
  };

  const NemesisSource = {
    init,
    dispose,
    screen: async (text, gid = "") => Boolean(await Match_Text(gid, text)),
    match: (text, gid = "") => Match_Text(gid, text),
    status: () => ({ installed, baseWords: builtinEntries.length, globalWords: globalEntries.length })
  };
  return NemesisSource;
}

export default { Nemesis };
