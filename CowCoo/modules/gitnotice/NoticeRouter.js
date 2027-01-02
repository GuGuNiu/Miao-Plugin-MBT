import path from "node:path";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import { Resolve_Hades } from "../infra/Hades.js";
import { Normalize_Url } from "./UrlNormalizer.js";

const Config_Dir_Name = "GitNotice";
const Config_File_Name = "config.json";
const Lock_File_Name = "gitnotice.lock";
const Group_Jitter_Min_Ms = 100;
const Group_Jitter_Max_Ms = 300;
const Send_Timeout_Ms = 15000;

const Send_With_Signal = (promise, signal = null, timeoutMs = Send_Timeout_Ms) => {
  const timeoutSignal = AbortSignal.timeout(Math.max(100, Number(timeoutMs) || Send_Timeout_Ms));
  const combined = signal && typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
  if (combined.aborted) {
    const reason = combined.reason instanceof Error ? combined.reason : new Error("发送已取消");
    return Promise.reject(reason);
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      const reason = combined.reason instanceof Error ? combined.reason : new Error("发送已取消");
      reject(reason);
    };
    combined.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(promise).then(
      (value) => {
        if (settled) return;
        settled = true;
        combined.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        combined.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
};

export const Event_Kind_List = ["commit", "release", "pull_request", "build", "ci"];

export const Event_Switch_Defaults = { commit: true, release: true, pull_request: true, build: true, ci: true };

export function NoticeRouter(ctx = {}) {
  const { opsPath = "", yzPath = "", MasterMsg = null, Hades: HadesInjected = null, common = null, store = null } = ctx;
  const Hades = Resolve_Hades(ctx, HadesInjected);

  const basePath = opsPath || yzPath || process.cwd();
  const configDir = path.join(basePath, "data", Config_Dir_Name);
  const configFile = path.join(configDir, Config_File_Name);
  const lockFile = path.join(configDir, Lock_File_Name);

  let state = {
    autoCheck: true,
    cron: "0 */30 * * * *",
    masterNotify: true,
    eventSwitches: { ...Event_Switch_Defaults },
    repos: {}
  };

  const Decode_Master_Flag = (raw) => (raw === "default" ? "default" : String(raw) === "1" || raw === true);

  const Encode_Master_Flag = (flag) => (flag === "default" ? "default" : flag ? "1" : "0");

  const Decode_Event_Switches = (raw) => {
    const switches = { ...Event_Switch_Defaults };
    try {
      const parsed = JSON.parse(raw || "");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return switches;
      for (const eventKind of Event_Kind_List) {
        if (typeof parsed[eventKind] === "boolean") switches[eventKind] = parsed[eventKind];
      }
    } catch {
      return switches;
    }
    return switches;
  };

  const Persist_Repo = async (key, item) => {
    if (!store || !key || !item) return;
    await store.Gn_Repo_Save({
      repo_key: key,
      url: item.url || "",
      repo_name: item.repoName || "",
      provider: item.provider || "generic",
      alias: item.alias || "",
      notify_master: Encode_Master_Flag(item.notifyMaster),
      pull_watch: item.pullWatch === false ? 0 : 1,
      created_at: Number(item.updatedAt) || Date.now(),
      updated_at: Date.now()
    });
  };

  const LoadConfig = async () => {
    if (!store) return state;
    try {
      const repoRows = await store.Gn_Repo_List();
      const subRows = await store.Gn_Sub_List();
      const groupsByKey = new Map();
      for (const row of subRows || []) {
        const repoKey = String(row.repo_key ?? "");
        if (!repoKey) continue;
        if (!groupsByKey.has(repoKey)) groupsByKey.set(repoKey, []);
        groupsByKey.get(repoKey).push(String(row.target ?? ""));
      }
      const repos = {};
      for (const row of repoRows || []) {
        const key = String(row.repo_key ?? "");
        if (!key) continue;
        repos[key] = {
          url: row.url || "",
          repoName: row.repo_name || "",
          provider: row.provider || "generic",
          alias: row.alias || row.repo_name || key,
          groups: groupsByKey.get(key) || [],
          notifyMaster: Decode_Master_Flag(row.notify_master),
          pullWatch: String(row.pull_watch) !== "0" && row.pull_watch !== false,
          lastSnapshot: null,
          updatedAt: Number(row.updated_at) || 0
        };
      }
      const masterNotifyRaw = await store.Meta_Get("gitnotice", "master_notify");
      const autoCheckRaw = await store.Meta_Get("gitnotice", "auto_check");
      const eventSwitchesRaw = await store.Meta_Get("gitnotice", "event_switches");
      state = {
        autoCheck: autoCheckRaw === null || autoCheckRaw === undefined ? state.autoCheck : autoCheckRaw === "1",
        cron: state.cron,
        masterNotify: masterNotifyRaw === null || masterNotifyRaw === undefined ? state.masterNotify : masterNotifyRaw === "1",
        eventSwitches: Decode_Event_Switches(eventSwitchesRaw),
        repos
      };
    } catch (err) {
      Hades?.E?.("仓库推送配置读取失败:", err);
    }
    return state;
  };

  let configWriteSeq = 0;

  const Write_Config_Atomically = async (payload = "") => {
    configWriteSeq += 1;
    const tempFile = `${configFile}.${process.pid}.${Date.now()}.${configWriteSeq}.tmp`;
    await fs.mkdir(configDir, { recursive: true });
    const fh = await fs.open(tempFile, "w");
    try {
      await fh.writeFile(payload, "utf-8");
      await fh.sync();
    } finally {
      await fh.close();
    }
    try {
      await fs.rename(tempFile, configFile);
    } catch {
      await fs.copyFile(tempFile, configFile);
      await fs.unlink(tempFile).catch(() => false);
    }
  };

  const SaveConfig = async () => {
    try {
      await Write_Config_Atomically(JSON.stringify(state, null, 2));
      return true;
    } catch (err) {
      Hades?.E?.("仓库推送配置写入失败:", err);
      return false;
    }
  };

  const Persist_Config_Mirror = async () => {
    if (!opsPath && !yzPath) return false;
    return SaveConfig();
  };

  const Resolve_Repo_Key = (url = "", repoName = "") => {
    return (repoName || url.replace(/^https?:\/\//, "").replace(/\.git$/, "")).toLowerCase();
  };

  const AddTarget = async (repoInfo = {}, options = {}) => {
    const { url = "", repoName = "", provider = "generic" } = repoInfo;
    const { groups = [], alias = "", notifyMaster = "default" } = options;
    const key = Resolve_Repo_Key(url, repoName);

    const existing = state.repos[key] || {
      url,
      repoName,
      provider,
      alias: alias || repoName,
      groups: [],
      notifyMaster: "default",
      pullWatch: true,
      lastSnapshot: null,
      updatedAt: Date.now()
    };

    const groupSet = new Set(existing.groups.map(String));
    for (const incomingGroup of groups) {
      if (incomingGroup) groupSet.add(String(incomingGroup));
    }

    existing.groups = Array.from(groupSet);
    if (alias) existing.alias = alias;
    if (notifyMaster !== undefined) existing.notifyMaster = notifyMaster;
    existing.updatedAt = Date.now();

    state.repos[key] = existing;
    if (store) {
      await Persist_Repo(key, existing);
      for (const group of existing.groups) await store.Gn_Sub_Add(key, String(group));
    } else {
      await Persist_Config_Mirror();
    }
    return existing;
  };

  const Resolve_Tracked_Key = (keyOrUrl = "") => {
    const raw = String(keyOrUrl ?? "").trim();
    if (!raw) return null;

    const entries = Object.entries(state.repos);
    const exactMatch = entries.find(
      ([repoKey, item]) => repoKey === raw || item?.url === raw || item?.alias === raw || item?.repoName === raw
    );
    if (exactMatch) return exactMatch[0];

    const lowerRaw = raw.toLowerCase();
    const ciMatch = entries.find(
      ([repoKey, item]) =>
        repoKey.toLowerCase() === lowerRaw ||
        String(item?.alias ?? "").toLowerCase() === lowerRaw ||
        String(item?.repoName ?? "").toLowerCase() === lowerRaw
    );
    if (ciMatch) return ciMatch[0];

    const normalized = Normalize_Url(raw);
    if (normalized.ok) {
      const targetUrl = normalized.url.toLowerCase();
      const urlMatch = entries.find(([, item]) => String(item?.url ?? "").toLowerCase() === targetUrl);
      if (urlMatch) return urlMatch[0];
      if (!raw.includes(".") && !raw.includes(":")) {
        const targetRepo = normalized.repoName.toLowerCase();
        const repoMatches = entries.filter(([, item]) => String(item?.repoName ?? "").toLowerCase() === targetRepo);
        if (repoMatches.length === 1) return repoMatches[0][0];
      }
    }

    const tailMatches = entries.filter(([, item]) => {
      const tailFromRepo = String(item?.repoName ?? "").split("/").pop()?.toLowerCase() ?? "";
      const tailFromAlias = String(item?.alias ?? "").split("/").pop()?.toLowerCase() ?? "";
      return tailFromRepo === lowerRaw || tailFromAlias === lowerRaw;
    });
    if (tailMatches.length === 1) return tailMatches[0][0];

    const compactNeedle = lowerRaw.replace(/[-_.\s]/g, "");
    if (compactNeedle.length >= 2) {
      const fuzzyMatches = entries.filter(([repoKey, item]) => {
        const candidates = [repoKey, item?.alias, item?.repoName];
        return candidates.some((field) => {
          const text = String(field ?? "").toLowerCase();
          return text.includes(lowerRaw) || text.replace(/[-_.\s]/g, "").includes(compactNeedle);
        });
      });
      if (fuzzyMatches.length === 1) return fuzzyMatches[0][0];
    }

    return null;
  };

  const FindTarget = (keyOrUrl) => {
    const key = Resolve_Tracked_Key(keyOrUrl);
    if (!key || !state.repos[key]) return null;
    return { key, ...state.repos[key] };
  };

  const RemoveTarget = async (keyOrUrl, options = {}) => {
    const { groupId = null, removeAll = false } = options;
    const key = Resolve_Tracked_Key(keyOrUrl);
    if (!key || !state.repos[key]) return { ok: false, reason: "not_found" };

    if (removeAll || !groupId) {
      delete state.repos[key];
      if (store) await store.Gn_Repo_Remove(key);
      else await Persist_Config_Mirror();
      return { ok: true, removedRepo: key };
    }

    const current = state.repos[key];
    current.groups = current.groups.filter((group) => String(group) !== String(groupId));
    if (store) await store.Gn_Sub_Remove(key, String(groupId));
    else await Persist_Config_Mirror();
    return { ok: true, remainingGroups: current.groups };
  };

  const Apply_Master_Switch = async (keyOrUrl, enabled) => {
    if (!keyOrUrl || keyOrUrl === "global") {
      state.masterNotify = Boolean(enabled);
      if (store) await store.Meta_Set("gitnotice", "master_notify", state.masterNotify ? "1" : "0");
      else await Persist_Config_Mirror();
      return { ok: true, scope: "global", masterNotify: state.masterNotify };
    }

    const key = Resolve_Tracked_Key(keyOrUrl);
    if (!key || !state.repos[key]) return { ok: false, reason: "not_found" };

    state.repos[key].notifyMaster = enabled === "default" ? "default" : Boolean(enabled);
    state.repos[key].updatedAt = Date.now();
    if (store) await Persist_Repo(key, state.repos[key]);
    else await Persist_Config_Mirror();
    return { ok: true, scope: key, notifyMaster: state.repos[key].notifyMaster };
  };

  const Apply_Event_Switch = async (eventKind, enabled) => {
    const targetKinds = eventKind === "all" || eventKind === "全部" ? [...Event_Kind_List] : [String(eventKind ?? "")];
    const unknownKind = targetKinds.find((kind) => !Event_Kind_List.includes(kind));
    if (unknownKind !== undefined) return { ok: false, reason: "unknown_event", eventKind: unknownKind };

    for (const kind of targetKinds) state.eventSwitches[kind] = Boolean(enabled);
    if (store) await store.Meta_Set("gitnotice", "event_switches", JSON.stringify(state.eventSwitches));
    else await Persist_Config_Mirror();
    return { ok: true, eventSwitches: { ...state.eventSwitches }, changed: targetKinds };
  };

  const UpdateRepoSnapshot = async (key, snapshot) => {
    if (!state.repos[key]) return false;
    state.repos[key].lastSnapshot = snapshot;
    state.repos[key].updatedAt = Date.now();
    return true;
  };

  const Resolve_Interval_Minutes = () => {
    const matched = /\*\/(\d+)/.exec(String(state.cron ?? ""));
    return matched ? Number(matched[1]) || 15 : 15;
  };

  const ListTargets = () => {
    return {
      autoCheck: state.autoCheck,
      masterNotify: state.masterNotify,
      eventSwitches: { ...state.eventSwitches },
      repos: Object.entries(state.repos).map(([key, item]) => ({
        key,
        ...item
      }))
    };
  };

  const DispatchToGroups = async (groups = [], msg, signal = null) => {
    if (typeof Bot === "undefined" || !groups.length) return { sentCount: 0 };
    let sentCount = 0;
    let ambiguousCount = 0;

    for (const groupId of groups) {
      if (signal?.aborted) break;
      try {
        const group = typeof Bot.pickGroup === "function" ? Bot.pickGroup(groupId) : null;
        if (group && typeof group.sendMsg === "function") {
          await Send_With_Signal(group.sendMsg(msg), signal);
          sentCount++;
        }
      } catch (err) {
        const isAbort = err?.name === "AbortError" || signal?.aborted;
        const isTimeout = err?.name === "TimeoutError";
        if (isAbort || isTimeout) {
          ambiguousCount += 1;
        } else {
          Hades?.W?.(`群 ${groupId} 推送失败: ${err?.message ?? err}`);
        }
      }

      if (groups.length > 1 && common?.sleep && !signal?.aborted) {
        const jitter = Math.floor(Math.random() * (Group_Jitter_Max_Ms - Group_Jitter_Min_Ms + 1)) + Group_Jitter_Min_Ms;
        try {
          await Send_With_Signal(common.sleep(jitter), signal);
        } catch {
          break;
        }
      }
    }

    return ambiguousCount > 0 ? { sentCount, ambiguousCount } : { sentCount };
  };

  const DispatchToMaster = async (msg, options = {}) => {
    if (!MasterMsg?.oshirase) return { ok: false, reason: "mastermsg_unavailable" };
    const { signal = null, ...rest } = options;
    try {
      const res = await MasterMsg.oshirase(msg, null, 0, { ...rest, signal });
      return res;
    } catch (err) {
      if (signal?.aborted || err?.name === "AbortError" || err?.name === "TimeoutError") {
        return { ok: false, reason: "delivery_unknown", ambiguous: true };
      }
      Hades?.W?.(`主人私聊推送失败: ${err?.message ?? err}`);
      return { ok: false, reason: err.message };
    }
  };

  const RouteEvent = async (repoKey, eventType, msgPayload, options = {}) => {
    const { signal = null } = options;
    if (!msgPayload) return { ok: false, reason: "render_failed" };
    const config = state.repos[repoKey];
    if (!config) return { ok: false, reason: "untracked_repo" };
    if (signal?.aborted) return { ok: false, reason: "cancelled", ambiguous: false, groupResult: { sentCount: 0 }, masterResult: null };

    if (state.eventSwitches[eventType] === false) {
      return { ok: false, reason: "switch_off", groupResult: { sentCount: 0 }, masterResult: null, dispatchedGroups: 0, dispatchedMaster: false };
    }

    const targetGroups = config.groups || [];
    const groupResult = await DispatchToGroups(targetGroups, msgPayload, signal);
    if (signal?.aborted) {
      const ambiguous = Number(groupResult?.ambiguousCount || 0) > 0;
      return {
        ok: false,
        reason: ambiguous ? "delivery_unknown" : "cancelled",
        ambiguous,
        deliveredCount: Number(groupResult?.sentCount || 0),
        totalTargets: targetGroups.length,
        groupResult,
        masterResult: null,
        dispatchedGroups: targetGroups.length,
        dispatchedMaster: false
      };
    }

    let masterResult = null;
    const isMasterGloballyOn = state.masterNotify !== false;
    const repoMasterSetting = config.notifyMaster;
    const shouldNotifyMaster = repoMasterSetting === "default" ? isMasterGloballyOn : Boolean(repoMasterSetting);

    if (shouldNotifyMaster) {
      masterResult = await DispatchToMaster(msgPayload, { one: false, signal });
    }

    const masterOk = Boolean(shouldNotifyMaster && masterResult !== false && masterResult?.ok !== false);
    const ambiguous = Boolean(Number(groupResult?.ambiguousCount || 0) > 0 || masterResult?.ambiguous);
    const totalTargets = targetGroups.length + (shouldNotifyMaster ? 1 : 0);
    const deliveredCount = Number(groupResult?.sentCount || 0) + (masterOk ? 1 : 0);
    const ok = totalTargets === 0 || deliveredCount > 0;

    return {
      ok,
      ...(ok ? {} : { reason: ambiguous ? "delivery_unknown" : "delivery_failed" }),
      ambiguous,
      deliveredCount,
      totalTargets,
      groupResult,
      masterResult,
      dispatchedGroups: targetGroups.length,
      dispatchedMaster: shouldNotifyMaster
    };
  };

  const NoticeRouterSource = {
    ConfigFile: configFile,
    LockFile: lockFile,
    LoadConfig,
    SaveConfig,
    Export_Legacy: SaveConfig,
    AddTarget,
    FindTarget,
    RemoveTarget,
    Apply_Master_Switch,
    Apply_Event_Switch,
    UpdateRepoSnapshot,
    Interval_Minutes: Resolve_Interval_Minutes,
    ListTargets,
    DispatchToGroups,
    DispatchToMaster,
    RouteEvent
  };

  return NoticeRouterSource;
}

export default {
  NoticeRouter
};
