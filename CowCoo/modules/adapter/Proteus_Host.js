import { Resolve_Hades } from "../infra/Hades.js";

const Default_Host_Key = "example/咕咕牛图库管理器.js";
const Reserved_Method_Set = new Set(["constructor", "name", "dsc", "event", "priority", "rule"]);

const Safe_Key_Name = (raw) =>
  String(raw ?? "Plugin")
    .replace(/[^A-Za-z0-9_]/g, "_")
    .replace(/^_+/, "") || "Plugin";

const Collect_Rule_Methods = (ruleList, protoSource) => {
  const names = new Set(["Route", "accept", "init"]);
  if (Array.isArray(ruleList)) {
    for (const item of ruleList) {
      if (typeof item?.fnc === "string" && item.fnc && !Reserved_Method_Set.has(item.fnc)) {
        names.add(item.fnc);
      }
    }
  }
  if (protoSource && typeof protoSource === "function" && protoSource.prototype) {
    for (const key of Object.getOwnPropertyNames(protoSource.prototype)) {
      if (!Reserved_Method_Set.has(key) && typeof protoSource.prototype[key] === "function") {
        names.add(key);
      }
    }
  }
  return names;
};

const Probe_Class_Meta = (cls, fallbackMeta = {}) => {
  let probe = null;
  try {
    probe = typeof cls === "function" ? new cls() : cls;
  } catch {
    probe = null;
  }
  const name = probe?.name ?? fallbackMeta.name ?? cls?.name ?? "咕咕牛图库管理器";
  const dsc = probe?.dsc ?? fallbackMeta.dsc ?? name;
  const event = probe?.event ?? fallbackMeta.event ?? "message";
  const priority = Number.isFinite(Number(probe?.priority)) ? Number(probe.priority) : Number(fallbackMeta.priority ?? 500);
  const rule = Array.isArray(probe?.rule) ? probe.rule.map((item) => ({ ...item })) : Array.isArray(fallbackMeta.rule) ? fallbackMeta.rule.map((item) => ({ ...item })) : [];
  const task = probe?.task ?? fallbackMeta.task;
  return { name, dsc, event, priority, rule, task };
};

export function Create_Stable_Proxy_Shell(pluginKey, getActiveImpl, meta = {}, baseClass = null) {
  const Base = baseClass ?? globalThis.plugin ?? class {};
  const safeKey = Safe_Key_Name(pluginKey);
  const ruleCopy = Array.isArray(meta.rule) ? meta.rule.map((item) => ({ ...item })) : [];

  class MBTHostProxyShell extends Base {
    constructor(e) {
      super({
        name: meta.name ?? safeKey,
        dsc: meta.dsc ?? meta.name ?? safeKey,
        event: meta.event ?? "message",
        priority: meta.priority ?? 500,
        rule: ruleCopy
      });
      if (e !== undefined) this.e = e;
      if (meta.task !== undefined) this.task = meta.task;
    }
  }

  Object.defineProperty(MBTHostProxyShell, "name", { value: `MBTHostProxy_${safeKey}` });

  const Attach_Forward_Methods = (methodNames) => {
    for (const methodName of methodNames) {
      if (Reserved_Method_Set.has(methodName)) continue;
      if (typeof MBTHostProxyShell.prototype[methodName] === "function") continue;
      MBTHostProxyShell.prototype[methodName] = async function (e, ...args) {
        const active = getActiveImpl(pluginKey);
        if (!active) return false;
        const eventObj = e ?? this.e;
        const target = typeof active === "function" ? new active(eventObj) : active;
        if (target && typeof target === "object" && eventObj !== undefined) target.e = eventObj;
        const fn = target?.[methodName];
        if (typeof fn !== "function") return false;
        return await fn.call(target, eventObj, ...args);
      };
    }
  };

  Attach_Forward_Methods(Collect_Rule_Methods(ruleCopy, meta.implClass));
  MBTHostProxyShell.__MBT_Attach_Methods = Attach_Forward_Methods;
  MBTHostProxyShell.__MBT_Rule_Box = ruleCopy;
  return MBTHostProxyShell;
}

