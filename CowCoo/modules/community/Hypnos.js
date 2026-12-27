import path from "node:path";
import { mkdir, readFile, rename, stat, statfs } from "node:fs/promises";
import { Unseal_Text } from "../infra/Calypso.js";
import { Owner_Repo_Of, Platform_Of, Safe_Folder_Name, Safe_Join, Silent_Hades } from "../infra/Primitives.js";
import { Extract_Net_Facts, Resolve_Concurrency } from "../infra/Transport_Rules.js";
import { Stream_Fetcher_Of, Json_Fetcher_Of, Require_Hermes } from "../infra/Hermes_Gate.js";
import { Resolve_Hades } from "../infra/Hades.js";

const Hypnos_Symbol = Symbol.for("Yz.CowCoo.MBT.Hypnos.1");
const Min_Disk_GB = 10;
const Disk_Headroom_GB = 2;
const Gh_Raw_Base = Unseal_Text(["YcZ_gm7-WKQaq37z", "RCyakBixTfmCu3sv", "vSkDm5lZfDTqoMdQ"]);

export function Hypnos(ctx = {}) {
  const { Ananke = null, YzPath = "", basePath = "", Atlas = null, Ladon = null, Sisyphus = null, Aeacus = null, runner = null, Moirai = null, Hermes = null, logger = null, statfsFn = statfs, statFn = stat } = ctx;
  const BirthGen = Moirai?.currentGen ?? 0;
  const Cached = globalThis[Hypnos_Symbol];
  if (Cached && Cached._BirthGen === BirthGen) return Cached;
  const basePathOf = basePath || path.join(YzPath, "resources", "CowCoos", "Communitys");
  const configPathOf = path.join(basePathOf, "Config.json");
  const networkLogger = Resolve_Hades(ctx, logger);
  const hermes = Atlas || Sisyphus ? Require_Hermes(Hermes, networkLogger) : Hermes;
  const atlas = Atlas ? Atlas({ YzPath, basePath: basePathOf, logger: networkLogger, runner, fetcher: Json_Fetcher_Of(hermes) }) : null;
  const sisyphus = Sisyphus ? Sisyphus({ logger: networkLogger, fetcher: Stream_Fetcher_Of(hermes) }) : null;
  const ladon = Ladon ? Ladon({ logger: Silent_Hades, sisyphus }) : null;
  const aeacus = Aeacus ? Aeacus({ Ananke, YzPath, basePath: basePathOf, logger: Silent_Hades }) : null;
  let booted = false;

  const existsOf = async (target) => {
    try {
      await statFn(target);
      return true;
    } catch {
      return false;
    }
  };
  const obliterateOf = (target) => Ananke.obliterate(target);
  const loadConfigOf = async () => {
    try {
      return (await Ananke.HydrateJson(configPathOf, {})) || {};
    } catch {
      return {};
    }
  };
  const saveConfigOf = async (registry) => Ananke.FlushJson(configPathOf, registry);

  const diskOk = async (info) => {
    try {
      const St = await statfsFn(YzPath);
      const AvailGB = ((St.bavail ?? 0) * (St.bsize ?? 1)) / 1024 ** 3;
      const NeedGB = info?.ultra?.sizeBytes > 0 ? info.ultra.sizeBytes / 1024 ** 3 : Min_Disk_GB;
      return AvailGB >= NeedGB + Disk_Headroom_GB;
    } catch {
      return true;
    }
  };

  async function Absorb(srcRoot, pending, workTree) {
    for (const Entry of pending) {
      const Src = Safe_Join(srcRoot, Entry?.path);
      const Dst = Safe_Join(workTree, Entry?.path);
      if (!Src || !Dst) continue;
      try {
        const Bytes = await readFile(Src);
        if (atlas.BlobSha(Bytes) !== Entry.sha) continue;
        await mkdir(path.dirname(Dst), { recursive: true });
        await rename(Src, Dst);
      } catch {}
    }
  }

  async function RewriteBatch(alias, entry, ledger, workTree) {
    const registry = await loadConfigOf();
    if (!registry[alias]) return false;
    registry[alias] = {
      url: entry.url,
      folderName: entry.folderName,
      deployMode: "batch",
      branch: ledger.branch || entry.branch || "main",
      workTree,
      structureType: entry.structureType || "root",
      platform: entry.platform || "",
      ownerName: entry.ownerName || "",
      contentMap: entry.contentMap || {},
      installDate: entry.installDate || new Date().toISOString(),
      lastSync: new Date().toISOString(),
      ...(entry.default ? { default: true } : {}),
      ...(entry.aboutDisplay !== undefined ? { aboutDisplay: entry.aboutDisplay } : {}),
      ...(entry.description !== undefined ? { description: entry.description } : {}),
      ...(entry.ownerAvatarUrl !== undefined ? { ownerAvatarUrl: entry.ownerAvatarUrl } : {})
    };
    try {
      await saveConfigOf(registry);
    } catch {
      return false;
    }
    return true;
  }

  async function MigrateBatch(alias, entry, info, ops) {
    const url = entry.url;
    const safeFolder = Safe_Folder_Name(entry.folderName, "");
    const tgtP = safeFolder ? Safe_Join(basePathOf, safeFolder) : null;
    if (!tgtP) return { action: "skip-invalid" };
    const gitDir = entry.gitDir || `${tgtP}.git`;
    const workTree = entry.workTree || ops.batchWorkTree;
    const legacy = entry.deployMode !== "batch";
    if (!legacy) {
      if (await existsOf(tgtP)) await obliterateOf(tgtP).catch(() => {});
      if (await existsOf(gitDir)) await obliterateOf(gitDir).catch(() => {});
    }
    if (!(await diskOk(info))) return { action: "skip-disk" };
    let ledger = await atlas.LoadManifest(url);
    if (!Array.isArray(ledger?.entries) || ledger.entries.length === 0) {
      const Br = ledger?.branch || entry.branch || (await ops.branchOf(url));
      const MF = await atlas.FetchManifest(url, Br);
      if (!MF || MF.truncated || !Array.isArray(MF.entries) || MF.entries.length === 0) return { action: "skip-manifest" };
      ledger = atlas.NewLedger(url, MF.branch || Br, MF.source, MF.entries);
      await atlas.SaveManifest(url, ledger);
    }
    let plan = await atlas.PlanResume(url, { entries: ledger.entries }, workTree);
    const hadPending = plan.pending.length > 0;
    if (plan.pending.length > 0) {
      const rows = await ops.rawNodes().catch(() => []);
      if (!Array.isArray(rows) || !rows.some((R) => R?.rawOk)) return { action: "skip-raw" };
      const BatchConcurrency = Resolve_Concurrency(Extract_Net_Facts(rows));
      if (legacy && entry.deployMode !== "direct") await Absorb(tgtP, plan.pending, workTree);
      plan = await atlas.PlanResume(url, { entries: ledger.entries }, workTree);
      if (plan.pending.length > 0) {
        const OwnerRepo = Platform_Of(url) === "github" ? Owner_Repo_Of(url) : "";
        if (!OwnerRepo) return { action: "skip-url" };
        ledger = (await atlas.LoadManifest(url)) || ledger;
        if (!ledger.done) ledger.done = {};
        const Rst = await ladon.Run({
          entries: plan.pending,
          workTree,
          rawBase: `${Gh_Raw_Base}${OwnerRepo}`,
          branch: ledger.branch || entry.branch || "main",
          nodes: rows,
          ...(BatchConcurrency !== null ? { batchConcurrency: BatchConcurrency } : {}),
          signal: ops.signal,
          atlas,
          ledgerUrl: url,
          onFileDone: (Entry) => {
            ledger.done[Entry.path] = Entry.sha;
          },
          onBatchDone: () => {
            ledger.updatedAt = Date.now();
            return atlas.SaveManifest(url, ledger);
          },
          onPulse: () => {
            ops.taskCtx?.pulse?.();
          }
        });
        if (!Rst.success) return { action: ops.signal?.aborted ? "aborted" : "failed", reason: Rst.reason };
      }
    }
    plan = await atlas.PlanResume(url, { entries: ledger.entries }, workTree);
    if (plan.pending.length > 0) return { action: ops.signal?.aborted ? "aborted" : "failed", reason: "sha-mismatch" };
    ledger = (await atlas.LoadManifest(url)) || ledger;
    ledger.updatedAt = Date.now();
    await atlas.SaveManifest(url, ledger);
    if (!legacy) return { action: hadPending ? "repaired" : "intact" };
    if (entry.deployMode === "direct") {
      const keep = new Set(ledger.entries.map((E) => E.path));
      const tracked = await ops.listTracked(entry).catch(() => []);
      for (const F of tracked) {
        if (keep.has(F)) continue;
        const targetPath = Safe_Join(workTree, F);
        if (targetPath) await obliterateOf(targetPath).catch(() => {});
      }
    }
    if (!(await RewriteBatch(alias, entry, ledger, workTree))) return { action: "failed", reason: "config-write" };
    if (entry.deployMode === "direct") await obliterateOf(gitDir).catch(() => {});
    else await obliterateOf(tgtP).catch(() => {});
    return { action: "migrated" };
  }

  async function MigrateEntry(alias, entry, ops) {
    const safeFolder = Safe_Folder_Name(entry?.folderName, "");
    if (!entry?.url || !safeFolder) return { action: "skip-invalid" };
    if (entry.deployMode === "batch") return MigrateBatch(alias, entry, null, ops);
    const Info = await ops.resolveInfo(entry.url, entry).catch(() => null);
    if (!Info) return { action: "skip-resolve" };
    if (Info.transport === "abort") return { action: "skip-disk" };
    if (Info.transport === "batch") return MigrateBatch(alias, entry, Info, ops);
    const entryDir = Safe_Join(basePathOf, safeFolder);
    const present = entry.deployMode === "direct" ? await existsOf(entry.gitDir) : entryDir ? await existsOf(entryDir) : false;
    if (present) return { action: "converged" };
    if (!(await diskOk(Info))) return { action: "skip-disk" };
    const ok = await ops.reinstall(alias, entry, ops.signal).catch(() => false);
    return { action: ok ? "reinstalled" : "failed" };
  }

  async function Migrate(ops = {}) {
    const registry = await loadConfigOf();
    const audit = aeacus ? await aeacus.reconcile().catch(() => null) : null;
    const results = [];
    for (const [alias, entry] of Object.entries(registry)) {
      if (ops.signal?.aborted) break;
      try {
        results.push({ alias, ...(await MigrateEntry(alias, entry, ops)) });
      } catch {
        results.push({ alias, action: "failed" });
      }
    }
    return { results, audit };
  }

  async function Bootstrap(ops = {}) {
    if (booted) return;
    booted = true;
    if (typeof ops.submit !== "function") return;
    ops.submit((signal, taskCtx) => Migrate({ ...ops, signal, taskCtx })).catch(() => {});
  }

  const HypnosSource = { Migrate, Bootstrap, _BirthGen: BirthGen };
  globalThis[Hypnos_Symbol] = HypnosSource;
  return HypnosSource;
}

export { Hypnos_Symbol };
export default Hypnos;