import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const getFactory = (mod, name) => mod?.[name] ?? mod?.default?.[name];

const Create_Janus = (ctx = {}) => {
  const {
    HotModule,
    Moirai,
    Hestia,
    Proteus,
    Nomos,
    Hermes,
    Hades,
    HadesEntry,
    getCore,
    getHades: Get_Hades,
    Ananke,
    MiaoPluginMBT,
    Morpheus,
    Pheme,
    Version,
    PoseidonSpear,
    Cerberus,
    DFC,
    Valid_Tags,
    toPosix,
    toFileUrl,
    toBase64Url,
    common,
    yaml,
    MBTSignalTrap,
    Themis,
    MBTPipeControl,
    Metis,
    YzPath,
    MBTProcPool,
    Store_Slot,
    isCapabilityOn,
    isStudioAvailable,
    segment,
    MetisError,
    MBTAdapterEnv,
    MBTPagination,
    PFL,
    Commit_Prefix_Map,
    Commit_Game_Prefixes,
    Img_Re,
    Repo1,
    Repo2,
    Repo3,
    Repo4,
    getCreTargets,
    RuntimeCtx,
    Disabled_Hot_Module_Set,
    Trace_Limit_For_Api,
    Mount_Plugin,
    Unmount_Plugin,
    Extension_Mount,
    modPath,
    mainDirname,
    harmaFactory,
    harmaFallback,
    _NyxStub,
    _TianshuStub,
    _DocHubStub,
    _ErrDocStub,
    _CreFaceStub,
    _MapTileStub,
    _CapsuleStub,
    _PanelFallback,
    _DepsFallback,
    _FilterStub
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
    if (holder && typeof holder.readdir === "function") {
      this.promiseHolder = holder;
      const origin = holder.readdir;
      if (!origin.__MBTPatched) {
        const patched = this.wrapPromise(origin);
        patched.__MBTPatched = true;
        patched.__MBTOrig = origin;
        holder.readdir = patched;
      }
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
      if (!mod?.arbitrate) return null;
      return mod.arbitrate(dir, options ?? {});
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


async function HermesClientModule() {
  if (slots.HermesClientMod) return slots.HermesClientMod;
  try {
    const fn = getFactory(await HotModule.load("hermes_client"), "HermesClient");
    slots.HermesClientMod = fn
      ? fn({
          ...Log_Bundle(),
          Hestia,
          Proteus,
          Nomos,
          getPools: () => Hermes._getPools(),
          getCachedEnv: () => Hermes._getCachedEnv(),
          getSenseSnapshot: (env, options) => Hermes.getSenseSnapshot(env, Hades, options),
          getSystemProxy: (options) => Hermes.getSystemProxy(Hades, options)
        })
      : null;
  } catch (err) {
    slots.HermesClientMod = null;
    Hades.E("网络请求通道加载失败:", err);
  }
  return slots.HermesClientMod;
}

async function ArgusModule() {
  if (slots.ArgusMod || !Nomos.isDeployed) return slots.ArgusMod;
  try {
    const sharedStore = await CowStoreModule().catch(() => null);
    const fn = getFactory(await HotModule.load("argus"), "Argus");
    if (!fn) return null;
    let agentCache = null;
    let agentVersion = "";
    const getAgent = async () => {
      const snap = HotModule?.snapshot?.()?.agents;
      const version = snap ? `${snap.gen ?? 0}:${snap.moiraiGen ?? 0}:${snap.reloadSeq ?? 0}` : "";
      if (agentCache && (!version || version === agentVersion)) return agentCache;
      const mod = await HotModule.load("agents");
      const factory = mod?.Agent ?? mod?.default?.Agent;
      if (typeof factory !== "function") return null;
      agentCache?.dispose?.();
      agentCache = factory({ Ananke, Hermes, Cerberus, getCore });
      agentVersion = version;
      return agentCache;
    };
    slots.ArgusMod = fn({
      MiaoPluginMBT,
      Nomos,
      Hestia,
      Moirai,
      ...Log_Bundle(),
      Hermes,
      Morpheus,
      CowStore: sharedStore,
      getAgent,
      opsPath: MiaoPluginMBT?.Paths?.OpsPath || "",
      yzPath: MiaoPluginMBT?.Paths?.YzPath || ""
    });
    await slots.ArgusMod?.Start?.();
  } catch (err) {
    slots.ArgusMod = null;
    Hades.E("网络风控模块加载失败:", err);
  }
  return slots.ArgusMod;
}

async function ArgusCallerModule() {
  if (!Nomos.isDeployed) return slots.ArgusCallerMod || null;
  if (!isCapabilityOn("Argus")) return null;
  if (slots.ArgusCallerMod) {
    try {
      await slots.ArgusCallerMod.Sync_Enabled?.(slots.ArgusCallerMod.Is_Enabled?.() === true);
    } catch {}
    return slots.ArgusCallerMod;
  }
  try {
    const fn = getFactory(await HotModule.load("argus_caller"), "ArgusCaller");
    if (!fn) return null;
    slots.ArgusCallerMod = fn({
      MiaoPluginMBT,
      DFC,
      Pheme,
      ...Log_Bundle(),
      Moirai,
      Hestia,
      getArgus: () => slots.ArgusMod,
      UA_Pool: (platform) => Nomos.CleanDataPool("UA_Pool", Hades, { randomUA: true, platform }),
      mountPlugin: Mount_Plugin,
      unmountPlugin: Unmount_Plugin,
      yzPath: MiaoPluginMBT?.Paths?.YzPath || ""
    });
    await slots.ArgusCallerMod?.Start?.();
  } catch (err) {
    slots.ArgusCallerMod = null;
    Hades.E("解算器调用方加载失败:", err);
  }
  return slots.ArgusCallerMod;
}

async function DocHubModule() {
  try {
    const mod = await HotModule.load("dochub");
    if (!mod) {
      slots.DocHub = _DocHubStub;
      slots.ErrDoc = _ErrDocStub;
      return;
    }
    const fn = getFactory(mod, "DocHub");
    const result = fn?.({ ...Log_Bundle(), Ananke, Nomos, MiaoPluginMBT, Morpheus, Pheme, Version, HotModule, PoseidonSpear, Hermes, Cerberus });
    if (result) {
      slots.DocHub = result.DocHub;
      slots.ErrDoc = result.ErrDoc;
    }
  } catch (err) {
    Hades.E("诊断报告服务加载失败:", err);
    slots.DocHub = _DocHubStub;
    slots.ErrDoc = _ErrDocStub;
  }
}

async function NyxModule() {
  try {
    const fn = getFactory(await HotModule.load("nyx"), "Nyx");
    if (fn) slots.Nyx = fn({ ...Log_Bundle() });
  } catch (err) {
    Hades.E("端口探测加载失败:", err);
  }
}

async function TianshuModule() {
  try {
    const fn = getFactory(await HotModule.load("tianshu"), "Tianshu");
    if (fn) {
      slots.Tianshu = fn({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, DFC, Valid_Tags, toPosix, toFileUrl, HotModule, getCreFace: () => slots.CreFaceMod });
      if (MiaoPluginMBT._MetaCache?.length) slots.Tianshu.BuildIndexes(MiaoPluginMBT._MetaCache);
      if (MiaoPluginMBT._AliasData) slots.Tianshu.BuildAliasIndex(MiaoPluginMBT._AliasData).catch(() => {});
    }
  } catch (err) {
    Hades.E("图库索引搜索加载失败:", err);
  }
}

async function DockerModule() {
  try {
    const fn = getFactory(await HotModule.load("docker"), "Docker");
    if (fn) {
      slots.DockerMod = fn({ ...Log_Bundle() });
      slots.DockerMod.applyRuntimeTunings?.();
    }
  } catch (err) {
    Hades.E("Docker 环境检测加载失败:", err);
  }
}

async function ProtocolModule() {
  try {
    const fn = getFactory(await HotModule.load("protocol"), "Protocol");
    if (fn) slots.ProtocolMod = fn({ ...Log_Bundle(), DockerMod: slots.DockerMod });
  } catch (err) {
    Hades.E("协议适配加载失败:", err);
  }
}

async function MasterMsgModule() {
  try {
    const fn = getFactory(await HotModule.load("mastermsg"), "MasterMsg");
    if (fn) slots.MasterMsg = fn({ ...Log_Bundle(), common, yaml, getYzPath: () => MiaoPluginMBT.Paths.YzPath });
  } catch (err) {
    Hades.E("主人通知推送加载失败:", err);
  }
}

async function NoticeModule() {
  if (slots.NoticeMod || !Nomos.isDeployed) return slots.NoticeMod;
  return ModuleFlight("notice", async () => {
    if (slots.NoticeMod || !Nomos.isDeployed) return slots.NoticeMod;
    try {
      const sharedStore = await CowStoreModule().catch(() => null);
      const fn = getFactory(await HotModule.load("notice"), "Notice");
      if (fn) slots.NoticeMod = fn({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, common, Hestia, Moirai, CowStore: sharedStore, oshirase: (msg, options) => slots.MasterMsg?.oshirase?.(msg, null, 0, options) });
    } catch (err) {
      Hades.E("群公告推送加载失败:", err);
    }
    return slots.NoticeMod;
  });
}

async function CreFaceModule() {
  try {
    const fn = getFactory(await HotModule.load("creface"), "CreFace");
    slots.CreFaceMod = fn ? fn({ ...Log_Bundle(), MiaoPluginMBT, Nomos, Ananke, toFileUrl }) : _CreFaceStub;
  } catch (err) {
    Hades.E("角色头像加载失败:", err);
    slots.CreFaceMod = _CreFaceStub;
  }
}

async function MapTileModule() {
  try {
    const fn = getFactory(await HotModule.load("maptile"), "MapTile");
    slots.MBTMapTileAss = fn ? fn({ ...Log_Bundle(), Tianshu: slots.Tianshu, Cerberus, MBTSignalTrap, Morpheus, Nomos, MiaoPluginMBT, Ananke }) : _MapTileStub;
  } catch (err) {
    Hades.E("图库游戏地图加载失败:", err);
    slots.MBTMapTileAss = _MapTileStub;
  }
}

async function CapsuleModule() {
  try {
    const fn = getFactory(await HotModule.load("capsule"), "Capsule");
    slots.MBTCapsuleAss = fn ? fn({ ...Log_Bundle() }) : _CapsuleStub;
  } catch (err) {
    Hades.E("图片胶囊标签加载失败:", err);
    slots.MBTCapsuleAss = _CapsuleStub;
  }
}

const Module_Flights = new Map();

async function ModuleFlight(name, task) {
  const existing = Module_Flights.get(name);
  if (existing) return existing;
  const pending = (async () => task())();
  Module_Flights.set(name, pending);
  try {
    return await pending;
  } finally {
    if (Module_Flights.get(name) === pending) Module_Flights.delete(name);
  }
}

async function ModuleDispose(candidate) {
  const cleaner = candidate?.terminate ?? candidate?.dispose;
  if (typeof cleaner !== "function") return;
  try {
    await cleaner.call(candidate);
  } catch {}
}

async function PanelModule() {
  return ModuleFlight("panel", async () => {
    const gen = Moirai.currentGen;
    try {
      const fn = getFactory(await HotModule.load("panel"), "Panel");
      const candidate = fn
        ? fn({
            MiaoPluginMBT,
            Nomos,
            Ananke,
            MBTCF: slots.FilterMod ?? _FilterStub,
            DFC,
            Moirai,
            Hestia,
            Themis,
            Tianshu: slots.Tianshu,
            Cerberus,
            HotModule,
            ...Log_Bundle(),
            toPosix,
            toFileUrl,
            Pheme,
            DockerMod: slots.DockerMod,
            DocHub: slots.DocHub
          })
        : _PanelFallback;
      if (gen !== Moirai.currentGen) {
        await ModuleDispose(candidate);
        return slots.PanelMod;
      }
      slots.PanelMod = candidate;
    } catch (err) {
      Hades.E("图库图片供给加载失败:", err);
      if (gen === Moirai.currentGen) slots.PanelMod = _PanelFallback;
    }
    return slots.PanelMod;
  });
}

async function PanelApiModule() {
  return ModuleFlight("panelapi", async () => {
    if (slots.PanelApiMod) return slots.PanelApiMod;
    const gen = Moirai.currentGen;
    let candidate = null;
    try {
      const fn = getFactory(await HotModule.load("panelapi"), "PanelApi");
      if (!fn) return null;
      candidate = fn({
        MiaoPluginMBT,
        Nomos,
        Ananke,
        DFC,
        Moirai,
        Hestia,
        ...Log_Bundle(),
        PanelSource: () => slots.PanelMod,
        DiagSource: () => ({
          renderer: typeof Morpheus?.status === "function" ? Morpheus.status() : null,
          pool: typeof Morpheus?.status === "function" ? (Morpheus.status()?.renderPool ?? null) : null,
          traces: typeof Morpheus?.diagnostics === "function" ? Morpheus.diagnostics().slice(-Trace_Limit_For_Api) : [],
          scheduler: typeof slots.CerberusSchedulerMod?.Snapshot === "function" ? slots.CerberusSchedulerMod.Snapshot() : null,
          adaptive: typeof slots.CerberusAdaptiveMod?.Snapshot === "function" ? slots.CerberusAdaptiveMod.Snapshot() : null,
          memory: typeof process?.memoryUsage === "function" ? { ...process.memoryUsage() } : null
        }),
        DockerMod: slots.DockerMod,
        DocHub: slots.DocHub
      });
      await candidate?.start?.();
      if (gen !== Moirai.currentGen) {
        await ModuleDispose(candidate);
        return slots.PanelApiMod;
      }
      slots.PanelApiMod = candidate;
    } catch (err) {
      Hades.E("面板图 API 加载失败:", err);
      await ModuleDispose(candidate);
      if (gen === Moirai.currentGen && slots.PanelApiMod === candidate) slots.PanelApiMod = null;
    }
    return slots.PanelApiMod;
  });
}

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
  const moduleSnapshot = HotModule?.snapshot?.()?.cowstore;
  const targetGen = ((Moirai?.currentGen ?? 0) * 100000) + (Number(moduleSnapshot?.reloadSeq ?? moduleSnapshot?.gen ?? 0) || 0) + 1;
  const existing = Moirai.slot(Store_Slot);
  if (existing && existing.Backend !== "none" && existing.BirthGen === targetGen) return existing;
  return ModuleFlight("cowstore", async () => {
    const current = Moirai.slot(Store_Slot);
    if (current && current.Backend !== "none" && current.BirthGen === targetGen) return current;
    const mod = await HotModule.load("cowstore");
    const fn = getFactory(mod, "CowStore");
    if (!fn) return null;
    const cfg = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
    const comResPath = MiaoPluginMBT?.Paths?.ComResPath ?? path.join(MiaoPluginMBT.Paths.YzPath, "resources", "CowCoos", "CowCoo");
    const storeDir = String(cfg.CowStore_Dir || comResPath);
    const store = fn({
      dir: storeDir,
      enabled: cfg.CowStore_Enabled !== false,
      walLimitMB: Number(cfg.CowStore_Wal_Limit_MB) || 32,
      pruneHour: cfg.CowStore_Prune_Hour ?? 9,
      generation: targetGen,
      Hestia,
      Metis,
      Cerberus,
      Hades: Get_Hades(logger),
      getDocHub: () => slots.DocHub
    });
    await store.Open();
    Moirai.setSlot(Store_Slot, store);
    return store;
  });
}

async function CerberusModule(logger = Hades) {
  if (slots.CerberusSchedulerMod || !Nomos.isDeployed) return slots.CerberusSchedulerMod;
  return ModuleFlight("cerberus_scheduler", async () => {
    if (slots.CerberusSchedulerMod || !Nomos.isDeployed) return slots.CerberusSchedulerMod;
    try {
      const cfg = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
      const sharedStore = await CowStoreModule(logger).catch(() => null);
      const storeFn = getFactory(await HotModule.load("cerberus_store"), "CerberusStore");
      const outboxFn = getFactory(await HotModule.load("cerberus_outbox"), "CerberusOutbox");
      const adaptiveFn = getFactory(await HotModule.load("cerberus_adaptive"), "CerberusAdaptive");
      const schedFn = getFactory(await HotModule.load("cerberus_scheduler"), "CerberusScheduler");
      const logFacade = Get_Hades(logger);
      if (storeFn && sharedStore) {
        slots.CerberusStoreMod = storeFn({ Store: sharedStore, Hades: logFacade });
        try {
          slots.CerberusStoreMod.Prune_History?.(cfg.Cerberus_Store_Prune_Days ?? DFC.Cerberus_Store_Prune_Days);
        } catch (error) {
          logFacade.W(`调度历史清理失败: ${error?.message ?? error}`);
        }
      }
      if (outboxFn && slots.CerberusStoreMod) {
        slots.CerberusOutboxMod = outboxFn({ CerberusStore: slots.CerberusStoreMod, Store: sharedStore, Hades: logFacade });
        slots.CerberusOutboxMod.Recover_On_Boot?.({
          maxAgeMs: Number(cfg.Cerberus_Outbox_Max_Age_Ms) || 3600000,
          reload: slots.MoiraiHandoverMod?.isResumed?.() === true
        });
      }
      if (adaptiveFn) {
        slots.CerberusAdaptiveMod = adaptiveFn({
          diskPath: MiaoPluginMBT?.Paths?.OpsPath || process.cwd(),
          diskFloorBytes: (Number(cfg.Cerberus_Disk_Floor_MB) || 512) * 1024 * 1024,
          tickMs: Number(cfg.Cerberus_Adaptive_Tick_Ms) || 5000,
          maxCap: Number(cfg.Cerberus_Max_Global) || 16,
          initialCap: Number(cfg.Cerberus_Max_Global) || 16,
          Hades: logFacade
        });
        if (cfg.Cerberus_Adaptive_Enabled !== false) slots.CerberusAdaptiveMod.Start?.();
      }
      if (schedFn) {
        slots.CerberusSchedulerMod = schedFn({
          CerberusStore: slots.CerberusStoreMod,
          CerberusAdaptive: slots.CerberusAdaptiveMod,
          globalCap: Number(cfg.Cerberus_Max_Global) || 16,
          generationFn: () => Moirai.currentGen,
          channelCapFn: (directive) => {
            const liveCfg = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
            const engineCap = typeof Morpheus?.engineCapacity === "function" ? Morpheus.engineCapacity() : 1;
            const renderBase = Number(liveCfg.Cerberus_BrowserRender_Cap) > 0 ? Math.max(1, Number(liveCfg.Cerberus_BrowserRender_Cap)) : engineCap + 1;
            const fetchBase = Number(liveCfg.Cerberus_BrowserFetch_Cap) > 0 ? Math.max(1, Number(liveCfg.Cerberus_BrowserFetch_Cap)) : 2;
            const pressure = Boolean(directive?.pressure === true);
            const diskBase = 4;
            const diskGradient = Number(directive?.channels?.disk_io?.gradient ?? 1) || 1;
            const diskCap = pressure ? 1 : Math.max(1, Math.min(diskBase, Math.round(diskBase * diskGradient)));
            const workerCap = Math.max(4, Math.min(Number(liveCfg.Harma_Concurrency) || 32, 4 * diskCap));
            if (workerCap !== slots.Harma_Limit_Applied) {
              slots.Harma_Limit_Applied = workerCap;
              if (HotModule?.snapshot?.()?.harma?.loaded === true) {
                Promise.resolve()
                  .then(() => HotModule.load("harma"))
                  .then((worker) => worker?.setConcurrency?.(workerCap))
                  .catch(() => {});
              }
            }
            return {
              browser_render: pressure ? 1 : renderBase,
              browser_fetch: pressure ? 1 : fetchBase,
              disk_io: diskCap
            };
          },
          Hades: logFacade
        });
        slots.CerberusSchedulerMod.Reconcile?.({ generation: Moirai.currentGen });
      }
    } catch (err) {
      Hades.E("定时任务调度加载失败:", err);
      slots.CerberusSchedulerMod = null;
    }
    return slots.CerberusSchedulerMod;
  });
}

async function MorpheusPoolModule(logger = Hades) {
  if (slots.MorpheusPoolMod || !Nomos.isDeployed) return slots.MorpheusPoolMod;
  return ModuleFlight("morpheus_pool", async () => {
    if (slots.MorpheusPoolMod || !Nomos.isDeployed) return slots.MorpheusPoolMod;
    try {
      const cfg = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
      const fn = getFactory(await HotModule.load("morpheus_pool"), "MorpheusPool");
      if (!fn) return null;
      const maxCapacity = Math.max(1, Number(cfg.RenderWorker_Pool_Max) || 4);
      const requested = Number(cfg.MorpheusEngine_Capacity) || 0;
      const freeMb = os.freemem() / 1048576;
      const autoCapacity = freeMb < 800 ? 1 : freeMb < 1600 ? 2 : maxCapacity;
      const capacity = requested > 0 ? Math.min(requested, maxCapacity) : autoCapacity;
      slots.MorpheusPoolMod = fn({
        MBTProcPool: MiaoPluginMBT?.MBTProcc ?? null,
        cacheRoot: path.join(MiaoPluginMBT.Paths.TempNiuPath, "shotium-cache"),
        capacity,
        maxCapacity,
        generationFn: () => Moirai.currentGen,
        resolveRoot: MiaoPluginMBT.Paths.YzPath,
        Hades: Get_Hades(logger)
      });
      return slots.MorpheusPoolMod;
    } catch (err) {
      Get_Hades(logger).W(`渲染子进程池加载失败: ${err?.message ?? err}`);
      return null;
    }
  });
}

async function GitNoticeModule() {
  if (slots.GitNoticeMod || !Nomos.isDeployed) return slots.GitNoticeMod;
  try {
    const fn = getFactory(await HotModule.load("gitnotice"), "GitNotice");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.GitNoticeMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      Argus: slots.ArgusMod,
      DFC,
      Morpheus,
      MasterMsg: slots.MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      Hestia,
      Moirai,
      DocHub: slots.DocHub,
      ErrDoc: slots.ErrDoc,
      HotModule,
      PoseidonSpear,
      Proteus,
      Cerberus,
      CowStore: sharedStore,
      getHandover: () => slots.MoiraiHandoverMod,
      TriggerSelfUpdate: () => {
        if (!MiaoPluginMBT.BootStrap || MiaoPluginMBT.GitMutex.getStats().locked) return null;
        return MiaoPluginMBT._LiveInstance?.ReconcileTask?.() ?? null;
      }
    });
    await Mount_Plugin(slots.GitNoticeMod?.PluginClass, { replace: true, owner: slots.GitNoticeMod });
    await slots.GitNoticeMod?.start?.();
  } catch (err) {
    Hades.E("仓库订阅推送加载失败:", err);
    slots.GitNoticeMod = null;
  }
  return slots.GitNoticeMod;
}

