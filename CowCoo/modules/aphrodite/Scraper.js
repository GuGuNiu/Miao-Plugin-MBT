import { Aphrodite_Limits } from "./Config.js";
import { Canonical_Host, Rotate_Domain_Execution, Sync_Browser_Fides } from "./Health.js";
import {
  Build_Article_Page_Url,
  Build_Listing_Url,
  Build_Search_Url,
  Check_Blocked,
  Extract_Article_Id,
  Extract_Title_Image_Count,
  Normalize_Url,
  Parse_Gallery_Page,
  Parse_Search_Results,
  Resolve_Url
} from "./Parser.js";
import { Detect_Waf, Should_Fallback_Browser } from "./Waf.js";
import { Argus } from "../argus/Argus.js";
import { Assert_Public_HTTP_Url, Guard_Browser_Page } from "../infra/Hermes_NetGuard.js";

const Recent_Picks_Max = 100;
const Default_Recent_Picks = [];

const Resolve_Argus = (argus, Hermes, Morpheus, Hades) => (argus && typeof argus.Ensure_Clearance === "function" ? argus : Argus({ Hermes, Morpheus, Hades }));

const Apply_Fides_User_Agent = (fides, userAgent) => {
  if (!fides || typeof fides !== "object" || !userAgent) return;
  const descriptor = Object.getOwnPropertyDescriptor(fides, "userAgent");
  if (descriptor && !descriptor.writable && !descriptor.set) return;
  fides.userAgent = userAgent;
};

const Page_Proxy_Option = async (Hermes, url) => {
  if (typeof Hermes?.resolveRoute !== "function" || !url) return undefined;
  try {
    const route = await Hermes.resolveRoute(url);
    if (route?.useProxy && route.proxy?.host && Number(route.proxy.port) > 0) {
      return { scheme: String(route.proxy.scheme || "http").toLowerCase(), host: String(route.proxy.host), port: Number(route.proxy.port), auth: route.proxy.auth ?? null };
    }
    return { direct: true };
  } catch {
    return undefined;
  }
};

