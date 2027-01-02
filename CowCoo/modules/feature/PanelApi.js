import path from "node:path";
import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { Resolve_Hades } from "../infra/Hades.js";

const Prefix = "/api/panel/v1";
const Valid_Balance = ["source", "none"];
const Valid_Source = ["repo", "community"];
const Game_List = ["gs", "sr"];
const Ext_Map = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif" };
const Default_Port = 3323;
const Default_Max = 10;
const Max_Limit = 50;
const Body_Limit_Bytes = 1048576;
const Catalog_TTL_Ms = 30000;
const Follow_Tick_Ms = 1000;
const Record_Sweep_At = 4096;
const Record_Hard_Cap = 32768;
const Cache_Public = "public, max-age=86400, stale-while-revalidate=604800";
const Cache_Private = "private, no-store";
const Min_Compress_Bytes = 512;
const Compression_Algos = ["br", "gzip", "deflate"];
const Compression_Map = { br: buffer => zlib.brotliCompressSync(buffer), gzip: buffer => zlib.gzipSync(buffer), deflate: buffer => zlib.deflateSync(buffer) };
const PanelApi_Server_Symbol = Symbol.for("Yz.CowCoo.MBT.PanelApi.Server.v1");
const Rate_Limit_Capacity = 20;
const Rate_Limit_Per_Min = 60;
const Rate_Limit_Max_Keys = 4096;
const Allowed_Query_Keys = new Set([
  "game",
  "games",
  "num",
  "count",
  "panel",
  "panels",
  "safe",
  "source",
  "repo",
  "storageBox",
  "seed",
  "gen",
  "pfl",
  "balance",
  "fair",
  "file",
  "fileName",
  "img",
  "urlPath",
  "char",
  "chars",
  "name",
  "exact",
  "ai",
  "egg",
  "layout",
  "distinct",
  "antirepeat",
  "noRepeat"
]);

const isLoopbackIp = remoteAddr => {
  const addr = String(remoteAddr ?? "").trim().toLowerCase();
  if (!addr) return false;
  if (addr === "::1" || addr === "127.0.0.1" || addr === "::ffff:127.0.0.1") return true;
  if (/^127(?:\.\d{1,3}){3}$/.test(addr)) return true;
  if (addr.startsWith("::ffff:127.")) return /^::ffff:127(?:\.\d{1,3}){3}$/.test(addr);
  return false;
};

const isLoopbackHost = host => {
  const trimmed = String(host ?? "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  return trimmed === "localhost" || isLoopbackIp(trimmed);
};

const compressPayload = (buffer, acceptEncoding) => {
  if (!buffer || buffer.length < Min_Compress_Bytes) return { body: buffer, encoding: null };
  const enc = String(acceptEncoding ?? "").toLowerCase();
  for (const key of Compression_Algos) {
    if (!enc.includes(key)) continue;
    try {
      return { body: Compression_Map[key](buffer), encoding: key };
    } catch {}
  }
  return { body: buffer, encoding: null };
};

const splitList = value => {
  const raw = Array.isArray(value) ? value : [value];
  const out = [];
  for (const chunk of raw) {
    for (const item of String(chunk ?? "").split(/[,，]/)) {
      const key = item.trim();
      if (key && !out.includes(key)) out.push(key);
    }
  }
  return out;
};

const numOrNull = value => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const flagOrNull = value => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  return /^(1|true|on|yes)$/i.test(String(value).trim());
};

const normPfl = value => {
  if (value === undefined || value === null) return 0;
  const raw = String(value).trim().toLowerCase();
  if (raw === "" || raw === "none" || raw === "0" || raw === "false") return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 0;
};

const panelIndexOf = fileName => {
  if (!fileName || typeof fileName !== "string") return null;
  const match = /gu?(\d{1,3})/i.exec(path.parse(fileName).name);
  return match ? Number(match[1]) : null;
};

const Gen_Op_List = [
  { pattern: /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/, test: (match, current) => current >= Number(match[1]) && current <= Number(match[2]) },
  { pattern: /^>=(\d+(?:\.\d+)?)$/, test: (match, current) => current >= Number(match[1]) },
  { pattern: /^<=(\d+(?:\.\d+)?)$/, test: (match, current) => current <= Number(match[1]) },
  { pattern: /^>(\d+(?:\.\d+)?)$/, test: (match, current) => current > Number(match[1]) },
  { pattern: /^<(\d+(?:\.\d+)?)$/, test: (match, current) => current < Number(match[1]) }
];

const genMatch = (value, spec) => {
  if (!spec.length) return true;
  if (value === null || value === undefined) return false;
  const current = Number(value);
  if (!Number.isFinite(current)) return false;
  return spec.some(item => {
    const text = String(item).replace(/\s+/g, "");
    for (const rule of Gen_Op_List) {
      const match = rule.pattern.exec(text);
      if (match) return rule.test(match, current);
    }
    const eq = Number(text);
    return Number.isFinite(eq) ? current === eq : false;
  });
};

