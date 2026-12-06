import path from "node:path";
import fs from "node:fs";
import { Unseal_List, Unseal_Text } from "../infra/Calypso.js";

const Gh_Host_Name = Unseal_Text(["NJM6BB6o", "YryLjePn"]);
const Gh_Origin_Prefix = Unseal_Text(["RuE7wWiNQL", "66snvAIsbc", "z9XS_jtq"]);

const Host_Provider_Table = [
  { provider: "github", host: Gh_Host_Name },
  { provider: "gitee", host: Unseal_Text(["as2NLqU0", "95JJrOM"]) },
  { provider: "gitcode", host: Unseal_Text(["jinIB5Ssq", "uVCWfUatA"]) },
  { provider: "gitlab", host: Unseal_Text(["zWoJAe-P", "UKCTTpE5"]) },
  { provider: "cnb", host: Unseal_Text(["8VY3W4t", "J1zCAOg"]) },
  { provider: "gitea", host: Unseal_Text(["DKsReMxP", "VX9sLo0"]) },
  { provider: "gitea", host: Unseal_Text(["33hXI760fx", "zMqb8EZY0"]) },
  { provider: "gitea", host: Unseal_Text(["Hrl1VPyY", "Rzpp81I"]) }
];

const Host_Hint_List = Unseal_List([
  ["M5R1dO", "F407Y"],
  ["NJPO8", "nMp1Q"],
  ["NZK1NI", "b-FNJj"]
]);

const Host_Hint_Table = [
  { provider: "gitlab", hint: new RegExp(Host_Hint_List[0], "i") },
  { provider: "gitea", hint: new RegExp(`(?:${Host_Hint_List.slice(1).join("|")})`, "i") }
];

function Read_Host(url = "") {
  return String(url || "")
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^[^@/]+@/, "")
    .replace(/^([^/]+):(?!\d)/, "$1/")
    .split("/")[0]
    .toLowerCase();
}

export function Detect_Provider(url = "") {
  const host = Read_Host(url);
  if (!host.includes(".")) return "generic";
  const matched = Host_Provider_Table.find((entry) => host === entry.host || host.endsWith(`.${entry.host}`));
  if (matched) return matched.provider;
  const hinted = Host_Hint_Table.find((entry) => entry.hint.test(host));
  return hinted ? hinted.provider : "generic";
}

export function Extract_Repo_Name(url = "") {
  const cleaned = String(url || "")
    .trim()
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  try {
    const parsed = new URL(cleaned.startsWith("http") ? cleaned : `https://${cleaned}`);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length >= 2) {
      return `${segments[segments.length - 2]}/${segments[segments.length - 1]}`;
    }
    return segments[0] || "unknown/repo";
  } catch {
    const parts = cleaned.split("/").filter(Boolean);
    return parts.slice(-2).join("/") || cleaned;
  }
}

const Prefix_Origin_Map = {
  github: Gh_Origin_Prefix.replace(/\/+$/, ""),
  gh: Gh_Origin_Prefix.replace(/\/+$/, ""),
  gitee: Unseal_Text(["c9QDRG3Oh", "pM6V0-_bL", "vMtr2QCQ"]),
  gt: Unseal_Text(["c9QDRG3Oh", "pM6V0-_bL", "vMtr2QCQ"]),
  gitcode: Unseal_Text(["qQ5xGMCiZF4N", "RSFVgklAg-8d", "Ipt6SUDY9g"]),
  gc: Unseal_Text(["qQ5xGMCiZF4N", "RSFVgklAg-8d", "Ipt6SUDY9g"]),
  gitlab: Unseal_Text(["1nFl9MLxu", "A8C44miA3", "VJdz9iZoI"]),
  gl: Unseal_Text(["1nFl9MLxu", "A8C44miA3", "VJdz9iZoI"]),
  cnb: Unseal_Text(["-l35PLNb", "KCGaqWBP", "2_zF-JZj"]),
  gitea: Unseal_Text(["FbIl76ZDc", "4oM1LRE31", "Nr13IEgw"]),
  codeberg: Unseal_Text(["6E9KzQKRzQ", "d9ruNOa9jP", "xEUHo-TxWQ"])
};

