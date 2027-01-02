import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { Dispose_All } from "./Janus_Registry.js";

const Exec_File_Async = promisify(execFile);

export const Journal_States = {
  PREPARING: "PREPARING",
  APPLYING: "APPLYING",
  COMMITTED: "COMMITTED",
  ROLLED_BACK: "ROLLED_BACK"
};

const Valid_Sha_Pat = /^[0-9a-f]{7,40}$/i;

const Default_Git_Runner = async (cmd, args, opts = {}) => {
  const { stdout = "", stderr = "" } = await Exec_File_Async(cmd, args, {
    cwd: opts.cwd,
    windowsHide: true,
    timeout: opts.timeoutMs ?? 15000
  });
  return { stdout: String(stdout ?? ""), stderr: String(stderr ?? "") };
};

const Atomic_Write_Text = async (filePath, text) => {
  await fsPromises.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}.tmp`;
  try {
    await fsPromises.writeFile(tmpPath, text, "utf8");
    try {
      await fsPromises.rename(tmpPath, filePath);
    } catch {
      await fsPromises.copyFile(tmpPath, filePath);
    }
  } finally {
    await fsPromises.rm(tmpPath, { force: true }).catch(() => {});
  }
};

const Atomic_Copy_If_Exists = async (srcPath, destPath) => {
  if (!srcPath || !destPath) return false;
  try {
    const stat = await fsPromises.stat(srcPath);
    if (!stat.isFile()) return false;
    const text = await fsPromises.readFile(srcPath, "utf8");
    await Atomic_Write_Text(destPath, text);
    return true;
  } catch {
    return false;
  }
};

export async function Read_Update_Wal(journalPath) {
  if (!journalPath) return null;
  try {
    const raw = await fsPromises.readFile(journalPath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function Begin_Update_Wal(options = {}) {
  const {
    journalPath,
    repoPath = "",
    configPath = "",
    configBackupDir = "",
    runner = Default_Git_Runner
  } = options;
  if (!journalPath) throw new Error("更新事务日志缺少路径");

  const existing = await Read_Update_Wal(journalPath);
  const txId = `tx_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  let prevCommit = "";
  if (repoPath && fs.existsSync(repoPath)) {
    try {
      const out = await runner("git", ["rev-parse", "HEAD"], { cwd: repoPath, timeoutMs: 5000 });
      const head = String(out?.stdout ?? out ?? "").trim();
      if (Valid_Sha_Pat.test(head)) prevCommit = head;
    } catch {}
  }

  const backupDir = configBackupDir || path.dirname(journalPath);
  const configBackupPath = configPath ? path.join(backupDir, `config_${txId}.bak.yaml`) : "";
  const configSaved = configPath ? await Atomic_Copy_If_Exists(configPath, configBackupPath) : false;

  const entry = {
    version: 1,
    txId,
    state: Journal_States.PREPARING,
    repoPath,
    prevCommit,
    lastCommittedCommit: existing?.lastCommittedCommit || prevCommit,
    configPath,
    configBackupPath: configSaved ? configBackupPath : "",
    bootFailCount: 0,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  await Atomic_Write_Text(journalPath, JSON.stringify(entry, null, 2));
  return entry;
}

export async function Advance_Update_Wal(journalPath, nextState, patch = {}) {
  const current = await Read_Update_Wal(journalPath);
  if (!current) return null;
  const now = Date.now();
  const next = {
    ...current,
    ...patch,
    state: nextState,
    updatedAt: now
  };
  if (nextState === Journal_States.COMMITTED) {
    next.lastCommittedCommit = patch.newCommit || current.prevCommit || current.lastCommittedCommit || "";
    next.bootFailCount = 0;
  }
  await Atomic_Write_Text(journalPath, JSON.stringify(next, null, 2));
  return next;
}

export async function Record_Boot_Failure(journalPath) {
  const current = await Read_Update_Wal(journalPath);
  if (!current) return null;
  const next = {
    ...current,
    bootFailCount: (Number(current.bootFailCount) || 0) + 1,
    updatedAt: Date.now()
  };
  await Atomic_Write_Text(journalPath, JSON.stringify(next, null, 2));
  return next;
}

