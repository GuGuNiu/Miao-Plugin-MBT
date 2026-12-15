import { Aphrodite_Limits } from "./Config.js";
import { Query_Download_Eligibility } from "./Eligibility.js";
import { Canonical_Host, Rotate_Domain_Execution, Sync_Browser_Session } from "./Health.js";
import {
  Build_Article_Page_Url,
  Build_Listing_Url,
  Build_Search_Url,
  Check_Blocked,
  Extract_Article_Id,
  Normalize_Url,
  Parse_Gallery_Page,
  Parse_Search_Results,
  Resolve_Url
} from "./Parser.js";
import { Detect_Waf, Should_Fallback_Browser } from "./Waf.js";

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

function Merge_Gallery_Pages(pageResults, canonicalUrl, usedDomain, mode, config, session = null) {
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
    archive: first.archive,
    session
  };
}

async function Fetch_Html_Across_Mirrors({ domains, preferredUrl = "", buildUrl, Hermes, health, pool = null, cookieJar, userAgent = "", referer = "", config }) {
  const hit = await Rotate_Domain_Execution({
    domains,
    preferredUrl,
    health,
    pool,
    Hermes,
    defaultReason: "全部镜像线路都未能取得有效响应",
    attempt: async (domain) => {
      const targetUrl = buildUrl(domain);
      const headers = userAgent ? { "User-Agent": userAgent } : {};
      const res = await Hermes.request(targetUrl, {
        timeout: config.Request_Timeout_Ms,
        stealth: "chrome",
        stealthAccept: "document",
        profile: "browser-modern",
        cookieJar,
        referer: referer || `${domain.replace(/\/+$/, "")}/`,
        headers,
        retries: 0,
        maxBodyBytes: config.Max_Html_Bytes
      });
      if (!res?.success) {
        return { ok: false, reason: res?.error?.message || "目标线路不可达" };
      }
      const waf = Detect_Waf(res.status, res.body, res.headers);
      if (waf.blocked) {
        return { ok: false, rateLimited: res.status === 403 || res.status === 429, reason: waf.reason };
      }
      if (res.status >= 400) {
        return { ok: false, reason: `目标站点返回状态 ${res.status}` };
      }
      return { ok: true, html: String(res.body || ""), url: res.finalUrl || targetUrl };
    }
  });
  return hit.ok ? hit : { ok: false, html: "", domain: "", url: "", reason: hit.reason };
}

async function Hydrate_Archive_Eligibility({ page1, activeDomain, activeDomains, firstUrl, Hermes, health, pool, session, config }) {
  if (!page1?.archive?.pageId || page1.archive.downloadUrl || page1.archive.ouoUrl || typeof Hermes?.request !== "function") {
    return { activeDomain, activeDomains };
  }
  try {
    const eligibility = await Query_Download_Eligibility({
      Hermes,
      domain: activeDomain,
      candidateDomains: activeDomains,
      pageId: page1.archive.pageId,
      eligibilityEndpoint: page1.archive.eligibilityEndpoint,
      nextUrl: page1.archive.nextUrl,
      pageUrl: firstUrl,
      cookieJar: session?.cookieJar || null,
      userAgent: session?.userAgent || "",
      health,
      pool,
      config
    });
    if (eligibility.resolvedLinks.length > 0) page1.archive.downloadUrl = eligibility.primaryUrl;
    if (eligibility.ouoUrl && !page1.archive.ouoUrl) page1.archive.ouoUrl = eligibility.ouoUrl;
    if (eligibility.requiresLogin) page1.archive.requiresLogin = true;
    if (eligibility.requiresEmail) page1.archive.requiresEmail = true;
    if (eligibility.usedDomain && Canonical_Host(eligibility.usedDomain) !== Canonical_Host(activeDomain)) {
      const nextDomain = eligibility.usedDomain;
      return {
        activeDomain: nextDomain,
        activeDomains: health.Promote_Domain(activeDomains, nextDomain)
      };
    }
  } catch {}
  return { activeDomain, activeDomains };
}

