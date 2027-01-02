import os from "node:os";
import path from "node:path";
import { Resolve_Hades } from "./Hades.js";
import { Tier_Order } from "./Janus_Manifest.js";

const Get_Factory = (mod, name) => mod?.[name] ?? mod?.default?.[name];

const Strip_Optional = (dep) => (dep.endsWith("?") ? dep.slice(0, -1) : dep);

export function Validate_Manifest(manifest = []) {
  if (!Array.isArray(manifest)) throw new Error("模块清单必须是数组");
  const byName = new Map();
  const byLoader = new Map();

  for (const desc of manifest) {
    if (!desc || typeof desc.name !== "string" || !desc.name.trim()) {
      throw new Error("模块清单存在缺少 name 的描述符");
    }
    if (byName.has(desc.name)) {
      throw new Error(`模块清单存在重复模块名: ${desc.name}`);
    }
    if (!desc.useHostFactory && (typeof desc.entry !== "string" || !desc.entry.trim())) {
      throw new Error(`模块清单项 ${desc.name} 缺少有效的 entry 路径`);
    }
    if (!Object.hasOwn(Tier_Order, desc.tier)) {
      throw new Error(`模块清单项 ${desc.name} 的 tier 无效: ${String(desc.tier)}`);
    }
    byName.set(desc.name, desc);
    if (desc.loaderName) {
      if (byLoader.has(desc.loaderName)) {
        throw new Error(`模块清单存在重复装载器名: ${desc.loaderName}`);
      }
      byLoader.set(desc.loaderName, desc);
    }
  }

  for (const desc of manifest) {
    for (const rawDep of desc.deps ?? []) {
      const isOptional = typeof rawDep === "string" && rawDep.endsWith("?");
      const depName = Strip_Optional(String(rawDep ?? ""));
      if (!depName) continue;
      if (!isOptional && !byName.has(depName)) {
        throw new Error(`模块 ${desc.name} 声明了不存在的强依赖: ${depName}`);
      }
    }
  }

  const color = new Map();
  const stack = [];
  const Visit_Cycle = (name) => {
    const state = color.get(name) ?? 0;
    if (state === 2) return;
    if (state === 1) {
      const idx = stack.indexOf(name);
      const chain = [...stack.slice(idx), name].join(" -> ");
      throw new Error(`模块清单存在循环依赖: ${chain}`);
    }
    color.set(name, 1);
    stack.push(name);
    const desc = byName.get(name);
    for (const rawDep of desc?.deps ?? []) {
      const depName = Strip_Optional(String(rawDep ?? ""));
      if (depName && byName.has(depName)) Visit_Cycle(depName);
    }
    stack.pop();
    color.set(name, 2);
  };

  for (const desc of manifest) Visit_Cycle(desc.name);

  const inDegree = new Map();
  const consumers = new Map();
  for (const desc of manifest) {
    inDegree.set(desc.name, 0);
    consumers.set(desc.name, []);
  }
  for (const desc of manifest) {
    const seenDeps = new Set();
    for (const rawDep of desc.deps ?? []) {
      const depName = Strip_Optional(String(rawDep ?? ""));
      if (!depName || !byName.has(depName) || depName === desc.name || seenDeps.has(depName)) continue;
      seenDeps.add(depName);
      inDegree.set(desc.name, (inDegree.get(desc.name) ?? 0) + 1);
      consumers.get(depName).push(desc.name);
    }
  }

  const ready = manifest.filter((desc) => inDegree.get(desc.name) === 0).map((desc) => desc.name);
  const Compare_Names = (aName, bName) => {
    const aDesc = byName.get(aName);
    const bDesc = byName.get(bName);
    const tierDiff = (Tier_Order[aDesc.tier] ?? 99) - (Tier_Order[bDesc.tier] ?? 99);
    if (tierDiff !== 0) return tierDiff;
    return (aDesc.initOrder ?? 999) - (bDesc.initOrder ?? 999);
  };
  ready.sort(Compare_Names);

  const topoOrder = [];
  while (ready.length > 0) {
    const current = ready.shift();
    topoOrder.push(current);
    for (const nextName of consumers.get(current) ?? []) {
      const nextDeg = inDegree.get(nextName) - 1;
      inDegree.set(nextName, nextDeg);
      if (nextDeg === 0) {
        ready.push(nextName);
        ready.sort(Compare_Names);
      }
    }
  }

  return { valid: true, topoOrder, byName, byLoader };
}