export async function Recover_Update_Journal_On_Boot(options = {}) {
  const {
    journalPath,
    runner = Default_Git_Runner,
    hades = null,
    enabled = true
  } = options;
  if (!enabled) return { recovered: false, reason: "disabled" };
  const journal = await Read_Update_Wal(journalPath);
  if (!journal) return { recovered: false, reason: "none" };

  if (journal.state === Journal_States.ROLLED_BACK) {
    return { recovered: false, reason: "already_rolled_back", state: journal.state };
  }

  const pending = journal.state === Journal_States.PREPARING || journal.state === Journal_States.APPLYING;
  const failCount = Number(journal.bootFailCount) || 0;
  if (!pending && failCount < 2) {
    return { recovered: false, reason: "clean", state: journal.state };
  }

  const targetCommit =
    Valid_Sha_Pat.test(String(journal.prevCommit ?? ""))
      ? String(journal.prevCommit)
      : Valid_Sha_Pat.test(String(journal.lastCommittedCommit ?? ""))
        ? String(journal.lastCommittedCommit)
        : "";

  let rolledBackGit = false;
  if (targetCommit && journal.repoPath && fs.existsSync(journal.repoPath)) {
    try {
      await runner("git", ["reset", "--hard", targetCommit], { cwd: journal.repoPath, timeoutMs: 20000 });
      rolledBackGit = true;
    } catch (err) {
      hades?.W?.(`更新事务回滚仓库失败: ${err?.message ?? err}`);
    }
  }

  let restoredConfig = false;
  if (journal.configBackupPath && journal.configPath) {
    restoredConfig = await Atomic_Copy_If_Exists(journal.configBackupPath, journal.configPath);
  }

  await Advance_Update_Wal(journalPath, Journal_States.ROLLED_BACK, {
    rolledBackTo: targetCommit,
    rolledBackGit,
    restoredConfig,
    rolledBackAt: Date.now()
  });

  hades?.W?.(`检测到未完成的更新事务，已回滚至上一稳定版本 (${targetCommit ? targetCommit.slice(0, 8) : "无提交锚点"})`);
  return {
    recovered: true,
    rolledBackTo: targetCommit,
    rolledBackGit,
    restoredConfig,
    bootFailCount: failCount
  };
}

export async function Execute_Shadow_Reload(options = {}) {
  const {
    targetModules = [],
    dirtySet = new Set(),
    hmrGraph = null,
    stageLoader,
    validateStaged = null,
    prepareSafePoint = null,
    commitSwap,
    topoOrder = [],
    hotModule = null,
    hestia = null,
    hades = null,
    req = null
  } = options;

  if (typeof stageLoader !== "function" || typeof commitSwap !== "function") {
    throw new Error("影子预加载缺少 stageLoader 或 commitSwap 回调");
  }

  if (hmrGraph && dirtySet.size > 0) {
    hmrGraph.purgeDirtyCjs(dirtySet, req);
  }

  const stagingSlots = new Map();
  const stageMeta = new Map();
  const failed = [];

  for (const name of targetModules) {
    try {
      const staged = await stageLoader(name, stagingSlots);
      if (typeof validateStaged === "function") {
        const verdict = await validateStaged(name, staged);
        if (verdict === false) {
          throw new Error(`模块 ${name} 影子校验未通过`);
        }
      }
      if (staged !== undefined && staged !== null) {
        stagingSlots.set(name, staged);
      }
      stageMeta.set(name, { ok: true });
    } catch (err) {
      failed.push({ resource: name, failed: [String(err?.message ?? err)] });
      await Dispose_All(stagingSlots, topoOrder);
      hades?.E?.(`影子预加载阶段失败 [${name}]，已保留旧实例继续运行:`, err);
      return {
        ok: false,
        abortedAtStage: "shadow_preload",
        keptOldActive: true,
        resourceReady: true,
        entryActive: true,
        restartRequired: false,
        failed,
        receipts: []
      };
    }
  }

  if (typeof prepareSafePoint === "function") {
    const prepare = await prepareSafePoint();
    if (prepare && prepare.ok === false) {
      await Dispose_All(stagingSlots, topoOrder);
      return {
        ok: false,
        abortedAtStage: "prepare",
        keptOldActive: true,
        resourceReady: false,
        entryActive: false,
        restartRequired: true,
        failed: prepare.failed ?? [],
        receipts: prepare.receipts ?? []
      };
    }
  }

  const oldSlots = new Map();
  try {
    await commitSwap(stagingSlots, oldSlots);
  } catch (err) {
    await Dispose_All(stagingSlots, topoOrder);
    hades?.E?.("原子切换阶段失败:", err);
    return {
      ok: false,
      abortedAtStage: "atomic_swap",
      keptOldActive: false,
      resourceReady: false,
      entryActive: false,
      restartRequired: true,
      failed: [{ resource: "atomic_swap", failed: [String(err?.message ?? err)] }],
      receipts: []
    };
  }

  await Dispose_All(oldSlots, topoOrder);
  if (hmrGraph && dirtySet.size > 0) {
    await hmrGraph.cleanupDirtyHestia(new Set(targetModules), hotModule, hestia);
  }

  const watermark = hmrGraph?.checkMemoryWatermark?.() ?? null;
  if (watermark?.overThreshold) {
    hades?.W?.(`热更新累计 ESM 记录数达到 ${watermark.esmRecordCount}，建议在空闲窗口平滑重启以释放历史模块缓存`);
  }

  return {
    ok: true,
    swapped: [...stagingSlots.keys()],
    watermark,
    failed: [],
    receipts: []
  };
}

