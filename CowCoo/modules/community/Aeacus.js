import path from "node:path";
import { stat } from "node:fs/promises";

const Aeacus_Symbol = Symbol.for("Yz.CowCoo.MBT.Aeacus.1");

export function Aeacus(ctx = {}) {
  const { Ananke = null, YzPath = "", basePath = "", readDir = null, loadConfig = null, statFn = null, obliterate = null } = ctx;
  const basePathOf = basePath || path.join(YzPath, "resources", "CowCoos", "Communitys");
  const readDirOf = readDir || ((dir) => Ananke.readDir(dir));
  const loadConfigOf = loadConfig || (async () => Ananke.HydrateJson(path.join(basePathOf, "Config.json"), {}));
  const statFnOf = statFn || stat;
  const obliterateOf = obliterate || ((target) => Ananke.obliterate(target));
  const unregisteredIndex = new Map();

  const kindOf = async (target) => {
    try {
      const St = await statFnOf(target);
      return St.isDirectory() ? "dir" : "file";
    } catch {
      return "";
    }
  };
  const existsOf = async (target) => (await kindOf(target)) !== "";

  async function reconcile() {
    let registry = {};
    try {
      registry = (await loadConfigOf()) || {};
    } catch {
      registry = {};
    }
    let entries = [];
    try {
      entries = await readDirOf(basePathOf);
    } catch {
      entries = [];
    }
    const refs = new Set(["Config.json"]);
    const incomplete = [];
    for (const [alias, info] of Object.entries(registry)) {
      const folder = info?.folderName || "";
      if (!folder) {
        incomplete.push({ alias, folderName: "", deployMode: info?.deployMode || "unknown", missing: ["folderName"] });
        continue;
      }
      refs.add(folder);
      refs.add(`${folder}.git`);
      refs.add(`${folder}_manifest.json`);
      refs.add(`${folder}_deploy_manifest.json`);
      if (info.deployMode === "direct") {
        if (!(await existsOf(path.join(basePathOf, `${folder}.git`)))) {
          incomplete.push({ alias, folderName: folder, deployMode: "direct", missing: ["gitDir"] });
        }
      } else if (info.deployMode === "batch") {
        if (!(await existsOf(path.join(basePathOf, `${folder}_deploy_manifest.json`)))) {
          incomplete.push({ alias, folderName: folder, deployMode: "batch", missing: ["deployManifest"] });
        }
      } else if (!(await existsOf(path.join(basePathOf, folder)))) {
        incomplete.push({ alias, folderName: folder, deployMode: info.deployMode || "clone", missing: ["repoDir"] });
      }
    }
    const unregistered = entries
      .filter((entry) => !refs.has(entry.name))
      .map((entry) => ({ name: entry.name, kind: entry.isDirectory() ? "dir" : "file", path: path.join(basePathOf, entry.name) }));
    unregisteredIndex.clear();
    for (const item of unregistered) unregisteredIndex.set(path.resolve(item.path), item);
    const regCount = Object.keys(registry).length;
    return { registered: regCount, scanned: entries.length, unregistered, incomplete };
  }

  async function liquidate(targets = []) {
    const removed = [];
    const skipped = [];
    for (const raw of Array.isArray(targets) ? targets : [targets]) {
      const target = path.resolve(String(raw));
      const rel = path.relative(basePathOf, target);
      if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
        skipped.push({ path: target, reason: "outside-base" });
        continue;
      }
      if (!unregisteredIndex.has(target)) {
        skipped.push({ path: target, reason: "not-adjudicated-unregistered" });
        continue;
      }
      try {
        await obliterateOf(target);
        unregisteredIndex.delete(target);
        removed.push(target);
      } catch (err) {
        skipped.push({ path: target, reason: err?.message || "没能删掉" });
      }
    }
    return { removed, skipped };
  }

  const AeacusSource = { reconcile, liquidate, basePath: basePathOf };
  return AeacusSource;
}

export { Aeacus_Symbol };
export default Aeacus;