const Dispose_One = async (inst) => {
  if (!inst || typeof inst !== "object") return;
  const cleaner = inst.dispose ?? inst.terminate ?? inst.Terminate ?? inst.stop ?? inst.Stop ?? inst.Close;
  if (typeof cleaner !== "function") return;
  try {
    await cleaner.call(inst);
  } catch {}
};

export async function Dispose_All(activeSlots, topoOrder = []) {
  if (!activeSlots) return 0;
  const ordered = Array.isArray(topoOrder) ? [...topoOrder].reverse() : [];
  const disposed = new Set();
  let count = 0;

  for (const name of ordered) {
    const inst = activeSlots instanceof Map ? activeSlots.get(name) : activeSlots[name];
    if (!inst) continue;
    disposed.add(name);
    await Dispose_One(inst);
    if (activeSlots instanceof Map) activeSlots.delete(name);
    count += 1;
  }

  const remainingKeys = activeSlots instanceof Map ? [...activeSlots.keys()] : Object.keys(activeSlots);
  for (const name of remainingKeys) {
    if (disposed.has(name)) continue;
    const inst = activeSlots instanceof Map ? activeSlots.get(name) : activeSlots[name];
    if (!inst) continue;
    await Dispose_One(inst);
    if (activeSlots instanceof Map) activeSlots.delete(name);
    count += 1;
  }

  return count;
}

