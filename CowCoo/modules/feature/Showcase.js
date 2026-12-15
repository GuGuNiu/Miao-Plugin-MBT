import fs from "node:fs";
import path from "node:path";
import { stat, statfs } from "node:fs/promises";
import { Resolve_Hades } from "../infra/Hades.js";

const Vis_Supported_Exts = new Set([".jpg", ".png", ".jpeg", ".webp", ".bmp"]);

const Format_Commit_Body = (body) => {
  let html = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
  let inList = false;
  html = html
    .split("\n")
    .map((line) => {
      line = line.trim();
      if (line.startsWith("###")) return `<h3>${line.replace(/###\s*/, "")}</h3>`;
      if (line.startsWith("- ")) {
        const item = `<li>${line.replace(/-\s*/, "")}</li>`;
        if (!inList) {
          inList = true;
          return `<ul>${item}`;
        }
        return item;
      }
      if (inList) {
        inList = false;
        return `</ul><p>${line}</p>`;
      }
      return line ? `<p>${line}</p>` : "";
    })
    .join("");
  if (inList) html += "</ul>";
  return html;
};

export function Showcase(ctx = {}) {
  const {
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
    Commit_Prefix_Map = {},
    Commit_Game_Prefixes = [],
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
    HotModule = null,
    getPanelApi = null,
    getExtensionCount = null
  } = ctx;
  const docHubOf = () => (typeof ctx.getDocHub === "function" ? ctx.getDocHub() : null) ?? null;
  const panelOf = () => (typeof ctx.getPanel === "function" ? ctx.getPanel() : null) ?? null;
  const tianshuOf = () => (typeof ctx.getTianshu === "function" ? ctx.getTianshu() : null) ?? null;
  const creFaceOf = () => (typeof ctx.getCreFace === "function" ? ctx.getCreFace() : null) ?? null;
  const mapTileOf = () => (typeof ctx.getMapTile === "function" ? ctx.getMapTile() : null) ?? null;
  const filterOf = () => (typeof ctx.getFilter === "function" ? ctx.getFilter() : null) ?? null;
  const capsuleOf = () => (typeof ctx.getCapsule === "function" ? ctx.getCapsule() : null) ?? null;

  const Build_Title_Prefix = async (data) => {
    if (data.type !== "character" || data.gameKey !== "zzz") return null;
    const titleFaceUrl = await creFaceOf()?.FindZZZIcon?.(data.primaryName);
    if (!titleFaceUrl) return null;
    if (titleFaceUrl.startsWith("http://") || titleFaceUrl.startsWith("https://") || titleFaceUrl.startsWith("base64://")) {
      return segment.image(titleFaceUrl);
    }
    try {
      const titlePath = titleFaceUrl.replace(/^file:\/\//, "");
      return segment.image(toBase64Url(fs.readFileSync(titlePath)));
    } catch {
      return segment.image(titleFaceUrl);
    }
  };

  const Build_Forward_Item = async (item, indexGlobal, isCharacter, Hades) => {
    const relativePath = toPosix(item.path);
    const fileName = path.basename(relativePath);
    const absolutePath = await MiaoPluginMBT.FsQuery(relativePath);
    const msgNode = [];
    if (absolutePath) {
      const imgSeg = MiaoPluginMBT.ToImgSeg(absolutePath, { audit: true, fallbackText: `[图片无法加载: ${fileName}]` });
      if (imgSeg) msgNode.push(imgSeg);
    } else {
      msgNode.push(`[图片文件丢失: ${fileName}]`);
    }

    if (!isCharacter) {
      msgNode.push(`${item.CREName} - ${fileName}`);
      return msgNode;
    }

    const lines = [`${indexGlobal}. ${fileName}`];
    const tags = [];
    if (item.attributes?.rated === "r18") tags.push("R18");
    if (item.attributes?.rated === "p18") tags.push("P18");
    const other = item.attributes?.other || [];
    if (other.includes("LLMCanvas")) tags.push("Ai");
    if (other.includes("Egg")) tags.push("彩蛋");
    if (tags.length > 0) lines.push(`Tag：${tags.join(" / ")}`);

    if (absolutePath) {
      const stats = await Ananke.stat(absolutePath);
      if (stats) lines.push(`占用：${await Ananke.measure(stats.size, true)}`);
    }

    const constraints = [];
    const isUserBanned = MiaoPluginMBT._userBanSet.has(relativePath);
    const isPurified = await MiaoPluginMBT.QueryBanState(relativePath, Hades);
    if (isUserBanned) constraints.push("❌封禁");
    if (isPurified && !isUserBanned) constraints.push("🌱净化");
    if (constraints.length > 0) lines.push(`约束:  ${constraints.join("     ")}`);

    msgNode.push(lines.join("\n"));
    return msgNode;
  };

  const Paginate_Forward = async (e, data) => {
    const isTag = data.type === "tag";
    const isChar = data.type === "character";
    if (!isTag && !isChar) return true;

    const Hades = Resolve_Hades(ctx, e?.logger);
    const cerberus = Cerberus.getInstance();
    const items = Array.isArray(data.items) ? data.items : [];
    const subjectName = isTag ? data.title : data.primaryName;
    if (items.length === 0) return Pheme.emptyResult(e, data.type, subjectName);

    const isOneBot = MBTAdapterEnv.isOneBotFamily(e);
    const itemsPerBatch = isOneBot ? 8 : 28;
    const sleepInterval = isOneBot ? 2000 : 1000;
    const itemCount = items.length;
    const pageCount = Math.ceil(itemCount / itemsPerBatch);

    const waitMsg = isTag
      ? pageCount > 1
        ? `${data.title} (共 ${itemCount} 张)，将分 ${pageCount} 批发送，请稍候...`
        : `收到！正在查找 ${data.title} 的图片，共 ${itemCount} 张...`
      : pageCount > 1
        ? `正在为『${data.primaryName}』整理 ${itemCount} 张图片，将分 ${pageCount} 批发送，请稍候...`
        : `正在为『${data.primaryName}』整理 ${itemCount} 张图片...`;
    await Pheme.wait(e, waitMsg);

    const titleSeg = isChar ? await Build_Title_Prefix(data) : null;

    for (let batchNum = 1; batchNum <= pageCount; batchNum++) {
      await cerberus.breath(batchNum);
      const startIndex = (batchNum - 1) * itemsPerBatch;
      const activeBatch = items.slice(startIndex, startIndex + itemsPerBatch);
      const rangeText = `${startIndex + 1}-${Math.min(startIndex + activeBatch.length, itemCount)} / ${itemCount} 张`;
      const contSuffix = batchNum === 1 ? "" : "(续)";
      const firstNodeText = isTag ? `${data.title}${contSuffix} (${rangeText})` : `查看『${data.primaryName}』${contSuffix} (${rangeText})`;
      const forwardTitle = isTag
        ? `${data.title} (${batchNum}/${pageCount})`
        : titleSeg
          ? [titleSeg, ` [${data.primaryName}] 图库详情 (${batchNum}/${pageCount})`]
          : `[${data.primaryName}] 图库详情 (${batchNum}/${pageCount})`;

      const forwardList = [firstNodeText];
      for (let i = 0; i < activeBatch.length; i++) {
        forwardList.push(await Build_Forward_Item(activeBatch[i], startIndex + i + 1, isChar, Hades));
      }

      if (forwardList.length > 1) {
        const ok = await Pheme.forward(e, forwardList, forwardTitle);
        if (!ok) {
          Hades.W(`第 ${batchNum}/${pageCount} 批合并转发发送失败`);
          await Pheme.send(e, `第 ${batchNum}/${pageCount} 批没发出去，可以再发一次指令重看。`).catch(() => {});
        }
        await common.sleep(sleepInterval);
      }
    }
    return true;
  };

  const Render_Dashboard = async (e, stats) => {
    const Hades = Resolve_Hades(ctx, e?.logger);
    const imgBuffer = await Morpheus.shot("Search", {
      tplName: "tools/search_helper.html",
      data: {
        gameData: stats,
        tags: Object.keys(Valid_Tags).sort(),
        secTags: MiaoPluginMBT._SecTagsCache,
        RenderWidth: 556
      },
      logger: Hades,
      width: 556,
      pageBoundingRect: { selector: "body" },
      Transparent_Background: true
    });
    if (imgBuffer) await Pheme.img(e, imgBuffer, "查询面板图片发送失败，已切换文本模式。", Hades);
    else await Pheme.genFail(e, "search");
    return true;
  };

  const Trigger_Map_Gen = async (e, logger) => {
    const Hades = Resolve_Hades(ctx, logger);
    const mapTile = mapTileOf();
    const tasks = [
      { key: "gs", width: 1412 },
      { key: "sr", width: 1460 },
      { key: "zzz", width: 1060, optional: true },
      { key: "waves", width: 1012, optional: true }
    ];
    const generatedImgs = [];

    for (const task of tasks) {
      if (task.optional) {
        const targetPluginPath = task.key === "zzz" ? MiaoPluginMBT.Paths.ZZZPluginPath : MiaoPluginMBT.Paths.WavesPluginPath;
        if (!targetPluginPath || !(await Ananke.Audit(targetPluginPath))) continue;
      }
      const imgBuffer = await mapTile?.render?.(task.key, task.width, Hades);
      if (imgBuffer) {
        generatedImgs.push(MiaoPluginMBT.ToImgSeg(imgBuffer));
        if (generatedImgs.length < tasks.length) await common.sleep(300);
      }
    }

    if (generatedImgs.length > 0) {
      if (generatedImgs.length === 1) {
        await Pheme.send(e, generatedImgs[0]);
      } else {
        try {
          await Pheme.forward(e, generatedImgs, "咕咕牛图库地图总览");
          await common.sleep(1500);
        } catch {
          for (const img of generatedImgs) {
            await Pheme.send(e, img);
            await common.sleep(500);
          }
        }
      }
    }
  };

  const CheckStatus = async (e, rawLogger) => {
    const repo1Exists = await MiaoPluginMBT.ICI();
    if (!repo1Exists) return Pheme.noRepo(e);
    const Hades = Resolve_Hades(ctx, rawLogger);
    const tianshu = tianshuOf();
    const docHub = docHubOf();

    try {
      const context = await Nomos.getContext();
      const activeRepos = Nomos.ScanQueue(MiaoPluginMBT.Paths, MiaoPluginMBT.MBTConfig, context);
      const auditPromises = activeRepos.map((repo) => Ananke.Audit(repo.gitPath).then((exists) => (exists ? { ...repo, exists } : null)));
      const scanRepos = (await Promise.all(auditPromises)).filter(Boolean).map((r) => ({ name: String(r.num), path: r.path, exists: true }));
      const statsCache = await Promise.resolve()
        .then(() => tianshu?.ReadStats?.({ ttlMs: DFC?.Repo_Stats_TTL }))
        .catch(() => null);
      const cachedRepos = statsCache?.stats ?? {};
      const Cached_Git_Size = (name) => {
        const measured = Number(cachedRepos[`git:${name}`]?.size) || 0;
        if (measured > 0) return measured;
        return Number(cachedRepos[name]?.gitSize) || 0;
      };
      const worker = await ctx.loadHarma();
      const repoTasks = scanRepos.map((r) => Promise.all([tianshu?.ResolveGitNode?.(r.path) ?? "未知", Nomos.getRepoStatus(r.path).then((res) => res.sha.slice(0, 15))]));
      const scanBudgetMs = Math.max(1000, Number(DFC?.Status_Scan_Budget_Ms) || 8000);
      const scanTask = Promise.resolve()
        .then(() => worker.run("SCAN_STATS", scanRepos))
        .then((res) => ({ res }))
        .catch(() => ({ res: null }));
      const scanBounded = Promise.race([
        scanTask,
        new Promise((resolve) => {
          const timer = setTimeout(() => resolve({ res: null }), scanBudgetMs);
          timer.unref?.();
        })
      ]);

      const [scanOutcome, diskStats, robotSizeRaw, installStats, ...repoResults] = await Promise.all([
        scanBounded,
        statfs(MiaoPluginMBT.Paths.YzPath).catch(() => ({ blocks: 0, bsize: 0, bfree: 0 })),
        MiaoPluginMBT.CachedRobotSize(Hades),
        Ananke.stat(MiaoPluginMBT.Paths.MountRepoPath).catch(() => null),
        ...repoTasks
      ]);
      const scanResults = scanOutcome?.res ?? {};

      const Universe = Nomos.Universe;
      const keyDir = {};
      for (const [k, v] of Object.entries(Universe)) keyDir[v.dirName] = k;

      const statsData = {
        meta: { roles: 0, images: 0, games: {}, gameRoles: {} },
        scan: {
          roles: 0,
          images: 0,
          gameImages: {},
          gameRoles: {},
          gameSizes: {},
          gameSizesFormatted: {},
          size: 0,
          gitSize: 0,
          filesSize: 0,
          sizeFormatted: "0 B",
          gitSizeFormatted: "0 B",
          filesSizeFormatted: "0 B"
        },
        repos: {}
      };

      Object.values(Universe).forEach((meta) => {
        const cnName = meta.name;
        statsData.scan.gameImages[cnName] = 0;
        statsData.scan.gameRoles[cnName] = 0;
        statsData.scan.gameSizes[cnName] = 0;
        statsData.scan.gameSizesFormatted[cnName] = "0 B";
      });

      let gitWorkingSize = 0;
      let scanKnownCount = 0;
      let gitKnownCount = 0;
      scanRepos.forEach((repo, index) => {
        const data = scanResults[repo.name] || null;
        const [nodeName, currentSha] = repoResults[index] || ["未知", "N/A"];
        const scanKnown = Boolean(data?.summary);
        const gitSize = Cached_Git_Size(repo.name);
        if (scanKnown) scanKnownCount++;
        if (gitSize > 0) {
          gitKnownCount++;
          gitWorkingSize += gitSize;
        }

        statsData.repos[repo.name] = {
          name: [Repo1, Repo2, Repo3, Repo4][parseInt(repo.name, 10) - 1],
          nodeName,
          sha: currentSha,
          exists: true,
          filesSize: scanKnown ? data.summary.filesSize : 0,
          gitSize,
          filesSizeFormatted: "计算中...",
          gitSizeFormatted: "计算中...",
          sizeFormatted: "计算中..."
        };

        if (!scanKnown) return;
        for (const [dirName, gameStats] of Object.entries(data.games || {})) {
          const gameKey = keyDir[dirName];
          if (gameKey) {
            const cnName = Universe[gameKey].name;
            statsData.scan.gameRoles[cnName] += gameStats.roles;
            statsData.scan.gameImages[cnName] += gameStats.images;
            statsData.scan.gameSizes[cnName] += gameStats.size;
            statsData.scan.roles += gameStats.roles;
            statsData.scan.images += gameStats.images;
            statsData.scan.filesSize += gameStats.size;
          }
        }
      });

      const fmtTasks = [];
      for (const cnName of Object.keys(statsData.scan.gameSizes)) {
        fmtTasks.push(Ananke.measure(statsData.scan.gameSizes[cnName], true).then((s) => (statsData.scan.gameSizesFormatted[cnName] = s)));
      }
      for (const repoName of Object.keys(statsData.repos)) {
        const r = statsData.repos[repoName];
        const scanKnown = Boolean(scanResults[repoName]?.summary);
        const gitKnown = Cached_Git_Size(repoName) > 0;
        if (scanKnown) fmtTasks.push(Ananke.measure(r.filesSize, true).then((s) => (r.filesSizeFormatted = s)));
        if (gitKnown) fmtTasks.push(Ananke.measure(r.gitSize, true).then((s) => (r.gitSizeFormatted = s)));
        if (scanKnown && gitKnown) fmtTasks.push(Ananke.measure(r.filesSize + r.gitSize, true).then((s) => (r.sizeFormatted = s)));
      }
      statsData.scan.gitSize = gitWorkingSize;
      statsData.scan.size = statsData.scan.filesSize + gitWorkingSize;
      if (scanKnownCount > 0) fmtTasks.push(Ananke.measure(statsData.scan.filesSize, true).then((s) => (statsData.scan.filesSizeFormatted = s)));
      if (gitKnownCount > 0) {
        fmtTasks.push(Ananke.measure(gitWorkingSize, true).then((s) => (statsData.scan.gitSizeFormatted = s)));
        if (scanKnownCount > 0) fmtTasks.push(Ananke.measure(statsData.scan.size, true).then((s) => (statsData.scan.sizeFormatted = s)));
      }
      const robotSize = robotSizeRaw;
      let robotSizeFormatted = "计算中...";
      if (robotSize > 0) fmtTasks.push(Ananke.measure(robotSize, true).then((s) => (robotSizeFormatted = s)));
      await Promise.all(fmtTasks);

      if (MiaoPluginMBT._MetaCache) {
        statsData.meta.images = MiaoPluginMBT._MetaCache.length;
        const roleSet = new Set();
        const gameRoleSets = {};
        Object.values(Universe).forEach((m) => (gameRoleSets[m.name] = new Set()));
        MiaoPluginMBT._MetaCache.forEach((item) => {
          if (item.CREName) {
            roleSet.add(item.CREName);
            const gameKey = keyDir[item.storagebox_type];
            if (gameKey) {
              const cnName = Universe[gameKey].name;
              statsData.meta.games[cnName] = (statsData.meta.games[cnName] || 0) + 1;
              gameRoleSets[cnName].add(item.CREName);
            }
          }
        });
        statsData.meta.roles = roleSet.size;
        Object.entries(gameRoleSets).forEach(([k, v]) => (statsData.meta.gameRoles[k] = v.size));
      }

      const diskSize = diskStats.blocks * diskStats.bsize;
      const diskFree = diskStats.bfree * diskStats.bsize;
      const diskUsed = diskSize - diskFree;
      let installationTime = "N/A";
      let insDaysText = "";
      if (installStats) {
        installationTime = new Date(installStats.birthtime).toLocaleString("zh-CN", { hour12: false });
        insDaysText = Math.floor((Date.now() - installStats.birthtimeMs) / 86400000).toString();
      }

      const corpusSize = statsData.scan.filesSize;
      const pluginSize = statsData.scan.size;
      const footprint = {};
      for (const [key, meta] of Object.entries(Universe)) {
        const cnName = meta.name;
        footprint[key] = {
          percentage: corpusSize > 0 ? (((statsData.scan.gameSizes[cnName] || 0) / corpusSize) * 100).toFixed(2) : 0,
          size: {
            raw: statsData.scan.gameSizes[cnName] || 0,
            display: statsData.scan.gameSizesFormatted[cnName]
          }
        };
      }
      footprint.HostPlugin = {
        percentage: robotSize > 0 ? ((pluginSize / robotSize) * 100).toFixed(2) : 0,
        sizeFormatted: await Ananke.measure(pluginSize, true)
      };
      footprint.Contents = { raw: corpusSize, display: statsData.scan.filesSizeFormatted };
      footprint.GitCache = { raw: gitWorkingSize, display: statsData.scan.gitSizeFormatted };
      footprint.Occupancy = { raw: pluginSize, display: statsData.scan.sizeFormatted };

      const filterMod = filterOf();
      const hotSnap = HotModule?.snapshot?.() ?? {};
      const panelSnap = panelOf()?.snapshot?.() ?? {};
      const panelApiOn = getPanelApi?.()?.snapshot?.()?.enabled === true;
      const panelMode = panelSnap.mode || Nomos.PanelMode || "M0";
      const panelComposite = panelMode === "M0" ? "M0" : panelApiOn ? `${panelMode}+M0` : panelMode;
      const panelModeTextMap = { M2: "动态注入", M1: "创建副本", M0: "空载运行" };
      const panelModeText = panelModeTextMap[panelMode] ?? "空载运行";

      const Resolve_Module_Card = (key, title, code, readyHint, iconKey) => {
        const entry = hotSnap[key];
        const hmrGen = entry?.gen ?? entry?.moiraiGen ?? 0;
        if (!entry) return { key, title, code, iconKey, hmrGen: 0, stateClass: "is-err", stateText: "未加载", hintText: "请检查" };
        if (entry.restartRequired) return { key, title, code, iconKey, hmrGen, stateClass: "is-warn", stateText: "需重启", hintText: "待重载" };
        if (entry.loaded) return { key, title, code, iconKey, hmrGen, stateClass: "is-ready", stateText: "已加载", hintText: readyHint };
        return { key, title, code, iconKey, hmrGen, stateClass: "is-standby", stateText: "待命", hintText: "按需启用" };
      };

      const panelCard = (() => {
        const entry = hotSnap.panel;
        const hmrGen = entry?.gen ?? entry?.moiraiGen ?? 0;
        if (entry?.restartRequired) return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen, stateClass: "is-warn", stateText: "需重启", hintText: "待重载" };
        if (entry?.loaded || panelSnap.status === "ready") {
          return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen, stateClass: "is-ready", stateText: "已加载", hintText: `${panelComposite} · ${panelModeText}` };
        }
        if (entry) return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen, stateClass: "is-standby", stateText: "待命", hintText: "按需启用" };
        return { key: "panel", title: "面板图供给", code: "PANEL", iconKey: "panel", hmrGen: 0, stateClass: "is-err", stateText: "未加载", hintText: "请检查" };
      })();

      const extEntries = Object.entries(hotSnap).filter(([k]) => k.startsWith("ext:"));
      const extTotal = Math.max(extEntries.length, Number(getExtensionCount?.() ?? 0));
      const extRestart = extEntries.filter(([, v]) => v?.restartRequired).length;
      const extReady = extEntries.filter(([, v]) => v?.loaded && !v?.restartRequired).length;
      const extHmrGen = extEntries.reduce((max, [, v]) => Math.max(max, v?.gen ?? v?.moiraiGen ?? 0), 0);
      const extCard =
        extTotal === 0
          ? { key: "ext", title: "扩展挂载", code: "EXT: 0", iconKey: "ext", hmrGen: 0, stateClass: "is-standby", stateText: "待命", hintText: "待挂载" }
          : extRestart > 0
            ? { key: "ext", title: "扩展挂载", code: `EXT: ${extTotal}`, iconKey: "ext", hmrGen: extHmrGen, stateClass: "is-warn", stateText: `${extRestart} 需重启`, hintText: "待重载" }
            : extReady > 0
              ? { key: "ext", title: "扩展挂载", code: `EXT: ${extTotal}`, iconKey: "ext", hmrGen: extHmrGen, stateClass: "is-ready", stateText: "已挂载", hintText: "已启用" }
              : { key: "ext", title: "扩展挂载", code: `EXT: ${extTotal}`, iconKey: "ext", hmrGen: extHmrGen, stateClass: "is-err", stateText: "未加载", hintText: "请检查" };

      const submodules = [
        panelCard,
        Resolve_Module_Card("gitnotice", "仓库推送", "GITNOTICE", "运行中", "gitnotice"),
        Resolve_Module_Card("aphrodite", "图站鉴赏", "APHRODITE", "运行中", "aphrodite"),
        Resolve_Module_Card("auster", "全球天气", "AUSTER", "运行中", "auster"),
        Resolve_Module_Card("tyche", "大盘交易", "TYCHE", "运行中", "tyche"),
        extCard
      ];

      const yunzaiDiskPercentage = diskUsed > 0 ? ((robotSize / diskUsed) * 100).toFixed(2) : "0.00";
      const yunzaiBarWidth = diskUsed > 0 ? Math.min(100, Math.max(2, Number(((robotSize / diskUsed) * 100).toFixed(2)))).toFixed(2) : "0";

      const mStatus = Morpheus?.status?.() ?? {};
      const backendRaw = String(mStatus.backend || "shotium").toLowerCase();
      const activeBackendLabel = backendRaw === "puppeteer" ? "Puppeteer" : "Shotium";
      const shotiumState = mStatus.shotiumUnavailable
        ? { stateClass: "is-err", stateText: "不可用" }
        : mStatus.shotiumReleaseFailed
          ? { stateClass: "is-warn", stateText: "降级" }
          : mStatus.shotiumAlive
            ? { stateClass: "is-ready", stateText: "在线" }
            : { stateClass: "is-standby", stateText: "待命" };
      const pupState = mStatus.degraded && !mStatus.shotiumReleaseFailed
        ? { stateClass: "is-warn", stateText: "降级" }
        : mStatus.browserAlive
          ? { stateClass: "is-ready", stateText: "在线" }
          : { stateClass: "is-standby", stateText: "待命" };
      const renderEngine = {
        activeBackendLabel,
        shotium: {
          ...shotiumState,
          sinceRelease: Number(mStatus.shotiumSinceRelease ?? 0),
          releaseEvery: Number(mStatus.shotiumReleaseEvery ?? 100),
          releaseCount: Number(mStatus.shotiumReleaseCount ?? 0),
          activeShots: Number(mStatus.shotiumActiveShots ?? 0)
        },
        puppeteer: {
          ...pupState,
          shotCount: Number(mStatus.shotCount ?? 0),
          threshold: Number(mStatus.shotThreshold ?? 200),
          generation: Number(mStatus.generation ?? 0),
          activePages: Number(mStatus.activePages ?? 0)
        }
      };

      const viewProps = {
        stats: statsData,
        config: {
          pflLevel: MiaoPluginMBT.MBTConfig.PFL_Ops ?? DFC.PFL_Ops,
          pflDesc: PFL.getDescription(MiaoPluginMBT.MBTConfig.PFL_Ops ?? DFC.PFL_Ops),
          aiStatusText: (MiaoPluginMBT.MBTConfig.Ai ?? true) ? "开启" : "关闭",
          aiEnabled: MiaoPluginMBT.MBTConfig.Ai ?? true,
          easterEggStatusText: (MiaoPluginMBT.MBTConfig.EasterEgg ?? true) ? "开启" : "关闭",
          easterEggEnabled: MiaoPluginMBT.MBTConfig.EasterEgg ?? true,
          layoutStatusText: (MiaoPluginMBT.MBTConfig.layout ?? true) ? "开启" : "关闭",
          layoutEnabled: MiaoPluginMBT.MBTConfig.layout ?? true,
          installationTime,
          insDaysText,
          remoteBansCount: MiaoPluginMBT._remoteBanCount || filterMod?.remoteBanCount || 0,
          activeBans: MiaoPluginMBT._activeBanSet?.size ?? 0,
          userBans: MiaoPluginMBT._userBanSet?.size ?? 0,
          purifiedBans: Math.max(0, (MiaoPluginMBT._activeBanSet?.size ?? 0) - (MiaoPluginMBT._userBanSet?.size ?? 0))
        },
        diskChartData: {
          size: diskSize,
          usedSize: diskUsed,
          freeSize: diskFree,
          sizeFormatted: await Ananke.measure(diskSize, true),
          usedSizeFormatted: await Ananke.measure(diskUsed, true),
          freeSizeFormatted: await Ananke.measure(diskFree, true),
          usedPercentage: diskSize > 0 ? ((diskUsed / diskSize) * 100).toFixed(2) : 0,
          chartValues: [diskUsed, diskFree]
        },
        Footprint: footprint,
        robotChartData: {
          size: { raw: robotSize, display: robotSizeFormatted },
          sizeFormatted: robotSizeFormatted,
          diskPercentage: yunzaiDiskPercentage,
          diskBarWidth: yunzaiBarWidth
        },
        submodules,
        renderEngine,
        JSON,
        Date
      };

      const imgBuffer = await Morpheus.shot("Status", {
        tplName: "tools/status.html",
        data: viewProps,
        logger: Hades,
        width: 670,
        pageBoundingRect: { selector: "body" },
        MorpheusSignal: true,
        Transparent_Background: true
      });
      if (imgBuffer) await Pheme.img(e, imgBuffer, "状态面板图片发送失败已文本回执。", Hades);
      else await Pheme.genFail(e, "status");

      await Pheme.quote(e, await MiaoPluginMBT._EngineDigest(Hades));
      await Trigger_Map_Gen(e, Hades);
    } catch (error) {
      await docHub?.report?.(e, "咕咕牛状态或地图", error);
    }
    return true;
  };

  const QueryData = async (e, rawLogger) => {
    if (!(await MiaoPluginMBT.ICI())) return Pheme.noRepo(e);
    const Hades = Resolve_Hades(ctx, rawLogger);
    const tianshu = tianshuOf();

    try {
      const msg = e.msg.replace(/^#咕咕牛查看\s*/i, "").trim();
      const data = await tianshu?.Search?.(msg);
      if (!data) return true;
      if (data.type === "dashboard") return Render_Dashboard(e, data.stats);

      if (!(await MiaoPluginMBT.OpsGate(e, "QueryData"))) return true;
      if (data.type === "help") return Pheme.quote(e, "想看哪个角色？格式：#咕咕牛查看 角色名/游戏名/标签，比如 #咕咕牛查看 原神 火");
      if (data.type === "empty") return Pheme.quote(e, data.msg);
      if (data.type === "game_group") {
        await Pheme.wait(e, `收到！将发送 ${data.title} 的 ${data.items.length} 个角色图库...`);
        const cerberus = Cerberus.getInstance();
        for (const charName of data.items) {
          await cerberus.breath(10);
          const charData = await tianshu?.Search?.(charName);
          if (charData && charData.type === "character") await Paginate_Forward(e, charData);
        }
        return true;
      }
      await Paginate_Forward(e, data);
      return true;
    } catch (error) {
      Hades.E(`查看图库异常:`, error);
      await docHubOf()?.report?.(e, "查看图库", error, "", Hades);
      return true;
    }
  };

  const VisSplashes = async (e, rawLogger) => {
    const canContinue = await MiaoPluginMBT.OpsGate(e, "VisSplashes");
    if (!canContinue) return true;

    const match = e.msg.match(/^#可视化\s*(.+)$/i);
    if (!match?.[1]) return Pheme.quote(e, "想可视化哪个角色？格式：#可视化 角色名");
    const roleNameInput = match[1].trim();

    let primaryName = "";
    const Hades = Resolve_Hades(ctx, rawLogger);
    const tianshu = tianshuOf();
    const docHub = docHubOf();

    try {
      const aliasResult = await tianshu?.NormalizeName?.(roleNameInput);
      primaryName = aliasResult?.mainName || roleNameInput;

      const panel = panelOf();
      let poolImages = [];
      if (panel?.snapshot?.().mode === "M2" && typeof panel?.roleImages === "function") {
        const result = await panel.roleImages(primaryName);
        if (result?.mode === "M2" && Array.isArray(result.items)) poolImages = result.items;
      }

      let roleFolderPath = null;
      for (const targetDir of getCreTargets()) {
        if (!targetDir) continue;
        const potentialPath = path.join(targetDir, primaryName);
        if (await Ananke.Audit(potentialPath)) {
          roleFolderPath = potentialPath;
          break;
        }
      }

      if (!roleFolderPath && poolImages.length === 0) {
        Hades.W(`没有找到角色文件夹: ${primaryName}`);
        return Pheme.emptyResult(e, "role", primaryName);
      }

      let allImgFiles = [];
      if (roleFolderPath) {
        try {
          const entries = await Ananke.readDir(roleFolderPath);
          allImgFiles = entries
            .filter((entry) => entry.isFile() && Vis_Supported_Exts.has(path.extname(entry.name).toLowerCase()))
            .map((entry) => ({ fileName: entry.name, absolute: path.join(roleFolderPath, entry.name) }));
        } catch (readErr) {
          if (poolImages.length === 0) {
            Hades.E(`读取角色文件夹失败: ${roleFolderPath}`, readErr);
            await docHub?.report?.(e, `可视化角色 ${primaryName}`, readErr, "读取角色文件夹失败");
            return true;
          }
        }
      }
      const fileKeys = new Set(allImgFiles.map(item => item.fileName.toLowerCase()));
      for (const item of poolImages) {
        const fileName = String(item?.fileName ?? "");
        const absolute = String(item?.absolute ?? "");
        const key = fileName.toLowerCase();
        if (!absolute || !Vis_Supported_Exts.has(path.extname(fileName).toLowerCase()) || fileKeys.has(key)) continue;
        fileKeys.add(key);
        allImgFiles.push({ fileName, absolute });
      }

      if (allImgFiles.length === 0) {
        Hades.W(`角色文件夹没有可用图片: ${roleFolderPath}`);
        return Pheme.emptyResult(e, "folder", primaryName);
      }

      allImgFiles.sort((a, b) => {
        const numA = parseInt(a.fileName.match(/(\d+)\.\w+$/)?.[1] || "0", 10);
        const numB = parseInt(b.fileName.match(/(\d+)\.\w+$/)?.[1] || "0", 10);
        return numA === numB ? a.fileName.localeCompare(b.fileName) : numA - numB;
      });

      const Page_Size = MBTPagination.getPageSize("Vis");
      const splashCount = allImgFiles.length;
      const pageCount = Math.ceil(splashCount / Page_Size);
      const pageCountNum = pageCount === 1 ? 2 : pageCount;

      const waitMsg = pageCount > 1
        ? `[${primaryName}] 的图片过多 (共 ${splashCount} 张)，将分 ${pageCount} 批生成预览，请注意查收...`
        : `[${primaryName}] 有 ${splashCount} 张面板图，正在生成可视化预览...`;
      await Pheme.wait(e, waitMsg);
      await common.sleep(500);

      const pluginRolePath = toPosix(roleFolderPath ?? allImgFiles[0]?.absolute ?? "").toLowerCase();
      const origins = [
        [toPosix(MiaoPluginMBT.Paths.MiaoPluginPath).toLowerCase(), "Miao-Plugin", "miao"],
        [toPosix(MiaoPluginMBT.Paths.ZZZPluginPath).toLowerCase(), "ZZZ-Plugin", "zzz"],
        [toPosix(MiaoPluginMBT.Paths.WavesPluginPath).toLowerCase(), "Waves-Plugin", "waves"]
      ];
      const matchedOrigin = origins.find(([root]) => pluginRolePath.startsWith(root));
      const originPlugin = matchedOrigin ? matchedOrigin[1] : null;
      const originPluginKey = matchedOrigin ? matchedOrigin[2] : null;

      let folderSizeBytes = 0;
      if (poolImages.length > 0) {
        for (const item of allImgFiles) {
          const stats = await stat(item.absolute).catch(() => null);
          if (stats?.isFile()) folderSizeBytes += Number(stats.size ?? 0);
        }
      } else {
        folderSizeBytes = await Ananke.measure(roleFolderPath);
      }
      const folderSizeFormatted = await Ananke.measure(folderSizeBytes, true);
      const totalDigits = String(splashCount).split("");

      for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
        await MiaoPluginMBT.OpsGate(e, "VisRoleSplashes_Page");
        const startIndex = (pageNum - 1) * Page_Size;
        const currentFiles = allImgFiles.slice(startIndex, startIndex + Page_Size);
        const visCharacterData = currentFiles.map((item, index) => ({
          fileName: item.fileName.replace(/\.\w+$/, ""),
          filePath: toFileUrl(item.absolute),
          originalIndex: startIndex + index,
          isGu: /gu/i.test(item.fileName)
        }));

        const imgBuffer = await Morpheus.shot(`Vis-${primaryName}-P${pageNum}`, {
          tplName: "filter/visualize.html",
          data: {
            CREName: primaryName,
            characterName: primaryName,
            images: visCharacterData,
            batchNum: pageNum,
            pageCount: pageCountNum,
            totalPages: pageCount,
            odometer: totalDigits,
            originPlugin,
            originPluginKey,
            folderSize: folderSizeFormatted
          },
          logger: Hades,
          navOpts: { waitUntil: "load", timeout: 45000 },
          width: 1044,
          pageBoundingRect: { selector: "body" },
          Transparent_Background: true
        });

        if (imgBuffer) await Pheme.img(e, imgBuffer, "角色可视化图片发送失败已文本回执。", Hades);
        else await Pheme.quote(e, `⛔ 第 ${pageNum}/${pageCount} 部分没生成出来，详情可以看后台日志。`);

        if (pageNum < pageCount) await common.sleep(1000);
      }
    } catch (error) {
      Hades.E(`处理角色 '${roleNameInput}' 时发生顶层错误:`, error);
      await docHub?.report?.(e, `可视化角色 ${roleNameInput}`, error);
    }
    return true;
  };

  const Src_Id = (source) => {
    const keys = Object.keys(source ?? {});
    const i = keys.indexOf("url");
    const v = i >= 0 ? source[keys[i + 1]] : null;
    return v === null || v === undefined || String(v).trim() === "" ? null : String(v);
  };

  const Find_Meta = async (fileName, type = "") => {
    try {
      const cache = await MiaoPluginMBT.ImgMetaAC();
      const target = String(fileName ?? "").toLowerCase();
      if (!Array.isArray(cache) || !target) return null;
      const prefer = { miao: ["gs-character", "sr-character"], zzz: ["zzz-character"], waves: ["waves-character"] }[type] ?? [];
      const matched = cache.filter((item) => path.basename(toPosix(item?.path ?? "")).toLowerCase() === target);
      return matched.find((item) => !prefer.length || prefer.includes(item.storagebox_type)) ?? matched[0] ?? null;
    } catch {
      return null;
    }
  };

  const Src_Line = (meta) => {
    const src = meta?.source;
    if (!src || typeof src !== "object") return null;
    const id = Src_Id(src);
    const url = typeof src.url === "string" ? src.url.trim() : "";
    const lines = [src.platform && `来源: ${src.platform}`, id && `ID: ${id}`, url && `链接: ${url}`].filter(Boolean);
    return lines.length ? lines.join("\n") : null;
  };

  const Preempt = async (e, sourceMsgId, presetKeys = null) => {
    const _cfg = MiaoPluginMBT.MBTConfig || {};
    if (!(_cfg.Preempt ?? DFC.Preempt)) return true;
    const keyTemplates = Array.isArray(_cfg.PreemptKeys) && _cfg.PreemptKeys.length > 0 ? _cfg.PreemptKeys : DFC.PreemptKeys;
    const ProbeKeys = Array.isArray(presetKeys) && presetKeys.length > 0 ? presetKeys : keyTemplates.map((tpl) => {
      const key = String(tpl).replaceAll("{msgId}", sourceMsgId);
      const type = key.includes("miao:original-picture:") ? "miao" : key.includes("ZZZ:PANEL:IMAGE:") ? "zzz" : key.includes("waves:originpic:") ? "waves" : "unknown";
      return { key, type };
    });
    for (const { key, type } of ProbeKeys) {
      if (type === "unknown") continue;
      try {
        const dataJson = await redis.get(key);
        if (!dataJson) continue;
        let imgPathEncoded = "";
        if (type === "miao") imgPathEncoded = JSON.parse(dataJson).img || "";
        else if (type === "zzz") imgPathEncoded = dataJson;
        else if (type === "waves") imgPathEncoded = (JSON.parse(dataJson).img || [])[0] || "";
        if (!imgPathEncoded) continue;
        const imgPath = decodeURIComponent(imgPathEncoded);
        const fileName = path.basename(imgPath);
        let absolutePath;
        if (imgPath.startsWith("http")) absolutePath = imgPath;
        else if (type === "miao") absolutePath = path.join(MiaoPluginMBT.Paths.YzPath, "plugins", "miao-plugin", "resources", imgPath);
        else if (type === "zzz") absolutePath = path.join(MiaoPluginMBT.Paths.Target.ZZZCRE, imgPath);
        else if (type === "waves") absolutePath = path.join(MiaoPluginMBT.Paths.Target.WavesCRE, imgPath);
        else continue;
        if (!fileName.toLowerCase().includes("gu")) return false;
        try {
          const CREName = fileName.replace(/Gu\d+\.webp$/i, "");
          const promptText = `输入#咕咕牛查看${CREName}可以看图库全部图片`;
          const imgSegment = MiaoPluginMBT.ToImgSeg(absolutePath);
          const sourceLine = Src_Line(await Find_Meta(fileName, type));
          const forwardList = sourceLine ? [promptText, sourceLine, imgSegment] : [promptText, imgSegment];
          await Pheme.forward(e, forwardList, `原图 - ${fileName}`);
          await common.sleep(300);
          await Pheme.send(e, segment.at(e.user_id), false);
        } catch {
          await Pheme.quote(e, `无法获取原图，请稍后再试。`);
        }
        return true;
      } catch {}
    }
    return false;
  };

  const Read_Rows = async (logger) => {
    try {
      const raw = await Ananke.readFile(path.join(MiaoPluginMBT.Paths.MountRepoPath, "CowCoo", "data", "AssetData.json"), "utf8");
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      Resolve_Hades(ctx, logger).E(`读取图库索引失败:`, err);
      return [];
    }
  };

  const SnapIndex = async (logger) => {
    const gids = new Set();
    const paths = new Set();
    const hashes = new Set();
    for (const item of await Read_Rows(logger)) {
      if (item?.gid) gids.add(String(item.gid));
      if (item?.path) paths.add(toPosix(item.path).toLowerCase());
      if (item?.attributes?.phash) hashes.add(String(item.attributes.phash));
    }
    return { gids, paths, hashes };
  };

  const Pick_Shots = async (reportResults, preIndex, logger) => {
    if (!preIndex) return [];
    const Hades = Resolve_Hades(ctx, logger);
    const rows = await Read_Rows(Hades);
    const byPath = new Map(rows.map((item) => [toPosix(item?.path ?? "").toLowerCase(), item]));
    const dirNames = Nomos.DirNames;
    const shots = [];
    for (const repo of reportResults ?? []) {
      if (!repo?.repoPath) continue;
      for (const raw of repo.changedFiles ?? []) {
        const rel = toPosix(raw);
        if (!Img_Re.test(rel) || rel === "咕咕牛图库管理器.js" || rel.startsWith("CowCoo/")) continue;
        if (!dirNames.some((d) => rel.startsWith(`${d}/`))) continue;
        const lower = rel.toLowerCase();
        const item = byPath.get(lower);
        const isOld =
          preIndex.paths.has(lower) ||
          (item?.gid ? preIndex.gids.has(String(item.gid)) : false) ||
          (item?.attributes?.phash ? preIndex.hashes.has(String(item.attributes.phash)) : false);
        if (!isOld) shots.push({ rel, abs: path.join(repo.repoPath, rel), item });
      }
    }
    return shots;
  };

  const Send_Shots = async (e, isScheduled, shots, logger) => {
    if (!shots?.length) return false;
    const Hades = Resolve_Hades(ctx, logger);
    const forwardList = [];
    let shotIndex = 0;
    for (const { rel, abs, item } of shots) {
      if (item?.attributes?.isBan === true) continue;
      const fileName = path.basename(rel);
      const imgSeg = MiaoPluginMBT.ToImgSeg(abs, { audit: true, fallbackText: `[图片无法加载: ${fileName}]` });
      if (!imgSeg) continue;
      shotIndex++;
      const textInfoLines = [`${shotIndex}. ${fileName}`];
      if (item?.attributes?.rated === "r18") textInfoLines.push("分级：R18");
      else if (item?.attributes?.rated === "p18") textInfoLines.push("分级：P18");
      const stats = await Ananke.stat(abs);
      if (stats) textInfoLines.push(`体积：${await Ananke.measure(stats.size, true)}`);
      forwardList.push([imgSeg, textInfoLines.join("\n")]);
    }
    if (forwardList.length === 0) return false;
    const shotCount = forwardList.length;
    forwardList.unshift(`咕咕牛本次更新了 ${shotCount} 张面板图，以下是本次的更新内容：`);
    await common.sleep(1500);
    const title = `咕咕牛图库新增 - ${shotCount} 张`;
    if (!isScheduled && e) {
      const ok = await Pheme.forward(e, forwardList, title);
      if (!ok) {
        Hades.W(`面板图合并转发发送失败 (共 ${shotCount} 张)`);
        await Pheme.send(e, "这次的更新面板图没发出去，可以再发一次 #更新咕咕牛。").catch(() => {});
      }
      return ok;
    }
    await MiaoPluginMBT.Oshirase(await common.makeForwardMsg(e, forwardList, title), e, 0, Hades);
    return true;
  };

  const FormatUpdateLogs = async (rawLog) => {
    const tianshu = tianshuOf();
    const creFace = creFaceOf();
    const capsule = capsuleOf();
    const entries = rawLog.split(/(?=\d{2}-\d{2}\s\d{2}:\d{2}\s+\[)/).filter((s) => s.trim());
    const btnFaceUrl = toFileUrl(path.join(MiaoPluginMBT.Paths.OpsPath, "resources", "picture", "null-btn.png"));
    const resolveCharFace = async (gk, name) => {
      if (gk === "gs" || gk === "sr") return (await creFace?.ResolveFace?.(gk, name)) || btnFaceUrl;
      if (gk === "zzz") return (await creFace?.FindZZZIcon?.(name)) || btnFaceUrl;
      if (gk === "waves") return creFace?.ResolveWavesFace?.(name) || btnFaceUrl;
      return btnFaceUrl;
    };

    return Promise.all(
      entries.map(async (entry) => {
        const lines = entry.trim().split("\n");
        const header = lines.shift() || "";
        const subject = lines.shift() || "";
        const body = lines.join("\n").trim();
        const commit = {
          hash: (header.match(/\[([a-f0-9]+)\]/) || [])[1] || "N/A",
          date: (header.match(/^(\d{2}-\d{2}\s\d{2}:\d{2})/) || [])[1] ? `[${RegExp.$1}]` : "",
          commitTitle: subject.trim(),
          descriptionBodyHtml: "",
          isDescription: true,
          displayParts: [],
          groupedDisplayParts: [],
          commitScopeClass: "scope-default"
        };

        let prefixMatched = false;
        for (const gp of Commit_Game_Prefixes) {
          if (gp.pattern.test(subject)) {
            prefixMatched = true;
            commit.isDescription = false;
            commit.commitTitle = subject.replace(gp.pattern, "").trim();
            const names = commit.commitTitle.split(/[/、，,]/).map((n) => n.trim()).filter(Boolean);
            for (const rawName of names) {
              const aliasRes = await tianshu?.NormalizeName?.(rawName, { gameKey: gp.key });
              const displayName = aliasRes?.exists ? aliasRes.mainName : rawName;
              commit.displayParts.push({ type: "character", name: displayName, game: gp.key, imageUrl: await resolveCharFace(gp.key, displayName) });
            }
            break;
          }
        }

        if (!prefixMatched && /^UP[:：]\s*/i.test(subject)) {
          prefixMatched = true;
          commit.isDescription = false;
          commit.commitTitle = subject.replace(/^UP[:：]\s*/i, "").trim();
          const names = commit.commitTitle.split(/[/、，,]/).map((n) => n.trim()).filter(Boolean);
          for (const rawName of names) {
            const aliasRes = await tianshu?.NormalizeName?.(rawName, {});
            if (aliasRes?.exists) {
              commit.displayParts.push({ type: "character", name: aliasRes.mainName, game: aliasRes.gameKey, imageUrl: await resolveCharFace(aliasRes.gameKey, aliasRes.mainName) });
            } else {
              commit.displayParts.push({ type: "character", name: rawName, game: "unknown", imageUrl: btnFaceUrl });
            }
          }
        }

        if (!prefixMatched) {
          let ccMatched = false;
          const ccMatch = subject.match(/^([a-zA-Z\u4e00-\u9fa5]+)(?:\(([^)]+)\))?[:：]\s*(?:\[([^\]]+)\]\s*)?(.+)/);
          if (ccMatch) {
            ccMatched = true;
            const rawPrefix = ccMatch[1].toLowerCase();
            commit.commitPrefix = Commit_Prefix_Map[rawPrefix] || rawPrefix;
            commit.commitScope = ccMatch[2] || ccMatch[3];
            commit.commitTitle = ccMatch[4].trim();
            if (commit.commitScope) {
              const lowerScope = commit.commitScope.toLowerCase();
              commit.commitScopeClass = lowerScope.includes("web") ? "scope-web" : lowerScope.includes("core") ? "scope-core" : "scope-default";
            }
          }
          if (body) commit.descriptionBodyHtml = Format_Commit_Body(body);
          if (!ccMatched && commit.displayParts.length === 0 && commit.commitTitle) {
            const segments = commit.commitTitle.split(/[/、，,\s]+/).map((n) => n.trim()).filter(Boolean);
            if (segments.length > 0) {
              const segResults = [];
              for (const seg of segments) {
                const aliasRes = await tianshu?.NormalizeName?.(seg, {});
                if (aliasRes?.exists) segResults.push({ matched: true, mainName: aliasRes.mainName, gameKey: aliasRes.gameKey });
                else segResults.push({ matched: false, rawName: seg });
              }
              const matchCount = segResults.filter((r) => r.matched).length;
              if (matchCount > 0 && matchCount >= Math.ceil(segments.length * 0.5)) {
                commit.isDescription = false;
                for (const r of segResults) {
                  if (r.matched) commit.displayParts.push({ type: "character", name: r.mainName, game: r.gameKey, imageUrl: await resolveCharFace(r.gameKey, r.mainName) });
                  else commit.displayParts.push({ type: "character", name: r.rawName, game: "unknown", imageUrl: btnFaceUrl });
                }
              }
            }
          }
        }

        if (commit.displayParts.length > 0 && capsule?.group) commit.groupedDisplayParts = capsule.group(commit.displayParts);
        return commit;
      })
    );
  };

  const Resolve_Failed_Repos = (failedRepos = [], reportResults = []) => {
    if (Array.isArray(failedRepos) && failedRepos.length > 0) {
      return failedRepos.filter((item) => item && item.error);
    }
    return (Array.isArray(reportResults) ? reportResults : [])
      .filter((item) => item?.statusClass === "status-fail" && item?.error)
      .map((item) => ({ name: item.name, error: item.error }));
  };

  const Brief_Failure_Reason = (err) => {
    const rawMsg = String(err?.message ?? "").replace(/^命令执行失败\s*\([^)]*\)\s*:\s*[^|\n]*\|\s*/, "").trim();
    const stderrLines = String(err?.stderr ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.includes("未知Git错误"));
    const picked = stderrLines.find((line) => /^fatal:/i.test(line)) ?? stderrLines[0] ?? rawMsg;
    return (picked || "同步没成功").slice(0, 140);
  };

  const Build_Update_Failure_Report = (failedItems, duration) => {
    const names = failedItems.map((item) => item.name).filter(Boolean);
    const summaryMsg = `${failedItems.length} 个仓库没更新成功：${names.join(" · ")}`;
    const aggregatedErr = new Error(summaryMsg);
    const firstErr = failedItems[0]?.error;
    aggregatedErr.name = firstErr?.name ?? "Error";
    aggregatedErr.stack = firstErr?.stack ?? aggregatedErr.stack;

    const nonNumericCodes = [...new Set(
      failedItems
        .map((item) => item.error?.code)
        .filter((code) => code !== undefined && code !== null && !/^\d+$/.test(String(code)))
        .map((code) => String(code))
    )];
    if (nonNumericCodes.length === 1) aggregatedErr.code = nonNumericCodes[0];

    const perRepoBudget = Math.max(180, Math.floor(1050 / Math.max(1, failedItems.length)));
    const stderrBlocks = failedItems
      .map((item) => {
        const body = String(item.error?.stderr || item.error?.message || "").trim();
        if (!body) return "";
        return `error: [${item.name}]\n${body.slice(0, perRepoBudget)}`;
      })
      .filter(Boolean);
    if (stderrBlocks.length > 0) aggregatedErr.stderr = stderrBlocks.join("\n");

    const stdoutBlocks = failedItems
      .map((item) => {
        const body = String(item.error?.stdout || "").trim();
        if (!body) return "";
        return `error: [${item.name}]\n${body.slice(0, perRepoBudget)}`;
      })
      .filter(Boolean);
    if (stdoutBlocks.length > 0) aggregatedErr.stdout = stdoutBlocks.join("\n");

    const ctxLines = [
      `失败仓库数: ${failedItems.length} 个`,
      `更新耗时: ${duration}s`,
      ...failedItems.map((item) => {
        const codePrefix = item.error?.code !== undefined && item.error?.code !== null ? `退出码 ${item.error.code} · ` : "";
        return `${item.name}: ${codePrefix}${Brief_Failure_Reason(item.error)}`;
      })
    ];
    return { error: aggregatedErr, context: ctxLines.join("\n") };
  };

  const DeliverUpdateReport = async ({ e, isScheduled = false, duration = "0.0", reportResults = [], allSuccess = false, isAnyChanged = false, failedRepos = [], preIndex = null, javaScriptSyncStatus = false, logger }) => {
    const Hades = Resolve_Hades(ctx, logger);
    const now = new Date();
    const pad2 = (n) => String(n).padStart(2, "0");
    const reportTime = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}   ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

    let summaryText = "更新过程中遇到问题，详情见诊断报告。";
    if (allSuccess) {
      if (isAnyChanged) {
        summaryText = "所有仓库更新检查完成，部分仓库有更新！";
        const newData = await MiaoPluginMBT.ImgMetaAC(true, Hades);
        await MiaoPluginMBT.GenerateList(newData, Hades);
      } else {
        summaryText = "所有仓库更新检查完成，均已是最新版本！";
      }
    }

    const newShots = isAnyChanged ? await Pick_Shots(reportResults, preIndex, Hades) : [];
    const viewProps = { duration, results: reportResults, allSuccess, HasAnyChanges: isAnyChanged, reportTime, summaryText };

    let imgBuffer = null;
    const notifyStatus = isScheduled && viewProps.HasAnyChanges;
    const updateRenderFlag = (!isScheduled && e) || notifyStatus;

    if (updateRenderFlag) {
      imgBuffer = await Morpheus.shot("Update", {
        tplName: "sync/update.html",
        data: viewProps,
        logger: Hades,
        width: 804,
        pageBoundingRect: { selector: "body" },
        Transparent_Background: true,
        MorpheusSignal: true
      });
    }

    const failedItems = Resolve_Failed_Repos(failedRepos, reportResults);
    const docHub = docHubOf();
    const Deliver_Aggregated_Error = async (deliverTarget) => {
      if (allSuccess || failedItems.length === 0 || typeof docHub?.report !== "function") return;
      const { error: aggregatedErr, context: aggregatedCtx } = Build_Update_Failure_Report(failedItems, duration);
      const opName = isScheduled ? "定时更新咕咕牛" : "更新咕咕牛";
      try {
        await docHub.report(deliverTarget, opName, aggregatedErr, aggregatedCtx, Hades);
      } catch (reportErr) {
        Hades.E(`发送聚合错误报告失败:`, reportErr);
      }
    };

    if (imgBuffer) {
      const imgSegment = MiaoPluginMBT.ToImgSeg(imgBuffer);
      if (!isScheduled && e) {
        await Pheme.send(e, imgSegment);
        await Send_Shots(e, isScheduled, newShots, Hades);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(500);
          await Deliver_Aggregated_Error(e);
        }
      } else if (notifyStatus) {
        await MiaoPluginMBT.Oshirase(imgSegment, e, 0, Hades);
        await Send_Shots(e, isScheduled, newShots, Hades);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(1000);
          await Deliver_Aggregated_Error({ reply: async (seg) => await MiaoPluginMBT.Oshirase(seg, null, 0, Hades) });
        }
      }
    } else if (updateRenderFlag) {
      let reliefMsg = `更新检查完成（状态图没生成出来）。\n`;
      reportResults.forEach((res) => {
        reliefMsg += `${res.name}: ${res.statusText}\n`;
      });
      if (e && !isScheduled) {
        await Pheme.send(e, reliefMsg);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(500);
          await Deliver_Aggregated_Error(e);
        }
      } else if (notifyStatus) {
        await MiaoPluginMBT.Oshirase(reliefMsg, e, 0, Hades);
        if (!allSuccess && failedItems.length > 0) {
          await common.sleep(1000);
          await Deliver_Aggregated_Error({ reply: async (seg) => await MiaoPluginMBT.Oshirase(seg, null, 0, Hades) });
        }
      }
    } else if (!isScheduled && e && !viewProps.HasAnyChanges && viewProps.allSuccess) {
      await Pheme.quote(e, "更新检查完成，图库已是最新。");
    }

    if (javaScriptSyncStatus) {
      const resMsg = `咕咕牛的部分功能更新了，重启一次机器人就能全部生效。`;
      if (!isScheduled && e) await Pheme.quote(e, resMsg).catch((err) => Hades.E("发送重启建议消息失败:", err));
      else if (notifyStatus) await MiaoPluginMBT.Oshirase(resMsg);
    }
  };

  const ShowcaseSource = { CheckStatus, QueryData, VisSplashes, Preempt, SnapIndex, FormatUpdateLogs, DeliverUpdateReport };
  return ShowcaseSource;
}

export default { Showcase };
