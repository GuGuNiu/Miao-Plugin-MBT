import path from "node:path";
import { pathToFileURL } from "node:url";
import { Eigisu_Brand, Eigisu_Field, Eigisu_Risk_Word } from "./Eigisu.js";
import { Unseal_Text } from "../infra/Calypso.js";
import { Classify_Reply } from "./Reply.js";
import {
  Resolve_Request_Profile as Request_Resolve_Profile,
  Resolve_Request_Family,
  Build_Request_DS as Request_Build_DS,
  Build_Request_Headers as Request_Build_Headers,
  Build_Challenge_Request,
  Challenge_Type,
  Header_Keys
} from "./Request.js";
import { Resolve_Device_Identity } from "./Device.js";

const Notice_Text = "出现验证码了，咕咕牛帮你过掉了哈。";
const UA_Cache_TTL_Ms = 5 * 60 * 1000;
const Proof_Challenge_Key = `${Eigisu_Brand}_challenge`;
const Tessera_Tag = Unseal_Text(["Xfq", "OJg"]);
const Argus_Runtime_Symbol = Symbol.for("Yz.CowCoo.MBT.Argus.Runtime.v1");
const Host_Observer_Slot = "observer";
const Host_Patch_Slot = "hostPatch";
export const Direct_Context_Key = "cowCooFrameDirectContext";
const Owned_Header_Names = new Set(Object.values(Header_Keys).map((name) => name.toLowerCase()));
const Control_Header_Names = new Set([Header_Keys.Challenge, Header_Keys.ChallengeGame].map((name) => name.toLowerCase()));

export function Resolve_Request_Profile(options = {}) {
  return Request_Resolve_Profile(options);
}

export function Resolve_Request_Identity(api = {}, e = {}, profile = {}) {
  return Resolve_Device_Identity(api, e, { profile });
}

export function Build_Request_DS(query = "", body = "", profile = {}) {
  return Request_Build_DS({ profile, query, body });
}

export function Build_Request_Headers(baseHeaders = {}, body = "", identity = {}, profile = {}, userAgent = "") {
  return Request_Build_Headers({ baseHeaders, body, identity, profile });
}

function Flow_Key_Of(source, profile, identity) {
  const deviceKey = identity?.deviceToken || identity?.bbsMark || identity?.terminalCode || "";
  return `${source}|${profile?.endpointFamily || "card"}|${identity?.uid || ""}|${deviceKey}|${identity?.game || ""}`;
}

function Safe_Host_Of(url = "") {
  try {
    return new URL(String(url)).hostname;
  } catch {
    return "";
  }
}

function Detect_Proof_Challenge(data = {}) {
  const source = data && typeof data === "object" ? data : {};
  const proofId = String(source[Eigisu_Field.Id] || "").trim();
  const riskType = String(source.risk_type || source[Eigisu_Field.Type] || "").trim().toLowerCase();
  const versionText = String(source[`${Eigisu_Risk_Word}_version`] ?? "").trim().toLowerCase();
  const versionNumber = Number(versionText.replace(/^v/i, ""));
  const isTessera = versionNumber === 4 || Boolean(proofId);
  if (isTessera) {
    const challengeId = proofId || String(source.challenge_id || source.challengeId || source.challenge || "").trim();
    if (!challengeId) return null;
    return { version: 4, params: { challengeId, challenge: String(source.challenge || challengeId), ...(riskType ? { riskType } : {}) } };
  }
  if (!source.gt || !source.challenge) return null;
  return {
    version: 3,
    params: {
      gt: String(source.gt),
      challenge: String(source.challenge),
      [Eigisu_Field.New]: source[Eigisu_Field.New] ?? true,
      offline: source.success === false || source.success === 0
    }
  };
}

function Build_Proof_Replay_Headers(proof = {}, version = 3) {
  if (Number(version) !== 4) return {};
  const result = { [`x-rpc-${Eigisu_Risk_Word}_version`]: Tessera_Tag };
  for (const [header, field] of [
    ["x-rpc-lot_number", "lot_number"],
    [`x-rpc-${Eigisu_Field.Output}`, Eigisu_Field.Output],
    ["x-rpc-pass_token", "pass_token"],
    ["x-rpc-gen_time", "gen_time"]
  ]) {
    const value = String(proof?.[field] ?? "").trim();
    if (value) result[header] = value;
  }
  return result;
}

