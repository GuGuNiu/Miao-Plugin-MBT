import path from "node:path";
import { execFile } from "node:child_process";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import { statfs } from "node:fs/promises";
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import { Docker } from "../adapter/Docker.js";
import { Resolve_Hades } from "../infra/Hades.js";

const ReadCtx = new AsyncLocalStorage();
const Exec_File = promisify(execFile);
const Pool_Mark = "__MBTSrcWrapped";
const Mode_Map = { M0: "M0", M1: "M1", M2: "M2", L0: "M0", L1: "M1", L2: "M2" };
const Mode_List = ["M0", "M1", "M2"];
const Mode2_Blocked_Msg = "咕咕牛当前是以非面板图库主导的运行模式，没有面板图库。需要面板图库的话，发 #下载咕咕牛 完整下载就行。";
const Img_Reg = /\.(png|webp|jpe?g|bmp)$/i;
const Game_Map = { "gs-character": "gs", "sr-character": "sr", "zzz-character": "zzz", "waves-character": "waves" };
const Guard_Ms = 400;
const MD5_Chunk_Bytes = 262144;
const MD5_Budget_Bytes = 8388608;
const Panel_Disk_Floor_Bytes = Math.round(9.9 * 1024 ** 3);

const Game_Of = dirName => Game_Map[String(dirName ?? "")] ?? null;

const toPosixSafe = value => String(value ?? "").replace(/\\/g, "/");

