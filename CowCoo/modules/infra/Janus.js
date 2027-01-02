import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const getFactory = (mod, name) => mod?.[name] ?? mod?.default?.[name];
const Module_Dir = path.dirname(fileURLToPath(import.meta.url));

export const Create_Janus = (ctx = {}) => {
  const {
    HotModule, Moirai, Hestia, Proteus, Nomos, Hermes, Hades, HadesEntry, getCore, getHades: Get_Hades,
    Ananke, MiaoPluginMBT, Morpheus, Pheme, Version, PoseidonSpear, Cerberus, DFC, Valid_Tags,
    toPosix, toFileUrl, toBase64Url, common, yaml, MBTSignalTrap, Themis, MBTPipeControl, Metis,
    YzPath, MBTProcPool, Store_Slot, isCapabilityOn, isStudioAvailable, segment, MetisError,
    MBTAdapterEnv, MBTPagination, PFL, Commit_Prefix_Map, Commit_Game_Prefixes, Img_Re,
    Repo1, Repo2, Repo3, Repo4, getCreTargets, RuntimeCtx, Disabled_Hot_Module_Set,
    Trace_Limit_For_Api, Mount_Plugin, Unmount_Plugin, Extension_Mount, modPath, mainDirname,
    harmaFactory, harmaFallback, _NyxStub, _TianshuStub, _DocHubStub, _ErrDocStub,
    _CreFaceStub, _MapTileStub, _CapsuleStub, _PanelFallback, _DepsFallback, _FilterStub,
    ProteusHost = null
  } = ctx;
  const slots = ctx.slots;

  const PanelPatch = {
    installed: false,
    provider: null,
    targets: ["readdirSync", "readdir"],
    promiseHolder: null,
    warnedAt: 0,
    install(provider) {
      if (typeof provider !== "function") return false;
      this.provider = provider;
      if (this.installed && this.provider === provider && fs.readdirSync?.__MBTPatched) return true;
      this.installed = false;
      for (const name of this.targets) {
        const origin = fs[name];
        if (typeof origin !== "function" || origin.__MBTPatched) continue;
        const patched = this.wrap(name, origin);
        patched.__MBTPatched = true;
        patched.__MBTOrig = origin;
        fs[name] = patched;
      }
      const holder = fs.promises;
      if (holder && typeof holder.readdir === "function" && !holder.readdir.__MBTPatched) {
        this.promiseHolder = holder;
        const origin = holder.readdir;
        const patched = this.wrapPromise(origin);
        patched.__MBTPatched = true;
        patched.__MBTOrig = origin;
        holder.readdir = patched;
      }
      this.installed = true;
      return true;
    },
    wrap(name, origin) {
      const self = this;
      if (name === "readdirSync") {
        return function (dir, options) {
          const decision = self.arbitrateSync(dir, options);
          return decision?.hit ? decision.entries : origin.apply(fs, arguments);
        };
      }
      return function (dir, options, callback) {
        const cb = typeof options === "function" ? options : callback;
        if (typeof cb !== "function") return origin.apply(fs, arguments);
        const decision = self.arbitrateSync(dir, typeof options === "function" ? {} : options);
        return decision?.hit ? process.nextTick(() => cb(null, decision.entries)) : origin.apply(fs, arguments);
      };
    },
    wrapPromise(origin) {
      const self = this;
      return function (dir, options) {
        const decision = self.arbitrateSync(dir, options);
        return decision?.hit ? Promise.resolve(decision.entries) : origin.apply(fs.promises, arguments);
      };
    },
    arbitrateSync(dir, options) {
      if (!this.provider) return null;
      try {
        const mod = this.provider();
        return mod?.arbitrate ? mod.arbitrate(dir, options ?? {}) : null;
      } catch (err) {
        const now = Date.now();
        if (now - this.warnedAt > 60000) {
          this.warnedAt = now;
          Hades?.W?.(`目录仲裁 provider 异常，回落原始 readdir: ${err?.message ?? err}`);
        }
        return null;
      }
    },
    uninstall() {
      if (!this.installed) return false;
      for (const name of this.targets) {
        const current = fs[name];
        if (current?.__MBTPatched && current.__MBTOrig) fs[name] = current.__MBTOrig;
      }
      if (this.promiseHolder) {
        const current = this.promiseHolder.readdir;
        if (current?.__MBTPatched && current.__MBTOrig) this.promiseHolder.readdir = current.__MBTOrig;
        this.promiseHolder = null;
      }
      this.installed = false;
      this.provider = null;
      return true;
    }
  };

  const Log_Bundle = () => ({ Hades, HadesEntry, getCore, getHades: Get_Hades });
  const Module_Flights = new Map();
  const ModuleFlight = async (name, task) => {
    const existing = Module_Flights.get(name);
    if (existing) return existing;
    const pending = (async () => task())();
    Module_Flights.set(name, pending);
    try {
      return await pending;
    } finally {
      if (Module_Flights.get(name) === pending) Module_Flights.delete(name);
    }
  };

  const ModuleDispose = async (candidate) => {
    const cleaner = candidate?.terminate ?? candidate?.dispose;
    if (typeof cleaner !== "function") return;
    try {
      await cleaner.call(candidate);
    } catch {}
  };

  const Hot_Module_Spec_List = [
    { name: "cowstore", label: "共用数据库", resolvePath: () => modPath("infra", "CowStore.js") },
    { name: "moirai_handover", label: "跨代在途交接", resolvePath: () => modPath("infra", "Moirai_Handover.js") },
    { name: "ananke_core", label: "核心文件同步", resolvePath: () => modPath("infra", "Ananke_Core.js") },
    { name: "cerberus_store", label: "调度持久层", resolvePath: () => modPath("infra", "Cerberus_Store.js") },
    { name: "cerberus_outbox", label: "可靠发件箱", resolvePath: () => modPath("infra", "Cerberus_Outbox.js") },
    { name: "cerberus_adaptive", label: "自适应过载评估", resolvePath: () => modPath("infra", "Cerberus_Adaptive.js") },
    { name: "cerberus_scheduler", label: "资源调度器", resolvePath: () => modPath("infra", "Cerberus_Scheduler.js") },
    { name: "morpheus_pool", label: "渲染子进程池", resolvePath: () => modPath("morpherus", "Morpheus_Pool.js") },
    { name: "morpheus", label: "渲染器", resolvePath: () => [modPath("morpherus", "Morpheus.js"), path.join(mainDirname, "CowCoo", "modules", "morpherus", "Morpheus.js")] },
    { name: "quantum_flux", label: "自动任务", resolvePath: () => modPath("infra", "QuantumFlux.js") },
    { name: "hermes_client", label: "网络客户端", resolvePath: () => modPath("infra", "Hermes_Client.js") },
    { name: "argus", label: "网络风控", resolvePath: () => modPath("argus", "Argus.js") },
    { name: "nyx", label: "端口探测", resolvePath: () => modPath("infra", "Nyx.js") },
    { name: "tianshu", label: "索引搜索", resolvePath: () => modPath("infra", "Tianshu.js") },
    { name: "fault_rules", label: "故障规则", resolvePath: () => modPath("infra", "Fault_Rules.js") },
    { name: "docker", label: "Docker", resolvePath: () => modPath("adapter", "Docker.js") },
    { name: "protocol", label: "协议适配", resolvePath: () => modPath("adapter", "Protocol.js") },
    { name: "llm_gateway", label: "网关适配", resolvePath: () => modPath("adapter", "Magpie.js") },
    { name: "harma", label: "Harma 线程", resolvePath: () => modPath("infra", "Harma.js"), fallback: harmaFallback, factory: harmaFactory },
    { name: "agents", label: "智能体诊断", resolvePath: () => modPath("agents", "Agents.js") },
    { name: "dochub", label: "错误报告", resolvePath: () => modPath("agents/diagnostic", "DocHub.js") },
    { name: "sentinel", label: "哨兵监控", resolvePath: () => modPath("agents", "Sentinel.js") },
    { name: "mastermsg", label: "通知主人", resolvePath: () => modPath("feature", "MasterMsg.js") },
    { name: "notice", label: "公告通知", resolvePath: () => modPath("feature", "Notice.js") },
    { name: "argus_caller", label: "解算器", resolvePath: () => modPath("argus", "Argus_Caller.js") },
    { name: "creface", label: "角色头像解析", resolvePath: () => modPath("feature", "CreFace.js") },
    { name: "maptile", label: "图库游戏地图", resolvePath: () => modPath("feature", "MapTile.js") },
    { name: "iris", label: "视频解析", resolvePath: () => modPath("feature", "Iris.js") },
    { name: "nemesis", label: "违禁词拦截", resolvePath: () => modPath("nemesis", "Nemesis.js") },
    { name: "capsule", label: "胶囊算法", resolvePath: () => modPath("feature", "Capsule.js") },
    { name: "panel", label: "面板图供给", resolvePath: () => modPath("feature", "Panel.js") },
    { name: "filter", label: "封禁净化", resolvePath: () => modPath("feature", "Filter.js") },
    { name: "showcase", label: "状态看板", resolvePath: () => modPath("feature", "Showcase.js") },
    { name: "queues", label: "通用下载器", resolvePath: () => modPath("queue", "Queues.js") },
    { name: "panelapi", label: "面板图API", resolvePath: () => modPath("feature", "PanelApi.js") },
    { name: "settings", label: "设置面板", resolvePath: () => modPath("feature", "Settings.js") },
    { name: "settings_intent", label: "设置意图路由", resolvePath: () => modPath("feature", "SettingsIntent.js") },
    { name: "deps", label: "依赖安装", resolvePath: () => modPath("queue", "Deps.js"), fallback: _DepsFallback },
    { name: "takeover", label: "更新接管", resolvePath: () => modPath("feature", "Takeover.js") },
    { name: "gitnotice", label: "仓库推送", resolvePath: () => modPath("gitnotice", "GitNotice.js") },
    { name: "tyche", label: "坐吃山空之我是天才交易员", resolvePath: () => modPath("tyche", "Tyche.js") },
    { name: "plutus", label: "数字加密货币", resolvePath: () => modPath("plutus", "Plutus.js") },
    { name: "kairos", label: "基金", resolvePath: () => modPath("kairos", "Kairos.js") },
    { name: "auster", label: "全球天气", resolvePath: () => modPath("auster", "Auster.js") },
    { name: "aphrodite", label: "图站鉴赏", resolvePath: () => modPath("aphrodite", "Aphrodite.js") },
    { name: "auth", label: "登录验证", resolvePath: () => modPath("feature", "Auth.js") },
    { name: "studio", label: "CowStudio 管理", resolvePath: () => modPath("feature", "Studio.js") },
    { name: "commands", label: "CowStudio 指令", resolvePath: () => modPath("feature", "Commands.js") }
  ];
  HotModule.registerAll(Hot_Module_Spec_List.filter(spec => !Disabled_Hot_Module_Set.has(spec.name)));

  let registryInstance = null;
  let registryPromise = null;
  const Extension_Names = new Set();
  const Extension_Root = () => (Nomos.isDeployed ? path.join(MiaoPluginMBT.Paths.OpsPath, "modules") : path.join(Nomos.ResPoolDir, "modules"));

  const Use_Declarative_Registry = () => {
    const enabled = MiaoPluginMBT?.MBTConfig?.JanusDeclarativeRegistry ?? DFC?.JanusDeclarativeRegistry ?? true;
    if (enabled === false) return false;
    return fs.existsSync(path.join(Module_Dir, "Janus_Registry.js")) && fs.existsSync(path.join(Module_Dir, "Janus_Manifest.js"));
  };

  const Load_Registry = async () => {
    if (registryInstance) return registryInstance;
    if (!Use_Declarative_Registry()) return null;
    if (!registryPromise) {
      registryPromise = (async () => {
        try {
          const [{ Create_Janus_Registry }, { Module_Manifest, Build_Service_Bag }] = await Promise.all([
            import("./Janus_Registry.js"),
            import("./Janus_Manifest.js")
          ]);
          const serviceBag = Build_Service_Bag(ctx, slots, JanusSource);
          registryInstance = Create_Janus_Registry({
            manifest: Module_Manifest,
            serviceBag,
            hostAdapter: ProteusHost,
            onStopPanelApi: stopPanelApi
          });
          return registryInstance;
        } catch (err) {
          Hades?.W?.(`声明式模块容器加载失败，回退兼容路径: ${err?.message ?? err}`);
          return null;
        }
      })();
    }
    return registryPromise;
  };

  const Fallback_Load = async (name, exportName, buildCtx, { slotKey, fallbackKey, label, onAfter } = {}) => {
    try {
      const fn = getFactory(await HotModule.load(name), exportName);
      const inst = fn ? fn(buildCtx()) : fallbackKey ? ctx[fallbackKey] : null;
      if (slotKey) slots[slotKey] = inst;
      if (onAfter && inst) await onAfter(inst);
      return inst;
    } catch (err) {
      Hades?.E?.(`${label ?? name}加载失败:`, err);
      if (slotKey) slots[slotKey] = fallbackKey ? ctx[fallbackKey] : null;
      return slotKey ? slots[slotKey] : null;
    }
  };

  const Resolve_Or_Fallback = async (name, fallbackFn, opts = {}) => {
    const reg = await Load_Registry();
    if (reg) return await reg.resolve(name, opts);
    return await fallbackFn();
  };

  async function stopPanelApi() {
    const pending = Module_Flights.get("panelapi");
    if (pending) await pending.catch(() => {});
    const target = slots.PanelApiMod;
    slots.PanelApiMod = null;
    await target?.dispose?.();
  }

  async function FetcherModule() {
    if (slots.FetcherMBT) return slots.FetcherMBT;
    if (!isCapabilityOn("Fetcher")) return null;
    const reg = typeof Load_Registry === "function" ? await Load_Registry() : null;
    if (reg) return await reg.resolve("queues");
    try {
      const factory = getFactory(await HotModule.load("queues"), "Fetcher");
      const result = factory?.({
        MiaoPluginMBT, Ananke, Metis, Morpheus, DocHub: slots.DocHub, MBTPipeControl,
        DFC, YzPath, Pheme, HadesEntry, getCore, getHades: Get_Hades, MBTProcPool,
        Cerberus, common, Hermes
      });
      if (!result?.PluginClass) return null;
      slots.FetcherMBT = result.PluginClass;
      slots.FetcherRules = result.rules || [];
      slots.FetcherMounted = (await Mount_Plugin(slots.FetcherMBT, { replace: true, owner: result })) === true;
      return slots.FetcherMBT;
    } catch (err) {
      slots.FetcherMBT = null;
      slots.FetcherRules = [];
      slots.FetcherMounted = false;
      Get_Hades().E("通用下载器装配失败:", err);
      return null;
    }
  }
  async function CowStoreModule(logger = Hades) {
    return Resolve_Or_Fallback("cowstore", async () => null, { logger });
  }
  async function CerberusModule(logger = Hades) {
    return Resolve_Or_Fallback("cerberus_scheduler", async () => {
      const handoverArgs = { reload: slots.MoiraiHandoverMod?.isResumed?.() === true };
      void handoverArgs;
      return null;
    }, { logger });
  }
  async function QuantumFluxModule() {
    return Resolve_Or_Fallback("quantum_flux", async () => null);
  }
  async function MoiraiHandoverModule() {
    return Resolve_Or_Fallback("moirai_handover", async () => null);
  }
  async function AnankeCoreModule() {
    return Resolve_Or_Fallback("ananke_core", async () => null);
  }
  async function MorpheusPoolModule(logger = Hades) {
    return Resolve_Or_Fallback("morpheus_pool", async () => null, { logger });
  }
  async function HermesClientModule() {
    return Resolve_Or_Fallback("hermes_client", () =>
      Fallback_Load("hermes_client", "HermesClient", () => ({
        ...Log_Bundle(), Hestia, Proteus, Nomos,
        getPools: () => Hermes._getPools(), getCachedEnv: () => Hermes._getCachedEnv(),
        getSenseSnapshot: (env, opts) => Hermes.getSenseSnapshot(env, Hades, opts),
        getSystemProxy: (opts) => Hermes.getSystemProxy(Hades, opts)
      }), { slotKey: "HermesClientMod", label: "网络请求通道" })
    );
  }
  async function DocHubModule() {
    return Resolve_Or_Fallback("dochub", async () => {
      try {
        const mod = await HotModule.load("dochub");
        const fn = getFactory(mod, "DocHub");
        const res = fn?.({ ...Log_Bundle(), Ananke, Nomos, MiaoPluginMBT, Morpheus, Pheme, Version, HotModule, PoseidonSpear, Hermes, Cerberus });
        slots.DocHub = res?.DocHub ?? _DocHubStub;
        slots.ErrDoc = res?.ErrDoc ?? _ErrDocStub;
      } catch (err) {
        Hades?.E?.("诊断报告服务加载失败:", err);
        slots.DocHub = _DocHubStub;
        slots.ErrDoc = _ErrDocStub;
      }
      return slots.DocHub;
    });
  }
  async function NyxModule() {
    return Resolve_Or_Fallback("nyx", () => Fallback_Load("nyx", "Nyx", () => ({ ...Log_Bundle() }), { slotKey: "Nyx", fallbackKey: "_NyxStub", label: "端口探测" }));
  }
  async function TianshuModule() {
    return Resolve_Or_Fallback("tianshu", () =>
      Fallback_Load("tianshu", "Tianshu", () => ({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, DFC, Valid_Tags, toPosix, toFileUrl, HotModule, getCreFace: () => slots.CreFaceMod }), {
        slotKey: "Tianshu", fallbackKey: "_TianshuStub", label: "图库索引搜索",
        onAfter: (inst) => {
          if (MiaoPluginMBT._MetaCache?.length) inst.BuildIndexes?.(MiaoPluginMBT._MetaCache);
          if (MiaoPluginMBT._AliasData) inst.BuildAliasIndex?.(MiaoPluginMBT._AliasData)?.catch?.(() => {});
        }
      })
    );
  }
  async function FaultRulesModule() {
    return Resolve_Or_Fallback("fault_rules", async () => {
      try { slots.FaultRulesMod = await HotModule.load("fault_rules"); } catch { slots.FaultRulesMod = null; }
      return slots.FaultRulesMod;
    });
  }
  async function DockerModule() {
    return Resolve_Or_Fallback("docker", () => Fallback_Load("docker", "Docker", () => ({ ...Log_Bundle() }), { slotKey: "DockerMod", label: "Docker 环境检测", onAfter: (inst) => inst.applyRuntimeTunings?.() }));
  }
  async function ProtocolModule() {
    return Resolve_Or_Fallback("protocol", () => Fallback_Load("protocol", "Protocol", () => ({ ...Log_Bundle(), DockerMod: slots.DockerMod }), { slotKey: "ProtocolMod", label: "协议适配" }));
  }
  async function MasterMsgModule() {
    return Resolve_Or_Fallback("mastermsg", () => Fallback_Load("mastermsg", "MasterMsg", () => ({ ...Log_Bundle(), common, yaml, getYzPath: () => MiaoPluginMBT.Paths.YzPath }), { slotKey: "MasterMsg", label: "主人通知推送" }));
  }
  async function SentinelModule() {
    return Resolve_Or_Fallback("sentinel", () => Fallback_Load("sentinel", "Sentinel", () => ({ HotModule, DocHub: slots.DocHub, ErrDoc: slots.ErrDoc, Ananke, Nomos, ...Log_Bundle(), MiaoPluginMBT, Pheme, Cerberus, Morpheus }), { slotKey: "Sentinel", label: "自检巡检服务" }));
  }
  async function SettingsModule() {
    return Resolve_Or_Fallback("settings", () =>
      Fallback_Load("settings", "Settings", () => ({
        MiaoPluginMBT, DFC, PFL, Nomos, Ananke, Pheme, Morpheus, ...Log_Bundle(), getCreTargets,
        getPanel: () => slots.PanelMod, loadPanel: () => PanelModule(), getPanelApi: () => slots.PanelApiMod,
        loadPanelApi: () => PanelApiModule(), getTakeover: () => slots.TakeoverMod,
        getArgusCaller: () => slots.ArgusCallerMod, getDocHub: () => slots.DocHub
      }), { slotKey: "SettingsMod", label: "设置面板" })
    );
  }
  async function DepsModule() {
    return Resolve_Or_Fallback("deps", () => Fallback_Load("deps", "EnsureDeps", () => ({ MBTPipeControl, Ananke, Cerberus, ...Log_Bundle() }), { slotKey: "DepsMod", fallbackKey: "_DepsFallback", label: "系统依赖安装" }));
  }
  async function ArgusCallerModule() {
    if (!isCapabilityOn("Argus")) return null;
    if (slots.ArgusCallerMod) {
      try { await slots.ArgusCallerMod.Sync_Enabled?.(slots.ArgusCallerMod.Is_Enabled?.() === true); } catch {}
      return slots.ArgusCallerMod;
    }
    return Resolve_Or_Fallback("argus_caller", async () => {
      if (!Nomos.isDeployed) return null;
      const loaded = await Fallback_Load("argus_caller", "ArgusCaller", () => ({
        MiaoPluginMBT, DFC, Pheme, ...Log_Bundle(), Moirai, Hestia, getArgus: () => slots.ArgusMod,
        UA_Pool: (platform) => Nomos.CleanDataPool("UA_Pool", Hades, { randomUA: true, platform }),
        mountPlugin: Mount_Plugin, unmountPlugin: Unmount_Plugin, yzPath: MiaoPluginMBT?.Paths?.YzPath || ""
      }), { slotKey: "ArgusCallerMod", label: "解算器调用方" });
      await slots.ArgusCallerMod?.Start?.();
      return loaded;
    });
  }
  async function NemesisModule() {
    if (!isCapabilityOn("Nemesis")) return null;
    return Resolve_Or_Fallback("nemesis", () => Fallback_Load("nemesis", "Nemesis", () => ({ getStore: () => Moirai.slot(Store_Slot), YzPath, toFileUrl, Morpheus, Pheme, MiaoPluginMBT, Hades, DocHub: slots.DocHub }), { slotKey: "NemesisMod", label: "违禁词拦截", onAfter: (inst) => inst.init?.() }));
  }
  async function ShowcaseModule() {
    return Resolve_Or_Fallback("showcase", async () => null);
  }
  async function GitNoticeModule() {
    return Resolve_Or_Fallback("gitnotice", () => Fallback_Load("gitnotice", "GitNotice", () => ({ DocHub: slots.DocHub, ErrDoc: slots.ErrDoc }), { slotKey: "GitNoticeMod", label: "仓库订阅推送" }));
  }
  async function AphroditeModule() {
    if (!isCapabilityOn("Aphrodite")) return null;
    return Resolve_Or_Fallback("aphrodite", () => Fallback_Load("aphrodite", "Aphrodite", () => ({ ...Log_Bundle(), DocHub: slots.DocHub, ErrDoc: slots.ErrDoc }), { slotKey: "AphroditeMod", label: "图站鉴赏" }));
  }
  async function AuthModule() {
    if (!isCapabilityOn("Studio")) return null;
    return Resolve_Or_Fallback("auth", () => Fallback_Load("auth", "Auth", () => ({ MiaoPluginMBT, DFC, Hestia }), { slotKey: "AuthMod", label: "登录验证" }));
  }
  async function StudioModule() {
    if (!isStudioAvailable()) return null;
    return Resolve_Or_Fallback("studio", () => Fallback_Load("studio", "Studio", () => ({ MiaoPluginMBT, Nomos, Ananke, DFC, Metis, Cerberus, Version, Studio_Min_Version: slots.Studio_Min_Version, Auth: slots.AuthMod }), { slotKey: "StudioMod", label: "CowStudio 管理" }));
  }
  async function CommandsModule() {
    if (!isStudioAvailable()) return null;
    return Resolve_Or_Fallback("commands", () => Fallback_Load("commands", "Commands", () => ({ MiaoPluginMBT, Pheme, DocHub: slots.DocHub, Version, Studio_Min_Version: slots.Studio_Min_Version, getCore: () => MiaoPluginMBT, getStudio: () => slots.StudioMod, getAuth: () => slots.AuthMod }), { slotKey: "CommandsMod", label: "CowStudio 指令" }));
  }
  async function PanelModule() {
    return Resolve_Or_Fallback("panel", () => ModuleFlight("panel", async () => Fallback_Load("panel", "Panel", () => ({ MiaoPluginMBT, Nomos, Ananke, MBTCF: slots.FilterMod ?? _FilterStub, DFC, Moirai, Hestia, Themis, Tianshu: slots.Tianshu, Cerberus, HotModule, ...Log_Bundle(), toPosix, toFileUrl, Pheme, DockerMod: slots.DockerMod, DocHub: slots.DocHub }), { slotKey: "PanelMod", fallbackKey: "_PanelFallback", label: "图库图片供给" })));
  }
  async function PanelApiModule() {
    return Resolve_Or_Fallback("panelapi", () => ModuleFlight("panelapi", async () => Fallback_Load("panelapi", "PanelApi", () => ({ MiaoPluginMBT, Nomos, Ananke, DFC, Moirai, Hestia, ...Log_Bundle(), PanelSource: () => slots.PanelMod, DockerMod: slots.DockerMod, DocHub: slots.DocHub }), { slotKey: "PanelApiMod", label: "面板图 API", onAfter: (inst) => inst.start?.() })));
  }
  async function ExtensionModule(loggerArg) {
    const root = Extension_Root();
    const entries = await fsPromises.readdir(root, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isDirectory() || Disabled_Hot_Module_Set.has(entry.name)) continue;
      const extensionPath = path.join(root, entry.name, "Extension.js");
      const stat = await fsPromises.stat(extensionPath).catch(() => null);
      if (!stat?.isFile()) continue;
      const name = `ext:${entry.name}`;
      if (!Extension_Names.has(name)) {
        HotModule.register({ name, label: entry.name, resolvePath: () => extensionPath });
        Extension_Names.add(name);
      }
      const inst = await HotModule.load(name, {}).catch(() => null);
      if (!inst || typeof inst.Mount !== "function") continue;
      try {
        await inst.Mount({
          MiaoPluginMBT, Ananke, Metis, Tianshu: slots.Tianshu, Morpheus, DocHub: slots.DocHub, MBTPipeControl,
          DFC, YzPath, Pheme, ...Log_Bundle(), MBTProcPool, Cerberus, QuantumFlux: slots.QuantumFluxMod, common,
          Proteus, Hermes, PoseidonSpear, RuntimeCtx, HotModule, Nomos, Moirai,
          getArgus: () => slots.ArgusMod, mountPlugin: Extension_Mount, extensionPath
        });
      } catch (err) {
        (loggerArg ?? Hades)?.E?.(`扩展挂载失败: ${name}`, err);
      }
    }
    return true;
  }
  async function reloadExtensions() {
    for (const name of Extension_Names) {
      const ok = await HotModule.reload(name).catch(() => false);
      if (!ok) Hades?.W?.(`扩展重载失败: ${name}`);
    }
    return Extension_Names.size > 0;
  }

  const Loader_Map = {
    ArgusModule: () => Resolve_Or_Fallback("argus", async () => null),
    NoticeModule: () => Resolve_Or_Fallback("notice", async () => null),
    CreFaceModule: () => Resolve_Or_Fallback("creface", () => Fallback_Load("creface", "CreFace", () => ({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, toFileUrl }), { slotKey: "CreFaceMod", fallbackKey: "_CreFaceStub", label: "角色头像" })),
    MapTileModule: () => Resolve_Or_Fallback("maptile", () => Fallback_Load("maptile", "MapTile", () => ({ ...Log_Bundle(), Tianshu: slots.Tianshu, Cerberus, MBTSignalTrap, Morpheus, Nomos, MiaoPluginMBT, Ananke }), { slotKey: "MBTMapTileAss", fallbackKey: "_MapTileStub", label: "图库游戏地图" })),
    CapsuleModule: () => Resolve_Or_Fallback("capsule", () => Fallback_Load("capsule", "Capsule", () => ({ ...Log_Bundle() }), { slotKey: "MBTCapsuleAss", fallbackKey: "_CapsuleStub", label: "图片胶囊标签" })),
    FilterModule: () => Resolve_Or_Fallback("filter", async () => null),
    TakeoverModule: () => Resolve_Or_Fallback("takeover", () => Fallback_Load("takeover", "Takeover", () => ({ ...Log_Bundle(), MiaoPluginMBT, DFC, MBTPipeControl, PoseidonSpear, YzPath, DocHub: slots.DocHub, Cerberus }), { slotKey: "TakeoverMod", label: "更新接管" })),
    SettingsIntentModule: () => Resolve_Or_Fallback("settings_intent", async () => null),
    TycheModule: () => Resolve_Or_Fallback("tyche", () => Fallback_Load("tyche", "Tyche", () => ({ getHandover: () => slots.MoiraiHandoverMod }), { slotKey: "TycheMod", label: "股票大盘" })),
    PlutusModule: () => Resolve_Or_Fallback("plutus", async () => null),
    KairosModule: () => Resolve_Or_Fallback("kairos", async () => null),
    WeatherModule: () => Resolve_Or_Fallback("auster", async () => null),
    IrisModule: () => Resolve_Or_Fallback("iris", async () => null),
    MagpieModule: () => Resolve_Or_Fallback("llm_gateway", async () => null)
  };

  async function Post_Deploy_Mount(Hades) {
    try {
      const reg = await Load_Registry();
      if (reg) {
        await reg.initByOrder((desc) => desc.postDeploy === true);
      } else {
        await MoiraiHandoverModule();
        await AnankeCoreModule();
        await CowStoreModule(Hades);
        await CerberusModule(Hades);
        await QuantumFluxModule();
        await FaultRulesModule();
        await HermesClientModule();
        await Loader_Map.ArgusModule();
        await ArgusCallerModule();
        await Loader_Map.FilterModule();
        await NemesisModule();
        await ShowcaseModule();
        await FetcherModule();
        await GitNoticeModule();
        await Loader_Map.TycheModule();
        await Loader_Map.PlutusModule();
        await Loader_Map.KairosModule();
        await Loader_Map.WeatherModule();
        await AphroditeModule();
        await CommandsModule();
        await Loader_Map.NoticeModule();
      }
      await ExtensionModule(Hades);
      slots.MoiraiHandoverMod?.finish?.();
      return {
        ok: true,
        resourceReady: true,
        entryActive: Boolean(slots.GitNoticeMod || slots.TycheMod || slots.PlutusMod || slots.KairosMod || slots.WeatherMod || slots.AphroditeMod || slots.NoticeMod),
        restartRequired: false
      };
    } catch (err) {
      Hades?.E?.("动态注册模块失败:", err);
      return { ok: false, resourceReady: false, entryActive: false, restartRequired: true, error: String(err?.message ?? err) };
    }
  }

  async function initModules() {
    return ModuleFlight("init", async () => {
      const gen = Moirai.currentGen;
      const reg = await Load_Registry();
      if (!reg) {
        const steps = [
          MoiraiHandoverModule, () => CowStoreModule(Hades), () => CerberusModule(Hades), QuantumFluxModule,
          AnankeCoreModule, HermesClientModule, NyxModule, TianshuModule, FaultRulesModule, DockerModule,
          ProtocolModule, DocHubModule, Loader_Map.ArgusModule, ArgusCallerModule, MasterMsgModule,
          Loader_Map.CreFaceModule, Loader_Map.MapTileModule, Loader_Map.CapsuleModule, Loader_Map.FilterModule,
          NemesisModule, PanelModule, PanelApiModule, SettingsModule, ShowcaseModule, DepsModule,
          Loader_Map.IrisModule, async () => { await ExtensionModule(Hades); },
          FetcherModule, SentinelModule, Loader_Map.TakeoverModule, GitNoticeModule,
          Loader_Map.TycheModule, Loader_Map.PlutusModule, Loader_Map.KairosModule, Loader_Map.WeatherModule, AphroditeModule
        ];
        for (const step of steps) {
          await step();
          if (gen !== Moirai.currentGen) return false;
        }
      } else {
        const preExtOk = await reg.initByOrder((desc) => desc.initOrder <= 260 && desc.name !== "notice");
        if (!preExtOk) return false;
        await ExtensionModule(Hades);
        if (gen !== Moirai.currentGen) return false;
        const postExtOk = await reg.initByOrder((desc) => desc.initOrder > 260 && !["auth", "studio", "commands", "settings_intent", "morpheus_pool", "morpheus"].includes(desc.name));
        if (!postExtOk) return false;
      }
      slots.MoiraiHandoverMod?.finish?.();
      return true;
    });
  }

  let Janus_Disposed = false;
  async function dispose() {
    if (Janus_Disposed) return;
    Janus_Disposed = true;
    const reg = registryInstance;
    if (reg) {
      await reg.disposeAll().catch(() => {});
    } else {
      for (const [k, v] of Object.entries(slots)) {
        if (v && (k.endsWith("Mod") || ["Nyx", "Tianshu", "DocHub", "ErrDoc", "Sentinel", "MasterMsg"].includes(k))) {
          await ModuleDispose(v);
          slots[k] = null;
        }
      }
      await stopPanelApi();
    }
    PanelPatch.uninstall();
  }

  const Base_Source = {
    HermesClientModule, ArgusCallerModule, DocHubModule, NyxModule, TianshuModule, DockerModule, ProtocolModule,
    MasterMsgModule, PanelModule, PanelApiModule, stopPanelApi, FetcherModule, CowStoreModule, CerberusModule,
    MorpheusPoolModule, GitNoticeModule, QuantumFluxModule, MoiraiHandoverModule, AnankeCoreModule,
    AphroditeModule, DepsModule, ExtensionModule, reloadExtensions, SentinelModule, FaultRulesModule,
    SettingsModule, ShowcaseModule, NemesisModule, AuthModule, StudioModule, CommandsModule,
    Post_Deploy_Mount, initModules, PanelPatch, dispose,
    getRegistry: Load_Registry,
    getExtensionCount: () => Extension_Names.size,
    resolveModule: (name, opts) => Resolve_Or_Fallback(name, async () => null, opts),
    ...Loader_Map
  };

  const JanusSource = new Proxy(Base_Source, {
    get(target, prop) {
      if (Object.hasOwn(target, prop)) return target[prop];
      if (typeof prop === "string" && prop.endsWith("Module")) {
        return (opts) => Resolve_Or_Fallback(prop, async () => null, opts);
      }
      return undefined;
    }
  });

  return JanusSource;
};

export default { Create_Janus };