function Build_Replay_Headers(headers = {}, challenge = "", challengeGame = "") {
  const result = {};
  if (headers && typeof headers === "object") {
    for (const [key, value] of Object.entries(headers)) {
      const lower = key.toLowerCase();
      if (Owned_Header_Names.has(lower) && !Control_Header_Names.has(lower)) continue;
      result[key] = value;
    }
  }
  if (challengeGame) result[Header_Keys.ChallengeGame] = String(challengeGame);
  if (challenge) result[Header_Keys.Challenge] = String(challenge);
  return result;
}

function Rewrite_Host_Url(apiInstance, original, type = "") {
  if (!original || typeof original !== "object" || !original.url) return original;
  const family = Resolve_Request_Family(original.url, { type });
  if (!family) return original;
  const profile = Request_Resolve_Profile({ game: apiInstance?.game, server: apiInstance?.server, endpointFamily: family });
  const identity = Resolve_Device_Identity(apiInstance, {}, { profile });
  const body = typeof original.body === "string" ? original.body : original.body ? JSON.stringify(original.body) : "";
  const headers = Request_Build_Headers({ baseHeaders: original.headers || {}, profile, identity, url: original.url, body });
  return { ...original, headers };
}

export function ArgusCaller(ctx = {}) {
  const MiaoPluginMBT = ctx.MiaoPluginMBT || null;
  const DFC = ctx.DFC || {};
  const Pheme = ctx.Pheme || null;
  const Moirai = ctx.Moirai || null;
  const yzPath = ctx.yzPath || "";
  const Host_Info_From_Ctx = ctx.Host_Info_Class || null;
  const pending = new Map();
  const sitePending = new Map();
  const siteCooldowns = new Map();
  const siteCooldownMs = 60 * 1000;
  const notified = new WeakSet();
  const instanceQueues = new WeakMap();
  const uaPool = typeof ctx.UA_Pool === "function" ? ctx.UA_Pool : null;
  const uaState = { value: "", at: 0 };
  const gen = Number(Moirai?.currentGen ?? 0);
  let disposed = false;
  let observerState = null;
  let hostPatchState = null;
  let Host_Info_Class = null;
  let cachedPluginClass = null;
  let mountedPluginClass = null;
  const Enabled_Provider = typeof ctx.enabled === "function" ? ctx.enabled : typeof ctx.enabled === "boolean" ? () => ctx.enabled : () => {
    const config = MiaoPluginMBT?.MBTConfig || {};
    return Boolean(config.Argus_Solve_Enabled === true || DFC.Argus_Solve_Enabled === true);
  };
  const Argus_Of = () => (typeof ctx.getArgus === "function" ? ctx.getArgus() : ctx.Argus) || null;
  const Is_Enabled = () => {
    try {
      return Boolean(Enabled_Provider());
    } catch {
      return false;
    }
  };
  const Pick_UA = async () => {
    if (uaState.value && Date.now() - uaState.at < UA_Cache_TTL_Ms) return uaState.value;
    if (!uaPool) return "";
    try {
      const picked = await uaPool("android");
      if (typeof picked === "string" && picked.trim()) {
        uaState.value = picked.trim();
        uaState.at = Date.now();
      }
    } catch {}
    return uaState.value;
  };
  const Notify = async (trigger = null) => {
    if (!trigger || typeof trigger !== "object" || typeof Pheme?.quote !== "function") return false;
    if (notified.has(trigger)) return false;
    notified.add(trigger);
    try {
      await Pheme.quote(trigger, Notice_Text);
      return true;
    } catch {
      return false;
    }
  };
  const Solve_With_Coalesce = async (key, ticket, argus) => {
    if (!key) return await argus.Solve(ticket);
    if (pending.has(key)) return await pending.get(key);
    const task = Promise.resolve().then(() => argus.Solve(ticket));
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  };
  const Apply_Ticket = async (options = {}) => {
    if (!Is_Enabled()) return { ok: false, code: "disabled", reason: "disabled", notified: false };
    const { trigger = null, ticket = {}, apply = null, key = "", challengeUrl = "" } = options;
    const argus = Argus_Of();
    if (typeof argus?.Solve !== "function") return { ok: false, code: "unsupported", reason: "no_network_tool", notified: false };
    let solved = null;
    try {
      solved = await Solve_With_Coalesce(String(key || ""), ticket, argus);
    } catch (err) {
      return { ok: false, code: "failed", reason: String(err?.code || err?.message || "solve_failed"), notified: false };
    }
    if (!solved?.ok) {
      if (challengeUrl) argus.Note_Challenge?.(challengeUrl, "argus_solve_failed");
      return { ...solved, notified: false };
    }
    let applied = { ok: true };
    if (typeof apply === "function") {
      try {
        applied = (await apply(solved)) ?? { ok: true };
      } catch (err) {
        applied = { ok: false, reason: String(err?.code || err?.message || "apply_failed") };
      }
    }
    if (!applied?.ok) {
      if (challengeUrl) argus.Note_Challenge?.(challengeUrl, "replay_challenged");
      return { ok: false, code: "failed", reason: String(applied?.reason || "replay_challenged"), solve: solved, applied, notified: false };
    }
    const didNotify = trigger ? await Notify(trigger) : false;
    return { ...solved, ok: true, applied, notified: didNotify };
  };
  const Read_Registry = () => {
    let registry = globalThis[Argus_Runtime_Symbol];
    if (!registry || typeof registry !== "object") {
      registry = {};
      globalThis[Argus_Runtime_Symbol] = registry;
    }
    return registry;
  };
  const Resolve_Host_Info_Class = async () => {
    if (Host_Info_Class) return Host_Info_Class;
    if (Host_Info_From_Ctx) {
      Host_Info_Class = Host_Info_From_Ctx;
      return Host_Info_Class;
    }
    if (!yzPath) return null;
    const file = path.join(yzPath, "plugins", "genshin", "model", "mys", "mysInfo.js");
    try {
      const mod = await import(pathToFileURL(file).href);
      Host_Info_Class = mod?.default || null;
    } catch {
      Host_Info_Class = null;
    }
    return Host_Info_Class;
  };
  const Observer_Check_Code = async function (res, type, api = {}, data = {}, isTask = false) {
    const state = observerState;
    if (!state || state.disposed || state.gen !== gen) {
      return await state?.originalCheckCode?.call(this, res, type, api, data, isTask);
    }
    if (!Is_Enabled()) {
      return await state.originalCheckCode.call(this, res, type, api, data, isTask);
    }
    const verdict = Classify_Reply(res);
    if (verdict.auth || !verdict.risk || !verdict.challenge) {
      return await state.originalCheckCode.call(this, res, type, api, data, isTask);
    }
    const runtimeRoutes = this?.e?.runtime?.handler || {};
    const peerExists = typeof runtimeRoutes.has === "function" && runtimeRoutes.has("mys.req.err") && Number(res?.retcode) !== 5003;
    let inputRes = res;
    if (peerExists) {
      inputRes = await state.originalCheckCode.call(this, res, type, api, data, isTask);
      const afterPeer = Classify_Reply(inputRes);
      if (afterPeer.auth || !afterPeer.risk || !afterPeer.challenge) return inputRes;
    }
    const event = this?.e || {};
    const game = String(api?.game || event?.game || (event?.isSr || api?.isSr ? "sr" : "gs"));
    const profile = Request_Resolve_Profile({ game, server: api?.server || "", endpointFamily: "card" });
    const identity = Resolve_Device_Identity(api, event, { profile });
    const flowKey = Flow_Key_Of("host", profile, identity);
    if (Number(siteCooldowns.get(flowKey) || 0) > Date.now()) {
      return peerExists ? inputRes : await state.originalCheckCode.call(this, res, type, api, data, isTask);
    }
    let replayed = null;
    try {
      replayed = await Recover_Flow(event, { mysApi: api, type, data, res: inputRes, isTask, source: "host", endpointFamily: "card" }, null);
    } catch {
      replayed = null;
    }
    if (peerExists && (!replayed || replayed === inputRes)) return inputRes;
    const nextRes = replayed && replayed !== inputRes ? replayed : inputRes;
    return await state.originalCheckCode.call(this, nextRes, type, api, data, isTask);
  };
  const Install_Observer = async (HostInfo) => {
    if (!HostInfo || typeof HostInfo.prototype?.checkCode !== "function") return false;
    const registry = Read_Registry();
    const previous = registry[Host_Observer_Slot];
    if (previous?.controller === controller && previous.installed) return true;
    if (previous?.controller && previous.controller !== controller) {
      try {
        await previous.controller.dispose?.();
      } catch {}
    }
    const currentCheckCode = HostInfo.prototype.checkCode;
    const originalCheckCode = currentCheckCode === previous?.fn && previous?.HostInfo === HostInfo ? previous.originalCheckCode : currentCheckCode;
    observerState = { controller, gen, disposed: false, originalCheckCode, HostInfo, installed: true, fn: Observer_Check_Code };
    HostInfo.prototype.checkCode = Observer_Check_Code;
    registry[Host_Observer_Slot] = observerState;
    return true;
  };
  const Restore_Observer = () => {
    const registry = Read_Registry();
    const state = registry[Host_Observer_Slot];
    if (!state || state.controller !== controller || !state.installed) return false;
    if (state.HostInfo?.prototype?.checkCode === Observer_Check_Code) {
      state.HostInfo.prototype.checkCode = state.originalCheckCode;
    }
    state.disposed = true;
    delete registry[Host_Observer_Slot];
    return true;
  };
  const Is_Host_Patch_Active = () => {
    if (disposed || !hostPatchState || hostPatchState.disposed) return false;
    const current = Read_Registry()[Host_Patch_Slot];
    if (!current || current.controller !== controller || current.disposed) return false;
    if (Moirai && Number(Moirai.currentGen ?? gen) !== gen) return false;
    return true;
  };
  const Resolve_Host_Patch_Classes = async () => {
    let apiClass = ctx.Host_Api_Class || ctx.hostApiClass || null;
    let runtimeClass = ctx.Host_Runtime_Class || ctx.hostRuntimeClass || null;
    if ((!apiClass || !runtimeClass) && yzPath) {
      if (!apiClass) {
        try {
          const mod = await import(pathToFileURL(path.join(yzPath, "plugins", "genshin", "model", "mys", "mysApi.js")).href);
          apiClass = mod?.default || null;
        } catch {
          apiClass = null;
        }
      }
      if (!runtimeClass) {
        try {
          const mod = await import(pathToFileURL(path.join(yzPath, "lib", "plugins", "runtime.js")).href);
          runtimeClass = mod?.default || null;
        } catch {
          runtimeClass = null;
        }
      }
    }
    return { apiClass, runtimeClass };
  };
  const Wrap_Direct_Instance = (instance, runtimeInstance) => {
    if (!instance || typeof instance !== "object") return instance;
    const directContext = { event: runtimeInstance?.e || null, controller, gen, slot: Host_Patch_Slot, direct: true };
    try {
      Object.defineProperty(instance, Direct_Context_Key, { value: directContext, enumerable: false, configurable: true, writable: true });
    } catch {}
    if (typeof instance.getData !== "function") return instance;
    const originalGetData = instance.getData;
    async function Direct_Get_Data(type, data = {}, cached = false) {
      const result = await originalGetData.apply(this, arguments);
      if (!Is_Host_Patch_Active() || !Is_Enabled()) return result;
      const verdict = Classify_Reply(result);
      if (verdict.auth || !verdict.risk || !verdict.challenge) return result;
      try {
        const replayed = await Recover_Flow(directContext.event || {}, { mysApi: this, type, data, res: result, isTask: true, source: "direct", endpointFamily: "card" }, null);
        return replayed || result;
      } catch {
        return result;
      }
    }
    try {
      instance.getData = Direct_Get_Data;
    } catch {}
    return instance;
  };
  const Install_Host_Patch = async () => {
    if (disposed) return { installed: false, reason: "disposed" };
    if (hostPatchState && Is_Host_Patch_Active()) {
      return { installed: true, apiPrototype: Boolean(hostPatchState.apiClass), runtimePrototype: Boolean(hostPatchState.runtimeClass) };
    }
    const { apiClass, runtimeClass } = await Resolve_Host_Patch_Classes();
    const validApi = Boolean(apiClass && typeof apiClass === "function" && typeof apiClass.prototype?.getUrl === "function");
    const validRuntime = Boolean(runtimeClass && typeof runtimeClass === "function" && typeof runtimeClass.prototype?.createMysApi === "function");
    if (!validApi && !validRuntime) return { installed: false, reason: "no_host_module" };
    const registry = Read_Registry();
    const previous = registry[Host_Patch_Slot];
    if (previous?.controller && previous.controller !== controller) {
      try {
        await previous.controller.dispose?.();
      } catch {}
    }
    const currentGetUrl = validApi ? apiClass.prototype.getUrl : null;
    const currentCreate = validRuntime ? runtimeClass.prototype.createMysApi : null;
    const originalGetUrl = currentGetUrl === previous?.wrapperGetUrl ? previous.originalGetUrl : currentGetUrl;
    const originalCreate = currentCreate === previous?.wrapperCreate ? previous.originalCreate : currentCreate;
    const wrapperGetUrl = validApi
      ? function Patched_Get_Url(type, data = {}) {
          const original = originalGetUrl.apply(this, arguments);
          if (!Is_Host_Patch_Active()) return original;
          try {
            return Rewrite_Host_Url(this, original, type);
          } catch {
            return original;
          }
        }
      : null;
    const wrapperCreate = validRuntime
      ? function Patched_Create_Client(uid, cookie, option, isSr = false) {
          const self = this;
          const Attach = (value) => (Is_Host_Patch_Active() ? Wrap_Direct_Instance(value, self) : value);
          const instance = originalCreate.apply(this, arguments);
          return instance && typeof instance.then === "function" ? instance.then(Attach) : Attach(instance);
        }
      : null;
    const nextState = {
      controller,
      gen,
      disposed: false,
      installed: true,
      apiClass: validApi ? apiClass : null,
      runtimeClass: validRuntime ? runtimeClass : null,
      originalGetUrl,
      originalCreate,
      wrapperGetUrl,
      wrapperCreate
    };
    hostPatchState = nextState;
    registry[Host_Patch_Slot] = nextState;
    if (validApi) apiClass.prototype.getUrl = wrapperGetUrl;
    if (validRuntime) runtimeClass.prototype.createMysApi = wrapperCreate;
    return { installed: true, apiPrototype: validApi, runtimePrototype: validRuntime };
  };
  const Restore_Host_Patch = () => {
    const registry = Read_Registry();
    const current = registry[Host_Patch_Slot];
    if (current?.controller === controller) {
      if (current.apiClass?.prototype && current.apiClass.prototype.getUrl === current.wrapperGetUrl) {
        current.apiClass.prototype.getUrl = current.originalGetUrl;
      }
      if (current.runtimeClass?.prototype && current.runtimeClass.prototype.createMysApi === current.wrapperCreate) {
        current.runtimeClass.prototype.createMysApi = current.originalCreate;
      }
      delete registry[Host_Patch_Slot];
    }
    if (hostPatchState) hostPatchState.disposed = true;
    hostPatchState = null;
    return true;
  };
  const Recover_Flow = async (e, options = {}, reject = null) => {
    if (!Is_Enabled()) {
      reject?.();
      return undefined;
    }
    const { mysApi: rawApi, type, data, res, isTask = false, source = "host", endpointFamily = "card", version = "", deviceSession = null } = options || {};
    const api = rawApi;
    if (!api || !type || !res) {
      reject?.();
      return undefined;
    }
    const verdict = Classify_Reply(res);
    if (verdict.auth || !verdict.risk || !verdict.challenge) {
      reject?.();
      return undefined;
    }
    if (e?._cowcooArgusSolveFailed) return res;
    const profile = Request_Resolve_Profile({
      game: String(api?.game || e?.game || (e?.isSr || api?.isSr ? "sr" : "gs")),
      server: api?.server || e?.server || "",
      endpointFamily,
      version
    });
    const identity = Resolve_Device_Identity(api, e, { profile, session: deviceSession || api?.deviceSession || null });
    const flowKey = Flow_Key_Of(source, profile, identity);
    const hadOwnGetUrl = Object.hasOwn(api, "getUrl");
    const originalOwnGetUrl = api.getUrl;
    const hadOwnGetHeaders = Object.hasOwn(api, "getHeaders");
    const originalOwnGetHeaders = api.getHeaders;
    let challengeHost = "";
    let proofVersion = 3;
    const patchedGetUrl = function Get_Request_Url(typeArg, dataArg = {}) {
      if (profile.endpointFamily !== "passport" && (typeArg === Challenge_Type.Create || typeArg === Challenge_Type.Submit)) {
        const built = Build_Challenge_Request({ game: profile.game, server: profile.server, endpointFamily: profile.endpointFamily, type: typeArg, proof: dataArg || {}, identity, version: profile.version, proofVersion });
        if (typeArg === Challenge_Type.Create) challengeHost = Safe_Host_Of(built.url);
        return { url: built.url, headers: built.headers, body: built.body };
      }
      return typeof originalOwnGetUrl === "function" ? originalOwnGetUrl.apply(this, arguments) : false;
    };
    const patchedGetHeaders = function Get_Request_Headers(query = "", body = "") {
      const baseHeaders = typeof originalOwnGetHeaders === "function" ? originalOwnGetHeaders.call(this, query, body) || {} : {};
      return Request_Build_Headers({ baseHeaders, body, query, identity, profile });
    };
    const Restore_Instance_Wrappers = () => {
      if (api.getUrl === patchedGetUrl) {
        if (hadOwnGetUrl) api.getUrl = originalOwnGetUrl;
        else delete api.getUrl;
      }
      if (api.getHeaders === patchedGetHeaders) {
        if (hadOwnGetHeaders) api.getHeaders = originalOwnGetHeaders;
        else delete api.getHeaders;
      }
    };
    const Run_Network_Stage = async () => {
      api.getUrl = patchedGetUrl;
      api.getHeaders = patchedGetHeaders;
      try {
        const requestUA = await Pick_UA();
        const create = await api.getData(Challenge_Type.Create, {});
        if (!create || Number(create.retcode) !== 0) return { ok: false, stage: "create", reject: true };
        const detected = Detect_Proof_Challenge(create.data);
        if (!detected) return { ok: false, stage: "create", reject: true };
        proofVersion = detected.version;
        const solved = await Apply_Ticket({
          trigger: null,
          ticket: {
            kind: "proof",
            provider: "eigisu",
            version: proofVersion,
            userAgent: requestUA,
            platform: requestUA ? "android" : "",
            params: detected.params
          },
          apply: null
        });
        if (solved?.code === "disabled") return { ok: false, stage: "disabled", reject: true };
        if (!solved?.ok) return { ok: false, stage: "solve", reason: solved?.reason || "solve_failed" };
        const proof = solved.proof || {};
        let submit = await api.getData(Challenge_Type.Submit, { ...proof });
        if (proofVersion === 3 && (!submit || Number(submit.retcode) !== 0) && proof[Proof_Challenge_Key] && proof[Proof_Challenge_Key] !== create.data.challenge) {
          submit = await api.getData(Challenge_Type.Submit, { ...proof, [Proof_Challenge_Key]: create.data.challenge });
        }
        if (!submit || Number(submit.retcode) !== 0) return { ok: false, stage: "verify", reason: "verify_failed" };
        return { ok: true, challenge: submit.data?.challenge || true, host: challengeHost, proof, version: proofVersion };
      } finally {
        Restore_Instance_Wrappers();
      }
    };
    try {
      if (Number(siteCooldowns.get(flowKey) || 0) > Date.now()) {
        e._cowcooArgusSolveFailed = true;
        return res;
      }
      let flow = sitePending.get(flowKey);
      if (!flow) {
        const prevTurn = instanceQueues.get(api) || Promise.resolve();
        flow = prevTurn.catch(() => {}).then(Run_Network_Stage);
        instanceQueues.set(api, flow.catch(() => {}));
        sitePending.set(flowKey, flow);
        flow.finally(() => {
          if (sitePending.get(flowKey) === flow) sitePending.delete(flowKey);
        }).catch(() => {});
      }
      const outcome = await flow;
      if (!outcome?.ok) {
        if (outcome?.reject) {
          reject?.();
          return undefined;
        }
        siteCooldowns.set(flowKey, Date.now() + siteCooldownMs);
        e._cowcooArgusSolveFailed = true;
        return res;
      }
      const challenge = outcome.challenge;
      const replayBase = data && typeof data === "object" ? data : {};
      const replayHeaders = {
        ...Build_Replay_Headers(replayBase.headers || {}, typeof challenge === "string" && challenge ? challenge : "", profile.challengeGame),
        ...Build_Proof_Replay_Headers(outcome.proof, outcome.version)
      };
      const retried = await api.getData(type, { ...replayBase, headers: replayHeaders });
      if (Number(retried?.retcode) === 0) {
        siteCooldowns.delete(flowKey);
        if (!isTask) await Notify(e);
        return retried;
      }
      siteCooldowns.set(flowKey, Date.now() + siteCooldownMs);
      Argus_Of()?.Note_Challenge?.(outcome.host || challengeHost, "replay_challenged");
      e._cowcooArgusSolveFailed = true;
      return retried || res;
    } catch {
      e._cowcooArgusSolveFailed = true;
      return res;
    } finally {
      Restore_Instance_Wrappers();
    }
  };
  const Load_Host_Loader = async () => {
    if (!yzPath) return null;
    try {
      const mod = await import(pathToFileURL(path.join(yzPath, "lib", "plugins", "loader.js")).href);
      return mod?.default || null;
    } catch {
      return null;
    }
  };
  const Get_Plugin_Class = () => {
    if (!cachedPluginClass) cachedPluginClass = Build_Caller_Plugin_Class();
    return cachedPluginClass;
  };
  const Mount_Caller_Plugin = async () => {
    if (disposed || !Is_Enabled()) return false;
    if (mountedPluginClass) return true;
    const mount = ctx.mountPlugin;
    if (typeof mount !== "function") return false;
    const cls = Get_Plugin_Class();
    const ok = await mount(cls, { createTask: false, replace: true, owner: controller });
    if (ok !== true) return false;
    mountedPluginClass = cls;
    return true;
  };
  const Unmount_Caller_Plugin = async () => {
    if (!mountedPluginClass) return true;
    const unmount = ctx.unmountPlugin;
    if (typeof unmount !== "function") return false;
    try {
      const loader = ctx.loader || (await Load_Host_Loader());
      if (!loader) return false;
      await unmount(loader, mountedPluginClass);
      mountedPluginClass = null;
      return true;
    } catch {
      return false;
    }
  };
  const Start = async () => {
    if (disposed) return { ok: false, observer: false, hostPatch: false, plugin: false };
    if (!Is_Enabled()) {
      await Stop();
      return { ok: false, observer: false, hostPatch: false, plugin: false };
    }
    const HostInfo = await Resolve_Host_Info_Class();
    const observerOk = HostInfo ? await Install_Observer(HostInfo) : false;
    let hostPatchStatus = { installed: false, reason: "not_configured" };
    try {
      hostPatchStatus = (await Install_Host_Patch()) || hostPatchStatus;
    } catch {
      hostPatchStatus = { installed: false, reason: "install_failed" };
    }
    const pluginOk = await Mount_Caller_Plugin();
    const hostPatch = Boolean(hostPatchStatus?.installed);
    return { ok: Boolean(observerOk || hostPatch || pluginOk), observer: Boolean(observerOk), hostPatch, plugin: pluginOk, hostPatchStatus };
  };
  const Stop = async () => {
    await Unmount_Caller_Plugin();
    Restore_Observer();
    Restore_Host_Patch();
    return true;
  };
  const Sync_Enabled = async (on) => {
    if (on === true) {
      const result = await Start();
      return Boolean(result?.observer || result?.hostPatch || result?.plugin);
    }
    await Stop();
    return true;
  };
  const Build_Caller_Plugin_Class = () => {
    class ArgusCallerController extends plugin {
      constructor() {
        super({
          name: "『咕咕牛』解算器",
          namespace: "cowcoo-argus-caller",
          priority: -1150,
          handler: [{ key: "mys.req.err", fn: "On_Request_Err" }]
        });
      }

      async On_Request_Err(e, options, reject) {
        return await Recover_Flow(e, options, reject);
      }
    }
    return ArgusCallerController;
  };
  const dispose = async () => {
    if (disposed) return true;
    await Stop();
    disposed = true;
    pending.clear();
    sitePending.clear();
    siteCooldowns.clear();
    return true;
  };
  const terminate = dispose;
  const controller = {
    Is_Enabled,
    Solve_Ticket: Apply_Ticket,
    Recover_Request_Err: Recover_Flow,
    Start,
    Stop,
    Sync_Enabled,
    dispose,
    terminate,
    Notice_Text,
    get PluginClass() {
      return Get_Plugin_Class();
    }
  };
  return controller;
}

export default { ArgusCaller, Resolve_Request_Profile, Resolve_Request_Identity, Build_Request_DS, Build_Request_Headers };