async function Crawl_Remaining_Pages_Http({
  startPage = 2,
  totalPages = 1,
  articleId,
  activeDomain,
  activeDomains,
  firstUrl,
  Hermes,
  health,
  pool,
  session,
  config,
  pauseFn
}) {
  const pages = [];
  let currentDomain = activeDomain;
  let currentDomains = activeDomains;
  let stoppedAtPage = totalPages + 1;

  for (let pageNo = startPage; pageNo <= totalPages; pageNo++) {
    await pauseFn(config.Http_Page_Delay_Min_Ms, config.Http_Page_Delay_Max_Ms);
    const pageHit = await Fetch_Html_Across_Mirrors({
      domains: currentDomains,
      preferredUrl: currentDomain,
      buildUrl: (domain) => Build_Article_Page_Url(domain, articleId, pageNo),
      Hermes,
      health,
      pool,
      cookieJar: session?.cookieJar || null,
      userAgent: session?.userAgent || "",
      referer: firstUrl,
      config
    });
    if (!pageHit.ok) {
      stoppedAtPage = pageNo;
      break;
    }
    if (Canonical_Host(pageHit.domain) !== Canonical_Host(currentDomain)) {
      currentDomain = pageHit.domain;
      currentDomains = health.Promote_Domain(pool ? await pool.Get_Domains(Hermes) : currentDomains, currentDomain);
    }
    pages.push(Resolve_Page_Media(Parse_Gallery_Page(pageHit.html, pageNo, config), pageHit.domain, config.baseUrl));
  }

  return { pages, activeDomain: currentDomain, activeDomains: currentDomains, stoppedAtPage };
}

async function Scrape_Gallery_Http({ articleId, candidateDomains, preferredUrl = "", Hermes, health, pool, session, config, pauseFn }) {
  const firstHit = await Fetch_Html_Across_Mirrors({
    domains: candidateDomains,
    preferredUrl,
    buildUrl: (domain) => Build_Article_Page_Url(domain, articleId, 1),
    Hermes,
    health,
    pool,
    cookieJar: session?.cookieJar || null,
    userAgent: session?.userAgent || "",
    config
  });
  if (!firstHit.ok) {
    return { ok: false, reason: firstHit.reason, partial: null };
  }

  let activeDomain = firstHit.domain;
  let activeDomains = health.Promote_Domain(pool ? await pool.Get_Domains(Hermes) : candidateDomains, activeDomain);
  const page1 = Resolve_Page_Media(Parse_Gallery_Page(firstHit.html, 1, config), activeDomain, config.baseUrl);
  const totalPages = Math.max(1, Math.min(config.maxGalleryPages, Number(page1.totalPages) || 1));

  ({ activeDomain, activeDomains } = await Hydrate_Archive_Eligibility({
    page1,
    activeDomain,
    activeDomains,
    firstUrl: firstHit.url,
    Hermes,
    health,
    pool,
    session,
    config
  }));

  const rest = await Crawl_Remaining_Pages_Http({
    startPage: 2,
    totalPages,
    articleId,
    activeDomain,
    activeDomains,
    firstUrl: firstHit.url,
    Hermes,
    health,
    pool,
    session,
    config,
    pauseFn
  });

  const merged = Merge_Gallery_Pages([page1, ...rest.pages], firstHit.url, rest.activeDomain, "http", config, session);
  return { ok: true, result: merged };
}