async function QuantumFluxModule() {
  if (slots.QuantumFluxMod || !Nomos.isDeployed) return slots.QuantumFluxMod;
  try {
    const fn = getFactory(await HotModule.load("quantum_flux"), "QuantumFlux");
    slots.QuantumFluxMod = typeof fn === "function" ? fn() : null;
  } catch (error) {
    slots.QuantumFluxMod = null;
    Hades.W(`自动任务模块加载失败: ${error?.message ?? error}`);
  }
  return slots.QuantumFluxMod;
}

async function MoiraiHandoverModule(logger = Hades) {
  if (slots.MoiraiHandoverMod || !Nomos.isDeployed) return slots.MoiraiHandoverMod;
  try {
    const fn = getFactory(await HotModule.load("moirai_handover"), "MoiraiHandover");
    if (typeof fn !== "function") return null;
    slots.MoiraiHandoverMod = fn({ Moirai, ...Log_Bundle() });
  } catch (error) {
    slots.MoiraiHandoverMod = null;
    Hades.W(`跨代在途交接模块加载失败: ${error?.message ?? error}`);
  }
  return slots.MoiraiHandoverMod;
}

async function AnankeCoreModule(logger = Hades) {
  if (slots.AnankeCoreMod) return slots.AnankeCoreMod;
  try {
    const fn = getFactory(await HotModule.load("ananke_core"), "AnankeCore");
    if (typeof fn !== "function") return null;
    slots.AnankeCoreMod = fn({ ...Log_Bundle(), getQuantumFlux: () => slots.QuantumFluxMod });
  } catch (error) {
    slots.AnankeCoreMod = null;
    Hades.W(`核心文件同步模块加载失败: ${error?.message ?? error}`);
  }
  return slots.AnankeCoreMod;
}