const Markdown_Link_Reg = /^\[[^\]]*]\(([^)]+)\)$/;
const Edge_Wrap_Reg = /^[<(\[{\s"'“‘「『【《]+|[>)\]}\s"'”’」』】》，。；！？、.,;!?]+$/g;
const Scheme_Fix_Reg = /^(https?):\/(?!\/)/i;
const Prefix_Colon_Reg = /^([a-zA-Z0-9.-]+)：(.*)$/;
const Platform_Prefix_Reg = /^([a-zA-Z]+):(?:\/\/)?([a-zA-Z0-9_\-.]+\/[a-zA-Z0-9_\-.]+(?:[/?#].*)?)$/;
const Platform_Slash_Reg = /^([a-zA-Z]+)\/([a-zA-Z0-9_\-.]+\/[a-zA-Z0-9_\-.]+(?:[/?#].*)?)$/;
const Domain_Colon_Reg = /^([a-zA-Z0-9.-]+\.[a-zA-Z]{2,}):([^/\d].*)$/;
const Owner_Repo_Reg = /^[a-zA-Z0-9_\-.]+\/[a-zA-Z0-9_\-.]+$/;
const Ssh_Scheme_Reg = /^ssh:\/\/(?:[^@]+@)?([^/:]+)(?::\d+)?\/(.+)$/i;
const Git_Scheme_Reg = /^git:\/\/([^/]+)\/(.+)$/i;
const Git_Scp_Reg = /^git@([^:]+):(.+)$/i;
const Web_Subpath_Reg = /(?:\/-\/.*|\/(?:tree|blob|raw|src|commits?|releases|tags|pull|pulls|issues|actions|wiki|settings|network|stargazers|compare|archive|graphs)(?:\/.*)?)$/i;

function Clean_Raw_Target(rawInput = "") {
  let text = String(rawInput || "").trim();
  if (!text) return "";
  const mdMatch = Markdown_Link_Reg.exec(text);
  if (mdMatch?.[1]) text = mdMatch[1].trim();
  text = text.replace(Edge_Wrap_Reg, "").trim();
  text = text.replace(Scheme_Fix_Reg, "$1://");
  const fullColonMatch = Prefix_Colon_Reg.exec(text);
  if (fullColonMatch) text = `${fullColonMatch[1]}:${fullColonMatch[2]}`;
  return text.replace(/\/+$/, "");
}

function Strip_Web_Subpath(pathname = "") {
  const cleaned = String(pathname || "").replace(/\/+$/, "");
  const match = Web_Subpath_Reg.exec(cleaned);
  if (!match) return cleaned;
  const prefix = cleaned.slice(0, match.index);
  const segments = prefix.split("/").filter(Boolean);
  return segments.length >= 2 ? prefix : cleaned;
}

const Local_Repo_Root_List = [
  { scope: "plugins", segments: ["plugins"], prefixReg: /^plugins[\\/]/i },
  { scope: "CowCoos", segments: ["resources", "CowCoos"], prefixReg: /^(?:resources[\\/])?CowCoos[\\/]/i }
];

function Read_Git_Config_Url(configPath = "") {
  if (!configPath || !fs.existsSync(configPath)) return null;
  try {
    const content = fs.readFileSync(configPath, "utf-8");
    const originMatch = /\[remote\s+"origin"\](?:\r?\n(?![ \t]*\[)[^\r\n]*)*?\r?\n[ \t]*url\s*=\s*(.+)/i.exec(content);
    if (originMatch?.[1]) return originMatch[1].trim();
    const fallbackMatch = /^\s*url\s*=\s*(.+)/im.exec(content);
    if (fallbackMatch?.[1]) return fallbackMatch[1].trim();
  } catch {}
  return null;
}

function Read_Dir_Git_Url(dirPath = "") {
  if (!dirPath) return null;
  return Read_Git_Config_Url(path.join(dirPath, ".git", "config"));
}

export function Resolve_Local_Plugin_Url(pluginName = "", yzPath = "") {
  if (!pluginName || !yzPath) return null;
  const rawName = String(pluginName).trim();
  if (!rawName) return null;

  for (const rootSpec of Local_Repo_Root_List) {
    const cleanName = rawName.replace(rootSpec.prefixReg, "").trim();
    if (!cleanName) continue;
    const rootDir = path.join(yzPath, ...rootSpec.segments);
    const directUrl = Read_Dir_Git_Url(path.join(rootDir, cleanName));
    if (directUrl) return directUrl;
    if (!fs.existsSync(rootDir)) continue;
    try {
      const lowerName = cleanName.toLowerCase();
      const matchedDir = fs
        .readdirSync(rootDir, { withFileTypes: true })
        .find((entry) => (entry.isDirectory() || entry.isSymbolicLink()) && entry.name.toLowerCase() === lowerName);
      if (matchedDir) {
        const matchedUrl = Read_Dir_Git_Url(path.join(rootDir, matchedDir.name));
        if (matchedUrl) return matchedUrl;
      }
    } catch {}
  }
  return null;
}

export function Scan_Local_Repos(yzPath = "") {
  if (!yzPath) return [];
  const results = [];
  const seenUrlSet = new Set();

  for (const rootSpec of Local_Repo_Root_List) {
    const rootDir = path.join(yzPath, ...rootSpec.segments);
    if (!fs.existsSync(rootDir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(rootDir, { withFileTypes: true });
    } catch {
      continue;
    }
    const sortedEntries = entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of sortedEntries) {
      const rawUrl = Read_Dir_Git_Url(path.join(rootDir, entry.name));
      if (!rawUrl) continue;
      const parsed = Normalize_Url(rawUrl);
      if (!parsed.ok) continue;
      const dedupeKey = parsed.url.toLowerCase();
      if (seenUrlSet.has(dedupeKey)) continue;
      seenUrlSet.add(dedupeKey);
      results.push({
        scope: rootSpec.scope,
        dirName: entry.name,
        rawUrl,
        ...parsed
      });
    }
  }

  return results;
}

export function Normalize_Url(rawInput = "", options = {}) {
  const { yzPath = "" } = options;
  let text = Clean_Raw_Target(rawInput);
  if (!text) return { ok: false, url: "", provider: "generic", repoName: "" };

  const prefixMatch = Platform_Prefix_Reg.exec(text);
  const slashMatch = !prefixMatch && !text.includes("://") && !text.includes("@") ? Platform_Slash_Reg.exec(text) : null;
  const platformMatch = prefixMatch || slashMatch;
  if (platformMatch && Object.hasOwn(Prefix_Origin_Map, platformMatch[1].toLowerCase())) {
    text = `${Prefix_Origin_Map[platformMatch[1].toLowerCase()]}/${platformMatch[2]}`;
  } else if (!text.includes("://") && !text.includes("@")) {
    const domainColonMatch = Domain_Colon_Reg.exec(text);
    if (domainColonMatch) {
      text = `https://${domainColonMatch[1]}/${domainColonMatch[2]}`;
    } else if (Owner_Repo_Reg.test(text)) {
      text = `${Gh_Origin_Prefix}${text}.git`;
    } else if (/^[a-zA-Z0-9_\-.]+\/[a-zA-Z0-9_\-.]+\//.test(text) && !text.split("/")[0].includes(".")) {
      const bareSegments = text.split("/").filter(Boolean);
      const strippedBare = Strip_Web_Subpath(`/${bareSegments.join("/")}`).replace(/^\/+/, "");
      if (Owner_Repo_Reg.test(strippedBare)) {
        text = `${Gh_Origin_Prefix}${strippedBare}.git`;
      }
    } else {
      const localResolved = Resolve_Local_Plugin_Url(text, yzPath);
      if (localResolved) text = localResolved;
    }
  }

  const sshSchemeMatch = Ssh_Scheme_Reg.exec(text);
  if (sshSchemeMatch) {
    text = `https://${sshSchemeMatch[1]}/${sshSchemeMatch[2]}`;
  } else {
    const gitSchemeMatch = Git_Scheme_Reg.exec(text);
    if (gitSchemeMatch) {
      text = `https://${gitSchemeMatch[1]}/${gitSchemeMatch[2]}`;
    } else {
      const scpMatch = Git_Scp_Reg.exec(text);
      if (scpMatch) text = `https://${scpMatch[1]}/${scpMatch[2]}`;
    }
  }

  if (!text.startsWith("http://") && !text.startsWith("https://")) {
    text = `https://${text}`;
  }

  let parsedUrl = null;
  try {
    parsedUrl = new URL(text);
  } catch {
    parsedUrl = null;
  }
  if (!parsedUrl || !parsedUrl.hostname.includes(".")) {
    return { ok: false, url: "", provider: "generic", repoName: "" };
  }

  parsedUrl.search = "";
  parsedUrl.hash = "";
  parsedUrl.pathname = Strip_Web_Subpath(parsedUrl.pathname);

  let finalUrl = parsedUrl.toString().replace(/\/+$/, "");
  if (!finalUrl.endsWith(".git")) {
    finalUrl = `${finalUrl}.git`;
  }

  const segmentList = parsedUrl.pathname.split("/").filter(Boolean);
  if (segmentList.length < 2) {
    return { ok: false, url: "", provider: "generic", repoName: "" };
  }

  const provider = Detect_Provider(finalUrl);
  const repoName = Extract_Repo_Name(finalUrl);

  return { ok: true, url: finalUrl, provider, repoName };
}

export default {
  Detect_Provider,
  Extract_Repo_Name,
  Resolve_Local_Plugin_Url,
  Scan_Local_Repos,
  Normalize_Url
};
