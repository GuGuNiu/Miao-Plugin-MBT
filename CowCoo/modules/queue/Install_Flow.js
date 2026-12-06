import path from "node:path";
import { Atlas } from "../infra/Atlas.js";
import { Resolve_Hades } from "../infra/Hades.js";

export function Install_Flow(ctx = {}) {
  const { arc, Ananke, Pheme, DepsInstall, DocHub, Parse_Input } = ctx;

  return {
    async FetchIns(e) {
      if (!(await this.initMBT(e))) return true;
      const raw = e.msg.replace(/^#咕咕牛下载\s+/i, "").trim();
      if (!raw) return Pheme.quote(e, "还没给下载地址呢，这样发：#咕咕牛下载 <URL> [Git参数] [--mirror=前缀]");

      const parsed = Parse_Input(raw);

      if (!parsed.url || !/^https?:\/\//.test(parsed.url)) {
        return Pheme.quote(e, "这个地址不太对，前面要带 http:// 或 https://");
      }

      const targetPath = path.join(this.pluginsDir, parsed.folderName);
      const Eligible = parsed.Is_GitHub && !parsed.mirrorPrefix && parsed.gitArgs.length === 0;

      let taskVerdict = null;
      try {
        await this.mutex.run(
          async (signal) => {
            await arc.Load();
            if (arc.Find(parsed.folderName)) {
              throw new Error(`插件 [${parsed.folderName}] 已经装过了，要重装的话先手动删掉原来的插件目录，再发一次`);
            }
            let canResume = false;
            if (await Ananke.Audit(targetPath)) {
              if (Eligible) {
                const AtlasInst = Atlas({
                  basePath: arc.filePath ? path.dirname(arc.filePath) : path.join(path.dirname(this.pluginsDir), "resources", "CowCoos", "Fetcher"),
                  logger: Resolve_Hades(ctx, this.logger)
                });
                canResume = await AtlasInst.CanResume(parsed.url, targetPath);
              }
              if (!canResume) {
                throw new Error(`目标目录里已经有东西了：${targetPath}，先清理一下再装`);
              }
            }

            await Ananke.mkdirs(this.pluginsDir).catch(() => {});

            await Pheme.quote(e, "好的，开始下载了，这一步可能要几分钟，下好会在这里说一声。");

            const Hades = Resolve_Hades(ctx, this.logger);
            let usedAlgorithm = false;
            let transport = "clone";
            let branch = null;
            let sizeBytes = 0;
            const Verdict = Eligible ? await this._resolveFetchTransport(parsed, Hades) : null;
            taskVerdict = Verdict;
            if (Verdict?.transport === "abort") {
              throw new Error(`磁盘空间不太够，这个图库比剩余空间还大，这次先停下了；清出一些空间再发一次就行，地址：${parsed.url}`);
            }
            if (canResume && Verdict?.transport !== "batch") {
              throw new Error(`目标目录里已经有东西了：${targetPath}，先清理一下再装`);
            }
            if (Verdict?.transport === "batch") {
              const BatchRst = await this._fetchWithBatch(e, parsed.url, targetPath, signal, Verdict.manifest, Hades, Verdict.rawRows, Verdict.batchConcurrency);
              if (BatchRst) {
                transport = "batch";
                branch = BatchRst.branch;
                sizeBytes = Verdict.sizeBytes;
              } else {
                if (canResume) {
                  throw new Error(`目标目录里已经有东西了：${targetPath}，先清理一下再装`);
                }
                usedAlgorithm = true;
                await this._fetchWithAlgorithm(e, parsed.url, targetPath, signal);
              }
            } else if (parsed.mirrorPrefix) {
              await this._fetchWithMirror(parsed.url, parsed.mirrorPrefix, parsed.gitArgs, targetPath, signal);
            } else if (parsed.Is_GitHub) {
              usedAlgorithm = true;
              await this._fetchWithAlgorithm(e, parsed.url, targetPath, signal);
            } else {
              await this._fetchDirect(parsed.url, parsed.gitArgs, targetPath, signal);
            }

            if (!(await Ananke.Audit(targetPath))) {
              throw new Error("下载结束了，但目标目录没找到，可能没成功，稍后再试一次");
            }

            let depsResult = { success: true, manager: null, skipped: true };
            try {
              depsResult = signal?.aborted ? { success: false, manager: null, skipped: false } : await DepsInstall(targetPath, this.logger, { signal });
            } catch {
              depsResult = { success: false, manager: null, skipped: false };
            }

            const ownerName = parsed.url.match(/:\/\/[^/]+\/([^/]+)/)?.[1] || "未知";
            await arc.Add({
              url: parsed.url,
              alias: parsed.folderName,
              installPath: targetPath,
              folderName: parsed.folderName,
              platform: parsed.platform,
              ownerName,
              installDate: new Date().toISOString(),
              depsManager: depsResult.manager,
              gitArgs: parsed.gitArgs,
              mirrorPrefix: parsed.mirrorPrefix,
              usedAlgorithm,
              transport,
              bound: Verdict?.bound ?? (transport === "batch" ? "bounded" : "unbounded"),
              branch,
              sizeBytes,
              description: ""
            });

            const lines = [
              `---『咕咕牛下载器』---`,
              `插件下载完成 ✅`,
              `名称：${parsed.folderName}`,
              `路径：${targetPath}`,
              `平台：${parsed.platform}`,
              `增强下载：${usedAlgorithm ? "已启用" : "没启用"}`
            ];
            if (transport === "batch") lines.push(`下载方式：分批断点（${Verdict.blobCount} 个文件 · 共 ${(sizeBytes / 1024 ** 3).toFixed(2)}GiB）`);
            if (parsed.mirrorPrefix) lines.push(`镜像：${parsed.mirrorPrefix}`);
            if (depsResult.skipped) lines.push(`依赖：没有 package.json，跳过`);
            else if (depsResult.success) lines.push(`依赖：${depsResult.manager} 安装成功 ✅`);
            else lines.push(`依赖没装上 ⚠️ 可以手动装一下`);

            await Pheme.send(e, lines.join("\n"));
          },
          { id: `FetchIns:${parsed.folderName}`, ttl: 600000, priority: 10 }
        );
      } catch (err) {
        this._logErr(`下载插件失败 [${parsed.folderName}]:`, err);
        if (DocHub?.report) {
          const boundDesc = taskVerdict?.bound === "bounded" ? "体积已知" : taskVerdict?.bound === "unbounded" ? "体积未知" : "未记录";
          const transDesc = taskVerdict?.transport || "clone";
          const ruleDesc = taskVerdict?.rule ? `${taskVerdict.rule} (${taskVerdict.reason || ""})` : "无";
          const ctxInfo = `插件: ${parsed.folderName} | 来源: ${parsed.url} | 体积: ${boundDesc} | 方式: ${transDesc} | 规则: ${ruleDesc}`;
          await DocHub.report(e, "咕咕牛下载", err, ctxInfo, this.logger);
        } else {
          await Pheme.quote(e, "下载插件的时候出了点问题，稍后再发一次 #咕咕牛下载 试试；还是不行的话看下后台日志。");
        }
      }

      return true;
    }
  };
}

export default { Install_Flow };