const Match_Rule_List = [
  {
    id: "file",
    test: (cand, query) => {
      if (!query.file) return true;
      const target = query.file;
      const fileLower = String(cand.fileName ?? "").toLowerCase();
      const urlLower = String(cand.urlPath ?? "").toLowerCase();
      const baseLower = path.parse(cand.fileName ?? "").name.toLowerCase();
      return fileLower === target || urlLower === target || baseLower === target;
    }
  },
  { id: "game", test: (cand, query) => !(cand.bucket === "repo" && cand.game && !query.games.includes(cand.game)) },
  { id: "source", test: (cand, query) => !query.source || cand.bucket === query.source },
  {
    id: "repo",
    test: (cand, query) => !query.repo || (query.repo === "community" ? cand.bucket === "community" : cand.bucket === "repo" && cand.repo === query.repo)
  },
  { id: "panel", test: (cand, query) => !query.panels.length || (cand.panel !== null && query.panels.includes(cand.panel)) },
  {
    id: "char",
    test: (cand, query) => {
      if (!query.chars.length) return true;
      const folder = cand.char.toLowerCase();
      return query.exactChar ? query.chars.some(item => item === folder) : query.chars.some(item => folder.includes(item));
    }
  },
  { id: "pfl", test: (cand, query, policy) => !(policy.pfl >= 1 && cand.rated === "r18") && !(policy.pfl >= 2 && cand.rated === "p18") },
  { id: "ai", test: (cand, query, policy) => !(policy.filterAi && cand.other.includes("LLMCanvas")) },
  { id: "egg", test: (cand, query, policy) => !(policy.filterEgg && cand.other.includes("Egg")) },
  { id: "layout", test: (cand, query, policy) => !(policy.filterLayout && cand.picType === "fs") },
  { id: "gen", test: (cand, query) => genMatch(cand.gen, query.gen) }
];

const badRequest = message => Object.assign(new Error(message), { statusCode: 400 });

const notFound = message => Object.assign(new Error(message), { statusCode: 404 });