async function Navigate_Browser_Page(page, targetUrl, pollMaxMs = 0, pollStepMs = 300) {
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

async function Scrape_Gallery_Page1_Browser({ articleId, candidateDomains, preferredUrl = "", Hermes = null, Morpheus, health, pool = null, session, config, Hades }) {
  if (typeof Morpheus?.withPage !== "function") {
    return { ok: false, reason: "无可用渲染浏览器上下文" };
  }
  const pollMaxMs = Number(config.Eligibility_Poll_Timeout_Ms) || Aphrodite_Limits.Eligibility_Poll_Timeout_Ms;
  const pollStepMs = Number(config.Eligibility_Poll_Step_Ms) || Aphrodite_Limits.Eligibility_Poll_Step_Ms;

  return await Morpheus.withPage(async (page) => {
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

    const synced = await Sync_Browser_Session(page, page1Hit.url, session?.cookieJar || null);
    if (session && synced.userAgent) session.userAgent = synced.userAgent;

    return {
      ok: true,
      domain: page1Hit.domain,
      url: page1Hit.url,
      html: page1Hit.html,
      sessionSynced: synced.importedCount > 0 || Boolean(synced.userAgent)
    };
  }, Hades, { deadlineMs: 45000 });
}

async function Scrape_Remaining_Pages_Browser({ startPage, totalPages, articleId, activeDomains, activeDomain, Hermes = null, Morpheus, health, pool = null, config, Hades, pauseFn }) {
  if (typeof Morpheus?.withPage !== "function" || startPage > totalPages) {
    return { pages: [], activeDomain };
  }
  const pollStepMs = Number(config.Eligibility_Poll_Step_Ms) || Aphrodite_Limits.Eligibility_Poll_Step_Ms;

  return await Morpheus.withPage(async (page) => {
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
  }, Hades, { deadlineMs: 45000 });
}

async function Scrape_Gallery_Browser_Handoff({
  articleId,
  candidateDomains,
  preferredUrl = "",
  Hermes = null,
  Morpheus,
  health,
  pool = null,
  session,
  config,
  Hades,
  pauseFn
}) {
  const page1Hit = await Scrape_Gallery_Page1_Browser({
    articleId,
    candidateDomains,
    preferredUrl,
    Hermes,
    Morpheus,
    health,
    pool,
    session,
    config,
    Hades
  });
  if (!page1Hit.ok) return { ok: false, reason: page1Hit.reason };

  let activeDomain = page1Hit.domain;
  let activeDomains = health.Promote_Domain(pool ? await pool.Get_Domains(Hermes) : candidateDomains, activeDomain);
  const page1 = Resolve_Page_Media(Parse_Gallery_Page(page1Hit.html, 1, config), activeDomain, config.baseUrl);
  const pages = [page1];
  const totalPages = Math.max(1, Math.min(config.maxGalleryPages, Number(page1.totalPages) || 1));

  ({ activeDomain, activeDomains } = await Hydrate_Archive_Eligibility({
    page1,
    activeDomain,
    activeDomains,
    firstUrl: page1Hit.url,
    Hermes,
    health,
    pool,
    session,
    config
  }));

  let usedHttpHandoff = false;
  let nextPage = 2;

  if (totalPages >= 2 && typeof Hermes?.request === "function") {
    const httpRest = await Crawl_Remaining_Pages_Http({
      startPage: 2,
      totalPages,
      articleId,
      activeDomain,
      activeDomains,
      firstUrl: page1Hit.url,
      Hermes,
      health,
      pool,
      session,
      config,
      pauseFn
    });
    if (httpRest.pages.length > 0) {
      usedHttpHandoff = true;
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

  const finalMode = usedHttpHandoff && nextPage > totalPages ? "browser-handoff" : "browser";
  return { ok: true, result: Merge_Gallery_Pages(pages, page1Hit.url, activeDomain, finalMode, config, session) };
}

export async function Scrape_Gallery({
  urlOrId,
  Hermes,
  Morpheus = null,
  pool,
  health,
  config,
  session = null,
  Hades = null,
  pauseFn = Polite_Pause
}) {
  const articleId = Extract_Article_Id(urlOrId);
  if (!articleId) {
    return { ok: false, blocked: false, reason: "没有识别出有效的作品编号或链接" };
  }
  const activeSession =
    session && typeof session === "object"
      ? session
      : { cookieJar: typeof Hermes?.createCookieJar === "function" ? Hermes.createCookieJar() : null, userAgent: "" };
  const domains = await pool.Get_Domains(Hermes);
  const preferredUrl = /^https?:\/\//i.test(String(urlOrId || "")) ? String(urlOrId) : "";

  const httpAttempt = await Scrape_Gallery_Http({
    articleId,
    candidateDomains: domains,
    preferredUrl,
    Hermes,
    health,
    pool,
    session: activeSession,
    config,
    pauseFn
  });

  let finalResult = httpAttempt.ok ? httpAttempt.result : null;
  let failureReason = httpAttempt.ok ? "" : httpAttempt.reason;

  if ((!finalResult || Should_Fallback_Browser(finalResult)) && config.allowBrowserFallback !== false && typeof Morpheus?.withPage === "function") {
    const latestDomains = await pool.Get_Domains(Hermes);
    const browserAttempt = await Scrape_Gallery_Browser_Handoff({
      articleId,
      candidateDomains: latestDomains,
      preferredUrl,
      Hermes,
      Morpheus,
      health,
      pool,
      session: activeSession,
      config,
      Hades,
      pauseFn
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
  session = null,
  Hades = null
}) {
  const cleanKw = String(keyword || "").trim();
  if (cleanKw.length < (config.Min_Keyword_Len || Aphrodite_Limits.Min_Keyword_Len)) {
    return { ok: false, results: [], reason: "搜索关键词至少需要 2 个字" };
  }
  const pageNo = Math.max(1, Number(page) || 1);
  const activeSession =
    session && typeof session === "object"
      ? session
      : { cookieJar: typeof Hermes?.createCookieJar === "function" ? Hermes.createCookieJar() : null, userAgent: "" };
  const domains = await pool.Get_Domains(Hermes);

  const hit = await Fetch_Html_Across_Mirrors({
    domains,
    buildUrl: (domain) => Build_Search_Url(domain, cleanKw, pageNo),
    Hermes,
    health,
    pool,
    cookieJar: activeSession.cookieJar,
    userAgent: activeSession.userAgent,
    config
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
        const synced = await Sync_Browser_Session(browserPage, navHit.url, activeSession.cookieJar);
        if (synced.userAgent) activeSession.userAgent = synced.userAgent;
        const results = Parse_Search_Results(navHit.html, navHit.domain, config).filter(
          (item) => !Check_Blocked({ title: item.title, categories: item.category ? [item.category] : [] }, config).blocked
        );
        return { ok: true, keyword: cleanKw, page: pageNo, usedDomain: navHit.domain, mode: "browser", results };
      }, Hades, { deadlineMs: 45000 });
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
  session = null,
  Hades = null,
  pauseFn = Polite_Pause
}) {
  const activeSession =
    session && typeof session === "object"
      ? session
      : { cookieJar: typeof Hermes?.createCookieJar === "function" ? Hermes.createCookieJar() : null, userAgent: "" };
  const domains = await pool.Get_Domains(Hermes);
  const listingPaths = Array.isArray(config?.randomListingPaths) ? config.randomListingPaths.filter(Boolean) : [];
  const maxPage = Math.max(1, Number(config?.Random_Listing_Max_Page) || 1);
  const maxCandidates = Math.max(1, Number(config?.Max_Random_Candidates) || 1);
  const maxAttempts = Math.max(1, Number(config?.Max_Random_Pick_Attempts) || 1);
  const candidates = [];
  const seen = new Set();

  const Collect_Candidates = (items) => {
    for (const item of items) {
      if (candidates.length >= maxCandidates) return;
      const key = item.id || item.url;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const blocked = Check_Blocked({ title: item.title, categories: item.category ? [item.category] : [] }, config);
      if (blocked.blocked) continue;
      candidates.push(item);
    }
  };

  for (const listingPath of listingPaths) {
    for (let pageNum = 1; pageNum <= maxPage; pageNum += 1) {
      if (candidates.length >= maxCandidates) break;
      const hit = await Fetch_Html_Across_Mirrors({
        domains,
        buildUrl: (domain) => Build_Listing_Url(domain, listingPath, pageNum),
        Hermes,
        health,
        pool,
        cookieJar: activeSession.cookieJar,
        userAgent: activeSession.userAgent,
        config
      });
      if (!hit.ok) break;
      Collect_Candidates(Parse_Search_Results(hit.html, hit.domain, config));
      await pauseFn(config.Http_Page_Delay_Min_Ms, config.Http_Page_Delay_Max_Ms);
    }
    if (candidates.length >= maxCandidates) break;
  }

  if (!candidates.length && config.allowBrowserFallback !== false && typeof Morpheus?.withPage === "function") {
    try {
      const browserRes = await Morpheus.withPage(async (browserPage) => {
        browserPage.setDefaultNavigationTimeout(25000);
        for (const listingPath of listingPaths) {
          const navHit = await Rotate_Domain_Execution({
            domains,
            health,
            pool,
            Hermes,
            attempt: (domain) => Navigate_Browser_Page(browserPage, Build_Listing_Url(domain, listingPath, 1), 0, 300)
          });
          if (!navHit.ok) continue;
          const synced = await Sync_Browser_Session(browserPage, navHit.url, activeSession.cookieJar);
          if (synced.userAgent) activeSession.userAgent = synced.userAgent;
          Collect_Candidates(Parse_Search_Results(navHit.html, navHit.domain, config));
          if (candidates.length) break;
        }
        return candidates.length ? { ok: true } : null;
      }, Hades, { deadlineMs: 45000 });
      if (!browserRes?.ok) return { ok: false, blocked: false, reason: "这次没有找到可以展示的图包" };
    } catch {}
  }

  if (!candidates.length) return { ok: false, blocked: false, reason: "这次没有找到可以展示的图包" };

  const pending = [...candidates];
  let lastReason = "";
  for (let attempt = 0; attempt < maxAttempts && pending.length; attempt += 1) {
    const index = Math.floor(Math.random() * pending.length);
    const [picked] = pending.splice(index, 1);
    const outcome = await Scrape_Gallery({
      urlOrId: picked.url || picked.id,
      Hermes,
      Morpheus,
      pool,
      health,
      config,
      session: activeSession,
      Hades,
      pauseFn
    });
    if (outcome.ok) {
      return { ok: true, blocked: false, result: outcome.result, candidate: { id: picked.id, title: picked.title, category: picked.category } };
    }
    if (!outcome.blocked) lastReason = outcome.reason || lastReason;
  }

  return { ok: false, blocked: false, reason: lastReason || "这次没有找到可以展示的图包" };
}