async function TycheModule() {
  if (slots.TycheMod || !Nomos.isDeployed) return slots.TycheMod;
  const enabled = MiaoPluginMBT?.MBTConfig?.Stock_Enabled ?? DFC?.Stock_Enabled ?? true;
  if (enabled === false) return null;
  try {
    const fn = getFactory(await HotModule.load("tyche"), "Tyche");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.TycheMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      DFC,
      Morpheus,
      MasterMsg: slots.MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      Hestia,
      Moirai,
      Cerberus,
      QuantumFlux: slots.QuantumFluxMod,
      DocHub: slots.DocHub,
      ErrDoc: slots.ErrDoc,
      HotModule,
      CowStore: sharedStore,
      getHandover: () => slots.MoiraiHandoverMod
    });
    await Mount_Plugin(slots.TycheMod?.PluginClass, { replace: true, owner: slots.TycheMod });
    await slots.TycheMod?.start?.();
  } catch (err) {
    Hades.E("股票大盘加载失败:", err);
    slots.TycheMod = null;
  }
  return slots.TycheMod;
}

async function PlutusModule() {
  if (slots.PlutusMod || !Nomos.isDeployed) return slots.PlutusMod;
  if (!isCapabilityOn("Plutus")) return null;
  const enabled = MiaoPluginMBT?.MBTConfig?.Crypto_Enabled ?? DFC?.Crypto_Enabled ?? true;
  if (enabled === false) return null;
  try {
    const fn = getFactory(await HotModule.load("plutus"), "Plutus");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.PlutusMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      Argus: slots.ArgusMod,
      DFC,
      Morpheus,
      MasterMsg: slots.MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      Hestia,
      Moirai,
      Cerberus,
      QuantumFlux: slots.QuantumFluxMod,
      DocHub: slots.DocHub,
      ErrDoc: slots.ErrDoc,
      HotModule,
      CowStore: sharedStore,
      getHandover: () => slots.MoiraiHandoverMod
    });
    await Mount_Plugin(slots.PlutusMod?.PluginClass, { replace: true, owner: slots.PlutusMod });
    await slots.PlutusMod?.start?.();
  } catch (err) {
    Hades.E("数字加密货币加载失败:", err);
    slots.PlutusMod = null;
  }
  return slots.PlutusMod;
}

