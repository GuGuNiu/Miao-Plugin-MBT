import { Parse_Atom_Entries, Strip_Html_Tags, Decode_Xml_Entities, Extract_Image_Urls } from "./AtomParser.js";
import { Hydrate_Release_Images, Hydrate_Avatar_Image } from "./MediaHydrator.js";
import { Fetch_Release_Enrichment, Fetch_Commit_Stats, Fetch_Compare_Bundle, Fetch_Pull_Metadata, Fetch_Pull_Files, Resolve_Host } from "./ForgeAdapter.js";
import { Fetch_Commit_Objects } from "./GitSentinel.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Request_With_Mirror } from "./MirrorRouter.js";
import { Parse_Unified_Diff_Summary } from "./DiffPreview.js";

const Request_Timeout_Ms = 8000;
const Html_Timeout_Ms = 15000;
const Image_Reg = /(https?:\/\/[^\s)"']+\.(?:png|jpg|jpeg|webp|gif))/gi;
const Commit_Batch_Limit = 250;
const Commit_Title_Limit = 15;
const Commit_Description_Limit = 3;
const Commit_File_Limit = 30;
const Fallback_Stats = { timeout: 0, rate_limit: 0, mirror_404: 0, parse_fail: 0, ok: 0 };
const Gh_Origin_Prefix = Unseal_Text(["RuE7wWiNQL", "66snvAIsbc", "z9XS_jtq"]);
const Gt_Origin_Prefix = Unseal_Text(["fNuzK8HRF", "3XqO7foWd", "0bra2R390"]);
const Gc_Origin_Prefix = Unseal_Text(["lzAbfkoZTH", "fGMYCVuV7O", "i2jEz5k07g"]);
const Patch_Diff_Prefix = Unseal_Text(["YcYI09z6jVmIzdYwDqXVT", "ZM5-mM6UgyCN_iWqdHdLN", "tUdp7VyHDAZDHZJkEOW4E"]);

const Feed_Endpoint_Table = {
  github: (host, repoName, branch) => `${Gh_Origin_Prefix}${repoName}/commits/${branch}.atom`,
  gitlab: (host, repoName, branch) => `https://${host}/${repoName}/-/commits/${branch}?format=atom`,
  gitea: (host, repoName, branch) => `https://${host}/${repoName}/rss/branch/${branch}`
};

async function Request_Raw(targetUrl, options = {}) {
  const { headers = {}, timeoutMs = Request_Timeout_Ms, Hermes = null, signal = null } = options;
  if (!Hermes?.request || signal?.aborted) return { ok: false, status: 0, text: "" };
  try {
    const reqOpts = {
      headers: { Accept: "text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8", ...headers },
      timeout: timeoutMs,
      buffer: false,
      retries: 0
    };
    if (signal) reqOpts.signal = signal;
    const res = await Hermes.request(targetUrl, reqOpts);
    if (res?.success && res.status >= 200 && res.status < 300) return { ok: true, status: res.status, text: String(res.body ?? "") };
    return { ok: false, status: Number(res?.status) || 0, text: "" };
  } catch {
    return { ok: false, status: 0, text: "" };
  }
}

async function Build_Media(body, options = {}) {
  return Hydrate_Release_Images(String(body || "").match(Image_Reg) ?? [], options);
}

function Is_Usable_Mirror_Text(text = "") {
  const trimmed = String(text ?? "").trim();
  if (trimmed.length < 32) return false;
  return trimmed.includes("<") || trimmed.includes("{") || trimmed.includes("[");
}

async function Fetch_Mirror_Text(targetUrl, options = {}) {
  const { headers = {}, timeoutMs = Html_Timeout_Ms, Hermes = null, DFC = null, PoseidonSpear = null, Proteus = null, Morpheus = null, Hades = null, wafTargetUrl = "", allowMirror = true, signal = null } = options;
  if (!targetUrl || !Hermes?.request || signal?.aborted) return { ok: false, status: 0, text: "" };
  const requestOnce = (mirrorAllowed) =>
    Request_With_Mirror(targetUrl, {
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
      wafTargetUrl,
      allowMirror: mirrorAllowed,
      signal
    });
  let res = await requestOnce(allowMirror);
  let text = String(res?.body ?? "");
  if (res?.ok && res?.mirror && !Is_Usable_Mirror_Text(text)) {
    Fallback_Stats.parse_fail += 1;
    res = await requestOnce(false);
    text = String(res?.body ?? "");
  }
  if (!res?.ok) {
    if (res?.status === 404) Fallback_Stats.mirror_404 += 1;
    else if (res?.status === 403 || res?.status === 429) Fallback_Stats.rate_limit += 1;
    else if (res?.status === 0) Fallback_Stats.timeout += 1;
  } else if (Is_Usable_Mirror_Text(text)) {
    Fallback_Stats.ok += 1;
  } else {
    Fallback_Stats.parse_fail += 1;
    return { ok: false, status: 0, text: "" };
  }
  return {
    ok: Boolean(res?.ok),
    status: Number(res?.status) || 0,
    text
  };
}

export function Read_Fallback_Stats() {
  return { ...Fallback_Stats };
}

export function Reset_Fallback_Stats() {
  for (const key of Object.keys(Fallback_Stats)) Fallback_Stats[key] = 0;
}

async function Fetch_Diff_Summary_Fallback(targetUrl, options = {}) {
  const { mediaOpts = {}, wafTargetUrl = "" } = options;
  if (!targetUrl) return null;
  const res = await Fetch_Mirror_Text(targetUrl, { ...mediaOpts, wafTargetUrl, allowMirror: false });
  if (!res.ok || !res.text) return null;
  const summary = Parse_Unified_Diff_Summary(res.text);
  if (!summary || summary.files.length === 0) return null;
  return summary;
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

function Parse_Embedded_Authors(source = "") {
  const markerIndex = source.indexOf('"authors":');
  if (markerIndex < 0) return "";
  const start = source.indexOf("[", markerIndex);
  if (start < 0) return "";
  let depth = 0;
  let end = -1;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (char === "[") depth += 1;
    else if (char === "]") {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  if (end < 0) return "";
  try {
    const list = JSON.parse(source.slice(start, end + 1));
    const first = Array.isArray(list) ? list[0] : null;
    return String(first?.login || first?.displayName || "").trim();
  } catch {
    return "";
  }
}

function Strip_Og_Title_Suffix(rawTitle = "", prId = "") {
  const prPattern = prId ? `#${prId}` : "#\\d+";
  return rawTitle.replace(new RegExp(`\\s+by\\s+.+?\\s+·\\s+Pull Request\\s+${prPattern}\\s+·\\s+.+$`), "").trim();
}

function Parse_Github_Commit_Html(html = "", sha = "") {
  const source = String(html || "");
  if (!source) return null;
  const containerMatch = /class=["'][^"']*commitMessageContainer[^"']*["'][^>]*>[\s\S]{0,200}?<div>([\s\S]*?)<\/div>/i.exec(source);
  const ogMatch = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(source);
  const legacyMatch = /<div[^>]*class=["'][^"']*commit-title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(source);
  let title = containerMatch ? Strip_Html_Tags(Decode_Xml_Entities(containerMatch[1])).trim() : "";
  if (!title && ogMatch) title = Decode_Xml_Entities(ogMatch[1]).split("·")[0].trim();
  if (!title && legacyMatch) title = Strip_Html_Tags(Decode_Xml_Entities(legacyMatch[1])).split("·")[0].trim();
  if (!title) return null;
  const authorMatch = /class=["'][^"']*commit-author[^"']*["'][^>]*>([^<]+)<\/a>/i.exec(source);
  const authorLinkMatch = /href=["']\/[^"']*[?&]author=([^"'&]+)/i.exec(source);
  const author =
    Parse_Embedded_Authors(source) ||
    (authorLinkMatch ? decodeURIComponent(authorLinkMatch[1]) : "") ||
    (authorMatch ? Strip_Html_Tags(authorMatch[1]) : "");
  return { sha, title, author };
}

function Parse_Pull_Html(html = "", prId = "") {
  const source = String(html || "");
  if (!source) return null;
  const bdiMatch = /<bdi[^>]*class=["'][^"']*js-issue-title[^"']*["'][^>]*>([\s\S]*?)<\/bdi>/i.exec(source);
  const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(source);
  const ogMatch = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(source);
  let title = "";
  if (bdiMatch) title = Strip_Html_Tags(Decode_Xml_Entities(bdiMatch[1])).trim();
  if (!title && h1Match) title = Strip_Html_Tags(Decode_Xml_Entities(h1Match[1])).trim();
  if (!title && ogMatch) title = Strip_Og_Title_Suffix(Decode_Xml_Entities(ogMatch[1]), prId);
  if (title) {
    title = title
      .replace(new RegExp(`\\s*-\\s*#\\s*${prId}\\s*$`), "")
      .replace(new RegExp(`#${prId}\\s*$`), "")
      .trim();
  }
  if (!title) return null;
  const stateLabelMatch = /data-component=["']StateLabel["'][^>]*data-status=["']([^"']+)["']/i.exec(source);
  let isMerged = false;
  let isClosed = false;
  if (stateLabelMatch) {
    const status = stateLabelMatch[1].toLowerCase();
    isMerged = status.includes("merged");
    isClosed = !isMerged && status.includes("closed");
  } else {
    const lower = source.toLowerCase();
    isMerged = /State--merged|badge-merged|已合并/i.test(lower);
    isClosed = !isMerged && /State--closed|badge-closed|已关闭/i.test(lower);
  }
  const authorMatch = /class=["'][^"']*author[^"']*["'][^>]*>([^<]+)<\/a>/i.exec(source);
  const ogAuthorMatch = ogMatch ? /\sby\s+(.+?)\s+·\s+Pull Request/i.exec(Decode_Xml_Entities(ogMatch[1])) : null;
  const author = authorMatch ? Strip_Html_Tags(Decode_Xml_Entities(authorMatch[1])) : ogAuthorMatch ? ogAuthorMatch[1].trim() : "";
  return {
    title,
    author,
    merged: isMerged,
    state: isMerged ? "merged" : isClosed ? "closed" : "open"
  };
}

function Release_Candidate(tag, sha) {
  return {
    tag,
    title: `新版本发布 ${tag}`,
    body: "",
    author: "maintainer",
    avatarImage: null,
    heroImage: null,
    gallery: [],
    overflowCount: 0,
    assets: [],
    publishedAt: 0
  };
}

function Extract_Commit_Body(message = "", title = "") {
  const lines = String(message ?? "").replace(/\r\n/g, "\n").split("\n");
  if (lines.length > 0 && (!title || lines[0].trim() === String(title).trim())) lines.shift();
  return lines.join("\n").trim();
}

function Extract_Atom_Body(content = "", title = "") {
  const trimmedBody = String(content ?? "").trim();
  const trimmedTitle = String(title ?? "").trim();
  if (!trimmedBody) return "";
  if (trimmedTitle && trimmedBody === trimmedTitle) return "";
  const lineBody = Extract_Commit_Body(trimmedBody, trimmedTitle);
  if (lineBody !== trimmedBody) return lineBody;
  if (trimmedTitle && trimmedBody.startsWith(trimmedTitle)) {
    const rest = trimmedBody.slice(trimmedTitle.length).trim();
    if (!rest || /^[\s·\-—:：]/.test(trimmedBody.slice(trimmedTitle.length))) {
      return rest.replace(/^[\s·\-—:：]+/, "").trim();
    }
  }
  return trimmedBody;
}

function Normalize_Commit_Record(item = {}) {
  const title = String(item.title || "").trim();
  const parents = Array.isArray(item.parents)
    ? item.parents.map((value) => String(value || "").trim()).filter(Boolean)
    : [];
  return {
    sha: String(item.sha || ""),
    parents,
    title,
    content: Extract_Commit_Body(item.body, title),
    author: String(item.author || ""),
    avatarUrl: String(item.avatarUrl || ""),
    avatarImage: item.avatarImage ?? null,
    committedAt: Number(item.committedAt) || 0
  };
}

async function Hydrate_Commit_Avatars(commits = [], options = {}) {
  const { Hermes = null, Hades = null } = options;
  const list = Array.isArray(commits) ? commits : [];
  if (!Hermes?.request || list.length === 0) return list;
  const uniqueUrls = [...new Set(list.map((commit) => String(commit?.avatarUrl || "").trim()).filter(Boolean))];
  if (uniqueUrls.length === 0) return list;
  const avatarMap = new Map();
  await Promise.all(
    uniqueUrls.map(async (avatarUrl) => {
      const image = await Hydrate_Avatar_Image(avatarUrl, { Hermes, Hades }).catch(() => null);
      if (image) avatarMap.set(avatarUrl, image);
    })
  );
  if (avatarMap.size === 0) return list;
  return list.map((commit) => {
    const urlKey = String(commit?.avatarUrl || "").trim();
    return urlKey && avatarMap.has(urlKey) ? { ...commit, avatarImage: avatarMap.get(urlKey) } : commit;
  });
}

export function Build_Commit_Digest_Data(details = []) {
  const seenCommits = new Set();
  const orderedGroups = (Array.isArray(details) ? details : [])
    .filter((detail) => detail && typeof detail === "object")
    .map((detail, index) => ({ ...detail, sequence: index }))
    .sort((a, b) => (Number(a.committedAt) || 0) - (Number(b.committedAt) || 0) || a.sequence - b.sequence);
  const countApproximate = orderedGroups.length > 1 && orderedGroups.some((detail) => {
    const commits = Array.isArray(detail.commits) ? detail.commits : [];
    const availableCount = Array.isArray(detail.commitShas) && detail.commitShas.length > 0 ? detail.commitShas.length : commits.length;
    return (Number(detail.commitCount) || commits.length) > availableCount;
  });
  let hasOverlappingCommits = false;
  const groups = orderedGroups
    .map(({ sequence, ...detail }) => {
      const commits = Array.isArray(detail.commits) ? detail.commits : [];
      const commitShas = Array.isArray(detail.commitShas) && detail.commitShas.length > 0 ? detail.commitShas : commits.map((commit) => commit?.sha || "");
      if (commitShas.length === 0) return detail;
      const acceptedShas = new Set();
      for (const value of commitShas) {
        const sha = String(value || "").trim().toLowerCase();
        if (!sha || seenCommits.has(sha)) continue;
        seenCommits.add(sha);
        acceptedShas.add(sha);
      }
      const uniqueCommits = commits.filter((commit) => {
        const sha = String(commit?.sha || "").trim().toLowerCase();
        return !sha || acceptedShas.has(sha);
      });
      const originalCount = Number(detail.commitCount) || commitShas.length;
      const duplicateCount = commitShas.map((sha) => String(sha || "").trim().toLowerCase()).filter(Boolean).filter((sha) => !acceptedShas.has(sha)).length;
      const commitCount = Math.max(0, originalCount - duplicateCount);
      if (duplicateCount > 0 && commitCount > 0) hasOverlappingCommits = true;
      const overlapRatio = duplicateCount > 0 && originalCount > 0 ? commitCount / originalCount : 1;
      return commitCount > 0 ? { ...detail, commitShas: [...acceptedShas], commits: uniqueCommits, commitCount, _overlapRatio: overlapRatio } : null;
    })
    .filter(Boolean);
  if (groups.length === 0) return null;
  const commitCount = groups.reduce((total, detail) => total + (Number(detail.commitCount) || 1), 0);
  const showDescriptions = commitCount <= Commit_Description_Limit;
  const authors = [...new Set(groups.map((detail) => String(detail.author || "").trim()).filter(Boolean))];
  const latest = groups[groups.length - 1];
  const fileRows = [];
  const fileIndex = new Map();
  for (const detail of groups) {
    for (const file of Array.isArray(detail.files) ? detail.files : []) {
      const key = [file.path || file.filename || "", file.status || "", Number(file.additions) || 0, Number(file.deletions) || 0].join("\n");
      const existingIndex = fileIndex.get(key);
      if (existingIndex !== undefined) {
        const existing = fileRows[existingIndex];
        const branches = String(existing.branch || "").split(" / ").filter(Boolean);
        if (detail.branch && !branches.includes(detail.branch)) existing.branch = [...branches, detail.branch].join(" / ");
        continue;
      }
      fileIndex.set(key, fileRows.length);
      fileRows.push({ ...file, branch: detail.branch || "" });
    }
  }
  const filesTruncated = groups.some((detail) => Boolean(detail.filesTruncated) || (Number(detail.changedFiles) || 0) > (Array.isArray(detail.files) ? detail.files.length : 0));
  const changedFiles = groups.reduce((total, detail) => {
    const rawCount = Number(detail.changedFiles) || 0;
    const ratio = hasOverlappingCommits && filesTruncated ? detail._overlapRatio ?? 1 : 1;
    return total + Math.round(rawCount * ratio);
  }, 0);
  const fileTotal = filesTruncated ? Math.max(fileRows.length, changedFiles) : fileRows.length;
  const files = fileRows.slice(0, Commit_File_Limit);
  let additions = 0;
  let deletions = 0;
  if (hasOverlappingCommits && !filesTruncated && fileRows.length > 0) {
    const perPathStats = new Map();
    for (const file of fileRows) {
      const pathKey = String(file.path || file.filename || "");
      const prev = perPathStats.get(pathKey) || { additions: 0, deletions: 0 };
      perPathStats.set(pathKey, {
        additions: Math.max(prev.additions, Number(file.additions) || 0),
        deletions: Math.max(prev.deletions, Number(file.deletions) || 0)
      });
    }
    for (const stat of perPathStats.values()) {
      additions += stat.additions;
      deletions += stat.deletions;
    }
  } else {
    additions = groups.reduce((total, detail) => total + Math.round((Number(detail.additions) || 0) * (hasOverlappingCommits ? detail._overlapRatio ?? 1 : 1)), 0);
    deletions = groups.reduce((total, detail) => total + Math.round((Number(detail.deletions) || 0) * (hasOverlappingCommits ? detail._overlapRatio ?? 1 : 1)), 0);
  }
  const cleanedGroups = groups.map(({ _overlapRatio, ...detail }) => detail);
  const fallbackRecords = cleanedGroups.flatMap((group) => {
    const commits = Array.isArray(group.commits) && group.commits.length > 0 ? group.commits : [group];
    return commits.map((commit) => ({ branch: group.branch || "", title: commit.title || group.title || "代码更新提交", content: commit.content || "" }));
  });
  const visibleFallback = fallbackRecords.slice(-Commit_Title_Limit);
  const hiddenFallback = Math.max(0, commitCount - visibleFallback.length);
  const fallbackLines = visibleFallback.map((commit) => {
    const heading = `${commit.branch ? `[${commit.branch}] ` : ""}${commit.title}`;
    const body = showDescriptions ? String(commit.content || "").trim() : "";
    return body ? `${heading}\n${body}` : heading;
  });
  if (hiddenFallback > 0) fallbackLines.unshift(countApproximate ? "更多提交未展开" : `另有 ${hiddenFallback} 条提交未展开`);
  return {
    branch: "",
    sha: latest.sha || "HEAD",
    fullSha: latest.fullSha || "",
    oldSha: cleanedGroups.length === 1 ? latest.oldSha || "" : "",
    author: authors.length > 3 ? `${authors.slice(0, 3).join("、")} 等 ${authors.length} 人` : authors.join("、") || "committer",
    title: countApproximate ? `本次约 ${commitCount} 个提交` : `本次共 ${commitCount} 个提交`,
    content: fallbackLines.join("\n\n"),
    avatarImage: authors.length <= 1 ? latest.avatarImage ?? null : null,
    additions,
    deletions,
    changedFiles,
    fileTotal,
    filesTruncated,
    apiFilesCapped: cleanedGroups.some((detail) => Boolean(detail.apiFilesCapped)),
    commitsTruncated: cleanedGroups.some((detail) => Boolean(detail.commitsTruncated)),
    files,
    groups: cleanedGroups,
    commitCount,
    commitCountApproximate: countApproximate,
    showDescriptions,
    committedAt: Number(latest.committedAt) || 0
  };
}

function Commit_Candidate(branch, newSha, oldSha) {
  return {
    branch,
    sha: newSha ? newSha.slice(0, 8) : "HEAD",
    fullSha: newSha,
    oldSha,
    author: "developer",
    title: "代码更新提交",
    content: "",
    avatarImage: null,
    additions: 0,
    deletions: 0,
    changedFiles: 0,
    apiFilesCapped: false,
    commitsTruncated: false,
    compareStatus: "",
    files: [],
    commits: [],
    commitShas: [],
    committedAt: 0
  };
}

function Normalize_Git_Commit_Object(item = {}) {
  const sha = String(item?.sha || "").trim();
  const message = String(item?.body ?? "");
  return {
    sha,
    parents: Array.isArray(item?.parents) ? item.parents.map((parent) => String(parent || "").trim()).filter(Boolean) : [],
    title: String(item?.title || message).split("\n")[0].trim(),
    body: message,
    author: String(item?.author || ""),
    avatarUrl: "",
    committedAt: Number(item?.committedAt) || 0
  };
}

function Build_Git_Commit_Bundle(objects = [], options = {}) {
  const { truncated = false } = options;
  const commits = (Array.isArray(objects) ? objects : []).map(Normalize_Git_Commit_Object).filter((commit) => commit.sha || commit.title);
  return {
    compareStatus: "",
    totalCommits: commits.length,
    commitsTruncated: Boolean(truncated),
    commits,
    additions: 0,
    deletions: 0,
    changedFiles: 0,
    apiFilesCapped: false,
    filesTruncated: false,
    files: []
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
  const changedFiles = Number(bundle.changedFiles) || 0;
  const additions = Number(bundle.additions) || 0;
  const deletions = Number(bundle.deletions) || 0;
  const apiFilesCapped = Boolean(bundle.apiFilesCapped);
  const commitsTruncated = Boolean(bundle.commitsTruncated);
  const compareStatus = String(bundle.compareStatus || "");

  if (totalCommits > Commit_Batch_Limit) {
    const visibleCommits = await Hydrate_Commit_Avatars(commitList.slice(-Commit_Title_Limit).map(Normalize_Commit_Record), { Hermes, Hades });
    return {
      ...candidate,
      title: `本次共 ${totalCommits} 个提交`,
      content: "",
      commitCount: totalCommits,
      additions,
      deletions,
      changedFiles,
      apiFilesCapped,
      commitsTruncated,
      compareStatus,
      files: Array.isArray(bundle.files) ? bundle.files : [],
      commitShas: commitList.map((commit) => String(commit?.sha || "").trim()).filter(Boolean),
      commits: visibleCommits
    };
  }

  const latest = commitList[commitList.length - 1] || null;
  const titleList = commitList
    .slice(-Commit_Title_Limit)
    .map((item) => String(item.title || "").trim())
    .filter(Boolean);
  const latestBody = Extract_Commit_Body(latest?.body, latest?.title);
  const previousTitles = titleList.slice(0, -1);
  const visibleCommits = await Hydrate_Commit_Avatars(commitList.slice(-Commit_Title_Limit).map(Normalize_Commit_Record), { Hermes, Hades });

  return {
    ...candidate,
    sha: latest?.sha ? latest.sha.slice(0, 8) : candidate.sha,
    fullSha: latest?.sha || candidate.fullSha,
    author: latest?.author || candidate.author,
    title: latest?.title || candidate.title,
    content: [...previousTitles, latestBody].filter(Boolean).join("\n"),
    commitCount: totalCommits,
    avatarImage: latest?.avatarUrl ? visibleCommits[visibleCommits.length - 1]?.avatarImage || (await Hydrate_Avatar_Image(latest.avatarUrl, { Hermes, Hades })) : candidate.avatarImage,
    additions,
    deletions,
    changedFiles,
    apiFilesCapped,
    commitsTruncated,
    compareStatus,
    files: Array.isArray(bundle.files) ? bundle.files : [],
    commitShas: commitList.map((commit) => String(commit?.sha || "").trim()).filter(Boolean),
    commits: visibleCommits,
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
    Hades: HadesInjected = null,
    signal = null
  } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const host = Resolve_Host(url);
  const candidate = Release_Candidate(tag, sha);
  const mediaOpts = { Hermes, DFC, PoseidonSpear, Proteus, Morpheus, Hades, signal };
  const wafTargetUrl = url ? url.replace(/\.git$/i, "") : "";

  const enrichment = await Fetch_Release_Enrichment({ provider, repoName, url, tag, Hades, Hermes, Morpheus, signal });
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

  const atomUrl = provider === "github" ? `${Gh_Origin_Prefix}${repoName}/releases.atom` : provider === "gitlab" ? `https://${host}/${repoName}/-/tags?format=atom` : "";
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
    const webUrl = `${Gh_Origin_Prefix}${repoName}/releases/tag/${encodeURIComponent(tag)}`;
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
    Hades: HadesInjected = null,
    signal = null
  } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const host = Resolve_Host(url);
  const candidate = Commit_Candidate(branch, newSha, oldSha);
  const mediaOpts = { Hermes, DFC, PoseidonSpear, Proteus, Morpheus, Hades, signal };
  const wafTargetUrl = url ? url.replace(/\.git$/i, "") : "";

  const bundle = await Fetch_Compare_Bundle({ provider, repoName, url, oldSha, newSha, Hades, Hermes, Morpheus, signal });
  const isEmptyCompare =
    bundle &&
    bundle.totalCommits === 0 &&
    (!Array.isArray(bundle.commits) || bundle.commits.length === 0) &&
    (!Array.isArray(bundle.files) || bundle.files.length === 0);
  if (bundle && !isEmptyCompare) {
    return await Build_Commit_Range(candidate, bundle, newSha, oldSha, mediaOpts);
  }
  if (bundle?.compareStatus) {
    candidate.compareStatus = bundle.compareStatus;
  }

  if (provider === "gitee" && newSha && (!bundle || isEmptyCompare)) {
    const objects = await Fetch_Commit_Objects(url, {
      want: newSha,
      have: oldSha || "",
      deepen: oldSha ? Commit_Batch_Limit + 1 : 1,
      Hermes,
      Hades,
      signal
    });
    if (objects && objects.length > 0) {
      const truncated = objects.length > Commit_Batch_Limit;
      const limited = truncated ? objects.slice(-Commit_Batch_Limit) : objects;
      const fallbackBundle = Build_Git_Commit_Bundle(limited, { truncated });
      const ranged = await Build_Commit_Range(candidate, fallbackBundle, newSha, oldSha, mediaOpts);
      const stats = await Fetch_Commit_Stats({ provider, repoName, url, sha: newSha || ranged.fullSha, Hades, Hermes, Morpheus, signal });
      if (stats) {
        ranged.additions = stats.additions;
        ranged.deletions = stats.deletions;
        ranged.changedFiles = stats.changedFiles;
        ranged.apiFilesCapped = Boolean(stats.apiFilesCapped);
        ranged.files = Array.isArray(stats.files) ? stats.files : [];
        if (!ranged.avatarImage) {
          ranged.avatarImage = await Hydrate_Avatar_Image(stats.avatarUrl, mediaOpts);
        }
        if (ranged.avatarImage && Array.isArray(ranged.commits)) {
          const targetSha = String(newSha || ranged.fullSha || "").toLowerCase();
          const targetAuthor = String(stats.author || "").trim();
          for (const commit of ranged.commits) {
            if (!commit || commit.avatarImage) continue;
            const sameSha = targetSha && String(commit.sha || "").toLowerCase().startsWith(targetSha.slice(0, 8));
            const sameAuthor = targetAuthor && String(commit.author || "").trim() === targetAuthor;
            if (sameSha || sameAuthor) commit.avatarImage = ranged.avatarImage;
          }
        }
      }
      return ranged;
    }
  }

  const feedBuilder = Feed_Endpoint_Table[provider];
  if (feedBuilder) {
    const res = await Fetch_Mirror_Text(feedBuilder(host, repoName, branch), { ...mediaOpts, wafTargetUrl });
    if (res.ok && res.text) {
      const entries = Parse_Atom_Entries(res.text);
      if (entries.length > 0) {
        const { entry: matched, located } = Match_Atom_Entry(entries, newSha);
        if (located) {
          const avatarImage = await Hydrate_Avatar_Image(matched.avatarUrl, mediaOpts);
          candidate.sha = matched.sha || candidate.sha;
          candidate.fullSha = matched.fullSha || newSha;
          candidate.author = matched.author || candidate.author;
          candidate.title = matched.title || candidate.title;
          candidate.content = Extract_Atom_Body(matched.content, matched.title);
          candidate.avatarImage = avatarImage;
          candidate.committedAt = matched.updatedAt || 0;
        }
      }
    }
  }

  const stats = await Fetch_Commit_Stats({ provider, repoName, url, sha: newSha || candidate.fullSha, Hades, Hermes, Morpheus, signal });
  if (stats) {
    candidate.sha = stats.sha ? stats.sha.slice(0, 8) : candidate.sha;
    candidate.fullSha = stats.sha || candidate.fullSha;
    candidate.author = stats.author || candidate.author;
    candidate.title = stats.title || candidate.title;
    candidate.content = Extract_Commit_Body(stats.body, stats.title);
    candidate.additions = stats.additions;
    candidate.deletions = stats.deletions;
    candidate.changedFiles = stats.changedFiles;
    candidate.apiFilesCapped = Boolean(stats.apiFilesCapped);
    candidate.files = Array.isArray(stats.files) ? stats.files : [];
    candidate.committedAt = stats.committedAt || candidate.committedAt;
    if (!candidate.avatarImage) {
      candidate.avatarImage = await Hydrate_Avatar_Image(stats.avatarUrl, mediaOpts);
    }
  } else if (provider === "github" && candidate.title === "代码更新提交" && repoName && newSha) {
    const commitWebUrl = `${Gh_Origin_Prefix}${repoName}/commit/${encodeURIComponent(newSha)}`;
    const webRes = await Fetch_Mirror_Text(commitWebUrl, { ...mediaOpts, wafTargetUrl });
    const parsed = webRes.ok ? Parse_Github_Commit_Html(webRes.text, newSha) : null;
    if (parsed) {
      candidate.title = parsed.title;
      if (parsed.author) candidate.author = parsed.author;
    }
  }

  if (!stats && provider === "github" && repoName && newSha && candidate.files.length === 0 && candidate.changedFiles === 0) {
    const diffUrl = oldSha
      ? `${Gh_Origin_Prefix}${repoName}/compare/${encodeURIComponent(oldSha)}...${encodeURIComponent(newSha)}.diff`
      : `${Gh_Origin_Prefix}${repoName}/commit/${encodeURIComponent(newSha)}.diff`;
    const diffSummary = await Fetch_Diff_Summary_Fallback(diffUrl, { mediaOpts, wafTargetUrl });
    if (diffSummary) {
      candidate.files = diffSummary.files;
      candidate.additions = diffSummary.additions;
      candidate.deletions = diffSummary.deletions;
      candidate.changedFiles = diffSummary.changedFiles;
      candidate.filesTruncated = diffSummary.filesTruncated;
    }
  }

  if (candidate.commits.length === 0 && candidate.title) {
    candidate.commits = [Normalize_Commit_Record({ sha: candidate.fullSha, title: candidate.title, body: `${candidate.title}\n${candidate.content}`, author: candidate.author, committedAt: candidate.committedAt, avatarImage: candidate.avatarImage })];
  } else if (candidate.avatarImage && Array.isArray(candidate.commits)) {
    const targetAuthor = String(candidate.author || "").trim();
    for (const commit of candidate.commits) {
      if (commit && !commit.avatarImage && (!targetAuthor || String(commit.author || "").trim() === targetAuthor)) {
        commit.avatarImage = candidate.avatarImage;
      }
    }
  }
  if (candidate.commitShas.length === 0) candidate.commitShas = candidate.commits.map((commit) => String(commit?.sha || "").trim()).filter(Boolean);
  return candidate;
}

function Resolve_Pull_Url(provider, host, repoName, prId) {
  if (provider === "github") return `${Gh_Origin_Prefix}${repoName}/pull/${prId}`;
  if (provider === "gitlab") return `https://${host}/${repoName}/-/merge_requests/${prId}`;
  if (provider === "gitee") return `${Gt_Origin_Prefix}${repoName}/pulls/${prId}`;
  if (provider === "gitea") return `https://${host}/${repoName}/pulls/${prId}`;
  if (provider === "gitcode") return `${Gc_Origin_Prefix}${repoName}/merge_requests/${prId}`;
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
    includeFiles = true,
    Hermes = null,
    DFC = null,
    PoseidonSpear = null,
    Proteus = null,
    Morpheus = null,
    Hades: HadesInjected = null,
    signal = null
  } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const host = Resolve_Host(url);
  const prUrl = Resolve_Pull_Url(provider, host, repoName, prId);
  const mediaOpts = { Hermes, DFC, PoseidonSpear, Proteus, Morpheus, Hades, signal };
  const wafTargetUrl = url ? url.replace(/\.git$/i, "") : "";

  const apiMetadata = await Fetch_Pull_Metadata({ provider, repoName, url, prId, headSha, Hades, Hermes, Morpheus, signal });
  let metadata = apiMetadata;
  if (!metadata && prUrl) {
    const webRes = await Fetch_Mirror_Text(prUrl, { ...mediaOpts, wafTargetUrl });
    const parsed = webRes.ok ? Parse_Pull_Html(webRes.text, prId) : null;
    if (parsed) metadata = parsed;
  }

  let files = [];
  let additions = metadata?.additions ?? 0;
  let deletions = metadata?.deletions ?? 0;
  let changedFiles = metadata?.changedFiles ?? 0;
  if (apiMetadata && includeFiles) {
    const shouldFetchFiles = changedFiles > 0 || (additions === 0 && deletions === 0);
    if (shouldFetchFiles) {
      const pullFiles = await Fetch_Pull_Files({ provider, repoName, url, prId, headSha, Hades, Hermes, Morpheus, signal });
      if (pullFiles) {
        files = pullFiles.files;
        if (changedFiles === 0 && pullFiles.changedFiles > 0) changedFiles = pullFiles.changedFiles;
        if (additions === 0 && deletions === 0 && (pullFiles.additions > 0 || pullFiles.deletions > 0)) {
          additions = pullFiles.additions;
          deletions = pullFiles.deletions;
        }
      }
    }
  }

  if (!apiMetadata && provider === "github" && includeFiles && repoName && prId && files.length === 0) {
    const diffSummary = await Fetch_Diff_Summary_Fallback(`${Patch_Diff_Prefix}${repoName}/pull/${encodeURIComponent(prId)}.diff`, { mediaOpts, wafTargetUrl });
    if (diffSummary) {
      files = diffSummary.files;
      additions = diffSummary.additions;
      deletions = diffSummary.deletions;
      changedFiles = diffSummary.changedFiles;
    }
  }

  const avatarImage = metadata?.avatarUrl ? await Hydrate_Avatar_Image(metadata.avatarUrl, mediaOpts) : null;
  const mergerAvatarImage = metadata?.mergerAvatarUrl ? await Hydrate_Avatar_Image(metadata.mergerAvatarUrl, mediaOpts) : null;

  const actionText = metadata?.merged ? "已合并" : metadata?.state === "closed" ? "已关闭" : action === "synchronize" ? "已更新提交" : "待评审";
  const summary = "";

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
    state: metadata?.state || (metadata?.merged ? "closed" : "open"),
    additions,
    deletions,
    changedFiles,
    apiFilesCapped: changedFiles >= 3000,
    files,
    fromApi: Boolean(apiMetadata),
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
