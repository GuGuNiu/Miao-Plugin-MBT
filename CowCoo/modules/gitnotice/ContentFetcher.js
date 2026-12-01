import { Parse_Atom_Entries, Strip_Html_Tags, Decode_Xml_Entities, Extract_Image_Urls } from "./AtomParser.js";
import { Hydrate_Release_Images, Hydrate_Avatar_Image } from "./MediaHydrator.js";
import { Fetch_Release_Enrichment, Fetch_Commit_Stats, Fetch_Compare_Bundle, Fetch_Pull_Metadata, Resolve_Host } from "./ForgeAdapter.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Request_With_Mirror } from "./MirrorRouter.js";

const Request_Timeout_Ms = 8000;
const Image_Reg = /(https?:\/\/[^\s)"']+\.(?:png|jpg|jpeg|webp|gif))/gi;
const Commit_Batch_Limit = 250;
const Commit_Title_Limit = 5;

const Feed_Endpoint_Table = {
  github: (host, repoName, branch) => `https://github.com/${repoName}/commits/${branch}.atom`,
  gitlab: (host, repoName, branch) => `https://${host}/${repoName}/-/commits/${branch}?format=atom`,
  gitea: (host, repoName, branch) => `https://${host}/${repoName}/rss/branch/${branch}`
};

async function Request_Raw(targetUrl, options = {}) {
  const { headers = {}, timeoutMs = Request_Timeout_Ms, Hermes = null } = options;
  if (!Hermes?.request) return { ok: false, status: 0, text: "" };
  try {
    const res = await Hermes.request(targetUrl, {
      headers: { Accept: "text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8", ...headers },
      timeout: timeoutMs,
      buffer: false,
      retries: 0
    });
    if (res?.success && res.status >= 200 && res.status < 300) return { ok: true, status: res.status, text: String(res.body ?? "") };
    return { ok: false, status: Number(res?.status) || 0, text: "" };
  } catch {
    return { ok: false, status: 0, text: "" };
  }
}

async function Build_Media(body, options = {}) {
  return Hydrate_Release_Images(String(body || "").match(Image_Reg) ?? [], options);
}

async function Fetch_Mirror_Text(targetUrl, options = {}) {
  const { headers = {}, timeoutMs = Request_Timeout_Ms, Hermes = null, DFC = null, PoseidonSpear = null, Proteus = null, Morpheus = null, Hades = null, wafTargetUrl = "" } = options;
  if (!targetUrl || !Hermes?.request) return { ok: false, status: 0, text: "" };
  const res = await Request_With_Mirror(targetUrl, {
    Hermes,
    DFC,
    PoseidonSpear,
    Proteus,
    Morpheus,
    Hades,
    timeoutMs,
    buffer: false,
    headers: { Accept: "text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8", ...headers },
    stealth: "chrome",
    profile: "browser-modern",
    requireRawCap: true,
    wafTargetUrl
  });
  return {
    ok: Boolean(res?.ok),
    status: Number(res?.status) || 0,
    text: String(res?.body ?? "")
  };
}

function Parse_Github_Release_Html(html = "", tag = "") {
  const source = String(html || "");
  if (!source) return null;
  const headingMatch = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(source);
  const titleAttrMatch = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(source);
  const rawTitle = headingMatch ? Strip_Html_Tags(headingMatch[1]) : titleAttrMatch ? Decode_Xml_Entities(titleAttrMatch[1]) : "";
  const bodyMatch = /<div[^>]*class=["'][^"']*markdown-body[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(source);
  const rawBody = bodyMatch ? bodyMatch[1] : "";
  const authorMatch = /rel=["']author["'][^>]*>([^<]+)<\/a>|href=["']\/([^"'/]+)\?[^"']*["'][^>]*class=["'][^"']*author/i.exec(source);
  const author = authorMatch ? Strip_Html_Tags(authorMatch[1] || authorMatch[2] || "") : "";
  const assetMatches = [...source.matchAll(/href=["'][^"']*\/releases\/download\/[^"']*\/([^/"'?#]+)["']/gi)];
  const assetNames = Array.from(new Set(assetMatches.map((item) => Decode_Xml_Entities(item[1])).filter(Boolean)))
    .filter((name) => !/^source\b/i.test(name))
    .slice(0, 8)
    .map((name) => ({ name, size: 0, downloadCount: 0 }));
  const images = Extract_Image_Urls(rawBody);
  const body = Strip_Html_Tags(rawBody);
  if (!rawTitle && !body) return null;
  return {
    tag,
    title: rawTitle || `版本发布 ${tag}`,
    body,
    author: author || "maintainer",
    images,
    assets: assetNames
  };
}

function Parse_Github_Commit_Html(html = "", sha = "") {
  const source = String(html || "");
  if (!source) return null;
  const titleMatch = /<div[^>]*class=["'][^"']*commit-title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(source) || /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(source);
  const title = titleMatch ? Strip_Html_Tags(Decode_Xml_Entities(titleMatch[1])).split("·")[0].trim() : "";
  if (!title) return null;
  const authorMatch = /class=["'][^"']*commit-author[^"']*["'][^>]*>([^<]+)<\/a>/i.exec(source);
  const author = authorMatch ? Strip_Html_Tags(authorMatch[1]) : "";
  return { sha, title, author };
}

function Parse_Pull_Html(html = "", prId = "") {
  const source = String(html || "");
  if (!source) return null;
  const titleMatch = /<bdi[^>]*class=["'][^"']*js-issue-title[^"']*["'][^>]*>([\s\S]*?)<\/bdi>/i.exec(source) || /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(source);
  const title = titleMatch ? Strip_Html_Tags(Decode_Xml_Entities(titleMatch[1])).replace(new RegExp(`#${prId}\\s*$`), "").trim() : "";
  if (!title) return null;
  const lower = source.toLowerCase();
  const isMerged = /State--merged|badge-merged|已合并/i.test(lower);
  const isClosed = !isMerged && /State--closed|badge-closed|已关闭/i.test(lower);
  return {
    title,
    merged: isMerged,
    state: isMerged ? "merged" : isClosed ? "closed" : "open"
  };
}

function Release_Candidate(tag, sha) {
  return {
    tag,
    title: `新版本发布 ${tag}`,
    body: `已发布版本 (SHA: ${sha ? sha.slice(0, 8) : "LATEST"})`,
    author: "maintainer",
    avatarImage: null,
    heroImage: null,
    gallery: [],
    overflowCount: 0,
    assets: [],
    publishedAt: 0
  };
}

function Commit_Candidate(branch, newSha, oldSha) {
  return {
    branch,
    sha: newSha ? newSha.slice(0, 8) : "HEAD",
    fullSha: newSha,
    author: "developer",
    title: "代码更新提交",
    content: `变更区间: ${oldSha ? oldSha.slice(0, 7) : "init"} ➔ ${newSha ? newSha.slice(0, 7) : "HEAD"}`,
    avatarImage: null,
    additions: 0,
    deletions: 0,
    changedFiles: 0,
    committedAt: 0
  };
}

export function Match_Atom_Entry(entries = [], targetSha = "") {
  const shortSha = String(targetSha || "").slice(0, 7);
  if (shortSha.length === 7) {
    const matched = entries.find((entry) => String(entry.sha || entry.fullSha || "").startsWith(shortSha));
    if (matched) return { entry: matched, located: true };
  }
  return { entry: entries[0], located: false };
}

export async function Build_Commit_Range(candidate, bundle, newSha, oldSha, options = {}) {
  const { Hermes = null, Hades: HadesInjected = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const commitList = Array.isArray(bundle.commits) ? bundle.commits : [];
  const totalCommits = Number(bundle.totalCommits) || commitList.length;
  const shortRange = `${oldSha ? oldSha.slice(0, 7) : "init"} ➔ ${newSha ? newSha.slice(0, 7) : "HEAD"}`;
  const changedFiles = Number(bundle.changedFiles) || 0;
  const additions = Number(bundle.additions) || 0;
  const deletions = Number(bundle.deletions) || 0;
  const summaryLine = `区间 ${shortRange} · 共 ${totalCommits} 个提交 · 变更 ${changedFiles} 个文件 · +${additions} / -${deletions}`;

  if (totalCommits > Commit_Batch_Limit) {
    return {
      ...candidate,
      title: `本次共 ${totalCommits} 个提交`,
      content: summaryLine,
      additions,
      deletions,
      changedFiles
    };
  }

  const latest = commitList[commitList.length - 1] || null;
  const titleList = commitList
    .slice(-Commit_Title_Limit)
    .map((item) => String(item.title || "").trim())
    .filter(Boolean);

  return {
    ...candidate,
    sha: latest?.sha ? latest.sha.slice(0, 8) : candidate.sha,
    fullSha: latest?.sha || candidate.fullSha,
    author: latest?.author || candidate.author,
    title: latest?.title || candidate.title,
    content: totalCommits > 1 && titleList.length > 0 ? `${summaryLine}\n${titleList.join("\n")}` : summaryLine,
    avatarImage: latest?.avatarUrl ? await Hydrate_Avatar_Image(latest.avatarUrl, { Hermes, Hades }) : candidate.avatarImage,
    additions,
    deletions,
    changedFiles,
    committedAt: latest?.committedAt || candidate.committedAt
  };
}

export async function Fetch_Release_Detail(options = {}) {
  const {
    provider = "github",
    repoName = "owner/repo",
    url = "",
    tag = "vLatest",
    sha = "",
    Hermes = null,
    DFC = null,
    PoseidonSpear = null,
    Proteus = null,
    Morpheus = null,
    Hades: HadesInjected = null
  } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const host = Resolve_Host(url);
  const candidate = Release_Candidate(tag, sha);
  const mediaOpts = { Hermes, DFC, PoseidonSpear, Proteus, Morpheus, Hades };
  const wafTargetUrl = url ? url.replace(/\.git$/i, "") : "";

  const enrichment = await Fetch_Release_Enrichment({ provider, repoName, url, tag, Hades, Hermes, Morpheus });
  if (enrichment.resolved) {
    const media = await Build_Media(enrichment.body, mediaOpts);
    const avatarImage = await Hydrate_Avatar_Image(enrichment.avatarUrl, mediaOpts);
    return {
      tag: enrichment.tag || tag,
      title: enrichment.title || `版本发布 ${tag}`,
      body: Strip_Html_Tags(enrichment.body) || candidate.body,
      author: enrichment.author || "maintainer",
      avatarImage,
      heroImage: media.heroImage,
      gallery: media.gallery,
      overflowCount: media.overflowCount,
      assets: enrichment.assets,
      publishedAt: enrichment.publishedAt
    };
  }

  const atomUrl = provider === "github" ? `https://github.com/${repoName}/releases.atom` : provider === "gitlab" ? `https://${host}/${repoName}/-/tags?format=atom` : "";
  if (atomUrl) {
    const res = await Fetch_Mirror_Text(atomUrl, { ...mediaOpts, wafTargetUrl });
    if (res.ok && res.text) {
      const entries = Parse_Atom_Entries(res.text);
      if (entries.length > 0) {
        const matched = entries.find((entry) => entry.title.includes(tag) || entry.id.includes(tag)) || entries[0];
        const media = await Hydrate_Release_Images(matched.images, mediaOpts);
        const avatarImage = await Hydrate_Avatar_Image(matched.avatarUrl, mediaOpts);
        return {
          tag,
          title: matched.title || `版本发布 ${tag}`,
          body: matched.content || candidate.body,
          author: matched.author || "maintainer",
          avatarImage,
          heroImage: media.heroImage,
          gallery: media.gallery,
          overflowCount: media.overflowCount,
          assets: [],
          publishedAt: matched.updatedAt || 0
        };
      }
    }
  }

  if (provider === "github" && repoName && tag) {
    const webUrl = `https://github.com/${repoName}/releases/tag/${encodeURIComponent(tag)}`;
    const webRes = await Fetch_Mirror_Text(webUrl, { ...mediaOpts, wafTargetUrl });
    const parsed = webRes.ok ? Parse_Github_Release_Html(webRes.text, tag) : null;
    if (parsed) {
      const media = await Hydrate_Release_Images(parsed.images, mediaOpts);
      return {
        tag,
        title: parsed.title,
        body: parsed.body || candidate.body,
        author: parsed.author,
        avatarImage: null,
        heroImage: media.heroImage,
        gallery: media.gallery,
        overflowCount: media.overflowCount,
        assets: parsed.assets,
        publishedAt: 0
      };
    }
  }

  return candidate;
}

export async function Fetch_Commit_Detail(options = {}) {
  const {
    provider = "github",
    repoName = "owner/repo",
    url = "",
    branch = "master",
    newSha = "",
    oldSha = "",
    Hermes = null,
    DFC = null,
    PoseidonSpear = null,
    Proteus = null,
    Morpheus = null,
    Hades: HadesInjected = null
  } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const host = Resolve_Host(url);
  const candidate = Commit_Candidate(branch, newSha, oldSha);
  const mediaOpts = { Hermes, DFC, PoseidonSpear, Proteus, Morpheus, Hades };
  const wafTargetUrl = url ? url.replace(/\.git$/i, "") : "";

  const bundle = await Fetch_Compare_Bundle({ provider, repoName, url, oldSha, newSha, Hades, Hermes, Morpheus });
  if (bundle) {
    return await Build_Commit_Range(candidate, bundle, newSha, oldSha, mediaOpts);
  }

  const feedBuilder = Feed_Endpoint_Table[provider];
  if (feedBuilder) {
    const res = await Fetch_Mirror_Text(feedBuilder(host, repoName, branch), { ...mediaOpts, wafTargetUrl });
    if (res.ok && res.text) {
      const entries = Parse_Atom_Entries(res.text);
      if (entries.length > 0) {
        const { entry: matched, located } = Match_Atom_Entry(entries, newSha);
        const avatarImage = await Hydrate_Avatar_Image(matched.avatarUrl, mediaOpts);
        candidate.sha = matched.sha || candidate.sha;
        candidate.fullSha = matched.fullSha || newSha;
        candidate.author = matched.author || candidate.author;
        candidate.title = matched.title || candidate.title;
        candidate.content = located ? matched.content || candidate.content : `没能找到这条提交的标题\n${candidate.content}`;
        candidate.avatarImage = avatarImage;
        candidate.committedAt = matched.updatedAt || 0;
      }
    }
  }

  const stats = await Fetch_Commit_Stats({ provider, repoName, url, sha: newSha || candidate.fullSha, Hades, Hermes, Morpheus });
  if (stats) {
    candidate.sha = stats.sha ? stats.sha.slice(0, 8) : candidate.sha;
    candidate.fullSha = stats.sha || candidate.fullSha;
    candidate.author = stats.author || candidate.author;
    candidate.title = stats.title || candidate.title;
    candidate.content = stats.body || candidate.content;
    candidate.additions = stats.additions;
    candidate.deletions = stats.deletions;
    candidate.changedFiles = stats.changedFiles;
    candidate.committedAt = stats.committedAt || candidate.committedAt;
    if (!candidate.avatarImage) {
      candidate.avatarImage = await Hydrate_Avatar_Image(stats.avatarUrl, mediaOpts);
    }
  } else if (provider === "github" && candidate.title === "代码更新提交" && repoName && newSha) {
    const commitWebUrl = `https://github.com/${repoName}/commit/${encodeURIComponent(newSha)}`;
    const webRes = await Fetch_Mirror_Text(commitWebUrl, { ...mediaOpts, wafTargetUrl });
    const parsed = webRes.ok ? Parse_Github_Commit_Html(webRes.text, newSha) : null;
    if (parsed) {
      candidate.title = parsed.title;
      if (parsed.author) candidate.author = parsed.author;
    }
  }

  return candidate;
}

function Resolve_Pull_Url(provider, host, repoName, prId) {
  if (provider === "github") return `https://github.com/${repoName}/pull/${prId}`;
  if (provider === "gitlab") return `https://${host}/${repoName}/-/merge_requests/${prId}`;
  if (provider === "gitee") return `https://gitee.com/${repoName}/pulls/${prId}`;
  if (provider === "gitea") return `https://${host}/${repoName}/pulls/${prId}`;
  if (provider === "gitcode") return `https://gitcode.com/${repoName}/merge_requests/${prId}`;
  return "";
}

export async function Fetch_Pull_Request_Detail(options = {}) {
  const {
    provider = "github",
    repoName = "owner/repo",
    url = "",
    prId = "1",
    action = "opened",
    headSha = "",
    Hermes = null,
    DFC = null,
    PoseidonSpear = null,
    Proteus = null,
    Morpheus = null,
    Hades: HadesInjected = null
  } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const host = Resolve_Host(url);
  const prUrl = Resolve_Pull_Url(provider, host, repoName, prId);
  const mediaOpts = { Hermes, DFC, PoseidonSpear, Proteus, Morpheus, Hades };
  const wafTargetUrl = url ? url.replace(/\.git$/i, "") : "";

  let metadata = await Fetch_Pull_Metadata({ provider, repoName, url, prId, Hades, Hermes, Morpheus });
  if (!metadata && prUrl) {
    const webRes = await Fetch_Mirror_Text(prUrl, { ...mediaOpts, wafTargetUrl });
    const parsed = webRes.ok ? Parse_Pull_Html(webRes.text, prId) : null;
    if (parsed) metadata = parsed;
  }
  const avatarImage = metadata?.avatarUrl ? await Hydrate_Avatar_Image(metadata.avatarUrl, mediaOpts) : null;
  const mergerAvatarImage = metadata?.mergerAvatarUrl ? await Hydrate_Avatar_Image(metadata.mergerAvatarUrl, mediaOpts) : null;

  const actionText = metadata?.merged ? "已合并" : action === "synchronize" ? "已更新提交" : "待评审";
  const summary = metadata
    ? metadata.changedFiles > 0
      ? `变更 ${metadata.changedFiles} 个文件 · +${metadata.additions} / -${metadata.deletions}`
      : `状态：${metadata.state || action}`
    : `目标分支有变动 (${action}) · HEAD SHA: ${headSha ? headSha.slice(0, 8) : "HEAD"}`;

  return {
    prId,
    action,
    sha: headSha ? headSha.slice(0, 8) : "HEAD",
    title: metadata?.title || `合并请求 #${prId} · ${actionText}`,
    author: metadata?.author || "contributor",
    avatarImage,
    merger: metadata?.merger || "",
    mergerAvatarImage,
    mergedAt: metadata?.mergedAt ?? 0,
    labels: metadata?.labels ?? [],
    merged: metadata?.merged ?? false,
    additions: metadata?.additions ?? 0,
    deletions: metadata?.deletions ?? 0,
    changedFiles: metadata?.changedFiles ?? 0,
    sourceBranch: metadata?.sourceBranch ?? "",
    targetBranch: metadata?.targetBranch ?? "",
    updatedAt: metadata?.updatedAt ?? 0,
    url: prUrl,
    summary
  };
}

export default {
  Fetch_Release_Detail,
  Fetch_Commit_Detail,
  Fetch_Pull_Request_Detail
};