async function KairosModule() {
  if (slots.KairosMod || !Nomos.isDeployed) return slots.KairosMod;
  const enabled = MiaoPluginMBT?.MBTConfig?.Fund_Enabled ?? DFC?.Fund_Enabled ?? true;
  if (enabled === false || !isCapabilityOn("Kairos")) return null;
  try {
    const fn = getFactory(await HotModule.load("kairos"), "Kairos");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.KairosMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      DFC,
      Morpheus,
      MasterMsg: slots.MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      MetisError,
      Hestia,
      Moirai,
      Cerberus,
      QuantumFlux: slots.QuantumFluxMod,
      DocHub: slots.DocHub,
      ErrDoc: slots.ErrDoc,
      HotModule,
      AgentSource: slots.AgentSource,
      CowStore: sharedStore,
      getHandover: () => slots.MoiraiHandoverMod
    });
    await Mount_Plugin(slots.KairosMod?.PluginClass, { replace: true, owner: slots.KairosMod });
    await slots.KairosMod?.start?.();
  } catch (err) {
    Hades.E("基金模块加载失败:", err);
    slots.KairosMod = null;
  }
  return slots.KairosMod;
}

async function WeatherModule() {
  if (slots.WeatherMod || !Nomos.isDeployed) return slots.WeatherMod;
  const enabled = MiaoPluginMBT?.MBTConfig?.Weather_Enabled ?? DFC?.Weather_Enabled ?? true;
  if (enabled === false) return null;
  try {
    const fn = getFactory(await HotModule.load("auster"), "Auster");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.WeatherMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      Argus: slots.ArgusMod,
      DFC,
      Morpheus,
      MasterMsg: slots.MasterMsg,
      Pheme,
      common,
      Metis,
      Hestia,
      Moirai,
      Cerberus,
      DocHub: slots.DocHub,
      ErrDoc: slots.ErrDoc,
      HotModule,
      CowStore: sharedStore
    });
    await Mount_Plugin(slots.WeatherMod?.PluginClass, { replace: true, owner: slots.WeatherMod });
    await slots.WeatherMod?.start?.();
  } catch (err) {
    Hades.E("天气查询加载失败:", err);
    slots.WeatherMod = null;
  }
  return slots.WeatherMod;
}

