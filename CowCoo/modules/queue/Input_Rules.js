import crypto from "node:crypto";
import { Unseal_Text } from "../infra/Calypso.js";
import { Repo_Path_Of, Platform_Of } from "../infra/Primitives.js";

const Gh_Host_Pat = new RegExp(Unseal_Text(["NJM6BB6o", "YryLjePn"]).replace(/\./g, "\\."), "i");

const Safe_Git_Args = /^(-{1,2}[\w-]+(=[\w./:@-]+)?|[\w./:@-]+)$/;
const Allowed_Git_Flags = new Set([
  "--depth", "-b", "--branch", "--single-branch",
  "--shallow-submodules", "--recurse-submodules",
  "--no-tags", "--bare", "--mirror", "--filter"
]);

export function Parse_Input(raw) {
  const tokens = raw.trim().split(/\s+/);
  const url = tokens[0];
  const gitArgs = [];
  let mirrorPrefix = null;

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.startsWith("--mirror=")) {
      mirrorPrefix = tok.slice(9).replace(/\/+$/, "");
    } else if (Safe_Git_Args.test(tok)) {
      if (tok.startsWith("-") && !Allowed_Git_Flags.has(tok) && !Allowed_Git_Flags.has(tok.split("=")[0])) {
        continue;
      }
      gitArgs.push(tok);
    }
  }

  const Is_GitHub = Gh_Host_Pat.test(url) && !/proxy|mirror/i.test(url);
  const Repo_Path = Repo_Path_Of(url);
  const folderName = url
    .replace(/\.git$/, "")
    .replace(/[?#].*$/, "")
    .split("/")
    .pop() || `repo-${crypto.randomBytes(2).toString("hex")}`;
  const platform = Platform_Of(url);

  return { url, gitArgs, mirrorPrefix, Is_GitHub, Repo_Path, folderName, platform };
}

export default { Parse_Input };
