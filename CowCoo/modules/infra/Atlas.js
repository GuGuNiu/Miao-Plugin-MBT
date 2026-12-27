import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { Unseal_Text } from "./Calypso.js";
import { Owner_Repo_Of, Platform_Of, isSafeRelPath, Safe_Join } from "./Primitives.js";
import { Resolve_Hades } from "./Hades.js";

const Atlas_Symbol = Symbol.for("Yz.CowCoo.MBT.Atlas.1");
const Gh_Api_Repos_Base = Unseal_Text(["WP_Uq6p00f_c_l", "qR7QWpbz6-e9_b", "TFoRpqJMqIlOSw"]);
const Gh_Web_Base = Unseal_Text(["RuE7wWiNQL", "66snvAIsbc", "z9XS_jtq"]);
const Git_Meta_Timeout_Ms = 120000;
const Tree_Max_Body_Bytes = 1024 * 1024;
const Done_Debounce_Ms = 2000;

const BlobSha = (bytes) => crypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

const ParseLsTree = (stdout) =>
  String(stdout || "")
    .split("\n")
    .map((line) => line.match(/^([0-9]{6})\s+blob\s+([0-9a-f]{40})\t(.+)$/))
    .filter((m) => m && isSafeRelPath(m[3]))
    .map((m) => ({ path: m[3], sha: m[2], size: null }));

const entriesOf = (tree) =>
  (Array.isArray(tree) ? tree : [])
    .filter((N) => N?.type === "blob" && isSafeRelPath(N.path))
    .map((N) => ({ path: N.path, sha: N.sha, size: typeof N.size === "number" ? N.size : null }));

const NewLedger = (Url, branch, source, entries) => ({ url: String(Url), branch, source, updatedAt: Date.now(), entries, done: {} });

const Default_Key_Of = (Url) => crypto.createHash("md5").update(String(Url)).digest("hex").substring(0, 8);
const Default_Pending_Suffix = ".pending";

function Diff(oldManifest, newManifest) {
  const OldIdx = new Map((oldManifest?.entries ?? []).map((E) => [E.path, E]));
  const NewIdx = new Map((newManifest?.entries ?? []).map((E) => [E.path, E]));
  const added = [];
  const changed = [];
  for (const [P, E] of NewIdx) {
    const Old = OldIdx.get(P);
    if (!Old) added.push(E);
    else if (Old.sha !== E.sha) changed.push(E);
  }
  const removed = [...OldIdx.keys()].filter((P) => !NewIdx.has(P));
  return { added, changed, removed, unchanged: NewIdx.size - added.length - changed.length };
}