async function AphroditeModule() {
  if (slots.AphroditeMod || !Nomos.isDeployed) return slots.AphroditeMod;
  if (!isCapabilityOn("Aphrodite")) return null;
  try {
    const fn = getFactory(await HotModule.load("aphrodite"), "Aphrodite");
    if (!fn) return null;
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.AphroditeMod = fn({
      MiaoPluginMBT,
      Nomos,
      Ananke,
      ...Log_Bundle(),
      Hermes,
      Argus: slots.ArgusMod,
      DFC,
      Morpheus,
      MasterMsg: slots.MasterMsg,
      Pheme,
      common,
      yzPath: MiaoPluginMBT.Paths.YzPath,
      opsPath: MiaoPluginMBT.Paths.OpsPath,
      segment,
      Metis,
      Hestia,
      Moirai,
      Cerberus,
      CowStore: sharedStore,
      DocHub: slots.DocHub,
      ErrDoc: slots.ErrDoc
    });
    await Mount_Plugin(slots.AphroditeMod?.PluginClass, { replace: true, owner: slots.AphroditeMod });
    await slots.AphroditeMod?.start?.();
  } catch (err) {
    Hades.E("图站鉴赏加载失败:", err);
    slots.AphroditeMod = null;
  }
  return slots.AphroditeMod;
}