const etagMatches = (header, etag) => {
  const raw = String(header ?? "").trim();
  if (!raw) return false;
  if (raw === "*") return true;
  const target = etag.replace(/^W\//i, "").trim();
  return raw.split(",").some(item => item.replace(/^W\//i, "").trim() === target);
};

const makeRandom = seed => {
  if (seed === null || seed === undefined) return max => crypto.randomInt(max);
  let state = seed >>> 0;
  return max => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % max;
  };
};

const shuffleInPlace = (list, rand) => {
  for (let i = 0; i < list.length; i++) {
    const j = i + rand(list.length - i);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
};

const allocByWeight = (avail, count, weightOf) => {
  const keys = Object.keys(avail).filter(key => avail[key] > 0);
  const out = {};
  for (const key of keys) out[key] = 0;
  if (!keys.length) return out;
  const totalWeight = keys.reduce((sum, key) => sum + weightOf(key), 0);
  const ideal = {};
  let used = 0;
  for (const key of keys) {
    ideal[key] = (count * weightOf(key)) / totalWeight;
    out[key] = Math.min(avail[key], Math.floor(ideal[key]));
    used += out[key];
  }
  let spare = count - used;
  const order = [...keys].sort((a, b) => ideal[b] - Math.floor(ideal[b]) - (ideal[a] - Math.floor(ideal[a])));
  while (spare > 0) {
    let progressed = false;
    for (const key of order) {
      if (spare <= 0) break;
      if (out[key] < avail[key]) {
        out[key]++;
        spare--;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return out;
};

export function PanelApi(ctx = {}) {
  const { MiaoPluginMBT, DFC, Moirai, Hestia, DocHub = null } = ctx;
  const Hades = Resolve_Hades(ctx);
  const PanelSource = () => (typeof ctx.PanelSource === "function" ? ctx.PanelSource() : ctx.PanelSource) ?? null;

  const sockets = new Set();
  const state = {
    server: null,
    host: "127.0.0.1",
    port: 0,
    enabled: false,
    startedAt: 0,
    served: 0,
    records: new Map(),
    seq: 0,
    catalogAt: 0,
    catalogRows: null,
    catalogSourceStamp: 0,
    followTimer: null,
    following: null,
    starting: null,
    stopping: null,
    disposing: null,
    disposed: false,
    operation: 0,
    lastFollowError: "",
    regId: `PanelApi:${Moirai?.currentGen ?? 0}:${Date.now()}`
  };

  const isMode2 = () => MiaoPluginMBT?.InstallMode?.() === 2;
  const Mode2_Blocked_Msg = "咕咕牛当前是以非面板图库主导的运行模式，没有面板图库。需要面板图库的话，发 #下载咕咕牛 完整下载就行。";

  const Config = () => MiaoPluginMBT?.MBTConfig ?? DFC ?? {};

  const ApiConfig = () => {
    const cfg = Config();
    const portRaw = Number(cfg.PanelApiPort ?? Default_Port);
    const maxRaw = Number(cfg.PanelApiMax ?? Default_Max);
    const ratioRepo = Number(cfg.PanelApiRatioRepo ?? 7);
    const ratioCommunity = Number(cfg.PanelApiRatioCommunity ?? 3);
    const hostMode = PanelSource()?.snapshot?.()?.mode;
    return {
      enabled: !isMode2() && (cfg.PanelApiEnabled === true || hostMode === "M0"),
      host: String(cfg.PanelApiHost ?? "127.0.0.1"),
      port: Number.isFinite(portRaw) && portRaw >= 0 && portRaw <= 65535 ? Math.floor(portRaw) : Default_Port,
      maxCount: Number.isFinite(maxRaw) && maxRaw >= 1 ? Math.min(Math.floor(maxRaw), Max_Limit) : Default_Max,
      games: Array.isArray(cfg.PanelApiGames) && cfg.PanelApiGames.length ? cfg.PanelApiGames.map(item => String(item)) : [...Game_List],
      ratio: {
        repo: Number.isFinite(ratioRepo) && ratioRepo >= 1 ? Math.round(ratioRepo) : 7,
        community: Number.isFinite(ratioCommunity) && ratioCommunity >= 1 ? Math.round(ratioCommunity) : 3
      },
      debug: cfg.PanelApiDebug === true,
      allowRemote: cfg.PanelApiAllowRemote === true
    };
  };

  const rateBuckets = new Map();

  const takeRateToken = remoteAddr => {
    const key = String(remoteAddr ?? "").trim() || "unknown";
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket) {
      if (rateBuckets.size >= Rate_Limit_Max_Keys) {
        const oldestKey = rateBuckets.keys().next().value;
        if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
      }
      bucket = { tokens: Rate_Limit_Capacity - 1, updatedAt: now };
      rateBuckets.set(key, bucket);
      return true;
    }
    const elapsedMs = Math.max(0, now - bucket.updatedAt);
    const refilled = Math.min(Rate_Limit_Capacity, bucket.tokens + (elapsedMs * Rate_Limit_Per_Min) / 60000);
    bucket.updatedAt = now;
    if (refilled < 1) {
      bucket.tokens = refilled;
      return false;
    }
    bucket.tokens = refilled - 1;
    return true;
  };

  const Policy = () => {
    const cfg = Config();
    return {
      pfl: normPfl(cfg.PFL_Ops ?? DFC?.PFL_Ops),
      filterAi: cfg.Ai === false || DFC?.Ai === false,
      filterEgg: cfg.EasterEgg === false || DFC?.EasterEgg === false,
      filterLayout: cfg.layout === false || DFC?.layout === false
    };
  };

  const catalog = () => {
    const now = Date.now();
    const source = PanelSource();
    const sourceStamp = source?.sourceVersion ? source.sourceVersion() : 0;
    if (state.catalogRows && now - state.catalogAt < Catalog_TTL_Ms && sourceStamp === state.catalogSourceStamp) return state.catalogRows;
    if (source?.snapshot?.()?.mode === "M1" && source?.refresh) void source.refresh(undefined, false).catch(() => {});
    const rows = source?.catalog ? source.catalog() : [];
    const out = [];
    for (const row of rows) {
      const attrs = row.attributes ?? {};
      const fileName = row.file ?? row.fileName ?? "";
      const source = row.source ?? "repo";
      out.push({
        game: row.game ?? (source === "community" ? "community" : null),
        char: row.char,
        fileName,
        urlPath: source + "/" + row.char + "/" + fileName,
        repo: source === "repo" ? row.repo : null,
        source,
        bucket: source,
        alias: row.alias ?? null,
        folder: row.folder ?? null,
        rated: attrs.rated ?? "none",
        picType: attrs.PicType ?? "tp",
        other: Array.isArray(attrs.other) ? attrs.other : [],
        gen: attrs.generation ?? null,
        panel: panelIndexOf(fileName),
        absolute: row.absolute
      });
    }
    state.catalogAt = now;
    state.catalogSourceStamp = source?.sourceVersion ? source.sourceVersion() : sourceStamp;
    state.catalogRows = out;
    return out;
  };

  const parseQuery = raw => {
    const cfg = ApiConfig();
    const requested = splitList(raw.game ?? raw.games);
    const games = [];
    for (const key of requested) {
      if (!Game_List.includes(key)) throw badRequest("只认原神（gs）和星穹铁道（sr）两个游戏，收到的是「" + key + "」，可以把 game 改成 gs 或 sr");
      if (!cfg.games.includes(key)) throw badRequest("游戏「" + key + "」的面板图还没打开，可以先在插件设置里开启");
      if (!games.includes(key)) games.push(key);
    }
    const numRaw = numOrNull(raw.num ?? raw.count);
    if (numRaw !== null && (!Number.isInteger(numRaw) || numRaw < 1)) throw badRequest("num 表示一次要几张图，请填大于 0 的整数，例如 num=3");
    const panels = [];
    for (const key of splitList(raw.panel ?? raw.panels)) {
      const match = /^gu?(\d{1,3})$/i.exec(key);
      const value = match ? Number(match[1]) : Number(key);
      if (!Number.isInteger(value) || value < 1 || value > 999) throw badRequest("没认出这个面板编号「" + key + "」，填 1 到 999 的整数，比如 panel=1 或 panel=gu1");
      if (!panels.includes(value)) panels.push(value);
    }
    if (Object.prototype.hasOwnProperty.call(raw, "safe")) throw badRequest("safe 已经不用了，可以从请求里删掉；图片权限过滤一直生效");
    const source = splitList(raw.source)[0] ?? null;
    if (source && !Valid_Source.includes(source)) throw badRequest("source 只能填 repo（仓库图）或 community（社区图），收到的是「" + source + "」");
    const repo = splitList(raw.repo ?? raw.storageBox)[0] ?? null;
    const seed = numOrNull(raw.seed);
    if (seed !== null && !Number.isInteger(seed)) throw badRequest("seed 用来让每次抽到的图保持不变，请填整数，例如 seed=42");
    const genRaw = splitList(raw.gen);
    const pflRaw = numOrNull(raw.pfl);
    if (pflRaw !== null && (!Number.isInteger(pflRaw) || pflRaw < 0 || pflRaw > 2)) throw badRequest("pfl 只能填 0、1 或 2：0 不做额外过滤，1 过滤 R18，2 同时过滤 R18 与 P18");
    const balanceRaw = String(raw.balance ?? raw.fair ?? "").toLowerCase();
    const fileRaw = splitList(raw.file ?? raw.fileName ?? raw.img ?? raw.urlPath)[0] ?? null;
    return {
      games: games.length ? games : [...cfg.games],
      chars: splitList(raw.char ?? raw.chars ?? raw.name).map(item => item.toLowerCase()),
      exactChar: flagOrNull(raw.exact) === true,
      file: fileRaw ? fileRaw.toLowerCase() : null,
      repo,
      source,
      panels,
      gen: genRaw,
      pfl: pflRaw,
      ai: flagOrNull(raw.ai),
      egg: flagOrNull(raw.egg),
      layout: flagOrNull(raw.layout),
      count: Math.min(numRaw ?? 1, cfg.maxCount),
      distinct: flagOrNull(raw.distinct) !== false,
      seed: seed === null ? null : Math.floor(seed),
      antirepeat: flagOrNull(raw.antirepeat ?? raw.noRepeat),
      balance: Valid_Balance.includes(balanceRaw) ? balanceRaw : "source"
    };
  };

  const effectivePolicy = query => {
    const policy = Policy();
    return {
      pfl: Math.max(policy.pfl, query.pfl ?? 0),
      filterAi: policy.filterAi || query.ai === true,
      filterEgg: policy.filterEgg || query.egg === true,
      filterLayout: policy.filterLayout || query.layout === true
    };
  };

  const matches = (cand, query, policy) => Match_Rule_List.every(rule => rule.test(cand, query, policy));

  const cooldownFor = (poolSize, params) => Math.min(params.maxSec, Math.max(params.minSec, params.perImageSec * Math.max(1, Math.floor(poolSize))));

  const arParams = () => {
    const cfg = Config();
    const perImageSec = Number(cfg.PanelAntiRepeatPerImage ?? 2);
    const minSec = Number(cfg.PanelAntiRepeatMin ?? 10);
    const maxSec = Number(cfg.PanelAntiRepeatMax ?? 600);
    return {
      perImageSec: Number.isFinite(perImageSec) ? perImageSec : 2,
      minSec: Number.isFinite(minSec) ? minSec : 10,
      maxSec: Number.isFinite(maxSec) ? maxSec : 600
    };
  };

  const recordServe = key => {
    const now = Date.now();
    state.records.delete(key);
    state.records.set(key, { t: now, s: ++state.seq });
    if (state.records.size <= Record_Sweep_At) return;
    const TTLMs = arParams().maxSec * 1000;
    for (const [cached, stamp] of state.records) {
      if (now - stamp.t > TTLMs) state.records.delete(cached);
    }
    if (state.records.size > Record_Hard_Cap) {
      const evict = state.records.size - Record_Hard_Cap + 1;
      let dropped = 0;
      for (const cached of state.records.keys()) {
        if (dropped >= evict) break;
        state.records.delete(cached);
        dropped++;
      }
    }
  };

  const antiRepeatActive = absolute => {
    const stamp = state.records.get(absolute);
    return stamp ? Date.now() - stamp.t < arParams().maxSec * 1000 : false;
  };

  const antiRepeatFilter = (items, count, now) => {
    const params = arParams();
    const byChar = new Map();
    for (const item of items) {
      const key = item.bucket + "/" + item.char;
      byChar.set(key, (byChar.get(key) ?? 0) + 1);
    }
    const eligible = [];
    for (const item of items) {
      const cooldown = cooldownFor(byChar.get(item.bucket + "/" + item.char) ?? 1, params) * 1000;
      const stamp = state.records.get(item.absolute);
      if (!stamp || now - stamp.t >= cooldown) eligible.push(item);
    }
    if (eligible.length >= count) return eligible;
    const coldest = [...items].sort((a, b) => {
      const sa = state.records.get(a.absolute);
      const sb = state.records.get(b.absolute);
      const ta = sa?.t ?? -1;
      const tb = sb?.t ?? -1;
      return ta !== tb ? ta - tb : (sa?.s ?? -1) - (sb?.s ?? -1);
    });
    return coldest.slice(0, Math.min(coldest.length, count * 2));
  };

  const samplePlain = (items, count, distinct, rand) => {
    const order = items.map((_, index) => index);
    const picked = [];
    const used = new Set();
    for (let i = 0; i < order.length && picked.length < count; i++) {
      const j = i + rand(order.length - i);
      const swap = order[i];
      order[i] = order[j];
      order[j] = swap;
      const item = items[order[i]];
      if (!distinct) {
        picked.push(item);
        continue;
      }
      const key = String(item.char ?? "").toLowerCase();
      if (used.has(key)) continue;
      used.add(key);
      picked.push(item);
    }
    return picked;
  };

  const pickByRatio = (items, count, ratios, rand, distinct) => {
    const groups = new Map();
    for (const item of items) {
      const bucket = item.bucket;
      if (!groups.has(bucket)) groups.set(bucket, []);
      groups.get(bucket).push(item);
    }
    const avail = {};
    const shuffled = {};
    for (const [bucket, list] of groups) {
      avail[bucket] = list.length;
      shuffled[bucket] = shuffleInPlace([...list], rand);
    }
    const alloc = allocByWeight(avail, count, key => ratios[key] ?? 1);
    const picked = [];
    const used = new Set();
    for (const bucket of Object.keys(alloc)) {
      let need = alloc[bucket];
      for (const item of shuffled[bucket]) {
        if (need <= 0) break;
        if (distinct) {
          const key = String(item.char ?? "").toLowerCase();
          if (used.has(key)) continue;
          used.add(key);
        }
        picked.push(item);
        need--;
      }
    }
    return picked;
  };

  const toItem = (cand, allowFullPath = false) => {
    let size = 0;
    let mtime = 0;
    try {
      const stat = fs.statSync(cand.absolute);
      size = stat.size;
      mtime = Math.round(stat.mtimeMs);
    } catch {}
    const urlPath = cand.bucket + "/" + cand.char + "/" + cand.fileName;
    return {
      game: cand.game,
      char: cand.char,
      fileName: cand.fileName,
      panel: cand.panel,
      repo: cand.repo,
      source: cand.source,
      bucket: cand.bucket,
      alias: cand.alias,
      rated: cand.rated,
      picType: cand.picType,
      gen: cand.gen,
      urlPath,
      url: Prefix + "/image",
      size,
      mtime,
      ...(allowFullPath && ApiConfig().debug ? { fullPath: cand.absolute } : {})
    };
  };

  const pickInternal = (raw, allowFullPath = false) => {
    const cfg = ApiConfig();
    const query = parseQuery(raw);
    const policy = effectivePolicy(query);
    const items = catalog().filter(cand => matches(cand, query, policy));
    if (!items.length) throw notFound("没有符合条件的面板图，可以放宽筛选条件再试");
    const want = query.count;
    const antiRepeat = query.seed === null ? (query.antirepeat ?? true) : false;
    const now = Date.now();
    let pool = items;
    if (antiRepeat) pool = antiRepeatFilter(items, want, now);
    const rand = makeRandom(query.seed);
    const picked = query.balance === "source" ? pickByRatio(pool, want, cfg.ratio, rand, query.distinct) : samplePlain(pool, want, query.distinct, rand);
    if (antiRepeat) for (const item of picked) recordServe(item.absolute);
    state.served += picked.length;
    return {
      payload: {
        total: items.length,
        count: picked.length,
        query: {
          games: query.games,
          chars: query.chars,
          exactChar: query.exactChar,
          file: query.file,
          repo: query.repo,
          source: query.source,
          panels: query.panels,
          gen: query.gen,
          num: query.count,
          distinct: query.distinct,
          seed: query.seed,
          antirepeat: antiRepeat,
          balance: query.balance
        },
        items: picked.map(item => toItem(item, allowFullPath))
      },
      picked
    };
  };

  const pick = (raw, allowFullPath = false) => pickInternal(raw, allowFullPath).payload;

  const overview = () => {
    const cfg = ApiConfig();
    const items = catalog();
    const games = new Map();
    const sources = new Map();
    for (const item of items) {
      if (item.bucket === "repo") {
        if (!games.has(item.game)) games.set(item.game, { images: 0, chars: new Set() });
        const gb = games.get(item.game);
        gb.images++;
        gb.chars.add(item.char);
      }
      if (!sources.has(item.bucket)) sources.set(item.bucket, { images: 0, chars: new Set() });
      const sb = sources.get(item.bucket);
      sb.images++;
      sb.chars.add(item.char);
    }
    return {
      enabled: cfg.enabled,
      games: cfg.games.map(id => ({ game: id, images: games.get(id)?.images ?? 0, characters: games.get(id)?.chars.size ?? 0 })),
      sources: [...sources.entries()].map(([bucket, value]) => ({ bucket, images: value.images, characters: value.chars.size, ratio: cfg.ratio[bucket] ?? 1 })),
      maxCount: cfg.maxCount
    };
  };

  const chars = () => {
    const items = catalog();
    const map = new Map();
    for (const item of items) {
      const key = item.bucket + "/" + item.char;
      if (!map.has(key)) map.set(key, { bucket: item.bucket, char: item.char, images: 0 });
      map.get(key).images++;
    }
    return { total: map.size, items: [...map.values()].sort((a, b) => (a.bucket === b.bucket ? a.char.localeCompare(b.char) : a.bucket.localeCompare(b.bucket))) };
  };

  const endpointMap = {
    "/diag": ({ loopback }) => {
      if (!loopback) return { status: 403, payload: { success: false, error: "诊断接口仅限本机回环地址访问" } };
      const provider = typeof ctx.DiagSource === "function" ? ctx.DiagSource() : null;
      const source = provider ?? {};
      return {
        status: 200,
        payload: {
          success: true,
          data: {
            capturedAt: Date.now(),
            renderer: source.renderer ?? null,
            pool: source.pool ?? null,
            scheduler: source.scheduler ?? null,
            adaptive: source.adaptive ?? null,
            memory: source.memory ?? null,
            traces: Array.isArray(source.traces) ? source.traces : []
          }
        }
      };
    },
    "/health": () => {
      const cfg = ApiConfig();
      if (isMode2()) {
        return {
          status: 200,
          payload: {
            success: true,
            data: {
              ok: true,
              enabled: false,
              blocked: true,
              mode: "blocked",
              composite: "blocked",
              api: {
                enabled: false,
                running: false,
                host: cfg.host,
                port: cfg.port,
                max: cfg.maxCount
              },
              compression: [...Compression_Algos],
              startedAt: 0,
              served: state.served,
              uptimeMs: 0
            }
          }
        };
      }
      const mode = PanelSource()?.snapshot?.()?.mode ?? "M0";
      const running = state.enabled === true;
      const composite = mode === "M0" ? "M0" : running ? `${mode}+M0` : mode;
      return {
        status: 200,
        payload: {
          success: true,
          data: {
            ok: true,
            enabled: cfg.enabled,
            mode,
            composite,
            api: {
              enabled: cfg.enabled,
              running,
              host: state.host || cfg.host,
              port: state.port || cfg.port,
              max: cfg.maxCount
            },
            compression: [...Compression_Algos],
            startedAt: state.startedAt,
            served: state.served,
            uptimeMs: state.startedAt ? Date.now() - state.startedAt : 0
          }
        }
      };
    },
    "/games": () => (isMode2() ? { status: 403, payload: { success: false, error: Mode2_Blocked_Msg } } : { status: 200, payload: { success: true, data: overview() } }),
    "/chars": () => (isMode2() ? { status: 403, payload: { success: false, error: Mode2_Blocked_Msg } } : { status: 200, payload: { success: true, data: chars() } }),
    "/random": ({ rawQuery, loopback }) => {
      if (isMode2()) return { status: 403, payload: { success: false, error: Mode2_Blocked_Msg } };
      const result = pick(rawQuery, loopback);
      return { status: 200, payload: { success: true, data: result } };
    },
    "/image": ({ rawQuery, headers, loopback }) => {
      if (isMode2()) return { status: 403, payload: { success: false, error: Mode2_Blocked_Msg } };
      const { payload, picked } = pickInternal({ ...rawQuery, num: 1, count: 1 }, loopback);
      const chosen = picked[0];
      const { size = 0, mtime = 0 } = payload.items[0] ?? {};
      const ext = path.extname(chosen.absolute).slice(1).toLowerCase();
      const etag = `W/"${size}-${mtime}"`;
      const respHeaders = {
        "X-Panel-Image": encodeURIComponent(chosen.bucket + "/" + chosen.char + "/" + chosen.fileName),
        ETag: etag,
        "Cache-Control": antiRepeatActive(chosen.absolute) ? Cache_Private : Cache_Public
      };
      if (etagMatches(headers["if-none-match"], etag)) return { status: 304, payload: null, headers: respHeaders };
      return {
        status: 200,
        payload: null,
        stream: fs.createReadStream(chosen.absolute),
        contentType: Ext_Map[ext] ?? "application/octet-stream",
        headers: { ...respHeaders, ...(size ? { "Content-Length": size } : {}) }
      };
    }
  };

  const jsonOf = (res, status, payload, acceptEncoding = "") => {
    const rawBuf = Buffer.from(JSON.stringify(payload));
    const { body, encoding } = compressPayload(rawBuf, acceptEncoding);
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-store",
      Vary: "Accept-Encoding"
    };
    if (encoding) headers["Content-Encoding"] = encoding;
    res.writeHead(status, headers);
    res.end(body);
  };

  const route = async (method, urlPath, rawQuery = {}, headers = {}, meta = {}) => {
    const target = String(urlPath ?? "");
    const at = target.indexOf(Prefix);
    const subRoute = at >= 0 ? target.slice(at + Prefix.length) : target;
    const clean = subRoute.split("?")[0].replace(/\/+$/, "") || "/";
    const endpoint = Object.prototype.hasOwnProperty.call(endpointMap, clean) ? endpointMap[clean] : null;
    if (!endpoint) return { status: 404, payload: { success: false, error: "没有「" + clean + "」这个接口，可用接口有 /diag、/health、/games、/chars、/random、/image" } };
    const loopback = meta.loopback ?? true;
    try {
      return await endpoint({ rawQuery, headers, loopback });
    } catch (err) {
      return { status: err.statusCode ?? 500, payload: { success: false, error: err.message } };
    }
  };

  const onRequest = async (req, res) => {
    const acceptEncoding = req.headers["accept-encoding"] ?? "";
    const remoteAddress = req.socket?.remoteAddress ?? "";
    const loopback = isLoopbackIp(remoteAddress);
    if (!takeRateToken(remoteAddress)) {
      jsonOf(res, 429, { success: false, error: "请求太频繁了，请稍后再试" }, acceptEncoding);
      return;
    }
    const url = new URL(req.url ?? "/", "http://localhost");
    const raw = Object.create(null);
    for (const [key, value] of url.searchParams) {
      if (Allowed_Query_Keys.has(key)) raw[key] = value;
    }
    if (req.method === "POST") {
      try {
        const chunks = [];
        let total = 0;
        for await (const chunk of req) {
          total += chunk.length;
          if (total > Body_Limit_Bytes) {
            jsonOf(res, 413, { success: false, error: "请求内容太大，超过了 " + Body_Limit_Bytes + " 字节的上限，可以少一点再发" }, acceptEncoding);
            req.destroy();
            return;
          }
          chunks.push(chunk);
        }
        const body = Buffer.concat(chunks).toString("utf8");
        if (body.trim()) {
          const parsed = JSON.parse(body);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid body");
          for (const key of Object.keys(parsed)) {
            if (!Allowed_Query_Keys.has(key)) continue;
            if (!Object.hasOwn(parsed, key)) continue;
            raw[key] = parsed[key];
          }
        }
      } catch {
        jsonOf(res, 400, { success: false, error: "请求内容的格式对不上，可以提交标准 JSON" }, acceptEncoding);
        return;
      }
    }
    const result = await route(req.method ?? "GET", req.url ?? "/", raw, req.headers ?? {}, { loopback });
    if (result.status === 304) {
      res.writeHead(304, result.headers ?? {});
      res.end();
      return;
    }
    if (result.stream) {
      res.writeHead(result.status, { "Content-Type": result.contentType, Vary: "Accept-Encoding", ...(result.headers ?? {}) });
      result.stream.on("error", () => {
        try {
          res.destroy();
        } catch {}
      });
      result.stream.pipe(res);
      return;
    }
    jsonOf(res, result.status, result.payload, acceptEncoding);
  };

  const PanelApi_Start = async operation => {
    if (state.disposed || state.operation !== operation) return { ok: false, canceled: true };
    armFollow();
    const cfg = ApiConfig();
    if (!cfg.enabled) return { ok: false, reason: "面板图 API 还没启用，可以在设置里打开" };
    if (!isLoopbackHost(cfg.host)) {
      if (!cfg.allowRemote) {
        Hades?.W?.(`面板图接口拒绝对非回环地址监听 (${cfg.host})，需显式开启 PanelApiAllowRemote`);
        return { ok: false, reason: "面板图 API 默认只监听本机回环地址，如需对外监听请在配置里开启 PanelApiAllowRemote" };
      }
      Hades?.W?.(`面板图接口正在监听非回环地址 (${cfg.host}:${cfg.port})，请做好网络访问隔离`);
    }
    if (state.server) return { ok: true, host: state.host, port: state.port, reused: true };

    const staleServer = global[PanelApi_Server_Symbol];
    if (staleServer && staleServer !== state.server) {
      try {
        if (typeof staleServer.closeAllConnections === "function") staleServer.closeAllConnections();
        await new Promise(resolve => {
          const timer = setTimeout(() => resolve(), 500);
          staleServer.close(() => {
            clearTimeout(timer);
            resolve();
          });
        });
      } catch {}
      if (global[PanelApi_Server_Symbol] === staleServer) delete global[PanelApi_Server_Symbol];
      if (state.disposed || state.operation !== operation) return { ok: false, canceled: true };
    }

    if (state.disposed || state.operation !== operation) return { ok: false, canceled: true };
    state.host = cfg.host;
    state.port = cfg.port;
    state.enabled = true;
    state.startedAt = Date.now();
    const server = http.createServer((req, res) => {
      onRequest(req, res).catch(() => {
        try {
          jsonOf(res, 500, { success: false, error: "服务端处理出错了，可以稍后再试" }, req?.headers?.["accept-encoding"]);
        } catch {}
      });
    });
    server.on("connection", socket => {
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
    });
    state.server = server;
    if (state.disposed || state.operation !== operation) return { ok: false, canceled: true };
    global[PanelApi_Server_Symbol] = server;
    if (state.disposed || state.operation !== operation) return { ok: false, canceled: true };
    try {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(state.port, state.host, resolve);
      });
    } catch (err) {
      const failed = server;
      if (state.server === server) {
        state.server = null;
        state.enabled = false;
      }
      if (failed && global[PanelApi_Server_Symbol] === failed) delete global[PanelApi_Server_Symbol];
      if (typeof failed?.closeAllConnections === "function") {
        try {
          failed.closeAllConnections();
        } catch {}
      }
      for (const socket of sockets) {
        try {
          socket.destroy();
        } catch {}
      }
      sockets.clear();
      if (state.disposed || state.operation !== operation) return { ok: false, canceled: true };
      if (DocHub?._diagnose) {
        try {
          const diag = DocHub._diagnose("面板图 API 启动", err, "端口: " + state.port);
          Hades.E("面板图 API 启动失败:", new Error([diag?.summary, diag?.suggestions].filter(Boolean).join(" | ").replace(/\n+/g, " | ")));
        } catch {}
      }
      throw err;
    }
    if (state.disposed || state.operation !== operation || state.server !== server) return { ok: false, canceled: true };
    const addr = server.address();
    if (addr && typeof addr === "object") state.port = addr.port;

    return { ok: true, host: state.host, port: state.port };
  };

  const start = () => {
    if (state.disposed) return Promise.resolve({ ok: false, canceled: true });
    if (state.starting && !state.stopping) return state.starting;
    const operation = ++state.operation;
    const starting = (async () => {
      if (state.stopping) await state.stopping;
      if (state.disposed || state.operation !== operation) return { ok: false, canceled: true };
      return await PanelApi_Start(operation);
    })().finally(() => {
      if (state.starting === starting) state.starting = null;
    });
    state.starting = starting;
    return starting;
  };

  const PanelApi_Stop = async () => {
    if (!state.server) return { ok: true };
    const server = state.server;
    state.server = null;
    state.enabled = false;
    if (global[PanelApi_Server_Symbol] === server) {
      delete global[PanelApi_Server_Symbol];
    }
    if (typeof server.closeAllConnections === "function") {
      try {
        server.closeAllConnections();
      } catch {}
    }
    for (const socket of sockets) {
      try {
        socket.destroy();
      } catch {}
    }
    sockets.clear();
    await new Promise(resolve => {
      const timer = setTimeout(() => resolve(), 1000);
      server.close(() => {
        clearTimeout(timer);
        resolve();
      });
    });
    return { ok: true };
  };

  const stop = () => {
    if (state.stopping) return state.stopping;
    state.operation++;
    const stopping = (async () => {
      const starting = state.starting;
      if (starting) await starting;
      return await PanelApi_Stop();
    })().finally(() => {
      if (state.stopping === stopping) state.stopping = null;
    });
    state.stopping = stopping;
    return stopping;
  };

  const dispose = () => {
    if (state.disposing) return state.disposing;
    state.disposed = true;
    state.operation++;
    if (state.followTimer) {
      clearInterval(state.followTimer);
      state.followTimer = null;
    }
    const disposing = (async () => {
      const following = state.following;
      if (following) {
        try {
          await following;
        } catch {}
      }
      await stop();
      if (Hestia?.unregister && state.regId) {
        Hestia.unregister(state.regId);
        state.regId = null;
      }
      return true;
    })().finally(() => {
      if (state.disposing === disposing) state.disposing = null;
    });
    state.disposing = disposing;
    return disposing;
  };

  const sync = async (logger, options = {}) => {
    if (state.disposed) return { ok: false, canceled: true };
    const cfg = ApiConfig();
    const shouldRun = options.forceStart || cfg.enabled;
    if (!shouldRun && state.server) {
      await stop();
      return { ok: true, action: "stopped" };
    }
    if (shouldRun && !state.server) {
      const res = await start();
      return { ...res, action: "started" };
    }
    if (shouldRun && state.server) {
      if (cfg.host !== state.host || (cfg.port !== 0 && cfg.port !== state.port)) {
        await stop();
        const res = await start();
        return { ...res, action: "restarted" };
      }
      return { ok: true, action: "updated", host: state.host, port: state.port };
    }
    return { ok: true, action: "noop" };
  };

  const followTarget = () => {
    const cfg = ApiConfig();
    return { enabled: cfg.enabled === true, host: cfg.host, port: cfg.port };
  };

  const followSettled = target => {
    if (!target.enabled) return !state.server;
    if (!state.server) return false;
    if (target.host !== state.host) return false;
    return target.port === 0 || target.port === state.port;
  };

  const followOnce = (logger, force = false) => {
    if (state.disposed) return Promise.resolve({ ok: false, canceled: true });
    if (state.following) return state.following;
    if (!force && followSettled(followTarget())) return Promise.resolve({ ok: true, action: "noop" });
    const following = (async () => {
      try {
        const result = (await sync(logger)) ?? { ok: true };
        const reason = result.ok === false ? String(result.reason ?? "原因还不清楚") : "";
        if (reason && reason !== state.lastFollowError) Hades.W(`面板图 API 自动同步失败: ${reason}`);
        state.lastFollowError = reason;
        return result;
      } catch (err) {
        const reason = err?.message ?? String(err);
        if (reason !== state.lastFollowError) Hades.E("面板图 API 自动同步失败:", err instanceof Error ? err : new Error(String(err)));
        state.lastFollowError = reason;
        return { ok: false, reason, action: "failed" };
      } finally {
        if (state.following === following) state.following = null;
      }
    })();
    state.following = following;
    return following;
  };

  const armFollow = () => {
    if (state.disposed || state.followTimer) return;
    state.followTimer = setInterval(() => {
      void followOnce();
    }, Follow_Tick_Ms);
    state.followTimer.unref?.();
  };

  const settle = async logger => {
    if (state.following) {
      try {
        await state.following;
      } catch {}
    }
    return followOnce(logger, true);
  };

  const settingsStatus = mode => {
    const cfg = ApiConfig();
    const hostMode = mode ?? PanelSource()?.snapshot?.()?.mode ?? "M1";
    const apiOn = state.enabled === true && state.server != null;
    const base = hostMode === "M2" ? { mode: "mode-api", pill: "value-mode-api" } : hostMode === "M0" ? { mode: "mode-idle", pill: "value-mode-idle" } : { mode: "mode-physical", pill: "value-mode-physical" };
    const composite = hostMode === "M0" ? "M0" : apiOn ? `${hostMode}+M0` : hostMode;
    const text = hostMode === "M0" ? "M0" : apiOn ? `M0+${hostMode}` : hostMode;
    return { ...base, text, composite, apiOn, ip: apiOn ? state.host : cfg.host, port: apiOn ? state.port : cfg.port };
  };

  const digestLine = () => {
    const panel = PanelSource()?.snapshot?.() ?? { mode: Config().PanelMode ?? "M1", status: "missing", roles: 0, entries: 0 };
    if (isMode2() || panel.status === "blocked") return "供图: 非面板图库模式 (已屏蔽)";
    const mode = panel.mode ?? "M1";
    const apiOn = state.enabled === true && state.server != null;
    const composite = mode === "M0" ? "M0" : apiOn ? `${mode}+M0` : mode;
    const modeText = mode === "M2" ? "动态注入" : mode === "M1" ? "创建副本" : "空载运行";
    return panel.status === "ready" ? `供图: ${composite} ${modeText} (${panel.roles} 角色 / ${panel.entries} 条目)` : `供图: ${composite} / ${panel.status}${panel.reason ? ` (${panel.reason})` : ""}`;
  };

  const snapshot = () => ({
    enabled: state.enabled,
    host: state.host,
    port: state.port,
    prefix: Prefix,
    served: state.served,
    startedAt: state.startedAt,
    catalog: catalog().length,
    endpoints: ["/diag", "/health", "/games", "/chars", "/random", "/image"]
  });

  const PanelApiSource = { start, stop, dispose, terminate: dispose, sync, settle, follow: followOnce, settingsStatus, digestLine, route, dispatch: route, snapshot, pick, overview, chars, catalog, compressPayload, jsonOf };
  if (Hestia?.registerStrong && state.regId) {
    Hestia.registerStrong("PanelApi", state.regId, PanelApiSource, () => {
      return PanelApiSource.dispose().catch(() => {});
    });
  }

  return PanelApiSource;
}

export { compressPayload, Min_Compress_Bytes, Compression_Algos, PanelApi_Server_Symbol };
export default { PanelApi, compressPayload };
