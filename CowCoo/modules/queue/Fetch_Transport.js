import { statfs } from "node:fs/promises";
import { Repo_Path_Of, Platform_Of, Mirror_Clone_Url } from "../infra/Primitives.js";
import { Resolve_Hades } from "../infra/Hades.js";

export function Fetch_Transport(ctx = {}) {
  const {
    MBTPipeControl,
    DFC,
    YzPath,
    AtlasInst,
    RawProbeInst,
    LadonInst,
    Cerberus,
    MBTProcPool,
    MiaoPluginMBT,
    Detect_Branch,
    Test_Voice_3x3,
    Resolve_Transport,
    Extract_Net_Facts
  } = ctx;

  return {
    async _fetchWithAlgorithm(e, url, targetPath, signal) {
      const Hades = Resolve_Hades(ctx, this.logger);
      const nodes = await Test_Voice_3x3(Hades);
      const branch = await Detect_Branch(url);
      const RTC = { vectors: null, decision: null, history: [], timestamp: Date.now() };
      const MBTP = new MBTProcPool(Hades);
      const Cbr = Cerberus.getInstance();
      const SID = Cbr.beginSession({
        repo: 0,
        repoName: `Fetcher:${url}`,
        source: "Fetcher",
        bound: "unbounded",
        executionBound: { bound: "unbounded", reason: "full-history", deterministic: false }
      });
      Cbr.pulse(SID, { event: "session-start", state: "running", progress: 0, bytes: 0 });
      try {
        const Rst = await MiaoPluginMBT.SmartTaskHeavy(
          RTC, 0, url, branch, targetPath,
          e, Hades, nodes, MBTP, signal, null, SID
        );
        if (!Rst.success) throw Rst.error || new Error("下载任务没调度起来");
        return Rst;
      } finally {
        MBTP.killAll("SIGTERM", "下载器流程结束");
      }
    },

    async _fetchWithMirror(url, mirrorPrefix, gitArgs, targetPath, signal) {
      const actualUrl = Mirror_Clone_Url(mirrorPrefix, url);
      const cloneArgs = ["clone", ...gitArgs, actualUrl, targetPath];
      await MBTPipeControl("git", cloneArgs, { cwd: YzPath, signal, caWhitelist: [actualUrl, url] }, DFC.GitTimeout || 900000);
    },

    async _fetchDirect(url, gitArgs, targetPath, signal) {
      const cloneArgs = ["clone", ...gitArgs, url, targetPath];
      await MBTPipeControl("git", cloneArgs, { cwd: YzPath, signal, caWhitelist: [url] }, DFC.GitTimeout || 900000);
    },

    async _resolveFetchTransport(parsed, Hades) {
      const Res = { transport: "clone", manifest: null, sizeBytes: 0, blobCount: 0 };
      let diskFreeBytes;
      try {
        const St = await statfs(YzPath);
        diskFreeBytes = St.bsize * St.bfree;
      } catch {}
      const Mani = await AtlasInst.FetchManifest(parsed.url, "HEAD");
      const TreesOk = Mani?.source === "trees" && !Mani.truncated && Array.isArray(Mani.entries) && Mani.entries.length > 0;
      Res.sizeBytes = TreesOk ? Mani.entries.reduce((S, E) => S + (Number.isFinite(E?.size) ? E.size : 0), 0) : 0;
      Res.blobCount = (Mani?.entries ?? []).length;
      const Facts = {
        userPick: MiaoPluginMBT?.MBTConfig?.UltraLargeTransport,
        platform: parsed.platform,
        sizeBytes: Res.sizeBytes,
        blobCount: Res.blobCount,
        sizeSource: TreesOk ? "L1" : "unknown",
        manifestTruncated: !TreesOk,
        domain: "main",
        diskFreeBytes
      };
      let Verdict = Resolve_Transport(Facts);
      if (Verdict.transport === "batch" && Platform_Of(parsed.url) === "github") {
        const Rows = await RawProbeInst.Sweep(undefined, { logger: Hades }).catch(() => []);
        Verdict = Resolve_Transport({ ...Facts, ...Extract_Net_Facts(Rows) });
        if (Verdict.transport === "batch") {
          Res.rawRows = Rows;
          if (Verdict.concurrency !== undefined) Res.batchConcurrency = Verdict.concurrency;
        }
      }
      if (Verdict.transport === "batch" && TreesOk) {
        Res.transport = "batch";
        Res.manifest = Mani;
      }
      Res.bound = Verdict.bound;
      Res.executionBound = Verdict.executionBound;
      Res.rule = Verdict.rule;
      Res.reason = Verdict.reason;
      return Res;
    },

    async _fetchWithBatch(e, url, targetPath, signal, manifest, Hades, rawRows = null, batchConcurrency = null) {
      const OwnerRepo = Platform_Of(url) === "github" ? Repo_Path_Of(url) : "";
      const Entries = manifest?.entries ?? [];
      if (!OwnerRepo || Entries.length === 0) {
        return null;
      }
      const Br = await Detect_Branch(url);
      let Ledger = await AtlasInst.LoadManifest(url);
      if (!Ledger || !Array.isArray(Ledger.entries)) Ledger = AtlasInst.NewLedger(url, Br, manifest.source, Entries);
      if (!Ledger.done) Ledger.done = {};
      Ledger.entries = Entries;
      Ledger.branch = Br;
      Ledger.source = manifest.source;
      await AtlasInst.SaveManifest(url, Ledger);
      const Plan = await AtlasInst.PlanResume(url, { entries: Entries }, targetPath);
      Ledger = (await AtlasInst.LoadManifest(url)) || Ledger;
      if (!Ledger.done) Ledger.done = {};
      const Rows = Array.isArray(rawRows) && rawRows.some((R) => R?.rawOk) ? rawRows : await RawProbeInst.Sweep(undefined, { logger: Hades });
      if (!Rows.some((R) => R?.rawOk)) {
        return null;
      }
      const Cbr = Cerberus.getInstance();
      const SID = Cbr.beginSession({
        repo: 0,
        repoName: `Fetcher:${url}`,
        source: "Fetcher",
        bound: "bounded",
        executionBound: {
          bound: "bounded",
          totalBytes: Entries.reduce((S, E) => S + (Number.isFinite(E?.size) ? E.size : 0), 0),
          totalCount: Entries.length,
          deterministic: true
        }
      });
      Cbr.pulse(SID, { event: "session-start", state: "running", progress: 0, bytes: 0 });
      let ok = false;
      try {
        if (Plan.pending.length > 0) {
          const Rst = await LadonInst.Run({
            entries: Plan.pending,
            workTree: targetPath,
            rawBase: `https://raw.githubusercontent.com/${OwnerRepo}`,
            branch: Br,
            nodes: Rows,
            sessionId: SID,
            cerberus: Cbr,
            signal,
            atlas: AtlasInst,
            ledgerUrl: url,
            ...(Number.isFinite(batchConcurrency) ? { batchConcurrency } : {}),
            onFileDone: (Entry) => {
              Ledger.done[Entry.path] = Entry.sha;
            },
            onBatchDone: () => {
              Ledger.updatedAt = Date.now();
              return AtlasInst.SaveManifest(url, Ledger);
            }
          });
          if (!Rst.success) throw new Error(`分批下载没走完：${Rst.reason}（已完成 ${Rst.doneCount}/${Rst.total}），重发一次会从断点接着下`);

        }
        ok = true;
        return { branch: Br, doneCount: Plan.total };
      } finally {
        Cbr.finishSession(SID, ok, { message: ok ? "批次下载会话结束" : "批次下载会话中止" });
      }
    }
  };
}

export default { Fetch_Transport };