async function IrisModule() {
  if (slots.IrisMod) return slots.IrisMod;
  try {
    const fn = getFactory(await HotModule.load("iris"), "Iris");
    if (!fn) return null;
    slots.IrisMod = fn({
      MiaoPluginMBT,
      DFC,
      Pheme,
      Ananke,
      Cerberus,
      ...Log_Bundle(),
      Hermes,
      UA_Pool: (platform) => Nomos.CleanDataPool("UA_Pool", Hades, { randomUA: true, platform })
    });
    if (!slots.IrisMounted && slots.IrisMod?.PluginClass) {
      slots.IrisMounted = (await Mount_Plugin(slots.IrisMod.PluginClass, { replace: true })) === true;
    }
  } catch (err) {
    Hades.E("短视频解析加载失败:", err);
    slots.IrisMod = null;
  }
  return slots.IrisMod;
}

async function DepsModule() {
  if (slots.DepsMod) return slots.DepsMod;
  try {
    const fn = getFactory(await HotModule.load("deps"), "EnsureDeps");
    slots.DepsMod = fn
      ? fn({
          MBTPipeControl,
          Ananke,
          Cerberus,
          ...Log_Bundle()
        })
      : _DepsFallback;
  } catch (err) {
    Hades.E("系统依赖安装加载失败:", err);
    slots.DepsMod = _DepsFallback;
  }
  return slots.DepsMod;
}

const Extension_Names = new Set();

const Extension_Root = () => (Nomos.isDeployed ? path.join(MiaoPluginMBT.Paths.OpsPath, "modules") : path.join(Nomos.ResPoolDir, "modules"));


