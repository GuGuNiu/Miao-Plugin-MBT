const CommandsRules = [
  { reg: /^#咕咕牛登录$/i, fnc: "StudioLogin", permission: "master" },
  { reg: /^#咕咕牛重启(?:Studio|工作站)$/i, fnc: "StudioReload", permission: "master" },
  { reg: /^#咕咕牛停止(?:Studio|工作站)$/i, fnc: "StudioStop", permission: "master" },
  { reg: /^#咕咕牛重置鉴权$/i, fnc: "StudioAuthReset", permission: "master" }
];

import { Studio_Version_Ok, Studio_Min_Version } from "./Studio.js";
import { Resolve_Hades } from "../infra/Hades.js";

export function Commands(ctx = {}) {
  const { MiaoPluginMBT, Pheme, getCore, getStudio, getAuth, DocHub, Version: Host_Version, Studio_Min_Version: Host_Min_Version } = ctx;
  if (!Studio_Version_Ok(Host_Version, Host_Min_Version ?? Studio_Min_Version)) return { PluginClass: null, rules: [] };

  class CowStudioCommands extends plugin {
    constructor() {
      super({
        name: "『咕咕牛』CowStudio",
        dsc: "CowStudio 运行管理",
        event: "message",
        priority: 41,
        rule: CommandsRules
      });
      this.logger = Resolve_Hades(ctx, getCore?.());
    }

    _LogErr(msg, err) {
      this.logger.E(msg, err);
    }

    async _Ready(e) {
      return await MiaoPluginMBT.EnsureReady(e, this.logger);
    }

    async _Studio(e) {
      const mod = await getStudio?.();
      if (!mod) {
        await Pheme?.quote?.(e, "CowStudio 还没部署，先发 #更新咕咕牛 同步模块。");
        return null;
      }
      return mod;
    }

    async StudioLogin(e) {
      try {
        if (!(await this._Ready(e))) return true;
        if (!e.isMaster) return Pheme.noPerm(e);
        const mod = await this._Studio(e);
        if (!mod?.login) return true;
        return await mod.login(e);
      } catch (err) {
        this._LogErr("CowStudio 登录失败:", err);
        DocHub?.report
          ? await DocHub.report(e, "咕咕牛登录", err, "", this.logger)
          : await Pheme.quote(e, "登录没成功，稍后再发一次 #咕咕牛登录 试试。");
        return true;
      }
    }

    async StudioAuthReset(e) {
      try {
        if (!(await this._Ready(e))) return true;
        if (!e.isMaster) return Pheme.noPerm(e);
        const auth = await getAuth?.();
        if (!auth?.rotate) {
          const missErr = new Error("登录验证模块还没部署");
          DocHub?.report && (await DocHub.report(e, "咕咕牛重置登录验证", missErr, "", this.logger));
          return Pheme.quote(e, "登录验证模块还没部署，先发 #更新咕咕牛 同步模块");
        }
        const result = await auth.rotate(this.logger);
        if (!result?.ok) {
          const reason = result?.reason ?? "原因还不清楚";
          const failErr = new Error(`访问凭证没更新成功：${reason}`);
          DocHub?.report && (await DocHub.report(e, "咕咕牛重置登录验证", failErr, "", this.logger));
          return Pheme.quote(e, `访问凭证没更新成功：${reason}`);
        }
        const studio = await getStudio?.();
        const stale = studio?.snapshot?.()?.status === "running";
        const note = stale ? "\nCowStudio 正在运行，下次 #咕咕牛登录 会自动重启，换成新密钥。" : "";
        return Pheme.quote(e, `访问凭证已更新，旧链接全部失效。\n重新发一次 #咕咕牛登录 拿新地址。${note}`);
      } catch (err) {
        this._LogErr("CowStudio 重置凭证失败:", err);
        DocHub?.report
          ? await DocHub.report(e, "咕咕牛重置登录验证", err, "", this.logger)
          : await Pheme.quote(e, "访问凭证没重置成功，稍后再发一次 #咕咕牛重置鉴权 试试。");
        return true;
      }
    }

    async StudioReload(e) {
      try {
        if (!(await this._Ready(e))) return true;
        if (!e.isMaster) return Pheme.noPerm(e);
        const mod = await this._Studio(e);
        if (!mod?.reload) return true;
        const result = await mod.reload(this.logger);
        if (!result.ok) {
          const failErr = new Error(`CowStudio 没重启成功：${result.reason ?? "原因还不清楚"}`);
          DocHub?.report && (await DocHub.report(e, "咕咕牛重启工作站", failErr, "", this.logger));
          return Pheme.quote(e, `CowStudio 没重启成功：${result.reason ?? "原因还不清楚"}`);
        }
        const label = result.action;
        return Pheme.quote(e, label === "restart" ? "CowStudio 已经重启好了。" : "CowStudio 已经启动好了。");
      } catch (err) {
        this._LogErr("CowStudio 重启失败:", err);
        DocHub?.report
          ? await DocHub.report(e, "咕咕牛重启工作站", err, "", this.logger)
          : await Pheme.quote(e, "CowStudio 没重启成功，稍后再发一次 #咕咕牛重启工作站 试试。");
        return true;
      }
    }

    async StudioStop(e) {
      try {
        if (!(await this._Ready(e))) return true;
        if (!e.isMaster) return Pheme.noPerm(e);
        const mod = await this._Studio(e);
        if (!mod?.stop) return true;
        const result = await mod.stop(this.logger);
        if (!result?.ok) {
          const failErr = new Error(`CowStudio 没停下来：${result?.reason ?? "原因还不清楚"}`);
          DocHub?.report && (await DocHub.report(e, "咕咕牛停止工作站", failErr, "", this.logger));
          return Pheme.quote(e, `CowStudio 没停下来：${result?.reason ?? "原因还不清楚"}`);
        }
        return Pheme.quote(e, "CowStudio 已停止（依赖还留着，发 #咕咕牛登录 可以重新拉起）。");
      } catch (err) {
        this._LogErr("CowStudio 停止失败:", err);
        DocHub?.report
          ? await DocHub.report(e, "咕咕牛停止工作站", err, "", this.logger)
          : await Pheme.quote(e, "CowStudio 没停下来，稍后再发一次 #咕咕牛停止工作站 试试。");
        return true;
      }
    }
  }

  const CommandsSource = { PluginClass: CowStudioCommands, rules: CommandsRules };
  return CommandsSource;
}

export default { Commands, CommandsRules };
