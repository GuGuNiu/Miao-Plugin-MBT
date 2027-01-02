import { Probe_Repo_Refs, Diff_Snapshot, Serialize_Snapshot } from "./GitSentinel.js";
import { Fetch_Release_Detail, Fetch_Commit_Detail, Fetch_Pull_Request_Detail, Build_Commit_Digest_Data } from "./ContentFetcher.js";
import { Fetch_Pull_Files, Fetch_Release_Enrichment, Fetch_Commit_Stats } from "./ForgeAdapter.js";
import { Fetch_Ci_Badge } from "./StatusBadge.js";
import { NoticeRouter } from "./NoticeRouter.js";
import { Render_Event_Card, Render_Help_Panel, Render_Event_Switch_Panel, Render_Target_Board_Panel, Split_Commit_Type } from "./NoticePresenter.js";
import { CommandDispatcher, Command_Prefix, Command_Rule_Table, Standalone_Command_Word_List } from "./CommandDispatcher.js";
import { GitNotice_Intent_Spec } from "./IntentSpec.js";
import { Normalize_Url } from "./UrlNormalizer.js";
import path from "node:path";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import { CowStore } from "../infra/CowStore.js";
import { Attach_Store as Attach_Quota_Store } from "./QuotaLedger.js";
import { InstanceLock } from "./InstanceLock.js";
import { Resolve_Hades } from "../infra/Hades.js";

const Tick_Interval_Default_Ms = 60000;
const Interval_Active_Ms = 3 * 60 * 1000;
const Interval_Standard_Ms = 30 * 60 * 1000;
const Interval_Cold_Ms = 40 * 60 * 1000;
const Max_Backoff_Ms = 60 * 60 * 1000;
const Active_Window_Ms = 24 * 60 * 60 * 1000;
const Cold_Window_Ms = 7 * 24 * 60 * 60 * 1000;
const Concurrency_Limit = 3;
const Poll_Jitter_Max_Ms = 300;
const Tag_Merge_Limit = 3;
const Cold_Start_Jitter_Max_Ms = 120000;
const Dispatch_Throttle_Ms = 500;
const Release_Settle_Attempts = 4;
const Release_Settle_Delay_Ms = 3000;
const Release_Mirror_Window_Ms = 30 * 60 * 1000;
const Release_Mark_Keep_Count = 16;
const Config_Lock_TTL_Ms = 5000;
const Ci_Badge_Provider_List = ["cnb", "gitlab", "gitea"];
const GitNotice_Lock_Symbol = Symbol.for("Yz.CowCoo.MBT.GitNotice.Lock.v1");
const GitNotice_Config_Lock_Symbol = Symbol.for("Yz.CowCoo.MBT.GitNotice.ConfigLock.v1");
const GitNotice_Server_Symbol = Symbol.for("Yz.CowCoo.MBT.GitNotice.Server.v1");
const GitNotice_Attached_Alias_List = Command_Rule_Table.filter((rule) => Boolean(rule.attached)).flatMap((rule) => rule.aliases ?? []);
const GitNotice_Exact_Alias_List = Command_Rule_Table.filter((rule) => !rule.attached).flatMap((rule) => rule.aliases ?? []);
const GitNotice_Explicit_Command_Reg = new RegExp(
  `^(?:${Command_Prefix}(?:(?:${GitNotice_Attached_Alias_List.join("|")})|(?:${GitNotice_Exact_Alias_List.join("|")})(?:\\s|$))|#(?:${Standalone_Command_Word_List.join("|")})\\s*$)`,
  "i"
);
const GitNotice_Natural_Domain_Reg = new RegExp(
  `^${Command_Prefix}(?!\\s*(?:安装|更新|卸载|安|更))\\s*.*(?:订阅|监听|退订|推送|事件|仓库|\\b(?:github|gitee|commit|release|build|workflow|pr|issue)\\b).*$`,
  "i"
);
const GitNotice_L3_Min_Confidence = 0.78;
const GitNotice_L3_Cooldown_Ms = 5000;
const Self_Update_Cooldown_Ms = 10 * 60 * 1000;
const Self_Repo_Id_List = [1, 2, 3, 4];
const Self_Repo_Key_Prefix = "self|";
const Self_Update_Receipt_Key = "self_update|all";
const GitNotice_Rule_List = [
  {
    reg: new RegExp(
      `^${Command_Prefix}(?:(?:${GitNotice_Attached_Alias_List.join("|")})|(?:${GitNotice_Exact_Alias_List.join("|")})(?:\\s|$))`,
      "i"
    ),
    fnc: "Route"
  },
  {
    reg: new RegExp(`^#(?:${Standalone_Command_Word_List.join("|")})\\s*$`, "i"),
    fnc: "Route"
  },
  {
    reg: GitNotice_Natural_Domain_Reg,
    fnc: "Route"
  }
];

function GitNotice_Server_Ref() {
  const runtime = globalThis[GitNotice_Server_Symbol];
  return runtime && typeof runtime.Dispatch === "function" ? runtime : null;
}

const Create_Abort_Error = (message, code = "ABORT_ERR") => {
  const err = new Error(message);
  err.name = "AbortError";
  err.code = code;
  return err;
};

const Is_Abort_Error = (err) =>
  Boolean(
    err &&
      (err.name === "AbortError" ||
        err.code === "ABORT_ERR" ||
        err.code === "E_Safepoint_Abort" ||
        err.code === "E_Safepoint_Cancelled" ||
        err.code === "E_Safepoint_Suspended" ||
        err.code === "E_Safepoint_Paused" ||
        err.code === "E_Generation_Mismatch" ||
        err.code === "GitNotice_Stop")
  );

const Throw_If_Aborted = (signal) => {
  if (!signal?.aborted) return;
  if (signal.reason instanceof Error) throw signal.reason;
  throw Create_Abort_Error(String(signal.reason ?? "任务已取消"));
};

async function Run_Concurrent_Pool(items = [], limit = Concurrency_Limit, taskFn = async () => {}, signal = null) {
  const queue = Array.from(items);
  const results = new Array(queue.length);
  const executing = new Set();
  const runOne = async (item, index) => {
    try {
      Throw_If_Aborted(signal);
      const value = await taskFn(item);
      results[index] = { status: "fulfilled", value };
    } catch (reason) {
      results[index] = { status: "rejected", reason };
    }
  };

  for (let index = 0; index < queue.length; index += 1) {
    if (signal?.aborted) break;
    const task = runOne(queue[index], index);
    executing.add(task);
    task.then(() => executing.delete(task));
    if (executing.size >= limit) {
      await Promise.race(executing);
    }
  }

  await Promise.all(executing);
  return results;
}

const Sleep_Ms = (ms, signal = null) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : Create_Abort_Error("任务已取消"));
      return;
    }
    let timer = null;
    const onAbort = () => {
      if (timer) clearTimeout(timer);
      reject(signal?.reason instanceof Error ? signal.reason : Create_Abort_Error("任务已取消"));
    };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
  });