const Polite_Pause = (minMs, maxMs) => {
  const span = Math.max(0, maxMs - minMs);
  const ms = minMs + Math.round(Math.random() * span);
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

function Resolve_Page_Media(parsed, domain, baseUrl) {
  return {
    ...parsed,
    coverUrl: parsed.coverUrl ? Resolve_Url(parsed.coverUrl, domain, baseUrl) : "",
    images: (parsed.images || []).map((img) => ({
      url: Resolve_Url(img.url, domain, baseUrl),
      rawUrl: img.url,
      pageIndex: img.pageIndex
    })),
    videos: (parsed.videos || []).map((vid) => Resolve_Url(vid, domain, baseUrl))
  };
}

function Merge_Gallery_Pages(pageResults, canonicalUrl, usedDomain, mode, config, fides = null) {
  const first = pageResults[0];
  const allImages = [];
  const imgSeen = new Set();
  const allVideos = [];
  const vidSeen = new Set();
  const allTags = [];
  const tagSeen = new Set();

  for (const page of pageResults) {
    for (const img of page.images || []) {
      if (!img.url || imgSeen.has(img.url)) continue;
      imgSeen.add(img.url);
      allImages.push(img);
    }
    for (const vid of page.videos || []) {
      if (!vid || vidSeen.has(vid)) continue;
      vidSeen.add(vid);
      allVideos.push(vid);
    }
    for (const tag of page.tags || []) {
      const key = String(tag).toLowerCase();
      if (!tagSeen.has(key)) {
        tagSeen.add(key);
        allTags.push(tag);
      }
    }
  }

  return {
    source: config.id,
    sourceName: config.nameCn,
    mode,
    articleId: Extract_Article_Id(canonicalUrl),
    canonicalUrl: Normalize_Url(canonicalUrl, config.baseUrl),
    usedDomain,
    title: first.title,
    totalImagesHint: Extract_Title_Image_Count(first.title),
    rawTitle: first.rawTitle,
    protagonist: first.protagonist,
    description: first.description,
    category: first.category,
    tags: allTags,
    publishTime: first.publishTime,
    coverUrl: first.coverUrl || allImages[0]?.url || "",
    totalPages: first.totalPages,
    pageCount: pageResults.length,
    images: allImages,
    videos: allVideos,
    fides
  };
}

async function Fetch_Html_Across_Mirrors({ domains, preferredUrl = "", buildUrl, Hermes, health, pool = null, cookieJar, userAgent = "", referer = "", config, argus = null, Morpheus = null, Hades = null, allowClearance = false }) {
  const hit = await Rotate_Domain_Execution({
    domains,
    preferredUrl,
    health,
    pool,
    Hermes,
    defaultReason: "全部镜像线路都未能取得有效响应",
    attempt: async (domain) => {
      const targetUrl = buildUrl(domain);
      const hostFides = argus?.Access_Fides ? argus.Access_Fides(domain) : null;
      const effectiveUa = userAgent || hostFides?.userAgent || "";
      const baseHeaders = effectiveUa ? { "User-Agent": effectiveUa } : {};
      const activeJar = cookieJar || hostFides?.cookieJar || null;
      const requestOptions = {
        timeout: config.Request_Timeout_Ms,
        connectTimeout: Math.min(3000, config.Request_Timeout_Ms),
        stealth: "chrome",
        stealthAccept: "document",
        profile: "browser-modern",
        referer: referer || `${domain.replace(/\/+$/, "")}/`,
        retries: 0,
        skipGate: true,
        maxBodyBytes: config.Max_Html_Bytes
      };
      const Send = async (jar, headers) => await Hermes.request(targetUrl, { ...requestOptions, cookieJar: jar, headers });
      const headers = argus?.Bind_Request ? argus.Bind_Request(targetUrl, baseHeaders) : baseHeaders;
      let res = await Send(activeJar, headers);
      if (!res?.success) {
        return { ok: false, reason: res?.error?.message || "目标线路不可达" };
      }
      let waf = Detect_Waf(res.status, res.body, res.headers);
      if (waf.blocked) {
        argus?.Note_Challenge?.(targetUrl, waf.provider || "waf");
        if (allowClearance && config.allowBrowserFallback !== false && typeof argus?.Ensure_Clearance === "function" && typeof Morpheus?.withPage === "function") {
          const solved = await argus.Ensure_Clearance({ url: targetUrl, Hermes, Morpheus, Hades, priority: "P3", kind: "aphrodite" });
          if (solved.ok) {
            const retryHeaders = argus.Bind_Request(targetUrl, baseHeaders);
            const retryJar = solved.fides?.cookieJar || activeJar;
            res = await Send(retryJar, retryHeaders);
            if (res?.success) {
              waf = Detect_Waf(res.status, res.body, res.headers);
              if (!waf.blocked && res.status < 400) {
                return { ok: true, html: String(res.body || ""), url: res.finalUrl || targetUrl };
              }
            }
          }
        }
        return { ok: false, rateLimited: res?.status === 403 || res?.status === 429, reason: waf.reason };
      }
      if (res.status >= 400) {
        return { ok: false, reason: `目标站点返回状态 ${res.status}` };
      }
      return { ok: true, html: String(res.body || ""), url: res.finalUrl || targetUrl };
    }
  });
  return hit.ok ? hit : { ok: false, html: "", domain: "", url: "", reason: hit.reason };
}

async function Crawl_Remaining_Pages_HTTP({
  startPage = 2,
  totalPages = 1,
  articleId,
  activeDomain,
  activeDomains,
  firstUrl,
  Hermes,
  health,
  pool,
  fides,
  config,
  pauseFn,
  argus = null,
  Morpheus = null,
  Hades = null
}) {
  const pages = [];
  let currentDomain = activeDomain;
  let currentDomains = activeDomains;
  let stoppedAtPage = totalPages + 1;
  if (startPage > totalPages) {
    return { pages, activeDomain: currentDomain, activeDomains: currentDomains, stoppedAtPage };
  }

  const Fetch_Page = async (pageNo) =>
    await Fetch_Html_Across_Mirrors({
      domains: currentDomains,
      preferredUrl: currentDomain,
      buildUrl: (domain) => Build_Article_Page_Url(domain, articleId, pageNo),
      Hermes,
      health,
      pool,
      cookieJar: fides?.cookieJar || null,
      userAgent: fides?.userAgent || "",
      referer: firstUrl,
      config,
      argus,
      Morpheus,
      Hades,
      allowClearance: true
    });

  const Adopt_Domain = async (pageHit) => {
    if (Canonical_Host(pageHit.domain) !== Canonical_Host(currentDomain)) {
      currentDomain = pageHit.domain;
      currentDomains = health.Promote_Domain(pool ? await pool.Get_Domains(Hermes) : currentDomains, currentDomain);
    }
  };

  await pauseFn(config.HTTP_Page_Delay_Min_Ms, config.HTTP_Page_Delay_Max_Ms);
  const probeHit = await Fetch_Page(startPage);
  if (!probeHit.ok) {
    stoppedAtPage = startPage;
    return { pages, activeDomain: currentDomain, activeDomains: currentDomains, stoppedAtPage };
  }
  await Adopt_Domain(probeHit);
  pages.push(Resolve_Page_Media(Parse_Gallery_Page(probeHit.html, startPage, config), probeHit.domain, config.baseUrl));

  const concurrency = Math.max(1, Number(config.HTTP_Page_Concurrency) || 3);
  for (let waveStart = startPage + 1; waveStart <= totalPages; waveStart += concurrency) {
    await pauseFn(config.HTTP_Page_Delay_Min_Ms, config.HTTP_Page_Delay_Max_Ms);
    const waveEnd = Math.min(totalPages, waveStart + concurrency - 1);
    const wave = [];
    for (let pageNo = waveStart; pageNo <= waveEnd; pageNo++) {
      wave.push(
        Fetch_Page(pageNo).then(
          (pageHit) => ({ pageNo, ok: pageHit.ok, pageHit }),
          () => ({ pageNo, ok: false, pageHit: null })
        )
      );
    }
    const results = await Promise.all(wave);
    let failedAt = 0;
    for (const item of results) {
      if (!item.ok && (!failedAt || item.pageNo < failedAt)) failedAt = item.pageNo;
    }
    for (const item of results) {
      if (!item.ok || (failedAt && item.pageNo >= failedAt)) continue;
      await Adopt_Domain(item.pageHit);
      pages.push(Resolve_Page_Media(Parse_Gallery_Page(item.pageHit.html, item.pageNo, config), item.pageHit.domain, config.baseUrl));
    }
    if (failedAt) {
      stoppedAtPage = failedAt;
      break;
    }
  }

  return { pages, activeDomain: currentDomain, activeDomains: currentDomains, stoppedAtPage };
}

async function Scrape_Gallery_HTTP({ articleId, candidateDomains, preferredUrl = "", Hermes, health, pool, fides, config, pauseFn, argus = null, Morpheus = null, Hades = null, previewOnly = false }) {
  const firstHit = await Fetch_Html_Across_Mirrors({
    domains: candidateDomains,
    preferredUrl,
    buildUrl: (domain) => Build_Article_Page_Url(domain, articleId, 1),
    Hermes,
    health,
    pool,
    cookieJar: fides?.cookieJar || null,
    userAgent: fides?.userAgent || "",
    config,
    argus,
    Morpheus,
    Hades
  });
  if (!firstHit.ok) {
    return { ok: false, reason: firstHit.reason, partial: null };
  }

  let activeDomain = firstHit.domain;
  let activeDomains = health.Promote_Domain(pool ? await pool.Get_Domains(Hermes) : candidateDomains, activeDomain);
  const page1 = Resolve_Page_Media(Parse_Gallery_Page(firstHit.html, 1, config), activeDomain, config.baseUrl);
  const earlyBlock = Check_Blocked(
    { title: page1.title, categories: page1.category ? [page1.category] : [], protagonist: page1.protagonist, tags: page1.tags || [] },
    config
  );
  if (earlyBlock.blocked) {
    return { ok: false, blocked: true, reason: earlyBlock.reason, result: Merge_Gallery_Pages([page1], firstHit.url, activeDomain, "http", config, fides) };
  }
  if (previewOnly) {
    return { ok: true, result: Merge_Gallery_Pages([page1], firstHit.url, activeDomain, "http", config, fides) };
  }
  const totalPages = Math.max(1, Math.min(config.maxGalleryPages, Number(page1.totalPages) || 1));

  const rest = await Crawl_Remaining_Pages_HTTP({
    startPage: 2,
    totalPages,
    articleId,
    activeDomain,
    activeDomains,
    firstUrl: firstHit.url,
    Hermes,
    health,
    pool,
    fides,
    config,
    pauseFn,
    argus,
    Morpheus,
    Hades
  });

  const merged = Merge_Gallery_Pages([page1, ...rest.pages], firstHit.url, rest.activeDomain, "http", config, fides);
  return { ok: true, result: merged };
}

async function Navigate_Browser_Page(page, targetUrl, pollMaxMs = 0, pollStepMs = 300) {
  await Assert_Public_HTTP_Url(targetUrl);
  await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.waitForSelector("article", { timeout: 10000 }).catch(() => {});
  if (pollMaxMs > 0) {
    const deadline = Date.now() + pollMaxMs;
    while (Date.now() < deadline) {
      const ready = await page.evaluate(() => {
        const section = document.querySelector(".download-section");
        const btn = document.querySelector(".btn-download");
        if (!section || !btn) return true;
        return !btn.classList.contains("is-pending") && !section.classList.contains("is-pending");
      }).catch(() => true);
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, pollStepMs));
    }
  }
  const html = await page.content();
  const waf = Detect_Waf(200, html, {});
  if (waf.blocked) {
    return { ok: false, rateLimited: true, reason: waf.reason };
  }
  return { ok: true, html, url: page.url() || targetUrl };
}

