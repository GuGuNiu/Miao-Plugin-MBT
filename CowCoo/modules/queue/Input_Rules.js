import crypto from "node:crypto";
import { Unseal_Text } from "../infra/Calypso.js";
import { Mirror_Prefix_Pat, Repo_Path_Of, Platform_Of, Safe_Folder_Name } from "../infra/Primitives.js";

const Gh_Host_Pat = new RegExp(Unseal_Text(["NJM6BB6o", "YryLjePn"]).replace(/\./g, "\\."), "i");
const Safe_Url_Pat = /^https:\/\/[\w.-]+(:\d+)?(\/[\w./?%&=~:@+,-]*)?$/i;
const Safe_Branch_Pat = /^[\w./:-]+$/;
const Allowed_Bool_Flags = new Set(["--single-branch", "--shallow-submodules", "--no-tags", "--bare", "--mirror"]);
const Allowed_Valued_Pat = /^--(depth|branch|filter)=([\w.:/@-]+)$/;

export function Parse_Input(raw) {
  const tokens = String(raw || "").trim().split(/\s+/).filter(Boolean);
  const rawUrl = tokens[0] || "";
  const url = Safe_Url_Pat.test(rawUrl) && !rawUrl.startsWith("-") ? rawUrl : "";
  const gitArgs = [];
  let mirrorPrefix = null;

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.startsWith("--mirror=")) {
      const candidate = tok.slice(9).replace(/\/+$/, "");
      if (Mirror_Prefix_Pat.test(candidate)) mirrorPrefix = candidate;
      continue;
    }
    if (tok === "--depth") {
      const next = tokens[i + 1];
      if (next && /^\d+$/.test(next)) {
        gitArgs.push(tok, next);
        i++;
      }
      continue;
    }
    if (tok === "-b" || tok === "--branch") {
      const next = tokens[i + 1];
      if (next && !next.startsWith("-") && Safe_Branch_Pat.test(next)) {
        gitArgs.push(tok, next);
        i++;
      }
      continue;
    }
    if (Allowed_Bool_Flags.has(tok) || Allowed_Valued_Pat.test(tok)) {
      gitArgs.push(tok);
    }
  }

  const Is_GitHub = Boolean(url) && Gh_Host_Pat.test(url) && !/proxy|mirror/i.test(url);
  const Repo_Path = Repo_Path_Of(url);
  const rawFolder = url
    .replace(/\.git$/i, "")
    .replace(/[?#].*$/, "")
    .split("/")
    .pop();
  const folderName = Safe_Folder_Name(rawFolder, `repo-${crypto.randomBytes(2).toString("hex")}`);
  const platform = Platform_Of(url);

  return { url, gitArgs, mirrorPrefix, Is_GitHub, Repo_Path, folderName, platform };
}

export default { Parse_Input };