export function Atlas(ctx = {}) {
  const { basePath = "", YzPath = "", logger = null, fetcher = null, runner = null, readBytesFn = null, keyOf = Default_Key_Of, manifestNameOf = null, pendingSuffix = Default_Pending_Suffix, fs = { mkdir, writeFile, rename, rm } } = ctx;
  const Hades = Resolve_Hades(ctx, logger);
  const basePathOf = basePath || path.join(YzPath, "resources", "CowCoos", "Communitys");
  const fetchOf = fetcher;
  const runOf = runner || ((Args) => promisify(execFile)("git", Args, { timeout: Git_Meta_Timeout_Ms, windowsHide: true }));
  const readBytesOf = readBytesFn || ((F) => readFile(F));
  const Done_Dirty = new Map();
  const Done_Timer = new Map();
  const Done_Flush_P = new Map();

  const manifestPathOf = (Url) => path.join(basePathOf, manifestNameOf ? manifestNameOf(Url) : `${keyOf(Url)}_deploy_manifest.json`);
  const ownerRepoOf = (Url) => (Platform_Of(Url) === "github" ? Owner_Repo_Of(Url) : "");

  async function FetchManifest(Url, branch = "HEAD") {
    if (typeof fetchOf !== "function") {
      const err = new Error("元数据请求函数未注入");
      err.code = "E_Hermes_Unavailable";
      Hades.E("仓库清单请求功能未装配:", err);
      throw err;
    }
    const Owner_Repo = ownerRepoOf(Url);
    if (Owner_Repo) {
      let failure = null;
      try {
        const TR = await fetchOf(`${Gh_Api_Repos_Base}${Owner_Repo}/git/trees/${branch}?recursive=1`, { max_body_bytes: Tree_Max_Body_Bytes });
        if (TR.ok) {
          const Data = await TR.json();
          if (!Data.truncated && Array.isArray(Data.tree)) return { source: "trees", branch, entries: entriesOf(Data.tree), truncated: false };
          failure = new Error("接口未返回完整清单");
        } else {
          failure = new Error(`接口返回状态 ${TR.status}`);
        }
      } catch (err) {
        failure = err;
      }
    }
    return DegradeManifest(Url, branch);
  }

  async function DegradeManifest(Url, branch = "HEAD") {
    const Owner_Repo = ownerRepoOf(Url);
    if (!Owner_Repo) return { source: "none", branch, entries: [], truncated: true };
    const Work = path.join(os.tmpdir(), "CowCoo_Atlas_Meta", keyOf(Url));
    const CloneArgs = ["clone", "--quiet", "--filter=blob:none", "--depth=1", "--no-checkout", `${Gh_Web_Base}${Owner_Repo}.git`, Work];
    const TreeArgs = ["--git-dir", path.join(Work, ".git"), "ls-tree", "-r", branch];
    try {
      await rm(Work, { recursive: true, force: true });
      await runOf(CloneArgs);
      const stdout = await runOf(TreeArgs);
      return { source: "ls-tree", branch, entries: ParseLsTree(stdout), truncated: false };
    } catch (err) {
      Hades.E(`元数据清单获取失败 [${Owner_Repo}]:`, err);
      return { source: "none", branch, entries: [], truncated: true };
    } finally {
      await rm(Work, { recursive: true, force: true }).catch(() => {});
    }
  }

  async function SaveManifest(Url, ledger) {
    const MP = manifestPathOf(Url);
    const Tmp = `${MP}${pendingSuffix}`;
    try {
      await fs.mkdir(basePathOf, { recursive: true });
      await fs.writeFile(Tmp, JSON.stringify(ledger), "utf8");
      await fs.rename(Tmp, MP);
      return MP;
    } catch (err) {
      await fs.rm(Tmp, { force: true }).catch(() => {});
      Hades.E(`部署账本写入失败 [${MP}]:`, err);
      return null;
    }
  }

  async function LoadManifest(Url) {
    try {
      return JSON.parse(await readFile(manifestPathOf(Url), "utf8"));
    } catch {
      return null;
    }
  }

  async function MarkDone(Url, entry) {
    let Dirty = Done_Dirty.get(Url);
    if (!Dirty) {
      Dirty = new Map();
      Done_Dirty.set(Url, Dirty);
    }
    Dirty.set(entry.path, entry.sha);
    if (!Done_Timer.has(Url)) {
      const Timer = setTimeout(() => { Done_Timer.delete(Url); FlushDone(Url).catch(() => {}); }, Done_Debounce_Ms);
      Timer.unref?.();
      Done_Timer.set(Url, Timer);
    }
  }

  async function FlushDone(Url) {
    const Flush_P = Done_Flush_P.get(Url);
    if (Flush_P) return Flush_P;
    const Timer = Done_Timer.get(Url);
    if (Timer) {
      clearTimeout(Timer);
      Done_Timer.delete(Url);
    }
    const Dirty = Done_Dirty.get(Url);
    if (!Dirty || Dirty.size === 0) return null;
    Done_Dirty.delete(Url);
    const Job = (async () => {
      const Ld = (await LoadManifest(Url)) || NewLedger(Url, "", "unknown", []);
      Ld.done = { ...(Ld.done ?? {}), ...Object.fromEntries(Dirty) };
      Ld.updatedAt = Date.now();
      await SaveManifest(Url, Ld);
      Done_Flush_P.delete(Url);
    })();
    Done_Flush_P.set(Url, Job);
    return Job;
  }

  async function CancelDone(Url) {
    const Timer = Done_Timer.get(Url);
    if (Timer) {
      clearTimeout(Timer);
      Done_Timer.delete(Url);
    }
    const Flush_P = Done_Flush_P.get(Url);
    if (Flush_P) await Flush_P.catch(() => {});
  }

  async function PlanResume(Url, manifest, workRoot) {
    const Ld = await LoadManifest(Url);
    const Done = { ...Ld?.done };
    const pending = [];
    let doneCount = 0;
    let doneChanged = false;
    for (const E of manifest?.entries ?? []) {
      const Abs = Safe_Join(workRoot, E?.path);
      if (!Abs) continue;
      try {
        if (BlobSha(await readBytesOf(Abs)) === E.sha) {
          if (Done[E.path] !== E.sha) doneChanged = true;
          Done[E.path] = E.sha;
          doneCount++;
          continue;
        }
      } catch {}
      if (Object.prototype.hasOwnProperty.call(Done, E.path)) {
        delete Done[E.path];
        doneChanged = true;
      }
      pending.push(E);
    }
    if (Ld && (doneChanged || Object.keys(Done).length !== Object.keys(Ld.done ?? {}).length)) await SaveManifest(Url, { ...Ld, done: Done });
    return { pending, doneCount, total: (manifest?.entries ?? []).length };
  }

  async function CanResume(Url, workRoot) {
    const Ld = await LoadManifest(Url);
    if (Ld?.url !== String(Url) || !Array.isArray(Ld.entries) || Ld.entries.length === 0) return false;
    try {
      const Plan = await PlanResume(Url, Ld, workRoot);
      return Plan.pending.length > 0;
    } catch {
      return false;
    }
  }

  const AtlasSource = {
    FetchManifest,
    DegradeManifest,
    SaveManifest,
    LoadManifest,
    MarkDone,
    FlushDone,
    CancelDone,
    PlanResume,
    CanResume,
    Diff,
    BlobSha,
    ParseLsTree,
    NewLedger,
    manifestPath: manifestPathOf,
    basePath: basePathOf
  };
  return AtlasSource;
}

export { Atlas_Symbol };
export default Atlas;