async function Scrape_Gallery_Page1_Browser({ articleId, candidateDomains, preferredUrl = "", Hermes = null, Morpheus, health, pool = null, fides, config, Hades, argus = null }) {
  if (typeof Morpheus?.withPage !== "function") {
    return { ok: false, reason: "无可用渲染浏览器上下文" };
  }
  const pollMaxMs = Number(config.Eligibility_Poll_Timeout_Ms) || Aphrodite_Limits.Eligibility_Poll_Timeout_Ms;
  const pollStepMs = Number(config.Eligibility_Poll_Step_Ms) || Aphrodite_Limits.Eligibility_Poll_Step_Ms;
  const pageProxy = await Page_Proxy_Option(Hermes, preferredUrl || (candidateDomains[0] ? Build_Article_Page_Url(candidateDomains[0], articleId, 1) : ""));

  return await Morpheus.withPage(async (page) => {
    await Guard_Browser_Page(page);
    page.setDefaultNavigationTimeout(25000);
    const page1Hit = await Rotate_Domain_Execution({
      domains: candidateDomains,
      preferredUrl,
      health,
      pool,
      Hermes,
      defaultReason: "浏览器通道未能读取到有效图集页面",
      attempt: (domain) => Navigate_Browser_Page(page, Build_Article_Page_Url(domain, articleId, 1), pollMaxMs, pollStepMs)
    });
    if (!page1Hit.ok) return { ok: false, reason: page1Hit.reason };

    const synced = await Sync_Browser_Fides(page, page1Hit.url, fides?.cookieJar || null, argus);
    Apply_Fides_User_Agent(fides, synced.userAgent);

    return {
      ok: true,
      domain: page1Hit.domain,
      url: page1Hit.url,
      html: page1Hit.html,
      fidesSynced: synced.importedCount > 0 || Boolean(synced.userAgent)
    };
  }, Hades, { deadlineMs: 45000, proxy: pageProxy });
}