export async function Run_Granular_Shadow_Reload(ctx = {}) {
  const {
    options = {},
    opsPath = "",
    hookState = null,
    janusSource = null,
    janusSlots = null,
    hotModule = null,
    moirai = null,
    hestia = null,
    hades = null,
    storeSlot = "cowstore",
    prepareSafePoint = null,
    reloadMorpheus = null,
    syncPanelSource = null,
    extensionModule = null
  } = ctx;
  if (!opsPath || !hookState || !janusSource || !janusSlots || !hotModule || !moirai) return null;
  const modulesRoot = path.join(opsPath, "modules");
  if (!hookState.hmrGraph) {
    const [{ Create_Hmr_Graph }, { Module_Manifest }] = await Promise.all([
      import("./Moirai_HmrGraph.js"),
      import("./Janus_Manifest.js")
    ]);
    hookState.hmrGraph = Create_Hmr_Graph({ modulesRoot, manifest: Module_Manifest });
  }
  const reg = await janusSource.getRegistry?.();
  if (!reg) return null;

  const hmrGraph = hookState.hmrGraph;
  const scan = hmrGraph.scanChanges({ explicitChangedFiles: options?.changedFiles ?? null });
  const targetModules = [...scan.dirtyModules];
  if (targetModules.length === 0 && scan.dirtyExtensions.size === 0 && options?.forceFull !== true) {
    return { ok: true, granular: true, changed: 0, modules: [], failed: [], receipts: [] };
  }

  const result = await Execute_Shadow_Reload({
    targetModules,
    dirtySet: scan.dirtySet,
    hmrGraph,
    topoOrder: reg.topoOrder,
    hotModule,
    hestia,
    hades,
    prepareSafePoint,
    stageLoader: async (name) => {
      if (name === "morpheus") {
        const ok = await hotModule.reload("morpheus");
        if (!ok) throw new Error("morpheus 预加载未成功");
        return { __morpheus: true };
      }
      const ok = await hotModule.reload(name);
      if (!ok) throw new Error(`${name} 预加载未成功`);
      return await hotModule.load(name);
    },
    commitSwap: async (stagingSlots, oldSlots) => {
      const sharedStore = moirai.slot(storeSlot);
      if (sharedStore?.Backend === "sql" && typeof sharedStore.Checkpoint === "function") {
        try {
          sharedStore.Checkpoint();
        } catch {}
      }
      for (const name of stagingSlots.keys()) {
        const desc = reg.getDescriptor(name);
        if (desc?.slotKey && janusSlots[desc.slotKey]) {
          oldSlots.set(name, janusSlots[desc.slotKey]);
          janusSlots[desc.slotKey] = null;
        }
        if (name === "morpheus") {
          if (typeof reloadMorpheus === "function") await reloadMorpheus();
          continue;
        }
        if (desc?.loaderName && typeof janusSource[desc.loaderName] === "function") {
          const nextInst = await janusSource[desc.loaderName]({ force: true });
          if (desc.syncGen) nextInst?.syncGen?.(moirai.currentGen);
        }
      }
      if (scan.dirtyModules.has("panel") && typeof syncPanelSource === "function") {
        await syncPanelSource();
      }
      if (scan.dirtyExtensions.size > 0) {
        for (const extName of scan.dirtyExtensions) await hotModule.reload(extName).catch(() => false);
        if (typeof extensionModule === "function") await extensionModule(hades);
      }
    }
  });

  if (result.ok) {
    return { ok: true, granular: true, swapped: result.swapped, watermark: result.watermark, failed: [], receipts: [] };
  }
  if (result.abortedAtStage === "shadow_preload") {
    return { ok: false, granular: true, keptOldActive: true, resourceReady: true, entryActive: true, restartRequired: false, failed: result.failed, receipts: [] };
  }
  return result;
}

export async function Run_Reconcile_Wal(action, ctx = {}) {
  const {
    tempNiuPath = "",
    repoPath = "",
    configPath = "",
    newCommit = "",
    hades = null,
    enabled = true
  } = ctx;
  if (!enabled || !tempNiuPath) return null;
  const journalPath = path.join(tempNiuPath, "hmr_journal.json");
  if (action === "begin") {
    return await Begin_Update_Wal({
      journalPath,
      repoPath,
      configPath,
      configBackupDir: path.join(tempNiuPath, "journal")
    });
  }
  if (action === "applying") {
    return await Advance_Update_Wal(journalPath, Journal_States.APPLYING, { newCommit });
  }
  if (action === "commit") {
    return await Advance_Update_Wal(journalPath, Journal_States.COMMITTED, { newCommit });
  }
  if (action === "abort") {
    return await Advance_Update_Wal(journalPath, Journal_States.ROLLED_BACK);
  }
  if (action === "recover") {
    return await Recover_Update_Journal_On_Boot({ journalPath, hades, enabled });
  }
  return null;
}