export function Create_Janus_Registry(options = {}) {
  const {
    manifest = [],
    serviceBag = {},
    hostAdapter = null,
    onStopPanelApi = null
  } = options;

  const validated = Validate_Manifest(manifest);
  const { topoOrder, byName, byLoader } = validated;
  const { infra = {}, runtime = {}, helpers = {}, deps = {} } = serviceBag;
  const slots = deps.slots ?? {};
  const Hades = infra.Hades;
  const HotModule = infra.HotModule;
  const Moirai = infra.Moirai;
  const Nomos = infra.Nomos;
  const activeSlots = new Map();
  const inflight = new Map();
  const mountedPlugins = new Map();

  const Mount_Helper = () =>
    typeof hostAdapter?.mountPlugin === "function" ? hostAdapter.mountPlugin : runtime.Mount_Plugin;

  const Unmount_Helper = () =>
    typeof hostAdapter?.unmountPlugin === "function" ? hostAdapter.unmountPlugin : runtime.Unmount_Plugin;

  const Resolve_Config_Gate = (desc) => {
    if (!desc.configGate) return true;
    const { key, defaultVal = true } = desc.configGate;
    const val = runtime.MiaoPluginMBT?.MBTConfig?.[key] ?? runtime.DFC?.[key] ?? defaultVal;
    return val !== false;
  };

  const Check_Gates = (desc) => {
    if (runtime.Disabled_Hot_Module_Set?.has?.(desc.name)) return false;
    if (desc.requireDeployed && !Nomos?.isDeployed) return false;
    if (desc.capability && !runtime.isCapabilityOn?.(desc.capability)) return false;
    if (desc.requireStudio && !runtime.isStudioAvailable?.()) return false;
    if (!Resolve_Config_Gate(desc)) return false;
    return true;
  };

  const Apply_Fallback = (desc) => {
    const stubs = helpers.stubs ?? {};
    if (desc.fallbackKey && Object.hasOwn(stubs, desc.fallbackKey)) {
      slots[desc.slotKey] = stubs[desc.fallbackKey];
    } else if (desc.slotKey && desc.slotKey !== "__CowStoreSlot") {
      slots[desc.slotKey] = null;
    }
    if (desc.secondaryFallbackKey && Object.hasOwn(stubs, desc.secondaryFallbackKey)) {
      slots[desc.secondarySlotKey] = stubs[desc.secondaryFallbackKey];
    }
    return desc.slotKey && desc.slotKey !== "__CowStoreSlot" ? slots[desc.slotKey] : null;
  };

  const Resolve_CowStore = async (logger = Hades) => {
    const snap = HotModule?.snapshot?.()?.cowstore;
    const targetGen = ((Moirai?.currentGen ?? 0) * 100000) + (Number(snap?.reloadSeq ?? snap?.gen ?? 0) || 0) + 1;
    const existing = Moirai?.slot?.(infra.Store_Slot);
    if (existing && existing.Backend !== "none" && existing.BirthGen === targetGen) {
      activeSlots.set("cowstore", existing);
      return existing;
    }
    const mod = await HotModule.load("cowstore");
    const fn = Get_Factory(mod, "CowStore");
    if (!fn) return null;
    const cfg = runtime.MiaoPluginMBT?.MBTConfig ?? runtime.DFC ?? {};
    const comResPath =
      runtime.MiaoPluginMBT?.Paths?.ComResPath ??
      path.join(runtime.MiaoPluginMBT?.Paths?.YzPath || "", "resources", "CowCoos", "CowCoo");
    const store = fn({
      dir: String(cfg.CowStore_Dir || comResPath),
      enabled: cfg.CowStore_Enabled !== false,
      walLimitMB: Number(cfg.CowStore_Wal_Limit_MB) || 32,
      pruneHour: cfg.CowStore_Prune_Hour ?? 9,
      generation: targetGen,
      Hestia: infra.Hestia,
      Metis: infra.Metis,
      Cerberus: infra.Cerberus,
      Hades: Resolve_Hades(infra, logger),
      getDocHub: deps.getDocHub
    });
    await store.Open?.();
    Moirai?.setSlot?.(infra.Store_Slot, store);
    activeSlots.set("cowstore", store);
    return store;
  };

  const Resolve_Cerberus = async (logger = Hades) => {
    if (slots.CerberusSchedulerMod || !Nomos?.isDeployed) return slots.CerberusSchedulerMod ?? null;
    try {
      const cfg = runtime.MiaoPluginMBT?.MBTConfig ?? runtime.DFC ?? {};
      const sharedStore = await resolve("cowstore", { logger }).catch(() => null);
      const storeFn = Get_Factory(await HotModule.load("cerberus_store"), "CerberusStore");
      const outboxFn = Get_Factory(await HotModule.load("cerberus_outbox"), "CerberusOutbox");
      const adaptiveFn = Get_Factory(await HotModule.load("cerberus_adaptive"), "CerberusAdaptive");
      const schedFn = Get_Factory(await HotModule.load("cerberus_scheduler"), "CerberusScheduler");
      const logFacade = Resolve_Hades(infra, logger);

      if (storeFn && sharedStore) {
        slots.CerberusStoreMod = storeFn({ Store: sharedStore, Hades: logFacade });
        activeSlots.set("cerberus_store", slots.CerberusStoreMod);
        try {
          slots.CerberusStoreMod.Prune_History?.(cfg.Cerberus_Store_Prune_Days ?? runtime.DFC?.Cerberus_Store_Prune_Days);
        } catch (err) {
          logFacade?.W?.(`调度历史清理失败: ${err?.message ?? err}`);
        }
      }
      if (outboxFn && slots.CerberusStoreMod) {
        slots.CerberusOutboxMod = outboxFn({ CerberusStore: slots.CerberusStoreMod, Store: sharedStore, Hades: logFacade });
        activeSlots.set("cerberus_outbox", slots.CerberusOutboxMod);
        slots.CerberusOutboxMod.Recover_On_Boot?.({
          maxAgeMs: Number(cfg.Cerberus_Outbox_Max_Age_Ms) || 3600000,
          reload: slots.MoiraiHandoverMod?.isResumed?.() === true
        });
      }
      if (adaptiveFn) {
        slots.CerberusAdaptiveMod = adaptiveFn({
          diskPath: runtime.MiaoPluginMBT?.Paths?.OpsPath || process.cwd(),
          diskFloorBytes: (Number(cfg.Cerberus_Disk_Floor_MB) || 512) * 1024 * 1024,
          tickMs: Number(cfg.Cerberus_Adaptive_Tick_Ms) || 5000,
          maxCap: Number(cfg.Cerberus_Max_Global) || 16,
          initialCap: Number(cfg.Cerberus_Max_Global) || 16,
          Hades: logFacade
        });
        activeSlots.set("cerberus_adaptive", slots.CerberusAdaptiveMod);
        if (cfg.Cerberus_Adaptive_Enabled !== false) slots.CerberusAdaptiveMod.Start?.();
      }
      if (schedFn) {
        slots.CerberusSchedulerMod = schedFn({
          CerberusStore: slots.CerberusStoreMod,
          CerberusAdaptive: slots.CerberusAdaptiveMod,
          globalCap: Number(cfg.Cerberus_Max_Global) || 16,
          generationFn: () => Moirai?.currentGen ?? 0,
          channelCapFn: (directive) => {
            const liveCfg = runtime.MiaoPluginMBT?.MBTConfig ?? runtime.DFC ?? {};
            const engineCap = typeof runtime.Morpheus?.engineCapacity === "function" ? runtime.Morpheus.engineCapacity() : 1;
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
        slots.CerberusSchedulerMod.Reconcile?.({ generation: Moirai?.currentGen ?? 0 });
        activeSlots.set("cerberus_scheduler", slots.CerberusSchedulerMod);
      }
    } catch (err) {
      Hades?.E?.("定时任务调度加载失败:", err);
      slots.CerberusSchedulerMod = null;
    }
    return slots.CerberusSchedulerMod ?? null;
  };

  const Build_Special_Ctx = async (desc, sharedStore) => {
    if (desc.name === "argus") {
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
        agentCache = factory({ Ananke: infra.Ananke, Hermes: infra.Hermes, Cerberus: infra.Cerberus, getCore: infra.getCore });
        agentVersion = version;
        return agentCache;
      };
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Nomos,
        Hestia: infra.Hestia,
        Moirai,
        ...infra.Log_Bundle(),
        Hermes: infra.Hermes,
        Morpheus: runtime.Morpheus,
        CowStore: sharedStore,
        getAgent,
        opsPath: runtime.MiaoPluginMBT?.Paths?.OpsPath || "",
        yzPath: runtime.MiaoPluginMBT?.Paths?.YzPath || ""
      };
    }

    if (desc.name === "argus_caller") {
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        DFC: runtime.DFC,
        Pheme: runtime.Pheme,
        ...infra.Log_Bundle(),
        Moirai,
        Hestia: infra.Hestia,
        getArgus: deps.getArgus,
        UA_Pool: (platform) => Nomos.CleanDataPool("UA_Pool", Hades, { randomUA: true, platform }),
        mountPlugin: Mount_Helper(),
        unmountPlugin: Unmount_Helper(),
        yzPath: runtime.MiaoPluginMBT?.Paths?.YzPath || ""
      };
    }

    if (desc.name === "notice") {
      return {
        ...infra.Log_Bundle(),
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Nomos,
        Ananke: infra.Ananke,
        common: helpers.common,
        Hestia: infra.Hestia,
        Moirai,
        CowStore: sharedStore,
        oshirase: (msg, opts) => slots.MasterMsg?.oshirase?.(msg, null, 0, opts)
      };
    }

    if (desc.name === "filter") {
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Nomos,
        Ananke: infra.Ananke,
        Pheme: runtime.Pheme,
        Morpheus: runtime.Morpheus,
        DFC: runtime.DFC,
        MBTPagination: runtime.MBTPagination,
        Version: runtime.Version,
        MetisError: infra.MetisError,
        common: helpers.common,
        toPosix: helpers.toPosix,
        toFileUrl: helpers.toFileUrl,
        ...infra.Log_Bundle(),
        getDocHub: deps.getDocHub,
        getTianshu: deps.getTianshu,
        CowStore: sharedStore
      };
    }

    if (desc.name === "nemesis") {
      return {
        getStore: () => Moirai?.slot?.(infra.Store_Slot),
        YzPath: runtime.YzPath,
        toFileUrl: helpers.toFileUrl,
        Morpheus: runtime.Morpheus,
        Pheme: runtime.Pheme,
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Hades,
        DocHub: slots.DocHub
      };
    }

    if (desc.name === "panel") {
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Nomos,
        Ananke: infra.Ananke,
        MBTCF: slots.FilterMod ?? helpers.stubs?._FilterStub,
        DFC: runtime.DFC,
        Moirai,
        Hestia: infra.Hestia,
        Themis: infra.Themis,
        Tianshu: slots.Tianshu,
        Cerberus: infra.Cerberus,
        HotModule,
        ...infra.Log_Bundle(),
        toPosix: helpers.toPosix,
        toFileUrl: helpers.toFileUrl,
        Pheme: runtime.Pheme,
        DockerMod: slots.DockerMod,
        DocHub: slots.DocHub
      };
    }

    if (desc.name === "panelapi") {
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Nomos,
        Ananke: infra.Ananke,
        DFC: runtime.DFC,
        Moirai,
        Hestia: infra.Hestia,
        ...infra.Log_Bundle(),
        PanelSource: deps.getPanel,
        DiagSource: () => ({
          renderer: typeof runtime.Morpheus?.status === "function" ? runtime.Morpheus.status() : null,
          pool: typeof runtime.Morpheus?.status === "function" ? (runtime.Morpheus.status()?.renderPool ?? null) : null,
          traces: typeof runtime.Morpheus?.diagnostics === "function" ? runtime.Morpheus.diagnostics().slice(-runtime.Trace_Limit_For_Api) : [],
          scheduler: typeof slots.CerberusSchedulerMod?.Snapshot === "function" ? slots.CerberusSchedulerMod.Snapshot() : null,
          adaptive: typeof slots.CerberusAdaptiveMod?.Snapshot === "function" ? slots.CerberusAdaptiveMod.Snapshot() : null,
          memory: typeof process?.memoryUsage === "function" ? { ...process.memoryUsage() } : null
        }),
        DockerMod: slots.DockerMod,
        DocHub: slots.DocHub
      };
    }

    if (desc.name === "settings") {
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        DFC: runtime.DFC,
        PFL: runtime.PFL,
        Nomos,
        Ananke: infra.Ananke,
        Pheme: runtime.Pheme,
        Morpheus: runtime.Morpheus,
        ...infra.Log_Bundle(),
        getCreTargets: helpers.getCreTargets,
        getPanel: deps.getPanel,
        loadPanel: deps.loadPanel,
        getPanelApi: deps.getPanelApi,
        loadPanelApi: deps.loadPanelApi,
        getTakeover: deps.getTakeover,
        getArgusCaller: deps.getArgusCaller,
        getDocHub: deps.getDocHub
      };
    }

    if (desc.name === "showcase") {
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Nomos,
        Ananke: infra.Ananke,
        Pheme: runtime.Pheme,
        Morpheus: runtime.Morpheus,
        Cerberus: infra.Cerberus,
        MBTAdapterEnv: runtime.MBTAdapterEnv,
        MBTPagination: runtime.MBTPagination,
        DFC: runtime.DFC,
        PFL: runtime.PFL,
        Valid_Tags: helpers.Valid_Tags,
        Commit_Prefix_Map: helpers.Commit_Prefix_Map,
        Commit_Game_Prefixes: helpers.Commit_Game_Prefixes,
        Img_Re: helpers.Img_Re,
        Repo1: helpers.Repo1,
        Repo2: helpers.Repo2,
        Repo3: helpers.Repo3,
        Repo4: helpers.Repo4,
        common: helpers.common,
        getCreTargets: helpers.getCreTargets,
        toPosix: helpers.toPosix,
        toFileUrl: helpers.toFileUrl,
        toBase64Url: helpers.toBase64Url,
        ...infra.Log_Bundle(),
        loadHarma: () => HotModule.load("harma", { dirNames: Nomos.DirNames }),
        getDocHub: deps.getDocHub,
        getTianshu: deps.getTianshu,
        getPanel: deps.getPanel,
        getCreFace: deps.getCreFace,
        getMapTile: deps.getMapTile,
        getFilter: deps.getFilter,
        getCapsule: deps.getCapsule,
        HotModule,
        getPanelApi: deps.getPanelApi,
        getExtensionCount: () => deps.loaders?.getExtensionCount?.() ?? 0,
        CowStore: sharedStore,
        Hermes: infra.Hermes,
        getArgus: deps.getArgus,
        getNyx: deps.getNyx
      };
    }

    if (desc.name === "studio") {
      return {
        MiaoPluginMBT: runtime.MiaoPluginMBT,
        Nomos,
        Ananke: infra.Ananke,
        DFC: runtime.DFC,
        Metis: infra.Metis,
        MetisError: infra.MetisError,
        Hestia: infra.Hestia,
        Moirai,
        Cerberus: infra.Cerberus,
        Pheme: runtime.Pheme,
        DocHub: slots.DocHub,
        Hermes: infra.Hermes,
        common: helpers.common,
        EnsureDeps: () => slots.DepsMod,
        Morpheus: runtime.Morpheus,
        getCore: () => runtime.MiaoPluginMBT,
        Version: runtime.Version,
        Studio_Min_Version: slots.Studio_Min_Version,
        Auth: slots.AuthMod ?? (await resolve("auth").catch(() => null)),
        report: null
      };
    }

    if (desc.name === "morpheus_pool") {
      const cfg = runtime.MiaoPluginMBT?.MBTConfig ?? runtime.DFC ?? {};
      const maxCapacity = Math.max(1, Number(cfg.RenderWorker_Pool_Max) || 4);
      const requested = Number(cfg.MorpheusEngine_Capacity) || 0;
      const freeMb = os.freemem() / 1048576;
      const autoCapacity = freeMb < 800 ? 1 : freeMb < 1600 ? 2 : maxCapacity;
      const capacity = requested > 0 ? Math.min(requested, maxCapacity) : autoCapacity;
      return {
        MBTProcPool: runtime.MiaoPluginMBT?.MBTProcc ?? null,
        cacheRoot: path.join(runtime.MiaoPluginMBT?.Paths?.TempNiuPath || os.tmpdir(), "shotium-cache"),
        capacity,
        maxCapacity,
        generationFn: () => Moirai?.currentGen ?? 0,
        resolveRoot: runtime.MiaoPluginMBT?.Paths?.YzPath || "",
        Hades: Resolve_Hades(infra, Hades)
      };
    }

    return null;
  };

  const Execute_Resolve = async (desc, resolveOpts = {}) => {
    const { force = false, logger = Hades } = resolveOpts;

    if (!Check_Gates(desc)) {
      if (desc.name === "commands") slots.CommandsMod = null;
      return null;
    }

    if (desc.name === "cowstore") return await Resolve_CowStore(logger);
    if (desc.name === "cerberus_scheduler") return await Resolve_Cerberus(logger);

    if (!force && desc.slotKey && slots[desc.slotKey] && !desc.alwaysResolve && desc.name !== "panel") {
      if (desc.name === "argus_caller") {
        try {
          await slots.ArgusCallerMod?.Sync_Enabled?.(slots.ArgusCallerMod?.Is_Enabled?.() === true);
        } catch {}
      }
      return slots[desc.slotKey];
    }

    for (const rawDep of desc.deps ?? []) {
      const optional = rawDep.endsWith("?");
      const depName = Strip_Optional(rawDep);
      if (!byName.has(depName)) continue;
      if (optional) continue;
      const depDesc = byName.get(depName);
      if (depDesc && (!depDesc.slotKey || !slots[depDesc.slotKey])) {
        await resolve(depName, { logger });
      }
    }

    const gen = Moirai?.currentGen ?? 0;
    try {
      const mod = await HotModule.load(desc.name);
      if (!mod) return Apply_Fallback(desc);

      if (desc.name === "fault_rules" || !desc.exportName) {
        if (desc.slotKey) slots[desc.slotKey] = mod;
        activeSlots.set(desc.name, mod);
        return mod;
      }

      if (desc.name === "studio") {
        slots.Studio_Min_Version = mod?.Studio_Min_Version ?? slots.Studio_Min_Version;
      }

      const fn = Get_Factory(mod, desc.exportName);
      if (typeof fn !== "function") return Apply_Fallback(desc);

      const needsStore = (desc.deps ?? []).some((d) => Strip_Optional(d) === "cowstore");
      const sharedStore = needsStore ? await resolve("cowstore", { logger }).catch(() => null) : null;
      const modCtx = (await Build_Special_Ctx(desc, sharedStore)) ?? desc.buildCtx?.(serviceBag, sharedStore) ?? {};
      const instance = fn(modCtx);

      if (!instance) return Apply_Fallback(desc);

      if (desc.name === "dochub") {
        slots.DocHub = instance.DocHub ?? helpers.stubs?._DocHubStub;
        slots.ErrDoc = instance.ErrDoc ?? helpers.stubs?._ErrDocStub;
        activeSlots.set(desc.name, slots.DocHub);
        return slots.DocHub;
      }

      if (desc.onReady && typeof instance[desc.onReady] === "function") {
        await instance[desc.onReady]();
      }

      if ((desc.name === "panel" || desc.name === "panelapi") && gen !== (Moirai?.currentGen ?? 0)) {
        await Dispose_One(instance);
        return slots[desc.slotKey] ?? null;
      }

      if (desc.name === "docker") instance.applyRuntimeTunings?.();
      if (desc.name === "tianshu") {
        if (runtime.MiaoPluginMBT?._MetaCache?.length) instance.BuildIndexes?.(runtime.MiaoPluginMBT._MetaCache);
        if (runtime.MiaoPluginMBT?._AliasData) instance.BuildAliasIndex?.(runtime.MiaoPluginMBT._AliasData)?.catch?.(() => {});
      }

      if (desc.name === "llm_gateway") {
        const prev = slots.MagpieMod;
        slots.MagpieMod = instance;
        if (prev && prev !== instance) await Dispose_One(prev);
        activeSlots.set(desc.name, instance);
        return instance;
      }

      if (desc.name === "queues") {
        if (!instance.PluginClass) return null;
        slots.FetcherMBT = instance.PluginClass;
        slots.FetcherRules = instance.rules || [];
        const mount = Mount_Helper();
        const mounted = (await mount(slots.FetcherMBT, { replace: true, owner: instance, pluginKey: "queues", rules: instance.rules })) === true;
        slots.FetcherMounted = mounted;
        mountedPlugins.set("queues", { cls: slots.FetcherMBT, owner: instance });
        activeSlots.set(desc.name, instance);
        return slots.FetcherMBT;
      }

      if (desc.name === "commands" && !instance.PluginClass) {
        slots.CommandsMod = null;
        return null;
      }

      if (desc.mountPlugin && instance.PluginClass) {
        const mount = Mount_Helper();
        const mountOpts = {
          replace: desc.mountPlugin.replace !== false,
          createTask: desc.mountPlugin.createTask === true,
          pluginKey: desc.name,
          rules: instance.rules,
          ...(desc.mountPlugin.attachOwner ? { owner: instance } : {})
        };
        const mounted = (await mount(instance.PluginClass, mountOpts)) === true;
        if (desc.mountedSlotKey) slots[desc.mountedSlotKey] = mounted;
        mountedPlugins.set(desc.name, { cls: instance.PluginClass, owner: instance });
      }

      if (desc.slotKey) slots[desc.slotKey] = instance;
      activeSlots.set(desc.name, instance);
      return instance;
    } catch (err) {
      Hades?.E?.(`${desc.label}加载失败:`, err);
      return Apply_Fallback(desc);
    }
  };

  const resolve = (name, resolveOpts = {}) => {
    const desc = byName.get(name) ?? byLoader.get(name);
    if (!desc) return Promise.resolve(null);
    const key = desc.name;
    if (inflight.has(key)) return inflight.get(key);
    const pending = (async () => {
      try {
        return await Execute_Resolve(desc, resolveOpts);
      } finally {
        if (inflight.get(key) === pending) inflight.delete(key);
      }
    })();
    inflight.set(key, pending);
    return pending;
  };

  const disposeAll = async (overrideSlots = null, overrideOrder = null) => {
    if (typeof onStopPanelApi === "function") await onStopPanelApi().catch(() => {});
    const targetSlots = overrideSlots ?? activeSlots;
    const count = await Dispose_All(targetSlots, overrideOrder ?? topoOrder);
    if (!overrideSlots) {
      for (const desc of manifest) {
        if (desc.slotKey && desc.slotKey !== "__CowStoreSlot") slots[desc.slotKey] = null;
        if (desc.mountedSlotKey) slots[desc.mountedSlotKey] = false;
      }
      mountedPlugins.clear();
    }
    return count;
  };

  const initByOrder = async (filterFn = null) => {
    const gen = Moirai?.currentGen ?? 0;
    const sorted = [...manifest].sort((a, b) => (a.initOrder ?? 999) - (b.initOrder ?? 999));
    for (const desc of sorted) {
      if (!desc.loaderName || desc.name === "llm_gateway") continue;
      if (filterFn && !filterFn(desc)) continue;
      await resolve(desc.name);
      if (gen !== (Moirai?.currentGen ?? 0)) return false;
    }
    return true;
  };

  const createLoaderProxy = (extraMethods = {}) =>
    new Proxy(
      {
        ...extraMethods,
        resolve,
        disposeAll,
        getTopoOrder: () => [...topoOrder],
        getManifest: () => [...manifest],
        getActiveSlots: () => activeSlots,
        getDescriptor: (name) => byName.get(name) ?? byLoader.get(name) ?? null
      },
      {
        get(target, prop) {
          if (Object.hasOwn(target, prop)) return target[prop];
          if (typeof prop === "string" && byLoader.has(prop)) {
            const desc = byLoader.get(prop);
            return (opts) => resolve(desc.name, opts);
          }
          return undefined;
        }
      }
    );

  return {
    topoOrder,
    byName,
    byLoader,
    activeSlots,
    inflight,
    resolve,
    disposeAll,
    initByOrder,
    createLoaderProxy,
    getDescriptor: (name) => byName.get(name) ?? byLoader.get(name) ?? null
  };
}
