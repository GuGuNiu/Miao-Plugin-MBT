import { Probe_Repo_Refs, Diff_Snapshot, Serialize_Snapshot } from "./GitSentinel.js";
import { Fetch_Release_Detail, Fetch_Commit_Detail, Fetch_Pull_Request_Detail } from "./ContentFetcher.js";
import { Fetch_Ci_Badge } from "./StatusBadge.js";
import { NoticeRouter } from "./NoticeRouter.js";
import { Render_Event_Card, Render_Help_Panel, Render_Event_Switch_Panel, Render_Target_Board_Panel } from "./NoticePresenter.js";
import { CommandDispatcher, Command_Prefix, Command_Rule_Table, Standalone_Command_Word_List } from "./CommandDispatcher.js";
import { GitNotice_Intent_Spec } from "./IntentSpec.js";
import path from "node:path";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import { CowStore } from "../infra/CowStore.js";
import { Attach_Store as Attach_Quota_Store } from "./QuotaLedger.js";
import { InstanceLock } from "./InstanceLock.js";
import { Resolve_Hades } from "../infra/Hades.js";

const Tick_Interval_Default_Ms = 60000;
const Interval_Active_Ms = 3 * 60 * 1000;
const Interval_Standard_Ms = 5 * 60 * 1000;
const Interval_Cold_Ms = 20 * 60 * 1000;
const Max_Backoff_Ms = 60 * 60 * 1000;
const Active_Window_Ms = 24 * 60 * 60 * 1000;
const Cold_Window_Ms = 7 * 24 * 60 * 60 * 1000;
const Concurrency_Limit = 3;
const Poll_Jitter_Max_Ms = 300;
const Tag_Merge_Limit = 3;
const Cold_Start_Jitter_Max_Ms = 120000;
const Dispatch_Throttle_Ms = 500;
const Config_Lock_Ttl_Ms = 5000;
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
  `^${Command_Prefix}\\s*.*(?:订阅|监听|退订|推送|事件|仓库|github|gitee|commit|release|build|workflow|pr|issue).*$`,
  "i"
);
const GitNotice_L3_Min_Confidence = 0.78;
const GitNotice_L3_Cooldown_Ms = 5000;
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