export function ProteusHost(ctx = {}) {
  const {
    MiaoPluginMBT = null,
    DFC = null,
    loadHostLoader = null,
    legacyMount = null,
    legacyUnmount = null,
    pluginBase = null
  } = ctx;
  const Hades = Resolve_Hades(ctx);
  const shells = new Map();
  const activeImpls = new Map();
  const activeOwners = new Map();

  const Mode_Of = () => {
    const raw = MiaoPluginMBT?.MBTConfig?.HostAdapterMode ?? DFC?.HostAdapterMode ?? "auto";
    return raw === "legacy" ? "legacy" : "auto";
  };

  const Resolve_Loader = async (overrideLoader = null) => {
    if (overrideLoader) return overrideLoader;
    if (typeof loadHostLoader === "function") return await loadHostLoader();
    try {
      const mod = await import("../../../../lib/plugins/loader.js");
      return mod?.default ?? null;
    } catch {
      return null;
    }
  };

  const Run_With_Host_Lock = async (loader, key, task) => {
    if (typeof loader?.withPluginOperation === "function") {
      return await loader.withPluginOperation(key, task);
    }
    return await task();
  };

  const Dispose_Owner = async (owner) => {
    if (!owner) return;
    const cleaner = owner.terminate ?? owner.dispose;
    if (typeof cleaner !== "function") return;
    try {
      await cleaner.call(owner);
    } catch {}
  };

  const Mount_Auto = async (cls, options = {}) => {
    const {
      createTask = false,
      replace = true,
      owner = null,
      pluginKey = "",
      loader: overrideLoader = null,
      rules = null
    } = options;
    const loader = await Resolve_Loader(overrideLoader);
    if (!loader) return false;

    const meta = Probe_Class_Meta(cls, { rule: rules });
    const resolvedKey = String(pluginKey || meta.name || cls?.name || "Plugin");

    const previousOwner = activeOwners.get(resolvedKey);
    if (previousOwner && previousOwner !== owner && replace) {
      await Dispose_Owner(previousOwner);
    }
    activeImpls.set(resolvedKey, cls);
    if (owner) activeOwners.set(resolvedKey, owner);

    const existing = shells.get(resolvedKey);
    if (existing) {
      const nextMeta = Probe_Class_Meta(cls, { rule: rules });
      existing.shellClass.__MBT_Attach_Methods?.(Collect_Rule_Methods(nextMeta.rule, cls));
      if (Array.isArray(existing.shellClass.__MBT_Rule_Box) && nextMeta.rule.length > 0) {
        existing.shellClass.__MBT_Rule_Box.splice(0, existing.shellClass.__MBT_Rule_Box.length, ...nextMeta.rule);
      }
      if (owner) {
        const terminate = owner.terminate ?? owner.dispose;
        if (typeof terminate === "function") {
          existing.shellClass.terminate = () => terminate.call(owner);
        }
      }
      return true;
    }

    const shellClass = Create_Stable_Proxy_Shell(
      resolvedKey,
      (key) => activeImpls.get(key) ?? null,
      { ...meta, implClass: cls },
      pluginBase ?? globalThis.plugin
    );
    if (owner) {
      const terminate = owner.terminate ?? owner.dispose;
      if (typeof terminate === "function") {
        shellClass.terminate = () => terminate.call(owner);
      }
    }

    const operationKey = Default_Host_Key;
    await Run_With_Host_Lock(loader, operationKey, async () => {
      if (replace && Array.isArray(loader.priority)) {
        const staleClasses = new Set(
          loader.priority.filter((entry) => entry.name === meta.name).map((entry) => entry.class)
        );
        if (staleClasses.size > 0 && typeof legacyUnmount === "function") {
          for (const staleCls of staleClasses) {
            await legacyUnmount(loader, staleCls);
          }
        }
      }
      if (!loader.priority?.some?.((entry) => entry.class === shellClass)) {
        await loader.loadPlugin({ name: operationKey }, shellClass);
        const mounted = loader.priority?.pop?.();
        if (mounted) {
          for (let i = loader.priority.length - 1; i >= 0; i -= 1) {
            if (loader.priority[i].key === mounted.key && loader.priority[i].name === mounted.name) {
              loader.priority.splice(i, 1);
            }
          }
          loader.priority.push(mounted);
        }
        loader.priority?.sort?.((a, b) => a.priority - b.priority);
        if (createTask && typeof loader.createTask === "function") loader.createTask();
      }
    });

    shells.set(resolvedKey, { key: resolvedKey, name: meta.name, shellClass });
    return true;
  };

  const mountPlugin = async (cls, options = {}) => {
    if (!cls) return false;
    if (Mode_Of() === "legacy") {
      if (typeof legacyMount === "function") return await legacyMount(cls, options);
      return false;
    }
    return await Mount_Auto(cls, options);
  };

  const unmountPlugin = async (loaderOrNull, clsOrKey, options = {}) => {
    const forceHostRemoval = options?.forceHostRemoval === true;
    const loader = await Resolve_Loader(loaderOrNull);
    if (Mode_Of() === "legacy") {
      if (typeof legacyUnmount === "function" && loader && clsOrKey) {
        await legacyUnmount(loader, clsOrKey);
        return true;
      }
      return false;
    }

    let matchedKey = typeof clsOrKey === "string" ? clsOrKey : "";
    if (!matchedKey && clsOrKey) {
      for (const [key, impl] of activeImpls) {
        if (impl === clsOrKey) {
          matchedKey = key;
          break;
        }
      }
      if (!matchedKey) {
        for (const [key, entry] of shells) {
          if (entry.shellClass === clsOrKey) {
            matchedKey = key;
            break;
          }
        }
      }
    }

    if (matchedKey) {
      const owner = activeOwners.get(matchedKey);
      activeOwners.delete(matchedKey);
      activeImpls.set(matchedKey, null);
      if (owner) await Dispose_Owner(owner);
      const entry = shells.get(matchedKey);
      if (forceHostRemoval && entry && loader) {
        await Run_With_Host_Lock(loader, Default_Host_Key, async () => {
          if (typeof legacyUnmount === "function") {
            await legacyUnmount(loader, entry.shellClass);
          }
        });
        shells.delete(matchedKey);
      }
      return true;
    }

    if (loader && clsOrKey && typeof legacyUnmount === "function") {
      await Run_With_Host_Lock(loader, Default_Host_Key, async () => {
        await legacyUnmount(loader, clsOrKey);
      });
      return true;
    }
    return false;
  };

  const swapImpl = async (pluginKey, nextCls, nextOptions = {}) => {
    const resolvedKey = String(pluginKey || "");
    if (!resolvedKey) return false;
    if (Mode_Of() === "legacy") {
      return await mountPlugin(nextCls, { ...nextOptions, pluginKey: resolvedKey, replace: true });
    }
    const existing = shells.get(resolvedKey);
    if (!existing) {
      return await Mount_Auto(nextCls, { ...nextOptions, pluginKey: resolvedKey });
    }
    const previousOwner = activeOwners.get(resolvedKey);
    if (previousOwner && previousOwner !== nextOptions.owner) {
      await Dispose_Owner(previousOwner);
    }
    activeImpls.set(resolvedKey, nextCls);
    if (nextOptions.owner) activeOwners.set(resolvedKey, nextOptions.owner);
    else activeOwners.delete(resolvedKey);

    const nextMeta = Probe_Class_Meta(nextCls, { rule: nextOptions.rules });
    existing.shellClass.__MBT_Attach_Methods?.(Collect_Rule_Methods(nextMeta.rule, nextCls));
    if (Array.isArray(existing.shellClass.__MBT_Rule_Box) && nextMeta.rule.length > 0) {
      existing.shellClass.__MBT_Rule_Box.splice(0, existing.shellClass.__MBT_Rule_Box.length, ...nextMeta.rule);
    }
    return true;
  };

  const snapshot = () => ({
    mode: Mode_Of(),
    shellCount: shells.size,
    shells: [...shells.entries()].map(([key, entry]) => ({
      key,
      name: entry.name,
      active: Boolean(activeImpls.get(key))
    }))
  });

  const dispose = async () => {
    for (const [key, owner] of activeOwners) {
      await Dispose_Owner(owner);
      activeImpls.set(key, null);
    }
    activeOwners.clear();
  };

  return {
    mountPlugin,
    unmountPlugin,
    swapImpl,
    snapshot,
    dispose,
    getShell: (key) => shells.get(key)?.shellClass ?? null,
    getActiveImpl: (key) => activeImpls.get(key) ?? null,
    getMode: Mode_Of,
    Hades
  };
}