async function Scrape_Remaining_Pages_Browser({ startPage, totalPages, articleId, activeDomains, activeDomain, Hermes = null, Morpheus, health, pool = null, config, Hades, pauseFn }) {
  if (typeof Morpheus?.withPage !== "function" || startPage > totalPages) {
    return { pages: [], activeDomain };
  }
  const pollStepMs = Number(config.Eligibility_Poll_Step_Ms) || Aphrodite_Limits.Eligibility_Poll_Step_Ms;
  const pageProxy = await Page_Proxy_Option(Hermes, activeDomain || "");

  return await Morpheus.withPage(async (page) => {
    await Guard_Browser_Page(page);
    page.setDefaultNavigationTimeout(25000);
    const pages = [];
    let currentDomain = activeDomain;
    let currentDomains = activeDomains;

    for (let pageNo = startPage; pageNo <= totalPages; pageNo++) {
      await pauseFn(config.Browser_Page_Delay_Min_Ms, config.Browser_Page_Delay_Max_Ms);
      const pageHit = await Rotate_Domain_Execution({
        domains: currentDomains,
        preferredUrl: currentDomain,
        health,
        pool,
        Hermes,
        attempt: (domain) => Navigate_Browser_Page(page, Build_Article_Page_Url(domain, articleId, pageNo), 0, pollStepMs)
      });
      if (!pageHit.ok) break;
      if (Canonical_Host(pageHit.domain) !== Canonical_Host(currentDomain)) {
        currentDomain = pageHit.domain;
        currentDomains = health.Promote_Domain(pool ? await pool.Get_Domains(Hermes) : currentDomains, currentDomain);
      }
      pages.push(Resolve_Page_Media(Parse_Gallery_Page(pageHit.html, pageNo, config), pageHit.domain, config.baseUrl));
    }

    return { pages, activeDomain: currentDomain };
  }, Hades, { deadlineMs: 45000, proxy: pageProxy });
}