async function Run_Concurrent_Pool(items = [], limit = Concurrency_Limit, taskFn = async () => {}) {
  const queue = Array.from(items);
  const results = new Array(queue.length);
  const executing = new Set();
  const runOne = async (item, index) => {
    try {
      const value = await taskFn(item);
      results[index] = { status: "fulfilled", value };
    } catch (reason) {
      results[index] = { status: "rejected", reason };
    }
  };

  for (let index = 0; index < queue.length; index += 1) {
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

const Sleep_Ms = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
    Proteus = null
  } = ctx;

  const Hades = Resolve_Hades(ctx);
  const resolvedOpsPath = opsPath || MiaoPluginMBT?.Paths?.OpsPath || "";
  const resolvedYzPath = yzPath || MiaoPluginMBT?.Paths?.YzPath || "";

  const runtimeMap = new Map();

  const storeConfig = MiaoPluginMBT?.MBTConfig ?? DFC ?? {};
  const storeDir = String(storeConfig.CowStore_Dir || MiaoPluginMBT?.Paths?.ComResPath || path.join(resolvedYzPath, "resources", "CowCoos", "CowCoo"));
  const store = CowStore({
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
    timer: null,
    busy: false,
    gen: typeof Moirai?.currentGen === "number" ? Moirai.currentGen : 0,
    regId: "",
    coldStart: true,
    controller: null
  };

  const router = NoticeRouter({
    opsPath: resolvedOpsPath,
    yzPath: resolvedYzPath,
    MasterMsg,
    Hades,
    common,
    store
  });

  const presenter = {
    Render_Event_Card: (eventData) =>
      Render_Event_Card(eventData, {
        Morpheus,
        Hades,
        segment,
        resourcesRoot: resolvedOpsPath || process.cwd()
      }),
    Render_Help_Panel: () =>
      Render_Help_Panel({
        Morpheus,
        Hades,
        width: 920,
        checkInterval: router.Interval_Minutes(),
        version: MiaoPluginMBT?.Version ? `v${MiaoPluginMBT.Version}` : ""
      }),
    Render_Event_Switch_Panel: () =>
      Render_Event_Switch_Panel({
        Morpheus,
        Hades,
        width: 660,
        checkInterval: router.Interval_Minutes(),
        switches: router.ListTargets().eventSwitches ?? {},
        version: MiaoPluginMBT?.Version ? `v${MiaoPluginMBT.Version}` : ""
      }),
    Render_Target_Board_Panel: (renderOptions = {}) =>
      Render_Target_Board_Panel({
        Morpheus,
        Hades,
        targetBoard: router.ListTargets(),
        checkInterval: router.Interval_Minutes(),
        runtimeMap,
        version: MiaoPluginMBT?.Version ? `v${MiaoPluginMBT.Version}` : "",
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
      if (err?.name === "MetisError") {
        Hades?.D?.("仓库推送本轮跳过: 上一轮巡检仍在执行中");
        return undefined;
      }
      throw err;
    }
  };

  const Run_Config_Lock = async (taskFn) => {
    if (!configLock) return taskFn();
    try {
      return await configLock.run(taskFn, { id: "config", ttl: Config_Lock_Ttl_Ms });
    } catch (err) {
      if (err?.name === "MetisError") {
        Hades?.D?.("仓库推送配置写入正在排队，本轮跳过");
        return undefined;
      }
      throw err;
    }
  };

  const Claim_Event = async (repoKey, eventType, refName, sha) => {
    const receiptKey = `${repoKey}|${eventType}|${refName || "none"}|${sha || "none"}`;
    return store.Gn_Claim(receiptKey, { repoKey, eventKind: eventType, eventId: sha || refName || "none" });
  };

  const Claim_Sha_Event = async (repoKey, sha) => {
    const receiptKey = `${repoKey}|sha|${sha || "none"}`;
    return store.Gn_Claim(receiptKey, { repoKey, eventKind: "sha", eventId: sha || "none" });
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

  const Attach_Ci_Badge = async (eventData = {}, branchOrRef = "") => {
    if (!isEventSwitchOn("ci")) return eventData;
    if (!Ci_Badge_Provider_List.includes(eventData.provider)) return eventData;
    try {
      const badge = await Fetch_Ci_Badge({
        provider: eventData.provider,
        repoName: eventData.repoName,
        url: eventData.url,
        branch: branchOrRef,
        ref: branchOrRef,
        Hermes,
        Hades
      });
      if (!badge) return eventData;
      return { ...eventData, data: { ...(eventData.data || {}), ciBadge: badge } };
    } catch {
      return eventData;
    }
  };

  const Build_Plain_Notice = (eventData = {}) => {
    const data = eventData.data || {};
    const title = data.title || data.tag || "";
    const summary = data.content || data.summary || data.body || "";
    const lines = [title, summary].map((item) => String(item || "").trim()).filter(Boolean);
    return lines.join("\n");
  };

  const Render_Event_Safe = async (repoKey, eventData) => {
    try {
      return await presenter.Render_Event_Card(eventData);
    } catch (err) {
      Hades?.W?.(`画报渲染失败: ${repoKey} ${err?.message ?? err}`);
    }
    const plainText = Build_Plain_Notice(eventData);
    if (!plainText) return null;
    return typeof segment?.text === "function" ? segment.text(plainText) : plainText;
  };

  const Route_Event_Safe = async (repoKey, eventType, payload) => {
    try {
      return await router.RouteEvent(repoKey, eventType, payload);
    } catch (err) {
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
    return `\n本轮还有版本发布: ${shownList.join("、")}${suffix}`;
  };

  const Dispatch_Tag_Events = async (repoConfig, tagChanges = []) => {
    if (state.stopping || !isEventSwitchOn("release")) return;
    const claimedTags = [];
    for (const item of tagChanges) {
      if (state.stopping) return;
      if (item?.tag && (await Claim_Event(repoConfig.key, "release", item.tag, item.sha))) {
        await Claim_Sha_Event(repoConfig.key, item.sha);
        claimedTags.push(item);
      }
    }
    if (claimedTags.length === 0 || state.stopping) return;

    const primary = claimedTags[0];
    const detail = await Fetch_Release_Detail({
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
      Hades
    });
    if (state.stopping) return;
    const eventData = await Attach_Ci_Badge(
      {
        provider: repoConfig.provider,
        repoName: repoConfig.repoName,
        url: repoConfig.url,
        eventType: "release",
        data: detail
      },
      primary.tag
    );

    if (state.stopping) return;
    const card = await Render_Event_Safe(repoConfig.key, eventData);
    if (!card || state.stopping) return;

    const note = Build_Tag_Note(claimedTags.slice(1));
    await Route_Event_Safe(repoConfig.key, "release", note ? [card, note] : card);
  };

  const Dispatch_Commit_Events = async (repoConfig, commitChanges = [], tagShaSet = new Set()) => {
    if (state.stopping || !isEventSwitchOn("commit")) return;
    for (const commitChange of commitChanges) {
      if (state.stopping) return;
      if (commitChange?.newSha && tagShaSet.has(commitChange.newSha)) continue;
      if (!(await Claim_Event(repoConfig.key, "commit", "", commitChange?.newSha))) continue;
      if (!(await Claim_Sha_Event(repoConfig.key, commitChange?.newSha))) continue;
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
          Hades
        });
        if (state.stopping) return;
        const eventData = await Attach_Ci_Badge(
          {
            provider: repoConfig.provider,
            repoName: repoConfig.repoName,
            url: repoConfig.url,
            eventType: "commit",
            data: detail
          },
          commitChange?.branch || commitChange?.newSha || ""
        );

        if (state.stopping) return;
        const card = await Render_Event_Safe(repoConfig.key, eventData);
        if (!card || state.stopping) continue;
        await Route_Event_Safe(repoConfig.key, "commit", card);
      } catch (err) {
        Hades?.W?.(`仓库推送提交事件处理失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
      }
    }
  };

  const Dispatch_Pull_Events = async (repoConfig, pullChanges = []) => {
    if (state.stopping || !isEventSwitchOn("pull_request")) return;
    for (const pullChange of pullChanges) {
      if (state.stopping) return;
      if (!(await Claim_Event(repoConfig.key, "pull_request", pullChange?.prId, pullChange?.headSha))) continue;
      try {
        const detail = await Fetch_Pull_Request_Detail({
          provider: repoConfig.provider,
          repoName: repoConfig.repoName,
          url: repoConfig.url,
          prId: pullChange?.prId || "",
          action: pullChange?.action || "opened",
          headSha: pullChange?.headSha || "",
          Hermes,
          DFC,
          PoseidonSpear,
          Proteus,
          Morpheus,
          Hades
        });
        if (state.stopping) return;
        const eventData = await Attach_Ci_Badge(
          {
            provider: repoConfig.provider,
            repoName: repoConfig.repoName,
            url: repoConfig.url,
            eventType: "pull_request",
            data: detail
          },
          detail?.sourceBranch || pullChange?.headSha || ""
        );

        if (state.stopping) return;
        const card = await Render_Event_Safe(repoConfig.key, eventData);
        if (!card || state.stopping) continue;
        await Route_Event_Safe(repoConfig.key, "pull_request", card);
      } catch (err) {
        Hades?.W?.(`仓库推送拉取请求事件处理失败: ${Repo_Label_Of(repoConfig)} ${err?.message ?? err}`);
      }
    }
  };

  const Repo_Label_Of = (repoConfig) => String(repoConfig?.repoName || repoConfig?.key || "未知仓库");

  const Run_Dispatch_Stage = async (repoConfig, stageName, stageFn) => {
    try {
      await stageFn();
    } catch (err) {
      Hades?.W?.(`仓库推送事件分发失败: ${Repo_Label_Of(repoConfig)} ${stageName} ${err?.message ?? err}`);
    }
  };

  const Dispatch_Changes = async (repoConfig, changes) => {
    const tagShaSet = new Set(changes.tags.map((item) => item?.sha).filter(Boolean));
    await Run_Dispatch_Stage(repoConfig, "release", () => Dispatch_Tag_Events(repoConfig, changes.tags));
    if (state.stopping) return;
    await Sleep_Ms(Dispatch_Throttle_Ms);
    if (state.stopping) return;
    await Run_Dispatch_Stage(repoConfig, "commit", () => Dispatch_Commit_Events(repoConfig, changes.commits, tagShaSet));
    if (state.stopping) return;
    await Sleep_Ms(Dispatch_Throttle_Ms);
    if (state.stopping) return;
    await Run_Dispatch_Stage(repoConfig, "pull", () => Dispatch_Pull_Events(repoConfig, changes.pulls));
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
      meta.etag = JSON.stringify(snapshot);
      meta.lastModified = snapshot.lastModified || meta.lastModified || "";
    }
    runtimeMap.set(repoKey, meta);
    await store.Gn_Runtime_Save({
      repoKey,
      failCount: meta.failCount,
      nextPollAt: meta.nextPollAt,
      lastSuccessAt: meta.lastSuccessAt,
      lastChangeAt: meta.lastChangeAt,
      etag: snapshot ? JSON.stringify(snapshot) : meta.etag || "",
      lastModified: snapshot?.lastModified || meta.lastModified || ""
    });
  };

  const Poll_Single_Repo = async (repoConfig = {}) => {
    const { url = "", repoName = "", key = "" } = repoConfig;
    if (!url || !key || state.stopping || state.controller?.signal.aborted) return undefined;

    return Run_Repo_Lock(
      key,
      async () => {
        if (state.stopping || state.controller?.signal.aborted) return undefined;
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

        await Sleep_Ms(Math.floor(Math.random() * Poll_Jitter_Max_Ms));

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
            signal: state.controller?.signal
          });
        } catch (err) {
          if (state.stopping || state.controller?.signal.aborted) return undefined;
          meta.failCount = (Number(meta.failCount) || 0) + 1;
          meta.nextPollAt = Date.now() + Resolve_Next_Poll_Interval(meta);
          if (meta.failCount === 1 || meta.failCount % 10 === 0) {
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
          meta.nextPollAt = Date.now() + Resolve_Next_Poll_Interval(meta);
          await Persist_Meta(key, meta, nextSnapshot);
          return undefined;
        }

        const changes = Diff_Snapshot(lastSnapshot, currentRefs);
        if (changes.isInitial || !changes.hasChanges) {
          meta.nextPollAt = Date.now() + Resolve_Next_Poll_Interval(meta);
          await Persist_Meta(key, meta, Serialize_Snapshot(currentRefs));
          return undefined;
        }

        meta.lastChangeAt = Date.now();
        meta.nextPollAt = Date.now() + Interval_Active_Ms;
        await Persist_Meta(key, meta, Serialize_Snapshot(currentRefs));

        try {
          await Dispatch_Changes({ ...repoConfig, key }, changes);
        } catch (err) {
          const advice = Diagnose_Advice(`仓库推送事件分发 ${repoName}`, err, `仓库: ${repoName}`);
          Hades?.E?.(`仓库推送事件分发失败: ${repoName}${advice ? `，可尝试 ${advice}` : ""}:`, err);
        }

        return undefined;
      },
      { instant: true }
    );
  };

  const Plan_Poll_Round = async (repos = []) => {
    const metaByKey = new Map();
    for (const repo of repos) {
      metaByKey.set(repo.key, await store.Gn_Runtime_Get(repo.key));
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
    if (state.busy) {
      Hades?.D?.("上一轮巡检仍在执行中，跳过本轮");
      return;
    }
    state.busy = true;
    const task = (async () => {
      try {
        const list = router.ListTargets();
        const repos = Array.isArray(list?.repos) ? list.repos.filter((repo) => repo?.key && repo?.url) : [];
        const pollList = await Plan_Poll_Round(repos);
        if (pollList.length > 0 && !state.stopping) {
          await Run_Concurrent_Pool(pollList, Concurrency_Limit, Poll_Single_Repo);
        }
      } catch (err) {
        const advice = Diagnose_Advice("仓库推送巡检", err);
        Hades?.E?.(`仓库推送巡检失败${advice ? `，可尝试 ${advice}` : ""}:`, err);
      } finally {
        state.busy = false;
        if (state.pollPromise === task) state.pollPromise = null;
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
      Hades?.O?.("仓库推送旧配置文件已退役: " + retiredPath);
      return retiredPath;
    } catch (err) {
      Hades?.W?.("仓库推送旧配置退役失败: " + (err?.message ?? err));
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
        Hades?.O?.("仓库推送配置已迁入共用库");
        Retire_Legacy_Config(router.ConfigFile);
      } catch (err) {
        Hades?.W?.("仓库推送配置迁移失败，下次启动重试: " + (err?.message ?? err));
      }
    });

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
        Hades?.D?.("仓库推送未启动: 本机已有进程持有巡检锁");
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
      } catch (err) {
        if (storeOpened) {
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
    const wasRunning = state.running;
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

      state.controller?.abort("GitNotice_Stop");
      if (state.pollPromise) {
        await state.pollPromise.catch(() => {});
      }

      if (state.regId) {
        Hestia?.unregister?.(state.regId);
        state.regId = "";
      }

      if (globalThis[GitNotice_Server_Symbol] === GitNoticeSource) {
        delete globalThis[GitNotice_Server_Symbol];
      }

      await instanceLock.Release();
      state.controller = null;

      if (wasRunning) {
        Hades?.D?.("仓库推送监听已停止");
      }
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

  const dispose = async () => {
    cachedAgent?.dispose?.();
    cachedAgent = null;
    l3CooldownMap.clear();
    return stop();
  };
  const terminate = dispose;

  let cachedAgent = null;
  const l3CooldownMap = new Map();

  const Resolve_Agent = async () => {
    if (typeof AgentSource === "function") {
      try {
        return await AgentSource();
      } catch {
        return null;
      }
    }
    if (!HotModule?.load) return null;
    if (cachedAgent) return cachedAgent;
    try {
      const mod = await HotModule.load("agents");
      const factory = mod?.Agent ?? mod?.default?.Agent;
      if (typeof factory !== "function") return null;
      cachedAgent = factory({ Ananke, Hermes });
      return cachedAgent;
    } catch {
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
        dsc: "『咕咕牛』",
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
          "仓库推送现在还用不了，图库还没装好。先发 #下载咕咕牛，装完再发一次这条指令，比如 #咕咕牛订阅https://github.com/yo1001/miao-plugin。"
        );
        return true;
      }

      try {
        const routed = await runtime.Dispatch(e);
        if (!routed) {
          if (!explicitCommand) return false;
          await Pheme?.quote?.(
            e,
            "没认出这条指令。可用：#咕咕牛订阅<仓库地址>、#咕咕牛退订<仓库别名>、#咕咕牛推送列表"
          );
        }
      } catch (err) {
        if (!explicitCommand) {
          Hades?.W?.(`仓库推送语义兜底异常: ${err?.message ?? err}`);
          return false;
        }
        if (DocHub?.report) {
          await DocHub.report(e, "仓库推送指令", err, "", Hades).catch(() => {
            Hades?.E?.("仓库推送指令处理失败:", err);
          });
        } else {
          Hades?.E?.("仓库推送指令处理失败:", err);
        }
        await Pheme?.quote?.(e, "仓库推送这条指令没处理成功，稍后再发一次就行；一直不行的话看下后台日志。");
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
