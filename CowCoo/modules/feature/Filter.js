import path from "node:path";
import fsSync from "node:fs";
import { Resolve_Hades } from "../infra/Hades.js";

const Mode2_Blocked_Msg = "咕咕牛当前是以非面板图库主导的运行模式，没有面板图库。需要面板图库的话，发 #下载咕咕牛 完整下载就行。";

const Check_Pfl = (item, level) => {
  if (!item?.attributes || level <= 0) return false;
  const rated = item.attributes.rated;
  return (level === 1 && rated === "r18") || (level === 2 && (rated === "r18" || rated === "p18"));
};

export function Filter(ctx = {}) {
  const { MiaoPluginMBT, Nomos, Ananke, Pheme, Morpheus, DFC, MBTPagination, MetisError, common, toPosix, toFileUrl } = ctx;
  const docHubOf = () => (typeof ctx.getDocHub === "function" ? ctx.getDocHub() : null) ?? null;
  const tianshuOf = () => (typeof ctx.getTianshu === "function" ? ctx.getTianshu() : null) ?? null;
  const store = ctx.CowStore ?? null;

  let banGidMap = new Map();
  let activeBans = new Set();
  let userKilled = new Set();
  let secTags = [];
  let remoteBanCount = 0;
  let banRevision = 0;

  const Store_Ready = () => {
    if (!store || store.Backend !== "sql") return false;
    if (typeof store.Domain_State === "function") {
      const info = store.Domain_State("filter");
      if (info.degraded || info.writable === false) return false;
    }
    return typeof store.Fl_Ban_ReplaceAll === "function" && typeof store.Fl_Ban_List === "function";
  };

  const Remove_Ban_File = () => {
    const filePath = MiaoPluginMBT?.Paths?.BanListPath;
    if (!filePath || !fsSync.existsSync(filePath)) return false;
    try {
      fsSync.rmSync(filePath, { force: true });
      return true;
    } catch {
      return false;
    }
  };

  const Load_Ban_Map_From_Rows = (rowList = []) => {
    banGidMap.clear();
    for (const row of Array.isArray(rowList) ? rowList : []) {
      const gid = String(row?.gid ?? "").trim();
      if (!gid) continue;
      banGidMap.set(gid, { timestamp: row.created_at ?? row.timestamp });
    }
  };

  const Persist_Bans = async (logger) => {
    const payload = [...banGidMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([gid, { timestamp }]) => ({ gid, timestamp }));
    if (Store_Ready()) {
      let ok = false;
      try {
        ok = await store.Fl_Ban_ReplaceAll(payload);
      } catch {
        ok = false;
      }
      if (!ok) throw new MetisError(`封禁名单写不进数据库：${MiaoPluginMBT.Paths.BanListPath}`, "E_Ban_Write_Failed");
      return;
    }
    if (!(await Ananke.UpBanList(MiaoPluginMBT.Paths.BanListPath, payload, logger))) {
      throw new MetisError(`封禁名单写不进磁盘：${MiaoPluginMBT.Paths.BanListPath}`, "E_Ban_Write_Failed");
    }
  };

  const init = async (logger) => {
    const Hades = Resolve_Hades(ctx, logger);
    try {
      const tagData = await Ananke.HydrateJson(MiaoPluginMBT.Paths.SecTagsPath, {});
      secTags = Object.values(tagData ?? {}).filter(Array.isArray).flat();
    } catch {
      secTags = [];
    }
    if (Store_Ready()) {
      try {
        const migrated = await store.Meta_Get("filter", "banlist_migrated");
        if (migrated === "1") {
          Remove_Ban_File();
          Load_Ban_Map_From_Rows(await store.Fl_Ban_List());
          banRevision += 1;
          return;
        }
        let parsed = [];
        let readOk = true;
        try {
          parsed = await Ananke.HydrateJson(MiaoPluginMBT.Paths.BanListPath, []);
        } catch {
          readOk = false;
        }
        if (!readOk || !Array.isArray(parsed)) {
          Hades?.W?.("封禁名单旧文件读不出来，本次不迁移，先按原样使用");
          banGidMap.clear();
          banRevision += 1;
          return;
        }
        const result = await store.Fl_Ban_Import(parsed);
        if (!result?.ok) {
          Hades?.W?.("封禁名单迁移入库失败，下次启动重试");
          Load_Ban_Map_From_Rows(parsed);
          banRevision += 1;
          return;
        }
        Remove_Ban_File();
        Load_Ban_Map_From_Rows(await store.Fl_Ban_List());
        banRevision += 1;
        return;
      } catch (err) {
        Hades?.W?.("封禁名单入库迁移异常: " + (err?.message ?? err));
        try {
          Load_Ban_Map_From_Rows(await Ananke.HydrateJson(MiaoPluginMBT.Paths.BanListPath, []));
        } catch {
          banGidMap.clear();
        }
        banRevision += 1;
        return;
      }
    }
    try {
      Load_Ban_Map_From_Rows(await Ananke.HydrateJson(MiaoPluginMBT.Paths.BanListPath, []));
    } catch {
      banGidMap.clear();
    }
    banRevision += 1;
  };

  const Compute = (imageData, config) => {
    const killList = new Set();
    const userSet = new Set();
    const pflLevel = config.PFL_Ops ?? DFC.PFL_Ops;
    const policy = {
      filterAi: config.Ai === false,
      filterEgg: config.EasterEgg === false,
      filterLayout: config.layout === false,
      pflLevel
    };
    let remoteCount = 0;
    if (Array.isArray(imageData)) {
      for (const item of imageData) {
        if (!item?.path) continue;
        if (item.attributes?.isBan === true) {
          remoteCount++;
          continue;
        }
        const normPath = toPosix(item.path);
        if (item.gid && banGidMap.has(String(item.gid))) {
          killList.add(normPath);
          userSet.add(normPath);
          continue;
        }
        if (Check_Pfl(item, policy.pflLevel)) {
          killList.add(normPath);
          continue;
        }
        if (item.attributes) {
          const { other = [], PicType } = item.attributes;
          if ((policy.filterAi && other.includes("LLMCanvas")) || (policy.filterEgg && other.includes("Egg")) || (policy.filterLayout && PicType === "fs")) {
            killList.add(normPath);
          }
        }
      }
    }
    activeBans = killList;
    userKilled = userSet;
    remoteBanCount = remoteCount;
    return activeBans;
  };

  const ApplyBans = async () => {
    if (activeBans.size === 0) return;
    const tasks = [];
    for (const relPath of activeBans) {
      const targetPath = Nomos.ResolveCharTarget(relPath, MiaoPluginMBT.Paths);
      if (targetPath) tasks.push(Ananke.obliterate(targetPath).then((success) => ({ path: relPath, success })));
    }
    if (tasks.length > 0) {
      const results = await Promise.allSettled(tasks);
      const deletedCount = results.filter((r) => r.status === "fulfilled" && r.value.success).length;
      if (deletedCount > 0) MiaoPluginMBT._refreshPanelSource(undefined, true).catch(() => {});
    }
  };

  const isPurified = (relativePath) => {
    const p = toPosix(relativePath);
    return activeBans.has(p) && !userKilled.has(p);
  };

  const Persist_Ban_Delta = async (mode, key, stamp, logger) => {
    if (Store_Ready()) {
      const persistMethod = mode === "add" ? store.FL_Ban_Add : store.FL_Ban_Remove;
      if (typeof persistMethod === "function") {
        const ok = mode === "add" ? await persistMethod(key, stamp) : await persistMethod(key);
        if (!ok) throw new MetisError(`封禁名单写不进数据库：${MiaoPluginMBT.Paths.BanListPath}`, "E_Ban_Write_Failed");
        return;
      }
    }
    await Persist_Bans(logger);
  };

  const AddManualBan = async (gid, relativePath, logger) => {
    const Hades = Resolve_Hades(ctx, logger);
    const key = String(gid ?? "").trim();
    if (!key) throw new MetisError("这张图没有编号，封不了", "E_Ban_No_Gid");
    if (isPurified(relativePath)) throw new MetisError("这张图已经在净化规则里，手动封禁和解封都用不了", "E_Ban_Purified");
    if (banGidMap.has(key)) throw new MetisError("这张图已经在封禁名单里了", "E_Ban_Already");
    const stamp = new Date().toISOString();
    banGidMap.set(key, { timestamp: stamp });
    try {
      await Persist_Ban_Delta("add", key, stamp, Hades);
      banRevision += 1;
      void MiaoPluginMBT._refreshPanelSource(undefined, true).catch(() => {});
      return true;
    } catch {
      banGidMap.delete(key);
      throw new MetisError("封禁名单没保存成功，这次改动已经退回去了", "E_Ban_Save_Failed");
    }
  };

  const RemoveManualBan = async (gid, logger) => {
    const Hades = Resolve_Hades(ctx, logger);
    const key = String(gid ?? "").trim();
    if (!banGidMap.has(key)) throw new MetisError("封禁名单里没有这张图", "E_Ban_Missing");
    const record = banGidMap.get(key);
    banGidMap.delete(key);
    try {
      await Persist_Ban_Delta("remove", key, "", Hades);
      banRevision += 1;
      void MiaoPluginMBT._refreshPanelSource(undefined, true).catch(() => {});
      return true;
    } catch {
      banGidMap.set(key, record);
      throw new MetisError("封禁名单没保存成功，这次改动已经退回去了", "E_Ban_Save_Failed");
    }
  };

  const TagsBanMan = async (tagName, metaCache, logger) => {
    if (!Array.isArray(metaCache)) return { count: 0, already: 0 };
    const targets = metaCache.filter((item) => item.gid && item.attributes?.SecTags?.includes(tagName));
    if (targets.length === 0) return { count: 0, already: 0 };
    let added = 0;
    let exist = 0;
    const snapshot = new Map(banGidMap);
    try {
      for (const item of targets) {
        const key = String(item.gid);
        if (banGidMap.has(key)) {
          exist++;
        } else {
          banGidMap.set(key, { timestamp: new Date().toISOString() });
          added++;
        }
      }
      if (added > 0) {
        await Persist_Bans(Resolve_Hades(ctx, logger));
        banRevision += 1;
        void MiaoPluginMBT._refreshPanelSource(undefined, true).catch(() => {});
      }
    } catch {
      banGidMap.clear();
      snapshot.forEach((value, key) => banGidMap.set(key, value));
      throw new MetisError("批量封禁没保存成功，这次的改动全退回去了", "E_Ban_Batch_Failed");
    }
    return { count: added, already: exist };
  };

  const reset = () => {
    banGidMap.clear();
    activeBans.clear();
    userKilled.clear();
    secTags = [];
    remoteBanCount = 0;
    banRevision += 1;
    void MiaoPluginMBT._refreshPanelSource(undefined, true).catch(() => {});
  };

  const RevertFile = async (relativePath, logger) => {
    const Hades = Resolve_Hades(ctx, logger);
    const sourcePath = await MiaoPluginMBT.FsQuery(relativePath);
    if (!sourcePath) return false;
    const targetPath = Nomos.ResolveCharTarget(relativePath, MiaoPluginMBT.Paths);
    if (!targetPath) return false;
    if ((Nomos.PanelMode === "M0" || Nomos.PanelMode === "M2") && Nomos.IsMiaoTarget(targetPath, MiaoPluginMBT.Paths)) return true;
    try {
      await Ananke.mkdirs(path.dirname(targetPath));
      await Ananke.copyFile(sourcePath, targetPath);
      return true;
    } catch (copyError) {
      Hades.E(`复制文件失败 [${relativePath}]:`, copyError);
      return false;
    }
  };

  const Render_Ban_List = async (e, Hades) => {
    const canContinue = await MiaoPluginMBT.OpsGate(e, "MuB_List");
    if (!canContinue) return true;
    const tianshu = tianshuOf();
    const docHub = docHubOf();
    const Thumb_Path_Of = async (imgPath) => toFileUrl(await MiaoPluginMBT.FsQuery(imgPath));

    try {
      const activeBanCount = activeBans.size;
      if (activeBanCount === 0) return Pheme.emptyResult(e, "ban");
      await Pheme.wait(e, `正在整理 ${activeBanCount} 项封禁记录，请稍候...`);

      const pflItems = [];
      const disabledItems = [];
      for (const imgPath of Array.from(activeBans).sort()) {
        if (userKilled.has(imgPath)) disabledItems.push({ path: imgPath });
        else pflItems.push({ path: imgPath });
      }

      const Page_Size = MBTPagination.getPageSize("MuB");
      const userBanCount = disabledItems.length;
      const pageCount = Math.ceil(userBanCount / Page_Size);

      for (let i = 0; i < pageCount; i++) {
        const currentPage = i + 1;
        const startIndex = i * Page_Size;
        const pageItems = disabledItems.slice(startIndex, startIndex + Page_Size);
        const viewItems = await Promise.all(
          pageItems.map(async (item, index) => ({
            displayIndex: startIndex + index + 1,
            fileNameNoExt: path.basename(item.path).replace(/\.webp$/i, ""),
            thumbnailPath: await Thumb_Path_Of(item.path)
          }))
        );
        const imgBuffer = await Morpheus.shot(`Ban-P${currentPage}`, {
          tplName: "filter/banlist.html",
          data: {
            emoji: "🚫",
            listTypeName: "手动封禁",
            listTypeClass: "manual",
            items: viewItems,
            count: userBanCount,
            countDigits: String(userBanCount).split(""),
            currentPage,
            pageCount
          },
          logger: Hades,
          width: 1048,
          pageBoundingRect: { selector: "body" },
          Transparent_Background: true
        });
        if (imgBuffer) await Pheme.img(e, imgBuffer, "封禁列表图片没发出去，下面是文字回执。", Hades);
        else await Pheme.send(e, `⛔ 手动封禁列表第 ${currentPage}/${pageCount} 页没生成出来，详情可以看后台日志。`);
      }

      if (pflItems.length > 0) {
        if (disabledItems.length > 0) await common.sleep(1000);
        const purgedCount = pflItems.length;
        const pflPageCount = Math.ceil(purgedCount / Page_Size);
        const forwardMsgs = [];

        for (let i = 0; i < pflPageCount; i++) {
          await MiaoPluginMBT.OpsGate(e, "MuB_Batch");
          const currentPage = i + 1;
          const startIndex = i * Page_Size;
          const batchItems = pflItems.slice(startIndex, startIndex + Page_Size);
          const viewItems = await Promise.all(
            batchItems.map(async (item, index) => {
              const thumbnailPath = await Thumb_Path_Of(item.path);
              const imgDataEntry = tianshu?._indexByGid?.get(item.path);
              const reasons = [];
              if (imgDataEntry) {
                const cfg = MiaoPluginMBT.MBTConfig;
                const other = imgDataEntry.attributes?.other || [];
                if (cfg.PFL_Ops > 0 && Check_Pfl(imgDataEntry, cfg.PFL_Ops)) reasons.push("净化");
                if (cfg.Ai === false && other.includes("LLMCanvas")) reasons.push("Ai");
                if (cfg.EasterEgg === false && other.includes("Egg")) reasons.push("彩蛋");
                if (cfg.layout === false && imgDataEntry.attributes.PicType === "fs") reasons.push("横屏");
              }
              if (reasons.length === 0) reasons.push("规则");
              return {
                displayIndex: startIndex + index + 1,
                fileNameNoExt: path.basename(item.path).replace(/\.webp$/i, ""),
                thumbnailPath,
                reasons
              };
            })
          );
          const imgBuffer = await Morpheus.shot(`PFL-P${currentPage}`, {
            tplName: "filter/banlist.html",
            data: {
              emoji: "🌱",
              listTypeName: "净化屏蔽",
              listTypeClass: "purified",
              items: viewItems,
              countDigits: String(purgedCount).split(""),
              currentPage,
              pageCount: pflPageCount
            },
            logger: Hades,
            width: 1048,
            pageBoundingRect: { selector: "body" },
            Transparent_Background: true
          });
          if (imgBuffer) forwardMsgs.push(MiaoPluginMBT.ToImgSeg(imgBuffer));
          else forwardMsgs.push(`⛔ 净化屏蔽列表第 ${currentPage}/${pflPageCount} 页没生成出来。`);
        }

        if (forwardMsgs.length > 0) {
          try {
            await Pheme.forward(e, forwardMsgs, `咕咕牛净化列表 (共${pflPageCount}页)`);
          } catch (fwdError) {
            Hades.E(`创建合并消息失败:`, fwdError);
            await Pheme.send(e, "净化列表没发出去，可以再发一次 #咕咕牛封禁列表。").catch(() => {});
          }
        }
      }
    } catch (err) {
      Hades.E("封禁列表生成异常:", err);
      await docHub?.report?.(e, "咕咕牛封禁列表", err, "", Hades);
      await Pheme.quote(e, `封禁列表没生成出来，可以再发一次 #咕咕牛封禁列表。`);
    }
    return true;
  };

  const MuB = async (e, rawLogger) => {
    if (MiaoPluginMBT?.InstallMode?.() === 2) return Pheme.quote(e, Mode2_Blocked_Msg);
    const Hades = Resolve_Hades(ctx, rawLogger);
    const tianshu = tianshuOf();
    const docHub = docHubOf();
    const msg = e.msg.trim();
    const isMaster = e.isMaster;

    const pageMatch = msg.match(/^#(?:ban|咕咕牛封禁)列表(?:\s*(\d+))?$/i);
    if (pageMatch) {
      if (!isMaster && (msg.startsWith("#咕咕牛封禁 ") || msg.startsWith("#咕咕牛解禁 "))) {
        return Pheme.noPerm(e);
      }
      return Render_Ban_List(e, Hades);
    }

    const bareMatch = msg.match(/^#咕咕牛(封禁|解禁)\s*$/i);
    if (bareMatch) {
      if (!isMaster) return Pheme.noPerm(e);
      const actionVerb = bareMatch[1] === "封禁" ? "封禁" : "解禁";
      return Pheme.quote(e, `要${actionVerb}哪个图片？格式：#咕咕牛${actionVerb} 角色名+编号 / GID，或 #咕咕牛封禁 <二级标签>`);
    }

    const addMatch = msg.match(/^#咕咕牛封禁\s*(.+)/i);
    const delMatch = msg.match(/^#咕咕牛解禁\s*(.+)/i);
    if (!addMatch && !delMatch) return false;
    if (!isMaster) return Pheme.noPerm(e);

    const isAdding = !!addMatch;
    const rawInput = (isAdding ? addMatch[1] : delMatch[1]).trim();
    const actionVerb = isAdding ? "封禁" : "解禁";

    try {
      if (!rawInput) throw new MetisError("没说要处理哪张图", "E_Ban_Empty_Input");

      if (isAdding && secTags.includes(rawInput)) {
        try {
          const { count, already } = await TagsBanMan(rawInput, MiaoPluginMBT._MetaCache, Hades);
          if (count > 0) {
            setImmediate(() => MiaoPluginMBT.GenerateList(null, Hades));
            let reply = `操作完成！\n成功封禁了 ${count} 张带有 [${rawInput}] 标签的图片。`;
            if (already > 0) reply += `\n另外有 ${already} 张之前已经被封禁了。`;
            await Pheme.quote(e, reply);
          } else {
            await Pheme.quote(e, `所有带 [${rawInput}] 标签的图片（共 ${already} 张）之前都已经被封禁啦，或者没找到该标签图片。`);
          }
        } catch (err) {
          Hades.E(`标签封禁失败:`, err);
          await Pheme.quote(e, `标签封禁没保存上，稍后再发一次指令就行。`);
        }
        return true;
      }

      const gidInput = /^\d{10}$/.test(rawInput) ? rawInput : "";
      const parsedId = gidInput ? null : tianshu?.ParseID?.(rawInput);
      if (!gidInput && !parsedId) throw new MetisError("这个编号认不出来", "E_Ban_Bad_Id");

      const aliasResult = parsedId ? await tianshu?.NormalizeName?.(parsedId.mainName) : null;
      const primaryName = aliasResult?.exists ? aliasResult.mainName : parsedId?.mainName;
      const charImg = primaryName ? tianshu?._indexByCRE?.get(primaryName) : null;
      const fingerprint = primaryName ? `${primaryName.toLowerCase()}gu${parsedId.imgNum}.webp` : "";

      const imageData = gidInput
        ? (MiaoPluginMBT._MetaCache ?? []).find((item) => String(item.gid ?? "") === gidInput)
        : charImg?.find((img) => toPosix(img.path).toLowerCase().endsWith(`/${fingerprint}`));

      if (!imageData || !imageData.path) throw new MetisError("图库里没有这张图", "E_Ban_Image_Missing");

      const storageboxType = imageData.storagebox_type;
      for (const [key, meta] of Object.entries(Nomos.Universe)) {
        if (storageboxType === meta.dirName) {
          const pluginPath = meta.pluginPath;
          if (pluginPath && !(await Ananke.Audit(pluginPath))) {
            if ((key === "gs" || key === "sr") && (Nomos.PanelMode === "M0" || Nomos.PanelMode === "M2")) break;
            const pluginLabel = key === "zzz" ? "ZZZ-Plugin" : key === "waves" ? "waves-plugin" : "miao-plugin";
            const notInstalled = new MetisError(`图库数据里没有这张图，${pluginLabel} 还没装`, "E_Ban_Plugin_Missing");
            notInstalled.plugin = pluginLabel;
            throw notInstalled;
          }
          break;
        }
      }

      const relativePath = toPosix(imageData.path);
      const fileLabel = path.basename(relativePath);

      try {
        if (isAdding) {
          await AddManualBan(imageData.gid, relativePath, Hades);
          await Pheme.quote(e, `${fileLabel} 已经封禁好了。`);
        } else {
          await RemoveManualBan(imageData.gid, Hades);
          await Pheme.quote(e, `${fileLabel} ✅ 解封好了。`);
          setImmediate(() => RevertFile(relativePath, Hades));
        }
        setImmediate(() => MiaoPluginMBT.GenerateList(null, Hades));
      } catch (err) {
        if (err.code === "E_Ban_Purified") {
          const level = MiaoPluginMBT.MBTConfig.PFL_Ops ?? DFC.PFL_Ops;
          await Pheme.quote(e, `⛔ ${fileLabel} 被现在的净化规则（等级 ${level}）挡住，手动封禁和解封都用不了。`);
        } else if (err.code === "E_Ban_Already") {
          await Pheme.quote(e, `${fileLabel} ⛔ 已经在封禁列表里了。`);
        } else if (err.code === "E_Ban_Missing") {
          await Pheme.quote(e, `${fileLabel} 没有找到，可能本来就没被封禁。`);
        } else if (err.code === "E_Ban_Save_Failed" || err.code === "E_Ban_Write_Failed" || err.code === "E_Ban_Batch_Failed") {
          Hades.E(`${actionVerb}没保存上:`, err);
          await Pheme.quote(e, `这次${actionVerb}没保存上，名单还是原样，稍后再发一次指令就行。`);
        } else {
          Hades.E(`${actionVerb}执行出错:`, err);
          await docHub?.report?.(e, `${actionVerb}图片`, err);
          await Pheme.quote(e, `这次没做成，稍后再发一次指令就行。`);
        }
      }
    } catch (err) {
      if (err.code === "E_Ban_Empty_Input") {
        return Pheme.quote(e, `要${actionVerb}哪个图片？格式：#咕咕牛${actionVerb} 角色名+编号 / GID，或 #咕咕牛封禁 <二级标签>`);
      }
      if (err.code === "E_Ban_Bad_Id") {
        return Pheme.quote(e, "格式好像不对哦，应该是 角色名+编号 (例如：花火1)");
      }
      if (err.code === "E_Ban_Image_Missing") {
        return Pheme.emptyResult(e, "img", rawInput);
      }
      if (err.code === "E_Ban_Plugin_Missing") {
        const pluginLabel = err.plugin || "miao-plugin";
        return Pheme.quote(e, `图库数据无记录: ${rawInput}。\n(插件 ${pluginLabel} 未安装)`);
      }
      Hades.E(`${actionVerb}执行出错:`, err);
      await docHub?.report?.(e, `${actionVerb}图片`, err, `输入: ${rawInput}`);
      await Pheme.quote(e, `这次没做成，稍后再发一次指令就行。`);
    }
    return true;
  };

  const FilterSource = {
    init,
    Compute,
    ApplyBans,
    AddManualBan,
    RemoveManualBan,
    TagsBanMan,
    reset,
    isPurified,
    checkPFL: Check_Pfl,
    RevertFile,
    MuB,
    get userBanCount() {
      return userKilled.size;
    },
    get activeBanCount() {
      return activeBans.size;
    },
    get secTagsCache() {
      return [...secTags];
    },
    get banRevision() {
      return banRevision;
    },
    get remoteBanCount() {
      return remoteBanCount;
    },
    get userBanSet() {
      return new Set(userKilled);
    },
    get activeBanSet() {
      return new Set(activeBans);
    }
  };

  return FilterSource;
}

export default { Filter };
