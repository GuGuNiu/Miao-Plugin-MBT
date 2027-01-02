import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import v8 from "node:v8";

const Source_Exts = new Set([".js", ".mjs", ".cjs"]);
const Default_Esm_Record_Warn = 150;
const Default_Heap_Growth_Warn_Bytes = 128 * 1024 * 1024;
const Import_Spec_Pat = /(?:import|export)\s+(?:[^"'()]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;

const Norm_Path = (filePath) => {
  if (!filePath) return "";
  const resolved = path.resolve(String(filePath)).replace(/\\/g, "/");
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
};

const Resolve_Local_Target = (fromFile, specifier) => {
  if (!specifier || (!specifier.startsWith("./") && !specifier.startsWith("../"))) return null;
  const baseDir = path.dirname(fromFile);
  const rawTarget = path.resolve(baseDir, specifier);
  const candidates = [
    rawTarget,
    `${rawTarget}.js`,
    `${rawTarget}.mjs`,
    `${rawTarget}.cjs`,
    path.join(rawTarget, "index.js"),
    path.join(rawTarget, "index.mjs")
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return Norm_Path(candidate);
      }
    } catch {}
  }
  return null;
};

export function Extract_Static_Edges(source, fromFilePath) {
  const edges = new Set();
  if (!source || !fromFilePath) return edges;
  Import_Spec_Pat.lastIndex = 0;
  let match;
  while ((match = Import_Spec_Pat.exec(source))) {
    const spec = match[1] || match[2] || match[3];
    const resolved = Resolve_Local_Target(fromFilePath, spec);
    if (resolved) edges.add(resolved);
  }
  return edges;
}

const Walk_Module_Files = (dir, out = []) => {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      Walk_Module_Files(full, out);
    } else if (Source_Exts.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
};

const Fingerprint_Of = (filePath) => {
  const stat = fs.statSync(filePath);
  const buf = fs.readFileSync(filePath);
  const sha1 = crypto.createHash("sha1").update(buf).digest("hex");
  return {
    path: filePath,
    normPath: Norm_Path(filePath),
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    sha1,
    shortHash: sha1.slice(0, 12),
    text: buf.toString("utf8")
  };
};

export function Compute_Dirty_Closure(changedFiles, reverseDeps) {
  const dirty = new Set();
  const queue = [];
  for (const file of changedFiles ?? []) {
    const norm = Norm_Path(file);
    if (norm) queue.push(norm);
  }
  while (queue.length > 0) {
    const current = queue.pop();
    if (dirty.has(current)) continue;
    dirty.add(current);
    const parents = reverseDeps?.get?.(current);
    if (!parents) continue;
    for (const parent of parents) {
      const normParent = Norm_Path(parent);
      if (normParent && !dirty.has(normParent)) queue.push(normParent);
    }
  }
  return dirty;
}

export function Purge_Local_Cjs_Cache(dirtyFiles, req) {
  if (!req || !req.cache) return { purged: [] };
  const cache = req.cache;
  const dirtyNorms = new Set([...(dirtyFiles ?? [])].map((item) => Norm_Path(item)).filter(Boolean));
  const purged = [];

  for (const file of dirtyFiles ?? []) {
    let resolved = "";
    try {
      resolved = req.resolve(file);
    } catch {
      resolved = "";
    }
    if (resolved && cache[resolved]) {
      const mod = cache[resolved];
      if (Array.isArray(mod?.parent?.children)) {
        mod.parent.children = mod.parent.children.filter((child) => child !== mod);
      }
      delete cache[resolved];
      purged.push(resolved);
    }
  }

  for (const key of Object.keys(cache)) {
    if (!dirtyNorms.has(Norm_Path(key))) continue;
    const mod = cache[key];
    if (Array.isArray(mod?.parent?.children)) {
      mod.parent.children = mod.parent.children.filter((child) => child !== mod);
    }
    delete cache[key];
    if (!purged.includes(key)) purged.push(key);
  }

  return { purged };
}

