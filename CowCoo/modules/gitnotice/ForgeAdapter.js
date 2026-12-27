import { Acquire_Request_Slot, Note_Request_Outcome, Read_Cached_Payload, Write_Cached_Payload } from "./QuotaLedger.js";
import { Header_Lookup_Of, Require_Hermes } from "../infra/Hermes_Gate.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Build_Request_Headers, Read_Host_Fides, Solve_Waf_Fides, isLoopbackHost, isWafChallenge } from "./MirrorRouter.js";

const Request_Timeout_Ms = 8000;
const Max_Asset_Count = 8;
const Max_Label_Count = 3;
const Max_Commit_File_Count = 30;

const Silence_Status_List = [403, 404, 429];

import { Unseal_Text } from "../infra/Calypso.js";

const Gh_Api_Repos = Unseal_Text(["WP_Uq6p00f_c_l", "qR7QWpbz6-e9_b", "TFoRpqJMqIlOSw"]);
const Gc_Api_Repos = Unseal_Text(["xGNHXETni5yMsBd5gc", "58GyZWtNfFWbgcpuau", "Eb7_NDZawBfLroOa"]);
const Gh_Host_Name = Unseal_Text(["NJM6BB6o", "YryLjePn"]);

const Release_Endpoint_Builder = {
  github: (host, repoName, tag) => `${Gh_Api_Repos}${repoName}/releases${tag ? `/tags/${encodeURIComponent(tag)}` : ""}`,
  gitea: (host, repoName, tag) => `https://${host}/api/v1/repos/${repoName}/releases${tag ? `/tags/${encodeURIComponent(tag)}` : ""}`,
  gitee: (host, repoName, tag) =>
    tag
      ? `https://${host}/api/v5/repos/${repoName}/releases/tags/${encodeURIComponent(tag)}`
      : `https://${host}/api/v5/repos/${repoName}/releases?per_page=1`,
  gitlab: (host, repoName, tag) =>
    tag
      ? `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/releases/${encodeURIComponent(tag)}`
      : `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/releases?per_page=1`,
  gitcode: (host, repoName, tag) =>
    tag
      ? `${Gc_Api_Repos}${repoName}/releases/tags/${encodeURIComponent(tag)}`
      : `${Gc_Api_Repos}${repoName}/releases?per_page=1`
};

const Commit_Endpoint_Builder = {
  github: (host, repoName, sha) => `${Gh_Api_Repos}${repoName}/commits/${encodeURIComponent(sha)}`,
  gitee: (host, repoName, sha) => `https://${host}/api/v5/repos/${repoName}/commits/${encodeURIComponent(sha)}`,
  gitea: (host, repoName, sha) => `https://${host}/api/v1/repos/${repoName}/git/commits/${encodeURIComponent(sha)}`,
  gitlab: (host, repoName, sha) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/repository/commits/${encodeURIComponent(sha)}`,
  gitcode: (host, repoName, sha) => `${Gc_Api_Repos}${repoName}/commits/${encodeURIComponent(sha)}`
};

const Compare_Endpoint_Builder = {
  github: (host, repoName, oldSha, newSha) => `${Gh_Api_Repos}${repoName}/compare/${encodeURIComponent(oldSha)}...${encodeURIComponent(newSha)}`,
  gitee: (host, repoName, oldSha, newSha) => `https://${host}/api/v5/repos/${repoName}/compare/${encodeURIComponent(oldSha)}...${encodeURIComponent(newSha)}`,
  gitea: (host, repoName, oldSha, newSha) => `https://${host}/api/v1/repos/${repoName}/compare/${encodeURIComponent(oldSha)}...${encodeURIComponent(newSha)}`,
  gitlab: (host, repoName, oldSha, newSha) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/repository/compare?from=${encodeURIComponent(oldSha)}&to=${encodeURIComponent(newSha)}`
};

const Pull_Endpoint_Builder = {
  github: (host, repoName, prId) => `${Gh_Api_Repos}${repoName}/pulls/${encodeURIComponent(prId)}`,
  gitea: (host, repoName, prId) => `https://${host}/api/v1/repos/${repoName}/pulls/${encodeURIComponent(prId)}`,
  gitee: (host, repoName, prId) => `https://${host}/api/v5/repos/${repoName}/pulls/${encodeURIComponent(prId)}`,
  gitlab: (host, repoName, prId) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/merge_requests/${encodeURIComponent(prId)}`,
  gitcode: (host, repoName, prId) => `${Gc_Api_Repos}${repoName}/pulls/${encodeURIComponent(prId)}`
};

const Pull_Files_Endpoint_Builder = {
  github: (host, repoName, prId) => `${Gh_Api_Repos}${repoName}/pulls/${encodeURIComponent(prId)}/files?per_page=30`,
  gitea: (host, repoName, prId) => `https://${host}/api/v1/repos/${repoName}/pulls/${encodeURIComponent(prId)}/files`,
  gitee: (host, repoName, prId) => `https://${host}/api/v5/repos/${repoName}/pulls/${encodeURIComponent(prId)}/files`,
  gitlab: (host, repoName, prId) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/merge_requests/${encodeURIComponent(prId)}/diffs`,
  gitcode: (host, repoName, prId) => `${Gc_Api_Repos}${repoName}/pulls/${encodeURIComponent(prId)}/files`
};

const Commit_Diff_Endpoint_Builder = {
  gitlab: (host, repoName, sha) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/repository/commits/${encodeURIComponent(sha)}/diff`
};

