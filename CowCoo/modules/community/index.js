import path from "node:path";
import crypto from "node:crypto";
import { statfs } from "node:fs/promises";
import { DefaultRepos } from "./Default_Repos.js";
import { RpInfRes, ExtRpId, ExtRpNm, MtDfcRp, MtExist } from "./Parser.js";
import { Scanner } from "./Scanner.js";
import { CommunityTaskQueue } from "./Task_Queue.js";
import { Aeacus, Aeacus_Symbol } from "./Aeacus.js";
import { Atlas } from "../infra/Atlas.js";
import { Sisyphus } from "../infra/Sisyphus.js";
import { Ladon } from "../infra/Ladon.js";
import { Hypnos } from "./Hypnos.js";
import { Aletheia, Disk_Reserve_Bytes, fmtBytes } from "./Aletheia.js";
import { Resolve_Transport, Extract_Net_Facts, Resolve_Concurrency, Ultra_Threshold_Bytes } from "../infra/Transport_Rules.js";
import { Owner_Repo_Of, Platform_Of, Branch_Probe, UpdateRepo, isShallowGitDir, isSafeRelPath, Safe_Join, Silent_Hades } from "../infra/Primitives.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { RawProbe } from "../infra/RawProbe.js";
import { Stream_Fetcher_Of, Json_Fetcher_Of, Hermes_Json_Fetch, Require_Hermes } from "../infra/Hermes_Gate.js";
import { Unseal_Text } from "../infra/Calypso.js";

const Gh_Host_Name = Unseal_Text(["NJM6BB6o", "YryLjePn"]);
const Gh_Origin_Url = Unseal_Text(["PZoLqmcJH", "nc0jihHk7", "tg4LHvFLY"]);
const Gh_Origin_Prefix = Unseal_Text(["RuE7wWiNQL", "66snvAIsbc", "z9XS_jtq"]);
const Gh_Api_Repos = Unseal_Text(["WP_Uq6p00f_c_l", "qR7QWpbz6-e9_b", "TFoRpqJMqIlOSw"]);
const Gt_Api_Repos = Unseal_Text(["hSLqsYhuLISJvMM", "MPh3KHymUvQpjd3", "yk3tvubMxFKpfG"]);
const Gc_Api_Repos = Unseal_Text(["shV_HahWufPXsZ02", "Vz4EmfJb6pp5t6DK", "e4UwNZyKd5faMzI"]);
const Gc_Api_Users = Unseal_Text(["uxx8fz4DJV7IdX-Mrp9t", "Oe8OND7ZhyT5OejeBJhW", "9Vr6gmV7g9jiaJ6rzKI"]);
const Gh_Raw_Base = Unseal_Text(["YcZ_gm7-WKQaq37z", "RCyakBixTfmCu3sv", "vSkDm5lZfDTqoMdQ"]);
const Gh_Host_Esc = Gh_Host_Name.replace(/\./g, "\\.");
const Gh_Domain_Pat = new RegExp(`(^|\\.)${Gh_Host_Esc}$`, "i");
const Gh_Owner_Pat = new RegExp(`${Gh_Host_Esc}\\/([^/]+)`, "i");
const Gh_Repo_Pat = new RegExp(`${Gh_Host_Esc}\\/([^/]+\\/[^/.]+)`, "i");

const Community_Headless_Symbol = Symbol.for("Yz.CowCoo.MBT.Community.Headless.v1");
const Community_Metis_Symbol = Symbol.for("Yz.CowCoo.MBT.Community.Mutex.1");
const Community_Owner_Key = "__CowCooCommunityOwner";
const Direct_Gc_Timeout_Ms = 120000;
export const UltraLarge_Threshold_Bytes = Ultra_Threshold_Bytes;
export const Batch_Target_Bytes = 50 * 1024 ** 2;
export const Batch_Concurrency = 3;
export const File_Retry_Max = 3;
export const No_Progress_Fuse_Ms = 15 * 60 * 1000;
const Community_Cron_Jitter_Max_Ms = 60 * 60 * 1000;
export { Raw_Probe_Bytes } from "../infra/RawProbe.js";
export const Progress_Quote_Interval_Ms = 60 * 1000;