async function Scrape_Gallery_Browser_Handoff({
  articleId,
  candidateDomains,
  preferredUrl = "",
  Hermes = null,
  Morpheus,
  health,
  pool = null,
  fides,
  config,
  Hades,
  pauseFn,
  argus = null,
  previewOnly = false
}) {
  const page1Hit = await Scrape_Gallery_Page1_Browser({
    articleId,
    candidateDomains,
    preferredUrl,
    Hermes,
    Morpheus,
    health,
    pool,
    fides,
    config,
    Hades,
    argus
  });
  if (!page1Hit.ok) return { ok: false, reason: page1Hit.reason };

  let activeDomain = page1Hit.domain;
  let activeDomains = health.Promote_Domain(pool ? await pool.Get_Domains(Hermes) : candidateDomains, activeDomain);
  const page1 = Resolve_Page_Media(Parse_Gallery_Page(page1Hit.html, 1, config), activeDomain, config.baseUrl);
  const earlyBlock = Check_Blocked(
    { title: page1.title, categories: page1.category ? [page1.category] : [], protagonist: page1.protagonist, tags: page1.tags || [] },
    config
  );
  if (earlyBlock.blocked) {
    return { ok: false, blocked: true, reason: earlyBlock.reason, result: Merge_Gallery_Pages([page1], page1Hit.url, activeDomain, "browser", config, fides) };
  }
  if (previewOnly) {
    return { ok: true, result: Merge_Gallery_Pages([page1], page1Hit.url, activeDomain, "browser", config, fides) };
  }
  const pages = [page1];
  const totalPages = Math.max(1, Math.min(config.maxGalleryPages, Number(page1.totalPages) || 1));

  let usedHTTPHandoff = false;
  let nextPage = 2;

  if (totalPages >= 2 && typeof Hermes?.request === "function") {
    const httpRest = await Crawl_Remaining_Pages_HTTP({
      startPage: 2,
      totalPages,
      articleId,
      activeDomain,
      activeDomains,
      firstUrl: page1Hit.url,
      Hermes,
      health,
      pool,
      fides,
      config,
      pauseFn,
      argus,
      Morpheus,
      Hades
    });
    if (httpRest.pages.length > 0) {
      usedHTTPHandoff = true;
      pages.push(...httpRest.pages);
      activeDomain = httpRest.activeDomain;
      activeDomains = httpRest.activeDomains;
    }
    nextPage = httpRest.stoppedAtPage;
  }

  if (nextPage <= totalPages) {
    const browserRest = await Scrape_Remaining_Pages_Browser({
      startPage: nextPage,
      totalPages,
      articleId,
      activeDomains,
      activeDomain,
      Hermes,
      Morpheus,
      health,
      pool,
      config,
      Hades,
      pauseFn
    });
    if (browserRest.pages.length > 0) {
      pages.push(...browserRest.pages);
      activeDomain = browserRest.activeDomain;
    }
  }

  const finalMode = usedHTTPHandoff && nextPage > totalPages ? "browser-handoff" : "browser";
  return { ok: true, result: Merge_Gallery_Pages(pages, page1Hit.url, activeDomain, finalMode, config, fides) };
}

