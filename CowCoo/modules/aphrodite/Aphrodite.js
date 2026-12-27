import { Resolve_Hades } from "../infra/Hades.js";
import { Aphrodite_Limits, Resolve_Aphrodite_Config } from "./Config.js";
import { Domain_Health_Tracker, Domain_Pool, Probe_Domains, Is_Same_Site_Mirror, Rotate_Domain_Execution, Swap_Origin } from "./Health.js";
import { Aphrodite_Rule_List, Parse_Command, Require_Non_Empty_Target, isSiteHashCommand } from "./Rule.js";
import { Scrape_Gallery, Search_Gallery, Search_Random_Gallery } from "./Scraper.js";
import { Argus } from "../argus/Argus.js";
import { Aphrodite_Intent_Spec, Valid_Aphrodite_Intents, Write_Aphrodite_Intents } from "./IntentSpec.js";

const Aphrodite_Runtime_Symbol = Symbol.for("Yz.CowCoo.MBT.Aphrodite.Runtime.v1");
const Site_L3_Miss_Ms = 5000;
const Site_L3_Miss_Max = 200;
const Site_L3_Confidence = 0.78;
const Site_L3_Write_Confidence = 0.85;
const Site_Fallback_Hint = "这条图站指令没看懂，可以发 #图站帮助 看看，或直接试 #图站搜索白丝。";

function Sniff_Mime(buffer, url = "") {
  if (Buffer.isBuffer(buffer) && buffer.length >= 12) {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return "image/gif";
    if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  }
  if (/\.png(?:\?|$)/i.test(url)) return "image/png";
  if (/\.webp(?:\?|$)/i.test(url)) return "image/webp";
  if (/\.gif(?:\?|$)/i.test(url)) return "image/gif";
  return "image/jpeg";
}

function Image_Format_Tag(url = "") {
  const match = /\.(jpe?g|png|webp|gif|avif)(?:\?|$)/i.exec(String(url));
  return match ? match[1].toUpperCase().replace("JPEG", "JPG") : "IMG";
}

async function Fetch_Single_Image(targetUrl, { Hermes, referer, cookieJar, userAgent = "", maxBytes }) {
  try {
    const headers = userAgent ? { "User-Agent": userAgent } : {};
    const res = await Hermes.request(targetUrl, {
      timeout: Aphrodite_Limits.Image_Timeout_Ms,
      connectTimeout: Aphrodite_Limits.Image_Connect_Timeout_Ms,
      stealth: "chrome",
      stealthAccept: "image",
      referer: referer || targetUrl,
      cookieJar,
      headers,
      profile: "browser-modern",
      buffer: true,
      retries: 0,
      skipGate: true,
      maxBodyBytes: maxBytes
    });
    if (res?.success && res.status >= 200 && res.status < 300 && Buffer.isBuffer(res.body) && res.body.length > 0) {
      const mime = Sniff_Mime(res.body, targetUrl);
      return { ok: true, src: `data:${mime};base64,${res.body.toString("base64")}` };
    }
    return {
      ok: false,
      clientError: res?.status === 404 || res?.status === 410,
      rateLimited: res?.status === 403 || res?.status === 429,
      reason: res?.error?.message || `HTTP ${res?.status || 0}`
    };
  } catch (err) {
    return { ok: false, reason: err?.message || "image error" };
  }
}

const Image_Cache_TTL_Ms = 10 * 60 * 1000;
const Image_Cache_Max_Entries = 160;
const Image_Cache_Max_Chars = 48 * 1024 * 1024;