const Share_File = "Share.json";
const Share_Depth_Max = 8;
const Share_Name_Reg = /^[^\u0000-\u001f\\/:*?"<>|]{1,64}$/;

const shareNorName = value => String(value ?? "").normalize("NFC").toLowerCase().replace(/[\s_\-.·・•'":`~!?,/\\()[\]{}]/g, "");

const shareValidName = value => typeof value === "string" && value === value.trim() && !value.includes("..") && Share_Name_Reg.test(value);

const shareUniq = list => {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = String(item?.absolute ?? "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
};

export function shareIndexOf(raw = null) {
  const mainOf = new Map();
  const denied = new Set();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { mainOf, denied, cycles: [] };
  for (const item of Array.isArray(raw.deny) ? raw.deny : []) {
    if (shareValidName(item)) denied.add(item);
  }
  const deniedNor = new Set([...denied].map(shareNorName));
  for (const key of Object.keys(raw)) {
    if (key === "deny" || !shareValidName(key)) continue;
    const list = raw[key];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!shareValidName(item)) continue;
      const nor = shareNorName(item);
      if (!nor || nor === shareNorName(key) || deniedNor.has(nor)) continue;
      if (mainOf.has(item)) continue;
      mainOf.set(item, key);
    }
  }
  const cycles = new Set();
  for (const start of mainOf.keys()) {
    const seen = new Set([start]);
    let cursor = mainOf.get(start);
    let depth = 1;
    while (cursor) {
      if (seen.has(cursor) || depth > Share_Depth_Max) {
        cycles.add(start);
        break;
      }
      seen.add(cursor);
      depth++;
      cursor = mainOf.get(cursor);
    }
  }
  return { mainOf, denied, cycles: [...cycles] };
}

export function shareExpansion(pool, index) {
  const out = new Map();
  const mainOf = index?.mainOf;
  if (!(pool instanceof Map) || !(mainOf instanceof Map) || mainOf.size === 0) return out;
  const norToKey = new Map();
  for (const key of pool.keys()) {
    const nor = shareNorName(key);
    if (nor && !norToKey.has(nor)) norToKey.set(nor, key);
  }
  const parentOf = new Map();
  for (const [variant, main] of mainOf) {
    const nor = shareNorName(variant);
    if (!nor || parentOf.has(nor)) continue;
    parentOf.set(nor, main);
  }
  const memo = new Map();
  const visiting = new Set();
  const resolve = name => {
    const key = norToKey.get(shareNorName(name)) ?? name;
    if (memo.has(key)) return memo.get(key);
    if (visiting.has(key)) return pool.get(key) ?? [];
    visiting.add(key);
    const own = pool.get(key) ?? [];
    const parent = parentOf.get(shareNorName(key));
    let inherited = [];
    if (parent) {
      const parentKey = norToKey.get(shareNorName(parent)) ?? parent;
      if (parentKey !== key) inherited = resolve(parent);
    }
    visiting.delete(key);
    const merged = own.length === 0 ? inherited : inherited.length === 0 ? own : shareUniq([...own, ...inherited]);
    memo.set(key, merged);
    return merged;
  };
  for (const [variant, main] of mainOf) {
    const key = norToKey.get(shareNorName(variant)) ?? variant;
    if (shareNorName(key) === shareNorName(main)) continue;
    const merged = resolve(key);
    if (!merged.length) continue;
    out.set(key, merged);
  }
  return out;
}

export function Panel(ctx = {}) {
  const { MiaoPluginMBT, Nomos, Ananke, MBTCF, DFC, Moirai, Hestia, Themis, Tianshu, toFileUrl, DocHub } = ctx;

  const state = {
    ready: false,
    status: "idle",
    reason: "",
    mode: "M1",
    charImg: null,
    pool: new Map(),
    charKeys: new Map(),
    sentinels: new Map(),
    window: new Map(),
    source: { at: 0, repo: new Map(), community: new Map() },
    stampAt: 0,
    asset: null,
    deepAt: "",
    metaAt: 0,
    watchMs: 0,
    dirty: false,
    watchers: [],
    timer: null,
    refreshing: false,
    cacheAt: 0,
    share: { at: 0, index: null, declared: 0, active: 0, denied: 0, error: "" },
    warned: new Set(),
    stats: { hits: 0, misses: 0, injected: 0, physical: 0, rebuild: 0, windowed: 0, refresh: 0 },
    regId: `Panel:${Moirai?.currentGen ?? 0}:${Date.now()}`
  };

  const WarnOnce = (key, text, logger = null) => {
    if (state.warned.has(key)) return;
    state.warned.add(key);
    Resolve_Hades(ctx, logger).W(text);
  };

  const Paths = () => MiaoPluginMBT?.Paths ?? (typeof ctx?.Paths === "function" ? ctx.Paths() : ctx?.Paths) ?? null;

  const Target = () => Paths()?.Target ?? null;

  const isMode2 = () => MiaoPluginMBT?.InstallMode?.() === 2;

  const Mode = () => {
    const raw = String(MiaoPluginMBT?.PanelMode ?? DFC?.PanelMode ?? "M1").toUpperCase();
    const mapped = Mode_Map[raw] ?? "M1";
    const pluginDir = resolveMiaoPluginDir();
    if (!pluginDir && (mapped === "M1" || mapped === "M2")) return "M0";
    return mapped;
  };

  const Quota = () => {
    const raw = Number(MiaoPluginMBT?.MBTConfig?.PanelQuota ?? DFC?.PanelQuota ?? 0);
    if (!Number.isFinite(raw) || raw <= 0) return Number.POSITIVE_INFINITY;
    return Math.floor(raw);
  };

  const ActiveBans = () => MiaoPluginMBT?._activeBanSet ?? MBTCF?.activeBanSet ?? new Set();

  const Normalize_Ban_Keys = bans => {
    const keys = new Set();
    for (const key of bans) {
      const norm = toPosixSafe(key).toLowerCase();
      keys.add(norm);
      let at = norm.indexOf("/");
      while (at >= 0) {
        keys.add(norm.slice(at + 1));
        at = norm.indexOf("/", at + 1);
      }
    }
    return keys;
  };

  const isBanned = (relativePath, charName, fileName, banKeys) => {
    const bans = ActiveBans();
    if (bans.size === 0) return false;
    const rel = toPosixSafe(relativePath);
    const base = fileName ?? path.posix.basename(rel);
    if (bans.has(rel) || bans.has(base) || (charName && bans.has(`${charName}/${base}`))) return true;
    return (banKeys ?? Normalize_Ban_Keys(bans)).has(rel.toLowerCase());
  };

  const mtimeOf = target => {
    if (!target) return 0;
    try {
      return fs.statSync(target).mtimeMs;
    } catch {
      return 0;
    }
  };

  const resolveMiaoPluginDir = () => {
    const pluginPath = Paths()?.MiaoPluginPath;
    if (!pluginPath) return null;
    return fs.existsSync(path.join(pluginPath, "models", "character", "CharImg.js")) ? pluginPath : null;
  };

  const loadCharImg = async pluginDir => {
    const charImgPath = path.join(pluginDir, "models", "character", "CharImg.js");
    const module = await import(toFileUrl ? toFileUrl(charImgPath) : pathToFileURL(charImgPath).href);
    return module?.default ?? module?.CharImg ?? null;
  };

  const detect = async () => {
    if (isMode2()) {
      closeWatchers();
      unpatch();
      state.charImg = null;
      state.mode = "blocked";
      state.ready = false;
      state.status = "blocked";
      state.reason = "非面板图库模式";
      return false;
    }
    const pluginDir = resolveMiaoPluginDir();
    if (!pluginDir) {
      state.charImg = null;
      state.mode = "M0";
      state.ready = true;
      state.status = "ready";
      state.reason = "空载供图（HTTP API）";
      return true;
    }
    let charImg = null;
    try {
      charImg = await loadCharImg(pluginDir);
    } catch (err) {
      state.charImg = null;
      state.mode = "M0";
      state.ready = true;
      state.status = "ready";
      state.reason = `读图模块没加载起来，已经先回到空载模式：${err?.message ?? err}`;
      return true;
    }
    const hasPool = typeof charImg?.getProfileImgPool === "function";
    const hasFiles = typeof charImg?.getProfileImgFiles === "function";
    if (!hasPool || !hasFiles) {
      state.charImg = null;
      state.mode = "M0";
      state.ready = true;
      state.status = "ready";
      state.reason = `读图接口没找到，已经先回到空载模式（pool:${hasPool} files:${hasFiles}）`;
      return true;
    }
    state.charImg = charImg;
    state.mode = Mode();
    state.ready = true;
    state.status = "ready";
    state.reason = "";
    return true;
  };

  const sourceStamp = () => {
    const p = Paths();
    if (!p) return "0";
    const parts = [
      mtimeOf(p.ConfigFilePath),
      mtimeOf(p.BanListPath),
      mtimeOf(p.SecTagsPath),
      mtimeOf(p.MountRepoPath ? path.join(p.MountRepoPath, "CowCoo", "data", "AssetData.json") : null)
    ];
    parts.push(mtimeOf(ShareDataPath()));
    for (const key of ["MountRepoPath", "MountRepoPath2", "MountRepoPath3", "MountRepoPath4", "MountRepoPath5", "MountRepoPath6"]) {
      const root = p[key];
      if (!root) continue;
      parts.push(mtimeOf(root));
      for (const dirName of ["gs-character", "sr-character", "zzz-character", "waves-character"]) parts.push(mtimeOf(path.join(root, dirName)));
    }
    parts.push(mtimeOf(p.CommunityConfigPath ?? (p.YzPath ? path.join(p.YzPath, "resources", "CowCoos", "Communitys", "Config.json") : null)));
    parts.push(ActiveBans()?.size ?? 0);
    parts.push(MBTCF?.banRevision ?? 0);
    return parts.join("|");
  };

  const CommunityRoot = () => {
    const p = Paths();
    if (!p) return null;
    return p.CommunityRootPath ?? (p.YzPath ? path.join(p.YzPath, "resources", "CowCoos", "Communitys") : null);
  };

  const communityLibraries = () => {
    const root = CommunityRoot();
    if (!root) return [];
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true }).filter(ent => ent.isDirectory()).map(ent => ent.name);
    } catch {
      return [];
    }
    const out = [];
    for (const folder of entries) {
      const base = path.join(root, folder);
      const normal = path.join(base, "normal-character");
      if (fs.existsSync(normal)) out.push({ folder, alias: folder, base: normal });
      else out.push({ folder, alias: folder, base });
    }
    return out;
  };

  const Community_Config = () => {
    const root = CommunityRoot();
    if (!root) return {};
    try {
      return JSON.parse(fs.readFileSync(path.join(root, "Config.json"), "utf8")) ?? {};
    } catch {
      return {};
    }
  };

  const communityAliasMap = () => {
    const map = new Map();
    for (const [alias, info] of Object.entries(Community_Config())) {
      const folder = String(info?.folderName ?? "");
      if (folder) map.set(folder, alias);
    }
    return map;
  };

  const AssetDataPath = () => {
    const p = Paths();
    if (!p?.MountRepoPath) return null;
    return path.join(p.MountRepoPath, "CowCoo", "data", "AssetData.json");
  };

  const ShareDataPath = () => {
    const p = Paths();
    const base = p?.OpsPath ?? (p?.MountRepoPath ? path.join(p.MountRepoPath, "CowCoo") : null);
    return base ? path.join(base, "data", Share_File) : null;
  };

  const loadShareIndex = () => {
    const file = ShareDataPath();
    const at = mtimeOf(file);
    if (state.share.index && state.share.at === at) return state.share.index;
    let index = { mainOf: new Map(), denied: new Set(), cycles: [], declared: 0, error: "" };
    if (at > 0) {
      try {
        const parsed = shareIndexOf(JSON.parse(fs.readFileSync(file, "utf8")));
        index = { ...parsed, declared: parsed.mainOf.size, error: "" };
      } catch (err) {
        index = { mainOf: new Map(), denied: new Set(), cycles: [], declared: 0, error: `${err?.message ?? err}` };
      }
    }
    state.share.at = at;
    state.share.index = index;
    state.share.declared = index.declared;
    state.share.denied = index.denied.size;
    state.share.error = index.error;
    if (index.error) WarnOnce("share:parse", `共用映射解析失败 (${Share_File}): ${index.error}`);
    else state.warned.delete("share:parse");
    if (index.cycles.length) WarnOnce("share:cycle", `共用映射里有循环引用: ${index.cycles.join(", ")}`);
    else state.warned.delete("share:cycle");
    return index;
  };

  const deepStamp = () => {
    const parts = [sourceStamp()];
    for (const lib of communityLibraries()) {
      parts.push(mtimeOf(lib.base));
      for (const charName of listDir(lib.base)) parts.push(mtimeOf(path.join(lib.base, charName)));
    }
    return parts.join("|");
  };

  const originReaddir = () => fs.readdirSync?.__MBTOrig ?? fs.readdirSync;

  const listDir = dir => {
    try {
      return originReaddir()(dir, { withFileTypes: true }).filter(ent => ent.isDirectory()).map(ent => ent.name);
    } catch {
      return [];
    }
  };

  const listImages = dir => {
    try {
      return originReaddir()(dir).filter(name => typeof name === "string" && Img_Reg.test(name));
    } catch {
      return [];
    }
  };

  const pushEntry = (map, charName, entry) => {
    if (!map.has(charName)) map.set(charName, []);
    map.get(charName).push(entry);
  };

  const sizeOf = file => {
    try {
      return fs.statSync(file).size;
    } catch {
      return -1;
    }
  };

  const dedupeByContent = list => {
    if (list.length < 2) return list;
    const bySize = new Map();
    for (const item of list) {
      const size = item.size ?? sizeOf(item.absolute);
      item.size = size;
      if (size < 0) continue;
      if (!bySize.has(size)) bySize.set(size, []);
      bySize.get(size).push(item);
    }
    const dropped = new Set();
    for (const group of bySize.values()) {
      if (group.length < 2) continue;
      if (group[0]?.size > MD5_Budget_Bytes) continue;
      const seen = new Set();
      for (const item of group) {
        let digest = "";
        try {
          digest = md5Of(item.absolute);
        } catch {
          continue;
        }
        if (seen.has(digest)) dropped.add(item);
        else seen.add(digest);
      }
    }
    return dropped.size === 0 ? list : list.filter(item => !dropped.has(item));
  };

  const assetEntries = () => {
    const file = AssetDataPath();
    const at = mtimeOf(file);
    if (state.asset && state.asset.at === at) return state.asset.list;
    let list = [];
    if (file) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    }
    state.asset = { at, list };
    return list;
  };

  const policyBlocked = attrs => {
    if (!attrs) return false;
    const config = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
    const level = Number(config.PFL_Ops ?? 0);
    const rated = String(attrs.rated ?? "none");
    if (level >= 1 && rated === "r18") return true;
    if (level >= 2 && (rated === "r18" || rated === "p18")) return true;
    const other = Array.isArray(attrs.other) ? attrs.other : [];
    if (config.Ai === false && other.includes("LLMCanvas")) return true;
    if (config.EasterEgg === false && other.includes("Egg")) return true;
    if (config.layout === false && attrs.PicType === "fs") return true;
    return false;
  };

  const collectRepo = () => {
    const map = new Map();
    const meta = assetEntries();
    const banKeys = Normalize_Ban_Keys(ActiveBans());
    const universe = Nomos?.Universe ?? {};
    const allowed = [universe.gs?.dirName, universe.sr?.dirName].filter(Boolean);
    if (allowed.length === 0) allowed.push("gs-character", "sr-character");
    for (const item of meta) {
      const storageBox = String(item?.storagebox ?? "");
      const dirName = String(item?.storagebox_type ?? "");
      if (!storageBox || !allowed.includes(dirName)) continue;
      const relativePath = toPosixSafe(item?.path);
      if (!relativePath) continue;
      const parts = relativePath.split("/");
      if (parts.length < 3) continue;
      const charName = parts[1];
      const fileName = parts[parts.length - 1];
      if (!charName || !fileName) continue;
      if (item?.attributes?.isBan === true) continue;
      if (isBanned(relativePath, charName, fileName, banKeys)) continue;
      if (policyBlocked(item?.attributes)) continue;
      const base = Nomos?.PathKey?.(storageBox, Paths());
      if (!base) continue;
      const absolute = path.join(base, relativePath);
      pushEntry(map, charName, { absolute, relativePath, source: "repo" });
    }
    return map;
  };

  const normalizeName = async name => {
    const tianshu = Tianshu;
    if (!tianshu?.NormalizeName) return name;
    try {
      const res = await tianshu.NormalizeName(name);
      return res?.exists && res?.mainName ? String(res.mainName) : name;
    } catch {
      return name;
    }
  };

  const buildNameAlias = async () => {
    const alias = new Map();
    for (const lib of communityLibraries()) {
      for (const dirName of listDir(lib.base)) {
        const mainName = await normalizeName(dirName);
        if (mainName && mainName !== dirName) alias.set(dirName, mainName);
      }
    }
    state.nameAlias = alias;
    return alias;
  };

  const collectCommunity = () => {
    const map = new Map();
    const aliasMap = communityAliasMap();
    const nameAlias = state.nameAlias ?? new Map();
    const banKeys = Normalize_Ban_Keys(ActiveBans());
    for (const lib of communityLibraries()) {
      const alias = aliasMap.get(lib.folder) ?? lib.alias;
      for (const charName of listDir(lib.base)) {
        const dir = path.join(lib.base, charName);
        const poolName = nameAlias.get(charName) ?? charName;
        for (const fileName of listImages(dir)) {
          const relativePath = `${lib.folder}/normal-character/${charName}/${fileName}`;
          if (isBanned(relativePath, poolName, fileName, banKeys)) continue;
          pushEntry(map, poolName, { absolute: path.join(dir, fileName), relativePath, source: "community", alias, folder: lib.folder, dirName: charName });
        }
      }
    }
    return map;
  };

  const rebuild = (force = false) => {
    const stamp = sourceStamp();
    if (!force && stamp === state.source.at) return state.pool;
    const repo = collectRepo();
    const community = collectCommunity();
    const pool = new Map();
    const charKeys = new Map();
    for (const map of [repo, community]) {
      for (const [charName, list] of map) {
        if (!pool.has(charName)) pool.set(charName, []);
        pool.get(charName).push(...list);
      }
    }
    for (const [charName, list] of pool) pool.set(charName, dedupeByContent(list));
    const shareIndex = loadShareIndex();
    const expansion = shareExpansion(pool, shareIndex);
    const banKeys = Normalize_Ban_Keys(ActiveBans());
    const needBan = banKeys.size > 0;
    for (const [variant, merged] of expansion) {
      const list = needBan
        ? merged.filter(item => {
            const fileName = path.posix.basename(toPosixSafe(item.relativePath));
            return !isBanned(`${variant}/${fileName}`, variant, fileName, banKeys);
          })
        : merged;
      if (!list.length) continue;
      const own = pool.get(variant);
      pool.set(variant, own?.length && list !== own ? dedupeByContent(list) : list);
    }
    state.share.active = expansion.size;
    for (const charName of pool.keys()) charKeys.set(charName.toLowerCase(), charName);
    state.pool = pool;
    state.charKeys = charKeys;
    state.source = { at: stamp, repo, community };
    state.window.clear();
    state.cacheAt = Date.now();
    state.stats.rebuild++;
    return pool;
  };

  const SentinelRoot = () => Target()?.MiaoCRE ?? null;

  const ensureSentinel = async (charName, logger = null) => {
    const root = SentinelRoot();
    if (!root || !charName) return null;
    const dir = path.join(root, charName);
    const known = state.sentinels.get(charName);
    if (known) return known.dir;
    try {
      if (fs.existsSync(dir)) {
        state.sentinels.set(charName, { dir, created: false });
        return dir;
      }
      const ok = await Ananke.mkdirs(dir);
      if (ok === false) {
        WarnOnce(`sentinel:${charName}`, `注入目录创建失败 ${charName}: 目录不可写`, logger);
        return null;
      }
      state.sentinels.set(charName, { dir, created: true });
      if (Themis?.register) Themis.register(`Panel:Sentinel:${charName}`, dir);
      return dir;
    } catch (err) {
      WarnOnce(`sentinel:${charName}`, `注入目录创建失败 ${charName}: ${err?.message ?? err}`, logger);
      return null;
    }
  };

  const syncSentinels = async (logger = null) => {
    for (const charName of state.pool.keys()) await ensureSentinel(charName, logger);
    const stale = [];
    for (const [charName, info] of state.sentinels) {
      if (state.pool.has(charName) || info?.created !== true) continue;
      stale.push(charName);
    }
    for (const charName of stale) {
      const info = state.sentinels.get(charName);
      try {
        const entries = await Ananke.readDir(info.dir);
        if (entries.length > 0) continue;
        await Ananke.obliterate(info.dir);
        state.sentinels.delete(charName);
        if (Themis?.unregister) Themis.unregister(`Panel:Sentinel:${charName}`);
      } catch {}
    }
  };

  const encodeEntry = (sentinelDir, absolute) => {
    const relative = path.relative(sentinelDir, absolute);
    return toPosixSafe(relative || path.basename(absolute));
  };

  const shuffle = list => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };

  const Ratio_Of = { repo: 7, community: 3 };
  const Ratio_Sum = Ratio_Of.repo + Ratio_Of.community;
  const Window_Default = 10;

  const windowSizeOf = quota => (Number.isFinite(quota) && quota > 0 ? Math.floor(quota) : Window_Default);

  const planWindow = (repoCount, communityCount, quota) => {
    const size = Math.max(0, Math.min(windowSizeOf(quota), repoCount + communityCount));
    if (!size) return { size: 0, repo: 0, community: 0 };
    let repo = Math.min(repoCount, Math.round((size * Ratio_Of.repo) / Ratio_Sum));
    let community = size - repo;
    if (community > communityCount) {
      community = communityCount;
      repo = Math.min(repoCount, size - community);
    }
    return { size: repo + community, repo, community };
  };

  const pullDistinct = (slot, bucket, source, need) => {
    const out = [];
    if (need <= 0 || !source.length) return out;
    const queueKey = `${bucket}Queue`;
    const cursorKey = `${bucket}At`;
    let guard = 0;
    while (out.length < need && guard < source.length * 2 + need + 4) {
      guard++;
      if (!slot[queueKey].length || slot[cursorKey] >= slot[queueKey].length) {
        slot[queueKey] = shuffle([...source]);
        slot[cursorKey] = 0;
      }
      const value = slot[queueKey][slot[cursorKey]++];
      if (!out.includes(value)) out.push(value);
    }
    return out;
  };

  const windowFor = (charName, items, quota) => {
    const repo = items.filter(item => item.source === "repo").map(item => item.value);
    const community = items.filter(item => item.source === "community").map(item => item.value);
    const physical = items.filter(item => item.source === "physical").map(item => item.value);
    if (!repo.length && !community.length) return [...physical];
    const seed = `${repo.join("\u0000")}\u0001${community.join("\u0000")}`;
    let slot = state.window.get(charName);
    if (!slot || slot.seed !== seed) {
      slot = { seed, repoQueue: [], repoAt: 0, commQueue: [], commAt: 0 };
      state.window.set(charName, slot);
    }
    let picked;
    if (!repo.length || !community.length) {
      const bucket = repo.length ? "repo" : "comm";
      const source = repo.length ? repo : community;
      picked = pullDistinct(slot, bucket, source, Math.min(windowSizeOf(quota), source.length));
    } else {
      const plan = planWindow(repo.length, community.length, quota);
      picked = [...pullDistinct(slot, "repo", repo, plan.repo), ...pullDistinct(slot, "comm", community, plan.community)];
    }
    return picked.concat(physical);
  };

  const inReadChain = () => {
    const store = ReadCtx.getStore();
    if (!store) return false;
    return store.gen === (Moirai?.currentGen ?? 0) && store.mode === state.mode;
  };

  const patchReadChain = () => {
    const charImg = state.charImg;
    if (!charImg || typeof charImg.getProfileImgPool !== "function") return false;
    if (charImg.getProfileImgPool[Pool_Mark]) return true;
    const original = charImg.getProfileImgPool;
    const wrapped = function (name, isSuper) {
      const gen = Moirai?.currentGen ?? 0;
      return ReadCtx.run({ gen, mode: state.mode, superTier: !!isSuper, name }, () => original.call(this, name, isSuper));
    };
    wrapped[Pool_Mark] = true;
    wrapped.__MBTOrig = original;
    charImg.getProfileImgPool = wrapped;
    return true;
  };

  const unpatch = () => {
    const charImg = state.charImg;
    if (!charImg) return;
    if (charImg.getProfileImgPool?.[Pool_Mark] && charImg.getProfileImgPool.__MBTOrig) {
      charImg.getProfileImgPool = charImg.getProfileImgPool.__MBTOrig;
    }
  };

  const arbitrate = (dir, options = {}) => {
    if (!state.ready) return { hit: false, entries: null, mode: "D" };
    if (state.mode !== "M2") return { hit: false, entries: null, mode: "C" };
    if (!inReadChain()) {
      state.stats.physical++;
      return { hit: false, entries: null, mode: "C" };
    }
    ensureFresh();
    const root = SentinelRoot();
    if (!root) return { hit: false, entries: null, mode: "D" };
    const resolved = path.resolve(String(dir ?? ""));
    const rootNorm = path.resolve(root);
    const lower = resolved.toLowerCase();
    const rootLower = rootNorm.toLowerCase();
    if (!lower.startsWith(`${rootLower}${path.sep}`)) return { hit: false, entries: null, mode: "D" };
    if (options?.withFileTypes) return { hit: false, entries: null, mode: "A" };

    const rawName = path.basename(resolved);
    const charName = state.charKeys.get(rawName.toLowerCase()) ?? rawName;
    const items = state.pool.get(charName) ?? [];
    const origin = originReaddir();
    let physical = [];
    try {
      physical = origin(dir).filter(name => typeof name === "string");
    } catch {
      physical = [];
    }
    const physicalSet = new Set(physical.map(name => name.toLowerCase()));
    const sentinel = state.sentinels.get(charName)?.dir ?? path.join(rootNorm, charName);
    const injected = [];
    for (const item of items) {
      const base = path.basename(item.absolute);
      if (physicalSet.has(base.toLowerCase())) continue;
      if (!fs.existsSync(item.absolute)) continue;
      injected.push({ value: encodeEntry(sentinel, item.absolute), source: item.source });
    }
    const banKeys = Normalize_Ban_Keys(ActiveBans());
    const visible = physical
      .filter(name => Img_Reg.test(name) && !isBanned(`${charName}/${name}`, charName, name, banKeys))
      .map(name => ({ value: name, source: "physical" }));
    if (!injected.length && !visible.length) {
      state.stats.misses++;
      return { hit: false, entries: null, mode: "A" };
    }
    const window = windowFor(charName, [...injected, ...visible], Quota());
    state.stats.hits++;
    state.stats.injected += injected.length;
    state.stats.windowed += window.length;
    return { hit: true, entries: window, mode: "A" };
  };

  const watchRoots = () => {
    const p = Paths();
    const roots = [];
    if (!p) return roots;
    for (const key of ["MountRepoPath", "MountRepoPath2", "MountRepoPath3", "MountRepoPath4", "MountRepoPath5", "MountRepoPath6"]) {
      const root = p[key];
      if (root && fs.existsSync(root)) roots.push(root);
    }
    const comm = CommunityRoot();
    if (comm && fs.existsSync(comm)) roots.push(comm);
    const dataDir = p.OpsPath ? path.join(p.OpsPath, "data") : null;
    if (dataDir && fs.existsSync(dataDir)) roots.push(dataDir);
    return roots;
  };

  const closeWatchers = () => {
    for (const watcher of state.watchers) {
      try {
        watcher.close();
      } catch {}
    }
    state.watchers = [];
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  };

  const pollDeep = () => {
    const stamp = deepStamp();
    if (stamp !== state.deepAt) {
      state.deepAt = stamp;
      state.dirty = true;
    }
  };

  const armWatch = () => {
    closeWatchers();
    if (state.mode !== "M2" && state.mode !== "M1" && state.mode !== "M0") return;
    const roots = watchRoots();
    for (const root of roots) {
      try {
        const watcher = fs.watch(root, { recursive: true, persistent: false }, () => {
          state.dirty = true;
        });
        watcher.on("error", () => {});
        state.watchers.push(watcher);
      } catch {}
    }
    if (state.watchers.length === 0) {
      state.deepAt = deepStamp();
      state.timer = setInterval(pollDeep, 3000);
      state.timer.unref();
    }
  };

  const ensureFresh = () => {
    if ((state.mode !== "M2" && state.mode !== "M0") || state.refreshing) return;
    if (Date.now() - state.stampAt < Guard_Ms) return;
    const stamp = sourceStamp();
    const stale = stamp !== state.source.at || state.dirty;
    if (!stale) return;
    state.stampAt = Date.now();
    state.dirty = false;
    state.refreshing = true;
    state.stats.refresh++;
    (async () => {
      try {
        rebuild(true);
      } catch {}
      await syncSentinels();
    })()
      .catch(() => {})
      .finally(() => {
        state.stampAt = Date.now();
        state.refreshing = false;
      });
  };

  const sync = async (logger = null, forced = null) => {
    const Hades = Resolve_Hades(ctx, logger);
    if (isMode2()) {
      closeWatchers();
      unpatch();
      await teardownSentinel(false);
      state.mode = "blocked";
      state.ready = false;
      state.status = "blocked";
      state.reason = "非面板图库模式";
      state.pool = new Map();
      state.charKeys = new Map();
      state.window.clear();
      return { ok: false, mode: state.mode, ready: false, reason: state.reason };
    }
    const wanted = Mode_Map[String(forced ?? "").toUpperCase()] ?? Mode();
    state.mode = wanted;
    state.window.clear();
    if (!state.ready && !(await detect())) {
      return { ok: false, mode: state.mode, ready: false, reason: state.reason };
    }
    state.mode = wanted;
    if (state.mode === "M0") {
      closeWatchers();
      unpatch();
      await teardownSentinel(false);
      await buildNameAlias();
      rebuild(true);
      state.metaAt = mtimeOf(AssetDataPath());
      state.deepAt = deepStamp();
      state.dirty = false;
      armWatch();
      state.status = "ready";
      state.reason = "";
      const entryCount = [...state.pool.values()].reduce((sum, list) => sum + list.length, 0);
      return { ok: true, mode: state.mode, ready: true, roles: state.pool.size, entries: entryCount, share: state.share.active };
    }
    if (state.mode === "M1") {
      closeWatchers();
      unpatch();
      await teardownSentinel(false);
      await buildNameAlias();
      rebuild(true);
      state.metaAt = mtimeOf(AssetDataPath());
      state.deepAt = deepStamp();
      state.dirty = false;
      armWatch();
      state.status = "physical";
      state.reason = "";
      const entryCount = [...state.pool.values()].reduce((sum, list) => sum + list.length, 0);
      return { ok: true, mode: state.mode, ready: true, roles: state.pool.size, entries: entryCount, share: state.share.active };
    }
    patchReadChain();
    await buildNameAlias();
    rebuild(true);
    await syncSentinels(Hades);
    patchReadChain();
    state.metaAt = mtimeOf(AssetDataPath());
    state.deepAt = deepStamp();
    state.dirty = false;
    armWatch();
    state.status = "ready";
    const entryCount = [...state.pool.values()].reduce((sum, list) => sum + list.length, 0);
    return { ok: true, mode: state.mode, ready: true, roles: state.pool.size, entries: entryCount, share: state.share.active };
  };

  const refresh = async (logger = null, force = true) => {
    if (isMode2()) return false;
    const Hades = Resolve_Hades(ctx, logger);
    if (state.mode !== "M2" && state.mode !== "M1" && state.mode !== "M0") return false;
    if (state.refreshing) return false;
    if (!force) {
      const stamp = sourceStamp();
      if (stamp === state.source.at) return false;
    }
    state.refreshing = true;
    try {
      await buildNameAlias();
      rebuild(true);
      if (state.mode === "M2") await syncSentinels(Hades);
      state.metaAt = mtimeOf(AssetDataPath());
      state.deepAt = deepStamp();
      state.dirty = false;
      armWatch();
      return true;
    } finally {
      state.refreshing = false;
    }
  };

  const md5Of = (file, budget = MD5_Budget_Bytes) => {
    const hash = crypto.createHash("md5");
    const fd = fs.openSync(file, "r");
    try {
      const buf = Buffer.alloc(MD5_Chunk_Bytes);
      let read = 0;
      while (read < budget) {
        const n = fs.readSync(fd, buf, 0, buf.length, null);
        if (n <= 0) break;
        read += n;
        hash.update(buf.subarray(0, n));
      }
      return hash.digest("hex");
    } finally {
      fs.closeSync(fd);
    }
  };

  const repoIndex = () => {
    const index = new Map();
    for (const item of MiaoPluginMBT?._MetaCache ?? []) {
      const relativePath = toPosixSafe(item?.path);
      const storageBox = String(item?.storagebox ?? "");
      if (!relativePath || !storageBox) continue;
      const parts = relativePath.split("/");
      if (parts.length < 3) continue;
      const charName = parts[1];
      const name = path.posix.basename(relativePath).toLowerCase();
      const base = Nomos?.PathKey?.(storageBox, Paths());
      if (!charName || !name || !base) continue;
      if (!index.has(name)) index.set(name, []);
      index.get(name).push({ charName, absolute: path.join(base, relativePath), relativePath, fileName: path.posix.basename(relativePath) });
    }
    return index;
  };

  const walkGuPhysical = async visit => {
    const root = SentinelRoot();
    if (!root) return 0;
    const index = repoIndex();
    const candidates = [];
    for (const charName of listDir(root)) {
      for (const name of listImages(path.join(root, charName))) {
        const matches = index.get(name.toLowerCase())?.filter(item => item.charName === charName) ?? [];
        if (!matches.length) continue;
        candidates.push({ file: path.join(root, charName, name), matches });
      }
    }
    if (candidates.length === 0) return 0;
    const hashFiles = new Set();
    for (const candidate of candidates) {
      hashFiles.add(candidate.file);
      for (const item of candidate.matches) hashFiles.add(item.absolute);
    }
    const hashes = await MiaoPluginMBT?.HashFiles?.([...hashFiles]);
    let total = 0;
    for (const candidate of candidates) {
      const digest = hashes?.get(candidate.file);
      const identical = candidate.matches.some(item => digest && hashes?.get(item.absolute) === digest);
      if (identical && (await visit(candidate.file))) total++;
    }
    return total;
  };

  const Deployment_Registry = async () => {
    const set = new Set();
    const root = CommunityRoot();
    for (const info of Object.values(Community_Config())) {
      const mode = String(info?.deployMode ?? "");
      if (mode !== "direct" && mode !== "batch") continue;
      const creMap = info?.CREMap ?? {};
      const gameCache = new Map();
      const Game_Key_Of = async dirName => {
        if (gameCache.has(dirName)) return gameCache.get(dirName);
        let gameKey = creMap[dirName]?.gameKey ?? Game_Of(dirName);
        if (!gameKey && Tianshu?.NormalizeName) {
          const normalized = await Tianshu.NormalizeName(dirName).catch(() => null);
          if (normalized?.exists) {
            gameKey = ["gs", "sr", "zzz", "waves"].find(key => MiaoPluginMBT?._AliasData?.[`${key.toUpperCase()}Alias`]?.[normalized.mainName]) ?? null;
          }
        }
        gameCache.set(dirName, gameKey ?? null);
        return gameKey ?? null;
      };
      const append = async value => {
        const relative = toPosixSafe(value).replace(/^\/+/, "");
        const parts = relative.split("/");
        if (parts.length < 3 || !Img_Reg.test(relative)) return;
        if (!["gs", "sr"].includes(await Game_Key_Of(parts[0]))) return;
        set.add(parts.slice(1).join("/").toLowerCase());
      };
      if (mode === "direct" && info?.gitDir && fs.existsSync(info.gitDir)) {
        try {
          const { stdout } = await Exec_File("git", ["-c", "core.quotepath=false", "--git-dir", info.gitDir, "ls-files"], {
            timeout: 30000,
            windowsHide: true,
            encoding: "utf8",
            maxBuffer: 16 * 1024 * 1024
          });
          for (const relative of String(stdout ?? "").split(/\r?\n/)) await append(relative);
        } catch {}
      }
      if (mode === "batch" && root && info?.url) {
        const key = crypto.createHash("md5").update(String(info.url)).digest("hex").substring(0, 8);
        try {
          const parsed = JSON.parse(await fsPromises.readFile(path.join(root, `${key}_deploy_manifest.json`), "utf8"));
          for (const entry of Array.isArray(parsed?.entries) ? parsed.entries : []) await append(entry?.path);
        } catch {}
      }
    }
    return set;
  };

  const communityRegistry = () => {
    const set = new Set();
    const aliasMap = communityAliasMap();
    for (const lib of communityLibraries()) {
      const alias = aliasMap.get(lib.folder) ?? lib.alias;
      for (const charName of listDir(lib.base)) {
        for (const fileName of listImages(path.join(lib.base, charName))) {
          set.add(`C-${alias}-${fileName}`.toLowerCase());
        }
      }
    }
    return set;
  };

  const walkCommunityPhysical = async visit => {
    const root = SentinelRoot();
    if (!root) return 0;
    const registry = communityRegistry();
    for (const relative of await Deployment_Registry()) registry.add(relative);
    let total = 0;
    let kept = 0;
    for (const charName of listDir(root)) {
      for (const name of listImages(path.join(root, charName))) {
        const lowerName = name.toLowerCase();
        const relative = `${charName}/${name}`.toLowerCase();
        if (!name.startsWith("C-") && !registry.has(relative)) continue;
        const file = path.join(root, charName, name);
        if (registry.has(lowerName) || registry.has(relative)) {
          if (await visit(file)) total++;
        } else {
          kept++;
        }
      }
    }
    return { cleaned: total, kept };
  };

  const sweepGuCopies = async () => walkGuPhysical(async file => {
    try {
      await fsPromises.rm(file, { force: true });
      return true;
    } catch {
      return false;
    }
  });

  const sweepCommunityCopies = async () => walkCommunityPhysical(async file => {
    try {
      await fsPromises.rm(file, { force: true });
      return true;
    } catch {
      return false;
    }
  });

  const targetOf = item => {
    const resolved = Nomos?.ResolveCharTarget?.(item.relativePath, Paths());
    if (resolved) return resolved;
    const root = SentinelRoot();
    return root ? path.join(root, item.charName, item.fileName) : null;
  };

  const existsNow = async target => {
    try {
      await fsPromises.stat(target);
      return true;
    } catch {
      return false;
    }
  };

  const countGuMissing = async () => {
    const items = [];
    for (const list of repoIndex().values()) {
      for (const item of list) items.push(item);
    }
    let missing = 0;
    let cursor = 0;
    const agents = new Array(Math.min(32, items.length || 1)).fill(0).map(async () => {
      while (cursor < items.length) {
        const item = items[cursor++];
        const dest = targetOf(item);
        if (!dest || !(await existsNow(dest))) missing++;
      }
    });
    await Promise.all(agents);
    return missing;
  };

  const switchMode = async (mode, logger = null) => {
    if (isMode2()) return { ok: false, reason: Mode2_Blocked_Msg, restored: false };
    const Hades = Resolve_Hades(ctx, logger);
    const target = Mode_Map[String(mode ?? "").toUpperCase()];
    if (!target) return { ok: false, reason: `没认出图源 ${mode}`, restored: false };
    if ((target === "M1" || target === "M2") && !resolveMiaoPluginDir()) {
      return { ok: false, reason: "主插件还没装，只能用模式零（M0）空载供图", restored: false };
    }
    const previous = state.mode;
    state.ready = false;
    state.status = "switching";
    state.reason = "";
    state.window.clear();
    let cleaned = 0;
    let communityKept = 0;
    try {
      if (target === "M1") {
        unpatch();
        const Scd = MiaoPluginMBT?.SCD;
        if (typeof Scd === "function") {
          const config = MiaoPluginMBT?.MBTConfig;
          const held = config?.PanelMode;
          if (config) config.PanelMode = "M1";
          try {
            await Scd.call(MiaoPluginMBT, Hades);
          } finally {
            if (config) config.PanelMode = held;
          }
        }
        const missing = await countGuMissing();
        if (missing > 0) throw new Error(`还有 ${missing} 张副本没复制成功，再发一次这条设置指令试试`);
        await teardownSentinel(false);
      } else {
        cleaned = await sweepGuCopies();
        const community = await sweepCommunityCopies();
        cleaned += community.cleaned;
        communityKept = community.kept;
        if (communityKept > 0) WarnOnce("c:keep", `社区图没有部署记录，有 ${communityKept} 张没撤回`, Hades);
        if (target === "M0") {
          unpatch();
          await teardownSentinel(false);
        }
      }
    } catch (err) {
      state.status = "switch-failed";
      state.reason = `${err?.message ?? err}`;
      await sync(Hades, previous).catch(() => {});
      return { ok: false, reason: `切换没成功：${err?.message ?? err}`, restored: false, cleaned };
    }
    const result = await sync(Hades, target);
    return { ok: result.ok, mode: state.mode, ready: result.ready, roles: result.roles ?? 0, share: result.share ?? 0, cleaned, communityKept };
  };

  const selfCheck = async () => {
    if (isMode2()) return ["非面板图库模式已屏蔽面板供图"];
    const issues = [];
    if (!state.ready) {
      issues.push(`面板图源还没准备好：${state.reason || "原因还不清楚"}`);
      return issues;
    }
    if (state.mode === "M2") {
      if (!state.charImg?.getProfileImgPool?.[Pool_Mark]) issues.push("读图接口没接上");
      if (state.pool.size === 0) issues.push("注入池是空的（六个仓库和社区都没有可用的图）");
      if (state.sentinels.size === 0) issues.push("注入目录里还是空的");
      if (state.share.error) issues.push(`共用映射没解析出来：${state.share.error}`);
      if (state.share.declared > state.share.active) issues.push(`共用映射有一部分对不上：声明 ${state.share.declared} 个变体，实际入池 ${state.share.active} 个`);
      return issues;
    }
    if (state.charImg?.getProfileImgPool?.[Pool_Mark]) issues.push("M1 档的读图接口包装还没摘掉");
    return issues;
  };

  const teardownSentinel = async (force = false) => {
    const removed = [];
    for (const [charName, info] of state.sentinels) {
      try {
        if (info.created !== true && !force) continue;
        const entries = await Ananke.readDir(info.dir);
        if (entries.length === 0) {
          await Ananke.obliterate(info.dir);
          removed.push(charName);
        }
      } catch {}
      if (Themis?.unregister) Themis.unregister(`Panel:Sentinel:${charName}`);
    }
    state.sentinels.clear();
    return removed;
  };

  const catalog = () => {
    if (isMode2()) return [];
    if (state.mode === "M1" && !state.refreshing && state.source.at !== sourceStamp()) rebuild(true);
    const out = [];
    const attrs = new Map();
    for (const item of assetEntries()) {
      const rel = toPosixSafe(item?.path);
      if (rel) attrs.set(rel, item?.attributes ?? null);
    }
    const Row_Of = (charName, entry) => {
      const parts = toPosixSafe(entry.relativePath).split("/");
      return {
        char: charName,
        source: entry.source,
        absolute: entry.absolute,
        relativePath: entry.relativePath,
        file: path.posix.basename(toPosixSafe(entry.relativePath)),
        game: entry.source === "repo" ? Game_Of(parts[0]) : null,
        repo: entry.source === "repo" ? parts[0] : null,
        alias: entry.alias ?? null,
        folder: entry.folder ?? null,
        attributes: entry.source === "repo" ? attrs.get(entry.relativePath) ?? null : null
      };
    };
    if (state.pool.size > 0) {
      for (const [charName, list] of state.pool) {
        for (const entry of list) out.push(Row_Of(charName, entry));
      }
      return out;
    }
    for (const map of [collectRepo(), collectCommunity()]) {
      for (const [charName, list] of map) {
        for (const entry of list) out.push(Row_Of(charName, entry));
      }
    }
    return out;
  };

  const roleImages = async name => {
    const result = { ready: state.ready, mode: state.mode, charName: String(name ?? ""), items: [] };
    if (!state.ready || !result.charName) return result;
    rebuild();
    const normalized = await normalizeName(result.charName);
    const charName = state.charKeys.get(normalized.toLowerCase()) ?? normalized;
    result.charName = charName;
    const banKeys = Normalize_Ban_Keys(ActiveBans());
    for (const entry of state.pool.get(charName) ?? []) {
      const fileName = path.basename(entry.absolute);
      if (!Img_Reg.test(fileName) || isBanned(`${charName}/${fileName}`, charName, fileName, banKeys)) continue;
      if (!(await existsNow(entry.absolute))) continue;
      result.items.push({ fileName, absolute: entry.absolute, source: entry.source });
    }
    return result;
  };

  const snapshot = () => ({
    ready: state.ready,
    status: state.status,
    reason: state.reason,
    mode: state.mode,
    quota: Quota(),
    roles: state.pool.size,
    entries: [...state.pool.values()].reduce((sum, list) => sum + list.length, 0),
    repo: [...(state.source.repo?.values() ?? [])].reduce((sum, list) => sum + list.length, 0),
    community: [...(state.source.community?.values() ?? [])].reduce((sum, list) => sum + list.length, 0),
    sentinels: state.sentinels.size,
    share: { declared: state.share.declared, active: state.share.active, denied: state.share.denied },
    windows: state.window.size,
    cacheAt: state.cacheAt,
    stats: { ...state.stats }
  });

  const isDockerEnv = () => {
    if (MiaoPluginMBT?.MBTConfig?.DockerMode === true) return true;
    if (ctx?.DockerMod?.isDockerEnv?.()) return true;
    try {
      return Boolean(Docker({}).isDockerEnv?.());
    } catch {
      return Boolean(fs.existsSync("/.dockerenv") || fs.existsSync("/run/.containerenv") || process.env.CONTAINER || process.env.container);
    }
  };

  const guardDeployMode = async (options = {}) => {
    const { e = null, logger = null } = options;
    if (isMode2()) return { ok: true, switched: false, freeBytes: null, isDocker: isDockerEnv() };
    const Hades = Resolve_Hades(ctx, logger);
    const paths = Paths();
    const yzPath = paths?.YzPath ?? MiaoPluginMBT?.Paths?.YzPath ?? process.cwd();
    let freeBytes = null;
    try {
      const st = await statfs(yzPath);
      freeBytes = Number(st.bsize) * Number(st.bfree);
    } catch {}

    const isDocker = isDockerEnv();
    const isLowDisk = Number.isFinite(freeBytes) && freeBytes < Panel_Disk_Floor_Bytes;
    if (!isDocker && !isLowDisk) return { ok: true, switched: false, freeBytes, isDocker };

    const currentMode = String(MiaoPluginMBT?.MBTConfig?.PanelMode ?? state.mode ?? "").toUpperCase();
    if (currentMode === "M0" || currentMode === "M2") return { ok: true, switched: false, freeBytes, isDocker };

    const targetMode = "M2";
    const configPath = paths?.ConfigFilePath ?? MiaoPluginMBT?.Paths?.ConfigFilePath;
    const metaMutex = MiaoPluginMBT?.MetaMutex;
    const saveOp = async () => {
      try {
        const config = await Ananke?.loadingConfig?.(configPath, DFC, Hades).catch(() => ({ ...DFC }));
        if (config) {
          if (String(config.PanelMode ?? "").toUpperCase() === targetMode) {
            if (MiaoPluginMBT) MiaoPluginMBT.MBTConfig = config;
            return { ok: true, already: true };
          }
          config.PanelMode = targetMode;
          const ok = await Ananke?.SaveConfig?.(configPath, config, Hades);
          if (ok && MiaoPluginMBT) MiaoPluginMBT.MBTConfig = config;
          return { ok, already: false };
        }
        return { ok: false, already: false };
      } catch {
        return { ok: false, already: false };
      }
    };

    const result = metaMutex?.run ? await metaMutex.run(saveOp, { id: "GuardPanelDisk", ttl: 15000, wait: 15000 }) : await saveOp();

    if (!result?.ok && e) {
      const pheme = ctx?.Pheme ?? global.Pheme;
      if (pheme?.quote) {
        const freeText = Number.isFinite(freeBytes) && Ananke?.measure ? await Ananke.measure(freeBytes, true) : null;
        const reasonText = isDocker && isLowDisk && freeText
          ? `现在跑在 Docker 容器里，剩余磁盘约 ${freeText}`
          : isDocker
            ? `现在跑在 Docker 容器里`
            : `剩余磁盘约 ${freeText ?? "不足 9.9GB"}`;
        if (DocHub?.report) await DocHub.report(e, "图源守卫", new Error(result?.reason || "图源切换失败"), `环境：${reasonText}`, Hades).catch(() => {});
        await pheme.quote(e, `检测到${reasonText}，自动切换图源没成功，可以发「#咕咕牛设置图源2」手动切到模式二运行。`);
      }
    }

    return { ok: Boolean(result?.ok), switched: Boolean(result?.ok && !result?.already), freeBytes, isDocker };
  };

  const terminate = async () => {
    closeWatchers();
    unpatch();
    await teardownSentinel(false);
    state.ready = false;
    state.status = "terminated";
    state.pool = new Map();
    state.charKeys = new Map();
    state.window = new Map();
    state.source = { at: 0, repo: new Map(), community: new Map() };
    state.share = { at: 0, index: null, declared: 0, active: 0, denied: 0, error: "" };
    if (Hestia?.unregister && state.regId) Hestia.unregister(state.regId);
  };

  const PanelSource = {
    detect,
    sync,
    refresh,
    rebuild,
    arbitrate,
    switchMode,
    snapshot,
    selfCheck,
    terminate,
    ensureSentinel,
    inReadChain,
    sweepGuCopies,
    sweepCommunityCopies,
    communityRegistry,
    roleImages,
    catalog,
    sourceVersion() {
      return state.source.at || state.cacheAt || 0;
    },
    modes() {
      return [...Mode_List];
    },
    guardDeployMode
  };

  if (Hestia?.registerStrong) {
    Hestia.registerStrong("Panel", state.regId, PanelSource, () => {
      return terminate().catch(() => {});
    });
  }

  return PanelSource;
}

export { Panel_Disk_Floor_Bytes };
export default { Panel };