export async function Scrape_Gallery({
  urlOrId,
  Hermes,
  Morpheus = null,
  pool,
  health,
  config,
  fides = null,
  Hades = null,
  pauseFn = Polite_Pause,
  argus = null,
  previewOnly = false
}) {
  const articleId = Extract_Article_Id(urlOrId);
  if (!articleId) {
    return { ok: false, blocked: false, reason: "没有识别出有效的作品编号或链接" };
  }
  const activeArgus = Resolve_Argus(argus, Hermes, Morpheus, Hades);
  const activeFides =
    fides && typeof fides === "object"
      ? fides
      : activeArgus.Access_Fides("");
  const domains = await pool.Get_Domains(Hermes);
  const preferredUrl = /^https?:\/\//i.test(String(urlOrId || "")) ? String(urlOrId) : "";

  const httpAttempt = await Scrape_Gallery_HTTP({
    articleId,
    candidateDomains: domains,
    preferredUrl,
    Hermes,
    health,
    pool,
    fides: activeFides,
    config,
    pauseFn,
    argus: activeArgus,
    Morpheus,
    Hades,
    previewOnly
  });

  if (httpAttempt.blocked) return { ok: false, blocked: true, reason: httpAttempt.reason, result: httpAttempt.result };

  let finalResult = httpAttempt.ok ? httpAttempt.result : null;
  let failureReason = httpAttempt.ok ? "" : httpAttempt.reason;

  if (!previewOnly && (!finalResult || Should_Fallback_Browser(finalResult)) && config.allowBrowserFallback !== false && typeof Morpheus?.withPage === "function") {
    const latestDomains = await pool.Get_Domains(Hermes);
    const browserAttempt = await Scrape_Gallery_Browser_Handoff({
      articleId,
      candidateDomains: latestDomains,
      preferredUrl,
      Hermes,
      Morpheus,
      health,
      pool,
      fides: activeFides,
      config,
      Hades,
      pauseFn,
      argus: activeArgus,
      previewOnly
    });
    if (browserAttempt.ok && (!finalResult || browserAttempt.result.images.length >= finalResult.images.length)) {
      finalResult = browserAttempt.result;
      failureReason = "";
    } else if (!finalResult && browserAttempt.reason) {
      failureReason = browserAttempt.reason;
    }
  }

  if (!finalResult) {
    return { ok: false, blocked: false, reason: failureReason || "暂时未能拿到这部图集的页面数据" };
  }

  const blockCheck = Check_Blocked(
    {
      title: finalResult.title,
      categories: finalResult.category ? [finalResult.category] : [],
      protagonist: finalResult.protagonist,
      tags: finalResult.tags || []
    },
    config
  );
  if (blockCheck.blocked) {
    return { ok: false, blocked: true, reason: blockCheck.reason, result: finalResult };
  }

  return { ok: true, blocked: false, result: finalResult };
}