async function Fetch_Preview_Src(item, { Hermes, health = null, pool = null, mirrorPool = [], referer = "", cookieJar = null, userAgent = "", maxBytes = 2 * 1024 * 1024, imageCache = null, imageInflight = null }) {
  const key = String(item?.url || "");
  if (!key) return { src: "", hydrated: false };
  if (imageCache) {
    const hit = imageCache.get(key);
    if (hit) {
      if (hit.expiresAt > Date.now()) {
        imageCache.delete(key);
        imageCache.set(key, hit);
        return { src: hit.src, hydrated: true };
      }
      imageCache.delete(key);
    }
  }
  const pending = imageInflight?.get(key);
  if (pending) return await pending;
  const Fetch_Mirror = async () => {
    const hit = await Rotate_Domain_Execution({
      domains: mirrorPool,
      preferredUrl: key,
      health,
      pool,
      Hermes,
      attempt: (mirrorDomain) =>
        Fetch_Single_Image(Swap_Origin(key, mirrorDomain), {
          Hermes,
          referer: `${mirrorDomain.replace(/\/+$/, "")}/`,
          cookieJar,
          userAgent,
          maxBytes
        })
    });
    return hit.ok ? { src: hit.src, hydrated: true } : { src: "", hydrated: false };
  };
  const task = (async () => {
    const direct = await Fetch_Single_Image(key, { Hermes, referer, cookieJar, userAgent, maxBytes });
    if (direct.ok) return { src: direct.src, hydrated: true };
    if (mirrorPool.length > 0 && Is_Same_Site_Mirror(key, mirrorPool)) return await Fetch_Mirror();
    return { src: "", hydrated: false };
  })();
  if (imageInflight) {
    imageInflight.set(key, task);
    task.finally(() => {
      if (imageInflight.get(key) === task) imageInflight.delete(key);
    }).catch(() => {});
  }
  const resolved = await task;
  if (resolved.hydrated && imageCache) {
    imageCache.set(key, { src: resolved.src, expiresAt: Date.now() + Image_Cache_TTL_Ms });
    let totalChars = 0;
    for (const entry of imageCache.values()) totalChars += entry.src.length;
    while (imageCache.size > Image_Cache_Max_Entries || (totalChars > Image_Cache_Max_Chars && imageCache.size > 1)) {
      const oldestKey = imageCache.keys().next().value;
      const oldestEntry = imageCache.get(oldestKey);
      totalChars -= oldestEntry?.src?.length || 0;
      imageCache.delete(oldestKey);
    }
  }
  return resolved;
}

async function Hydrate_Preview_Items(items, { Hermes, health = null, pool = null, domains = [], referer = "", cookieJar = null, userAgent = "", concurrency = 4, maxBytes = 2 * 1024 * 1024, imageCache = null, imageInflight = null }) {
  if (!Hermes || typeof Hermes.request !== "function") {
    return items.map((item) => ({ ...item, src: item.url, hydrated: false }));
  }
  const output = new Array(items.length);
  const mirrorPool = Array.isArray(domains) && domains.length > 0 ? domains : pool?.getSnapshot?.().domains || [];
  const context = { Hermes, health, pool, mirrorPool, referer, cookieJar, userAgent, maxBytes, imageCache, imageInflight };
  let cursor = 0;

  const runner = async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      const item = items[idx];
      const fetched = await Fetch_Preview_Src(item, context);
      output[idx] = { ...item, src: fetched.src, hydrated: fetched.hydrated };
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => runner());
  await Promise.all(workers);
  return output;
}

