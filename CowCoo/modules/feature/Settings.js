import { Resolve_Hades } from "../infra/Hades.js";

const Mode2_Blocked_Msg = "咕咕牛当前是以非面板图库主导的运行模式，没有面板图库。需要面板图库的话，发 #下载咕咕牛 完整下载就行。";
const Mode2_Blocked_Keys = new Set(["净化等级", "图源", "图库"]);

const Setting_Parse_Bool = (value) => {
  if (value !== "开启" && value !== "关闭") throw new Error("只认「开启」和「关闭」，例如 #咕咕牛设置ai开启");
  return value === "开启";
};

const Setting_Parse_Int = (min, max, message) => (value) => {
  const num = parseInt(value, 10);
  if (isNaN(num) || num < min || num > max) throw new Error(message);
  return num;
};

const Setting_Parse_Mode = (value) => {
  const parts = String(value ?? "").trim().toUpperCase().replace(/M/g, "").split("+");
  const hostMode = { "0": "M0", "1": "M1", "2": "M2" }[parts[0]];
  if (!hostMode) throw new Error("填 0、1、2 或 M0、M1、M2，复合写法像 1+0、2+0、M1+M0、M2+0");
  if (parts.length > 2) throw new Error("复合模式要写成「宿主+M0」，例如 1+0 或 M1+M0");
  if (parts.length === 2 && parts[1] !== "0") throw new Error("复合模式要写成「宿主+M0」，例如 1+0 或 M1+M0");
  const apiExplicit = parts.length === 2;
  return { mode: hostMode, api: hostMode === "M0" || apiExplicit };
};

const Setting_Composite_Of = (mode, apiOn) => {
  if (mode === "M0") return "M0 (HTTP API)";
  const hostName = mode === "M2" ? "动态注入" : "创建副本";
  return apiOn ? `${mode}+M0 (${hostName} + HTTP API)` : `${mode} (${hostName})`;
};