async function ExtensionModule(Hades) {
  const root = Extension_Root();
  const entries = await fsPromises.readdir(root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (Disabled_Hot_Module_Set.has(entry.name)) continue;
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
        getArgus: () => slots.ArgusMod,
        mountPlugin: Extension_Mount, extensionPath
      });
    } catch (err) {
      Hades?.E?.(`扩展挂载失败: ${name}`, err);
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

async function SentinelModule() {
  try {
    const fn = getFactory(await HotModule.load("sentinel"), "Sentinel");
    if (fn) slots.Sentinel = fn({
      HotModule, DocHub: slots.DocHub, ErrDoc: slots.ErrDoc, Ananke, Nomos, ...Log_Bundle(),
      MiaoPluginMBT, Pheme, Cerberus, Morpheus
    });
  } catch (err) {
    Hades.E("自检巡检服务加载失败:", err);
  }
}

async function FaultRulesModule() {
  try {
    slots.FaultRulesMod = await HotModule.load("fault_rules");
  } catch {
    slots.FaultRulesMod = null;
  }
}

async function TakeoverModule() {
  try {
    const fn = getFactory(await HotModule.load("takeover"), "Takeover");
    if (fn) slots.TakeoverMod = fn({ ...Log_Bundle(), MiaoPluginMBT, DFC, MBTPipeControl, PoseidonSpear, YzPath, DocHub: slots.DocHub, Cerberus });
  } catch (err) {
    slots.TakeoverMod = null;
    Hades.E("更新接管加载失败:", err);
  }
}

async function SettingsModule() {
  try {
    const fn = getFactory(await HotModule.load("settings"), "Settings");
    slots.SettingsMod = fn
      ? fn({
          MiaoPluginMBT,
          DFC,
          PFL,
          Nomos,
          Ananke,
          Pheme,
          Morpheus,
          ...Log_Bundle(),
          getCreTargets,
          getPanel: () => slots.PanelMod,
          loadPanel: () => PanelModule(),
          getPanelApi: () => slots.PanelApiMod,
          loadPanelApi: () => PanelApiModule(),
          getTakeover: () => slots.TakeoverMod,
          getArgusCaller: () => slots.ArgusCallerMod,
          getDocHub: () => slots.DocHub
        })
      : null;
  } catch (err) {
    slots.SettingsMod = null;
    Hades.E("设置面板加载失败:", err);
  }
  return slots.SettingsMod;
}

async function SettingsIntentModule() {
  if (slots.SettingsIntentMod) return slots.SettingsIntentMod;
  try {
    const fn = getFactory(await HotModule.load("settings_intent"), "SettingsIntent");
    slots.SettingsIntentMod = fn
      ? fn({ SettingsSource: () => slots.SettingsMod, Ananke, HotModule, Hermes, Cerberus, getCore: () => MiaoPluginMBT, ...Log_Bundle() })
      : null;
  } catch {
    slots.SettingsIntentMod = null;
  }
  return slots.SettingsIntentMod;
}

async function FilterModule() {
  if (slots.FilterMod) return slots.FilterMod;
  try {
    const fn = getFactory(await HotModule.load("filter"), "Filter");
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.FilterMod = fn
      ? fn({
          MiaoPluginMBT,
          Nomos,
          Ananke,
          Pheme,
          Morpheus,
          DFC,
          MBTPagination,
          Version,
          MetisError,
          common,
          toPosix,
          toFileUrl,
          ...Log_Bundle(),
          getDocHub: () => slots.DocHub,
          getTianshu: () => slots.Tianshu,
          CowStore: sharedStore
        })
      : null;
  } catch (err) {
    slots.FilterMod = null;
    Hades.E("封禁管理加载失败:", err);
  }
  return slots.FilterMod;
}

async function NemesisModule() {
  if (slots.NemesisMod) return slots.NemesisMod;
  if (!isCapabilityOn("Nemesis")) return null;
  try {
    const fn = getFactory(await HotModule.load("nemesis"), "Nemesis");
    if (!fn) return null;
    const mod = fn({
      getStore: () => Moirai.slot(Store_Slot),
      YzPath,
      toFileUrl,
      Morpheus,
      Pheme,
      MiaoPluginMBT,
      Hades,
      DocHub: slots.DocHub
    });
    await mod?.init?.();
    slots.NemesisMod = mod;
  } catch (err) {
    slots.NemesisMod = null;
    Hades.E("违禁词拦截加载失败:", err);
  }
  return slots.NemesisMod;
}

async function ShowcaseModule() {
  if (slots.ShowcaseMod) return slots.ShowcaseMod;
  try {
    const fn = getFactory(await HotModule.load("showcase"), "Showcase");
    const sharedStore = await CowStoreModule().catch(() => null);
    slots.ShowcaseMod = fn
      ? fn({
          MiaoPluginMBT,
          Nomos,
          Ananke,
          Pheme,
          Morpheus,
          Cerberus,
          MBTAdapterEnv,
          MBTPagination,
          DFC,
          PFL,
          Valid_Tags,
          Commit_Prefix_Map,
          Commit_Game_Prefixes,
          Img_Re,
          Repo1,
          Repo2,
          Repo3,
          Repo4,
          common,
          getCreTargets,
          toPosix,
          toFileUrl,
          toBase64Url,
          ...Log_Bundle(),
          loadHarma: () => HotModule.load("harma", { dirNames: Nomos.DirNames }),
          getDocHub: () => slots.DocHub,
          getTianshu: () => slots.Tianshu,
          getPanel: () => slots.PanelMod,
          getCreFace: () => slots.CreFaceMod,
          getMapTile: () => slots.MBTMapTileAss,
          getFilter: () => slots.FilterMod,
          getCapsule: () => slots.MBTCapsuleAss,
          HotModule,
          getPanelApi: () => slots.PanelApiMod,
          getExtensionCount: () => Extension_Names.size,
          CowStore: sharedStore,
          Hermes,
          getArgus: () => slots.ArgusMod,
          getNyx: () => slots.Nyx
        })
      : null;
  } catch (err) {
    slots.ShowcaseMod = null;
    Hades.E("状态看板加载失败:", err);
  }
  return slots.ShowcaseMod;
}

async function AuthModule() {
  if (slots.AuthMod) return slots.AuthMod;
  if (!isCapabilityOn("Studio")) return null;
  try {
    const fn = getFactory(await HotModule.load("auth"), "Auth");
    slots.AuthMod = fn ? fn({ MiaoPluginMBT, DFC, Hestia }) : null;
  } catch (err) {
    slots.AuthMod = null;
    Hades.E("登录验证模块加载失败:", err);
  }
  return slots.AuthMod;
}

async function StudioModule() {
  if (slots.StudioMod) return slots.StudioMod;
  if (!isStudioAvailable()) return null;
  try {
    const studioNS = await HotModule.load("studio");
    slots.Studio_Min_Version = studioNS?.Studio_Min_Version ?? slots.Studio_Min_Version;
    const fn = getFactory(studioNS, "Studio");
    slots.StudioMod = fn
      ? fn({
          MiaoPluginMBT,
          Nomos,
          Ananke,
          DFC,
          Metis,
          MetisError,
          Hestia,
          Moirai,
          Cerberus,
          Pheme,
          DocHub: slots.DocHub,
          Hermes,
          common,
          EnsureDeps: () => slots.DepsMod,
          Morpheus,
          getCore: () => MiaoPluginMBT,
          Version,
          Studio_Min_Version: slots.Studio_Min_Version,
          Auth: await AuthModule(),
          report: null
        })
      : null;
  } catch (err) {
    slots.StudioMod = null;
    Hades.E("CowStudio 管理模块加载失败:", err);
  }
  return slots.StudioMod;
}

async function CommandsModule() {
  if (slots.CommandsMod) return slots.CommandsMod;
  if (!isCapabilityOn("Studio")) return null;
  try {
    await AuthModule();
    await StudioModule();
    if (!isStudioAvailable()) return null;
    const fn = getFactory(await HotModule.load("commands"), "Commands");
    const source = fn
      ? fn({
          MiaoPluginMBT,
          Pheme,
          DocHub: slots.DocHub,
          Version,
          Studio_Min_Version: slots.Studio_Min_Version,
          getCore: () => MiaoPluginMBT,
          getStudio: () => slots.StudioMod,
          getAuth: () => slots.AuthMod
        })
      : null;
    if (!source?.PluginClass) {
      slots.CommandsMod = null;
      return null;
    }
    await Mount_Plugin(source.PluginClass, { createTask: false, replace: true, owner: source });
    slots.CommandsMod = source;
  } catch (err) {
    slots.CommandsMod = null;
    Hades.E("CowStudio 指令模块加载失败:", err);
  }
  return slots.CommandsMod;
}


async function Post_Deploy_Mount(Hades) {
  try {
    await MoiraiHandoverModule(Hades).catch(() => null);
    await AnankeCoreModule(Hades).catch(() => null);
    await CowStoreModule(Hades).catch(() => null);
    await CerberusModule(Hades).catch(() => null);
    await QuantumFluxModule();
    await FaultRulesModule();
    await HermesClientModule();
    await ArgusModule();
    await ArgusCallerModule();
    await FilterModule();
    await NemesisModule();
    await ShowcaseModule();
    await ExtensionModule(Hades);
    await FetcherModule();
    await GitNoticeModule();
    await TycheModule();
    await PlutusModule();
    await KairosModule();
    await WeatherModule();
    await AphroditeModule();
    await CommandsModule();
    await NoticeModule();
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
    const steps = [
      () => MoiraiHandoverModule(Hades),
      () => CowStoreModule(Hades),
      () => CerberusModule(Hades),
      QuantumFluxModule,
      () => AnankeCoreModule(Hades),
      HermesClientModule,
      NyxModule,
      TianshuModule,
      FaultRulesModule,
      DockerModule,
      ProtocolModule,
      DocHubModule,
      ArgusModule,
      ArgusCallerModule,
      MasterMsgModule,
      CreFaceModule,
      MapTileModule,
      CapsuleModule,
      FilterModule,
      NemesisModule,
      PanelModule,
      PanelApiModule,
      SettingsModule,
      ShowcaseModule,
      DepsModule
    ];
    steps.push(IrisModule);
    steps.push(async () => {
      await ExtensionModule(Hades);
    });
    steps.push(FetcherModule, SentinelModule, TakeoverModule, GitNoticeModule, TycheModule, PlutusModule, KairosModule, WeatherModule, AphroditeModule);
    for (const step of steps) {
      await step();
      if (gen !== Moirai.currentGen) return false;
    }
    slots.MoiraiHandoverMod?.finish?.();
    return true;
  });
}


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
  {
    name: "harma",
    label: "Harma 线程",
    resolvePath: () => modPath("infra", "Harma.js"),
    fallback: harmaFallback,
    factory: harmaFactory
  },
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

