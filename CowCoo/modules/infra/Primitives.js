import fs from "node:fs";
import path from "node:path";
import { Unseal_List, Unseal_Text } from "./Calypso.js";
import { Silent_Hades } from "./Hades.js";

const Esc_Host = (host) => String(host).replace(/\./g, "\\.");
const Git_Host_List = Unseal_List([
  ["NJM6BB6o", "YryLjePn"],
  ["as2NLqU0", "95JJrOM"],
  ["jinIB5Ssq", "uVCWfUatA"],
  ["33hXI760fx", "zMqb8EZY0"],
  ["zWoJAe-P", "UKCTTpE5"],
  ["J4CSrwQOTF", "p8OrxbOMOC"]
]);
const Git_Host_Group = Git_Host_List.map(Esc_Host).join("|");
const Gh_Host_Name = Git_Host_List[0];
const Gh_Host_Esc = Esc_Host(Gh_Host_Name);

const Plat_Pat = new RegExp(`(?:${Git_Host_Group})`, "i");
const Owner_Repo_Pat = new RegExp(`(?:${Git_Host_Group})\\/([^/]+\\/[^/.]+)`, "i");
const Repo_Path_Pat = new RegExp(`${Gh_Host_Esc}\\/([^/\\s]+\\/[^/\\s]+?)(?:\\.git)?(?:[/?#].*)?$`, "i");
const Gh_Host_Pat = new RegExp(Gh_Host_Esc, "i");
const Git_Platform_Stems = Unseal_List([
  ["KY4t_2", "5C1AA"],
  ["Ko1W_", "NeJLQ"],
  ["K4y3X-", "FWq1MN"],
  ["LIvHM", "bPnxw"]
]);
const Git_Platform_Pat = new RegExp(`(${Git_Platform_Stems.join("|")})`, "i");

const Owner_Repo_Of = (url) => String(url || "").match(Owner_Repo_Pat)?.[1]?.replace(/\.git$/i, "") || "";

const Repo_Path_Of = (url) => String(url || "").match(Repo_Path_Pat)?.[1] || "";

const Platform_Of = (url) => String(url || "").match(Git_Platform_Pat)?.[0]?.toLowerCase() || "unknown";

const Mirror_Prefix_Pat = /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/;
const Win_Reserved_Name_Pat = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i;

const isSafeRelPath = (relPath) => {
  if (typeof relPath !== "string" || !relPath) return false;
  if (/[\x00-\x1f\\:]/.test(relPath) || relPath.startsWith("/")) return false;
  const parts = relPath.split("/");
  for (const part of parts) {
    if (!part || part === "." || part === ".." || part.toLowerCase() === ".git") return false;
    if (Win_Reserved_Name_Pat.test(part)) return false;
  }
  return true;
};

const Safe_Join = (rootDir, relPath) => {
  if (typeof rootDir !== "string" || !rootDir.trim() || !isSafeRelPath(relPath)) return null;
  const base = path.resolve(rootDir);
  const target = path.resolve(base, relPath);
  const prefix = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
  if (process.platform === "win32") {
    return target.toLowerCase().startsWith(prefix.toLowerCase()) ? target : null;
  }
  return target.startsWith(prefix) ? target : null;
};

const Safe_Folder_Name = (rawName, fallback = "") => {
  const cleaned = String(rawName || "").trim();
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(cleaned)) return fallback;
  if (cleaned === "." || cleaned === ".." || cleaned.toLowerCase() === ".git" || Win_Reserved_Name_Pat.test(cleaned)) return fallback;
  return cleaned;
};

const Mirror_Join = (prefix, target) => {
  const cleanTarget = String(target || "").trim();
  const cleanPrefix = String(prefix || "").trim().replace(/\/+$/, "");
  return cleanPrefix ? cleanPrefix + "/" + cleanTarget.replace(/^\/+/, "") : cleanTarget;
};

const Mirror_Clone_Url = (prefix, url) => {
  const cleanPrefix = String(prefix || "").trim().replace(/\/+$/, "");
  if (cleanPrefix && !Mirror_Prefix_Pat.test(cleanPrefix)) throw new Error("镜像前缀格式不支持");
  const cleanUrl = String(url || "").trim();
  if (!cleanPrefix) return cleanUrl;
  if (!Gh_Host_Pat.test(cleanUrl)) return `${cleanPrefix}/${cleanUrl.replace(/^https?:\/\//, "")}`;
  const repoPath = Repo_Path_Of(cleanUrl);
  return repoPath ? `${cleanPrefix}/${Gh_Host_Name}/${repoPath}.git` : cleanUrl;
};

const Branch_Of_LsRemote = (stdout) => String(stdout || "").match(/ref:\s+refs\/heads\/([^\s]+)/)?.[1] || null;

const Branch_Probe = (pipeControl, cwd, { timeoutMs = 15000, fallback = "main" } = {}) => {
  return async (url) => {
    try {
      const Rst = await pipeControl("git", ["ls-remote", "--symref", url, "HEAD"], { cwd, caDisabled: true }, timeoutMs);
      return Branch_Of_LsRemote(Rst.stdout || Rst.stderr || "") || fallback;
    } catch {
      return fallback;
    }
  };
};

const isShallowGitDir = (gitDir) => fs.existsSync(path.join(String(gitDir || ""), "shallow"));
const isShallowRepo = (cwd) => isShallowGitDir(path.join(String(cwd || ""), ".git"));

const UpdateRepoArgs = (isShallow = false) => {
  const fetchArgs = isShallow ? ["fetch", "--depth=1", "origin"] : ["fetch", "origin"];
  return [["pull", "--ff-only"], fetchArgs, ["reset", "--hard", "FETCH_HEAD"]];
};

const UpdateRepo = async (pipeControl, cwd, { timeoutMs = 300000, signal = undefined, isShallow = undefined } = {}) => {
  const shallow = isShallow === undefined ? isShallowRepo(cwd) : isShallow;
  const [pullArgs, fetchArgs, resetArgs] = UpdateRepoArgs(shallow);
  const opts = signal === undefined ? { cwd } : { cwd, signal };
  try {
    await pipeControl("git", pullArgs, opts, timeoutMs);
    return "ff";
  } catch {
    await pipeControl("git", fetchArgs, opts, timeoutMs);
    await pipeControl("git", resetArgs, opts, timeoutMs);
    return "reset";
  }
};

const Is_Group_Role = (value) => {
  const role = String(value ?? "").trim().toLowerCase();
  return role === "owner" || role === "admin";
};

const Is_Group_Manager = (e) => {
  if (!e) return false;
  if (e.isMaster === true) return true;
  if (e.isPrivate === true) return false;
  return Boolean(
    e.isOwner === true ||
      e.isAdmin === true ||
      e.member?.is_owner === true ||
      e.member?.is_admin === true ||
      e.sender?.is_owner === true ||
      e.sender?.is_admin === true ||
      Is_Group_Role(e.sender?.role) ||
      Is_Group_Role(e.member?.role)
  );
};

export { Plat_Pat, Mirror_Prefix_Pat, Owner_Repo_Of, Repo_Path_Of, Platform_Of, isSafeRelPath, Safe_Join, Safe_Folder_Name, Mirror_Join, Mirror_Clone_Url, Branch_Of_LsRemote, Branch_Probe, UpdateRepoArgs, UpdateRepo, isShallowRepo, isShallowGitDir, Silent_Hades, Is_Group_Manager };