export function Build_Dependency_Graph(options = {}) {
  const { modulesRoot = "", manifest = [] } = options;
  const fingerprints = new Map();
  const forwardDeps = new Map();
  const reverseDeps = new Map();
  const entryToModule = new Map();
  const moduleToEntry = new Map();

  const Ensure_Reverse = (depNorm, consumerNorm) => {
    let set = reverseDeps.get(depNorm);
    if (!set) {
      set = new Set();
      reverseDeps.set(depNorm, set);
    }
    set.add(consumerNorm);
  };

  if (modulesRoot && fs.existsSync(modulesRoot)) {
    const files = Walk_Module_Files(modulesRoot);
    for (const filePath of files) {
      try {
        const info = Fingerprint_Of(filePath);
        fingerprints.set(info.normPath, {
          path: info.path,
          normPath: info.normPath,
          mtimeMs: info.mtimeMs,
          size: info.size,
          sha1: info.sha1,
          shortHash: info.shortHash
        });
        const edges = Extract_Static_Edges(info.text, filePath);
        forwardDeps.set(info.normPath, edges);
        for (const dep of edges) {
          Ensure_Reverse(dep, info.normPath);
        }
      } catch {}
    }
  }

  if (modulesRoot && Array.isArray(manifest)) {
    for (const desc of manifest) {
      if (!desc?.name || !desc?.entry) continue;
      const entries = Array.isArray(desc.entry) ? desc.entry : [desc.entry];
      const absEntry = path.resolve(modulesRoot, entries[0]);
      const normEntry = Norm_Path(absEntry);
      entryToModule.set(normEntry, desc.name);
      moduleToEntry.set(desc.name, normEntry);
    }
    for (const desc of manifest) {
      if (!desc?.name || !Array.isArray(desc.deps)) continue;
      const consumerNorm = moduleToEntry.get(desc.name);
      if (!consumerNorm) continue;
      for (const rawDep of desc.deps) {
        if (typeof rawDep !== "string" || rawDep.endsWith("?")) continue;
        const depNorm = moduleToEntry.get(rawDep);
        if (!depNorm || depNorm === consumerNorm) continue;
        let fwd = forwardDeps.get(consumerNorm);
        if (!fwd) {
          fwd = new Set();
          forwardDeps.set(consumerNorm, fwd);
        }
        fwd.add(depNorm);
        Ensure_Reverse(depNorm, consumerNorm);
      }
    }
  }

  return {
    fingerprints,
    forwardDeps,
    reverseDeps,
    entryToModule,
    moduleToEntry
  };
}

