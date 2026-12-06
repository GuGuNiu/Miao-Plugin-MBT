import { Unseal_Text } from "../infra/Calypso.js";
import { Aphrodite_Limits, Aphrodite_Site_Config, Escape_Reg } from "./Config.js";
import { Extract_Tag_Blocks, Find_Element_By_Class, Find_Tag_Openings, First_Tag_Text, Has_Class, Strip_Tags } from "./Dom.js";

const Article_Segment_Pattern = Escape_Reg(Aphrodite_Site_Config.articleSegment);
const Article_Id_Reg = new RegExp(Article_Segment_Pattern + "(\\d+)", "i");
const Pagination_Reg = /第\s*(\d+)\s*[页頁][\s\S]*?共\s*(\d+)\s*[页頁]/;
const Cover_Date_Reg = /(\d{4})\/(\d{2})\/(\d{2})\//;
const Ouo_Domain_Pat = [Unseal_Text(["z2idgK", "9aPRk"]), Unseal_Text(["1XJNzyg7", "Bc_Y4xQ"])].map(Escape_Reg).join("|");
const Ouo_Link_Reg = new RegExp(`https?:\\/\\/(?:www\\.)?(?:${Ouo_Domain_Pat})\\/[A-Za-z0-9]+`, "gi");
const Script_M3u8_Reg = /https?:\/\/[^\s"'<>\\]+\.m3u8[^\s"'<>\\]*/gi;
const Protagonist_Separators = [" – ", " — ", " - ", " –", "—", "–"];
const Gallery_Image_Attrs = ["data-src", "data-original-src", "data-original", "data-lazy-src", "src"];
const Search_Image_Attrs = ["data-original-src", "data-src", "data-original", "src"];

export function Extract_Article_Id(input) {
  if (!input) return "";
  const text = String(input).trim();
  if (/^\d+$/.test(text)) return text;
  const match = Article_Id_Reg.exec(text);
  return match ? match[1] : "";
}

export function Resolve_Url(rawUrl, domain = "", fallbackBase = Aphrodite_Site_Config.baseUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  const origin = String(domain || fallbackBase || "").trim().replace(/\/+$/, "");
  if (raw.startsWith("/")) return origin ? `${origin}${raw}` : raw;
  return origin ? `${origin}/${raw}` : raw;
}

export function Normalize_Url(rawUrl, baseUrl = Aphrodite_Site_Config.baseUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const canonical = new URL(baseUrl);
    return `${canonical.protocol}//${canonical.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return raw;
  }
}

export function Is_Listing_Page(rawUrl) {
  return !String(rawUrl || "").includes(Aphrodite_Site_Config.articleSegment);
}

export function Build_Article_Page_Url(domain, articleId, pageNum = 1) {
  const origin = String(domain || Aphrodite_Site_Config.baseUrl).replace(/\/+$/, "");
  const id = Extract_Article_Id(articleId);
  if (!id) return origin;
  const page = Math.max(1, Number(pageNum) || 1);
  const articleSegment = Aphrodite_Site_Config.articleSegment;
  const pageSegment = Aphrodite_Site_Config.pageSegment;
  return page <= 1 ? `${origin}${articleSegment}${id}/` : `${origin}${articleSegment}${id}${pageSegment}${page}/`;
}

export function Build_Search_Url(domain, keyword, pageNum = 1) {
  const origin = String(domain || Aphrodite_Site_Config.baseUrl).replace(/\/+$/, "");
  const page = Math.max(1, Number(pageNum) || 1);
  const query = encodeURIComponent(String(keyword || "").trim());
  const pageSegment = Aphrodite_Site_Config.pageSegment;
  const searchMarker = Aphrodite_Site_Config.searchMarker;
  return page <= 1 ? `${origin}/${searchMarker}${query}` : `${origin}${pageSegment}${page}/${searchMarker}${query}`;
}

export function Build_Listing_Url(domain, listingPath, pageNum = 1) {
  const origin = String(domain || Aphrodite_Site_Config.baseUrl).replace(/\/+$/, "");
  const path = String(listingPath || "").trim().replace(/\/+$/, "");
  const page = Math.max(1, Number(pageNum) || 1);
  if (!path) return origin;
  const pageSegment = Aphrodite_Site_Config.pageSegment;
  if (page <= 1) return `${origin}${path}/`;
  return `${origin}${path}${pageSegment}${page}/`;
}

export function Clean_Title(rawTitle, config = Aphrodite_Site_Config) {
  let text = String(rawTitle || "").trim();
  if (!text) return "";
  text = text.replace(/^\[[^\]]*\]\s*/, "").trim();
  const prefixes = Array.isArray(config?.publisherPrefixes) ? config.publisherPrefixes : Aphrodite_Site_Config.publisherPrefixes;
  for (const prefix of prefixes) {
    if (prefix && text.startsWith(prefix)) {
      text = text.slice(prefix.length).trim();
    }
  }
  const suffixPatterns = Array.isArray(config?.titleSuffixPatterns) ? config.titleSuffixPatterns : Aphrodite_Site_Config.titleSuffixPatterns;
  for (const pattern of suffixPatterns) {
    try {
      const cleaned = pattern.replace(/^\(\?i\)/, "");
      const reg = new RegExp(cleaned, "i");
      text = text.replace(reg, "").trim();
    } catch {}
  }
  return text.replace(/\s*[-\s]*$/, "").trim();
}

export function Extract_Protagonist(title) {
  const clean = String(title || "").trim();
  if (!clean) return "";
  for (const sep of Protagonist_Separators) {
    const idx = clean.indexOf(sep);
    if (idx > 0) {
      const candidate = clean.slice(0, idx).trim();
      if (candidate.length >= 2 && candidate.length <= 50) return candidate;
      return "";
    }
  }
  return "";
}

export function Extract_Description(title, protagonist = "") {
  let desc = String(title || "");
  if (protagonist) desc = desc.split(protagonist).join("");
  return desc.replace(/^[ \t-]+/, "").trim();
}

export function Match_Blocked_Tag(text, config = Aphrodite_Site_Config) {
  const source = String(text || "").toLowerCase();
  if (!source) return "";
  for (const blockedTag of config?.blockedTags || []) {
    const rule = String(blockedTag || "").trim().toLowerCase();
    if (!rule) continue;
    if (/[^a-z0-9]/.test(rule)) {
      if (source.includes(rule)) return String(blockedTag);
      continue;
    }
    if (new RegExp(`(^|[^a-z0-9])${rule}([^a-z0-9]|$)`).test(source)) return String(blockedTag);
  }
  return "";
}

export function Check_Blocked(meta = {}, config = Aphrodite_Site_Config, userRules = []) {
  const titleLower = String(meta.title || "").toLowerCase();
  const titleKeywords = config?.blockedTitleKeywords || [];
  for (const kw of titleKeywords) {
    if (kw && titleLower.includes(String(kw).toLowerCase())) {
      return { blocked: true, reason: `标题命中屏蔽关键词: ${kw}` };
    }
  }
  const categories = Array.isArray(meta.categories) ? meta.categories : meta.category ? [meta.category] : [];
  for (const blockedCat of config?.blockedCategories || []) {
    if (!blockedCat) continue;
    const hit = categories.some((cat) => String(cat || "").toLowerCase().includes(String(blockedCat).toLowerCase()));
    if (hit) return { blocked: true, reason: `分类命中屏蔽规则: ${blockedCat}` };
  }
  const protagonist = String(meta.protagonist || "").trim().toLowerCase();
  if (protagonist) {
    for (const blockedPerson of config?.blockedProtagonists || []) {
      if (blockedPerson && protagonist === String(blockedPerson).trim().toLowerCase()) {
        return { blocked: true, reason: `人物命中屏蔽名单: ${blockedPerson}` };
      }
    }
  }
  const tags = Array.isArray(meta.tags) ? meta.tags : meta.tag ? [meta.tag] : [];
  for (const tag of tags) {
    const matchedTag = Match_Blocked_Tag(tag, config);
    if (matchedTag) return { blocked: true, reason: `标签命中屏蔽规则: ${matchedTag}` };
  }
  for (const rule of userRules || config?.userBlockRules || []) {
    const pattern = String(rule?.pattern || "").trim();
    if (!pattern) continue;
    const targetField = String(meta[rule.field || "title"] || "");
    if (!targetField) continue;
    if (rule.mode === "exact" && targetField.toLowerCase() === pattern.toLowerCase()) {
      return { blocked: true, reason: `命中自定义精确屏蔽: ${pattern}` };
    }
    if (rule.mode === "regex") {
      try {
        if (new RegExp(pattern, "i").test(targetField)) {
          return { blocked: true, reason: `命中自定义正则屏蔽: ${pattern}` };
        }
      } catch {}
    }
    if ((!rule.mode || rule.mode === "includes") && targetField.toLowerCase().includes(pattern.toLowerCase())) {
      return { blocked: true, reason: `命中自定义关键词屏蔽: ${pattern}` };
    }
  }
  return { blocked: false, reason: "" };
}

function Pick_First_Image_Url(attrs, attrOrder, placeholder) {
  for (const attrName of attrOrder) {
    const candidate = String(attrs[attrName] || "").trim();
    if (!candidate) continue;
    if (placeholder && candidate.includes(placeholder)) return "";
    if (candidate.includes(Aphrodite_Site_Config.loadingFragment)) return "";
    if (candidate.startsWith("data:image/")) return "";
    return candidate;
  }
  return "";
}

export function Parse_Article_Config(html) {
  if (!html) return null;
  for (const scriptBlock of Extract_Tag_Blocks(html, "script")) {
    if (scriptBlock.attrs.id !== "article-page-config") continue;
    try {
      const parsed = JSON.parse(scriptBlock.innerHtml.trim());
      if (parsed && typeof parsed === "object") {
        return {
          pageId: parsed.pageId != null ? String(parsed.pageId) : "",
          baseTitle: parsed.title?.baseTitle ? String(parsed.title.baseTitle) : "",
          totalPages: Number(parsed.pagination?.total_pages) || 0,
          currentPage: Number(parsed.pagination?.current_page) || 0,
          videoEnabled: Boolean(parsed.video?.enabled),
          videoCount: Number(parsed.video?.count) || 0
        };
      }
    } catch {}
  }
  return null;
}

export function Extract_Ouo_Url(html) {
  if (!html) return "";
  for (const anchor of Extract_Tag_Blocks(html, "a")) {
    const href = String(anchor.attrs.href || "").trim();
    const match = Ouo_Link_Reg.exec(href);
    Ouo_Link_Reg.lastIndex = 0;
    if (match) return match[0];
  }
  for (const scriptBlock of Extract_Tag_Blocks(html, "script")) {
    const match = Ouo_Link_Reg.exec(scriptBlock.innerHtml || "");
    Ouo_Link_Reg.lastIndex = 0;
    if (match) return match[0];
  }
  const fallback = Ouo_Link_Reg.exec(String(html));
  Ouo_Link_Reg.lastIndex = 0;
  return fallback ? fallback[0] : "";
}

function Parse_Publish_Time(html, articleHtml, coverUrl) {
  const searchScope = articleHtml || html;
  for (const timeBlock of Extract_Tag_Blocks(searchScope, "time")) {
    const dt = String(timeBlock.attrs.datetime || "").trim();
    if (dt.length >= 10) return dt.slice(0, 10);
    const text = Strip_Tags(timeBlock.innerHtml);
    if (text) return text;
  }
  for (const scriptBlock of Extract_Tag_Blocks(html, "script")) {
    if (String(scriptBlock.attrs.type || "").toLowerCase() !== "application/ld+json") continue;
    try {
      const payload = JSON.parse(scriptBlock.innerHtml.trim());
      const items = Array.isArray(payload) ? payload : Array.isArray(payload?.["@graph"]) ? payload["@graph"] : [payload];
      for (const item of items) {
        if (item?.["@type"] === "VideoObject" && typeof item.uploadDate === "string" && item.uploadDate.length >= 10) {
          return item.uploadDate.slice(0, 10);
        }
      }
    } catch {}
  }
  const coverMatch = Cover_Date_Reg.exec(String(coverUrl || ""));
  if (coverMatch) return `${coverMatch[1]}-${coverMatch[2]}-${coverMatch[3]}`;
  return "";
}

export function Parse_Archive_Info(html, config = Aphrodite_Site_Config) {
  const result = {
    fileCount: "",
    fileSize: "",
    dimensions: "",
    password: "",
    title: "",
    provider: "",
    downloadUrl: "",
    ouoUrl: Extract_Ouo_Url(html),
    isLocked: false,
    isPending: false,
    requiresLogin: false,
    requiresEmail: false,
    pageId: "",
    eligibilityEndpoint: Aphrodite_Site_Config.eligibilityEndpoint,
    nextUrl: "",
    loginUrl: ""
  };
  if (!html) return result;

  const sections = Find_Element_By_Class(html, "download-section", ["div", "section"]);
  if (sections.length > 0) {
    const attrs = sections[0].attrs;
    if (attrs["data-page-id"]) result.pageId = String(attrs["data-page-id"]).trim();
    if (attrs["data-eligibility-url"]) result.eligibilityEndpoint = String(attrs["data-eligibility-url"]).trim();
    if (attrs["data-next-url"]) result.nextUrl = String(attrs["data-next-url"]).trim();
    if (attrs["data-login-url"]) result.loginUrl = String(attrs["data-login-url"]).trim();
  }

  const infoBoxes = Find_Element_By_Class(html, "download-info-box", ["div", "section"]);
  const infoScope = infoBoxes.length > 0 ? infoBoxes[0].innerHtml : html;
  const infoTitles = Find_Element_By_Class(infoScope, "info-title", ["div", "span", "p", "h3", "h4"]);
  if (infoTitles.length > 0) result.title = Strip_Tags(infoTitles[0].innerHtml);

  for (const item of Find_Element_By_Class(infoScope, "info-item", ["div", "li", "p"])) {
    const text = Strip_Tags(item.innerHtml);
    const pwInputs = Find_Element_By_Class(item.innerHtml, "password-input", ["input"]);
    if (pwInputs.length > 0 && pwInputs[0].attrs.value) {
      result.password = String(pwInputs[0].attrs.value).trim();
      continue;
    }
    const labelIdx = text.indexOf(":");
    const zhIdx = text.indexOf("：");
    const splitIdx = labelIdx >= 0 && (zhIdx < 0 || labelIdx < zhIdx) ? labelIdx : zhIdx;
    if (splitIdx < 0) continue;
    const key = text.slice(0, splitIdx).trim();
    const value = text.slice(splitIdx + 1).trim();
    if (!value) continue;
    if (/文件数量|files/i.test(key)) result.fileCount = value;
    else if (/文件大小|size/i.test(key)) result.fileSize = value;
    else if (/图片尺寸|尺寸|dimensions/i.test(key)) result.dimensions = value;
    else if (/密码|password/i.test(key)) result.password = value;
  }

  for (const btn of Find_Element_By_Class(html, "btn-download", ["a", "button", "div"])) {
    if (btn.attrs["data-provider"]) result.provider = String(btn.attrs["data-provider"]).trim();
    if (Has_Class(btn.attrs.class, "is-locked")) result.isLocked = true;
    if (Has_Class(btn.attrs.class, "is-pending")) result.isPending = true;
    const href = String(btn.attrs.href || "").trim();
    if (href && href !== "#" && !href.includes(Aphrodite_Site_Config.loginSegment)) {
      result.downloadUrl = Resolve_Url(href, "", config?.baseUrl);
    }
  }

  for (const notice of Find_Element_By_Class(html, "download-notice-text", ["div", "p", "span"])) {
    const noticeText = Strip_Tags(notice.innerHtml);
    if (/登录|login/i.test(noticeText)) result.requiresLogin = true;
    if (/密码|验证|verify/i.test(noticeText)) result.requiresEmail = true;
  }

  return result;
}

export function Parse_Gallery_Page(html, pageIndex = 1, config = Aphrodite_Site_Config) {
  const placeholder = String(config?.placeholderFragment ?? Aphrodite_Site_Config.placeholderFragment ?? "");
  const maxPages = Number(config?.maxGalleryPages) || Aphrodite_Limits.Max_Gallery_Pages;
  const maxTagLen = Number(config?.Max_Tag_Len) || Aphrodite_Limits.Max_Tag_Len;
  const maxMetaKwLen = Number(config?.Max_Meta_Keyword_Len) || Aphrodite_Limits.Max_Meta_Keyword_Len;

  const h1Title = First_Tag_Text(html, "h1");
  const rawTitle = First_Tag_Text(html, "title");
  const articleConfig = Parse_Article_Config(html);

  let category = "";
  for (const nav of Extract_Tag_Blocks(html, "nav")) {
    const aria = String(nav.attrs["aria-label"] || "").toLowerCase();
    if (aria !== "breadcrumb") continue;
    const anchors = Extract_Tag_Blocks(nav.innerHtml, "a");
    if (anchors.length >= 2) {
      category = Strip_Tags(anchors[anchors.length - 1].innerHtml);
    }
  }

  const tagSeen = new Set();
  const tags = [];
  const pushTag = (rawTag, limitLen) => {
    const cleaned = String(rawTag || "").trim();
    if (!cleaned || cleaned === "标签" || cleaned === "标签库" || cleaned.length >= limitLen) return;
    const key = cleaned.toLowerCase();
    if (tagSeen.has(key)) return;
    tagSeen.add(key);
    tags.push(cleaned);
  };

  const Tag_Href_Reg = new RegExp(Escape_Reg(Aphrodite_Site_Config.tagSegment) + "[^/]+/?$");
  for (const anchor of Extract_Tag_Blocks(html, "a")) {
    if (!Tag_Href_Reg.test(String(anchor.attrs.href || ""))) continue;
    pushTag(Strip_Tags(anchor.innerHtml), maxTagLen);
  }

  if (pageIndex === 1) {
    for (const meta of Find_Tag_Openings(html, "meta")) {
      if (String(meta.attrs.name || "").toLowerCase() !== "keywords") continue;
      for (const kw of String(meta.attrs.content || "").split(",")) {
        pushTag(kw, maxMetaKwLen);
      }
    }
  }

  let currentPage = pageIndex;
  let totalPages = 1;
  for (const nav of Extract_Tag_Blocks(html, "nav")) {
    const navText = Strip_Tags(nav.innerHtml);
    const match = Pagination_Reg.exec(navText);
    if (match) {
      currentPage = Number(match[1]) || pageIndex;
      totalPages = Number(match[2]) || 1;
    }
  }
  if (articleConfig?.totalPages > totalPages) totalPages = articleConfig.totalPages;
  if (articleConfig?.currentPage > 0 && currentPage === pageIndex) currentPage = articleConfig.currentPage;
  totalPages = Math.max(1, Math.min(maxPages, totalPages));

  const articles = Extract_Tag_Blocks(html, "article", { limit: 1 });
  const articleHtml = articles.length > 0 ? articles[0].innerHtml : "";
  const images = [];
  const imageSeen = new Set();
  for (const img of Find_Tag_Openings(articleHtml, "img")) {
    const rawUrl = Pick_First_Image_Url(img.attrs, Gallery_Image_Attrs, placeholder);
    if (!rawUrl || imageSeen.has(rawUrl)) continue;
    imageSeen.add(rawUrl);
    images.push({ url: rawUrl, pageIndex });
  }

  const videos = [];
  const videoSeen = new Set();
  const pushVideo = (rawVideo) => {
    const cleaned = String(rawVideo || "").trim();
    if (!cleaned || videoSeen.has(cleaned)) return;
    videoSeen.add(cleaned);
    videos.push(cleaned);
  };
  for (const video of Extract_Tag_Blocks(html, "video")) {
    for (const source of Find_Tag_Openings(video.innerHtml, "source")) {
      const src = String(source.attrs.src || "").trim();
      if (src.includes(".m3u8") || src.includes(".mp4")) pushVideo(src);
    }
  }
  for (const scriptBlock of Extract_Tag_Blocks(html, "script")) {
    const content = scriptBlock.innerHtml || "";
    let match;
    while ((match = Script_M3u8_Reg.exec(content))) {
      const prevIdx = match.index - 1;
      if (prevIdx >= 0 && content[prevIdx] === "\\") continue;
      if (match[0].includes("\\/")) continue;
      pushVideo(match[0]);
    }
    Script_M3u8_Reg.lastIndex = 0;
  }

  const coverUrl = pageIndex === 1 && images.length > 0 ? images[0].url : "";
  const publishTime = Parse_Publish_Time(html, articleHtml, coverUrl);
  const archive = Parse_Archive_Info(html, config);
  if (!archive.pageId && articleConfig?.pageId) archive.pageId = articleConfig.pageId;

  const preferredTitle = h1Title || articleConfig?.baseTitle || Clean_Title(rawTitle, config);
  const cleanedTitle = Clean_Title(preferredTitle, config);
  const protagonist = Extract_Protagonist(cleanedTitle);
  const description = Extract_Description(cleanedTitle, protagonist);

  return {
    title: cleanedTitle || preferredTitle,
    rawTitle,
    h1Title,
    protagonist,
    description,
    category,
    tags,
    currentPage,
    totalPages,
    images,
    videos,
    coverUrl,
    publishTime,
    archive,
    articleConfig
  };
}

export function Parse_Search_Results(html, domain = "", config = Aphrodite_Site_Config) {
  if (!html) return [];
  const placeholder = String(config?.placeholderFragment ?? Aphrodite_Site_Config.placeholderFragment ?? "");
  const maxResults = Number(config?.Max_Search_Results) || Aphrodite_Limits.Max_Search_Results;
  const results = [];
  const seenRaw = new Set();
  const seenResolved = new Set();

  for (const article of Extract_Tag_Blocks(html, "article")) {
    if (results.length >= maxResults) break;
    const anchors = Extract_Tag_Blocks(article.innerHtml, "a");
    const linkAnchor = anchors.find((item) => String(item.attrs.href || "").includes(Aphrodite_Site_Config.articleSegment));
    if (!linkAnchor) continue;
    const rawHref = String(linkAnchor.attrs.href || "").trim();
    const resolvedUrl = Resolve_Url(rawHref, domain, config?.baseUrl);
    if (!rawHref || seenRaw.has(rawHref) || seenResolved.has(resolvedUrl)) continue;
    seenRaw.add(rawHref);
    seenResolved.add(resolvedUrl);

    let coverRaw = "";
    for (const img of Find_Tag_Openings(article.innerHtml, "img")) {
      coverRaw = Pick_First_Image_Url(img.attrs, Search_Image_Attrs, placeholder);
      if (coverRaw) break;
    }

    const h2Blocks = Extract_Tag_Blocks(article.innerHtml, "h2", { limit: 1 });
    const h2Anchor = h2Blocks.length > 0 ? Extract_Tag_Blocks(h2Blocks[0].innerHtml, "a", { limit: 1 })[0] : null;
    const rawCardTitle = h2Anchor?.attrs?.title || (h2Anchor ? Strip_Tags(h2Anchor.innerHtml) : "") || linkAnchor.attrs.title || Strip_Tags(linkAnchor.innerHtml);
    const cleanedTitle = Clean_Title(rawCardTitle, config);

    const footerBlocks = Extract_Tag_Blocks(article.innerHtml, "footer", { limit: 1 });
    const footerTime = footerBlocks.length > 0 ? First_Tag_Text(footerBlocks[0].innerHtml, "time") : "";

    let category = "";
    for (const anchor of anchors) {
      const href = String(anchor.attrs.href || "");
      if (!href.includes(Aphrodite_Site_Config.categorySegment) && !Has_Class(anchor.attrs.class, "imgbox-a")) continue;
      category = String(anchor.attrs.title || "").trim() || Strip_Tags(anchor.innerHtml);
      if (category) break;
    }

    results.push({
      id: Extract_Article_Id(resolvedUrl),
      title: cleanedTitle || rawCardTitle,
      rawTitle: rawCardTitle,
      url: resolvedUrl,
      coverUrl: coverRaw ? Resolve_Url(coverRaw, domain, config?.baseUrl) : "",
      publishTime: footerTime,
      category
    });
  }
  return results;
}