const To_Timestamp = (value) => (value ? new Date(value).getTime() || 0 : 0);

const Gitee_Placeholder_Avatar = Unseal_Text(["a8wMvk5dEj60z2mBGEt", "UAPbjoI5fAkFwOiI_0u", "IQxzG5A9RBgJUS-b1M"]);
const Is_Gitee_Placeholder_Avatar = (avatarUrl = "") => Boolean(avatarUrl) && String(avatarUrl).trim().startsWith(Gitee_Placeholder_Avatar);

export function Resolve_Host(repoUrl = "") {
  try {
    const parsed = new URL(repoUrl.startsWith("http") ? repoUrl : `https://${repoUrl}`);
    return parsed.host || Gh_Host_Name;
  } catch {
    return Gh_Host_Name;
  }
}

async function Request_Json(targetUrl, options = {}) {
  const { headers = {}, timeoutMs = Request_Timeout_Ms, Hermes = null, Hades = null, Morpheus = null, repoUrl = "", cacheable = true, cacheKey = "", signal = null } = options;
  const resolvedCacheKey = cacheable ? cacheKey || targetUrl : "";
  const cached = resolvedCacheKey ? Read_Cached_Payload(resolvedCacheKey) : null;
  if (cached) {
    return { ok: true, status: 200, data: cached, cached: true };
  }
  if (signal?.aborted) return { ok: false, status: 0, data: null, reason: "cancelled" };

  const slot = await Acquire_Request_Slot(targetUrl);
  if (!slot.allowed) {
    return { ok: false, status: 0, data: null, reason: slot.reason };
  }
  if (signal?.aborted) return { ok: false, status: 0, data: null, reason: "cancelled" };

  try {
    const hermes = Require_Hermes(Hermes, Hades);
    const fides = isLoopbackHost(targetUrl) ? null : Read_Host_Fides(targetUrl, hermes);
    const isCookieReady = Boolean(fides?.cookieJar?.size > 0);
    const sendOnce = async (activeFides) => {
      const reqHeaders = activeFides?.cookieJar?.size > 0
        ? Build_Request_Headers({ Accept: "application/json", ...headers }, activeFides)
        : { Accept: "application/json", ...headers };
      const reqOpts = { headers: reqHeaders, timeout: timeoutMs, buffer: false, retries: 0 };
      if (signal) reqOpts.signal = signal;
      if (activeFides?.cookieJar?.size > 0) reqOpts.cookieJar = activeFides.cookieJar;
      return hermes.request(targetUrl, reqOpts);
    };

    let res = await sendOnce(isCookieReady ? fides : null);
    let status = Number(res?.status) || 0;
    const isWafBlocked = (!res?.success || status < 200 || status >= 300) && isWafChallenge(status, res?.body, res?.headers);
    if (isWafBlocked && Morpheus?.withPage && !isLoopbackHost(targetUrl) && !signal?.aborted) {
      let originUrl = targetUrl;
      try {
        originUrl = repoUrl ? repoUrl.replace(/\.git$/i, "") : new URL(targetUrl).origin;
      } catch {}
      const solved = await Solve_Waf_Fides({ targetUrl: originUrl, Hermes: hermes, Morpheus, Hades, signal });
      if (solved.ok && solved.fides?.cookieJar && !signal?.aborted) {
        res = await sendOnce(solved.fides);
        status = Number(res?.status) || 0;
      }
    }

    Note_Request_Outcome(targetUrl, res?.status || 0, res?.headers ? { get: Header_Lookup_Of(res.headers) } : null);
    if (!res?.success || status < 200 || status >= 300) {
      return { ok: false, status, data: null };
    }
    try {
      const data = JSON.parse(res.body);
      if (resolvedCacheKey) Write_Cached_Payload(resolvedCacheKey, data);
      return { ok: true, status, data };
    } catch {
      return { ok: false, status, data: null };
    }
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function Pick_List(raw) {
  if (Array.isArray(raw)) {
    return raw;
  }
  return raw && typeof raw === "object" ? [raw] : [];
}

function Is_Source_Archive(downloadUrl = "", assetType = "") {
  return assetType === "source" || /\/archive\/|\/tarball\/|\/zipball\/|\/releases\/download\/.*\.(?:zip|tar\.gz|tar\.bz2)$/i.test(downloadUrl);
}

function Normalize_Assets(rawAssets = []) {
  const list = Array.isArray(rawAssets) ? rawAssets : [];
  return list
    .filter((asset) => asset && asset.name && !Is_Source_Archive(asset.browser_download_url ?? asset.url ?? "", asset.type ?? ""))
    .slice(0, Max_Asset_Count)
    .map((asset) => ({
      name: String(asset.name),
      size: Number(asset.size) > 0 ? Number(asset.size) : 0,
      downloadCount: Number(asset.download_count) > 0 ? Number(asset.download_count) : 0
    }));
}

function Normalize_Labels(rawLabels = []) {
  const list = Array.isArray(rawLabels) ? rawLabels : [];
  return list
    .map((label) => (typeof label === "string" ? label : label?.name ?? ""))
    .filter(Boolean)
    .slice(0, Max_Label_Count);
}

function Parse_Unified_Diff_Stats(diffText = "") {
  const source = String(diffText || "");
  if (!source) return { additions: 0, deletions: 0 };
  let additions = 0;
  let deletions = 0;
  for (const line of source.split("\n")) {
    if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("@@") || line.startsWith("\\")) continue;
    if (line.startsWith("+")) additions += 1;
    else if (line.startsWith("-")) deletions += 1;
  }
  return { additions, deletions };
}

function Sum_Unified_Diff_Stats(diffs = []) {
  if (!Array.isArray(diffs)) return { additions: 0, deletions: 0 };
  let additions = 0;
  let deletions = 0;
  for (const item of diffs) {
    if (item?.additions !== undefined || item?.deletions !== undefined) {
      additions += Number(item?.additions) || 0;
      deletions += Number(item?.deletions) || 0;
      continue;
    }
    const parsed = Parse_Unified_Diff_Stats(item?.diff);
    additions += parsed.additions;
    deletions += parsed.deletions;
  }
  return { additions, deletions };
}

function Normalize_Commit_Files(rawFiles = []) {
  const list = Array.isArray(rawFiles) ? rawFiles : [];
  return list
    .map((file) => {
      const path = String(file?.filename ?? file?.path ?? file?.new_path ?? file?.old_path ?? "").trim();
      if (!path) return null;
      const status = file?.status ?? file?.state ?? (file?.new_file ? "added" : file?.deleted_file ? "removed" : file?.renamed_file ? "renamed" : "modified");
      const hasCounts = file?.additions !== undefined || file?.deletions !== undefined;
      const patch = String(file?.patch ?? file?.diff ?? "");
      const parsedStats = hasCounts ? null : Parse_Unified_Diff_Stats(patch);
      return {
        path,
        status: String(status || "modified"),
        additions: hasCounts ? Number(file?.additions) || 0 : parsedStats.additions,
        deletions: hasCounts ? Number(file?.deletions) || 0 : parsedStats.deletions,
        patch
      };
    })
    .filter(Boolean)
    .slice(0, Max_Commit_File_Count);
}

function Normalize_Compare_Commit(item = {}) {
  const message = String(item?.commit?.message ?? item?.message ?? item?.title ?? "");
  const rawParents = Array.isArray(item?.parents) ? item.parents : Array.isArray(item?.parent_ids) ? item.parent_ids : [];
  const parents = rawParents
    .map((parent) => (typeof parent === "string" ? parent : parent?.sha ?? parent?.id ?? ""))
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  return {
    sha: item?.sha ?? item?.id ?? "",
    parents,
    title: String(item?.title || message).split("\n")[0].trim(),
    body: message,
    author: item?.commit?.author?.name || item?.author?.login || item?.author?.name || item?.author_name || "",
    avatarUrl: Is_Gitee_Placeholder_Avatar(item?.author?.avatar_url) ? "" : item?.author?.avatar_url ?? "",
    committedAt: To_Timestamp(item?.commit?.author?.date || item?.commit?.committer?.date || item?.authored_date || item?.committed_date)
  };
}

const Release_Shape_Table = {
  github: (raw, tag) => ({
    tag: raw.tag_name || tag,
    title: raw.name || raw.tag_name || "",
    body: raw.body ?? "",
    author: raw.author?.login ?? "",
    avatarUrl: raw.author?.avatar_url ?? "",
    publishedAt: To_Timestamp(raw.published_at || raw.created_at),
    assets: Normalize_Assets(raw.assets)
  }),
  gitea: (raw, tag) => ({
    tag: raw.tag_name || tag,
    title: raw.name || raw.tag_name || "",
    body: raw.body ?? "",
    author: raw.author?.username || raw.author?.full_name || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    publishedAt: To_Timestamp(raw.published_at || raw.created_at),
    assets: Normalize_Assets(raw.assets)
  }),
  gitee: (raw, tag) => ({
    tag: raw.tag_name || tag,
    title: raw.name || raw.tag_name || "",
    body: raw.body ?? "",
    author: raw.author?.name || raw.author?.login || "",
    avatarUrl: Is_Gitee_Placeholder_Avatar(raw.author?.avatar_url) ? "" : raw.author?.avatar_url ?? "",
    publishedAt: To_Timestamp(raw.created_at),
    assets: Normalize_Assets(raw.assets)
  }),
  gitlab: (raw, tag) => ({
    tag: raw.tag_name || tag,
    title: raw.name || raw.tag_name || "",
    body: raw.description ?? "",
    author: raw.author?.name || raw.author?.username || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    publishedAt: To_Timestamp(raw.released_at || raw.created_at),
    assets: Normalize_Assets(raw.assets?.links)
  }),
  gitcode: (raw, tag) => ({
    tag: raw.tag_name || tag,
    title: raw.name || raw.tag_name || "",
    body: raw.body ?? "",
    author: raw.author?.name || raw.author?.login || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    publishedAt: To_Timestamp(raw.created_at),
    assets: Normalize_Assets(raw.assets)
  })
};

const Commit_Shape_Table = {
  github: (raw) => ({
    sha: raw.sha ?? "",
    title: String(raw.commit?.message ?? "").split("\n")[0].trim(),
    body: String(raw.commit?.message ?? ""),
    author: raw.commit?.author?.name || raw.author?.login || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    committedAt: To_Timestamp(raw.commit?.committer?.date || raw.commit?.author?.date),
    additions: Number(raw.stats?.additions) || 0,
    deletions: Number(raw.stats?.deletions) || 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0,
    apiFilesCapped: Array.isArray(raw.files) && raw.files.length >= 300,
    files: Normalize_Commit_Files(raw.files)
  }),
  gitee: (raw) => {
    const truncated = raw.truncated === true;
    const avatarUrl = raw.author?.avatar_url ?? "";
    return {
      sha: raw.sha ?? "",
      title: String(raw.commit?.message ?? "").split("\n")[0].trim(),
      body: String(raw.commit?.message ?? ""),
      author: raw.commit?.author?.name || raw.author?.login || "",
      avatarUrl: Is_Gitee_Placeholder_Avatar(avatarUrl) ? "" : avatarUrl,
      committedAt: To_Timestamp(raw.commit?.committer?.date || raw.commit?.author?.date),
      additions: Number(raw.stats?.additions) || 0,
      deletions: Number(raw.stats?.deletions) || 0,
      changedFiles: Array.isArray(raw.files) ? raw.files.length : 0,
      apiFilesCapped: truncated,
      filesTruncated: truncated,
      files: Normalize_Commit_Files(raw.files)
    };
  },
  gitea: (raw) => ({
    sha: raw.sha ?? "",
    title: String(raw.commit?.message ?? "").split("\n")[0].trim(),
    body: String(raw.commit?.message ?? ""),
    author: raw.commit?.author?.name || raw.author?.login || raw.author?.full_name || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    committedAt: To_Timestamp(raw.commit?.created || raw.created),
    additions: Number(raw.stats?.additions) || 0,
    deletions: Number(raw.stats?.deletions) || 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0,
    filesTruncated: false,
    files: Normalize_Commit_Files(raw.files)
  }),
  gitlab: (raw) => ({
    sha: raw.id ?? "",
    title: raw.title || String(raw.message ?? "").split("\n")[0].trim(),
    body: String(raw.message ?? ""),
    author: raw.author_name || "",
    avatarUrl: "",
    committedAt: To_Timestamp(raw.committed_date || raw.created_at),
    additions: Number(raw.stats?.additions) || 0,
    deletions: Number(raw.stats?.deletions) || 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0,
    filesTruncated: false,
    files: Normalize_Commit_Files(raw.files)
  }),
  gitcode: (raw) => ({
    sha: raw.sha ?? "",
    title: String(raw.commit?.message ?? "").split("\n")[0].trim(),
    body: String(raw.commit?.message ?? ""),
    author: raw.commit?.author?.name || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    committedAt: To_Timestamp(raw.commit?.committer?.date || raw.created_at),
    additions: Number(raw.stats?.additions) || 0,
    deletions: Number(raw.stats?.deletions) || 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0,
    filesTruncated: false,
    files: Normalize_Commit_Files(raw.files)
  })
};

const Pull_Shape_Table = {
  github: (raw) => ({
    title: raw.title || "",
    author: raw.user?.login || "",
    avatarUrl: raw.user?.avatar_url ?? "",
    labels: Normalize_Labels(raw.labels),
    merged: raw.merged === true || raw.merged_at !== null && raw.merged_at !== undefined,
    additions: Number(raw.additions) || 0,
    deletions: Number(raw.deletions) || 0,
    changedFiles: Number(raw.changed_files) || 0,
    sourceBranch: raw.head?.ref ?? "",
    targetBranch: raw.base?.ref ?? "",
    merger: raw.merged_by?.login || "",
    mergerAvatarUrl: raw.merged_by?.avatar_url ?? "",
    mergedAt: To_Timestamp(raw.merged_at),
    updatedAt: To_Timestamp(raw.updated_at || raw.created_at),
    state: raw.state || ""
  }),
  gitea: (raw) => ({
    title: raw.title || "",
    author: raw.user?.login || raw.user?.username || raw.user?.full_name || "",
    avatarUrl: raw.user?.avatar_url ?? "",
    labels: Normalize_Labels(raw.labels),
    merged: raw.merged === true || Boolean(raw.merged_at),
    additions: Number(raw.additions) || 0,
    deletions: Number(raw.deletions) || 0,
    changedFiles: Number(raw.changed_files) || 0,
    sourceBranch: raw.head?.ref ?? "",
    targetBranch: raw.base?.ref ?? "",
    merger: raw.merged_by?.login || raw.merged_by?.username || "",
    mergerAvatarUrl: raw.merged_by?.avatar_url ?? "",
    mergedAt: To_Timestamp(raw.merged_at),
    updatedAt: To_Timestamp(raw.updated_at || raw.created_at),
    state: raw.state || ""
  }),
  gitee: (raw) => ({
    title: raw.title || "",
    author: raw.user?.login || raw.user?.name || "",
    avatarUrl: Is_Gitee_Placeholder_Avatar(raw.user?.avatar_url) ? "" : raw.user?.avatar_url ?? "",
    labels: Normalize_Labels(raw.labels),
    merged: Boolean(raw.merged_at),
    additions: Number(raw.additions) || 0,
    deletions: Number(raw.deletions) || 0,
    changedFiles: Number(raw.changed_files) || 0,
    sourceBranch: raw.head?.ref ?? "",
    targetBranch: raw.base?.ref ?? "",
    merger: raw.merged_by?.login || raw.merged_by?.name || "",
    mergerAvatarUrl: Is_Gitee_Placeholder_Avatar(raw.merged_by?.avatar_url) ? "" : raw.merged_by?.avatar_url ?? "",
    mergedAt: To_Timestamp(raw.merged_at),
    updatedAt: To_Timestamp(raw.updated_at || raw.created_at),
    state: raw.state || ""
  }),
  gitlab: (raw) => ({
    title: raw.title || "",
    author: raw.author?.name || raw.author?.username || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    labels: Normalize_Labels(raw.labels),
    merged: Boolean(raw.merged_at),
    additions: 0,
    deletions: 0,
    changedFiles: Number(raw.changes_count) || 0,
    sourceBranch: raw.source_branch ?? "",
    targetBranch: raw.target_branch ?? "",
    merger: raw.merged_by?.name || raw.merged_by?.username || "",
    mergerAvatarUrl: raw.merged_by?.avatar_url ?? "",
    mergedAt: To_Timestamp(raw.merged_at),
    updatedAt: To_Timestamp(raw.updated_at || raw.created_at),
    state: raw.state || ""
  }),
  gitcode: (raw) => ({
    title: raw.title || "",
    author: raw.user?.login || raw.user?.name || "",
    avatarUrl: raw.user?.avatar_url ?? "",
    labels: Normalize_Labels(raw.labels),
    merged: Boolean(raw.merged_at),
    additions: Number(raw.additions) || 0,
    deletions: Number(raw.deletions) || 0,
    changedFiles: Number(raw.changed_files) || 0,
    sourceBranch: raw.source_branch ?? raw.head?.ref ?? "",
    targetBranch: raw.target_branch ?? raw.base?.ref ?? "",
    merger: raw.merged_by?.login || raw.merged_by?.name || "",
    mergerAvatarUrl: raw.merged_by?.avatar_url ?? "",
    mergedAt: To_Timestamp(raw.merged_at),
    updatedAt: To_Timestamp(raw.updated_at || raw.created_at),
    state: raw.state || ""
  })
};

function Sum_File_Stats(files = [], field = "") {
  if (!Array.isArray(files)) return 0;
  return files.reduce((total, file) => total + (Number(file?.[field]) || 0), 0);
}

const Compare_Shape_Table = {
  github: (raw) => {
    const commits = (Array.isArray(raw.commits) ? raw.commits : []).map(Normalize_Compare_Commit);
    const totalCommits = Number(raw.total_commits) || commits.length;
    return {
      compareStatus: String(raw.status || ""),
      totalCommits,
      commitsTruncated: totalCommits > commits.length,
      commits,
      additions: Number(raw.stats?.additions) || Sum_File_Stats(raw.files, "additions"),
      deletions: Number(raw.stats?.deletions) || Sum_File_Stats(raw.files, "deletions"),
      changedFiles: Array.isArray(raw.files) ? raw.files.length : 0,
      apiFilesCapped: Array.isArray(raw.files) && raw.files.length >= 300,
      files: Normalize_Commit_Files(raw.files)
    };
  },
  gitea: (raw) => {
    const commits = (Array.isArray(raw.commits) ? raw.commits : []).map(Normalize_Compare_Commit);
    const totalCommits = Number(raw.total_commits) || commits.length;
    return {
      compareStatus: "",
      totalCommits,
      commitsTruncated: totalCommits > commits.length,
      commits,
      additions: Sum_File_Stats(raw.files, "additions"),
      deletions: Sum_File_Stats(raw.files, "deletions"),
      changedFiles: Array.isArray(raw.files) ? raw.files.length : 0,
      filesTruncated: false,
      files: Normalize_Commit_Files(raw.files)
    };
  },
  gitee: (raw) => {
    const commits = (Array.isArray(raw.commits) ? raw.commits : []).slice().reverse().map(Normalize_Compare_Commit);
    const totalCommits = Number(raw.total_commits) || commits.length;
    const truncated = raw.truncated === true;
    const files = Normalize_Commit_Files(raw.files);
    return {
      compareStatus: "",
      totalCommits,
      commitsTruncated: totalCommits > commits.length,
      commits,
      additions: Sum_File_Stats(files, "additions"),
      deletions: Sum_File_Stats(files, "deletions"),
      changedFiles: files.length,
      apiFilesCapped: truncated,
      filesTruncated: truncated,
      files
    };
  },
  gitlab: (raw) => {
    const commits = (Array.isArray(raw.commits) ? raw.commits : []).map(Normalize_Compare_Commit);
    const diffs = Array.isArray(raw.diffs) ? raw.diffs : [];
    const totals = Sum_Unified_Diff_Stats(diffs);
    return {
      compareStatus: "",
      totalCommits: commits.length,
      commitsTruncated: false,
      commits,
      additions: totals.additions,
      deletions: totals.deletions,
      changedFiles: diffs.length,
      filesTruncated: false,
      files: Normalize_Commit_Files(diffs)
    };
  }
};

function Empty_Release(tag = "") {
  return { resolved: false, tag: tag ?? "", title: "", body: "", author: "", avatarUrl: "", publishedAt: 0, assets: [] };
}

function Report_Failure(res, Hades, label) {
  if (res.status && !Silence_Status_List.includes(res.status)) {
    Hades?.D?.(`${label}获取失败: HTTP ${res.status}`);
  }
}

export async function Fetch_Release_Enrichment(options = {}) {
  const { provider = "github", repoName = "", url = "", tag = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Release_Endpoint_Builder[provider];
  const shapeOf = Release_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName) {
    return Empty_Release(tag);
  }

  const res = await Request_Json(buildEndpoint(Resolve_Host(url), repoName, tag), { Hermes, Morpheus, Hades, repoUrl: url, signal });
  if (!res.ok || !res.data) {
    Report_Failure(res, Hades, "版本信息");
    return Empty_Release(tag);
  }

  const raw = Pick_List(res.data).find((item) => tag && (item?.tag_name === tag || item?.name === tag)) ?? Pick_List(res.data)[0];
  if (!raw || typeof raw !== "object") {
    return Empty_Release(tag);
  }

  return { resolved: true, ...shapeOf(raw, tag) };
}

export async function Fetch_Commit_Stats(options = {}) {
  const { provider = "github", repoName = "", url = "", sha = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Commit_Endpoint_Builder[provider];
  const shapeOf = Commit_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName || !sha) {
    return null;
  }

  const host = Resolve_Host(url);
  const res = await Request_Json(buildEndpoint(host, repoName, sha), { Hermes, Morpheus, Hades, repoUrl: url, signal });
  if (!res.ok || !res.data || typeof res.data !== "object") {
    Report_Failure(res, Hades, "提交统计");
    return null;
  }

  const shaped = shapeOf(res.data);
  const diffBuilder = Commit_Diff_Endpoint_Builder[provider];
  if (diffBuilder && shaped.files.length === 0) {
    const diffRes = await Request_Json(diffBuilder(host, repoName, sha), { Hermes, Morpheus, Hades, repoUrl: url, signal });
    if (diffRes.ok && Array.isArray(diffRes.data)) {
      shaped.files = Normalize_Commit_Files(diffRes.data);
      shaped.changedFiles = diffRes.data.length;
      if (shaped.additions === 0 && shaped.deletions === 0) {
        const totals = Sum_Unified_Diff_Stats(diffRes.data);
        shaped.additions = totals.additions;
        shaped.deletions = totals.deletions;
      }
    }
  }

  return shaped;
}

export async function Fetch_Compare_Bundle(options = {}) {
  const { provider = "github", repoName = "", url = "", oldSha = "", newSha = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Compare_Endpoint_Builder[provider];
  const shapeOf = Compare_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName || !oldSha || !newSha) {
    return null;
  }

  const res = await Request_Json(buildEndpoint(Resolve_Host(url), repoName, oldSha, newSha), { Hermes, Morpheus, Hades, repoUrl: url, signal });
  if (!res.ok || !res.data || typeof res.data !== "object") {
    Report_Failure(res, Hades, "提交区间");
    return null;
  }

  return shapeOf(res.data);
}

export async function Fetch_Pull_Metadata(options = {}) {
  const { provider = "github", repoName = "", url = "", prId = "", headSha = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Pull_Endpoint_Builder[provider];
  const shapeOf = Pull_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName || !prId) {
    return null;
  }

  const endpoint = buildEndpoint(Resolve_Host(url), repoName, prId);
  const res = await Request_Json(endpoint, {
    Hermes,
    Morpheus,
    Hades,
    repoUrl: url,
    cacheable: Boolean(headSha),
    cacheKey: headSha ? `${endpoint}#${headSha}` : "",
    signal
  });
  if (!res.ok || !res.data || typeof res.data !== "object") {
    Report_Failure(res, Hades, "合并请求信息");
    return null;
  }

  return shapeOf(res.data);
}

export async function Fetch_Pull_Files(options = {}) {
  const { provider = "github", repoName = "", url = "", prId = "", headSha = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Pull_Files_Endpoint_Builder[provider];
  if (!buildEndpoint || !repoName || !prId) {
    return null;
  }

  const endpoint = buildEndpoint(Resolve_Host(url), repoName, prId);
  const res = await Request_Json(endpoint, {
    Hermes,
    Morpheus,
    Hades,
    repoUrl: url,
    cacheable: Boolean(headSha),
    cacheKey: headSha ? `${endpoint}#${headSha}` : "",
    signal
  });
  if (!res.ok || !Array.isArray(res.data)) {
    Report_Failure(res, Hades, "合并请求文件");
    return null;
  }

  const totals = Sum_Unified_Diff_Stats(res.data);
  return {
    files: Normalize_Commit_Files(res.data),
    changedFiles: res.data.length,
    additions: totals.additions,
    deletions: totals.deletions
  };
}

export default {
  Resolve_Host,
  Normalize_Assets,
  Fetch_Release_Enrichment,
  Fetch_Commit_Stats,
  Fetch_Compare_Bundle,
  Fetch_Pull_Metadata,
  Fetch_Pull_Files
};
