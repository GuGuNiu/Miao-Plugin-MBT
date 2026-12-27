import { Unseal_Text } from "../infra/Calypso.js";
import { Resolve_Hades } from "../infra/Hades.js";

const Badge_Timeout_Ms = 6000;
const Max_Badge_Bytes = 64 * 1024;
const Cnb_Origin_Prefix = Unseal_Text(["A6TKj0jzR", "kH0kvu4xJ", "16OORwow"]);
const Gitlab_Host_Name = Unseal_Text(["zWoJAe-P", "UKCTTpE5"]);

const Badge_Endpoint_Builder = {
  cnb: (host, repoName, branch) => `${Cnb_Origin_Prefix}${repoName}/-/badge/git/${encodeURIComponent(branch || "latest")}/ci/status/push`,
  gitlab: (host, repoName, branch) => `https://${host}/${repoName}/badges/${encodeURIComponent(branch || "main")}/pipeline.svg`
};

const Gitea_Status_Builder = (host, repoName, ref) => `https://${host}/api/v1/repos/${repoName}/commits/${encodeURIComponent(ref)}/status`;

function Extract_Svg_Text(svgText = "") {
  return [...String(svgText || "").matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
    .map((matched) => matched[1].replace(/<[^>]+>/g, "").trim())
    .filter(Boolean);
}

export function Parse_Badge_Svg(svgText = "") {
  const labels = Extract_Svg_Text(svgText);
  const haystack = (labels.join(" ") || String(svgText || "")).toLowerCase();
  const label = labels.length >= 2 ? labels[labels.length - 1] : labels[0] ?? "";

  if (/passing|passed|success|succeeded/.test(haystack)) {
    return { status: "passing", text: label || "passing", isPassing: true, isFailing: false };
  }
  if (/failing|failed|failure|canceled|cancelled/.test(haystack)) {
    return { status: "failing", text: label || "failing", isPassing: false, isFailing: true };
  }
  if (/running|pending|in_progress|created|waiting/.test(haystack)) {
    return { status: "running", text: label || "running", isPassing: false, isFailing: false };
  }
  return { status: "unknown", text: "", isPassing: false, isFailing: false };
}

export async function Fetch_Workflow_Badge(badgeUrl = "", options = {}) {
  const { timeoutMs = Badge_Timeout_Ms, Hermes = null, Hades: HadesInjected = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  const unknown = { status: "unknown", text: "", isPassing: false, isFailing: false };
  if (!badgeUrl || !Hermes?.request || signal?.aborted) return unknown;
  try {
    const reqOpts = {
      headers: { Accept: "image/svg+xml,text/plain,*/*" },
      timeout: timeoutMs,
      buffer: false,
      max_body_bytes: Max_Badge_Bytes,
      retries: 0
    };
    if (signal) reqOpts.signal = signal;
    const res = await Hermes.request(badgeUrl, reqOpts);
    if (res?.success && res.status >= 200 && res.status < 300 && res.body) return Parse_Badge_Svg(String(res.body));
    return unknown;
  } catch (err) {
    Hades?.D?.(`状态徽章拉取失败: ${err?.message ?? err}`);
    return unknown;
  }
}

function Resolve_Host(repoUrl = "") {
  try {
    return new URL(repoUrl.startsWith("http") ? repoUrl : `https://${repoUrl}`).host || Gitlab_Host_Name;
  } catch {
    return Gitlab_Host_Name;
  }
}

const Status_Word_Map = {
  success: { status: "passing", isPassing: true, isFailing: false },
  passed: { status: "passing", isPassing: true, isFailing: false },
  failure: { status: "failing", isPassing: false, isFailing: true },
  failed: { status: "failing", isPassing: false, isFailing: true },
  error: { status: "failing", isPassing: false, isFailing: true },
  pending: { status: "running", isPassing: false, isFailing: false },
  running: { status: "running", isPassing: false, isFailing: false }
};

function Shape_Gitea_Payload(text) {
  try {
    const payload = JSON.parse(text);
    const word = Status_Word_Map[String(payload?.state ?? "").toLowerCase()];
    if (!word) {
      return null;
    }
    const detail = Array.isArray(payload?.statuses) ? payload.statuses[0]?.description ?? "" : "";
    return { ...word, text: detail };
  } catch {
    return null;
  }
}

async function Fetch_Gitea_Status(targetUrl, options = {}) {
  const { timeoutMs = Badge_Timeout_Ms, Hermes = null, signal = null } = options;
  if (!targetUrl || !Hermes?.request || signal?.aborted) return null;
  try {
    const reqOpts = {
      headers: { Accept: "application/json" },
      timeout: timeoutMs,
      buffer: false,
      max_body_bytes: Max_Badge_Bytes,
      retries: 0
    };
    if (signal) reqOpts.signal = signal;
    const res = await Hermes.request(targetUrl, reqOpts);
    if (res?.success && res.status >= 200 && res.status < 300 && res.body) return Shape_Gitea_Payload(String(res.body));
    return null;
  } catch {
    return null;
  }
}

export async function Fetch_Ci_Badge(options = {}) {
  const { provider = "github", repoName = "", url = "", branch = "", ref = "", Hermes = null, Hades: HadesInjected = null, signal = null } = options;
  const Hades = Resolve_Hades(options, HadesInjected);
  if (!repoName || signal?.aborted) {
    return null;
  }

  const host = Resolve_Host(url);

  if (provider === "gitea") {
    return Fetch_Gitea_Status(Gitea_Status_Builder(host, repoName, ref || branch || "main"), { Hermes, signal });
  }

  const buildEndpoint = Badge_Endpoint_Builder[provider];
  if (!buildEndpoint) {
    return null;
  }

  const badge = await Fetch_Workflow_Badge(buildEndpoint(host, repoName, branch), { Hermes, Hades, signal });
  if (badge.status !== "unknown" || signal?.aborted) {
    return badge.status === "unknown" ? null : badge;
  }

  if (provider === "cnb" && branch) {
    const fallback = await Fetch_Workflow_Badge(buildEndpoint(host, repoName, ""), { Hermes, Hades, signal });
    return fallback.status === "unknown" ? null : fallback;
  }

  return null;
}

export default {
  Parse_Badge_Svg,
  Fetch_Workflow_Badge,
  Fetch_Ci_Badge
};
