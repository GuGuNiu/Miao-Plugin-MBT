import fs from "node:fs";
import path from "node:path";
import { Silent_Hades } from "./Hades.js";

const Plat_Pat = /(?:github\.com|gitee\.com|gitcode\.com|codeberg\.org|gitlab\.com|bitbucket\.org)/i;

const Owner_Repo_Of = (url) => String(url || "").match(/(?:github\.com|gitee\.com|gitcode\.com|codeberg\.org|gitlab\.com|bitbucket\.org)\/([^/]+\/[^/.]+)/i)?.[1]?.replace(/\.git$/i, "") || "";

const Repo_Path_Of = (url) => String(url || "").match(/github\.com\/([^/\s]+\/[^/\s]+?)(?:\.git)?(?:[/?#].*)?$/i)?.[1] || "";

const Platform_Of = (url) => String(url || "").match(/(github|gitee|gitcode|gitea)/i)?.[0]?.toLowerCase() || "unknown";

const Mirror_Join = (prefix, target) => {
  const cleanTarget = String(target || "").trim();
  const cleanPrefix = String(prefix || "").trim().replace(/\/+$/, "");
  return cleanPrefix ? cleanPrefix + "/" + cleanTarget.replace(/^\/+/, "") : cleanTarget;
};

const Mirror_Clone_Url = (prefix, url) => {
  const cleanPrefix = String(prefix || "").replace(/\/+$/, "");
  if (!/github\.com/i.test(url)) return `${cleanPrefix}/${url.replace(/^https?:\/\//, "")}`;
  const repoPath = Repo_Path_Of(url);
  return repoPath ? `${cleanPrefix}/github.com/${repoPath}.git` : url;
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

export { Plat_Pat, Owner_Repo_Of, Repo_Path_Of, Platform_Of, Mirror_Join, Mirror_Clone_Url, Branch_Of_LsRemote, Branch_Probe, UpdateRepoArgs, UpdateRepo, isShallowRepo, isShallowGitDir, Silent_Hades, Is_Group_Manager };