export function Create_Hmr_Graph(options = {}) {
  const {
    modulesRoot = "",
    manifest = [],
    esmRecordWarnThreshold = Default_Esm_Record_Warn,
    heapGrowthWarnBytes = Default_Heap_Growth_Warn_Bytes
  } = options;

  let currentRoot = modulesRoot;
  let graph = Build_Dependency_Graph({ modulesRoot: currentRoot, manifest });
  const dirtyHashes = new Map();
  const seenEsmUrls = new Set();
  let esmRecordCount = 0;
  const baselineHeapBytes = v8.getHeapStatistics().used_heap_size;

  const Rescan_Graph = (nextRoot = currentRoot) => {
    if (nextRoot) currentRoot = nextRoot;
    const prevFingerprints = graph.fingerprints;
    const nextGraph = Build_Dependency_Graph({ modulesRoot: currentRoot, manifest });
    const changedFiles = [];

    for (const [normPath, info] of nextGraph.fingerprints) {
      const prev = prevFingerprints.get(normPath);
      if (!prev || prev.mtimeMs !== info.mtimeMs || prev.sha1 !== info.sha1) {
        changedFiles.push(info.path);
      }
    }
    for (const [normPath, prev] of prevFingerprints) {
      if (!nextGraph.fingerprints.has(normPath)) {
        changedFiles.push(prev.path);
      }
    }

    graph = nextGraph;
    return changedFiles;
  };

  const scanChanges = (scanOptions = {}) => {
    const { explicitChangedFiles = null, modulesRoot: nextRoot = null } = scanOptions;
    const detected = Rescan_Graph(nextRoot ?? currentRoot);
    const changedList = Array.isArray(explicitChangedFiles) && explicitChangedFiles.length > 0
      ? explicitChangedFiles.map((item) => (path.isAbsolute(item) ? item : path.resolve(currentRoot, item)))
      : detected;

    const changedNorms = changedList.map((item) => Norm_Path(item)).filter(Boolean);
    const dirtySet = Compute_Dirty_Closure(changedNorms, graph.reverseDeps);

    for (const normPath of dirtySet) {
      const fp = graph.fingerprints.get(normPath);
      if (fp?.shortHash) {
        dirtyHashes.set(normPath, fp.shortHash);
      } else {
        dirtyHashes.set(normPath, crypto.createHash("sha1").update(`${normPath}:${Date.now()}`).digest("hex").slice(0, 12));
      }
    }

    const dirtyModules = new Set();
    const dirtyExtensions = new Set();
    for (const normPath of dirtySet) {
      const modName = graph.entryToModule.get(normPath);
      if (modName) dirtyModules.add(modName);
      if (normPath.endsWith("/extension.js")) {
        const dirName = path.basename(path.dirname(normPath));
        if (dirName) dirtyExtensions.add(`ext:${dirName}`);
      }
    }

    return {
      changedFiles: changedNorms,
      dirtySet,
      dirtyModules,
      dirtyExtensions,
      dirtyHashes: new Map(dirtyHashes)
    };
  };

  const resolveModuleUrl = (resolvedUrl, parentUrl, roots) => {
    if (!parentUrl || !resolvedUrl || !Array.isArray(roots) || roots.length === 0) return null;
    if (!parentUrl.startsWith("file:") || !resolvedUrl.startsWith("file:")) return null;
    let parsed;
    try {
      parsed = new URL(resolvedUrl);
    } catch {
      return null;
    }
    if (parsed.protocol !== "file:") return null;
    let filePath;
    try {
      filePath = fileURLToPath(parsed);
    } catch {
      return null;
    }
    const normTarget = Norm_Path(filePath);
    if (/(?:^|\/)node_modules(?:\/|$)/i.test(normTarget)) return null;
    const normRoots = roots.map((root) => Norm_Path(root)).filter(Boolean);
    if (!normRoots.some((root) => normTarget === root || normTarget.startsWith(`${root}/`))) return null;

    const shortHash = dirtyHashes.get(normTarget);
    if (!shortHash) return null;
    if (parsed.searchParams.get("h") === shortHash) return null;

    parsed.searchParams.delete("v");
    parsed.searchParams.set("h", shortHash);
    const nextHref = parsed.href;
    if (!seenEsmUrls.has(nextHref)) {
      seenEsmUrls.add(nextHref);
      esmRecordCount += 1;
    }
    return nextHref;
  };

  const recordEsmImport = (urlHref) => {
    if (!urlHref || seenEsmUrls.has(urlHref)) return esmRecordCount;
    seenEsmUrls.add(urlHref);
    esmRecordCount += 1;
    return esmRecordCount;
  };

  const purgeDirtyCjs = (dirtySet, req = null) => {
    const reqInstance = req ?? createRequire(import.meta.url);
    return Purge_Local_Cjs_Cache(dirtySet, reqInstance);
  };

  const cleanupDirtyHestia = async (dirtyModules, hotModule, hestia) => {
    const cleaned = [];
    if (!dirtyModules || dirtyModules.size === 0) return cleaned;
    const snap = typeof hotModule?.snapshot === "function" ? hotModule.snapshot() : {};
    for (const modName of dirtyModules) {
      if (typeof hotModule?.terminate === "function" && snap?.[modName]) {
        try {
          await hotModule.terminate(modName);
          cleaned.push(modName);
        } catch {}
      } else if (typeof hestia?.unregister === "function") {
        cleaned.push(modName);
      }
    }
    return cleaned;
  };

  const checkMemoryWatermark = () => {
    const usedHeapBytes = v8.getHeapStatistics().used_heap_size;
    const heapDeltaBytes = usedHeapBytes - baselineHeapBytes;
    const overRecordCap = esmRecordCount > esmRecordWarnThreshold;
    const overHeapCap = heapDeltaBytes > heapGrowthWarnBytes;
    const overThreshold = overRecordCap || overHeapCap;
    const reason = overRecordCap ? "esm_record_limit" : overHeapCap ? "heap_growth_limit" : "";
    return {
      esmRecordCount,
      esmRecordWarnThreshold,
      usedHeapBytes,
      baselineHeapBytes,
      heapDeltaBytes,
      heapGrowthWarnBytes,
      overThreshold,
      reason
    };
  };

  return {
    scanChanges,
    resolveModuleUrl,
    recordEsmImport,
    purgeDirtyCjs,
    cleanupDirtyHestia,
    checkMemoryWatermark,
    getDirtyHash: (filePath) => dirtyHashes.get(Norm_Path(filePath)) ?? "",
    getGraph: () => graph,
    getStats: () => ({
      fileCount: graph.fingerprints.size,
      dirtyCount: dirtyHashes.size,
      esmRecordCount,
      ...checkMemoryWatermark()
    })
  };
}