let Janus_Disposed = false;
async function dispose() {
  if (Janus_Disposed) return;
  Janus_Disposed = true;
  try {
    slots.NemesisMod?.dispose?.();
  } catch {}
  slots.NemesisMod = null;
  try {
    await slots.ArgusCallerMod?.dispose?.();
  } catch {}
  slots.ArgusCallerMod = null;
  PanelPatch.uninstall();
  await stopPanelApi();
}

  return {
    HermesClientModule,
    ArgusModule,
    ArgusCallerModule,
    DocHubModule,
    NyxModule,
    TianshuModule,
    DockerModule,
    ProtocolModule,
    MasterMsgModule,
    NoticeModule,
    CreFaceModule,
    MapTileModule,
    CapsuleModule,
    PanelModule,
    PanelApiModule,
    stopPanelApi,
    FetcherModule,
    CowStoreModule,
    CerberusModule,
    MorpheusPoolModule,
    GitNoticeModule,
    QuantumFluxModule,
    MoiraiHandoverModule,
    AnankeCoreModule,
    TycheModule,
    PlutusModule,
    KairosModule,
    WeatherModule,
    AphroditeModule,
    IrisModule,
    DepsModule,
    ExtensionModule,
    reloadExtensions,
    SentinelModule,
    FaultRulesModule,
    TakeoverModule,
    SettingsModule,
    SettingsIntentModule,
    FilterModule,
    NemesisModule,
    ShowcaseModule,
    AuthModule,
    StudioModule,
    CommandsModule,
    Post_Deploy_Mount,
    initModules,
    PanelPatch,
    dispose
  };
};

export default { Create_Janus };
