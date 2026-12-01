import { Acquire_Request_Slot, Note_Request_Outcome, Read_Cached_Payload, Write_Cached_Payload } from "./QuotaLedger.js";
import { Header_Lookup_Of, Require_Hermes } from "../infra/Hermes_Gate.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Build_Request_Headers, Read_Host_Session, Solve_Waf_Session, isLoopbackHost, isWafChallenge } from "./MirrorRouter.js";

const Request_Timeout_Ms = 8000;
const Max_Asset_Count = 8;
const Max_Label_Count = 3;

const Silence_Status_List = [403, 404, 429];

const Release_Endpoint_Builder = {
  github: (host, repoName, tag) => `https://api.github.com/repos/${repoName}/releases${tag ? `/tags/${encodeURIComponent(tag)}` : ""}`,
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
      ? `https://api.gitcode.com/api/v5/repos/${repoName}/releases/tags/${encodeURIComponent(tag)}`
      : `https://api.gitcode.com/api/v5/repos/${repoName}/releases?per_page=1`
};

const Commit_Endpoint_Builder = {
  github: (host, repoName, sha) => `https://api.github.com/repos/${repoName}/commits/${encodeURIComponent(sha)}`,
  gitee: (host, repoName, sha) => `https://${host}/api/v5/repos/${repoName}/commits/${encodeURIComponent(sha)}`,
  gitea: (host, repoName, sha) => `https://${host}/api/v1/repos/${repoName}/git/commits/${encodeURIComponent(sha)}`,
  gitlab: (host, repoName, sha) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/repository/commits/${encodeURIComponent(sha)}`,
  gitcode: (host, repoName, sha) => `https://api.gitcode.com/api/v5/repos/${repoName}/commits/${encodeURIComponent(sha)}`
};

const Compare_Endpoint_Builder = {
  github: (host, repoName, oldSha, newSha) => `https://api.github.com/repos/${repoName}/compare/${encodeURIComponent(oldSha)}...${encodeURIComponent(newSha)}`,
  gitee: (host, repoName, oldSha, newSha) => `https://${host}/api/v5/repos/${repoName}/compare/${encodeURIComponent(oldSha)}...${encodeURIComponent(newSha)}`,
  gitea: (host, repoName, oldSha, newSha) => `https://${host}/api/v1/repos/${repoName}/compare/${encodeURIComponent(oldSha)}...${encodeURIComponent(newSha)}`,
  gitlab: (host, repoName, oldSha, newSha) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/repository/compare?from=${encodeURIComponent(oldSha)}&to=${encodeURIComponent(newSha)}`
};

const Pull_Endpoint_Builder = {
  github: (host, repoName, prId) => `https://api.github.com/repos/${repoName}/pulls/${encodeURIComponent(prId)}`,
  gitee: (host, repoName, prId) => `https://${host}/api/v5/repos/${repoName}/pulls/${encodeURIComponent(prId)}`,
  gitlab: (host, repoName, prId) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(repoName)}/merge_requests/${encodeURIComponent(prId)}`,
  gitcode: (host, repoName, prId) => `https://api.gitcode.com/api/v5/repos/${repoName}/pulls/${encodeURIComponent(prId)}`
};

const To_Timestamp = (value) => (value ? new Date(value).getTime() || 0 : 0);

export function Resolve_Host(repoUrl = "") {
  try {
    const parsed = new URL(repoUrl.startsWith("http") ? repoUrl : `https://${repoUrl}`);
    return parsed.host || "github.com";
  } catch {
    return "github.com";
  }
}