export async function Search_Gallery({
  keyword,
  page = 1,
  Hermes,
  Morpheus = null,
  pool,
  health,
  config,
  fides = null,
  Hades = null,
  argus = null
}) {
  const cleanKw = String(keyword || "").trim();
  if (cleanKw.length < (config.Min_Keyword_Len || Aphrodite_Limits.Min_Keyword_Len)) {
    return { ok: false, results: [], reason: "搜索关键词至少需要 2 个字" };
  }
  const pageNo = Math.max(1, Number(page) || 1);
  const activeArgus = Resolve_Argus(argus, Hermes, Morpheus, Hades);
  const activeFides =
    fides && typeof fides === "object"
      ? fides
      : activeArgus.Access_Fides("");
  const domains = await pool.Get_Domains(Hermes);

  const hit = await Fetch_Html_Across_Mirrors({
    domains,
    buildUrl: (domain) => Build_Search_Url(domain, cleanKw, pageNo),
    Hermes,
    health,
    pool,
    cookieJar: activeFides.cookieJar,
    userAgent: activeFides.userAgent,
    config,
    argus: activeArgus,
    Morpheus,
    Hades
  });

  if (hit.ok) {
    const results = Parse_Search_Results(hit.html, hit.domain, config).filter(
      (item) => !Check_Blocked({ title: item.title, categories: item.category ? [item.category] : [] }, config).blocked
    );
    return { ok: true, keyword: cleanKw, page: pageNo, usedDomain: hit.domain, mode: "http", results };
  }

  if (config.allowBrowserFallback !== false && typeof Morpheus?.withPage === "function") {
    try {
      const latestDomains = await pool.Get_Domains(Hermes);
      const pageProxy = await Page_Proxy_Option(Hermes, latestDomains[0] ? Build_Search_Url(latestDomains[0], cleanKw, pageNo) : "");
      const browserRes = await Morpheus.withPage(async (browserPage) => {
        browserPage.setDefaultNavigationTimeout(25000);
        const navHit = await Rotate_Domain_Execution({
          domains: latestDomains,
          health,
          pool,
          Hermes,
          attempt: (domain) => Navigate_Browser_Page(browserPage, Build_Search_Url(domain, cleanKw, pageNo), 0, 300)
        });
        if (!navHit.ok) return null;
        const synced = await Sync_Browser_Fides(browserPage, navHit.url, activeFides.cookieJar, activeArgus);
        Apply_Fides_User_Agent(activeFides, synced.userAgent);
        const results = Parse_Search_Results(navHit.html, navHit.domain, config).filter(
          (item) => !Check_Blocked({ title: item.title, categories: item.category ? [item.category] : [] }, config).blocked
        );
        return { ok: true, keyword: cleanKw, page: pageNo, usedDomain: navHit.domain, mode: "browser", results };
      }, Hades, { deadlineMs: 45000, proxy: pageProxy });
      if (browserRes?.ok) return browserRes;
    } catch {}
  }

  return { ok: false, keyword: cleanKw, page: pageNo, results: [], reason: hit.reason || "暂时未能拿到搜索结果" };
}