export function Settings(ctx = {}) {
  const { MiaoPluginMBT, DFC, PFL, Nomos, Ananke, Pheme, Morpheus, getCreTargets } = ctx;
  const Hades = Resolve_Hades(ctx);
  const panelOf = () => (typeof ctx.getPanel === "function" ? ctx.getPanel() : null) ?? null;
  const panelLoader = () => (typeof ctx.loadPanel === "function" ? ctx.loadPanel() : null);
  const panelApiOf = () => (typeof ctx.getPanelApi === "function" ? ctx.getPanelApi() : null) ?? null;
  const panelApiLoader = () => (typeof ctx.loadPanelApi === "function" ? ctx.loadPanelApi() : null);
  const takeoverOf = () => (typeof ctx.getTakeover === "function" ? ctx.getTakeover() : null) ?? null;
  const argusCallerOf = () => (typeof ctx.getArgusCaller === "function" ? ctx.getArgusCaller() : null) ?? null;
  const docHubOf = () => (typeof ctx.getDocHub === "function" ? ctx.getDocHub() : null) ?? null;
  const docReport = async (...args) => {
    const hub = docHubOf();
    if (!hub?.report) return;
    await hub.report(...args).catch(() => {});
  };

  const refreshList = async (logger, errText, syncRepo = false) => {
    try {
      await MiaoPluginMBT.GenerateList(MiaoPluginMBT._MetaCache, logger);
      if (syncRepo && MiaoPluginMBT.MBTConfig.Repo_Ops && MiaoPluginMBT?.InstallMode?.() !== 2) await MiaoPluginMBT.SCD(logger);
    } catch (err) {
      if (errText) Resolve_Hades(ctx, logger).E(`${errText}:`, err);
    }
  };

  const Toggle_Rule = (key, cfgKey, name) => ({
    key,
    cfgKey,
    name,
    parse: Setting_Parse_Bool,
    sideEffect: (value, detail = {}) => refreshList(detail.logger)
  });

  const Setting_Rule_List = [
    Toggle_Rule("ai", "Ai", "Ai 图"),
    Toggle_Rule("彩蛋", "EasterEgg", "彩蛋图"),
    Toggle_Rule("横屏", "layout", "横屏图"),
    {
      key: "净化等级",
      cfgKey: "PFL_Ops",
      name: "净化等级",
      parse: Setting_Parse_Int(0, 2, "填 0、1 或 2"),
      sideEffect: (value, detail = {}) => refreshList(detail.logger, "PFL 应用失败", true)
    },
    {
      key: "渲染精度",
      cfgKey: "RenderScale",
      name: "渲染精度",
      parse: Setting_Parse_Int(100, 500, "填 100 到 500 之间的数字"),
      sideEffect: null
    },
    {
      key: "SR18",
      cfgKey: "SR18_Ops",
      name: "SR18仓库",
      parse: Setting_Parse_Bool,
      sideEffect: (value, detail = {}) => refreshList(detail.logger, "SR18 应用失败", true)
    },
    Toggle_Rule("原图拦截", "Preempt", "原图拦截"),
    Toggle_Rule("官方立绘", "MihoyoSplash", "官方立绘同步"),
    {
      key: "图源",
      cfgKey: "PanelMode",
      name: "图源",
      parse: Setting_Parse_Mode,
      plan: (parsed) => ({ PanelMode: parsed.mode, PanelApiEnabled: parsed.api === true }),
      sideEffect: async (parsed, detail = {}) => {
        const logger = detail.logger;
        const changedKeys = detail.changedKeys ?? [];
        const modeChanged = changedKeys.includes("PanelMode");
        const mod = panelOf() ?? (await panelLoader());
        let result = null;
        if (modeChanged) {
          result = await mod.switchMode(parsed.mode, logger);
          if (!result?.ok) throw new Error(result?.reason ?? "原因还不清楚");
          await MiaoPluginMBT._syncPanelSource(logger);
        }
        const apiMod = panelApiOf() ?? (await panelApiLoader());
        const apiResult = await apiMod?.settle?.(logger);
        if (parsed.mode === "M0" && apiResult?.ok !== true) throw new Error(`HTTP API 没启动起来：${apiResult?.reason ?? "模块还没准备好"}；可以再发一次这条设置指令试试，还是不行就看后台日志`);
        const snapshot = mod?.snapshot?.() ?? {};
        const effectiveMode = result?.mode ?? snapshot.mode ?? parsed.mode;
        const apiLive = apiMod?.snapshot?.()?.enabled === true;
        const roles = snapshot.roles ?? result?.roles ?? 0;
        const entries = snapshot.entries ?? result?.entries ?? 0;
        const parts = [`图源已切到 ${Setting_Composite_Of(effectiveMode, apiLive)}`];
        if (result?.cleaned > 0) parts.push(`已撤回副本 ${result.cleaned} 张`);
        if (apiLive && roles > 0) parts.push(`${effectiveMode === "M2" ? "注入" : "API 索引"} ${roles} 角色 ${entries} 张图`);
        if (effectiveMode === "M2" && snapshot.share?.active > 0) parts.push(`含 ${snapshot.share.active} 个共用角色`);
        if (apiResult?.ok === false) parts.push(`HTTP API 没启动起来：${apiResult.reason ?? "原因还不清楚"}`);
        return parts.join("，");
      },
      revert: async (previousVals = {}, detail = {}) => {
        const logger = detail.logger;
        await MiaoPluginMBT.MetaMutex.run(
          async () => {
            try {
              const config = await Ananke.loadingConfig(MiaoPluginMBT.Paths.ConfigFilePath, DFC, logger).catch(() => DFC);
              for (const [cfgKey, value] of Object.entries(previousVals)) config[cfgKey] = value ?? DFC[cfgKey];
              const saved = await Ananke.SaveConfig(MiaoPluginMBT.Paths.ConfigFilePath, config, logger);
              if (saved) MiaoPluginMBT.MBTConfig = config;
            } catch (err) {
              Resolve_Hades(ctx, logger).E(`图源回滚失败:`, err);
            }
          },
          { id: "PanelModeRevert", ttl: 15000, wait: 15000 }
        );
        await MiaoPluginMBT._syncPanelSource(logger);
        const apiMod = panelApiOf() ?? (await panelApiLoader());
        try {
          await apiMod?.settle?.(logger);
        } catch {}
      }
    },
    {
      key: "图库",
      cfgKey: "Repo_Ops",
      name: "图库总开关",
      parse: Setting_Parse_Bool,
      sideEffect: async (enable, detail = {}) => {
        const logger = detail.logger;
        try {
          if (enable) {
            await MiaoPluginMBT.SCD(logger);
            const Game_Module_List = ["zzz", "waves"];
            const context = await Nomos.getContext();
            const repos = Nomos.ModuleRepoAC(MiaoPluginMBT.Paths, MiaoPluginMBT.MBTConfig, context);
            for (const gameKey of Game_Module_List) {
              const gameFolder = MiaoPluginMBT.Paths.SourceDir[gameKey];
              if (!gameFolder) continue;
              for (const repo of repos) {
                if (repo.path) await Nomos.ModuleOps(repo.path, gameKey, "check");
              }
            }
          } else {
            const Cre_Target_List = getCreTargets();
            await Promise.all(Cre_Target_List.map((dir) => Ananke.purge(dir, logger).catch(() => 0)));
            await Ananke.revokeSnapshot(logger).catch(() => false);
          }
        } catch (err) {
          Resolve_Hades(ctx, logger).D(`图库开关附带操作没做完: ${err?.message ?? err}`);
        }
      }
    },
    {
      key: "接管更新",
      cfgKey: "Takeover_Ops",
      name: "更新接管",
      panel: "advanced",
      parse: Setting_Parse_Bool,
      sideEffect: (on) => takeoverOf()?.ApplySwitch?.(on === true)
    },
    {
      key: "视频解析",
      aliases: ["视频解析总开关"],
      cfgKey: "VideoParse_Ops",
      name: "视频解析总开关",
      panel: "advanced",
      parse: Setting_Parse_Bool,
      sideEffect: null
    },
    {
      key: "解算器",
      aliases: ["解码器"],
      cfgKey: "Argus_Solve_Enabled",
      name: "滑块验证码自动解算器",
      panel: "advanced",
      parse: Setting_Parse_Bool,
      sideEffect: (on) => argusCallerOf()?.Sync_Enabled?.(on === true)
    },
    {
      key: "B站解析",
      aliases: ["视频解析B站", "B站视频解析"],
      cfgKey: "VideoParse_Bili",
      name: "B站视频解析",
      panel: "advanced",
      parse: Setting_Parse_Bool,
      sideEffect: null
    },
    {
      key: "快手解析",
      aliases: ["视频解析快手", "快手视频解析"],
      cfgKey: "VideoParse_Kuaishou",
      name: "快手视频解析",
      panel: "advanced",
      parse: Setting_Parse_Bool,
      sideEffect: null
    },
    {
      key: "抖音解析",
      aliases: ["视频解析抖音", "抖音视频解析"],
      cfgKey: "VideoParse_Douyin",
      name: "抖音视频解析",
      panel: "advanced",
      parse: Setting_Parse_Bool,
      sideEffect: null
    }
  ];

  const Setting_Rule_Entries = Setting_Rule_List.flatMap((rule) => [rule.key, ...(rule.aliases ?? [])].map((alias) => [alias, rule]));
  const Setting_Rule_Map = new Map(Setting_Rule_Entries.map(([alias, rule]) => [alias.toLowerCase(), rule]));
  const Setting_Pattern_Keys = [...new Set(Setting_Rule_Entries.map(([alias]) => alias))].sort((a, b) => b.length - a.length);
  const Setting_Sub_Reg = new RegExp(`^#咕咕牛设置(${Setting_Pattern_Keys.join("|")})(开启|关闭|[0-9M]+(?:\\+[0-9M]+)?)$`, "i");
  const Validate_Setting_Value = (key, value) => {
    const strategy = Setting_Rule_Map.get(String(key ?? "").toLowerCase());
    if (!strategy || typeof value !== "string") return false;
    try {
      strategy.parse(value);
      return true;
    } catch {
      return false;
    }
  };

  async function MBTOpsDeck(e, StatusMsg = "", rawLogger = Hades) {
    const logger = Resolve_Hades(ctx, rawLogger);
    const config = MiaoPluginMBT.MBTConfig || {};

    const mapToggle = (key, defaultVal, trueText = "已开启", falseText = "已关闭") => {
      const val = config[key] ?? defaultVal;
      return {
        text: val ? trueText : falseText,
        class: val ? "value-enabled" : "value-disabled"
      };
    };

    try {
      const ViewProps = {
        tuKuStatus: mapToggle("Repo_Ops", DFC.Repo_Ops, "已启用", "已禁用"),
        pflStatus: (() => {
          const level = config.PFL_Ops ?? DFC.PFL_Ops;
          return {
            level,
            description: PFL.getDescription(level),
            class: `value-level-${level}`
          };
        })(),
        aiStatus: mapToggle("Ai", true),
        easterEggStatus: mapToggle("EasterEgg", true),
        layoutStatus: mapToggle("layout", true),
        preemptStatus: mapToggle("Preempt", DFC.Preempt),
        MihoyoSplashStatus: mapToggle("MihoyoSplash", DFC.MihoyoSplash),
        sr18Status: mapToggle("SR18_Ops", false),
        RenderScale: { value: config.RenderScale ?? DFC.RenderScale },
        imgSourceStatus: panelApiOf()?.settingsStatus?.(Nomos.PanelMode) ?? (() => {
          const mode = Nomos.PanelMode;
          const base = mode === "M2" ? { text: "M2", mode: "mode-api", pill: "value-mode-api" } : mode === "M0" ? { text: "M0", mode: "mode-idle", pill: "value-mode-idle" } : { text: "M1", mode: "mode-physical", pill: "value-mode-physical" };
          return { ...base, composite: mode, apiOn: false, ip: config.PanelApiHost ?? DFC.PanelApiHost, port: config.PanelApiPort ?? DFC.PanelApiPort };
        })()
      };

      const imgBuffer = await Morpheus.shot("Settings", {
        tplName: "settings/setpanel.html",
        data: ViewProps,
        logger: logger,
        pageBoundingRect: { selector: "body" },
        width: 600,
        Transparent_Background: true
      });

      if (imgBuffer) {
        await Pheme.img(e, imgBuffer, "设置面板图没发出去，已改成文字。", rawLogger);
      } else {
        const fallbackMsg = StatusMsg ? `${StatusMsg}\n（面板没渲染出来，可以重发一次 #咕咕牛设置 试试）` : `设置面板没生成出来，重发一次 #咕咕牛设置 试试，还是不行的话看下后台日志。`;
        await Pheme.quote(e, fallbackMsg);
      }
    } catch (error) {
      logger.E(`生成设置面板失败:`, error);
      const errContext = StatusMsg ? `设置结果：${StatusMsg}` : "打开设置面板";
      await docReport(e, "显示设置面板", error, errContext);
    }

    return true;
  }

  async function MBTAdvOpsDeck(e, StatusMsg = "", rawLogger = Hades) {
    const logger = Resolve_Hades(ctx, rawLogger);
    const config = MiaoPluginMBT.MBTConfig || {};

    const mapToggle = (key, defaultVal, trueText = "已开启", falseText = "已关闭") => {
      const val = config[key] ?? defaultVal;
      return {
        text: val ? trueText : falseText,
        class: val ? "value-enabled" : "value-disabled"
      };
    };

    try {
      const ViewProps = {
        takeoverStatus: mapToggle("Takeover_Ops", DFC.Takeover_Ops),
        videoParseStatus: mapToggle("VideoParse_Ops", DFC.VideoParse_Ops ?? true),
        videoBiliStatus: mapToggle("VideoParse_Bili", DFC.VideoParse_Bili ?? false),
        videoKuaishouStatus: mapToggle("VideoParse_Kuaishou", DFC.VideoParse_Kuaishou ?? true),
        videoDouyinStatus: mapToggle("VideoParse_Douyin", DFC.VideoParse_Douyin ?? true),
        argusSolveStatus: mapToggle("Argus_Solve_Enabled", false)
      };

      const imgBuffer = await Morpheus.shot("AdvSettings", {
        tplName: "settings/setpanel_advanced.html",
        data: ViewProps,
        logger: logger,
        pageBoundingRect: { selector: "body" },
        width: 600,
        Transparent_Background: true
      });

      if (imgBuffer) {
        await Pheme.img(e, imgBuffer, "进阶设置面板图没发出去，已改成文字。", rawLogger);
      } else {
        const fallbackMsg = StatusMsg ? `${StatusMsg}\n（面板没渲染出来，可以重发一次 #咕咕牛进阶设置 试试）` : `进阶设置面板没生成出来，重发一次 #咕咕牛进阶设置 试试，还是不行的话看下后台日志。`;
        await Pheme.quote(e, fallbackMsg);
      }
    } catch (error) {
      logger.E(`生成进阶设置面板失败:`, error);
      const errContext = StatusMsg ? `设置结果：${StatusMsg}` : "打开进阶设置面板";
      await docReport(e, "显示进阶设置面板", error, errContext);
    }

    return true;
  }

  async function RouteOpsHub(e, rawLogger = Hades) {
    if (!e.isMaster) return Pheme.noPerm(e);

    if (!(await MiaoPluginMBT.ICI())) {
      return Pheme.noRepo(e);
    }

    const msg = e.msg.trim();

    const subMatch = msg.match(Setting_Sub_Reg);
    if (subMatch) {
      const featureKey = subMatch[1].toLowerCase();
      if (MiaoPluginMBT?.InstallMode?.() === 2 && Mode2_Blocked_Keys.has(featureKey)) {
        return Pheme.quote(e, Mode2_Blocked_Msg);
      }
      const valueRaw = subMatch[2];
      return MutateSubState(e, featureKey, valueRaw, rawLogger);
    }

    return false;
  }

  async function MutateSubState(e, key, valRaw, rawLogger = Hades) {
    if (MiaoPluginMBT?.InstallMode?.() === 2 && Mode2_Blocked_Keys.has(key)) {
      return Pheme.quote(e, Mode2_Blocked_Msg);
    }
    const logger = Resolve_Hades(ctx, rawLogger);
    const strategy = Setting_Rule_Map.get(key);
    if (!strategy) return false;

    let parsedVal;
    try {
      parsedVal = strategy.parse(valRaw);
    } catch (err) {
      return Pheme.quote(e, "这个值没认出来，先发 #咕咕牛设置 打开面板，照面板上这一项的例子再发一次就行。");
    }

    const Patch_Of = (currentConfig) => (typeof strategy.plan === "function" ? strategy.plan(parsedVal, currentConfig) : { [strategy.cfgKey]: parsedVal });

    const mutation = await MiaoPluginMBT.MetaMutex.run(
      async () => {
        try {
          const config = await Ananke.loadingConfig(MiaoPluginMBT.Paths.ConfigFilePath, DFC, logger).catch(() => DFC);
          const patch = Patch_Of(config);
          const changedKeys = [];
          const previousVals = {};

          for (const [cfgKey, nextVal] of Object.entries(patch)) {
            const currentVal = config[cfgKey] ?? DFC[cfgKey];
            if (currentVal === nextVal) continue;
            changedKeys.push(cfgKey);
            previousVals[cfgKey] = currentVal;
            config[cfgKey] = nextVal;
          }

          if (!changedKeys.length) {
            return { success: true, changed: false, msg: `${strategy.name}没有变化，还是原来的值。`, changedKeys, previousVals };
          }

          const saved = await Ananke.SaveConfig(MiaoPluginMBT.Paths.ConfigFilePath, config, logger);

          if (saved) {
            MiaoPluginMBT.MBTConfig = config;
            return { success: true, changed: true, msg: `${strategy.name}已更新。`, changedKeys, previousVals };
          }
          return { success: false, msg: "配置没保存上" };
        } catch (err) {
          logger.E(`${strategy.name}没写进配置:`, err);
          return { success: false, msg: "设置没生效，这次的改动没写进配置" };
        }
      },
      { id: `Setting:${strategy.cfgKey}`, ttl: 15000, wait: 15000 }
    );

    if (!mutation.success) {
      await docReport(e, `设置${strategy.name}`, new Error("设置没生效"), mutation.msg);
      return true;
    }

    let effectDetail = "";
    if (mutation.changed && strategy.sideEffect) {
      try {
        effectDetail = (await strategy.sideEffect(parsedVal, { changedKeys: mutation.changedKeys, previousVals: mutation.previousVals, logger })) ?? "";
      } catch (err) {
        await docReport(e, `设置${strategy.name}`, err, "配置应用后出错", logger);
        if (strategy.revert) {
          try {
            await strategy.revert(mutation.previousVals, { logger });
            await Pheme.quote(e, `${strategy.name}没切过去，已经改回原来的值，稍后再试一次就行。`);
            return true;
          } catch (revertErr) {
            logger.E(`${strategy.name}回滚失败:`, revertErr);
          }
        }
      }
    }

    if (effectDetail) {
      await Pheme.quote(e, effectDetail);
    }

    try {
      if (strategy.panel === "advanced") await MBTAdvOpsDeck(e, mutation.msg, rawLogger);
      else await MBTOpsDeck(e, mutation.msg, rawLogger);
    } catch (err) {
      logger.E("面板渲染失败:", err);
      await docReport(e, `设置${strategy.name}面板`, err, mutation.msg, logger);
    }
    return true;
  }

  return { MBTOpsDeck, MBTAdvOpsDeck, RouteOpsHub, MutateSubState, Validate_Setting_Value };
}

export default { Settings };