export function Aphrodite(ctx = {}) {
  const {
    MiaoPluginMBT,
    Hermes,
    Morpheus,
    Pheme,
    Metis,
    Hestia,
    Moirai,
    DocHub,
    CowStore,
    Ananke = null,
    Nomos = null,
    Cerberus = null,
    HotModule = null,
    AgentSource = null
  } = ctx;
  const Hades = Resolve_Hades(ctx, ctx?.Hades || console);
  const Host_Version = String(MiaoPluginMBT?.Version ?? "");
  const config = Resolve_Aphrodite_Config(MiaoPluginMBT?.MBTConfig);
  const health = Domain_Health_Tracker();
  const pool = Domain_Pool({ config });
  const argus = ctx.Argus || Argus({ Hermes, Morpheus, Hades, opsPath: ctx.opsPath || MiaoPluginMBT?.Paths?.OpsPath, yzPath: ctx.yzPath || MiaoPluginMBT?.Paths?.YzPath });
  const fides = argus.Access_Fides(config.baseUrl || "");
  const cache = new Map();
  const imageCache = new Map();
  const imageInflight = new Map();
  let randomChain = Promise.resolve();
  const lock = typeof Metis === "function" ? new Metis("Aphrodite", Hades) : null;

  let warmPromise = null;
  const Warm_Domains = () => {
    if (!warmPromise) {
      warmPromise = (async () => {
        await Promise.all([
          pool.Get_Domains(Hermes),
          Probe_Domains({ domains: config.domains, Hermes, health })
        ]);
      })().catch(() => {});
    }
    return warmPromise;
  };

  let active = false;
  let currentGen = Number(Moirai?.currentGen) || 0;
  let reaperToken = null;
  let cachedAgent = null;
  let cachedAgentVersion = null;
  const l3InflightMap = new Map();
  const l3MissCache = new Map();

  const Clear_L3_State = () => {
    try {
      cachedAgent?.dispose?.();
    } catch {}
    cachedAgent = null;
    cachedAgentVersion = null;
    l3InflightMap.clear();
    l3MissCache.clear();
  };

  const syncGen = (gen) => {
    const parsed = Number(gen);
    if (Number.isFinite(parsed) && parsed > currentGen) {
      currentGen = parsed;
      Clear_L3_State();
    }
    return currentGen;
  };

  const start = async () => {
    active = true;
    if (typeof Hestia?.register === "function" && !reaperToken) {
      reaperToken = Hestia.register("Aphrodite", "AphroditeCache", cache, () => {
        cache.clear();
        imageCache.clear();
        imageInflight.clear();
      });
    }
    return true;
  };

  const stop = async () => {
    active = false;
    cache.clear();
    imageCache.clear();
    imageInflight.clear();
    randomChain = Promise.resolve();
    return true;
  };

  const dispose = async () => {
    await stop();
    Clear_L3_State();
    if (reaperToken && typeof Hestia?.unregister === "function") {
      try {
        Hestia.unregister("AphroditeCache");
      } catch {}
    }
    reaperToken = null;
    if (globalThis[Aphrodite_Runtime_Symbol] === AphroditeSource) {
      delete globalThis[Aphrodite_Runtime_Symbol];
    }
    return true;
  };

  const terminate = dispose;

  const Reply_Text = async (e, text) => {
    if (typeof Pheme?.quote === "function") {
      await Pheme.quote(e, text);
      return;
    }
    if (typeof e?.reply === "function") {
      await e.reply(text);
    }
  };

  const Deliver_Image = async (e, img, fallbackText) => {
    const logger = e?.logger || Hades;
    if (!img) {
      await Reply_Text(e, fallbackText);
      return false;
    }
    if (typeof Pheme?.img === "function") {
      return (await Pheme.img(e, img, fallbackText, logger)) !== false;
    }
    if (typeof MiaoPluginMBT?.ReplyImg === "function") {
      return (await MiaoPluginMBT.ReplyImg(e, img, fallbackText, logger)) !== false;
    }
    await Reply_Text(e, fallbackText);
    return false;
  };

  const Build_Gallery_View = async (gallery, { page = 1, pageSize = config.defaultPageSize, hydrate = true } = {}) => {
    const images = Array.isArray(gallery?.images) ? gallery.images : [];
    const availableImages = images.length;
    const coverUrl = String(gallery?.coverUrl || "");
    const coverIsFirst = coverUrl !== "" && String(images[0]?.url || "") === coverUrl;
    const previewStart = coverIsFirst ? 1 : 0;
    const availablePreview = Math.max(0, availableImages - previewStart);
    const titleImageCount = Number(gallery?.totalImagesHint) || 0;
    const allPagesCrawled = Number(gallery?.pageCount) >= Number(gallery?.totalPages);
    const totalImages = !allPagesCrawled && titleImageCount > 0 ? titleImageCount : availableImages;
    const previewTotal = availablePreview;
    const perPage = Math.max(1, Math.min(36, Number(pageSize) || config.defaultPageSize));
    const renderPages = Math.max(1, Math.ceil(previewTotal / perPage));
    const currentViewPage = Math.min(renderPages, Math.max(1, Number(page) || 1));
    const offset = (currentViewPage - 1) * perPage;
    const slice = images.slice(previewStart + offset, previewStart + offset + perPage).map((img, i) => ({
      index: previewStart + offset + i + 1,
      pageIndex: img.pageIndex || 1,
      url: img.url,
      format: Image_Format_Tag(img.url)
    }));
    const galleryFides = gallery?.fides && typeof gallery.fides === "object" ? gallery.fides : fides;
    const activeJar = galleryFides?.cookieJar || fides.cookieJar || (typeof Hermes?.createCookieJar === "function" ? Hermes.createCookieJar() : null);
    const activeUa = galleryFides?.userAgent || fides.userAgent || "";
    const mirrorDomains = pool ? await pool.Get_Domains(Hermes) : [];
    const hydrateConcurrency = Math.max(1, Number(config.Hydrate_Concurrency) || 6);
    const hydrateContext = { Hermes, health, pool, domains: mirrorDomains, referer: gallery?.canonicalUrl || gallery?.usedDomain, cookieJar: activeJar, userAgent: activeUa, imageCache, imageInflight };
    let hydratedSlice;
    let coverResult;
    if (hydrate) {
      const coverIsInSlice = Boolean(coverUrl) && slice.some((item) => item.url === coverUrl);
      const targets = coverUrl && !coverIsInSlice ? [{ url: coverUrl }, ...slice] : slice;
      const hydratedAll = await Hydrate_Preview_Items(targets, { ...hydrateContext, concurrency: hydrateConcurrency });
      if (coverUrl && !coverIsInSlice) {
        coverResult = [hydratedAll[0]];
        hydratedSlice = hydratedAll.slice(1);
      } else {
        coverResult = coverUrl ? [{ src: (hydratedAll.find((item) => item.url === coverUrl) || {}).src || coverUrl }] : [{ src: coverUrl }];
        hydratedSlice = hydratedAll;
      }
    } else {
      hydratedSlice = slice.map((item) => ({ ...item, src: item.url, hydrated: false }));
      coverResult = [{ src: coverUrl }];
    }

    return {
      width: 1044,
      articleId: gallery?.articleId || "",
      title: gallery?.title || "未命名图集",
      protagonist: gallery?.protagonist || "",
      description: gallery?.description || "",
      category: gallery?.category || "未分类",
      tags: (gallery?.tags || []).slice(0, 10),
      publishTime: gallery?.publishTime || "",
      coverSrc: coverResult[0]?.src || "",
      totalImages,
      previewTotal,
      totalVideos: Array.isArray(gallery?.videos) ? gallery.videos.length : 0,
      sourcePages: Number(gallery?.totalPages) || 1,
      currentViewPage,
      renderPages,
      pageSize: perPage,
      items: hydratedSlice
    };
  };

  const Render_Gallery = async (gallery, options = {}) => {
    const view = await Build_Gallery_View(gallery, options);
    return await Morpheus.shot("AphroditeGallery", {
      tplName: "tools/aphrodite_gallery.html",
      data: view,
      width: 1044,
      Transparent_Background: true,
      logger: options.logger || Hades
    });
  };

  const Render_Help = async (options = {}) => {
    const poolSnap = pool.getSnapshot();
    return await Morpheus.shot("AphroditeHelp", {
      tplName: "help/aphrodite_help.html",
      data: {
        width: 920,
        mirrorCount: poolSnap.domains.length,
        pageSize: config.defaultPageSize,
        maxPages: config.maxGalleryPages
      },
      width: 920,
      Transparent_Background: true,
      logger: options.logger || Hades
    });
  };

  const Scrape = async (urlOrId) => {
    const cacheKey = String(urlOrId || "").trim();
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.value;

    const run = async () => {
      const outcome = await Scrape_Gallery({
        urlOrId: cacheKey,
        Hermes,
        Morpheus,
        pool,
        health,
        config,
        fides,
        Hades,
        argus
      });
      if (outcome.ok) {
        cache.set(cacheKey, { at: Date.now(), value: outcome });
        if (cache.size > 40) {
          const oldest = cache.keys().next().value;
          cache.delete(oldest);
        }
      }
      return outcome;
    };

    if (typeof lock?.run === "function") return await lock.run(run, { id: `aphrodite:${cacheKey}`, ttl: 60000, wait: true });
    return await run();
  };

  const Search = async (keyword, page = 1) => {
    return await Search_Gallery({
      keyword,
      page,
      Hermes,
      Morpheus,
      pool,
      health,
      config,
      fides,
      Hades,
      argus
    });
  };

  const Random = () => {
    const run = () =>
      Search_Random_Gallery({
        Hermes,
        Morpheus,
        pool,
        health,
        config,
        fides,
        Hades,
        argus,
        recentPickReader: CowStore?.Ap_Recent_List
          ? async () => {
              const rows = await CowStore.Ap_Recent_List(config.Random_Recent_Keep);
              return (Array.isArray(rows) ? rows : []).map((row) => String(row?.articleId || "")).filter(Boolean);
            }
          : null,
        recentPickWriter: CowStore?.Ap_Recent_Record
          ? async (articleId, title) => {
              await CowStore.Ap_Recent_Record({ articleId: String(articleId || ""), title: String(title || ""), at: Date.now(), keep: config.Random_Recent_Keep });
            }
          : null
      });
    const next = randomChain.then(run, run);
    randomChain = next.catch(() => {});
    return next;
  };

  const Network_Commands = new Set(["random", "search", "gallery"]);

  const Dispatch_Map = {
    async random(e) {
      const outcome = await Random();
      if (!outcome.ok) {
        await Reply_Text(e, outcome.reason || "这次没有找到可以展示的图包，换个时间再来看看。");
        return true;
      }
      if (typeof Morpheus?.shot !== "function") {
        const g = outcome.result;
        await Reply_Text(e, `《${g.title}》共收录 ${g.images.length} 张预览图（${g.pageCount}/${g.totalPages} 页），但当前渲染通道未就绪，暂时发不出看板图。`);
        return true;
      }
      const galleryTitle = String(outcome.result?.title || "这部图集");
      const img = await Render_Gallery(outcome.result, { page: 1, pageSize: config.defaultPageSize, hydrate: true, logger: e?.logger || Hades });
      await Deliver_Image(e, img, `《${galleryTitle}》的画册图没发出去，可以再发一次「我要看妹子」。`);
      return true;
    },

    async help(e) {
      if (typeof Morpheus?.shot !== "function") {
        await Reply_Text(e, "当前渲染通道没有就绪，图站帮助画不出来，稍后再试。");
        return true;
      }
      const img = await Render_Help({ logger: e?.logger || Hades });
      await Deliver_Image(e, img, "图站帮助图没发出去，可以再发一次 #图站帮助。");
      return true;
    },

    async search(e, parsed) {
      const res = await Search(parsed.keyword, parsed.page);
      if (!res.ok) {
        await Reply_Text(e, res.reason || "这次没搜到合适的结果，换个关键词试试。");
        return true;
      }
      if (res.results.length === 0) {
        await Reply_Text(e, `按「${res.keyword}」翻了第 ${res.page} 页，没有找到匹配的图集。`);
        return true;
      }
      const preview = res.results.slice(0, 10).map((item, idx) => `${idx + 1}. [${item.id || "-"}] ${item.title}${item.publishTime ? ` (${item.publishTime})` : ""}`);
      await Reply_Text(e, [`共找到 ${res.results.length} 部匹配图集（第 ${res.page} 页）：`, ...preview, "回复「#图站解析 <编号>」即可生成画册看板。"].join("\n"));
      return true;
    },

    async gallery(e, parsed) {
      const guard = Require_Non_Empty_Target(parsed.target, "#图站解析");
      if (!guard.ok) {
        await Reply_Text(e, guard.message);
        return true;
      }
      const outcome = await Scrape(guard.target);
      if (!outcome.ok) {
        await Reply_Text(e, outcome.blocked ? `这部图集触发了过滤规则：${outcome.reason}` : outcome.reason);
        return true;
      }
      if (typeof Morpheus?.shot !== "function") {
        const g = outcome.result;
        await Reply_Text(e, `《${g.title}》共收录 ${g.images.length} 张预览图（${g.pageCount}/${g.totalPages} 页），但当前渲染通道未就绪，暂时发不出看板图。`);
        return true;
      }
      const galleryTitle = String(outcome.result?.title || "这部图集");
      const img = await Render_Gallery(outcome.result, { page: parsed.page, pageSize: parsed.pageSize, hydrate: true, logger: e?.logger || Hades });
      await Deliver_Image(e, img, `《${galleryTitle}》的画册图没发出去，可以再发一次 #图站解析。`);
      return true;
    }
  };

  const Execute_Parsed = async (e, parsed) => {
    const action = Dispatch_Map[parsed.command];
    if (!action) return false;
    if (Network_Commands.has(parsed.command)) await Warm_Domains();
    return await action(e, parsed);
  };

  const Current_Agent_Version = () => {
    const snap = HotModule?.snapshot?.()?.agents;
    if (!snap) return null;
    return `${snap.gen ?? 0}:${snap.moiraiGen ?? 0}:${snap.reloadSeq ?? 0}:${snap.path ?? ""}`;
  };

  const Resolve_Agent = async () => {
    if (typeof AgentSource === "function") {
      try {
        return await AgentSource();
      } catch {
        return null;
      }
    }
    const version = Current_Agent_Version();
    const cacheTag = version ?? "static";
    if (cachedAgent && cachedAgentVersion === cacheTag) return cachedAgent;
    try {
      const mod = HotModule?.load ? await HotModule.load("agents") : await import("../agents/Agents.js");
      const factory = mod?.Agent ?? mod?.default?.Agent;
      if (typeof factory !== "function") {
        cachedAgent?.dispose?.();
        cachedAgent = null;
        cachedAgentVersion = null;
        return null;
      }
      cachedAgent?.dispose?.();
      cachedAgent = factory({ Ananke, Nomos, Hermes, Cerberus, getCore: () => MiaoPluginMBT });
      cachedAgentVersion = cacheTag;
      return cachedAgent;
    } catch {
      cachedAgent = null;
      cachedAgentVersion = null;
      return null;
    }
  };

  const Map_L3_Intent = (data, rawText) => {
    if (!data || typeof data !== "object") return null;
    const text = String(rawText ?? "").trim();
    const compactText = text.replace(/\s+/g, "");
    const keyword = typeof data.keyword === "string" ? data.keyword.trim() : "";
    const target = typeof data.target === "string" ? data.target.trim() : "";
    const intentTable = {
      help: { command: "help" },
      random: { command: "random" },
      search: { command: "search", keyword, page: data.page || 1 },
      gallery: { command: "gallery", target, page: data.page || 1, pageSize: data.pageSize || 12 }
    };
    const mapped = intentTable[String(data.intent ?? "").trim()];
    if (!mapped) return null;
    if (mapped.command === "gallery" && (!target || !text.includes(target))) return null;
    if (mapped.command === "search" && (!keyword || !compactText.includes(keyword.replace(/\s+/g, "")))) return null;
    if (data.page && !text.includes(String(data.page))) return null;
    return mapped;
  };

  const Store_L3_Miss = (key) => {
    l3MissCache.delete(key);
    l3MissCache.set(key, { expireAt: Date.now() + Site_L3_Miss_Ms });
    while (l3MissCache.size > Site_L3_Miss_Max) {
      const oldestKey = l3MissCache.keys().next().value;
      l3MissCache.delete(oldestKey);
    }
  };

  const Resolve_L3 = async (e, rawText) => {
    const text = String(rawText ?? "").trim();
    if (!isSiteHashCommand(text)) return false;
    const key = text.replace(/\s+/g, " ").toLowerCase();
    const cachedMiss = l3MissCache.get(key);
    if (cachedMiss) {
      if (cachedMiss.expireAt > Date.now()) {
        await Reply_Text(e, Site_Fallback_Hint);
        return true;
      }
      l3MissCache.delete(key);
    }

    let pending = l3InflightMap.get(key);
    if (!pending) {
      pending = (async () => {
        try {
          const agent = await Resolve_Agent();
          if (typeof agent?.classifyIntent !== "function") return { kind: "fallback", reason: "no_agent" };
          const res = await agent.classifyIntent(Aphrodite_Intent_Spec, text, { confidenceThreshold: Site_L3_Confidence, logger: Hades });
          if (!res?.ok) return { kind: "fallback", reason: String(res?.reason || "classify_failed") };
          const data = res.data;
          if (!data || !Valid_Aphrodite_Intents.has(data.intent) || data.intent === "none") {
            return { kind: "fallback", reason: "no_intent" };
          }
          const confidence = Number(data.confidence ?? res.confidence);
          const minConfidence = Write_Aphrodite_Intents.has(data.intent) ? Site_L3_Write_Confidence : Site_L3_Confidence;
          if (!Number.isFinite(confidence) || confidence < minConfidence) {
            return { kind: "fallback", reason: "low_confidence" };
          }
          return { kind: "ok", data };
        } catch (error) {
          return { kind: "throw", error };
        }
      })();
      l3InflightMap.set(key, pending);
    }

    let verdict;
    try {
      verdict = await pending;
    } finally {
      if (l3InflightMap.get(key) === pending) l3InflightMap.delete(key);
    }

    if (verdict.kind === "throw") throw verdict.error;
    if (verdict.kind === "fallback") {
      Hades?.D?.(`图站L3意图兜底: [${verdict.reason}]`);
      Store_L3_Miss(key);
      await Reply_Text(e, Site_Fallback_Hint);
      return true;
    }
    const mapped = Map_L3_Intent(verdict.data, text);
    if (!mapped) {
      Hades?.D?.("图站L3意图兜底: [param_rejected]");
      Store_L3_Miss(key);
      await Reply_Text(e, Site_Fallback_Hint);
      return true;
    }
    return await Execute_Parsed(e, mapped);
  };

  const Dispatch = async (e) => {
    if (!active) return false;
    const text = String(e?.msg ?? "");
    const parsed = Parse_Command(text);
    if (parsed) return await Execute_Parsed(e, parsed);
    if (!isSiteHashCommand(text)) return false;
    return await Resolve_L3(e, text);
  };

  class Controller extends plugin {
    constructor() {
      super({
        name: "『咕咕牛』图站鉴赏",
        event: "message",
        priority: 48,
        rule: Aphrodite_Rule_List
      });
    }

    async Route(e) {
      const runtime = globalThis[Aphrodite_Runtime_Symbol];
      if (!runtime || typeof runtime.Dispatch !== "function") {
        if (typeof Pheme?.quote === "function") await Pheme.quote(e, "图站鉴赏还没准备好，稍后再试。");
        return true;
      }
      try {
        await runtime.Dispatch(e);
      } catch (err) {
        if (DocHub?.report) {
          await DocHub.report(e, "图站鉴赏指令", err, "", Hades).catch(() => {
            Hades?.E?.("图站鉴赏指令执行失败:", err);
          });
        } else {
          Hades?.E?.("图站鉴赏指令执行失败:", err);
        }
        if (typeof Pheme?.quote === "function") {
          await Pheme.quote(e, "图站鉴赏这次没走通，稍后再试；一直这样的话，可以看看后台日志。");
        }
      }
      return true;
    }
  }

  const AphroditeSource = {
    start,
    stop,
    dispose,
    terminate,
    syncGen,
    Dispatch,
    Scrape,
    Search,
    Random,
    Build_Gallery_View,
    Render_Gallery,
    Render_Help,
    health,
    pool,
    config,
    PluginClass: Controller,
    rules: Aphrodite_Rule_List,
    version: Host_Version
  };

  globalThis[Aphrodite_Runtime_Symbol] = AphroditeSource;
  return AphroditeSource;
}

export default { Aphrodite };