async function Request_Json(targetUrl, options = {}) {
  const { headers = {}, timeoutMs = Request_Timeout_Ms, Hermes = null, Hades = null, Morpheus = null, repoUrl = "" } = options;
  const cached = Read_Cached_Payload(targetUrl);
  if (cached) {
    return { ok: true, status: 200, data: cached, cached: true };
  }

  const slot = await Acquire_Request_Slot(targetUrl);
  if (!slot.allowed) {
    return { ok: false, status: 0, data: null, reason: slot.reason };
  }

  try {
    const hermes = Require_Hermes(Hermes, Hades);
    const session = isLoopbackHost(targetUrl) ? null : Read_Host_Session(targetUrl, hermes);
    const isCookieReady = Boolean(session?.cookieJar?.size > 0);
    const sendOnce = async (activeSession) => {
      const reqHeaders = activeSession?.cookieJar?.size > 0
        ? Build_Request_Headers({ Accept: "application/json", ...headers }, activeSession)
        : { Accept: "application/json", ...headers };
      const reqOpts = { headers: reqHeaders, timeout: timeoutMs, buffer: false, retries: 0 };
      if (activeSession?.cookieJar?.size > 0) reqOpts.cookieJar = activeSession.cookieJar;
      return hermes.request(targetUrl, reqOpts);
    };

    let res = await sendOnce(isCookieReady ? session : null);
    let status = Number(res?.status) || 0;
    const isWafBlocked = (!res?.success || status < 200 || status >= 300) && isWafChallenge(status, res?.body, res?.headers);
    if (isWafBlocked && Morpheus?.withPage && !isLoopbackHost(targetUrl)) {
      let originUrl = targetUrl;
      try {
        originUrl = repoUrl ? repoUrl.replace(/\.git$/i, "") : new URL(targetUrl).origin;
      } catch {}
      const solved = await Solve_Waf_Session({ targetUrl: originUrl, Hermes: hermes, Morpheus, Hades });
      if (solved.ok && solved.session?.cookieJar) {
        res = await sendOnce(solved.session);
        status = Number(res?.status) || 0;
      }
    }

    Note_Request_Outcome(targetUrl, res?.status || 0, res?.headers ? { get: Header_Lookup_Of(res.headers) } : null);
    if (!res?.success || status < 200 || status >= 300) {
      return { ok: false, status, data: null };
    }
    try {
      const data = JSON.parse(res.body);
      Write_Cached_Payload(targetUrl, data);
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
    avatarUrl: raw.author?.avatar_url ?? "",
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
    changedFiles: Array.isArray(raw.files) ? raw.files.length : Number(raw.stats?.total) > 0 ? 1 : 0
  }),
  gitee: (raw) => ({
    sha: raw.sha ?? "",
    title: String(raw.commit?.message ?? "").split("\n")[0].trim(),
    body: String(raw.commit?.message ?? ""),
    author: raw.commit?.author?.name || raw.author?.login || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    committedAt: To_Timestamp(raw.commit?.committer?.date || raw.commit?.author?.date),
    additions: Number(raw.stats?.additions) || 0,
    deletions: Number(raw.stats?.deletions) || 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0
  }),
  gitea: (raw) => ({
    sha: raw.sha ?? "",
    title: String(raw.commit?.message ?? "").split("\n")[0].trim(),
    body: String(raw.commit?.message ?? ""),
    author: raw.commit?.author?.name || raw.author?.login || raw.author?.full_name || "",
    avatarUrl: raw.author?.avatar_url ?? "",
    committedAt: To_Timestamp(raw.commit?.created || raw.created),
    additions: Number(raw.stats?.additions) || 0,
    deletions: Number(raw.stats?.deletions) || 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0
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
    changedFiles: 0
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
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0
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
  gitee: (raw) => ({
    title: raw.title || "",
    author: raw.user?.login || raw.user?.name || "",
    avatarUrl: raw.user?.avatar_url ?? "",
    labels: Normalize_Labels(raw.labels),
    merged: Boolean(raw.merged_at),
    additions: 0,
    deletions: 0,
    changedFiles: 0,
    sourceBranch: raw.head?.ref ?? "",
    targetBranch: raw.base?.ref ?? "",
    merger: raw.merged_by?.login || raw.merged_by?.name || "",
    mergerAvatarUrl: raw.merged_by?.avatar_url ?? "",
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
    additions: 0,
    deletions: 0,
    changedFiles: 0,
    sourceBranch: raw.source_branch ?? raw.head?.ref ?? "",
    targetBranch: raw.target_branch ?? raw.base?.ref ?? "",
    merger: raw.merged_by?.login || raw.merged_by?.name || "",
    mergerAvatarUrl: raw.merged_by?.avatar_url ?? "",
    mergedAt: To_Timestamp(raw.merged_at),
    updatedAt: To_Timestamp(raw.updated_at || raw.created_at),
    state: raw.state || ""
  })
};

const Compare_Shape_Table = {
  github: (raw) => ({
    totalCommits: Number(raw.total_commits) || (Array.isArray(raw.commits) ? raw.commits.length : 0),
    commits: (Array.isArray(raw.commits) ? raw.commits : []).map((item) => ({
      sha: item.sha ?? "",
      title: String(item.commit?.message ?? "").split("\n")[0].trim(),
      author: item.commit?.author?.name || item.author?.login || "",
      avatarUrl: item.author?.avatar_url ?? "",
      committedAt: To_Timestamp(item.commit?.author?.date || item.commit?.committer?.date)
    })),
    additions: Number(raw.stats?.additions) || 0,
    deletions: Number(raw.stats?.deletions) || 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0
  }),
  gitea: (raw) => ({
    totalCommits: Number(raw.total_commits) || (Array.isArray(raw.commits) ? raw.commits.length : 0),
    commits: (Array.isArray(raw.commits) ? raw.commits : []).map((item) => ({
      sha: item.sha ?? "",
      title: String(item.commit?.message ?? "").split("\n")[0].trim(),
      author: item.commit?.author?.name || item.author?.login || "",
      avatarUrl: item.author?.avatar_url ?? "",
      committedAt: To_Timestamp(item.commit?.author?.date || item.commit?.committer?.date)
    })),
    additions: 0,
    deletions: 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0
  }),
  gitee: (raw) => ({
    totalCommits: Number(raw.total_commits) || (Array.isArray(raw.commits) ? raw.commits.length : 0),
    commits: (Array.isArray(raw.commits) ? raw.commits : []).map((item) => ({
      sha: item.sha ?? "",
      title: String(item.commit?.message ?? "").split("\n")[0].trim(),
      author: item.commit?.author?.name || "",
      avatarUrl: "",
      committedAt: To_Timestamp(item.commit?.author?.date)
    })),
    additions: 0,
    deletions: 0,
    changedFiles: Array.isArray(raw.files) ? raw.files.length : 0
  }),
  gitlab: (raw) => ({
    totalCommits: Array.isArray(raw.commits) ? raw.commits.length : 0,
    commits: (Array.isArray(raw.commits) ? raw.commits : []).map((item) => ({
      sha: item.id ?? "",
      title: String(item.title || item.message || "").split("\n")[0].trim(),
      author: item.author_name || "",
      avatarUrl: item.author?.avatar_url ?? "",
      committedAt: To_Timestamp(item.authored_date || item.committed_date)
    })),
    additions: 0,
    deletions: 0,
    changedFiles: Array.isArray(raw.diffs) ? raw.diffs.length : 0
  })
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
  const { provider = "github", repoName = "", url = "", tag = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Release_Endpoint_Builder[provider];
  const shapeOf = Release_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName) {
    return Empty_Release(tag);
  }

  const res = await Request_Json(buildEndpoint(Resolve_Host(url), repoName, tag), { Hermes, Morpheus, Hades, repoUrl: url });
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
  const { provider = "github", repoName = "", url = "", sha = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Commit_Endpoint_Builder[provider];
  const shapeOf = Commit_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName || !sha) {
    return null;
  }

  const res = await Request_Json(buildEndpoint(Resolve_Host(url), repoName, sha), { Hermes, Morpheus, Hades, repoUrl: url });
  if (!res.ok || !res.data || typeof res.data !== "object") {
    Report_Failure(res, Hades, "提交统计");
    return null;
  }

  return shapeOf(res.data);
}

export async function Fetch_Compare_Bundle(options = {}) {
  const { provider = "github", repoName = "", url = "", oldSha = "", newSha = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Compare_Endpoint_Builder[provider];
  const shapeOf = Compare_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName || !oldSha || !newSha) {
    return null;
  }

  const res = await Request_Json(buildEndpoint(Resolve_Host(url), repoName, oldSha, newSha), { Hermes, Morpheus, Hades, repoUrl: url });
  if (!res.ok || !res.data || typeof res.data !== "object") {
    Report_Failure(res, Hades, "提交区间");
    return null;
  }

  return shapeOf(res.data);
}

export async function Fetch_Pull_Metadata(options = {}) {
  const { provider = "github", repoName = "", url = "", prId = "", Hermes = null, Morpheus = null, Hades: HadesInjected = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const buildEndpoint = Pull_Endpoint_Builder[provider];
  const shapeOf = Pull_Shape_Table[provider];
  if (!buildEndpoint || !shapeOf || !repoName || !prId) {
    return null;
  }

  const res = await Request_Json(buildEndpoint(Resolve_Host(url), repoName, prId), { Hermes, Morpheus, Hades, repoUrl: url });
  if (!res.ok || !res.data || typeof res.data !== "object") {
    Report_Failure(res, Hades, "合并请求信息");
    return null;
  }

  return shapeOf(res.data);
}

export default {
  Resolve_Host,
  Normalize_Assets,
  Fetch_Release_Enrichment,
  Fetch_Commit_Stats,
  Fetch_Compare_Bundle,
  Fetch_Pull_Metadata
};