export async function Search_Random_Gallery({
  Hermes,
  Morpheus = null,
  pool,
  health,
  config,
  fides = null,
  Hades = null,
  pauseFn = Polite_Pause,
  argus = null,
  recentPicks = null,
  recentPickReader = null,
  recentPickWriter = null
}) {
  const activeArgus = Resolve_Argus(argus, Hermes, Morpheus, Hades);
  const activeFides =
    fides && typeof fides === "object"
      ? fides
      : activeArgus.Access_Fides("");
  const domains = await pool.Get_Domains(Hermes);
  const listingPath = String(config?.randomListingPath || (Array.isArray(config?.randomListingPaths) ? config.randomListingPaths[0] : "") || "");
  const maxPage = Math.max(1, Number(config?.Random_Listing_Max_Page) || 1);
  const maxCandidates = Math.max(1, Number(config?.Max_Random_Candidates) || 1);
  const maxAttempts = Math.max(1, Number(config?.Max_Random_Pick_Attempts) || 1);
  const recentKeep = Math.max(1, Number(config?.Random_Recent_Keep) || Recent_Picks_Max);

  const Resolve_Recent_History = async () => {
    if (typeof recentPickReader === "function") {
      try {
        const rows = await recentPickReader();
        return (Array.isArray(rows) ? rows : []).map((row) => String(row)).filter(Boolean);
      } catch {
        return [];
      }
    }
    return Array.isArray(recentPicks) ? [...recentPicks] : [...Default_Recent_Picks];
  };
  const Record_Recent_Pick = async (key, title) => {
    if (!key) return;
    if (typeof recentPickWriter === "function") {
      try {
        await recentPickWriter(key, title);
      } catch {}
      return;
    }
    const history = Array.isArray(recentPicks) ? recentPicks : Default_Recent_Picks;
    const existing = history.indexOf(key);
    if (existing >= 0) history.splice(existing, 1);
    history.push(key);
    while (history.length > recentKeep) history.shift();
  };

  const recentSet = new Set(await Resolve_Recent_History());
  const candidates = [];
  const seen = new Set();
  const Collect_Candidates = (items) => {
    for (const item of items) {
      if (candidates.length >= maxCandidates) return;
      const key = String(item.id || item.url || "");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (recentSet.has(key)) continue;
      const blocked = Check_Blocked({ title: item.title, categories: item.category ? [item.category] : [] }, config);
      if (blocked.blocked) continue;
      candidates.push(item);
    }
  };

  for (let pageNum = 1; pageNum <= maxPage && candidates.length < maxCandidates; pageNum += 1) {
    const hit = await Fetch_Html_Across_Mirrors({
      domains,
      buildUrl: (domain) => Build_Listing_Url(domain, listingPath, pageNum),
      Hermes,
      health,
      pool,
      cookieJar: activeFides.cookieJar,
      userAgent: activeFides.userAgent,
      config,
      argus: activeArgus,
      Morpheus,
      Hades
    });
    if (!hit.ok) break;
    const items = Parse_Search_Results(hit.html, hit.domain, config);
    if (items.length === 0) break;
    const seenBefore = seen.size;
    Collect_Candidates(items);
    if (seen.size === seenBefore) break;
    await pauseFn(config.HTTP_Page_Delay_Min_Ms, config.HTTP_Page_Delay_Max_Ms);
  }

  if (!candidates.length && config.allowBrowserFallback !== false && typeof Morpheus?.withPage === "function") {
    try {
      const pageProxy = await Page_Proxy_Option(Hermes, domains[0] ? Build_Listing_Url(domains[0], listingPath, 1) : "");
      const browserRes = await Morpheus.withPage(async (browserPage) => {
        browserPage.setDefaultNavigationTimeout(25000);
        const navHit = await Rotate_Domain_Execution({
          domains,
          health,
          pool,
          Hermes,
          attempt: (domain) => Navigate_Browser_Page(browserPage, Build_Listing_Url(domain, listingPath, 1), 0, 300)
        });
        if (!navHit.ok) return null;
        const synced = await Sync_Browser_Fides(browserPage, navHit.url, activeFides.cookieJar, activeArgus);
        Apply_Fides_User_Agent(activeFides, synced.userAgent);
        Collect_Candidates(Parse_Search_Results(navHit.html, navHit.domain, config));
        return candidates.length ? { ok: true } : null;
      }, Hades, { deadlineMs: 45000, proxy: pageProxy });
      if (!browserRes?.ok) return { ok: false, blocked: false, reason: "最新更新里暂时没有可展示的图包" };
    } catch {}
  }

  if (!candidates.length) return { ok: false, blocked: false, reason: "最新更新里暂时没有可展示的图包" };

  let lastReason = "";
  let attempts = 0;
  while (attempts < maxAttempts && candidates.length > 0) {
    const index = Math.floor(Math.random() * candidates.length);
    const [picked] = candidates.splice(index, 1);
    attempts += 1;
    const outcome = await Scrape_Gallery({
      urlOrId: picked.url || picked.id,
      Hermes,
      Morpheus,
      pool,
      health,
      config,
      fides: activeFides,
      Hades,
      pauseFn,
      argus: activeArgus,
      previewOnly: true
    });
    if (outcome.ok) {
      await Record_Recent_Pick(String(picked.id || picked.url || ""), String(picked.title || ""));
      return { ok: true, blocked: false, result: outcome.result, candidate: { id: picked.id, title: picked.title, category: picked.category } };
    }
    if (!outcome.blocked) lastReason = outcome.reason || lastReason;
  }

  return { ok: false, blocked: false, reason: lastReason || "最新更新里暂时没有可展示的图包" };
}