export const CommunityRules = [
  { reg: /^#咕咕牛安装\s*(.+)$/i, fnc: "CommIns", permission: "master" },
  { reg: /^#咕咕牛更新\s*.+$/i, fnc: "CommSync", permission: "master" },
  { reg: /^#咕咕牛卸载\s*.+$/i, fnc: "CommUn", permission: "master" },
  { reg: /^#咕咕牛列表$/i, fnc: "CommList", permission: "master" }
];

export function Community(ctx) {
  const {
    MiaoPluginMBT,
    Ananke,
    Metis,
    Tianshu,
    Morpheus,
    DocHub,
    MBTPipeControl,
    DFC,
    YzPath,
    Pheme,
    getCore,
    getHades,
    MBTProcPool,
    Cerberus,
    QuantumFlux = null,
    common,
    Proteus,
    Hermes,
    Moirai,
    PoseidonSpear,
    RuntimeCtx,
    rules = CommunityRules,
    defaultRepos = DefaultRepos
  } = ctx;
  const hermes = Require_Hermes(Hermes, Resolve_Hades(ctx));
  const Scan = Scanner({ Ananke, Tianshu, MiaoPluginMBT });
  const AeacusInst = Aeacus({ Ananke, YzPath, getHades, getCore });
  global[Aeacus_Symbol] = AeacusInst;
  const Git_Runner_Timeout_Ms = 120000;
  const gitRunner = (Args) => MBTPipeControl("git", Args, { cwd: YzPath }, Git_Runner_Timeout_Ms).then((R) => R.stdout || "");
  const detectBranch = Branch_Probe(MBTPipeControl, YzPath);
  const AtlasInst = Atlas({ YzPath, logger: Resolve_Hades(ctx), runner: gitRunner, fetcher: Json_Fetcher_Of(hermes) });
  const SisyphusInst = Sisyphus({ getHades, getCore, fileRetryMax: File_Retry_Max, fetcher: Stream_Fetcher_Of(hermes) });
  const LadonInst = Ladon({
    getHades,
    getCore,
    sisyphus: SisyphusInst,
    batchTargetBytes: Batch_Target_Bytes,
    batchConcurrency: Batch_Concurrency,
    noProgressFuseMs: No_Progress_Fuse_Ms
  });
  const HypnosInst = Hypnos({ Ananke, YzPath, Atlas, Ladon, Sisyphus, Aeacus, runner: gitRunner, Moirai, Hermes: hermes, logger: Resolve_Hades(ctx) });
  const AletheiaInst = Aletheia({});
  const RawProbeInst = RawProbe({ Hermes, DFC, getHades, getCore });

  const Existing_Mutex = globalThis[Community_Metis_Symbol];
  const ownerToken = {};
  const mutex = Existing_Mutex ?? new Metis("CommunityRepo", Resolve_Hades(ctx));
  if (Existing_Mutex) Existing_Mutex.syncGen?.();
  mutex[Community_Owner_Key] = ownerToken;
  globalThis[Community_Metis_Symbol] = mutex;

  let communityCronFlight = null;
  const Community_Cron_Schedule = (taskFn) => {
    if (terminated) return Promise.resolve(false);
    if (communityCronFlight) return communityCronFlight;
    const configured = Number(DFC?.Comm_Cron_Jitter_Max_Ms);
    const maxMs = Number.isFinite(configured) ? Math.max(0, configured) : Community_Cron_Jitter_Max_Ms;
    const flight = typeof QuantumFlux?.Schedule === "function"
      ? QuantumFlux.Schedule(taskFn, { key: "community:cron", minMs: 0, maxMs })
      : Promise.resolve().then(taskFn);
    communityCronFlight = flight;
    const clearFlight = () => {
      if (communityCronFlight === flight) communityCronFlight = null;
    };
    flight.then(clearFlight, clearFlight);
    return flight;
  };

  class CommunityMBT extends plugin {
    static mutex = mutex;
    static taskQueue = new CommunityTaskQueue(
      "CommunityRepo",
      CommunityMBT.mutex,
      { cooldownMs: 5 * 60 * 1000, maxQueueSize: 5, cerberus: Cerberus },
      Pheme
    );

    constructor() {
      super({
        name: "『咕咕牛』社区图库管理器",
        event: "message",
        priority: 101,
        rule: rules
      });
      this.logger = Resolve_Hades(ctx);
      const RpRt = path.join(YzPath, "resources", "CowCoos", "Communitys");
      this.paths = { base: RpRt, Config: path.join(RpRt, "Config.json") };
      this.config = {};
      this.mutex = CommunityMBT.mutex;
      this.taskQueue = CommunityMBT.taskQueue;
      this.aeacus = AeacusInst;
      this._loadConfig().catch(() => {});
      HypnosInst.Bootstrap({
        submit: (Fn) =>
          this.taskQueue.run(Fn, { id: "Migration", ttl: DFC.CommTTL, skipCooldown: true, taskLabel: "存量迁移" }),
        resolveInfo: async (Url, Entry) => {
          const DfcInfo = this._matchDefaultRepoByUrl(Url)?.repoInfo || null;
          const Ultra = await this._resolveUltraLarge(Url);
          const Verdict = await this.ResolveTransportVerdict(DfcInfo, Ultra.isUltraLarge, { sizeBytes: Ultra.sizeBytes });
          return { repoInfo: DfcInfo, ultra: Ultra, transport: Verdict.transport, bound: Verdict.bound, executionBound: Verdict.executionBound };
        },
        rawNodes: () => RawProbeInst.Sweep(undefined, { logger: Silent_Hades }),
        branchOf: (Url) => this._DBH(Url),
        listTracked: async (Entry) => {
          const R = await MBTPipeControl("git", ["--git-dir", Entry.gitDir, "ls-files"], { cwd: YzPath }, 30000);
          return (R.stdout || "").trim().split("\n").filter(Boolean);
        },
        reinstall: (Alias, Entry, Signal) => this._reinstallSilent(Alias, Entry, Signal),
        batchWorkTree: MiaoPluginMBT.Paths.Target.MiaoCRE
      });
      this.task = { name: "『咕咕牛』社区图库定时同步", cron: "0 4 */2 * *", fnc: () => Community_Cron_Schedule(() => this.CommCronUp()), log: true };
    }

    async _loadConfig() {
      try {
        this.config = await Ananke.HydrateJson(this.paths.Config, {});
      } catch {
        this.config = {};
      }
      return this.config;
    }

    async _saveConfig() {
      return Ananke.FlushJson(this.paths.Config, this.config).catch((e) => {
        this.logger.E("配置保存失败:", e);
        return false;
      });
    }

    async CommCronUp() {
      try {
        await this.mutex.run(
          async (Signal) => {
            await this._loadConfig();
            for (const Alias in this.config) {
              try {
                const Info = this.config[Alias];
                if (Info.deployMode === "direct") {
                  await this._updateDirect(Alias, Signal);
                } else if (Info.deployMode === "batch") {
                  await this._updateBatch(Alias, Signal, null);
                } else {
                  const { folderName } = Info;
                  const RpP = path.join(this.paths.base, folderName);
                  await UpdateRepo(MBTPipeControl, RpP, { timeoutMs: DFC.PullTimeout, signal: Signal });
                  const { sourcePath } = await this._ScanStruct(RpP);
                  const { contentMap, CREMap } = await this._analyzeContent(sourcePath);
                  this.config[Alias].contentMap = contentMap;
                  await this._syncRepo(Alias, { sourcePath, CREMap });
                }
              } catch (Err) {
                this.logger.E(`定时更新 ${Alias} 失败:`, Err);
                const Report = DocHub._diagnose(`社区定时更新 ${Alias}`, Err, "");
                this.logger.D(`社区定时更新诊断: ${Report.summary.replace(/\n+/g, " | ")}`);
              }
            }
          },
          { id: "CronUp", ttl: DFC.CommTTL, instant: true, priority: 30 }
        );
      } catch (e) {
        if (e?.code !== "Metis_Busy") this.logger.E("定时更新任务异常:", e);
      }
    }

    _resolveRepoInfo(Input) {
      return RpInfRes(Input);
    }
    _extractRepoId(Url) {
      return ExtRpId(Url);
    }
    _extractRepoName(Url) {
      return ExtRpNm(Url);
    }
    _matchDefaultRepoByUrl(Url) {
      return MtDfcRp(Url, defaultRepos);
    }

    _checkDup(url) {
      const Installed = Object.entries(this.config).map(([A, I]) => ({ alias: A, url: I.url }));
      const Mt = MtExist(url, Installed);
      if (!Mt) return;
      const LvlTxt = Mt.level === "exact" ? "地址完全一致" : Mt.level === "canonical" ? "同一个仓库换了地址" : "仓库同名";
      throw new Error(`这个图库已经装过了：[${Mt.alias}]（${LvlTxt}）\n已安装地址：${Mt.url}\n想重新装的话，先发 #咕咕牛卸载 ${Mt.alias} 再装一次。`);
    }

    async _warnLargeRepo(e, Alias, repoInfo, ctx) {
      if (!repoInfo?.ultra?.isUltraLarge) return true;
      const Ultra = repoInfo.ultra || {};
      let availGB = null;
      try {
        const St = await statfs(YzPath);
        availGB = (St.bsize * St.bfree) / 1024 ** 3;
      } catch {}
      const plan = {
        alias: Alias,
        transport: repoInfo.transport,
        sizeBytes: Ultra.sizeBytes,
        blobCount: Ultra.blobCount,
        sizeSource: Ultra.sizeSource,
        availGB
      };
      await Pheme.quote(e, AletheiaInst.SayDownloadBrief(plan).join("\n"));
      if (ctx) await ctx.suspend("等待用户确认下载");
      try {
        this.e = e;
        const isGroup = !!e.isGroup;
        const result = await this.awaitContext(isGroup, 60);
        if (result === false) {
          if (ctx) ctx.markNoOp();
          await Pheme.quote(e, "等了一会儿没等到确认，这次就先取消了。");
          return false;
        }
        if (result?.msg?.trim() === "确认下载") {
          await Pheme.quote(e, "收到，开始下载。");
          return true;
        }
        if (ctx) ctx.markNoOp();
        await Pheme.quote(e, "没收到「确认下载」，这次先取消了。");
        return false;
      } finally {
        if (ctx) await ctx.resume();
      }
    }

    async _probeUrl(Url, Times = 2) {
      for (let i = 0; i < Times; i++) {
        try {
          const R = await Hermes.ProbeSpeed(Url, DFC.CommProbeTimeout || 10000);
          if (R?.success && R.data !== Infinity) return true;
        } catch {}
      }
      return false;
    }

    async _senseChain(Hades) {
      try {
        return await Promise.race([
          MiaoPluginMBT.acquireChain(Hades),
          new Promise((_, reject) => setTimeout(() => reject(new Error("网络与设备状态获取超时")), 30000))
        ]);
      } catch {
        return null;
      }
    }

    async _assessDevice(e, Url, repoInfo, msgCtx) {
      const Hades = Resolve_Hades(ctx, this.logger);
      const Issues = [];
      let Chain = null;

      let availGB = null;
      try {
        const St = await statfs(YzPath);
        availGB = (St.bsize * St.bfree) / 1024 ** 3;
      } catch {}
      const NeedGB = repoInfo?.ultra?.sizeBytes > 0 ? (repoInfo.ultra.sizeBytes + Disk_Reserve_Bytes) / 1024 ** 3 : DFC.CommMinDiskGB || 10;
      if (availGB != null && availGB < NeedGB) {
        Issues.push(`磁盘可用空间不太够：现在剩 ${availGB.toFixed(1)}GB，这个图库大概要 ${Math.ceil(NeedGB)}GB`);
      }

      let Host = "";
      try {
        Host = new URL(Url).hostname;
      } catch {}
      const IsGh = Gh_Domain_Pat.test(Host);
      if (IsGh) {
        Chain = await this._senseChain(Hades);
        if (!Chain?.vector) {
          if (!(await this._probeUrl(Gh_Origin_Url, 1))) {
            Issues.push("连不上 GitHub，也没检测到可用的代理");
          }
        }
      } else if (!(await this._probeUrl(Url))) {
        Issues.push(`连不上 ${Host || "这个源站"} 这个源站`);
      }

      if (Issues.length === 0) return { pass: true, chain: Chain, interacted: false };

      const SrcTip = IsGh
        ? "可以开一下 Clash 这类代理，再发一次安装指令"
        : "可以换个镜像头，或者先确认镜像站能不能正常打开";
      const BatchGoverned = repoInfo?.ultra?.isUltraLarge && repoInfo?.transport === "batch";
      const SizeNote = BatchGoverned && repoInfo.ultra.sizeBytes > 0 ? `（约 ${fmtBytes(repoInfo.ultra.sizeBytes)}）` : "";
      const ResidueLines = BatchGoverned
        ? [`这个图库比较大${SizeNote}，下载按 50MB 一批推进，中途断了不用从头再来`]
        : ["这个图库比较大又没有分批，直连下载很容易断在半路，", "反复重试还会留下临时文件，占掉不少硬盘空间。"];
      const Msg = [
        "⛔ 现在直连源站连不上",
        ...Issues.map((T) => `❖ ${T}`),
        "",
        ...ResidueLines,
        "",
        SrcTip,
        "还是想装的话，60 秒内发送「强制安装」；超过时间会自动取消。"
      ].join("\n");
      await Pheme.quote(e, Msg);
      if (msgCtx) await msgCtx.suspend("等待确认是否继续安装");
      try {
        this.e = e;
        const isGroup = !!e.isGroup;
        const result = await this.awaitContext(isGroup, 60);
        if (result === false) {
          if (msgCtx) msgCtx.markNoOp();
          await Pheme.quote(e, "等了一会儿没等到确认，这次先取消了。已经开好代理的话，重新发一次安装指令就行。");
          return { pass: false, chain: null, interacted: true };
        }
        if (result?.msg?.trim() === "强制安装") {
          await Pheme.quote(e, BatchGoverned ? "好，那就继续装。下载按 50MB 一批推进，断了也能接着下。" : "好，那就继续装。中途重试可能会多占一些硬盘空间，留意下剩余空间。");
          return { pass: true, chain: null, interacted: true };
        }
        if (msgCtx) msgCtx.markNoOp();
        await Pheme.quote(e, "没收到「强制安装」，这次先取消了。");
        return { pass: false, chain: null, interacted: true };
      } finally {
        if (msgCtx) await msgCtx.resume();
      }
    }

    async _CommMetaAC(Url, Plat) {
      const Emp = { description: "", ownerAvatarUrl: "" };
      const GhAvFallback = (owner) => ({ description: "", ownerAvatarUrl: `${Gh_Origin_Prefix}${owner}.png` });
      try {
        const Urp = Owner_Repo_Of(Url);
        if (!Urp) return Emp;
        const [Owner, Repo] = Urp.split("/");
        let ApiU;
        switch (Plat) {
          case "github":
            ApiU = `${Gh_Api_Repos}${Owner}/${Repo}`;
            break;
          case "gitee":
            ApiU = `${Gt_Api_Repos}${Owner}/${Repo}`;
            break;
          case "gitcode":
            ApiU = `${Gc_Api_Repos}${Owner}/${Repo}`;
            break;
          default:
            return Emp;
        }
        const Res = await Hermes_Json_Fetch(hermes, ApiU);
        if (!Res.ok) {
          if (Plat === "gitcode") {
            const URes = await Hermes_Json_Fetch(hermes, `${Gc_Api_Users}${Owner}`);
            if (URes.ok) {
              const UData = await URes.json();
              const AvUrl = Array.isArray(UData) && UData[0]?.avatar_url ? UData[0].avatar_url : "";
              return { description: "", ownerAvatarUrl: AvUrl };
            }
          }
          if (Plat === "github") return GhAvFallback(Owner);
          return Emp;
        }
        const Data = await Res.json();
        return { description: Data.description || "", ownerAvatarUrl: Data.owner?.avatar_url || "" };
      } catch {
        if (Plat === "github") {
          const Owner = Url.match(Gh_Owner_Pat)?.[1]?.replace(/\.git$/i, "");
          if (Owner) return GhAvFallback(Owner);
        }
        return Emp;
      }
    }

    async _resolveUltraLarge(Url) {
      const Res = { isUltraLarge: false, manifest: null, sizeBytes: 0, blobCount: 0, sizeSource: "unknown", notFound: false };
      const Urp = String(Url || "").match(Gh_Repo_Pat)?.[1]?.replace(/\.git$/i, "");
      if (!Urp) return Res;
      const [Owner, Repo] = Urp.split("/");
      try {
        const TR = await Hermes_Json_Fetch(hermes, `${Gh_Api_Repos}${Owner}/${Repo}/git/trees/HEAD?recursive=1`);
        if (TR.ok) {
          const Data = await TR.json();
          if (!Data.truncated && Array.isArray(Data.tree)) {
            const Blobs = Data.tree.filter((N) => N.type === "blob");
            const SizeSum = Blobs.reduce((S, N) => S + (N.size || 0), 0);
            return { isUltraLarge: SizeSum >= UltraLarge_Threshold_Bytes, manifest: Data.tree, sizeBytes: SizeSum, blobCount: Blobs.length, sizeSource: "L1" };
          }
        }
      } catch {}
      try {
        const MR = await Hermes_Json_Fetch(hermes, `${Gh_Api_Repos}${Owner}/${Repo}`);
        if (MR.status === 404) Res.notFound = true;
        if (MR.ok) {
          const Data = await MR.json();
          if (typeof Data.size === "number") {
            return { isUltraLarge: Data.size * 1024 >= UltraLarge_Threshold_Bytes, manifest: null, sizeBytes: Data.size * 1024, blobCount: 0, sizeSource: "meta" };
          }
        }
      } catch {}
      return Res;
    }

    async ResolveTransport(repoInfo, isUltraLarge = false, extra = {}) {
      const Hades = Resolve_Hades(ctx, this.logger);
      let diskFreeBytes;
      try {
        const St = await statfs(YzPath);
        diskFreeBytes = St.bsize * St.bfree;
      } catch {}
      const Pin = String(MiaoPluginMBT?.MBTConfig?.UltraLargeTransport ?? repoInfo?.ultraLarge?.transport ?? "").trim().toLowerCase();
      const BatchPossible =
        Pin !== "batch" && Pin !== "clone" && extra.rawAvailableNodes === undefined && (isUltraLarge || (Number.isFinite(extra.sizeBytes) && extra.sizeBytes >= Ultra_Threshold_Bytes));
      let NetFacts = null;
      if (BatchPossible) {
        const Rows = await RawProbeInst.Sweep(undefined, { logger: Hades }).catch(() => []);
        NetFacts = Extract_Net_Facts(Rows);
      }
      const Rst = Resolve_Transport({ userPick: MiaoPluginMBT?.MBTConfig?.UltraLargeTransport, repoPick: repoInfo?.ultraLarge?.transport, isUltraLarge, domain: "community", diskFreeBytes, ...extra, ...(NetFacts || {}) });
      if (extra.detailed) return Rst;
      return Rst.transport;
    }

    async ResolveTransportVerdict(repoInfo, isUltraLarge = false, extra = {}) {
      return this.ResolveTransport(repoInfo, isUltraLarge, { ...extra, detailed: true });
    }
    async initMBT(e) {
      try {
        if (!MiaoPluginMBT.BootStrap) {
          await MiaoPluginMBT.init(this.logger);
          await MiaoPluginMBT.InitPromise;
          if (!MiaoPluginMBT.BootStrap) throw new Error("主插件还没启动好，稍等一下再试。");
        }
        if (!MiaoPluginMBT._AliasData?.combined || Object.keys(MiaoPluginMBT._AliasData.combined).length === 0) {
          await MiaoPluginMBT.MetaHub.AC(true);
          if (!MiaoPluginMBT._AliasData?.combined || Object.keys(MiaoPluginMBT._AliasData.combined).length === 0)
            throw new Error("还没加载到角色别名，暂时认不出内容；先发 #更新咕咕牛 更新一下就好。");
        }
        return true;
      } catch (Err) {
        this.logger.E("初始化检查失败:", Err);
        if (e) await Pheme.quote(e, "插件还没准备好，这次先取消了，稍后再发一次。");
        return false;
      }
    }

    _resolveGameKey(MNM) {
      return Scan.RsvGmK(MNM);
    }
    async _ScanStruct(RpP) {
      return Scan.ScanStruct(RpP);
    }
    async _analyzeContent(SrcP) {
      return Scan.AnlCont(SrcP);
    }

    _getManifestPath(Alias) {
      const Info = this.config[Alias];
      if (Info.deployMode === "direct" || Info.deployMode === "batch") return path.join(this.paths.base, `${Info.folderName}_manifest.json`);
      return path.join(this.paths.base, Info.folderName, "sync_manifest.json");
    }

    async _loadSyncManifest(Alias) {
      try {
        const MP = this._getManifestPath(Alias);
        return await Ananke.HydrateJson(MP, []);
      } catch {
        return [];
      }
    }

    async _saveSyncManifest(Alias, FL) {
      try {
        const MP = this._getManifestPath(Alias);
        return await Ananke.FlushJson(MP, FL);
      } catch {
        return false;
      }
    }

    async _syncRepo(Alias, cached = {}) {
      try {
        const { folderName } = this.config[Alias];
        const LRP = path.join(this.paths.base, folderName);
        await this._RevertSync(Alias).catch(() => {});
        let { sourcePath, CREMap } = cached;
        if (!sourcePath) {
          const SR = await this._ScanStruct(LRP);
          sourcePath = SR.sourcePath;
        }
        if (!CREMap) {
          const Anl = await this._analyzeContent(sourcePath);
          CREMap = Anl.CREMap;
          this.config[Alias].contentMap = Anl.contentMap;
        }
        const TgtP = {
          gs: MiaoPluginMBT.Paths.Target.MiaoCRE,
          sr: MiaoPluginMBT.Paths.Target.MiaoCRE,
          zzz: MiaoPluginMBT.Paths.Target.ZZZCRE,
          waves: MiaoPluginMBT.Paths.Target.WavesCRE
        };
        const { STask, SMfst } = await Scan.CrawlImg(sourcePath, Alias, TgtP, CREMap);
        if (STask.length > 0) await Ananke.dispatchSync(STask, this.logger);
        await this._saveSyncManifest(Alias, SMfst);
        void MiaoPluginMBT?._refreshPanelSource?.(this.logger, true)?.catch?.(() => {});
        if (this.config[Alias]) this.config[Alias].lastSync = new Date().toISOString();
        return { success: true, syncedCount: STask.length };
      } catch (e) {
        this.logger.E(`图片同步失败 [${Alias}]:`, e);
        return { success: false, syncedCount: 0 };
      }
    }

    async _RevertSync(Alias) {
      try {
        const Mfst = await this._loadSyncManifest(Alias);
        if (!Mfst?.length) return;
        const TgtP = {
          gs: MiaoPluginMBT.Paths.Target.MiaoCRE,
          sr: MiaoPluginMBT.Paths.Target.MiaoCRE,
          zzz: MiaoPluginMBT.Paths.Target.ZZZCRE,
          waves: MiaoPluginMBT.Paths.Target.WavesCRE
        };
        await Promise.all(
          Mfst.map(async (FI) => {
            try {
              const TD = TgtP[FI.gameKey];
              const safePath = TD ? Safe_Join(TD, FI.relativePath) : null;
              if (safePath) await Ananke.obliterate(safePath);
            } catch {}
          })
        );
        await this._saveSyncManifest(Alias, []);
        void MiaoPluginMBT?._refreshPanelSource?.(this.logger, true)?.catch?.(() => {});
      } catch {}
    }

    async _DBH(Url) {
      return detectBranch(Url);
    }

    async _DLGitHubRepo(e, Url, TgtP, Signal, repoInfo = null, SenseChain = null, taskCtx = null) {
      const Hades = Resolve_Hades(ctx, this.logger);
      if (repoInfo?.ultra?.isUltraLarge && repoInfo?.transport === "batch") {
        return await this._DLBatchRepo(e, Url, Signal, repoInfo, taskCtx, Hades);
      }
      let downloadConstraints = null;
      if (repoInfo?.ultraLarge) {
        try {
          const diskStat = await statfs(YzPath);
          const availGB = (diskStat.bsize * diskStat.bfree) / (1024 ** 3);
          if (availGB < repoInfo.ultraLarge.diskSpaceExemptGB) {
            downloadConstraints = {
              maxConcurrent: repoInfo.ultraLarge.maxConcurrent,
              forceCleanupMs: repoInfo.ultraLarge.forceCleanupMs,
              active: true
            };
          }
        } catch {
          downloadConstraints = {
            maxConcurrent: repoInfo.ultraLarge.maxConcurrent,
            forceCleanupMs: repoInfo.ultraLarge.forceCleanupMs,
            active: true
          };
        }
      }
      const httpResultMap = await MiaoPluginMBT.TestCaVoice(Hades);
      let validNodes = httpResultMap.filter((r) => r.speed !== Infinity).sort((a, b) => a.speed - b.speed);
      if (validNodes.length === 0) {
        validNodes = [{ name: "GitHub", ClonePrefix: Gh_Origin_Prefix, protocol: "HTTPS", speed: Infinity }];
      }
      const globalSenseChain = SenseChain ? null : await this._senseChain(Hades);
      let TheGrid = MiaoPluginMBT._PruneFatigue(validNodes);
      if (TheGrid.length === 0) TheGrid = validNodes;
      const Br = await this._DBH(Url);
      const runtimeContext = new RuntimeCtx();
      let senseChain = SenseChain || globalSenseChain;
      if (!senseChain) {
        const envData = await Hermes.getEnvInfo(Hades);
        const bestMirror = TheGrid.find((n) => n.name !== "GitHub" && PoseidonSpear.isLive(n.name));
        const mirrorSpeed = bestMirror ? bestMirror.time || Infinity : Infinity;
        senseChain = await Proteus.sense(envData, mirrorSpeed, Hades);
      }
      runtimeContext.vectors = senseChain.vector;
      runtimeContext.decision = senseChain;
      const MBTP = new MBTProcPool(Hades);
      const Cbr = Cerberus.getInstance();
      const SID = Cbr.beginSession({
        repo: 0,
        repoName: `Community:${Url}`,
        source: "Community",
        bound: repoInfo?.bound ?? (repoInfo?.transport === "batch" ? "bounded" : "unbounded"),
        executionBound: repoInfo?.executionBound ?? null
      });
      Cbr.pulse(SID, { event: "session-start", state: "running", progress: 0, bytes: 0 });
      try {
        const Rst = await MiaoPluginMBT.SmartTaskHeavy(runtimeContext, 0, Url, Br, TgtP, e, Hades, TheGrid, MBTP, Signal, null, SID, downloadConstraints);
        if (!Rst.success) throw Rst.error || new Error("图库下载没调度起来");
        return Rst;
      } finally {
        MBTP.killAll("SIGTERM", "社区图库下载流程结束");
      }
    }

    async _DLBatchRepo(e, Url, Signal, repoInfo, taskCtx, Hades) {
      const WorkTree = MiaoPluginMBT.Paths.Target.MiaoCRE;
      const OwnerRepo = Platform_Of(Url) === "github" ? Owner_Repo_Of(Url) : "";
      if (!OwnerRepo) throw new Error("分批下载只支持 GitHub 仓库，换成 GitHub 上的仓库地址再发一次就行");
      const Br = await this._DBH(Url);
      const RawManifest = Array.isArray(repoInfo?.ultra?.manifest) && repoInfo.ultra.manifest.length > 0 ? null : await AtlasInst.FetchManifest(Url, Br);
      const Entries = RawManifest
        ? RawManifest.entries
        : repoInfo.ultra.manifest.filter((N) => N?.type === "blob" && isSafeRelPath(N.path)).map((N) => ({ path: N.path, sha: N.sha, size: typeof N.size === "number" ? N.size : null }));
      const Source = RawManifest ? RawManifest.source : "trees";
      if (Entries.length === 0) throw new Error("没拿到部署清单，分批下载先停一下，重发一次指令试试");
      let Ledger = await AtlasInst.LoadManifest(Url);
      if (!Ledger || !Array.isArray(Ledger.entries)) Ledger = AtlasInst.NewLedger(Url, Br, Source, Entries);
      Ledger.entries = Entries;
      Ledger.branch = Br;
      Ledger.source = Source;
      await AtlasInst.SaveManifest(Url, Ledger);
      const Plan = await AtlasInst.PlanResume(Url, { entries: Entries }, WorkTree);
      Ledger = (await AtlasInst.LoadManifest(Url)) || Ledger;
      if (!Ledger.done) Ledger.done = {};
      const totalBytes = Plan.pending.reduce((S, Item) => S + (Item.size || 0), 0);
      const startedAt = Date.now();
      let lastQuoteAt = 0;
      let dlBytes = 0;
      let dlElapsedMs = 0;
      const Cbr = Cerberus.getInstance();
      const SID = Cbr.beginSession({
        repo: 0,
        repoName: `Community:${Url}`,
        source: "Community",
        bound: "bounded",
        executionBound: {
          bound: "bounded",
          totalBytes,
          totalCount: Plan.pending.length,
          deterministic: true
        }
      });
      Cbr.pulse(SID, { event: "session-start", state: "running", progress: 0, bytes: 0 });
      let ok = false;
      try {
        if (Plan.pending.length > 0) {
          const Rows = await RawProbeInst.Sweep(undefined, { logger: Hades });
          if (!Rows.some((R) => R?.rawOk)) throw new Error("镜像探测没通过，分批下载先停一下，稍后重试");
          const BatchConcurrency = Resolve_Concurrency(Extract_Net_Facts(Rows));
          const Rst = await LadonInst.Run({
            entries: Plan.pending,
            workTree: WorkTree,
            rawBase: `${Gh_Raw_Base}${OwnerRepo}`,
            branch: Br,
            nodes: Rows,
            ...(BatchConcurrency !== null ? { batchConcurrency: BatchConcurrency } : {}),
            sessionId: SID,
            cerberus: Cbr,
            signal: Signal,
            atlas: AtlasInst,
            ledgerUrl: Url,
            onFileDone: (Entry) => {
              Ledger.done[Entry.path] = Entry.sha;
            },
            onBatchDone: () => {
              Ledger.updatedAt = Date.now();
              return AtlasInst.SaveManifest(Url, Ledger);
            },
            onPulse: async (Info) => {
              taskCtx?.pulse?.();
              Cbr.pulse(SID, { progress: Info.total > 0 ? Info.doneCount / Info.total : 1, bytes: Info.bytes, event: "batch", state: "running", message: `${Info.doneCount}/${Info.total}` });
              const now = Date.now();
              if (!e || totalBytes <= 0 || Info.batchIndex >= Info.batchTotal || now - lastQuoteAt < Progress_Quote_Interval_Ms) return;
              lastQuoteAt = now;
              const elapsedSec = (now - startedAt) / 1000;
              const mbps = elapsedSec > 0 ? Info.bytes / elapsedSec / 1024 ** 2 : 0;
              const remainMinutes = mbps > 0 ? (totalBytes - Info.bytes) / (mbps * 1024 ** 2 * 60) : 0;
              try {
                await Pheme.quote(e, AletheiaInst.SayBatchProgress({ batchIndex: Info.batchIndex, batchTotal: Info.batchTotal, doneBytes: Info.bytes, totalBytes, mbps, remainMinutes }).join("\n"));
              } catch {}
            }
          });
          if (!Rst.success) throw new Error(`分批下载没走完，已完成 ${Rst.doneCount}/${Rst.total}，重发一次会从断点接着下`);

          dlBytes = Rst.bytes || 0;
          dlElapsedMs = Rst.elapsedMs || 0;
        }
        ok = true;
        return { success: true, deployMode: "batch", branch: Br, manifestSource: Source, doneCount: Plan.total, bytes: dlBytes, elapsedMs: dlElapsedMs };
      } finally {
        Cbr.finishSession(SID, ok, { message: ok ? "批次部署会话结束" : "批次部署会话中止" });
      }
    }

    async _batchContentMap(Entries) {
      const contentMap = { gs: 0, sr: 0, zzz: 0, waves: 0, unknown: 0, unknownFolders: [] };
      const CREMap = {};
      const tops = new Map();
      for (const Entry of Entries) {
        const top = String(Entry?.path ?? "").split("/")[0];
        if (!top) continue;
        tops.set(top, (tops.get(top) ?? 0) + 1);
      }
      for (const Dir of tops.keys()) {
        const MN = await Tianshu.NormalizeName(Dir);
        const GmK = MN.exists ? Scan.RsvGmK(MN.mainName) : null;
        if (GmK) {
          contentMap[GmK]++;
          CREMap[Dir] = { gameKey: GmK, mainName: MN.mainName };
        } else {
          contentMap.unknown++;
          contentMap.unknownFolders.push(Dir);
        }
      }
      return { contentMap, CREMap };
    }

    async _registerBatch(Alias, url, FldNm, Plat, OwnNm, DfcInfo) {
      const WorkTree = MiaoPluginMBT.Paths.Target.MiaoCRE;
      const Ledger = await AtlasInst.LoadManifest(url);
      const Entries = Array.isArray(Ledger?.entries) ? Ledger.entries : [];
      const Br = Ledger?.branch || "main";
      const { contentMap, CREMap } = await this._batchContentMap(Entries);
      this.config[Alias] = {
        url,
        folderName: FldNm,
        deployMode: "batch",
        branch: Br,
        workTree: WorkTree,
        structureType: "root",
        platform: Plat,
        ownerName: OwnNm,
        contentMap,
        CREMap,
        installDate: new Date().toISOString(),
        lastSync: new Date().toISOString(),
        ...(DfcInfo ? { default: true, aboutDisplay: DfcInfo.aboutDisplay } : {})
      };
      return await this._syncDirect(Alias, WorkTree, CREMap);
    }

    async _cloneToTemp(Url, TgtP, Signal, depth = 0) {
      const cleanUrl = String(Url || "").trim();
      if (!/^https:\/\/[^\s]+$/i.test(cleanUrl) || cleanUrl.startsWith("-")) throw new Error("仓库地址格式不支持");
      const USx = crypto.randomBytes(4).toString("hex");
      const TP = path.join(MiaoPluginMBT.Paths.TempDownloadPath, `Comm-${USx}`);
      await Ananke.mkdirs(MiaoPluginMBT.Paths.TempDownloadPath).catch(() => {});
      try {
        await MBTPipeControl(
          "git",
          ["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "clone", `--depth=${depth > 0 ? depth : 1}`, "--single-branch", "--", cleanUrl, TP],
          { cwd: YzPath, signal: Signal, caWhitelist: [cleanUrl] },
          DFC.GitTimeout
        );
        await Ananke.obliterate(TgtP).catch(() => {});
        await Ananke.rename(TP, TgtP);
      } catch (Err) {
        await Ananke.obliterate(TP).catch(() => {});
        throw Err;
      }
    }

    async _reinstallSilent(Alias, Entry, Signal) {
      const Url = Entry?.url;
      const FldNm = Entry?.folderName;
      if (!Url || !FldNm) return false;
      const OrigLogger = this.logger;
      this.logger = Silent_Hades;
      await this._loadConfig();
      const TgtP = path.join(this.paths.base, FldNm);
      const Keep = { url: Url, folderName: FldNm, platform: Entry.platform, ownerName: Entry.ownerName, installDate: Entry.installDate, depth: Entry.depth > 0 ? Entry.depth : 1, isShallow: Entry.depth !== 0 };
      const DfcInfo = this._matchDefaultRepoByUrl(Url)?.repoInfo || null;
      await Ananke.obliterate(`${TgtP}.git`).catch(() => {});
      await Ananke.mkdirs(this.paths.base).catch(() => {});
      try {
        if (DfcInfo?.deployMode === "direct") {
          await this._cloneToTemp(Url, TgtP, Signal, Keep.depth);
          const Dr = await this._setupDirect(TgtP);
          this.config[Alias] = {
            ...Keep,
            deployMode: "direct",
            gitDir: Dr.gitDir,
            workTree: Dr.workTree,
            branch: Dr.branch,
            structureType: Dr.structureType,
            contentMap: Dr.contentMap,
            CREMap: Dr.CREMap,
            lastSync: new Date().toISOString(),
            ...(DfcInfo ? { default: true, aboutDisplay: DfcInfo.aboutDisplay } : {}),
            ...(Entry.description !== undefined ? { description: Entry.description } : {}),
            ...(Entry.ownerAvatarUrl !== undefined ? { ownerAvatarUrl: Entry.ownerAvatarUrl } : {})
          };
          await this._saveConfig();
          await this._syncDirect(Alias, Dr.workTree, Dr.CREMap);
          return true;
        }
        await this._cloneToTemp(Url, TgtP, Signal, Keep.depth);
        const { sourcePath, structureType } = await this._ScanStruct(TgtP);
        const { contentMap, CREMap } = await this._analyzeContent(sourcePath);
        this.config[Alias] = {
          ...Keep,
          structureType,
          contentMap,
          lastSync: new Date().toISOString(),
          ...(Entry.default ? { default: true } : {}),
          ...(Entry.aboutDisplay !== undefined ? { aboutDisplay: Entry.aboutDisplay } : {}),
          ...(Entry.description !== undefined ? { description: Entry.description } : {}),
          ...(Entry.ownerAvatarUrl !== undefined ? { ownerAvatarUrl: Entry.ownerAvatarUrl } : {})
        };
        await this._saveConfig();
        await this._syncRepo(Alias, { sourcePath, CREMap });
        return true;
      } catch {
        return false;
      } finally {
        this.logger = OrigLogger;
      }
    }

    async _setupDirect(TgtP) {
      const GitDir = `${TgtP}.git`;
      const MiaoCRE = MiaoPluginMBT.Paths.Target.MiaoCRE;
      const { sourcePath, structureType } = await this._ScanStruct(TgtP);
      const { contentMap, CREMap } = await this._analyzeContent(sourcePath);
      await Ananke.rename(path.join(TgtP, ".git"), GitDir).catch(() => {});
      await Ananke.obliterate(TgtP);
      await MBTPipeControl("git", ["--git-dir", GitDir, "config", "core.bare", "false"], { cwd: YzPath }, 10000);
      await MBTPipeControl("git", ["--git-dir", GitDir, "config", "core.worktree", MiaoCRE], { cwd: YzPath }, 10000);
      await MBTPipeControl("git", ["--git-dir", GitDir, "--work-tree", MiaoCRE, "reset", "--hard", "HEAD"], { cwd: YzPath }, DFC.GitTimeout);
      const BrR = await MBTPipeControl("git", ["--git-dir", GitDir, "symbolic-ref", "--short", "HEAD"], { cwd: YzPath }, 5000);
      const Br = (BrR.stdout || "").trim() || "main";
      return { gitDir: GitDir, workTree: MiaoCRE, branch: Br, structureType, contentMap, CREMap };
    }

    async _syncDirect(Alias, WorkTree, CREMap) {
      try {
        await this._RevertSync(Alias).catch(() => {});
        const DirectCREMap = {};
        for (const [CN, Info] of Object.entries(CREMap)) {
          if (Info.gameKey === "zzz" || Info.gameKey === "waves") DirectCREMap[CN] = Info;
        }
        const TgtP = { zzz: MiaoPluginMBT.Paths.Target.ZZZCRE, waves: MiaoPluginMBT.Paths.Target.WavesCRE };
        const { STask, SMfst } = await Scan.CrawlImg(WorkTree, Alias, TgtP, DirectCREMap);
        if (STask.length > 0) await Ananke.dispatchSync(STask, this.logger);
        await this._saveSyncManifest(Alias, SMfst);
        if (this.config[Alias]) this.config[Alias].lastSync = new Date().toISOString();
        return { success: true, syncedCount: STask.length };
      } catch (e) {
        this.logger.E(`直连同步失败 [${Alias}]:`, e);
        return { success: false, syncedCount: 0 };
      }
    }

    async _updateDirect(Alias, Signal) {
      const { gitDir, workTree, branch, CREMap } = this.config[Alias];
      const Opts = Signal ? { cwd: YzPath, signal: Signal } : { cwd: YzPath };
      const fetchArgs = isShallowGitDir(gitDir) ? ["--git-dir", gitDir, "fetch", "--depth=1", "origin", branch] : ["--git-dir", gitDir, "fetch", "origin", branch];
      await MBTPipeControl("git", fetchArgs, Opts, DFC.PullTimeout);
      await MBTPipeControl("git", ["--git-dir", gitDir, "--work-tree", workTree, "reset", "--hard", "FETCH_HEAD"], Opts, DFC.GitTimeout);
      await MBTPipeControl("git", ["--git-dir", gitDir, "gc", "--prune=now"], Opts, Direct_Gc_Timeout_Ms).catch(() => {});
      return await this._syncDirect(Alias, workTree, CREMap);
    }

    async _updateBatch(Alias, Signal, taskCtx, e = null) {
      const Cfg = this.config[Alias];
      const { url, workTree } = Cfg;
      const Br = Cfg.branch || (await this._DBH(url));
      const OwnerRepo = Platform_Of(url) === "github" ? Owner_Repo_Of(url) : "";
      if (!OwnerRepo) throw new Error("分批更新只支持 GitHub 仓库，换成 GitHub 上的仓库地址再发一次就行");
      const New = await AtlasInst.FetchManifest(url, Br);
      if (!New || !Array.isArray(New.entries) || New.entries.length === 0) throw new Error("没拿到部署清单，分批更新先停一下，重发一次指令试试");
      let Ledger = await AtlasInst.LoadManifest(url);
      if (!Ledger || !Array.isArray(Ledger.entries)) Ledger = AtlasInst.NewLedger(url, Br, New.source, New.entries);
      if (!Ledger.done) Ledger.done = {};
      const { added, changed, removed } = AtlasInst.Diff({ entries: Ledger.entries }, { entries: New.entries });
      for (const P of removed) {
        delete Ledger.done[P];
        const safePath = Safe_Join(workTree, P);
        if (safePath) await Ananke.obliterate(safePath).catch(() => {});
      }
      const Need = [...added, ...changed];
      let dlBytes = 0;
      let dlElapsedMs = 0;
      if (Need.length > 0) {
        const totalBytes = Need.reduce((S, Item) => S + (Item.size || 0), 0);
        const startedAt = Date.now();
        let lastQuoteAt = 0;
        const Rows = await RawProbeInst.Sweep(undefined, { logger: this.logger });
        if (!Rows.some((R) => R?.rawOk)) throw new Error("镜像探测没通过，分批更新先停一下，稍后重试");
        const BatchConcurrency = Resolve_Concurrency(Extract_Net_Facts(Rows));
        const Cbr = Cerberus.getInstance();
        const SID = Cbr.beginSession({ repo: 0, repoName: `Community:${url}`, source: "Community" });
        Cbr.pulse(SID, { event: "session-start", state: "running", progress: 0, bytes: 0 });
        let ok = false;
        try {
          const Rst = await LadonInst.Run({
            entries: Need,
            workTree,
            rawBase: `${Gh_Raw_Base}${OwnerRepo}`,
            branch: Br,
            nodes: Rows,
            ...(BatchConcurrency !== null ? { batchConcurrency: BatchConcurrency } : {}),
            sessionId: SID,
            cerberus: Cbr,
            signal: Signal,
            atlas: AtlasInst,
            ledgerUrl: url,
            onFileDone: (Entry) => {
              Ledger.done[Entry.path] = Entry.sha;
            },
            onBatchDone: () => {
              Ledger.updatedAt = Date.now();
              return AtlasInst.SaveManifest(url, Ledger);
            },
            onPulse: async (Info) => {
              taskCtx?.pulse?.();
              Cbr.pulse(SID, { progress: Info.total > 0 ? Info.doneCount / Info.total : 1, bytes: Info.bytes, event: "batch", state: "running", message: `${Info.doneCount}/${Info.total}` });
              const now = Date.now();
              if (!e || totalBytes <= 0 || Info.batchIndex >= Info.batchTotal || now - lastQuoteAt < Progress_Quote_Interval_Ms) return;
              lastQuoteAt = now;
              const elapsedSec = (now - startedAt) / 1000;
              const mbps = elapsedSec > 0 ? Info.bytes / elapsedSec / 1024 ** 2 : 0;
              const remainMinutes = mbps > 0 ? (totalBytes - Info.bytes) / (mbps * 1024 ** 2 * 60) : 0;
              try {
                await Pheme.quote(e, AletheiaInst.SayBatchProgress({ batchIndex: Info.batchIndex, batchTotal: Info.batchTotal, doneBytes: Info.bytes, totalBytes, mbps, remainMinutes }).join("\n"));
              } catch {}
            }
          });
          if (!Rst.success) throw new Error(`分批更新没走完，已完成 ${Rst.doneCount}/${Rst.total}，重发一次会从断点接着下`);
          dlBytes = Rst.bytes || 0;
          dlElapsedMs = Rst.elapsedMs || 0;
          ok = true;
        } finally {
          Cbr.finishSession(SID, ok, { message: ok ? "批次更新会话结束" : "批次更新会话中止" });
        }
      }
      Ledger.entries = New.entries;
      Ledger.branch = Br;
      Ledger.source = New.source;
      Ledger.updatedAt = Date.now();
      await AtlasInst.SaveManifest(url, Ledger);
      const { contentMap, CREMap } = await this._batchContentMap(New.entries);
      Cfg.contentMap = contentMap;
      Cfg.CREMap = CREMap;
      Cfg.branch = Br;
      const { syncedCount } = await this._syncDirect(Alias, workTree, CREMap);
      return { added: added.length, changed: changed.length, removed: removed.length, syncedCount, bytes: dlBytes, elapsedMs: dlElapsedMs };
    }

    async _revertDirect(Alias) {
      const { gitDir, workTree } = this.config[Alias];
      try {
        const R = await MBTPipeControl("git", ["--git-dir", gitDir, "ls-files"], { cwd: YzPath }, 30000);
        const Files = (R.stdout || "").trim().split("\n").filter(Boolean);
        await Promise.all(
          Files.map((f) => {
            const safeFile = Safe_Join(workTree, f);
            return safeFile ? Ananke.obliterate(safeFile).catch(() => {}) : Promise.resolve();
          })
        );
        const Dirs = await Ananke.readDir(workTree).catch(() => []);
        await Promise.all(
          Dirs.filter((d) => d.isDirectory()).map(async (d) => {
            try {
              const safeDir = Safe_Join(workTree, d.name);
              if (!safeDir) return;
              const entries = await Ananke.readDir(safeDir);
              if (entries.length === 0) await Ananke.obliterate(safeDir);
            } catch {}
          })
        );
      } catch {}
      void MiaoPluginMBT?._refreshPanelSource?.(this.logger, true)?.catch?.(() => {});
      await this._RevertSync(Alias).catch(() => {});
      await Ananke.obliterate(gitDir).catch(() => {});
    }

    _buildAnalysisCapsules(CMap) {
      return Scan.BldCaps(CMap);
    }

    _buildRepoView(Alias, Info) {
      const NotIns = !!Info.notInstalled;
      const Plat = (Info.platform || Platform_Of(Info.url)).replace(/\.(com|org|net)$/i, "");
      const HvRcog = !NotIns && Scan.HvRcog(Info.contentMap);
      const FmtDt = (Iso) => {
        if (!Iso) return "N/A";
        return new Date(Iso).toLocaleString("zh-CN", { year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
      };
      return {
        alias: Alias,
        url: Info.url || "",
        platform: Plat,
        default: !!Info.default,
        notInstalled: NotIns,
        ownerName: Info.ownerName || "未知作者",
        ownerAvatarUrl: Info.ownerAvatarUrl || "",
        aboutDisplay: Info.aboutDisplay || "",
        description: Info.description || "",
        contentMap: Info.contentMap || {},
        hasRecognized: HvRcog,
        CommRepoSize: NotIns ? "N/A" : Info.CommRepoSize || "N/A",
        filesCount: Number(Info.filesCount) || 0,
        CommInsDate: NotIns ? "未安装" : FmtDt(Info.installDate),
        CommLastSync: NotIns ? "N/A" : FmtDt(Info.lastSync)
      };
    }

    async _CommOps(e, Title, Alias, SyncCnt, finish = null) {
      try {
        const RpIf = this.config[Alias];
        if (!RpIf) return;
        let RepoSize = "N/A";
        try {
          if (RpIf.folderName) {
            const BasePath = RpIf.deployMode === "direct" ? `${path.join(this.paths.base, RpIf.folderName)}.git` : path.join(this.paths.base, RpIf.folderName);
            const Sz = (await MiaoPluginMBT.MeasureDirs([{ key: Alias, dir: BasePath }]))[Alias]?.size ?? 0;
            RepoSize = await Ananke.measure(Sz, true);
          }
        } catch {}
        const FmtSync = (Iso) => {
          if (!Iso) return "N/A";
          const D = new Date(Iso);
          if (Number.isNaN(D.getTime())) return "N/A";
          const P = (N) => String(N).padStart(2, "0");
          return `${D.getFullYear()}-${P(D.getMonth() + 1)}-${P(D.getDate())} ${P(D.getHours())}:${P(D.getMinutes())}`;
        };
        const finView = finish ? AletheiaInst.FinishView({ filesCount: SyncCnt, elapsedMinutes: finish.elapsedMinutes, trafficBytes: finish.trafficBytes }) : null;
        const VP = {
          title: Title,
          alias: Alias,
          syncedCount: SyncCnt,
          url: RpIf.url,
          ownerName: RpIf.ownerName || "未知作者",
          ownerAvatarUrl: RpIf.ownerAvatarUrl || "",
          repoSize: RepoSize,
          lastSyncText: FmtSync(RpIf.lastSync),
          analysisCapsules: this._buildAnalysisCapsules(RpIf.contentMap || {}),
          elapsedText: finView && finView.elapsedText !== "N/A" ? finView.elapsedText : "",
          trafficText: finView && finView.trafficText !== "N/A" ? finView.trafficText : ""
        };
        const ImgB = await Morpheus.shot("Comm-Ops", {
          tplName: "community/comm_ops.html",
          data: VP,
          logger: this.logger,
          width: 796,
          pageBoundingRect: { selector: "body" },
          Transparent_Background: true,
          MorpheusSignal: true
        });
        const FB = `${Title} · [${Alias}] 同步了 ${SyncCnt} 个文件`;
        if (ImgB) await Pheme.img(e, ImgB, FB, this.logger);
        else await Pheme.quote(e, FB);
      } catch (Err) {
        this.logger.E("图片生成失败:", Err);
        await Pheme.quote(e, `${Title} · [${Alias}] 同步了 ${SyncCnt} 个文件`);
      }
    }

    static async HeadlessInstall(params = {}) {
      const { url, alias, signal = null, onStage = null } = params;
      const stage = (name, progress, detail = "") => {
        if (typeof onStage === "function") onStage({ stage: name, progress, detail });
      };
      if (!url) throw new Error("还没给仓库地址，形如 https://github.com/user/repo:简称");
      const inst = Object.create(CommunityMBT.prototype);
      inst.logger = Resolve_Hades(ctx);
      inst.paths = { base: path.join(YzPath, "resources", "CowCoos", "Communitys") };
      inst.paths.Config = path.join(inst.paths.base, "Config.json");
      inst.config = {};
      inst.mutex = CommunityMBT.mutex;
      inst.taskQueue = CommunityMBT.taskQueue;
      if (!(await inst.initMBT(null))) throw new Error("主插件还没启动好，暂时装不了，稍后再试一次。");
      await inst._loadConfig();
      const { url: rUrl, alias: rAlias, isHG, OwnNm, Plat } = inst._resolveRepoInfo(alias ? `${url}:${alias}` : url);
      if (inst.config[rAlias]) throw new Error(`图库 [${rAlias}] 已经装过了，想换地址的话先发 #咕咕牛卸载 ${rAlias} 再装一次。`);
      inst._checkDup(rUrl);
      const FldNm = crypto.createHash("md5").update(rUrl).digest("hex").substring(0, 8);
      const TgtP = path.join(inst.paths.base, FldNm);
      const DfcInfo = inst._matchDefaultRepoByUrl(rUrl)?.repoInfo || defaultRepos?.[rAlias] || null;
      const Ultra = await inst._resolveUltraLarge(rUrl);
      const Verdict = await inst.ResolveTransportVerdict(DfcInfo, Ultra.isUltraLarge, { sizeBytes: Ultra.sizeBytes });
      const RpRf = { ...(DfcInfo || {}), transport: Verdict.transport, bound: Verdict.bound, executionBound: Verdict.executionBound, ultra: Ultra };
      if (RpRf.transport === "abort") throw new Error("磁盘可用空间不够，这次安装先停下了。清出一些空间再发一次就行。");
      await Ananke.mkdirs(inst.paths.base);
      stage("clone", 5, `正在拉取 ${rUrl}`);
      const DlRst = isHG ? await inst._DLGitHubRepo(null, rUrl, TgtP, signal, RpRf, null, null) : null;
      if (!isHG) await inst._cloneToTemp(rUrl, TgtP, signal);
      if (signal?.aborted) throw new Error("这次任务先取消了，想继续的话再发一次就行。");
      stage("clone", 55, "仓库拉取完成");
      await MiaoPluginMBT.MetaHub.AC(true);
      stage("analyze", 65, "正在整理图库结构");
      let syncedCount;
      if (RpRf.transport === "batch" && RpRf.ultra?.isUltraLarge) {
        ({ syncedCount } = await inst._registerBatch(rAlias, rUrl, FldNm, Plat, OwnNm, DfcInfo));
      } else if (DfcInfo?.deployMode === "direct") {
        const Dr = await inst._setupDirect(TgtP);
        inst.config[rAlias] = {
          url: rUrl, folderName: FldNm, deployMode: "direct",
          gitDir: Dr.gitDir, workTree: Dr.workTree, branch: Dr.branch,
          structureType: Dr.structureType, platform: Plat, ownerName: OwnNm,
          contentMap: Dr.contentMap,
          installDate: new Date().toISOString(), lastSync: new Date().toISOString(),
          ...(DfcInfo ? { default: true, aboutDisplay: DfcInfo.aboutDisplay } : {})
        };
        ({ syncedCount } = await inst._syncDirect(rAlias, Dr.workTree, Dr.CREMap));
      } else {
        const { sourcePath, structureType } = await inst._ScanStruct(TgtP);
        const { contentMap, CREMap } = await inst._analyzeContent(sourcePath);
        inst.config[rAlias] = {
          url: rUrl, folderName: FldNm, structureType, platform: Plat, ownerName: OwnNm, contentMap,
          installDate: new Date().toISOString(), lastSync: new Date().toISOString(),
          ...(DfcInfo ? { default: true, aboutDisplay: DfcInfo.aboutDisplay } : {})
        };
        stage("sync", 80, "正在同步图片");
        ({ syncedCount } = await inst._syncRepo(rAlias, { sourcePath, CREMap }));
      }
      const Meta = await inst._CommMetaAC(rUrl, Plat);
      inst.config[rAlias].description = Meta.description;
      inst.config[rAlias].ownerAvatarUrl = Meta.ownerAvatarUrl;
      await inst._saveConfig();
      stage("done", 100, AletheiaInst.SayFinish({ alias: rAlias, filesCount: syncedCount, elapsedMinutes: (DlRst?.elapsedMs || 0) / 60000, trafficBytes: DlRst?.bytes || 0 }).join("\n"));
      return { ok: true, alias: rAlias, url: rUrl, syncedCount };
    }

    async CommIns(e) {
      if (!(await this.initMBT(e))) return true;
      let currentRpRf = null;
      try {
        const Inp = e.msg.replace(/^#咕咕牛安装\s*/i, "").trim();
        if (!Inp) return true;
        const DfcRp = defaultRepos?.[Inp];
        if (DfcRp) {
          const { url, alias, isHG, OwnNm, Plat } = this._resolveRepoInfo(`${DfcRp.url}:${Inp}`);
          const FldNm = crypto.createHash("md5").update(url).digest("hex").substring(0, 8);
          const TgtP = path.join(this.paths.base, FldNm);
          await this.taskQueue.run(
            async (Signal, ctx) => {
              await this._loadConfig();
              if (this.config[alias]) {
                await Pheme.quote(e, `图库 [${alias}] 已经装过了，不用再装一次。`);
                ctx.markNoOp();
                return;
              }
              this._checkDup(url);
              const Ultra = await this._resolveUltraLarge(url);
              if (Ultra.notFound) {
                await Pheme.quote(e, "没找到这个图库仓库：确认一下地址有没有写错，或者仓库是不是公开的。");
                ctx.markNoOp();
                return;
              }
              const Verdict = await this.ResolveTransportVerdict(DfcRp, Ultra.isUltraLarge, { sizeBytes: Ultra.sizeBytes });
              const RpRf = { ...DfcRp, transport: Verdict.transport, bound: Verdict.bound, executionBound: Verdict.executionBound, ultra: Ultra };
              currentRpRf = RpRf;
              if (RpRf.transport === "abort") {
                await Pheme.quote(e, `这次安装没能完成。\n原因：磁盘可用空间不够。`);
                ctx.markNoOp();
                return;
              }
              if (!(await this._warnLargeRepo(e, alias, RpRf, ctx))) {
                ctx.markNoOp();
                return;
              }
              const Assess = await this._assessDevice(e, url, RpRf, ctx);
              if (!Assess.pass) return;
              await Ananke.mkdirs(this.paths.base);
              const DlRst = isHG ? await this._DLGitHubRepo(e, url, TgtP, Signal, RpRf, Assess.interacted ? null : Assess.chain, ctx) : null;
              if (!isHG) await this._cloneToTemp(url, TgtP, Signal);
              await MiaoPluginMBT.MetaHub.AC(true);
              let syncedCount;
              if (RpRf.transport === "batch" && RpRf.ultra?.isUltraLarge) {
                ({ syncedCount } = await this._registerBatch(alias, url, FldNm, Plat, OwnNm, DfcRp));
              } else if (DfcRp.deployMode === "direct") {
                const Dr = await this._setupDirect(TgtP);
                this.config[alias] = {
                  url,
                  folderName: FldNm,
                  deployMode: "direct",
                  gitDir: Dr.gitDir,
                  workTree: Dr.workTree,
                  branch: Dr.branch,
                  structureType: Dr.structureType,
                  platform: Plat,
                  ownerName: OwnNm,
                  contentMap: Dr.contentMap,
                  CREMap: Dr.CREMap,
                  installDate: new Date().toISOString(),
                  lastSync: new Date().toISOString(),
                  default: true,
                  aboutDisplay: DfcRp.aboutDisplay
                };
                ({ syncedCount } = await this._syncDirect(alias, Dr.workTree, Dr.CREMap));
              } else {
                const { sourcePath, structureType } = await this._ScanStruct(TgtP);
                const { contentMap, CREMap } = await this._analyzeContent(sourcePath);
                this.config[alias] = {
                  url,
                  folderName: FldNm,
                  structureType,
                  platform: Plat,
                  ownerName: OwnNm,
                  contentMap,
                  installDate: new Date().toISOString(),
                  lastSync: new Date().toISOString(),
                  default: true,
                  aboutDisplay: DfcRp.aboutDisplay
                };
                ({ syncedCount } = await this._syncRepo(alias, { sourcePath, CREMap }));
              }
              const Meta = await this._CommMetaAC(url, Plat);
              this.config[alias].description = Meta.description;
              this.config[alias].ownerAvatarUrl = Meta.ownerAvatarUrl;
              await this._saveConfig();
              await this._CommOps(e, "安装完成", alias, syncedCount, DlRst ? { elapsedMinutes: (DlRst.elapsedMs || 0) / 60000, trafficBytes: DlRst.bytes || 0 } : null);
            },
            { id: `CommIns:${alias}`, ttl: DFC.CommTTL, priority: 10, taskLabel: `安装 ${alias}`, e }
          );
          return true;
        }
        const { url, alias, isHG, OwnNm, Plat, depth } = this._resolveRepoInfo(Inp);
        const FldNm = crypto.createHash("md5").update(url).digest("hex").substring(0, 8);
        const TgtP = path.join(this.paths.base, FldNm);
        const MtDfc = this._matchDefaultRepoByUrl(url);
        const DfcInfo = MtDfc?.repoInfo || defaultRepos?.[alias] || null;
        await this.taskQueue.run(
          async (Signal, ctx) => {
            await this._loadConfig();
            if (this.config[alias]) {
              await Pheme.quote(e, `图库 [${alias}] 已经装过了，不用再装一次。`);
              ctx.markNoOp();
              return;
            }
            if (MtDfc && MtDfc.alias !== alias && this.config[MtDfc.alias]) {
              await Pheme.quote(e, `内置图库 [${MtDfc.alias}] 装好了。`);
              ctx.markNoOp();
              return;
            }
            if (MtDfc && MtDfc.alias !== alias) await Pheme.quote(e, `这个是内置图库 [${MtDfc.alias}]：${MtDfc.repoInfo.aboutDisplay || ""}，会按内置镜像来装。`);
            this._checkDup(url);
            const Ultra = await this._resolveUltraLarge(url);
            if (Ultra.notFound) {
              await Pheme.quote(e, "没找到这个图库仓库：确认一下地址有没有写错，或者仓库是不是公开的。");
              ctx.markNoOp();
              return;
            }
            const Verdict = await this.ResolveTransportVerdict(DfcInfo, Ultra.isUltraLarge, { sizeBytes: Ultra.sizeBytes, pinnedDepth: depth > 0 ? depth : undefined });
            const RpRf = { ...(DfcInfo || {}), transport: Verdict.transport, bound: Verdict.bound, executionBound: Verdict.executionBound, ultra: Ultra };
            currentRpRf = RpRf;
            if (RpRf.transport === "abort") {
              await Pheme.quote(e, `这次安装没能完成。\n原因：磁盘可用空间不够。`);
              ctx.markNoOp();
              return;
            }
            if (!(await this._warnLargeRepo(e, alias, RpRf, ctx))) {
              ctx.markNoOp();
              return;
            }
            const Assess = await this._assessDevice(e, url, RpRf, ctx);
            if (!Assess.pass) return;
            await Ananke.mkdirs(this.paths.base);
            const DlRst = isHG ? await this._DLGitHubRepo(e, url, TgtP, Signal, RpRf, Assess.interacted ? null : Assess.chain, ctx) : null;
            if (!isHG) await this._cloneToTemp(url, TgtP, Signal, depth);
            await MiaoPluginMBT.MetaHub.AC(true);
            let syncedCount;
            if (RpRf.transport === "batch" && RpRf.ultra?.isUltraLarge) {
              ({ syncedCount } = await this._registerBatch(alias, url, FldNm, Plat, OwnNm, DfcInfo));
            } else if (DfcInfo?.deployMode === "direct") {
              const Dr = await this._setupDirect(TgtP);
              this.config[alias] = {
                url, folderName: FldNm, deployMode: "direct",
                gitDir: Dr.gitDir, workTree: Dr.workTree, branch: Dr.branch,
                structureType: Dr.structureType,
                platform: Plat, ownerName: OwnNm,
                depth: depth || 1, isShallow: depth !== 0,
                contentMap: Dr.contentMap,
                CREMap: Dr.CREMap,
                installDate: new Date().toISOString(),
                lastSync: new Date().toISOString(),
                ...(DfcInfo ? { default: true, aboutDisplay: DfcInfo.aboutDisplay } : {})
              };
              ({ syncedCount } = await this._syncDirect(alias, Dr.workTree, Dr.CREMap));
            } else {
              const { sourcePath, structureType } = await this._ScanStruct(TgtP);
              const { contentMap, CREMap } = await this._analyzeContent(sourcePath);
              this.config[alias] = {
                url, folderName: FldNm, structureType,
                platform: Plat, ownerName: OwnNm, contentMap,
                depth: depth || 1, isShallow: depth !== 0,
                installDate: new Date().toISOString(),
                lastSync: new Date().toISOString(),
                ...(DfcInfo ? { default: true, aboutDisplay: DfcInfo.aboutDisplay } : {})
              };
              ({ syncedCount } = await this._syncRepo(alias, { sourcePath, CREMap }));
            }
            const Meta = await this._CommMetaAC(url, Plat);
            this.config[alias].description = Meta.description;
            this.config[alias].ownerAvatarUrl = Meta.ownerAvatarUrl;
            await this._saveConfig();
            await this._CommOps(e, "安装完成", alias, syncedCount, DlRst ? { elapsedMinutes: (DlRst.elapsedMs || 0) / 60000, trafficBytes: DlRst.bytes || 0 } : null);
          },
          { id: `CommIns:${alias}`, ttl: DFC.CommTTL, priority: 10, taskLabel: `安装 ${alias}`, e }
        );
      } catch (Err) {
        if (Err?.code === "Queue_Full") {
          await Pheme.quote(e, "排队的任务有点多，稍后再发一次就行。");
          return true;
        }
        this.logger.E("安装失败:", Err);
        let Inf = null;
        try {
          Inf = this._resolveRepoInfo(e.msg);
          const FldNm = crypto.createHash("md5").update(Inf.url).digest("hex").substring(0, 8);
          await Ananke.obliterate(path.join(this.paths.base, FldNm));
          await Ananke.obliterate(`${path.join(this.paths.base, FldNm)}.git`).catch(() => {});
        } catch {}
        let suspendLines = null;
        try {
          const Ledger = await AtlasInst.LoadManifest(Inf.url);
          if (Array.isArray(Ledger?.entries) && Ledger.entries.length > 0) {
            const totalBytes = Ledger.entries.reduce((S, Item) => S + (Item.size || 0), 0);
            const doneBytes = Ledger.entries.filter((Item) => (Ledger.done || {})[Item.path] === Item.sha).reduce((S, Item) => S + (Item.size || 0), 0);
            suspendLines = totalBytes > 0 ? AletheiaInst.SaySuspend({ doneBytes, totalBytes }) : null;
          }
        } catch {}
        await Pheme.quote(e, suspendLines ? suspendLines.join("\n") : "这次安装没能完成。重发一次 #咕咕牛安装 再试试，还是不行的话看下后台日志。");
        const transDesc = currentRpRf?.transport === "batch" ? "分批下载" : currentRpRf?.transport === "clone" ? "整仓克隆" : currentRpRf?.transport === "abort" ? "评估中止" : "自动选择";
        const ctxInfo = `图库：${Inf?.alias || "未知"} | 来源：${Inf?.url || ""} | 下载方式：${transDesc}`;
        await DocHub.report(e, "安装社区图库", Err, ctxInfo, this.logger);
      }
      return true;
    }

    async CommSync(e) {
      if (!(await this.initMBT(e))) return true;
      const Mt = e.msg.match(/^#咕咕牛更新\s*(.+)$/i);
      if (!Mt) return true;
      const Alias = Mt[1].trim();
      try {
        await this.taskQueue.run(
          async (Signal, ctx) => {
            try {
              await this._loadConfig();
              const IsA = Alias.toLowerCase() === "全部";
              const Tgts = IsA ? Object.keys(this.config) : [Alias];
              if (!IsA && !this.config[Alias]) throw new Error(`没有找到简称 [${Alias}] 的图库，发 #咕咕牛列表 可以看看已装的都有哪些。`);
              if (Tgts.length === 0) throw new Error("现在还没有安装任何图库，先发 #咕咕牛安装 https://github.com/user/repo:简称 装一个，再来更新全部。");
              await Pheme.quote(e, `好的，开始更新 ${Alias}`);
              for (const A of Tgts) {
                try {
                  const Info = this.config[A];
                  const { url, platform } = Info;
                  if (Info.deployMode === "direct") {
                    const { syncedCount } = await this._updateDirect(A);
                    const Meta = await this._CommMetaAC(url, platform || Platform_Of(url));
                    if (Meta.description) Info.description = Meta.description;
                    if (Meta.ownerAvatarUrl) Info.ownerAvatarUrl = Meta.ownerAvatarUrl;
                    await this._saveConfig();
                    await this._CommOps(e, "更新完成", A, syncedCount);
                  } else if (Info.deployMode === "batch") {
                    const Rst = await this._updateBatch(A, Signal, ctx, e);
                    const Meta = await this._CommMetaAC(url, platform || Platform_Of(url));
                    if (Meta.description) Info.description = Meta.description;
                    if (Meta.ownerAvatarUrl) Info.ownerAvatarUrl = Meta.ownerAvatarUrl;
                    await this._saveConfig();
                    await this._CommOps(e, "更新完成", A, Rst.syncedCount, { elapsedMinutes: (Rst.elapsedMs || 0) / 60000, trafficBytes: Rst.bytes || 0 });
                  } else {
                    const RpP = path.join(this.paths.base, Info.folderName);
                    await UpdateRepo(MBTPipeControl, RpP, { timeoutMs: DFC.PullTimeout });
                    const { sourcePath } = await this._ScanStruct(RpP);
                    const { contentMap, CREMap } = await this._analyzeContent(sourcePath);
                    this.config[A].contentMap = contentMap;
                    const Meta = await this._CommMetaAC(url, platform || Platform_Of(url));
                    if (Meta.description) this.config[A].description = Meta.description;
                    if (Meta.ownerAvatarUrl) this.config[A].ownerAvatarUrl = Meta.ownerAvatarUrl;
                    const { syncedCount } = await this._syncRepo(A, { sourcePath, CREMap });
                    await this._saveConfig();
                    await this._CommOps(e, "更新完成", A, syncedCount);
                  }
                } catch (Err) {
                  await DocHub.report(e, `更新社区图库 ${A}`, Err, "", this.logger);
                }
              }
            } catch (Err) {
              await DocHub.report(e, "更新社区图库", Err, "", this.logger);
              await Pheme.quote(e, "这次更新没走完，稍后再发一次 #咕咕牛更新 <简称> 试试；简称不确定的话先发 #咕咕牛列表 对一下。");
            }
          },
          { id: `CommSync:${Alias}`, ttl: DFC.CommTTL, priority: 10, taskLabel: `更新 ${Alias}`, e }
        );
      } catch (Err) {
        if (Err?.code === "Queue_Full") {
          await Pheme.quote(e, "排队的任务有点多，稍后再发一次就行。");
        } else if (Err?.code !== "TTL_Expired") {
          await DocHub.report(e, `更新社区图库 ${Alias}`, Err, "队列等待出了点问题", this.logger);
          await Pheme.quote(e, "更新时出了点问题，稍后再发一次 #咕咕牛更新 <简称> 试试。");
        }
      }
      return true;
    }

    async CommUn(e) {
      if (!(await this.initMBT(e))) return true;
      const Alias = e.msg.match(/^#咕咕牛卸载\s*(.+)$/i)?.[1]?.trim();
      if (!Alias) return true;
      try {
        await this.taskQueue.run(
          async () => {
            try {
              await this._loadConfig();
              const RpIf = this.config[Alias];
              if (!RpIf) throw new Error(`没有找到简称 [${Alias}] 的图库，发 #咕咕牛列表 可以看看已装的都有哪些。`);
              await Pheme.quote(e, `好的，正在卸载 ${Alias} 并清理文件...`);
              if (RpIf.deployMode === "direct") {
                await this._revertDirect(Alias);
              } else if (RpIf.deployMode === "batch") {
                await this._RevertSync(Alias);
                await Ananke.obliterate(path.join(this.paths.base, `${RpIf.folderName}_deploy_manifest.json`)).catch(() => {});
              } else {
                await this._RevertSync(Alias);
                await Ananke.obliterate(path.join(this.paths.base, RpIf.folderName));
              }
              delete this.config[Alias];
              await this._saveConfig();
              await Pheme.quote(e, `社区图库 [${Alias}] 已经卸载干净了。`);
            } catch (Err) {
              await DocHub.report(e, "卸载社区图库", Err, "", this.logger);
            }
          },
          { id: `CommUn:${Alias}`, ttl: 120000, priority: 10, taskLabel: `卸载 ${Alias}`, e }
        );
      } catch (Err) {
        if (Err?.code === "Queue_Full") {
          await Pheme.quote(e, "排队的任务有点多，稍后再发一次就行。");
        } else if (Err?.code !== "TTL_Expired") {
          await DocHub.report(e, `卸载社区图库 ${Alias}`, Err, "队列等待出了点问题", this.logger);
          await Pheme.quote(e, "这次卸载没走完，稍后再发一次 #咕咕牛卸载 <简称> 试试。");
        }
      }
      return true;
    }

    async CommList(e) {
      if (!(await this.initMBT(e))) return true;
      try {
        await this.mutex.run(
          async () => {
            await this._loadConfig();
            const DspC = { ...this.config };
            Object.entries(defaultRepos || {}).forEach(([Alias, Info]) => {
              if (!DspC[Alias]) DspC[Alias] = { ...Info, notInstalled: true };
            });
            const RpLst = await Promise.all(
              Object.entries(DspC).map(async ([Alias, Info]) => {
                let RpSz = "N/A";
                try {
                  if (!Info.notInstalled && Info.folderName) {
                    const BasePath = Info.deployMode === "direct"
                      ? `${path.join(this.paths.base, Info.folderName)}.git`
                      : path.join(this.paths.base, Info.folderName);
                    const Sz = (await MiaoPluginMBT.MeasureDirs([{ key: Alias, dir: BasePath }]))[Alias]?.size ?? 0;
                    RpSz = await Ananke.measure(Sz, true);
                  }
                } catch {}
                let filesCount = 0;
                try {
                  if (Info.deployMode === "batch") {
                    const Ledger = await AtlasInst.LoadManifest(Info.url);
                    filesCount = Array.isArray(Ledger?.entries) ? Ledger.entries.length : 0;
                  }
                } catch {}
                return this._buildRepoView(Alias, { ...Info, CommRepoSize: RpSz, filesCount });
              })
            );
            RpLst.sort((A, B) => {
              const AD = A.default ? 1 : 0,
                BD = B.default ? 1 : 0;
              if (AD !== BD) return BD - AD;
              if (AD && BD) {
                const AO = defaultRepos?.[A.alias]?.order || 0;
                const BO = defaultRepos?.[B.alias]?.order || 0;
                if (AO !== BO) return AO - BO;
              }
              return A.alias.localeCompare(B.alias, "zh-CN");
            });
            const VP = { repos: RpLst };
            const ImgB = await Morpheus.shot("Comm-List", {
              tplName: "community/comm_list.html",
              data: VP,
              logger: this.logger,
              width: 856,
              pageBoundingRect: { selector: "body" },
              Transparent_Background: true,
              MorpheusSignal: true
            });
            if (ImgB) await Pheme.img(e, ImgB, `图库列表（共 ${RpLst.length} 个）`, this.logger);
            else throw new Error("列表没生成出来，稍后再发一次试试");

            await common.sleep(2000);
            const CtRp = RpLst.filter((R) => !R.default && !R.notInstalled);
            if (CtRp.length > 0) {
              const forwardList = [];
              forwardList.push(`『咕咕牛』自定义图库列表（共 ${CtRp.length} 个）`);
              for (const Repo of CtRp) {
                const lines = [];
                lines.push(`[${Repo.alias}] ${Repo.ownerName || "未知作者"}`);
                lines.push(`来源：${Repo.url}`);
                const tags = [];
                if (Repo.contentMap.gs > 0) tags.push(`原神 ${Repo.contentMap.gs}`);
                if (Repo.contentMap.sr > 0) tags.push(`星铁 ${Repo.contentMap.sr}`);
                if (Repo.contentMap.zzz > 0) tags.push(`绝区零 ${Repo.contentMap.zzz}`);
                if (Repo.contentMap.waves > 0) tags.push(`鸣潮 ${Repo.contentMap.waves}`);
                if (Repo.contentMap.unknown > 0) tags.push(`未识别 ${Repo.contentMap.unknown}`);
                if (tags.length > 0) lines.push(`内容：${tags.join(" | ")}`);
                if (Repo.filesCount > 0) lines.push(`体积：${Repo.CommRepoSize} · ${Repo.filesCount} 个文件`);
                else lines.push(`体积：${Repo.CommRepoSize}`);
                lines.push(`安装：${Repo.CommInsDate}`);
                lines.push(`同步：${Repo.CommLastSync}`);
                forwardList.push(lines.join("\n"));
              }
              const ok = await Pheme.forward(e, forwardList, "自定义图库列表");
              if (!ok) {
                for (const txt of forwardList) {
                  await Pheme.quote(e, txt);
                  await common.sleep(300);
                }
              }
            }
          },
          { priority: 20 }
        );
      } catch (Err) {
        await DocHub.report(e, "社区图库列表", Err, "", this.logger);
        await Pheme.quote(e, "列表没取到，稍后再发一次 #咕咕牛列表 试试。");
      }
      return true;
    }
  }

  let terminated = false;
  const Terminate = async () => {
    if (terminated) return;
    terminated = true;
    const activeCron = communityCronFlight;
    QuantumFlux?.Cancel?.("community:cron");
    if (activeCron) await activeCron.catch(() => false);
    CommunityMBT.taskQueue.terminate();
    if (global[Aeacus_Symbol] === AeacusInst) delete global[Aeacus_Symbol];
    if (global[Community_Headless_Symbol] === CommunityMBT.HeadlessInstall) delete global[Community_Headless_Symbol];
    if (globalThis[Community_Metis_Symbol] === mutex && mutex[Community_Owner_Key] === ownerToken) {
      delete mutex[Community_Owner_Key];
      delete globalThis[Community_Metis_Symbol];
    }
  };

  global[Community_Headless_Symbol] = CommunityMBT.HeadlessInstall;
  CommunityMBT.terminate = Terminate;
  return { PluginClass: CommunityMBT, rules, Aeacus: AeacusInst, terminate: Terminate };
}

export default { Community, CommunityRules, DefaultRepos };