export function GitNotice(ctx = {}) {
  const {
    MiaoPluginMBT = null,
    Ananke = null,
    Hermes = null,
    DFC = null,
    Morpheus = null,
    MasterMsg = null,
    common = null,
    yzPath = "",
    opsPath = "",
    segment = null,
    Pheme = null,
    Metis = null,
    Hestia = null,
    Moirai = null,
    DocHub = null,
    ErrDoc = null,
    HotModule = null,
    AgentSource = null,
    PoseidonSpear = null,
    Proteus = null,
    Cerberus = null,
    Nomos = null,
    TriggerSelfUpdate = null
  } = ctx;

  const Hades = Resolve_Hades(ctx);
  const Handover_Of = () => (typeof ctx.getHandover === "function" ? ctx.getHandover() : null) ?? null;
  const Handover_TTL_Ms = 10 * 60 * 1000;
  const resolvedOpsPath = opsPath || MiaoPluginMBT?.Paths?.OpsPath || "";
  const resolvedYzPath = yzPath || MiaoPluginMBT?.Paths?.YzPath || "";

  const runtimeMap = new Map();

  const injectedStore = ctx.CowStore ?? ctx.store ?? null;
  const ownsStore = !injectedStore;
  const storeConfig = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
  const storeDir = String(storeConfig.CowStore_Dir || MiaoPluginMBT?.Paths?.ComResPath || path.join(resolvedYzPath, "resources", "CowCoos", "CowCoo"));
  const store =
    injectedStore ||
    CowStore({
      dir: storeDir,
      enabled: storeConfig.CowStore_Enabled !== false,
      walLimitMB: Number(storeConfig.CowStore_Wal_Limit_MB) || 32,
      pruneHour: storeConfig.CowStore_Prune_Hour,
      Hestia,
      Metis,
      Hades,
      DocHub
    });

  const state = {
    running: false,
    stopping: false,
    starting: null,
    stopPromise: null,
    pollPromise: null,
    pollBodyPromise: null,
    timer: null,
    busy: false,
    gen: typeof Moirai?.currentGen === "number" ? Moirai.currentGen : 0,
    regId: "",
    coldStart: true,
    controller: null,
    disposed: false,
    activeDeliveries: new Map()
  };
  const inflightClaimKeys = new Set();

  const router = NoticeRouter({
    opsPath: resolvedOpsPath,
    yzPath: resolvedYzPath,
    MasterMsg,
    Hades,
    common,
    store
  });

  const presenter = {
    Render_Event_Card: (eventData, renderOptions = {}) =>
      Render_Event_Card(eventData, {
        Morpheus,
        Hades,
        segment,
        MiaoPluginMBT,
        resourcesRoot: resolvedOpsPath || process.cwd(),
        signal: renderOptions.signal ?? null
      }),
    Render_Help_Panel: () =>
      Render_Help_Panel({
        Morpheus,
        Hades,
        width: 920,
        checkInterval: router.Interval_Minutes()
      }),
    Render_Event_Switch_Panel: () =>
      Render_Event_Switch_Panel({
        Morpheus,
        Hades,
        width: 660,
        checkInterval: router.Interval_Minutes(),
        switches: router.ListTargets().eventSwitches ?? {}
      }),
    Render_Target_Board_Panel: (renderOptions = {}) =>
      Render_Target_Board_Panel({
        Morpheus,
        Hades,
        targetBoard: router.ListTargets(),
        checkInterval: router.Interval_Minutes(),
        runtimeMap,
        ...renderOptions
      })
  };

  const dispatcher = CommandDispatcher({
    router,
    presenter,
    yzPath: resolvedYzPath,
    Hades,
    Pheme
  });

  const instanceLock = InstanceLock({ lockFile: router.LockFile });

  const Resolve_Lock = (symbol, lockName, options) => {
    if (typeof Metis !== "function") return null;
    if (!globalThis[symbol]) {
      globalThis[symbol] = new Metis(lockName, Hades, options);
    }
    return globalThis[symbol];
  };

  const repoLock = Resolve_Lock(GitNotice_Lock_Symbol, "GitNotice", { perId: true });
  const configLock = Resolve_Lock(GitNotice_Config_Lock_Symbol, "GitNoticeConfig", {});

  const Run_Repo_Lock = async (repoKey, taskFn, options = {}) => {
    if (!repoLock) return taskFn();
    try {
      return await repoLock.run(taskFn, { id: repoKey, ...options });
    } catch (err) {
      if (err?.name === "MetisError") return undefined;
      throw err;
    }
  };

  const Run_Config_Lock = async (taskFn) => {
    if (!configLock) return taskFn();
    try {
      return await configLock.run(taskFn, { id: "config", ttl: Config_Lock_TTL_Ms });
    } catch (err) {
      if (err?.name === "MetisError") return undefined;
      throw err;
    }
  };

  const Build_Event_Receipt_Key = (repoKey, eventType, refName, sha) =>
    `${repoKey}|${eventType}|${refName || "none"}|${sha || "none"}`;

  const Build_Sha_Receipt_Key = (repoKey, sha) => `${repoKey}|sha|${sha || "none"}`;

  const Claim_Event = async (repoKey, eventType, refName, sha) => {
    const receiptKey = Build_Event_Receipt_Key(repoKey, eventType, refName, sha);
    const claimed = await store.Gn_Claim(receiptKey, { repoKey, eventKind: eventType, eventId: sha || refName || "none" });
    if (claimed) inflightClaimKeys.add(receiptKey);
    return claimed;
  };

  const Claim_Sha_Event = async (repoKey, sha) => {
    const receiptKey = Build_Sha_Receipt_Key(repoKey, sha);
    const claimed = await store.Gn_Claim(receiptKey, { repoKey, eventKind: "sha", eventId: sha || "none" });
    if (claimed) inflightClaimKeys.add(receiptKey);
    return claimed;
  };

  const Commit_Claims = (keys = []) => {
    for (const key of keys) if (key) inflightClaimKeys.delete(key);
  };

  const Unclaim_Receipts = async (keys = []) => {
    if (typeof store?.Gn_Unclaim !== "function") return;
    for (const key of Array.from(new Set(keys.filter(Boolean)))) {
      await store.Gn_Unclaim(key).catch(() => {});
      inflightClaimKeys.delete(key);
    }
  };

  const Diagnose_Advice = (opName, err, contextInfo = "") => {
    try {
      const report = DocHub?._diagnose?.(opName, err, contextInfo);
      const listed = Array.isArray(report?.suggestionList) ? report.suggestionList[0] : "";
      const primary = String(listed || "").trim();
      if (primary) return primary;
      const diagType = ErrDoc?.diagnose?.(err);
      if (!diagType || diagType === "UNKNOWN") return "";
      const fallback = ErrDoc?.getSuggestions?.(diagType);
      return String(Array.isArray(fallback) ? fallback[0] || "" : "").trim();
    } catch {
      return "";
    }
  };

  const Report_To_DocHub = (opName, err, contextInfo = "") => {
    try {
      const failure = err instanceof Error ? err : new Error(String(err ?? ""));
      const diagnosis = DocHub?._diagnose?.(opName, failure, contextInfo);
      ErrDoc?.shouldReport?.(opName, diagnosis?.errCode, diagnosis?.fingerprint);
    } catch {}
  };

  const Resolve_Next_Poll_Interval = (meta) => {
    const failCount = Number(meta?.failCount) || 0;
    if (failCount > 0) {
      return Math.min(Max_Backoff_Ms, Interval_Standard_Ms * 2 ** (failCount - 1));
    }
    const lastChangeAt = Number(meta?.lastChangeAt) || 0;
    if (!lastChangeAt) return Interval_Standard_Ms;
    const age = Date.now() - lastChangeAt;
    if (age <= Active_Window_Ms) return Interval_Active_Ms;
    if (age >= Cold_Window_Ms) return Interval_Cold_Ms;
    return Interval_Standard_Ms;
  };

  const isEventSwitchOn = (kind) => router.ListTargets().eventSwitches?.[kind] !== false;

  const Attach_Ci_Badge = async (eventData = {}, branchOrRef = "", signal = null) => {
    if (!isEventSwitchOn("ci")) return eventData;
    if (!Ci_Badge_Provider_List.includes(eventData.provider)) return eventData;
    Throw_If_Aborted(signal);
    try {
      const badge = await Fetch_Ci_Badge({
        provider: eventData.provider,
        repoName: eventData.repoName,
        url: eventData.url,
        branch: branchOrRef,
        ref: branchOrRef,
        Hermes,
        Hades,
        signal
      });
      if (!badge) return eventData;
      return { ...eventData, data: { ...(eventData.data || {}), ciBadge: badge } };
    } catch (err) {
      if (Is_Abort_Error(err) || signal?.aborted) throw err;
      return eventData;
    }
  };

  const Build_Plain_Notice = (eventData = {}) => {
    const data = eventData.data || {};
    const title = String(data.title || data.tag || "").trim();
    const summary = String(data.content || data.summary || data.body || "").trim();
    const lines = [title, summary].filter(Boolean);
    if (lines.length === 1 && lines[0] === "代码更新提交") lines.length = 0;
    if (lines.length === 0) {
      const typeLabelMap = {
        commit: "代码提交",
        release: "新版本发布",
        pull_request: "合并请求",
        bot_pr_digest: "机器人合并请求",
        build: "构建任务",
        ci: "持续集成"
      };
      const typeLabel = typeLabelMap[eventData.eventType] || "仓库动态";
      const sha = String(data.sha || data.fullSha || data.prId || "").slice(0, 8);
      const fallbackLine = [String(eventData.repoName || "").trim(), typeLabel, sha].filter(Boolean).join(" · ");
      if (fallbackLine) lines.push(fallbackLine);
    }
    if (lines.length === 0) return "";
    return `图没生成出来，改成文字。\n${lines.join("\n")}`;
  };

  const Render_Event_Safe = async (repoKey, eventData, signal = null) => {
    Throw_If_Aborted(signal);
    try {
      const card = await presenter.Render_Event_Card(eventData, { signal });
      if (card) return card;
    } catch (err) {
      if (Is_Abort_Error(err) || signal?.aborted) throw err;
      Hades?.W?.(`画报渲染失败: ${repoKey} ${err?.message ?? err}`);
    }
    Throw_If_Aborted(signal);
    const plainText = Build_Plain_Notice(eventData);
    if (!plainText) return null;
    return typeof segment?.text === "function" ? segment.text(plainText) : plainText;
  };

  const Route_Event_Safe = async (repoKey, eventType, payload, signal = null) => {
    Throw_If_Aborted(signal);
    const deliverDirect = () => router.RouteEvent(repoKey, eventType, payload, { signal });
    try {
      const deliverOutbox = Cerberus?.getInstance?.()?.deliverOutbox;
      if (typeof deliverOutbox === "function") {
        const outboxRes = await deliverOutbox(
          {
            taskId: `gn:${repoKey}:${eventType}`,
            channel: "gitnotice",
            target: repoKey,
            payload: { eventType, suppressOnRestart: true },
            allowVolatile: true
          },
          deliverDirect
        );
        if (outboxRes?.ok === false && (outboxRes.reason === "outbox_unavailable" || outboxRes.reason === "store_unavailable")) {
          Hades?.W?.(`发件箱未就绪，改用直接分发: ${repoKey} ${outboxRes.reason}`);
          return await deliverDirect();
        }
        const inner = outboxRes?.result !== undefined ? outboxRes.result : outboxRes;
        return inner;
      }
      const directRes = await deliverDirect();
      return directRes;
    } catch (err) {
      if (Is_Abort_Error(err) || signal?.aborted) return { ok: false, reason: "cancelled" };
      Hades?.W?.(`仓库推送分发失败: ${repoKey} ${err?.message ?? err}`);
      return { ok: false, reason: "dispatch_failed" };
    }
  };

  const Build_Tag_Note = (extraTags = []) => {
    const labelList = extraTags.map((item) => item?.tag).filter(Boolean);
    if (labelList.length === 0) return "";
    const shownList = labelList.slice(0, Tag_Merge_Limit - 1);
    const restCount = labelList.length - shownList.length;
    const suffix = restCount > 0 ? ` 等 ${labelList.length} 个` : "";
    return `\n还有版本：${shownList.join("、")}${suffix}`;
  };

  const Parse_Release_Marks = (repoKey) => {
    const meta = runtimeMap.get(repoKey);
    const snapshot = Parse_Snapshot(meta?.etag);
    const cutoff = Date.now() - Release_Mirror_Window_Ms;
    return (Array.isArray(snapshot?.releaseMarks) ? snapshot.releaseMarks : []).filter((item) => Number(item?.at) >= cutoff);
  };

  const Remember_Release_Marks = async (repoConfig, tagList = [], signal = null) => {
    if (!repoConfig?.key || state.stopping || signal?.aborted) return;
    const freshMarks = [];
    for (const item of tagList) {
      if (!item?.sha) continue;
      try {
        const stats = await Fetch_Commit_Stats({
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          sha: item.sha,
          Hermes,
          Morpheus,
          Hades,
          signal
        });
        const title = String(stats?.title ?? "").trim();
        if (title) freshMarks.push({ sha: String(item.sha), title, tag: String(item.tag ?? ""), at: Date.now() });
      } catch (err) {
        if (Is_Abort_Error(err) || signal?.aborted) return;
      }
    }
    if (freshMarks.length === 0 || state.stopping || signal?.aborted) return;
    const meta = runtimeMap.get(repoConfig.key);
    if (!meta) return;
    const snapshot = Parse_Snapshot(meta.etag) || {};
    const cutoff = Date.now() - Release_Mirror_Window_Ms;
    const existing = (Array.isArray(snapshot.releaseMarks) ? snapshot.releaseMarks : []).filter((item) => Number(item?.at) >= cutoff);
    const merged = [...existing.filter((old) => !freshMarks.some((item) => item.sha === old.sha && item.title === old.title)), ...freshMarks].slice(-Release_Mark_Keep_Count);
    await Persist_Meta(repoConfig.key, meta, { ...snapshot, releaseMarks: merged });
  };

  const Is_Release_Mirror_Commit = (repoKey, detail = {}) => {
    const marks = Parse_Release_Marks(repoKey);
    if (marks.length === 0) return false;
    const commits = Array.isArray(detail?.commits) ? detail.commits : [];
    const totalCommits = Number(detail?.commitCount) || commits.length || 1;
    if (totalCommits > 1) return false;
    const title = String(detail?.title ?? "").trim();
    if (!title) return false;
    return marks.some((mark) => String(mark?.title ?? "").trim() === title);
  };

  const Dispatch_Tag_Events = async (repoConfig, tagChanges = [], signal = null) => {
    if (state.stopping || signal?.aborted || !isEventSwitchOn("release")) return;
    const claimedTags = [];
    const claimedKeys = [];
    for (const item of tagChanges) {
      if (state.stopping || signal?.aborted) {
        await Unclaim_Receipts(claimedKeys);
        return;
      }
      if (item?.tag && (await Claim_Event(repoConfig.key, "release", item.tag, item.sha))) {
        claimedKeys.push(Build_Event_Receipt_Key(repoConfig.key, "release", item.tag, item.sha));
        if (item?.sha && (await Claim_Sha_Event(repoConfig.key, item.sha))) {
          claimedKeys.push(Build_Sha_Receipt_Key(repoConfig.key, item.sha));
        }
        claimedTags.push(item);
      }
    }
    if (claimedTags.length === 0 || state.stopping || signal?.aborted) {
      await Unclaim_Receipts(claimedKeys);
      return;
    }

    try {
      const primary = claimedTags[0];
      const fetchReleaseArgs = {
        provider: repoConfig.provider,
        repoName: repoConfig.repoName,
        url: repoConfig.url,
        tag: primary.tag,
        sha: primary.sha,
        Hermes,
        DFC,
        PoseidonSpear,
        Proteus,
        Morpheus,
        Hades,
        signal
      };
      let detail = await Fetch_Release_Detail(fetchReleaseArgs);
      if (!detail.resolved && repoConfig.provider === "github" && !state.stopping && !signal?.aborted) {
        const latestRelease = await Fetch_Release_Enrichment({
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          tag: "",
          Hades,
          Hermes,
          Morpheus,
          signal
        });
        for (let attempt = 0; attempt < Release_Settle_Attempts && latestRelease.resolved && !detail.resolved; attempt += 1) {
          try {
            await Sleep_Ms(Release_Settle_Delay_Ms, signal);
          } catch {
            await Unclaim_Receipts(claimedKeys);
            return;
          }
          if (state.stopping || signal?.aborted) {
            await Unclaim_Receipts(claimedKeys);
            return;
          }
          detail = await Fetch_Release_Detail(fetchReleaseArgs);
        }
      }
      if (state.stopping || signal?.aborted) {
        await Unclaim_Receipts(claimedKeys);
        return;
      }
      const eventData = await Attach_Ci_Badge(
        {
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          eventType: "release",
          data: detail
        },
        primary.tag,
        signal
      );

      if (state.stopping || signal?.aborted) {
        await Unclaim_Receipts(claimedKeys);
        return;
      }
      const card = await Render_Event_Safe(repoConfig.key, eventData, signal);
      if (!card || state.stopping || signal?.aborted) {
        await Unclaim_Receipts(claimedKeys);
        return;
      }

      const note = Build_Tag_Note(claimedTags.slice(1));
      const routeRes = await Route_Event_Safe(repoConfig.key, "release", note ? [card, note] : card, signal);
      if (routeRes?.ok === false && routeRes.reason !== "switch_off" && routeRes.reason !== "untracked_repo") {
        await Unclaim_Receipts(claimedKeys);
      } else {
        Commit_Claims(claimedKeys);
        await Remember_Release_Marks(repoConfig, claimedTags.slice(0, Tag_Merge_Limit), signal);
      }
    } catch (err) {
      await Unclaim_Receipts(claimedKeys);
      if (Is_Abort_Error(err) || signal?.aborted) return;
      Hades?.W?.(`仓库推送标签事件处理失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
    }
  };

  const Dispatch_Commit_Events = async (repoConfig, commitChanges = [], tagShaSet = new Set(), signal = null) => {
    if (state.stopping || signal?.aborted || !isEventSwitchOn("commit")) return;
    const commitDetails = [];
    const claimedKeys = [];
    for (const commitChange of commitChanges) {
      if (state.stopping || signal?.aborted) {
        await Unclaim_Receipts(claimedKeys);
        return;
      }
      if (commitChange?.newSha && tagShaSet.has(commitChange.newSha)) continue;
      const commitKey = Build_Event_Receipt_Key(repoConfig.key, "commit", "", commitChange?.newSha);
      const shaKey = Build_Sha_Receipt_Key(repoConfig.key, commitChange?.newSha);
      if (!(await Claim_Event(repoConfig.key, "commit", "", commitChange?.newSha))) continue;
      if (!(await Claim_Sha_Event(repoConfig.key, commitChange?.newSha))) {
        await Unclaim_Receipts([commitKey]);
        continue;
      }
      claimedKeys.push(commitKey, shaKey);
      try {
        const detail = await Fetch_Commit_Detail({
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          branch: commitChange?.branch || "",
          newSha: commitChange?.newSha || "",
          oldSha: commitChange?.oldSha || "",
          Hermes,
          DFC,
          PoseidonSpear,
          Proteus,
          Morpheus,
          Hades,
          signal
        });
        if (state.stopping || signal?.aborted) {
          await Unclaim_Receipts(claimedKeys);
          return;
        }
        if (Is_Release_Mirror_Commit(repoConfig.key, detail)) {
          await Unclaim_Receipts([commitKey, shaKey]);
          continue;
        }
        const eventData = await Attach_Ci_Badge(
          {
            provider: repoConfig.provider,
            repoName: repoConfig.repoName,
            url: repoConfig.url,
            eventType: "commit",
            data: detail
          },
          commitChange?.branch || commitChange?.newSha || "",
          signal
        );
        if (state.stopping || signal?.aborted) {
          await Unclaim_Receipts(claimedKeys);
          return;
        }
        commitDetails.push(eventData.data);
      } catch (err) {
        await Unclaim_Receipts([commitKey, shaKey]);
        if (Is_Abort_Error(err) || signal?.aborted) {
          await Unclaim_Receipts(claimedKeys);
          return;
        }
        Hades?.W?.(`仓库推送提交事件处理失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
      }
    }
    if (state.stopping || signal?.aborted || commitDetails.length === 0) return;
    try {
      const singleDetail = commitDetails[0];
      const singleCommitCount = Number(singleDetail?.commitCount) || (Array.isArray(singleDetail?.commits) ? singleDetail.commits.length : 0) || 1;
      const detail = commitDetails.length === 1 && singleCommitCount === 1 ? singleDetail : Build_Commit_Digest_Data(commitDetails);
      if (!detail) {
        await Unclaim_Receipts(claimedKeys);
        return;
      }
      const card = await Render_Event_Safe(
        repoConfig.key,
        {
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          eventType: "commit",
          data: detail
        },
        signal
      );
      if (!card || state.stopping || signal?.aborted) {
        await Unclaim_Receipts(claimedKeys);
        return;
      }
      const routeRes = await Route_Event_Safe(repoConfig.key, "commit", card, signal);
      if (routeRes?.ok === false && routeRes.reason !== "switch_off" && routeRes.reason !== "untracked_repo") {
        await Unclaim_Receipts(claimedKeys);
      } else {
        Commit_Claims(claimedKeys);
      }
    } catch (err) {
      await Unclaim_Receipts(claimedKeys);
      if (Is_Abort_Error(err) || signal?.aborted) return;
      Hades?.W?.(`仓库推送提交事件处理失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
    }
  };

  const Bot_Author_Reg = /(?:^\[bot\]$|\[bot\]$|-bot$|^dependabot|^renovate|^github-actions|^pre-commit-ci|^greenkeeper|^snyk-bot|^allcontributors|^imgbot|^codefactor|^deepsource)/i;
  const Bot_Branch_Prefix_Reg = /^(?:dependabot|renovate|github-actions|pre-commit-ci|greenkeeper|buildkite|snyk-|deepsource|imgbot|all-contributors)\//i;
  const Bot_Digest_Title_Limit = 3;
  const Bot_Digest_Row_Limit = 12;
  const Bot_Digest_Cooldown_Ms = Math.max(0, Number(ctx.botDigestCooldownMs ?? 30 * 60 * 1000));
  const botDigestSentMap = new Map();
  const botDigestQueueMap = new Map();

  const isBot_Pull = (detail = {}) => Bot_Author_Reg.test(String(detail?.author || "")) || Bot_Branch_Prefix_Reg.test(String(detail?.sourceBranch || ""));

  const isSuppressed_Bot_Sync = (pullChange = {}, detail = {}) =>
    pullChange?.action === "synchronize" && detail?.merged !== true && detail?.state !== "closed";

  const Read_Bot_Last_Sent_At = async (repoKey) => {
    const cached = botDigestSentMap.get(repoKey);
    if (typeof cached === "number") return cached;
    const raw = await store?.Meta_Get?.("gitnotice", `bot_digest_sent:${repoKey}`).catch(() => null);
    const parsed = Number(raw) || 0;
    botDigestSentMap.set(repoKey, parsed);
    return parsed;
  };

  const Write_Bot_Last_Sent_At = async (repoKey, timestamp) => {
    botDigestSentMap.set(repoKey, timestamp);
    await store?.Meta_Set?.("gitnotice", `bot_digest_sent:${repoKey}`, String(timestamp)).catch(() => {});
  };

  const Read_Bot_Queue = async (repoKey) => {
    const cached = botDigestQueueMap.get(repoKey);
    if (Array.isArray(cached)) return cached;
    const raw = await store?.Meta_Get?.("gitnotice", `bot_digest_queue:${repoKey}`).catch(() => null);
    if (!raw) {
      botDigestQueueMap.set(repoKey, []);
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [];
      botDigestQueueMap.set(repoKey, list);
      return list;
    } catch {
      botDigestQueueMap.set(repoKey, []);
      return [];
    }
  };

  const Write_Bot_Queue = async (repoKey, queue = []) => {
    const list = Array.isArray(queue) ? queue : [];
    botDigestQueueMap.set(repoKey, list);
    await store?.Meta_Set?.("gitnotice", `bot_digest_queue:${repoKey}`, list.length > 0 ? JSON.stringify(list) : "").catch(() => {});
  };

  const Merge_Bot_Entries = (existingList = [], incomingList = []) => {
    const byPrId = new Map();
    for (const entry of [...existingList, ...incomingList]) {
      const detail = entry?.detail || {};
      const key = String(detail?.prId ?? entry?.pullChange?.prId ?? "");
      if (!key) continue;
      byPrId.set(key, { pullChange: entry?.pullChange || { prId: key }, detail });
    }
    return [...byPrId.values()];
  };

  const Build_Bot_Digest_Data = (botDetails = []) => {
    const items = botDetails
      .map((entry) => {
        const detail = entry?.detail || {};
        const parts = Split_Commit_Type(detail?.title || "");
        return {
          prId: detail?.prId,
          title: parts.message || detail?.title || "",
          type: parts.type,
          scope: parts.scope,
          author: detail?.author,
          merged: detail?.merged === true,
          state: detail?.state,
          updatedAt: detail?.updatedAt
        };
      })
      .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
    const authors = [...new Set(items.map((item) => item.author).filter(Boolean))];
    const mergedCount = items.filter((item) => item.merged).length;
    const pendingCount = items.length - mergedCount;
    const parts = [`机器人合并请求 ${items.length} 个`];
    if (pendingCount > 0) parts.push(`${pendingCount} 个待评审`);
    if (mergedCount > 0) parts.push(`${mergedCount} 个已合并`);
    const visibleItems = items.slice(0, Bot_Digest_Row_Limit);
    const overflowCount = Math.max(0, items.length - visibleItems.length);
    return {
      eventType: "bot_pr_digest",
      data: {
        count: items.length,
        items: visibleItems,
        overflowCount,
        authors,
        title: `${authors.join("、") || "机器人"} · ${items.length} 个依赖更新`,
        summary: `${parts.join("，")}，已合并成一张卡片`,
        updatedAt: items[0]?.updatedAt
      }
    };
  };

  const Build_Bot_Digest_Note = (botDetails = []) => {
    if (botDetails.length === 0) return "";
    const shownList = botDetails
      .slice(0, Bot_Digest_Title_Limit)
      .map((entry) => `#${entry?.detail?.prId ?? ""} ${Split_Commit_Type(entry?.detail?.title || "").message}`.trim());
    const restCount = botDetails.length - shownList.length;
    return `\n还有 ${botDetails.length} 个机器人合并请求：${shownList.join("、")}${restCount > 0 ? ` 等 ${restCount} 个` : ""}`;
  };

  const Send_Bot_Digest = async (repoConfig, entries = [], signal = null) => {
    if (state.stopping || signal?.aborted || entries.length === 0) return false;
    try {
      const digest = Build_Bot_Digest_Data(entries);
      const eventData = await Attach_Ci_Badge(
        {
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          eventType: digest.eventType,
          data: digest.data
        },
        "",
        signal
      );
      if (state.stopping || signal?.aborted) return false;
      const card = await Render_Event_Safe(repoConfig.key, eventData, signal);
      const note = Build_Bot_Digest_Note(entries);
      const payload = card ? (note ? [card, note] : card) : note.trim();
      if (!payload || signal?.aborted) return false;
      const routeRes = await Route_Event_Safe(repoConfig.key, "pull_request", payload, signal);
      if (routeRes?.ok === false && routeRes.reason !== "switch_off" && routeRes.reason !== "untracked_repo" && routeRes.reason !== "cancelled") {
        await Write_Bot_Queue(repoConfig.key, entries);
        Commit_Claims(entries.map((entry) => entry?.receiptKey));
        return false;
      }
      await Write_Bot_Last_Sent_At(repoConfig.key, Date.now());
      await Write_Bot_Queue(repoConfig.key, []);
      Commit_Claims(entries.map((entry) => entry?.receiptKey));

      return true;
    } catch (err) {
      if (Is_Abort_Error(err) || signal?.aborted) return false;
      Hades?.W?.(`仓库推送机器人合并请求汇总失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
      return false;
    }
  };

  const Flush_Pending_Bot_Digest = async (repoConfig, signal = null) => {
    if (state.stopping || signal?.aborted || !isEventSwitchOn("pull_request")) return false;
    const queued = await Read_Bot_Queue(repoConfig.key);
    if (queued.length === 0) return false;
    const lastSentAt = await Read_Bot_Last_Sent_At(repoConfig.key);
    if (Bot_Digest_Cooldown_Ms > 0 && lastSentAt > 0 && Date.now() - lastSentAt < Bot_Digest_Cooldown_Ms) {
      return false;
    }
    return Send_Bot_Digest(repoConfig, queued, signal);
  };

  const Dispatch_Pull_Events = async (repoConfig, pullChanges = [], signal = null) => {
    if (state.stopping || signal?.aborted || !isEventSwitchOn("pull_request")) return;
    const humanList = [];
    const botList = [];
    for (const pullChange of pullChanges) {
      if (state.stopping || signal?.aborted) return;
      const prReceiptKey = Build_Event_Receipt_Key(repoConfig.key, "pull_request", pullChange?.prId, pullChange?.headSha);
      if (!(await Claim_Event(repoConfig.key, "pull_request", pullChange?.prId, pullChange?.headSha))) continue;
      try {
        const detail = await Fetch_Pull_Request_Detail({
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          prId: pullChange?.prId || "",
          action: pullChange?.action || "opened",
          headSha: pullChange?.headSha || "",
          includeFiles: false,
          Hermes,
          DFC,
          PoseidonSpear,
          Proteus,
          Morpheus,
          Hades,
          signal
        });
        if (state.stopping || signal?.aborted) {
          await Unclaim_Receipts([prReceiptKey]);
          return;
        }
        if (isBot_Pull(detail)) {
          if (isSuppressed_Bot_Sync(pullChange, detail)) {
            continue;
          }
          botList.push({ pullChange, detail, receiptKey: prReceiptKey });
          continue;
        }
        humanList.push({ pullChange, detail, receiptKey: prReceiptKey });
      } catch (err) {
        await Unclaim_Receipts([prReceiptKey]);
        if (Is_Abort_Error(err) || signal?.aborted) return;
        Hades?.W?.(`仓库推送拉取请求事件处理失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
      }
    }
    if (state.stopping || signal?.aborted) return;

    for (const { pullChange, detail, receiptKey } of humanList) {
      if (state.stopping || signal?.aborted) return;
      try {
        let enrichedDetail = detail;
        if (
          detail?.fromApi &&
          (!Array.isArray(detail.files) || detail.files.length === 0) &&
          (detail.changedFiles > 0 || (detail.additions === 0 && detail.deletions === 0))
        ) {
          const pullFiles = await Fetch_Pull_Files({
            provider: repoConfig.provider,
            repoName: repoConfig.repoName,
            url: repoConfig.url,
            prId: pullChange?.prId || detail.prId || "",
            headSha: pullChange?.headSha || "",
            Hermes,
            Morpheus,
            Hades,
            signal
          });
          if (state.stopping || signal?.aborted) {
            await Unclaim_Receipts([receiptKey]);
            return;
          }
          if (pullFiles) {
            const nextChangedFiles = detail.changedFiles > 0 ? detail.changedFiles : pullFiles.changedFiles;
            const nextAdditions = detail.additions > 0 || detail.deletions > 0 ? detail.additions : pullFiles.additions;
            const nextDeletions = detail.additions > 0 || detail.deletions > 0 ? detail.deletions : pullFiles.deletions;
            enrichedDetail = {
              ...detail,
              files: pullFiles.files,
              changedFiles: nextChangedFiles,
              additions: nextAdditions,
              deletions: nextDeletions,
              summary: ""
            };
          }
        }
        const eventData = await Attach_Ci_Badge(
          {
            provider: repoConfig.provider,
            repoName: repoConfig.repoName,
            url: repoConfig.url,
            eventType: "pull_request",
            data: enrichedDetail
          },
          enrichedDetail?.sourceBranch || pullChange?.headSha || "",
          signal
        );
        if (state.stopping || signal?.aborted) {
          await Unclaim_Receipts([receiptKey]);
          return;
        }
        const card = await Render_Event_Safe(repoConfig.key, eventData, signal);
        if (!card || signal?.aborted) {
          await Unclaim_Receipts([receiptKey]);
          continue;
        }
        const routeRes = await Route_Event_Safe(repoConfig.key, "pull_request", card, signal);
        if (routeRes?.ok === false && routeRes.reason !== "switch_off" && routeRes.reason !== "untracked_repo") {
          await Unclaim_Receipts([receiptKey]);
        } else {
          Commit_Claims([receiptKey]);
        }
      } catch (err) {
        await Unclaim_Receipts([receiptKey]);
        if (Is_Abort_Error(err) || signal?.aborted) return;
        Hades?.W?.(`仓库推送拉取请求事件处理失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
      }
    }

    if (state.stopping || signal?.aborted) return;
    const queued = await Read_Bot_Queue(repoConfig.key);
    const mergedBots = Merge_Bot_Entries(queued, botList);
    if (mergedBots.length === 0) {
      return;
    }

    const lastSentAt = await Read_Bot_Last_Sent_At(repoConfig.key);
    const inCooldown = Bot_Digest_Cooldown_Ms > 0 && lastSentAt > 0 && Date.now() - lastSentAt < Bot_Digest_Cooldown_Ms;
    if (inCooldown) {
      await Write_Bot_Queue(repoConfig.key, mergedBots);
      Commit_Claims(botList.map((entry) => entry?.receiptKey));
      return;
    }
    await Send_Bot_Digest(repoConfig, mergedBots, signal);
  };

  const Repo_Label_Of = (repoConfig) => String(repoConfig?.repoName || repoConfig?.key || "未知仓库");

  const Run_Dispatch_Stage = async (repoConfig, stageName, stageFn) => {
    try {
      await stageFn();
    } catch (err) {
      if (Is_Abort_Error(err) || state.stopping) return;
      Hades?.W?.(`仓库推送事件分发失败: ${Repo_Label_Of(repoConfig)} ${stageName} ${err?.message ?? err}`);
    }
  };

  const Dispatch_Changes = async (repoConfig, changes, signal = null) => {
    const tagShaSet = isEventSwitchOn("release") ? new Set(changes.tags.map((item) => item?.sha).filter(Boolean)) : new Set();
    await Run_Dispatch_Stage(repoConfig, "release", () => Dispatch_Tag_Events(repoConfig, changes.tags, signal));
    if (state.stopping || signal?.aborted) return;
    try {
      await Sleep_Ms(Dispatch_Throttle_Ms, signal);
    } catch (err) {
      if (Is_Abort_Error(err) || signal?.aborted) return;
      throw err;
    }
    if (state.stopping || signal?.aborted) return;
    await Run_Dispatch_Stage(repoConfig, "commit", () => Dispatch_Commit_Events(repoConfig, changes.commits, tagShaSet, signal));
    if (state.stopping || signal?.aborted) return;
    try {
      await Sleep_Ms(Dispatch_Throttle_Ms, signal);
    } catch (err) {
      if (Is_Abort_Error(err) || signal?.aborted) return;
      throw err;
    }
    if (state.stopping || signal?.aborted) return;
    await Run_Dispatch_Stage(repoConfig, "pull", () => Dispatch_Pull_Events(repoConfig, changes.pulls, signal));
  };

  const Parse_Snapshot = (raw) => {
    try {
      const parsed = JSON.parse(raw || "");
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  };

  const Persist_Meta = async (repoKey, meta, snapshot = null) => {
    if (snapshot) {
      const previousMarks = Parse_Snapshot(meta.etag)?.releaseMarks;
      const marks = Array.isArray(snapshot.releaseMarks) ? snapshot.releaseMarks : Array.isArray(previousMarks) ? previousMarks : null;
      const persisted = marks ? { ...snapshot, releaseMarks: marks } : snapshot;
      meta.etag = JSON.stringify(persisted);
      meta.lastModified = snapshot.lastModified || meta.lastModified || "";
    }
    runtimeMap.set(repoKey, meta);
    await store.Gn_Runtime_Save({
      repoKey,
      failCount: meta.failCount,
      nextPollAt: meta.nextPollAt,
      lastSuccessAt: meta.lastSuccessAt,
      lastChangeAt: meta.lastChangeAt,
      etag: meta.etag || "",
      lastModified: snapshot?.lastModified || meta.lastModified || ""
    });
  };

  const Poll_Single_Repo = async (repoConfig = {}, options = {}) => {
    const { url = "", repoName = "", key = "" } = repoConfig;
    const { dispatch = true, intervalMs = 0, quiet = false, signal = null } = options;
    const pollSignal = signal ?? state.controller?.signal;
    if (!url || !key || state.stopping || pollSignal?.aborted) return undefined;

    return Run_Repo_Lock(
      key,
      async () => {
        if (state.stopping || pollSignal?.aborted) return undefined;
        let meta = runtimeMap.get(key);
        if (!meta) {
          const row = (await store.Gn_Runtime_Get(key)) || {};
          meta = {
            failCount: Number(row.fail_count) || 0,
            nextPollAt: Number(row.next_poll_at) || 0,
            lastSuccessAt: Number(row.last_success_at) || 0,
            lastChangeAt: Number(row.last_change_at) || 0,
            etag: row.etag || "",
            lastModified: row.last_modified || ""
          };
          runtimeMap.set(key, meta);
        }

        if (meta.nextPollAt && Date.now() < meta.nextPollAt) return undefined;

        try {
          await Sleep_Ms(Math.floor(Math.random() * Poll_Jitter_Max_Ms), pollSignal);
        } catch (err) {
          if (Is_Abort_Error(err) || pollSignal?.aborted) return undefined;
          throw err;
        }
        if (state.stopping || pollSignal?.aborted) return undefined;

        const lastSnapshot = Parse_Snapshot(meta.etag);
        let currentRefs = null;
        try {
          currentRefs = await Probe_Repo_Refs(url, {
            Hermes,
            DFC,
            PoseidonSpear,
            Proteus,
            Morpheus,
            Hades,
            etag: lastSnapshot?.etag || "",
            lastModified: lastSnapshot?.lastModified || "",
            includePulls: repoConfig.pullWatch !== false,
            signal: pollSignal
          });
        } catch (err) {
          if (state.stopping || pollSignal?.aborted) return undefined;
          meta.failCount = (Number(meta.failCount) || 0) + 1;
          meta.nextPollAt = Date.now() + (intervalMs || Resolve_Next_Poll_Interval(meta));
          if (!quiet && (meta.failCount === 1 || meta.failCount % 10 === 0)) {
            Hades?.W?.(`仓库连通性检查没通过: ${repoName} (连续 ${meta.failCount} 次) ${err?.message ?? err}`);
          }
          await Persist_Meta(key, meta, lastSnapshot);
          return undefined;
        }

        meta.failCount = 0;
        meta.lastSuccessAt = Date.now();

        if (currentRefs?.notModified) {
          let nextSnapshot = lastSnapshot;
          if (lastSnapshot) {
            const etagChanged = (currentRefs.etag || "") !== (lastSnapshot.etag || "");
            const modifiedChanged = (currentRefs.lastModified || "") !== (lastSnapshot.lastModified || "");
            if (etagChanged || modifiedChanged) {
              nextSnapshot = {
                ...lastSnapshot,
                etag: currentRefs.etag || lastSnapshot.etag || "",
                lastModified: currentRefs.lastModified || lastSnapshot.lastModified || "",
                capturedAt: Date.now()
              };
            }
          }
          if (dispatch) await Flush_Pending_Bot_Digest({ ...repoConfig, key }, pollSignal);
          meta.nextPollAt = Date.now() + (intervalMs || Resolve_Next_Poll_Interval(meta));
          await Persist_Meta(key, meta, nextSnapshot);
          return undefined;
        }

        const changes = Diff_Snapshot(lastSnapshot, currentRefs);
        if (changes.isInitial || !changes.hasChanges) {
          if (!changes.isInitial && dispatch) await Flush_Pending_Bot_Digest({ ...repoConfig, key }, pollSignal);
          meta.nextPollAt = Date.now() + (intervalMs || Resolve_Next_Poll_Interval(meta));
          await Persist_Meta(key, meta, Serialize_Snapshot(currentRefs));
          return undefined;
        }

        meta.lastChangeAt = Date.now();
        meta.nextPollAt = Date.now() + (intervalMs || Interval_Active_Ms);
        await Persist_Meta(key, meta, Serialize_Snapshot(currentRefs));

        if (dispatch) {
          const repoPlain = { ...repoConfig, key };
          state.activeDeliveries.set(key, { repoConfig: repoPlain, changes });
          if (state.stopping || pollSignal?.aborted) return undefined;
          try {
            await Dispatch_Changes(repoPlain, changes, pollSignal);
          } catch (err) {
            if (Is_Abort_Error(err) || pollSignal?.aborted) return undefined;
            Hades?.E?.(`仓库推送事件分发失败: ${repoName} ${err?.message ?? err}:`, err);
          }
          if (state.stopping || pollSignal?.aborted) return undefined;
          if (state.activeDeliveries.get(key)?.changes === changes) state.activeDeliveries.delete(key);
        }

        return changes;
      },
      { instant: true, signal: pollSignal }
    );
  };

  const Resolve_Self_Repos = () => {
    const config = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
    const branch = config.RepoBranch || DFC?.RepoBranch || "main";
    const targetIds = MiaoPluginMBT?.InstallMode?.() === 2 ? [1] : Self_Repo_Id_List;
    const list = [];
    for (const id of targetIds) {
      const rawUrl = Nomos?.getRepoUrl?.(id, config);
      if (!rawUrl) continue;
      const parsed = Normalize_Url(rawUrl, { yzPath: resolvedYzPath });
      if (!parsed.ok) continue;
      list.push({
        id,
        key: `${Self_Repo_Key_Prefix}${String(parsed.repoName || "").toLowerCase()}`,
        url: parsed.url,
        repoName: parsed.repoName,
        provider: parsed.provider,
        pullWatch: false,
        branch
      });
    }
    return list;
  };

  const isTargetBranchChange = (changes, branch) => {
    if (!changes) return false;
    const commitList = Array.isArray(changes.commits) ? changes.commits : [];
    const tagList = Array.isArray(changes.tags) ? changes.tags : [];
    return commitList.some((item) => item?.branch === branch) || tagList.length > 0;
  };

  const Trigger_Self_Update = async () => {
    if (typeof TriggerSelfUpdate !== "function") return;
    try {
      const claimed = typeof store?.Gn_Claim === "function"
        ? await store.Gn_Claim(Self_Update_Receipt_Key, {
            repoKey: "self",
            eventKind: "self_update",
            eventId: String(Date.now()),
            ttlMs: Self_Update_Cooldown_Ms
          })
        : true;
      if (!claimed) return;
      await TriggerSelfUpdate();
    } catch (err) {
      Report_To_DocHub("仓库推送唤起更新流程", err);
    }
  };

  const Poll_Self_Repos = async (signal = null) => {
    const repos = Resolve_Self_Repos();
    if (repos.length === 0 || signal?.aborted) return;
    try {
      const results = await Run_Concurrent_Pool(repos, Concurrency_Limit, (repo) => Poll_Single_Repo(repo, { dispatch: false, intervalMs: Interval_Active_Ms, quiet: true, signal }), signal);
      if (signal?.aborted) return;
      const hit = repos.some((repo, index) => {
        const entry = results[index];
        const changes = entry?.status === "fulfilled" ? entry.value : null;
        if (entry?.status === "rejected") Report_To_DocHub(`仓库推送自仓库巡检 ${repo.repoName}`, entry.reason, `仓库: ${repo.repoName}`);
        return isTargetBranchChange(changes, repo.branch);
      });
      if (hit) void Trigger_Self_Update().catch(() => {});
    } catch (err) {
      if (Is_Abort_Error(err) || signal?.aborted) return;
      Report_To_DocHub("仓库推送自仓库巡检", err);
    }
  };

  const Plan_Poll_Round = async (repos = []) => {
    const metaByKey = new Map();
    if (typeof store.Gn_Runtime_All === "function") {
      const runtimeRows = await store.Gn_Runtime_All().catch(() => []);
      for (const row of runtimeRows || []) {
        const key = String(row?.repo_key ?? "");
        if (!key || key.startsWith("host:")) continue;
        metaByKey.set(key, row);
      }
    } else {
      for (const repo of repos) {
        metaByKey.set(repo.key, await store.Gn_Runtime_Get(repo.key));
      }
    }
    let pollList = repos.slice();
    if (state.coldStart) {
      state.coldStart = false;
      const deferred = [];
      for (const repo of pollList) {
        if (metaByKey.get(repo.key)) continue;
        deferred.push(repo);
        await store.Gn_Runtime_Save({ repoKey: repo.key, nextPollAt: Date.now() + Math.floor(Math.random() * Cold_Start_Jitter_Max_Ms) });
      }
      if (deferred.length > 0) pollList = pollList.filter((repo) => !deferred.includes(repo));
    }
    pollList = pollList.slice().sort((a, b) => (Number(metaByKey.get(a.key)?.next_poll_at) || 0) - (Number(metaByKey.get(b.key)?.next_poll_at) || 0));
    return pollList;
  };

  const Poll_All_Repos = async () => {
    if (state.stopping) return;
    if (state.busy) return;
    state.busy = true;
    const task = (async () => {
      let bodyPromise = null;
      try {
        const runPollBody = async (taskCtx = null) => {
          const sources = [taskCtx?.signal, state.controller?.signal].filter(Boolean);
          const pollSignal = sources.length > 1 && typeof AbortSignal.any === "function" ? AbortSignal.any(sources) : sources[0] ?? null;
          const body = (async () => {
            Throw_If_Aborted(pollSignal);
            if (state.stopping) return;
            const list = router.ListTargets();
            const repos = Array.isArray(list?.repos) ? list.repos.filter((repo) => repo?.key && repo?.url) : [];
            const pollList = await Plan_Poll_Round(repos);
            Throw_If_Aborted(pollSignal);
            if (pollList.length > 0 && !state.stopping && !pollSignal?.aborted) {
              await Run_Concurrent_Pool(pollList, Concurrency_Limit, (repo) => Poll_Single_Repo(repo, { signal: pollSignal }), pollSignal);
            }
            if (!state.stopping && !pollSignal?.aborted) {
              await Poll_Self_Repos(pollSignal);
            }
          })();
          bodyPromise = body;
          state.pollBodyPromise = body;
          try {
            return await body;
          } finally {
            if (state.pollBodyPromise === body) state.pollBodyPromise = null;
          }
        };
        const schedulePoll = Cerberus?.getInstance?.()?.schedule;
        if (typeof schedulePoll === "function") {
          await schedulePoll(
            {
              channel: "periodic_bg",
              priority: "P3",
              orderingKey: "gitnotice:poll",
              kind: "gitnotice_poll",
              signal: state.controller?.signal
            },
            runPollBody
          );
        } else {
          await runPollBody();
        }
      } catch (err) {
        if (err?.code === "E_Safepoint_Paused" || err?.code === "ABORT_ERR" || err?.name === "AbortError" || Is_Abort_Error(err)) return;
        const advice = Diagnose_Advice("仓库推送巡检", err);
        Hades?.E?.(`仓库推送巡检失败${advice ? `，可尝试 ${advice}` : ""}:`, err);
      } finally {
        try {
          if (bodyPromise) await bodyPromise.catch(() => {});
        } finally {
          state.busy = false;
          if (state.pollPromise === task) state.pollPromise = null;
        }
      }
    })();
    state.pollPromise = task;
    return task;
  };

  const Tick_Handler = () => {
    void Poll_All_Repos().catch(() => {});
  };

  const Mount_Timer = () => {
    if (state.timer) clearInterval(state.timer);
    state.timer = setInterval(Tick_Handler, Tick_Interval_Default_Ms);
    state.timer.unref?.();
  };

  const Register_Runtime = () => {
    if (state.regId) Hestia?.unregister?.(state.regId);
    state.regId = `GitNotice:${state.gen}:${Date.now()}`;
    Hestia?.registerStrong?.("GitNotice", state.regId, GitNoticeSource, () => {
      return dispose();
    });
  };

  const Retire_Legacy_Config = (configPath = "") => {
    if (!configPath || !fsSync.existsSync(configPath)) return "";
    const retiredPath = configPath + ".merged-" + Date.now();
    try {
      fsSync.renameSync(configPath, retiredPath);

      return retiredPath;
    } catch (err) {

      return "";
    }
  };

  const Migrate_Legacy_Config = () =>
    Run_Config_Lock(async () => {
      try {
        const guard = await store.Meta_Get("gitnotice", "gitnotice_migrated");
        if (guard === "1") {
          Retire_Legacy_Config(router.ConfigFile);
          return;
        }
        if (fsSync.existsSync(router.ConfigFile)) {
          const parsed = JSON.parse(await fs.readFile(router.ConfigFile, "utf-8"));
          for (const [key, item] of Object.entries(parsed?.repos || {})) {
            await store.Gn_Repo_Save({
              repo_key: key,
              url: item?.url || "",
              repo_name: item?.repoName || "",
              provider: item?.provider || "generic",
              alias: item?.alias || "",
              notify_master: item?.notifyMaster === "default" ? "default" : item?.notifyMaster ? "1" : "0",
              pull_watch: item?.pullWatch === false ? 0 : 1,
              created_at: Number(item?.updatedAt) || Date.now()
            });
            for (const group of item?.groups || []) await store.Gn_Sub_Add(key, String(group));
          }
          await store.Meta_Set("gitnotice", "master_notify", parsed?.masterNotify === false ? "0" : "1");
          await store.Meta_Set("gitnotice", "auto_check", parsed?.autoCheck === false ? "0" : "1");
        }
        await store.Meta_Set("gitnotice", "gitnotice_migrated", "1");

        Retire_Legacy_Config(router.ConfigFile);
      } catch (err) {
        Hades?.W?.("仓库推送配置迁移失败，下次启动重试: " + (err?.message ?? err));
      }
    });

  const Take_Parked = async () => {
    const Handover = Handover_Of();
    const items = Handover?.take?.("gitnotice") ?? [];
    for (const item of items) {
      if (!state.running || state.stopping) return;
      const payload = item?.payload || {};
      if (payload.task === "repo_changes" && payload.changes) {
        const repoConfig = { ...(payload.repo || {}), key: item.key };
        await Run_Repo_Lock(item.key, async () => {
          if (!state.running || state.stopping || state.controller?.signal.aborted) return;
          await Dispatch_Changes(repoConfig, payload.changes, state.controller?.signal);
        });
      } else if (payload.task === "poll_round") {
        void Poll_All_Repos().catch(() => {});
      }
    }
  };

  const start = async () => {
    if (state.running) return GitNoticeSource;
    if (state.stopping) return GitNoticeSource;
    if (state.starting) return state.starting;

    const attempt = (async () => {
      const staleInstance = globalThis[GitNotice_Server_Symbol];
      if (staleInstance && staleInstance !== GitNoticeSource && typeof staleInstance.stop === "function") {
        try {
          const stopped = await staleInstance.stop();
          if (stopped === false) return GitNoticeSource;
        } catch (err) {
          Hades?.D?.(`仓库推送旧实例回收失败: ${err?.message ?? err}`);
          return GitNoticeSource;
        }
        if (globalThis[GitNotice_Server_Symbol] === staleInstance) delete globalThis[GitNotice_Server_Symbol];
      }

      const acquired = await instanceLock.Acquire();
      if (!acquired.ok) {

        return GitNoticeSource;
      }

      let storeOpened = false;
      try {
        await store.Open();
        storeOpened = true;
        await Attach_Quota_Store(store);
        await Migrate_Legacy_Config();
        await router.LoadConfig();

        state.gen = typeof Moirai?.currentGen === "number" ? Moirai.currentGen : state.gen;
        repoLock?.syncGen?.(state.gen);
        configLock?.syncGen?.(state.gen);

        state.controller = new AbortController();
        state.running = true;
        Mount_Timer();
        Register_Runtime();
        globalThis[GitNotice_Server_Symbol] = GitNoticeSource;
        setImmediate(() => {
          void Take_Parked().catch(() => {});
        });
      } catch (err) {
        if (storeOpened && ownsStore) {
          try {
            await store.Close();
          } catch {}
        }
        await instanceLock.Release();
        throw err;
      }
      return GitNoticeSource;
    })();
    state.starting = attempt;
    try {
      return await attempt;
    } finally {
      if (state.starting === attempt) state.starting = null;
    }
  };

  const stop = () => {
    if (state.stopPromise) return state.stopPromise;
    state.stopping = true;
    const attempt = (async () => {
      const starting = state.starting;
      if (starting) {
        try {
          await starting;
        } catch (err) {
          Hades?.D?.(`仓库推送启动未完成: ${err?.message ?? err}`);
          return false;
        }
      }
      if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
      }
      state.running = false;

      const Handover = Handover_Of();
      if (Handover?.isParking?.()) {
        for (const [repoKey, entry] of [...state.activeDeliveries.entries()]) {
          try {
            Handover.park("gitnotice", repoKey, { task: "repo_changes", repo: entry.repoConfig, changes: entry.changes, savedAt: Date.now() }, { ttlMs: Handover_TTL_Ms });
          } catch {}
        }
        if (state.busy || state.pollBodyPromise) {
          try {
            Handover.park("gitnotice", "poll", { task: "poll_round", savedAt: Date.now() }, { ttlMs: Handover_TTL_Ms });
          } catch {}
        }
        if (inflightClaimKeys.size > 0) await Unclaim_Receipts([...inflightClaimKeys]);
      }

      state.controller?.abort(Create_Abort_Error("仓库推送停止", "GitNotice_Stop"));
      if (state.pollPromise) {
        await state.pollPromise.catch(() => {});
      }
      if (state.pollBodyPromise) {
        await state.pollBodyPromise.catch(() => {});
      }
      state.activeDeliveries.clear();

      if (state.regId) {
        Hestia?.unregister?.(state.regId);
        state.regId = "";
      }

      if (globalThis[GitNotice_Server_Symbol] === GitNoticeSource) {
        delete globalThis[GitNotice_Server_Symbol];
      }

      await instanceLock.Release();
      state.controller = null;
      return true;
    })();
    state.stopPromise = attempt;
    attempt
      .then(
        () => {
          if (state.stopPromise === attempt) {
            state.stopPromise = null;
            state.stopping = false;
          }
        },
        () => {
          if (state.stopPromise === attempt) {
            state.stopPromise = null;
            state.stopping = false;
          }
        }
      )
      .catch(() => {});
    return attempt;
  };

  const syncGen = (newGen) => {
    const targetGen =
      typeof newGen === "number" ? newGen : typeof Moirai?.currentGen === "number" ? Moirai.currentGen : state.gen;
    if (targetGen === state.gen) return false;

    state.gen = targetGen;
    repoLock?.syncGen?.(targetGen);
    configLock?.syncGen?.(targetGen);

    if (state.timer) {
      Mount_Timer();
    }
    if (state.running) {
      Register_Runtime();
    }
    return true;
  };

  const dispose = () => {
    if (!state.disposed) {
      state.disposed = true;
      cachedAgent?.dispose?.();
      cachedAgent = null;
      l3CooldownMap.clear();
    }
    return stop();
  };
  const terminate = dispose;

  let cachedAgent = null;
  let cachedAgentVersion = null;
  const l3CooldownMap = new Map();

  const Current_Agent_Version = () => {
    const snap = HotModule?.snapshot?.()?.agents;
    if (!snap) return null;
    return `${snap.gen ?? 0}:${snap.moiraiGen ?? 0}:${snap.reloadSeq ?? 0}:${snap.path ?? ""}`;
  };

  const Resolve_Agent = async () => {
    if (typeof AgentSource === "function") {
      try {
        return await AgentSource();
      } catch {
        return null;
      }
    }
    if (!HotModule?.load) return null;
    const version = Current_Agent_Version();
    if (cachedAgent && version && version === cachedAgentVersion) return cachedAgent;
    try {
      const mod = await HotModule.load("agents");
      const factory = mod?.Agent ?? mod?.default?.Agent;
      if (typeof factory !== "function") {
        cachedAgent = null;
        cachedAgentVersion = null;
        return null;
      }
      cachedAgent?.dispose?.();
      cachedAgent = factory({ Ananke, Hermes, Cerberus, getCore: () => MiaoPluginMBT });
      cachedAgentVersion = Current_Agent_Version() || version;
      return cachedAgent;
    } catch {
      cachedAgent = null;
      cachedAgentVersion = null;
      return null;
    }
  };

  const Resolve_GitNotice_L3 = async (e) => {
    const rawMsg = String(e?.msg ?? "").trim();
    if (!GitNotice_Natural_Domain_Reg.test(rawMsg)) return false;
    const body = rawMsg.slice(Command_Prefix.length).trim();
    if (body.length < 3) return false;

    const agent = await Resolve_Agent();
    if (!agent?.classifyIntent) return false;

    const cooldownKey = `${e?.group_id ?? "private"}:${e?.user_id ?? "anon"}`;
    const now = Date.now();
    const expireAt = l3CooldownMap.get(cooldownKey) ?? 0;
    if (expireAt > now) return false;
    l3CooldownMap.set(cooldownKey, now + GitNotice_L3_Cooldown_Ms);

    const res = await agent.classifyIntent(GitNotice_Intent_Spec, rawMsg, {
      confidenceThreshold: GitNotice_L3_Min_Confidence,
      logger: Hades,
      context: { yzPath: resolvedYzPath }
    });
    if (!res?.ok || !res.data || res.data.intent === "none") return false;

    return dispatcher.DispatchIntent(e, res.data);
  };

  const Dispatch = async (e) => {
    const routed = await dispatcher.RouteCommand(e);
    if (routed) return true;
    return Resolve_GitNotice_L3(e);
  };

  class Controller extends plugin {
    constructor() {
      super({
        name: "『咕咕牛』仓库推送",
        event: "message",
        priority: 42,
        rule: GitNotice_Rule_List
      });
    }

    async Route(e) {
      const explicitCommand = GitNotice_Explicit_Command_Reg.test(String(e?.msg ?? "").trim());
      const runtime = GitNotice_Server_Ref();
      if (!runtime) {
        if (!explicitCommand) return false;
        await Pheme?.quote?.(
          e,
          "仓库推送还没装好。先发 #下载咕咕牛，装完再发一次订阅指令。"
        );
        return true;
      }

      try {
        const routed = await runtime.Dispatch(e);
        if (!routed) {
          if (!explicitCommand) return false;
          await Pheme?.quote?.(
            e,
            "没认出这条指令。可用 #咕咕牛订阅<仓库>、#咕咕牛退订<仓库>、#咕咕牛推送列表"
          );
        }
      } catch (err) {
        if (!explicitCommand) {
          Hades?.W?.(`仓库推送自然语言路由异常: ${err?.message ?? err}`);
          return false;
        }
        if (DocHub?.report) {
          try {
            const reportRes = await DocHub.report(e, "仓库推送指令", err, "", Hades);
            if (!reportRes?.ok) Hades?.E?.("仓库推送指令处理失败:", err);
          } catch (reportErr) {
            Hades?.E?.("仓库推送指令处理失败:", err);
            Hades?.W?.(`错误诊断汇报异常: ${reportErr?.message ?? reportErr}`);
          }
        } else {
          Hades?.E?.("仓库推送指令处理失败:", err);
        }
        await Pheme?.quote?.(e, "没处理成功，稍后再试；一直不行就看下后台日志");
      }

      return true;
    }
  }

  const GitNoticeSource = {
    start,
    stop,
    dispose,
    terminate,
    syncGen,
    Dispatch,
    Poll_All_Repos,
    Poll_Single_Repo,
    Poll_Self_Repos,
    Resolve_Self_Repos,
    Trigger_Self_Update,
    Run_Concurrent_Pool,
    repoLock,
    configLock,
    instanceLock,
    runtimeMap,
    store,
    Plan_Poll_Round,
    Migrate_Legacy_Config,
    PluginClass: Controller,
    rules: GitNotice_Rule_List,
    router,
    presenter,
    dispatcher
  };

  return GitNoticeSource;
}

export default { GitNotice };
